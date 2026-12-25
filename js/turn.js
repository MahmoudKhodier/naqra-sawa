/* «حركة التقليب» (notes73 r14): what the eye sees between two pages when a turn button, an edge tap or a key turns one.
   Fetched by reader.js when a book opens, unless it is turned off or the phone asks for less motion.

   The turn itself is the reader's own and comes first, at once (`go`): the place, the page number, the counting, the
   bars. Then the picture is put back where it was and let go:
     - pages under each other («تمرير»), and from a page to the one facing it: no film (owner, 2026-12-24: the book
       moving under the eye was taken out; scrolling goes straight to the page)
     - page by page: the sheet folds over from the corner by the button; «صفحتين» whole: a leaf over the spine, the next
       pair's other page on its back; either of them zoomed in: the window folds (letters that big rushing past are
       hard on the eye, a fold leaves both texts still). Back: the same film the other way
   The pages in the fold are the reader's own elements, lifted into it with their marks and put back where they were
   (`lift`), so there is nothing to prepare before the tap and nothing to go stale. Two small extras: the strip of a
   page that shows both before and after a zoomed-in turn (`strip`, gone with the film), and a thumbnail of the print
   that shows faintly through the back of a sheet (`idle`; without it the back is bare paper).
   Only transform and opacity move (Web Animations, their keyframes worked out once, at the tap).
   A finger, the wheel, a key or any other move of the pages ends it on the spot (`stop`), everything at rest. */
(() => {
  'use strict';
  const T = {};
  A.Turn = T;
  const css = `
.rd .rd-scroll.pgt-on { scroll-snap-type: none !important; } /* a page lifted out of its place is a snap point gone astray */
.rd { --pgt-ink: 18 20 40; --pgt-hi: rgb(255 255 255 / .75); --pgt-hi2: rgb(255 255 255 / .2); --pgt-k: 1; --pgt-back: color-mix(in srgb, var(--rd-page) 95%, #8a7f6a); }
.rd[data-theme="night"] { --pgt-ink: 0 0 0; --pgt-hi: rgb(255 255 255 / .13); --pgt-hi2: rgb(255 255 255 / .05); --pgt-k: 1.7; --pgt-back: color-mix(in srgb, var(--rd-page) 91%, #fff); }
.pgt { position: absolute; overflow: hidden; pointer-events: none; z-index: 4; contain: strict; }
.pgt * { pointer-events: none !important; }
.pgt-ax, .pgt-in { position: absolute; width: 0; height: 0; }
.pgt-half, .pgt-sheet, .pgt-clip, .pgt-shadow, .pgt-bend, .pgt-print { position: absolute; }
.pgt-half, .pgt-sheet, .pgt-clip { overflow: hidden; }
.pgt-back { background: var(--pgt-back); }
.pgt-shadow { box-shadow: 0 0 26px 4px rgb(var(--pgt-ink) / calc(.34 * var(--pgt-k))); }
.pgt-cast { background: linear-gradient(to left, rgb(var(--pgt-ink) / calc(.34 * var(--pgt-k))), rgb(var(--pgt-ink) / calc(.12 * var(--pgt-k))) 34%, rgb(var(--pgt-ink) / .03) 72%, transparent); }
.pgt-light { background: linear-gradient(to left, rgb(var(--pgt-ink) / calc(.36 * var(--pgt-k))), rgb(var(--pgt-ink) / .13) 7%, var(--pgt-hi) 19%, var(--pgt-hi2) 31%, rgb(var(--pgt-ink) / .1) 52%, rgb(var(--pgt-ink) / .03) 78%, transparent); }
.pgt-print { inset: 0; opacity: .07; }
.pgt-print canvas { position: absolute; }
.rd[data-theme="night"] .pgt-print canvas { filter: invert(.88) hue-rotate(180deg); }`;

  /* ---------- small tools ---------- */
  const bez = (x1, y1, x2, y2) => (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0, hi = 1, t = x;
    for (let i = 0; i < 24; i++) {
      const u = 1 - t, v = 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t;
      if (Math.abs(v - x) < 1e-5) break;
      if (v < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    const u = 1 - t;
    return 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t;
  };
  const E_NEXT = bez(0.42, 0.12, 0.46, 1), E_BACK = bez(0.3, 0, 0.3, 1);
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const px = (n) => n + 'px', f2 = (n) => n.toFixed(2);
  const div = (cls, style, into) => {
    const e = document.createElement('div');
    e.className = cls;
    if (style) Object.assign(e.style, style);
    if (into) into.appendChild(e);
    return e;
  };

  /* ---------- one turn ---------- */
  let cur = null, last = 0;
  class Run {
    constructor(c, ms) {
      this.c = c;
      this.ms = ms;
      this.anims = [];
      this.undo = []; // what puts the reader back as it was, last first
      this.lifted = [];
    }
    /* f(t), t 0…1 → a keyframe; sampled about every frame */
    path(el, f) {
      const n = Math.max(8, Math.round(this.ms / 16)), k = [];
      for (let i = 0; i <= n; i++) k.push(f(i / n));
      this.anims.push(el.animate(k, { duration: this.ms, easing: 'linear', fill: 'both' }));
    }
    /* a page's own element, taken into the fold; back in its place at the end */
    lift(el, into) {
      const mark = document.createComment('');
      el.replaceWith(mark);
      into.appendChild(el);
      this.lifted.push(el);
      this.undo.push(() => mark.replaceWith(el));
    }
    /* a page of the old view still to be seen where it was: its element, moved there */
    keep(el, dx, dy) {
      const was = el.style.transform;
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      this.undo.push(() => (el.style.transform = was));
    }
    stage(v) {
      const s = div('pgt', { left: px(v.left - v.ox), top: px(v.top - v.oy), width: px(v.W), height: px(v.H) });
      this.c.st.pagesEl.appendChild(s);
      this.undo.push(() => s.remove());
      return s;
    }
    start(hold) {
      const sc = this.c.st.sc;
      sc.classList.add('pgt-on');
      this.undo.push(() => sc.classList.remove('pgt-on'));
      if (hold) {
        // r16: a finger holds the sheet: it lies still at its start until the finger moves it (seek) and lets go (let)
        this.held = true;
        for (const a of this.anims) (a.currentTime = 0), a.pause();
        return;
      }
      const a = this.anims[0];
      a.onfinish = () => this.stop();
      // a finish that never comes (a frozen tab): looked for once more, later
      this.t = setTimeout(() => a.playState !== 'paused' && this.stop(), this.ms + 600);
    }
    /* r16: the finger d px along the way the sheet goes. Next: the lifted corner is under the finger (it moves as far
       as the finger). Back: a leaf's corner comes back over the spine under the finger; a sheet turned off the page
       comes in edge first, its fold under the finger. reach(t): how far the corner is from its place at time t. */
    seek(d) {
      if (this.off || !this.held || !this.reach) return 0;
      const n = 48, want = this.back ? this.enter - this.gain * Math.max(0, d) : Math.max(0, d);
      if (!this.tab) this.tab = Array.from({ length: n + 1 }, (_, i) => this.reach(i / n));
      const tb = this.tab;
      let t = 1;
      for (let i = 1; i <= n; i++) {
        const a = tb[i - 1], b = tb[i];
        if (this.back ? b <= want : b >= want) {
          t = (i - 1 + (a === b ? 1 : (want - a) / (b - a))) / n;
          break;
        }
      }
      t = clamp(t, 0, 1);
      this.at = t;
      for (const a of this.anims) a.currentTime = t * this.ms;
      return t;
    }
    /* r16: the finger lets go: on to the end (on) or back to where it started, after which `after` (set by the reader
       when the finger took the sheet) puts the page back; a film stopped while held (a second finger) goes back too */
    let(on) {
      if (this.off) return;
      this.held = false;
      if (on) this.after = null;
      const a = this.anims[0], t = this.at || 0;
      if (!on && t <= 0.001) return this.stop();
      for (const x of this.anims) (x.playbackRate = on ? 1 : -1.4), x.play();
      a.onfinish = () => this.stop();
      this.t = setTimeout(() => this.stop(), this.ms + 600);
    }
    stop() {
      if (this.off) return;
      this.off = true;
      if (cur === this) cur = null;
      clearTimeout(this.t);
      const f = document.activeElement, had = f && this.lifted.some((el) => el.contains(f)) ? f : this.focus;
      for (const a of this.anims) (a.onfinish = null), a.cancel();
      while (this.undo.length) this.undo.pop()();
      if (had && had.isConnected && document.activeElement === document.body) had.focus({ preventScroll: true });
      const after = this.after;
      this.after = null;
      if (after) after(); // a finger that let go before the middle: the page as it was, before the reader goes on
      this.c.done();
    }
  }
  T.stop = () => cur && cur.stop();
  T.on = () => !!cur;
  /* r16: the film a finger holds (T.run with hold), or null */
  T.held = () => (cur && cur.held ? cur : null);

  /* where the reader looks: the scroll and the window (offsets read before the turn, while the layout is clean) */
  const dot = (v) => { const d = window.devicePixelRatio || 1; return Math.round(v * d) / d; }; // a scroll is drawn on whole screen pixels
  const viewOf = (sc, pe) => ({ top: dot(sc.scrollTop), left: dot(sc.scrollLeft), W: sc.clientWidth, H: sc.clientHeight, ox: pe.offsetLeft, oy: pe.offsetTop, bar: sc.offsetWidth - sc.clientWidth });
  /* page p's box in view v */
  const boxOf = (c, p, v) => ({ x: c.left(p) - v.left + v.ox, y: c.st.tops[p] - v.top + v.oy, w: c.st.ws[p], h: c.st.hs[p] });

  /* c: the reader's {st, left(p), rtl, slotOf, pairOf, sideOf, live(), done()}; dir ±1; go(): the turn, which leaves where
     the view landed in st.seen (none: it glided by itself, or nothing moved). → a motion is playing */
  T.run = (c, dir, go, hold) => {
    T.stop();
    const { st } = c, t0 = performance.now(), held = !hold && t0 - last < 130, quick = !hold && t0 - last < 750;
    const was = viewOf(st.sc, st.pagesEl), p0 = st.cur, paged = st.paged, f0 = document.activeElement;
    st.seen = null;
    go();
    if (!c.live() || !st.seen || st.paged !== paged) return false;
    // page by page the browser settles a jump on the page's snap point (up to a pixel away): now, not after the film.
    // («صفحتين»: a pair snaps where the jump puts it, and reading it here would lay the pages out twice)
    if (paged && !st.spread) (st.sc.style.scrollSnapType = ''), (st.seen.top = st.sc.scrollTop);
    const now = Object.assign({}, was, { top: dot(st.seen.top), left: dot(st.seen.left) }), dx = now.left - was.left, dy = now.top - was.top;
    last = t0;
    const same = st.spread ? c.slotOf(p0) === c.slotOf(st.cur) : p0 === st.cur;
    if (held || (Math.abs(dx) < 1 && Math.abs(dy) < 1)) return false; // a key held down: page after page, no film
    if (!paged && (!st.pagedPref || same)) return false;
    if (!document.getElementById('pgt-css')) document.head.appendChild(Object.assign(document.createElement('style'), { id: 'pgt-css', textContent: css }));
    const r = (cur = new Run(c, 0));
    r.W = now.W;
    r.back = dir < 0;
    r.focus = f0 && f0 !== document.body && st.pagesEl.contains(f0) ? f0 : null;
    try {
      r.ms = quick ? 340 : 450;
      if (!paged) windowFold(r, dir, was, now);
      else if (st.spread) leaf(r, dir, was, now, p0);
      else sheet(r, dir, was, now, p0);
      if (!r.anims.length) return r.stop(), false;
      r.start(hold);
      return true;
    } catch (e) {
      console.warn('turn', e);
      r.stop(); // the page is turned already: only the film is missed
      return false;
    }
  };

  /* Page by page: the read page is the sheet. Back: the sheet of the page before comes down over it. */
  function sheet(r, dir, was, now, p0) {
    const { c } = r, { st } = c, back = dir < 0, p1 = st.cur, a = st.els.get(p0), b = st.els.get(p1);
    if (!a || !b || p0 === p1) return;
    const p = back ? p1 : p0, v = back ? now : was, q = boxOf(c, p, v);
    const x = Math.max(0, q.x), y = Math.max(0, q.y);
    const box = { x, y, w: Math.min(now.W, q.x + q.w) - x, h: Math.min(now.H, q.y + q.h) - y };
    if (box.w < 40 || box.h < 40) return;
    const stage = r.stage(now);
    if (back) r.keep(a, now.left - was.left, now.top - was.top);
    const thumb = thumbOf(st, p);
    fold(r, stage, box, back, c.rtl, {
      front: (g) => r.lift(st.els.get(p), seat(g, v, box)),
      back: thumb && ((g) => {
        const t = div('pgt-print', null, g);
        Object.assign(thumb.style, { left: px(q.x - x), top: px(q.y - y), width: px(q.w), height: px(q.h) });
        t.appendChild(thumb);
      }),
    });
  }

  /* Zoomed in: what the window showed is the sheet, what it shows now lies under it (back: the other way round). A page
     seen in only one of the two is there itself; one seen in both is itself where more of it shows, a strip of its
     picture (just what shows, never more than the window) in the other. */
  function windowFold(r, dir, was, now) {
    const { c } = r, { st } = c, back = dir < 0, stage = r.stage(now), box = { x: 0, y: 0, w: now.W, h: now.H };
    const [top, base] = back ? [now, was] : [was, now]; // the sheet's view, the view under it
    const under = div('pgt-clip', { inset: 0 }, stage);
    fold(r, stage, box, back, c.rtl, {
      front: (g) => {
        g.style.background = 'var(--rd-bg)';
        const on = seat(g, top, box), low = seat(under, base, box);
        for (const p of [...st.els.keys()]) {
          const el = st.els.get(p), a = shown(c, p, top), b = shown(c, p, base);
          if (a && b) (a.w * a.h >= b.w * b.h ? low : on).appendChild(strip(c, el, p, a.w * a.h >= b.w * b.h ? b : a));
          if (a && (!b || a.w * a.h >= b.w * b.h)) r.lift(el, on);
          else if (b && back) r.keep(el, now.left - was.left, now.top - was.top);
        }
      },
    });
  }
  /* the part of page p inside the window in view v, in the page's own px (null: none of it) */
  function shown(c, p, v) {
    const { st } = c, q = boxOf(c, p, v), a = q.y + (st.cy[p * 2] || 0) * q.h, b = q.y + (st.cy[p * 2 + 1] || 1) * q.h;
    const x0 = Math.max(0, q.x), x1 = Math.min(v.W, q.x + q.w), y0 = Math.max(0, a), y1 = Math.min(v.H, b);
    return x1 - x0 > 1 && y1 - y0 > 1 ? { x: Math.floor(x0 - q.x), y: Math.floor(y0 - q.y), w: Math.ceil(x1 - x0) + 1, h: Math.ceil(y1 - y0) + 1, pw: q.w } : null;
  }
  function strip(c, el, p, s) {
    const e = el.cloneNode(false), src = el.querySelector('canvas');
    e.removeAttribute('data-p'); // the reader and the pen look their pages up by it
    for (const k of el.children) {
      if (k === src) continue;
      const n = k.cloneNode(true);
      n.removeAttribute('data-p');
      e.appendChild(n);
    }
    if (src && src.width) {
      const k = src.width / s.pw, d = document.createElement('canvas');
      d.width = Math.max(1, Math.round(s.w * k));
      d.height = Math.max(1, Math.round(s.h * k));
      d.getContext('2d', { alpha: false }).drawImage(src, Math.round(s.x * k), Math.round(s.y * k), d.width, d.height, 0, 0, d.width, d.height);
      Object.assign(d.style, { inset: 'auto', left: px(s.x), top: px(s.y), width: px(d.width / k), height: px(d.height / k) });
      e.prepend(d);
    }
    return e;
  }

  /* «صفحتين», both pages whole: the leaf by the button goes over the spine. Its front is the outer page of the pair
     before, its back the inner page of the pair after, each the reader's own; the halves it covers and uncovers lie
     still. A pair with a page missing (the cover, an odd last page) shows its board there. */
  function leaf(r, dir, was, now, p0) {
    const { c } = r, { st } = c, back = dir < 0, s0 = c.slotOf(p0), s1 = c.slotOf(st.cur);
    if (s0 === s1) return;
    const far = c.rtl ? 'l' : 'r'; // the side the next pair is on
    const [sa, va, sb, vb] = back ? [s1, now, s0, was] : [s0, was, s1, now]; // a: the pair before, b: the pair after
    const at = (s, side) => c.pairOf(s).find((p) => c.sideOf(p) === side);
    const near = far === 'l' ? 'r' : 'l', front = at(sa, far), rear = at(sb, near);
    const ef = st.els.get(front), er = st.els.get(rear);
    if (!ef || !er) return;
    const box = boxOf(c, front, va), o = boxOf(c, rear, vb), stage = r.stage(now);
    // the old pair's page that stays till the leaf covers it (or its empty board), brought beside the new pair
    const stay = at(s0, back ? far : near), dx = now.left - was.left, dy = now.top - was.top;
    const es = stay ? st.els.get(stay) : [...st.pagesEl.querySelectorAll('.pg-end')].find((e) => Math.abs(e.offsetTop - st.tops[p0]) < 2);
    if (es) r.keep(es, dx, dy);
    fold(r, stage, box, back, c.rtl, {
      front: (g) => r.lift(ef, seat(g, va, box)),
      leaf: (g) => r.lift(er, seat(g, vb, { x: o.x, y: box.y })),
    });
  }

  /* inside g (whose corner is the box's): a holder where an element of the book lies as it does in view v */
  const seat = (g, v, box) => div('pgt-in', { left: px(v.ox - v.left - box.x), top: px(v.oy - v.top - box.y) }, g);

  /* The fold: two flat halves of one sheet either side of a line, its bend drawn as light and shade along it, so that
     only transforms move. The line starts at the corner by the button, steep, and straightens as it runs to the far top
     corner (a leaf: to the spine). Axes: u from that corner across the line; the lifted part lies mirrored over the rest.
     An English book: the same, mirrored. */
  function fold(r, host, { x, y, w, h }, back, left, face) {
    const rad = Math.PI / 180, e = back ? E_BACK : E_NEXT, isLeaf = !!face.leaf;
    const k = (t) => (back ? 1 - e(t) : e(t));
    const deg = (t) => lerp(47, isLeaf ? 0 : 9, Math.pow(isLeaf ? Math.min(1, k(t) / 0.86) : k(t), 0.62));
    const at = (t) => { const a = deg(t) * rad; return k(t) * (w * Math.cos(a) + h * Math.sin(a) + (isLeaf ? 0 : 34)); };
    // r16, for a finger (Run.seek): the corner's way across; a leaf comes back from the far page, a sheet from off the page
    r.reach = (t) => 2 * at(t) * Math.cos(deg(t) * rad);
    r.enter = isLeaf ? 2 * w : 2 * (w + 12);
    r.gain = isLeaf ? 1 : 2;
    const rest = (t) => (isLeaf ? clamp((1 - k(t)) / 0.3, 0, 1) : 1); // a leaf comes to lie flat: its shades go
    // both shades come up with the lifted corner and are gone as the sheet leaves, so neither end of the film jumps
    const soft = (t) => clamp(at(t) / 70, 0, 1) * (isLeaf ? rest(t) : clamp((1 - k(t)) / 0.2, 0, 1));
    // a sheet turned over beside the page, on a desk with room (sideways, a laptop): it fades as it goes, it never lands
    const room = !isLeaf && (left ? r.W - x - w : x) > 24, gone = (t) => clamp((1 - k(t)) / 0.42, 0, 1);
    const line = (t) => `rotate(${f2(-deg(t))}deg) translateX(${f2(at(t))}px)`;
    const V0 = h + 40, V = V0 + w * 0.75 + 40, U = w + h; // how far the line and what lies along it reach
    const long = { top: px(-V0), height: px(V) }, mirror = left ? '' : 'scaleX(-1)';
    const ax = div('pgt-ax', { left: px(left ? x : x + w), top: px(y + h), transform: mirror }, host);
    const paper = { left: 0, top: px(-h), width: px(w), height: px(h) };
    const print = (s, draw, flip) => draw && draw(div('', { position: 'absolute', inset: 0, transform: left !== flip ? '' : 'scaleX(-1)' }, s));
    // the shade on what it uncovers, close under the line, never past the sheet's own place
    const cast = div('pgt-bend pgt-cast', { left: '-120px', width: '122px', top: px(h - V0), height: px(V), transformOrigin: `120px ${V0}px` }, div('pgt-clip', paper, ax));
    r.path(cast, (t) => ({ transform: line(t), opacity: +soft(t).toFixed(3) }));
    // what still lies flat, beyond the line
    const half = Object.assign({ left: 0, width: px(U), transformOrigin: `0 ${V0}px` }, long);
    const flat = div('pgt-half', half, ax), fi = div('pgt-in', { left: 0, top: px(V0) }, flat);
    r.path(flat, (t) => ({ transform: line(t) }));
    r.path(fi, (t) => ({ transform: `translateX(${f2(-at(t))}px) rotate(${f2(deg(t))}deg)` }));
    print(div('pgt-sheet', paper, fi), face.front, false);
    // the lifted part, mirrored over the line
    const lift = div('pgt-half', half, ax), li = div('pgt-in', { left: 0, top: px(V0) }, lift);
    r.path(lift, (t) => (room ? { transform: line(t), opacity: +gone(t).toFixed(3) } : { transform: line(t) }));
    r.path(li, (t) => ({ transform: `translateX(${f2(at(t))}px) scaleX(-1) rotate(${f2(deg(t))}deg)` }));
    const sh = div('pgt-shadow', paper, li), s = div('pgt-sheet pgt-back', paper, li);
    const tint = !isLeaf && paperOf(r.c.st);
    if (tint) s.style.setProperty('--pgt-back', `color-mix(in srgb, ${tint} 95%, #8a7f6a)`);
    print(s, face.leaf || face.back, isLeaf);
    const bi = div('pgt-in', { left: 0, top: px(h) }, s);
    r.path(bi, (t) => ({ transform: line(t) }));
    const light = div('pgt-bend pgt-light', Object.assign({ left: '-190px', width: '190px' }, long), bi);
    r.path(sh, (t) => ({ opacity: +soft(t).toFixed(3) }));
    if (isLeaf) r.path(light, (t) => ({ opacity: +rest(t).toFixed(3) }));
  }

  /* ---------- the print through the back of a sheet ----------
     Page by page only, made while the reader reads (the reader's tick, once a second): a quarter-size picture of the
     page being read and of the one before, good for as long as that page's canvas is the same one. */
  let thumbs = new Map(); // page → {src, el}
  const thumbOf = (st, p) => {
    const t = thumbs.get(p), el = st.els.get(p);
    return t && el && t.src === el.querySelector('canvas') ? t.el : null;
  };
  /* the paper's own colour, for the back of a sheet: a scanned book's pages are cream or grey, not the app's white.
     Read off the page being read (day paper only: night and sepia have their own), once a page; near white: none */
  let tone = null; // {src, rgb}
  const paperOf = (st) => (tone && st.theme === 'day' ? tone.rgb : '');
  const readTone = (st) => {
    const el = st.els.get(st.cur), src = el && el.querySelector('canvas');
    if (!src || !src.width || (tone && tone.src === src)) return false;
    const n = 24, k = document.createElement('canvas');
    k.width = k.height = n;
    const g = k.getContext('2d', { alpha: false, willReadFrequently: true });
    g.imageSmoothingQuality = 'medium';
    g.drawImage(src, 0, 0, n, n);
    const d = g.getImageData(0, 0, n, n).data, l = [];
    for (let i = 0; i < d.length; i += 4) l.push([d[i], d[i + 1], d[i + 2]]);
    const q = l.sort((a, b) => b[0] + b[1] + b[2] - a[0] - a[1] - a[2])[Math.floor(l.length * 0.3)]; // paper, not ink or a glare
    tone = { src, rgb: Math.min(...q) > 244 ? '' : `rgb(${q.join(' ')})` };
    return true;
  };
  T.idle = (c) => {
    const { st } = c;
    if (st.pagedPref && !st.spread && st.theme === 'day' && !cur && Date.now() - (st.userAt || 0) >= 500 && readTone(st)) return;
    if (cur || Date.now() - (st.userAt || 0) < 500) return;
    if (!st.paged || st.spread) return [...thumbs.keys()].forEach(drop);
    const want = [st.cur, st.cur - 1].filter((p) => p >= 1);
    for (const p of [...thumbs.keys()]) if (!want.includes(p) || !thumbOf(st, p)) drop(p);
    for (const p of want) {
      if (thumbs.has(p)) continue;
      const el = st.els.get(p), src = el && el.querySelector('canvas');
      if (!src || !src.width) continue;
      const t = document.createElement('canvas');
      t.width = Math.max(1, Math.round(src.width / 4));
      t.height = Math.max(1, Math.round(src.height / 4));
      t.getContext('2d', { alpha: false }).drawImage(src, 0, 0, t.width, t.height);
      thumbs.set(p, { src, el: t });
      return; // one a tick
    }
  };
  const drop = (p) => {
    const t = thumbs.get(p);
    if (t) t.el.width = t.el.height = 0;
    thumbs.delete(p);
  };
  T.clear = () => {
    T.stop();
    tone = null;
    for (const p of [...thumbs.keys()]) drop(p);
  };
  T._info = () => ({ on: !!cur, thumbs: [...thumbs.keys()], tone: tone && tone.rgb }); // for tests
})();
