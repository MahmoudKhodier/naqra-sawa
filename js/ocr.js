/* notes73: reading a scan's words on this device (tesseract.js in vendor/ocr), loaded when first needed by
   v-notes.js (V.ocrText). A.OCR.read(src, o, hooks) → the words ('' when none).
   What it does to the picture first and after, measured on book crops by tools/ocr-bench (report
   .ui-climb/notes73/reader/ocr.md): the picture made grey, dark paper turned light, its contrast stretched, scaled so
   a line of words is about o.line px tall, turned black and white by Otsu's threshold, cut into its lines and each read
   on its own (the biggest single step: 78% → 90% of the letters right); read
   in the book's language only (Arabic or English, the other one tried when the first reads nothing sure); Latin
   scraps dropped from Arabic words. Each step can be turned off in `o` (the bench does, one at a time). */
(function () {
  'use strict';
  const A = (window.A = window.A || {});
  const DEF = {
    lang: 'ar', // the book's language: 'ar' | 'en'; null = both models at once (the old way)
    gray: true,
    contrast: true,
    // notes73 r2: 40 for the tessdata_fast models (56 was best for best_int; with fast, 56 read real pages worse)
    line: 40, // the height of a line of words after scaling, px (0 = no scaling)
    bin: true, // Otsu's black and white
    pad: 0, // white margin, px (measured: no help)
    psm: 'lines', // a line at a time (PSM 7 on each row found); '6' / '4' = the whole crop at once
    spaces: false, // preserve_interword_spaces (measured: worse)
    dropLatin: true,
    comma: true, // an unopened «»» after a word read back as «،»
    harakat: true, // keep the marks over and under the letters
    langPath: null, // the folder holding <lang>.traineddata (default vendor/ocr)
  };
  const AR = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/g;
  const LAT = /[A-Za-z]/g;
  const MARKS = /[ً-ْٰ]/g;
  const share = (t, re) => {
    const s = String(t || '').replace(/\s+/g, '');
    return s.length ? (s.match(re) || []).length / s.length : 0;
  };

  function loadImg(src) {
    return new Promise((ok, no) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => no(Error('image'));
      im.src = src;
    });
  }
  function grayOf(c) {
    const x = c.getContext('2d', { willReadFrequently: true }), d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    const g = new Uint8ClampedArray(c.width * c.height);
    for (let i = 0, j = 0; j < g.length; i += 4, j++) g[j] = (p[i] * 299 + p[i + 1] * 587 + p[i + 2] * 114) / 1000;
    return g;
  }
  function putGray(c, g) {
    const x = c.getContext('2d', { willReadFrequently: true }), d = x.createImageData(c.width, c.height), p = d.data;
    for (let i = 0, j = 0; j < g.length; i += 4, j++) (p[i] = p[i + 1] = p[i + 2] = g[j]), (p[i + 3] = 255);
    x.putImageData(d, 0, 0);
  }
  function hist(g) {
    const h = new Uint32Array(256);
    for (let j = 0; j < g.length; j++) h[g[j]]++;
    return h;
  }
  function pct(h, n, f) {
    let s = 0;
    for (let v = 0; v < 256; v++) if ((s += h[v]) >= n * f) return v;
    return 255;
  }
  function otsu(h, n) {
    let sum = 0;
    for (let v = 0; v < 256; v++) sum += v * h[v];
    let sB = 0, wB = 0, best = 0, t = 128;
    for (let v = 0; v < 256; v++) {
      wB += h[v];
      if (!wB) continue;
      const wF = n - wB;
      if (!wF) break;
      sB += v * h[v];
      const mB = sB / wB, mF = (sum - sB) / wF, b = wB * wF * (mB - mF) * (mB - mF);
      if (b > best) (best = b), (t = v);
    }
    return t;
  }
  /* the rows of words: runs of rows with ink (dark under the threshold), small gaps bridged (the marks over a line) */
  function rowsOf(g, w, h, t) {
    const ink = new Uint32Array(h);
    for (let y = 0; y < h; y++) {
      let n = 0;
      for (let x = 0, i = y * w; x < w; x++, i++) if (g[i] < t) n++;
      ink[y] = n;
    }
    const mx = Math.max(1, ...ink), on = (y) => ink[y] > Math.max(1, mx * 0.04);
    const out = [];
    let y0 = -1;
    for (let y = 0; y <= h; y++) {
      if (y < h && on(y)) {
        if (y0 < 0) y0 = y;
      } else if (y0 >= 0) {
        out.push([y0, y]);
        y0 = -1;
      }
    }
    // bridge the gaps a line's dots and marks leave (under a third of the tallest run)
    const tall = Math.max(1, ...out.map((r) => r[1] - r[0]));
    const m = [];
    for (const r of out) {
      const l = m[m.length - 1];
      if (l && r[0] - l[1] < tall * 0.35 && (r[1] - r[0] < tall * 0.5 || l[1] - l[0] < tall * 0.5)) l[1] = r[1];
      else m.push(r.slice());
    }
    return m.filter((r) => r[1] - r[0] >= Math.max(3, tall * 0.25));
  }
  /* the picture made ready to read: a canvas (and the rows of words found, in its px) */
  async function prep(src, o) {
    const im = await loadImg(src);
    let c = document.createElement('canvas');
    c.width = im.naturalWidth;
    c.height = im.naturalHeight;
    c.getContext('2d').drawImage(im, 0, 0);
    if (!o.gray && !o.contrast && !o.line && !o.bin && !o.pad) return { c, rows: null };
    let g = grayOf(c), h = hist(g), n = g.length;
    // dark paper (night): turn it light
    if (pct(h, n, 0.5) < 110) {
      for (let j = 0; j < n; j++) g[j] = 255 - g[j];
      h = hist(g);
    }
    if (o.contrast) {
      const lo = pct(h, n, 0.01), hi = pct(h, n, 0.9);
      if (hi - lo > 8) for (let j = 0; j < n; j++) g[j] = Math.max(0, Math.min(255, ((g[j] - lo) * 255) / (hi - lo)));
      h = hist(g);
    }
    let rows = rowsOf(g, c.width, c.height, otsu(h, n));
    if (o.line && rows.length) {
      const hs = rows.map((r) => r[1] - r[0]).sort((a, b) => a - b), med = hs[hs.length >> 1];
      const k = Math.max(0.5, Math.min(4, o.line / med));
      if (Math.abs(k - 1) > 0.08) {
        putGray(c, g);
        const s = document.createElement('canvas');
        s.width = Math.max(1, Math.round(c.width * k));
        s.height = Math.max(1, Math.round(c.height * k));
        const x = s.getContext('2d');
        x.imageSmoothingEnabled = true;
        x.imageSmoothingQuality = 'high';
        x.drawImage(c, 0, 0, s.width, s.height);
        c = s;
        g = grayOf(c);
        h = hist(g);
        n = g.length;
        rows = rows.map((r) => [Math.round(r[0] * k), Math.round(r[1] * k)]);
      }
    }
    if (o.bin) {
      const t = otsu(h, n);
      for (let j = 0; j < n; j++) g[j] = g[j] < t ? 0 : 255;
    }
    putGray(c, g);
    if (o.pad) {
      const p = document.createElement('canvas');
      p.width = c.width + 2 * o.pad;
      p.height = c.height + 2 * o.pad;
      const x = p.getContext('2d');
      x.fillStyle = '#fff';
      x.fillRect(0, 0, p.width, p.height);
      x.drawImage(c, o.pad, o.pad);
      c = p;
      rows = rows.map((r) => [r[0] + o.pad, r[1] + o.pad]);
    }
    return { c, rows };
  }
  /* what was read, tidied: Latin scraps out of Arabic words, spaces evened, the marks kept unless asked */
  function clean(t, o) {
    // the engine's left-to-right / right-to-left marks around digits and Latin: invisible, but they travel with a copy
    let lines = String(t || '').replace(/[‎‏‪-‮]/g, '').split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim());
    const ar = share(lines.join(''), AR) > 0.5;
    // the Arabic comma «،» is often read as a closing «»» with no «« before it: an unopened one after a word is a comma
    if (ar && o.comma)
      lines = lines.map((l) => {
        let open = 0;
        return [...l].map((ch, i, a) => {
          if (ch === '«') open++;
          else if (ch === '»') {
            if (open > 0) open--;
            else if (i > 0 && a[i - 1] !== ' ' && (i === a.length - 1 || a[i + 1] === ' ')) return '،';
          }
          return ch;
        }).join('');
      });
    if (ar && o.dropLatin) {
      lines = lines.map((l) =>
        l
          .split(' ')
          // a word with Latin letters, or only stray signs, in Arabic words is something misread
          .filter((w) => !/[A-Za-z]/.test(w) && !/^[|\\/_~^`'"*<>=+#@$%&{}\[\]]+$/.test(w))
          .join(' ')
      );
    }
    if (!o.harakat) lines = lines.map((l) => l.replace(MARKS, ''));
    return lines.filter(Boolean).join('\n').trim();
  }
  const workers = new Map(); // the bench keeps them; the app makes one per reading and ends it
  async function worker(langs, o, hooks) {
    const dir = new URL('vendor/ocr/', document.baseURI).href;
    const key = langs + '|' + (o.langPath || '');
    if (o.keep && workers.has(key)) return workers.get(key);
    const w = await window.Tesseract.createWorker(langs, 1, {
      workerPath: dir + 'worker.min.js',
      corePath: dir + 'tesseract-core-lstm.wasm.js',
      langPath: o.langPath || dir.slice(0, -1),
      workerBlobURL: false,
      gzip: false,
      cacheMethod: 'none',
      errorHandler: () => {},
      logger: (m) => hooks.log && hooks.log(m),
    });
    if (o.keep) workers.set(key, w);
    return w;
  }
  /* read src: { text, conf, langs }. hooks: gone() (nobody waits any more), progress(0..1), made(worker) */
  async function read(src, opts, hooks = {}) {
    const o = Object.assign({}, DEF, opts);
    const gone = hooks.gone || (() => false);
    const { c, rows } = await prep(src, o);
    if (gone()) return { text: '' };
    const first = o.lang === 'en' ? 'eng' : o.lang === 'ar' ? 'ara' : ['ara', 'eng'];
    const tries = Array.isArray(first) ? [first] : [first, first === 'ara' ? 'eng' : 'ara'];
    let got = null, done = 0, li = 0;
    const nl = o.psm === 'lines' && rows && rows.length > 1 ? rows.length : 1;
    for (const langs of tries) {
      let w;
      try {
        w = await worker(langs, o, {
          log: (m) => {
            // loading the model is the first third, reading the rest (a second language: the last part again)
            // (a line at a time: each line its share of the reading part, so the bar never goes back)
            const f = /recogniz/.test(m.status) ? 0.3 + (0.7 * (li + (m.progress || 0))) / nl : 0.3 * (m.progress || 0);
            if (hooks.progress) hooks.progress(Math.max(done, Math.min(1, (done ? 0.85 : 0) + f * (done ? 0.15 : 1))));
          },
        });
        if (hooks.made) hooks.made(w);
        if (gone()) return { text: '' };
        await w.setParameters({ tessedit_pageseg_mode: String(o.psm === 'lines' ? '7' : o.psm), preserve_interword_spaces: o.spaces ? '1' : '0' });
        let text = '', conf = 0;
        if (o.psm === 'lines' && rows && rows.length > 1) {
          // a line at a time: each row with a little room above and below
          const cs = [];
          li = 0;
          for (const [y0, y1] of rows) {
            const m = Math.round((y1 - y0) * 0.25), top = Math.max(0, y0 - m), bot = Math.min(c.height, y1 + m);
            const l = document.createElement('canvas');
            l.width = c.width;
            l.height = bot - top;
            l.getContext('2d').drawImage(c, 0, top, c.width, bot - top, 0, 0, c.width, bot - top);
            const { data } = await w.recognize(l);
            if (gone()) return { text: '' };
            text += (text ? '\n' : '') + String(data.text || '').trim();
            cs.push(data.confidence || 0);
            li++;
          }
          conf = cs.reduce((a, b) => a + b, 0) / cs.length;
        } else {
          const { data } = await w.recognize(c);
          text = String(data.text || '');
          conf = data.confidence || 0;
        }
        const r = { text: clean(text, o), raw: text, conf, langs: String(langs) };
        // sure enough, in the script it was asked for: done; else the other language may do better
        const want = langs === 'ara' ? AR : langs === 'eng' ? LAT : null;
        if (!got || r.conf > got.conf) got = r;
        if (!want || (r.conf >= 55 && share(r.text, want) >= 0.5)) break;
      } finally {
        if (w && !o.keep) Promise.resolve(w.terminate()).catch(() => {});
      }
      done = 0.85;
      li = 0;
      if (gone()) return { text: '' };
    }
    if (hooks.progress) hooks.progress(1);
    return got || { text: '' };
  }
  A.OCR = { read, prep, clean, DEF, share: (t) => share(t, AR) };
})();
