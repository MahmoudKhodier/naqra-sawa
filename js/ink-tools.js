/* «قلم», package C: the lasso (select, move, resize, recolour, duplicate, copy and paste, delete), the text tool,
   shapes (by dragging, and a held closed pen loop becoming a clean circle or box), the precise eraser («حتّة منه»)
   and «خلّيه تظليل». Every change goes through Ink.apply, so each is one undo step. Spec: .ui-climb/notes30/
   ink2-fable.md §3.3, §3.4, §6.4.
   Units: x out of 10000 of the page's width, y out of 10000 of its height; "true" units are y × ar / 1000 (the
   same scale as x), used for distances, circles and widths. */
(function () {
  'use strict';
  const A = window.A;
  const T = (A.InkTools = {});
  const UN = 10000;
  const tY = (y, ar) => (y * ar) / 1000; // fraction units → true units
  const fY = (Y, ar) => (Y * 1000) / ar; // and back
  const rnd = Math.round;
  const AR = (ar) => +ar || 1414;

  /* ---------------- pure geometry (no DOM; tested on hand-made documents) ---------------- */

  /* Point in polygon (flat [x0, y0, x1, y1, …]), even-odd rule. Any units, as long as both agree. */
  T.pip = (poly, x, y) => {
    let inside = false;
    const n = poly.length >> 1;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = poly[2 * i], yi = poly[2 * i + 1], xj = poly[2 * j], yj = poly[2 * j + 1];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };

  /* A text box's lines and their height in true units (line height 1.5). */
  const LH = 1.5;
  const txLines = (it) => (Array.isArray(it.ls) && it.ls.length ? it.ls : String(it.tx || '').split('\n'));
  T.txHeight = (it) => txLines(it).length * LH * (+it.z || 300);

  /* An item's box in fraction units [x0, y0, x1, y1], its line width included. */
  T.box = (it, ar) => {
    ar = AR(ar);
    if (it.t === 'tx') return [it.x, it.y, it.x + (+it.w || 0), it.y + fY(T.txHeight(it), ar)];
    const p = it.p || [];
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i + 1 < p.length; i += 2) {
      if (p[i] < x0) x0 = p[i];
      if (p[i] > x1) x1 = p[i];
      if (p[i + 1] < y0) y0 = p[i + 1];
      if (p[i + 1] > y1) y1 = p[i + 1];
    }
    if (x0 === Infinity) return [0, 0, 0, 0];
    const h = (+it.w || 0) / 2;
    // an arrow's head reaches a little past its line
    const ex = it.t === 'sh' && it.f === 'ar' ? h * 2 + 0.03 * Math.hypot(x1 - x0, tY(y1 - y0, ar)) : 0;
    return [x0 - h - ex, y0 - fY(h + ex, ar), x1 + h + ex, y1 + fY(h + ex, ar)];
  };
  /* The box around several items. */
  T.boxOf = (items, ar) => {
    let b = null;
    for (const it of items) {
      const q = T.box(it, ar);
      b = b ? [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])] : q.slice();
    }
    return b || [0, 0, 0, 0];
  };

  /* Which items a lasso loop (flat points in fraction units) takes: a stroke with at least 60% of its points
     inside, a shape or a text box by its middle. Returns ids, in drawing order. */
  T.inLoop = (it, loop, ar) => {
    if (it.t === 'hl' || it.t === 'pen') {
      const p = it.p || [];
      const n = p.length >> 1;
      if (!n) return false;
      let k = 0;
      for (let i = 0; i < n; i++) if (T.pip(loop, p[2 * i], p[2 * i + 1])) k++;
      return k / n >= 0.6 - 1e-9;
    }
    const b = T.box(it, ar);
    return T.pip(loop, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2);
  };
  T.selectLoop = (doc, loop) => ((doc && doc.s) || []).filter((it) => T.inLoop(it, loop, doc.ar)).map((it) => it.i);

  /* Distance from (px, py) to the segment a–b. */
  const segDist = (px, py, ax, ay, bx, by) => {
    const dx = bx - ax, dy = by - ay;
    const L2 = dx * dx + dy * dy;
    let t = L2 ? ((px - ax) * dx + (py - ay) * dy) / L2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  };
  /* The outline of a shape in true units, as a polyline. */
  T.shapePts = (it, ar) => {
    ar = AR(ar);
    const [x0, y0f, x1, y1f] = it.p;
    const y0 = tY(y0f, ar), y1 = tY(y1f, ar);
    if (it.f === 'rc') return [x0, y0, x1, y0, x1, y1, x0, y1, x0, y0];
    if (it.f === 'el') {
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2, ry = Math.abs(y1 - y0) / 2;
      const out = [];
      for (let k = 0; k <= 48; k++) out.push(cx + rx * Math.cos((k / 48) * 2 * Math.PI), cy + ry * Math.sin((k / 48) * 2 * Math.PI));
      return out;
    }
    if (it.f === 'ar') {
      // the line and its open head
      const a = Math.atan2(y1 - y0, x1 - x0), L0 = Math.hypot(x1 - x0, y1 - y0);
      const hl = Math.max((+it.w || 28) * 3.2, Math.min(L0 * 0.3, (+it.w || 28) * 6 + 120));
      const h1 = [x1 - hl * Math.cos(a - 0.45), y1 - hl * Math.sin(a - 0.45)], h2 = [x1 - hl * Math.cos(a + 0.45), y1 - hl * Math.sin(a + 0.45)];
      return [x0, y0, x1, y1, h1[0], h1[1], x1, y1, h2[0], h2[1]];
    }
    return [x0, y0, x1, y1];
  };
  /* Is the item within r (true units) of the point (x, y in fraction units)? Strokes and shapes by their line
     (its width counted), text by its box. */
  T.near = (it, ar, x, y, r) => {
    ar = AR(ar);
    const X = x, Y = tY(y, ar);
    if (it.t === 'tx') {
      const b = T.box(it, ar);
      return X >= b[0] - r && X <= b[2] + r && Y >= tY(b[1], ar) - r && Y <= tY(b[3], ar) + r;
    }
    const R = r + (+it.w || 0) / 2;
    let p = it.p || [];
    if (it.t === 'sh') {
      p = T.shapePts(it, ar);
    } else p = p.map((v, i) => (i & 1 ? tY(v, ar) : v));
    if (p.length === 2) return Math.hypot(p[0] - X, p[1] - Y) <= R;
    for (let i = 2; i + 1 < p.length; i += 2) {
      if (it.t === 'sh' && it.f === 'ar' && i === 6) continue; // the head's two strokes meet at the tip; skip the jump
      if (segDist(X, Y, p[i - 2], p[i - 1], p[i], p[i + 1]) <= R) return true;
    }
    return false;
  };
  /* The items under a tap, topmost first. */
  T.hitIds = (doc, x, y, r) => ((doc && doc.s) || []).filter((it) => T.near(it, doc.ar, x, y, r)).map((it) => it.i).reverse();

  /* Cut a polyline (flat, true units) by a circle of radius R: the pieces left outside it, split where the line
     crosses the circle's edge. A single dot is kept when outside. */
  T.cutPts = (pts, cx, cy, R) => {
    const n = pts.length >> 1;
    const R2 = R * R;
    const inC = (x, y) => (x - cx) * (x - cx) + (y - cy) * (y - cy) < R2;
    if (n === 0) return [];
    if (n === 1) return inC(pts[0], pts[1]) ? [] : [pts.slice()];
    const out = [];
    let inside = inC(pts[0], pts[1]);
    let cur = inside ? [] : [pts[0], pts[1]];
    for (let i = 1; i < n; i++) {
      const px = pts[2 * i - 2], py = pts[2 * i - 1], x = pts[2 * i], y = pts[2 * i + 1];
      const dx = x - px, dy = y - py;
      const a = dx * dx + dy * dy;
      const ts = [];
      if (a > 0) {
        const fx = px - cx, fy = py - cy;
        const b = 2 * (fx * dx + fy * dy), c = fx * fx + fy * fy - R2;
        const disc = b * b - 4 * a * c;
        if (disc > 0) {
          const s = Math.sqrt(disc);
          for (const t of [(-b - s) / (2 * a), (-b + s) / (2 * a)]) if (t > 0 && t < 1) ts.push(t);
        }
      }
      for (const t of ts) {
        const ix = px + dx * t, iy = py + dy * t;
        if (inside) cur = [ix, iy];
        else {
          cur.push(ix, iy);
          out.push(cur);
          cur = [];
        }
        inside = !inside;
      }
      const now = inC(x, y);
      if (now && !inside && cur.length) {
        out.push(cur); // went in without a crossing found (rounding at the edge)
        cur = [];
      }
      inside = now;
      if (!inside) cur.push(x, y);
    }
    if (cur.length) out.push(cur);
    // drop crumbs: a piece shorter than a fifth of the ring that came out of a cut
    const len = (q) => {
      let s = 0;
      for (let i = 2; i + 1 < q.length; i += 2) s += Math.hypot(q[i] - q[i - 2], q[i + 1] - q[i - 1]);
      return s;
    };
    return out.filter((q) => q.length >= 4 && len(q) > Math.max(2, R * 0.2));
  };
  /* An item under the precise eraser's ring at (x, y) (fraction units), radius r (true units): null when it is not
     touched, else what is left of it (strokes: the pieces, without ids yet; shapes and text: nothing). */
  T.cutItem = (it, ar, x, y, r) => {
    ar = AR(ar);
    if (!T.near(it, ar, x, y, r)) return null;
    if (it.t === 'sh' || it.t === 'tx') return [];
    const R = r + (+it.w || 0) / 2;
    const P = (it.p || []).map((v, i) => (i & 1 ? tY(v, ar) : v));
    const pieces = T.cutPts(P, x, tY(y, ar), R);
    if (pieces.length === 1 && pieces[0].length === P.length && pieces[0].every((v, i) => Math.abs(v - P[i]) < 1e-6)) return null;
    return pieces.map((q) => {
      const o = Object.assign({}, it);
      delete o.i;
      o.p = q.map((v, i) => rnd(i & 1 ? fY(v, ar) : v));
      if (it.sn) o.p = [o.p[0], o.p[1], o.p[o.p.length - 2], o.p[o.p.length - 1]];
      return o;
    });
  };

  /* Points along a path at most `step` apart (flat, any units), for the eraser's ring between two samples. */
  T.along = (x0, y0, x1, y1, step) => {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const k = Math.max(1, Math.ceil(d / Math.max(1, step)));
    const out = [];
    for (let i = 1; i <= k; i++) out.push([x0 + ((x1 - x0) * i) / k, y0 + ((y1 - y0) * i) / k]);
    return out;
  };

  /* A held closed pen loop (flat points in fraction units): a clean box when it fills more than 86% of its bounding
     box, a circle between 62% and 86%, else null (stays as drawn). Closed: its ends closer than 18% of the box's
     diagonal. Returns { f: 'rc' | 'el', p: [x0, y0, x1, y1] } in fraction units. */
  T.classify = (pts, ar) => {
    ar = AR(ar);
    const n = pts.length >> 1;
    if (n < 6) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const P = [];
    for (let i = 0; i < n; i++) {
      const x = pts[2 * i], y = tY(pts[2 * i + 1], ar);
      P.push(x, y);
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    const bw = x1 - x0, bh = y1 - y0;
    if (bw < 60 || bh < 60) return null;
    const diag = Math.hypot(bw, bh);
    if (Math.hypot(P[0] - P[2 * n - 2], P[1] - P[2 * n - 1]) > 0.18 * diag) return null;
    let area = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) area += P[2 * j] * P[2 * i + 1] - P[2 * i] * P[2 * j + 1];
    const fill = Math.abs(area) / 2 / (bw * bh);
    const f = fill > 0.86 ? 'rc' : fill >= 0.62 ? 'el' : null;
    if (!f) return null;
    return { f, fill, p: [rnd(x0), rnd(fY(y0, ar)), rnd(x1), rnd(fY(y1, ar))] };
  };
  /* The shape a held pen stroke becomes, or null. Keeps the stroke's id, colour and width. */
  T.loopShape = (st, ar) => {
    if (!st || st.t !== 'pen') return null;
    const k = T.classify(st.p || [], ar);
    if (!k) return null;
    return { t: 'sh', i: st.i, f: k.f, c: st.c, w: Math.min(+st.w || 28, 96), p: k.p };
  };
  /* Still holding after the loop became a shape: moving the finger sizes it about its middle (the finger's distance
     from the middle against where it was at the snap, h). Points in fraction units. */
  T.loopResize = (sh, h, pt, ar) => {
    ar = AR(ar);
    const [x0, y0, x1, y1] = sh.p;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const d0 = Math.hypot(h.x - cx, tY(h.y - cy, ar)), d1 = Math.hypot(pt.x - cx, tY(pt.y - cy, ar));
    if (d0 < 1) return sh;
    const s = Math.max(0.2, Math.min(5, d1 / d0));
    const c = (v) => Math.max(0, Math.min(UN, rnd(v)));
    return Object.assign({}, sh, { p: [c(cx + (x0 - cx) * s), c(cy + (y0 - cy) * s), c(cx + (x1 - cx) * s), c(cy + (y1 - cy) * s)] });
  };

  /* Wrap text to lines no wider than maxW, measure(str) → width in the same units. Keeps the member's own line
     breaks; breaks between words, and inside a word longer than a line (between letters, never inside one). */
  const graphemes = (s) => {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) return [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s)].map((g) => g.segment);
    return Array.from(s);
  };
  T.wrap = (text, maxW, measure) => {
    const lines = [];
    for (const para of String(text || '').replace(/\r/g, '').split('\n')) {
      let cur = '';
      for (const tok of para.split(/(\s+)/)) {
        if (!tok) continue;
        if (/^\s+$/.test(tok)) {
          if (cur) cur += ' ';
          continue;
        }
        if (measure(cur + tok) <= maxW) {
          cur += tok;
          continue;
        }
        if (cur.trim()) lines.push(cur.trimEnd());
        cur = '';
        if (measure(tok) <= maxW) {
          cur = tok;
          continue;
        }
        // a word longer than the line: as many letters as fit
        for (const g of graphemes(tok)) {
          if (cur && measure(cur + g) > maxW) {
            lines.push(cur);
            cur = '';
          }
          cur += g;
        }
      }
      lines.push(cur.trimEnd());
    }
    return lines;
  };

  /* Moving and resizing (fraction units; s scales about the anchor, the same in both directions in true units,
     so a circle stays round). Line width and text size scale with it. */
  T.moved = (it, dx, dy) => {
    const o = JSON.parse(JSON.stringify(it));
    if (o.t === 'tx') {
      o.x = rnd(o.x + dx);
      o.y = rnd(o.y + dy);
    } else o.p = o.p.map((v, i) => rnd(v + (i & 1 ? dy : dx)));
    return o;
  };
  T.scaled = (it, ax, ay, s) => {
    const o = JSON.parse(JSON.stringify(it));
    if (o.t === 'tx') {
      o.x = rnd(ax + (o.x - ax) * s);
      o.y = rnd(ay + (o.y - ay) * s);
      o.z = Math.max(40, rnd(o.z * s));
      o.w = Math.max(1, rnd(o.w * s));
    } else {
      o.p = o.p.map((v, i) => rnd(i & 1 ? ay + (v - ay) * s : ax + (v - ax) * s));
      o.w = Math.max(4, rnd((+o.w || 28) * s * 10) / 10);
    }
    return o;
  };
  /* How far a group may move and stay on its page: dx, dy clamped. */
  T.clampMove = (b, dx, dy) => {
    const cl = (d, lo, hi) => (hi - lo > UN ? -lo : Math.min(Math.max(d, -lo), UN - hi));
    return [cl(dx, b[0], b[2]), cl(dy, b[1], b[3])];
  };
  /* New ids for items going into a document (unique in it). */
  T.newId = (taken) => {
    let id;
    do id = Math.random().toString(36).slice(2, 7);
    while (taken.has(id));
    taken.add(id);
    return id;
  };
  T.withIds = (items, doc) => {
    const taken = new Set(((doc && doc.s) || []).map((it) => it.i));
    return items.map((it) => Object.assign(JSON.parse(JSON.stringify(it)), { i: T.newId(taken) }));
  };
  /* A band the highlighter straightened, as a note's rect (fractions 0–1) for «خلّيه تظليل». */
  T.bandRect = (it, ar) => {
    ar = AR(ar);
    const [x0, y0, x1, y1] = it.p;
    const h = fY(+it.w || 0, ar);
    const yc = (y0 + y1) / 2;
    const r4 = (v) => Math.round(v) / UN;
    return { x: r4(Math.min(x0, x1)), y: r4(Math.max(0, yc - h / 2)), w: r4(Math.abs(x1 - x0)), h: r4(h) };
  };
  T.isBand = (it) => !!it && it.t === 'hl' && !!it.sn && (it.p || []).length === 4 && Math.abs(it.p[1] - it.p[3]) < 1;

  /* ---------------- the tools (need the engine in ink.js and the reader's ctx) ---------------- */
  const Ink = A.Ink;
  if (!Ink || !Ink.tool) return;
  const { U, L } = A;
  const esc = (s) => (U && U.esc ? U.esc(s) : String(s));
  /* The reader's ctx: Ink.ctx when the core keeps it, else the one handed to Ink.attach (wrapped here). */
  let myCtx = null;
  const att = Ink.attach, det = Ink.detach;
  Ink.attach = function (c) {
    myCtx = c;
    return att.apply(this, arguments);
  };
  Ink.detach = function () {
    T.close();
    const r = det.apply(this, arguments);
    myCtx = null;
    clip = null;
    return r;
  };
  const ctx = () => Ink.ctx || myCtx;
  const book = () => (ctx() && ctx().bookId) || (A.R && A.R.current && A.R.current() && A.R.current().bookId);
  const docOf = (p) => Ink.get(book(), p) || { ar: arOf(p), s: [] };
  const arOf = (p) => {
    const d = Ink.get(book(), p);
    if (d && d.ar) return d.ar;
    const sz = ctx() && ctx().size && ctx().size(p);
    return sz && sz[0] ? Math.round((sz[1] / sz[0]) * 1000) : 1414;
  };
  const theme = () => (ctx() && ctx().theme ? ctx().theme() : 'day');
  const pgEl = (p) => {
    const c = ctx();
    const root = (c && (c.pagesEl || c.root)) || document;
    return root.querySelector(`.pg[data-p="${p}"]`);
  };
  const layer = (p, k) => {
    const pg = pgEl(p);
    return pg && pg.querySelector(`svg.ink-l.ink-${k}`);
  };
  /* The painted elements of items (the core tags each with data-i). */
  const elsOf = (p, ids) => {
    const pg = pgEl(p);
    if (!pg || !ids.length) return [];
    const set = new Set(ids);
    return [...pg.querySelectorAll('svg.ink-l [data-i]')].filter((e) => set.has(e.getAttribute('data-i')));
  };
  const unitsPerPx = (pt) => UN / ((pt.rect && pt.rect.width) || 400);
  // on the page a named ink is the CSS token ink.css sets per paper (as the core paints it)
  const isHLc = (c) => typeof c === 'number' || /^\d$/.test(String(c));
  const colHex = (c) => (isHLc(c) ? Ink.HL[+c] || Ink.HL[0] : /^#[0-9a-f]{6}$/i.test(String(c)) ? c : c === 'k' || !(Ink.PEN && Ink.PEN[c]) ? 'var(--pg-ink)' : `var(--ink-${c})`);
  const toast = (m, k) => U && U.toast && U.toast(m, k);
  const step = (p, o) => Ink.apply(book(), p, o);
  const pathD = (segs) => segs.map((s) => s[0] + (s.length > 1 ? s.slice(1).map((v) => Math.round(v * 10) / 10).join(' ') : '')).join('');
  const polyD = (P) => {
    let d = '';
    for (let i = 0; i + 1 < P.length; i += 2) d += (i ? 'L' : 'M') + Math.round(P[i]) + ' ' + Math.round(P[i + 1]);
    return d;
  };
  const SVGNS = 'http://www.w3.org/2000/svg';
  const now = () => Date.now();
  const glyph = (n) => (A.InkUI && A.InkUI.ic ? A.InkUI.ic(n) : '');

  /* ---- the selection ---- */
  let clip = null; // { items, ar } — «انسخ», for this visit
  let selC = null; // the lasso's colour when the selection was made: a change of it recolours
  const selItems = () => {
    const s = Ink.sel();
    if (!s || !s.ids || !s.ids.length) return [];
    const set = new Set(s.ids);
    return (docOf(s.p).s || []).filter((it) => set.has(it.i));
  };
  T.select = (p, ids) => {
    selC = Ink.prefs().lasC;
    Ink.select(p, ids && ids.length ? ids : null);
    drawSel();
  };
  const clearSel = () => {
    if (Ink.sel()) Ink.select(null, null);
    drawSel();
  };
  function selBox(p, items) {
    const ar = arOf(p);
    const b = T.boxOf(items, ar);
    // a little air around, at least 16px tall and wide on screen
    const pad = 90;
    return [b[0] - pad, b[1] - fY(pad, ar), b[2] + pad, b[3] + fY(pad, ar)];
  }
  /* The dashed box, the corners and the bar, as HTML beside the overlay (an overlay redraw cannot wipe it). */
  function drawSel() {
    const c = ctx();
    const root = (c && (c.pagesEl || c.root)) || document;
    root.querySelectorAll('.ink-sel').forEach((e) => e.remove());
    const s = Ink.sel();
    const items = selItems();
    if (!s || !items.length) return;
    const pg = pgEl(s.p);
    if (!pg) return;
    const b = selBox(s.p, items);
    const el = document.createElement('div');
    el.className = 'ink-sel';
    el.dataset.p = s.p;
    Object.assign(el.style, { left: b[0] / 100 + '%', top: b[1] / 100 + '%', width: (b[2] - b[0]) / 100 + '%', height: (b[3] - b[1]) / 100 + '%' });
    const one = items.length === 1 ? items[0] : null;
    const btn = (act, ic, label, cls = '') => `<button type="button" class="ink-sb${cls}" aria-label="${esc(label)}" data-ink-sel="${act}">${glyph(ic)}<span>${esc(label)}</span></button>`;
    el.innerHTML =
      ['nw', 'ne', 'sw', 'se'].map((h) => `<i class="ink-h ${h}" aria-hidden="true"></i>`).join('') +
      `<div class="ink-bar" role="toolbar">${one && one.t === 'tx' ? btn('edit', 'tx', L('عدّل', 'Edit', 'عدّل')) : ''}${one && T.isBand(one) ? btn('tohl', 'hl', L('خلّيه تظليل', 'Make it a highlight', 'اجعله تظليلًا')) : ''}${btn('dup', 'dup', L('كرّر', 'Duplicate', 'كرّر'))}${btn('copy', 'copy', L('انسخ', 'Copy', 'انسخ'))}${btn('del', 'del', L('امسح', 'Delete', 'احذف'), ' del')}</div>`;
    pg.appendChild(el);
    const bar = el.querySelector('.ink-bar');
    bar.addEventListener('pointerdown', (e) => e.stopPropagation());
    bar.addEventListener('click', (e) => {
      const t = e.target.closest('[data-ink-sel]');
      if (!t) return;
      e.stopPropagation();
      T.act(t.dataset.inkSel);
    });
    placeBar(el, bar);
  }
  /* The bar above the box, below it when there is no room, and kept inside the screen sideways. */
  T.placeBar = () => {
    const bar = ctx()?.root.querySelector('.ink-sel .ink-bar');
    if (bar) placeBar(bar.parentElement, bar);
  };
  function placeBar(el, bar) {
    const root = el.closest('.rd');
    const rail = root.classList.contains('land');
    const top = root.querySelector('.rd-top').getBoundingClientRect();
    const bot = root.querySelector('.rd-bot').getBoundingClientRect();
    const bounds = root.getBoundingClientRect();
    const left = (rail ? Math.min(top.right, bot.right) : bounds.left) + 8;
    const right = (rail ? Math.max(top.left, bot.left) : bounds.right) - 8;
    const y0 = (rail ? bounds.top : top.bottom) + 6;
    const y1 = Math.min(root.querySelector('.ink-edit')?.getBoundingClientRect().top ?? bot.top, window.visualViewport?.height || innerHeight) - 6;
    const r = el.getBoundingClientRect();
    bar.classList.toggle('below', r.top - 78 < y0 && r.bottom + 78 <= y1);
    bar.style.removeProperty('--sx');
    bar.style.removeProperty('--sy');
    bar.classList.remove('compact');
    if (bar.offsetWidth > right - left) bar.classList.add('compact');
    const b = bar.getBoundingClientRect();
    bar.style.setProperty('--sx', Math.max(left - b.left, Math.min(0, right - b.right)) + 'px');
    bar.style.setProperty('--sy', Math.max(y0 - b.top, Math.min(0, y1 - b.bottom)) + 'px');
  }
  T.act = (what) => {
    const s = Ink.sel();
    const items = selItems();
    if (!s || !items.length) return;
    const ar = arOf(s.p);
    if (what === 'del') {
      if (step(s.p, { rm: items.map((it) => it.i), add: [], label: 'del' }) !== false) clearSel();
    } else if (what === 'copy') {
      clip = { items: JSON.parse(JSON.stringify(items)), ar };
      toast(L('اتنسخ — اختار صفحة ودوس «لصق»', 'Copied — choose a page and tap Paste', 'نُسخ — اختر صفحة واضغط «لصق»'));
      notify();
    } else if (what === 'dup') {
      put(s.p, items, ar, true, 'dup');
    } else if (what === 'edit' && items[0].t === 'tx') {
      const it = items[0];
      clearSel();
      Ink.set({ tool: 'tx' });
      setTimeout(() => openEditor(s.p, it), 0);
    } else if (what === 'tohl' && T.isBand(items[0])) toHighlight(s.p, items[0], ar);
  };
  /* Items into page p (from a page of shape ar0), with new ids, selected after. off: shifted a little (a copy on the
     same spot would hide under its original). */
  function put(p, items, ar0, off, label) {
    const ar = arOf(p);
    let its = items.map((it) => {
      if (ar0 === ar) return it;
      // the same size on paper of another shape: true units kept
      const k = ar0 / ar;
      const o = JSON.parse(JSON.stringify(it));
      if (o.t === 'tx') o.y = rnd(o.y * k);
      else o.p = o.p.map((v, i) => (i & 1 ? rnd(v * k) : v));
      return o;
    });
    if (off) its = its.map((it) => T.moved(it, 300, fY(300, ar)));
    const b = T.boxOf(its, ar);
    const [dx, dy] = T.clampMove(b, 0, 0);
    if (dx || dy) its = its.map((it) => T.moved(it, dx, dy));
    its = T.withIds(its, docOf(p));
    if (step(p, { rm: [], add: its, label }) === false) return false;
    T.select(p, its.map((it) => it.i));
    return true;
  }
  T.canPaste = () => !!clip;
  T.paste = (p) => {
    if (!clip) return false;
    const c = ctx();
    p = p || c?.cur?.() || Ink.lastPage;
    if (!p) return false;
    const s = Ink.sel();
    if (Ink.prefs().tool !== 'las') Ink.set({ tool: 'las' });
    return put(p, clip.items, clip.ar, !!(s && s.p === p) || samePlace(p), 'paste');
  };
  const samePlace = (p) => {
    const d = docOf(p);
    const ids = new Set((d.s || []).map((it) => JSON.stringify(it.p || [it.x, it.y])));
    return clip.items.some((it) => ids.has(JSON.stringify(it.p || [it.x, it.y])));
  };
  T.copy = () => T.act('copy');
  T.dup = () => T.act('dup');
  T.del = () => T.act('del');
  /* Recolour the selection (the dot, while the lasso is on). Highlighter strokes take the highlighter's colours;
     pen strokes, shapes and text the inks (a highlighter colour given to them becomes its hex). */
  T.recolour = (c) => {
    const s = Ink.sel();
    const items = selItems();
    if (!s || !items.length || c == null) return false;
    const isN = typeof c === 'number' || /^\d$/.test(String(c));
    const out = items.map((it) => {
      const o = JSON.parse(JSON.stringify(it));
      if (it.t === 'hl') o.c = isN ? +c : Ink.hex(c, 'day');
      else o.c = isN ? (Ink.HL[+c] || '#000000') : c;
      return o;
    });
    if (out.every((o, i) => o.c === items[i].c)) return false;
    return step(s.p, { rm: items.map((it) => it.i), add: out, label: 'colour' }) !== false;
  };
  function notify() {
    // the strip shows «الصق» only when something was copied: it listens to 'tool'
    try {
      Ink.set({});
    } catch (e) {}
  }

  /* «خلّيه تظليل»: the note sheet with the band's rectangle; once the note is saved the band goes. */
  function toHighlight(p, it, ar) {
    const c = ctx();
    if (!c || !c.compose) return;
    const rect = T.bandRect(it, ar);
    const b = book();
    const t0 = now();
    const S = A.S;
    const same = (n) => n && n.b === b && +n.page === +p && n.rect && Math.abs(n.rect.x - rect.x) < 0.002 && Math.abs(n.rect.y - rect.y) < 0.002 && (!n.at || Date.parse(n.at) >= t0 - 2000);
    const found = () => {
      for (const n of (S.notes && S.notes.values()) || []) if (n.by === S.me && same(n)) return true;
      const pn = (S.priv && S.priv.notes) || {};
      return Object.values(pn).some(same);
    };
    clearSel();
    c.compose(p, rect, () => {
      let k = 0;
      const look = () => {
        if (found()) return step(p, { rm: [it.i], add: [], label: 'hl2note' });
        if (++k < 25) setTimeout(look, 160);
      };
      look();
    });
  }

  /* ---- the lasso ---- */
  let g = null; // the gesture under way
  const HANDLE = 26; // px from a corner that grabs it
  function corner(pt, b) {
    const k = 1 / unitsPerPx(pt);
    const ar = pt.ar || arOf(pt.p);
    const C = { nw: [b[0], b[1]], ne: [b[2], b[1]], sw: [b[0], b[3]], se: [b[2], b[3]] };
    let best = null, bd = HANDLE;
    for (const [h, [x, y]] of Object.entries(C)) {
      const d = Math.hypot((pt.x - x) * k, tY(pt.y - y, ar) * k);
      if (d <= bd) (bd = d), (best = h);
    }
    return best;
  }
  const OPP = { nw: 'se', ne: 'sw', sw: 'ne', se: 'nw' };
  function preview(p, ids, tf) {
    for (const e of elsOf(p, ids)) tf ? e.setAttribute('transform', tf) : e.removeAttribute('transform');
  }
  function moveSelBox(dxPx, dyPx, scale, origin) {
    const el = document.querySelector('.ink-sel');
    if (!el) return;
    el.style.transformOrigin = origin || '';
    el.style.transform = scale ? `scale(${scale})` : `translate(${dxPx}px, ${dyPx}px)`;
    el.classList.add('busy');
  }
  const lasso = {
    touch: 'none',
    cursor: 'default',
    key: (e) => T.key(e), // the core asks every tool; these keys act on the selection and the copy
    hold() {},
    enter() {},
    leave() {
      g = null;
      clearSel();
    },
    down(pt) {
      const s = Ink.sel();
      const items = s && s.p === pt.p ? selItems() : [];
      if (items.length) {
        const b = selBox(pt.p, items);
        const h = corner(pt, b);
        if (h) {
          const ar = pt.ar || arOf(pt.p);
          const C = { nw: [b[0], b[1]], ne: [b[2], b[1]], sw: [b[0], b[3]], se: [b[2], b[3]] };
          g = { k: 'size', p: pt.p, items, b, h, anc: C[OPP[h]], cor: C[h], ar, pt0: pt, s: 1 };
          return;
        }
        if (pt.x >= b[0] && pt.x <= b[2] && pt.y >= b[1] && pt.y <= b[3]) {
          g = { k: 'move', p: pt.p, items, b, pt0: pt, dx: 0, dy: 0, ar: pt.ar || arOf(pt.p) };
          return;
        }
      }
      g = { k: 'loop', p: pt.p, pts: [pt.x, pt.y], pt0: pt, path: null };
    },
    move(pt, e) {
      if (!g || pt.p !== g.p) return;
      if (g.k === 'loop') {
        const n = g.pts.length;
        if (Math.hypot(pt.x - g.pts[n - 2], pt.y - g.pts[n - 1]) < 25) return;
        g.pts.push(pt.x, pt.y);
        if (!g.path && Math.hypot(pt.cx - g.pt0.cx, pt.cy - g.pt0.cy) > 8) {
          g.path = Ink.live(g.p, 'pen');
          if (g.path) {
            g.path.setAttribute('class', 'ink-loop');
            g.path.setAttribute('fill', 'none');
            g.path.setAttribute('stroke-width', String(1.6 * unitsPerPx(pt)));
            g.path.setAttribute('stroke-dasharray', `${6 * unitsPerPx(pt)} ${5 * unitsPerPx(pt)}`);
          }
        }
        if (g.path) g.path.setAttribute('d', polyD(g.pts.map((v, i) => (i & 1 ? tY(v, pt.ar || arOf(g.p)) : v))) + 'Z');
        return;
      }
      if (g.k === 'move') {
        let [dx, dy] = T.clampMove(g.b, pt.x - g.pt0.x, pt.y - g.pt0.y);
        if (e && e.shiftKey) Math.abs(dx) > Math.abs(tY(dy, g.ar)) ? (dy = 0) : (dx = 0);
        g.dx = dx;
        g.dy = dy;
        g.on = g.on || Math.hypot(pt.cx - g.pt0.cx, pt.cy - g.pt0.cy) > 4;
        preview(g.p, g.items.map((it) => it.i), `translate(${dx} ${tY(dy, g.ar)})`);
        const k = 1 / unitsPerPx(pt);
        moveSelBox(dx * k, tY(dy, g.ar) * k);
        return;
      }
      if (g.k === 'size') {
        // proportional: the finger's reach along the corner's diagonal, in true units
        const ax = g.anc[0], ay = tY(g.anc[1], g.ar);
        const vx = g.cor[0] - ax, vy = tY(g.cor[1], g.ar) - ay;
        const wx = pt.x - ax, wy = tY(pt.y, g.ar) - ay;
        let s = (vx * wx + vy * wy) / (vx * vx + vy * vy || 1);
        s = Math.max(0.15, Math.min(s, 6));
        // stay on the page
        const nb = [ax + (g.b[0] - ax) * s, g.anc[1] + (g.b[1] - g.anc[1]) * s, ax + (g.b[2] - ax) * s, g.anc[1] + (g.b[3] - g.anc[1]) * s];
        const over = Math.max(0, -Math.min(nb[0], nb[1]), Math.max(nb[2], nb[3]) - UN);
        if (over > 0 && s > 1) s = Math.max(1, s * (1 - over / Math.max(1, Math.max(nb[2] - nb[0], nb[3] - nb[1]))));
        g.s = s;
        g.on = true;
        preview(g.p, g.items.map((it) => it.i), `translate(${ax} ${ay}) scale(${s}) translate(${-ax} ${-ay})`);
        const ow = { nw: '0 0', ne: '100% 0', sw: '0 100%', se: '100% 100%' }[OPP[g.h]];
        moveSelBox(0, 0, s, ow);
      }
    },
    up(pt) {
      const d = g;
      g = null;
      if (!d) return;
      if (d.k === 'loop') {
        if (d.path) d.path.remove();
        const moved = pt && Math.hypot(pt.cx - d.pt0.cx, pt.cy - d.pt0.cy) > 8;
        if (d.pts.length < 8 && !moved) return tapSoon(d.pt0, lassoTap);
        const ids = T.selectLoop(docOf(d.p), d.pts);
        T.select(d.p, ids);
        return;
      }
      const ids = d.items.map((it) => it.i);
      if (!d.on) {
        preview(d.p, ids, null);
        drawSel();
        if (d.k === 'move') tapSoon(d.pt0, lassoTap);
        return;
      }
      let out;
      if (d.k === 'move') {
        if (!d.dx && !d.dy) return (preview(d.p, ids, null), drawSel());
        out = d.items.map((it) => T.moved(it, d.dx, d.dy));
      } else {
        // scale about the anchor: x as is, y in fraction units through true units
        const ax = d.anc[0], ay = d.anc[1];
        out = d.items.map((it) => {
          const o = T.scaled(Object.assign({}, it, it.t === 'tx' ? { y: tY(it.y, d.ar) } : { p: it.p.map((v, i) => (i & 1 ? tY(v, d.ar) : v)) }), ax, tY(ay, d.ar), d.s);
          if (o.t === 'tx') o.y = rnd(fY(o.y, d.ar));
          else o.p = o.p.map((v, i) => (i & 1 ? rnd(fY(v, d.ar)) : v));
          return o;
        });
      }
      const ok = step(d.p, { rm: ids, add: out, label: d.k === 'move' ? 'move' : 'size' });
      preview(d.p, ids, null);
      if (ok !== false) Ink.select(d.p, ids);
      drawSel();
    },
    cancel() {
      if (g && g.path) g.path.remove();
      if (g && g.items) preview(g.p, g.items.map((it) => it.i), null);
      g = null;
      drawSel();
    },
    tap(pt) {
      if (g && g.path) g.path.remove();
      g = null;
      lassoTap(pt);
    },
    deco(p, el) {
      const s = Ink.sel();
      if (s && s.p === p && !(el && el.querySelector('.ink-sel'))) drawSel();
    },
  };
  let tapT = 0;
  function tapSoon(pt, fn) {
    // the engine may also call tap() for the same touch: whichever comes first does it
    clearTimeout(tapT);
    tapT = setTimeout(() => fn(pt), 0);
  }
  function lassoTap(pt) {
    clearTimeout(tapT);
    const ids = T.hitIds(docOf(pt.p), pt.x, pt.y, 22 * unitsPerPx(pt));
    if (ids.length) T.select(pt.p, [ids[0]]);
    else clearSel();
  }

  /* ---- shapes by dragging ---- */
  let sg = null;
  function shapeOf(a, b, f, sh, ar) {
    let [x0, y0, x1, y1] = [a.x, a.y, b.x, b.y];
    if (sh) {
      const dx = x1 - x0, dy = tY(y1 - y0, ar);
      if (f === 'rc' || f === 'el') {
        const m = Math.max(Math.abs(dx), Math.abs(dy));
        x1 = x0 + Math.sign(dx || 1) * m;
        y1 = y0 + fY(Math.sign(dy || 1) * m, ar);
      } else {
        const a8 = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), L0 = Math.hypot(dx, dy);
        x1 = x0 + L0 * Math.cos(a8);
        y1 = y0 + fY(L0 * Math.sin(a8), ar);
      }
    }
    const c = (v) => Math.max(0, Math.min(UN, rnd(v)));
    let p = [c(x0), c(y0), c(x1), c(y1)];
    if (f === 'rc' || f === 'el') p = [Math.min(p[0], p[2]), Math.min(p[1], p[3]), Math.max(p[0], p[2]), Math.max(p[1], p[3])];
    return p;
  }
  const shapes = {
    touch: 'none',
    cursor: 'crosshair',
    down(pt) {
      const pr = Ink.prefs().sh || {};
      sg = { p: pt.p, a: pt, b: pt, f: pr.f || 'ln', c: pr.c != null ? pr.c : 'k', w: +pr.w || 28, ar: pt.ar || arOf(pt.p), path: null };
    },
    move(pt, e) {
      if (!sg || pt.p !== sg.p) return;
      sg.b = pt;
      if (!sg.path) {
        sg.path = Ink.live(sg.p, 'pen');
        if (!sg.path) return;
        sg.path.setAttribute('fill', 'none');
        sg.path.setAttribute('stroke-linecap', 'round');
        sg.path.setAttribute('stroke-linejoin', 'round');
      }
      const it = { t: 'sh', f: sg.f, w: sg.w, p: shapeOf(sg.a, pt, sg.f, e && e.shiftKey, sg.ar) };
      sg.path.style.stroke = colHex(sg.c);
      sg.path.setAttribute('stroke-width', String(sg.w));
      sg.path.setAttribute('d', shapeD(it, sg.ar));
    },
    up(pt, e) {
      const d = sg;
      sg = null;
      if (!d) return;
      if (d.path) d.path.remove();
      const b = pt && pt.p === d.p ? pt : d.b;
      if (Math.hypot(b.cx - d.a.cx, b.cy - d.a.cy) < 10) return;
      const p = shapeOf(d.a, b, d.f, e && e.shiftKey, d.ar);
      const [it] = T.withIds([{ t: 'sh', f: d.f, c: d.c, w: d.w, p }], docOf(d.p));
      step(d.p, { rm: [], add: [it], label: 'sh' });
    },
    cancel() {
      if (sg && sg.path) sg.path.remove();
      sg = null;
    },
    tap() {
      // a tap makes no shape
      if (sg && sg.path) sg.path.remove();
      sg = null;
    },
  };
  /* A shape's path in true units (a preview; the core paints the saved ones). */
  function shapeD(it, ar) {
    const P = T.shapePts(it, ar);
    if (it.f === 'el' || it.f === 'rc') return polyD(P) + 'Z';
    if (it.f === 'ar') return polyD(P.slice(0, 4)) + polyD(P.slice(4));
    return polyD(P);
  }
  T.shapeD = shapeD;

  /* ---- the precise eraser («حتّة منه»): cuts strokes where the ring passes, takes shapes and text whole ---- */
  let eg = null;
  function ring(p, pt, r) {
    const pg = pgEl(p);
    if (!pg) return;
    let el = pg.querySelector('.ink-ring');
    if (!el) {
      el = document.createElement('i');
      el.className = 'ink-ring';
      pg.appendChild(el);
    }
    Object.assign(el.style, { left: pt.x / 100 + '%', top: pt.y / 100 + '%', width: (2 * r) / 100 + '%' });
  }
  const unring = () => document.querySelectorAll('.ink-ring').forEach((e) => e.remove());
  function rub(pt) {
    const ar = eg.ar;
    const last = eg.last;
    const step2 = Math.max(10, eg.r / 2);
    const at = last ? T.along(last.x, tY(last.y, ar), pt.x, tY(pt.y, ar), step2).map(([x, Y]) => [x, fY(Y, ar)]) : [[pt.x, pt.y]];
    eg.last = pt;
    let any = false;
    for (const [x, y] of at) {
      const next = [];
      for (const it of eg.work) {
        const cut = T.cutItem(it, ar, x, y, eg.r);
        if (!cut) {
          next.push(it);
          continue;
        }
        any = true;
        if (it._o) eg.gone.add(it._o);
        for (const q of cut) next.push(Object.assign(q, { _o: it._o }));
      }
      eg.work = next;
    }
    if (any) drawRub();
  }
  function drawRub() {
    preview2(eg.p, [...eg.gone]);
    for (const k of ['hl', 'pen']) {
      const L0 = layer(eg.p, k);
      if (!L0) continue;
      let gEl = L0.querySelector('g.ink-rub');
      if (!gEl) {
        gEl = document.createElementNS(SVGNS, 'g');
        gEl.setAttribute('class', 'ink-rub');
        L0.appendChild(gEl);
      }
      const its = eg.work.filter((it) => it._o && eg.gone.has(it._o) && (k === 'hl' ? it.t === 'hl' : it.t === 'pen'));
      gEl.innerHTML = its
        .map((it) => {
          const segs = Ink.segs ? Ink.segs(it, eg.ar) : [];
          const d = segs && segs.length ? pathD(segs) : polyD(it.p.map((v, i) => (i & 1 ? tY(v, eg.ar) : v)));
          const cap = it.t === 'hl' && it.sn ? 'butt' : 'round';
          return `<path d="${d}" fill="none" style="stroke:${colHex(it.c)}" stroke-width="${+it.w || 28}" stroke-linecap="${cap}" stroke-linejoin="round"${it.tip === 'c' ? ' opacity=".62"' : ''}/>`;
        })
        .join('');
    }
  }
  function preview2(p, ids) {
    for (const e of elsOf(p, ids)) e.style.visibility = 'hidden';
  }
  const unrub = () => {
    document.querySelectorAll('g.ink-rub').forEach((e) => e.remove());
    if (eg) for (const e of elsOf(eg.p, [...eg.gone])) e.style.visibility = '';
  };
  const eraser = {
    touch: 'none',
    cursor: 'cell',
    down(pt) {
      const doc = docOf(pt.p);
      const er = Ink.prefs().er || {};
      eg = { p: pt.p, ar: doc.ar || pt.ar || arOf(pt.p), r: (+er.size || 120) / 2, work: (doc.s || []).map((it) => Object.assign({}, it, { _o: it.i })), gone: new Set(), last: null };
      ring(pt.p, pt, eg.r);
      rub(pt);
    },
    move(pt) {
      if (!eg || pt.p !== eg.p) return;
      ring(pt.p, pt, eg.r);
      rub(pt);
    },
    up() {
      const d = eg;
      unring();
      if (!d) return;
      unrub();
      eg = null;
      if (!d.gone.size) return;
      const keep = d.work.filter((it) => it._o && d.gone.has(it._o));
      const add = T.withIds(
        keep.map((it) => {
          const o = Object.assign({}, it);
          delete o._o;
          return o;
        }),
        docOf(d.p),
      );
      step(d.p, { rm: [...d.gone], add, label: 'erp' });
    },
    cancel() {
      unring();
      unrub();
      eg = null;
    },
    tap(pt) {
      // the engine calls tap in place of up: the down already rubbed under the finger
      if (!eg) eraser.down(pt);
      eraser.up(pt);
    },
  };
  T.eraser = eraser;

  /* ---- text boxes ---- */
  let ed = null; // { p, el, pill, hs (side handles), it (the item being edited, or null), ax, ay, z, c, d, fw (width set by hand, units, or null), mv/rs (moved/resized) }
  const RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
  const LTR = /[A-Za-zÀ-ɏЀ-ӿ]/;
  T.dirOf = (s) => {
    for (const ch of String(s || '')) {
      if (RTL.test(ch)) return 'r';
      if (LTR.test(ch)) return 'l';
    }
    return null;
  };
  const bookDir = () => {
    const c = ctx();
    const pe = c && c.pagesEl;
    return pe && pe.classList.contains('ltr') ? 'l' : 'r';
  };
  const fontFam = () => getComputedStyle(document.documentElement).getPropertyValue('--f-ui').trim() || 'sans-serif';
  let mctx = null;
  T.measure = (z) => {
    mctx = mctx || document.createElement('canvas').getContext('2d');
    mctx.font = `500 ${z}px ${fontFam()}`;
    return (s) => mctx.measureText(s).width;
  };
  // room towards the page's edge, or the screen's when the page's side is off screen (vis: the part in view, units)
  const wrapW = (x, d, vis) => Math.max(2500, d === 'r' ? x - Math.max(150, ((vis && vis[0]) || 0) + 150) : Math.min(UN, (vis && vis[1]) || UN) - 150 - x);
  function openEditor(p, it, pt) {
    T.close();
    const pg = pgEl(p);
    if (!pg) return;
    const pr = Ink.prefs().tx || {};
    const ar = arOf(p);
    const d0 = it ? it.d : bookDir();
    const z = it ? +it.z : +pr.z || 300;
    // the anchor: the box's start edge (right for Arabic, left for English), its top a little above the finger
    const ax = it ? (it.d === 'r' ? it.x + it.w : it.x) : pt.x;
    const ay = it ? it.y : Math.max(0, pt.y - fY(z * 0.75, ar));
    const c = it ? it.c : pr.c != null ? pr.c : 'k';
    const el = document.createElement('div');
    el.className = 'ink-ed';
    el.setAttribute('contenteditable', 'plaintext-only');
    if (el.contentEditable !== 'plaintext-only') el.setAttribute('contenteditable', 'true');
    el.setAttribute('dir', 'auto');
    el.setAttribute('role', 'textbox');
    el.setAttribute('aria-multiline', 'true');
    el.setAttribute('aria-label', L('نص على الصفحة', 'Text on the page', 'نص على الصفحة'));
    el.dataset.p = p;
    el.textContent = it ? it.tx : '';
    const pill = document.createElement('div');
    pill.className = 'ink-pill';
    pill.innerHTML = `<button type="button" data-ink-tx="dn" aria-label="${esc(L('صغّر الكلام', 'Smaller text', 'صغّر الخط'))}">${esc(L('أ−', 'A−', 'أ−'))}</button><button type="button" data-ink-tx="up" aria-label="${esc(L('كبّر الكلام', 'Bigger text', 'كبّر الخط'))}">${esc(L('أ+', 'A+', 'أ+'))}</button><button type="button" class="ok" data-ink-tx="ok">${esc(L('تم', 'Done', 'تم'))} ✓</button><button type="button" class="mv" data-ink-tx="mv" aria-label="${esc(L('حرّك', 'Move', 'حرّك'))}">${glyph('mv')}</button>`;
    // two side handles set the box's width (s: its start edge, right in Arabic; e: its end edge)
    const hs = ['s', 'e'].map((k) => {
      const h = document.createElement('i');
      h.className = 'ink-eh ' + k;
      h.setAttribute('aria-hidden', 'true');
      return h;
    });
    pg.appendChild(el);
    for (const h of hs) pg.appendChild(h);
    pg.appendChild(pill);
    const fw = it && it.fw ? +it.w : null;
    ed = { p, el, pill, hs, it: it || null, ax, ay, z, c, d: d0, ar, tx0: it ? it.tx : '', fw };
    // the part of the page in view sideways (the page can be wider than the screen): a box wraps inside it
    const pr0 = pg.getBoundingClientRect(), vw = document.documentElement.clientWidth;
    if (pr0.width) ed.vis = [Math.max(0, (-pr0.left / pr0.width) * UN), Math.min(UN, ((vw - pr0.left) / pr0.width) * UN)];
    if (it) preview2(p, [it.i]);
    layEditor();
    el.addEventListener('input', () => {
      if (el.textContent.length > Ink.CAP.chars) {
        el.textContent = el.textContent.slice(0, Ink.CAP.chars);
        caretEnd(el);
      }
      layEditor();
    });
    el.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Escape') {
        e.preventDefault();
        T.close(true);
      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        T.close();
      }
    });
    el.addEventListener('pointerdown', (e) => e.stopPropagation());
    // the tap that opened the box still sends its mouse events: they must not take the focus away (and close it)
    ed.t0 = now();
    ed.md = (e) => ed && now() - ed.t0 < 800 && !pill.contains(e.target) && e.preventDefault(); // (in the box too: the caret stays at the end)
    document.addEventListener('mousedown', ed.md, true);
    el.addEventListener('blur', () =>
      setTimeout(() => {
        if (!ed || ed.el !== el || document.activeElement === el || ed.drag) return;
        if (now() - ed.t0 < 800) return el.focus();
        T.close();
      }, 150),
    );
    pill.addEventListener('pointerdown', (e) => {
      e.preventDefault(); // keep the keyboard up
      e.stopPropagation();
    });
    pill.addEventListener('click', (e) => {
      const b = e.target.closest('[data-ink-tx]');
      if (!b || !ed) return;
      e.stopPropagation();
      const k = b.dataset.inkTx;
      if (k === 'mv') return;
      if (k === 'ok') return T.close();
      const W = Ink.W.tx;
      let i = W.indexOf(ed.z);
      if (i < 0) i = W.reduce((bi, v, j) => (Math.abs(v - ed.z) < Math.abs(W[bi] - ed.z) ? j : bi), 0);
      i = Math.max(0, Math.min(W.length - 1, i + (k === 'up' ? 1 : -1)));
      ed.z = W[i];
      Ink.set({ tx: Object.assign({}, Ink.prefs().tx, { z: ed.z }) });
      layEditor();
      el.focus();
    });
    /* The side handles and the grip: pointer drags (finger, mouse, pencil) that keep the keyboard up. All of it
       stays in ed until T.close, so typing, moving and resizing are one undo step and Esc drops them together. */
    const grab = (node, onMove) => {
      node.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
      node.addEventListener('pointerdown', (e) => {
        if (!ed || ed.el !== el || (e.pointerType === 'mouse' && e.button !== 0)) return;
        e.preventDefault(); // the box keeps the focus and the keyboard
        e.stopPropagation();
        try {
          node.setPointerCapture(e.pointerId);
        } catch (er) {}
        const g = { id: e.pointerId, r: el.parentNode.getBoundingClientRect(), x0: e.clientX, y0: e.clientY, ax: ed.ax, ay: ed.ay };
        ed.drag = g;
        node.classList.add('on');
        const mv = (ev) => {
          if (ev.pointerId !== g.id || !ed || ed.drag !== g) return;
          ev.preventDefault();
          ev.stopPropagation();
          if (!g.go && Math.hypot(ev.clientX - g.x0, ev.clientY - g.y0) < 4) return;
          g.go = true;
          onMove(g, ev);
          layEditor();
        };
        const up = (ev) => {
          if (ev.pointerId !== g.id) return;
          ev.stopPropagation();
          node.removeEventListener('pointermove', mv);
          node.removeEventListener('pointerup', up);
          node.removeEventListener('pointercancel', up);
          node.classList.remove('on');
          try {
            node.releasePointerCapture(g.id);
          } catch (er) {}
          if (!ed || ed.drag !== g) return;
          ed.drag = null;
          if (document.activeElement !== el) el.focus({ preventScroll: true });
          keepInView();
        };
        node.addEventListener('pointermove', mv);
        node.addEventListener('pointerup', up);
        node.addEventListener('pointercancel', up);
      });
    };
    // a side: the edge opposite stays; at least max(1500, 2z) wide, at most the page (and the part in view)
    for (const h of hs)
      grab(h, (g, ev) => {
        const d = ed.dd || ed.d;
        const [L, R] = ed.bx;
        const ux = ((ev.clientX - g.r.left) / g.r.width) * UN;
        const right = h.classList.contains('s') === (d === 'r');
        const lo = Math.max(100, (ed.vis && ed.vis[0]) || 0), hi = Math.min(UN - 100, ed.vis ? ed.vis[1] : UN);
        const fw = Math.min(UN - 200, Math.max(Math.max(1500, 2 * ed.z), right ? Math.min(ux, hi) - L : R - Math.max(ux, lo)));
        ed.fw = fw;
        ed.ax = right ? (d === 'r' ? L + fw : L) : d === 'r' ? R : R - fw;
        ed.rs = true;
      });
    // the grip: the whole box, kept on the page; the first drag freezes the width so it moves as one object
    grab(pill.querySelector('[data-ink-tx="mv"]'), (g, ev) => {
      const d = ed.dd || ed.d;
      // frozen at the width the box would be saved with (its longest line), so its lines stay as they are
      if (!ed.fw) ed.fw = T.textItem((el.innerText || el.textContent || '').replace(/\s+$/, '') || ' ', ed.ax, ed.ay, ed.z, ed.c, d, T.measure(ed.z), ed.vis).w;
      const fw = ed.fw;
      const dx = ((ev.clientX - g.x0) / g.r.width) * UN, dy = ((ev.clientY - g.y0) / g.r.height) * UN;
      const L = Math.max(100, Math.min(UN - 100 - fw, (d === 'r' ? g.ax - fw : g.ax) + dx));
      ed.ax = d === 'r' ? L + fw : L;
      ed.ay = Math.max(0, Math.min(UN - (el.offsetHeight / g.r.height) * UN, g.ay + dy));
      ed.mv = true;
    });
    el.focus();
    caretEnd(el);
    keepInView();
  }
  function caretEnd(el) {
    try {
      const r = document.createRange();
      r.selectNodeContents(el);
      r.collapse(false);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
    } catch (e) {}
  }
  /* Size, place and colour the editor like the box it will become. */
  function layEditor() {
    if (!ed) return;
    const { el, pill } = ed;
    const pg = el.parentNode;
    if (!pg) return;
    const W = pg.offsetWidth || 400;
    const d = T.dirOf(el.textContent) || ed.d;
    // a box with a set width keeps its place when the words change direction: the anchor goes to the other edge
    if (ed.fw && ed.dd && ed.dd !== d) ed.ax += d === 'r' ? ed.fw : -ed.fw;
    ed.dd = d;
    const fs = (ed.z / UN) * W;
    const maxW = wrapW(ed.ax, d, ed.vis);
    // its own width (as wide as the words, up to the room towards the page's edge), or the width set by hand
    const wd = ed.fw ? { width: (ed.fw / UN) * W + 'px', maxWidth: 'none' } : { width: 'max-content', maxWidth: (maxW / UN) * W + 'px' };
    Object.assign(el.style, wd, { fontSize: fs + 'px', color: colHex(ed.c), top: ed.ay / 100 + '%', direction: d === 'r' ? 'rtl' : 'ltr', textAlign: 'start' });
    const wU = ed.fw || (el.offsetWidth / W) * UN;
    let left = d === 'r' ? ed.ax - wU : ed.ax;
    left = Math.max(100, Math.min(UN - 100 - wU, left));
    el.style.left = left / 100 + '%';
    pill.style.left = (d === 'r' ? left + wU : left) / 100 + '%';
    pill.style.top = ed.ay / 100 + '%';
    pill.classList.toggle('rtl', d === 'r');
    // the box's two edges in page units (the words' own width), and a handle on each at mid-height
    const cw = (el.clientWidth / W) * UN;
    ed.bx = ed.fw ? [left, left + ed.fw] : d === 'r' ? [left + wU - cw, left + wU] : [left, left + cw];
    const top = `calc(${ed.ay / 100}% + ${el.offsetHeight / 2 - 3}px)`;
    for (const h of ed.hs) {
      const right = h.classList.contains('s') === (d === 'r');
      h.style.left = ed.bx[right ? 1 : 0] / 100 + '%';
      h.style.top = top;
      h.classList.toggle('r', right);
    }
  }
  function keepInView() {
    const vv = window.visualViewport;
    const go = () => {
      if (!ed) return;
      const r = ed.el.getBoundingClientRect();
      const h = (vv && vv.height) || window.innerHeight;
      const top = (vv && vv.offsetTop) || 0;
      const c = ctx();
      const sc = c && c.sc;
      if (!sc) return;
      if (r.bottom > top + h - 12) sc.scrollBy(0, r.bottom - (top + h - 12) + 8);
      else if (r.top < top + 70) sc.scrollBy(0, r.top - (top + 70));
    };
    setTimeout(go, 50);
    if (vv && !ed.vv) {
      ed.vv = () => setTimeout(go, 60);
      vv.addEventListener('resize', ed.vv);
    }
  }
  /* The box as an item: wrapped lines (ls), kept as typed. fw (units): the width set by hand, then w is the box's
     width (and fw: 1), else w is its longest line. */
  T.textItem = (tx, ax, ay, z, c, d, measure, vis, fw) => {
    fw = fw ? Math.min(UN - 200, rnd(fw)) : 0;
    const maxW = fw || wrapW(ax, d, vis);
    const ls = T.wrap(tx, maxW, measure);
    while (ls.length && !ls[ls.length - 1].trim()) ls.pop();
    const w = fw || Math.min(UN - 200, Math.ceil(Math.max(1, ...ls.map((s) => measure(s))) + z * 0.1));
    let x = d === 'r' ? ax - w : ax;
    x = Math.max(100, Math.min(UN - 100 - w, x));
    const it = { t: 'tx', c, z, x: rnd(x), y: rnd(ay), w: rnd(w), d, tx, ls };
    if (fw) it.fw = 1;
    return it;
  };
  /* Close the editor: save it, or (drop) leave the page as it was. An empty box leaves nothing. */
  T.close = (drop) => {
    const e = ed;
    if (!e) return false;
    ed = null;
    if (e.vv && window.visualViewport) window.visualViewport.removeEventListener('resize', e.vv);
    if (e.md) document.removeEventListener('mousedown', e.md, true);
    const tx = (e.el.innerText || e.el.textContent || '').replace(/ /g, ' ').replace(/\s+$/, '').replace(/^\n+/, '').slice(0, Ink.CAP.chars);
    e.el.remove();
    e.pill.remove();
    for (const h of e.hs) h.remove();
    if (e.it) for (const x of elsOf(e.p, [e.it.i])) x.style.visibility = '';
    if (drop) return true;
    const d = T.dirOf(tx) || e.d;
    if (!tx.trim()) {
      if (e.it) step(e.p, { rm: [e.it.i], add: [], label: 'del' });
      return true;
    }
    // nothing changed: no words, no size, not moved, not resized
    const same = e.it && tx === e.tx0 && e.z === e.it.z;
    if (same && !e.mv && !e.rs) return true;
    // the book is taken now (notes67 bug climb): closing the reader while the font loads must not drop the words
    // nor put them in the next book opened
    const bk = book();
    // its session and page shape too (notes67 bug climb r2): a font that comes after the next book opened must not
    // give this page that book's shape nor an undo step there
    const c0 = ctx();
    const ar = arOf(e.p);
    const save = () => {
      const it = T.textItem(tx, e.ax, e.ay, e.z, e.c, d, T.measure(e.z), e.vis, e.fw);
      it.i = e.it ? e.it.i : T.withIds([{}], Ink.get(bk, e.p) || { s: [] })[0].i;
      const short = tx.replace(/\s+/g, ' ').slice(0, 24);
      Ink.apply(bk, e.p, { rm: e.it ? [e.it.i] : [], add: [it], label: same ? (e.rs ? 'size' : 'move') : 'tx:' + short, ar, step: ctx() === c0 });
      if (!ctx()) Ink.flush(); // the reader closed meanwhile: written now
    };
    // the lines are measured in the page's own font: wait for its letters (Arabic is a subset of its own); already
    // there (as while typing), saved at once, so a closing reader still writes it
    const fs = document.fonts;
    const spec = `500 ${e.z}px ${fontFam()}`;
    let ready = false;
    try {
      ready = !fs || !fs.load || (fs.check && fs.check(spec, tx));
    } catch (err) {}
    if (ready) save();
    else fs.load(spec, tx).then(save, save);
    return true;
  };
  T.editing = () => !!ed;
  const text = {
    touch: 'pan',
    cursor: 'text',
    leave() {
      T.close();
    },
    tap(pt) {
      if (ed) return T.close();
      const doc = docOf(pt.p);
      const r = 14 * unitsPerPx(pt);
      const hit = (doc.s || []).filter((it) => it.t === 'tx' && T.near(it, doc.ar, pt.x, pt.y, r)).pop();
      openEditor(pt.p, hit || null, pt);
    },
    down() {},
    move() {},
    up() {}, // a mouse drag with the text tool makes nothing (a tap comes to tap)
    cancel() {},
    deco(p, el) {
      if (ed && ed.p === p && el && !ed.el.isConnected) {
        el.appendChild(ed.el);
        for (const h of ed.hs) el.appendChild(h);
        el.appendChild(ed.pill);
        layEditor();
      }
    },
  };

  /* ---- the keyboard and the back button (called by the core) ---- */
  T.back = () => {
    if (ed) return T.close(), true;
    if (Ink.sel()) return clearSel(), true;
    return false;
  };
  T.key = (e) => {
    const r = keyIn(e);
    if (r && e.preventDefault) e.preventDefault();
    return r;
  };
  const keyIn = (e) => {
    if (ed) return false;
    const k = e.key;
    const mod = e.ctrlKey || e.metaKey;
    const s = Ink.sel();
    if (mod && !e.shiftKey && (k === 'c' || k === 'C') && s) return T.act('copy'), true;
    if (mod && !e.shiftKey && (k === 'v' || k === 'V') && clip) return T.paste(), true;
    if (mod && !e.shiftKey && (k === 'd' || k === 'D') && s) return T.act('dup'), true;
    if ((k === 'Delete' || k === 'Backspace') && s) return T.act('del'), true;
    if (k === 'Escape' && s) return clearSel(), true;
    if (s && /^Arrow/.test(k)) {
      const items = selItems();
      if (!items.length) return false;
      const ar = arOf(s.p);
      const n = e.shiftKey ? 200 : 40;
      const dd = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -fY(n, ar)], ArrowDown: [0, fY(n, ar)] }[k];
      const [dx, dy] = T.clampMove(T.boxOf(items, ar), dd[0], dd[1]);
      if (!dx && !dy) return true;
      step(s.p, { rm: items.map((it) => it.i), add: items.map((it) => T.moved(it, dx, dy)), label: 'move' });
      Ink.select(s.p, items.map((it) => it.i));
      drawSel();
      return true;
    }
    return false;
  };

  /* The dot recolours the selection while the lasso is on; a changed document redraws the box. */
  Ink.on((what) => {
    if (what === 'tool') {
      const pr = Ink.prefs();
      if (pr.tool !== 'tx' && ed) T.close();
      if (pr.tool !== 'las') {
        if (Ink.sel() && pr.tool !== 'las') clearSel();
        return;
      }
      // the dot while the lasso is on sets prefs.lasC (ink-ui.js): a new colour recolours the selection
      const c = pr.lasC;
      if (Ink.sel() && c != null && String(c) !== String(selC)) {
        selC = c;
        T.recolour(c);
      } else selC = c;
    } else if (what === 'doc' || what === 'sel') {
      if (!g) setTimeout(drawSel, 0);
    } else if (what === 'mode') {
      T.close();
      if (Ink.sel()) clearSel();
      unring();
    }
  });

  T.lasso = lasso;
  T.shapes = shapes;
  T.text = text;
  Ink.tool('las', lasso);
  Ink.tool('tx', text);
  Ink.tool('sh', shapes);
  Ink.tool('erp', eraser);
})();
