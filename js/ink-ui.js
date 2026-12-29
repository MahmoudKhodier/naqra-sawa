/* Handwriting tools, colour and history cards, sharing, tips and pointer.
   Buttons carry data-ink so the reader's own data-act handler leaves them alone. */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const UI = (A.InkUI = {});
  const K = () => A.Ink;

  /* ---------- glyphs (24 × 24, stroked in currentColor like U.icon) ---------- */
  const P = {
    ink: '<path d="M3.5 16.5c2-3.6 4-6.2 5.6-6.2 1.9 0 .5 5.4 2.6 5.4 1.8 0 3-6.7 5.2-6.7 1.7 0 1.2 4.6 3.6 4.6"/><path d="M4 20.5h16" opacity=".35"/>',
    hl: '<path d="m13.6 4.2 5.7 5.7-7.4 7.4-3.2.4-2.9-2.9.4-3.2z"/><path d="m8.7 9.6 5.2 5.2"/><path d="m6.6 14.8-2.8 2.8 2.6.6 1.6-1.4"/><path class="ink-band" d="M11 20.5h9" stroke-width="3" opacity=".55"/>',
    pen: '<path d="M12 21.5 6.6 12.2 9 3.5h6l2.4 8.7z"/><path d="M12 21.5v-8.3"/><circle cx="12" cy="11.6" r="1.5"/>',
    er: '<path d="M8.2 20.2 3.9 15.9a1.6 1.6 0 0 1 0-2.3l9.3-9.3a1.6 1.6 0 0 1 2.3 0l4.3 4.3a1.6 1.6 0 0 1 0 2.3l-9.5 9.3z"/><path d="m8.4 9.2 6.8 6.8"/><path d="M11.5 20.2H20"/>',
    more: '<circle cx="5.5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor"/>',
    las: '<path d="M7.6 15.2C5.4 14.2 4 12.6 4 10.8 4 7.6 7.6 5 12 5s8 2.6 8 5.8-3.6 5.8-8 5.8c-1 0-2-.1-2.9-.4" stroke-dasharray="2.6 2.4"/><path d="M8.6 15.4c-1.4 1.2-1.2 2.7 0 3.2 1.1.5.9 1.8-.6 2.6"/>',
    tx: '<path d="M5 7V4.5h14V7"/><path d="M12 4.5v15"/><path d="M9 19.5h6"/>',
    sh: '<rect x="3.5" y="10" width="9" height="9.5" rx="1.2"/><circle cx="15.5" cy="8.5" r="5"/>',
    undo: '<path d="M9 14.5 4 9.5l5-5"/><path d="M4 9.5h10a5.5 5.5 0 0 1 0 11h-3"/>',
    redo: '<path d="m15 14.5 5-5-5-5"/><path d="M20 9.5H10a5.5 5.5 0 0 0 0 11h3"/>',
    hist: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.4"/><path d="M3.5 3.8v4.6h4.6"/><path d="M12 7.5V12l3 2"/>',
    paste: '<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3.2h6v1.3"/><path d="M9 10h6M9 13.5h6M9 17h3.5"/>',
    dup: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/><path d="M14 11v6M11 14h6"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
    del: '<path d="M4 7h16"/><path d="M9.5 7V4.5h5V7"/><path d="m6 7 1 13h10l1-13"/><path d="M10 11v5.5M14 11v5.5"/>',
    done: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    back: '<path d="m15 5-7 7 7 7"/>',
    ln: '<path d="M5 19 19 5"/>',
    ar: '<path d="M5 19 19 5"/><path d="M10 5h9v9"/>',
    rc: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
    el: '<ellipse cx="12" cy="12" rx="8.5" ry="6.5"/>',
    hl2: '<path d="M4 9.5h16v5H4z" opacity=".5"/><path d="M4 18.5h16"/>',
    mv: '<path d="M12 3.5v17M3.5 12h17"/><path d="m9.2 6.3 2.8-2.8 2.8 2.8M9.2 17.7l2.8 2.8 2.8-2.8M6.3 9.2 3.5 12l2.8 2.8M17.7 9.2l2.8 2.8-2.8 2.8"/>',
  };
  /** A glyph: hl pen er more las tx sh undo redo hist paste dup copy del (and done plus back ln ar rc el ink mv). */
  UI.ic = (name, cls = '') => `<svg class="ic ink-ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;
  const ic = UI.ic;


  /* ---------- strings (§7) ---------- */
  const T = {
    tile: () => L('خط الإيد', 'Handwriting', 'خط اليد'),
    hl: () => L('قلم تظليل', 'Highlighter', 'قلم تظليل'),
    pen: () => L('قلم', 'Pen', 'قلم'),
    er: () => L('أستيكة', 'Eraser', 'ممحاة'),
    more: () => L('كمان', 'More', 'المزيد'),
    las: () => L('تحديد', 'Select', 'تحديد'),
    tx: () => L('نص', 'Text', 'نص'),
    sh: () => L('أشكال', 'Shapes', 'أشكال'),
    dot: () => L('اللون والسُمك', 'Colour and width', 'اللون والسُّمك'),
    undo: () => L('رجّع', 'Undo', 'تراجع'),
    redo: () => L('عيد', 'Redo', 'إعادة'),
    hist: () => L('اللي عملته', 'History', 'سجل الخطوات'),
    paste: () => L('لصق', 'Paste', 'لصق'),
    done: () => L('تم', 'Done', 'تم'),
    clear: () => L('امسح خطّي كله في الصفحة دي', 'Erase all my ink on this page', 'امسح كل خطّي في هذه الصفحة'),
    tipRow: () => L('السن', 'Tip', 'السنّ'),
    recent: () => L('آخر ألوان', 'Recent', 'الأخيرة'),
    mine: () => L('ألواني', 'My colours', 'ألواني'),
    newC: () => L('لون جديد', 'New colour', 'لون جديد'),
    addC: () => L('ضيف اللون', 'Add colour', 'أضف اللون'),
    finger: () => L('الصباع يكتب كمان', 'Finger draws too', 'الإصبع يكتب أيضًا'),
    name: () => L('خط إيدي', 'My handwriting', 'خط يدي'),
  };
  const TIPS = { ball: () => L('جاف', 'Ballpoint', 'جاف'), nib: () => L('خط', 'Calligraphy', 'خط'), pencil: () => L('رصاص', 'Pencil', 'رصاص') };
  const HLM = { line: () => L('خط مستقيم', 'Straight', 'مستقيم'), free: () => L('حر', 'Free', 'حر') };
  T.hlWay = () => L('شكل الخط', 'Stroke', 'شكل الخط');
  const SHAPES = { ln: () => L('خط', 'Line', 'خط'), ar: () => L('سهم', 'Arrow', 'سهم'), rc: () => L('مستطيل', 'Box', 'مستطيل'), el: () => L('دايرة', 'Circle', 'دائرة') };
  const ERASE = { s: () => L('الخط كله', 'Whole stroke', 'الخط كله'), p: () => L('حتّة منه', 'Part of it', 'جزء منه') };
  const INKS = {
    k: () => L('حبر الصفحة', 'Page ink', 'حبر الصفحة'), r: () => L('أحمر', 'Red', 'أحمر'), b: () => L('أزرق', 'Blue', 'أزرق'), g: () => L('أخضر', 'Green', 'أخضر'),
    o: () => L('برتقاني', 'Orange', 'برتقالي'), p: () => L('بنفسجي', 'Purple', 'بنفسجي'), n: () => L('بني', 'Brown', 'بني'), y: () => L('رمادي', 'Grey', 'رمادي'),
  };
  const HLN = [() => L('أصفر', 'Yellow', 'أصفر'), () => L('أخضر', 'Green', 'أخضر'), () => L('أزرق', 'Blue', 'أزرق'), () => L('بمبي', 'Pink', 'وردي'), () => L('بنفسجي', 'Purple', 'بنفسجي'), () => L('برتقاني', 'Orange', 'برتقالي')];
  const WN = [() => L('رفيع أوي', 'Very thin', 'رفيع جدًا'), () => L('رفيع', 'Thin', 'رفيع'), () => L('وسط', 'Medium', 'متوسط'), () => L('تخين', 'Thick', 'سميك'), () => L('تخين أوي', 'Very thick', 'سميك جدًا')];
  const ZN = [() => L('صغير', 'Small', 'صغير'), () => L('وسط', 'Medium', 'متوسط'), () => L('كبير', 'Large', 'كبير')];
  const PG = (p) => L(`ص ${L.num(p)}`, `p. ${L.num(p)}`, `ص ${L.num(p)}`);
  const strokes = (n) =>
    n === 1 ? L('خط واحد', '1 stroke', 'خطًا واحدًا') : n === 2 ? L('خطين', '2 strokes', 'خطّين') : n <= 10 ? L(`${L.num(n)} خطوط`, `${n} strokes`, `${L.num(n)} خطوط`) : L(`${L.num(n)} خط`, `${n} strokes`, `${L.num(n)} خطًا`);

  UI.name = () => T.name();

  /* ---------- «خط إيدي يبان للحلقة»: who sees the ink on this page (§ink-share) ----------
     A tap flips this page and the default for new pages. Hidden in a private book. */
  const SH = {
    on: () => L('الحلقة', 'Circle', 'الحلقة'),
    off: () => L('ليا بس', 'Only me', 'لي وحدي'),
    lblOn: () => L('خط الصفحة دي بيبان للحلقة — دوس يبقى ليك بس', 'Ink on this page shows to the circle — tap to keep it to yourself', 'خط هذه الصفحة يظهر للحلقة — اضغط ليكون لك وحدك'),
    lblOff: () => L('خط الصفحة دي ليك بس — دوس يبان للحلقة', 'Ink on this page is only yours — tap to show it to the circle', 'خط هذه الصفحة لك وحدك — اضغط ليظهر للحلقة'),
    toOn: () => L('الصفحة دي بقت للحلقة', 'This page now shows to the circle', 'أصبحت هذه الصفحة للحلقة'),
    toOff: () => L('الصفحة دي بقت ليك بس', 'This page is now only yours', 'أصبحت هذه الصفحة لك وحدك'),
    tip: () => L('خطك بيبان للحلقة — دوس هنا يبقى ليك بس', 'Your ink shows to the circle — tap here to keep it yours', 'خطّك يظهر للحلقة — اضغط هنا ليبقى لك وحدك'),
  };
  const shBook = () => (ctx && ctx.bookId) || null;
  const shPage = () => {
    try {
      return (ctx && ctx.cur && ctx.cur()) || K().lastPage || 1;
    } catch (e) {
      return 1;
    }
  };
  /** The page in view: can it be shared at all, and is it (a page with no ink yet: the default for new pages). */
  function shState() {
    const I = K();
    const b = shBook();
    if (!I || !I.shareable || !b || !I.shareable(b)) return { can: false };
    const p = shPage();
    const has = !!(I.get && I.get(b, p));
    return { can: true, b, p, on: has ? I.isShared(b, p) : I.sharePref() };
  }
  function sharePill() {
    const s = shState();
    if (!s.can) return '';
    const lbl = s.on ? SH.lblOn() : SH.lblOff();
    return `<button type="button" class="ink-share ${s.on ? 'shared' : 'mine'}" data-ink="share" aria-pressed="${s.on}" aria-label="${lbl}" title="${lbl}">${U.icon(s.on ? 'users' : 'lock')}<b>${s.on ? SH.on() : SH.off()}</b></button>`;
  }
  function flipShare() {
    const s = shState();
    if (!s.can) return;
    const v = !s.on;
    K().setShared(s.b, s.p, v);
    K().setSharePref(v);
    hideSTip();
    U.store.set('inkShareTip', true);
    U.toast(U.esc(v ? SH.toOn() : SH.toOff()));
  }
  // A page change can also happen without scrolling (e.g. choosing the other half of a spread).
  function refreshShare() {
    if (!live) return;
    const el = strip();
    const page = el.querySelector('.ink-page');
    if (page) page.textContent = PG(shPage());
    const old = rd().querySelector('.rd-ink [data-ink="share"]');
    if (old && old.getAttribute('aria-pressed') !== String(shState().on)) old.outerHTML = sharePill();
  }
  UI.pageChanged = refreshShare;

  let stipEl = null;
  let stipT = 0;
  function showSTip() {
    const r = rd();
    if (!r || !live || stipEl || U.store.get('inkShareTip', false) || !shState().can) return false;
    if (tipEl || card) return false; // another tip or a card: next time
    U.store.set('inkShareTip', true);
    stipEl = document.createElement('div');
    stipEl.className = 'ink-tip ink-stip';
    stipEl.dataset.tip = 'share';
    stipEl.setAttribute('role', 'status');
    stipEl.innerHTML = `${U.icon('users')}<span>${SH.tip()}</span><i class="ink-arrow" aria-hidden="true"></i>`;
    stipEl.addEventListener('click', hideSTip);
    r.appendChild(stipEl);
    placeSTip();
    clearTimeout(stipT);
    stipT = setTimeout(hideSTip, 9000);
    return true;
  }
  function hideSTip() {
    clearTimeout(stipT);
    if (stipEl) stipEl.remove();
    stipEl = null;
  }
  function placeSTip() {
    if (!stipEl) return;
    const a = rd()?.querySelector('.rd-ink [data-ink="share"]');
    if (!a) return hideSTip();
    placePopup(stipEl, a);
  }

  /* ---------- «ink from before goes to the circle»: the one-time sheet (Ink.shareOld moved some pages) ----------
     Never over the pen or another sheet: it waits for a calm moment, «اليوم» or «كتبنا» on screen. */
  let asking = null;
  const calm = () => {
    const V = A.V;
    if (!V || (V.sheets && V.sheets.length) || (A.R && A.R.isOpen && A.R.isOpen()) || document.hidden) return false;
    if (A.Play && A.Play.busy && A.Play.busy()) return false;
    return V.state && (V.state.route === 'home' || V.state.route === 'books') && !!document.querySelector('.shell #screen');
  };
  const pagesN = (n) =>
    n === 1 ? L('صفحة واحدة', '1 page', 'صفحة واحدة') : n === 2 ? L('صفحتين', '2 pages', 'صفحتان') : n <= 10 ? L(`${L.num(n)} صفحات`, `${n} pages`, `${L.num(n)} صفحات`) : L(`${L.num(n)} صفحة`, `${n} pages`, `${L.num(n)} صفحة`);
  /** Tell the member once which ink went to the circle, when nothing else is in the way (else later). */
  UI.askOld = () => {
    const I = K();
    const keys = (I && I.oldAsk && I.oldAsk()) || [];
    if (!keys.length || asking || !calm()) return false;
    const V = A.V;
    let answered = false;
    const answer = (keep) => {
      if (answered) return;
      answered = true;
      const n = I.oldAnswer(keep);
      if (!keep && n) U.toast(U.esc(L(`خطك في ${pagesN(n)} رجع ليك بس`, `Your ink on ${pagesN(n)} is only yours again`, `عاد خطّك في ${pagesN(n)} لك وحدك`)));
    };
    asking = V.sheet({
      title: `${U.icon('users')} ${L('خط إيدك بقى للحلقة', 'Your handwriting now shows to the circle', 'خط يدك أصبح للحلقة')}`,
      cls: 'ink-old',
      html: `<p class="lead">${L(`خطك اللي رسمته قبل كده بقى بيبان للحلقة زي الملاحظات (${pagesN(keys.length)})`, `The ink you drew before now shows to the circle, like notes (${pagesN(keys.length)})`, `خطّك الذي رسمته من قبل أصبح يظهر للحلقة مثل الملاحظات (${pagesN(keys.length)})`)}</p>
        <p class="ink-old-n">${ic('ink')}<span>${L('تقدر تغيّر أي صفحة بعدين من القلم: «الحلقة» أو «ليا بس».', 'You can change any page later from the pen: «Circle» or «Only me».', 'يمكنك تغيير أي صفحة لاحقًا من القلم: «الحلقة» أو «لي وحدي».')}</span></p>
        <div class="row-btns foot"><button class="btn" data-ink-old="ok">${L('تمام', 'OK', 'حسنًا')}</button><button class="btn ghost" data-ink-old="mine">${L('خلّيه ليا بس', 'Keep it to myself', 'أبقِه لي وحدي')}</button></div>`,
      onMount: (body, api) => {
        body.addEventListener('click', (e) => {
          const b = e.target.closest('[data-ink-old]');
          if (!b) return;
          answer(b.dataset.inkOld === 'ok');
          api.close();
        });
      },
    });
    asking.onClose = () => {
      answer(true); // closed without a choice: it stays with the circle (the pen can change any page)
      asking = null;
    };
    return true;
  };
  const askSoon = () => setTimeout(() => UI.askOld(), 700);
  if (A.V) (A.V.after = A.V.after || []).push(askSoon);
  if (A.D && A.D.onChange) A.D.onChange(() => !asking && K() && K().oldAsk && K().oldAsk().length && askSoon());

  /* ---------- the tile in the dock's tool row ---------- */
  UI.tile = () => `<button class="tool tool-ink" data-tool="ink" data-act="tool" title="${T.tile()} (P)">${ic('ink')}<span>${T.tile()}</span></button>`;

  /* ---------- state ---------- */
  let ctx = null;
  let live = false;
  let offInk = null;
  let ro = null;
  let fit = '';
  let trayN = 0; // number of recent colours next to the dot in a wide dock
  let card = null; // { name, el, at: selector of the tile it opened from }
  let tipEl = null;
  let tipTimer = 0;
  let ate = null; // the pointer whose touch on the page only closed a card
  let pressT = 0;
  let pressed = null; // a long press that fired: its element, so its click does nothing
  let colourDraft = null; // { h, s } while «لون جديد» is open

  const rd = () => (ctx && ctx.root ? (ctx.root.matches && ctx.root.matches('.rd') ? ctx.root : ctx.root.querySelector('.rd')) : document.querySelector('#reader .rd, .rd'));
  const strip = () => {
    const r = rd();
    return r && r.querySelector('#rd-ink');
  };
  const land = () => {
    const r = rd();
    return !!(r && r.classList.contains('land'));
  };
  const theme = () => {
    try {
      if (ctx && ctx.theme) return ctx.theme();
    } catch (e) {}
    const r = rd();
    return (r && r.dataset.theme) || 'day';
  };
  const prefs = () => {
    const p = (K() && K().prefs && K().prefs()) || {};
    return p;
  };
  const tool = () => {
    const t = prefs().tool;
    return ['hl', 'pen', 'er', 'las', 'tx', 'sh'].includes(t) ? t : 'pen';
  };
  const tipKey = (p) => (['ball', 'nib', 'pencil'].includes(p.tip) ? p.tip : 'ball');
  const W = () => (K() && K().W) || { pen: [18, 28, 42, 64, 96], hlK: [0.5, 0.75, 1, 1.4, 2], tx: [220, 300, 420], er: [60, 120, 220] };
  const HL = () => (K() && K().HL && K().HL.length ? K().HL : ['#f5c542', '#4fc59a', '#6f9cff', '#ff7aa2', '#b98bff', '#ff9f43']);
  const MAIN = ['hl', 'pen', 'er'];
  const EXTRA = ['las', 'tx', 'sh'];
  const wide = () => fit === 'm' || fit === 'l' || fit === 'top';
  /* the quick tools in the top bar (laptops, a tablet sideways): the folds in force (null: not shown) */
  let qFolds = null;
  const folded = (k) => !!(qFolds && qFolds.includes(k));
  // the widths as a track in the bar (else they are in the dot's card)
  const wBar = () => fit === 'l' || (fit === 'top' && !folded('widths'));
  const colourTool = (t) => t === 'hl' || t === 'pen' || t === 'tx' || t === 'sh' || t === 'las';

  /* the settings the tool that is on draws with: its colour and its width (an index into its list) */
  function cur(t, p = prefs()) {
    const w = W();
    const idx = (list, v, d) => {
      const i = list.indexOf(v);
      if (i >= 0) return i;
      if (typeof v !== 'number' || !v) return d;
      let b = 0;
      list.forEach((x, k) => Math.abs(x - v) < Math.abs(list[b] - v) && (b = k));
      return b;
    };
    if (t === 'hl') {
      const o = p.hl || {};
      return { key: 'hl', c: o.c == null ? 0 : o.c, wi: idx(w.hlK, o.w, 2), list: w.hlK, wk: 'w' };
    }
    if (t === 'pen') {
      const k = tipKey(p);
      const o = p[k] || {};
      return { key: k, c: o.c || (k === 'pencil' ? 'y' : 'k'), wi: idx(w.pen, o.w, k === 'nib' ? 3 : 1), list: w.pen, wk: 'w' };
    }
    if (t === 'tx') {
      const o = p.tx || {};
      return { key: 'tx', c: o.c || 'k', wi: idx(w.tx, o.z, 1), list: w.tx, wk: 'z' };
    }
    if (t === 'sh') {
      const o = p.sh || {};
      return { key: 'sh', c: o.c || 'k', wi: idx(w.pen, o.w, 1), list: w.pen, wk: 'w', f: o.f || 'ln' };
    }
    if (t === 'er') {
      const o = p.er || {};
      return { key: 'er', wi: idx(w.er, o.size, 1), list: w.er, wk: 'size', mode: o.mode === 'p' ? 'p' : 's' };
    }
    return { key: 'las', c: p.lasC || 'k' };
  }
  /** Change the tool's own settings: Ink.set({[key]: {...old, ...patch}}). */
  function setCur(t, patch) {
    const p = prefs();
    const c = cur(t, p);
    K().set({ [c.key]: Object.assign({}, p[c.key] || {}, patch) });
  }

  /* ---------- colours: a code (0–5 the highlighter's, a letter a pen ink, #rrggbb mine) → CSS ---------- */
  const NAMED = { r: ['#d23b3b', '#ff7b72'], b: ['#2f5fd0', '#8ab4ff'], g: ['#1f8a5b', '#5fd19a'], o: ['#d9730d', '#ffa657'], p: ['#7a45c9', '#c39bff'], n: ['#8a5a2b', '#d2a679'], y: ['#6b7280', '#a3acb9'] };
  const PEN_C = ['k', 'r', 'b', 'g', 'o', 'p', 'n', 'y'];
  function css(c) {
    if (typeof c === 'number' || (typeof c === 'string' && /^\d$/.test(c))) return HL()[+c] || HL()[0];
    if (typeof c === 'string' && c[0] === '#') return c;
    if (c === 'k' || !NAMED[c]) return 'var(--pg-ink)';
    const pe = K() && K().PEN && K().PEN[c];
    const night = theme() === 'night';
    if (pe && pe.day) return night ? pe.night || pe.day : pe.day;
    return NAMED[c][night ? 1 : 0];
  }
  const cname = (c) => (typeof c === 'number' || /^\d$/.test(String(c)) ? (HLN[+c] || HLN[0])() : typeof c === 'string' && c[0] === '#' ? `${T.mine()} ${c}` : (INKS[c] || INKS.k)());
  const recentKey = (t) => (t === 'hl' ? 'hl' : 'pen');
  const paletteOf = (t) => (t === 'hl' ? HL().map((_, i) => i) : PEN_C);
  const same = (a, b) => String(a) === String(b);
  function recentOf(t, p = prefs(), fill = 0) {
    const r = ((p.recent || {})[recentKey(t)] || []).filter((c) => c != null).slice(0, 4);
    if (fill) for (const c of paletteOf(t)) if (r.length < fill && !r.some((x) => same(x, c))) r.push(c);
    return r;
  }
  function pickColour(c) {
    const t = tool();
    const p = prefs();
    if (t === 'las') {
      K().set({ lasC: c });
      // recolour the selection itself, even when lasC already held this colour
      const X = A.InkTools;
      if (X && X.recolour && K().sel && K().sel()) X.recolour(c);
    } else setCur(t, { c });
    const rk = recentKey(t);
    const rec = [c, ...((p.recent || {})[rk] || []).filter((x) => !same(x, c))].slice(0, 4);
    K().set({ recent: Object.assign({}, p.recent || {}, { [rk]: rec }) });
  }

  /* ---------- widths, drawn as a sample in the colour ---------- */
  const PX_PEN = [1.5, 2.5, 3.6, 5.2, 7.6];
  const PX_HL = [6, 9, 12, 15, 19];
  const PX_ER = [12, 20, 30];
  function sample(t, i, c) {
    if (t === 'tx') return `<b class="ink-az" style="font-size:${[13, 17, 23][i]}px;color:${css(c)}">${L('أ', 'A', 'أ')}</b>`;
    if (t === 'er') return `<i class="ink-er-ring" style="--d:${PX_ER[i]}px"></i>`;
    const h = t === 'hl' ? PX_HL[i] : PX_PEN[i];
    return `<i class="ink-wl${t === 'hl' ? ' hl' : ''}" style="--h:${h}px;--c:${css(c)}"></i>`;
  }

  /* ---------- the strip ---------- */
  const KEYS = { hl: 1, pen: 2, er: 3, las: 4, tx: 5, sh: 6 };
  function toolTile(k, t, words) {
    const label = T[k]();
    const key = KEYS[k] ? ` (${L.num(KEYS[k])})` : '';
    return `<button type="button" class="ink-t${k === t ? ' on' : ''}" data-ink="${k}" data-g="${k}" aria-pressed="${k === t}" aria-label="${label}" title="${label}${key}">${ic(k)}${words ? `<span>${label}</span>` : ''}</button>`;
  }
  function dotInner(t, p) {
    const c = cur(t, p);
    if (t === 'er') return `<i class="ink-er-ring" style="--d:${c.mode === 'p' ? PX_ER[c.wi] : 22}px"></i>`;
    if (t === 'las') return `<i class="ink-lasdot" style="--c:${css(c.c)}"></i>`;
    if (t === 'tx') return `<b class="ink-az" style="font-size:${[15, 19, 24][c.wi]}px;color:${css(c.c)}">${L('أ', 'A', 'أ')}</b>`;
    const d = t === 'hl' ? 12 + c.wi * 3.5 : 7 + c.wi * 3.6;
    return `<i class="ink-dd${t === 'hl' ? ' hl' : ''}" style="--d:${d}px;--c:${css(c.c)}"></i>`;
  }
  function dotBtn(t, p) {
    const sel = t === 'las' && !(K().sel && K().sel());
    return `<button type="button" class="ink-dot${sel ? ' off' : ''}" data-ink="dot" data-k="${t}" aria-label="${T.dot()}" title="${T.dot()}"${sel ? ' aria-disabled="true"' : ''}>${dotInner(t, p)}</button>`;
  }
  function undoPair() {
    return ['undo', 'redo'].map((k) => {
      const can = k === 'undo' ? K().canUndo() : K().canRedo();
      return `<button type="button" class="ink-b${can ? '' : ' off'}" data-ink="${k}" aria-disabled="${!can}" aria-label="${T[k]()}" title="${T[k]()} (Ctrl+${k === 'undo' ? 'Z' : 'Y'})">${ic(k)}</button>`;
    }).join('');
  }
  function stripHtml() {
    const p = prefs();
    const t = tool();
    const done = `<button type="button" class="ink-done" data-ink="done" title="${T.done()} (Esc)">${ic('done')}<b>${T.done()}</b></button>`;
    const paste = canPaste() ? `<button type="button" class="ink-t" data-ink="paste">${ic('paste')}<span>${T.paste()}</span></button>` : '';
    const finger = p.stylus ? `<label class="ink-finger" title="${T.finger()}"><input type="checkbox" data-ink-finger aria-label="${T.finger()}" ${p.finger ? 'checked' : ''}><span>${L('إصبع', 'Finger', 'إصبع')}</span></label>` : '';
    const history = `<button type="button" class="ink-t" data-ink="hist" title="${T.hist()}">${ic('hist')}<span>${T.hist()}</span></button>`;
    const clear = `<button type="button" class="ink-b ink-trash" data-ink="clear" title="${T.clear()}" aria-label="${T.clear()}">${ic('del')}</button>`;
    const extra = EXTRA.map((k) => toolTile(k, t, true)).join('');
    const actions = sharePill() + history + clear;
    const widths = (fit === 'top' || fit === 'l') && t !== 'las' && (t !== 'er' || cur(t, p).mode === 'p') ? `<div class="ink-wtrack" role="group" aria-label="${T.dot()}">${widthBtns(t, p)}</div>` : '';
    if (fit === 'top') {
      // Keep the reader controls centred and use the free space on either side.
      const aux = document.createElement('div');
      aux.className = 'rd-ink ink-aux';
      aux.innerHTML = `<div class="ink-additions"><div class="ink-context">${extra}</div>${paste}${finger}</div><div class="ink-actions">${actions}</div>`;
      aux.addEventListener('click', onClick);
      aux.addEventListener('change', onChange);
      rd().querySelector('.rd-botrow').appendChild(aux);
      return dotBtn(t, p) + widths + done;
    }
    const pair = undoPair();
    const main = MAIN.map((k) => toolTile(k, t));
    if (!wide()) {
      const rail = fit === 'rail';
      // Match the actual dock, including books where the heading tile is absent.
      if (rail) main.splice(rd().querySelector('.rd-tools .tool-hd') ? 3 : 2, 0, done);
      const tools = rail
        ? main.join('') + dotBtn(t, p) + `<b class="ink-page">${PG(shPage())}</b>`
        : `<div class="ink-pens">${main.join('')}${pair}</div>${done}`;
      const context = paste || finger ? `<div class="ink-context">${paste}${finger}</div>` : '';
      const edit = (rail ? pair : dotBtn(t, p)) + extra + context + `<div class="ink-actions">${actions}</div>`;
      return `<div class="ink-primary">${tools}</div><div class="ink-edit">${edit}</div>`;
    }
    const track = `<div class="ink-track" role="group" aria-label="${T.tile()}">${main.join('')}${EXTRA.map((k) => toolTile(k, t)).join('')}</div>`;
    let tray = dotBtn(t, p);
    if (colourTool(t) && t !== 'las' && trayN) {
      const c = cur(t, p).c;
      const rec = recentOf(t, p, 4);
      if (trayN < rec.length && !rec.slice(0, trayN).some((x) => same(x, c))) rec[trayN - 1] = c; // the one in use always shows
      tray = `<div class="ink-tray">${rec.slice(0, trayN)
        .map((x) => `<button type="button" class="ink-sw${same(x, c) ? ' on' : ''}" data-ink-c="${x}" aria-label="${cname(x)}" aria-pressed="${same(x, c)}"><i style="--c:${css(x)}"></i></button>`)
        .join('')}${dotBtn(t, p)}</div>`;
    }
    return track + tray + widths + `<div class="ink-pair">${pair}</div>` + paste + finger + actions + done;
  }
  function widthBtns(t, p, big) {
    const c = cur(t, p);
    const n = t === 'tx' || t === 'er' ? 3 : 5;
    let h = '';
    for (let i = 0; i < n; i++) h += `<button type="button" class="ink-w${i === c.wi ? ' on' : ''}" data-ink-w="${i}" aria-pressed="${i === c.wi}" aria-label="${(t === 'tx' || t === 'er' ? ZN : WN)[i]()}">${sample(t, i, c.c)}</button>`;
    return h;
  }

  function render() {
    const el = strip();
    if (!el || !live) return;
    el.dataset.fit = fit;
    el.dataset.tool = tool();
    rd().querySelector('.ink-aux')?.remove();
    el.innerHTML = stripHtml();
    const r = rd();
    if (r) {
      r.dataset.inkTool = tool();
      r.style.setProperty('--ink-band', css(cur('hl').c));
    }
    pointer();
    if (ro) {
      ro.disconnect();
      ro.observe(el);
      ro.observe(bottomBar());
    }
    if (card) fillCard();
    placeSTip();
    if (fit === 'top') qSoon(); // the strip's width changed: the quick tools may fold or unfold
  }
  /* the undo and redo tiles and the dot (lasso: faded until something is selected), without rebuilding */
  function refresh() {
    const el = strip();
    if (!el || !live) return;
    const u = el.querySelector('[data-ink="undo"]');
    const r = el.querySelector('[data-ink="redo"]');
    for (const [button, enabled] of [[u, K().canUndo()], [r, K().canRedo()]]) {
      if (!button) continue;
      button.classList.toggle('off', !enabled);
      button.setAttribute('aria-disabled', String(!enabled));
    }
    const d = el.querySelector('[data-ink="dot"]');
    if (d && tool() === 'las') {
      const off = !(K().sel && K().sel());
      d.classList.toggle('off', off);
      if (off) d.setAttribute('aria-disabled', 'true');
      else d.removeAttribute('aria-disabled');
      if (off && card && card.name === 'dot') UI.card(null);
    }
    refreshShare();
    if (card?.name === 'hist') fillCard();
  }

  function measure() {
    const el = strip();
    if (!el || !live) return;
    const w = el.clientWidth;
    const layout = land() ? 'rail' : el.closest('.rd-qt') ? 'top' : w < 310 ? 'xs' : w < 600 ? 's' : w < 1100 ? 'm' : 'l';
    // Recent colours and widths can move into the dot. Never fold a tool or shrink its hit area.
    const n = layout === 'm' || layout === 'l' ? Math.min(4, Math.max(0, Math.floor((w - 650) / 44))) : 0;
    if (fit !== layout || trayN !== n) {
      if (card && !qBusy) UI.card(null);
      fit = layout;
      trayN = n;
      render();
    }
    const bar = bottomBar();
    if (bar && ctx.reserve) ctx.reserve(Math.ceil(rd().getBoundingClientRect().bottom - bar.getBoundingClientRect().top));
    placeCard();
    placeTip();
    placeSTip();
    A.InkTools?.placeBar?.();
  }
  const bottomBar = () => fit === 'rail' ? strip().querySelector('.ink-edit') : rd().querySelector('.rd-bot');

  /* ---------- the cards ---------- */
  function cardHtml(name) {
    const p = prefs();
    const t = tool();
    if (name === 'more') return moreCard(p, t);
    if (name === 'hist') return histCard();
    if (name === 'colour') return colourCard(p, t);
    return dotCard(p, t);
  }
  function swatch(x, c, custom) {
    const on = same(x, c);
    return `<button type="button" class="ink-sw${on ? ' on' : ''}" data-ink-c="${x}"${custom ? ' data-custom="1"' : ''} aria-pressed="${on}" aria-label="${cname(x)}"><i style="--c:${css(x)}"></i></button>`;
  }
  function colourRows(p, t, c) {
    const rows = [];
    const rec = wide() && trayN >= 4 ? [] : recentOf(t, p); // (the strip in the dock folded: the recent colours are here)
    if (rec.length) rows.push(`<div class="ink-row"><small class="ink-cap">${T.recent()}</small><div class="ink-sws big">${rec.map((x) => swatch(x, c)).join('')}</div></div>`);
    const pal = paletteOf(t);
    rows.push(`<div class="ink-sws pal" style="--n:${pal.length > 6 && !wide() ? 4 : pal.length}" role="group" aria-label="${T.dot()}">${pal.map((x) => swatch(x, c)).join('')}</div>`);
    const mine = (p.custom || []).slice(0, 6);
    rows.push(
      `<div class="ink-row"><small class="ink-cap">${T.mine()}</small><div class="ink-sws mine" style="--n:${Math.min(4, mine.length + 1)}">${mine.map((x) => swatch(x, c, 1)).join('')}<button type="button" class="ink-sw ink-add" data-ink="colour" aria-label="${T.newC()}" title="${T.newC()}">${ic('plus')}</button></div></div>`,
    );
    return `<div class="ink-paper">${rows.join('')}</div>`;
  }
  function dotCard(p, t) {
    const c = cur(t, p);
    const a = [];
    const b = [];
    if (t === 'pen') {
      const k = tipKey(p);
      a.push(`<div class="ink-row"><small class="ink-cap">${T.tipRow()}</small><div class="ink-seg" role="radiogroup" aria-label="${T.tipRow()}">${['ball', 'nib', 'pencil'].map((x) => `<button type="button" role="radio" data-ink-tip="${x}" class="${x === k ? 'on' : ''}" aria-checked="${x === k}">${TIPS[x]()}</button>`).join('')}</div></div>`);
    }
    if (t === 'hl' || t === 'pen') {
      const free = t === 'pen' ? !(K().penStraight && K().penStraight()) : !!(K().hlFree && K().hlFree());
      a.push(`<div class="ink-row ink-hlm"><small class="ink-cap">${T.hlWay()}</small><div class="ink-seg" role="radiogroup" aria-label="${T.hlWay()}">${['line', 'free'].map((x) => { const on = (x === 'free') === free; return `<button type="button" role="radio" data-ink-hlm="${x}" class="${on ? 'on' : ''}" aria-checked="${on}">${HLM[x]()}</button>`; }).join('')}</div></div>`);
    }
    if (t === 'sh') {
      a.push(`<div class="ink-seg ink-shapes" role="radiogroup" aria-label="${T.sh()}">${['ln', 'ar', 'rc', 'el'].map((x) => `<button type="button" role="radio" data-ink-f="${x}" class="${x === c.f ? 'on' : ''}" aria-checked="${x === c.f}" aria-label="${SHAPES[x]()}" title="${SHAPES[x]()}">${ic(x)}<small>${SHAPES[x]()}</small></button>`).join('')}</div>`);
    }
    if (t === 'er') {
      a.push(`<div class="ink-seg" role="radiogroup" aria-label="${T.er()}">${['s', 'p'].map((x) => `<button type="button" role="radio" data-ink-er="${x}" class="${x === c.mode ? 'on' : ''}" aria-checked="${x === c.mode}">${ERASE[x]()}</button>`).join('')}</div>`);
      if (c.mode === 'p' && !wBar()) a.push(`<div class="ink-ws ink-paper" role="group" aria-label="${T.er()}">${widthBtns(t, p)}</div>`);
      a.push(`<button type="button" class="ink-clear" data-ink="clear">${ic('del')}<span>${T.clear()}</span></button>`);
      return `<div class="ink-col">${a.join('')}</div>`;
    }
    if (colourTool(t)) b.push(colourRows(p, t, c.c));
    if (t !== 'las' && !wBar()) a.push(`<div class="ink-ws ink-paper" role="group" aria-label="${T.dot()}">${widthBtns(t, p)}</div>`);
    // sideways there is room for two columns: colours on one side, tips and widths on the other
    if (fit === 'rail' && a.length) return `<div class="ink-cols"><div class="ink-col">${b.join('')}</div><div class="ink-col">${a.join('')}</div></div>`;
    const lead = t === 'pen' ? 2 : t === 'sh' || t === 'hl' ? 1 : 0;
    return `<div class="ink-col">${a.slice(0, lead).join('')}${b.join('')}${a.slice(lead).join('')}</div>`;
  }
  function canPaste() {
    const X = A.InkTools;
    try {
      return !!(X && X.canPaste && X.canPaste());
    } catch (e) {
      return false;
    }
  }
  // Only a folded quick-tools group can open this picker before entering ink.
  function moreCard(p, t) {
    return `<div class="ink-tiles">${EXTRA.map((k) => toolTile(k, t, true)).join('')}</div>`;
  }
  const STEP = {
    hl: ['hl', () => L('تظليل', 'Highlight', 'تظليل')],
    pen: ['pen', () => L('خط بالقلم', 'Pen stroke', 'خط بالقلم')],
    nib: ['pen', () => L('خط بالسن العريض', 'Calligraphy stroke', 'خط بالسنّ العريض')],
    pencil: ['pen', () => L('خط بالرصاص', 'Pencil stroke', 'خط بالرصاص')],
    line: ['ln', () => L('خط مستقيم', 'Straight line', 'خط مستقيم')],
    er: ['er', (n) => L(`مسح ${strokes(n || 1)}`, `Erased ${strokes(n || 1)}`, `مسح ${strokes(n || 1)}`)],
    erp: ['er', () => L('مسح حتّة', 'Erased part', 'مسح جزء')],
    move: ['las', () => L('تحريك', 'Move', 'تحريك')],
    size: ['las', () => L('تكبير وتصغير', 'Resize', 'تغيير الحجم')],
    colour: ['las', () => L('تغيير اللون', 'Recolour', 'تغيير اللون')],
    del: ['del', () => L('مسح', 'Delete', 'حذف')],
    paste: ['paste', () => L('لصق', 'Paste', 'لصق')],
    dup: ['dup', () => L('تكرار', 'Duplicate', 'تكرار')],
    tx: ['tx', (s) => (s ? L(`نص: ${s}`, `Text: ${s}`, `نص: ${s}`) : L('نص', 'Text', 'نص'))],
    sh: ['sh', () => L('شكل', 'Shape', 'شكل')],
    clear: ['del', () => L('مسح الصفحة كلها', 'Cleared the page', 'مسح الصفحة كلها')],
    hl2note: ['hl2', () => L('بقى تظليل', 'Made a highlight', 'أصبح تظليلًا')],
  };
  /** A step's label: a key ('pen', 'er:3', 'tx:the words…') said in the member's language, or a sentence as is. */
  UI.say = (label) => {
    const s = String(label || '');
    const i = s.indexOf(':');
    const k = i > 0 ? s.slice(0, i) : s;
    const arg = i > 0 ? s.slice(i + 1) : '';
    const d = STEP[k];
    if (!d) return { g: guess(s), t: s };
    const n = /^\d+$/.test(arg) ? +arg : arg.length > 28 ? arg.slice(0, 27) + '…' : arg;
    return { g: d[0], t: d[1](n) };
  };
  // a label written as a sentence (in any of the three languages): its glyph from its words
  const guess = (s) =>
    /تظليل|ظلّل|highlight/i.test(s) ? 'hl'
      : /^(مسح|امسح|حذف|delete|erase|clear)/i.test(s) ? (/خط|stroke|part|حتّة|جزء/i.test(s) ? 'er' : 'del')
        : /تحريك|حجم|تكبير|لون|move|resize|recolou?r/i.test(s) ? 'las'
          : /^(نص|text)/i.test(s) ? 'tx'
            : /شكل|shape|سهم|arrow|مستطيل|box|دا[يئ]رة|circle/i.test(s) ? 'sh'
              : /لصق|paste/i.test(s) ? 'paste' : /تكرار|كرّر|duplicate/i.test(s) ? 'dup' : 'pen';
  function histCard() {
    const steps = ((K().steps && K().steps()) || []).slice().sort((a, b) => b.n - a.n); // newest first
    const rows = steps.map((s) => {
      const w = UI.say(s.label);
      return `<button type="button" class="ink-hr" data-ink-n="${s.n}">${ic(w.g)}<span dir="auto">${U.esc(w.t)}</span><small>${s.p ? PG(s.p) : ''}</small></button>`;
    });
    return `<div class="ink-col"><b class="ink-ttl">${ic('hist')}${T.hist()}</b>${rows.length ? `<div class="ink-hl">${rows.join('')}</div>` : `<p class="ink-empty">${L('لسه ماعملتش حاجة في الزيارة دي', 'Nothing yet this visit', 'لم تفعل شيئًا بعد في هذه الزيارة')}</p>`}</div>`;
  }
  /* «لون جديد»: two sliders (the colour, its shade) and a preview on the paper */
  function hsl2hex(h, s, l) {
    s /= 100;
    l /= 100;
    const f = (n) => {
      const k = (n + h / 30) % 12;
      const a = s * Math.min(l, 1 - l);
      const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(v * 255).toString(16).padStart(2, '0');
    };
    return `#${f(0)}${f(8)}${f(4)}`;
  }
  const draftHex = () => hsl2hex(colourDraft.h, 72, 18 + colourDraft.s * 0.64);
  function colourCard() {
    if (!colourDraft) colourDraft = { h: 200, s: 50 };
    const hx = draftHex();
    return `<div class="ink-col ink-new"><b class="ink-ttl"><button type="button" class="ink-bk" data-ink="dot" aria-label="${L('رجوع', 'Back')}">${ic('back', 'flip-rtl')}</button>${T.newC()}</b>
      <div class="ink-paper ink-prev"><i style="--c:${hx}"></i><i class="ln" style="--c:${hx}"></i></div>
      <label class="ink-sl"><small class="ink-cap">${L('اللون', 'Colour', 'اللون')}</small><input type="range" class="hue" min="0" max="359" value="${colourDraft.h}" data-ink-h aria-label="${L('اللون', 'Colour', 'اللون')}"></label>
      <label class="ink-sl"><small class="ink-cap">${L('الدرجة', 'Shade', 'الدرجة')}</small><input type="range" class="shade" min="0" max="100" value="${colourDraft.s}" data-ink-s aria-label="${L('الدرجة', 'Shade', 'الدرجة')}" style="--h:${colourDraft.h}"></label>
      <button type="button" class="btn ink-addb" data-ink="add">${ic('plus')}${T.addC()}</button></div>`;
  }
  function onSlide(e) {
    const t = e.target;
    if (!colourDraft || !t.matches('input[type=range]')) return;
    if (t.hasAttribute('data-ink-h')) colourDraft.h = +t.value;
    else colourDraft.s = +t.value;
    const hx = draftHex();
    for (const i of card.el.querySelectorAll('.ink-prev i')) i.style.setProperty('--c', hx);
    const sh = card.el.querySelector('[data-ink-s]');
    if (sh) sh.style.setProperty('--h', colourDraft.h);
  }

  const TITLES = { dot: () => T.dot(), more: () => T.more(), hist: () => T.hist(), colour: () => T.newC() };
  function fillCard() {
    if (!card) return;
    const keep = card.el.querySelector('.ink-hl');
    const top = keep ? keep.scrollTop : 0;
    card.el.querySelector('.ink-cb').innerHTML = cardHtml(card.name);
    const hl = card.el.querySelector('.ink-hl');
    if (hl) hl.scrollTop = top;
    placeCard();
  }
  /** Open a card ('dot' | 'more' | 'hist' | 'colour') from its tile, or close the one that is open (null). */
  UI.card = (name, at) => {
    if (!name) {
      if (card) {
        card.el.remove();
        const o = rd()?.querySelector('.rd-ink [aria-expanded="true"]');
        if (o) o.removeAttribute('aria-expanded');
        const q = qel && qel.querySelector('.qt-box [aria-expanded="true"]'); // a quick pen the card hung under
        if (q) q.removeAttribute('aria-expanded');
      }
      card = null;
      colourDraft = null;
      return;
    }
    const r = rd();
    if (!r || !live) return;
    if (name === 'dot' && tool() === 'las' && !(K().sel && K().sel())) return;
    const from = at || (card && name === 'colour' ? card.at : name === 'dot' ? '[data-ink="dot"]' : name === 'hist' ? '[data-ink="hist"]' : '[data-ink="las"]');
    if (card) {
      card.el.remove();
      card = null;
    }
    if (name !== 'colour') colourDraft = null;
    hideTip();
    hideSTip();
    const el = document.createElement('div');
    el.className = 'ink-card';
    el.dataset.card = name;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-label', TITLES[name] ? TITLES[name]() : name);
    el.innerHTML = '<div class="ink-cb"></div><i class="ink-arrow" aria-hidden="true"></i>';
    el.addEventListener('click', onClick);
    el.addEventListener('input', onSlide);
    el.addEventListener('change', onChange);
    el.addEventListener('pointerdown', onPress);
    el.addEventListener('contextmenu', (e) => e.target.closest('[data-custom]') && e.preventDefault());
    r.appendChild(el);
    card = { name, el, at: from };
    const o = anchorEl();
    if (o) o.setAttribute('aria-expanded', 'true');
    fillCard();
  };
  UI.cardOpen = () => (card ? card.name : null);
  /** For Ink.back(): the phone's back button closes the card first. True when it did. */
  UI.back = () => {
    if (card) {
      UI.card(null);
      return true;
    }
    hideTip();
    return false;
  };
  /** True when this pointer's touch on the page only closed a card (the engine then draws nothing for a tap). */
  UI.ate = (e) => !!(ate != null && e && (e.pointerId === ate || e === ate));

  function anchorEl() {
    if (!card) return null;
    const q = qel && qel.isConnected && card.at ? qel.querySelector(`.qt-box ${card.at}`) : null; // a quick tile (undo, «⋯»)
    return rd()?.querySelector(`.rd-ink ${card.at}`) || q || strip();
  }
  function placeCard() {
    if (card) placePopup(card.el, anchorEl());
  }
  // Bound both the cards and the sharing tip to the page area, even with two edit rows.
  function placePopup(el, a) {
    if (!a) return;
    const r = rd();
    const R = r.getBoundingClientRect();
    const top = r.querySelector('.rd-top').getBoundingClientRect();
    const bot = r.querySelector('.rd-bot').getBoundingClientRect();
    const ar = a.getBoundingClientRect();
    const rail = fit === 'rail';
    const side = rail && !!a.closest('.ink-primary');
    const down = !!a.closest('.rd-top');
    const left = rail ? Math.min(top.right, bot.right) + 10 : R.left + 8;
    const right = rail ? Math.max(top.left, bot.left) - 10 : R.right - 8;
    const y0 = (rail ? R.top : top.bottom) + 8;
    const y1 = bottomBar().getBoundingClientRect().top - 10;
    const arrow = el.querySelector('.ink-arrow');
    el.classList.toggle('side', side);
    el.classList.toggle('down', down);
    el.style.maxWidth = (right - left) + 'px';
    el.style.maxHeight = (y1 - y0) + 'px';
    const w = el.offsetWidth, h = el.offsetHeight;
    const cx = ar.left + ar.width / 2, cy = ar.top + ar.height / 2;
    const onLeft = bot.left < top.left;
    const x = side ? (onLeft ? left : right - w) : Math.max(left, Math.min(right - w, cx - w / 2));
    const y = side ? Math.max(y0, Math.min(y1 - h, cy - h / 2)) : down ? y0 : y1 - h;
    el.style.left = Math.round(x - R.left) + 'px';
    el.style.top = Math.round(y - R.top) + 'px';
    el.dataset.side = onLeft ? 'l' : 'r';
    arrow.style.left = side ? '' : Math.round(Math.max(16, Math.min(w - 16, cx - x)) - 7) + 'px';
    arrow.style.top = side ? Math.round(Math.max(16, Math.min(h - 16, cy - y)) - 7) + 'px' : '';
  }

  const TIP = {
    fingers: [2, () => L('صباع واحد يكتب · صباعين يحرّكوا الصفحة', 'One finger writes · two fingers move the page', 'إصبع واحد يكتب · إصبعان يحرّكان الصفحة')],
    hold: [1, () => L('اثبت في آخر الخط لحظة، يتعدل لوحده', 'Hold still at the end of a line and it straightens', 'اثبت في آخر الخط لحظة، فيستقيم وحده')],
    mouse: [2, () => L('اسحب بالماوس تكتب · العجلة تحرّك الصفحة', 'Drag with the mouse to write · the wheel moves the page', 'اسحب بالفأرة لتكتب · العجلة تحرّك الصفحة')],
    stylus: [1, () => L('القلم يكتب · صباعك يحرّك الصفحة', 'The stylus writes · your finger moves the page', 'القلم يكتب · إصبعك يحرّك الصفحة')],
  };
  /** Show a tip ('fingers' | 'hold' | 'mouse' | 'stylus') if it has not had its turns on this device (force: again
      anyway, for the scroll-by-mistake guard). Counts are kept in inkPrefs.tips. True when it showed. */
  UI.tip = (name, force) => {
    const d = TIP[name];
    const r = rd();
    if (!d || !r || !live) return false;
    const p = prefs();
    const tips = Object.assign({}, p.tips || {});
    if (!force && (tips[name] || 0) >= d[0]) return false;
    if (card) return false;
    tips[name] = (tips[name] || 0) + 1;
    K().set({ tips });
    hideTip();
    hideSTip();
    tipEl = document.createElement('div');
    tipEl.className = 'ink-tip';
    tipEl.dataset.tip = name;
    tipEl.setAttribute('role', 'status');
    tipEl.innerHTML = `${ic(name === 'hold' ? 'ln' : name === 'mouse' ? 'pen' : 'ink')}<span>${d[1]()}</span>`;
    tipEl.addEventListener('click', hideTip);
    r.appendChild(tipEl);
    placeTip();
    clearTimeout(tipTimer);
    tipTimer = setTimeout(hideTip, 6500);
    return true;
  };
  function hideTip() {
    clearTimeout(tipTimer);
    if (tipEl) tipEl.remove();
    tipEl = null;
  }
  function placeTip() {
    if (!tipEl) return;
    const r = rd();
    const bot = r && r.querySelector('.rd-bot');
    if (!bot) return;
    const R = r.getBoundingClientRect();
    const bar = bottomBar().getBoundingClientRect();
    tipEl.style.left = Math.round((R.width - tipEl.offsetWidth) / 2) + 'px';
    tipEl.style.bottom = Math.round(R.bottom - bar.top + 10) + 'px';
  }
  const mouseOnly = () => {
    try {
      return matchMedia('(pointer: fine)').matches && !matchMedia('(any-pointer: coarse)').matches;
    } catch (e) {
      return false;
    }
  };

  /* ---------- the pointer's shape over the page (§3.6) ---------- */
  function pointer() {
    const r = rd();
    if (!r) return;
    const t = tool();
    let c = 'crosshair';
    if (t === 'tx') c = 'text';
    else if (t === 'las') c = 'default';
    else if (t === 'er') {
      const e = cur('er');
      const pg = r.querySelector('.pg');
      const pw = (pg && pg.getBoundingClientRect().width) || 600;
      const d = Math.round(Math.max(10, Math.min(96, e.mode === 'p' ? (e.list[e.wi] / 10000) * pw * 2 : 22)));
      const h = d / 2 + 1;
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${d + 2}' height='${d + 2}'><circle cx='${h}' cy='${h}' r='${d / 2}' fill='none' stroke='white' stroke-width='3'/><circle cx='${h}' cy='${h}' r='${d / 2}' fill='rgba(0,0,0,.06)' stroke='%23333' stroke-width='1.3'/></svg>`;
      c = `url("data:image/svg+xml,${svg.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, "'")}") ${Math.round(h)} ${Math.round(h)}, cell`;
    }
    r.style.setProperty('--ink-cur', c);
  }

  /* ---------- clicks, presses, keys ---------- */
  function clearPage() {
    const I = K();
    const b = ctx && ctx.bookId;
    const pg = ctx?.cur?.();
    if (!pg) return;
    const doc = b && I.get && I.get(b, pg);
    const ids = doc && Array.isArray(doc.s) ? doc.s.map((x) => x.i) : [];
    UI.card(null);
    if (!ids.length) return U.toast(L(`مفيش خط ليك في ${PG(pg)}`, `No ink of yours on ${PG(pg)}`, `لا خط لك في ${PG(pg)}`));
    const n = L.num(pg);
    const question = L(`أمسح خطّي كله من صفحة ${n}؟`, `Erase all my handwriting on page ${n}?`, `هل أمسح كل خطّي من الصفحة ${n}؟`);
    A.V.sheet({
      title: question,
      html: `<div class="row-btns end"><button class="btn ghost" data-no autofocus>${L('إلغاء', 'Cancel', 'إلغاء')}</button><button class="btn rubric" data-yes>${L('امسح', 'Erase', 'امسح')}</button></div>`,
      onMount(body, sheet) {
        body.addEventListener('click', (e) => {
          if (!e.target.closest('[data-yes], [data-no]')) return;
          sheet.close();
          if (!e.target.closest('[data-yes]') || !live || b !== shBook()) return;
          if (I.apply(b, pg, { rm: ids, add: [], label: 'clear' }) !== false) U.toast(L(`اتمسح خطّك في ${PG(pg)} — «رجّع» يرجّعه`, `Your ink on ${PG(pg)} is erased — «Undo» brings it back`, `مُسح خطّك في ${PG(pg)} — «تراجع» يعيده`));
        });
      },
    });
  }
  function pickTool(k) {
    K().set({ tool: k });
    render();
  }
  function onClick(e) {
    const b = e.target.closest('button, [data-ink-c]');
    if (!b) return;
    if (pressed && pressed === b) {
      pressed = null;
      e.preventDefault();
      return;
    }
    pressed = null;
    const k = b.dataset.ink;
    const t = tool();
    const inCard = !!b.closest('.ink-card');
    if (b.hasAttribute('data-ink-c')) {
      const v = b.dataset.inkC;
      pickColour(/^\d$/.test(v) ? +v : v);
      return render();
    }
    if (b.hasAttribute('data-ink-w')) {
      const i = +b.dataset.inkW;
      const c = cur(t);
      if (t === 'las' || !c.list) return;
      setCur(t, { [c.wk]: c.list[i] });
      return render();
    }
    if (b.hasAttribute('data-ink-tip')) {
      K().set({ tip: b.dataset.inkTip });
      return render();
    }
    if (b.hasAttribute('data-ink-hlm')) {
      if (t === 'pen') K().setPenStraight(b.dataset.inkHlm === 'line');
      else if (K().setHlFree) K().setHlFree(b.dataset.inkHlm === 'free');
      return render();
    }
    if (b.hasAttribute('data-ink-f')) {
      setCur('sh', { f: b.dataset.inkF });
      return render();
    }
    if (b.hasAttribute('data-ink-er')) {
      setCur('er', { mode: b.dataset.inkEr });
      return render();
    }
    if (b.hasAttribute('data-ink-n')) {
      const n = +b.dataset.inkN;
      UI.card(null);
      if (K().undoTo && K().useUndo) K().useUndo();
      if (K().undoTo) K().undoTo(n);
      return refresh();
    }
    if (!k) return;
    if (MAIN.includes(k) || EXTRA.includes(k)) {
      if (inCard) {
        UI.card(null);
        return pickTool(k);
      }
      if (k === t) return UI.card(card && card.name === 'dot' ? null : 'dot', `[data-ink="${k}"]`); // a second tap: its card
      if (card) UI.card(null);
      return pickTool(k);
    }

    if (k === 'dot') {
      if (inCard) return UI.card('dot', card ? card.at : undefined); // back from «لون جديد»
      if (b.classList.contains('off')) return;
      return UI.card(card && card.name === 'dot' ? null : 'dot', '[data-ink="dot"]');
    }
    if (k === 'colour') return UI.card('colour');
    if (k === 'add') {
      const hx = draftHex();
      const p = prefs();
      const mine = [...(p.custom || []).filter((x) => x !== hx), hx].slice(-6);
      K().set({ custom: mine });
      pickColour(hx);
      UI.card('dot', card ? card.at : undefined);
      return render();
    }
    if (k === 'undo') {
      if (inCard || b.classList.contains('off')) return;
      if (K().useUndo) K().useUndo();
      K().undo();
      return refresh();
    }
    if (k === 'redo') {
      if (b.classList.contains('off')) return;
      if (K().useUndo) K().useUndo();
      K().redo();
      if (inCard) UI.card(null);
      return refresh();
    }
    if (k === 'hist') return UI.card(card?.name === 'hist' ? null : 'hist', '[data-ink="hist"]');
    if (k === 'paste') {
      UI.card(null);
      if (A.InkTools && A.InkTools.paste) A.InkTools.paste(shPage());
      return;
    }
    if (k === 'clear') return clearPage();
    if (k === 'share') return flipShare();
    if (k === 'done') {
      UI.card(null);
      if (ctx && ctx.exit) ctx.exit();
    }
  }
  function onChange(e) {
    if (e.target.matches('[data-ink-finger]')) K().set({ finger: e.target.checked });
  }
  /* a long press: on undo opens history, on one of my colours removes it */
  function onPress(e) {
    const b = e.target.closest('[data-ink="undo"], [data-custom]');
    clearTimeout(pressT);
    if (!b || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const x0 = e.clientX;
    const y0 = e.clientY;
    const stop = () => {
      clearTimeout(pressT);
      removeEventListener('pointerup', stop, true);
      removeEventListener('pointercancel', stop, true);
      removeEventListener('pointermove', far, true);
    };
    const far = (m) => Math.hypot(m.clientX - x0, m.clientY - y0) > 10 && stop();
    addEventListener('pointerup', stop, true);
    addEventListener('pointercancel', stop, true);
    addEventListener('pointermove', far, true);
    pressT = setTimeout(() => {
      stop();
      pressed = b;
      setTimeout(() => pressed === b && (pressed = null), 900);
      U.buzz(12);
      if (b.dataset.ink === 'undo') return UI.card('hist', '[data-ink="undo"]');
      const hx = b.dataset.inkC;
      const p = prefs();
      K().set({ custom: (p.custom || []).filter((x) => x !== hx) });
      U.toast(L('اتشال اللون من ألوانك', 'Colour removed from yours', 'أُزيل اللون من ألوانك'));
      render();
    }, 550);
  }
  /* a touch anywhere outside the open card closes it; on the page it closes it a moment later, so the engine
     still sees the card open at its own pointerdown and keeps a tap from drawing (UI.ate tells it too) */
  function onDocDown(e) {
    ate = null;
    if (!card) return;
    if (e.target.closest('.ink-card')) return;
    const o = anchorEl();
    if (o && o.contains(e.target) && o !== strip()) return; // its own tile toggles it on click
    if (e.target.closest('.rd-pages, .rd-scroll')) {
      ate = e.pointerId;
      setTimeout(() => UI.card(null), 0);
    } else UI.card(null);
  }
  function onKey(e) {
    if (!live) return;
    if (e.key === 'Escape' && card) {
      e.preventDefault();
      e.stopPropagation();
      const back = card.name === 'colour';
      if (back) UI.card('dot', card.at);
      else UI.card(null);
    }
  }
  function onStack() {
    refresh();
  }
  function onResize() {
    if (!live) return;
    measure();
    pointer();
  }

  /* ---------- on and off (called from Ink.mode) ---------- */
  /** Show the strip: fills #rd-ink, puts «تم» where the layout wants it, shows the first tip. */
  UI.show = (c) => {
    if (c) ctx = c;
    const r = rd();
    if (!r) return;
    let el = r.querySelector('#rd-ink');
    if (!el) {
      const row = r.querySelector('.rd-botrow');
      if (!row) return;
      el = document.createElement('div');
      el.className = 'rd-ink';
      el.id = 'rd-ink';
      row.appendChild(el);
    }
    if (!el.classList.contains('rd-ink')) el.classList.add('rd-ink');
    el.setAttribute('role', 'toolbar');
    el.setAttribute('aria-label', T.tile());
    el.hidden = false;
    if (!live) {
      live = true;
      el.addEventListener('click', onClick);
      el.addEventListener('change', onChange);
      el.addEventListener('pointerdown', onPress);
      document.addEventListener('pointerdown', onDocDown, true);
      document.addEventListener('keydown', onKey, true);
      ctx.sc?.addEventListener('scroll', A.InkTools.placeBar, { passive: true });
      addEventListener('resize', onResize);
      if (K().on) offInk = K().on((what) => (what === 'stack' ? onStack() : what === 'sel' ? refresh() : what === 'doc' ? refresh() : what === 'mode' ? null : render()));
      if (window.ResizeObserver) {
        ro = new ResizeObserver(() => requestAnimationFrame(measure));
        ro.observe(el);
      }
    }
    fit = '';
    // laptops, a tablet sideways: the strip joins the quick tools in the top bar
    if (qel && qel.isConnected && r.classList.contains('qt-in') && el.parentNode !== qel) qel.appendChild(el);
    measure();
    qMeasure();
    const p = prefs();
    setTimeout(() => {
      if (!live) return;
      if (p.stylus && !(p.tips || {}).stylus) UI.tip('stylus');
      else UI.tip(mouseOnly() ? 'mouse' : 'fingers');
      showSTip(); // (only when no other tip showed: else on a later visit)
    }, 350);
  };
  /** Hide the strip and everything that floats with it. */
  UI.hide = () => {
    const el = strip();
    UI.card(null);
    hideTip();
    hideSTip();
    rd()?.querySelector('.ink-aux')?.remove();
    if (live) {
      live = false;
      if (el) {
        el.removeEventListener('click', onClick);
        el.removeEventListener('change', onChange);
        el.removeEventListener('pointerdown', onPress);
      }
      document.removeEventListener('pointerdown', onDocDown, true);
      document.removeEventListener('keydown', onKey, true);
      ctx.sc?.removeEventListener('scroll', A.InkTools.placeBar);
      removeEventListener('resize', onResize);
      if (offInk) offInk();
      offInk = null;
      if (ro) ro.disconnect();
      ro = null;
    }
    if (el) {
      el.hidden = true;
      el.innerHTML = '';
    }
    const r = rd();
    if (r) {
      if (ctx?.reserve) ctx.reserve(0);
      delete r.dataset.inkTool;
      r.style.removeProperty('--ink-cur');
    }
    fit = '';
    qSoon();
  };

  /* Quick tools in the top bar on laptops and wide tablets. During inking keep all
     tools and undo/redo visible. The reading tools and spare pens yield first. */
  let qel = null;
  let qro = null;
  let qmo = null;
  let qoff = null;
  let qBusy = false;
  let qRaf = 0;
  const QMIN = 1000;
  const TITLE_MIN = 160;
  const TITLE_MIN_PEN = 105; // with the pen on the title gives more room, so 1024 keeps all 3+3 quick pens
  const canInk = () => !(A.D && A.D.canWrite && !A.D.canWrite());
  const qWide = () => {
    const r = rd();
    return !!(r && !land() && r.clientWidth >= QMIN);
  };
  /* a tablet either way (its short side ≥600px; a phone's is less): no slider there either (owner, 2026-11-29), the
     page box stays; the quick tools still come up only where they fit (≥1000px), else the dock keeps them */
  const qTab = () => !!rd() && !land() && Math.min(window.innerWidth, window.innerHeight) >= 600;
  /* pen-shaped tiles (filled with the colour: --c on the button) */
  const PENS = {
    hl: '<path class="qf" d="M7.2 9.6V4.4L12.8 2.2v7.4z"/><path class="qb" d="M5.6 9.6h8.8v3.2H5.6z"/><rect class="qf" x="4.2" y="12.8" width="11.6" height="16.8" rx="2.6"/><rect class="qh" x="4.2" y="17.4" width="11.6" height="4.2"/><rect class="qo" x="4.2" y="12.8" width="11.6" height="16.8" rx="2.6"/>',
    pen: '<path class="qf" d="M10 1.6 7.3 9.2h5.4z"/><path class="qb" d="M6.8 9.2h6.4v4H6.8z"/><rect class="qf" x="6.4" y="13.2" width="7.2" height="16.4" rx="2.2"/><rect class="qh" x="6.4" y="16" width="7.2" height="1.6"/><rect class="qo" x="6.4" y="13.2" width="7.2" height="16.4" rx="2.2"/>',
  };
  const penGlyph = (k) => `<svg class="qt-pg" viewBox="0 0 20 32" aria-hidden="true">${PENS[k]}</svg>`;
  /* the colours of a quick pen: its last three (the one in use always among them) */
  function pensOf(k, p) {
    const c = cur(k, p).c;
    const r = recentOf(k, p, 3).slice(0, 3);
    if (!r.some((x) => same(x, c))) r[r.length - 1] = c;
    return r.map((x) => ({ x, me: same(x, c) }));
  }
  function qRender() {
    if (!qel || !qel.isConnected) return;
    const box = qel.querySelector('.qt-box');
    const r = rd();
    if (!box || !r) return;
    if (!qWide() || qel.hidden) return void (box.innerHTML = '');
    const mode = r.dataset.mode;
    const on = mode === 'ink';
    const p = prefs();
    const t = tool();
    const Hd = A.Hd;
    const read = [['hl', U.icon('hl'), L('ظلّل', 'Highlight'), L('ظلّل', 'Highlight'), 'H'], ['pin', U.icon('pin'), L('ملاحظة', 'Note'), L('ملاحظة', 'Note'), 'N']];
    if (Hd && Hd.canAdd && ctx && Hd.canAdd(ctx.bookId)) read.push(['head', Hd.icon(1), L('عنوان', 'Heading', 'عنوان'), L('عنوان للفهرس', 'A heading for the contents', 'عنوان للفهرس'), '']);
    let h = `<div class="qt-g qt-read" role="group">${read
      .map(([k, g, w, lbl, key]) => `<button type="button" class="qt-t qt-rt${mode === k ? ' on' : ''}" data-act="tool" data-tool="${k}" aria-pressed="${mode === k}" aria-label="${lbl}" title="${lbl}${key ? ` (${key})` : ''}">${g}<span>${w}</span></button>`)
      .join('')}</div>`;
    if (canInk()) {
      const pens = (k) => {
        const ps = pensOf(k, p);
        const p3 = ps.length > 2 ? ps.map((o) => o.me).lastIndexOf(false) : -1; // the one that goes first (q-pens2)
        return ps
          .map(({ x, me }, i) => {
            const lit = on && t === k && me;
            const lbl = `${T[k]()}: ${cname(x)}`;
            return `<button type="button" class="qt-p${me ? ' cur' : ''}${i === p3 ? ' qt-p3' : ''}${lit ? ' on' : ''}" data-qk="${k}" data-c="${x}" style="--c:${css(x)}" aria-pressed="${lit}" aria-label="${lbl}" title="${lbl}${me && (!on || t === k) ? (on ? ` (${L.num(KEYS[k])})` : ' (P)') : ''}">${penGlyph(k)}</button>`;
          })
          .join('');
      };
      const tl = (k, cls = '') => {
        const lit = on && t === k;
        return `<button type="button" class="qt-t${cls}${lit ? ' on' : ''}" data-qk="${k}" data-g="${k}" aria-pressed="${lit}" aria-label="${T[k]()}" title="${T[k]()}${on ? ` (${L.num(KEYS[k])})` : ''}">${ic(k)}</button>`;
      };
      const mx = on && EXTRA.includes(t);
      const ub = (k) => {
        const can = k === 'undo' ? K().canUndo && K().canUndo() : K().canRedo && K().canRedo();
        return `<button type="button" class="qt-t qt-${k}${can ? '' : ' off'}" data-qk="${k}" data-ink="${k}" aria-disabled="${!can}" aria-label="${T[k]()}" title="${T[k]()} (Ctrl+${k === 'undo' ? 'Z' : 'Y'})">${ic(k)}</button>`;
      };
      h += `<div class="qt-g qt-pens" role="group" aria-label="${T.tile()}">${pens('hl')}<i class="qt-sep" aria-hidden="true"></i>${pens('pen')}</div>`;
      h += `<div class="qt-g qt-tools" role="group">${tl('er')}${tl('las', ' qt-x')}${tl('tx', ' qt-x')}${tl('sh', ' qt-x')}<button type="button" class="qt-t qt-more${mx ? ' on' : ''}" data-qk="more" data-g="${mx ? t : 'more'}" aria-pressed="${mx}" aria-label="${mx ? `${T.more()}: ${T[t]()}` : T.more()}" title="${T.more()}">${ic(mx ? t : 'more')}</button></div>`;
      h += `<div class="qt-g qt-ur" role="group">${ub('undo')}${ub('redo')}</div>`;
    }
    box.innerHTML = h;
    if (card) {
      const o = anchorEl();
      if (o && card.at && o.matches && o.matches(card.at)) o.setAttribute('aria-expanded', 'true');
    }
  }
  /* the room the quick tools have: the bar less its other buttons and the title's 160px (or tmin) */
  function qRoom(top, tmin = TITLE_MIN) {
    const cs = getComputedStyle(top);
    const gap = parseFloat(cs.columnGap) || 0;
    let w = top.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
    let n = 0;
    for (const c of top.children) {
      if (c === qel) continue;
      const s = getComputedStyle(c);
      if (s.display === 'none' || s.position === 'absolute' || s.position === 'fixed' || c.classList.contains('rd-hstrip')) continue;
      n++;
      if (c.classList.contains('rd-title')) w -= Math.min(tmin, Math.max(0, ...[...c.children].filter((x) => !x.classList.contains('rd-hstrip')).map((x) => x.scrollWidth)));
      else w -= c.offsetWidth + (parseFloat(s.marginLeft) || 0) + (parseFloat(s.marginRight) || 0);
    }
    return w - gap * n; // (the group's own margins are auto: they take what is left)
  }
  let qMiss = null; // the room and the tool with which even the last fold did not fit (not tried again)
  function qMeasure() {
    cancelAnimationFrame(qRaf);
    const r = rd();
    if (qBusy || !r || !qel || !qel.isConnected) return;
    qBusy = true;
    try {
      const top = r.querySelector('.rd-top');
      const wideNow = qWide() && !!top;
      r.classList.toggle('wtools', wideNow || qTab()); // toggle with a force: no change, no mutation
      const s = strip();
      let folds = null;
      if (wideNow) {
        const room = qRoom(top);
        const roomPen = live ? qRoom(top, TITLE_MIN_PEN) : room; // the title gives way to 105px for the pens only
        const memo = [Math.round(room), live, live ? tool() + cur('er').mode : '', r.dataset.mode].join('|');
        if (memo !== qMiss) {
          qel.hidden = false;
          const box = qel.querySelector('.qt-box');
          if (box && !box.firstChild) qRender();
          if (live && s && s.parentNode !== qel) {
            qel.appendChild(s);
            measure();
          }
          qel.classList.toggle('pen', live);
          // what gives way, in turn: with the pen on the widths go into the dot's card, the reading tools step aside
          // and lasso/text/shapes move to the dock before the pens shrink. With ink off, undo and redo go last.
          const order = live ? ['widths', 'words', 'read', 'extras', 'pens2', 'pens1'] : ['words', 'pens1', 'extras', 'ur'];
          let lvl;
          for (lvl = 0; lvl <= order.length; lvl++) {
            for (const k of ['widths', 'words', 'read', 'extras', 'pens2', 'pens1', 'ur']) qel.classList.toggle('q-' + k, order.indexOf(k) >= 0 && order.indexOf(k) < lvl);
            if (qel.offsetWidth <= (live && lvl > order.indexOf('read') ? roomPen : room) + 0.5) break;
          }
          folds = lvl <= order.length ? order.slice(0, lvl) : null;
          qMiss = folds ? null : memo;
        }
      }
      if (!folds) {
        qel.hidden = true;
        const box = qel.querySelector('.qt-box');
        if (box && box.firstChild) box.innerHTML = ''; // no second «ظلّل» hidden in the page where the dock has one
        if (s && s.parentNode === qel) {
          const row = r.querySelector('.rd-botrow');
          if (row) row.appendChild(s);
          if (live) measure();
        }
      }
      r.classList.toggle('qt-in', !!folds);
      const key = folds ? folds.join() : '-';
      if (key !== (qFolds ? qFolds.join() : '-')) {
        qFolds = folds;
        qel.dataset.q = key;
        if (live && fit === 'top' && card && (card.name === 'dot' || card.name === 'more')) fillCard();
      }
      if (card) placeCard();
    } finally {
      qBusy = false;
    }
  }
  function qSoon() {
    cancelAnimationFrame(qRaf);
    qRaf = requestAnimationFrame(qMeasure);
  }
  const qEnter = () => ctx && ctx.enter && ctx.enter();
  function onQuick(e) {
    const b = e.target.closest('button[data-qk]');
    if (!b) return; // «ظلّل», «ملاحظة», «عنوان»: the reader's own (data-act="tool")
    if (pressed && pressed === b) {
      pressed = null;
      e.preventDefault();
      return;
    }
    pressed = null;
    const k = b.dataset.qk;
    const I = K();
    if (k === 'undo' || k === 'redo') {
      if (b.classList.contains('off')) return;
      if (card) UI.card(null);
      if (I.useUndo) I.useUndo();
      I[k]();
      qRender();
      return refresh();
    }
    const was = live;
    if (k === 'more') {
      if (!was) qEnter(), qMeasure();
      if (!live) return;
      return UI.card('more', qel.hidden ? '[data-ink="las"]' : '[data-qk="er"]');
    }
    const v = b.dataset.c;
    const c = v == null ? null : /^\d$/.test(v) ? +v : v;
    // a tap on the lit pen: its colour card (the dot's), hung under that pen; a tap again closes it
    if (was && tool() === k && (c == null || same(cur(k).c, c))) return UI.card(card && card.name === 'dot' ? null : 'dot', c == null ? '[data-ink="dot"]' : `.qt-p[data-qk="${k}"].cur`);
    if (card) UI.card(null);
    if (c != null) setCur(k, { c });
    if (tool() !== k) I.set({ tool: k });
    if (!was) qEnter();
    else render();
  }
  /** The reader opened a book: fill the quick tools' place in its top bar (#rd-qt) and keep them measured. */
  UI.quick = (c) => {
    if (!c || !c.root) return;
    if (!live) ctx = c;
    if (qro) qro.disconnect();
    if (qmo) qmo.disconnect();
    qro = qmo = null;
    qel = c.root.querySelector('#rd-qt');
    qFolds = qMiss = null;
    if (!qel) return;
    qel.setAttribute('role', 'toolbar');
    qel.setAttribute('aria-label', L('أدوات', 'Tools', 'أدوات'));
    qel.innerHTML = '<div class="qt-box"></div>';
    qel.addEventListener('click', onQuick);
    qel.addEventListener('pointerdown', onPress);
    if (!qoff && K() && K().on)
      qoff = K().on((what) => {
        if (!qel || !qel.isConnected || what === 'sel') return;
        qRender();
        qSoon();
      });
    if (window.ResizeObserver) {
      qro = new ResizeObserver(qSoon);
      qro.observe(c.root);
      for (const s of ['.rd-acts', '.rd-top']) {
        const e = c.root.querySelector(s);
        if (e) qro.observe(e);
      }
    }
    if (window.MutationObserver) {
      // a reading tool on or off, the paper's colour (turning sideways resizes: the ResizeObserver)
      qmo = new MutationObserver(() => {
        qRender();
        qSoon();
      });
      qmo.observe(c.root, { attributes: true, attributeFilter: ['data-mode', 'data-theme'] });
    }
    qRender();
    qMeasure();
  };
  UI._quick = () => ({ level: qFolds ? qFolds.length : -1, folds: qFolds ? qFolds.slice() : null, wide: !!(rd() && rd().classList.contains('wtools')), shown: !!(qel && !qel.hidden) });
  /* for tests */
  UI._state = () => ({ live, fit, card: card && card.name, tip: tipEl && tipEl.dataset.tip, stip: !!stipEl, share: shState() });
})();
