/* Game layer: XP, levels, streaks, daily quests and badges.
   Everything is DERIVED from shared data (no counters are stored), so every viewer computes the same numbers. */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const S = A.S;
  const G = (A.G = {});

  G.XP = { page: 1, wird: 20, onTime: 10, firstReply: 3, carry: 15, first: 10, note: 5, take: 8, reply: 2, liked: 2, shelf: 10, review: 5, book: 100, cheer: 1, quests: 30, bonus: 20, chestXp: 15, bigChest: 100, gold: 15, boss: 50, head: 3 };
  // Prospective Saturday cutover. Set to the first full release week before shipping.
  G.REWARDS_FROM = '2027-01-02';
  // +3 for the first reply of the day to someone else: from G.REWARDS_FROM on, for good (owner, n75 review: «خليها دايمة»;
  // it began as a two-week trial). The name stays for the dashboard's report.
  G.replyTrial = (day) => day >= G.REWARDS_FROM;
  G.HEAD_Q = '2026-11-06'; // the daily quest «حط عنوان للورد ده» from this day (older apps can't show it)
  /* The golden page (a hidden page per portion, found by reading it) was taken out on 2026-11-29 (owner: it muddled
     the portion bar). Finds already recorded (members/<uid>.gold["book|portion"] = day) keep their XP and badges;
     a find recorded from this day on (an older app) earns nothing. */
  G.GOLD_END = '2026-11-30'; // the day the app without it ships (never earlier: a level would drop)
  /* Daily quests from this day on are made from what each member is reading (quests.js) and recorded on the
     member doc when done (questDays[day] = {b: bonus done}); days before keep the old picked-at-random quests. */
  G.QUEST_V2 = '2026-11-02'; // the day the new quests went out (keep it no earlier than that)
  /* «اقرا معاهم» (owner's pick «ب», 2026-12-01): each member picks the circle books they read with the circle. The choice
     is `prog.in` on their own progress doc (shared, only they write it): an ISO time = joined then, 1 = in from the
     start, 0 = «مش دلوقتي» / left, missing = no choice yet → whoever added the book is in; a book added from
     G.JOIN_V on has nobody else; an older one keeps whoever already read in it (G.hasRead). A book I don't read is
     never late, never on Today, never nagged about; the per-book "together" places count its readers only. Circle-wide
     things (XP, streak, boss, weekly goal, leaderboard) count pages from any book, as before. The e2e harness sets
     window.NAQRA_ALL_READ so the older suites keep "everyone reads every book" (an explicit choice still wins). */
  G.JOIN_V = '2026-12-01'; // the day «اقرا معاهم» ships (never earlier: older books would drop their readers)
  G.hasRead = (p) => !!p && (!!p.finished || !!p.from || Object.keys(p.done || {}).length > 0 || (p.seen || []).length > 0);
  G.reads = (book, uid = S.me) => {
    if (!book) return false;
    if (A.D.isPrivate(book.id)) return true;
    const p = A.D.prog(book.id, uid);
    const pin = p ? p.in : undefined;
    if (pin !== undefined && pin !== null) return !!pin;
    if (typeof window !== 'undefined' && window.NAQRA_ALL_READ) return true;
    if (book.addedBy && book.addedBy === uid) return true;
    if (book.addedAt && (U.isoKey(book.addedAt) || '') >= G.JOIN_V) return false;
    return G.hasRead(p);
  };
  G.readers = (book) => A.D.memberIds().filter((u) => G.reads(book, u));
  /* What a day's chest holds besides its XP, the same on every phone: a streak freeze, extra XP, or just wisdom. */
  G.chestReward = (uid, day) => {
    const r = U.hash(uid + '|chest|' + day) % 10;
    return r < 2 ? 'fz' : r < 5 ? 'xp' : 'wisdom';
  };
  /* From this day a chest «freeze» that finds the member already holding 2 (the cap) is +15 XP instead (counted
     in the streak below, so every phone agrees; days before keep the old rule: the freeze was simply lost). */
  G.CHEST_V2 = '2026-12-04'; // the day it ships (never earlier: XP on past days must not change)
  // notes73 r5 (owner): from this day the big chest also gives a sure freeze, and the freeze of 7 reading days in a row
  // is +15 XP when two are held already (it was lost). The day after it ships: past days must not change
  G.FREEZE_V3 = '2026-12-24';
  // notes73 r7 (owner): a sheet thrown at the boss takes one health, in weeks starting on this Saturday or after it
  // (G.bossThrown). Move it to the Saturday of the release's week when it ships: weeks before it never change
  G.BOSS_THROWS_V = '2026-12-19';
  // weeks starting from this Saturday on: a weekly win counts paper reading of current members only, as the arena does.
  // Earlier weeks count everyone's, as they did: a win already paid stays when the one who made it leaves
  G.PAPER_MEMBERS_V = '2026-12-26';
  G.BIG_CHEST_DAYS = 5; // days with all quests in one week (Saturday to Friday) for the big chest
  /* notes63 B14-3: review XP. A review is words of 20+ characters on a shelf item. Until G.REVIEW_V2 each one gave
     +5 XP on the day it was last saved (any status, any source: a Goodreads import brought hundreds). From that day a
     review counts once per book (title + author: two copies of one book are one review) and at most G.REVIEW_DAY a day,
     its day being when its words first became a review (`revAt`, written by V.saveShelfItem and the import) or else
     when the book was added. A review whose day is before G.REVIEW_V2 keeps the old rule, so no XP already earned goes.
     `entries` = [[id, item]] of one member's stored shelf; the result maps each item that earns to the day it earns on.
     The same on every phone: it reads only the stored items. */
  G.REVIEW_V2 = '2026-12-13'; // the day after it ships (2026-12-12; never earlier: XP shown before must not drop)
  G.REVIEW_DAY = 3;
  G.isReview = (it) => !!it && String(it.review || '').trim().length >= 20;
  G.reviewXp = (entries) => {
    const out = new Map();
    const list = entries
      .filter(([, it]) => G.isReview(it))
      .map(([id, it]) => ({ id, it, d: U.isoKey(it.revAt || it.at) || '' }))
      .sort((a, b) => a.d.localeCompare(b.d) || String(a.it.at || '').localeCompare(String(b.it.at || '')) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const seen = new Set(), perDay = new Map();
    for (const x of list) {
      const k = A.Imp ? A.Imp.key(x.it.title, x.it.author) : String(x.it.title || '');
      if (!x.d || x.d < G.REVIEW_V2) {
        // the old rule: every review, on the day it was last saved
        const d0 = U.isoKey(x.it.updatedAt || x.it.at);
        if (d0) out.set(x.id, d0);
        seen.add(k);
        continue;
      }
      const n = perDay.get(x.d) || 0;
      if (seen.has(k) || n >= G.REVIEW_DAY) continue;
      perDay.set(x.d, n + 1);
      seen.add(k);
      out.set(x.id, x.d);
    }
    return out;
  };

  /* ---------- days off («يوم إجازة») ----------
     meta/circle.off = { dates: ['2026-11-10', …], weekly: [{ d: 5, from: '2026-11-03', to?: '…' }, …] }
     (d = the day of the week as Date.getDay: 0 Sunday … 5 Friday, 6 Saturday). A weekly day off counts from the
     day it was set and, once taken off, only until the day before; dates are added for today or later. On a day
     off nothing is expected: portions skip it, streaks wait over it, goals and quests don't count it. Reading on
     it still counts as usual. Owner and admins set it (circle settings, or a day in the plan calendar). */
  const offParse = (o) => {
    o = (o && typeof o === 'object' && o) || {};
    const dates = new Set((Array.isArray(o.dates) ? o.dates : []).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)));
    const weekly = (Array.isArray(o.weekly) ? o.weekly : []).filter((w) => w && w.d >= 0 && w.d <= 6 && w.from).map((w) => ({ d: +w.d, from: w.from, to: w.to || '' }));
    return { dates, weekly };
  };
  /* A book's own days off (round 48, «الكتاب ده بس»): book.off = {dates, weekly}, the same shape as the circle's.
     G.offCfg(c, book) = the circle's days off and that book's own; without a book, the circle's alone. */
  G.offCfg = (c = S.circle, book) => {
    const a = offParse(c && c.off);
    if (book && book.off) {
      const b = offParse(book.off);
      for (const d of b.dates) a.dates.add(d);
      a.weekly = a.weekly.concat(b.weekly);
    }
    return { dates: a.dates, weekly: a.weekly, none: !a.dates.size && !a.weekly.length };
  };
  /* A book's days off: the circle's + its own. Everything about one book takes these: its portions' dates, its
     calendar, its catch-up and rest days, its Today card, its widget line, its reading quest, its forecast. */
  G.bookOffCfg = (book, c = S.circle) => book && A.D.isPrivate(book.id) ? G.breakCfg() : G.offCfg(c, book);
  /* The book's own days off only ({dates, weekly}), for the «أيام الإجازة» sheet. */
  G.bookOwnOff = (book) => offParse(book && book.off);
  G.hasOwnOff = (book) => {
    const o = book && book.off;
    return !!o && ((Array.isArray(o.dates) && o.dates.length > 0) || (Array.isArray(o.weekly) && o.weekly.length > 0));
  };
  /* A member's own days off (the streak, its first 7 days, the reminder): a day the circle is off, or a day off for
     EVERY circle book the member read on that day. One book off on its own leaves the others to read, so the streak
     doesn't wait over it. The same on every phone (books and prog are shared).
     Each day is judged by the books of that day (fix b1-A1: finishing a book, joining one or leaving one never changes
     a day gone by): a book counts on day d only from its plan's start (the first day a day off pushed it off, `start0`,
     still counts) to its end: its `doneAt` once finished (early or late), else its last due, or no end while it is
     still read past that; and only from the day I joined it (`prog.in` as a time) and, for each time I left it, until
     the day before (`prog.left` = [{at, in}, …], written by «مش هكمّل دلوقتي» / «مش دلوقتي»; an older single {at, in}
     is the first one). A book with no plan counts from the day it was added the same way. */
  const dayOf = (t) => (typeof t === 'string' && Date.parse(t) > 0 ? U.isoKey(t) : '');
  // the times I left a book ([{at, in}], oldest first)
  G.leftOf = (p) => {
    const l = p && p.left;
    return (Array.isArray(l) ? l : l ? [l] : []).filter((x) => x && dayOf(x.at));
  };
  // the stretches of days a book counts for a member ([{from, to}], '' = open): its plan ∩ the times they read it
  const bookSpans = (b, uid) => {
    const p = A.D.prog(b.id, uid);
    const ws = G.wirds(b);
    const st = b.status || 'reading';
    let from, to;
    if (ws.length) {
      const w0 = ws[0];
      // a day off that pushed the first portion (G.redate's start0) is still a day of the plan (fix2 b1-A2)
      from = w0.start0 && w0.start0 < w0.start && G.nextOn(w0.start0, G.bookOffCfg(b)) === w0.start ? w0.start0 : w0.start;
      const due = ws[ws.length - 1].due;
      // fix2 b1-A1: finished → up to doneAt; still read past the last due → open (until doneAt comes)
      if (st === 'done' && dayOf(b.doneAt)) to = dayOf(b.doneAt);
      else to = st === 'reading' && due < U.today() ? '' : due;
    } else {
      from = dayOf(b.addedAt);
      to = st === 'reading' ? '' : dayOf(b.doneAt);
      if (!to && st !== 'reading') return [];
    }
    const out = [];
    const add = (a, z) => {
      const f = a && a > from ? a : from;
      const t = z && (!to || z < to) ? z : to;
      if (!(f && t && f > t)) out.push({ from: f, to: t });
    };
    const lefts = G.leftOf(p);
    // every time I read it before leaving (also when I came back later: fix2 b1-A3)
    for (const lf of lefts) add(dayOf(lf.in), U.addDays(dayOf(lf.at), -1));
    if (G.reads(b, uid)) {
      const j = dayOf(p && p.in);
      add(lefts.length && !j ? dayOf(lefts[lefts.length - 1].at) : j, '');
    }
    return out;
  };
  /* A personal break («أنا في إجازة», notes63 B4-1): `members/<uid>.away = {from, to, why?}` (the one now or coming,
     or the last one, kept after it ends so the days stay judged as they were) and `awayLog = [{from, to}]` (earlier
     ones, the last 60 days). Each is at most 14 days; at most 14 in any 30 (the app's check, away.js). */
  const DAYK = /^\d{4}-\d\d-\d\d$/;
  const spanOk = (x) => !!x && typeof x === 'object' && DAYK.test(x.from || '') && DAYK.test(x.to || '') && x.from <= x.to;
  G.awaySpans = (uid = S.me) => {
    const m = (S.members && S.members.get(uid)) || {};
    return [m.away, ...(Array.isArray(m.awayLog) ? m.awayLog : [])].filter(spanOk).map((x) => ({ from: x.from, to: x.to }));
  };
  G.awayOn = (uid, d) => G.awaySpans(uid).some((x) => d >= x.from && d <= x.to);
  // my break, when it is today or still to come ({from, to, why}), else null
  G.awayOf = (uid = S.me) => {
    const a = ((S.members && S.members.get(uid)) || {}).away;
    return spanOk(a) && a.to >= U.today() ? a : null;
  };
  // the break I'm on today, else null
  G.awayNow = (uid = S.me) => {
    const a = G.awayOf(uid);
    return a && a.from <= U.today() ? a : null;
  };
  G.breakCfg = (uid = S.me, base = G.offCfg(null)) => {
    // my break's days are days off for me: the streak waits, the reminders pause (B4-1)
    for (const s of G.awaySpans(uid))
      for (let d = s.from, i = 0; d <= s.to && i < 31; d = U.addDays(d, 1), i++) base.dates.add(d);
    if (base.dates.size) base.none = false;
    return base;
  };
  /* notes73 r8 (owner: a second circle showed a lower level, and coming back announced it all again): what I earned is
     mine in every circle. A phone holds one circle at a time, so each circle leaves its own part on the member's
     profile while it is open (circles.js): members/<uid>.xc[<circle, 8 letters>] = {x: XP earned with that circle
     (portions, notes, a book finished, the boss…; pages, quests and the shelf are the person's already), n: the badge
     counters behind it, a: days active only there (a note, a message), w: my days off there, b: weeks its boss fell (a
     week pays once, however many circles its pages hit), sp: «ورقات» spent there, d}. XP, level,
     badges and the streak add the parts of the other circles to the open one's. a / w are runs of days: [[day, length]…]. */
  const XC_KINDS = new Set(['wird', 'onTime', 'first', 'book', 'take', 'note', 'liked', 'reply', 'head', 'cheer']);
  const XC_N = ['wirdsDone', 'onTime', 'firsts', 'booksDone', 'notes', 'quotes', 'questions', 'takes', 'replies', 'msgs', 'likesRecv', 'likesGiven', 'cheers', 'votes', 'gifts', 'pranks', 'reacts', 'heads', 'fullIndex', 'circleFull'];
  const XC_0 = '2026-01-01';
  G.xcKey = (id) => String(id || '').slice(0, 8);
  G.xcHere = () => G.xcKey(((A.P && A.P.circle && A.P.circle()) || A.CIRCLE || {}).id);
  const xcOthers = (uid) => {
    const m = (S.members && S.members.get(uid)) || {}, here = G.xcHere();
    return m.xc && typeof m.xc === 'object' ? Object.entries(m.xc).filter(([k, v]) => k !== here && v && typeof v === 'object').map(([, v]) => v) : [];
  };
  // Only the winning circle writes fr: XP is the same on every phone and for every viewer (n75 review: a
  // sessionStorage hint for a deleted winner made my own total differ from what the others saw; it is gone).
  G.hasReplyCredit = (uid, day) => !!G.of(uid).replyDays?.[day] || xcOthers(uid).some((part) => part.fr?.[day]);
  const xcRuns = (days) => {
    const out = [];
    for (const n of [...new Set(days)].map((d) => U.diffDays(XC_0, d)).sort((a, b) => a - b)) {
      const l = out[out.length - 1];
      if (l && l[0] + l[1] === n) l[1]++;
      else out.push([n, 1]);
    }
    return out;
  };
  const xcDays = (runs) => (Array.isArray(runs) ? runs : []).filter((r) => Array.isArray(r) && Number.isInteger(r[0]) && r[1] > 0 && r[1] < 4000).flatMap(([n, l]) => Array.from({ length: l }, (_, i) => U.addDays(XC_0, n + i)));
  // the counters of my other circles ({} when there are none): goals.js asks it whether a «first time» is really one
  G.xcElse = (uid = S.me) => {
    const n = {};
    for (const o of xcOthers(uid)) for (const k of XC_N) if (+(o.n || {})[k] > 0) n[k] = (n[k] || 0) + +o.n[k];
    return n;
  };
  G.xcSpent = (uid = S.me) => xcOthers(uid).reduce((n, o) => n + Math.max(0, Math.round(+o.sp || 0)), 0);
  /* A circle made from this day on starts counting the day it is made, and a member the day they join it: a new circle
     had its first week's goal reached, and old bosses beaten, by pages read before it was there (notes73 r8). Circles
     from before keep what they have. '' = no such day. My own place («قراءتي», settings.solo) is no new circle: its first
     week counts whole, from its Saturday (not the weeks before: their bosses would pay again). */
  G.CIRCLE_V = (typeof window !== 'undefined' && window.NAQRA_CIRCLE_V) || '2026-12-25'; // (the older test suites: never)
  const membershipKey = () => {
    const P = A.P, c = P?.circle?.() || A.CIRCLE || {};
    const joined = P?.joinedAt ? [...S.members.keys()].map((u) => P.joinedAt(u)).join('|') : '';
    return [c.id, c.created_at, c.settings?.solo, G.CIRCLE_V, joined].join('|');
  };
  const countFrom = (uid) => {
    const c = (A.P && A.P.circle && A.P.circle()) || A.CIRCLE || {};
    const made = c.created_at ? U.isoKey(c.created_at) : '';
    if (!made || made < G.CIRCLE_V) return '';
    // «قراءتي»: its first week whole for its own person only; anyone else, from the day they joined (that day too)
    const start = (c.settings || {}).solo && (c.settings || {}).solo === uid ? U.weekStart(made) : made;
    const m = S.members.get(uid);
    const j = (m && U.isoKey((A.P && A.P.joinedAt && A.P.joinedAt(uid)) || m.joinedAt)) || '';
    return j > made ? j : start;
  };
  /* A circle book copied into my own place as I left its circle (20261223120000_keep_reading.sql: book.kept = {c, at})
     earned its XP there, and that part is on my profile: here only what came after counts. */
  const keptPaid = (uid, bid, iso) => {
    const k = (S.books.get(bid) || {}).kept;
    return !!(k && k.c && k.at && ((S.members.get(uid) || {}).xc || {})[k.c] && String(iso || '') <= k.at);
  };
  // here: only this circle's days off (what it leaves on the profile), else my other circles' too
  G.memberOffCfg = (uid = S.me, here = false) => {
    const base = G.breakCfg(uid, G.offCfg());
    if (!here) {
      for (const o of xcOthers(uid)) for (const d of xcDays(o.w)) base.dates.add(d);
      if (base.dates.size) base.none = false;
    }
    const all = [];
    for (const b of S.books.values()) {
      if (!b || A.D.isPrivate(b.id)) continue;
      const sp = bookSpans(b, uid);
      if (!sp.length) continue;
      const cfg = G.bookOffCfg(b);
      for (const s of sp) all.push(Object.assign({}, cfg, s, { own: G.hasOwnOff(b) }));
    }
    if (!all.some((c) => c.own)) return base;
    return Object.assign({}, base, { all, none: false });
  };
  G.isOff = (d, cfg = G.offCfg()) => {
    if (cfg.none) return false;
    if (cfg.dates.has(d)) return true;
    if (cfg.weekly.length) {
      const dow = U.parseD(d).getDay();
      if (cfg.weekly.some((w) => w.d === dow && d >= w.from && (!w.to || d <= w.to))) return true;
    }
    if (!cfg.all) return false;
    // the books of that day only (see memberOffCfg); none that day: only the circle's days off
    const act = cfg.all.filter((c) => (!c.from || d >= c.from) && (!c.to || d <= c.to));
    return act.length > 0 && act.every((c) => G.isOff(d, c));
  };
  /* No reading weekday left: the weekly days off in force with no end cover all seven days (fix b1-A3). Saving such
     days off is refused (offdays.js); the date helpers below never search for a reading day that can't come. */
  G.noReadDay = (cfg) => !!cfg && !cfg.none && new Set(cfg.weekly.filter((w) => !w.to).map((w) => +w.d)).size >= 7;
  G.offToday = () => G.isOff(U.today());
  // today off for this book (the circle's day off or its own)
  G.bookOffToday = (book) => G.isOff(U.today(), G.bookOffCfg(book));
  /* Weekly days off in force now (for the settings and texts): [5] for «كل جمعة». */
  G.offWeekdays = (cfg = G.offCfg(), day = U.today()) => [...new Set(cfg.weekly.filter((w) => day >= w.from && (!w.to || day <= w.to)).map((w) => w.d))].sort();
  /* Reading days from a to b, both included. */
  G.workDays = (a, b, cfg = G.offCfg()) => {
    let n = 0;
    for (let d = a, i = 0; d <= b && i < 4000; d = U.addDays(d, 1), i++) if (!G.isOff(d, cfg)) n++;
    return n;
  };
  /* The first reading day on or after d. With no reading day to be found (G.noReadDay, or none within ~11 years)
     these three helpers fall back to plain calendar days, never to the day their search stopped on (fix b1-A3). */
  G.nextOn = (d, cfg = G.offCfg()) => {
    if (!G.isOff(d, cfg) || G.noReadDay(cfg)) return d;
    for (let i = 0, x = d; i < 4000; i++) {
      x = U.addDays(x, 1);
      if (!G.isOff(x, cfg)) return x;
    }
    return d;
  };
  /* The day the n-th reading day falls on, counting from d (d itself counts when it's a reading day). */
  G.endAfter = (d, n, cfg = G.offCfg()) => {
    const d0 = d;
    let k = 0;
    if (!G.noReadDay(cfg)) for (let i = 0; i < 4000; i++, d = U.addDays(d, 1)) if (!G.isOff(d, cfg) && ++k >= n) return d;
    return U.addDays(d0, Math.max(0, n - 1));
  };
  /* n reading days after d (0: d itself). */
  G.addWork = (d, n, cfg = G.offCfg()) => {
    const d0 = d, n0 = n;
    if (n > 0 && G.noReadDay(cfg)) return U.addDays(d0, n0);
    for (let i = 0; n > 0 && i < 4000; i++) {
      d = U.addDays(d, 1);
      if (!G.isOff(d, cfg)) n--;
    }
    return n > 0 ? U.addDays(d0, n0) : d;
  };
  G.weeklyOnly = (cfg) => ({ dates: new Set(), weekly: cfg.weekly, none: !cfg.weekly.length });
  /* The day a portion that starts on s ends: `len` reading days for a short one; a week-long one (calendar
     days `cal`) stays that week, a holiday inside it adding a day. */
  G.wirdEnd = (s, len, cal, cfg = G.offCfg()) => (cal >= 7 ? G.endAfter(s, G.workDays(s, U.addDays(s, cal - 1), G.weeklyOnly(cfg)), cfg) : G.endAfter(s, len, cfg));
  /* A book's portions laid out again after the days off changed (old → new): the ones already past stay; one
     under way keeps its first day; each keeps its length in reading days (a week-long one its week). null when
     nothing moves. */
  G.redate = (book, oldC, newC, today = U.today()) => {
    const ws = G.wirds(book);
    if (!ws.length) return null;
    const out = [];
    let prevOld = null, prevNew = null, changed = false;
    for (const w of ws) {
      if (w.due < today) {
        out.push(w);
        prevOld = prevNew = w.due;
        continue;
      }
      const cal = U.diffDays(w.start, w.due) + 1;
      let held = 0;
      if (cal >= 7) for (const d of oldC.dates) if (d >= w.start && d <= w.due) held++;
      const len = cal >= 7 ? cal - held : Math.max(1, G.workDays(w.start, w.due, oldC));
      let start;
      if (w.start < today) start = w.start;
      else if (prevOld) {
        // right after the one before (in its new place), keeping any reading days left between them
        const gap = w.start > U.addDays(prevOld, 1) ? G.workDays(U.addDays(prevOld, 1), U.addDays(w.start, -1), oldC) : 0;
        start = G.addWork(G.nextOn(U.addDays(prevNew, 1), newC), gap, newC);
      }
      else {
        // the plan's first portion has none before it: a day off that pushed it keeps its first day in `start0`, so
        // taking that day off out brings it back (fix b1-A4). start0 holds only while the days from it to the
        // portion's start are all off (a plan moved by hand since then starts from where it is now).
        const s0 = w.start0 && w.start0 < w.start && G.nextOn(w.start0, oldC) === w.start ? w.start0 : w.start;
        start = G.nextOn(s0 < today ? today : s0, newC);
        const x = Object.assign({}, w, { start });
        if (start !== s0) x.start0 = s0;
        else delete x.start0;
        const due = G.wirdEnd(start, len, len, newC);
        prevOld = w.due;
        prevNew = due;
        if (start !== w.start || due !== w.due) changed = true;
        out.push(Object.assign(x, { due }));
        continue;
      }
      const due = G.wirdEnd(start, len, len, newC);
      prevOld = w.due;
      prevNew = due;
      if (start !== w.start || due !== w.due) changed = true;
      out.push(Object.assign({}, w, { start, due }));
    }
    return changed ? out : null;
  };
  /* Portions from i on laid out again from `start`: each keeps its length in reading days (a week-long one its
     week) and any reading day left empty between two of them (a catch-up day) stays. */
  G.relay = (ws, i, start, cfg = G.offCfg()) => {
    const out = ws.map((w) => Object.assign({}, w));
    for (let j = i; j < out.length; j++) {
      const w0 = ws[j];
      const cal = U.diffDays(w0.start, w0.due) + 1;
      const len = G.wirdLen(w0, cfg);
      let s;
      if (j === i) s = G.nextOn(start, cfg);
      else {
        const gap = w0.start > U.addDays(ws[j - 1].due, 1) ? G.workDays(U.addDays(ws[j - 1].due, 1), U.addDays(w0.start, -1), cfg) : 0;
        s = gap ? G.addWork(G.nextOn(U.addDays(out[j - 1].due, 1), cfg), gap, cfg) : G.nextOn(U.addDays(out[j - 1].due, 1), cfg);
      }
      out[j].start = s;
      out[j].due = G.wirdEnd(s, len, cal >= 7 ? cal : len, cfg);
    }
    return out;
  };
  /* A catch-up day of a book: a reading day inside its plan with no portion on it (a day the plan left empty so
     the circle can catch up). */
  G.gapDay = (book, d = U.today(), cfg = G.bookOffCfg(book)) => {
    const ws = G.wirds(book);
    if (!ws.length || d < ws[0].start || d > ws[ws.length - 1].due || G.isOff(d, cfg)) return false;
    return !ws.some((w) => d >= w.start && d <= w.due) && !G.restDay(book, d, cfg);
  };
  /* «بداية جديدة» (round 36): the planner moved the plan on from portion k (G.relay + V.savePlan); that portion
     carries `fresh = {by, at, rest?}` in `wirds`. The empty reading days right before it (the days the circle fell
     behind on, and a break week before it starts) are a rest, not catch-up days: no 🔄. The portion before it
     (or, for the first portion, the day of the change) bounds them. Older apps ignore the field. */
  const freshAfter = (ws, d) => {
    let j = 0;
    for (; j < ws.length && ws[j].start <= d; j++) if (d <= ws[j].due) return -1;
    return j < ws.length && ws[j].fresh ? j : -1;
  };
  G.restDay = (book, d = U.today(), cfg = G.bookOffCfg(book)) => {
    const ws = G.wirds(book);
    if (!ws.length || G.isOff(d, cfg)) return false;
    const j = freshAfter(ws, d);
    if (j < 0) return false;
    return j > 0 || d >= U.isoKey(ws[j].fresh.at || '') || false;
  };
  /* The hook for «اليوم» and the plan: a book resting today (a «بداية جديدة» that starts later: a break or «بكرة»):
     {until: the day portion w starts, w, by, at, rest: 1 for «استراحة أسبوع»}; null otherwise. */
  G.resting = (book, d = U.today()) => {
    if (!book || !G.restDay(book, d)) return null;
    const ws = G.wirds(book);
    const w = ws[freshAfter(ws, d)];
    return { until: w.start, w, by: w.fresh.by || '', at: w.fresh.at || '', rest: w.fresh.rest ? 1 : 0 };
  };
  /* Where a fresh start begins by default: the first portion nobody in the circle finished, at most the one the
     plan is on today. */
  G.freshFrom = (book, today = U.today()) => {
    const ws = G.wirds(book);
    if (!ws.length) return 0;
    let cur = ws.findIndex((w) => w.due >= today);
    if (cur < 0) cur = ws.length - 1;
    const progs = G.readers(book).map((u) => A.D.prog(book.id, u)).filter((p) => p && p.done);
    const k = ws.findIndex((w) => !progs.some((p) => p.done[w.id]));
    return k < 0 ? cur : Math.min(k, cur);
  };
  /* «الحلقة كلها متأخرة» (round 36): the circle as a whole fell behind the plan in a book, so the planner is offered
     a fresh start. All of:
       - a circle book with 5+ portions, not resting, at least 4 portions whose day has gone by;
       - nobody finished any of the last 3 portions whose day has gone by (one member keeping up means the circle is
         moving: it never fires for a circle on time);
       - of the members the plan expects 4+ of those portions from (G.startOf: joined before them, didn't choose to
         start after them), at least two thirds are 4+ portions late (G.behind) — so one slow member in a circle of
         2 or more never sets it off; a circle of one that is 4+ late does.
     → {k (index to start from, G.freshFrom), w, late, of} or null. */
  G.stalled = (book, today = U.today()) => {
    if (!book || A.D.isPrivate(book.id) || (book.status || 'reading') !== 'reading') return null;
    const ws = G.wirds(book);
    if (ws.length < 5 || G.resting(book, today)) return null;
    let past = ws.findIndex((w) => w.due >= today);
    if (past < 0) past = ws.length;
    if (past < 4) return null;
    const ms = G.readers(book);
    const last3 = ws.slice(past - 3, past);
    if (ms.some((u) => {
      const p = A.D.prog(book.id, u);
      return !!(p && p.done && last3.some((w) => p.done[w.id]));
    })) return null;
    const el = ms.filter((u) => past - G.startOf(book, u).i >= 4);
    if (!el.length) return null;
    const late = el.filter((u) => G.behind(book, u).late.length >= 4).length;
    if (late * 3 < el.length * 2) return null;
    const k = G.freshFrom(book, today);
    return { k, w: ws[k], late, of: el.length };
  };
  /* The plan's usual portion size (the middle one), and whether a portion is far from it. */
  G.typSize = (ws) => {
    const sz = ws.map((w) => w.to - w.from + 1).sort((a, b) => a - b);
    return sz.length ? sz[Math.floor(sz.length / 2)] : 0;
  };
  G.oddSize = (w, typ) => {
    const n = w.to - w.from + 1;
    return typ >= 4 && (n >= Math.ceil(typ * 1.6) || n <= Math.floor(typ / 2)) ? (n > typ ? 'long' : 'short') : '';
  };
  G.offInWeek = (ws, cfg = G.offCfg()) => 7 - G.workDays(ws, U.addDays(ws, 6), cfg);
  /* Only legacy weeks prorate the target. Keep the original wins and throw caps. */
  G.weekGoal = (ws = U.weekStart(), cfg = G.offCfg()) => {
    const c = S.circle || {};
    const goal = +(c.weeklyGoals || {})[ws] || +c.weeklyGoal || 300;
    if (ws >= G.REWARDS_FROM) return goal;
    const on = 7 - G.offInWeek(ws, cfg);
    return on >= 7 ? goal : Math.max(10, Math.round((goal * Math.max(1, on)) / 7));
  };
  /* Days with all quests that a week needs for the big chest: five, or fewer when the week has fewer reading days. */
  // in more than one circle: the days off of all of them, so the same week needs the same days in each (notes73 r8)
  const chestCfg = (uid) => (xcOthers(uid).length ? G.memberOffCfg(uid) : G.offCfg());
  G.bigChestDays = (ws = U.weekStart(), cfg = chestCfg(S.me)) => Math.max(1, Math.min(G.BIG_CHEST_DAYS, 7 - G.offInWeek(ws, cfg)));
  /* A portion's length in reading days, the way it was laid out: a week-long one stays a week whatever the weekly
     days off; shorter ones are counted in reading days. */
  G.wirdLen = (w, cfg = G.offCfg()) => {
    const span = U.diffDays(w.start, w.due) + 1;
    if (span < 7) return Math.max(1, G.workDays(w.start, w.due, cfg));
    let held = 0; // holidays (dated days off) that made it longer
    for (const d of cfg.dates) if (d >= w.start && d <= w.due) held++;
    return Math.max(1, span - held);
  };

  /* Level L needs 25·(L−1)·(L+2) XP in total: 0, 100, 250, 450, 700, 1000, 1350 … */
  G.need = (lv) => 25 * (lv - 1) * (lv + 2);
  G.levelOf = (xp) => {
    let lv = 1;
    while (G.need(lv + 1) <= xp) lv++;
    const base = G.need(lv);
    const next = G.need(lv + 1);
    return { lv, cur: xp - base, span: next - base, toNext: next - xp };
  };
  const TITLES = [
    ['قارئ جديد', 'New reader'],
    ['فاتح الكتاب', 'Page turner'],
    ['رفيق الورق', 'Paper companion'],
    ['صاحب الورد', 'Keeper of the wird'],
    ['قارئ نهم', 'Avid reader'],
    ['دودة كتب', 'Bookworm', 'عاشق الكتب'],
    ['خير جليس', 'Finest companion'],
    ['حارس المكتبة', 'Library keeper'],
    ['حكيم الحلقة', 'Circle sage'],
    ['بحر المعرفة', 'Sea of knowledge'],
  ];
  G.title = (lv) => {
    const t = TITLES[Math.min(lv, TITLES.length) - 1];
    const extra = lv > TITLES.length ? ' ' + L.num(lv - TITLES.length + 1) : '';
    return L(...t) + extra;
  };

  /* Badges come in groups with up to four levels (bronze, silver, gold, diamond). The first level keeps the
     original ids so badges already earned stay earned. `v` reads a number from the person's stats. */
  G.BADGE_GROUPS = [
    { g: 'pages', ic: 'scroll', tip: ['الصفحة بتتحسب لما تقف عليها شوية.', 'A page counts once you pause on it.', 'تُحسب الصفحة حين تتوقف عندها قليلًا.'] },
    // `tic`: the tip's icon in the badge sheet (the freeze, as in «حصيلتك»; others ⓘ)
    { g: 'streak', ic: 'flame', tic: 'snow', tip: ['حماية بعد كل ٧ أيام ورا بعض', 'A freeze after every 7 days in a row', 'حماية بعد كل ٧ أيام متتالية'] }, // climb52 me-r7b-2: a label (Sol's words)
    { g: 'days', ic: 'calendar', tip: ['الأيام اللي قريت فيها، مش لازم ورا بعض.', 'Days you read on — they do not have to be in a row.', 'الأيام التي قرأت فيها، ولا يلزم أن تكون متتالية.'] },
    { g: 'marathon', ic: 'bolt', tip: ['عدد الصفحات في يوم واحد.', 'Pages read in a single day.'] },
    { g: 'hours', ic: 'clock', tip: ['وقتك في القارئ، وبيقف لما تسيب الموبايل.', 'Time in the reader; it stops when you put the phone down.', 'وقتك في القارئ، ويتوقف حين تترك الهاتف.'] },
    { g: 'wirds', ic: 'check', tip: ['علّم الورد إنه خلص لما تخلّص صفحاته.', 'Mark a portion done when you finish its pages.', 'عندما تنهي صفحات الورد، علّمه منتهيًا.'] },
    { g: 'ontime', ic: 'clock', tip: ['خلّص الورد في ميعاده أو قبله.', 'Finish a portion on or before its due day.', 'أنهِ الورد في موعده أو قبله.'] },
    { g: 'pioneer', ic: 'bolt', tip: ['خليك أول واحد في الحلقة يخلّص الورد.', 'Be the first in the circle to finish a portion.', 'كن أول من ينهي الورد في الحلقة.'] },
    { g: 'books', ic: 'trophy', tip: ['خلّص كتاب ودوس «خلّصت الكتاب».', 'Finish a book and tap “I finished it”.', 'أنهِ كتابًا واضغط «أنهيت الكتاب».'] },
    { g: 'notes', ic: 'note', tip: ['ظلّل أو حط ملاحظة وإنت بتقرا.', 'Highlight or add a note while reading.', 'ظلّل أو ضع ملاحظة أثناء القراءة.'] },
    { g: 'quotes', ic: 'quote', tip: ['لما تظلّل، اختار «اقتباس».', 'When highlighting, choose “Quote”.', 'عندما تظلّل، اختر «اقتباس».'] },
    { g: 'questions', ic: 'question', tip: ['اختار «سؤال» لما تحط ملاحظة.', 'Choose “Question” when adding a note.', 'اختر «سؤال» عندما تضع ملاحظة.'] },
    { g: 'takes', ic: 'sparkle', tip: ['اكتب خلاصتك بعد ما تخلّص الورد.', 'Write your takeaway after a portion.', 'اكتب خلاصتك بعد أن تنهي الورد.'] },
    { g: 'talk', ic: 'chat', tip: ['ردود على الملاحظات ورسايل في النقاش.', 'Replies to notes and messages in discussions.', 'الردود على الملاحظات والرسائل في النقاش.'] },
    { g: 'loved', ic: 'heart', tip: ['الإعجابات اللي بتجيلك على ملاحظاتك.', 'Likes your notes receive.', 'الإعجابات التي تصلك على ملاحظاتك.'] },
    { g: 'generous', ic: 'heart', tip: ['ادّي قلب لملاحظات صحابك.', "Like your friends' notes.", 'سجّل إعجابك بملاحظات أصدقائك.'] },
    { g: 'cheer', ic: 'clap', tip: ['شجّع أو فكّر صحابك من الحلقة.', 'Cheer on or nudge friends from the circle.', 'شجّع أصدقاءك أو ذكّرهم من الحلقة.'] },
    { g: 'voter', ic: 'vote', tip: ['صوّت على الكتب المقترحة للحلقة.', 'Vote on the books suggested to the circle.'] },
    { g: 'shelf', ic: 'shelf', tip: ['ضيف لمكتبتك الكتب اللي قريتها قبل كده.', 'Add the books you have read to your shelf.', 'أضف إلى مكتبتك الكتب التي قرأتها من قبل.'] },
    { g: 'critic', ic: 'edit', tip: ['اكتب رأيك (أكتر من سطر) في كتب مكتبتك.', 'Write a review (more than a line) for books on your shelf.', 'اكتب رأيك (أكثر من سطر) في كتب مكتبتك.'] },
    { g: 'quests', ic: 'chest', tip: ['خلّص مهام اليوم التلاتة وافتح الصندوق.', 'Finish all three daily quests and open the chest.', 'أنهِ مهام اليوم الثلاث وافتح الصندوق.'] },
    { g: 'level', ic: 'sparkle', tip: ['كل XP بتكسبه بيقرّبك للمستوى الجاي.', 'Every XP you earn brings the next level closer.', 'كل XP تكسبه يقرّبك من المستوى التالي.'] },
    { g: 'gold', ic: 'sparkle', tip: ['وسام من أيام الصفحة الدهبية.', 'A badge from the golden-page days.', 'وسام من أيام الصفحة الذهبية.'] },
    { g: 'boss', ic: 'bolt', tip: ['اقرا ولو صفحة في أسبوع الحلقة تغلب فيه الزعيم.', 'Read a page in a week the circle beats the boss.', 'اقرأ ولو صفحة في أسبوع تهزم فيه الحلقة الزعيم.'] },
    { g: 'bigchest', ic: 'chest', tip: ['خلّص مهام اليوم ٥ أيام في نفس الأسبوع.', 'Finish the daily quests on 5 days of the same week.', 'أنهِ مهام اليوم ٥ أيام في الأسبوع نفسه.'] },
    { g: 'gifts', ic: 'heart', tip: ['ارمي هدايا على صحابك من «الحلقة ← الملعب».', 'Throw gifts at friends from «Circle → Play».', 'ارمِ هدايا على أصدقائك من «الحلقة ← الملعب».'] },
    { g: 'pranks', ic: 'sparkle', tip: ['طماطماية ولا كورة تلج على صاحبك… بهزار 😄', 'A tomato or a snowball at a friend… all in fun 😄', 'طماطم أو كرة ثلج على صديقك… مزاحًا 😄'] },
    { g: 'reacts', ic: 'heart', tip: ['دوس مطوّل على سطر في الكتاب واختار إيموجي.', 'Long-press a line in the book and pick an emoji.', 'اضغط مطولًا على سطر في الكتاب واختر رمزًا.'] },
    { g: 'chars', ic: 'user', tip: ['الشخصيات بتتفتح بالصفحات اللي بتقراها جوه التطبيق.', 'Characters open with the pages you read in the app.', 'تُفتح الشخصيات بالصفحات التي تقرؤها داخل التطبيق.'] },
    { g: 'offread', ic: 'calendar', tip: ['اقرا في يوم إجازة الحلقة.', "Read on one of the circle's days off.", 'اقرأ في يوم إجازة الحلقة.'] },
    { g: 'heads', ic: 'list', tip: ['حط عناوين للفهرس بأداة «عنوان» في القارئ.', "Add headings with the reader's «Heading» tool.", 'أضف عناوين للفهرس بأداة «عنوان» في القارئ.'] },
    { g: 'fullindex', ic: 'list', tip: ['كتاب فيه عنوان كل ٣٠ صفحة لحد آخره.', 'A book with a heading every 30 pages to the end.', 'كتاب فيه عنوان كل ٣٠ صفحة حتى آخره.'] },
    { g: 'together', ic: 'users', tip: ['أيام الحلقة كلها قرت فيها.', 'Days the whole circle read.', 'أيام قرأت فيها الحلقة كلها.'] },
  ];
  const B = (g, tier, id, n, v, t, d) => ({ g, tier, id, n, v, t, d, ic: (G.BADGE_GROUPS.find((x) => x.g === g) || {}).ic || 'sparkle' });
  G.BADGES = [
    B('pages', 1, 'p100', 100, (s) => s.pages, ['مية صفحة', '100 pages', 'مئة صفحة'], ['اقرا ١٠٠ صفحة', 'Read 100 pages', 'اقرأ ١٠٠ صفحة']),
    B('pages', 2, 'p1000', 1000, (s) => s.pages, ['ألف صفحة', '1,000 pages'], ['اقرا ١٠٠٠ صفحة', 'Read 1,000 pages', 'اقرأ ١٠٠٠ صفحة']),
    B('pages', 3, 'p5000', 5000, (s) => s.pages, ['خمس تلاف صفحة', '5,000 pages', 'خمسة آلاف صفحة'], ['اقرا ٥٠٠٠ صفحة', 'Read 5,000 pages', 'اقرأ ٥٠٠٠ صفحة']),
    B('pages', 4, 'p10000', 10000, (s) => s.pages, ['عشر تلاف صفحة', '10,000 pages', 'عشرة آلاف صفحة'], ['اقرا ١٠٬٠٠٠ صفحة', 'Read 10,000 pages', 'اقرأ ١٠٬٠٠٠ صفحة']),
    B('streak', 1, 'streak7', 7, (s) => s.best, ['أسبوع نار', 'Week on fire', 'أسبوع مشتعل'], ['اقرا ٧ أيام ورا بعض', 'Read 7 days in a row', 'اقرأ ٧ أيام على التوالي']),
    B('streak', 2, 'streak30', 30, (s) => s.best, ['شهر من غير ما تقطع', 'Unbroken month', 'شهر بلا انقطاع'], ['اقرا ٣٠ يوم ورا بعض', 'Read 30 days in a row', 'اقرأ ٣٠ يومًا على التوالي']),
    B('streak', 3, 'streak100', 100, (s) => s.best, ['مية يوم', '100-day streak', 'مئة يوم'], ['اقرا ١٠٠ يوم ورا بعض', 'Read 100 days in a row', 'اقرأ ١٠٠ يوم على التوالي']),
    B('streak', 4, 'streak365', 365, (s) => s.best, ['سنة كاملة', 'A whole year'], ['اقرا ٣٦٥ يوم ورا بعض', 'Read 365 days in a row', 'اقرأ ٣٦٥ يومًا على التوالي']),
    B('days', 1, 'days30', 30, (s) => s.daysRead, ['قارئ مخلص', 'Faithful reader'], ['اقرا في ٣٠ يوم مختلف', 'Read on 30 different days', 'اقرأ في ٣٠ يومًا مختلفًا']),
    B('days', 2, 'days100', 100, (s) => s.daysRead, ['عادة يومية', 'Daily habit'], ['اقرا في ١٠٠ يوم مختلف', 'Read on 100 different days', 'اقرأ في ١٠٠ يوم مختلف']),
    B('days', 3, 'days365', 365, (s) => s.daysRead, ['رفيق الكتاب', 'Book companion'], ['اقرا في ٣٦٥ يوم مختلف', 'Read on 365 different days', 'اقرأ في ٣٦٥ يومًا مختلفًا']),
    B('marathon', 1, 'day50', 50, (s) => s.maxDay, ['ماراثون', 'Marathon'], ['اقرا ٥٠ صفحة في يوم واحد', 'Read 50 pages in one day', 'اقرأ ٥٠ صفحة في يوم واحد']),
    B('marathon', 2, 'day100', 100, (s) => s.maxDay, ['ماراثون جامد', 'Ultra marathon'], ['اقرا ١٠٠ صفحة في يوم واحد', 'Read 100 pages in one day', 'اقرأ ١٠٠ صفحة في يوم واحد']),
    B('marathon', 3, 'day200', 200, (s) => s.maxDay, ['مقدرتش أسيب الكتاب', "Couldn't put it down", 'لم أستطع ترك الكتاب'], ['اقرا ٢٠٠ صفحة في يوم واحد', 'Read 200 pages in one day', 'اقرأ ٢٠٠ صفحة في يوم واحد']),
    B('hours', 1, 'hours10', 10, (s) => Math.floor(s.secs / 3600), ['عشر ساعات', '10 hours'], ['اقرا ١٠ ساعات', 'Read for 10 hours', 'اقرأ ١٠ ساعات']),
    B('hours', 2, 'hours50', 50, (s) => Math.floor(s.secs / 3600), ['خمسين ساعة', '50 hours', 'خمسون ساعة'], ['اقرا ٥٠ ساعة', 'Read for 50 hours', 'اقرأ ٥٠ ساعة']),
    B('hours', 3, 'hours100', 100, (s) => Math.floor(s.secs / 3600), ['مية ساعة', '100 hours', 'مئة ساعة'], ['اقرا ١٠٠ ساعة', 'Read for 100 hours', 'اقرأ ١٠٠ ساعة']),
    B('wirds', 1, 'first_wird', 1, (s) => s.wirdsDone, ['أول ورد', 'First portion'], ['خلّص أول ورد مع الحلقة', 'Finish your first portion', 'أنهِ أول ورد مع الحلقة']),
    B('wirds', 2, 'wirds10', 10, (s) => s.wirdsDone, ['عشر أوراد', '10 portions', 'عشرة أوراد'], ['خلّص ١٠ أوراد', 'Finish 10 portions', 'أنهِ ١٠ أوراد']),
    B('wirds', 3, 'wirds50', 50, (s) => s.wirdsDone, ['خمسين ورد', '50 portions', 'خمسون وردًا'], ['خلّص ٥٠ ورد', 'Finish 50 portions', 'أنهِ ٥٠ وردًا']),
    B('wirds', 4, 'wirds100', 100, (s) => s.wirdsDone, ['مية ورد', '100 portions', 'مئة ورد'], ['خلّص ١٠٠ ورد', 'Finish 100 portions', 'أنهِ ١٠٠ ورد']),
    B('ontime', 1, 'on_time', 5, (s) => s.onTime, ['في الميعاد', 'Right on time', 'في الموعد'], ['خلّص ٥ أوراد قبل ميعادها', 'Finish 5 portions before they are due', 'أنهِ ٥ أوراد قبل موعدها']),
    B('ontime', 2, 'on_time25', 25, (s) => s.onTime, ['منضبط', 'Punctual'], ['خلّص ٢٥ ورد في ميعادهم', 'Finish 25 portions on time', 'أنهِ ٢٥ وردًا في موعدها']),
    B('ontime', 3, 'on_time100', 100, (s) => s.onTime, ['زي الساعة', 'Like clockwork', 'دقيق كالساعة'], ['خلّص ١٠٠ ورد في ميعادهم', 'Finish 100 portions on time', 'أنهِ ١٠٠ ورد في موعدها']),
    B('pioneer', 1, 'pioneer', 3, (s) => s.firsts, ['السبّاق', 'Trailblazer'], ['خليك أول واحد يخلّص الورد ٣ مرات', 'Be first to finish a portion 3 times', 'كن أول من ينهي الورد ٣ مرات']),
    B('pioneer', 2, 'pioneer10', 10, (s) => s.firsts, ['دايما الأول', 'Always first', 'دائمًا الأول'], ['خليك الأول ١٠ مرات', 'Be first 10 times', 'كن الأول ١٠ مرات']),
    B('pioneer', 3, 'pioneer30', 30, (s) => s.firsts, ['قائد الحلقة', 'Circle leader'], ['خليك الأول ٣٠ مرة', 'Be first 30 times', 'كن الأول ٣٠ مرة']),
    B('books', 1, 'finisher', 1, (s) => s.booksDone, ['خاتم الكتاب', 'Book finisher'], ['خلّص كتاب كامل مع الحلقة', 'Finish a whole book with the circle', 'أنهِ كتابًا كاملًا مع الحلقة']),
    B('books', 2, 'books3', 3, (s) => s.booksDone, ['تلات كتب', 'Three books', 'ثلاثة كتب'], ['خلّص ٣ كتب مع الحلقة', 'Finish 3 books with the circle', 'أنهِ ٣ كتب مع الحلقة']),
    B('books', 3, 'books10', 10, (s) => s.booksDone, ['عشر كتب', 'Ten books', 'عشرة كتب'], ['خلّص ١٠ كتب مع الحلقة', 'Finish 10 books with the circle', 'أنهِ ١٠ كتب مع الحلقة']),
    B('books', 4, 'books25', 25, (s) => s.booksDone, ['مكتبة متنقلة', 'Walking library'], ['خلّص ٢٥ كتاب مع الحلقة', 'Finish 25 books with the circle', 'أنهِ ٢٥ كتابًا مع الحلقة']),
    B('notes', 1, 'pen', 10, (s) => s.notes, ['صاحب قلم', 'Margin writer'], ['اكتب ١٠ ملاحظات أو تظليلات', 'Leave 10 notes or highlights']),
    B('notes', 2, 'pen50', 50, (s) => s.notes, ['قلم رصاص', 'Pencil in hand'], ['اكتب ٥٠ ملاحظة أو تظليل', 'Leave 50 notes or highlights', 'اكتب ٥٠ ملاحظة أو تظليلًا']),
    B('notes', 3, 'pen200', 200, (s) => s.notes, ['شارح المتون', 'The annotator'], ['اكتب ٢٠٠ ملاحظة أو تظليل', 'Leave 200 notes or highlights']),
    B('quotes', 1, 'quotes', 5, (s) => s.quotes, ['صياد الاقتباسات', 'Quote hunter'], ['احفظ ٥ اقتباسات', 'Save 5 quotes']),
    B('quotes', 2, 'quotes25', 25, (s) => s.quotes, ['دفتر الاقتباسات', 'Commonplace book'], ['احفظ ٢٥ اقتباس', 'Save 25 quotes', 'احفظ ٢٥ اقتباسًا']),
    B('quotes', 3, 'quotes100', 100, (s) => s.quotes, ['خزانة الحكم', 'Treasury of wisdom'], ['احفظ ١٠٠ اقتباس', 'Save 100 quotes']),
    B('questions', 1, 'curious', 5, (s) => s.questions, ['الفضولي', 'Curious mind'], ['اسأل ٥ أسئلة على الكتاب', 'Ask 5 questions in the margins', 'اطرح ٥ أسئلة عن الكتاب']),
    B('questions', 2, 'curious25', 25, (s) => s.questions, ['الباحث', 'The researcher'], ['اسأل ٢٥ سؤال', 'Ask 25 questions', 'اطرح ٢٥ سؤالًا']),
    B('takes', 1, 'take', 3, (s) => s.takes, ['الخلاصة', 'The distiller'], ['اكتب خلاصتك لـ٣ أوراد', 'Write your takeaway for 3 portions']),
    B('takes', 2, 'take15', 15, (s) => s.takes, ['المُلخِّص', 'The summariser'], ['اكتب ١٥ خلاصة', 'Write 15 takeaways']),
    B('takes', 3, 'take50', 50, (s) => s.takes, ['عصارة الكتب', 'Essence of books'], ['اكتب ٥٠ خلاصة', 'Write 50 takeaways']),
    B('talk', 1, 'talk', 25, (s) => s.replies + s.msgs, ['المحاور', 'Conversationalist'], ['شارك ٢٥ مرة في النقاش', 'Post 25 replies or messages']),
    B('talk', 2, 'talk100', 100, (s) => s.replies + s.msgs, ['روح النقاش', 'Life of the discussion'], ['شارك ١٠٠ مرة في النقاش', 'Post 100 replies or messages']),
    B('talk', 3, 'talk500', 500, (s) => s.replies + s.msgs, ['صالون أدبي', 'Literary salon'], ['شارك ٥٠٠ مرة في النقاش', 'Post 500 replies or messages']),
    B('loved', 1, 'loved', 25, (s) => s.likesRecv, ['محبوب الحلقة', 'Circle favourite'], ['اجمع ٢٥ إعجاب على ملاحظاتك', 'Collect 25 likes on your notes', 'اجمع ٢٥ إعجابًا على ملاحظاتك']),
    B('loved', 2, 'loved100', 100, (s) => s.likesRecv, ['قلمه مسموع', 'A voice people follow', 'قلم مسموع'], ['اجمع ١٠٠ إعجاب', 'Collect 100 likes']),
    B('loved', 3, 'loved500', 500, (s) => s.likesRecv, ['نجم الحلقة', 'Circle star'], ['اجمع ٥٠٠ إعجاب', 'Collect 500 likes']),
    B('generous', 1, 'generous10', 10, (s) => s.likesGiven, ['كريم', 'Generous'], ['ادّي قلب لـ١٠ ملاحظات من صحابك', "Like 10 of your friends' notes", 'سجّل إعجابك بـ١٠ ملاحظات لأصدقائك']),
    B('generous', 2, 'generous50', 50, (s) => s.likesGiven, ['قلبه كبير', 'Big-hearted', 'صاحب القلب الكبير'], ['ادّي قلب لـ٥٠ ملاحظة', 'Like 50 notes', 'سجّل إعجابك بـ٥٠ ملاحظة']),
    B('generous', 3, 'generous200', 200, (s) => s.likesGiven, ['داعم الحلقة', 'Circle supporter'], ['ادّي قلب لـ٢٠٠ ملاحظة', 'Like 200 notes', 'سجّل إعجابك بـ٢٠٠ ملاحظة']),
    B('cheer', 1, 'cheer', 10, (s) => s.cheers, ['المشجّع', 'Cheerleader'], ['شجّع صحابك ١٠ مرات', 'Cheer or nudge friends 10 times', 'شجّع أصدقاءك ١٠ مرات']),
    B('cheer', 2, 'cheer50', 50, (s) => s.cheers, ['المحفّز', 'The motivator'], ['شجّع صحابك ٥٠ مرة', 'Cheer or nudge friends 50 times', 'شجّع أصدقاءك ٥٠ مرة']),
    B('voter', 1, 'voter5', 5, (s) => s.votes, ['صوتك مسموع', 'Your vote counts'], ['صوّت على ٥ كتب مقترحة', 'Vote on 5 suggested books']),
    B('voter', 2, 'voter20', 20, (s) => s.votes, ['ضمير الحلقة', 'Voice of the circle'], ['صوّت على ٢٠ كتاب مقترح', 'Vote on 20 suggested books', 'صوّت على ٢٠ كتابًا مقترحًا']),
    B('shelf', 1, 'shelf10', 10, (s) => s.shelfRead, ['مكتبة عامرة', 'Full shelf'], ['ضيف ١٠ كتب قريتها لمكتبتك', 'Add 10 books you have read', 'أضف ١٠ كتب قرأتها إلى مكتبتك']),
    B('shelf', 2, 'shelf50', 50, (s) => s.shelfRead, ['أمين المكتبة', 'The librarian'], ['ضيف ٥٠ كتاب قريته', 'Add 50 books you have read', 'أضف ٥٠ كتابًا قرأته']),
    B('shelf', 3, 'shelf100', 100, (s) => s.shelfRead, ['دار الكتب', 'House of books'], ['ضيف ١٠٠ كتاب قريته', 'Add 100 books you have read', 'أضف ١٠٠ كتاب قرأته']),
    B('critic', 1, 'critic', 5, (s) => s.reviews, ['الناقد', 'The critic'], ['اكتب رأيك في ٥ كتب', 'Review 5 books']),
    B('critic', 2, 'critic20', 20, (s) => s.reviews, ['الناقد الأدبي', 'Literary critic'], ['اكتب رأيك في ٢٠ كتاب', 'Review 20 books', 'اكتب رأيك في ٢٠ كتابًا']),
    B('quests', 1, 'quests', 7, (s) => s.questDays, ['صائد الكنوز', 'Treasure hunter'], ['افتح صندوق مهام اليوم ٧ مرات', 'Complete the daily quests 7 times']),
    B('quests', 2, 'quests30', 30, (s) => s.questDays, ['جامع الكنوز', 'Treasure collector'], ['افتح الصندوق ٣٠ مرة', 'Open the chest 30 times']),
    B('quests', 3, 'quests100', 100, (s) => s.questDays, ['ملك الكنوز', 'Treasure king'], ['افتح الصندوق ١٠٠ مرة', 'Open the chest 100 times']),
    B('level', 1, 'lv5', 5, (s) => s.lv, ['المستوى ٥', 'Level 5'], ['اوصل للمستوى ٥', 'Reach level 5', 'ابلغ المستوى ٥']),
    B('level', 2, 'lv10', 10, (s) => s.lv, ['المستوى ١٠', 'Level 10'], ['اوصل للمستوى ١٠', 'Reach level 10', 'ابلغ المستوى ١٠']),
    B('level', 3, 'lv20', 20, (s) => s.lv, ['المستوى ٢٠', 'Level 20'], ['اوصل للمستوى ٢٠', 'Reach level 20', 'ابلغ المستوى ٢٠']),
    B('boss', 1, 'boss1', 1, (s) => s.bossWins, ['أول زعيم', 'First boss down', 'أول زعيم'], ['اهزموا زعيم أسبوع وانت معاهم', 'Beat a weekly boss with the circle', 'اهزموا زعيم أسبوع وأنت معهم']),
    B('boss', 2, 'boss4', 4, (s) => s.bossWins, ['قاهر الزعماء', 'Boss slayer'], ['٤ زعماء', 'Beat 4 bosses', 'اهزم ٤ زعماء']),
    B('boss', 3, 'boss12', 12, (s) => s.bossWins, ['أسطورة الملعب', 'Playground legend'], ['١٢ زعيم', 'Beat 12 bosses', 'اهزم ١٢ زعيمًا']),
    B('boss', 4, 'boss52', 52, (s) => s.bossWins, ['سنة من الانتصارات', 'A year of victories', 'عام من الانتصارات'], ['٥٢ زعيم', 'Beat 52 bosses', 'اهزم ٥٢ زعيمًا']),
    B('bigchest', 1, 'bigchest1', 1, (s) => s.bigChests, ['الصندوق الكبير', 'The big chest'], ['افتح الصندوق الكبير', 'Open the big chest', 'افتح الصندوق الكبير']),
    B('bigchest', 2, 'bigchest4', 4, (s) => s.bigChests, ['شهر كنوز', 'A month of treasure', 'شهر من الكنوز'], ['افتحه ٤ مرات', 'Open it 4 times', 'افتحه ٤ مرات']),
    B('bigchest', 3, 'bigchest12', 12, (s) => s.bigChests, ['خزنة الكنوز', 'Treasure vault'], ['افتحه ١٢ مرة', 'Open it 12 times', 'افتحه ١٢ مرة']),
    B('gifts', 1, 'gifts10', 10, (s) => s.gifts, ['صاحب واجب', 'Good friend'], ['ارمي ١٠ حاجات حلوة على صحابك', 'Throw 10 nice things at friends', 'ارمِ ١٠ أشياء لطيفة على أصدقائك']),
    B('gifts', 2, 'gifts50', 50, (s) => s.gifts, ['قلب الحلقة', 'Heart of the circle'], ['ارمي ٥٠ حاجة حلوة', 'Throw 50 nice things', 'ارمِ ٥٠ شيئًا لطيفًا']),
    B('gifts', 3, 'gifts200', 200, (s) => s.gifts, ['بابا نويل الحلقة', "The circle's Santa", 'سانتا الحلقة'], ['ارمي ٢٠٠ حاجة حلوة', 'Throw 200 nice things', 'ارمِ ٢٠٠ شيء لطيف']),
    B('pranks', 1, 'pranks10', 10, (s) => s.pranks, ['المقلباتي', 'Prankster', 'صاحب المقالب'], ['ارمي ١٠ مقالب على صحابك', 'Throw 10 pranks at friends', 'ارمِ ١٠ مقالب على أصدقائك']),
    B('pranks', 2, 'pranks50', 50, (s) => s.pranks, ['ملك الطماطم', 'Tomato king'], ['ارمي ٥٠ مقلب', 'Throw 50 pranks', 'ارمِ ٥٠ مقلبًا']),
    B('pranks', 3, 'pranks200', 200, (s) => s.pranks, ['أسطورة الهزار', 'Legend of fun', 'أسطورة المزاح'], ['ارمي ٢٠٠ مقلب', 'Throw 200 pranks', 'ارمِ ٢٠٠ مقلب']),
    B('reacts', 1, 'reacts10', 10, (s) => s.reacts, ['متفاعل', 'Reactor'], ['اتفاعل بإيموجي على ١٠ سطور', 'React with an emoji on 10 lines', 'تفاعل برمز على ١٠ أسطر']),
    B('reacts', 2, 'reacts50', 50, (s) => s.reacts, ['حاسس بالكتاب', 'Feels every page', 'يشعر بالكتاب'], ['اتفاعل على ٥٠ سطر', 'React on 50 lines', 'تفاعل على ٥٠ سطرًا']),
    B('reacts', 3, 'reacts200', 200, (s) => s.reacts, ['قلب القارئ', "A reader's heart", 'قلب القارئ'], ['اتفاعل على ٢٠٠ سطر', 'React on 200 lines', 'تفاعل على ٢٠٠ سطر']),
    /* 2026-12-06: 62 characters, 16 open from the start. The ids stay (badges earned stay earned); each level now
       opens at the same pages read in the app as before or sooner (old 15/20/26/32 = 45/100/650/2500 pages; now
       20/28/45/58 characters = 30/100/650/2500 pages), as they are counted live and none may be taken back. */
    B('chars', 1, 'chars15', 20, (s) => s.chars, ['جامع الشخصيات', 'Collector'], ['افتح ٢٠ شخصية', 'Have 20 characters', 'افتح ٢٠ شخصية']),
    B('chars', 2, 'chars20', 28, (s) => s.chars, ['حديقة حيوانات', 'Little zoo'], ['افتح ٢٨ شخصية', 'Have 28 characters', 'افتح ٢٨ شخصية']),
    B('chars', 3, 'chars26', 45, (s) => s.chars, ['حارس الغابة', 'Forest keeper'], ['افتح ٤٥ شخصية', 'Have 45 characters', 'افتح ٤٥ شخصية']),
    B('chars', 4, 'chars32', 58, (s) => s.chars, ['ملك الشخصيات', 'Character king', 'ملك الشخصيات'], ['افتح ٥٨ شخصية', 'Have 58 characters', 'افتح ٥٨ شخصية']),
    B('offread', 1, 'offread1', 1, (s) => s.offReads, ['مبيعرفش إجازة', 'No days off', 'لا يعرف الإجازة'], ['اقرا في يوم إجازة', 'Read on a day off', 'اقرأ في يوم إجازة']),
    B('offread', 2, 'offread5', 5, (s) => s.offReads, ['الكتاب صاحبه', 'Book never off', 'الكتاب رفيقه'], ['اقرا في ٥ أيام إجازة', 'Read on 5 days off', 'اقرأ في ٥ أيام إجازة']),
    B('offread', 3, 'offread20', 20, (s) => s.offReads, ['الإجازة قراية', 'Days off are for reading', 'الإجازة للقراءة'], ['اقرا في ٢٠ يوم إجازة', 'Read on 20 days off', 'اقرأ في ٢٠ يوم إجازة']),
    B('together', 1, 'together1', 1, (s) => s.circleFull, ['الحلقة كاملة', 'The whole circle'], ['يوم كل اللي في الحلقة قروا فيه', 'A day when everyone in the circle read', 'يوم قرأ فيه كل أعضاء الحلقة']),
    B('heads', 1, 'heads5', 5, (s) => s.heads, ['المفهرس', 'The indexer', 'المفهرس'], ['حط ٥ عناوين في الفهرس', 'Add 5 headings to the contents', 'أضف ٥ عناوين إلى الفهرس']),
    B('heads', 2, 'heads20', 20, (s) => s.heads, ['أمين الفهرس', 'Keeper of the contents', 'أمين الفهرس'], ['حط ٢٠ عنوان', 'Add 20 headings', 'أضف ٢٠ عنوانًا']),
    B('heads', 3, 'heads50', 50, (s) => s.heads, ['صانع الفهارس', 'Contents maker', 'صانع الفهارس'], ['حط ٥٠ عنوان', 'Add 50 headings', 'أضف ٥٠ عنوانًا']),
    B('fullindex', 1, 'fullindex', 1, (s) => s.fullIndex, ['فهرس كامل', 'Fully indexed', 'فهرس كامل'], ['شارك في فهرسة كتاب لحد آخره', 'Help index a book to the end', 'شارك في فهرسة كتاب حتى آخره']),
    B('together', 2, 'together7', 7, (s) => s.circleFull, ['أسبوع الحلقة كاملة', 'Whole-circle week', 'أسبوع الحلقة الكاملة'], ['٧ أيام الحلقة كلها قرت فيها', '7 days when the whole circle read', '٧ أيام قرأت فيها الحلقة كلها']),
    B('together', 3, 'together30', 30, (s) => s.circleFull, ['شهر الحلقة كاملة', 'Whole-circle month', 'شهر الحلقة الكاملة'], ['٣٠ يوم الحلقة كلها قرت فيها', '30 days when the whole circle read', '٣٠ يومًا قرأت فيها الحلقة كلها']),
  ];
  /* Badges that can't be earned any more: shown only to members who earned them (only the levels they have). */
  G.OLD_BADGES = [
    B('gold', 1, 'gold1', 1, (s) => s.golds, ['أول دهب', 'First gold', 'أول ذهب'], ['لاقي صفحة دهبية', 'Find a golden page', 'اعثر على صفحة ذهبية']),
    B('gold', 2, 'gold5', 5, (s) => s.golds, ['صياد الدهب', 'Gold hunter', 'صائد الذهب'], ['لاقي ٥ صفحات دهبية', 'Find 5 golden pages', 'اعثر على ٥ صفحات ذهبية']),
    B('gold', 3, 'gold20', 20, (s) => s.golds, ['منجم دهب', 'Gold mine', 'منجم ذهب'], ['لاقي ٢٠ صفحة دهبية', 'Find 20 golden pages', 'اعثر على ٢٠ صفحة ذهبية']),
  ];
  /* A book indexed to the end: headings (with the file's own outline) leave no 30 pages in a row without one. */
  G.indexedToEnd = (book, hs) => {
    if (!book.pages) return false;
    const sp = G.span(book); // the book's own pages (round 37): its cover and the indexes at the end need no heading
    // contents made for the circle outside the file (`x: 1` on a toc entry) are nobody's work: they don't count
    const ps = [...new Set([...(hs || []).map((h) => h.page), ...((book.toc || []).filter((x) => !x.x).map((x) => x.p))])].filter((p) => p >= sp.from && p <= sp.to).sort((a, b) => a - b);
    if (!ps.length) return false;
    let prev = sp.from;
    for (const p of ps) {
      if (p - prev > 30) return false;
      prev = p;
    }
    return sp.to - prev <= 30;
  };
  /* One entry per group: its levels (with progress), the highest level earned and the next one to aim for. */
  G.badgeGroups = (s) =>
    G.BADGE_GROUPS.map((grp) => {
      const tiers = (s.badges || []).filter((x) => x.b.g === grp.g).sort((a, b) => a.b.tier - b.b.tier);
      const got = tiers.filter((x) => x.got);
      return Object.assign({}, grp, { tiers, top: got.length ? got[got.length - 1] : null, next: tiers.find((x) => !x.got) || null });
    }).filter((x) => x.tiers.length);

  function blank(uid) {
    return {
      uid, xp: 0, xpHere: 0, week: 0, prevWeek: 0, todayXp: 0, pages: 0, pagesWeek: 0, pagesPrevWeek: 0, pagesToday: 0, secs: 0, secsWeek: 0, freezes: 0, frozen: [], lost: null,
      wirdsDone: 0, onTime: 0, firsts: 0, notes: 0, quotes: 0, questions: 0, takes: 0,
      replies: 0, msgs: 0, likesRecv: 0, likesGiven: 0, shelfRead: 0, reviews: 0,
      booksDone: 0, cheers: 0, votes: 0, questDays: 0, daysRead: 0, maxDay: 0,
      golds: 0, bossWins: 0, bossWeeks: [], bigChests: 0, gifts: 0, pranks: 0, reacts: 0, chars: 0, offReads: 0, heads: 0, fullIndex: 0,
      weekStreak: 0, bestWeekStreak: 0, weekDays: 0, weekNeed: 3, weekLeft: 3, weekAtRisk: false, circleFull: 0,
      days: {}, byDay: {}, active: new Set(), events: [], questWeek: 0, freezeGifts: new Set(), fzXp: new Set(), fzBig: new Set(), fzBigXp: new Set(), fzRunXp: new Set(),
    };
  }
  const bump = (s, day, key, n = 1) => {
    if (!day) return;
    const d = (s.byDay[day] = s.byDay[day] || { pages: 0, notes: 0, talk: 0, likes: 0, shelf: 0, cheers: 0, wirds: 0 });
    d[key] += n;
  };
  const ev = (s, day, xp, kind, c, sub) => {
    if (!day || !xp) return;
    const e = c ? { day, xp, kind, c: 1 } : { day, xp, kind };
    if (sub) e.sub = sub; // a note: 'hl' | 'note' | 'quote' | 'q' | 'ink' | 'pic' (the XP sheet counts each)
    s.events.push(e);
  };

  /* Daily quests: reading is always one of them; two more are picked per person per day. */
  const POOL = ['note', 'talk', 'like', 'shelf', 'cheer'];
  G.questsFor = (uid, day, s) => {
    const r = U.rng(U.hash(uid + '|' + day));
    // The reading quest is my daily goal (as it was that day); without one, a size picked for the day.
    const random = [5, 10, 15, 20][Math.floor(r() * 4)];
    const goalN = G.goalPagesOn ? G.goalPagesOn(uid, day) : 0;
    const readN = goalN || random;
    const pool = POOL.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    const d = (s && s.byDay[day]) || { pages: 0, notes: 0, talk: 0, likes: 0, shelf: 0, cheers: 0 };
    const pages = (s && s.days[day]) || 0;
    const q = [{ id: 'read', ic: 'scroll', need: readN, have: pages }];
    for (const id of pool.slice(0, 2)) {
      if (id === 'note') q.push({ id, ic: 'hl', need: 1, have: d.notes });
      if (id === 'talk') q.push({ id, ic: 'chat', need: 2, have: d.talk });
      if (id === 'like') q.push({ id, ic: 'heart', need: 3, have: d.likes });
      if (id === 'shelf') q.push({ id, ic: 'shelf', need: 1, have: d.shelf });
      if (id === 'cheer') q.push({ id, ic: 'clap', need: 1, have: d.cheers });
    }
    for (const x of q) x.done = x.have >= x.need;
    return q;
  };
  G.questText = (q) => {
    switch (q.id) {
      case 'read': return L(`اقرا ${L.count(q.need, 'page')}`, `Read ${q.need} pages`, `اقرأ ${L.count(q.need, 'page')}`);
      case 'note': return L('ظلّل أو اكتب ملاحظة في كتاب', 'Highlight or note something in a book');
      case 'talk': return L('شارك مرتين في النقاش أو الردود', 'Reply or post twice in a discussion');
      case 'like': return L('ادّي قلب لـ٣ ملاحظات من صحابك', "Like 3 of your friends' notes", 'سجّل إعجابك بـ٣ ملاحظات لأصدقائك');
      case 'shelf': return L('ضيف كتاب لمكتبتك أو قيّم كتاب', 'Add or rate a book on your shelf', 'أضف كتابًا إلى مكتبتك أو قيّم كتابًا');
      case 'cheer': return L('شجّع أو فكّر واحد من صحابك', 'Cheer on or nudge a friend', 'شجّع أحد أصدقائك أو ذكّره');
    }
    return '';
  };

  /* Wird helpers */
  G.wirds = (book) => book && book.myPlan && A.D.isPrivate(book.id)
    ? A.MyPlan.wirds(book) : book && Array.isArray(book.wirds) ? book.wirds : [];
  /* The book's own pages (round 37, «صفحات الكتاب»): `books/<id>.range = {from, to}` leaves the cover, the
     introduction and the printed contents/indexes at the end out of the plan and out of every ٪. {from, to, n, set};
     no (or a broken) range: the whole file, as before. Pages read outside it still count as pages read (XP, streak,
     stats, «ورقات»); only how far into the book someone is uses it. Older apps ignore the field. */
  G.span = (book) => {
    const N = Math.max(1, +(book && book.pages) || 0);
    const r = book && book.range;
    const f = r ? Math.round(+r.from) : 0, t = r ? Math.round(+r.to) : 0;
    if (f >= 1 && t >= f && (!(+book.pages > 0) || t <= book.pages)) return { from: f, to: t, n: t - f + 1, set: true };
    return { from: 1, to: N, n: N, set: false };
  };
  /* Pages read outside the app (round 44): `prog.outP` (ranges, merged like `seen` by prog_merge) holds pages a
     member said they read on paper or elsewhere when «وقفت هنا» / «كمّل من هنا» jumped past them (or from Today's
     green row). Never in `seen` (= read in the app: page XP, days, «ورقات», the gold squares). How much of a
     portion is read: G.seenOut = seen ∪ outP. Older apps ignore the key. */
  G.seenOut = (p) => (p ? U.rangesAdd((p.seen || []).concat(p.outP || []), []) : []);
  /* Everything a member has behind them in a book: read in the app, read outside, and the pages of portions marked
     done (doneP, and the done portions as the plan has them now, for marks from before doneP). */
  // the pages read without the front pages (G.frontRead is worked out from these)
  G.readBase = (book, p) => {
    if (!p) return [];
    const r = (p.seen || []).concat(p.outP || [], p.doneP || []);
    if (book && p.done) for (const w of G.wirds(book)) if (p.done[w.id]) r.push([w.from, w.to]);
    return U.rangesAdd(r, []);
  };
  G.readRanges = (book, p) => {
    const r = G.readBase(book, p);
    const fr = book ? G.frontRead(book, p) : null;
    return fr ? U.rangesAdd(r.concat([fr]), []) : r;
  };
  /* The three read measures, named. Each caller picks one on purpose; never swap one for another (XP, days and
     «ورقات» count the app only):
     - 'app'  read in this app (`prog.seen`): G.readHere, the focus summary, the quests' page counts;
     - 'said' read here or said read outside the app (G.seenOut): a portion's pages left (Today's line, its sheet, the
       widget, «مقرتش فيه؟»), G.behind and the catch-up, a portion quest, paper pages (XP);
     - 'all'  all of it, with the pages of portions marked done and the front pages (G.readRanges): the ٪, the faces,
       the calendar and the chapters, the forecast, «started» for the quests, the reader's «شيل من المقروء» question.
     G.readOf gives the pages read (ranges), G.readIn how many of pages a..b (book: for 'all'). */
  G.readOf = (book, p, how) => (how === 'app' ? (p && p.seen) || [] : how === 'said' ? G.seenOut(p) : G.readRanges(book, p));
  G.readIn = (book, p, a, b, how) => U.rangesCountIn(G.readOf(book, p, how), a, b);
  /* The book's front pages (title, contents, a foreword before the text) count as read once I read on right after
     them (owner, 2026-12-08: nobody sets «صفحات الكتاب», the app follows the reading). Reading in the app (`seen`, never
     a mark or pages said read outside) whose first run of 2+ pages starts inside the first portion, a few pages
     in (at most 12, or a tenth of the book), makes the pages of that portion before it read. Never when the
     planner set the book's own pages (G.span set), never after I took pages of the first portion off what I read
     (`prog.frontOff`), never a gap further in. → [from, to] or null. */
  G.frontRead = (book, p) => {
    if (!p || p.frontOff) return null;
    const ws = G.wirds(book);
    const s = G.span(book);
    if (!ws.length || s.set) return null;
    // a member who joined late counts them too when they read the first portion anyway (owner, 2026-12-08: the reading
    // inside it below is the proof; one who started with the circle later has none there)
    const lo = Math.max(s.from, ws[0].from);
    const hi = ws[0].to;
    const cap = Math.min(12, Math.max(4, Math.round(s.n / 10)));
    const x = U.rangesAdd(p.seen || [], []).find((y) => y[1] >= lo && y[1] > y[0]);
    if (!x || x[0] <= lo || x[0] > hi || x[0] - lo > cap) return null;
    return [lo, x[0] - 1];
  };
  /* How much of the book a member read, 0..1, against G.span (a book marked finished is 1): pages read in the app,
     outside it, and portions marked done (round 44: the same everywhere, «الكتاب كله» too). */
  G.readPct = (book, p) => {
    if (!book || !p) return 0;
    if (p.finished) return 1;
    const s = G.span(book);
    return Math.min(1, G.readIn(book, p, s.from, s.to, 'all') / s.n);
  };
  /* The furthest page a member read (G.readRanges, inside the book's own pages): where a face sits on a path of pages
     (the chapters), never a page only opened (`prog.last`). 0 when nothing is read (owner, 2026-12-08;
     council-faces: by page, so one who started with the circle at chapter 10 is on chapter 10). */
  G.readTo = (book, p) => {
    if (!p) return 0;
    const s = G.span(book);
    if (p.finished) return s.to;
    const r = G.readRanges(book, p).filter((x) => x[0] <= s.to && x[1] >= s.from);
    // a look further on (the index at the back, a few pages) doesn't move me there: the last stretch of 4+ pages read
    const long = r.filter((x) => x[1] - x[0] >= 3);
    const runs = r.filter((x) => x[1] > x[0]);
    const top = long.length ? long : runs.length ? runs : r;
    return top.length ? Math.min(s.to, top[top.length - 1][1]) : 0;
  };
  /* A mark written by itself (V.autoDone): 'live' (read whole with the app open: full points), 'b' (found read whole
     when the app started: +20 only), '' (a mark by hand). `doneA[wid]` holds that mark's own time ('b' + time), so a
     mark made since (by hand, another device, a re-split) is never taken for one. */
  G.autoOf = (p, wid) => {
    const a = p && p.doneA && p.doneA[wid];
    const d = p && p.done && p.done[wid];
    if (!a || !d) return '';
    return a === d ? 'live' : a === 'b' + d ? 'b' : '';
  };
  G.groupCurrent = (book) => {
    const ws = G.wirds(book);
    if (!ws.length) return null;
    const t = U.today();
    for (const w of ws) if (t <= w.due) return w;
    return ws[ws.length - 1];
  };
  /* Late joiners (round 34). The day a member joined the circle, as far as this book goes: circle_members.joined_at
     (the profile's first join as a stand-in until it is fetched: never later than this circle's); '' when it
     doesn't matter: unknown, a book with no `addedAt`, or they were already in the circle when the book came (with
     it the whole plan). */
  G.joinDay = (book, uid = S.me) => {
    if (book && A.D.isPrivate(book.id)) return ''; // personal portions never predate my joining a circle
    let at = (A.P && A.P.joinedAt && A.P.joinedAt(uid)) || '';
    if (!at) at = (S.members.get(uid) || {}).joinedAt || '';
    const t = Date.parse(at);
    // no date on the book: we can't tell who came first, so nothing changes (red stays as it always was)
    const circ = !at || !(t > 0) || !book || !book.addedAt || !(Date.parse(book.addedAt) < t) ? '' : U.isoKey(at);
    // «اقرا معاهم» (prog.in = the time I joined the book): portions due before that day were never mine either
    const p = book && A.D.prog(book.id, uid);
    const bin = p && typeof p.in === 'string' && Date.parse(p.in) > 0 ? U.isoKey(p.in) : '';
    return bin > circ ? bin : circ;
  };
  /* Where a member's portions start counting: undone portions before `pre` were due before they joined («قبل ما
     تنضم»); those from `pre` to `i` were skipped by their choice («فوّتها»); only from `i` on can one be missed
     (red). The choice is `prog.from = {k, w, n, at}` (their own progress doc, so every phone paints the same):
     'join' = start with the circle at portion w; 'catch' = go on with the circle from w after falling behind;
     'slow' = read from the first one at their own pace (the earlier ones stay «قبل ما تنضم» until read).
     Since 2026-12-10 the app writes only 'slow'; a 'join' / 'catch' saved before stays honoured as it was. */
  const startMemo = new Map();
  G.startOf = (book, uid = S.me) => {
    const ws = G.wirds(book);
    const p = A.D.prog(book.id, uid);
    const jd = G.joinDay(book, uid);
    const key = book.id + '|' + uid;
    const rd = G.reads(book, uid);
    const td = U.today();
    const m = startMemo.get(key);
    if (m && m.ws === ws && m.p === p && m.jd === jd && m.rd === rd && m.td === td) return m.r;
    if (!rd) {
      // a book this member doesn't read: none of its portions are theirs (grey «قبل ما تنضم», never late)
      const r = { pre: ws.length, i: ws.length, k: 'out', at: '' };
      startMemo.set(key, { ws, p, jd, rd, td, r });
      return r;
    }
    let pre = 0;
    // the portion due on the day I joined is mine to read if I like, never late (owner, 2026-12-08, council-latejoin):
    // that day it is Today's portion as for everyone; undone, it greys «قبل ما تنضم» the next day, and my first day
    // to keep is the next portion's
    if (jd) while (pre < ws.length && (ws[pre].due < jd || (ws[pre].due === jd && jd < td))) pre++;
    const f = (p && p.from) || null;
    let i = pre, k = '';
    if (f && (f.k === 'join' || f.k === 'catch')) {
      let j = ws.findIndex((w) => w.id === f.w);
      if (j < 0) j = ws.findIndex((w) => w.n >= (+f.n || 0)); // the portion went in a re-plan: its number
      if (j < 0) j = ws.length;
      // only portions due before the choice were passed over: when the plan moved on later («بداية جديدة», round
      // 36) the ones now due after that day count again, so nobody ends up ahead of the circle with skipped portions
      const at = f.at ? U.isoKey(f.at) : '';
      if (at) {
        const due = ws.findIndex((w) => w.due >= at);
        if (due >= 0 && due < j) j = due;
      }
      k = f.k;
      i = Math.max(pre, j);
      if (k === 'join') pre = i;
    } else if (f && f.k === 'slow') {
      // «على مهلي» (owner, 2026-12-08): from the first portion at my pace, with no days to keep, so nothing of mine is
      // ever late (no red, no «متأخر», no nudge, not counted in «الحلقة متأخرة»); the catch-up line is the only pace
      k = 'slow';
      i = ws.length;
    }
    const r = { pre, i, k, at: (f && f.at) || '' };
    startMemo.set(key, { ws, p, jd, rd, td, r });
    return r;
  };
  // the index of the first portion that is mine: a start with the circle ('join', 'catch'), from there; else the first
  const startIdx = (book, uid) => {
    const s = G.startOf(book, uid);
    return s.k === 'join' || s.k === 'catch' ? s.i : 0;
  };
  const idxOf = (ws, w) => (ws.indexOf(w) >= 0 ? ws.indexOf(w) : ws.findIndex((x) => x.id === w.id));
  /* Where I am in a book: {p, y, x, by, at}. «وقفت هنا» (priv.place: its page, its line on the page `y`/`x`, when
     `at`), else the last page read (prog.last, else this phone's). by: 'hand' a place put on purpose («وقفت هنا» by
     hand, «كمّل من هنا»), 'auto' one saved by itself on leaving the reader, 'last' the last page read. p 0 when
     nothing yet.
     Opening or skimming a page never moves my place; only reading or my own hand does (owner, 2026-12-10, round 59:
     a late joiner reading in portion 3 got «كمّل» at the circle's portion 10 because `last` had been pushed there by a
     look): a place gives way only to reading further on (pages read more than 2 pages past it: here, outside, marked
     done, or waiting in the outbox; one put by hand only when the progress doc was written after it), and then to
     `last` no further than the page after that reading. `last` alone never moves it.
     `saved`: «وقفت هنا» as saved, even when I read further (the reader's line to land on, Today's green row), null
     when there is none. */
  const placeView = (pl) => ({ p: pl.p, y: pl.y, x: pl.x, by: pl.manual || pl.hand ? 'hand' : 'auto', at: pl.at });
  G.place = (book, saved = false) => {
    const id = book && (book.id || book);
    const pl = (id && S.priv && S.priv.place && S.priv.place[id]) || null;
    if (saved) return pl && pl.p ? placeView(pl) : null;
    const prog = id ? A.D.prog(id) : null;
    // reading waiting on this phone to be sent (offline) counts already, as it will once sent
    const last = (id && (A.D.outboxLast(id, (prog || {}).last || 0) || +U.store.get('last:' + id, 0))) || 0;
    if (!pl || !pl.p) return { p: last, y: null, x: null, by: 'last', at: '' };
    if (!(last > pl.p + 2)) return placeView(pl);
    // the furthest page read. A place put by hand counts only reading after it: pages waiting in the outbox saved
    // after it (read offline after «وقفت هنا»), and what the server holds only once `last` moved forward after it
    // (`prog.lastAt`: reading on, here or on another phone; not a mark, a day's seconds or «وقفت هنا» elsewhere, which
    // also rewrite the doc). A place moved back by hand stays over the pages read before it.
    const hand = !!(pl.manual || pl.hand);
    const at = String(pl.at || '');
    let to = A.D.outboxTo(id, hand ? at || ' ' : '');
    if (!hand || String((prog && prog.lastAt) || '') > at) {
      const b = book && typeof book === 'object' ? book : A.D.book(id);
      for (const r of G.readOf(b, prog, 'all')) if (r[1] > to) to = r[1];
    }
    return to > pl.p + 2 ? { p: Math.min(last, to + 1), y: null, x: null, by: 'last', at: '' } : placeView(pl);
  };
  // the page of where I am (G.place), as the reader opens it. 0 when nothing yet.
  G.myPlace = (book) => G.place(book).p;
  /* The page a button opens a book at: {p, cont}, `cont` = it goes on from where I am («كمّل من ص N»). One function,
     one mode per kind of button; each mode keeps its own rule:
     - 'book' (default; `w` my current portion or none): Today's button, the home widget, the book page, the private
       book's card and its shelf row (openBook below);
     - 'portion' (`w` the portion named; `inTo`, default true): a portion's own button (the sheet of an undone one,
       «خطة اللحاق», the reading quest). My place when I'm already past the portion's end (round 44: never back into
       pages I read elsewhere), else my place when it is inside it (`inTo` false: not its very last page), else its
       first page. The owner decided these open the portion named; but when my place is before it in a book I
       started, openBook's place (placeBefore; round 59: every way in opens where I am);
     - 'done' (`w` a portion marked done): its sheet's look back, which never moves my place: the last page read when
       it is inside the portion (not its last page), else its first page;
     - 'plain': where I am (G.myPlace, else 1), nothing else (a quest with no portion). */
  G.openFor = (book, o = {}) => {
    const w = o.w || null;
    const mode = o.mode || 'book';
    if (mode === 'book') return openBook(book, w);
    const id = book && (book.id || book);
    if (mode === 'portion') {
      // my place is before the portion named, in a book I started (a late joiner who reads from the first portion
      // while the circle is further on): where I am, with «كمّل من ص N», as Today's button (owner, 2026-12-10,
      // round 59: every way in opens where I am; a look at the portion is the reader's «كمّل من هنا»)
      const mine = placeBefore(book, w);
      if (mine) return mine;
      const here = G.myPlace(book);
      const inTo = o.inTo !== false;
      const p = here > w.to ? here : here >= w.from && (inTo ? here <= w.to : here < w.to) ? here : w.from;
      return { p, cont: p !== w.from };
    }
    if (mode === 'done') {
      const prog = A.D.prog(id);
      const last = (prog && prog.last) || 0;
      const p = last >= w.from && last < w.to ? last : w.from;
      return { p, cont: p !== w.from };
    }
    // 'plain': where I am (round 59: every way in opens my place, never a page only opened), else the first page
    const here = G.myPlace(book) || 1;
    return { p: here, cont: here > 1 };
  };
  // the page a button for portion w opens at (G.openFor 'portion'); tests read it
  G.resumeAt = (book, w, inTo = true) => G.openFor(book, { w, mode: 'portion', inTo }).p;
  // G.openFor 'book'; tests read it
  G.openAt = (book, w) => G.openFor(book, { w });
  /* Where Today's button, the home widget and the book page open a book, and whether they say «كمّل من ص N» (owner,
     2026-12-08: outside as inside, never back to a portion's start when I'm ahead or behind): where I am
     (G.myPlace); the page after it when a portion I marked done ends right there; a book I haven't started (nothing
     read, no page past the first): the portion's start (`w`, else the book's first page) with «يلا نقرأ». */
  const openBook = (book, w) => {
    const id = book && (book.id || book);
    const b = typeof book === 'object' ? book : A.D.book(id);
    const p = A.D.prog(id);
    const pl = G.place(id);
    const here = pl.p;
    const start = w ? w.from : G.span(b).from || 1;
    // no place past the first page and nothing read here or outside: the portion's start (after any portions marked
    // done, which is where `w` starts), «يلا نقرأ»
    if (!here || (here <= 1 && !G.seenOut(p).length)) return { p: start, cont: false };
    // a start with the circle, and only pages flipped through before it (`last`, or a place saved by itself), nothing
    // read there (here, outside, marked done — «خلّصته» means I read it, round 59 — or waiting in the outbox): not
    // started yet either
    const i0 = w ? startIdx(b, S.me) : 0;
    const w0 = i0 > 0 && pl.by !== 'hand' && G.wirds(b)[i0];
    if (w0) {
      const f0 = w0.from;
      const read = G.readOf(b, p, 'all').some(([x]) => x < f0) || [...A.D.outboxSeen(id)].some((x) => x < f0);
      if (here < f0 && !read) return { p: start, cont: false };
    }
    // a book I read alone the same way: only pages flipped through (`last`, or a place saved by itself), nothing read
    // (here, outside, or waiting in the outbox) and no place put by hand: not started (not on Today's strip, «ابدأ»)
    if (A.D.isPrivate(id) && pl.by !== 'hand' && !G.readOf(b, p, 'all').length && !A.D.outboxSeen(id).size) return { p: start, cont: false };
    const done = (p && p.done) || {};
    // …unless I put my place on that page by hand after the mark (moved back to read it again)
    const hand = (x) => pl.by === 'hand' && String(pl.at || '') > String(done[x.id]);
    const ends = G.wirds(b).some((x) => done[x.id] && ((p.doneR && p.doneR[x.id]) || [x.from, x.to])[1] === here && !hand(x));
    const n = G.span(b).to; // the book's own last page («صفحات الكتاب»), never into the index after it
    return { p: ends && here < n ? here + 1 : here, cont: true };
  };
  /* The portion Today's card (and the widget) names (owner, 2026-12-10, round 59): my current portion, except for a
     start with the circle ('join' / 'catch') while where I go on (openBook) is before that portion's start in a book
     I started: the portion that holds my place («الورد ٣» over «كمّل من ص ٢٠», its pages, its «خلّصته»). The race
     card, «خطة اللحاق», the circle's place and the late marks keep G.myCurrent. */
  G.cardWird = (book, w = G.myCurrent(book)) => {
    if (!w) return w;
    const k = G.startOf(book).k;
    if (k !== 'join' && k !== 'catch') return w;
    const at = placeBefore(book, w);
    if (!at) return w;
    // the first portion not marked done that ends at or after my place: never one I already marked (its «خلّصته»
    // would do nothing), never past my current one
    const done = (A.D.prog(book.id) || {}).done || {};
    return G.wirds(book).find((x) => x.from < w.from && x.to >= at.p && !done[x.id]) || w;
  };
  /* My place (where I go on, openBook) is before portion w's first page, in a book I started: that place
     ({p, cont}), else null. The one rule for "my place is before this portion" (round 59): a portion's button opens
     it (G.openFor 'portion'), Today's card names the portion holding it (G.cardWird). */
  function placeBefore(book, w) {
    if (!w) return null;
    const at = openBook(book, w);
    return at.cont && at.p < w.from ? at : null;
  }
  G.placeBefore = placeBefore;
  G.myCurrent = (book, uid = S.me) => {
    const ws = G.wirds(book);
    const p = A.D.prog(book.id, uid);
    const done = (p && p.done) || {};
    const from = startIdx(book, uid); // started with the circle: the portions before aren't theirs
    return ws.find((w, j) => j >= from && !done[w.id]) || null;
  };
  /* A mark means I read what comes before it (owner, 2026-12-08): «خلّصته» on a portion, or «وقفت هنا» put by hand,
     settles the pages and portions before it too, back to where my portions start (a start with the circle: from
     there; a portion before that start, which I read anyway: from the first). Never anything after the mark, and
     never a page only opened or flipped past (`prog.last`). The index of the first portion a mark at portion j reaches. */
  G.markFloor = (book, j, uid = S.me) => {
    const from = startIdx(book, uid);
    return j < from ? 0 : from;
  };
  // the portions before w, not marked done yet, that a mark on w settles too
  G.marksBefore = (book, w, p = A.D.prog(book.id)) => {
    const ws = G.wirds(book);
    const j = idxOf(ws, w);
    if (j <= 0) return [];
    const done = (p && p.done) || {};
    return ws.slice(G.markFloor(book, j), j).filter((x) => !done[x.id]);
  };
  /* «لو قريت وردين في اليوم هتلحقهم يوم الخميس»: reading k portions a reading day from today (in order), the first
     day every portion due by then is read; tries 2 then 3 a day. null when not behind or never before the end. */
  G.catchUpDay = (book, uid = S.me) => {
    const ws = G.wirds(book);
    if (!ws.length) return null;
    const p = A.D.prog(book.id, uid);
    const done = (p && p.done) || {};
    const left = ws.filter((w) => !done[w.id]);
    const t = U.today();
    if (!left.some((w) => w.due < t)) return null;
    const end = ws[ws.length - 1].due;
    const cfg = G.bookOffCfg(book);
    for (const k of [2, 3]) {
      let d = G.nextOn(t, cfg), read = 0;
      for (let g = 0; g < 400 && d <= end; g++) {
        read += k;
        if (read >= left.filter((w) => w.due <= d).length) return { k, d, days: U.diffDays(t, d) };
        d = G.nextOn(U.addDays(d, 1), cfg);
      }
    }
    return null;
  };
  /* Behind on a book: late, unfinished portions (in order), their unread pages, and those already read
     (all but ~10% of their pages seen) that only need marking. Portions before the member joined or skipped by
     their choice (G.startOf) are never late. */
  G.behind = (book, uid = S.me) => {
    const ws = G.wirds(book);
    const t = U.today();
    const p = A.D.prog(book.id, uid);
    const done = (p && p.done) || {};
    const seen = G.readOf(book, p, 'said'); // read outside the app counts as read (round 44)
    const s0 = G.startOf(book, uid);
    // a portion due on a day of my break is never late for me (notes63 B4-1)
    const late = ws.filter((w, j) => !done[w.id] && w.due < t && j >= s0.i && !G.awayOn(uid, w.due));
    let pages = 0;
    const readyToMark = [];
    for (const w of late) {
      const total = w.to - w.from + 1;
      const left = total - U.rangesCountIn(seen, w.from, w.to);
      pages += left;
      if (left <= Math.max(1, Math.round(total * 0.1))) readyToMark.push(w);
    }
    return { late, pages, readyToMark, group: G.groupCurrent(book) };
  };
  /* Pages a day to catch up within `days` days: the late pages plus portions falling due in that window. */
  G.catchUpPerDay = (book, days, uid = S.me) => {
    const b = G.behind(book, uid);
    const t = U.today();
    const end = U.addDays(t, days - 1);
    const p = A.D.prog(book.id, uid);
    let pages = b.pages;
    for (const w of G.wirds(book)) {
      if (w.due < t || w.due > end || (p && p.done && p.done[w.id])) continue;
      pages += w.to - w.from + 1 - G.readIn(book, p, w.from, w.to, 'said');
    }
    return Math.ceil(pages / Math.max(1, G.workDays(t, end, G.bookOffCfg(book)))); // spread over the book's reading days only
  };
  G.wirdStatus = (book, w, uid = S.me) => {
    const p = A.D.prog(book.id, uid);
    const t = U.today();
    if (p && p.done && p.done[w.id]) {
      const dk = U.isoKey(p.done[w.id]);
      if (dk <= w.due || G.awayOn(uid, w.due)) return 'done'; // due on a day of my break (B4-1): never late
      return idxOf(G.wirds(book), w) < G.startOf(book, uid).i ? 'done' : 'late-done'; // read after joining: not late
    }
    if (w.due < t) {
      // before they joined: 'pre' («قبل ما تنضم»); skipped by their choice: 'skip' («فوّتها»); both grey, never red
      const s = G.startOf(book, uid);
      const j = idxOf(G.wirds(book), w);
      if (j >= 0 && j < s.i) return j < s.pre ? 'pre' : s.k === 'slow' ? 'soon' : 'skip'; // «على مهلي»: not read yet, no more
      if (G.awayOn(uid, w.due)) return 'soon'; // due on a day of my break (B4-1): not read yet, never late
      return 'late';
    }
    if (w.start <= t) return 'now';
    return 'soon';
  };
  /* The grey marks for 'pre' / 'skip', in words (title, key). */
  G.preText = (st) => (st === 'skip' ? L('فوّتها', 'Skipped', 'تجاوزها') : L('قبل ما تنضم', 'Before joining', 'قبل الانضمام'));
  /* A portion marked done after saying it was read outside the app (round 44: «قريت … برّه التطبيق؟» «أيوه», or
     Today's green row from my place): `prog.doneO[wid]`. It gets the portion's +20 only: no «أول واحد يخلّص»,
     no on-time bonus and no streak day, and it never takes «first» from someone who read it in the app. */
  G.outMark = (p, wid) => !!(p && p.doneO && p.doneO[wid]);
  /* A portion read in the app: all its pages counted here but a page (or a tenth), e.g. the one on screen not
     counted yet; at least one page, so a one-page portion needs its page. Only a portion not read here becomes an
     outside mark (round 44). */
  G.readHere = (p, w) => {
    const n = w.to - w.from + 1;
    return G.readIn(null, p, w.from, w.to, 'app') >= Math.max(1, n - Math.max(1, Math.floor(n / 10)));
  };
  // pages of a portion recorded as read outside the app and not read here since
  G.outIn = (p, w) => {
    let r = (p && p.outP) || [];
    for (const s of (p && p.seen) || []) r = U.rangesRemove(r, s[0], s[1]);
    return U.rangesCountIn(r, w.from, w.to);
  };
  G.firstFinisher = (bookId, wid) => {
    let best = null;
    for (const p of S.prog.values()) {
      if (p.b !== bookId || !p.done || !p.done[wid] || G.outMark(p, wid)) continue;
      if (!best || p.done[wid] < best.t) best = { u: p.u, t: p.done[wid] };
    }
    return best && best.u;
  };

  /* ---------- streak style: daily (default) or weekly (weeks in a row with reading on at least n days) ---------- */
  /* Stored on the member doc: streakPref = {mode: 'day' | 'week', n: 1..7}. */
  G.streakPref = (uid = S.me) => {
    const p = (S.members.get(uid) || {}).streakPref || {};
    return { mode: p.mode === 'week' ? 'week' : 'day', n: U.clamp(Math.round(+p.n || 3), 1, 7) };
  };
  function weekStreak(s, sortedDays, today) {
    const n0 = G.streakPref(s.uid).n;
    const offc = G.memberOffCfg(s.uid); // the circle's days off, or a day off in every book they read
    const needOf = (w) => Math.max(1, Math.min(n0, 7 - G.offInWeek(w, offc))); // days off make the week shorter
    const n = needOf(U.weekStart(today));
    const cur = U.weekStart(today);
    const per = new Map();
    for (const d of sortedDays) if (d <= today) per.set(U.weekStart(d), (per.get(U.weekStart(d)) || 0) + 1);
    let run = 0, best = 0;
    if (sortedDays.length) {
      for (let w = U.weekStart(sortedDays[0]), i = 0; w <= cur && i < 600; w = U.addDays(w, 7), i++) {
        if ((per.get(w) || 0) >= needOf(w)) run++;
        else if (w !== cur) run = 0; // this week isn't over yet
        best = Math.max(best, run);
      }
    }
    s.weekNeed = n;
    s.weekDays = per.get(cur) || 0;
    s.weekLeft = Math.max(0, n - s.weekDays);
    s.weekStreak = run;
    s.bestWeekStreak = best;
    s.weekAtRisk = run > 0 && s.weekLeft > 0;
  }
  const plural = new Intl.PluralRules('ar');
  G.weeks = (n) => L.count(n, 'week', 'nom');
  /* The unit after the number on the flame chip: «٣ أيام», «١١ يوم» (مصري), «١١ يومًا» (فصحى), «١ يوم». */
  const unitAfter = (n, one, few, many) => {
    const c = plural.select(n);
    return L(c === 'few' ? few : one, '', c === 'few' ? few : c === 'many' ? many : one);
  };
  /* What the flame shows for this person: their daily or weekly streak, whether it is at risk, and the hint. */
  G.streakView = (uid = S.me) => {
    const s = G.of(uid);
    const pref = G.streakPref(uid);
    if (pref.mode !== 'week') {
      /* notes73 ws-streak: today not read with no freeze held is the last chance (`last`, «آخر فرصة»); with a freeze
         held it stays as before (r2: the owner undid the quiet «covered» hint). The rules are the loop's in compute(). */
      const fz = s.freezes || 0;
      const last = !!s.atRisk && !fz;
      return {
        weekly: false, n: s.streak, risk: s.atRisk, last, fz, best: s.best,
        unit: L.isAr() ? unitAfter(s.streak, 'يوم', 'أيام', 'يومًا') : s.streak === 1 ? 'day' : 'days',
        hint: last
          ? L('اقرا صفحة على الأقل عشان تحافظ على سلسلتك', 'Read at least one page to keep your streak', 'اقرأ صفحة واحدة على الأقل لتحافظ على سلسلتك')
          : s.atRisk ? L('اقرا النهارده عشان السلسلة متقطعش', 'Read today to keep your streak', 'اقرأ اليوم كي لا تنقطع سلسلتك') : L('أيام القراءة المتتالية', 'Reading streak'),
      };
    }
    const k = s.weekLeft;
    const n = s.weekStreak;
    return {
      weekly: true, n, risk: s.weekAtRisk, best: s.bestWeekStreak, need: pref.n, left: k,
      unit: L.isAr() ? unitAfter(n, 'أسبوع', 'أسابيع', 'أسبوعًا') : n === 1 ? 'week' : 'weeks',
      hint: s.weekAtRisk
        ? L(`فاضل ${k === 1 ? 'يوم قراية واحد' : `${L.count(k, 'day')} قراية`} الأسبوع ده`, `${k} more reading day${k === 1 ? '' : 's'} this week`, `بقي ${L.count(k, 'day', 'nom')} للقراءة هذا الأسبوع`)
        : L(`${G.weeks(n)} ورا بعض فيها ${L.count(pref.n, 'day')} قراية على الأقل`, `${G.weeks(n)} in a row with at least ${pref.n} reading day${pref.n === 1 ? '' : 's'}`, `${G.weeks(n)} على التوالي، ${L.count(pref.n, 'day', 'nom')} قراءة على الأقل في الأسبوع`),
    };
  };
  /* notes73 ws-streak: a daily streak of 3+ days, no freeze held, today not read and not a day off. Today's «آخر فرصة»
     row and the 9 pm reminder show then (Settings «إنذار السلسلة» can turn both off). */
  G.lastChance = (uid = S.me) => {
    const sv = G.streakView(uid);
    return !sv.weekly && !!sv.last && sv.n >= 3;
  };

  /* ---------- the whole circle read today ---------- */
  const joinedDay = (m) => U.isoKey((A.P && A.P.joinedAt && A.P.joinedAt(m.id)) || m.joinedAt) || '';
  function circleFull() {
    const ms = [...S.members.values()].map((m) => ({ joined: joinedDay(m), days: m.days || {} }));
    if (ms.length < 2) return [];
    ms.sort((a, b) => a.joined.localeCompare(b.joined));
    const today = U.today();
    // The earliest member must have read, and at least two people must have been in the circle that day.
    return Object.keys(ms[0].days).filter((d) => d >= ms[1].joined && d <= today && ms.every((m) => m.joined > d || +m.days[d] > 0)).sort();
  }
  /* Sorted days when everyone who had joined by then read at least one page. */
  G.circleFullDays = () => (G.all().circleFull || []).slice();

  /* ---------- time estimates ---------- */
  /* Seconds per page for this reader (from their reading time once there is enough of it), else ~1.2 min. */
  G.secsPerPage = (uid = S.me) => {
    const s = G.of(uid);
    const timed = s.pages - (s.paperPages || 0); // pages logged in a paper book have no reading time
    return timed >= 10 && s.secs > 0 ? U.clamp(s.secs / timed, 20, 240) : 72;
  };
  G.minutesFor = (pages, uid = S.me) => (pages > 0 ? Math.max(1, Math.round((pages * G.secsPerPage(uid)) / 60)) : 0);
  /* "20 minutes", "1 hour", "4 and a half hours": rounded the way people say it. */
  G.timeText = (mins) => {
    mins = Math.max(1, Math.round(mins || 0));
    if (mins < 60) return L.count(mins < 10 ? mins : Math.round(mins / 5) * 5, 'minute');
    const halves = Math.round(mins / 30);
    const h = Math.floor(halves / 2);
    if (halves % 2 === 0) return L.count(h, 'hour');
    return L(`${L.count(h, 'hour')} ونص`, `${h}.5 hours`, `${L.count(h, 'hour')} ونصف`);
  };

  /* ---------- pace and finish-date forecast ---------- */
  /* Pages a day over the last 14 days (counting from the first day read, if that is later), or null when there
     is too little to go on (fewer than 3 reading days or 10 pages). */
  G.pace = (uid = S.me, cfg = G.offCfg()) => {
    const m = S.members.get(uid);
    const days = (m && m.days) || {};
    const today = U.today();
    const readToday = +days[today] > 0;
    const end = readToday ? today : U.addDays(today, -1);
    const keys = Object.keys(days).filter((k) => +days[k] > 0 && k <= end).sort();
    if (!keys.length) return null;
    let start = U.addDays(end, -13);
    if (keys[0] > start) start = keys[0];
    const span = Math.max(1, G.workDays(start, end, cfg)); // days off don't slow the pace down (a book's own too, for its forecast)
    let pages = 0, rdays = 0;
    for (const k of keys) {
      if (k < start) continue;
      pages += Math.min(2000, +days[k]);
      rdays++;
    }
    if (rdays < 3 || pages < 10) return null;
    return { perDay: pages / span, perReadingDay: pages / rdays, days: rdays, span, pages, readToday };
  };
  /* When I'd finish this book at my pace, and how that compares with the plan's last due day.
     null when the book is done or there isn't enough data. */
  G.forecast = (book, uid = S.me) => {
    if (!book || !book.pages) return null;
    const p = A.D.prog(book.id, uid);
    if (p && p.finished) return null;
    const ws = G.wirds(book);
    const s0 = ws.length ? G.startOf(book, uid) : null;
    const w0 = s0 && (s0.k === 'join' || s0.k === 'catch') && ws[s0.i] ? ws[s0.i] : ws[0]; // started with the circle: from there
    const sp = G.span(book);
    const from = w0 ? w0.from : sp.from;
    const to = ws.length ? ws[ws.length - 1].to : sp.to;
    const left = Math.max(0, to - from + 1 - G.readIn(book, p, from, to, 'all'));
    if (!left) return null;
    const cfg = G.bookOffCfg(book);
    const pace = G.pace(uid, cfg);
    if (!pace || pace.perDay <= 0) return null;
    const need = Math.ceil(left / pace.perDay);
    if (need > 730) return null;
    const today = U.today();
    const date = G.addWork(pace.readToday ? today : U.addDays(today, -1), need, cfg); // counting the book's reading days only
    const out = { date, left, perDay: pace.perDay, perReadingDay: pace.perReadingDay, pace };
    const due = ws.length ? ws[ws.length - 1].due : null;
    if (due && due >= today) {
      out.due = due;
      out.diff = U.diffDays(date, due); // > 0: ahead of the plan
      out.catchUp = Math.ceil(left / (G.workDays(pace.readToday ? U.addDays(today, 1) : today, due, cfg) || 1));
    }
    return out;
  };
  /* "by 3 days", "by a week" — the gap between a forecast and the plan. */
  G.byDays = (d) => {
    d = Math.abs(d);
    if (d % 7 === 0 && d <= 28) {
      const w = d / 7;
      return w === 1 ? L('بأسبوع', 'a week') : w === 2 ? L('بأسبوعين', '2 weeks') : L(`بـ${L.num(w)} أسابيع`, `${w} weeks`);
    }
    return d === 1 ? L('بيوم', 'a day', 'بيوم واحد') : d === 2 ? L('بيومين', '2 days') : L(`بـ${L.count(d, 'day')}`, `${d} days`);
  };
  G.forecastText = (f) => {
    if (!f) return '';
    const today = U.today();
    const when = f.date === today ? L('النهارده', 'today', 'اليوم') : f.date === U.addDays(today, 1) ? L('بكرة', 'tomorrow', 'غدًا') : L(`يوم ${L.dayShort(f.date)}`, `on ${L.dayShort(f.date)}`, `يوم ${L.dayShort(f.date)}`);
    return L(`على السرعة دي هتخلّص الكتاب ${when}`, `At this pace you'll finish the book ${when}`, `بهذه السرعة ستنهي الكتاب ${when}`);
  };
  G.forecastShort = (f) => {
    if (!f) return '';
    const today = U.today();
    const when = f.date === today ? L('النهارده', 'today', 'اليوم') : f.date === U.addDays(today, 1) ? L('بكرة', 'tomorrow', 'غدًا') : L(`يوم ${L.dayShort(f.date)}`, `on ${L.dayShort(f.date)}`, `يوم ${L.dayShort(f.date)}`);
    return L(`هتخلّص الكتاب ${when}`, `You'll finish the book ${when}`, `ستنهي الكتاب ${when}`);
  };
  G.forecastCompare = (f) => {
    if (!f || f.diff == null) return '';
    if (f.diff > 0) return L(`قبل الخطة ${G.byDays(f.diff)}`, `${G.byDays(f.diff)} ahead of the plan`, `قبل الخطة ${G.byDays(f.diff)}`);
    if (f.diff === 0) return L('في ميعاد الخطة بالظبط', 'right on the plan', 'في موعد الخطة تمامًا');
    // far behind: just the way back, no count of days
    if (f.diff < -28) return L(`${L.count(f.catchUp, 'page')} في اليوم تلحقك بالخطة`, `${f.catchUp} pages a day gets you back on the plan`, `${L.count(f.catchUp, 'page')} في اليوم تكفي لتلحق بالخطة`);
    return L(`متأخر عن الخطة ${G.byDays(f.diff)} — ${L.count(f.catchUp, 'page')} في اليوم تلحقك`, `${G.byDays(f.diff)} behind the plan — ${f.catchUp} pages a day gets you there`, `متأخر عن الخطة ${G.byDays(f.diff)} — ${L.count(f.catchUp, 'page')} في اليوم تكفي لتلحق`);
  };

  /* ---------- a small daily goal that grows ---------- */
  /* Stored on the member doc: goalDaily = {pages, auto, at}. Off: auto false and pages 0. Missing: auto from a
     small start. In auto it steps up a rung after hitting it on 5 of the last 7 days and eases down after a bad
     week (2 or fewer), at most once a week (`at` is the day of the last change). */
  G.GOAL_STEPS = [3, 4, 5, 7, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100];
  G.goalStart = (uid = S.me) => U.clamp(Math.round(600 / G.secsPerPage(uid)), 3, 5); // 5 pages, or 10 minutes if less
  G.goalOf = (uid = S.me) => {
    const g = (S.members.get(uid) || {}).goalDaily || null;
    const off = !!g && g.auto === false && !(+g.pages > 0);
    const have = G.of(uid).pagesToday;
    if (off) return { on: false, auto: false, pages: 0, have, done: false, at: g.at || '' };
    const auto = !g || g.auto !== false;
    const pages = g && +g.pages > 0 ? U.clamp(Math.round(+g.pages), 1, 500) : G.goalStart(uid);
    return { on: true, auto, pages, have, done: have >= pages, at: (g && g.at) || '' };
  };
  /* The daily goal in pages as it stood on a day (0: off, or no goal recorded yet for that day). */
  G.goalPagesOn = (uid, day) => {
    const g = (S.members.get(uid) || {}).goalDaily;
    let p = 0, found = false;
    for (const e of (g && g.hist) || []) if (e.d <= day) {
      p = +e.p || 0;
      found = true;
    }
    // A goal set before dates were kept: it counts from today on (never G.goalOf here: that would recompute
    // the very numbers being computed).
    if (!found && g && day === U.today() && !(g.auto === false && !(+g.pages > 0))) return +g.pages > 0 ? U.clamp(Math.round(+g.pages), 1, 500) : 0;
    return p;
  };
  /* The next stored goal for a day (null: nothing to change). Pure: (goal, member days, today). */
  G.goalNext = (g, days, today = U.today()) => {
    if (!g || !g.on || !g.auto) return null;
    if (!g.at) return { auto: true, pages: g.pages, at: today };
    if (U.diffDays(g.at, today) < 7) return null;
    // the last seven days, days off left out: up after hitting all but two of them, down after two or fewer
    const offc = chestCfg(S.me);
    let hits = 0, on = 0;
    for (let i = 1; i <= 7; i++) {
      const d = U.addDays(today, -i);
      if (G.isOff(d, offc)) continue;
      on++;
      if ((+(days || {})[d] || 0) >= g.pages) hits++;
    }
    if (on < 3) return null;
    const st = G.GOAL_STEPS;
    let pages = g.pages;
    if (hits >= on - 2) pages = st.find((x) => x > g.pages) || g.pages + 20;
    else if (hits <= 2) pages = [...st].reverse().find((x) => x < g.pages) || st[0];
    if (pages === g.pages) return null;
    return { auto: true, pages, at: today, prev: g.pages, dir: pages > g.pages ? 'up' : 'down', hits };
  };

  function compute() {
    const out = new Map();
    const get = (uid) => {
      if (!uid) return null;
      if (!out.has(uid)) out.set(uid, blank(uid));
      return out.get(uid);
    };
    for (const id of S.members.keys()) get(id);

    // pages per day (+ reading time)
    const today = U.today(), wk = U.weekStart(today);
    for (const m of S.members.values()) {
      const s = get(m.id);
      for (const [day, n] of Object.entries(m.secs || {})) {
        const v = Math.max(0, Math.min(86400, +n || 0));
        s.secs += v;
        if (day >= wk && day <= today) s.secsWeek += v;
      }
      for (const [day, n] of Object.entries(m.pdays || {})) s.paperPages = (s.paperPages || 0) + Math.min(Math.max(0, +n || 0), Math.max(0, Math.min(2000, +(m.days || {})[day] || 0)));
      for (const [day, n] of Object.entries(m.days || {})) {
        const v = Math.max(0, Math.min(2000, +n || 0));
        if (!v) continue;
        s.daysRead++;
        if (v > s.maxDay) s.maxDay = v;
        s.days[day] = v;
        s.pages += v;
        bump(s, day, 'pages', v);
        s.active.add(day);
        ev(s, day, v * G.XP.page, 'pages');
      }
    }

    // portions finished, books finished
    const firsts = new Map();
    for (const p of S.prog.values()) {
      for (const [wid, t] of Object.entries(p.done || {})) {
        if (!t || G.outMark(p, wid)) continue; // marked as read outside the app: never first (round 44)
        const k = p.b + '|' + wid;
        const f = firsts.get(k);
        if (!f || t < f.t) firsts.set(k, { u: p.u, t });
      }
    }
    for (const p of S.prog.values()) {
      const s = get(p.u);
      const book = S.books.get(p.b) || S.gone.get(p.b); // a removed book still counts for what was earned on it
      if (!s || !book) continue;
      for (const [wid, t] of Object.entries(p.done || {})) {
        if (!t || keptPaid(p.u, p.b, t)) continue;
        const w = G.wirds(book).find((x) => x.id === wid);
        if (!w) continue;
        const day = U.isoKey(t);
        s.wirdsDone++;
        ev(s, day, G.XP.wird, 'wird');
        if (G.outMark(p, wid)) continue; // read outside the app (round 44): +20 only (not an active day either)
        bump(s, day, 'wirds');
        s.active.add(day);
        if (day <= w.due) {
          s.onTime++;
          ev(s, day, G.XP.onTime, 'onTime');
        }
        const f = firsts.get(p.b + '|' + wid);
        if (f && f.u === p.u) {
          s.firsts++;
          ev(s, day, G.XP.first, 'first');
        }
      }
      if (p.finished && !keptPaid(p.u, p.b, p.finished)) {
        s.booksDone++;
        ev(s, U.isoKey(p.finished), G.XP.book, 'book');
      }
    }

    // notes, likes, replies, takeaways
    for (const n of S.notes.values()) {
      const s = get(n.by);
      if (!s || keptPaid(n.by, n.b, n.at)) continue;
      const day = U.isoKey(n.at);
      if (n.kind === 'take') {
        s.takes++;
        bump(s, day, 'talk');
        ev(s, day, G.XP.take, 'take');
      } else {
        s.notes++;
        if (n.kind === 'quote') s.quotes++;
        if (n.kind === 'q') s.questions++;
        bump(s, day, 'notes');
        ev(s, day, G.XP.note, 'note', 0, n.kind || 'note');
      }
      s.active.add(day);
      for (const [uid, v] of Object.entries(n.likes || {})) {
        if (!v || uid === n.by) continue;
        const ld = typeof v === 'string' ? U.isoKey(v) : day;
        s.likesRecv++;
        ev(s, ld, G.XP.liked, 'liked');
        const g = get(uid);
        if (g) {
          g.likesGiven++;
          bump(g, ld, 'likes');
        }
      }
      for (const r of Object.values(n.replies || {})) {
        if (!r || !r.by || !r.text) continue;
        const g = get(r.by);
        if (!g) continue;
        const rd = U.isoKey(r.at);
        g.replies++;
        bump(g, rd, 'talk');
        g.active.add(rd);
        ev(g, rd, G.XP.reply, 'reply');
        if (n.by && r.by !== n.by && String(r.text).trim() && G.replyTrial(rd)) {
          const first = g.replyDays || (g.replyDays = {});
          first[rd] = true;
        }
      }
    }
    // «الفهرس»: +3 a heading, the first ten of a day; a book indexed to the end counts for everyone in it
    const hdDay = new Map();
    const byBook = new Map();
    for (const h of [...S.heads.values()].sort((a, b) => String(a.at).localeCompare(String(b.at)))) {
      if (!h || !h.b || !h.page) continue;
      if (!byBook.has(h.b)) byBook.set(h.b, []);
      byBook.get(h.b).push(h);
      const s = get(h.by);
      if (!s || keptPaid(h.by, h.b, h.at)) continue;
      s.heads++;
      const day = U.isoKey(h.at);
      const k = h.by + '|' + day;
      const n = (hdDay.get(k) || 0) + 1;
      hdDay.set(k, n);
      if (n <= 10) ev(s, day, G.XP.head, 'head');
    }
    for (const [bid, hs] of byBook) {
      const book = S.books.get(bid);
      if (!book || !book.pages || !G.indexedToEnd(book, hs)) continue;
      for (const u of new Set(hs.map((h) => h.by))) {
        const s = get(u);
        if (s) s.fullIndex++;
      }
    }
    for (const m of S.msgs) {
      const s = get(m.by);
      if (!s) continue;
      const day = U.isoKey(m.at);
      s.msgs++;
      bump(s, day, 'talk');
    }

    // shelf
    for (const sh of S.shelf.values()) {
      const s = get(sh.id);
      if (!s) continue;
      const entries = Object.entries(sh.items || {}).filter(([, it]) => it);
      entries.sort((a, b) => String(a[1].at).localeCompare(String(b[1].at)));
      const revs = G.reviewXp(entries); // B14-3: which reviews earn, and on which day
      for (const [id, it] of entries) {
        const day = U.isoKey(it.at);
        bump(s, U.isoKey(it.updatedAt || it.at), 'shelf');
        if (it.status === 'read') {
          s.shelfRead++;
          if (s.shelfRead <= 60) ev(s, day, G.XP.shelf, it.src === 'goodreads' || it.src === 'import' ? 'import' : 'shelf');
        }
        if (revs.has(id)) {
          s.reviews++;
          ev(s, revs.get(id), G.XP.review, 'review');
        }
      }
    }

    // cheers & nudges
    const cheerPerDay = new Map();
    for (const p of S.pokes.values()) {
      const s = get(p.from);
      if (!s) continue;
      const day = U.isoKey(p.at);
      s.cheers++;
      bump(s, day, 'cheers');
      const k = p.from + day;
      const c = (cheerPerDay.get(k) || 0) + 1;
      cheerPerDay.set(k, c);
      if (c <= 5) ev(s, day, G.XP.cheer, 'cheer');
    }
    for (const pr of S.proposals.values()) for (const [uid, v] of Object.entries(pr.votes || {})) if (v && get(uid)) get(uid).votes++;

    out.circleFull = circleFull();
    for (const m of S.members.values()) {
      const joined = joinedDay(m);
      get(m.id).circleFull = out.circleFull.filter((d) => d >= joined).length;
    }

    // quest bonus + totals + streaks
    const horizon = U.addDays(today, -3660); // all of it: a bonus once earned never runs out
    const wins = bossWins();
    // Settle only on completed weeks. Throws count towards victory, never towards the reading lead.
    const leaders = new Map(), settledPages = new Map();
    for (const [ws] of wins) if (ws >= G.REWARDS_FROM && ws < wk) {
      const rows = [...S.members.keys()].map((id) => [id, G.weekPagesOf(id, ws).pages]);
      settledPages.set(ws, new Map(rows)); // reuse this scan when awarding the boss below
      const max = Math.max(0, ...rows.map(([, n]) => n));
      if (max) leaders.set(ws, new Set(rows.filter(([, n]) => n === max).map(([id]) => id)));
    }
    const offc0 = G.offCfg();
    for (const s of out.values()) {
      const qd = ((S.members.get(s.uid) || {}).questDays) || {};
      const gold = ((S.members.get(s.uid) || {}).gold) || {};
      for (const day of Object.values(gold)) {
        if (!day || day > today || day >= G.GOLD_END) continue; // finds from before the golden page was taken out
        s.golds++;
        ev(s, day, G.XP.gold, 'gold');
      }
      const days = new Set([...Object.keys(s.byDay), ...Object.keys(s.days), ...Object.keys(qd)]);
      const perWeek = new Map();
      s.freezeGifts = new Set();
      for (const day of [...days].sort()) {
        if (day < horizon || day > today) continue;
        const rec = qd[day];
        const done = day >= G.QUEST_V2 ? !!rec : !!rec || G.questsFor(s.uid, day, s).every((x) => x.done);
        if (!done) continue;
        s.questDays++;
        ev(s, day, G.XP.quests, 'quests', !rec); // before G.QUEST_V2 they were worked out from the circle's own things
        if (rec && rec.b) ev(s, day, G.XP.bonus, 'bonus');
        if (day >= G.QUEST_V2) {
          const r = G.chestReward(s.uid, day);
          if (r === 'xp') ev(s, day, G.XP.chestXp, 'chest');
          if (r === 'fz') s.freezeGifts.add(day);
          // the big chest: the fifth full day of a week
          const wk0 = U.weekStart(day);
          const n = (perWeek.get(wk0) || 0) + 1;
          perWeek.set(wk0, n);
          if (n === G.bigChestDays(wk0, chestCfg(s.uid))) {
            ev(s, day, G.XP.bigChest, 'bigchest');
            s.bigChests++;
            if (day >= G.FREEZE_V3) s.fzBig.add(day);
          }
        }
      }
      s.questWeek = perWeek.get(wk) || 0;
      // the weekly boss (play.js): beaten when the circle's pages reached the goal; XP to whoever hit it
      for (const [w0, day] of wins)
        if ((settledPages.get(w0)?.get(s.uid) ?? G.weekPagesOf(s.uid, w0).pages) > 0) {
          ev(s, day, G.XP.boss, 'boss');
          s.bossWins++;
          s.bossWeeks.push(w0);
        }
      // Cross-circle credit keeps only a day, never who was answered or when.
      // The first circle to record it keeps it. Resolve concurrent claims by key.
      const otherReplies = new Set(), otherLeads = new Set(), here = G.xcHere();
      const firstHere = new Set(Object.keys(s.replyDays || {}));
      const xc = S.members.get(s.uid)?.xc || {};
      for (const [key, part] of Object.entries(xc)) {
        if (key === here || !part) continue;
        for (const day of Object.keys(part.fr || {})) {
          if (!G.replyTrial(day) || !part.fr[day]) continue;
          otherReplies.add(day);
          if (!xc[here]?.fr?.[day] || key < here) firstHere.delete(day);
        }
        for (const w of xcDays(part.lead)) if (w >= G.REWARDS_FROM && w < wk) otherLeads.add(w);
      }
      for (const day of firstHere) {
        ev(s, day, G.XP.firstReply, 'firstReply');
        otherReplies.delete(day);
      }
      const lead = [];
      for (const [w, ids] of leaders) if (ids.has(s.uid)) {
        lead.push(w);
        ev(s, U.addDays(w, 6), G.XP.carry, 'carry');
        otherLeads.delete(w);
      }
      // the newer badges: what was thrown (friendly or a prank), reactions on lines, characters opened, days off read on
      for (const t of (S.throws || new Map()).values()) {
        if (t.by !== s.uid || !t.it || t.to === 'boss') continue; // the boss is nobody's friend: neither a gift nor a prank
        const it = A.Play ? A.Play.item(t.it, t) : null;
        if (it && it[4] === 'happy') s.gifts++;
        else if (it) s.pranks++;
      }
      for (const r of (S.reacts || new Map()).values()) if (r.by === s.uid && r.e && !keptPaid(r.by, r.b, r.at)) s.reacts++;
      if (A.Play) s.chars = A.Play.CHARS.filter((c) => A.Play.unlocked(c[0], s.uid)).length;
      for (const [d, n] of Object.entries(s.days)) if (+n > 0 && d <= today && G.isOff(d, offc0)) s.offReads++;
      const pwk = U.addDays(wk, -7);
      for (const [d, n] of Object.entries(s.days)) {
        if (d > today) continue;
        if (d >= wk) s.pagesWeek += n;
        else if (d >= pwk) s.pagesPrevWeek += n;
        if (d === today) s.pagesToday += n;
      }
      for (const [d, v] of Object.entries(s.byDay)) if (v.notes || v.talk || v.wirds) s.active.add(d);
      // days the circle's owner counted by hand (members/<uid>.streakFix = ['YYYY-MM-DD', …], written from the
      // database only, never pruned): a reading day for the streak, nothing else (no pages, no XP)
      const fixd = (S.members.get(s.uid) || {}).streakFix;
      if (Array.isArray(fixd)) for (const d of fixd) if (DAYK.test(d || '') && d <= today) s.active.add(d);
      const offc = G.memberOffCfg(s.uid);
      // this circle's part, for my profile (circles.js); then my other circles' days
      if (s.uid === S.me) {
        const offHere = G.memberOffCfg(s.uid, true), offs = [], first = [...s.active].sort()[0];
        if (first && !offHere.none) for (let d = first, i = 0, z = U.addDays(today, 14); d <= z && i < 4000; d = U.addDays(d, 1), i++) if (G.isOff(d, offHere)) offs.push(d);
        const fr = Object.fromEntries([...firstHere].map((d) => [d, true]));
        s.here = { x: 0, n: {}, a: xcRuns([...s.active].filter((d) => !s.days[d])), w: xcRuns(offs), b: xcRuns(s.bossWeeks), fr, lead: xcRuns(lead), sp: A.Play ? A.Play.spentHere(s.uid) : 0 };
      }
      for (const o of xcOthers(s.uid)) for (const d of xcDays(o.a)) if (d <= today) s.active.add(d);
      // streak
      // Streak with protection: every 7 reading days in a row earn one "freeze" (max 2),
      // which automatically covers a missed day so the streak survives.
      const act = (d) => s.active.has(d);
      // it waits over a day off for the circle, or a day off in every book this member reads with the circle
      // (round 48: one book off on its own leaves the others to read)
      const sorted = [...s.active].sort();
      let run = 0, fz = 0, best = 0;
      s.frozen = [];
      s.lost = null;
      if (sorted.length) {
        for (let d = sorted[0], i = 0; d <= today && i < 4000; d = U.addDays(d, 1), i++) {
          if (act(d)) {
            run++;
            if (run % 7 === 0) {
              if (fz >= 2 && d >= G.FREEZE_V3) {
                s.fzRunXp.add(d);
                ev(s, d, G.XP.chestXp, 'chest');
              } else fz = Math.min(2, fz + 1);
            }
          } else if (d === today) {
            // today isn't over yet
          } else if (G.isOff(d, offc)) {
            // a day off: the streak waits over it
          } else if (run > 0 && fz > 0) {
            fz--;
            s.frozen.push(d);
          } else {
            // notes73 ws-streak: the last time a run of 3+ ended (the day it broke, and how long it was); counting only
            if (run >= 3) s.lost = { d, n: run };
            run = 0;
          }
          if (s.freezeGifts.has(d)) {
            // a freeze from the day's chest; from G.CHEST_V2 one that finds the cap full is +15 XP instead
            if (fz >= 2 && d >= G.CHEST_V2) {
              s.fzXp.add(d);
              ev(s, d, G.XP.chestXp, 'chest');
            } else fz = Math.min(2, fz + 1);
          }
          if (s.fzBig.has(d)) {
            // the big chest's own freeze (G.FREEZE_V3), after the day's chest
            if (fz >= 2) {
              s.fzBigXp.add(d);
              ev(s, d, G.XP.chestXp, 'chest');
            } else fz++;
          }
          best = Math.max(best, run);
        }
      }
      s.streak = run;
      s.freezes = fz;
      // XP totals last: the streak above may turn a chest freeze into XP
      let xHere = 0;
      for (const e of s.events) {
        s.xp += e.xp;
        if (e.c || XC_KINDS.has(e.kind)) xHere += e.xp;
        if (e.kind === 'import' || e.day > today) continue; // old books and future device dates stay out of the week
        if (e.day >= wk) s.week += e.xp;
        else if (e.day >= pwk) s.prevWeek += e.xp;
        if (e.day === today) s.todayXp += e.xp;
      }
      s.atRisk = run > 0 && !act(today) && !G.isOff(today, offc);
      s.best = best;
      weekStreak(s, sorted, today);
      if (s.here) {
        s.here.x = xHere;
        for (const k of [...XC_N, 'offReads']) if (s[k] > 0) s.here.n[k] = s[k];
      }
      s.xpHere = s.xp; // the circle's own ranking counts what was earned in it, as before
      const bossElse = new Set(); // the same week's pages hit the boss of each of my circles: it pays once
      for (const o of xcOthers(s.uid)) {
        s.xp += Math.max(0, Math.round(+o.x || 0));
        for (const w of xcDays(o.b)) if (!s.bossWeeks.includes(w)) bossElse.add(w);
      }
      s.xp += bossElse.size * G.XP.boss + otherReplies.size * G.XP.firstReply + otherLeads.size * G.XP.carry;
      Object.assign(s, G.levelOf(s.xp));
      const sum = Object.create(s), more = G.xcElse(s.uid); // badges count all my circles; the counters on s stay this one's
      for (const k of Object.keys(more)) sum[k] = (s[k] || 0) + more[k];
      sum.bossWins = s.bossWins + bossElse.size;
      sum.offReads = Math.max(s.offReads, ...xcOthers(s.uid).map((o) => +(o.n || {}).offReads || 0)); // the same pages in each
      const badge = (b) => {
        const v = b.v(sum);
        return { b, v: Math.min(v, b.n), got: v >= b.n };
      };
      s.badges = [...G.BADGES.map(badge), ...G.OLD_BADGES.map(badge).filter((x) => x.got)];
      // notes70 P2: badges an experience adds from its own file (exp-stage.js «أطول قعدة»; never in V.celebrate's toasts)
      for (const b of G.EXTRA_BADGES || []) s.badges.push(badge(b));
      s.badgeCount = s.badges.filter((x) => x.got).length;
    }
    return out;
  }

  /* What the week's throws at the boss took from its health (notes73 r7), the one place that counts them: P.boss
     (total, hp, dead) and bossWins (day by day) both read it. A sheet = one health; all the circle's throws together
     take at most a quarter of the goal, the earliest first (`at`, then id), so reading always wins the fight; what
     comes past the quarter counts nothing (the last one that fits is clipped). A week before BOSS_THROWS_V has none.
     → {cap, total, left, byDay: {day: n}, list: [{id, t, day, n (health taken)}] oldest first} */
  const thrownMemo = { key: [], by: new Map() };
  G.bossThrown = (ws = U.weekStart(), membership = S.throws?.size ? membershipKey() : '') => {
    const today = U.today();
    const key = [S.throws, S.members, S.circle, today, G.BOSS_THROWS_V, G.REWARDS_FROM, membership];
    if (!key.every((x, i) => x === thrownMemo.key[i])) Object.assign(thrownMemo, { key, by: new Map() });
    let r = thrownMemo.by.get(ws);
    if (r) return r;
    const cap = ws >= G.BOSS_THROWS_V ? Math.floor(G.weekGoal(ws) / 4) : 0;
    r = { cap, total: 0, left: cap, byDay: {}, list: [] };
    if (cap) {
      const we = U.addDays(ws, 6);
      for (const [id, t] of S.throws || []) {
        // as the pages: only who is in the circle now, and nothing dated after today
        if (t.to !== 'boss' || !S.members.has(t.by)) continue;
        const day = U.isoKey(t.at);
        if (day && day >= ws && day <= we && day <= today && day >= countFrom(t.by)) r.list.push({ id, t, day, n: 0 });
      }
      const when = (x) => Date.parse(x.t.at) || 0;
      r.list.sort((a, b) => when(a) - when(b) || (a.id < b.id ? -1 : 1));
      for (const x of r.list) {
        x.n = Math.min(r.left, A.Play ? A.Play.item(x.t.it, x.t)[2] : 1);
        r.left -= x.n;
        r.total += x.n;
        r.byDay[x.day] = (r.byDay[x.day] || 0) + x.n;
      }
    }
    thrownMemo.by.set(ws, r);
    return r;
  };
  /* Weeks the circle beat its boss (since QUEST_V2): [week start, the day pages and throws together reached the goal]. */
  G.bossWinList = () => bossWins(); // [[week start, the day it went down], …] («ذكرى الكتاب» in export.js)
  function bossWins() {
    const today = U.today();
    const out = [];
    const membership = S.throws?.size ? membershipKey() : '';
    const from = new Map([...S.members.keys()].map((u) => [u, countFrom(u)]));
    for (let w0 = U.weekStart(G.QUEST_V2); w0 <= today; w0 = U.addDays(w0, 7)) {
      const goal = G.weekGoal(w0);
      const thrown = G.bossThrown(w0, membership).byDay;
      let sum = 0;
      for (let i = 0; i < 7; i++) {
        const d = U.addDays(w0, i);
        if (d > today) break;
        for (const uid of S.members.keys()) {
          if (d < from.get(uid)) continue;
          const m = S.members.get(uid) || {};
          sum += +((m.days && m.days[d]) || 0);
        }
        sum += paperOn(d, w0 >= G.PAPER_MEMBERS_V, from) + (thrown[d] || 0);
        if (sum >= goal) {
          out.push([w0, d]);
          break;
        }
      }
    }
    return out;
  }
  /* Pages of a portion that weren't read in the app (read on paper, say): not in `seen`, and not in `outP` either
     (those count once, on the day they were recorded: `prog['outP@<day>']`, round 44). */
  const paperOf = (p, w) => {
    if (G.autoOf(p, w.id)) return 0; // marked by itself from reading (V.autoDone): no pages on paper
    return Math.max(0, w.to - w.from + 1 - G.readIn(null, p, w.from, w.to, 'said'));
  };
  /* Pages read outside the app recorded on a day (round 44). */
  // (a page read in the app later counts there instead: `seen` is taken out; a page recorded on two days, by two
  // devices, counts on the first)
  const outOn = (p, day) => {
    const r = p && p['outP@' + day];
    if (!Array.isArray(r) || !r.length) return 0;
    let left = r;
    for (const s of p.seen || []) left = U.rangesRemove(left, s[0], s[1]);
    for (const k of Object.keys(p)) if (k.startsWith('outP@') && k.slice(5) < day && Array.isArray(p[k])) for (const s of p[k]) left = U.rangesRemove(left, s[0], s[1]);
    return U.rangesCount(left);
  };
  G.outOn = outOn;
  /* Pages of portions marked done on a day without being read in the app, and pages recorded as read outside the
     app that day (as G.weekPagesOf counts them). `here`: only of who is in the circle now (G.PAPER_MEMBERS_V). */
  function paperOn(day, here, from) {
    let n = 0;
    for (const p of S.prog.values()) {
      if ((here && !S.members.has(p.u)) || day < (from.get(p.u) || '')) continue;
      const book = S.books.get(p.b) || (S.gone && S.gone.get(p.b));
      if (!book) continue;
      n += outOn(p, day);
      for (const [wid, t] of Object.entries(p.done || {})) {
        if (!t || U.isoKey(t) !== day) continue;
        const w = G.wirds(book).find((x) => x.id === wid);
        if (w) n += paperOf(p, w);
      }
    }
    return n;
  }
  /* Worked out again only when what it reads changed (notes67 n68 xs, «إضافات ٧»): every collection is a new Map (or
     a new frozen object) each time it changes, so their identities are the key, with the day, the dates that switch
     rules and when each member joined. A reaction on a line, a picture, ink, a session, someone's presence or the
     minute's tick no longer recompute every member's XP, streak and badges. `G.computes` counts the runs (tests). */
  let cache = { key: null, out: new Map() };
  G.computes = 0;
  const allKey = () => {
    const joined = membershipKey();
    return [S.me, U.today(), A.D && A.D.manualVer ? A.D.manualVer() : S.ver, G.QUEST_V2, G.CHEST_V2, G.FREEZE_V3, G.REVIEW_V2, G.GOLD_END, G.HEAD_Q, G.JOIN_V, G.REWARDS_FROM, G.BOSS_THROWS_V, G.PAPER_MEMBERS_V, joined,
      S.members, S.books, S.prog, S.notes, S.msgs, S.shelf, S.proposals, S.pokes, S.reacts, S.throws, S.offs, S.evrx, S.heads, S.myHeads,
      S.gone, S.myBooks, S.myProg, S.myNotes, S.priv, S.circle];
  };
  const sameKey = (a, b) => !!a && a.length === b.length && a.every((x, i) => x === b[i]);
  G.all = () => {
    const key = allKey();
    if (!sameKey(cache.key, key)) {
      G.computes++;
      cache = { key, out: compute() };
    }
    return cache.out;
  };
  G.of = (uid) => G.all().get(uid) || Object.assign(blank(uid), G.levelOf(0), { streak: 0, best: 0, badges: [], badgeCount: 0 });
  G.myQuests = () => G.questsFor(S.me, U.today(), G.of(S.me));

  const boardCmp = (mode) => (a, b) => (mode === 'week' ? b.week - a.week : b.xpHere - a.xpHere) || b.xpHere - a.xpHere;
  G.board = (mode = 'week', by = 'xp', pageTotals) => {
    const list = [...G.all().values()].filter((s) => S.members.has(s.uid));
    if (by !== 'pages') return list.sort(boardCmp(mode));
    // A caller drawing the rows may supply a fresh map for this render only.
    const n = pageTotals || new Map();
    for (const s of list) n.set(s.uid, G.boardPages(s.uid, mode));
    return list.sort((a, b) => n.get(b.uid) - n.get(a.uid) || b.xpHere - a.xpHere);
  };
  /* «الصدارة» by pages (owner, 2026-12-25: «ترتيب بالقراية اللي هو عدد الصفحات»): the count the pages sheet splits,
     so a tap always adds up. The week: as the boss and the goal count it (G.weekPagesOf); all time: every day, held ≤ 2000
     a day, + pages read outside the app and portions marked done on paper. */
  G.boardSpan = (mode) => (mode === 'week' ? [U.weekStart(), U.addDays(U.weekStart(), 6)] : ['', '']);
  G.boardPages = (uid, mode = 'week') => G.pagesBreak(uid, ...G.boardSpan(mode), { out: true, raw: mode === 'week' }).total;
  /* What a member's XP on the board is made of: the same events G.all adds (the week: from Saturday, no imported
     books; all time: everything earned in this circle), in groups. → {total, rows: [{k, n, c: {kind: count}}]} biggest
     first; Σ n = total = the board's number. Each row's d: every action in it, {act: {n, xp}} (a note by its kind:
     'note.hl', 'note.quote'...), so the sheet can say «٥ تظليلات، ٢ اقتباس» (owner: «كل حاجه بتدي xp تتحلل»). */
  const XP_GROUPS = { pages: 'read', wird: 'wird', onTime: 'wird', first: 'wird', book: 'book', note: 'talk', take: 'talk', reply: 'talk', firstReply: 'talk', carry: 'boss', liked: 'talk', cheer: 'talk',
    quests: 'quests', bonus: 'quests', chest: 'quests', bigchest: 'quests', boss: 'boss', shelf: 'shelf', review: 'shelf', import: 'shelf', head: 'head', gold: 'gold' };
  G.xpBreak = (uid, mode = 'week') => {
    const s = G.of(uid), today = U.today(), wk = U.weekStart(today);
    const by = new Map();
    let total = 0;
    for (const e of s.events) {
      if (mode === 'week' && (e.kind === 'import' || e.day < wk || e.day > today)) continue;
      total += e.xp;
      const k = XP_GROUPS[e.kind] || 'other';
      const r = by.get(k) || by.set(k, { k, n: 0, c: {}, d: {} }).get(k);
      r.n += e.xp;
      const cnt = e.kind === 'pages' ? e.xp / G.XP.page : 1;
      r.c[e.kind] = (r.c[e.kind] || 0) + cnt;
      const a = e.kind === 'note' ? 'note.' + (e.sub || 'note') : e.kind;
      const d = r.d[a] || (r.d[a] = { n: 0, xp: 0 });
      d.n += cnt;
      d.xp += e.xp;
    }
    return { total, rows: [...by.values()].filter((r) => r.n > 0).sort((a, b) => b.n - a.n) };
  };
  // the XP that puts `s` before `t` (a row above it) in that order: a tie goes to who has more XP in all
  G.boardGap = (s, t, mode = 'week', by = 'xp', pageTotals) => {
    if (by === 'pages') {
      const pages = (uid) => pageTotals?.get(uid) ?? G.boardPages(uid, mode);
      const d = pages(t.uid) - pages(s.uid);
      return s.xpHere > t.xpHere ? d : d + 1;
    }
    const d = mode === 'week' ? t.week - s.week : t.xpHere - s.xpHere;
    return boardCmp(mode)({ week: s.week + d, xpHere: s.xpHere + d }, t) < 0 ? d : d + 1;
  };
  /* Pages of a member in the week starting ws (Saturday): read in the app, plus the pages of portions marked
     done that week that weren't read in the app (read on paper, say). days: days with either. */
  G.weekPagesOf = (uid, ws = U.weekStart()) => G.periodPagesOf(uid, ws, U.addDays(ws, 6));
  // A range scans each book just once, including the partial week up to today.
  G.periodPagesOf = (uid, ws, we, onPages) => {
    const m = S.members.get(uid) || {};
    let app = 0;
    // One interval for app days, outside ranges and portions, including copied progress in a solo circle.
    const days = new Set(), from = countFrom(uid), today = U.today();
    if (ws < from) ws = from;
    if (we > today) we = today;
    if (ws > we) return { pages: 0, app: 0, paper: 0, days: 0 };
    const span = U.diffDays(ws, we);
    for (let i = 0; i <= span; i++) {
      const d = U.addDays(ws, i);
      const n = +((m.days && m.days[d]) || 0);
      if (n > 0) {
        app += n;
        days.add(d);
        onPages?.(d, n);
      }
    }
    let paper = 0;
    for (const p of S.prog.values()) {
      if (p.u !== uid) continue;
      const book = S.books.get(p.b) || (S.gone && S.gone.get(p.b));
      if (!book) continue;
      // pages recorded as read outside the app (round 44), on the day they were recorded
      for (const k of Object.keys(p)) {
        if (!k.startsWith('outP@')) continue;
        const d = k.slice(5);
        const n = d < ws || d > we ? 0 : outOn(p, d);
        if (!n) continue;
        paper += n;
        days.add(d);
        onPages?.(d, n);
      }
      for (const [wid, t] of Object.entries(p.done || {})) {
        const d = t && U.isoKey(t);
        if (!d || d < ws || d > we) continue;
        const w = G.wirds(book).find((x) => x.id === wid);
        if (!w) continue;
        const off = paperOf(p, w); // outP pages are counted above, once
        if (off) {
          paper += off;
          days.add(d);
          onPages?.(d, off);
        }
      }
    }
    return { pages: app + paper, app, paper, days: days.size };
  };
  G.groupWeek = () => {
    let pages = 0;
    for (const uid of S.members.keys()) pages += G.weekPagesOf(uid).pages;
    pages += G.bossThrown().total; // the same total as the boss's
    const goal = G.weekGoal();
    return { pages, goal };
  };

  /* ---------- «الصفحات دي من إيه؟» (notes67, the owner's pick: Opus's form أ) ----------
     `prog['seen@<day>']` (ranges) = the pages first counted that day in the app, written with the outbox entry that
     adds them to `members/<uid>.days[day]` (data.js), so Σ over a member's books = that day's count. Days from before
     the key (G.SEEN_V), or read on an older app, have no split: never guessed («من غير تفصيل»). Pages of books this
     viewer can't see (someone's private books, other circles, a removed book) are «كتب تانية». */
  G.SEEN_V = '2026-12-16'; // the first whole day with the key (it shipped on the 15th; notes67 bug climb)
  // a calm, stable colour per book: from its id, the 8 books added last never share one (older ones may)
  const BOOK_COLS = ['#3552b3', '#c2477f', '#1f9a6c', '#d08a1f', '#7a56c6', '#1d8ea3', '#c0592f', '#7b8a2b'];
  let colMemo = { ver: -1, m: new Map() };
  G.bookCol = (id) => {
    if (colMemo.ver !== S.ver) {
      const all = new Map();
      for (const src of [S.gone, S.books, S.myBooks]) if (src) for (const [k, b] of src) all.set(k, b);
      const ids = [...all.keys()].sort((a, b) => String((all.get(a) || {}).addedAt || '').localeCompare(String((all.get(b) || {}).addedAt || '')) || a.localeCompare(b));
      const m = new Map();
      const recent = [];
      for (const k of ids) {
        let i = U.hash(k) % BOOK_COLS.length;
        for (let t = 0; t < BOOK_COLS.length && recent.includes(i); t++) i = (i + 1) % BOOK_COLS.length;
        m.set(k, BOOK_COLS[i]);
        recent.push(i);
        if (recent.length >= BOOK_COLS.length) recent.shift();
      }
      colMemo = { ver: S.ver, m };
    }
    return colMemo.m.get(id) || BOOK_COLS[U.hash(String(id || '')) % BOOK_COLS.length];
  };
  const dayPages = (n, raw) => (raw ? Math.max(0, +n || 0) : Math.max(0, Math.min(2000, +n || 0)));
  // a member's progress docs I can read: circle books (S.prog) and, for me, my private books
  const progsOf = (uid) => {
    const out = [];
    for (const p of S.prog.values()) if (p.u === uid && p.b) out.push(p);
    if (uid === S.me && S.myProg) for (const [k, p] of S.myProg) out.push(p.b ? p : Object.assign({ b: k }, p));
    return out;
  };
  const seesBook = (b, uid) => !!(S.books.get(b) || (uid === S.me && S.myBooks && S.myBooks.get(b)));
  /* A member's app pages by day and book: Map(day → [{b, n, r}]), biggest first, each day held to its count (two
     phones that read the same page the same day count it twice in `days`, once in the key: the rest is unsplit). */
  let dayMemo = { ver: -1, by: new Map() };
  G.dayBooks = (uid) => {
    if (dayMemo.ver !== S.ver) dayMemo = { ver: S.ver, by: new Map() };
    if (dayMemo.by.has(uid)) return dayMemo.by.get(uid);
    const days = (S.members.get(uid) || {}).days || {};
    const by = new Map();
    for (const p of progsOf(uid)) {
      if (!seesBook(p.b, uid)) continue;
      for (const k of Object.keys(p)) {
        if (!k.startsWith('seen@') || !Array.isArray(p[k])) continue;
        const n = U.rangesCount(p[k]);
        if (n > 0) (by.get(k.slice(5)) || by.set(k.slice(5), []).get(k.slice(5))).push({ b: p.b, n, r: p[k] });
      }
    }
    for (const [d, list] of by) {
      list.sort((x, y) => y.n - x.n);
      let left = dayPages(days[d], true);
      for (const x of list) left -= x.n = Math.min(x.n, left);
      by.set(d, list.filter((x) => x.n > 0));
    }
    dayMemo.by.set(uid, by);
    return by;
  };
  /* What a pages number is made of: who = a member's uid or 'all' (every member), from/to = days (inclusive, '' = no
     end). o.out: the week's count (G.weekPagesOf: + pages read outside the app and portions marked done on paper);
     else the app's pages only (the stats card, the profile). o.raw: days as they are (the week), else held ≤ 2000 a
     day as V.readingStats / G.of do. → {total, books: [{b, book, app, out, n, ranges, days, who}], other, unsplit} */
  G.pagesBreak = (who, from = '', to = '', o = {}) => {
    const uids = who === 'all' ? [...S.members.keys()] : [who];
    const today = U.today();
    if (o.out && o.raw && (!to || to > today)) to = today;
    const rows = new Map();
    const row = (b) => rows.get(b) || rows.set(b, { b, book: (A.D && A.D.book(b)) || S.books.get(b), app: 0, out: 0, n: 0, ranges: [], days: new Set(), who: new Set() }).get(b);
    let total = 0, other = 0, unsplit = 0;
    for (const uid of uids) {
      const days = (S.members.get(uid) || {}).days || {};
      const split = G.dayBooks(uid);
      const first = o.out ? countFrom(uid) : '';
      const inR = (d) => !!d && d >= first && (!from || d >= from) && (!to || d <= to);
      for (const [d, v] of Object.entries(days)) {
        const n = dayPages(v, o.raw);
        if (!n || !inR(d)) continue;
        total += n;
        let left = n;
        for (const x of split.get(d) || []) {
          const r = row(x.b);
          r.app += x.n;
          r.ranges = U.rangesAdd(r.ranges.concat(x.r), []);
          r.days.add(d);
          r.who.add(uid);
          left -= x.n;
        }
        if (left > 0) (d < G.SEEN_V ? (unsplit += left) : (other += left));
      }
      if (!o.out) continue;
      // as G.weekPagesOf counts them: outside pages on the day they were recorded, portions marked done on paper
      for (const p of S.prog.values()) {
        if (p.u !== uid) continue;
        const book = S.books.get(p.b) || (S.gone && S.gone.get(p.b));
        if (!book) continue;
        const vis = !!S.books.get(p.b);
        const add = (n, d, rg) => {
          total += n;
          if (!vis) return void (other += n);
          const r = row(p.b);
          r.out += n;
          if (rg) r.ranges = U.rangesAdd(r.ranges.concat(rg), []);
          r.days.add(d);
          r.who.add(uid);
        };
        for (const k of Object.keys(p)) {
          if (!k.startsWith('outP@') || !inR(k.slice(5))) continue;
          const n = outOn(p, k.slice(5));
          if (n) add(n, k.slice(5), p[k]);
        }
        for (const [wid, t] of Object.entries(p.done || {})) {
          const d = t && U.isoKey(t);
          if (!inR(d)) continue;
          const w = G.wirds(book).find((x) => x.id === wid);
          const n = w ? paperOf(p, w) : 0;
          if (n) add(n, d, [[w.from, w.to]]);
        }
      }
    }
    const books = [...rows.values()].map((r) => Object.assign(r, { n: r.app + r.out })).filter((r) => r.n > 0).sort((a, b) => b.n - a.n || String(a.b).localeCompare(String(b.b)));
    return { total, books, other, unsplit };
  };
})();
