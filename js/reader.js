/* The PDF reader: virtualised continuous scroll, lazy part loading, local cache,
   highlights & pinned notes, pinch / ctrl-wheel zoom, page dwell tracking for XP. */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const S = A.S;
  const D = A.D;
  const G = A.G;
  const R = (A.R = {});

  const GAP = 8; // between pages while scrolling (their blank top and bottom are trimmed, see trimOf)
  const TOP_PAD = 58; // the top bar: one slim row
  const BOT_PAD = 96;
  /* Phones held sideways: the bars become side rails so the page gets the whole height. */
  const isWide = () => window.innerWidth >= 560 && window.innerWidth > window.innerHeight;
  const isLand = () => isWide() && window.innerHeight <= 560;
  /* Reader preferences kept on this device.
     rdTools: which physical side the tools rail (highlight, note, page box) sits on when the phone is sideways.
     rdMarks: whose highlights and notes show on the pages — everyone's, only mine, none (a clean page), or custom:
     rdMarksF = {hk: kinds hidden, hp: people hidden} (others' marks only; mine always show unless the page is clean). */
  const MARKS = ['all', 'mine', 'none', 'custom'];
  // the reactions chip's mark in the eye panel: one outline thumb in the ink of the chip, like the other kinds' dots
  // (reader-r4-6: a coloured 👍 read as «I reacted»)
  const MK_THUMB = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10.5V20H4v-9.5z"/><path d="M7 10.5 11 3.5c1.4 0 2.4 1 2.1 2.5l-.6 3.5h5.6a2 2 0 0 1 2 2.3l-1.1 6.4a2.3 2.3 0 0 1-2.3 1.8H7"/></svg>';
  const MK_KINDS = ['hl', 'note', 'q', 'quote', 'react', 'head', 'ink', 'pic']; // 'ink': others' «خط إيدي» shared with the circle (ink-o.js); 'pic': the 📷 marks (pics.js)
  /* Emoji reactions on a line (long-press the page): one per member and line, in their own doc (col 'reacts'). */
  const RX_COL = A.V.RX_COL;
  const RX_LINES = 40; // a page is about this many lines: a reaction belongs to one of them
  R.marksPref = () => {
    const v = U.store.get('rdMarks', 'all');
    return MARKS.includes(v) ? v : 'all';
  };
  R.marksF = () => {
    const f = U.store.get('rdMarksF', null) || {};
    return { hk: Array.isArray(f.hk) ? f.hk : [], hp: Array.isArray(f.hp) ? f.hp : [] };
  };
  R.showsNote = (n) => {
    const v = R.marksPref();
    if (v === 'none') return false;
    if (n.by === S.me) return true;
    if (A.V.isSpoiler && A.V.isSpoiler(n)) return false; // «من غير حرق»: not before I get there
    if (v === 'mine') return false;
    if (v === 'custom') {
      const f = R.marksF();
      return !f.hk.includes(n.kind || 'hl') && !f.hp.includes(n.by);
    }
    return true;
  };
  R.showsReact = (r) => {
    const v = R.marksPref();
    if (v === 'none') return false;
    if (r.by === S.me) return true;
    if (v === 'mine') return false;
    if (A.V.noSpoil && A.V.noSpoil() && r.page > D.reach(r.b)) return false;
    if (v === 'custom') {
      const f = R.marksF();
      return !f.hk.includes('react') && !f.hp.includes(r.by);
    }
    return true;
  };
  /* «الفهرس»: a heading's mark in the margin (heads.js). Mine always show unless the page is clean. */
  R.showsHead = (h) => {
    const v = R.marksPref();
    if (v === 'none') return false;
    if (h.by === S.me) return true;
    if (v === 'mine') return false;
    if (v === 'custom') {
      const f = R.marksF();
      return !f.hk.includes('head') && !f.hp.includes(h.by);
    }
    return true;
  };
  /* «الصور» (R3, pics.js): a picture's 📷 mark at the first page of its place. The eye's «صور» kind hides them all
     (mine too: a mark is a place, not a person's); a locked one («من غير حرق») never has one. */
  R.showsPic = (p) => {
    const v = R.marksPref();
    if (v === 'none') return false;
    const f = v === 'custom' ? R.marksF() : null;
    if (f && f.hk.includes('pic')) return false;
    if (p.by === S.me) return true;
    if (A.Pics && A.Pics.locked(p)) return false;
    if (v === 'mine') return false;
    return !(f && f.hp.includes(p.by));
  };
  /* «قلم»: my own ink on the pages (ink.js) shows unless the page is clean or the eye's «خط إيدي» chip is off. */
  R.showsInk = () => R.marksPref() !== 'none' && U.store.get('rdInkShow', true) !== false;
  R.toolsSide = () => {
    const v = U.store.get('rdTools', '');
    return v === 'left' || v === 'right' ? v : document.documentElement.dir === 'rtl' ? 'left' : 'right';
  };
  // The layout puts tools at the inline end by default (left in Arabic, right in English); "swap" mirrors the rails.
  const swapNow = () => (R.toolsSide() === 'right') === (document.documentElement.dir === 'rtl');
  R.setToolsSide = (side) => {
    U.store.set('rdTools', side === 'right' ? 'right' : 'left');
    if (st) st.root.querySelector('.rd').classList.toggle('swap', swapNow());
  };
  R.fullPref = () => U.store.get('rdFull', true) !== false;
  /* Book look in page-by-page mode, edge pills for «وقفت هنا», reader orientation and the landscape hint. */
  R.bookPref = () => U.store.get('rdBook', true) !== false;
  /* «وقفت هنا» marks on the edge: when they show (always / with the bars / off), how many, the line colour. */
  R.pillShow = () => {
    // by default the dots always show (owner's pick, 2026-11-27): one tap on the edge puts the line, bars or not
    const v = U.store.get('rdPillShow', U.store.get('rdPills', true) === false ? 'off' : 'always');
    return v === 'bars' || v === 'off' ? v : 'always';
  };
  R.pillsPref = () => R.pillShow() !== 'off';
  R.pillCount = () => ({ 8: 8, 12: 12, 20: 20 })[U.store.get('rdPillCount', 12)] || 12;
  R.lineColor = () => {
    const v = U.store.get('rdLineColor', 'green');
    return ['green', 'gold', 'red', 'blue'].includes(v) ? v : 'green';
  };
  const edgeUi = (rd) => {
    rd.dataset.pills = R.pillShow();
    rd.dataset.line = R.lineColor();
  };
  R.setEdge = (k, v) => {
    U.store.set(k, v);
    if (!st) return;
    edgeUi(st.root.querySelector('.rd'));
    redrawOverlays();
  };
  R.orientPref = () => {
    const v = U.store.get('rdOrient', 'auto');
    return v === 'portrait' || v === 'landscape' ? v : 'auto';
  };
  R.orientAsk = () => U.store.get('rdOrientAsk', true) !== false;
  /* Held sideways a phone reads like upright, scrolling with the words at the screen's width (bigger than upright);
     the book look (page by page in its frame) is a choice of its own for sideways, kept apart from upright's. */
  R.landBook = () => U.store.get('rdLandBook', false) === true;
  R.setBookLook = (on) => {
    U.store.set('rdBook', !!on);
    if (!st) return;
    relayout(); // geom() puts the look on where there is room for it
  };
  /* «زراير التقليب» (owner's pick, round 48): a small round button on the page itself, «اللي قبلها» in its top
     corner and «الجاية» in its bottom corner (rdTurnBtns per phone, on unless turned off in Settings). */
  R.turnBtns = () => U.store.get('rdTurnBtns', true) !== false;
  /* n68 idea 16: a reaction button on the notes panel's cards (V.rxPill: a tap is 👍, a hold opens the bar), so a
     note is reacted to without opening it (rdPanelRx per phone, on unless turned off in Settings) */
  R.panelRx = () => U.store.get('rdPanelRx', true) !== false;
  R.setPanelRx = (on) => {
    U.store.set('rdPanelRx', !!on);
    if (st && st.panel) renderPanelKeep();
  };
  R.setTurnBtns = (on) => {
    U.store.set('rdTurnBtns', !!on);
    if (!st) return;
    turnUi();
    pillUi();
    relayout(); // scrolling keeps room for them above and below the words (trimOf)
  };
  /* «حركة التقليب» (notes73 r14, turn.js): the motion between two pages when a turn button, an edge tap or a key turns
     one (rdTurnMotion per phone, on unless turned off in Settings; none with less motion asked for) */
  R.turnMotion = () => U.store.get('rdTurnMotion', true) !== false;
  R.setTurnMotion = (on) => {
    U.store.set('rdTurnMotion', !!on);
    if (st) motionLoad();
    if (!on && A.Turn) A.Turn.clear();
  };
  /* How the pages go, kept per device and per way the screen is held (spread-fable.md §1): upright ('up'), a phone
     sideways ('land'), wider than tall ('wide': a tablet sideways, a laptop), as rdWay = {up, land, wide}, each
     'scroll' | 'paged' | 'spread' («صفحتين»). The old keys stay the truth for paged or not (readerPrefs.paged upright
     and wide, rdLandBook sideways: Settings and older builds write them too); rdWay adds the open book and lets wide
     part from upright (wide follows upright until a pick is made while wide). pk: readerPrefs.paged when rdWay was
     written — if something else changed it since, the old key decides. */
  const WAYS = ['scroll', 'paged', 'spread'];
  const shapeNow = () => (isLand() ? 'land' : isWide() ? 'wide' : 'up');
  function wayOf(sh) {
    const w = U.store.get('rdWay', null) || {};
    if (sh === 'land') return R.landBook() ? (w.land === 'spread' ? 'spread' : 'paged') : 'scroll';
    const pk = !!U.store.get('readerPrefs', {}).paged;
    // Settings' «صفحة صفحة» switch changed the old key since: it decides upright (and wide while wide follows
    // upright), but «صفحتين» picked while wide stays
    const v = w.pk === pk ? (sh === 'wide' && w.wide) || w.up : sh === 'wide' && w.wide === 'spread' ? 'spread' : null;
    return WAYS.includes(v) ? v : pk ? 'paged' : 'scroll';
  }
  /* «صفحتين» is offered on every screen (package 2: upright phones too, one page's words across) */
  const spreadOk = () => true;
  /* Settings' «صفحة صفحة» switch (upright's way): rdWay follows it, so a «صفحتين» kept for another way of holding
     the screen is not forgotten (wide keeps its own pick when it has one) */
  R.setPagedPref = (on, way) => {
    const w = Object.assign({}, U.store.get('rdWay', null) || {});
    const up = wayOf('up');
    if (!w.wide && wayOf('wide') === 'spread') w.wide = 'spread';
    // way: Settings' «التقليب» picks one of the three ('scroll' | 'paged' | 'spread'); without it, «صفحتين» stays
    w.up = WAYS.includes(way) ? way : on ? (up === 'spread' ? 'spread' : 'paged') : 'scroll';
    on = w.up !== 'scroll';
    w.pk = !!on;
    U.store.set('rdWay', w);
  };
  R.upWay = () => wayOf('up'); // Settings «التقليب»: the way upright (and wide while it follows upright)

  const placeOf = (bookId) => (S.priv && S.priv.place && S.priv.place[bookId]) || null;
  /* Colours for the strips around the page in the Android app (see sysui.js): the bars' colour while they
     show, the page background while they are hidden. With the app in dark mode the bars and the background
     around the page are dark whatever the page colour (the CSS does the same, see «reader follows dark mode»). */
  const SYS = {
    day: { bar: '#fcfcfd', bg: '#e6e8ef', light: true },
    sepia: { bar: '#f5ecdb', bg: '#e3d6bd', light: true },
    night: { bar: '#151821', bg: '#0d0f15', light: false },
  };
  const SYS_DARK = { day: SYS.night, sepia: { bar: '#1f1a14', bg: '#14110d', light: false }, night: SYS.night };
  R.sysColours = () => {
    const dark = A.V && A.V.isDark ? A.V.isDark() : false;
    const c = (dark ? SYS_DARK : SYS)[st && st.theme] || SYS.day;
    const col = st && st.uiHidden ? c.bg : c.bar;
    return { top: col, bottom: col, side: col, light: c.light };
  };
  const sysRefresh = () => A.Sys && A.Sys.refresh();
  R.setMarks = (v, quiet) => {
    if (!MARKS.includes(v)) return;
    U.store.set('rdMarks', v);
    if (!st) return;
    marksUi();
    redrawOverlays();
    turnUi(); // «صفحة نضيفة» hides «زراير التقليب» too
    if (st.mk) marksPanel(true);
    if (!quiet)
      U.toast(
        v === 'all' ? L('إضافات الكل ظاهرة', "Everyone's marks show", 'إضافات الجميع ظاهرة')
          : v === 'mine' ? L('إضافاتك بس اللي ظاهرة', 'Only your marks show', 'إضافاتك فقط ظاهرة')
            : v === 'none' ? L('صفحة نضيفة', 'Clean page', 'صفحة نظيفة')
              : L('إضافاتك واللي اخترته بس', 'Yours and what you picked', 'إضافاتك وما اخترته فقط'),
      );
  };
  const topPad = () => (st && st.land ? 40 : TOP_PAD); // sideways: room for the portion's tag at the top
  /* The portion's scene (exp-boat.js) hangs over the top of the page (owner, 2026-12-24: it covered the first lines on
     landing on a page). sceneMode: how it shows the way the screen is held now ('upright' | 'stay' | 'auto', null: it
     doesn't); sceneRoom: how far down it reaches, from the scroller's top, while it is out. */
  const SCENE_H = 50;
  const sceneMode = () => (st && A.ExpBoat && G.wirds(st.book).length ? A.ExpBoat.mode(st.land) : null);
  function sceneRoom() {
    if (!st || !st.root || !sceneMode()) return 0;
    if (st.land) return Math.max(2, st.root.querySelector('#rd-wline')?.offsetTop || 0) + SCENE_H;
    return (st.root.querySelector('.rd-top')?.offsetHeight || 0) - 6 + SCENE_H;
  }
  /* the same for a landing at scroll place `top`: 0 when the bars, and the scene with them, are away once there (the
     scroll handler: a finger's turn down hides them, any other move brings them back) */
  function sceneOver(top) {
    if (!sceneMode()) return 0;
    const dy = top - st.sc.scrollTop, now = Date.now(), finger = now - (st.userAt || 0) < 600 && st.userAt !== st.keyAt && now - (st.wheelAt || 0) >= 600;
    const away = Math.abs(dy) <= 14 ? st.uiHidden : dy > 0 && top > 120 && finger && st.mode === 'none';
    if (Math.abs(dy) > 14) st.barsTo = { at: now, away }; // the scroll handler keeps to it
    return away && sceneMode() !== 'stay' ? 0 : sceneRoom();
  }
  /* A whole page (page by page, a pair) of height h laid at `top` under bars of tH: how much lower it goes so its words
     clear the scene, as far as the room under it lets it (upright and wide; sideways the scene stays in on its own) */
  function sceneDrop(top, h, tH, room) {
    const over = st.land ? 0 : sceneRoom(), yb = (st.tbx && st.tbx.y) || [0.06, 0.94];
    // a page taller than the room (its white margins cut off): its words, and the next button under them
    const foot = top + h > room ? yb[1] * h + 44 : h;
    return over ? Math.round(U.clamp(over + 6 - (tH + top + yb[0] * h), 0, Math.max(0, room - top - foot))) : 0;
  }
  /* sideways it comes out by itself on a page counted: only when it would lie on no words */
  function sceneClear() {
    const h = sceneRoom(), t = st.sc.scrollTop, l = st.sc.scrollLeft, w = st.sc.clientWidth;
    for (const p of st.els.keys()) {
      const [a, b] = inkSpan(p), x = pageLeft(p);
      if (st.tops[p] + a * st.hs[p] < t + h && st.tops[p] + b * st.hs[p] > t + 14 && x < l + w - 60 && x + st.ws[p] > l + 60) return false;
    }
    return true;
  }
  const botPad = () => Math.max(st && st.land ? 40 : BOT_PAD, (st?.inkRoom || 0) + 8);
  const KEEP = 7; // pages kept rendered on each side of the current one
  const COLORS = ['#f5c542', '#4fc59a', '#6f9cff', '#ff7aa2', '#b98bff'];
  R.COLORS = COLORS;

  let st = null;

  /* ---------- pdf.js ---------- */
  R.pdfjs = async () => {
    if (!window.pdfjsLib) await U.loadScript(U.CDN.pdfjs);
    const lib = window.pdfjsLib;
    if (!lib.GlobalWorkerOptions.workerSrc) lib.GlobalWorkerOptions.workerSrc = new URL('vendor/pdf.worker.min.js', location.href).href;
    return lib;
  };
  R.openPdf = async (data) => {
    const lib = await R.pdfjs();
    const task = lib.getDocument({ data, isEvalSupported: false, disableAutoFetch: true, disableStream: true });
    return task.promise;
  };

  /* Bytes of one uploaded part: device cache first, then the artifact's asset store. */
  R.partBytes = async (part, onProg) => {
    const key = 'a:' + part.id;
    let buf = await U.cache.get(key);
    if (!buf) {
      buf = A.P && A.P.fetchAsset ? await A.P.fetchAsset(part.id, onProg) : await U.fetchBuf('/_blob/' + part.id, onProg);
      await U.cache.put(key, buf);
    }
    return buf;
  };

  /* ---------- open / close ---------- */
  R.isOpen = () => !!st;
  /* Back (phone button or gesture) inside the book: the notes panel, then a tool, then the bars; true = handled. */
  R.back = () => {
    if (!st) return false;
    if (A.Selection.active()) return A.Selection.back(), true;
    if (st.rx) return rxClose(), true;
    if (st.mk) return marksPanel(false), true;
    if (st.panel) return togglePanel(false), true;
    if (st.focusPop) return focusPop(false), true;
    if (st.mode === 'ink' && A.Ink && A.Ink.back()) return true; // a card, then the selection, before the pen
    if (st.mode !== 'none') return setMode(st.mode), true;
    return false;
  };
  R.bookId = () => st && st.bookId;

  R.open = async (bookId, opts = {}) => {
    const book = D.book(bookId); // a circle book, or one of mine («مكتبتي الخاصة»)
    if (!book) return;
    // a book of mine that lives in another circle has no live channel: what my other phone read lately comes now
    if (D.isPrivate(bookId) && A.P.homeOf && A.P.homeOf(bookId) !== A.P.circle().id) A.P.refreshElse(true, true);
    if (st) R.close(true);
    const root = document.getElementById('reader');
    const prefs = U.store.get('readerPrefs', { zoom: 1, theme: 'day', paged: false });
    const prog = D.prog(bookId);
    const N0 = book.pages || 1;
    // The same continuation page as Today, including after marking a portion on another phone.
    // A jump to a specific page (a note, a heading, a quest) keeps its own target.
    if (!opts.page && D.isPrivate(bookId) && G.wirds(book).length)
      opts = { ...opts, page: G.openFor(book, { w: G.myCurrent(book) }).p };
    // Where reading goes on: «وقفت هنا» (unless you read further on another device), else the last page read (G.place).
    const place = G.place(bookId, true); // «وقفت هنا» as saved: its line on the page
    const last = (prog && prog.last) || U.store.get('last:' + bookId, 1) || 1;
    const here0 = G.place(bookId);
    let front = U.clamp(here0.p | 0, 1, N0);
    // a place put by hand holding against a `last` more than 2 pages past it (flush: `down`)
    const dragged = here0.by === 'hand' && ((prog && prog.last) || 0) > here0.p + 2 ? { at: here0.at || '', t: Date.parse(here0.at || '') || 0 } : null;
    // «كمّل من ص ١١» is the page you were on; «وقفت هنا» may be on the one next to it (the line a third down the
    // screen): open at the line, unless a note or a mark on that page is what's being opened
    if (opts.page && !opts.flash && place && place.p && opts.page === last && Math.abs(opts.page - place.p) <= 1 && Math.abs(front - place.p) <= 1) opts = Object.assign({}, opts, { page: place.p });
    let start = U.clamp((opts.page || front) | 0, 1, N0);
    // Opening a portion (or right next to where you are) is reading; any other page is a look around.
    const myW = G.myCurrent(book);
    // A note opened from the news or the book («الصفحة») is a visit: where reading goes on, «وقفت هنا» and the pages
    // read stay as they were (any other page is looked around at; «كمّل من هنا» makes it reading)
    const noteVisit = !!opts.flash;
    // my place is already past this portion's end (read elsewhere, then «وقفت هنا»): a portion's button (Today, its
    // sheet, «خطة اللحاق», the reading quest) opens at my place; any other page in it is a look back, never pulling
    // where reading goes on back into it (round 44)
    const past = !!(myW && front > myW.to && start >= myW.from && start <= myW.to);
    if (past && opts.wird && !noteVisit) {
      start = front;
      opts = Object.assign({}, opts, { page: front }); // and onto the «وقفت هنا» line when it is there
    }
    // the mirror (round 59, owner 2026-12-10: opening a page never moves my place): my place is more than 2 pages
    // before the page opened, in a book I started (a late joiner reading in portion 3 while my portion is the
    // circle's 10): a look ahead, whatever opened it (the quest, a portion's sheet, «اقرا مع», «المجلس», a heading, a
    // picture). «كمّل من هنا» or «وقفت هنا» makes it reading. Not started yet: opening my portion is reading, as before
    const ahead = !!(myW && !opts.read && start > front + 2 && G.openFor(book, { w: myW }).cont);
    const base = front; // my place as the book opened
    if (opts.page && !noteVisit && (opts.read || (myW && start >= myW.from && start <= myW.to && !past && !ahead) || Math.abs(start - front) <= 2)) front = start;
    // how the pages go: upright the choice kept in readerPrefs; sideways scrolling unless the book look was picked;
    // «صفحتين» (rdWay) where it was picked for this way of holding the screen
    const shape0 = shapeNow(), way0 = wayOf(shape0);
    const paged0 = way0 !== 'scroll';
    A.V.hideHint();
    st = {
      bookId, book, N: book.pages || 1, zoom: 1, theme: ['day', 'sepia', 'night'].includes(prefs.theme) ? prefs.theme : 'day', mode: 'none',
      parts: (book.parts || []).map((p) => Object.assign({}, p, { pdf: null, loading: null })),
      sizeFix: {}, els: new Map(), want: [], busy: false, gen: 0, cur: start, lastSaved: start,
      pending: new Set(), pendOn: new Map(), saving: new Set(), dwell: new Map(), sessionPages: 0, flash: opts.flash || null, uiHidden: false,
      notesVer: -1, panel: null, filter: 'wird', lastTop: 0, trim: new Map(),
      pagedUp: !!prefs.paged, pagedPref: paged0, paged: paged0, startedAt: Date.now(), activeSecs: 0, secsPending: 0, userAt: 0, activeAt: Date.now(),
      front, front0: front, noteVisit, browsing: false, counted: new Set(), cDay: new Map(),
      // round 59: `last` and the place go forward (past `base`, my place as the book opened: a member who hasn't
      // started opening their portion, a look) only once a page counts this session (`readAt`, the time the last one
      // counted) or I move my place myself (`handAt`, its time; opened with `read`: reading there on purpose). A place
      // put by hand after both (on another phone) stays: `acted()`
      base, readAt: 0, handAt: opts.read ? Date.now() : 0,
      // the furthest page that counted this session, or the page my hand put my place on (`reach`): `last` and the
      // place stop there (+2 for the place, the page being read), never at a page only skimmed past (`front` follows
      // those too)
      reach: opts.read ? start : 0,
      // `last` as this session last knew it (opened, then saved by it): lower later = moved back on another device
      lastKnown: (prog && prog.last) || 0,
      dragged, // {at, t} of that place by hand, until `last` came down to where I read
      // I moved my place myself («وقفت هنا», «كمّل من هنا», «شيل من المقروء»): the next save of `last` and of the place
      // may go back; each is used up once saved (a newer place from another device is never pulled back after)
      moved: null, // {last, place}
      priv: D.isPrivate(bookId), // only mine: no presence, every note private
      // «صفحتين»: the way picked, the open book picked (spreadPref) and in force now (spread: both pages whole)
      // pairShift: «الصفحتين مش قدام بعض؟ بدّلهم» (⋯ «العرض»), kept per book on this device (pair:<book>)
      shape: shape0, way: way0, spreadPref: way0 === 'spread', spread: way0 === 'spread', pairShift: U.store.get('pair:' + bookId, 0) === 1 ? 1 : 0, vis: null, aim: 0, both: true,
    };
    // the reach the pages are first drawn with (the page opened counts): the first page change that goes further
    // redraws what «من غير حرق» kept back (notes67 bug climb r2: only a second change did)
    st.spoilTop = D.reach(bookId);
    root.hidden = false;
    document.body.classList.add('reading');
    R.hist = A.V.histPush('reader'); // the browser's back closes the book
    root.innerHTML = shell();
    root.querySelector('.rd').classList.toggle('paged', st.paged);
    root.querySelector('.rd').classList.toggle('spread', st.spread);
    st.land = isLand();
    root.querySelector('.rd').classList.toggle('land', st.land);
    root.querySelector('.rd').classList.toggle('swap', swapNow()); // the book look ('booky'): geom(), where there is room
    edgeUi(root.querySelector('.rd'));
    st.root = root;
    placeEye();
    st.sc = root.querySelector('#rd-scroll');
    st.pagesEl = root.querySelector('#rd-pages');
    st.pagesEl.classList.toggle('ltr', book.lang === 'en'); // which margin is the start of a line
    bind();
    motionLoad();
    if (A.Ink) A.Ink.attach(inkCtx());
    if (A.InkUI && A.InkUI.quick) A.InkUI.quick(inkCtx()); // laptops, a tablet sideways: the tools in the top bar
    marksUi();
    panelWatch();
    if (sidePanel(1100) && U.store.get('rdPanelPin', false)) togglePanel(true); // left open beside the page last time
    geom();
    // Back to the zoom this book was read at (each PDF has its own). «على قد الكلام» is kept as itself ('text') and
    // fits again for the screen (upright on a phone; the page width when sideways). The first time a book opens on
    // a phone held upright, that is where it starts, in free scrolling and page by page (fitText below, before the
    // first paint); otherwise the first time takes the last zoom used.
    // «صفحتين» keeps its own zoom (zoomS:<book>, 'fit' = both pages whole); zoom:<book> stays the other views'
    const zS = U.store.get('zoomS:' + bookId, null);
    // (per way of holding the screen; its home: both pages whole wide, the words across sideways and upright)
    const zSp = st.spreadPref ? spreadKept(zS, shape0) : null;
    const zKept = st.spreadPref ? (zSp === 'text' ? 'text' : typeof zSp === 'number' ? zSp : 0.01) : U.store.get('zoom:' + bookId, null);
    const upright = !st.land && (st.sc.clientWidth || window.innerWidth) < 640;
    // a laptop or a tablet, scrolling: «كبّر الكلام» ('text', where a book starts) or «الصفحة كلها» ('page')
    const wide = wideOn();
    st.wpage = zKept === 'page';
    st.fitMode = zKept === 'text' || st.wpage || (zKept == null && (upright || wide));
    st.autoFit = st.holdPaint = st.fitMode && (upright || wide || st.spreadPref);
    // a spread opening at its home with the words across: where it lands once that size is known (spreadFit)
    if (st.spreadPref && st.fitMode) st.land0 = { p: start, y: opts.page && opts.y != null ? +opts.y || 0 : null, nid: opts.flash && opts.page ? opts.flash : null, pl: (!opts.page || (place && opts.page === place.p)) && place && place.p === start ? place : null, fresh: !opts.page && !(place && place.p) };
    const zNum = typeof zKept === 'number' ? zKept : null;
    // page by page (one page): the whole page unless this book was zoomed past it by hand. A kept 1 is the page
    // width an older setWay saved before the fit (it reopened at 185–202% and swipes didn't turn): healed here;
    // a book never opened this way opens whole too (the last zoom may be another way's)
    const pagedHand = st.pagedPref && !st.spreadPref && !st.fitMode;
    const z0 = st.fitMode ? (st.pagedPref ? 0.01 : 1) : pagedHand ? (zNum != null && Math.abs(zNum - 1) > 0.002 ? zNum : 0.01) : zNum != null ? zNum : +prefs.zoom || 1;
    const [zMin, zMax] = zoomRange();
    if (st.pagedPref) {
      if (z0 > st.fitZ * 1.02) {
        st.paged = false; // «صفحتين» stays a spread, in rows
        root.querySelector('.rd').classList.remove('paged');
        st.zoom = Math.min(z0, zMax);
        geom();
      }
    } else if (Math.abs(z0 - 1) > 0.002) {
      st.zoom = U.clamp(z0, zMin, zMax);
      geom();
    }
    zoomUi();
    // «كمّل» (from Today, the book or here) opens on the page of «وقفت هنا»: back to that very line (and, zoomed
    // in, that part of it), not the top of the page
    if (opts.flash && opts.page) goToNote(start, opts.flash); // «افتح الصفحة» of a note: at the note itself
    else if (opts.page && opts.y != null && !st.paged) goToY(start, +opts.y || 0); // a heading from the contents
    else if ((!opts.page || (place && opts.page === place.p)) && place && place.p === start && !st.paged && (place.y > 0.02 || place.x != null)) {
      // put the «وقفت هنا» line a third of the way down the screen
      if (rows()) landOn(start, place.y || 0, place.x);
      else if (wideX() && (place.x != null || atText())) restoreAnchor(Object.assign({ p: start, fy: place.y || 0, ay: st.sc.clientHeight * 0.3 }, atText() ? fitX(start) : { fx: place.x, ax: st.sc.clientWidth / 2 }));
      else st.sc.scrollTop = Math.max(0, st.tops[start] + place.y * st.hs[start] - st.sc.clientHeight * 0.3);
      update();
    } else {
      // «صفحتين» opened with no page or line to go to: the first page of the spread not read yet (§4)
      if (st.spread && !opts.page && !(place && place.p)) {
        if (rows()) goTo(firstUnread(slotOf(start)), false);
        else {
          st.aim = -1;
          jumpTo(slotY(start));
          update();
        }
      } else goTo(start, false);
      st.atTop = st.spread ? 0 : start; // at the page's top: once its blank top is trimmed, the page starts under the bar again (a spread trims nothing)
    }
    st.browsing = noteVisit ? start !== st.front : start > st.front + 2 || start < st.front - 1;
    browseUi();
    chrome();
    // the usage counter (usage.js): a book opened, and the way it opened in (rd.scroll / rd.paged / rd.spread)
    if (A.Use) A.Use.hit('rd.open'), A.Use.hit('rd.' + st.way);
    // the file's own contents (its outline), once, for «الفهرس»
    if (!book.toc) setTimeout(() => st && st.bookId === bookId && !st.book.toc && tocList(), 2500);
    D.presence({ b: bookId, p: start });
    st.tick = setInterval(tick, 1000 / speed);
    st.flushT = setInterval(() => flush(), 12000);
    st.onVis = () => {
      if (document.hidden) {
        motionOff();
        savePlace();
        flush();
      } else keepAwake(true);
    };
    document.addEventListener('visibilitychange', st.onVis);
    st.onResize = U.debounce(() => {
      if (!st) return;
      fitSub(); // the chapter's name under the title: its whole name again when there is room
      if (st.zm) zoomMenu(false); // the ٪ pill's menu: its place under the pill changed
      // Android shrinks the viewport for the keyboard. Keep the way the book was held while typing.
      const shape = window.innerWidth >= 560 && document.activeElement?.matches('input, textarea') ? st.shape : shapeNow();
      const land = shape === 'land';
      let home = null; // «صفحتين» staying a spread on another way of holding the screen: that way's zoom
      if (land !== st.land || shape !== st.shape) {
        const turned = land !== st.land;
        st.land = land;
        st.shape = shape;
        st.root.querySelector('.rd').classList.toggle('land', land);
        if (turned) placeEye(), dockOpen(!!st.root.querySelector('.rd.sel-picking'));
        if (land) hideOrient();
        // sideways, upright and wide each keep their own way of going through the pages
        const want = wayOf(shape);
        if (want !== st.way) setWay(want, true);
        else if (st.spreadPref) (home = spreadKept(U.store.get('zoomS:' + st.bookId, null), shape)), (st.mapFrom = null);
        if (turned) redrawOverlays(); // the marks' places follow the new page size
        if (turned && st.panel && st.ptab === 'pics') renderPanel();
      }
      // The panel beside the page would turn into a sheet covering most of it (a tablet turned upright, a window
      // made narrow): it closes, keeping «left open» (rdPanelPin), and comes back when there is room beside it again
      const beside = sidePanel();
      if (st.panel && st.panelSide && !beside) togglePanel(false), (st.panelAway = true);
      else if (beside && st.panelAway) (st.panelAway = false), st.panel || togglePanel(true);
      st.panelSide = beside;
      relayout();
      if (home != null) spreadHome(home);
      else if (st.fitMode && !st.paged) fitText('refit'); // turned sideways or back: fit the words to this screen
      chrome();
    }, 150);
    window.addEventListener('resize', st.onResize);
    st.onBlurInput = (e) => { if (e.target.matches('input, textarea') && st.shape !== shapeNow()) st.onResize(); };
    document.addEventListener('focusout', st.onBlurInput);
    keepAwake(true);
    sysRefresh();
    if (A.Sys && R.fullPref()) A.Sys.fullscreen(true);
    if (R.orientPref() !== 'auto' && A.Sys && A.Sys.orient(R.orientPref())) st.oriented = true;
    // On the first reading visit the pen tip has the screen to itself. The other offers keep their flags.
    if (U.store.get('tip:reader:' + S.me, false)) {
      if (!st.oriented) askLandscape();
      offerFocus();
      sizeHint();
    }
    try {
      const sOpen = st;
      await prepareSource();
      if (!st || st !== sOpen) return;
      const s0 = st;
      if (st.autoFit) {
        // the first paint waits (a moment at most, once the file is here) for «على قد الكلام», so the page
        // doesn't draw at one size and jump to another
        await loadPart(partOf(st.cur)).catch(() => {});
        if (st !== s0) return;
        await Promise.race([fitText('auto'), new Promise((r) => setTimeout(r, 1500))]);
        if (st !== s0) return;
      }
      if (!st.paged) {
        // scrolling: the pages on screen come without their blank top and bottom from the first paint
        await loadPart(partOf(st.cur)).catch(() => {});
        if (st !== s0) return;
        await Promise.race([Promise.all([st.cur - 1, st.cur, st.cur + 1].filter((p) => p >= 1 && p <= st.N).map((p) => pageLines(p))), new Promise((r) => setTimeout(r, 700))]);
        if (st !== s0) return;
        clearTimeout(st.retrimT);
        retrim();
        if (st.atTop && !st.userAt && !st.paged) goTo(st.atTop, false);
      }
      st.atTop = 0;
      st.holdPaint = false;
      update();
      A.V.pageHint();
      if (!st.autoFit) textBounds().then(() => st === s0 && zoomUi());
    } catch (e) {
      console.warn(e);
      if (st) st.holdPaint = false;
      showError(e);
    }
  };

  R.close = (silent) => {
    A.Selection.close();
    if (!st) return;
    if (A.Turn) A.Turn.clear();
    if (st.swOff) st.swOff(); // a finger still down on a page
    clearTimeout(st.peekT);
    A.V.hideHint();
    if (A.Hd) A.Hd.closeCard();
    if (A.InkO) A.InkO.closeCard();
    A.V.histDrop(R.hist);
    R.hist = null;
    const summary = !silent && (st.sessionPages >= 3 || st.activeSecs >= 60) ? { bookId: st.bookId, pages: st.sessionPages, secs: st.activeSecs } : null;
    const focus = st.focus; // a focus session still on: count it, and let the messages it held show now
    if (focus && !focus.ended) {
      focus.pages = Math.max(0, st.sessionPages - focus.p0);
      focusRecord();
    }
    clearTimeout(st.offerT);
    clearTimeout(st.focusPopT);
    clearTimeout(st.szT);
    if (st.szOff) document.removeEventListener('pointerdown', st.szOff, true);
    if (st.mvOff) st.mvOff();
    if (A.Ink) A.Ink.detach(); // it saves what is still waiting
    savePlace();
    flush();
    if (st.oriented && A.Sys) A.Sys.orient('auto');
    clearTimeout(st.orientT);
    clearInterval(st.tick);
    clearInterval(st.flushT);
    clearTimeout(st.tapT);
    clearTimeout(st.faceT); // the facing-page pill's 6 s
    keepAwake(false);
    document.removeEventListener('visibilitychange', st.onVis);
    window.removeEventListener('resize', st.onResize);
    document.removeEventListener('focusout', st.onBlurInput);
    if (st.barsRO) st.barsRO.disconnect();
    document.removeEventListener('keydown', onKey);
    for (const el of st.els.values()) freeEl(el);
    for (const p of st.parts) if (p.pdf) p.pdf.destroy().catch(() => {});
    const root = st.root;
    st.boat?.close();
    root.innerHTML = '';
    root.hidden = true;
    document.body.classList.remove('reading');
    const closedId = st.bookId;
    // ---- notes70 P2 (exp-stage.js): «مسرح الختام», the one closing coordinator. true = it took this close (no classic
    // summary); false/undefined (Off, or missing) = today's close, untouched
    const expTook = !!(A.Exp && A.Exp.onReaderClose && A.Exp.onReaderClose({ bookId: st.bookId, silent: !!silent, counted: [...st.counted], pages: st.sessionPages, secs: st.activeSecs, sitId: st.sitId || '' }));
    // ---- end notes70 P2
    st = null;
    // a portion read whole here and not marked: done by itself now the book is closed (V.autoDone waits while it's open)
    if (A.V && A.V.autoDone)
      setTimeout(() => {
        const b = D.book(closedId);
        if (b) A.V.autoDone(b);
      }, 1500);
    if (A.Sys) A.Sys.fullscreen(false);
    sysRefresh();
    D.presence({ b: null, p: null });
    if (!silent) A.V && A.V.render();
    if (summary && !expTook && A.V && A.V.sessionSummary) setTimeout(() => A.V.sessionSummary(summary), 250);
    if (focus) releaseHeld(focus.held, summary ? 600 : 300);
  };

  /* Local copy previously opened from this device replaces the network parts. */
  async function prepareSource() {
    // the session that asked (notes67 bug climb): a book closed, or another opened, while the cache answers never
    // gets this file
    const s0 = st;
    const local = await U.cache.get('lb:' + s0.bookId);
    if (st !== s0) return;
    if (local) {
      s0.parts = [{ id: 'local', from: 1, to: s0.N, local, pdf: null, loading: null }];
      return;
    }
    if (!s0.parts.length) throw Object.assign(new Error('noparts'), { code: 'noparts' });
  }

  function partOf(p) {
    return st.parts.find((x) => p >= x.from && p <= x.to) || st.parts[st.parts.length - 1];
  }

  function loadPart(part) {
    if (part.pdf) return Promise.resolve(part.pdf);
    if (part.failed) return Promise.reject(part.failed);
    if (part.loading) return part.loading;
    const s0 = st;
    part.loading = (async () => {
      showLoading(true, 0, part);
      let buf;
      if (part.local) buf = part.local;
      else buf = await R.partBytes(part, (f) => s0 === st && showLoading(true, f, part));
      const pdf = await R.openPdf(new Uint8Array(buf.slice(0)));
      if (s0 !== st) {
        pdf.destroy().catch(() => {});
        throw new Error('closed');
      }
      part.pdf = pdf;
      showLoading(false);
      setTimeout(() => s0 === st && healQuotes(part).catch(() => {}), window.NAQRA_HEAL_WAIT || 8000);
      return pdf;
    })();
    part.loading.catch((e) => {
      part.loading = null;
      if (e.message !== 'closed') part.failed = e;
      if (s0 === st && e.message !== 'closed') showError(e);
    });
    return part.loading;
  }

  /* My quotes read off this file before its joined letters came right (scripts/patch-pdf-worker.js) are read once more,
     quietly, while the book is open: only words whose own letters are on the page in another order change
     (Selection.heal), in the kept words and in the «…» an «اقتباس» wrote. Once per file and phone. */
  async function healQuotes(part) {
    const s0 = st, b = st.bookId, key = 'quoteHeal:' + b;
    if (U.store.get(key, []).includes(part.from) || !D.canWrite() || !D.fresh() || navigator.onLine === false) return;
    const S2 = A.Selection, mine = (n) => n && n.b === b && n.page >= part.from && n.page <= part.to && /[\u0620-\u064a]/.test(n.rect?.quote || '');
    const list = [...S.notes.values()].filter((n) => mine(n) && n.by === S.me).map((n) => ({ n, id: n.id }))
      .concat(Object.entries(S.priv?.notes || {}).filter(([, n]) => mine(n)).map(([id, n]) => ({ n, id, priv: true })));
    const read = new Map();
    const lines = async (p) => {
      if (p < part.from || p > part.to) return [];
      if (!read.has(p)) read.set(p, R.textLines(await part.pdf.getPage(p - part.from + 1)));
      return read.get(p);
    };
    for (const { n, id, priv } of list) {
      const ps = [...new Set([n.page, ...(n.rect.bands || []).map((x) => x.p)])].filter(Number.isInteger);
      const words = S2.pageWords((await Promise.all(ps.map(lines))).flat());
      if (s0 !== st) return;
      if (!words.all.size) continue;
      const quote = S2.heal(n.rect.quote, words), c = S2.cited(n.text), c2 = c && S2.heal(c, words);
      const patch = {};
      if (quote !== n.rect.quote) patch.rect = { ...n.rect, quote };
      if (c && c2 !== c && String(n.text).includes(c)) patch.text = n.text.replace(c, () => c2);
      if (!Object.keys(patch).length) continue;
      if (priv) await D.privUpdate((cur) => (cur.notes?.[id] ? { ...cur, notes: { ...cur.notes, [id]: { ...cur.notes[id], ...patch } } } : cur));
      else await D.update('notes/' + id, patch);
      if (s0 !== st) return;
      await new Promise((r) => setTimeout(r, 30));
    }
    U.store.set(key, [...U.store.get(key, []), part.from]);
  }

  /* ---------- geometry ---------- */
  function size(p) {
    if (st.sizeFix[p]) return st.sizeFix[p];
    const b = st.book;
    const s = b.sizes && b.sizes[p - 1];
    return s || b.size || [595, 842];
  }
  function geom() {
    motionOff(); // the pages are about to move: a turn's film ends first
    const avail = st.sc.clientWidth || window.innerWidth;
    const gutter = avail < 640 ? 6 : 28;
    st.gutter = gutter;
    st.baseW = Math.max(220, Math.min(avail - gutter * 2, 940));
    const rd = st.root && st.root.querySelector('.rd');
    if (rd) rd.classList.toggle('booky', bookLook());
    st.crop = pagedCrop() ? { off: ((bookRTL() ? -1 : 1) * (MARGIN_S - MARGIN_E)) / 2 } : null;
    if (rd) rd.classList.toggle('crop', !!st.crop);
    st.fitZ = fitZoom();
    if (st.paged) st.zoom = st.fitZ;
    const N = st.N;
    st.tops = new Float64Array(N + 2);
    st.ws = new Float64Array(N + 2);
    st.hs = new Float64Array(N + 2);
    st.cy = new Float64Array((N + 2) * 2); // page by page: 0 (no trim)
    for (let p = 0; p <= N + 1; p++) st.cy[p * 2 + 1] = 1;
    let y = Math.max(topPad(), sceneRoom() && sceneRoom() + 8);
    let maxW = 0;
    for (const e of st.pagesEl.querySelectorAll('.pg-end')) e.remove();
    if (st.spread && !st.paged) {
      // «صفحتين» zoomed in (rows): spreads one under another, 14px apart, free scrolling both ways; the widest page of
      // a pair is baseW × zoom (as scrolling), one scale for the pair, tops level, no trimming (facing pages stay
      // level); the spine is the middle of the layout, each page on its own side; the plain look
      if (rd) rd.classList.remove('booky');
      st.sc.style.scrollPaddingTop = st.sc.style.scrollPaddingBottom = '';
      const b = spreadBox();
      const S = slotOf(N) + 1;
      st.lx = new Float64Array(N + 2);
      st.pairH = new Float64Array(S);
      st.rowTop = new Float64Array(S);
      const ks = [];
      let wMax = 0;
      for (let s = 0; s < S; s++) {
        const pr = pairOf(s);
        ks[s] = (st.baseW * st.zoom) / Math.max(...pr.map((q) => size(q)[0]));
        for (const q of pr) wMax = Math.max(wMax, Math.round(size(q)[0] * ks[s]));
      }
      // sideways the rails lie over the scroller: once the pages scroll across, room at both ends to bring a page's
      // outer edge out from under them (a spread that fits the screen stays still: a swipe turns at once)
      const padL = st.land ? b.x0 : 0, padR = st.land ? avail - b.x1 : 0, base = wMax * 2 + gutter * 2;
      const inner = base > avail ? base + padL + padR : avail;
      const mid = inner > avail ? Math.round(padL + (inner - padL - padR) / 2) : b.mid;
      for (let s = 0; s < S; s++) {
        st.rowTop[s] = y;
        let hp = 0;
        for (const q of pairOf(s)) {
          const [w0, h0] = size(q);
          st.ws[q] = Math.round(w0 * ks[s]);
          st.hs[q] = Math.round(h0 * ks[s]);
          st.tops[q] = y;
          st.lx[q] = sideOf(q) === 'r' ? mid : mid - st.ws[q];
          hp = Math.max(hp, st.hs[q]);
        }
        st.pairH[s] = hp;
        y += hp + 14;
      }
      st.tops[N + 1] = y;
      st.totalH = y + botPad();
      maxW = inner - gutter * 2;
    } else if (st.spread) {
      st.rowTop = null;
      // «صفحتين»: one open book per screen-high slot, the pair fitted between the bars (and the rails sideways) at
      // one scale, tops level; the spine is the middle of the room and each page keeps its own side of it (a page
      // alone, the cover or a last page, too: in the book look the inside of the board shows beside it)
      const b = spreadBox();
      const H = (st.slotH = b.H);
      st.sc.style.scrollPaddingTop = b.tH + 'px';
      st.sc.style.scrollPaddingBottom = b.bH + 'px';
      const S = slotOf(N) + 1;
      st.lx = new Float64Array(N + 2);
      st.pairH = new Float64Array(S);
      for (let s = 0; s < S; s++) {
        const pr = pairOf(s);
        const k = spreadK(s, b);
        const hp = Math.round(Math.max(...pr.map((q) => size(q)[1])) * k);
        const mid = Math.round((b.room - hp) / 2), top = s * H + b.tH + mid + sceneDrop(mid, hp, b.tH, b.room - b.frame);
        st.pairH[s] = hp;
        for (const q of pr) {
          const [w0, h0] = size(q);
          st.ws[q] = Math.round(w0 * k);
          st.hs[q] = Math.round(h0 * k);
          st.tops[q] = top;
          st.lx[q] = sideOf(q) === 'r' ? b.mid : b.mid - st.ws[q];
        }
        if (pr.length === 1) {
          const q = pr[0], e = document.createElement('div');
          e.className = 'pg-end';
          e.dataset.side = sideOf(q) === 'r' ? 'l' : 'r';
          Object.assign(e.style, { top: top + 'px', left: (sideOf(q) === 'r' ? b.mid - st.ws[q] : b.mid) + 'px', width: st.ws[q] + 'px', height: st.hs[q] + 'px' });
          e.style.setProperty('--stack', stackOf(q, sideOf(q)) + 'px'); // its board as thick as its page's
          st.pagesEl.appendChild(e);
        }
      }
      st.tops[N + 1] = S * H;
      st.totalH = S * H;
    } else if (st.paged) {
      // One page per screen-high slot, fitted like a printed page into the room between the bars (they hide on a
      // tap; the page stays put). The scroller's snap padding is the bars, so a page snaps to that room.
      const H = (st.slotH = st.sc.clientHeight || window.innerHeight);
      const [tH, bH] = barRoom();
      const room = H - tH - bH;
      st.sc.style.scrollPaddingTop = tH + 'px';
      st.sc.style.scrollPaddingBottom = bH + 'px';
      const frame = bookLook() ? 22 : 0; // the cover board and the stack of page edges around each page
      const yb = (st.tbx && st.tbx.y) || [0, 1];
      if (st.crop) st.crop.room = room;
      for (let p = 1; p <= N; p++) {
        const [w0, h0] = size(p);
        let w, top;
        if (st.crop) {
          // upright on a phone, «على قد الكلام»: the words across the screen (the white margins left outside it),
          // as long as the printed block still fits between the bars; that block is what sits in the middle
          const wCol = (avail - MARGIN_S - MARGIN_E) / colW();
          const wBlock = ((room - 12) * w0) / (h0 * Math.max(0.2, yb[1] - yb[0]));
          w = Math.round(Math.min(wCol, wBlock, avail * 1.9, (H * w0) / h0));
          const h = Math.round((w * h0) / w0);
          top = h <= room ? (room - h) / 2 : U.clamp((room - (yb[1] - yb[0]) * h) / 2 - yb[0] * h, -tH, H - tH - h);
        } else {
          w = Math.round(Math.min(st.baseW - frame * 2, ((room - 12 - frame * 2) * w0) / h0));
          top = (room - Math.round((w * h0) / w0)) / 2;
        }
        const h = Math.round((w * h0) / w0);
        top += sceneDrop(top, h, tH, room - frame);
        st.tops[p] = (p - 1) * H + tH + Math.round(top);
        st.ws[p] = w;
        st.hs[p] = h;
        if (w > maxW) maxW = w;
      }
      st.tops[N + 1] = N * H;
      st.totalH = N * H;
      if (st.crop) maxW = 0; // the scroller stays the screen's width: the margins are cut off, not scrolled to
    } else {
      st.sc.style.scrollPaddingTop = st.sc.style.scrollPaddingBottom = '';
      const mk = marksMap();
      for (let p = 1; p <= N; p++) {
        const [w0, h0] = size(p);
        const w = Math.round(st.baseW * st.zoom * Math.min(1, Math.max(0.6, w0 / (size(1)[0] || w0))));
        const h = Math.round((w * h0) / w0);
        // the page's blank top and bottom stay out of the way: only the band from its first ink to its last shows
        // (st.cy: where that band starts and ends, in fractions of the page); tops[p] is where the whole page would
        // start, so a place on the page is still tops[p] + y × its height
        const [a, b] = trimOf(p, mk, w, h);
        st.cy[p * 2] = a;
        st.cy[p * 2 + 1] = b;
        st.tops[p] = y - Math.round(a * h);
        st.ws[p] = w;
        st.hs[p] = h;
        y += Math.round((b - a) * h) + GAP;
        if (w > maxW) maxW = w;
      }
      st.tops[N + 1] = y;
      st.totalH = y + botPad();
    }
    // zoomed in on a book whose odd and even pages have their words in different places: each page moves so the
    // words of every page sit one under the other (no side-to-side hunt from one page to the next)
    st.shiftX = !st.paged && !st.spread && st.zoom > 1.01 && twoCols();
    st.colRef = st.shiftX ? (colMid(1) + colMid(2)) / 2 : 0.5;
    const extra = st.shiftX ? Math.ceil(Math.abs(colMid(1) - colMid(2)) * maxW) : 0;
    st.innerW = Math.max(avail, maxW + gutter * 2 + extra);
    st.pagesEl.style.height = st.totalH + 'px';
    st.pagesEl.style.width = st.innerW + 'px';
    if (st.crop || (st.spread && st.paged)) st.sc.scrollLeft = 0; // cut to the words, or both pages whole: nothing to scroll sideways (a zoom before may have left some)
    for (const [p, el] of st.els) placeEl(p, el), tbQueue(p); // the turn buttons: the marks measured at the new size
  }
  /* Upright on a phone: a narrow screen, where the words' size is what counts */
  const narrow = () => !!st && !st.land && (st.sc.clientWidth || window.innerWidth) < 640;
  /* A laptop or a tablet (the reading area ≥ 800px wide, not a phone held sideways): scrolling opens at a
     comfortable size, the body letters about a phone's, not the page width. Two homes there, kept per book:
     «كبّر الكلام» ('text', the default) and «الصفحة كلها» ('page', st.wpage: the whole page in the screen's height). */
  // (every tablet held upright counts too, its short side ≥600px: a 768 iPad gets what an 820 one does)
  const wideRead = () => !!st && !!st.sc && !st.land && ((st.sc.clientWidth || window.innerWidth) >= 800 || (window.innerWidth >= 600 && window.innerHeight > window.innerWidth));
  const WIDE_PX = 19.5, WIDE_CAP = 860;
  /* The zoom of «كبّر الكلام» on a wide screen: the body letters at WIDE_PX (st.tbx.em), the page no wider than
     WIDE_CAP and the words with the marks' margins inside the screen; a scan (no letters known): the page at
     WIDE_CAP. Upright (a tablet) the page width stays while its letters are big enough there. Never smaller than
     the whole page. */
  function wideZoom() {
    const avail = st.sc.clientWidth || window.innerWidth;
    const em = st.tbx && st.tbx.em;
    if (window.innerHeight > window.innerWidth && (!em || em * st.baseW >= 17)) return 1;
    let w = Math.min(em ? WIDE_PX / em : WIDE_CAP, WIDE_CAP);
    w = Math.min(w, st.tb ? (avail - MARGIN_S - MARGIN_E) / colW() : st.baseW);
    return Math.max(st.pageZ || 0, Math.round((w / st.baseW) * 1000) / 1000);
  }
  /* The book look (cover board, page edges) needs room around the page: sideways or on a wide screen. Upright on
     a phone the page takes the whole width instead (the choice stays, for when there is room). */
  const bookLook = () => R.bookPref() && !narrow();
  /* Page by page cut to the words: upright on a phone with «على قد الكلام» on */
  const pagedCrop = () => !!st.paged && !!st.fitMode && !!st.tb && narrow();
  const colMid = (p) => {
    const c = colOf(p) || [0, 1];
    return (c[0] + c[1]) / 2;
  };
  /* Where page p starts across the scroller */
  function pageLeft(p) {
    if (st.spread && st.lx) return st.lx[p];
    const w = st.ws[p];
    if (st.crop) return st.innerW / 2 + st.crop.off - colMid(p) * w;
    return (st.innerW - w) / 2 + (st.shiftX ? (st.colRef - colMid(p)) * w : 0);
  }
  /* Book look: each page is one side of a leaf. In an Arabic book the even pages are right-hand pages (page
     edges on the right) and the odd ones left-hand pages; the other way round in an English book. The stack
     of edges grows on the side the pages pile up: read pages on the side you turn them to. */
  function sideOf(p) {
    const odd = (p + ((st && st.pairShift) || 0)) % 2 === 1;
    return bookRTL() ? (odd ? 'l' : 'r') : odd ? 'r' : 'l';
  }
  /* «صفحتين»: which pages face each other. The file's page 1 is the cover, alone (pairShift 0); then 2–3, 4–5, … A
     slot is one spread; reading order inside it is the lower page first (the right page in an Arabic book). */
  const slotOf = (p) => (p - st.pairShift) >> 1;
  function pairOf(s) {
    const a = 2 * s + st.pairShift;
    return [a, a + 1].filter((q) => q >= 1 && q <= st.N);
  }
  const mateOf = (p) => pairOf(slotOf(p)).find((q) => q !== p) || 0;
  const slotY = (p) => (st.spread ? slotOf(p) : p - 1) * st.slotH;
  /* rows: the spread zoomed in (both pages side by side, one spread under another, free scrolling both ways) */
  const rows = () => !!st && !!st.spread && !st.paged && !!st.rowTop;
  function slotAt(y) {
    if (!rows()) return U.clamp(Math.floor(y / st.slotH), 0, slotOf(st.N));
    let lo = 0, hi = st.rowTop.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (st.rowTop[m] <= y) lo = m;
      else hi = m - 1;
    }
    return lo;
  }
  /* the pages on screen: both pages of the spread while both are in view (st.both), or the one page */
  const onScreen = () => (st.spread && st.both ? pairOf(slotOf(st.cur)) : [st.cur]);
  /* the pages are wider than the screen: where a place keeps its x and a jump scrolls sideways (one page: zoomed in;
     a spread: two pages are wider than the screen at any zoom over the whole spread) */
  const wideX = () => (st.spread ? !st.paged && st.innerW > st.sc.clientWidth + 2 : st.zoom > 1.01);
  /* letters big enough to read (§4): under about 6px (a scan: a page under 220px wide) nothing counts in a spread */
  const legible = () => {
    const px = bodyPx(st.cur);
    return px ? px >= 6 : st.ws[st.cur] >= 220;
  };
  /* where the room for the words is across the screen: the rails sideways; cx its middle */
  function roomX() {
    const b = spreadBox();
    return { x0: b.x0, x1: b.x1, w: b.x1 - b.x0, cx: (b.x0 + b.x1) / 2 };
  }
  /* page q's words across the scroller, [from, to] in px */
  function colPx(q) {
    const c = colOf(q) || [0, 1];
    return [st.lx[q] + c[0] * st.ws[q], st.lx[q] + c[1] * st.ws[q]];
  }
  /* both columns of the pair fit across the room together (90% of each in view when centred) */
  function fitsBoth(pr) {
    const a = Math.min(...pr.map((q) => colPx(q)[0])), b = Math.max(...pr.map((q) => colPx(q)[1]));
    return b - a <= roomX().w * 1.02;
  }
  /* the sideways scroll that shows page q's words: centred (a little towards the line's end, for the marks' column)
     when they fit, else from the start of the line; both: the two columns centred together */
  function colLeft(q, both) {
    const r = roomX();
    if (both) {
      const pr = pairOf(slotOf(q));
      return (Math.min(...pr.map((x) => colPx(x)[0])) + Math.max(...pr.map((x) => colPx(x)[1]))) / 2 - r.cx;
    }
    const [a, b] = colPx(q);
    if (b - a + MARGIN_S + MARGIN_E <= r.w) return (a + b) / 2 - (r.cx + ((bookRTL() ? -1 : 1) * (MARGIN_S - MARGIN_E)) / 2);
    return bookRTL() ? b + MARGIN_S - r.x1 : a - MARGIN_S - r.x0;
  }
  /* §3, the reading step in rows: the stops of slot s in reading order — bands down the first page, then down the
     second (both columns across: the same bands again for the second page). A band is the room less two lines,
     cut from the text block, the last one ending at its foot. */
  function stopsOf(s, single = false) {
    const pr = pairOf(s), H = st.sc.clientHeight;
    const [tH, bH] = barRoom();
    const room = Math.max(80, H - tH - bH - 12), band = Math.max(40, room - Math.max(40, H * 0.12));
    const yb = (st.tbx && st.tbx.y) || [0, 1];
    const both = !single && pr.length > 1 && fitsBoth(pr);
    const out = [];
    for (const q of pr) {
      // both columns across and the words of a page in one band (a wide screen's «كبّر الكلام»): one stop, the spread
      if (both && q !== pr[0] && out.length === 1) break;
      const hq = both ? Math.max(...pr.map((x) => st.hs[x])) : st.hs[q];
      const a = st.tops[q] + yb[0] * hq, b = st.tops[q] + yb[1] * hq;
      const left = colLeft(q, both);
      const mid = both && b - a <= room ? (room - (b - a)) / 2 : 0; // that band: the block in the middle of the room
      let y = a;
      // the previous button sits above the first words: the page's first stop shows it whole
      const head = Math.max(...(both ? pr : [q]).map((x) => {
        const e = tbOf(x).includes('pv') && st.els.get(x), v = e && parseFloat(e.style.getPropertyValue('--tbv-y'));
        return v ? U.clamp(a - (st.tops[x] + v - parseFloat(e.style.getPropertyValue('--tbv-s')) / 2), 0, 48) : 0;
      }));
      for (;;) {
        // ink: a stop that starts at the page's first words, and how much lower they may go before its last ones are cut
        const low = y > a ? 0 : b - a <= room ? room - (b - a) - mid : 1e4;
        const up = y > a ? 0 : Math.max(0, Math.min(head, low + mid) - mid);
        out.push({ p: q, top: Math.max(0, Math.round(y - tH - 6 - mid - up)), left: Math.max(0, Math.round(left)), both, ink: y > a ? null : a - Math.min(head, up + mid), low: Math.max(0, low - up) });
        if (y + room >= b - 2) break;
        y = Math.min(y + band - (y === a ? Math.max(0, sceneRoom() - tH) : 0), b - room);
      }
    }
    return out;
  }
  /* where a stop scrolls to: its place, lower when the scene would lie on the page's first words there */
  function stopTop(x) {
    const over = x.ink == null ? 0 : sceneOver(x.top);
    return over ? Math.max(0, x.top - U.clamp(Math.round(over + 6 - (x.ink - x.top)), 0, x.low)) : x.top;
  }
  /* the stop the view is at: the last stop of the page being read at or above it (the one just aimed at, while a
     glide is on its way) */
  function stopNow(ss) {
    const s = slotOf(st.cur);
    if (st.stepT && Date.now() - st.stepT.at < 900 && st.stepT.s === s && ss[st.stepT.i]) return st.stepT.i;
    const t = st.sc.scrollTop;
    let i = -1;
    ss.forEach((x, k) => x.p === st.cur && (i < 0 || x.top <= t + 12) && (i = k));
    return Math.max(0, i);
  }
  function glide(top, left) {
    st.sc.scrollTo({ top, left, behavior: reduced() ? 'auto' : 'smooth' });
  }
  /* from a page to the one facing it (zoomed in): the view glides across and up to its head (back: to its end), so the
     eye sees where the page lies. r15 had made it a jump with a short slide (a review: big letters rushing past); the
     owner wanted the glide back (2026-12-24). Less motion asked for: there at once. */
  function faceTo(m, x) {
    st.stepT = null;
    st.aim = m;
    if (!reduced()) return glide(stopTop(x), x.left);
    jumpTo(stopTop(x));
    st.sc.scrollLeft = x.left;
    update();
  }
  /* +1 / −1: the next stop in reading order (down the page, across the spine, down, then the next spread) */
  function step(dir) {
    const s = slotOf(st.cur), ss = stopsOf(s);
    const j = stopNow(ss) + dir;
    if (j < 0 || j >= ss.length) return turnSpread(dir);
    const to = ss[j];
    // both columns across: going on to the second page's bands is the sign that the eye is on it
    if (to.both && to.p !== st.cur) focusOn(to.p, true);
    st.stepT = { s, i: j, at: Date.now() };
    glide(stopTop(to), to.left);
  }
  /* rows: page p's first stop (last: its last one), at once */
  function toStop(p, last) {
    const all = stopsOf(slotOf(p)), own = all.filter((x) => x.p === p);
    const ss = own.length ? own : all; // one stop for the spread: it
    const to = last ? ss[ss.length - 1] : ss[0];
    if (!to) return;
    st.stepT = null;
    jumpTo(stopTop(to));
    st.sc.scrollLeft = to.left;
  }
  /* rows: line fy of page p a third down the screen, its words across (fx: that spot of the line in the middle) */
  function landOn(p, fy, fx, ay) {
    const sc = st.sc;
    st.stepT = null;
    jumpTo(Math.max(0, st.tops[p] + fy * st.hs[p] - sc.clientHeight * (ay || 0.3)));
    const pr = pairOf(slotOf(p)), both = pr.length > 1 && fitsBoth(pr);
    sc.scrollLeft = fx != null && !colFits(p) ? pageLeft(p) + fx * st.ws[p] - roomX().cx : colLeft(p, both);
  }
  /* page p's words fit across the room (with the marks' margins), or both pages' together */
  function colFits(p) {
    const pr = pairOf(slotOf(p));
    if (pr.length > 1 && fitsBoth(pr)) return true;
    const [a, b] = colPx(p);
    return b - a + MARGIN_S + MARGIN_E <= roomX().w;
  }
  /* §4 in a spread: the page being read now. Both whole (slots) or both columns in view: reading order (focusNow) and
     the second pass (down past 60% of a spread taller than the screen and back above 30%: the second page). Zoomed
     onto one page: the page under the eye-line (the middle across, a third down), sticky until the other page
     covers more than 60% of the screen's width. */
  function spreadCur(top, h) {
    const eye = top + h * 0.33, s = slotAt(eye), pr = pairOf(s);
    if (st.paged || !st.rowTop) {
      st.both = true;
      return focusNow(s);
    }
    const sc = st.sc, L0 = sc.scrollLeft, W = sc.clientWidth;
    const inView = (a, b) => Math.max(0, Math.min(L0 + W, b) - Math.max(L0, a));
    st.both = pr.every((q) => { const [a, b] = colPx(q); return inView(a, b) >= 0.9 * (b - a); });
    if (st.both) {
      const c = focusNow(s);
      const v = st.vis && st.vis.slot === s ? st.vis : null;
      if (v && pr.length > 1 && c === pr[0] && st.pairH) {
        const f = (eye - st.rowTop[s]) / Math.max(1, st.pairH[s]);
        if (f > 0.6 && st.pairH[s] > h) v.deep = true;
        else if (v.deep && f < 0.3) return pr[1];
      }
      return c;
    }
    if (st.aim > 0 && pr.includes(st.aim)) {
      const a = st.aim;
      st.aim = 0;
      return a;
    }
    if (st.aim && !pr.includes(st.aim)) st.aim = 0;
    const vis = (q) => inView(st.lx[q], st.lx[q] + st.ws[q]);
    if (pr.includes(st.cur)) {
      const o = pr.find((q) => q !== st.cur);
      return o && vis(o) > 0.6 * W ? o : st.cur;
    }
    const x = L0 + W / 2;
    return pr.find((q) => x >= st.lx[q] && x <= st.lx[q] + st.ws[q]) || pr.slice().sort((a, b) => vis(b) - vis(a))[0];
  }
  /* The room a spread has: between the bars (upright, wide) or the rails (a phone sideways), less the frame and room
     beside it (the mouse's round arrows on a laptop); mid is the spine. */
  function spreadBox() {
    const avail = st.sc.clientWidth || window.innerWidth;
    const H = st.sc.clientHeight || window.innerHeight;
    const [tH, bH] = barRoom();
    const frame = bookLook() ? 22 : 0;
    let x0 = 0, x1 = avail;
    if (st.land && st.root) {
      // the rails lie over the scroller: the spread sits between them
      for (const r of st.root.querySelectorAll('.rd-top, .rd-bot')) {
        const l = r.offsetLeft - st.sc.offsetLeft;
        if (l + r.offsetWidth / 2 < avail / 2) x0 = Math.max(x0, l + r.offsetWidth);
        else x1 = Math.min(x1, l);
      }
    }
    const pad = st.land ? 8 : fine() && window.innerWidth >= 600 ? 76 : st.gutter || 28;
    return { H, tH, bH, x0, x1, room: H - tH - bH, frame, mid: Math.round((x0 + x1) / 2), half: Math.max(60, (x1 - x0) / 2 - frame - pad) };
  }
  /* one scale for the pair: both pages (and the frame) fit across their halves and between the bars */
  function spreadK(s, b) {
    const pr = pairOf(s);
    const w = Math.max(...pr.map((q) => size(q)[0])), h = Math.max(...pr.map((q) => size(q)[1]));
    return Math.max(0.05, Math.min(b.half / w, (b.room - 12 - b.frame * 2) / h));
  }
  function stackOf(p, side) {
    const readSide = bookRTL() ? 'r' : 'l';
    const n = Math.max(1, st.N - 1);
    const f = side === readSide ? (p - 1) / n : (st.N - p) / n;
    return 2 + Math.round(f * 8);
  }
  /* Zoom (1 = fit width) at which the whole page fits on screen: what page-by-page mode shows. Zooming in
     from there grows the page from that size, so the change from page-by-page to free scrolling never jumps. */
  /* The height the bars take at the top and the bottom of the screen, upright (sideways they are side rails):
     what page-by-page leaves free for the page. A «خلّصته» prompt above the dock doesn't count (it comes and goes). */
  function barRoom() {
    if (!st || !st.root) return [0, 0];
    if (st.land) return [sceneMode() === 'stay' ? sceneRoom() : 0, st.inkRoom || 0];
    const top = st.root.querySelector('.rd-top'), bot = st.root.querySelector('.rd-bot');
    const pr = st.root.querySelector('#rd-prompt');
    const prH = pr && !pr.hidden ? pr.offsetHeight + 8 : 0;
    // nor the dock's second row (the tools, open for a moment)
    const row2 = st.root.querySelector('.rd.dock-open .rd-tools');
    const r2H = row2 ? row2.offsetHeight + 4 : 0;
    return [top ? top.offsetHeight : 0, bot ? Math.max(0, bot.offsetHeight - prH - r2H) : 0];
  }
  /* The zoom of page-by-page: the whole page, or (upright on a phone, «على قد الكلام») the words across the screen.
     st.pageZ is the whole page: what «ملء العرض» goes back to and what the % counts from. */
  function fitZoom() {
    if (st.spreadPref && st.root) {
      // «صفحتين»: the pair whole; the number is still the page's width over baseW, so zooming in to free scrolling
      // goes on from the same size
      const p = st.cur || 1;
      const wm = Math.max(...pairOf(slotOf(p)).map((q) => size(q)[0])); // the widest of the pair: what rows size by
      st.pageZ = U.clamp((spreadK(slotOf(p), spreadBox()) * wm) / st.baseW, 0.1, 1);
      return st.pageZ;
    }
    const [w0, h0] = size(st.cur || 1);
    const frame = bookLook() ? 22 : 0;
    const [tH, bH] = barRoom();
    const room = (st.sc.clientHeight || window.innerHeight) - tH - bH;
    const free = room - 12 - frame * 2;
    st.pageZ = U.clamp(Math.min(st.baseW - frame * 2, (free * w0) / h0) / st.baseW, 0.15, 1);
    if (!st.crop) return st.pageZ;
    const avail = st.sc.clientWidth || window.innerWidth;
    const yb = (st.tbx && st.tbx.y) || [0, 1];
    const H = st.sc.clientHeight || window.innerHeight;
    const w = Math.min((avail - MARGIN_S - MARGIN_E) / colW(), ((room - 12) * w0) / (h0 * Math.max(0.2, yb[1] - yb[0])), avail * 1.9, (H * w0) / h0);
    return Math.max(st.pageZ, w / st.baseW);
  }
  /* The zoom «fit» returns to: the whole page in page-by-page mode, the page width otherwise. */
  const baseZoom = () => (st.pagedPref ? st.pageZ || st.fitZ || 1 : wideRead() ? wideZoom() : 1);
  const wideOn = () => wideRead() && !st.pagedPref; // the «الصفحة كلها / كبّر الكلام» choice shows
  // «صفحتين» on a wide screen: the same choice as «الصفحتين كلهم / كبّر الكلام» ('fit' / 'text'), where the words gain
  const spWide = () => !!st && !!st.spreadPref && st.shape === 'wide' && !st.land && !!spreadTextZoom();
  const zoomRange = () => [st.spreadPref ? st.pageZ || st.fitZ : Math.min(0.5, (st.pageZ || st.fitZ) * 0.9), 4]; // a spread: never smaller than both pages whole
  const zoomText = () => L.num(Math.round((st.zoom / baseZoom()) * 100)) + (L.isAr() ? '٪' : '%');
  function placeEl(p, el) {
    const side = st.spread || (st.paged && bookLook()) ? sideOf(p) : bookRTL() ? 'r' : 'l';
    el.dataset.side = side;
    el.style.setProperty('--stack', stackOf(p, side) + 'px');
    el.style.top = st.tops[p] + 'px';
    el.style.left = Math.round(pageLeft(p)) + 'px';
    el.style.width = st.ws[p] + 'px';
    el.style.height = st.hs[p] + 'px';
    colVars(p, el);
    const yb = (st.crop && st.hs[p] > st.crop.room && st.tbx && st.tbx.y) || [0, 1];
    el.style.setProperty('--sy0', (yb[0] * 100).toFixed(2) + '%');
    el.style.setProperty('--sy1', ((1 - yb[1]) * 100).toFixed(2) + '%');
    // a spread snaps on the pair's box (a shorter page beside a taller one snaps with it)
    if (st.spread && st.pairH) el.style.setProperty('--sy1', Math.min(0, st.hs[p] - st.pairH[slotOf(p)]) + 'px');
    // scrolling: the blank top and bottom are cut off (the margins beside stay, they hold the marks)
    const a = st.cy[p * 2], b = st.cy[p * 2 + 1];
    const cut = !st.paged && (Math.abs(a) > 0.001 || Math.abs(1 - b) > 0.001);
    el.classList.toggle('trim', cut);
    el.style.clipPath = cut ? `inset(${(a * 100).toFixed(2)}% -48px ${((1 - b) * 100).toFixed(2)}% -48px round 3px)` : '';
    el.style.setProperty('--cy0', (a * 100).toFixed(2) + '%');
    el.style.setProperty('--cy1', ((1 - b) * 100).toFixed(2) + '%');
    tbPlace(p, el);
  }
  /* Where page p shows from, on the scroller: its top, less its trimmed blank top */
  const vTop = (p) => st.tops[p] + Math.round(st.cy[p * 2] * st.hs[p]);
  function pageAt(y) {
    if (st.spread) return pairOf(slotAt(y))[0];
    if (st.paged) return U.clamp(Math.floor(y / st.slotH) + 1, 1, st.N);
    let lo = 1, hi = st.N;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (vTop(mid) <= y) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  /* ---------- the blank top and bottom of a page (scrolling) ---------- */
  /* The band of page p that shows while scrolling, [from, to] in fractions of its height: from its first ink to
     its last (a page number alone at the foot or the head doesn't count), with a little paper around it, and room
     for any mark on the page (a note, a heading, a reaction, «وقفت هنا»). Measured once a page is drawn
     (measureTrim); before that the file's words say it (when it has words), else the pages measured so far. */
  const TRIM_PAD = 0.022;
  function trimOf(p, mk, w, h) {
    if (st.mode === 'ink' && A.Ink && A.Ink.WHOLE) return [0, 1]; // the pen is on: pages show whole, to write in
    if (st.spread) return [0, 1]; // «صفحتين»: facing pages stay level
    const m = st.trim.get(p);
    let a, b;
    if (m) [a, b] = m;
    else {
      const t = textSpan(p);
      if (t) [a, b] = t;
      else if (st.trimMed) [a, b] = st.trimMed;
      else return [0, 1];
    }
    const k = (mk || marksMap()).get(p);
    if (k) {
      a = Math.min(a, k[0] - 0.02);
      b = Math.max(b, k[1] + 0.02);
    }
    // «زراير التقليب»: the previous one above the words, the next one under them
    const tr = tbRoom(p, w || st.ws[p], h || st.hs[p]);
    if (tr) {
      a = Math.min(a, tr[0]);
      b = Math.max(b, tr[1]);
    }
    a = Math.max(0, a - TRIM_PAD);
    b = Math.min(1, b + TRIM_PAD);
    // hardly anything to cut: leave the page whole
    if (b - a > 0.97) (a = 0), (b = 1);
    // words out to the paper's top (foot) and its side: the turn button's room is beside the paper, above (under) it
    if (tr && tr[0] < 0) a = tr[0];
    if (tr && tr[1] > 1) b = tr[1];
    return a === 0 && b === 1 ? [0, 1] : [r4(a), r4(b)];
  }
  /* The lines of the file's words on page p, without a page number alone at the foot or the head: [top, bottom] */
  const isFolio = (l) => /^[\s\d٠-٩۰-۹\-–—.()|ivxlcdmIVXLCDM]+$/.test(l.s || '') && l.x1 - l.x0 < 0.2;
  function textSpan(p) {
    const lines = st.lineCache && st.lineCache.get(p);
    if (!Array.isArray(lines)) return null;
    const ls = lines.filter((l) => l.b > l.t);
    if (!ls.length) return null;
    while (ls.length > 1 && ls[ls.length - 1].t > 0.8 && isFolio(ls[ls.length - 1])) ls.pop();
    while (ls.length > 1 && ls[0].b < 0.2 && isFolio(ls[0])) ls.shift();
    return [Math.min(...ls.map((l) => l.t)), Math.max(...ls.map((l) => l.b))];
  }
  /* Where the marks sit on each page (the highest and lowest, fractions of its height), in one pass over the book's
     marks: they stay inside the band that shows (a note, a heading, a reaction, «وقفت هنا») */
  function marksMap() {
    const mk = new Map();
    const add = (p, y0, y1) => {
      if (!(p >= 1) || !(y0 >= 0)) return;
      const k = mk.get(p);
      y1 = Math.min(1, y1 == null ? y0 : y1);
      if (k) (k[0] = Math.min(k[0], y0)), (k[1] = Math.max(k[1], y1));
      else mk.set(p, [y0, y1]);
    };
    const note = (n) => {
      if (!(n && n.b === st.bookId && n.rect && R.showsNote(n))) return;
      add(n.page, +n.rect.y || 0, (+n.rect.y || 0) + (+n.rect.h || 0));
      // a highlight made by selection: every line it covers, on the page before too (selection.js bands)
      for (const p of [n.page - 1, n.page]) for (const r of A.Selection.stripes(n, p)) add(p, r.y, r.y + r.h);
    };
    for (const n of S.notes.values()) note(n);
    const priv = S.priv && S.priv.notes;
    if (priv) for (const n of Object.values(priv)) note(n && Object.assign({ by: S.me }, n));
    if (S.myNotes) for (const n of S.myNotes.values()) if (n.kind !== 'arch') note(Object.assign({ by: S.me }, n));
    if (A.Hd) for (const h of A.Hd.hand(st.bookId)) if (R.showsHead(h)) add(h.page, U.clamp(+h.y || 0, 0, 1));
    for (const r of S.reacts.values()) if (r.b === st.bookId && r.e && R.showsReact(r)) add(r.page, Math.round((r.y || 0) * RX_LINES) / RX_LINES);
    const pl = placeOf(st.bookId);
    if (pl && pl.p && (pl.manual || pl.y > 0.02)) add(pl.p, U.clamp(+pl.y || 0, 0, 1));
    if (A.Ink && R.showsInk()) A.Ink.spans(st.bookId, add); // my ink: scrolling never cuts it off
    if (A.InkO && A.Ink && !st.priv) A.InkO.spans(st.bookId, add); // the circle's ink that shows, and its face
    return mk;
  }
  /* After page p is drawn: where its ink starts and ends, read from the picture (a scanned page, a picture or a
     rule count too); a page number alone at the foot (or head) is left out when the file's words say it is one. */
  async function measureTrim(p, canvas) {
    if (!st || st.trim.has(p)) return;
    const s0 = st;
    let band = null;
    try {
      const W = 96, H = Math.max(40, Math.round((canvas.height * W) / canvas.width));
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(canvas, 0, 0, W, H);
      const px = ctx.getImageData(0, 0, W, H).data;
      // rows with ink: any spot clearly darker than the paper (a scanned page's speckles stay under that)
      const ink = new Uint8Array(H);
      for (let y = 0; y < H; y++) {
        let dark = 0;
        for (let x = 1; x < W - 1; x++) {
          const i = (y * W + x) * 4;
          if (px[i] + px[i + 1] + px[i + 2] < 3 * 222) dark++;
        }
        ink[y] = dark > 0 ? 1 : 0;
      }
      c.width = c.height = 0;
      // runs of inked rows, joined across small gaps (the space between lines)
      const runs = [];
      for (let y = 0; y < H; y++) {
        if (!ink[y]) continue;
        const r = runs[runs.length - 1];
        if (r && y - r[1] <= Math.max(2, H * 0.02)) r[1] = y;
        else runs.push([y, y]);
      }
      if (runs.length) {
        const lines = await pageLines(p);
        if (st !== s0) return;
        const folios = (Array.isArray(lines) ? lines : []).filter(isFolio);
        // a run that is just a page number (its rows within the number's line) at the very foot or head goes
        const only = (r) => folios.some((l) => r[0] / H >= l.t - 0.012 && (r[1] + 1) / H <= l.b + 0.012);
        if (runs.length > 1 && runs[runs.length - 1][0] / H > 0.8 && only(runs[runs.length - 1])) runs.pop();
        if (runs.length > 1 && runs[0][1] / H < 0.2 && only(runs[0])) runs.shift();
        band = [runs[0][0] / H, (runs[runs.length - 1][1] + 1) / H];
      }
    } catch (e) {
      band = null;
    }
    if (st !== s0 || !band) return;
    st.trim.set(p, band);
    tbQueue(p); // the turn buttons: the words measured (page by page doesn't lay out again)
    // pages not drawn yet start from what most pages measured
    const all = [...st.trim.values()];
    const mid = (k) => all.map((x) => x[k]).sort((u, v) => u - v)[all.length >> 1];
    st.trimMed = [mid(0), mid(1)];
    retrimSoon();
  }
  /* A page's band changed: lay the pages out again, the line a third down the screen staying where it is (the
     scroller is only moved when something above it changed, so a fling going down isn't stopped). */
  function retrimSoon() {
    if (!st || st.paged) return;
    clearTimeout(st.retrimT);
    st.retrimT = setTimeout(retrim, 120);
  }
  function retrim() {
    if (!st || st.selecting || st.paged || !st.tops) return;
    // a finger on the page: wait for it to lift; a page being turned: till it lies still
    if (Date.now() - (st.userAt || 0) < 350 || st.turning) return retrimSoon();
    let same = true;
    const mk = marksMap();
    for (let p = 1; p <= st.N && same; p++) {
      const [a, b] = trimOf(p, mk);
      if (Math.abs(a - st.cy[p * 2]) > 0.0005 || Math.abs(b - st.cy[p * 2 + 1]) > 0.0005) same = false;
    }
    if (same) return;
    const sc = st.sc;
    const a = anchorAt(sc.clientWidth / 2, sc.clientHeight * 0.33);
    // still on the way to a page (goTo, smooth; setting scrollTop would stop it short), the reader not taking over
    const g = st.glide && Date.now() - st.glide.at < 2500 && !(st.userAt > st.glide.at + 50) && Math.abs(sc.scrollTop - U.clamp(st.glide.top, 0, sc.scrollHeight - sc.clientHeight)) > 2 ? st.glide : null;
    geom();
    if (g) sc.scrollTo({ top: (g.top = vTop(g.p) - g.lead), behavior: 'smooth' }), st.head && st.head.p === g.p && (st.head.top = g.top); // on to where that page is now
    else {
      st.glide = null;
      // just landed at the head of a page (goTo) whose blank top is only known now: its first words stay where they
      // were put, not the line a third down (which then lay on the page before; r15)
      const hd = st.head && Date.now() - st.head.at < 4000 && !(st.userAt > st.head.at + 50) && Math.abs(sc.scrollTop - st.head.top) <= 2 ? st.head : null;
      const top = hd ? (hd.top = Math.max(0, vTop(hd.p) - hd.lead)) : st.tops[a.p] + a.fy * st.hs[a.p] - a.ay;
      if (Math.abs(top - sc.scrollTop) >= 1) sc.scrollTop = top;
    }
    for (const [p, el] of st.els) drawOverlay(p, el); // the «وقفت هنا» dots spread over the part that shows
    update();
  }
  function anchorAt(ax, ay) {
    const sc = st.sc;
    const y = sc.scrollTop + ay;
    let p = pageAt(y);
    // a spread: the half under the point (the one being read when the point is off both)
    if (st.spread && st.lx) {
      const x = sc.scrollLeft + ax, pr = pairOf(slotOf(p));
      const on = pr.find((q) => x >= st.lx[q] && x <= st.lx[q] + st.ws[q]);
      p = on || (pr.includes(st.cur) ? st.cur : p);
    }
    const fy = (y - st.tops[p]) / st.hs[p];
    const fx = (sc.scrollLeft + ax - pageLeft(p)) / st.ws[p];
    return { p, fx, fy, ax, ay };
  }
  function restoreAnchor(a) {
    motionOff();
    const sc = st.sc;
    st.glide = null; // a jump of its own (goTo's smooth one is over)
    const left = pageLeft(a.p);
    sc.scrollTop = st.tops[a.p] + a.fy * st.hs[a.p] - a.ay;
    sc.scrollLeft = left + a.fx * st.ws[a.p] - a.ax;
  }
  function relayout(anchor) {
    if (st.paged) {
      const p = st.cur;
      geom();
      jumpTo(slotY(p));
    } else {
      const a = anchor || anchorAt(st.sc.clientWidth / 2, st.sc.clientHeight * 0.33);
      geom();
      restoreAnchor(a);
    }
    st.gen++;
    update();
    zoomUi();
  }
  /* a0: the point of the page that was under (ax, ay) before, e.g. where a pinch started; it is put back
     under (ax, ay), so the page follows the fingers. */
  function setZoom(z, ax, ay, a0) {
    st.fitMode = false; // a zoom of your own (fitText sets it back after its own)
    const [zMin, zMax] = zoomRange();
    z = U.clamp(Math.round(z * 1000) / 1000, zMin, zMax);
    if (st.pagedPref && z < st.fitZ * 1.02) z = st.fitZ; // close enough to the whole page: settle on it
    const x = ax == null ? st.sc.clientWidth / 2 : ax, y = ay == null ? st.sc.clientHeight * 0.33 : ay;
    if (Math.abs(z - st.zoom) < 0.002) {
      if (a0 && !st.paged) restoreAnchor(Object.assign({}, a0, { ax: x, ay: y }));
      return;
    }
    const a = Object.assign(a0 || anchorAt(x, y), { ax: x, ay: y });
    st.zoom = z;
    // Page-by-page mode shows whole pages; zooming in switches to free scrolling until the zoom is back to fit.
    const paged = st.pagedPref && z <= st.fitZ * 1.001;
    // «صفحتين»: zoomed in from both pages whole, the spread goes on in rows at that zoom (free panning across the
    // spine); back at the fit, both pages whole again. flip: one page or two in the page box, the ring
    const flip = st.spreadPref && paged !== st.paged;
    if (paged !== st.paged) {
      st.paged = paged;
      st.root.querySelector('.rd').classList.toggle('paged', paged);
    }
    savePrefs();
    relayout(paged ? null : a);
    zoomUi();
    if (flip) chrome(); // the page box and the portion's ring: one page or two
  }
  function zoomUi() {
    const zl = st.root.querySelector('#rd-zoom');
    if (zl) zl.textContent = zoomText();
    if (zl) {
      const away = !st.fitMode && Math.abs(st.zoom - baseZoom()) > 0.01; // zoomed by hand: a tap goes back to the fit
      if (zl.classList.contains('away') !== away) {
        zl.classList.toggle('away', away);
        fitSub(); // upright the pill takes the title's room (n68 xt)
      }
    }
    // the page's white margins are off the screen: the reactions in the end margin keep to the screen (CSS)
    st.root.querySelector('.rd').classList.toggle('at-text', atText());
    // a laptop or a tablet, scrolling: «الصفحة كلها» / «كبّر الكلام», the one on now lit (neither when zoomed by hand)
    const wf = st.root.querySelector('#rd-wfit');
    if (wf) {
      const sw = spWide(); // «صفحتين»: «الصفحتين كلهم» (both whole, st.paged) / «كبّر الكلام» (the words across)
      wf.hidden = !(wideOn() || sw);
      const pb = wf.querySelector('[data-v="page"]'), pt = sw ? L('الصفحتين كلهم', 'Both pages whole', 'الصفحتان كاملتان') : L('الصفحة كلها', 'Whole page', 'الصفحة كاملة');
      if (pb && pb.textContent !== pt) pb.textContent = pt;
      for (const b of wf.querySelectorAll('button')) {
        const on = sw ? (b.dataset.v === 'page' ? !!st.paged : !!st.fitMode && !st.paged) : !!st.fitMode && (b.dataset.v === 'page') === !!st.wpage;
        b.classList.toggle('on', on);
        b.setAttribute('aria-checked', on);
      }
    }
    // the ٪ pill's menu (zoomMenu): its readout, and the way back to the fit where the segment above doesn't show
    const zv = st.root.querySelector('#rd-zm-v');
    if (zv) zv.textContent = zoomText();
    const zf = st.root.querySelector('#rd-zfit');
    if (zf) {
      zf.hidden = !!(wf && !wf.hidden);
      const ft = st.pagedPref ? L('الصفحة كلها', 'Whole page', 'الصفحة كاملة') : L('ملء العرض', 'Fit width');
      if (zf.textContent !== ft) zf.textContent = ft;
      zf.classList.toggle('on', !(zl && zl.classList.contains('away')));
    }
  }
  /* The ٪ pill on a tablet or a laptop (the top bar ≥700px wide, not a phone held sideways) opens a small menu: − ٪ +,
     then «الصفحة كلها / كبّر الكلام» (or the way back to the fit). One pill instead of five buttons leaves the top bar
     room for the quick tools (owner, 2026-11-29). On a phone the pill shows only when zoomed by hand, and a tap goes
     back to the fit. */
  const zoomMenuOk = () => !!st && !st.land && window.innerWidth >= 700;
  function zoomMenu(on) {
    const m = st && st.root.querySelector('#rd-zm');
    const pill = st && st.root.querySelector('#rd-zoom');
    if (!m || !pill) return;
    on = !!on && zoomMenuOk();
    st.zm = on;
    m.hidden = !on;
    pill.setAttribute('aria-expanded', String(on));
    pill.classList.toggle('open', on);
    if (!on) return;
    zoomUi();
    // under the pill, kept inside the screen
    const rd = st.root.querySelector('.rd').getBoundingClientRect();
    const pr = pill.getBoundingClientRect();
    const top = st.root.querySelector('.rd-top').getBoundingClientRect();
    const w = m.offsetWidth;
    m.style.top = Math.round(top.bottom - rd.top + 6) + 'px';
    m.style.left = Math.round(U.clamp(pr.left + pr.width / 2 - w / 2 - rd.left, 8, rd.width - w - 8)) + 'px';
    m.style.setProperty('--ax', Math.round(pr.left + pr.width / 2 - rd.left - parseFloat(m.style.left)) + 'px');
  }

  /* ---------- «على قد الكلام»: the printed text block ---------- */
  /* Where the words sit across the page, [from, to] in fractions of its width: from the words of the page on
     screen and a few near it (the middle of what they say, so one wide table doesn't decide), kept per book.
     It places the marks in the margins (beside the words, also when the white margins are cropped), and sets
     the zoom of «على قد الكلام». A scanned book has no words: null, and nothing changes. */
  // room kept beside the words, in screen pixels: the start of a line holds headings, the «وقفت هنا» tab and its
  // dots; the end the reactions' bubbles. No more than that: every pixel given back goes to the letters.
  // the dots sit ~25px out; a reaction bubble is 18px wide, 4px clear of the words (CSS .rx-m); a few px spare so
  // nothing meets the screen's edge
  const MARGIN_S = 34, MARGIN_E = 24;
  /* The text block is read from a sample of pages across the book (the pages on screen and a few spread through
     the parts already here; never a download for it), odd and even pages apart: a printed book often has a wider
     margin on the spine side, so its column sits further out on one side of the leaf than the other. A page whose
     words run wider than the rest (a table, a note in the margin) doesn't decide: the widest of each side is
     dropped when there are enough pages. Kept per book as {o, e, y, em}: the column across odd and even pages,
     the block from top to bottom, and the body's letter size (a fraction of the page width). */
  async function textBounds() {
    if (st.tb !== undefined) return st.tb;
    const key = 'tb2:' + st.bookId;
    const kept = U.store.get(key, null);
    if (kept && kept.o && kept.e) return setTb(kept);
    if (kept === 0) return setTb(null);
    const s0 = st;
    const lib = await R.pdfjs();
    if (st !== s0) return null;
    const near = [st.cur, st.cur + 1, st.cur + 2, st.cur - 1, st.cur + 3];
    const spread = [];
    for (let i = 1; i <= 8; i++) spread.push(Math.round(2 + ((st.N - 3) * i) / 9));
    const seen = new Set();
    const got = { o: [], e: [] }, ems = [];
    let tries = 0;
    for (const p of [...near, ...spread]) {
      if (p < 1 || p > st.N || seen.has(p) || tries >= 14 || got.o.length + got.e.length >= 10) continue;
      seen.add(p);
      const part = partOf(p);
      if (!part.pdf && part !== partOf(st.cur)) continue; // only what is on the phone already
      tries++;
      try {
        const pdf = await loadPart(part);
        if (st !== s0) return null;
        const page = await pdf.getPage(p - part.from + 1);
        const vp = page.getViewport({ scale: 1 });
        if (vp.rotation) continue;
        const tc = await page.getTextContent();
        if (st !== s0) return null;
        let a = 1, z = 0, top = 1, bot = 0, n = 0;
        const hs = [];
        for (const it of tc.items) {
          if (!it.str || !it.str.trim() || !(it.width > 0)) continue;
          const t = lib.Util.transform(vp.transform, it.transform);
          const x = t[4] / vp.width, w = it.width / vp.width;
          if (x < 0 || x + w > 1.001) continue;
          const h = Math.hypot(t[2], t[3]); // the letters' size on the page (scale 1)
          a = Math.min(a, x);
          z = Math.max(z, x + w);
          top = Math.min(top, (t[5] - h) / vp.height);
          bot = Math.max(bot, (t[5] + h * 0.35) / vp.height);
          if (it.str.trim().length > 3) hs.push(h / vp.width);
          n++;
        }
        if (n >= 6 && z - a > 0.3) {
          got[p % 2 ? 'o' : 'e'].push({ a, z, top, bot });
          if (hs.length) ems.push(hs.sort((u, v) => u - v)[hs.length >> 1]);
        }
      } catch (e) {}
    }
    if (st !== s0) return null;
    if (!got.o.length && !got.e.length) {
      U.store.set(key, 0);
      return setTb(null);
    }
    // the edge of the words on most pages: the outermost, or the next one in when enough pages say so
    const edge = (list, k, lo) => {
      const xs = list.map((x) => x[k]).sort((u, v) => (lo ? u - v : v - u));
      return xs[xs.length >= 4 ? 1 : 0];
    };
    const side = (list) => (list.length ? [edge(list, 'a', true), edge(list, 'z', false)] : null);
    let o = side(got.o), e = side(got.e);
    o = o || e;
    e = e || o;
    // nearly the same on both sides: one column for every page
    if (Math.abs(o[0] - e[0]) < 0.012 && Math.abs(o[1] - e[1]) < 0.012) o = e = [Math.min(o[0], e[0]), Math.max(o[1], e[1])];
    const all = got.o.concat(got.e);
    const pad = (c) => [r4(Math.max(0, c[0] - 0.01)), r4(Math.min(1, c[1] + 0.01))];
    const tb = {
      o: pad(o),
      e: pad(e),
      y: [r4(Math.max(0, edge(all, 'top', true) - 0.01)), r4(Math.min(1, edge(all, 'bot', false) + 0.01))],
      em: ems.length ? r4(ems.sort((u, v) => u - v)[ems.length >> 1]) : 0,
    };
    U.store.set(key, tb);
    return setTb(tb);
  }
  /* st.tb: where the words sit across the page, [from, to], wide enough for odd and even pages; st.tbx the rest. */
  function setTb(tbx) {
    st.tbx = tbx || null;
    st.tb = tbx ? [Math.min(tbx.o[0], tbx.e[0]), Math.max(tbx.o[1], tbx.e[1])] : null;
    // the marks' columns: just outside the words, on each side (CSS: .pg-ov children use --tx0 / --tx1); a page
    // whose column sits elsewhere (odd and even pages differ) gets its own, see placeEl
    const el = st.pagesEl;
    el.style.setProperty('--tx0', ((st.tb ? st.tb[0] : 0.07) * 100).toFixed(2) + '%');
    el.style.setProperty('--tx1', ((st.tb ? st.tb[1] : 0.93) * 100).toFixed(2) + '%');
    if (st.els) for (const [p, pe] of st.els) colVars(p, pe), st.ws && tbPlace(p, pe);
    return st.tb;
  }
  /* The words of page p across its width, [from, to] */
  const colOf = (p) => (st.tbx ? (p % 2 ? st.tbx.o : st.tbx.e) : st.tb);
  const twoCols = () => !!st.tbx && (st.tbx.o[0] !== st.tbx.e[0] || st.tbx.o[1] !== st.tbx.e[1]);
  function colVars(p, el) {
    const c = twoCols() && colOf(p);
    for (const i of [0, 1]) {
      if (c) el.style.setProperty('--tx' + i, (c[i] * 100).toFixed(2) + '%');
      else el.style.removeProperty('--tx' + i);
    }
  }
  /* At «على قد الكلام» upright: the words across the screen, a little towards the end of the line so the start
     margin holds the column of marks. fitX(p): page p's words' middle and where on the screen it goes. */
  const atText = () => !!st.fitMode && (narrow() || (wideRead() && !st.wpage)) && !st.paged && st.zoom > 1.01;
  const fitX = (p) => ({ fx: colMid(p), ax: st.sc.clientWidth / 2 + ((bookRTL() ? -1 : 1) * (MARGIN_S - MARGIN_E)) / 2 });
  /* The widest the words run on any page, as a fraction of the page width */
  const colW = () => (st.tbx ? Math.max(st.tbx.o[1] - st.tbx.o[0], st.tbx.e[1] - st.tbx.e[0]) : st.tb ? st.tb[1] - st.tb[0] : 1);
  /* The zoom that fits the words and a strip of margin for the marks across the screen; 0 when that is hardly
     more than the page width (the margins are thin already). */
  function textZoom(tb) {
    if (!tb) return 0;
    const z = ((st.sc.clientWidth || st.baseW) - MARGIN_S - MARGIN_E) / (st.baseW * colW());
    return z >= 1.06 ? U.clamp(Math.floor(z * 100) / 100, 1, 1.9) : 0;
  }
  /* The body text's letter size on screen, in CSS px, at the zoom now (0: not known) */
  const bodyPx = (p) => (st.tbx && st.tbx.em ? st.tbx.em * st.ws[p || st.cur] : 0);
  /* To «على قد الكلام»: the words across the screen, centred, the line a third down the screen staying put; kept
     for the book as 'text' (st.fitMode), so it fits again on another screen. Sideways or on a wide screen the
     words are big already: the page width. how: 'user' (the ⋯ sheet: says so when there is nothing to crop),
     'auto' (the first time a book opens: only while nothing was touched), 'refit' (the screen changed). */
  async function fitText(how) {
    if (!st) return;
    const s0 = st, u0 = st.userAt;
    const user = how === 'user';
    if (st.spreadPref) return spreadFit(how);
    if (st.pagedPref && (st.paged || user)) {
      // page by page: upright on a phone the page is cut to the words (the same size as scrolling); sideways or on
      // a wide screen the whole page shows anyway
      const tb = await textBounds();
      if (st !== s0 || (how === 'auto' && st.userAt !== u0)) return;
      if (user && !(tb && narrow())) U.toast(!tb ? L('الكتاب ده مالوش هوامش نقصّها', 'This book has no margins to crop', 'لا توجد هوامش لقصّها في هذا الكتاب') : L('الكلام كبير كفاية على الشاشة دي', 'The text is big enough on this screen', 'النص كبير بما يكفي على هذه الشاشة'));
      const p = st.cur;
      st.fitMode = true;
      if (!st.paged) {
        st.paged = true;
        st.root.querySelector('.rd').classList.add('paged');
      }
      savePrefs();
      geom();
      jumpTo(slotY(p));
      st.gen++;
      update();
      zoomUi();
      return;
    }
    if (st.paged) return;
    const tb = await textBounds();
    if (st !== s0) return;
    if (how === 'auto' && (st.userAt !== u0 || Math.abs(st.zoom - 1) > 0.002 || st.paged)) return;
    if (wideRead()) {
      // a laptop or a tablet: «كبّر الكلام» (letters about a phone's) or «الصفحة كلها»; the line a third down the
      // screen stays where it is
      const w = st.sc.clientWidth, h = st.sc.clientHeight;
      const z = st.wpage ? st.pageZ || st.fitZ || 1 : wideZoom();
      const a = anchorAt(w / 2, h * 0.33);
      const col = !st.wpage && z > 1.01 && !!tb; // wider than the screen: the words in the middle, the margins out
      if (col) a.fx = colMid(a.p);
      setZoom(z, col ? fitX(a.p).ax : w / 2, h * 0.33, a);
      st.fitMode = true;
      savePrefs();
      zoomUi();
      return;
    }
    const wide = st.land || st.sc.clientWidth >= 640;
    const z = tb && !wide ? textZoom(tb) : 0;
    if (user && !z) U.toast(!tb ? L('الكتاب ده مالوش هوامش نقصّها', 'This book has no margins to crop', 'لا توجد هوامش لقصّها في هذا الكتاب') : wide ? L('الكلام كبير كفاية على الشاشة دي', 'The text is big enough on this screen', 'النص كبير بما يكفي على هذه الشاشة') : L('الكلام مالي الصفحة بالفعل', 'The text already fills the page', 'النص يملأ الصفحة بالفعل'));
    if (!z && !wide) return; // nothing to crop: the zoom stays what it is
    const w = st.sc.clientWidth, h = st.sc.clientHeight;
    const a = anchorAt(w / 2, h * 0.33);
    // the words sit a little towards the end of the line, leaving the start margin wider for the marks' column
    const ax = z ? fitX(a.p).ax : w / 2;
    if (z) a.fx = colMid(a.p); // this page's own words (odd and even pages may have them in different places)
    setZoom(z || 1, ax, h * 0.33, a);
    st.fitMode = true;
    savePrefs();
    zoomUi(); // setZoom drew the pill before the fit was marked
  }
  /* «الصفحة كلها» / «كبّر الكلام» on a laptop or a tablet (the top bar and «حجم الكلام») */
  function wideFit(page) {
    if (!st) return;
    if (spWide()) return page ? spreadHome('fit') : spreadFit('user'); // «صفحتين»: both pages whole / the words across
    if (!wideOn()) return;
    st.wpage = !!page;
    return fitText('user');
  }
  function savePrefs() {
    // «صفحتين» keeps its zoom apart (zoomS:<book>): zoom:<book> and the last zoom are the other views' own
    if (st.spreadPref) {
      U.store.set('readerPrefs', { zoom: U.store.get('readerPrefs', {}).zoom || 1, theme: st.theme, paged: st.pagedUp });
      // per way of holding the screen: 'fit' (both pages whole), 'text' (the words across) or a hand zoom
      const k = 'zoomS:' + st.bookId, old = U.store.get(k, null);
      const v = old && typeof old === 'object' ? Object.assign({}, old) : old != null ? { wide: old, land: old } : {};
      v[st.shape] = st.paged ? 'fit' : st.fitMode ? 'text' : st.zoom;
      U.store.set(k, v);
      return;
    }
    // page by page at its whole page is kept as 1: R.open opens page by page whole on it, the other ways at the page
    // width (its fit zoom, 0.46–0.94 on a tablet, would shrink the page in scrolling)
    const z = st.paged ? 1 : st.zoom;
    U.store.set('readerPrefs', { zoom: z, theme: st.theme, paged: st.pagedUp });
    U.store.set('zoom:' + st.bookId, st.fitMode ? (st.wpage ? 'page' : 'text') : z);
  }
  /* Page colour: day / sepia / night, from the ⋯ sheet. It stays, whatever the app's look (never picked: day,
     a light page even in a dark app). */
  function setTheme(v) {
    if (!st || !['day', 'sepia', 'night'].includes(v)) return;
    if (v !== st.theme && A.Use) A.Use.hit('pg.' + v); // usage.js: the page colour picked
    st.theme = v;
    U.store.set('rdThemeSet', true);
    st.root.querySelector('.rd').dataset.theme = v;
    savePrefs();
    sysRefresh();
  }
  /* auto: the phone turned (sideways and upright keep their own choice); otherwise the reader's choice, kept for
     the way the phone is held now */
  function setPaged(on, auto) {
    return setWay(on ? 'paged' : 'scroll', auto);
  }
  /* «تمرير» / «صفحة صفحة» / «صفحتين» (way), kept for the way the screen is held now (rdWay; the old keys written
     too: paged for 'paged' and 'spread'); auto: the screen turned, nothing is kept */
  function setWay(way, auto) {
    if (!st || !WAYS.includes(way)) return;
    if (way === 'spread' && !spreadOk()) way = 'paged';
    const on = way !== 'scroll', sp = way === 'spread';
    if (st.paged === on && st.pagedPref === on && st.spread === sp && st.spreadPref === sp) return;
    if (!auto && A.Use) A.Use.hit('way.' + way); // usage.js: a view picked by hand (the open one is rd.<way>)
    const p = st.cur, wasSp = st.spreadPref;
    if (on || st.paged) st.zoom = 1; // leaving page-by-page: from the whole page to the page width
    // upright on a phone the words stay across the screen whichever way the pages go
    const fit = (narrow() && !!st.tb) || (!on && wideRead()); // on a laptop: back to the home size of scrolling
    st.fitMode = sp ? false : fit; // «صفحتين» starts whole, then goes to its home (spreadHome, below)
    st.paged = st.pagedPref = on;
    st.spread = st.spreadPref = sp;
    st.way = way;
    st.mapFrom = null;
    const home = sp ? spreadKept(U.store.get('zoomS:' + st.bookId, null), st.shape) : null;
    if (!auto) {
      const w0 = U.store.get('rdWay', null) || {};
      // the upright way as it is now (so a pick while wide parts the two), read before the old key changes
      const upNow = wayOf('up');
      const w = w0.pk === !!U.store.get('readerPrefs', {}).paged ? Object.assign({}, w0) : { land: w0.land, wide: w0.wide === 'spread' ? 'spread' : undefined };
      if (st.land) {
        U.store.set('rdLandBook', on);
        w.land = way;
      } else {
        // wide follows upright (as before) until the open book is picked while wide; from then on each its own
        if (st.shape === 'wide' && (sp || w.wide)) (w.up = upNow), (w.wide = way);
        else w.up = way;
        st.pagedUp = on;
      }
      w.pk = !!st.pagedUp;
      U.store.set('rdWay', w);
    }
    st.root.querySelector('.rd').classList.toggle('paged', on);
    st.root.querySelector('.rd').classList.toggle('spread', sp);
    geom();
    savePrefs(); // after the fit: page by page keeps its whole page (saved before, the zoom 1 reopened zoomed in)
    zoomUi();
    goTo(p, false);
    st.gen++;
    update();
    if (fit && !on) fitText('refit');
    if (sp) spreadHome(home); // the words across sideways and upright, both pages whole wide (or the zoom kept)
    if (sp || wasSp) chrome(); // the page box and the portion's ring: one page or two
  }
  /* ---------- «حركة التقليب» (turn.js) ---------- */
  /* Fetched once a book is open; until it is here (and with a tool on, whose page must stay under the pen) a turn looks
     as it does with the switch off */
  function motionLoad() {
    if (!A.Turn && R.turnMotion() && !reduced()) setTimeout(() => st && U.loadScript('js/turn.js').catch(() => {}), 400);
  }
  const motionOff = () => A.Turn && A.Turn.stop();
  const motionCtx = () => {
    const s0 = st;
    return {
      st: s0, left: (p) => Math.round(pageLeft(p)), rtl: bookRTL(), slotOf, pairOf, sideOf, live: () => st === s0,
      done: () => {
        if (st !== s0) return;
        s0.turning = false;
        // what waited for the pages to lie still: the marks' places and the pages to draw
        const q = s0.tbWait;
        s0.tbWait = null;
        if (q) for (const p of q) tbQueue(p);
        if (s0.tops) update();
        if (s0.browsing) browseFit();
      },
    };
  };
  /* go(): the turn itself (st.turning: without the little slide or fade of its own), then its film */
  function moved(dir, go) {
    if (!st || st.turning || !A.Turn || !R.turnMotion() || reduced() || document.hidden || st.mode !== 'none' || st.selecting) return motionOff(), go();
    motionOff();
    const s0 = st;
    s0.turnFast = Date.now() - (s0.turnAt || 0) < 750;
    s0.turnAt = Date.now();
    s0.turning = true;
    let on = false;
    try {
      on = A.Turn.run(motionCtx(), dir, go);
    } finally {
      if (!on && s0.turning) (s0.turning = false), st === s0 && pump();
    }
  }
  /* r16 (owner, 2026-12-24): a finger across the page holds the turn's film; the sheet follows it (turn.js seek) and goes
     on or back when the finger lets go (letGo). The turn itself is made at once, as a button's; going back puts the view
     where it was. → null: no film to hold (motion off, a tool on): the finger turns on letting go; {done}: turned
     without a film, or nothing to turn to. */
  function swipeGo(dir) {
    if (rows()) return turnSpread(dir); // zoomed into a spread: the next spread, not the next band
    turnNow(dir);
  }
  function grab(dir) {
    if (!st || st.turning || !A.Turn || !R.turnMotion() || reduced() || document.hidden || st.mode !== 'none' || st.selecting) return null;
    if (!canTurn(dir)) return { done: true }; // the first page back, the last on: nothing to hold
    const s0 = st, was = { p: st.cur, top: st.sc.scrollTop, left: st.sc.scrollLeft, bars: !st.uiHidden };
    motionOff();
    turnBars();
    s0.turnAt = Date.now();
    s0.turning = true;
    s0.hold = { p: was.p, vis: s0.vis, both: s0.both, drawn: drawn(was.p) };
    let on = false;
    try {
      on = A.Turn.run(motionCtx(), dir, () => swipeGo(dir), true);
    } finally {
      if (!on && s0.turning) (s0.turning = false), st === s0 && pump();
      if (!on && st === s0) holdDone(); // turned without a film: nothing to take back
    }
    const h = on && A.Turn.held();
    if (!h) return { done: true };
    h.after = () => {
      // let go before the middle (or a second finger came): back where the finger found it, no film, the bars as they were
      if (st !== s0) return;
      s0.barsTo = { at: Date.now(), away: !was.bars, ms: 900 };
      if (s0.spread) s0.aim = was.p;
      s0.vis = s0.hold.vis;
      jumpTo(was.top);
      s0.sc.scrollLeft = was.left;
      update();
      s0.hold = null; // only now: going back is no leave either
      if (was.bars) barsShow(true);
    };
    return h;
  }
  /* The sheet let go for good: the page changes now, all of it, as a button's turn does (pageChanged): the page left
     counts in its own portion, with that portion's arrival (the lighthouse, the cheer), then the bars go on to the next.
     While a finger holds it (st.hold) the page under the sheet is still the one being read (tick, chrome), so a sheet
     put back counts and shows as if it was never touched. */
  function holdDone() {
    const h = st.hold, to = st.cur;
    st.hold = null;
    if (!h || to === h.p) return;
    st.cur = h.p;
    pageChanged(to, h.vis);
  }
  // f, seeing the page under the held sheet as the one being read
  function asHeld(f) {
    const { cur, both, hold } = st;
    st.cur = hold.p;
    st.both = hold.both;
    try {
      f();
    } finally {
      st.cur = cur;
      st.both = both;
    }
  }
  const canTurn = (dir) => {
    if (st.spread && (st.paged || rows())) return U.clamp(slotOf(st.cur) + dir, 0, slotOf(st.N)) !== slotOf(st.cur);
    return U.clamp(st.cur + dir, 1, st.N) !== st.cur;
  };
  function letGo(h, on) {
    if (!h || h.done) return;
    if (st) st.barsTo = { at: Date.now(), away: st.uiHidden, ms: 900 }; // the film's end moves nothing of the bars
    const turned = on && !h.off;
    if (turned) boatPeek(); // a slow finger had used its moment up
    h.let(on);
    if (st && turned) holdDone();
  }
  /* r16 (owner, 2026-12-24): a turn by hand (a button, the edge, a finger) takes the bars away, forward and back alike
     (before, going on hid them and going back brought them); the scene stays a moment to show its vehicle move, then goes
     too («يتحرك و يبان بيتحرك و بعدين يختفي»); the portion's squares stay (exp-boat.css). The keys and the wheel keep the
     bars, as before (a laptop's tools). */
  function turnBars() {
    if (!st) return;
    st.barsTo = { at: Date.now(), away: true, ms: 900 }; // the pages laid out again after it scroll too
    boatPeek();
    if (!st.uiHidden) barsShow(false);
  }
  /* the scene out for a moment with the bars away: a turn by hand, a page counted (wirdProgress) */
  function boatPeek() {
    if (!st || !st.boat) return;
    const s0 = st, rd = st.root.querySelector('.rd'), t0 = Date.now();
    rd.classList.add('boat-peek');
    clearTimeout(st.peekT);
    const end = () => {
      if (st !== s0) return;
      // the vehicle still under way (a portion done: the lighthouse lights up): a little longer, never past 4.5 s
      if (s0.boat?.busy() && Date.now() - t0 < 4500) return (s0.peekT = setTimeout(end, 200));
      rd.classList.remove('boat-peek');
    };
    // 3 s (owner, 2026-12-29: 1.4 s went «يكاد تكون ثانية واحدة»)
    st.peekT = setTimeout(end, 3000);
  }
  /* +1 = next page in reading order. In page-by-page mode the new page slides in from the side, like a book.
     plain: a finger's swipe and the wheel, which keep that slide. */
  function turn(dir, plain) {
    if (!st) return;
    if (plain) return motionOff(), turnNow(dir);
    moved(dir, () => turnNow(dir));
  }
  function turnNow(dir) {
    if (st.spread) return st.paged ? turnSpread(dir) : step(dir); // zoomed in: the reading step
    const to = U.clamp(st.cur + dir, 1, st.N);
    if (to === st.cur) return;
    if (!st.paged) return goTo(to, false); // scrolling: straight there, no glide (owner, 2026-12-24)
    goTo(to, false);
    const el = st.els.get(to);
    if (el && el.animate && !reduced() && !st.turning) {
      const from = (dir > 0) === bookRTL() ? -1 : 1;
      el.animate([{ transform: `translateX(${from * 56}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }
  /* «صفحتين», both pages whole: a turn is two pages (the next spread), both sliding in together */
  function turnSpread(dir) {
    const s0 = slotOf(st.cur), s = U.clamp(s0 + dir, 0, slotOf(st.N));
    if (s === s0) return;
    if (rows()) {
      // rows: the next spread's first page not read yet (back: the last band of its second page, next to here)
      const pr = pairOf(s), p = dir > 0 ? firstUnread(s) : pr[pr.length - 1];
      st.aim = p;
      toStop(p, dir < 0);
    } else jumpTo(s * st.slotH);
    update();
    if (reduced() || st.turning) return;
    const from = (dir > 0) === bookRTL() ? -1 : 1;
    let slide;
    for (const q of pairOf(s)) {
      const el = st.els.get(q);
      if (el && el.animate) slide = el.animate([{ transform: `translateX(${from * 56}px)`, opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    // The corner buttons were measured up to 56px from their resting positions.
    // Check once at rest, including on later turns while the browsing banner stays up.
    if (slide && st.browsing) slide.onfinish = () => {
      if (st?.browsing && st.spread && slotOf(st.cur) === s) browseFit();
    };
  }
  /* §4: which page of the spread at slot s is the one being read. A page asked for (goTo: the page box,
     a note, a heading, «وقفت هنا») is; staying on the spread keeps it; arriving forward (a turn, a scroll down, the
     book opened with no page to go to: aim -1) it is the first page not read yet (the first when both are read);
     arriving backward, the second (next to where the reader came from). */
  function focusNow(s) {
    const pr = pairOf(s);
    const aim = st.aim;
    st.aim = 0;
    if (aim > 0 && pr.includes(aim)) return aim;
    if (aim !== -1 && pr.includes(st.cur)) return st.cur;
    if (aim === -1 || pr[0] > st.cur) {
      const has = readTest(D.prog(st.bookId));
      return pr.find((q) => !has(q)) || pr[0];
    }
    return pr[pr.length - 1];
  }
  /* A sign from the reader that the eye is on page p of the spread (a mark made there: a highlight, a note, a
     reaction, a heading, a pen stroke): it becomes the page being read, forward only (back: «وقفت هنا» put by hand). */
  function focusOn(p, back) {
    if (!st || !st.spread || !(p >= 1) || p === st.cur || slotOf(p) !== slotOf(st.cur)) return;
    if (p < st.cur && !back) return;
    if (rows() && !st.both) return; // zoomed onto one page: the page under the eye-line is the one (§4 A)
    pageChanged(p);
  }
  /* §4, the one new rule: going on from a spread while its first page is the one being read, the first page takes
     the seconds it needs and the rest of its time, as far as it was spent with both pages in view, passes to the
     second page, which is then tested by the same rule. */
  function passOn(prev, p, t, v) {
    const pr = pairOf(slotOf(prev));
    if (pr.length < 2 || prev !== pr[0] || slotOf(p) === slotOf(prev) || !v || v.slot !== slotOf(prev) || !v.pot) return;
    const rest = Math.min(t - leaveNeed(prev), v.pot);
    if (rest <= 0) return;
    const m = pr[1];
    const tm = (st.dwell.get(m) || 0) + rest;
    st.dwell.set(m, tm);
    if (tm >= leaveNeed(m)) markSeen(m);
  }
  R.pagesOnScreen = () => (st ? onScreen() : []);
  /* «الصفحتين مش قدام بعض؟ بدّلهم» (⋯ «العرض», in «صفحتين»): a scan that starts on another leaf pairs wrongly (the
     inner margins end up outside); this shifts the pairing by one for this book on this device (pair:<book>: 0 = the
     cover alone, 1 = pages 1 and 2 together). Every page's side flips with it (sideOf), the single-page book look too. */
  function flipPairs() {
    if (!st) return;
    const p = st.cur;
    st.pairShift ^= 1;
    U.store.set('pair:' + st.bookId, st.pairShift);
    st.vis = st.mapFrom = st.stepT = null;
    st.aim = p;
    geom();
    redrawOverlays(); // the marks' sides («وقفت هنا» dots on the outer edge, the tab)
    goTo(p, false);
    st.gen++;
    update();
    zoomUi();
    chrome();
    if (st.fitMode && !st.paged) spreadFit('refit', { p }); // the words across: their reach changes with the sides
  }
  /* «صفحتين»: the zoom kept for this book and way of holding the screen ('fit' | 'text' | a number). The homes: both
     pages whole on a wide screen, the words across sideways and upright. Upright never opens on both pages whole
     (letters too small to read there); a wide screen keeps «كبّر الكلام» ('text') when it was picked there. */
  function spreadKept(v, sh) {
    let k = v && typeof v === 'object' ? v[sh] : sh === 'up' ? null : v;
    if (k == null || k === 0.01) k = sh === 'wide' ? 'fit' : 'text';
    if (sh === 'up' && k === 'fit') k = 'text';
    if (sh === 'wide' && k === 'text' && !(v && typeof v === 'object')) k = 'fit'; // (an old single value: the sideways home)
    return k;
  }
  const firstUnread = (s) => {
    const has = readTest(D.prog(st.bookId));
    return pairOf(s).find((q) => !has(q)) || pairOf(s)[0];
  };
  /* «على قد الكلام» for a spread: the largest zoom at which the words fit across the screen — one page's upright on
     a phone (a scan: the page across), both pages' sideways (from the outer edge of the words on one page to the
     outer edge on the other, the marks' room kept outside each, the gutter whole) — and on a wide screen bounded by
     the text block's height too (the cropped slot: the white margins and the blank top and foot fall outside). 0:
     hardly more than both whole. */
  function spreadTextZoom() {
    if (!st.spreadPref || !(st.land || narrow() || st.shape === 'wide')) return 0;
    const pr = pairOf(slotOf(st.cur)), r = roomX();
    let w;
    if (narrow()) w = st.tb ? (r.w - MARGIN_S - MARGIN_E) / colW() : r.w - (st.gutter || 6) * 2;
    else {
      if (!st.tb) return 0;
      const reach = (side) => {
        const q = pr.find((x) => sideOf(x) === side);
        const c = (q && colOf(q)) || st.tb;
        return side === 'r' ? c[1] : 1 - c[0];
      };
      w = (r.w - MARGIN_S * 2) / (reach('r') + reach('l'));
      // a phone sideways where both pages' words across would be letters under 10px (owner, 2026-11-30: Arabic and
      // English alike; 740×360 Arabic 8.8px, 844×390 English 7.3px), too small to read comfortably; home is then one
      // page's words across, the facing page a slide away, as upright (letters ≈ em × the page's width on screen)
      st.spOne = !!(st.land && st.tbx && st.tbx.em && st.tbx.em * w < 10);
      if (st.spOne) w = (r.w - MARGIN_S - MARGIN_E) / colW();
      if (!st.land) {
        // wide: the block of words, top to foot, fits between the bars (a step is then the whole spread)
        const [tH, bH] = barRoom(), yb = (st.tbx && st.tbx.y) || [0, 1];
        const wm = Math.max(...pr.map((q) => size(q)[0])), hm = Math.max(...pr.map((q) => size(q)[1]));
        w = Math.min(w, ((st.sc.clientHeight - tH - bH - 16) * wm) / (hm * Math.max(0.2, yb[1] - yb[0])));
      }
    }
    const z = Math.floor((w / st.baseW) * 1000) / 1000;
    return z >= (st.pageZ || st.fitZ) * 1.06 ? Math.min(z, 4) : 0;
  }
  /* the home is one page's words across, the facing page a slide away: upright on a phone, and sideways on a small
     phone (st.spOne, spreadTextZoom) */
  const oneHome = () => narrow() || (!!st.land && !!st.spOne);
  /* the home of a spread on this screen, as a zoom: the words across (sideways, upright) or both pages whole */
  const spreadHomeZ = () => (st.shape !== 'wide' && spreadTextZoom()) || st.fitZ;
  /* To the words across (st.fitMode, kept as 'text'). how 'auto': the book just opened (it lands where it was asked
     to: a note, a heading, «وقفت هنا», the first page not read); to: a page (and line) to land on; else from both
     pages whole the page being read, and in rows the line a third down the screen stays. */
  async function spreadFit(how, to) {
    const s0 = st, u0 = st.userAt;
    await textBounds();
    if (st !== s0 || (how === 'auto' && st.userAt !== u0)) return;
    const l0 = how === 'auto' ? st.land0 : null;
    st.land0 = null;
    const z = spreadTextZoom();
    if (!z) {
      if (how === 'user') U.toast(!st.tb ? L('الكتاب ده مالوش هوامش نقصّها', 'This book has no margins to crop', 'لا توجد هوامش لقصّها في هذا الكتاب') : L('الكلام كبير كفاية على الشاشة دي', 'The text is big enough on this screen', 'النص كبير بما يكفي على هذه الشاشة'));
      st.fitMode = false;
      if (!st.paged) setZoom(st.fitZ);
      return;
    }
    // the first time upright on this device: the open book shows a moment, then the view pulls in to the half being
    // read (so the reader sees where the facing page is)
    const pull = st.paged && narrow() && !to && !U.store.get('rdSpPull', false);
    if (pull) {
      U.store.set('rdSpPull', true);
      if (!reduced()) {
        st.holdPaint = false;
        update();
        await new Promise((r) => setTimeout(r, 900));
        if (st !== s0 || !st.paged || !st.spreadPref) return;
      }
    }
    const sc = st.sc, from = st.paged, p = st.cur;
    const r0 = pull && !reduced() ? new Map(pairOf(slotOf(p)).map((q) => [q, st.els.get(q) && st.els.get(q).getBoundingClientRect()])) : null;
    const a = anchorAt(sc.clientWidth / 2, sc.clientHeight * 0.33);
    setZoom(z);
    st.fitMode = true;
    savePrefs();
    st.aim = p;
    if (to) {
      st.aim = to.p;
      if (to.fy != null) landOn(to.p, to.fy, null, to.ay);
      else toStop(to.p);
    }
    else if (l0 && l0.nid) goToNote(l0.p, l0.nid);
    else if (l0 && l0.y != null) goToY(l0.p, l0.y);
    else if (l0 && l0.pl && (l0.pl.y > 0.02 || l0.pl.x != null)) landOn(l0.p, l0.pl.y || 0, l0.pl.x);
    else if (l0 || from) goTo(p, false);
    else landOn(a.p, a.fy, null, 0.33);
    st.atTop = 0;
    update();
    zoomUi();
    chrome();
    if (r0) pullIn(r0.get(st.cur));
    if (oneHome() && !st.both) spTip('first');
  }
  /* the pull-in: the page being read grows from where it sat in the open book to where it is now (one transform on
     the pages, nothing laid out again) */
  function pullIn(b) {
    const el = st.els.get(st.cur);
    if (!b || !el || !b.width || !st.pagesEl.animate) return;
    const n = el.getBoundingClientRect(), pe = st.pagesEl.getBoundingClientRect();
    if (!n.width) return;
    const s = b.width / n.width, xn = n.left - pe.left, yn = n.top - pe.top;
    const tx = b.left - n.left + xn * (1 - s), ty = b.top - n.top + yn * (1 - s);
    st.pullAt = Date.now();
    st.pagesEl.animate([{ transformOrigin: '0 0', transform: `translate(${tx}px, ${ty}px) scale(${s})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 650, easing: 'cubic-bezier(.3,.7,.2,1)' });
  }
  /* §3, upright at home: a pan that leaves the view between the two halves settles on the half that has more of the
     screen (once the finger is up and the scroll has stopped) */
  function settleSoon() {
    if (!st) return;
    clearTimeout(st.settleT);
    if (!(rows() && oneHome() && st.fitMode && st.mode === 'none')) return;
    const s0 = st;
    let last = '';
    const check = () => {
      if (st !== s0 || !rows() || !st.fitMode || st.both || st.mode !== 'none') return;
      if (Date.now() - (st.swiped || 0) < 700 || Date.now() - (st.pinchAt || 0) < 700) return; // a turn, a pinch
      const sc = st.sc, L0 = sc.scrollLeft, now = Math.round(sc.scrollTop) + ',' + Math.round(L0);
      if (now !== last) {
        last = now;
        st.settleT = setTimeout(check, 120);
        return;
      }
      const W = sc.clientWidth, pr = pairOf(slotAt(sc.scrollTop + sc.clientHeight * 0.33));
      const vis = (q) => Math.max(0, Math.min(L0 + W, st.lx[q] + st.ws[q]) - Math.max(L0, st.lx[q]));
      const f = st.flick && Date.now() - st.flick.at < 1500 ? st.flick.dx : 0;
      // a flick: the page on the side the finger came from (the content moved the finger's way)
      const q = f ? pr.slice().sort((u, v) => (f > 0 ? st.lx[u] - st.lx[v] : st.lx[v] - st.lx[u]))[0] : pr.slice().sort((u, v) => vis(v) - vis(u))[0];
      st.flick = null;
      if (!q) return;
      const to = U.clamp(Math.round(colLeft(q, false)), 0, sc.scrollWidth - W);
      if (Math.abs(to - L0) <= 4) return;
      sc.scrollTo({ left: to, behavior: reduced() ? 'auto' : 'smooth' });
    };
    st.settleT = setTimeout(check, 160);
  }
  /* The facing-page pill (§3, upright at home): at the foot of the first page of a spread, its facing page not read
     yet, «‹ ص ١٧» at the spine's side of the screen; a tap glides to the facing page's head. Scrolling straight down
     would go to the next spread and skip it. It goes after 6 s, when the foot leaves the screen or on a tap; once a
     visit. */
  function pillUi() {
    const rd = st.root.querySelector('.rd');
    let el = rd.querySelector('#rd-face');
    const pr = pairOf(slotOf(st.cur)), v = st.vis;
    let show = false;
    if (!R.turnBtns() && st.spread && rows() && oneHome() && st.fitMode && !st.both && st.mode === 'none' && pr.length > 1 && st.cur === pr[0] && v && v.slot === slotOf(st.cur) && v.pill !== 'gone') {
      const yb = (st.tbx && st.tbx.y) || [0, 1];
      const foot = st.tops[pr[0]] + yb[1] * st.hs[pr[0]], sc = st.sc;
      // the foot on screen, reached by scrolling down the page or after a few seconds on it (a page that fits)
      // (v.secs: seconds on the first page, looking around too; tick)
      const there = foot <= sc.scrollTop + sc.clientHeight - barRoom()[1] && (v.down || (v.secs || 0) >= 6);
      show = there && !readTest(D.prog(st.bookId))(pr[1]);
    }
    if (show && v.pill === 'on') return;
    if (!show) {
      if (el && !el.hidden) faceOff(v && v.pill === 'on' ? 'gone' : null);
      return;
    }
    const m = pr[1], side = sideOf(m); // the facing page is that way: the pill sits on the spine's side
    if (!el) {
      el = document.createElement('button');
      el.id = 'rd-face';
      el.className = 'rd-face';
      el.dataset.act = 'face';
      rd.appendChild(el);
    }
    el.dataset.side = side;
    el.dataset.p = m;
    el.innerHTML = side === 'l' ? `${U.icon('back')}<span>${L('ص', 'p.')} ${L.num(m)}</span>` : `<span>${L('ص', 'p.')} ${L.num(m)}</span>${U.icon('fwd')}`;
    el.setAttribute('aria-label', L(`الصفحة اللي جنبها: ص ${L.num(m)}`, `The facing page: p. ${m}`, `الصفحة المقابلة: ص ${L.num(m)}`));
    el.hidden = false;
    // above the «بتتصفّح» card when it shows (looking around)
    const bw = rd.querySelector('#rd-browse');
    el.style.bottom = bw && !bw.hidden && bw.offsetHeight ? Math.round(rd.getBoundingClientRect().bottom - bw.getBoundingClientRect().top + 10) + 'px' : '';
    v.pill = 'on';
    requestAnimationFrame(() => el.classList.add('in'));
    clearTimeout(st.faceT);
    // its own visit only: a pill left showing when the book closed must not mark the next book's visit «gone»
    const s0 = st, v0 = v;
    st.faceT = setTimeout(() => st === s0 && st.vis === v0 && faceOff('gone'), 6000);
  }
  function faceOff(mark) {
    const el = st.root.querySelector('#rd-face');
    clearTimeout(st.faceT);
    if (mark && st.vis) st.vis.pill = mark;
    else if (st.vis && st.vis.pill === 'on') st.vis.pill = null;
    if (!el || el.hidden) return;
    el.classList.remove('in');
    setTimeout(() => el && !el.classList.contains('in') && (el.hidden = true), 220);
  }
  /* A corner button or the fallback pill glides to the facing page's head. Even when the
     pair would fit if centred, a panned spread needs a separate stop for each page. */
  function faceGo(m) {
    faceOff('gone');
    if (!rows()) return;
    const to = stopsOf(slotOf(m), true).find((x) => x.p === m);
    if (to) faceTo(m, to);
  }
  /* the zoom kept for this way of holding the screen, applied ('text' | 'fit' | a number) */
  function spreadHome(k) {
    if (k === 'text') return spreadFit('refit');
    st.fitMode = false;
    if (typeof k === 'number') setZoom(k);
    else if (!st.paged) setZoom(st.fitZ);
  }
  /* A double tap in a spread (§3): zoomed past home → home, on the tapped page; at home on a wide screen → that page
     across the room (at most twice the whole spread), at the tapped spot; at home on a phone → both pages whole, and
     from there → home on the tapped page. A double tap on the second page is a sign (§4). */
  function spreadDouble(x, y) {
    const a = anchorAt(x, y), q = a.p, H = st.sc.clientHeight;
    focusOn(q);
    st.mapFrom = null;
    st.aim = q;
    const home = spreadHomeZ();
    if (st.paged) {
      if (home > st.fitZ) return spreadFit('refit', { p: q, fy: a.fy, ay: y / H });
      return setZoom(Math.min(st.fitZ * 2, (st.fitZ * roomX().w * 0.94) / Math.max(1, st.ws[q])), x, y, a);
    }
    st.aim = q;
    if (st.zoom > home * 1.05) return home > st.fitZ ? spreadFit('refit', { p: q, fy: a.fy, ay: y / H }) : setZoom(st.fitZ);
    setZoom(st.fitZ);
    spTip('over');
  }
  /* The little map in the dock (upright and wide, while one page is across): which half is on screen; a tap shows
     both pages, and from there a tap on a page (or the map again) goes back. */
  function mapTap() {
    if (!st || !st.spreadPref) return;
    if (st.paged) return st.mapFrom ? spreadBack(st.cur) : undefined;
    st.mapFrom = { z: st.zoom, text: !!st.fitMode, p: st.cur, top: st.sc.scrollTop, left: st.sc.scrollLeft };
    st.aim = st.cur;
    setZoom(st.fitZ);
    st.lastTop = st.sc.scrollTop; // the jump is not a scroll of the reader's: the dock (and the map) stay
    spTip('over');
    chrome();
  }
  async function spreadBack(q) {
    const m = st.mapFrom, s0 = st;
    st.mapFrom = null;
    if (!m) return;
    st.aim = q;
    if (m.text) await spreadFit('refit', { p: q });
    else setZoom(m.z), toStop(q);
    if (st !== s0 || st.paged) return;
    // back on the page it came from: the very spot
    if (q === m.p) (st.aim = q), jumpTo(m.top), (st.sc.scrollLeft = m.left);
    st.lastTop = st.sc.scrollTop; // the dock (and the map) stay
    update();
    chrome();
  }
  function spreadUi() {
    const row = st.root.querySelector('.rd-botrow');
    if (!row) return;
    let b = row.querySelector('.rd-map');
    const on = !!st.spreadPref && !!st.spread && !st.land && ((rows() && !st.both) || (st.paged && !!st.mapFrom));
    if (!b && !on) return;
    if (!b) {
      b = document.createElement('button');
      b.className = 'tool rd-map';
      b.dataset.act = 'spmap';
      b.dir = 'ltr';
      b.innerHTML = '<i class="ml"></i><i class="mr"></i>';
      row.insertBefore(b, row.querySelector('.rd-pg'));
    }
    b.hidden = !on;
    if (!on) return;
    const scr = onScreen(), pr = pairOf(slotOf(st.cur));
    for (const sd of ['l', 'r']) {
      const q = pr.find((x) => sideOf(x) === sd);
      const i = b.querySelector('.m' + sd);
      i.classList.toggle('none', !q);
      i.classList.toggle('on', !!q && scr.includes(q));
    }
    const t = st.paged ? L('ارجع للصفحة', 'Back to the page', 'عُد إلى الصفحة') : L('اعرض الصفحتين', 'Show both pages', 'اعرض الصفحتين');
    if (b.getAttribute('aria-label') !== t) (b.setAttribute('aria-label', t), (b.title = t));
  }
  /* The spread's two tips, upright on a phone: the first time the words are across, where the facing page is
     (once); in both pages whole, how to get back to one (each time, for a moment). */
  function spTip(kind) {
    if (!st || !oneHome()) return;
    if (kind === 'first' && U.store.get('rdSpTip', false)) return;
    let t;
    if (kind === 'first') {
      const m = mateOf(st.cur);
      if (!m) return;
      U.store.set('rdSpTip', true);
      t = sideOf(m) === 'l'
        ? L('الصفحة التانية على الشمال — اسحب أو دوس الحافة', 'The facing page is to the left — swipe or tap the edge', 'الصفحة المقابلة إلى اليسار — اسحب أو اضغط الحافة')
        : L('الصفحة التانية على اليمين — اسحب أو دوس الحافة', 'The facing page is to the right — swipe or tap the edge', 'الصفحة المقابلة إلى اليمين — اسحب أو اضغط الحافة');
    } else t = L('دوس مرتين على صفحة تقرّبها', 'Double-tap a page to zoom in', 'انقر مرتين على صفحة لتقريبها');
    const rd = st.root.querySelector('.rd');
    let el = rd.querySelector('#rd-sptip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'rd-sptip';
      el.className = 'rd-sptip';
      el.setAttribute('role', 'status');
      rd.appendChild(el);
    }
    el.dataset.k = kind;
    el.textContent = t;
    el.hidden = false;
    requestAnimationFrame(() => el.classList.add('in'));
    clearTimeout(st.spTipT);
    const off = () => {
      document.removeEventListener('pointerdown', off, true);
      clearTimeout(st && st.spTipT);
      el.classList.remove('in');
      setTimeout(() => !el.classList.contains('in') && (el.hidden = true), 250);
    };
    setTimeout(() => document.addEventListener('pointerdown', off, true), 400);
    if (st) st.spTipT = setTimeout(off, kind === 'first' ? 7000 : 3500);
  }
  /* «الفهرس» in both pages whole: the heading's mark on page p, at line y, flashes */
  function flashHead(p, y) {
    setTimeout(() => {
      const ms = st && [...st.root.querySelectorAll(`.pg[data-p="${p}"] .hdm`)];
      if (!ms || !ms.length) return;
      const m = ms.sort((u, v) => Math.abs(parseFloat(u.style.top) - y * 100) - Math.abs(parseFloat(v.style.top) - y * 100))[0];
      if (Math.abs(parseFloat(m.style.top) - y * 100) > 4) return;
      m.classList.remove('flash');
      void m.offsetWidth;
      m.classList.add('flash');
    }, 120);
  }
  const bookRTL = () => st.book.lang !== 'en';
  /* A mouse (or a pen with hover) on a screen with room: «صفحة صفحة» gets a round arrow each side of the page, in
     the book's direction (in an Arabic book the next page is on the left). Phones and touch never see them. */
  const FINE = window.matchMedia ? window.matchMedia('(hover: hover) and (pointer: fine)') : { matches: false };
  const fine = () => FINE.matches;
  function turnUi() {
    const bs = st.root.querySelectorAll('.rd-turn');
    const on = st.paged && fine() && !st.land && window.innerWidth >= 600 && st.ws && st.ws[st.cur] > 0;
    for (const b of bs) b.hidden = !on;
    // «زراير التقليب» on the page: not while the laptop's arrows beside the page show (a mouse, the page whole:
    // the arrows do that job, bigger and off the paper), nor on «صفحة نضيفة» (nothing drawn on the paper)
    st.root.querySelector('.rd').classList.toggle('tb-on', !on && R.turnBtns() && R.marksPref() !== 'none');
    if (!on) return;
    const host = st.root.querySelector('.rd').getBoundingClientRect();
    let x0 = st.pagesEl.getBoundingClientRect().left - host.left + pageLeft(st.cur);
    let x1 = x0 + st.ws[st.cur];
    if (st.spread) {
      // the open book: beside its outer edges (a page alone keeps the room of its missing partner)
      const w = Math.max(...onScreen().map((q) => st.ws[q]));
      const spine = sideOf(st.cur) === 'r' ? x0 : x1;
      (x0 = spine - w), (x1 = spine + w);
    }
    const fr = bookLook() ? 26 : 0; // the cover board and the page edges
    for (const b of bs) {
      const left = b.classList.contains('tl');
      const d = left === bookRTL() ? 1 : -1;
      const t = st.spread
        ? d > 0 ? L('الصفحتين الجايين', 'Next two pages', 'الصفحتان التاليتان') : L('الصفحتين اللي قبلهم', 'Previous two pages', 'الصفحتان السابقتان')
        : d > 0 ? L('الصفحة الجاية', 'Next page', 'الصفحة التالية') : L('الصفحة اللي قبلها', 'Previous page', 'الصفحة السابقة');
      if (b.dataset.d !== String(d) || b.dataset.sp !== String(!!st.spread)) {
        b.dataset.d = String(d);
        b.dataset.sp = String(!!st.spread);
        b.setAttribute('aria-label', t);
        b.title = `${t} (${left ? '←' : '→'})`;
      }
      b.disabled = st.spread ? slotOf(st.cur) + d < 0 || slotOf(st.cur) + d > slotOf(st.N) : st.cur + d < 1 || st.cur + d > st.N;
      b.style.left = Math.round(U.clamp(left ? x0 - fr - 16 - 44 : x1 + fr + 16, 8, host.width - 52)) + 'px';
    }
  }

  /* «زراير التقليب» (owner's pick «١ · دايرة صغيرة» + «أ», round 48): drawn on the page, so they grow and shrink
     with the zoom. «اللي قبلها» above the words at the start edge of the column (top right in an Arabic book),
     «الجاية» under them at its end edge (bottom left): met at the top and at the foot of a page, never over the
     words or the margins' marks. A spread turns as a unit only while both pages are in view.
     Size: 4.5% of the page's width (what the mock-up drew on the owner's phone), 22–36px; touch area 44px (CSS). */
  const TB_K = 0.045, TB_MIN = 22, TB_MAX = 36, TB_GAP = 6;
  const tbSpread = () => st.spread && !(rows() && !st.both);
  const tbLabel = (d) => (tbSpread() ? (d > 0 ? L('الصفحتين الجايين', 'Next two pages', 'الصفحتان التاليتان') : L('الصفحتين اللي قبلهم', 'Previous two pages', 'الصفحتان السابقتان')) : d > 0 ? L('الصفحة الجاية', 'Next page', 'الصفحة التالية') : L('الصفحة اللي قبلها', 'Previous page', 'الصفحة السابقة'));
  const tbSize = (w) => Math.round(U.clamp(w * TB_K, TB_MIN, TB_MAX));
  /* which of the two page p carries: 'pv' and/or 'nx' (none when turned off; «صفحة نضيفة» hides them by .tb-on) */
  function tbOf(p) {
    if (!R.turnBtns() || !st.N) return '';
    if (tbSpread()) {
      const s = slotOf(p), pr = pairOf(s);
      return [p === pr[0] && s > 0 ? 'pv' : '', p === pr[pr.length - 1] && s < slotOf(st.N) ? 'nx' : ''].filter(Boolean).join(' ');
    }
    return [p > 1 ? 'pv' : '', p < st.N ? 'nx' : ''].filter(Boolean).join(' ');
  }
  /* where page p's words start and end, top to bottom (fractions of its height) */
  function inkSpan(p) {
    return st.trim.get(p) || textSpan(p) || st.trimMed || (st.tbx && st.tbx.y) || [0.06, 0.94];
  }
  /* Where page p's two buttons go, kept on the page as CSS vars (per button, --tbv-* the previous one and --tbn-* the
     next one: x, y the circle's centre in px from the page's corner, s its size, t its touch area's and ox, oy where
     that touch area's centre is from the circle's).
     Neither the circle nor its touch area may lie on a line of words or on a mark (a heading, a reaction, a note,
     «وقفت هنا», the dots, the bookmark). The circle: at the corner of the column, a little off the words; when that
     corner has no room it moves towards the paper's edge or out into the side margin, then gets smaller (16px at
     least), and only then goes beside the paper, past its outer edge. The touch area: 44px, reaching away from the words (up for
     the previous one, down for the next, out past the paper) when centred it would touch them; where even that has no
     room, smaller (never under the circle). What they keep off: the file's lines (pageLines), the ink measured once
     drawn (inkSpan) and the marks as last drawn (tbMarks, a frame after drawOverlay: tbQueue). */
  const TB_TOUCH = 44, TB_FLOOR = 16, TB_PAD = 2;
  const TB_MARKS = '.pg-ov > :not(svg):not(.pg-turn):not(.place-line):not(.hl-draft), .pg-ov > .place-line > .pl-tab, .pg-ov > .hlb > .hl-tag';
  /* page p's marks as boxes, in fractions of the page (from the drawn overlay; a zoom keeps them till measured again) */
  function tbMarks(p, el) {
    // lifted into a turn's fold it stands at a slant: measured once it lies still
    if (st.turning && el.closest('.pgt')) return void (st.tbWait = st.tbWait || new Set()).add(p);
    const r0 = el.getBoundingClientRect();
    if (!(r0.width > 0 && r0.height > 0)) return;
    const out = [];
    for (const m of el.querySelectorAll(TB_MARKS)) {
      const r = m.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) continue; // not showing (a tool is on, a kind hidden)
      out.push([(r.left - r0.left) / r0.width, (r.top - r0.top) / r0.height, (r.right - r0.left) / r0.width, (r.bottom - r0.top) / r0.height]);
    }
    el._tbMk = out;
  }
  /* page p's buttons placed again a frame from now, its marks measured first (after a redraw, its words read…) */
  function tbQueue(p) {
    if (!st || !st.els) return;
    const s0 = st;
    st.tbQ = st.tbQ || new Set();
    const queued = st.tbQ.size > 0;
    st.tbQ.add(p);
    if (queued) return;
    requestAnimationFrame(() => {
      if (st !== s0) return;
      const els = [...st.tbQ].map((q) => [q, st.els.get(q)]).filter(([q, el]) => el && (el.dataset.tb || tbOf(q)));
      st.tbQ.clear();
      for (const [q, el] of els) tbMarks(q, el); // every read first, then every write
      st.tbBarH = null;
      tbBarIn(); // the top bar's height, read with the rest
      for (const [q, el] of els) tbPlace(q, el);
      if (st.browsing) browseFit(); // the buttons moved: keep the «بتتصفّح» bar off them
    });
  }
  /* notes67 reader r3 (layout only): scrolling upright, a page is brought to its band's top 8px under topPad() (goTo),
     which is under the top bar's foot: the previous-page circle keeps its top 3px below the bar there, so it is never
     cut by it (it stays so while the bars are away: no jump on a tap). px from the band's top; 0 elsewhere. */
  function tbBarIn() {
    if (!st || st.land || st.paged || st.spread || !st.root) return 0;
    if (st.tbBarH == null) {
      const t = st.root.querySelector('.rd-top');
      st.tbBarH = t ? t.offsetHeight : 0;
    }
    return Math.max(0, st.tbBarH + 3 - (topPad() - 8));
  }
  function tbPlace(p, el) {
    const has = tbOf(p);
    if (el.dataset.tb !== has) el.dataset.tb = has;
    if (!has) return;
    const sp = String(!!tbSpread());
    if (el.dataset.tbsp !== sp) {
      // a page or two: say which (the overlay is drawn after a new page is placed, so this is for a way changed)
      el.dataset.tbsp = sp;
      for (const b of el.querySelectorAll('.pg-turn')) {
        b.setAttribute('aria-label', tbLabel(+b.dataset.d));
      }
    }
    const w = st.ws[p], h = st.hs[p];
    if (!(w > 0 && h > 0)) return;
    const s0 = tbSize(w);
    let [t0, t1] = inkSpan(p);
    const inkTop = t0;
    // whole pages (page by page, «صفحتين»): the corners of the book's text block, the same spot on every page (a
    // page whose words end halfway, a chapter's last, keeps «الجاية» down in its corner); scrolling: this page's words
    const whole = st.paged || st.spread;
    const by = whole && st.tbx && st.tbx.y;
    if (by) (t0 = Math.min(t0, by[0])), (t1 = Math.max(t1, by[1]));
    const col = colOf(p) || [0.07, 0.93], X0 = col[0] * w, X1 = col[1] * w;
    // what they keep off: each line of words, the ink above (under) them the lines don't account for (a picture, a
    // scan) as a block across the column, or with no lines known the whole block; the marks
    const obs = [];
    const rule = []; // (notes67 reader r4) kept off by the circle only: its 44px touch area may reach over a rule
    const ls = st.lineCache && st.lineCache.get(p);
    const lw = Array.isArray(ls) ? ls.filter((l) => l.b > l.t) : [];
    if (lw.length) {
      const lo = Math.min(...lw.map((l) => l.t)), hi = Math.max(...lw.map((l) => l.b));
      for (const l of lw) obs.push([l.x0 * w, l.t * h, l.x1 * w, l.b * h]);
      if (inkTop < lo - 0.01) obs.push([X0, inkTop * h, X1, lo * h]);
      /* notes67 reader r4: under a running head at the page's top, the space down to the next line holds its rule (a
         drawn line the words don't account for; the trim's ink rows are too coarse to find it): kept clear across the
         column from 2px under the head's line, so «اللي قبلها» stays beside or above the head, its foot no lower than
         the head's — about 6px over the rule, as on the first page (on the second page it sat on the rule) */
      const ln = lw.slice().sort((a, b) => a.t - b.t);
      if (ln.length > 1 && ln[0].b < 0.2 && (ln[1].t - ln[0].b) * h >= 8) rule.push([X0, ln[0].b * h + 2, X1, ln[1].t * h]);
      if (t1 > hi + 0.01) obs.push([X0, hi * h, X1, t1 * h]);
    } else obs.push([X0, t0 * h, X1, t1 * h]);
    for (const m of el._tbMk || []) obs.push([m[0] * w, m[1] * h, m[2] * w, m[3] * h]);
    // scrolling shows only the page's band (trimOf, beside the paper too when the words reach its top or foot): the
    // circle and its touch area stay inside it; a whole page has its slot's room above and below it (under the bars
    // while they show)
    const capV = 2 * s0 + 8;
    let vy0 = (st.cy[p * 2] || 0) * h, vy1 = (st.cy[p * 2 + 1] || 1) * h;
    if (whole && !st.paged) (vy0 = -6), (vy1 = h + 6); // «صفحتين» zoomed in: rows 14px apart
    else if (whole) {
      const H = st.slotH, sy = (st.spread ? slotOf(p) : p - 1) * H;
      vy0 = -U.clamp(st.tops[p] - sy - tbView().bar, 0, capV); // sideways: under the progress line
      vy1 = h + U.clamp(sy + H - st.tops[p] - h, 0, capV);
    }
    // A framed book has no usable paper above/below it. Look further along the header
    // for white space before placing a control on the binding.
    const framed = st.paged && bookLook() && (st.spread || sceneMode() === 'stay');
    if (framed) { vy0 = 0; vy1 = h; }
    const py0 = Math.max(0, vy0), py1 = Math.min(h, vy1); // the paper (what shows of it)
    const bIn = whole ? 0 : tbBarIn(); // the top: clear of the top bar (notes67 reader r3)
    const rtl = bookRTL();
    const fit = (top) => {
      // the corner: previous at the top of the column's start edge, next at the foot of its end edge
      const right = top === rtl;
      const ex = right ? X1 : X0, out = right ? 1 : -1, dir = top ? -1 : 1, wy = top ? t0 * h : t1 * h;
      // where the circle may go: from 2.5 circles inside the column's edge out to the paper's, from 3 circles into the
      // lines' rows (beside them, in the gutter) out to the paper's top (foot)
      // and, the last resort, beside the paper on its outer side: the room up to the screen's side (or the next
      // thing), 2 circles at most; scrolling clips a page 48px out (trimOf's clip-path)
      const L0 = pageLeft(p), cap = Math.min(2 * s0 + 8, whole ? 1e4 : 46);
      const room = out > 0 ? U.clamp((st.innerW || w) - L0 - w, 0, cap) : U.clamp(L0, 0, cap);
      const xa = ex - out * (framed && top ? 3.5 : 2.5) * s0, xb = out > 0 ? w + room : -room, ya = U.clamp(wy - dir * 3 * s0, vy0, vy1), yb = top ? vy0 : vy1;
      const near = obs.filter((o) => o[3] > Math.min(ya, yb) - TB_TOUCH && o[1] < Math.max(ya, yb) + TB_TOUCH);
      const clear = (x0, y0, x1, y1) => near.every((o) => o[2] <= x0 || o[0] >= x1 || o[3] <= y0 || o[1] >= y1);
      const offRule = (x0, y0, x1, y1) => rule.every((o) => o[2] <= x0 || o[0] >= x1 || o[3] <= y0 || o[1] >= y1);
      const spots = [];
      for (let y = Math.round(Math.min(ya, yb)); y <= Math.max(ya, yb); y += framed ? 1 : 2) for (let x = Math.round(Math.min(xa, xb)); x <= Math.max(xa, xb); x += 2) spots.push([x, y]);
      // the circle: the biggest that fits on the paper, nearest to its own spot (just inside the column's edge, a
      // little off the words); else the biggest beside the paper
      let s = 0, okc = [];
      // zoomed in: where the page lands across (tbHomeX), its first button is on the screen, not past its edge
      const hx = whole ? null : homeXOf(p), xs = hx == null ? null : [hx + 3 - L0, hx + tbView().cw - 3 - L0];
      // a whole page with no words known (a scan: what is taken for ink may be its dark edge): in the paper's corner
      if (whole && st.paged && !lw.length) {
        const z = Math.min(s0, 26), x = right ? w - z * 0.9 : z * 0.9, y = top ? z * 0.9 : h - z * 0.9;
        return { x, y, s: z, t: Math.min(TB_TOUCH, Math.round(z * 1.8)), ox: 0, oy: 0 };
      }
      // edge 0: on the paper; then (whole pages) there but over the thin rule under a running head; 1: beside the paper
      for (const [edge, soft, onScr] of [[0, 0, 1], [0, 0, 0], ...(whole ? [[0, 1, 0]] : []), [1, 0, 0]]) {
        if (onScr && !xs) continue;
        for (let z = s0; z >= TB_FLOOR && !okc.length; z -= 2) {
          const a = z / 2 + (framed && z <= 18 ? 1 : TB_PAD), xl = (edge && out < 0 ? -room : 0) + z / 2 + 1, xh = (edge && out > 0 ? w + room : w) - z / 2 - 1;
          const dx = ex - (out * z) / 2, dy = wy + dir * (TB_GAP + z / 2);
          const yl = (edge ? vy0 : py0) + z / 2 + 1 + (top ? bIn : 0), yh = (edge ? vy1 : py1) - z / 2 - 1;
          const x0 = onScr ? Math.max(xl, xs[0] + z / 2) : xl, x1 = onScr ? Math.min(xh, xs[1] - z / 2) : xh;
          okc = spots.filter(([x, y]) => x >= x0 && x <= x1 && y >= yl && y <= yh && clear(x - a, y - a, x + a, y + a) && (soft || offRule(x - a, y - a, x + a, y + a)));
          if (okc.length) (s = z), okc.sort((u, v) => Math.abs(u[0] - dx) + Math.abs(u[1] - dy) - Math.abs(v[0] - dx) - Math.abs(v[1] - dy));
        }
        if (okc.length) break;
      }
      if (!okc.length) {
        // no clear spot at all: the smallest where it covers the least (never the corner unchecked)
        const z = TB_FLOOR, a = z / 2 + TB_PAD;
        const ov = (x, y) => near.reduce((n, o) => n + Math.max(0, Math.min(o[2], x + a) - Math.max(o[0], x - a)) * Math.max(0, Math.min(o[3], y + a) - Math.max(o[1], y - a)), 0);
        let best = null;
        for (const [x, y] of spots) {
          if (x < -room + z / 2 + 1 || x > w + room - z / 2 - 1 || y < vy0 + z / 2 + 1 + (top ? bIn : 0) || y > vy1 - z / 2 - 1) continue;
          const c = ov(x, y);
          if (!best || c < best[2]) best = [x, y, c];
        }
        return best && { x: best[0], y: best[1], s: z, t: z, ox: 0, oy: 0 };
      }
      okc = okc.slice(0, 600);
      // the touch area: the biggest that is clear at one of those spots, centred on the circle or reaching away from
      // the words (and out, or in) from it; the nearest spot wins
      const fl = (t) => t / 2 - s / 2 - 1; // how far a touch area of size t moves to have one edge at the circle's
      for (let t = TB_TOUCH; t >= s; t -= 2) {
        // dir: away from the words (up for the previous one, down for the next); last, towards them (a spot pushed
        // below a mark at the top, above one at the foot)
        const f = fl(t), offs = [[0, 0], [0, dir * f], [out * f, 0], [out * f, dir * f], [-out * f, dir * f], [-out * f, 0], [0, -dir * f], [out * f, -dir * f]];
        for (const [x, y] of okc) {
          for (const [ox, oy] of offs) {
            const cx = x + ox, cy = y + oy, r = t / 2 + 1;
            // scrolling clips the page at its band: a touch area reaching past it would be cut short
            if (!whole && (cy - r < vy0 - 1 || cy + r > vy1 + 1)) continue;
            if (clear(cx - r, cy - r, cx + r, cy + r)) return { x, y, s, t, ox, oy };
          }
        }
      }
      return { x: okc[0][0], y: okc[0][1], s, t: s, ox: 0, oy: 0 };
    };
    for (const [k, v] of [['pv', 'tbv'], ['nx', 'tbn']]) {
      if (!has.includes(k)) continue;
      const top = k === 'pv';
      // no room anywhere near (words out to the paper's edge): the smallest, in the corner
      const s = TB_FLOOR, right = top === rtl;
      const b = fit(top) || { x: U.clamp((right ? X1 : X0) - ((right ? 1 : -1) * s) / 2, s / 2 + 1, w - s / 2 - 1), y: U.clamp(top ? t0 * h - TB_GAP - s / 2 : t1 * h + TB_GAP + s / 2, vy0 + s / 2 + 1 + (top ? bIn : 0), vy1 - s / 2 - 1), s, t: s, ox: 0, oy: 0 };
      el.style.setProperty(`--${v}-x`, Math.round(b.x) + 'px');
      el.style.setProperty(`--${v}-y`, Math.round(b.y) + 'px');
      el.style.setProperty(`--${v}-s`, b.s + 'px');
      el.style.setProperty(`--${v}-t`, b.t + 'px');
      el.style.setProperty(`--${v}-ox`, Math.round(b.ox) + 'px');
      el.style.setProperty(`--${v}-oy`, Math.round(b.oy) + 'px');
    }
  }
  /* the room page p needs above and below its words for them while scrolling ([top, bottom] fractions, or null) */
  function tbRoom(p, w, h) {
    const has = !st.spread && tbOf(p);
    if (!has || !(h > 0)) return null;
    const s = tbSize(w), [t0, t1] = inkSpan(p), k = (s + TB_GAP + 4) / h;
    // the previous one's room also clears the top bar (tbBarIn, notes67 reader r3)
    const r = [has.includes('pv') ? t0 - k - tbBarIn() / h : 1, has.includes('nx') ? t1 + k : 0];
    // past the paper's top (foot) only when the side margin by that corner can't hold the circle either (previous:
    // the start side, next: the end side)
    const col = colOf(p) || [0.07, 0.93], rtl = bookRTL();
    const side = (start) => (start === rtl ? 1 - col[1] : col[0]) * w >= TB_FLOOR + 2 * TB_PAD + 4;
    if (side(true)) r[0] = Math.max(0, r[0]);
    if (side(false)) r[1] = Math.min(1, r[1]);
    return r;
  }
  /* a tap on one: page by page and «صفحتين» turn as the tap zones do; scrolling goes to the top of the next page
     (or of the one before) */
  function tbTap(b) {
    if (!st) return;
    turnBars(); // first: the scene must be kept in view when the turn counts a page and moves its vehicle
    moved(+b.dataset.d || 1, () => tbGo(b));
  }
  function tbGo(b) {
    const pg = b.closest('.pg'), p = pg ? +pg.dataset.p : st.cur, d = +b.dataset.d || 1;
    st.lastTap = null; // never the first half of a double tap
    clearTimeout(st.tapT);
    if (st.spread) {
      if (!tbSpread()) {
        const to = p + d;
        if (to < 1 || to > st.N) return;
        if (slotOf(to) === slotOf(p)) {
          if (d > 0) return faceGo(to);
          // notes73: back to the facing page lands at its end (its last band), as back to the spread before does
          faceOff('gone');
          const ss = stopsOf(slotOf(to), true).filter((x) => x.p === to), t = ss[ss.length - 1];
          if (t) faceTo(to, t);
          return;
        }
        // A page button always goes to the adjacent page, even if it has already been read.
        st.aim = to;
        toStop(to, d < 0);
        return update();
      }
      if (slotOf(p) === slotOf(st.cur)) return turnSpread(d);
      st.aim = pairOf(U.clamp(slotOf(p) + d, 0, slotOf(st.N)))[0];
      return goTo(st.aim, false);
    }
    if (st.paged && p === st.cur) {
      turnNow(d);
      return tbHomeX(st.cur);
    }
    const to = U.clamp(p + d, 1, st.N);
    // notes73 (owner: «الصفحة مش في النص، بتيجي مزحلقة»; «اللي قبلها» better at the previous page's end): zoomed in, the
    // button sits at the column's corner, so a finger pans sideways to reach it; the page turned to lands at its own
    // place across (tbHomeX), not that pan. Back, a page taller than the room lands at its end, so reading goes on up.
    const vEnd = st.tops[to] + Math.round(st.cy[to * 2 + 1] * st.hs[to]);
    if (d < 0 && !st.paged && vEnd - vTop(to) > st.sc.clientHeight - topPad() - botPad() + 16) {
      jumpTo(Math.max(0, vEnd - (st.sc.clientHeight - botPad() + 8)));
      update();
    } else goTo(to, false);
    tbHomeX(to);
    const el = st.els.get(to);
    if (st.pagedPref && el && el.animate && !reduced() && !st.turning) el.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
  }
  /* notes73: where page p sits across after a turn button (one page at a time, not «صفحتين», whose stops place it):
     its words in the middle of the room between the rails, a little towards the line's end (as fitX keeps room for
     the marks' column); a column wider than the room from the start of its line. Nothing to do when nothing scrolls
     sideways. */
  function homeXOf(p, v = tbView()) {
    const sc = st && st.sc;
    if (!sc || st.spread || !(st.ws[p] > 0) || v.sw <= v.cw + 1) return null;
    const r = v.r, w = st.ws[p], L0 = pageLeft(p), c = colOf(p) || [0, 1];
    const a = L0 + c[0] * w, b = L0 + c[1] * w;
    const x = b - a + MARGIN_S + MARGIN_E <= r.w ? (a + b) / 2 - (r.cx + ((bookRTL() ? -1 : 1) * (MARGIN_S - MARGIN_E)) / 2) : bookRTL() ? b + MARGIN_S - r.x1 : a - MARGIN_S - r.x0;
    return U.clamp(Math.round(x), 0, v.sw - v.cw);
  }
  // the scroller's sizes, read once for all the pages whose buttons are placed together (each read lays the book out)
  function tbView() {
    if (!st) return null;
    if (!st.tbV) {
      const s0 = st;
      s0.tbV = { sw: st.sc.scrollWidth, cw: st.sc.clientWidth, r: roomX(), bar: st.land ? Math.max(12, barRoom()[0]) : 0 };
      queueMicrotask(() => (s0.tbV = null));
    }
    return st.tbV;
  }
  function tbHomeX(p) {
    const x = homeXOf(p);
    if (x == null) return;
    st.sc.scrollLeft = x;
    if (st.seen) st.seen.left = x;
  }
  R._homeX = (p) => (st ? homeXOf(p) : null); // for tests: page p's place across after a turn button (scrollLeft)
  R._turnBtns = () => {
    // for tests: the buttons showing, with their page, kind, box and touch area's size (t)
    if (!st) return [];
    return [...st.root.querySelectorAll('.pg-turn')].filter((b) => b.offsetParent && getComputedStyle(b).display !== 'none').map((b) => {
      const r = b.getBoundingClientRect(), pr = b.closest('.pg').getBoundingClientRect();
      // the touch area (its ::after), on the screen: [left, top, right, bottom] and its size t
      const a = getComputedStyle(b, '::after'), k = r.width / b.offsetWidth || 1;
      const tx = r.left + (b.clientLeft + parseFloat(a.left)) * k, ty = r.top + (b.clientTop + parseFloat(a.top)) * k, t = parseFloat(a.width) * k;
      return { p: +b.closest('.pg').dataset.p, k: b.classList.contains('pv') ? 'pv' : 'nx', x: r.left, y: r.top, w: r.width, h: r.height, t, touch: [tx, ty, tx + t, ty + parseFloat(a.height) * k], px: r.left - pr.left, py: r.top - pr.top, pw: pr.width, ph: pr.height };
    });
  };

  /* ---------- virtualised pages ---------- */
  function makeEl(p) {
    const el = document.createElement('div');
    el.className = 'pg';
    el.dataset.p = p;
    // .pg-snap: the printed block, what page by page snaps to the middle of the screen when the page is cut to the
    // words (the page itself may then be taller than the room between the bars)
    el.innerHTML = `<div class="pg-blank"><span>${L.num(p)}</span></div><div class="pg-ov" data-p="${p}"></div><i class="pg-snap" aria-hidden="true"></i>`;
    el.rw = 0;
    placeEl(p, el);
    st.pagesEl.appendChild(el);
    drawOverlay(p, el);
    return el;
  }
  function freeEl(el) {
    const c = el.querySelector('canvas');
    if (c) {
      c.width = 0;
      c.height = 0;
    }
    if (el.task) {
      try { el.task.cancel(); } catch (e) {}
    }
    el.remove();
  }

  /* The dock rests as one row («أأ» the text size, the tools button, the eye, the page); the tools
     button opens a second row with the marking tools. It folds again when the bars go away. */
  function dockOpen(on) {
    const rd = st && st.root && st.root.querySelector('.rd');
    if (!rd) return;
    rd.classList.toggle('dock-open', !!on);
    const b = rd.querySelector('.rd-dockb');
    if (b) {
      b.setAttribute('aria-expanded', String(!!on));
      b.classList.toggle('on', !!on);
    }
  }
  R._dock = (on) => dockOpen(on); // for tests: open the dock's second row
  R._lines = (p) => st && pageLines(p); // for tests: the lines of the file's words on page p
  R._band = (p) => st && st.cy && [st.cy[p * 2], st.cy[p * 2 + 1]]; // for tests: the part of page p that shows
  /* A class that changes the top bar's height (its second row): page by page, the page is sized to it again. */
  function barsClass(cls, on) {
    const rd = st.root.querySelector('.rd');
    if (rd.classList.contains(cls) === on) return;
    rd.classList.toggle(cls, on);
    if (st.paged && st.tops) relayout();
  }
  /* «إنت فين»: the headings in effect at the line a third down the screen (heads.js). */
  function hdStrip() {
    const el = st.root.querySelector('#rd-hstrip');
    if (!el || !A.Hd) return;
    let p = st.cur, y = 1;
    if (!st.paged && st.tops && st.hs) {
      const a = anchorAt(st.sc.clientWidth / 2, st.sc.clientHeight * 0.3);
      if (a && a.p) (p = a.p), (y = U.clamp(a.fy, 0, 1));
    }
    const path = A.Hd.pathAt(st.bookId, p, y);
    const cur = path.pop();
    const key = cur ? [...path, cur].map((h) => h.id + ':' + h.t).join('|') : '';
    if (el.dataset.k === key) return;
    el.dataset.k = key;
    el.hidden = !cur;
    barsClass('has-hstrip', !!cur);
    if (cur) el.innerHTML = `${U.icon('list')}${path.length ? `<span class="par" dir="auto">${path.map((h) => U.esc(A.Hd.short(A.Hd.title(h)))).join(' › ')} ›</span>` : ''}<b dir="auto">${U.esc(A.Hd.title(cur))}</b>`;
    // the small line under it: the chapter it is in (the book's title when it is a chapter itself)
    const sub = st.root.querySelector('.rd-bt2');
    if (sub) {
      sub.dataset.full = sub.title = cur && path.length ? A.Hd.title(path[0]) : st.book.title;
      fitSub();
    }
  }
  /* The small line's chapter, when it doesn't fit: its own name without the «الفصل الثالث:» before the colon
     («هوامش القرّاء · الورد ٥»), so the words that name it survive the ellipsis. The whole name stays in its title,
     the strip above and the contents. Measured again on a resize and when the bars come back. */
  function fitSub() {
    const sub = st && st.root.querySelector('.rd-bt2');
    const full = sub && sub.dataset.full;
    if (!full) return;
    const box = sub.closest('.rd-title');
    if (box) box.classList.remove('sub-off');
    sub.textContent = full;
    /* n68 idea 17: a chapter written the other way from the app («هوامش القرّاء» in English, an English chapter in
       Arabic) goes after the portion («Portion 5 · هوامش القرّاء»), so the line starts with words that read its way;
       each part is isolated (CSS .rd-sub.wird-first; the chapter keeps dir="auto") */
    const strong = full.match(/[A-Za-z\u00c0-\u024f]|[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/);
    const other = !!strong && /[A-Za-z\u00c0-\u024f]/.test(strong[0]) === (document.documentElement.dir === 'rtl');
    sub.parentElement.classList.toggle('wird-first', other);
    if (!sub.clientWidth || sub.scrollWidth <= sub.clientWidth + 1) return;
    const m = full.match(/^(?=[^:：]*\p{L})[^:：]{1,40}[:：]\s*(\S.*)$/u);
    if (m) sub.textContent = m[1];
    // n68 xt: room for three letters or so of it and «…» only (the phone's bigger font, the ٪ pill beside it): it
    // goes, and «الورد ٥ · ص ٣» keeps the line whole (reader.css .sub-off)
    if (box && sub.scrollWidth > sub.clientWidth + 1 && sub.clientWidth < 4 * parseFloat(getComputedStyle(sub).fontSize)) box.classList.add('sub-off');
  }
  function update() {
    if (!st || st.selecting) return;
    // a heading's card goes once the page is scrolled away from it
    if (st.cardTop != null && Math.abs(st.sc.scrollTop - st.cardTop) > 40) {
      st.cardTop = null;
      if (A.Hd) A.Hd.closeCard();
      if (A.InkO) A.InkO.closeCard();
    }
    const sc = st.sc;
    const top = sc.scrollTop;
    st.seen = { top, left: sc.scrollLeft }; // where a turn landed (turn.js), read here while the layout is clean
    const h = sc.clientHeight || window.innerHeight;
    // scrolled to the very end: the last page is the one I'm on, even when it is too short to reach the line a
    // third down the screen (else «خلّصت الكتاب؟» never comes)
    const atEnd = sc.scrollHeight > h && top + h >= sc.scrollHeight - 4;
    // «صفحتين»: the spread at the line a third down the screen, and which of its pages is being read (§4); whole
    // pairs are drawn
    const sp = st.spread && st.lx;
    const cur = sp ? spreadCur(top, h) : atEnd ? st.N : pageAt(top + h * 0.33);
    const first = Math.max(1, pageAt(top - h * 0.6));
    const last = sp ? Math.min(st.N, Math.max(...pairOf(slotAt(top + h * 1.6)))) : Math.min(st.N, pageAt(top + h * 1.6));
    const lo = Math.max(1, Math.min(first, cur - 1));
    const hi = Math.min(st.N, Math.max(last, cur + 2));
    for (let p = lo; p <= hi; p++) if (!st.els.has(p)) st.els.set(p, makeEl(p));
    const keep0 = st.zoom >= 2.5 ? 1 : st.zoom >= 1.6 ? 2 : st.zoom > 1.15 ? 4 : KEEP;
    const keep = st.spread ? Math.max(2, keep0) : keep0; // a spread: whole pairs
    for (const [p, el] of st.els) {
      if (p < cur - keep || p > cur + keep) {
        if (p < lo - 1 || p > hi + 1) {
          freeEl(el);
          st.els.delete(p);
        }
      }
    }
    const order = [];
    for (let p = lo; p <= hi; p++) order.push(p);
    order.sort((a, b) => Math.abs(a - cur) - Math.abs(b - cur));
    st.want = order;
    // scrolling: the words of the pages coming up say where their blank top and bottom are before they show
    if (!st.paged && !st.holdPaint)
      for (let p = Math.max(1, lo - 2); p <= Math.min(st.N, hi + 3); p++) {
        const part = partOf(p);
        if (part && !st.trim.has(p) && !(st.lineCache && st.lineCache.has(p)) && (part.pdf || part.local)) pageLines(p); // no part: a book with no file
      }
    if (cur !== st.cur) pageChanged(cur);
    else if (sp && st.both !== st.bothWas) (chrome(), st.panel && panelFollow()); // one page or two in view: the page box, the ring, the map, the panel's lit notes
    if (sp && st.both !== st.bothWas) for (const p of st.els.keys()) tbQueue(p);
    st.bothWas = st.both;
    // this visit to a spread: the seconds its first page had with both pages in view (pot, for the pass-on rule);
    // deep: the eye-line went below 60% of it (the second pass)
    if (sp && (!st.vis || st.vis.slot !== slotOf(st.cur))) st.vis = { slot: slotOf(st.cur), pot: 0, deep: false };
    if (sp) pillUi(); // the facing-page pill (upright at home)
    railRoom();
    markScale();
    hdStrip();
    turnUi();
    pump();
  }

  /* «صفحتين» in rows sideways: the pages pan under the rails, so each page gets the room between the rails in its own
     px (--vx0 / --vx1); the CSS keeps the edge dots, the lit dot and the «وقفت هنا» tab inside it (between the words
     and the rail, as scrolling sideways does) */
  function railRoom() {
    const on = !!(st.land && st.spread && !st.paged && st.lx);
    if (!on && !st.railVars) return;
    st.railVars = on;
    const r = on ? roomX() : null, sl = on ? st.sc.getBoundingClientRect().left : 0;
    for (const [q, el] of st.els) {
      const L0 = on ? el.getBoundingClientRect().left : 0;
      const v0 = on ? sl + r.x0 - L0 + 5 : 0, v1 = on ? sl + r.x1 - L0 - 5 : 0;
      // a page whose words are (nearly) all under a rail or off the screen keeps its marks at its own edge (the tab
      // squeezed into a strip beside the rail would sit over the facing page's words)
      const c = on && (colOf(q) || [0, 1]);
      if (!on || Math.min(c[1] * st.ws[q], v1) - Math.max(c[0] * st.ws[q], v0) < 90) {
        el.style.removeProperty('--vx0');
        el.style.removeProperty('--vx1');
        continue;
      }
      el.style.setProperty('--vx0', Math.round(v0) + 'px');
      el.style.setProperty('--vx1', Math.round(v1) + 'px');
    }
  }
  /* «صفحتين» with both pages small on the screen (upright, both whole): friends' faces, heading marks, reactions and
     the «وقفت هنا» tab shrink with the page (--mk on .rd-pages, 0.6–1; a page 380px wide or more keeps them whole) */
  function markScale() {
    const w = st.spread && st.ws ? st.ws[st.cur] || 0 : 0;
    const k = w ? Math.max(0.6, Math.min(1, w / 380)) : 1;
    const v = k < 0.98 ? k.toFixed(2) : '';
    if (st.mkWas === v) return;
    st.mkWas = v;
    st.pagesEl.classList.toggle('mk', !!v);
    if (v) st.pagesEl.style.setProperty('--mk', v);
    else st.pagesEl.style.removeProperty('--mk');
  }
  R._mk = () => (st ? st.mkWas || '' : ''); // for tests
  function targetPx(p) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    return Math.round(st.ws[p] * dpr);
  }

  async function pump() {
    if (!st || st.busy || st.holdPaint || !st.parts.length) return;
    const p = st.want.find((x) => {
      const el = st.els.get(x);
      // a page being turned: only what it turns to is drawn now (taps in a row: the pages ahead too, the next tap needs
      // them: a page not drawn yet has no turn button)
      if (st.turning && !st.turnFast && !onScreen().includes(x)) return false;
      return el && !el.failed && !partOf(x).failed && Math.abs((el.rw || 0) - targetPx(x)) > 2;
    });
    if (!p) return;
    st.busy = true;
    const s0 = st;
    try {
      await renderPage(p);
    } catch (e) {
      if (s0 === st && e && e.name !== 'RenderingCancelledException' && e.message !== 'closed') {
        console.warn('render', p, e);
        const el = st.els.get(p);
        if (el) el.failed = true;
      }
    }
    if (s0 !== st) return;
    st.busy = false;
    pump();
  }

  async function renderPage(p) {
    const part = partOf(p);
    const pdf = await loadPart(part);
    if (!st) throw new Error('closed');
    const page = await pdf.getPage(p - part.from + 1);
    const el = st.els.get(p);
    if (!el || !st) return;
    const vp1 = page.getViewport({ scale: 1 });
    const [w0, h0] = size(p);
    if (Math.abs(vp1.width / vp1.height - w0 / h0) > 0.03) {
      st.sizeFix[p] = [vp1.width, vp1.height];
      st.needRelayout = true;
    }
    const want = targetPx(p);
    let scale = want / vp1.width;
    const maxPx = st.zoom >= 1.6 ? 1.1e7 : 6.5e6;
    if (vp1.width * vp1.height * scale * scale > maxPx) scale = Math.sqrt(maxPx / (vp1.width * vp1.height));
    const vp = page.getViewport({ scale });
    const c = document.createElement('canvas');
    c.width = Math.floor(vp.width);
    c.height = Math.floor(vp.height);
    const ctx = c.getContext('2d', { alpha: false });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    const task = page.render({ canvasContext: ctx, viewport: vp });
    el.task = task;
    await task.promise;
    el.task = null;
    if (!st || !el.isConnected) {
      c.width = 0;
      return;
    }
    const old = el.querySelector('canvas');
    const blank = el.querySelector('.pg-blank');
    if (blank) blank.remove();
    if (old) {
      old.replaceWith(c);
      old.width = 0;
      old.height = 0;
    } else el.insertBefore(c, el.firstChild);
    if (st.land && p === st.cur) st.boat?.pageReady();
    el.rw = want;
    page.cleanup();
    if (!st.trim.has(p)) measureTrim(p, c);
    if (st.needRelayout) {
      st.needRelayout = false;
      relayout();
    }
  }

  /* ---------- navigation ---------- */
  function goTo(p, smooth = true, flashNid) {
    if (!st) return;
    p = U.clamp(p | 0, 1, st.N);
    motionOff();
    if (st.paged) {
      if (st.spread) st.aim = p; // p's spread, with p as the page being read
      jumpTo(slotY(p));
      smooth = false;
    } else if (rows()) {
      // rows: p's first stop (its half, the head of its words), p the page being read
      st.aim = p;
      toStop(p);
      smooth = false;
    } else {
      // a smooth jump: pages laid out again on the way (retrim, as they are drawn) aim it again, not stop it there
      const at = vTop(p) - topPad() + 8, over = sceneOver(at), lead = Math.max(topPad() - 8, over && over + 6), top = vTop(p) - lead;
      st.glide = smooth && !reduced() ? { p, top, lead, at: Date.now() } : null; // lead: the room over the page's first words
      st.head = { p, top, lead, at: Date.now() };
      st.sc.scrollTo({ top, behavior: st.glide ? 'smooth' : 'auto' });
    }
    if (flashNid) setTimeout(() => flash(flashNid), smooth ? 500 : 80);
    if (!smooth) update();
  }
  /* Page-by-page mode snaps with scroll-snap-stop: always, which in Chrome also stops jumps made from code
     at the next page. Switch snapping off for the jump itself. */
  function jumpTo(y) {
    motionOff();
    const sc = st.sc;
    st.glide = null;
    sc.style.scrollSnapType = 'none';
    sc.scrollTop = y;
    requestAnimationFrame(() => (sc.style.scrollSnapType = ''));
  }
  R.goTo = (p, nid) => (nid ? goToNote(p, nid) : goTo(p, true));
  /* To a line of a page (a heading): that line a little below the top of the screen. */
  function goToY(p, y) {
    if (!st) return;
    p = U.clamp(p | 0, 1, st.N);
    if (st.paged || !(st.tops[p] >= 0)) {
      goTo(p, false);
      if (st.spread) flashHead(p, U.clamp(y, 0, 1)); // both pages whole: the heading's mark flashes
      return;
    }
    if (rows()) {
      // a spread zoomed in: that line 22% down the screen, p's words across
      st.aim = p;
      landOn(p, U.clamp(y, 0, 1), null, 0.22);
      return update();
    }
    restoreAnchor(Object.assign({ p, fy: U.clamp(y, 0, 1), ay: st.sc.clientHeight * 0.22 }, atText() ? fitX(p) : { fx: 0.5, ax: st.sc.clientWidth / 2 }));
    update();
  }
  R.goToY = (p, y) => goToY(p, y);
  /* To a note: the page, with the note itself a little above the middle of the screen (zoomed in: across too),
     and a flash on it. */
  function goToNote(p, nid) {
    const n = S.notes.get(nid) || (S.priv && S.priv.notes && S.priv.notes[nid]) || (S.myNotes && S.myNotes.get(nid));
    const r = n && (A.Selection.stripes(n,p)[0] || n.rect);
    if (!r || st.paged || !(p >= 1 && p <= st.N)) return goTo(p, false, nid);
    const nfy = U.clamp((r.y || 0) + (r.h || 0) / 2, 0, 1), nfx = U.clamp((r.x || 0) + (r.w || 0) / 2, 0, 1);
    if (rows()) (st.aim = p), landOn(p, nfy, nfx, 0.4); // a spread zoomed in: its half, across and down
    else restoreAnchor(Object.assign({ p, fy: nfy, ay: st.sc.clientHeight * 0.4 }, atText() ? fitX(p) : { fx: nfx, ax: st.sc.clientWidth / 2 }));
    update();
    // then by the note itself, once its page is drawn (sizes may settle as the file loads): bring it to a bit
    // above the middle, and across when zoomed in; stop as soon as the reader touches the page
    const user0 = st.userAt;
    let tries = 0, flashed = false;
    const fix = () => {
      if (!st || st.userAt !== user0) return;
      const el = st.root.querySelector(`.pg[data-p="${p}"] [data-nid="${CSS.escape(nid)}"]`);
      if (el) {
        const er = el.getBoundingClientRect(), sr = st.sc.getBoundingClientRect();
        const dy = er.top + er.height / 2 - (sr.top + st.sc.clientHeight * 0.4);
        const dx = er.left + er.width / 2 - (sr.left + st.sc.clientWidth / 2);
        if (Math.abs(dy) > 3) st.sc.scrollTop += dy;
        if ((rows() ? !colFits(p) : st.zoom > 1.01) && Math.abs(dx) > 3) st.sc.scrollLeft += dx; // a spread: only when its words don't fit across
        if (!flashed && tries > 1) (flashed = true), flash(nid);
      }
      if (++tries < 14) setTimeout(fix, 220);
      else if (!flashed) flash(nid);
    };
    setTimeout(fix, 120);
  }
  R._noteOnScreen = (nid) => {
    const el = st && st.root.querySelector(`[data-nid="${CSS.escape(nid)}"]`);
    if (!el) return null;
    const er = el.getBoundingClientRect(), sr = st.sc.getBoundingClientRect();
    return { y: (er.top + er.height / 2 - sr.top) / st.sc.clientHeight, x: (er.left + er.width / 2 - sr.left) / st.sc.clientWidth };
  };
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function flash(nid) {
    const el = st && st.root.querySelector(`[data-nid="${CSS.escape(nid)}"]`);
    if (el) {
      el.classList.remove('flash');
      void el.offsetWidth;
      el.classList.add('flash');
    }
  }

  /* leaving a page forward, one or two pages on, after time on it: that page was read (not when you got to it).
     v: that visit to its spread (st.vis) */
  function leavePage(prev, p, v) {
    // «صفحتين»: one or two pages on is the same spread or the next one
    const on = st.spread ? p > prev && slotOf(p) - slotOf(prev) <= 1 : p > prev && p - prev <= 2;
    if (on && !st.browsing) {
      const t = st.dwell.get(prev) || 0;
      if (t >= leaveNeed(prev)) markSeen(prev);
      // where reading goes on moves with you, also over a page passed in a couple of seconds (a title page, a
      // picture), but not over pages a long scroll or a jump runs through
      if (t >= 2 && prev > st.front) {
        st.front = prev;
        // this phone's `last` (G.place's fallback before anything is saved) is written only where a page counts
        // (markSeen) or my hand moves my place: a page skimmed past never writes it (round 59; walks 60, C3)
      }
      if (st.spread) passOn(prev, p, t, v);
    }
  }
  function browseCheck() {
    const was = st.browsing;
    st.browsing = st.cur > st.front + 2 || st.cur < st.front - 1;
    if (was !== st.browsing) browseUi();
  }
  let presT = 0;
  function pageChanged(p, v = st.vis) {
    if (st.hold) return void (st.cur = p); // a sheet under a finger: the rest once it is let go (holdDone)
    leavePage(st.cur, p, v);
    st.cur = p;
    if (st.mode === 'ink') A.InkUI?.pageChanged();
    // the notes panel's «الورد N» follows the page into the next portion (notes67 bug climb r5: it kept the old one);
    // the list is drawn again only while it shows that portion, else only the chip's words change and the list stays
    // where it was scrolled (notes67 bug climb r6: at 900–1099px it went back to the top)
    if (st.panel && st.ptab === 'notes' && panelWirdKey() !== (st.root.querySelector('#rd-panel') || { dataset: {} }).dataset.w) panelWirdMoved();
    else if (st.panel) panelFollow(); // beside the page (≥1100px): this page's notes lit and in view
    // the panel's «الصور» tab comes and goes with the pictures covering this page (R3)
    if (st.panel && A.Pics && A.Pics.covering(st.bookId, p).map((x) => x.id).join() !== (st.picsKey || '')) renderPanelKeep();
    // further than ever: notes kept back «من غير حرق» on the pages now reached show up
    // by my reach (D.reach follows the page being read): in a spread, reading moving onto its second page shows
    // what was kept back there (notes67 bug climb; the spread's last page in view had already been counted)
    const top = D.reach(st.bookId);
    if (top > (st.spoilTop || 0)) {
      const was = st.spoilTop;
      st.spoilTop = top;
      if (was && A.V.noSpoil && A.V.noSpoil()) {
        redrawOverlays();
        // the notes panel too: its list left out the notes kept back (notes67 bug climb r2)
        if (st.panel && st.ptab === 'notes') renderPanel(), panelFollow();
      }
    }
    pgBox();
    browseCheck();
    clearTimeout(presT);
    presT = setTimeout(() => st && D.presence({ b: st.bookId, p: st.hold ? st.hold.p : st.cur }), 800); // a held sheet: still the page under it
    chrome();
  }

  /* The page box: the page, or «١٦–١٧» while both pages of a spread are in view (in the book's direction: the
     lower number on its own side) */
  function pgText() {
    const pr = onScreen();
    // a dash between two Arabic digits takes their right-to-left run, so a left-to-right book marks it LTR (LRM)
    const d = bookRTL() ? '–' : '\u200E–\u200E';
    return pr.length > 1 ? `${L.num(pr[0], { useGrouping: false })}${d}${L.num(pr[1], { useGrouping: false })}` : L.num(st.cur, { useGrouping: false });
  }
  function pgBox() {
    const inp = st.root.querySelector('#rd-pgin');
    if (!inp || document.activeElement === inp) return;
    inp.value = pgText();
    inp.dir = st.spread ? (bookRTL() ? 'rtl' : 'ltr') : '';
    inp.classList.toggle('two', onScreen().length > 1); // wide enough for «١٦–١٧» only while it shows two
  }
  /* A page counts as read when you go on from it after a few seconds on it (~4; ~10 past the end of my portion,
     where a look ahead is not reading), or after staying on it about as long as a page takes you (the last page
     of the book, or one you read without moving on). Getting to a page is not reading it. */
  const leaveNeed = (p) => {
    const mine = !st.priv && G.myCurrent(st.book);
    return mine && p > mine.to ? 10 : 4;
  };
  const stayNeed = () => U.clamp(Math.round(G.secsPerPage() * 0.6), 20, 90);
  // rw is set only after renderPage replaces the placeholder with the finished canvas.
  const drawn = (p) => st.els.has(p) && !!st.els.get(p).rw;
  function tick() {
    if (A.Selection.active()) return;
    if (!st || document.hidden) return;
    if (A.Turn && R.turnMotion() && !reduced()) A.Turn.idle(motionCtx());
    const idle = Date.now() - st.activeAt;
    if (idle > (st.focus && !st.focus.ended ? 600000 : 300000)) keepAwake(false); // a focus session keeps the screen on longer
    // a sheet under a finger: the page it is on is the one being read until it is let go
    const { p: cur, vis, both } = st.hold || { p: st.cur, vis: st.vis, both: st.both };
    const reading = idle < 180000 && (st.hold ? st.hold.drawn : drawn(cur));
    if (reading) {
      st.activeSecs++;
      st.secsPending++;
    }
    // «صفحتين» with letters too small to read (both pages whole on a phone held upright): an overview, nothing counts
    if (reading && !st.browsing && !(st.spread && !legible())) {
      const t = (st.dwell.get(cur) || 0) + 1;
      st.dwell.set(cur, t);
      if (t === stayNeed()) st.hold ? asHeld(() => markSeen(cur)) : markSeen(cur);
      // «صفحتين», the first page of the spread being read with both in view: its seconds are kept (the pass-on
      // rule); once it has had a page's worth of time, the next page's worth belongs to the second page
      if (st.spread && both && vis && vis.slot === slotOf(cur)) {
        const pr = pairOf(vis.slot);
        if (pr.length > 1 && cur === pr[0] && drawn(pr[1])) {
          vis.pot++;
          if (t >= stayNeed() && !st.hold) focusOn(pr[1]);
        }
      }
    }
    if (st.spread && st.lx && rows() && vis) {
      // a page that fits the screen: the pill after a few seconds on its spread's first page
      if (reading && cur === pairOf(vis.slot)[0]) vis.secs = (vis.secs || 0) + 1;
      pillUi();
    }
    if (st.focus) focusTick(reading);
    moveTip();
  }
  function markSeen(p) {
    if (st.browsing) return; // looking around doesn't count
    st.readAt = Date.now(); // a page counted (read again too): reading, not a look (round 59)
    if (p > (st.reach || 0)) st.reach = p; // as far as reading went
    if (p > st.front) {
      st.front = p;
      U.store.set('last:' + st.bookId, p);
    }
    const prog = D.prog(st.bookId);
    if ((prog && U.rangesHas(prog.seen, p)) || st.pending.has(p) || D.outboxHas(st.bookId, p)) return;
    if (st.boat && !st.priv && A.Exp.on('boat.pass')) {
      const seen = U.rangesAdd(prog?.seen, [...st.pending, ...st.saving, ...D.outboxSeen(st.bookId)]);
      const progress = (ranges) => G.readPct(st.book, { ...prog, seen: ranges });
      const before = progress(seen), after = progress(U.rangesAdd(seen, [p]));
      if (before && after > before) {
        const friend = D.bookProgs(st.bookId).find((x) => {
          if (x.u === S.me || !S.members.has(x.u) || !G.reads(st.book, x.u)) return false;
          const pct = G.readPct(st.book, x);
          return pct >= before && pct < after;
        });
        if (friend && !st.passed?.has(friend.u)) {
          (st.passed ||= new Set()).add(friend.u);
          st.boat.pass(friend.u);
        }
      }
    }
    st.pending.add(p);
    st.pendOn.set(p, { day: U.today(), t: st.readAt }); // the day it counted on (a save after midnight; notes67 bug climb r2)
    st.counted.add(p);
    st.cDay.set(p, U.today()); // the day it counted on, for «شيل من المقروء» after midnight (notes67 bug climb r3)
    st.sessionPages++;
    chapterCheck(p);
    const chip = st.root.querySelector('#rd-today');
    if (chip) {
      const pop = !st.boat || (!st.land && innerWidth > 520 && !A.Exp.reduced());
      chip.querySelector('b').firstChild.data = '+' + L.num(st.sessionPages);
      chip.hidden = false;
      // Avoid a forced layout for the counter when the boat is the only visible feedback.
      if (pop) {
        chip.classList.remove('pop');
        void chip.offsetWidth;
        chip.classList.add('pop');
      }
    }
    // A new pending page only changes the session count, the row and its checkmark.
    // A turn or sync still redraws the full header.
    const portion = st.boat && G.wirds(st.book).find((w) => st.cur >= w.from && st.cur <= w.to);
    if (portion) wirdProgress(portion, prog, p);
    else chrome();
  }
  async function flush() {
    if (!st || !D.canWrite() || !D.joined()) return;
    const bookId = st.bookId;
    const pages = [...st.pending];
    st.pending.clear();
    const pendOn = new Map(pages.map((p) => [p, st.pendOn.get(p)]));
    for (const p of pages) st.pendOn.delete(p);
    // resume where reading goes on, not where you looked around (a visit to a note changes nothing)
    const keepLast = st.noteVisit && st.front === st.front0 && prog0(bookId);
    const prog = D.prog(bookId);
    // never back over a newer place (another phone left open on an older page, a session opened before a jump
    // ahead): a page before the saved `last` is written only when I moved there myself (round 44)
    const moved = !!(st.moved && st.moved.last);
    // my hand moved my place and no page counted since: `last` goes to the page my hand put it on, not to a page
    // skimmed to after it (round 59 review)
    const handP = moved && st.moved.p && !(st.readAt > (st.handAt || 0)) ? st.moved.p : 0;
    // where reading goes on, no further than the furthest page that counted or my hand put my place on: pages
    // skimmed past after a page counted earlier in the session never move `last` (walks 60, C3)
    const front = st.reach ? Math.min(st.front, st.reach) : st.front;
    // the book opened on a place put by hand that holds against a `last` more than 2 pages past it (dragged there
    // before the update, an older app, a close that never saved): once a page counts, `last` comes down to where I
    // read, as a hand move does, unless reading moved it on after that place elsewhere (round 59 review)
    const down = !moved && !keepLast && !!st.dragged && st.readAt > st.dragged.t && !backElsewhere();
    // `last` goes forward only by reading (a page counted this session) or by my own hand, never by a page only
    // opened, skimmed or sat on (round 59, owner 2026-12-10: the 30 s on portion 10 that wrote `last` there); and
    // not over a place put by hand after that (on another phone, while this one stayed open): the pages still count
    const held = !keepLast && !moved && !down && front > prog0(bookId) && (!acted(placeOf(bookId)) || backElsewhere());
    const cur = keepLast || held ? prog0(bookId) : moved ? handP || front : !down && prog && prog.last > front ? prog.last : front;
    const dragAt = down ? st.dragged.at : '';
    // a hand move forward with nothing read since: `last` grew at the place's own time (its `lastAt` never beats that
    // place); read on after it, it grew by reading, now
    const handStamp = handP && st.moved.at;
    const fresh = pages.filter((p) => !(prog && U.rangesHas(prog.seen, p)));
    const secs = st.secsPending >= 30 ? st.secsPending : 0;
    if (secs) st.secsPending = 0;
    // the move is already saved (`last` is there): used up as well
    if (moved && prog && prog.last === cur) st.moved = Object.assign({}, st.moved, { last: false });
    if (!fresh.length && !secs && prog && prog.last === cur) return;
    if (!fresh.length && !secs && !moved && !down && Math.abs((st.lastSaved || 0) - cur) < 1) return;
    st.lastSaved = cur;
    // on their way: still drawn as read on the portion bar until the save lands (or waits in the outbox)
    const saving = st.saving;
    for (const p of fresh) saving.add(p);
    if (fresh.length) A.V.pageReadAt(bookId, fresh);
    if (fresh.length && A.V && A.V.readNow) A.V.readNow(bookId, fresh); // read on this phone now (V.autoDone)
    // brought down: this phone's copy says `cur` as soon as the save starts, so a close meanwhile is not "moved back
    // elsewhere" (backElsewhere) and the place is saved
    if (down) st.lastKnown = cur;
    // Persist before yielding: a tab closed during either write cannot run a catch handler.
    const session = st, move = st.moved;
    const last = fresh.length || (!held && (!prog || prog.last !== cur)) ? cur : 0;
    // pages counted before midnight go in with their own day (and time), not the day this save runs (notes67 bug
    // climb r2): the day's count and the streak stay on the day they were read
    // ---- notes70 P2 (exp-stage.js): while «مسرح الختام» is On, this sitting's pages carry its id (`sit`), so «أطول قعدة»
    // counts them once they are sent and credited
    if (fresh.length && !st.sitId && A.Exp && A.Exp.on && A.Exp.on('stage')) st.sitId = 'sit-' + D.newId();
    const sit = fresh.length && st.sitId ? { sit: st.sitId } : {};
    // ---- end notes70 P2
    const today = U.today(), older = new Map(), nowP = [];
    for (const p of fresh) {
      const o = pendOn.get(p);
      if (!o || !o.day || o.day === today) {
        nowP.push(p);
        continue;
      }
      const g = older.get(o.day) || { seen: [], t: 0 };
      g.seen.push(p);
      g.t = Math.max(g.t, o.t || 0);
      older.set(o.day, g);
    }
    for (const [day, g] of older) D.outboxAdd(Object.assign({ b: bookId, seen: g.seen, last: 0, n: g.seen.length, secs: 0, day }, g.t ? { at: new Date(g.t).toISOString() } : {}, sit));
    const entry = Object.assign({ b: bookId, seen: nowP, last, n: nowP.length, secs }, nowP.length ? sit : {});
    if (moved || down) entry.mv = 1;
    if (down) entry.dn = dragAt;
    if (handStamp) entry.la = handStamp;
    // pages carry when they were read, not when this save runs (notes67 bug climb): reading older than a place put
    // by hand on another phone never passes it for being saved later
    // a page read again moves `last` by reading too: its time, not this save's (notes67 bug climb r2), unless a hand
    // move after it gives `last` (its own time in `la`)
    if (st.readAt && (fresh.length || (last && !handStamp && (!moved || st.readAt > (st.handAt || 0))))) entry.at = new Date(st.readAt).toISOString();
    D.outboxAdd(entry);
    await D.flushOutbox();
    if (st === session) {
      if (U.store.get(D.outboxKey(bookId), []).some((e) => e.b === bookId && e.last)) st.lastSaved = 0;
      else {
        if (!held) st.lastKnown = cur;
        if (down) st.dragged = null;
        if (moved && st.moved === move) st.moved = Object.assign({}, move, { last: false });
      }
    }
    for (const p of fresh) saving.delete(p);
  }
  R.flush = flush;

  /* ---------- overlays: highlights, pins, bookmarks ---------- */
  function notesOn(p) {
    const out = [];
    for (const n of S.notes.values()) if (n.b === st.bookId && n.rect && (n.page === p || A.Selection.first(n) === p)) out.push(n);
    const priv = S.priv && S.priv.notes;
    if (priv) for (const [id, n] of Object.entries(priv)) if (n && n.b === st.bookId && n.rect && (n.page === p || A.Selection.first(n) === p)) out.push(Object.assign({ id, priv: true, by: S.me }, n));
    // brought in from a backup (mine, or a friend's from another circle, kept only for me)
    if (S.myNotes) for (const n of S.myNotes.values()) if (n.b === st.bookId && n.rect && (n.page === p || A.Selection.first(n) === p) && n.kind !== 'arch') out.push(Object.assign({ by: S.me }, n, { priv: true, my: true }));
    return out;
  }
  /* The middle of the line of words nearest y on page p (within 0.06 of the page), else y itself: «وقفت هنا» and a
     picture's 📷 placed at a line (pic-line) sit on it. Only the lines already read (pageLines). */
  function lineAt(p, y) {
    const ls = st.lineCache && st.lineCache.get(p);
    const mid = (l) => (l.t + l.b) / 2;
    const ln = Array.isArray(ls) && ls.length ? ls.reduce((a, l) => (Math.abs(mid(l) - y) < Math.abs(mid(a) - y) ? l : a)) : null;
    return ln && Math.abs(mid(ln) - y) < 0.06 ? mid(ln) : y;
  }
  function drawOverlay(p, el) {
    const ov = el.querySelector('.pg-ov');
    if (!ov) return;
    const ns = notesOn(p);
    const marks = S.priv && S.priv.marks && S.priv.marks[st.bookId];
    let html = marks && marks[p] ? `<span class="pg-mark" title="${U.esc(L('علامة', 'Bookmark'))}">${U.icon('bookmark')}</span>` : '';
    const moved = (S.priv && S.priv.moved) || {};
    const hidden = (S.priv && S.priv.hidden) || {};
    /* notes67 reader r2 (placement and look only: what is saved and what a tap does stay). Worked out in the page's px
       from its lines of words (pageLines; until they are read the marks keep their plain places and are drawn again):
       - a friend's face on a highlight is centred on the highlight's first line, on its start corner (the book's
         start), overlapping the tint by 6px; where that would cover a word it slides out until it clears, still
         touching the tint (--fd: how far its inner edge is past the tint's edge, --fy: its middle down the tint);
       - a pinned note's face rests in the gap between the two lines nearest its spot, at its spot's x slid sideways
         to the nearest place with no word under it (.gap);
       - a heading mark keeps 6px from a face; the resting «وقفت هنا» dots leave out a slot a face or a heading mark
         sits in (the lit one always shows).
       notes67 reader r3 (placement only):
       - a face on a highlight that starts at its line's first word (no indent's room between the tint's edge and the
         text block's) goes out past the text block, its inner edge 4px outside it (centre = text edge + radius + 4px),
         level with the highlight's first tinted line (it covered the «ا» of «الكبيرة»); faces in a paragraph's indent
         keep round 2's place. Its count badge sits on the face's top inner corner, or the outer one when the inner one
         is not free (a word under it, past the page) — the outer one too when neither is (.bo);
       - a pinned note's face keeps its outer edge 8px inside what shows of the page (the words and the margins
         «على قد الكلام» keeps), 10px clear of a reaction bubble, never over a word: it slides along its line gap (a
         little up or down within it when the whole gap is taken), its count badge on its inner top corner (.bl/.br). */
    const lines0 = st.lineCache && st.lineCache.get(p);
    const lns = Array.isArray(lines0) ? lines0 : null;
    const pw = (st.ws && st.ws[p]) || 0, ph = (st.hs && st.hs[p]) || 0;
    const geo = !!(lns && lns.length && pw && ph);
    const rtl = bookRTL();
    const FACE = 20, PIN = 26;
    const faces = []; // the faces drawn on this page (and their count badges), in px: [x0, x1, y0, y1]
    let pinWait = false;
    // the text block's columns (fractions)
    const colX = (twoCols() && colOf(p)) || st.tb || [0.07, 0.93];
    // reactions: one small bubble per line (drawn below), worked out first so a pinned note keeps clear of them
    const lines = new Map();
    for (const r of S.reacts.values()) {
      if (r.b !== st.bookId || r.page !== p || !r.e || !R.showsReact(r)) continue;
      const k = Math.round((r.y || 0) * RX_LINES);
      if (!lines.has(k)) lines.set(k, []);
      lines.get(k).push(r);
    }
    // their bubbles in px (CSS: 18px wide, 4px out from the words in the end margin; 3px padding, an emoji about 14px,
    // the count under them about 11px)
    const rxBoxes = [];
    if (pw && ph) {
      for (const [k, rs] of lines) {
        const ne = Math.min(2, new Set(rs.map((r) => r.e)).size), hh = 6 + ne * 14 + (rs.length > 1 ? 11 : 0), cy = (k / RX_LINES) * ph;
        const x0 = rtl ? colX[0] * pw - 22 : colX[1] * pw + 4;
        rxBoxes.push([x0, x0 + 18, cy - hh / 2, cy + hh / 2]);
      }
    }
    // what shows of the page across (px): the words and the margins «على قد الكلام» keeps beside them (MARGIN_S at the
    // start, MARGIN_E at the end), within the paper; sideways scrolling, not under the rails
    const showX = (() => {
      let lo = Math.max(0, colX[0] * pw - (rtl ? MARGIN_E : MARGIN_S)), hi = Math.min(pw, colX[1] * pw + (rtl ? MARGIN_S : MARGIN_E));
      if (st.land && !st.paged) {
        const vw = window.innerWidth || pw;
        lo = Math.max(lo, 76 - (vw - pw) / 2);
        hi = Math.min(hi, pw - 76 + (vw - pw) / 2);
      }
      return [lo, hi];
    })();
    // a count badge (13px) on a box's top corner, half out: [x0, x1, y0, y1] (right: on its right corner)
    const badgeBox = (b, right) => (right ? [b[1] - 7, b[1] + 6, b[2] - 6, b[2] + 7] : [b[0] - 6, b[0] + 7, b[2] - 6, b[2] + 7]);
    // how much of a box (px) lies over words (px²)
    const inkUnder = (x0, x1, y0, y1) => {
      let a = 0;
      for (const l of lns) {
        const oy = Math.min(l.b * ph, y1) - Math.max(l.t * ph, y0);
        if (oy <= 0.5) continue;
        for (const w of l.ws && l.ws.length ? l.ws : [[l.x0, l.x1]]) {
          const ox = Math.min(w[1] * pw, x1) - Math.max(w[0] * pw, x0);
          if (ox > 0.5) a += ox * oy;
        }
      }
      return a;
    };
    // the column of marks just outside the words on the start side (CSS: --tx1 + 14px in an Arabic book), and the
    // «وقفت هنا» dots' column (--tx1 + 25px; sideways scrolling, not past the rail), in px
    const markX = rtl ? Math.min(colX[1] * pw + 14, pw - 13) : Math.max(colX[0] * pw - 14, 13);
    const dotX = (() => {
      if (st.paged && bookLook()) return null; // the book look: the dots run down the page edges, past the marks
      const vw = window.innerWidth || pw;
      if (rtl) {
        let x = Math.min(colX[1] * pw + 25, pw - 8);
        if (st.land && !st.paged) x = Math.min(x, pw - 76 + (vw - pw) / 2 - 5);
        return x;
      }
      let x = Math.max(colX[0] * pw - 25, 8);
      if (st.land && !st.paged) x = Math.max(x, 76 - (vw - pw) / 2 + 5);
      return x;
    })();
    // «وقفت هنا» on this page: its line (the nearest line of words) and the lit dot on it, drawn below
    const pl = placeOf(st.bookId);
    const plY = pl && pl.p === p && (pl.manual || pl.y > 0.02) ? lineAt(p, pl.y) : null; // the lit dot sits on it too
    /* notes67 reader r4: what a friend's face keeps 6px from, in px (they never move for a face): the heading marks by
       their lines (markX; an Arabic book's l2 ● is a 10px lapis dot) and the lit «وقفت هنا» dot (dotX, 14×10) */
    const keepOff = [];
    if (pw && ph) {
      if (A.Hd) {
        for (const h of A.Hd.hand(st.bookId)) {
          if (h.page !== p || !R.showsHead(h)) continue;
          const l = U.clamp(+h.l || 1, 1, 4), hy = U.clamp(+h.y || 0, 0, 1) * ph, hw = l === 1 ? 8 : l === 4 ? 4 : 6;
          keepOff.push([markX - hw, markX + hw, hy - hw, hy + hw]);
        }
      }
      if (dotX != null && pl && pl.p === p && R.pillsPref() && D.canWrite()) {
        const n = R.pillCount(), y0 = st.cy ? Math.max(0, st.cy[p * 2]) : 0, y1 = st.cy ? Math.min(1, st.cy[p * 2 + 1]) : 1;
        for (let i = 0; i < n; i++) {
          const y = y0 + ((i + 0.5) / n) * (y1 - y0);
          if (Math.abs((plY != null ? plY : pl.y) - y) >= (0.5 * (y1 - y0)) / n) continue;
          const yy = (plY != null ? plY : y) * ph;
          keepOff.push([dotX - 7, dotX + 7, yy - 5, yy + 5]);
        }
      }
    }
    // the faces drawn so far as discs [cx, cy, r] (with their ring) and their count badges as boxes, for the next face
    const discs = [], badges = [];
    // how far a disc's edge is from a box (px; ≤ 0: they touch or overlap)
    const discGap = (cx, cy, rr, b) => Math.hypot(Math.max(0, b[0] - cx, cx - b[1]), Math.max(0, b[2] - cy, cy - b[3])) - rr;
    const boxGap = (a, b) => {
      const dx = Math.max(0, a[0] - b[1], b[0] - a[1]), dy = Math.max(0, a[2] - b[3], b[2] - a[3]);
      return dx || dy ? Math.hypot(dx, dy) : -1;
    };
    const RING = FACE / 2 + 1.5; // a face's radius with its ring in the paper's colour
    /* notes67 reader r4 (placement only): a friend's face on a highlight that starts at its line's first word (or in
       the line's indent: no word on that line before the tint) sits ON the highlight's corner: its centre on the
       tint's start edge, level with the line it is on (the first line), half over the tint and half in the margin.
       Its inner edge keeps 4px from that line's first glyph: where the tint's edge is closer to the words than that
       (no indent's room), the tint goes on under the face — a tab of the same tint with the same rounded end, about
       12px past the line's start (--fx, CSS .fx) — so the face is still on the highlight's edge, never alone in the
       margin. It keeps 6px from a heading mark and from the lit «وقفت هنا» dot, and 2px from another face (two on one
       highlight: one under the other); its count badge lies on no other face: for them it moves along the highlight's
       start edge (to the next line down, the tab following it, or up to the tint's top corner), never the dot or the
       mark. Round 3 put these faces 4px outside the text block, and down a page they lined up as a margin column. */
    const startFace = (r, top, hpx, tinted, opt) => {
      const s = rtl ? 1 : -1, edge = (rtl ? r.x + r.w : r.x) * pw;
      // a line's outermost glyph on the start side (px)
      const outer = (l) => {
        const ws = l.ws && l.ws.length ? l.ws : [[l.x0, l.x1]];
        return (rtl ? Math.max(...ws.map((w) => w[1])) : Math.min(...ws.map((w) => w[0]))) * pw;
      };
      // each tinted line's band of the tint (px): the line, out to half the gap to the next tinted one
      const bands = tinted.map((l, i) => [
        i ? Math.max(top, ((tinted[i - 1].b + l.t) / 2) * ph) : top,
        i < tinted.length - 1 ? Math.min(top + hpx, ((l.b + tinted[i + 1].t) / 2) * ph) : top + hpx,
      ]);
      const mid = (l) => ((l.t + l.b) / 2) * ph;
      const lineAtY = (cy) => tinted.reduce((k, l, i) => (Math.abs(mid(l) - cy) < Math.abs(mid(tinted[k]) - cy) ? i : k), 0);
      const lo = showX[0] + 2, hi = showX[1] - 2;
      const cy0 = U.clamp(mid(tinted[0]), top, top + hpx);
      let best = null;
      // along the start edge from the first line: down first, then up to the tint's top corner (at least 4px of the
      // face over the tint's height)
      for (let k = 0; k <= hpx + FACE; k++) {
        for (const dy of k ? [k, -k] : [0]) {
          const cy = cy0 + dy;
          if (cy < top - FACE / 2 + 4 || cy > top + hpx + FACE / 2 - 4) continue;
          const li = lineAtY(cy), L = tinted[li], gap = s * (edge - outer(L));
          if (gap < -2) continue; // a word on that line before the tint: not its line's start
          const ext = Math.max(0, Math.ceil(14 - gap)), cx = edge + s * ext;
          const fb = [cx - FACE / 2, cx + FACE / 2, cy - FACE / 2, cy + FACE / 2];
          let pen = 0;
          if (fb[0] - 1.5 < lo || fb[1] + 1.5 > hi) pen += 100;
          if (inkUnder(fb[0] - 4, fb[1] + 4, fb[2], fb[3]) >= 1) pen += 50; // 4px from the words
          for (const b of keepOff) pen += Math.max(0, 6 - discGap(cx, cy, RING, b)) * 4;
          for (const [x, y, rr] of discs) pen += Math.max(0, 2 - (Math.hypot(cx - x, cy - y) - RING - rr)) * 4;
          for (const b of badges) pen += Math.max(0, 1 - discGap(cx, cy, RING, b)) * 4;
          // the count badge: the face's top inner corner (towards the words), else its top outer one
          let bb = null, bo = false;
          if (opt.badge) {
            const bad = (b) =>
              (b[0] - 1.5 < lo || b[1] + 1.5 > hi || b[2] < 0 ? 100 : 0) +
              // (r4 fix 2) its whole box 4px clear of the words, as the face (1px let the inner corner sit 3px from
              // a line's first glyph: the «و» of «وقد»); then the outer corner
              (inkUnder(b[0] - 4, b[1] + 4, b[2], b[3]) >= 1 ? 30 : 0) +
              discs.reduce((a, [x, y, rr]) => a + Math.max(0, 1.5 - discGap(x, y, rr, b)) * 4, 0) +
              badges.reduce((a, q) => a + (boxGap(b, q) < 1 ? 10 : 0), 0) +
              keepOff.reduce((a, q) => a + Math.max(0, 6 - boxGap(b, q)) * 4, 0);
            const bin = badgeBox(fb, !rtl), bout = badgeBox(fb, rtl), pi = bad(bin), po = bad(bout);
            if (pi <= po) (bb = bin), (pen += pi);
            else (bb = bout), (bo = true), (pen += po);
          }
          const score = pen * 1000 + k + (dy < 0 ? 0.5 : 0);
          if (!best || score < best.score) best = { score, cx, cy, ext, li, fb, bb, bo };
        }
        if (best && best.score < 1000) break; // a place with nothing in the way, as near the first line as there is
      }
      if (!best) return null;
      const [b0, b1] = bands[best.li];
      return {
        d: best.ext - FACE / 2, // its inner edge past the tint's edge (negative: over the tint)
        fy: hpx ? (best.cy - top) / hpx : 0.5,
        box: best.fb,
        disc: [best.cx, best.cy, RING],
        badge: best.bb,
        bo: best.bo,
        tab: best.ext ? { x: best.ext, t: b0 - top, h: b1 - b0, t0: b0 - top < 0.5, b0: top + hpx - b1 < 0.5 } : null,
      };
    };
    const hlFace = (r, opt = {}) => {
      const edge = (rtl ? r.x + r.w : r.x) * pw, s = rtl ? 1 : -1;
      const box = (d, cy) => {
        const a = edge + s * d, b = a + s * FACE;
        return [Math.min(a, b), Math.max(a, b), cy - FACE / 2, cy + FACE / 2];
      };
      const top = r.y * ph, hpx = r.h * ph;
      if (!geo) {
        // no words known (a scan, or not read yet): touching the tint's edge, in the middle of its first line or so
        const cy = top + Math.min(hpx / 2, 11);
        return { d: 0, fy: hpx ? (cy - top) / hpx : 0.5, box: box(0, cy) };
      }
      // the first line of the tint: the top one it covers for most of its height
      const on = lns.filter((l) => Math.min(l.b, r.y + r.h) - Math.max(l.t, r.y) > (l.b - l.t) * 0.4).sort((a, b) => a.t - b.t)[0];
      const cy = on ? U.clamp(((on.t + on.b) / 2) * ph, top, top + hpx) : top + Math.min(hpx / 2, 11);
      // notes67 reader r4: a highlight with no word before it on its first line: its face on the tint's corner
      // (startFace; it replaces round 3's place 4px outside the text block)
      const tinted = lns.filter((l) => Math.min(l.b, r.y + r.h) - Math.max(l.t, r.y) > (l.b - l.t) * 0.4).sort((a, b) => a.t - b.t);
      if (on && tinted.length) {
        const f = startFace(r, top, hpx, tinted, opt);
        if (f) return f;
      }
      let best = null;
      for (let d = -6; d <= 0; d++) {
        const bx = box(d, cy), a = inkUnder(...bx);
        if (!best || a < best.a - 0.5) best = { d, cy, a, bx };
        if (!a) break;
      }
      // every place on the line covers a word (a highlight that starts inside a line): sitting on the tint's top
      // edge at its start corner, if that is clearer
      if (best.a) {
        const cy2 = top - FACE / 2 + 2;
        for (let d = -6; d <= 0; d++) {
          const bx = box(d, cy2), a = inkUnder(...bx);
          if (a < best.a - 0.5) best = { d, cy: cy2, a, bx };
          if (!a) break;
        }
      }
      return { d: best.d, fy: hpx ? (best.cy - top) / hpx : 0.5, box: best.bx };
    };
    const pinFace = (r, badge) => {
      const x = r.x * pw, y = r.y * ph, hf = PIN / 2;
      // the gaps between the lines (and over the first, under the last); the one nearest the spot
      const ls = lns.slice().sort((a, b) => a.t - b.t);
      const gaps = [ls[0].t * ph - hf, ls[ls.length - 1].b * ph + hf];
      for (let i = 0; i + 1 < ls.length; i++) gaps.push(((ls[i].b + ls[i + 1].t) / 2) * ph);
      const gy = U.clamp(gaps.reduce((a, g) => (Math.abs(g - y) < Math.abs(a - y) ? g : a), gaps[0]), hf, ph - hf);
      // notes67 reader r3: its outer edge 8px inside what shows of the page, 10px clear of a reaction bubble; the badge
      // on the inner top corner (towards the page's middle)
      const lo = showX[0] + 8, hi = showX[1] - 8;
      const boxAt = (cx, cy) => [cx - hf, cx + hf, cy - hf, cy + hf];
      const inner = (cx) => cx < pw / 2; // true: the badge on its right corner
      const ok = (b) => b[0] >= lo && b[1] <= hi && rxBoxes.every((q) => Math.max(q[0] - b[1], b[0] - q[1]) >= 10 || Math.max(q[2] - b[3], b[2] - q[3]) >= 10);
      /* notes67 reader r4 fix 2: the faces and count badges drawn before it on this page (a friend's face on the
         corner of a highlight the gap runs under) are in its way as they are for a highlight's face: its face keeps
         2px from another face and off another badge; its badge (its whole 13px box) lies on no other face or badge —
         on the inner top corner as before, on the outer one when only that one is clear of them. Before, it slid out
         to the start margin beside such a face and its badge sat on that face's lower half. */
      const R0 = hf + 1; // with its ring
      const faceHit = (cx, cy) =>
        discs.some(([x0, y0, rr]) => Math.hypot(cx - x0, cy - y0) - R0 - rr < 2) || badges.some((q) => discGap(cx, cy, R0, q) < 1);
      const badgeHit = (bb) => discs.some(([x0, y0, rr]) => discGap(x0, y0, rr, bb) < 1.5) || badges.some((q) => boxGap(bb, q) < 1);
      // the badge's corner at a spot: the inner one, unless only the outer one is clear of the faces (null: neither)
      const corner = (b, cx, strict) => {
        if (!badge || !strict) return inner(cx);
        if (!badgeHit(badgeBox(b, inner(cx)))) return inner(cx);
        const ob = badgeBox(b, !inner(cx));
        return ob[2] >= 0 && ob[0] >= 0 && ob[1] <= pw && !badgeHit(ob) ? !inner(cx) : null;
      };
      const ink = (b, right) => inkUnder(...b) + (badge ? inkUnder(...badgeBox(b, right)) : 0);
      // along the gap from the spot (sideways first; then a little up or down in it, when the whole gap is taken);
      // first keeping clear of the faces drawn before it, then (none such) as before
      const search = (strict) => {
        let best = null;
        for (const dy of [0, 4, -4, 8, -8, 12, -12, ...(strict ? [16, -16, 20, -20, 24, -24] : [])]) {
          const cy = U.clamp(gy + dy, hf, ph - hf);
          for (let dx = 0; dx <= pw; dx += 2) {
            let hit = null;
            for (const sx of dx ? [-1, 1] : [1]) {
              const cx = x + sx * dx;
              if (cx < hf || cx > pw - hf) continue;
              const b = boxAt(cx, cy);
              if (!ok(b)) continue;
              if (strict && faceHit(cx, cy)) continue;
              const right = corner(b, cx, strict);
              if (right == null) continue;
              const a = ink(b, right), score = dx + 3 * Math.abs(dy);
              if (!best || a < best.a - 0.5 || (a <= best.a + 0.5 && score < best.score)) best = { cx, cy, a, score, right };
              if (!a) hit = cx;
              if (hit != null) break;
            }
            if (hit != null || (best && !best.a && dx + 3 * Math.abs(dy) >= best.score)) break;
          }
          if (best && !best.a && best.score <= 3 * Math.abs(dy)) break;
        }
        return best;
      };
      let best = search(true);
      if (!best || best.a) {
        const loose = search(false);
        if (loose && (!best || loose.a < best.a - 0.5)) best = loose;
      }
      // no place keeps those clear (a very narrow page): the nearest with no word under it, as round 2
      if (!best) {
        for (let dx = 0; dx <= pw && !(best && !best.a); dx += 2) {
          for (const sx of dx ? [-1, 1] : [1]) {
            const cx = x + sx * dx;
            if (cx < hf || cx > pw - hf) continue;
            const a = inkUnder(...boxAt(cx, gy));
            if (!best || a < best.a - 0.5) best = { cx, cy: gy, a };
            if (!a) break;
          }
        }
      }
      const cx = best ? best.cx : x, cy = best ? best.cy : gy, b = boxAt(cx, cy);
      const right = best && best.right != null ? best.right : inner(cx);
      return { x: cx / pw, y: cy / ph, box: b, right, badge: badge ? badgeBox(b, right) : null };
    };
    /* night paper: how strong a tint is (--na at rest, --nl lit) so every colour comes out about as light as the
       others (screen over the night page, #1b1d23): the light colours (amber) need less, the deep ones more.
       notes67 reader r3: darker, near round 1's (amber about #5a4a26, green #2f5141, blue #3a4568: a luminance about
       0.066), so the page's ink keeps about 7:1 on them (round 2's mid-tone bands, about #46527a, cut it).
       n68 idea 14: fainter still (a luminance about 0.04: amber about #3d382c, green #283c3b, blue #2f384e). The
       overlay sits in .pg-ov's own stacking context, so the tint lies over the light words as well as the paper and
       darkened them; at about 15–20% (was 25–31%) they darken less. Lit (a touch, the eye panel open) 14 points
       more, at most 50%. Day paper is unchanged. */
    const nightTint = (hex) => {
      let h = String(hex).replace('#', '');
      if (h.length <= 4) h = h.slice(0, 3).split('').map((c) => c + c).join('');
      const c = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0), pp = [27, 29, 35];
      const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      const lum = (q) => 0.2126 * lin(q[0]) + 0.7152 * lin(q[1]) + 0.0722 * lin(q[2]);
      const scr = pp.map((v, i) => 255 - ((255 - v) * (255 - c[i])) / 255);
      const at = (a) => lum(pp.map((v, i) => v + a * (scr[i] - v)));
      let lo = 0, hi = 0.6;
      for (let i = 0; i < 14; i++) at((lo + hi) / 2) < 0.04 ? (lo = (lo + hi) / 2) : (hi = (lo + hi) / 2);
      const a = U.clamp(lo, 0.12, 0.4);
      return `--na:${Math.round(a * 100)}%;--nl:${Math.round(Math.min(0.5, a + 0.14) * 100)}%`;
    };
    /* Owner's pick, 2026-11-27 (upright and sideways, page by page, zoomed, wide): people's marks sit where they were
       made — who highlighted (face, ؟, count) on the highlight's corner, a pinned note on its spot, headings in the
       start margin, reactions in the end margin (the two most used emoji and how many). */
    for (const n of ns) {
      if (!R.showsNote(n)) continue;
      if (n.by !== S.me && hidden[n.id]) continue;
      const mv = n.by !== S.me && moved[n.id];
      const stripes = A.Selection.stripes(n, p);
      const r = stripes[0] || (mv ? Object.assign({}, n.rect, { x: mv.x, y: mv.y }) : n.rect);
      const col = U.col(n.color, COLORS[0]);
      const rc = n.replies ? Object.values(n.replies).filter(Boolean).length : 0;
      const likes = n.likes ? Object.values(n.likes).filter(Boolean).length : 0;
      const label = U.esc(D.authorName(n) + (n.text ? ': ' + n.text.slice(0, 80) : ''));
      const pv = n.my ? 'my' : n.priv ? 1 : '';
      const face = D.authorAvatar(n, 'xs');
      // a friend's mark rests quiet (CSS .oth): the printed words lead; mine stay as they are
      const mine = n.by === S.me;
      const oth = mine ? '' : ' oth';
      if (!stripes.length && r.w < 0.012 && r.h < 0.012) {
        if (!lns) pinWait = true;
        // until the page's words are known: at its spot, its foot on it (as before)
        const g = geo ? pinFace(r, rc > 0) : null;
        if (g) faces.push(g.box), g.badge && (faces.push(g.badge), badges.push(g.badge));
        else if (pw && ph) faces.push([r.x * pw - PIN / 2, r.x * pw + PIN / 2, r.y * ph - PIN, r.y * ph]);
        // (notes67 reader r4) a face on a highlight keeps 2px from it too
        const pb = faces[faces.length - (g && g.badge ? 2 : 1)];
        if (pb && pw && ph) discs.push([(pb[0] + pb[1]) / 2, (pb[2] + pb[3]) / 2, PIN / 2 + 1]);
        html += `<button class="pinb${n.priv ? ' priv' : ''}${mv ? ' moved' : ''}${g ? ' gap ' + (g.right ? 'br' : 'bl') : ''}${oth}" data-nid="${U.esc(n.id)}" data-priv="${pv}" style="left:${(g ? g.x : r.x) * 100}%;top:${(g ? g.y : r.y) * 100}%;--c:${U.esc(col)};--a:${U.esc(D.color(n.by))}" aria-label="${label}">${face}${rc ? `<i>${L.num(rc)}</i>` : ''}</button>`;
      } else {
        if (!lns) pinWait = true;
        let fv = '', bo = '';
        if (pw && ph) {
          const f = hlFace(r, { badge: rc + likes > 0 });
          faces.push(f.box);
          discs.push(f.disc || [(f.box[0] + f.box[1]) / 2, (f.box[2] + f.box[3]) / 2, RING]);
          fv = `;--fd:${f.d}px;--fy:${r4(f.fy * 100)}%`;
          // notes67 reader r4: the tint goes on under the face (the tab, CSS .fx)
          if (f.tab) {
            fv += `;--fx:${f.tab.x}px;--ft:${r4(f.tab.t)}px;--fh:${r4(f.tab.h)}px`;
            bo += ' fx' + (f.tab.t0 ? ' ft0' : '') + (f.tab.b0 ? ' fb0' : '');
          }
          if (f.badge) {
            faces.push(f.badge);
            badges.push(f.badge);
            if (f.bo) bo += ' bo';
          } else if (rc + likes) {
            // notes67 reader r3: the count badge on the face's top inner corner (towards the words), or the outer one
            // when the inner one has a word under it or is off the paper; the outer one too when neither is free
            const free = (b) => b[0] >= 0 && b[1] <= pw && b[2] >= 0 && (!geo || inkUnder(...b) < 1);
            const bin = badgeBox(f.box, !rtl), bout = badgeBox(f.box, rtl);
            const useOut = !free(bin);
            faces.push(useOut ? bout : bin);
            badges.push(useOut ? bout : bin);
            if (useOut) bo += ' bo';
          }
        }
        for (const band of stripes.slice(1)) {
          html += `<button class="hlb k-${U.esc(n.kind || 'hl')}${n.priv ? ' priv' : ''}${oth}" data-nid="${U.esc(n.id)}" data-priv="${pv}" style="left:${band.x * 100}%;top:${band.y * 100}%;width:${band.w * 100}%;height:${band.h * 100}%;--c:${U.esc(col)};${nightTint(col)}" aria-label="${label}"></button>`;
        }
        html += `<button class="hlb k-${U.esc(n.kind || 'hl')}${n.priv ? ' priv' : ''}${bo}${oth}" data-nid="${U.esc(n.id)}" data-priv="${pv}" style="left:${r.x * 100}%;top:${r.y * 100}%;width:${r.w * 100}%;height:${r.h * 100}%;--c:${U.esc(col)};--a:${U.esc(D.color(n.by))};${nightTint(col)}${fv}" aria-label="${label}"><span class="hl-tag">${face}${n.kind === 'q' ? '<b>؟</b>' : ''}${rc + likes ? `<i>${L.num(rc + likes)}</i>` : ''}</span></button>`;
      }
    }
    const inCol = []; // the faces and heading marks in or by the dots' column: [x0, x1, y0, y1] in px
    const nearDots = (b) => dotX != null && (rtl ? dotX - 3 - b[1] : b[0] - (dotX + 3)) < 6;
    for (const b of faces) if (nearDots(b)) inCol.push(b);
    // «الفهرس»: a small mark by each heading's line (◆ فصل ● مبحث ○ مطلب • فرع), on its own line, in the start margin
    if (A.Hd) {
      for (const h of A.Hd.hand(st.bookId)) {
        if (h.page !== p || !R.showsHead(h)) continue;
        const l = U.clamp(+h.l || 1, 1, 4);
        // notes67 reader r4: it stays in its column by its line (round 2 pushed it out past a face, onto the «وقفت هنا»
        // dots' column, where it read as a lit dot touching the face): the faces keep 6px from it instead (hlFace); the
        // dots' slot it sits in stays empty (below)
        if (pw && ph) {
          const hy = U.clamp(+h.y || 0, 0, 1) * ph, hw = l === 1 ? 8 : l === 4 ? 4 : 6;
          const b = [markX - hw, markX + hw, hy - hw, hy + hw];
          if (nearDots(b)) inCol.push(b);
        }
        html += `<button class="hdm l${l}${h.by === S.me ? ' mine' : ''}${h.t ? '' : ' noname'}" data-act="hd-mark" data-hid="${U.esc(h.id)}" style="top:${U.clamp(+h.y || 0, 0, 1) * 100}%" aria-label="${U.esc(A.Hd.name(l) + (h.t ? ': ' + A.Hd.title(Object.assign({ src: 'hand', p: h.page, b: h.b }, h)) : ''))}">${A.Hd.icon(l)}</button>`;
      }
    }
    // reactions: one small bubble per line, the most used emoji and how many (lines: worked out above)
    for (const [k, rs] of lines) {
      const cnt = new Map();
      for (const r of rs) cnt.set(r.e, (cnt.get(r.e) || 0) + 1);
      const most = [...cnt.entries()].sort((a, b) => b[1] - a[1]);
      // in the end margin, the two most used
      const top = most.slice(0, 2).map((x) => x[0]).join('');
      const mine = rs.some((r) => r.by === S.me);
      const popIt = st.rxPop === p + ':' + k && mine;
      if (popIt) st.rxPop = null;
      html += `<button class="rx-m${mine ? ' mine' : ''}${popIt ? ' pop' : ''}" data-act="rx-show" data-p="${p}" data-k="${k}" style="top:${(k / RX_LINES) * 100}%" aria-label="${L(`ردود فعل: ${L.num(rs.length)}`, `Reactions: ${rs.length}`)}">${top}${rs.length > 1 ? `<i>${L.num(rs.length)}</i>` : ''}</button>`;
    }
    // «الصور» (R3): one 📷 in the end margin near the top of the first page of a picture's place (how many under it);
    // pic-line: a picture placed at a line (pl.y) has its 📷 by that line (the nearest line of words, as «وقفت هنا»),
    // several on one line fold into one; the rest stay at the top
    if (A.Pics) {
      const ps = A.Pics.startingAt(st.bookId, p).filter(R.showsPic);
      if (ps.length) {
        const y0 = st.cy ? Math.max(0, st.cy[p * 2]) : 0;
        const spots = new Map(); // 'top' or the line's place (a page fraction) → its pictures
        let wait = false;
        for (const x of ps) {
          const ly = A.Pics.lineY(x.pl);
          if (ly != null && !Array.isArray(st.lineCache && st.lineCache.get(p))) wait = true;
          const at = ly == null ? 'top' : r4(lineAt(p, ly));
          if (!spots.has(at)) spots.set(at, []);
          spots.get(at).push(x);
        }
        for (const [at, xs] of spots) {
          const top = at === 'top';
          const y = top ? y0 + 0.035 : at;
          const lab = top ? L(`صور الصفحة دي: ${L.num(xs.length)}`, `Pictures for this page: ${xs.length}`, `صور هذه الصفحة: ${L.num(xs.length)}`) : L(`صور عند السطر ده: ${L.num(xs.length)}`, `Pictures at this line: ${xs.length}`, `صور عند هذا السطر: ${L.num(xs.length)}`);
          html += `<button class="rx-m pic-m${top ? '' : ' at-ln'}${xs.some((x) => x.by === S.me) ? ' mine' : ''}" data-act="pic-m" data-p="${p}" data-ids="${U.esc(xs.map((x) => x.id).join(','))}" style="top:${y * 100}%" aria-label="${lab}">📷${xs.length > 1 ? `<i>${L.num(xs.length)}</i>` : ''}</button>`;
        }
        // the page's lines not read yet: drawn again on them once they are
        if (wait) {
          const s0 = st;
          pageLines(p).then(() => {
            const el2 = st === s0 && st.els.get(p);
            if (el2) drawOverlay(p, el2);
          });
        }
      }
    }
    // the circle's ink («خط إيدي»): who drew it, a small face at its start-top corner (ink-o.js; the strokes are a layer)
    if (A.InkO && A.Ink && !st.priv) html += A.InkO.faces(p, st.bookId);
    // «وقفت هنا» on its line (the nearest one; owner's pick, 2026-11-27, every way the book is held): a line across
    // the page and a green tab «وقفت هنا» where the line starts; the dots along the start margin put it on any line
    // with one tap. (pl, plY: worked out above, so the faces keep clear of the lit dot)
    if (plY != null) {
      const tab = `${U.icon('bookmark')}<span>${L('وقفت هنا', 'Stopped here', 'توقفت هنا')}</span>`;
      html += `<div class="place-line" style="top:${plY * 100}%"><button class="pl-tab" data-act="place-off" title="${L('وقفت هنا — دوس تشيلها', 'Stopped here — tap to remove', 'توقفت هنا — اضغط لإزالتها')}" aria-label="${L('شيل علامة وقفت هنا', 'Remove the stopped-here line', 'أزل علامة وقفت هنا')}">${tab}</button></div>`;
    }
    if (R.pillsPref() && D.canWrite()) {
      const n = R.pillCount();
      // over the part of the page that shows (scrolling cuts the blank top and bottom off)
      const y0 = st.cy ? Math.max(0, st.cy[p * 2]) : 0, y1 = st.cy ? Math.min(1, st.cy[p * 2 + 1]) : 1;
      // small dots down the start margin, always there (upright and sideways)
      const sh = Math.max(22, Math.round(((y1 - y0) * (st.hs[p] || 800)) / n));
      for (let i = 0; i < n; i++) {
        const y = y0 + ((i + 0.5) / n) * (y1 - y0);
        const on = pl && pl.p === p && Math.abs((plY != null ? plY : pl.y) - y) < (0.5 * (y1 - y0)) / n;
        // notes67 reader r2: a resting dot's slot with a face or a heading mark in it (by the dots' column) stays empty
        if (!on && inCol.length && ph) {
          const s0 = (y0 + (i / n) * (y1 - y0)) * ph, s1 = (y0 + ((i + 1) / n) * (y1 - y0)) * ph, dy = y * ph;
          if (inCol.some((b) => ((b[2] + b[3]) / 2 >= s0 && (b[2] + b[3]) / 2 < s1) || (b[3] > dy - 9 && b[2] < dy + 9))) continue;
        }
        html += `<button class="pill-edge${on ? ' on' : ''}" data-act="place" data-p="${p}" data-y="${r4(y)}" style="top:${(on && plY != null ? plY : y) * 100}%;--sh:${sh}px" aria-label="${L(`وقفت هنا: ص ${L.num(p)}`, `I stopped here: p. ${p}`)}"></button>`;
      }
    }
    // «زراير التقليب»: both are always here; which ones show is the page's data-tb (placeEl → tbPlace) and CSS
    // the chevron points the way the page goes: in an Arabic book the next one is on the left
    html += `<button class="pg-turn pv" data-act="pgturn" data-d="-1" aria-label="${tbLabel(-1)}">${U.icon(bookRTL() ? 'fwd' : 'back')}</button><button class="pg-turn nx" data-act="pgturn" data-d="1" aria-label="${tbLabel(1)}">${U.icon(bookRTL() ? 'back' : 'fwd')}</button>`;
    // the pins wait for the page's lines (above): drawn again once they are read
    if (pinWait) {
      const s0 = st;
      pageLines(p).then(() => {
        const el2 = st === s0 && st.els.get(p);
        if (el2) drawOverlay(p, el2);
      });
    }
    const draft = ov.querySelector('.hl-draft');
    ov.innerHTML = html;
    if (draft) ov.appendChild(draft);
    if (A.Ink) A.Ink.mount(p, ov); // my ink's two layers, first in the overlay
    if (A.InkO && A.Ink) A.InkO.mount(p, ov, st.priv ? null : st.bookId); // the circle's ink before them (mine on top)
    tbQueue(p); // the turn buttons keep off the marks just drawn
  }
  function redrawOverlays() {
    for (const [p, el] of st.els) drawOverlay(p, el);
    retrimSoon(); // a mark added or shown may need more of its page
  }

  /* ---------- annotation drawing ---------- */
  function setMode(m) {
    if (!st) return;
    const was = st.mode;
    motionOff();
    st.mode = st.mode === m ? 'none' : m;
    // usage.js: a tool taken up (the pen counts as ink.on, in ink.js)
    const useK = { hl: 'rd.hl', pin: 'rd.note', head: 'rd.head' }[st.mode];
    if (useK && st.mode !== was && A.Use) A.Use.hit(useK);
    if (st.mode !== 'none') hideOrient(), hideOffer(); // the sideways hint never sits over a highlight or a note
    // «صفحتين» upright, both pages whole (too small to mark): a mark tool first goes home on the page being read
    if (st.mode !== 'none' && was === 'none' && st.spreadPref && st.paged && narrow() && spreadHomeZ() > st.fitZ) (st.mapFrom = null), spreadFit('refit', { p: st.cur });
    if (st.mode !== 'none' && R.marksPref() === 'none') R.setMarks('mine', true);
    st.root.querySelector('.rd').dataset.mode = st.mode;
    // the turn buttons fit around the marks that show; a tool hides some of them (reactions, the dots)
    if ((was === 'none') !== (st.mode === 'none')) for (const p of st.els.keys()) tbQueue(p);
    const hint = st.root.querySelector('#rd-hint');
    hint.hidden = !['pin','head'].includes(st.mode); // the pen has its own strip (#rd-ink)
    if (st.mode === 'ink') {
      // the bars stay while the pen is on
      st.uiHidden = false;
      st.root.querySelector('.rd').classList.remove('ui-off');
      st.inkDock = st.root.querySelector('.rd').classList.contains('dock-open');
      dockOpen(false);
    } else if (was === 'ink' && st.inkDock && !st.land && st.mode === 'none') {
      dockOpen(true);
    }
    if (A.Ink && (was === 'ink') !== (st.mode === 'ink')) {
      A.Ink.mode(st.mode === 'ink');
      retrimSoon(); // whole pages while it is on, trimmed around the ink again after
    }
    // the how-to (upright, in the dock) and in fewer words (sideways, a card in the rail under the tools)
    const say = (ic, long, short) => `${ic}<span class="h-l">${long}</span><span class="h-s">${short}</span><button class="hint-x" data-act="mode-off">${U.icon('close')}<b>${L('إلغاء', 'Cancel')}</b></button>`;
    hint.innerHTML =
      st.mode === 'pin'
          ? say(U.icon('pin'), L('دوس مكان الملاحظة', 'Tap where the note goes', 'اضغط مكان الملاحظة'), L('دوس مكانها', 'Tap its spot', 'اضغط مكانها'))
          : st.mode === 'head'
            ? say(A.Hd.icon(1), L('دوس جنب العنوان', 'Tap beside the heading', 'اضغط بجانب العنوان'), L('دوس جنب السطر', 'Tap by the title', 'اضغط بجانب السطر'))
            : '';
    for (const b of st.root.querySelectorAll('[data-tool]')) b.classList.toggle('on', b.dataset.tool === st.mode);
  }

  function bindDraw() {
    let drag = null;
    // a mouse (or a pen that hovers) pressed on the page with no tool on: dragging it along the words highlights
    // them at once, like «ظلّل»; it starts after 8px of travel on a line of words (elsewhere it does nothing)
    let maybe = null;
    st.pagesEl.addEventListener('pointerdown', (e) => {
      if (st.mode === 'ink') return (maybe = null); // the pen's own (ink.js)
      if (st.mode === 'none') {
        maybe = null;
        if ((e.pointerType !== 'mouse' && e.pointerType !== 'pen') || !fine() || e.button !== 0 || !e.isPrimary) return;
        if (e.target.closest('[data-nid], .pill-edge, .place-line, .rx-m, .hdm, .mg-grp, button, a')) return;
        const pg = e.target.closest('.pg');
        const ov = pg && pg.querySelector('.pg-ov');
        if (!ov || !pg.querySelector('canvas')) return;
        maybe = { pg, ov, r: ov.getBoundingClientRect(), cx: e.clientX, cy: e.clientY, p: +pg.dataset.p, id: e.pointerId };
        pageLines(maybe.p);
        return;
      }
      const ov = e.target.closest('.pg-ov');
      if (!ov) return;
      if (st.mode === 'head') {
        // a tap beside a heading: the page still scrolls under the finger
        const r = ov.getBoundingClientRect();
        drag = { ov, r, x0: (e.clientX - r.left) / r.width, y0: (e.clientY - r.top) / r.height, cx: e.clientX, cy: e.clientY, t: Date.now(), p: +ov.dataset.p, id: e.pointerId, tap: true };
        drag.x = drag.x0;
        drag.y = drag.y0;
        return;
      }
      e.preventDefault();
      const r = ov.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width;
      const y = (e.clientY - r.top) / r.height;
      drag = { ov, r, x0: x, y0: y, x, y, p: +ov.dataset.p, id: e.pointerId };
      try { ov.setPointerCapture(e.pointerId); } catch (er) {}
      if (st.mode === 'hl') {
        drag.el = document.createElement('div');
        drag.el.className = 'hl-draft';
        ov.appendChild(drag.el);
        pageLines(drag.p); // the page's lines, so the highlight sits on the words (snapRect)
      }
    });
    st.pagesEl.addEventListener('pointermove', (e) => {
      if (maybe && !drag && e.pointerId === maybe.id) {
        if (Math.hypot(e.clientX - maybe.cx, e.clientY - maybe.cy) < 8) return;
        const m = maybe;
        maybe = null;
        if (st.mode !== 'none' || st.rx) return;
        const lines = highlightLines(m.p);
        const at = (cx, cy) => [(cx - m.r.left) / m.r.width, (cy - m.r.top) / m.r.height];
        const onLine = ([fx, fy]) => Array.isArray(lines) && lines.some((l) => fy >= l.t - 0.006 && fy <= l.b + 0.006 && fx >= l.x0 - 0.02 && fx <= l.x1 + 0.02);
        const [x0, y0] = at(m.cx, m.cy);
        if (!onLine([x0, y0]) && !onLine(at(e.clientX, e.clientY))) return; // not over the words: nothing
        drag = { ov: m.ov, r: m.r, x0, y0, x: x0, y: y0, p: m.p, id: e.pointerId, auto: true };
        try { m.pg.setPointerCapture(e.pointerId); } catch (er) {}
        drag.el = document.createElement('div');
        drag.el.className = 'hl-draft';
        m.ov.appendChild(drag.el);
      }
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.tap) {
        if (Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) > 12) drag = null; // a scroll, not a tap
        return;
      }
      drag.x = U.clamp((e.clientX - drag.r.left) / drag.r.width, 0, 1);
      drag.y = U.clamp((e.clientY - drag.r.top) / drag.r.height, 0, 1);
      if (drag.el) {
        const x = Math.min(drag.x0, drag.x), y = Math.min(drag.y0, drag.y);
        const r = snapRect(drag.p, { x, y, w: Math.abs(drag.x - drag.x0), h: Math.abs(drag.y - drag.y0) });
        drag.el.classList.toggle('snap', !!r.snap);
        Object.assign(drag.el.style, { left: r.x * 100 + '%', top: r.y * 100 + '%', width: r.w * 100 + '%', height: r.h * 100 + '%' });
      }
    });
    const end = (e) => {
      if (maybe && e.pointerId === maybe.id) maybe = null;
      if (!drag || e.pointerId !== drag.id) return;
      const d = drag;
      drag = null;
      if (d.auto) st.swiped = Date.now(); // the click after the drag doesn't hide the bars
      if (st.mode === 'head') {
        if (!d.tap || Date.now() - d.t > 900 || Math.hypot(e.clientX - d.cx, e.clientY - d.cy) > 12) return;
        swallowGhostClick(e.clientX, e.clientY); // the click that follows would hide the bars
        setMode('head'); // one at a time: the tool goes off
        placeHead(d.p, d.y);
        return;
      }
      let rect;
      if (st.mode === 'pin') rect = { x: r4(d.x), y: r4(d.y), w: 0, h: 0 };
      else {
        const x = Math.min(d.x0, d.x), y = Math.min(d.y0, d.y);
        rect = { x: r4(x), y: r4(y), w: r4(Math.abs(d.x - d.x0)), h: r4(Math.abs(d.y - d.y0)) };
        // on the lines it covers, top to bottom of the words (when the file has words); a flat drag takes its line
        const s = rect.w < 0.02 ? rect : snapRect(d.p, rect);
        if (s.snap) rect = { x: r4(s.x), y: r4(s.y), w: r4(s.w), h: r4(s.h) };
        if (rect.w < 0.02 || rect.h < 0.008) {
          if (d.el) d.el.remove();
          return;
        }
      }
      const crop = rect.w ? cropOf(d.p, rect) : null;
      if (st.mode === 'pin' && e.pointerType !== 'mouse') swallowGhostClick(e.clientX, e.clientY);
      focusOn(d.p); // a spread: a mark made on a page says it is the one being read
      A.V.composeNote({ bookId: st.bookId, page: d.p, rect, crop, onlyMe: st.priv }, () => {
        if (d.el) d.el.remove();
        if (st && st.mode !== 'none') setMode(st.mode);
      });
    };
    st.pagesEl.addEventListener('pointerup', end);
    st.pagesEl.addEventListener('pointercancel', (e) => {
      if (drag && drag.el) drag.el.remove();
      drag = maybe = null;
    });
  }
  const r4 =(v) => Math.round(v * 10000) / 10000;
  /* A heading where the finger went down: on the line there (its words as the name, when the file has words);
     a mark already on that line opens instead. */
  async function placeHead(p, y) {
    focusOn(p); // a spread: the hand is on this page, so the eye is
    const near = A.Hd.hand(st.bookId).find((h) => h.page === p && Math.abs((+h.y || 0) - y) < 0.018);
    if (near) return A.Hd.edit({ head: A.Hd.get(st.bookId, near.id) });
    const s0 = st;
    const line = await R.lineText(p, y);
    const lines = await pageLines(p);
    if (s0 !== st) return;
    const yy = line && line.y != null ? line.y : y;
    const crop = cropOf(p, { x: 0.03, y: Math.max(0, yy - 0.028), w: 0.94, h: 0.056 });
    A.Hd.edit({ bookId: st.bookId, page: p, y: r4(yy), crop, lh: line && line.h, text: (line && line.t) || '', top: A.Hd.topByLines(lines, yy) });
  }
  /* The lines of words on page p, from the file, in fractions of the page: [{t, b, x0, x1}] top to bottom ([] for
     a scanned page). Kept per page while the book is open; a promise until read. */
  function pageLines(p) {
    if (!st) return Promise.resolve([]);
    st.lineCache = st.lineCache || new Map();
    const got = st.lineCache.get(p);
    if (got) return Array.isArray(got) ? Promise.resolve(got) : got;
    const s0 = st;
    const pr = (async () => {
      try {
        const part = partOf(p);
        const pdf = await loadPart(part);
        return await textLines(await pdf.getPage(p - part.from + 1));
      } catch (e) {
        return [];
      }
    })().then((lines) => {
      if (st === s0) {
        st.lineCache.set(p, lines);
        if (!st.trim.has(p) && lines.length) retrimSoon(); // the words say where the page's band is, until it is drawn
        if (lines.length) tbQueue(p); // the turn buttons keep off these lines
        if (A.Hd && lines.length) A.Hd.learnTop(st.bookId, p, lines); // which headings open this page (heads.js)
      }
      return lines;
    });
    st.lineCache.set(p, pr);
    return pr;
  }
  /* A PDF.js page's lines of words (pageLines; also selection.js for a highlight's preview drawn off the reader). */
  async function textLines(page) {
    const vp = page.getViewport({ scale: 1 });
    if (vp.rotation) return [];
    const tc = await page.getTextContent();
    const its = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim() || !(it.width > 0)) continue;
      const pt = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
      const h = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10;
      const sty = (tc.styles && tc.styles[it.fontName]) || {};
      const asc = sty.ascent > 0.3 && sty.ascent < 1.6 ? sty.ascent : 0.85;
      const dsc = sty.descent < 0 && sty.descent > -0.8 ? -sty.descent : 0.25;
      // where each word sits across the run (by its share of the letters): a highlight's ends go to whole words
      const a = pt[0] / vp.width, w = it.width / vp.width, n = it.str.length, ws = [];
      for (const m of it.str.matchAll(/\S+/g)) {
        const s0 = m.index / n, s1 = (m.index + m[0].length) / n;
        ws.push(it.dir === 'rtl' ? [a + w * (1 - s1), a + w * (1 - s0)] : [a + w * s0, a + w * s1]);
        ws[ws.length - 1].push(m[0]);
      }
      its.push({ base: pt[1], h, t: (pt[1] - h * asc) / vp.height, b: (pt[1] + h * dsc) / vp.height, x0: pt[0] / vp.width, x1: (pt[0] + it.width) / vp.width, s: it.str, ws });
    }
    page.cleanup();
    its.sort((a, b) => a.base - b.base);
    const lines = [];
    for (const it of its) {
      const ln = lines[lines.length - 1];
      if (ln && Math.abs(it.base - ln.base) < Math.max(ln.h, it.h) * 0.4) {
        ln.t = Math.min(ln.t, it.t);
        ln.b = Math.max(ln.b, it.b);
        ln.x0 = Math.min(ln.x0, it.x0, it.x1);
        ln.x1 = Math.max(ln.x1, it.x0, it.x1);
        ln.s += ' ' + it.s;
        ln.ws = ln.ws.concat(it.ws);
      } else lines.push(Object.assign({}, it, { x0: Math.min(it.x0, it.x1), x1: Math.max(it.x0, it.x1) }));
    }
    // Some scans have a searchable stamp or folio but no body text.
    // Using just that strip for layout collapses the page on first open.
    if (lines.every(l => (l.t > .92 || l.b < .08) && (isFolio(l) || l.x1-l.x0 < .45))) return [];
    // the words too (short): a page number alone on its line is told apart by them (textSpan)
    return lines.map(({ t, b, x0, x1, s, ws }) => ({ t, b, x0, x1, s: s.length > 24 ? s.slice(0, 24) : s, ws }));
  }
  R.textLines = (page) => textLines(page).catch(() => []);
  // Keep detected geometry out of the PDF text cache. It can guide a stroke,
  // but cannot provide text for copying, search or chapter names.
  function highlightLines(p) {
    const lines = st?.lineCache?.get(p);
    if (Array.isArray(lines) && lines.length) return lines;
    const canvas = st?.els.get(p)?.querySelector('canvas');
    return A.Selection.scan(canvas);
  }
  /* A highlight dragged by finger, put on the lines it covers. */
  function snapRect(p, r, lines = highlightLines(p)) {
    if (!Array.isArray(lines) || !lines.length) return r;
    let y0 = r.y, y1 = r.y + r.h;
    if (r.h < 0.008) {
      const on = lines.find((l) => y0 >= l.t - 0.004 && y0 <= l.b + 0.004);
      if (!on) return r;
      (y0 = on.t), (y1 = on.b);
    }
    const hit = lines.filter((l) => Math.min(l.b, y1) - Math.max(l.t, y0) > Math.min((l.b - l.t) * 0.35, (y1 - y0) * 0.5));
    if (!hit.length) return r;
    const t = Math.min(...hit.map((l) => l.t)), b = Math.max(...hit.map((l) => l.b));
    const pad = 0.004;
    let x0 = Math.max(r.x, Math.min(...hit.map((l) => l.x0)) - pad);
    let x1 = Math.min(r.x + r.w, Math.max(...hit.map((l) => l.x1)) + pad);
    // an end that falls inside a word takes the whole word (never half a word)
    const words = hit.flatMap((l) => l.ws || []);
    const in0 = words.filter(([a, b2]) => x0 > a && x0 < b2), in1 = words.filter(([a, b2]) => x1 > a && x1 < b2);
    if (in0.length) x0 = Math.min(...in0.map((w) => w[0])) - pad;
    if (in1.length) x1 = Math.max(...in1.map((w) => w[1])) + pad;
    if (x1 - x0 < 0.02) (x0 = r.x), (x1 = r.x + r.w);
    return { x: x0, y: t, w: x1 - x0, h: b - t, snap: true };
  }
  R._snap = async (p, r) => (await pageLines(p), snapRect(p, r));
  /* The words of the line nearest y on page p (from the file's text, if it has any): {t, y} or null. */
  R.lineText = async (p, y) => {
    if (!st) return null;
    try {
      const part = partOf(p);
      const pdf = await loadPart(part);
      const page = await pdf.getPage(p - part.from + 1);
      const vp = page.getViewport({ scale: 1 });
      const tc = await page.getTextContent();
      const items = [];
      for (const it of tc.items) {
        if (!it.str || !it.str.trim()) continue;
        const pt = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
        const h = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10;
        items.push({ x: Math.min(pt[0], pt[0] + (it.width || 0)), w: Math.abs(it.width || 0), cy: (pt[1] - h * 0.35) / vp.height, h: h / vp.height, s: it.str, rtl: it.dir === 'rtl' || /[\u0590-\u08ff]/.test(it.str) });
      }
      page.cleanup();
      let best = null;
      for (const it of items) {
        const dd = Math.abs(it.cy - y);
        if (dd < 0.03 && (!best || dd < best.d)) best = { d: dd, cy: it.cy, h: it.h };
      }
      if (!best) return null;
      const ln = items.filter((it) => Math.abs(it.cy - best.cy) < Math.max(0.006, best.h * 0.5));
      const rtl = ln.filter((it) => it.rtl).length >= ln.length / 2;
      ln.sort((a, b) => (rtl ? b.x - a.x : a.x - b.x));
      let t = '';
      for (let i = 0; i < ln.length; i++) {
        if (i) {
          const a = ln[i - 1], b = ln[i];
          const gap = rtl ? a.x - (b.x + b.w) : b.x - (a.x + a.w);
          if (gap > a.h * vp.height * 0.18 && !/\s$/.test(t) && !/^\s/.test(b.s)) t += ' ';
        }
        t += ln[i].s;
      }
      t = t.replace(/\s+/g, ' ').trim();
      return t ? { t: t.slice(0, (A.Hd && A.Hd.MAX) || 140), y: r4(U.clamp(best.cy, 0, 1)), h: best.h } : null;
    } catch (e) {
      return null;
    }
  };
  /* After a tap opens the note sheet, the browser still sends a click to the same spot: drop that one click. */
  /* Long-press a pin, then drag it. My note moves for everyone; someone else's moves only on my screen
     (saved in my private document), so nobody can move or change another person's note for others. */
  function bindMove() {
    let mv = null;
    const hint = (t) => {
      const h = st.root.querySelector('#rd-hint');
      h.hidden = !t;
      h.innerHTML = t ? `${U.icon('pin')}<span class="h-l">${t}</span><span class="h-s">${L('اسحبها لمكانها', 'Drag it there', 'اسحبها إلى مكانها')}</span>` : '';
    };
    const cancel = () => {
      if (!mv) return;
      clearTimeout(mv.t);
      if (mv.on) {
        mv.pin.classList.remove('moving');
        hint('');
        redrawOverlays();
      }
      mv = null;
    };
    st.pagesEl.addEventListener('contextmenu', (e) => e.target.closest('.pinb') && e.preventDefault());
    st.pagesEl.addEventListener('pointerdown', (e) => {
      if (st.mode !== 'none' || !D.canWrite()) return;
      const pin = e.target.closest('.pinb');
      if (!pin) return;
      mv = { pin, ov: pin.closest('.pg-ov'), id: e.pointerId, x0: e.clientX, y0: e.clientY, on: false };
      mv.t = setTimeout(() => {
        if (!mv) return;
        const nid = mv.pin.dataset.nid;
        const priv = !!mv.pin.dataset.priv;
        mv.n =
          mv.pin.dataset.priv === 'my'
            ? S.myNotes.get(nid) && Object.assign({ by: S.me }, S.myNotes.get(nid), { priv: true, my: true })
            : priv ? Object.assign({ id: nid, by: S.me, priv: true }, (S.priv && S.priv.notes && S.priv.notes[nid]) || {}) : S.notes.get(nid);
        if (!mv.n) return cancel();
        mv.mine = mv.n.by === S.me;
        mv.on = true;
        try {
          mv.pin.setPointerCapture(mv.id);
        } catch (er) {}
        mv.pin.classList.add('moving');
        U.buzz(12);
        hint(mv.mine ? L('اسحبها — هتتحرك عند الكل', 'Drag it — it moves for everyone', 'اسحبها — ستتحرك عند الجميع') : L('اسحبها — هتتحرك عندك بس', 'Drag it — it moves on your screen only', 'اسحبها — ستتحرك على شاشتك فقط'));
      }, 420);
    });
    st.pagesEl.addEventListener('pointermove', (e) => {
      if (!mv || e.pointerId !== mv.id) return;
      if (!mv.on) {
        if (Math.hypot(e.clientX - mv.x0, e.clientY - mv.y0) > 8) cancel();
        return;
      }
      e.preventDefault();
      const r = mv.ov.getBoundingClientRect();
      mv.x = U.clamp((e.clientX - r.left) / r.width, 0.03, 0.97);
      mv.y = U.clamp((e.clientY - r.top) / r.height, 0.04, 0.99);
      mv.pin.style.left = mv.x * 100 + '%';
      mv.pin.style.top = mv.y * 100 + '%';
    });
    const end = async (e) => {
      if (!mv || e.pointerId !== mv.id) return;
      const m = mv;
      clearTimeout(m.t);
      mv = null;
      if (!m.on) return;
      st.movedAt = Date.now();
      m.pin.classList.remove('moving');
      hint('');
      if (m.x == null) return;
      // a note moved: the move tip is never needed on this phone (moveTip)
      U.store.set('rdMoveTip', true);
      st.mvDone = true;
      const x = r4(m.x), y = r4(m.y);
      try {
        if (!m.mine) {
          await D.privUpdate((cur) => Object.assign(cur, { moved: Object.assign({}, cur.moved, { [m.n.id]: { x, y } }) }));
          U.toast(L('اتحرّكت عندك بس', 'Moved on your screen only', 'تحرّكت على شاشتك فقط'));
        } else if (m.n.my) {
          await D.update(D.myNotePath(m.n.id), { rect: Object.assign({}, m.n.rect, { x, y }) });
        } else if (m.n.priv) {
          await D.privUpdate((cur) => {
            const notes = Object.assign({}, cur.notes);
            if (!notes[m.n.id]) return null;
            notes[m.n.id] = Object.assign({}, notes[m.n.id], { rect: Object.assign({}, notes[m.n.id].rect, { x, y }) });
            return Object.assign(cur, { notes });
          });
        } else await D.update(`notes/${m.n.id}`, { rect: { x, y } });
      } catch (er) {
        redrawOverlays();
      }
    };
    st.pagesEl.addEventListener('pointerup', end);
    st.pagesEl.addEventListener('pointercancel', cancel);
  }
  /* Long-press a line of the page: the emoji bar. Not on a note, a «وقفت هنا» dot or while drawing. */
  function bindReact() {
    let lp = null;
    const cancel = () => {
      if (lp) clearTimeout(lp.t);
      lp = null;
    };
    let right = 0; // a mouse's (or pen's) right button went down on the page: its menu is ours (ctxMenu)
    st.pagesEl.addEventListener('pointerdown', (e) => {
      right = e.button === 2 && e.pointerType !== 'touch' ? Date.now() : 0;
      if (st.mode !== 'none' || !D.canWrite() || st.priv || !e.isPrimary || (e.pointerType !== 'touch' && e.button !== 0)) return;
      if (e.target.closest('[data-nid], .pill-edge, .place-line, .rx-m, button')) return;
      const pg = e.target.closest('.pg');
      if (!pg) return;
      lp = { x0: e.clientX, y0: e.clientY, pg };
      lp.t = setTimeout(() => {
        if (!lp || !st) return;
        const box = lp.pg.getBoundingClientRect();
        const y = U.clamp((lp.y0 - box.top) / box.height, 0.01, 0.99);
        st.lpAt = Date.now();
        U.buzz(12);
        rxBar(+lp.pg.dataset.p, Math.round(y * RX_LINES), lp.x0, lp.y0, true);
        lp = null;
      }, 480);
    });
    st.pagesEl.addEventListener('pointermove', (e) => {
      // a mouse moving on is a highlight drag (bindDraw starts one at 8px), not a long-press
      if (lp && Math.hypot(e.clientX - lp.x0, e.clientY - lp.y0) > (e.pointerType === 'touch' ? 10 : 6)) cancel();
    });
    st.pagesEl.addEventListener('pointerup', cancel);
    st.pagesEl.addEventListener('pointercancel', cancel);
    st.sc.addEventListener('scroll', cancel, { passive: true });
    st.pagesEl.addEventListener('contextmenu', (e) => {
      if (Date.now() - (st.lpAt || 0) < 900) return e.preventDefault();
      const r = right;
      right = 0;
      if (!r || !fine() || st.mode !== 'none') return;
      if (e.target.closest('[data-nid], .pill-edge, .place-line, .rx-m, .hdm, .mg-grp, button, a')) return;
      const pg = e.target.closest('.pg');
      if (!pg || !pg.querySelector('canvas')) return;
      e.preventDefault();
      ctxMenu(pg, e.clientX, e.clientY);
    });
  }
  /* A right-click on a line of the page (mouse or pen): a small card at the pointer with what a long-press and the
     tools do there: the reactions row, «ظلّل السطر ده», «ملاحظة هنا», «وقفت هنا», «علّم الصفحة». It is the emoji
     bar with a menu under it, so it closes like the bar (Esc, a click elsewhere) and also on a scroll. */
  function ctxMenu(pg, cx, cy) {
    const p = +pg.dataset.p;
    const box = pg.getBoundingClientRect();
    const fx = r4(U.clamp((cx - box.left) / box.width, 0, 1));
    const fy = r4(U.clamp((cy - box.top) / box.height, 0.01, 0.99));
    rxBar(p, Math.round(fy * RX_LINES), cx, cy, false, true);
    const el = st.rx && st.rx.el;
    if (!el) return;
    el.classList.add('ctx');
    if (!D.canWrite() || st.priv) for (const x of el.querySelectorAll('.rx-pick, .rx-who')) x.remove(); // no reactions in a book of my own
    const pl = placeOf(st.bookId);
    const onPlace = pl && pl.manual && pl.p === p && Math.abs((pl.y || 0) - fy) < 0.03;
    const marked = !!((S.priv && S.priv.marks && S.priv.marks[st.bookId]) || {})[p];
    const it = (what, ic, t) => `<button class="mi" role="menuitem" data-act="ctx" data-do="${what}" data-p="${p}" data-x="${fx}" data-y="${fy}">${U.icon(ic)}<span>${t}</span></button>`;
    const menu = document.createElement('div');
    menu.className = 'ctx-menu';
    menu.setAttribute('role', 'menu');
    menu.innerHTML =
      it('hl', 'hl', L('ظلّل السطر ده', 'Highlight this line', 'ظلّل هذا السطر')) +
      it('note', 'pin', L('ملاحظة هنا', 'A note here', 'ملاحظة هنا')) +
      (A.Pics && A.Pics.canAdd(st.bookId) ? it('pic', 'camera', L('ضيف صورة هنا', 'A picture here', 'أضف صورة هنا')) : '') +
      it('place', 'flag', onPlace ? L('شيل «وقفت هنا»', 'Remove “Stopped here”', 'أزل «توقفت هنا»') : L('وقفت هنا', 'Stopped here', 'توقفت هنا')) +
      it('mark', 'bookmark', marked ? L('شيل علامة الصفحة', 'Remove the bookmark', 'أزل علامة الصفحة') : L('علّم الصفحة', 'Bookmark this page'));
    el.appendChild(menu);
    // at the pointer, opening towards the reading side (and the other way when there is no room), inside the screen
    const host = st.root.querySelector('.rd').getBoundingClientRect();
    const w = el.offsetWidth, h = el.offsetHeight;
    const rtl = getComputedStyle(el).direction === 'rtl';
    let x = (rtl ? cx - w : cx) - host.left;
    if (x < 8 || x + w > host.width - 8) x = (rtl ? cx : cx - w) - host.left;
    let y = cy - host.top + 6;
    const up = y + h > host.height - 8;
    if (up) y = cy - host.top - h - 6;
    el.style.left = U.clamp(x, 8, Math.max(8, host.width - w - 8)) + 'px';
    el.style.top = U.clamp(y, 8, Math.max(8, host.height - h - 8)) + 'px';
    el.classList.toggle('cap-dn', host.top + parseFloat(el.style.top) < 40); // the label pill under the card when it is flush with the top
    el.style.transformOrigin = `${U.clamp(cx - host.left - parseFloat(el.style.left), 0, w)}px ${up ? '100%' : '0'}`;
    const gone = () => st && st.rx && st.rx.el === el && rxClose();
    st.sc.addEventListener('scroll', gone, { once: true, passive: true });
  }
  function ctxDo(t) {
    const p = +t.dataset.p, x = +t.dataset.x, y = +t.dataset.y;
    rxClose();
    if (A.Use && (t.dataset.do === 'hl' || t.dataset.do === 'note')) A.Use.hit(t.dataset.do === 'hl' ? 'rd.hl' : 'rd.note'); // the right-click menu's
    if (t.dataset.do === 'hl' || t.dataset.do === 'note') focusOn(p);
    if (t.dataset.do === 'hl') hlLine(p, y);
    else if (t.dataset.do === 'note') A.V.composeNote({ bookId: st.bookId, page: p, rect: { x, y, w: 0, h: 0 }, crop: null, onlyMe: st.priv }, () => {});
    else if (t.dataset.do === 'place') setPlace(p, y);
    else if (t.dataset.do === 'mark') toggleBookmark(p);
    else if (t.dataset.do === 'pic') picHere(p, y);
  }
  /* «ضيف صورة هنا» (pic-line): «ضيف صورة» with its place at this line of the page (the nearest line of words, as
     «وقفت هنا»: the 📷 sits by it on every phone, read or not) */
  async function picHere(p, y) {
    const s0 = st;
    await pageLines(p);
    if (st !== s0 || !A.Pics) return;
    A.Pics.addSheet(st.bookId, { k: 'p', from: p, to: p, y: r4(U.clamp(lineAt(p, y), 0, 1)) });
  }
  /* «ظلّل السطر ده»: the line nearest y on page p, snapped to its words like a drag with «ظلّل» (a page with no
     words: a band across the text), then the usual compose sheet. */
  async function hlLine(p, y) {
    const s0 = st;
    const lines = await pageLines(p);
    if (st !== s0) return;
    let best = null;
    for (const l of lines) {
      const d = y < l.t ? l.t - y : y > l.b ? y - l.b : 0;
      if (!best || d < best.d) best = { l, d };
    }
    let r = best && best.d < 0.03 ? snapRect(p, { x: 0, y: best.l.t, w: 1, h: best.l.b - best.l.t }) : null;
    if (!r || !r.snap) {
      const tb = st.tb || [0.08, 0.92];
      r = { x: tb[0], y: Math.max(0, y - 0.013), w: tb[1] - tb[0], h: 0.026 };
    }
    const rect = { x: r4(r.x), y: r4(r.y), w: r4(r.w), h: r4(r.h) };
    const ov = st.root.querySelector(`.pg[data-p="${p}"] .pg-ov`);
    const el = ov && document.createElement('div');
    if (el) {
      el.className = 'hl-draft snap';
      Object.assign(el.style, { left: rect.x * 100 + '%', top: rect.y * 100 + '%', width: rect.w * 100 + '%', height: rect.h * 100 + '%' });
      ov.appendChild(el);
    }
    A.V.composeNote({ bookId: st.bookId, page: p, rect, crop: cropOf(p, rect), onlyMe: st.priv }, () => el && el.remove());
  }
  const rxId = (p, k) => `${U.hash(st.bookId + '|' + S.me).toString(36)}-${p}-${k}`;
  /* The emoji bar at the finger, like Facebook's: the emoji pop in one after the other and move; sliding the
     finger over them (without lifting it) lifts the one under it with its name, letting go picks it; a tap works
     too. The pick flies to its line, bursts, and the line's bubble pops. */
  function rxBar(p, k, x, y, dragging, ctx) {
    rxClose();
    if (A.Use) A.Use.hit('rd.rxbar'); // usage.js: the bar opened on a line (a pick is rx.line)
    const mine = S.reacts.get(rxId(p, k));
    const rs = [...S.reacts.values()].filter((r) => r.b === st.bookId && r.page === p && Math.round((r.y || 0) * RX_LINES) === k && r.e && R.showsReact(r));
    const el = document.createElement('div');
    el.className = 'rx-bar';
    el.id = 'rx-bar';
    // the 5×2 grid of rx.js; «شيل تفاعلي» sits at the end of the who-reacted row, and a tap on my lit one takes it back
    const at = `data-act="rx-set" data-p="${p}" data-k="${k}"`;
    /* «ضيف صورة هنا» on a phone (owner's pick «أ», 2026-12-10): a row of its own under the emoji, inside the card,
       never over them; the right-click card has it in its menu instead */
    const pic = !ctx && A.Pics && A.Pics.canAdd(st.bookId)
      ? `<button type="button" class="rx-pic" data-act="ctx" data-do="pic" data-p="${p}" data-x="0.5" data-y="${r4(k / RX_LINES)}">${U.icon('camera')}<span>${L('ضيف صورة هنا', 'A picture here', 'أضف صورة هنا')}</span></button>`
      : '';
    el.innerHTML = `${rs.length || mine ? `<div class="rx-who">${rs.map((r) => `<span>${D.avatar(r.by, 'xs')}<b>${U.esc(r.e)}</b></span>`).join('')}${mine ? A.V.rxOff(at) : ''}</div>` : ''}
      ${A.V.rxGrid(mine && mine.e, () => at)}${pic}`;
    st.root.querySelector('.rd').appendChild(el);
    if (A.Lot) A.Lot.mount(el);
    else el.querySelectorAll('.lot').forEach((i) => (i.textContent = i.dataset.fb));
    // its size as laid out: it pops in from small, so the box on screen is scaled down at first
    const r = { width: el.offsetWidth, height: el.offsetHeight };
    const host = st.root.querySelector('.rd').getBoundingClientRect();
    el.style.left = U.clamp(x - host.left - r.width / 2, 16, Math.max(16, host.width - r.width - 16)) + 'px';
    // well above the finger, so it doesn't hide the line and the finger has to move up to pick; with no room for
    // it and its label pill above, below the finger
    let top = y - host.top - r.height - 58;
    if (host.top + top < 42 && y - host.top + 44 + r.height <= host.height - 8) top = y - host.top + 44;
    top = U.clamp(top, 8, Math.max(8, host.height - r.height - 8));
    el.style.top = top + 'px';
    A.V.rxBarReady(el, host.top + top);
    st.rx = { p, k, el };
    // the line being reacted to glows
    const pg = st.root.querySelector(`.pg[data-p="${p}"] .pg-ov`);
    if (pg) {
      const band = document.createElement('i');
      band.className = 'rx-band';
      band.style.top = (k / RX_LINES) * 100 + '%';
      pg.appendChild(band);
      st.rx.band = band;
    }
    if (dragging) {
      /* Slide-to-pick while the finger is still down, like Facebook: the bar sits well above the finger, so the
         finger has to travel up to it; across the row the emoji under the finger (or the nearest one) lifts with
         its name; letting go on one picks it; letting go anywhere else leaves the bar open for a tap. On a phone
         the page must not scroll meanwhile, so touch moves are held (pointer events would be cancelled by the
         scroll). */
      let cur = null;
      let moved = false; // a finger lifted where it went down never picks (the bar may sit on it near the top)
      const hover = (cx, cy) => {
        if (!moved && Math.hypot(cx - x, cy - y) < 14) return null;
        moved = true;
        // the finger on «ضيف صورة هنا» lights it (letting go there opens it), never an emoji above it
        const pb = el.querySelector('.rx-pic');
        const pr = pb && pb.getBoundingClientRect();
        const onPic = !!pr && cy >= pr.top && cy <= pr.bottom + 16 && cx >= pr.left - 12 && cx <= pr.right + 12;
        if (pb) pb.classList.toggle('hov', onPic);
        const on = onPic ? null : A.V.rxNear(el, cx, cy); // the nearest cell across and down the two rows
        for (const b of el.querySelectorAll('.rx-i')) b.classList.toggle('hov', b === on);
        el.classList.toggle('hovering', !!on);
        A.V.rxCap(el, on);
        if (onPic) {
          if (cur !== pb) U.buzz(8);
          cur = pb;
          return pb;
        }
        if (on && on !== cur) U.buzz(8);
        cur = on;
        return on;
      };
      st.rxDrag = true;
      const done = () => {
        document.removeEventListener('touchmove', tmv, { passive: false });
        document.removeEventListener('touchend', tend);
        document.removeEventListener('touchcancel', tend);
        document.removeEventListener('pointermove', pmv);
        document.removeEventListener('pointerup', pup);
        if (st) (st.rxDrag = false), (st.lpAt = Date.now()); // the click that follows the lift is not a tap on the page
      };
      const lift = (cx, cy) => {
        done();
        if (!st || !st.rx || st.rx.el !== el) return;
        const on = cx == null ? null : hover(cx, cy);
        el.classList.remove('hovering');
        A.V.rxCap(el, null);
        for (const b of el.querySelectorAll('.rx-i.hov, .rx-pic.hov')) b.classList.remove('hov');
        if (on && on.classList.contains('rx-pic')) ctxDo(on);
        else if (on) rxSet(p, k, on.dataset.e, on);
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
      st.rx.stop = done;
    }
  }
  function rxClose() {
    if (!st || !st.rx) return;
    const { el, band, stop } = st.rx;
    st.rx = null;
    if (stop) stop();
    if (band) band.remove();
    if (!el) return;
    el.classList.add('out');
    setTimeout(() => el.remove(), 180);
  }
  async function rxSet(p, k, e, btn) {
    const from = btn ? btn.getBoundingClientRect() : null;
    rxClose();
    const id = rxId(p, k);
    if (e && (S.reacts.get(id) || {}).e === e) e = ''; // my lit one again: take it back
    if (!e) return D.del(`reacts/${id}`).catch(() => {});
    if (A.V.rxRemember) A.V.rxRemember(e); // the drawer's emoji in «مؤخرًا» (rx.js leaves a line's pick to here)
    focusOn(p);
    U.buzz(20);
    const pg = st.root.querySelector(`.pg[data-p="${p}"]`);
    if (from && pg && A.Lot) {
      // the emoji flies to its line, then a little burst
      // to the end margin, where the line ends (the bubble lands there)
      const pr = pg.getBoundingClientRect();
      const tb = st.tb || [0.07, 0.93];
      const to = { x: bookRTL() ? Math.max(pr.left + tb[0] * pr.width - 12, 16) : Math.min(pr.left + tb[1] * pr.width + 12, window.innerWidth - 16), y: pr.top + (k / RX_LINES) * pr.height };
      const a = { x: from.left + from.width / 2, y: from.top + from.height / 2 };
      const f = document.createElement('div');
      f.className = 'rx-fly';
      f.style.left = a.x + 'px';
      f.style.top = a.y + 'px';
      document.body.appendChild(f);
      A.Lot.play(f, A.Lot.code(e), { fallback: e });
      const mid = { x: (a.x + to.x) / 2, y: Math.min(a.y, to.y) - 60 };
      const kf = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10, u = 1 - t;
        kf.push({ left: u * u * a.x + 2 * u * t * mid.x + t * t * to.x + 'px', top: u * u * a.y + 2 * u * t * mid.y + t * t * to.y + 'px', transform: `scale(${1.5 - t * 0.9})` });
      }
      f.animate(kf, { duration: 480, easing: 'cubic-bezier(.4,.1,.6,1)', fill: 'forwards' }).finished.then(() => {
        f.remove();
        for (let i = 0; i < 9; i++) {
          const d = document.createElement('i');
          d.className = 'rx-dot';
          d.style.background = RX_COL[e] || '#ffcc3d';
          d.style.left = to.x + 'px';
          d.style.top = to.y + 'px';
          document.body.appendChild(d);
          const ang = (i / 9) * Math.PI * 2, dist = 22 + Math.random() * 16;
          d.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(ang) * dist}px, ${Math.sin(ang) * dist}px) scale(.2)`, opacity: 0 }], { duration: 480, easing: 'cubic-bezier(.2,.8,.3,1)' }).finished.then(() => d.remove());
        }
      });
    }
    st.rxPop = p + ':' + k;
    if (A.Use) A.Use.hit('rx.line');
    await D.set(`reacts/${id}`, { b: st.bookId, page: p, y: r4(k / RX_LINES), e, by: S.me, at: U.nowIso() }).catch(() => U.toast(L('ماتحفظش، جرّب تاني', "Didn't save — try again", 'لم يُحفظ، حاول مجددًا'), 'warn'));
  }

  R.hiddenHere = () => {
    const h = (S.priv && S.priv.hidden) || {};
    return Object.keys(h).filter((id) => h[id] && S.notes.has(id) && S.notes.get(id).b === (st && st.bookId));
  };

  function swallowGhostClick(x, y) {
    const f = (ev) => {
      if (Math.hypot(ev.clientX - x, ev.clientY - y) > 30) return;
      ev.stopPropagation();
      ev.preventDefault();
      document.removeEventListener('click', f, true);
    };
    document.addEventListener('click', f, true);
    setTimeout(() => document.removeEventListener('click', f, true), 450);
  }

  function cropOf(p, r) {
    const el = st.els.get(p);
    const c = el && el.querySelector('canvas');
    if (!c || !c.width) return null;
    const sx = r.x * c.width, sy = r.y * c.height, sw = r.w * c.width, sh = r.h * c.height;
    if (sw < 6 || sh < 6) return null;
    const k = Math.min(1, 560 / sw, 700 / sh);
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(sw * k));
    out.height = Math.max(1, Math.round(sh * k));
    const ctx = out.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(c, sx, sy, sw, sh, 0, 0, out.width, out.height);
    let q = 0.68;
    let url = out.toDataURL('image/jpeg', q);
    while (url.length > 60000 && q > 0.3) {
      q -= 0.12;
      url = out.toDataURL('image/jpeg', q);
    }
    return url.length > 80000 ? null : url;
  }

  /* A JPEG of the current page, for asking Claude about it. */
  R.pageImage = async () => {
    if (!st) return null;
    const el = st.els.get(st.cur);
    const c = el && el.querySelector('canvas');
    if (!c || !c.width) return null;
    const k = Math.min(1, 1500 / Math.max(c.width, c.height));
    const out = document.createElement('canvas');
    out.width = Math.round(c.width * k);
    out.height = Math.round(c.height * k);
    out.getContext('2d').drawImage(c, 0, 0, out.width, out.height);
    return new Promise((res) => out.toBlob((b) => res(b), 'image/jpeg', 0.82));
  };
  R.renderSelectionPage = async (page, canvas) => {
    const v = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(1280 / v.width, 2000 / v.height) });
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
  };

  R.selectText = async (note) => {
    if (note && (!st || st.bookId !== note.b)) await R.open(note.b, { page: A.Selection.first(note), flash: note.id });
    if (!st || (note && st.bookId !== note.b) || A.Selection.active()) return;
    const owner = st;
    const p = note ? A.Selection.first(note) : st.cur;
    if (st.mode !== 'hl') setMode('hl');
    // Keep the book's own pages, theme, scale and position. While a draft is
    // open, scrolling to its second page must not advance reading or spoilers.
    const sc = st.sc, rd = st.root.querySelector('.rd');
    const anchor = anchorAt(sc.clientWidth/2,sc.clientHeight/3);
    const origin = {top:sc.scrollTop,left:sc.scrollLeft,width:sc.clientWidth,height:sc.clientHeight,
      pageTop:st.tops[anchor.p],pageHeight:st.hs[anchor.p]};
    st.selecting = true;
    st.glide = null;
    clearTimeout(st.tapT);
    clearTimeout(st.settleT);
    rd.classList.add('selecting');
    rd.classList.remove('ui-off');
    st.uiHidden = false;
    if (!note) dockOpen(true);
    rd.querySelector('.rd-acts').inert = !!note;
    rd.querySelector('.rd-pg').inert = true;
    for (let i=p; i<=Math.min(st.N,p+1); i++) {
      if (!st.els.has(i)) st.els.set(i,makeEl(i));
      if (!st.want.includes(i)) st.want.unshift(i);
    }
    pump();
    A.Selection.open({
      p, last: st.N, book: st.bookId, note, rtl: bookRTL(), onlyMe: st.priv,
      reader:rd, view:sc, deck:st.pagesEl, pageEl:i=>owner.els.get(i), snapRect,
      async render(p, canvas) {
        const part = partOf(p);
        const pdf = await loadPart(part);
        const page = await pdf.getPage(p - part.from + 1);
        if (st !== owner) throw Error('closed');
        await R.renderSelectionPage(page, canvas);
        return st === owner ? pageLines(p) : [];
      },
      done(keepTools) {
        if (owner !== st) return;
        // A resize can refit the pages even if the viewport returns to its original size.
        if (origin.width===sc.clientWidth && origin.height===sc.clientHeight &&
            origin.pageTop===st.tops[anchor.p] && origin.pageHeight===st.hs[anchor.p]) sc.scrollTo(origin.left,origin.top);
        else if (st.paged) sc.scrollTop=slotY(st.cur);
        else restoreAnchor({...anchor,ax:sc.clientWidth/2,ay:sc.clientHeight/3});
        rd.classList.remove('selecting');
        rd.querySelector('.rd-acts').inert = false;
        rd.querySelector('.rd-pg').inert = false;
        st.selecting = false;
        dockOpen(keepTools);
        if (st.mode === 'hl') setMode('hl');
        update();
        redrawOverlays();
      }
    });
  };
  R.current = () => (st ? { bookId: st.bookId, page: st.cur } : null);
  /* What the pen (ink.js) gets from the reader: the elements, the page's size and picture, its lines, and the moves. */
  function inkCtx() {
    const s0 = st;
    const live = () => st === s0;
    return {
      root: st.root.querySelector('.rd'), sc: st.sc, pagesEl: st.pagesEl, bookId: st.bookId,
      // The edit row can wrap after a copy, a stylus contact or a rotation.
      reserve: (height) => {
        if (!live() || (st.inkRoom || 0) === height) return;
        st.inkRoom = height;
        if (st.tops) relayout();
      },
      theme: () => (live() ? st.theme : 'day'), cur: () => (live() ? st.cur : 1), land: () => live() && !!st.land, paged: () => live() && !!st.paged,
      size: (p) => size(p),
      canvas: (p) => (live() && st.els.get(p) && st.els.get(p).querySelector('canvas')) || null,
      lines: (p) => (live() ? pageLines(p) : Promise.resolve([])),
      linesNow: (p) => live() ? highlightLines(p) : null,
      goTo: (p) => live() && goTo(p, true), turn: (d) => live() && turn(d, true), retrim: () => live() && retrimSoon(),
      sign: (p) => live() && focusOn(p), // a stroke made on page p («صفحتين»: that page is the one being read)
      // «صفحتين»: the pages on screen (both of the spread while both are in view), the open book on, zoomed in (rows)
      pages: () => (live() ? onScreen() : []), spread: () => live() && !!st.spread, rows: () => live() && rows(),
      exit: () => live() && st.mode === 'ink' && setMode('ink'),
      enter: () => live() && st.mode !== 'ink' && setMode('ink'), // a quick pen in the top bar (wide screens)
      compose: (p, rect, done) => live() && A.V.composeNote({ bookId: st.bookId, page: p, rect, crop: cropOf(p, rect), onlyMe: st.priv }, done),
    };
  }

  /* ---------- chrome (bars, prompts) ---------- */
  // back is a shafted arrow (reader-r4-8): beside the page's round chevrons a bare chevron read as «next page»
  function shell() {
    const b = st.book;
    return `<div class="rd" data-theme="${st.theme}" data-mode="none">
      <header class="rd-top">
        <button class="ib" data-act="close" aria-label="${L('رجوع', 'Back')}"><svg class="ic flip" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 12h-15"/><path d="m10.5 5.5-6.5 6.5 6.5 6.5"/></svg></button>
        <div class="rd-title"><button class="rd-hstrip" id="rd-hstrip" data-act="hd-toc" hidden></button><b class="rd-bt" dir="auto">${st.priv ? `<span class="rd-lock" title="${L('كتاب ليك لوحدك', 'A book only you can see', 'كتاب لك وحدك')}">${U.icon('lock')}</span>` : ''}${U.esc(b.title)}</b><small class="rd-sub"><span class="rd-bt2" dir="auto">${U.esc(b.title)}</span><span id="rd-wird"></span></small></div>
        <span class="rd-today" id="rd-today" hidden title="${L('صفحات قريتها في الجلسة دي', 'Pages read this session', 'صفحات قرأتها في هذه الجلسة')}">${U.icon('scroll')}<b>+${L.num(0)}</b></span>
        <div class="rd-qt" id="rd-qt" hidden></div>
        <div class="rd-acts">
          <button class="ib hide-sm zl" data-act="zoom" id="rd-zoom" aria-haspopup="true" aria-expanded="false" aria-controls="rd-zm" aria-label="${L('الحجم', 'Zoom', 'الحجم')}" title="${L('الحجم', 'Zoom', 'الحجم')}">${zoomText()}</button>
          <button class="ib rd-lookt" data-act="look" aria-label="${L('حجم الكلام وشكل الصفحة', 'Text size and page look', 'حجم النص وشكل الصفحة')}" title="${L('حجم الكلام وشكل الصفحة', 'Text size and page look', 'حجم النص وشكل الصفحة')}"><i class="lk-g" aria-hidden="true"><b class="s">${L('أ', 'A', 'أ')}</b><b>${L('أ', 'A', 'أ')}</b></i></button>
          <button class="ib rd-bm" data-act="bmark" id="rd-bm" aria-label="${L('علّم الصفحة', 'Bookmark this page')}" title="${L('علّم الصفحة', 'Bookmark this page')} (B)">${U.icon('bookmark')}</button>
          <button class="ib rd-picsb" data-act="pics-panel" id="rd-picsb" hidden aria-label="${L('صور الكتاب', "The book's pictures", 'صور الكتاب')}" title="${L('صور الكتاب', "The book's pictures", 'صور الكتاب')}">${U.icon('images')}</button>
          <button class="ib" data-act="panel" aria-label="${L('الفهرس والملاحظات', 'Contents and notes', 'الفهرس والملاحظات')}" title="${L('الفهرس والملاحظات', 'Contents and notes', 'الفهرس والملاحظات')} (M)">${U.icon('panel', 'flip')}<i class="dot" id="rd-ncount" hidden></i></button>
          <button class="ib" data-act="more" aria-label="${L('الشكل والاختيارات', 'Look and options', 'الشكل والخيارات')}" title="${L('الشكل والاختيارات', 'Look and options', 'الشكل والخيارات')}">${U.icon('more')}</button>
        </div>
        <span class="rd-wprog" id="rd-wprog" hidden></span>
      </header>
      <div class="rd-scroll" id="rd-scroll" tabindex="-1"><div class="rd-pages" id="rd-pages"></div></div>
      <button class="rd-turn tl" data-act="turn" hidden>${U.icon('back')}</button><button class="rd-turn tr" data-act="turn" hidden>${U.icon('fwd')}</button>
      <div class="rd-wline" id="rd-wline" hidden aria-hidden="true"><span class="wl-segs"></span><b class="wl-t"></b></div>
      <div class="rd-cheer" id="rd-cheer" role="status" aria-live="polite" hidden></div>
      <div class="rd-browse" id="rd-browse" role="status" hidden></div>
      <div class="rd-orient" id="rd-orient" hidden></div>
      <div class="rd-foffer" id="rd-foffer" role="status" hidden></div>
      <div class="rd-szhint" id="rd-szhint" role="status" hidden></div>
      <div class="rd-focus" id="rd-focus" hidden></div>
      <div class="rd-load" id="rd-load" hidden><div class="rd-load-card"><div class="spin8"></div><b id="rd-load-t">${L('بنجهّز الكتاب…', 'Preparing the book…', 'يجري تجهيز الكتاب…')}</b><div class="bar"><i id="rd-load-bar"></i></div><small id="rd-load-s"></small></div></div>
      <footer class="rd-bot">
        <div class="rd-prompt" id="rd-prompt" hidden></div>
        <div class="rd-botrow">
          <button class="tool rd-dockb" data-act="dock" aria-expanded="false" aria-label="${L('أدوات: ظلّل، ملاحظة', 'Tools: highlight, note', 'أدوات: ظلّل، ملاحظة')}" title="${L('أدوات', 'Tools', 'أدوات')}">${U.icon('edit')}</button>
          <span class="tool-eye-w"><button class="tool tool-eye" data-act="marks" id="rd-eye"></button><span class="rd-ahead" id="rd-ahead" hidden></span></span>
          <div class="rd-tools">
            <button class="tool" data-tool="hl" data-act="tool" title="${L('ظلّل', 'Highlight')} (H)">${U.icon('hl')}<span>${L('ظلّل', 'Highlight')}</span></button>
            <button class="tool" data-tool="pin" data-act="tool" title="${L('ملاحظة', 'Note')} (N)">${U.icon('pin')}<span>${L('ملاحظة', 'Note')}</span></button>
            ${A.Hd && A.Hd.canAdd(st.bookId) ? `<button class="tool tool-hd" data-tool="head" data-act="tool" aria-label="${L('عنوان للفهرس', 'A heading for the contents', 'عنوان للفهرس')}">${A.Hd.icon(1)}<span>${L('عنوان', 'Heading', 'عنوان')}</span></button>` : ''}
            ${D.canWrite() && A.InkUI && A.InkUI.tile ? A.InkUI.tile() : ''}
          </div>
          <div class="rd-hint" id="rd-hint" role="status" hidden></div>
          <div class="rd-ink" id="rd-ink" hidden></div>
          <span class="rd-wtag" id="rd-wtag" hidden></span>
          <label class="rd-pg" title="${L('روح لصفحة', 'Go to a page', 'انتقل إلى صفحة')}"><input id="rd-pgin" inputmode="numeric" aria-label="${L('رقم الصفحة', 'Page number')}" value="${L.num(st.cur, { useGrouping: false })}"><span>${L('من', 'of', 'من')} ${L.num(st.N, { useGrouping: false })}</span></label>
          <button class="tool rd-lookb" data-act="look" aria-label="${L('حجم الكلام وشكل الصفحة', 'Text size and page look', 'حجم النص وشكل الصفحة')}" title="${L('حجم الكلام وشكل الصفحة', 'Text size and page look', 'حجم النص وشكل الصفحة')}"><i class="lk-g" aria-hidden="true"><b class="s">${L('أ', 'A', 'أ')}</b><b>${L('أ', 'A', 'أ')}</b></i><small class="lk-t">${L('حجم الكلام', 'Text size', 'حجم النص')}</small></button>
        </div>
      </footer>
      <aside class="rd-panel" id="rd-panel" hidden></aside>
      <div class="rd-mk" id="rd-mk" role="dialog" aria-label="${L('اللي يظهر على الصفحات', 'What shows on the pages', 'ما يظهر على الصفحات')}" hidden></div>
      <div class="rd-zm" id="rd-zm" role="group" aria-label="${L('الحجم', 'Zoom', 'الحجم')}" hidden>
        <div class="rd-zm-r"><button type="button" class="rd-zm-b" data-act="zout" aria-label="${L('تصغير', 'Zoom out')}" title="${L('تصغير', 'Zoom out')} (−)">${U.icon('zout')}</button><b class="rd-zm-v" id="rd-zm-v">${zoomText()}</b><button type="button" class="rd-zm-b" data-act="zin" aria-label="${L('تكبير', 'Zoom in')}" title="${L('تكبير', 'Zoom in')} (+)">${U.icon('zin')}</button></div>
        <div class="seg rd-wfit" id="rd-wfit" role="radiogroup" aria-label="${L('حجم الكلام', 'Text size', 'حجم النص')}" hidden><button type="button" role="radio" data-act="wfit" data-v="page">${L('الصفحة كلها', 'Whole page', 'الصفحة كاملة')}</button><button type="button" role="radio" data-act="wfit" data-v="text">${L('كبّر الكلام', 'Larger text', 'كبّر الكلام')}</button></div>
        <button type="button" class="rd-zm-fit" data-act="fit" id="rd-zfit">${L('ملء العرض', 'Fit width')}</button>
      </div>
    </div>`;
  }

  /* The eye («what shows on the pages») sits in the dock upright; sideways it goes up the other rail beside «أأ»
     (both are about how the page looks), so the tools rail keeps its room. */
  function placeEye() {
    placePics();
    const w = st && st.root && st.root.querySelector('.tool-eye-w');
    if (!w) return;
    if (st.land) {
      const acts = st.root.querySelector('.rd-top .rd-acts');
      if (w.parentNode !== acts) acts.insertBefore(w, acts.querySelector('.rd-bm'));
    } else {
      const row = st.root.querySelector('.rd-botrow');
      if (w.parentNode !== row) row.insertBefore(w, row.querySelector('.rd-tools'));
    }
  }

  /* «صور الكتاب» (🖼): held sideways it sits under the tools in their rail (more room there, owner 2026-12-05), a tile
     like them; upright in the top bar beside ☰ */
  function placePics() {
    const b = st && st.root && st.root.querySelector('#rd-picsb');
    if (!b) return;
    if (st.land) {
      const tools = st.root.querySelector('.rd-tools');
      if (tools && b.parentNode !== tools) tools.appendChild(b);
      b.className = 'tool rd-picsb';
    } else {
      const acts = st.root.querySelector('.rd-top .rd-acts');
      if (acts && b.parentNode !== acts) acts.insertBefore(b, acts.querySelector('[data-act="panel"]'));
      b.className = 'ib rd-picsb';
    }
  }

  /* Progress through the portion you are on: a bar under the title, a thin line along the top edge while the
     bars are hidden, and a few words of encouragement at the start, half-way and the last pages. */
  /* «من غير حرق»: how many notes from the circle wait in the pages ahead (this portion and the next). */
  function aheadUi(curW) {
    const el = st.root.querySelector('#rd-ahead');
    if (!el) return;
    const reach = D.reach(st.bookId);
    const ws = G.wirds(st.book);
    const i = curW ? ws.indexOf(curW) : -1;
    const to = i >= 0 ? (ws[i + 1] || curW).to : reach + 30;
    const nn = st.priv || !A.V.noSpoil || !A.V.noSpoil() ? 0 : [...S.notes.values()].filter((x) => x.b === st.bookId && x.by !== S.me && x.kind !== 'take' && x.page > reach && x.page <= to).length;
    const ni = st.priv || !A.InkO ? 0 : A.InkO.ahead(st.bookId, reach, to); // pages of the circle's «خط إيدي»
    const n = nn + ni;
    el.hidden = !n;
    st.ahead = n; // also said in the eye's panel, by «من غير حرق»
    st.aheadT = n ? aheadText(nn, ni) : '';
    if (n && el.dataset.n !== nn + ':' + ni) {
      el.dataset.n = nn + ':' + ni;
      el.innerHTML = `<b>${L.num(n)}</b>`;
      const t = st.aheadT;
      el.title = t;
      el.setAttribute('aria-label', t);
    }
  }

  /* «من غير حرق» in one wording all over the reader (reader-r3-7: the eye's badge, the eye panel's row, the notes
     panel): what waits and until when — «ملاحظتين مستخبية لحد ما توصل صفحاتها», the circle's «خط إيدي» pages too. */
  function aheadText(n, k) {
    const one = n === 1;
    if (!k) return L(`${L.count(n, 'note')} مستخبية لحد ما توصل ${one ? 'صفحتها' : 'صفحاتها'}`, `${n} note${n > 1 ? 's' : ''} hidden until you reach ${one ? 'its page' : 'their pages'}`, `${L.count(n, 'note')} مخفية حتى تصل إلى ${one ? 'صفحتها' : 'صفحاتها'}`);
    const pg = L.count(k, 'page');
    if (!n) return L(`خط إيد في ${pg} مستخبي لحد ما توصل له`, `Handwriting on ${k} page${k > 1 ? 's' : ''} hidden until you get there`, `خط يد في ${pg} مخفي حتى تصل إليه`);
    return L(`${L.count(n, 'note')} وخط إيد في ${pg} مستخبيين لحد ما توصل لهم`, `${n} note${n > 1 ? 's' : ''} and handwriting on ${k} page${k > 1 ? 's' : ''} hidden until you get there`, `${L.count(n, 'note')} وخط يد في ${pg} مخفية حتى تصل إليها`);
  }
  /* Is page p drawn as read (the portion bar, its stars, «الورد ٣ ✓»)? Counted this session (waiting for the next
     save, or on its way), saved, or kept on this phone for a save later (offline, a failed save). Only for
     drawing: when a page counts is markSeen's job. */
  function readTest(prog, out) {
    const obx = D.outboxSeen ? D.outboxSeen(st.bookId) : null;
    // out: pages read outside the app (prog.outP, round 44) count as read too (the bar draws them quieter)
    return (p) => st.pending.has(p) || st.saving.has(p) || !!(obx && obx.has(p)) || !!(prog && U.rangesHas(prog.seen, p)) || !!(out && prog && U.rangesHas(prog.outP, p));
  }

  /* Stations: the portion in short stretches (2–3 pages, at most ~5 stretches), each a star when all its pages
     are read, so progress shows every few minutes and not only at the end. */
  function stations(w, prog) {
    const total = w.to - w.from + 1;
    const size = total <= 6 ? 2 : total <= 15 ? 3 : Math.ceil(total / 5);
    const n = Math.ceil(total / size);
    const has = readTest(prog, true);
    let done = 0, nextLeft = 0;
    for (let i = 0; i < n; i++) {
      let left = 0;
      for (let p = w.from + i * size; p <= Math.min(w.to, w.from + (i + 1) * size - 1); p++) if (!has(p)) left++;
      if (!left) done++;
      else if (!nextLeft) nextLeft = left;
    }
    return { size, n, done, nextLeft };
  }
  const portionTitle = (w, done) => L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`) + (done ? ' ✓' : '');
  function wirdProgress(w, prog, counted) {
    const bar = st.root.querySelector('#rd-wprog');
    const line = st.root.querySelector('#rd-wline');
    const tag = st.root.querySelector('#rd-wtag');
    // Both hosts already overlay the page. On rotation move to the other bar
    // without changing the header, the rails or the page fit.
    if (!counted) {
      const mode = w && A.ExpBoat?.mode(st.land);
      if (st.boat && st.boat.mode !== mode) {
        st.boat.close();
        st.boat = null;
        if (st.land && st.tops) setTimeout(() => st && relayout()); // «يفضل ظاهر» has its own room
      }
      if (mode && !st.boat) st.boat = A.ExpBoat.mount(st.root.querySelector('.rd'), mode, sceneClear);
    }
    if (!w) {
      bar.hidden = line.hidden = tag.hidden = true;
      return;
    }
    const total = w.to - w.from + 1;
    let read = 0;
    let segs = '';
    const sts = stations(w, prog);
    const has = readTest(prog);
    let mask = '';
    const scr = onScreen(); // the one on screen ringed (both pages of a spread)
    for (let p = w.from; p <= w.to; p++) {
      const r = has(p);
      const o = !r && !!(prog && U.rangesHas(prog.outP, p)); // read outside the app (round 44): counted, drawn quieter
      if (r || o) read++;
      mask += r ? '1' : o ? '2' : '0';
      const end = (p - w.from + 1) % sts.size === 0 && p !== w.to; // a station ends here: a small gap and a star
      segs += `<i class="${r ? 'r' : o ? 'o' : ''}${scr.includes(p) ? ' c' : ''}${end ? ' se' : ''}"></i>`;
    }
    const f = total ? read / total : 0;
    bar.hidden = line.hidden = tag.hidden = false;
    // a square per page (a plain bar for very long portions): read ones filled, the one on screen ringed
    const many = total > 60;
    const html = many ? `<i class="r" style="flex:0 0 ${Math.round(f * 100)}%"></i>` : segs;
    const prefix = w.id + '|' + st.cur + '|' + scr.join(',') + '|';
    const key = prefix + mask; // which pages are read, not only how many
    // Counting on the same page: keep the nodes under the moving boat in place.
    // Replacing them invalidates styles throughout the reader via :has().
    if (counted && !many && bar.dataset.k?.startsWith(prefix) && bar.children.length === total) {
      const old = bar.dataset.k.slice(prefix.length);
      const rails = line.querySelector('.wl-segs');
      for (let i = 0; i < total; i++) if (old[i] !== mask[i]) {
        for (const cell of [bar.children[i], rails.children[i]]) {
          cell.classList.toggle('r', mask[i] === '1');
          cell.classList.toggle('o', mask[i] === '2');
        }
      }
      bar.dataset.k = key;
    } else if (bar.dataset.k !== key) {
      bar.dataset.k = key;
      bar.innerHTML = html;
      line.querySelector('.wl-segs').innerHTML = html;
      line.querySelector('.wl-t').textContent = `${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`)} • ${L.num(Math.min(total, Math.max(1, st.cur - w.from + 1)))}/${L.num(total)}`;
      tag.title = L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`);
      tag.innerHTML = `<small>${L(`الورد ${L.num(w.n)}`, `Part ${w.n}`)}</small><b>${L.num(Math.min(total, Math.max(1, st.cur - w.from + 1)))}/${L.num(total)}</b>`;
    }
    bar.classList.toggle('many', many);
    line.classList.toggle('many', many);
    bar.classList.toggle('done', read >= total);
    line.classList.toggle('done', read >= total);
    // cheers: once per portion and moment, only for pages counted in this session
    st.cheered = st.cheered || {};
    const seenBefore = (st.cheerBase = st.cheerBase || {});
    if (seenBefore[w.id] === undefined) seenBefore[w.id] = read; // where this portion stood when we got here
    const c = (st.cheered[w.id] = st.cheered[w.id] || {});
    if (c.st === undefined) c.st = sts.done; // stations already reached before this session don't cheer again
    if (st.boat) {
      // The bar owns this feedback, including when leaving the last page counts it.
      const advanced = counted >= w.from && counted <= w.to && !R.isQuiet();
      if (advanced) boatPeek(); // first: it moves only where it is seen
      st.boat.paint({ id: w.id, read, total, html }, advanced && !c.done);
      if (read >= total) {
        if (counted && !c.done) {
          const title = st.root.querySelector('#rd-wird')?.firstChild;
          if (title?.nodeType === Node.TEXT_NODE) title.data = portionTitle(w, true);
        }
        c.done = true;
      }
      c.st = sts.done;
      return;
    }
    const wn = L.num(w.n);
    let msg = '';
    if (read >= total) {
      if (!c.done && seenBefore[w.id] < total) msg = c.done = L(`خلّصت صفحات الورد ${wn}! 🎉`, `You read every page of portion ${w.n}! 🎉`, `أنهيت صفحات الورد ${wn}! 🎉`);
    } else if (sts.done > c.st) {
      c.st = sts.done;
      msg = L(`⭐ محطة ${L.num(sts.done)} من ${L.num(sts.n)}! فاضل ${L.count(sts.nextLeft, 'page')} على اللي بعدها`, `⭐ Stop ${sts.done} of ${sts.n}! ${sts.nextLeft} page${sts.nextLeft > 1 ? 's' : ''} to the next`, `⭐ محطة ${L.num(sts.done)} من ${L.num(sts.n)}! بقيت ${L.count(sts.nextLeft, 'page', 'nom')} على التالية`);
      bar.classList.remove('pop');
      void bar.offsetWidth;
      bar.classList.add('pop');
      U.buzz && U.buzz('ok');
    } else if (read > 0 && seenBefore[w.id] === 0 && !c.start && read === 1 && total >= 4) {
      msg = c.start = L(`بدأت الورد ${wn} • ${L.count(total, 'page')}`, `Portion ${w.n} started • ${total} pages`);
    }
    if (msg) R.isQuiet() ? holdMsg(U.esc(msg)) : cheer(msg); // a focus session keeps it for afterwards
  }
  /* «الفهرس»: the last page of a chapter read, with all its pages: «خلّصت الفصل …» once (this phone). A chapter of
     one page counts too, and one that shares its start page with the next is that one page (never p. 67–66). */
  function chapterCheck(p) {
    if (!A.Hd) return;
    const chs = A.Hd.list(st.bookId).filter((h) => h.l === 1);
    const prog = D.prog(st.bookId);
    const has = (q) => st.pending.has(q) || D.outboxHas(st.bookId, q) || (prog && U.rangesHas(prog.seen, q));
    let c = null;
    chs.forEach((x, i) => {
      const end = Math.max(x.p, (chs[i + 1] ? chs[i + 1].p : st.N + 1) - 1);
      if (end !== p || x.p > p) return;
      const key = `chDone:${st.bookId}:${x.id}`;
      if (U.store.get(key, '')) return;
      for (let q = x.p; q <= end; q++) if (!has(q)) return;
      U.store.set(key, U.today());
      c = x; // two chapters done on one page: one cheer, the later one's name
    });
    if (!c) return;
    const name = A.Hd.short(A.Hd.title(c)) || A.Hd.name(1);
    const msg = L(`خلّصت «${name}» 🎉`, `You finished «${name}» 🎉`, `أنهيت «${name}» 🎉`);
    if (R.isQuiet()) return holdMsg(U.esc(msg));
    // after the portion's own cheer when the chapter ends with it (that one comes right after this page counts)
    const s0 = st;
    const show = () => {
      if (st !== s0) return;
      const ago = Date.now() - (st.cheerAt || 0);
      if (ago < 2600) return setTimeout(show, 3200 - ago);
      cheer(msg);
      U.confetti && U.confetti(0.6);
      U.chime && U.chime('ok');
    };
    setTimeout(show, 0);
  }
  /* A short screen (a phone sideways, 360–480px tall) has room for one message at a time: the focus offer, the
     place toast (cheer) and the end-of-portion banner take turns. */
  const shortScreen = () => window.innerHeight <= 480;
  function offerUp() {
    const el = st && st.root.querySelector('#rd-foffer');
    return shortScreen() && !!el && !el.hidden;
  }
  function cheer(msg) {
    const el = st.root.querySelector('#rd-cheer');
    if (!el) return;
    if (offerUp()) hideOffer(); // the reader is busy: the offer steps aside for what they just did
    el.textContent = msg;
    st.cheerAt = Date.now();
    el.hidden = false;
    el.classList.remove('in');
    void el.offsetWidth;
    el.classList.add('in');
    clearTimeout(st.cheerT);
    st.cheerT = setTimeout(() => {
      el.classList.remove('in');
      setTimeout(() => st && !el.classList.contains('in') && (el.hidden = true), 300); // unless a newer one is showing
    }, 2800);
  }
  R._wird = () => {
    const w = G.wirds(st.book).find((x) => st.cur >= x.from && st.cur <= x.to);
    const sq = [...st.root.querySelectorAll('#rd-wprog i')];
    const full = sq.length && (sq.length === 1 ? sq[0].style.flexBasis === '100%' : sq.every((i) => i.classList.contains('r')));
    const sts = w ? stations(w, D.prog(st.bookId)) : null;
    return { w: w && w.id, width: full ? '100%' : `${sq.filter((i) => i.classList.contains('r')).length}/${sq.length}`, squares: sq.length, label: st.root.querySelector('#rd-wird').textContent, stars: sts ? `${sts.done}/${sts.n}` : '', starsLit: st.root.querySelectorAll('#rd-wprog i.se.r').length, cheer: st.root.querySelector('#rd-cheer').textContent };
  };

  /* ---------- «وقفت هنا», reading vs looking around ---------- */
  function savePlaceDoc(v) {
    if (!D.canWrite()) return Promise.resolve();
    const id = st.bookId;
    return D.privUpdate((cur) => {
      const place = Object.assign({}, cur.place);
      if (v) place[id] = v;
      else delete place[id];
      return Object.assign(cur, { place });
    }).catch(() => {});
  }
  /* On leaving (close, app to the background): remember the line you were reading — unless you were only
     looking around, or you put the line yourself on this page. */
  const prog0 = (id) => (D.prog(id) || {}).last || 0;
  /* I read (a page counted, `st.readAt`) or moved my place by hand (`st.handAt`) this session — and, for `pl` a
     place put by hand (here or on another phone), after it was put (strictly: my own «وقفت هنا» has `handAt` = its
     `at`, so only a page counted after it acts; a peek or a skim right after it never replaces it). The one test
     that lets `last` (flush) and the place (savePlace) go on (round 59: a phone left open must not pull back over a
     newer place put by hand elsewhere unless it counted pages after it). */
  function acted(pl) {
    const t = st ? Math.max(st.readAt || 0, st.handAt || 0) : 0;
    if (!t) return false;
    return !(pl && (pl.manual || pl.hand)) || t > (Date.parse(pl.at || '') || 0);
  }
  /* `last` went back below what this session last knew, written after I last read or moved my place here: another
     device moved it back by hand («وقفت هنا» there). Its place lives in another doc and may reach this phone later
     than `last`; until I read on, neither `last` nor the place goes forward from here. */
  function backElsewhere() {
    const prog = st && D.prog(st.bookId);
    if (!prog || !((prog.last || 0) < (st.lastKnown || 0))) return false;
    return (Date.parse(prog.updatedAt || '') || 0) > Math.max(st.readAt || 0, st.handAt || 0);
  }
  // page `end` is the end of a portion I marked done (its pages as marked) and page p is inside that portion
  const markedEnd = (end, p) => {
    const pr = D.prog(st.bookId);
    const done = (pr && pr.done) || {};
    return G.wirds(st.book).some((w) => {
      if (!done[w.id]) return false;
      const r = (pr.doneR && pr.doneR[w.id]) || [w.from, w.to];
      return r[1] === end && p >= r[0];
    });
  };
  function savePlace() {
    if (!st || st.selecting || st.browsing || !D.canWrite()) return;
    if (st.noteVisit && st.front === st.front0) return; // only visited a note: «وقفت هنا» stays where it was
    const old = placeOf(st.bookId);
    let p = st.front, y = 0, x = null;
    if (st.spread && (st.paged || Math.abs(st.cur - st.front) > 1)) p = st.cur; // both pages whole: the page being read (reopening lands on its spread, on it)
    else if (!st.paged && Math.abs(st.cur - st.front) <= 1) {
      let a = anchorAt(st.sc.clientWidth / 2, st.sc.clientHeight * 0.3);
      // a spread zoomed in: the line under the eye-line on the page being read
      if (st.spread && a.p !== st.cur) a = { p: st.cur, fy: (st.sc.scrollTop + st.sc.clientHeight * 0.3 - st.tops[st.cur]) / st.hs[st.cur], fx: (st.sc.scrollLeft + roomX().cx - pageLeft(st.cur)) / st.ws[st.cur] };
      // the page being read starts between this line and the one that says which page that is (a third down,
      // update): the place is its start, not the foot of the page before (a page's blank top is cut off while
      // scrolling, and the turn buttons' room above the words moves where what shows of it starts)
      else if (!st.spread && a.p < st.cur && st.front >= st.cur) a = Object.assign({}, a, { p: st.cur, fy: Math.max(0, st.cy[st.cur * 2] || 0) });
      p = a.p;
      y = U.clamp(r4(a.fy), 0, 0.98);
      if (wideX()) x = U.clamp(r4(a.fx), 0, 1); // zoomed in: which part of the line, too
    }
    if (old && old.p === p && st.moved && st.moved.place) st.moved = Object.assign({}, st.moved, { place: false }); // already there
    if (old && old.manual && old.p === p) return;
    // a «وقفت هنا» put by hand further on (read elsewhere, or on another device) stays, unless I moved it myself here
    if (old && old.manual && old.p > p && !(st.moved && st.moved.place)) return;
    // Opening or skimming a page never moves my place; only reading or my own hand does (owner, 2026-12-10, round 59).
    // Within 2 pages of where I was it still follows the page (the line a third down, a page next to it)
    if (!(st.moved && st.moved.place)) {
      // `last` moved back on another device after I last read or moved here: its «وقفت هنا» may not be here yet
      if (backElsewhere()) return;
      // more than 2 pages past where I was (with a page counted or my place moved by hand this session: past the
      // furthest page that counted or my hand put it on, `reach`), a jump the book opened at, a look, pages skimmed
      // past (walks 60, C3)
      const was = Math.max(st.base || 0, (old && old.p) || 0);
      if (p > Math.max(was, acted() ? st.reach || 0 : 0) + 2) return;
      // and before where I was, with no page counted and no place moved by hand this session: a page opened from a
      // note, the notebook, the contents or a picture, a look back (walks 60, B1: «كمّل» went back from 5 to 3).
      // Not even a page: the line a third down on the page before mine is already put on mine above. Not after my
      // hand took my line away this session (`unplaced`): where I was is gone, the page being read is kept (a spread:
      // the line off p. 13, then p. 12 of the same spread read)
      if (!acted() && !st.unplaced && p < was) return;
      // a place put by hand (here or on another phone) stays unless I read or moved it myself here after it was put
      // (the same test as flush's)
      if (old && (old.manual || old.hand) && old.p !== p && !acted(old)) return;
    }
    // so does a place at the end of a portion I marked done when I'm still inside that portion: «خلّصته» from the
    // banner comes while the line a third down is on the page before, and a look back never moves my place; on that
    // very page too while it is the place the mark wrote (`mk`: taking the mark off puts the old place back)
    if (old && (old.p > p || (old.p === p && old.mk)) && !(st.moved && st.moved.place) && markedEnd(old.p, p)) return;
    if (old && old.p === p && Math.abs((old.y || 0) - y) < 0.01 && (x == null ? old.x == null : Math.abs((old.x || 0) - x) < 0.01)) return;
    if (st.moved) st.moved = Object.assign({}, st.moved, { place: false }); // used up
    // a place moved on purpose («كمّل من هنا») stays one while it stays on that page
    savePlaceDoc(Object.assign({ p, y, at: U.nowIso(), manual: false }, x == null ? {} : { x }, old && old.hand && old.p === p ? { hand: true, at: old.at } : {}));
  }
  function setPlace(p, y) {
    const n = (st.placeN = (st.placeN || 0) + 1); // this act (a question still waiting for an older one is dropped)
    const old = placeOf(st.bookId);
    if (old && old.manual && old.p === p && Math.abs(old.y - y) < 0.03) return clearPlace();
    if (A.Use) A.Use.hit('rd.here'); // usage.js: «وقفت هنا» put by hand
    // moved back from further on: ask about the pages between (askBack). «Further on» is the saved place or where
    // reading went on in this session (st.front), whichever is later: the saved place is only written on leaving.
    const was = Math.max((old && old.p) || 0, st.front || 0);
    const back = was > p + 1 ? was : 0;
    focusOn(p, true); // a spread: «I am here» (the one sign that may also move back)
    st.front = p;
    const at = U.nowIso();
    st.handAt = Date.parse(at); // my own hand, now: `last` and the place may follow (round 59)
    st.reach = p; // reading goes on from my hand's page (back too)
    st.moved = { last: true, place: false, p, at }; // the place is saved right here; `last` goes to p (flush)
    st.dragged = null; // my hand moved it: `last` follows it anyway
    U.store.set('last:' + st.bookId, p);
    if (st.browsing) {
      st.browsing = false;
      browseUi();
    }
    savePlaceDoc({ p, y, at, manual: true }).then(() => st && redrawOverlays());
    // the spots along the track show for a moment, to move the line a spot up or down
    const rd = st.root.querySelector('.rd');
    rd.classList.add('placing');
    clearTimeout(st.placingT);
    st.placingT = setTimeout(() => rd.classList.remove('placing'), 2600);
    U.buzz(10);
    cheer(L(`علّمت مكانك: ص ${L.num(p)}`, `Marked where you are: p. ${p}`));
    chrome();
    // one after the other: the pages before the line first (its celebration, if any), then the question about the
    // pages after it, so two sheets never open at once
    const up = readUpTo(p, at);
    const s0 = st;
    if (back) Promise.resolve(up).then(() => st === s0 && askBack(p, back, n));
  }
  /* «وقفت هنا» moved back by hand (owner, 2026-12-08): the pages after the line, up to where my place was, that count
     as read (2 or more) get a question, «قريتهم؟»: «أيوه» keeps them, «لأ، شيلهم» takes them off my progress (A.V.unreadAfter).
     Same gates as readUpTo (a book I read with the circle, a phone that has caught up). */
  function askBack(p, hi, n, waits = 0) {
    if (!st || st.priv || !D.canWrite() || !D.joined()) return;
    if (!D.settled()) return;
    const b = st.book;
    if (!b || !G.wirds(b).length || (G.reads && !G.reads(b))) return;
    const id = st.bookId;
    if (st.placeN !== n) return; // the line was moved or taken off since
    // another sheet is open (readUpTo's celebration): ask once it closes, if the book and the line are still there
    const s0 = st; // the same open book (a reopened one starts its count again)
    if (A.V.sheets.length) return waits < 1200 && setTimeout(() => st === s0 && askBack(p, hi, n, waits + 1), 500);
    Promise.resolve(flush())
      .catch(() => {})
      .then(() => {
        if (st !== s0 || st.bookId !== id || st.placeN !== n) return;
        if (A.V.sheets.length) return askBack(p, hi, n, waits + 1); // one opened meanwhile: wait for it too
        if (G.readIn(b, D.prog(id), p + 1, hi, 'all') < 2) return;
        A.V.unreadAsk(id, p, hi);
      });
  }
  /* «وقفت هنا» put by hand says I read up to that line (owner, 2026-12-08): the pages before its page, back to where
     my portions start (G.markFloor), that aren't read yet count as read outside the app and the portions they fill are
     done (V.markOutside, with «رجّعها» for a minute). Nothing after it. Never from a place saved by itself on leaving,
     a page flipped past or opened, or a book I don't read with the circle. The pages read just now go first, so a
     portion read here counts as read here. */
  function readUpTo(to, at) {
    if (!st || st.priv || !D.canWrite() || !D.joined()) return;
    // as «خلّصته»: only on a phone that has caught up (an older copy could rewrite marks made on another device)
    if (!D.settled()) return;
    const b = st.book;
    if (!b || !G.wirds(b).length || (G.reads && !G.reads(b))) return;
    const id = st.bookId;
    const un = A.V.outUndone && A.V.outUndone[id];
    if (un && un[to] > st.startedAt) return; // «رجّعها» on this page's line: moving it here doesn't mark again
    return Promise.resolve(flush())
      .catch(() => {})
      .then(() => {
        const plan = A.V.outsidePlan(b, 1, to - 1);
        if (!plan.whole.length && !plan.n) return;
        return A.V.markOutside(id, plan.x, plan.y, { undo: true, t: at, p: to });
      })
      .catch(() => D.notSaved())
      .then(() => st && chrome());
  }
  function clearPlace() {
    st.unplaced = true; // my hand took my line away: on leaving, a place before it may be kept (savePlace)
    savePlaceDoc(null).then(() => st && redrawOverlays());
  }
  function backToPlace() {
    const pl = placeOf(st.bookId);
    const p = st.front;
    if (pl && pl.p === p && !st.paged && pl.y > 0.02) {
      st.sc.scrollTo({ top: Math.max(0, st.tops[p] + pl.y * st.hs[p] - st.sc.clientHeight * 0.3), behavior: reduced() ? 'auto' : 'smooth' });
    } else goTo(p, !st.paged);
  }
  /* «وقفت هنا» / «كمّل من هنا» moved my place forward more than ~2 pages, past pages that aren't read here, read
     outside or in a portion marked done (round 44): ask once «قريت من ص X لـ ص Y برّه التطبيق؟» — a sheet on a
     phone, a small card in the banner's place on a wide screen. Only in a book with portions (never a private book
     without a plan), never twice for the same pages (`outAsk:<book>` on this phone), never while just looking. */
  function askOutside(from, to) {
    if (!st || st.priv || !D.canWrite() || !D.joined() || !(to - from > 2)) return;
    const b = st.book;
    if (!b || !G.wirds(b).length || (G.reads && !G.reads(b))) return;
    const prog = D.prog(st.bookId);
    const has = readTest(prog, true);
    let X = 0, Y = 0;
    for (let q = Math.max(1, from); q < to; q++) {
      if (has(q) || (prog && U.rangesHas(prog.doneP, q))) continue;
      if (!X) X = q;
      Y = q;
    }
    if (!X) return;
    const plan = A.V.outsidePlan(b, X, Y, prog);
    if (!plan.whole.length && !plan.n) return;
    X = plan.x;
    Y = plan.y;
    const key = 'outAsk:' + st.bookId;
    const asked = U.store.get(key, []) || [];
    if (asked.includes(X + '-' + Y)) return;
    if (wideRead()) {
      st.outQ = { X, Y };
      chrome();
    } else A.V.outsideAsk(st.bookId, X, Y, (yes, ok) => (outAsked(st && st.bookId, X, Y, ok !== false), st && chrome()));
  }
  // answered: not asked again for these pages (a «أيوه» that couldn't be saved is asked again)
  function outAsked(bookId, X, Y, ok) {
    if (!bookId || !ok) return;
    const key = 'outAsk:' + bookId;
    U.store.set(key, (U.store.get(key, []) || []).concat(X + '-' + Y).slice(-20));
  }
  function readFromHere() {
    const from0 = st.front; // round 44: the pages jumped over (askOutside)
    st.front = st.cur;
    const at = U.nowIso();
    st.handAt = Date.parse(at); // my own hand, now: `last` and the place may follow (round 59)
    st.reach = st.cur; // reading goes on from my hand's page (back too)
    st.moved = { last: true, place: false, p: st.cur, at }; // the place is saved right here; `last` goes to it (flush)
    st.dragged = null;
    U.store.set('last:' + st.bookId, st.cur);
    st.browsing = false;
    st.dwell.delete(st.cur);
    browseUi();
    savePlaceDoc({ p: st.cur, y: 0, at, manual: false, hand: true }); // moved on purpose (Today goes on from it)
    chrome();
    askOutside(from0, st.front);
  }
  function browseUi() {
    const el = st && st.root.querySelector('#rd-browse');
    if (!el) return;
    el.hidden = !st.browsing;
    if (!st.browsing && st.szWait) sizeHint(); // the size hint waited for the bar to go
    st.root.querySelector('.rd').classList.toggle('browsing', st.browsing);
    if (st.browsing)
      // notes73: the words in two parts, so a narrow bar drops the second whole («— مش بتتحسب»), never cuts a word
      el.innerHTML = `<span class="rb-t" title="${L('بتتصفّح — مش بتتحسب', 'Looking around — not counted', 'تتصفح — لا تُحتسب')}">${U.icon('eye')}<span>${L('بتتصفّح', 'Looking around', 'تتصفح')}<span class="rb-x"> — ${L('مش بتتحسب', 'not counted', 'لا تُحتسب')}</span></span></span>
        <span class="rb-acts"><button class="btn sm ghost" data-act="browse-back">${U.icon('back', 'flip')}${L(`ارجع لمكانك (ص ${L.num(st.front)})`, `Back to p. ${st.front}`, `عُد إلى مكانك (ص ${L.num(st.front)})`)}</button>
        <button class="btn sm" data-act="browse-here">${U.icon('play', 'flip-rtl')}${L('كمّل من هنا', 'Read from here', 'تابِع من هنا')}</button></span>`;
    browseFit();
    if (st.browsing) setTimeout(() => st && browseFit(), 350); // again once its slide-in has ended
  }
  /* The «بتتصفّح» bar never covers a page's turn button or its 44px touch area (sideways «صفحتين»: «الجاية» sits at the
     later page's outer foot, under the bar): it gets narrower, still centred, leaving 8px clear; where that would leave
     it under 300px it goes up above the button instead. Only inline sizes; reader.css keeps its look.
     Only in «صفحتين»: one page under another (a phone upright) the buttons scroll past under the bar, and a bar
     jumping up over them sat on the words, so a finger drag starting there didn't scroll. */
  /* notes73 (owner, sideways «صفحتين» on a private book: the words cut «بتتص…», then the bar floating over the page's
     words): the bar keeps to the foot. Its words shorten whole (rbWords). When a turn button is under it, it moves
     sideways along the foot into the widest stretch between the rails that is clear of the button (narrower if it
     must, its words shortened); only when no stretch holds even the short bar does it go up, just above the button. */
  function rbWords(el) {
    const t = el.querySelector('.rb-t > span');
    el.classList.remove('rb-short', 'rb-icon');
    if (!t || !st.land) return; // upright the words wrap under each other
    if (t.scrollWidth > t.clientWidth + 1) el.classList.add('rb-short');
    if (t.scrollWidth > t.clientWidth + 1) el.classList.add('rb-icon');
  }
  function browseFit() {
    const el = st && st.root.querySelector('#rd-browse');
    if (!el || st.turning) return; // a page mid-turn: once it lies still (motionCtx)
    for (const k of ['width', 'bottom', 'left']) el.style.removeProperty(k);
    if (el.hidden) return;
    rbWords(el);
    if (!st.spread) return;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    const hit = [...st.root.querySelectorAll('.pg-turn')]
      .filter((b) => b.offsetParent && getComputedStyle(b).display !== 'none')
      .map((b) => {
        const q = b.getBoundingClientRect(), m = Math.max(0, (TB_TOUCH - q.width) / 2);
        return { l: q.left - m, r: q.right + m, t: q.top - m, b: q.bottom + m };
      })
      .filter((q) => q.r > q.l && q.r > r.left && q.l < r.right && q.b > r.top && q.t < r.bottom);
    if (!hit.length) return;
    // the room along the foot: between the rails sideways, the screen's 12px gutters upright; less each button
    const rd = st.root.querySelector('.rd').getBoundingClientRect();
    const sb = spreadBox(), scx = st.sc.getBoundingClientRect().left;
    let segs = [st.land ? [scx + sb.x0 + 6, scx + sb.x1 - 6] : [rd.left + 12, rd.right - 12]];
    for (const q of hit) segs = segs.flatMap(([a, b]) => [[a, Math.min(b, q.l - 8)], [Math.max(a, q.r + 8), b]]).filter(([a, b]) => b - a > 0);
    // the narrowest the bar can be: its buttons and the eye (the words go first)
    el.classList.add('rb-icon');
    el.style.width = 'max-content';
    const least = el.getBoundingClientRect().width;
    el.style.removeProperty('width');
    el.classList.remove('rb-icon');
    const best = segs.sort((u, v) => v[1] - v[0] - (u[1] - u[0]))[0];
    if (best && best[1] - best[0] >= least) {
      const w = Math.min(r.width, best[1] - best[0]);
      // as near the middle as it can be inside that stretch
      const c = U.clamp((rd.left + rd.right) / 2, best[0] + w / 2, best[1] - w / 2);
      el.style.width = Math.floor(w) + 'px';
      el.style.left = Math.round(c - rd.left) + 'px';
      rbWords(el);
    } else el.style.bottom = Math.ceil(innerHeight - Math.min(...hit.map((q) => q.t)) + 8) + 'px';
  }
  R._browseBar = () => {
    // for tests: the «بتتصفّح» bar's box, its words cut or not, the short forms on
    const el = st && st.root.querySelector('#rd-browse');
    if (!el || el.hidden) return null;
    const b = el.getBoundingClientRect(), t = el.querySelector('.rb-t > span');
    const cut = (e) => e.scrollWidth > e.clientWidth + 1;
    return { l: b.left, t: b.top, r: b.right, b: b.bottom, short: el.classList.contains('rb-short'), icon: el.classList.contains('rb-icon'), cut: (t && getComputedStyle(t).display !== 'none' && cut(t)) || [...el.querySelectorAll('.btn')].some(cut), words: t ? t.innerText : '' };
  };
  R._state = () => st && { front: st.front, reach: st.reach, browsing: st.browsing, readAt: st.readAt, handAt: st.handAt, lastKnown: st.lastKnown, back: backElsewhere(), cur: st.cur, place: placeOf(st.bookId), pending: st.pending, dwell: Object.fromEntries(st.dwell), spread: { pages: onScreen(), both: !!st.spread && !!st.both, rows: rows(), slot: st.spread ? slotOf(st.cur) : null, way: st.way } };

  /* ---------- bookmarks ---------- */
  function toggleBookmark(p = st.cur) {
    const marks = (S.priv && S.priv.marks && S.priv.marks[st.bookId]) || {};
    const had = !!marks[p];
    if (A.Use) A.Use.hit('rd.bm');
    A.V.toggleMark(st.bookId, p, true).then(() => {
      if (!st) return;
      chrome();
      redrawOverlays();
      renderPanel();
    });
    cheer(had ? L('شلت العلامة', 'Bookmark removed', 'أزلت العلامة') : L(`علّمت ص ${L.num(p)}`, `Bookmarked p. ${p}`, `علّمت ص ${L.num(p)}`));
  }
  function nameBookmark(p) {
    const m = ((S.priv && S.priv.marks && S.priv.marks[st.bookId]) || {})[p];
    A.V.editText({
      title: L(`اسم علامة ص ${L.num(p)}`, `Name for the bookmark on p. ${p}`),
      value: (m && m.t) || '',
      max: 80,
      rows: 2,
      onSave: (t) =>
        D.privUpdate((cur) => {
          const marks = Object.assign({}, cur.marks);
          const bm = Object.assign({}, marks[st.bookId]);
          bm[p] = { at: (bm[p] && bm[p].at) || (typeof bm[p] === 'string' ? bm[p] : U.nowIso()), t };
          marks[st.bookId] = bm;
          return Object.assign(cur, { marks });
        }).then(() => st && renderPanel()),
    });
  }

  /* ---------- reading sideways ---------- */
  function askLandscape() {
    if (!R.orientAsk() || isLand() || window.innerWidth >= window.innerHeight) return;
    if (!(A.Sys && A.Sys.canOrient()) && !(screen.orientation && screen.orientation.lock)) return;
    if (U.store.get('rdOrientAsked', '') === U.today()) return; // once a day at most
    st.orientWait = true; // the size hint waits for it (it comes and goes first)
    st.orientT = setTimeout(() => {
      if (!st) return;
      if (st.panel || isLand() || st.mode !== 'none' || Date.now() - (st.userAt || 0) < 1400) return orientDone(); // busy: not now
      U.store.set('rdOrientAsked', U.today());
      const el = st.root.querySelector('#rd-orient');
      el.innerHTML = `<span class="ro-t">${U.icon('swap')}<span>${L('القراية بالعرض أريح للعين', 'Reading sideways is easier on the eyes', 'القراءة بالعرض أريح للعين')}</span></span>
        <button class="btn sm" data-act="orient" data-v="landscape">${L('اقلب بالعرض', 'Turn sideways')}</button>
        <button class="ib sm" data-act="orient-x" aria-label="${L('مش دلوقتي', 'Not now', 'ليس الآن')}">${U.icon('close')}</button>
        <button class="lnk ro-never" data-act="orient-never">${L('ماتسألنيش تاني', "Don't ask again", 'لا تسألني مجددًا')}</button>`;
      el.hidden = false;
      requestAnimationFrame(() => el.classList.add('in'));
      st.orientT = setTimeout(hideOrient, 9000);
    }, 1500);
  }
  function hideOrient() {
    const el = st && st.root.querySelector('#rd-orient');
    if (!el || el.hidden) return;
    clearTimeout(st.orientT);
    el.classList.remove('in');
    setTimeout(() => st && (el.hidden = true), 250);
    orientDone();
  }
  // the sideways offer went (or never came): the size hint that waited for it may come now
  function orientDone() {
    if (!st || !st.orientWait) return;
    st.orientWait = false;
    if (st.szWait) sizeHint();
  }
  async function orientTo(mode) {
    hideOrient();
    if (A.Sys && A.Sys.orient(mode)) {
      st.oriented = mode !== 'auto';
      return;
    }
    try {
      if (mode === 'auto') return screen.orientation.unlock();
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      await screen.orientation.lock(mode);
      st.oriented = true;
    } catch (e) {
      U.toast(L('لف الموبايل بالعرض', 'Turn your phone sideways', 'أدر الهاتف بالعرض'));
    }
  }

  /* ---------- pages counted by mistake ---------- */
  function uncountSheet() {
    const counted = [...st.counted].sort((a, b) => a - b);
    const from = counted.length ? counted[0] : st.cur;
    const to = counted.length ? counted[counted.length - 1] : st.cur;
    A.V.sheet({
      title: L('شيل من المقروء', 'Remove from pages read', 'أزل من المقروء'),
      html: `<form class="form" id="uc-form">
        <div class="grid2"><div><label for="uc-from">${L('من صفحة', 'From page')}</label><input id="uc-from" type="number" min="1" max="${st.N}" value="${from}"></div>
        <div><label for="uc-to">${L('لحد صفحة', 'To page', 'إلى صفحة')}</label><input id="uc-to" type="number" min="1" max="${st.N}" value="${to}"></div></div>
        <div class="row-btns end"><button class="btn">${U.icon('check')}${L('شيلها', 'Remove', 'أزلها')}</button></div></form>`,
      onMount: (body, api) =>
        body.querySelector('#uc-form').addEventListener('submit', async (e) => {
          e.preventDefault();
          const a = U.clamp(+body.querySelector('#uc-from').value || 1, 1, st.N);
          const b = U.clamp(+body.querySelector('#uc-to').value || a, a, st.N);
          // this book's session, taken before the wait: the reader may be closed or on another book by the time the
          // flush is done (notes67 bug climb r3)
          const s0 = st, bookId = st.bookId, bk = st.book;
          api.close();
          await flush();
          const day0 = U.today();
          const sk = 'seen@' + day0;
          let today = 0;
          // counted today in this session: off today's count, and off today's `seen@<day>` too (notes67). A page this
          // session counted before midnight keeps that day's credit, as pages of an earlier day always do (notes67 bug
          // climb r3: it came off today's count)
          // the pages stay counted until the progress write landed: a failed removal tried again still takes them off
          // today's count; and the count comes off the day they were counted on, even past midnight meanwhile
          // (notes67 bug climb r4)
          // the deduction goes through the reading outbox (its entry id is the batch id: tried again after a lost answer,
          // the server takes it once; it waits there when the book is closed or the app goes). Once the progress write
          // landed the pages leave this session at once: one read again counts as new (notes67 bug climb r6)
          const gone = [];
          const took = [];
          for (let p = a; p <= b; p++) {
            s0.pending.delete(p);
            if (!s0.counted.has(p)) continue;
            took.push(p);
            const d = s0.cDay.get(p) || day0;
            if (d >= day0) today++, gone.push(p);
          }
          try {
            // outside pages too (round 44); a mark written by itself goes with them; the front is moved below, not `last`
            await D.saveProg(bookId, (c) => {
              const o = A.V.takeOff ? A.V.takeOff(bk, c, a, b) : { seen: U.rangesRemove(c.seen, a, b) };
              if (o && gone.length && Array.isArray(c[sk])) o[sk] = gone.reduce((r, p) => U.rangesRemove(r, p, p), c[sk]);
              return o;
            });
          } catch (err) {
            return; // the write said why (a toast)
          }
          for (const p of took) {
            s0.counted.delete(p);
            s0.cDay.delete(p);
          }
          s0.sessionPages = Math.max(0, s0.sessionPages - today);
          if (today) {
            D.outboxAdd({ b: bookId, n: -today, day: day0 });
            D.flushOutbox();
          }
          if (s0.front > b || s0.front < a) {
            /* the place still stands */
          } else {
            s0.front = Math.max(1, a - 1);
            if (s0.reach) s0.reach = Math.min(s0.reach, s0.front);
            s0.moved = { last: true, place: true };
          }
          U.toast(L(`اتشالت ص ${L.num(a)}–${L.num(b)} من المقروء`, `Pages ${a}–${b} are no longer counted`, `لم تعد ص ${L.num(a)}–${L.num(b)} من المقروء`));
          if (st === s0) chrome();
        }),
    });
  }

  /* The eye button: shows whether other people's marks are on the pages. */
  function marksUi() {
    const b = st && st.root.querySelector('#rd-eye');
    if (!b) return;
    const v = R.marksPref();
    b.classList.toggle('on', v !== 'all');
    b.setAttribute('aria-pressed', String(v !== 'all'));
    const t = L('اختار الإضافات اللي تظهر', 'Choose which marks show', 'اختر الإضافات التي تظهر');
    b.setAttribute('aria-label', t);
    b.title = t;
    // While some marks are hidden, show how many are on this page so nothing is missed.
    const hidden = v === 'all' ? 0 : notesOn(st.cur).filter((n) => !R.showsNote(n)).length;
    if (b.dataset.v !== v || b.dataset.h !== String(hidden)) {
      b.dataset.v = v;
      b.dataset.h = String(hidden);
      b.innerHTML = U.icon(v === 'all' ? 'eye' : 'eyeoff') + (hidden ? `<i class="eye-n">${L.num(hidden)}</i>` : '');
    }
  }
  function chrome() {
    if (!st) return;
    if (st.hold && st.cur !== st.hold.p) return asHeld(chrome);
    marksUi();
    hdStrip();
    const bm = st.root.querySelector('#rd-bm');
    const pb = st.root.querySelector('#rd-picsb');
    if (pb) pb.hidden = !picsOn();
    pgBox();
    if (bm) {
      // a spread: lit when either page on screen is marked (a tap marks the page being read)
      const bms = (S.priv && S.priv.marks && S.priv.marks[st.bookId]) || {};
      const on = onScreen().some((q) => !!bms[q]);
      bm.classList.toggle('on', on);
      bm.setAttribute('aria-pressed', String(on));
    }
    const b = st.book;
    const w = G.myCurrent(b);
    const wEl = st.root.querySelector('#rd-wird');
    const curW = G.wirds(b).find((x) => st.cur >= x.from && st.cur <= x.to);
    const prog = D.prog(st.bookId);
    if (wEl) {
      // which portion this page is in, which of its pages it is, and how far I am in it (or when I finished it)
      let read = 0;
      const has = readTest(prog, true);
      if (curW) for (let p = curW.from; p <= curW.to; p++) if (has(p)) read++;
      const total = curW ? curW.to - curW.from + 1 : 0;
      const doneAt = curW && prog && prog.done && prog.done[curW.id];
      // one short line beside the squares: the portion and the page in it, then a ✓ (the stations are the stars
      // between the squares; the page in the book is in the dock)
      // a spread: both of its pages in the portion («ص ٣–٤ من ١٠»)
      const inW = curW ? onScreen().filter((q) => q >= curW.from && q <= curW.to).map((q) => q - curW.from + 1) : [];
      const at = inW.length > 1 ? `${L.num(inW[0])}–${L.num(inW[1])}` : '';
      const where = !curW ? '' : inW.length > 1 ? L(`ص ${at} من ${L.num(total)}`, `p. ${at} of ${total}`) : L(`ص ${L.num(st.cur - curW.from + 1)} من ${L.num(total)}`, `p. ${st.cur - curW.from + 1} of ${total}`);
      // a page before or after the book's own pages («صفحات الكتاب», round 37: the cover, the indexes): said quietly
      const sp = G.span(b);
      const outside = !curW && sp.set && !st.priv && G.wirds(b).length && (st.cur < sp.from || st.cur > sp.to);
      wEl.innerHTML = outside ? `<span class="rd-out">${L('خارج الأوراد', 'Outside the portions', 'خارج الأوراد')}</span>` : !curW ? '' : `${portionTitle(curW, doneAt || read >= total)}<span class="wp-of"> · ${where}</span>`;
      wEl.title = doneAt ? L(`خلّصته ${L.day(U.isoKey(doneAt))}`, `Done ${L.day(U.isoKey(doneAt))}`, `أنهيته ${L.day(U.isoKey(doneAt))}`) : '';
      barsClass('has-wird', !!curW);
      fitSub(); // the room beside «الورد ٥ · ص ٣ من ٨» changed
    }
    wirdProgress(curW, prog);
    aheadUi(curW);
    spreadUi(); // the little map
    // finish prompt
    const pr = st.root.querySelector('#rd-prompt');
    let html = '';
    // round 44: «قريت من ص … برّه التطبيق؟» on a wide screen, in the banner's place (a sheet on a phone)
    if (st.outQ && D.canWrite()) {
      html = `<span class="star8 sm gold"></span><span class="rd-out-qt">${A.V.outsideQ(st.outQ.X, st.outQ.Y)}</span><button class="btn jade sm" data-act="out-yes">${U.icon('check')}${A.V.outsideYes()}</button><button class="btn ghost sm" data-act="out-no">${A.V.outsideNo()}</button>`;
    } else if (D.canWrite() && D.joined() && !st.browsing) {
      const far = Math.max(...onScreen()); // a spread: when it holds that page
      // round 44: the page on screen is past several portions not marked done (read elsewhere): one «علّم الأوراد
      // ٣–٥ خلصوا» instead of a celebration per portion
      const ws = G.wirds(b);
      const wi = w ? ws.indexOf(w) : -1;
      const past = wi < 0 ? [] : ws.slice(wi).filter((x) => x.to <= far && !(prog && prog.done && prog.done[x.id]));
      // a portion before the one I'm on (or any, once mine are all done), read here to its end: a page only opened or
      // turned back to never offers it
      const ci = curW ? ws.indexOf(curW) : -1;
      const early = ci >= 0 && ci < (wi < 0 ? ws.length : wi) && !(prog && prog.done && prog.done[curW.id]) && G.readHere(prog, curW) ? curW : null;
      if (!st.priv && past.length > 1 && st.dismissed !== w.id) {
        html = `<span class="star8 sm gold"></span><span>${L(`وصلت لآخر الورد ${L.num(past[past.length - 1].n)}!`, `You reached the end of portion ${past[past.length - 1].n}!`, `وصلت إلى آخر الورد ${L.num(past[past.length - 1].n)}!`)}</span><button class="btn jade sm" data-act="out-mark" data-x="${past[0].from}" data-y="${past[past.length - 1].to}">${U.icon('check')}${A.V.markWordsLbl(past)}</button><button class="ib sm" data-act="dismiss" aria-label="${L('إخفاء', 'Hide')}">${U.icon('close')}</button>`;
      } else if (early && far >= early.to && st.dismissed !== early.id) {
        // owner, 2026-12-08: a portion before the one I'm on (before my start with the circle, say) read to its end:
        // «خلّصته» there marks it and the ones before it (G.marksBefore)
        html = `<span class="star8 sm gold"></span><span>${L(`وصلت لآخر الورد ${L.num(early.n)}!`, `You reached the end of portion ${early.n}!`, `وصلت إلى آخر الورد ${L.num(early.n)}!`)}</span><button class="btn jade sm" data-act="wird-done" data-wid="${U.esc(early.id)}">${U.icon('check')}${L('خلّصته', 'Mark done', 'أنهيته')}</button><button class="ib sm" data-act="dismiss" data-what="${U.esc(early.id)}" aria-label="${L('إخفاء', 'Hide')}">${U.icon('close')}</button>`;
      } else if (w && far >= w.to && st.dismissed !== w.id) {
        html = `<span class="star8 sm gold"></span><span>${L(`وصلت لآخر الورد ${L.num(w.n)}!`, `You reached the end of portion ${w.n}!`, `وصلت إلى آخر الورد ${L.num(w.n)}!`)}</span><button class="btn jade sm" data-act="wird-done" data-wid="${U.esc(w.id)}">${U.icon('check')}${L('خلّصته', 'Mark done', 'أنهيته')}</button><button class="ib sm" data-act="dismiss" aria-label="${L('إخفاء', 'Hide')}">${U.icon('close')}</button>`;
      } else if (!w && far >= Math.min(st.N, G.span(b).to) && !(prog && prog.finished) && st.dismissed !== 'book') {
        html = `<span class="star8 sm gold"></span><span>${L('آخر صفحة! خلّصت الكتاب؟', 'Last page! Finished the book?', 'آخر صفحة! هل أنهيت الكتاب؟')}</span><button class="btn jade sm" data-act="book-done">${U.icon('trophy')}${L('خلّصت الكتاب', 'I finished it', 'أنهيت الكتاب')}</button><button class="ib sm" data-act="dismiss" data-what="book" aria-label="${L('إخفاء', 'Hide')}">${U.icon('close')}</button>`;
      }
    }
    pr.hidden = !html || offerUp(); // a short screen: the end-of-portion banner waits for the focus offer to go
    if (pr.dataset.h !== html) {
      pr.innerHTML = html;
      pr.dataset.h = html;
    }
    const cnt = [...S.notes.values()].some((n) => n.b === st.bookId && n.kind !== 'take') || A.V.privateNotesOf(st.bookId).length;
    const nc = st.root.querySelector('#rd-ncount');
    if (nc) nc.hidden = !cnt;
  }

  function showLoading(on, f = 0, part) {
    if (!st) return;
    const el = st.root.querySelector('#rd-load');
    if (!el) return;
    if (st.parts.some((x) => x.failed)) return;
    el.hidden = !on;
    if (!on) return;
    const bar = el.querySelector('#rd-load-bar');
    if (!bar) return;
    bar.style.width = Math.round(f * 100) + '%';
    const s = el.querySelector('#rd-load-s');
    const multi = st.parts.length > 1 && part && part.id !== 'local';
    s.textContent = multi
      ? L(`الجزء ص ${L.num(part.from)}–${L.num(part.to)} • ${L.num(Math.round(f * 100))}٪`, `Part p. ${part.from}–${part.to} • ${Math.round(f * 100)}%`)
      : f
        ? `${L.num(Math.round(f * 100))}٪`
        : '';
  }

  function showError(e) {
    if (!st) return;
    const el = st.root.querySelector('#rd-load');
    el.hidden = false;
    const status = e && e.status;
    const msg =
      e && e.code === 'noparts' && st.priv
        ? L('الملف على جهاز تاني. اختار نفس الملف من الموبايل ده.', 'The file is on another device. Pick the same file on this phone.', 'الملف على جهاز آخر. اختر الملف نفسه على هذا الهاتف.')
        : e && e.code === 'noparts'
        ? L('الكتاب ده مالوش ملف مرفوع', 'This book has no uploaded file', 'لا يوجد ملف مرفوع لهذا الكتاب')
        : status === 403 || status === 404 || status === 401
          ? L('مش قادر أجيب ملف الكتاب. يمكن اتمسح.', "Couldn't fetch the book file. It may have been removed.", 'تعذّر جلب ملف الكتاب. ربما حُذف.')
          : L('مش قادر أفتح الكتاب. اتأكد من النت.', "Couldn't open the book. Check your connection.", 'تعذّر فتح الكتاب. تأكد من اتصالك بالإنترنت.');
    el.innerHTML = `<div class="rd-load-card err"><span class="star8 rubric"></span><b>${msg}</b>
      <div class="row-btns"><button class="btn" data-act="retry">${L('جرّب تاني', 'Try again', 'حاول مجددًا')}</button>
      <label class="btn ghost">${U.icon('upload')}${st.priv ? L('اختار الملف تاني', 'Pick the file again', 'اختر الملف مرة أخرى') : L('افتح نسخة من جهازي', 'Open my copy')}<input type="file" id="rd-localfile" accept="application/pdf,.pdf" hidden></label>
      <button class="btn ghost" data-act="close">${L('رجوع', 'Back')}</button></div>
      <small>${L('نسختك لازم تكون نفس الطبعة، بنفس عدد الصفحات.', 'Your copy must be the same edition, with the same page count.', 'يجب أن تكون نسختك من الطبعة نفسها، بعدد الصفحات نفسه.')}</small></div>`;
  }

  async function useLocalFile(file) {
    if (st.priv && A.V && A.V.relinkPrivate) {
      // a private book: same checks as on the shelf, and the copy is kept on this device for good
      const id = st.bookId, p = st.cur;
      if (await A.V.relinkPrivate(id, file)) {
        R.close(true);
        R.open(id, { page: p });
      }
      return;
    }
    try {
      const buf = await file.arrayBuffer();
      const pdf = await R.openPdf(new Uint8Array(buf.slice(0)));
      const n = pdf.numPages;
      pdf.destroy().catch(() => {});
      if (n !== st.N) {
        U.toast(L(`الملف ده فيه ${L.count(n, 'page')} والكتاب في الحلقة ${L.count(st.N, 'page')}. اختار نفس النسخة.`, `That file has ${n} pages but the circle's book has ${st.N}. Pick the same edition.`, `يحتوي هذا الملف على ${L.count(n, 'page')} وكتاب الحلقة على ${L.count(st.N, 'page')}. اختر النسخة نفسها.`), 'warn');
        return;
      }
      await U.cache.put('lb:' + st.bookId, buf);
      const id = st.bookId, p = st.cur;
      R.close(true);
      R.open(id, { page: p });
    } catch (e) {
      U.toast(L('الملف ده مش PDF سليم', "That file isn't a readable PDF", 'هذا الملف ليس PDF سليمًا'), 'warn');
    }
  }

  /* ---------- events ---------- */
  function bind() {
    // Listeners go on the per-open .rd element (rebuilt on every open), never on the persistent #reader root.
    const root = st.root.firstElementChild; // the .rd element
    const sc = st.sc;
    sc.addEventListener('scroll', () => {
      if (!st || st.selecting) return;
      if (!st.raf)
        st.raf = requestAnimationFrame(() => {
          if (!st) return;
          st.raf = 0;
          update();
          const t = sc.scrollTop;
          const dy = t - st.lastTop;
          if (Math.abs(dy) > 14) {
            // a finger or the wheel (not a key: turning with the keys keeps the bars, as on a laptop they are where
            // the page box and the tools are)
            // a wheel never hides them with the quick tools in the top bar (a laptop's toolbar stays, like the keys),
            // nor when it turned a page (page by page, «صفحتين» whole: one notch, one page)
            const wheelKeeps = Date.now() - (st.wheelAt || 0) < 600 && (st.paged || root.classList.contains('wtools'));
            const mine = Date.now() - (st.userAt || 0) < 600, byUser = mine && st.userAt !== st.keyAt && !wheelKeeps;
            const hide = st.barsTo && Date.now() - st.barsTo.at < (st.barsTo.ms || 300) ? st.barsTo.away : byUser && dy > 0 && t > 120 && st.mode === 'none';
            if (mine && dy > 0 && st.vis) st.vis.down = true; // «صفحتين»: the reader went down this spread (the facing-page pill)
            if (hide !== st.uiHidden) {
              st.uiHidden = hide;
              // back by a move of the page, not by a tap: the scene stays in when it would lie on words
              if (!hide && st.boat && !sceneClear()) st.boat.stayIn();
              root.classList.toggle('ui-off', hide);
              if (hide) dockOpen(false), zoomMenu(false);
              sysRefresh();
            }
            st.lastTop = t;
          }
        });
    }, { passive: true });
    const touched = () => {
      if (!st) return;
      st.userAt = st.activeAt = Date.now();
      keepAwake(true);
    };
    // a page being turned gives way to the reader at once: a finger, the mouse, the wheel, a key; before anyone else
    // hears of it. A mouse pressed on the moving page and let go on a button at rest never makes a click on it: that
    // button gets it (cutAt, the click handler below)
    const cut = (e) => {
      if (!st || !st.turning) return;
      motionOff();
      if (e.type === 'pointerdown') st.cutAt = Date.now();
    };
    for (const k of ['pointerdown', 'touchstart', 'wheel']) root.addEventListener(k, cut, { capture: true, passive: true });
    sc.addEventListener('wheel', touched, { passive: true });
    sc.addEventListener('wheel', () => st && (st.wheelAt = Date.now()), { passive: true }); // the bars (the scroll handler)
    sc.addEventListener('touchmove', touched, { passive: true });
    sc.addEventListener('pointerdown', touched, { passive: true });
    sc.addEventListener('pointerdown', () => st && st.root.querySelector('#rd-orient.in') && hideOrient(), { passive: true });
    sc.addEventListener('pointerdown', () => st && st.root.querySelector('#rd-foffer.in') && hideOffer(), { passive: true });
    /* r16 (owner, 2026-12-24): one finger across the page turns it, the sheet following the finger (grab / letGo): let
       go past a quarter of the screen (160px at most) or flicked on, it turns; else it goes back. Pages whole (page by
       page, «صفحتين» whole): up and down does nothing (it scrolled between pages, half of each showing), unless the page
       is taller than the screen. Zoomed in (page by page, «صفحتين» in rows): a finger pans; from the edge the view was
       already at, a push past it turns, the same way. Scrolling: the finger only scrolls. */
    let sw = null;
    const fitsV = () => {
      const pg = st.els.get(st.cur), k = pg && (st.crop ? pg.querySelector('.pg-snap') : pg);
      return !k || k.getBoundingClientRect().height <= sc.clientHeight + 2;
    };
    const swDrop = (on) => {
      const s0 = sw;
      sw = null;
      if (s0 && s0.h) letGo(s0.h, on);
    };
    let swOn = null;
    const swUnbind = () => {
      if (!swOn) return;
      swOn.removeEventListener('touchmove', swMove, { passive: false });
      swOn.removeEventListener('touchend', swEnd);
      swOn.removeEventListener('touchcancel', swCancel);
      swOn = null;
    };
    st.swOff = swUnbind; // R.close
    const swBind = (el) => {
      swUnbind();
      swOn = el;
      el.addEventListener('touchmove', swMove, { passive: false });
      el.addEventListener('touchend', swEnd);
      el.addEventListener('touchcancel', swCancel);
    };
    sc.addEventListener('touchstart', (e) => {
      if (sw) swDrop(false); // a second finger: what the first held goes back
      swUnbind();
      if (!st || st.mode !== 'none' || st.selecting || e.touches.length !== 1) return;
      const zoomed = rows() || (!st.paged && st.pagedPref && !st.spreadPref);
      if (!st.paged && !zoomed) return;
      const t = e.touches[0], whole = st.paged && !rows();
      // the moves and the lift go to the element the finger came down on, even once a turn took it off the page (a
      // margin dot drawn again, a page let go by the list): listened for there, not on the scroller
      swBind(e.target);
      // the edge the view is at: zoomed into a spread, a page's words in view at its own place across count (the view
      // rests there, a margin short of the scroll's end, so a push from there never turned before)
      const x = sc.scrollLeft, max = sc.scrollWidth - sc.clientWidth;
      let l = x <= 1, r = x >= max - 1;
      if (rows()) {
        // (a page whose words are wider than the screen keeps the scroll's own ends: part of its lines is still to see)
        const pr = pairOf(slotOf(st.cur)), xs = pr.map((q) => U.clamp(Math.round(colLeft(q, false)), 0, max));
        const lo = xs.indexOf(Math.min(...xs)), hi = xs.indexOf(Math.max(...xs));
        l = l || (colFits(pr[lo]) && x <= xs[lo] + 6);
        r = r || (colFits(pr[hi]) && x >= xs[hi] - 6);
      }
      sw = { x: t.clientX, y: t.clientY, l, r, whole, fits: whole && fitsV(), way: 0, h: null, pts: [] };
    }, { passive: true });
    const swMove = (e) => {
      if (!sw || !st) return;
      if (e.touches.length !== 1 || st.rxDrag || st.rx || Date.now() - (st.lpAt || 0) < 1500) return swDrop(false);
      const t = e.touches[0], dx = t.clientX - sw.x, dy = t.clientY - sw.y;
      sw.pts.push([t.clientX, performance.now()]);
      if (sw.pts.length > 8) sw.pts.shift();
      if (!sw.way) {
        if (Math.hypot(dx, dy) < 9) {
          if (sw.fits && e.cancelable) e.preventDefault();
          return;
        }
        if (Math.abs(dx) > Math.abs(dy) * 1.2) {
          if (!sw.whole && !(dx > 0 ? sw.l : sw.r)) return (sw = null); // zoomed in, away from the edge: a pan
          if (e.cancelable) e.preventDefault();
          sw.way = dx > 0 ? 1 : -1;
          sw.dir = (dx > 0) === bookRTL() ? 1 : -1;
          st.swiped = Date.now();
          sw.h = grab(sw.dir);
        } else if (sw.fits) sw.way = 'v';
        else return (sw = null); // a page taller than the screen, or zoomed in: the finger scrolls it
      }
      if (e.cancelable) e.preventDefault();
      if (sw.way === 'v') return;
      st.swiped = Date.now();
      if (sw.h && !sw.h.done) sw.h.seek(dx * sw.way);
    };
    const swEnd = (e) => {
      swUnbind();
      if (!sw || !st) return (sw = null);
      const s0 = sw;
      sw = null;
      if (s0.way !== 1 && s0.way !== -1) return;
      st.swiped = Date.now();
      const t = e.changedTouches[0], d = (t.clientX - s0.x) * s0.way, now = performance.now();
      const a = s0.pts.find((q) => now - q[1] < 110) || s0.pts[0];
      const v = a ? ((t.clientX - a[0]) * s0.way) / Math.max(16, now - a[1]) : 0; // px/ms along the turn
      const on = v > 0.3 || (v > -0.1 && d > Math.min(sc.clientWidth * 0.25, 160));
      if (s0.h) return letGo(s0.h, on);
      if (on && canTurn(s0.dir)) turnBars(), swipeGo(s0.dir); // the motion off: the turn when the finger lets go
    };
    const swCancel = () => (swUnbind(), swDrop(false));
    // «صفحتين» upright at home: the last finger up after a pan, the view settles on a half (settleSoon); r16: a flick
    // across goes on to the page it was flicked towards (it went back to the half that showed more)
    let fl = null;
    sc.addEventListener('touchstart', (e) => (fl = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now() } : null), { passive: true });
    sc.addEventListener('touchend', (e) => {
      if (!st || e.touches.length) return;
      const t = e.changedTouches[0], dx = fl ? t.clientX - fl.x : 0, dy = fl ? t.clientY - fl.y : 0, dt = fl ? performance.now() - fl.t : 1e9;
      st.flick = Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy) * 1.2 && Math.abs(dx) / dt > 0.25 ? { dx, at: Date.now() } : null;
      fl = null;
      if (st.spreadPref) settleSoon();
    }, { passive: true });

    root.addEventListener('click', (e) => {
      if (!st || st.selecting) return;
      if (Date.now() - (st.lpAt || 0) < 600 && !e.target.closest('#rx-bar')) return; // the long-press that opened the emoji bar
      if (st.rx && !e.target.closest('#rx-bar')) {
        rxClose();
        if (!e.target.closest('[data-act]')) return;
      }
      if (st.mk && !e.target.closest('#rd-mk, #rd-eye')) {
        // a tap outside folds «اللي يظهر» away (and does nothing more, unless it hit a button)
        marksPanel(false);
        if (!e.target.closest('[data-act]')) return;
      }
      if (st.zm && !e.target.closest('#rd-zm, #rd-zoom')) {
        // the same for the ٪ pill's menu
        zoomMenu(false);
        if (!e.target.closest('[data-act]')) return;
      }
      if (st.focusPop && !e.target.closest('.rd-focus')) {
        // a tap anywhere else folds the focus timer card away (and does nothing more, unless it hit a button)
        focusPop(false);
        if (!e.target.closest('[data-act]')) return;
      }
      const nb = e.target.closest('[data-nid]');
      if (nb && Date.now() - (st.movedAt || 0) < 600) return;
      if (nb && st.mode === 'none' && nb.closest('.pg-ov')) {
        A.V.openNote(nb.dataset.nid, { priv: !!nb.dataset.priv, my: nb.dataset.priv === 'my' });
        return;
      }
      let t = e.target.closest('[data-act]');
      if (!t && Date.now() - (st.cutAt || 0) < 700) {
        const u = document.elementFromPoint(e.clientX, e.clientY);
        t = u && u.closest('.pg-turn');
      }
      st.cutAt = 0;
      if (!t) {
        if (!e.target.closest('.rd-scroll') || st.mode !== 'none' || e.target.closest('button') || Date.now() - (st.swiped || 0) < 400 || Date.now() - (st.pinchAt || 0) < 450) return;
        const r = st.sc.getBoundingClientRect();
        const fx = (e.clientX - r.left) / r.width;
        if (st.paged && (fx < 0.25 || fx > 0.75)) {
          // Tap the outer quarter of the screen to turn the page, like a book.
          turnBars();
          turn((fx < 0.25) === bookRTL() ? 1 : -1);
          return;
        }
        if ((rows() || (st.pagedPref && !st.spreadPref && !st.paged)) && (fx < 0.22 || fx > 0.78)) {
          // «صفحتين» zoomed in: the outer 22% of the screen is the reading step (half by half); r16: page by page zoomed
          // in turns there too, as it does whole (it only showed the bars)
          turnBars();
          turn((fx < 0.22) === bookRTL() ? 1 : -1);
          return;
        }
        const now = Date.now();
        const lt = st.lastTap;
        if (lt && now - lt.t < 300 && Math.hypot(e.clientX - lt.x, e.clientY - lt.y) < 40) {
          // Double tap: zoom in on that spot, or back to fit (upright on a phone: «على قد الكلام», where it is)
          clearTimeout(st.tapT);
          st.lastTap = null;
          if (A.Use) A.Use.hit('rd.zoom'); // usage.js: a double tap zooms or fits
          if (st.spreadPref) return spreadDouble(e.clientX - r.left, e.clientY - r.top);
          const base = baseZoom();
          const tz = !st.pagedPref && narrow() && st.tb ? textZoom(st.tb) : 0;
          const home = tz || base;
          if (st.zoom > home * 1.05) {
            if (tz || wideOn()) fitText('refit');
            else setZoom(base, e.clientX - r.left, e.clientY - r.top);
          } else setZoom(base < 0.8 ? 1 : home * 2, e.clientX - r.left, e.clientY - r.top);
          return;
        }
        st.lastTap = { t: now, x: e.clientX, y: e.clientY };
        clearTimeout(st.tapT);
        // both pages whole, reached by the little map: a tap on a page goes back to it
        const back = st.spread && st.paged && st.mapFrom && e.target.closest('.pg') ? +e.target.closest('.pg').dataset.p : 0;
        st.tapT = setTimeout(() => {
          if (!st) return;
          if (back) return spreadBack(back);
          st.uiHidden = !st.uiHidden;
          root.classList.toggle('ui-off', st.uiHidden);
          if (st.uiHidden) dockOpen(false);
          sysRefresh();
        }, 300);
        return;
      }
      const act = t.dataset.act;
      // the usage counter (usage.js): the turn buttons, a zoom or fit by hand
      if (A.Use && (act === 'turn' || act === 'pgturn')) A.Use.hit('rd.turn');
      if (A.Use && /^(zin|zout|zoom|fit|wfit)$/.test(act)) A.Use.hit('rd.zoom');
      if (act === 'close') R.close();
      else if (act === 'turn') turn(+t.dataset.d || 1);
      else if (act === 'pgturn') tbTap(t);
      else if (act === 'spmap') mapTap();
      else if (act === 'face') moved(1, () => faceGo(+t.dataset.p));
      else if (act === 'ctx') ctxDo(t);
      else if (act === 'zin') setZoom(st.zoom * 1.2);
      else if (act === 'zout') setZoom(st.zoom / 1.2);
      else if (act === 'zoom') zoomMenuOk() ? zoomMenu(!st.zm) : wideOn() ? fitText('user') : setZoom(baseZoom()); // the ٪ pill: its menu, or (a phone) back to the fit
      else if (act === 'fit') (zoomMenu(false), wideOn() ? fitText('user') : setZoom(baseZoom()));
      else if (act === 'wfit') (zoomMenu(false), wideFit(t.dataset.v === 'page'));
      else if (act === 'theme') setTheme(t.dataset.v || { day: 'sepia', sepia: 'night', night: 'day' }[st.theme] || 'day');
      else if (act === 'tool') t.dataset.tool === 'hl' ? R.selectText() : setMode(t.dataset.tool);
      else if (act === 'dock') dockOpen(!root.classList.contains('dock-open'));
      else if (act === 'hd-mark') {
        st.cardTop = st.sc.scrollTop;
        A.Hd.card(t, st.bookId, t.dataset.hid);
      }
      else if (act === 'hd-toc') R.showContents();
      else if (act === 'inko' && A.InkO) {
        // the circle's ink: who drew it, on which page (ink-o.js); the card goes once the page scrolls away
        st.cardTop = st.sc.scrollTop;
        A.InkO.card(t);
      }
      else if (act === 'hd-go') {
        if (st.panel && window.innerWidth < 900) togglePanel(false);
        goToY(+t.dataset.p, +t.dataset.y || 0);
      } else if (act === 'hd-add') {
        togglePanel(false);
        if (st.mode !== 'head') setMode('head');
      } else if (act === 'ptab') {
        if (t.dataset.tab !== st.ptab && A.Use) A.Use.hit('pn.' + t.dataset.tab); // pn.toc / bm / notes / pics
        st.ptab = t.dataset.tab;
        U.store.set('rdPtab', st.ptab);
        renderPanel();
      }
      else if (act === 'mode-off') setMode(st.mode);
      else if (act === 'panel') {
        if (!st.panel && A.Use) A.Use.hit('pn.open');
        togglePanel();
      }
      else if (act === 'more') moreMenu();
      else if (act === 'look') lookSheet();
      else if (act === 'marks') {
        if (!st.mk && A.Use) A.Use.hit('rd.eye');
        marksPanel(!st.mk);
      }
      else if (act === 'ahead') U.toast(`👀 ${t.title}`);
      else if (act === 'rx-set') rxSet(+t.dataset.p, +t.dataset.k, t.dataset.e, t);
      else if (act === 'rx-show') {
        const r = t.getBoundingClientRect();
        rxBar(+t.dataset.p, +t.dataset.k, r.left + r.width / 2, r.top, false);
      }
      else if (act === 'pic-m' && A.Pics) {
        if (A.Use) A.Use.hit('pic.mark');
        // the pictures of this mark (pic-line: a page's top or one of its lines)
        const ids = (t.dataset.ids || '').split(',');
        A.Pics.openPlace(A.Pics.startingAt(st.bookId, +t.dataset.p).filter((x) => R.showsPic(x) && (!t.dataset.ids || ids.includes(x.id))));
      }
      else if (act === 'rp-pic' && A.Pics) {
        const list = A.Pics.covering(st.bookId, st.cur);
        A.Pics.view(list, Math.max(0, list.findIndex((p) => p.id === t.dataset.p)));
      } else if (act === 'rp-pic-add' && A.Pics) A.Pics.addSheet(st.bookId, { k: 'p', from: st.cur, to: st.cur });
      else if (act === 'pics-panel') {
        // the bar's 🖼: the panel on «الصور» (again: closes it)
        if (st.panel && st.ptab === 'pics') togglePanel(false);
        else {
          if (A.Use) A.Use.hit('pn.pics');
          st.ptab = 'pics';
          if (!st.panel) togglePanel(true);
          else renderPanel();
        }
      }
      // the book's pictures inside the panel (pics.js: «كل الفصول ⌄», «اعرض الكل», a tile, a locked tile); the click
      // stops here: «اعرض الكل» re-draws the panel, and the app's own dispatcher (v-core) would see the button gone
      // from #reader and run it a second time
      else if (/^(ptab-pl|ptab-more|ptab-open|pic-lock)$/.test(act) && A.V.actions && A.V.actions[act]) {
        e.stopPropagation();
        A.V.actions[act](t);
      }
      else if (act === 'mk-nospoil') {
        U.store.set('noSpoil', !(A.V.noSpoil && A.V.noSpoil()));
        redrawOverlays();
        chrome();
        marksPanel(true);
      }
      else if (act === 'mk-close') marksPanel(false);
      else if (act === 'mk-ink') {
        // a clean page shows nothing: turning my ink on takes it to «بتاعي بس»
        const on = !R.showsInk();
        U.store.set('rdInkShow', on);
        if (on && R.marksPref() === 'none') R.setMarks('mine', true);
        redrawOverlays();
        marksPanel(true);
      }
      else if (act === 'mk-pre') {
        if (t.dataset.v !== R.marksPref() && A.Use) A.Use.hit('eye.' + t.dataset.v); // eye.all / mine / none
        R.setMarks(t.dataset.v, true);
      }
      else if (act === 'mk-kind') mkToggle('hk', t.dataset.k);
      else if (act === 'mk-person') mkToggle('hp', t.dataset.u);
      else if (act === 'mk-people') mkPeople(t.dataset.v === 'all');
      else if (act === 'place') setPlace(+t.dataset.p, +t.dataset.y);
      else if (act === 'place-off') clearPlace();
      else if (act === 'browse-back') backToPlace();
      else if (act === 'browse-here') readFromHere();
      else if (act === 'bmark') toggleBookmark();
      else if (act === 'bm-name') nameBookmark(+t.dataset.p);
      else if (act === 'bm-del') A.V.toggleMark(st.bookId, +t.dataset.p).then(() => renderPanel());
      else if (act === 'orient') orientTo(t.dataset.v);
      else if (act === 'orient-x') hideOrient();
      else if (act === 'focus-pop') focusPop(!st.focusPop);
      else if (act === 'focus-pause') focusPause();
      else if (act === 'focus-end') focusEnd(false);
      else if (act === 'foffer-go') focusSheet();
      else if (act === 'foffer-x') hideOffer();
      else if (act === 'foffer-never') {
        U.store.set('rdFocusAsk', false);
        hideOffer();
        U.toast(L('مش هنعرضها تاني — تلاقيها في ⋯', "We won't offer it again — it's in ⋯", 'لن نعرضها مجددًا — تجدها في ⋯'));
      }
      else if (act === 'orient-never') {
        U.store.set('rdOrientAsk', false);
        hideOrient();
        U.toast(L('مش هنسأل تاني — ترجّعه من الإعدادات', "We won't ask again — it's back in Settings", 'لن نسأل مجددًا — أعده من الإعدادات'));
      }
      else if (act === 'retry') {
        const id = st.bookId, p = st.cur;
        R.close(true);
        R.open(id, { page: p });
      } else if (act === 'wird-done') A.V.markWird(st.bookId, t.dataset.wid);
      else if (act === 'out-mark') {
        // the pages read just now first, so a portion read here counts as read here
        const id = st.bookId;
        Promise.resolve(flush())
          .catch(() => {})
          .then(() => A.V.markOutside(id, +t.dataset.x, +t.dataset.y))
          .catch(() => D.notSaved())
          .then(() => st && chrome());
      } else if (act === 'out-yes' || act === 'out-no') {
        const q = st.outQ;
        const id = st.bookId;
        st.outQ = null;
        chrome();
        if (q && act === 'out-no') outAsked(id, q.X, q.Y, true);
        if (q && act === 'out-yes')
          A.V.markOutside(id, q.X, q.Y)
            .then(() => outAsked(id, q.X, q.Y, true), () => D.notSaved())
            .then(() => st && chrome());
      }
      else if (act === 'book-done') A.V.finishBook(st.bookId);
      else if (act === 'dismiss') {
        st.dismissed = t.dataset.what === 'book' ? 'book' : t.dataset.what || (G.myCurrent(st.book) || {}).id; // an earlier portion's banner names it
        chrome();
      } else if (act === 'pfilter') {
        st.filter = t.dataset.f;
        renderPanel();
      } else if (act === 'pgo') {
        const n = t.dataset.nid && A.V.noteById(t.dataset.nid);
        const p = n ? A.Selection.first(n) : +t.dataset.p;
        if (window.innerWidth < 900) togglePanel(false);
        if (t.dataset.nid && (sidePanel(1100) || p !== +t.dataset.p)) goToNote(p, t.dataset.nid);
        else goTo(p, true, t.dataset.nid);
      }
    });
    root.addEventListener('change', (e) => {
      if (e.target.id === 'rd-localfile' && e.target.files[0]) useLocalFile(e.target.files[0]);
    });
    const pin = root.querySelector('#rd-pgin');
    pin.addEventListener('focus', () => pin.select());
    pin.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const v = parseInt(String(pin.value).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)), 10);
        if (v && A.Use) A.Use.hit('rd.jump'); // usage.js: a page typed in the page box
        if (v) goTo(v);
        pin.blur();
      }
    });
    pin.addEventListener('blur', () => (pin.value = st ? pgText() : L.num(1)));

    // page by page and «صفحتين» whole: a wheel notch turns one page (one spread); scroll snap alone snapped a notch
    // back to the same page. A mouse notch (~100px, or a line step) turns at once; a trackpad's run of small steps
    // adds up and turns once per swipe: its glide (steps getting smaller) never turns more pages, a pause re-arms.
    const wpx = (e) => (e.deltaMode === 1 ? e.deltaY * 33 : e.deltaMode === 2 ? e.deltaY * sc.clientHeight : e.deltaY);
    const wh = { acc: 0, at: 0, lock: 0, last: 0 };
    sc.addEventListener('wheel', (e) => {
      if (!st || e.ctrlKey || e.metaKey || !st.paged || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      e.preventDefault();
      const now = Date.now(), dy = wpx(e), gap = now - wh.at, last = wh.last;
      wh.at = now;
      wh.last = Math.abs(dy);
      st.wheelAt = now; // the bars stay (the scroll handler)
      if (gap > 160 || Math.sign(dy) !== Math.sign(wh.acc)) wh.acc = 0;
      if (wh.lock) {
        // a pause (a new notch or swipe), or a mouse wheel spun on: whole steps that don't fade, after a short wait
        const notch = (e.deltaMode === 1 || Math.abs(dy) >= 50) && Math.abs(dy) >= last * 0.9;
        if (gap > 160 || (notch && now - wh.lock > 380)) wh.lock = 0;
        else return;
      }
      wh.acc += dy;
      if (Math.abs(wh.acc) < 50) return;
      const d = wh.acc > 0 ? 1 : -1;
      wh.acc = 0;
      wh.lock = now;
      turn(d, true);
    }, { passive: false });

    // zoom: ctrl/cmd + wheel (and a trackpad's pinch, which Chrome sends as one), and two-finger pinch. Anywhere in
    // the reader it zooms the book, never the browser's page (over the bars or the panel: about the middle)
    // A pinch's small steps add up to one aim (zw): each alone landed back on the whole page («close enough» in
    // setZoom), so page by page a trackpad pinch never zoomed in.
    const zw = { z: 0, at: 0 };
    const wheelZoom = (e, ax, ay) => {
      e.preventDefault();
      const now = Date.now();
      if (now - zw.at > 250 || !zw.z) zw.z = st.zoom;
      zw.at = now;
      const [zMin, zMax] = zoomRange();
      zw.z = U.clamp(zw.z * Math.exp(-wpx(e) * 0.0022), zMin, zMax);
      setZoom(zw.z, ax, ay);
    };
    root.addEventListener('wheel', (e) => {
      if (!st || !(e.ctrlKey || e.metaKey) || sc.contains(e.target)) return;
      wheelZoom(e);
    }, { passive: false });
    sc.addEventListener('wheel', (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      const r = sc.getBoundingClientRect();
      wheelZoom(e, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    let pinch = null;
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const mid = (t, r) => [(t[0].clientX + t[1].clientX) / 2 - r.left, (t[0].clientY + t[1].clientY) / 2 - r.top];
    sc.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2 && (st.mode === 'none' || st.mode === 'ink')) {
        const r = sc.getBoundingClientRect();
        const [ax, ay] = mid(e.touches, r);
        clearTimeout(st.tapT);
        st.lastTap = null;
        pinch = { d0: Math.max(1, dist(e.touches)), z0: st.zoom, ax, ay, a: anchorAt(ax, ay), s: 1, dx: 0, dy: 0, r, raf: 0 };
        st.pagesEl.style.transformOrigin = `${ax + sc.scrollLeft}px ${ay + sc.scrollTop}px`;
        st.pagesEl.style.willChange = 'transform';
      }
    }, { passive: true });
    sc.addEventListener('touchmove', (e) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const [zMin, zMax] = zoomRange();
      const [mx, my] = mid(e.touches, pinch.r);
      pinch.s = U.clamp(dist(e.touches) / pinch.d0, zMin / pinch.z0, zMax / pinch.z0);
      pinch.dx = mx - pinch.ax;
      pinch.dy = my - pinch.ay;
      if (!pinch.raf) {
        pinch.raf = requestAnimationFrame(() => {
          if (!pinch) return;
          pinch.raf = 0;
          st.pagesEl.style.transform = `translate(${pinch.dx}px, ${pinch.dy}px) scale(${pinch.s})`;
        });
      }
    }, { passive: false });
    const pinchEnd = () => {
      if (!pinch) return;
      const p = pinch;
      pinch = null;
      cancelAnimationFrame(p.raf);
      st.pinchAt = Date.now();
      st.pagesEl.style.transform = '';
      st.pagesEl.style.willChange = '';
      // the pen on: two fingers moving with no real pinch are a move of the page, not a zoom (the fit stays)
      const inkPan = st.mode === 'ink' && Math.abs(p.s - 1) < 0.06;
      const fm = st.fitMode;
      if (!inkPan && Math.abs(p.s - 1) >= 0.06 && A.Use) A.Use.hit('rd.zoom'); // usage.js: a real pinch
      if (st.spread && !inkPan) focusOn(p.a.p); // «صفحتين»: a pinch on the second page is a sign (§4)
      setZoom(inkPan ? p.z0 : p.z0 * p.s, p.ax + p.dx, p.ay + p.dy, p.a);
      if (inkPan) st.fitMode = fm;
      else if (st.spreadPref && st.paged && p.s < 1) spTip('over');
      // the pen on, page by page: a sideways two-finger swipe turns the page
      if (st.mode === 'ink' && st.paged && Math.abs(p.s - 1) < 0.08 && Math.abs(p.dx) > 55 && Math.abs(p.dx) > Math.abs(p.dy) * 1.5) {
        st.swiped = Date.now();
        turn((p.dx > 0) === bookRTL() ? 1 : -1, true);
      }
    };
    sc.addEventListener('touchend', (e) => e.touches.length < 2 && pinchEnd());
    sc.addEventListener('touchcancel', pinchEnd);

    document.addEventListener('keydown', onKey);
    bindDraw();
    bindMove();
    bindReact();
  }

  /* Esc closes one layer at a time: a card, the pen, a panel, a sheet, then the book. An Esc that would close the
     book within 1 s of one that closed something is the same «get out» pressed twice (out of the pen, say): the book
     stays. Noted before anyone handles the key (the pen's cards and the sheets take theirs first). */
  let escAt = 0;
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !st) return;
    const card = A.InkUI && A.InkUI.cardOpen && A.InkUI.cardOpen();
    if (card || (A.InkO && A.InkO.cardOpen()) || st.rx || st.mk || st.zm || st.focusPop || st.mode !== 'none' || st.panel || document.querySelector('.sheet-wrap')) escAt = Date.now();
  }, true);
  function onKey(e) {
    if (A.Selection.active()) return;
    if (!st) return;
    if (e.target.closest && e.target.closest('input,textarea,select,[contenteditable]')) return;
    if (document.querySelector('.sheet-wrap')) return;
    if (st.mode === 'ink' && A.Ink && A.Ink.key(e)) return; // the pen's keys (ink.js)
    const sc = st.sc;
    const k = e.key;
    // letters by the key's place (e.code), so an Arabic keyboard layout works too
    const c = e.code || '';
    const at = (sel) => e.target.closest && e.target.closest(sel);
    st.userAt = st.activeAt = st.keyAt = Date.now(); // keyAt: a scroll by a key never hides the bars (the scroll handler)
    if (st.turning) motionOff(); // a page being turned gives way to a key too
    keepAwake(true);
    // a key that moves, from inside the notes panel or a card: that list scrolls, not the book; Space and Enter on a
    // focused button press the button
    if ((/^(Arrow|Page)/.test(k) || k === ' ' || k === 'Home' || k === 'End') && at('#rd-panel, #rd-mk, #rx-bar')) return;
    if ((k === ' ' || k === 'Enter') && at('button, a, [role="button"], [role="tab"], [role="menuitem"], [role="slider"]')) return;
    const back = k === 'PageUp' || (k === ' ' && e.shiftKey);
    const side = k === 'ArrowLeft' || k === 'ArrowRight';
    // + − zoom the book, with Ctrl/⌘ too (the browser's own zoom is held back: it zoomed the app as well), and
    // Ctrl/⌘+0 goes back to the fit (plain 0 below); by the key's place too, for any layout
    const mod = e.ctrlKey || e.metaKey;
    const zk = k === '+' || k === '=' || c === 'Equal' || c === 'NumpadAdd' ? 1 : k === '-' || c === 'Minus' || c === 'NumpadSubtract' ? -1 : mod && (c === 'Digit0' || c === 'Numpad0') ? 2 : 0;
    if (k === 'Escape') {
      if (A.InkO && A.InkO.cardOpen()) A.InkO.closeCard(); // the circle's ink: who drew it (ink-o.js)
      else if (st.rx) rxClose();
      else if (st.mk) marksPanel(false);
      else if (st.zm) zoomMenu(false);
      else if (st.focusPop) focusPop(false);
      else if (st.mode !== 'none') setMode(st.mode);
      else if (st.panel) togglePanel(false);
      else if (Date.now() - escAt > 1000) R.close(); // not on the heels of an Esc that closed something (above)
    } else if (st.spread && (side || k === 'PageDown' || k === 'PageUp' || k === ' ' || (st.paged && (k === 'ArrowDown' || k === 'ArrowUp')))) {
      // «صفحتين», whole or zoomed in: ← → (by the book's direction), Space, PgDn / PgUp are the reading step
      e.preventDefault();
      turn((side ? (k === 'ArrowLeft') === bookRTL() : !back && k !== 'ArrowUp') ? 1 : -1);
    } else if (side && !st.paged && sc.scrollWidth > sc.clientWidth + 4) {
      // zoomed in wider than the screen while scrolling: left and right move across the page (the browser's own)
    } else if (side || (st.paged && (k === 'PageDown' || k === 'PageUp' || k === ' ' || k === 'ArrowDown' || k === 'ArrowUp'))) {
      // page by page (and left/right while scrolling): a page in the book's direction (left = next in an Arabic book)
      e.preventDefault();
      const fwd = side ? (k === 'ArrowLeft') === bookRTL() : !back && k !== 'ArrowUp';
      turn(fwd ? 1 : -1);
    } else if ((k === 'PageDown' || k === ' ' || k === 'ArrowDown') && !back) {
      e.preventDefault();
      sc.scrollBy({ top: k === 'ArrowDown' ? 60 : sc.clientHeight * 0.88, behavior: reduced() ? 'auto' : 'smooth' });
    } else if (back || k === 'ArrowUp') {
      e.preventDefault();
      sc.scrollBy({ top: k === 'ArrowUp' ? -60 : -sc.clientHeight * 0.88, behavior: reduced() ? 'auto' : 'smooth' });
    } else if (k === 'Home') goTo(1, false);
    else if (k === 'End') goTo(st.N, false);
    else if (zk === 1) e.preventDefault(), setZoom(st.zoom * 1.2);
    else if (zk === -1) e.preventDefault(), setZoom(st.zoom / 1.2);
    else if (zk === 2) e.preventDefault(), fitHome(); // Ctrl/⌘+0: the book's fit, not the browser's 100%
    else if (k === '?' || k === '؟' || (c === 'Slash' && e.shiftKey)) keysCard();
    else if (e.ctrlKey || e.metaKey || e.altKey) return; // the browser's own (find, bold, …)
    else if (c === 'KeyH') R.selectText();
    else if (c === 'KeyN') setMode('pin');
    else if (c === 'KeyP' && A.Ink && A.InkUI && D.canWrite()) setMode('ink');
    else if (c === 'KeyB') toggleBookmark();
    else if (c === 'KeyM') {
      // the notes panel, on its notes
      if (st.panel && st.ptab === 'notes') togglePanel(false);
      else {
        if (A.Use) A.Use.hit('pn.notes');
        st.ptab = 'notes';
        U.store.set('rdPtab', 'notes');
        if (st.panel) renderPanel();
        else togglePanel(true);
      }
    } else if (c === 'KeyG') {
      // the page box, ready for a number
      e.preventDefault();
      if (st.uiHidden) barsShow(true);
      const pin = st.root.querySelector('#rd-pgin');
      if (pin) pin.focus();
    } else if (c === 'KeyF') barsShow(st.uiHidden);
    else if (c === 'Digit0' || c === 'Numpad0') fitHome();
    else return; // a key the reader has nothing for
    // usage.js: a shortcut the reader acted on (Esc and a key held down aside)
    if (k !== 'Escape' && !e.repeat && A.Use) A.Use.hit('rd.keys');
  }
  /* 0 (and Ctrl/⌘+0): back to the fit, as a double tap does */
  function fitHome() {
    const tz = !st.pagedPref && narrow() && st.tb ? textZoom(st.tb) : 0;
    if (st.spreadPref) spreadHomeZ() > st.fitZ ? spreadFit('refit') : setZoom(st.fitZ); // a spread: its home
    else if (tz) fitText('refit');
    else if (wideOn()) fitText('user'); // a laptop or a tablet: the same fit as the size pill's (it waits for the words)
    else setZoom(baseZoom());
  }
  /* The bars on or off, like a tap in the middle of the page. */
  function barsShow(on) {
    st.uiHidden = !on;
    st.root.querySelector('.rd').classList.toggle('ui-off', st.uiHidden);
    if (st.uiHidden) dockOpen(false);
    else fitSub();
    sysRefresh();
  }
  /* «اختصارات الكيبورد»: from «?» (or «؟») and the ⋯ sheet when there is a mouse. */
  function keysCard() {
    const rtl = bookRTL();
    const K = (...ks) => `<span class="kb-k" dir="ltr">${ks.map((x) => `<kbd>${x}</kbd>`).join('')}</span>`;
    const row = (keys, t) => `<div class="kb-r">${keys}<span>${t}</span></div>`;
    const next = L('الصفحة الجاية', 'Next page', 'الصفحة التالية'), prev = L('الصفحة اللي قبلها', 'Previous page', 'الصفحة السابقة');
    const html = `<div class="kb-rows">
      ${row(K('←'), rtl ? next : prev)}${row(K('→'), rtl ? prev : next)}
      ${row(K('Space', 'PgDn'), L('لقدّام: شاشة أو صفحة', 'Forward: a screen or a page', 'إلى الأمام: شاشة أو صفحة'))}
      ${row(K('Shift+Space', 'PgUp'), L('لورا', 'Back', 'إلى الخلف'))}
      ${row(K('↑', '↓'), L('شوية لفوق أو لتحت', 'A little up or down', 'قليلًا لأعلى أو لأسفل'))}
      ${row(K('Home', 'End'), L('أول الكتاب / آخره', 'Start / end of the book', 'أول الكتاب / آخره'))}
      ${row(K('+', '−'), L('كبّر / صغّر', 'Zoom in / out', 'كبّر / صغّر'))}
      ${row(K('0'), L('رجّع المقاس', 'Back to the fit', 'أعد المقاس'))}
      ${row(K('H'), L('ظلّل', 'Highlight'))}${row(K('N'), L('ملاحظة', 'Note'))}${A.Ink && A.InkUI && D.canWrite() ? row(K('P'), L('قلم', 'Pen', 'قلم')) : ''}
      ${row(K('B'), L('علّم الصفحة', 'Bookmark this page'))}
      ${row(K('M'), L('الفهرس والملاحظات', 'Contents and notes', 'الفهرس والملاحظات'))}
      ${row(K('G'), L('روح لصفحة', 'Go to a page', 'انتقل إلى صفحة'))}
      ${row(K('F'), L('خبّي الشرايط أو ورّيها', 'Hide or show the bars', 'أخفِ الأشرطة أو أظهرها'))}
      ${row(K('?'), L('الاختصارات دي', 'These shortcuts', 'هذه الاختصارات'))}
      ${row(K('Esc'), L('اقفل أو ارجع', 'Close or go back', 'أغلق أو ارجع'))}
    </div>
    <h4 class="kb-h">${L('بالماوس', 'With the mouse', 'بالفأرة')}</h4>
    <div class="kb-rows">
      ${row(`<span class="kb-k" dir="ltr">${U.icon('hl')}</span>`, L('اسحب على الكلام: يتظلّل على طول', 'Drag over the words: they are highlighted at once', 'اسحب على النص: يُظلَّل مباشرة'))}
      ${row(`<span class="kb-k" dir="ltr">${U.icon('more')}</span>`, L('كليك يمين على سطر: تفاعل، ظلّل، ملاحظة، «وقفت هنا»', 'Right-click a line: react, highlight, note, “Stopped here”', 'نقرة يمين على سطر: تفاعل، ظلّل، ملاحظة، «توقفت هنا»'))}
    </div>
    <div class="row-btns foot"><button class="btn" data-close>${L('تمام', 'OK', 'حسنًا')}</button></div>`;
    A.V.sheet({ title: L('اختصارات الكيبورد', 'Keyboard shortcuts', 'اختصارات لوحة المفاتيح'), html, cls: 'rd-keys' });
  }

  /* ---------- notes panel ---------- */
  /* «اللي يظهر على الصفحات» (the eye): quick choices, then kinds and people. A sheet at the bottom when the
     phone is upright, a card beside the rail when it is sideways. Changes show on the page at once. */
  function marksPanel(on) {
    if (!st) return;
    const el = st.root.querySelector('#rd-mk');
    if (!el) return;
    st.mk = !!on;
    el.hidden = !on;
    st.root.querySelector('#rd-eye').setAttribute('aria-expanded', String(!!on));
    if (!on) return;
    hideOrient();
    const v = R.marksPref();
    const f = R.marksF();
    const all = [...S.notes.values()].filter((n) => n.b === st.bookId && n.rect && n.by !== S.me);
    const cnt = (fn) => all.filter(fn).length;
    const oink = A.InkO && A.Ink && !st.priv ? A.InkO.all(st.bookId) : []; // the circle's «خط إيدي», a page each
    const pcnt = (u) => cnt((n) => n.by === u) + oink.filter((d) => d.by === u).length;
    const people = [...new Set([...D.memberIds(), ...all.map((n) => n.by), ...oink.map((d) => d.by)])].filter((u) => u !== S.me);
    people.sort((a, b2) => pcnt(b2) - pcnt(a) || D.name(a).localeCompare(D.name(b2)));
    const kOn = (k) => v === 'all' || (v === 'custom' && !f.hk.includes(k));
    const pOn = (u) => v === 'all' || (v === 'custom' && !f.hp.includes(u));
    const KN = { hl: L('تظليلات', 'Highlights', 'تظليلات'), note: L('ملاحظات', 'Notes', 'ملاحظات'), q: L('أسئلة', 'Questions', 'أسئلة'), quote: L('اقتباسات', 'Quotes', 'اقتباسات'), react: L('ردود فعل', 'Reactions', 'ردود فعل'), head: L('عناوين', 'Headings', 'عناوين'), ink: L('خط الحلقة', 'Circle handwriting', 'خط الحلقة'), pic: L('صور', 'Pictures', 'صور') };
    const rxN = [...S.reacts.values()].filter((r) => r.b === st.bookId && r.by !== S.me && r.e).length;
    const picN = A.Pics ? A.Pics.of(st.bookId).filter((p) => p.pl && p.pl.k !== 'book' && !A.Pics.locked(p)).length : 0;
    const hdN = A.Hd ? A.Hd.hand(st.bookId).filter((h) => h.by !== S.me).length : 0;
    const pre = [['all', L('الكل', 'All')], ['mine', L('بتاعي بس', 'Only mine', 'إضافاتي فقط')], ['none', L('صفحة نضيفة', 'Clean page', 'صفحة نظيفة')]];
    el.innerHTML = `<header class="mk-h"><b>${L('اللي يظهر على الصفحات', 'What shows on the pages', 'ما يظهر على الصفحات')}</b><button class="ib sm" data-act="mk-close" aria-label="${L('قفل', 'Close', 'إغلاق')}">${U.icon('close')}</button></header>
      <div class="seg mk-pre">${pre.map(([k, t]) => `<button class="${v === k ? 'on' : ''}" aria-pressed="${v === k}" data-act="mk-pre" data-v="${k}">${t}</button>`).join('')}</div>
      ${v === 'none' ? `<p class="mk-foot">${L('إضافاتك كمان مخفية', 'Your own marks are hidden too', 'إضافاتك مخفية أيضًا')}</p>` : v === 'custom' ? `<p class="mk-foot">${L('إضافاتك بتفضل ظاهرة', 'Your own marks stay', 'إضافاتك تبقى ظاهرة')}</p>` : ''}
      <div class="mk-cols">
        <section><span class="mk-l">${L('النوع', 'Kind', 'النوع')}</span><div class="mk-kinds">${MK_KINDS.filter((k) => (k !== 'ink' || oink.length) && (k !== 'pic' || A.Pics)).map((k) => { const kn = k === 'react' ? rxN : k === 'head' ? hdN : k === 'ink' ? oink.length : k === 'pic' ? picN : cnt((n) => (n.kind || 'hl') === k); return `<button class="chip${kOn(k) ? ' on' : ''}${k === 'ink' ? ' mk-oink' : ''}" aria-pressed="${kOn(k)}" data-act="mk-kind" data-k="${k}">${k === 'react' ? `<i class="mk-sw k-react" aria-hidden="true">${MK_THUMB}</i>` : `<i class="mk-sw k-${k}"></i>`}${KN[k]}${kn ? `<small>${L.num(kn)}</small>` : ''}</button>`; }).join('')}${inkChip()}</div></section>
        ${people.length ? `<section><span class="mk-l">${L('الناس', 'People', 'الأشخاص')}<span class="mk-pl"><button class="lnk sm" data-act="mk-people" data-v="all">${L('كلهم', 'Everyone', 'الجميع')}</button><button class="lnk sm" data-act="mk-people" data-v="none">${L('محدش', 'Nobody', 'لا أحد')}</button></span></span>
          <div class="mk-people">${people.map((u) => `<button class="mk-p${pOn(u) ? '' : ' off'}${pcnt(u) ? '' : ' zero'}" aria-pressed="${pOn(u)}" data-act="mk-person" data-u="${U.esc(u)}">${D.avatar(u, 'sm')}<span dir="auto">${U.esc(D.name(u))}</span>${pcnt(u) ? `<i>${L.num(pcnt(u))}</i>` : ''}</button>`).join('')}</div></section>` : ''}
      </div>
      <button class="mk-ns" data-act="mk-nospoil" aria-pressed="${!!(A.V.noSpoil && A.V.noSpoil())}"><span>${L('من غير حرق', 'No spoilers', 'بلا حرق')}<small>${st.ahead ? `👀 ${st.aheadT || aheadText(st.ahead, 0)}` : L('إضافات الصفحات الجاية مستخبية لحد ما توصل لها', 'Notes ahead stay hidden until you get there', 'إضافات الصفحات القادمة مخفية حتى تصل إليها')}</small></span><i class="sw${A.V.noSpoil && A.V.noSpoil() ? ' on' : ''}"></i></button>
`;
  }
  /* «خط إيدي»: my own ink on the pages on or off (rdInkShow, kept apart from the kinds of others' marks) */
  function inkChip() {
    if (!A.Ink || !A.InkUI) return '';
    const n = A.Ink.pagesOf(st.bookId).length;
    if (!n && st.mode !== 'ink') return '';
    const on = R.showsInk();
    return `<button class="chip mk-ink${on ? ' on' : ''}" aria-pressed="${on}" data-act="mk-ink"><i class="mk-sw k-ink"></i>${U.esc(A.InkUI.name ? A.InkUI.name() : L('خط إيدي', 'My handwriting', 'خط يدي'))}${n ? `<small>${L.num(n)}</small>` : ''}</button>`;
  }
  /* A kind or a person on or off. From «بتاعي بس» or «صفحة نضيفة» everything starts shown again first. */
  function mkToggle(key, id) {
    const v = R.marksPref();
    const f = v === 'custom' ? R.marksF() : { hk: [], hp: [] };
    if (v === 'mine' || v === 'none') {
      // only this one comes on: the rest of its row stays hidden
      if (key === 'hk') f.hk = MK_KINDS.filter((k) => k !== id);
      else f.hp = [...st.root.querySelectorAll('#rd-mk [data-act="mk-person"]')].map((b) => b.dataset.u).filter((u) => u !== id);
    } else f[key] = f[key].includes(id) ? f[key].filter((x) => x !== id) : [...f[key], id];
    mkSave(f);
  }
  function mkPeople(on) {
    const f = R.marksPref() === 'custom' ? R.marksF() : { hk: [], hp: [] };
    f.hp = on ? [] : [...st.root.querySelectorAll('#rd-mk [data-act="mk-person"]')].map((b) => b.dataset.u);
    mkSave(f);
  }
  function mkSave(f) {
    U.store.set('rdMarksF', f);
    // every kind in the panel off is «بتاعي بس» (the kind 'ink' shows only when someone's ink is in this book)
    const shown = [...st.root.querySelectorAll('#rd-mk [data-act="mk-kind"]')].map((b) => b.dataset.k);
    const allOff = f.hk.length >= MK_KINDS.length || (shown.length > 0 && shown.every((k) => f.hk.includes(k)));
    R.setMarks(!f.hk.length && !f.hp.length ? 'all' : allOff ? 'mine' : 'custom', true);
  }

  function togglePanel(force) {
    const was = !!st.panel;
    // beside the page (wide, not a phone held sideways): the page takes the room left, keeping the line read
    const side = sidePanel() && !!st.tops && was !== !!(force == null ? !st.panel : force);
    const a = side && !st.paged ? anchorAt(st.sc.clientWidth / 2, st.sc.clientHeight * 0.33) : null;
    st.panel = force == null ? !st.panel : force;
    st.panelSide = sidePanel(); // beside the page or a sheet: a resize that turns one into the other (st.onResize)
    st.panelAway = false; // opened or closed by hand: a resize no longer brings it back
    const p = st.root.querySelector('#rd-panel');
    p.hidden = !st.panel;
    st.root.querySelector('.rd').classList.toggle('has-panel', st.panel);
    if (sidePanel(1100)) U.store.set('rdPanelPin', !!st.panel); // left open on a wide screen: open again next time
    if (side) {
      if (a) a.ax = st.sc.clientWidth / 2; // the same point of the page in the middle of the room it has now
      relayout(a);
      redrawOverlays(); // «وقفت هنا», its dots and the marks for the new page size
      if (st.fitMode && !st.paged) fitText('refit'); // fitted to the room it has now, as on a resize (same line)
    }
    if (st.panel) {
      hideOffer();
      hideOrient();
      if (st.szOff) st.szOff();
      renderPanel();
    }
  }
  /* Wide screen, not a phone held sideways: the panel sits beside the page (≥900px); ≥1100px it stays open from
     book to book and follows the page */
  const sidePanel = (w = 900) => !!st && !st.land && window.innerWidth >= w;
  /* Upright under 900px the panel is a bottom sheet over the page (CSS .rd-panel) */
  const sheetPanel = () => !!st && !st.land && window.innerWidth < 900;
  /* The panel's card sits between the bars (CSS --rd-tbh / --rd-bbh); the notes tab follows the page; pointing at
     a note card lights its mark */
  function panelWatch() {
    const rd = st.root.querySelector('.rd'), top = rd.querySelector('.rd-top'), bot = rd.querySelector('.rd-bot');
    const pn = rd.querySelector('#rd-panel');
    const sW = st;
    let tH = top.offsetHeight;
    const bars = () => {
      rd.style.setProperty('--rd-tbh', top.offsetTop + top.offsetHeight + 'px');
      rd.style.setProperty('--rd-bbh', Math.max(0, rd.clientHeight - bot.offsetTop) + 'px');
      // (n67 e2e fix) the top bar grows after the first fit (the portion's squares and the 42px tiles, notes67
      // reader r1–r3: 51 → 59px at 1440): pages shown whole fit again to the room left, as on a resize
      const h = top.offsetHeight;
      if (h !== tH && st === sW && tH && h && st.paged && !st.land && st.onResize) st.onResize();
      tH = h;
    };
    if (window.ResizeObserver) {
      st.barsRO = new ResizeObserver(bars);
      for (const el of [rd, top, bot]) st.barsRO.observe(el);
    }
    bars();
    const s0 = st;
    for (const ev of ['wheel', 'touchstart', 'touchmove', 'pointerdown']) pn.addEventListener(ev, () => st === s0 && (st.panelAt = Date.now()), { passive: true });
    // Upright (not beside the page) both panels are bottom sheets: a handle on their header, and a pull down closes
    // them like any sheet (V.swipeToClose): from the header whatever the list's scroll, from the list at its top.
    // Sideways they are cards between the rails, beside the page a column: no pull there.
    const mk = rd.querySelector('#rd-mk');
    const near = (e, el) => e.touches[0].clientY - el.getBoundingClientRect().top < 44; // the handle's strip at the top edge
    if (A.V.swipeToClose) {
      A.V.swipeToClose(pn, { keep: true, on: () => st === s0 && st.panel && sheetPanel(), grip: (e, el) => !!e.target.closest('.rp-head') || near(e, el), close: () => st === s0 && togglePanel(false) });
      A.V.swipeToClose(mk, { keep: true, on: () => st === s0 && st.mk && !st.land, grip: (e, el) => !!e.target.closest('.mk-h') || near(e, el), close: () => st === s0 && marksPanel(false) });
    }
    // n68 idea 16: a card holding the reaction button is a div acting as a button: Enter and Space press it
    pn.addEventListener('keydown', (e) => {
      if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.matches('.rp-item[role="button"]')) return;
      e.preventDefault();
      e.target.click();
    });
    pn.addEventListener('pointerover', (e) => {
      if (st !== s0 || e.pointerType !== 'mouse' || !sidePanel(1100)) return;
      const it = e.target.closest('.rp-item[data-nid]');
      if (!it || (e.relatedTarget && it.contains(e.relatedTarget))) return;
      if (st.root.querySelector(`#rd-pages [data-nid="${CSS.escape(it.dataset.nid)}"]`)) flash(it.dataset.nid);
    });
  }
  /* The pointer is in the panel (a mouse: :hover), or a finger touched it or a wheel turned it in the last 2 s */
  const panelHeld = (el) => (window.matchMedia('(hover: hover)').matches && el.matches(':hover')) || Date.now() - (st.panelAt || 0) < 2000;
  /* ≥1100px: the notes of the page being read are lit, and scrolled to (the next page with notes when this one has
     none), never while the pointer or a finger is in the panel */
  function panelFollow() {
    const el = st.root.querySelector('#rd-panel');
    if (!el || el.hidden || st.ptab !== 'notes' || !sidePanel(1100)) return;
    // «صفحتين»: the notes of both pages on screen are lit, the page being read first (renderPanel's order)
    if ((el.dataset.ord || '') !== panelOrd()) return renderPanel();
    const scr = onScreen();
    const list = el.querySelector('.rp-list');
    let first = null, next = null;
    for (const it of el.querySelectorAll('.rp-item[data-nid]')) {
      const p = +it.dataset.p, on = scr.includes(p);
      it.classList.toggle('cur', on);
      if (on && !first) first = it;
      if (p > st.cur && !next) next = it;
    }
    const to = first || next;
    if (!to || !list || panelHeld(el)) return;
    const d = to.getBoundingClientRect().top - list.getBoundingClientRect().top - 8;
    if (Math.abs(d) > 2) list.scrollTo({ top: list.scrollTop + d, behavior: reduced() ? 'auto' : 'smooth' });
  }
  /* The book's panel: «الفهرس» (heads.js), «علاماتي» and «الملاحظات». */
  R.showContents = async () => {
    if (!st) return;
    if (A.Use) A.Use.hit('toc.open');
    st.ptab = 'toc';
    U.store.set('rdPtab', 'toc');
    if (!st.panel) togglePanel(true);
    else renderPanel();
    if (!st.book.toc && !st.toc) {
      // the file's own contents, once
      const s0 = st;
      await tocList();
      if (st === s0 && st.panel && st.ptab === 'toc') renderPanel();
    }
  };
  // «الصور» in the reader: while the book has pictures, or I may add one
  const picsOn = () => !!(A.Pics && st && (A.Pics.n(st.bookId) || A.Pics.canAdd(st.bookId)));
  R.panel = () => st && st.panel && renderPanel(); // pics.js: a chip or «اعرض الكل» in the panel's «الصور»
  R.panelAway = () => st && st.panel && window.innerWidth < 900 && togglePanel(false); // a jump from it, as «hd-go»
  function renderPanel() {
    const el = st.root.querySelector('#rd-panel');
    if (!el || el.hidden) return;
    const b = st.book;
    const keep = el.querySelector('.rp-list'), keepTop = keep ? keep.scrollTop : 0, keepTab = el.dataset.tab; // beside the page: a re-draw keeps the list where it was
    delete el.dataset.tab;
    delete el.dataset.w;
    // «الصور» (R3): while this page is inside some picture's place, the pictures covering it
    const pics = A.Pics ? A.Pics.covering(st.bookId, st.cur) : [];
    st.picsKey = pics.map((p) => p.id).join();
    const tabs = (A.Hd ? ['toc', 'bm', 'notes'] : ['bm', 'notes']).concat(pics.length || picsOn() ? ['pics'] : []);
    if (!tabs.includes(st.ptab)) st.ptab = tabs.includes(U.store.get('rdPtab', '')) ? U.store.get('rdPtab', '') : 'notes';
    const mk = (S.priv && S.priv.marks && S.priv.marks[st.bookId]) || {};
    const marks = Object.keys(mk).filter((k) => mk[k]).map(Number).sort((a, b2) => a - b2);
    const TT = { toc: [U.icon('list'), L('الفهرس', 'Contents')], bm: [U.icon('bookmark'), L('علاماتي', 'Bookmarks', 'علاماتي')], notes: [U.icon('note'), L('الملاحظات', 'Notes', 'الملاحظات')], pics: [U.icon('image'), L('الصور', 'Pictures', 'الصور')] };
    const head = `<div class="rp-head"><div class="rp-tabs" role="tablist">${tabs.map((k) => `<button role="tab" class="${st.ptab === k ? 'on' : ''}" aria-selected="${st.ptab === k}" aria-label="${TT[k][1]}" title="${TT[k][1]}" data-act="ptab" data-tab="${k}">${TT[k][0]}<span>${TT[k][1]}</span>${k === 'bm' && marks.length ? `<small>${L.num(marks.length)}</small>` : k === 'pics' && pics.length ? `<small>${L.num(pics.length)}</small>` : ''}</button>`).join('')}</div><button class="ib" data-act="panel" aria-label="${L('قفل', 'Close', 'إغلاق')}">${U.icon('close')}</button></div>`;
    if (st.ptab === 'pics') {
      // this page's pictures on top, then all the book's (the book page's «الصور»: chips, search, chapter › portion),
      // so a picture from three chapters back is a tap away; the list keeps its place when the panel is drawn again
      const add = A.Pics.canAdd(st.bookId) ? L('ضيف صورة للصفحة دي', 'Add a picture for this page', 'أضف صورة لهذه الصفحة') : '';
      const plus = st.land && add ? `<button class="ib rp-pic-add" data-act="rp-pic-add" aria-label="${add}" title="${add}">${U.icon('plus')}</button>` : '';
      const here = pics.length ? `<p class="rp-sub muted">${L(`صور بتغطي ص ${L.num(st.cur)}`, `Pictures covering p. ${st.cur}`, `صور تغطي ص ${L.num(st.cur)}`)}</p>` : '';
      el.innerHTML = `${head}<div class="rp-list rp-allpics">${plus ? `<div class="rp-pic-head">${here}${plus}</div>` : here}
        ${pics.length ? `<div class="rp-pics">${pics.map((p) => A.Pics.rowHtml(p, st.land)).join('')}</div><h3 class="rp-allh">${L('كل صور الكتاب', "All the book's pictures", 'كل صور الكتاب')}</h3>` : ''}${A.Pics.tabHtml(st.bookId, { noAdd: true })}</div>
        ${!st.land && add ? `<div class="rp-foot"><button class="btn ghost" data-act="rp-pic-add">${U.icon('plus')}${add}</button></div>` : ''}`;
      A.Pics.mount(el);
      if (keepTab === 'pics') el.querySelector('.rp-list').scrollTop = keepTop;
      el.dataset.tab = 'pics';
      return;
    }
    if (st.ptab === 'toc') {
      const list = A.Hd.list(st.bookId);
      let cur = { p: st.cur, y: 1 };
      if (!st.paged && st.tops) {
        const a = anchorAt(st.sc.clientWidth / 2, st.sc.clientHeight * 0.3);
        if (a && a.p) cur = { p: a.p, y: U.clamp(a.fy, 0, 1) };
      }
      el.innerHTML = `${head}${list.length > 12 ? A.Hd.findBox() : ''}<div class="rp-list hd-rows">${list.length ? A.Hd.rowsHtml(st.bookId, cur) : `<div class="empty sm"><span class="star8 faint"></span><p>${A.Hd.emptyText('reader')}</p></div>`}</div>
        ${A.Hd.canAdd(st.bookId) ? `<div class="rp-foot"><button class="btn ghost" data-act="hd-add">${U.icon('plus')}${L('حط عنوان', 'Add a heading', 'أضف عنوانًا')}</button></div>` : ''}`;
      const on = el.querySelector('.hd-row.on');
      if (on) setTimeout(() => on.scrollIntoView({ block: 'center' }), 40);
      return;
    }
    if (st.ptab === 'bm') {
      el.innerHTML = `${head}<div class="rp-list">${marks.length ? `<div class="rp-bms">${marks
        .map((p) => `<div class="rp-bm"><button class="rp-bm-go" data-act="pgo" data-p="${p}"><b>${L('ص', 'p.')} ${L.num(p)}</b>${mk[p] && mk[p].t ? `<span dir="auto">${U.esc(mk[p].t)}</span>` : ''}</button>
          <button class="ib sm" data-act="bm-name" data-p="${p}" aria-label="${L('سمّيها', 'Name it', 'سمّها')}">${U.icon('edit')}</button><button class="ib sm" data-act="bm-del" data-p="${p}" aria-label="${L('شيلها', 'Remove', 'أزلها')}">${U.icon('trash')}</button></div>`)
        .join('')}</div>` : `<div class="empty sm"><span class="star8 faint"></span><p>${L('مفيش علامات لسه. علّم الصفحة من 🔖 فوق.', 'No bookmarks yet. Mark a page with 🔖 at the top.', 'لا علامات بعد. علّم الصفحة من 🔖 في الأعلى.')}</p></div>`}</div>`;
      return;
    }
    const w = panelWird();
    el.dataset.w = panelWirdKey(w);
    let list = [...S.notes.values()].filter((n) => n.b === st.bookId && n.kind !== 'take');
    const priv = S.priv && S.priv.notes ? Object.entries(S.priv.notes).filter(([, n]) => n && n.b === st.bookId).map(([id, n]) => Object.assign({ id, priv: true, by: S.me }, n)) : [];
    list = list.concat(priv);
    // brought in from a backup: on the page (notesOn), so in the list too (notes67 bug climb)
    if (S.myNotes) for (const n of S.myNotes.values()) if (n.b === st.bookId && n.page >= 1 && n.kind !== 'arch' && n.kind !== 'take') list.push(Object.assign({ by: S.me }, n, { priv: true, my: true }));
    const locked = list.filter((n) => A.V.isSpoiler && A.V.isSpoiler(n)).length;
    if (locked) list = list.filter((n) => !A.V.isSpoiler(n));
    const f = st.filter;
    const both = st.spread && st.both ? onScreen() : []; // «صفحتين»: the facing page's notes stay in the list too
    if (f === 'wird' && w) list = list.filter((n) => (n.page >= w.from && n.page <= w.to) || both.includes(n.page));
    if (f === 'mine') list = list.filter((n) => n.by === S.me);
    if (f === 'q') list = list.filter((n) => n.kind === 'q');
    // «صفحتين» with both pages in view: the page being read first, its facing page right after (R.pagesOnScreen)
    const scr = st.spread && st.both ? onScreen() : [];
    const ord = (n) => (scr.length > 1 && n.page === st.cur ? Math.min(...scr) - 0.5 : n.page);
    list.sort((a, b2) => ord(a) - ord(b2) || String(a.at).localeCompare(String(b2.at)));
    const chip = (id, label) => `<button class="chip${f === id ? ' on' : ''}" data-act="pfilter" data-f="${id}">${label}</button>`;
    el.innerHTML = `${head}
      <div class="chips">${w ? chip('wird', panelWirdLabel(w)) : ''}${chip('all', L('الكل', 'All'))}${chip('mine', L('بتوعي', 'Mine', 'ملاحظاتي'))}${chip('q', L('أسئلة', 'Questions'))}</div>
      ${locked ? `<p class="rp-locked">👀 ${aheadText(locked, 0)}</p>` : ''}
      <div class="rp-list">${list.length ? list.map(noteRow).join('') : `<div class="empty sm"><span class="star8 faint"></span><p>${L('مفيش ملاحظات هنا لسه', 'No notes here yet', 'لا توجد ملاحظات هنا بعد')}</p></div>`}</div>`;
    A.Selection.previews(el);
    if (!sidePanel(1100)) return;
    if (keepTab === 'notes:' + f) el.querySelector('.rp-list').scrollTop = keepTop;
    el.dataset.tab = 'notes:' + f;
    el.dataset.ord = panelOrd();
    panelFollow();
  }
  const panelWirdLabel = (w) => L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`);
  /* the page moved into another portion: on the portion's filter the list is drawn again; on another filter the chip's
     words change in place (no chip yet or none now: drawn again, keeping the list's scroll) */
  function panelWirdMoved() {
    const el = st.root.querySelector('#rd-panel');
    if (!el) return;
    const w = panelWird();
    const c = el.querySelector('.chips [data-f="wird"]');
    if (st.filter !== 'wird' && w && c) {
      c.textContent = panelWirdLabel(w);
      el.dataset.w = panelWirdKey(w);
      panelFollow();
      return;
    }
    const keep = st.filter !== 'wird' && el.querySelector('.rp-list');
    const top = keep ? keep.scrollTop : 0;
    renderPanel();
    // beside the page at ≥1100px renderPanel's page-follow puts the list on this page: kept only under that (notes67 bug
    // climb r7)
    const list = keep && !sidePanel(1100) && el.querySelector('.rp-list');
    if (list && top) list.scrollTop = top;
  }
  /* renderPanel keeping the list's scroll on the same tab (a page turn that changes the pictures covering the page,
     notes67 bug climb r7: at 900–1099px it went back to the top); at ≥1100px the page-follow places it */
  function renderPanelKeep() {
    const old = st.root.querySelector('#rd-panel .rp-list');
    const top = old ? old.scrollTop : 0;
    const tab = st.ptab;
    renderPanel();
    const list = top && st.ptab === tab && !sidePanel(1100) && st.root.querySelector('#rd-panel .rp-list');
    if (list) list.scrollTop = top;
  }
  /* the portion the notes panel's «الورد N» is for: the one holding the page being read, else mine */
  const panelWird = () => G.wirds(st.book).find((x) => st.cur >= x.from && st.cur <= x.to) || G.myCurrent(st.book);
  const panelWirdKey = (w = panelWird()) => (w ? String(w.id || w.n) : '');
  /* the order the notes panel was drawn in: in a spread with both pages in view it puts the page being read first */
  const panelOrd = () => (st.spread && st.both && onScreen().length > 1 ? st.cur + ':' + onScreen().join() : '');
  function noteRow(n) {
    const likes = n.likes ? Object.values(n.likes).filter(Boolean).length : 0;
    const rc = n.replies ? Object.values(n.replies).filter(Boolean).length : 0;
    // n68 idea 16: the circle's notes carry the reaction button itself (none on mine until someone reacts: rxPill's
    // rule); the card is then a div acting as a button, since a button can't hold another one
    const can = !n.priv && !n.my && R.panelRx() && !!A.V.rxPill;
    const rx = can ? A.V.rxPill('note', n.id, { cls: 'sm' }) : '';
    if (can) return `<div class="rp-item rp-rx" role="button" tabindex="0" data-act="pgo" data-p="${n.page}" data-nid="${U.esc(n.id)}" data-k="${U.esc(n.kind || 'hl')}">
      <span class="rp-meta">${D.avatar(n.by, 'xs')}<b>${U.esc(D.name(n.by))}</b><span class="kind k-${U.esc(n.kind)}">${A.V.kindLabel(n.kind)}</span><span class="pgn">${L('ص', 'p.')} ${A.Selection.label(n)}</span></span>
      ${n.crop ? `<img class="rp-crop" src="${U.esc(n.crop)}" alt="">` : ''}
      ${n.text ? `<span class="rp-text" dir="auto">${U.esc(n.text)}</span>` : ''}
      ${rx || rc ? `<span class="rp-stats">${rx}${rc ? `<span class="rp-rc">${U.icon('chat')}${L.num(rc)}</span>` : ''}</span>` : ''}
    </div>`;
    return `<button class="rp-item" data-act="pgo" data-p="${n.page}" data-nid="${U.esc(n.id)}" data-k="${U.esc(n.kind || 'hl')}">
      <span class="rp-meta">${D.avatar(n.by, 'xs')}<b>${U.esc(D.name(n.by))}</b><span class="kind k-${U.esc(n.kind)}">${A.V.kindLabel(n.kind)}</span>${n.priv ? `<span class="kind">${U.icon('lock')}</span>` : ''}<span class="pgn">${L('ص', 'p.')} ${A.Selection.label(n)}</span></span>
      ${n.crop ? `<img class="rp-crop" src="${U.esc(n.crop)}" alt="">` : A.Selection.preview(n,'rp-crop')}
      ${n.text ? `<span class="rp-text" dir="auto">${U.esc(n.text)}</span>` : ''}
      ${likes || rc ? `<span class="rp-stats">${likes ? likeGlyph(n) + L.num(likes) : ''} ${rc ? U.icon('chat') + L.num(rc) : ''}</span>` : ''}
    </button>`;
  }
  /* notes67 reader r1: the likes as the note's sheet draws them (rx.js rxPill): the emoji used, most used first (up to
     3); plain likes a grey 👍. The count beside it is the same as before. */
  function likeGlyph(n) {
    const rx = n.rx || {}, lk = n.likes || {}, cnt = {};
    for (const u of Object.keys(lk)) if (lk[u]) cnt[rx[u] || '👍'] = (cnt[rx[u] || '👍'] || 0) + 1;
    const top = Object.entries(cnt).sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 3);
    if (!top.length || (top.length === 1 && top[0] === '👍')) return '<span class="rxp-me off" aria-hidden="true">👍</span>';
    return `<span class="rxp-top" aria-hidden="true">${top.map((e) => `<i>${U.esc(e)}</i>`).join('')}</span>`;
  }

  /* ⋯ glyphs of their own (reader-r4-2: three rows shared the scroll and two the calendar): «شيل من المقروء» a tick
     with an undo hook, the book's start a flag, its end a chequered flag, a portion ending here an arrow down to a
     bar, a portion running on to here an arrow across to a bar (in the reading direction). */
  const MENU_G = {
    untick: '<path d="m4 8 2.8 2.8L12.5 5"/><path d="M8.5 19.5h7a4 4 0 0 0 0-8H13"/><path d="m11 17-2.5 2.5L11 22"/>',
    bstart: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
    bend: '<path d="M5 21V4"/><path d="M5 4h14v9H5"/><path d="M5 8.5h14M9.7 4v9M14.3 4v9"/>',
    wend: '<path d="M12 3.5v11"/><path d="m7.5 10 4.5 4.5 4.5-4.5"/><path d="M5 19.5h14"/>',
    wext: '<path d="M3.5 12h12"/><path d="m11 7.5 4.5 4.5-4.5 4.5"/><path d="M20 5v14"/>',
  };
  const menuIcon = (it) => (MENU_G[it.ic] ? `<svg class="ic${it.ic === 'wext' ? ' flip-rtl' : ''}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${MENU_G[it.ic]}</svg>` : U.icon(it.ic));

  /* ⋯: the commands in four short groups (reading, this portion, the book, the view), then one row that opens
     «حجم الكلام وشكل الصفحة» (reader-r3-3: the size and colour rows were here too, a copy of that sheet). */
  function moreMenu() {
    if (A.Use) A.Use.hit('rd.menu');
    const b = st.book;
    const marks = (S.priv && S.priv.marks && S.priv.marks[st.bookId]) || {};
    const marked = !!marks[st.cur];
    const hid = R.hiddenHere().length;
    // a plan's edges (where a portion or the book starts or ends): a pale neutral icon tile, so they read as plan edits
    const bnd = (it) => Object.assign({}, it, { cls: ((it.cls || '') + ' rdm-bnd').trim() });
    /* notes67 reader r3: the everyday rows first. The 4 tiles → «مجلس الكتاب», «ابعت نسخة» → «العرض» → «الورد ده»
       (the planner rows) → «الكتاب» → «شيل من المقروء» last in red → «اختصارات الكيبورد» (a mouse only) at the end of
       the commands; the look row stays the sheet's last. Rows and groups moved only: each keeps its look and action. */
    const groups = [
      // the first group has no heading: «القراية» only repeated the sheet's title «اختيارات القراية» (reader-r4-4)
      ['', [
        { ic: 'list', t: L('الفهرس', 'Contents'), fn: () => R.showContents() },
        { ic: 'bookmark', t: marked ? L('شيل علامة الصفحة', 'Remove the bookmark', 'أزل علامة الصفحة') : L('علّم الصفحة', 'Bookmark page', 'علّم الصفحة'), fn: () => (A.Use && A.Use.hit('rd.bm'), A.V.toggleMark(st.bookId, st.cur)) },
        A.Pics && A.Pics.canAdd(st.bookId) ? { ic: 'camera', cls: 'rd-pic-add', t: L('ضيف صورة', 'Add picture', 'أضف صورة'), fn: () => A.Pics.addSheet(st.bookId, { k: 'p', from: st.cur, to: st.cur }) } : null,
        st.focus ? { ic: 'clock', cls: 'rdm-gold', t: L('خلّص قعدة التركيز', 'End the focus session', 'أنهِ جلسة التركيز'), fn: () => focusEnd(false) } : { ic: 'clock', cls: 'rdm-gold', t: L('قعدة تركيز', 'Focus session', 'جلسة تركيز'), fn: focusSheet },
        hid ? { ic: 'eye', t: L(`رجّع الملاحظات اللي خبّيتها (${L.num(hid)})`, `Show the notes you hid (${hid})`, `أظهر الملاحظات التي أخفيتها (${L.num(hid)})`), fn: () => { const ids = R.hiddenHere(); D.privUpdate((cur) => { const h = Object.assign({}, cur.hidden); for (const id of ids) delete h[id]; return Object.assign(cur, { hidden: h }); }); } } : null,
      ]],
      // the book's everyday rows, under the tiles (from «الكتاب»)
      ['', [
        // «المجلس» on this book, the new message tagged with the page on screen
        st.priv ? null : { ic: 'chat', t: L('مجلس الكتاب', 'The book’s Majlis', 'مجلس الكتاب'), fn: () => { const p = st.cur; if (A.Use) A.Use.hit('rd.majlis'); R.close(); A.V.openMajlis(b.id, { p }); } },
        A.V.exportSheet ? { ic: 'share', t: L('ابعت نسخة', 'Send a copy', 'أرسل نسخة'), fn: () => A.V.exportSheet({ b: b.id, send: true }) } : null,
      ]],
      [L('العرض', 'View', 'العرض'), [
        /* notes67 reader r4: the reading ways as one segmented bar «تمرير / صفحة صفحة / صفحتين» with the one on now
           chosen (it was two rows of the ways not on, with no mark of which is). The same ways as before (where
           «صفحتين» is offered: all three, else «تمرير / صفحة صفحة»); a tap on another runs the same command as its row
           did; the chosen one is only the mark. */
        {
          seg: (spreadOk() ? WAYS : ['scroll', 'paged']).map((k) => ({
            k,
            on: spreadOk() ? k === st.way : (k === 'paged') === !!st.pagedPref,
            t: { scroll: L('تمرير', 'Scroll', 'تمرير'), paged: L('صفحة صفحة', 'Page by page', 'صفحة صفحة'), spread: L('صفحتين', 'Two pages', 'صفحتان') }[k],
            fn: spreadOk() ? () => setWay(k) : () => setPaged(k === 'paged'),
          })),
        },
        ...(spreadOk() && st.spreadPref ? [{ ic: 'swap', t: L('بدّل ترتيب الصفحتين', 'Shift the page pairs', 'بدّل ترتيب الصفحتين'), fn: flipPairs }] : []),
        st.paged && !narrow() ? { ic: 'book', t: R.bookPref() ? L('شكل عادي للصفحة', 'Plain page') : L('شكل الكتاب', 'Book look'), fn: () => R.setBookLook(!R.bookPref()) } : null,
        A.Sys && A.Sys.canOrient() ? (isLand() ? { ic: 'swap', t: L('اقلب بالطول', 'Turn upright'), fn: () => orientTo('portrait') } : { ic: 'swap', t: L('اقلب بالعرض', 'Turn sideways'), fn: () => orientTo('landscape') }) : null,
        st.oriented ? { ic: 'swap', t: L('لف مع الموبايل', 'Follow the phone', 'اتبع اتجاه الهاتف'), fn: () => orientTo('auto') } : null,
        st.land ? { ic: 'swap', t: R.toolsSide() === 'left' ? L('انقل الأدوات لليمين', 'Move the tools to the right', 'انقل الأدوات إلى اليمين') : L('انقل الأدوات للشمال', 'Move the tools to the left', 'انقل الأدوات إلى اليسار'), fn: () => R.setToolsSide(R.toolsSide() === 'left' ? 'right' : 'left') } : null,
      ]],
      [L('الورد ده', 'This portion', 'هذا الورد'), [
        ...boundItems().map(bnd),
      ]],
      [L('الكتاب', 'The book', 'الكتاب'), [
        ...rangeItems().map(bnd),
        // a missing, blurry or upside-down page: tell whoever added the book (asks.js)
        !st.priv && A.Asks && A.Asks.canAskPage(b) ? { ic: 'flag', cls: 'rd-ask-page', t: L('الصفحة دي فيها مشكلة', 'Something’s wrong with this page', 'في هذه الصفحة مشكلة'), fn: () => A.Asks.sheet('page', { b: b.id, p: st.cur }) } : null,
        S.sample ? { ic: 'claude', t: L('اسأل Claude عن الصفحة دي', 'Ask Claude about this page', 'اسأل Claude عن هذه الصفحة'), fn: () => A.V.askPage(st.bookId, st.cur) } : null,
      ]],
      // takes reading away: last, alone, in red
      ['', [
        st.counted.size || (D.prog(st.bookId) || {}).seen ? { ic: 'untick', cls: 'rdm-rub', t: L('شيل من المقروء', 'Remove from pages read', 'أزل من المقروء'), fn: uncountSheet } : null,
      ], 'rdm-end'],
      // a mouse only (fine()), as before; at the end of the commands
      ['', [
        fine() ? { ic: 'question', kb: true, t: L('اختصارات الكيبورد', 'Keyboard shortcuts', 'اختصارات لوحة المفاتيح'), fn: keysCard } : null,
      ], 'rdm-kbg'],
    ];
    const items = [];
    const row = (it) => (it.seg ? waySeg(it.seg) : rowMi(it));
    const waySeg = (ws) =>
      `<div class="rdm-wayseg${ws.length > 2 ? ' three' : ''}" role="radiogroup" aria-label="${L('العرض', 'View', 'العرض')}">${ws
        .map((w) => `<button type="button" role="radio" aria-checked="${w.on}" class="mi${w.on ? ' on' : ''}"${w.on ? '' : ` data-i="${items.push(w) - 1}"`}>${A.V.wayGlyph(w.k)}<b>${w.t}</b></button>`)
        .join('')}</div>`;
    const rowMi = (it) => `<button class="mi${it.cls ? ' ' + it.cls : ''}" data-i="${items.push(it) - 1}">${menuIcon(it)}<span>${it.t}</span></button>`;
    const cmds = groups
      .map(([t, list, gc], gi) => {
        list = list.filter(Boolean);
        if (!list.length) return '';
        // notes67 reader r1: the first group's commands are one row of equal edged tiles (icon over its words, the open
        // dock's tiles); (r3: the keyboard row moved to the end of the commands)
        if (gi === 0) return `<section class="rdm-g rdm-first"><div class="menu rdm-tiles">${list.map(row).join('')}</div></section>`;
        // n68 idea 19: a plan's edges (the portion ends / runs on here, the book starts / ends here) two side by side as
        // equal edged tiles, the group's other rows full width under them
        const pairs = list.filter((it) => (it.cls || '').split(' ').includes('rdm-bnd')).length >= 2;
        return `<section class="rdm-g${gc ? ' ' + gc : ''}">${t ? `<h4>${t}</h4>` : ''}<div class="menu${gc === 'rdm-kbg' ? ' rdm-kb' : ''}${pairs ? ' rdm-pairs' : ''}">${list.map(row).join('')}</div></section>`;
      })
      .join('');
    // the page's look: one row to its own sheet (the dock's «أأ» opens the same), every way the phone is held
    const lookAt = items.push({ fn: lookSheet }) - 1;
    const html = cmds + `<section class="rdm-g rdm-lkg"><div class="menu"><button class="mi rdm-go" data-i="${lookAt}">${U.icon('sliders')}<span>${L('حجم الكلام وشكل الصفحة', 'Text size and page look', 'حجم النص وشكل الصفحة')}</span>${U.icon('fwd', 'flip-rtl')}</button></div></section>`;
    A.V.sheet({
      title: L('اختيارات القراية', 'Reading options', 'خيارات القراءة'),
      html,
      cls: 'menu-sheet rd-more',
      onMount: (body, api) =>
        body.addEventListener('click', (e) => {
          if (lookClick(e, body)) return;
          const it = e.target.closest('[data-i]');
          if (!it) return;
          api.close();
          items[+it.dataset.i].fn();
        }),
    });
  }
  /* A tap in the look rows (the ⋯ sheet, the «حجم الكلام» sheet): the change shows on the page behind, the sheet
     stays. true when it was one of them. */
  function lookClick(e, body) {
    const lk = e.target.closest('[data-lk]');
    if (!lk || !st) return false;
    const v = lk.dataset.lk;
    if (A.Use && /^(zin|zout|fit|text|wpage|wtext)$/.test(v)) A.Use.hit('rd.zoom'); // usage.js (a view or colour: setWay / setTheme)
    if (v === 'zin') setZoom(st.zoom * 1.15);
    else if (v === 'zout') setZoom(st.zoom / 1.15);
    else if (v === 'fit') wideOn() ? fitText('user') : setZoom(baseZoom());
    else if (v === 'text') fitText('user');
    else if (v === 'wpage' || v === 'wtext') wideFit(v === 'wpage');
    else if (v === 'scroll' || v === 'paged') setPaged(v === 'paged');
    else if (v === 'spread') setWay('spread');
    else setTheme(v);
    const box = body.querySelector('.rdm-look');
    if (box) {
      const again = () => body.contains(box) && ((box.innerHTML = lookHtml(box.dataset.full === '1')), box.focus({ preventScroll: true }));
      // the tapped button is gone: keep the focus in the sheet (Escape and the back button still close it)
      again();
      if (v === 'text' || v === 'scroll' || v === 'paged' || v === 'spread' || v === 'wpage' || v === 'wtext' || (v === 'fit' && wideOn())) setTimeout(again, 400);
    }
    return true;
  }
  /* «حجم الكلام» in the dock: the page's look in one tap — the letters' size, «على قد الكلام», the page colour and
     how the pages go. The same rows as the top of ⋯. */
  function lookSheet() {
    if (!st) return;
    if (A.Use) A.Use.hit('rd.look');
    if (st.mode !== 'none') setMode(st.mode);
    A.V.sheet({
      title: L('حجم الكلام وشكل الصفحة', 'Text size and page look', 'حجم النص وشكل الصفحة'),
      html: `<div class="rdm-look" data-full="1" tabindex="-1" autofocus>${lookHtml(true)}</div>`,
      cls: 'menu-sheet rd-more rd-lk',
      onMount: (body) => body.addEventListener('click', (e) => lookClick(e, body)),
    });
  }
  /* The look rows: أ− size أ+ (the size in the middle goes back to the page width / the whole page), «على قد
     الكلام» (the printed margins cropped) and three page colours; full (the dock's sheet): how the pages go too. */
  function lookHtml(full) {
    const tb = st.tb;
    const textZ = tb && textZoom(tb);
    // page by page cuts to the words upright on a phone even when the margins are thin; sideways the words are at
    // the screen's width already (the choice there is the screen's width or the book look, below)
    // a laptop or a tablet, scrolling: «الصفحة كلها» / «كبّر الكلام» in place of «على قد الكلام»
    const wide = wideOn();
    // «صفحتين»: the words across, of one page upright on a phone, of both pages sideways
    // (a wide screen: «الصفحتين كلهم / كبّر الكلام», two tiles as scrolling has)
    const spw = spWide();
    const canText = st.spreadPref ? !spw && !!spreadTextZoom() : !wide && !!tb && !st.land && (st.pagedPref ? narrow() : !!textZ);
    const atText = st.fitMode && canText;
    const atFit = !wide && !st.fitMode && Math.abs(st.zoom - baseZoom()) < 0.01;
    const sw =[['day', L('نهار', 'Day', 'نهار')], ['sepia', L('سيبيا', 'Sepia', 'سيبيا')], ['night', L('ليل', 'Night', 'ليل')]];
    const fitT = st.spreadPref ? L('الصفحتين كلهم', 'Both pages whole', 'الصفحتان كاملتان') : st.pagedPref ? L('الصفحة كلها', 'Whole page', 'الصفحة كاملة') : wide ? (st.fitMode && st.wpage ? L('الصفحة كلها', 'Whole page', 'الصفحة كاملة') : L('كبّر الكلام', 'Larger text', 'كبّر الكلام')) : L('ملء العرض', 'Fit width');
    const wideRow = !(wide || spw) ? '' : `<div class="rdm-ways rdm-wfit" role="radiogroup" aria-label="${L('حجم الكلام', 'Text size', 'حجم النص')}">${(spw ? [
      ['wpage', L('الصفحتين كلهم', 'Both pages whole', 'الصفحتان كاملتان'), L('الصفحتين على قد الشاشة', 'Both pages fit the screen', 'الصفحتان بقدر الشاشة')],
      ['wtext', L('كبّر الكلام', 'Larger text', 'كبّر الكلام'), L('كلام الصفحتين بعرض الشاشة', "Both pages' words across the screen", 'نص الصفحتين بعرض الشاشة')],
    ] : [
      ['wpage', L('الصفحة كلها', 'Whole page', 'الصفحة كاملة'), L('الصفحة على قد الشاشة', 'The page fits the screen', 'الصفحة بقدر الشاشة')],
      ['wtext', L('كبّر الكلام', 'Larger text', 'كبّر الكلام'), L('الكلام بحجم مريح، والصفحة تنزل', 'Comfortable letters, the page scrolls', 'النص بحجم مريح، والصفحة تنزل')],
    ]).map(([k, t, s]) => {
      const on = spw ? (k === 'wpage' ? !!st.paged : !!st.fitMode && !st.paged) : !!st.fitMode && (k === 'wpage') === !!st.wpage;
      return `<button type="button" role="radio" aria-checked="${on}" class="${on ? 'on' : ''}" data-lk="${k}"><b>${t}</b><small>${s}</small></button>`;
    }).join('')}</div>`;
    // how the pages go, as tiles that say what each does
    // a screen wider than tall: a third tile «صفحتين» (the open book), each tile with a small picture over its name
    const three = spreadOk();
    // one set of names on every screen, upright and sideways (owner, 2026-11-29): «تمرير / صفحة صفحة / صفحتين»
    const ways = [['scroll', L('تمرير', 'Scroll', 'تمرير')], ['paged', L('صفحة صفحة', 'Page by page', 'صفحة صفحة')]];
    if (three) ways.push(['spread', L('صفحتين', 'Two pages', 'صفحتان')]);
    const pagesRow = `<div class="rdm-ways${three ? ' three' : ''}" role="radiogroup" aria-label="${L('الصفحات', 'Pages', 'الصفحات')}">${ways.map(([k, t]) => {
      const on = three ? k === st.way : (k === 'paged') === !!st.pagedPref;
      return `<button type="button" role="radio" aria-checked="${on}" class="${on ? 'on' : ''}" data-lk="${k}">${A.V.wayGlyph(k)}<b>${t}</b></button>`;
    }).join('')}</div>`;
    return `<div class="rdm-row"><span class="rdm-l">${L('حجم الكلام', 'Text size', 'حجم النص')}</span>
        <div class="rdm-zoom"><button type="button" class="rdm-a" data-lk="zout" aria-label="${L('صغّر الكلام', 'Smaller text', 'صغّر النص')}"><span class="az s">${L('أ', 'A', 'أ')}</span><i>−</i></button><button type="button" class="rdm-pct${atFit ? ' on' : ''}" data-lk="fit" data-v="fit" aria-label="${fitT}"><b>${zoomText()}</b><small>${atText ? L('على قد الكلام', 'Fit the text', 'على قدر النص') : fitT}</small></button><button type="button" class="rdm-a" data-lk="zin" aria-label="${L('كبّر الكلام', 'Bigger text', 'كبّر النص')}"><span class="az">${L('أ', 'A', 'أ')}</span><i>+</i></button></div></div>
      ${canText ? `<button type="button" class="rdm-text${atText ? ' on' : ''}" data-lk="text" aria-pressed="${!!atText}">${U.icon('fit')}<span>${L('على قد الكلام', 'Fit the text', 'على قدر النص')}<small>${!st.spreadPref ? L('بعرض الشاشة من غير الهوامش', 'Screen width without margins', 'بعرض الشاشة دون الهوامش') : st.land && !st.spOne ? L('كلام الصفحتين بعرض الشاشة', "Both pages' words across the screen", 'نص الصفحتين بعرض الشاشة') : L('صفحة واحدة بعرض الشاشة', 'One page across the screen', 'صفحة واحدة بعرض الشاشة')}</small></span></button>` : ''}
      ${wideRow}
      ${full ? pagesRow : ''}
      <div class="rdm-row"><span class="rdm-l">${L('لون الصفحة', 'Page colour', 'لون الصفحة')}</span>
        <div class="rdm-th" role="radiogroup">${sw.map(([k, t]) => `<button type="button" role="radio" class="th-${k}${st.theme === k ? ' on' : ''}" aria-checked="${st.theme === k}" data-lk="${k}" data-act="theme" data-v="${k}"><i></i><span>${t}</span></button>`).join('')}</div></div>`;
  }

  /* «صفحات الكتاب» (round 37) on the page in view: the book starts / ends here (the cover and introduction, or the
     printed contents and indexes, left out of the plan and the ٪). Whoever plans the book, or a private book's owner. */
  function rangeItems() {
    if (!A.V.rangeSheet || !A.V.canRange(st.book)) return [];
    const sp = G.span(st.book);
    const p = st.cur;
    const items = [];
    if (p !== sp.from && p <= sp.to) items.push({ ic: 'bstart', t: L('حدّد بداية الكتاب هنا', 'Set book start here', 'حدّد بداية الكتاب هنا'), fn: () => A.V.rangeSheet(st.book, { from: p }) });
    if (p !== sp.to && p >= sp.from) items.push({ ic: 'bend', t: L('حدّد نهاية الكتاب هنا', 'Set book end here', 'حدّد نهاية الكتاب هنا'), fn: () => A.V.rangeSheet(st.book, { to: p }) });
    return items;
  }

  /* For whoever plans the book (owner, admins, who added it): end a portion on the page on screen, so a
     section is read in one go: the portion's pages sheet opens with that end (V.wirdPages). */
  function boundItems() {
    if (!A.V.canPlan || !A.V.canPlan(st.book)) return [];
    const ws = G.wirds(st.book);
    const k = ws.findIndex((x) => st.cur >= x.from && st.cur <= x.to);
    if (k < 0) return [];
    const w = ws[k];
    const items = [];
    // the portion's pages sheet, ending it on this page; there the owner picks where the difference goes
    const go = (i) => A.V.wirdPages(st.book, i, { to: st.cur });
    if (st.cur < w.to && ws[k + 1])
      items.push({ ic: 'wend', t: L(`الورد ${L.num(w.n)} يخلص هنا`, `End portion ${w.n} on this page`, `اجعل الورد ${L.num(w.n)} ينتهي في هذه الصفحة`), fn: () => go(k) });
    if (k > 0 && st.cur < w.to && st.cur - w.from < 5)
      items.push({ ic: 'wext', t: L(`الورد ${L.num(ws[k - 1].n)} يكمّل لهنا`, `Extend portion ${ws[k - 1].n} to this page`, `مُدّ الورد ${L.num(ws[k - 1].n)} حتى هذه الصفحة`), fn: () => go(k - 1) });
    return items;
  }

  /* ---------- table of contents (the PDF's own outline) ---------- */
  R.outlineOf = async (pdf, offset = 0) => {
    const out = [];
    let items = null;
    try {
      items = await pdf.getOutline();
    } catch (e) {
      return out;
    }
    const walk = async (list, d) => {
      for (const it of list || []) {
        if (out.length >= 300) return;
        let p = null;
        try {
          let dest = it.dest;
          if (typeof dest === 'string') dest = await pdf.getDestination(dest);
          if (Array.isArray(dest) && dest[0] != null) p = typeof dest[0] === 'number' ? dest[0] + 1 : (await pdf.getPageIndex(dest[0])) + 1;
        } catch (e) {}
        // a PDF's outline can pad a title with NUL and other control characters; the server refuses a NUL in a saved
        // book (owner, 2026-12-10: «الفكر المنهجي عند المحدثين» would not add, with an «check your connection» toast)
        const t = String(it.title || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
        if (t && p) out.push({ t, p: p + offset, d });
        if (d < 2 && it.items && it.items.length) await walk(it.items, d + 1);
      }
    };
    await walk(items, 0);
    return out;
  };
  async function tocList() {
    if (st.book.toc && st.book.toc.length) return st.book.toc;
    if (st.toc) return st.toc;
    if (st.parts.length !== 1) return [];
    const s0 = st;
    let list = [];
    try {
      list = await R.outlineOf(await loadPart(st.parts[0]), st.parts[0].from - 1);
    } catch (e) {}
    if (s0 !== st) return [];
    st.toc = list;
    if (A.Hd) A.Hd.setLocalToc(st.bookId, list);
    if (list.length && st.parts[0].id !== 'local' && D.canWrite()) D.update(st.priv ? D.myBookPath(st.bookId) : `books/${st.bookId}`, { toc: list }).catch(() => {});
    return list;
  }
  async function showToc() { // (kept for the file's outline alone; the panel's «الفهرس» tab replaces it)
    const list = await tocList();
    if (!st) return;
    if (!list.length) return U.toast(L('الملف ده مالوش فهرس', 'This PDF has no contents', 'لا يوجد فهرس في هذا الملف'));
    let on = -1;
    list.forEach((x, i) => x.p <= st.cur && (on = i));
    A.V.sheet({
      title: L('الفهرس', 'Contents'),
      html: `<div class="toc-list">${list.map((x, i) => `<button class="toc-it d${x.d}${i === on ? ' on' : ''}" data-i="${i}"><span dir="auto">${U.esc(x.t)}</span><small>${L.num(x.p)}</small></button>`).join('')}</div>`,
      onMount: (body, api) => {
        body.addEventListener('click', (e) => {
          const b = e.target.closest('[data-i]');
          if (!b || !st) return;
          api.close();
          goTo(list[+b.dataset.i].p, false);
        });
        const cur = body.querySelector('.toc-it.on');
        if (cur) setTimeout(() => cur.scrollIntoView({ block: 'center' }), 50);
      },
    });
  }

  /* ---------- «قعدة تركيز»: a timed, quiet reading session ---------- */
  /* The bars hide, a slim ring in the corner keeps the time, and messages from the app wait until it is over.
     The clock runs only while you are actually reading (the active-seconds logic in tick(): not while the app is
     in the background, nor once the phone has been put down). Each session counts in my private doc only:
     priv.focus['YYYY-MM-DD'] = { n, secs }. */
  const FOCUS_LENS = [10, 15, 20, 30, 45]; // 15: the daily quest's own length
  let speed = 1; // ticks per second; tests speed the clock up with R._focusSpeed
  let tapAt = 0;
  document.addEventListener('pointerdown', () => (tapAt = Date.now()), true);
  document.addEventListener('keydown', () => (tapAt = Date.now()), true);
  R.focusOpen = (mins) => st && !st.focus && focusSheet(mins); // from a daily quest: its own length chosen
  R.focusQuick = (mins) => st && !st.focus && focusStart(mins, 0); // «مستعجل؟ ٥ دقايق بس»
  R.focusAsk = () => U.store.get('rdFocusAsk', true) !== false;
  R.isQuiet = () => !!(st && st.focus);
  /* For U.toast: true = kept until the session is over. Warnings and answers to something just tapped still show. */
  R.hold = (html, kind) => {
    if (!R.isQuiet() || kind === 'warn' || Date.now() - tapAt < 1200) return false;
    holdMsg(html, kind);
    return true;
  };
  function holdMsg(html, kind = '') {
    const q = st.focus.held;
    if (!q.some((x) => x.html === html)) q.push({ html, kind });
    if (q.length > 6) q.shift();
  }
  function releaseHeld(held, wait = 300) {
    if (held && held.length) setTimeout(() => held.forEach((t) => U.toast(t.html, t.kind)), wait);
  }
  // Arabic or Latin digits typed into a number box
  const digits = (v) => parseInt(String(v || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)), 10) || 0;
  const mmss = (s) => `<bdi dir="ltr">${L.num(Math.floor(s / 60))}:${L.num(s % 60, { minimumIntegerDigits: 2 })}</bdi>`;

  function focusSheet(pre) {
    if (!st) return;
    hideOffer();
    const last = +pre > 0 ? Math.min(180, Math.round(+pre)) : +U.store.get('rdFocusLen', 20) || 20;
    const custom = !FOCUS_LENS.includes(last);
    const chip = (m) => `<button type="button" class="chip${m === last ? ' on' : ''}" data-min="${m}" role="radio" aria-checked="${m === last}" aria-label="${L.count(m, 'minute')}">${L.num(m)}</button>`;
    A.V.sheet({
      title: L('قعدة تركيز', 'Focus session', 'جلسة تركيز'),
      html: `<form class="form rf-form" id="rf-form">
        <p class="muted">${L('الرسايل هتستناك، والوقت بيعدّ وإنت بتقرا بس.', 'Messages wait; the clock runs only while you read.', 'الرسائل تنتظرك، ولا يُحسب الوقت إلا وأنت تقرأ.')}</p>
        <label id="rf-len-l">${L('المدة بالدقايق', 'Minutes', 'المدة بالدقائق')}</label>
        <div class="chips rf-lens" role="radiogroup" aria-labelledby="rf-len-l">${FOCUS_LENS.map(chip).join('')}<button type="button" class="chip${custom ? ' on' : ''}" data-min="custom" role="radio" aria-checked="${custom}">${L('مدة تانية', 'Other', 'مدة أخرى')}</button></div>
        <div class="rf-custom"${custom ? '' : ' hidden'}><label for="rf-mins">${L('كام دقيقة؟', 'How many minutes?', 'كم دقيقة؟')}</label><input id="rf-mins" inputmode="numeric" autocomplete="off" maxlength="3" value="${custom ? L.num(last, { useGrouping: false }) : ''}"></div>
        <label for="rf-goal">${L('هدف صفحات (لو حابب)', 'Page goal (optional)', 'هدف صفحات (اختياري)')}</label>
        <input id="rf-goal" inputmode="numeric" autocomplete="off" maxlength="4" placeholder="${L(`مثلًا ${L.num(10)}`, 'e.g. 10', `مثلًا ${L.num(10)}`)}">
        <div class="row-btns end"><button class="btn" type="submit">${U.icon('play', 'flip-rtl')}${L('يلا نبدأ', 'Start', 'ابدأ')}</button></div>
      </form>`,
      onMount: (body, api) => {
        let sel = custom ? 'custom' : last;
        const box = body.querySelector('.rf-custom');
        const mins = body.querySelector('#rf-mins');
        body.querySelector('.rf-lens').addEventListener('click', (e) => {
          const b = e.target.closest('[data-min]');
          if (!b) return;
          sel = b.dataset.min === 'custom' ? 'custom' : +b.dataset.min;
          for (const c of body.querySelectorAll('.rf-lens .chip')) {
            c.classList.toggle('on', c === b);
            c.setAttribute('aria-checked', String(c === b));
          }
          box.hidden = sel !== 'custom';
          if (sel === 'custom') mins.focus();
        });
        body.querySelector('#rf-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const m = sel === 'custom' ? digits(mins.value) : sel;
          if (!(m >= 1)) return mins.focus();
          const g = digits(body.querySelector('#rf-goal').value);
          api.close();
          focusStart(Math.min(180, m), U.clamp(g, 0, st ? st.N : g));
        });
      },
    });
  }

  function focusStart(mins, goal) {
    if (!st) return;
    if (A.Use) A.Use.hit('focus.start');
    hideOffer();
    hideOrient();
    if (st.mode !== 'none') setMode(st.mode);
    if (st.panel) togglePanel(false);
    U.store.set('rdFocusLen', mins);
    st.focus = { target: mins * 60, goal: goal || 0, secs: 0, paused: false, idle: false, p0: st.sessionPages, pages: 0, held: [], rec: { n: 0, secs: 0 }, goalHit: false, ended: false };
    const cheerEl = st.root.querySelector('#rd-cheer');
    if (cheerEl) cheerEl.classList.remove('in'), (cheerEl.hidden = true);
    focusBars();
    st.activeAt = Date.now();
    keepAwake(true);
    focusUi();
  }
  /* The bars go away, like a tap in the middle of the page (a tap brings them back as usual). */
  function focusBars() {
    st.uiHidden = true;
    st.root.querySelector('.rd').classList.add('ui-off');
    sysRefresh();
  }
  function focusTick(reading) {
    const f = st.focus;
    if (f.ended) return;
    f.idle = !reading;
    if (!f.paused && reading) f.secs++;
    f.pages = Math.max(0, st.sessionPages - f.p0);
    if (f.goal && !f.goalHit && f.pages >= f.goal) {
      f.goalHit = true;
      U.buzz('soft');
    }
    if (f.secs >= f.target) return focusEnd(true);
    focusUi();
  }
  function focusPause() {
    const f = st && st.focus;
    if (!f || f.ended) return;
    f.paused = !f.paused;
    if (!f.paused) st.activeAt = Date.now();
    focusUi();
    focusPopTimer();
  }
  function focusEnd(timeUp) {
    const f = st && st.focus;
    if (!f || f.ended) return;
    f.ended = true;
    f.timeUp = timeUp;
    f.pages = Math.max(0, st.sessionPages - f.p0);
    focusPop(false);
    focusRecord();
    U.chime('ok');
    focusUi();
    focusSummary();
  }
  /* Count it in my private doc: one more session today (once, even if it was stretched) and its seconds. */
  function focusRecord() {
    const f = st.focus;
    const n = f.rec.n ? 0 : 1;
    const secs = f.secs - f.rec.secs;
    if (!D.canWrite() || secs <= 0 || (n && f.secs < 60)) return;
    f.rec = { n: 1, secs: f.secs };
    const day = U.today();
    D.privUpdate((cur) => {
      const all = Object.assign({}, cur.focus);
      const d = all[day] || {};
      all[day] = { n: (d.n || 0) + n, secs: (d.secs || 0) + secs };
      return Object.assign(cur, { focus: all });
    }).catch(() => {});
  }
  function focusDone() {
    if (!st || !st.focus) return;
    const held = st.focus.held;
    st.focus = null;
    focusUi();
    releaseHeld(held);
  }
  function focusMore() {
    const f = st && st.focus;
    if (!f) return;
    f.ended = false;
    f.timeUp = false;
    f.target = f.secs + 300;
    st.activeAt = Date.now();
    focusBars();
    keepAwake(true);
    focusUi();
  }

  /* Progress through the portion you are on (or the whole book when it has no portions), pages counted so far. */
  function focusPortion() {
    const b = st.book;
    const prog = D.prog(st.bookId);
    const has = readTest(prog);
    const w = G.wirds(b).find((x) => st.cur >= x.from && st.cur <= x.to) || G.myCurrent(b);
    const from = w ? w.from : 1, to = w ? w.to : st.N;
    let read = 0;
    for (let p = from; p <= to; p++) if (has(p)) read++;
    return { w, read, total: to - from + 1 };
  }
  function focusSummary() {
    const f = st.focus;
    const mins = Math.round(f.secs / 60);
    const ppm = f.secs >= 30 ? f.pages / (f.secs / 60) : 0;
    const pr = focusPortion();
    const done = pr.read >= pr.total;
    const goal = f.goal
      ? `<p class="rf-goal${f.pages >= f.goal ? ' hit' : ''}">${U.icon(f.pages >= f.goal ? 'check' : 'target')}${f.pages >= f.goal ? L(`وصلت لهدفك: ${L.count(f.goal, 'page')}`, `Goal reached: ${f.goal} pages`, `بلغت هدفك: ${L.count(f.goal, 'page')}`) : L(`${L.num(f.pages)} من ${L.count(f.goal, 'page')}`, `${f.pages} of ${f.goal} pages`)}</p>`
      : '';
    const portion = `<div class="ss-wird">${A.V.star(pr.w ? L.num(pr.w.n) : '', 'gold sm')}<div><b>${pr.w ? L(`الورد ${L.num(pr.w.n)}`, `Portion ${pr.w.n}`) : L('الكتاب', 'The book')}</b>${A.V.bar(pr.read / pr.total, done ? 'jade' : 'gold')}<small>${L(`${L.num(pr.read)} من ${L.count(pr.total, 'page')}`, `${pr.read} of ${pr.total} pages`)}</small></div></div>`;
    let more = false;
    const api = A.V.sheet({
      title: L('قعدة تركيز ✓', 'Focus session ✓', 'جلسة تركيز ✓'),
      cls: 'celebrate',
      html: `<div class="ss rf-sum" id="rf-sum">
        <p class="ss-book" dir="auto">${U.esc(st.book.title)}</p>
        ${f.timeUp ? '' : `<p class="muted">${L('خلّصت بدري', 'Ended early', 'أنهيت مبكرًا')}</p>`}
        <div class="ss-stats">
          <div><b data-k="mins">${L.num(mins)}</b><small>${L('دقيقة تركيز', 'focused minutes', 'دقيقة تركيز')}</small></div>
          <div><b data-k="pages">${L.num(f.pages)}</b><small>${L('صفحة في القعدة', 'pages this session', 'صفحة في الجلسة')}</small></div>
          <div><b data-k="ppm">${ppm ? L.num(ppm, { maximumFractionDigits: 1 }) : '–'}</b><small>${L('صفحة في الدقيقة', 'pages a minute', 'صفحة في الدقيقة')}</small></div>
        </div>
        ${goal}${portion}
        <div class="row-btns center"><button class="btn ghost" data-act="rf-more">${U.icon('clock')}${L(`كمّل ${L.num(5)} دقايق كمان`, 'Keep going, 5 more minutes', `تابِع ${L.num(5)} دقائق أخرى`)}</button><button class="btn gold" data-close autofocus>${L('خلاص', 'All done', 'انتهيت')}</button></div>
      </div>`,
      onMount: (body, a) =>
        body.addEventListener('click', (e) => {
          if (!e.target.closest('[data-act="rf-more"]')) return;
          more = true;
          a.close();
        }),
    });
    api.onClose = () => (more ? focusMore() : focusDone());
  }

  /* The ring in the corner: minutes left inside, the arc fills as the time goes; a tap opens a small card. */
  function focusUi() {
    const el = st && st.root.querySelector('#rd-focus');
    if (!el) return;
    const rd = st.root.querySelector('.rd');
    const f = st.focus;
    rd.classList.toggle('focusing', !!f);
    if (!f) {
      el.hidden = true;
      el.innerHTML = '';
      st.focusPop = false;
      return;
    }
    if (!el.firstElementChild)
      el.innerHTML = `<button class="rf-ring" data-act="focus-pop" aria-expanded="false" aria-controls="rf-pop"><svg viewBox="0 0 44 44" aria-hidden="true"><circle class="rf-trk" cx="22" cy="22" r="19"/><circle class="rf-arc" cx="22" cy="22" r="19" pathLength="100"/></svg><b class="rf-n"></b></button>
        <div class="rf-pop" id="rf-pop" hidden><div class="rf-time"><b class="rf-left"></b><small class="rf-state"></small></div><div class="rf-meta"></div><div class="rf-btns"></div></div>`;
    el.hidden = false;
    const left = Math.max(0, f.target - f.secs);
    const m = Math.ceil(left / 60);
    const ring = el.querySelector('.rf-ring');
    ring.classList.toggle('paused', f.paused);
    ring.classList.toggle('idle', f.idle && !f.paused);
    ring.classList.toggle('goal', f.goalHit);
    ring.classList.toggle('over', f.ended);
    el.querySelector('.rf-arc').style.strokeDashoffset = String(100 - Math.min(1, f.secs / f.target) * 100);
    const n = f.ended ? U.icon('check') : f.paused ? PAUSE : L.num(m);
    const nEl = el.querySelector('.rf-n');
    if (nEl.dataset.v !== n) nEl.innerHTML = nEl.dataset.v = n;
    const label = f.paused
      ? L('قعدة التركيز متوقفة مؤقتًا', 'Focus session paused', 'جلسة التركيز متوقفة مؤقتًا')
      : L(`قعدة تركيز: فاضل ${L.count(m, 'minute')}`, `Focus session: ${L.count(m, 'minute')} left`, `جلسة تركيز: بقي ${L.count(m, 'minute', 'nom')}`);
    if (ring.getAttribute('aria-label') !== label) ring.setAttribute('aria-label', label);
    const pop = el.querySelector('.rf-pop');
    pop.hidden = !st.focusPop;
    ring.setAttribute('aria-expanded', String(!!st.focusPop));
    if (!st.focusPop) return;
    pop.querySelector('.rf-left').innerHTML = mmss(left);
    pop.querySelector('.rf-state').textContent = f.paused
      ? L('متوقفة مؤقتًا', 'Paused', 'متوقفة مؤقتًا')
      : f.idle
        ? L('واقف لحد ما تقرا', 'Waiting till you read', 'متوقف حتى تقرأ')
        : L('فاضل', 'left', 'المتبقي');
    pop.querySelector('.rf-meta').innerHTML = `${U.icon('scroll')}<span>${f.goal ? L(`${L.num(f.pages)} من ${L.count(f.goal, 'page')}`, `${f.pages} of ${f.goal} pages`) : L(`${L.count(f.pages, 'page')} في القعدة دي`, `${f.pages} page${f.pages === 1 ? '' : 's'} this session`, `${L.count(f.pages, 'page')} في هذه الجلسة`)}</span>`;
    const btns = pop.querySelector('.rf-btns');
    const key = f.paused ? 'p' : 'r';
    if (btns.dataset.k !== key) {
      btns.dataset.k = key;
      btns.innerHTML = `<button class="btn sm ghost" data-act="focus-pause">${f.paused ? U.icon('play', 'flip-rtl') + L('كمّل', 'Resume', 'تابِع') : PAUSE + L('وقّف شوية', 'Pause', 'أوقف مؤقتًا')}</button>
        <button class="btn sm jade" data-act="focus-end">${U.icon('check')}${L('خلّص القعدة', 'End session', 'أنهِ الجلسة')}</button>`;
    }
  }
  const PAUSE = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M9 6v12M15 6v12"/></svg>';
  function focusPop(on) {
    if (!st) return;
    st.focusPop = !!on && !!st.focus && !st.focus.ended;
    focusUi();
    focusPopTimer();
  }
  function focusPopTimer() {
    clearTimeout(st.focusPopT);
    if (st.focusPop) st.focusPopT = setTimeout(() => st && focusPop(false), 8000);
  }

  /* Offered once a day when a book opens (never over a tool, the sideways hint or a sheet). */
  function offerFocus(tries = 0) {
    if (!R.focusAsk() || U.store.get('rdFocusOffered', '') === U.today()) return;
    clearTimeout(st.offerT);
    st.offerT = setTimeout(() => {
      if (!st || st.focus) return;
      const orient = st.root.querySelector('#rd-orient');
      const load = st.root.querySelector('#rd-load');
      const prompt = st.root.querySelector('#rd-prompt');
      // a short screen: not over the place toast or the end-of-portion banner (one message at a time)
      const crowded = shortScreen() && (Date.now() - (st.cheerAt || 0) < 3400 || (prompt && !prompt.hidden));
      // the size hint (a phone's first open), one tip at a time: it stays until a tap, so wait for it to go and come
      // then (its `off`, which clears `szOff` at once; `hidden` lags its fade), never give up on it (walks 60, B3)
      if (st.szOff) return void (st.foWait = true);
      const busy = st.mode !== 'none' || st.panel || document.querySelector('.sheet-wrap') || (orient && !orient.hidden) || (load && !load.hidden) || Date.now() - (st.userAt || 0) < 1400 || crowded;
      if (busy) return tries < 3 && offerFocus(tries + 1);
      U.store.set('rdFocusOffered', U.today());
      const el = st.root.querySelector('#rd-foffer');
      el.innerHTML = `<span class="rfo-t">${U.icon('clock')}<span>${L('قعدة تركيز؟', 'Focus session?', 'جلسة تركيز؟')}</span></span>
        <button class="btn sm" data-act="foffer-go">${L('يلا', 'Start', 'ابدأ')}</button>
        <button class="ib sm" data-act="foffer-x" aria-label="${L('مش دلوقتي', 'Not now', 'ليس الآن')}">${U.icon('close')}</button>
        <button class="lnk rfo-never" data-act="foffer-never">${L('ماتعرضهاش تاني', "Don't offer again", 'لا تعرضها مجددًا')}</button>`;
      el.hidden = false;
      requestAnimationFrame(() => el.classList.add('in'));
      st.offerT = setTimeout(hideOffer, 10000);
    }, tries ? 5000 : 2600);
  }
  /* Once on this phone, the first time a book opens: one line pointing at «أأ» (the text size). Any tap puts it
     away (the tap still does what it does), and it never comes again. */
  function sizeHint(tries = 0) {
    if (U.store.get('rdSizeHint', false)) return;
    clearTimeout(st.szT);
    st.szT = setTimeout(() => {
      if (!st) return;
      const load = st.root.querySelector('#rd-load');
      const orient = st.root.querySelector('#rd-orient');
      const foffer = st.root.querySelector('#rd-foffer');
      // the sideways offer still to come or showing, or the «بتتصفّح» bar (its «ارجع لمكانك» sits where the hint
      // goes): wait for it to go (orientDone, browseUi), one tip at a time (walks 60, B3)
      if (st.orientWait || (orient && !orient.hidden) || st.browsing) return void (st.szWait = true);
      const busy = st.mode !== 'none' || st.panel || st.focus || st.uiHidden || document.querySelector('.sheet-wrap') || (load && !load.hidden) || (foffer && !foffer.hidden);
      if (busy) return tries < 4 && sizeHint(tries + 1);
      st.szWait = false;
      const btn = [...st.root.querySelectorAll('.rd-lookb, .rd-lookt')].find((b) => b.offsetWidth);
      if (!btn) return;
      U.store.set('rdSizeHint', true);
      const el = st.root.querySelector('#rd-szhint');
      el.innerHTML = `<span>${L('الكلام صغير؟ كبّره من هنا', 'Text too small? Make it bigger here', 'النص صغير؟ كبّره من هنا')}</span>`;
      el.hidden = false;
      const box = st.root.querySelector('.rd').getBoundingClientRect();
      const r = btn.getBoundingClientRect();
      const W = box.width, w = el.offsetWidth, h = el.offsetHeight;
      const cx = r.left + r.width / 2 - box.left, cy = r.top + r.height / 2 - box.top;
      if (st.land) {
        // beside the button in its rail, the arrow pointing at it
        const right = cx > W / 2;
        el.className = 'rd-szhint side ' + (right ? 'to-r' : 'to-l');
        el.style.top = Math.round(U.clamp(cy - h / 2, 8, box.height - h - 8)) + 'px';
        el.style.left = Math.round(right ? r.left - box.left - w - 12 : r.right - box.left + 12) + 'px';
        el.style.setProperty('--ay', Math.round(cy - parseFloat(el.style.top)) + 'px');
      } else {
        // just above the dock, the arrow pointing down at the button
        el.className = 'rd-szhint';
        const left = U.clamp(cx - w / 2, 10, W - w - 10);
        el.style.left = Math.round(left) + 'px';
        el.style.bottom = Math.round(box.bottom - r.top + 10) + 'px';
        el.style.setProperty('--ax', Math.round(cx - left) + 'px');
      }
      requestAnimationFrame(() => el.classList.add('in'));
      const off = () => {
        document.removeEventListener('pointerdown', off, true);
        document.removeEventListener('keydown', off, true);
        if (st) st.szOff = null;
        el.classList.remove('in');
        setTimeout(() => !el.classList.contains('in') && (el.hidden = true), 250);
        // the focus offer that waited for it comes now (its own wait, then the usual checks)
        if (st && st.foWait) {
          st.foWait = false;
          offerFocus();
        }
      };
      st.szOff = off;
      document.addEventListener('pointerdown', off, true);
      document.addEventListener('keydown', off, true);
    }, tries ? 3000 : 1400);
  }
  R._sizeHint = () => st && (U.store.del('rdSizeHint'), hideOrient(), sizeHint()); // for the pictures: show it again (the sideways offer, which it waits for, goes first)
  /* Once on this phone (notes-o-2, owner 2026-12): the first time a note's pin that can be moved (a long press and a
     drag, bindMove: any pin while I may write) has stayed in view for a moment, a small tip beside it says how. It
     sits by the pin on the side with room, takes no touches, and goes with any tap, key, scroll or resize, or after
     5 s. Never again after that, nor once I have moved a note (here, or a friend's before: priv.moved). Called by
     tick(). The note's sheet no longer says it (notes-o-1). */
  function moveTip() {
    if (st.mvDone) return;
    if (U.store.get('rdMoveTip', false) || !D.canWrite() || (S.priv && S.priv.moved && Object.keys(S.priv.moved).length)) return (st.mvDone = true);
    const rd = st.root.querySelector('.rd');
    const shown = (sel) => {
      const el = rd.querySelector(sel);
      return el && !el.hidden;
    };
    const busy = st.mode !== 'none' || st.panel || st.focus || (st.spread && !legible()) || document.querySelector('.sheet-wrap, .rx-bar, .tab-tip')
      || ['#rd-load', '#rd-orient', '#rd-szhint', '#rd-sptip', '#rd-foffer', '#rd-cheer', '#rd-hint'].some(shown);
    if (busy) return (st.mvSeen = null);
    // Nothing to point at. Avoid sampling the animated header's geometry on every clock tick.
    const pins = st.pagesEl.querySelectorAll('.pinb');
    if (!pins.length) return (st.mvSeen = null);
    // the room the page shows in: the reader minus whichever bars are on screen (bands upright, rails sideways)
    const box = rd.getBoundingClientRect();
    let { left: x0, right: x1, top: y0, bottom: y1 } = box;
    for (const bar of rd.querySelectorAll('.rd-top, .rd-bot')) {
      const r = bar.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom <= box.top || r.top >= box.bottom || r.right <= box.left || r.left >= box.right) continue;
      if (r.width > box.width * 0.6) r.top + r.height / 2 < box.top + box.height / 2 ? (y0 = Math.max(y0, r.bottom)) : (y1 = Math.min(y1, r.top));
      else if (r.left + r.width / 2 < box.left + box.width / 2) x0 = Math.max(x0, r.right);
      else x1 = Math.min(x1, r.left);
    }
    // a pin wholly in that room and not under anything (the top element at its middle is the pin)
    const pin = [...pins].find((b) => {
      const r = b.getBoundingClientRect();
      if (!r.width || r.left < x0 + 4 || r.right > x1 - 4 || r.top < y0 + 4 || r.bottom > y1 - 4) return false;
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return !!hit && b.contains(hit);
    });
    // it has to stay a tick (not one flying past in a scroll)
    const key = pin && pin.dataset.nid;
    if (!key || st.mvSeen !== key) return (st.mvSeen = key || null);
    st.mvDone = true;
    U.store.set('rdMoveTip', true);
    let el = rd.querySelector('#rd-mvtip');
    if (!el) {
      el = document.createElement('div');
      el.id = 'rd-mvtip';
      el.setAttribute('role', 'status');
      rd.appendChild(el);
    }
    el.className = 'rd-szhint rd-mvtip';
    el.innerHTML = `<span>${L('حرّكها بدوسة طويلة في الهامش', 'Long-press it in the margin to move it', 'حرّكها بضغطة طويلة في الهامش')}</span>`;
    el.hidden = false;
    const r = pin.getBoundingClientRect();
    const w = Math.min(el.offsetWidth, x1 - x0 - 16), h = el.offsetHeight, gap = 10;
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    let left, top, side = '';
    if (r.top - gap - h >= y0 + 8) top = r.top - gap - h; // over the pin, the arrow pointing down at it
    else if (r.bottom + gap + h <= y1 - 8) (top = r.bottom + gap), (side = 'dn'); // under it, pointing up
    if (top != null) {
      left = U.clamp(cx - w / 2, x0 + 8, x1 - w - 8);
      el.style.setProperty('--ax', Math.round(cx - left) + 'px');
    } else {
      // no room over or under it (a short screen held sideways): beside it, on the side with more room
      const right = x1 - r.right > r.left - x0;
      side = 'side ' + (right ? 'to-l' : 'to-r');
      left = right ? r.right + gap : r.left - gap - w;
      top = U.clamp(cy - h / 2, y0 + 8, y1 - h - 8);
      el.style.setProperty('--ay', Math.round(cy - top) + 'px');
    }
    if (side) el.className += ' ' + side;
    el.style.left = Math.round(left - box.left) + 'px';
    el.style.top = Math.round(top - box.top) + 'px';
    requestAnimationFrame(() => el.classList.add('in'));
    const off = () => {
      document.removeEventListener('pointerdown', off, true);
      document.removeEventListener('keydown', off, true);
      window.removeEventListener('resize', off);
      if (st) {
        clearTimeout(st.mvT);
        st.sc.removeEventListener('scroll', off);
        st.mvOff = null;
      }
      el.classList.remove('in');
      setTimeout(() => !el.classList.contains('in') && (el.hidden = true), 250);
    };
    st.mvOff = off;
    document.addEventListener('pointerdown', off, true);
    document.addEventListener('keydown', off, true);
    window.addEventListener('resize', off);
    st.sc.addEventListener('scroll', off, { passive: true });
    st.mvT = setTimeout(off, 5000);
  }
  R._moveTip = () => st && (U.store.del('rdMoveTip'), (st.mvDone = false), (st.mvSeen = null)); // for the pictures and tests: let it come again
  function hideOffer() {
    const el = st && st.root.querySelector('#rd-foffer');
    if (!el || el.hidden) return;
    clearTimeout(st.offerT);
    el.classList.remove('in');
    setTimeout(() => st && !el.classList.contains('in') && ((el.hidden = true), chrome()), 250); // a banner that waited shows now
  }
  R._cheer = (m) => st && cheer(m); // for tests (the place toast)
  // for tests
  R._focusSpeed = (k) => {
    speed = k > 0 ? k : 1;
    if (!st) return;
    clearInterval(st.tick);
    st.tick = setInterval(tick, 1000 / speed);
  };
  R._focus = () => st && st.focus && { secs: st.focus.secs, target: st.focus.target, goal: st.focus.goal, pages: st.focus.pages, paused: st.focus.paused, ended: st.focus.ended, held: st.focus.held.length, goalHit: st.focus.goalHit };

  /* ---------- keep the screen on while reading (sleeps again after 5 idle minutes) ---------- */
  let wakeLock = null;
  let nativeAwake = false;
  async function keepAwake(on) {
    if (on && st) st.awakeTried = true;
    try {
      const KA = A.P && A.P.native ? A.P.plugin('KeepAwake') : null;
      if (KA) {
        if (on !== nativeAwake) {
          nativeAwake = on;
          await (on ? KA.keepAwake() : KA.allowSleep());
        }
        return;
      }
      if (on) {
        if (wakeLock || !navigator.wakeLock || document.hidden) return;
        wakeLock = 'pending';
        const l = await navigator.wakeLock.request('screen');
        if (wakeLock !== 'pending' || !st) {
          l.release().catch(() => {});
          if (wakeLock === 'pending') wakeLock = null;
          return;
        }
        wakeLock = l;
        l.addEventListener('release', () => wakeLock === l && (wakeLock = null));
      } else if (wakeLock) {
        const l = wakeLock;
        wakeLock = null;
        if (l !== 'pending') l.release().catch(() => {});
      }
    } catch (e) {
      if (wakeLock === 'pending') wakeLock = null;
    }
  }
  R._markSeen = (p) => st && markSeen(p); // for tests: count a page as read now
  R._setPlace = (p, y = 0.2) => st && setPlace(p, y); // for tests: «وقفت هنا» by hand on page p
  R._uncount = (p) => st && (st.pending.delete(p), st.dwell.delete(p)); // for tests: forget this session's count of a page
  R._rxClose = () => rxClose(); // for tests
  R._bookId = () => st && st.bookId;
  R._zoomNow = () => st && st.zoom;
  R._anchor = () => st && anchorAt(st.sc.clientWidth / 2, st.sc.clientHeight * 0.3);
  R._panelIn = () => st && { held: panelHeld(st.root.querySelector('#rd-panel')), ago: Date.now() - (st.panelAt || 0), ptab: st.ptab }; // for tests: what holds the notes' following
  R._fitZ = () => st && st.fitZ;
  R._zoom = (z) => st && setZoom(z);
  R._theme = (v) => st && setTheme(v); // for tests: the ⋯ sheet's page colours
  R._tb = () => st && st.tb; // for tests: where the words sit across the page
  R._tbx = () => st && st.tbx; // for tests: odd and even pages' columns, the block, the letters' size
  // for tests and the pictures: the body text's letter size on screen now, in CSS px (page p, else the one on screen)
  R._textPx = async (p) => {
    if (!st) return 0;
    await textBounds();
    return st ? Math.round(bodyPx(p) * 10) / 10 : 0;
  };
  R._crop = () => !!(st && st.crop);
  R._paged = (on) => st && setPaged(on);
  R._way = (v) => st && setWay(v); // for tests: «تمرير» / «صفحة صفحة» / «صفحتين»
  R._step = (d) => st && turn(d); // for tests: the reading step (a spread: two pages)
  R._tick = (n = 1) => { for (let i = 0; i < n && st; i++) (st.activeAt = Date.now()), tick(); }; // for tests: n seconds of reading, now
  R._stayNeed = () => st && stayNeed();
  R._stops = () => st && rows() && (() => { const ss = stopsOf(slotOf(st.cur)); return { at: stopNow(ss), list: ss.map((x) => x.p + ':' + x.top + ':' + x.left) }; })(); // for tests: the reading step's stops
  R._dbl = (x, y) => st && st.spreadPref && spreadDouble(x, y); // for tests: a double tap at (x, y) on the scroller
  R._spread = () => st && { on: !!st.spread, pref: !!st.spreadPref, way: st.way, shape: st.shape, pages: onScreen(), slot: st.spread ? slotOf(st.cur) : null, both: !!st.spread && !!st.both, rows: rows(), text: !!st.fitMode, zoom: st.zoom, fitZ: st.fitZ, legible: legible(), deep: !!(st.vis && st.vis.deep), map: (() => { const b = st.root.querySelector('.rd-map'); return b && !b.hidden ? [...b.querySelectorAll('i')].map((i) => (i.classList.contains('none') ? '-' : i.classList.contains('on') ? '1' : '0')).join('') : null; })(), pot: st.vis ? st.vis.pot : 0, lx: st.lx ? onScreen().map((q) => st.lx[q]) : null, ws: onScreen().map((q) => st.ws[q]), sides: onScreen().map((q) => sideOf(q)), shift: st.pairShift, pull: st.pullAt || 0 };
  R._counted = (p) => !!st && (st.pending.has(p) || U.rangesHas((D.prog(st.bookId) || {}).seen, p) || D.outboxHas(st.bookId, p));
  R._awake = () => !!st && (nativeAwake || (!!wakeLock && wakeLock !== 'pending') || !!st.awakeTried);

  /* ---------- live data ---------- */
  R.onData = () => {
    if (!st) return;
    const nb = D.book(st.bookId);
    if (!nb) return R.close();
    st.book = nb;
    if (st.tocRef !== nb.toc) {
      st.tocRef = nb.toc;
      if (st.panel && st.ptab === 'toc') renderPanel();
      chrome();
    }
    if (st.notesRef !== S.notes || st.privRef !== S.priv || st.profVer !== S.profiles || st.rxRef !== S.reacts || st.myRef !== S.myNotes || st.hdRef !== S.heads || st.myHdRef !== S.myHeads || st.inkRef !== S.ink || st.picRef !== S.pics || st.myPicRef !== S.myPics) {
      st.picRef = S.pics; // the 📷 marks and the panel's «الصور» (pics.js)
      st.myPicRef = S.myPics;
      st.inkRef = S.ink; // the circle's «خط إيدي» (ink-o.js)
      st.hdRef = S.heads;
      st.myHdRef = S.myHeads;
      st.rxRef = S.reacts;
      st.myRef = S.myNotes;
      st.notesRef = S.notes;
      st.privRef = S.priv;
      st.profVer = S.profiles;
      redrawOverlays();
      if (st.panel) renderPanelKeep(); // n68 idea 16: a reaction tapped in the panel keeps the list where it was
    }
    chrome();
  };
})();
