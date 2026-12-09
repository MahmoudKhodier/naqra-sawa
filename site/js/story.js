/* A note as pictures to share: a phone story (1080×1920) or a square (1080×1080), on warm paper, at night, or in
   the colours of the book's cover. The words fill the picture as large as they fit; a long note goes on to a
   second picture and more (six at most, «١/٣» on each). A highlight with words shows the highlighted passage
   on top and the words under it. A few switches (the highlight, the words, my name, the book and page, the
   cover) and «اختار جزء» to keep only part of the words; the choices are remembered on this phone.
   From a note's sheet or its card: «شارك كصورة». */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, D, V } = A;
  const esc = U.esc;
  const icon = U.icon;
  const SIZES = { story: [1080, 1920], square: [1080, 1080] };
  const MAX_PAGES = 6;

  // meta: the author, page and name under the quote (notes-r6-9)
  const PAPER = { bg: '#f7f1e3', ink: '#1d1a14', ink2: '#6b6352', meta: '#4d4134', gold: '#d9a22b', frame: 'rgba(29,26,20,.12)', faint: 'rgba(217,162,43,.07)', glow: ['rgba(217,162,43,.30)', 'rgba(36,64,160,.16)'], pillInk: '#2a1a00', card: '#fffdf8' };
  const NIGHT = { bg: '#141a33', ink: '#f4ecda', ink2: '#a9a4c0', meta: '#d8d2ea', gold: '#e8b84a', frame: 'rgba(255,255,255,.12)', faint: 'rgba(232,184,74,.08)', glow: ['rgba(232,184,74,.18)', 'rgba(90,120,255,.22)'], pillInk: '#2a1a00', card: '#fffdf8' };
  /* The cover's average colour (null when the picture can't be read). */
  const coverCache = new Map();
  async function coverColour(src) {
    if (!src) return null;
    if (coverCache.has(src)) return coverCache.get(src);
    const img = await V.cardKit.loadImg(src);
    let rgb = null;
    if (img)
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 12;
        const x = c.getContext('2d');
        x.drawImage(img, 0, 0, 12, 12);
        const d = x.getImageData(0, 0, 12, 12).data;
        let r = 0, g = 0, b = 0;
        for (let i = 0; i < d.length; i += 4) (r += d[i]), (g += d[i + 1]), (b += d[i + 2]);
        const k = d.length / 4;
        rgb = [r / k, g / k, b / k];
      } catch (e) {} // a picture from elsewhere that the browser won't let us read
    coverCache.set(src, rgb);
    return rgb;
  }
  async function themeOf(name, book) {
    if (name === 'night') return NIGHT;
    if (name !== 'cover') return PAPER;
    const rgb = (await coverColour(book.cover)) || [35, 52, 122];
    const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
    // deepen a light cover so the words stay readable on it, or lighten the ink on a dark one
    const k = lum > 0.62 ? 0.82 : 1;
    const bg = `rgb(${rgb.map((v) => Math.round(v * k)).join(',')})`;
    const light = lum * k > 0.55;
    return Object.assign({}, light ? PAPER : NIGHT, { bg, glow: ['rgba(255,255,255,.18)', 'rgba(0,0,0,.18)'], faint: light ? 'rgba(0,0,0,.05)' : 'rgba(255,255,255,.06)' });
  }

  /* The picture's ground: the paper (or night), two soft glows, the faint star and the frame. */
  function ground(ctx, W, H, T, sq) {
    const { roundRect, star } = V.cardKit;
    ctx.fillStyle = T.bg;
    ctx.fillRect(0, 0, W, H);
    for (const [x, y, c] of [[W * 0.85, H * 0.08, T.glow[0]], [W * 0.1, H * 0.92, T.glow[1]]]) {
      const g = ctx.createRadialGradient(x, y, 40, x, y, W * 0.9);
      g.addColorStop(0, c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    star(ctx, W / 2, H * 0.45, sq ? 300 : 430, T.faint);
    ctx.strokeStyle = T.frame;
    ctx.lineWidth = 3;
    roundRect(ctx, 44, 44, W - 88, H - 88, sq ? 44 : 56);
    ctx.stroke();
  }

  /* Lines of at most maxW pixels, the note's own line breaks kept (an empty line stays as a gap). bal: each paragraph
     keeps its number of lines at the narrowest width that allows it, so the lines come out even and no word is left
     alone on the last one (notes-r6-8, like CSS text-wrap: balance). */
  function lines(ctx, text, maxW, bal) {
    const fill = (words, w) => {
      const ls = [];
      let cur = '';
      for (const x of words) {
        const t = cur ? cur + ' ' + x : x;
        if (ctx.measureText(t).width <= w || !cur) cur = t;
        else {
          ls.push(cur);
          cur = x;
        }
      }
      if (cur) ls.push(cur);
      return ls;
    };
    const out = [];
    for (const para of String(text).split(/\n/)) {
      const words = para.split(/\s+/).filter(Boolean);
      if (!words.length) {
        if (out.length && out[out.length - 1] !== '') out.push('');
        continue;
      }
      let ls = fill(words, maxW);
      if (bal && ls.length > 1) {
        let lo = maxW / 2, hi = maxW;
        for (let k = 0; k < 12; k++) {
          const mid = (lo + hi) / 2;
          if (fill(words, mid).length <= ls.length) hi = mid;
          else lo = mid;
        }
        ls = fill(words, hi);
      }
      out.push(...ls);
    }
    while (out.length && out[out.length - 1] === '') out.pop();
    return out;
  }

  V.storyDefaults = () => Object.assign({ size: 'story', theme: 'paper', name: true, meta: true, cover: false }, U.store.get('storyOpts', {}));

  /* The pictures for a note (one or more PNG blobs). o: size, theme, name, meta, cover, crop, words, text. */
  V.storyCards = async (n, o = {}) => {
    o = Object.assign(V.storyDefaults(), { crop: true, words: true }, o);
    if (document.fonts && document.fonts.ready) await document.fonts.ready.catch(() => {});
    const { roundRect, star, loadImg } = V.cardKit;
    const book = D.book(n.b) || (n.xt ? { title: n.xt, author: n.xa || '' } : {});
    const [W, H] = SIZES[o.size] || SIZES.story;
    const sq = o.size === 'square';
    const T = await themeOf(o.theme, book);
    const text = o.words ? String(o.text != null ? o.text : n.text || '').trim() : '';
    const cropImg = o.crop && n.crop ? await loadImg(n.crop) : null;
    const coverImg = o.cover && book.cover ? await loadImg(book.cover) : null;
    const disp = (px, w = 700) => `${w} ${px}px "Readex Pro", "Amiri", "NS Emoji", system-ui, sans-serif`;
    const bookFont = (px, w = 400) => `${w} ${px}px "Amiri", "NS Emoji", "Noto Naskh Arabic", serif`;
    const rtl = /[؀-ۿ]/.test(text || book.title || '') || L.isAr();
    // where things go (the author, page and name are big enough to read in the sheet's small preview: ~12px there)
    // (r3) the name line has 1.5 line spacing and ~60px (12–16px in the preview) above the pill: the foot moved up
    // into the empty band above the title
    const Y = sq
      ? { star: 92, name: 160, top: 210, bottom: H - (o.meta ? 370 : o.name ? 230 : 170), title: H - 322, sub: H - 258, chosen: H - 192, pill: H - 122, pillH: 70 }
      : { star: 190, name: 290, top: 400, bottom: H - (o.meta ? 581 : o.name ? 330 : 300), title: H - 481, sub: H - 343, chosen: H - 265, pill: H - 190, pillH: 92 };
    if (!sq && coverImg && o.meta) Y.bottom -= 170;
    const textW = W - (sq ? 200 : 240);
    const probe = document.createElement('canvas').getContext('2d');

    // the passage on the first picture, and how tall it is
    let cropBox = null;
    if (cropImg) {
      const maxH = text ? (Y.bottom - Y.top) * (sq ? 0.42 : 0.45) : Y.bottom - Y.top;
      const k = Math.min((W - 200) / cropImg.width, maxH / cropImg.height, 3);
      cropBox = { w: cropImg.width * k, h: cropImg.height * k };
    }
    // the words: as big as they fit on one picture, else at a readable size over several
    const room1 = Y.bottom - Y.top - 120 - (cropBox ? cropBox.h + 70 : 0);
    const roomN = Y.bottom - Y.top - 60;
    let size = sq ? 64 : 84, ls = [];
    const minOne = sq ? 38 : 46; // smaller than this goes on to another picture instead
    if (text) {
      for (; size >= minOne; size -= 4) {
        probe.font = bookFont(size);
        ls = lines(probe, text, textW, true);
        if (ls.length * size * 1.55 <= room1) break;
      }
      if (size < minOne) {
        size = minOne;
        probe.font = bookFont(size);
        ls = lines(probe, text, textW, true);
      }
      // a short quote (one or two lines at the full size) sat small in a wide card: ~19% bigger when it still fits
      // (notes-p-6); longer words keep their size and their split over pictures
      if (ls.length <= 2 && size === (sq ? 64 : 84)) {
        const big = sq ? 76 : 100;
        probe.font = bookFont(big);
        const bl = lines(probe, text, textW, true);
        if (bl.length <= 3 && bl.length * big * 1.55 <= room1) {
          size = big;
          ls = bl;
        }
      }
    }
    const lh = size * 1.55;
    const pages = [];
    if (text) {
      let i = 0;
      const per1 = Math.max(1, Math.floor(room1 / lh)), perN = Math.max(1, Math.floor(roomN / lh));
      while (i < ls.length && pages.length < MAX_PAGES) {
        const take = pages.length ? perN : per1;
        let chunk = ls.slice(i, i + take);
        i += take;
        while (chunk.length && chunk[0] === '') chunk.shift();
        if (pages.length === MAX_PAGES - 1 && i < ls.length) chunk[chunk.length - 1] = chunk[chunk.length - 1].replace(/\s*\S*$/, '') + '…';
        if (chunk.length || !pages.length) pages.push(chunk);
      }
    }
    if (!pages.length) pages.push([]);

    const blobs = [];
    for (let pi = 0; pi < pages.length; pi++) {
      const cv = document.createElement('canvas');
      cv.width = W;
      cv.height = H;
      const ctx = cv.getContext('2d');
      ground(ctx, W, H, T, sq);
      ctx.textAlign = 'center';
      ctx.direction = rtl ? 'rtl' : 'ltr';
      // the app at the top
      star(ctx, W / 2, Y.star, sq ? 32 : 44, T.gold);
      ctx.fillStyle = T.ink;
      ctx.font = disp(sq ? 32 : 40);
      ctx.fillText(L('نقرأ سوا', 'Read Together'), W / 2, Y.name);
      if (pages.length > 1) {
        // «١/٣» in a corner
        const tag = `${L.num(pi + 1)}/${L.num(pages.length)}`;
        ctx.font = disp(sq ? 28 : 34, 700);
        const tw = ctx.measureText(tag).width + 40;
        const tx = rtl ? 90 : W - 90 - tw;
        ctx.fillStyle = T.gold;
        roundRect(ctx, tx, sq ? 70 : 90, tw, sq ? 48 : 58, 29);
        ctx.fill();
        ctx.fillStyle = T.pillInk;
        ctx.fillText(tag, tx + tw / 2, (sq ? 70 : 90) + (sq ? 34 : 41));
      }
      let y = Y.top;
      const chunk = pages[pi];
      const blockH = chunk.reduce((h, ln) => h + (ln === '' ? lh * 0.5 : lh), 0);
      const lead = pi === 0 && chunk.length ? 60 : 0; // the big «
      const cropH = pi === 0 && cropBox ? cropBox.h + (chunk.length ? 70 : 0) : 0;
      const all = cropH + lead + blockH;
      y = Y.top + Math.max(0, (Y.bottom - Y.top - all) / 2);
      if (pi === 0 && cropBox) {
        const x = (W - cropBox.w) / 2;
        ctx.save();
        ctx.shadowColor = 'rgba(0,0,0,.18)';
        ctx.shadowBlur = 40;
        ctx.shadowOffsetY = 14;
        roundRect(ctx, x - 24, y - 24, cropBox.w + 48, cropBox.h + 48, 28);
        ctx.fillStyle = T.card;
        ctx.fill();
        ctx.restore();
        ctx.drawImage(cropImg, x, y, cropBox.w, cropBox.h);
        ctx.fillStyle = U.col(n.color, T.gold);
        ctx.fillRect(rtl ? x + cropBox.w + 12 : x - 20, y - 8, 8, cropBox.h + 16);
        y += cropH;
      }
      if (chunk.length) {
        if (lead) {
          ctx.fillStyle = T.gold;
          ctx.font = disp(sq ? 110 : 150, 700);
          ctx.fillText('«', W / 2, y + 40);
          y += lead;
        }
        ctx.fillStyle = T.ink;
        ctx.font = bookFont(size);
        for (const ln of chunk) {
          if (ln === '') {
            y += lh * 0.5;
            continue;
          }
          ctx.fillText(ln, W / 2, y + size * 0.95);
          y += lh;
        }
      }
      // the book, the page, who chose it
      if (o.meta) {
        if (coverImg) {
          const cw = sq ? 64 : 100, ch = cw * 1.45;
          const cx = sq ? (rtl ? W - 80 - cw : 80) : (W - cw) / 2;
          const cy = sq ? Y.title - 60 : Y.title - ch - 70;
          ctx.save();
          ctx.shadowColor = 'rgba(0,0,0,.25)';
          ctx.shadowBlur = 18;
          ctx.drawImage(coverImg, cx, cy, cw, ch);
          ctx.restore();
        }
        ctx.fillStyle = T.ink;
        ctx.font = disp(sq ? 42 : 52);
        V.cardKit.wrap(ctx, book.title || '', W - (sq ? 320 : 220), sq ? 1 : 2).forEach((ln, i) => ctx.fillText(ln, W / 2, Y.title + i * 64));
        // notes-r6-9: the author, page and name in a darker warm ink, at least 12px in the sheet's preview (story
        // 240px wide: 54px here; square 280px: 48px); they were small and muted over the gradient
        ctx.fillStyle = T.meta || T.ink2;
        let fs = sq ? 48 : 54;
        ctx.font = disp(fs, 600);
        const sub = [book.author, n.page ? L(`ص ${L.num(n.page)}`, `p. ${n.page}`) : ''].filter(Boolean).join(' • ');
        while (sub && fs > 30 && ctx.measureText(sub).width > W - 160) ctx.font = disp((fs -= 2), 600); // a long author still fits
        if (sub) ctx.fillText(sub, W / 2, Y.sub);
      }
      if (o.name) {
        ctx.fillStyle = T.meta || T.ink2;
        ctx.font = disp(sq ? 48 : 54, 500);
        ctx.fillText(L(`اختيار ${D.authorName(n)}`, `Chosen by ${D.authorName(n)}`, `اختيار ${D.authorName(n)}`), W / 2, Y.chosen);
      }
      // the invitation at the bottom
      ctx.fillStyle = T.gold;
      roundRect(ctx, W / 2 - (sq ? 250 : 300), Y.pill, sq ? 500 : 600, Y.pillH, Y.pillH / 2);
      ctx.fill();
      ctx.fillStyle = T.pillInk;
      ctx.font = disp(sq ? 30 : 36);
      ctx.fillText(L('بنقراه سوا 📚', "We're reading it together 📚", 'نقرؤه معًا 📚'), W / 2, Y.pill + Y.pillH * 0.65);
      blobs.push(await new Promise((res) => cv.toBlob((b) => res(b), 'image/png')));
    }
    return blobs;
  };
  /* «ملخص الأسبوع» as one story picture (1080×1920) to send to the circle's WhatsApp group: the circle and the
     week, pages and portions, who read (their character or first letter, their name in the app), and the week's
     most-liked notes and highlights with a pinned one, each with its book and page. `d` comes ready from
     v-together.js (V.recapPicture), which already left out private notes and pages most of the circle hasn't
     reached. o.theme: 'paper' | 'night'. */
  const KIND_COL = { paper: { quote: '#c2417a', hl: '#c9900f', note: '#2f6fd6', take: '#1f9a68' }, night: { quote: '#f28bb5', hl: '#f2c14e', note: '#7ea8f5', take: '#3fbf7a' } };
  V.recapCard = async (d, o = {}) => {
    if (document.fonts && document.fonts.ready) await document.fonts.ready.catch(() => {});
    const { roundRect, star, wrap, loadImg } = V.cardKit;
    const W = 1080, H = 1920, PAD = 96;
    const night = o.theme === 'night';
    const T = night ? NIGHT : PAPER;
    const KC = KIND_COL[night ? 'night' : 'paper'];
    const tile = night ? 'rgba(255,255,255,.07)' : 'rgba(255,253,248,.88)';
    const disp = (px, w = 700) => `${w} ${px}px "Readex Pro", "Amiri", "NS Emoji", system-ui, sans-serif`;
    const bookFont = (px, w = 400) => `${w} ${px}px "Amiri", "NS Emoji", "Noto Naskh Arabic", serif`;
    const emoFont = (px) => `${px}px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
    const rtl = L.isAr();
    const iso = (t) => `⁨${t}⁩`; // a name or title inside a sentence keeps its own direction
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    ground(ctx, W, H, T, false);
    ctx.direction = rtl ? 'rtl' : 'ltr';
    // a line's start, mirrored in Arabic
    const xs = (px) => (rtl ? W - px : px);
    const startAlign = rtl ? 'right' : 'left', endAlign = rtl ? 'left' : 'right';
    // the app, the week, the circle
    star(ctx, W / 2, 132, 34, T.gold);
    ctx.textAlign = 'center';
    ctx.fillStyle = T.ink2;
    ctx.font = disp(32, 500);
    ctx.fillText(`${L('نقرأ سوا', 'Read Together')} • ${L('ملخص الأسبوع', 'Our week', 'ملخص الأسبوع')}`, W / 2, 222);
    ctx.fillStyle = T.ink;
    ctx.font = disp(66);
    wrap(ctx, d.circle || '', W - 2 * PAD, 1).forEach((ln) => ctx.fillText(iso(ln), W / 2, 318));
    ctx.fillStyle = T.ink2;
    ctx.font = disp(34, 500);
    ctx.fillText(d.range || '', W / 2, 376);
    // the numbers
    const stats = [[d.total, L('صفحة مع بعض', 'pages together', 'صفحة معًا')], [d.portions, L('ورد خلص', 'portions done', 'وردًا منجزًا')]];
    if (d.full) stats.push([d.full, L('يوم كلنا قرينا', 'days we all read', 'يوم قرأنا كلنا')]);
    const gap = 24, tw = (W - 2 * PAD - gap * (stats.length - 1)) / stats.length, ty = 420, th = 176;
    stats.forEach(([n, t], i) => {
      const x = rtl ? W - PAD - (i + 1) * tw - i * gap : PAD + i * (tw + gap);
      ctx.fillStyle = tile;
      roundRect(ctx, x, ty, tw, th, 34);
      ctx.fill();
      ctx.strokeStyle = T.frame;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = T.ink;
      ctx.font = disp(78);
      ctx.fillText(L.num(n || 0), x + tw / 2, ty + 94);
      ctx.fillStyle = T.ink2;
      ctx.font = disp(28, 500);
      ctx.fillText(t, x + tw / 2, ty + 142);
      star(ctx, x + tw / 2, ty + 2, 12, T.gold);
    });
    // who read
    let y = ty + th + 74;
    ctx.textAlign = startAlign;
    ctx.fillStyle = T.ink;
    ctx.font = disp(36);
    ctx.fillText(L('مين قرا الأسبوع ده', 'Who read this week', 'من قرأ هذا الأسبوع'), xs(PAD), y);
    y += 28;
    const people = d.people || [];
    // up to 5 a row; a bigger circle gets smaller faces, 6 a row (two rows at most, «+N» for the rest)
    const big = people.length > 5;
    const per = big ? 6 : 5, cw = (W - 2 * PAD) / per, R = big ? 46 : 54, RH = big ? 190 : 206;
    const shown = people.length > per * 2 ? people.slice(0, per * 2 - 1) : people;
    const more = people.length - shown.length;
    const cells = shown.length + (more ? 1 : 0);
    for (let i = 0; i < cells; i++) {
      const row = Math.floor(i / per), col = i % per;
      const cx = rtl ? W - PAD - cw * col - cw / 2 : PAD + cw * col + cw / 2;
      const cy = y + R + 8 + row * RH;
      const p = shown[i];
      const pc = p ? U.col(p.col, T.gold) : T.frame;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fillStyle = p && !p.emoji ? pc : tile;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = pc;
      ctx.stroke();
      ctx.textAlign = 'center';
      if (!p) {
        ctx.fillStyle = T.ink;
        ctx.font = disp(40);
        ctx.fillText(`+${L.num(more)}`, cx, cy + 14);
        continue;
      }
      if (p.emoji) {
        ctx.font = emoFont(big ? 52 : 60);
        ctx.fillStyle = T.ink;
        ctx.fillText(p.emoji, cx, cy + (big ? 18 : 21));
      } else {
        ctx.fillStyle = '#fff';
        ctx.font = disp(big ? 44 : 50);
        ctx.fillText(p.letter || '؟', cx, cy + (big ? 15 : 18));
      }
      ctx.fillStyle = T.ink;
      ctx.font = disp(big ? 26 : 28, 600);
      ctx.fillText(wrap(ctx, p.name, cw - 14, 1)[0] || '', cx, cy + R + 42);
      ctx.fillStyle = T.ink2;
      ctx.font = disp(25, 500);
      ctx.fillText(L(`${L.num(p.pages)} ص`, `${p.pages} p.`, `${L.num(p.pages)} ص`), cx, cy + R + 76);
    }
    y += (cells ? Math.ceil(cells / per) * RH : 0) + 46;
    // the week's notes and highlights, and a pinned one. Measured first: when they don't all fit, the longest
    // loses a line (one at least stays), then the last of the week's goes before the pinned one does.
    const bottom = H - 226;
    const inW = W - 2 * PAD - 2 * 40 - 12;
    const LH = 60;
    const cards = [];
    for (const n of d.notes || []) {
      ctx.font = bookFont(40);
      const words = String(n.text || '').replace(/\s+/g, ' ').trim();
      const crop = !words && n.crop ? await loadImg(n.crop) : null;
      if (!words && !crop) continue;
      const cropH = crop ? Math.min(140, (crop.height * inW) / crop.width) : 0;
      cards.push({ n, words, crop, cropH, ls: words ? wrap(ctx, words, inW, 3) : [] });
    }
    const hOf = (c) => 72 + (c.ls.length ? c.ls.length * LH + 4 : c.cropH + 18) + 62;
    const need = () => (cards.length ? 14 + cards.reduce((t, c) => t + 16 + hOf(c), 0) : 0);
    while (cards.length && y + need() > bottom) {
      const long = cards.filter((c) => c.ls.length > 1).sort((a, b) => b.ls.length - a.ls.length)[0];
      if (long) {
        ctx.font = bookFont(40);
        long.ls = wrap(ctx, long.words, inW, long.ls.length - 1);
        continue;
      }
      const drop = [...cards].reverse().find((c) => !c.n.pin) || cards[cards.length - 1];
      cards.splice(cards.indexOf(drop), 1);
    }
    if (cards.length) {
      ctx.textAlign = startAlign;
      ctx.fillStyle = T.ink;
      ctx.font = disp(36);
      ctx.fillText(L('أحلى اللي كتبناه', 'Our best lines', 'أجمل ما كتبناه'), xs(PAD), y);
      y += 14;
      for (const c of cards) {
        const { n, crop, cropH, ls } = c;
        y += 16;
        const ch = hOf(c);
        const kc = KC[n.kind] || KC.note;
        ctx.fillStyle = tile;
        roundRect(ctx, PAD, y, W - 2 * PAD, ch, 30);
        ctx.fill();
        ctx.strokeStyle = n.pin ? T.gold : T.frame;
        ctx.lineWidth = n.pin ? 3 : 2;
        ctx.stroke();
        ctx.fillStyle = kc; // the kind's stripe, on the start side
        roundRect(ctx, rtl ? W - PAD - 26 : PAD + 14, y + 22, 12, ch - 44, 6);
        ctx.fill();
        const x0 = rtl ? W - PAD - 52 : PAD + 52;
        let yy = y + 54;
        // who and what
        ctx.textAlign = startAlign;
        ctx.fillStyle = T.ink;
        ctx.font = disp(30);
        const who = (n.pin ? '📌 ' : '') + iso(n.who);
        ctx.fillText(who, x0, yy);
        const ww = ctx.measureText(who).width;
        ctx.fillStyle = kc;
        ctx.font = disp(27, 600);
        ctx.fillText(` • ${n.kindLabel}${n.pin ? ' • ' + L('متثبّتة', 'pinned', 'مثبّتة') : ''}`, rtl ? x0 - ww : x0 + ww, yy);
        if (n.rx) {
          ctx.textAlign = endAlign;
          ctx.fillStyle = T.ink2;
          ctx.font = disp(28, 600);
          ctx.fillText(`${n.rxTop || '👍'} ${L.num(n.rx)}`, rtl ? PAD + 36 : W - PAD - 36, yy);
          ctx.textAlign = startAlign;
        }
        yy = y + 72;
        if (ls.length) {
          ctx.fillStyle = T.ink;
          ctx.font = bookFont(40);
          for (const ln of ls) {
            yy += LH;
            ctx.fillText(ln, x0, yy - 14);
          }
          yy += 4;
        } else if (crop) {
          const cwid = Math.min(inW, (crop.width * cropH) / crop.height);
          ctx.drawImage(crop, rtl ? x0 - cwid : x0, yy + 4, cwid, cropH);
          yy += cropH + 18;
        }
        // the book and the page
        yy += 38;
        ctx.fillStyle = T.ink2;
        ctx.font = disp(27, 500);
        const src = [n.book ? iso(n.book) : '', n.page ? L(`ص ${L.num(n.page)}`, `p. ${n.page}`) : ''].filter(Boolean).join(' • ');
        ctx.fillText(wrap(ctx, src, inW, 1)[0] || '', x0, yy);
        y += ch;
      }
    }
    // the invitation at the bottom
    ctx.textAlign = 'center';
    ctx.fillStyle = T.gold;
    roundRect(ctx, W / 2 - 300, H - 190, 600, 92, 46);
    ctx.fill();
    ctx.fillStyle = T.pillInk;
    ctx.font = disp(36);
    ctx.fillText(L('بنقرا سوا كل يوم 📚', 'We read together every day 📚', 'نقرأ معًا كل يوم 📚'), W / 2, H - 130);
    return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
  };

  /* One picture (the first), as before. */
  V.storyCard = async (n, o) => (await V.storyCards(n, o))[0];

  /* The sheet: the pictures (slide across when there are several), the size and the look right under them, and
     the rest folded away under «خيارات تانية». */
  V.storySheet = (n) => {
    if (A.Use) A.Use.hit('story.open');
    let urls = [];
    let gen = 0;
    const book = D.book(n.b) || (n.xt ? { title: n.xt, author: n.xa || '' } : {});
    const o = Object.assign(V.storyDefaults(), { crop: true, words: true, text: null });
    const hasCrop = !!n.crop, hasText = !!(n.text && String(n.text).trim());
    // the words as sentences (a paragraph break remembered), to keep only some of them
    const parts = [];
    String(n.text || '').split(/\n/).forEach((para, pi) => {
      const ss = para.match(/[^.!؟?…]+[.!؟?…]*\s*/g) || [];
      ss.map((x) => x.trim()).filter(Boolean).forEach((t, k) => parts.push({ t, br: pi > 0 && k === 0 }));
    });
    const keep = new Set(parts.map((_, i) => i));
    const partsText = () => parts.filter((_, i) => keep.has(i)).map((pt, i) => (i && pt.br ? '\n' : i ? ' ' : '') + pt.t).join('');
    const mine = n.by === A.S.me && !n.from; // «اسمي / كلامي» on my own note, «الاسم / الكلام» on a friend's
    const sw = (k, on, t) => `<label class="st-sw"><input type="checkbox" data-o="${k}" ${on ? 'checked' : ''}><span>${t}</span></label>`;
    const api = V.sheet({
      title: L('شارك كصورة', 'Share as a picture', 'شارك كصورة'),
      html: `<div class="story-prev no-swipe" id="story-prev"><div class="inv-ph"></div></div>
        <p class="st-n muted sm" id="st-n" hidden></p>
        <div class="st-quick">
          <div class="seg sm" role="group" aria-label="${L('المقاس', 'Size', 'المقاس')}"><button data-size="story" class="${o.size === 'story' ? 'on' : ''}">${L('ستوري', 'Story', 'قصة')}</button><button data-size="square" class="${o.size === 'square' ? 'on' : ''}">${L('مربعة', 'Square', 'مربعة')}</button></div>
          <div class="st-themes" role="group" aria-label="${L('الشكل', 'Look', 'الشكل')}">${[['paper', '#f7f1e3', L('ورق', 'Paper', 'ورق')], ['night', '#141a33', L('ليلي', 'Night', 'ليلي')], ['cover', 'linear-gradient(135deg,#d9a22b,#23347a)', L('ألوان الغلاف', 'Cover colours', 'ألوان الغلاف')]].map(([k, c, t]) => `<button class="st-th${o.theme === k ? ' on' : ''}" data-st-theme="${k}" style="--c:${c}" aria-label="${t}" title="${t}"></button>`).join('')}</div>
        </div>
        <details class="st-more"><summary>${icon('sliders')}<span>${L('خيارات تانية', 'More options', 'خيارات أخرى')}</span>${icon('down', 'st-chev')}</summary>
          <div class="st-sws">${hasCrop && hasText ? sw('crop', o.crop, L('الجزء المظلّل', 'The highlight', 'الجزء المظلّل')) + sw('words', o.words, mine ? L('كلامي', 'My words', 'كلماتي') : L('الكلام', 'The words', 'الكلام')) : ''}${sw('name', o.name, mine ? L('اسمي', 'My name', 'اسمي') : L('الاسم', 'The name', 'الاسم'))}${sw('meta', o.meta, L('الكتاب والصفحة', 'Book and page', 'الكتاب والصفحة'))}${book.cover ? sw('cover', o.cover, L('صورة الغلاف', 'The cover', 'صورة الغلاف')) : ''}</div>
          ${parts.length > 1 ? `<button type="button" class="lnk sm" data-trim aria-expanded="false">${icon('edit')}${L('اختار جزء من الكلام', 'Use only part of the words', 'اختر جزءًا من الكلام')}</button>
          <div class="st-trim" hidden><small class="muted">${L('دوس على جملة تشيلها أو ترجّعها', 'Tap a sentence to drop or keep it', 'المس جملة لتحذفها أو تعيدها')}</small>
            <div class="st-parts">${parts.map((pt, i) => `<button type="button" class="st-part on" data-part="${i}" aria-pressed="true" dir="auto">${esc(pt.t)}</button>`).join('')}</div>
            <div class="row-btns"><button type="button" class="btn ghost sm" data-parts="all">${L('الكلام كله', 'All of it', 'النص كله')}</button></div></div>` : ''}
        </details>
        <div class="row-btns center"><button class="btn" data-story-share>${icon('share')}<span>${L('شارك', 'Share')}</span></button></div>`,
      onMount: (body) => {
        const remember = () => U.store.set('storyOpts', { size: o.size, theme: o.theme, name: o.name, meta: o.meta, cover: o.cover });
        const draw = async () => {
          const g = ++gen;
          const box = body.querySelector('#story-prev');
          box.classList.add('busy');
          const blobs = await V.storyCards(n, o);
          if (g !== gen || api.closed) return;
          urls.forEach((u) => URL.revokeObjectURL(u));
          urls = blobs.map((b) => URL.createObjectURL(b));
          box.classList.remove('busy');
          box.classList.toggle('sq', o.size === 'square');
          box.innerHTML = urls.map((u, i) => `<img src="${u}" alt="${esc(L(`صورة ${L.num(i + 1)}`, `Picture ${i + 1}`, `صورة ${L.num(i + 1)}`))}">`).join('');
          const cnt = body.querySelector('#st-n');
          cnt.hidden = urls.length < 2;
          cnt.textContent = L(`${L.count(urls.length, 'picture')} • اسحب`, `${urls.length} pictures • swipe`, `${L.count(urls.length, 'picture')} • اسحب`);
          api.blobs = blobs;
        };
        draw();
        const redraw = U.debounce(draw, 350);
        body.addEventListener('click', async (e) => {
          const s = e.target.closest('[data-size]');
          if (s) {
            o.size = s.dataset.size;
            body.querySelectorAll('[data-size]').forEach((b) => b.classList.toggle('on', b === s));
            remember();
            return draw();
          }
          const t = e.target.closest('[data-st-theme]');
          if (t) {
            o.theme = t.dataset.stTheme;
            body.querySelectorAll('[data-st-theme]').forEach((b) => b.classList.toggle('on', b === t));
            remember();
            return draw();
          }
          if (e.target.closest('[data-trim]')) {
            const tr = body.querySelector('.st-trim');
            tr.hidden = !tr.hidden;
            e.target.closest('[data-trim]').setAttribute('aria-expanded', String(!tr.hidden));
            return;
          }
          const part = e.target.closest('[data-part]');
          if (part) {
            const i = +part.dataset.part;
            if (keep.has(i) && keep.size === 1) return U.toast(L('لازم تفضل جملة واحدة على الأقل', 'Keep at least one sentence', 'أبقِ جملة واحدة على الأقل'));
            keep.has(i) ? keep.delete(i) : keep.add(i);
            part.classList.toggle('on', keep.has(i));
            part.setAttribute('aria-pressed', String(keep.has(i)));
            o.text = keep.size === parts.length ? null : partsText();
            return redraw();
          }
          if (e.target.closest('[data-parts="all"]')) {
            parts.forEach((_, i) => keep.add(i));
            body.querySelectorAll('[data-part]').forEach((b) => (b.classList.add('on'), b.setAttribute('aria-pressed', 'true')));
            o.text = null;
            return draw();
          }
          if (!e.target.closest('[data-story-share]')) return;
          try {
            const blobs = api.blobs || (await V.storyCards(n, o));
            await V.sharePicture(blobs, 'naqra-sawa-quote.png', L(`من «${book.title || ''}» — بنقراه سوا 📚`, `From “${book.title || ''}” — we're reading it together 📚`, `من «${book.title || ''}» — نقرؤه معًا 📚`), L('شارك الاقتباس', 'Share the quote', 'شارك الاقتباس'));
          } catch (er) {
            if (er && er.name !== 'AbortError') console.warn('story', er);
          }
        });
        body.addEventListener('change', (e) => {
          const k = e.target.dataset && e.target.dataset.o;
          if (!k) return;
          o[k] = e.target.checked;
          if (!o.crop && !o.words) {
            // one of the two stays
            o[k === 'crop' ? 'words' : 'crop'] = true;
            const other = body.querySelector(`[data-o="${k === 'crop' ? 'words' : 'crop'}"]`);
            if (other) other.checked = true;
          }
          if (['name', 'meta', 'cover'].includes(k)) remember();
          draw();
        });
      },
    });
    api.onClose = () => urls.forEach((u) => URL.revokeObjectURL(u));
  };
})();
