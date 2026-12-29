/* One person in more than one circle (notes73 r8; owner, 2026-12-23: a new circle showed less of everything, and coming
   back to the first one announced it all as new). The rule: what I do or earn is mine in every circle, what we do
   together stays in its circle. A phone holds one circle at a time, so the open one leaves its part of my XP, badge
   counters and streak days on my profile (members/<me>.xc[<circle>], worked out in game.js: s.here); game.js adds the
   parts of the others. Written only from an up-to-date copy, a few seconds after it changes and before a switch.
   Older apps ignore xc; one from before 2026-12-02 may wipe it: it comes back as each circle is opened. */
(function () {
  'use strict';
  const A = window.A;
  const { U, S, D, V, G } = A;
  const C = (A.Circles = {});
  const NEED = ['circle', 'members', 'books', 'gone', 'prog', 'notes', 'pokes', 'heads', 'throws', 'reacts', 'proposals', 'msgs'];
  // (the older test suites: off, they count the writes and lay things over the data in memory)
  const ready = () => !window.NAQRA_NO_XC && !!S.me && D.joined() && D.canWrite() && D.fresh() && NEED.every((k) => S.loaded[k]) && !!G.xcHere();
  const saved = () => (((S.members.get(S.me) || {}).xc || {})[G.xcHere()]) || null;
  const sig = (x) => JSON.stringify([x.x || 0, x.n || {}, x.a || [], x.w || [], x.b || [], x.fr || {}, x.lead || [], x.sp || 0].map((v) => (v && !Array.isArray(v) && typeof v === 'object' ? Object.entries(v).sort() : v)));
  // did this circle have its part on my profile as the app opened? (V.celebrate: the first time is quiet)
  let known = null;
  C.known = () => window.NAQRA_NO_XC || (known == null ? (known = !!saved()) : known);
  let timer = 0, busy = null;
  /* → 'saved' | 'same' (nothing new to keep) | 'failed' (not saved, or it can't be worked out yet: no up-to-date copy).
     Leaving and deleting stop on 'failed' (auth.js): the copy in «قراءتي» counts this circle's XP as paid already. */
  C.save = (now) => {
    clearTimeout(timer);
    timer = 0;
    if (busy) return now ? busy.then(() => C.save(true)) : busy; // it may have left before what I just earned
    // not in the members (removed): nothing of mine to keep here; members not read yet is not that
    // (nor a phone that can't write here: nothing could be saved, and leaving must not wait for it)
    if (!ready()) return Promise.resolve(window.NAQRA_NO_XC || (S.loaded.members && !D.joined()) || !D.canWrite() ? 'same' : 'failed');
    const stats = G.of(S.me), h = stats.here, was = saved();
    if (!h || (was && sig(was) === sig(h))) return Promise.resolve('same');
    C.known();
    const key = G.xcHere(), part = { x: h.x, n: h.n, a: h.a, w: h.w, b: h.b, fr: h.fr, lead: h.lead, sp: h.sp, d: U.today() };
    busy = D.updateMe((m) => ({ xc: Object.assign({}, m.xc || {}, { [key]: part }) }), { quiet: true })
      .then(() => 'saved', () => 'failed')
      .then((r) => ((busy = null), r));
    return busy;
  };
  V.after = V.after || [];
  V.after.push(() => {
    try {
      if (timer || busy || !ready()) return;
      const h = G.of(S.me).here, was = saved();
      if (h && !(was && sig(was) === sig(h))) timer = setTimeout(() => C.save(), was ? 8000 : 1500);
    } catch (e) {}
  });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && timer && C.save());
})();
