'use strict';

// Executed in the page. No CSS mutations or screenshots. Values/rects are CSS pixels.
async function measure({ ellipsis }) {
  const violations = [], skipped = [], metrics = {};
  const round = (n) => Math.round(n * 100) / 100;
  const rect = (r) => ({ x: round(r.left), y: round(r.top), w: round(r.width), h: round(r.height) });
  metrics.layout = { scrollX, scrollY, nodes: Object.fromEntries(['#app', '.shell', '.main', '#hud', '#nav', '#screen', '.bookpage', '.bp-title', '.bp-au'].flatMap((s) => {
    const e = document.querySelector(s);
    return e ? [[s, { ...rect(e.getBoundingClientRect()), opacity: getComputedStyle(e).opacity, visibility: getComputedStyle(e).visibility }]] : [];
  })) };
  const selector = (e) => {
    if (e.id) return '#' + CSS.escape(e.id);
    const parts = [];
    for (let n = e; n && n !== document.documentElement; n = n.parentElement) {
      if (n.id) { parts.unshift('#' + CSS.escape(n.id)); break; }
      let s = n.localName;
      if (n.classList.length) s += '.' + [...n.classList].slice(0, 2).map((c) => CSS.escape(c)).join('.');
      if (n.parentElement) s += ':nth-of-type(' + ([...n.parentElement.children].filter((x) => x.localName === n.localName).indexOf(n) + 1) + ')';
      parts.unshift(s);
    }
    return parts.join(' > ') || e.localName;
  };
  const intersect = (a, b) => {
    const left = Math.max(a.left, b.left), top = Math.max(a.top, b.top);
    const right = Math.min(a.right, b.right), bottom = Math.min(a.bottom, b.bottom);
    return right > left && bottom > top ? { left, top, right, bottom, width: right - left, height: bottom - top } : null;
  };
  const viewport = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
  const clip = (e, r = e.getBoundingClientRect()) => {
    if (!r.width || !r.height) return null;
    let c = intersect(r, viewport);
    for (let n = e; n && c; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility !== 'visible' || +s.opacity === 0 || n.hidden) return null;
      if (n !== e && /hidden|clip|auto|scroll/.test(s.overflowX + s.overflowY)) {
        const nr = n.getBoundingClientRect();
        const box = { left: /hidden|clip|auto|scroll/.test(s.overflowX) ? nr.left + n.clientLeft : -Infinity,
          right: /hidden|clip|auto|scroll/.test(s.overflowX) ? nr.left + n.clientLeft + n.clientWidth : Infinity,
          top: /hidden|clip|auto|scroll/.test(s.overflowY) ? nr.top + n.clientTop : -Infinity,
          bottom: /hidden|clip|auto|scroll/.test(s.overflowY) ? nr.top + n.clientTop + n.clientHeight : Infinity };
        c = intersect(c, box);
      }
    }
    return c;
  };
  const sheets = [...document.querySelectorAll('.sheet-wrap.in .sheet')].filter((e) => clip(e));
  const reader = document.querySelector('#reader .rd');
  const active = sheets.at(-1) || (reader && clip(reader) ? reader : document.getElementById('app')) || document.body;
  const painted = (e, r) => {
    const c = clip(e, r);
    if (!c) return false;
    // Five samples avoid counting text entirely covered by a panel, toast or opaque rail.
    return [0.1, 0.3, 0.5, 0.7, 0.9].some((f) => {
      const top = document.elementFromPoint(c.left + c.width * f, c.top + c.height / 2);
      return top && (e === top || e.contains(top) || (top.contains(e) && top === e.parentElement));
    });
  };
  const report = (type, e, value, expected, r = e.getBoundingClientRect(), detail) => {
    violations.push({ type, selector: selector(e), value, expected, rect: rect(r), text: (e.textContent || e.value || e.getAttribute('aria-label') || '').trim().slice(0, 110), ...(detail ? { detail } : {}) });
  };
  const roots = [...new Set([document.documentElement, document.scrollingElement, document.getElementById('screen'),
    ...(reader && clip(reader) ? [document.getElementById('rd-scroll')] : []), ...sheets.slice(-1)].filter(Boolean))];
  for (const e of roots) if (e.scrollWidth > e.clientWidth) report('overflow', e, { scrollWidth: e.scrollWidth, clientWidth: e.clientWidth, excess: e.scrollWidth - e.clientWidth }, 'scrollWidth <= clientWidth');

  const bars = [...document.querySelectorAll('#nav, #reader .rd-top, #reader .rd-bot, #rd-hint')].filter((e) => clip(e) && /fixed|sticky|absolute/.test(getComputedStyle(e).position));
  const textElements = [...active.querySelectorAll('*')].filter((e) => !e.closest('svg, canvas, script, style, noscript') && [...e.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim()));
  const overlaps = new Set();
  const checkOverlap = (e, ranges) => {
    for (const bar of bars) {
      if (bar.contains(e) || e.contains(bar)) continue;
      for (const tr of ranges) {
        const c = clip(e, tr), overlap = c && intersect(c, bar.getBoundingClientRect());
        const key = selector(e) + '|' + selector(bar);
        // A panel drawn above a rail may intersect it geometrically without being covered by it.
        const covered = overlap && [0.2, 0.5, 0.8].some((f) => {
          const top = document.elementFromPoint(overlap.left + overlap.width * f, overlap.top + overlap.height / 2);
          return top && (top === bar || bar.contains(top));
        });
        if (covered && overlap.width > 1 && overlap.height > 1 && !overlaps.has(key)) {
          overlaps.add(key);
          report('bar-overlap', e, { bar: selector(bar), intersection: rect(overlap) }, 'Content outside reader bars/tab bar', tr);
        }
      }
    }
  };
  const all = [active, ...active.querySelectorAll('*')].filter((e) => !e.closest('svg, script, style'));
  const textEscapes = (e, x, y) => {
    const r = e.getBoundingClientRect(), visible = clip(e, r);
    if (!visible) return false;
    const left = r.left + e.clientLeft, top = r.top + e.clientTop;
    const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    for (let node; (node = walker.nextNode());) {
      if (!node.textContent.trim() || node.parentElement.closest('svg,script,style')) continue;
      if (getComputedStyle(node.parentElement).visibility !== 'visible') continue;
      const range = document.createRange(); range.selectNodeContents(node);
      for (const tr of range.getClientRects()) {
        if (!tr.width || !tr.height) continue;
        if (x && tr.bottom > visible.top && tr.top < visible.bottom && (tr.left < left - 1 || tr.right > left + e.clientWidth + 1)) return true;
        if (y && tr.right > visible.left && tr.left < visible.right && (tr.top < top - 1 || tr.bottom > top + e.clientHeight + 1)) return true;
      }
    }
    return false;
  };
  for (const e of all) {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (!clip(e, r)) continue;
    const hasText = (e.textContent || '').trim();
    const clippedX = e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && /hidden|clip/.test(s.overflowX);
    const clamped = s.webkitLineClamp !== 'none' && +s.webkitLineClamp > 0 && e.scrollHeight > e.clientHeight + 1;
    const clippedY = e.clientHeight > 0 && e.scrollHeight > e.clientHeight + 1 && /hidden|clip/.test(s.overflowY) && !e.children.length;
    if (hasText && (clippedX || clamped || clippedY) && painted(e, r) && textEscapes(e, clippedX, clamped || clippedY)) {
      const allow = ellipsis.find((x) => e.matches(x.selector));
      if (allow) skipped.push({ check: 'clipping', selector: selector(e), reason: allow.reason, rect: rect(r) });
      else report('clipping', e, { scrollWidth: e.scrollWidth, clientWidth: e.clientWidth, scrollHeight: e.scrollHeight, clientHeight: e.clientHeight,
        excessX: clippedX ? e.scrollWidth - e.clientWidth : 0, excessY: clamped || clippedY ? e.scrollHeight - e.clientHeight : 0,
        textOverflow: s.textOverflow, lineClamp: s.webkitLineClamp }, 'No unintended text clipping', r);
    }
  }

  // Resolve CSS colours through the canvas parser, including modern colour syntaxes.
  const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  ctx.canvas.width = ctx.canvas.height = 1;
  const rgba = (color) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const c = ctx.getImageData(0, 0, 1, 1).data;
    return [c[0], c[1], c[2], c[3] / 255];
  };
  const over = (a, b) => {
    const alpha = a[3] + b[3] * (1 - a[3]);
    return alpha ? [0, 1, 2].map((i) => (a[i] * a[3] + b[i] * b[3] * (1 - a[3])) / alpha).concat(alpha) : [0, 0, 0, 0];
  };
  const luminance = (c) => c.slice(0, 3).map((x) => x / 255).map((x) => x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4).reduce((n, x, i) => n + x * [0.2126, 0.7152, 0.0722][i], 0);
  const backgrounds = (e, r) => {
    let color = [0, 0, 0, 0];
    for (let n = e; n; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.mixBlendMode !== 'normal' || s.filter !== 'none' || s.backdropFilter !== 'none' || +s.opacity < 1) return { skip: 'opacity/filter/blending requires composited pixels at ' + selector(n) };
    }
    const c = clip(e, r);
    const stack = c ? document.elementsFromPoint(c.left + c.width / 2, c.top + c.height / 2) : [];
    // Hit-test paint order also includes positioned siblings behind the text; ancestry alone misses them.
    const index = stack.indexOf(e);
    const behind = index >= 0 ? stack.slice(index) : [e, ...stack.filter((n) => !e.contains(n))];
    for (const n of [...new Set(behind)]) {
      const s = getComputedStyle(n);
      if (n.matches('img, canvas, video') && color[3] < 0.999) return { skip: 'raster/video background at ' + selector(n) };
      if (s.backgroundImage !== 'none' && color[3] < 0.999) return { skip: 'image/gradient background at ' + selector(n) };
      if (s.mixBlendMode !== 'normal' || s.filter !== 'none' || s.backdropFilter !== 'none' || +s.opacity < 1) return { skip: 'opacity/filter/blending requires composited pixels at ' + selector(n) };
      for (const pseudo of ['::before', '::after']) {
        const ps = getComputedStyle(n, pseudo);
        if (ps.content !== 'none' && ps.backgroundImage !== 'none') return { skip: 'image/gradient on ' + pseudo + ' at ' + selector(n) };
      }
      color = over(color, rgba(s.backgroundColor));
      if (color[3] >= 0.999) return { color };
    }
    // Transparent root uses Chromium's default white canvas.
    return { color: over(color, [255, 255, 255, 1]) };
  };

  for (const e of textElements) {
    const s = getComputedStyle(e), size = parseFloat(s.fontSize);
    const ranges = [];
    for (const node of e.childNodes) if (node.nodeType === Node.TEXT_NODE && node.textContent.trim()) {
      const range = document.createRange();
      range.selectNodeContents(node);
      ranges.push(...range.getClientRects());
    }
    checkOverlap(e, ranges);
    const r = ranges.find((r) => painted(e, r));
    if (!r) continue;
    if (size < 13 - 0.01) report('font-size', e, round(size), '>= 13px', r);
    const bg = backgrounds(e, r);
    if (bg.skip) skipped.push({ check: 'contrast', selector: selector(e), reason: bg.skip, rect: rect(r) });
    else {
      const fg = over(rgba(s.color), bg.color), a = luminance(fg), b = luminance(bg.color);
      const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      const large = size >= 24 || (size >= 18.66 && parseInt(s.fontWeight, 10) >= 700);
      const min = large ? 3 : 4.5;
      if (ratio < min) report('contrast', e, { ratio: round(ratio), rawRatio: ratio, color: s.color, background: bg.color.map(round), fontSize: size, fontWeight: s.fontWeight }, `>= ${min}:1`, r);
    }
  }

  const union = (a, b) => ({ left: Math.min(a.left, b.left), top: Math.min(a.top, b.top), right: Math.max(a.right, b.right), bottom: Math.max(a.bottom, b.bottom), width: Math.max(a.right, b.right) - Math.min(a.left, b.left), height: Math.max(a.bottom, b.bottom) - Math.min(a.top, b.top) });
  for (const e of active.querySelectorAll('button, a[href], [data-act], input, textarea, select, label')) {
    if (e.matches(':disabled') || getComputedStyle(e).pointerEvents === 'none') continue;
    // Labels for hidden file inputs are the actual actionable element; ordinary labels aren't targets.
    if (e.localName === 'label' && !e.control) continue;
    if (e.localName === 'label' && e.control && clip(e.control)) continue; // measured with its input
    let r = e.getBoundingClientRect();
    if (!clip(e, r)) continue;
    if (e.labels) for (const label of e.labels) if (clip(label)) r = union(r, label.getBoundingClientRect());
    // Include expanded ::before/::after hit areas only when pointer hit-testing confirms them.
    for (const pseudo of ['::before', '::after']) {
      const s = getComputedStyle(e, pseudo);
      if (!['absolute', 'fixed'].includes(s.position) || s.content === 'none' || s.pointerEvents === 'none') continue;
      const containing = s.position === 'fixed' ? viewport : (getComputedStyle(e).position !== 'static' ? e.getBoundingClientRect() : e.offsetParent?.getBoundingClientRect());
      if (!containing) continue;
      const w = parseFloat(s.width), h = parseFloat(s.height);
      let x = parseFloat(s.left), y = parseFloat(s.top);
      if (!Number.isFinite(x) && Number.isFinite(parseFloat(s.right))) x = containing.right - containing.left - parseFloat(s.right) - w;
      if (!Number.isFinite(y) && Number.isFinite(parseFloat(s.bottom))) y = containing.bottom - containing.top - parseFloat(s.bottom) - h;
      if (![w, h, x, y].every(Number.isFinite)) continue;
      const pr = { left: containing.left + x, top: containing.top + y, right: containing.left + x + w, bottom: containing.top + y + h, width: w, height: h };
      // Edge midpoints count the diameter of round hit areas honestly; corner-only probes reject circles.
      const mx = (pr.left + pr.right) / 2, my = (pr.top + pr.bottom) / 2;
      const probes = [[mx, pr.top + 1], [mx, pr.bottom - 1], [pr.left + 1, my], [pr.right - 1, my], [mx, my]];
      if (probes.every(([x, y]) => { const t = document.elementFromPoint(x, y); return t && (e === t || e.contains(t)); })) r = union(r, pr);
    }
    checkOverlap(e, [r]);
    if (!painted(e, r)) continue;
    if (r.width < 44 - 0.01 || r.height < 44 - 0.01) report('tap-target', e, { width: round(r.width), height: round(r.height) }, '>= 44 x 44px hit area', r);
  }

  if (reader && clip(reader) && innerWidth > innerHeight) {
    const rails = bars.filter((e) => e.matches('#reader .rd-top, #reader .rd-bot')).map((e) => ({ selector: selector(e), ...rect(e.getBoundingClientRect()) }));
    const overlays = bars.filter((e) => e.id === 'rd-hint').map((e) => ({ selector: selector(e), ...rect(e.getBoundingClientRect()) }));
    const intervals = rails.map((r) => [Math.max(0, r.x), Math.min(innerWidth, r.x + r.w)]).sort((a, b) => a[0] - b[0]);
    let width = 0, end = 0;
    for (const [a, b] of intervals) { width += Math.max(0, b - Math.max(a, end)); end = Math.max(end, b); }
    let visibleLines = 0, fullyVisibleLines = 0;
    for (const pg of document.querySelectorAll('#reader .pg')) {
      const r = pg.getBoundingClientRect();
      if (!clip(pg, r)) continue;
      const lines = await window.A.R._lines(+pg.dataset.p);
      const band = window.A.R._band(+pg.dataset.p) || [0, 1];
      for (const l of lines || []) {
        if (l.t < band[0] || l.b > band[1]) continue;
        const lr = { left: r.left + l.x0 * r.width, right: r.left + l.x1 * r.width, top: r.top + l.t * r.height, bottom: r.top + l.b * r.height };
        lr.width = lr.right - lr.left; lr.height = lr.bottom - lr.top;
        const c = clip(pg, lr);
        if (c && painted(pg, lr)) {
          visibleLines++;
          if (Math.abs(c.width - lr.width) < 1 && Math.abs(c.height - lr.height) < 1 && !bars.some((b) => intersect(lr, b.getBoundingClientRect()))) fullyVisibleLines++;
        }
      }
    }
    metrics.sidewaysReader = { viewportWidth: innerWidth, railWidth: round(width), railShare: round(width / innerWidth * 100), rails, overlays, visibleLines, fullyVisibleLines };
  }
  return { violations, skipped, metrics };
}
module.exports = { measure };
