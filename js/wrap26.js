/* «سنتي في القراية»: the reader's year as a short story, one idea a scene. Every scene is a stage (a picture with my
   own character in it, as in the characters' album) over a caption with edged tiles, and the stages go from sunrise to
   night so the seven read as one day. Every year has its own look (`LOOKS` in wrap26-data.js): the colours of the
   hours, the ribbon, the hills and what is in the air. What is shown here stays on the phone; the picture to keep goes through
   Wrap26Data.paint, which takes only public-safe totals and dates. */
(function () {
  'use strict';
  const A = window.A;
  const Wrap = (A.Wrap26 = {});
  const L = (...args) => A.L(...args);
  const { esc, icon } = A.U;
  const num = (n) => A.L.num(n);
  const btn = (k, t) => `<button type="button" class="w26-b w26-${k}">${t}</button>`;

  /* ================= pieces of a scene ================= */
  /* «١١٤ صفحة» → the number to draw big and the word after it. One and two are words of their own in Arabic
     («صفحتين»), so they are drawn whole and no word follows. */
  const split = (n, noun) => {
    const all = A.L.count(n, noun, 'nom'), digits = num(n);
    return all.startsWith(digits) ? { big: digits, unit: all.slice(digits.length).trim(), n } : { big: all, unit: '' };
  };
  /* The big number of a stage, as a sticker: a white edge round it and a lip under it (an SVG, for the round corners a
     text stroke has nowhere else). It counts up as the scene opens, so it is hidden from screen readers: the scene
     says it once in a sentence of its own. */
  const sticker = ({ big, unit, n }) => {
    const w = 34 + 60 * Math.max(1, big.length);
    const text = (cls, y) => `<text class="${cls}" x="${w / 2}" y="${y}" text-anchor="middle">${esc(big)}</text>`;
    return `<div class="jr-count" aria-hidden="true"><svg class="jr-big" viewBox="0 0 ${w} 112" style="--r:${w / 112}"${n ? ` data-to="${n}"` : ''}>${text('lip', 95)}${text('edge', 88)}${text('', 88)}</svg>${unit ? `<span>${esc(unit)}</span>` : ''}</div>`;
  };
  const tile = (ic, tone, value, label) =>
    `<div class="jr-tile ${tone}"><i>${icon(ic)}</i><p><strong${/^[\d٠-٩]/.test(value) ? '' : ' class="word"'}>${value}</strong><span>${label}</span></p></div>`;
  const tiles = (...items) => `<div class="jr-nums">${items.join('')}</div>`;
  const note = (t, ic) => `<p class="jr-note">${ic ? icon(ic) : ''}${t}</p>`;

  /* A member's character, moving. One whose animation leaves the picture for part of its loop (a ghost, a bee) keeps
     the whole pose the picker uses: here it stands on something, and an empty place would look broken. */
  const face = (emoji, key, cls = '') => {
    const P = A.Play;
    if (!emoji) return '';
    if (!P?.animated(emoji)) return `<span class="jr-face ${cls}" aria-hidden="true">${esc(emoji)}</span>`;
    const still = P.stillOf(emoji);
    return `<i class="lot jr-face ${cls}" aria-hidden="true" data-lot="${A.Lot.code(emoji)}" data-key="wrap-${key}" data-fb="${esc(emoji)}"${still ? ` data-still="${still}"` : ''}></i>`;
  };

  /* Three books lying on each other: what my character stands on. */
  const book = (x, y, w, colour, under) => `<g transform="translate(${x} ${y})">
      <rect y="4" width="${w}" height="27" rx="7" fill="${under}"/><rect width="${w}" height="27" rx="7" fill="${colour}"/>
      <rect x="20" y="5" width="${w - 20}" height="17" rx="4" fill="#fff4d8"/><path d="M26 11h${w - 34}M26 16h${w - 34}" stroke="#e2cc9a" stroke-width="1.5"/>
      <path d="M9 0v27M14 0v27" stroke="#ffd56b" stroke-width="2"/></g>`;
  const PILE = `<svg class="jr-pile" viewBox="0 0 240 96" aria-hidden="true">
    ${book(14, 62, 212, '#3558d4', '#1e3690')}${book(34, 32, 184, '#22a366', '#12703f')}${book(48, 2, 146, '#e2664a', '#ab3d24')}</svg>`;

  /* The land under every stage of a year is the same; its colours come from the hour (the year's look). */
  const land = (far, near) => `<svg class="jr-land" viewBox="0 0 360 120" preserveAspectRatio="none">
    <path class="far" d="${far}"/><path class="near" d="${near}"/></svg>`;
  const LAND = {
    hills: land('M0 62Q70 18 150 52T300 40T360 52V120H0Z', 'M0 90Q90 52 190 86T360 76V120H0Z'),
    peaks: land('M0 78Q58 -4 122 60Q176 104 236 44Q290 -6 360 66V120H0Z', 'M0 74Q70 62 134 88T270 84T360 60V120H0Z'),
  };
  const CLOUDS = `<svg class="jr-air" viewBox="0 0 360 200" preserveAspectRatio="xMidYMin slice">
    <g fill="#fff" opacity=".75"><path d="M18 74a15 15 0 0 1 15-15 21 21 0 0 1 39-5 16 16 0 0 1 22 20z"/><path d="M262 48a12 12 0 0 1 12-12 17 17 0 0 1 32-4 13 13 0 0 1 18 16z"/></g></svg>`;
  // a branch in flower at the top corner, and a few petals on their way down
  const flower = (x, y, r, c) => `<g transform="translate(${x} ${y})">${[0, 72, 144, 216, 288].map((a) => `<ellipse cy="${-r * 0.62}" rx="${r * 0.46}" ry="${r * 0.6}" transform="rotate(${a})" fill="${c}"/>`).join('')}<circle r="${r * 0.3}" fill="#f0b32f"/></g>`;
  const petal = (x, y, a, c) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M0 -6Q6 -1 0 6Q-6 -1 0 -6Z" fill="${c}"/>`;
  const BLOSSOM = `<svg class="jr-air" viewBox="0 0 360 200" preserveAspectRatio="xMidYMin slice">
    <path fill="#fff" opacity=".75" d="M262 64a12 12 0 0 1 12-12 17 17 0 0 1 32-4 13 13 0 0 1 18 16z"/>
    <g fill="none" stroke="#8a5a44" stroke-linecap="round"><path d="M-6 26Q30 20 50 32T84 36" stroke-width="5"/><path d="M30 24Q42 6 62 8M52 33Q58 52 72 60" stroke-width="3.5"/></g>
    ${flower(14, 24, 13, '#ff8fae')}${flower(40, 30, 11, '#fff')}${flower(63, 9, 11, '#ff8fae')}${flower(56, 37, 12, '#ffb3c7')}${flower(74, 61, 10, '#ff8fae')}${flower(84, 36, 9, '#fff')}
    ${petal(140, 74, 30, '#ff8fae')}${petal(34, 88, -40, '#ffb3c7')}${petal(226, 40, 70, '#ff8fae')}${petal(306, 98, 20, '#ffb3c7')}${petal(338, 26, -20, '#ff8fae')}</svg>`;
  const AIR = { clouds: CLOUDS, blossom: BLOSSOM };
  const STARS = `<svg class="jr-air" viewBox="0 0 360 200" preserveAspectRatio="xMidYMin slice"><g fill="#ffe7a6">
    ${[[28, 40, 5], [74, 96, 3], [110, 26, 3], [158, 62, 2.5], [214, 24, 3.5], [262, 82, 3], [300, 34, 5], [336, 112, 3.5], [20, 142, 3]]
      .map(([x, y, r]) => `<path class="tw" d="M${x} ${y - r * 2}q${r * 0.4} ${r * 1.6} ${r * 2} ${r * 2}q${-r * 1.6} ${r * 0.4} ${-r * 2} ${r * 2}q${-r * 0.4} ${-r * 1.6} ${-r * 2} ${-r * 2}q${r * 1.6} ${-r * 0.4} ${r * 2} ${-r * 2}z"/>`).join('')}</g></svg>`;
  // two strings of lamps, as on a summer evening's gathering
  const LAMPS = `<svg class="jr-air" viewBox="0 0 360 200" preserveAspectRatio="xMidYMin slice">
    <path d="M-10 14Q90 74 190 22T370 30" fill="none" stroke="#1b1f4a" stroke-width="2.5"/>
    ${[[34, 37], [84, 49], [136, 42], [186, 25], [238, 21], [290, 30], [338, 34]]
      .map(([x, y], i) => `<g class="lamp"><path d="M${x} ${y}v7" stroke="#1b1f4a" stroke-width="2.5"/><circle cx="${x}" cy="${y + 15}" r="17" fill="#ffd56b" opacity=".22"/><circle cx="${x}" cy="${y + 15}" r="8.5" fill="${['#ffd56b', '#ff9d7a', '#fff0bd'][i % 3]}"/></g>`).join('')}</svg>`;
  const RAYS = '<i class="jr-rays"></i>';

  /* a year's stage: `data-sky` is the hour (what stands there and how), the colours are that year's */
  const hues = (hour) => ['s1', 's2', 'far', 'near', 'edge', 'hole', 'ray'].filter((k) => hour[k]).map((k) => `--${k}:${hour[k]}`).join(';');
  const stageOf = (look) => (sky, back, html, cls = '') =>
    `<div class="jr-stage ${cls}" data-sky="${sky}" style="${hues(look.hours[sky])}"><div class="jr-back" aria-hidden="true">${back}${LAND[look.land]}</div>${html}</div>`;
  const ribbonOf = (year, look) => {
    const [c, lip, end, cut] = look.ribbon;
    return `<div class="jr-ribbon" aria-hidden="true" style="--rb:${c};--rb-d:${lip};--rb-e:${end};--rb-cut:${cut}">${A.L.num(year, { useGrouping: false })}</div>`;
  };
  const myMark = () => A.D?.mark?.(A.S.me) || '🐣';
  const perchOf = (key) => `<div class="jr-perch">${face(myMark(), key)}${PILE}</div>`;
  const caption = (kick, title, html = '') => `<div class="jr-cap"><div class="jr-kick">${kick}</div><h2>${title}</h2>${html}</div>`;

  /* ================= the scenes ================= */
  /* A scene is there only when the year has something for it. `ms`: how long it stays before the next one comes. */
  function chapters(d) {
    const D = A.Wrap26Data;
    const list = [];
    const add = (name, html, ms = 10000) => list.push({ name, html, ms });
    const me = myMark();
    const look = D.look(d.year), stage = stageOf(look), SUNNY = AIR[look.air];
    const scope = L('في الحلقة دي', 'In this circle', 'في هذه الحلقة');
    const date = (day) => esc(A.L.dayShort(day));
    const books = d.books || [], m = d.marks || {}, passages = d.passages || [], days = d.daily || [];

    /* 1. sunrise: the year's pages, my character on a pile of books */
    const ribbon = ribbonOf(d.year, look), perch = perchOf('me');
    if (!d.pages) {
      add(L('البداية', 'The start', 'البداية'), stage('dawn', RAYS + SUNNY, ribbon + perch, 'first') +
        caption(D.period(d.year), L('سنتك لسه هتبدأ', 'Your year is about to start', 'سنتك على وشك البداية'),
          `<p>${L('افتح كتاب عاجبك، ومن أول صفحة هنبدأ نحكي.', 'Open a book you like. The story starts with page one.', 'افتح كتابًا يعجبك، ومن أول صفحة تبدأ الحكاية.')}</p>`));
      return list;
    }
    const pages = split(d.pages, 'page'), read = split(d.days, 'day');
    const pace = split(Math.max(1, Math.round(d.pages / d.days)), 'page'); // when no time was recorded
    // minutes while they are few enough to picture, whole hours after that: a number and a word, as the other tiles
    const time = d.minutes < 600 ? split(d.minutes, 'minute') : split(Math.round(d.minutes / 60), 'hour');
    add(L('صفحاتك', 'Your pages', 'صفحاتك'), stage('dawn', RAYS + SUNNY, ribbon + sticker(pages) + perch, 'first') +
      caption(D.dates(d), L('دي سنتك في القراية', 'This was your year in books', 'هذه سنتك في القراءة'),
        `<span class="vh">${A.L.count(d.pages, 'page', 'nom')}</span>` +
        tiles(
          tile('calendar', 'lapis', read.big, L(`${read.unit} قراية`, `reading ${read.unit}`, `${read.unit} قراءة`).trim()),
          d.minutes ? tile('clock', 'jade', time.big, L(`${time.unit} قراية`, `${time.unit} of reading`, `${time.unit} قراءة`).trim())
            : tile('bookOpen', 'jade', pace.big, L(`${pace.unit} في اليوم`, `${pace.unit} a day`, `${pace.unit} في اليوم`).trim()))));

    /* 2. morning: a book on the shelf for each reading day, as tall as its pages; my character on the tallest */
    if (days.length > 1) {
      const shown = days.slice(-14);
      const peak = Math.max(...shown.map(([, n]) => n));
      const top = shown.map(([, n]) => n).lastIndexOf(peak); // a tie: the later day, as in the year's best day
      const labels = shown.length < 10; // room for a number on each book
      const best = split(d.bestPages, 'page'), run = split(d.streak, 'day');
      add(L('أيامك', 'Your days', 'أيامك'), stage('day', SUNNY, `
        <p class="jr-pick" aria-live="polite">${L('دوس على أي يوم', 'Tap any day', 'اضغط على أي يوم')}</p>
        <div class="jr-chart">${shown.map(([k, n], i) => `<button type="button" class="${i === top ? 'best' : ''}" style="--h:${Math.max(8, (n / peak) * 100)}%;--i:${i}" aria-label="${date(k)} · ${A.L.count(n, 'page', 'nom')}">
          ${i === top ? face(me, 'me') : ''}<i>${labels ? `<small>${num(n)}</small>` : ''}</i></button>`).join('')}</div>
        <div class="jr-shelf"><span>${date(shown[0][0])}</span><span>${date(shown.at(-1)[0])}</span></div>`, 'days') +
        caption(days.length > 14 ? L('آخر ١٤ يوم قراية', 'Your last 14 reading days', 'آخر ١٤ يوم قراءة') : L('يوم بيوم', 'Day by day', 'يومًا بيوم'),
          L(`قريت في ${A.L.count(d.days, 'day')}`, `You read on ${A.L.count(d.days, 'day')}`, `قرأت في ${A.L.count(d.days, 'day')}`),
          tiles(
            tile('star', 'gold', best.big, L(`${best.unit} يوم ${date(d.bestDay)}`, `${best.unit} on ${date(d.bestDay)}`, `${best.unit} يوم ${date(d.bestDay)}`).trim()),
            tile('flame', 'flame', run.big, L(`${run.unit} ورا بعض`, `${run.unit} in a row`, `${run.unit} متتالية`).trim())) +
          note(L('من غير أيام الحماية', 'Freeze days not counted', 'دون أيام الحماية'))), 12000);
    }

    /* 3. noon: my books on a podium, the one with the most finished portions on top */
    if (books.length) {
      const cover = (b) => A.V.cover((b.id && A.S.books?.get(b.id)) || { title: b.title });
      const step = (b, place) => `<div class="jr-step p${place}">${place === 1 ? face(me, 'me') : ''}${cover(b)}<b>${place === 1 && books.length < 3 ? icon('star') : ''}${A.L.count(b.portions, 'wird', 'nom')}</b></div>`;
      const portions = split(books.reduce((n, b) => n + b.portions, 0), 'wird'), many = split(books.length, 'book');
      add(L('كتبك', 'Your books', 'كتبك'), stage('noon', RAYS + SUNNY, `<div class="jr-podium${books.length < 3 ? ' few' : ''}" aria-hidden="true">${(books.length < 3 ? [[books[0], 1], [books[1], 2]] : [[books[1], 2], [books[0], 1], [books[2], 3]])
          .filter(([b]) => b).map(([b, place]) => step(b, place)).join('')}</div>`) +
        caption(scope, L('كتاب السنة بتاعك', 'Your book of the year', 'كتاب سنتك'),
          `<p class="jr-title"><bdi>${esc(books[0].title)}</bdi></p>` +
          tiles(
            tile('check', 'jade', portions.big, L(`${portions.unit} خلّصتها`, `${portions.unit} finished`, `${portions.unit} أتممتها`).trim()),
            tile('books', 'gold', many.big, L(`${many.unit} قريت فيها`, `${many.unit} read from`, `${many.unit} قرأت فيها`).trim()))));
    }

    /* 4. a passage I marked, on its page, the marker going over it */
    if (passages.length) {
      add(L('كلام علّمته', 'A line you marked', 'كلام علّمته'), stage('rose', SUNNY, `<div class="jr-sheet tilt">${face(me, 'me', 'peek')}<div class="jr-page jr-quote"></div></div>`, 'grow') +
        caption(scope, L('كلام وقفت عنده', 'Words that stopped you', 'كلمات توقّفت عندها'),
          (passages.length > 1 ? btn('another', icon('refresh') + L('سطر تاني', 'Another one', 'مقطع آخر')) : '') +
          note(L('مش هيظهر في الصورة اللي هتحفظها', 'Stays out of the picture you save', 'لن يظهر في الصورة المحفوظة'), 'lock')), 16000);
    }

    /* 5. my notebook: a marker stroke for each kind of mark, as long as its count */
    const kinds = [
      ['hl', L('تظليل', 'Highlights')], ['quote', L('اقتباسات', 'Quotes')], ['note', L('ملاحظات', 'Notes')],
      ['q', L('أسئلة', 'Questions')], ['take', L('خلاصات', 'Takeaways')],
    ].filter(([k]) => m[k]).sort((a, b) => m[b[0]] - m[a[0]]);
    const marks = kinds.reduce((n, [k]) => n + m[k], 0);
    if (marks) {
      const most = m[kinds[0][0]];
      add(L('دفترك', 'Your notebook', 'دفترك'), stage('violet', SUNNY, `<div class="jr-sheet">${face(me, 'me', 'peek')}<div class="jr-pad">
          ${sticker(split(marks, 'mark'))}
          <div class="jr-ledger">${kinds.map(([k, t], i) => `<div style="--k:var(--k-${k});--kt:var(--k-${k}-t);--w:${m[k] / most};--i:${i}"><span>${t}</span><i><b>${num(m[k])}</b></i></div>`).join('')}</div></div></div>`, 'grow') +
        caption(scope, L('سبت علامتك في الكتب', 'You left your mark on these books', 'تركت أثرك في الكتب'),
          `<span class="vh">${A.L.count(marks, 'mark', 'nom')}</span><p>${L('أنهي فكرة منهم جرّبتها في حياتك؟', 'Which of these ideas have you tried in real life?', 'أيّ فكرة منها جرّبتها في حياتك؟')}</p>`));
    }

    /* 6. evening: the people I talked with about the books */
    if (d.people) {
      const mates = d.faces || [], more = d.people - mates.length;
      const n = d.people, wrote = split(d.replies, 'reply'), got = split(d.answers, 'reply');
      const bubble = (i) => `<svg class="say" viewBox="0 0 44 36" aria-hidden="true"><path d="M8 2h28a6 6 0 0 1 6 6v12a6 6 0 0 1-6 6H26l-6 8-2-8H8a6 6 0 0 1-6-6V8a6 6 0 0 1 6-6z" fill="${i % 2 ? '#fff' : '#ffd56b'}" stroke="#1b1f4a" stroke-opacity=".25"/><path d="M10 10h${i % 2 ? 24 : 18}M10 17h${i % 2 ? 14 : 22}" stroke="${i % 2 ? '#2441a3' : '#7f5200'}" stroke-width="3" stroke-linecap="round"/></svg>`;
      add(L('أصحابك', 'Your friends', 'رفاقك'), stage('dusk', LAMPS, `<div class="jr-mates" aria-hidden="true">
          ${mates.map((e, i) => `<div style="--i:${i}">${bubble(i)}${face(e, 'mate-' + i)}</div>`).join('')}${more > 0 && mates.length ? `<b>+${num(more)}</b>` : ''}</div>
          <div class="jr-rug">${face(me, 'me')}</div>`) +
        caption(scope,
          L(n === 1 ? 'اتكلمت في الكتب مع حد من أصحابك' : `اتكلمت في الكتب مع ${n === 2 ? 'اتنين' : num(n)} من أصحابك`,
            `You talked books with ${n === 1 ? 'a friend' : `${n} friends`}`,
            n === 1 ? 'تحدّثت عن الكتب مع أحد رفاقك' : `تحدّثت عن الكتب مع ${n === 2 ? 'اثنين' : num(n)} من رفاقك`),
          tiles( // one of the two may be missing: people I answered, or people who answered me
            d.replies ? tile('send', 'lapis', wrote.big, L(`${wrote.unit} كتبتها`, `${wrote.unit} you wrote`, `${wrote.unit} كتبتها`).trim()) : '',
            d.answers ? tile('chat', 'rose', got.big, L(`${got.unit} وصلتك`, `${got.unit} you got`, `${got.unit} وصلتك`).trim()) : '')));
    }

    /* 7. night: the picture to keep */
    add(L('صورتك', 'Your picture', 'صورتك'), stage('night', RAYS + STARS, `<div class="jr-gift"><div class="jr-print"></div>${face(me, 'me')}</div>`, 'last') +
      caption(D.period(d.year), L('خد سنتك معاك', 'Take your year with you', 'خذ سنتك معك'),
        note(L('أرقام بس، من غير أسماء ولا كلام من كتبك', 'Numbers only: no names, no words from your books', 'أرقام فقط، دون أسماء أو نصوص من كتبك'), 'lock')));
    return list;
  }

  /* ================= the player ================= */
  let current = null;
  function show(raw) {
    if (current && !current.closed) return current;
    const V = A.V, D = A.Wrap26Data;
    const list = chapters(raw), rtl = A.L.isAr();
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let i = 0, paused = false, saving = false;
    let clock, settle, counting;
    const wrap = document.createElement('div');
    wrap.className = 'w26';
    wrap.dir = rtl ? 'rtl' : 'ltr';
    wrap.tabIndex = -1;
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', L('سنتي في القراية', 'My reading year', 'سنتي في القراءة'));
    wrap.innerHTML = `<div class="jr-shell"><header><div class="w26-prog">${list.map(() => '<i><b></b></i>').join('')}</div>
      <div class="w26-row"><strong>${L('سنتي في القراية', 'My reading year', 'سنتي في القراءة')}</strong><span class="w26-where"></span>${btn('pause', '')}${btn('again', L('من الأول', 'Replay', 'من البداية'))}${btn('x', L('قفل', 'Close', 'إغلاق'))}</div></header>
      <div class="jr-body"><section class="w26-text" aria-live="polite"></section></div>
      <nav class="w26-nav">${btn('prev', L('اللي فات', 'Back', 'السابق'))}${btn('next', '')}</nav></div>`;
    const prevFocus = document.activeElement;
    V?.hideHint?.();
    (document.getElementById('layers') || document.body).append(wrap);
    const $ = (selector) => wrap.querySelector(selector);
    const text = $('.w26-text'), nextB = $('.w26-next'), prevB = $('.w26-prev'), pauseB = $('.w26-pause'), againB = $('.w26-again');
    const api = { el: wrap, body: text, closed: false };

    const stopClock = () => {
      if (!clock) return;
      clock.onfinish = null;
      clock.cancel();
      clock = null;
    };
    const write = (el, n) => {
      for (const t of el.children) t.textContent = num(n);
    };
    /* A scene's entrance runs while `.in` is on. Taking it off (its time is up, a pause, a tap on a day) leaves
       everything in its finished place, so a pause never holds a half-grown bar and «كمّل» never plays it again. */
    const settled = () => {
      clearTimeout(settle);
      cancelAnimationFrame(counting);
      text.classList.remove('in');
      for (const el of text.querySelectorAll('.jr-big[data-to]')) write(el, +el.dataset.to);
    };
    const enter = (dir) => {
      settled();
      if (media.matches || paused) return;
      text.style.setProperty('--from', dir * (rtl ? -1 : 1));
      void text.offsetWidth; // the same class again must start over
      text.classList.add('in');
      settle = setTimeout(settled, 3200);
      // the big number runs up to its value, quickly at first
      const big = text.querySelector('.jr-big[data-to]');
      if (!big) return;
      const to = +big.dataset.to, t0 = performance.now() + 250;
      const step = (t) => {
        const k = Math.min(1, Math.max(0, (t - t0) / 1100));
        write(big, Math.round(to * (1 - (1 - k) ** 3)));
        if (k < 1) counting = requestAnimationFrame(step);
      };
      counting = requestAnimationFrame(step);
    };
    /* The app's own confetti, moved into this layer: on the body it would fall behind it. */
    const party = (power) => {
      A.U.buzz('big');
      A.U.confetti(power);
      const canvas = document.querySelector('body > .confetti:last-of-type');
      if (canvas) wrap.append(canvas);
    };
    const syncPause = () => {
      const held = paused || document.hidden;
      wrap.classList.toggle('paused', held);
      if (clock) held ? clock.pause() : clock.play();
      pauseB.textContent = paused ? L('كمّل', 'Play', 'متابعة') : L('وقّف', 'Pause', 'إيقاف');
    };
    const setPaused = (on) => {
      paused = on;
      if (on) settled();
      syncPause();
    };

    const wireDays = (chart) => {
      chart.onclick = (e) => {
        const day = e.target.closest('button');
        if (!day) return;
        for (const b of chart.children) b.setAttribute('aria-pressed', String(b === day));
        $('.jr-pick').textContent = day.getAttribute('aria-label');
        setPaused(true);
      };
    };
    const wirePassages = (box) => {
      let j = 0;
      const render = () => {
        const q = raw.passages[j], words = q.text.slice(0, 230), kind = ['hl', 'quote', 'take'].includes(q.kind) ? q.kind : 'hl';
        // a long passage in smaller letters, so it stays on its page without scrolling
        box.innerHTML = `<blockquote dir="auto" class="${words.length > 130 ? 'long' : ''}" style="--k:var(--k-${kind})"><span>${esc(words)}${q.text.length > 230 ? '…' : ''}</span></blockquote>
          <p><bdi>${esc(q.title)}</bdi>${q.page ? ` · ${L('ص', 'p.')} ${num(q.page)}` : ''}</p>`;
      };
      render();
      const another = $('.w26-another');
      if (another) another.onclick = () => {
        j = (j + 1) % raw.passages.length;
        render();
        setPaused(true);
      };
    };

    const paint = (dir = 0) => {
      stopClock();
      const last = i === list.length - 1;
      wrap.classList.toggle('calm', media.matches);
      wrap.classList.toggle('last', last);
      $('.w26-where').textContent = A.L.of(i + 1, list.length);
      text.innerHTML = list[i].html;
      wrap.dataset.sky = $('.jr-stage').dataset.sky;
      wrap.style.setProperty('--sky', D.look(raw.year).hours[wrap.dataset.sky].sky);
      $('.jr-body').scrollTop = 0;
      const print = $('.jr-print');
      if (print) {
        const draw = () => print.isConnected && print.replaceChildren(D.paint(raw, { w: 810 }));
        draw();
        D.ready().then(draw); // again once the picture's fonts are here
      }
      if ($('.jr-chart')) wireDays($('.jr-chart'));
      if ($('.jr-quote')) wirePassages($('.jr-quote'));
      A.Lot?.mount(text);
      enter(dir);
      prevB.disabled = !i;
      pauseB.hidden = media.matches || last;
      againB.hidden = !last || !i;
      nextB.innerHTML = !last ? `<span>${list[i + 1].name}</span>${icon('fwd', 'flip-rtl')}`
        : raw.pages ? `${icon('download')}<span>${L('احفظ الصورة', 'Save picture', 'احفظ الصورة')}</span>`
        : `<span>${L('يلا نقرأ', 'Let’s read', 'هيا نقرأ')}</span>`;
      const bars = [...wrap.querySelectorAll('.w26-prog b')];
      bars.forEach((bar, j) => (bar.style.transform = `scaleX(${j < i || (j === i && (media.matches || last)) ? 1 : 0})`));
      if (!last && !media.matches && bars[i].animate) {
        clock = bars[i].animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: list[i].ms, fill: 'forwards' });
        clock.onfinish = () => go(i + 1);
      }
      syncPause();
      if (raw.pages && last && i) party(1);
    };
    const go = (to) => {
      if (api.closed || to < 0 || to >= list.length || i === to) return;
      const dir = Math.sign(to - i);
      i = to;
      paint(dir);
    };
    const redraw = () => paint();

    const save = async () => {
      if (saving || !D.save) return;
      saving = true;
      nextB.setAttribute('aria-busy', 'true');
      const s = nextB.querySelector('span'), was = s.textContent;
      s.textContent = L('بتتحفظ…', 'Saving…', 'جارٍ الحفظ…');
      try {
        const ok = await D.save(raw);
        if (ok && s.isConnected && !A.P?.native) {
          s.textContent = L('اتنزّلت ✓', 'Downloaded ✓', 'نُزّلت ✓');
          await new Promise(resolve => setTimeout(resolve, 1800));
        }
      } catch (e) {
        console.warn('wrap26 save', e);
      } finally {
        saving = false;
        nextB.removeAttribute('aria-busy');
        if (s.isConnected) s.textContent = was;
      }
    };
    const primary = () => {
      if (i < list.length - 1) go(i + 1);
      else if (raw.pages) save();
      else api.close();
    };
    let down;
    const body = $('.jr-body');
    body.onpointerdown = (e) => {
      if (e.isPrimary && !e.button && !e.target.closest('button')) down = { x: e.clientX, y: e.clientY };
    };
    body.onpointercancel = () => (down = null);
    body.onpointerup = (e) => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      down = null;
      if (Math.abs(dx) > 56 && Math.abs(dx) > 1.5 * Math.abs(dy)) go(i + ((dx > 0) === rtl ? 1 : -1));
    };
    body.addEventListener('scroll', () => {
      if (body.scrollTop > 2 && !paused) setPaused(true);
    });
    const onKey = (e) => {
      const top = V?.sheets?.at(-1);
      if (top && top !== api) return;
      if (e.key === 'Escape') api.close();
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') go(i + ((e.key === 'ArrowLeft') === rtl ? 1 : -1));
      else if (e.key === 'Enter' && document.activeElement === wrap) primary();
      else if (e.key === ' ' && !document.activeElement?.closest('button') && !pauseB.hidden) setPaused(!paused);
      else if (e.key === 'Tab') {
        const f = [...wrap.querySelectorAll('button:enabled')].filter((b) => !b.hidden && b.offsetParent);
        const a = f.indexOf(document.activeElement);
        if (a < 0 || (e.shiftKey ? a === 0 : a === f.length - 1)) f[e.shiftKey ? f.length - 1 : 0].focus();
        else return;
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    api.close = () => {
      if (api.closed) return;
      api.closed = true;
      current = null;
      stopClock();
      settled();
      V?.histDrop?.(api.hist);
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('visibilitychange', syncPause);
      media.removeEventListener?.('change', redraw);
      if (V?.sheets) V.sheets = V.sheets.filter((x) => x !== api);
      wrap.remove();
      A.Sys?.refresh?.();
      api.onClose?.();
      prevFocus?.focus?.({ preventScroll: true });
    };
    api.go = go;
    api.pause = setPaused;
    $('.w26-x').onclick = () => api.close();
    pauseB.onclick = () => setPaused(!paused);
    prevB.onclick = () => go(i - 1);
    againB.onclick = () => {
      paused = false;
      go(0);
    };
    nextB.onclick = primary;
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('visibilitychange', syncPause);
    media.addEventListener?.('change', redraw);
    api.hist = V?.histPush?.('wrap26');
    V?.sheets?.push(api);
    current = api;
    try {
      paint();
      if (raw.pages) party(0.7);
    } catch (e) {
      api.close();
      throw e;
    }
    wrap.focus({ preventScroll: true });
    return api;
  }

  let asking = null;
  // no year: the one the row on «أنا» plays
  Wrap.open = (year) => {
    if (current && !current.closed) return Promise.resolve(current);
    if (asking) return asking; // a second tap while the numbers are read
    asking = Promise.resolve()
      .then(() => A.Wrap26Data.journal(year))
      .then(show)
      .catch((e) => {
        console.warn('wrap26', e);
        if (A.U && A.U.toast) A.U.toast(L('مقدرناش نفتح سنتك دلوقتي. جرّب تاني.', "Couldn't open your year right now. Try again.", 'تعذّر فتح سنتك الآن. جرّب مرة أخرى.'), 'warn');
        return null;
      })
      .finally(() => (asking = null));
    return asking;
  };
  /* A year's own sunrise, small: its sky, ribbon and hills with my character in them (the tiles of «سنواتي») */
  Wrap.cover = (year) => {
    const look = A.Wrap26Data.look(year);
    return stageOf(look)('dawn', RAYS + AIR[look.air], ribbonOf(year, look) + perchOf('year-' + year), 'mini');
  };
  // the first scene's sky for the row's picture
  Wrap.dawn = (year) => hues(A.Wrap26Data.look(year).hours.dawn);
  Wrap.isOpen = () => !!current && !current.closed;
  /* Made-up numbers, for a report page only */
  Wrap.DEMO = {
    year: 2026, pages: 114, days: 8, minutes: 152, months: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 114],
    bestDay: '2026-12-21', bestPages: 26, streak: 3, firstDay: '2026-12-12', lastDay: '2026-12-25',
    daily: [['12', 8], ['13', 12], ['15', 15], ['19', 9], ['20', 17], ['21', 26], ['23', 11], ['25', 16]].map(([k, n]) => ['2026-12-' + k, n]),
    books: [{ title: 'على مهل', portions: 5 }, { title: 'رسائل من المدينة', portions: 2 }],
    marks: { quote: 2, hl: 7, note: 3, take: 1, q: 1 }, replies: 6, answers: 4, people: 3, faces: ['🦊', '🐼', '🐙'],
    passages: [
      { kind: 'hl', text: 'تركتُ الكتاب مفتوحًا على الطاولة. في الصباح، سبقني ابني إلى الصفحة التي طويتُ طرفها، وسألني كيف انتهت الرحلة.', title: 'على مهل', page: 47 },
      { kind: 'quote', text: 'رجعتُ أمشي في الشارع نفسه، لكنّي بعد رسالتك صرتُ أرى الشجر الذي لم ألحظه من قبل.', title: 'رسائل من المدينة', page: 18 },
    ],
  };
  Wrap.demo = (over) => (window.NAQRA_WRAP_DEMO === true ? show(Object.assign({}, Wrap.DEMO, over || {})) : null);
})();
