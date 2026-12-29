/* «دفتر ملاحظاتي»: everything I wrote in the books, and what I brought in from Kindle or a backup (export.js).
   Three ways to look: by book (covers → the book's notes by page, in its portions), all of them newest first,
   and ⭐ my favourites (anyone's notes, priv.stars[id] = time). On top, «اقتباس من زمان»: an older quote of
   mine, a different one each day. Export and import start from the ⋯ here and from a book's ⋯.
   Pictures (R2): a book's view has a row «🖼 صور الكتاب N» («صوري» on a private book) → A.Pics.gridSheet (R3: the
   book page's «الصور» tab; «صوري» = that tab in a sheet); a book
   with pictures I posted and no notes still stands on the shelf (🖼 on its cover). A picture restored from a backup is
   an ordinary line of mine («📷 caption», `pic` in S.myNotes): its card shows the place's label (📍) for its page. */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const S = A.S;
  const D = A.D;
  const G = A.G;
  const V = A.V;
  const esc = U.esc;
  const icon = U.icon;

  const VIEWS = ['books', 'all', 'stars'];
  const PAGE = 60;
  let shown = PAGE;
  const open = new Set(); // long texts unfolded
  const norm = (t) => A.Imp.key(String(t || ''), '').replace(/\|$/, '');
  const bookOf = (id) => (id && ((D.book ? D.book(id) : S.books.get(id)) || (S.gone && S.gone.get(id)))) || null;
  const removed = () => L('كتاب اتشال', 'Removed book', 'كتاب محذوف');

  /* ---------- the notes ---------- */
  /* src: 'c' the circle's notes, 'p' my private ones (priv.notes), 'm' brought in (S.myNotes). */
  const fromCircle = (n) => Object.assign({}, n, { src: 'c', priv: false });
  const fromPriv = (id, n) => Object.assign({ id, by: S.me }, n, { src: 'p', priv: true });
  const fromMine = (n) => Object.assign({ by: S.me }, n, { src: 'm', priv: true });
  /* A note anywhere, by id (the circle's, my private ones, the ones I brought in). */
  V.noteById = (id) => {
    if (!id) return null;
    const c = S.notes.get(id);
    if (c) return fromCircle(c);
    const p = S.priv && S.priv.notes && S.priv.notes[id];
    if (p) return fromPriv(id, p);
    const m = S.myNotes && S.myNotes.get(id);
    if (m && m.kind !== 'arch') return fromMine(m);
    return null;
  };
  /* Everything I wrote (and brought in), newest first. */
  V.myQuotes = () => {
    const out = [];
    for (const n of S.notes.values()) if (n && n.by === S.me && n.b) out.push(fromCircle(n));
    const pn = (S.priv && S.priv.notes) || {};
    for (const [id, n] of Object.entries(pn)) if (n && n.b) out.push(fromPriv(id, n));
    if (S.myNotes) for (const n of S.myNotes.values()) if (n && n.kind !== 'arch' && (n.b || n.xb)) out.push(fromMine(n));
    out.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
    return out;
  };
  /* The group a note belongs to: its book, or a book from outside the app (a Kindle title). */
  const keyOf = (n) => (n.b ? n.b : 'x:' + n.xb);
  const infoOf = (key, n) => {
    if (key.startsWith('x:')) return { title: (n && n.xt) || L('كتاب', 'A book', 'كتاب'), author: (n && n.xa) || '', ext: true };
    const b = bookOf(key);
    return b ? { title: b.title, author: b.author, book: b, gone: !D.book(key) } : { title: removed(), author: '', gone: true };
  };
  const titleOf = (n) => infoOf(keyOf(n), n).title;
  // the words a highlight covers (selection.js rect.quote; '' when none were read from the page)
  // notes71 C: «اقتباس» writes the words into the note's text (V.cite); then they are said once, by the text
  // (selection.js; corrected in the text, the text's words count)
  const quoteHeld = (n) => A.Selection.held(n);
  const quoteOf = (n) => (quoteHeld(n) ? '' : A.Selection.said(n));
  V.markedWords = quoteOf; // also on my own book's page (V.noteCard's `alone`)
  const locOf = (n) => (n.loc ? parseInt(String(n.loc), 10) || 0 : 0);
  /* Everything of mine in one book, by page: notes, highlights, quotes, questions, what I brought in, my drawings
     (src 'ink'). Kindle ones with no page come last, by location. */
  V.notesOfMine = (bid) => {
    const ink = A.InkX ? A.InkX.docs({ b: bid }).map(A.InkX.notebookPage) : [];
    return V.myQuotes().filter((n) => n.b === bid).concat(ink)
      .sort((a, b) => (+a.page || 1e9) - (+b.page || 1e9) || locOf(a) - locOf(b) || String(a.at || '').localeCompare(String(b.at || '')));
  };

  /* Mine that only I see, on one book: «ليا بس» notes and the ones I brought in (a circle book's «الملاحظات»). */
  V.privateNotesOf = (bid) => V.myQuotes().filter((n) => n.b === bid && n.priv && n.kind !== 'take');

  /* ---------- pictures (R2, pics.js) ---------- */
  /* A live book's pictures (the circle's, or «صوري» on a private book); none for a book from outside or one removed. */
  const picsOf = (bk) => (A.Pics && bk && !bk.startsWith('x:') && D.book(bk) ? A.Pics.of(bk) : []);
  /* Books with pictures I posted (every «صوري» is mine) → the newest one's time: they stand on the shelf by themselves. */
  const myPicBooks = () => {
    const m = new Map();
    if (!A.Pics) return m;
    const bids = new Set();
    for (const src of [S.pics, S.myPics]) if (src) for (const p of src.values()) if (p && p.b && p.by === S.me) bids.add(p.b);
    for (const b of bids) {
      const mine = picsOf(b).filter((p) => p.by === S.me);
      if (mine.length) m.set(b, String(mine[0].at || ''));
    }
    return m;
  };
  /* The row in a book's view: «🖼 صور الكتاب N» (a private book: «🖼 صوري N») → the book's pictures. */
  const picsRow = (bk, n) =>
    `<button type="button" class="hrow qn-pics" data-act="qn-pics" data-b="${esc(bk)}">
      ${icon('image')}<b>${D.isPrivate(bk) ? L('صوري', 'My pictures', 'صوري') : L('صور الكتاب', "The book's pictures", 'صور الكتاب')}</b><small class="qn-pics-n">${L.num(n)}</small>${icon('fwd', 'flip-rtl')}
    </button>`;

  /* ---------- favourites ---------- */
  const stars = () => (S.priv && S.priv.stars) || {};
  V.isStar = (id) => !!stars()[id];
  V.toggleStar = async (id) => {
    if (!id || !D.canWrite()) return;
    const on = V.isStar(id);
    try {
      await D.privUpdate((cur) => {
        const st = Object.assign({}, cur.stars);
        if (on) delete st[id];
        else st[id] = U.nowIso();
        return Object.assign(cur, { stars: st });
      });
      U.toast(on ? L('اتشالت من المفضلة', 'Removed from favourites', 'أُزيلت من المفضلة') : `⭐ ${L('اتضافت للمفضلة', 'Added to favourites', 'أُضيفت إلى المفضلة')}`);
    } catch (e) {}
  };
  const favs = () =>
    Object.entries(stars())
      .sort((a, b) => String(b[1]).localeCompare(String(a[1])))
      .map(([id]) => V.noteById(id))
      .filter(Boolean);

  /* ---------- «اقتباس من زمان» ---------- */
  /* One of my older notes with words (a week old at least), the same one all day, another one tomorrow. */
  V.oldQuote = (all = V.myQuotes()) => {
    const edge = U.addDays(U.today(), -7);
    const pool = all.filter((n) => n.text && n.text.length >= 12 && n.kind !== 'q' && String(n.at || '').slice(0, 10) <= edge && !V.isSpoiler(n)).sort((a, b) => String(a.id).localeCompare(String(b.id)));
    if (!pool.length) return null;
    return pool[U.hash(U.today() + '|' + S.me) % pool.length];
  };
  /* notes67 UI climb area 7 r3 #8: a quote's marks follow the page («…» in Arabic, “…” in English) and only its words
     take their own direction (<bdi>): in English, Arabic words in a q of their direction turned “ ” round */
  function oldCard(n) {
    const t = String(n.text);
    const info = infoOf(keyOf(n), n);
    return `<section class="qn-old" data-key="qn-old">
      <div class="qo-h"><span>${icon('clock')}${L('اقتباس من زمان', 'From your past reading', 'اقتباس من الماضي')}</span><small>${esc(L.agoLong(n.at))}</small></div>
      <button type="button" class="qo-text" data-act="qn-open" data-nid="${esc(n.id)}" data-src="${n.src}"><q><bdi dir="auto">${esc(t.length > 320 ? t.slice(0, 300).replace(/\s+\S*$/, '') + '…' : t)}</bdi></q></button>
      <div class="qo-f"><span class="qn-src">${icon('books')}<b dir="auto">${esc(info.title)}</b>${n.page ? `<span class="qn-pg">${icon('pin')}<bdi>${L('ص', 'p.')} ${L.num(n.page)}</bdi></span>` : ''}</span>
        <button type="button" class="ib round qn-star${V.isStar(n.id) ? ' on' : ''}" data-act="qn-star" data-nid="${esc(n.id)}" aria-pressed="${V.isStar(n.id)}" aria-label="${L('المفضلة', 'Favourite', 'المفضلة')}">${icon('star')}</button>
        ${V.storySheet ? `<button type="button" class="ib round" data-act="qn-share" data-nid="${esc(n.id)}" aria-label="${L('شارك كصورة', 'Share as picture', 'شارك كصورة')}">${icon('share')}</button>` : ''}</div>
    </section>`;
  }

  /* ---------- the screen ---------- */
  V.addRoute('quotes', 'me');
  const viewNow = (opts) => (VIEWS.includes(opts.v) ? opts.v : U.store.get('qnView', 'books'));
  V.screens.quotes = (opts = {}) => {
    const all = V.myQuotes();
    const v = viewNow(opts);
    const bk = opts.bk || '';
    const q = String(opts.q || '');
    const qn = norm(q.trim());
    const kind = V.NOTE_KINDS.includes(opts.k) || (qn && opts.k === 'ink') ? opts.k : '';
    /* One row (climb52 me-r3-4): the back pill at the start, the title, ⋯ at the end (a row of its own for «أنا» left the
       first note at ~350px). A book's view has the same row with «كل الكتب» and no title (its block is under it). */
    const menuBtn = `<button class="ib round" data-act="qn-menu" aria-label="${L('تصدير واستيراد', 'Export and import', 'تصدير واستيراد')}">${icon('more')}</button>`;
    const head = (title, back, sub = '') => `<header class="qn-head">${back ? `<button class="back" data-act="qn-books">${icon('back', 'flip')}<span>${L('كل الكتب', 'All books', 'كل الكتب')}</span></button>` : V.backPill('me', true)}${title ? `<h1 dir="auto">${title}</h1>${sub}` : ''}${menuBtn}</header>`;
    const title0 = L('دفتر ملاحظاتي', 'My notebook', 'دفتر ملاحظاتي');
    const docs = A.InkX ? A.InkX.docs({ b: bk }) : [];
    const inkBooks = A.InkX ? A.InkX.books(docs) : new Map(); // «قلم»: book → inked pages (ink alone keeps a book on the shelf)
    const picBooks = myPicBooks(); // pictures I posted (or «صوري») keep a book on the shelf too
    if (!bk && !all.length && !Object.keys(stars()).length && !inkBooks.size && !picBooks.size) { // B14-1: a book's page still shows (my review)
      return `<div class="quotes-page">${head(title0, false)}${V.empty(
        // ui-text me-r1-2: one short line under the title (was «… وإنت بتقرا بيتجمع هنا.»)
        L('الدفتر لسه فاضي', 'Your notebook is empty', 'الدفتر فارغ بعد'),
        L('اللي بتظلّله وتكتبه بيتجمع هنا.', 'What you highlight and write lands here.', 'ما تظلّله وتكتبه يُجمع هنا.'),
        `<div class="row-btns center">${S.books.size ? `<button class="btn" data-go="books">${icon('books')}${L('روح لكتبنا', 'Go to Our books', 'اذهب إلى كتبنا')}</button>` : ''}<button class="btn ghost" data-act="qn-import">${icon('upload')}${L('استورد ملاحظات', 'Import notes', 'استورد ملاحظات')}</button></div>`,
      )}</div>`;
    }
    const matchesText = (n) => {
      if (!qn) return true;
      const info = infoOf(keyOf(n), n);
      return norm((n.text || '') + ' ' + quoteOf(n) + ' ' + info.title + ' ' + (info.author || '') + ' ' + (n.from || '')).includes(qn);
    };
    const kindOf = (n) => n.src === 'ink' ? 'ink' : V.kindOf(n);
    const matchesKind = (n) => !kind || kindOf(n) === kind;
    const inkCard = (n, title = '') => A.InkX.card(n, title, (text) => resultText(text, qn));
    const ink = docs.length && (bk || (qn && v !== 'stars')) ? docs.map(A.InkX.notebookPage).filter((n) => !qn || norm(n.text).includes(qn)) : [];
    // Count the text matches before applying the selected kind, like the book's notes tab.
    const filters = (pool) => {
      const extra = qn && (ink.length || kind === 'ink') ? [['ink', A.InkX.name(), ink.length]] : [];
      const chips = V.kindChips({ list: pool, kindOf, extra, cur: kind, act: 'qn-kind', attr: 'data-v', cls: 'qn-kinds' });
      const ph = bk ? L('دوّر في ملاحظات الكتاب', 'Search this book’s notes', 'ابحث في ملاحظات الكتاب')
        : v === 'stars' ? L('دوّر في المفضلة', 'Search favourites', 'ابحث في المفضلة')
        : L('دوّر في الدفتر', 'Search the notebook', 'ابحث في الدفتر');
      const count = qn && pool.length && !chips ? `<p class="qn-bk-n qn-count">${L.count(pool.length, 'note', 'nom')}</p>` : '';
      if (bk || v === 'all' || v === 'stars') {
        const html = V.searchRow({ id: 'qn-q', value: q, ph, open: !!opts.qOpen, clear: 'qn-clear-search', chips, cls: 'qn-tools' });
        return { chips, html: html + count };
      }
      const search = V.fbarQ({ id: 'qn-q', value: q, ph });
      const clear = q ? `<button type="button" class="ib round" data-act="qn-clear-search" aria-label="${L('امسح البحث', 'Clear search', 'امسح البحث')}">${icon('close')}</button>` : '';
      return { chips, html: V.filterBar({ cls: 'notes-bar qn-tools', q: search, chips, add: clear }) + count };
    };
    const listHtml = (list, grouped) => {
      if (!list.length && !grouped)
        return V.empty(L('مفيش حاجة كده', 'Nothing matches', 'لا يوجد ما يطابق'), '', qn || kind ? `<div class="row-btns center"><button class="btn ghost" data-act="qn-clear">${L('شيل الفلتر', 'Clear filters', 'أزل التصفية')}</button></div>` : '');
      if (grouped) return grouped;
      const items = list.slice(0, shown);
      // Favourites mix authors and sources. Keep the source even when only one book is left.
      const book = v === 'stars' || list.length < 2 || list.some((n) => keyOf(n) !== keyOf(list[0]));
      return `<div class="qn-list">${items.map((n) => n.src === 'ink' ? inkCard(n, titleOf(n)).html : card(n, { book, qn })).join('')}</div>${list.length > shown ? `<div class="qn-sent" id="qn-sent" aria-hidden="true"></div>` : ''}`;
    };

    // one book: its notes by page, in its portions
    if (bk) {
      const mine = all.filter((n) => keyOf(n) === bk);
      const any = mine[0] || favs().find((n) => keyOf(n) === bk);
      const info = infoOf(bk, any);
      const pool = mine.filter(matchesText);
      // When searching, include ink in the result count and give it its own kind.
      const bar = filters(qn ? pool.concat(ink) : pool);
      const list = pool.filter(matchesKind);
      const inkC = ink.filter(matchesKind).map((n) => inkCard(n));
      const cover = info.book ? V.cover(info.book, 'sm') : V.genCover(info.title, info.author, 'sm');
      const nPics = info.ext || info.gone ? 0 : picsOf(bk).length;
      // a book with pictures alone: no «nothing matches» under its row
      // notes63 B14-1: my stars and words about the book (my shelf item), an edged row under its head; a tap opens it
      const rv = !info.gone && V.myReviewOf ? V.myReviewOf({ id: bk.startsWith('x:') ? '' : bk, title: info.title, author: info.author }) : null;
      const rvRow = rv ? `<button type="button" class="qn-rev" data-act="qn-rev" data-id="${esc(rv.id)}" aria-label="${esc(L('رأيي في الكتاب', 'My review of the book', 'رأيي في الكتاب'))}">${+rv.rating > 0 ? V.stars(+rv.rating) : ''}${String(rv.review || '').trim() ? `<span class="qn-rev-t" dir="auto">${esc(String(rv.review).trim())}</span>` : ''}</button>` : '';
      const body = list.length || inkC.length ? byPortion(bk, info, list, inkC, qn) : (!mine.length && !docs.length && (nPics || rv) && !qn && !kind) ? ' ' : '';
      // the book page's pattern: one block — the cover beside the title (two lines at most) and the author, ⋯ at the end
      // (was a title row of its own over a second row: 230px, now about 140); export is the ⋯ sheet's first row
      // (climb52 me-r4-9: a «صدّر» button here said it twice)
      return `<div class="quotes-page qn-bookpage">${head('', true)}
        <header class="qn-bhero">${V.coverTap(cover, info.title)}<div class="qn-bh-t"><h1 dir="auto">${esc(info.title)}</h1>${info.author ? `<small dir="auto">${esc(info.author)}</small>` : ''}${docs.length ? `<small>+ ${esc(A.InkX.pagesLine(docs.length))}</small>` : ''}
            <span class="qn-bh-f">${!qn && pool.length && !bar.chips ? `<small class="qn-bk-n">${L.count(pool.length, 'note', 'nom')}</small>` : ''}${info.ext ? `<span class="kind">${icon('upload')}Kindle</span>` : info.gone ? `<span class="kind">${removed()}</span>` : ''}</span></div></header>
        ${A.MyPlan.notebook(info.book)}${A.ExpQuote ? A.ExpQuote.notebook(bk) : ''}${rvRow}${nPics ? picsRow(bk, nPics) : ''}
        ${bar.html}
        ${listHtml(list, body)}
      </div>`;
    }

    const segs = `<div class="seg qn-views" role="tablist">${[
      ['books', icon('books') + `<span>${L('حسب الكتاب', 'By book', 'حسب الكتاب')}</span>`],
      ['all', icon('list', 'flip-rtl') + `<span>${L('الكل', 'All', 'الكل')}</span>`],
      ['stars', icon('star') + `<span>${L('المفضلة', 'Favourites', 'المفضلة')}</span>`],
    ]
      .map(([k, t]) => `<button type="button" role="tab" class="${v === k ? 'on' : ''}" aria-selected="${v === k}" data-act="qn-view" data-v="${k}">${t}</button>`)
      .join('')}</div>`;
    const old = v === 'books' && !qn && !kind ? V.oldQuote(all) : null;
    let bodyHtml, pool = [];
    if (v === 'stars') {
      pool = favs().filter(matchesText);
      const list = pool.filter(matchesKind);
      bodyHtml = Object.keys(stars()).length
        ? listHtml(list)
        : V.empty(L('مفيش مفضلة لسه', 'No favourites yet', 'لا مفضلة بعد'), L('دوس ⭐ على أي اقتباس.', 'Tap ⭐ on any quote.', 'اضغط ⭐ على أي اقتباس.'));
    } else if (v === 'all' || qn) {
      const friends = qn ? favs().filter((n) => n.src === 'c' && n.by !== S.me && matchesText(n)) : [];
      const hint = friends.some(matchesKind) ? `<p class="muted sm qn-fav-h">${L('ملاحظات صحابك دي في المفضلة', 'Your friends’ notes here are in Favourites', 'ملاحظات أصدقائك هنا في المفضلة')}</p>` : '';
      pool = all.filter(matchesText).concat(friends, ink);
      if (ink.length) pool.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
      bodyHtml = `${hint}${listHtml(pool.filter(matchesKind))}`;
    } else {
      // the books, as covers, the one written in most lately first
      const groups = new Map();
      for (const n of all) {
        const k = keyOf(n);
        const g = groups.get(k) || { k, n: 0, at: '', any: n, kc: {} };
        g.n++;
        const kd = V.kindOf(n);
        if (kd) g.kc[kd] = (g.kc[kd] || 0) + 1;
        if (String(n.at || '') > g.at) g.at = String(n.at || '');
        groups.set(k, g);
      }
      for (const [k, x] of inkBooks) {
        const g = groups.get(k) || { k, n: 0, at: '', any: null };
        g.ink = x.n;
        if (x.at > g.at) g.at = x.at;
        groups.set(k, g);
      }
      for (const [k, at] of picBooks) {
        const g = groups.get(k) || { k, n: 0, at: '', any: null };
        g.pic = true;
        if (at > g.at) g.at = at;
        groups.set(k, g);
      }
      const pen = A.InkX ? A.InkX.ic().replace('class="ic"', 'class="ic" width="14" height="14" style="width: 14px; height: 14px"') : '';
      const gs = [...groups.values()].filter((g) => !kind || all.some((n) => keyOf(n) === g.k && V.kindOf(n) === kind)).sort((a, b) => b.at.localeCompare(a.at));
      /* A book is a full-width edged row with the lip (climb52 me-r2-12; one lone cover floated in a blank screen): its
         cover, its title on up to two lines, and under it a quiet strip of a dot per kind (their names and counts are on the
         chips one tap in), my ink and pictures, and the total with its unit in an edged pill («٦ ملاحظات», me-r3-6). */
      bodyHtml = `<div class="qn-shelf">${gs
        .map((g) => {
          const info = infoOf(g.k, g.any);
          const kinds = V.NOTE_KINDS.filter((k) => g.kc && g.kc[k]).map((k) => `<span class="qk" style="--dc: var(--k-${k})" title="${esc(`${V.kindLabel(k)} ${L.num(g.kc[k])}`)}" data-n="${g.kc[k]}"><i></i></span>`).join('');
          return `<button type="button" class="qn-bk${info.gone ? ' gone' : ''}" data-act="qn-book" data-v="${esc(g.k)}" data-key="qnb-${esc(g.k)}" data-n="${g.n}" aria-label="${esc(`${info.title} — ${L.count(g.n, 'note', 'nom')}`)}">
            <span class="qn-bk-cv">${info.book ? V.cover(info.book, 'sm') : V.genCover(info.title, info.author, 'sm')}</span>
            <span class="qn-bk-t"><b dir="auto">${esc(info.title)}</b><span class="qn-bk-k">${kinds}${g.ink ? `<span class="qn-bk-ink" title="${esc(A.InkX.pagesLine(g.ink))}">${pen}${L.num(g.ink)}</span>` : ''}${g.pic && !g.n && !g.ink ? '<span class="qn-bk-pic" aria-hidden="true">🖼</span>' : ''}${info.ext ? '<span class="kind">Kindle</span>' : ''}${g.n ? `<span class="qn-bk-n">${L.count(g.n, 'note', 'nom')}</span>` : ''}</span></span>
            ${icon('fwd', 'flip-rtl')}</button>`;
        })
        .join('')}</div>`;
      /* ui-text r3 (me-r3-8): one or two books left most of the screen empty: the three newest notes follow under a
         small head («آخر اللي كتبته»), the same cards as «الكل» (a tap opens the note as there) */
      const recent = gs.length <= 2 ? [...all].filter((n) => !kind || V.kindOf(n) === kind).sort((a, b) => String(b.at || '').localeCompare(String(a.at || ''))).slice(0, 3) : [];
      if (recent.length) bodyHtml += `<h2 class="qn-recent-h">${L('آخر اللي كتبته', 'Latest you wrote', 'آخر ما كتبته')}</h2><div class="qn-list qn-recent">${recent.map((n) => card(n, { book: true })).join('')}</div>`;
    }
    // the count once: «الكل ٦» on the kind chips, «٦ ملاحظات» on each book's row; no bare number by the title
    return `<div class="quotes-page">${head(title0, false)}
      ${segs}${filters(pool).html}
      ${old ? oldCard(old) : ''}
      ${bodyHtml}
    </div>`;
  };

  /* A book's notes in order: by portion when it has a plan, by page; Kindle ones by location. */
  function byPortion(bk, info, list, ink, qn) {
    // by its first line (a highlight over two pages starts on the one before its page)
    const pos = (n) => {
      const b = n.page && n.rect ? A.Selection.stripes(n, A.Selection.first(n))[0] : null;
      return b ? b.p * 10 + b.y : (n.page || 0) * 10 + (n.rect ? n.rect.y || 0 : n.kind === 'take' ? 9.9 : 0);
    };
    // my ink's cards slot in by their page and place
    const sorted = list.concat(ink.map((c) => ({ ink: c, page: c.page, rect: { y: c.y }, at: c.at || '' }))).sort((a, b) => pos(a) - pos(b) || locOf(a) - locOf(b) || String(a.at || '').localeCompare(String(b.at || '')));
    const ws = G.wirds(info.book);
    // «الفهرس»: a line with the heading wherever the notes go under a new one
    let lastHd = '';
    const cards = (ns) =>
      ns
        .map((n) => {
          let pre = '';
          const h = A.Hd && n.page && D.book(bk) ? A.Hd.pathAt(bk, n.page, n.rect ? n.rect.y || 0 : 1).pop() : null;
          if (h && h.id !== lastHd) {
            lastHd = h.id;
            pre = `<p class="qn-hd l${h.l}">${A.Hd.icon(h.l)}<span dir="auto">${esc(A.Hd.title(h))}</span></p>`;
          }
          return pre + (n.ink ? n.ink.html : card(n, { qn }));
        })
        .join('');
    if (!ws.length) return `<div class="qn-list">${cards(sorted)}</div>`;
    const groups = new Map();
    for (const n of sorted) {
      const w = n.page ? ws.find((x) => n.page >= x.from && n.page <= x.to) : n.wid && ws.find((x) => x.id === n.wid);
      const k = w ? w.id : '';
      if (!groups.has(k)) groups.set(k, { w, list: [] });
      groups.get(k).list.push(n);
    }
    const order = [...groups.values()].sort((a, b) => (a.w ? a.w.n : 1e9) - (b.w ? b.w.n : 1e9));
    // climb52 me-r5-10: a portion's head is its name and its pages in an edged pill (no bare count: its cards are right under it)
    return order
      .map(
        (g) => `<section class="qn-wird">
        <h3>${g.w ? `<span class="qw-n">${L('الورد', 'Portion', 'الورد')} ${L.num(g.w.n)}</span><small class="qw-p">${L('ص', 'p.')} ${L.num(g.w.from)}–${L.num(g.w.to)}</small>` : `<span class="qw-n">${L('برّه الأوراد', 'Outside the portions', 'خارج الأوراد')}</span>`}</h3>
        <div class="qn-list">${cards(g.list)}</div>
      </section>`,
      )
      .join('');
  }

  // Map matches back to whole words in the original text. Normalisation can drop
  // Arabic vowel marks and collapse punctuation, so its indices aren't display offsets.
  function resultText(text, qn) {
    if (!qn) return esc(text);
    const plain = norm(text);
    let hit = plain.indexOf(qn);
    if (hit < 0) return esc(text);
    let pos = 0, end = 0, html = '';
    for (const word of text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
      const key = norm(word[0]);
      if (!key) continue;
      const next = pos + key.length;
      if (hit < next && hit + qn.length > pos) {
        html += esc(text.slice(end, word.index)) + '<mark>' + esc(word[0]) + '</mark>';
        end = word.index + word[0].length;
      }
      while (hit >= 0 && hit + qn.length <= next) hit = plain.indexOf(qn, hit + qn.length);
      if (hit < 0) break;
      pos = next + 1;
    }
    return html + esc(text.slice(end));
  }

  // this year: «امبارح», «٣ أبريل»; another year: «أبريل ٢٠٢٣»
  const when = (iso) => (!iso ? '' : String(iso).slice(0, 4) === U.today().slice(0, 4) ? L.ago(iso) : L.monthYear(U.isoKey(iso)));
  /* The notebook's own card: a stripe of the kind's colour down the side; on top who (someone else's), the kind with
     its icon and when, ⭐ in the corner; the words; the book and page under them. The whole card opens the book at the
     note (qn-open). */
  function card(n, o = {}) {
    const info = infoOf(keyOf(n), n);
    // a highlight's words («…», selection.js) stand where words show, its comment under them
    const qt = quoteOf(n);
    const text = qt ? `«${qt}»${n.text ? '\n' + n.text : ''}` : n.rect && n.rect.quote ? A.Selection.mend(n.text) : String(n.text || '');
    // mostly Arabic reads from the right, whatever its first letter is (an old file's stray mark turned a quote round)
    const ar = (text.match(/[\u0620-\u064a]/g) || []).length, dir = ar > (text.match(/[A-Za-z]/g) || []).length ? 'rtl' : 'auto';
    const long = text.length > 260 || text.split('\n').length > 6;
    const unfolded = open.has(n.id);
    const k = V.kindOf(n);
    const other = n.from || n.by !== S.me;
    const star = V.isStar(n.id);
    /* The page (or a Kindle location) is a small edged pill with the pin, as on the news cards, never «•»-joined
       (climb52 me-r3-7): in every view in the top line right after the kind pill (me-r4-11; me-r5-9: «الكل» and
       «المفضلة» too, so it never moves between rows); the book line under the words holds the title only. The time
       stands alone in grey beside ⭐. */
    const pg = n.page && k !== 'take' ? n.page : n.kpage || 0;
    const pgT = n.pic && n.pic.label ? '' : pg ? `${L('ص', 'p.')} ${n.page ? A.Selection.label(n) : L.num(pg)}` : n.loc ? `${L('مكان', 'Loc.', 'موضع')} ${esc(L.num(String(n.loc)))}` : '';
    const pgPill = pgT ? `<span class="qn-pg">${icon('pin')}<bdi>${pgT}</bdi></span>` : '';
    return `<article class="qn k-${esc(k)}${n.priv ? ' priv' : ''}" data-key="qn-${esc(n.id)}">
      <button type="button" class="qn-main" data-act="qn-open" data-nid="${esc(n.id)}" data-src="${n.src}" data-priv="${n.src === 'p' ? '1' : ''}">
        <span class="qn-top">${other ? `<span class="qn-who">${D.authorAvatar(n, 'xs')}<b>${esc(D.authorName(n))}</b></span>` : ''}<span class="kind k-${esc(k)}">${icon(V.kindIcon(k))}${V.kindLabel(k)}</span>${n.src === 'p' || n.via === 'hand' ? `<span class="kind">${icon('lock')}${L('خاصة', 'Private')}</span>` : ''}${n.src === 'm' && n.via === 'kindle' ? '<span class="kind">Kindle</span>' : ''}${pgPill.replace('class="qn-pg"', 'class="qn-pg top"')}<small class="qn-ago">${esc(when(n.at))}</small></span>
        ${text ? `<span class="qn-text${long && !unfolded ? ' fold' : ''}" dir="${dir}">${resultText(text, o.qn)}</span>` : n.crop ? `<img class="qn-crop" src="${esc(n.crop)}" alt="">` : A.Selection.preview(n,'qn-crop') || `<span class="qn-text muted">${L('من غير كلام', 'No words', 'دون نص')}</span>`}
        <span class="qn-src">${o.book ? `${icon('books')}<b dir="auto">${esc(info.title)}</b>` : ''}${n.pic && n.pic.label ? `<span class="qn-pl">📍 <bdi>${esc(String(n.pic.label))}</bdi></span>` : ''}</span>
      </button>
      <button type="button" class="qn-star${star ? ' on' : ''}" data-act="qn-star" data-nid="${esc(n.id)}" aria-pressed="${star}" aria-label="${L('المفضلة', 'Favourite', 'المفضلة')}">${icon('star')}</button>
      ${long ? `<button type="button" class="qn-more" data-act="qn-more" data-nid="${esc(n.id)}" aria-expanded="${unfolded}">${unfolded ? L('اقفل', 'Show less', 'أغلق') : L('اقرا الباقي', 'Read the rest', 'اقرأ الباقي')}</button>` : ''}
      ${cardActs(n, k)}
    </article>`;
  }
  /* n68 أفكار ٤٤: under a card's words, two quiet edged pills with the lip, so a note is shared or its page opened
     without opening it first: «شارك» (as a picture, V.storySheet, as the note card's share) and «افتح الصفحة» (the book
     at the note). Each only when it can work: share for a note with words or a picture that is not a question (the
     note card's rule), the page for a note on a page of a book on this phone. Settings › القراية «زراير على كروت
     الدفتر» (`qnBtns`, per phone, on by default) turns them off */
  V.qnBtnsOn = () => U.store.get('qnBtns', true) !== false;
  function cardActs(n, k) {
    if (!V.qnBtnsOn()) return '';
    const share = (n.text || n.crop) && k !== 'q' && V.storySheet;
    const page = n.b && n.page && k !== 'take' && D.book(n.b);
    if (!share && !page) return '';
    const lbl = L('شارك كصورة', 'Share as picture', 'شارك كصورة');
    return `<div class="qn-acts">${share ? `<button type="button" class="pill qn-act" data-act="qn-share" data-nid="${esc(n.id)}" aria-label="${lbl}" title="${lbl}">${icon('share')}<span>${L('شارك', 'Share', 'شارك')}</span></button>` : ''}${page ? `<button type="button" class="pill qn-act" data-act="qn-page" data-nid="${esc(n.id)}">${icon('pin')}<span>${L('افتح الصفحة', 'Open the page', 'افتح الصفحة')}</span></button>` : ''}</div>`;
  }

  /* ---------- actions ---------- */
  const setOpts = (patch) => {
    V.state.opts = Object.assign({}, V.state.opts, patch);
    // Ink is a search-only filter. Keep the regular kinds when clearing a query.
    if (V.state.opts.k === 'ink' && !norm((V.state.opts.q || '').trim())) V.state.opts.k = '';
    shown = PAGE;
    V.render();
  };
  V.actions['qn-back'] = () => V.backTo('me', true); // the header's pill is V.backPill('me', true) now
  V.actions['qn-view'] = (a) => {
    if (VIEWS.includes(a.dataset.v) && a.dataset.v !== viewNow(V.state.opts || {}) && A.Use) A.Use.hit('nb.' + a.dataset.v);
    U.store.set('qnView', a.dataset.v);
    setOpts({ v: a.dataset.v, k: '', qOpen: false });
  };
  V.actions['qn-kind'] = (a) => setOpts({ k: a.dataset.v });
  // notes63 B14-1: my review's row opens my shelf item (its sheet has «عدّل» / «قيّم الكتاب»)
  V.actions['qn-rev'] = (a) => {
    const it = V.shelfItems ? V.shelfItems(S.me).find((x) => x.id === a.dataset.id) : null;
    if (it) V.shelfDetail(S.me, it);
  };
  V.actions['qn-book'] = (a) => {
    shown = PAGE;
    V.go('quotes', { bk: a.dataset.v, v: viewNow(V.state.opts || {}) });
  };
  V.actions['qn-books'] = () => {
    const t = V.trail[V.trail.length - 1];
    if (t && t.route === 'quotes' && !(t.opts || {}).bk) return V.back();
    shown = PAGE;
    V.go('quotes', { v: 'books' }, true);
  };
  V.actions['qn-clear-search'] = () => {
    const input = document.getElementById('qn-q');
    if (input) input.value = '';
    setOpts({ q: '', qOpen: false });
    document.querySelector('.qn-tools .nb-q, .qn-tools .fbar-top #qn-q')?.focus({ preventScroll: true });
  };
  V.bindSearchRow('qn-q', (qOpen) => {
    V.state.opts = { ...V.state.opts, qOpen };
    V.render();
  }, V.actions['qn-clear-search']);
  V.actions['qn-clear'] = () => setOpts({ k: '', q: '', qOpen: false });
  V.actions['qn-more'] = (a) => {
    const id = a.dataset.nid;
    if (open.has(id)) open.delete(id);
    else open.add(id);
    V.render();
  };
  V.actions['qn-star'] = (a) => V.toggleStar(a.dataset.nid);
  V.actions['qn-share'] = (a) => {
    const n = V.noteById(a.dataset.nid);
    if (n && V.storySheet) V.storySheet(n);
  };
  // n68 أفكار ٤٤: a card's «افتح الصفحة»: the book at the note, lit
  V.actions['qn-page'] = (a) => {
    const n = V.noteById(a.dataset.nid);
    if (!n) return U.toast(L('الملاحظة دي اتمسحت', 'That note was deleted', 'تم حذف هذه الملاحظة'), 'warn');
    if (!n.b || !D.book(n.b)) return U.toast(L('الكتاب ده اتشال', 'That book was removed', 'أُزيل هذا الكتاب'), 'warn');
    A.R.open(n.b, { page: A.Selection.first(n), flash: n.id });
  };
  V.actions['qn-open'] = (a) => {
    const id = a.dataset.nid;
    if (String(id).startsWith('ink:')) {
      // an ink card: the book at that page and place
      const k = id.slice(4), i = k.lastIndexOf('~');
      const b = k.slice(0, i), page = +k.slice(i + 1);
      if (!D.book(b)) return U.toast(L('الكتاب ده اتشال', 'That book was removed', 'أُزيل هذا الكتاب'), 'warn');
      return A.R.open(b, { page, y: Math.max(0, (+a.dataset.y || 0) - 0.04) });
    }
    const n = V.noteById(id);
    if (!n) return U.toast(L('الملاحظة دي اتمسحت', 'That note was deleted', 'تم حذف هذه الملاحظة'), 'warn');
    const opts = { priv: n.src === 'p', my: n.src === 'm' };
    if (!n.b || !D.book(n.b) || !n.page) {
      if (n.b && !D.book(n.b) && n.src === 'c') return U.toast(L('الكتاب ده اتشال من الحلقة', 'That book was removed from the circle', 'أُزيل هذا الكتاب من الحلقة'), 'warn');
      return V.openNote(id, opts);
    }
    if (n.kind === 'take') return V.openNote(id, opts);
    A.R.open(n.b, { page: A.Selection.first(n), flash: id });
  };
  V.actions['qn-menu'] = () => {
    const bk = (V.state.opts || {}).bk || '';
    V.menu(
      [
        /* climb52 me-r7-10: two parallel one-word rows under a title that says what they do (the sheet was titled
           «دفتر ملاحظاتي» right over the same page title, its rows «صدّر ملاحظاتي» / «استورد ملاحظات») */
        { ic: 'download', t: L('صدّر', 'Export', 'صدّر'), fn: () => V.exportSheet && V.exportSheet({ b: bk }) },
        { ic: 'upload', t: L('استورد', 'Import', 'استورد'), fn: () => V.importPick && V.importPick({ b: bk && !bk.startsWith('x:') ? bk : '' }) },
      ],
      // climb52 me-r4-12: a book's sheet is named for its book; the notebook's says what it is for
      esc(bk ? (document.querySelector('.qn-bhero h1') || {}).textContent || infoOf(bk).title || '' : L('نقل الملاحظات', 'Export & import', 'نقل الملاحظات')),
    );
  };
  V.actions['qn-pics'] = (a) => A.Pics && A.Pics.gridSheet && A.Pics.gridSheet(a.dataset.b);
  V.actions['qn-export'] = (a) =>V.exportSheet && V.exportSheet({ b: a.dataset.b || '' });
  V.actions['qn-import'] = () => V.importPick && V.importPick({});
  V.actions['go-quotes'] = () => {
    shown = PAGE;
    V.go('quotes');
  };
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'qn-q' || V.state.route !== 'quotes') return;
    setOpts({ q: e.target.value });
  });

  // long lists: the next 60 come in as the end of the list scrolls into view
  let io = null;
  V.after = V.after || [];
  V.after.push((scr) => {
    if (V.state.route==='quotes') A.Selection.previews(scr);
    if (io) io.disconnect();
    const s = V.state.route === 'quotes' && scr.querySelector('#qn-sent');
    if (!s || typeof IntersectionObserver === 'undefined') return;
    io = new IntersectionObserver(
      (ents) => {
        if (!ents.some((x) => x.isIntersecting)) return;
        io.disconnect();
        shown += PAGE;
        V.render();
      },
      { rootMargin: '400px 0px' },
    );
    io.observe(s);
  });

  // A shortcut on my shelf only. Keep the existing entry points as well.
  V.addSection('shelf', {
    order: 20,
    render: ({ mine }) => {
      if (!mine) return '';
      const title = L('دفتر ملاحظاتي', 'My notebook', 'دفتر ملاحظاتي');
      return `<button type="button" class="my-tile shelf-notebook" data-act="go-quotes" aria-label="${title}">
        ${icon('quote')}<b><span class="notebook-short">${L('دفتري', 'Notebook', 'دفتري')}</span><span class="notebook-full">${title}</span></b>
        <small class="cnt notebook-full"></small>${icon('fwd', 'notebook-full flip-rtl')}
      </button>`;
    },
  });
  V.addSection('me', {
    order: 30,
    render: (ctx) => {
      if (!ctx.mine) return '';
      const all = V.myQuotes();
      const latest = all.find((n) => n.text && (n.kind === 'quote' || n.kind === 'hl')) || all.find((n) => n.text);
      return `<button type="button" class="card sect qn-entry" data-act="go-quotes">
        <span class="qn-e-ic">${icon('quote')}</span>
        <span class="qn-e-t"><b>${L('دفتر ملاحظاتي', 'My notebook', 'دفتر ملاحظاتي')}<small>${L.count(all.length, 'note')}</small></b>
        ${/* ui-text me-r1-1: no explaining line when there is no quote yet: the name and the count say it */ ''}${latest ? `<q><bdi dir="auto">${esc(latest.text)}</bdi></q><small dir="auto">${esc(titleOf(latest))}</small>` : ''}</span>
        ${icon('fwd', 'flip-rtl')}
      </button>`;
    },
  });
  V.addMenu('shelf', () => ({ ic: 'quote', t: L('دفتر ملاحظاتي', 'My notebook', 'دفتر ملاحظاتي'), fn: () => V.actions['go-quotes']() }));
  /* n68 أفكار ٤٤: the switch for the cards' buttons (Settings › القراية, v-circle.js puts `#set-qnbtn` there) */
  const baseExtra = V.extraSettings;
  V.extraSettings = () =>
    (baseExtra ? baseExtra() : '') +
    `<div class="set-row" id="set-qnbtn-row"><span>${icon('quote')}${V.setName ? V.setName(L('زراير على كروت الدفتر', 'Buttons on notebook cards', 'أزرار على بطاقات الدفتر'), 'qnbtn') : L('زراير على كروت الدفتر', 'Buttons on notebook cards', 'أزرار على بطاقات الدفتر')}</span><label class="switch"><input type="checkbox" id="set-qnbtn" ${V.qnBtnsOn() ? 'checked' : ''}><i></i></label></div>`;
  document.addEventListener('change', (e) => {
    if (e.target.id === 'set-qnbtn') U.store.set('qnBtns', e.target.checked);
  });
})();
