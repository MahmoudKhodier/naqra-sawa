/* Our books: library, book page (plan / discussion / notes / people), uploads, reading plans, downloads, Claude. */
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
  // book-p-1: two facts side by side as pieces 12px apart (`.pcs`), never «•» beside an Arabic digit (٣ • reads ٣٠)
  const pcs = (...xs) => xs.filter(Boolean).map((x) => `<span>${x}</span>`).join('');
  const MAXPART = 19900000;
  // PDF "Author" values that are really the name of a computer or a default, not a writer.
  /* "Book name - Copy (2).pdf", "book_compressed.pdf", "نسخة من كتاب.pdf" → a readable title. */
  function cleanFileName(name) {
    let t = String(name || '').replace(/\.pdf$/i, '').replace(/[_]+/g, ' ').replace(/\s+-\s+/g, ' - ');
    for (let i = 0; i < 4; i++) {
      const before = t;
      t = t
        .replace(/[\s-]*(\(\d+\)|\[\d+\])\s*$/, '')
        .replace(/[\s-]*\b(copy|compressed|optimi[sz]ed|reduced|final|ocr|edited|scan(ned)?)\b\s*$/i, '')
        .replace(/[\s-]*(نسخة|نسخه|مضغوط)\s*$/, '')
        .replace(/^(copy of|نسخة من|نسخه من)\s+/i, '')
        .trim();
      if (t === before) break;
    }
    t = t.replace(/(^|\s)-+(\s|$)/g, ' ').replace(/-{2,}/g, ' ').replace(/\s+/g, ' ').trim();
    return t || String(name || '').replace(/\.pdf$/i, '');
  }
  /* Arabic-insensitive comparison key: no spaces, punctuation, diacritics or hamza/taa-marbuta spelling differences. */
  const arNorm = (s) =>
    String(s)
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0649/g, '\u064A')
      .replace(/[^\p{L}\p{N}]/gu, '')
      .toLowerCase();
  V._cleanFileName = cleanFileName;
  V._arNorm = arNorm;
  const JUNK_AUTHOR = /^(anonymous|unknown|user|admin(istrator)?|owner|author|default|test|guest|[\w.-]*-?pc|microsoft.*|adobe.*|\d+)$/i;

  // against the book's own pages (G.span: «صفحات الكتاب», round 37), so the end of the plan is 100%
  const bookPct = (b, uid = S.me) => G.readPct(b, D.prog(b.id, uid));
  // my own book, with the pages still waiting on this phone (a paper book's log waits for a catch-up, notes73 r6)
  V.myPct = (b) => {
    const p = D.prog(b.id);
    const wait = [...D.outboxSeen(b.id)];
    return G.readPct(b, wait.length ? Object.assign({}, p, { seen: U.rangesAdd((p && p.seen) || [], wait) }) : p);
  };
  /* notes63 B6-1: a circle book I read and finished («خلّصت الكتاب», `prog.finished`) while the circle still reads it
     (status `reading`): «كتبنا» lists it under «خلّصته», not «بنقرأ دلوقتي». A book the circle marked `done` stays in
     «خلّصناها» either way. */
  const finAt = (b) => (D.prog(b.id) || {}).finished || '';
  const finMine = (b) => (b.status || 'reading') === 'reading' && G.reads(b) && !!finAt(b);
  // my stars for a circle book (my «قريناه سوا» shelf item), 0 when I didn't rate it
  const myStars = (b) => {
    const it = V.shelfItems ? V.shelfItems(S.me).find((x) => x.together === b.id && +x.rating > 0) : null;
    return it ? +it.rating : 0;
  };

  /* ---------- library ---------- */
  V.screens.books = () => {
    const all = [...S.books.values()].sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt)));
    // «بنقرأ دلوقتي» follows my own order when I set one (V.orderBooks, «رتّب كتبك» in v-home.js), else newest first;
    // it holds the books I read with the circle («اقرا معاهم»), the others wait in «كتب تانية في الحلقة» under it
    // notes63 B6-1: a circle book I finished while the circle still reads it leaves «بنقرأ دلوقتي» for «خلّصته»
    const by = (st) => (st === 'reading' && V.orderBooks ? V.orderBooks : (x) => x)(all.filter((b) => (b.status || 'reading') === st && (st !== 'reading' || (G.reads(b) && !finMine(b)))));
    const fin = all.filter(finMine).sort((x, y) => String(finAt(y)).localeCompare(String(finAt(x))));
    // in Today's order of «الحلقة بتقرا …» (V.othersBooks), so the two screens agree
    const others = V.othersBooks ? V.othersBooks() : all.filter(isOther);
    // now: «بنقرأ دلوقتي», whose cards a hold and drag reorders (2+ books; «رتّب كتبك» by hold and drag, below), in
    // the look picked on this phone (books-looks, owner's picks 2026-12-11): «ج» a slim row a book (the default) or
    // «أ» a grid of covers, 3 a row (U.store `libView` = 'row' | 'grid'; one book is always a row)
    const nowList = by('reading');
    const look = nowList.length > 1 && U.store.get('libView', 'row') === 'grid' ? 'grid' : 'row';
    const sec = (title, list, empty, rows, extra = '', now = false) =>
      `<section class="lib-sec${now ? ' lib-now' : ''}"><h2>${title}${list.length > 1 ? ` <small class="cnt">${L.num(list.length)}</small>` : ''}${extra}</h2>${list.length ? `<div class="rcards${now ? ` rc-${look}s` : ''}"${now && list.length > 1 && D.canWrite() ? ' data-bo-drag' : ''}>${list.map((b) => (now ? nowCard(b, look) : rows ? rcard(b, true) : tile(b))).join('')}</div>` : empty}</section>`;
    // «رتّب» and the look's two-way switch «☰ / ▦» beside the heading (2+ books)
    const lookL = L('شكل الكتب', 'Layout', 'شكل الكتب');
    const lookSeg = nowList.length > 1 ? `<span class="seg lib-look" role="group" aria-label="${lookL}">${[['row', 'list', L('سطر لكل كتاب', 'One row a book', 'سطر لكل كتاب')], ['grid', 'tiles', L('شبكة أغلفة', 'Grid of covers', 'شبكة أغلفة')]]
      .map(([v, ic, t]) => `<button type="button" class="${look === v ? 'on' : ''}" data-act="lib-look" data-v="${v}" aria-pressed="${look === v}" aria-label="${t}" title="${t}">${icon(ic)}</button>`).join('')}</span>` : '';
    const orderBtn = V.homeBooks && V.homeBooks().length > 1 ? `<button type="button" class="pill lib-order" data-act="book-order">${icon('sort')}<span>${L('رتّب', 'Order', 'رتّب')}</span></button>` : '';
    // nothing being read and nothing to join: a card the size of a book's, a dashed cover with a book glyph, that
    // opens the add sheet (the empty page was a heading, a grey line and blank). A book, not «＋»: the blue button
    // beside it is the one add sign (shelf-r6-5)
    // notes63 B1-7: a plain member suggests (the same button opens the suggestion sheet, V.actions['add-book'])
    const sug = !V.canAddBook();
    // notes67 UI climb area 9 r1 #8: the circle's very first book (one who adds it): my character and one line on what
    // a book here is, above the dashed cover and «ضيف أول كتاب»
    const intro = !sug && !all.length
      ? `<span class="lf-intro"><span class="lf-me" aria-hidden="true">${A.Play && A.Play.mascot ? A.Play.mascot(S.me, 'lib-first') : D.avatar(S.me, 'lg')}</span><span class="lf-line">${L('ضيف PDF والحلقة كلها تقرا فيه سوا، ورد ورد', 'Add a PDF and the whole circle reads it together, a portion a day', 'أضف ملف PDF وستقرؤه الحلقة كلها معًا، وردًا وردًا')}</span></span>`
      : '';
    const firstCard = () =>
      `<button class="rcard lib-first${intro ? ' has-intro' : ''}" data-act="add-book">${intro}<span class="lf-cv" aria-hidden="true">${icon('book')}</span><span class="rc-b"><b>${sug ? (all.length ? L('اقترح كتاب', 'Suggest a book', 'اقترح كتابًا') : L('اقترح أول كتاب', 'Suggest the first book', 'اقترح أول كتاب')) : all.length ? L('ضيف كتاب', 'Add a book', 'أضف كتابًا') : L('ضيف أول كتاب', 'Add the first book', 'أضف أول كتاب')}</b></span></button>`;
    // B6-1: every book I read finished: the line «مفيش كتاب دلوقتي.», never the add card (the circle has books)
    const noneNow = others.length ? `<p class="muted sm">${L('لسه مختارتش كتاب.', "You haven't picked one yet.", 'لم تختر كتابًا بعد.')}</p>`
      : D.canWrite() && !fin.length ? firstCard() : `<p class="muted sm">${L('مفيش كتاب دلوقتي.', 'No book right now.', 'لا كتاب الآن.')}</p>`;
    const q = String((V.state.opts || {}).q || '').trim();
    const search = all.length ? V.fbarQ({ wrap: 'sh-search lib-search', id: 'lib-q', value: q, ph: L('كتاب أو فصل', 'Search', 'كتاب أو فصل'), aria: L('دوّر في كتبنا', 'Search our books', 'ابحث في كتبنا') }) : '';
    // one row on top (owner, 2026-11-29): the title, the search taking the room between, «ضيف» a compact button
    // (on a narrow phone its icon only, named for screen readers; alone on an empty circle it keeps its words: .solo,
    // dropped by climb 52 when the quiet look came in, put back by notes67 UI climb area 9 r4 #5)
    const addL = sug ? L('اقترح كتاب', 'Suggest a book', 'اقترح كتابًا') : L('ضيف كتاب', 'Add a book', 'أضف كتابًا');
    // while the body's «ضيف أول كتاب» card shows, the header's «+» is the neutral tile (one blue add, shelf-r3-11)
    const quiet = !q && D.canWrite() && !by('reading').length && !others.length && !fin.length;
    return `<div class="books">
      <header class="page-head lib-head"><h1>${L('كتبنا', 'Our books')}</h1>${search}
        ${D.canWrite() ? `<button class="btn lib-add${quiet ? ' quiet' : ''}${search ? '' : ' solo'}${sug ? ' sug' : ''}" data-act="add-book" aria-label="${addL}" title="${addL}">${icon('plus')}<span class="lib-add-w">${sug ? L('اقترح', 'Suggest', 'اقترح') : L('ضيف', 'Add', 'أضف')}</span></button>` : ''}</header>
      ${q ? libFound(all, q) : `${/* nothing being read in the circle: no «بنقرأ دلوقتي» over «ضيف أول كتاب», the card takes its place
        (shelf-r4-3) */ ''}${!by('reading').length && !others.length ? `<section class="lib-sec lib-none-now">${noneNow}</section>` : sec(L('بنقرأ دلوقتي', 'Reading now', 'نقرأ الآن'), nowList, noneNow, true, orderBtn || lookSeg ? `<span class="lib-tools">${orderBtn}${lookSeg}</span>` : '', true)}
      ${others.length ? othersSec(others) : ''}
      ${fin.length ? sec(L('خلّصته', 'I finished', 'أنهيته'), fin, '').replace('<section class="lib-sec">', '<section class="lib-sec lib-fin">') : ''}
      ${by('planned').length ? sec(L('الجاي', 'Up next', 'التالي'), by('planned'), '') : ''}
      ${by('done').length ? sec(L('خلّصناها', 'Finished together', 'أنهيناها'), by('done'), '') : ''}
      ${proposalsBlock(!all.length)}`}
    </div>`;
  };
  /* What the search on «كتبنا» found: books by title or author, and headings of their contents (the hand ones
     and the files' own outlines) by name; a heading opens the book at its line. */
  /* books-r2-5: a book up next or finished is found as the list shows it (the compact row: «لسه مفيش خطة» / «يبدأ …» /
     «✓ ٢٥ أكتوبر»), not as a reading card with an empty or full bar, so the heading matches come up the screen */
  function libFound(all, q) {
    const qn = arNorm(q);
    if (!qn) return '';
    // books-r3-1 (judges): in the list's order (reading, the circle's other books, up next, finished) and the list's
    // compact rows
    // B6-1: a book I finished ranks with the finished ones, in their compact row
    const rank = (b) => (isOther(b) ? 1 : finMine(b) ? 3 : { reading: 0, planned: 2, done: 3 }[b.status || 'reading'] ?? 2);
    const books = all.filter((b) => arNorm(`${b.title || ''} ${b.author || ''}`).includes(qn)).sort((x, y) => rank(x) - rank(y));
    // books-r4-1 (judges): every book result keeps its one-line author (the box finds authors too)
    const groups = [];
    let n = 0;
    for (const b of all) {
      if (!A.Hd || n >= 60) break;
      const hs = A.Hd.list(b.id).filter((h) => arNorm(A.Hd.title(h)).includes(qn)).slice(0, 60 - n);
      if (!hs.length) continue;
      n += hs.length;
      groups.push(`<section class="lib-hds"><header>${V.cover(b, 'xs')}<b dir="auto">${esc(b.title)}</b></header>${hs
        .map((h) => {
          const up = A.Hd.pathAt(b.id, h.p, h.y || 0).filter((x) => x.l < h.l).map((x) => A.Hd.short(A.Hd.title(x)));
          return `<button class="lib-hd l${h.l}" data-act="hd-go" data-b="${esc(b.id)}" data-p="${h.p}" data-y="${h.y || 0}">${A.Hd.icon(h.l)}<span><b dir="auto">${esc(A.Hd.title(h))}</b>${up.length ? `<small dir="auto">${esc(up.join(' › '))}</small>` : ''}</span><small class="lib-p">${L('ص', 'p.')} ${L.num(h.p)}</small></button>`;
        })
        .join('')}</section>`);
    }
    if (!books.length && !groups.length) return `<p class="muted lib-none">${L(`مالقيتش كتاب ولا فصل فيه «${esc(q)}».`, `No book or chapter matches «${esc(q)}».`, `لم أجد كتابًا ولا فصلًا فيه «${esc(q)}».`)}</p>`;
    return `${books.length ? `<section class="lib-sec"><h2>${L('كتب', 'Books', 'كتب')}${books.length > 1 ? ` <small class="cnt">${L.num(books.length)}</small>` : ''}</h2><div class="rcards">${books.map((b) => (isOther(b) ? otherRow(b) : (b.status || 'reading') === 'reading' && !finMine(b) ? rcard(b, true, true) : tile(b))).join('')}</div></section>` : ''}
      ${groups.length ? `<section class="lib-sec"><h2>${L('في الفهارس', 'In the contents', 'في الفهارس')} <small class="cnt">${L.num(n)}</small></h2>${groups.join('')}</section>` : ''}`;
  }
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'lib-q' || V.state.route !== 'books') return;
    V.state.opts = Object.assign({}, V.state.opts, { q: e.target.value });
    V.render();
  });

  /* ---------- «رتّب كتبك» by hold and drag (owner, 2026-12-11: «عايز الكتب ممكن تترتب بـ hold, drag and drop») ----------
     In «بنقرأ دلوقتي» (`.lib-now .rcards[data-bo-drag]`: 2+ of my circle books; «كتب تانية في الحلقة», «خلّصناها» and
     private books are not in it). A finger held 400ms without moving 8px lifts the card (a little bigger, the lifted
     shadow, U.buzz); moving first is the page's scroll. A mouse lifts it after a 6px drag or the same hold. The lifted
     card follows (up and down in the rows of look «ج»; both ways in the covers' grid of look «أ» and in the laptop's
     grid, to the nearest place), the others slide to their new places, the page scrolls by
     itself near the top bar and the tab bar; letting go saves through the sheet's write (`priv.bookOrder`, the private
     books keep their places), so Today's strip and the widget follow. A second finger, the app going away, Esc or
     touchcancel put everything back. A lift never presses the card (its click is swallowed). The «رتّب» sheet stays as
     the accessible way. Re-draws wait while a card is up (they would reset its style), then run. Reduced motion: no
     slides. */
  const BO_HOLD = 400;
  const boCalm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const BO_SEL = '#screen[data-route="books"] .lib-now .rcards[data-bo-drag] > .rcard[data-go^="book-"]';
  let bo = null; // the press or the drag under way
  let boDone = 0; // when a lift ended: the click it leaves behind is swallowed
  let boLate = 0; // a re-draw asked for while a card was up (2: a forced one)
  const render0 = V.render;
  V.render = function (...args) {
    if (bo && bo.on) {
      boLate = Math.max(boLate, args[0] ? 2 : 1);
      return;
    }
    return render0.apply(this, args);
  };
  V.bookDrag = () => !!(bo && bo.on);
  const boCanStart = (card) =>
    !!card && !(V.sheets && V.sheets.length) && !(A.R && A.R.isOpen && A.R.isOpen()) && card.parentElement.querySelectorAll(':scope > .rcard').length > 1;
  function boPress(card, x, y, kind) {
    boStop();
    bo = { card, x, y, cx: x, cy: y, kind, on: false };
    bo.timer = setTimeout(() => bo && bo.card === card && !bo.on && boLift(), BO_HOLD);
  }
  function boStop() { // forget a press that never lifted
    if (bo && !bo.on) {
      clearTimeout(bo.timer);
      bo = null;
    }
  }
  // the bars that cover the page's top and bottom (the auto-scroll starts at their edges)
  const boEdges = () => {
    const hud = document.querySelector('.hud');
    const nav = document.querySelector('.nav');
    const top = hud ? Math.max(0, hud.getBoundingClientRect().bottom) : 0;
    const nr = nav && nav.offsetParent !== null ? nav.getBoundingClientRect() : null;
    const bot = nr && nr.top > innerHeight / 2 ? nr.top : innerHeight;
    return { top, bot };
  };
  function boLift() {
    const d = bo;
    const card = d.card;
    const box = card.parentElement;
    if (!card.isConnected || !box || !boCanStart(card)) return void (bo = null);
    clearTimeout(d.timer);
    d.on = true;
    d.box = box;
    d.cards = [...box.querySelectorAll(':scope > .rcard')];
    d.from = d.cards.indexOf(card);
    d.to = d.from;
    d.sy = scrollY;
    d.grid = getComputedStyle(box).display === 'grid';
    // where each card sits now, in page terms (the page scrolls under the finger)
    d.rects = d.cards.map((c) => {
      const r = c.getBoundingClientRect();
      return { x: r.left, y: r.top + scrollY, w: r.width, h: r.height };
    });
    d.gap = d.rects.length > 1 && !d.grid ? d.rects[1].y - (d.rects[0].y + d.rects[0].h) : 0;
    box.classList.add('bo-on');
    if (boCalm()) box.classList.add('bo-calm');
    card.classList.add('bo-lift');
    document.documentElement.classList.add('bo-dragging');
    U.buzz('soft');
    if (d.kind === 'touch') {
      document.addEventListener('touchmove', boTouchMove, { passive: false });
      document.addEventListener('touchend', boTouchEnd, { passive: false });
      document.addEventListener('touchcancel', boCancelEv, { passive: true });
    }
    document.addEventListener('keydown', boKey, true);
    window.addEventListener('blur', boCancelEv);
    d.raf = requestAnimationFrame(boTick);
    boMove(d.cx, d.cy);
  }
  // the lifted card under the finger, the others in their new places
  function boMove(cx, cy) {
    const d = bo;
    if (!d || !d.on) return;
    d.cx = cx;
    d.cy = cy;
    const dx = d.grid ? cx - d.x : 0;
    const dy = cy + scrollY - (d.y + d.sy);
    d.card.style.translate = `${dx}px ${dy}px`;
    const me = d.rects[d.from];
    const mx = me.x + me.w / 2 + dx;
    const my = me.y + me.h / 2 + dy;
    let to;
    if (d.grid) {
      // the nearest place in the grid
      let best = Infinity;
      d.rects.forEach((r, i) => {
        const dd = Math.hypot(r.x + r.w / 2 - mx, r.y + r.h / 2 - my);
        if (dd < best) (best = dd), (to = i);
      });
    } else to = d.rects.filter((r, i) => i !== d.from && r.y + r.h / 2 < my).length;
    if (to === d.to) return;
    d.to = to;
    const order = boOrder(d);
    if (d.grid) {
      order.forEach((c, j) => {
        if (c === d.card) return;
        const i = d.cards.indexOf(c);
        c.style.translate = `${d.rects[j].x - d.rects[i].x}px ${d.rects[j].y - d.rects[i].y}px`;
      });
    } else {
      let y = d.rects[0].y;
      order.forEach((c) => {
        const i = d.cards.indexOf(c);
        if (c !== d.card) c.style.translate = `0px ${y - d.rects[i].y}px`;
        y += d.rects[i].h + d.gap;
      });
    }
    U.buzz(6);
  }
  const boOrder = (d) => {
    const o = d.cards.filter((c) => c !== d.card);
    o.splice(d.to, 0, d.card);
    return o;
  };
  // near the top bar or the tab bar the page scrolls by itself, faster the closer the finger
  function boTick() {
    const d = bo;
    if (!d || !d.on) return;
    const { top, bot } = boEdges();
    const zone = 64;
    let v = 0;
    if (d.cy < top + zone) v = -Math.ceil(((top + zone - d.cy) / zone) * 14);
    else if (d.cy > bot - zone) v = Math.ceil(((d.cy - (bot - zone)) / zone) * 14);
    if (v) {
      const y0 = scrollY;
      scrollBy(0, v);
      if (scrollY !== y0) boMove(d.cx, d.cy);
    }
    d.raf = requestAnimationFrame(boTick);
  }
  function boEnd(keep) {
    const d = bo;
    if (!d || !d.on) return;
    bo = null;
    boDone = Date.now();
    cancelAnimationFrame(d.raf);
    document.removeEventListener('touchmove', boTouchMove, { passive: false });
    document.removeEventListener('touchend', boTouchEnd, { passive: false });
    document.removeEventListener('touchcancel', boCancelEv, { passive: true });
    document.removeEventListener('keydown', boKey, true);
    window.removeEventListener('blur', boCancelEv);
    document.documentElement.classList.remove('bo-dragging');
    const order = keep ? boOrder(d) : d.cards;
    const moved = keep && d.to !== d.from;
    const settle = () => {
      d.box.classList.remove('bo-on', 'bo-settle', 'bo-calm');
      d.card.classList.remove('bo-lift', 'bo-down');
      d.cards.forEach((c) => c.style.removeProperty('translate'));
      if (moved) order.forEach((c) => d.box.appendChild(c)); // the new order on the page until the saved one re-draws
      if (moved) boSave(order.map((c) => c.dataset.go.slice(5)));
      if (boLate || moved) {
        const force = boLate === 2;
        boLate = 0;
        V.render(force);
      }
    };
    if (boCalm()) return settle();
    // everything slides to where it lands: the lifted card to its new place (or back), the others with it
    d.box.classList.add('bo-settle');
    d.card.classList.add('bo-down');
    if (!keep) d.cards.forEach((c) => c.style.setProperty('translate', '0px 0px'));
    else {
      const j = d.to;
      if (d.grid) d.card.style.translate = `${d.rects[j].x - d.rects[d.from].x}px ${d.rects[j].y - d.rects[d.from].y}px`;
      else {
        let y = d.rects[0].y;
        for (const c of order) {
          if (c === d.card) break;
          y += d.rects[d.cards.indexOf(c)].h + d.gap;
        }
        d.card.style.translate = `0px ${y - d.rects[d.from].y}px`;
      }
    }
    setTimeout(settle, 200);
  }
  /* The sheet's write: my circle books in their new order in the places they held among the books I read (the
     private ones keep theirs); the ids of books not shown now keep their places after. */
  async function boSave(ids) {
    if (!D.canWrite()) return;
    const home = V.homeBooks ? V.homeBooks().map((b) => b.id) : ids;
    const mine = new Set(ids);
    const inHome = ids.filter((id) => home.includes(id));
    let k = 0;
    const all = home.map((id) => (mine.has(id) ? inHome[k++] : id)).concat(ids.filter((id) => !home.includes(id)));
    const old = S.priv && Array.isArray(S.priv.bookOrder) ? S.priv.bookOrder : [];
    const keep = old.filter((id) => !all.includes(id));
    try {
      await D.privUpdate((cur) => Object.assign(cur, { bookOrder: all.concat(keep) }));
    } catch (err) {}
  }
  const boCancelEv = () => boEnd(false);
  const boKey = (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    e.stopPropagation();
    boEnd(false);
  };
  function boTouchMove(e) {
    if (!bo || !bo.on) return;
    if (e.cancelable) e.preventDefault(); // the page holds still while a card is up
    if (e.touches.length !== 1) return boEnd(false);
    boMove(e.touches[0].clientX, e.touches[0].clientY);
  }
  function boTouchEnd(e) {
    if (!bo || !bo.on) return;
    if (e.cancelable) e.preventDefault(); // no click from the lifted card
    if (e.touches.length) return boEnd(false); // one of two fingers went up
    boEnd(true);
  }
  document.addEventListener('touchstart', (e) => {
    if (bo && bo.on) return boEnd(false); // a second finger
    boStop();
    if (e.touches.length !== 1) return;
    const card = e.target.closest && e.target.closest(BO_SEL);
    if (!boCanStart(card)) return;
    boPress(card, e.touches[0].clientX, e.touches[0].clientY, 'touch');
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!bo || bo.on) return;
    const t = e.touches[0];
    // moving first is the page's scroll; a second finger is something else
    if (e.touches.length !== 1 || Math.hypot(t.clientX - bo.x, t.clientY - bo.y) > 8) boStop();
  }, { passive: true });
  document.addEventListener('touchend', () => boStop(), { passive: true });
  document.addEventListener('touchcancel', () => boStop(), { passive: true });
  // a mouse: press on a card and drag 6px, or hold it
  document.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    if (bo && bo.on) return;
    const card = e.target.closest && e.target.closest(BO_SEL);
    if (!boCanStart(card)) return boStop();
    boPress(card, e.clientX, e.clientY, 'mouse');
  });
  document.addEventListener('pointermove', (e) => {
    if (!bo || bo.kind !== 'mouse' || e.pointerType !== 'mouse') return;
    if (bo.on) return boMove(e.clientX, e.clientY);
    if (Math.hypot(e.clientX - bo.x, e.clientY - bo.y) > 6) {
      bo.cx = e.clientX;
      bo.cy = e.clientY;
      boLift();
    }
  });
  document.addEventListener('pointerup', (e) => {
    if (!bo || bo.kind !== 'mouse' || e.pointerType !== 'mouse') return;
    if (bo.on) boEnd(true);
    else boStop();
  });
  document.addEventListener('pointercancel', (e) => {
    if (bo && bo.kind === 'mouse' && e.pointerType === 'mouse') bo.on ? boEnd(false) : boStop();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) bo && bo.on ? boEnd(false) : boStop();
  });
  // the cover's picture is not dragged out, and a held finger never opens the picture's menu
  document.addEventListener('dragstart', (e) => {
    if (e.target.closest && e.target.closest(BO_SEL)) e.preventDefault();
  });
  document.addEventListener('contextmenu', (e) => {
    if ((bo || Date.now() - boDone < 600) && e.target.closest && e.target.closest(BO_SEL)) e.preventDefault();
  });
  document.addEventListener('click', (e) => {
    if (Date.now() - boDone > 600 || !e.target.closest || !e.target.closest('.rcards')) return;
    boDone = 0;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  /* ---------- «اقرا معاهم» (2026-12-01): circle books being read that I don't read ----------
     One row under «بنقرأ دلوقتي» that opens in place («كتب تانية في الحلقة (N)», kept per phone), open by itself
     once for new arrivals. Each: cover, title, who reads it, a blue «اقرا معاهم» and, unanswered,
     a quiet «مش دلوقتي». No «متأخر», no progress bar: they are not mine. */
  const isOther = (b) => (b.status || 'reading') === 'reading' && !G.reads(b);
  // answered: an `in` of my own on its progress doc, or I added it (agent 1's V.bookAsked; the same rule if missing)
  const asked = (b) => {
    if (V.bookAsked) return V.bookAsked(b);
    const p = D.prog(b.id);
    return b.addedBy === S.me || (!!p && p.in !== undefined && p.in !== null);
  };
  function othersSec(list) {
    const key = `libSeen:${A.P.circle().id}:${S.me}`;
    const seen = new Set(U.store.get(key, []));
    const fresh = list.filter((b) => !seen.has(b.id));
    // Open once on entering «كتبنا». Books arriving while folded get a badge until the next opening.
    const unanswered = list.some((b) => !asked(b));
    if (V.state.othersAuto === undefined) V.state.othersAuto = fresh.length > 0;
    else if (V.state.othersPending && !unanswered) V.state.othersAuto = false; // last «مش دلوقتي»
    V.state.othersPending = unanswered;
    const open = V.state.othersAuto || U.store.get('libOthers', '') === '1';
    if (open && fresh.length) U.store.set(key, [...seen, ...fresh.map((b) => b.id)]);
    const count = L.num(fresh.length);
    const n = list.length;
    return `<section class="lib-sec lib-others${open ? ' open' : ''}">
      <button type="button" class="lx-head" data-act="lib-others" aria-expanded="${open}">
        <span class="lx-cvs" aria-hidden="true">${list.slice(0, 3).map((b) => V.cover(b, 'xs')).join('')}</span>
        <b>${L('كتب تانية في الحلقة', 'Other books in the circle', 'كتب أخرى في الحلقة')} <small class="cnt">${L.num(n)}</small></b>
        ${!open && fresh.length ? `<small class="cnt lx-new">${L(`${count} ${fresh.length === 1 ? 'جديد' : 'جداد'}`, `${count} new`, `${count} جديد`)}</small>` : ''}
        ${icon('down', 'lx-chev')}
      </button>
      ${open ? `<div class="lx-list">${list.map(otherRow).join('')}</div>` : ''}
    </section>`;
  }
  function otherRow(b) {
    const ask = !asked(b);
    const t = esc(b.title);
    return `<div class="lx-row${ask ? ' ask' : ''}">
      <button class="lx-main" data-go="book-${esc(b.id)}">${V.cover(b, 'sm')}
        <span class="lx-t"><b class="t-title" dir="auto">${t}</b>${b.author ? `<small dir="auto">${esc(b.author)}</small>` : ''}${V.readerFaces ? V.readerFaces(b) : ''}</span></button>
      ${D.canWrite() ? `<div class="lx-btns"><button class="btn lx-join" data-act="book-join" data-b="${esc(b.id)}" aria-label="${L(`اقرا ⁨${t}⁩ معاهم`, `Read ${t} with them`, `اقرأ ⁨${t}⁩ معهم`)}">${icon('users')}${L('اقرا معاهم', 'Read with them', 'اقرأ معهم')}</button>${ask ? `<button class="pill lx-skip" data-act="book-skip" data-b="${esc(b.id)}">${L('مش دلوقتي', 'Not now', 'ليس الآن')}</button>` : ''}</div>` : ''}
    </div>`;
  }
  V.actions['lib-others'] = (a) => {
    V.state.othersAuto = false;
    U.store.set('libOthers', a.getAttribute('aria-expanded') === 'true' ? '0' : '1');
    V.render(); // in place (V.patch keeps the page's scroll)
  };

  V.actions['lib-look'] = (a) => {
    U.store.set('libView', a.dataset.v === 'grid' ? 'grid' : 'row');
    V.render(); // in place (V.patch keeps the page's scroll)
  };

  /* What a book I'm reading says (the same words on the full card, the row and the grid's tile): my portion and when
     it is due, how far I am, who is in it right now. */
  function nowInfo(b) {
    const pct = bookPct(b);
    const w = G.myCurrent(b);
    const ws = G.wirds(b);
    // late in portions, as on «اليوم» («متأخر ٩ أوراد»), not days since my current one was due
    const nLate = w ? G.behind(b).late.length : 0;
    // At my pace has no deadlines. Show the distance to the plan here only,
    // without changing reminders, breaks, or the circle's late counts.
    let gap = 0;
    if (w && G.startOf(b).k === 'slow') {
      const done = D.prog(b.id)?.done || {}, today = U.today();
      gap = ws.filter(x => x.due < today && !done[x.id] && !G.awayOn(S.me, x.due)).length;
    }
    const dd = w ? U.diffDays(U.today(), w.due) : 0;
    const when = !w ? '' : gap ? L(`على مهلك، فاضل ${L.count(gap, 'wird')} عشان تلحق الخطة`, `At your pace, ${gap} portion${gap === 1 ? '' : 's'} behind schedule`, `على مهلك، الفارق عن الخطة ${L.count(gap, 'wird')}`)
      : nLate ? L(`متأخر ${L.count(nLate, 'wird')}`, `${nLate} portion${nLate > 1 ? 's' : ''} behind`, `متأخر بـ${L.count(nLate, 'wird')}`)
      : dd === 0 ? L('النهارده', 'Today', 'اليوم') : dd === 1 ? L('بكرة', 'Tomorrow', 'غدًا') : dd < 0 ? '' : L.due(w.due);
    const cls = !when ? '' : (gap || nLate) ? 'late' : dd === 0 ? 'now' : '';
    // Keep the full status in the accessible label. The visible badge
    // names the unit so its count can't be mistaken for a portion number.
    const count = gap || nLate;
    const tag = count ? `${icon('clock')}<span>${L.isAr() ? L.count(count, 'wird') : `${count} portion${count === 1 ? '' : 's'}`}</span>` : when;
    const portion = w ? L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`, `الورد ${L.num(w.n)}`) : '';
    // where I am when no portion waits: every portion done, or no plan yet
    const state = ws.length ? (w ? '' : L('خلّصت الأوراد', 'All portions done', 'أنهيت الأوراد')) : L('لسه مفيش خطة', 'No plan yet', 'لا خطة بعد');
    const pctT = `${L.num(Math.round(pct * 100))}${L.isAr() ? '٪' : '%'}`;
    // books-r3-1: no ٪ for a book with no plan that nobody here read yet
    const showPct = !!ws.length || pct > 0;
    const readers = D.readingNow(b.id);
    const who = readers.length === 1 ? D.name(readers[0].uid) : '';
    const live = !readers.length ? '' : who ? L(`⁨${who}⁩ في القراية`, `${who} is reading`, `⁨${who}⁩ في القراءة`)
      : L(`${L.num(readers.length)} في القراية`, `${readers.length} reading`, `${L.num(readers.length)} في القراءة`);
    // the whole card said in one line for a screen reader (the row and the tile show only part of it)
    const label = [b.title, [portion, when].filter(Boolean).join(' ') || state, showPct ? pctT : '', live].filter(Boolean).join(L('، ', ', '));
    return { pct, w, ws, nLate, dd, when, tag, cls, portion, state, pctT, showPct, readers, live, label };
  }
  // the first reader's face on the cover's corner with a green dot (+N when more); who it is is in the card's label
  const liveFace = (x) => {
    const rs = x.readers;
    if (!rs.length) return '';
    return `<span class="rl-face" title="${esc(x.live)}">${D.avatar(rs[0].uid, 'xs')}<i class="tl-dot"></i>${rs.length > 1 ? `<b>+${L.num(rs.length - 1)}</b>` : ''}</span>`;
  };
  const nowCard = (b, look) => (look === 'grid' ? gridCard(b) : rowCard(b));
  /* «ج» (owner's pick, 2026-12-11): one slim edged row a book with the lip — a small cover (the first reader's face on
     its corner), the title on one line, «النهارده» / «متأخر …» as a pill or else my portion's number, and a ٪ ring. */
  function rowCard(b) {
    const x = nowInfo(b);
    const fact = x.cls ? `<span class="due rc-due ${x.cls}">${x.tag}</span>` : `<span>${x.portion || x.state}</span>`;
    return `<button class="rcard rc-row" data-go="book-${esc(b.id)}" aria-label="${esc(x.label)}">
      <span class="rr-cv">${V.cover(b, 'sm')}${liveFace(x)}</span>
      <span class="rc-b"><b class="t-title" dir="auto">${esc(b.title)}</b></span>
      <small class="rc-w">${fact}</small>
      ${x.showPct ? `<span class="rc-p">${V.ring(x.pct, `<small>${x.pctT}</small>`, x.pct >= 1 ? 'jade' : 'lapis', 40)}</span>` : ''}
    </button>`;
  }
  /* «أ» (owner's pick): a grid of covers, 3 a row — «النهارده» / «متأخر …» on the cover's foot (half over its edge, so
     it never covers a made-up cover's title, which sits from the top), the first reader on its top corner; under it
     the title, my portion and ٪, and a thin bar. */
  function gridCard(b) {
    const x = nowInfo(b);
    return `<button class="rcard rc-tile" data-go="book-${esc(b.id)}" aria-label="${esc(x.label)}">
      <span class="rt-cv">${V.cover(b, '')}${x.cls ? `<span class="rt-tag due ${x.cls}">${x.tag}</span>` : ''}${liveFace(x)}</span>
      <b class="t-title" dir="auto">${esc(b.title)}</b>
      <span class="rt-m"><small class="rc-w">${x.portion || x.state}</small>${x.showPct ? `<small class="rt-pc">${x.pctT}</small>` : ''}</span>
      ${x.showPct ? V.bar(x.pct, x.pct >= 1 ? 'jade' : 'lapis') : ''}
    </button>`;
  }

  /* A book being read: cover, title, my current portion and progress. Under «بنقرأ دلوقتي» no author (it is on the
     book page, shelf-r4-2); a search result keeps it (it may be what matched). */
  function rcard(b, now = false, au = !now) {
    const { pct, w, ws, readers, cls, when, tag } = nowInfo(b);
    return `<button class="rcard" data-go="book-${esc(b.id)}">
      ${V.cover(b, 'sm')}
      <span class="rc-b"><b class="t-title" dir="auto">${esc(b.title)}</b>${b.author && au ? `<small dir="auto">${esc(b.author)}</small>` : ''}
        <small class="rc-w">${ws.length ? (w ? `<span>${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`, `الورد ${L.num(w.n)}`)}</span>${when ? ` <span class="due rc-due ${cls}" aria-label="${esc(when)}" role="img">${tag}</span>` : ''}` : L('خلّصت الأوراد', 'All portions done', 'أنهيت الأوراد')) : L('لسه مفيش خطة', 'No plan yet', 'لا خطة بعد')}</small>
        ${/* books-r3-1: no empty ٪٠ bar under «لسه مفيش خطة» (a book with no plan that nobody here read yet) */ !ws.length && pct <= 0 ? '' : `<span class="rc-p">${V.bar(pct, pct >= 1 ? 'jade' : 'lapis')}<small>${L.num(Math.round(pct * 100))}${L.isAr() ? '٪' : '%'}</small></span>`}
        ${liveTag(readers)}</span>${/* n68-rb: no ‹ on «كتبنا»'s rows (owner: they are clearly tappable) */ ''}
    </button>`;
  }
  // «في القراية», led by who: up to 3 small faces (+N), a green live dot on the first face's corner (shelf-r3-12),
  // then the words («دلوقتي» is in the heading «بنقرأ دلوقتي», shelf-r4-2)
  const liveTag = (rs) => {
    if (!rs.length) return '';
    const more = rs.length - 3;
    const who = `<span class="tl-avs">${rs.slice(0, 3).map((r) => D.avatar(r.uid, 'xs')).join('')}<b class="tl-dot" aria-hidden="true"></b>${more > 0 ? `<i>+${L.num(more)}</i>` : ''}</span>`;
    // one reader: named beside the face («عمر في القراية»; a face alone didn't say who, shelf-r5-8)
    const n = rs.length === 1 ? esc(D.name(rs[0].uid)) : '';
    return `<span class="t-live">${who}${n ? L(`⁨${n}⁩ في القراية`, `${n} is reading`, `⁨${n}⁩ في القراءة`) : L('في القراية', 'reading', 'في القراءة')}</span>`;
  };

  /* A book up next or finished: the same row as one being read, smaller — cover, title and author, and its one
     fact on the row's far side, as a shelf row keeps its stars there (shelf-r5-6; it was a third line, last and
     smallest, with the card's far half empty). */
  function tile(b) {
    const pct = bookPct(b);
    const ws = G.wirds(b);
    const readers = D.readingNow(b.id);
    const done = (b.status || 'reading') === 'done';
    // finished by me too: a green «✓ ٢٥ أكتوبر» (the day the circle finished it; the section's title already says
    // «خلّصناها»); finished by the circle, not me: how far I got («قريت ٤٠٪»), else the day; up next: the day it
    // starts once it has a plan (its pages are on the book page, in the line under its title)
    // B6-1: finished by me while the circle reads on («خلّصته»): ✓ and the day I finished, my stars when I rated it
    const fm = finMine(b);
    const day = fm ? L.dayShort(U.isoKey(finAt(b))) : done && b.doneAt ? L.dayShort(String(b.doneAt).slice(0, 10)) : '';
    // notes63 B8-15: on «خلّصناها» too, a book I finished (`prog.finished`, «خلّصت الكتاب» or on paper) is mine, with my stars
    const mine = fm || !!finAt(b) || (done && pct >= 1);
    const stars = mine ? myStars(b) : 0;
    const fact = done
      ? (pct > 0 && !mine ? L(`قريت ${L.num(Math.round(pct * 100))}٪`, `${Math.round(pct * 100)}% read`, `قرأت ${L.num(Math.round(pct * 100))}٪`) : mine ? '' : day)
      : ws.length ? L(`يبدأ ${L.dayShort(ws[0].start)}`, `starts ${L.dayShort(ws[0].start)}`, `يبدأ ${L.dayShort(ws[0].start)}`)
        // books-r2-4: an up-next book with no plan says so at the row's end (its far half was empty), the search's words
        : L('لسه مفيش خطة', 'No plan yet', 'لا خطة بعد');
    const end = mine ? `<small class="rc-end rc-done" title="${L('خلّصته', 'You finished it', 'أنهيته')}">${icon('check')}${day || L('خلّصته', 'You finished it', 'أنهيته')}</small>`
      : fact ? `<small class="rc-end">${fact}</small>` : '';
    return `<button class="rcard rc-sm" data-go="book-${esc(b.id)}">
      ${V.cover(b, 'sm')}
      <span class="rc-b"><b class="t-title" dir="auto">${esc(b.title)}</b>${b.author ? `<small dir="auto">${esc(b.author)}</small>` : ''}
        ${stars ? `<span class="rc-stars">${V.stars(stars)}</span>` : ''}${liveTag(readers)}</span>${end}
    </button>`;
  }

  /* ---------- proposals & votes for the next book ---------- */
  /* notes63 B1-8: the owner and admins decide on each suggestion: «اقبله» (`ok = {by, at}`) or «مش دلوقتي» (`no = {by,
     at, why?}` + `chosen: 'no'`, so older apps drop it from their list too). An accepted one waits for its file
     («اتقبل ✓ — مستني الملف», first in the list) and «ارفع الملف» opens the add sheet with the suggestion (V.addBook
     with `proposal`); once the book is saved the server marks the suggestion `chosen` = the book's id, in the same
     write (docs_book_publish_*). Refused and chosen ones leave the list. */
  const propAdmin = () => D.canWrite() && !!(S.isOwner || S.canEdit);
  // who may upload an accepted suggestion's file: the owner and admins, and (B1-8b, the owner's default) the member who
  // suggested it, who then becomes the book's adder (its planner); the server's member_may_add_book
  V.propUpOk = (p) => !!p && (V.canAddBook() || (p.by === S.me && D.canWrite()));
  // notes63 B13-1: a suggestion that came with its file (`file.parts`, uploaded with it)
  V.propHasFile = (p) => !!(p && p.file && Array.isArray(p.file.parts) && p.file.parts.length);
  function proposalsBlock(first = false) {
    const list = [...S.proposals.values()].filter((p) => !p.chosen).sort((a, b) => !!b.ok - !!a.ok || votes(b) - votes(a) || String(a.at).localeCompare(String(b.at)));
    const admin = propAdmin();
    // «في المقدمة» = the most-voted suggestion still waiting (accepted ones sort first and carry their own state)
    const [top, second] = list.filter(waiting);
    const leadId = top && (!second || votes(top) > votes(second)) ? top.id : null;
    // outlined (no shadow: the book card is the page's raised one); with no suggestions it is one row, the
    // title and «اقترح»
    return `<section class="card sect props${list.length ? '' : ' none'}" id="props">
      <header><h2>${/* books-r4-8 (judges): «بعد كده» only once the circle has a book; English short enough to keep «+ Suggest» on
        its row */ first ? L('نقرأ إيه؟', 'What to read?', 'ماذا نقرأ؟') : L('نقرأ إيه بعد كده؟', 'What next?', 'ماذا نقرأ بعد ذلك؟')}</h2>${D.canWrite() ? `<button class="btn ghost sm" data-act="propose">${icon('plus')}${L('اقترح', 'Suggest')}</button>` : ''}</header>
      ${list.length ? `<ul class="plist">${list.map((p) => {
        const mine = p.votes && p.votes[S.me];
        const n = votes(p);
        const acts = p.ok && V.propHasFile(p)
          // B13-2: accepted, its book not made yet (an older app's «اقبله», or a save that failed): «نزّله للحلقة»
          ? `<div class="pl-acts"><span class="pl-okt">${icon('check')}${L('اتقبل', 'Accepted', 'قُبل')}</span>${V.propUpOk(p) ? `<button type="button" class="btn sm pl-pub" data-act="prop-pub" data-id="${esc(p.id)}">${icon('books')}${L('نزّله للحلقة', 'Publish it', 'انشره للحلقة')}</button>` : ''}</div>`
          : p.ok
          ? `<div class="pl-acts"><span class="pl-okt">${icon('check')}${L('اتقبل — مستني الملف', 'Accepted — waiting for the file', 'قُبل — بانتظار الملف')}</span>${V.propUpOk(p) ? `<button type="button" class="btn sm pl-up" data-act="prop-up" data-id="${esc(p.id)}">${icon('upload')}${L('ارفع الملف', 'Upload the file', 'ارفع الملف')}</button>` : ''}</div>`
          : admin ? `<div class="pl-acts"><button type="button" class="pill pl-ok" data-act="prop-ok" data-id="${esc(p.id)}">${icon('check')}${L('اقبله', 'Accept', 'اقبله')}</button><button type="button" class="pill pl-no" data-act="prop-no" data-id="${esc(p.id)}">${L('مش دلوقتي', 'Not now', 'ليس الآن')}</button>${/* B13-1: the admins open its file to decide */ V.propHasFile(p) ? `<button type="button" class="pill pl-file" data-act="prop-file" data-id="${esc(p.id)}">${icon('file')}${L('الملف', 'The file', 'الملف')}</button>` : ''}</div>` : '';
        return `<li class="${p.ok ? 'pl-acc' : ''}">${V.coverOf ? V.coverOf(p, 'xs') : V.genCover(p.title, p.author, 'xs')}<div class="pl-t"><b dir="auto">${esc(p.title)}</b><small>${p.author ? `<span dir="auto">${esc(p.author)}</span> • ` : ''}${p.pages ? `${V.propHasFile(p) ? `<span class="pl-fi" title="${L('الملف مرفوع', 'File uploaded', 'الملف مرفوع')}">${icon('file')}</span>` : ''}${L.count(+p.pages, 'page')} • ` : ''}${L('اقتراح', 'by')} ${esc(D.name(p.by))}</small>${p.note ? `<p dir="auto">${esc(p.note)}</p>` : ''}</div>
          <div class="pl-v">${p.id === leadId && n ? `<span class="lead-tag">${L('في المقدمة', 'Leading')}</span>` : ''}<button class="vote${mine ? ' on' : ''}" data-act="vote" data-id="${esc(p.id)}" ${D.canWrite() ? '' : 'disabled'}>${icon('vote')}<b>${L.num(n)}</b></button>
          ${S.canEdit || p.by === S.me ? `<button class="ib sm" data-act="prop-menu" data-id="${esc(p.id)}" aria-label="${L('اختيارات', 'Options', 'خيارات')}">${icon('more')}</button>` : ''}</div>${acts}</li>`;
      }).join('')}</ul>` : ''}
    </section>`;
  }
  const votes = (p) => Object.values(p.votes || {}).filter(Boolean).length;

  /* notes63 B1-7: who adds a circle book straight away (the server's docs_books_add_guard): the owner and admins. Anyone
     else's «＋ ضيف» is «اقترح كتاب»: the suggestion sheet, then the admins decide («اقبله» / «مش دلوقتي»). */
  V.canAddBook = () => D.canWrite() && !!(S.isOwner || S.canEdit);
  V.propose = (pre = {}) => {
    // the PDF picked on this phone: {pages, bytes}; notes63 B13-1: with its bytes (`buf`) and what the book needs from it
    // (`facts`) it goes up with the suggestion, to `prop/<me>/<suggestion id>/` in the books bucket (only I, the owner
    // and admins read it until a book is made from it)
    let file = null;
    let reading = 0; // a PDF being read (its generation: ✕ or a second pick drops an older read)
    const canUp = !!S.assets && D.canWrite();
    const fileLine = (f) => (f.pages ? L.count(f.pages, 'page') : '') + (f.pages && f.bytes ? ' • ' : '') + (f.bytes ? L(`${L.num(Math.max(1, Math.round(f.bytes / 1048576)))} ميجا`, `${Math.max(1, Math.round(f.bytes / 1048576))} MB`, `${L.num(Math.max(1, Math.round(f.bytes / 1048576)))} ميغابايت`) : '');
    const pickWords = () => L('عندك الملف؟ اختاره (اختياري)', 'Have the file? Pick it (optional)', 'لديك الملف؟ اختره (اختياري)');
    V.sheet({
      title: pre.editId ? L('عدّل الاقتراح', 'Edit suggestion') : L('اقترح كتاب للحلقة', 'Suggest a book', 'اقترح كتابًا للحلقة'),
      html: `${pre.editId || pre.title || V.canAddBook() ? '' : V.mineRow()}${A.B ? A.B.box('pr-bs') : ''}<form id="prop-form" class="form">
        ${A.B ? A.B.coverField('pr-cover', pre.cover, pre.title) : ''}
        <label for="pr-title">${L('اسم الكتاب', 'Title')}</label><input id="pr-title" required maxlength="140" dir="auto" value="${esc(pre.title || '')}" autofocus>
        <label for="pr-author">${L('المؤلف', 'Author')}</label><input id="pr-author" maxlength="100" dir="auto" value="${esc(pre.author || '')}">
        <label for="pr-note">${L('ليه الكتاب ده؟', 'Why this book?', 'لماذا هذا الكتاب؟')}</label><textarea id="pr-note" rows="3" maxlength="${U.MAX.suggest}" dir="auto">${esc(pre.note || '')}</textarea>
        ${pre.editId ? '' : `<div class="pr-file-w"><label class="pr-file"><input type="file" id="pr-file" accept="application/pdf,.pdf" hidden>${icon('file')}<span class="pr-file-t">${pre.pages ? fileLine(pre) : pickWords()}</span></label><button type="button" class="ib pr-x" data-pr-x hidden aria-label="${L('شيل الملف', 'Remove the file', 'أزل الملف')}">${icon('close')}</button></div>`}
        ${pre.editId || V.canAddBook() ? '' : `<p class="pr-who">${icon('users')}<span>${L('المشرفين هيشوفوه ويقرروا', 'The admins will see it and decide', 'سيراه المشرفون ويقررون')}</span></p>`}
        <p class="err-t pr-err" hidden></p>
        <div class="row-btns end"><button class="btn">${icon(pre.editId ? 'check' : 'vote')}${pre.editId ? L('احفظ', 'Save') : L('اقترح', 'Suggest')}</button></div></form>
        <div class="pr-prog" hidden></div>`,
      onMount: (body, api) => {
        if (A.B) {
          A.B.bindCover(body, 'pr-cover', () => body.querySelector('#pr-title').value);
          A.B.bind(body, 'pr-bs', (b) => {
            body.querySelector('#pr-title').value = b.title;
            body.querySelector('#pr-author').value = b.author;
            if (b.cover) A.B.setCover(body, 'pr-cover', b.cover, b.title);
          });
        }
        // the PDF, if picked: its pages and size for the sheet and the suggestion's row
        if (pre.pages) file = { pages: +pre.pages || 0, bytes: +pre.bytes || 0 };
        const errEl = body.querySelector('.pr-err');
        const showErr = (t) => {
          errEl.textContent = t || '';
          errEl.hidden = !t;
        };
        body.addEventListener('click', (e) => {
          if (!e.target.closest('[data-pr-x]')) return;
          file = pre.pages ? { pages: +pre.pages || 0, bytes: +pre.bytes || 0 } : null;
          reading = 0;
          const inp = body.querySelector('#pr-file');
          if (inp) inp.value = '';
          body.querySelector('.pr-file-t').textContent = file ? fileLine(file) : pickWords();
          body.querySelector('.pr-file').classList.toggle('on', !!file);
          body.querySelector('[data-pr-x]').hidden = true;
          showErr('');
        });
        body.addEventListener('change', async (e) => {
          if (e.target.id !== 'pr-file' || !e.target.files[0]) return;
          const f = e.target.files[0];
          const t = body.querySelector('.pr-file-t');
          if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) return U.toast(L('اختار ملف PDF', 'Please choose a PDF', 'اختر ملف PDF'), 'warn');
          t.textContent = L('بقرأ الملف…', 'Reading the file…', 'أقرأ الملف…');
          showErr('');
          const gen = (reading = Date.now() + Math.random());
          try {
            const buf = await f.arrayBuffer();
            const pdf = await A.R.openPdf(new Uint8Array(buf.slice(0)));
            const facts = canUp ? await pdfFacts(pdf) : null;
            if (reading !== gen) return pdf.destroy().catch(() => {});
            reading = 0;
            file = Object.assign({ pages: pdf.numPages, bytes: f.size }, canUp ? { buf, facts } : {});
            pdf.destroy().catch(() => {});
            const ti = body.querySelector('#pr-title');
            if (!ti.value.trim()) ti.value = cleanFileName(f.name);
          } catch (x) {
            if (reading !== gen) return;
            reading = 0;
            // a file that can't be read can't become the book: it isn't sent
            file = pre.pages ? { pages: +pre.pages || 0, bytes: +pre.bytes || 0 } : null;
            e.target.value = '';
            t.textContent = file ? fileLine(file) : pickWords();
            body.querySelector('.pr-file').classList.toggle('on', !!file);
            return showErr(x && x.name === 'PasswordException' ? L('الملف ده عليه كلمة سر. افتحه واحفظه من غيرها وجرّب تاني.', 'This PDF is password protected. Save a copy without a password and try again.', 'هذا الملف محمي بكلمة مرور. احفظ نسخة منه دون كلمة مرور وحاول مرة أخرى.') : L('مش قادر أقرأ الملف ده. اتأكد إنه PDF سليم.', "Couldn't read this file. Make sure it's a valid PDF.", 'تعذّرت قراءة هذا الملف. تأكد أنه ملف PDF سليم.'));
          }
          t.textContent = fileLine(file);
          body.querySelector('.pr-file').classList.add('on');
          body.querySelector('[data-pr-x]').hidden = !file.buf;
        });
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          const title = body.querySelector('#pr-title').value.trim();
          if (!title) return;
          if (A.B && A.B.coverBusy(body, 'pr-cover')) return U.toast(A.B.coverWaitMsg(), 'warn'); // B8-12
          if (reading) return U.toast(L('استنى الملف يتقري الأول', 'Wait for the file to be read first', 'انتظر قراءة الملف أولًا'), 'warn');
          const cover = A.B ? A.B.coverValue(body, 'pr-cover') : '';
          const author = body.querySelector('#pr-author').value.trim();
          const note = body.querySelector('#pr-note').value.trim();
          if (pre.editId) {
            api.close();
            await D.update(`proposals/${pre.editId}`, { title, author, cover, note, edited: U.nowIso() });
            return U.toast(L('اتعدّل ✓', 'Updated ✓', 'تم التعديل ✓'));
          }
          const id = D.newId();
          const extra = Object.assign(file && file.pages ? { pages: file.pages } : {}, file && file.bytes ? { bytes: file.bytes } : {}, pre.my ? { my: pre.my } : {});
          const doc = Object.assign({ title, author, cover, note, by: S.me, at: U.nowIso(), votes: { [S.me]: U.nowIso() } }, extra);
          if (!(file && file.buf && canUp)) {
            api.close();
            await D.set(`proposals/${id}`, doc);
            return U.toast(L('✓ الاقتراح نزل', '✓ Suggested', '✓ نُشر الاقتراح'));
          }
          // B13-1: the file first (the server takes the suggestion only once its file is there), then the suggestion
          const form = body.querySelector('#prop-form');
          const pg = body.querySelector('.pr-prog');
          const prog = (t, f, sub = '') => (pg.innerHTML = `<div class="ab-prog">${V.star('', 'gold spin')}<b>${t}</b>${V.bar(f, 'gold')}<small>${sub}</small></div>`);
          const upWords = L('برفع الملف…', 'Uploading the file…', 'أرفع الملف…');
          form.hidden = true;
          pg.hidden = false;
          showErr('');
          prog(upWords, 0.05);
          let parts = [];
          let code = '';
          try {
            const r = await S.assets.list().catch(() => null);
            const u = r && r.usage;
            if (u && u.cap && u.bytes + file.buf.byteLength > u.maxBytes) throw { code: 'quota_or_state' };
            parts = await V.uploadBookParts(file.buf, file.pages, {
              dir: `prop/${S.me}/${id}`,
              onProg: (k, f, label) => prog(k === 'split' ? L('بقسّم الملف أجزاء…', 'Splitting into parts…', 'أقسّم الملف إلى أجزاء…') : upWords, f, label),
            });
            prog(L('بنحفظ الاقتراح…', 'Saving the suggestion…', 'نحفظ الاقتراح…'), 1);
            const fx = file.facts;
            doc.file = Object.assign({ parts, size: fx.sizes[0], fp: fx.fp || '', lang: fx.script || (U.isArabic(title) ? 'ar' : 'en') }, fx.same ? {} : { sizes: fx.sizes }, fx.toc && fx.toc.length ? { toc: fx.toc } : {}, fx.cover ? { cover: fx.cover } : {});
            code = 'save';
            await D.set(`proposals/${id}`, doc);
          } catch (x) {
            console.warn(x);
            // nothing left behind: the uploaded parts and this phone's copies of them; the sheet comes back as it was
            for (const p of parts) S.assets.delete(p.id).catch(() => {});
            if (parts.length) D.cacheDel(parts.map((p) => 'a:' + p.id));
            const c = code || (x && x.code);
            showErr(c === 'save' ? L('ماتحفظش. اتأكد من النت وجرّب تاني.', 'Not saved. Check your connection and try again.', 'لم يُحفظ. تأكد من اتصالك وحاول مرة أخرى.')
              : c === 'quota_or_state' ? L('مساحة الحلقة خلصت. شيل الملف وابعت الاقتراح من غيره.', 'The circle is out of storage. Remove the file and send the suggestion without it.', 'نفدت مساحة الحلقة. أزل الملف وأرسل الاقتراح دونه.')
                : c === 'too_large' ? L('صفحة واحدة في الملف أكبر من ٢٠ ميجا. صغّر الملف وجرّب تاني.', 'A single page is over 20 MB. Compress the PDF and try again.', 'إحدى صفحات الملف أكبر من ٢٠ ميغابايت. صغّر حجم الملف وحاول مرة أخرى.')
                  : c === 'rate_limited' ? L('رفعنا كتير ورا بعض. استنى دقيقة وجرّب تاني.', 'Too many uploads at once. Wait a minute and try again.', 'عمليات رفع كثيرة متتالية. انتظر دقيقة وحاول مرة أخرى.')
                    : c === 'split' ? L('الملف كبير قوي. صغّره أو ابعت من غيره.', 'The file is too big. Compress it or send without it.', 'الملف كبير جدًا. صغّره أو أرسل دونه.')
                      : L('الرفع وقف. اتأكد من النت وجرّب تاني.', 'The upload stopped. Check your connection and try again.', 'توقّف الرفع. تأكد من اتصالك وحاول مرة أخرى.'));
            pg.hidden = true;
            form.hidden = false;
            return;
          }
          api.close();
          U.chime('ok');
          U.toast(L('✓ الاقتراح نزل', '✓ Suggested', '✓ نُشر الاقتراح'));
        });
      },
    });
  };
  V.actions.propose = () => V.propose();
  V.actions.vote = async (a) => {
    const p = S.proposals.get(a.dataset.id);
    if (!p || !D.canWrite()) return;
    const on = p.votes && p.votes[S.me];
    await D.update(`proposals/${p.id}`, { votes: { [S.me]: on ? false : U.nowIso() } });
    if (!on && A.Use) A.Use.hit('bk.vote');
    if (!on) U.chime('soft');
  };
  /* notes63 B1-9: suggestions in «الجديد ليك», built on the phone from S.proposals (no push): for the owner and admins
     each one waiting for them (`propose`, someone else's), for the suggester their own accepted (`propok`) or turned
     down (`propno`, the reason as its quoted words). «كتبنا»'s tab counts the waiting ones for the owner and admins. */
  const waiting = (p) => !!p && !p.ok && !p.no && !p.chosen;
  // The tab counts pending decisions for admins, outstanding votes for other members.
  V.propWaiting = (all = false) => {
    if (!D.canWrite()) return 0;
    const countAll = all || propAdmin();
    return [...S.proposals.values()].filter((p) => waiting(p) && (countAll || !p.votes?.[S.me])).length;
  };
  V.propInbox = () => {
    const out = [];
    const admin = propAdmin();
    for (const p of S.proposals.values()) {
      const book = { title: p.title || '' };
      if (admin && waiting(p) && p.by !== S.me && p.at) out.push({ t: p.at, kind: 'propose', who: p.by, pid: p.id, book });
      if (p.by !== S.me) continue;
      if (p.no && p.no.at && p.no.by !== S.me) out.push({ t: p.no.at, kind: 'propno', who: p.no.by, pid: p.id, book, text: p.no.why || '' });
      else if (p.ok && p.ok.at && p.ok.by !== S.me) out.push({ t: p.ok.at, kind: 'propok', who: p.ok.by, pid: p.id, book });
    }
    return out;
  };
  // «كتبنا» at the suggestions
  V.openProps = () => {
    V.go('books');
    setTimeout(() => {
      const el = document.getElementById('props');
      if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 150);
  };
  V.actions['open-props'] = V.openProps;
  /* notes63 B13-2: a suggestion that came with its file becomes the circle's book at once, from that file and the
     details read from it on the suggester's phone (`file`). Its suggester stays the adder and planner (the server lets
     the owner and admins name them, docs_books_guard) and the server marks the suggestion accepted and chosen in the
     same write. In «الجاي»: its planners start it and make its plan. */
  V.propPublish = async (p) => {
    const f = p.file;
    const id = U.rid(10);
    const last = f.parts[f.parts.length - 1] || {};
    const doc = {
      title: p.title, author: p.author || '', lang: f.lang || (U.isArabic(p.title) ? 'ar' : 'en'), pages: +p.pages || +last.to || 0, size: f.size,
      parts: f.parts, bytes: +p.bytes || f.parts.reduce((n, x) => n + (+x.bytes || 0), 0), cover: p.cover || f.cover || null,
      addedBy: p.by, addedAt: U.nowIso(), status: 'planned', wirds: [], fp: f.fp || '', proposal: p.id,
    };
    if (f.sizes) doc.sizes = f.sizes;
    if (f.toc && f.toc.length) doc.toc = f.toc;
    await D.set(`books/${id}`, doc);
    // the server did both already; for a database without it
    D.update(`proposals/${p.id}`, Object.assign({ chosen: id }, p.ok || !propAdmin() ? {} : { ok: { by: S.me, at: U.nowIso() } })).catch(() => {});
    return id;
  };
  const pubToast = (p) => U.toast(L(`اتقبل ✓ — <bdi>«${esc(p.title)}»</bdi> نزل للحلقة`, `Accepted ✓ — “<bdi>${esc(p.title)}</bdi>” is now the circle's`, `قُبل ✓ — <bdi>«${esc(p.title)}»</bdi> نُشر للحلقة`));
  V.actions['prop-pub'] = async (a) => {
    const p = S.proposals.get(a.dataset.id);
    if (!p || !p.ok || p.chosen || !V.propHasFile(p)) return;
    if (!V.propUpOk(p)) return V.noRole();
    a.disabled = true;
    try {
      await V.propPublish(p);
      U.chime('ok');
      pubToast(p);
    } catch (e) {
      a.disabled = false; // D.set said why
    }
  };
  V.actions['prop-ok'] = async (a) => {
    const p = S.proposals.get(a.dataset.id);
    if (!p || p.ok || p.chosen) return;
    if (!propAdmin()) return V.noRole();
    a.disabled = true;
    try {
      if (V.propHasFile(p)) {
        await V.propPublish(p);
        U.chime('ok');
        return pubToast(p);
      }
      await D.update(`proposals/${p.id}`, { ok: { by: S.me, at: U.nowIso() } });
      U.chime('ok');
      U.toast(L(`اتقبل ✓ — <bdi>«${esc(p.title)}»</bdi> مستني الملف`, `Accepted ✓ — “<bdi>${esc(p.title)}</bdi>” is waiting for its file`, `قُبل ✓ — <bdi>«${esc(p.title)}»</bdi> بانتظار الملف`));
    } catch (e) {
      a.disabled = false; // D.update said why
    }
  };
  /* «مش دلوقتي»: a short reason if they like (the suggester sees it in «الجديد ليك»), then it leaves the list. */
  V.actions['prop-no'] = (a) => {
    const p = S.proposals.get(a.dataset.id);
    if (!p || p.chosen) return;
    if (!propAdmin()) return V.noRole();
    V.sheet({
      title: L('مش دلوقتي؟', 'Not now?', 'ليس الآن؟'),
      needs: propAdmin,
      html: `<form class="form" id="pn-form">
        <p class="pn-what">${L(`<bdi>«${esc(p.title)}»</bdi> هيتشال من القايمة، والسبب هيظهر عند ⁨${esc(D.name(p.by))}⁩ في «الجديد ليك».`, `“<bdi>${esc(p.title)}</bdi>” leaves the list; ${esc(D.name(p.by))} sees why in «For you».`, `سيُزال <bdi>«${esc(p.title)}»</bdi> من القائمة، ويظهر السبب عند ⁨${esc(D.name(p.by))}⁩ في «الجديد لك».`)}</p>
        <label for="pn-why">${L('السبب (اختياري)', 'Why (optional)', 'السبب (اختياري)')}</label><textarea id="pn-why" rows="2" maxlength="200" dir="auto" placeholder="${L('مثلا: نخلّص اللي في إيدينا الأول', 'e.g. let us finish what we have first', 'مثلًا: ننهي ما بين أيدينا أولًا')}"></textarea>
        <p class="err-t" id="pn-err" hidden></p>
        <div class="row-btns end"><button class="btn">${L('مش دلوقتي', 'Not now', 'ليس الآن')}</button></div></form>`,
      onMount: (body, api) => {
        const f = body.querySelector('#pn-form');
        f.addEventListener('submit', async (e) => {
          e.preventDefault();
          const why = f.querySelector('#pn-why').value.replace(/\s+/g, ' ').trim();
          const btn = f.querySelector('.row-btns .btn');
          btn.disabled = true;
          try {
            await D.update(`proposals/${p.id}`, { no: Object.assign({ by: S.me, at: U.nowIso() }, why ? { why } : {}), chosen: 'no' });
            V.propDropFile(p).catch(() => {}); // B13-3: its file goes (a failure is left to the owner's sweep)
            api.close();
            U.toast(L('تمام، اتشال من القايمة', 'Done — it left the list', 'تم، أُزيل من القائمة'));
          } catch (x) {
            btn.disabled = false;
            const err = f.querySelector('#pn-err');
            err.textContent = L('ماتحفظش. اتأكد من النت وجرّب تاني.', 'Not saved. Check your connection and try again.', 'لم يُحفظ. تأكد من اتصالك وحاول مرة أخرى.');
            err.hidden = false;
          }
        });
      },
    });
  };
  // B13-1: a suggestion's file, opened by the owner or an admin to decide (the server lets them, and the suggester, read it)
  V.actions['prop-file'] = (a) => {
    const p = S.proposals.get(a.dataset.id);
    if (!p || !V.propHasFile(p)) return;
    V.download({ title: p.title, parts: p.file.parts });
  };
  /* notes63 B13-3: a suggestion's file goes when it is turned down or deleted («مش دلوقتي», «امسح الاقتراح»): the
     uploader (its suggester), the owner and admins may delete it. Never one a live book uses. */
  const propFilesFree = (p) => {
    if (!V.propHasFile(p)) return [];
    const used = new Set();
    for (const b of S.books.values()) for (const x of b.parts || []) used.add(x.id);
    return p.file.parts.map((x) => x.id).filter((id) => typeof id === 'string' && id.includes('/prop/') && !used.has(id));
  };
  V.propDropFile = async (p) => {
    const ids = propFilesFree(p);
    if (!ids.length || !S.assets) return;
    for (const id of ids) await S.assets.delete(id);
    D.cacheDel(ids.map((id) => 'a:' + id));
  };
  /* My own suggestion's file that nothing needs any more (turned down by an older app, or its book made from another
     file by an older app's «ارفع الملف»): my phone deletes it, once per phone, when the data is fresh */
  const cleanMine = () => {
    if (!S.assets || !D.fresh() || navigator.onLine === false) return;
    for (const p of S.proposals.values()) {
      if (p.by !== S.me || !V.propHasFile(p)) continue;
      const bk = p.chosen && p.chosen !== 'no' ? S.books.get(p.chosen) : null;
      if (!(p.no || p.chosen === 'no' || bk)) continue;
      const key = 'propClean:' + p.id;
      if (U.store.get(key)) continue;
      U.store.set(key, 1);
      V.propDropFile(p).catch(() => U.store.set(key, 0));
    }
  };
  let cleanT = 0;
  D.onChange(() => {
    clearTimeout(cleanT);
    cleanT = setTimeout(cleanMine, 2000);
  });
  /* The owner's sweep (pics.js «نضّف الملفات القديمة») also deletes suggestions' files left over, as the server lists
     them (prop_files_stray: an hour old, named by no live book and no suggestion still waiting) */
  V.propSweep = async () => {
    if (!A.P.propStray || !S.assets) return { n: 0, bytes: 0 };
    let list;
    try {
      list = await A.P.propStray();
    } catch (e) {
      if (e && e.code === 'unavailable') return { n: 0, bytes: 0 };
      throw e;
    }
    const C = A.P.circle().id;
    list = list.filter((f) => f && typeof f.name === 'string' && f.name.startsWith(C + '/prop/') && !f.name.includes('..'));
    for (const f of list) await S.assets.delete(f.name);
    return { n: list.length, bytes: list.reduce((n, f) => n + (+f.size || 0), 0) };
  };
  // «ارفع الملف» of an accepted suggestion: the add sheet, named after it
  V.actions['prop-up'] = (a) => {
    const p = S.proposals.get(a.dataset.id);
    if (!p || !p.ok || p.chosen) return;
    if (V.propHasFile(p)) return V.actions['prop-pub'](a); // notes63 B13-4: one with its file is published from it, never uploaded again
    if (!V.propUpOk(p)) return V.noRole();
    // B1-10: a suggestion made from my private book offers that same file, when it is on this phone
    V.addBook(Object.assign({ title: p.title, author: p.author, proposal: p.id }, p.by === S.me && p.my ? { my: p.my } : {}));
  };
  V.actions['prop-menu'] = (a) => {
    const p = S.proposals.get(a.dataset.id);
    if (!p) return;
    const items = [];
    // notes63 B13-4: not for a suggestion that came with its file («اقبله» makes its book from that file)
    if ((S.canEdit || S.isOwner) && !V.propHasFile(p))
      items.push({ ic: 'books', t: L('نبدأ الكتاب ده (ارفع الملف)', 'Start this book (upload the file)', 'ابدأ هذا الكتاب (ارفع الملف)'), fn: () => V.addBook({ title: p.title, author: p.author, proposal: p.id }) });
    // notes63 B1-5: only its author edits a suggestion (the server refuses anyone else, and the sheet closed before
    // saving, so an admin's edit was lost without a word); admins keep «امسح»
    if (p.by === S.me) items.push({ ic: 'edit', t: L('عدّل الاقتراح', 'Edit suggestion'), fn: () => V.propose(Object.assign({}, p, { editId: p.id })) });
    items.push({ ic: 'trash', danger: true, t: L('امسح الاقتراح', 'Delete suggestion', 'احذف الاقتراح'), fn: async () => {
      if (!(await V.confirm(L('هتمسح الاقتراح ده.', 'Delete this suggestion?', 'سيُحذف هذا الاقتراح.'), L('امسح', 'Delete', 'احذف'), true))) return;
      // B13-3: its file first (never a book's), then the suggestion; a file that won't go keeps the suggestion
      try {
        await V.propDropFile(p);
      } catch (e) {
        return U.toast(L('مقدرتش أمسح الملف. اتأكد من النت وجرّب تاني.', "Couldn't delete the file. Check your connection and try again.", 'تعذّر حذف الملف. تأكد من اتصالك وحاول مرة أخرى.'), 'warn');
      }
      D.del(`proposals/${p.id}`);
    } });
    V.menu(items);
  };


  /* ---------- book page ---------- */
  /* The same page for my own book (notes73 r4, owner: «زي كتب الحلقة، تجربة كاملة»), marked 🔒 «لوحدي»: my plan, my
     notes, my pictures; nothing about the circle on it and nothing of it sent anywhere. `priv` marks what differs. */
  // a route to a book of mine that isn't here, known once my books are in (v-core.js lands it on «مكتبتي»)
  V.myBookGone = (route) => {
    const id = String(route || '').startsWith('book-') ? route.slice(5) : '';
    // (the ones from my other circles come a moment after on a phone that never had them: D.fresh waits for them)
    return D.isPrivate(id) && !!S.loaded.myBooks && !S.myBooks.has(id) && (D.fresh() || navigator.onLine === false);
  };
  // its first button: the page I'm on (paper), picking the file (it is on another device), or reading; '' = none
  const myMainBtn = (b, at, done) => {
    if (b.paper && A.Paper) return done ? '' : `<button class="btn big" data-act="paper-log" data-b="${esc(b.id)}">${icon('book')}<span class="bp-read-t">${A.Paper.btnText()}</span></button>`;
    if (fileAway(b)) return `<label class="btn big">${icon('upload')}<span class="bp-read-t">${L('اختار الملف وكمّل', 'Pick the file and go on', 'اختر الملف وتابِع')}</span><input type="file" accept="application/pdf,.pdf" data-repick="${esc(b.id)}" hidden></label>`;
    return `<button class="btn big" data-act="my-read" data-b="${esc(b.id)}">${icon('play', 'flip-rtl')}<span class="bp-read-t">${done ? L('افتح الكتاب', 'Open book', 'افتح الكتاب') : at.cont ? L(`كمّل من ص ${L.num(at.p)}`, `Read from p. ${at.p}`, `تابِع من ص ${L.num(at.p)}`) : L('ابدأ القراية', 'Start reading', 'ابدأ القراءة')}</span></button>`;
  };
  V.screens.book = (id, opts = {}, keepNotes = false) => {
    const priv = D.isPrivate(id);
    const b = priv ? S.myBooks.get(id) : S.books.get(id);
    if (!b && priv) return '<div class="bookpage"></div>'; // my books are still coming in (V.myBookGone)
    if (!b) return V.empty(L('الكتاب ده مش موجود', 'Book not found', 'هذا الكتاب غير موجود'), L('يمكن اتمسح.', 'It may have been deleted.', 'ربما حُذف.'), `<button class="btn" data-go="books">${L('كتبنا', 'Our books')}</button>`);
    // the book's chat moved to the circle tab's «المجلس» (owner, 2026-12-04): an old «talk» tab shows the portions;
    // climb 53 [R1]: so does an old «التقدّم» («people») tab, and its sheet «مين وصل فين» opens over them (V.after)
    const tab = !opts.tab || opts.tab === 'talk' || opts.tab === 'people' ? 'plan' : opts.tab;
    const prog = D.prog(b.id);
    const at = G.openFor(b, { w: G.myCurrent(b) }); // the same page and words as Today's button (owner, 2026-12-08)
    // not started, though the reader would open past p. 1: pages only flipped through before my start with the
    // circle (G.openFor); «ابدأ القراية» opens my portion's start, as Today does (round 59: also when nothing was
    // flipped through, a late joiner whose portion starts past p. 1)
    const flipped = !at.cont && G.myPlace(b) > 1;
    const ws = G.wirds(b);
    const pct = bookPct(b);
    const sp = G.span(b);
    const fin = priv && !!(prog && prog.finished);
    const over = fin || pct >= 1;
    // is its file on this phone? asked once, as on Today's card
    if (priv && !b.paper && !(b.parts || []).length && D.localBook(b.id) === undefined) D.checkLocalBooks([b.id]).then((changed) => changed && V.render());
    // «اقرا معاهم»: a circle book I don't read (not a finished one) shows who reads it and the one blue button to join
    const out = (b.status || 'reading') !== 'done' && !G.reads(b);
    const tabs = [
      ['plan', 'calendar', L('الأوراد', 'Portions')],
      ['notes', 'note', L('الملاحظات', 'Notes')],
    ];
    // «الصور» (R3, pics.js): the last tab (owner's pick «ب»)
    const picN = A.Pics && A.P.pics ? A.Pics.n(b.id) : -1;
    if (picN >= 0) tabs.push(['pics', 'image', priv ? L('صوري', 'My pictures', 'صوري') : L('الصور', 'Pictures', 'الصور')]);
    // The book's Majlis is icon-only. Include the unread count in its accessible name.
    const talkUnread = V.mjUnread ? V.mjUnread({ b: b.id }) : 0;
    const mjLabel = L('مجلس الكتاب', 'The book’s Majlis', 'مجلس الكتاب');
    const mjBtn = priv || !V.openMajlis ? '' : `<button class="btn ghost bp-mj" data-act="majlis" data-b="${esc(b.id)}" title="${mjLabel}" aria-label="${mjLabel}${talkUnread ? ` • ${L.count(talkUnread, 'msg')}` : ''}">${icon('chat')}${talkUnread ? `<i class="nv-b" aria-hidden="true">${L.num(Math.min(talkUnread, 99))}</i>` : ''}</button>`;
    const noteCount = priv ? V.notesOfMine(b.id).length : [...S.notes.values()].filter((n) => n.b === b.id && n.kind !== 'take').length + (notesWho() === 'circle' ? 0 : V.privateNotesOf(b.id).length);
    // owner (2026-12-08): no progress bar on the card, the shelf («كتبنا») shows it; the card's foot under the buttons
    // is the time left and the forecast (book-4a)
    // Group progress shows up to three other readers, or the group icon when reading alone.
    const whoOthers = G.readers(b).filter((u) => u !== S.me);
    const whoFaces = whoOthers.length
      ? `<span class="rf-avs" aria-hidden="true">${whoOthers.slice(0, 3).map((u) => D.avatar(u, 'xs')).join('')}${whoOthers.length > 3 ? `<i>+${L.num(whoOthers.length - 3)}</i>` : ''}</span>`
      : icon('users');
    const whoLbl = L('مين وصل فين', 'Group progress', 'أين وصل كل واحد');
    const who = priv || !V.raceSheet ? '' : `<button type="button" class="btn ghost bp-who" data-act="book-who" data-b="${esc(b.id)}" aria-label="${whoLbl}" title="${whoLbl}">${whoFaces}</button>`;
    // book-r1-1: a book I read through has no time left to tell (it said «الكتاب كله ٣ ساعات ونص» under «افتح الكتاب»)
    // book-r3-o20 (owner, round 3): only the time left; the forecast pill («بدري بـ…» / «هتخلّصه …», `.bp-fc`) and its
    // toast are gone from this card (the catch-up pages stay in «الأوراد»'s foot)
    const timeLine = b.pages && !over ? `<p class="bp-time">${icon('clock')}<span>${pct > 0 ? L(`فاضل ${G.timeText(G.minutesFor(Math.round(sp.n * (1 - pct))))}`, `${G.timeText(G.minutesFor(Math.round(sp.n * (1 - pct))))} left`, `بقي ${G.timeText(G.minutesFor(Math.round(sp.n * (1 - pct))))}`) : L(`الكتاب كله ${G.timeText(G.minutesFor(sp.n))}`, `The whole book: ${G.timeText(G.minutesFor(sp.n))}`, `الكتاب كله ${G.timeText(G.minutesFor(sp.n))}`)}</span></p>` : '';
    // my own book: «الفهرس» is here too (a circle book's is in its ⋯), so its ⋯ holds only what the page doesn't show
    const toc = priv && !b.paper && A.Hd && A.Hd.list(b.id).length ? `<button type="button" class="ib sm bp-toc" data-act="hd-contents" data-b="${esc(b.id)}" aria-label="${L('الفهرس', 'Contents')}" title="${L('الفهرس', 'Contents')}">${icon('list')}</button>` : '';
    const bpTools0 = `${D.canWrite() ? `<button class="ib sm bp-edit" data-act="${priv ? 'my-rename' : 'edit-book'}" data-b="${esc(b.id)}" aria-label="${L('عدّل اسم الكتاب', 'Edit the title')}">${icon('edit')}</button>` : ''}${toc}${/* notes64 B: «عن الكتاب» (bookinfo.js) */ V.bookInfoBtn ? V.bookInfoBtn(b) : ''}`;
    const bpTools = bpTools0 ? `<span class="bp-tools">${bpTools0}</span>` : '';
    // #11a: a finished book's «ذكرى الكتاب» is one full-width gold button under the top row (it was a wordless 🏆 tile
    // in the row, so the row stays the same as a book in progress: button, share, ⋯)
    // notes67 UI climb area 2 r3 #1: … and on a finished book it leads: the gold button is the card's first, full-width
    // main button, and the read button («افتح الكتاب») goes into the row under it as an edged pill (`.bp-open`, icon and
    // words, the lip) that takes the rest of the row beside share and ⋯; same words and actions. A book in progress keeps
    // its blue button first
    /* n68 أفكار ٥: «✓ خلّصناه ١٢ نوفمبر»: the day the circle finished it (`doneAt`, set by «انقلوه على «خلّصناها»»),
       short; its year only when it isn't this year's. A book marked finished by hand with no `doneAt` keeps the word alone */
    const doneK = fin ? (typeof prog.finished === 'string' ? U.isoKey(prog.finished) : '') : b.status === 'done' && b.doneAt ? U.isoKey(b.doneAt) : '';
    const pages = priv && b.paper ? '' : sp.set ? `${L('ص', 'p.')} ${L.num(sp.from)}–${L.num(sp.to)}` : b.pages ? pagesShort(b.pages) : '';
    const pace = b.status !== 'done' && !fin && ws.length ? planPace(b, ws, true) : '';
    const doneDay = doneK ? `${L.dayShort(doneK)}${doneK.slice(0, 4) !== U.today().slice(0, 4) ? ` ${L.num(+doneK.slice(0, 4), { useGrouping: false })}` : ''}` : '';
    const memBtn = b.status === 'done' && V.memoryBook ? `<button class="btn full bp-memory" data-act="memory-book" data-b="${esc(b.id)}">${icon('trophy')}<span>${L('ذكرى الكتاب', 'Keepsake', 'ذكرى الكتاب')}</span></button>` : '';
    const dayTag = doneDay ? ` <span class="bp-tag-d">${doneDay}</span>` : '';
    const st = b.status || 'reading';
    const tag = priv
      ? `<span class="bp-tag my">${icon('lock')}${L('لوحدي', 'On my own', 'وحدي')}</span>${fin ? `<span class="bp-tag st-done">${L('خلّصته', 'Finished', 'أنهيته')}${dayTag}</span>` : ''}`
      : `<span class="bp-tag st-${esc(st)}">${{ reading: L('بنقرأه', 'Reading', 'نقرؤه'), planned: L('الجاي', 'Up next', 'التالي'), done: L('خلّصناه', 'Finished', 'أنهيناه') }[st]}${dayTag}</span>`;
    /* book-fix-3 (round 5): says why («كل واحد بيفتح نسخته» alone read as cryptic) */
    const warn = priv ? (fileAway(b) ? L('الملف على جهاز تاني', 'The file is on another device', 'الملف على جهاز آخر') : '')
      : (b.parts || []).length ? '' : L('الملف مش مرفوع، كل واحد يفتح نسخته', 'No shared file: each opens their own', 'الملف غير مرفوع، كل عضو يفتح نسخته');
    const main = priv ? myMainBtn(b, at, over) : '';
    const more = L('اختيارات', 'Options', 'خيارات');
    return `<div class="bookpage${priv ? ' mine' : ''}">
      <div class="bp-bar">${V.backPill(priv ? 'shelf' : 'books')}${who}${bpTools}${mjBtn}</div>
      <header class="bp-hero">
        <div class="bp-top">
          ${V.coverTap(V.cover(b, 'bp'), b.title)}
          <div class="bp-info">
            <div class="bp-tagrow">${tag}${pages || pace ? `<span class="bp-meta">${pages ? `<span>${pages}</span>` : ''}${pace ? `<span>${pace}</span>` : ''}</span>` : ''}</div>
            <div class="bp-trow"><h1 dir="auto" class="bp-title ${titleSize(b.title)}"${titleSize(b.title) === 't-xl' ? ' data-act="bp-title"' : ''} title="${esc(b.title)}">${esc(b.title)}</h1></div>
            ${b.author ? `<p class="bp-au" dir="auto">${esc(b.author)}</p>` : ''}
            ${b.paper && A.Paper && priv ? `<p class="bp-paper">📖 ${A.Paper.tag()} • ${A.Paper.where(b)}</p>` : ''}
            ${warn ? `<p class="bp-warn">${icon('info')}${warn}</p>` : ''}
            ${out && V.readerFaces ? `<div class="bp-rf">${V.readerFaces(b)}</div>` : ''}
          </div>
        </div>
        <div class="card bp-card">
          ${out && D.canWrite() ? `<button class="btn big full bp-join" data-act="book-join" data-b="${esc(b.id)}">${icon('users')}${L('اقرا معاهم', 'Read with them', 'اقرأ معهم')}</button>` : ''}
          ${memBtn}
          <div class="row-btns bp-actions">
            ${priv ? main : `<button class="btn ${memBtn ? 'ghost bp-open' : `big${out && D.canWrite() ? ' ghost' : ''}`}" data-act="read" data-b="${esc(b.id)}"${pct < 1 && (at.cont || flipped || at.p > 1) ? ` data-p="${at.p}"` : ''}>${icon('play', 'flip-rtl')}<span class="bp-read-t">${pct >= 1 ? L('افتح الكتاب', 'Open book', 'افتح الكتاب') : at.cont ? L(`كمّل من ص ${L.num(at.p)}`, `Read from p. ${at.p}`, `تابِع من ص ${L.num(at.p)}`) : L('ابدأ القراية', 'Start reading', 'ابدأ القراءة')}</span></button>`}
            ${priv && b.paper ? '' : `<button class="btn ghost" data-act="send-copy" data-b="${esc(b.id)}" aria-label="${L('ابعت نسخة', 'Send a copy', 'أرسل نسخة')}">${icon('share')}<span class="hide-xs">${L('ابعت نسخة', 'Send a copy', 'أرسل نسخة')}</span></button>`}
            ${priv
              ? `<button class="btn ghost ${main ? 'icon-only' : 'bp-open'}" data-act="my-menu" data-b="${esc(b.id)}" aria-label="${more}">${icon('more')}${main ? '' : `<span>${more}</span>`}</button>`
              : `<button class="btn ghost icon-only" data-act="book-menu" data-b="${esc(b.id)}" aria-label="${more}">${icon('more')}</button>`}
          </div>
          ${timeLine}
        </div>
      </header>
      ${/* notes63 B6-3: «آراء الحلقة» (reviews.js) */ V.reviewsCard ? V.reviewsCard(b) : ''}
      <div class="bp-tabrow"><nav class="tabs" role="tablist">${tabs
        .map(([k, ic, t]) => `<button role="tab" class="tab${k === tab ? ' on' : ''}" aria-selected="${k === tab}" data-act="book-tab" data-b="${esc(b.id)}" data-tab="${k}">${icon(ic)}<span>${t}</span>${k === 'notes' && noteCount ? `<small>${L.num(noteCount)}</small>` : ''}${k === 'pics' && picN > 0 ? `<small>${L.num(picN)}</small>` : ''}</button>`)
        .join('')}</nav></div>
      ${mjBtn && A.Sess ? A.Sess.bookLine(b.id) : ''}
      ${tab === 'notes' && keepNotes ? '<section class="tabpane" data-keep-notes></section>' : `<section class="tabpane">${tab === 'notes' ? notesTab(b, opts) : tab === 'pics' && picN >= 0 ? A.Pics.tabHtml(b.id) : planTab(b)}</section>`}
    </div>`;
  };
  // climb 53 [R1]: «مين وصل فين» (the old «التقدّم» tab) is a sheet the top card's bar opens
  V.actions['book-who'] = (a) => V.raceSheet && V.raceSheet(a.dataset.b);
  // an old link to the «التقدّم» tab (`tab: 'people'`) lands on «الأوراد» and opens the sheet, once
  V.after.push(() => {
    const o = V.state.opts;
    if (!o || o.tab !== 'people' || !String(V.state.route || '').startsWith('book-')) return;
    o.tab = 'plan';
    const bid = V.state.route.slice(5);
    if (S.books.get(bid) && V.raceSheet) V.raceSheet(bid);
  });
  V.actions['book-tab'] = (a) => {
    // an old «المجلس» tab (a sheet drawn by an older page) opens the circle's «المجلس» on this book
    if (a.dataset.tab === 'talk' && V.openMajlis) return V.openMajlis(a.dataset.b, a.dataset.ch);
    // an old «التقدّم» tab (e.g. «مين لسه؟» in a sheet drawn before): the book's page and its «مين وصل فين» sheet
    if (a.dataset.tab === 'people') {
      if (V.state.route === 'book-' + a.dataset.b) {
        if (!a.closest('.sheet')) return V.raceSheet && V.raceSheet(a.dataset.b);
        // from a sheet (data-close shuts it): open the new one on its own
        return setTimeout(() => V.raceSheet && V.raceSheet(a.dataset.b), 0);
      }
      return V.go('book-' + a.dataset.b, { tab: 'people' });
    }
    const opts = a.dataset.ch ? { tab: a.dataset.tab, ch: a.dataset.ch } : { tab: a.dataset.tab };
    // on the book's own page a tab changes in place: only its part is drawn again, the page doesn't jump
    if (V.state.route === 'book-' + a.dataset.b && !a.closest('.sheet')) {
      const was = V.subView(V.state.route, V.state.opts || {});
      V.state.opts = Object.assign({}, V.state.opts, { ch: undefined }, opts);
      const now = V.subView(V.state.route, V.state.opts);
      if (now !== was && A.Use) A.Use.hit(now); // usage.js: bk.plan / notes / pics
      V.render();
      return bpTabsUp();
    }
    V.go('book-' + a.dataset.b, opts);
  };

  /* c53-T9: a tap on a tab brings the tab row up to just under the top bar when the book's header still shows above
     it, so the tab's own content fills the screen; scrolling up shows the header again */
  function bpTabsUp() {
    const tr = document.querySelector('.bookpage > .bp-tabrow');
    if (!tr) return;
    const sc0 = document.getElementById('screen');
    const sc = sc0 && sc0.scrollHeight > sc0.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(sc0).overflowY) ? sc0 : null;
    const hud = document.getElementById('hud');
    const top = sc ? sc.getBoundingClientRect().top : hud && /sticky|fixed/.test(getComputedStyle(hud).position) ? Math.max(0, hud.getBoundingClientRect().bottom) : 0;
    const dy = tr.getBoundingClientRect().top - top - 8;
    if (dy <= 4) return;
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    (sc || window).scrollBy({ top: dy, behavior });
  }
  /* The book page's title: smaller as it gets longer; a very long one shows three lines, a tap shows it all. */
  const titleSize = (t) => {
    const n = Array.from(String(t || '')).length;
    return n > 60 ? 't-xl' : n > 34 ? 't-l' : n > 20 ? 't-m' : '';
  };
  V.actions['bp-title'] = (a) => a.classList.toggle('open');
  // the pages a day that bring me back on the plan, when I read the book and am behind it: climb 53 [R1] the end of
  // the «الأوراد» tab's quiet line under today's portion (it was over the «التقدّم» table)
  function catchUpLine(b) {
    const f = G.reads(b) ? G.forecast(b) : null;
    if (!f || f.diff == null || f.diff >= 0 || !f.catchUp) return '';
    return `<span class="plan-cu">${icon('target')}${L(`${L.count(f.catchUp, 'page')} في اليوم تلحقك بالخطة`, `${f.catchUp} pages a day get you back on the plan`, `${L.count(f.catchUp, 'page')} في اليوم تكفي لتلحق بالخطة`)}</span>`;
  }

  function planPace(b, ws, compact = false) {
    if (!ws.length) return '';
    const per = G.typSize(ws);
    const even = ws.every((w) => w.to - w.from + 1 === per || w === ws[ws.length - 1]);
    const approx = even ? '' : L('حوالي ', 'About ', 'نحو ');
    if (compact) return (even ? '' : L('نحو ', 'About ', 'نحو ')) + L(`${pagesShort(per)} للورد`, `${per} pp. per portion`, `${pagesShort(per)} للورد`);
    const every = G.wirdLen(ws[0], G.bookOffCfg(b));
    const ev = every === 1 ? L('كل يوم', 'a day', 'كل يوم') : every === 7 ? L('كل أسبوع', 'a week', 'كل أسبوع') : L(`كل ${L.count(every, 'day')}`, `every ${every} days`, `كل ${L.count(every, 'day')}`);
    return approx + L(`${L.count(per, 'page')} ${ev}`, `${L.count(per, 'page')} ${ev}`, `${L.count(per, 'page', 'nom')} ${ev}`);
  }

  function planTab(b) {
    const ws = G.wirds(b);
    // book-r1-2 (judges): one short line under the title says what a plan is
    // book-r2-4: in an outlined card (it floated on the bare page), its star gold-tinted (the grey one read as disabled)
    const priv = D.isPrivate(b.id);
    const fin = priv && !!(D.prog(b.id) || {}).finished;
    if (!ws.length && priv)
      return '<div class="card sect plan-none">' + V.empty(fin ? L('اتقرا من غير خطة', 'Read without a plan', 'قُرئ دون خطة') : L('مفيش خطة لسه', 'No reading plan yet', 'لا توجد خطة بعد'), '', D.canWrite() && b.pages > 0 && !fin ? `<button class="btn ghost" data-act="my-plan" data-b="${esc(b.id)}">${icon('calendar')}${L('اعمل خطتي', 'Make my plan', 'أنشئ خطتي')}</button>` : '') + '</div>';
    if (!ws.length)
      return '<div class="card sect plan-none">' + V.empty(L('مفيش خطة لسه', 'No reading plan yet', 'لا توجد خطة بعد'), L('قسّموه أوراد بصفحات ومواعيد', 'Split it into dated portions', 'قسّموه إلى أوراد بصفحات ومواعيد'), V.canPlan(b) ? `<button class="btn ghost" data-act="plan" data-b="${esc(b.id)}">${icon('calendar')}${L('اعمل خطة', 'Make a plan', 'أنشئ خطة')}</button>` : '') + '</div>';
    const members = priv ? [S.me] : G.readers(b); // «اقرا معاهم»: who finished what counts this book's readers only
    const rate = planPace(b, ws);
    const end = ws[ws.length - 1].due;
    const endT = end >= U.today() ? L(`الخطة تخلص ${L.dayShort(end)}`, `Plan ends ${L.dayShort(end)}`, `تنتهي الخطة ${L.dayShort(end)}`) : '';
    // a paper book has no headings, so no chapters to look by
    const v = b.paper ? 'cal' : planView();
    // notes67 UI climb area 2 r3 #5: the pace has a page icon in the same 16px slot as the end's flag, so both lines
    // start at one edge
    const facts = `<p class="plan-facts"><span class="plan-rate">${icon('book')}<span>${rate}</span></span>${endT ? `<span class="plan-end">${icon('flag')}${endT}</span>` : ''}${catchUpLine(b)}</p>`;
    // owner's picks (merge, pill): the view pill leads, right under the tabs; the days are the calendar alone (the owner
    // took the list out after trying it under the calendar; today is the calendar's gold tile)
    return `${b.paper ? '' : planViews()}
      ${facts}
      ${v === 'ch' ? wirdChapters(b, ws, members) : wirdCal(b, ws, members)}
      ${planFoot(b, ws, v)}`;
  }
  const canOffB = (b) => (A.Off ? A.Off.canBook(b) : (S.isOwner || S.canEdit) && D.canWrite());
  // The planner's tools stay below the calendar or chapter list.
  function planFoot(b, ws, v) {
    const k0 = Math.max(0, ws.indexOf(G.myCurrent(b) || ws[0]));
    const split = v === 'ch' && V.canPlan(b) && A.Hd && A.Hd.list(b.id).some((h) => h.l === 1)
      ? `<button class="btn ghost sm wch-split" data-act="plan-bych" data-b="${esc(b.id)}" data-k="${k0}" aria-label="${esc(L(`قسّم الأوراد على الفصول من الورد ${L.num(ws[k0].n)}`, `Split the portions by chapter from portion ${ws[k0].n}`, `قسّم الأوراد على الفصول من الورد ${L.num(ws[k0].n)}`))}">${icon('layers')}${L('قسّم على الفصول', 'Split by chapter', 'قسّم على الفصول')}</button>`
      : '';
    const mine = D.isPrivate(b.id) && D.canWrite();
    const edit = mine || V.canPlan(b) ? `<button class="btn ghost sm" data-act="${mine ? 'my-plan' : 'plan'}" data-b="${esc(b.id)}">${icon('edit')}${L('عدّل الخطة', 'Edit plan')}</button>` : '';
    return edit || split ? `<div class="plan-foot"><div class="plan-tools">${edit}${split}</div></div>` : '';
  }
  // a phone that kept «قايمة» opens the calendar, which holds the list now
  const planView = () => (U.store.get('planView', 'cal') === 'ch' ? 'ch' : 'cal');
  const planViews = () => {
    const v = planView();
    return `<div class="segs plan-views" role="tablist">${[['cal', 'calendar', L('تقويم', 'Calendar', 'تقويم')], ['ch', 'book', L('فصول', 'Chapters', 'فصول')]].map(([k, ic, t]) => `<button role="tab" class="${v === k ? 'on' : ''}" aria-selected="${v === k}" data-act="plan-view" data-v="${k}">${icon(ic)}<span>${t}</span></button>`).join('')}</div>`;
  };
  /* The plan by chapter («الفهرس»'s chapters): each chapter, its pages, its portions under it (done, now, to
     come), the day it ends, how far I got in it and who is in it now; a tap opens the book there. */
  function wirdChapters(b, ws, members) {
    const all = A.Hd ? A.Hd.list(b.id) : [];
    const chs = all.filter((h) => h.l === 1);
    if (!chs.length)
      return `<div class="empty sm wch-empty"><span class="star8 faint"></span><p>${A.Hd ? A.Hd.emptyText('chapters') : ''}</p></div>`;
    const { prog, cls } = planCtx(b, members);
    const N = b.pages || (ws.length ? ws[ws.length - 1].to : 1);
    const E = G.span(b).set ? G.span(b).to : N; // the last chapter ends with the book's own pages
    // faces by pages read (G.readTo: the furthest page read), never a page only opened (`prog.last`):
    // a member who read nothing has no face (owner, 2026-12-08; council-faces)
    const at = new Map(D.bookProgs(b.id).filter((p) => p.u !== S.me && members.includes(p.u)).map((p) => [p.u, G.readTo(b, p)]));
    const myAt = G.readTo(b, prog);
    const myRead = G.readOf(b, prog, 'all');
    // climb 53 [P16] the chapters are a path («سكة»): one rail on the start edge, a medallion per chapter on it (✓ done,
    // the gold number of the one I'm in, a hollow number to come); the one I'm in keeps its 3 rows (title; pages, bar
    // and its fact; chips and faces), the others are short cards (title, «ص ٢٤–٣٠ · يخلص ١٨ نوفمبر», chips and faces)
    const info = chs.map((c, i) => {
      // a chapter that shares its start page with the next one is that one page (never «ص ٦٧–٦٦»)
      const end = Math.max(c.p, (chs[i + 1] ? chs[i + 1].p : (c.p <= E ? E : N) + 1) - 1);
      const mine = ws.filter((w) => w.to >= c.p && w.from <= end);
      const read = U.rangesCountIn(myRead, c.p, end); // read here, outside, or in a portion marked done (as the ٪)
      const total = Math.max(1, end - c.p + 1);
      // done: all its pages read (a one-page chapter inside a longer portion too), or all its portions done
      const doneAll = read >= total || (mine.length > 0 && mine.every((w) => cls(w) === 'done'));
      return { c, end, mine, read, total, doneAll, here: myAt >= c.p && myAt <= end };
    });
    // book-r7-3: the chapters I finished before the first one left fold into one row (a tap opens them in place).
    // [P16] that drawer heads the path, so it reads past → now → to come
    let lead = 0;
    while (lead < info.length && info[lead].doneAll) lead++;
    // the chapter I'm in: where my page is (past the done ones), else the first one not done
    let curI = info.findIndex((x, i) => i >= lead && x.here);
    if (curI < 0 && lead < info.length) curI = lead;
    const card = (x, i) => {
      const { c, end, mine, read, total, doneAll } = x;
      const now = i === curI;
      const last = mine[mine.length - 1];
      const inside = [...at.entries()].filter(([, p]) => p >= c.p && p <= end).map(([u]) => u);
      // who is in this chapter now: at the end of its portions' row
      const faces = inside.length ? `<span class="wl-avs wch-avs">${inside.slice(0, 4).map((u) => D.avatar(u, 'xs')).join('')}${inside.length > 4 ? `<i>+${L.num(inside.length - 4)}</i>` : ''}</span>` : '';
      // one fact (climb 53 [P5], [P15]): the chapter I'm in says the pages left of it, one to come the day it ends, a
      // done one nothing
      const fact = doneAll ? '' : now && x.here && read < total ? L(`فاضل ${L.count(total - read, 'page')}`, `${L.count(total - read, 'page')} left`, `بقي ${L.count(total - read, 'page', 'nom')}`) : last ? L(`يخلص ${L.dayShort(last.due)}`, `ends ${L.dayShort(last.due)}`, `ينتهي ${L.dayShort(last.due)}`) : '';
      const chip = (w) => {
        const k = cls(w);
        return `<button class="wch-w ${k === 'done' ? 'done' : k.startsWith('cur') ? 'now' : k.includes('late') ? 'late' : ''}" data-act="wird" data-b="${esc(b.id)}" data-w="${esc(w.id)}">${k === 'done' ? '✓ ' : ''}${L('الورد', 'Portion', 'الورد')} ${L.num(w.n)}</button>`;
      };
      const pp = `${L('ص', 'p.')} ${L.num(c.p)}${end > c.p ? `–${L.num(end)}` : ''}`; // one page: «ص ٣», not «ص ٣–٣»
      const row = now
        ? `<div class="wch-r"><small class="wch-pp">${pp}</small>${V.bar(read / total, doneAll ? 'jade' : 'lapis')}${fact ? `<small class="wch-fact">${fact}</small>` : ''}</div>`
        : `<p class="wch-m"><span class="wch-pp">${pp}</span>${fact ? `<span class="wch-fact">${fact}</span>` : ''}</p>`;
      const st = doneAll ? 'done' : now ? 'now' : 'soon';
      // owner (2026-12-08): the medallion keeps the chapter's number; a done one is green with the number in white
      return `<section class="wch wch-${st}${now ? ' on' : ''}${doneAll ? ' done' : ''}" data-key="wch-${esc(c.id)}">
        <span class="wch-md${i >= 99 ? ' n3' : ''}" aria-hidden="true">${L.num(i + 1)}</span>
        <button class="wch-h" data-act="hd-go" data-b="${esc(b.id)}" data-p="${c.p}" data-y="${c.y}"><span dir="auto">${esc(A.Hd.title(c))}</span></button>
        ${row}
        ${mine.length ? `<div class="wch-ws">${mine.map(chip).join('')}${faces}</div>` : faces ? `<div class="wch-f">${faces}</div>` : ''}
      </section>`;
    };
    const fold = lead
      ? `<button class="wl-fold wch-fold" data-act="plan-chdone" aria-expanded="${planChOpen}">${icon('check')}<span>${L(`خلّصت ${L.count(lead, 'chapter')}`, `${L.count(lead, 'chapter')} done`, `أنهيت ${L.count(lead, 'chapter')}`)}</span><small>${planChOpen ? L('اخفيهم', 'Hide', 'أخفِها') : L('اعرضهم', 'Show', 'اعرضها')}</small></button>`
      : '';
    // a long book: the chapter I'm in and the next 4, then «اعرض كل الفصول (n)»
    const upTo = curI < 0 ? info.length : planChAll ? info.length : Math.min(info.length, curI + 5);
    const left = info.length - Math.min(info.length, curI + 5);
    const shown = info.map((x, i) => (i < lead ? (planChOpen ? card(x, i) : '') : i < upTo ? card(x, i) : '')).join('');
    const more = curI >= 0 && left > 0
      ? `<button class="btn ghost sm wl-more wch-more" data-act="plan-chall">${planChAll ? L('اعرض أقل', 'Show fewer', 'اعرض أقل') : L(`اعرض كل الفصول (${L.num(left)})`, `Show all chapters (${left})`, `اعرض كل الفصول (${L.num(left)})`)}</button>`
      : '';
    return `<div class="wchs">${fold}${shown ? `<div class="wch-path">${shown}</div>` : ''}${more}</div>`;
  }
  let planChOpen = false, planChAll = false;
  V.actions['plan-chdone'] = () => ((planChOpen = !planChOpen), V.render());
  V.actions['plan-chall'] = () => ((planChAll = !planChAll), V.render());
  V.actions['plan-bych'] = (a) => {
    const b = S.books.get(a.dataset.b);
    if (b && V.canPlan(b)) V.replan(b, +a.dataset.k || 0, { by: 'ch' });
  };
  // one word for a portion's day on this page: «النهارده» / «بكرة» (not «آخر يوم النهارده» / «عليه الدور» / «دلوقتي»)
  const dueDay = (k) => {
    const d = U.diffDays(U.today(), k);
    return d === 0 ? L('النهارده', 'Today', 'اليوم') : d === 1 ? L('بكرة', 'Tomorrow', 'غدًا') : L.due(k);
  };

  /* The plan by days: a calendar (a row per week, Saturday first, a month's name where one starts; each portion on
     its days with its number, its pages only when it isn't the usual size, coloured by where I am in it, a green line
     under it as long as the share of the others who finished it). The list view is gone (owner, 2026-12-08). Tapping
     a portion opens it; the owner and admins tap a day to make it a day off. */
  V.actions['plan-view'] = (a) => {
    if (a.dataset.v !== planView() && (a.dataset.v === 'cal' || a.dataset.v === 'ch') && A.Use) A.Use.hit('pv.' + a.dataset.v);
    U.store.set('planView', a.dataset.v);
    V.render();
  };
  function planCtx(b, members) {
    const myCur = G.myCurrent(b);
    const prog = D.prog(b.id);
    const rd = G.readOf(b, prog, 'all'); // once for every tile
    const fins = (w) => members.filter((u) => {
      const p = D.prog(b.id, u);
      return p && p.done && p.done[w.id];
    });
    const cls = (w) => {
      const st = G.wirdStatus(b, w);
      if (st === 'done' || st === 'late-done') return 'done';
      if (myCur && myCur.id === w.id) return st === 'late' ? 'cur late' : 'cur';
      if (st === 'late') return 'late';
      // before I joined / skipped by my choice: grey, never red; unless I read some of it (owner, 2026-12-08)
      if (st === 'pre' || st === 'skip') return U.rangesCountIn(rd, w.from, w.to) ? 'part' : st;
      return U.rangesCountIn(rd, w.from, w.to) ? 'part' : 'soon'; // read here or outside, as the ٪
    };
    return { myCur, prog, fins, cls };
  }
  const pagesShort = (n) => L(`${L.num(n)} ص`, `${n} p`, `${L.num(n)} ص`);
  function wirdCal(b, ws, members) {
    const priv = D.isPrivate(b.id); // mine alone: a break of mine shows and does nothing, nobody else's marks
    const { fins, cls, myCur } = planCtx(b, members);
    const today = U.today();
    const byDay = new Map();
    for (const w of ws) for (let d = w.start; d <= w.due; d = U.addDays(d, 1)) if (!byDay.has(d)) byDay.set(d, w);
    const firstDay = ws[0].start, first = U.weekStart(firstDay);
    const lastDay = ws[ws.length - 1].due;
    const offc = G.bookOffCfg(b); // the circle's days off and this book's own (round 48)
    const canOff = canOffB(b);
    const askOff = !canOff && !!A.Asks && A.Asks.canAskOff(b); // a member asks for a day off (asks.js)
    const pastOk = A.Off ? A.Off.pastFrom() : today;
    const others = Math.max(1, members.filter((u) => u !== S.me).length);
    const typ = G.typSize(ws);
    const greys = ['pre', 'skip'].filter((k) => ws.some((w) => cls(w) === k)); // before I joined / skipped: in the key
    let hasGap = false, hasOdd = false, hasRest = false;
    let head = '';
    // the weekdays over the columns: the app's Arabic initials «س ح ن …»; English two letters («Sa Su Mo …», c53-P9: «S S»
    // read twice)
    for (let i = 0; i < 7; i++) head += `<span class="wc-h">${L(L.weekday(U.addDays(first, i)), L.weekdayLong(U.addDays(first, i)).slice(0, 2))}</span>`;
    let rows = '', top = '';
    for (let wk = first; wk <= lastDay; wk = U.addDays(wk, 7)) {
      // Name both ends of a mixed week, even if the new month has only one tile in it.
      const start = wk < firstDay ? firstDay : wk;
      const friday = U.addDays(wk, 6), end = friday < lastDay ? friday : lastDay;
      const m = start.slice(0, 7), next = end.slice(0, 7);
      if (wk === first || m !== next || start.endsWith('-01')) {
        const name = m === next ? L.month(m) : `${L.num(+start.slice(8))} ${L.month(m)} – ${L.num(+end.slice(8))} ${L.month(next)}`;
        const mo = `<span class="wc-mo${wk === first ? ' top' : ''}">${esc(name)}</span>`;
        if (wk === first) top = mo;
        else rows += mo;
      }
      for (let i = 0; i < 7; i++) {
        const d = U.addDays(wk, i);
        if (d < firstDay || d > lastDay) {
          rows += '<span class="wc-x" aria-hidden="true"></span>';
          continue;
        }
        const w = byDay.get(d);
        const off = G.isOff(d, offc);
        const dn = `<span class="wc-d">${L.num(+d.slice(8))}</span>`;
        // the days a «بداية جديدة» left behind it (and a break before it): a calm tint, never 🔄 (round 36)
        if (!w && !off && G.restDay(b, d, offc)) {
          hasRest = true;
          rows += `<button class="wc-x rest${d === today ? ' today' : ''}" data-act="rest-day" data-b="${esc(b.id)}" data-d="${d}" aria-label="${esc(L.day(d))} • ${L('استراحة', 'Rest', 'استراحة')}">${dn}</button>`;
          continue;
        }
        if (!w && !off && G.gapDay(b, d, offc)) {
          hasGap = true;
          rows += `<button class="wc-x gap${d === today ? ' today' : ''}" data-act="gap-day" data-b="${esc(b.id)}" data-d="${d}" aria-label="${esc(L.day(d))} • ${L('يوم تعويض', 'Catch-up day', 'يوم تعويض')}">${dn}🔄</button>`;
          continue;
        }
        if (!w) {
          // an empty day: a day off shows 🌴; the owner and admins can tap one to make it a day off
          rows += (off && !priv) || (canOff && d >= pastOk) || (askOff && d >= today)
            ? `<button class="wc-x${off ? ' off' : ''}${d === today ? ' today' : ''}" data-act="day-off" data-b="${esc(b.id)}" data-d="${d}" aria-label="${esc(L.day(d))}${off ? ' 🌴' : ''}">${dn}${off ? '🌴' : ''}</button>`
            : `<span class="wc-x${off ? ' off' : ''}${d === today ? ' today' : ''}">${dn}${off ? '🌴' : ''}</span>`;
          continue;
        }
        const lead = d === w.start || i === 0; // the portion's first day, or its first day in this row
        const f = lead ? fins(w).filter((u) => u !== S.me).length : 0;
        const unread = lead && !priv && (V.mjUnread ? V.mjUnread({ b: b.id, w: w.id }) : V.unread(b.id, w.id)); // «المجلس»'s seen map (majlis.js)
        // owner's pick (tiles4): a tile says its pages («٦ ص») only when its portion isn't the plan's usual size; the
        // usual size is above the calendar («٤ صفحات كل يوم»)
        const label = `${L.day(d)} • ${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`)} • ${L('ص', 'p.')} ${L.num(w.from)}–${L.num(w.to)} • ${L.count(w.to - w.from + 1, 'page')}`;
        rows += `<button class="wc-c ${cls(w)}${lead ? '' : ' cont'}${off ? ' off' : ''}${d === today ? ' today' : ''}" data-act="wird" data-b="${esc(b.id)}" data-w="${esc(w.id)}" data-d="${d}" aria-label="${esc(label)}${off ? ' • 🌴' : ''}">${dn}${lead ? `<b>${L.num(w.n)}</b>${w.to - w.from + 1 !== typ ? `<small${G.oddSize(w, typ) ? ((hasOdd = true), ' class="odd"') : ''}>${pagesShort(w.to - w.from + 1)}</small>` : ''}` : ''}${
          f ? `<i class="wc-f" style="width:${Math.round((Math.min(f, others) / others) * 100)}%" title="${esc(L(`${L.num(f)} من الحلقة خلّصوه`, `${f} in the circle finished it`, `${L.num(f)} من الحلقة أنهوه`))}"></i>` : ''
        }${unread ? '<i class="wc-dot"></i>' : ''}</button>`;
      }
    }
    return `<div class="wcal" role="grid">${top}${head}${rows}</div>
      <p class="wc-key"><span><i class="k done"></i>${L('خلّصته', 'Done', 'أنهيته')}</span><span><i class="k part"></i>${L('قريت جزء', 'Started', 'قرأت جزءًا')}</span><span><i class="k cur"></i>${myCur && myCur.start > today ? L('وردك الجاي', 'Your next portion', 'وردك القادم') : L('النهارده', 'Today', 'اليوم')}</span><span><i class="k late"></i>${L('متأخر', 'Late')}</span>${greys.map((k) => `<span><i class="k ${k}"></i>${G.preText(k)}</span>`).join('')}${priv ? '' : `<span><i class="k-f"></i>${L('خلّصوه من الحلقة', 'Finished in the circle', 'أنهوه من الحلقة')}</span>`}${offc.none ? '' : `<span>🌴 ${L('إجازة', 'Day off', 'إجازة')}</span>`}${hasGap ? `<span>🔄 ${L('يوم تعويض', 'Catch-up day', 'يوم تعويض')}</span>` : ''}${hasRest ? `<span><i class="k rest"></i>${L('استراحة', 'Rest', 'استراحة')}</span>` : ''}${hasOdd ? `<span><b class="odd-k">${pagesShort(26)}</b>${L('مش بالحجم العادي', 'Not the usual size', 'ليس بالحجم المعتاد')}</span>` : ''}</p>${
      // book-r3-1 (judges): the day-off hint explains the tiles, so it sits right under the key, not beside «عدّل الخطة»;
      // book-r3-8: only while a day of the plan can still be made one (not under a plan that ended before `pastOk`)
      // book-r4-4 (judges, neon): never under a finished book's calendar
      canOff && lastDay >= pastOk && (b.status || 'reading') !== 'done' ? `<p class="wc-off-h">${L('دوس على يوم تعمله إجازة 🌴', 'Tap a day for a day off 🌴', 'المس يومًا لتجعله إجازة 🌴')}</p>` : ''}`;
  }

  /* One portion: progress, who finished, read / discuss / mark done. */
  /* A portion's day beside its pages, said once: done / its day is today or tomorrow / late by N / «لحد …» for a
     long one under way / the day(s) of one to come (a done one's day is in the calendar and the list).
     c53-P10: the same pill as the page's portion row (gold now, red late, green done, neutral to come). */
  const wsWhen = (w, st, done, ahead) => {
    const [k, t] = done ? ['done', L('خلّصته ✓', 'Done ✓', 'أنهيته ✓')]
      : st === 'pre' || st === 'skip' ? [st, G.preText(st)]
      // «على مهلي», a portion past mine I haven't read in: the circle's day, not mine (walks 60, C5: no «النهارده»)
      : ahead ? ['soon', L('ورد الحلقة', "The circle's portion", 'ورد الحلقة')]
      : st === 'soon' && w.due < U.today() ? ['soon', L('على مهلك', 'At your pace', 'على مهلك')] // «على مهلي»: its day has gone by, never late
      : st === 'soon' ? ['soon', `${L.dayShort(w.start)}${w.due !== w.start ? ' – ' + L.dayShort(w.due) : ''}`]
      : st === 'late' ? [st, L('متأخر', 'Late', 'متأخر')] // one meaning of «متأخر» (owner, 2026-12-08): no count of days
      : U.diffDays(U.today(), w.due) <= 1 ? [st, dueDay(w.due)]
      : [st, L(`لحد ${L.dayShort(w.due)}`, `until ${L.dayShort(w.due)}`, `حتى ${L.dayShort(w.due)}`)];
    return `<span class="wc-now-p ws-day ${k}">${t}</span>`;
  };
  /* A portion of my own plan: how far, reading, «خلّصته» / its undo, what it covers. */
  const myWird = (b, w) => {
    const st = G.wirdStatus(b, w);
    const done = st === 'done' || st === 'late-done';
    const total = w.to - w.from + 1;
    const seen = G.readIn(b, D.prog(b.id), w.from, w.to, 'said');
    const left = total - seen;
    const at = G.openFor(b, done ? { w, mode: 'done' } : { w, mode: 'portion' }).p;
    const time = done || !left ? '' : G.timeText(G.minutesFor(left));
    const read = b.paper && A.Paper
      ? `<button class="btn big ws-read" data-act="paper-log" data-b="${esc(b.id)}" data-close>${icon('book')}${A.Paper.btnText()}</button>`
      : fileAway(b)
        ? `<button class="btn big ws-read" data-act="my-read" data-b="${esc(b.id)}" data-close>${icon('upload')}${L('اختار الملف وكمّل', 'Pick the file and go on', 'اختر الملف وتابِع')}</button>`
        : `<button class="btn big ws-read" data-act="read" data-b="${esc(b.id)}" data-p="${at}"${done ? '' : ' data-wird="1"'} data-close>${icon('play', 'flip-rtl')}${at !== w.from ? L(`كمّل من ص ${L.num(at)}`, `Continue from p. ${at}`, `تابِع من ص ${L.num(at)}`) : L('اقرا الورد', 'Read it', 'اقرأ الورد')}</button>`;
    const mark = !D.canWrite() ? '' : done
      ? `<button class="btn ghost" data-act="unmark-wird" data-b="${esc(b.id)}" data-w="${esc(w.id)}" data-close>${icon('close')}${L('شيل علامة خلّصته', 'Unmark done', 'إلغاء علامة الإنهاء')}</button>`
      : `<button class="btn jade" data-act="mark-wird" data-b="${esc(b.id)}" data-w="${esc(w.id)}" data-close>${icon('check')}${L('خلّصته', 'Done', 'أنهيته')}</button>`;
    V.sheet({
      cls: 'ws-s',
      title: `<span class="ws-hn">${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`)}</span> <span class="ws-pp">${L('ص', 'p.')} ${L.num(w.from)}${w.to > w.from ? `–${L.num(w.to)}` : ''}</span> ${wsWhen(w, st, done, false)}`,
      html: `<div class="wsheet">
        <div class="ws-prog">${V.bar(seen / total, done ? 'jade' : 'lapis')}<small class="pcs">${time ? pcs(L(`فاضل ${L.count(left, 'page')}`, `${L.count(left, 'page')} left`, `بقي ${L.count(left, 'page', 'nom')}`), `${icon('clock', 'ws-clock')}${time}`) : L.of(seen, total)}</small></div>
        <div class="ws-acts">${read}${mark}</div>
        ${A.Hd && !b.paper ? A.Hd.coverHtml(b.id, w, { head: L('في الورد ده', 'In this portion', 'في هذا الورد'), short: true }) : ''}
      </div>`,
    });
  };
  V.actions.wird = (a) => {
    if (D.isPrivate(a.dataset.b)) {
      const mb = S.myBooks.get(a.dataset.b), mw = mb && G.wirds(mb).find((x) => x.id === a.dataset.w);
      return mw && myWird(mb, mw);
    }
    const b = S.books.get(a.dataset.b);
    const w = b && G.wirds(b).find((x) => x.id === a.dataset.w);
    if (!w) return;
    const st = G.wirdStatus(b, w);
    const done = st === 'done' || st === 'late-done';
    const members = G.readers(b); // this book's readers («اقرا معاهم»)
    const fins = members
      .map((u) => ({ u, p: D.prog(b.id, u) }))
      .filter((x) => x.p && x.p.done && x.p.done[w.id])
      .sort((x, y) => String(x.p.done[w.id]).localeCompare(String(y.p.done[w.id])));
    const prog = D.prog(b.id);
    const total = w.to - w.from + 1;
    const seen = G.readIn(b, prog, w.from, w.to, 'said'); // read here or outside the app (round 44)
    // an unfinished portion I'm already past (read elsewhere): its button goes on from my place; a done one opens
    // where it was (a look back, which never moves my place)
    // (round 59: my place well before it, in a book I started, opens my place with «كمّل من ص N»)
    const startAt = G.openFor(b, done ? { w, mode: 'done' } : { w, mode: 'portion' }).p;
    const takes = [...S.notes.values()].filter((n) => n.b === b.id && n.kind === 'take' && n.wid === w.id).length;
    const talk = takes + (V.mjUnread ? V.mjUnread({ b: b.id, w: w.id }) : 0);
    // Reading first (where it stands, then read / done / discuss), then what it covers and who finished it; the
    // planner's tools and «مقرتش فيه؟» fold behind one quiet row at the end.
    const left = total - seen;
    // «فاضل صفحتين • ٣ دقايق» (book-r3-7: the list row's words, and the time is said to be what's left); a done one
    // «٤ من ٤» (the bar takes the room)
    const timeT = done || seen >= total ? '' : G.timeText(G.minutesFor(left));
    // c53-P17: a small ⏱ sets the time apart from the pages left (not a bare gap)
    const progT = timeT ? pcs(L(`فاضل ${L.count(left, 'page')}`, `${L.count(left, 'page')} left`, `بقي ${L.count(left, 'page', 'nom')}`), `${icon('clock', 'ws-clock')}${timeT}`) : L.of(seen, total);
    const seenO = G.readIn(b, prog, w.from, w.to, 'said'); // «مقرتش فيه؟» takes pages read outside the app off too (round 44)
    const uncount = !done && seenO && D.canWrite() ? `<button class="ws-edit" data-act="wird-uncount" data-b="${esc(b.id)}" data-w="${esc(w.id)}" data-close>${icon('refresh')}<span>${L(`مقرتش فيه؟ شيل صفحاته (${L.num(seenO)})`, `Didn't read it? Uncount its pages (${seenO})`, `لم تقرأ فيه؟ أزل صفحاته (${L.num(seenO)})`)}</span></button>` : '';
    const tools = V.canPlan(b) ? planTools(b, w) : '';
    // «على مهلي» (from.k 'slow'), the portion due now, past my own and with nothing read in it (the circle's
    // portion seen by a late joiner on portion 1; owner, 2026-12-11 «اوك»): no «النهارده», and its read button is a
    // plain one (the main button belongs to my own portion); «خلّصته» stays, it is mine to use. My own is unchanged
    const mine = !done && G.startOf(b).k === 'slow' ? G.myCurrent(b) : null;
    const ahead = !!(mine && mine.id !== w.id && G.wirds(b).indexOf(mine) < G.wirds(b).indexOf(w) && !seen && st === 'now');
    // c53-P10: the head is one row: which portion, its pages and its day (the page's pill)
    V.sheet({
      cls: 'ws-s',
      needs: tools ? () => V.canPlan(S.books.get(b.id) || b) : null, // its plan tools go with my role
      title: `<span class="ws-hn">${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`)}</span> <span class="ws-pp">${L('ص', 'p.')} ${L.num(w.from)}–${L.num(w.to)}</span> ${wsWhen(w, st, done, ahead)}`,
      html: `<div class="wsheet">
        <div class="ws-prog">${V.bar(seen / total, done ? 'jade' : 'lapis')}<small class="pcs">${progT}</small></div>
        <div class="ws-acts">
          <button class="btn big${ahead ? ' ghost' : ''} ws-read" data-act="read" data-b="${esc(b.id)}" data-p="${startAt}"${done ? '' : ' data-wird="1"'} data-close>${icon('play', 'flip-rtl')}${startAt !== w.from ? L(`كمّل من ص ${L.num(startAt)}`, `Continue from p. ${startAt}`, `تابِع من ص ${L.num(startAt)}`) : L('اقرا الورد', 'Read it', 'اقرأ الورد')}</button>
          <div class="row-btns two">
          ${D.canWrite() ? (done ? `<button class="btn ghost" data-act="unmark-wird" data-b="${esc(b.id)}" data-w="${esc(w.id)}" data-close>${icon('close')}${L('شيل علامة خلّصته', 'Unmark done', 'إلغاء علامة الإنهاء')}</button>` : `<button class="btn jade" data-act="mark-wird" data-b="${esc(b.id)}" data-w="${esc(w.id)}" data-close>${icon('check')}${L('خلّصته', 'Done', 'أنهيته')}</button>`) : ''}
          <button class="btn ghost" data-act="majlis" data-b="${esc(b.id)}" data-ch="${esc(w.id)}" data-close>${icon('chat')}${L('مجلس الورد', 'Portion Majlis', 'مجلس الورد')}${talk ? ` <i class="ws-n">${L.num(talk)}</i>` : ''}</button>
          </div>
        </div>
        <div class="ws-fins"><b>${L('خلّصوه', 'Finished', 'أنهوه')}</b>${(() => { const fu = new Set(fins.map((x) => x.u)); const rest = members.filter((u) => !fu.has(u)); const all = fins.map((x) => [x.u, 1]).concat(rest.map((u) => [u, 0])); const shown = all.slice(0, 6), more = all.length - shown.length; return `<span class="mavs">${shown.map(([u, f], i) => `<span class="fin${f ? '' : ' not'}${i === 0 && f ? ' first' : ''}" title="${esc(D.name(u))}${f ? '' : ` — ${L('لسه', 'not yet', 'ليس بعد')}`}">${D.avatar(u, 'sm')}${f ? `<i class="fin-ok" aria-hidden="true">${icon('check')}</i>` : ''}</span>`).join('')}${more > 0 ? `<span class="fin more">+${L.num(more)}</span>` : ''}</span><small class="fin-n">${fins.length ? L.of(fins.length, members.length) : L('لسه محدش', 'Nobody yet', 'لا أحد بعد')}</small>`; })()}</div>
        ${A.Hd ? A.Hd.coverHtml(b.id, w, { head: L('في الورد ده', 'In this portion', 'في هذا الورد'), short: true }) : ''}
        ${tools ? `<details class="ws-more"><summary>${icon('edit')}<span>${L('عدّل الخطة', 'Edit plan', 'عدّل الخطة')}</span>${icon('fwd', 'ws-chev')}</summary>${tools}${uncount}</details>` : uncount}
        </div>`,
    });
  };

  /* ---------- discussions (book channels and the circle chat) ---------- */
  const REACTS = { heart: '❤️', fire: '🔥', clap: '👏', idea: '💡', laugh: '😂' };
  /* What a thread on screen holds while it stays open (key = its box's key; taken again when it is opened):
     mark  = the first message from others that was unread when it opened: the «جديد» line stays on it (V.markRead
             no longer moves it: a thread is marked read only when its list is at the bottom);
     last  = the newest message drawn, pill = messages from others that came in while scrolled up («رسايل جديدة ↓»);
     extra = older messages drawn past the newest 400 (back to the first unread, or a tap on an old quote),
     flash = {id, until} (the quoted one), top = the oldest message drawn (kept while open, so messages coming
             in never push the first unread and its line off the top),
     wait  = opened before the messages loaded or before the first refresh from the server (taken again then),
     place = put the list at the «جديد» line again on the next draw. */
  const TH = new Map();
  // a message to show when its thread is drawn next (key → message id), from V.openMajlis
  const JUMP = new Map();
  V.threadKey = (b, ch) => `${b}-${ch}`.replace(/[^a-z0-9_-]/gi, '');
  V.threadJump = (b, ch, mid) => JUMP.set(V.threadKey(b, ch), mid);
  /* Quiet: messages that come now are not read even at the bottom, and the «جديد» line moves to the first of them:
     the page hidden (phone locked, another app), the picture viewer over it, before the first refresh from the
     server, from the page showing again until the catch-up it starts has landed (`resuming`; 15 s at most, e.g.
     offline), and for a moment after a refresh lands (what came meanwhile is drawn then). */
  let quietUntil = 0, resuming = false, resumeT = 0;
  const quiet = () => document.hidden || resuming || !D.fresh() || Date.now() < quietUntil || !!(A.Pics && A.Pics.viewing && A.Pics.viewing());
  const hush = () => {
    quietUntil = Date.now() + 3000;
    setTimeout(() => V.render(), 3100);
  };
  const resumed = () => {
    if (!resuming) return;
    resuming = false;
    clearTimeout(resumeT);
    hush();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    resuming = true;
    clearTimeout(resumeT);
    resumeT = setTimeout(resumed, 15000);
  });
  window.addEventListener('naqra:synced', resumed);
  window.addEventListener('naqra:fresh', hush);
  // the first refresh is waited for a few seconds online (a refresh that fails must not leave a thread unplaced)
  const HOLD = 8000;
  let holdT = 0;
  const held = () => {
    if (!S.loaded.msgs) return true;
    if (D.fresh() || navigator.onLine === false || performance.now() >= HOLD) return false;
    if (!holdT) holdT = setTimeout(() => V.render(), HOLD - performance.now() + 50);
    return true;
  };
  // a quoted message's words: a picture message with no words of its own reads «📷 صورة» (pics.js)
  const quoteOf = (m) => (A.Voice && A.Voice.quote(m)) || (A.Pics ? A.Pics.quote(m) : String(m.text || ''));
  // a thread's messages; «المجلس»'s one stream (b '_all', ch = its filter) is every channel's, in time (majlis.js)
  const thMsgs = (b, ch) => (b === '_all' && V.mjList ? V.mjList(ch) : S.msgs.filter((m) => m.b === b && (m.ch || 'gen') === ch));
  // the same 30px as V.patch keeping a list at its bottom: a message counted read is one it scrolls into view
  const atEnd = (box) => box.scrollTop + box.clientHeight >= box.scrollHeight - 30;
  // a day line's words: «النهارده / امبارح», a weekday this week, else the date (with its year when not this year's)
  const dayLine = (k) => {
    const d = U.diffDays(k, U.today());
    if (d === 0) return L('النهارده', 'Today', 'اليوم');
    if (d === 1) return L('امبارح', 'Yesterday', 'أمس');
    if (d > 1 && d < 7) return L.weekdayLong(k);
    return k.slice(0, 4) === U.today().slice(0, 4) ? L.day(k) : `${L.day(k)} ${L.num(+k.slice(0, 4), { useGrouping: false })}`;
  };
  V.dayLine = dayLine; // «الجديد ليك» splits by day with the same words (v-inbox.js, n68 idea 22)
  /* «✍️ كتابة من ⁨سارة⁩…» (a noun: no gendered verb about another member): from realtime presence, where a member
     typing in a thread carries ty = '<book>|<channel>'. Drawn in place by V.paintTyping, never by a redraw. */
  const typingText = (tk) => {
    const us = [...new Set((S.peers || []).filter((p) => p.by && p.by !== S.me && p.presence && p.presence.ty === tk).map((p) => p.by))];
    if (!us.length) return '';
    const nm = (u) => `<b>⁨${esc(D.name(u))}⁩</b>`;
    const who = us.length > 2 ? L.count(us.length, 'member') : us.map(nm).join(L(' و', ' and ', ' و'));
    return `✍️ ${us.length > 2 ? L(`كتابة من ${who}…`, `${us.length} people are typing…`, `كتابة من ${who}…`) : L(`كتابة من ${who}…`, `${who} ${us.length > 1 ? 'are' : 'is'} typing…`, `كتابة من ${who}…`)}`;
  };
  V.paintTyping = () => {
    for (const el of document.querySelectorAll('.typing[data-tk]')) {
      const t = typingText(el.dataset.tk);
      if (el.innerHTML !== t) el.innerHTML = t;
      if (el.hidden === !t) continue;
      el.hidden = !t;
      // the list makes room under its last message for the line (.thread.ty), and stays at its bottom if it was there
      const th = el.closest('.thread'), box = th && th.querySelector('.msgs');
      const end = box && atEnd(box);
      if (th) th.classList.toggle('ty', !!t);
      if (end) box.scrollTop = box.scrollHeight;
    }
  };
  V.thread = (b, ch, opts = {}) => {
    const key = V.threadKey(b, ch);
    let all = thMsgs(b, ch);
    if (opts.search) all = all.filter(m => !V.mjLock(m) && arNorm(m.text || '').includes(opts.search));
    const box = document.getElementById('msgs-' + key);
    const stream = b === '_all';
    const draft = stream && !box ? V.mjLoadDraft(key) : '';
    let st = TH.get(key);
    if (!st || !box || st.wait || st.search !== opts.search) {
      /* opened now: the first unread is taken once (a thread never opened on this phone has none), once the
         messages have loaded (opened before: taken again when they come). The newest 400 are drawn, or back to
         the first unread and a few before it, so its «جديد» line shows and nothing unseen is marked read. */
      const seen = V.seenAt(b, ch);
      const first = seen ? all.find((m) => V.isUnread(b, ch, m, seen)) : null;
      st = { b, ch, mark: first ? first.id : '', last: '', pill: 0, extra: 0, flash: null, top: '', wait: held(), place: !!box, search: opts.search };
      const behind = first ? all.length - all.indexOf(first) : 0;
      if (behind > 400) st.extra = behind - 400 + 10;
      TH.set(key, st);
    } else if (quiet()) {
      // came while hidden or from a refresh: the line goes to the first of them (unless an older unread holds it)
      const seen = V.seenAt(b, ch);
      const first = seen ? all.find((m) => V.isUnread(b, ch, m, seen)) : null;
      if (first && first.id !== st.mark) {
        st.mark = first.id;
        st.place = true;
      }
    }
    // asked to show one message (V.openMajlis with a message: «الجديد ليك», a quote in another place): drawn back to
    // it when older than the window, lit, and put in view once drawn (V.after below)
    const jid = !st.wait && JUMP.get(key);
    if (jid) {
      JUMP.delete(key);
      const i = all.findIndex((m) => m.id === jid);
      if (i >= 0) {
        st.flash = { id: jid, until: Date.now() + 2400 };
        st.jump = jid;
        if (all.length - i > 400 + st.extra) st.extra = all.length - i - 400 + 10;
      }
    }
    const lastM = all[all.length - 1];
    if (box && st.last && lastM && lastM.id !== st.last) {
      const i = all.findIndex((m) => m.id === st.last);
      const fresh = i >= 0 ? all.slice(i + 1).filter((m) => m.by !== S.me).length : 0;
      if (fresh && !atEnd(box)) st.pill += fresh;
    }
    if (box && atEnd(box)) st.pill = 0;
    st.last = lastM ? lastM.id : '';
    // the newest 400 on screen (more back to the first unread or an older quote), never starting later than the
    // oldest one drawn before while the thread stays open, nor after the «جديد» line's message
    let start = Math.max(0, all.length - (400 + st.extra));
    for (const id of [st.top, st.mark]) {
      const i = id ? all.findIndex((m) => m.id === id) : -1;
      if (i >= 0 && i < start) {
        st.extra += start - i;
        start = i;
      }
    }
    const list = all.slice(start);
    st.top = list.length ? list[0].id : '';
    const byId = new Map(S.msgs.map((m) => [m.id, m]));
    const flash = st.flash && st.flash.until > Date.now() ? st.flash.id : '';
    let lastBy = null, lastT = '', lastDay = '';
    const rows = [];
    for (const m of list) {
      const dk = U.isoKey(m.at) || '';
      let cont = m.by === lastBy && new Date(m.at) - new Date(lastT) < 5 * 60e3;
      if (dk !== lastDay) {
        rows.push(`<div class="day-line" role="separator"><span>${dayLine(dk)}</span></div>`);
        lastDay = dk;
        cont = false;
      }
      if (m.id === st.mark && !st.wait) {
        rows.push(`<div class="new-line" id="nl-${key}" role="separator"><span>${L('جديد', 'New', 'جديد')}</span></div>`);
        cont = false;
      }
      lastBy = m.by;
      lastT = m.at;
      const re = m.re ? byId.get(m.re) : null;
      const reacts = Object.entries(m.react || {}).map(([k, us]) => [k, Object.entries(us || {}).filter(([, v]) => v).map(([u]) => u)]).filter(([, us]) => us.length);
      // circle-r5-7 / circle-r6-8: the pill rides in the bubble's top line after the time, mine too (my top line is the
      // time, the pill and ⋯, with no name); only a follow-on bubble, which has no top line, keeps it above the words
      // «المجلس» (majlis.js): the message's tag (a book, a portion or a page) as a pill above its words; someone
      // else's message tagged past my reach is locked («من غير حرق»: no words, no pictures), and so is a quote of one
      const tag = stream && V.mjTagPill ? V.mjTagPill(m) : '';
      const lock = V.mjLock ? V.mjLock(m) : '';
      const reLock = re && V.mjLock && V.mjLock(re);
      // ⋯ goes in the name row, or beside a follow-on bubble.
      const more = D.canWrite() && !lock ? `<button class="ib sm msg-more" data-act="msg-menu" data-mid="${esc(m.id)}" aria-label="${L('اختيارات', 'Options', 'خيارات')}">${icon('more')}</button>` : '';
      /* opts.mineEnd (the circle's «المجلس» only, climb 52): my own messages with no face and no name (the tint says
         it's mine); circle-r6-8: the time goes small in the bubble's top line, as others' do. circle-o-1 (owner): mine
         on the right and everyone else's on the left in every language (`.thread.me-sides` in index.html) */
      const meEnd = opts.mineEnd && m.by === S.me && m.kind !== 'ai';
      rows.push(`<div class="msg${m.by === S.me ? ' mine' : ''}${meEnd ? ' me-end' : ''}${cont ? ' cont' : ''}${m.kind === 'ai' ? ' ai' : ''}${m.id === flash ? ' flash-m' : ''}${lock ? ' locked' : ''}" data-mid="${esc(m.id)}">
        ${meEnd ? '' : cont ? '<span class="av-sp"></span>' : D.avatar(m.by, 'sm')}
        <div class="bub">${cont ? more : meEnd ? `<header class="me-h"><small>${L.ago(m.at)}</small>${V.editedTag(m)}${tag}${more}</header>` : `<header><b data-act="member" data-uid="${esc(m.by)}"${V.nameInk ? ` class="nc" style="${V.nameInk(m.by)}"` : ''}>${esc(D.name(m.by))}</b>${m.kind === 'ai' ? `<span class="kind">${icon('claude')}Claude</span>` : ''}<small>${L.ago(m.at)}</small>${V.editedTag(m)}${tag}${more}</header>`}
          ${/* the tag rides on the name-and-time row (mine: the time row) and wraps to a row of its own only when it
             doesn't fit there (majlis.css); a follow-on bubble has no top row, so it keeps the tag above its words.
             (notes67 r3-2's fitTags was put back by the owner, n68) */ cont ? tag : ''}
          ${lock ? `<p class="mj-lock">${icon('lock')}<span>${lock}</span></p>` : `
          ${re ? `<button type="button" class="re" dir="auto" data-act="msg-jump" data-mid="${esc(re.id)}" aria-label="${L('روح للرسالة دي', 'Go to this message', 'انتقل إلى هذه الرسالة')}"><b>${esc(D.name(re.by))}</b> ${reLock ? `🔒 ${L('من غير حرق', 'no spoilers', 'بلا حرق')}` : esc(quoteOf(re).slice(0, 90))}</button>` : ''}
          ${m.pics && A.Pics ? A.Pics.bubble(m, ch) : ''}
          ${m.aud && A.Voice ? A.Voice.bubble(m) : ''}
          ${(A.Pics && A.Pics.hideText(m)) || (A.Voice && A.Voice.hideText(m)) ? '' : `<p dir="auto">${V.mjText ? V.mjText(m) : esc(m.text)}</p>`}
          ${reacts.length && V.rxPill ? `<div class="reacts">${V.rxPill('msg', m.id, { cls: 'sm' })}</div>` : ''}`}
        </div>
      </div>`);
    }
    const replyTo = V.replyTo && V.replyTo.key === key ? S.msgs.find((x) => x.id === V.replyTo.mid) : null;
    // the stream: one typing line for all of it; the box writes where its tag says (majlis.js: the tag above the box,
    // the @ picker, the @ tile and 📷 by the tag's book)
    const tk = stream ? '_all|all' : `${b}|${ch}`;
    const typing = typingText(tk);
    const mj = stream && V.mjCompose ? V.mjCompose(key, opts) : null;
    const wb = mj ? mj.b : b, wch = mj ? mj.ch : ch;
    return `<div class="thread ${opts.cls || ''}${opts.mineEnd ? ' me-sides' : ''}${typing ? ' ty' : ''}">
      <div class="msgs" id="msgs-${key}" data-keep-scroll>${rows.length ? rows.join('') : `<div class="empty sm">${opts.emptyArt || (opts.emptyIc ? `<span class="th-eic">${icon(opts.emptyIc)}</span>` : '<span class="star8 faint"></span>')}<p>${opts.empty || L('لسه مفيش رسايل', 'No messages yet', 'لا رسائل بعد')}</p>${opts.emptyAct || ''}</div>`}</div>
      <div class="th-float"><button type="button" class="new-pill" data-act="msgs-end" data-k="${key}"${st.pill ? '' : ' hidden'}>${L('رسايل جديدة', 'New messages', 'رسائل جديدة')} <i>${L.num(st.pill)}</i> ↓</button><p class="typing" data-tk="${esc(tk)}" aria-live="polite"${typing ? '' : ' hidden'}>${typing}</p></div>
      ${D.canWrite() ? `<form class="composer${mj ? ' mj-comp' : ''}" data-send data-b="${esc(wb)}" data-ch="${esc(wch)}" data-key="${key}"${mj ? ` data-stream="1" data-tk="${esc(tk)}"` : ''}>
        ${replyTo ? `<div class="replying">${icon('chat')}<span dir="auto">${L('رد على', 'Replying to', 'ردًا على')} <b><bdi>${esc(D.name(replyTo.by))}</bdi></b>: ${V.mjLock && V.mjLock(replyTo) ? esc(`🔒 ${L('من غير حرق', 'no spoilers', 'بلا حرق')}`) : esc(quoteOf(replyTo).slice(0, 60))}</span><button type="button" class="ib sm" data-act="cancel-reply" aria-label="${L('إلغاء', 'Cancel')}">${icon('close')}</button></div>` : ''}
        ${mj ? mj.top : ''}
        ${A.Pics ? A.Pics.tray(wb, wch, key, mj && mj.pl) : ''}
        ${mj ? mj.tools : A.Pics ? A.Pics.button(b, ch, key) : ''}
        ${A.Voice ? A.Voice.tile(wb, wch, key) : ''}
        <textarea id="in-${key}" rows="1" dir="auto" maxlength="${U.MAX.msg}" placeholder="${opts.placeholder || L('اكتب رسالة…', 'Write a message…')}">${esc(draft)}</textarea>
        <button class="btn icon-only" aria-label="${L('ابعت', 'Send', 'أرسل')}">${icon('send', 'flip-rtl')}</button></form>` : ''}
    </div>`;
  };
  V.after = V.after || [];
  // read up to the bottom: marked read only when the list is at its end (on opening, a scroll there, the pill)
  const readIfEnd = (box) => {
    const st = TH.get(box.id.slice(5));
    // nothing is read before the messages have loaded (an empty list is «at the bottom»), nor while quiet
    if (!st || st.wait || st.search || !S.loaded.msgs || quiet() || !atEnd(box) || !V.threadVisible(box)) return;
    if (st.pill) {
      st.pill = 0;
      const p = box.parentElement.querySelector('.new-pill');
      if (p) p.hidden = true;
    }
    // nothing unread: only a thread never opened here starts counting (no write per scroll event)
    if (!V.unread(st.b, st.ch)) return V.seenAt(st.b, st.ch) ? undefined : V.markRead(st.b, st.ch);
    V.markRead(st.b, st.ch);
    // Only the counts change. Keep the thread itself drawn just once per incoming message.
    V.nav();
    const badge = document.querySelector('.segs [data-seg="chat"] .nv-b');
    if (badge) {
      const n = V.mjUnread();
      if (n) badge.textContent = L.num(Math.min(n, 99));
      else badge.remove();
    }
  };
  // Check the last row after drawing it. A sheet, the bottom tabs or the keyboard can cover the list,
  // and session cards can push it below the phone even when its own scrollbar is at the end.
  V.threadVisible = (box) => {
    if (document.hidden || V.sheets.length || !box.lastElementChild) return false;
    const r = box.lastElementChild.getBoundingClientRect();
    const y = Math.min(r.bottom, box.getBoundingClientRect().bottom) - 8;
    if (y < r.top || (window.visualViewport && y > visualViewport.offsetTop + visualViewport.height)) return false;
    return box.contains(document.elementFromPoint(r.left + r.width / 2, y));
  };
  // Recheck on page scroll and when the sheet has finished closing, even without a new message.
  V.watchThread = (selector, read) => {
    const check = () => {
      const box = document.querySelector(selector);
      if (box) read(box);
    };
    window.addEventListener('scroll', check, { passive: true });
    new MutationObserver(check).observe(document.getElementById('layers'), { childList: true });
  };
  V.watchThread('.msgs[id^="msgs-"]', readIfEnd);
  // Both chats open at «جديد» or at the end. A late font can wrap the words again under us.
  V.placeThread = (m) => {
    const place = () => {
      const nl = m.querySelector('.new-line');
      m.scrollTop = nl ? nl.offsetTop - 8 : m.scrollHeight;
    };
    place();
    if (document.fonts && document.fonts.status === 'loading') {
      const top = m.scrollTop;
      document.fonts.ready.then(() => {
        if (m.isConnected && m.scrollTop === top) place();
      });
    }
  };
  V.after.push((root) => {
    for (const ta of root.querySelectorAll('.thread .composer textarea')) {
      if (ta.value && !ta.style.height) V.growTa(ta);
    }
    for (const m of root.querySelectorAll('.msgs')) {
      if (m.id.startsWith('dmm-')) continue; // a private thread places itself (dm.js: at its «جديد» line)
      const st = m.id.startsWith('msgs-') && TH.get(m.id.slice(5));
      // held for the first refresh: shown at its bottom meanwhile (no «جديد» line yet, nothing read), placed (at the
      // end or the line) when it lands
      if (st && st.wait) {
        if (!m.dataset.rtHold) {
          m.dataset.rtHold = '1';
          m.scrollTop = m.scrollHeight;
        }
        continue;
      }
      if (!m.dataset.rtInit || (st && st.place)) {
        m.dataset.rtInit = '1';
        if (st) st.place = false;
        // opened at the end, or at the «جديد» line when what is new is taller than the list
        if (!st || !st.jump) V.placeThread(m);
      }
      // a message asked for (V.openMajlis): a third down the list, lit for a moment
      if (st && st.jump) {
        const el = m.querySelector(`.msg[data-mid="${CSS.escape(st.jump)}"]`);
        st.jump = '';
        if (el) {
          m.scrollTop = Math.max(0, el.offsetTop - m.clientHeight / 3);
          el.classList.add('flash-m');
          // V.go resets the page scroll after rendering. Bring the list past any session cards then.
          requestAnimationFrame(() => {
            if (!el.isConnected) return;
            const r = el.getBoundingClientRect();
            if (r.bottom > document.getElementById('nav').getBoundingClientRect().top || r.top < 0) m.scrollIntoView({ block: 'center' });
            readIfEnd(m);
          });
          setTimeout(() => el.classList.remove('flash-m'), 2400);
        }
      }
      if (m.id.startsWith('msgs-')) requestAnimationFrame(() => readIfEnd(m));
    }
    // left the thread I was typing in (another screen or portion): the typing line goes
    if (tyOn && !document.querySelector(`[data-send][data-tk="${CSS.escape(tyOn)}"], [data-send]:not([data-tk])[data-b="${CSS.escape(tyOn.split('|')[0])}"][data-ch="${CSS.escape(tyOn.split('|').slice(1).join('|'))}"]`)) tySet('');
  });
  document.addEventListener('scroll', (e) => e.target.classList && e.target.classList.contains('msgs') && e.target.id.startsWith('msgs-') && readIfEnd(e.target), true);
  V.actions['msgs-end'] = (a) => {
    const box = document.getElementById('msgs-' + a.dataset.k);
    a.hidden = true;
    if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' });
  };
  /* A tap on a quote: to that message, lit for a moment; older than what is drawn → drawn back to it first. */
  V.actions['msg-jump'] = (a) => {
    const box = a.closest('.msgs');
    const st = box && TH.get(box.id.slice(5));
    const id = a.dataset.mid;
    if (!st) return;
    if (st.search) return V.openMajlis(null, null, id);
    const all = thMsgs(st.b, st.ch);
    const i = all.findIndex((m) => m.id === id);
    // not in what is shown (a filter on «المجلس» leaves it out): the whole stream, at that message
    if (i < 0 && st.b === '_all' && V.openMajlis && V.mjList && V.mjList('all').some((m) => m.id === id)) return V.openMajlis(null, null, id);
    if (i < 0) return U.toast(L('الرسالة دي مش موجودة هنا', 'That message is not here any more', 'هذه الرسالة لم تعد موجودة هنا'));
    st.flash = { id, until: Date.now() + 2400 };
    if (all.length - i > 400 + st.extra) st.extra = all.length - i - 400 + 10;
    V.render();
    const el = box.querySelector(`.msg[data-mid="${CSS.escape(id)}"]`);
    if (!el) return;
    el.classList.add('flash-m');
    box._jumpAt = Date.now(); // fitChat (v-circle.js) leaves it to scroll
    box.scrollTo({ top: Math.max(0, el.offsetTop - box.clientHeight / 3), behavior: 'smooth' });
    setTimeout(() => el.classList.remove('flash-m'), 2400);
  };
  /* Typing: one presence update when it starts and one when it stops (sent, box emptied, 5 s idle, left the
     thread, the app hidden), never per key; ty names the thread. Other phones draw only the line (data.js). */
  let tyOn = '', tyT = 0;
  const tySet = (tk) => {
    clearTimeout(tyT);
    if (tk === tyOn) return;
    tyOn = tk;
    if (S.room) S.room.presence({ ty: tk || null }).catch(() => {});
  };
  document.addEventListener('input', (e) => {
    const f = e.target.matches && e.target.matches('[data-send] textarea') && e.target.form;
    if (!f || D.isPrivate(f.dataset.b)) return;
    if (f.dataset.stream) V.mjSaveDraft(f.dataset.key, e.target.value);
    if (!e.target.value.trim()) return tySet('');
    tySet(f.dataset.tk || `${f.dataset.b}|${f.dataset.ch}`);
    tyT = setTimeout(() => tySet(''), 5000);
  });
  document.addEventListener('focusout', (e) => e.target.matches && e.target.matches('[data-send] textarea') && tySet(''));
  document.addEventListener('visibilitychange', () => document.hidden && tySet(''));
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest('[data-send]');
    if (!f) return;
    e.preventDefault();
    const ta = f.querySelector('textarea');
    const text = ta.value.trim();
    // «المجلس»: where the message goes comes from its tag (majlis.js: b and ch for older apps, ref for the tag)
    const to = f.dataset.stream && V.mjWhere ? V.mjWhere(f.dataset.key) : { b: f.dataset.b, ch: f.dataset.ch };
    // pictures in the tray go with the words (pics.js): the box empties only once they are sent
    if (A.Pics && A.Pics.count(f.dataset.key)) {
      // pictures belong to a book: with no tag, said once (majlis.js); the tray stays in sight and the words in the box
      if (!A.Pics.can(to.b)) return V.mjAsk ? V.mjAsk(f.dataset.key) : undefined;
      const re = V.replyTo && V.replyTo.key === f.dataset.key ? V.replyTo.mid : '';
      tySet('');
      // notes64 M: the box's mentions go only with words
      const men = text && V.mjMenTake ? V.mjMenTake(f.dataset.key, text) : [];
      const sent = await A.Pics.send({ b: to.b, ch: to.ch, key: f.dataset.key, text, re, ref: to.ref, pl: to.pl, men });
      if (!sent) return V.mjMenBack && V.mjMenBack(f.dataset.key, men);
      // the box goes back to the filter's tag (tagged or not), and says so when the filter hides what went
      if (f.dataset.stream && V.mjSent) V.mjSent(f.dataset.key), V.mjShown && V.mjShown(f.dataset.key, to);
      const t2 = document.querySelector(`[data-send][data-key="${CSS.escape(f.dataset.key)}"] textarea`) || ta;
      if (t2.value.trim() === text) {
        t2.value = '';
        if (f.dataset.stream) V.mjSaveDraft(f.dataset.key, '');
        V.growTa(t2);
      }
      if (re) V.replyTo = null;
      V.render();
      const box = document.getElementById('msgs-' + f.dataset.key);
      if (box) box.scrollTop = box.scrollHeight;
      return;
    }
    if (!text) return;
    ta.value = '';
    if (f.dataset.stream) V.mjSaveDraft(f.dataset.key, '');
    V.growTa(ta);
    tySet('');
    const re = V.replyTo && V.replyTo.key === f.dataset.key ? V.replyTo.mid : '';
    V.replyTo = null;
    const id = D.newId();
    // the tag goes with this message (the box goes back to the filter's, if any; put back if it isn't sent)
    const untag = f.dataset.stream && V.mjSent ? V.mjSent(f.dataset.key) : null;
    // notes64 M: who the words mention (majlis.js), only those still in them
    const men = V.mjMenTake ? V.mjMenTake(f.dataset.key, text) : [];
    try {
      await D.set(`msgs/${id}`, Object.assign({ b: to.b, ch: to.ch, by: S.me, text, at: U.nowIso(), re, react: {} }, to.ref ? { ref: to.ref } : {}, men.length ? { men } : {}));
    } catch (err) {
      if (re && !V.replyTo) V.replyTo = { key: f.dataset.key, mid: re };
      if (untag) untag();
      if (V.mjMenBack) V.mjMenBack(f.dataset.key, men);
      // not sent (no connection…): the text goes back in the box so nothing typed is lost (D.set already warned)
      const current = document.getElementById('in-' + f.dataset.key);
      if (!current && f.dataset.stream) V.mjSaveDraft(f.dataset.key, text);
      else V.restoreText(current || ta, text);
      return;
    }
    if (A.Use) A.Use.hit('mj.send');
    if (untag && V.mjShown) V.mjShown(f.dataset.key, to);
    const box = document.getElementById('msgs-' + f.dataset.key);
    if (box) box.scrollTop = box.scrollHeight;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.matches('[data-send] textarea') && window.innerWidth > 700) {
      e.preventDefault();
      e.target.form.requestSubmit();
    }
  });
  /* notes64 A2: the box to write in grows with its lines (every .composer: «المجلس», the note sheet's reply, the ask
     box). Measured border-box (scrollHeight leaves out the 2px borders, which cut the top line), up to 160px or ~30%
     of what the screen shows (the keyboard open), scrolling inside only there; empty = back to one line. The morph
     keeps a textarea's style (v-core.js), so a redraw no longer drops the height. A list that was at its end stays
     there; someone reading older messages keeps their place. */
  V.growTa = (ta) => {
    if (!ta || !ta.matches || !ta.matches('.composer textarea, .after-read textarea')) return;
    const th = ta.closest('.thread');
    const box = th && th.querySelector('.msgs');
    const wasEnd = !!box && box.scrollTop + box.clientHeight >= box.scrollHeight - 30;
    if (!ta.value) (ta.style.height = ''), (ta.style.overflowY = '');
    else {
      const cs = getComputedStyle(ta);
      const vh = window.visualViewport ? visualViewport.height : innerHeight;
      const min = parseFloat(cs.minHeight) || 0;
      const cap = Math.max(min, Math.min(160, Math.round(vh * 0.3)));
      const bd = cs.boxSizing === 'border-box' ? parseFloat(cs.borderTopWidth) + parseFloat(cs.borderBottomWidth) : 0;
      ta.style.height = 'auto';
      const need = ta.scrollHeight + bd;
      ta.style.height = Math.min(cap, Math.max(min, need)) + 'px';
      ta.style.overflowY = need > cap + 1 ? 'auto' : 'hidden';
    }
    if (!box) return;
    // the list always gives the box its room (also while reading older messages: the box grew either way); it is
    // pinned to its end only when it was there (fix2 #1)
    if (V.fitChat && box.matches('.seg-chat .chat .msgs')) V.fitChat(wasEnd);
    else if (V.fitList && box.matches('.dm-chat .msgs')) V.fitList(box, wasEnd); // «خاص»'s thread (dm.js)
    if (wasEnd) box.scrollTop = box.scrollHeight;
  };
  document.addEventListener('input', (e) => V.growTa(e.target));
  // a new width (turned sideways) wraps the lines again
  addEventListener('resize', () => document.querySelectorAll('.composer textarea, .after-read textarea').forEach((t) => t.value && V.growTa(t)));
  V.actions.react = async (a) => {
    const m = S.msgs.find((x) => x.id === a.dataset.mid);
    if (!m || !D.canWrite()) return;
    const on = m.react && m.react[a.dataset.r] && m.react[a.dataset.r][S.me];
    await D.update(`msgs/${m.id}`, { react: { [a.dataset.r]: { [S.me]: !on } } });
  };
  V.actions['msg-menu'] = (a) => {
    const m = S.msgs.find((x) => x.id === a.dataset.mid);
    if (!m) return;
    // the thread it is drawn in (the stream's key, not the message's channel)
    const at = a.closest ? a : document.querySelector(`.msg[data-mid="${CSS.escape(m.id)}"]`);
    const box = at && at.closest('.msgs');
    const key = box && box.id.startsWith('msgs-') ? box.id.slice(5) : V.threadKey(m.b, m.ch || 'gen');
    const anchor = document.querySelector(`.msg[data-mid="${CSS.escape(m.id)}"] .bub`) || a;
    /* n68 idea 21: someone else's message opens on a row of emoji to react with one tap (the first six of V.RX; mine lit,
       a tap on it takes it back); «كل التفاعلات» under it opens the whole bar (the other four, who reacted). My own
       messages have no row (nobody reacts to their own): their «تفاعل» only shows who reacted, as before. */
    const quick = V.rxPick && V.RX && m.by !== S.me && m.kind !== 'ai';
    const mineE = quick && V.rxMine ? V.rxMine('msg', m.id) : '';
    const names = quick && V.rxName ? V.rxName() : {};
    const head = quick
      ? {
          html: `<div class="mq-rx" role="group" aria-label="${L('تفاعل', 'React', 'تفاعل')}">${V.RX.slice(0, 6).map((e) => `<button type="button" class="mq-e${mineE === e ? ' on' : ''}" data-h="${e}" aria-label="${esc(names[e] || e)}" aria-pressed="${mineE === e}">${e}</button>`).join('')}</div>`,
          fn: (e) => {
            const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
            V.rxPick('msg', m.id, e === mineE ? '' : e, r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
          },
        }
      : null;
    const items = V.rxOpen ? [{ ic: 'heart', t: quick ? L('كل التفاعلات', 'All reactions', 'كل التفاعلات') : `👍❤️😂 ${L('تفاعل', 'React', 'تفاعل')}`, fn: () => setTimeout(() => V.rxOpen(anchor, 'msg', m.id), 250) }] : [];
    items.unshift({ ic: 'chat', t: L('رد', 'Reply'), fn: () => { V.replyTo = { key, mid: m.id }; if (V.mjReplyTag) V.mjReplyTag(key, m); V.mjSaveDraft(key); V.render(); setTimeout(() => { const t = document.getElementById('in-' + key); t && t.focus(); }, 50); } });
    if (m.by !== S.me) items.push(V.reportItem('msgs', m.id));
    // notes67 UI climb area 5 r1-9: the sheet's header says which message: the sender's face and name, and the
    // message's first line (a picture's or a voice note's stand-in), cut short (majlis.css `.msg-sheet`)
    const first = (m.aud && A.Voice ? A.Voice.standIn() : quoteOf(m)).split('\n').find((x) => x.trim()) || '';
    const title = `${D.avatar(m.by, 'sm')}<span class="msh-t"><bdi class="msh-n">${esc(D.name(m.by))}</bdi><small class="msh-q" dir="auto">${esc(first.trim().slice(0, 140))}</small></span>`;
    // a voice note (voice.js): no edit; deleted by its author, the owner or admins, its file with it
    if (m.aud && A.Voice) return V.menu(A.Voice.menu(m, items), title, 'msg-sheet', '', head);
    // a picture message with no words: editing starts empty, and an emptied box puts the stand-in back (pt)
    const stand = A.Pics && A.Pics.hideText(m);
    if (m.by === S.me && m.kind !== 'ai') items.push({ ic: 'edit', t: m.pics && stand ? L('اكتب كلام مع الصور', 'Add words to the pictures', 'أضف كلامًا إلى الصور') : L('عدّل الرسالة', 'Edit message'), fn: () => V.editText({ title: L('عدّل رسالتك', 'Edit your message'), value: stand ? '' : m.text, max: U.MAX.msg, allowEmpty: !!(m.pics && m.pics.length), onSave: (text) => (m.pics && !String(text).trim() ? D.update(`msgs/${m.id}`, { text: A.Pics.standIn(m.pics.length), pt: 1, edited: U.nowIso() }) : D.update(`msgs/${m.id}`, Object.assign({ text, edited: U.nowIso() }, m.pt ? { pt: 0 } : {}))) }) });
    // only my own message (as before R2); its pictures go with it. Owner/admins remove someone's picture from the viewer.
    const pics = A.Pics && m.pics ? A.Pics.ofMsg(m) : [];
    if (m.by === S.me)
      items.push({
        ic: 'trash',
        danger: true,
        t: L('امسح الرسالة', 'Delete message', 'احذف الرسالة'),
        fn: async () => {
          const txt = pics.length ? L(`هتمسح الرسالة دي و${L.count(pics.length, 'picture')} معاها.`, `Delete this message and its ${L.count(pics.length, 'picture')}?`, `ستُحذف هذه الرسالة و${L.count(pics.length, 'picture')} معها.`) : L('هتمسح الرسالة دي.', 'Delete this message?', 'ستُحذف هذه الرسالة.');
          if (!(await V.confirm(txt, L('امسح', 'Delete', 'احذف'), true))) return;
          if (pics.length) await A.Pics.delMsg(m);
          else D.del(`msgs/${m.id}`);
        },
      });
    V.menu(items, title, 'msg-sheet', '', head);
  };
  V.actions['cancel-reply'] = (a) => {
    V.replyTo = null;
    V.mjSaveDraft(a.form.dataset.key);
    V.render();
  };

  /* A portion's takeaways («خلاصات الورد ٣»): above «المجلس» when it shows that portion's messages (majlis.js). */
  V.takesBlock = (b, w) => {
    const takes = [...S.notes.values()].filter((n) => n.b === b.id && n.kind === 'take' && n.wid === w.id).sort((x, y) => String(x.at).localeCompare(String(y.at)));
    const myTake = takes.find((n) => n.by === S.me);
    return `<section class="takes"><header><h3>${icon('sparkle')}${L('الخلاصات', 'Takeaways', 'الخلاصات')}</h3><small class="muted">${L('ص', 'p.')} ${L.num(w.from)}–${L.num(w.to)}</small>${D.canWrite() ? `<button class="btn sm ghost" data-act="write-take" data-b="${esc(b.id)}" data-w="${esc(w.id)}" ${myTake ? `data-nid="${esc(myTake.id)}"` : ''}>${myTake ? L('عدّل خلاصتي', 'Edit mine') : L('اكتب خلاصتك', 'Write yours')}</button>` : ''}</header>
        ${takes.length ? `<div class="take-list">${takes.map((n) => V.noteCard(n, { noWird: true })).join('')}</div>` : `<p class="muted sm">${L('لسه مفيش خلاصات', 'No takeaways yet', 'لا خلاصات بعد')}</p>`}</section>`;
  };
  V.actions['write-take'] = (a) => V.writeTake(a.dataset.b, a.dataset.w, a.dataset.nid ? S.notes.get(a.dataset.nid) : null);

  /* What the notes tab shows: the chapter and the words narrow it first (the kind chips count what they leave, so the
     counts add up to «الكل»), then the kind; o.q = the search (book-r3-o2): a note's words and who wrote it, never a
     locked note's words («من غير حرق») */
  const noteKind = (n) => (n.src === 'ink' ? 'ink' : V.kindOf(n)); // my drawings are on my own book's page only
  /* A circle book's tab holds my private notes too, seen by me alone (a member's ask, 2026-12-24). Whose: '' all of them,
     'mine' = what I wrote, shared or not, 'circle' = without my private ones, as it was before. Kept on this phone. */
  const notesWho = () => { const w = U.store.get('notesWho', ''); return ['mine', 'circle'].includes(w) ? w : ''; };
  const WHO = () => [['', 'users', L('الكل', 'All', 'الكل')], ['mine', 'user', L('بتوعي', 'Mine', 'ملاحظاتي')], ['circle', 'lock', L('من غير الخاصة', 'Without private', 'دون الخاصة')]];
  const notesPick = (b, opts) => {
    const f = opts.nf || 'all';
    const q = arNorm(String(opts.nq || '').trim());
    const priv = D.isPrivate(b.id);
    const who = priv ? '' : notesWho();
    const hidden = priv ? [] : V.privateNotesOf(b.id);
    let list = priv ? V.notesOfMine(b.id) : [...S.notes.values()].filter((n) => n.b === b.id && n.kind !== 'take').concat(who === 'circle' ? [] : hidden);
    const any = list.length + (who === 'circle' ? hidden.length : 0);
    if (who === 'mine') list = list.filter((n) => n.by === S.me);
    const chs = chaptersOf(b);
    const ch = opts.nc ? chs.find((x) => x.c.id === opts.nc) : null;
    if (ch) list = list.filter((n) => n.page >= ch.from && n.page <= ch.to);
    if (q && priv) list = list.filter((n) => arNorm([n.text, n.src === 'ink' ? '' : V.markedWords(n), n.from].filter(Boolean).join(' ')).includes(q));
    else if (q) list = list.filter((n) => arNorm(D.authorName(n) || '').includes(q) || (!V.isSpoiler(n) && arNorm([n.text, n.priv ? V.markedWords(n) : ''].filter(Boolean).join(' ')).includes(q)));
    const pool = list;
    if (f !== 'all') list = list.filter((n) => noteKind(n) === f);
    const sort = opts.ns || 'page';
    if (!priv || sort !== 'page') list.sort((x, y) => (sort === 'page' ? (+x.page || 1e9) - (+y.page || 1e9) || String(x.at).localeCompare(String(y.at)) : String(y.at).localeCompare(String(x.at))));
    return { f, q, any, chs, ch, pool, list, sort, who };
  };
  // the kind filter (same names, order and counts as the notebook and the news)
  const notesKinds = (b, o) => {
    const ink = o.pool.filter((n) => n.src === 'ink').length;
    return V.kindChips({ list: o.pool, kindOf: noteKind, extra: ink || o.f === 'ink' ? [['ink', A.InkX.name(), ink]] : [], cur: o.f, act: 'notes-f', attr: 'data-f', all: 'all', b: b.id, cls: 'notes-k' });
  };
  const notesList = (o) => {
    if (o.list.length) return `<div class="ngrid">${o.list.map((n) => (n.src === 'ink' ? A.InkX.card(n, '', esc).html : V.noteCard(n, { alone: n.priv || D.isPrivate(n.b), lock: n.priv && !D.isPrivate(n.b) }))).join('')}</div>`;
    // a filter that leaves nothing says so, and the filters stay above it
    const qs = esc(String(V.state.opts.nq || '').trim());
    const none = o.q ? L(`مفيش ملاحظة فيها «${qs}»`, `No note has «${qs}»`, `لا توجد ملاحظة فيها «${qs}»`) : o.ch ? L('مفيش ملاحظات في الفصل ده', 'No notes in this chapter', 'لا ملاحظات في هذا الفصل') : o.who === 'mine' && !o.pool.length ? L('لسه مالكش ملاحظات هنا', 'You have no notes here yet', 'لا ملاحظات لك هنا بعد') : L('مفيش ملاحظات من النوع ده', 'No notes of this kind', 'لا ملاحظات من هذا النوع');
    return `<div class="empty sm notes-none"><span class="star8 faint"></span><b>${none}</b></div>`;
  };
  function notesTab(b, opts) {
    const o = notesPick(b, opts);
    // a paper book, or a file on another device: nothing to open here
    const open = b.paper || fileAway(b) ? '' : `<button class="btn" data-act="read" data-b="${esc(b.id)}">${L('افتح الكتاب', 'Open the book')}</button>`;
    // c53-N1: a book nobody has written on yet: no filters over nothing, only the empty card
    if (!o.any && !o.ch && o.f === 'all' && !o.q) return V.empty(L('مفيش ملاحظات هنا لسه', 'No notes here yet', 'لا توجد ملاحظات هنا بعد'), '', open);
    // c53-N1: the kinds are the one row of chips (it slides); the chapter and the order are the list's own quiet
    // line under it: the chapter on the start side, the order on the end side. c53-N6: both open a choice, so both
    // are the same neutral pill with a ⌄, never the kind chips' blue «on» look. book-r3-o2: the shared bar
    // (V.filterBar), with a search box on top as the news and the pictures have
    const chPill = o.chs.length ? V.pickPill({ act: 'notes-ch', attrs: ` data-b="${esc(b.id)}"`, cls: 'notes-ch notes-pick', set: !!o.ch, ic: A.Hd.icon(1), t: o.ch ? esc(A.Hd.short(A.Hd.title(o.ch.c))) : L('كل الفصول', 'All chapters', 'كل الفصول') }) : '';
    const sortPill = V.pickPill({ act: 'notes-s', attrs: ` data-b="${esc(b.id)}"`, cls: 'notes-sort notes-pick', ic: icon(o.sort === 'page' ? 'list' : 'clock'), t: o.sort === 'page' ? L('بالصفحة', 'By page') : L('الأحدث', 'Newest') });
    const whoT = WHO().find(([v]) => v === o.who)[2];
    const whoL = L(`ملاحظات مين؟ ${whoT}`, `Whose notes? ${whoT}`, `ملاحظات من؟ ${whoT}`);
    const who = D.isPrivate(b.id) ? '' : `<button type="button" class="nb-r nb-who notes-who${o.who ? ' set' : ''}" data-act="notes-who" data-b="${esc(b.id)}" aria-haspopup="menu" aria-label="${esc(whoL)}" title="${esc(whoL)}">${o.who === 'mine' ? D.avatar(S.me, 'xs') : icon(o.who ? 'lock' : 'sliders')}</button>`;
    const ph = L('دوّر في الملاحظات', 'Search the notes', 'ابحث في الملاحظات');
    // the news' row (owner, 2026-12-24): a round 🔍, whose notes, the kinds sliding beside them; the chapter and the order
    // stay on their own line under it
    const row = V.searchRow({ id: 'notes-q', value: opts.nq || '', ph, open: !!opts.nqo, clear: 'notes-q-x', before: who, chips: notesKinds(b, o) });
    return `<div class="fbar notes-bar">${row}<div class="fbar-sub notes-sub">${[chPill, sortPill].join('')}</div></div>
      <div class="notes-list">${notesList(o)}</div>`;
  }
  // typing in the notes' search redraws only the list and the kind chips' counts, so the keyboard stays up
  document.addEventListener('input', (e) => {
    const q = e.target && e.target.id === 'notes-q' ? e.target : null;
    const b = q && D.book(String(V.state.route).replace(/^book-/, ''));
    const bar = q && q.closest('.notes-bar');
    const el = bar && bar.parentElement.querySelector('.notes-list');
    if (!b || !el) return;
    V.state.opts = Object.assign({}, V.state.opts, { nq: q.value });
    const o = notesPick(b, V.state.opts);
    V.fbarChips(bar.querySelector('.nb1'), notesKinds(b, o));
    el.innerHTML = notesList(o);
    A.Selection.previews(el);
  });
  // a highlight on a scan: its picture comes from this phone's copy of the book (selection.js)
  (V.after = V.after || []).push((scr) => scr && scr.querySelector('.bookpage .notes-list .ncard.alone') && A.Selection.previews(scr));
  // the notes' filters change in place, like the tabs
  const notesOpts = (b, patch) => {
    V.state.opts = Object.assign({}, V.state.opts, { tab: 'notes' }, patch);
    if (V.state.route === 'book-' + b) V.render();
    else V.go('book-' + b, V.state.opts);
  };
  V.actions['notes-f'] = (a) => notesOpts(a.dataset.b, { nf: a.dataset.f });
  const notesQ = (patch) => {
    V.state.opts = Object.assign({}, V.state.opts, patch);
    V.render();
  };
  V.actions['notes-q-x'] = () => {
    notesQ({ nq: '', nqo: false });
    document.querySelector('.notes-bar .nb-q')?.focus({ preventScroll: true });
  };
  V.bindSearchRow('notes-q', (open) => notesQ({ nqo: open }), V.actions['notes-q-x']);
  V.actions['notes-who'] = (a) => {
    const b = a.dataset.b, cur = notesWho();
    V.menu(WHO().map(([v, ic, t]) => ({ ic: cur === v ? 'check' : ic, cls: cur === v ? 'on' : '', t, fn: () => { U.store.set('notesWho', v); notesOpts(b, {}); } })), L('ملاحظات مين؟', 'Whose notes?', 'ملاحظات من؟'));
  };
  // c53-N6: the order is a choice of two, like the chapter: «بالصفحة» or «الأحدث», the current one ✓
  V.actions['notes-s'] = (a) => {
    const b = a.dataset.b;
    const cur = V.state.opts.ns || 'page';
    V.menu(
      [['page', 'list', L('بالصفحة', 'By page')], ['new', 'clock', L('الأحدث', 'Newest')]].map(([v, ic, t]) => ({ ic: cur === v ? 'check' : ic, cls: cur === v ? 'on' : '', t, fn: () => notesOpts(b, { ns: v }) })),
      L('ترتيب الملاحظات', 'Order the notes', 'ترتيب الملاحظات'),
    );
  };
  V.actions['notes-ch'] = (a) => {
    const b = D.book(a.dataset.b);
    if (!b) return;
    const chs = chaptersOf(b);
    const cur = V.state.opts.nc || '';
    V.menu(
      [{ ic: cur ? 'blank' : 'check', cls: cur ? '' : 'on', t: L('كل الفصول', 'All chapters', 'كل الفصول'), fn: () => notesOpts(b.id, { nc: '' }) }].concat(
        chs.map((x) => ({ ic: cur === x.c.id ? 'check' : 'blank', cls: cur === x.c.id ? 'on' : '', t: `${esc(A.Hd.title(x.c))} <small>${L('ص', 'p.')} ${L.num(x.from)}${x.to > x.from ? `–${L.num(x.to)}` : ''}</small>`, fn: () => notesOpts(b.id, { nc: x.c.id }) })),
      ),
      L('ملاحظات فصل', 'Notes of a chapter', 'ملاحظات فصل'),
    );
  };

  V.actions['book-menu'] = (a) => {
    const b = S.books.get(a.dataset.b);
    if (!b) return;
    // tiles two by two (`.bk-menu`), in the order of how often they're needed: the plan's tools, then the book's
    // own (contents, a session, an invite, a keepsake), then my own (edit, stop); delete alone at the end
    const items = [];
    /* notes67 sheets r2 (judges): pairs that belong together, row by row: plan + contents, pages + session, then the
       circle (invite, call), then changes to the book (edit, fresh start, stop); delete alone at the end */
    if (V.canPlan(b)) items.push({ ic: 'calendar', t: L('خطة القراءة', 'Reading plan'), fn: () => V.planWizard(b.id) });
    if (A.Hd) items.push({ ic: 'list', cls: 'bkm-hd', t: L('الفهرس', 'Contents'), fn: () => A.Hd.sheet(b.id) });
    if (V.rangeSheet && V.canRange(b)) items.push({ ic: 'scroll', t: L('صفحات الكتاب', "Book's pages", 'صفحات الكتاب'), fn: () => V.rangeSheet(b) });
    if (A.Sess && V.canPlan(b) && (b.status || 'reading') !== 'done') items.push({ ic: 'headphones', cls: 'sess-mi', t: L('جلسة الكتاب', 'Book session', 'جلسة الكتاب'), fn: () => A.Sess.sheet(b.id) });
    // an invite that lands the friend on this book (invite.js V.invite)
    if (V.invite && !D.isPrivate(b.id) && (b.status || 'reading') !== 'done') items.push({ ic: 'userAdd', cls: 'bkm-inv', t: L('اعزم صاحب', 'Invite a friend', 'ادعُ صديقًا'), fn: () => V.invite(b.id) });
    // a circle friend who doesn't read it yet (callfriend.js, notes63 B5-3)
    if (V.canCall && V.canCall(b)) items.push({ ic: 'users', cls: 'bkm-call', t: L('نادي حد من الحلقة', 'Call someone from the circle', 'نادِ أحدًا من الحلقة'), fn: () => V.callSheet(b.id) });
    if (V.memoryBook && b.status !== 'done' && (D.prog(b.id) || {}).finished) items.push({ ic: 'trophy', t: L('ذكرى الكتاب', 'Keepsake', 'ذكرى الكتاب'), fn: () => V.memoryBook(b.id) });
    if (D.canWrite()) {
      items.push({ ic: 'edit', cls: 'bkm-edit', t: L('عدّل البيانات', 'Edit details', 'عدّل البيانات'), fn: () => V.editBook(b.id) });
    }
    if (V.canPlan(b) && V.freshStart && G.wirds(b).length) items.push({ ic: 'refresh', cls: 'bkm-fresh', t: L('بداية جديدة', 'Fresh start', 'بداية جديدة'), fn: () => V.freshStart(b) });
    // «اقرا معاهم»: stop reading a circle book with the circle (progress, notes and XP stay; back from «كتبنا»)
    if (D.canWrite() && !D.isPrivate(b.id) && (b.status || 'reading') !== 'done' && G.reads(b) && V.leaveBook)
      items.push({ ic: 'logout', cls: 'bkm-stop', t: L('مش هكمّل دلوقتي', 'Stop for now', 'لن أكمل الآن'), fn: () => V.leaveBook(b.id) });
    if (S.sample) items.push({ ic: 'claude', t: L('أسئلة نقاش من Claude', 'Questions from Claude', 'أسئلة نقاش من Claude'), fn: () => V.askBook(b.id) });
    if (b.addedBy === S.me || S.isOwner || S.canEdit) items.push({ ic: 'trash', danger: true, t: L('امسح الكتاب من الحلقة', 'Remove book from circle', 'احذف الكتاب من الحلقة'), fn: () => V.deleteBook(b.id) });
    V.menu(items, V.bookHead(b), 'bk-menu');
  };
  V.actions.download = (a) => V.download(a.dataset.b);
  V.actions['send-copy'] = (a) => V.exportSheet && V.exportSheet({ b: a.dataset.b, send: true });
  /* Who may change a book's plan: the circle's owner and admins («مشرف»), and whoever added the book. */
  V.canPlan = (b) => !!b && D.canWrite() && !D.isPrivate(b.id) && (S.isOwner || S.canEdit || b.addedBy === S.me);

  /* Pages of a portion counted by mistake (a look at the next portion that lasted a few seconds): off my
     progress, and the place to go on from goes back before the portion if it was inside it. */
  V.actions['wird-uncount'] = async (a) => {
    const b = S.books.get(a.dataset.b);
    const w = b && G.wirds(b).find((x) => x.id === a.dataset.w);
    if (!w) return;
    const n = G.readIn(b, D.prog(b.id), w.from, w.to, 'said'); // read here or outside the app (round 44)
    if (!n || !(await V.confirm(L(`هنشيل ${L.count(n, 'page')} من الورد ${L.num(w.n)} من اللي قريته. نقطك وأيامك زي ما هي.`, `${n} pages of portion ${w.n} will no longer count as read. Your points and days stay.`, `ستُزال ${L.count(n, 'page')} من الورد ${L.num(w.n)} من المقروء. تبقى نقاطك وأيامك كما هي.`), L('شيلها', 'Remove', 'أزلها')))) return;
    await D.saveProg(b.id, (c) => V.takeOff(b, c, w.from, w.to, { last: 'in' }));
    const lastHere = +U.store.get('last:' + b.id, 0) || 0;
    if (lastHere >= w.from && lastHere <= w.to) U.store.set('last:' + b.id, Math.max(1, w.from - 1));
    const pl = S.priv && S.priv.place && S.priv.place[b.id];
    if (pl && pl.p >= w.from && pl.p <= w.to)
      await D.privUpdate((cur) => {
        const place = Object.assign({}, cur.place);
        delete place[b.id];
        return Object.assign(cur, { place });
      }).catch(() => {});
    U.toast(L(`الورد ${L.num(w.n)} رجع «لسه»`, `Portion ${w.n} is back to "not yet"`, `عاد الورد ${L.num(w.n)} إلى «ليس بعد»`));
  };
  /* Portion k now ends at page T. Where the pages it gives up (or takes) go:
     'next'   the next portion takes the difference (to end a portion where a chapter ends);
     'roll'   the ones after keep their sizes and move along; the pages left over become new portions at the
              end (dated after the last one, skipping days off), or the last ones get shorter / go;
     'spread' the ones after share the difference, each a page or so, the plan's end stays.
     The plan before is ws0; null when it can't be done (a portion would be empty). */
  V.reflow = (ws0, k, T, mode, cfg = G.offCfg()) => {
    const out = ws0.map((w) => Object.assign({}, w));
    const last = out.length - 1;
    const E = ws0[last].to;
    if (k >= last || T < ws0[k].from || T >= E) return null;
    const d = T - ws0[k].to;
    out[k].to = T;
    if (mode === 'next') {
      if (T >= ws0[k + 1].to) return null;
      out[k + 1].from = T + 1;
      return out;
    }
    if (mode === 'spread') {
      const m = last - k, R0 = E - ws0[k].to, R = E - T;
      if (R < m || R0 <= 0) return null;
      let cum = 0, prev = T;
      for (let i = k + 1; i <= last; i++) {
        cum += ws0[i].to - ws0[i].from + 1;
        let end = i === last ? E : T + Math.round((cum * R) / R0);
        end = Math.min(Math.max(end, prev + 1), E - (last - i));
        out[i].from = prev + 1;
        out[i].to = end;
        prev = end;
      }
      return out;
    }
    // roll: the same sizes, moved along; past the end they go
    const res = out.slice(0, k + 1);
    for (let i = k + 1; i <= last; i++) {
      const w = out[i];
      w.from = ws0[i].from + d;
      w.to = Math.min(ws0[i].to + d, E);
      if (w.from <= E) res.push(w);
    }
    let left = E - res[res.length - 1].to;
    if (left > 0) {
      // the pages left over: first the last portion comes up to the usual size, and a little left (half a portion
      // or less) goes on it too, so the end isn't cut into tiny days; the rest: new portions of the usual size,
      // each a reading day (or a week) after the last
      const typ = Math.max(1, G.typSize(ws0));
      const tail = res[res.length - 1];
      let add = Math.min(left, Math.max(0, typ - (tail.to - tail.from + 1)));
      if (left - add <= Math.floor(typ / 2)) add = left;
      tail.to += add;
      left -= add;
    }
    if (left > 0) {
      const typ = Math.max(1, G.typSize(ws0));
      const m = Math.ceil(left / typ);
      const ids = new Set(res.map((w) => w.id));
      let prev = res[res.length - 1];
      for (let j = 0; j < m; j++) {
        const size = Math.ceil(left / (m - j));
        const cal = U.diffDays(prev.start, prev.due) + 1;
        const len = G.wirdLen(prev, cfg);
        const start = G.nextOn(U.addDays(prev.due, 1), cfg);
        const n = prev.n + 1;
        let id = 'w' + n;
        if (ids.has(id)) id = D.newId();
        ids.add(id);
        const w = { id, n, from: prev.to + 1, to: prev.to + size, start, due: G.wirdEnd(start, len, cal >= 7 ? cal : len, cfg) };
        res.push(w);
        prev = w;
        left -= size;
      }
    }
    return res;
  };
  const MODES = ['roll', 'next', 'spread'];

  /* ---------- the planner's tools on a portion ---------- */
  /* The book's chapters (level 1 of «الفهرس»), each with its last page. A chapter the next one starts on the same
     page as is that one page (shared: the page goes on with the next one), never an upside-down range. */
  const chaptersOf = (b) => {
    const chs = A.Hd ? A.Hd.list(b.id).filter((h) => h.l === 1) : [];
    // the last chapter ends with the book's own pages (G.span), not with the indexes after them
    const N = b.pages || 1, E = G.span(b).to;
    return chs.map((c, i) => ({ c, from: c.p, to: Math.max(c.p, (chs[i + 1] ? chs[i + 1].p : (c.p <= E ? E : N) + 1) - 1), shared: !!chs[i + 1] && chs[i + 1].p === c.p }));
  };
  V.chaptersOf = chaptersOf;
  /* The chapter page p is in: a page two chapters share goes with the later one (the one that goes on). */
  const chapterAt = (chs, p) => {
    for (let i = chs.length - 1; i >= 0; i--) if (p >= chs[i].from && p <= chs[i].to) return chs[i];
    return null;
  };
  V.chapterAt = chapterAt;
  /* Where portion w's chapter ends, when that's not already its end (and not past the plan). */
  const chapterEndFor = (b, ws, k) => {
    const w = ws[k];
    const ch = chapterAt(chaptersOf(b), w.from);
    if (!ch || ch.to === w.to || ch.to < w.from) return null;
    const last = ws.length - 1;
    if (k < last && ch.to >= ws[last].to) return null;
    return ch;
  };
  function planTools(b, w) {
    const ws = G.wirds(b);
    const k = ws.findIndex((x) => x.id === w.id);
    const che = chapterEndFor(b, ws, k);
    const btn = (act, ic, t) => `<button type="button" class="pill ghost" data-act="${act}" data-b="${esc(b.id)}" data-w="${esc(w.id)}" data-close>${ic}<span>${t}</span></button>`;
    return `<div class="ws-plan"><div>
      ${btn('wird-pages', icon('edit'), L('صفحاته', 'Its pages', 'صفحاته'))}
      ${btn('wird-extend', icon('calendar'), L('يوم زيادة ليه', 'A day more for it', 'يوم زيادة له'))}
      ${k < ws.length - 1 ? btn('wird-gap', '🔄', L('يوم تعويض بعده', 'A catch-up day after it', 'يوم تعويض بعده')) : ''}
      ${btn('wird-replan', icon('layers'), L('قسّم الباقي من هنا', 'Re-split from here', 'أعد تقسيم الباقي من هنا'))}
      ${V.freshStart ? btn('fresh-start', '🌱', L('بداية جديدة من هنا', 'A fresh start from here', 'بداية جديدة من هنا')) : ''}
      ${che ? btn('wird-chend', A.Hd.icon(1), L(`يخلص مع آخر الفصل (ص ${L.num(che.to)})`, `End with the chapter (p. ${che.to})`, `ينتهي مع آخر الفصل (ص ${L.num(che.to)})`)) : ''}
    </div></div>`;
  }
  /* Portion k now ends on `due`; the ones after follow, keeping the reading days left empty between them
     (catch-up days), `extra` more (or fewer) of those right after it. */
  const relayAfter = (ws, k, due, extra = 0, cfg = G.offCfg()) => {
    const out = ws.map((w) => Object.assign({}, w));
    out[k].due = due;
    if (k + 1 >= ws.length) return out;
    const g0 = ws[k + 1].start > U.addDays(ws[k].due, 1) ? G.workDays(U.addDays(ws[k].due, 1), U.addDays(ws[k + 1].start, -1), cfg) : 0;
    const g = Math.max(0, g0 + extra);
    const first = G.nextOn(U.addDays(due, 1), cfg);
    return G.relay(out, k + 1, g ? G.addWork(first, g, cfg) : first, cfg);
  };
  V.relayAfter = relayAfter;
  const endLine = (ws0, ws) => {
    const e0 = ws0[ws0.length - 1].due, e1 = ws[ws.length - 1].due;
    return e0 === e1 ? '' : L(`الكتاب هيخلص ${esc(L.day(e1))} بدل ${esc(L.day(e0))}.`, `The book ends ${esc(L.day(e1))} instead of ${esc(L.day(e0))}.`, `ينتهي الكتاب ${esc(L.day(e1))} بدل ${esc(L.day(e0))}.`);
  };
  const portionAt = (a) => {
    const b = S.books.get(a.dataset.b);
    const ws = b ? G.wirds(b) : [];
    const k = ws.findIndex((x) => x.id === a.dataset.w);
    return k >= 0 && V.canPlan(b) ? { b, ws, k, w: ws[k] } : null;
  };
  // «يوم زيادة»: the portion takes one more reading day, the ones after move a day
  V.actions['wird-extend'] = async (a) => {
    const p = portionAt(a);
    if (!p) return V.noRole({ k: 'more', b: a.dataset.b, w: a.dataset.w });
    const cfg = G.bookOffCfg(p.b);
    const due = G.addWork(p.w.due, 1, cfg);
    const out = relayAfter(p.ws, p.k, due, 0, cfg);
    if (!(await V.confirm(`${L(`الورد ${L.num(p.w.n)} يخلص ${esc(L.day(due))}، واللي بعده يتأخروا يوم.`, `Portion ${p.w.n} ends ${esc(L.day(due))}; the ones after move a day.`, `ينتهي الورد ${L.num(p.w.n)} ${esc(L.day(due))}، وتتأخر الأوراد التي بعده يومًا.`)}<br><small class="muted">${endLine(p.ws, out)}</small>`, L('تمام', 'OK', 'حسنًا'))))
      return;
    return V.savePlan(p.b, out, { k: 'extend', n: p.w.n }, L(`الورد ${L.num(p.w.n)} بقى ياخد يوم زيادة`, `Portion ${p.w.n} has a day more`, `صار للورد ${L.num(p.w.n)} يوم زيادة`));
  };
  // «يوم تعويض بعده»: a reading day with no new pages after it, to catch up; the ones after move a day
  V.actions['wird-gap'] = async (a) => {
    const p = portionAt(a);
    if (!p) return V.noRole({ k: 'more', b: a.dataset.b, w: a.dataset.w });
    if (p.k >= p.ws.length - 1) return;
    const cfg = G.bookOffCfg(p.b);
    const out = relayAfter(p.ws, p.k, p.w.due, 1, cfg);
    const day = G.nextOn(U.addDays(p.w.due, 1), cfg);
    if (!(await V.confirm(`${L(`${esc(L.day(day))} يوم تعويض من غير ورد جديد، واللي بعده يتأخروا يوم.`, `${esc(L.day(day))} is a catch-up day with no new portion; the ones after move a day.`, `${esc(L.day(day))} يوم تعويض دون ورد جديد، وتتأخر الأوراد التي بعده يومًا.`)}<br><small class="muted">${endLine(p.ws, out)}</small>`, L('تمام', 'OK', 'حسنًا'))))
      return;
    await V.savePlan(p.b, out, { k: 'gap', n: p.w.n, d: day }, L(`🔄 يوم تعويض ${L.day(day)}`, `🔄 Catch-up day ${L.day(day)}`, `🔄 يوم تعويض ${L.day(day)}`));
  };
  // a catch-up day in the calendar: what it is; the planner can take it out (the ones after come a day earlier)
  V.actions['gap-day'] = (a) => {
    const b = S.books.get(a.dataset.b);
    const d = a.dataset.d;
    const ws = b ? G.wirds(b) : [];
    const k = ws.reduce((x, w, i) => (w.due < d ? i : x), -1);
    const info = L(`🔄 ${L.day(d)}: يوم تعويض، الحق اللي فاتك`, `🔄 ${L.day(d)}: a catch-up day, catch up`, `🔄 ${L.day(d)}: يوم تعويض، الحق ما فاتك`);
    if (!V.canPlan(b) || k < 0) return U.toast(esc(info));
    V.menu(
      [{ ic: 'close', t: L('شيل يوم التعويض ده', 'Take this catch-up day out', 'أزل يوم التعويض هذا'), fn: () => V.savePlan(b, relayAfter(ws, k, ws[k].due, -1, G.bookOffCfg(b)), { k: 'ungap', n: ws[k].n }, L('يوم التعويض اتشال', 'Catch-up day removed', 'أُزيل يوم التعويض')) }],
      esc(info),
    );
  };

  /* A change of the plan: saved, told to the circle (a line in the news, from col 'offs' with kind 'plan'),
     and for a minute «رجّعها» puts it back as it was. */
  let undoPlan = null;
  // my role went while «رجّعها» was up: it couldn't work any more, so it goes (the toast too)
  V.roleHooks.push(() => {
    if (!undoPlan || V.canPlan(S.books.get(undoPlan.b))) return;
    undoPlan = null;
    U.toastDrop((html) => html.includes('data-act="plan-undo"'));
  });
  // a plan as a string that doesn't depend on key order (the server's jsonb hands keys back in its own order)
  const planKey = (ws) => {
    const norm = (x) => (Array.isArray(x) ? x.map(norm) : x && typeof x === 'object' ? Object.keys(x).sort().reduce((o, k) => ((o[k] = norm(x[k])), o), {}) : x);
    return JSON.stringify(norm(JSON.parse(JSON.stringify(ws || []))));
  };
  // the book as the server has it now (undefined when it can't be asked: offline, no answer in 5 s); `rows` (a Map)
  // keeps the row it came in, so it can be put on the phone (P.landDoc)
  const serverBook = async (id, rows) => {
    try {
      const P = A.P;
      const sb = P && P.sb && P.circle && P.circle() && navigator.onLine !== false ? P.sb() : null;
      if (!sb) return undefined;
      const col = D.isPrivate(id) ? `data/users/${S.me}/my/books` : 'books';
      const ask = sb.from('docs').select('circle_id, col, id, data, deleted, updated_at').eq('circle_id', P.homeOf ? P.homeOf(id) : P.circle().id).eq('col', col).eq('id', id).limit(1);
      const r = await Promise.race([ask, new Promise((res) => setTimeout(() => res(null), 5000))]);
      const row = r && !r.error && r.data && r.data[0];
      const d = row && !row.deleted && row.data ? row.data : undefined;
      if (d && rows) rows.set(d, row);
      return d;
    } catch (e) {
      return undefined;
    }
  };
  // the book's plan as the server has it now (undefined when it can't be asked)
  const serverPlan = async (id) => {
    const d = await serverBook(id);
    return d ? D.isPrivate(id) ? d.myPlan || null : d.wirds : undefined;
  };
  /* Every plan tool writes the whole `wirds` it built from this phone's copy: when the server's plan is no longer the
     one it was built from (another planner, or my other device, changed it meanwhile), nothing is written, the copy
     is caught up and the planner is told (notes67 bug climb r4). Offline or no answer: written as before. */
  V.planMoved = async (id, prev) => {
    const cur = await serverPlan(id);
    if (cur === undefined || planKey(cur) === planKey(prev)) return false;
    if (A.P && A.P.resync) A.P.resync();
    if (D.isPrivate(id)) {
      U.toast(L('الخطة اتغيّرت، افتحها تاني', 'Plan changed, open it again', 'تغيّرت الخطة، افتحها مجددًا'), 'warn');
      return true;
    }
    U.toast(L('الخطة اتغيّرت من حد تاني — افتحها تاني', 'Someone else changed the plan — open it again', 'غيّر أحد آخر الخطة — افتحها من جديد'), 'warn');
    return true;
  };
  V.savePlan = async (b, ws, what, msg) => {
    const prev = G.wirds(b).map((w) => Object.assign({}, w));
    if (await V.planMoved(b.id, prev)) return false;
    // «صفحات الكتاب» (round 37) saves the book's range with its plan, in the same write; «رجّعها» puts both back
    const rng = what && what.k === 'range';
    const prevRange = b.range && typeof b.range === 'object' ? Object.assign({}, b.range) : null;
    try {
      await D.update(`books/${b.id}`, Object.assign({ wirds: ws }, rng ? { range: { from: what.from, to: what.to } } : {}));
    } catch (e) {
      D.notSaved(e); // a refusal already said why (handleWriteError); a lost save says «النت» once
      return false;
    }
    if (what && what.k && A.Use) A.Use.hit('plan.' + what.k); // plan.shift / range / pages / extend / gap / replan (others dropped)
    const nid = D.newId();
    D.set(`offs/${nid}`, { by: S.me, kind: 'plan', b: b.id, what, end0: prev.length ? prev[prev.length - 1].due : '', end1: ws.length ? ws[ws.length - 1].due : '', at: U.nowIso() }).catch(() => {});
    undoPlan = Object.assign({ b: b.id, prev, mine: planKey(ws), nid, at: Date.now() }, rng ? { range: prevRange } : {});
    if (A.Remind && A.Remind.reschedule) A.Remind.reschedule();
    U.chime('ok');
    U.toast(`${icon('calendar')}<span>${esc(msg || L('الخطة اتعدّلت', 'Plan changed', 'عُدّلت الخطة'))}</span><button type="button" class="lnk undo" data-act="plan-undo">${L('رجّعها', 'Undo', 'تراجع')}</button>`, 'undo');
    return true;
  };
  V.actions['plan-undo'] = async () => {
    const u = undoPlan;
    undoPlan = null;
    if (!u) return;
    // past its minute: said, never nothing (notes67 bug climb r6)
    if (Date.now() - u.at > 60000) return U.toast(L('فات وقت الرجوع — عدّل الخطة من تاني لو محتاج', 'Too late to undo — change the plan again if you need to', 'فات وقت التراجع — عدّل الخطة مرة أخرى إن احتجت'), 'warn');
    const rows = new Map(); // server copies read below → their rows
    // `d`: the server's copy found as it was (a lost answer): the failed write took this phone's copy back to the
    // change, so the server's book is put on the phone as a synced doc lands (notes67 bug climb r7)
    const undone = (d) => {
      const row = d && rows.get(d);
      if (row && A.P && A.P.landDoc) A.P.landDoc(row);
      D.del(`offs/${u.nid}`).catch(() => {});
      if (A.Remind && A.Remind.reschedule) A.Remind.reschedule();
      if (row) V.render();
      U.toast(L('رجعت زي ما كانت ↩️', 'Back as it was ↩️', 'عادت كما كانت ↩️'));
    };
    // the server's book already as it was (an undo that landed though its answer was lost): that is done
    // (notes67 bug climb r6: it said «الخطة اتعدّلت تاني بعدك» and the news line stayed)
    const asBefore = (d) => !!d && planKey(d.wirds) === planKey(u.prev) && (!('range' in u) || planKey(d.range || null) === planKey(u.range || null));
    const fresh = await serverBook(u.b, rows);
    if (asBefore(fresh)) return undone(fresh);
    // only while the plan is still the one this change made: another planner's edit since then is never undone
    const b = S.books.get(u.b);
    if (!b || planKey(fresh !== undefined ? fresh.wirds : b.wirds) !== u.mine)
      return U.toast(L('الخطة اتعدّلت تاني بعدك، فسيبناها زي ما هي', 'The plan was changed again after you, so it was left as it is', 'عُدّلت الخطة مرة أخرى بعدك، فتُركت كما هي'), 'warn');
    try {
      // a request that never answers is a lost connection too: after ~10 s «جرّب تاني» is offered (the asBefore check
      // makes that retry safe if it lands later) (notes67 bug climb r7)
      const write = D.update(`books/${u.b}`, Object.assign({ wirds: u.prev }, 'range' in u ? { range: u.range } : {}));
      await Promise.race([write, new Promise((res, rej) => setTimeout(() => rej(Object.assign(new Error('no answer'), { code: 'timeout' })), V._undoWait || 10000))]);
    } catch (e) {
      // one toast: the generic «ماتحفظش» goes before the read below, which may take a few seconds (notes67 bug climb r7)
      U.toastDrop((h) => h === D.lostText());
      const back = await serverBook(u.b, rows);
      if (asBefore(back)) return undone(back); // it landed; only the answer was lost
      // a refusal already said why (its own toast): trying again can't work
      if (D.refused(e)) return;
      // not undone: the news line stays and «رجّعها» can be tapped again, with a new minute (the plan check above still
      // guards it) (notes67 bug climb r5, r6)
      u.at = Date.now();
      undoPlan = u;
      U.toastDrop((h) => h === D.lostText()); // and one that came while it read
      return U.toast(
        `${icon('calendar')}<span>${L('ماترجعتش. اتأكد من النت وجرّب تاني', 'Not undone. Check your connection and try again', 'لم يُتراجع عنها. تأكد من اتصالك وحاول مجددًا')}</span><button type="button" class="lnk undo" data-act="plan-undo">${L('جرّب تاني', 'Try again', 'حاول مجددًا')}</button>`,
        'undo',
      );
    }
    undone();
  };

  /* «قسّم الباقي من هنا»: the portions from k to the plan's end split again, by pages a portion or by the day
     to finish on; ids are kept in order (discussions stay), the ones before don't move. */
  V.replanFrom = (ws0, k, o, cfg = G.offCfg()) => {
    const last = ws0.length - 1;
    const F = ws0[k].from, E = ws0[last].to, R = E - F + 1;
    const len = G.wirdLen(ws0[k], cfg);
    const cal = U.diffDays(ws0[k].start, ws0[k].due) + 1;
    const step = (s) => G.wirdEnd(s, len, cal >= 7 ? cal : len, cfg);
    let sizes;
    if (o.by === 'ch' && o.chs && o.chs.length) {
      // each chapter (its part from F to E) in portions of about o.per pages, none crossing a chapter's end;
      // a chapter shorter than half a portion joins the one before it
      sizes = [];
      // a chapter whose next one starts on the same page cuts nothing (that page goes on with the next one)
      const cuts = [...new Set([...o.chs.filter((x) => !x.shared).map((x) => x.to).filter((t) => t >= F && t < E), E])].sort((a, c) => a - c);
      let from = F;
      const parts = [];
      for (const t of cuts) {
        if (t >= from) parts.push(t - from + 1);
        from = t + 1;
      }
      const per = Math.max(1, o.per || 10);
      for (const n of parts) {
        if (sizes.length && n < Math.ceil(per / 2)) {
          sizes[sizes.length - 1] += n;
          continue;
        }
        const m = Math.max(1, Math.round(n / per));
        for (let i = 0; i < m; i++) sizes.push(Math.floor(n / m) + (i < n % m ? 1 : 0));
      }
    } else if (o.by === 'end') {
      // how many portions fit from its start to the day chosen
      let n = 0;
      for (let s = ws0[k].start, i = 0; i < 2000; i++) {
        const due = step(s);
        if (due > o.end) break;
        n++;
        s = G.nextOn(U.addDays(due, 1), cfg);
      }
      n = Math.max(1, Math.min(n, R));
      sizes = Array.from({ length: n }, (_, i) => Math.floor(R / n) + (i < R % n ? 1 : 0));
    } else {
      const per = Math.max(1, Math.min(o.per, R));
      const n = Math.ceil(R / per);
      sizes = Array.from({ length: n }, () => per);
      sizes[n - 1] = R - per * (n - 1);
      // a little left at the end goes on the one before, not a day of its own
      if (n > 1 && sizes[n - 1] <= Math.floor(per / 2)) sizes.splice(n - 2, 2, per + sizes[n - 1]);
    }
    const out = ws0.slice(0, k).map((w) => Object.assign({}, w));
    const ids = new Set(ws0.map((w) => w.id));
    let from = F, s = ws0[k].start;
    sizes.forEach((sz, i) => {
      const keep = ws0[k + i];
      const n = ws0[k].n + i;
      let id = keep ? keep.id : 'w' + n;
      if (!keep) {
        if (ids.has(id)) id = D.newId();
        ids.add(id);
      }
      const due = step(s);
      out.push(Object.assign({ id, n, from, to: from + sz - 1, start: s, due }, i === 0 && ws0[k].fresh ? { fresh: ws0[k].fresh } : {}));
      from += sz;
      s = G.nextOn(U.addDays(due, 1), cfg);
    });
    return out;
  };
  // «يخلص مع آخر الفصل»: its pages sheet with the chapter's last page as its end (the planner picks where the
  // difference goes, as with any change of pages)
  V.actions['wird-chend'] = (a) => {
    const p = portionAt(a);
    if (!p) return V.noRole({ k: 'heavy', b: a.dataset.b, w: a.dataset.w });
    const ch = chapterEndFor(p.b, p.ws, p.k);
    if (ch) V.wirdPages(p.b, p.k, { to: ch.to });
  };
  V.actions['wird-replan'] = (a) => {
    const p = portionAt(a);
    if (!p) return V.noRole({ k: 'heavy', b: a.dataset.b, w: a.dataset.w });
    V.replan(p.b, p.k);
  };
  V.replan = (b, k, preset = {}) => {
    const ws0 = G.wirds(b);
    const last = ws0.length - 1;
    const R = ws0[last].to - ws0[k].from + 1;
    const chs = chaptersOf(b).filter((x) => x.to >= ws0[k].from && x.from <= ws0[last].to);
    const by0 = preset.by || U.store.get('replanBy', 'per');
    const o = { by: by0 === 'end' ? 'end' : by0 === 'ch' && chs.length ? 'ch' : 'per', per: G.typSize(ws0.slice(k)) || 10, end: ws0[last].due, chs };
    const html = () => {
      const ws = V.replanFrom(ws0, k, o, G.bookOffCfg(b));
      const mine = ws.slice(k);
      const sz = mine.map((w) => w.to - w.from + 1);
      const lo = Math.min(...sz), hi = Math.max(...sz);
      return `<p class="muted">${L(`من الورد ${L.num(ws0[k].n)} (ص ${L.num(ws0[k].from)}) لآخر الخطة (ص ${L.num(ws0[last].to)}): ${L.count(R, 'page')}، من ${esc(L.day(ws0[k].start))}.`, `From portion ${ws0[k].n} (p. ${ws0[k].from}) to the plan's end (p. ${ws0[last].to}): ${R} pages, from ${esc(L.day(ws0[k].start))}.`, `من الورد ${L.num(ws0[k].n)} (ص ${L.num(ws0[k].from)}) إلى آخر الخطة (ص ${L.num(ws0[last].to)}): ${L.count(R, 'page')}، من ${esc(L.day(ws0[k].start))}.`)}</p>
        <div class="segs rp-by" role="tablist"><button type="button" class="${o.by === 'per' ? 'on' : ''}" data-by="per">${L('صفحات في اليوم', 'Pages a day', 'صفحات في اليوم')}</button><button type="button" class="${o.by === 'end' ? 'on' : ''}" data-by="end">${L('نخلّص يوم', 'Finish on', 'ننهي يوم')}</button>${chs.length ? `<button type="button" class="${o.by === 'ch' ? 'on' : ''}" data-by="ch">${L('على الفصول', 'By chapter', 'على الفصول')}</button>` : ''}</div>
        ${o.by === 'ch' ? `<p class="muted sm rp-ch">${A.Hd.icon(1)}<span>${L(`ولا ورد يعدّي آخر فصل: ${L.count(chs.length, 'chapter')}، والفصل الطويل بيتقسم أوراد بالحجم ده.`, `No portion runs past a chapter's end: ${chs.length} chapters, a long one split into portions of this size.`, `لا ورد يتخطى آخر فصل: ${L.count(chs.length, 'chapter')}، والفصل الطويل يُقسم أورادًا بهذا الحجم.`)}</span></p>` : ''}
        ${o.by === 'per' || o.by === 'ch'
          ? `<div class="wp-step"><span>${L('كل ورد', 'Each portion', 'كل ورد')}</span><div><button type="button" class="ib round" data-per="-1" ${o.per > 1 ? '' : 'disabled'}>−</button><b>${L.count(o.per, 'page')}</b><button type="button" class="ib round" data-per="1" ${o.per < R ? '' : 'disabled'}>+</button></div></div>`
          : `<label class="wp-step"><span>${L('آخر يوم', 'Last day', 'آخر يوم')}</span><input type="date" id="rp-end" min="${ws0[k].start}" value="${o.end}"></label>`}
        <p class="rp-sum"><b>${L(`${L.count(mine.length, 'wird')}، ${lo === hi ? `كل ورد ${L.count(lo, 'page')}` : `من ${L.num(lo)} لحد ${L.count(hi, 'page')}`}`, `${mine.length} portions, ${lo === hi ? `${lo} pages each` : `${lo}–${hi} pages`}`, `${L.count(mine.length, 'wird')}، ${lo === hi ? `كل ورد ${L.count(lo, 'page')}` : `من ${L.num(lo)} إلى ${L.count(hi, 'page')}`}`)}</b><small>${L(`آخر يوم ${esc(L.day(ws[ws.length - 1].due))}`, `Last day ${esc(L.day(ws[ws.length - 1].due))}`, `آخر يوم ${esc(L.day(ws[ws.length - 1].due))}`)}${ws[ws.length - 1].due !== ws0[last].due ? ` • ${L(`كان ${esc(L.day(ws0[last].due))}`, `was ${esc(L.day(ws0[last].due))}`, `كان ${esc(L.day(ws0[last].due))}`)}` : ''}</small></p>
        <p class="muted sm">${L('الأوراد اللي قبله زي ما هي، وأيام التعويض اللي بعده بتتشال.', 'The portions before it stay; catch-up days after it go.', 'تبقى الأوراد التي قبله كما هي، وتُزال أيام التعويض بعده.')}</p>`;
    };
    V.sheet({
      title: L(`قسّم الأوراد من الورد ${L.num(ws0[k].n)}`, `Re-split from portion ${ws0[k].n}`, `أعد تقسيم الأوراد من الورد ${L.num(ws0[k].n)}`),
      needs: () => V.canPlan(S.books.get(b.id) || b),
      html: `<form id="rp-form" class="wp-form"><div id="rp-body">${html()}</div><div class="row-btns end"><button class="btn big">${icon('check')}${L('احفظ', 'Save')}</button></div></form>`,
      onMount: (body, api) => {
        const redraw = () => (body.querySelector('#rp-body').innerHTML = html());
        body.addEventListener('click', (e) => {
          const by = e.target.closest('[data-by]');
          if (by) {
            o.by = by.dataset.by;
            U.store.set('replanBy', o.by);
            return redraw();
          }
          const pd = e.target.closest('[data-per]');
          if (pd) {
            o.per = U.clamp(o.per + +pd.dataset.per, 1, R);
            redraw();
          }
        });
        body.addEventListener('change', (e) => {
          if (e.target.id !== 'rp-end' || !e.target.value) return;
          o.end = e.target.value < ws0[k].start ? ws0[k].start : e.target.value;
          redraw();
        });
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          const ws = V.replanFrom(ws0, k, o, G.bookOffCfg(b));
          api.close();
          const mine = ws.slice(k);
          await V.savePlan(b, ws, { k: 'replan', n: ws0[k].n, per: o.by !== 'end' ? o.per : 0, ch: o.by === 'ch' ? 1 : 0 }, o.by === 'ch' ? L(`الأوراد من ${L.num(ws0[k].n)} اتقسّمت على الفصول: ${L.count(mine.length, 'wird')}`, `Re-split by chapter from portion ${ws0[k].n}: ${mine.length} portions`, `أُعيد تقسيم الأوراد على الفصول من ${L.num(ws0[k].n)}: ${L.count(mine.length, 'wird')}`) : L(`الأوراد من ${L.num(ws0[k].n)} اتقسّمت: ${L.count(mine.length, 'wird')}`, `Re-split from portion ${ws0[k].n}: ${mine.length} portions`, `أُعيد تقسيم الأوراد من ${L.num(ws0[k].n)}: ${L.count(mine.length, 'wird')}`));
        });
      },
    });
  };
  V.actions['wird-pages'] = (a) => {
    const b = S.books.get(a.dataset.b);
    const k = b ? G.wirds(b).findIndex((x) => x.id === a.dataset.w) : -1;
    if (k >= 0) V.wirdPages(b, k);
  };
  /* A portion's pages, from its sheet or the reader's menu (preset: {to} = end it on that page). */
  V.wirdPages = (b, k, preset = {}) => {
    const ws0 = b ? G.wirds(b) : [];
    if (!ws0[k]) return;
    if (!V.canPlan(b)) return V.noRole({ k: 'heavy', b: b.id, w: ws0[k].id });
    // (the first portion's start is the book's start: «صفحات الكتاب» moves it, so here it stays inside the range)
    const F0 = G.span(b).set ? G.span(b).from : 1;
    // the last portion may grow up to the book's own end (G.span: never into the indexes after it)
    const N = Math.max(ws0[ws0.length - 1].to, G.span(b).set ? G.span(b).to : b.pages || ws0[ws0.length - 1].to);
    const last = ws0.length - 1;
    let from = ws0[k].from, to = ws0[k].to;
    let mode = MODES.includes(U.store.get('boundMode', 'roll')) ? U.store.get('boundMode', 'roll') : 'roll';
    if (preset.to) to = U.clamp(preset.to, from, k < last ? ws0[last].to - 1 : N);
    // the plan as it would be: the start moves with the portion before (it takes the difference), the end as chosen
    const plan = () => {
      let ws = ws0.map((w) => Object.assign({}, w));
      if (from !== ws0[k].from && k > 0) {
        ws[k - 1].to = from - 1;
        ws[k].from = from;
      } else if (k === 0) ws[0].from = from;
      if (to === ws0[k].to) return ws;
      if (k === last) {
        ws[k].to = to;
        return ws;
      }
      const r = V.reflow(ws, k, to, mode, G.bookOffCfg(b));
      return r;
    };
    const fits = (f, t) => {
      const keep = [from, to];
      from = f;
      to = t;
      const ok = f >= Math.min(F0, ws0[0].from) && f <= t && (k === 0 || f - 1 >= ws0[k - 1].from) && (k < last ? !!plan() : t <= N);
      [from, to] = keep;
      return ok;
    };
    const row = (w, old) => {
      const changed = !old || old.from !== w.from || old.to !== w.to;
      return `<li class="${w.n === ws0[k].n ? 'me' : ''}${changed ? ' ch' : ''}"><span class="star8 xs ${w.n === ws0[k].n ? 'gold' : 'faint'}"><b>${L.num(w.n)}</b></span><span>${L('ص', 'p.')} ${L.num(w.from)}–${L.num(w.to)}</span><small>${L.count(w.to - w.from + 1, 'page')}${old && changed ? ` • ${L(`كان ${L.num(old.from)}–${L.num(old.to)}`, `was ${old.from}–${old.to}`, `كان ${L.num(old.from)}–${L.num(old.to)}`)}` : !old ? ` • ${L('جديد', 'new', 'جديد')} • ${esc(L.day(w.start))}` : ''}</small></li>`;
    };
    const stepper = (id, label, val, canDown, canUp) => `<div class="wp-step"><span>${label}</span><div><button type="button" class="ib round" data-step="${id}" data-d="-1" ${canDown ? '' : 'disabled'} aria-label="${L('صفحة أقل', 'One page earlier', 'صفحة أقل')}">−</button><b>${L('ص', 'p.')} ${L.num(val)}</b><button type="button" class="ib round" data-step="${id}" data-d="1" ${canUp ? '' : 'disabled'} aria-label="${L('صفحة أكتر', 'One page later', 'صفحة أكثر')}">+</button></div></div>`;
    const summary = (ws) => {
      if (to === ws0[k].to || k === last) return '';
      const old = new Map(ws0.map((w) => [w.id, w]));
      const after = ws.slice(k + 1);
      if (mode === 'next') return L(`الورد ${L.num(ws0[k + 1].n)} بياخد الفرق، والمواعيد زي ما هي.`, `Portion ${ws0[k + 1].n} takes the difference; dates stay.`, `يأخذ الورد ${L.num(ws0[k + 1].n)} الفرق، وتبقى المواعيد كما هي.`);
      if (mode === 'spread') {
        const sz = after.map((w) => w.to - w.from + 1);
        const lo = Math.min(...sz), hi = Math.max(...sz);
        return L(`الأوراد من ${L.num(after[0].n)} لحد ${L.num(after[after.length - 1].n)} بيتقسم عليهم الفرق: كل ورد ${lo === hi ? L.num(lo) : `${L.num(lo)}–${L.num(hi)}`} صفحة، وآخر يوم زي ما هو.`, `Portions ${after[0].n}–${after[after.length - 1].n} share the difference: ${lo === hi ? lo : `${lo}–${hi}`} pages each; the last day stays.`, `تتقاسم الأوراد من ${L.num(after[0].n)} إلى ${L.num(after[after.length - 1].n)} الفرق: كل ورد ${lo === hi ? L.num(lo) : `${L.num(lo)}–${L.num(hi)}`} صفحة، ويبقى آخر يوم كما هو.`);
      }
      const added = ws.filter((w) => !old.has(w.id));
      const gone = ws0.filter((w) => !ws.some((x) => x.id === w.id));
      const lastNow = ws[ws.length - 1], lastOld = old.get(lastNow.id);
      const toppedUp = !added.length && !gone.length && lastOld && lastNow.to - lastNow.from > lastOld.to - lastOld.from;
      const end0 = ws0[last].due, end1 = ws[ws.length - 1].due;
      return [
        L('الأوراد اللي بعده بتترحّل بنفس أحجامها.', 'The portions after it move along, same sizes.', 'تتأخر الأوراد التي بعده بأحجامها نفسها.'),
        added.length ? L(`وفي الآخر ${added.length > 1 ? `${L.count(added.length, 'wird')} جداد` : 'ورد جديد'}، والكتاب هيخلص ${esc(L.day(end1))} بدل ${esc(L.day(end0))}.`, `${added.length > 1 ? `${added.length} new portions` : 'A new portion'} at the end; the book ends ${esc(L.day(end1))} instead of ${esc(L.day(end0))}.`, `وفي النهاية ${added.length > 1 ? `${L.count(added.length, 'wird')} جديدة` : 'ورد جديد'}، وينتهي الكتاب ${esc(L.day(end1))} بدل ${esc(L.day(end0))}.`) : '',
        toppedUp ? L(`والزيادة اتضافت على آخر ورد (الورد ${L.num(lastNow.n)})، والمواعيد زي ما هي.`, `The extra pages go on the last portion (portion ${lastNow.n}); dates stay.`, `وتُضاف الزيادة إلى آخر ورد (الورد ${L.num(lastNow.n)})، وتبقى المواعيد كما هي.`) : '',
        gone.length ? L(`وآخر ${gone.length > 1 ? L.count(gone.length, 'wird') : 'ورد'} هيتشال، والكتاب هيخلص ${esc(L.day(end1))}.`, `The last ${gone.length > 1 ? `${gone.length} portions go` : 'portion goes'}; the book ends ${esc(L.day(end1))}.`, `ويُحذف آخر ${gone.length > 1 ? L.count(gone.length, 'wird') : 'ورد'}، وينتهي الكتاب ${esc(L.day(end1))}.`) : '',
      ].filter(Boolean).join(' ');
    };
    const html = () => {
      const ws = plan() || ws0;
      const old = new Map(ws0.map((w) => [w.id, w]));
      const show = new Set([k - 1, k, k + 1].filter((i) => i >= 0 && i < ws.length));
      if (to !== ws0[k].to && mode !== 'next') for (let i = Math.max(k + 2, ws.length - 2); i < ws.length; i++) show.add(i); // the end of the plan too
      if (mode === 'roll') ws.forEach((w, i) => !old.has(w.id) && show.add(i));
      const idx = [...show].sort((x, y) => x - y);
      let list = '';
      idx.forEach((i, j) => {
        if (j && i - idx[j - 1] > 1) list += `<li class="gap">⋯</li>`;
        list += row(ws[i], old.get(ws[i].id));
      });
      const gone = mode === 'roll' ? ws0.filter((w) => !ws.some((x) => x.id === w.id)) : [];
      list += gone.map((w) => `<li class="ch gone"><span class="star8 xs faint"><b>${L.num(w.n)}</b></span><span>${L('ص', 'p.')} ${L.num(w.from)}–${L.num(w.to)}</span><small>${L('هيتشال', 'goes', 'سيُحذف')}</small></li>`).join('');
      const endMoved = to !== ws0[k].to && k < last;
      return `${stepper('from', L('بيبدأ من', 'Starts at', 'يبدأ من'), from, fits(from - 1, to), fits(from + 1, to))}
        ${stepper('to', L('بيخلص عند', 'Ends at', 'ينتهي عند'), to, fits(from, to - 1), fits(from, to + 1))}
        ${k < last ? `<div class="wp-modes" role="radiogroup" aria-label="${L('الفرق يروح فين؟', 'Where does the difference go?', 'أين يذهب الفرق؟')}"><span>${L('الفرق يروح فين؟', 'Where does the difference go?', 'أين يذهب الفرق؟')}</span>${[
          ['roll', L('رحّل الباقي، والزيادة في الآخر', 'Move the rest along; extra pages at the end', 'أخّر الباقي، والزيادة في النهاية')],
          ['next', L('الورد اللي بعده بس', 'Only the next portion', 'الورد التالي فقط')],
          ['spread', L('وزّعه على الأوراد اللي جاية', 'Share it over the coming portions', 'وزّعه على الأوراد القادمة')],
        ].map(([m, t]) => `<button type="button" class="wp-mode${mode === m ? ' on' : ''}" data-mode="${m}" role="radio" aria-checked="${mode === m}"><i></i><span>${t}</span></button>`).join('')}</div>` : ''}
        <ol class="pv-list wp-list">${list}</ol>
        ${endMoved ? `<p class="muted sm wp-sum">${summary(ws)}</p>` : k > 0 && from !== ws0[k].from ? `<p class="muted sm wp-sum">${L(`الورد ${L.num(ws0[k - 1].n)} بياخد الفرق.`, `Portion ${ws0[k - 1].n} takes the difference.`, `يأخذ الورد ${L.num(ws0[k - 1].n)} الفرق.`)}</p>` : ''}`;
    };
    V.sheet({
      title: L(`صفحات الورد ${L.num(ws0[k].n)}`, `Pages of portion ${ws0[k].n}`),
      needs: () => V.canPlan(S.books.get(b.id) || b),
      html: `<form id="wp-form" class="wp-form"><div id="wp-body">${html()}</div>
        <div class="row-btns end"><button class="btn big">${icon('check')}${L('احفظ', 'Save')}</button></div></form>`,
      onMount: (body, api) => {
        const redraw = () => (body.querySelector('#wp-body').innerHTML = html());
        body.addEventListener('click', (e) => {
          const m = e.target.closest('[data-mode]');
          if (m) {
            mode = m.dataset.mode;
            U.store.set('boundMode', mode);
            // the other way may not fit this end: step back until it does
            while (to !== ws0[k].to && !fits(from, to)) to += to > ws0[k].to ? -1 : 1;
            return redraw();
          }
          const st = e.target.closest('[data-step]');
          if (!st) return;
          const d = +st.dataset.d;
          if (st.dataset.step === 'to' && fits(from, to + d)) to += d;
          if (st.dataset.step === 'from' && fits(from + d, to)) from += d;
          redraw();
        });
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          const ws = plan();
          api.close();
          if (!ws || (ws.length === ws0.length && ws.every((w, i) => w.from === ws0[i].from && w.to === ws0[i].to))) return;
          const saved = await V.savePlan(b, ws, { k: 'pages', n: ws0[k].n, mode }, L(`الورد ${L.num(ws[k].n)} بقى ص ${L.num(ws[k].from)}–${L.num(ws[k].to)}`, `Portion ${ws[k].n} is now p. ${ws[k].from}–${ws[k].to}`, `أصبح الورد ${L.num(ws[k].n)} ص ${L.num(ws[k].from)}–${L.num(ws[k].to)}`));
          if (saved && preset.onSaved) preset.onSaved();
        });
      },
    });
  };
  V.actions.plan = (a) => V.planWizard(a.dataset.b);
  V.actions['add-book'] = () => (A.Use && A.Use.hit('bk.add'), V.addBook());

  // «لغة الكتاب»: a two-part segment «عربي | English» (each name in its own script); the choice is mirrored into a
  // hidden #<id> so the forms read `ar` / `en` from the same id as before (notes-r4-5)
  const langSeg = (id, lang) => {
    const en = lang === 'en';
    const sp = (v, t, on) => `<label class="sp${on ? ' on' : ''}"><input type="radio" name="${id}-r" value="${v}" ${on ? 'checked' : ''}><span${v === 'en' ? ' dir="ltr" lang="en"' : ' lang="ar"'}>${t}</span></label>`;
    return `<span class="lbl" id="${id}-l">${L('لغة الكتاب', 'Book language', 'لغة الكتاب')}</span>
      <div class="seg bk-lang" role="radiogroup" aria-labelledby="${id}-l">${sp('ar', 'عربي', !en)}${sp('en', 'English', en)}</div><input type="hidden" id="${id}" value="${en ? 'en' : 'ar'}">`;
  };
  const langPick = (root, e) => {
    const r = e.target;
    if (!r.name || !r.closest || !r.closest('.bk-lang')) return false;
    const seg = r.closest('.bk-lang');
    seg.querySelectorAll('.sp').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
    const h = root.querySelector('#' + r.name.replace(/-r$/, ''));
    if (h) h.value = r.value;
    return true;
  };

  V.editBook = (id) => {
    const b = S.books.get(id);
    if (!b) return;
    // notes63 B1-1: the status (and so «خلّصناه») is the planners' (owner, admins, the adder); the server refuses it from
    // anyone else, so a plain member's sheet has the title, author, language and cover only
    const canSt = V.canPlan(b);
    V.sheet({
      title: L('بيانات الكتاب', 'Book details'),
      html: `<form class="form" id="eb-form">
        ${A.B ? A.B.coverField('eb-cover', b.cover, b.title, { short: true }) : ''}
        <label for="eb-title">${L('اسم الكتاب', 'Title')}</label><input id="eb-title" required maxlength="140" dir="auto" enterkeyhint="done" value="${esc(b.title)}">
        <label for="eb-author">${L('المؤلف', 'Author')}</label><input id="eb-author" maxlength="100" dir="auto" enterkeyhint="done" value="${esc(b.author || '')}">
        ${langSeg('eb-lang', b.lang)}
        ${/* books-r4-9 (judges): the status is a three-part segment like «لغة الكتاب» above it (it was the area's only
          native select); the hidden #eb-status keeps the value the save reads */ ''}${canSt ? `<span class="lbl" id="eb-status-l">${L('الحالة', 'Status')}</span>
        <div class="seg bk-lang bk-st" role="radiogroup" aria-labelledby="eb-status-l">${['reading', 'planned', 'done'].map((s) => `<label class="sp${(b.status || 'reading') === s ? ' on' : ''}"><input type="radio" name="eb-status-r" value="${s}" ${(b.status || 'reading') === s ? 'checked' : ''}><span>${{ reading: L('بنقرأه', 'Reading', 'نقرؤه'), planned: L('الجاي', 'Up next', 'التالي'), done: L('خلّصناه', 'Finished', 'أنهيناه') }[s]}</span></label>`).join('')}</div><input type="hidden" id="eb-status" value="${esc(b.status || 'reading')}">` : ''}
        <p class="err-t" id="eb-err" hidden></p>
        <div class="row-btns end"><button class="btn">${icon('check')}${L('احفظ', 'Save')}</button></div></form>`,
      onMount: (body, api) => {
        const f = body.querySelector('#eb-form');
        if (A.B) A.B.bindCover(body, 'eb-cover', () => f.querySelector('#eb-title').value);
        f.addEventListener('change', (e) => langPick(f, e));
        f.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (A.B && A.B.coverBusy(body, 'eb-cover')) return U.toast(A.B.coverWaitMsg(), 'warn'); // B8-12
          // Read everything before anything closes, then close only once it is saved.
          const patch = {
            title: f.querySelector('#eb-title').value.replace(/\s+/g, ' ').trim() || b.title,
            author: f.querySelector('#eb-author').value.replace(/\s+/g, ' ').trim(),
            lang: f.querySelector('#eb-lang').value,
          };
          if (canSt) patch.status = f.querySelector('#eb-status').value;
          if (A.B) patch.cover = A.B.coverValue(body, 'eb-cover') || null;
          const btn = f.querySelector('.row-btns button.btn');
          const err = f.querySelector('#eb-err');
          btn.disabled = true;
          err.hidden = true;
          try {
            await D.update(`books/${id}`, patch);
            api.close();
            U.toast(L('اتحفظ ✓', 'Saved ✓', 'تم الحفظ ✓'));
          } catch (x) {
            btn.disabled = false;
            err.textContent = L('ماتحفظش. اتأكد من النت وجرّب تاني.', "Not saved. Check your connection and try again.", 'لم يُحفظ. تأكد من اتصالك وحاول مرة أخرى.');
            err.hidden = false;
          }
        });
      },
    });
  };
  V.actions['edit-book'] = (a) => V.editBook(a.dataset.b);

  V.deleteBook = async (id) => {
    const b = S.books.get(id);
    if (!b) return false;
    if (!V.canPlan(b)) return V.noRole(); // the server lets only the adder, the owner and admins remove it
    const np = A.Pics ? A.Pics.of(id).length : 0;
    const picsT = np ? ' ' + L(`و${L.count(np, 'picture')} بتوعه هيتمسحوا كمان.`, `Its ${L.count(np, 'picture')} will be deleted too.`, `وستُحذف ${L.count(np, 'picture')} الخاصة به أيضًا.`) : '';
    if (!(await V.confirm(L(`هتشيل «${esc(b.title)}» من الحلقة. الملاحظات والمجلس هيختفوا معاه، بس النقاط اللي الكل كسبها بتفضل.`, `Remove “${esc(b.title)}” from the circle? Its notes and Majlis will disappear with it; the XP everyone earned stays.`, `ستزيل «${esc(b.title)}» من الحلقة، وستختفي معه الملاحظات والمجلس، أما النقاط التي كسبها الجميع فتبقى.`) + picsT, L('امسح', 'Remove', 'احذف'), true))) return;
    if (A.R.isOpen() && A.R.bookId() === id) A.R.close(true);
    // the pictures and their files first, while the book is still there (its adder may then delete everyone's)
    // if they can't all go, the book stays (else its pictures would linger with no way to reach them)
    if (A.Pics) {
      try {
        await A.Pics.dropBook(id);
      } catch (e) {
        console.warn('book pictures', e);
        U.toast(L('مقدرتش أمسح صور الكتاب دلوقتي، فالكتاب لسه موجود. اتأكد من النت وجرّب تاني.', "Couldn't delete the book's pictures right now, so the book is still here. Check your connection and try again.", 'تعذّر حذف صور الكتاب الآن، لذا ما زال الكتاب موجودًا. تأكد من اتصالك وحاول مرة أخرى.'), 'warn');
        return false;
      }
    }
    // `gone/<id>` keeps the XP earned on it. It goes first (a book removed without it would take that XP away),
    // and is taken back when the book can't be removed (refused, or the connection dropped): a live book never
    // keeps a `gone` copy (walks-b N1)
    const gone = `gone/${id}`;
    try {
      await D.set(gone, { title: b.title || '', wirds: b.wirds || [], at: U.nowIso() });
    } catch (e) {
      return false; // D.set said why
    }
    try {
      await D.del(`books/${id}`);
    } catch (e) {
      D.del(gone).catch(() => {});
      return false;
    }
    if (S.assets) for (const p of b.parts || []) if (String(p.id).startsWith(((A.CIRCLE || {}).id || '') + '/')) S.assets.delete(p.id).catch(() => {}); // a book kept from a circle I left: its file is that circle's
    D.cacheDel(['lb:' + id, ...(b.parts || []).map((p) => 'a:' + p.id)]); // and this phone's copies of its file
    V.go('books');
  };

  /* notes63 B1-2: the circle details sheet (owner and admins): «ملفات الكتب: ١٢٠ من ٤٠٠ ميجا» over its bar, as the
     pictures' line above it (pics.js usageHtml/usageFill); only from a database that has the cap (book_files_usage). */
  V.bookFilesHtml = () =>
    S.assets ? `<div class="ec-pics ec-books" id="ec-books" hidden><span class="ecp-t">${icon('file')}<span>${L('ملفات الكتب في الحلقة', "The circle's book files", 'ملفات الكتب في الحلقة')}</span></span><small class="muted ecp-u">…</small></div>` : '';
  V.bookFilesFill = async (root) => {
    const box = root && root.querySelector('#ec-books');
    if (!box) return;
    try {
      const u = ((await S.assets.list()) || {}).usage;
      if (!u || !u.cap) return;
      const mb = (x) => L.num(Math.round(x / 1048576));
      // under 1 MB in كيلو: a rounded «٠» reads as a dot («• من ٤٠٠ ميجا»)
      const small = u.bytes < 1048576;
      const kb = Math.max(1, Math.round(u.bytes / 1024));
      const n = `<b class="ecp-n">${small ? L(`${L.num(kb)} كيلو`, `${kb} KB`, `${L.num(kb)} كيلوبايت`) : mb(u.bytes)}</b>`;
      const said = u.bytes > 0
        ? L(`${n} من ${mb(u.maxBytes)} ميجا`, `${small ? n : `${n} MB`} of ${Math.round(u.maxBytes / 1048576)} MB used`, `${n} من ${mb(u.maxBytes)} ميغابايت`)
        : L(`لسه فاضية: ${mb(u.maxBytes)} ميجا`, `Empty so far: ${Math.round(u.maxBytes / 1048576)} MB`, `فارغة حتى الآن: ${mb(u.maxBytes)} ميغابايت`);
      box.querySelector('.ecp-u').innerHTML = `<span>${said}</span>${V.bar(u.bytes / u.maxBytes, u.bytes / u.maxBytes > 0.85 ? 'rubric' : 'lapis')}`;
      box.hidden = false;
    } catch (e) {}
  };

  /* ---------- a book's PDF: its facts and its upload (the add sheet, and since notes63 B13-1 a suggestion) ---------- */
  /* 'ar' or 'en' from the text of the first pages; null for scanned books without a text layer. */
  async function scriptOf(pdf, N) {
    let ar = 0, la = 0;
    for (let p = 1; p <= Math.min(N, 8) && ar + la < 3000; p++) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      for (const it of tc.items) {
        const str = it.str || '';
        ar += (str.match(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
        la += (str.match(/[A-Za-z]/g) || []).length;
      }
      page.cleanup();
    }
    if (ar + la < 80) return null;
    return la > ar * 3 ? 'en' : 'ar';
  }
  async function coverOf(page) {
    const vp1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 300 / vp1.width });
    const c = document.createElement('canvas');
    c.width = Math.round(vp.width);
    c.height = Math.round(vp.height);
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    let url = c.toDataURL('image/jpeg', 0.75);
    if (url.length > 70000) url = c.toDataURL('image/jpeg', 0.5);
    c.width = 0;
    return url.length > 90000 ? null : url;
  }
  /* What a book doc needs from its PDF: every page's size (`same` when they all match), the first page as a cover,
     the fingerprint, the outline and the script. onProg(p) every 25 pages. */
  async function pdfFacts(pdf, onProg) {
    const N = pdf.numPages;
    const sizes = [];
    let cover = null;
    for (let p = 1; p <= N; p++) {
      const page = await pdf.getPage(p);
      const vp = page.getViewport({ scale: 1 });
      sizes.push([Math.round(vp.width), Math.round(vp.height)]);
      if (p === 1) cover = await coverOf(page);
      page.cleanup();
      if (p % 25 === 0 && onProg) onProg(p);
    }
    const fp = (pdf.fingerprints && pdf.fingerprints[0]) || '';
    let toc = [];
    let script = null;
    try {
      toc = await A.R.outlineOf(pdf);
    } catch (e) {}
    try {
      script = await scriptOf(pdf, N);
    } catch (e) {}
    const same = sizes.every((s) => s[0] === sizes[0][0] && s[1] === sizes[0][1]);
    return { N, sizes, cover, fp, toc, script, same };
  }
  V.pdfFacts = pdfFacts;
  /* A book's PDF up in parts of ≤ 20 MB (split by itself when bigger) → [{id, from, to, bytes}]; each part is kept on
     this phone too (`a:<id>`). o: {priv, dir (a suggestion's folder, B13-1), onProg(kind 'up' | 'split', f, label), b (a private book already here: its file goes to its circle)}. */
  V.uploadBookParts = async (buf, N, o = {}) => {
    const prog = o.onProg || (() => {});
    const one = async (bytes, from, to, label) => {
      prog('up', 0.5, label);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const res = o.priv ? await D.uploadPrivate(blob, o.b) : await S.assets.upload(blob, Object.assign({ type: 'application/pdf' }, o.dir ? { dir: o.dir } : {}));
      await U.cache.put('a:' + res.id, bytes instanceof ArrayBuffer ? bytes : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      return { id: res.id, from, to, bytes: res.sizeBytes || bytes.byteLength };
    };
    if (buf.byteLength <= MAXPART) return [await one(buf, 1, N, '')];
    prog('split', 0.1, '');
    let PDFLib;
    try {
      await U.loadScript(U.CDN.pdflib);
      PDFLib = window.PDFLib;
    } catch (e) {
      throw { code: 'split' };
    }
    let src;
    try {
      src = await PDFLib.PDFDocument.load(buf, { ignoreEncryption: true, updateMetadata: false });
    } catch (e) {
      throw { code: 'split' };
    }
    const n = src.getPageCount();
    if (n !== N) throw { code: 'split' };
    let per = Math.max(1, Math.floor(n * (16.5e6 / buf.byteLength)));
    const parts = [];
    let start = 0;
    try {
      while (start < n) {
        let cnt = Math.min(per, n - start);
        let bytes;
        for (;;) {
          const doc = await PDFLib.PDFDocument.create();
          const idx = Array.from({ length: cnt }, (_, i) => start + i);
          const pages = await doc.copyPages(src, idx);
          pages.forEach((p) => doc.addPage(p));
          bytes = await doc.save();
          if (bytes.byteLength <= MAXPART || cnt === 1) break;
          cnt = Math.max(1, Math.floor(cnt * (MAXPART / bytes.byteLength) * 0.92));
        }
        if (bytes.byteLength > MAXPART) throw { code: 'too_large' };
        const label = L(`الجزء ${L.num(parts.length + 1)} • ص ${L.num(start + 1)}–${L.num(start + cnt)}`, `Part ${parts.length + 1} • p. ${start + 1}–${start + cnt}`);
        parts.push(await one(bytes, start + 1, start + cnt, label));
        prog('up', (start + cnt) / n, label);
        start += cnt;
        per = cnt;
      }
    } catch (e) {
      if (o.dir) for (const p of parts) S.assets.delete(p.id).catch(() => {}); // a suggestion's parts: nothing left behind
      throw e;
    }
    return parts;
  };

  /* ---------- add a book (upload, split, plan) ---------- */
  /* One path for both: a circle book (uploaded for everyone, then a reading plan), or a private one
     («مكتبتي الخاصة»: uploaded to my own folder, details in my private tree, no plan). */
  // a plain member's add is a suggestion (notes63 B1-7); with an accepted suggestion of theirs (pre.proposal) it uploads
  V.addBook = (pre = {}) => (V.canAddBook() || pre.proposal ? bookUploader(pre, false) : V.propose(pre));
  V.addPrivateBook = (pre = {}) => bookUploader(pre, true);
  /* «ليا لوحدي» (share-in's words) on top of the sheets «＋» opens: the circle's add, the suggestion, my shelf's
     form (notes73 r6: a book for myself was only behind the folded tile and ⋯). */
  V.mineRow = () => `<button type="button" class="ab-paper ab-mine-row" data-act="add-mine">
      <span class="ab-paper-ic" aria-hidden="true">${icon('lock')}</span>
      <span class="ab-paper-t"><b>${L('ليا لوحدي', 'Just for me', 'لي وحدي')}</b><small>${L('PDF أو كتاب ورقي', 'A PDF or a paper book', 'PDF أو كتاب ورقي')}</small></span>${icon('fwd', 'flip-rtl')}</button>`;
  V.actions['add-mine'] = () => {
    if (A.Use) A.Use.hit('my.add');
    while (V.sheets.length) V.sheets[V.sheets.length - 1].close();
    V.addPrivateBook();
  };
  function bookUploader(pre, priv) {
    let file = null, info = null, cloud = false; // cloud: a private book also kept on the server (off by default)
    // notes64 B: what the picked search result says about the book (A.BI.fromResult), saved with it as `info`; `pickN`
    // drops an Open Library description that comes after a newer pick
    // pickedFor: the title and author the pick wrote (folded); retyped to another book at save time → no `info`
    let picked = null, pickN = 0, pickedFor = null;
    const fold = (s) => (V._arNorm ? V._arNorm(s || '') : String(s || '').toLowerCase()).replace(/\s+/g, '');
    // notes63 B1-2: a circle book's file goes up from the owner and admins, or with an accepted suggestion (the server's
    // books_can_upload); anyone else would be refused after choosing it
    const canUpload = priv ? !!(S.assets && D.canUploadPrivate()) : !!S.assets && (S.isOwner || S.canEdit || !!pre.proposal);
    let circleUpload = canUpload; // keep the choice if saving fails and the form returns
    let room = null; // the circle's book PDFs and their cap ({bytes, maxBytes}), once known
    let mineBuf = null; // B1-10: the file of the private book a suggestion came from, when it is on this phone
    const api = V.sheet({
      title: priv ? `${icon('lock')} ${L('ضيف كتاب ليك لوحدك', 'Add a book just for you', 'أضف كتابًا لك وحدك')}` : L('ضيف كتاب للحلقة', 'Add a book to the circle', 'أضف كتابًا إلى الحلقة'),
      wide: true,
      html: `<div id="ab-step">${pickHtml()}</div>`,
      onMount: (body) => {
        if (!priv && S.assets && S.assets.list)
          S.assets.list().then((r) => {
            const u = r && r.usage;
            if (u && u.cap) room = u;
            const el = body.querySelector('#ab-usage');
            if (!u || !u.maxBytes || !el) return;
            // behind a file icon in the same column as the line above (shelf-r3-15), the free room alone: «١ جيجا فاضية»
            // («مساحة الحلقة:» repeated the sheet's title, shelf-r6-4). The bar only from 5% used, with the same words
            // as its fill («٣٠٠ من ١٬٠٢٤ ميجا»); under that it was a stray nub at the start of an empty track
            const share = u.bytes / u.maxBytes;
            const mbUsed = Math.round(u.bytes / 1048576), mbMax = Math.round(u.maxBytes / 1048576);
            const mbFree = Math.max(0, mbMax - mbUsed);
            const gb = mbFree >= 1000 ? +(mbFree / 1024).toFixed(1) : 0;
            const free = gb ? L(`${L.num(gb)} جيجا`, `${gb} GB`, `${L.num(gb)} غيغابايت`) : L(`${L.num(mbFree)} ميجا`, `${mbFree} MB`, `${L.num(mbFree)} ميغابايت`);
            const used = L.of(mbUsed, mbMax);
            // «فاضل للحلقة ١ جيجا»: whose room and that it is what's left («١ جيجا فاضية» had no subject, shelf-r7-9)
            const words = share >= 0.05 ? L(`${used} ميجا`, `${mbUsed} of ${mbMax} MB used`, `${used} ميغابايت`)
              : L(`فاضل للحلقة ${free}`, `${free} left for the circle`, `بقي للحلقة ${free}`);
            el.innerHTML = `${icon('file')}<span class="ab-use-c"><span class="ab-use">${words}</span>${share >= 0.05 ? V.bar(share, share > 0.85 ? 'rubric' : 'lapis') : ''}</span>`;
          }).catch(() => {});
        body.addEventListener('change', async (e) => {
          if (e.target.id === 'ab-cloud') {
            cloud = e.target.checked;
            const w = body.querySelector('#ab-where');
            if (w) w.textContent = whereNote();
            return;
          }
          // «هنبدأه إمتى؟ دلوقتي / بعدين»: the choice changed but the tiles kept «دلوقتي» lit (owner, 2026-12-01)
          if (e.target.name === 'ab-status') {
            body.querySelectorAll('.ab-when .sp').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
            return;
          }
          if (langPick(body, e)) return;
          if (e.target.id !== 'ab-file' || !e.target.files[0]) return;
          file = e.target.files[0];
          again = false;
          await analyze();
        });
        // B1-10: the private book this suggestion came from, when its file is on this phone (kept, or its one part cached)
        if (!priv && pre.my) {
          const mine = S.myBooks && S.myBooks.get(pre.my);
          const parts = (mine && mine.parts) || [];
          const keys = ['lb:' + pre.my].concat(parts.length === 1 ? ['a:' + parts[0].id] : []);
          (async () => {
            for (const k of keys) {
              const buf = await U.cache.get(k).catch(() => null);
              if (buf) return buf;
            }
            return null;
          })().then((buf) => {
            if (!buf) return;
            mineBuf = buf;
            const btn = body.querySelector('[data-ab-mine]');
            if (btn) btn.hidden = false;
          });
          body.addEventListener('click', async (e) => {
            if (!mineBuf || !e.target.closest('[data-ab-mine]')) return;
            file = new File([mineBuf], `${cleanFileName((mine && mine.title) || pre.title || 'book')}.pdf`, { type: 'application/pdf' });
            await analyze();
          });
        }
        // notes67 K: «كتاب ورقي (من غير ملف)» beside the PDF picker: its own form (paper.js)
        if (priv && A.Paper)
          body.addEventListener('click', (e) => {
            if (!e.target.closest('[data-ab-paper]')) return;
            step(A.Paper.formHtml());
            A.Paper.bindForm(api);
            const t = body.querySelector('#pb-title');
            if (t) t.focus();
          });
        body.addEventListener('dragover', (e) => {
          if (e.target.closest('.drop')) {
            e.preventDefault();
            e.target.closest('.drop').classList.add('over');
          }
        });
        body.addEventListener('dragleave', (e) => e.target.closest('.drop') && e.target.closest('.drop').classList.remove('over'));
        body.addEventListener('drop', async (e) => {
          if (!e.target.closest('.drop')) return;
          e.preventDefault();
          const f = e.dataTransfer.files[0];
          if (f) {
            file = f;
            await analyze();
          }
        });
        body.addEventListener('submit', async (e) => {
          if (e.target.id !== 'ab-form') return;
          e.preventDefault();
          await save();
        });
        // notes73: a PDF shared to the app (sharein.js) comes already chosen: read at once, as a picked file is
        if (pre.file)
          setTimeout(() => {
            file = pre.file;
            analyze();
          }, 0);
      },
    });
    const whereNote = () => (cloud ? L('ونسخة منه على السيرفر.', 'A copy is kept on the server.', 'ونسخة منه على الخادم.') : L('والملف على موبايلك ده بس.', 'The file stays on this phone only.', 'والملف على هاتفك هذا فقط.'));
    // books-r4-6 (judges: sol): the picker and the form's switch say the same thing (a hoisted function: pickHtml runs
    // before this line), the circle downloads it only if
    // it is uploaded
    function upLine() { return L('لو رفعت الملف، كل الحلقة تقدر تنزّله', 'If you upload it, the whole circle can download it', 'إن رفعت الملف، تستطيع الحلقة كلها تنزيله'); }
    function pickHtml() {
      // the box says only «اختار ملف PDF» (dropping a file is offered where a mouse can: .ab-dnd); one line on who
      // sees the book; the 20 MB note waits for a file that big (formHtml)
      return `<label class="drop ab-drop" for="ab-file">${icon('upload')}<b>${L('اختار ملف PDF', 'Choose a PDF file', 'اختر ملف PDF')}</b><span class="ab-dnd">${L('أو اسحبه هنا', 'or drop it here', 'أو اسحبه هنا')}</span><input type="file" id="ab-file" accept="application/pdf,.pdf" hidden></label>
        ${priv && A.Paper ? A.Paper.choice() : ''}
        ${!priv && !pre.proposal && !pre.file ? V.mineRow() : ''}
        ${!priv && pre.my ? `<button type="button" class="pill ab-mine" data-ab-mine${mineBuf ? '' : ' hidden'}>${icon('book')}${L('استخدم الملف اللي عندك', 'Use the file you have', 'استخدم الملف الذي لديك')}</button>` : ''}
        <ul class="hints">
          ${priv ? `<li>${icon('lock')}${L('الملف بيفضل على موبايلك، ومحدش غيرك يشوفه', 'The file stays on your phone, and only you see it', 'يبقى الملف على هاتفك، ولا يراه أحد غيرك')}</li>` : canUpload ? `<li>${icon('users')}${upLine()}</li>` : `<li>${icon('info')}${L('الرفع مش متاح دلوقتي', 'Uploading is unavailable right now', 'الرفع غير متاح الآن')}</li>`}
          <li class="usage" id="ab-usage"></li>
        </ul>`;
    }
    const step = (h) => {
      const el = api.body.querySelector('#ab-step');
      if (el) el.innerHTML = h;
    };
    const progress = (title, f, sub = '') =>
      step(`<div class="ab-prog">${V.star('', 'gold spin')}<b>${title}</b>${V.bar(f, 'gold')}<small>${sub}</small></div>`);

    // the same rule as picking its file again (V.relinkPrivate): the page count, and the PDF's fingerprint or its size
    const ownCopy = (N, fp, bytes) => V.myBooks().find((b) => !b.paper && b.pages === N && ((b.fp && b.fp === fp) || (b.bytes && b.bytes === bytes)));
    let again = false;
    async function haveIt(b, buf) {
      await D.checkLocalBooks([b.id]);
      const p = D.prog(b.id);
      const pct = Math.round(V.myPct(b) * 100);
      const at = p && p.finished ? L('خلّصته ✓', 'Finished ✓', 'أنهيته ✓') : pct ? `${L.num(pct)}${L.isAr() ? '٪' : '%'}` : '';
      step(`<div class="ab-have">${V.cover(b, 'sm')}<span><b class="t-title" dir="auto">${esc(b.title)}</b><small>${L('الكتاب ده عندك', 'You already have this book', 'هذا الكتاب لديك')}${at ? ` • ${at}` : ''}</small></span></div>
        <div class="row-btns foot ab-have-acts"><button type="button" class="btn big full" data-have="open">${icon('play', 'flip-rtl')}${pct && !(p && p.finished) ? L('كمّل فيه', 'Go on with it', 'تابِع فيه') : L('افتحه', 'Open it', 'افتحه')}</button><button type="button" class="lnk" data-have="again">${L('ضيفه كنسخة تانية', 'Add it as another copy', 'أضفه نسخة أخرى')}</button></div>`);
      let busy = false;
      api.body.querySelector('.ab-have-acts').addEventListener('click', async (e) => {
        const x = e.target.closest('[data-have]');
        if (!x || busy) return;
        busy = true;
        if (x.dataset.have === 'again') {
          again = true;
          return analyze();
        }
        // its file was only on another phone: this one is it
        if (fileAway(b)) {
          try {
            await D.putLocalBook(b.id, buf);
          } catch (er) {
            console.warn(er);
            busy = false;
            return U.toast(localErrMsg(er && er.code), 'warn');
          }
        }
        api.close();
        V.render();
        A.R.open(b.id);
      });
    }
    async function analyze() {
      if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) return U.toast(L('اختار ملف PDF', 'Please choose a PDF', 'اختر ملف PDF'), 'warn');
      if (priv && file.size > D.LOCAL_MAX) return step(`${pickHtml()}<p class="err-t">${tooBigMsg()}</p>`);
      progress(L('بقرأ الملف…', 'Reading the file…', 'أقرأ الملف…'), 0.05);
      try {
        const buf = await file.arrayBuffer();
        const pdf = await A.R.openPdf(new Uint8Array(buf.slice(0)));
        const N = pdf.numPages;
        // notes73 r6: a PDF I already have is that book, with its place and notes, not a second copy; in any circle of mine
        // (r8), so the first read of them is waited for, a moment at most
        if (priv && !again && A.P.elseFresh && !A.P.elseFresh() && navigator.onLine !== false) await Promise.race([A.P.refreshElse(), new Promise((r) => setTimeout(r, 4000))]);
        const had = priv && !again && ownCopy(N, (pdf.fingerprints && pdf.fingerprints[0]) || '', buf.byteLength);
        if (had) {
          pdf.destroy().catch(() => {});
          return await haveIt(had, buf);
        }
        let meta = null;
        try { meta = await pdf.getMetadata(); } catch (e) {}
        const { sizes, cover, fp, toc, script, same } = await pdfFacts(pdf, (p) => progress(L('بقيس الصفحات…', 'Measuring pages…', 'أقيس الصفحات…'), p / N, L.of(p, N)));
        info = { cover };
        pdf.destroy().catch(() => {});
        // the file's details without control characters (a NUL there would fail the save, see R.outlineOf)
        const ctl = (x) => String(x || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
        const t = ctl(meta && meta.info && meta.info.Title);
        const au = ctl(meta && meta.info && meta.info.Author);
        const metaTitle = t && t.length > 2 && !/^untitled|microsoft|\.(docx?|indd)/i.test(t) ? t : '';
        let title = pre.title || metaTitle || cleanFileName(file.name);
        let guessAuthor = '';
        // A file named "<title> <author> Copy.pdf" whose outline starts with the title: take the outline's spelling,
        // and what follows it in the name as the author.
        if (!pre.title && !metaTitle && toc[0] && toc[0].p <= 3) {
          const k = toc[0].t.trim();
          const n = arNorm(k).length;
          if (n >= 4 && arNorm(title).startsWith(arNorm(k))) {
            let i = 0, seen = 0;
            while (i < title.length && seen < n) if (arNorm(title[i++])) seen++;
            const rest = title.slice(i).trim().replace(/^[أا]\s*\.?\s*د\s*\.?\s+/, 'أ.د. ').replace(/^د\s*\.\s*/, 'د. ');
            title = k;
            const words = rest.split(/\s+/).filter(Boolean);
            if (words.length >= 2 && words.length <= 7) guessAuthor = rest;
          }
        }
        // Direction: the PDF's own text decides; scanned books (no text) count as Arabic unless the real title is English.
        const lang = script || (U.isArabic(title) || !metaTitle || !/[a-z]/i.test(title) ? 'ar' : 'en');
        const author = pre.author || (JUNK_AUTHOR.test(au.trim()) ? '' : au) || guessAuthor;
        Object.assign(info, { buf, N, sizes: same ? null : sizes, size: sizes[0], fp, title: title.trim(), author: (author || '').trim(), lang, toc });
        // another file: a search pick made for the one before doesn't come with it
        picked = null;
        pickedFor = null;
        pickN++;
        step(formHtml());
        if (A.B)
          A.B.bind(api.body, 'ab-bs', (b) => {
            api.body.querySelector('#ab-title').value = b.title;
            api.body.querySelector('#ab-author').value = b.author;
            if (!A.BI) return;
            const n = ++pickN;
            pickedFor = { t: fold(b.title), a: fold(b.author) };
            picked = A.BI.clean(Object.assign({}, b, { url: b.url || (b.wk ? 'https://openlibrary.org' + b.wk : '') }));
            if (!b.desc && b.wk) A.BI.fromResult(b).then((i) => n === pickN && (picked = A.BI.clean(i))).catch(() => {});
          });
      } catch (e) {
        console.warn(e);
        step(`${pickHtml()}<p class="err-t">${e && e.name === 'PasswordException' ? L('الملف ده عليه كلمة سر. افتحه واحفظه من غيرها وجرّب تاني.', 'This PDF is password protected. Save a copy without a password and try again.', 'هذا الملف محمي بكلمة مرور. احفظ نسخة منه دون كلمة مرور وحاول مرة أخرى.') : L('مش قادر أقرأ الملف ده. اتأكد إنه PDF سليم.', "Couldn't read this file. Make sure it's a valid PDF.", 'تعذّرت قراءة هذا الملف. تأكد أنه ملف PDF سليم.')}</p>`);
      }
    }
    function formHtml() {
      const big = info.buf.byteLength > MAXPART;
      const ar = (info.lang || 'ar') === 'ar';
      // notes-r6-4: the cover (its page count under it) beside the title and author, so the top is one compact row
      // (it was a ~100px row of the cover and a lone «٤٠ صفحة» pill). notes-r7-1: the search comes first, since a
      // pick fills the title and author under it
      return `<form id="ab-form" class="ab-form">
        ${A.B ? A.B.box('ab-bs') : ''}
        <div class="ab-head">
        <div class="ab-cover">${info.cover ? `<span class="cover lg"><img src="${esc(info.cover)}" alt=""></span>` : V.genCover(info.title, info.author, 'lg')}<small>${L.count(info.N, 'page')}${info.buf.byteLength >= 524288 ? ` • ${L(`${L.num(Math.round(info.buf.byteLength / 1048576))} ميجا`, `${Math.round(info.buf.byteLength / 1048576)} MB`)}` : ''}</small></div>
        <div class="form ab-names">
          <label for="ab-title">${L('اسم الكتاب', 'Title')}</label><input id="ab-title" required maxlength="140" dir="auto" value="${esc(info.title)}">
          <label for="ab-author">${L('المؤلف', 'Author')}</label><input id="ab-author" maxlength="100" dir="auto" value="${esc(info.author)}">
        </div></div>
        <div class="form">
          ${big && canUpload && !priv ? `<ul class="hints ab-big"><li>${icon('layers')}${L('أكبر من ٢٠ ميجا: هيتقسّم أجزاء لوحده', 'Over 20 MB: it is split into parts by itself', 'أكبر من ٢٠ ميغابايت: سيُقسَّم إلى أجزاء تلقائيًا')}</li></ul>` : ''}
          ${langSeg('ab-lang', ar ? 'ar' : 'en')}
          ${priv ? `<p class="my-note">${icon('lock')}<span>${privacyNote()} <span id="ab-where">${whereNote()}</span></span></p>
          <label class="my-up"><span class="my-up-t"><b>${L('احفظ نسخة على السيرفر', 'Keep a copy on the server', 'احفظ نسخة على الخادم')}</b><small class="muted">${canUpload ? L('تفتحه من أي جهاز، ومحدش غيرك يفتحه', 'Open it on any device; nobody else can', 'تفتحه من أي جهاز، ولا يفتحه أحد غيرك') : L('مش متاح دلوقتي.', 'Not available right now.', 'غير متاح الآن.')}</small></span><span class="switch"><input type="checkbox" id="ab-cloud" ${!canUpload ? 'disabled' : cloud ? 'checked' : ''}><i></i></span></label>
          <div class="row-btns end pin"><button class="btn big">${icon('lock')}${L('ضيفه ليا أنا بس', 'Add it just for me', 'أضفه لي وحدي')}</button></div>` : `<span class="lbl">${L('هنبدأه إمتى؟', 'When do we start?', 'متى نبدؤه؟')}</span>
          <div class="seg ab-when" role="radiogroup"><label class="sp on"><input type="radio" name="ab-status" value="reading" checked><span>${L('دلوقتي', 'Now', 'الآن')}</span></label><label class="sp"><input type="radio" name="ab-status" value="planned"><span>${L('بعدين', 'Later', 'لاحقًا')}</span></label></div>
          <label class="my-up ab-up"><span class="my-up-t"><b>${L('ارفع الملف للحلقة', 'Upload the file to the circle', 'ارفع الملف إلى الحلقة')}</b><small class="muted">${upLine()}</small></span><span class="switch"><input type="checkbox" id="ab-upload" ${!canUpload ? 'disabled' : circleUpload ? 'checked' : ''}><i></i></span></label>
          <div class="row-btns end pin"><button class="btn big">${icon('check')}${L('ضيف الكتاب', 'Add the book', 'أضف الكتاب')}</button></div>`}
        </div></form>`;
    }
    async function save() {
      const f = api.body;
      // Keep the submitted form (including edits and the chosen start) while progress replaces it.
      const form = f.querySelector('#ab-form');
      const retry = (message = L('ماتحفظش. اتأكد من النت وجرّب تاني.', 'Not saved. Check your connection and try again.', 'لم يُحفظ. تأكد من اتصالك وحاول مرة أخرى.')) => {
        const pin = form.querySelector('.row-btns.pin');
        let error = form.querySelector('.ab-error');
        if (!error) {
          error = document.createElement('p');
          error.className = 'err-t ab-error';
          error.setAttribute('role', 'alert');
          pin.prepend(error);
        }
        error.textContent = message;
        f.querySelector('#ab-step')?.replaceChildren(form);
        pin.scrollIntoView({ block: 'nearest' });
      };
      const title = f.querySelector('#ab-title').value.trim();
      if (!title) return;
      const author = f.querySelector('#ab-author').value.trim();
      const lang = f.querySelector('#ab-lang').value;
      // the pick's details belong to the book it named: a title or author retyped to something else drops them
      // (an author touched up, «… (تحرير)», still names the same book: only one that shares nothing with it drops them)
      const fa = fold(author);
      const otherAuthor = fa && pickedFor && pickedFor.a && !fa.includes(pickedFor.a) && !pickedFor.a.includes(fa);
      if (picked && pickedFor && (fold(title) !== pickedFor.t || otherAuthor)) {
        // and a late Open Library answer for that pick can't bring them back during the upload (fix2 #13)
        picked = null;
        pickedFor = null;
        pickN++;
      }
      // only what belongs to the title and author sent now: the pick as it is now, or its own late answer (same pickN)
      const pickAt = pickN;
      const infoNow = () => (pickN === pickAt && pickedFor && picked && A.BI.has(picked) ? picked : null);
      const status = (f.querySelector('input[name=ab-status]:checked') || {}).value || 'reading';
      if (priv) cloud = !!(f.querySelector('#ab-cloud') || {}).checked;
      else circleUpload = f.querySelector('#ab-upload').checked;
      const upload = canUpload && (priv ? cloud : circleUpload);
      const id = (priv ? 'my-' : '') + U.rid(10);
      let parts = [];
      try {
        // the circle's cap for book PDFs (400 MB, B1-2): said before anything goes up (the server refuses past it)
        if (upload && !priv && room && room.bytes + info.buf.byteLength > room.maxBytes) throw { code: 'quota_or_state' };
        if (upload) parts = await uploadParts();
        else if (priv) {
          progress(L('بحفظ الكتاب على موبايلك…', 'Keeping the book on your phone…', 'أحفظ الكتاب على هاتفك…'), 0.6);
          await D.putLocalBook(id, info.buf);
        } else await U.cache.put('lb:' + id, info.buf);
      } catch (e) {
        console.warn(e);
        const code = e && e.code;
        const msg = priv && !upload ? localErrMsg(code) : uploadErrMsg(code, priv);
        retry(msg);
        return;
      }
      progress(L('بنحفظ الكتاب…', 'Saving the book…', 'نحفظ الكتاب…'), 1);
      if (priv) {
        const mine = { title, author, lang, pages: info.N, size: info.size, parts, bytes: info.buf.byteLength, cover: info.cover || null, addedAt: U.nowIso(), fp: info.fp || '' };
        if (info.sizes) mine.sizes = info.sizes;
        if (info.toc && info.toc.length) mine.toc = info.toc;
        if (infoNow()) mine.info = infoNow();
        try {
          await D.set(D.myBookPath(id), mine);
        } catch (e) {
          for (const p of parts) S.assets.delete(p.id).catch(() => {}); // nothing left behind
          if (!parts.length) D.cacheDel(['lb:' + id]);
          retry();
          return;
        }
        api.close();
        U.chime('ok');
        U.toast(`${icon('lock')} ${parts.length ? L('الكتاب اتضاف ليك لوحدك', 'Added — only you can see it', 'أُضيف الكتاب لك وحدك') : L('الكتاب على موبايلك وليك لوحدك', 'On your phone, just for you', 'الكتاب على هاتفك ولك وحدك')}`);
        if (V.state.route !== 'shelf') V.go('shelf');
        setTimeout(() => A.R.open(id), 300);
        return;
      }
      const doc = { title, author, lang, pages: info.N, size: info.size, parts, bytes: info.buf.byteLength, cover: info.cover || null, addedBy: S.me, addedAt: U.nowIso(), status, wirds: [], fp: info.fp || '' };
      if (pre.proposal) doc.proposal = pre.proposal; // notes63 B1-8: the suggestion it comes from (marked chosen with it)
      if (info.sizes) doc.sizes = info.sizes;
      if (info.toc && info.toc.length) doc.toc = info.toc;
      if (infoNow()) doc.info = infoNow(); // notes64 B: never touches the title, author, pages or plan
      try {
        await D.set(`books/${id}`, doc);
      } catch (e) {
        // like a private book: nothing left behind (the uploaded parts, this phone's copies), and the form comes back
        if (S.assets) for (const p of parts) S.assets.delete(p.id).catch(() => {});
        D.cacheDel(['lb:' + id, ...parts.map((p) => 'a:' + p.id)]);
        retry();
        return;
      }
      if (pre.proposal) D.update(`proposals/${pre.proposal}`, { chosen: id }).catch(() => {});
      api.close();
      U.chime('ok');
      V.go('book-' + id);
      if (status === 'reading') setTimeout(() => V.planWizard(id), 350);
    }
    function uploadParts() {
      return V.uploadBookParts(info.buf, info.N, {
        priv,
        onProg: (k, f, label) => progress(k === 'split' ? L('بقسّم الكتاب أجزاء…', 'Splitting into parts…', 'أقسّم الكتاب إلى أجزاء…') : L('برفع الكتاب…', 'Uploading…', 'أرفع الكتاب…'), f, label),
      });
    }
  }

  /* ---------- reading plan wizard ---------- */
  V.planPortions = (b, st, keep = []) => {
    const sp = G.span(b);
    const limit = D.isPrivate(b.id) ? sp.n : 400;
    const last = keep[keep.length - 1];
    const lo = sp.set ? sp.from : 1, hi = sp.set ? sp.to : b.pages;
    const from = U.clamp(Math.max(st.from | 0, last ? last.to + 1 : lo), lo, hi), to = U.clamp(st.to | 0, from, hi);
    const offc = G.bookOffCfg(b); // private books take only the member's breaks
    const start = G.nextOn(last && st.start <= last.due ? U.addDays(last.due, 1) : st.start, offc); // never on a day off
    const every = Math.max(1, st.every | 0);
    let per = Math.max(1, st.per | 0);
    if (last && last.to >= Math.min(hi, st.to | 0)) return { out: keep.slice(), per }; // nothing left to plan
    // Days off: a portion of a day or a few lasts that many reading days; a week-long one stays a week, and
    // only a dated day off (a holiday) inside it makes it a day longer.
    const span = (s) => G.wirdEnd(s, every, every, offc);
    if (st.mode === 'end') {
      let count = 0;
      for (let s = start, k = 0; s <= st.end && k < limit; k++) {
        const due = span(s);
        if (due > st.end && count) break;
        count++;
        s = G.nextOn(U.addDays(due, 1), offc);
      }
      per = Math.ceil((to - from + 1) / Math.max(1, count));
    }
    const out = keep.slice();
    // a kept portion may already hold 'w' + n («صفحات الكتاب» renumbers and keeps ids): never two with one id
    // (notes67 bug climb; as V.replanFrom)
    const ids = new Set(keep.map((w) => w.id));
    let p = from, i = 0, s = start;
    while (p <= to && i < limit) {
      const a = p, z = Math.min(to, p + per - 1);
      const n = keep.length + i + 1;
      const due = span(s);
      let id = D.isPrivate(b.id) ? 'p' + a + '-' + z : 'w' + n;
      if (ids.has(id)) id = D.newId();
      ids.add(id);
      out.push({ id, n, from: a, to: z, start: s, due });
      s = G.nextOn(U.addDays(due, 1), offc);
      p = z + 1;
      i++;
    }
    return { out, per };
  };
  V.planPreview = (out, keepN, solo = false) => {
    if (!out.length) return '';
    // portions someone finished stay as they are: one locked row on top of the list stands for them all, then only
    // the portions this plan makes (notes-r5-5; was rows 1–3 that don't change and a foot line «🔒 أول ٧ أوراد…»)
    const made = out.slice(keepN);
    const show = keepN ? (made.length > 4 ? [...made.slice(0, 2), null, made[made.length - 1]] : made) : out.length > 5 ? [...out.slice(0, 3), null, out[out.length - 1]] : out;
    // the headline is the day it ends (its Hijri day a quiet span beside it, when shown); the count only in the
    // star; one quiet line with one fact: the time a portion takes, or pages per portion when the form didn't ask
    // for them (notes-r4-3)
    const last = out[out.length - 1];
    const word = L.count(out.length, 'wird').replace(L.num(out.length), '').trim();
    // notes-r6-3: the last row leaves the end day to the headline (it said it twice) and has a finish flag in its
    // place. notes-r7-3: one fact a line: the Hijri day (when shown) alone under the headline; the time a portion
    // takes (or its pages, planning by a date) sits beside the field that sets it (`hint`), not after a «•»
    const hj = !solo && V.showHijri && V.showHijri() && L.hijriShort ? `<small class="pv-hj">${esc(L.hijriShort(last.due))}</small>` : '';
    const keepRow = keepN && !solo
      ? `<li class="pv-keep" role="note" aria-label="${L(`الأوراد لحد ${L.num(keepN)} متعلّم عليها ومش هتتغيّر`, `Portions up to ${keepN} are marked done and stay`, `الأوراد حتى ${L.num(keepN)} عليها علامات ولن تتغيّر`)}"><span class="pv-lk" aria-hidden="true">${icon('lock')}</span><span>${keepN > 1 ? L(`الأوراد ${L.num(1)}–${L.num(keepN)}`, `Portions 1–${keepN}`, `الأوراد ${L.num(1)}–${L.num(keepN)}`) : L('الورد الأول', 'Portion 1', 'الورد الأول')}</span><small>${keepN > 1 ? L('زي ما هم', 'stay as they are', 'كما هي') : L('زي ما هو', 'stays as it is', 'كما هو')}</small><small class="pv-how">${L('تغيّر واحد منهم؟ افتحه ← «عدّل في الخطة»', 'Change one? Open it → “Edit the plan”', 'تغيّر واحدًا منها؟ افتحه ← «عدّل في الخطة»')}</small></li>`
      : '';
    // every row has its pages and its day (notes-r4-2)
    return `<div class="pv-sum"><span class="pv-n">${V.star(L.num(out.length), solo ? 'lapis' : 'gold')}<small>${esc(word)}</small></span><div><b>${solo ? L(`تخلص ${L.dayShort(last.due)}`, `Finish ${L.dayShort(last.due)}`, `تنتهي ${L.dayShort(last.due)}`) : L(`نخلّص ${L.day(last.due)}`, `Done ${L.day(last.due)}`, `ننتهي ${L.day(last.due)}`)}</b>${hj}</div></div>
      <ol class="pv-list">${keepRow}${show.map((w) => (w ? `<li><span class="star8 xs faint"><b>${L.num(w.n)}</b></span><span>${L('ص', 'p.', 'ص')} ${L.num(w.from)}–${L.num(w.to)}</span>${w === last ? `<small class="pv-fin">${w.due !== w.start ? L.day(w.start) + ' → ' : ''}<span role="img" aria-label="${L('آخر ورد', 'Last portion', 'آخر ورد')}">${icon('flag')}</span></small>` : `<small>${L.day(w.start)}${w.due !== w.start ? ' → ' + L.day(w.due) : ''}</small>`}</li>` : '<li class="gap">⋯</li>')).join('')}</ol>`;
  };
  V.planWizard = (id) => {
    const b = S.books.get(id);
    if (!b) return;
    const ws = G.wirds(b);
    // Portions up to the last one anybody marked done stay exactly as they are; a new plan only changes the rest,
    // so done marks, takeaways and discussions never end up on other pages. notes67 M2 (owner): only once the
    // portion's day has gone by — one read early, before its day, can still change (its marks follow the pages,
    // V.reconcileDone).
    const progs = D.bookProgs(id);
    const today = U.today();
    let keepN = 0;
    ws.forEach((w, i) => w.due < today && progs.some((p) => p.done && p.done[w.id]) && (keepN = i + 1));
    const keep = ws.slice(0, keepN);
    // a new plan starts and ends with the book's own pages («صفحات الكتاب», round 37: G.span), and stays inside them
    const sp = G.span(b);
    const st = { from: ws.length ? ws[0].from : sp.from, to: ws.length ? ws[ws.length - 1].to : sp.to, start: ws.length ? ws[0].start : U.today(), every: ws.length ? G.wirdLen(ws[0], G.bookOffCfg(b)) : 1, mode: 'per', per: ws.length ? ws[0].to - ws[0].from + 1 : Math.min(20, sp.n), end: U.addDays(U.today(), 30) };
    const gen = () => V.planPortions(b, st, keep);
    const preview = () => V.planPreview(gen().out, keepN);
    // notes-r7-3: beside «صفحات كل ورد» the time a portion takes; beside «نخلّص يوم» the pages a portion gets
    const hint = () => {
      const { out, per } = gen();
      if (!out.length) return '';
      const t = G.timeText(G.minutesFor(per));
      return st.mode === 'end' ? `${L.count(per, 'page')} ${L('للورد', 'each')}` : L(`حوالي ${t}`, `About ${t}`, `نحو ${t}`);
    };
    // notes-r7-2: the preset the fields match is lit (a chip a tap lit goes dark once a field no longer matches it)
    const lit = () => {
      if (!V.planPresets) return '';
      const keys = (x) => [x.mode, x.every, x.mode === 'per' ? x.per : x.end].join('|');
      const p = V.planPresets(sp.n).find((x) => keys(x.apply(Object.assign({}, st))) === keys(st));
      return p ? p.id : '';
    };
    V.sheet({
      title: L('خطة القراءة', 'Reading plan'),
      wide: true,
      html: `<form id="pl-form" class="plan-form">
        ${V.planPresets ? `<div class="chips pl-presets">${V.planPresets(sp.n).map((p) => `<button type="button" class="chip${p.id === lit() ? ' on' : ''}" data-preset="${p.id}" aria-pressed="${p.id === lit()}">${p.t}</button>`).join('')}</div>` : ''}
        <div class="form grid2">
          <div><label for="pl-from">${L('من صفحة', 'From page')}</label><input id="pl-from" type="number" min="${sp.set ? sp.from : 1}" max="${sp.set ? sp.to : b.pages}" value="${st.from}"></div>
          <div><label for="pl-to">${L('لحد صفحة', 'To page', 'إلى صفحة')}</label><input id="pl-to" type="number" min="${sp.set ? sp.from : 1}" max="${sp.set ? sp.to : b.pages}" value="${st.to}"></div>
          <div><label for="pl-start">${L('نبدأ يوم', 'Start date', 'تاريخ البدء')}</label><input id="pl-start" type="date" value="${st.start}"></div>
          <div><label for="pl-every">${L('كل ورد مدته', 'Each portion lasts', 'مدة كل ورد')}</label><select id="pl-every">${[[1, L('يوم', '1 day')], [2, L('يومين', '2 days', 'يومان')], [3, L('٣ أيام', '3 days')], [7, L('أسبوع', '1 week')], [14, L('أسبوعين', '2 weeks', 'أسبوعان')]].map(([v, t]) => `<option value="${v}" ${st.every === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        </div>
        ${sp.set ? `<p class="muted sm pl-range">${icon('scroll')}<span>${L(`صفحات الكتاب: ص ${L.num(sp.from)}–${L.num(sp.to)}`, `The book's pages: p. ${sp.from}–${sp.to}`, `صفحات الكتاب: ص ${L.num(sp.from)}–${L.num(sp.to)}`)}</span></p>` : ''}
        <div class="seg pl-mode" role="radiogroup"><label class="sp on"><input type="radio" name="pl-mode" value="per" checked><span>${L('بعدد الصفحات', 'By pages', 'حسب عدد الصفحات')}</span></label><label class="sp"><input type="radio" name="pl-mode" value="end"><span>${L('نخلّص في ميعاد', 'By finish date', 'حسب موعد الانتهاء')}</span></label></div>
        <div class="form pl-one"><div id="pl-per-w"><span class="pl-lrow"><label for="pl-per">${L('صفحات كل ورد', 'Pages per portion')}</label><small class="pl-hint" data-pl-hint>${st.mode === 'per' ? hint() : ''}</small></span><input id="pl-per" type="number" min="1" max="${b.pages}" value="${st.per}"></div>
          <div id="pl-end-w" hidden><span class="pl-lrow"><label for="pl-end">${L('نخلّص يوم', 'Finish by', 'تاريخ الانتهاء')}</label><small class="pl-hint" data-pl-hint></small></span><input id="pl-end" type="date" value="${st.end}"></div></div>
        <div class="pv" id="pl-pv">${preview()}</div>
        <div class="row-btns end pin"><button class="btn big">${icon('check')}${L('احفظ الخطة', 'Save plan')}</button></div></form>`,
      onMount: (body, api) => {
        const read = () => {
          st.from = +body.querySelector('#pl-from').value;
          st.to = +body.querySelector('#pl-to').value;
          st.start = body.querySelector('#pl-start').value || U.today();
          st.every = +body.querySelector('#pl-every').value;
          st.per = +body.querySelector('#pl-per').value;
          st.end = body.querySelector('#pl-end').value || st.end;
          st.mode = (body.querySelector('input[name=pl-mode]:checked') || {}).value || 'per';
          body.querySelector('#pl-per-w').hidden = st.mode !== 'per';
          body.querySelector('#pl-end-w').hidden = st.mode !== 'end';
          body.querySelectorAll('.pl-mode .sp').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
          body.querySelector('#pl-pv').innerHTML = preview();
          const h = hint();
          body.querySelectorAll('[data-pl-hint]').forEach((x) => (x.textContent = x.closest('[hidden]') ? '' : h));
          const on = lit();
          body.querySelectorAll('[data-preset]').forEach((x) => {
            x.classList.toggle('on', x.dataset.preset === on);
            x.setAttribute('aria-pressed', String(x.dataset.preset === on));
          });
        };
        body.addEventListener('input', read);
        body.addEventListener('change', read);
        body.addEventListener('click', (e) => {
          const pb = e.target.closest('[data-preset]');
          if (!pb) return;
          read();
          const preset = V.planPresets(sp.n).find((x) => x.id === pb.dataset.preset);
          preset.apply(st);
          body.querySelector('#pl-every').value = String(st.every);
          body.querySelector('#pl-per').value = st.per;
          body.querySelector('#pl-end').value = st.end;
          body.querySelectorAll('input[name=pl-mode]').forEach((r) => (r.checked = r.value === st.mode));
          read();
        });
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          read();
          const { out } = gen();
          if (!out.length) return;
          api.close();
          if (await V.planMoved(id, ws)) return; // built from this phone's copy (notes67 bug climb r4)
          await D.update(`books/${id}`, { wirds: out, status: b.status === 'planned' && st.start <= U.today() ? 'reading' : b.status || 'reading' });
          U.chime('ok');
          U.toast(L(`الخطة جاهزة: ${L.count(out.length, 'wird')}`, `Plan ready: ${out.length} portions`, `الخطة جاهزة: ${L.count(out.length, 'wird', 'nom')}`));
        });
      },
    });
  };

  /* ---------- download ---------- */
  /* V.download(bookId) — a book's PDF; V.download(blob, filename) — any file (a picture's «احفظ في الصور» on the web
     and in older APKs, pics.js). In the APK the file goes to the share sheet (S.downloads.save). */
  V.download = async (id, filename) => {
    if (id instanceof Blob) {
      if (!S.downloads) {
        U.toast(L('التحميل مش متاح في العرض ده', 'Downloads are not available in this view', 'التحميل غير متاح في هذا العرض'), 'warn');
        return false;
      }
      try {
        await S.downloads.save({ filename: filename || 'file', data: id });
        return true;
      } catch (e) {
        if (!(e && (e.code === 'declined' || e.name === 'AbortError' || /cancel/i.test(String(e.message || ''))))) U.toast(L('التحميل ماكملش', 'Download did not complete', 'لم يكتمل التحميل'), 'warn');
        return false;
      }
    }
    const b = id && typeof id === 'object' ? id : D.book(id); // notes63 B13-1: or {title, parts} (a suggestion's file)
    if (!b) return;
    if (!S.downloads) return U.toast(L('التحميل مش متاح في العرض ده', 'Downloads are not available in this view', 'التحميل غير متاح في هذا العرض'), 'warn');
    const parts = b.parts || [];
    if (!parts.length) return U.toast(L('الكتاب ده مش مرفوع', 'This book has no uploaded file', 'هذا الكتاب غير مرفوع'), 'warn');
    const name = (b.title || 'book').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 120) || 'book';
    const save = async (data, filename) => {
      try {
        await S.downloads.save({ filename, data });
      } catch (e) {
        if (e && e.code === 'declined') return;
        U.toast(L('التحميل ماكملش', 'Download did not complete', 'لم يكتمل التحميل'), 'warn');
      }
    };
    const getAll = async (onP) => {
      const bufs = [];
      for (let i = 0; i < parts.length; i++) bufs.push(await A.R.partBytes(parts[i], (f) => onP && onP((i + f) / parts.length)));
      return bufs;
    };
    if (parts.length === 1) {
      U.toast(L('بنجهّز الملف…', 'Preparing the file…', 'نجهّز الملف…'));
      try {
        const [buf] = await getAll();
        await save(new Blob([buf], { type: 'application/pdf' }), name + '.pdf');
      } catch (e) {
        U.toast(L('مقدرتش أجيب الملف. اتأكد من النت.', "Couldn't fetch the file. Check your connection.", 'تعذّر جلب الملف. تأكد من اتصالك.'), 'warn');
      }
      return;
    }
    V.sheet({
      title: L('حمّل الكتاب', 'Download the book'),
      html: `<p class="muted">${L(`الكتاب مترفع ${L.num(parts.length)} أجزاء. ممكن نجمّعهم ملف واحد أو تحمّل كل جزء لوحده.`, `This book is stored in ${parts.length} parts. Merge them into one file, or download each part.`, `الكتاب مرفوع في ${L.num(parts.length)} أجزاء. يمكن دمجها في ملف واحد أو تحميل كل جزء وحده.`)}</p>
        <button class="btn full" data-merge>${icon('layers')}${L('ملف واحد كامل', 'One complete file')}</button><div id="dl-prog"></div>
        <ul class="dl-parts">${parts.map((p, i) => `<li><span>${L(`الجزء ${L.num(i + 1)} • ص ${L.num(p.from)}–${L.num(p.to)}`, `Part ${i + 1} • p. ${p.from}–${p.to}`)}</span><button class="btn ghost sm" data-part="${i}">${icon('download')}</button></li>`).join('')}</ul>`,
      onMount: (body) =>
        body.addEventListener('click', async (e) => {
          const pr = (f) => (body.querySelector('#dl-prog').innerHTML = V.bar(f, 'gold'));
          if (e.target.closest('[data-merge]')) {
            try {
              pr(0.02);
              const bufs = await getAll((f) => pr(f * 0.7));
              await U.loadScript(U.CDN.pdflib);
              const { PDFDocument } = window.PDFLib;
              const out = await PDFDocument.create();
              for (let i = 0; i < bufs.length; i++) {
                const src = await PDFDocument.load(bufs[i], { ignoreEncryption: true });
                const pages = await out.copyPages(src, src.getPageIndices());
                pages.forEach((p) => out.addPage(p));
                pr(0.7 + (0.25 * (i + 1)) / bufs.length);
              }
              const bytes = await out.save();
              pr(1);
              await save(new Blob([bytes], { type: 'application/pdf' }), name + '.pdf');
            } catch (er) {
              console.warn(er);
              U.toast(L('التجميع تقيل على الجهاز ده. حمّل الأجزاء واحد واحد.', 'Merging is too heavy for this device. Download the parts one by one.', 'الدمج ثقيل على هذا الجهاز. حمّل الأجزاء واحدًا تلو الآخر.'), 'warn');
            }
          }
          const pb = e.target.closest('[data-part]');
          if (pb) {
            const i = +pb.dataset.part;
            try {
              const buf = await A.R.partBytes(parts[i]);
              await save(new Blob([buf], { type: 'application/pdf' }), `${name} (${i + 1}).pdf`);
            } catch (er) {
              U.toast(L('مقدرتش أجيب الجزء ده', "Couldn't fetch that part", 'تعذّر جلب هذا الجزء'), 'warn');
            }
          }
        }),
    });
  };

  /* ---------- «مكتبتي الخاصة»: books I read on my own ---------- */
  function privacyNote() {
    return L('ليك لوحدك: محدش يشوفه ولا ملاحظاتك، وصفحاته بتتحسب في سلسلتك.', 'Only yours: nobody sees it or your notes, and its pages count for your streak.', 'لك وحدك: لا يراه أحد ولا ملاحظاتك، وتُحسب صفحاته في سلسلتك.');
  }
  function tooBigMsg() {
    const mb = L.num(Math.round(D.LOCAL_MAX / 1048576));
    return L(`الملف أكبر من ${mb} ميجا. صغّره بأداة ضغط PDF وجرّب تاني.`, `The file is over ${mb} MB. Shrink it with a PDF compressor and try again.`, `الملف أكبر من ${mb} ميغابايت. صغّره بأداة ضغط PDF وحاول مجددًا.`);
  }
  /* Sending the PDF to the server did not work (V.uploadBookParts). */
  function uploadErrMsg(code, priv) {
    return code === 'quota_or_state' && priv ? L('المساحة خلصت. امسح كتاب قديم من كتبك وجرّب تاني.', 'Out of storage. Delete an old book of yours and try again.', 'نفدت المساحة. احذف كتابًا قديمًا من كتبك وحاول مرة أخرى.')
      : code === 'quota_or_state' ? L('مساحة الحلقة خلصت. امسحوا كتاب قديم أو ضيف الكتاب من غير رفع.', 'The circle is out of storage. Remove an old book or add this one without uploading.', 'نفدت مساحة الحلقة. احذفوا كتابًا قديمًا أو أضف الكتاب دون رفع.')
            : code === 'too_large' ? L('صفحة واحدة في الملف أكبر من ٢٠ ميجا. صغّر الملف وجرّب تاني.', 'A single page is over 20 MB. Compress the PDF and try again.', 'إحدى صفحات الملف أكبر من ٢٠ ميغابايت. صغّر حجم الملف وحاول مرة أخرى.')
              : code === 'rate_limited' ? L('رفعنا كتير ورا بعض. استنى دقيقة وجرّب تاني.', 'Too many uploads at once. Wait a minute and try again.', 'عمليات رفع كثيرة متتالية. انتظر دقيقة وحاول مرة أخرى.')
                : code === 'split' ? L('مقدرتش أقسّم الملف ده. صغّره لأقل من ٢٠ ميجا (مثلا بأداة ضغط PDF) أو ضيفه من غير رفع.', "Couldn't split this file. Compress it under 20 MB or add it without uploading.", 'تعذّر تقسيم هذا الملف. صغّره إلى أقل من ٢٠ ميغابايت (بأداة ضغط PDF مثلًا) أو أضفه دون رفع.')
                  : L('الرفع وقف. اتأكد من النت وجرّب تاني.', 'The upload stopped. Check your connection and try again.', 'توقّف الرفع. تأكد من اتصالك وحاول مرة أخرى.');
  }
  /* Keeping the PDF on this device did not work (D.putLocalBook). */
  function localErrMsg(code) {
    return code === 'too_large' ? tooBigMsg()
      : code === 'quota' ? L('مساحة الموبايل مش كفاية للملف ده. فضّي شوية مساحة (أو امسح كتاب قديم من كتبك) وجرّب تاني.', "Your phone doesn't have room for this file. Free up some space (or delete an old book of yours) and try again.", 'لا تكفي مساحة الهاتف لهذا الملف. أفرغ بعض المساحة (أو احذف كتابًا قديمًا من كتبك) وحاول مرة أخرى.')
        : L('الموبايل رفض يحفظ الملف. لو المتصفح في وضع التصفح الخفي جرّب من غيره، أو جرّب تاني.', "The phone wouldn't keep the file. If you're in a private/incognito window, try a normal one, or try again.", 'رفض الهاتف حفظ الملف. إن كنت في نافذة تصفح خفي فجرّب نافذة عادية، أو حاول مرة أخرى.');
  }
  V.myBooks = () => [...S.myBooks.values()].sort((a, b) => String((D.prog(b.id) || {}).updatedAt || b.addedAt).localeCompare(String((D.prog(a.id) || {}).updatedAt || a.addedAt)));
  /* A private book whose PDF only lives on another device (never uploaded, not picked on this one). */
  // a paper book (notes67 K, paper.js) has no file anywhere: never "away"
  const fileAway = (b) => !!b && !b.paper && !(b.parts || []).length && D.localBook(b.id) === false;
  V.myFileAway = fileAway;

  V.addSection('shelf', {
    order: 10,
    render: (ctx) => {
      if (!ctx.mine) return '';
      const list = V.myBooks();
      const unknown = list.filter((b) => !b.paper && !(b.parts || []).length && D.localBook(b.id) === undefined).map((b) => b.id);
      if (unknown.length) D.checkLocalBooks(unknown).then((changed) => changed && V.render());
      // one folded tile «🔒 كتبي لوحدي ⌄» beside the challenge, under the people (shelf-r6-1); a tap
      // unfolds the books, the help line and «＋ ضيف» under it. Open by itself while there are books, until this phone
      // folds it (`shelfMy`).
      const open = myOpen(list.length);
      const name = L('كتب بقراها لوحدي', 'Books I read on my own', 'كتب أقرؤها وحدي');
      const add = D.canWrite() ? `<button class="btn ghost sm my-add" data-act="my-add">${icon('plus')}${L('ضيف كتاب', 'Add a book', 'أضف كتابًا')}</button>` : '';
      return `<section class="mylib${open ? ' open' : ''}" id="mylib" aria-label="${name}">
        <button type="button" class="my-tile" data-act="my-fold" aria-expanded="${open}" aria-controls="my-panel" aria-label="${name}">${icon('lock')}<b><span class="private-full">${L('كتبي لوحدي', 'Private books', 'كتبي وحدي')}</span><span class="private-short">${L('خاص', 'Private', 'خاص')}</span></b>${list.length ? `<small class="cnt">${L.num(list.length)}</small>` : ''}${icon('down', 'my-chev')}</button>
        <div class="my-panel" id="my-panel"${open ? '' : ' hidden'}>
          ${/* ui-text me-r1-8: the help line only while the panel is empty (it opens by itself once there are books, and
               said it on every visit); the add form keeps the full privacy note */ ''}${list.length ? '' : `<div class="my-top"><p>${L('الملف على موبايلك ومحدش في الحلقة بيشوفه. صفحاته بتتحسب في سلسلتك.', 'The file stays on your phone and nobody in the circle sees it. Its pages count for your streak.', 'الملف على هاتفك ولا يراه أحد في الحلقة. وتُحسب صفحاته في سلسلتك.')}</p>${add}</div>`}
          ${list.length ? `<ul class="my-list">${list.map(myTile).join('')}${D.canWrite() ? `<li><button type="button" class="my-add" data-act="my-add" aria-label="${L('ضيف كتاب', 'Add a book', 'أضف كتابًا')}">${icon('plus')}</button></li>` : ''}</ul>` : ''}
        </div>
      </section>`;
    },
  });
  // opened by a tap: for this visit only (it folds again on return, so an empty panel doesn't push the books down);
  // folded by a tap while it has books: kept on this phone (`shelfMy` = '0') until it is opened again
  let myVisitOpen = false;
  const myOpen = (n) => myVisitOpen || (U.store.get('shelfMy', '') !== '0' && n > 0);
  V.actions['my-fold'] = (a) => {
    const open = a.getAttribute('aria-expanded') !== 'true';
    myVisitOpen = open;
    U.store.set('shelfMy', open ? '' : '0');
    V.render(); // in place (V.patch keeps the page's scroll)
  };
  V.after = V.after || [];
  V.after.push((scr) => {
    if (!scr || !scr.querySelector('#mylib')) myVisitOpen = false;
  });
  /* notes73 r7 (owner: «الكتاب بس هنا كغلاف … والتفاصيل بالضغط»): the cover alone, a thin bar on its foot; ✓ when
     finished, ↑ when its file is on another device (its page asks for it). */
  function myTile(b) {
    const p = D.prog(b.id);
    const done = !!(p && p.finished);
    const pct = done ? 1 : V.myPct(b);
    const away = fileAway(b);
    const say = [b.title, b.author, b.paper && A.Paper ? A.Paper.tag() : '', done ? L('خلّصته ✓', 'Finished ✓', 'أنهيته ✓') : `${L.num(Math.round(pct * 100))}${L.isAr() ? '٪' : '%'}`, away ? L('الملف على جهاز تاني', 'The file is on another device', 'الملف على جهاز آخر') : ''].filter(Boolean).join(L.isAr() ? '، ' : ', ');
    return `<li class="my-it${away ? ' away' : ''}${done ? ' done' : ''}" data-b="${esc(b.id)}"><button type="button" class="my-cv" data-go="book-${esc(b.id)}" aria-label="${esc(say)}">${V.cover(b, 'sm')}${done || away ? `<i class="my-mk" aria-hidden="true">${icon(done ? 'check' : 'upload')}</i>` : ''}${V.bar(pct, done ? 'jade' : 'lapis')}</button></li>`;
  }
  V.addMenu('shelf', () => (D.canWrite() ? { ic: 'lock', add: 1, t: L('ضيف كتاب لوحدي', 'Add a book just for me', 'أضف كتابًا لي وحدي'), fn: () => V.addPrivateBook() } : null));
  V.actions['my-add'] = () => (A.Use && A.Use.hit('my.add'), V.addPrivateBook());
  V.actions['my-read'] = (a) => {
    const id = a.dataset.b;
    if (fileAway(S.myBooks.get(id))) {
      // its picker: on the shelf («كتب بقراها لوحدي») or on «اليوم»'s card
      const inp = document.querySelector(`#screen input[data-repick="${CSS.escape(id)}"]`);
      if (inp) return inp.click(); // the file is elsewhere: pick it on this phone first
    }
    A.R.open(id);
  };
  document.addEventListener('change', (e) => {
    const inp = e.target && e.target.closest && e.target.closest('input[data-repick]');
    if (!inp || !inp.files || !inp.files[0]) return;
    const id = inp.dataset.repick, f = inp.files[0];
    inp.value = '';
    V.relinkPrivate(id, f).then((ok) => ok && A.R.open(id));
  });
  /* Pick a private book's PDF again on this device: it must be the same book (same page count, and the PDF's
     fingerprint or byte size as when it was added; a different edition with the same pages is asked about). */
  V.relinkPrivate = async (id, file) => {
    const b = S.myBooks.get(id);
    if (!b || !file) return false;
    if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) return U.toast(L('اختار ملف PDF', 'Please choose a PDF', 'اختر ملف PDF'), 'warn'), false;
    if (file.size > D.LOCAL_MAX) return U.toast(tooBigMsg(), 'warn'), false;
    let buf, n, fp;
    try {
      buf = await file.arrayBuffer();
      const pdf = await A.R.openPdf(new Uint8Array(buf.slice(0)));
      n = pdf.numPages;
      fp = (pdf.fingerprints && pdf.fingerprints[0]) || '';
      pdf.destroy().catch(() => {});
    } catch (e) {
      return U.toast(L('الملف ده مش PDF سليم', "That file isn't a readable PDF", 'هذا الملف ليس PDF سليمًا'), 'warn'), false;
    }
    if (n !== b.pages) return U.toast(L(`الملف ده فيه ${L.count(n, 'page')} و«${esc(b.title)}» فيه ${L.count(b.pages, 'page')}. اختار نفس الملف.`, `That file has ${n} pages but “${esc(b.title)}” has ${b.pages}. Pick the same file.`, `يحتوي هذا الملف على ${L.count(n, 'page')} و«${esc(b.title)}» على ${L.count(b.pages, 'page')}. اختر الملف نفسه.`), 'warn'), false;
    const same = (b.fp && fp && b.fp === fp) || (b.bytes && b.bytes === buf.byteLength);
    if (!same && !(await V.confirm(L('الملف ده فيه نفس عدد الصفحات، بس شكله نسخة تانية من الكتاب. أستخدمه؟ ملاحظاتك ممكن تيجي في مكان مختلف شوية.', 'This file has the same number of pages but looks like a different copy of the book. Use it? Your notes may land slightly off.', 'يحتوي هذا الملف على عدد الصفحات نفسه، لكنه يبدو نسخة أخرى من الكتاب. هل تستخدمه؟ قد تظهر ملاحظاتك في مكان مختلف قليلًا.'), L('أيوه، استخدمه', 'Yes, use it', 'نعم، استخدمه')))) return false;
    try {
      await D.putLocalBook(id, buf);
    } catch (e) {
      console.warn(e);
      return U.toast(localErrMsg(e && e.code), 'warn'), false;
    }
    U.toast(`${icon('check')} ${L('تمام، الكتاب بقى على الموبايل ده', 'Done — the book is on this phone now', 'تمّ، صار الكتاب على هذا الهاتف')}`);
    V.render();
    return true;
  };
  /* «نسخة على السيرفر» for a book added without one (notes73 r6: the switch was only in the add form). */
  V.canCloud = (b) => !!(b && !b.paper && !(b.parts || []).length && !fileAway(b) && S.assets && D.canUploadPrivate());
  V.cloudPrivate = async (id) => {
    const b = S.myBooks.get(id);
    if (!V.canCloud(b)) return;
    let busy = false;
    const ask = (err = '') => `<p class="lead">${L('الكتاب يتحفظ على سيرفر التطبيق، وتفتحه بحسابك من أي موبايل. محدش غيرك يشوفه.', 'The book is saved on the app’s server: open it with your account on any phone. Nobody else sees it.', 'يُحفظ الكتاب على خادم التطبيق، وتفتحه بحسابك من أي هاتف. ولا يراه أحد غيرك.')}</p>${err ? `<p class="err-t" role="alert">${err}</p>` : ''}<div class="row-btns foot"><button type="button" class="btn big full" data-cloud>${icon('upload')}${L('احفظه على السيرفر', 'Save it on the server', 'احفظه على الخادم')}</button></div>`;
    const api = V.sheet({
      title: V.bookHead(b, `<bdi>${esc(b.title)}</bdi>`, L('نسخة على السيرفر', 'A copy on the server', 'نسخة على الخادم')),
      cls: 'my-bk my-cloud-s',
      html: ask(),
      onMount: (body) =>
        body.addEventListener('click', async (e) => {
          if (busy || !e.target.closest('[data-cloud]')) return;
          busy = true;
          const show = (f, sub = '') => (body.innerHTML = `<div class="ab-prog">${V.star('', 'gold spin')}<b>${L('برفع الكتاب…', 'Uploading…', 'أرفع الكتاب…')}</b>${V.bar(f, 'gold')}<small>${sub}</small></div>`);
          show(0.1);
          const sent = [];
          try {
            const buf = await U.cache.get('lb:' + id);
            if (!buf) throw { code: 'nofile' };
            for (const p of await V.uploadBookParts(buf, b.pages, { priv: true, b: id, onProg: (k, f, label) => show(f, label) })) sent.push(p);
            // deleted, or a copy sent from another phone, meanwhile
            const now = S.myBooks.get(id);
            if (!now || (now.parts || []).length) throw { code: 'moved' };
            await D.update(D.myBookPath(id), { parts: sent, bytes: buf.byteLength });
          } catch (x) {
            console.warn('private cloud copy', x);
            for (const p of sent) S.assets.delete(p.id).catch(() => {}); // nothing left behind
            if (sent.length) D.cacheDel(sent.map((p) => 'a:' + p.id));
            busy = false;
            if (x && x.code === 'moved') return api.close();
            body.innerHTML = ask(x && x.code === 'nofile' ? L('الملف مش على الموبايل ده.', "The file isn't on this phone.", 'الملف ليس على هذا الهاتف.') : uploadErrMsg(x && x.code, true));
            return;
          }
          api.close();
          U.chime('ok');
          U.toast(`${icon('check')} ${L('الكتاب اتحفظ على السيرفر', 'The book is on the server', 'حُفظ الكتاب على الخادم')}`);
          V.render();
        }),
    });
  };
  // The head of a sheet about one book: its small cover and title; sub: a quiet second line; name: the sheet's own
  // name in the title's place
  V.bookHead = (b, sub = '', name = '') =>
    `<span class="bkm-t">${V.cover(b, 'xs')}<span dir="auto">${name || esc(b.title)}${sub ? `<small dir="${L.isAr() ? 'rtl' : 'ltr'}">${sub}</small>` : ''}</span></span>`;
  /* My own book's ⋯ (r4, owner: «بقترح تبقى عامودين»): the member menu's grid (`.mem-menu-grid`), tiles two by two,
     delete alone in red at the end. It is on the book's own page (notes73 r7: the shelf shows covers only), so it leaves
     out what the page shows: opening it, «خطتي», «الفهرس», «عن الكتاب», «صوري», the name (✏️) and «ابعت نسخة». */
  V.actions['my-rename'] = (a) => V.renamePrivate(a.dataset.b);
  V.actions['my-menu'] = (a) => {
    const b = S.myBooks.get(a.dataset.b);
    if (!b) return;
    const p = D.prog(b.id);
    const paper = !!(b.paper && A.Paper);
    const items = [];
    if (D.canWrite()) {
      if (!paper && V.rangeSheet && b.pages > 1) items.push({ ic: 'scroll', t: L('صفحات الكتاب', "The book's pages", 'صفحات الكتاب'), fn: () => V.rangeSheet(b) });
      if (V.canCloud(b)) items.push({ ic: 'upload', cls: 'my-cloud', t: L('نسخة على السيرفر', 'Copy on the server', 'نسخة على الخادم'), fn: () => V.cloudPrivate(b.id) });
      else if (!paper && (b.parts || []).length) items.push({ ic: 'check', cls: 'my-cloud', off: 1, t: L('موجود على السيرفر', 'On the server', 'محفوظ على الخادم') }); // notes73 r7
      // B8-4: not once it is on my shelf (put there from here, or the same title and author already there)
      // notes63 B9-11: a copy in «عايز أقرأه» / «بقرأه» / «سبته» still wants it (V.shelvePrivate moves that copy to «قريته»)
      const onShelf = (p && p.shelved) || (V.shelfItems && V.shelfItems(S.me).some((x) => x.status === 'read' && A.Imp.key(x.title, x.author) === A.Imp.key(b.title, b.author)));
      if (p && p.finished && !onShelf) items.push({ ic: 'books', cls: 'my-shelve', t: L('حطه في «قريته»', 'Put it in “Read”', 'ضعه في «قرأته»'), fn: () => V.shelvePrivate(b.id) }); // B12-11: says where, in three words
      // notes63 B12-7: otherwise my copy on the shelf says where it is, and a tap opens it (as on a friend's shelf)
      else {
        const k = A.Imp.key(b.title, b.author);
        const copy = V.shelfItems ? V.shelfItems(S.me).find((x) => !x.virtual && A.Imp.key(x.title, x.author) === k) : null;
        const st = copy && V.SHELF_STATUS && V.SHELF_STATUS[copy.status];
        if (st) items.push({ ic: 'check', cls: 'my-has', t: L(`عندك في «${L(...st)}»`, `On your shelf: ${st[1]}`, `لديك في «${L(...st)}»`), fn: () => V.shelfDetail(S.me, copy) });
      }
    }
    // notes63 B1-10: suggest it to the circle (as a shelf item can): the sheet filled with its title, author and cover;
    // its file, notes and progress stay mine
    if (D.canWrite()) items.push({ ic: 'vote', cls: 'my-sug', t: L('اقترحه على الحلقة', 'Suggest it to the circle', 'اقترحه على الحلقة'), fn: () => V.propose({ title: b.title, author: b.author || '', cover: b.cover || '', my: b.id, pages: b.pages || 0, bytes: b.bytes || 0 }) });
    if (D.canWrite()) items.push({ ic: 'trash', danger: true, t: L('امسح الكتاب', 'Delete the book', 'احذف الكتاب'), fn: () => V.deletePrivate(b.id) });
    const pct = Math.round(V.myPct(b) * 100); // none at ٠, as on Today's card
    const at = p && p.finished ? L('خلّصته ✓', 'Finished ✓', 'أنهيته ✓') : pct ? `${L.num(pct)}${L.isAr() ? '٪' : '%'}` : '';
    const api = V.menu(items, V.bookHead(b, at), 'mem-menu-grid my-bk my-menu no-lead');
    api.el.setAttribute('aria-label', `${L('اختيارات', 'Options', 'خيارات')}: ${b.title}`); // not the made-up cover's words too
  };

  V.renamePrivate = (id) => {
    const b = S.myBooks.get(id);
    if (!b) return;
    V.sheet({
      title: L('اسم الكتاب', 'Book title', 'عنوان الكتاب'),
      html: `<form class="form" id="mr-form">
        <label for="mr-title">${L('اسم الكتاب', 'Title')}</label><input id="mr-title" required maxlength="140" dir="auto" enterkeyhint="done" value="${esc(b.title)}">
        <label for="mr-author">${L('المؤلف', 'Author')}</label><input id="mr-author" maxlength="100" dir="auto" enterkeyhint="done" value="${esc(b.author || '')}">
        ${b.paper && A.Paper ? `<label for="mr-pages">${L('عدد الصفحات', 'Pages')}</label><input id="mr-pages" type="number" min="1" max="${A.Paper.MAX}" required value="${+b.pages || ''}">` : ''}
        <p class="err-t" id="mr-err" hidden></p>
        <div class="row-btns end"><button class="btn">${icon('check')}${L('احفظ', 'Save')}</button></div></form>`,
      onMount: (body, api) => {
        const f = body.querySelector('#mr-form');
        f.addEventListener('submit', async (e) => {
          e.preventDefault();
          const patch = { title: f.querySelector('#mr-title').value.replace(/\s+/g, ' ').trim() || b.title, author: f.querySelector('#mr-author').value.replace(/\s+/g, ' ').trim() };
          // notes67 K: a paper book's page count is typed by hand, so it can be put right
          const pg = f.querySelector('#mr-pages');
          if (pg) {
            const n = Math.floor(+pg.value);
            if (n >= 1 && n <= A.Paper.MAX) patch.pages = n;
          }
          const btn = f.querySelector('button.btn');
          btn.disabled = true;
          try {
            await D.update(D.myBookPath(id), patch);
            api.close();
            U.toast(L('اتحفظ ✓', 'Saved ✓', 'تم الحفظ ✓'));
          } catch (x) {
            btn.disabled = false;
            const err = f.querySelector('#mr-err');
            err.textContent = L('ماتحفظش. اتأكد من النت وجرّب تاني.', 'Not saved. Check your connection and try again.', 'لم يُحفظ. تأكد من اتصالك وحاول مرة أخرى.');
            err.hidden = false;
          }
        });
      },
    });
  };

  V.deletePrivate = async (id) => {
    const b = S.myBooks.get(id);
    if (!b) return;
    const text = b.paper
      ? L(`هتمسح «${esc(b.title)}» وملاحظاتك عليه. هنحتفظ بصفحاتك في الإحصائيات تلقائيًا.`, `Delete “${esc(b.title)}” and your notes on it? Your logged pages stay in your stats by default.`, `ستحذف «${esc(b.title)}» وملاحظاتك عليه. وتبقى صفحاتك في الإحصائيات افتراضيًا.`)
      : (b.parts || []).length
      ? L(`هتمسح «${esc(b.title)}» وملفه اللي على السيرفر وملاحظاتك عليه. هنحتفظ بصفحاتك في الإحصائيات تلقائيًا.`, `Delete “${esc(b.title)}”, its file on the server and your notes on it? Your pages stay in your stats by default.`, `ستحذف «${esc(b.title)}» وملفه الذي على الخادم وملاحظاتك عليه. وتبقى صفحاتك في الإحصائيات افتراضيًا.`)
      : L(`هتمسح «${esc(b.title)}» وملاحظاتك عليه ونسخته اللي في التطبيق. الملف الأصلي اللي اخترته بيفضل مكانه على موبايلك، وهنحتفظ بصفحاتك في الإحصائيات تلقائيًا.`, `Delete “${esc(b.title)}”, your notes on it and the app's copy? The original file you picked stays on your phone, and your pages stay in your stats by default.`, `ستحذف «${esc(b.title)}» وملاحظاتك عليه ونسخته التي في التطبيق. ويبقى الملف الأصلي الذي اخترته في مكانه على هاتفك، وتبقى صفحاتك في الإحصائيات افتراضيًا.`);
    const count = Object.values(D.privatePageCounts(id)).reduce((total, n) => total + n, 0);
    const option = count ? L(`وشيل صفحاته من الإحصائيات (${L.count(count, 'page')})`, `Also remove its pages from my stats (${L.count(count, 'page')})`, `واحذف صفحاته من الإحصائيات (${L.count(count, 'page')})`) : '';
    const answer = await V.confirm(text, L('امسح', 'Delete', 'احذف'), true, option);
    if (!answer) return;
    if (A.R.isOpen() && A.R.bookId() === id) A.R.close(true);
    try {
      await D.deletePrivateBook(id, !!answer.checked);
      U.toast(L('اتمسح', 'Deleted', 'تم الحذف'));
    } catch (e) {
      console.warn(e);
      U.toast(L('مقدرتش أمسحه دلوقتي. اتأكد من النت وجرّب تاني.', "Couldn't delete it right now. Check your connection and try again.", 'تعذّر الحذف الآن. تأكد من اتصالك وحاول مرة أخرى.'), 'warn');
    }
  };

  /* Offer to put a private book on my (shared) shelf as read — only its title and author go there, never the file or
     the notes. `justDone`: after «خلّصت الكتاب» (V.finishBook). */
  V.shelvePrivate = (id, justDone, card) => {
    const b = S.myBooks.get(id);
    if (!b) return;
    V.sheet({
      // B12-11: the question is the title (or after «خلّصت الكتاب!» one short line); the privacy fact is one line with
      // a lock; from the ⋯ the cover is the smaller one (the celebration keeps the big one)
      title: justDone ? L('خلّصت الكتاب!', 'Book finished!', 'أنهيت الكتاب!') : L('حطه في «قريته»', 'Put it in “Read”', 'ضعه في «قرأته»'),
      cls: card ? 'celebrate eq-finish' : justDone ? 'celebrate' : 'shelve-my',
      html: card ? card.html(0, '') : `<div class="celeb">${V.cover(b, 'lg' + (justDone ? ' spin-in' : ''))}<h2 dir="auto">${esc(b.title)}</h2>
        ${justDone ? `<p>${L('تحطه في «قريته»؟', 'Put it in “Read”?', 'هل تضعه في «قرأته»؟')}</p>` : ''}
        <p class="sp-priv">${icon('lock')}<span>${L('الحلقة هتشوف اسمه وتقييمك بس، والملف ليك لوحدك', 'The circle sees only its title and your rating; the file is yours alone', 'سترى الحلقة عنوانه وتقييمك فقط، والملف لك وحدك')}</span></p>
        ${V.stars(0, true, 'mf-stars')}
        <textarea id="mf-review" rows="3" dir="auto" maxlength="${U.MAX.review}" placeholder="${L('رأيك في سطرين (اختياري)', 'Your review (optional)')}"></textarea>
        <div class="row-btns center"><button class="btn ghost" data-close>${L('لأ، خليه ليا', 'No, keep it to myself', 'لا، أبقِه لي')}</button><button class="btn" data-save autofocus>${icon('books')}${L('حطه على رفّي', 'Put it on my shelf', 'ضعه على رفّي')}</button></div></div>`,
      onMount: (body, api) => {
        if (card) card.mount(body, api);
        V.bindStars(body);
        body.addEventListener('click', async (e) => {
          if (!e.target.closest('[data-save]')) return;
          const rating = +body.querySelector('#mf-stars').dataset.v || 0;
          const review = body.querySelector('#mf-review').value.trim();
          // B8-2: the month I finished it, not the month it goes on the shelf
          const fin = U.isoKey((D.prog(id) || {}).finished || U.nowIso()).slice(0, 7);
          // B8-3: closes once saved; a failed save keeps the stars and the words
          // B8-4: the same book already on my shelf (finished again, or added by hand) is updated, never a second copy
          const ex = V.shelfItems(S.me).find((x) => !x.virtual && A.Imp.key(x.title, x.author) === A.Imp.key(b.title, b.author));
          // notes63 B10-7: my copy read before, in another month, keeps that read (`reads`, as «قريته تاني» does)
          const f0 = ex && ex.status === 'read' && /^\d{4}(-\d{2}(-\d{2})?)?$/.test(String(ex.finished || '')) ? String(ex.finished) : '';
          const again = f0 && (f0.length === 4 ? f0 !== fin.slice(0, 4) : f0.slice(0, 7) !== fin) ? { reads: [...(ex.reads || []), { finished: f0 }] } : {};
          // notes63 B14-2: `pv` marks a book read alone: the circle's news never names it
          const ok = await V.sheetSave(e.target.closest('[data-save]'), api, () => (ex ? V.saveShelfItem(ex.id, Object.assign({ status: 'read', finished: fin, pv: 1 }, again, rating ? { rating } : {}, review ? { review } : {})) : V.saveShelfItem(null, { title: b.title, author: b.author || '', status: 'read', rating, review, finished: fin, pages: b.pages, tags: [], pv: 1 })));
          if (ok) D.saveProg(id, () => ({ shelved: U.nowIso() })).catch(() => {});
        });
      },
    });
  };

  /* ---------- ask Claude ---------- */
  V.askPage = async (bookId, page) => {
    const b = S.books.get(bookId);
    if (A.Use) A.Use.hit('ai.page');
    const presets = [
      [L('اشرحلي الصفحة دي ببساطة', 'Explain this page simply', 'اشرح لي هذه الصفحة ببساطة'), 'explain'],
      [L('لخّص الصفحة في نقط', 'Summarise the page in bullet points', 'لخّص الصفحة في نقاط'), 'sum'],
      [L('اقترح ٣ أسئلة للنقاش', 'Suggest 3 discussion questions'), 'qs'],
      [L('عرّفني بالكلمات الصعبة', 'Define the difficult words', 'اشرح لي الكلمات الصعبة'), 'words'],
    ];
    let busy = null;
    const api = V.sheet({
      title: `${icon('claude')} ${L(`اسأل Claude عن ص ${L.num(page)}`, `Ask Claude about p. ${page}`)}`,
      html: `<div class="chips wrap">${presets.map(([t]) => `<button class="chip" data-q="${esc(t)}">${t}</button>`).join('')}</div>
        <form id="ask-form" class="composer tall"><textarea id="ask-q" rows="2" dir="auto" placeholder="${L('أو اكتب سؤالك…', 'Or type your own question…')}"></textarea><button class="btn icon-only" aria-label="${L('اسأل', 'Ask')}">${icon('send', 'flip-rtl')}</button></form>
        <div class="ask-out" id="ask-out" dir="auto" hidden></div>
        <div class="row-btns" id="ask-acts" hidden><button class="btn ghost sm" data-copy>${L('انسخ', 'Copy')}</button>${D.canWrite() ? `<button class="btn sm" data-share>${icon('chat')}${L('شاركها في المجلس', 'Share in the Majlis')}</button>` : ''}</div>
        <small class="muted">${L('Claude بيشوف صورة الصفحة بس. الإجابات ممكن تغلط، فراجعها.', 'Claude sees only an image of this page. Answers can be wrong, so double-check.', 'يرى Claude صورة الصفحة فقط. قد تكون الإجابات خاطئة، فراجعها.')}</small>`,
      onMount: (body) => {
        const run = async (q) => {
          if (busy) busy.abort();
          busy = new AbortController();
          const out = body.querySelector('#ask-out');
          out.hidden = false;
          out.textContent = L('بفكّر…', 'Thinking…', 'أفكّر…');
          body.querySelector('#ask-acts').hidden = true;
          try {
            const limits = await S.sample.limits().catch(() => null);
            let img = limits && limits.images ? await A.R.pageImage() : null;
            const ask = (withImg) => {
              const prompt = `You are helping a small reading circle of friends and family. ${withImg ? `The attached image is page ${page} of the book "${b.title}"${b.author ? ` by ${b.author}` : ''}.` : `We are on page ${page} of "${b.title}"${b.author ? ` by ${b.author}` : ''} (no page image is available, so rely on what you know about the book and say so if unsure).`}\nRequest: ${q}\nAnswer in ${L('clear, friendly Egyptian Arabic', 'clear, friendly English', 'clear, friendly Modern Standard Arabic')}. Keep it short: a few short paragraphs or bullet points. Plain text only, no markdown headings.`;
              const opts = { signal: busy.signal, cache: false, onText: ({ text }) => (out.textContent = text) };
              if (withImg) opts.images = [withImg];
              return S.sample(prompt, opts);
            };
            let res;
            try {
              res = await ask(img);
            } catch (er) {
              if (img && er && (er.code === 'images_unavailable' || er.code === 'image_rejected')) res = await ask(null);
              else throw er;
            }
            out.textContent = res.text;
            body.querySelector('#ask-acts').hidden = false;
            out.dataset.q = q;
          } catch (e) {
            if (e && e.name === 'AbortError') return;
            out.textContent = e && e.code === 'not_granted' ? L('محتاج توافق إن الصفحة تسأل Claude. جرّب تاني ووافق.', 'This page needs your permission to ask Claude. Try again and allow it.', 'تحتاج الصفحة إلى موافقتك لتسأل Claude. حاول مرة أخرى ووافق.') : e && e.code === 'rate_limited' ? L('وصلت للحد بتاعك دلوقتي. جرّب بعد شوية.', 'You have hit your usage limit for now. Try again later.', 'بلغت حد الاستخدام الآن. حاول لاحقًا.') : L('حصلت مشكلة. جرّب تاني.', 'Something went wrong. Try again.', 'حدثت مشكلة. حاول مرة أخرى.');
          }
        };
        body.addEventListener('click', async (e) => {
          const c = e.target.closest('[data-q]');
          if (c) run(c.dataset.q);
          if (e.target.closest('[data-copy]')) {
            const ok = await U.copy(body.querySelector('#ask-out').textContent, body.querySelector('#ask-out'));
            U.toast(ok ? L('اتنسخ', 'Copied', 'تم النسخ') : L('اختار النص وانسخه', 'Select the text to copy', 'اختر النص وانسخه'));
          }
          if (e.target.closest('[data-share]')) {
            const w = G.wirds(b).find((x) => page >= x.from && page <= x.to);
            const out = body.querySelector('#ask-out');
            await D.set(`msgs/${D.newId()}`, { b: bookId, ch: w ? w.id : 'gen', by: S.me, kind: 'ai', text: `${L('سألت Claude عن ص', 'Asked Claude about p.')} ${L.num(page)}: «${out.dataset.q}»\n\n${out.textContent}`.slice(0, 2000), at: U.nowIso(), re: '', react: {}, ref: { b: bookId, p: page } }); // tagged with its page («المجلس»)
            api.close();
            U.toast(L('اتشاركت في المجلس', 'Shared in the Majlis', 'تمت المشاركة في المجلس'));
          }
        });
        body.addEventListener('submit', (e) => {
          e.preventDefault();
          const q = body.querySelector('#ask-q').value.trim();
          if (q) run(q);
        });
      },
    });
    api.onClose = () => busy && busy.abort();
  };

  V.askBook = (id) => {
    const b = S.books.get(id);
    if (A.Use) A.Use.hit('ai.book');
    const w = G.groupCurrent(b);
    V.sheet({
      title: `${icon('claude')} ${L('أسئلة للنقاش', 'Discussion questions')}`,
      html: `<p class="muted">${w ? L(`للورد ${L.num(w.n)} (ص ${L.num(w.from)}–${L.num(w.to)})`, `For portion ${w.n} (p. ${w.from}–${w.to})`) : ''}</p><div class="ask-out" id="ab-out" dir="auto">${L('بفكّر…', 'Thinking…', 'أفكّر…')}</div>`,
      onMount: async (body) => {
        try {
          const takes = [...S.notes.values()].filter((n) => n.b === id && (!w || n.wid === w.id) && n.text).slice(-12).map((n) => `- ${n.text.slice(0, 200)}`).join('\n');
          const prompt = `A reading circle is reading "${b.title}"${b.author ? ` by ${b.author}` : ''}${w ? `, currently pages ${w.from}-${w.to}` : ''}. ${takes ? `Some of their notes so far:\n${takes}\n` : ''}Suggest 4 thoughtful, open discussion questions for the group${w ? ' about this portion' : ''}. If you do not know the book, base them on the notes and keep them general. Answer in ${L('friendly Egyptian Arabic', 'friendly English', 'friendly Modern Standard Arabic')}, numbered, plain text.`;
          const out = body.querySelector('#ab-out');
          const res = await S.sample(prompt, { cache: false, onText: ({ text }) => (out.textContent = text) });
          out.textContent = res.text;
        } catch (e) {
          body.querySelector('#ab-out').textContent = L('مقدرتش أجيب أسئلة دلوقتي.', "Couldn't get questions right now.", 'تعذّر جلب الأسئلة الآن.');
        }
      },
    });
  };
})();
