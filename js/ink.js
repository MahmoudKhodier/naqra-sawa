/* «قلم»: my own ink on the pages of a book. Package A, the core: documents and saving, the undo stack, the pure
   geometry and painting, the layers on the page, the gesture engine, the highlighter (straightens itself onto a
   line of words), the pen with its three tips, hold-to-straighten and the whole-stroke eraser.
   The strip and its cards are ink-ui.js (A.InkUI), lasso / text / shapes / the precise eraser ink-tools.js
   (A.InkTools, plugged in through Ink.tool), exports ink-x.js (A.InkX). Spec: .ui-climb/notes30/ink2-fable.md.

   One document per member and page: data/users/<me>/my/ink/<bookId>~<page> (S.myInk), private.
   { b, page, by, at, v: 1, ar, s: [item, …], th?, thb? }
   Units: x out of 10000 of the page's width, y out of 10000 of its height. "True" units are y × ar / 1000 (the same
   scale as x): widths, distances, circles and the nib use them. ar = the page's height / width × 1000.
   stroke { t: 'hl' | 'pen', i, c, w, p: [x0, y0, …], tip?: 'n' | 'c', sn?: 1 }
   text   { t: 'tx', i, c, z, x, y, w, d: 'r' | 'l', tx, ls }   (x, y: its top-left corner; w: its width)
   shape  { t: 'sh', i, f: 'ln' | 'ar' | 'rc' | 'el', c, w, p: [x0, y0, x1, y1] }
   c: 0–5 the highlighter's colours (Ink.HL), a letter a named ink (Ink.PEN), '#rrggbb' a colour of my own. */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const S = A.S;
  const D = A.D;
  const Ink = (A.Ink = {});
  const UN = 10000;
  const NS = 'http://www.w3.org/2000/svg';

  Ink.U = UN;
  Ink.HL = [...((A.R && A.R.COLORS) || ['#f5c542', '#4fc59a', '#6f9cff', '#ff7aa2', '#b98bff']), '#ff9f43'];
  /* Named inks: on day and sepia paper, on night paper, in exports. 'k' is the paper's own ink. */
  Ink.PEN = {
    k: { day: '#151a30', sepia: '#3b2f1d', night: '#e3e6f0', out: '#1d1a14' },
    r: { day: '#d23b3b', night: '#ff7b72' },
    b: { day: '#2f5fd0', night: '#8ab4ff' },
    g: { day: '#1f8a5b', night: '#5fd19a' },
    o: { day: '#d9730d', night: '#ffa657' },
    p: { day: '#7a45c9', night: '#c39bff' },
    n: { day: '#8a5a2b', night: '#d2a679' },
    y: { day: '#6b7280', night: '#a3acb9' },
  };
  Ink.W = { pen: [18, 28, 42, 64, 96], hlK: [0.5, 0.75, 1, 1.4, 2], tx: [220, 300, 420], er: [60, 120, 220] };
  Ink.CAP = { items: 600, bytes: 96000, pts: 400, th: 24000, chars: 500, steps: 200 };
  Ink.WHOLE = true; // pages show whole while the pen is on (reader.js trimOf)
  Ink.lastPage = 0;

  /* ---------------- small helpers ---------------- */
  const arOf = (d) => +(d && d.ar) || 1414;
  const r1 = (v) => Math.round(v * 10) / 10;
  const rnd = Math.round;
  const clampU = (v) => (v < 0 ? 0 : v > UN ? UN : v);
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const sty = () => (Ink.prefs().stylus && !Ink.prefs().finger);
  const newId = (taken) => {
    let id;
    do id = Math.random().toString(36).slice(2, 7);
    while (!id || taken.has(id));
    taken.add(id);
    return id;
  };
  const isHex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  const isHL = (c) => typeof c === 'number' || (typeof c === 'string' && /^\d$/.test(c));

  /* ---------------- colours ---------------- */
  Ink.hex = (c, theme) => {
    if (isHL(c)) return Ink.HL[+c] || Ink.HL[0];
    if (isHex(c)) return c.toLowerCase();
    const e = Ink.PEN[c] || Ink.PEN.k;
    if (theme === 'night') return e.night;
    if (theme === 'sepia') return e.sepia || e.day;
    if (theme === 'out') return e.out || e.day;
    return e.day;
  };
  /* On the page a named ink is a CSS token (ink.css: --ink-<c>, the paper's own for 'k'), so changing the paper's
     colour recolours it with no repaint. */
  const cssCol = (c) => (isHL(c) ? Ink.HL[+c] || Ink.HL[0] : isHex(c) ? c : c === 'k' || !Ink.PEN[c] ? 'var(--pg-ink)' : `var(--ink-${c})`);

  /* ---------------- geometry (pure) ---------------- */
  /* Thinning on lift: Ramer–Douglas–Peucker at 5 true units, doubled until 400 points or fewer. */
  Ink.thin = (pts, ar) => {
    const k = (+ar || 1414) / 1000;
    const n = pts.length >> 1;
    if (n <= 2) return pts.map(rnd);
    const X = (i) => pts[2 * i], Y = (i) => pts[2 * i + 1] * k;
    const run = (eps) => {
      const keep = new Uint8Array(n);
      keep[0] = keep[n - 1] = 1;
      const stack = [[0, n - 1]];
      while (stack.length) {
        const [a, b] = stack.pop();
        let best = -1, bd = 0;
        const ax = X(a), ay = Y(a), bx = X(b), by = Y(b);
        const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
        for (let i = a + 1; i < b; i++) {
          let d;
          if (!L2) d = Math.hypot(X(i) - ax, Y(i) - ay);
          else d = Math.abs(dy * X(i) - dx * Y(i) + bx * ay - by * ax) / Math.sqrt(L2);
          if (d > bd) (bd = d), (best = i);
        }
        if (best > 0 && bd > eps) {
          keep[best] = 1;
          stack.push([a, best], [best, b]);
        }
      }
      const out = [];
      for (let i = 0; i < n; i++) if (keep[i]) out.push(rnd(pts[2 * i]), rnd(pts[2 * i + 1]));
      return out;
    };
    let eps = 5;
    let out = run(eps);
    while (out.length / 2 > Ink.CAP.pts) out = run((eps *= 2));
    return out;
  };
  /* An arrow's open head, in true units (the same as ink-tools.js draws and hit-tests). */
  const arrowHead = (x0, y0, x1, y1, w) => {
    const a = Math.atan2(y1 - y0, x1 - x0), L0 = Math.hypot(x1 - x0, y1 - y0);
    const hl = Math.max((+w || 28) * 3.2, Math.min(L0 * 0.3, (+w || 28) * 6 + 120));
    return [[x1 - hl * Math.cos(a - 0.45), y1 - hl * Math.sin(a - 0.45)], [x1 - hl * Math.cos(a + 0.45), y1 - hl * Math.sin(a + 0.45)]];
  };
  const line = (x0, y0, x1, y1) => [['M', r1(x0), r1(y0)], ['C', r1(x0), r1(y0), r1(x1), r1(y1), r1(x1), r1(y1)]];
  /* A path in true units: M, C (cubic) and Z only. Strokes are smoothed with quadratic curves through the
     midpoints; a straightened stroke is a line; a lone point a dot (a tiny segment, drawn with round caps). */
  Ink.segs = (it, ar) => {
    ar = +ar || 1414;
    const k = ar / 1000;
    if (!it) return [];
    if (it.t === 'sh') {
      const [x0, y0f, x1, y1f] = it.p || [0, 0, 0, 0];
      const y0 = y0f * k, y1 = y1f * k;
      if (it.f === 'rc') return [['M', r1(x0), r1(y0)], ...[[x1, y0], [x1, y1], [x0, y1]].map(([x, y], i, a) => { const [px, py] = i ? a[i - 1] : [x0, y0]; return ['C', r1(px), r1(py), r1(x), r1(y), r1(x), r1(y)]; }), ['C', r1(x0), r1(y1), r1(x0), r1(y0), r1(x0), r1(y0)], ['Z']];
      if (it.f === 'el') {
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2, ry = Math.abs(y1 - y0) / 2, m = 0.5523;
        return [['M', r1(cx + rx), r1(cy)],
          ['C', r1(cx + rx), r1(cy + m * ry), r1(cx + m * rx), r1(cy + ry), r1(cx), r1(cy + ry)],
          ['C', r1(cx - m * rx), r1(cy + ry), r1(cx - rx), r1(cy + m * ry), r1(cx - rx), r1(cy)],
          ['C', r1(cx - rx), r1(cy - m * ry), r1(cx - m * rx), r1(cy - ry), r1(cx), r1(cy - ry)],
          ['C', r1(cx + m * rx), r1(cy - ry), r1(cx + rx), r1(cy - m * ry), r1(cx + rx), r1(cy)], ['Z']];
      }
      const out = line(x0, y0, x1, y1);
      if (it.f === 'ar') {
        const [h1, h2] = arrowHead(x0, y0, x1, y1, it.w);
        out.push(['M', r1(h1[0]), r1(h1[1])], ['C', r1(h1[0]), r1(h1[1]), r1(x1), r1(y1), r1(x1), r1(y1)], ['C', r1(x1), r1(y1), r1(h2[0]), r1(h2[1]), r1(h2[0]), r1(h2[1])]);
      }
      return out;
    }
    const p = it.p || [];
    const n = p.length >> 1;
    if (!n) return [];
    const P = [];
    for (let i = 0; i < n; i++) P.push(p[2 * i], p[2 * i + 1] * k);
    const same = n === 2 && P[0] === P[2] && P[1] === P[3];
    if (n === 1 || same) return [['M', r1(P[0]), r1(P[1])], ['C', r1(P[0]), r1(P[1]), r1(P[0] + 0.5), r1(P[1]), r1(P[0] + 0.5), r1(P[1])]];
    if (it.sn || n === 2) return line(P[0], P[1], P[2 * n - 2], P[2 * n - 1]);
    const out = [['M', r1(P[0]), r1(P[1])]];
    let cx = P[0], cy = P[1];
    for (let i = 1; i < n - 1; i++) {
      const qx = P[2 * i], qy = P[2 * i + 1];
      const ex = (qx + P[2 * i + 2]) / 2, ey = (qy + P[2 * i + 3]) / 2;
      out.push(['C', r1(cx + (2 / 3) * (qx - cx)), r1(cy + (2 / 3) * (qy - cy)), r1(ex + (2 / 3) * (qx - ex)), r1(ey + (2 / 3) * (qy - ey)), r1(ex), r1(ey)]);
      cx = ex;
      cy = ey;
    }
    const lx = P[2 * n - 2], ly = P[2 * n - 1];
    out.push(['C', r1(cx), r1(cy), r1(lx), r1(ly), r1(lx), r1(ly)]);
    return out;
  };
  /* The path flattened to points (true units), for the nib and for hit tests on shapes. */
  const flatten = (segs, steps = 8) => {
    const out = [];
    let x = 0, y = 0;
    for (const s of segs) {
      if (s[0] === 'M') {
        x = s[1];
        y = s[2];
        out.push([x, y, 1]);
      } else if (s[0] === 'C') {
        const [, x1, y1, x2, y2, x3, y3] = s;
        for (let k = 1; k <= steps; k++) {
          const t = k / steps, u = 1 - t;
          out.push([u * u * u * x + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3, 0]);
        }
        x = x3;
        y = y3;
      }
    }
    return out;
  };
  /* The nib «خط»: a flat nib held at 45°, swept along the centre line: one filled quad per step (true units). */
  const NIB = [Math.cos(-Math.PI / 4), Math.sin(-Math.PI / 4)];
  Ink.quads = (it, ar) => {
    const pts = flatten(Ink.segs(it, ar), 6);
    const h = (+it.w || 64) / 2;
    const nx = NIB[0] * h, ny = NIB[1] * h;
    const out = [];
    for (let i = 1; i < pts.length; i++) {
      if (pts[i][2]) continue;
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      out.push([[r1(ax + nx), r1(ay + ny)], [r1(bx + nx), r1(by + ny)], [r1(bx - nx), r1(by - ny)], [r1(ax - nx), r1(ay - ny)]]);
    }
    return out;
  };
  const txLines = (it) => (Array.isArray(it.ls) && it.ls.length ? it.ls : String(it.tx || '').split('\n'));
  /* An item's (or a whole document's) box, [x0, y0, x1, y1] in stored units, its line width included. */
  Ink.bbox = (o, ar) => {
    if (o && Array.isArray(o.s)) {
      const a = arOf(o);
      let b = null;
      for (const it of o.s) {
        const q = Ink.bbox(it, a);
        b = b ? [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])] : q;
      }
      return b || [0, 0, 0, 0];
    }
    const it = o;
    ar = +ar || 1414;
    const fy = 1000 / ar; // true units → stored y
    if (!it) return [0, 0, 0, 0];
    if (it.t === 'tx') return [it.x, it.y, it.x + (+it.w || 0), it.y + txLines(it).length * 1.5 * (+it.z || 300) * fy];
    const p = it.p || [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i + 1 < p.length; i += 2) {
      if (p[i] < x0) x0 = p[i];
      if (p[i] > x1) x1 = p[i];
      if (p[i + 1] < y0) y0 = p[i + 1];
      if (p[i + 1] > y1) y1 = p[i + 1];
    }
    if (x0 === Infinity) return [0, 0, 0, 0];
    let h = (+it.w || 0) / 2;
    if (it.t === 'sh' && it.f === 'ar') h = h * 3 + 0.03 * Math.hypot(x1 - x0, (y1 - y0) / fy);
    if (it.t === 'pen' && it.tip === 'n') h *= 0.75;
    return [x0 - h, y0 - h * fy, x1 + h, y1 + h * fy];
  };
  const segDist = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay;
    const L2 = dx * dx + dy * dy;
    let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  };
  const near = (it, ar, X, Y, r) => {
    const k = ar / 1000;
    if (it.t === 'tx') {
      const b = Ink.bbox(it, ar);
      return X >= b[0] - r && X <= b[2] + r && Y >= b[1] * k - r && Y <= b[3] * k + r;
    }
    const R = r + (+it.w || 0) / 2;
    let P;
    if (it.t === 'sh') P = flatten(Ink.segs(it, ar), 12);
    else {
      const p = it.p || [];
      P = [];
      for (let i = 0; i + 1 < p.length; i += 2) P.push([p[i], p[i + 1] * k, 0]);
    }
    if (P.length === 1) return Math.hypot(P[0][0] - X, P[0][1] - Y) <= R;
    for (let i = 1; i < P.length; i++) {
      if (P[i][2]) continue; // a new subpath (an arrow's head)
      if (segDist(X, Y, P[i - 1][0], P[i - 1][1], P[i][0], P[i][1]) <= R) return true;
    }
    return false;
  };
  /* Items within r true units of (x, y) (stored units), topmost first. */
  Ink.hit = (doc, x, y, r) => {
    if (!doc || !doc.s) return [];
    const ar = arOf(doc);
    const Y = (y * ar) / 1000;
    const out = [];
    for (let i = doc.s.length - 1; i >= 0; i--) if (near(doc.s[i], ar, x, Y, r || 0)) out.push(doc.s[i].i);
    return out;
  };
  const pathD = (segs) => segs.map((s) => (s[0] === 'Z' ? 'Z' : s[0] + s.slice(1).join(' '))).join('');
  const quadD = (qs) => qs.map((q) => `M${q[0][0]} ${q[0][1]}L${q[1][0]} ${q[1][1]}L${q[2][0]} ${q[2][1]}L${q[3][0]} ${q[3][1]}Z`).join('');
  const path2d = (segs) => {
    const p = new Path2D();
    for (const s of segs) {
      if (s[0] === 'M') p.moveTo(s[1], s[2]);
      else if (s[0] === 'C') p.bezierCurveTo(s[1], s[2], s[3], s[4], s[5], s[6]);
      else p.closePath();
    }
    return p;
  };
  let fontFam = '';
  const uiFont = () => fontFam || (fontFam = (getComputedStyle(document.documentElement).getPropertyValue('--f-ui') || '').trim() || 'sans-serif');

  /* ---------------- painting on a canvas (the notebook, the PDF, the picture th) ---------------- */
  /* Draws the ink over whatever is on the canvas. box: where the whole page sits on the canvas, [x, y, w, h] in
     canvas pixels (it may reach past the canvas: a crop); without it the page is drawn at (0, 0), `width` wide.
     theme: 'day' | 'sepia' | 'night' | 'out'. The highlighter is a tint, like a highlight: 42% multiply (30% screen
     on night paper), its own strokes solid under it so they don't darken where they cross. */
  Ink.paint = (g, doc, o = {}) => {
    if (!g || !doc || !Array.isArray(doc.s) || !doc.s.length) return;
    const ar = arOf(doc);
    const theme = o.theme || 'day';
    const box = o.box || [0, 0, o.width || g.canvas.width, ((o.width || g.canvas.width) * ar) / 1000];
    const [bx, by, bw, bh] = box;
    const sx = bw / UN, sy = bh / (10 * ar);
    const night = theme === 'night';
    const hls = doc.s.filter((it) => it.t === 'hl');
    if (hls.length) {
      const off = document.createElement('canvas');
      off.width = g.canvas.width;
      off.height = g.canvas.height;
      const o2 = off.getContext('2d');
      const m = g.getTransform ? g.getTransform() : null;
      if (m) o2.setTransform(m);
      o2.translate(bx, by);
      o2.scale(sx, sy);
      o2.lineJoin = 'round';
      for (const it of hls) {
        o2.strokeStyle = Ink.hex(it.c, theme);
        o2.lineWidth = +it.w || 200;
        o2.lineCap = 'round';
        o2.stroke(path2d(Ink.segs(it, ar)));
      }
      g.save();
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.globalAlpha = night ? 0.3 : 0.42;
      g.globalCompositeOperation = night ? 'screen' : 'multiply';
      g.drawImage(off, 0, 0);
      g.restore();
      off.width = off.height = 0;
    }
    g.save();
    g.translate(bx, by);
    g.scale(sx, sy);
    g.lineCap = 'round';
    g.lineJoin = 'round';
    for (const it of doc.s) {
      if (it.t === 'hl') continue;
      const col = Ink.hex(it.c, theme);
      g.globalAlpha = 1;
      if (it.t === 'tx') {
        const z = +it.z || 300;
        g.fillStyle = col;
        g.font = `500 ${z}px ${uiFont()}`;
        g.textBaseline = 'alphabetic';
        const rtl = it.d !== 'l';
        g.direction = rtl ? 'rtl' : 'ltr';
        g.textAlign = 'start';
        const x = rtl ? it.x + (+it.w || 0) : it.x;
        const top = (it.y * ar) / 1000;
        txLines(it).forEach((ln, i) => g.fillText(ln, x, top + (i * 1.5 + 1.05) * z));
        continue;
      }
      const segs = Ink.segs(it, ar);
      if (it.t === 'pen' && it.tip === 'n') {
        g.fillStyle = col;
        const q = new Path2D();
        for (const qd of Ink.quads(it, ar)) {
          q.moveTo(qd[0][0], qd[0][1]);
          for (let k = 1; k < 4; k++) q.lineTo(qd[k][0], qd[k][1]);
          q.closePath();
        }
        g.fill(q);
        g.strokeStyle = col;
        g.lineWidth = (+it.w || 64) * 0.12;
        g.stroke(path2d(segs));
        continue;
      }
      if (it.t === 'pen' && it.tip === 'c') g.globalAlpha = 0.62;
      g.strokeStyle = col;
      g.lineWidth = +it.w || 28;
      g.stroke(path2d(segs));
    }
    g.restore();
  };
  /* Where the picture th sits on the page, [x, y, w, h] in fractions: the items' box and 3% around it, at least 8%
     of the page tall. */
  Ink.thumbBox = (doc) => {
    if (!doc || !doc.s || !doc.s.length) return null;
    const b = Ink.bbox(doc);
    let x0 = b[0] / UN - 0.03, x1 = b[2] / UN + 0.03, y0 = b[1] / UN - 0.03, y1 = b[3] / UN + 0.03;
    if (y1 - y0 < 0.08) {
      const m = (y0 + y1) / 2;
      y0 = m - 0.04;
      y1 = m + 0.04;
    }
    x0 = Math.max(0, x0);
    y0 = Math.max(0, y0);
    x1 = Math.min(1, x1);
    y1 = Math.min(1, y1);
    const f = (v) => Math.round(v * 10000) / 10000;
    return [f(x0), f(y0), f(x1 - x0), f(y1 - y0)];
  };
  /* A JPEG of the inked part of the page (24 KB at most), cut from the page's canvas with the ink on it; with no
     canvas, the ink alone on white. null when it cannot be made small enough. */
  Ink.thumb = (doc, canvas) => {
    const box = Ink.thumbBox(doc);
    if (!box) return null;
    try {
      const ar = arOf(doc);
      const W0 = canvas && canvas.width ? canvas.width : 900;
      const H0 = canvas && canvas.width ? canvas.height : (W0 * ar) / 1000;
      const sw = box[2] * W0, sh = box[3] * H0;
      let scale = Math.min(1.5, 520 / sw, 640 / sh);
      for (let tries = 0; tries < 4; tries++, scale *= 0.7) {
        const c = document.createElement('canvas');
        c.width = Math.max(8, rnd(sw * scale));
        c.height = Math.max(8, rnd(sh * scale));
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
        if (canvas && canvas.width) g.drawImage(canvas, box[0] * W0, box[1] * H0, sw, sh, 0, 0, c.width, c.height);
        const k = c.width / sw;
        Ink.paint(g, doc, { box: [-box[0] * W0 * k, -box[1] * H0 * k, W0 * k, H0 * k], theme: 'day' });
        for (let q = 0.62; q >= 0.3; q -= 0.12) {
          const url = c.toDataURL('image/jpeg', q);
          if (url.length <= Ink.CAP.th) {
            c.width = c.height = 0;
            return url;
          }
        }
        c.width = c.height = 0;
      }
    } catch (e) {
      console.warn('ink thumb', e);
    }
    return null;
  };

  /* ---------------- preferences and listeners ---------------- */
  const DEF = {
    tool: 'pen', tip: 'ball',
    hl: { c: 0, w: 1 }, ball: { c: 'k', w: 28 }, nib: { c: 'k', w: 64 }, pencil: { c: 'y', w: 28 },
    tx: { c: 'k', z: 300 }, sh: { f: 'ln', c: 'k', w: 28 }, er: { mode: 's', size: 120 },
    custom: [], recent: { hl: [], pen: [] }, stylus: false, finger: false, tips: {},
  };
  const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);
  let prefs = null;
  Ink.prefs = () => {
    if (prefs) return prefs;
    const v = U.store.get('inkPrefs', null) || {};
    prefs = {};
    for (const k of Object.keys(DEF)) prefs[k] = plain(DEF[k]) ? Object.assign({}, DEF[k], plain(v[k]) ? v[k] : {}) : v[k] !== undefined ? v[k] : Array.isArray(DEF[k]) ? DEF[k].slice() : DEF[k];
    for (const k of Object.keys(v)) if (!(k in prefs)) prefs[k] = v[k];
    return prefs;
  };
  const subs = new Set();
  const emit = (what) => {
    for (const fn of [...subs]) {
      try {
        fn(what);
      } catch (e) {
        console.warn('ink listener', e);
      }
    }
  };
  Ink.on = (fn) => {
    subs.add(fn);
    return () => subs.delete(fn);
  };
  Ink.set = (patch) => {
    if (!patch) return;
    const pr = Ink.prefs();
    const was = pr.tool;
    for (const [k, v] of Object.entries(patch)) pr[k] = plain(v) && plain(pr[k]) ? Object.assign({}, pr[k], v) : plain(v) ? Object.assign({}, v) : v;
    U.store.set('inkPrefs', pr);
    if (pr.tool !== was && on) useTool(); // usage.js: another tool taken up
    if (pr.tool !== was) switchTool(was, pr.tool);
    rootAttrs();
    emit('tool');
  };
  const TIP = { ball: undefined, nib: 'n', pencil: 'c' };
  /* What the tool that is on draws with. The highlighter's w is the multiple of the page's line height (Ink.W.hlK);
     the pen's is in units of the page's width (out of 10000). */
  Ink.style = () => {
    const pr = Ink.prefs();
    const t = pr.tool;
    if (t === 'hl') return { t: 'hl', c: pr.hl.c, w: pr.hl.w };
    if (t === 'pen') {
      const tip = TIP.hasOwnProperty(pr.tip) ? pr.tip : 'ball';
      const o = pr[tip] || pr.ball;
      return { t: 'pen', c: o.c, w: o.w, tip };
    }
    if (t === 'er') return { t: 'er', w: pr.er.size, mode: pr.er.mode };
    if (t === 'tx') return { t: 'tx', c: pr.tx.c, w: pr.tx.z, z: pr.tx.z };
    if (t === 'sh') return { t: 'sh', c: pr.sh.c, w: pr.sh.w, f: pr.sh.f };
    return { t };
  };
  const addRecent = (which, c) => {
    const pr = Ink.prefs();
    const r = (pr.recent && pr.recent[which]) || [];
    if (r[0] === c) return;
    const next = [c, ...r.filter((x) => x !== c)].slice(0, 4);
    pr.recent = Object.assign({}, pr.recent, { [which]: next });
    U.store.set('inkPrefs', pr);
  };

  /* ---------------- documents ---------------- */
  let ctx = null; // the reader's, while a book is open (Ink.attach)
  let on = false; // the pen is on
  const edits = new Map(); // key → the editing copy (unsaved, or saved from here in the last 5 s)
  const dirty = new Set();
  const savedAt = new Map();
  const vers = new Map(); // key → a counter: the page's layers are rebuilt when it moves
  let saveT = 0;
  const bump = (key) => vers.set(key, (vers.get(key) || 0) + 1);
  Ink.key = (a, b) => (a && typeof a === 'object' && 'key' in a ? onKey(a) : `${a}~${b}`);
  Ink.path = (b, p) => `data/users/${S.me}/my/ink/${Ink.key(b, p)}`;
  /* Ink that could not be written (offline): kept on this device per circle and member (inkOut:<circle>:<me>), and
     sent when the connection is back. A page of a circle book goes out while its circle is open; one of a book of my own
     waits in the box of the circle the book lives in, and goes out from any (notes73 r8). */
  const circleId = () => (A.P && A.P.circle && A.P.circle() && A.P.circle().id) || '';
  const OLD_OBX = () => 'inkOut:' + (S.me || ''); // before 2026-11-29: one per member
  const boxOf = (cid) => (cid && S.me ? `inkOut:${cid}:${S.me}` : '');
  const OBX = () => boxOf(circleId());
  const bookOf = (key) => key.slice(0, key.lastIndexOf('~'));
  const homeOf = (key) => (D.isPrivate(bookOf(key)) && A.P && A.P.homeOf ? A.P.homeOf(bookOf(key)) : circleId());
  const elsewhere = () => (A.P && A.P.circleIds ? A.P.circleIds().slice(1) : []);
  // the old box, read once: what waited there goes to the circle open now (where it would have gone before)
  const fromOld = () => {
    const old = S.me ? U.store.get(OLD_OBX(), null) : null;
    if (!old || !OBX()) return;
    const o = U.store.get(OBX(), null) || {};
    for (const k of Object.keys(old)) if (old[k] && !o[k]) o[k] = old[k];
    U.store.set(OBX(), o);
    U.store.del(OLD_OBX());
  };
  // what waits that is mine to draw here: the open circle's box, and my own books' pages from the others
  const outbox = () => {
    fromOld();
    let o = (OBX() && U.store.get(OBX(), null)) || {};
    for (const c of elsewhere()) {
      const x = U.store.get(boxOf(c), null);
      if (x) for (const k of Object.keys(x)) if (homeOf(k) === c && D.isPrivate(bookOf(k))) o = Object.assign({}, o, { [k]: x[k] });
    }
    return o;
  };
  const outboxSet = (key, doc) => {
    if (!OBX()) {
      // no circle known yet (should not happen while drawing): keep it in the old box, it moves on the next read
      const old = (S.me && U.store.get(OLD_OBX(), null)) || {};
      if (doc) old[key] = doc;
      else delete old[key];
      if (S.me) U.store.set(OLD_OBX(), old);
      return;
    }
    fromOld();
    const box = boxOf(homeOf(key));
    const o = U.store.get(box, null) || {};
    if (doc) o[key] = doc;
    else delete o[key];
    U.store.set(box, o);
  };
  // A pending save must not recreate a private book's ink after the book is gone.
  Ink.dropBook = (id) => {
    fromOld();
    for (const box of [OBX(), ...elsewhere().map(boxOf)]) {
      const o = (box && U.store.get(box, null)) || {};
      const keys = Object.keys(o).filter((k) => k.startsWith(id + '~'));
      for (const k of keys) delete o[k];
      if (keys.length) U.store.set(box, o);
    }
    for (const key of [...edits.keys()]) {
      if (!key.startsWith(id + '~')) continue;
      edits.delete(key);
      dirty.delete(key);
      savedAt.delete(key);
    }
  };
  Ink._obx = () => OBX(); // for the tests
  Ink.get = (b, p) => {
    const key = Ink.key(b, p);
    if (edits.has(key)) return edits.get(key);
    const d = S.myInk && S.myInk.get(key);
    return d && Array.isArray(d.s) ? d : null;
  };

  /* ---------------- «خط إيدي يبان للحلقة»: a page shared with the circle ----------------
     My private page doc carries sh: 1 when the page is shared (sh: 0 = made private by hand; no sh = from before
     2026-12-01, private until the one-time step below). While sh is on, every write of the page also writes its copy
     in the circle's col 'ink' (id <me>~<book>~<page>, the body without sh); it is deleted when sh goes off, when the
     page is emptied and when the page is deleted. Never for a private book (my-…). Guard: 20261201000000_ink_guard.sql. */
  Ink.shareable = (b) => !!b && !D.isPrivate(b) && !!D.book(b);
  /* my page as it stands: the editing copy while it is newer (unsaved, waiting, or saved from here in the last 5 s,
     as Ink.sync keeps it), else the server's */
  const curDoc = (key) => {
    const e = edits.get(key);
    const m = S.myInk && S.myInk.get(key);
    if (e && (!m || dirty.has(key) || Date.now() - (savedAt.get(key) || 0) < 5000 || outbox()[key])) return e;
    return m || null;
  };
  const mineOf = (b, p) => curDoc(Ink.key(b, p));
  Ink.isShared = (b, p) => {
    const d = mineOf(b, p);
    return !!(d && d.sh);
  };
  Ink.sharePref = () => U.store.get('inkShare', true) !== false;
  Ink.setSharePref = (v) => {
    U.store.set('inkShare', !!v);
    emit('share');
  };
  Ink.shareCount = (b) => Ink.pagesOf(b).filter((d) => d.sh).length;
  const copyId = (key) => `${S.me}~${key}`;
  const copyPath = (key) => `ink/${copyId(key)}`;
  const copies = new Set(); // copies written from here (before the circle's snapshot brings them back)
  /* The circle's copy follows the private body: written while it is shared and has ink, else deleted if there is one.
     `hand`: «للحلقة» chosen by hand: stamped with the time it was chosen (`_shAt`, or now), so it lands over the copy
     «ليا بس» took down before it, never over one taken down after it; the server keeps the newer of two (notes67 bug
     climb r3, r4: the time it was published at let a share that waited beat a later «ليا بس» from another device). */
  function mirror(key, body, hand) {
    const id = copyId(key);
    if (body && body.sh && body.s && body.s.length && Ink.shareable(body.b)) {
      const t = typeof hand === 'string' ? hand : U.nowIso();
      const at = hand ? (body.at && body.at > t ? body.at : t) : body.at;
      const c = { b: body.b, page: body.page, by: S.me, at, v: 1, ar: body.ar, s: body.s };
      if (body.th) {
        c.th = body.th;
        c.thb = body.thb;
      }
      copies.add(id);
      return D.set(copyPath(key), c);
    }
    if (copies.has(id) || (S.ink && S.ink.has(id))) {
      copies.delete(id);
      // made «ليا بس» by hand: taken down as of now, so a newer copy another phone wrote meanwhile goes too
      // (the server keeps the newer of two writes; notes67 bug climb)
      return D.del(copyPath(key), body.sh === 0 && body.s && body.s.length ? U.nowIso() : body.at);
    }
    return Promise.resolve();
  }
  /* Several of my pages to «للحلقة» (on) or «ليا بس» (off) at once: not an undo step, saved now. */
  function setMany(keys, v) {
    let n = 0;
    for (const key of keys) {
      const d = curDoc(key);
      if (!d || !Array.isArray(d.s) || !Ink.shareable(d.b)) continue;
      const doc = Object.assign({}, d, { sh: v ? 1 : 0 });
      delete doc.id;
      doc._sh = 1; // a choice by hand: also put on the page as the server has it (flush; notes67 bug climb r2)
      doc._shAt = U.nowIso(); // when it was chosen: the circle's copy carries this time (mirror; notes67 bug climb r4)
      edits.set(key, doc);
      dirty.add(key);
      n++;
    }
    if (n) {
      Ink.flush();
      emit('doc');
    }
    return n;
  }
  /** My page b/p to the circle (on) or to me only (off). False on a private book. */
  Ink.setShared = (b, p, v) => {
    if (!Ink.shareable(b) || !(p >= 1)) return false;
    const key = Ink.key(b, p);
    if (!mineOf(b, p)) {
      // no ink on this page yet: an empty editing copy keeps the choice for when it gets some (nothing is written)
      edits.set(key, { b, page: p, by: S.me, at: U.nowIso(), v: 1, ar: pageAr(p), s: [], sh: v ? 1 : 0 });
      emit('doc');
      return true;
    }
    setMany([key], v);
    return true;
  };

  /* Ink from before goes to the circle too (owner, 2026-12-01): once on each phone, per circle and member, after my
     ink has loaded, every page of mine on a circle book with ink and no sh at all gets sh: 1 (through the normal
     save, so the outbox covers a lost connection). The pages moved wait in inkShareAsk:<circle>:<me> until the
     member is told once (ink-ui.js UI.askOld: «تمام» / «خلّيه ليا بس»). A page made private by hand (sh: 0) is never
     touched. It waits for the first refresh from the server (D.fresh): setMany writes each whole page from what this
     phone holds, and a cached copy could put back strokes from before what I drew on another device. Returns the
     keys moved, or null when it did not run (not ready, or done already). */
  const MIG = () => (circleId() && S.me ? `inkShareMig:${circleId()}:${S.me}` : '');
  const ASK = () => (circleId() && S.me ? `inkShareAsk:${circleId()}:${S.me}` : '');
  Ink.shareOld = () => {
    const k = MIG();
    if (!k || U.store.get(k, null)) return null;
    if (!S.me || !S.db || !D.canWrite() || navigator.onLine === false) return null;
    if (!['myInk', 'books', 'myBooks'].every((x) => S.loaded && S.loaded[x]) || !D.fresh()) return null;
    const keys = [];
    if (S.myInk) for (const [key, d] of S.myInk) {
      if (!d || !Array.isArray(d.s) || !d.s.length || 'sh' in d || !Ink.shareable(d.b)) continue;
      const e = curDoc(key);
      if (e && 'sh' in e) continue; // changed here meanwhile and not back yet
      keys.push(key);
    }
    U.store.set(k, U.nowIso());
    if (keys.length) {
      setMany(keys, true);
      U.store.set(ASK(), keys);
      if (A.InkUI && A.InkUI.askOld) A.InkUI.askOld();
    }
    return keys;
  };
  /** The pages the one-time step moved and the member has not answered about yet ([] when none). */
  Ink.oldAsk = () => (ASK() && U.store.get(ASK(), null)) || [];
  /** The member's answer: keep (true: «تمام») or put exactly those pages back to «ليا بس» (false). */
  Ink.oldAnswer = (keep) => {
    const keys = Ink.oldAsk();
    if (ASK()) U.store.del(ASK());
    if (keep || !keys.length) return 0;
    // only the pages still shared (one turned off by hand meanwhile stays as it is)
    return setMany(keys.filter((key) => {
      const d = curDoc(key);
      return d && d.sh;
    }), false);
  };
  let migT = 0;
  let migDone = ''; // the step's key once it is known to be done (no store read on every change after that)
  D.onChange(() => {
    const k = MIG();
    if (!k || k === migDone) return;
    if (U.store.get(k, null)) return void (migDone = k);
    clearTimeout(migT);
    migT = setTimeout(() => Ink.shareOld(), 800);
  });
  window.addEventListener('online', () => setTimeout(() => Ink.shareOld(), 1500));
  Ink.pagesOf = (b) => {
    const out = new Map();
    if (S.myInk) for (const [k, d] of S.myInk) if (d && d.b === b && Array.isArray(d.s)) out.set(k, d);
    // waiting on this device (not sent yet, e.g. drawn offline before a reload): newer than the saved copy
    for (const [k, d] of Object.entries(outbox())) if (d && d.b === b && Array.isArray(d.s)) out.set(k, d);
    for (const [k, d] of edits) if (d.b === b) out.set(k, d);
    return [...out.values()].filter((d) => d.s && d.s.length).sort((x, y) => x.page - y.page);
  };
  Ink.spans = (b, add) => {
    for (const d of Ink.pagesOf(b)) {
      const bb = Ink.bbox(d);
      add(d.page, Math.max(0, bb[1] / UN), Math.min(1, bb[3] / UN));
    }
  };
  const pageAr = (p) => {
    try {
      const [w, h] = ctx ? ctx.size(p) : [1, 1.414];
      return w > 0 && h > 0 ? rnd((h / w) * 1000) : 1414;
    } catch (e) {
      return 1414;
    }
  };
  const bytesOf = (items) => JSON.stringify(items).length;
  /* A page's editing copy changed: repaint it, save soon. It keeps the page's «للحلقة» mark (sh); a page that had no
     document takes the default for new pages (only in a circle book). */
  function put(b, p, items, base, ar) {
    const key = Ink.key(b, p);
    const doc = { b, page: p, by: S.me, at: U.nowIso(), v: 1, ar: (base && base.ar) || ar || pageAr(p), s: items };
    if (base && 'sh' in base) doc.sh = base.sh;
    else if (!base && Ink.shareable(b)) doc.sh = Ink.sharePref() ? 1 : 0;
    edits.set(key, doc);
    dirty.add(key);
    bump(key);
    Ink.lastPage = p;
    if (ctx && ctx.bookId === b) repaint(p);
    clearTimeout(saveT);
    saveT = setTimeout(() => Ink.flush(), 1200);
    emit('doc');
  }
  /* Take ids out, then put records back at their places (ascending). Used by apply, undo and redo. */
  function raw(b, p, outIds, inRecs) {
    const base = Ink.get(b, p);
    const out = new Set(outIds);
    const items = ((base && base.s) || []).filter((it) => !out.has(it.i));
    for (const r of [...inRecs].sort((x, y) => x.at - y.at)) items.splice(Math.min(r.at, items.length), 0, r.it);
    put(b, p, items, base);
    if (sel && sel.p === p && sel.ids.some((id) => out.has(id) && !inRecs.some((r) => r.it.i === id))) Ink.select(null);
  }
  /* The only way to change ink: one undo step, a repaint, a delayed save. rm: ids; add: items (an item with the id
     of one taken out takes its place, so a move keeps the drawing order). false: a cap stopped it. o.ar: the page's
     shape for a page with no ink yet (else the open book's); o.step === false: no undo step (a change that comes
     after its reader session ended; notes67 bug climb r2). */
  Ink.apply = (b, p, o = {}) => {
    if (!b || !(p >= 1)) return false;
    const base = Ink.get(b, p);
    const cur = (base && base.s) || [];
    const rmIds = new Set(o.rm || []);
    const rm = [];
    cur.forEach((it, at) => rmIds.has(it.i) && rm.push({ it, at }));
    const keep = cur.filter((it) => !rmIds.has(it.i));
    const taken = new Set(keep.map((it) => it.i));
    // an item added with the id of one taken out takes its place (a move keeps the drawing order); new ones go on top
    const back = new Map();
    const fresh = [];
    for (const it0 of o.add || []) {
      const it = Object.assign({}, it0);
      if (it.i && rmIds.has(it.i) && !back.has(it.i)) {
        back.set(it.i, it);
        taken.add(it.i);
      } else fresh.push(it);
    }
    const final = [];
    for (const x of cur) {
      if (!rmIds.has(x.i)) final.push(x);
      else if (back.has(x.i)) final.push(back.get(x.i));
    }
    for (const it of fresh) {
      if (!it.i || taken.has(it.i)) it.i = newId(taken);
      else taken.add(it.i);
      final.push(it);
    }
    if (!rm.length && final.length === cur.length) return false;
    const grows = final.length > cur.length || bytesOf(final) > bytesOf(cur);
    if (grows && (final.length > Ink.CAP.items || bytesOf(final) > Ink.CAP.bytes)) {
      U.toast(U.esc(L('الصفحة دي اتملت خط — امسح حاجة عشان تكمل', 'This page is full of ink — erase something to go on', 'امتلأت هذه الصفحة بالخط — امسح شيئًا لتكمل')), 'warn');
      return false;
    }
    const addIds = new Set(final.filter((it) => !cur.includes(it)).map((it) => it.i));
    const add = [];
    final.forEach((it, at) => addIds.has(it.i) && add.push({ it, at }));
    put(b, p, final, base, o.ar);
    if (o.step === false) return true;
    undo.push({ b, p, label: o.label || '', rm, add, at: Date.now() });
    if (undo.length > Ink.CAP.steps) undo.shift();
    redo.length = 0;
    emit('stack');
    return true;
  };

  /* ---------------- saving ---------------- */
  /* The write waits 1.2 s after the last change, and goes at once on «تم», on leaving the page, when the app goes to
     the background and when the book closes. The whole document is written; an empty one is deleted. Offline, it
     waits on this device (inkOut:<circle>:<me>) and goes when the connection is back. */
  Ink.flush = () => {
    clearTimeout(saveT);
    const jobs = [];
    for (const key of [...dirty]) {
      const doc = edits.get(key);
      dirty.delete(key);
      if (!doc) continue;
      const at = typeof doc.at === 'number' ? new Date(doc.at).toISOString() : doc.at || U.nowIso(); // a number waited from before 2026-11-29
      const body = { b: doc.b, page: doc.page, by: S.me, at, v: 1, ar: doc.ar, s: doc.s };
      if ('sh' in doc) body.sh = doc.sh ? 1 : 0;
      if (body.s.length && ctx && ctx.bookId === doc.b) {
        // the picture, only when the page is drawn; never left stale
        const cv = ctx.canvas(doc.page);
        const th = cv && cv.width ? Ink.thumb(body, cv) : null;
        if (th) {
          body.th = th;
          body.thb = Ink.thumbBox(body);
        }
        doc.th = body.th;
        doc.thb = body.thb;
      } else if (body.s.length && doc.th) {
        body.th = doc.th;
        body.thb = doc.thb;
      }
      const path = `data/users/${S.me}/my/ink/${key}`;
      // «للحلقة / ليا بس» chosen by hand and not saved yet (here, or still waiting on this device under a newer stroke)
      const shHand = 'sh' in body && !!(doc._sh || (outbox()[key] || {})._sh);
      // the time it was chosen, kept while it waits (notes67 bug climb r4)
      const shAt = shHand ? doc._shAt || (outbox()[key] || {})._shAt || U.nowIso() : null;
      savedAt.set(key, Date.now());
      // kept on this device first (notes67 bug climb): a request cut off by closing the app never loses the strokes;
      // `_rv` names this version, so an older answer never clears a newer one waiting here (never sent: `body`
      // is built field by field above)
      const rv = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      outboxSet(key, Object.assign({ _rv: rv }, shHand ? { _sh: 1, _shAt: shAt } : {}, body));
      if (!D.canWrite() || navigator.onLine === false || (!body.s.length && !S.loaded?.myInk)) continue;
      // the server keeps the newer of two whole pages, so a page older than the one another phone saved meanwhile
      // never lands; the choice by hand then goes on that newer page by itself (merged, its strokes and time kept),
      // else the next stroke would take the other phone's «للحلقة» back (notes67 bug climb r2)
      const shOn = () => D.update(path, { sh: body.sh }).catch((e) => {
        if (!(e && e.code === 'invalid_argument')) throw e; // the page is gone meanwhile: nothing to mark
      });
      const go = body.s.length ? D.set(path, body).then(() => shHand && shOn()) : S.myInk && S.myInk.has(key) ? D.del(path, at) : Promise.resolve();
      // the circle's copy goes with it (written while shared, else taken down); a lost connection sends both again
      // later, a refusal (the guard) only leaves the copy as it was
      // shared by hand: the copy is the page as the server has it once `go` landed (a page another phone drew on
      // meanwhile keeps its newer strokes there; this phone's older body would be published; notes67 bug climb r3).
      // No page there, or an empty one: another phone erased it meanwhile, and nothing is published (the erase took
      // the copy down; this phone's older strokes would come back; notes67 bug climb r4)
      const pub = shHand && body.sh && body.s.length
        ? go.then(async () => {
          const snap = await S.db.doc(path).get();
          const d = snap && snap.exists ? snap.data() : null;
          if (!(d && Array.isArray(d.s) && d.s.length)) return;
          return mirror(key, Object.assign({}, d, { sh: 1 }), shAt);
        })
        : mirror(key, body, shAt);
      const cp = pub.catch((e) => {
        console.warn('ink share', e);
        if (!(e && e.code === 'invalid_argument')) throw e;
      });
      jobs.push(
        Promise.all([go, cp]).then(
          () => {
            if ((outbox()[key] || {})._rv === rv) outboxSet(key, null); // a newer version waits: it stays
            delete doc._sh;
            delete doc._shAt;
            savedAt.set(key, Date.now());
            setTimeout(() => Ink.sync(true), 5200);
          },
          (e) => console.warn('ink save', e), // it waits on this device already (above)
        ),
      );
    }
    return Promise.all(jobs);
  };
  /* A page waiting for a copy of a book that isn't the one shown (kept in two circles, platform.js): to that copy, as it
     is; the server keeps the newer of two. */
  let othering = false;
  async function sendOther() {
    if (othering || !A.P || !A.P.elseFresh || !A.P.elseFresh() || !D.canWrite() || navigator.onLine === false) return;
    othering = true;
    try {
      for (const c of A.P.circleIds()) for (const [key, d] of Object.entries(U.store.get(boxOf(c), null) || {})) {
        if (!d || !D.isPrivate(d.b) || homeOf(key) === c) continue;
        const ref = A.P.docIn(Ink.path(d.b, d.page), c);
        await (d.s && d.s.length ? ref.set({ b: d.b, page: d.page, by: S.me, at: d.at, v: 1, ar: d.ar, s: d.s, ...(d.th ? { th: d.th, thb: d.thb } : {}) }) : ref.delete(d.at));
        const o = U.store.get(boxOf(c), null) || {};
        if (o[key] && o[key]._rv === d._rv) {
          delete o[key];
          U.store.set(boxOf(c), o);
        }
      }
    } catch (e) {
      console.warn('ink save', e); // it waits
    }
    othering = false;
  }
  /* Ink waiting on this device goes out (on open, when the connection comes back, every 30 s). */
  function sendOutbox() {
    if (!S.loaded?.myInk) return; // an empty page may still need to delete the server's copy
    sendOther();
    const o = outbox();
    const keys = Object.keys(o);
    if (!keys.length || !S.me || !S.db || !D.canWrite() || navigator.onLine === false) return;
    for (const key of keys) {
      const body = o[key];
      if (!body || !body.b) continue;
      if (!edits.has(key)) edits.set(key, Object.assign({}, body));
      dirty.add(key);
    }
    Ink.flush();
  }
  window.addEventListener('online', () => sendOutbox());
  window.addEventListener('naqra:mine', () => sendOutbox()); // my other circles were read (platform.js)
  setInterval(() => sendOutbox(), 30000);
  /* Before signing out: what is being drawn and what waits goes now (auth.js asks if some is still left). */
  Ink.sendNow = () => (sendOutbox(), Ink.flush());
  /* S.myInk changed (another device, or my own write coming back). A page with unsaved edits, or written from here
     in the last 5 s, keeps its editing copy; otherwise the server's document wins. */
  let seen = null; // key → the S.myInk doc last painted
  let seenRef = null;
  Ink.sync = (force) => {
    if (!force && S.myInk === seenRef) return;
    seenRef = S.myInk;
    const changed = new Set();
    for (const [key, d] of edits) {
      if (dirty.has(key) || Date.now() - (savedAt.get(key) || 0) < 5000) continue;
      if (outbox()[key]) continue;
      edits.delete(key);
      changed.add(key);
      void d;
    }
    const now = new Map();
    if (S.myInk) for (const [k, d] of S.myInk) now.set(k, d);
    if (seen) {
      for (const [k, d] of now) if (seen.get(k) !== d && !edits.has(k)) changed.add(k);
      for (const k of seen.keys()) if (!now.has(k) && !edits.has(k)) changed.add(k);
    }
    seen = now;
    if (!changed.size) return;
    for (const k of changed) bump(k);
    if (ctx) for (const k of changed) {
      const i = k.lastIndexOf('~');
      if (k.slice(0, i) === ctx.bookId) repaint(+k.slice(i + 1));
    }
    emit('doc');
  };
  let inkReady = false;
  D.onChange(() => {
    if (S.loaded?.myInk && !inkReady) sendOutbox();
    inkReady = !!S.loaded?.myInk;
    Ink.sync();
  });

  /* ---------------- undo, redo, history ---------------- */
  const undo = [];
  const redo = [];
  Ink.canUndo = () => undo.length > 0;
  Ink.canRedo = () => redo.length > 0;
  const onScreen = (p) => {
    if (!ctx) return true;
    const el = ctx.pagesEl.querySelector(`.pg[data-p="${p}"]`);
    if (!el) return false;
    const r = el.getBoundingClientRect(), s = ctx.sc.getBoundingClientRect();
    return r.bottom > s.top + 40 && r.top < s.bottom - 40 && r.right > s.left && r.left < s.right;
  };
  const seek = (p, redoing) => {
    if (onScreen(p)) return;
    ctx.goTo(p);
    U.toast(U.esc(redoing ? L(`عملناها تاني في ص ${L.num(p)}`, `Redone on p. ${p}`, `أعدناها في ص ${L.num(p)}`) : L(`رجّعنا آخر حاجة في ص ${L.num(p)}`, `Undid the last change on p. ${p}`, `تراجعنا عن آخر تغيير في ص ${L.num(p)}`)));
  };
  Ink.undo = () => {
    const s = undo.pop();
    if (!s) return;
    if (ctx) seek(s.p, false);
    raw(s.b, s.p, s.add.map((r) => r.it.i), s.rm);
    redo.push(s);
    emit('stack');
  };
  Ink.redo = () => {
    const s = redo.pop();
    if (!s) return;
    if (ctx) seek(s.p, true);
    raw(s.b, s.p, s.rm.map((r) => r.it.i), s.add);
    undo.push(s);
    emit('stack');
  };
  /* History, newest first; n is the step's place in the stack (undoTo(n) undoes back to and including it). */
  Ink.steps = () => undo.map((s, n) => ({ n, label: s.label, p: s.p, at: s.at })).reverse();
  Ink.undoTo = (n) => {
    while (undo.length > Math.max(0, n)) Ink.undo();
  };

  /* ---------------- the layers on the page ---------------- */
  const layers = new Map(); // page → { hl, pen, ver, ar }
  function mkLayer(cls) {
    const el = document.createElementNS(NS, 'svg');
    el.setAttribute('class', 'ink-l ' + cls);
    el.setAttribute('preserveAspectRatio', 'none');
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('focusable', 'false');
    return el;
  }
  /* One item as SVG (true units). */
  function svgOf(it, ar) {
    const id = esc(it.i || '');
    const col = cssCol(it.c);
    if (it.t === 'tx') {
      const z = +it.z || 300;
      const rtl = it.d !== 'l';
      const x = r1(rtl ? it.x + (+it.w || 0) : it.x);
      const top = (it.y * ar) / 1000;
      const ts = txLines(it).map((ln, i) => `<tspan x="${x}" y="${r1(top + (i * 1.5 + 1.05) * z)}">${esc(ln)}</tspan>`).join('');
      return `<text data-i="${id}" class="ink-tx" style="fill:${col};font-size:${z}px" direction="${rtl ? 'rtl' : 'ltr'}">${ts}</text>`;
    }
    const d = pathD(Ink.segs(it, ar));
    if (it.t === 'pen' && it.tip === 'n') return `<g data-i="${id}" style="fill:${col};stroke:${col}"><path d="${quadD(Ink.quads(it, ar))}" stroke="none"/><path d="${d}" fill="none" stroke-width="${r1((+it.w || 64) * 0.12)}"/></g>`;
    const op = it.t === 'pen' && it.tip === 'c' ? ' opacity="0.62"' : '';
    return `<path data-i="${id}" d="${d}" style="stroke:${col}" stroke-width="${+it.w || 28}"${op}/>`;
  }
  function build(p) {
    const doc = Ink.get(ctx.bookId, p);
    let c = layers.get(p);
    if (!c) {
      c = { hl: mkLayer('ink-hl'), pen: mkLayer('ink-pen') };
      layers.set(p, c);
    }
    const ar = doc ? arOf(doc) : pageAr(p);
    const vb = `0 0 ${UN} ${10 * ar}`;
    c.hl.setAttribute('viewBox', vb);
    c.pen.setAttribute('viewBox', vb);
    const items = (doc && doc.s) || [];
    c.hl.innerHTML = items.filter((it) => it.t === 'hl').map((it) => svgOf(it, ar)).join('');
    c.pen.innerHTML = items.filter((it) => it.t !== 'hl').map((it) => svgOf(it, ar)).join('');
    c.ver = vers.get(Ink.key(ctx.bookId, p)) || 0;
    c.ar = ar;
    c.n = items.length;
    return c;
  }
  const ovOf = (p) => ctx && ctx.pagesEl.querySelector(`.pg-ov[data-p="${p}"]`);
  function place(p, ov, force) {
    let c = layers.get(p);
    if (!c || c.ver !== (vers.get(Ink.key(ctx.bookId, p)) || 0)) c = build(p);
    const show = on || (A.R.showsInk ? A.R.showsInk() : true);
    if (!show || (!c.n && !on && !force)) {
      c.hl.remove();
      c.pen.remove();
    } else {
      if (ov.firstChild !== c.hl) ov.insertBefore(c.hl, ov.firstChild);
      if (c.hl.nextSibling !== c.pen) ov.insertBefore(c.pen, c.hl.nextSibling);
    }
    deco(p, ov.parentNode);
    return c;
  }
  function deco(p, pgEl) {
    if (!pgEl) return;
    for (const def of tools.values()) if (def.deco) {
      try {
        def.deco(p, pgEl);
      } catch (e) {
        console.warn('ink deco', e);
      }
    }
  }
  Ink.mount = (p, ov) => {
    if (!ctx || !ov) return;
    try {
      place(p, ov);
    } catch (e) {
      console.warn('ink mount', e);
    }
  };
  function repaint(p) {
    if (!ctx) return;
    build(p);
    const ov = ovOf(p);
    if (ov) place(p, ov);
  }
  /* A path in a page's layer for a tool's own live drawing ('hl' or 'pen'); the tool removes it. */
  Ink.live = (p, layer) => {
    const ov = ovOf(p);
    if (!ov) return null;
    const c = place(p, ov, true);
    const el = document.createElementNS(NS, 'path');
    el.setAttribute('class', 'ink-live');
    (layer === 'hl' ? c.hl : c.pen).appendChild(el);
    return el;
  };
  const elsOf = (p, id) => {
    const c = layers.get(p);
    return c ? [...c.hl.querySelectorAll(`[data-i="${CSS.escape(id)}"]`), ...c.pen.querySelectorAll(`[data-i="${CSS.escape(id)}"]`)] : [];
  };

  /* ---------------- selection ---------------- */
  let sel = null;
  Ink.sel = () => (sel ? { p: sel.p, ids: sel.ids.slice() } : null);
  Ink.select = (p, ids) => {
    const was = sel;
    sel = p != null && ids && ids.length ? { p, ids: [...ids] } : null;
    if (!was && !sel) return;
    if (ctx) {
      const pages = new Set([was && was.p, sel && sel.p].filter(Boolean));
      for (const q of pages) {
        const ov = ovOf(q);
        if (ov) deco(q, ov.parentNode);
      }
    }
    emit('sel');
  };

  /* ---------------- tools ---------------- */
  const tools = new Map();
  Ink.tool = (name, def) => {
    if (!name || !def) return;
    tools.set(name, def);
    if (on && Ink.prefs().tool === name) rootAttrs();
  };
  /* The tool that is on. The eraser «حتّة منه» (er.mode 'p') is ink-tools.js's 'erp' when it is there. */
  const activeName = () => {
    const pr = Ink.prefs();
    if (pr.tool === 'er' && pr.er && pr.er.mode === 'p' && tools.has('erp')) return 'erp';
    return tools.has(pr.tool) ? pr.tool : 'pen';
  };
  const activeDef = () => tools.get(activeName());
  /* The usage counter (usage.js): one key per tool (the precise eraser counts as the eraser; never a colour). */
  const USE_TOOL = { hl: 'ink.hl', pen: 'ink.pen', er: 'ink.er', erp: 'ink.er', las: 'ink.las', tx: 'ink.tx', sh: 'ink.sh' };
  function useTool() {
    const k = USE_TOOL[activeName()];
    if (k && A.Use) A.Use.hit(k);
  }
  Ink.useUndo = () => A.Use && A.Use.hit('ink.undo'); // undo or redo by hand (ink-ui.js, the keys below)
  function switchTool(from, to) {
    if (!on) return;
    const a = tools.get(from), b = tools.get(to);
    if (a && a !== b && a.leave) a.leave();
    if (b && a !== b && b.enter) b.enter();
  }
  function rootAttrs() {
    if (!ctx || !ctx.root) return;
    const rd = ctx.root;
    if (!on) {
      delete rd.dataset.inkTool;
      delete rd.dataset.inkTouch;
      delete rd.dataset.inkSty;
      return;
    }
    const def = activeDef();
    rd.dataset.inkTool = activeName();
    rd.dataset.inkTouch = (def && def.touch) || 'none';
    if (sty()) rd.dataset.inkSty = '1';
    else delete rd.dataset.inkSty;
  }

  /* Lines of words on a page: their median height in true units (a scanned page: a fixed share of the page). */
  const medLH = (p, ar) => {
    const ls = ctx && ctx.linesNow(p);
    const hs = Array.isArray(ls) ? ls.map((l) => l.b - l.t).filter((h) => h > 0.004).sort((a, b) => a - b) : [];
    return (hs.length ? hs[hs.length >> 1] : 0.022) * 10 * ar;
  };
  const lineAtY = (p, yf, slack = 0.25) => {
    const ls = ctx && ctx.linesNow(p);
    if (!Array.isArray(ls) || !ls.length) return null;
    let best = null;
    for (const l of ls) {
      const h = l.b - l.t;
      if (h <= 0) continue;
      if (yf >= l.t - h * slack && yf <= l.b + h * slack) {
        const d = Math.abs(yf - (l.t + l.b) / 2);
        if (!best || d < best.d) best = { l, d };
      }
    }
    return best && best.l;
  };
  /* A highlighter swipe that stays inside one line of words: the band on that line. */
  function bandOf(p, pts, ar) {
    const n = pts.length >> 1;
    if (n < 2) return null;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      x0 = Math.min(x0, pts[2 * i]);
      x1 = Math.max(x1, pts[2 * i]);
      y0 = Math.min(y0, pts[2 * i + 1]);
      y1 = Math.max(y1, pts[2 * i + 1]);
    }
    const l = lineAtY(p, (y0 + y1) / 2 / UN, 0.1);
    if (!l) return null;
    const h = l.b - l.t;
    // the whole swipe within the line (a little slack), and longer than it is tall
    if (y0 / UN < l.t - h * 0.45 || y1 / UN > l.b + h * 0.45) return null;
    const wTrue = x1 - x0, hTrue = (h * 10 * ar);
    if (wTrue < hTrue * 1.5) return null;
    const a = Math.max(x0, l.x0 * UN - hTrue * 0.2), b = Math.min(x1, l.x1 * UN + hTrue * 0.2);
    if (b - a < hTrue) return null;
    const y = rnd(((l.t + l.b) / 2) * UN);
    return { p: [rnd(a), y, rnd(b), y], w: rnd(hTrue * 10) / 10 };
  }
  /* «خط مستقيم» (round 45, the highlighter's default; «حر» = free hand, bandOf and the hold only): a roughly level
     swipe becomes a straight level band, however it wobbled.
     Roughly level = from its first point to its last within LEVEL_DEG of level, at least LEVEL_WH times as wide as
     it is tall, the ends at least LEVEL_CHORD of its width apart, and longer than 1.5 lines of words (a dab stays a
     dab). A swipe across and back (the ends close) counts when it is under LEVEL_BACK of a line tall: a ring round
     a word is taller and stays as drawn. A stroke with more than LEVEL_OFF of its length on other lines of words
     (a zigzag over two or three lines; with no lines found: more than LEVEL_FAR of a line from its median y) stays
     as drawn too: a hook at one end is a small share. The band's height is the stroke's
     median y, so a wobble or a hook at one end can't pull it onto the line above. A line of words within half its
     height of that y: the band on that line, as bandOf; none (a scan with no lines found, the margin): a level band
     at that y with the stroke's own width, from its start to its end. */
  const LEVEL_DEG = 15, LEVEL_WH = 1.5, LEVEL_CHORD = 0.6, LEVEL_SLACK = 0.5, LEVEL_BACK = 0.8, LEVEL_OFF = 0.3, LEVEL_FAR = 0.7;
  function levelBand(p, pts, ar, w) {
    const n = pts.length >> 1;
    if (n < 2) return null;
    const k = ar / 1000;
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const ys = [];
    for (let i = 0; i < n; i++) {
      const x = pts[2 * i], y = pts[2 * i + 1];
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      ys.push(y);
    }
    const wT = x1 - x0, hT = (y1 - y0) * k;
    const dx = pts[2 * n - 2] - pts[0], dy = (pts[2 * n - 1] - pts[1]) * k;
    const lh = medLH(p, ar);
    if (wT < lh * 1.5) return null;
    const chord = Math.abs(dx) >= wT * LEVEL_CHORD;
    if (chord) {
      const ang = Math.abs((Math.atan2(dy, dx) * 180) / Math.PI);
      if (Math.min(ang, 180 - ang) > LEVEL_DEG || wT < hT * LEVEL_WH) return null;
    } else if (hT > lh * LEVEL_BACK) return null; // across and back: only a flat one (not a ring)
    ys.sort((a, b) => a - b);
    const my = n % 2 ? ys[n >> 1] : (ys[(n >> 1) - 1] + ys[n >> 1]) / 2;
    // keep the stroke's own direction: its start first (across and back: the side it started from)
    const rtl = chord ? dx < 0 : pts[0] > (x0 + x1) / 2;
    const l = lineAtY(p, my / UN, LEVEL_SLACK);
    // how much of it lies on other lines of words (or, with none found, far from its median y)
    const ls = ctx && ctx.linesNow(p);
    const lined = Array.isArray(ls) && ls.length > 0;
    let len = 0, off = 0;
    for (let i = 1; i < n; i++) {
      const ax = pts[2 * i - 2], ay = pts[2 * i - 1], bx = pts[2 * i], by = pts[2 * i + 1];
      const d = Math.hypot(bx - ax, (by - ay) * k);
      const ym = (ay + by) / 2;
      len += d;
      if (lined) {
        const m = lineAtY(p, ym / UN, 0);
        if (m && (!l || m.t !== l.t)) off += d;
      } else if (Math.abs(ym - my) * k > lh * LEVEL_FAR) off += d;
    }
    if (len > 0 && off > len * LEVEL_OFF) return null;
    if (l) {
      const h = (l.b - l.t) * 10 * ar;
      const a = Math.max(x0, l.x0 * UN - h * 0.2), b = Math.min(x1, l.x1 * UN + h * 0.2);
      if (b - a >= h) {
        const y = rnd(((l.t + l.b) / 2) * UN);
        return { p: rtl ? [rnd(b), y, rnd(a), y] : [rnd(a), y, rnd(b), y], w: rnd(h * 10) / 10 };
      }
    }
    const y = rnd(clampU(my));
    return { p: rtl ? [rnd(x1), y, rnd(x0), y] : [rnd(x0), y, rnd(x1), y], w };
  }
  // Pen and highlighter have independent modes. A straight pen stroke uses
  // the existing Shift geometry and keeps the selected tip, colour and width.
  Ink.penStraight = () => U.store.get('inkPenMode', 'line') === 'line';
  Ink.setPenStraight = (straight) => {
    U.store.set('inkPenMode', straight ? 'line' : 'free');
    emit('tool');
  };
  /* The highlighter's way, per phone (U.store `inkHlMode`): 'line' «خط مستقيم» (the default) or 'free' «حر». */
  Ink.hlFree = () => U.store.get('inkHlMode', 'line') === 'free';
  Ink.setHlFree = (free) => {
    U.store.set('inkHlMode', free ? 'free' : 'line');
    emit('tool');
  };
  /* A pen or highlighter stroke, held still at its end (450 ms): nearly straight → a straight line (level or upright
     within 5°); a closed pen loop → a clean box or circle (ink-tools.js decides). */
  function straighten(s) {
    const n = s.pts.length >> 1;
    const k = s.ar / 1000;
    const X = (i) => s.pts[2 * i], Y = (i) => s.pts[2 * i + 1] * k;
    const x0 = X(0), y0 = Y(0), x1 = X(n - 1), y1 = Y(n - 1);
    const chord = Math.hypot(x1 - x0, y1 - y0);
    let len = 0, dev = 0;
    for (let i = 1; i < n; i++) len += Math.hypot(X(i) - X(i - 1), Y(i) - Y(i - 1));
    if ((len * s.pxU) < 24) return false;
    if (s.kind === 'pen' && A.InkTools && A.InkTools.loopShape) {
      const shape = A.InkTools.loopShape({ t: 'pen', i: '', c: s.c, w: s.w, p: s.pts.map(rnd) }, s.ar);
      if (shape) {
        s.shape = s.shape0 = shape;
        s.holdPt = { x: s.pts[2 * n - 2], y: s.pts[2 * n - 1] };
        s.snapped = 'shape';
        return true;
      }
    }
    if (!chord) return false;
    for (let i = 1; i < n - 1; i++) dev = Math.max(dev, segDist(X(i), Y(i), x0, y0, x1, y1));
    if (dev > chord * 0.12) return false;
    const ang = Math.abs((Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI);
    s.lock = ang < 5 || ang > 175 ? 'h' : Math.abs(ang - 90) < 5 ? 'v' : null;
    s.snapped = 'line';
    setEnd(s, s.pts[2 * n - 2], s.pts[2 * n - 1]);
    return true;
  }
  /* The end of a straightened line moves with the finger (still level / upright, still on its line of words). */
  function setEnd(s, x, y) {
    const a = s.pts[0], b = s.pts[1];
    if (s.lock === 'h') y = b;
    if (s.lock === 'v') x = a;
    let p = [a, b, x, y];
    s.band = null;
    if (s.lock === 'h') {
      if (s.kind === 'hl') {
        const l = lineAtY(s.p, b / UN, 0.35);
        if (l) {
          const yy = rnd(((l.t + l.b) / 2) * UN);
          p = [a, yy, x, yy];
          s.band = rnd((l.b - l.t) * 10 * s.ar * 10) / 10;
        }
      } else {
        // just under a line of words: a tidy underline, 0.12 of a line height below it
        const ls = ctx.linesNow(s.p);
        const yf = b / UN;
        const l = Array.isArray(ls) ? ls.find((q) => yf >= q.b - (q.b - q.t) * 0.3 && yf <= q.b + (q.b - q.t) * 0.8) : null;
        if (l) {
          const yy = rnd((l.b + (l.b - l.t) * 0.12) * UN);
          p = [a, yy, x, yy];
        }
      }
    }
    s.pts = p.map(rnd);
  }
  /* The highlighter and the pen: one engine, two kinds. */
  function strokeTool(kind) {
    let s = null;
    const draw = () => {
      if (!s || !s.path) return;
      let it;
      if (s.shape) it = s.shape;
      else it = { t: kind, p: s.pts, sn: s.snapped === 'line' || s.straight ? 1 : undefined, w: s.w };
      // while drawing: a plain polyline (cheap); the finished item is drawn properly on lift
      const k = s.ar / 1000;
      let d;
      if (s.shape) d = pathD(Ink.segs(it, s.ar));
      else {
        d = '';
        const n = s.pts.length >> 1;
        for (let i = 0; i < n; i++) d += (i ? 'L' : 'M') + r1(s.pts[2 * i]) + ' ' + r1(s.pts[2 * i + 1] * k);
        if (n === 1) d += 'l0.5 0';
      }
      s.path.setAttribute('d', d);
    };
    return {
      touch: 'none',
      cursor: 'crosshair',
      down(pt, e) {
        const st0 = Ink.style();
        const ar = pt.ar;
        if (ctx) ctx.lines(pt.p); // the page's lines, for the band and the underline
        s = { kind, p: pt.p, ar, pts: [pt.x, pt.y], t0: pt.t, cx0: pt.cx, cy0: pt.cy, c: st0.c, tip: st0.tip, pxU: pt.rect.width / UN, type: e.pointerType, shape: null };
        s.lineMode = kind === 'pen' && Ink.penStraight();
        s.w = kind === 'hl' ? rnd(medLH(pt.p, ar) * (+st0.w || 1) * 10) / 10 : +st0.w || 28;
        s.path = Ink.live(pt.p, kind === 'hl' ? 'hl' : 'pen');
        if (s.path) {
          s.path.style.stroke = cssCol(s.c);
          s.path.setAttribute('stroke-width', kind === 'pen' && s.tip === 'nib' ? r1(s.w * 0.55) : s.w);
          if (kind === 'pen' && s.tip === 'pencil') s.path.setAttribute('opacity', '0.62');
        }
        draw();
      },
      move(pt, e) {
        if (!s) return;
        if (s.snapped === 'shape') {
          s.shape = A.InkTools && A.InkTools.loopResize ? A.InkTools.loopResize(s.shape0, s.holdPt, pt, s.ar) : s.shape;
          return draw();
        }
        if (s.snapped === 'line') {
          setEnd(s, pt.x, pt.y);
          return draw();
        }
        if (s.lineMode || (e && e.shiftKey)) {
          // Shift keeps it straight (level or upright within 5°)
          s.straight = true;
          const x0 = s.pts[0], y0 = s.pts[1];
          const ang = Math.abs((Math.atan2((pt.y - y0) * (s.ar / 1000), pt.x - x0) * 180) / Math.PI);
          s.lock = ang < 5 || ang > 175 ? 'h' : Math.abs(ang - 90) < 5 ? 'v' : null;
          s.pts = [x0, y0, s.lock === 'v' ? x0 : pt.x, s.lock === 'h' ? y0 : pt.y];
          return draw();
        }
        const n = s.pts.length;
        const lx = s.pts[n - 2], ly = s.pts[n - 1];
        if (Math.hypot(pt.x - lx, ((pt.y - ly) * s.ar) / 1000) < 3) return;
        s.pts.push(pt.x, pt.y);
        draw();
      },
      hold() {
        if (!s || s.snapped || s.straight || s.lineMode) return;
        if (straighten(s)) {
          try {
            U.buzz(12);
          } catch (e) {}
          draw();
        }
      },
      up(pt, e) {
        if (!s) return;
        const g = s;
        s = null;
        const dur = pt.t - g.t0;
        // a scroll by mistake (only while new to the pen): a fast long straight streak down the screen
        const tips = (Ink.prefs().tips || {});
        if (g.type === 'touch' && !g.snapped && !g.lineMode && (tips.fingers || 0) < 3 && dur < 220 && Math.abs(pt.cy - g.cy0) > window.innerHeight * 0.45 && Math.abs(pt.cx - g.cx0) < Math.abs(pt.cy - g.cy0) * 0.2) {
          if (g.path) g.path.remove();
          if (A.InkUI && A.InkUI.tip) A.InkUI.tip('fingers', true);
          return;
        }
        let it;
        if (g.shape) it = Object.assign({}, g.shape, { i: undefined });
        else {
          it = { t: kind, c: g.c, w: g.w, p: g.snapped || g.straight ? g.pts.map(rnd) : Ink.thin(g.pts, g.ar) };
          if (g.snapped || g.straight) it.sn = 1;
          if (kind === 'hl' && g.snapped && g.band) it.w = g.band;
          if (kind === 'hl' && !g.snapped && !g.straight) {
            // «خط مستقيم»: only a roughly level swipe (a flat ring round a word stays a ring); «حر»: as before
            const band = Ink.hlFree() ? bandOf(g.p, g.pts, g.ar) : levelBand(g.p, g.pts, g.ar, g.w);
            if (band) Object.assign(it, band, { sn: 1 });
          }
          if (kind === 'pen' && TIP[g.tip]) it.tip = TIP[g.tip];
        }
        const label = kind === 'hl' ? L('تظليل', 'Highlight', 'تظليل') : it.t === 'sh' ? L('شكل', 'Shape', 'شكل') : L('خط بالقلم', 'Pen stroke', 'خط بالقلم');
        const ok = Ink.apply(ctx.bookId, g.p, { add: [it], label });
        if (g.path) g.path.remove();
        if (ok) {
          if (ctx.sign) ctx.sign(g.p); // «صفحتين»: the page drawn on is the one being read
          addRecent(kind === 'hl' ? 'hl' : 'pen', g.c);
          strokes++;
          if (strokes === 3 && A.InkUI && A.InkUI.tip) A.InkUI.tip('hold');
        }
      },
      cancel() {
        if (s && s.path) s.path.remove();
        s = null;
      },
    };
  }
  let strokes = 0;
  /* The eraser «الخط كله»: every item the finger passes over goes, in one step. */
  function eraserTool() {
    let s = null;
    const ring = (pt) => {
      if (!s.ring) {
        s.ring = document.createElement('i');
        s.ring.className = 'ink-ring';
        const pg = pt.ov.parentNode;
        if (pg) pg.appendChild(s.ring);
      }
      const d = (Ink.prefs().er.size || 120) * (pt.rect.width / UN);
      Object.assign(s.ring.style, { width: d + 'px', height: d + 'px', left: (pt.x / UN) * 100 + '%', top: (pt.y / UN) * 100 + '%' });
    };
    const at = (x, y) => {
      const doc = Ink.get(ctx.bookId, s.p);
      if (!doc) return;
      for (const id of Ink.hit(doc, x, y, (Ink.prefs().er.size || 120) / 2)) {
        if (s.ids.has(id)) continue;
        s.ids.add(id);
        for (const el of elsOf(s.p, id)) el.classList.add('ink-gone');
      }
    };
    return {
      touch: 'none',
      cursor: 'cell',
      down(pt) {
        s = { p: pt.p, ids: new Set(), x: pt.x, y: pt.y, ar: pt.ar };
        ring(pt);
        at(pt.x, pt.y);
      },
      move(pt) {
        if (!s) return;
        ring(pt);
        const k = s.ar / 1000;
        const d = Math.hypot(pt.x - s.x, (pt.y - s.y) * k);
        const step = Math.max(10, (Ink.prefs().er.size || 120) / 3);
        const m = Math.max(1, Math.ceil(d / step));
        for (let i = 1; i <= m; i++) at(s.x + ((pt.x - s.x) * i) / m, s.y + ((pt.y - s.y) * i) / m);
        s.x = pt.x;
        s.y = pt.y;
      },
      up() {
        if (!s) return;
        const g = s;
        s = null;
        if (g.ring) g.ring.remove();
        const n = g.ids.size;
        if (!n) return;
        const label = n === 1 ? L('مسح خط', 'Erased a stroke', 'مسح خط') : n === 2 ? L('مسح خطين', 'Erased 2 strokes', 'مسح خطّين') : L(`مسح ${L.num(n)} ${n <= 10 ? 'خطوط' : 'خط'}`, `Erased ${n} strokes`, `مسح ${L.num(n)} ${n <= 10 ? 'خطوط' : 'خطًّا'}`);
        Ink.apply(ctx.bookId, g.p, { rm: [...g.ids], label });
      },
      cancel() {
        if (!s) return;
        if (s.ring) s.ring.remove();
        for (const id of s.ids) for (const el of elsOf(s.p, id)) el.classList.remove('ink-gone');
        s = null;
      },
    };
  }
  Ink.tool('hl', strokeTool('hl'));
  Ink.tool('pen', strokeTool('pen'));
  Ink.tool('er', eraserTool());

  /* ---------------- the gesture engine ---------------- */
  /* One finger works the tool, two fingers move the paper (the reader's pinch: pan, zoom, and page by page a sideways
     swipe turns). A second finger while the stroke is young (under 250 ms and 12px) drops the stroke and the
     gesture is a move; later, a second touch (a palm) is ignored and the stroke goes on. A stroke belongs to the
     page it started on and is clamped to it. A tap while a card is open only closes it; a drag closes it and draws. */
  let g = null; // the gesture on now
  const touches = new Set(); // touch pointers down
  let moving = false; // two fingers: until every finger is up, nothing draws
  let lastDown = { type: '', at: 0 };
  let holdT = 0;
  const young = (x) => Date.now() - x.t0 < 250 && x.far < 12;
  function mkPt(e, x) {
    const r = x.rect;
    return {
      p: x.p, ov: x.ov, rect: r, ar: x.ar, t: Date.now(), cx: e.clientX, cy: e.clientY,
      x: clampU(((e.clientX - r.left) / r.width) * UN), y: clampU(((e.clientY - r.top) / r.height) * UN),
    };
  }
  const call = (def, fn, ...a) => {
    if (!def || !def[fn]) return;
    try {
      def[fn](...a);
    } catch (er) {
      console.warn('ink tool', fn, er);
    }
  };
  function drop() {
    if (!g) return;
    clearTimeout(holdT);
    if (!g.panTool) call(g.def, 'cancel');
    g = null;
  }
  function armHold(cx, cy) {
    clearTimeout(holdT);
    if (!g) return;
    g.hx = cx;
    g.hy = cy;
    const g0 = g;
    holdT = setTimeout(() => {
      if (g !== g0 || g.panTool || !g.last) return;
      call(g.def, 'hold', g.last);
    }, 450);
  }
  function onDown(e) {
    if (!on || !ctx) return;
    lastDown = { type: e.pointerType, at: Date.now() };
    if (e.pointerType === 'touch') {
      touches.add(e.pointerId);
      if (touches.size >= 2) {
        if (g && g.type === 'touch' && young(g)) {
          drop();
          moving = true;
        } else if (!g) moving = true;
        return; // a palm on an older stroke: ignored
      }
      if (moving) return;
      if (sty()) return; // a stylus was seen: fingers scroll (unless «الصباع يكتب كمان»)
    } else if (e.pointerType === 'mouse' && e.button !== 0) return; // the right button never draws
    if (e.pointerType === 'pen' && !Ink.prefs().stylus) {
      Ink.set({ stylus: true });
      if (A.InkUI && A.InkUI.tip) A.InkUI.tip('stylus');
    }
    if (g) return;
    // a lasso corner's 44px touch area (.ink-h::after) may stick out of the page: it acts on that page
    const hd = e.target.closest && e.target.closest('.ink-sel > .ink-h');
    const ov = hd ? hd.closest('.pg') && hd.closest('.pg').querySelector(':scope > .pg-ov') : e.target.closest && e.target.closest('.pg-ov');
    if (!ov || !ctx.pagesEl.contains(ov)) return;
    const def = activeDef();
    if (!def) return;
    const p = +ov.dataset.p;
    if (!(p >= 1)) return;
    const pan = def.touch === 'pan' && e.pointerType === 'touch';
    if (!pan) e.preventDefault();
    const card = !!(A.InkUI && A.InkUI.cardOpen && A.InkUI.cardOpen());
    if (card) A.InkUI.card(null);
    const doc = Ink.get(ctx.bookId, p);
    g = { id: e.pointerId, type: e.pointerType, p, ov, rect: ov.getBoundingClientRect(), ar: doc ? arOf(doc) : pageAr(p), t0: Date.now(), cx0: e.clientX, cy0: e.clientY, far: 0, def, card, panTool: pan };
    if (Ink.lastPage && Ink.lastPage !== p && dirty.size) Ink.flush(); // leaving a page: it is written now
    Ink.lastPage = p;
    if (!pan) {
      try {
        ov.setPointerCapture(e.pointerId);
      } catch (er) {}
    }
    g.last = mkPt(e, g);
    if (!pan) call(def, 'down', g.last, e);
    armHold(e.clientX, e.clientY);
  }
  function onMove(e) {
    if (!g || e.pointerId !== g.id) return;
    g.rect = g.ov.getBoundingClientRect();
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
    for (const ev of evs.length ? evs : [e]) {
      const pt = mkPt(ev, g);
      g.far = Math.max(g.far, Math.hypot(ev.clientX - g.cx0, ev.clientY - g.cy0));
      g.last = pt;
      if (!g.panTool) call(g.def, 'move', pt, ev);
      if (!g) return;
    }
    if (Math.hypot(e.clientX - g.hx, e.clientY - g.hy) > 6) armHold(e.clientX, e.clientY);
  }
  function onUp(e) {
    if (e.pointerType === 'touch') touches.delete(e.pointerId);
    if (!touches.size) moving = false;
    if (!g || e.pointerId !== g.id) return;
    clearTimeout(holdT);
    const x = g;
    g = null;
    const pt = mkPt(e, x);
    const tap = x.far < 10 && Date.now() - x.t0 < 500;
    if (x.card && tap) return call(x.def, 'cancel'); // a tap with a card open only closes it
    if (x.panTool) {
      if (tap) call(x.def, 'tap', pt, e);
      return;
    }
    if (tap && x.def.tap) call(x.def, 'tap', pt, e);
    else call(x.def, 'up', pt, e);
  }
  function onCancel(e) {
    if (e.pointerType === 'touch') touches.delete(e.pointerId);
    if (!touches.size) moving = false;
    if (g && e.pointerId === g.id) drop();
  }
  /* A stroke past its first moments: a second touch must not start the reader's pinch (capture, on the scroller).
     Stylus mode: the stylus's own contact must not scroll (the fingers do). */
  function onTouchStart(e) {
    if (!on) return;
    if (sty()) {
      const t = e.touches[0];
      if ((lastDown.type === 'pen' && Date.now() - lastDown.at < 120) || (t && t.touchType === 'stylus')) e.preventDefault();
    }
    if (e.touches.length >= 2 && g && g.type === 'touch' && !young(g)) e.stopPropagation();
  }
  const onMenu = (e) => {
    if (on && e.target.closest && e.target.closest('.rd-pages')) e.preventDefault();
  };
  const onVis = () => document.hidden && Ink.flush();

  /* ---------------- keys ---------------- */
  const ORDER = ['hl', 'pen', 'er', 'las', 'tx', 'sh'];
  function onKey(e) {
    if (!on) return false;
    const k = e.key;
    const c = e.code || '';
    const mod = e.ctrlKey || e.metaKey;
    for (const def of tools.values()) if (def.key) {
      try {
        if (def.key(e)) return true;
      } catch (er) {
        console.warn('ink key', er);
      }
    }
    if (k === 'Escape') {
      if (A.InkUI && A.InkUI.cardOpen && A.InkUI.cardOpen()) return A.InkUI.card(null), e.preventDefault(), true;
      if (sel) return Ink.select(null), e.preventDefault(), true;
      return false; // the reader turns the pen off
    }
    if (mod && !e.altKey && (c === 'KeyZ' || c === 'KeyY')) {
      e.preventDefault();
      if (!e.repeat) Ink.useUndo();
      if (c === 'KeyY' || e.shiftKey) Ink.redo();
      else Ink.undo();
      return true;
    }
    if ((k === 'Delete' || k === 'Backspace') && sel) {
      e.preventDefault();
      const s0 = sel;
      Ink.select(null);
      Ink.apply(ctx.bookId, s0.p, { rm: s0.ids, label: L('مسح', 'Delete', 'حذف') });
      return true;
    }
    if (!mod && !e.altKey && /^Digit[1-6]$/.test(c)) {
      const t = ORDER[+c.slice(5) - 1];
      if (tools.has(t)) {
        e.preventDefault();
        Ink.set({ tool: t });
        return true;
      }
    }
    return false;
  }

  /* ---------------- attach, detach, the pen on and off ---------------- */
  Ink.attach = (c) => {
    if (ctx) Ink.detach();
    ctx = c;
    layers.clear();
    undo.length = redo.length = 0;
    sel = null;
    strokes = 0;
    const pe = ctx.pagesEl;
    pe.addEventListener('pointerdown', onDown);
    ctx.root.addEventListener('pointermove', onMove);
    ctx.root.addEventListener('pointerup', onUp);
    ctx.root.addEventListener('pointercancel', onCancel);
    ctx.root.addEventListener('contextmenu', onMenu, true);
    document.addEventListener('visibilitychange', onVis);
    sendOutbox();
    // what waits on this device shows at once
    const o = outbox();
    for (const key of Object.keys(o)) if (o[key] && o[key].b === ctx.bookId && !edits.has(key)) edits.set(key, Object.assign({}, o[key]));
  };
  Ink.detach = () => {
    if (!ctx) return;
    if (on) Ink.mode(false);
    Ink.flush();
    const c = ctx;
    c.pagesEl.removeEventListener('pointerdown', onDown);
    c.root.removeEventListener('pointermove', onMove);
    c.root.removeEventListener('pointerup', onUp);
    c.root.removeEventListener('pointercancel', onCancel);
    c.root.removeEventListener('contextmenu', onMenu, true);
    document.removeEventListener('visibilitychange', onVis);
    drop();
    touches.clear();
    moving = false;
    layers.clear();
    undo.length = redo.length = 0;
    sel = null;
    ctx = null;
  };
  /* The pen on or off (from reader.js setMode). On: my ink shows (the eye's chip comes on), the strip fills #rd-ink.
     Off («تم»): what waits is written, the selection goes, the pages trim around the ink again (reader.js). */
  Ink.mode = (v) => {
    v = !!v;
    if (!ctx || v === on) return;
    if (v) {
      U.store.set('rdInkShow', true);
      on = true;
      if (A.Use) A.Use.hit('ink.on');
      useTool(); // and the tool it starts with
      // a non-passive touch listener only while the pen is on (it would slow the page's own scrolling otherwise)
      ctx.sc.addEventListener('touchstart', onTouchStart, { capture: true, passive: false });
      rootAttrs();
      call(activeDef(), 'enter');
      if (A.InkUI && A.InkUI.show) {
        try {
          A.InkUI.show(ctx);
        } catch (e) {
          console.warn('ink ui', e);
        }
      }
      const el = ctx.root.querySelector('#rd-ink');
      if (el) el.hidden = false;
    } else {
      drop();
      if (A.InkUI && A.InkUI.card) A.InkUI.card(null);
      Ink.select(null);
      call(activeDef(), 'leave');
      on = false;
      ctx.sc.removeEventListener('touchstart', onTouchStart, { capture: true });
      rootAttrs();
      if (A.InkUI && A.InkUI.hide) {
        try {
          A.InkUI.hide();
        } catch (e) {
          console.warn('ink ui', e);
        }
      }
      const el = ctx.root.querySelector('#rd-ink');
      if (el) el.hidden = true;
      Ink.flush();
    }
    for (const [p] of layers) repaint(p);
    for (const ov of ctx.pagesEl.querySelectorAll('.pg-ov[data-p]')) Ink.mount(+ov.dataset.p, ov);
    emit('mode');
  };
  Ink.isOn = () => on;
  /* The phone's back button: the card first, then the selection; then the reader turns the pen off. */
  Ink.back = () => {
    if (A.InkTools && A.InkTools.back && A.InkTools.back()) return true; // an open text box (or the lasso's selection)
    if (A.InkUI && A.InkUI.cardOpen && A.InkUI.cardOpen()) return A.InkUI.card(null), true;
    if (sel) return Ink.select(null), true;
    return false;
  };

  /* ---------------- for tests ---------------- */
  Ink._state = () => {
    const pages = {};
    if (ctx) for (const d of Ink.pagesOf(ctx.bookId)) pages[d.page] = d.s.length;
    return { on, tool: activeName(), sel: Ink.sel(), undo: undo.length, redo: redo.length, card: A.InkUI && A.InkUI.cardOpen ? A.InkUI.cardOpen() : null, pages, dirty: dirty.size };
  };
  Ink._doc = (p) => (ctx ? Ink.get(ctx.bookId, p) : null);
})();
