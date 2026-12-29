/* My shelf: books I've read before, am reading, want to read. Yearly challenge. Friends' shelves. */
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

  const TAGS = [
    ['novel', 'رواية', 'Novel'], ['history', 'تاريخ', 'History'], ['religion', 'دين', 'Religion'], ['self', 'تطوير ذات', 'Self-help', 'تطوير الذات'],
    ['science', 'علوم', 'Science'], ['philo', 'فلسفة', 'Philosophy'], ['poetry', 'شعر', 'Poetry'], ['bio', 'سيرة', 'Biography'],
    ['business', 'بيزنس', 'Business', 'أعمال'], ['kids', 'أطفال', 'Children'], ['tech', 'تكنولوجيا', 'Technology'], ['other', 'تاني', 'Other', 'أخرى'],
  ];
  const tagName = (k) => {
    const t = TAGS.find((x) => x[0] === k);
    return t ? L(t[1], t[2], t[3]) : k;
  };
  const STATUS = {
    read: ['قريته', 'Read', 'قرأته'],
    reading: ['بقرأه', 'Reading', 'أقرؤه'],
    want: ['عايز أقرأه', 'Want to read', 'أريد قراءته'],
    dnf: ['سبته', 'Didn’t finish', 'لم أكمله'],
  };
  V.SHELF_STATUS = STATUS;
  /* notes63 B14-4: on someone else's shelf the status words are about the book, not «I» (and not «he» / «she»):
     «مقروء / حالي / مؤجّل / متوقّف» (owner's pick «ب» of B14-4's pictures, 2026-12-12). My own shelf keeps STATUS. */
  V.SHELF_OTHER = {
    read: ['مقروء', 'Read', 'مقروء'],
    reading: ['حالي', 'Reading', 'حالي'],
    want: ['مؤجّل', 'To read', 'مؤجّل'],
    dnf: ['متوقّف', 'Not finished', 'متوقّف'],
  };
  // the status word for a shelf that is mine or someone else's
  const stWord = (st, mine) => L(...((mine ? STATUS : V.SHELF_OTHER)[st] || STATUS[st] || STATUS.read));
  V.shelfWord = stWord;
  V.SHELF_TAGS = TAGS;
  V.shelfTagName = (k) => tagName(k);
  const PAGE = 80; // rows drawn at first; more come as you scroll
  const SPINES = 24; // the wooden shelf shows the first few only

  /* Shelf items of a member, plus books finished together in the circle ('tg-<book>', «قريته»), plus (notes63 B7-1)
     the circle books they read now ('rd-<book>', «بقرأه»: G.reads, the book's status `reading`, not finished by
     them). A real item for the same book (`together`, or the same title+author) wins: one row per book. Never a
     private book (S.books holds circle books only). Virtual items are never saved as they are.
     notes63 B8-1: a real item with the same title+author and no `together` is that circle book too (one item, one
     count): it is shown linked (`together`), and while the circle book is finished or read now its state wins over a
     manual «عايز أقرأه» / «سبته» (finished: «قريته» with the finish month; read now: «بقرأه»). Display only: the stored
     item changes when it is rated (V.rateTogether) or edited.
     notes63 B9-2: a finished circle book is finished then: a linked «قريته» item with no date takes the circle's
     finish month; one with an earlier date takes it too, its old date kept as a re-read (`reads`). While the circle
     reads it, an old «قريته» copy is an earlier read: it stays as it is, and the book read now is 'rd-' beside it. Any
     save of the item writes what is shown (V.shelfLinkPatch, in V.saveShelfItem). */
  // B8-7: a date the sheet can write («2019», «2019-05», «2019-05-14»); an old broken one (bulk add) counts as none
  const finOk = (f) => /^\d{4}(-\d{2}(-\d{2})?)?$/.test(String(f || ''));
  // `a` is a read before the month `fin` (a year alone: an earlier year)
  const before = (a, fin) => (a.length === 4 ? a < fin.slice(0, 4) : a.slice(0, 7) < fin);
  const circleFinish = (x, fin) => {
    const atFin = (r) => r && String(r.finished || '').slice(0, 7) === fin;
    // notes63 B11-1: an item that isn't «قريته» (moved out of it in the form, B9-6) is the circle's read now: that
    // month leaves `reads` (it is this read) and the item is «قريته» with the circle's month
    if (x.status !== 'read') {
      const reads = (x.reads || []).filter((r) => !atFin(r));
      return Object.assign(x, { status: 'read', finished: fin }, reads.length !== (x.reads || []).length ? { reads } : null);
    }
    // notes63 B10-5: the circle's month is a past read already («قريته تاني» with an earlier month): nothing changes
    if ((x.reads || []).some(atFin)) return x;
    const old = finOk(x.finished) ? String(x.finished) : '';
    if (old && before(old, fin)) x.reads = [...(x.reads || []), { finished: old }];
    if (!old || before(old, fin) || old === fin.slice(0, 4)) x.finished = fin; // (the same year alone: the same read, now with its month)
    return x;
  };
  V.shelfItems = (uid) => {
    const sh = S.shelf.get(uid);
    const items = Object.entries((sh && sh.items) || {}).filter(([, it]) => it && it.title).map(([id, it]) => Object.assign({ id }, it, STATUS[it.status] ? null : { status: 'read' })); // B8-16: an unknown status reads as «قريته»
    const byTg = new Map();
    for (const x of items) if (x.together && !byTg.has(x.together)) byTg.set(x.together, x);
    let keys = null;
    const taken = new Set();
    const byKey = (b) => {
      // A link to another circle is no link here. Use each real item for at most one book here.
      if (!keys) keys = A.Imp.bookIndex(items.filter((x) => !x.virtual && (!x.together || !S.books.has(x.together))));
      const x = keys.get(b);
      if (!x || taken.has(x)) return;
      taken.add(x);
      return x;
    };
    for (const p of S.prog.values()) {
      if (p.u !== uid || !p.finished) continue;
      const b = S.books.get(p.b);
      const fin = U.isoKey(p.finished).slice(0, 7);
      const real = byTg.get(p.b) || (b && byKey(b));
      if (real) {
        real.together = p.b;
        circleFinish(real, fin);
        continue;
      }
      if (b) items.push({ id: 'tg-' + b.id, title: b.title, author: b.author, status: 'read', together: b.id, finished: fin, at: p.finished, virtual: true, pages: b.pages });
    }
    for (const b of S.books.values()) {
      if ((b.status || 'reading') !== 'reading' || D.isPrivate(b.id) || !G.reads(b, uid)) continue; // B9-12: an old book with no status is read now, as everywhere else
      const p = D.prog(b.id, uid);
      if (p && p.finished) continue;
      const tg = byTg.get(b.id);
      const real = tg || byKey(b);
      // a manual «عايز أقرأه» / «سبته» / «بقرأه» says what the circle book is now; a read item of the same title is an
      // earlier read (it stays as it is, unlinked), and the book read now shows under «بقرأه» beside it (B9-2)
      if (real && real.status !== 'read') {
        Object.assign(real, { status: 'reading', together: b.id });
        continue;
      }
      const at = (p && typeof p.in === 'string' && p.in) || (p && p.joined) || b.addedAt || '';
      items.push({ id: 'rd-' + b.id, title: b.title, author: b.author, status: 'reading', together: b.id, at, virtual: true, pages: b.pages, cover: b.cover || '' });
    }
    // notes63 B9-12: an item of a book of this circle carries the circle book's cover (the profile's taste lists, a
    // friend's «عايز أقرأه» copy, every row), as B8-13's rows and the sheet showed it
    for (const x of items) {
      const cb = x.together && S.books.get(x.together);
      // notes63 B11-5: an item's own cover wins (the form of a book I left shows and keeps the one I picked)
      if (cb && cb.cover && (x.virtual || !x.cover)) x.cover = cb.cover;
    }
    return oneCopy(items);
  };
  /* notes63 B9-3: two copies of one book made before B8-1 (a rated circle item plus a Goodreads or hand-added «قريته»
     copy): while my real item linked to a book here exists, an unlinked «قريته» item of the same title+author is not
     shown (one row, one count everywhere that reads the shelf). It stays stored as it is; an earlier date of it is
     shown on the linked one as a re-read.
     notes63 B10-6: the copy lends the linked item what it lacks, display only: every valid date of the copy it doesn't
     have (later ones too: the latest date is `finished`, the rest `reads`), the union of tags and «رفوفي», and pages,
     stars and words where it has none. A save writes what is shown (the form, the rating sheet, V.shelfLinkPatch), and
     V.saveShelfItem empties those fields on the copy (`hid`), so a tag taken off doesn't come back from it. */
  const oneCopy = (items) => {
    const here = (x) => !!(x.together && S.books.has(x.together));
    const real = items.filter((x) => !x.virtual && here(x) && x.status === 'read');
    if (!real.length) return items;
    const linked = A.Imp.bookIndex(real);
    return items.filter((x) => {
      if (x.virtual || here(x) || x.status !== 'read') return true;
      const l = linked.get(x);
      if (!l) return true;
      const had = [l.finished, ...(l.reads || []).map((r) => r && r.finished)].filter(finOk).map(String);
      // the same read: the same date, the same month, or a year alone in the same year
      const same = (f, h) => f === h || (f.length > 4 && h.length > 4 ? f.slice(0, 7) === h.slice(0, 7) : f.slice(0, 4) === h.slice(0, 4));
      const more = [];
      for (const f of [...(x.reads || []).map((r) => r && r.finished), x.finished].filter(finOk).map(String)) if (![...had, ...more].some((h) => same(f, h))) more.push(f);
      if (more.length) {
        const ord = (f) => (f.length === 4 ? f + '-00' : f); // a year alone before its months
        const all = [...(finOk(l.finished) ? [String(l.finished)] : []), ...more];
        const top = all.reduce((a, b) => (ord(b) > ord(a) ? b : a));
        l.reads = [...(l.reads || []), ...all.filter((f) => f !== top).map((f) => ({ finished: f }))];
        l.finished = top;
      }
      if ((x.tags || []).length) l.tags = [...new Set([...(l.tags || []), ...x.tags])];
      if ((x.lists || []).length) l.lists = [...new Set([...(l.lists || []), ...x.lists])];
      if (!(+l.pages > 0) && +x.pages > 0) l.pages = x.pages;
      if (!(+l.rating > 0) && +x.rating > 0) l.rating = x.rating;
      if (!String(l.review || '').trim() && String(x.review || '').trim()) l.review = x.review;
      if (!l.hid) Object.defineProperty(l, 'hid', { value: [], enumerable: false }); // never saved
      l.hid.push(x.id);
      return false;
    });
  };
  /* How many books a member's shelf says they have (notes63 B7-2): «قريته» + «بقرأه» (the circle books they read now
     too); «عايز أقرأه» and «سبته» are not books they have read. The people row's badge, its label and its order. */
  V.shelfCount = (uid) => V.shelfItems(uid).filter((x) => x.status === 'read' || x.status === 'reading').length;
  /* My own shelves («رفوف»): names with how many books are on each, biggest first. */
  V.shelfLists = (uid) => {
    const n = new Map();
    for (const it of V.shelfItems(uid)) for (const l of it.lists || []) n.set(l, (n.get(l) || 0) + 1);
    return [...n.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  };
  const keyCache = new Map();
  const searchKey = (it) => {
    const raw = it.title + ' ' + (it.author || '');
    let k = keyCache.get(raw);
    if (k == null) {
      k = A.Imp.key(raw, '');
      if (keyCache.size > 20000) keyCache.clear();
      keyCache.set(raw, k);
    }
    return k;
  };
  /* The letter a title or author starts with, with Arabic hamza forms and «ال» folded so the index stays short. */
  // notes63 B8-14: «بالاسم» / «بالمؤلف» sort by the same folded words the index is made from («ال» and «the» off, hamza
  // forms as ا), so each letter's button lands on that letter's block, in order
  const fold = (s) => String(s || '').trim().replace(/^(ال|the\s+|a\s+)/i, '').replace(/^[أإآٱ]/, 'ا');
  const firstLetter = (s) => {
    const t = fold(s);
    const c = (t[0] || '#').toUpperCase().replace(/[أإآٱ]/, 'ا');
    return /[\p{L}]/u.test(c) ? c : '#';
  };
  // notes63 B9-10: only a valid date has a year (an old broken one, «99» or «20266», is no date)
  const yearOf = (it) => (finOk(it.finished) ? String(it.finished).slice(0, 4) : '');
  /* notes63 B8-8: an item counts as «مع الحلقة» only when its book is in this circle (a shelf is one per member across
     every circle; `together` names a book of the circle it was read in): the 👥 badge, the spine's dot, the sheet's
     chip, «مع الحلقة» and hiding «اقترحه على الحلقة» */
  const inCircle = (it) => !!(it.together && S.books.has(it.together));
  /* «١٠ السنة دي», «٢٬٨٧٥ صفحة» and «١ مع الحلقة»: on a friend's challenge card, and in my goal sheet. The year's
     count is there while the ring shows the target (no goal yet, shelf-r3-5). */
  const shelfNums = (all, yearN = null) => {
    const pages = all.filter((x) => x.status === 'read').reduce((s2, x) => s2 + (+x.pages || 0), 0);
    const tg = all.filter((x) => inCircle(x) && x.status === 'read').length; // finished with the circle (not «بقرأه», B7-1)
    return `${yearN ? `<span class="ss-n"><b>${L.num(yearN)}</b><small>${L('السنة دي', 'this year', 'هذا العام')}</small></span>` : ''}${pages ? `<span class="ss-n"><b>${L.num(pages)}</b><small>${L('صفحة', 'pages', 'صفحات')}</small></span>` : ''}${tg ? `<span class="ss-n"><b>${L.num(tg)}</b><small>${L('مع الحلقة', 'together', 'مع الحلقة')}</small></span>` : ''}`;
  };
  /* notes63 B8-11: one rule for «books finished in a time» (the year's challenge here and in the goal sheet, «أنا»'s
     stats, the challenges): every finish in it, re-reads included (`reads`); a current finish only on a read book; a
     circle book finished in the app by its day. Two copies of one book (title+author) count as the one with more.
     → the finish dates, 'YYYY' / 'YYYY-MM' / 'YYYY-MM-DD'. Its own commit, to take back alone. */
  V.shelfFinishes = (it) => {
    const out = (it.reads || []).map((r) => r && r.finished).filter(Boolean).map(String);
    if (it.virtual) {
      if (it.status === 'read' && it.at) out.push(U.isoKey(it.at));
    } else if (it.finished && it.status === 'read') out.push(String(it.finished));
    return out;
  };
  const inSpan = (f, from, to) => (f.length === 4 ? from <= f + '-01-01' && to >= f + '-12-31' : f.length === 7 ? f >= from.slice(0, 7) && f <= to.slice(0, 7) : f >= from && f <= to);
  V.finishList = (uid, from, to, items = V.shelfItems(uid)) => {
    const per = new Map();
    for (const it of items) {
      const fs2 = V.shelfFinishes(it).filter((f) => /^\d{4}(-\d{2}(-\d{2})?)?$/.test(f) && inSpan(f, from, to));
      const k = A.Imp.key(it.title, it.author);
      if (fs2.length > (per.get(k) || []).length) per.set(k, fs2);
    }
    return [].concat(...per.values());
  };
  const yearDone = (all, year) => V.finishList(null, year + '-01-01', year + '-12-31', all).length;

  /* n68 أفكار ٤٠: the first time «مكتبتي» opens on this phone (`tip:shelf:<me>`, the key the floating tip used, so a
     phone that saw that one never sees this), its tip «دي كتبك إنت…» is a tip card in the page under the title, in the
     look of the app's other tips (the lapis tint and its edge), so it covers no book. It stays while I am on the shelf
     (going away on a tap would move the page under the finger) and is not shown again once I leave it. */
  let tipLive = false;
  const shelfTip = (mine) => {
    if (!mine || !S.me) return '';
    const key = 'tip:shelf:' + S.me;
    if (!tipLive && !U.store.get(key, false)) {
      tipLive = true;
      U.store.set(key, true);
    }
    return tipLive ? `<p class="shelf-tip" role="status">${icon('books')}<span>${L('دي كتبك إنت: قريت إيه وعايز تقرا إيه', 'Your books, read and to read', 'هذه كتبك، ما قرأت وما تريد قراءته')}</span></p>` : '';
  };
  (V.after = V.after || []).push(() => {
    if (tipLive && V.state.route !== 'shelf') tipLive = false;
  });
  V.screens.shelf = (opts = {}) => {
    const uid = opts.uid && S.members.has(opts.uid) ? opts.uid : S.me;
    const mine = uid === S.me;
    const tab = STATUS[opts.st] ? opts.st : 'read';
    const all = V.shelfItems(uid);
    const counts = { read: 0, reading: 0, want: 0, dnf: 0 };
    for (const it of all) counts[it.status] = (counts[it.status] || 0) + 1;
    const year = String(new Date().getFullYear());
    const m = S.members.get(uid) || {};
    const goal = (m.goal && +m.goal[year]) || 0;
    const doneYear = yearDone(all, year);
    const inTab = all.filter((x) => x.status === tab);
    const q = String(opts.q || '').trim();
    const sort = opts.sort || 'recent';
    const f = { rating: +opts.rating || 0, tag: opts.tag || '', list: opts.list || '', tg: !!opts.tg };
    const qn = q ? A.Imp.key(q, '').replace(/\|$/, '') : '';
    const loc = L.isAr() ? 'ar' : 'en';
    // B8-14: «الأحدث» on «قريته» / «سبته»: dated books first, newest first, then the undated ones (one «من غير تاريخ»
    // group at the end), each by when it was added; the other tabs by when it was added
    const fk = (x) => (tab === 'read' || tab === 'dnf' ? (finOk(x.finished) ? String(x.finished) : '') : ''); // B9-10: a broken date sorts as none
    const recent = (a, b) => (fk(b) ? 1 : 0) - (fk(a) ? 1 : 0) || fk(b).localeCompare(fk(a)) || String(b.at || '').localeCompare(String(a.at || ''));
    const list = inTab
      .filter((x) => (!qn || searchKey(x).includes(qn)) && (!f.rating || (x.rating || 0) >= f.rating) && (!f.tag || (x.tags || []).includes(f.tag)) && (!f.list || (x.lists || []).includes(f.list)) && (!f.tg || inCircle(x)))
      .sort((a, b) =>
        sort === 'title' ? fold(a.title).localeCompare(fold(b.title), loc)
          : sort === 'author' ? fold(a.author || '~').localeCompare(fold(b.author || '~'), loc) || fold(a.title).localeCompare(fold(b.title), loc)
            : sort === 'rating' ? (b.rating || 0) - (a.rating || 0) || recent(a, b)
              : sort === 'pages' ? (+b.pages || 0) - (+a.pages || 0)
                : recent(a, b),
      );
    const nFilters = (f.rating ? 1 : 0) + (f.tag ? 1 : 0) + (f.list ? 1 : 0);
    const lists = V.shelfLists(uid);
    const tools = inTab.length > 6 || q || nFilters ? `<div class="shelf-tools" id="sh-tools">${V.fbarQ({ wrap: 'sh-search', id: 'sh-q', value: q, ph: L('كتاب أو مؤلف', 'Book or author', 'كتاب أو مؤلف'), aria: L('دوّر في المكتبة', 'Search the shelf', 'ابحث في المكتبة') })}
        <span class="sh-sort"><select id="sh-sort" aria-label="${L('الترتيب', 'Sort')}">${[['recent', L('الأحدث', 'Recent')], ['title', L('بالاسم', 'Title', 'بالعنوان')], ['author', L('بالمؤلف', 'Author')], ['rating', L('بالتقييم', 'Rating')], ['pages', L('بالطول', 'Length')]].map(([k, t]) => `<option value="${k}" ${sort === k ? 'selected' : ''}>${t}</option>`).join('')}</select>${icon('down', 'sh-chev')}</span>
        <button class="ib round sh-filter${nFilters ? ' on' : ''}" data-act="shelf-filter" aria-label="${L('فلتر', 'Filter', 'تصفية')}">${icon('filter')}${nFilters ? `<i class="nv-b">${L.num(nFilters)}</i>` : ''}</button></div>` : '';
    const chips = [
      f.rating ? [`★ ${L.num(f.rating)}+`, 'rating'] : null,
      f.tag ? [tagName(f.tag), 'tag'] : null,
      f.list ? [f.list, 'list'] : null,
      f.tg ? [tgWord({ status: tab }), 'tg'] : null, // B14-5
    ].filter(Boolean);
    const active = chips.length ? `<div class="chips wrap sh-active">${chips.map(([t, k]) => `<button class="chip on" data-act="shelf-unfilter" data-k="${k}" aria-label="${L('شيل الفلتر', 'Remove filter', 'أزل التصفية')}"><span dir="auto">${esc(t)}</span>${icon('close')}</button>`).join('')}<span class="muted sm">${L.count(list.length, 'book')}</span></div>` : '';
    /* notes63 B14-5: «قريناه سوا» (the books read with the circle; «بنقراه سوا» on «بقرأه») is the first chip of the same
       sliding row as «رفوفي», when the tab has some of them among other books */
    const nTg = inTab.filter(inCircle).length;
    const tgChip = nTg && nTg < inTab.length && !f.tg ? `<button class="chip sh-tg" data-act="shelf-tg">${icon('users')}<span>${tgWord({ status: tab })}</span><small>${L.num(nTg)}</small></button>` : '';
    const listRow = tgChip || (lists.length && !f.list) ? `<div class="chips sh-lists" role="list">${tgChip}${f.list ? '' : lists.slice(0, 12).map(([n, c]) => `<button class="chip" data-act="shelf-list-pick" data-list="${esc(n)}">${icon('layers')}<span dir="auto">${esc(n)}</span><small>${L.num(c)}</small></button>`).join('')}</div>` : '';
    // the people row: me first, then whoever has the most books on their shelf, then the next (owner, ui-text
    // round 3; a tie keeps the order they joined in). Face tiles (owner's pick «أ», 2026-12-11): the face with how
    // many books are on that shelf as a badge (none at ٠), the name under it on one line. The count is read + reading
    // (B7-2: a long «عايز أقرأه» list made one member's number huge)
    const nBooks = new Map(D.memberIds().map((u) => [u, V.shelfCount(u)]));
    const owners = [...nBooks.keys()].sort((a, b) => (b === S.me) - (a === S.me) || nBooks.get(b) - nBooks.get(a));
    const shown = Math.max(PAGE, +opts.n || 0);
    // while the empty shelf's «ضيف كتب قريتها» shows, the header's «+» is the neutral tile (one blue add, shelf-r3-11)
    const quietAdd = mine && D.canWrite() && tab === 'read' && !list.length && !q && !nFilters;
    // my own shelf: the challenge and «🔒 كتبي لوحدي» (one folded row) share one 44px row under the people
    // (shelf-r6-1); the pages and «مع الحلقة» numbers are in the goal sheet. A friend's shelf keeps the full-width
    // card with its numbers.
    const mineSec = V.sections('shelf', { uid, mine, all }).trim();
    const yearL = L(`تحدي ${L.num(+year, { useGrouping: false })}`, `${year} challenge`);
    const sum = mineSec ? '' : `<button class="shelf-sum" ${mine && D.canWrite() ? 'data-act="set-goal"' : 'disabled'} aria-label="${yearL}">
        ${/* the ring: the target until a goal is set (the count is on the «قريته» tab and in the goal sheet), then
             the number alone (shelf-r3-5) */ ''}
        ${V.ring(goal ? doneYear / goal : 0, goal ? `<b>${L.num(doneYear)}</b>` : icon('target'), doneYear >= goal && goal ? 'jade' : 'gold', 44)}
        <span class="ss-goal"><b>${yearL}</b>${goal ? `<small>${doneYear >= goal ? L('حققت الهدف 🎉', 'Goal reached 🎉', 'حققت الهدف 🎉') : L(`الهدف ${L.count(goal, 'book')}`, `Goal: ${goal} books`, `الهدف ${L.count(goal, 'book', 'nom')}`)}</small>` : mine && D.canWrite() ? `<i class="ss-set">${L('حط هدف', 'Set a goal', 'حدد هدفًا')}</i>` : `<small>${L('مفيش هدف', 'No goal', 'لا هدف')}</small>`}</span>
        ${shelfNums(all, goal ? null : doneYear)}
      </button>`;
    // the challenge: one line on a tile beside «🔒 كتبي لوحدي», under the people (the header is the title, ＋ and ⋯
    // again, shelf-r6-1): the gold ring with the target (its arc fills towards the goal, jade once reached), then
    // «حط هدف», or «٣ من ١٢» once there is a goal. «تحدي ٢٠٢٦» is the name of the sheet it opens (and its label here).
    const won = goal && doneYear >= goal;
    // before a goal: «حط هدف» (gold), once set its state «٣ من ١٢» («هدف ٢٠٢٦» looked the same either way,
    // shelf-r7-16); the year is the sheet's title and the tile's name
    const goalW = goal ? L.of(doneYear, goal) : D.canWrite() ? L('حط هدف', 'Set a goal', 'حدد هدفًا') : yearL;
    const goalA = goal ? goalW : D.canWrite() ? L('حط هدف', 'Set a goal', 'حدد هدفًا') : '';
    const pill = mineSec ? `<button class="shelf-sum ss-pill" ${D.canWrite() ? 'data-act="set-goal"' : 'disabled'} aria-label="${yearL}${goalA ? `: ${goalA}` : ''}" title="${yearL}">
        ${V.ring(goal ? doneYear / goal : 0, icon('target'), won ? 'jade' : 'gold', 28)}
        <span class="ss-goal"><b class="${won ? 'ss-won' : goal ? '' : D.canWrite() ? 'ss-cta' : ''}">${goalW}</b></span>
      </button>` : '';
    return `<div class="shelfpage">
      ${/* ui-text r4 (me-r4-6): the blue «＋» says «ضيف كتاب» beside it on phones too (it was a bare «＋»); the empty
         shelf's quiet one stays «＋» alone (its body has the worded button) */ ''}
      <header class="page-head shelf-head"><h1>${mine ? L('مكتبتي', 'My shelf') : L(`مكتبة ⁨${esc(D.name(uid))}⁩`, `${esc(D.name(uid))}'s shelf`)}</h1>
        ${mine && D.canWrite() ? `<div class="row-btns"><button class="btn lib-add${quietAdd ? ' quiet' : ''}" data-act="shelf-add" aria-label="${L('ضيف كتاب', 'Add a book', 'أضف كتابًا')}" title="${L('ضيف كتاب', 'Add a book', 'أضف كتابًا')}">${icon('plus')}<span class="lib-add-w">${L('ضيف كتاب', 'Add book', 'أضف كتابًا')}</span></button><button class="ib round" data-act="shelf-more" aria-label="${L('المزيد', 'More')}">${icon('more')}</button></div>` : ''}</header>
      ${shelfTip(mine)}
      ${owners.length > 1 ? `<div class="owners faces" role="tablist" aria-label="${L('مكتبات الحلقة', 'Shelves in the circle', 'مكتبات الحلقة')}">${owners.map((u) => {
        const nm = u === S.me ? L('أنا', 'Me') : esc(D.name(u));
        const n = nBooks.get(u);
        return `<button class="owner${u === uid ? ' on' : ''}" data-act="shelf-of" data-uid="${esc(u)}" role="tab" aria-selected="${u === uid}" aria-label="${nm}${L('، ', ', ')}${L.count(n, 'book')}"><span class="of-av">${D.avatar(u, 'md')}${n ? `<i class="of-n">${L.num(n, { useGrouping: false })}</i>` : ''}</span><span class="of-nm" dir="auto">${nm}</span></button>`;
      }).join('')}</div>` : ''}
      ${mineSec ? `<div class="shelf-bar">${pill}${mineSec}</div>` : sum}
      <nav class="tabs" role="tablist">${Object.entries(STATUS).filter(([k]) => k !== 'dnf' || counts.dnf || tab === 'dnf').map(([k, t]) => `<button role="tab" class="tab${k === tab ? ' on' : ''}" aria-selected="${k === tab}" data-act="shelf-tab" data-st="${k}" data-uid="${esc(uid)}"><span>${stWord(k, mine)}</span>${counts[k] > 1 ? `<small>${L.num(counts[k])}</small>` : ''}</button>`).join('')}</nav>
      ${list.length ? shelfRows(list, { shown, sort, tab, mine, tools: tools + active + listRow }) : `${tools}${active}${listRow}`}
      ${list.length ? '' : q || nFilters || f.tg ? V.empty(L('مفيش كتاب كده', 'No book matches', 'لا يوجد كتاب مطابق'), '') : emptyShelf(tab === 'read' ? L('الرف فاضي', 'This shelf is empty', 'الرف فارغ') : L('لسه فاضي', 'Nothing here yet', 'لا شيء بعد'), mine && D.canWrite() && tab === 'read' ? `<div class="shelf-empty-acts"><button class="btn" data-act="bulk-shelf">${icon('plus')}${L('ضيف كتب قريتها', 'Add books you have read', 'أضف كتبًا قرأتها')}</button><button class="btn ghost" data-act="import-shelf">${L('استورد من Goodreads', 'Import from Goodreads', 'استورد من Goodreads')}</button></div>` : '')}
    </div>`;
  };

  /* An empty tab: the shelf itself, empty (the same edged card and wooden board as a full one) with three dashed
     places for books, the first with the book glyph of «كتبنا»'s empty cover; then its name and the ways to fill it
     (a pale grey star read as "disabled", shelf-r7-10). */
  const emptyShelf = (title, acts) => `<div class="empty sh-empty"><div class="sh-ghost" aria-hidden="true"><i class="sg-bk">${icon('book')}</i><i></i><i></i></div><b>${title}</b>${acts}</div>`;

  // a circle book: «قريناه سوا», or «بنقراه سوا» while the circle reads it (B7-1)
  const tgWord = (it) => (it.status === 'reading' ? L('بنقراه سوا', 'Reading together', 'نقرؤه معًا') : L('قريناه سوا', 'Read together', 'قرأناه معًا'));
  /* One row: cover, title, the author alone (the date is a pill in the book's sheet, shelf-r3-6), ↻ for a book read
     again; a book read with the circle has an edged 👥 badge on its cover's corner (its words «قريناه سوا» are in
     the book's sheet). */
  // notes63 B8-13: a book of this circle shows the circle book's own cover (the same as its sheet and page), else the
  // item's saved one
  const cvOf = (it) => {
    const cb = inCircle(it) ? S.books.get(it.together) : null;
    return cb && cb.cover ? Object.assign({}, it, { cover: cb.cover }) : it;
  };
  // notes63 B10-3: how many times the book was read: its past reads, plus the current one only when it is «قريته»
  const readsOf = (it) => ((it.reads && it.reads.length) || 0) + (it.status === 'read' ? 1 : 0);
  const rowHtml = (it, i, peek) => {
    const words = it.author ? `<span dir="auto">${esc(it.author)}</span>` : '';
    const tg = tgWord(it);
    const nRead = readsOf(it); // B10-3: the current read only on a read book; no badge for one read
    const marks = nRead > 1 ? `<span class="re-n">${icon('refresh')}${L.num(nRead)}×</span>` : '';
    const badge = inCircle(it) ? `<span class="sl-tg" role="img" aria-label="${tg}" title="${tg}">${icon('users')}</span>` : '';
    const card = peek && peek(it);
    return `<li id="sl-${i}"${card ? ' class="eq-row"' : ''}><button data-act="shelf-item" data-id="${esc(it.id)}"><span class="sl-cv">${V.coverOf ? V.coverOf(cvOf(it), 'xs') : V.genCover(it.title, it.author, 'xs')}${badge}</span><span class="sl-t"><b dir="auto">${esc(it.title)}</b>${words || marks ? `<small>${words}${marks ? `${words ? ' ' : ''}${marks}` : ''}</small>` : ''}</span>${it.rating ? V.stars(it.rating) : ''}</button>${card || ''}</li>`;
  };

  /* Spines on a wooden shelf for the first few, then the list — in pages, by year when sorted by date, with a
     letter index when sorted by name. */
  function shelfRows(list, { shown, sort, tab, mine, tools = '' }) {
    const peek = mine && tab === 'read' && A.ExpQuote && A.ExpQuote.shelf();
    // the spines slide in their own row inside the shelf's padding, so the one at the edge is cut inside the
    // wood, not by the shelf's border
    const spines = `<div class="bookshelf"><div class="spine-row">${list
      .slice(0, SPINES)
      .map((it) => {
        // the same colour as the book's made-up cover in the rows and its sheet (V.coverOf / V.genCover: the title)
        const [bg, fg] = U.spineOf(it.title);
        // the title in one line down the spine, centred, cut after a whole word with «…» (fitSpines; two to four
        // sideways lines were cramped, shelf-r7-6), so a spine is a slim 36–44px
        // 88–100% of the shelf's height: the tallest reach its top, no empty band above them (shelf-r6-1)
        const h = 88 + (U.hash(it.title) % 13);
        const w = 36 + (U.hash(it.id) % 9);
        return `<button class="spine${inCircle(it) ? ' together' : ''}" data-act="shelf-item" data-id="${esc(it.id)}" data-wb="${w}" style="--bg:${bg};--fg:${fg};--h:${h}%;--w:${w}px" title="${esc(it.title)}">
          <span class="sp-body"><span class="sp-t" dir="auto" data-t="${esc(it.title)}">${esc(it.title)}</span>
          ${it.rating ? `<span class="sp-r" aria-label="${L.num(it.rating)} ★">${'★'.repeat(it.rating)}</span>` : ''}
          ${inCircle(it) ? `<span class="sp-tg" aria-label="${tgWord(it)}"></span>` : ''}</span>
        </button>`;
      })
      .join('')}</div></div>`;
    const vis = list.slice(0, shown);
    let body = '';
    if (sort === 'recent' && (tab === 'read' || tab === 'dnf') && list.length > 12) {
      // one group per year read, with how many books that year
      const perYear = new Map();
      for (const it of list) perYear.set(yearOf(it), (perYear.get(yearOf(it)) || 0) + 1);
      let cur = null, rows = '';
      vis.forEach((it, i) => {
        const y = yearOf(it);
        if (y !== cur) {
          if (cur !== null) body += `<ul class="shelf-list">${rows}</ul>`;
          rows = '';
          cur = y;
          body += `<h3 class="sh-year"><span>${y ? L.num(+y, { useGrouping: false }) : L('من غير تاريخ', 'No date', 'بلا تاريخ')}</span><small>${L.count(perYear.get(y), 'book')}</small></h3>`;
        }
        rows += rowHtml(it, i, peek);
      });
      body += `<ul class="shelf-list">${rows}</ul>`;
    } else {
      let index = '';
      if ((sort === 'title' || sort === 'author') && list.length > 30) {
        const first = new Map();
        list.forEach((it, i) => {
          const c = firstLetter(sort === 'author' ? it.author : it.title);
          if (!first.has(c)) first.set(c, i);
        });
        index = `<nav class="sh-az" aria-label="${L('اقفز لحرف', 'Jump to a letter', 'انتقل إلى حرف')}">${[...first.entries()].map(([c, i]) => `<button data-act="shelf-jump" data-i="${i}">${esc(c)}</button>`).join('')}</nav>`;
      }
      body = `${index}<ul class="shelf-list">${vis.map((it, i) => rowHtml(it, i, peek)).join('')}</ul>`;
    }
    const left = list.length - vis.length;
    const more = left > 0 ? `<button class="btn ghost sh-more" data-act="shelf-more-rows" data-n="${shown}">${/* ui-text me-r1-7: a label and the count left in a pill, as «اعرض الباقي ٢٤» on «أنا» (was «اعرض كمان (فاضل ٢٤ كتاب)»);
      «كمان», not «الباقي»: a tap shows 160 more, not always all */ ''}${L('اعرض كمان', 'Show more', 'اعرض المزيد')} <span class="cnt">${L.num(left)}</span></button>` : '';
    // the search / sort / filter row sits under the wooden shelf, right above the list it filters (shelf-r3-4); its
    // id keeps the box focused while typing makes the shelf come and go (V.patch drops the unkeyed shelf around it)
    return spines + tools + body + more;
  }

  const setOpts = (patch) => {
    V.state.opts = Object.assign({}, V.state.opts, patch);
    V.render();
  };
  // More rows as the end of the list comes into view (the button stays for a tap, too).
  let moreObs = null;
  V.after = V.after || [];
  V.after.push((scr) => {
    if (V.state.route !== 'shelf' || !('IntersectionObserver' in window)) return;
    const btn = scr.querySelector('.sh-more');
    if (moreObs) moreObs.disconnect();
    if (!btn) return;
    moreObs = new IntersectionObserver((es) => {
      if (es.some((e) => e.isIntersecting) && V.state.route === 'shelf') {
        moreObs.disconnect();
        setOpts({ n: (+btn.dataset.n || PAGE) + 160 });
      }
    }, { rootMargin: '600px' });
    moreObs.observe(btn);
  });
  /* The member chips run the full width; while more chips wait past the end, the last 24px fade (`.peek`), so the
     next chip's face and first letters show (shelf-r3-2; round 2 cut the row short and left a sliver). */
  const peekOwners = (scr) => {
    const row = scr && scr.querySelector('.shelfpage .owners');
    if (!row) return;
    row.style.maxWidth = '';
    /* ui-text r4 (me-r4-4): judged by the last chip's own edge, not scrollWidth (the chips' 44px touch areas made the
       row "scroll" a few px when every chip fitted, and the fade washed the last one) */
    const set = () => {
      const last = row.lastElementChild;
      if (!last) return row.classList.remove('peek');
      const r = row.getBoundingClientRect(), c = last.getBoundingClientRect();
      const rtl = getComputedStyle(row).direction === 'rtl';
      row.classList.toggle('peek', rtl ? c.left < r.left - 2 : c.right > r.right + 2);
    };
    set();
    if (!row._pk) {
      row._pk = 1;
      row.addEventListener('scroll', set, { passive: true });
    }
  };
  V.after.push((scr) => V.state.route === 'shelf' && peekOwners(scr));
  /* A spine's title in one line when it fits (two to four sideways lines were cramped, shelf-r7-6), else two lines on
     a thicker spine (shelf-r7-15), and only past two lines cut after its last whole word that fits, then «…» (a first
     word too long for the spine ends in CSS's «…»). Again
     once the fonts are in, since they change the measure. The spine keeps its own width (`data-w0`), which
     peekSpines widens from. The full title is in the row under the shelf and the book's sheet. */
  const fitSpines = (scr) => {
    if (!scr) return;
    for (const t of scr.querySelectorAll('.bookshelf .sp-t[data-t]')) {
      const sp = t.closest('.spine');
      const full = t.dataset.t;
      if (t.textContent !== full) t.textContent = full;
      // strict down the spine: 1px over clipped the last letter with no «…» («العادات الذرية»)
      const over = () => t.scrollWidth > t.clientWidth + 1 || t.scrollHeight > t.clientHeight;
      const wb = +sp.dataset.wb || 40;
      const setW = (w) => {
        sp.style.setProperty('--w', `${w}px`);
        sp.dataset.w0 = `${w}px`;
      };
      sp.classList.remove('two');
      setW(wb);
      if (!over()) continue;
      // too long for one line: two lines on a spine a little thicker, by the title's length (44–56px; one line cut
      // four of eight titles to a word and «…», shelf-r7-15)
      sp.classList.add('two');
      setW(Math.max(wb, Math.min(56, 42 + Math.round(full.length / 2))));
      if (!over()) continue;
      const words = full.split(/\s+/);
      while (words.length > 1 && over()) {
        words.pop();
        t.textContent = `${words.join(' ')}…`;
      }
    }
  };
  /* More spines than the shelf shows: the ones in view widen a little (a few px each) so the next spine peeks 16–20px
     at the end edge, under the fade (7 spines filled the shelf edge to edge with no sign of more, shelf-r4-8). */
  const peekSpines = (scr) => {
    const row = scr && scr.querySelector('.shelfpage .spine-row');
    if (!row) return;
    const sp = [...row.querySelectorAll('.spine')];
    for (const x of sp) if (x.dataset.w0) x.style.setProperty('--w', x.dataset.w0);
    const W = row.clientWidth;
    if (sp.length < 2 || !W) return;
    const rtl = getComputedStyle(row).direction === 'rtl';
    const end = (el) => el.offsetLeft + el.offsetWidth;
    const off = (el) => (rtl ? end(sp[0]) - end(el) : el.offsetLeft - sp[0].offsetLeft);
    const last = sp[sp.length - 1];
    if (off(last) + last.offsetWidth <= W) return; // they all fit
    let k = 0;
    for (let i = 1; i < sp.length && off(sp[i]) <= W - 16; i++) k = i;
    const extra = W - 18 - off(sp[k]);
    if (k < 1 || extra <= 0) return;
    for (const x of sp.slice(0, k)) {
      const w0 = x.dataset.w0 || x.style.getPropertyValue('--w');
      x.dataset.w0 = w0;
      x.style.setProperty('--w', `${(parseFloat(w0) + extra / k).toFixed(1)}px`);
    }
  };
  /* A spine showing less than half its width at an edge of the shelf is a plain coloured spine: no title, no stars
     (the peeking one's title was cut mid-letter under the fade, shelf-p-3). Again as the row slides. */
  const cutSpines = (scr) => {
    const row = scr && scr.querySelector('.shelfpage .spine-row');
    if (!row) return;
    const r = row.getBoundingClientRect();
    for (const s of row.querySelectorAll('.spine')) {
      const q = s.getBoundingClientRect();
      s.classList.toggle('cut', Math.min(q.right, r.right) - Math.max(q.left, r.left) < q.width / 2);
    }
    if (!row._cut) {
      row._cut = 1;
      let raf = 0;
      row.addEventListener('scroll', () => raf || (raf = requestAnimationFrame(() => ((raf = 0), cutSpines(scr)))), { passive: true });
    }
  };
  // Fit the actual translations, counts and font size. A wider goal or private
  // count can need the short label even on the same phone.
  function fitShelfBar(scr) {
    const bar = scr && scr.querySelector('.shelf-bar');
    const notebook = bar?.querySelector('.shelf-notebook');
    if (!notebook) return;
    const goal = bar.querySelector('.ss-pill');
    bar.classList.add('compact');
    bar.classList.remove('short');
    if (notebook.offsetTop === goal.offsetTop) return;
    bar.classList.add('short');
    if (notebook.offsetTop === goal.offsetTop) return;
    // The notebook now has its own row. Only shorten the private label
    // if it still saves a line at this text size.
    bar.classList.remove('compact', 'short');
    const fold = bar.querySelector('[data-act="my-fold"]');
    if (fold && fold.offsetTop !== goal.offsetTop) {
      bar.classList.add('short');
      if (fold.offsetTop !== goal.offsetTop) bar.classList.remove('short');
    }
    const count = notebook.querySelector('.cnt');
    if (count) count.textContent = L.num(V.myQuotes().length);
  }
  const layoutShelf = (scr) => (fitShelfBar(scr), fitSpines(scr), peekSpines(scr), cutSpines(scr));
  V.after.push((scr) => V.state.route === 'shelf' && layoutShelf(scr));
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => V.state && V.state.route === 'shelf' && layoutShelf(document.getElementById('screen')));
  window.addEventListener('resize', () => V.state && V.state.route === 'shelf' && (peekOwners(document.getElementById('screen')), layoutShelf(document.getElementById('screen'))));
  V.actions['shelf-more-rows'] = (a) => setOpts({ n: (+a.dataset.n || PAGE) + 160 });
  V.actions['shelf-jump'] = (a) => {
    const i = +a.dataset.i;
    setOpts({ n: Math.max(+(V.state.opts || {}).n || 0, i + PAGE) });
    requestAnimationFrame(() => {
      const el = document.getElementById('sl-' + i);
      if (el) el.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  };
  V.actions['shelf-unfilter'] = (a) => setOpts({ [a.dataset.k]: '', n: 0 });
  V.actions['shelf-list-pick'] = (a) => setOpts({ list: a.dataset.list, n: 0 });
  V.actions['shelf-tg'] = () => setOpts({ tg: 1, n: 0 }); // B14-5
  V.actions['shelf-filter'] = () => {
    const o = V.state.opts || {};
    const uid = o.uid && S.members.has(o.uid) ? o.uid : S.me;
    const items = V.shelfItems(uid);
    const tags = TAGS.filter(([k]) => items.some((x) => (x.tags || []).includes(k)));
    const lists = V.shelfLists(uid);
    const pick = { rating: +o.rating || 0, tag: o.tag || '', list: o.list || '' };
    const chip = (k, v, label, on) => `<button type="button" class="chip${on ? ' on' : ''}" data-k="${k}" data-v="${esc(v)}"><span dir="auto">${label}</span></button>`;
    V.sheet({
      title: L('فلتر', 'Filter', 'تصفية'),
      html: `<span class="lbl">${L('التقييم', 'Rating')}</span><div class="chips wrap" data-g="rating">${[0, 3, 4, 5].map((n) => chip('rating', n, n ? `★ ${L.num(n)}${n < 5 ? '+' : ''}` : L('أي تقييم', 'Any', 'أي تقييم'), pick.rating === n)).join('')}</div>
        ${tags.length ? `<span class="lbl">${L('التصنيف', 'Tag')}</span><div class="chips wrap" data-g="tag">${chip('tag', '', L('الكل', 'All'), !pick.tag)}${tags.map(([k]) => chip('tag', k, tagName(k), pick.tag === k)).join('')}</div>` : ''}
        ${lists.length ? `<span class="lbl">${L('الرف', 'Shelf')}</span><div class="chips wrap" data-g="list">${chip('list', '', L('الكل', 'All'), !pick.list)}${lists.map(([n, c]) => chip('list', n, `${esc(n)} (${L.num(c)})`, pick.list === n)).join('')}</div>` : ''}
        <div class="row-btns end"><button class="btn ghost" data-clear>${L('شيل الكل', 'Clear all', 'أزل الكل')}</button><button class="btn" data-apply>${icon('check')}${L('وريني', 'Show', 'اعرض')}</button></div>`,
      onMount: (body, api) =>
        body.addEventListener('click', (e) => {
          const c = e.target.closest('[data-k]');
          if (c) {
            pick[c.dataset.k] = c.dataset.k === 'rating' ? +c.dataset.v : c.dataset.v;
            body.querySelectorAll(`[data-k="${c.dataset.k}"]`).forEach((x) => x.classList.toggle('on', x === c));
          }
          if (e.target.closest('[data-clear]')) {
            api.close();
            setOpts({ rating: 0, tag: '', list: '', n: 0 });
          }
          if (e.target.closest('[data-apply]')) {
            api.close();
            setOpts(Object.assign({ n: 0 }, pick));
          }
        }),
    });
  };

  /* Rename or remove one of my shelves (on every book that's on it). */
  V.manageLists = () => {
    const lists = V.shelfLists(S.me);
    const rewrite = (fn) =>
      D.mutate(`shelf/${S.me}`, () => {
        const cur = S.shelf.get(S.me) || {};
        const items = {};
        for (const [id, it] of Object.entries(cur.items || {})) {
          const ls = it.lists || [];
          const next = fn(ls);
          items[id] = next === ls ? it : Object.assign({}, it, { lists: next, updatedAt: U.nowIso() });
        }
        return { items };
      });
    V.sheet({
      title: L('رفوفي', 'My shelves', 'رفوفي'),
      html: lists.length
        ? `<p class="muted">${L('رفوف بتعملها بنفسك، وتحط فيها أي كتاب من «عدّل».', 'Shelves you make yourself; put any book on one from Edit.', 'رفوف تنشئها بنفسك، وتضع فيها أي كتاب من «عدّل».')}</p>
          <ul class="lists-edit">${lists.map(([n, c]) => `<li><span dir="auto">${esc(n)}</span><small>${L.count(c, 'book')}</small><button class="ib sm" data-ren="${esc(n)}" aria-label="${L('غيّر الاسم', 'Rename', 'أعد التسمية')}">${icon('edit')}</button><button class="ib sm" data-rm="${esc(n)}" aria-label="${L('امسح الرف', 'Delete shelf', 'احذف الرف')}">${icon('trash')}</button></li>`).join('')}</ul>`
        : V.empty(L('لسه معندكش رفوف', 'No shelves yet', 'لا رفوف بعد'), L('افتح أي كتاب ودوس «عدّل» ← «رفوفي».', 'Open any book and tap Edit → “My shelves”.', 'افتح أي كتاب واضغط «عدّل» ← «رفوفي».')),
      onMount: (body, api) =>
        body.addEventListener('click', async (e) => {
          const r = e.target.closest('[data-ren]');
          const d = e.target.closest('[data-rm]');
          if (r) {
            const old = r.dataset.ren;
            // notes63 B10-8: the rename is saved from the prompt, which stays open with what was typed until it is
            // saved (a failed one's toast says why); then this sheet closes too (B9-7)
            const name = await V.ask(L('الاسم الجديد للرف', 'New name for the shelf', 'الاسم الجديد للرف'), old, (nm) => (nm === old ? null : rewrite((ls) => (ls.includes(old) ? [...new Set(ls.map((x) => (x === old ? nm : x)))] : ls))));
            if (!name || name === old) return;
            api.close();
            U.toast(L('اتغيّر اسم الرف', 'Shelf renamed', 'تمت إعادة تسمية الرف'));
          }
          if (d) {
            const old = d.dataset.rm;
            if (!(await V.confirm(L(`هتمسح رف «⁨${esc(old)}⁩». الكتب نفسها هتفضل في مكتبتك.`, `Delete the “<bdi>${esc(old)}</bdi>” shelf? The books stay on your shelf.`, `ستحذف رف «⁨${esc(old)}⁩». تبقى الكتب نفسها في مكتبتك.`), L('امسحه', 'Delete', 'احذفه'), true))) return;
            await V.sheetSave(d, api, () => rewrite((ls) => (ls.includes(old) ? ls.filter((x) => x !== old) : ls))); // B9-7
          }
        }),
    });
  };
  /* A one-line question in a sheet; resolves to the text, or null. notes63 B10-8: with `save`, the sheet runs
     save(text) itself (V.sheetSave) and closes only once it is saved; a failed save keeps it open with the text. */
  V.ask = V.ask || ((label, value = '', save = null) =>
    new Promise((res) => {
      let done = false;
      const api = V.sheet({
        title: label,
        html: `<form class="form" id="ask-f"><input id="ask-v" maxlength="40" dir="auto" value="${esc(value)}" autofocus><div class="row-btns end"><button class="btn">${icon('check')}${L('تمام', 'OK', 'حسنًا')}</button></div></form>`,
        onMount: (body) =>
          body.addEventListener('submit', async (e) => {
            e.preventDefault();
            const v = body.querySelector('#ask-v').value.trim();
            if (save && v) {
              if (await V.sheetSave(body.querySelector('#ask-f .btn'), api, async () => {
                await save(v);
                done = true;
              })) res(v);
              return;
            }
            done = true;
            api.close();
            res(v || null);
          }),
      });
      api.onClose = () => !done && res(null);
    }));

  V.actions['shelf-of'] = (a) => {
    // usage.js: another member's shelf opened from a chip (not the one already shown, not mine)
    const cur = (V.state.route === 'shelf' && (V.state.opts || {}).uid) || S.me;
    if (a.dataset.uid && a.dataset.uid !== S.me && a.dataset.uid !== cur && A.Use) A.Use.hit('sh.friend');
    V.go('shelf', { uid: a.dataset.uid });
  };
  V.actions['shelf-tab'] = (a) => V.go('shelf', { uid: a.dataset.uid, st: a.dataset.st, sort: (V.state.opts || {}).sort });
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'sh-q' || V.state.route !== 'shelf') return;
    V.state.opts = Object.assign({}, V.state.opts, { q: e.target.value, n: 0 });
    V.render();
  });
  document.addEventListener('change', (e) => {
    if (e.target.id !== 'sh-sort' || V.state.route !== 'shelf') return;
    V.state.opts = Object.assign({}, V.state.opts, { sort: e.target.value, n: 0 });
    V.render();
  });
  V.actions['shelf-add'] = () => (A.Use && A.Use.hit('sh.add'), V.shelfForm());
  V.actions['bulk-shelf'] = () => V.bulkShelf();
  // the ways to add a book together first («ضيف كتاب لوحدي» comes from v-books.js with `add`), then after a gap
  // «رفوفي» and the rest («دفتر اقتباساتي») (shelf-p-4)
  V.actions['shelf-more'] = () => {
    const extra = V.menuItems('shelf', { uid: S.me });
    V.menu([
      { ic: 'list', t: L('ضيف كذا كتاب', 'Add several', 'أضف عدة كتب'), fn: () => V.bulkShelf() },
      ...extra.filter((x) => x.add),
      { ic: 'download', t: L('استورد من Goodreads', 'Import from Goodreads'), fn: () => V.importShelf() },
      { ic: 'layers', t: L('رفوفي', 'My shelves', 'رفوفي'), fn: () => V.manageLists(), cls: 'mi-gap' },
      { ic: 'share', t: L('صدّر مكتبتي', 'Export my shelf', 'صدّر مكتبتي'), fn: () => V.shelfExport() }, // B14-6
      ...extra.filter((x) => !x.add),
    ]);
  };
  V.actions['shelf-item'] = (a) => {
    const o = V.state.opts || {};
    const uid = o.uid && S.members.has(o.uid) ? o.uid : S.me; // B8-16: as the screen chose it (a member who left: mine)
    const it = V.shelfItems(uid).find((x) => x.id === a.dataset.id);
    if (it) V.shelfDetail(uid, it);
  };

  /* notes63 B9-2: what my stored item lacks of what the shelf shows for it, when V.shelfItems shows it as a circle book
     (B8-1, B9-2): the link, «قريته» with the circle's finish month, an earlier read moved into `reads`. Any save of the
     item writes it too (V.saveShelfItem, the Goodreads import), so the stored item says what the screen said. */
  V.shelfLinkPatch = (id) => {
    const st = (((S.shelf.get(S.me) || {}).items) || {})[id];
    const shown = st && V.shelfItems(S.me).find((x) => x.id === id);
    // notes63 B10-2: only a finished circle book is stored linked; while the circle reads it the merge stays display only
    // (B8-1), so an item of a book I leave later is not stuck as the circle's
    if (!shown || shown.virtual || !shown.together || shown.status !== 'read') return {};
    const p = {};
    if (st.together !== shown.together) p.together = shown.together;
    if (st.status !== 'read') p.status = 'read';
    if (String(st.finished || '') !== String(shown.finished || '')) p.finished = shown.finished || '';
    if (JSON.stringify(st.reads || []) !== JSON.stringify(shown.reads || [])) p.reads = shown.reads || [];
    return p;
  };

  V.saveShelfItem = async (id, item) => {
    if (!D.canWrite()) return;
    const iid = id || D.newId();
    const isNew = !id || String(id).startsWith('tg-');
    const realId = String(iid).startsWith('tg-') ? D.newId() : iid;
    const prev = id && S.shelf.get(S.me) && S.shelf.get(S.me).items ? S.shelf.get(S.me).items[id] : null;
    const link = prev ? V.shelfLinkPatch(id) : {}; // B9-2: what is shown is what is saved (the caller's fields win)
    // B10-6: the details a hidden copy lent this item, now saved on it, are let go on the copy
    const hid = (prev && (V.shelfItems(S.me).find((x) => x.id === id) || {}).hid) || [];
    const LENT = { tags: [], lists: [], pages: 0, rating: 0, review: '' };
    const lent = Object.keys(LENT).filter((k) => k in item);
    let revGain = null;
    await D.mutate(`shelf/${S.me}`, () => {
      const cur = S.shelf.get(S.me) || {};
      const items = Object.assign({}, cur.items || {});
      const base = items[realId] || {};
      items[realId] = V.clean(Object.assign({}, base, link, item, { at: base.at || U.nowIso(), updatedAt: U.nowIso() }));
      /* notes63 B14-2: when a book moved into «قريته» (`readAt`) and when its stars or words last changed (`rateAt`):
         the circle's news reads them (older apps keep them as they are and never write them) */
      const fin = items[realId];
      if (fin.status === 'read' && base.status && base.status !== 'read') fin.readAt = U.nowIso();
      const rv = (x) => `${+x.rating || 0}|${String(x.review || '').trim()}`;
      if ((+fin.rating > 0 || String(fin.review || '').trim()) && rv(fin) !== rv(base)) fin.rateAt = U.nowIso();
      // notes63 B14-3: the day its words first became a review (the review XP's day; edits never move it)
      if (G.isReview && G.isReview(fin) && !G.isReview(base)) fin.revAt = U.nowIso();
      /* B11-2: only what the copy really lent: tags and «رفوفي» (their union is shown and saved), pages, stars and
         words only where the stored item had none (else the copy's were never shown nor saved anywhere) or where this
         save empties them («امسح تقييمي»: the copy's would show through); only fields the copy has, and only while
         the item stays «قريته» (out of it, the copy shows again as it was) */
      const has = (h, k) => (Array.isArray(h[k]) ? h[k].length > 0 : k === 'review' ? !!String(h[k] || '').trim() : +h[k] > 0);
      const lentBy = lent.filter((k) => k === 'tags' || k === 'lists' || !(prev && has(prev, k)) || !has(item, k));
      if (lentBy.length && items[realId].status === 'read') for (const c of hid) {
        const h = items[c];
        const drop = h ? lentBy.filter((k) => has(h, k)) : [];
        if (drop.length) items[c] = Object.assign({}, h, ...drop.map((k) => ({ [k]: LENT[k] })), { updatedAt: U.nowIso() });
      }
      // B14-3: the XP pop-up says what game.js will count (once per book, a few a day)
      if (G.reviewXp) revGain = G.reviewXp(Object.entries(items)).has(realId) && !G.reviewXp(Object.entries(cur.items || {})).has(realId);
      return { items };
    });
    const gain = (isNew && item.status === 'read' ? G.XP.shelf : 0) + ((revGain === null ? item.review && item.review.length >= 20 && !(prev && prev.review && prev.review.length >= 20) : revGain) ? G.XP.review : 0);
    U.chime('soft');
    if (gain) U.xpPop(gain, L('مكتبتي', 'My shelf'));
    else U.toast(L('اتحفظ في مكتبتك', 'Saved to your shelf', 'تم الحفظ في مكتبتك'));
  };

  /* notes63 B8-3: a save from a sheet: its button is busy until the save lands, and the sheet closes only then. A
     failed save keeps the sheet open with everything in it (the write's own toast says why: «ماتحفظش…»). */
  V.sheetSave = async (btn, api, fn) => {
    if (btn && btn.disabled) return false;
    if (btn) {
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
    }
    try {
      await fn();
    } catch (e) {
      return false;
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.removeAttribute('aria-busy');
      }
    }
    api.close();
    return true;
  };

  /* notes63 B10-2: the circle would bring this item of its book back as its own (a 'tg-' or 'rd-' row): the member
     finished the book, or the circle reads it now and so do they. Only then is the item the circle's: its sheet's
     «افتح الكتاب» alone, no «شيله», the locked form. An item linked to a book they left keeps its normal ways. */
  const circleBack = (it, uid) => {
    const b = it && it.together ? S.books.get(it.together) : null;
    // (B11-4: a «قريته» item beside a book read now is an earlier read: the circle shows the book read now as 'rd-')
    return !!b && (!!(D.prog(b.id, uid) || {}).finished || (it.status !== 'read' && (b.status || 'reading') === 'reading' && G.reads(b, uid)));
  };

  V.shelfForm = (it = null) => {
    // B8-6: a new «قريته» book starts with this month (no month: it never counted in the year's challenge)
    const month = U.today().slice(0, 7);
    const v = it || { status: 'read', rating: 0, tags: [], finished: month };
    /* notes63 B9-4: my item of a book of this circle (rated, or my own item matched by title, B8-1) keeps its title,
       author, status and dates from the circle (B8-5): the form shows them as words, without the search, the cover,
       «الحالة» and «خلّصته إمتى؟»; the stars, words, pages, tags and «رفوفي» stay editable */
    const lockB = it && !it.virtual && circleBack(it, S.me) ? S.books.get(it.together) : null; // B10-2: only one the circle brings back
    const lock = !!lockB;
    // a year alone (bulk add, Goodreads) or a day can't show in the month box: the month box shows a day's month,
    // a year is a line under it with «امسح»; either is kept as it is unless the box is changed
    const fin0 = finOk(v.finished) ? String(v.finished) : ''; // B9-10: an old broken date shows (and saves) as none
    V.sheet({
      // ui-text r4 (me-r4-8): «ضيف كتاب» (the sheet opens from «مكتبتي»: «لمكتبتك» said it twice)
      title: it ? L('عدّل الكتاب', 'Edit book') : L('ضيف كتاب', 'Add a book', 'أضف كتابًا'),
      // under the search, the name and author with the cover beside them at the end side, from the name's box to the
      // author's (the labels start at the page's edge like «الحالة», shelf-r7-1; the cover's own row pushed «رأيك في
      // الكتاب» under «احفظ», shelf-r6-3)
      html: `${A.B && !lock ? A.B.box('sf-bs') : ''}<form id="sf-form" class="form${lock ? ' sf-locked' : ''}">
        ${lock ? `<div class="sf-lock">${V.cover(lockB, 'xs')}<span class="sf-lock-t"><b dir="auto">${esc(v.title)}</b><span class="sf-lock-l">${v.author ? `<small class="muted" dir="auto">${esc(v.author)}</small>` : ''}${/* B12-10: a small gold pill beside the author (was its own line «اسمه وحالته من الحلقة») */ `<small class="sf-lock-p" title="${esc(L('اسمه وحالته من الحلقة', 'Its title and status come from the circle', 'اسمه وحالته من الحلقة'))}">${icon('users')}${L('من الحلقة', 'From the circle', 'من الحلقة')}</small>`}</span></span></div>` : `<div class="sf-top"><div class="sf-names">
          <label for="sf-title">${L('اسم الكتاب', 'Title')}</label><input id="sf-title" required maxlength="140" dir="auto" value="${esc(v.title || '')}" autofocus>
          <label for="sf-author">${L('المؤلف', 'Author')}</label><input id="sf-author" maxlength="100" dir="auto" value="${esc(v.author || '')}"></div>${A.B ? A.B.coverField('sf-cover', v.cover, v.title, { chip: true }) : ''}</div>
        <span class="lbl">${L('الحالة', 'Status')}</span>
        <div class="seg-pick">${Object.entries(STATUS).map(([k, t]) => `<label class="sp${v.status === k ? ' on' : ''}"><input type="radio" name="sf-status" value="${k}" ${v.status === k ? 'checked' : ''}><span>${L(...t)}</span></label>`).join('')}</div>`}
        <div class="sf-rate"><span class="lbl">${L('تقييمك', 'Your rating')}</span>${V.stars(v.rating || 0, true, 'sf-stars')}</div>
        <div class="grid2">${lock ? '' : `<div class="sf-fin-w"${/* B12-8: only a read book has a finish date: the box shows with «قريته» */ v.status === 'read' ? '' : ' hidden'}><label for="sf-fin">${L('خلّصته إمتى؟', 'Finished when?', 'متى أنهيته؟')}</label><input id="sf-fin" type="month" max="${month}" value="${esc(/^\d{4}-\d{2}/.test(fin0) ? fin0.slice(0, 7) : '')}">${/^\d{4}$/.test(fin0) ? `<small class="sf-fin-y muted">${L(`سنة ${L.num(+fin0, { useGrouping: false })}`, `Year ${fin0}`, `سنة ${L.num(+fin0, { useGrouping: false })}`)} <button type="button" class="lnk sm" data-fin-clear>${L('امسح', 'Clear', 'امسح')}</button></small>` : ''}</div>`}
          <div><label for="sf-pages">${L('عدد الصفحات', 'Pages')}</label><input id="sf-pages" type="number" min="0" max="20000" value="${esc(v.pages || '')}"></div></div>
        <label for="sf-review">${L('رأيك في الكتاب', 'Your review')} <small class="sf-xp">${L.xp(G.XP.review)}</small></label><textarea id="sf-review" rows="3" maxlength="${U.MAX.review}" dir="auto">${esc(v.review || '')}</textarea>
        <span class="lbl">${L('تصنيف', 'Tags')}</span>
        <div class="chips wrap" id="sf-tags">${TAGS.map(([k]) => `<button type="button" class="chip${(v.tags || []).includes(k) ? ' on' : ''}" data-tag="${k}">${tagName(k)}</button>`).join('')}</div>
        <span class="lbl">${L('رفوفي', 'My shelves', 'رفوفي')}</span>
        <div class="chips wrap" id="sf-lists">${[...new Set([...V.shelfLists(S.me).map(([n]) => n), ...(v.lists || [])])].map((n) => `<button type="button" class="chip${(v.lists || []).includes(n) ? ' on' : ''}" data-list="${esc(n)}"><span dir="auto">${esc(n)}</span></button>`).join('')}
          <span class="sf-newlist"><input id="sf-list-new" maxlength="40" dir="auto" placeholder="${L('رف جديد: «كلاسيكيات»…', 'New shelf: “Classics”…', 'رف جديد: «كلاسيكيات»…')}" aria-label="${L('اسم رف جديد', 'New shelf name', 'اسم رف جديد')}"><button type="button" class="chip" data-addlist aria-label="${L('ضيف الرف', 'Add shelf', 'أضف الرف')}">${icon('plus')}</button></span></div>
        <div class="row-btns end"><button class="btn">${icon('check')}${L('احفظ', 'Save')}</button></div></form>`,
      onMount: (body, api) => {
        V.bindStars(body);
        if (A.B && !lock) {
          const title = () => body.querySelector('#sf-title').value;
          A.B.bindCover(body, 'sf-cover', title);
          // a made-up cover shows the name as it is typed, as the shelf will (a blank slab before, shelf-r7-1)
          body.querySelector('#sf-title').addEventListener('input', () => {
            if (!A.B.coverValue(body, 'sf-cover') && !A.B.coverBusy(body, 'sf-cover')) A.B.setCover(body, 'sf-cover', '', title());
          });
          A.B.bind(body, 'sf-bs', (b) => {
            body.querySelector('#sf-title').value = b.title;
            body.querySelector('#sf-author').value = b.author;
            if (b.pages) body.querySelector('#sf-pages').value = b.pages;
            if (b.cover) A.B.setCover(body, 'sf-cover', b.cover, b.title);
            body.querySelector('#sf-title').focus();
          });
        }
        const addList = () => {
          const inp = body.querySelector('#sf-list-new');
          const n = inp.value.trim().slice(0, 40);
          if (!n) return;
          let chip = [...body.querySelectorAll('#sf-lists [data-list]')].find((x) => x.dataset.list === n);
          if (!chip) {
            chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'chip';
            chip.dataset.list = n;
            chip.innerHTML = `<span dir="auto">${esc(n)}</span>`;
            body.querySelector('.sf-newlist').before(chip);
          }
          chip.classList.add('on');
          inp.value = '';
        };
        body.addEventListener('click', (e) => {
          const t = e.target.closest('[data-tag]');
          if (t) t.classList.toggle('on');
          const l = e.target.closest('[data-list]');
          if (l) l.classList.toggle('on');
          if (e.target.closest('[data-addlist]')) addList();
        });
        body.addEventListener('keydown', (e) => {
          if (e.target.id === 'sf-list-new' && e.key === 'Enter') {
            e.preventDefault();
            addList();
          }
        });
        let finSet = false; // the month box was changed (or the year cleared): what it holds is the date now
        const finBox = body.querySelector('#sf-fin');
        if (finBox) ['input', 'change'].forEach((ev) => finBox.addEventListener(ev, () => (finSet = true)));
        body.addEventListener('click', (e) => {
          if (!e.target.closest('[data-fin-clear]')) return;
          finSet = true;
          finBox.value = '';
          e.target.closest('.sf-fin-y').remove();
        });
        body.addEventListener('change', () => {
          body.querySelectorAll('.seg-pick .sp').forEach((l) => l.classList.toggle('on', l.querySelector('input').checked));
          // B12-8: «خلّصته إمتى؟» only beside «قريته» (what the box holds stays: the save rules below are unchanged)
          const fw = body.querySelector('.sf-fin-w');
          const st = body.querySelector('input[name=sf-status]:checked');
          if (fw && st) fw.hidden = st.value !== 'read';
        });
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          const more = {
            pages: +body.querySelector('#sf-pages').value || 0,
            rating: +body.querySelector('#sf-stars').dataset.v || 0,
            review: body.querySelector('#sf-review').value.trim(),
            tags: [...body.querySelectorAll('#sf-tags .chip.on')].map((x) => x.dataset.tag),
            lists: [...new Set([...body.querySelectorAll('#sf-lists .chip.on')].map((x) => x.dataset.list).concat(body.querySelector('#sf-list-new').value.trim() ? [body.querySelector('#sf-list-new').value.trim().slice(0, 40)] : []))],
          };
          // B9-4: a circle book's item saves only what the form shows (its link, status and dates: V.saveShelfItem)
          if (lock) return V.sheetSave(body.querySelector('#sf-form > .row-btns .btn'), api, () => V.saveShelfItem(it.id, more));
          const title = body.querySelector('#sf-title').value.trim();
          if (!title) return;
          if (A.B && A.B.coverBusy(body, 'sf-cover')) return U.toast(A.B.coverWaitMsg(), 'warn'); // B8-12
          const item = Object.assign({
            title,
            author: body.querySelector('#sf-author').value.trim(),
            status: (body.querySelector('input[name=sf-status]:checked') || {}).value || 'read',
            finished: finSet ? finBox.value : fin0,
          }, more);
          // notes63 B9-6: a book taken out of «قريته» keeps its finish as a past read (`reads`, as «قريته تاني» does);
          // one put into «قريته» with an empty month is finished this month (else it never counted in the year)
          const was = String(item.finished || '');
          if (it && it.status === 'read' && item.status !== 'read' && finOk(was)) item.reads = [...(it.reads || []), { finished: was }];
          // notes63 B10-4: back into «قريته» with an empty month after a past read: that read comes back as its date (a
          // status picked by mistake and put back adds no read; a real second read has «قريته تاني»)
          const past = (it && it.reads) || [];
          if (it && it.status !== 'read' && item.status === 'read' && !was) {
            if (past.length) Object.assign(item, { finished: String(past[past.length - 1].finished || ''), reads: past.slice(0, -1) });
            else item.finished = month;
          }
          if (item.status !== 'read') item.finished = ''; // B8-6: only a read book has a finish date (earlier reads stay in `reads`)
          if (A.B) {
            // notes63 B10-1: the circle book's data: cover the item shows (B9-12, a PDF's page up to 90 KB) is not
            // saved into it (a shelf row takes 32 KB): untouched, its own stored cover stays
            const cv = A.B.coverValue(body, 'sf-cover');
            item.cover = it && cv === v.cover && /^data:/i.test(cv) ? String(((((S.shelf.get(S.me) || {}).items) || {})[it.id] || {}).cover || '') : cv;
          }
          if (it && it.together) item.together = it.together;
          if (!it) {
            const dup = A.Imp.bookIndex(V.shelfItems(S.me)).get(item);
            if (dup && !(await V.confirm(L(`«⁨${esc(dup.title)}⁩» موجود في مكتبتك (${esc(L(...STATUS[dup.status]))}). تضيفه تاني؟`, `“<bdi>${esc(dup.title)}</bdi>” is already on your shelf (${esc(STATUS[dup.status][1])}). Add it again?`, `«⁨${esc(dup.title)}⁩» موجود في مكتبتك (${esc(L(...STATUS[dup.status]))}). هل تضيفه مرة أخرى؟`), L('ضيفه', 'Add it', 'أضفه')))) return;
          }
          await V.sheetSave(body.querySelector('#sf-form > .row-btns .btn'), api, () => V.saveShelfItem(it ? it.id : null, item));
        });
      },
    });
  };

  V.bulkShelf = () => {
    V.sheet({
      title: L('ضيف الكتب اللي قريتها', 'Add books you have read', 'أضف الكتب التي قرأتها'),
      html: `<p class="muted">${L('كتاب في كل سطر: «العنوان - المؤلف».', 'One book per line: “Title - Author”.', 'كتاب في كل سطر: «العنوان - المؤلف».')}</p>
        <textarea id="bulk-text" rows="8" dir="auto" autofocus placeholder="${L('ثلاثية غرناطة - رضوى عاشور\nعبقرية عمر - العقاد\nالأيام - طه حسين', 'Atomic Habits - James Clear\nSapiens - Yuval Noah Harari')}"></textarea>
        <p class="muted sm" id="bulk-skip" hidden></p>
        <div class="grid2"><div><label for="bulk-status">${L('الحالة', 'Status')}</label><select id="bulk-status"><option value="read">${L('قريته', 'Read', 'قرأته')}</option><option value="want">${L('عايز أقرأه', 'Want to read', 'أريد قراءته')}</option></select></div><div><label for="bulk-year">${L('سنة القراية (اختياري)', 'Year read (optional)', 'سنة القراءة (اختياري)')}</label><input id="bulk-year" type="number" min="1950" max="${new Date().getFullYear()}" placeholder="${L.num(new Date().getFullYear(), { useGrouping: false })}"></div></div>
        <p class="muted sm" id="bulk-count"></p>
        <div class="row-btns end"><button class="btn" data-bulk>${icon('check')}${L('ضيفهم', 'Add them', 'أضفها')}</button></div>`,
      onMount: (body, api) => {
        // notes63 B10-9: a pasted list's bullet («- », «– », «• », «* ») comes off a line before it is split
        const lines = () =>
          body
            .querySelector('#bulk-text')
            .value.split('\n')
            .map((l) => l.trim().replace(/^[‎‏‪-‮⁦-⁩]+/, '').replace(/^[-–•*]\s*/, '')) // B11-6: direction marks first
            .filter(Boolean)
            .slice(0, 200)
            .map((l) => {
              // notes63 B9-9: a separator at the start of the line («— مؤلف», «| مؤلف»; a leading «-» is a bullet since
              // B10-9) splits too, so its title is empty and the line is dropped
              const m = l.split(/(?:^|\s+)[-–—|](?:\s+|$)/);
              return { title: m[0].trim().slice(0, 140), author: (m[1] || '').trim().slice(0, 100) };
            });
        const parse = () => lines().filter((r) => r.title); // B8-7: «— مؤلف» alone is no book
        body.addEventListener('input', () => {
          const all = lines();
          const n = all.filter((r) => r.title).length;
          // B10-9: the lines still left out (no title) are said under the box
          const skip = body.querySelector('#bulk-skip');
          skip.hidden = all.length === n;
          skip.textContent = all.length > n ? L(`سطور مش هتتضاف (من غير اسم كتاب): ${L.num(all.length - n)}`, `Left out (no title): ${all.length - n} ${all.length - n === 1 ? 'line' : 'lines'}`, `أسطر لن تُضاف (بلا عنوان): ${L.num(all.length - n)}`) : '';
          const st = body.querySelector('#bulk-status').value;
          body.querySelector('#bulk-count').textContent = n ? L(`${L.count(n, 'book')}${st === 'read' ? ` • ${L.xp(n * G.XP.shelf)}` : ''}`, `${n} books${st === 'read' ? ` • +${n * G.XP.shelf} XP` : ''}`) : '';
        });
        body.addEventListener('click', async (e) => {
          if (!e.target.closest('[data-bulk]')) return;
          const rows = parse();
          if (!rows.length) return;
          const status = body.querySelector('#bulk-status').value;
          // B8-7: the year only for «قريته», and only as four digits from 1950 to this year (the box isn't a form's
          // field and turns to text in Arabic, so nothing else checks it; a broken one made the book's sheet throw)
          const y0 = String(body.querySelector('#bulk-year').value || '').trim();
          const yMax = new Date().getFullYear();
          if (status === 'read' && y0 && !(/^\d{4}$/.test(y0) && +y0 >= 1950 && +y0 <= yMax)) {
            return U.toast(L(`السنة تبقى ٤ أرقام من ${L.num(1950, { useGrouping: false })} لحد ${L.num(yMax, { useGrouping: false })}`, `The year is four digits, 1950 to ${yMax}`, `السنة أربعة أرقام من ${L.num(1950, { useGrouping: false })} إلى ${L.num(yMax, { useGrouping: false })}`), 'warn');
          }
          const y = status === 'read' ? y0 : '';
          const t = U.nowIso();
          const ok = await V.sheetSave(e.target.closest('[data-bulk]'), api, () =>
            D.mutate(`shelf/${S.me}`, () => {
              const cur = S.shelf.get(S.me) || {};
              const items = Object.assign({}, cur.items || {});
              for (const r of rows) items[D.newId()] = { title: r.title, author: r.author, status, finished: y ? String(y) : '', rating: 0, review: '', tags: [], pages: 0, at: t, updatedAt: t };
              return { items };
            }));
          if (!ok) return;
          U.chime('ok');
          if (status === 'read') U.xpPop(rows.length * G.XP.shelf, L.count(rows.length, 'book'));
          V.go('shelf', { st: status });
        });
      },
    });
  };

  // (finOk, B8-7: a date the sheet can write; an old broken one is left out, so its sheet still opens; it is above
  // V.shelfItems since B9-2)
  V.shelfDetail = (uid, it) => {
    const mine = uid === S.me;
    const book = it.together ? S.books.get(it.together) : null;
    // Others in the circle with the same book on their shelf (or finished together).
    const copy = (u) => A.Imp.bookIndex(V.shelfItems(u)).get(it);
    const others = D.memberIds()
      .filter((u) => u !== uid)
      .map((u) => ({ u, x: copy(u) }))
      .filter((o) => o.x);
    const month = U.today().slice(0, 7);
    const myCopy = mine ? null : copy(S.me);
    // the sheet ends with its main step, full width (shelf-r3-7): «قريته تاني» (a blue button with the lip), the
    // status moves, or «عايز أقرأه» on a friend's book; above it «عدّل» and the red-tinted «شيله» as an equal pair,
    // and «اقترحه على الحلقة» full width under them
    const mineW = mine && D.canWrite();
    /* ui-text r3 (me-r3-1): a book I read: «عدّل» (rating, review) is the common step, so it is the blue full-width
       button at the foot; «قريته تاني» (rare) joins the red-tinted «شيله» as the quiet pair above it */
    const readMine = mineW && !it.virtual && it.status === 'read';
    // B7-1: a circle book the member reads now ('rd-'): its way is the book's page, for me and for a friend (no
    // rating, no removing, no «عايز أقرأه»: it is the circle's book). notes63 B9-1: my own item of that book (linked,
    // or the same title+author, B8-1) is the circle's too while the circle reads it: the same sheet
    // notes63 B10-2: only while the circle would bring it back (I finished it, or the circle and I read it now)
    const back = circleBack(it, uid);
    const live = back && it.status === 'reading' && (book.status || 'reading') === 'reading';
    /* B8-5: a book of this circle is edited as a circle book: «قيّم الكتاب» / «عدّل» open its rating sheet (stars and
       words, V.rateTogether), never the full form where its status or title could un-finish or rename it; «شيله» on
       my rated one is «امسح تقييمي» (the book stays: the circle's finish or reading brings it back) */
    const circ = !!(it.together && S.books.has(it.together));
    const unrate = back && !it.virtual && (+it.rating > 0 || !!String(it.review || '').trim()); // B10-2: else a plain «شيله»
    const editB = (cls) => `<button class="btn${cls}" data-edit>${icon('edit')}${it.virtual ? L('قيّم الكتاب', 'Rate it') : L('عدّل', 'Edit')}</button>`;
    /* notes67 sheets r3/r4 (judges): a book I read: «قريته تاني» | «اقترحه على الحلقة» as one row of quiet tiles, then
       the compact red-tinted «شيله» on its own row, then the blue «عدّل» full width at the foot; delete keeps its confirm */
    const delB = mineW && !live && /* B9-5: an unrated circle book has nothing to remove: it stays, it is the circle's */ !it.virtual && (!back || unrate) ? `<button class="btn ghost" data-del>${icon('trash')}${unrate ? L('امسح تقييمي', 'Clear my rating', 'امسح تقييمي') : L('شيله', 'Remove', 'احذفه')}</button>` : '';
    const move = live ? `<button class="btn" data-book>${icon('book')}${L('افتح الكتاب', 'Open the book', 'افتح الكتاب')}</button>`
      : mineW && !it.virtual
      ? `${it.status === 'want' ? `<button class="btn" data-move="reading">${icon('play', 'flip-rtl')}${L('بدأت أقرأه', 'Started it', 'بدأت قراءته')}</button>` : ''}${it.status === 'dnf' ? `<button class="btn" data-move="reading">${icon('play', 'flip-rtl')}${L('رجعت أقرأه', 'Reading it again', 'عدت إلى قراءته')}</button>` : ''}${it.status === 'want' || it.status === 'reading' ? `<button class="btn jade" data-move="read">${icon('check')}${L('خلّصته', 'Finished it', 'أنهيته')}</button>` : ''}${it.status === 'reading' ? `<button class="btn ghost" data-move="dnf">${icon('close')}${L('سبته', 'Didn’t finish', 'لم أكمله')}</button>` : ''}${readMine ? delB + editB('') : ''}`
      // B8-4: a friend's book I already have: my status (a tap opens my item) instead of «عايز أقرأه»
      // notes63 B12-7: said plainly, «عندك في «عايز أقرأه»» with › (a tap opens my copy; the owner didn't follow «في مكتبتك: …»)
      : !mine && D.canWrite() ? (myCopy ? `<button class="btn ghost sd-mine" data-mycopy aria-label="${esc(L(`عندك في «${L(...STATUS[myCopy.status])}» — افتحه`, `You have it in “${STATUS[myCopy.status][1]}” — open it`, `لديك في «${L(...STATUS[myCopy.status])}» — افتحه`))}">${icon('check')}<span>${L(`عندك في «${L(...STATUS[myCopy.status])}»`, `You have it: ${STATUS[myCopy.status][1]}`, `لديك في «${L(...STATUS[myCopy.status])}»`)}</span>${icon('fwd', 'flip-rtl sd-mine-go')}</button>` : `<button class="btn" data-want>${icon('bookmark')}${L('عايز أقرأه', 'I want to read it', 'أريد قراءته')}</button>`) : '';
    /* n68 (owner: «the sizes are not consistent»): when the foot has all four («قريته تاني», «اقترحه على الحلقة», «عدّل»,
       «شيله»), one wrapper lays them out as a 2×2 grid of equal tiles (index.html `.sd-foot4`); the two rows keep their
       classes */
    const four = !live && readMine && !!delB && D.canWrite() && !inCircle(it);
    const acts = `${mineW && !live ? `${readMine ? `<button class="btn ghost" data-reread>${icon('refresh')}${L('قريته تاني', 'Read it again', 'قرأته مرة أخرى')}</button>` : editB(' ghost')}${readMine ? '' : delB}` : ''}${D.canWrite() && !inCircle(it) ? `<button class="btn ghost" data-prop>${icon('vote')}${L('اقترحه على الحلقة', 'Suggest to the circle')}</button>` : ''}`; // (B8-16's «صفحة الكتاب» is a pill in the sheet's head since B12-9)
    // notes63 B12-9: a way to the book (its reviews, notes, «ذكرى الكتاب») as a pill on the head's row, beside ✕, not a
    // full-width row of its own; a book read now has «افتح الكتاب» already
    const pageW = L('صفحة الكتاب', "The book's page", 'صفحة الكتاب');
    // n68 أفكار ٤٢: its words in a span, so a narrow head with my stars in the pill keeps the icon alone (n67-me.css)
    const pageBtn = inCircle(it) && !live ? `<button type="button" class="pill sd-page" aria-label="${pageW}" title="${pageW}">${icon('book')}<span class="sd-page-w">${pageW}</span></button>` : '';
    /* n68 أفكار ٤٢: the stars live in the status pill («✓ قريته ★★★★★»), the only place the sheet shows them (they
       were a line under the author). On a book I read they are buttons: a tap saves my rating at once (the same star
       again clears it), through the circle book's rating for a book of this circle (V.saveTogetherRate: my words
       stay), else on the item. Someone else's, or a book not read, shows its stars when it has some, to read only */
    const rateHere = mineW && it.status === 'read' && !live && (!it.virtual || circ);
    const r0 = +it.rating || 0;
    const pillStars = rateHere ? V.stars(r0, true, 'sd-rate').replace(/aria-label="[^"]*"/, `aria-label="${esc(L('تقييمك', 'Your rating', 'تقييمك'))}"`) /* the group's own label (its first) */ : r0 ? V.stars(r0) : '';
    V.sheet({
      // the status is a small pill on the title's side, ✕ alone at the other end; «✓ قريته» green-tinted (shelf-r4-5),
      // so the book's title (24px Naskh) still leads the sheet (shelf-r3-8)
      title: `<span class="sd-st${it.status === 'read' ? ' read' : ''}${pillStars ? ' has-st' : ''}">${it.status === 'read' ? icon('check') : ''}<span class="sd-st-w">${esc(stWord(it.status, mine))}</span>${pillStars}</span>`, // B14-4: a friend's in neutral words
      cls: 'sd-sheet',
      // the cover about as tall as the words beside it (a 45px hole was left under them, shelf-r7-4); a book read with
      // the circle has the list's gold 👥 badge on its corner
      html: `<div class="sd"><span class="sd-cv">${V.coverTap(book ? V.cover(book, 'md') : V.coverOf ? V.coverOf(it, 'md') : V.genCover(it.title, it.author, 'md'), it.title)}${inCircle(it) ? `<span class="sl-tg" role="img" aria-label="${tgWord(it)}" title="${tgWord(it)}">${icon('users')}</span>` : ''}</span>
        <div class="sd-info"><h2 dir="auto">${esc(it.title)}</h2>${it.author ? `<p class="muted" dir="auto">${esc(it.author)}</p>` : ''}
          <div class="meta-chips">${it.finished && it.status === 'read' && finOk(it.finished) ? `<span>${icon('calendar')}${it.finished.length === 4 ? L.num(+it.finished, { useGrouping: false }) : L.monthYear(it.finished)}</span>` : ''}${it.pages ? `<span>${icon('scroll')}${L.count(+it.pages, 'page')}</span>` : ''}${/* «قريناه سوا» only when no «في الحلقة» section says it (it was a chip, the list's 👥 badge and the section,
            shelf-r6-6) */ inCircle(it) && !others.length ? `<span class="gold-t">${icon('users')}${tgWord(it)}</span>` : ''}${(it.tags || []).map((t) => `<span>${tagName(t)}</span>`).join('')}${(it.lists || []).map((n) => `<span class="sd-list">${icon('layers')}<span dir="auto">${esc(n)}</span></span>`).join('')}</div>
          ${it.reads && it.reads.length ? `<p class="sd-reads">${icon('refresh')}${readTimes(readsOf(it), mine)}<small>${[...it.reads.map((r) => r && r.finished), it.finished].filter(finOk).map((f2) => (f2.length === 4 ? L.num(+f2, { useGrouping: false }) : L.monthYear(f2))).join(' • ')}</small></p>` : ''}
        </div></div>
        ${it.review ? `<blockquote class="review" dir="auto">${esc(it.review)}</blockquote>` : ''}
        ${/* one line per friend: face, name, stars; their status only when it isn't «قريته» (the heading says the
             rest, and that we read it together) */ ''}
        ${others.length ? `<div class="sd-others"><h4>${L('في الحلقة', 'In the circle')}</h4>${others
          .map((o) => `<button class="sd-o" data-act="shelf-of" data-uid="${esc(o.u)}">${D.avatar(o.u, 'sm')}<span><b>${esc(D.name(o.u))}</b>${o.x.status !== 'read' ? `<small>${esc(stWord(o.x.status, o.u === S.me))}</small>` : ''}</span>${o.x.rating ? V.stars(o.x.rating) : ''}</button>`)
          .join('')}</div>` : ''}
        ${four ? '<div class="sd-foot4">' : ''}${acts ? `<div class="sd-acts">${acts}</div>` : ''}
        ${move ? `<div class="sd-move">${move}</div>` : ''}${four ? '</div>' : ''}`,
      onMount: (body, api) => {
        // n68 أفكار ٤٢: a star in the pill saves my rating right away; a failed save puts the stars back
        // the sheet's name is the status word (V.sheet took the pill's text, the stars' ★ too)
        if (pillStars) api.el.setAttribute('aria-label', stWord(it.status, mine));
        const rate = rateHere && api.el.querySelector('#sd-rate');
        if (rate) {
          let busy = false;
          const paint = (v) => {
            rate.dataset.v = v;
            rate.querySelectorAll('.st').forEach((s, i) => {
              s.classList.toggle('on', i < v);
              s.setAttribute('role', 'radio');
              s.setAttribute('aria-checked', String(i + 1 === v));
            });
          };
          paint(r0);
          rate.addEventListener('click', async (e) => {
            const b = e.target.closest('[data-star]');
            if (!b || busy) return;
            const was = +rate.dataset.v || 0;
            const v = +b.dataset.star === was ? 0 : +b.dataset.star;
            busy = true;
            paint(v);
            try {
              if (circ) await V.saveTogetherRate(it.together, v);
              else await V.saveShelfItem(it.id, { rating: v });
            } catch (err) {
              paint(was);
            }
            busy = false;
          });
        }
        if (pageBtn) {
          const head = api.el.querySelector('.sh-head > b');
          head.insertAdjacentHTML('afterend', pageBtn);
          head.nextElementSibling.addEventListener('click', () => {
            api.close();
            V.go('book-' + it.together);
          });
        }
        body.addEventListener('click', async (e) => {
          const mv = e.target.closest('[data-move]');
          if (mv) {
            const status = mv.dataset.move;
            // notes63 B9-7: every quick move closes once saved (a failed one keeps the sheet, its toast says why)
            if (!(await V.sheetSave(mv, api, () => V.saveShelfItem(it.id, status === 'read' ? { status, finished: it.finished || month } : status === 'reading' ? { status, started: it.started || U.today(), finished: '' } : { status, finished: '' })))) return;
            if (status === 'read') {
              setTimeout(() => (back ? V.rateTogether(it.together) : V.shelfForm(Object.assign({}, it, { status: 'read', finished: it.finished || month }))), 500); // rate and review while it is fresh
            }
            return;
          }
          if (e.target.closest('[data-book]')) {
            api.close();
            V.go('book-' + it.together);
            return;
          }
          if (e.target.closest('[data-reread]')) {
            api.close();
            V.reread(it);
            return;
          }
          if (e.target.closest('.sd-o')) api.close();
          if (e.target.closest('[data-edit]')) {
            api.close();
            // B9-4: my real item of a circle book opens the form with its title, author, status and dates locked
            // (lists, tags and pages stay editable); a virtual one is rated (that makes its item)
            if (circ && it.virtual) V.rateTogether(it.together);
            else V.shelfForm(it);
          }
          if (e.target.closest('[data-del]') && unrate) {
            const still = it.status === 'read' ? L('لأنك قريته مع الحلقة', 'as you read it with the circle', 'لأنك قرأته مع الحلقة') : L('لأنك بتقراه مع الحلقة', 'as you read it with the circle', 'لأنك تقرؤه مع الحلقة');
            if (!(await V.confirm(L(`هتمسح تقييمك ورأيك في «⁨${esc(it.title)}⁩». الكتاب هيفضل في مكتبتك ${still}.`, `Clear your rating and review of “<bdi>${esc(it.title)}</bdi>”? The book stays on your shelf ${still}.`, `ستمسح تقييمك ورأيك في «⁨${esc(it.title)}⁩». سيبقى الكتاب في مكتبتك ${still}.`), L('امسحه', 'Clear', 'امسحه'), true))) return;
            await V.sheetSave(e.target.closest('[data-del]'), api, () => V.saveShelfItem(it.id, { rating: 0, review: '' })); // B9-7
            return;
          }
          if (e.target.closest('[data-del]')) {
            if (!(await V.confirm(L(`هتشيل «⁨${esc(it.title)}⁩» من مكتبتك.`, `Remove “<bdi>${esc(it.title)}</bdi>” from your shelf?`, `ستحذف «⁨${esc(it.title)}⁩» من مكتبتك.`), L('شيله', 'Remove', 'احذفه'), true))) return;
            // B9-7: closes once removed
            await V.sheetSave(e.target.closest('[data-del]'), api, () => D.mutate(`shelf/${S.me}`, () => {
              const cur = S.shelf.get(S.me) || {};
              const items = Object.assign({}, cur.items || {});
              delete items[it.id];
              for (const c of it.hid || []) delete items[c]; // B11-3: its hidden old copies go with it (they'd come back bare)
              return { items };
            }));
          }
          if (e.target.closest('[data-mycopy]')) {
            api.close();
            V.shelfDetail(S.me, myCopy);
            return;
          }
          if (e.target.closest('[data-want]')) {
            // the taste card's check (wm-want): a copy saved meanwhile is not added again
            const dup = copy(S.me);
            if (dup) {
              api.close();
              return U.toast(L(`«⁨${esc(dup.title)}⁩» موجود في مكتبتك (${esc(L(...STATUS[dup.status]))})`, `“<bdi>${esc(dup.title)}</bdi>” is already on your shelf (${esc(STATUS[dup.status][1])})`, `«⁨${esc(dup.title)}⁩» موجود في مكتبتك (${esc(L(...STATUS[dup.status]))})`));
            }
            // B9-7: closes once saved
            await V.sheetSave(e.target.closest('[data-want]'), api, () => V.saveShelfItem(null, { title: it.title, author: it.author || '', grId: it.grId, isbn: it.isbn, status: 'want', rating: 0, review: '', tags: it.tags || [], pages: +it.pages || 0, cover: it.cover && !/^data:/i.test(it.cover) ? it.cover : '', from: uid })); // B10-1: never a data: cover (a PDF's page, over a row's 32 KB)
          }
          if (e.target.closest('[data-prop]')) {
            api.close();
            V.propose({ title: it.title, author: it.author, cover: it.cover || '' });
          }
        });
      },
    });
  };

  // «قريته مرتين», «قريته ٣ مرات» (B8-9: «٢ مرات» read oddly); B10-3: one past read of a book not read now
  // notes63 B14-4: on someone else's shelf «اتقرا مرتين» (about the book, as its status word)
  const readTimes = (n, mine = true) => (!mine
    ? (n === 1 ? L('اتقرا مرة قبل كده', 'Read once before', 'قُرئ مرة من قبل') : n === 2 ? L('اتقرا مرتين', 'Read twice', 'قُرئ مرتين') : L(`اتقرا ${L.num(n)} مرات`, `Read ${n} times`, `قُرئ ${L.num(n)} مرات`))
    : n === 1 ? L('قريته مرة قبل كده', 'Read once before', 'قرأته مرة من قبل') : n === 2 ? L('قريته مرتين', 'Read twice', 'قرأته مرتين') : L(`قريته ${L.num(n)} مرات`, `Read ${n} times`, `قرأته ${L.num(n)} مرات`));
  /* Read it again: the earlier finish goes into its history and the new one becomes the date shown. B8-9: a read
     with no date counts too (an undated earlier read is `{finished: ''}`). */
  V.reread = (it) => {
    const month = U.today().slice(0, 7);
    V.sheet({
      title: L('قريته تاني', 'Read it again', 'قرأته مرة أخرى'),
      html: `<form class="form" id="rr-f"><p class="muted" dir="auto">${esc(it.title)}</p><label for="rr-m">${L('خلّصته المرة دي إمتى؟', 'When did you finish it this time?', 'متى أنهيته هذه المرة؟')}</label><input id="rr-m" type="month" value="${month}" max="${month}">
        <div class="row-btns end"><button class="btn">${icon('check')}${L('احفظ', 'Save')}</button></div></form>`,
      onMount: (body, api) =>
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          const m2 = body.querySelector('#rr-m').value || month;
          const reads = [...(it.reads || [])];
          reads.push({ finished: it.finished || '' });
          // B9-7: closes once saved (offline, the month picked stays)
          if (await V.sheetSave(body.querySelector('#rr-f .btn'), api, () => V.saveShelfItem(it.id, { status: 'read', finished: m2, reads }))) U.toast(readTimes(reads.length + 1));
        }),
    });
  };

  /* notes63 B14-6: my shelf out of the app, from «مكتبتي»'s ⋯: a CSV in Goodreads' export columns (Goodreads and
     StoryGraph import it; so does our own import, Imp.readExport: the round trip doubles nothing), or a plain text
     list by status. Every book the shelf shows (the circle's finished and read-now ones too). Saved with V.download
     (the APK's share sheet). */
  const GR_SHELF = { read: 'read', reading: 'currently-reading', want: 'to-read', dnf: 'did-not-finish' };
  const csvCell = (v) => {
    const s = String(v == null ? '' : v);
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const grDate = (f) => (/^\d{4}-\d{2}-\d{2}$/.test(f) ? f.replace(/-/g, '/') : /^\d{4}-\d{2}$/.test(f) ? `${f.replace('-', '/')}/01` : /^\d{4}$/.test(f) ? f : '');
  // Goodreads keeps a review as HTML: the words escaped, a line break as <br/> (Imp.readExport reads it back so)
  const grReview = (t) => String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\r?\n/g, '<br/>');
  V.shelfCsv = (items) => {
    const head = ['Book Id', 'Title', 'Author', 'ISBN', 'ISBN13', 'My Rating', 'Number of Pages', 'Date Read', 'Date Added', 'Bookshelves', 'Exclusive Shelf', 'My Review', 'Read Count'];
    const rows = items.map((it) => {
      const isbn = String(it.isbn || '').replace(/[^0-9Xx]/g, '');
      return [
        it.grId || '', it.title || '', it.author || '',
        isbn.length === 10 ? `="${isbn}"` : '', isbn.length === 13 ? `="${isbn}"` : '',
        +it.rating || 0, +it.pages || '', it.status === 'read' && finOk(it.finished) ? grDate(String(it.finished)) : '',
        it.at ? grDate(U.isoKey(it.at) || '') : '', (it.lists || []).join(', '), GR_SHELF[it.status] || 'read', grReview(it.review), readsOf(it),
      ].map(csvCell).join(',');
    });
    return '\ufeff' + [head.join(','), ...rows].join('\r\n') + '\r\n';
  };
  V.shelfText = (items) => {
    const out = [`${L('مكتبتي', 'My shelf')} — ${D.name(S.me)} — ${L.day(U.today())}`, ''];
    for (const st of Object.keys(STATUS)) {
      const xs = items.filter((x) => x.status === st).sort((a, b) => String((finOk(b.finished) && b.finished) || b.at || '').localeCompare(String((finOk(a.finished) && a.finished) || a.at || '')));
      if (!xs.length) continue;
      out.push(`━━ ${L(...STATUS[st])} (${L.num(xs.length)}) ━━`);
      for (const x of xs) {
        const when = st === 'read' && finOk(x.finished) ? (x.finished.length === 4 ? L.num(+x.finished, { useGrouping: false }) : L.monthYear(String(x.finished).slice(0, 7))) : '';
        out.push(`• ${[x.title, x.author].filter(Boolean).join(' — ')}${+x.rating > 0 ? ' ' + '★'.repeat(+x.rating) : ''}${when ? ` (${when})` : ''}`);
      }
      out.push('');
    }
    out.push(L('— من «نقرأ سوا»', '— from Read Together', '— من «نقرأ سوا»'));
    return out.join('\n');
  };
  V.shelfExport = () => {
    let fmt = 'csv';
    const native = !!(A.P && A.P.native);
    const opt = (k, ic, t, d) => `<button type="button" class="ex-fmt${fmt === k ? ' on' : ''}" data-fmt="${k}" role="radio" aria-checked="${fmt === k}">${icon(ic)}<b>${t}</b><small>${d}</small></button>`;
    const html = () => `<div class="ex shx"><div class="ex-fmts" role="radiogroup">${opt('csv', 'file', L('ملف Goodreads', 'Goodreads file', 'ملف Goodreads'), 'CSV')}${opt('text', 'note', L('قايمة نص', 'Text list', 'قائمة نصية'), L('لواتساب أو Notion', 'For WhatsApp or Notion', 'لواتساب أو Notion'))}</div>
      <div class="row-btns ex-go foot"><button type="button" class="btn" data-run>${icon(native ? 'share' : 'download')}${native ? L('ابعت', 'Send', 'أرسل') : L('نزّل', 'Download', 'نزّل')}</button></div></div>`;
    V.sheet({
      title: L('صدّر مكتبتي', 'Export my shelf', 'صدّر مكتبتي'),
      cls: 'ex-sheet',
      html: html(),
      onMount: (el, api) =>
        el.addEventListener('click', async (e) => {
          const f = e.target.closest('[data-fmt]');
          if (f) {
            fmt = f.dataset.fmt;
            V.patch(el, html());
            return;
          }
          if (!e.target.closest('[data-run]')) return;
          const items = V.shelfItems(S.me);
          const day = U.today();
          const name = `${L('مكتبتي', 'my-shelf', 'مكتبتي')} — ${day}`;
          const blob = fmt === 'csv' ? new Blob([V.shelfCsv(items)], { type: 'text/csv;charset=utf-8' }) : new Blob([V.shelfText(items)], { type: 'text/plain;charset=utf-8' });
          const filename = `${name}.${fmt === 'csv' ? 'csv' : 'txt'}`;
          V.lastExport = { blob, filename }; // for the tests
          if (await V.download(blob, filename)) {
            api.close();
            U.toast(`✓ ${L('الملف جاهز', 'The file is ready', 'الملف جاهز')}`);
          }
        }),
    });
  };

  V.actions['set-goal'] = () => {
    const year = String(new Date().getFullYear());
    const m = S.members.get(S.me) || {};
    const goal = m.goal && m.goal[year];
    const cur = goal || 12;
    const mine = V.shelfItems(S.me);
    const nums = shelfNums(mine, yearDone(mine, year)); // left the challenge tile on my shelf (shelf-r2-1, shelf-r3-5)
    V.sheet({
      title: L(`هدف ${L.num(+year, { useGrouping: false })}`, `${year} goal`),
      html: `${nums ? `<div class="goal-nums">${nums}</div>` : ''}<form id="goal-form" class="form"><label for="goal-n">${L('عايز تقرأ كام كتاب السنة دي؟', 'How many books this year?', 'كم كتابًا تريد أن تقرأ هذا العام؟')}</label>
        <div class="stepper"><button type="button" class="ib" data-d="-1" aria-label="-">−</button><input id="goal-n" type="number" min="1" max="365" value="${cur}"><button type="button" class="ib" data-d="1" aria-label="+">+</button></div>
        <div class="chips">${[6, 12, 24, 52].map((n) => `<button type="button" class="chip" data-n="${n}">${L.num(n)}</button>`).join('')}</div>
        <div class="row-btns end"><button class="btn">${icon('target')}${L('احفظ الهدف', 'Save goal')}</button>${goal ? `<button class="btn ghost" data-remove formnovalidate>${L('شيل الهدف', 'Remove goal', 'أزل الهدف')}</button>` : ''}</div></form>`,
      onMount: (body, api) => {
        const inp = body.querySelector('#goal-n');
        body.addEventListener('click', (e) => {
          const d = e.target.closest('[data-d]');
          if (d) inp.value = U.clamp((+inp.value || 0) + +d.dataset.d, 1, 365);
          const n = e.target.closest('[data-n]');
          if (n) inp.value = n.dataset.n;
        });
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (e.submitter && e.submitter.hasAttribute('data-remove')) {
            await V.sheetSave(e.submitter, api, () => D.updateMe((m2) => {
              const goal = { ...m2.goal };
              delete goal[year];
              return { goal };
            }));
            return;
          }
          const n = U.clamp(+inp.value || 12, 1, 365);
          // notes63 B9-7: closes once saved
          if (!(await V.sheetSave(body.querySelector('#goal-form > .row-btns .btn'), api, () => D.updateMe((m2) => ({ goal: Object.assign({}, m2.goal || {}, { [year]: n }) }))))) return;
          U.toast(L(`هدفك ${L.count(n, 'book')} السنة دي`, `Goal: ${n} books this year`, `هدفك ${L.count(n, 'book', 'nom')} هذا العام`));
        });
      },
    });
  };
})();
