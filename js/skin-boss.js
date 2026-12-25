/* «الزعيم»: a skin of «الملعب» (the contract is in arena.js). A monster a week behind four walls; pages hit it, what is
   thrown sticks to it. Places and props are drawn here; the monster and the readers are Noto's animations (lot.js). */
(function () {
  'use strict';
  const A = window.A;
  const { L } = A;
  const { quarter } = A.Arena;
  const times = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
  const rect = (x, y, w, h, c, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"${r ? ` rx="${r}"` : ''}/>`;
  const path = (d, c, x = '') => `<path d="${d}" fill="${c}" ${x}/>`;
  const line = (d, c, w = 1, x = '') => `<path d="${d}" stroke="${c}" stroke-width="${w}" fill="none" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
  const circ = (x, y, r, c, x2 = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" ${x2}/>`;

  /* The night: one still picture (an image, so the screen's morph never walks through it). */
  let night = '';
  const back = () => {
    if (night) return night;
    let s = `<defs><linearGradient id="k" x2="0" y2="1"><stop stop-color="#0c0b2b"/><stop offset=".6" stop-color="#2b1f63"/><stop offset="1" stop-color="#55306f"/></linearGradient>
      <linearGradient id="f" x2="0" y2="1"><stop stop-color="#3a2f6b"/><stop offset="1" stop-color="#17142f"/></linearGradient>
      <radialGradient id="m"><stop stop-color="#fff4c9"/><stop offset=".72" stop-color="#ffe39a"/><stop offset=".74" stop-color="#ffd98a" stop-opacity=".35"/><stop offset="1" stop-color="#ffd98a" stop-opacity="0"/></radialGradient></defs>`;
    s += rect(0, 0, 328, 336, 'url(#k)') + times(40, (i) => circ((i * 67 + 11) % 328, (i * 41 + 7) % 170, i % 6 ? 0.8 : 1.4, '#fff', `opacity="${0.35 + (i % 4) * 0.16}"`));
    s += circ(164, 138, 88, 'url(#m)') + circ(134, 100, 8, '#f6dc8c', 'opacity=".5"') + circ(204, 116, 5, '#f6dc8c', 'opacity=".5"');
    s += path('M0 232V174l22-30 16 18 26-44 20 32 14-12 22 40 18-22 26 28 20-36 22 30 18-20 24 36 18-26 22 32 20-18v48z', '#1c1747');
    s += path('M0 232V196l30-22 24 16 30-30 26 28 30-18 32 26 28-22 30 24 34-28 30 22 34-18v52z', '#15123a');
    s += rect(0, 230, 328, 106, 'url(#f)') + times(9, (i) => line(`M164 156L${-132 + i * 74} 336`, '#ffffff12')) + line('M0 242h328M0 260h328M0 288h328', '#ffffff10');
    const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 328 336" preserveAspectRatio="xMidYMid slice">${s}</svg>`;
    return (night = `<img alt="" draggable="false" src="data:image/svg+xml,${encodeURIComponent(xml)}">`);
  };

  /* Four walls, a quarter of the health each. The outer ones go first, then the two in front of the monster. */
  const ORDER = [3, 0, 2, 1];
  const X = (i) => 22 + i * 72;
  const defs = `<defs><pattern id="bh-st" width="34" height="22" patternUnits="userSpaceOnUse">${rect(0, 0, 34, 22, '#3d4270')}${rect(0.8, 0.8, 15.5, 9.5, '#6a70a0', 1.5)}${rect(17.8, 0.8, 15.5, 9.5, '#5e6494', 1.5)}${rect(-7.7, 11.8, 15.5, 9.5, '#646a9b', 1.5)}${rect(9.3, 11.8, 15.5, 9.5, '#70769f', 1.5)}${rect(26.3, 11.8, 15.5, 9.5, '#646a9b', 1.5)}${rect(0.8, 0.8, 15.5, 2, '#8a90bd', 1)}${rect(17.8, 0.8, 15.5, 2, '#7d83b1', 1)}${rect(9.3, 11.8, 15.5, 2, '#8a90bd', 1)}</pattern>
    <radialGradient id="bh-gl"><stop stop-color="#ff9a3c" stop-opacity=".6"/><stop offset="1" stop-color="#ff9a3c" stop-opacity="0"/></radialGradient></defs>`;
  const torch = (x) => circ(x, 196, 30, 'url(#bh-gl)') + rect(x - 1.5, 208, 3, 34, '#2a2540') + path(`M${x - 8} 242h16l-3-4h-10z`, '#2a2540') + path(`M${x - 9} 200h18l-3 9h-12z`, '#4a4468')
    + `<g class="bh-flame">${path(`M${x} 178c5 6 8 10 7 16c-1 5-4 7-7 7s-6-2-7-7c-1-6 2-10 7-16z`, '#ff8a2a')}${path(`M${x} 186c3 4 4 6 4 9c0 3-2 5-4 5s-4-2-4-5c0-3 1-5 4-9z`, '#ffe07a')}</g>`;
  function wall(i, f, cls) {
    const x = X(i), y = 168;
    let s = rect(x, y, 68, 58, 'url(#bh-st)') + times(3, (k) => rect(x + 4 + k * 23, y - 11, 14, 12, '#646a9b', 2) + rect(x + 4 + k * 23, y - 11, 14, 2.5, '#8a90bd', 1))
      + rect(x, y, 68, 3, '#8a90bd') + rect(x, y + 53, 68, 5, '#00000040') + rect(x + 31.5, y + 17, 5, 18, '#17142f', 2.5);
    const crack = (d) => line(d, '#17142f', 2) + line(d, '#9aa0cc', 0.8, 'transform="translate(1.2 0)" opacity=".7"');
    if (f > 0.15) s += crack(`M${x + 17} ${y}l6 13-5 9 8 13-4 11 5 12`);
    if (f > 0.45) s += crack(`M${x + 53} ${y}l-7 15 6 10-9 14 4 19`);
    if (f > 0.75) s += crack(`M${x + 23} ${y + 22}l12 5 11-3`) + path(`M${x + 2} ${y + 38}l10 2 3 9-13 0z`, '#17142f');
    return `<g class="bh-wall ${cls}">${s}</g>`;
  }
  function rubble(i, cls) {
    const x = X(i);
    const stone = (dx, y, k, c) => `<g transform="translate(${x + dx} ${y}) scale(${k})">${path('M-8 0l2-8 7-3 7 4 1 7z', c)}${path('M-6-8l7-3 7 4-8 1z', '#8a90bd')}</g>`;
    return `<g class="bh-rub ${cls}">${path(`M${x} 226v-13l7-5 9 6 9-10 11 8 10-5 9 7 8-4 5 4v12z`, '#636999')}${line(`M${x} 213l7-5 9 6 9-10 11 8 10-5 9 7 8-4 5 4`, '#8a90bd', 1.2)}
      ${stone(12, 238, 1, '#7d83b1')}${stone(34, 244, 1.25, '#6f75a6')}${stone(57, 237, 0.9, '#838abb')}${stone(46, 229, 0.7, '#7479aa')}${stone(22, 248, 0.7, '#838abb')}</g>`;
  }
  /* was = the walls down before this hit: the ones between fall now. */
  function walls(damage, goal, was) {
    const { q: down, f } = quarter(damage, goal);
    const from = was == null ? down : Math.min(was, down);
    return `<svg class="bh-walls" viewBox="0 150 328 104" aria-hidden="true">${defs}` + torch(9) + torch(319) + times(4, (i) => {
      const n = ORDER.indexOf(i);
      if (n < from) return rubble(i, '');
      if (n < down) return rubble(i, 'in') + wall(i, 0.9, 'fall');
      return wall(i, n === down ? f : 0, '');
    }) + '</svg>';
  }

  /* What sticks. */
  const SPLAT = {
    alarm: circ(-9, -10, 4, '#e23b2e') + circ(9, -10, 4, '#e23b2e') + line('M-7 10l-3 4M7 10l3 4', '#b3261a', 3) + circ(0, 0, 12, '#e23b2e') + circ(0, 0, 9, '#fffdf5') + line('M0-6V0l4 3', '#17142f', 2) + line('M-15-3l-2-1M15-3l2-1M-14 5l-3 1M14 5l3 1', '#ffd24d', 1.8),
    tomato: path('M0-13c5-3 12 0 13 6c5 2 4 10-2 10c-1 6-8 8-12 4c-5 4-13 0-11-7c-6-2-4-11 2-11c1-5 7-6 10-2z', '#e23b2e') + path('M-7 8c1 6 0 10-1.5 13c-2-3-2.5-8-1.5-13zM7 8c1 4 0 7-1 9c-2-3-2-6-1-9z', '#e23b2e')
      + path('M-4-8c4-2 9 0 10 3c-3-1-7-1-10 1z', '#ff8a7a') + circ(-4, 1, 1.3, '#ffe2a8') + circ(3, 3, 1.3, '#ffe2a8') + path('M-1-8l2-4 2 4 4 0-3 3-3-2-3 2-3-3z', '#3f9a5a'),
    cake: path('M0-13c6-3 12 1 12 7c5 3 3 10-3 10c-2 5-9 7-12 3c-6 3-12-2-10-7c-5-4-2-11 4-10c1-4 6-5 9-3z', '#fff3e0') + line('M-6-2c2-5 9-6 11-1c2 4-2 8-6 7c-3-1-3-5 0-5', '#ff8fb1', 2.4)
      + line('M-8 5l2 1M7 6l2-1M-2 9l1 2M9-4l1-2M-9-5l2-1', '#58c8d8', 1.6) + circ(1, -9, 3.2, '#e23b2e') + circ(0, -10, 1, '#ffb0a8'),
    egg: path('M-2-12c6-3 13 1 12 7c4 2 5 9 0 11c-2 5-9 6-13 2c-6 2-11-3-9-8c-4-4-1-10 4-10c1-2 3-2 6-2z', '#fffdf5') + circ(1, 0, 6.5, '#ffc62e') + circ(-1, -2, 2, '#ffe9a0') + path('M-12-10l5 1-2 4zM11-12l-1 5-4-3z', '#f1dfc2'),
    bomb: path('M0-15l4 7 9-4-3 8 6 5-8 2 0 9-7-5-7 6-1-9-8-2 6-6-4-8 9 3z', '#2a2238') + path('M0-8l3 4 5-1-2 5 3 3-5 1-1 5-4-3-4 3 0-5-5-2 4-3-1-5 4 2z', '#ff8a2a') + circ(0, 0, 3.2, '#ffe07a'),
  };
  // round the monster's face, clear of the walls in front of it: [left, top] in % of its box
  const SPOTS = [[27, 34], [71, 30], [48, 12], [88, 50], [10, 16], [50, 47], [92, 14], [8, 54]];
  const star = (cx, cy, r, c) => `<path transform="translate(${cx} ${cy})" d="${times(8, (i) => `${i ? 'L' : 'M'}${(Math.cos((i * Math.PI) / 4) * (i % 2 ? r * 0.45 : r)).toFixed(1)} ${(Math.sin((i * Math.PI) / 4) * (i % 2 ? r * 0.45 : r)).toFixed(1)}`)}Z" fill="${c}"/>`;
  const gang = () => `<svg viewBox="-90 -80 180 160">${times(7, (i) => star(Math.cos(i * 0.9 - 1.57) * 70, Math.sin(i * 0.9 - 1.57) * 58, 14, i % 2 ? '#fff' : '#ffd24d'))}</svg>`;

  const stone = (c) => `<svg viewBox="-9 -12 18 14">${path('M-8 0l2-8 7-3 7 4 1 7z', c)}${path('M-6-8l7-3 7 4-8 1z', '#a9aed4')}</svg>`;
  const chips = [stone('#7d83b1'), stone('#636999'), '💥', stone('#8a90bd')];

  // [code, emoji, name, its line]: a new one every Saturday, in turn (Arena.turn)
  const MONSTERS = () => [
    ['1f40d', '🐍', L('ثعبان التأجيل', 'The Procrastination Snake', 'ثعبان التسويف'), L('بيوشوشك «بكره أقرا»', 'whispers "I\'ll read tomorrow"', 'يهمس لك «سأقرأ غدًا»')],
    ['1f47e', '👾', L('فضائي التشتت', 'The Distraction Alien', 'فضائي التشتت'), L('كل شوية يفتحلك تطبيق تاني', 'keeps opening another app', 'يفتح لك تطبيقًا آخر كل حين')],
    ['1f479', '👹', L('غول الملل', 'The Boredom Ogre', 'غول الملل'), L('بيخلّي كل صفحة شبه اللي قبلها', 'makes every page feel the same', 'يجعل كل صفحة تشبه سابقتها')],
    ['1f47b', '👻', L('شبح السهر', 'The Late-Night Ghost', 'شبح السهر'), L('بينيّمك والكتاب على وشك', 'puts you to sleep with the book on your face', 'ينيمك والكتاب على وجهك')],
    ['1f996', '🦖', L('ديناصور الكسل', 'The Lazy Dinosaur', 'ديناصور الكسل'), L('تقيل وبطيء وعايزك زيه', 'slow and heavy and wants you the same', 'ثقيل بطيء ويريدك مثله')],
    ['1f916', '🤖', L('روبوت الإشعارات', 'The Notification Robot', 'روبوت الإشعارات'), L('تن تن تن… كل دقيقة', 'ding ding ding… every minute', 'تن تن تن… كل دقيقة')],
    ['1f419', '🐙', L('أخطبوط الموبايل', 'The Phone Octopus', 'أخطبوط الهاتف'), L('بتمن إيدين ماسك تمن موبايلات', 'eight arms, eight phones', 'بثماني أذرع يمسك ثمانية هواتف')],
    ['1f480', '💀', L('جمجمة النسيان', 'The Forgetting Skull', 'جمجمة النسيان'), L('بتمسح اللي قريته امبارح', 'erases what you read yesterday', 'تمحو ما قرأته أمس')],
  ];
  const mon = (ws) => MONSTERS()[A.Arena.turn(ws)];
  A.Play.monster = mon;
  const nm = (id) => () => A.Play.itemName(id);

  A.Arena.add({
    id: 'boss', label: () => L('الزعيم', 'Boss', 'الزعيم'), fills: false,
    back, quarters: walls,
    figure: (o) => `<i class="lot" data-lot="${mon(o.ws)[0]}" data-key="boss-${o.ws}${o.over ? '-ko" data-still="rest' : ''}" data-fb="${mon(o.ws)[1]}"></i>`,
    spots: SPOTS,
    things: {
      alarm: { pic: '⏰', name: nm('alarm'), mark: SPLAT.alarm, puff: ['⏰', '‼️'], says: () => L('خلاص صحيت!', "I'm up, I'm up!", 'حسنًا، استيقظت!') },
      tomato: { pic: '🍅', name: nm('tomato'), mark: SPLAT.tomato, puff: ['🍅', '💦'], says: () => L('طماطم؟! بجد؟', 'A tomato? Really?', 'طماطم؟! حقًا؟') },
      egg: { pic: '🥚', name: nm('egg'), mark: SPLAT.egg, puff: ['🥚', '🤢'], says: () => L('إيه الريحة دي!', "What's that smell!", 'ما هذه الرائحة!') },
      cake: { pic: '🎂', name: nm('cake'), mark: SPLAT.cake, puff: ['🍓', '🍰'], says: () => L('تورتة… مش وحشة', 'Cake… not bad', 'كعكة… لا بأس') },
      bomb: { pic: '💣', name: nm('bomb'), mark: SPLAT.bomb, puff: ['💥', '💨', '⭐'], says: () => L('إيه الهزار ده!', 'Not funny!', 'مزاح ثقيل!') },
    },
    life: '❤️', held: '📚', ammo: ['📚', '🔥', '🪄', '💣'],
    burst({ arena, at, size }) {
      const boom = document.createElement('div');
      boom.className = 'pl-boom boss-fx s' + size;
      boom.style.left = at.x + 'px';
      boom.style.top = at.y + 'px';
      document.body.appendChild(boom);
      if (A.Lot) A.Lot.play(boom, '1f4a5', { loop: false, speed: 1.8, detached: true, once: () => boom.remove() });
      setTimeout(() => boom.remove(), 1200);
      if (size > 1) A.Arena.scatter({ x: at.x, y: arena.querySelector('.ar-q').getBoundingClientRect().top + 40 }, chips, size * 3, { spread: 70, up: 40, fall: 50 });
    },
    bits: () => chips,
    gang,
    beaten: () => `<i class="bk-flag">🏳️</i>${times(3, (i) => `<i class="bk-star" style="--i:${i}">⭐</i>`)}`,
    mini: (b) => `<i class="lot" data-lot="${mon(b.ws)[0]}" data-key="mini-boss" data-still="rest" data-fb="${mon(b.ws)[1]}"></i>`,
    thumb: (fx) => `<div class="arena exp-monster">${back()}<span>${fx.week.boss.e}</span><img class="bh-walls" alt="" src="data:image/svg+xml,${encodeURIComponent(walls(110, 300).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '))}"></div>`,
    cell: ({ b, old }) => (old ? `<span class="em">${mon(b.ws)[1]}</span>` : `<i class="lot" data-lot="${mon(b.ws)[0]}" data-key="rec-${b.ws}" data-still="rest" data-fb="${mon(b.ws)[1]}"></i>`),
    lines: (b) => [
      mon(b.ws)[3],
      L('لسه عندي ٣ أسوار!', 'I still have 3 walls!', 'ما زالت لدي ٣ أسوار!'),
      L('إيه الصفحات دي كلها؟!', 'All those pages?!', 'ما كل هذه الصفحات؟!'),
      L('استنوا… نتفاهم؟', 'Wait… can we talk?', 'مهلًا… أنتفاهم؟'),
    ],
    w: (b) => {
      const [, e, name] = mon(b.ws);
      return {
        title: L('زعيم الأسبوع', 'Boss of the week', 'زعيم الأسبوع'), week: L('زعيم الأسبوع', 'Boss of the week', 'زعيم الأسبوع'), name, icon: e,
        none: L('خلصت صحته', 'No health left', 'نفدت صحته'), idle: L('لسه', 'not yet', 'ليس بعد'),
        hit: L('اضرب', 'Hit', 'اضرب'), hitAria: (n) => L(`اضرب الوحش بصفحاتك: ${n}`, `Hit the boss with your ${n}`, `اضرب الوحش بصفحاتك: ${n}`),
        read: L('اقرا واضرب', 'Read and hit', 'اقرأ واضرب'),
        next: (q) => (q > 3 ? L('ونهزمه!', 'and we win!', 'ونهزمه!') : L('ويقع السور', 'and a wall falls', 'ويسقط السور')),
        tapNext: (q) => (q > 3 ? L('اضرب ونهزمه!', 'Hit it and we win!', 'اضرب ونهزمه!') : L('اضرب ويقع السور!', 'Hit it and a wall falls!', 'اضرب ويسقط السور!')),
        crossed: (q) => (q > 3 ? L('هزمناه!', 'We beat it!', 'هزمناه!') : L('وقّعت سور!', 'You felled a wall!', 'أسقطت سورًا!')),
        stage: (q) => L(`وقع ${L.of(q, 4)} أسوار`, `${L.of(q, 4)} walls down`, `سقط ${L.of(q, 4)} أسوار`),
        tray: L('ارمي عليه', 'Throw at it', 'ارمِ عليه'), trayAria: L('ارمي على الوحش', 'Throw at the boss', 'ارمِ على الوحش'),
        giveOne: (x, n) => L(`ارمي ${x}: تنقص صحته ${L.num(n)}، بـ${L.num(n)} ورقة`, `Throw ${x}: ${n} off its health, for ${n} sheets`, `ارمِ ${x}: تنقص صحته ${L.num(n)}، بـ${L.num(n)} ورقة`),
        rate: L('كل ورقة بتنقص صحته واحد', 'Each sheet takes one health', 'كل ورقة تنقص صحته واحدًا'),
        limit: L('حد الرمي في الأسبوع', "The week's throwing limit", 'حد الرمي في الأسبوع'),
        full: L('كفاية رمي الأسبوع ده. الباقي بالقراية', 'No more throws this week. The rest is reading', 'يكفي رميًا هذا الأسبوع. الباقي بالقراءة'),
        day: L('كفاية رمي النهارده. بكرة تاني', 'Enough throwing today. More tomorrow', 'يكفي رميًا اليوم. غدًا مجددًا'),
        only: (n) => L(`فاضل للرمي ${n} بس الأسبوع ده`, `Only ${n} left to throw this week`, `بقي للرمي ${n} فقط هذا الأسبوع`),
        need: (n, x) => L(`اقرا ${n} كمان عشان ترمي ${x}`, `Read ${n} more to throw ${x}`, `اقرأ ${n} لتتمكّن من رمي ${x}`),
        given: (n) => L(`اترمى عليه النهارده: ${L.num(n)}`, `Thrown at it today: ${n}`, `رُمي عليه اليوم: ${L.num(n)}`),
        gave: L('رمي', 'Throws', 'رمي'), added: L('الرمي على الوحش', 'Thrown at the boss', 'الرمي على الوحش'), ofThem: (n) => L(`منها ${n} رمي`, `${n} from throws`, `منها ${n} رميًا`),
        today: L('ضربوا النهارده', 'Hit it today', 'ضربوا اليوم'), all: L('ضربة جماعية! 🎉', 'Everyone hit today! 🎉', 'ضربة جماعية! 🎉'), gang: L('ضربة جماعية!', 'All together!', 'ضربة جماعية!'),
        won: L('اتهزم! 🎉', 'Defeated! 🎉', 'هُزم! 🎉'), done: L(`هزمنا ${name}!`, `We beat ${name}!`, `هزمنا ${name}!`), win: L(`هزمنا ${name}!`, `We beat ${name}!`, `هزمنا ${name}!`),
        winFor: L('لكل اللي شارك بصفحاته', 'For everyone who read a page', 'لكل من ساهم بصفحاته'),
        pick: L('اختار وحش عشان تشوف أسبوعه', 'Pick a monster to see its week', 'اختر وحشًا لترى أسبوعه'),
        wins: L('زعيم غلبناه', 'bosses beaten', 'زعيمًا هزمناه'), winsTitle: L('الوحوش اللي غلبناها', 'The bosses we beat', 'الوحوش التي هزمناها'), wonOn: (d) => L(`اتهزم ${d}`, `beaten ${d}`, `هُزم ${d}`),
        help: [L('زعيم الأسبوع', 'Boss of the week', 'زعيم الأسبوع'), [
          L('كل صفحة تقروها بتضربه، وكل حاجة ترموها كمان.', 'Every page you read hits it, and so does everything you throw.', 'كل صفحة تقرؤونها تضربه، وكل ما ترمونه كذلك.'),
          L(`وقّعوا الأربع أسوار قبل آخر الأسبوع: ${L.xp(50)} لكل اللي قرا.`, `Bring down all four walls this week: ${L.xp(50)} to everyone who read.`, `أسقطوا الأسوار الأربعة قبل نهاية الأسبوع: ${L.xp(50)} لكل من قرأ.`)]],
      };
    },
  });
})();
