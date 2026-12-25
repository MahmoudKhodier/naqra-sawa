/* Daily quests made from what I'm actually reading (from G.QUEST_V2 on):
   - reading: finish my portion (or catch up a late one) in the book that leads my Today; a page count when the
     portion is long or there's no plan
   - people: answer an open question, react to a friend's mark, cheer someone who is behind, congratulate someone
     who just finished a portion (rotating, seeded by me + the day; nobody I cheered lately, nobody cheered enough)
   - reflection: a mark (highlight, quote or a note on a line, «ليا بس» too) in today's portion, now and then my
     takeaway of the portion I finish today, a rating for a book I just finished; a question only for those who ask
   - an optional bonus (a focus session, or a portion and a half) for extra XP
   The day's set is picked once and kept in my private doc (the same on all my phones); one quest can be swapped
   a day. When the three are done the day is recorded on my member doc (questDays), which is what everyone's XP
   counts (game.js). Tapping a quest takes you to it.
   Owner, 2026-12-06: they are about no one book. They are still picked as above (older apps read them so), but say
   «خلّص ورد النهارده» / «اقرا ١٠ صفحات» / «ظلّل أو اكتب ملاحظة النهارده» / «علّق أو اتفاعل مع إضافة من صحابك» /
   «ردّ على سؤال من أسئلة الحلقة», and any book I read ticks them (`r0`/`a0`: how many of friends' marks I had
   reacted to, questions answered, when picked). A cheer, a takeaway, a rating and a heading keep their target.
   Round 43 («ب + ج»): only kinds older apps know are stored; new meaning sits in extra fields they ignore:
     wird/catch `any: 1` (any reading book's portion finished today ticks it) and `s0` (pages of the portion seen
     when it was picked: pages seen on earlier days don't tick it), read `s0` (pages of its book seen when picked),
     cheerU `why: 'done'` + `b`, `w` («بارك لـ…»), the set's `hist` (the last 7 days' kinds and targets per slot, so a
     slot doesn't repeat yesterday). Seen done (stays done if its target goes): `priv.questOk[day][slot] = key`,
     beside the set, merged path by path (a phone behind never writes an old set back with it). */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const Q = (A.Q = {});
  const SLOTS = ['read', 'people', 'think'];

  /* ---------- what there is to pick from ---------- */
  // circle books I read with the circle («اقرا معاهم»): a book I'm out of never makes a quest or a cheer
  const readingBooks = () => [...S.books.values()].filter((b) => (b.status || 'reading') === 'reading' && G.reads(b));
  const circleId = () => (A.P && A.P.circle && A.P.circle() && A.P.circle().id) || '';
  /* Books with a plan in this phone's Today order: the book picked on the card (`homeBook:<circle>`),
     then «اليوم»'s strip (V.homeBooks: «رتّب كتبك», else the portion due first). */
  function todayOrder(solo) {
    const reading = readingBooks();
    if (solo && !G.awayNow()) reading.push(...A.MyPlan.books().filter((b) => !(D.prog(b.id) || {}).finished));
    const ids = new Set(reading.map((b) => b.id));
    let list = (V.homeBooks ? V.homeBooks() : reading).filter((b) => ids.has(b.id));
    for (const b of reading) if (!list.includes(b)) list.push(b);
    const pick = U.store.get(`homeBook:${circleId()}`, '');
    const i = list.findIndex((b) => b.id === pick);
    if (i > 0) list = [list[i], ...list.slice(0, i), ...list.slice(i + 1)];
    return list;
  }
  const startedIn = (b, w) => {
    const p = D.prog(b.id);
    if (!p || !w) return false;
    return G.readIn(b, p, w.from, w.to, 'all') > 0; // pages read, never a page only opened (`last`)
  };
  /* My portion for today («القراية بتمشي على اللي بتقراه»). Each book's current portion, in Today's order, by tier:
       1. on time: today's portion (started, due today or later), or one ahead of the plan I already read in;
       2. behind: a late portion (or one from before I joined / skipped, read at my own pace);
       3. ahead of the plan and not started yet;
       4. a book resting after a «بداية جديدة» (round 36): its portion isn't asked for yet.
     So a late book never pins the quest while another book is read on time; the book on the Today card wins a tie. */
  function mainPortion(solo = true) {
    let best = null;
    for (const b of todayOrder(solo)) {
      const w = G.myCurrent(b);
      if (!w) continue;
      const rest = !!G.resting(b);
      const st = G.wirdStatus(b, w);
      // a book off today on its own (round 48) comes after the others: its portion isn't asked for today
      const offB = !rest && !G.offToday() && G.bookOffToday(b);
      const tier = rest ? 4 : offB ? 3.5 : st === 'now' || (st === 'soon' && startedIn(b, w)) ? 1 : st === 'soon' ? 3 : 2;
      if (!best || tier < best.tier) best = { b, w, rest, tier };
    }
    return best;
  }
  const dayGoal = () => {
    const g = G.goalOf(S.me);
    return g.on ? g.pages : 10;
  };
  const daysAgo = (iso, n) => !!iso && U.isoKey(iso) >= U.addDays(U.today(), -n);
  const repliedBy = (n, u) => V.noteReplies(n).some((r) => r.by === u);
  const likedBy = (n, u) => !!(n.likes && n.likes[u]);
  // any emoji counts (rx), the older like too, or a reply
  const reactedBy = (n, u) => likedBy(n, u) || !!(n.rx && n.rx[u]) || repliedBy(n, u);
  const inPortion = (n, mp) => !!mp && n.b === mp.b.id && n.page >= mp.w.from && n.page <= mp.w.to;
  const seenIn = (p, a, b) => G.readIn(null, p, a, b, 'app');
  // a portion quest: its pages read here or outside the app (prog.outP, round 44); page counts stay seen only
  const wirdIn = (p, a, b) => G.readIn(null, p, a, b, 'said');
  const bookSeen = (b) => seenIn(D.prog(b.id), 1, Math.max(1, +b.pages || 0, ...G.wirds(b).map((w) => w.to)));
  const longPortion = (w) => w.to - w.from + 1 > Math.max(25, dayGoal() * 2.5);

  function readQuest() {
    const mp = mainPortion();
    const gp = dayGoal();
    if (mp && mp.rest) return { k: 'read', n: gp }; // resting: some pages in any book if you like, no portion
    if (mp) {
      if (!longPortion(mp.w)) return { k: G.wirdStatus(mp.b, mp.w) === 'late' ? 'catch' : 'wird', b: mp.b.id, w: mp.w.id, any: 1, s0: wirdIn(D.prog(mp.b.id), mp.w.from, mp.w.to) }; // before I joined: not «الحق»
      return { k: 'read', n: gp, b: mp.b.id, w: mp.w.id, s0: bookSeen(mp.b) };
    }
    return { k: 'read', n: gp };
  }
  /* ---------- people ----------
     Up to 5 of each kind, seeded among them (pick): an open question; a friend's mark I haven't reacted to (in my
     portions first, then the last 14 days; a quiet circle: any of their marks in the books I read); someone behind;
     someone who finished a portion yesterday or today («بارك لـ…»). Never a mark past my reach («من غير حرق»): older
     apps open the note itself on a tap, words and all, so a target ahead would spoil it there. Nobody I cheered or
     reminded in the last 3 days, nobody two others already cheered today. */
  function peopleOptions() {
    const me = S.me;
    const t = U.today();
    const out = [];
    const mp = mainPortion(false);
    const books = readingBooks();
    const ids = new Set(books.map((b) => b.id));
    const cur = new Map(books.map((b) => [b.id, G.myCurrent(b)]));
    const hidden = (S.priv && S.priv.hidden) || {};
    const inMine = (n) => {
      const w = cur.get(n.b);
      return !!w && n.page >= w.from && n.page <= w.to;
    };
    const notes = [...S.notes.values()].filter((n) => ids.has(n.b) && n.by !== me && S.members.has(n.by) && !hidden[n.id] && n.kind !== 'take' && !(V.isSpoiler && V.isSpoiler(n)));
    const newest = (a, b) => String(b.at).localeCompare(String(a.at));
    // an open question: not answered by me yet; the ones in my portion first, then the least answered
    const qs = notes.filter((n) => n.kind === 'q' && daysAgo(n.at, 21) && !repliedBy(n, me));
    qs.sort((a, b) => (inPortion(b, mp) - inPortion(a, mp)) || V.noteReplies(a).length - V.noteReplies(b).length || newest(a, b));
    for (const n of qs.slice(0, 5)) out.push({ k: 'answer', nid: n.id, a0: answeredCount() });
    // a friend's mark
    const open = notes.filter((n) => n.kind !== 'q' && !reactedBy(n, me));
    let rx = open.filter(inMine).sort(newest);
    rx = rx.concat(open.filter((n) => !inMine(n) && daysAgo(n.at, 14)).sort(newest));
    if (!rx.length) rx = open.slice().sort(newest); // a quiet circle: any of their marks I can see in my books
    for (const n of rx.slice(0, 5)) out.push({ k: 'react', nid: n.id, r0: reactedCount() });
    // cheers
    const pokes = [...S.pokes.values()];
    const lately = (u) => pokes.some((p) => p.from === me && p.to === u && daysAgo(p.at, 2));
    const crowd = (u) => new Set(pokes.filter((p) => p.to === u && p.from !== me && p.kind === 'cheer' && U.isoKey(p.at) === t).map((p) => p.from)).size >= 2;
    const yd = U.addDays(t, -1);
    for (const u of D.memberIds()) {
      if (u === me || lately(u) || crowd(u)) continue;
      let late = 0;
      let fin = null;
      for (const b of books) {
        late += G.behind(b, u).late.length;
        const p = D.prog(b.id, u);
        for (const w of G.wirds(b)) {
          const d = p && p.done && p.done[w.id];
          const k = d ? U.isoKey(d) : '';
          if ((k === t || k === yd) && (!fin || d > fin.d)) fin = { b: b.id, w: w.id, d };
        }
      }
      if (late) out.push({ k: 'cheerU', u });
      if (fin) out.push({ k: 'cheerU', u, why: 'done', b: fin.b, w: fin.w });
    }
    return out;
  }
  /* The shelf item a rating quest is about. A circle book finished together shows on the shelf as 'tg-<book>' until
     rated; the rating saves it as an item of its own (`together`), so that one is it then. */
  const shelfItemOf = (x) => {
    if (!V.shelfItems) return null;
    const items = V.shelfItems(S.me);
    const bid = String(x.id || '').startsWith('tg-') ? String(x.id).slice(3) : null;
    return (bid && items.find((y) => y.together === bid && !y.virtual)) || items.find((y) => y.id === x.id) || null;
  };
  /* ---------- reflection ---------- */
  const myTake = (bid, wid) => [...S.notes.values()].some((n) => n.b === bid && n.kind === 'take' && n.wid === wid && n.by === S.me);
  // a shelf book finished lately: a full date in the last 30 days; a month («YYYY-MM», the Goodreads import and the
  // shelf form) only this month or last, and only when the item itself changed lately (an old import is not «just»)
  const finishedLately = (x) => {
    const f = String(x.finished || '');
    const at = x.updatedAt || x.at;
    // notes63 B9-2: a circle book I finished, shown with the circle's month: the day I finished it (my own item of it
    // keeps the day it was added, often months before)
    const pf = x.together && x.status === 'read' && (D.prog(x.together) || {}).finished;
    if (pf && f.slice(0, 7) === U.isoKey(pf).slice(0, 7)) return daysAgo(pf, 30);
    if (f.length > 7) return daysAgo(f, 30);
    if (f.length === 7) return f >= U.addDays(U.today(), -30).slice(0, 7) && daysAgo(at, 30);
    return !f && daysAgo(at, 30);
  };
  function thinkOptions(hist) {
    const me = S.me;
    const t = U.today();
    const h = hist || curHist();
    const out = [];
    const mp = mainPortion(false);
    // my takeaway: only of a portion finished today, at most twice in 7 days unless I wrote one in the last 14 days;
    // never preferred over the others
    const wrote = [...S.notes.values()].some((n) => n.by === me && n.kind === 'take' && daysAgo(n.at, 14));
    const takes = h.filter((x) => x.d >= U.addDays(t, -6) && x.d < t && x.k && x.k[2] === 'take').length;
    if (wrote || takes < 2) {
      const seen = new Set();
      const add = (b, w) => {
        if (seen.has(b.id + w.id) || myTake(b.id, w.id)) return;
        seen.add(b.id + w.id);
        out.push({ k: 'take', b: b.id, w: w.id });
      };
      for (const b of readingBooks()) {
        const p = D.prog(b.id);
        for (const w of G.wirds(b)) if (p && p.done && p.done[w.id] && U.isoKey(p.done[w.id]) === t) add(b, w);
      }
    }
    // a book I finished lately without a rating
    if (V.shelfItems) {
      const it = V.shelfItems(me).find((x) => x.status === 'read' && !(+x.rating > 0) && finishedLately(x));
      if (it) out.push({ k: 'rate', id: it.id });
    }
    // where: today's portion; a portion not due yet only when I'm already reading in it; a resting book never
    const where = !mp || mp.rest ? {} : G.wirdStatus(mp.b, mp.w) !== 'soon' || startedIn(mp.b, mp.w) ? { b: mp.b.id, w: mp.w.id } : { b: mp.b.id };
    out.push(Object.assign({ k: 'hlW' }, where));
    // a question: for those who ask (one in the last 30 days); for the others only what a swap gives
    const asks = [...S.notes.values()].some((n) => n.by === me && n.kind === 'q' && daysAgo(n.at, 30));
    out.push(Object.assign({ k: 'askW' }, where, asks ? {} : { alt: 1 }));
    // «الفهرس»: today's portion has no heading of its own yet (from the day this shipped: older apps can't show it)
    if (where.w && A.Hd && A.Hd.on() && t >= G.HEAD_Q && !A.Hd.cover(mp.b.id, mp.w).inside.length) out.push(Object.assign({ k: 'headW' }, where));
    return out;
  }
  function bonusQuest(r) {
    const mp = mainPortion(false);
    // a portion and a half of what the reading quest asks (its page count when the portion is long), none resting
    const base = mp && !mp.rest && !longPortion(mp.w) ? mp.w.to - mp.w.from + 1 : dayGoal();
    return r() < 0.5 ? { k: 'focus', m: 15 } : { k: 'more', n: Math.max(5, Math.ceil(base * 1.5)) };
  }
  const keyOf = (x) => [x.k, x.why || '', x.nid || x.u || x.id || x.w || ''].join(':');
  const kindOf = (x) => (x ? x.k + (x.why ? ':' + x.why : '') : '');
  const targetOf = (x) => (x ? x.nid || x.u || x.id || (x.b ? x.b + '/' + (x.w || '') : '') : '');
  /* People and reflection: a kind at random (seeded), then one of its targets; the rating keeps a small head start
     (a book just finished); `alt` ones (a question for someone who never asks) only when nothing else is left. */
  function pick(opts, r, not = []) {
    const free = opts.filter((x) => !not.includes(keyOf(x)));
    if (!free.length) return null;
    const main = free.filter((x) => !x.alt);
    const pool = main.length ? main : free;
    const rate = pool.find((x) => x.k === 'rate');
    let got;
    if (rate && r() < 0.4) got = rate;
    else {
      const kinds = [...new Set(pool.map(kindOf))];
      const k = kinds[Math.floor(r() * kinds.length)];
      const same = pool.filter((x) => kindOf(x) === k);
      got = same[Math.floor(r() * same.length)];
    }
    const o = Object.assign({}, got);
    delete o.alt;
    return o;
  }
  /* The last days' kinds and targets per slot (kept in the set, `hist`, newest first, 7 days at most). */
  const sum = (st) => ({ d: st.d, k: st.list.map(kindOf), t: st.list.map(targetOf) });
  function histFrom(prev, day) {
    if (!prev || !prev.d || prev.d > day) return [];
    const old = Array.isArray(prev.hist) ? prev.hist : [];
    if (prev.d === day) return old;
    const all = Array.isArray(prev.list) ? [sum(prev), ...old] : old;
    const out = [];
    for (const h of all) if (h && h.d && h.d < day && h.d >= U.addDays(day, -7) && !out.some((x) => x.d === h.d)) out.push(h);
    return out.slice(0, 7);
  }
  const curHist = () => histFrom(S.priv && S.priv.quests, U.today());
  /* No repeats: not yesterday's kind in this slot, nor a target of the last 3 days, when there's something else. */
  function fresh(opts, hist, i, day) {
    const y = hist.find((h) => h.d === U.addDays(day, -1));
    const yk = y && y.k ? y.k[i] : '';
    const yt = y && y.t ? y.t[i] : '';
    const recent = new Set(hist.filter((h) => h.d >= U.addDays(day, -3) && h.t).map((h) => h.t[i]).filter(Boolean));
    const stages = [(x) => kindOf(x) !== yk && !recent.has(targetOf(x)), (x) => kindOf(x) !== yk && targetOf(x) !== yt, (x) => targetOf(x) !== yt];
    for (const f of stages) {
      const o = opts.filter(f);
      if (o.some((x) => !x.alt)) return o;
    }
    return opts;
  }
  function generate(day) {
    const r = U.rng(U.hash(S.me + '|q2|' + day));
    const hist = histFrom(S.priv && S.priv.quests, day);
    return {
      d: day,
      swap: 0,
      list: [readQuest(), pick(fresh(peopleOptions(), hist, 1, day), r) || { k: 'talk' }, pick(fresh(thinkOptions(hist), hist, 2, day), r) || { k: 'hlW' }, Object.assign(bonusQuest(r), { bonus: 1 })],
      hist,
    };
  }

  /* ---------- the day's set: picked once, kept in my private doc ---------- */
  const ready = () => ['members', 'books', 'prog', 'notes', 'shelf', 'pokes', 'priv', 'heads', 'myBooks', 'myProg'].every((k) => S.loaded[k]);
  /* The set is saved only from fresh data: everything loaded, the first refresh from the server done and my private
     doc come from the server (D.privReady), so a phone opened on an old copy never saves a set picked from it, and a
     set another phone already saved today is used as it is. Before that the set shows without being saved. */
  let local = null; // the set picked (or swapped) here, until my private doc has it
  let saving = false; // the first set's save is on its way
  /* Saves the member didn't ask for (the day's first set, a done mark, a replacement, the chest): quiet (no «not
     saved» toast), never while offline, and after a failure not again for a while (15 s, doubling up to 5 min);
     back online tries at once. */
  let bgFail = 0;
  let bgWait = 0;
  const bgOk = () => D.canWrite() && navigator.onLine !== false && (!bgFail || Date.now() - bgFail >= bgWait);
  const bgDone = (ok) => {
    if (ok) bgFail = bgWait = 0;
    else {
      bgFail = Date.now();
      bgWait = Math.min(300000, bgWait ? bgWait * 2 : 15000);
      setTimeout(() => D.bump(), bgWait + 50); // a render to try again
    }
    return ok;
  };
  const bgWrite = (fn) => D.privUpdate(fn, { quiet: true }).then(() => bgDone(true), () => bgDone(false));
  /* Up to date: my private doc came from the server (D.privReady), and when the app came back to the screen after a
     while or the day changed, a catch-up from the server started after that has finished. Until then nothing about
     the day's quests is written: a phone left open overnight must not write its own new set over the one another
     phone picked this morning. */
  let needSync = 0;
  let hiddenAt = 0;
  let dayNow = '';
  const synced = () => !needSync || ((A.P && A.P.syncedAt) || 0) >= needSync;
  const current = () => D.privReady() && synced();
  let syncWait = 0;
  let syncT = 0;
  // retry: asked again by the timer: the moment it is wanted from stays (a slow catch-up still on its way counts)
  const behind = (retry) => {
    if (!retry) needSync = Date.now();
    if (A.P && A.P.resync) A.P.resync(); // a catch-up that starts after any running now
    // none finished (it failed, or this one was offline): ask again, 20 s doubling up to 5 min
    syncWait = retry ? Math.min(300000, syncWait * 2) : 20000;
    clearTimeout(syncT);
    syncT = setTimeout(() => !synced() && navigator.onLine !== false && behind(true), syncWait);
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 30000) behind();
  });
  window.addEventListener('naqra:synced', () => {
    if (!needSync || !synced()) return; // an older one finished: the newer one asked for is on its way
    clearTimeout(syncT);
    D.bump();
  });
  function saveFirst(st) {
    if (saving || !current() || !bgOk()) return;
    saving = true;
    bgWrite((cur) => (cur.quests && cur.quests.d === st.d && Array.isArray(cur.quests.list) ? null : Object.assign(cur, { quests: st }))).then(() => (saving = false));
  }
  window.addEventListener('online', () => {
    bgFail = bgWait = 0;
    if (needSync && !synced()) behind(); // still behind: a catch-up from now, with its own retries
    D.bump(); // platform.js catches up too (P.resync)
  });
  Q.state = () => {
    const day = U.today();
    if (dayNow && day !== dayNow) behind(); // a new day on a phone left open: catch up before picking
    dayNow = day;
    const kept = S.priv && S.priv.quests && S.priv.quests.d === day && Array.isArray(S.priv.quests.list) ? S.priv.quests : null;
    if (local && local.d !== day) local = null;
    if (local) {
      // a swap made here shows at once, before my private doc comes back with it
      if (kept && (local.swap || 0) <= (kept.swap || 0)) local = null; // the server has it (or another phone's set)
      else if (kept) return local;
      else {
        if (!local.swap) saveFirst(local); // the first set not saved yet: try again
        return local;
      }
    }
    if (kept) return kept;
    const st = generate(day);
    if (!ready() || !current()) return st; // not everything is here yet, or not from the server: pick for real once it is
    local = st;
    saveFirst(st);
    return st;
  };
  /* For tests: pick today's quests again from what there is now. */
  Q._reset = async () => {
    local = null;
    bgFail = bgWait = 0;
    if (D.canWrite()) await D.privUpdate((c) => Object.assign(c, { quests: null, questOk: null })).catch(() => {});
  };
  /* Swap a people or reflection quest for another (once a day). A swap that can't be saved is taken back (the swap is
     not used up) with the usual «not saved» message. */
  Q.swap = async (i) => {
    const st = Q.state();
    if (st.swap || !st.list[i] || i === 0 || st.list[i].bonus) return;
    if (!D.canWrite() || !current()) return D.notSaved(); // not up to date yet: a swap now could undo another phone's
    const r = U.rng(U.hash(S.me + '|swap|' + st.d));
    const cur = st.list[i];
    // another kind first (a different person or thing to do), the generic one only when there's nothing else
    const opts = i === 1 ? peopleOptions() : thinkOptions();
    const next = pick(opts.filter((x) => x.k !== cur.k), r) || pick(opts, r, [keyOf(cur)]) || (i === 1 && cur.k !== 'talk' ? { k: 'talk' } : null);
    if (!next) return U.toast(L('مفيش مهمة تانية النهارده', 'No other quest today', 'لا مهمة أخرى اليوم'));
    const list = st.list.slice();
    list[i] = next;
    const before = local;
    const mine = (local = Object.assign({}, st, { list, swap: 1 }));
    V.render();
    try {
      await D.privUpdate((c) => Object.assign(c, { quests: mine }));
    } catch (e) {
      if (local === mine) local = before && !before.swap ? before : null; // back to the set as it was
      V.render();
      D.notSaved(e);
    }
  };

  /* ---------- how far each one is ---------- */
  const today = () => U.today();
  const pagesToday = () => G.of(S.me).days[today()] || 0;
  const byDay = () => G.of(S.me).byDay[today()] || { talk: 0 };
  const madeToday = (fn) => [...S.notes.values()].some((n) => n.by === S.me && U.isoKey(n.at) === today() && fn(n));
  /* Every mark of mine made today: the circle's, «ليا بس» in a circle book (priv.notes), and in my private books
     (S.myNotes; not the ones brought in from Kindle or a backup). */
  const myMarksToday = (fn) => {
    const t = today();
    if (madeToday(fn)) return true;
    const pn = (S.priv && S.priv.notes) || {};
    for (const id in pn) if (pn[id] && U.isoKey(pn[id].at) === t && fn(pn[id])) return true;
    if (S.myNotes) for (const n of S.myNotes.values()) if (n && n.kind !== 'arch' && !n.via && U.isoKey(n.at) === t && fn(n)) return true;
    return false;
  };
  const isMark = (n) => !n.kind || n.kind === 'hl' || n.kind === 'quote' || n.kind === 'note';
  const portionOf = (x) => {
    const b = x.b && D.book(x.b);
    const w = b && x.w ? G.wirds(b).find((y) => y.id === x.w) : null;
    return { b, w };
  };
  // past the portion already (read elsewhere): my place; no portion: the last page read
  const resumeIn = (b, w) => G.openFor(b, w ? { w, mode: 'portion' } : { mode: 'plain' }).p;
  const wn = (w) => L.num(w.n);
  // the book a quest is about, on a short line of its own (`.q-bk`; inline after a « • » where one line is shown)
  const bookLine = (b) => (b && b.title ? `<small class="q-bk" dir="auto">${esc(b.title)}</small>` : '');
  // a portion of mine finished today in any book I read
  const privateDone = () => A.MyPlan.books().some((b) => A.MyPlan.doneToday(b));
  const doneToday = () => privateDone() || readingBooks().some((b) => {
    const p = D.prog(b.id);
    // a portion read before and only marked by itself today (V.autoDone's first pass) is not today's
    return !!p && !!p.done && Object.entries(p.done).some(([k, d]) => U.isoKey(d) === today() && G.autoOf(p, k) !== 'b');
  });
  const cheeredToday = (u) => [...S.pokes.values()].some((p) => p.from === S.me && p.to === u && p.kind === 'cheer' && p.why !== 'join' && U.isoKey(p.at) === today());
  /* The quests are about no one book (owner, 2026-12-06: all three came from the same book). Stored as before, so
     older apps still read them; here they say «خلّص ورد النهارده», «ظلّل أو اكتب ملاحظة النهارده», «علّق أو اتفاعل
     مع إضافة من صحابك», and anything in any book I read ticks them. A tap still goes somewhere: the book on Today's
     card, or the friend's mark picked this morning. */
  // «خلّص ورد النهارده»: a portion of mine finished today in any book I read. Its count follows the portion on Today's
  // card now (the one picked this morning when that card has none to ask); false: no portion to show (some pages)
  function anyWird(x, o) {
    const { b: b0, w: w0 } = portionOf(x);
    const picked = b0 && w0 && G.reads(b0) && !(D.isPrivate(b0.id) && G.awayNow()) ? { b: b0, w: w0 } : null;
    const mp = mainPortion();
    const now = mp && !mp.rest && !longPortion(mp.w) ? mp : picked;
    if (!now) return false;
    const p = D.prog(now.b.id);
    // the portion the card names (round 59: a late joiner reading in an earlier portion counts that one's pages)
    const cw = (now === mp && G.cardWird && G.cardWird(now.b, now.w)) || now.w;
    const seen = wirdIn(p, cw.from, cw.to);
    o.ic = 'scroll';
    o.need = cw.to - cw.from + 1;
    o.unit = 'p';
    // the portion picked this morning read through since then (pages read before today don't tick it)
    const pp = picked && D.prog(picked.b.id);
    const pickedRead = !!picked && wirdIn(pp, picked.w.from, picked.w.to) >= picked.w.to - picked.w.from + 1 && wirdIn(pp, picked.w.from, picked.w.to) > x.s0;
    let hint = '';
    if (doneToday() || pickedRead) o.have = o.need;
    else {
      o.have = Math.min(seen, o.need - 1);
      if (seen >= o.need) hint = L(' — قريته؟ علّم إنك خلّصته', ' — read it? Mark it done', ' — قرأته؟ علّم أنك أنهيته');
    }
    o.text = L('خلّص ورد النهارده', 'Finish a portion today', 'أنهِ وردًا اليوم') + hint;
    // Once a portion ticks this quest, don't label the next (possibly tomorrow's) one as done.
    if (D.isPrivate(now.b.id) && o.have < o.need) {
      o.book = now.b;
      o.text = L(`خلّص الورد ${wn(cw)}`, `Finish portion ${cw.n}`, `أنهِ الورد ${wn(cw)}`) + hint;
    }
    o.act = { read: now.b.id, p: resumeIn(now.b, now.w) };
    return true;
  }
  // friends' marks I reacted to or replied to, and their questions I answered: a quest ticks when one more is there
  // than when it was picked (`r0`, `a0`; reactions keep no time)
  const friendNotes = () => [...S.notes.values()].filter((n) => n.by !== S.me && S.members.has(n.by));
  const reactedCount = () => friendNotes().filter((n) => n.kind !== 'q' && reactedBy(n, S.me)).length;
  const answeredCount = () => friendNotes().filter((n) => n.kind === 'q' && repliedBy(n, S.me)).length;
  // where a tap on a reading or marking quest goes: the book on Today's card
  const todayAct = (solo = false) => {
    const mp = mainPortion(solo);
    return mp ? { read: mp.b.id, p: resumeIn(mp.b, mp.rest ? null : mp.w) } : { go: 'books' };
  };

  function evalQuest(x, i) {
    const o = { id: x.k, slot: SLOTS[i] || 'bonus', bonus: !!x.bonus, ic: 'target', need: 1, have: 0, text: '', act: null, i, book: null };
    switch (x.k) {
      case 'wird':
      case 'catch': {
        // a set of this version: any book's portion (owner, 2026-12-06: the quests are about no one book)
        if (x.any && x.s0 !== undefined) {
          if (!anyWird(x, o)) return evalQuest({ k: 'read', n: dayGoal() }, i);
          break;
        }
        const { b, w } = portionOf(x);
        // a book I stopped reading since this morning («اقرا معاهم»): some pages, not its portion (until it is
        // replaced, see Q.list)
        if (!b || !w || !G.reads(b)) return evalQuest({ k: 'read', n: dayGoal() }, i);
        const p = D.prog(b.id);
        // said as it stands now, not as it was picked this morning: a portion the plan moved on («بداية جديدة», round
        // 36) is no longer «الحق», it is today's portion
        const k = x.k === 'catch' && G.wirdStatus(b, w) !== 'late' ? 'wird' : x.k;
        o.ic = k === 'catch' ? 'bolt' : 'scroll';
        o.need = w.to - w.from + 1;
        o.unit = 'p'; // its count says «٢ من ٤ ص» (climb 52 r2)
        o.book = b;
        const mark = p && p.done && p.done[w.id];
        const seen = wirdIn(p, w.from, w.to);
        let hint = '';
        if (x.s0 === undefined) o.have = mark ? o.need : seen; // a set picked by an older app: as it was
        else if ((mark && U.isoKey(mark) === today()) || (x.any && doneToday())) o.have = o.need;
        // today's reading only: all its pages read, at least one of them today; read before today → «خلّصته»
        else if (seen >= o.need && seen > x.s0) o.have = o.need;
        else {
          o.have = Math.min(seen, o.need - 1);
          if (seen >= o.need) hint = L(' — قريته؟ علّم إنك خلّصته', ' — read it? Mark it done', ' — قرأته؟ علّم أنك أنهيته');
        }
        o.text = (k === 'catch'
          ? L(`الحق الورد ${wn(w)}`, `Catch up on portion ${w.n}`, `الحق بالورد ${wn(w)}`)
          : L(`خلّص الورد ${wn(w)}`, `Finish portion ${w.n}`, `أنهِ الورد ${wn(w)}`)) + hint; // climb 52: its pages are on Today's card
        o.act = { read: b.id, p: resumeIn(b, w) };
        break;
      }
      case 'read':
      case 'more': {
        // A plan can start after today's generic page quest was picked. Keep the saved set and its
        // earned tick across phones, but let today's private portion count on this phone immediately.
        if (x.k === 'read' && i === 0 && !x.b && pagesToday() < (x.n || dayGoal())) {
          const mp = mainPortion();
          if (mp && D.isPrivate(mp.b.id) && !longPortion(mp.w) && anyWird(x, o)) break;
          if (privateDone()) {
            o.have = o.need;
            o.text = L('خلّص ورد النهارده', 'Finish a portion today', 'أنهِ وردًا اليوم');
            break;
          }
        }
        o.ic = x.k === 'more' ? 'flame' : 'scroll';
        o.need = x.n || dayGoal();
        o.unit = 'p';
        // pages read today in any book (owner, 2026-12-06: no quest is about one book; a set picked by this app
        // before that named one, `b`/`s0`, reads the same way now)
        o.have = pagesToday();
        o.text = x.k === 'more'
          ? L(`ورد ونص: ${L.count(o.need, 'page')}`, `A portion and a half: ${o.need} pages`, `ورد ونصف: ${L.count(o.need, 'page')}`)
          : L(`اقرا ${L.count(o.need, 'page')}`, `Read ${o.need} pages`, `اقرأ ${L.count(o.need, 'page')}`);
        if (x.k === 'more') o.short = L('ورد ونص', 'A portion and a half', 'ورد ونصف'); // the quests sheet: the pages are its count
        o.act = todayAct(x.k === 'read');
        break;
      }
      case 'answer': {
        const n = S.notes.get(x.nid);
        o.ic = 'question';
        // any friend's question answered since it was picked (`a0`); a set without it: the one picked
        o.have = (x.a0 !== undefined && answeredCount() > x.a0) || (n && repliedBy(n, S.me)) ? 1 : 0;
        o.text = L('ردّ على سؤال من أسئلة الحلقة', 'Answer a question from the circle', 'أجب عن سؤال من أسئلة الحلقة');
        // a tap opens the one picked; gone: the news
        o.act = n ? { note: n.id } : { go: 'circle' };
        break;
      }
      case 'react': {
        const n = S.notes.get(x.nid);
        o.ic = 'heart';
        // any friend's mark reacted or replied to since it was picked (`r0`); a set without it: the one picked
        o.have = (x.r0 !== undefined && reactedCount() > x.r0) || (n && reactedBy(n, S.me)) ? 1 : 0;
        o.text = L('علّق أو اتفاعل مع إضافة من صحابك', "React or reply to a friend's mark", 'علّق أو تفاعل مع إضافة لأصدقائك');
        o.act = n ? { note: n.id } : { go: 'circle' };
        break;
      }
      case 'cheerU': {
        o.ic = 'cheer';
        // a cheer (a congratulation is one too); a reminder («تذكير») is not
        o.have = cheeredToday(x.u) ? 1 : 0;
        if (x.why === 'done') {
          const { b, w } = portionOf(x);
          o.book = b;
          o.text = w
            ? L(`بارك لـ⁨${esc(D.name(x.u))}⁩ على الورد ${wn(w)} 🎉`, `Congratulate <bdi>${esc(D.name(x.u))}</bdi> on portion ${w.n} 🎉`, `هنّئ ⁨${esc(D.name(x.u))}⁩ على إتمام الورد ${wn(w)} 🎉`)
            : L(`بارك لـ⁨${esc(D.name(x.u))}⁩ 🎉`, `Congratulate <bdi>${esc(D.name(x.u))}</bdi> 🎉`, `هنّئ ⁨${esc(D.name(x.u))}⁩ 🎉`);
          o.act = { cheer: x.u, why: 'done', b: x.b || '', w: x.w || '' };
          break;
        }
        // nothing gendered about a member (LANGUAGES.md): the portion is late, not «عنده»
        // nobody is behind any more (the plan moved on the same day, round 36): a plain cheer, still worth it
        const late = o.have || readingBooks().some((b) => G.behind(b, x.u).late.length);
        o.text = late
          ? L(`شجّع ⁨${esc(D.name(x.u))}⁩ على الورد المتأخر`, `Cheer on <bdi>${esc(D.name(x.u))}</bdi>, a portion behind`, `شجّع ⁨${esc(D.name(x.u))}⁩ على الورد المتأخر`)
          : L(`شجّع ⁨${esc(D.name(x.u))}⁩ على القراية`, `Cheer <bdi>${esc(D.name(x.u))}</bdi> on with the reading`, `شجّع ⁨${esc(D.name(x.u))}⁩ على القراءة`);
        o.act = { cheer: x.u };
        break;
      }
      case 'talk':
        // the last fallback of a quiet circle: one post or reply is enough
        o.ic = 'chat';
        o.have = byDay().talk || 0;
        o.text = L('شارك في النقاش أو ردّ على حد', 'Post or reply once in a discussion', 'شارك في النقاش أو ردّ على أحد');
        o.act = { go: 'circle', seg: 'chat' };
        break;
      case 'take': {
        const { b, w } = portionOf(x);
        o.ic = 'sparkle';
        o.have = b && w && myTake(b.id, w.id) ? 1 : 0;
        o.book = b;
        const p = b && D.prog(b.id);
        const fin = !!(w && p && p.done && p.done[w.id]);
        o.text = !w
          ? L('اكتب خلاصة ورد خلّصته', 'Write a takeaway', 'اكتب خلاصة ورد أنهيته')
          : fin || o.have
            ? L(`اكتب خلاصتك للورد ${wn(w)}`, `Write your takeaway of portion ${w.n}`, `اكتب خلاصتك للورد ${wn(w)}`)
            : L(`خلّص الورد ${wn(w)} واكتب خلاصتك`, `Finish portion ${w.n} and write your takeaway`, `أنهِ الورد ${wn(w)} واكتب خلاصتك`);
        o.act = b && w ? (fin ? { take: b.id, w: w.id } : { read: b.id, p: resumeIn(b, w) }) : null;
        break;
      }
      case 'rate': {
        const it = shelfItemOf(x);
        o.ic = 'shelf';
        o.have = it && +it.rating > 0 ? 1 : 0;
        o.text = it ? L(`قيّم «⁨${esc(it.title)}⁩» اللي خلّصته`, `Rate “${esc(it.title)}”, which you finished`, `قيّم «⁨${esc(it.title)}⁩» الذي أنهيته`) : L('قيّم كتاب خلّصته', 'Rate a book you finished', 'قيّم كتابًا أنهيته');
        o.act = it ? { shelf: it.id } : null;
        break;
      }
      case 'hlW':
      case 'askW': {
        o.ic = x.k === 'askW' ? 'question' : 'hl';
        // in any book I read (owner, 2026-12-06); a mark: a highlight, a quote or a note on a line, for the circle or
        // «ليا بس». `b`/`w` stay in the set for older apps, which still ask for that portion
        o.have = (x.k === 'askW' ? madeToday((n) => n.kind === 'q') : myMarksToday(isMark)) ? 1 : 0;
        o.text = x.k === 'askW'
          ? L('اكتب سؤال للنقاش عن اللي بتقراه', 'Ask the circle a question about your reading', 'اكتب سؤالًا للنقاش عمّا تقرؤه')
          : L('ظلّل أو اكتب ملاحظة النهارده', 'Highlight or note today', 'ظلّل أو اكتب ملاحظة اليوم');
        o.act = todayAct();
        break;
      }
      case 'headW': {
        const { b, w } = portionOf(x);
        o.ic = 'list';
        o.book = b;
        o.have = [...S.heads.values()].some((h) => h.by === S.me && U.isoKey(h.at) === today() && (!b || h.b === b.id) && (!w || (h.page >= w.from && h.page <= w.to))) ? 1 : 0;
        o.text = w ? L(`حط عنوان للفهرس في الورد ${wn(w)}`, `Add a heading to the contents in portion ${w.n}`, `أضف عنوانًا للفهرس في الورد ${wn(w)}`) : L('حط عنوان للفهرس في الكتاب اللي بتقراه', 'Add a heading to the contents of your book', 'أضف عنوانًا لفهرس الكتاب الذي تقرؤه');
        o.act = b ? { read: b.id, p: resumeIn(b, w) } : { go: 'books' };
        break;
      }
      case 'focus': {
        const f = (S.priv && S.priv.focus && S.priv.focus[today()]) || {};
        o.ic = 'clock';
        o.need = x.m || 15;
        o.unit = 'min';
        o.have = Math.floor((f.secs || 0) / 60);
        o.text = L(`قعدة تركيز ${L.count(o.need, 'minute')}`, `A ${o.need}-minute focus session`, `جلسة تركيز ${L.count(o.need, 'minute')}`);
        o.short = L('قعدة تركيز', 'Focus session', 'جلسة تركيز'); // the quests sheet: the minutes are its count

        const mp = mainPortion(false);
        o.act = mp ? { read: mp.b.id, p: resumeIn(mp.b, mp.w), focus: o.need } : { go: 'books' };
        break;
      }
    }
    o.done = o.have >= o.need;
    o.swappable = (i === 1 || i === 2) && !o.done;
    o.words = o.text; // the words alone (one line: the Today row, a toast)
    // climb 52: the book's name only when there is more than one book to tell apart (or the quest is about a book of
    // my own); with one book it was the same line under every quest
    if (o.book && (readingBooks().length > 1 || D.isPrivate(o.book.id))) o.text += bookLine(o.book);
    o.book = o.book ? o.book.title || '' : '';
    return o;
  }

  /* ---------- a quest whose target went ----------
     A question / note deleted (or made private, or hidden by me), its author or the cheered member gone from the
     circle, a shelf item, a book or portion gone, a book I left, the contents switched off: the quest is replaced by
     another of its slot, picked the same way, without using the swap; the new one is saved in my private doc
     (D.privUpdate) so every phone shows it. Only from fresh data (never from this phone's old copy). A quest seen
     done stays done (`priv.questOk`, and in memory here), whatever happens to its target later. */
  const loadedAll = () => ready() && D.fresh();
  function gone(x) {
    const book = x.b ? D.book(x.b) : null;
    const bookGone = !!x.b && (!book || !G.reads(book));
    const wGone = !!x.w && (!book || !G.wirds(book).some((w) => w.id === x.w));
    switch (x.k) {
      case 'wird':
      case 'catch':
        return !x.b || bookGone || wGone;
      case 'read':
        return bookGone;
      case 'answer':
      case 'react': {
        const n = S.notes.get(x.nid);
        const nb = n && n.b ? D.book(n.b) : null;
        return !n || !S.members.has(n.by) || !!(S.priv && S.priv.hidden && S.priv.hidden[n.id]) || (!!n.b && (!nb || !G.reads(nb)));
      }
      case 'cheerU':
        return !S.members.has(x.u) || (x.why === 'done' && (bookGone || wGone));
      case 'take':
        return bookGone || wGone || !x.b || !x.w;
      case 'rate':
        return !!V.shelfItems && !shelfItemOf(x);
      case 'hlW':
      case 'askW':
        return bookGone || wGone;
      case 'headW':
        return bookGone || wGone || !(A.Hd && A.Hd.on());
    }
    return false;
  }
  const fixes = new Map(); // `${day}|${i}|${key}` → {x: the replacement, saved}
  const seenDone = new Set(); // `${day}|${i}|${key}` seen done on this phone
  const stamped = new Set();
  function replacement(i, list, day) {
    if (i === 0) return readQuest();
    const r = U.rng(U.hash(S.me + '|fix|' + day + '|' + i + '|' + keyOf(list[i])));
    const not = list.map(keyOf);
    const opts = i === 1 ? peopleOptions() : thinkOptions();
    return pick(opts.filter((x) => !gone(x)), r, not) || (i === 1 ? { k: 'talk' } : { k: 'hlW' });
  }
  /* Write `fn(list) → list | null` into today's kept set, once the set is there. */
  const writeList = (day, fn) => {
    if (!current() || !bgOk()) return Promise.resolve(false);
    let did = false;
    return bgWrite((cur) => {
      const q = cur.quests;
      if (!q || q.d !== day || !Array.isArray(q.list)) return null;
      const list = fn(q.list.slice());
      if (!list) return null;
      did = true;
      return Object.assign(cur, { quests: Object.assign({}, q, { list }) });
    }).then((ok) => ok && did);
  };
  // which quest a slot holds, its book too (a replacement may differ only in the book: «سيب علامة» in another one)
  const slotKey = (x) => keyOf(x) + '|' + ((x && x.b) || '');
  // seen done on one of my phones (a key of its own beside the set; the old `ok: 1` inside it is read too)
  const okAt = (day, i, x) => !!x && (!!x.ok || (((S.priv && S.priv.questOk) || {})[day] || {})[i] === keyOf(x));
  function shownList(st) {
    const day = st.d;
    const rec = !!recorded(day);
    const can = loadedAll();
    return st.list.map((x, i) => {
      if (!x || x.bonus) return x;
      const id = `${day}|${i}|${slotKey(x)}`;
      const f = fixes.get(id);
      if (f) return f.x;
      if (!can || !current() || rec || okAt(day, i, x) || seenDone.has(`${day}|${i}|${keyOf(x)}`) || !gone(x)) return x; // seenDone: by keyOf
      const nx = replacement(i, st.list, day);
      fixes.set(id, { x: nx, saved: false, from: slotKey(x), i });
      return nx;
    });
  }
  function keep(st, shown, out) {
    const day = st.d;
    if (day !== today()) return;
    // replacements: into the kept set (once it is kept); then every phone has them
    for (const [id, f] of fixes) {
      if (f.saved || f.busy || !id.startsWith(day + '|')) continue;
      const kept = S.priv && S.priv.quests && S.priv.quests.d === day && S.priv.quests.list;
      if (!kept || !kept[f.i]) continue;
      if (slotKey(kept[f.i]) === slotKey(f.x)) {
        f.saved = true;
        continue;
      }
      if (slotKey(kept[f.i]) !== f.from) {
        f.saved = true; // the slot changed meanwhile (a swap): nothing to do
        continue;
      }
      f.busy = true;
      writeList(day, (list) => (list[f.i] && slotKey(list[f.i]) === f.from ? ((list[f.i] = Object.assign({}, f.x)), list) : null)).then((ok) => {
        f.busy = false;
        if (ok) f.saved = true;
      });
    }
    saveChest();
    // done ones stay done: remembered here, and in `priv.questOk` (before the day is recorded). Only the slot's own
    // key is written (path by path on the server), never the set.
    if (recorded(day)) return;
    out.forEach((o, i) => {
      const x = shown[i];
      if (!o.done || !x || x.bonus || okAt(day, i, x)) return;
      const k = keyOf(x);
      seenDone.add(`${day}|${i}|${k}`);
      const sid = `${day}|${i}|${k}`;
      const kept = S.priv && S.priv.quests && S.priv.quests.d === day && S.priv.quests.list;
      if (stamped.has(sid) || !kept || !kept[i] || keyOf(kept[i]) !== k || !current() || !bgOk()) return;
      stamped.add(sid);
      bgWrite((c) => {
        const mine = ((c.questOk || {})[day]) || {};
        if (mine[i] === k) return null;
        return Object.assign(c, { questOk: { [day]: Object.assign({}, mine, { [i]: k }) } }); // other days go
      }).then((ok) => ok || stamped.delete(sid));
    });
  }

  /* ---------- the API the screens use ---------- */
  Q.list = () => {
    const st = Q.state();
    const shown = shownList(st);
    const rec = !!recHere(st.d);
    const out = shown.map((x, i) => {
      const o = evalQuest(x, i);
      // seen done here or on another phone (`ok`), or the day already recorded: it stays done
      if (!o.done && !x.bonus && (okAt(st.d, i, x) || rec || seenDone.has(`${st.d}|${i}|${keyOf(x)}`))) {
        o.have = o.need;
        o.done = true;
        o.swappable = false;
      }
      return o;
    });
    try {
      keep(st, shown, out);
    } catch (e) {}
    return out;
  };
  /* For tests: forget the replacements and done ones too when the day's set is picked again. */
  const reset0 = Q._reset;
  Q._reset = async () => {
    fixes.clear();
    seenDone.clear();
    stamped.clear();
    return reset0();
  };
  /* For tests: what each slot could be now, a day's pick, and forgetting this phone's replacements / done ones. */
  Q._t = {
    mainPortion,
    readQuest,
    peopleOptions,
    thinkOptions,
    generate,
    forget: () => (fixes.clear(), seenDone.clear(), stamped.clear()),
  };
  /* Which quest each slot shows (a replacement is another one; a done mark doesn't change it). */
  Q.keys = () => shownList(Q.state()).map((x) => (x ? slotKey(x) : ''));
  Q.canSwap = () => !Q.state().swap;
  Q.core = () => Q.list().filter((x) => !x.bonus);
  Q.bonus = () => Q.list().find((x) => x.bonus) || null;
  const recorded = (day = today()) => ((S.members.get(S.me) || {}).questDays || {})[day];
  /* notes73 r8: the day's record is mine in every circle (its XP and its chest too), its three quests are the circle's
     they were done in ({b, c: circle}; none from an older app: this one's). In another circle nothing is ticked that
     nobody did: Q.elsewhere() names where, and the chest, not opened yet, opens there as well. */
  const recHere = (day = today()) => {
    const r = recorded(day);
    return r && (!r.c || r.c === G.xcHere()) ? r : null;
  };
  Q.elsewhere = (day = today()) => {
    const r = recorded(day);
    if (!r || recHere(day)) return null;
    return { name: ((A.CIRCLES || []).find((c) => G.xcKey(c.id) === r.c) || {}).name || '' };
  };
  /* The three done: record the day (and the bonus) on my member doc, which is what counts for XP. */
  Q.sync = () => {
    if (!D.canWrite() || !ready() || today() < G.QUEST_V2) return;
    const core = Q.core();
    const bonus = Q.bonus();
    if (!core.every((x) => x.done)) return;
    const rec = recorded();
    const b = bonus && bonus.done ? 1 : 0;
    if (rec && (rec.b || !b || !recHere())) return;
    if (recording || !current() || !bgOk()) return; // only from up-to-date data (not a set not saved yet) // on its way, or failed lately (quiet, tried again later like the other saves)
    const day = today();
    recording = true;
    D.updateMe((m) => {
      const all = Object.assign({}, m.questDays || {});
      if (all[day] && all[day].c && all[day].c !== G.xcHere()) return {}; // done in another circle meanwhile
      const had = all[day] || {};
      all[day] = Object.assign({}, had, b || had.b ? { b: 1 } : {}, { c: G.xcHere() }); // no `b: 0`: it would take back a bonus another phone wrote meanwhile
      // keep about a year of days
      const keys = Object.keys(all).sort();
      while (keys.length > 400) delete all[keys.shift()];
      return { questDays: all };
    }, { quiet: true }).then(
      () => bgDone(true),
      () => bgDone(false),
    ).then(() => (recording = false));
  };
  let recording = false; // the day's record on its way
  /* What today's chest holds (shown when it opens). */
  Q.chest = () => {
    const day = today();
    const s = G.of(S.me);
    const bonus = Q.bonus();
    // today's full day may not be on my member doc yet (Q.sync is still on its way, or offline): count it anyway,
    // so the fifth day's chest is the big one
    const wk = (s.questWeek || 0) + (!recorded() && day >= G.QUEST_V2 && Q.core().every((x) => x.done) ? 1 : 0);
    const reward = day >= G.QUEST_V2 ? G.chestReward(S.me, day) : 'wisdom';
    const big = wk === G.bigChestDays(); // today was the fifth full day this week
    const bigFz = big && day >= G.FREEZE_V3; // the big chest's own freeze (notes73 r5)
    const held = s.freezes + (reward === 'fz' ? 1 : 0); // the day's chest first, as game.js counts
    return {
      reward,
      // from G.CHEST_V2 a freeze while I hold two already is +15 XP (game.js decides, so every phone agrees)
      // (not on my member doc yet: the two I hold now)
      fzXp: reward === 'fz' && day >= G.CHEST_V2 && (recorded() ? !!(s.fzXp && s.fzXp.has(day)) : s.freezes >= 2),
      bonus: Q.elsewhere() ? !!recorded().b : !!(bonus && bonus.done),
      week: wk,
      big,
      bigFz,
      bigFzXp: bigFz && (recorded() ? !!(s.fzBigXp && s.fzBigXp.has(day)) : held >= 2),
    };
  };
  /* Opened once on all my phones (round 43): the day goes in my private doc (`priv.chestSeen`; the private doc is
     the circle's own, so it is the day itself). `chest:<me>` in this phone's store is still read and written for
     older apps; it isn't per circle, so this app also notes the circle it was for (`chestC:<me>`) and reads
     the old mark only for that circle (or when an older app wrote it, with no circle). */
  const cid = () => (A.P && A.P.circle && A.P.circle() && A.P.circle().id) || '';
  Q.chestOpened = (day = today()) => {
    if (S.priv && S.priv.chestSeen === day) return true;
    if ((S.members.get(S.me) || {}).chestDay === day) return true; // opened in another circle of mine (notes73 r8)
    if (U.store.get('chest:' + S.me, '') !== day) return false;
    const c = U.store.get('chestC:' + S.me, null);
    return !c || c === cid();
  };
  Q.openChest = () => {
    const day = today();
    if (A.Use) A.Use.hit('chest.open');
    U.store.set('chest:' + S.me, day);
    U.store.set('chestC:' + S.me, cid());
    U.store.set('chestP:' + S.me, cid() + '|' + day); // to save in my private doc, until it is there
    saveChest();
  };
  let chestBusy = false;
  function saveChest() {
    const day = today();
    let pend = U.store.get('chestP:' + S.me, '');
    if (!pend && S.priv && S.priv.chestSeen === day && (S.members.get(S.me) || {}).chestDay !== day && D.canWrite()) U.store.set('chestP:' + S.me, (pend = cid() + '|' + day));
    if (!pend || chestBusy) return; // while our own save is on its way, chestSeen here may be only its copy
    const mark = () => D.updateMe(() => ({ chestDay: day }), { quiet: true });
    if (!pend.endsWith('|' + day)) return void U.store.set('chestP:' + S.me, '');
    if (!current() || !bgOk()) return;
    // opened in another circle, or in this one by an app from before: the day itself goes on my profile
    if (pend !== cid() + '|' + day || (S.priv && S.priv.chestSeen === day)) {
      chestBusy = true;
      return void mark().then(() => U.store.set('chestP:' + S.me, ''), () => {}).then(() => (chestBusy = false));
    }
    chestBusy = true;
    bgWrite((c) => (c.chestSeen === day ? null : Object.assign(c, { chestSeen: day }))).then((ok) => {
      chestBusy = false;
      if (ok) mark().then(() => U.store.set('chestP:' + S.me, ''), () => {});
    });
  }

  /* Tapping a quest takes you to it. */
  V.actions['quest-go'] = async (a) => {
    const x = Q.list()[+a.dataset.i];
    if (!x || !x.act) return;
    const t = x.act;
    if (t.read) {
      await A.R.open(t.read, { page: t.p, wird: true });
      // the focus sheet at the quest's own length, once the reader is up (a slow phone takes a moment)
      if (t.focus && A.R.focusOpen) {
        let n = 0;
        const go = () => (A.R.isOpen && A.R.isOpen() ? A.R.focusOpen(+t.focus || 15) : n++ < 20 && setTimeout(go, 150));
        setTimeout(go, 600);
      }
    } else if (t.note) V.openNote(t.note);
    else if (t.cheer) V.poke(t.cheer, 'cheer', t.why === 'done' ? { why: 'done', b: t.b, wid: t.w } : {});
    else if (t.take) V.writeTake(t.take, t.w);
    else if (t.shelf) {
      const it = V.shelfItems(S.me).find((y) => y.id === t.shelf);
      if (it) V.shelfDetail(S.me, it);
    } else if (t.go) V.go(t.go, t.seg ? { seg: t.seg } : {});
  };
  V.actions['quest-swap'] = (a) => (A.Use && A.Use.hit('quest.swap'), Q.swap(+a.dataset.i));

  G.myQuests = () => Q.core();
  const oldText = G.questText;
  G.questText = (q) => q.text || oldText(q);
})();
