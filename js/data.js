/* Shared state: capabilities, live subscriptions, writes, people. */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;

  const S = (A.S = {
    phase: 'loading', // loading | nodb | ready
    db: null,
    user: null,
    assets: null,
    room: null,
    downloads: null,
    sample: null,
    me: null, // my id
    meInfo: null,
    canWrite: null, // true/false/null(unknown)
    canEdit: false,
    isOwner: false,
    readOnly: false,
    loaded: {}, // which collections delivered their first snapshot
    circle: null,
    members: new Map(),
    books: new Map(),
    prog: new Map(),
    notes: new Map(),
    msgs: [],
    shelf: new Map(),
    proposals: new Map(),
    pokes: new Map(),
    reacts: new Map(), // emoji reactions on a line of a page: id → {b, page, y, e, by, at}
    throws: new Map(), // things thrown at friends (play.js): id → {by, to, it, at}
    offs: new Map(), // days off set or taken back (offdays.js): id → {by, add, date | wd, at}
    evrx: new Map(), // reactions to «خلّص الورد/الكتاب» in the news (rx.js): id → {k, e, by, at}
    heads: new Map(), // «الفهرس»: headings put in books while reading (heads.js): id → {b, page, y, l, t, by, at}
    myHeads: new Map(), // the same in my private books: data/users/<me>/my/heads
    gone: new Map(), // removed books: just their portions, so the XP earned on them stays
    myBooks: new Map(), // «مكتبتي الخاصة»: books only I can see (data/users/<me>/my/books)
    myProg: new Map(), // my progress in them (data/users/<me>/my/prog), never in the circle's prog
    myNotes: new Map(), // notes brought in from a file (Kindle, a backup), only mine: data/users/<me>/my/notes (export.js)
    myInk: new Map(), // «قلم»: my own ink, one doc per book and page: data/users/<me>/my/ink/<book>~<page> (ink.js)
    ink: new Map(), // «قلم» pages shared with the circle: col 'ink', id <uid>~<book>~<page> (ink.js)
    pics: new Map(), // pictures of circle books, one doc per picture: col 'pics' (pics.js)
    myPics: new Map(), // «صوري»: my private books' pictures, data/users/<me>/my/pics (pics.js)
    sessions: new Map(), // «جلسة الكتاب»: a book's meetings, col 'sessions' (session.js)
    asks: new Map(), // requests from members to the admins, col 'asks' (asks.js)
    priv: null,
    pageReviews: null,
    peers: [],
    profiles: {},
    ver: 0,
  });

  const D = (A.D = {});
  const subs = new Set();
  let raf = 0;
  D.onChange = (fn) => subs.add(fn);
  let onlyMsgs;
  let bumps = 0;
  /* S.ver raised by hand, outside D.bump (a test that changes data in place, or a rule's date): XP and levels are
     worked out again (game.js keys them on their inputs, not on every bump; notes67 n68 xs). */
  D.manualVer = () => S.ver - bumps;
  D.bump = (key) => {
    S.ver++;
    bumps++;
    onlyMsgs = key === 'msgs' && (!raf || onlyMsgs);
    if (raf) return;
    raf = requestAnimationFrame(() => {
      const messages = onlyMsgs;
      raf = 0;
      for (const fn of subs) {
        try {
          fn(messages);
        } catch (e) {
          console.error(e);
        }
      }
    });
  };

  /* True once the first refresh from the server has finished (platform.js P.fresh): before it, what shows may be the
     copy cached on this phone. One-time steps that write from what they read wait for it; the change it brings
     runs D.onChange again even when nothing differed. */
  D.fresh = () => !(A.P && A.P.fresh) || A.P.fresh();
  /* A phone that has caught up and is online: steps that write marks from what they read (an older copy could rewrite
     marks made on another device) run only then. */
  D.settled = () => D.fresh() && navigator.onLine !== false;
  window.addEventListener('naqra:fresh', () => D.bump());
  /* Waits (up to ms) for the first refresh to land: true once fresh. For writes that replace a whole list of the circle
     (pins, days off): from a cached copy they would drop another admin's newer item (notes67 bug climb). */
  D.whenFresh = (ms = 6000) =>
    D.fresh()
      ? Promise.resolve(true)
      : new Promise((r) => {
          const h = () => (clearTimeout(t), window.removeEventListener('naqra:fresh', h), r(true));
          const t = setTimeout(() => (window.removeEventListener('naqra:fresh', h), r(D.fresh())), ms);
          window.addEventListener('naqra:fresh', h);
        });
  D.notFreshToast = () => U.toast(L('ثانية لحد ما التطبيق يحدّث، وجرّب تاني', 'One moment while the app catches up, then try again', 'لحظة حتى يتحدّث التطبيق، ثم جرّب مرة أخرى'), 'warn');

  /* ---------- boot ---------- */
  D.init = async () => {
    const C = window.claude;
    const use = (n) => (C && C.use ? C.use(n).catch(() => null) : Promise.resolve(null));
    const [db, user, assets, room, downloads, sample] = await Promise.all(
      ['db', 'user', 'assets', 'room', 'downloads', 'sample'].map(use)
    );
    Object.assign(S, { db, user, assets, room, downloads, sample });
    if (user) {
      try {
        S.meInfo = await user.me();
        S.me = S.meInfo.id;
        S.isOwner = !!S.meInfo.isOwner;
        S.canEdit = !!S.meInfo.canEdit;
        S.canWrite = await user.can('data.write');
      } catch (e) {}
    }
    if (!db || !S.me) {
      S.phase = 'nodb';
      D.bump();
      return;
    }
    if (S.canWrite === false) S.readOnly = true;
    subscribeAll();
    if (room) initRoom(room);
    replayNow();
    S.phase = 'ready';
    D.bump();
  };

  function listen(query, key, onSnap) {
    try {
      query.onSnapshot(
        (snap) => {
          // QUIET: nothing on screen changed (see quietMembers); the data is taken, nothing is drawn again
          const quiet = onSnap(snap) === QUIET && S.loaded[key];
          S.loaded[key] = true;
          if (quiet) return;
          D.bump(key);
          D.resolvePeople();
        },
        (err) => {
          console.warn('snapshot', key, err);
          S.loaded[key] = true;
          D.bump();
        }
      );
    } catch (e) {
      console.warn('listen', key, e);
      S.loaded[key] = true;
    }
  }
  const toMap = (snap) => {
    const m = new Map();
    for (const d of snap.docs) m.set(d.id, Object.assign({ id: d.id }, d.data()));
    return m;
  };
  // the row key wins over an `id` in the data (pictures and messages: a delete goes by the id shown)
  const toMapKey = (snap) => {
    const m = new Map();
    for (const d of snap.docs) m.set(d.id, Object.assign({}, d.data(), { id: d.id }));
    return m;
  };

  const QUIET = {};
  /* Keys of a member's doc that no screen draws: `streakSnap` (streak.js) is read only by the owner's dashboard, on
     the server. A friend's first page or message of the day changes their streak and so rewrites it; drawing every
     phone's screen again for that undid «اليوم»'s light update for messages (notes67 n68 xs). A members update that
     changed only these keys is taken without a draw. */
  const UNDRAWN = new Set(['streakSnap']);
  const drawn = (m) => JSON.stringify(m, (k, v) => (UNDRAWN.has(k) ? undefined : v));
  function quietMembers(prev, next) {
    if (!prev || prev.size !== next.size) return false;
    for (const [id, m] of next) {
      const o = prev.get(id);
      if (!o || drawn(o) !== drawn(m)) return false;
    }
    return true;
  }

  function subscribeAll() {
    const db = S.db;
    listen(db.doc('meta/circle'), 'circle', (s) => (S.circle = s.exists ? s.data() : null));
    listen(db.collection('members'), 'members', (s) => {
      const prev = S.members;
      S.members = toMap(s);
      return quietMembers(prev, S.members) ? QUIET : undefined;
    });
    listen(db.collection('books'), 'books', (s) => (S.books = toMap(s)));
    listen(db.collection('prog'), 'prog', (s) => (S.prog = toMap(s)));
    listen(db.collection('notes'), 'notes', (s) => (S.notes = toMap(s)));
    // Everything is synced to the device anyway; the limits only keep memory bounded. XP, streaks and badges are
    // worked out from these, so they must hold the whole history of a circle, not just recent weeks.
    listen(db.collection('msgs').orderBy('at', 'desc').limit(20000), 'msgs', (s) => {
      S.msgs = s.docs.map((d) => Object.assign({}, d.data(), { id: d.id })).reverse();
    });
    listen(db.collection('shelf'), 'shelf', (s) => (S.shelf = toMap(s)));
    listen(db.collection('proposals'), 'proposals', (s) => (S.proposals = toMap(s)));
    listen(db.collection('gone'), 'gone', (s) => (S.gone = toMap(s)));
    listen(db.collection('pokes').orderBy('at', 'desc').limit(20000), 'pokes', (s) => (S.pokes = toMap(s)));
    listen(db.collection('reacts'), 'reacts', (s) => (S.reacts = toMap(s)));
    listen(db.collection('throws').orderBy('at', 'desc').limit(5000), 'throws', (s) => (S.throws = toMap(s)));
    listen(db.collection('offs'), 'offs', (s) => (S.offs = toMap(s))); // days off set or taken back (offdays.js)
    listen(db.collection('evrx'), 'evrx', (s) => (S.evrx = toMap(s))); // reactions to news events (rx.js)
    listen(db.collection('heads'), 'heads', (s) => (S.heads = toMap(s))); // «الفهرس» (heads.js)
    listen(db.collection('ink'), 'ink', (s) => (S.ink = toMap(s))); // «قلم» shared with the circle (ink.js)
    listen(db.collection('pics'), 'pics', (s) => (S.pics = toMapKey(s))); // pictures in «المجلس» (pics.js)
    listen(db.collection('sessions'), 'sessions', (s) => (S.sessions = toMap(s))); // «جلسة الكتاب» (session.js)
    listen(db.collection('asks'), 'asks', (s) => (S.asks = toMap(s))); // requests to the admins (asks.js)
    listen(db.collection(`data/users/${S.me}/my/pics`), 'myPics', (s) => (S.myPics = toMap(s))); // «صوري»: a private book's pictures
    listen(db.doc(`data/users/${S.me}/priv`), 'priv', (s) => {
      S.priv = s.exists ? s.data() : null;
      privSnap = true;
    });
    listen(db.doc(`data/users/${S.me}/pageReviews`), 'pageReviews', (s) => {
      S.pageReviews = s.exists ? s.data() : {};
    });
    listen(db.collection(`data/users/${S.me}/my/books`), 'myBooks', (s) => {
      S.myBooks = toMap(s);
      // cid: the circle it lives in (platform.js, P.homeOf); not part of the doc, so never saved with it
      if (A.P.homeOf) for (const [id, b] of S.myBooks) Object.defineProperty(b, 'cid', { get: () => A.P.homeOf(id) });
    });
    listen(db.collection(`data/users/${S.me}/my/prog`), 'myProg', (s) => (S.myProg = toMap(s)));
    listen(db.collection(`data/users/${S.me}/my/notes`), 'myNotes', (s) => (S.myNotes = toMap(s)));
    listen(db.collection(`data/users/${S.me}/my/heads`), 'myHeads', (s) => (S.myHeads = toMap(s)));
    listen(db.collection(`data/users/${S.me}/my/ink`), 'myInk', (s) => (S.myInk = toMap(s))); // «قلم» (ink.js)
  }

  let privSnap = false; // my private doc's listener delivered at least once (D.privReady)

  /* ---------- writes (one at a time per document) ---------- */
  const chains = new Map();
  let warnedRO = false;
  function queue(path, fn, quiet) {
    const prev = chains.get(path) || Promise.resolve();
    const next = prev.catch(() => {}).then(fn);
    chains.set(path, next);
    next
      .finally(() => {
        if (chains.get(path) === next) chains.delete(path);
      })
      .catch(() => {}); // the caller gets the error below; this copy must not be an unhandled rejection
    return next.catch((e) => {
      if (A.Err) A.Err.save(e, path); // counted by its codes and collection only (errlog.js)
      if (quiet) console.warn('background write failed', e); // a save the member didn't ask for: no toast
      else handleWriteError(e);
      throw e;
    });
  }
  function handleWriteError(e) {
    const code = e && e.code;
    console.warn('write failed', e);
    if (code === 'refused') return; // a rule the server keeps (the nudge limit): the caller says it in words
    if (code === 'invalid_argument' && (S.canWrite === false || S.canWrite == null)) {
      S.readOnly = true;
      D.bump();
      if (!warnedRO) {
        warnedRO = true;
        U.toast(L('مقدرتش أحفظ. يمكن اتشلت من الحلقة — جرّب تفتح التطبيق تاني.', "Couldn't save. You may have been removed from the circle — try reopening the app.", 'تعذّر الحفظ. ربما لم تعد عضوًا في الحلقة — جرّب فتح التطبيق من جديد.'), 'warn');
      }
    } else if (code === 'invalid_argument') {
      U.toast(L('مقدرتش أحفظ — يمكن التعديل ده مش مسموح لك.', "Couldn't save — you may not be allowed to make this change.", 'تعذّر الحفظ — ربما هذا التعديل غير مسموح لك.'), 'warn');
    } else if (code === 'too_large') {
      U.toast(L('الكلام ده أطول من اللي ينفع يتحفظ في مكان واحد. قسّمه على جزئين — اللي كتبته محفوظ كمسودة.', "That's too long to save in one place. Split it in two — what you wrote is kept as a draft.", 'هذا النص أطول مما يمكن حفظه في مكان واحد. قسّمه إلى جزأين — ما كتبته محفوظ كمسودة.'), 'warn');
    } else if (code === 'quota_exceeded') {
      U.toast(L('المساحة المتاحة للحلقة خلصت. امسحوا حاجات قديمة وجرّبوا تاني', 'The circle is out of space. Delete some old items and try again', 'نفدت المساحة المتاحة للحلقة. احذفوا بعض العناصر القديمة وحاولوا مجددًا'), 'warn');
    } else if (code === 'resource_exhausted') {
      U.toast(L('براحة شوية… جرّب تاني بعد ثواني', 'Too fast — try again in a few seconds', 'مهلًا… حاول مجددًا بعد بضع ثوان'), 'warn');
    } else {
      // every lost save says so: a copy of the toast already showing only keeps it up longer (U.toast), so a burst
      // of failures still shows it once
      U.toast(D.lostText(), 'warn');
    }
  }
  // Safety net: nothing about a private book goes into the circle's shared notes or messages.
  const leaks = (path, body) => /^(notes|msgs|pics|sessions)\//.test(path) && body && D.isPrivate(body.b);
  /* My profile and the circle's settings are merged on the server: only what changed against the copy the caller
     built from (S.members / S.circle now) goes out, so an old copy on this phone never erases what another device
     or admin wrote (see writeMerge in platform.js). */
  const isPlain = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  // whole: top-level keys that go as one value when they changed (never mixed key by key with another device's copy)
  const changes = (base, body, whole) => {
    const drop = [];
    const walk = (a, b, pre) => {
      const out = {};
      for (const k of Object.keys(b)) {
        const v = b[k];
        if (v === undefined) continue;
        if (isPlain(v) && isPlain(a[k]) && !(whole && !pre.length && whole.includes(k))) {
          const sub = walk(a[k], v, pre.concat(k));
          if (Object.keys(sub).length) out[k] = sub;
        } else if (JSON.stringify(v) !== JSON.stringify(a[k])) out[k] = v;
      }
      for (const k of Object.keys(a)) if (a[k] !== undefined && (!(k in b) || b[k] === undefined)) drop.push(pre.concat(k));
      return out;
    };
    const patch = walk(isPlain(base) ? base : {}, isPlain(body) ? body : {}, []);
    return { patch, drop, none: !Object.keys(patch).length && !drop.length };
  };
  const mergeBase = (path) => (path === 'meta/circle' ? S.circle || {} : S.me && path === `members/${S.me}` ? S.members.get(S.me) || {} : null);
  const noId = (o) => {
    const c = Object.assign({}, o);
    delete c.id;
    return c;
  };
  /* In my private doc the day's quests ({d, list, swap}) are one set: a phone writes the set it shows, whole, never a
     mix of its swap with another day's set. */
  const PRIV_WHOLE = ['quests'];
  const privPath = () => `data/users/${S.me}/priv`;
  // body: what to write; with add (counters), body leaves them as in base and full is the whole row with them
  const mergeWrite = (path, base, body, add, full) => {
    const ref = S.db.doc(path);
    if (!ref.merge) return ref.set(noId(full || body));
    const c = changes(noId(base), noId(body), S.me && path === privPath() ? PRIV_WHOLE : null);
    const plus = add && Object.keys(add).length ? add : null;
    // a private doc of mine takes the whole doc too, written when the server has none yet
    return c.none && !plus ? null : ref.merge(c.patch, c.drop, plus, noId(full || body));
  };
  D.set = (path, body, options) => {
    if (leaks(path, body)) return Promise.reject(Object.assign(new Error('private book'), { code: 'invalid_argument' }));
    const base = mergeBase(path);
    return queue(path, () => (base ? mergeWrite(path, base, body) : S.db.doc(path).set(body, options)));
  };
  D.update = (path, patch) => queue(path, () => S.db.doc(path).update(patch));
  D.del = (path, at) => queue(path, () => S.db.doc(path).delete(at));
  /* Many new documents at once (an import), in batches: entries = [[path, body], …]. */
  D.setMany = (entries, onProg) => {
    if (entries.some(([p, b]) => leaks(p, b))) return Promise.reject(Object.assign(new Error('private book'), { code: 'invalid_argument' }));
    const go = S.db.setMany
      ? S.db.setMany(entries, onProg)
      : (async () => {
          for (let i = 0; i < entries.length; i++) {
            await S.db.doc(entries[i][0]).set(entries[i][1]);
            if (onProg) onProg((i + 1) / entries.length);
          }
        })();
    return go.catch((e) => {
      handleWriteError(e);
      throw e;
    });
  };
  D.canWrite = () => !!S.db && !S.readOnly;

  /* ---------- lookups ---------- */
  D.progKey = (b, u) => `${b}~${u}`;
  /* Private books («مكتبتي الخاصة») have ids starting with "my-"; their details and my progress in them live in
     my private document tree, so the circle never sees the book, its file, its notes or how far I got. */
  D.isPrivate = (b) => typeof b === 'string' && b.startsWith('my-');
  D.myBookPath = (b) => `data/users/${S.me}/my/books/${b}`;
  const myProgPath = (b) => `data/users/${S.me}/my/prog/${b}`;
  D.myNotePath = (id) => `data/users/${S.me}/my/notes/${id}`;
  /* A book by id: the circle's, or one of mine. */
  D.book = (id) => (id && (S.books.get(id) || S.myBooks.get(id))) || null;
  D.prog = (b, u = S.me) => (D.isPrivate(b) ? (u === S.me && S.myProg.get(b)) || null : S.prog.get(D.progKey(b, u)) || null);
  /* How far I've got in a book: the furthest page read, my place, the end of portions I marked done, the page
     on screen if the book is open; all of it once I finished the book. Others' notes past this stay hidden
     («من غير حرق»). Another member's (`u`): the same, without the open book, which is only on my phone. */
  D.reach = (b, u = S.me) => {
    const p = D.prog(b, u);
    let r = 0;
    if (p) {
      if (p.finished) return Infinity;
      r = p.last || 0;
      for (const x of (p.seen || []).concat(p.outP || [])) r = Math.max(r, x[1]); // read outside the app too (round 44)
      const book = S.books.get(b);
      if (book && p.done && A.G) for (const w of A.G.wirds(book)) if (p.done[w.id]) r = Math.max(r, w.to);
    }
    if (u === S.me && A.R && A.R.isOpen && A.R.isOpen() && A.R.bookId() === b) r = Math.max(r, A.R.current().page);
    return r;
  };
  D.bookProgs = (b) => [...S.prog.values()].filter((p) => p.b === b);
  D.joined = () => !!(S.me && S.members.has(S.me));
  D.memberIds = () =>
    [...S.members.values()].sort((a, b) => String(a.joinedAt).localeCompare(String(b.joinedAt))).map((m) => m.id);

  D.name = (uid) => {
    if (!uid) return L('حد', 'Someone', 'شخص ما');
    const m = S.members.get(uid);
    const p = S.profiles[uid];
    return (m && m.nick) || (p && p.name) || L('قارئ', 'Reader');
  };
  D.color = (uid) => {
    const p = S.profiles[uid];
    if (p && p.color) return p.color;
    return U.SPINES[U.hash(uid || '') % U.SPINES.length][0];
  };
  /* A circle member's mark as shown: their character, or the chick (A.Play.DEFAULT) for one with no character yet
     (no mark, or a plain mark from before characters). On screen only: their profile is never written for it.
     '' for someone who isn't a member (they keep the letter). */
  D.mark = (uid) => {
    const m = uid && S.members.get(uid);
    if (!m) return '';
    const e = m.emoji || '';
    const P = A.Play;
    if (!P) return e;
    return P.isChar(e) ? e : P.DEFAULT;
  };
  D.avatar = (uid, size = 'md') => {
    const p = S.profiles[uid];
    const n = D.name(uid);
    const col = D.color(uid);
    const m = S.members.get(uid);
    const mk = D.mark(uid);
    if (mk) return `<span class="av av-${size}" style="--c:${U.esc(col)}" title="${U.esc(n)}"><span class="av-emo">${U.esc(mk)}</span></span>`;
    if (p && p.avatarUrl && !(m && m.nick && !p.name)) {
      return `<span class="av av-${size}" style="--c:${U.esc(col)}" title="${U.esc(n)}"><img src="${U.esc(p.avatarUrl)}" alt=""></span>`;
    }
    const ch = Array.from(n.trim())[0] || '؟';
    return `<span class="av av-${size}" style="--c:${U.esc(col)}" title="${U.esc(n)}"><span class="av-ch">${U.esc(ch)}</span></span>`;
  };

  /* A note's author: a note brought in from a backup may carry the name of someone from another circle
     (`from`); it is kept only in my own notes and shown with a letter, never matched to a member. */
  D.authorName = (n) => (n && n.from ? String(n.from) : D.name(n && n.by));
  D.authorAvatar = (n, size = 'md') => {
    if (!n || !n.from) return D.avatar(n && n.by, size);
    const nm = String(n.from);
    const col = `hsl(${U.hash(nm) % 360} 45% 52%)`;
    return `<span class="av av-${size}" style="--c:${col}" title="${U.esc(nm)}"><span class="av-ch">${U.esc(Array.from(nm.trim())[0] || '؟')}</span></span>`;
  };

  let lastIds = '';
  D.resolvePeople = async () => {
    if (!S.user) return;
    const ids = new Set(S.members.keys());
    if (S.me) ids.add(S.me);
    for (const n of S.notes.values()) n.by && ids.add(n.by);
    for (const m of S.msgs) m.by && ids.add(m.by);
    for (const p of S.peers) p.by && ids.add(p.by);
    const list = [...ids].sort();
    const key = list.join(',');
    try {
      const res = await S.user.profiles(list);
      let changed = key !== lastIds;
      for (const id of list) {
        const a = S.profiles[id];
        const b = res[id];
        if (!a || !b || a.name !== b.name || a.avatarUrl !== b.avatarUrl) changed = true;
      }
      lastIds = key;
      if (changed) {
        S.profiles = Object.assign({}, S.profiles, res);
        D.bump();
      }
    } catch (e) {}
  };

  /* ---------- room presence: who is reading right now ---------- */
  function initRoom(room) {
    try {
      let t = 0, last = 0, sig = null;
      room.onPeers(
        (ch) => {
          S.peers = ch.peers.slice();
          window.dispatchEvent(new Event('naqra:peers'));
          // someone typing in a thread (presence key ty) only draws its line in place, never the whole screen
          A.V && A.V.paintTyping && A.V.paintTyping();
          const s = JSON.stringify(S.peers.map((p) => {
            const rest = Object.assign({}, p.presence);
            delete rest.ty;
            return [p.peer, p.by, rest];
          }));
          if (s === sig) return;
          sig = s;
          const wait = Math.max(0, 1500 - (Date.now() - last));
          clearTimeout(t);
          t = setTimeout(() => {
            last = Date.now();
            D.bump();
          }, wait);
        },
        () => {}
      );
      room.presence({ uid: S.me, at: 'home' }).catch(() => {});
    } catch (e) {}
  }
  let lastPresence = '';
  D.presence = (patch) => {
    if (!S.room) return;
    if (patch && D.isPrivate(patch.b)) patch = Object.assign({}, patch, { b: null, p: null }); // a private book is never announced
    if (patch && 'b' in patch) {
      patch = { ...patch, buddy: patch.b ? true : null };
    }
    const k = JSON.stringify(patch);
    if (k === lastPresence) return;
    lastPresence = k;
    S.room.presence(Object.assign({ uid: S.me }, patch)).catch(() => {});
  };
  /* Unique people (not tabs) currently reading, optionally in one book. */
  D.readingNow = (bookId) => {
    const seen = new Map();
    for (const p of S.peers) {
      const uid = p.by || (p.presence && p.presence.uid);
      if (!uid || !p.presence || !p.presence.b || D.isPrivate(p.presence.b)) continue;
      if (bookId && p.presence.b !== bookId) continue;
      if (p.isMe) continue;
      seen.set(uid, { uid, b: p.presence.b, p: p.presence.p });
    }
    return [...seen.values()];
  };
  D.onlineIds = () => {
    const s = new Set();
    for (const p of S.peers) {
      const uid = p.by || (p.presence && p.presence.uid);
      if (uid && !p.isMe) s.add(uid);
    }
    return s;
  };

  /* ---------- domain writes ---------- */
  D.join = async (nick, emoji) => {
    const t = U.nowIso();
    const existing = S.members.get(S.me);
    const body = Object.assign({ days: {}, goal: {} }, existing || {}, { nick: nick.trim().slice(0, 40), joinedAt: (existing && existing.joinedAt) || t });
    if (emoji) body.emoji = emoji;
    delete body.id;
    await D.set(`members/${S.me}`, body);
    if (!S.circle && S.loaded.circle && (S.isOwner || S.canEdit)) {
      await D.set('meta/circle', { name: L('حلقة القراءة', 'Reading Circle'), motto: '', weeklyGoal: 300, createdAt: t, by: S.me });
    }
  };

  /* Read-modify-write computed inside the per-document queue, so it always starts from our latest write.
     My private doc (data/users/<me>/priv) is merged on the server: only what fn changed against S.priv as it is now
     (the copy fn builds from) goes out, dropped keys as paths (my_doc_merge, see writeMyDoc in platform.js). So a phone
     that has not caught up never erases private notes, bookmarks, «وقفت هنا» or quests another device wrote. */
  D.mutate = (path, fn, o) =>
    queue(
      path,
      () => {
        const base = path === privPath() ? S.priv || {} : null; // frozen: fn can only build a new copy from it
        const body = fn();
        if (!body) return null;
        return base ? mergeWrite(path, base, body) : S.db.doc(path).set(body);
      },
      !!(o && o.quiet),
    );

  /* New pages read today, and seconds spent reading. */
  // pp: how many of the n were logged in a paper book (notes67 bug climb): kept per day in `pdays` beside `days`, so
  // the reading speed (seconds a page) counts only pages read with a clock running
  D.addPagesToday = async (n, secs = 0, day, batch, pp = 0) => {
    if ((!n && !secs) || !S.members.has(S.me) || !D.canWrite()) return false;
    const path = `members/${S.me}`;
    // the pages and seconds go as counters to add to, so pages read on another device the same day add up
    return queue(path, () => {
      const m = S.members.get(S.me);
      if (!m) return false;
      const k = day || U.today(); // the day the pages were read, also when saved later
      const body = Object.assign({}, m, { lastActive: m.lastActive && m.lastActive > k ? m.lastActive : k });
      if (n) body.days = Object.assign({}, m.days, { [k]: Math.max(0, ((m.days && m.days[k]) || 0) + n) }); // n < 0: pages un-counted
      if (secs) body.secs = Object.assign({}, m.secs, { [k]: ((m.secs && m.secs[k]) || 0) + Math.round(secs) });
      if (pp) body.pdays = Object.assign({}, m.pdays, { [k]: Math.max(0, ((m.pdays && m.pdays[k]) || 0) + pp) });
      const add = {};
      if (batch) add.batch = batch; // profile_merge credits this outbox entry once, even if its reply was lost
      if (n) add.days = { [k]: n };
      if (secs) add.secs = { [k]: Math.round(secs) };
      if (pp) add.pdays = { [k]: pp };
      return mergeWrite(path, m, Object.assign({}, body, { days: m.days, secs: m.secs, pdays: m.pdays }), add, body);
    });
  };

  /* patch may be a function (cur) => patch.
     Only what changed against the copy the patch was built from goes out, and the server merges it into the doc as
     it is now (prog_merge, see writeProg in platform.js): page ranges (`seen`, `doneP`, `outP` = read outside the
     app, round 44; the server merges any range key the same way) as pages added and pages
     taken away, the rest key by key (a key removed here, e.g. an un-marked portion, is dropped there). So a phone
     that has not caught up never erases pages or marks another device saved. */
  const RANGE_KEYS = ['seen', 'doneP', 'outP'];
  // outside pages by the day they were recorded (`outP@2026-12-03`, round 44), and the pages read in the app first
  // counted on a day (`seen@2026-12-15`, notes67: exactly the pages that added to that day's `days`): ranges too, so
  // two devices add up
  const dayKey = (k) => k.startsWith('outP@') || k.startsWith('seen@');
  const rangeKeys = (a, b) => [...new Set(RANGE_KEYS.concat(Object.keys(a || {}), Object.keys(b || {}).filter(dayKey)))].filter((k) => RANGE_KEYS.includes(k) || dayKey(k));
  const rangesMinus = (a, b) => (Array.isArray(b) ? b : []).reduce((r, x) => U.rangesRemove(r, x[0], x[1]), U.rangesAdd(Array.isArray(a) ? a : [], []));
  const progPath = (bookId) => (D.isPrivate(bookId) ? myProgPath(bookId) : `prog/${D.progKey(bookId, S.me)}`);
  D.saveProg = async (bookId, patch, reading) => {
    if (!D.canWrite()) return;
    const path = progPath(bookId);
    await queue(path, () => progWrite(S.db.doc(path), bookId, D.prog(bookId), patch, reading));
  };
  // ref: the doc in the circle it is written to; have: that same doc as it is now (null: none yet)
  const progWrite = (ref, bookId, have, patch, reading) => {
    const cur = have || { b: bookId, u: S.me, seen: [], done: {}, last: 1, joined: U.nowIso() };
    const p = typeof patch === 'function' ? patch(cur) : patch;
    if (!p) return null;
    const body = Object.assign({}, cur, p, { b: bookId, u: S.me, updatedAt: U.nowIso() });
    // `last` moved forward: when (round 59). `updatedAt` changes on every write (a mark, «وقفت هنا», a day's
    // seconds); G.place asks whether reading moved past a place put by hand after it was put. The reader moves
    // `last` forward only by reading or my hand; older apps don't write it (their `last` alone never moves a hand
    // place; they still write the place itself).
    // Reading sent from the outbox carries the time it was read (`patch.lastAt`), not the time it was sent.
    // `patch.lastRead`: `last` brought down to where I read from a place by hand it was dragged past (the reader's
    // `down`): that is reading too, so it is stamped though `last` went down.
    const lastAt = (+body.last || 0) > (+cur.last || 0) || p.lastRead ? (p.lastAt && p.lastAt < body.updatedAt ? p.lastAt : body.updatedAt) : cur.lastAt;
    if (lastAt) body.lastAt = lastAt;
    else delete body.lastAt;
    delete body.lastRead;
    delete body.id;
    if (!ref.mergeProg) return ref.set(body);
    const base = noId(cur);
    const ranges = {};
    const keys = rangeKeys(base, body);
    const rest = (o) => {
      const c = Object.assign({}, o);
      for (const k of keys) if (Array.isArray(c[k])) delete c[k];
      return c;
    };
    for (const k of keys) {
      if (!Array.isArray(body[k]) && !Array.isArray(base[k])) continue;
      const add = rangesMinus(body[k], base[k]);
      const del = rangesMinus(base[k], body[k]);
      if (add.length || del.length) ranges[k] = { add, del };
    }
    const c = changes(rest(base), rest(body));
    // b and u always go (the owner guard reads u); updatedAt changed anyway
    return ref.mergeProg(Object.assign(c.patch, { b: bookId, u: S.me }), c.drop, ranges, body, reading);
  };

  /* Reading waits on this device from before the first request until both writes have been acknowledged, even
     after the book is closed: {b, seen: pages for the book's progress, last, n: pages for today's count, secs, day}.
     n < 0: pages taken off that day's count («شيل من المقروء»), sent with the entry's id as its batch (taken once). */
  /* One box per circle, `outbox:<circle>`: the circle its reading is saved in. Reading in a book of mine from another
     circle goes in that circle's box (D.outboxKey(book)): leaving that circle moves it with the book (auth.js). Every box of a
     circle I'm in goes out from whichever circle is open (notes73 r8). */
  const cOpen = () => (A.P && A.P.circle && A.P.circle() && A.P.circle().id) || '';
  const homeOf = (b) => (D.isPrivate(b) && A.P && A.P.homeOf ? A.P.homeOf(b) : cOpen());
  const boxKey = (cid) => 'outbox:' + cid;
  const obxKey = (b) => boxKey(homeOf(b));
  D.outboxKey = obxKey;
  // the boxes that may go out now: the open circle's, and the others once the server said I'm in them
  const boxes = () => [cOpen(), ...(A.P && A.P.elseFresh && A.P.elseFresh() ? A.P.circleIds().slice(1).filter((c) => U.store.get(boxKey(c), []).length) : [])];
  const anyWaiting = () => boxes().some((c) => U.store.get(boxKey(c), []).length);
  /* What waits that is about the books shown now: the open circle's box, and my own books' from the others. */
  D.outboxList = () =>
    (A.P && A.P.circleIds ? A.P.circleIds() : [cOpen()]).flatMap((c) => (U.store.get(boxKey(c), []) || []).filter((e) => e && (D.isPrivate(e.b) ? homeOf(e.b) === c : c === cOpen())));
  /* Everything waiting, in any circle's box (a sitting's pages, wherever they were read: exp-stage.js). */
  D.outboxAll = () => (A.P && A.P.circleIds ? A.P.circleIds() : [cOpen()]).flatMap((c) => U.store.get(boxKey(c), []) || []).filter(Boolean);
  /* A long time offline: entries of the same book and day fold into one (sending them together does the same:
     pages joined, the furthest place, counts and seconds added), so nothing is ever dropped. */
  // A deduction («شيل من المقروء», n < 0, notes67 bug climb r6) stays an entry of its own: folded into reading it would
  // add up into a count that hides it, and its pages are already off the book's progress.
  const obxFold = (list) => {
    const by = new Map();
    for (const e of list) {
      const k = (e.n || 0) < 0 ? 'x|' + e.id : e.b + '|' + e.day + '|' + (e.creditV || 0) + '|' + (e.pp ? 'paper' : 'screen');
      const m = by.get(k);
      if (!m) by.set(k, Object.assign({}, e, { seen: [...(e.seen || [])] }));
      else {
        for (const p of e.seen || []) if (!m.seen.includes(p)) m.seen.push(p);
        m.last = e.mv && e.last ? e.last : Math.max(m.last || 0, e.last || 0); // a move by hand: as it is
        if (e.mv) m.mv = 1;
        if (e.mv && e.last) for (const f of ['dn', 'la']) { if (e[f]) m[f] = e[f]; else delete m[f]; } // that move's times
        if (e.at && ((e.seen && e.seen.length) || e.last)) m.at = e.at; // the newest reading in it (not a time-only save)
        m.n = (m.n || 0) + (e.n || 0);
        m.secs = (m.secs || 0) + (e.secs || 0);
        if (e.pp) m.pp = (m.pp || 0) + e.pp; // notes67 K: paper pages
        if (e.pq) m.pq = (m.pq || 0) + e.pq;
      }
    }
    return [...by.values()];
  };
  D.outboxAdd = (e) => {
    if (!e || (!(e.seen && e.seen.length) && !e.n && !e.secs && !e.last)) return;
    const key = obxKey(e.b);
    let list = U.store.get(key, []);
    const day = U.today();
    // no pages (a place, reading time): joined to the one of this book and day waiting, not one more every save
    // (the first may be on its way: left as it is); the newer place wins
    const noPages = (x) => x && !(x.seen && x.seen.length) && !x.n;
    const at = noPages(e) ? list.findIndex((x, i) => i > 0 && x.b === e.b && x.day === day && noPages(x)) : -1;
    if (at > 0) {
      const m = list.splice(at, 1)[0];
      const kept = !e.last && !!m.last; // the place kept is the older entry's: so is its time
      e = Object.assign({}, e, { secs: (m.secs || 0) + (e.secs || 0), last: e.last || m.last || 0 });
      if (kept && m.at) e.at = m.at;
      if (e.mv || (!e.last && m.mv)) e.mv = 1;
      else delete e.mv;
      // the move kept is the older entry's: so are its place's time (`dn`) and its own time for `lastAt` (`la`)
      if (kept) for (const f of ['dn', 'la']) { if (m[f]) e[f] = m[f]; else delete e[f]; }
    }
    // A pre-upgrade entry could already have committed progress without its counter. Keep its original two-step protocol.
    list.push(Object.assign({ day, at: U.nowIso(), id: D.newId(), creditV: window.NAQRA_LEGACY_READING ? 0 : 1 }, e)); // `at`: G.place, reading after a place put by hand (round 59)
    if (list.length > 300) list = [list[0], ...obxFold(list.slice(1))]; // the first may be on its way: left as it is
    U.store.set(key, list);
    syncNotice();
  };
  let noticeTimer;
  function syncNotice() {
    clearTimeout(noticeTimer);
    const age = 25000;
    // only what this phone will send: a read-only phone or one out of the circle would keep the note up for good
    const entries = S.me && D.canWrite() && D.joined() ? D.outboxList().filter((e) => e.last || e.n || e.seen?.length) : [];
    const wait = Math.min(...entries.map((e) => (Date.parse(e.at) || 0) + age - Date.now()));
    let el = document.getElementById('reading-sync');
    if (wait > 0) {
      el?.remove();
      if (Number.isFinite(wait)) noticeTimer = setTimeout(syncNotice, Math.min(age, wait));
      return;
    }
    if (!el) {
      el = document.createElement('div');
      el.id = 'reading-sync';
      el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.textContent = L('قرايتك محفوظة هنا · مستنيين المزامنة', 'Saved here · waiting to sync', 'قراءتك محفوظة هنا · بانتظار المزامنة');
  }
  window.addEventListener('storage', (e) => { if (e.key?.includes('outbox:')) syncNotice(); });
  window.addEventListener('online', syncNotice);
  document.addEventListener('DOMContentLoaded', () => {
    let account;
    (A.V.after ||= []).push(() => {
      const key = S.me + ':' + cOpen();
      if (key !== account) { account = key; syncNotice(); }
    });
  });
  /* Pages waiting in the open circle's outbox, or in the one under `key` (Auth.waiting counts every circle's). */
  D.outboxCount = (key) => (U.store.get(key || obxKey(), []) || []).reduce((t, e) => t + Math.max(e.n || 0, (e.seen && e.seen.length) || 0), 0);
  // deductions waiting there («شيل من المقروء», n < 0: no pages, so outboxCount leaves them out; sign-out asks)
  D.outboxCuts = (key) => (U.store.get(key || obxKey(), []) || []).filter((e) => e && (e.n || 0) < 0).length;
  D.outboxHas = (b, p) => U.store.get(obxKey(b), []).some((e) => e.b === b && e.seen && e.seen.includes(p));
  D.outboxSeen = (b) => new Set(U.store.get(obxKey(b), []).flatMap((e) => (e.b === b && e.seen) || [])); // a book's pages waiting here
  // the furthest page of a book waiting here, only from entries saved after `since` (ISO; '' = all; an entry from
  // before round 59 has no time and counts only for '')
  D.outboxTo = (b, since = '') => U.store.get(obxKey(b), []).reduce((m, e) => (e.b === b && e.seen && (!since || String(e.at || '') > since) ? Math.max(m, ...e.seen, 0) : m), 0);
  /* Where reading goes on once what waits here is sent: `last` (prog.last) taken through the book's entries in order,
     the way sendOutbox will (a move by hand as it is, back too; else the furthest). G.place reads it on every draw,
     so the box is parsed again only when its text changed (nearly always empty). */
  const obxMemos = new Map(); // box -> {raw, by}
  D.outboxLast = (b, last) => {
    const key = obxKey(b);
    let raw = null;
    try {
      raw = localStorage.getItem('qs:' + key);
    } catch (e) {}
    if (!raw || raw === '[]') return last;
    let memo = obxMemos.get(key);
    if (!memo || raw !== memo.raw) {
      const by = new Map();
      let list = [];
      try {
        list = JSON.parse(raw) || [];
      } catch (e) {}
      for (const e of list) if (e && e.last) (by.get(e.b) || by.set(e.b, []).get(e.b)).push([e.last, !!e.mv]);
      obxMemos.set(key, (memo = { raw, by }));
    }
    for (const [l, mv] of memo.by.get(b) || []) last = mv ? l : Math.max(last || 0, l);
    return last;
  };
  // a paper book's pages by day (`prog.pp`): this day's count grows by n, days older than a week go
  const paperDays = (pp, day, n) => {
    const k = day || U.today();
    const from = U.addDays(U.today(), -7);
    const out = {};
    for (const [d, v] of Object.entries(pp || {})) if (d >= from) out[d] = v;
    out[k] = (out[k] || 0) + n;
    return out;
  };
  let obxRun = null, obxMore = false;
  const obxAsked = new Map(); // paper entry id → when a catch-up was asked for it
  /* Pages of a circle book sent from another circle today: that circle, opened later today, still takes them as read just
     now (V.autoDone's full points), as it did when its box waited for it. {d: day, b: {book: ranges}} */
  const nowKey = (cid) => `readNow:${S.me}:${cid}`;
  const keepNow = (cid, e) => {
    const was = U.store.get(nowKey(cid), null);
    const by = was && was.d === U.today() ? was.b : {};
    by[e.b] = U.rangesAdd(by[e.b] || [], e.seen);
    U.store.set(nowKey(cid), { d: U.today(), b: by });
  };
  function replayNow() {
    const was = U.store.get(nowKey(cOpen()), null);
    if (!was) return;
    if (was.d !== U.today()) return void U.store.del(nowKey(cOpen()));
    for (const [b, rs] of Object.entries(was.b || {})) for (const [a, z] of rs) A.V.readNow(b, Array.from({ length: z - a + 1 }, (_, i) => a + i));
  }
  /* One circle's box, first entry first; an entry goes once its progress and its day's count are both on the server (the
     count with the entry's id as its receipt). The same steps for every circle: only where the book's progress is read
     from differs. The book shows from the box's circle: this phone's copy, as always. It doesn't (a circle book of another
     circle; a personal book that shows from its other copy): the server's doc, read right before the write. */
  async function sendBox(cid) {
    const key = boxKey(cid);
    const here = () => cid === cOpen();
    const shows = (b) => (D.isPrivate(b) ? homeOf(b) === cid : here());
    const out = () => !D.canWrite() || !D.joined() || !(here() || A.P.circleIds().includes(cid));
    let list = U.store.get(key, []);
    while (list.length && !out()) {
      const e = list[0];
      if (!e.id) { // an entry left by an older tab
        e.id = D.newId();
        U.store.set(key, list);
      }
      // a paper book's pages are a running total («وصلت لص ٦٠»): sent only from a phone that has caught up, so pages
      // another phone already counted come off below (notes67 bug climb); it waits for the next flush
      const mine = shows(e.b);
      if (e.pp && mine && !(here() ? D.fresh() : A.P.elseFresh())) return;
      // …and from a catch-up that started after the log was made: «fresh» stays true all session, so a log made offline
      // (or before the catch-up on coming back) would be checked against the old copy and marked `ck` (notes67 bug
      // climb r3). It waits; one catch-up is asked for (again after 30 s at most) and 'naqra:synced' sends it.
      if (e.pp && mine && !e.ck && e.at && (navigator.onLine === false || ((here() ? A.P && A.P.syncedAt : A.P.elseAt()) || 0) < Date.parse(e.at))) {
        if (navigator.onLine !== false && A.P && A.P.resync && !(obxAsked.get(e.id) > Date.now() - 30000)) {
          obxAsked.set(e.id, Date.now());
          if (here()) A.P.resync();
          else A.P.refreshElse(true);
        }
        return;
      }
      // pages of a paper book counted already (another phone, a restore) come off once, before its first send (`ck`):
      // a retry after a lost answer finds its own pages on the server and must keep them (notes67 bug climb r2)
      if (e.pp && !e.ck && e.seen && e.seen.length) {
        const c0 = D.prog(e.b) || {}; // with the pages of both copies of a book in two circles
        const c1 = (!mine && (await A.P.readIn(progPath(e.b), cid))) || {};
        const has = (p) => U.rangesHas(c0.seen, p) || U.rangesHas(c1.seen, p);
        const had = e.seen.filter(has).length;
        if (had) {
          e.seen = e.seen.filter((p) => !has(p));
          e.n = Math.max(0, (e.n || 0) - had);
          e.pp = Math.max(0, e.pp - had);
        }
        e.ck = 1;
        U.store.set(key, list);
      }
      // pages, or only a place (a «وقفت هنا» offline with no page read in the app)
      if ((e.seen && e.seen.length) || e.last) {
        // read on this phone today: "now" for V.autoDone even when sent before it looks (full points)
        if (e.seen && e.seen.length && (!e.day || e.day >= U.today())) {
          if (!mine && !D.isPrivate(e.b)) keepNow(cid, e);
          else if (A.V && A.V.readNow) A.V.readNow(e.b, e.seen);
        }
        // a move by hand (mv) is kept as it is, back too; otherwise the furthest. `dn`: `last` brought down to where I
        // read from a dragged place by hand (round 59), as a move only while nothing moved `last` on after that place
        // (`lastAt` newer than `dn`), and stamped as reading. `la`: a hand move's own time for `lastAt`
        const patch = (c) => {
          const seen = U.rangesAdd(c.seen, e.seen || []);
          // Keep the last week of paper counts on progress for older clients and backups.
          // the pages that add to the day's count (`n`), by book (notes67, G.pagesBreak): `seen@<day>`
          const sk = 'seen@' + (e.day || U.today());
          // only pages not yet in that day's `seen@`: a retry after a lost answer finds its own there (notes67 bug climb r3)
          const ppN = e.pp ? Math.min(e.pp, (e.seen || []).filter((p) => !U.rangesHas(c[sk], p)).length) : 0;
          const pp = e.pp ? { pp: paperDays(c.pp, e.day, ppN) } : {};
          const sd = e.n > 0 && e.seen && e.seen.length ? { [sk]: U.rangesAdd(c[sk], e.seen) } : {};
          const at = e.la || e.at;
          if (at && c.lastAt > at) return Object.assign({ seen }, pp, sd); // old reading still counts, but cannot move a newer place
          const dn = !!e.dn && !(String(c.lastAt || '') > e.dn);
          const mv = e.mv && e.last && (!e.dn || dn);
          return Object.assign({ seen, last: mv ? e.last : Math.max(c.last || 1, e.last || 0) }, pp, sd, at ? { lastAt: at } : {}, dn && mv ? { lastRead: 1 } : {});
        };
        // The server counts new pages under the progress lock, with this receipt. The normal profile call below
        // then refreshes the local profile and handles servers that only have the original prog_merge.
        // An old server may commit progress but lose its response just before the server upgrades.
        // Pin the old protocol *before* that request so a retry still pays the outstanding counter.
        const pinLegacy = () => {
          const current = U.store.get(key, []);
          if (current[0]?.id !== e.id) return false;
          current[0].creditV = 0;
          U.store.set(key, current);
          const saved = U.store.get(key, [])[0];
          return saved?.id === e.id && saved.creditV === 0;
        };
        const reading = e.creditV && e.n > 0 && e.seen?.length
          ? { payload: { batch: e.id, day: e.day || U.today(), secs: Math.round(e.secs || 0), paper: !!e.pp }, pinLegacy } : undefined;
        if (mine && here()) await D.saveProg(e.b, patch, reading);
        else {
          const path = progPath(e.b);
          await queue(path, async () => progWrite(A.P.docIn(path, cid), e.b, shows(e.b) ? D.prog(e.b) : await A.P.readIn(path, cid), patch, reading), true);
        }
        // read the box again: reading that came in while that was saving is only there (only ever added after the first)
        list = U.store.get(key, []);
        if (!list.length || list[0].id !== e.id) continue; // another tab already sent it
        list[0].seen = [];
        list[0].last = 0;
        list[0].pq = (list[0].pq || 0) + (e.pp || 0); // still to add to the day's paper count (pdays) below
        list[0].pp = 0;
        U.store.set(key, list);
      }
      if (out()) return;
      if ((e.n || e.secs) && (await D.addPagesToday(e.n || 0, e.secs || 0, e.day, e.id, (e.pq || 0) + (e.pp || 0))) === false) return;
      list = U.store.get(key, []);
      if (!list.length || list[0].id !== e.id) continue;
      list.shift();
      U.store.set(key, list);
    }
  }
  D.flushOutbox = () => {
    obxMore = true; // asked for while a run is on its way: what was added to a box it is done with goes too
    if (!obxRun) {
      obxRun = (async () => {
        while (obxMore) {
          obxMore = false;
          for (const cid of boxes()) {
            try {
              // the lock is the box's: a tab open on that circle never sends the same entry at the same time
              await (navigator.locks ? navigator.locks.request(boxKey(cid), () => sendBox(cid)) : sendBox(cid));
            } catch (err) {
              console.warn('outbox: will try again', err); // still offline
            }
          }
        }
      })().finally(() => { obxRun = null; syncNotice(); });
    }
    return obxRun;
  };
  const obxSoon = () => setTimeout(() => anyWaiting() && D.flushOutbox(), 2500);
  window.addEventListener('naqra:mine', obxSoon); // my other circles were read: what waits for them may go (platform.js)
  window.addEventListener('online', obxSoon);
  // the app opened online and caught up: what waits goes now, not on the next minute's timer (notes67 bug climb;
  // a paper book's pages wait for this too)
  window.addEventListener('naqra:fresh', obxSoon);
  window.addEventListener('naqra:synced', obxSoon); // a paper log waiting for a newer catch-up (notes67 bug climb r3)
  document.addEventListener('visibilitychange', () => !document.hidden && obxSoon());
  setInterval(() => navigator.onLine !== false && anyWaiting() && D.flushOutbox(), 60000);

  /* ---------- «مكتبتي الخاصة»: files only I can read ---------- */
  /* Stored at '<circle>/private/<me>/<random>.pdf' in the books bucket; the storage policies
     (migrations/…_private_books.sql) let only me read or delete them. Reading and deleting go through the
     usual S.assets / A.P.fetchAsset (they take any path); only the upload needs its own folder. */
  const sbOf = () => (A.P && A.P.sb && A.P.circle && A.P.circle() ? A.P.sb() : null);
  D.canUploadPrivate = () => !!(sbOf() && S.me && D.canWrite());
  D.uploadPrivate = async (blob, bookId) => { // bookId: a book already here (its file goes where the book is)
    const sb = sbOf();
    if (!sb) throw Object.assign(new Error('unavailable'), { code: 'unavailable' });
    if (!(blob instanceof Blob) || !blob.size) throw Object.assign(new Error('invalid_request'), { code: 'invalid_request' });
    if (blob.size > 50 * 1024 * 1024) throw Object.assign(new Error('too_large'), { code: 'too_large' });
    const id = `${homeOf(bookId)}/private/${S.me}/${U.rid(24)}.pdf`;
    const { error } = await sb.storage.from('books').upload(id, blob, { contentType: 'application/pdf', upsert: false, cacheControl: '31536000' });
    if (error) {
      const m = String(error.message || '') + ' ' + String(error.statusCode || '');
      const code = /413|too large|exceeded the maximum/i.test(m) ? 'too_large' : /quota|storage.*limit/i.test(m) ? 'quota_or_state' : 'upstream_error';
      throw Object.assign(new Error(error.message || code), { code });
    }
    return { id, sizeBytes: blob.size };
  };
  /* Forget cached copies on this device (U.cache has no delete). */
  D.cacheDel = (keys) =>
    new Promise((res) => {
      try {
        const ix = U.store.get('cacheIndex', {});
        for (const k of keys) delete ix[k];
        U.store.set('cacheIndex', ix);
        const r = indexedDB.open('qs-books', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('blobs');
        r.onerror = () => res();
        r.onsuccess = () => {
          try {
            const t = r.result.transaction('blobs', 'readwrite');
            for (const k of keys) t.objectStore('blobs').delete(k);
            t.oncomplete = t.onerror = t.onabort = () => (r.result.close(), res());
          } catch (e) {
            res();
          }
        };
      } catch (e) {
        res();
      }
    });
  /* A private book is, by default, read from a file picked on this phone: its PDF stays in this browser's
     'qs-books' store under 'lb:<id>' (where the reader looks first) and never goes to the server. It is kept
     outside U.cache's size index, so making room for other books never evicts it, and the browser is asked to
     keep the storage persistently. Only the details, progress and notes sync, through my private docs. */
  D.LOCAL_MAX = 200 * 1024 * 1024;
  const onDevice = new Map(); // book id -> true / false, once checked on this device
  const idbBlobs = (mode, fn) =>
    new Promise((res, rej) => {
      let r;
      try {
        r = indexedDB.open('qs-books', 1);
      } catch (e) {
        return rej(e);
      }
      r.onupgradeneeded = () => r.result.createObjectStore('blobs');
      r.onerror = () => rej(r.error);
      r.onsuccess = () => {
        const db = r.result;
        try {
          const t = db.transaction('blobs', mode);
          const q = fn(t.objectStore('blobs'));
          t.oncomplete = () => (db.close(), res(q && 'result' in q ? q.result : null));
          t.onerror = t.onabort = () => (db.close(), rej(t.error || (q && q.error) || new Error('idb')));
        } catch (e) {
          db.close();
          rej(e);
        }
      };
    });
  const quotaErr = (e) => Object.assign(new Error('quota'), { code: 'quota', cause: e });
  D.persistStorage = async () => {
    try {
      if (navigator.storage && navigator.storage.persist && !(await navigator.storage.persisted())) return await navigator.storage.persist();
    } catch (e) {}
    return false;
  };
  D.putLocalBook = async (id, buf) => {
    if (!buf || !buf.byteLength) throw Object.assign(new Error('invalid_request'), { code: 'invalid_request' });
    if (buf.byteLength > D.LOCAL_MAX) throw Object.assign(new Error('too_large'), { code: 'too_large' });
    await D.persistStorage();
    try {
      const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : null;
      if (est && est.quota && est.usage + buf.byteLength > est.quota) throw quotaErr();
    } catch (e) {
      if (e && e.code === 'quota') throw e;
    }
    try {
      await idbBlobs('readwrite', (s) => s.put(buf, 'lb:' + id));
    } catch (e) {
      throw e && /quota/i.test(String(e.name || e.message)) ? quotaErr(e) : Object.assign(new Error('storage'), { code: 'storage', cause: e });
    }
    const ix = U.store.get('cacheIndex', {}); // never part of the evictable cache
    if (ix['lb:' + id]) {
      delete ix['lb:' + id];
      U.store.set('cacheIndex', ix);
    }
    onDevice.set(id, true);
  };
  /* true / false once known on this device, undefined while not checked yet (D.checkLocalBooks). */
  D.localBook = (id) => onDevice.get(id);
  D.checkLocalBooks = async (ids) => {
    const todo = ids.filter((id) => !onDevice.has(id));
    if (!todo.length) return false;
    let keys = [];
    try {
      keys = (await idbBlobs('readonly', (s) => s.getAllKeys())) || [];
    } catch (e) {}
    const have = new Set(keys);
    for (const id of todo) onDevice.set(id, have.has('lb:' + id));
    return true;
  };
  /* Private books (any circle) whose PDF is kept only on this phone: signing out deletes these files. */
  D.localOnlyCount = async () => {
    try {
      return ((await idbBlobs('readonly', (s) => s.getAllKeys())) || []).filter((k) => /^lb:my-/.test(k)).length;
    } catch (e) {
      return 0;
    }
  };

  // Only dated, attributed pages can be uncounted. Older reading cannot safely be assigned to a day.
  D.privatePageCounts = (id) => {
    const days = {};
    for (const [key, ranges] of Object.entries(S.myProg.get(id) || {})) {
      if (!/^seen@\d{4}-\d{2}-\d{2}$/.test(key) || !Array.isArray(ranges)) continue;
      const n = U.rangesCount(ranges);
      if (n > 0) days[key.slice(5)] = n;
    }
    return days;
  };

  /* Remove one of my private books: its files first (so nothing is left behind if that fails), then its
     details, my progress, and my notes, bookmarks and «وقفت هنا» on it. */
  D.deletePrivateBook = async (id, removePages = false) => {
    const b = S.myBooks.get(id);
    if (!D.isPrivate(id) || !b) return;
    if ((b.parts || []).length && !S.assets) throw Object.assign(new Error('unavailable'), { code: 'unavailable' });
    // gone from every circle of mine, so it never comes back: the other copies first (kept in «قراءتي», say), which name
    // the same files. Which circles have it must be known for sure.
    if (A.P && A.P.elseFresh && !A.P.elseFresh()) await A.P.refreshElse(true);
    if (A.P && A.P.elseFresh && !A.P.elseFresh()) throw Object.assign(new Error('unavailable'), { code: 'unavailable' });
    const copies = A.P && A.P.copiesOf ? A.P.copiesOf(id) : [];
    const cuts = removePages ? D.privatePageCounts(id) : {}; // from both copies, each day once, before one goes
    // a file goes only when nothing of mine still names it: not one another book here uses, nor one in the folder of a
    // circle I'm out of (its own copy of the book may be there, out of sight, for the day I come back)
    const others = new Set([...S.myBooks.values(), ...S.books.values()].filter((x) => x.id !== id).flatMap((x) => (x.parts || []).map((p) => p.id)));
    const mine = A.P && A.P.circleIds ? A.P.circleIds() : [];
    const files = [...new Set([b, ...copies.filter((x) => x.path === D.myBookPath(id)).map((x) => x.data)].flatMap((x) => (x.parts || []).map((p) => p.id)))].filter((x) => !others.has(x) && (!mine.length || mine.includes(String(x).split('/')[0])));
    if (copies.length) {
      const pics = copies.flatMap((x) => [x.data.path, x.data.th]).filter((x) => typeof x === 'string' && x.includes(`/private/${S.me}/pics/`) && !x.includes('..'));
      if (pics.length) await A.P.pics.remove(pics);
      await A.P.dropCopies(id, copies);
    }
    // «صوري» of this book first (files, then docs): if that fails it throws, and the book and its file are still here
    if (A.Pics) await A.Pics.dropMyBook(id);
    for (const p of files) await S.assets.delete(p);
    if (A.Ink) A.Ink.dropBook(id);
    for (const [col, docs] of [['notes', S.myNotes], ['heads', S.myHeads], ['ink', S.myInk]]) {
      for (const [key, doc] of docs) {
        if (doc.b === id) await D.del(`data/users/${S.me}/my/${col}/${key}`);
      }
    }
    await D.del(D.myBookPath(id));
    // reading of this book still waiting here: its pages still count for the day, but nothing writes its progress back
    // (prog_merge would make the deleted doc again; notes67 bug climb)
    for (const ok of (A.P && A.P.circleIds ? A.P.circleIds() : [cOpen()]).map(boxKey)) if (U.store.get(ok, []).length)
      U.store.set(ok, U.store.get(ok, []).map((e) => (e && e.b === id ? Object.assign({}, e, { seen: [], last: 0, mv: 0, pq: (e.pq || 0) + (e.pp || 0), pp: 0 }) : e)));
    // Deductions use the same durable, receipted queue as «شيل من المقروء». Never charge a PDF to paper.
    for (const [day, n] of Object.entries(cuts)) D.outboxAdd({ b: id, day, n: -n, pq: b.paper ? -n : 0 });
    if (removePages) await D.flushOutbox();
    if (S.myProg.has(id)) await D.del(myProgPath(id)).catch(() => {});
    const p = S.priv || {};
    const hasNotes = Object.values(p.notes || {}).some((n) => n && n.b === id);
    if (hasNotes || (p.marks && p.marks[id]) || (p.place && p.place[id]) || (p.bookCard && p.bookCard[id]))
      await D.privUpdate((cur) => {
        const notes = {};
        for (const [k, n] of Object.entries(cur.notes || {})) if (!(n && n.b === id)) notes[k] = n;
        const marks = Object.assign({}, cur.marks);
        const place = Object.assign({}, cur.place);
        const bookCard = Object.assign({}, cur.bookCard);
        delete marks[id];
        delete place[id];
        delete bookCard[id];
        return Object.assign(cur, { notes, marks, place }, cur.bookCard ? { bookCard } : {});
      }).catch(() => {});
    await D.cacheDel(['lb:' + id, ...(b.parts || []).map((x) => 'a:' + x.id)]);
    onDevice.set(id, false);
    U.store.del('last:' + id);
  };

  /* My private document (private notes, bookmarks, notes I moved or hid on my screen): fn gets a copy. */
  D.privUpdate = (fn, o) => D.mutate(privPath(), () => fn(Object.assign({}, S.priv || {})), o); // o.quiet: no «not saved» toast
  // Keep receipts out of the size-limited document containing private notes.
  // Each device adds keys, never replacing the other device's set.
  D.savePageReviews = (patch) => {
    const path = `data/users/${S.me}/pageReviews`;
    return queue(path, () => {
      const ref = S.db.doc(path);
      if (ref.merge) return ref.merge(patch, [], null, patch);
      return ref.set({ ...S.pageReviews, ...patch, seen: { ...S.pageReviews?.seen, ...patch.seen } });
    }, true);
  };
  /* My private doc as the server has it: a snapshot came (not an error) and the first refresh has finished, so what
     S.priv holds is not an old copy cached on this phone. One-time picks saved there (the day's quests) wait for it. */
  D.privReady = () => !!privSnap && !!S.loaded.priv && D.fresh();
  /* The app's usual «not saved» message, for a step that rolls back on a failed save (the error's own message, when
     it has one, already showed). */
  D.notSaved = (e) => {
    if (D.refused(e)) return;
    U.toast(D.lostText(), 'warn');
  };
  /* A write the server refused (its own message already showed): trying it again as it is can't work. */
  D.refused = (e) => !!e && /^(invalid_argument|too_large|quota_exceeded|resource_exhausted)$/.test(e.code || '');
  /* The words of the usual «not saved» warning (a step that offers its own retry takes it off the screen first). */
  D.lostText = () => L('ماتحفظش. اتأكد من النت وجرّب تاني', 'Not saved. Check your connection and try again', 'لم يتم الحفظ. تأكد من اتصالك بالإنترنت وحاول مجددًا');
  D.updateMe = async (patchFn, o) => {
    if (!D.canWrite()) return;
    const path = `members/${S.me}`;
    await queue(
      path,
      () => {
        const m = S.members.get(S.me);
        if (!m) return null;
        return mergeWrite(path, m, Object.assign({}, m, patchFn(m)));
      },
      !!(o && o.quiet),
    );
  };

  D.newId = () => U.rid(16);
})();
