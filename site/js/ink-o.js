/* «خط إيدي يبان للحلقة»: the circle's ink by other members in the reader (spec .ui-climb/notes39/ink-share/spec.md).
   Read-only. The circle copies live in col 'ink' (S.ink, id <uid>~<book>~<page>, the same body as my private page
   doc: { b, page, by, at, v: 1, ar, s, th?, thb? }); my own copy (by === S.me) is never drawn here: ink.js draws mine.

   Each page's overlay (.pg-ov[data-p]) gets one layer svg.ink-o before my two (mine on top): the highlighter strokes
   in a tinted group under the pen strokes, as ink.js paints mine. Who drew it: a small face at the start-top corner
   of the ink, quiet until touched like friends' highlights; a tap opens a small card «خط إيدي ⁨سارة⁩ • ص ١٢».
   What shows follows the eye panel (kind 'ink' in rdMarksF.hk, the people in hp, «بتاعي بس» / «صفحة نضيفة») and
   «من غير حرق» (pages past my reach wait, counted in #rd-ahead). reader.js calls faces / mount from drawOverlay,
   spans from marksMap, ahead from aheadUi, card from its click handler. */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const S = A.S;
  const D = A.D;
  const InkO = (A.InkO = {});
  const UN = 10000;
  const NS = 'http://www.w3.org/2000/svg';

  const r1 = (v) => Math.round(v * 10) / 10;
  const arOf = (d) => +(d && d.ar) || 1414;
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
  const isHex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
  const isHL = (c) => typeof c === 'number' || (typeof c === 'string' && /^\d$/.test(c));
  const Ink = () => A.Ink;
  /* a colour on the page: the highlighter's by number, my own hex as picked, a named ink as its CSS token (ink.css,
     so the paper's colour recolours it), 'k' the paper's own ink */
  const cssCol = (c) => {
    const I = Ink();
    if (isHL(c)) return (I && (I.HL[+c] || I.HL[0])) || '#f5c542';
    if (isHex(c)) return c;
    return c === 'k' || !(I && I.PEN[c]) ? 'var(--pg-ink)' : `var(--ink-${c})`;
  };
  const txLines = (it) => (Array.isArray(it.ls) && it.ls.length ? it.ls : String(it.tx || '').split('\n'));
  const pathD = (segs) => segs.map((s) => (s[0] === 'Z' ? 'Z' : s[0] + s.slice(1).join(' '))).join('');
  const quadD = (qs) => qs.map((q) => `M${q[0][0]} ${q[0][1]}L${q[1][0]} ${q[1][1]}L${q[2][0]} ${q[2][1]}L${q[3][0]} ${q[3][1]}Z`).join('');
  /* One item as SVG (true units: x out of 10000, y × ar / 1000), the shapes ink.js draws mine with, no ids (the lasso
     and the eraser look for mine by data-i). */
  function svgOf(it, ar) {
    const I = Ink();
    const col = cssCol(it.c);
    if (it.t === 'tx') {
      const z = +it.z || 300;
      const rtl = it.d !== 'l';
      const x = r1(rtl ? (+it.x || 0) + (+it.w || 0) : +it.x || 0);
      const top = ((+it.y || 0) * ar) / 1000;
      const ts = txLines(it).map((ln, i) => `<tspan x="${x}" y="${r1(top + (i * 1.5 + 1.05) * z)}">${esc(ln)}</tspan>`).join('');
      return `<text style="fill:${col};font-size:${z}px" direction="${rtl ? 'rtl' : 'ltr'}">${ts}</text>`;
    }
    const d = pathD(I.segs(it, ar));
    if (!d) return '';
    if (it.t === 'pen' && it.tip === 'n') return `<g style="fill:${col};stroke:${col}"><path d="${quadD(I.quads(it, ar))}" stroke="none"/><path d="${d}" fill="none" stroke-width="${r1((+it.w || 64) * 0.12)}"/></g>`;
    const cap = it.t === 'hl' && it.sn ? ' stroke-linecap="butt"' : '';
    const op = it.t === 'pen' && it.tip === 'c' ? ' opacity="0.62"' : '';
    return `<path d="${d}" style="stroke:${col}" stroke-width="${+it.w || 28}"${cap}${op}/>`;
  }

  /* ---------------- what shows ---------------- */
  const hasInk = (d) => d && Array.isArray(d.s) && d.s.length > 0 && d.page >= 1;
  /* Others' docs for book b (all of them, before the eye panel and «من غير حرق»). */
  InkO.all = (b) => {
    const out = [];
    if (!b || D.isPrivate(b) || !S.ink) return out;
    for (const d of S.ink.values()) if (d && d.b === b && d.by && d.by !== S.me && hasInk(d)) out.push(d);
    return out.sort((x, y) => x.page - y.page || String(x.at || '').localeCompare(String(y.at || '')));
  };
  /* Kept back by «من غير حرق»: a page I haven't reached yet. */
  InkO.spoiler = (d) => !!(A.V.noSpoil && A.V.noSpoil() && d.page > D.reach(d.b));
  /* Does this doc show on the pages now? The eye panel's kind 'ink' and people, its presets, «من غير حرق». */
  InkO.shows = (d) => {
    const R = A.R;
    const v = R && R.marksPref ? R.marksPref() : 'all';
    if (v === 'none' || v === 'mine') return false;
    if (v === 'custom') {
      const f = R.marksF();
      if (f.hk.includes('ink') || f.hp.includes(d.by)) return false;
    }
    return !InkO.spoiler(d);
  };
  InkO.list = (b, p) => InkO.all(b).filter((d) => (p == null || d.page === p) && InkO.shows(d));
  /* How many pages of others' ink wait past my reach, up to page `to` («من غير حرق», #rd-ahead). */
  InkO.ahead = (b, reach, to) => (A.V.noSpoil && A.V.noSpoil() ? InkO.all(b).filter((d) => d.page > reach && d.page <= to).length : 0);
  /* The band each page keeps after «تم» (reader.js marksMap): their ink and the face above it. */
  InkO.spans = (b, add) => {
    for (const d of InkO.list(b)) {
      const bb = Ink().bbox(d);
      add(d.page, Math.max(0, bb[1] / UN - 0.015), Math.min(1, bb[3] / UN));
    }
  };

  /* ---------------- on the page ---------------- */
  const cache = new Map(); // `${book}~${page}` → { sig, el }
  function layer(b, p, docs) {
    const key = b + '~' + p;
    const sig = docs.map((d) => `${d.id}|${d.at}|${d.s.length}|${d.ar}`).join(',');
    let c = cache.get(key);
    if (c && c.sig === sig) return c.el;
    const el = (c && c.el) || document.createElementNS(NS, 'svg');
    el.setAttribute('class', 'ink-o');
    el.setAttribute('preserveAspectRatio', 'none');
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('focusable', 'false');
    const ar = arOf(docs[0]);
    el.setAttribute('viewBox', `0 0 ${UN} ${10 * ar}`);
    // a doc made on a page measured a little differently still covers the same page
    const wrap = (d, inner) => (inner && arOf(d) !== ar ? `<g transform="scale(1 ${r1((ar / arOf(d)) * 10000) / 10000})">${inner}</g>` : inner);
    const hl = docs.map((d) => wrap(d, d.s.filter((it) => it && it.t === 'hl').map((it) => svgOf(it, arOf(d))).join(''))).join('');
    const pen = docs.map((d) => wrap(d, d.s.filter((it) => it && it.t !== 'hl').map((it) => svgOf(it, arOf(d))).join(''))).join('');
    el.innerHTML = `<g class="ink-o-hl">${hl}</g><g class="ink-o-pen">${pen}</g>`;
    cache.set(key, { sig, el });
    return el;
  }
  /* The faces (HTML, into the overlay with the other marks). x0 / x1: the ink's two sides, the start one picked by
     the book's direction in CSS. */
  InkO.faces = (p, b) => {
    let html = '';
    for (const d of InkO.list(b, p)) {
      const bb = Ink().bbox(d);
      const nm = D.name(d.by);
      const lit = pop && pop.id === d.id ? ' lit' : '';
      const cl = (v) => U.clamp(v / 100, 1.5, 98.5);
      html += `<button class="inko-f oth${lit}" data-act="inko" data-id="${U.esc(d.id)}" style="--x0:${cl(bb[0])}%;--x1:${cl(bb[2])}%;top:${U.clamp(bb[1] / 100, 1.5, 98.5)}%" aria-label="${U.esc(L(`خط إيدي ⁨${nm}⁩ • ص ${L.num(d.page)}`, `⁨${nm}⁩’s handwriting • p. ${d.page}`, `خط يد ⁨${nm}⁩ • ص ${L.num(d.page)}`))}">${D.avatar(d.by, 'xs')}</button>`;
    }
    return html;
  };
  /* The layer, first in the overlay (before my own two, so mine is on top). */
  InkO.mount = (p, ov, b) => {
    if (!ov) return;
    try {
      const docs = InkO.list(b, p);
      const old = ov.querySelector(':scope > svg.ink-o');
      if (!docs.length) {
        if (old) old.remove();
        return;
      }
      const el = layer(b, p, docs);
      if (old && old !== el) old.remove();
      if (ov.firstChild !== el) ov.insertBefore(el, ov.firstChild);
    } catch (e) {
      console.warn('ink-o mount', e);
    }
  };

  /* ---------------- the card ---------------- */
  let pop = null; // { el, id, face }
  InkO.closeCard = () => {
    if (!pop) return;
    pop.el.remove();
    if (pop.face) pop.face.classList.remove('lit');
    pop = null;
  };
  InkO.cardOpen = () => (pop ? pop.id : null);
  InkO.card = (face) => {
    const id = face && face.dataset.id;
    const again = pop && pop.id === id;
    InkO.closeCard();
    if (again) return; // a second tap on the same face closes it
    const d = S.ink && S.ink.get(id);
    if (!d) return;
    const nm = D.name(d.by);
    const el = document.createElement('div');
    el.className = 'inko-pop';
    el.setAttribute('role', 'dialog');
    const pen = A.InkUI && A.InkUI.ic ? A.InkUI.ic('ink', 'inko-ic') : '';
    el.innerHTML = `${D.avatar(d.by, 'sm')}${pen}<span>${L(`خط إيدي <bdi>${U.esc(nm)}</bdi> • ص ${L.num(d.page)}`, `<bdi>${U.esc(nm)}</bdi>’s handwriting • p. ${d.page}`, `خط يد <bdi>${U.esc(nm)}</bdi> • ص ${L.num(d.page)}`)}</span>`;
    (face.closest('.rd') || document.body).appendChild(el); // in the reader: the paper's colours (night paper too)
    el.addEventListener('click', (e) => e.stopPropagation()); // a tap on the card itself leaves the reader's bars alone
    const r = face.getBoundingClientRect();
    const W = el.offsetWidth, H = el.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;
    // above the face, else under it; its arrow points at the face
    let top = r.top - H - 10, side = 't';
    if (top < 8) (top = r.bottom + 10), (side = 'b');
    top = U.clamp(top, 8, vh - H - 8);
    const left = U.clamp(r.left + r.width / 2 - W / 2, 8, vw - W - 8);
    Object.assign(el.style, { left: left + 'px', top: top + 'px' });
    el.dataset.side = side;
    el.style.setProperty('--ax', U.clamp(r.left + r.width / 2 - left - 6, 10, W - 22) + 'px');
    face.classList.add('lit');
    pop = { el, id, face };
    const away = (e) => {
      if (!pop || pop.el !== el) return document.removeEventListener('pointerdown', away, true);
      if (el.contains(e.target)) return;
      if (e.target.closest && e.target.closest('.inko-f')) return document.removeEventListener('pointerdown', away, true); // another face: its own tap
      InkO.closeCard();
      document.removeEventListener('pointerdown', away, true);
      // the tap that closes the card does only that (it would hide the reader's bars, or open what is under it)
      const eat = (ev) => {
        ev.stopPropagation();
        ev.preventDefault();
        document.removeEventListener('click', eat, true);
      };
      document.addEventListener('click', eat, true);
      setTimeout(() => document.removeEventListener('click', eat, true), 500);
    };
    setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
  };
})();
