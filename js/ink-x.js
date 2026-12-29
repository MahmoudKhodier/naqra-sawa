/* «قلم» going out (A.InkX): my ink in the exports, the backup and the notebook (ink2-fable.md §5).
   Ink is private: it goes out only when the export includes me. Each inked page becomes one note-like record
   (kind 'ink') that the report, the text and the notebook already know how to show; the raw documents ride
   beside them (g.ink) for the book-with-notes PDF, where they become real annotations (/Ink, /Line, /Square,
   /Circle, /FreeText) with appearance streams, placed through the same page mapping as the highlights.
   The geometry and painting come from A.Ink (ink.js); while those are still stubs a local copy here does the
   same job (same units: x out of 10000 of the width, y out of 10000 of the height, true units = y × ar / 1000). */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const S = A.S;
  const D = A.D;
  const esc = U.esc;
  const X = (A.InkX = {});
  const Ink = () => A.Ink || {};
  const V = () => A.V || {};

  X.name = () => (A.InkUI && A.InkUI.name ? A.InkUI.name() : L('خط إيدي', 'My handwriting', 'خط يدي'));
  X.ic = () => {
    const g = A.InkUI && A.InkUI.ic ? A.InkUI.ic('pen') : '';
    return g || '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l3.6-.9L19.2 7.5a2 2 0 0 0-2.8-2.8L4.9 16.4z"/><path d="M14.6 6.6l2.8 2.8"/></svg>';
  };
  /* the kind's name on a record: mine as the pen calls it; a friend's (shared with the circle) in English is not «My …» */
  X.kindName = (mine) => (mine !== false ? X.name() : L('خط إيد', 'Handwriting', 'خط اليد'));
  /* «خط إيدي في ٣ صفحات» (mine: false when the pages are not all mine) */
  X.pagesLine = (n, mine) => `${X.kindName(mine)} ${L('في', 'on', 'في')} ${L.count(n, 'page')}`;

  /* ================= geometry (A.Ink's when it is filled in, else the local copy) ================= */
  const PEN = {
    k: ['#1d1a14', '#e8e2d6'], r: ['#d23b3b', '#ff7b72'], b: ['#2f5fd0', '#8ab4ff'], g: ['#1f8a5b', '#5fd19a'],
    o: ['#d9730d', '#ffa657'], p: ['#7a45c9', '#c39bff'], n: ['#8a5a2b', '#d2a679'], y: ['#6b7280', '#a3acb9'],
  };
  const HL = () => (Ink().HL && Ink().HL.length ? Ink().HL : ['#f5c542', '#4fc59a', '#6f9cff', '#ff7aa2', '#b98bff', '#ff9f43']);
  const myHex = (c, theme) => {
    if (typeof c === 'number' || /^\d$/.test(String(c))) return HL()[+c] || HL()[0];
    if (/^#[0-9a-f]{6}$/i.test(String(c))) return c;
    const t = PEN[c] || PEN.k;
    return theme === 'night' ? t[1] : t[0];
  };
  const PROBE = { t: 'pen', i: 'x', c: 'r', w: 400, p: [1000, 1000, 5000, 5000, 9000, 1000] };
  const real = {};
  const isReal = (name, test) => {
    if (real[name] == null) {
      try {
        real[name] = !!test();
      } catch (e) {
        real[name] = false;
      }
    }
    return real[name];
  };
  X.hex = (c, theme = 'out') => (isReal('hex', () => Ink().hex && Ink().hex('r', 'out') === '#d23b3b') ? Ink().hex(c, theme) : myHex(c, theme));

  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const q2c = (p0, c, p1) => ['C', p0[0] + ((c[0] - p0[0]) * 2) / 3, p0[1] + ((c[1] - p0[1]) * 2) / 3, p1[0] + ((c[0] - p1[0]) * 2) / 3, p1[1] + ((c[1] - p1[1]) * 2) / 3, p1[0], p1[1]];
  /* A stroke's path in true units: quadratic curves through the midpoints, written as cubics. */
  function mySegs(it, ar) {
    const k = ar / 1000, p = it.p || [];
    const pts = [];
    for (let i = 0; i + 1 < p.length; i += 2) pts.push([+p[i], +p[i + 1] * k]);
    if (!pts.length) return [];
    if (pts.length === 1) return [['M', pts[0][0], pts[0][1]], ['C', pts[0][0], pts[0][1], pts[0][0], pts[0][1], pts[0][0], pts[0][1]]];
    if (pts.length === 2 || it.sn) {
      const a = pts[0], b = pts[pts.length - 1];
      return [['M', a[0], a[1]], q2c(a, mid(a, b), b)];
    }
    const out = [['M', pts[0][0], pts[0][1]]];
    let cur = pts[0];
    for (let i = 1; i < pts.length - 1; i++) {
      const end = i === pts.length - 2 ? pts[i + 1] : mid(pts[i], pts[i + 1]);
      out.push(q2c(cur, pts[i], end));
      cur = end;
    }
    return out;
  }
  X.segs = (it, ar) => (isReal('segs', () => (Ink().segs(PROBE, 1414) || []).length > 1) ? Ink().segs(it, ar) : mySegs(it, ar));
  /* The path as points (true units), curves cut in 8. */
  function flat(segs) {
    const out = [];
    let cur = null;
    for (const s of segs) {
      if (s[0] === 'M') out.push((cur = [s[1], s[2]]));
      else if (s[0] === 'C' && cur) {
        for (let k = 1; k <= 8; k++) {
          const t = k / 8, u = 1 - t;
          out.push([u * u * u * cur[0] + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5], u * u * u * cur[1] + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t * t * t * s[6]]);
        }
        cur = [s[5], s[6]];
      }
    }
    return out;
  }
  /* The nib «خط»: the centre line swept by a slanted flat pen, as filled quads (true units). */
  function myQuads(it, ar) {
    const pts = flat(mySegs(it, ar));
    const a = (40 * Math.PI) / 180, h = (+it.w || 64) / 2;
    const n = [Math.cos(a) * h, -Math.sin(a) * h];
    const out = [];
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i];
      out.push([[p[0] + n[0], p[1] + n[1]], [q[0] + n[0], q[1] + n[1]], [q[0] - n[0], q[1] - n[1]], [p[0] - n[0], p[1] - n[1]]]);
    }
    if (pts.length === 1) out.push([[pts[0][0] + n[0], pts[0][1] + n[1]], [pts[0][0] + n[0] + 1, pts[0][1] + n[1]], [pts[0][0] - n[0] + 1, pts[0][1] - n[1]], [pts[0][0] - n[0], pts[0][1] - n[1]]]);
    return out;
  }
  X.quads = (it, ar) => (isReal('quads', () => (Ink().quads(Object.assign({}, PROBE, { tip: 'n' }), 1414) || []).length > 0) ? Ink().quads(it, ar) : myQuads(it, ar));
  const txLines = (it) => (Array.isArray(it.ls) && it.ls.length ? it.ls : String(it.tx || '').split('\n'));
  /* An item's box, fractions × 10000, line width included. */
  function myBox(it, ar) {
    const k = 1000 / ar;
    if (it.t === 'tx') return [+it.x, +it.y, +it.x + (+it.w || 0), +it.y + txLines(it).length * (+it.z || 300) * 1.5 * k];
    const p = it.p || [], w = (+it.w || 0) / 2;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (let i = 0; i + 1 < p.length; i += 2) {
      x0 = Math.min(x0, p[i]);
      x1 = Math.max(x1, p[i]);
      y0 = Math.min(y0, p[i + 1]);
      y1 = Math.max(y1, p[i + 1]);
    }
    if (x0 > x1) return [0, 0, 0, 0];
    return [x0 - w, y0 - w * k, x1 + w, y1 + w * k];
  }
  const boxOf = (it, ar) => (isReal('bbox', () => (Ink().bbox(PROBE, 1414) || [0])[2] > 0) ? Ink().bbox(it, ar) : myBox(it, ar));
  const docBox = (doc) => {
    const ar = doc.ar || 1414;
    let b = null;
    for (const it of doc.s || []) {
      const r = boxOf(it, ar);
      if (!r || !(r[2] > r[0] || r[3] > r[1])) continue;
      b = b ? [Math.min(b[0], r[0]), Math.min(b[1], r[1]), Math.max(b[2], r[2]), Math.max(b[3], r[3])] : r.slice();
    }
    return b;
  };
  X.bbox = docBox;

  /* ================= painting on a canvas (pictures for the report, the notebook and the PDF) ================= */
  const FONT = '"Readex Pro", system-ui, sans-serif';
  const tracePath = (ctx, segs, mx, my) => {
    ctx.beginPath();
    for (const s of segs) {
      if (s[0] === 'M') ctx.moveTo(mx(s[1]), my(s[2]));
      else if (s[0] === 'C') ctx.bezierCurveTo(mx(s[1]), my(s[2]), mx(s[3]), my(s[4]), mx(s[5]), my(s[6]));
      else if (s[0] === 'Z') ctx.closePath();
    }
  };
  /* The local painter: box = where the whole page sits on the canvas. */
  function myPaint(ctx, doc, o) {
    const ar = doc.ar || 1414;
    const [bx, by, bw, bh] = o.box;
    const theme = o.theme || 'out';
    const sx = bw / 10000, sy = bh / (10 * ar);
    const mx = (v) => bx + v * sx, my = (v) => by + v * sy;
    const items = doc.s || [];
    // the highlighter first, solid on its own layer, then laid on at 42% (my own overlaps do not darken)
    const hls = items.filter((it) => it.t === 'hl');
    if (hls.length) {
      const c = document.createElement('canvas');
      c.width = ctx.canvas.width;
      c.height = ctx.canvas.height;
      const x = c.getContext('2d');
      for (const it of hls) {
        x.strokeStyle = X.hex(it.c, theme);
        x.lineWidth = Math.max(1, (+it.w || 100) * sx);
        x.lineCap = 'round';
        x.lineJoin = 'round';
        tracePath(x, X.segs(it, ar), mx, my);
        x.stroke();
      }
      ctx.save();
      ctx.globalAlpha = theme === 'night' ? 0.3 : 0.42;
      ctx.globalCompositeOperation = theme === 'night' ? 'screen' : 'multiply';
      ctx.drawImage(c, 0, 0);
      ctx.restore();
      c.width = c.height = 0;
    }
    for (const it of items) {
      if (it.t === 'hl') continue;
      const col = X.hex(it.c, theme);
      ctx.save();
      ctx.strokeStyle = ctx.fillStyle = col;
      ctx.lineCap = ctx.lineJoin = 'round';
      const lw = Math.max(0.8, (+it.w || 28) * sx);
      if (it.t === 'pen') {
        if (it.tip === 'n') {
          for (const q of X.quads(it, ar)) {
            ctx.beginPath();
            q.forEach((p, i) => (i ? ctx.lineTo(mx(p[0]), my(p[1])) : ctx.moveTo(mx(p[0]), my(p[1]))));
            ctx.closePath();
            ctx.fill();
          }
          ctx.lineWidth = Math.max(0.6, lw * 0.12);
        } else {
          if (it.tip === 'c') ctx.globalAlpha = 0.62;
          ctx.lineWidth = lw;
        }
        tracePath(ctx, X.segs(it, ar), mx, my);
        ctx.stroke();
      } else if (it.t === 'sh') {
        const p = it.p || [0, 0, 0, 0];
        const x0 = mx(p[0]), y0 = my((p[1] * ar) / 1000), x1 = mx(p[2]), y1 = my((p[3] * ar) / 1000);
        ctx.lineWidth = lw;
        ctx.beginPath();
        if (it.f === 'rc') ctx.rect(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0));
        else if (it.f === 'el') ctx.ellipse((x0 + x1) / 2, (y0 + y1) / 2, Math.abs(x1 - x0) / 2, Math.abs(y1 - y0) / 2, 0, 0, Math.PI * 2);
        else {
          ctx.moveTo(x0, y0);
          ctx.lineTo(x1, y1);
          if (it.f === 'ar') {
            const [h1, h2] = headPts([x0, y0], [x1, y1], Math.max(lw * 4.5, 8));
            ctx.moveTo(h1[0], h1[1]);
            ctx.lineTo(x1, y1);
            ctx.lineTo(h2[0], h2[1]);
          }
        }
        ctx.stroke();
      } else if (it.t === 'tx') {
        const z = (+it.z || 300) * sx;
        const rtl = it.d === 'r' || (it.d !== 'l' && /[֐-ࣿ]/.test(String(it.tx || '')));
        ctx.font = `500 ${z}px ${FONT}`;
        ctx.direction = rtl ? 'rtl' : 'ltr';
        ctx.textAlign = rtl ? 'right' : 'left';
        const x = mx(rtl ? +it.x + (+it.w || 0) : +it.x), top = my((+it.y * ar) / 1000);
        txLines(it).forEach((ln, i) => ctx.fillText(ln, x, top + (i * 1.5 + 1.1) * z));
      }
      ctx.restore();
    }
  }
  /* The two ends of an arrow's head at b, coming from a. */
  function headPts(a, b, len) {
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ux = (a[0] - b[0]) / d, uy = (a[1] - b[1]) / d;
    const t = (28 * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
    return [
      [b[0] + (ux * c - uy * s) * len, b[1] + (ux * s + uy * c) * len],
      [b[0] + (ux * c + uy * s) * len, b[1] + (-ux * s + uy * c) * len],
    ];
  }
  const paintReal = () =>
    isReal('paint', () => {
      const c = document.createElement('canvas');
      c.width = c.height = 16;
      const x = c.getContext('2d');
      Ink().paint(x, { ar: 1000, s: [PROBE] }, { box: [0, 0, 16, 16], width: 16, theme: 'out' });
      const d = x.getImageData(0, 0, 16, 16).data;
      for (let i = 3; i < d.length; i += 4) if (d[i]) return true;
      return false;
    });
  X.paint = (ctx, doc, o) => (paintReal() ? Ink().paint(ctx, doc, o) : myPaint(ctx, doc, o));
  /* for the tests: which of A.Ink's functions are in use (false: the local copy) */
  X._real = () => (X.hex('r'), X.segs(PROBE, 1414), X.quads(PROBE, 1414), boxOf(PROBE, 1414), paintReal(), Object.assign({}, real));

  /* ================= my ink ================= */
  const ok = (d) => d && d.b && +d.page > 0 && Array.isArray(d.s) && d.s.length > 0;
  const keyOf = (d) => `${d.b}~${d.page}`;
  /* A page's time as an ISO string: ink saved before 2026-11-29 kept `at` as a number (Date.now()). '' when none. */
  X.iso = (at) => {
    if (at == null || at === '') return '';
    const d = new Date(typeof at === 'number' || /^\d+$/.test(String(at)) ? +at : at);
    return isNaN(d.getTime()) ? '' : d.toISOString();
  };
  /* Every inked page of mine (the editing copy when there is one), by book and page. */
  function allDocs() {
    const I = Ink();
    const saved = [...((S.myInk && S.myInk.values()) || [])].filter((d) => d && d.b && d.page);
    if (!I.pagesOf) return saved.filter(ok).sort((a, b) => String(a.b).localeCompare(String(b.b)) || a.page - b.page);
    // the books: saved ink, and ink still waiting on this device (a first page drawn offline; notes67 bug climb)
    const books = new Set(saved.map((d) => d.b));
    try {
      const box = (I._obx && I._obx() && A.U.store.get(I._obx(), null)) || {};
      for (const d of Object.values(box)) if (d && d.b) books.add(d.b);
    } catch (e) {}
    // each page once, as Ink.pagesOf settles it: the editing copy, else what waits here (an emptied page too), else
    // the saved one; empty pages only left out after that (notes67 bug climb r2: a saved page used to win)
    const out = [];
    for (const b of books) for (const d of I.pagesOf(b) || []) if (ok(d)) out.push(d);
    return out.sort((a, b) => String(a.b).localeCompare(String(b.b)) || a.page - b.page);
  }
  /* My ink in an export's scope (o: the export sheet's choices). */
  X.docs = (o = {}) => {
    if (o.ink === false || o.stars) return [];
    const me = !o.who || o.who === 'all' || o.who === 'me' || !!(o.people && o.people.has(S.me));
    return me ? allDocs().filter((d) => !o.b || d.b === o.b) : [];
  };
  /* The circle's ink by other people (col 'ink', S.ink: the pages they share), for an export whose «who» includes
     them: on circle books only; «من غير حرق»: pages past my reach stay out and are counted. → {docs, hidden} */
  X.others = (o = {}) => {
    const out = { docs: [], hidden: 0 };
    if (o.ink === false || o.stars || !o.who || o.who === 'me') return out;
    for (const d of (S.ink && S.ink.values()) || []) {
      if (!ok(d) || !d.by || d.by === S.me || D.isPrivate(d.b) || !S.books.has(d.b) || (o.b && d.b !== o.b)) continue;
      if (o.who !== 'all' && !(o.people && o.people.has(d.by))) continue;
      if (V().isSpoiler && V().isSpoiler(d)) {
        out.hidden++;
        continue;
      }
      out.docs.push(d);
    }
    out.docs.sort((a, b) => String(a.b).localeCompare(String(b.b)) || a.page - b.page || String(a.by).localeCompare(String(b.by)));
    return out;
  };
  /* Is this page of mine shared with the circle (sh)? */
  X.shared = (d) => !!(d && d.sh) || !!(d && Ink().isShared && Ink().isShared(d.b, +d.page));
  /* Inked pages per book: Map book → {n, at}. */
  X.books = (docs = allDocs()) => {
    const m = new Map();
    for (const d of docs) {
      const g = m.get(d.b) || { n: 0, at: '' };
      g.n++;
      const at = X.iso(d.ra || d.at);
      if (at > g.at) g.at = at;
      m.set(d.b, g);
    }
    return m;
  };
  /* The text boxes' words, top to bottom. */
  const textBoxes = (doc) =>
    (doc.s || [])
      .filter((it) => it.t === 'tx' && String(it.tx || '').trim())
      .sort((a, b) => a.y - b.y || a.x - b.x);
  X.words = (doc) => textBoxes(doc)
      .map((it) => String(it.tx).trim())
      .join('\n');

  /* A picture of the inked part of the page: the page's own picture (th) when there is one, else the ink alone on
     paper colour. → {src, rect: {x, y, w, h} fractions of the page} */
  const pics = new Map();
  function thbRect(d) {
    const t = d.thb;
    if (!Array.isArray(t) || t.length < 4 || !(t[2] > 0) || !(t[3] > 0)) return null;
    const k = t.some((v) => v > 1.5) ? 10000 : 1;
    return { x: t[0] / k, y: t[1] / k, w: t[2] / k, h: t[3] / k };
  }
  X.picture = (doc) => {
    const r0 = doc.th && thbRect(doc);
    if (r0) return { src: doc.th, rect: r0 };
    const sig = (doc.by || '') + '|' + keyOf(doc) + '|' + (doc.at || '') + '|' + JSON.stringify(doc.s).length;
    if (pics.has(sig)) return pics.get(sig);
    const ar = doc.ar || 1414;
    const b = docBox(doc) || [0, 0, 10000, 10000];
    let x0 = b[0] / 10000 - 0.03, x1 = b[2] / 10000 + 0.03, y0 = b[1] / 10000 - 0.03, y1 = b[3] / 10000 + 0.03;
    if (y1 - y0 < 0.08) {
      const c = (y0 + y1) / 2;
      y0 = c - 0.04;
      y1 = c + 0.04;
    }
    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    x1 = Math.min(1, Math.max(x1, x0 + 0.02));
    y1 = Math.min(1, Math.max(y1, y0 + 0.02));
    const rw = x1 - x0, rh = y1 - y0;
    const Wp = Math.min(520 / rw, 640 / ((rh * ar) / 1000), 2400), Hp = (Wp * ar) / 1000;
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.ceil(rw * Wp));
    c.height = Math.max(2, Math.ceil(rh * Hp));
    const x = c.getContext('2d');
    x.fillStyle = '#fffdf8';
    x.fillRect(0, 0, c.width, c.height);
    let src = '';
    try {
      X.paint(x, doc, { box: [-x0 * Wp, -y0 * Hp, Wp, Hp], width: Wp, theme: 'out' });
      src = c.toDataURL('image/jpeg', 0.82);
    } catch (e) {
      console.warn('ink picture', e);
    }
    c.width = c.height = 0;
    const out = { src, rect: { x: x0, y: y0, w: rw, h: rh } };
    if (pics.size > 60) pics.clear();
    pics.set(sig, out);
    return out;
  };

  /* An inked page as a note-like record for the exports (export.js merges it into its book's notes): mine, or a
     friend's page shared with the circle (S.ink), in that person's name, colour and character. */
  const byOf = (doc) => doc.by || S.me;
  X.record = (doc) => {
    const pic = X.picture(doc);
    const by = byOf(doc);
    const mine = by === S.me;
    const x = {
      id: 'ink:' + (mine ? '' : by + '~') + keyOf(doc), key: doc.b, b: doc.b, page: +doc.page, rect: pic.rect, kind: 'ink', color: '', text: X.words(doc), at: X.iso(doc.ra || doc.at), edited: '',
      by, name: D.name(by), mine, priv: mine, wid: '', crop: pic.src || '', replies: [], col: D.color(by),
    };
    const mk = D.mark(by); // as shown in the app (the chick for a member with no character yet)
    if (mk) x.emo = mk;
    return x;
  };

  /* ================= the book with our notes: real PDF annotations ================= */
  const pdfDate = (iso) => {
    const d = new Date(X.iso(iso) || Date.now());
    const p = (x) => String(x).padStart(2, '0');
    return `D:${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
  };
  const rgb = (h) => {
    const v = parseInt(String(h).replace('#', ''), 16) || 0;
    return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
  };
  const f = (n) => (+n).toFixed(2);
  const canvasPng = async (c) => new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/png'))).arrayBuffer());
  /* One inked page into the PDF page. map(u, v) → [X, Y] takes fractions of the page (as the reader shows it) to the
     page's own space (its crop box, turned by /Rotate); export.js gives it. */
  X.annotate = async (pdf, page, doc, map) => {
    const { PDFHexString, PDFString } = window.PDFLib;
    const ctx = pdf.context;
    const ar = doc.ar || 1414;
    const P = (x, y) => map(x / 10000, y / 10000); // item units → page
    const T = (x, y) => map(x / 10000, y / (10 * ar)); // true units → page
    const o0 = map(0, 0), o1 = map(1, 0);
    const wPt = Math.hypot(o1[0] - o0[0], o1[1] - o0[1]);
    const lw = (w) => ((+w || 0) / 10000) * wPt;
    const by = byOf(doc);
    const who = PDFHexString.fromText(D.name(by) || '');
    const name = X.kindName(by === S.me);
    const nm = by === S.me ? keyOf(doc) : `${by}~${keyOf(doc)}`; // two people's ink on one page keep apart
    let nth = 0;
    const rectOf = (pts, pad) => {
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
    };
    const form = (ops, bbox, res) => ctx.register(ctx.stream(ops, { Type: 'XObject', Subtype: 'Form', BBox: bbox, Resources: res || {} }));
    const gs = (a, bm) => ({ ExtGState: { GS0: Object.assign({ Type: 'ExtGState', CA: a, ca: a }, bm ? { BM: bm } : {}) } });
    const add = (sub, rect, ap, col, extra, contents) => {
      const dict = Object.assign(
        { Type: 'Annot', Subtype: sub, F: 4, Rect: rect, C: rgb(col), T: who, Contents: PDFHexString.fromText(contents || name), M: PDFString.of(pdfDate(doc.ra || doc.at)), NM: PDFString.of(`naqra-ink-${nm}-${nth++}`), P: page.ref, AP: { N: ap } },
        extra || {},
      );
      page.node.addAnnot(ctx.register(ctx.obj(dict)));
    };
    const pathOps = (segs) => {
      const out = [];
      let cur = null;
      for (const s of segs) {
        if (s[0] === 'M') {
          cur = T(s[1], s[2]);
          out.push(`${f(cur[0])} ${f(cur[1])} m`);
        } else if (s[0] === 'C') {
          const a = T(s[1], s[2]), b = T(s[3], s[4]), c = T(s[5], s[6]);
          if (cur && [a, b, c].every((p) => Math.abs(p[0] - cur[0]) < 0.01 && Math.abs(p[1] - cur[1]) < 0.01)) out.push(`${f(c[0])} ${f(c[1])} l`); // a dot
          else out.push(`${f(a[0])} ${f(a[1])} ${f(b[0])} ${f(b[1])} ${f(c[0])} ${f(c[1])} c`);
          cur = c;
        } else if (s[0] === 'Z') out.push('h');
      }
      return out.join(' ');
    };

    // strokes: one /Ink per tool, tip, colour and width, so a written word is one object
    const groups = new Map();
    for (const it of doc.s || []) {
      if (it.t !== 'hl' && it.t !== 'pen') continue;
      const k = [it.t, it.t === 'pen' ? it.tip || '' : '', it.c, it.w, it.t === 'hl' && it.sn ? 1 : 0].join('|');
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(it);
    }
    for (const items of groups.values()) {
      const it0 = items[0];
      const col = X.hex(it0.c, 'out');
      const [r, g, b] = rgb(col);
      const w = lw(it0.w);
      const nib = it0.t === 'pen' && it0.tip === 'n';
      const alpha = it0.t === 'hl' ? 0.42 : it0.tip === 'c' ? 0.62 : 1;
      const inkList = [];
      const all = [];
      const ops = ['/GS0 gs', `${f(r)} ${f(g)} ${f(b)} RG ${f(r)} ${f(g)} ${f(b)} rg`, `${it0.t === 'hl' && it0.sn ? 0 : 1} J 1 j`];
      for (const it of items) {
        const segs = X.segs(it, ar);
        const pts = flat(segs).map((p) => T(p[0], p[1]));
        if (!pts.length) continue;
        inkList.push(pts.flatMap((p) => [+f(p[0]), +f(p[1])]));
        all.push(...pts);
        if (nib) {
          for (const q of X.quads(it, ar)) {
            const m = q.map((p) => T(p[0], p[1]));
            all.push(...m);
            ops.push(`${m.map((p, i) => `${f(p[0])} ${f(p[1])} ${i ? 'l' : 'm'}`).join(' ')} h f`);
          }
          ops.push(`${f(Math.max(0.3, w * 0.12))} w ${pathOps(segs)} S`);
        } else ops.push(`${f(Math.max(0.3, w))} w ${pathOps(segs)} S`);
      }
      if (!all.length) continue;
      const rect = rectOf(all, w / 2 + 1);
      const ap = form(ops.join('\n'), rect, gs(alpha, it0.t === 'hl' ? 'Multiply' : null));
      add('Ink', rect, ap, col, { InkList: inkList, BS: { W: +f(nib ? w * 0.5 : w), S: 'S' }, CA: alpha });
    }

    // shapes: /Line (an arrow: an open arrowhead at its end), /Square, /Circle; outline only
    for (const it of doc.s || []) {
      if (it.t !== 'sh' || !Array.isArray(it.p) || it.p.length < 4) continue;
      const col = X.hex(it.c, 'out');
      const [r, g, b] = rgb(col);
      const w = Math.max(0.3, lw(it.w || 28));
      const a = P(it.p[0], it.p[1]), z = P(it.p[2], it.p[3]);
      const head = ['/GS0 gs', `${f(r)} ${f(g)} ${f(b)} RG`, `${f(w)} w 1 J 1 j`];
      if (it.f === 'rc' || it.f === 'el') {
        const x0 = Math.min(a[0], z[0]), x1 = Math.max(a[0], z[0]), y0 = Math.min(a[1], z[1]), y1 = Math.max(a[1], z[1]);
        const pad = w / 2 + 1;
        const rect = [x0 - pad, y0 - pad, x1 + pad, y1 + pad];
        let body;
        if (it.f === 'rc') body = `${f(x0)} ${f(y0)} ${f(x1 - x0)} ${f(y1 - y0)} re S`;
        else {
          const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2, ry = (y1 - y0) / 2, K = 0.5523;
          body = [`${f(cx + rx)} ${f(cy)} m`, `${f(cx + rx)} ${f(cy + ry * K)} ${f(cx + rx * K)} ${f(cy + ry)} ${f(cx)} ${f(cy + ry)} c`, `${f(cx - rx * K)} ${f(cy + ry)} ${f(cx - rx)} ${f(cy + ry * K)} ${f(cx - rx)} ${f(cy)} c`, `${f(cx - rx)} ${f(cy - ry * K)} ${f(cx - rx * K)} ${f(cy - ry)} ${f(cx)} ${f(cy - ry)} c`, `${f(cx + rx * K)} ${f(cy - ry)} ${f(cx + rx)} ${f(cy - ry * K)} ${f(cx + rx)} ${f(cy)} c`, 'h S'].join(' ');
        }
        add(it.f === 'rc' ? 'Square' : 'Circle', rect, form([...head, body].join('\n'), rect, gs(1)), col, { BS: { W: +f(w), S: 'S' }, RD: [pad, pad, pad, pad].map((v) => +f(v)) });
      } else {
        const pts = [a, z];
        let body = `${f(a[0])} ${f(a[1])} m ${f(z[0])} ${f(z[1])} l S`;
        if (it.f === 'ar') {
          const [h1, h2] = headPts(a, z, Math.max(w * 4.5, 6));
          pts.push(h1, h2);
          body += ` ${f(h1[0])} ${f(h1[1])} m ${f(z[0])} ${f(z[1])} l ${f(h2[0])} ${f(h2[1])} l S`;
        }
        const rect = rectOf(pts, w / 2 + 1);
        add('Line', rect, form([...head, body].join('\n'), rect, gs(1)), col, { L: [a[0], a[1], z[0], z[1]].map((v) => +f(v)), LE: ['None', it.f === 'ar' ? 'OpenArrow' : 'None'], BS: { W: +f(w), S: 'S' } });
      }
    }

    // text boxes: /FreeText with the words in /Contents and a picture of the lines as its appearance (pdf-lib
    // cannot shape Arabic, so the lines are drawn on a canvas, as the page footers are)
    const texts = (doc.s || []).filter((it) => it.t === 'tx' && String(it.tx || '').trim());
    if (texts.length && document.fonts) await document.fonts.load(`500 30px "Readex Pro"`, 'ابت abc').catch(() => {});
    for (const it of texts) {
      const ls = txLines(it);
      const z = +it.z || 300, w = +it.w || 2000;
      const hU = ls.length * z * 1.5; // true units
      const ppu = Math.min(2400 / w, Math.max(1, lw(1) * 4)); // canvas px per unit: about 4 px a point
      const c = document.createElement('canvas');
      c.width = Math.max(4, Math.ceil(w * ppu));
      c.height = Math.max(4, Math.ceil(hU * ppu));
      const x = c.getContext('2d');
      X.paint(x, { ar: 1000, s: [Object.assign({}, it, { x: 0, y: 0, ls })] }, { box: [0, 0, 10000 * ppu, 10000 * ppu], width: 10000 * ppu, theme: 'out' });
      const img = await pdf.embedPng(await canvasPng(c));
      c.width = c.height = 0;
      const top = (+it.y * ar) / 1000;
      const TL = T(+it.x, top), TR = T(+it.x + w, top), BL = T(+it.x, top + hU), BR = T(+it.x + w, top + hU);
      const rect = rectOf([TL, TR, BL, BR], 0.5);
      const cm = [BR[0] - BL[0], BR[1] - BL[1], TL[0] - BL[0], TL[1] - BL[1], BL[0], BL[1]].map(f).join(' ');
      const ap = form(`q ${cm} cm /Im0 Do Q`, rect, { XObject: { Im0: img.ref } });
      const rtl = it.d === 'r' || (it.d !== 'l' && /[֐-ࣿ]/.test(String(it.tx)));
      add('FreeText', rect, ap, X.hex(it.c, 'out'), { DA: PDFString.of('/Helv 10 Tf 0 g'), Q: rtl ? 2 : 0, BS: { W: 0 } }, String(it.tx));
    }
    return nth;
  };

  /* ================= backup and restore ================= */
  /* Only my own pages (a friend's shared ink never goes into my backup); a page keeps whether it is shared (sh). */
  X.backup = (docs) =>
    (docs || []).filter((d) => ok(d) && byOf(d) === S.me).map((d) => {
      const e = { key: d.b, page: +d.page, ar: d.ar || 1414, s: d.s, at: X.iso(d.ra || d.at) };
      if (d.sh != null) e.sh = d.sh ? 1 : 0;
      if (d.th && d.thb) Object.assign(e, { th: d.th, thb: d.thb });
      return e;
    });
  const CAP = () => Object.assign({ items: 600, bytes: 96000 }, Ink().CAP || {});
  const docHere = (b, p) => {
    const I = Ink();
    const e = I.get && I.get(b, p);
    if (e) return e;
    const k = I.key && I.key.length >= 2 ? I.key(b, p) : `${b}~${p}`;
    return (S.myInk && (S.myInk.get(k) || S.myInk.get(`${b}~${p}`))) || null;
  };
  /* What a backup brings back: only my own (ink carries no name), only on books that are here; per page the
     items whose id is missing, within the caps. The same backup twice adds nothing. target: backup book key → id here. */
  X.plan = (data, target) => {
    if (!data || !Array.isArray(data.ink) || !data.me || data.me !== S.me) return [];
    const out = new Map();
    const cap = CAP();
    for (const e of data.ink) {
      if (!e || !Array.isArray(e.s) || !(+e.page > 0)) continue;
      const to = (target && target.get(e.key)) || '';
      if (!to || !D.book(to)) continue;
      const k = `${to}~${+e.page}`;
      const prev = out.get(k);
      const cur = prev ? prev.doc : docHere(to, +e.page);
      const have = new Set([...((cur && cur.s) || []), ...(prev ? prev.add : [])].map((x) => x && x.i));
      let n = have.size, bytes = JSON.stringify([...((cur && cur.s) || []), ...(prev ? prev.add : [])]).length;
      const add = prev ? prev.add : [];
      for (const it of e.s) {
        if (!it || !it.t || it.i == null || have.has(it.i)) continue;
        const sz = JSON.stringify(it).length + 1;
        if (n + 1 > cap.items || bytes + sz > cap.bytes) break;
        add.push(it);
        have.add(it.i);
        n++;
        bytes += sz;
      }
      if (add.length) out.set(k, { to, page: +e.page, doc: cur && cur.s && cur.s.length ? cur : null, add, src: e });
    }
    return [...out.values()];
  };
  const pathOf = (b, p) => (Ink().path && Ink().path.length >= 2 ? Ink().path(b, p) : `data/users/${S.me}/my/ink/${b}~${p}`);
  /* A circle book's page that is shared (sh) gets its circle copy too (col 'ink', id <me>~<book>~<page>: the
     private body without sh), as every save of a shared page does. */
  const canShare = (b) => (Ink().shareable ? !!Ink().shareable(b) : !!(b && !D.isPrivate(b) && S.books.has(b)));
  X.entries = (plan) =>
    (plan || []).flatMap((p) => {
      const now = U.nowIso();
      let body;
      if (!p.doc) {
        // a restore is a new change: the time now, so it wins over a later erase of the page (the server keeps the
        // newer `at`; the circle copy below takes the same) (notes67 bug climb r5)
        body = { b: p.to, page: p.page, by: S.me, at: now, v: 1, ar: p.src.ar || 1414, s: p.add };
        // the picture only when it shows exactly what comes back
        if (p.src.th && p.src.thb && p.add.length === p.src.s.length) Object.assign(body, { th: p.src.th, thb: p.src.thb });
        // shared or private as it was when backed up (a page from before sharing has no sh: left so)
        if (p.src.sh != null && canShare(p.to)) body.sh = p.src.sh ? 1 : 0;
      } else {
        body = Object.assign({}, p.doc, { s: [...p.doc.s, ...p.add], at: now });
        delete body.id;
        delete body.th; // never left stale: rows draw the strokes alone until ink.js rebuilds it
        delete body.thb;
      }
      // at is for conflict resolution. Carry the artwork date through private
      // backups too, including a second export after restoring.
      const ra = [X.iso(p.src.at), p.doc ? X.iso(p.doc.ra || p.doc.at) : ''].filter((x) => x && x < now).sort().pop();
      if (ra) body.ra = ra;
      const out = [[pathOf(p.to, p.page), body]];
      if (body.sh && canShare(p.to)) {
        const copy = Object.assign({}, body);
        delete copy.sh;
        // the circle's news dates its «خط إيد» card by when the ink was drawn, not by this restore (`ra`; the next
        // save of the page drops it) (notes67 bug climb r6)
        out.push([`ink/${S.me}~${p.to}~${p.page}`, copy]);
      }
      return out;
    });

  /* ================= the notebook ================= */
  // Search only my ink and leave rendering (especially the canvas) until the page is visible.
  X.notebookPage = (d) => ({
    id: 'ink:' + keyOf(d), b: d.b, page: +d.page, at: X.iso(d.ra || d.at), text: X.words(d), src: 'ink', doc: d,
  });
  X.card = (r, title, renderText) => {
    const d = r.doc;
    const onlyText = r.text && d.s.every((it) => it.t === 'tx');
    const pic = onlyText ? null : X.picture(d);
    const y = pic ? pic.rect.y : Math.max(0, d.s.reduce((y, it) => Math.min(y, +it.y || 0), 10000) / 10000 - 0.03);
    const text = onlyText
      ? textBoxes(d).map((it) =>
          `<bdi class="qn-ink-word" dir="${it.d === 'r' ? 'rtl' : it.d === 'l' ? 'ltr' : 'auto'}" style="--ink-day:${X.hex(it.c)};--ink-night:${X.hex(it.c, 'night')}">${renderText(String(it.tx || ''))}</bdi>`
        ).join('')
      : renderText(r.text);
    const html = `<article class="qn k-ink priv" data-key="qn-${esc(r.id)}" style="border-inline-start-color: var(--k-ink, var(--ink2))">
      <button type="button" class="qn-main" data-act="qn-open" data-nid="${esc(r.id)}" data-src="ink" data-y="${y.toFixed(3)}">
        <span class="qn-top"><span class="kind k-ink">${X.ic()}${esc(X.name())}</span>${X.shared(d) ? `<span class="qn-sh" role="img" title="${esc(L('بيبان للحلقة', 'Shared with the circle', 'يظهر للحلقة'))}" aria-label="${esc(L('بيبان للحلقة', 'Shared with the circle', 'يظهر للحلقة'))}">👥</span>` : ''}<span class="qn-pg top">${U.icon('pin')}<bdi>${L('ص', 'p.')} ${L.num(r.page)}</bdi></span>${r.at ? `<small class="qn-ago">${esc(L.ago(r.at))}</small>` : ''}</span>
        ${pic && pic.src ? `<img class="qn-crop" src="${esc(pic.src)}" alt="" style="max-height: 180px">` : ''}
        ${r.text ? `<span class="qn-text" dir="auto" style="font-family: var(--f-ui); font-size: var(--fs-body); line-height: 1.6">${text}</span>` : ''}
        ${title ? `<span class="qn-src">${U.icon('books')}<b dir="auto">${esc(title)}</b></span>` : ''}
      </button>
    </article>`;
    return { page: r.page, y, at: r.at, html };
  };
})();
