/* Reading journal, a year at a time (the first was 2026, hence the name). Only the local story sees book names and
   passages. W.paint and W.save export an allowlist of dates and reading totals. */
(function () {
  'use strict';
  const A = (window.A = window.A || {});
  const W = (A.Wrap26Data = {});
  const DAY = /^20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
  const L = (...a) => A.L(...a);

  /* ================= the numbers ================= */
  const whole = (n) => Number.isFinite(+n) ? Math.max(0, Math.round(+n)) : 0;
  const dayCount = (n) => Math.min(2000, whole(n)); // the same daily cap as G and the stats card
  // a day of that year that exists (2026-02-30 would roll over to March)
  const isDay = (k, year) => DAY.test(k || '') && +k.slice(0, 4) === year && A.U.dkey(A.U.parseD(k)) === k;
  const myDoc = () => (A.S && A.S.me && A.S.members && A.S.members.get(A.S.me)) || {};
  const thisYear = () => +A.U.today().slice(0, 4);

  /* The years to look back on, newest first: this one (its story may not have started), and every one before it with
     pages. Worked out from the days on my profile each time; nothing about it is stored. */
  W.years = () => {
    const now = thisYear();
    const before = new Set(Object.keys(myDoc().days || {}).filter((k) => DAY.test(k)).map((k) => +k.slice(0, 4)).filter((y) => y < now));
    return [now, ...[...before].filter((y) => W.get(y).pages > 0).sort((a, b) => b - a)];
  };
  /* The year the row on «أنا» plays: the last one finished; in December the one ending, so far. With only one of the
     two to tell about, that one. */
  W.main = () => {
    const now = thisYear(), last = W.years()[1];
    return !last || (A.U.today().slice(5, 7) === '12' && W.get(now).pages) ? now : last;
  };
  const yearNum = (year) => A.L.num(year, { useGrouping: false });
  W.soFar = (year) => A.U.today() <= year + '-12-31';
  W.period = (year = W.main()) => yearNum(year) + (W.soFar(year) ? A.L(' لحد النهارده', ' so far', ' حتى اليوم') : '');
  W.get = (year = W.main()) => {
    const { U } = A;
    const me = myDoc();
    const today = U.today();
    const out = { year, pages: 0, days: 0, months: new Array(12).fill(0), bestDay: '', bestPages: 0, streak: 0, firstDay: '', lastDay: '' };
    const keys = Object.keys(me.days || {}).filter((k) => isDay(k, year) && k <= today && dayCount(me.days[k]) > 0).sort();
    let run = 0, prev = '';
    for (const k of keys) {
      const n = dayCount(me.days[k]);
      out.pages += n;
      out.days++;
      out.months[+k.slice(5, 7) - 1] += n;
      if (n >= out.bestPages) (out.bestPages = n), (out.bestDay = k); // a tie: the later day, as in the stats card
      run = prev && U.addDays(prev, 1) === k ? run + 1 : 1;
      out.streak = Math.max(out.streak, run);
      prev = k;
    }
    out.firstDay = keys[0] || '';
    out.lastDay = prev;
    return out;
  };

  // Pages and recorded time belong to the account. Only use this circle's dated records
  // for books, discussions and passages. Never feed titles or excerpts to the poster.
  W.journal = (year = W.main()) => {
    const d = W.get(year), { U, S, D } = A, me = S.me, profile = S.members?.get(me) || {};
    const within = day => isDay(day, year) && day <= U.today();
    const dated = stamp => !!stamp && within(U.isoKey(stamp));
    const daily = Object.entries(profile.days || {}).filter(([day, n]) => within(day) && dayCount(n))
      .sort(([a], [b]) => a.localeCompare(b)).map(([day, n]) => [day, dayCount(n)]);
    let seconds = 0;
    for (const [day, sec] of Object.entries(profile.secs || {})) if (within(day)) seconds += Math.min(86400, whole(sec));
    const books = [];
    for (const [id, book] of S.books || []) {
      if (D.isPrivate?.(id)) continue;
      const progress = D.prog(id);
      const portions = Object.values(progress?.done || {}).filter(dated).length;
      if (portions) books.push({ id, title: book.title, portions });
    }
    books.sort((a, b) => b.portions - a.portions);
    const marks = { hl: 0, quote: 0, note: 0, take: 0, q: 0 };
    const passages = [];
    let replies = 0, answers = 0;
    const people = new Set();
    for (const n of S.notes?.values() || []) {
      const book = S.books?.get(n.b);
      if (!book || D.isPrivate?.(n.b)) continue;
      if (n.by === me && dated(n.at)) {
        const kind = n.kind || 'note';
        if (Object.hasOwn(marks, kind)) marks[kind]++;
        if (['quote', 'hl', 'take'].includes(kind)) {
          const words = A.Selection.said(n) || String(n.text || '').trim();
          if (words) passages.push({ kind, text: words, title: book.title, page: n.page, day: U.isoKey(n.at) });
        }
      }
      for (const r of Object.values(n.replies || {})) {
        if (!r?.by || !n.by || r.by === n.by || !String(r.text || '').trim() || !dated(r.at)) continue;
        if (r.by === me) { replies++; people.add(n.by); }
        else if (n.by === me) { answers++; people.add(r.by); }
      }
    }
    passages.sort((a, b) => b.day.localeCompare(a.day));
    // the characters of the people I talked with (the scene shows five, then «+N»); like the titles, never on the poster
    const faces = [...people].slice(0, 5).map((u) => D.mark?.(u)).filter(Boolean);
    return { ...d, daily, minutes: Math.round(seconds / 60), books, marks, passages: passages.slice(0, 8), replies, answers, people: people.size, faces };
  };

  W.dates = d => {
    if (!d.firstDay) return W.period(d.year);
    const first = A.L.dayShort(d.firstDay);
    const span = d.lastDay && d.lastDay !== d.firstDay ?
      L(`من ${first} لـ${A.L.dayShort(d.lastDay)}`, `${first} – ${A.L.dayShort(d.lastDay)}`, `من ${first} إلى ${A.L.dayShort(d.lastDay)}`) : first;
    return span + ' · ' + yearNum(d.year);
  };
  // whatever is passed in, the picture gets whole numbers and real dates
  const tidy = (d) => {
    d = d || {};
    const year = /^20\d\d$/.test(d.year) ? +d.year : thisYear();
    const day = (k) => (isDay(k, year) ? k : '');
    return {
      year, pages: whole(d.pages), days: whole(d.days), streak: whole(d.streak), bestPages: whole(d.bestPages),
      months: Array.from({ length: 12 }, (_, i) => whole((d.months || [])[i])),
      bestDay: day(d.bestDay), firstDay: day(d.firstDay), lastDay: day(d.lastDay),
    };
  };

  /* ================= each year's look ================= */
  /* A year keeps its own colours, so a member's years look like a shelf of different books and not one story again.
     The hours are the scenes' (`data-sky`), sunrise → night. In each: `sky` tints the frame round the card; s1 → s2
     the stage's sky from its top; `far` / `near` the hills; `edge` the lip under what lies on it; `hole` the
     notebook's punched holes; `ray` the sun's rays (white); `poster` (night) the kept picture's sky.
     ribbon: its colour, the lip under it, its ends' colour, and how the ends are cut. `land` and `air` name drawings
     in wrap26.js.
     A NEW YEAR SHOULD GET ITS OWN ENTRY HERE, before its first of January. Without one W.look makes a look out of
     the colours below: whole and different from the year before, but nobody chose it. */
  const SWALLOW = 'polygon(0 0, 100% 0, 100% 100%, 0 100%, 40% 50%)', POINT = 'polygon(0 50%, 45% 0, 100% 0, 100% 100%, 45% 100%)';
  W.LOOKS = {
    // the first one: a gold sunrise over round hills, a red ribbon, a blue night
    2026: {
      ribbon: ['#d6502f', '#9c3318', '#b03e20', SWALLOW], land: 'hills', air: 'clouds',
      hours: {
        dawn: { sky: '#f3b545', s1: '#fff0cb', s2: '#ffcd70', far: '#f6b955', near: '#e99a3f', edge: '#cf8a34' },
        day: { sky: '#6f93f0', s1: '#e4ecff', s2: '#a9c1fb', far: '#8eabf2', near: '#7a99e8', edge: '#b9c8f3' },
        noon: { sky: '#58bd86', s1: '#e2f6e4', s2: '#9edcb2', far: '#6fc592', near: '#4fae78', edge: '#3f9566' },
        rose: { sky: '#e27aa6', s1: '#ffe9f0', s2: '#f8b9cf', far: '#ee9bb9', near: '#e285a8', edge: '#d67f9f' },
        violet: { sky: '#a182e0', s1: '#f0e8ff', s2: '#c9b2f5', far: '#b094ea', near: '#9a7bdd', edge: '#8163c4', hole: '#6d50b0' },
        dusk: { sky: '#e58a62', s1: '#46459c', s2: '#f0a077', far: '#8d4f86', near: '#5f3a76' },
        night: { sky: '#3e5bd0', s1: '#14215f', s2: '#3f5bcb', far: '#2b43a6', near: '#1e3288', ray: '#ffd56b', poster: ['#0f1a52', '#22399a', '#4a63cf'] },
      },
    },
    // blossom: a pink morning over green hills with a branch in flower, a violet ribbon, a plum night
    2027: {
      ribbon: ['#7a45c4', '#4f2790', '#6133a6', POINT], land: 'peaks', air: 'blossom',
      hours: {
        dawn: { sky: '#ee8ba3', s1: '#fff0f3', s2: '#ffb8c8', far: '#86d2a4', near: '#5ab584', edge: '#d97f98' },
        day: { sky: '#45b1cf', s1: '#e2f8fb', s2: '#a3deee', far: '#86d3a9', near: '#5fbb88', edge: '#93cfe0' },
        noon: { sky: '#e6a93a', s1: '#fff6d8', s2: '#ffdd8c', far: '#f2c067', near: '#e0a145', edge: '#b97f2c' },
        rose: { sky: '#a98fe6', s1: '#f2ecff', s2: '#cfc0f8', far: '#b3a0f0', near: '#9b84e2', edge: '#8a6fd0' },
        violet: { sky: '#58bd86', s1: '#e6f9ec', s2: '#abe3c2', far: '#7dcd9e', near: '#5ab481', edge: '#4c9f70', hole: '#37795a' },
        dusk: { sky: '#e8807f', s1: '#5a2f86', s2: '#ff9f8a', far: '#8b3f7d', near: '#5e2a63' },
        night: { sky: '#8a5cd0', s1: '#2a1458', s2: '#8450c4', far: '#5a2f9e', near: '#43217c', ray: '#ffd56b', poster: ['#24124a', '#4b2787', '#8a55bd'] },
      },
    },
  };
  // for a year with no entry: the light hours of the two above in another order, one of their evenings, one of five
  // ribbons (each clear of the sunrise it hangs in)
  const SKIES = [[2026, 'dawn'], [2027, 'dawn'], [2026, 'noon'], [2027, 'day'], [2026, 'rose'], [2027, 'violet'], [2027, 'rose'], [2026, 'day'], [2026, 'violet'], [2027, 'noon']];
  const RIBBONS = [['#7a45c4', '#4f2790', '#6133a6'], ['#3558d4', '#1e3690', '#2a47b0'], ['#c2417a', '#8f2752', '#a63368'], ['#d6502f', '#9c3318', '#b03e20'], ['#1b8a58', '#0e5d3d', '#14704a']];
  W.look = (year) => {
    const own = W.LOOKS[year];
    if (own) return own;
    const i = (((year - 2026) % 10) + 10) % 10, a = W.LOOKS[i % 2 ? 2027 : 2026], b = W.LOOKS[i % 2 ? 2026 : 2027];
    const hours = { dusk: b.hours.dusk, night: a.hours.night };
    ['dawn', 'day', 'noon', 'rose', 'violet'].forEach((hour, k) => {
      const [y, from] = SKIES[(i + k * 7) % 10];
      hours[hour] = W.LOOKS[y].hours[from];
    });
    return { ribbon: [...RIBBONS[i % 5], a.ribbon[3]], land: b.land, air: a.air, hours };
  };

  /* ================= the picture ================= */
  // drawn on a 1080×1920 sheet, whatever the canvas' size
  const SW = 1080, SH = 1920, OUT = 1440;
  const DISP = (px, w = 600) => `${w} ${px}px "Readex Pro", "Amiri", system-ui, sans-serif`;

  W.ready = async () => {
    const f = document.fonts;
    if (!f || !f.load) return;
    // both scripts of each weight: a canvas does not wait for a font as the page does
    const all = Promise.all([DISP(40, 700), DISP(40, 600), DISP(40, 500)].map((x) => f.load(x, 'بحر ١٢ Sea 12').catch(() => {})));
    await Promise.race([all, new Promise((r) => setTimeout(r, 4000))]); // a font that never answers: the phone's own
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sheet = (w, h) => {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  };

  /* The story's last scene, as a poster: the night sky with the gold rays, the pages on the app's eight-point star over
     a pile of books, and the rest of the year on a white card. Totals and dates only. */
  function poster(g, d, rtl) {
    const sky = W.look(d.year).hours.night.poster;
    const ink = '#1b1f2a', soft = '#4f5465', lapis = '#2441a3', gold = '#e0a526', cream = '#fff4d6';
    const fade = (x0, y0, x1, y1, ...stops) => {
      const v = g.createLinearGradient(x0, y0, x1, y1);
      stops.forEach((c, i) => v.addColorStop(i / (stops.length - 1), c));
      return v;
    };
    const box = (x, y, w, h, r, c) => {
      g.fillStyle = c;
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      g.fill();
    };
    // words centred on x, smaller when they would pass `width`
    const text = (value, x, y, width, size, color) => {
      g.fillStyle = color;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.direction = rtl ? 'rtl' : 'ltr';
      g.font = DISP(size, 700);
      while (g.measureText(value).width > width && size > 22) g.font = DISP(--size, 700);
      g.fillText(value, x, y, width);
    };
    const star8 = (x, y, r, c) => {
      g.beginPath();
      for (let k = 0; k < 16; k++) {
        const a = (k * Math.PI) / 8 - Math.PI / 2, q = k % 2 ? r * 0.765 : r;
        g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
      }
      g.closePath();
      g.fillStyle = c;
      g.fill();
    };
    const twinkle = (x, y, r) => {
      g.beginPath();
      g.moveTo(x, y - r);
      for (const [px, py] of [[x + r, y], [x, y + r], [x - r, y], [x, y - r]]) g.quadraticCurveTo(x, y, px, py);
      g.fillStyle = '#ffe7a6';
      g.fill();
    };

    g.fillStyle = fade(0, 0, 0, SH, ...sky);
    g.fillRect(0, 0, SW, SH);
    // rays behind the star, going out before the picture's edges
    const cx = SW / 2, cy = 770;
    const glow = g.createRadialGradient(cx, cy, 200, cx, cy, 760);
    glow.addColorStop(0, 'rgba(255,213,107,.5)');
    glow.addColorStop(1, 'rgba(255,213,107,0)');
    g.fillStyle = glow;
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8;
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, 800, a - 0.1, a + 0.1);
      g.closePath();
      g.fill();
    }
    for (const [x, y, r] of [[150, 420, 26], [905, 330, 20], [955, 610, 28], [118, 700, 16], [215, 985, 20], [890, 1010, 16], [300, 190, 14], [800, 175, 18]]) twinkle(x, y, r);
    g.strokeStyle = 'rgba(255,213,107,.55)';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(44, 44, SW - 88, SH - 88, 56);
    g.stroke();

    text(L('نقرأ سوا', 'Read Together'), cx, 140, 500, 42, '#ffd56b');
    text(L('سنتي في القراية', 'My reading year', 'سنتي في القراءة'), cx, 246, 880, 92, '#fff');
    text(W.dates(d), cx, 352, 860, 42, '#dfe5ff');

    // the pile the star stands on
    for (const [y, x, w, c, under] of [[1176, 246, 588, '#3f62e6', '#1b3088'], [1112, 300, 480, '#22a366', '#12703f'], [1048, 336, 408, '#e2664a', '#ab3d24']]) {
      box(x, y + 10, w, 58, 16, under);
      box(x, y, w, 58, 16, c);
      box(x + 44, y + 11, w - 44, 36, 9, cream);
      box(x + 60, y + 22, w - 78, 3, 1, '#e2cc9a');
      box(x + 60, y + 33, w - 78, 3, 1, '#e2cc9a');
      box(x + 16, y, 6, 58, 0, '#ffd56b');
      box(x + 28, y, 6, 58, 0, '#ffd56b');
    }
    star8(cx, cy + 16, 340, '#8f6410');
    star8(cx, cy, 340, fade(300, 450, 780, 1090, '#ffe08a', gold, '#c98c14'));
    star8(cx, cy, 286, '#fff6dc');
    text(A.L.num(d.pages), cx, cy - 30, 380, 190, lapis);
    text(d.pages < 3 ? L('صفحاتي', 'My pages', 'صفحاتي') : L('صفحة قريتها', 'pages read', 'صفحة قرأتها'), cx, cy + 100, 360, 50, '#7f5200');

    // the card: days, the longest run and the best day
    box(110, 1312, SW - 220, 472, 56, sky[0]);
    box(110, 1300, SW - 220, 472, 56, '#fff');
    const run = L('أيام ورا بعض', 'Days in a row', 'أيام متتالية');
    [[d.days, L('أيام قراية', 'Reading days', 'أيام قراءة'), '#e8ecfa', lapis], [d.streak, run, '#ffe9df', '#a8361a']].forEach(([n, label, back, tone], i) => {
      const x = rtl === !!i ? 160 : 552;
      box(x, 1348, 368, 232, 36, back);
      text(A.L.num(n), x + 184, 1430, 320, 112, tone);
      text(label, x + 184, 1530, 330, 40, soft);
    });
    box(160, 1610, 760, 114, 36, '#fff4d6');
    text(d.bestDay
      ? L(`أحسن يوم: ${A.L.dayShort(d.bestDay)} · ${A.L.count(d.bestPages, 'page', 'nom')}`, `Best day: ${A.L.dayShort(d.bestDay)} · ${A.L.count(d.bestPages, 'page', 'nom')}`, `أفضل يوم: ${A.L.dayShort(d.bestDay)} · ${A.L.count(d.bestPages, 'page', 'nom')}`)
      : L('أول صفحة مستنياك', 'Your first page awaits', 'صفحتك الأولى بانتظارك'), cx, 1667, 700, 44, d.bestDay ? '#7f5200' : ink);
  }

  W.paint = (data, o) => {
    const d = tidy(data), rtl = A.L.isAr();
    const w = clamp(Math.round((o && o.w) || OUT), 270, 2160), k = w / SW;
    const cv = sheet(w, (w * 16) / 9), g = cv.getContext('2d');
    if (!g) throw new Error('no canvas');
    g.scale(k, k);
    poster(g, d, rtl);
    return cv;
  };

  /* ================= keeping it on the phone ================= */
  const png = (cv) =>
    new Promise((res, rej) => {
      cv.toBlob((b) => (b && b.size ? res(b) : rej(new Error('no picture'))), 'image/png');
    });
  const base64 = (blob) =>
    new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1] || '');
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    });
  // the APK's GalleryPlugin (as in pics.js), or null: the web, or an APK from before it
  const gallery = () => {
    const P = A.P, C = window.Capacitor;
    if (!P || !P.native || !P.plugin || !C) return null;
    const has = typeof C.isPluginAvailable === 'function' ? C.isPluginAvailable('Gallery') : !!(C.Plugins && C.Plugins.Gallery);
    return has ? P.plugin('Gallery') : null;
  };
  const missing = (e) => !!e && (e.code === 'UNIMPLEMENTED' || /not implemented/i.test(String(e.message || '')));
  const leftIt = (e) => !!e && (e.code === 'declined' || e.name === 'AbortError' || /cancel/i.test(String(e.message || '')));
  const say = (t, kind) => A.U.toast(t, kind);

  W.fileName = (year) => `naqra-sawa-${year}.png`;
  async function picture(data) {
    await W.ready();
    let err;
    // a phone short of memory gives an empty picture: once more at 1080×1920
    for (const w of [OUT, SW]) {
      let cv = null;
      try {
        cv = W.paint(data, { w });
        return await png(cv);
      } catch (e) {
        err = e;
      } finally {
        if (cv) cv.width = cv.height = 0;
      }
    }
    throw err;
  }
  async function keep(data) {
    data = data || W.get();
    const name = W.fileName(tidy(data).year);
    let blob;
    try {
      blob = await picture(data);
    } catch (e) {
      console.warn('wrap26 picture', e);
      say(L('الصورة ماتعملتش. جرّب تاني.', "Couldn't make the picture. Try again.", 'تعذّر إنشاء الصورة. حاول مرة أخرى.'), 'warn');
      return false;
    }
    try {
      const gal = gallery();
      if (gal) {
        try {
          await gal.save({ data: await base64(blob), mime: 'image/png', name, album: 'نقرأ سوا' });
          say(L('اتحفظت في الصور ✓', 'Saved to Photos ✓', 'حُفظت في الصور ✓'));
          return true;
        } catch (e) {
          if (!missing(e)) throw e;
        }
      }
      const dl = A.S && A.S.downloads;
      if (!dl) throw new Error('no downloads');
      await dl.save({ filename: name, data: blob });
      // an APK from before the plugin opened its share sheet: where the picture went is not known here
      if (!(A.P && A.P.native)) say(L('الصورة اتحفظت ✓', 'Picture saved ✓', 'حُفظت الصورة ✓'));
      return true;
    } catch (e) {
      if (leftIt(e)) return false; // they closed the sheet themselves
      console.warn('wrap26 save', e);
      say(e && e.code === 'denied'
        ? L('محتاج إذن التخزين عشان أحفظها', 'Storage permission is needed to save it', 'يلزم إذن التخزين لحفظها')
        : L('الصورة ماتحفظتش. جرّب تاني.', "Couldn't save the picture. Try again.", 'تعذّر حفظ الصورة. حاول مرة أخرى.'), 'warn');
      return false;
    }
  }
  let busy = null; // a second tap while it is being made waits for the same picture
  W.save = (data) => busy || (busy = keep(data).finally(() => (busy = null)));
})();
