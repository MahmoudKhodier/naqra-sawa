/* «مسرح الختام» (notes70 P2; spec `.ui-climb/notes70/spec-v2.md` §4 D, §7, §8; brief `notes70/build-p2.md`):
   the one closing coordinator, the reading desk (notes72), the weekly scene, and the «أطول قعدة» badges.
   - `Exp.onReaderClose(snap)` is called by `R.close` (reader.js, a marked block) before the session is dropped. With
     «مسرح الختام» Off it answers false and the close is today's, untouched (summary at 250 ms, `V.autoDone` and its
     toast at 1.5 s, unlocks when nothing is open). On, it is the only place that decides what shows after a book:
       1. a book finished in this sitting: its own sheet (`V.finishBook` → «خلّصت الكتاب!») and nothing after it;
       2. a silent close, or a sheet already up: nothing (never two sheets on top of each other);
       3. a deliberate close with ≥3 new pages, or ≥60 s and ≥1 page, or a portion that became whole: the Stage at
          250 ms; `V.autoDoneCandidates` names «الورد ٥ ✓» inline and its 1.5 s toast is skipped once (it still saves).
     A level-up waits behind the Stage (`V.levelUp`), so do the unlocks (`A.Play.busy()` is true while it shows);
     they come once it is closed. Stale timers drop on reopening, navigating or switching circles.
   - «أطول قعدة»: one opening of the reader = one sitting; its pages = the pages it counted, net of «شيل من المقروء».
     Only while «مسرح الختام» is On: the sitting's pages carry its id in the reading outbox (`sit`, reader.js flush),
     and once none of them waits there (sent and credited) the tiers reached (10 / 20 / 40) go into
     `S.priv.sitTiers = {"10": ISO, …}` (monotonic, `D.privUpdate`; read from all my circles: platform.js, tiersOf).
     Earned ones stay when it is turned Off. +0 XP.
   - Prefs: `stage` (switch, On by default) and `stage.week` «مشهد الأسبوع» (a sub-switch: On once «مسرح الختام» is, orchestrator).
   - Marks on this phone: `expSitPend:<me>` (sittings waiting for their pages, whichever circle is open), `hitMark:<week>`
     (`V.circleKey`: how far this phone's weekly scene already played, so a hit never plays twice). */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G, Exp } = A;
  if (!Exp) return;
  const esc = U.esc;
  const icon = U.icon;
  const TIERS = [10, 20, 40];
  const on = () => Exp.on('stage');
  const weekOn = () => Exp.on('stage.week') && A.ExpGarden?.enabled?.() !== false;
  const circleId = () => ((A.P && A.P.circle && A.P.circle()) || A.CIRCLE || {}).id || 'c';
  const later = (fn, ms) => setTimeout(fn, ms);

  /* ---------- names ---------- */
  // the sitting title and the badges share their names (spec §4 D)
  const TITLES = [
    ['قعدة', 'Sitting', 'جلسة'],
    ['قعدة بجد', 'A real sitting', 'جلسة جادّة'],
    ['قعدة طويلة', 'A long sitting', 'جلسة طويلة'],
    ['نَفَس طويل', 'Long breath', 'نَفَس طويل'],
  ];
  const titleOf = (n) => (n >= 40 ? 3 : n >= 20 ? 2 : n >= 10 ? 1 : 0);
  const WAIT = () => L('هتتحسب لما النت يرجع', 'Will count when you’re back online', 'ستُحسب عند عودة الاتصال');

  /* ---------- «أطول قعدة» badges (game.js adds `G.EXTRA_BADGES` to each member's badges) ---------- */
  G.BADGE_GROUPS.push({ g: 'sitting', ic: 'clock', tip: ['اقرا صفحات كتير في قعدة واحدة و«مسرح الختام» شغّال. بتتحسب لما الصفحات تتحفظ.', 'Read many pages in one sitting with «Closing stage» on. They count once the pages are saved.', 'اقرأ صفحات كثيرة في جلسة واحدة و«مسرح الختام» مفعّل. تُحسب حين تُحفظ الصفحات.'] });
  const sitTiers = () => (S.priv && S.priv.sitTiers) || {};
  const sitTop = () => TIERS.filter((n) => sitTiers()[String(n)]).reduce((m, n) => Math.max(m, n), 0);
  const BADGES = TIERS.map((n, i) => ({
    g: 'sitting',
    tier: i + 1,
    id: 'sit' + n,
    n,
    ic: 'clock',
    v: (s) => (s.uid === S.me ? sitTop() : 0), // private: only on my own profile
    t: TITLES[i + 1],
    d: [`اقرا ${L.num(n)} صفحة في قعدة واحدة`, `Read ${n} pages in one sitting`, `اقرأ ${L.num(n)} صفحة في جلسة واحدة`],
  }));
  G.EXTRA_BADGES = (G.EXTRA_BADGES || []).concat(BADGES);
  // the group shows when one is earned, or on my own profile while «مسرح الختام» is On (zero medals while Off)
  const groups0 = G.badgeGroups;
  G.badgeGroups = (s) => groups0(s).filter((g) => g.g !== 'sitting' || g.top || (s && s.uid === S.me && on()));
  Exp.sitBadge = (n) => BADGES.find((b) => b.n === n) || null;

  /* ---------- sittings waiting for their pages ---------- */
  const pendKey = () => 'expSitPend:' + S.me;
  const moved = new Set(); // the lists kept per circle until notes74, taken in once
  const pendList = () => {
    let list = U.store.get(pendKey(), []) || [];
    for (const c of A.P && A.P.circleIds ? A.P.circleIds() : [circleId()]) {
      const k = pendKey() + ':' + c;
      if (moved.has(k)) continue;
      moved.add(k);
      const old = U.store.get(k, null);
      if (!old) continue;
      list = list.concat(old).slice(-20);
      U.store.set(pendKey(), list);
      U.store.del(k);
    }
    return list;
  };
  const addPend = (x) => U.store.set(pendKey(), pendList().filter((y) => y.sit !== x.sit).concat([x]).slice(-20));
  // none of the sitting's pages waits in the reading outbox any more: sent, and added to my day (D.addPagesToday)
  const obx = () => (D.outboxAll ? D.outboxAll() : []);
  const confirmed = (x) => !obx().some((e) => e && (e.sit === x.sit || (e.b === x.b && e.seen && e.seen.some((p) => (x.pages || []).includes(p)))));
  Exp.sitConfirmed = (sitId) => {
    const x = pendList().find((y) => y.sit === sitId);
    return x ? confirmed(x) : !obx().some((e) => e && e.sit === sitId);
  };
  // the tiers this sitting reached and I don't have yet → written once (never over a date already there)
  let awarding = false;
  const award = async (x) => {
    const have = sitTiers();
    const fresh = TIERS.filter((n) => x.n >= n && !have[String(n)]);
    if (!fresh.length) return 0;
    const at = U.nowIso();
    await D.privUpdate((cur) => Object.assign(cur, { sitTiers: Object.assign(Object.fromEntries(fresh.map((n) => [String(n), at])), cur.sitTiers || {}) }), { quiet: true });
    return fresh[fresh.length - 1];
  };
  // the badges shown on the Stage already (no second toast for them)
  let stage = null; // the Stage open now: {api, sit, …}
  const sweep = async () => {
    if (!on()) return;
    if (coming && Date.now() < coming.until && !(stage && !stage.api.closed)) return sweepSoon(300); // pops inside the Stage
    if (awarding || !D.canWrite() || !S.loaded || !S.loaded.priv) return;
    const list = pendList();
    if (!list.length) return;
    // a medal earned in another circle of mine must be here first, or it would be new again
    if (A.P && A.P.elseFresh && !A.P.elseFresh()) return;
    awarding = true;
    try {
      const keep = [];
      for (const x of list) {
        if (Date.now() - Date.parse(x.at || 0) > 7 * 864e5) continue; // a week: given up
        if (!confirmed(x)) {
          keep.push(x);
          continue;
        }
        let got = 0;
        try {
          got = await award(x);
        } catch (e) {
          keep.push(x); // the private doc didn't save: tried again later
          continue;
        }
        if (!on()) return;
        if (!got) continue;
        if (stage && stage.sit === x.sit && !stage.api.closed) stage.badge(got);
        else toastBadge(got);
      }
      U.store.set(pendKey(), keep);
    } finally {
      awarding = false;
    }
  };
  const toastBadge = (n) => {
    const b = Exp.sitBadge(n);
    if (!b) return;
    U.chime('ok');
    U.toast(`${V.badgeIcon(b, true, 'xs')}<span class="no-lines"><b>${L('وسام جديد!', 'New badge!')}</b> ${esc(L(...b.t))}</span>`, 'badge');
  };
  let sweepT = 0;
  const sweepSoon = (ms = 600) => {
    clearTimeout(sweepT);
    sweepT = setTimeout(() => sweep().catch(() => {}), ms);
  };
  D.onChange(() => {
    if (!on()) return;
    if (pendList().length) sweepSoon();
    if (stage && stage.refresh && !stage.api.closed) stage.refresh();
    if (stage && stage.onData && !stage.api.closed) stage.onData();
  });
  window.addEventListener('naqra:mine', () => { if (on() && pendList().length) sweepSoon(); }); // my other circles were read
  window.addEventListener('online', () => { if (on() && pendList().length) sweepSoon(1500); });
  Exp.onChange((d) => {
    if (d.id === 'stage' && !d.value) {
      clearTimeout(sweepT);
      if (pendList().length) U.store.set(pendKey(), []);
    }
  });

  /* ---------- the session the reader is in (finish / marks inside it), and where the week stood ---------- */
  const freshSess = () => ({ finished: false, marked: new Set(), open: null });
  let sess = freshSess();
  if (A.R && A.R.open) {
    const open0 = A.R.open;
    A.R.open = function (bookId) {
      const r = open0.apply(this, arguments); // closes the book that was open first (synchronously)
      try {
        sess = freshSess();
        if (on() && A.R.isOpen()) {
          const ws = U.weekStart();
          sess.open = { bookId, ws, before: G.weekPagesOf(S.me, ws).pages, circle: circleId() };
        }
      } catch (e) {}
      return r;
    };
  }
  const inReader = (id) => !!(A.R && A.R.isOpen && A.R.isOpen() && A.R.bookId() === id);
  const fin0 = V.finishBook;
  V.finishBook = function (bookId) {
    if (on() && inReader(bookId)) sess.finished = true;
    return fin0.apply(this, arguments);
  };
  const mark0 = V.markWird;
  V.markWird = function (bookId, wid) {
    if (on() && inReader(bookId)) sess.marked.add(wid);
    return mark0.apply(this, arguments);
  };

  /* ---------- what waits behind the Stage ---------- */
  // held: the Stage shows, or it was decided and opens in a moment (the 250 ms after the book closed)
  let coming = null, finish = null;
  const held = () => !!(finish && !finish.closed) || !!(stage && !stage.api.closed) || !!(coming && Date.now() < coming.until);
  const busy0 = A.Play && A.Play.busy;
  if (A.Play) A.Play.busy = () => held() || !!(busy0 && busy0());
  let lvQueued = 0;
  const lvUp0 = V.levelUp;
  V.levelUp = (lv) => {
    if (held()) return void (lvQueued = Math.max(lvQueued, lv));
    return lvUp0(lv);
  };
  // badges, quests and unlocks (V.celebrate) wait too: they run once the Stage closes (its onClose calls V.celebrate)
  const celeb0 = V.celebrate;
  if (celeb0) V.celebrate = function () {
    if (held()) return;
    return celeb0.apply(this, arguments);
  };
  // badge and quest toasts already on their way (V.celebrate schedules them 900 ms on) wait as well, then follow
  const toast0 = U.toast;
  const toastQ = [];
  U.toast = function (html, kind) {
    if (held() && typeof kind === 'string' && /\bbadge\b/.test(kind)) return void toastQ.push([html, kind]);
    return toast0.apply(this, arguments);
  };
  const flushToasts = () => toastQ.splice(0).forEach((a, i) => setTimeout(() => U.toast(...a), i * 1200));
  // A book's card takes the same turn as the Stage. Keep the level-up, unlocks and badges behind it.
  const levelNext = () => {
    if (!lvQueued || held()) return; // held again: the next moment's end brings it
    if (V.sheets.length || A.R.isOpen()) return void setTimeout(levelNext, 500); // something else came first: after it, never over it
    const lv = lvQueued;
    lvQueued = 0;
    lvUp0(lv);
  };
  const afterMoment = () => setTimeout(() => {
    levelNext();
    if (V.celebrate) V.celebrate();
    flushToasts();
  }, 450);
  Exp.holdFinish = (api) => {
    finish = api;
    const prev = api.onClose;
    api.onClose = () => {
      if (finish === api) finish = null;
      prev && prev();
      afterMoment();
    };
  };
  // the toast «✓ قريت الورد ٥ كله» once, when the Stage already says «الورد ٥ ✓» (v-core.js asks before it toasts);
  // a portion of the same book done by itself while the Stage shows joins its pill instead of a toast over it
  let quiet = null;
  V.autoDoneQuiet = (bookId, ns) => {
    if (stage && !stage.api.closed && stage.b === bookId && ns && ns.length) return (quiet = null), stage.addWirds(ns), true;
    if (coming && Date.now() < coming.until && coming.b === bookId && ns && ns.length) return (quiet = null), coming.wirds.push(...ns), true;
    if (!quiet || quiet.b !== bookId || Date.now() > quiet.until) return false;
    quiet = null;
    return true;
  };

  /* ---------- the coordinator ---------- */
  // snap = {bookId, silent, counted: [pages counted this sitting, net], pages, secs, sitId} (reader.js R.close)
  Exp.onReaderClose = (snap) => {
    const s0 = sess;
    sess = freshSess();
    if (A.Album) A.Album.readerClosed(snap);
    try {
      if (!on() || !snap) return false; // Off: today's close, exactly
      const net = Math.max(0, snap.pages || 0);
      const counted = Array.isArray(snap.counted) ? snap.counted : [];
      if (net >= TIERS[0] && snap.sitId) {
        addPend({ sit: snap.sitId, b: snap.bookId, n: net, pages: counted, at: U.nowIso() });
        sweepSoon(900);
      }
      // (1) the book finished in this sitting: its own sheet; (2) a silent close or a sheet up: nothing on top
      if (snap.silent || s0.finished || V.sheets.length || !D.joined()) return true;
      const b = D.book(snap.bookId);
      if (!b) return true;
      const cands = (V.autoDoneCandidates ? V.autoDoneCandidates(b, counted) : []).filter((w) => !s0.marked.has(w.id));
      const secs = snap.secs || 0;
      // no page read in it: no scene, even with a portion still to be marked (it gets its own toast)
      if (!(net >= 3 || (net >= 1 && (secs >= 60 || cands.length)))) return true;
      if (cands.length) quiet = { b: b.id, until: Date.now() + 10000 };
      const sit = { sit: snap.sitId || '', b: b.id, n: net, pages: counted, secs, cands, open: s0.open && s0.open.bookId === b.id ? s0.open : null };
      const route = V.state && V.state.route, c0 = circleId();
      const cm = (coming = { b: b.id, wirds: [], until: Date.now() + 3000 });
      // not shown after all: what waited goes on as today
      const release = () => {
        if (coming === cm) coming = null;
        const lv = lvQueued;
        lvQueued = 0;
        if (lv) lvUp0(lv);
        if (V.celebrate) V.celebrate();
        flushToasts();
      };
      later(() => {
        // stale: the book opened again, another screen or circle, a sheet came up meanwhile
        if ((A.R && A.R.isOpen()) || V.sheets.length || (V.state && V.state.route) !== route || circleId() !== c0 || !on()) {
          quiet = null;
          return release();
        }
        sit.cands = sit.cands.concat(cm.wirds.filter((n) => !sit.cands.some((w) => w.n === n)).map((n) => ({ n })));
        try {
          openStage(b, sit);
          if (coming === cm) coming = null;
        } catch (e) {
          console.error('Exp stage', e);
          quiet = null;
          release();
        }
      }, 250);
      return true;
    } catch (e) {
      console.error('Exp.onReaderClose', e);
      return false;
    }
  };

  /* ---------- The reading desk. One 360 × 252 coordinate system, back to front. ---------- */
  const repeat = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const shine = '<path d="M0-10Q1-1 8 0Q1 1 0 10Q-1 1-8 0Q-1-1 0-10" fill="#fff6ab"/>';
  const shelf = (side) => `<g transform="translate(${side ? 360 : 0} 0) scale(${side ? -1 : 1} 1)">
    <path fill="#341f36" d="M0 0H53V164H0z"/>
    ${repeat(3, (j) => `<g transform="translate(0 ${49 + 52 * j})">
      ${repeat(5, (i) => {
        const k = (i + 3 * j + side * 4) % 7, h = 30 + (k * 7 % 15);
        const color = ['#397287', '#ce644d', '#e1a14d', '#76547e', '#339998', '#94405a', '#5971a0'][k];
        return `<g transform="translate(${i * 10 - 2} 0) rotate(${i === 4 && j === side ? 9 : 0})">
          <rect y="-${h}" width="9" height="${h}" rx="1.5" fill="${color}"/>
          <path d="M1 -${h - 3}h7m-7 3h7M1 -5h7" stroke="#ffdf91" stroke-opacity=".75"/>
          <path d="M2 -${h - 1}V-2" stroke="#fff" stroke-opacity=".14"/></g>`;
      })}
      <path fill="#874034" d="M0 0H58L56 7H0Z"/><path stroke="#df9050" stroke-width="2" d="M0 0H58"/>
      <path d="M0 7H53V11H0Z" fill="#230f2e" opacity=".28"/></g>`)}
    <path d="M51 0H57V159H51Z" fill="#6d3733"/><path d="M55 0V159" stroke="#ba7346" stroke-width="2"/>
  </g>`;
  // Each id remains unique during V.sheet's closing fade.
  let picture = 0;
  function room(id) {
    return `<svg viewBox="0 0 360 252">
      <defs>
        <linearGradient id="${id}sky" x2="0" y2="1">
          <stop stop-color="var(--sky)"/><stop offset=".64" stop-color="var(--dusk)"/><stop offset="1" stop-color="var(--horizon)"/>
        </linearGradient>
        <linearGradient id="${id}wood" x2="0" y2="1">
          <stop stop-color="#c47752"/><stop offset=".52" stop-color="#a34d3b"/><stop offset="1" stop-color="#713039"/>
        </linearGradient>
        <linearGradient id="${id}cup" x2="1" y2=".2">
          <stop stop-color="#1a687b"/><stop offset=".38" stop-color="#259c9b"/><stop offset="1" stop-color="#62d7bb"/>
        </linearGradient>
        <radialGradient id="${id}moon"><stop stop-color="#ffcf6d" stop-opacity=".62"/><stop offset="1" stop-color="#ffcc72" stop-opacity="0"/></radialGradient>
      </defs>
      <path d="M0 0H360V165H0Z" fill="url(#${id}sky)"/>
      <circle cx="106" cy="60" r="49" fill="url(#${id}moon)"/>
      <path fill="#ffe396" d="M106 39A22 22 0 1 0 129 66A20 20 0 0 1 106 39Z"/>
      ${repeat(34, (i) => `<circle cx="${65 + (i * 71 % 230)}" cy="${10 + (i * 37 % 106)}" r="${.5 + (i % 3) * .27}" fill="#fff6d3" opacity=".8"/>`)}
      <g transform="translate(135 33) scale(.58)">${shine}</g><g transform="translate(233 49) scale(.75)">${shine}</g>
      <g transform="translate(76 99) scale(.46)">${shine}</g>
      <path fill="#b28aba" opacity=".34" d="M50 127H46Q48 105 86 111T142 106Q168 91 214 105Q250 94 315 90V165H44Z"/>
      ${repeat(11, (i) => `<g transform="translate(${54 + i * 24} ${103 + (i * 19 % 33)})">
        <path fill="${i % 2 ? '#313461' : '#29294e'}" d="M0 0L12 -${i % 3 ? 0 : 12}L26 0V65H0Z"/>
        <path d="M5 8v5m7 -5v5m6 6v5M5 19v5" stroke="#92a6d3" stroke-width="3" opacity=".35"/>
        <path d="M${i % 2 ? 12 : 5} 8v5M18 19v5" stroke="#ffcc75" stroke-width="2.6"/></g>`)}
      <path d="M0 0H360V164H305V135A125 125 0 0 0 55 135V164H0Z" fill="var(--wall)"/>
      <path d="M55 162V135A125 125 0 0 1 305 135V162" fill="none" stroke="#8a4934" stroke-width="9"/>
      <path d="M58 161V135A122 122 0 0 1 302 135V161" fill="none" stroke="#e59a54" stroke-width="3"/>
      <path d="M62 155V135A118 118 0 0 1 298 135V155" fill="none" stroke="#ffa968" stroke-opacity=".46"/>
      ${shelf(0)}${shelf(1)}
      <path d="M0 159H360V252H0Z" fill="url(#${id}wood)"/>
      <path d="M0 160H360M0 194H360M0 233H360" stroke="#e39561" stroke-width="2" opacity=".62"/>
      <path d="M0 192H360M0 231H360" stroke="#803631" stroke-width="2"/>
      ${repeat(15, (i) => `<path d="M${i * 137 % 360 - 9} ${166 + (i * 29 % 83)}q16 -2 40 0t28 0" stroke="#572631" stroke-width="1.5" opacity=".26" fill="none"/>`)}
      <ellipse cx="177" cy="219" rx="135" ry="19" fill="#421831" opacity=".55"/>
      <ellipse cx="315" cy="176" rx="37" ry="7" fill="#652437" opacity=".65"/>
      <ellipse cx="315" cy="172" rx="31" ry="8" fill="#844333"/><ellipse cx="315" cy="169" rx="30" ry="7" fill="#f4a74a"/>
      <path d="M315 168L325 113L291 53" fill="none" stroke="#643042" stroke-width="10" stroke-linecap="round"/>
      <path d="M314 168L324 113L290 53" fill="none" stroke="#ffbc5c" stroke-width="5" stroke-linecap="round"/>
      <circle cx="325" cy="113" r="7" fill="#91462b" stroke="#ffc563" stroke-width="3"/>
      <path d="M303 85V122" stroke="#ffd373" stroke-width="1.4"/><circle cx="303" cy="123" r="3.3" fill="#ffba44"/>
      <circle cx="284" cy="95" r="12" fill="#fffbb4"/>
      <path d="M249 94L264 57Q284 46 304 57L319 94Z" fill="#e95733" stroke="#8e3328" stroke-width="2.5"/>
      <path d="M258 94L270 55Q284 49 298 55L311 94Z" fill="#ff8740"/>
      <path d="M272 94L278 53H290L296 94Z" fill="#ffb958"/>
      <rect x="248" y="91" width="72" height="7" rx="3.5" fill="#ffd578"/>
      <ellipse cx="33" cy="194" rx="32" ry="5" fill="#612635"/>
      <path d="M22 166C-1 157 5 184 24 181" fill="none" stroke="#ffcf83" stroke-width="5.5"/>
      <path d="M18 162H56Q56 192 44 192H31Q18 192 18 162" fill="url(#${id}cup)" stroke="#154758" stroke-width="1.5"/>
      <ellipse cx="37" cy="162" rx="19.5" ry="5.4" fill="#ffe1aa"/><ellipse cx="37" cy="163" rx="16" ry="3.6" fill="#672b28"/>
      <path d="M39 170L41 175L47 176L43 180L44 186L39 183L34 186L35 180L31 176L37 175Z" fill="#fff2b0"/>
      <path d="M51 169L50 176" stroke="#d9ffee" stroke-linecap="round" stroke-width="2.5"/>
    </svg>
    <span class="exst-dim"></span><span class="exst-light"></span>
    <svg class="exst-steam" viewBox="0 0 42 50" fill="none" stroke="#ffefd0" stroke-linecap="round">
      <path d="M17 47C-1 27 35 28 15 6" stroke-width="3"/><path d="M28 46C20 35 36 33 31 22" stroke-width="2"/>
    </svg>`;
  }
  function book(id) {
    const leaf = 'M180 154Q125 123 75 139L64 212Q126 200 180 224Z';
    return `<svg viewBox="0 0 360 252">
      <defs>
        <linearGradient id="${id}paper" x2="0" y2="1">
          <stop stop-color="#fffdeb"/><stop offset=".65" stop-color="#fff1c9"/><stop offset="1" stop-color="#ffdf9f"/>
        </linearGradient>
        <linearGradient id="${id}fold">
          <stop stop-color="#d37839" stop-opacity="0"/><stop offset="1" stop-color="#b56831" stop-opacity=".33"/>
        </linearGradient>
      </defs>
      <path d="M59 153Q120 140 180 160Q240 140 301 153L310 228Q242 221 190 238Q180 244 170 238Q118 221 50 228Z" fill="#913431" stroke="#491e31" stroke-width="4"/>
      ${repeat(2, (i) => `<g transform="translate(${360 * i} 0) scale(${i ? -1 : 1} 1)">
        <path d="M66 147Q125 130 180 156V234Q131 215 55 223Z" stroke="#84432c" stroke-width="2" fill="#cf8e4f"/>
        <path d="M60 220Q124 210 179 230M62 216Q134 207 179 227" stroke="#ffe4a0" stroke-width="2" fill="none"/>
        <path d="${leaf}" fill="url(#${id}paper)" stroke="#e2a25a" stroke-width="2"/>
        <path d="M152 141Q167 145 180 154V224L156 215Z" fill="url(#${id}fold)"/>
        <path d="M77 141Q125 126 178 155" stroke="#fff" stroke-width="2" fill="none"/>
      </g>`)}
      <path d="M180 154V223" stroke="#b96d36" stroke-width="1.5"/>
      <path d="M178 223L191 218L198 248L189 243L182 250Z" fill="#a32832"/>
      <path d="M178 221L191 216L196 245L188 240L182 248Z" fill="#eb453a"/>
      <path d="M182 223L184 235" stroke="#ff9766" stroke-width="2"/>
      <g class="exst-lines" stroke="#d29251" stroke-width="2.1" stroke-linecap="round" fill="none">
        ${repeat(6, (i) => `<path d="M${89 - i} ${151 + i * 8}q32 -5 ${i === 5 ? 39 : 63} ${i === 5 ? 0 : 5}"/>`)}
      </g>
    </svg>
    ${repeat(2, () => `<svg class="exst-leaf" viewBox="0 0 120 98">
      <path d="M0 24Q55 -7 105 9L116 82Q54 70 0 94Z" fill="url(#${id}paper)" stroke="#e4ac68" stroke-width="1.7"/>
      <path d="M0 24Q26 8 56 6Q28 9 13 87L0 94" fill="#c68442" opacity=".16"/>
      <path d="M2 25Q54 -4 103 10" stroke="white" fill="none" stroke-width="2"/>
    </svg>`)}`;
  }
  function clock(id) {
    const star = 'M40 4L51 13L65 14L66 28L76 39L66 50L65 64L51 65L40 75L29 65L15 64L14 50L4 39L14 28L15 14L29 13Z';
    return `<span class="exst-medal" hidden>
      <svg viewBox="0 0 80 82">
        <defs>
          <linearGradient id="${id}gold" x1=".2" x2=".72" y2="1">
            <stop stop-color="#fff69a"/><stop offset=".47" stop-color="#ffc33a"/><stop offset=".52" stop-color="#f09a22"/><stop offset="1" stop-color="#ffdc62"/>
          </linearGradient>
        </defs>
        <path d="${star}" transform="translate(0 4)" fill="#a05a26" stroke="#90441e" stroke-width="2"/>
        <path d="${star}" stroke="#d88121" stroke-width="2.4" stroke-linejoin="round" fill="url(#${id}gold)"/>
        <path d="${star}" transform="translate(4 4) scale(.9)" stroke="#fff4a4" stroke-width="2" fill="none"/>
        <circle cx="40" cy="39" r="25" fill="#fff5b0" stroke="#ffe575" stroke-width="2"/>
        <circle cx="40" cy="39" r="22" fill="#fff7ce" stroke="#ba6823" stroke-width="3"/>
        <path d="M40 21v2M40 55v2M22 39h2M56 39h2" stroke="#de8724" stroke-width="3" stroke-linecap="round"/>
        <path d="M40 27V39L49 45" fill="none" stroke="#78382a" stroke-width="4.6" stroke-linecap="round"/>
        <circle cx="40" cy="39" r="3.6" fill="#a55022"/>
      </svg><i></i></span>
      <svg class="exst-spark" viewBox="-10 -10 20 20">${shine}</svg>
      <svg class="exst-spark" viewBox="-10 -10 20 20">${shine}</svg>`;
  }
  function desk(m) {
    const id = 'exst' + (++picture);
    const unit = L(m.pages >= 3 && m.pages <= 10 ? 'صفحات' : 'صفحة', m.pages === 1 ? 'page' : 'pages');
    return `<div class="exst-room" aria-hidden="true">
      ${room(id)}
      <span class="exst-rays"></span>
      <span class="exst-me"><i class="lot" data-lot="${esc(A.Lot.code(m.emoji))}">${esc(m.emoji)}</i></span>
      ${book(id)}
      <span class="exst-count${m.pages > 999 ? ' longer' : m.pages > 99 ? ' long' : ''}"><span class="exst-digit"><b data-tally="${m.pages}">${L.num(m.pages)}</b></span>${unit}</span>
      ${clock(id)}
    </div>`;
  }

  /* ---------- Sheet and demo use the same artwork, words and timeline ---------- */
  const wirdPill = (ns) => {
    if (!ns.length) return '';
    const a = Math.min(...ns), z = Math.max(...ns);
    const t = a === z ? L(`الورد ${L.num(a)}`, `Portion ${a}`) : L(`الأوراد ${L.num(a)}–${L.num(z)}`, `Portions ${a}–${z}`);
    return `<b class="exst-wird">${icon('check')}${t}</b>`;
  };
  const waitPill = () => `<b class="exst-wait">${icon('clock')}${WAIT()}</b>`;
  const weekLabel = (wk, n) => {
    if (wk.garden && (wk.to == null || n === wk.to)) return wk.garden.label;
    if (n >= wk.goal) return L('هدف الأسبوع اتحقّق', 'Weekly goal reached', 'تحقّق هدف الأسبوع');
    return (wk.garden && wk.garden.week) || L('تحدّي الأسبوع', 'Weekly challenge', 'تحدّي الأسبوع');
  };
  const progress = (n, goal) => Math.max(0, Math.min(1, n / Math.max(1, goal)));
  const weekHtml = (wk) => `<div class="exst-week${wk.from >= wk.goal ? ' won' : ''}" data-exst-week>
    <div><b class="exw-t">${esc(weekLabel(wk, wk.from))}</b><span class="exw-total">${L.of(wk.from, wk.goal)}</span></div>
    <span class="exw-bar" aria-hidden="true"><i style="--fill:${progress(wk.from, wk.goal)}"></i></span>
    <span class="exw-burst" aria-hidden="true">${repeat(7, (i) => `<i style="--i:${i - 3}"></i>`)}</span>
  </div>`;
  /* notes73 r7 (owner: «ليه فقدنا هنا ال XP والسلسلة والمعلومات المفيدة»): my streak with its freezes, and where this
     portion stands (a book with no plan: the whole book). A portion finished in the sitting has its pill instead. */
  const streakHtml = (m) => m.streak ? `<p class="ss-streak">${icon('flame')}${L(`سلسلتك ${L.count(m.streak, 'day')}`, `Streak: ${L.count(m.streak, 'day')}`, `سلسلتك ${L.count(m.streak, 'day', 'nom')}`)}${m.freezes ? ` • ${icon('snow')}${L(`حماية ×${L.num(m.freezes)}`, `${m.freezes} freeze${m.freezes > 1 ? 's' : ''}`)}` : ''}</p>` : '';
  const porHtml = (x) => !x ? '' : `<div class="exst-por">
    <div><b class="exo-t">${x.w ? `${L(`الورد ${L.num(x.w)}`, `Portion ${x.w}`)}${x.due ? `<small> • ${L.due(x.due)}</small>` : ''}` : L('الكتاب', 'The book', 'الكتاب')}</b><span class="exo-n">${x.w ? L.of(x.n, x.of) : L.num(Math.round(100 * x.n / x.of)) + (L.isAr() ? '٪' : '%')}</span></div>
    <span class="exo-bar" aria-hidden="true"><i style="--fill:${progress(x.n, x.of)}"></i></span>
  </div>`;
  // pages: this sitting's, which may still be on their way
  const facts = (b, pages) => {
    const s = G.of(S.me), p = D.prog(b.id), w = G.myCurrent(b), all = G.readRanges(b, p);
    const extra = (from, to) => new Set(pages.filter((x) => x >= from && x <= to && !U.rangesCountIn(all, x, x))).size;
    const span = G.span(b);
    const por = w ? { w: w.n, due: w.due, n: U.rangesCountIn(all, w.from, w.to) + extra(w.from, w.to), of: w.to - w.from + 1 }
      : span && span.n > 0 ? { n: U.rangesCountIn(all, span.from, span.to) + extra(span.from, span.to), of: span.n } : null;
    return { streak: s.streak, freezes: s.freezes, por };
  };
  const stageHtml = (m, demo = false) => {
    const pages = L.count(m.pages, 'page', 'nom');
    const text = L(`${pages} في قعدة واحدة`, `${pages} in one sitting`, `${pages} في جلسة واحدة`);
    return `<div class="exst" data-exst>
      ${desk(m)}
      <div class="exst-result">
        <h2 class="exst-title">${L(...TITLES[titleOf(m.pages)])}</h2>
        <div class="exst-summary ss-stats" role="group" aria-label="${esc(text)}">
          <div><b>${L.num(m.pages)}</b><small>${L('صفحة جديدة', 'new pages')}</small></div>
          <div><b>${L.num(m.mins)}</b><small>${L('دقيقة', 'minutes')}</small></div>
          <div class="gold-t"><b>+${L.num(m.pages * G.XP.page)}</b><small>XP</small></div>
        </div>
        <div class="exst-streak" data-exst-streak>${streakHtml(m)}</div>
        <div class="exst-pills${m.reserve ? ' reserve' : ''}" aria-live="polite">${wirdPill(m.wirds)}${m.pending ? waitPill() : ''}<b class="exst-new" data-exst-new hidden>${icon('clock')}${L('وسام جديد', 'New badge')}</b></div>
        <div data-exst-por>${m.wirds.length ? '' : porHtml(m.por)}</div>
        ${m.week ? weekHtml(m.week) : ''}
      </div>
      ${demo ? '' : `<div class="row-btns foot"><button class="btn gold" data-close data-exst-ok>${L('تمام', 'OK', 'حسنًا')}</button></div>`}
    </div>`;
  };
  Exp.stageHtml = stageHtml;

  // The desk starts once. Confirmation may arrive before, during or well after it.
  // Tapping ends the choreography, never the credit check. Later results then appear still.
  function playDesk(body, m, reduced, onSettled) {
    const el = body.querySelector('[data-exst]');
    const q = (sel) => el.querySelector(sel);
    const tally = q('[data-tally]');
    const mark = q('.exst-me .lot');
    const owl = mark.dataset.lot === '1f989';
    const finalFrame = (a) => owl ? 64 : a._rest;
    const start = performance.now();
    const timers = [];
    let still = reduced, roll, anim, endWeek, observer;
    const after = (ms, fn) => timers.push(setTimeout(fn, ms));
    const delay = (ms) => Math.max(0, ms - (performance.now() - start));
    const settled = () => {
      onSettled?.();
      onSettled = null;
    };
    const finish = () => {
      still = true;
      timers.forEach(clearTimeout);
      roll?.cancel();
      tally.querySelector('.exst-reel')?.remove();
      observer?.disconnect();
      document.removeEventListener('visibilitychange', finish);
      el.removeEventListener('click', finish);
      el.classList.remove('playing');
      if (anim) anim.goToAndStop(finalFrame(anim), true);
      if (endWeek) endWeek();
      settled();
    };
    // The picker knows which characters disappear during a loop. Hop those on their whole-glyph frame.
    // The owl holds the curious head tilt through the clock drop. Other characters perform one gesture.
    const pose = A.Play.stillOf(m.emoji);
    A.Lot.play(mark, mark.dataset.lot, { frame: pose || 'rest', loop: false, fallback: m.emoji }).then((a) => {
      if (!a || pose || !mark.isConnected) return;
      if (still) return a.goToAndStop(finalFrame(a), true);
      anim = a;
      after(delay(760), () => {
        const left = delay(2370);
        if (left < 750) return a.goToAndStop(finalFrame(a), true);
        if (owl) {
          a.setSpeed(1.5);
          a.playSegments([0, 65], true);
          return;
        }
        a.setSpeed(Math.min(2, a.getDuration() * 1000 / left));
        a.goToAndPlay(0, true);
        after(left, () => a.goToAndStop(a._rest, true));
      });
    });
    if (!still) {
      el.classList.add('playing');
      el.addEventListener('click', finish);
      document.addEventListener('visibilitychange', finish);
      if (window.IntersectionObserver) {
        observer = new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) finish(); });
        observer.observe(el);
      }
      // Paint a bounded reel once. Steps get farther apart as the last page approaches.
      const steps = Math.min(24, m.pages);
      if (steps) {
        const reel = document.createElement('span');
        reel.className = 'exst-reel';
        reel.innerHTML = repeat(steps, (i) => '<span>' + L.num(Math.round(m.pages * i / steps)) + '</span>');
        tally.prepend(reel);
        const frames = Array.from({ length: steps + 1 }, (_, i) => ({
          offset: 1 - Math.sqrt(1 - i / steps),
          transform: 'translateY(' + (steps - i) + 'em)',
          easing: 'steps(1, end)',
        }));
        roll = tally.animate(frames, { duration: 700, delay: delay(540), fill: 'backwards' });
        roll.onfinish = roll.oncancel = () => reel.remove();
      }
      after(delay(1150), () => { if (!el.classList.contains('earned')) U.buzz('soft'); });
      if (onSettled) after(delay(2480), settled);
    }
    const badge = (n) => {
      const pill = q('[data-exst-new]');
      pill.hidden = q('.exst-medal').hidden = false;
      pill.dataset.tier = n;
      pill.setAttribute('aria-label', `${pill.textContent} · ${L(...Exp.sitBadge(n).t)}`);
      const wait = delay(1200);
      el.style.setProperty('--drop', wait + 'ms');
      el.classList.add('earned');
      if (!still) after(wait + 315, () => { U.chime('soft'); });
    };
    const week = (wk) => {
      const box = q('.exst-week');
      const bar = q('.exw-bar > i');
      const paint = (n) => {
        q('.exw-t').textContent = weekLabel(wk, n);
        q('.exw-total').textContent = L.of(n, wk.goal);
        box.classList.toggle('won', n >= wk.goal);
      };
      box.dataset.from = wk.from;
      box.dataset.to = wk.to;
      const from = progress(wk.from, wk.goal), to = progress(wk.to, wk.goal);
      bar.style.setProperty('--fill', to);
      endWeek = () => {
        box.classList.remove('go');
        box.classList.add('end');
        paint(wk.to);
        endWeek = null;
      };
      if (still || from === to) return endWeek();
      paint(wk.from);
      const wait = delay(1660);
      bar.style.setProperty('--before', from);
      bar.style.setProperty('--wait', wait + 'ms');
      box.classList.add('go');
      after(wait + 416, () => {
        endWeek();
        if (to === 1) box.classList.add('cheer');
      });
    };
    if (m.week && m.week.to != null) week(m.week);
    if (m.badge) badge(m.badge);
    return { badge, week, finish };
  }

  /* ---------- Confirmed progress and delayed awards ---------- */
  // Outbox, badge and portion saves can each redraw the entire book behind the desk. Coalesce only
  // those background redraws. The desk and all other data subscribers keep receiving every update.
  Exp.deferStageRender = () => {
    if (!stage?.moving || V.sheets.length !== 1 || V.sheets[0] !== stage.api || !on() || !D.joined() || A.R.isOpen()) return false;
    stage.redraw = true;
    return true;
  };
  function openStage(b, sit) {
    const ws = sit.open ? sit.open.ws : U.weekStart();
    const B = weekOn() && A.Play?.boss(ws);
    const garden = (ws) => A.ExpGarden ? A.ExpGarden.stage(ws) : null; // the open skin's words
    const m = {
      emoji: D.mark(S.me) || A.Play.DEFAULT,
      pages: sit.n,
      mins: Math.max(1, Math.round(sit.secs / 60)),
      pending: navigator.onLine === false && !!sit.sit && !Exp.sitConfirmed(sit.sit),
      reserve: TIERS.some((n) => sit.n >= n && !sitTiers()[n]),
      wirds: sit.cands.map((w) => w.n),
      week: B ? { goal: B.goal, from: B.total, garden: garden(ws) } : null,
      ...facts(b, sit.pages),
    };
    const api = V.sheet({
      title: `<bdi class="exst-book" dir="auto">${esc(b.title)}</bdi>`,
      cls: 'exp-stage-sh',
      html: stageHtml(m),
    });
    const el = api.body;
    const reduced = Exp.reduced();
    const current = { api, b: b.id, sit: sit.sit, moving: !reduced };
    const show = playDesk(el, m, reduced, () => {
      current.moving = false;
      if (current.redraw) requestAnimationFrame(() => V.render());
    });
    const pills = el.querySelector('.exst-pills');
    const wirds = new Set(m.wirds);
    const addWirds = (ns) => {
      const count = wirds.size;
      for (const n of ns) wirds.add(n);
      if (count === wirds.size) return;
      el.querySelector('[data-exst-por]').textContent = '';
      pills.querySelector('.exst-wird')?.remove();
      pills.insertAdjacentHTML('afterbegin', wirdPill([...wirds]));
    };
    // the day may count for the streak only once its pages are saved
    let said = JSON.stringify([m.streak, m.freezes, m.por]);
    const refresh = () => {
      const f = facts(b, sit.pages), now = JSON.stringify([f.streak, f.freezes, f.por]);
      if (now === said) return;
      said = now;
      el.querySelector('[data-exst-streak]').innerHTML = streakHtml(f);
      if (!wirds.size) el.querySelector('[data-exst-por]').innerHTML = porHtml(f.por);
    };
    stage = Object.assign(current, { badge: show.badge, addWirds, refresh });
    // Badge / quest toasts already in the app's line wait behind the desk too.
    if (U.toastDrop) {
      const back = [];
      U.toastDrop((h, k) => typeof k === 'string' && /\bbadge\b/.test(k) && (back.push([h, k]), true));
      toastQ.unshift(...back.reverse());
    }
    let t0 = Date.now(), poll;
    const retry = () => {
      t0 = Date.now();
      settle();
    };
    const settle = () => {
      clearTimeout(poll);
      if (api.closed || !on()) return;
      if (sit.sit && !Exp.sitConfirmed(sit.sit)) {
        if (Date.now() - t0 >= 6000 || navigator.onLine === false) {
          if (!pills.querySelector('.exst-wait')) pills.insertAdjacentHTML('beforeend', waitPill());
        } else poll = setTimeout(settle, 300);
        return;
      }
      window.removeEventListener('online', retry);
      stage.onData = null;
      pills.querySelector('.exst-wait')?.remove();
      if (m.week && weekOn()) {
        const now = U.weekStart();
        const current = A.Play.boss(now);
        const after = G.weekPagesOf(S.me, ws).pages;
        const delta = sit.open && ws === now ? Math.max(0, after - sit.open.before) : 0;
        const mk = V.circleKey('hitMark:' + now);
        const mark = +U.store.get(mk, 0) || 0;
        const from = Math.max(current.total - delta, Math.min(mark, current.total));
        U.store.set(mk, current.total);
        show.week({ goal: current.goal, from, to: current.total, garden: garden(now) });
      }
      if (sit.n >= TIERS[0]) sweepSoon(0);
    };
    stage.onData = settle;
    window.addEventListener('online', retry);
    settle();
    Exp.firstTime?.('stage', api);
    api.onClose = () => {
      window.removeEventListener('online', retry);
      clearTimeout(poll);
      show.finish();
      if (stage && stage.api === api) stage = null;
      // what waited behind it: a level-up, then the unlocks (V.celebrate runs them when nothing is open)
      afterMoment();
    };
    return api;
  }
  Exp.stageOpen = () => (stage && !stage.api.closed ? stage.api : null);

  /* ---------- Settings and «جرّبها» ---------- */
  const fxModel = (fx, v) => {
    const badge = { bronze: 10, silver: 20, gold: 40, win: 20 }[v] || 0;
    const pending = v === 'off', win = v === 'win';
    const pages = badge || (pending ? fx.sitting.best : v === 'wird' ? fx.portion.pages : fx.week.mine);
    const from = win ? fx.week.goal - pages : fx.week.before;
    return {
      emoji: fx.me.e, reserve: true, badge, pages, mins: Math.round(pages * 1.3), pending,
      wirds: v === 'wird' || win || v === 'silver' ? [fx.portion.n] : [],
      week: { goal: fx.week.goal, from, to: pending ? from : from + pages },
      streak: 6, freezes: 1, por: { w: fx.portion.n, n: Math.min(pages, fx.portion.pages), of: fx.portion.pages },
    };
  };
  Exp.register({
    id: 'stage',
    card: 'close',
    order: 10,
    kind: 'switch',
    batch: 1,
    icon: 'trophy',
    title: () => L('مسرح الختام', 'Closing stage', 'مسرح الختام'),
    def: true,
    line: () => L('مشهد بعد كل قعدة', 'A scene after a sitting', 'مشهد بعد كل جلسة'),
    sub: () => L('بعد كل قعدة', 'After reading', 'بعد كل جلسة'),
    thumb: (fx) => `<div class="exst-room">${room('deskThumb')}
      <span class="exst-me"><i class="lot">${esc(fx.me.e)}</i></span>${book('deskThumb')}</div>`,
    help: () => L('وسام عند ١٠ و٢٠ و٤٠ صفحة في قعدة واحدة، من غير XP زيادة.', 'Badges for 10, 20 and 40 pages in one sitting. No extra XP.', 'وسام عند ١٠ و٢٠ و٤٠ صفحة في جلسة واحدة، دون XP إضافية.'),
    subs: [{ id: 'week', kind: 'switch', title: () => L('مشهد الأسبوع', 'Weekly scene'), sub: () => L('صفحات الحلقة في تحدّي الأسبوع', 'Your circle’s weekly progress') }],
    demo: {
      variants: [
        { id: 'sit', label: () => L('قعدة عادية', 'A sitting', 'جلسة عادية') },
        { id: 'bronze', label: () => L('وسام ١٠', '10 pages') },
        { id: 'silver', label: () => L('وسام ٢٠', '20 pages') },
        { id: 'gold', label: () => L('وسام ٤٠', '40 pages') },
        { id: 'wird', label: () => L('الورد خلص', 'Portion done', 'انتهى الورد') },
        { id: 'win', label: () => L('هدف الأسبوع', 'Goal reached') },
        { id: 'off', label: () => L('من غير نت', 'Offline', 'دون اتصال') },
      ],
      render: (fx, v, el) => { el.innerHTML = stageHtml(fxModel(fx, v), true); },
      play: (fx, v, el, ctx) => playDesk(el, fxModel(fx, v), ctx.reduced).finish,
    },
  });
  Exp._stage = { pendList, sweep, sitTop, fxModel };
})();
