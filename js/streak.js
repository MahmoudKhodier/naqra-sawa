/* notes73 ws-streak: the streak's last chance, said in time, and the numbers the owner's dashboard reads.
   - Today's «آخر فرصة» row (V.streakWarnRow, drawn by v-home.js under the main card): a daily streak of 3+ days, no
     freeze held, today not read and not a day off (G.lastChance). A tap opens the reader where Today's main button would.
   - Settings › «التنبيهات والأصوات» › «إنذار السلسلة» (`set-streakwarn`): per member, on unless `members/<me>.streakWarn`
     is false. It turns off the row and the Android reminder at 9 pm (reminders.js `R.streakSync`). The clearer words in
     «حصيلتك», the top bar's hint and the freeze notice have no switch.
   - Usage keys (usage.js): `streak.warn` (the row showed that day), `streak.warn.tap`, `streak.saved` (read on a
     last-chance day), `streak.fz` (a freeze used, once per frozen day), `streak.lost` (a run of 3+ broke, once per loss).
     Per-phone marks in `stk:<circle>:<me>`; counted only once the circle's data is in and fresh.
   - `members/<me>.streakSnap = {n, best, fz, frozen: [days in the last 14], lost: {d, n} | null, day, at}`: my own
     doc only, through the merge path, only when something in it changed. ws-dash reads exactly this key and shape. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, G, V } = A;
  const icon = U.icon;
  const St = (A.Streak = {});

  St.warnOn = (uid = S.me) => (S.members.get(uid) || {}).streakWarn !== false;

  /* ---------- Today's row ---------- */
  V.streakWarnRow = () => {
    if (!D.joined() || !D.canWrite() || !St.warnOn() || !G.lastChance()) return '';
    const t = L('اقرا صفحة على الأقل عشان تحافظ على سلسلتك', 'Read at least one page to keep your streak', 'اقرأ صفحة واحدة على الأقل لتحافظ على سلسلتك');
    return `<button type="button" class="hrow stk-warn" data-act="streak-warn"><span class="stk-ic" aria-hidden="true">${icon('flame')}</span><span class="stk-t">${t}</span>${icon('fwd', 'flip-rtl stk-go')}</button>`;
  };
  /* Where Today's main button reads: the card's own button when it reads (continue, start, my book, a paper book),
     else the book shown, at my place (G.openFor). */
  V.actions['streak-warn'] = () => {
    if (A.Use) A.Use.hit('streak.warn.tap');
    const hero = document.querySelector('#screen .hero');
    const btn = hero && (hero.querySelector('.hero-acts .cta') || hero.querySelector('.hero-acts [data-act="read"], .hero-acts [data-act="my-read"], .hero-acts [data-act="paper-log"]'));
    if (btn) return btn.click();
    const go = hero && hero.querySelector('[data-go^="book-"], [data-b]');
    const id = go ? go.dataset.b || go.dataset.go.slice(5) : '';
    const b = id && S.books.get(id);
    if (b && A.R && A.R.open) return A.R.open(b.id, { page: G.openFor(b, { w: G.myCurrent(b) }).p });
    V.go('books');
  };

  /* ---------- Settings ---------- */
  V.streakWarnSetting = () =>
    !D.joined() || !D.canWrite() || !S.members.has(S.me)
      ? ''
      : `<div class="set-row" id="set-streakwarn-row"><span>${icon('flame')}${V.setName(L('إنذار السلسلة', 'Streak warning', 'إنذار السلسلة'), 'streakwarn')}</span><label class="switch"><input type="checkbox" id="set-streakwarn" ${St.warnOn() ? 'checked' : ''}><i></i></label></div>`;
  document.addEventListener('change', (e) => {
    if (e.target.id !== 'set-streakwarn') return;
    const on = !!e.target.checked;
    D.updateMe(() => ({ streakWarn: on }))
      .then(() => A.Remind && A.Remind.streakSync && A.Remind.streakSync(true))
      .catch(() => {});
  });

  /* ---------- counting and the snapshot ---------- */
  const KEYS = ['members', 'books', 'prog', 'notes', 'shelf', 'msgs', 'priv', 'myProg'];
  const ready = () => !!S.me && D.joined() && D.canWrite() && S.members.has(S.me) && D.fresh() && KEYS.every((k) => S.loaded[k]);
  const cid = () => (A.P && A.P.circle && A.P.circle() && A.P.circle().id) || (A.CIRCLE && A.CIRCLE.id) || '';
  const hit = (k) => A.Use && A.Use.hit(k);

  function count(s, today) {
    const key = `stk:${cid()}:${S.me}`;
    const m = U.store.get(key, null) || {};
    let ch = false;
    // the row showed today (once a day)
    if (m.warn !== today && document.querySelector('#screen .stk-warn')) {
      m.warn = today;
      ch = true;
      hit('streak.warn');
    }
    // a last-chance day seen on this phone; read on it: saved (whether or not the row showed)
    if (G.lastChance()) {
      if (m.last !== today) {
        m.last = today;
        ch = true;
      }
    } else if (m.last === today && m.saved !== today && s.active && s.active.has(today)) {
      m.saved = today;
      ch = true;
      hit('streak.saved');
    }
    // a freeze used: once per frozen day, the first time this phone sees it (the last week only, so a first start
    // never counts the whole history)
    const from = U.addDays(today, -7);
    const seen = new Set(m.fz || []);
    const fresh = (s.frozen || []).filter((d) => d >= from && !seen.has(d));
    if (fresh.length) {
      for (const d of fresh) {
        seen.add(d);
        hit('streak.fz');
      }
      m.fz = [...seen].filter((d) => d >= U.addDays(today, -30)).sort();
      ch = true;
    }
    // a run of 3+ that broke: once per loss (a recent one)
    if (s.lost && s.lost.d >= from && m.lost !== s.lost.d) {
      m.lost = s.lost.d;
      ch = true;
      hit('streak.lost');
    }
    if (ch) U.store.set(key, m);
  }

  const snapOf = (s, today) => {
    const from = U.addDays(today, -14);
    return {
      n: s.streak || 0,
      best: s.best || 0,
      fz: s.freezes || 0,
      frozen: (s.frozen || []).filter((d) => d >= from && d <= today),
      lost: s.lost ? { d: s.lost.d, n: s.lost.n } : null,
      day: today,
    };
  };
  const sigOf = (x) => (x && typeof x === 'object' ? JSON.stringify([x.n, x.best, x.fz, x.frozen, x.lost || null, x.day]) : '');
  let sent = '', writing = false;
  function snapshot(s, today) {
    const snap = snapOf(s, today);
    const sig = sigOf(snap);
    if (writing || sig === sent || sig === sigOf((S.members.get(S.me) || {}).streakSnap)) return;
    sent = sig;
    writing = true;
    D.updateMe(() => ({ streakSnap: Object.assign(snap, { at: new Date().toISOString() }) }), { quiet: true })
      .catch(() => (sent = ''))
      .then(() => (writing = false));
  }
  St.snapOf = (uid = S.me) => snapOf(G.of(uid), U.today()); // tests

  V.after = V.after || [];
  V.after.push(() => {
    try {
      if (!ready()) return;
      const s = G.of(S.me);
      const today = U.today();
      count(s, today);
      snapshot(s, today);
    } catch (e) {}
  });
})();
