/* «مشاهد ومكافآت» (notes70 P0; named «تجربة القراية» until notes73 r5; spec `.ui-climb/notes70/spec-v2.md` §5–§6): the frame every reading experience plugs into.
   - A registry: each experience registers itself from its own file (`Exp.register`), so the album, the boat,
     the quote card, the closing desk and the garden never touch each other's
     files or this one.
   - Prefs per phone, member and circle in `U.store` through `V.circleKey('exp:<id>')`. No saved choice = the row's `def`: a
     switch is Off without one (the album, the boat, the closing stage and the book card have `def: true`, notes73 r5), a
     pick «عادي» / «زي الحلقة»; a sub-switch starts On once its parent is on (orchestrator decision 1). A change
     fires `naqra:exp` on window (and `Exp.onChange` listeners) and re-draws what is open. Shared preferences
     (the garden and the circle default) can supply their own read/write pair.
   - One pure made-up fixture (`Exp.fixture()`, §6): nothing in it reads `S`, `D` or the network.
   - The demo sheet (`Exp.demo(id)`): the «تجربة» tag, the experience drawn from the fixture, «عيدها», the «أ / ب / ج»
     variant chips (trial build only) and one full-width blue «تمام». It writes nothing; background saves (outbox,
     reactions, ink, auto-done, quests) keep running untouched (no global demo mode).
   - Settings › «مشاهد ومكافآت»: picture cards and option sheets, the trial pill in the top
     bar and the «نسخة تجربة» line under `window.NAQRA_TRIAL` (set by trial.js on the exp-trial branch only). */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, V } = A;
  const esc = U.esc;
  const icon = U.icon;
  const Exp = (A.Exp = {});

  const txt = (x) => (typeof x === 'function' ? x() : x == null ? '' : String(x));
  // the group's one name: its Settings row and page, the introduction, the trial pill
  Exp.title = () => L('مشاهد ومكافآت', 'Scenes & rewards', 'مشاهد ومكافآت');
  Exp.trial = () => !!window.NAQRA_TRIAL;
  Exp.reduced = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* Registry sections determine the order of the pictures. */
  Exp.CARDS = [
    ['today', () => L('اليوم وأنا', 'Today & me', 'اليوم وأنا')],
    ['reading', () => L('وإنت بتقرا', 'While you read', 'أثناء القراءة')],
    ['close', () => L('لما تقفل الكتاب', 'When you close the book', 'حين تغلق الكتاب')],
    ['arena', () => L('الملعب', 'Playground', 'الملعب')],
  ];
  const CARD_IDS = Exp.CARDS.map(([k]) => k);

  /* ---------- the registry ---------- */
  const REG = new Map();
  /* Exp.register({
       id,          'album' | 'boat' | … (letters, digits, '-'; no '.')
       card,        'today' | 'reading' | 'close' | 'arena'
       order,       its place in the card (smaller first)
       title, sub,  the row's name and its one subtitle line (strings or functions returning L(…))
       line?,       what it does in a few words, for the introduction (intro.js; `sub` when missing)
       kind,        'switch' | 'pick'
       thumb?,      (fixture) => still artwork HTML, no player or timers
       thumbKey?,   extra preference affecting the still, e.g. the scene selected for the reader
       scenes?,     picture choices [{id, label, thumb, demo}], current(shared?) resolves one
       switchId?,   independent switch for a scene picker, stored as a sub-row
       shared?,     id of a second pick, with scopeFor pointing back here, shown only inside this sheet
       active?,     effective On state for a pick with inheritance
       fromSwitch?, convert previous boolean commands for a pick that used to be a switch
       visible?,    () => boolean (e.g. an admin control)
       read?, write?, use an existing setting instead of this phone's store
       options?,    pick only: [{id, label, desc?}] — the first is the default («عادي» / «زي الحلقة»)
       renderPick?, optional inline choices (action, current id) instead of the pick menu
       def?,        switch: true = On until turned off by hand; pick: the default option id when it is not the first
       icon?,       the row's icon (U.icon name, default 'sparkle')
       subs?,       rows shown only while the parent is On: [{id, title, sub?, kind: 'switch' | 'pick' | 'open', options?, def?, label?, run?}]
                    (a sub-switch starts On; 'open' is a button: `label`, `run()`)
       help?,       the «؟» text: a string, an array of short lines, or a function returning one
       demo,        {render(fixture, variant, el, ctx), play?(fixture, variant, el, ctx), variants?: [{id, label}],
                     inlineReplay?: true when the stage provides its own [data-exp-again] button}
       batch        1 | 2
     }) */
  Exp.register = (def) => {
    if (!def || !/^[a-z][a-z0-9-]*$/.test(def.id || '')) throw new Error('Exp.register: bad id ' + (def && def.id));
    if (!CARD_IDS.includes(def.card)) throw new Error('Exp.register: unknown card ' + def.card);
    if (def.kind !== 'switch' && def.kind !== 'pick') throw new Error('Exp.register: kind must be switch or pick');
    if (def.kind === 'pick' && !(def.options && def.options.length)) throw new Error('Exp.register: a pick needs options');
    if (REG.has(def.id)) console.warn('Exp.register: replacing', def.id);
    REG.set(def.id, Object.assign({ order: 50, batch: 1, subs: [] }, def));
    if (A.S && A.S.me) setTimeout(() => V.render(), 0); // registered after the app started (a test, a late file)
    return Exp;
  };
  Exp.unregister = (id) => REG.delete(id);
  Exp.get = (id) => REG.get(id) || null;
  Exp.list = (card) =>
    [...REG.values()]
      .filter((d) => (!card || d.card === card) && (!d.visible || d.visible()))
      .sort((a, b) => CARD_IDS.indexOf(a.card) - CARD_IDS.indexOf(b.card) || a.order - b.order || (a.id < b.id ? -1 : 1));

  /* ---------- prefs (this phone, this member, this circle) ---------- */
  // 'stage' → the row; 'stage.week' → its sub-row
  const parse = (id) => {
    const [p, s] = String(id || '').split('.');
    const def = REG.get(p);
    if (!def) return null;
    if (!s) return { def, row: def, top: true };
    const row = (def.subs || []).find((x) => x.id === s);
    return row ? { def, row, top: false } : null;
  };
  const dflt = (row, top) => {
    if (row.kind === 'pick') return row.def != null ? row.def : row.options[0].id;
    if (row.kind === 'switch') return row.def != null ? !!row.def : !top; // decision 1: subs On once the parent is
    return null; // 'open'
  };
  Exp.key = (id) => 'exp:' + id + ':' + A.S.me; // notes73 r8: it was per circle, so one turned off came back on in another
  const stored = (id) => {
    const v = U.store.get(Exp.key(id), null);
    if (v != null) return v;
    const k = V.circleKey('exp:' + id), old = k === Exp.key(id) ? null : U.store.get(k, null);
    if (old != null) U.store.set(Exp.key(id), old);
    return old;
  };
  Exp.default = (id) => {
    const r = parse(id);
    return r ? dflt(r.row, r.top) : null;
  };
  Exp.val = (id) => {
    const r = parse(id);
    if (!r || r.row.kind === 'open') return null;
    const d = dflt(r.row, r.top);
    const v = r.row.read ? r.row.read() : stored(id);
    if (v == null) return d;
    if (r.row.kind === 'switch') return !!v;
    return r.row.options.some((o) => o.id === v) ? v : d;
  };
  /* On: a switch turned on, a pick away from its default; a sub-row only while its parent is on too */
  Exp.on = (id) => {
    const r = parse(id);
    if (!r) return false;
    const self = (row, top, key) => (row.kind === 'switch' ? !!Exp.val(key) : row.kind === 'pick' ? (top ? Exp.val(key) !== dflt(row, top) : true) : true);
    if (r.top) return r.row.active ? r.row.active() : self(r.row, true, id);
    return (id === r.def.switchId || Exp.on(r.def.id)) && self(r.row, false, id);
  };
  const subs = new Set();
  Exp.onChange = (fn) => {
    subs.add(fn);
    return () => subs.delete(fn);
  };
  Exp.set = (id, v) => {
    const r = parse(id);
    if (!r || r.row.kind === 'open' || (r.def.visible && !r.def.visible())) return false;
    const prev = Exp.val(id);
    if (typeof v === 'boolean' && r.row.fromSwitch) v = r.row.fromSwitch(v);
    const next = r.row.kind === 'switch' ? !!v : r.row.options.some((o) => o.id === v) ? v : dflt(r.row, r.top);
    if (next === prev) return false;
    if (r.row.write) r.row.write(next);
    else U.store.set(Exp.key(id), next);
    const detail = { id, value: next, prev, top: r.top, parent: r.def.id };
    for (const fn of [...subs]) {
      try {
        fn(detail);
      } catch (e) {
        console.error('Exp.onChange', e);
      }
    }
    try {
      window.dispatchEvent(new CustomEvent('naqra:exp', { detail }));
    } catch (e) {}
    V.render(); // Settings shows or hides the sub-rows; whatever else is open draws with the new pref
    return true;
  };
  Exp.count = () => Exp.list().filter((d) => !d.scopeFor && Exp.on(d.switchId || d.id)).length;
  Exp.summary = () => {
    const n = Exp.count();
    if (!n) return L('مقفولة', 'Off', 'مغلقة');
    if (n === 1) return L('واحدة شغّالة', '1 on', 'واحدة مفعّلة');
    if (n === 2) return L('اتنين شغّالين', '2 on', 'اثنتان مفعّلتان');
    return L(`${L.num(n)} شغّالين`, `${n} on`, `${L.num(n)} مفعّلة`);
  };

  /* ---------- the fixture (§6): made up, pure, fresh on every call ---------- */
  const build = () => {
    const sara = { uid: 'fx-sara', nick: L('سارة', 'Sara', 'سارة'), e: '🦋', code: '1f98b' };
    const members = [
      { uid: 'fx-me', nick: L('إنت', 'You', 'أنت'), e: '🦉', code: '1f989', me: true, week: 6 },
      Object.assign({ week: 64 }, sara),
      { uid: 'fx-omar', nick: L('عمر', 'Omar', 'عمر'), e: '🦁', code: '1f981', week: 58 },
      { uid: 'fx-mona', nick: L('منى', 'Mona', 'منى'), e: '🐝', code: '1f41d', week: 50 },
      { uid: 'fx-ali', nick: L('علي', 'Ali', 'علي'), e: '🐢', code: '1f422', week: 38 },
    ];
    return {
      fixture: true, // never real: demos draw only from this
      me: members[0],
      members,
      // pages read in the app, before and after a sitting
      pages: { before: 123, after: 125 },
      // the book being read: «رحلة في عالم الكتب» at 18 of 40
      book: { id: 'fx-book', title: L('رحلة في عالم الكتب', 'A Journey Through Books', 'رحلة في عالم الكتب'), author: L('مؤلف وهمي', 'A made-up author', 'مؤلف وهمي'), pages: 40, at: 18, half: 20, cover: { bg: '#2441A3', fg: '#F5E6C4' } },
      // the portion on the bar: الورد ٥, 8 pages, read 6 → 7 → 8
      portion: { n: 5, from: 17, to: 24, pages: 8, read: 6, steps: [6, 7, 8] },
      // a sitting closed (D): 14 pages in 14 minutes, +14 XP; the badge tiers and their names
      sitting: { pages: 14, mins: 14, xp: 14, tiers: [10, 20, 40], best: 20 },
      // the week: 216 of 300, index 0 = «الياسمين البلدي» ↔ «ثعبان التأجيل»
      week: {
        goal: 300,
        pages: 216,
        mine: 6,
        before: 210,
        idx: 0,
        daysLeft: 2,
        boss: { name: L('ثعبان التأجيل', 'The Procrastination Snake', 'ثعبان التأجيل'), e: '🐍', code: '1f40d' },
        plant: { name: L('الياسمين البلدي', 'Jasmine', 'الياسمين البلدي'), e: '🌼', code: '1f33c' },
        scenes: {
          win: { pages: 300, goal: 300 },
          spectator: { from: 299, to: 300, mine: 0 },
          rollover: { pages: 216, goal: 300, pct: 72 },
        },
      },
      // the weekly archive: 5 of 8, one ×3, the 6th flying in
      archive: { won: 5, slots: 8, repeats: { 0: 3 }, next: 5 },
      // «ونس»: Sara reading the same book, arriving and leaving
      company: sara,
    };
  };
  Exp.fixture = () => build();

  /* ---------- the demo sheet ---------- */
  const LETTERS = () => (L.isAr() ? ['أ', 'ب', 'ج', 'د'] : ['A', 'B', 'C', 'D']);
  const lastVar = new Map(); // the chip last picked per experience, this session only
  let open = null;
  Exp.demoOpen = () => open;
  Exp.demo = (id, opts = {}) => {
    const entry = REG.get(id);
    if (entry?.open) return entry.open(); // its card shows the real thing (the album)
    const scene = opts.scene && entry?.scenes?.find((s) => s.id === opts.scene);
    const def = scene ? { title: scene.label, demo: scene.demo } : entry;
    if (!def || !def.demo || typeof def.demo.render !== 'function') return null;
    if (open && !open.closed) open.close();
    const vars = Exp.trial() && Array.isArray(def.demo.variants) && def.demo.variants.length > 1 ? def.demo.variants : null;
    let variant = opts.variant || lastVar.get(id) || (def.demo.variants && def.demo.variants[0] && def.demo.variants[0].id) || null;
    const chips = () =>
      vars
        ? `<div class="exp-vars" role="radiogroup" aria-label="${esc(L('شكل تاني', 'Another look', 'شكل آخر'))}">${vars
            .map((v, i) => `<button type="button" class="exp-var${v.id === variant ? ' on' : ''}" role="radio" aria-checked="${v.id === variant}" data-exp-var="${esc(v.id)}"><b>${LETTERS()[i] || L.num(i + 1)}</b><span>${esc(txt(v.label))}</span></button>`)
            .join('')}</div>`
        : '';
    const tools = def.demo.inlineReplay && !vars ? '' : `<div class="exp-demo-tools">${chips()}<button type="button" class="exp-again" data-exp-again>${icon('refresh')}<span>${L('عيدها', 'Replay', 'أعِدها')}</span></button></div>`;
    const html = `${tools}
      <div class="exp-stage" data-exp-stage data-exp-id="${esc(id)}"></div>
      <div class="row-btns foot"><button class="btn" data-close data-exp-ok>${L('تمام', 'OK', 'حسنًا')}</button></div>`;
    let stops = [];
    const stopAll = () => {
      const s = stops;
      stops = [];
      for (const f of s) {
        try {
          f();
        } catch (e) {}
      }
    };
    const api = V.sheet({ title: `<span class="exp-t">${esc(txt(def.title))}</span>${Exp.trial() ? `<span class="exp-tag">${L('تجربة', 'Trial', 'تجربة')}</span>` : ''}`, cls: 'exp-demo', html });
    const stage = api.body.querySelector('[data-exp-stage]');
    api.id = id;
    api.runs = 0;
    api.variant = () => variant;
    const run = () => {
      stopAll();
      stage.innerHTML = '';
      const fx = Exp.fixture();
      const ctx = {
        id,
        trial: Exp.trial(),
        reduced: Exp.reduced(),
        replay: () => run(),
        // timers and clean-ups that end with the run (a replay, a chip, «تمام»)
        later: (fn, ms) => {
          const t = setTimeout(fn, ms);
          stops.push(() => clearTimeout(t));
          return t;
        },
        onStop: (fn) => stops.push(fn),
      };
      try {
        def.demo.render(fx, variant, stage, ctx);
        if (typeof def.demo.play === 'function') {
          const r = def.demo.play(fx, variant, stage, ctx);
          if (typeof r === 'function') stops.push(r);
          else if (r && typeof r.catch === 'function') r.catch((e) => console.error('Exp demo play', id, e));
        }
      } catch (e) {
        console.error('Exp demo', id, e);
      }
      api.runs++;
      stage.dataset.runs = String(api.runs);
      A.Lot && A.Lot.mount(stage);
    };
    api.replay = run;
    api.setVariant = (v) => {
      if (!vars || !vars.some((x) => x.id === v)) return;
      variant = v;
      lastVar.set(id, v);
      api.body.querySelectorAll('[data-exp-var]').forEach((b) => {
        const on = b.dataset.expVar === v;
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', String(on));
      });
      run();
    };
    api.body.addEventListener('click', (e) => {
      if (e.target.closest('[data-exp-again]')) run();
      const c = e.target.closest('[data-exp-var]');
      if (c) api.setVariant(c.dataset.expVar);
    });
    const offPref = Exp.onChange((d) => d.parent === id && !api.closed && run());
    const prevClose = api.onClose;
    api.onClose = () => {
      stopAll();
      offPref();
      if (open === api) open = null;
      prevClose && prevClose();
    };
    open = api;
    run();
    return api;
  };

  /* ---------- Settings. Each registry entry supplies its own still and preview. ---------- */
  const sw = (id, on, label) => `<label class="switch"><input type="checkbox" data-exp-sw="${esc(id)}" aria-label="${esc(label)}" ${on ? 'checked' : ''}><i></i></label>`;
  const pickOf = (id, row) => {
    const act = 'exp-pk-' + id;
    if (!V.actions[act]) V.actions[act] = (a) => Exp.set(id, a.dataset.v);
    if (row.renderPick) return row.renderPick(act, Exp.val(id));
    return V.pick(act, Exp.val(id), row.options.map((o) => [o.id, txt(o.label), o.desc ? txt(o.desc) : undefined].filter((x) => x !== undefined)), txt(row.title));
  };
  const preview = () => L('جرّبها', 'Preview', 'جرّبها');
  const follow = () => L('زي الحلقة', 'Follow circle', 'مثل الحلقة');
  const ok = () => `<div class="row-btns foot"><button class="btn" data-close>${L('تمام', 'OK', 'حسنًا')}</button></div>`;
  const art = (item) => item.thumb ? item.thumb(Exp.fixture()) : icon(item.icon || 'sparkle');
  // Keep the illustrated layers out of the live-update diff. Draw each still once, until the scene or palette changes.
  Exp.paintArt = (root) => {
    for (const el of root.querySelectorAll('.exp-try .exp-art:empty')) {
      const d = REG.get(el.closest('[data-exp]').dataset.exp);
      el.innerHTML = art(d.scenes ? d.current() : d);
    }
  };
  (V.after = V.after || []).push((scr) => {
    if (V.state.route === 'settings' && V.state.opts?.g === 'experience') Exp.paintArt(scr);
  });
  // `intro`: the same card in the introduction (intro.js): what it does, and its words open nothing
  const rowHtml = (d, intro) => {
    const id = esc(d.id), title = txt(d.title), on = Exp.on(d.switchId || d.id);
    const scene = d.scenes && d.current();
    const choice = scene && txt(scene.label);
    const key = [id, L.lang(), V.isDark(), scene?.id, d.thumbKey?.()].join('-');
    const prefix = scene && Exp.val(d.id) === 'circle' ? `<span class="exp-inherit">${esc(follow())} · </span>` : '';
    const sub = intro && (txt(d.line) || choice) ? esc(txt(d.line) || choice) : scene ? `<span>${prefix}${esc(choice)}</span>` : esc(txt(d.sub));
    const words = `<b>${esc(title)}</b><small>${sub}${intro ? '' : icon('fwd', 'flip-rtl')}</small>`;
    const ctl = d.switchId || d.kind === 'switch' ? sw(d.switchId || d.id, on, title) : scene ? '' : pickOf(d.id, d);
    const act = scene || d.subs.length ? 'exp-options' : d.open ? 'exp-try' : d.help ? 'exp-help' : 'exp-try';
    return `<section class="exp-row${on ? ' is-on' : ''}" data-exp="${id}" data-sg="${d.card}">
      <button type="button" class="exp-try" data-act="exp-try" data-id="${id}"${scene ? ` data-scene-id="${esc(scene.id)}"` : ''} aria-label="${esc(preview() + ' · ' + (choice || title))}">
        <div class="exp-art" data-key="${esc(key)}" data-rt-skip aria-hidden="true"></div><i aria-hidden="true">${icon('play')}</i>
      </button>
      ${intro ? `<div class="exp-info">${words}</div>` : `<button type="button" class="exp-info" data-act="${act}" data-id="${id}" aria-haspopup="dialog">${words}</button>`}${ctl}
    </section>`;
  };
  Exp.settingsRows = (intro = false) => A.S.me ? Exp.list().filter((d) => !d.scopeFor).map((d) => rowHtml(d, intro)).join('') : '';
  const helpLines = (d) => [].concat(typeof d.help === 'function' ? d.help() : d.help).map(txt).filter(Boolean)
    .map((l) => `<p class="lead">${esc(l)}</p>`).join('');
  const controls = (d) => {
    const top = d.kind === 'switch' ? sw(d.id, Exp.val(d.id), txt(d.title)) : pickOf(d.id, d);
    const parent = `<div class="exp-control"><b>${L('تشغيل', 'Enable', 'تفعيل')}</b>${top}</div>`;
    const rows = Exp.on(d.id) ? d.subs.map((s) => {
      const id = d.id + '.' + s.id, title = txt(s.title);
      const ctl = s.kind === 'switch' ? sw(id, Exp.val(id), title) : s.kind === 'pick' ? pickOf(id, s)
        : `<button type="button" class="btn ghost sm" data-act="exp-run" data-id="${esc(id)}">${esc(txt(s.label) || L('افتح', 'Open', 'افتح'))}</button>`;
      const name = s.renderPick ? '' : `<span>${esc(title)}${s.sub ? `<small>${esc(txt(s.sub))}</small>` : ''}</span>`;
      return `<div class="exp-control exp-subrow" data-exp-sub="${esc(id)}">${name}${ctl}</div>`;
    }).join('') : '';
    return `<div class="exp-controls">${parent}${rows}</div>${helpLines(d)}`;
  };

  // The two scopes share the same scene list. Following is a separate choice, even if a pin would look identical.
  const sceneControls = (d, shared, canShare) => {
    const mine = L('ليا', 'For me', 'لي'), all = L('للحلقة كلها', 'Whole circle', 'للحلقة كلها');
    const scope = canShare ? `<div class="seg exp-scope">
      <button type="button" data-scope="mine" class="${shared ? '' : 'on'}" aria-pressed="${!shared}">${icon('user')}${mine}</button>
      <button type="button" data-scope="circle" class="${shared ? 'on' : ''}" aria-pressed="${shared}">${icon('users')}${all}</button>
    </div>` : `<b class="exp-mine">${icon('user')}${mine}</b>`;
    const target = shared ? d.shared : d.id;
    const selected = Exp.val(target);
    const tick = (id) => selected === id ? `<i class="exp-tick" aria-hidden="true">${icon('check')}</i>` : '';
    const select = (id) => `data-act="exp-scene" data-id="${esc(target)}" data-v="${esc(id)}" aria-pressed="${selected === id}"`;
    const like = shared ? '' : `<button type="button" class="exp-follow" ${select('circle')}>${icon('users')}${follow()} · ${esc(txt(d.current(true).label))}${tick('circle')}</button>`;
    return `${scope}<div class="exp-scenes" role="group" aria-label="${shared ? all : mine}">
      ${d.scenes.map((s) => `<div class="exp-tile">
        <button type="button" class="exp-choose" ${select(s.id)}><div class="exp-art" aria-hidden="true">${art(s)}</div>${esc(txt(s.label))}${tick(s.id)}</button>
        <button type="button" class="exp-peek" data-act="exp-try" data-id="${esc(d.id)}" data-scene-id="${esc(s.id)}"
          aria-label="${esc(preview() + ' · ' + txt(s.label))}">${icon('play')}${preview()}</button>
      </div>`).join('')}
    </div>${like}`;
  };
  V.actions['exp-scene'] = (a) => Exp.set(a.dataset.id, a.dataset.v);
  V.actions['exp-options'] = (a) => {
    const d = REG.get(a.dataset.id);
    if (!d) return;
    let shared = false;
    const draw = (body) => {
      const canShare = d.shared && REG.get(d.shared)?.visible();
      if (!canShare) shared = false;
      V.patch(body, (d.scenes ? sceneControls(d, shared, canShare) : controls(d)) + ok());
    };
    V.sheet({
      cls: 'exp-options', title: esc(txt(d.title)), onData: draw,
      onMount(body) {
        draw(body);
        body.addEventListener('click', (e) => {
          const b = e.target.closest('[data-scope]');
          if (!b) return;
          shared = b.dataset.scope === 'circle';
          draw(body);
        });
      },
    });
  };
  // under the trial flag, «عن التطبيق» says this copy never updates itself (update.js's updater is off)
  const trialRow = () =>
    Exp.trial()
      ? `<div class="set-row upd-row exp-trial-ver"><span>${icon('sparkle')}<span><span class="upd-v">${L('نسخة تجربة — مش هتتحدّث لوحدها', 'Trial copy — it never updates itself', 'نسخة تجربة — لن تتحدّث تلقائيًا')}</span></span></span></div>`
      : '';
  const baseExtra = V.extraSettings;
  V.extraSettings = () => (baseExtra ? baseExtra() : '') + trialRow();

  V.actions['exp-try'] = (a) => {
    if (A.Use) A.Use.hit('scn.try');
    Exp.demo(a.dataset.id, { scene: a.dataset.sceneId });
  };
  V.actions['exp-open'] = () => V.go('settings', { g: 'experience' });
  V.actions['exp-run'] = (a) => {
    const r = parse(a.dataset.id);
    if (r && typeof r.row.run === 'function') r.row.run();
  };
  V.actions['exp-help'] = (a) => {
    const d = REG.get(a.dataset.id);
    if (!d || !d.help) return;
    V.sheet({ title: esc(txt(d.title)), cls: 'set-help-sh', html: helpLines(d) + ok() });
  };
  document.addEventListener('change', (e) => {
    const id = e.target && e.target.dataset && e.target.dataset.expSw;
    if (id) Exp.set(id, e.target.checked);
  });

  /* ---------- the trial pill in the top bar (trial build only) ---------- */
  (V.hudExtras = V.hudExtras || []).push(() =>
    Exp.trial() ? `<button type="button" class="exp-hud" data-act="exp-open" aria-label="${esc(Exp.title())}"><i aria-hidden="true">🧪</i><span>${L('تجربة', 'Trial', 'تجربة')}</span></button>` : '',
  );
})();
