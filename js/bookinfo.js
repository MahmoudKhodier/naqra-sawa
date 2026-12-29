/* «عن الكتاب» (notes64 B; council §6): what the internet knows about a book, kept on the book doc as `info`.
   `info = {desc, publisher, year, first, cats, isbn, lang, src, url, at}` (every key always written, so a new pick
   replaces the old one whole under the server's deep merge; `null` = nothing). `desc` is plain text (HTML stripped,
   ≤1500 characters), `year` the edition's, `first` Open Library's first publication of the work («أول طبعة»), `cats`
   ≤2, `url` https only, `src` 'google' | 'openlibrary' | 'wikipedia' | 'archive' | 'hand'.
   Saved when a book is added from a search result (bookUploader in v-books.js) and from this sheet by whoever may
   (the adder, the owner, admins: the books guard already keeps any field outside its free list to them; a private
   book's owner on its own doc). Never fetched when the sheet opens: it reads the doc, offline too. A lookup lists up
   to 5 matches and the person picks one; nothing is picked by itself. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V } = A;
  const esc = U.esc;
  const icon = U.icon;
  const BI = (A.BI = {});
  const DESC_MAX = 1500;

  const one = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
  const okUrl = (u) => typeof u === 'string' && u.length <= 400 && /^https:\/\/[^\s"'<>\\]+$/.test(u);
  /* A description as plain text: tags gone (a line break where a paragraph or <br> was), entities read, no control
     characters, at most DESC_MAX characters (cut at a space, «…»). DOMParser's document is inert: nothing in it runs
     or loads. */
  BI.plain = (html) => {
    let s = String(html || '').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<\s*br\s*\/?>/gi, '\n').replace(/<\/\s*(p|div|li|h\d)\s*>/gi, '\n');
    if (/[<&]/.test(s)) {
      try {
        s = new DOMParser().parseFromString(s, 'text/html').body.textContent || '';
      } catch (e) {
        s = s.replace(/<[^>]*>/g, '');
      }
    }
    s = s.replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').split('\n').map((x) => x.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (s.length > DESC_MAX) {
      const cut = s.slice(0, DESC_MAX - 1);
      const sp = cut.lastIndexOf(' ');
      s = (sp > DESC_MAX * 0.8 ? cut.slice(0, sp) : cut).trim() + '…';
    }
    return s;
  };
  /* The stored shape, every key present (see the top). */
  BI.clean = (o) => {
    o = o || {};
    const src = ['google', 'openlibrary', 'wikipedia', 'archive', 'hand'].includes(o.src) ? o.src : 'hand';
    const yr = (v) => (/^\d{3,4}$/.test(one(v, 4)) ? one(v, 4) : '');
    return {
      desc: BI.plain(o.desc),
      publisher: one(o.publisher, 120),
      year: yr(o.year),
      first: yr(o.first),
      cats: (Array.isArray(o.cats) ? o.cats : []).map((c) => one(c, 60)).filter(Boolean).slice(0, 2),
      isbn: one(o.isbn, 20).replace(/[^\dXx-]/g, ''),
      lang: one(o.lang, 8),
      src,
      url: okUrl(o.url) ? o.url : '',
      at: o.at || U.nowIso(),
    };
  };
  BI.has = (i) => !!i && !!(i.desc || i.publisher || i.year || i.first || (Array.isArray(i.cats) && i.cats.length) || i.isbn);
  BI.canEdit = (b) => !!b && D.canWrite() && (D.isPrivate(b.id) ? S.myBooks.has(b.id) : !!V.canPlan && V.canPlan(b));
  BI.show = (b) => !!b && (BI.has(b.info) || BI.canEdit(b));
  const pathOf = (id) => (D.isPrivate(id) ? D.myBookPath(id) : `books/${id}`);
  BI.save = (id, info) => D.update(pathOf(id), { info: info && BI.has(info) ? BI.clean(info) : null });

  /* A search result → info (an Open Library pick without a description asks for its work's, once). A failed ask
     marks it `descFail` (dropped by BI.clean at save): the pick sheet then keeps what was saved (fix4). */
  BI.fromResult = async (r) => {
    let desc = r.desc || '', fail = false;
    if (!desc && r.wk && A.B && A.B.workDesc) desc = await A.B.workDesc(r.wk).catch(() => ((fail = true), ''));
    const url = r.url || (r.wk ? 'https://openlibrary.org' + r.wk : '');
    const info = BI.clean({ desc, publisher: r.publisher, year: r.year, first: r.first, cats: r.cats, isbn: r.isbn, lang: r.lang, src: r.src, url, at: U.nowIso() });
    if (fail) info.descFail = true;
    return info;
  };

  /* The facts that exist, as [label, value]: the sheet's rows, the export's line */
  BI.facts = (i) => {
    if (!i) return [];
    const out = [];
    if (i.year) out.push(['year', L('السنة', 'Year', 'السنة'), yearNum(i.year)]);
    else if (i.first) out.push(['first', L('أول طبعة', 'First published', 'أول طبعة'), yearNum(i.first)]);
    if (i.publisher) out.push(['pub', L('الناشر', 'Publisher', 'الناشر'), i.publisher]);
    if (Array.isArray(i.cats) && i.cats.length) out.push(['cats', L('التصنيف', 'Category', 'التصنيف'), i.cats.join('، ')]);
    if (i.isbn) out.push(['isbn', 'ISBN', i.isbn]);
    return out;
  };
  /* One line for the text export and the PDF report: «السنة ١٩٨٨ • الناشر دار الشروق • ISBN …» */
  BI._srcName = (u) => srcName(u); // tests
  BI.factLine = (i) => BI.facts(i).map(([, k, v]) => `${k} ${v}`).join(' • ');
  const srcName = (u) => {
    let h = '';
    try {
      h = new URL(u).hostname;
    } catch (e) {}
    // only Google's own hosts (books.google.com, books.google.com.eg, www.googleapis.com …), anchored at both ends:
    // «books.google.evil.com» or «notgoogle.com» show their own hostname
    if (/(^|\.)googleapis\.com$/.test(h) || /(^|\.)google\.(com|[a-z]{2})(\.[a-z]{2})?$/.test(h)) return 'Google Books';
    if (/(^|\.)openlibrary\.org$/.test(h)) return 'Open Library';
    if (/(^|\.)wikipedia\.org$/.test(h)) return L('ويكيبيديا', 'Wikipedia', 'ويكيبيديا');
    return h.replace(/^www\./, '');
  };
  // a year in the app's digits, never grouped («١٩٨٨», not «١٬٩٨٨»)
  // a year that isn't a number (hand-made data) shows as it is, never «NaN»
  const yearNum = (y) => (/^\d{1,4}$/.test(String(y).trim()) ? L.num(+y, { useGrouping: false }) : String(y));
  const SRC = { archive: 'archive.org', google: 'Google Books', openlibrary: 'Open Library', wikipedia: ['ويكيبيديا', 'Wikipedia', 'ويكيبيديا'] };
  const srcLabel = (s) => (Array.isArray(SRC[s]) ? L(...SRC[s]) : SRC[s] || '');

  /* The book page's ⓘ, beside ✏️ (v-books.js `.bp-tools`): only when there is something to show or I may fill it */
  V.bookInfoBtn = (b) =>
    BI.show(b) ? `<button type="button" class="ib sm bp-about${BI.has(b.info) ? ' has' : ''}" data-act="book-info" data-b="${esc(b.id)}" aria-label="${L('عن الكتاب', 'About the book', 'عن الكتاب')}" title="${L('عن الكتاب', 'About the book', 'عن الكتاب')}">${icon('info')}</button>` : '';
  V.actions['book-info'] = (a) => V.bookInfoSheet(a.dataset.b);

  const offMsg = () => L('البحث مش متاح دلوقتي. اتأكد من النت.', 'Search is unavailable right now. Check your connection.', 'البحث غير متاح الآن. تأكد من اتصالك بالإنترنت.');
  const notSaved = () => L('ماتحفظش. اتأكد من النت وجرّب تاني.', 'Not saved. Check your connection and try again.', 'لم يُحفظ. تأكد من اتصالك وحاول مرة أخرى.');

  /* «جيب المعلومات»: start all sources together. Keep room for up to two matching Wikipedia pages. */
  BI.lookup = async (title, author) => {
    const [catalogs, pages] = await Promise.allSettled([
      A.B.search(title, { author }),
      U.isArabic(title) ? A.B.wiki(title, author) : Promise.resolve([]),
    ]);
    const wiki = pages.value || [];
    if (catalogs.status === 'rejected' && !wiki.length) throw catalogs.reason;
    const books = catalogs.value || [];
    const n = Math.min(wiki.length, 2);
    return books.slice(0, 5 - n).concat(wiki.slice(0, n)).concat(wiki.slice(n)).slice(0, 5);
  };

  V.bookInfoSheet = (id) => {
    if (!D.book(id)) return;
    let mode = 'info', results = [], run = 0, more = false;
    const head = (b) => `<div class="bi-book">${V.cover(b, 'xs')}<span><b dir="auto">${esc(b.title)}</b>${b.author ? `<small dir="auto">${esc(b.author)}</small>` : ''}</span></div>`;
    const infoHtml = (b) => {
      const i = b.info;
      const has = BI.has(i);
      const edit = BI.canEdit(b);
      const facts = has ? BI.facts(i) : [];
      const desc = has && i.desc ? `<div class="bi-desc-w${more ? ' open' : ''}"><p class="bi-desc" dir="auto">${esc(i.desc)}</p><button type="button" class="lnk bi-more" hidden>${L('اقرا أكتر', 'Read more', 'اقرأ المزيد')}</button></div>` : '';
      const rows = facts.length
        ? `<ul class="bi-facts">${facts.map(([k, t, v]) => `<li class="bi-f-${k}"><span>${t}</span><b dir="auto">${esc(v)}</b>${k === 'isbn' ? `<button type="button" class="ib sm bi-copy" data-v="${esc(v)}" aria-label="${L('انسخ الـ ISBN', 'Copy the ISBN', 'انسخ رقم ISBN')}">${icon('copy')}</button>` : ''}</li>`).join('')}</ul>`
        : '';
      const link = has && okUrl(i.url) ? `<a class="pill bi-src" href="${esc(i.url)}" target="_blank" rel="noopener noreferrer">${icon('globe')}<span>${L('المصدر', 'Source', 'المصدر')}: <bdi>${esc(srcName(i.url))}</bdi></span>${icon('fwd', 'bi-go-ic flip-rtl')}</a>` : '';
      const none = has ? '' : `<p class="muted bi-none">${L('لسه مفيش معلومات', 'No details yet', 'لا معلومات بعد')}</p>`;
      const write = `<button type="button" class="pill bi-write">${icon('edit')}${has && i.desc ? L('عدّل النبذة', 'Edit the blurb', 'عدّل النبذة') : L('اكتب نبذة', 'Write a blurb', 'اكتب نبذة')}</button>`;
      const tools = !edit
        ? ''
        : has
          // notes67 sheets r1: the blurb's edit is the sheet's one main button at its foot; search again and remove
          // are a quiet pair above it (remove red-tinted, last), each on one line
          ? `<div class="bi-tools pair"><button type="button" class="pill bi-find">${icon('search')}${L('دوّر تاني', 'Search again', 'ابحث مرة أخرى')}</button><button type="button" class="pill bi-clear">${icon('trash')}${L('شيل المعلومات', 'Remove the details', 'احذف المعلومات')}</button></div><div class="row-btns foot"><button type="button" class="btn full bi-write">${icon('edit')}${i.desc ? L('عدّل النبذة', 'Edit the blurb', 'عدّل النبذة') : L('اكتب نبذة', 'Write a blurb', 'اكتب نبذة')}</button></div>`
          : `<div class="bi-tools">${write}</div><div class="row-btns foot"><button type="button" class="btn full bi-find">${icon('search')}${L('جيب المعلومات', 'Look it up', 'اجلب المعلومات')}</button></div>`;
      // notes67 sheets r4: the description is one outlined card with the facts (the year) at its foot
      const about = desc ? `<div class="bi-about">${desc}${rows}</div>` : rows;
      return `<div class="bi-view">${about}${link}${none}${tools}</div>`;
    };
    const findHtml = (b) => `<div class="bi-findv">
        <div class="bs-row"><input id="bi-q" type="search" dir="auto" autocomplete="off" aria-label="${L('دوّر على الكتاب', 'Look the book up', 'ابحث عن الكتاب')}" value="${esc(b.title)}"><button type="button" class="btn sm bi-go">${L('دوّر', 'Search', 'ابحث')}</button></div>
        <div class="bi-res" aria-live="polite"></div>
        <div class="row-btns foot"><button type="button" class="btn ghost full bi-back">${L('رجوع', 'Back', 'رجوع')}</button></div>
      </div>`;
    const writeHtml = (b) => `<form class="form bi-writef">
        <label for="bi-d">${L('نبذة عن الكتاب', 'About the book', 'نبذة عن الكتاب')}</label>
        <textarea id="bi-d" rows="7" dir="auto" maxlength="${DESC_MAX}">${esc((b.info && b.info.desc) || '')}</textarea>
        <div class="row-btns foot"><button type="button" class="btn ghost bi-back">${L('رجوع', 'Back', 'رجوع')}</button><button class="btn bi-savew">${icon('check')}${L('احفظ', 'Save', 'احفظ')}</button></div>
      </form>`;
    const resRow = (r, i) => {
      const yr = r.year ? yearNum(r.year) : r.first ? L(`أول طبعة ${yearNum(r.first)}`, `First published ${r.first}`, `أول طبعة ${yearNum(r.first)}`) : '';
      const cv = r.cover && okUrl(r.cover) ? `<span class="cover xs"><img src="${esc(r.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>` : V.genCover(r.title, r.author, 'xs');
      return `<li class="bi-m">${cv}<span class="bi-m-b"><b dir="auto">${esc(r.title)}</b>${r.author || yr ? `<small dir="auto">${esc([r.author, yr].filter(Boolean).join(' • '))}</small>` : ''}<small class="bi-m-src"><bdi>${esc(srcLabel(r.src))}</bdi></small></span><button type="button" class="btn sm bi-use" data-i="${i}">${L('استخدم دي', 'Use this', 'استخدم هذه')}</button></li>`;
    };
    const search = async (body) => {
      const b = D.book(id);
      const out = body.querySelector('.bi-res');
      const q = (body.querySelector('#bi-q').value || '').trim();
      if (!b || !out || q.length < 2) return;
      const my = ++run;
      results = [];
      if (navigator.onLine === false) return (out.innerHTML = `<p class="muted sm">${offMsg()}</p>`);
      out.innerHTML = `<p class="muted sm">${L('بدوّر…', 'Searching…', 'جار البحث…')}</p>`;
      try {
        const r = await BI.lookup(q, q === b.title.trim() ? b.author : '');
        if (my !== run) return;
        results = r;
        out.innerHTML = r.length
          ? `<ul class="bi-list">${r.map(resRow).join('')}</ul>`
          : `<p class="muted sm">${L('ملقيتش حاجة. تقدر تكتب نبذة بإيدك.', 'Nothing found. You can write a blurb yourself.', 'لا توجد نتائج. يمكنك كتابة نبذة بنفسك.')}</p><button type="button" class="pill bi-write">${icon('edit')}${L('اكتب نبذة', 'Write a blurb', 'اكتب نبذة')}</button>`;
      } catch (e) {
        if (my === run) out.innerHTML = `<p class="muted sm">${offMsg()}</p>`;
      }
    };
    const fold = (body) => {
      const w = body.querySelector('.bi-desc-w');
      if (!w) return;
      const p = w.querySelector('.bi-desc');
      w.querySelector('.bi-more').hidden = more || p.scrollHeight <= p.clientHeight + 2;
    };
    const paint = (body) => {
      const b = D.book(id);
      if (!b) return;
      if (mode !== 'info' && !BI.canEdit(b)) mode = 'info'; // a role taken away while it was open
      body.innerHTML = head(b) + (mode === 'find' ? findHtml(b) : mode === 'write' ? writeHtml(b) : infoHtml(b));
      if (mode === 'info') requestAnimationFrame(() => fold(body));
      if (mode === 'find') search(body);
      if (mode === 'write') setTimeout(() => body.querySelector('#bi-d') && body.querySelector('#bi-d').focus({ preventScroll: true }), 60);
    };
    V.sheet({
      title: L('عن الكتاب', 'About the book', 'عن الكتاب'),
      cls: 'bi-sheet',
      html: '',
      onMount: (body, api) => {
        paint(body);
        const go = (m) => {
          mode = m;
          run++;
          more = false; // a new pick's description starts folded
          paint(body);
        };
        body.addEventListener('click', async (e) => {
          const t = e.target;
          if (t.closest('.bi-more')) {
            more = true;
            body.querySelector('.bi-desc-w').classList.add('open');
            t.closest('.bi-more').hidden = true;
            return;
          }
          const cp = t.closest('.bi-copy');
          if (cp) {
            const ok = await U.copy(cp.dataset.v, cp.previousElementSibling);
            return U.toast(ok ? `${icon('check')} ${L('اتنسخ', 'Copied', 'نُسخ')}` : L('مقدرتش أنسخ', "Couldn't copy", 'تعذّر النسخ'), ok ? '' : 'warn');
          }
          if (t.closest('.bi-find')) return go('find');
          if (t.closest('.bi-write')) return go('write');
          if (t.closest('.bi-back')) return go('info');
          if (t.closest('.bi-go')) return search(body);
          if (t.closest('.bi-clear')) {
            if (!(await V.confirm(L('تشيل المعلومات دي من الكتاب؟', 'Remove these details from the book?', 'هل تحذف هذه المعلومات من الكتاب؟'), L('شيلها', 'Remove', 'احذفها'), true))) return;
            try {
              await BI.save(id, null);
              U.toast(L('اتشالت', 'Removed', 'حُذفت'));
            } catch (x) {
              U.toast(notSaved(), 'warn');
            }
            return api.closed || go('info');
          }
          const use = t.closest('.bi-use');
          if (use) {
            const r = results[+use.dataset.i];
            if (!r) return;
            body.querySelectorAll('.bi-use').forEach((x) => (x.disabled = true));
            use.textContent = L('بحفظ…', 'Saving…', 'أحفظ…');
            const again = () =>
              api.closed ||
              body.querySelectorAll('.bi-use').forEach((y) => {
                y.disabled = false;
                y.textContent = L('استخدم دي', 'Use this', 'استخدم هذه');
              });
            try {
              const info = await BI.fromResult(r);
              // fix4: a pick with nothing in it (or whose description couldn't be fetched) never wipes what was saved
              const b0 = D.book(id), had = !!b0 && BI.has(b0.info);
              if (!BI.has(info) || (had && info.descFail)) {
                U.toast(
                  info.descFail && had
                    ? L('مقدرتش أجيب النبذة، سيبت القديمة', "Couldn't fetch the description; kept the old details", 'تعذّر جلب النبذة، أبقيتُ القديمة')
                    : had
                      ? L('مفيش معلومات فيها، سيبت القديمة', 'Nothing in this one; kept the old details', 'لا معلومات فيها، أبقيتُ القديمة')
                      : L('مفيش معلومات فيها', 'Nothing in this one', 'لا معلومات فيها'),
                  'warn'
                );
                return again();
              }
              // r5: a pick with facts but no description keeps the description saved before (one written by hand)
              if (had && !info.desc && b0.info.desc) info.desc = b0.info.desc;
              await BI.save(id, info);
              U.toast(`${icon('check')} ${L('اتحفظ', 'Saved', 'حُفظ')}`);
              if (!api.closed) go('info');
            } catch (x) {
              console.warn('book info', x);
              U.toast(notSaved(), 'warn'); // what was saved stays
              again();
            }
          }
        });
        body.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && e.target.id === 'bi-q') {
            e.preventDefault();
            search(body);
          }
        });
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          const b = D.book(id);
          if (!b) return;
          const btn = body.querySelector('.bi-savew');
          const desc = body.querySelector('#bi-d').value;
          const old = b.info && BI.has(b.info) ? b.info : {};
          btn.disabled = true;
          try {
            // the facts stay; the words are mine now (the source link still names where the facts came from)
            await BI.save(id, Object.assign({}, old, { desc, src: 'hand', at: U.nowIso() }));
            U.toast(`${icon('check')} ${L('اتحفظ', 'Saved', 'حُفظ')}`);
            if (!api.closed) go('info');
          } catch (x) {
            btn.disabled = false;
            U.toast(notSaved(), 'warn');
          }
        });
      },
      // new data (the doc saved here or on another phone, a role change): the read view draws again; a search or a
      // half-written blurb is left alone unless I may no longer edit
      onData: (body, api) => {
        const b = D.book(id);
        if (!b) return api.close();
        if (mode === 'info' || !BI.canEdit(b)) {
          mode = 'info';
          paint(body);
        }
      },
    });
  };
})();
