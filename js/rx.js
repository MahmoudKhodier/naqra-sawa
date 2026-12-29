/* Reactions everywhere, like Facebook's: a tap on the reaction button is a 👍 (a tap again takes it back); holding
   it brings up the bar of animated emoji (the same as on a line of the book) — slide the finger across and let go
   on one, or tap one; the bar also shows who reacted with what. One reaction per member per thing.
   Kinds register how to read and write their reactions: V.rxKind(name, { list(id) → [{u, e}], set(id, e) }), and
   V.rxPill(kind, id) draws the button. Notes, replies, chat messages and «خلّص الورد/الكتاب» in the news use it;
   the book's lines use the same emoji (reader.js). */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V } = A;
  const esc = U.esc;

  /* Ten, in two rows of five (the bar is a 5×2 grid everywhere): the everyday five on top, the heavier ones under
     them, 💔 far from 😭. Older apps get the new ones as plain emoji strings (they print them; their bar has no cell
     for them). */
  V.RX = ['👍', '❤️', '😂', '😮', '😭', '🔥', '🤯', '🤔', '🤲', '💔'];
  const RX_SET = new Set(V.RX);
  V.rxName = () => ({ '👍': L('عجبني', 'Like', 'أعجبني'), '❤️': L('حبيته', 'Love', 'أحببته'), '😂': L('ضحكني', 'Haha', 'أضحكني'), '😮': L('واو', 'Wow'), '😭': L('بكّاني', 'Made me cry', 'أبكاني'), '🔥': L('نار', 'Fire', 'رائع'), '🤯': L('دماغي طارت', 'Mind blown', 'أذهلني'), '🤔': L('خلّاني أفكّر', 'Made me think', 'جعلني أفكّر'), '🤲': L('يا رب', 'Amen', 'آمين'), '💔': L('وجع قلبي', 'Heartbreaking', 'أوجع قلبي') });
  V.RX_COL = { '👍': '#3b82f6', '❤️': '#ff3355', '😂': '#ffcc3d', '😮': '#ffcc3d', '😭': '#4aa8ff', '🔥': '#ff7a1a', '🤯': '#ffb02e', '🤔': '#ffcc3d', '🤲': '#ffb02e', '💔': '#ff4d6d' };
  /* Curated expanded emoji categories for reading & conversation (~56 emojis), plus recently used custom emojis. */
  V.RX_GROUPS = () => [
    { id: 'faces', t: L('وجوه', 'Faces', 'وجوه'), list: ['😊', '🥰', '😍', '🤩', '🥹', '😅', '🤣', '😎', '😏', '🫠', '😬', '😤'] },
    { id: 'warmth', t: L('حب ودفا', 'Warmth', 'محبة ودفء'), list: ['🤍', '💛', '💙', '💚', '💜', '🌹', '✨', '🌟', '💫', '🫶'] },
    { id: 'reading', t: L('قراية وأفكار', 'Reading & Ideas', 'قراءة وأفكار'), list: ['📚', '📖', '🔖', '✍️', '💡', '🧠', '🎯', '📌', '🧐', '📝', '☕', '🫖'] },
    { id: 'cheers', t: L('تحية وتشجيع', 'Hands & Cheers', 'تحية وتشجيع'), list: ['👏', '🙌', '🤝', '💪', '🙏', '👌', '✌️', '🫡', '🎉', '🥳', '🏆', '💐'] },
    { id: 'more', t: L('تفاعلات', 'More', 'تفاعلات'), list: ['💯', '👀', '⚡', '🌈', '🌙', '🫂', '😌', '🫣', '🤷', '🤭'] },
  ];
  const recentKey = () => (S.me ? 'rxRecent:' + S.me : 'rxRecent');
  const getRecent = () => {
    const a = U.store.get(recentKey(), []);
    return Array.isArray(a) ? a.filter((x) => typeof x === 'string' && x && x.length <= 16 && !RX_SET.has(x)) : [];
  };
  V.rxRemember = (e) => {
    if (!e || RX_SET.has(e) || String(e).length > 16) return;
    const next = [e, ...getRecent().filter((x) => x !== e)].slice(0, 10);
    U.store.set(recentKey(), next);
  };
  /* The grid of the bar, shared with the reader's line bar (extra(e) adds attributes to each button), plus an edged
     «+ المزيد» button that opens the categorized emoji drawer, and one label pill above the bar (.rx-cap). */
  V.rxGrid = (mine, extra = () => '') => {
    const names = V.rxName();
    return `<div class="rx-pick">${V.RX.map((e, i) => `<button type="button" class="rx-i${mine === e ? ' on' : ''}" style="animation-delay:${(i % 5) * 24 + Math.floor(i / 5) * 45}ms" data-e="${e}" ${extra(e)} aria-label="${names[e]}"${mine === e ? ' aria-pressed="true"' : ''}><i class="lot" data-lot="${A.Lot ? A.Lot.code(e) : ''}" data-still="rest" data-fb="${e}"></i></button>`).join('')}</div><button type="button" class="rx-more" data-rx-more aria-expanded="false" aria-label="${L('المزيد من التفاعلات', 'More reactions', 'المزيد من التفاعلات')}">${U.icon('plus')}<span>${L('المزيد', 'More', 'المزيد')}</span></button><div class="rx-drawer" data-rx-drawer data-mine="${esc(mine || '')}" hidden></div><span class="rx-cap" aria-hidden="true"></span>`;
  };
  const drawerHtml = (mine, extraAttr) => {
    const rec = getRecent();
    const groups = rec.length ? [{ id: 'recent', t: L('مؤخرًا', 'Recent', 'مؤخرًا'), list: rec }, ...V.RX_GROUPS()] : V.RX_GROUPS();
    return groups
      .map(
        (g) => `<div class="rx-dg" data-g="${esc(g.id)}"><span class="rx-dl">${esc(g.t)}</span><div class="rx-dgrid">${g.list
          .map((e) => `<button type="button" class="rx-d-i${mine === e ? ' on' : ''}" data-e="${esc(e)}"${extraAttr} aria-label="${esc(e)}"${mine === e ? ' aria-pressed="true"' : ''}>${esc(e)}</button>`)
          .join('')}</div></div>`
      )
      .join('');
  };
  const copyAttrs = (el) => {
    const sample = el.querySelector('.rx-i');
    if (!sample) return '';
    let out = '';
    for (const k of ['data-act', 'data-p', 'data-k']) {
      const v = sample.getAttribute(k);
      if (v != null) out += ` ${k}="${esc(v)}"`;
    }
    return out;
  };
  const clampBar = (el) => {
    if (el.classList.contains('fix')) {
      const w = el.offsetWidth, h = el.offsetHeight;
      const curL = parseFloat(el.style.left) || 16;
      const curT = parseFloat(el.style.top) || 8;
      el.style.left = U.clamp(curL, 12, Math.max(12, innerWidth - w - 12)) + 'px';
      el.style.top = U.clamp(curT, 8, Math.max(8, innerHeight - h - 8)) + 'px';
      el.classList.toggle('cap-dn', parseFloat(el.style.top) < 40);
    } else if (el.offsetParent) {
      const pr = el.offsetParent.getBoundingClientRect();
      const w = el.offsetWidth, h = el.offsetHeight;
      const curL = parseFloat(el.style.left) || 16;
      const curT = parseFloat(el.style.top) || 8;
      el.style.left = U.clamp(curL, 12, Math.max(12, pr.width - w - 12)) + 'px';
      el.style.top = U.clamp(curT, 8, Math.max(8, pr.height - h - 8)) + 'px';
      el.classList.toggle('cap-dn', pr.top + parseFloat(el.style.top) < 40);
    }
  };
  const toggleDrawer = (el, force) => {
    const btn = el.querySelector('[data-rx-more]');
    const dr = el.querySelector('[data-rx-drawer]');
    if (!btn || !dr) return;
    const open = force != null ? !!force : dr.hidden;
    if (open && !dr.firstElementChild) dr.innerHTML = drawerHtml(dr.dataset.mine || '', copyAttrs(el));
    dr.hidden = !open;
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.classList.toggle('on', open);
    el.classList.toggle('rx-expanded', open);
    if (open) clampBar(el);
  };
  /* «شيل تفاعلي»: at the end of the who-reacted row (a tap on my lit emoji takes it back too). */
  V.rxOff = (extra = '') => `<button type="button" class="rx-off" data-e="" ${extra} aria-label="${L('شيل تفاعلي', 'Remove mine', 'أزل تفاعلي')}" title="${L('شيل تفاعلي', 'Remove mine', 'أزل تفاعلي')}">${U.icon('close')}</button>`;
  /* The cells rest on the whole glyph (climb 52 r3); the one named (under the finger or the mouse) plays its loop. */
  V.rxCap = (el, b) => {
    if (el._rxHot !== (b || null) && A.Lot && A.Lot.wake) {
      if (el._rxHot) A.Lot.wake(el._rxHot.querySelector('.lot'), false);
      if (b) A.Lot.wake(b.querySelector('.lot'), true);
      el._rxHot = b || null;
    }
    const cap = el.querySelector('.rx-cap');
    if (!cap) return;
    if (b) cap.textContent = V.rxName()[b.dataset.e] || b.dataset.e;
    el.classList.toggle('capon', !!b);
  };
  /* The button nearest the finger, in both directions; null when the finger is away from the grid. */
  V.rxNear = (el, cx, cy) => {
    const row = el.querySelector('.rx-pick');
    if (!row) return null;
    const rr = row.getBoundingClientRect();
    if (!(cy >= rr.top - 52 && cy <= rr.bottom + 28 && cx >= rr.left - 18 && cx <= rr.right + 18)) return null;
    let on = null, best = 1e9;
    for (const b of el.querySelectorAll('.rx-i')) {
      const br = b.getBoundingClientRect();
      const d = Math.hypot(cx - (br.left + br.width / 2), cy - (br.top + br.height / 2));
      if (d < best) (best = d), (on = b);
    }
    return on;
  };
  /* A mouse over the grid names the emoji in the same pill; the pill goes under the bar when there's no room above. */
  V.rxBarReady = (el, top) => {
    el.classList.toggle('cap-dn', top < 40);
    el.addEventListener('pointerover', (ev) => ev.pointerType !== 'touch' && !el.classList.contains('hovering') && V.rxCap(el, ev.target.closest('.rx-i')));
    el.addEventListener('pointerleave', (ev) => ev.pointerType !== 'touch' && !el.classList.contains('hovering') && V.rxCap(el, null));
    el.addEventListener('click', (ev) => {
      const more = ev.target.closest('[data-rx-more]');
      if (more) {
        ev.preventDefault();
        ev.stopPropagation();
        toggleDrawer(el);
      }
      // a pick is remembered once, where it is made: pick() here, the reader's rxSet for a line (notes71 B6)
    });
  };
  const kinds = {};
  V.rxKind = (name, def) => (kinds[name] = def);
  /* Reactions made with no connection wait on this phone (and show as made) until they go through, in a box per
     circle (rxQueue:<circle>:<me>): sent in another circle they would be refused there and lost. The old box
     (rxQueue:<me>, before 2026-12-02) is read once into the circle open then, where it would have gone before. */
  const OLD_QKEY = () => 'rxQueue:' + S.me;
  const circleId = () => (A.P && A.P.circle && A.P.circle() && A.P.circle().id) || '';
  const QKEY = () => (circleId() && S.me ? `rxQueue:${circleId()}:${S.me}` : OLD_QKEY());
  const queue = () => {
    const k = QKEY();
    if (k !== OLD_QKEY()) {
      const old = U.store.get(OLD_QKEY(), null);
      if (old) {
        const q = U.store.get(k, []) || [];
        U.store.set(k, [...q, ...old.filter((o) => !q.some((x) => x.kind === o.kind && x.id === o.id))]);
        U.store.del(OLD_QKEY());
      }
    }
    return U.store.get(k, []) || [];
  };
  const queued = (kind, id) => queue().find((q) => q.kind === kind && q.id === id);
  // (a reaction someone left on their own thing, from before that was stopped, doesn't count or show)
  const listOf = (kind, id) => {
    try {
      const own = kinds[kind] && kinds[kind].owner ? kinds[kind].owner(id) : '';
      let list = ((kinds[kind] && kinds[kind].list(id)) || []).filter((x) => !own || x.u !== own);
      const q = queued(kind, id);
      if (q) list = [...list.filter((x) => x.u !== S.me), ...(q.e ? [{ u: S.me, e: q.e }] : [])];
      return list;
    } catch (e) {
      return [];
    }
  };
  const offlineError = (er) => !er || !er.code || !['invalid_argument', 'too_large', 'quota_exceeded', 'resource_exhausted'].includes(er.code);
  let flushing = false;
  V.rxFlush = async () => {
    if (flushing || !S.me || !circleId() || !navigator.onLine) return;
    const q = queue();
    if (!q.length) return;
    flushing = true;
    try {
      for (const it of q) {
        try {
          await kinds[it.kind].set(it.id, it.e);
        } catch (er) {
          if (offlineError(er)) break; // still no connection: try again later
        }
        U.store.set(QKEY(), queue().filter((x) => !(x.kind === it.kind && x.id === it.id && x.at === it.at)));
      }
    } finally {
      flushing = false;
      V.render && V.render();
    }
  };
  window.addEventListener('online', () => setTimeout(V.rxFlush, 800));
  V.after = V.after || [];
  let booted = false;
  V.after.push(() => !booted && S.loaded && S.loaded.notes && ((booted = true), setTimeout(V.rxFlush, 1500))); // what waited from last time
  setInterval(() => queue().length && V.rxFlush(), 30000);

  /* Whose thing it is: nobody reacts to their own (they can still see who reacted). */
  const ownerOf = (kind, id) => {
    try {
      return (kinds[kind] && kinds[kind].owner && kinds[kind].owner(id)) || '';
    } catch (e) {
      return '';
    }
  };
  /* The button. Nothing yet: a grey 👍 (nothing at all on my own things). Some: the emoji used (mine first) and
     how many. On my own things it only shows who reacted. Its width doesn't jump when the count appears. */
  V.rxPill = (kind, id, opts = {}) => {
    const list = listOf(kind, id);
    const own = ownerOf(kind, id) === S.me;
    if (own && !list.length) return opts.keep ? '<span class="rxp-gap"></span>' : '';
    const mine = (list.find((x) => x.u === S.me) || {}).e || '';
    const counts = {};
    for (const x of list) counts[x.e] = (counts[x.e] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).map((x) => x[0]).filter((e) => e !== mine);
    const shown = (mine ? [mine, ...top] : top).slice(0, 3);
    const names = V.rxName();
    const label = own ? L('مين اتفاعل', 'Who reacted', 'من تفاعل') : mine ? names[mine] || mine : L('تفاعل', 'React', 'تفاعل');
    return `<button type="button" class="pill rxp${mine ? ' on' : ''}${own ? ' own' : ''}${opts.cls ? ' ' + opts.cls : ''}" data-rx="${esc(kind)}" data-rx-id="${esc(id)}"${own ? ' data-rx-own="1"' : ''} aria-label="${esc(label)}${list.length ? ' • ' + L.num(list.length) : ''}"${D.canWrite() ? '' : ' disabled'}>
      ${shown.length ? `<span class="rxp-top">${shown.map((e) => `<i>${e}</i>`).join('')}</span><span class="rxp-n">${L.num(list.length)}</span>` : '<span class="rxp-me off">👍</span>'}</button>`;
  };

  /* The reactions as words to read, not a button (the weekly recap's compact note, circle-r4-3): the emoji used
     (up to 3) and how many; '' when none. */
  V.rxSum = (kind, id) => {
    const list = listOf(kind, id);
    if (!list.length) return '';
    const counts = {};
    for (const x of list) counts[x.e] = (counts[x.e] || 0) + 1;
    const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 3);
    return `<span class="rx-sum${list.some((x) => x.u === S.me) ? ' on' : ''}" role="img" aria-label="${esc(`${L.num(list.length)} ${L('تفاعل', 'reactions', 'تفاعل')}`)}"><span class="rxp-top">${top.map((e) => `<i>${e}</i>`).join('')}</span><span class="rxp-n">${L.num(list.length)}</span></span>`;
  };

  async function pick(kind, id, e, from) {
    const k = kinds[kind];
    if (!k || !D.canWrite() || ownerOf(kind, id) === S.me) return;
    if (U.buzz) U.buzz('soft');
    if (e) V.rxRemember(e);
    if (e && from) burst(e, from);
    if (e && A.Use) A.Use.hit('rx');
    const wait = (msg) => {
      U.store.set(QKEY(), [...queue().filter((x) => !(x.kind === kind && x.id === id)), { kind, id, e, at: Date.now() }]);
      V.render && V.render();
      if (msg) U.toast(L('هيتبعت لما النت يرجع', 'Sends once you’re online', 'يُرسل عند عودة الاتصال'));
    };
    if (!navigator.onLine) return wait(true);
    try {
      await k.set(id, e);
      if (e) U.chime && U.chime('soft');
      if (queued(kind, id)) U.store.set(QKEY(), queue().filter((x) => !(x.kind === kind && x.id === id)));
    } catch (er) {
      if (offlineError(er)) wait(true); // the data layer already said why when it's anything else
    }
  }
  // from elsewhere (a message's ⋯ emoji row, n68 idea 21): pick e ('' takes mine back), the burst at `from` {x, y};
  // my emoji on it now ('' none)
  V.rxPick = (kind, id, e, from) => pick(kind, id, e, from);
  V.rxMine = (kind, id) => (listOf(kind, id).find((x) => x.u === S.me) || {}).e || '';
  /* The picked emoji pops up from where it was picked, with a few dots. */
  function burst(e, at) {
    const f = document.createElement('div');
    f.className = 'rx-fly';
    f.style.left = at.x + 'px';
    f.style.top = at.y + 'px';
    document.body.appendChild(f);
    if (A.Lot && RX_SET.has(e)) A.Lot.play(f, A.Lot.code(e), { fallback: e, detached: true });
    else f.textContent = e;
    f.animate([{ transform: 'scale(.6)', opacity: 1 }, { transform: 'translateY(-50px) scale(1.5)', opacity: 1, offset: 0.6 }, { transform: 'translateY(-70px) scale(1.1)', opacity: 0 }], { duration: 700, easing: 'ease-out', fill: 'forwards' }).finished.then(() => f.remove());
    for (let i = 0; i < 8; i++) {
      const d = document.createElement('i');
      d.className = 'rx-dot';
      d.style.background = V.RX_COL[e] || '#ffcc3d';
      d.style.left = at.x + 'px';
      d.style.top = at.y + 'px';
      document.body.appendChild(d);
      const ang = (i / 8) * Math.PI * 2, dist = 20 + Math.random() * 14;
      d.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist}px) scale(.3)`, opacity: 0 }], { duration: 480, easing: 'ease-out', fill: 'forwards' }).finished.then(() => d.remove());
    }
  }

  /* The bar 8px under the button (over it when the screen's foot is too near), with a caret aimed at the button,
     which stays in view and lit while the bar is open (notes-r6-1: it opened over the card above and covered a
     lit pill there, so it was unclear which note it was for). dragging: the finger is still down. */
  let bar = null;
  const GAP = 8;
  const lightBtn = (b) => {
    for (const x of document.querySelectorAll('.rx-open')) if (x !== b) x.classList.remove('rx-open');
    if (b && b.classList) b.classList.add('rx-open');
  };
  const placeBar = (el, r, up) => {
    const w = el.offsetWidth, h = el.offsetHeight;
    const left = U.clamp(r.left + r.width / 2 - w / 2, 16, innerWidth - w - 16);
    if (up == null) up = r.bottom + GAP + h > innerHeight - 8 && r.top - GAP - h >= 8;
    const top = up ? r.top - GAP - h : Math.max(8, Math.min(innerHeight - h - 8, r.bottom + GAP));
    el.style.left = left + 'px';
    el.style.top = top + 'px';
    el.classList.toggle('up', up);
    el.style.setProperty('--cx', U.clamp(r.left + r.width / 2 - left, 24, w - 24) + 'px');
    return { up, top };
  };
  function closeBar() {
    if (!bar) return;
    const b = bar;
    bar = null;
    if (b.stop) b.stop();
    lightBtn(null);
    b.el.classList.add('out');
    setTimeout(() => b.el.remove(), 180);
  }
  V.rxClose = closeBar;
  /* The page scrolls or is drawn again under an open bar (notes-r5-8): it follows its button (found again by its
     data-rx / data-rx-id once a redraw replaced it), on the side it opened on, so it never sits over the card's own
     buttons and words; once the button leaves the screen the bar closes. A scroll inside the bar (the row of who
     reacted) or a slide in progress leaves it be. */
  let follow = 0;
  const btnRect = () => {
    let r = bar.btn.getBoundingClientRect();
    if (r.width || r.height) return r;
    const now = document.querySelector(`[data-rx="${CSS.escape(bar.kind)}"][data-rx-id="${CSS.escape(bar.id)}"]`);
    if (!now) return null;
    bar.btn = now;
    lightBtn(now);
    r = now.getBoundingClientRect();
    return r.width || r.height ? r : null;
  };
  const followSoon = () => {
    if (!bar || bar.stop || follow) return;
    follow = requestAnimationFrame(() => {
      follow = 0;
      if (!bar || bar.stop) return;
      const r = btnRect();
      if (!r) return; // nowhere to go: it stays where it is
      if (r.bottom < 0 || r.top > innerHeight) return closeBar();
      // a redraw that patched the pill in place took its lit class off: light it again
      const real = bar.btn.classList ? bar.btn : bar.btn.el;
      if (real && real.classList && !real.classList.contains('rx-open')) lightBtn(real);
      placeBar(bar.el, r, bar.up);
    });
  };
  document.addEventListener('scroll', (e) => !(bar && e.target && e.target.nodeType === 1 && bar.el.contains(e.target)) && followSoon(), { capture: true, passive: true });
  V.after = V.after || [];
  V.after.push(() => followSoon());
  addEventListener('resize', followSoon);
  /* Open the bar for something from elsewhere (a message's ⋯ menu), anchored on el. */
  V.rxOpen = (el, kind, id, opts = {}) => {
    openBar({ dataset: { rx: kind, rxId: id }, getBoundingClientRect: () => el.getBoundingClientRect(), el }, false);
    if (opts && opts.expand && bar && bar.el) toggleDrawer(bar.el, true);
  };
  function openBar(btn, dragging, x0, y0) {
    closeBar();
    try { window.getSelection().removeAllRanges(); } catch (e) {}
    const kind = btn.dataset.rx, id = btn.dataset.rxId;
    const list = listOf(kind, id);
    const own = ownerOf(kind, id) === S.me; // my own: who reacted, nothing to pick
    const mine = (list.find((x) => x.u === S.me) || {}).e || '';
    const el = document.createElement('div');
    el.className = 'rx-bar fix';
    el.id = 'rx-gbar';
    el.innerHTML = `<i class="rx-caret" aria-hidden="true"></i>${list.length ? `<div class="rx-who">${list.slice(0, 24).map((r) => `<span title="${esc(D.name(r.u))}">${D.avatar(r.u, 'xs')}<b>${esc(r.e)}</b></span>`).join('')}${mine && !own ? V.rxOff() : ''}</div>` : ''}
      ${own ? (list.length ? '' : `<p class="rx-none muted sm">${L('لسه محدش اتفاعل', 'No reactions yet', 'لا تفاعلات بعد')}</p>`) : V.rxGrid(mine)}`;
    document.body.appendChild(el);
    if (A.Lot) A.Lot.mount(el);
    else el.querySelectorAll('.lot').forEach((i) => (i.textContent = i.dataset.fb));
    const { up, top } = placeBar(el, btn.getBoundingClientRect());
    V.rxBarReady(el, top);
    lightBtn(btn.classList ? btn : btn.el);
    bar = { el, kind, id, btn, up };
    el.addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-e]');
      if (!b) return;
      ev.stopPropagation();
      const rr = b.getBoundingClientRect();
      closeBar();
      const e = b.dataset.e && b.dataset.e === mine ? '' : b.dataset.e; // my lit one again: take it back
      pick(kind, id, e, { x: rr.left + rr.width / 2, y: rr.top + rr.height / 2 });
    });
    if (!dragging || own) return;
    // slide across while the finger is down; letting go on an emoji picks it, anywhere else leaves the bar open
    let moved = false, cur = null;
    const hover = (cx, cy) => {
      if (!moved && Math.hypot(cx - x0, cy - y0) < 14) return null;
      moved = true;
      const on = V.rxNear(el, cx, cy);
      for (const b of el.querySelectorAll('.rx-i')) b.classList.toggle('hov', b === on);
      el.classList.toggle('hovering', !!on);
      V.rxCap(el, on);
      if (on && on !== cur) U.buzz(8);
      cur = on;
      return on;
    };
    const done = () => {
      document.removeEventListener('touchmove', tmv, { passive: false });
      document.removeEventListener('touchend', tend);
      document.removeEventListener('touchcancel', tend);
      document.removeEventListener('pointermove', pmv);
      document.removeEventListener('pointerup', pup);
      if (bar && bar.el === el) bar.stop = null;
    };
    const lift = (cx, cy) => {
      done();
      if (!bar || bar.el !== el) return;
      const on = cx == null ? null : hover(cx, cy);
      el.classList.remove('hovering');
      V.rxCap(el, null);
      for (const b of el.querySelectorAll('.rx-i.hov')) b.classList.remove('hov');
      if (on) {
        const rr = on.getBoundingClientRect();
        closeBar();
        pick(kind, id, on.dataset.e === mine ? '' : on.dataset.e, { x: rr.left + rr.width / 2, y: rr.top + rr.height / 2 });
      }
    };
    const tmv = (ev) => {
      if (ev.cancelable) ev.preventDefault();
      const t = ev.touches[0];
      if (t) hover(t.clientX, t.clientY);
    };
    const tend = (ev) => {
      const t = ev.changedTouches && ev.changedTouches[0];
      lift(ev.type === 'touchend' && t ? t.clientX : null, t ? t.clientY : null);
    };
    const pmv = (ev) => ev.pointerType !== 'touch' && hover(ev.clientX, ev.clientY);
    const pup = (ev) => ev.pointerType !== 'touch' && lift(ev.clientX, ev.clientY);
    document.addEventListener('touchmove', tmv, { passive: false });
    document.addEventListener('touchend', tend);
    document.addEventListener('touchcancel', tend);
    document.addEventListener('pointermove', pmv);
    document.addEventListener('pointerup', pup);
    bar.stop = done;
  }

  /* The button: a tap is 👍 (or takes mine back); holding opens the bar. */
  let lp = null, heldAt = 0;
  document.addEventListener('pointerdown', (e) => {
    if (bar && !e.target.closest('#rx-gbar')) closeBar();
    const btn = e.target.closest('[data-rx]');
    if (!btn || btn.disabled || !e.isPrimary) return;
    lp = { btn, x: e.clientX, y: e.clientY };
    document.documentElement.classList.add('rx-hold'); // no text selection while the finger is on it
    lp.t = setTimeout(() => {
      if (!lp) return;
      heldAt = Date.now();
      U.buzz(12);
      openBar(lp.btn, true, lp.x, lp.y);
      lp = null;
    }, 420);
  });
  const cancel = () => {
    if (lp) clearTimeout(lp.t);
    lp = null;
  };
  const unhold = () => setTimeout(() => !lp && !(bar && bar.stop) && document.documentElement.classList.remove('rx-hold'), 50);
  document.addEventListener('pointerup', unhold);
  document.addEventListener('touchend', unhold);
  document.addEventListener('selectstart', (e) => {
    if (lp || (bar && bar.stop)) e.preventDefault();
  });
  document.addEventListener('pointermove', (e) => lp && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 10 && cancel());
  document.addEventListener('pointercancel', cancel);
  document.addEventListener('scroll', cancel, true);
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-rx]');
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    cancel();
    if (Date.now() - heldAt < 700) return; // the click that ends a hold
    if (btn.disabled) return;
    if (btn.dataset.rxOwn) return openBar(btn, false); // my own: who reacted
    const list = listOf(btn.dataset.rx, btn.dataset.rxId);
    const mine = (list.find((x) => x.u === S.me) || {}).e || '';
    const r = btn.getBoundingClientRect();
    pick(btn.dataset.rx, btn.dataset.rxId, mine ? '' : '👍', mine ? null : { x: r.left + r.width / 2, y: r.top });
  }, true);
  document.addEventListener('contextmenu', (e) => {
    if (e.target.closest('[data-rx]') || Date.now() - heldAt < 900) e.preventDefault();
  });

  /* ---------- the kinds ---------- */
  // a note: rx (member → emoji); likes (member → time) is kept for older apps and counted as 👍
  V.rxKind('note', {
    owner: (id) => (S.notes.get(id) || {}).by,
    list: (id) => {
      const n = S.notes.get(id);
      if (!n) return [];
      const rx = n.rx || {}, likes = n.likes || {};
      const out = [];
      for (const u of new Set([...Object.keys(rx), ...Object.keys(likes)])) {
        if (!likes[u]) continue; // taken back (here, or by an older app)
        out.push({ u, e: rx[u] || '👍' });
      }
      return out;
    },
    set: (id, e) => D.update(`notes/${id}`, { likes: { [S.me]: e ? U.nowIso() : false }, rx: { [S.me]: e } }),
  });
  // a reply to a note: rrx (reply → member → emoji); id = noteId|replyId. When each was made sits beside it in
  // rrx['at:' + reply] (member → time), so the reply's author sees it as new in «الجديد ليك» (the guard lets each
  // member change only their own key there too; older apps never read it: no reply has that id)
  V.rxKind('rep', {
    owner: (id) => {
      const [nid, rid] = id.split('|');
      return (((S.notes.get(nid) || {}).replies || {})[rid] || {}).by;
    },
    list: (id) => {
      const [nid, rid] = id.split('|');
      const n = S.notes.get(nid);
      const m = (n && n.rrx && n.rrx[rid]) || {};
      return Object.entries(m).filter(([, e]) => e).map(([u, e]) => ({ u, e }));
    },
    set: (id, e) => {
      const [nid, rid] = id.split('|');
      return D.update(`notes/${nid}`, { rrx: { [rid]: { [S.me]: e }, ['at:' + rid]: { [S.me]: e ? U.nowIso() : false } } });
    },
  });
  // a chat message: react (emoji → member → true); the older names (heart, fire…) read as their emoji
  const OLD = { heart: '❤️', fire: '🔥', clap: '👏', idea: '💡', laugh: '😂' };
  V.rxKind('msg', {
    owner: (id) => (S.msgs.find((x) => x.id === id) || {}).by,
    list: (id) => {
      const m = S.msgs.find((x) => x.id === id);
      const out = [], seen = new Set();
      for (const [k, us] of Object.entries((m && m.react) || {}))
        for (const [u, on] of Object.entries(us || {}))
          if (on && !seen.has(u)) {
            seen.add(u);
            out.push({ u, e: OLD[k] || k });
          }
      return out;
    },
    set: (id, e) => {
      const m = S.msgs.find((x) => x.id === id);
      const react = {};
      for (const [k, us] of Object.entries((m && m.react) || {})) if (us && us[S.me]) react[k] = { [S.me]: false };
      if (e) react[e] = { [S.me]: true };
      return D.update(`msgs/${id}`, { react });
    },
  });
  // «خلّص الورد» / «خلّص الكتاب» in the news: a doc per member and event (col 'evrx'); the first reaction to a
  // friend's also sends them a cheer, as the old «شجّع» button did
  const evId = (k) => `${U.hash(k).toString(36)}-${S.me}`;
  V.rxKind('ev', {
    owner: (k) => String(k).split('|')[1],
    list: (k) => [...(S.evrx || new Map()).values()].filter((r) => r.k === k && r.e && S.members.has(r.by)).map((r) => ({ u: r.by, e: r.e })),
    set: async (k, e) => {
      if (!e) return D.del(`evrx/${evId(k)}`);
      const had = [...(S.evrx || new Map()).values()].some((r) => r.k === k && r.by === S.me);
      await D.set(`evrx/${evId(k)}`, { k, e, by: S.me, at: U.nowIso() });
      const [, to, b, wid] = k.split('|');
      if (!had && to && to !== S.me && V.poke) V.poke(to, 'cheer', { b, wid: wid || '', quiet: true, why: 'rx' });
    },
  });
})();
