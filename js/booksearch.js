/* Book lookup: Google Books + Open Library, Arabic results first.
   Used when adding books to the shelf, suggesting a book, or adding a PDF. */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const V = A.V;
  const esc = U.esc;
  const icon = U.icon;
  const B = (A.B = {});
  const cfg = window.QS_CONFIG || {};

  const httpsify = (u) => (u ? String(u).replace(/^http:\/\//, 'https://') : '');
  const norm = (s) =>
    String(s || '')
      .normalize('NFKC')
      .replace(/[ً-ْـ]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim()
      .toLowerCase();

  async function google(q, lang, signal) {
    const p = new URLSearchParams({ q, maxResults: '12', printType: 'books', orderBy: 'relevance' });
    if (lang) p.set('langRestrict', lang);
    if (cfg.googleBooksKey) p.set('key', cfg.googleBooksKey);
    const r = await fetch('https://www.googleapis.com/books/v1/volumes?' + p, { signal });
    if (!r.ok) throw new Error('google ' + r.status);
    const d = await r.json();
    return (d.items || []).map((it) => {
      const v = it.volumeInfo || {};
      const img = v.imageLinks || {};
      const isbn = (v.industryIdentifiers || []).find((x) => /ISBN_13|ISBN_10/.test(x.type));
      return {
        src: 'google',
        title: [v.title, v.subtitle].filter(Boolean).join(': '),
        author: (v.authors || []).join('، '),
        publisher: v.publisher || '',
        year: (v.publishedDate || '').slice(0, 4),
        pages: v.pageCount || 0,
        lang: v.language || '',
        cover: httpsify(img.thumbnail || img.smallThumbnail || '').replace('&edge=curl', ''),
        isbn: isbn ? isbn.identifier : '',
        desc: v.description || '',
        // notes64 B: what «عن الكتاب» keeps (bookinfo.js): up to two categories and the volume's page
        cats: (v.categories || []).slice(0, 2),
        url: httpsify(v.infoLink || ''),
      };
    });
  }
  async function openLibrary(q, signal) {
    const p = new URLSearchParams({ q, limit: '10', fields: 'key,title,author_name,cover_i,first_publish_year,number_of_pages_median,language,isbn,publisher' });
    const r = await fetch('https://openlibrary.org/search.json?' + p, { signal });
    if (!r.ok) throw new Error('openlibrary ' + r.status);
    const d = await r.json();
    return (d.docs || []).map((x) => ({
      src: 'openlibrary',
      title: x.title || '',
      author: (x.author_name || []).slice(0, 3).join('، '),
      publisher: (x.publisher || [])[0] || '',
      // notes64 B: the work's first publication, not this edition's year: «أول طبعة» wherever it shows
      year: '',
      first: x.first_publish_year ? String(x.first_publish_year) : '',
      pages: x.number_of_pages_median || 0,
      lang: (x.language || []).includes('ara') ? 'ar' : (x.language || [])[0] || '',
      cover: x.cover_i ? `https://covers.openlibrary.org/b/id/${x.cover_i}-M.jpg` : '',
      isbn: (x.isbn || [])[0] || '',
      desc: '',
      wk: /^\/works\/OL\w+$/.test(x.key || '') ? x.key : '', // its description is one more call (B.workDesc)
    }));
  }

  async function archive(title, signal, author) {
    const phrase = (s) => '"' + s.replace(/["\\]/g, ' ') + '"';
    const q = 'mediatype:texts AND title:' + phrase(title) + (author ? ' AND creator:' + phrase(author) : '');
    const p = new URLSearchParams({ q, 'fl[]': 'identifier,title,creator,description,publisher,date,language', rows: '5', output: 'json' });
    const r = await fetch('https://archive.org/advancedsearch.php?' + p, { signal });
    if (!r.ok) throw new Error('archive ' + r.status);
    const d = await r.json();
    const first = (v) => String((Array.isArray(v) ? v[0] : v) || '');
    return d.response.docs.map((x) => ({
      src: 'archive',
      title: first(x.title),
      author: first(x.creator),
      desc: first(x.description),
      publisher: first(x.publisher),
      year: first(x.date).slice(0, 4),
      lang: first(x.language) === 'ara' ? 'ar' : first(x.language),
      url: x.identifier ? 'https://archive.org/details/' + encodeURIComponent(x.identifier) : '',
    })).filter((x) => x.desc || x.publisher || x.year);
  }

  // One deadline per source, including the author fallback and Wikipedia summaries.
  async function timed(job) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      return await job(controller.signal);
    } finally {
      clearTimeout(timer);
    }
  }

  const source = (find, title, author) => timed(async (signal) => {
    const rows = await find(title, signal, '');
    if (!author || rows.some((x) => V._arNorm(x.title).includes(V._arNorm(title)))) return rows;
    const more = await find(title, signal, author).catch(() => []);
    return more.concat(rows);
  });

  const filled = (v) => (Array.isArray(v) ? v.length > 0 : !!v);
  /* Search the catalogs; Arabic-language and covered results first; drop near-duplicates. */
  B.search = async (q, about) => {
    q = String(q || '').trim();
    if (q.length < 2) return [];
    const ar = U.isArabic(q);
    const query = (title, author) => author ? title + ' ' + author : title;
    const run = (find) => source(find, q, about && about.author);
    const jobs = [
      run((title, signal, author) => google(query(title, author), ar ? 'ar' : '', signal)),
      run((title, signal, author) => openLibrary(query(title, author), signal)),
    ];
    if (ar) jobs.push(run((title, signal, author) => google(query(title, author), '', signal)));
    if (about) jobs.push(run(archive));
    const res = await Promise.allSettled(jobs);
    const all = res.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    if (!all.length && res.every((r) => r.status === 'rejected')) throw new Error('offline');
    const seen = new Map();
    const nq = norm(q);
    for (const b of all) {
      if (!b.title) continue;
      const key = norm(b.title) + '|' + norm(b.author).split(' ')[0];
      const prev = seen.get(key);
      // the first one found stays; a near-duplicate only fills what it lacks (it used to replace it whole when it
      // brought a cover, and Open Library's empty description wiped Google's)
      if (!prev) seen.set(key, b);
      else {
        const m = Object.assign({}, prev);
        for (const k of Object.keys(b)) if (!filled(m[k]) && filled(b[k])) m[k] = b[k];
        seen.set(key, m);
      }
    }
    const score = (b) => (b.lang === 'ar' ? 4 : 0) + (b.cover ? 2 : 0) + (norm(b.title).includes(nq) ? 3 : 0) + (b.author ? 1 : 0);
    return [...seen.values()].sort((a, b) => score(b) - score(a)).slice(0, 14);
  };

  /* notes64 B («عن الكتاب», bookinfo.js): an Open Library work's description (a string or {value}), '' when none */
  B.workDesc = (wk) => timed(async (signal) => {
    if (!/^\/works\/OL\w+$/.test(wk || '')) return '';
    const r = await fetch('https://openlibrary.org' + wk + '.json', { signal });
    if (!r.ok) throw new Error('openlibrary ' + r.status);
    const d = await r.json();
    const v = d && d.description;
    return typeof v === 'string' ? v : (v && typeof v.value === 'string' ? v.value : '');
  });
  /* Arabic Wikipedia, for Arabic books Google lacks: a search, then each page's summary (REST). `origin=*` makes the
     search answer a browser on any site. Results in B.search's shape: {src: 'wikipedia', title, desc, cover, url}. */
  B.wiki = (title, author) => source(async (title, signal, by) => {
    const q = by ? title + ' ' + by : title;
    const matches = (t) => t && V._arNorm(t).includes(V._arNorm(title));
    const p = new URLSearchParams({ action: 'query', list: 'search', srsearch: q, srlimit: '3', format: 'json', origin: '*' });
    const r = await fetch('https://ar.wikipedia.org/w/api.php?' + p, { signal });
    if (!r.ok) throw new Error('wikipedia ' + r.status);
    const d = await r.json();
    const titles = ((d.query && d.query.search) || []).map((x) => x.title).filter(matches).slice(0, 3);
    const pages = await Promise.allSettled(
      titles.map((t) =>
        fetch('https://ar.wikipedia.org/api/rest_v1/page/summary/' + encodeURIComponent(t.replace(/ /g, '_')), { signal }).then((x) => {
          if (!x.ok) throw new Error('wikipedia ' + x.status);
          return x.json();
        })
      )
    );
    return pages
      .filter((x) => x.status === 'fulfilled' && x.value && matches(x.value.title) && x.value.type !== 'disambiguation' && x.value.extract)
      .map(({ value: v }) => ({
        src: 'wikipedia',
        title: v.title || '',
        author: '',
        desc: v.extract || '',
        cover: httpsify((v.thumbnail && v.thumbnail.source) || ''),
        url: httpsify((v.content_urls && v.content_urls.desktop && v.content_urls.desktop.page) || ''),
      }));
  }, title, author);

  /* A search box that fills a form when a result is picked. onPick(book). No heading over it: its «دوّر» button
     says what it does (shelf-r4-4); the box keeps the name for screen readers. */
  B.box = (id) => `<div class="bsearch" id="${id}">
      <div class="bs-row"><input id="${id}-q" type="search" dir="auto" autocomplete="off" aria-label="${L('دوّر على الكتاب', 'Look the book up', 'ابحث عن الكتاب')}" placeholder="${L('كتاب أو مؤلف أو ISBN', 'Book, author or ISBN', 'كتاب أو مؤلف أو ISBN')}"><button type="button" class="btn sm" data-bs-go>${L('دوّر', 'Search', 'ابحث')}</button></div>
      <div class="bs-res" id="${id}-res" aria-live="polite"></div>
    </div>`;
  B.bind = (root, id, onPick) => {
    const wrap = root.querySelector('#' + id);
    if (!wrap) return;
    const input = wrap.querySelector('#' + id + '-q');
    const out = wrap.querySelector('#' + id + '-res');
    let results = [];
    let n = 0;
    const run = async () => {
      const q = input.value.trim();
      if (q.length < 2) return;
      const my = ++n;
      out.innerHTML = `<p class="muted sm">${L('بدوّر…', 'Searching…', 'جار البحث…')}</p>`;
      try {
        results = await B.search(q);
        if (my !== n) return;
        out.innerHTML = results.length
          ? results
              .map(
                (b, i) => `<button type="button" class="bs-it" data-i="${i}">${b.cover ? `<img src="${esc(b.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : V.genCover(b.title, b.author, 'xs')}<span><b dir="auto">${esc(b.title)}</b><small dir="auto">${esc([b.author, b.publisher, b.year || (b.first ? L(`أول طبعة ${b.first}`, `First published ${b.first}`, `أول طبعة ${b.first}`) : '')].filter(Boolean).join(' • '))}${b.pages ? ` • ${L.count(b.pages, 'page')}` : ''}</small></span></button>`
              )
              .join('')
          : `<p class="muted sm">${L('ملقيتش حاجة، اكتب البيانات بإيدك.', 'Nothing found; type the details yourself.', 'لا توجد نتائج، اكتب البيانات بنفسك.')}</p>`;
      } catch (e) {
        out.innerHTML = `<p class="muted sm">${L('البحث مش متاح دلوقتي. اتأكد من النت.', 'Search is unavailable right now. Check your connection.', 'البحث غير متاح الآن. تأكد من اتصالك بالإنترنت.')}</p>`;
      }
    };
    const deb = U.debounce(run, 500);
    input.addEventListener('input', deb);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        run();
      }
    });
    wrap.addEventListener('click', (e) => {
      if (e.target.closest('[data-bs-go]')) run();
      const it = e.target.closest('[data-i]');
      if (it) {
        const b = results[+it.dataset.i];
        out.innerHTML = '';
        input.value = '';
        onPick(b);
      }
    });
  };

  /* Cover from the phone camera or gallery → small JPEG data URL (kept tiny for the database). */
  B.coverFromFile = (file) =>
    new Promise((res, rej) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 360 / img.width, 540 / img.height);
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        let q = 0.78, out = c.toDataURL('image/jpeg', q);
        while (out.length > 60000 && q > 0.35) out = c.toDataURL('image/jpeg', (q -= 0.1));
        c.toBlob((blob) => res({ blob, dataUrl: out }), 'image/jpeg', q);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        rej(new Error('image'));
      };
      img.src = url;
    });

  /* Cover field: preview + "photograph the cover" + remove. State lives in data-cover on the wrapper. */
  // notes63 B7-3: a tap on the cover (or its button) asks «صوّر الغلاف / اختار من الصور» (B.pickCover): two hidden
  // inputs, the camera's with `capture` and the gallery's without (one input with `capture="environment"` went straight
  // to the camera on Android, so a picture from the gallery could never be the cover), as «المجلس»'s picture tray
  // o.short (climb 52, «بيانات الكتاب»): «غيّر الغلاف»
  // and «شيل الغلاف» with a bin, red words and a red-tinted edge on a white fill, so «غيّر الغلاف» stays the stronger
  // one (notes-r6-11: the middle way between r4's red pill and r5's neutral ✕, which looked like the sheet's close)
  // o.chip (the shelf add form): the whole cover is «صورة الغلاف» (one label around the preview, shelf-r7-1; a 30px
  // chip on its corner was the only way in), a camera badge inside its lower corner says so; «شيل الغلاف» a ✕ chip
  // on its upper corner (each named for screen readers, a 44px touch area)
  const coverInputs = '<input type="file" accept="image/*" capture="environment" hidden data-cf-file data-cf-cam><input type="file" accept="image/*" hidden data-cf-file data-cf-gal>';
  B.pickCover = (w) =>
    V.menu([
      { ic: 'camera', cls: 'cf-pick-cam', t: L('صوّر الغلاف', 'Take a photo', 'صوّر الغلاف'), fn: () => w.querySelector('[data-cf-cam]').click() },
      { ic: 'image', cls: 'cf-pick-gal', t: L('اختار من الصور', 'Choose from your photos', 'اختر من الصور'), fn: () => w.querySelector('[data-cf-gal]').click() },
    ], L('غلاف الكتاب', 'Book cover', 'غلاف الكتاب'), 'cf-pick');
  B.coverField = (id, cover, title, o = {}) => o.chip ? `<div class="cover-field cf-chip" id="${id}" data-cover="${esc(cover || '')}">
      <label class="cf-up" role="button" tabindex="0" aria-haspopup="menu" aria-label="${L('صورة الغلاف', 'Cover photo', 'صورة الغلاف')}" title="${L('صورة الغلاف', 'Cover photo', 'صورة الغلاف')}"><span class="cf-prev">${V.coverOf({ cover, title: title || '' }, 'sm')}</span><span class="cf-cam" aria-hidden="true">${icon('camera')}</span></label>${coverInputs}
      <button type="button" class="cf-x" data-cf-clear ${cover ? '' : 'hidden'} aria-label="${L('شيل الغلاف', 'Remove cover', 'احذف الغلاف')}" title="${L('شيل الغلاف', 'Remove cover', 'احذف الغلاف')}">${icon('close')}</button>
    </div>` : `<div class="cover-field" id="${id}" data-cover="${esc(cover || '')}">
      <span class="cf-prev">${V.coverOf({ cover, title: title || '' }, 'sm')}</span>
      <div class="cf-acts${o.short ? ' row' : ''}"><button type="button" class="btn ghost sm" data-cf-pick aria-haspopup="menu">${icon('upload')}${o.short ? L('غيّر الغلاف', 'Change cover', 'غيّر الغلاف') : L('صورة الغلاف', 'Cover photo', 'صورة الغلاف')}</button>
${coverInputs}
      ${o.short ? `<button type="button" class="btn ghost sm cf-off" data-cf-clear ${cover ? '' : 'hidden'}>${icon('trash')}${L('شيل الغلاف', 'Remove cover', 'احذف الغلاف')}</button>` : `<button type="button" class="lnk sm" data-cf-clear ${cover ? '' : 'hidden'}>${L('شيل الغلاف', 'Remove cover', 'احذف الغلاف')}</button>`}</div>
    </div>`;
  // `own`: bindCover's own step; any other (a search result, a typed title) replaces an upload still running (B8-12)
  B.setCover = (root, id, cover, title, own) => {
    const w = root.querySelector('#' + id);
    if (!w) return;
    if (!own && w._cg != null) {
      w._cg++;
      w.classList.remove('busy');
    }
    w.dataset.cover = cover || '';
    w.querySelector('.cf-prev').innerHTML = V.coverOf({ cover, title: title || '' }, 'sm');
    w.querySelector('[data-cf-clear]').hidden = !cover;
  };
  /* notes63 B8-12: a picked photo is only a preview (its data URL never goes into `data-cover`, which is what the forms
     save: a 60 KB data URL is past a shelf row's 32 KB and failed the whole save) until its upload lands; then the
     uploaded link is the cover. A failed upload puts the old cover back. `.busy` while it uploads (the forms wait:
     B.coverBusy). Each pick or «شيل الغلاف» starts a new generation (`w._cg`), so an upload that ends after it is
     ignored. The input is emptied after reading, so the same file can be picked again. */
  B.bindCover = (root, id, getTitle) => {
    const w = root.querySelector('#' + id);
    if (!w) return;
    w._cg = 0;
    const preview = (src) => {
      w.querySelector('.cf-prev').innerHTML = V.coverOf({ cover: src, title: getTitle() || '' }, 'sm');
      w.querySelector('[data-cf-clear]').hidden = false;
    };
    w.addEventListener('change', async (e) => {
      const f = e.target.closest('[data-cf-file]');
      if (!f || !f.files[0]) return;
      const file = f.files[0];
      f.value = '';
      const gen = ++w._cg;
      const old = w.dataset.cover || '';
      // notes63 B9-8: busy from the pick, while the photo is still being shrunk (a save then waited for nothing and kept
      // the old cover); cleared on every end of this generation (a newer one owns it)
      w.classList.add('busy');
      try {
        const { blob, dataUrl } = await B.coverFromFile(file);
        if (gen !== w._cg) return;
        if (!(A.P && A.P.uploadCover)) {
          w.classList.remove('busy');
          return B.setCover(root, id, dataUrl, getTitle(), true);
        }
        preview(dataUrl);
        const url = await A.P.uploadCover(blob);
        if (gen !== w._cg) return;
        w.classList.remove('busy');
        B.setCover(root, id, url, getTitle(), true);
      } catch (er) {
        if (gen !== w._cg) return;
        w.classList.remove('busy');
        B.setCover(root, id, old, getTitle(), true);
        U.toast(L('مقدرتش أرفع الصورة', "Couldn't upload the picture", 'تعذر رفع الصورة'), 'warn');
      }
    });
    w.addEventListener('click', (e) => {
      if (e.target.closest('[data-cf-clear]')) B.setCover(root, id, '', getTitle()); // an upload still running is dropped
      if (e.target.closest('.cf-up, [data-cf-pick]')) {
        e.preventDefault();
        B.pickCover(w);
      }
    });
    // the cover is a label with a button's role: Enter / Space ask too
    w.addEventListener('keydown', (e) => {
      const up = (e.key === 'Enter' || e.key === ' ') && e.target.closest('.cf-up');
      if (!up) return;
      e.preventDefault();
      B.pickCover(w);
    });
  };
  // B8-12: the cover is still uploading (a form waits for it, or says so)
  B.coverBusy = (root, id) => {
    const w = root.querySelector('#' + id);
    return !!(w && w.classList.contains('busy'));
  };
  B.coverWaitMsg = () => L('استنى الغلاف يترفع الأول', 'Wait for the cover to upload', 'انتظر حتى يُرفع الغلاف');
  B.coverValue = (root, id) => {
    const w = root.querySelector('#' + id);
    return w ? w.dataset.cover || '' : '';
  };

  /* Cover image or the generated design, with a graceful fallback if the remote image fails. */
  V.coverOf = (it, cls = '') => {
    if (it && it.cover) {
      const [bg, fg] = U.spineOf(it.title);
      return `<span class="cover ${cls}" style="--bg:${bg};--fg:${fg}"><img src="${esc(it.cover)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('gen','broken');this.remove()"></span>`;
    }
    return V.genCover(it ? it.title : '', it ? it.author : '', cls);
  };
})();
