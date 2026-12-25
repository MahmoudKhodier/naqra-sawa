/* Pictures (R2, round 49; spec .ui-climb/notes48/spec-v2.md «R2» and the owner's changes at its end).

   Data
     A circle book's picture: one doc per picture, col 'pics' (S.pics):
       {b, by, at, path, th, w, h, kb, tkb, bg, cap?, pl, pin?, msg?, ch?}
       path = '<circle>/<book>/<uid>/<id>.webp' (or .jpg), th = the same with '_t' (the thumbnail);
       pl   = {k:'book'} | {k:'p', from, to, y?} | {k:'w', wid, from, to} | {k:'r', from, to, of?: {ch: [id, id]} | {w: [wid, wid]}}
              (pages frozen when sent: a replan or a renamed chapter never moves it; the label is worked out when drawn).
              y (pic-line): one page only (from === to), a line on it as a fraction of the page's height (0–1); the
              reader's 📷 sits by that line. Older apps ignore it and draw the mark at the page's top.
     The message in «المجلس» is the ordinary msgs doc with pics: [id…] (1–10). With no words, text = «📷 صورة» and
       pt: 1: new apps hide that stand-in (old apps print it; a caption lives on the picture only, so old apps and the
       reply notification never show one).
     «صوري» (a private book): data/users/<me>/my/pics/<id> (S.myPics), files '<circle>/private/<uid>/pics/<id>.webp'.
     The server's rules and caps: supabase/migrations/20261204000000_pics.sql (30 full pictures a day a member, the
     circle's 200 MB and my own 50 MB, each its own budget; «خاص» pictures and voice: 50 MB of the sender's own,
     never a circle's, 20261217040000_dm_space.sql). The app checks the same numbers first (pics_usage).

   Files are never shown through a signed URL in the page: the bytes are fetched once (authenticated download), kept
   in IndexedDB ('qs-pics', its own 120 MB, oldest out first: never pushes a book's PDF out). Thumbnails are shown
   through an object URL kept per path (Pics.url; at most ~60, the least recently drawn ones not on screen are revoked),
   so a redraw (V.patch) renders the same src and nothing goes blank. A full picture only lives in the viewer, which
   makes its own URL and revokes it on the next slide and on close.

   «من غير حرق»: someone else's picture whose place starts past my reach (D.reach) is a locked tile, never fetched,
   with no caption, wherever it is drawn (a range unlocks at its first page; «الكتاب كله» never locks). */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G, P } = A;
  const esc = U.esc;
  const icon = U.icon;
  const Pics = (A.Pics = {});

  const MAX = 10; // pictures a message
  const SHORT = 1620; // the short side at most
  const LONG = 4096; // never a canvas past this on either side (phones' limit)
  const TARGET = 900 * 1024; // the file aimed at
  const HARD = 2 * 1024 * 1024 - 8192; // the bucket's limit
  const FLOOR = 900; // shrinking for size stops here on the short side (only the 4096 long side goes past it: a very
  // tall picture is scaled down whole, and the tray says its words get small)
  const THUMB = 480; // the thumbnail's long side
  Pics.MAX = MAX;

  /* ---------- where a picture is (pl) ---------- */
  Pics.start = (pl) => (!pl || pl.k === 'book' ? 0 : Math.max(0, +pl.from || 0));
  // the line a one-page place sits at (pl.y, 0–1), else null (the whole page)
  Pics.lineY = (pl) => (pl && pl.k === 'p' && +pl.from === +pl.to && typeof pl.y === 'number' && pl.y >= 0 && pl.y <= 1 ? pl.y : null);
  const pp = (a, z) => (a === z ? L(`ص ${L.num(a)}`, `p. ${a}`, `ص ${L.num(a)}`) : L(`ص ${L.num(a)}–${L.num(z)}`, `pp. ${a}–${z}`, `ص ${L.num(a)}–${L.num(z)}`));
  Pics.plLabel = (bid, pl) => {
    if (bid === '_c') return L('عام', 'General', 'عام');
    if (!pl || pl.k === 'book') return L('الكتاب كله', 'The whole book', 'الكتاب كله');
    const book = D.book(bid); // a private book's too («صوري» have places since R3)
    if (pl.k === 'w' && book) {
      const w = G.wirds(book).find((x) => x.id === pl.wid);
      if (w) return L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`, `الورد ${L.num(w.n)}`);
    }
    if (pl.k === 'r' && pl.of && book) {
      if (Array.isArray(pl.of.w) && pl.of.w.length) {
        const ws = G.wirds(book);
        const a = ws.find((x) => x.id === pl.of.w[0]), z = ws.find((x) => x.id === pl.of.w[pl.of.w.length - 1]);
        if (a && z) return a === z ? L(`الورد ${L.num(a.n)}`, `Portion ${a.n}`, `الورد ${L.num(a.n)}`) : L(`الأوراد ${L.num(a.n)}–${L.num(z.n)}`, `Portions ${a.n}–${z.n}`, `الأوراد ${L.num(a.n)}–${L.num(z.n)}`);
      }
      if (Array.isArray(pl.of.ch) && pl.of.ch.length && V.chaptersOf) {
        const chs = V.chaptersOf(book);
        const ia = chs.findIndex((c) => c.c.id === pl.of.ch[0]), iz = chs.findIndex((c) => c.c.id === pl.of.ch[pl.of.ch.length - 1]);
        if (ia >= 0 && iz >= 0) return ia === iz ? L(`الفصل ${L.num(ia + 1)}`, `Chapter ${ia + 1}`, `الفصل ${L.num(ia + 1)}`) : L(`الفصل ${L.num(ia + 1)}–${L.num(iz + 1)}`, `Chapters ${ia + 1}–${iz + 1}`, `الفصول ${L.num(ia + 1)}–${L.num(iz + 1)}`);
      }
    }
    return pp(+pl.from, +pl.to) + (Pics.lineY(pl) != null ? ' ' + L('(عند سطر)', '(at a line)', '(عند سطر)') : '');
  };
  /* Locked for me («من غير حرق»): someone else's, placed past how far I've got — wherever it is drawn (a future
     portion's own «مجلس الورد» too: anyone can open that chip before reaching it). */
  Pics.locked = (p) => {
    if (!p || !V.noSpoil || !V.noSpoil() || p.by === S.me || D.isPrivate(p.b)) return false;
    const st = Pics.start(p.pl);
    if (!st) return false;
    return st > D.reach(p.b);
  };
  const portionPl = (w) => ({ k: 'w', wid: w.id, from: w.from, to: w.to });
  // where a new picture goes unless the 📍 pill says otherwise: «عام» → the whole book, a portion's → that portion
  const defaultPl = (bid, ch) => {
    const book = S.books.get(bid);
    const w = book && ch && ch !== 'gen' ? G.wirds(book).find((x) => x.id === ch) : null;
    return w ? portionPl(w) : { k: 'book' };
  };

  /* ---------- reading the docs ---------- */
  const num = (x, d = 0) => (Number.isFinite(+x) ? +x : d);
  const colour = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#8a8f99');
  const isMine = (p) => D.isPrivate(p && p.b);
  const ownPath = (p, x) => {
    if (typeof x !== 'string' || x.includes('..')) return false;
    const C = P.pics ? P.pics.circle() : '';
    // «صوري»: my own folder in any circle (the book's, or the one it was kept from); only I can read it anyway
    return isMine(p) ? x.split('/').slice(1, 4).join('/') === `private/${S.me}/pics` && x.split('/').length === 5 : x.startsWith(`${C}/${p.b}/${p.by}/`);
  };
  const ok = (p) => !!p && !!p.b && ownPath(p, p.path) && ownPath(p, p.th);
  Pics.get = (id) => (S.pics && S.pics.get(id)) || (S.myPics && S.myPics.get(id)) || null;
  /* A book's pictures (live, newest first): the circle's, or «صوري» on a private book. */
  // Book collections (notebook and backup included) exclude the general chat.
  Pics.of = (bid) => bid === '_c' ? [] : [...((D.isPrivate(bid) ? S.myPics : S.pics) || new Map()).values()].filter((p) => p.b === bid && ok(p)).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  // a message's pictures: only the sender's own, made for this very message (the server checks the same)
  Pics.ofMsg = (m) => (Array.isArray(m && m.pics) ? m.pics.map((id) => S.pics.get(id)).filter((p) => ok(p) && p.b === m.b && p.msg === m.id && p.by === m.by) : []);
  // the stand-in an older app prints («📷 صورة»); a new app hides it (an older app's edit makes it words again)
  Pics.standIn = (n) => `📷 ${n > 1 ? L.count(n, 'picture') : L('صورة', 'Photo', 'صورة')}`;
  Pics.hideText = (m) => !!(m && Array.isArray(m.pics) && m.pics.length && m.pt && /^📷[^\n]{0,24}$/u.test(String(m.text || '')));
  Pics.quote = (m) => (Pics.hideText(m) ? Pics.standIn(m.pics.length) : String((m && m.text) || ''));
  Pics.can = (bid) => !!(P.pics && D.canWrite() && bid && (bid === '_c' || (!D.isPrivate(bid) && S.books.has(bid))));
  // «＋ ضيف صورة» (R3, no message): a circle book, or «صوري» on a private book of mine
  Pics.canAdd = (bid) => !!(P.pics && D.canWrite() && bid && bid !== '_c' && (D.isPrivate(bid) ? S.myBooks.has(bid) : S.books.has(bid)));

  /* ---------- the bytes: IndexedDB + an object URL per thumbnail ---------- */
  const URLS = new Map(); // thumbnail path → object URL (the same src on every draw); least recently drawn first
  const URL_MAX = 60; // past this, the least recently drawn ones not on screen are revoked (made again from IndexedDB)
  let LIMIT = 120 * 1024 * 1024; // (tests lower it: Pics._limit)
  let dbp = null;
  const idb = () => {
    if (!dbp) {
      dbp = new Promise((res, rej) => {
        try {
          const r = indexedDB.open('qs-pics', 1);
          r.onupgradeneeded = () => r.result.createObjectStore('b');
          r.onsuccess = () => res(r.result);
          r.onerror = () => rej(r.error);
        } catch (e) {
          rej(e);
        }
      });
      setTimeout(prune, 4000);
    }
    return dbp;
  };
  const tx = (mode, fn) =>
    idb().then(
      (db) =>
        new Promise((res) => {
          try {
            const t = db.transaction('b', mode);
            const out = fn(t.objectStore('b'));
            t.oncomplete = () => res(out && 'result' in out ? out.result : null);
            t.onerror = t.onabort = () => res(null);
          } catch (e) {
            res(null);
          }
        }),
      () => null
    );
  // which paths are kept, their size and when last shown: written a second after the last change (not per picture)
  let IX = null, ixT = 0;
  const ix = () => IX || (IX = U.store.get('picIx', {}));
  const ixSave = () => {
    clearTimeout(ixT);
    ixT = setTimeout(() => U.store.set('picIx', ix()), 1000);
  };
  // once a session: bytes the index doesn't know (the app was closed before the index was saved) go, so the
  // 120 MB stays true
  const prune = () =>
    tx('readwrite', (s) => {
      const r = s.getAllKeys();
      r.onsuccess = () => {
        const x = ix();
        for (const k of r.result || []) if (!x[k]) s.delete(k);
      };
      return null;
    });
  const dropUrl = (path) => {
    const u = URLS.get(path);
    if (u) URL.revokeObjectURL(u);
    URLS.delete(path);
  };
  const keep = async (path, buf, type) => {
    const x = ix();
    x[path] = [buf.byteLength, Date.now()];
    let total = Object.values(x).reduce((s, v) => s + v[0], 0);
    const gone = [];
    for (const [k, v] of Object.entries(x).sort((a, b) => a[1][1] - b[1][1])) {
      if (total <= LIMIT) break;
      if (k === path) continue;
      gone.push(k);
      total -= v[0];
      delete x[k];
    }
    for (const k of gone) if (!onScreen(k)) dropUrl(k); // one on screen keeps its URL (trim() takes it once it's gone)
    ixSave();
    await tx('readwrite', (s) => {
      for (const k of gone) s.delete(k);
      return s.put({ buf, type }, path);
    });
  };
  const onScreen = (path) => !!document.querySelector(`img[data-pic="${CSS.escape(path)}"]`);
  const touch = (path) => {
    const u = URLS.get(path);
    if (u) URLS.delete(path), URLS.set(path, u);
    return u;
  };
  const trim = () => {
    if (URLS.size <= URL_MAX) return;
    for (const path of [...URLS.keys()]) {
      if (URLS.size <= URL_MAX) break;
      if (!onScreen(path)) dropUrl(path);
    }
  };
  // a thumbnail's bytes → its object URL, put on every <img> drawn for it
  const show = (path, blob) => {
    if (URLS.has(path)) return touch(path);
    const u = URL.createObjectURL(blob);
    URLS.set(path, u);
    for (const im of document.querySelectorAll(`img[data-pic="${CSS.escape(path)}"]`)) {
      if (im.getAttribute('src') !== u) im.src = u;
      const t = im.closest('.ptile, .pg-it');
      if (t) t.classList.remove('fail');
    }
    trim();
    return u;
  };
  Pics.url = (path) => touch(path) || '';
  Pics._urls = () => [...URLS.keys()]; // for the tests: which object URLs are alive
  Pics._limit = (n) => (LIMIT = n || 120 * 1024 * 1024); // for the tests: a small cache
  Pics._keep = (path, buf, type) => keep(path, buf, type); // for the tests: bytes into the cache
  const busy = new Map();
  /* The bytes of a path: this phone's copy, else downloaded once (signed in; RLS decides) and kept. */
  Pics.blob = async (path) => {
    const v = await tx('readonly', (s) => s.get(path));
    if (v && v.buf) {
      const x = ix();
      if (x[path]) (x[path][1] = Date.now()), ixSave();
      return new Blob([v.buf], { type: v.type || 'image/webp' });
    }
    const b = await P.pics.download(path);
    const buf = await b.arrayBuffer();
    keep(path, buf, b.type).catch(() => {});
    return new Blob([buf], { type: b.type || 'image/webp' });
  };
  /* A thumbnail's object URL (made once, kept while drawn). Full pictures never go through here: see the viewer. */
  Pics.load = (path) => {
    if (URLS.has(path)) return Promise.resolve(touch(path));
    if (busy.has(path)) return busy.get(path);
    const pr = Pics.blob(path)
      .then((b) => show(path, b))
      .finally(() => busy.delete(path));
    busy.set(path, pr);
    return pr;
  };
  Pics.forget = (paths) => {
    const x = ix();
    for (const p of paths) {
      dropUrl(p);
      delete x[p];
    }
    ixSave();
    return tx('readwrite', (s) => {
      for (const p of paths) s.delete(p);
    });
  };
  /* <img> for a thumbnail: its src when this phone has it, else filled when it comes into view (4 at a time). */
  const img = (path, alt = '', cls = 'pic-im') => {
    const u = touch(path);
    return `<img class="${cls}" data-pic="${esc(path)}"${u ? ` src="${u}"` : ''} alt="${esc(alt)}" draggable="false">`;
  };
  const queue = [];
  let running = 0;
  const pump = () => {
    while (running < 4 && queue.length) {
      const path = queue.shift();
      running++;
      Pics.load(path)
        .catch(() => {
          // marked failed, and free to be tried again (on «online», or the next time it is drawn)
          for (const im of document.querySelectorAll(`img[data-pic="${CSS.escape(path)}"]`)) {
            delete im.dataset.rtObs;
            const t = im.closest('.ptile, .pg-it');
            if (t) t.classList.add('fail');
          }
        })
        .finally(() => {
          running--;
          pump();
        });
    }
  };
  const io = window.IntersectionObserver
    ? new IntersectionObserver(
        (ents) => {
          for (const e of ents) {
            if (!e.isIntersecting) continue;
            io.unobserve(e.target);
            const path = e.target.dataset.pic;
            if (!URLS.has(path) && !busy.has(path) && !queue.includes(path)) queue.push(path);
          }
          pump();
        },
        { rootMargin: '300px' }
      )
    : null;
  Pics.mount = (root) => {
    if (!root || !P.pics) return;
    for (const im of root.querySelectorAll('img[data-pic]')) {
      const path = im.dataset.pic;
      if (URLS.has(path)) {
        if (im.getAttribute('src') !== URLS.get(path)) im.src = URLS.get(path);
        continue;
      }
      if (im.dataset.rtObs === path) continue;
      im.dataset.rtObs = path;
      if (io) io.observe(im);
      else if (!queue.includes(path)) queue.push(path), pump();
    }
  };
  V.after = V.after || [];
  V.after.push((root) => Pics.mount(root));

  /* ---------- making the files: upright, no location data, WebP (JPEG where the browser can't), small ---------- */
  const canvas = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const toBlob = (c, type, q) => new Promise((res) => c.toBlob((b) => res(b), type, q));
  let webp = null; // can this browser encode WebP? (toBlob gives a PNG without saying so where it can't)
  const canWebp = async () => {
    if (webp === null) {
      const b = await toBlob(canvas(2, 2), 'image/webp', 0.8);
      webp = !!b && b.type === 'image/webp';
    }
    return webp;
  };
  // decodes the file the right way up (EXIF orientation applied); a photo the browser can't read (HEIC on most) → null
  // a picture's size (upright) from its header, without drawing it
  const sizeOf = (file) =>
    new Promise((res) => {
      const u = URL.createObjectURL(file);
      const im = new Image();
      const done = (v) => {
        URL.revokeObjectURL(u);
        res(v);
      };
      im.onload = () => done(im.naturalWidth && im.naturalHeight ? { w: im.naturalWidth, h: im.naturalHeight } : null);
      im.onerror = () => done(null);
      im.src = u;
    });
  // fit = {w, h}: decode straight to that size (a 50 MP photo is ~200 MB decoded whole; this never holds that).
  // If the browser sized it before turning it upright (the shape comes out crossed), it is decoded whole instead.
  const decode = async (file, fit) => {
    if (window.createImageBitmap) {
      if (fit) {
        try {
          const bm = await createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth: fit.w, resizeHeight: fit.h, resizeQuality: 'high' });
          if (Math.abs(bm.width / bm.height - fit.w / fit.h) < 0.02) return bm;
          bm.close();
        } catch (e) {}
      }
      try {
        return await createImageBitmap(file, { imageOrientation: 'from-image' });
      } catch (e) {}
    }
    const u = URL.createObjectURL(file);
    try {
      const im = new Image();
      im.decoding = 'async';
      im.src = u;
      await im.decode();
      return im;
    } catch (e) {
      return null;
    } finally {
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    }
  };
  const draw = (src, sx, sy, sw, sh, w, h, white) => {
    const c = canvas(w, h);
    const x = c.getContext('2d');
    if (white) {
      x.fillStyle = '#fff';
      x.fillRect(0, 0, w, h);
    }
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, sx, sy, sw, sh, 0, 0, w, h);
    return c;
  };
  const free = (c) => c && ((c.width = 0), (c.height = 0));
  /* file → {blob, type, ext, w, h, kb, tb, ttype, text, tkb, bg, thin}. Short side ≤ 1620, long side ≤ 4096: a very
     tall infographic is scaled down whole (one file, never strips, owner); shrinking for size stops at 900 px on the
     short side, but the 4096 cap can take a picture taller than ~4.5:1 under it: then `thin` is set and the tray says
     the words get small. Errors: code 'heic' | 'big' | 'bad'. */
  Pics.shrink = async (file) => {
    if (!file || file.size > 80 * 1024 * 1024) throw Object.assign(new Error('big'), { code: 'big' });
    const sz = await sizeOf(file);
    const s0 = sz ? Math.min(1, SHORT / Math.min(sz.w, sz.h), LONG / Math.max(sz.w, sz.h)) : 1;
    const src = await decode(file, s0 < 0.9 ? { w: Math.max(1, Math.round(sz.w * s0)), h: Math.max(1, Math.round(sz.h * s0)) } : null);
    if (!src) throw Object.assign(new Error('unreadable'), { code: /hei[cf]/i.test(file.type + ' ' + file.name) ? 'heic' : 'bad' });
    try {
      const w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight;
      if (!w0 || !h0) throw Object.assign(new Error('empty'), { code: 'bad' });
      const wp = await canWebp();
      const type = wp ? 'image/webp' : 'image/jpeg';
      let s = Math.min(1, SHORT / Math.min(w0, h0), LONG / Math.max(w0, h0));
      let blob = null, W = 0, H = 0;
      for (let i = 0; i < 8; i++) {
        W = Math.max(1, Math.round(w0 * s));
        H = Math.max(1, Math.round(h0 * s));
        const c = draw(src, 0, 0, w0, h0, W, H, !wp);
        for (const q of wp ? [0.8, 0.72, 0.64] : [0.82, 0.74, 0.66]) {
          blob = await toBlob(c, type, q);
          if (blob && blob.size <= TARGET) break;
        }
        free(c);
        if (!blob) throw Object.assign(new Error('encode'), { code: 'bad' });
        if (blob.size <= TARGET || Math.min(W, H) * 0.85 < FLOOR) break;
        s *= 0.85;
      }
      if (blob.size > HARD) throw Object.assign(new Error('big'), { code: 'big' });
      // the thumbnail keeps the picture's shape; only one taller than 4:5 is cut, from the top
      const ch = h0 / w0 > 1.25 ? Math.round(w0 * 1.25) : h0;
      const k = THUMB / Math.max(w0, ch);
      const tc = draw(src, 0, 0, w0, ch, Math.max(1, Math.round(w0 * Math.min(1, k))), Math.max(1, Math.round(ch * Math.min(1, k))), !wp);
      const tb = await toBlob(tc, type, wp ? 0.7 : 0.75);
      // its colour, for a tile still loading or locked
      const one = draw(tc, 0, 0, tc.width, tc.height, 1, 1, false);
      const d = one.getContext('2d').getImageData(0, 0, 1, 1).data;
      free(tc);
      free(one);
      const ext = wp ? 'webp' : 'jpg';
      return { blob, type, ext, w: W, h: H, kb: Math.max(1, Math.round(blob.size / 1024)), tb, ttype: type, text: ext, tkb: Math.max(1, Math.round(tb.size / 1024)), bg: '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join(''), thin: Math.min(W, H) < FLOOR && Math.min(W, H) < (sz ? Math.min(sz.w, sz.h) : Math.min(w0, h0)) - 1 };
    } finally {
      if (src.close) src.close();
    }
  };
  const askOne = () => L('الصورة دي عن إيه؟', 'What is this picture about?', 'عمّ هذه الصورة؟');
  // majlis-r3-6: one short line (it was a sentence and a half): what happens, then what to do
  const thinMsg = () => L('الصورة طويلة قوي والكلام هيصغر — قصّها جزئين', 'Too tall: its words will shrink — cut it in two', 'الصورة طويلة جدًا وسيصغر كلامها — قصّها جزأين');
  const shrinkMsg = (code) =>
    code === 'heic'
      ? L('الموبايل مش عارف يقرا الصورة دي (HEIC). غيّر إعداد الكاميرا لـ«الأكثر توافقًا» (JPEG) أو ابعتها سكرين شوت.', "This phone can't read that picture (HEIC). Set the camera to “Most compatible” (JPEG), or send a screenshot of it.", 'لا يستطيع الهاتف قراءة هذه الصورة (HEIC). غيّر إعداد الكاميرا إلى «الأكثر توافقًا» (JPEG)، أو أرسل لقطة شاشة لها.')
      : code === 'big'
        ? L('الصورة دي كبيرة قوي ومش راضية تصغر. جرّب صورة تانية.', "That picture is too big and won't shrink. Try another one.", 'هذه الصورة كبيرة جدًا ولا يمكن تصغيرها. جرّب صورة أخرى.')
        : L('مقدرتش أفتح الصورة دي. جرّب صورة تانية.', "Couldn't open that picture. Try another one.", 'تعذّر فتح هذه الصورة. جرّب صورة أخرى.');

  /* ---------- usage and the server's caps, worded ---------- */
  // under 10 MB one decimal, and never «٠» for something there (a few pictures read «٠٫٤», not «٠»)
  const mb = (x) => {
    const m = (x || 0) / 1048576;
    if (m >= 10) return L.num(Math.round(m));
    return L.num(m > 0 ? Math.max(0.1, Math.round(m * 10) / 10) : 0, { maximumFractionDigits: 1 });
  };
  Pics.usage = (circle) => P.pics.usage(circle);
  const capMsg = (k, n) =>
    k === 'day'
      ? n > 0
        ? L(`فاضلك ${L.count(n, 'picture')} بس النهارده (الحد ٣٠ صورة في اليوم).`, `Only ${L.count(n, 'picture')} left for today (30 a day at most).`, `بقي لك ${L.count(n, 'picture')} فقط اليوم (الحد ٣٠ صورة في اليوم).`)
        : L('خلّصت النهارده: ٣٠ صورة ورسالة صوتية في اليوم. جرّب بكرة.', "You've used today's 30 pictures and voice messages. Try tomorrow.", 'استهلكت حدّ اليوم: ٣٠ صورة ورسالة صوتية في اليوم. حاول غدًا.')
      : k === 'circle'
        ? L('مساحة الصور والصوت في الحلقة خلصت (٢٠٠ ميجا). اطلب من صاحب الحلقة أو المشرف يمسح حاجات قديمة.', "The circle's space for pictures and voice is full (200 MB). Ask the owner or an admin to delete some old ones.", 'امتلأت مساحة الصور والصوت في الحلقة (٢٠٠ ميغابايت). اطلب من صاحب الحلقة أو المشرف حذف بعض القديم.')
        : k === 'dm'
          ? dmFull(n)
          : L('مساحة صورك خلصت (٥٠ ميجا). امسح صور قديمة من «صوري» وجرّب تاني.', 'Your picture space is full (50 MB). Delete some old ones from “My pictures” and try again.', 'امتلأت مساحة صورك (٥٠ ميغابايت). احذف صورًا قديمة من «صوري» وحاول مرة أخرى.');
  /* «خاص» (n68 xq, 20261217040000_dm_space.sql): pictures and voice there are on the sender's own budget (dmMax,
     50 MB), never the circle's. The words name my own space; dm.js uses them for the server's refusals too. */
  let dmMax = 52428800;
  const dmFull = (max) => {
    const m = mb(max || dmMax);
    return L(`مساحة صورك وصوتك في «خاص» خلصت (${m} ميجا). امسح رسايل قديمة فيها صور أو صوت وجرّب تاني.`, `Your space for pictures and voice in Private is full (${m} MB). Delete some old messages with pictures or voice and try again.`, `امتلأت مساحة صورك وصوتك في «خاص» (${m} ميغابايت). احذف رسائل قديمة فيها صور أو صوت وحاول مرة أخرى.`);
  };
  Pics.dmFull = () => dmFull();
  Pics.dayFull = () => capMsg('day', 0);
  // an upload «خاص» refused (Storage says only "denied"): the day or my own space
  Pics.dmDenied = () =>
    dayFree
      ? L('السيرفر رفض: يمكن مساحة صورك وصوتك في «خاص» خلصت.', 'The server refused it: maybe your space for pictures and voice in Private is full.', 'رفض الخادم: ربما امتلأت مساحة صورك وصوتك في «خاص».')
      : L('السيرفر رفض: يمكن عدّيت ٣٠ صورة ورسالة صوتية النهارده، أو مساحة صورك وصوتك في «خاص» خلصت.', 'The server refused it: maybe 30 pictures and voice messages today already, or your space for pictures and voice in Private is full.', 'رفض الخادم: ربما تجاوزت ٣٠ صورة ورسالة صوتية اليوم، أو امتلأت مساحة صورك وصوتك في «خاص».');
  /* My «خاص» space from the last usage answer: {dm, dmMax}, or null (not asked yet, or a server without it). The tray
     of a «خاص» thread shows it in its foot (Pics.dmUseLine); asked when that tray opens and after a send. */
  let dmUse = null;
  Pics.dmUse = () => dmUse;
  const noteUse = (u) => {
    if (u && u.dmMax != null) {
      dmUse = { dm: +u.dm || 0, dmMax: +u.dmMax };
      dmMax = dmUse.dmMax;
    }
    return u;
  };
  Pics.dmRefresh = () =>
    Pics.usage()
      .then((u) => {
        noteUse(u);
        V.render();
      })
      .catch(() => {});
  Pics.dmUseLine = () => {
    if (!dmUse) return '';
    const n = `<b>${mb(dmUse.dm)}</b>`;
    const said = dmUse.dm > 0
      ? L(`مساحتك: ${n} من ${mb(dmUse.dmMax)} ميجا`, `Your space: ${n} of ${mb(dmUse.dmMax)} MB`, `مساحتك: ${n} من ${mb(dmUse.dmMax)} ميغابايت`)
      : L(`مساحتك فاضية: ${mb(dmUse.dmMax)} ميجا`, `Your space: ${mb(dmUse.dmMax)} MB free`, `مساحتك فارغة: ${mb(dmUse.dmMax)} ميغابايت`);
    return `<small class="pt-use${dmUse.dm / dmUse.dmMax > 0.85 ? ' full' : ''}">${said}</small>`;
  };
  const offMsg = () => L('محتاج إنترنت عشان الصور تتبعت. هتفضل مستنية هنا.', 'Pictures need the internet to send. They will wait here.', 'تحتاج الصور إلى الإنترنت لتُرسَل. ستبقى هنا بانتظارك.');
  const goneMsg = () => L('الصور مش متاحة دلوقتي. جرّب بعدين.', "Pictures aren't available right now. Try later.", 'الصور غير متاحة الآن. حاول لاحقًا.');
  // the circle's owner and admins have no day cap (pics_usage says dayFree): the last answer, for sendErr's wording
  let dayFree = false;
  /* Before sending n pictures of these sizes: null if it fits, else the friendly reason. */
  const preCheck = async (n, bytes, mine, circle) => {
    let u;
    try {
      u = await Pics.usage(circle);
    } catch (e) {
      return e && e.code === 'unavailable' ? goneMsg() : offMsg();
    }
    if (!u) return null;
    noteUse(u);
    dayFree = !!u.dayFree;
    if (!dayFree && u.today + n > u.dayMax) return capMsg('day', Math.max(0, u.dayMax - u.today));
    // «خاص»: my own space; a server from before it (no dmMax) still counts the open circle's
    if (mine === 'dm' && u.dmMax != null) return u.dm + bytes > u.dmMax ? capMsg('dm', u.dmMax) : null;
    if (mine === true ? u.mine + bytes > u.mineMax : u.bytes + bytes > u.max) return capMsg(mine === true ? 'mine' : 'circle');
    return null;
  };
  const sendErr = (e) =>
    e && e.code === 'unavailable'
      ? goneMsg()
      : e && e.code === 'denied'
        ? dayFree
          ? L('السيرفر رفض الصور: يمكن المساحة خلصت.', 'The server refused the pictures: maybe no space left.', 'رفض الخادم الصور: ربما امتلأت المساحة.')
          : L('السيرفر رفض الصور: يمكن عدّيت ٣٠ صورة النهارده أو المساحة خلصت.', 'The server refused the pictures: maybe 30 today already, or no space left.', 'رفض الخادم الصور: ربما تجاوزت ٣٠ صورة اليوم أو امتلأت المساحة.')
        : L('الصور مااتبعتتش. اتأكد من النت وجرّب تاني — لسه هنا.', "The pictures weren't sent. Check your connection and try again — they're still here.", 'لم تُرسل الصور. تأكد من اتصالك وحاول مرة أخرى — ما زالت هنا.');

  /* ---------- the tray in a thread's composer (state, not DOM: redraws keep it) ---------- */
  const TRAY = new Map(); // key → {b, ch, items: [{id, …shrink, cap, url, st}], pl, open, busy}
  const trayOf = (key) => TRAY.get(key);
  Pics.count = (key) => {
    const t = trayOf(key);
    return t ? t.items.length : 0;
  };
  Pics.button = (b, ch, key) =>
    Pics.can(b) ? `<button type="button" class="ib pic-btn${Pics.count(key) || (trayOf(key) || {}).open ? ' on' : ''}" data-act="pic-tray" data-b="${esc(b)}" data-ch="${esc(ch)}" data-k="${esc(key)}" aria-label="${L('ضيف صور', 'Add pictures', 'أضف صورًا')}">${icon('camera')}</button>` : '';
  // pl0: the place a message's tag gives («المجلس», majlis.js), unless 📍 picks another; a tag on another book
  // forgets a 📍 picked for the old one
  Pics.busy = (key) => !!(trayOf(key) && trayOf(key).busy);
  Pics.tray = (b, ch, key, pl0) => {
    const t = trayOf(key);
    if (!t || (!t.open && !t.items.length)) return '';
    // «المجلس»: the tag taken off (or no book to hold pictures) with pictures in the tray: it stays in sight, so they
    // can be taken out, or a book picked for them («اختار كتاب» in place of 📍)
    const stray = !(t.lib ? Pics.canAdd(b) : Pics.can(b));
    if (stray && (t.lib || !t.items.length || !V.actions['mj-pic'])) return '';
    if (!stray) {
      if (t.b !== b) Object.assign(t, { b, pl: null });
      Object.assign(t, { ch, pl0: pl0 || null });
    }
    const off = navigator.onLine === false;
    const left = MAX - t.items.length;
    const src = (cam) =>
      `<label class="pt-src${left ? '' : ' off'}">${left ? `<input type="file" accept="image/*"${cam ? ' capture="environment"' : ' multiple'} data-pic-in="${esc(key)}" hidden>` : ''}${icon(cam ? 'camera' : 'image')}<span>${cam ? L('الكاميرا', 'Camera', 'الكاميرا') : L('الصور', 'Gallery', 'الصور')}</span></label>`;
    const it = (x, i) =>
      `<span class="pt-it${x.st === 'prep' ? ' prep' : ''}" data-key="pt-${esc(x.id)}" style="--pbg:${colour(x.bg)}">
        <button type="button" class="pt-th" data-act="pic-cap" data-k="${esc(key)}" data-i="${i}" aria-label="${x.cap ? L('عدّل الوصف', 'Edit the caption', 'عدّل الوصف') : L('اكتب وصف للصورة دي', 'Write a caption for this picture', 'اكتب وصفًا لهذه الصورة')}">${x.url ? `<img src="${x.url}" alt="">` : '<i class="pt-spin"></i>'}${x.cap ? `<i class="pt-c">${icon('edit')}</i>` : ''}</button>
        <button type="button" class="pt-x" data-act="pic-rm" data-k="${esc(key)}" data-i="${i}" aria-label="${L('شيل الصورة دي', 'Remove this picture', 'أزل هذه الصورة')}">${icon('close')}</button></span>`;
    return `<div class="pic-tray${t.busy ? ' busy' : ''}" data-key="tray-${esc(key)}">
      <div class="pt-row">${src(true)}${src(false)}${t.items.map(it).join('')}</div>
      ${t.items.some((x) => x.thin) ? `<p class="pt-thin">${icon('info')}<span>${thinMsg()}</span></p>` : ''}
      <div class="pt-foot">${b === '_c' ? (/^dm-/.test(key) ? Pics.dmUseLine() : '') : stray ? `<button type="button" class="pill pt-pl pt-ask" data-act="mj-pic" data-k="${esc(key)}">📖 <span>${L('اختار كتاب للصور', 'Pick a book for them', 'اختر كتابًا للصور')}</span></button>` : `<button type="button" class="pill pt-pl" data-act="pic-place" data-k="${esc(key)}" aria-label="${t.lib ? askOne() : L('الصور دي عن إيه؟', 'What are these pictures about?', 'عمّ هذه الصور؟')}">📍 <span>${esc(Pics.plLabel(b, t.pl || t.pl0 || defaultPl(b, ch)))}</span>${t.lib ? icon('down') : ''}</button>`}
        <small class="pt-n">${L.of(t.items.length, MAX)}</small>${off ? `<small class="pt-off">${icon('info')}${L('محتاج إنترنت', 'Needs the internet', 'يحتاج إلى الإنترنت')}</small>` : ''}${t.busy ? `<small class="pt-busy">${L('بتتبعت…', 'Sending…', 'يجري الإرسال…')}</small>` : ''}</div>
    </div>`;
  };
  window.addEventListener('online', () => {
    if (TRAY.size) V.render();
    Pics.mount(document.body); // thumbnails that failed while offline are tried again
  });
  window.addEventListener('offline', () => TRAY.size && V.render());
  V.actions['pic-tray'] = (a) => {
    const key = a.dataset.k;
    const t = trayOf(key) || { b: a.dataset.b, ch: a.dataset.ch, items: [], open: false };
    TRAY.set(key, t);
    t.open = !t.open || t.items.length > 0;
    if (!t.open && !t.items.length) TRAY.delete(key);
    V.render();
    if (t.open && /^dm-/.test(key)) Pics.dmRefresh(); // «خاص»: my own space in the tray's foot
  };
  const dropItem = (x) => x.url && URL.revokeObjectURL(x.url);
  V.actions['pic-rm'] = (a) => {
    const t = trayOf(a.dataset.k);
    if (!t || t.busy) return;
    const [x] = t.items.splice(+a.dataset.i, 1);
    if (x) dropItem(x);
    V.render();
  };
  V.actions['pic-cap'] = (a) => {
    const t = trayOf(a.dataset.k);
    const x = t && t.items[+a.dataset.i];
    if (!x || t.busy) return;
    V.sheet({
      title: L('وصف الصورة', 'Caption', 'وصف الصورة'),
      html: `<form class="form pic-capf">${x.url ? `<img class="pcf-im" src="${x.url}" alt="">` : ''}
        <label for="pcf-t">${L('سطر عنها (لو حابب)', 'A line about it (optional)', 'سطر عنها (اختياري)')}</label>
        <textarea id="pcf-t" rows="2" dir="auto" maxlength="300" autofocus>${esc(x.cap || '')}</textarea>
        <div class="row-btns foot"><button class="btn">${icon('check')}${L('تمام', 'Done', 'تم')}</button></div></form>`,
      onMount: (body, api) =>
        body.querySelector('form').addEventListener('submit', (e) => {
          e.preventDefault();
          x.cap = body.querySelector('#pcf-t').value.replace(/\s+/g, ' ').trim().slice(0, 300);
          api.close();
          V.render();
        }),
    });
  };
  V.actions['pic-place'] = (a) => {
    const t = trayOf(a.dataset.k);
    if (!t || t.busy) return;
    Pics.placeSheet(t.b, t.ch, t.pl || t.pl0 || defaultPl(t.b, t.ch), (pl) => {
      t.pl = pl;
      V.render();
    }, t.lib ? askOne() : '');
  };
  /* Files chosen (camera or gallery): shrunk one at a time (a phone never holds two big photos decoded at once). */
  Pics.add = async (key, files) => {
    const t = trayOf(key);
    if (!t) return;
    const list = [...files].slice(0, MAX - t.items.length);
    if (files.length > list.length) U.toast(L(`١٠ صور في الرسالة بالكتير — خدت أول ${L.num(list.length)}.`, `10 pictures a message at most — took the first ${list.length}.`, `١٠ صور في الرسالة على الأكثر — أُخذت أول ${L.num(list.length)}.`), 'warn');
    const xs = list.map((f) => ({ id: U.rid(8), f, st: 'prep' }));
    t.items.push(...xs);
    V.render();
    for (const x of xs) {
      // taken out of the tray while waiting: dropped, never shrunk
      if (!t.items.includes(x)) {
        delete x.f;
        continue;
      }
      try {
        Object.assign(x, await Pics.shrink(x.f), { st: 'ok' });
        // taken out while it was being shrunk: dropped (no object URL left behind)
        if (t.items.includes(x)) x.url = URL.createObjectURL(x.tb);
        else delete x.blob, delete x.tb;
      } catch (e) {
        console.warn('picture', e);
        U.toast(shrinkMsg(e && e.code), 'warn');
        const i = t.items.indexOf(x);
        if (i >= 0) t.items.splice(i, 1);
      }
      delete x.f;
      V.render();
    }
  };
  document.addEventListener('change', (e) => {
    const inp = e.target && e.target.closest && e.target.closest('input[data-pic-in]');
    if (!inp || !inp.files || !inp.files.length) return;
    const files = [...inp.files];
    inp.value = '';
    Pics.add(inp.dataset.picIn, files);
  });
  /* Laptop: a picture pasted into a thread's box goes to its tray. */
  document.addEventListener('paste', (e) => {
    const ta = e.target && e.target.matches && e.target.matches('[data-send] textarea, [data-dm-send] textarea') ? e.target : null;
    const f = ta && ta.form;
    if (!f || !Pics.can(f.dataset.b)) return;
    const files = [...((e.clipboardData && e.clipboardData.files) || [])].filter((x) => /^image\//.test(x.type));
    if (!files.length) return;
    e.preventDefault();
    const key = f.dataset.key;
    if (trayOf(key) && trayOf(key).busy) return; // the tray is being sent: a picture pasted now would be lost with it
    if (!trayOf(key)) TRAY.set(key, { b: f.dataset.b, ch: f.dataset.ch, items: [], open: true });
    Pics.add(key, files);
  });

  /* Send the tray with the box's words (v-books.js submit): upload each picture's two files, then its doc, then the
     message. Anything failing takes back what went (files and docs) and leaves the tray as it was. */
  Pics.send = async ({ b, ch, key, text, re, ref, pl: plTag, men, privateSend }) => {
    const t = trayOf(key);
    if (!t || !t.items.length || t.busy) return false;
    if (t.items.some((x) => x.st !== 'ok')) return U.toast(L('استنى الصور تجهز…', 'Wait for the pictures to get ready…', 'انتظر حتى تجهز الصور…')), false;
    if (navigator.onLine === false) return U.toast(offMsg(), 'warn'), V.render(), false;
    t.busy = true;
    V.render();
    const C = P.pics.circle();
    const items = t.items.slice();
    const why = await preCheck(items.length, items.reduce((s, x) => s + x.blob.size + x.tb.size, 0), privateSend ? 'dm' : false);
    if (why) {
      t.busy = false;
      V.render();
      U.toast(why, 'warn');
      return false;
    }
    if (privateSend) {
      // Private attachments stay on the pair's row. Never make circle picture docs for them.
      const ok = await privateSend(items);
      if (ok) {
        items.forEach(dropItem);
        TRAY.delete(key);
        Pics.dmRefresh();
      } else t.busy = false;
      V.render();
      return ok;
    }
    const mid = D.newId();
    // where the pictures are: 📍 if picked, else the message's tag («المجلس»), else the thread's
    const pl = t.pl || plTag || t.pl0 || defaultPl(b, ch);
    const at = U.nowIso();
    const files = [], docs = [], ids = [], wrote = [];
    let msgTried = false;
    try {
      for (const x of items) {
        const id = D.newId();
        const base = `${C}/${b}/${S.me}/${id}`;
        const path = `${base}.${x.ext}`, th = `${base}_t.${x.text}`;
        await P.pics.upload(path, x.blob, x.type);
        files.push(path);
        await P.pics.upload(th, x.tb, x.ttype);
        files.push(th);
        ids.push(id);
        docs.push([`pics/${id}`, Object.assign({ b, by: S.me, at, path, th, w: x.w, h: x.h, kb: x.kb, tkb: x.tkb, bg: x.bg, pl, msg: mid, ch }, x.cap ? { cap: x.cap } : {})]);
      }
      for (const [p, body] of docs) {
        wrote.push(p); // before the write: its answer may get lost after the doc went in (a tombstone of one that didn't is harmless)
        await D.set(p, body);
      }
      msgTried = true;
      // the message's time is when it goes in (uploading 10 pictures can take a while; replies sent meanwhile come first)
      await D.set(`msgs/${mid}`, Object.assign({ b, ch, by: S.me, text: text || Pics.standIn(ids.length), at: U.nowIso(), re: re || '', react: {}, pics: ids }, text ? {} : { pt: 1 }, ref ? { ref } : {}, text && men && men.length ? { men } : {})); // men: notes64 M
    } catch (e) {
      console.warn('send pictures', e);
      // the message may have gone in with its answer lost on the way back: ask the server before taking anything back
      let there = false;
      if (msgTried) there = await P.pics.msgThere(mid).catch(() => null);
      if (there !== true) {
        if (there === null) {
          // can't tell: nothing is deleted (if it never went in, the owner's sweep takes the leftovers later)
          t.busy = false;
          V.render();
          U.toast(L('مش متأكد إن الصور اتبعتت. بص على المجلس لما النت يرجع قبل ما تبعتها تاني.', "Not sure the pictures went. Check the Majlis once you're back online before sending them again.", 'لست متأكدًا من إرسال الصور. تحقّق من المجلس حين يعود الاتصال قبل إرسالها مرة أخرى.'), 'warn');
          return false;
        }
        if (files.length) P.pics.remove(files).catch(() => {});
        for (const p of wrote) D.del(p).catch(() => {});
        t.busy = false;
        V.render();
        U.toast(sendErr(e), 'warn');
        return false;
      }
    }
    // what I sent shows at once, from these bytes (no download); only the thumbnail gets an object URL
    items.forEach((x, i) => {
      const base = `${C}/${b}/${S.me}/${ids[i]}`;
      show(`${base}_t.${x.text}`, x.tb);
      for (const [path, bl] of [[`${base}.${x.ext}`, x.blob], [`${base}_t.${x.text}`, x.tb]]) bl.arrayBuffer().then((buf) => keep(path, buf, bl.type)).catch(() => {});
      dropItem(x);
    });
    TRAY.delete(key);
    V.render();
    if (A.Use) A.Use.hit('pic.send');
    return true;
  };

  /* ---------- the bubble ---------- */
  const lockWords = (p) => L(`هتشوفها لما توصل ${Pics.plLabel(p.b, { k: 'p', from: Pics.start(p.pl), to: Pics.start(p.pl) })}`, `You'll see it at p. ${Pics.start(p.pl)}`, `ستراها حين تصل ص ${L.num(Pics.start(p.pl))}`);
  const tile = (p, m, ch, more) => {
    if (Pics.locked(p))
      return `<button type="button" class="ptile lock" style="--pbg:${colour(p.bg)}" data-act="pic-lock" data-p="${esc(p.id)}" aria-label="${esc(L('صورة مقفولة — من غير حرق', 'A locked picture — no spoilers', 'صورة مقفلة — بلا حرق'))}"><span class="pl-ic">🔒</span><small>${lockWords(p)}</small>${more ? `<b class="pmore">+${L.num(more)}</b>` : ''}</button>`;
    const tall = num(p.h) / Math.max(1, num(p.w, 1)) > 1.25;
    return `<button type="button" class="ptile${tall ? ' tall' : ''}" style="--pbg:${colour(p.bg)}" data-act="pic-open" data-mid="${esc(m.id)}" data-p="${esc(p.id)}" aria-label="${esc(p.cap || L('افتح الصورة', 'Open the picture', 'افتح الصورة'))}">${img(p.th, p.cap || '')}${tall ? `<i class="ptall" aria-hidden="true">⤓</i>` : ''}${more ? `<b class="pmore">+${L.num(more)}</b>` : ''}</button>`;
  };
  /* A message's pictures: one keeps its own shape; 2–4 a grid; more: 2×2 with «+N» on the fourth. */
  Pics.bubble = (m, ch) => {
    if (!Array.isArray(m.pics) || !m.pics.length) return '';
    return Pics.gridBubble(m, ch, Pics.ofMsg(m));
  };
  Pics.gridBubble = (m, ch, list) => {
    if (!list.length) return S.loaded.pics ? `<p class="pic-gone">${icon('image')}${L('الصورة اتمسحت', 'The picture was deleted', 'حُذفت الصورة')}</p>` : `<div class="pgrid g1 one"><span class="ptile"></span></div>`;
    const n = list.length;
    const one = n === 1 ? list[0] : null;
    const ar = one ? Math.max(0.8, Math.min(2, num(one.w, 4) / Math.max(1, num(one.h, 3)))) : 1;
    const open = list.filter((p) => !Pics.locked(p));
    const cap = one && !Pics.locked(one) && one.cap ? `<p class="pic-cap" dir="auto">${esc(one.cap)}</p>` : '';
    const pls = m.b === '_c' ? [] : [...new Set(list.map((p) => Pics.plLabel(p.b, p.pl)))];
    return `<div class="pgrid g${Math.min(n, 4)}${one ? ' one' : ''}"${one ? ` style="--ar:${ar.toFixed(3)}"` : ''}>${list
      .slice(0, 4)
      .map((p, i) => tile(p, m, ch, i === 3 && n > 4 ? n - 4 : 0))
      .join('')}</div>${cap}${pls.length ? `<span class="pic-pl">📍 ${esc(pls.join(' • '))}${open.length < n ? ` • 🔒 ${L.num(n - open.length)}` : ''}</span>` : ''}`;
  };
  V.actions['pic-lock'] = (a) => {
    const p = Pics.get(a.dataset.p);
    if (p) U.toast(`🔒 ${lockWords(p)} — ${L('من غير حرق', 'no spoilers', 'بلا حرق')}`);
  };
  V.actions['pic-open'] = (a) => {
    if (a.closest('.dm-chat')) return A.DM.openPicture(a.dataset.mid, a.dataset.p);
    const m = S.msgs.find((x) => x.id === a.dataset.mid);
    const ch = m ? m.ch || 'gen' : '';
    const list = m ? Pics.ofMsg(m).filter((p) => !Pics.locked(p)) : [Pics.get(a.dataset.p)].filter(Boolean);
    const i = Math.max(0, list.findIndex((p) => p.id === a.dataset.p));
    if (list.length) Pics.view(list, i);
  };

  /* ---------- the viewer: full screen, pinch / double tap to zoom, swipe between the message's pictures ---------- */
  const jpeg = async (blob) => {
    const src = await decode(blob);
    if (!src) return blob;
    const w = src.width || src.naturalWidth, h = src.height || src.naturalHeight;
    const s = Math.min(1, LONG / Math.max(w, h));
    const c = draw(src, 0, 0, w, h, Math.round(w * s), Math.round(h * s), true);
    if (src.close) src.close();
    const out = await toBlob(c, 'image/jpeg', 0.9);
    free(c);
    return out || blob;
  };
  // the viewer is open (it covers a thread: nothing under it is read, v-books.js)
  Pics.viewing = () => V.sheets.some((x) => x.el && x.el.classList.contains('pxv'));
  Pics.canDel = (p) => !!p && D.canWrite() && (p.by === S.me || (!isMine(p) && (S.isOwner || S.canEdit)));
  /* R3: who may move a picture (its author, the owner, admins, the book's planner) and pin it (the owner, admins,
     the planner; on «صوري» the book is mine). The server's guard says the same (20261204000000_pics.sql). */
  const planner = (bid) => !!(S.books.get(bid) && S.books.get(bid).addedBy === S.me);
  Pics.canMove = (p) => !!p && p.b !== '_c' && D.canWrite() && (p.by === S.me || (!isMine(p) && (S.isOwner || S.canEdit || planner(p.b))));
  Pics.canPin = (p) => !!p && p.b !== '_c' && D.canWrite() && (isMine(p) || S.isOwner || S.canEdit || planner(p.b));
  /* A move is the whole doc written again (an upsert: the server's guard judges it as a change, so no day's slot is
     spent), never a merge: doc_merge would keep the old place's from/to under a new {k:'book'}. A pin is a merge of
     `pin` alone (Pics.pin). */
  const rewrite = (p, patch) => {
    const body = Object.assign({}, p, patch);
    delete body.id;
    for (const k of Object.keys(patch)) if (patch[k] === undefined) delete body[k];
    return D.set(docPath(p), body).then(() => Pics.get(p.id) || Object.assign({ id: p.id }, body));
  };
  const saveFail = (e) => {
    console.warn('picture change', e);
    D.notSaved(e); // a refusal already said why
    return null;
  };
  Pics.move = (p, done) => {
    if (!Pics.canMove(p)) return V.noRole();
    Pics.placeSheet(p.b, p.ch || (p.pl && p.pl.k === 'w' ? p.pl.wid : ''), p.pl || { k: 'book' }, (pl) => {
      if (JSON.stringify(pl) === JSON.stringify(p.pl || { k: 'book' })) return;
      if (A.Use) A.Use.hit('pic.move');
      rewrite(p, { pl })
        .then((q) => {
          U.toast(`📍 ${esc(Pics.plLabel(q.b, q.pl))} ✓`);
          if (done) done(q);
        })
        .catch(saveFail);
    }, askOne());
  };
  // pin / unpin change only `pin`, on the row as the server has it (a merge: a viewer opened before someone moved the
  // picture never writes its old place back); unpinned = null
  Pics.pin = (p, done) => {
    if (!Pics.canPin(p)) return (V.noRole(), Promise.resolve(null));
    if (A.Use) A.Use.hit('pic.pin'); // pin or unpin
    const pin = p.pin ? null : U.nowIso();
    return D.update(docPath(p), { pin })
      .then(() => Pics.get(p.id) || Object.assign({}, p, { pin }))
      .then((q) => {
        U.toast(q.pin ? L('📌 اتثبتت فوق في «الصور»', '📌 Pinned on top of Pictures', '📌 ثُبّتت أعلى «الصور»') : L('اتشال التثبيت', 'Unpinned', 'أُزيل التثبيت'));
        if (done) done(q);
        return q;
      })
      .catch(saveFail);
  };
  /* «روح للمجلس»: the message the picture came in. V.openMajlis when the app has it («المجلس» moves to the circle
     tab), else the book page's «المجلس» on its thread, the message lit (as a quote's tap does). */
  Pics.msgOf = (p) => (p && p.msg ? S.msgs.find((m) => m.id === p.msg && !m.deleted) || null : null);
  Pics.goMajlis = (p) => {
    const m = Pics.msgOf(p);
    if (!m) return;
    const ch = m.ch || 'gen';
    if (typeof V.openMajlis === 'function') return V.openMajlis(p.b, ch, m.id);
    if (A.R && A.R.isOpen && A.R.isOpen()) A.R.close();
    V.go('book-' + p.b, { tab: 'talk', ch });
    setTimeout(() => {
      const box = document.querySelector('#screen .msgs[id^="msgs-"]');
      if (box && V.actions['msg-jump']) V.actions['msg-jump']({ closest: () => box, dataset: { mid: m.id } });
    }, 350);
  };
  /* «احفظ في الصور» (round 50): the full picture as it is stored (Pics.blob). In the APK, GalleryPlugin.java puts it in
     the phone's gallery, album «نقرأ سوا» (MediaStore; Android 9 and below ask for storage first); on the web, and in
     an APK from before the plugin, a download through V.download (an APK's download is its share sheet). The file's
     name: the caption or «صورة», plus the picture's day. */
  Pics.ALBUM = 'نقرأ سوا';
  Pics.saveName = (p, type) => {
    const ext = /png/.test(type || '') ? 'png' : /jpe?g/.test(type || '') ? 'jpg' : 'webp';
    const word = L('صورة', 'Picture', 'صورة');
    const base =
      String((p && p.cap) || '')
        .replace(/[\\/:*?"<>|\u0000-\u001f‎‏⁦-⁩]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 60)
        .trim() || word;
    return `${base} ${U.dkey(new Date((p && p.at) || Date.now()))}.${ext}`;
  };
  // the APK's GalleryPlugin, or null (the web; an APK from before it)
  const gallery = () => {
    const C = window.Capacitor;
    if (!P.native || !C) return null;
    const has = typeof C.isPluginAvailable === 'function' ? C.isPluginAvailable('Gallery') : !!(C.Plugins && C.Plugins.Gallery);
    return has ? P.plugin('Gallery') : null;
  };
  const base64 = (blob) =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1] || '');
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    });
  Pics.saveToPhotos = async (p) => {
    let blob;
    try {
      blob = await Pics.blob(p.path);
    } catch (e) {
      U.toast(L('مقدرتش أجيب الصورة. اتأكد من النت.', "Couldn't fetch the picture. Check your connection.", 'تعذّر جلب الصورة. تأكد من اتصالك.'), 'warn');
      return false;
    }
    const type = blob.type || 'image/webp';
    const name = Pics.saveName(p, type);
    const gal = gallery();
    if (gal) {
      try {
        await gal.save({ data: await base64(blob), mime: type, name, album: Pics.ALBUM });
        U.toast(L('اتحفظت في الصور ✓', 'Saved to Photos ✓', 'حُفظت في الصور ✓'));
        return true;
      } catch (e) {
        const code = e && e.code;
        // a plugin without the method: fall back as the web does
        if (code !== 'UNIMPLEMENTED' && !/not implemented/i.test(String((e && e.message) || ''))) {
          console.warn('save to photos', e);
          U.toast(
            code === 'denied'
              ? L('محتاج إذن التخزين عشان أحفظها', 'Storage permission is needed to save it', 'يلزم إذن التخزين لحفظها')
              : L('مقدرتش أحفظها في الصور', "Couldn't save it to Photos", 'تعذّر حفظها في الصور'),
            'warn'
          );
          return false;
        }
      }
    }
    return V.download(blob, name);
  };
  /* The viewer's ⋯ for one picture; on: {moved(q), deleted(), leave()} */
  const menuOf = (p, on) => {
    const items = [];
    if (p && p.path) items.push({ ic: 'download', cls: 'pxm-save', t: L('احفظ في الصور', 'Save to Photos', 'احفظ في الصور'), fn: () => {
      if (A.Use) A.Use.hit('pic.save');
      return Pics.saveToPhotos(p);
    } });
    if (p.dm) return items; // private messages are deleted as a whole
    if (Pics.canMove(p)) items.push({ ic: 'pin', cls: 'pxm-move', t: L('غيّر مكانها', 'Change its place', 'غيّر مكانها'), fn: () => Pics.move(p, (q) => on.moved && on.moved(q)) });
    if (Pics.canPin(p)) items.push({ ic: 'star', cls: 'pxm-pin', t: p.pin ? L('شيل التثبيت', 'Unpin it', 'أزل التثبيت') : L('ثبّتها', 'Pin it', 'ثبّتها'), fn: () => Pics.pin(p, (q) => on.moved && on.moved(q)) });
    // «اقرا الصفحة دي»: the page its place starts on (in the reader on this book: a jump, so «ارجع لمكانك» shows)
    const at = p && p.pl ? Pics.start(p.pl) : 0;
    if (at && A.R && !Pics.locked(p))
      items.push({
        ic: 'book', cls: 'pxm-read', t: L(`اقرا الصفحة دي (ص ${L.num(at)})`, `Read this page (p. ${at})`, `اقرأ هذه الصفحة (ص ${L.num(at)})`),
        fn: () => {
          if (on.leave) on.leave();
          const c = A.R.isOpen() ? A.R.current() : null;
          // pic-line: at its line (as a heading from the contents), not the page's top
          const y = Pics.lineY(p.pl);
          if (c && c.bookId === p.b) {
            if (A.R.panelAway) A.R.panelAway();
            if (y != null && A.R.goToY) A.R.goToY(at, y);
            else A.R.goTo(at);
          }
          else A.R.open(p.b, y != null ? { page: at, y } : { page: at });
        },
      });
    if (Pics.msgOf(p)) items.push({ ic: 'chat', cls: 'pxm-majlis', t: L('روح للمجلس', 'Go to the Majlis', 'اذهب إلى المجلس'), fn: () => (on.leave && on.leave(), Pics.goMajlis(p)) });
    if (p.by !== S.me && !isMine(p) && D.canWrite()) items.push(V.reportItem('pics', p.id));
    if (Pics.canDel(p)) items.push({ ic: 'trash', cls: 'pxm-del', danger: true, t: L('امسحها', 'Delete it', 'احذفها'), fn: async () => (await Pics.delOne(p)) && on.deleted && on.deleted() });
    return items;
  };
  Pics.view = (list, start = 0) => {
    let i = start;
    if (A.Use) A.Use.hit('pic.view');
    const rtl = document.documentElement.dir === 'rtl';
    const wrap = document.createElement('div');
    wrap.className = 'pxv';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', L('الصور', 'Pictures', 'الصور'));
    wrap.innerHTML = `<header class="pxv-top">
        <button type="button" class="pxv-b pxv-x" aria-label="${L('قفل', 'Close', 'إغلاق')}">${icon('close')}</button>
        <span class="pxv-n" aria-live="polite"></span><span class="pxv-sp"></span>
        <button type="button" class="pxv-b pxv-share">${icon('share')}<span>${L('شارك', 'Share', 'شارك')}</span></button>
        <button type="button" class="pxv-b pxv-save" aria-label="${L('احفظ في الصور', 'Save to Photos', 'احفظ في الصور')}">${icon('download')}<span>${L('احفظ', 'Save', 'احفظ')}</span></button>
        <button type="button" class="pxv-b pxv-more" aria-label="${L('اختيارات', 'Options', 'خيارات')}">${icon('more')}</button>
      </header>
      <div class="pxv-stage"><img class="pxv-img" alt="" draggable="false"></div>
      <button type="button" class="pxv-b pxv-nav pxv-prev" aria-label="${L('اللي قبلها', 'Previous', 'السابقة')}">${icon('back', rtl ? 'flip' : '')}</button>
      <button type="button" class="pxv-b pxv-nav pxv-next" aria-label="${L('اللي بعدها', 'Next', 'التالية')}">${icon('fwd', rtl ? 'flip' : '')}</button>
      <footer class="pxv-foot"><p class="pxv-cap" dir="auto"></p><p class="pxv-meta"></p></footer>`;
    document.getElementById('layers').appendChild(wrap);
    const stage = wrap.querySelector('.pxv-stage'), im = wrap.querySelector('.pxv-img');
    let zoom = 1, fit = { w: 0, h: 0 }, tapTimer;
    const prevFocus = document.activeElement;
    const api = { el: wrap, closed: false };
    const cur = () => list[i];
    const layout = () => {
      const p = cur();
      const sw = stage.clientWidth, sh = stage.clientHeight;
      const w = num(p.w, 4), h = num(p.h, 3);
      const tall = h / w > 2; // a tall infographic opens fitted to the width and scrolls down
      const k = tall ? sw / w : Math.min(sw / w, sh / h);
      fit = { w: w * k, h: h * k };
      im.style.width = Math.round(fit.w * zoom) + 'px';
      im.style.height = Math.round(fit.h * zoom) + 'px';
      stage.classList.toggle('scroll', tall || zoom > 1);
    };
    // the full picture's object URL is the viewer's own: one at a time, revoked on the next slide and on close
    let fullUrl = '';
    const dropFull = () => {
      if (fullUrl) URL.revokeObjectURL(fullUrl);
      fullUrl = '';
    };
    api.fullUrl = () => fullUrl; // for the tests
    const paint = () => {
      const p = cur();
      clearTimeout(tapTimer);
      tapTimer = null;
      zoom = 1;
      im.removeAttribute('src');
      dropFull();
      im.alt = p.cap || '';
      if (Pics.url(p.th)) im.src = Pics.url(p.th);
      im.dataset.p = p.id;
      Pics.blob(p.path)
        .then((bl) => {
          if (api.closed || cur() !== p) return;
          dropFull();
          fullUrl = URL.createObjectURL(bl);
          im.src = fullUrl;
        })
        .catch(() => {});
      wrap.querySelector('.pxv-n').textContent = list.length > 1 ? L.of(i + 1, list.length) : '';
      wrap.querySelector('.pxv-cap').textContent = p.cap || '';
      wrap.querySelector('.pxv-cap').hidden = !p.cap;
      // G4 (climb 53): who and when, then the place (and 📌) as small pills; no «•» chain
      wrap.querySelector('.pxv-meta').innerHTML = `<span class="pxv-who">${isMine(p) ? '' : `${D.avatar(p.by, 'xs')}<b>⁨${esc(D.name(p.by))}⁩</b>`}<span>${L.ago(p.at)}</span></span>${p.dm ? '' : `<span class="pxv-tag">📍 ${esc(Pics.plLabel(p.b, p.pl))}</span>`}${p.pin ? `<span class="pxv-tag">📌 ${L('متثبتة', 'Pinned', 'مثبّتة')}</span>` : ''}`;
      wrap.querySelector('.pxv-more').hidden = !menuOf(p, {}).length;
      wrap.querySelector('.pxv-prev').hidden = i === 0;
      wrap.querySelector('.pxv-next').hidden = i >= list.length - 1;
      stage.scrollTop = 0;
      stage.scrollLeft = 0;
      layout();
    };
    const go = (d) => {
      const j = i + d;
      if (j < 0 || j >= list.length) return;
      i = j;
      paint();
    };
    // Keep the original point through the whole pinch, even while the centred
    // picture is still too narrow to scroll. Relative scrolling also works in RTL.
    const pointAt = (cx, cy) => {
      const r = im.getBoundingClientRect();
      return { x: (cx - r.left) / r.width, y: (cy - r.top) / r.height };
    };
    const setZoom = (z, cx, cy, point = pointAt(cx, cy)) => {
      zoom = Math.max(1, Math.min(5, z));
      layout();
      const next = im.getBoundingClientRect();
      stage.scrollBy(next.left + point.x * next.width - cx, next.top + point.y * next.height - cy);
    };
    // A pinch can start on a bar. Only swipes on the stage should turn the page.
    let g = null;
    wrap.addEventListener('touchstart', (e) => {
      if (e.touches.length === 2) {
        const [a, b] = e.touches;
        clearTimeout(tapTimer);
        tapTimer = null;
        g = { pinch: true, d0: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), z0: zoom,
          point: pointAt((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2) };
      } else if (e.touches.length === 1 && stage.contains(e.target)) {
        const t = e.touches[0];
        g = { x0: t.clientX, y0: t.clientY, sx: stage.scrollLeft };
      }
    }, { passive: true });
    wrap.addEventListener('touchmove', (e) => {
      if (g && g.pinch && e.touches.length === 2) {
        const [a, b] = e.touches;
        setZoom(g.z0 * Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / g.d0, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2, g.point);
        if (e.cancelable) e.preventDefault();
      }
    }, { passive: false });
    wrap.addEventListener('touchend', (e) => {
      if (!g || g.pinch || e.touches.length) return void (e.touches.length || (g = null));
      const t = e.changedTouches[0];
      const dx = t.clientX - g.x0, dy = t.clientY - g.y0;
      if (zoom === 1 && Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && stage.scrollLeft === g.sx) go((dx > 0) === rtl ? 1 : -1);
      g = null;
    });
    // Touch and mouse both send clicks. Handle them once, waiting for a second
    // tap before hiding the bars so a double tap only changes the zoom.
    stage.addEventListener('click', (e) => {
      if (tapTimer) {
        clearTimeout(tapTimer);
        tapTimer = null;
        setZoom(zoom > 1 ? 1 : 2.5, e.clientX, e.clientY);
      } else tapTimer = setTimeout(() => {
        tapTimer = null;
        if (matchMedia('(min-width: 560px) and (orientation: landscape) and (max-height: 560px)').matches) wrap.classList.toggle('clear');
      }, 300);
    });
    stage.addEventListener('wheel', (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      setZoom(zoom * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY);
    }, { passive: false });
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        return api.close();
      }
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        go((e.key === 'ArrowLeft') === rtl ? 1 : -1);
      }
    };
    const onResize = () => layout();
    api.hist = V.histPush('pics');
    api.close = () => {
      if (api.closed) return;
      api.closed = true;
      clearTimeout(tapTimer);
      V.histDrop(api.hist);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onResize);
      wrap.classList.remove('in');
      V.sheets = V.sheets.filter((x) => x !== api);
      V.render(); // a thread under it: what came meanwhile is placed (at «جديد») and read now it shows
      setTimeout(() => (wrap.remove(), dropFull()), 200);
      if (A.Sys) A.Sys.refresh();
      if (prevFocus && prevFocus.focus) try { prevFocus.focus({ preventScroll: true }); } catch (e) {}
    };
    wrap.querySelector('.pxv-x').addEventListener('click', () => api.close());
    wrap.querySelector('.pxv-prev').addEventListener('click', () => go(-1));
    wrap.querySelector('.pxv-next').addEventListener('click', () => go(1));
    const fileName = (p, ext) => `naqra-sawa-${p.id}.${ext}`;
    wrap.querySelector('.pxv-share').addEventListener('click', async () => {
      const p = cur();
      try {
        const j = await jpeg(await Pics.blob(p.path));
        await V.sharePicture(j, fileName(p, 'jpg'), p.cap || '', L('صورة من نقرأ سوا', 'A picture from Read Together', 'صورة من نقرأ سوا'));
      } catch (e) {
        if (e && e.name === 'AbortError') return;
        console.warn('share picture', e);
        U.toast(L('مقدرتش أشاركها دلوقتي', "Couldn't share it right now", 'تعذّرت المشاركة الآن'), 'warn');
      }
    });
    // «احفظ» beside «شارك» (short to fit 360px; its label and the ⋯ item say «احفظ في الصور»); one save at a time
    let saving = false;
    wrap.querySelector('.pxv-save').addEventListener('click', async () => {
      if (saving) return;
      saving = true;
      try {
        await Pics.saveToPhotos(cur());
      } finally {
        saving = false;
      }
    });
    // ⋯ per picture (R3): move, pin, delete, «روح للمجلس» — each only for whoever may
    wrap.querySelector('.pxv-more').addEventListener('click', () => {
      const p = cur();
      V.menu(
        menuOf(p, {
          moved: (q) => {
            if (api.closed) return;
            const j = list.findIndex((x) => x.id === q.id);
            if (j >= 0) list[j] = q;
            if (cur().id === q.id) paint();
          },
          deleted: () => {
            if (api.closed) return;
            const j = list.findIndex((x) => x.id === p.id);
            if (j >= 0) list.splice(j, 1);
            if (!list.length) return api.close();
            i = Math.min(i, list.length - 1);
            paint();
          },
          leave: () => api.close(),
        }),
        L('الصورة دي', 'This picture', 'هذه الصورة')
      );
    });
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', onResize);
    V.sheets.push(api);
    if (A.Sys) A.Sys.paint({ top: '#000000', bottom: '#000000', side: '#000000', light: false });
    paint();
    requestAnimationFrame(() => wrap.classList.add('in'));
    setTimeout(() => !api.closed && wrap.querySelector('.pxv-x').focus({ preventScroll: true }), 60);
    return api;
  };

  /* ---------- deleting: the files, then the doc (spec); a message's pictures go with it ---------- */
  const docPath = (p) => (isMine(p) ? `data/users/${S.me}/my/pics/${p.id}` : `pics/${p.id}`);
  Pics.remove = async (pics) => {
    pics = pics.filter(Boolean);
    if (!pics.length) return;
    const paths = pics.flatMap((p) => [p.path, p.th]).filter((x) => typeof x === 'string' && !x.includes('..'));
    if (paths.length) await P.pics.remove(paths);
    for (const p of pics) await D.del(docPath(p));
    Pics.forget(paths).catch(() => {});
  };
  const delFail = (e) => {
    console.warn('delete pictures', e);
    U.toast(L('مقدرتش أمسح دلوقتي. اتأكد من النت وجرّب تاني.', "Couldn't delete right now. Check your connection and try again.", 'تعذّر الحذف الآن. تأكد من اتصالك وحاول مرة أخرى.'), 'warn');
    return false;
  };
  /* One picture (the viewer): when it was the last of a message with no words of its own, the message goes too. */
  Pics.delOne = async (p) => {
    if (!Pics.canDel(p)) return false;
    if (!(await V.confirm(L('هتمسح الصورة دي من عند الكل.', 'Delete this picture for everyone?', 'ستُحذف هذه الصورة عند الجميع.'), L('امسحها', 'Delete', 'احذفها'), true))) return false;
    try {
      await Pics.remove([p]);
      const m = p.msg && S.msgs.find((x) => x.id === p.msg);
      if (m && Pics.hideText(m) && !Pics.ofMsg(m).some((x) => x.id !== p.id)) {
        // this phone may not have the words someone added since: the server's copy decides (none read: it stays)
        const srv = await P.pics.get(`msgs/${m.id}`).catch(() => undefined);
        const sm = srv && Object.assign({}, srv, { id: m.id });
        if (sm && Pics.hideText(sm) && !Pics.ofMsg(sm).some((x) => x.id !== p.id)) await D.del(`msgs/${m.id}`).catch(() => {});
      }
      U.toast(L('اتمسحت', 'Deleted', 'حُذفت'));
      return true;
    } catch (e) {
      return delFail(e);
    }
  };
  /* A whole message (its ⋯): its pictures first. */
  Pics.delMsg = async (m) => {
    try {
      await Pics.remove(Pics.ofMsg(m));
      await D.del(`msgs/${m.id}`);
      return true;
    } catch (e) {
      return delFail(e);
    }
  };
  /* V.deleteBook: the book's pictures and their files, then (owner/admins) whatever the server says is left in the
     book's folder. Throws when something couldn't be removed: the book then stays (V.deleteBook asks to try again). */
  Pics.dropBook = async (bid) => {
    if (!P.pics) return;
    const list = Pics.of(bid);
    for (let k = 0; k < list.length; k += 50) await Pics.remove(list.slice(k, k + 50));
    if (S.isOwner || S.canEdit) {
      // before the pictures' migration is live there is no pics_files (and no picture files): nothing more to clean
      const r = await P.pics.files(bid).catch((e) => {
        if (e && e.code === 'unavailable') return { files: [] };
        throw e;
      });
      const C = P.pics.circle();
      const left = (r.files || []).map((f) => f.name).filter((n) => n.startsWith(`${C}/${bid}/`));
      if (left.length) await P.pics.remove(left);
    }
  };
  /* D.deletePrivateBook: «صوري» of that book. */
  Pics.dropMyBook = async (bid) => {
    if (!P.pics) return;
    const list = [...(S.myPics || new Map()).values()].filter((p) => p.b === bid);
    for (let k = 0; k < list.length; k += 50) await Pics.remove(list.slice(k, k + 50));
  };

  /* ---------- the owner's sweep: what nothing live needs, decided on the server (pics_files), never from this
     phone's copy: files no live picture names (an hour old), and pictures whose book or message is gone (an app from
     before pictures deleted the message, or a book went while its pictures couldn't). Only on a phone that is up to
     date, so the docs it deletes are what the server just listed. ---------- */
  Pics.sweep = async () => {
    if (!D.fresh() || !S.loaded.pics || !S.loaded.msgs) throw Object.assign(new Error('not fresh'), { code: 'stale' });
    const C = P.pics.circle();
    const r = await P.pics.files();
    const docs = (r.docs || []).filter((d) => d && d.id);
    const files = (r.files || []).filter((f) => f && typeof f.name === 'string' && f.name.startsWith(C + '/'));
    // a stray picture: its files, then its doc
    const own = (x) => typeof x === 'string' && x.startsWith(C + '/') && !x.includes('..');
    for (let k = 0; k < docs.length; k += 50) {
      const part = docs.slice(k, k + 50);
      const paths = part.flatMap((d) => [d.path, d.th]).filter(own);
      if (paths.length) await P.pics.remove(paths);
      for (const d of part) await D.del(`pics/${d.id}`);
      Pics.forget(paths).catch(() => {});
    }
    if (files.length) await P.pics.remove(files.map((f) => f.name));
    const bytes = files.reduce((s, f) => s + (+f.size || 0), 0) + docs.reduce((s, d) => s + (+d.size || 0), 0);
    const pf = V.propSweep ? await V.propSweep() : { n: 0, bytes: 0 }; // notes63 B13-3: suggestions' left-over files
    return { n: files.length + docs.filter((d) => own(d.path)).length * 2 + pf.n, bytes: bytes + pf.bytes };
  };
  /* The circle details sheet (owner and admins): «صور الحلقة: …» and, for the owner, the sweep. */
  Pics.usageHtml = () =>
    P.pics ? `<div class="ec-pics" id="ec-pics"><span class="ecp-t">${icon('image')}<span>${L('الصور والصوت في الحلقة', "The circle's pictures and voice", 'الصور والصوت في الحلقة')}</span></span><small class="muted ecp-u">…</small>${S.isOwner ? `<span class="ecp-sw"><button type="button" class="btn ghost sm ecp-sweep" data-act="pics-sweep">${icon('refresh')}${L('نضّف الملفات القديمة', 'Clean up old files', 'نظّف الملفات القديمة')}</button><button type="button" class="set-q" data-act="set-help" data-h="sweep" aria-label="${L('يعني إيه؟', 'What is this?', 'ما معنى هذا؟')}"><i aria-hidden="true">${L('؟', '?', '؟')}</i></button></span>` : ''}</div>` : '';
  Pics.usageFill = async (root) => {
    const el = root && root.querySelector('#ec-pics .ecp-u');
    if (!el) return;
    try {
      const u = await Pics.usage();
      // the amount first and in ink; nothing yet is said in words (an Arabic «٠» is a small dot and read as a gap or
      // a bullet: «مستخدم ٠ من …»; climb 52)
      const n = `<b class="ecp-n">${mb(u.bytes)}</b>`;
      // circle-r6-13: «٣٤ من ٢٠٠ ميجا» over its bar; circle-r7-3: nothing stored says «لسه فاضية: ٢٠٠ ميجا» (r6's
      // «٠ من ٢٠٠ ميجا» drew its «٠» as a dot: «• من ٢٠٠ ميجا»)
      const said = u.bytes > 0
        ? L(`${n} من ${mb(u.max)} ميجا`, `${n} of ${mb(u.max)} MB used`, `${n} من ${mb(u.max)} ميغابايت`)
        : L(`لسه فاضية: ${mb(u.max)} ميجا`, `Empty so far: ${mb(u.max)} MB`, `فارغة حتى الآن: ${mb(u.max)} ميغابايت`);
      el.innerHTML = `<span>${said}</span>${V.bar(u.bytes / u.max, u.bytes / u.max > 0.85 ? 'rubric' : 'lapis')}`;
    } catch (e) {
      el.textContent = e && e.code === 'unavailable' ? goneMsg() : '';
    }
  };
  V.actions['pics-sweep'] = async (a) => {
    if (!S.isOwner) return;
    a.disabled = true;
    try {
      const r = await Pics.sweep();
      U.toast(r.n ? L(`اتمسح ${L.count(r.n, 'file')} (${mb(r.bytes)} ميجا)`, `Deleted ${r.n} files (${mb(r.bytes)} MB)`, `حُذف ${L.count(r.n, 'file')} (${mb(r.bytes)} ميغابايت)`) : L('مفيش ملفات زيادة ✓', 'No stray files ✓', 'لا توجد ملفات زائدة ✓'));
      Pics.usageFill(a.closest('.sh-body') || document);
      if (V.bookFilesFill) V.bookFilesFill(a.closest('.sh-body') || document);
    } catch (e) {
      if (e && e.code === 'stale') U.toast(L('استنى الحلقة تتحدّث الأول (محتاج إنترنت)، وجرّب تاني.', 'Wait for the circle to update first (needs the internet), then try again.', 'انتظر حتى تتحدّث الحلقة أولًا (يحتاج إلى الإنترنت)، ثم حاول مرة أخرى.'), 'warn');
      else delFail(e);
    }
    a.disabled = false;
  };

  /* ---------- 📍 the place picker ---------- */
  Pics.placeSheet = (bid, ch, cur, onPick, title) => {
    const book = D.book(bid);
    if (!book) return;
    const ws = G.wirds(book);
    const chs = V.chaptersOf ? V.chaptersOf(book) : [];
    const cw = ws.find((w) => w.id === ch) || G.groupCurrent(book) || null;
    const N = Math.max(1, +book.pages || 1);
    /* pic-line: a place at a line of one page («ضيف صورة هنا» in the reader's line menu) says so under «صفحة»; the line
       stays while the page stays the same, «شيل السطر» (or another page) leaves the whole page */
    let ly = Pics.lineY(cur);
    const lyP = ly != null ? +cur.from : 0;
    const lySub = () => (ly != null ? `${pp(lyP, lyP)} • ${L('عند السطر ده', 'At this line', 'عند هذا السطر')}` : '');
    let k = cur.k === 'r' ? (cur.of && cur.of.ch ? 'ch' : 'ww') : cur.k === 'w' ? (cw && cur.wid === cw.id ? 'w' : 'ww') : cur.k;
    // a choice this book can't show (no chapters, one portion or none) falls back to the whole book
    if ((k === 'ww' && ws.length < 2) || (k === 'ch' && !chs.length) || (k === 'w' && !cw) || !['book', 'w', 'p', 'ch', 'ww'].includes(k)) k = 'book';
    let c0 = -1, c1 = -1;
    if (k === 'ch') {
      c0 = chs.findIndex((c) => c.c.id === cur.of.ch[0]);
      c1 = chs.findIndex((c) => c.c.id === cur.of.ch[cur.of.ch.length - 1]);
    }
    const wa0 = cur.k === 'w' ? cur.wid : cur.of && cur.of.w ? cur.of.w[0] : cw ? cw.id : ws[0] && ws[0].id;
    const wb0 = cur.k === 'w' ? cur.wid : cur.of && cur.of.w ? cur.of.w[cur.of.w.length - 1] : wa0;
    const wOpts = (sel) => ws.map((w) => `<option value="${esc(w.id)}"${w.id === sel ? ' selected' : ''}>${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`, `الورد ${L.num(w.n)}`)} • ${pp(w.from, w.to)}</option>`).join('');
    // book-r5-7: plain names («فصل», «من ورد لورد»: no «…» that reads as a blank to fill). book-r6-4: «الورد ده» says its
    // pages only («ص ١٧–٢٠»: «الورد ٥» under «الورد ده» said the portion twice)
    /* G2 (climb 53): five choice pills in one block (they were five cards, one holding a block of chapter chips), and one
       panel under them with the chosen choice's own part only (its pages, the page box, the chapters' sliding row or the
       portions' selects) and the lock line */
    // G5 (climb 53): «الورد ده» names its portion again, its pages a small second line in its tile (context beats brevity)
    const opt = (key, title, sub) => `<div class="plk-o${k === key ? ' on' : ''}" data-k="${key}"><button type="button" class="plk-h" data-plk="${key}" role="radio" aria-checked="${k === key}"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</button></div>`;
    const part = (key, inner) => `<div class="plk-d" data-k="${key}"${k === key ? '' : ' hidden'}>${inner}</div>`;
    const html = `<div class="plk">
      <div class="plk-os" role="radiogroup">
      ${opt('book', L('الكتاب كله', 'The whole book', 'الكتاب كله'))}
      ${cw ? opt('w', L('الورد ده', 'This portion', 'هذا الورد'), pp(cw.from, cw.to)) : ''}
      ${opt('p', L('صفحة', 'A page', 'صفحة'), lySub())}
      ${chs.length ? opt('ch', L('فصل', 'A chapter', 'فصل')) : ''}
      ${ws.length > 1 ? opt('ww', L('من ورد لورد', 'A few portions', 'من ورد إلى ورد')) : ''}
      </div>
      <div class="plk-pane">
      ${part('p', `<label class="plk-in">${L('ص', 'p.', 'ص')} <input type="number" id="plk-p" min="1" max="${N}" value="${cur.k === 'p' ? +cur.from : (cw && cw.from) || 1}" inputmode="numeric"></label>${ly != null ? `<p class="plk-ln"><span>📍 ${L('عند السطر ده', 'At this line', 'عند هذا السطر')}</span> <button type="button" class="lnk sm" data-plk-ln>${L('شيل السطر', 'Drop the line', 'أزل السطر')}</button></p>` : ''}`)}
      ${chs.length ? part('ch', `<div class="chips scroll plk-chs">${chs.map((c, j) => `<button type="button" class="chip${c0 >= 0 && j >= c0 && j <= c1 ? ' on' : ''}" data-c="${j}"><span dir="auto">${esc(A.Hd ? A.Hd.short(A.Hd.title(c.c)) : '')}</span> <small aria-label="${pp(c.from, c.to)}">${c.from === c.to ? L.num(c.from) : `${L.num(c.from)}–${L.num(c.to)}`}</small></button>`).join('')}</div>`) : ''}
      ${ws.length > 1 ? part('ww', `<div class="plk-ww"><label>${L('من', 'From', 'من')} <select id="plk-wa">${wOpts(wa0)}</select></label><label>${L('لحد', 'To', 'إلى')} <select id="plk-wb">${wOpts(wb0)}</select></label></div>`) : ''}
      <p class="plk-note" aria-live="polite"></p>
      </div>
      <div class="row-btns foot"><button type="button" class="btn" data-plk-ok>${icon('check')}${L('تمام', 'Done', 'تم')}</button></div>
    </div>`;
    const read = (body) => {
      if (k === 'book') return { k: 'book' };
      if (k === 'w' && cw) return portionPl(cw);
      if (k === 'p') {
        const p = Math.round(U.clamp(+body.querySelector('#plk-p').value || 1, 1, N));
        return ly != null && p === lyP ? { k: 'p', from: p, to: p, y: ly } : { k: 'p', from: p, to: p };
      }
      if (k === 'ch' && c0 >= 0) {
        const a = chs[c0], z = chs[c1];
        return { k: 'r', from: a.from, to: Math.max(a.from, z.to), of: { ch: [a.c.id, z.c.id] } };
      }
      if (k === 'ww') {
        let a = ws.find((w) => w.id === body.querySelector('#plk-wa').value), z = ws.find((w) => w.id === body.querySelector('#plk-wb').value);
        if (!a || !z) return null;
        if (z.n < a.n) [a, z] = [z, a];
        return a === z ? portionPl(a) : { k: 'r', from: a.from, to: z.to, of: { w: [a.id, z.id] } };
      }
      return null;
    };
    const note = (body) => {
      const pl = read(body);
      const st = Pics.start(pl);
      // book-r2-5: «🔒 هتظهر للي يوصل ص ٣» (it was «تبان من ص ٣», which read as where the picture is, not who sees it)
      // «🔒 تبان من ص ٣» (book-r6-4: says what the lock does; «من غير حرق»: whoever hasn't got there yet sees it locked): the
      // last line of the chosen choice's panel (G2)
      const el = body.querySelector('.plk-note');
      el.textContent = !pl ? L('اختار الفصل', 'Pick the chapter', 'اختر الفصل') : st ? `🔒 ${L(`هتظهر للي يوصل ص ${L.num(st)}`, `Shows to readers at p. ${st}`, `تظهر لمن يصل إلى ص ${L.num(st)}`)}` : L('مفتوحة للكل', 'Open to all', 'مفتوحة للجميع');
      el.title = st ? L(`من غير حرق: تتقفل للي لسه موصلش ص ${L.num(st)}`, `No spoilers: locked for whoever hasn't reached p. ${st}`, `بلا حرق: تُقفل لمن لم يصل إلى ص ${L.num(st)} بعد`) : '';
    };
    V.sheet({
      title: title || L('الصور دي عن إيه؟', 'What are these pictures about?', 'عمّ هذه الصور؟'),
      html,
      cls: 'plk-sheet',
      onMount: (body, api) => {
        /* the chapters' sliding row opens at the chosen chapter, else at the reader's own (where they stopped, else this
           portion's start), whenever the row comes into sight (G5) */
        const seeCh = (body) => {
          const row = body.querySelector('.plk-chs');
          if (!row || row.closest('[hidden]')) return;
          const prog = D.prog && D.prog(bid);
          const at = (prog && prog.last) || (cw && cw.from) || 1;
          const mine = chs.findIndex((x) => at >= x.from && at <= x.to);
          const c = row.querySelector('.chip.on') || (mine >= 0 && row.querySelector(`[data-c="${mine}"]`));
          if (!c) return;
          const a = c.getBoundingClientRect(), r = row.getBoundingClientRect();
          if (a.left < r.left || a.right > r.right) row.scrollLeft += a.left < r.left ? a.left - r.left - 12 : a.right - r.right + 12;
        };
        const pick = (key) => {
          const was = k;
          k = key;
          body.querySelectorAll('.plk-o').forEach((o) => {
            o.classList.toggle('on', o.dataset.k === k);
            o.querySelector('.plk-h').setAttribute('aria-checked', String(o.dataset.k === k));
          });
          body.querySelectorAll('.plk-d').forEach((d) => (d.hidden = d.dataset.k !== k));
          if (k === 'ch' && was !== 'ch') seeCh(body);
          note(body);
        };
        body.addEventListener('click', (e) => {
          const h = e.target.closest('[data-plk]');
          if (h) return pick(h.dataset.plk);
          const c = e.target.closest('.plk-chs [data-c]');
          if (c) {
            const j = +c.dataset.c;
            if (c0 < 0 || c0 !== c1 || k !== 'ch') c0 = c1 = j;
            else if (j > c0) c1 = j;
            else if (j < c0) c0 = j;
            body.querySelectorAll('.plk-chs [data-c]').forEach((x) => x.classList.toggle('on', +x.dataset.c >= c0 && +x.dataset.c <= c1));
            return pick('ch');
          }
          if (e.target.closest('[data-plk-ln]')) {
            // the whole page: the line goes (and its words under «صفحة»)
            ly = null;
            const ln = body.querySelector('.plk-ln');
            if (ln) ln.remove();
            const sub = body.querySelector('.plk-o[data-k="p"] .plk-h small');
            if (sub) sub.remove();
            return pick('p');
          }
          if (e.target.closest('[data-plk-ok]')) {
            const pl = read(body);
            if (!pl) return note(body);
            api.close();
            onPick(pl);
          }
        });
        body.addEventListener('input', (e) => {
          if (e.target.id === 'plk-p') {
            // another page: the line is that page's no more (back to it: the line again)
            const off = Math.round(+e.target.value || 0) !== lyP;
            for (const x of body.querySelectorAll('.plk-ln, .plk-o[data-k="p"] .plk-h small')) x.hidden = off;
            pick('p');
          }
          else if (/^plk-w/.test(e.target.id)) pick('ww');
        });
        body.addEventListener('change', (e) => /^plk-w/.test(e.target.id) && pick('ww'));
        seeCh(body);
        note(body);
      },
    });
  };

  /* ---------- R3: the «الصور» tab (the book page's 5th tab; on a private book, «صوري» in a sheet) ----------
     The place (book-r3-o3: a menu «كل الفصول ⌄» in the shared filter bar, it was a row of chips): all, «الكتاب كله»,
     then a chapter (a book with headings) else a portion, each with pictures. Sections: 📌 pinned (they leave the lists below), «الكتاب كله», then chapter › portion in book order (by
     where each picture's place starts), 6 each then «اعرض الكل». A search by caption (a locked picture's caption is
     never searched: it isn't shown). «＋ ضيف صورة» adds pictures with no message (Pics.addSheet). */
  const SHOW = 6;
  const TS = new Map(); // per book, this session: {f: '' | 'book' | 'c:<id>' | 'w:<id>' | 'x', q, open: Set of sections}
  const tsOf = (bid) => TS.get(bid) || TS.set(bid, { f: '', q: '', open: new Set() }).get(bid);
  const norm = (t) => (V._arNorm ? V._arNorm(t) : String(t || '').toLowerCase());
  const chName = (c) => (A.Hd ? A.Hd.short(A.Hd.title(c.c)) : '');
  const wName = (w) => L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`, `الورد ${L.num(w.n)}`);
  // where a picture sits in the book: the chapter and portion its place starts in
  const placeOf = (bk, p) => {
    const st = Pics.start(p.pl);
    if (!st) return null;
    // a page two chapters share goes with the later one (as before: the earlier one had no pages then)
    const c = (V.chapterAt ? V.chapterAt(bk.chs, st) : bk.chs.find((x) => st >= x.from && st <= x.to)) || null;
    const w = bk.ws.find((x) => st >= x.from && st <= x.to) || null;
    return { st, c, w };
  };
  const chipOf = (bk, p) => {
    const at = placeOf(bk, p);
    if (!at) return 'book';
    if (bk.chs.length) return at.c ? 'c:' + at.c.c.id : 'x';
    return at.w ? 'w:' + at.w.id : 'x';
  };
  const bookBits = (bid) => {
    const book = D.book(bid);
    return { book, chs: book && V.chaptersOf ? V.chaptersOf(book) : [], ws: book ? G.wirds(book) : [] };
  };
  // the sections (after the chip and the search), each {k, t, list}
  const sectionsOf = (bid) => {
    const ts = tsOf(bid);
    const bk = bookBits(bid);
    const q = norm(ts.q.trim());
    let list = Pics.of(bid).filter((p) => !ts.f || chipOf(bk, p) === ts.f);
    if (q) list = list.filter((p) => !Pics.locked(p) && p.cap && norm(p.cap).includes(q));
    const out = [];
    const pins = list.filter((p) => p.pin).sort((a, b) => String(b.pin).localeCompare(String(a.pin)));
    if (pins.length) out.push({ k: 'pin', t: `📌 ${L('المتثبتة', 'Pinned', 'المثبّتة')}`, list: pins });
    const rest = list.filter((p) => !p.pin);
    const whole = rest.filter((p) => !Pics.start(p.pl));
    if (whole.length) out.push({ k: 'book', t: L('الكتاب كله', 'The whole book', 'الكتاب كله'), list: whole });
    const placed = rest
      .filter((p) => Pics.start(p.pl))
      .map((p) => [p, placeOf(bk, p)])
      .sort((a, b) => a[1].st - b[1].st || String(a[0].at).localeCompare(String(b[0].at)));
    for (const [p, at] of placed) {
      const k = `s:${at.c ? at.c.c.id : ''}|${at.w ? at.w.id : ''}`;
      let s = out[out.length - 1];
      if (!s || s.k !== k) {
        const t = [at.c ? chName(at.c) : '', at.w ? wName(at.w) : ''].filter(Boolean).join(' › ') || L('صفحات الكتاب', "The book's pages", 'صفحات الكتاب');
        out.push((s = { k, t, ch: !!at.c, c: at.c && at.w ? chName(at.c) : '', w: at.c && at.w ? wName(at.w) : '', list: [] }));
      }
      s.list.push(p);
    }
    return out;
  };
  const chipsOf = (bid) => {
    const bk = bookBits(bid);
    const all = Pics.of(bid);
    const n = new Map();
    for (const p of all) n.set(chipOf(bk, p), (n.get(chipOf(bk, p)) || 0) + 1);
    const out = [['', bk.chs.length ? L('كل الفصول', 'All chapters', 'كل الفصول') : L('كل الأوراد', 'All portions', 'كل الأوراد'), all.length]];
    if (n.get('book')) out.push(['book', L('الكتاب كله', 'The whole book', 'الكتاب كله'), n.get('book')]);
    if (bk.chs.length) for (const c of bk.chs) n.get('c:' + c.c.id) && out.push(['c:' + c.c.id, chName(c), n.get('c:' + c.c.id), true]);
    else for (const w of bk.ws) n.get('w:' + w.id) && out.push(['w:' + w.id, wName(w), n.get('w:' + w.id)]);
    if (n.get('x')) out.push(['x', L('صفحات تانية', 'Other pages', 'صفحات أخرى'), n.get('x')]);
    return out;
  };
  const cell = (p) => {
    if (Pics.locked(p)) return `<div class="pg-cell"><button type="button" class="pg-it lock" style="--pbg:${colour(p.bg)}" data-act="pic-lock" data-p="${esc(p.id)}"><span class="pl-ic">🔒</span><small>${lockWords(p)}</small></button></div>`;
    return `<div class="pg-cell"><button type="button" class="pg-it" style="--pbg:${colour(p.bg)}" data-act="ptab-open" data-b="${esc(p.b)}" data-pg="${esc(p.id)}" aria-label="${esc(p.cap || L('افتح الصورة', 'Open the picture', 'افتح الصورة'))}">${img(p.th, p.cap || '')}${p.pin ? '<i class="pg-pin" aria-hidden="true">📌</i>' : ''}</button>${p.cap ? `<small class="pg-cap" dir="auto" data-act="ptab-open" data-b="${esc(p.b)}" data-pg="${esc(p.id)}" aria-hidden="true">${esc(p.cap)}</small>` : ''}</div>`;
  };
  /* book-r3-o1 (owner, round 3): a group is one row that slides sideways on the book page, so «اعرض الكل» is the row's
     last tile («+N» and the words), not a button under it; the reader's panel keeps its grid with the same tile */
  const more = (bid, s, left) => {
    const t = L(`اعرض الكل (${L.num(s.list.length)})`, `Show all (${s.list.length})`, `اعرض الكل (${L.num(s.list.length)})`);
    return `<button type="button" class="ps-more pg-more" data-act="ptab-more" data-b="${esc(bid)}" data-k="${esc(s.k)}" aria-label="${t}"><b>+${L.num(left)}</b><small>${L('اعرض الكل', 'Show all', 'اعرض الكل')}</small></button>`;
  };
  // the open (unlocked) pictures in the order shown, for the viewer
  const shownList = (bid) => {
    const seen = new Set();
    const out = [];
    for (const s of sectionsOf(bid)) for (const p of s.list) if (!Pics.locked(p) && !seen.has(p.id)) seen.add(p.id), out.push(p);
    return out;
  };
  Pics.listHtml = (bid) => {
    const ts = tsOf(bid);
    const secs = sectionsOf(bid);
    if (!secs.length)
      return ts.q.trim()
        ? `<p class="muted pg-none">${L(`مفيش صورة كلامها فيه «${esc(ts.q.trim())}».`, `No picture's caption has «${esc(ts.q.trim())}».`, `لا توجد صورة في وصفها «${esc(ts.q.trim())}».`)}</p>`
        : `<p class="muted pg-none">${L('لسه مفيش صور', 'No pictures yet', 'لا صور بعد')}</p>`;
    // G1 (climb 53): «chapter › portion» keeps the chapter over each group (the owner's pick); the chapter in a lighter ink,
    // the portion in the heading's weight, so the eye lands on the group's own name
    return secs
      .map((s) => {
        const open = ts.open.has(s.k) || !!ts.q.trim();
        const list = open ? s.list : s.list.slice(0, SHOW);
        // the chapter isolated (<bdi>): an Arabic chapter name no longer turns an English «Chapter › Portion 1» around.
        // G6: between them a chevron that turns with the page (‹ in Arabic, › in English), not a «›» that points back in RTL
        const t = s.c ? `<span class="ps-c"><bdi>${esc(s.c)}</bdi>${icon('fwd', 'flip-rtl ps-sep')}</span>${esc(s.w)}` : esc(s.t);
        // owner's pick (onepic): a group of one picture is one wide row, the picture at the start and its caption beside it
        return `<section class="ps-sec" data-k="${esc(s.k)}"><h3 class="ps-h">${s.ch ? `${A.Hd ? A.Hd.icon(1) : ''}` : ''}<span class="ps-t"${s.c ? "" : " dir=\"auto\""}>${t}</span><small>${L.num(s.list.length)}</small></h3>
          <div class="pg-grid${s.list.length === 1 ? ' one' : ''}">${list.map(cell).join('')}${list.length < s.list.length ? more(bid, s, s.list.length - list.length) : ''}</div></section>`;
      })
      .join('');
  };
  // o.noAdd: the reader's panel, which has its own «ضيف صورة للصفحة دي» at its foot
  Pics.tabHtml = (bid, o = {}) => {
    const ts = tsOf(bid);
    const all = Pics.of(bid);
    const chips = chipsOf(bid);
    if (ts.f && !chips.some(([k]) => k === ts.f)) ts.f = '';
    const canAdd = !o.noAdd && Pics.canAdd(bid);
    const addL = L('ضيف صورة', 'Add a picture', 'أضف صورة');
    // G1 (climb 53): beside the search, «＋» is a tinted square (the composer's 📷 look), not the tab's loudest block, so
    // the pictures lead; its words stay for the screen reader. The empty tab's own «ضيف صورة» is the full button
    const add = canAdd ? `<button type="button" class="ptab-add" data-act="pic-add" data-b="${esc(bid)}" aria-label="${addL}" title="${addL}">${icon('plus')}</button>` : '';
    const priv = D.isPrivate(bid);
    const empty = `<div class="pg-empty"><span class="pg-empty-ic" aria-hidden="true">${icon('image')}</span><b>${L('لسه مفيش صور', 'No pictures yet', 'لا صور بعد')}</b><small>${priv ? L('خريطة، ملخص، صورة صفحة — ليك إنت بس', 'A map, a summary, a page — just for you', 'خريطة، ملخص، صورة صفحة — لك وحدك') : L('خريطة، ملخص، صورة صفحة', 'A map, a summary, a page', 'خريطة، ملخص، صورة صفحة')}</small>${canAdd ? `<button type="button" class="btn" data-act="pic-add" data-b="${esc(bid)}">${icon('plus')}<span>${addL}</span></button>` : ''}</div>`;
    if (!all.length) return `<div class="ptab ptab-none" data-b="${esc(bid)}">${empty}${priv ? '<small class="muted pg-use" id="pg-use" data-rt-skip></small>' : ''}</div>`;
    // book-r3-o3 (owner, round 3): the shared filter bar (V.filterBar, as the book's notes and the news): the search box
    // with «＋» beside it, then the place as one menu pill, «كل الفصول ⌄» (the chapter's ◆) or «كل الأوراد ⌄»
    const q = V.fbarQ({ cls: 'ptab-q', attrs: ` data-b="${esc(bid)}"`, value: ts.q, ph: L('دوّر في الوصف', 'Search the captions', 'ابحث في الوصف'), aria: L('دوّر في وصف الصور', 'Search the captions', 'ابحث في وصف الصور') });
    const cur = chips.find(([k]) => k === ts.f) || chips[0];
    const hasCh = chips.some(([, , , ch]) => ch);
    const place = chips.length > 2 ? V.pickPill({ act: 'ptab-pl', attrs: ` data-b="${esc(bid)}"`, cls: 'ptab-pl', set: !!ts.f, ic: hasCh && A.Hd ? A.Hd.icon(1) : icon('calendar'), t: esc(cur[1]) }) : '';
    const head = V.filterBar({ cls: 'ptab-bar', q, add, pills: [place] });
    return `<div class="ptab" data-b="${esc(bid)}">${head}<div class="ptab-list">${Pics.listHtml(bid)}</div>${priv ? '<small class="muted pg-use" id="pg-use" data-rt-skip></small>' : ''}</div>`;
  };
  // the book page's tab, and «صوري»'s sheet (its onData); inside the reader's panel, the panel (A.R.panel)
  const tabRedraw = (a) => (a && a.closest && a.closest('#rd-panel') && A.R && A.R.panel ? A.R.panel() : V.render());
  // «كل الفصول ⌄»: the places with pictures and how many each, the chosen one ✓ (data-v = the place's key)
  V.actions['ptab-pl'] = (a) => {
    const bid = a.dataset.b;
    const ts = tsOf(bid);
    const chips = chipsOf(bid);
    const hasCh = chips.some(([, , , ch]) => ch);
    // where it was opened (the reader's panel or the page), known now: the pill may be drawn again while the menu is up
    const inPanel = !!(a.closest && a.closest('#rd-panel'));
    const redraw = () => (inPanel && A.R && A.R.panel ? A.R.panel() : V.render());
    V.menu(
      chips.map(([k, t, n]) => ({ v: k, ic: ts.f === k ? 'check' : 'blank', cls: ts.f === k ? 'on' : '', t: `<bdi>${esc(t)}</bdi> <small>${L.num(n)}</small>`, fn: () => ((ts.f = k), redraw()) })),
      hasCh ? L('صور فصل', 'Pictures of a chapter', 'صور فصل') : L('صور ورد', 'Pictures of a portion', 'صور ورد'),
    );
  };
  V.actions['ptab-more'] = (a) => {
    tsOf(a.dataset.b).open.add(a.dataset.k);
    tabRedraw(a);
  };
  V.actions['ptab-open'] = (a) => {
    const list = shownList(a.dataset.b);
    const i = list.findIndex((p) => p.id === a.dataset.pg);
    if (i >= 0) Pics.view(list, i);
  };
  V.actions['pic-add'] = (a) => Pics.addSheet(a.dataset.b);
  // typing redraws only the list, so the keyboard stays up
  document.addEventListener('input', (e) => {
    const q = e.target && e.target.classList && e.target.classList.contains('ptab-q') ? e.target : null;
    if (!q) return;
    tsOf(q.dataset.b).q = q.value;
    const el = q.closest('.ptab') && q.closest('.ptab').querySelector('.ptab-list');
    if (!el) return;
    el.innerHTML = Pics.listHtml(q.dataset.b);
    Pics.mount(el);
  });
  Pics.n = (bid) => Pics.of(bid).length; // the tab's count

  /* ---------- the reader (R3, owner's change 6): a picture placed on a page or range has a 📷 in the end margin at
     the first page of its place; the panel's «الصور» tab lists the pictures that cover the page. Locked ones: none. */
  Pics.startingAt = (bid, page) => Pics.of(bid).filter((p) => p.pl && p.pl.k !== 'book' && Pics.start(p.pl) === page && !Pics.locked(p));
  Pics.covering = (bid, page) =>
    Pics.of(bid)
      .filter((p) => p.pl && p.pl.k !== 'book' && Pics.start(p.pl) <= page && Math.max(Pics.start(p.pl), +p.pl.to || 0) >= page && !Pics.locked(p))
      .sort((a, b) => Pics.start(b.pl) - Pics.start(a.pl) || String(b.at).localeCompare(String(a.at)));
  // a few pictures of one place: one opens at once; more show as a small grid first (a tap opens the viewer there)
  Pics.openPlace = (list) => {
    if (!list.length) return;
    if (list.length === 1) return Pics.view(list, 0);
    V.sheet({
      title: `📷 ${esc(Pics.plLabel(list[0].b, { k: 'p', from: Pics.start(list[0].pl), to: Pics.start(list[0].pl) }))} • ${L.count(list.length, 'picture')}`,
      cls: 'pg-sheet pm-sheet',
      html: `<div class="pg-grid">${list.map((p) => `<div class="pg-cell"><button type="button" class="pg-it" style="--pbg:${colour(p.bg)}" data-pm="${esc(p.id)}" aria-label="${esc(p.cap || L('افتح الصورة', 'Open the picture', 'افتح الصورة'))}">${img(p.th, p.cap || '')}</button><small class="pg-cap" dir="auto">${esc(p.cap || Pics.plLabel(p.b, p.pl))}</small></div>`).join('')}</div>`,
      onMount: (body) => {
        Pics.mount(body);
        body.addEventListener('click', (e) => {
          const t = e.target.closest('[data-pm]');
          if (t) Pics.view(list, Math.max(0, list.findIndex((p) => p.id === t.dataset.pm)));
        });
      },
    });
  };
  // a row in the reader's panel
  Pics.rowHtml = (p, compact) => {
    const thumb = `<span class="rp-pic-th" style="--pbg:${colour(p.bg)}">${img(p.th)}</span>`;
    const place = Pics.plLabel(p.b, p.pl);
    if (compact) {
      const caption = (p.cap || '').trim();
      return `<button class="rp-pic rp-pic-small" data-act="rp-pic" data-p="${esc(p.id)}" aria-label="${esc(caption || place)}">${thumb}<span dir="auto">${esc(caption.split(/\s+/)[0] || place)}</span></button>`;
    }
    return `<button class="rp-item rp-pic" data-act="rp-pic" data-p="${esc(p.id)}">${thumb}<span class="rp-pic-t"><span class="rp-meta">${isMine(p) ? '' : `${D.avatar(p.by, 'xs')}<b>${esc(D.name(p.by))}</b>`}<span class="pgn">📍 ${esc(place)}</span>${p.pin ? '<span>📌</span>' : ''}</span>${p.cap ? `<span class="rp-text" dir="auto">${esc(p.cap)}</span>` : ''}</span></button>`;
  };

  /* ---------- the news and «الجديد ليك» (R3): pictures folded per member, book and day; locked ones fold only with
     each other (a card is all open or all locked); a circle book's only. ---------- */
  Pics.newsItems = () => {
    const by = new Map();
    for (const p of (S.pics && S.pics.values()) || []) {
      if (!p || !p.by || !p.at || !S.books.has(p.b) || !ok(p)) continue;
      const lock = Pics.locked(p);
      const k = [p.by, p.b, U.dkey(new Date(p.at)), lock ? 1 : 0].join('|');
      if (!by.has(k)) by.set(k, { t: p.at, kind: 'pics', u: p.by, b: p.b, list: [], lock });
      const g = by.get(k);
      g.list.push(p);
      if (p.at > g.t) g.t = p.at;
    }
    for (const g of by.values()) g.list.sort((a, b) => Pics.start(a.pl) - Pics.start(b.pl) || String(a.at).localeCompare(String(b.at)));
    return [...by.values()];
  };
  Pics.newsText = (x) => [L('صور', 'Pictures', 'صور'), x.lock ? '' : x.list.map((p) => p.cap || '').join(' '), (D.book(x.b) || {}).title || ''].join(' ');
  Pics.newsCard = (x) => {
    if (x.lock) return V.lockedCard({ by: x.u, b: x.b, kind: 'pic', page: Math.min(...x.list.map((p) => Pics.start(p.pl))), at: x.t }, { showBook: V.newsShowsBook(x.b), meta: 'news' });
    const book = D.book(x.b);
    const n = x.list.length;
    const places = [...new Set(x.list.map((p) => Pics.plLabel(p.b, p.pl)))];
    const cap = x.list.find((p) => p.cap);
    return `<article class="ncard k-pic picc">
      ${V.newsHead({ by: x.u, tap: true, line: `<span class="nc-k">${L.count(n, 'picture')}</span> <span>📍 ${esc(places.slice(0, 2).join('، '))}${places.length > 2 ? '…' : ''}</span>`, at: x.t, book: V.newsShowsBook(x.b) && book })}
      <div class="picc-row g${Math.min(n, 4)}">${x.list
        .slice(0, 4)
        .map((p, i) => `<button type="button" class="ptile" style="--pbg:${colour(p.bg)}" data-act="pics-news" data-ids="${esc(x.list.map((q) => q.id).join(','))}" data-p="${esc(p.id)}" aria-label="${esc(p.cap || L('افتح الصورة', 'Open the picture', 'افتح الصورة'))}">${img(p.th, p.cap || '')}${i === 3 && n > 4 ? `<b class="pmore">+${L.num(n - 4)}</b>` : ''}</button>`)
        .join('')}</div>
      ${cap ? `<p class="nc-text" dir="auto">${esc(cap.cap)}</p>` : ''}
      <button type="button" class="lnk sm picc-all" data-act="book-tab" data-b="${esc(x.b)}" data-tab="pics">${L('كل صور الكتاب', "All the book's pictures", 'كل صور الكتاب')} ›</button>
    </article>`;
  };
  V.actions['pics-news'] = (a) => {
    const list = a.dataset.ids.split(',').map((id) => Pics.get(id)).filter((p) => p && !Pics.locked(p));
    const i = list.findIndex((p) => p.id === a.dataset.p);
    if (list.length && A.Use) A.Use.hit('pic.news');
    if (list.length) Pics.view(list, Math.max(0, i));
  };
  // «الجديد ليك»: a line per person, book and day for pictures others added (not the locked ones)
  Pics.inboxItems = (notMine) => {
    const g = new Map();
    for (const p of (S.pics && S.pics.values()) || []) {
      if (!p || p.by === S.me || !p.at || !S.books.has(p.b) || !ok(p) || Pics.locked(p) || (notMine && notMine(p.b))) continue;
      const k = `${p.by}|${p.b}|${String(p.at).slice(0, 10)}`;
      const x = g.get(k) || { t: p.at, kind: 'pics', who: p.by, b: p.b, book: S.books.get(p.b), n: 0, caps: [] };
      x.n++;
      if (p.at > x.t) x.t = p.at;
      if (p.cap) x.caps.push(p.cap);
      g.set(k, x);
    }
    return [...g.values()].map(({ caps, ...x }) => Object.assign(x, { text: caps.slice(0, 2).join(' • ') }));
  };
  /* A book's «الصور» from elsewhere (the notebook's row, «صوري» on the shelf and in a private book's ⋯ there): a circle
     book's page on that tab; a private book's is the same tab in a sheet, over the screen it was asked from. */
  Pics.gridSheet = (bid) => {
    const book = D.book(bid);
    if (!book) return;
    if (!D.isPrivate(bid)) {
      if (A.R && A.R.isOpen && A.R.isOpen()) A.R.close();
      return V.go('book-' + bid, { tab: 'pics' });
    }
    const fill = (body) => {
      V.patch(body.querySelector('.pg-body'), Pics.tabHtml(bid));
      Pics.mount(body);
      myUseNow(body);
    };
    V.sheet({
      title: `🖼 ${L('صوري', 'My pictures', 'صوري')} — <bdi>${esc(book.title)}</bdi>`,
      cls: 'pg-sheet',
      wide: true,
      html: `<div class="pg-body"></div>`,
      onMount: (body) => {
        fill(body);
        sweepOnce(body);
      },
      onData: (body) => fill(body),
    });
  };
  // the space used: when «صوري» opens and when a picture came or went (kept on its own line, which redraws skip)
  const myUseNow = (root) => {
    const el = root.querySelector('#pg-use');
    const n = String((S.myPics && S.myPics.size) || 0);
    if (!el || el._n === n) return;
    el._n = n;
    myUse(root);
  };
  const sweepOnce = (root) =>
    Pics.sweepMine()
      .then((n) => n && myUse(root))
      .catch((e) => console.warn('my picture leftovers', e));
  // … and on my own book's page (notes73 r4)
  (V.after = V.after || []).push((scr) => {
    if (!scr || !scr.querySelector('.bookpage .ptab') || !D.isPrivate(String(V.state.route).slice(5))) return;
    myUseNow(scr);
    sweepOnce(scr);
  });
  /* My own «صوري» leftovers: files in my private folders that no live private picture of mine names, an hour old
     (a save whose doc never went in, an app closed half way), decided on the server (pics_my_stray). Quietly, when
     «صوري» opens, at most every 10 minutes; the owner never sees private files, so nobody else can. */
  Pics.sweepMine = async () => {
    if (!P.pics || !P.pics.myStray || navigator.onLine === false || Date.now() - Pics.sweepMine.at < 600000) return 0;
    Pics.sweepMine.at = Date.now();
    const pre = `/private/${S.me}/pics/`, dm = `/_dm/${S.me}/`;
    const names = (await P.pics.myStray()).map((f) => f && f.name).filter((n) => typeof n === 'string' && (n.includes(pre) || n.includes(dm)) && !n.includes('..'));
    if (names.length) {
      await P.pics.remove(names);
      Pics.forget(names).catch(() => {});
    }
    return names.length;
  };
  Pics.sweepMine.at = 0; // when it last ran (tests set it back)
  const myUse = (root) =>
    Pics.usage()
      .then((u) => {
        const el = root.querySelector('#pg-use');
        if (el && u) el.textContent = L(`صورك: ${mb(u.mine)} من ${mb(u.mineMax)} ميجا`, `Yours: ${mb(u.mine)} of ${mb(u.mineMax)} MB`, `صورك: ${mb(u.mine)} من ${mb(u.mineMax)} ميغابايت`);
      })
      .catch(() => {});

  /* ---------- «＋ ضيف صورة» (R3): pictures with no message — the tab of a circle book, or «صوري» on a private one.
     A sheet with the same tray as «المجلس» (camera / gallery, a caption each, 📍 «الصورة دي عن إيه؟»), then «ضيف»:
     each picture's two files, then its doc. A doc whose answer was lost is asked about before anything is taken back;
     when the phone can't tell, nothing is deleted (the sweeps take leftovers later). ---------- */
  const libKey = (bid) => ('lib-' + bid).replace(/[^a-z0-9_-]/gi, '');
  Pics.addSheet = (bid, pl) => {
    if (!Pics.canAdd(bid)) return;
    const key = libKey(bid);
    const t = trayOf(key) || { b: bid, ch: '', items: [], open: true, lib: true };
    Object.assign(t, { open: true, lib: true }, pl ? { pl } : {});
    TRAY.set(key, t);
    const n = () => t.items.length;
    // G3 (climb 53): no two-line how-to; the 📍 pill reads as a choice (its ⌄) and says the place itself. A private
    // book keeps «ليك إنت بس», the one fact the sheet can't show
    const body = () => `${D.isPrivate(bid) ? `<p class="muted lib-ask">🔒 ${L('ليك إنت بس', 'Just for you', 'لك وحدك')}</p>` : ''}
      <div class="lib-tray">${Pics.tray(bid, '', key)}</div>
      <div class="row-btns foot"><button type="button" class="btn" data-act="pic-lib-send" data-k="${esc(key)}"${n() && !t.busy && !t.items.some((x) => x.st !== 'ok') ? '' : ' disabled'}>${icon('plus')}${n() > 1 ? L(`ضيف ${L.count(n(), 'picture')}`, `Add ${n()} pictures`, `أضف ${L.count(n(), 'picture')}`) : L('ضيف', 'Add', 'أضف')}</button></div>`;
    V.sheet({
      title: `${icon('image')} ${L('ضيف صورة', 'Add a picture', 'أضف صورة')}`,
      cls: 'lib-sheet',
      html: body(),
      onMount: (el, api) => {
        t.api = api;
        // closed before «ضيف»: what was chosen goes (not while it is being sent)
        api.onClose = () => {
          if (t.busy || TRAY.get(key) !== t) return;
          t.items.forEach(dropItem);
          TRAY.delete(key);
        };
      },
      onData: (el) => V.patch(el, body()),
    });
  };
  V.actions['pic-lib-send'] = (a) => Pics.sendLib(a.dataset.k);
  Pics.sendLib = async (key) => {
    const t = trayOf(key);
    if (!t || !t.lib || !t.items.length || t.busy) return 0;
    if (t.items.some((x) => x.st !== 'ok')) return U.toast(L('استنى الصور تجهز…', 'Wait for the pictures to get ready…', 'انتظر حتى تجهز الصور…')), 0;
    if (navigator.onLine === false) return U.toast(offMsg(), 'warn'), V.render(), 0;
    const bid = t.b;
    const mine = D.isPrivate(bid);
    t.busy = true;
    V.render();
    const items = t.items.slice();
    const why = await preCheck(items.length, items.reduce((s, x) => s + x.blob.size + x.tb.size, 0), mine, mine ? P.homeOf(bid) : '');
    if (why) {
      t.busy = false;
      V.render();
      U.toast(why, 'warn');
      return 0;
    }
    const C = mine ? P.homeOf(bid) : P.pics.circle(); // «صوري» go to the circle the book lives in
    const pl = t.pl || { k: 'book' };
    let n = 0, stop = '';
    for (const x of items) {
      const id = D.newId();
      const base = mine ? `${C}/private/${S.me}/pics/${id}` : `${C}/${bid}/${S.me}/${id}`;
      const path = `${base}.${x.ext}`, th = `${base}_t.${x.text}`;
      const dp = mine ? `data/users/${S.me}/my/pics/${id}` : `pics/${id}`;
      const done = [];
      let unsure = false;
      const out = () => {
        const j = t.items.indexOf(x);
        if (j >= 0) t.items.splice(j, 1);
        dropItem(x);
      };
      try {
        await P.pics.upload(path, x.blob, x.type);
        done.push(path);
        await P.pics.upload(th, x.tb, x.ttype);
        done.push(th);
        try {
          await D.set(dp, Object.assign({ b: bid, by: S.me, at: U.nowIso(), path, th, w: x.w, h: x.h, kb: x.kb, tkb: x.tkb, bg: x.bg, pl }, x.cap ? { cap: x.cap } : {}));
        } catch (e) {
          // the doc may have gone in with its answer lost: ask the server before taking the files back
          const there = await P.pics.there(dp, C).catch(() => null);
          if (there !== true) {
            unsure = there === null;
            throw e;
          }
        }
        show(th, x.tb); // the thumbnail only: a full picture gets an object URL in the viewer alone
        for (const [pa, bl] of [[path, x.blob], [th, x.tb]]) bl.arrayBuffer().then((buf) => keep(pa, buf, bl.type)).catch(() => {});
        out();
        n++;
      } catch (e) {
        if (unsure) {
          // can't tell: nothing is deleted, and it leaves the tray (sending it again could make it twice)
          out();
          stop = 'unsure';
        } else {
          console.warn('add picture', e);
          if (done.length) P.pics.remove(done).catch(() => {});
          stop = sendErr(e);
        }
        break;
      }
    }
    t.busy = false;
    if (!t.items.length) {
      TRAY.delete(key);
      if (t.api) t.api.close();
    }
    V.render();
    if (stop === 'unsure')
      U.toast(mine ? L('مش متأكد إن الصورة اتحفظت. افتح «صوري» تاني لما النت يرجع.', "Not sure the picture was saved. Open My pictures again once you're back online.", 'لست متأكدًا من حفظ الصورة. افتح «صوري» مرة أخرى حين يعود الاتصال.') : L('مش متأكد إن الصورة اتحفظت. بص على «الصور» لما النت يرجع.', "Not sure the picture was saved. Check Pictures once you're back online.", 'لست متأكدًا من حفظ الصورة. تحقّق من «الصور» حين يعود الاتصال.'), 'warn');
    else if (stop) U.toast(stop, 'warn');
    if (n && A.Use) A.Use.hit('pic.send');
    if (n && A.Use) A.Use.hit('pic.add'); // into «الصور» (the tab, the reader's ⋯ / panel), no message
    if (n) U.toast(L(`اتحفظ ${L.count(n, 'picture')} ✓`, `${n === 1 ? 'Picture' : n + ' pictures'} saved ✓`, `حُفظ ${L.count(n, 'picture')} ✓`));
    return n;
  };
})();
