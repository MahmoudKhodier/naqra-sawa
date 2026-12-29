/* «الجنينة»: a skin of «الملعب» (the contract is in arena.js). A lemon tree in a courtyard, a pot a week; pages water it,
   what is given to it feeds it. Its four quarters: leaves, buds, flowers, lemons. The light follows the app's theme. */
(function () {
  'use strict';
  const A = window.A;
  const { L, U } = A;

  // A 356 × 265 tree; each moving layer is an image, so a change never restyles thousands of paths.
  const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
  // An image per moving layer, so a change to the level never restyles thousands of individual paths.
  const svg = (content, box = '0 0 356 265') => {
    const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${content}</svg>`;
    return `<img alt="" draggable="false" src="data:image/svg+xml,${encodeURIComponent(xml)}">`;
  };
  const at = (x, y, s, shape, r = 0) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${s})">${shape}</g>`;
  const path = (d, c) => `<path d="${d}" fill="${c}"/>`;
  const line = (d, c, w) => `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  const oval = (x, y, rx, ry, c) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${c}"/>`;
  const dot = (x, y, r, c) => oval(x, y, r, r, c);
  const rect = (x, y, w, h, c, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}"/>`;
  const gradient = (id, a, b) => `<linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
  const star = (x, y, s, c) => at(x, y, s, path('M0-10 3-7 7-7 7-3 10 0 7 3 7 7 3 7 0 10-3 7-7 7-7 3-10 0-7-3-7-7-3-7Z', c));
  const gleam = path('M0-11Q1-1 9 0Q1 1 0 11Q-1 1-9 0Q-1-1 0-11Z', '#fff7ad');
  const leaf = (x, y, angle, size, c) => at(x, y, size, path('M0 0C-13-6-12-20 0-28C10-21 14-7 0 0', c) +
    path('M0 0Q-11-14 0-28Q-4-17 0 0', '#042b4329') + line('M0-1Q-2-11 0-21', '#fff5', 1.3), angle);
  const flower = (x, y, size, c) => at(x, y, size, path('M0-6C-10-19 10-19 5-5C17-12 19 4 6 2C18 11 1 17 1 6C-4 20-17 9-5 2C-19 5-15-12 0-6', c) +
    dot(0, 0, 4.8, '#cc6a23') + dot(0, -1, 3.5, '#ffd740') + dot(-1, -2, 1.4, '#fff7ce'));
  function lemon(green) {
    return path('M-3-14Q-1-19 3-14C16-9 14 10 4 13Q2 18-3 14C-16 10-16-10-3-14Z', green ? '#387e38' : '#c4771e') +
      oval(-1, -2, 11.5, 14, green ? '#a6d741' : '#ffd333') + oval(-4, -7, 4.2, 5.8, green ? '#e1f98a' : '#fff6a6') +
      times(3, (i) => dot(2 + i * 2, 7 - i * 2, .9, green ? '#669a24' : '#dd8f1c')) + leaf(1, -13, 85, .62, '#47a555');
  }
  const paints = [
    ['#167f87', '#52cdb3', '#fff8dc'], ['#cc563a', '#ffa161', '#ff7087'], ['#2768a2', '#62c4ce', '#fff1a0'], ['#ac514b', '#ff9782', '#ffadc0'],
    ['#117962', '#58c5a6', '#ff8247'], ['#6861a7', '#a69ce6', '#d4b3ff'], ['#247c9b', '#6ccad6', '#ffd7ec'], ['#bb512f', '#fb8959', '#ffd64b'],
  ];
  function pot(i) {
    const [clay, rim] = paints[i];
    const cream = '#fff1bc';
    const motif = [
      star(0, 0, .56, cream), dot(0, 0, 4.5, cream), path('M0-6 6 0 0 6-6 0Z', cream),
      path('M-5-4 0-2 5-4 3 0 5 4 0 2-5 4-3 0Z', cream),
    ][i % 4];
    return oval(0, 0, 42, 5, '#23383f42') + path('M-37-39H37L28-5Q26 2-28-5Z', clay) +
      path('M-37-39H-16L-11-4L-28-5Z', '#56234139') + path('M24-38H35L27-5H17Z', '#fff2') +
      rect(-43, -47, 86, 13, '#723939', 4) + rect(-43, -49, 86, 12, rim, 4) + oval(0, -47, 41, 5, '#7c3929') +
      oval(0, -46, 37, 4, '#452e34') + line('M-32-29H32M-28-10H28', '#ffdc83', 2) +
      times(5, (k) => at((k - 2) * 12, -20, 1, motif + dot(0, 0, 1.9, i < 4 ? '#ae4828' : '#165877')));
  }
  function plant(i, current) {
    return times(7, (k) => leaf((k - 3) * 6, -46, -54 + k * 17, .91 + (i + k) % 4 * .26, k % 2 ? '#22895a' : '#71b94c')) +
      times(3, (k) => current ? at(k * 23 - 22, -73 - k % 2 * 20, .86, lemon(false), k * 30 - 26) : flower(k * 22 - 22, -73 - k % 2 * 19, 1, paints[i][2]));
  }
  function courtyard(id, dark) {
    const sky = dark ? ['#10214c', '#488d9b'] : ['#62c6e6', '#fff0c8'];
    const wall = dark ? ['#373258', '#85556c'] : ['#ffda91', '#d9784d'];
    const rail = dark ? '#945768' : '#d78555';
    const edge = dark ? '#d29075' : '#ffc17e';
    const city = times(18, (i) => {
      const y = 109 + i * 17 % 42;
      return rect(i * 15 + 40, y, 23, 94, dark ? '#1b396b88' : '#e7995370') +
        (dark ? rect(i * 15 + 45, y + 6, 3, 6, '#ffe49cbb', 1) : '');
    });
    const skyArt = dark
      ? path('M269 26a26 26 0 1 1-37 36a26 26 0 0 0 37-36', '#fff8c8') +
        [[110, 51], [255, 47], [91, 89], [274, 103], [138, 36]].map(([x, y], i) => at(x, y, i % 2 ? .31 : .48, gleam)).join('') +
        times(13, (i) => dot(89 + i * 15, 43 + i * 73 % 67, .95, '#fffa'))
      : dot(248, 47, 28, '#fff3b9') + line('M104 57q4-1 7 2q3-5 7-4M90 67q3-1 5 1q2-3 5-3', '#3b6887', 1.4);
    const side = rect(0, 0, 22, 200, dark ? '#633e5c' : '#bd593e') +
      times(6, (i) => star(10, i * 32 + 13, .83, '#f7bf6d94')) + rect(42, 100, 24, 8, edge, 2) +
      times(5, (i) => at(i * 21 + 77, 166, .9, rect(-4, 1, 8, 35, rail, 4) + oval(0, 18, 7, 11, edge))) +
      rect(48, 161, 132, 8, '#924439', 3) + rect(46, 159, 134, 7, edge, 3) +
      times(9, (i) => leaf(i * 6 + 10, 202, -52 + i * 14, 1.6 + Math.sin(i * 4), i % 2 ? '#227265' : '#1b5558')) +
      times(5, (i) => flower(i * 12, 174 + Math.round(Math.sin(i * 2) * 12), i % 2 ? .69 : .48, i % 2 ? '#fa7466' : '#ffe5c5')) +
      times(8, (i) => leaf(27 + i * 6, 10 + i * 2, 120 + i * 13, 1 + i % 3 * .23, i % 2 ? '#479459' : '#286f51'));
    return svg(`<defs>${gradient(id + 'sky', ...sky)}${gradient(id + 'wall', ...wall)}<g id="${id}side">${side}</g>
      <pattern id="${id}tile" patternUnits="userSpaceOnUse" width="41" height="38" y="201">
        ${rect(0, 0, 41, 38, dark ? '#604055' : '#d2845a')}${[0, 20.5, 41].map((x, k) => at(x, k === 1 ? 28 : 9, 1,
          path('M-20 0 0-9 20 0 0 9Z', dark ? '#92686d' : '#f9d399') + path('M-8 0 0-4 8 0 0 4Z', dark ? '#603d51' : '#98564d'))).join('')}
      </pattern></defs>
      ${rect(0, 0, 356, 265, `url(#${id}sky)`)}${skyArt}${city}
      ${path('M0 0H356V201H304V117C304 6 243 26 178 0C105 28 52 14 52 117V201H0Z', `url(#${id}wall)`)}
      ${line('M59 188V118C59 8 113 34 178 4C243 34 297 8 297 118V188', dark ? '#c08863' : '#ffebaf', 5)}
      <use href="#${id}side"/><use href="#${id}side" transform="translate(356 0) scale(-1 1)"/>
      ${rect(0, 200, 356, 300, `url(#${id}tile)`)}${oval(182, 245, 71, 9, '#56283655')}`, '0 0 356 500');
  }

  const fruit = [[125, 106], [157, 75], [193, 106], [231, 75], [227, 135], [157, 139], [184, 49]];
  function trunk(i) {
    return at(178, 245, 1.18, pot(i)) +
      line('M178 189Q186 143 172 99M181 164Q146 151 139 123M181 149Q216 131 216 98', '#70422e', 10) +
      line('M173 109Q172 93 183 68M173 107Q155 100 147 79M140 125Q124 115 123 102M140 125L142 109M216 102L231 86M216 105L208 88M205 127Q220 131 233 121', '#79452b', 5) +
      line('M177 186Q182 140 171 100M181 146Q209 131 214 102M169 156Q148 144 143 124', '#c18242', 3) +
      line('M123 103L115 100M125 107L128 97M182 72L178 63M181 73L192 67M149 83L141 79M224 94L224 83M214 102L203 98', '#904e32', 3);
  }
  function foliage() {
    return times(8, (i) => dot(178 + Math.round(Math.sin(i * 2.4) * 48), 103 - Math.round(Math.cos(i * 2.4) * 25), 32, i % 2 ? '#196951' : '#125342')) +
      times(34, (i) => leaf(178 + Math.round(Math.sin(i * 2.57) * 66), 99 + Math.round(Math.cos(i * 2.57) * 48), i * 147 % 360 + 90,
        .73 + i % 4 * .15, ['#37895a', '#1b7652', '#51aa5c', '#91bf55'][i % 4])) +
      times(22, (i) => leaf(i * 23 % 108 + 124, 75 + i * 37 % 66, i * 67 % 360, .7 + i % 3 * .2, i % 3 === 0 ? '#85c04d' : '#319957'));
  }
  const petals = () => fruit.map(([x, y]) => flower(x, y, .72, '#fff6dd')).join('') +
    times(7, (i) => flower(118 + i * 20, 72 + i * 47 % 59, .43, '#fff9dd'));
  const place = (x, y, size) => `left:${(100 * (x - size / 2)) / 356}%;top:${(100 * (y - size / 2)) / 265}%;width:${(100 * size) / 356}%`;
  const small = (shape) => svg(shape, '-22 -22 44 44');
  const bud = at(0, 2, 1.1, path('M-6 4C-10-6-3-15 0-17C3-15 10-6 6 4Z', '#fff2cf') + path('M-1 3C-4-5-1-13 0-17C5-13 9-5 6 4Z', '#ffd9e2') + path('M-9 2Q-7 12 0 12Q7 12 9 2Q5 6 3 0Q0 6-3 0Q-5 6-9 2Z', '#4f9a4f'));
  // first leaves at the ends of the bare branches, three groups
  const SPROUTS = [[[115, 100, -50], [128, 97, 20]], [[224, 83, 12], [231, 86, 55]], [[178, 63, -20], [192, 67, 30], [141, 79, -30]]];
  let once = {}; // the parts that never change, made on the first look
  const part = (key, make) => once[key] || (once[key] = make());
  const tree = (i) => svg(trunk(i));
  const bush = () => part('bush', () => svg(foliage()));
  const spot = (k) => part('spot' + (k % 2), () => [small(bud), small(at(0, 0, 1.12, flower(0, 0, 0.95, '#fff6dd'))), small(at(0, 0, 1, lemon(true), k % 2 ? 31 : -25)), small(at(0, 0, 1, lemon(false), k % 2 ? 31 : -25))].join(''));
  const RAYS = () => part('rays', () => svg(times(19, (j) => at(178, 128, 2.1, path('M-3-8L-11-100H12L3-8Z', '#fff8bd2a'), j * 19))));
  function layers({ i }) {
    return `<span class="eg-rays">${RAYS()}</span>${tree(i)}<span class="eg-wet">${part('wet', () => svg(oval(178, 190, 41, 5.5, '#2a1512') + oval(170, 189, 12, 1.6, '#8fd8ff99')))}</span>
      ${SPROUTS.map((g, k) => `<span class="eg-sprout" data-i="${k}">${part('spr' + k, () => svg(g.map(([x, y, r]) => leaf(x, y, r, 0.8, '#6fbf57') + leaf(x + 3, y + 1, r + 50, 0.6, '#4aa257')).join('')))}</span>`).join('')}
      <span class="eg-canopy"><span class="eg-leaves">${bush()}</span>${fruit.map(([x, y], k) => `<span class="eg-spot" data-i="${k}" style="${place(x, y, 44)};--i:${k}">${spot(k)}</span>`).join('')}</span>
      ${[[83, 88, 20], [155, 26, 30], [253, 140, 24], [101, 170, 20], [217, 62, 17], [291, 92, 16]].map(([x, y, z], k) => `<span class="eg-glint" style="${place(x, y, z)};--i:${k}">${part('glint', () => svg(gleam, '-11 -11 22 22'))}</span>`).join('')}`;
  }
  /* 1 leaves, 2 buds, 3 flowers, 4 lemons. Inside a quarter the next one already shows here and there, as a wall cracks. */
  const share = (f) => (f > 0.75 ? 3 : f > 0.45 ? 2 : f > 0.15 ? 1 : 0);
  function step(fig, { q, f, g, was }) {
    const c = share(f), few = [0, 1, 2, 4][c];
    fig.style.setProperty('--g', g.toFixed(3));
    for (const el of fig.querySelectorAll('.eg-sprout')) el.classList.toggle('on', q > 0 || +el.dataset.i < c);
    for (const el of fig.querySelectorAll('.eg-spot')) {
      const i = +el.dataset.i, s = String(q > 3 ? 4 : Math.max(0, q - 1) + (q && i < few ? 1 : 0));
      if (el.dataset.s === s) continue;
      el.dataset.s = s;
      el.classList.toggle('pop', was != null && s !== '0');
    }
    fig.classList.toggle('grew', was != null && q > was);
  }

  const CAN = `<svg viewBox="0 0 60 48">${path('M16 14h27l3 27q-16 6-33 0z', '#3f8fd0') + path('M16 14h9l-1 29q-6 0-11-2z', '#ffffff40') + path('M43 22l10-9 4 4-12 15z', '#2f76b5') + path('M50 9l9 9-3 3-9-9z', '#7cc0ee') + oval(29.5, 14, 13.5, 3.6, '#1d4f80')
    + line('M17 20C2 16 2 36 14 36', '#2f76b5', 3.6) + line('M20 12C22 2 38 2 40 12', '#7cc0ee', 3)}</svg>`;
  const DROP = '<svg viewBox="-6 -9 12 16"><path d="M0-8C4-2 5 0 5 2.5A5 5 0 0 1-5 2.5C-5 0-4-2 0-8Z" fill="#5cc0ff"/><path d="M-2 1Q-2 4 0 5" stroke="#e2f6ff" stroke-width="1.4" fill="none"/></svg>';
  const SACK = `<svg viewBox="-17 -19 34 38">${path('M-11-8C-17 4-15 16-10 17H10C15 16 17 4 11-8Z', '#c08a4e') + path('M-11-8C-17 4-15 16-10 17H-3C-9 8-8-2-5-8Z', '#ffffff30') + path('M-8-15L-10-8H10L8-15L4-12L0-16L-4-12Z', '#a4703a') + line('M-10-8H10', '#6b4420', 2.6)}<g transform="translate(0 12) scale(.62)">${leaf(0, 0, -24, 0.95, '#3f9a4f') + leaf(1, 0, 26, 0.95, '#62b85a')}</g></svg>`;
  const bit = (shape, box = '-12 -30 24 32') => `<svg viewBox="${box}">${shape}</svg>`;
  const LEAVES = ['#37895a', '#91bf55', '#51aa5c'].map((c) => bit(leaf(0, 0, 0, 1, c)));
  const PETALS = ['#fff6dd', '#ffd9e2', '#fffdf5'].map((c) => bit(path('M0-13C6-9 6 4 0 9C-6 4-6-9 0-13Z', c), '-8 -14 16 24'));
  const YELLOW = bit(lemon(false), '-18 -20 36 40');

  const MARK = {
    alarm: path('M-13 10C-8-2 4-8 14-6C12 6 2 14-13 10Z', '#6fbf57') + line('M-12 10Q0 4 12-5', '#3a7d3c', 1.4) + oval(-1, -2, 9, 8, '#e2382c') + line('M-1-10V6', '#1d1512', 1.8) + dot(-5, -4, 1.7, '#1d1512') + dot(3, -4, 1.7, '#1d1512') + dot(-5, 2, 1.7, '#1d1512') + dot(3, 2, 1.7, '#1d1512') + oval(-1, -10, 4.5, 3, '#1d1512') + line('M-3-12l-3-3M1-12l3-3', '#1d1512', 1.2),
    tomato: path('M-2-14L3-14L4-6C10-4 14 4 14 12C8 10 4 6 2 1C2 8-1 14-6 17C-8 11-6 5-3 0C-7 4-12 5-16 3C-13-3-8-6-3-7Z', '#ffd338') + path('M-2-14L3-14L4-6C2-4-1-4-3-7Z', '#e2a81c') + line('M3-4C8 0 11 5 12 10M-1-3C-1 5-3 11-5 14', '#fff3b0', 1.8),
    egg: path('M-14 2L-10-3-6 1-2-4 2 1 5-3C6 8 1 13-5 13C-11 13-15 8-14 2Z', '#fffaf0') + path('M3-4L7-8 10-4 14-7C17 0 14 6 9 6C6 6 4 1 3-4Z', '#f3e3c8') + line('M-14 2L-10-3-6 1-2-4 2 1 5-3', '#c9b083', 1.2) + dot(-9, 8, 1, '#c9b083') + dot(-3, 9, 1, '#c9b083'),
    cake: path('M-12-10Q0-16 12-10C14-6 12-2 9-2C8 4 9 10 6 12C3 10 4 4 2 0C0 4 1 14-3 16C-7 14-5 4-7-1C-11-1-14-6-12-10Z', '#ffb61e') + path('M-9-10Q-2-13 4-12', 'none') + line('M-9-9Q-2-12 4-11M-4 4V11', '#fff0b0', 1.8),
    bomb: path('M-15 14C-12 4-6 0 0 0C7 0 13 4 15 14Z', '#6b4326') + dot(-6, 8, 1.6, '#a4703a') + dot(3, 5, 1.6, '#a4703a') + dot(8, 11, 1.4, '#a4703a') + dot(-10, 12, 1.2, '#3f2413') + leaf(0, 1, -26, 0.5, '#3f9a4f') + leaf(1, 1, 24, 0.55, '#7cc957'),
  };

  A.Arena.add({
    id: 'garden', label: () => L('الجنينة', 'Garden', 'الحديقة'), fills: true,
    back: ({ dark }) => courtyard('egb', dark), art: layers, step,
    figure: () => '<span class="eg-bee" aria-hidden="true"><i class="lot" data-lot="1f41d" data-key="garden-bee" data-still="rest" data-fb="🐝"></i></span>',
    spots: [[31, 42], [69, 38], [42, 72], [51, 17], [59, 73], [28, 60], [73, 56], [50, 50]],
    things: {
      alarm: { pic: '🐞', name: () => L('دعسوقة', 'a ladybird', 'دعسوقة'), mark: MARK.alarm, puff: ['🐞', '💚'], says: () => L('ضيفة لطيفة!', 'A lovely guest!', 'ضيفة لطيفة!') },
      tomato: { pic: '🍌', name: () => L('قشر موز', 'a banana peel', 'قشر موز'), mark: MARK.tomato, puff: ['🍌', '✨'], says: () => L('موز؟ دلع!', 'Banana? What a treat!', 'موز؟ يا للدلال!') },
      egg: { pic: '🥚', name: () => L('قشر بيض', 'eggshells', 'قشر بيض'), mark: MARK.egg, puff: ['🥚', '💪'], says: () => L('كالسيوم! عودي اتشد', 'Calcium! I stand taller', 'كالسيوم! اشتدّ عودي') },
      cake: { pic: '🍯', name: () => L('عسل', 'honey', 'عسل'), mark: MARK.cake, puff: ['🍯', '😋'], says: () => L('يا حلاوة العسل!', 'Mmm, honey!', 'ما ألذ العسل!') },
      bomb: { pic: SACK, name: () => L('كيس سماد', 'a bag of compost', 'كيس سماد'), mark: MARK.bomb, puff: [LEAVES[0], LEAVES[1], '💨'], says: () => L('ريحته قوية… ومفعوله كمان', 'Strong smell… strong stuff', 'رائحته قوية… ومفعوله كذلك') },
    },
    life: '🌱', held: CAN, ammo: [DROP],
    /* the can flies over the pot, tips, and pours */
    send: async ({ arena, from, n, size }) => {
      const r = arena.querySelector('.ar-thing').getBoundingClientRect();
      const px = (x, y) => ({ x: r.left + (r.width * x) / 356, y: r.top + (r.height * y) / 265 });
      const over = px(126, 140), soil = px(178, 192), to = px(178, 104);
      await A.Play.fly(CAN, from, { getBoundingClientRect: () => ({ left: over.x, top: over.y, width: 0, height: 0 }) }, 320, 'boss-fx can', CAN);
      const can = document.createElement('div');
      can.className = 'pl-fly boss-fx can';
      can.innerHTML = CAN;
      can.style.left = over.x + 'px';
      can.style.top = over.y + 'px';
      document.body.appendChild(can);
      can.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(38deg)', offset: 0.2 }, { transform: 'rotate(34deg)', offset: 0.8 }, { transform: 'rotate(10deg)', opacity: 0 }], { duration: 620, easing: 'ease-out', fill: 'forwards' }).finished.then(() => can.remove(), () => can.remove());
      const drops = [7, 13, 21][size - 1];
      for (let i = 0; i < drops; i++) {
        const d = document.createElement('i');
        d.className = 'ar-bit wt boss-fx';
        d.innerHTML = DROP;
        d.style.left = over.x + 26 + 'px';
        d.style.top = over.y + 2 + 'px';
        document.body.appendChild(d);
        const x = soil.x - over.x - 26 + (Math.random() * 44 - 22), y = soil.y - over.y - 4;
        d.animate([{ transform: 'translate(-50%,-50%) scale(.5)' }, { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(${0.8 + size * 0.15})`, opacity: 1, offset: 0.9 }, { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) scale(1.4,.3)`, opacity: 0 }], { duration: 230, delay: 60 + (i * 330) / drops, easing: 'ease-in', fill: 'both' }).finished.then(() => d.remove(), () => d.remove());
      }
      await new Promise((ok) => setTimeout(ok, 230));
      const wet = arena.querySelector('.eg-wet');
      if (wet) wet.animate([{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 9000 });
      return to;
    },
    burst({ arena, at, size, it }) {
      if (it) return; // what was given has its own puff
      const r = arena.querySelector('.ar-thing').getBoundingClientRect();
      A.Arena.scatter({ x: r.left + r.width / 2, y: r.top + r.height * 0.7 }, [DROP], size * 4, { spread: 40 + size * 16, up: 26 + size * 14, fall: 26, ms: 560, size: 0.8 });
      if (size > 1) A.Arena.scatter(at, LEAVES, size * 2, { spread: 90, up: 50, fall: 90 });
    },
    bits: (q) => [[...LEAVES], [...LEAVES, ...PETALS], PETALS, [YELLOW, ...PETALS]][q - 1] || LEAVES,
    gang: () => `<svg viewBox="-90 -80 180 160">${times(7, (i) => at(Math.cos(i * 0.9 - 1.57) * 70, Math.sin(i * 0.9 - 1.57) * 58, 2, path('M0-8C4-2 5 0 5 2.5A5 5 0 0 1-5 2.5C-5 0-4-2 0-8Z', i % 2 ? '#d8f1ff' : '#5cc0ff')))}</svg>`,
    mini: (b) => {
      const { q } = A.Arena.quarter(b.total, b.goal), i = A.Arena.turn(b.ws);
      return part('mini' + i + q, () => svg(trunk(i) + (q ? foliage() : SPROUTS[0].map(([x, y, r]) => leaf(x, y, r, 0.8, '#6fbf57')).join(''))
        + (q === 3 ? petals() : '') + (q === 2 ? fruit.map(([x, y]) => at(x, y, 1.1, bud)).join('') : '') + (q > 3 ? fruit.map(([x, y], k) => at(x, y, 1.27, lemon(false), k % 2 ? 31 : -25)).join('') : ''), '66 17 224 239'));
    },
    thumb: (fx) => `<div class="exp-tree">${courtyard('miniYard', A.V.isDark())}${svg(trunk(fx.week.idx) + foliage() + fruit.map(([x, y], k) => at(x, y, 1.27, lemon(false), k % 2 ? 31 : -25)).join(''))}</div>`,
    cell: ({ b, i, dead, now }) => now && !dead ? A.Arena.skin('garden').mini(b) : part(`cell${i}${dead}${now}`, () => svg(at(52, 110, 0.97, (dead ? plant(i, now) : '') + pot(i)), '0 0 104 116')),
    badges: [
      ['أول وردة', 'First flower', 'أول زهرة'], ['إيد خضرا', 'Green thumb', 'يد خضراء'],
      ['صاحب البستان', 'Orchard keeper', 'صاحب البستان'], ['سنة ورد', 'A year of flowers', 'عام من الزهور'],
    ],
    badgeTip: ['اقرا صفحة في أسبوع حقّقنا فيه الهدف.', 'Read a page in a week the circle reaches its goal.', 'اقرأ صفحة في أسبوع تحقق فيه الحلقة هدفها.'],
    family: ['الجنينة', 'Garden', 'الحديقة'],
    lines: () => [
      L('عطشانة… فيه ميّه؟', 'So thirsty… any water?', 'عطشى… أهناك ماء؟'),
      L('ورقي طلع! شايفين؟', 'Leaves! Look!', 'ظهرت أوراقي! أترون؟'),
      L('البراعم بتدغدغني', 'These buds tickle', 'البراعم تدغدغني'),
      L('شامّين ريحة الزهر؟', 'Smell the blossom?', 'أتشمّون رائحة الزهر؟'),
    ],
    w: () => ({
      title: L('جنينة الأسبوع', 'Garden of the week', 'حديقة الأسبوع'), week: L('جنينة الأسبوع', 'Garden of the week', 'حديقة الأسبوع'), name: L('شجرة الليمون', 'Lemon tree', 'شجرة الليمون'), icon: '🍋',
      none: L('كبرت خلاص', 'Fully grown', 'اكتمل نموها'), idle: L('لسه', 'not yet', 'ليس بعد'),
      hit: L('اسقي', 'Water', 'اسقِ'), hitAria: (n) => L(`اسقي الشجرة بصفحاتك: ${n}`, `Water the tree with your ${n}`, `اسقِ الشجرة بصفحاتك: ${n}`),
      read: L('اقرا واسقي', 'Read and water', 'اقرأ واسقِ'),
      next: (q) => [L('وتورّق', 'and leaves come out', 'وتورق'), L('وتطلع البراعم', 'and buds appear', 'وتظهر البراعم'), L('وتزهّر', 'and it blossoms', 'وتزهر'), L('وتطرح ليمون!', 'and lemons grow!', 'وتثمر ليمونًا!')][q - 1],
      tapNext: (q) => [L('اسقي وتورّق!', 'Water it and leaves come out!', 'اسقِ وتورق!'), L('اسقي وتطلع البراعم!', 'Water it and buds appear!', 'اسقِ وتظهر البراعم!'), L('اسقي وتزهّر!', 'Water it and it blossoms!', 'اسقِ وتزهر!'), L('اسقي وتطرح ليمون!', 'Water it and lemons grow!', 'اسقِ وتثمر ليمونًا!')][q - 1],
      crossed: (q) => [L('ورّقتها!', 'You brought its leaves!', 'أورقت بك!'), L('طلّعت براعمها!', 'You brought its buds!', 'برعمت بك!'), L('زهّرتها!', 'You made it blossom!', 'أزهرت بك!'), L('الليمون طرح!', 'Lemons are ripe!', 'أثمر الليمون!')][q - 1],
      stage: (q) => [L('لسه من غير ورق', 'No leaves yet', 'بلا أوراق بعد'), L('ورّقت', 'In leaf', 'أورقت'), L('طلّعت براعم', 'In bud', 'برعمت'), L('زهّرت', 'In blossom', 'أزهرت'), L('طرحت ليمون', 'Full of lemons', 'أثمرت ليمونًا')][q],
      tray: L('حط لها', 'Give it', 'ضع لها'), trayAria: L('حط حاجة للشجرة', 'Give the tree something', 'ضع شيئًا للشجرة'),
      giveOne: (x, n) => L(`حط لها ${x}: تكبر ${L.num(n)}، بـ${L.num(n)} ورقة`, `Give it ${x}: it grows ${n}, for ${n} sheets`, `ضع لها ${x}: تكبر ${L.num(n)}، بـ${L.num(n)} ورقة`),
      rate: L('كل ورقة بتكبّرها واحد', 'Each sheet grows it by one', 'كل ورقة تكبّرها واحدًا'),
      limit: L('حد الحاجات في الأسبوع', "The week's gift limit", 'حد الأشياء في الأسبوع'),
      full: L('كفاية حاجات الأسبوع ده. الباقي بالقراية', 'No more gifts this week. The rest is reading', 'يكفي أشياء هذا الأسبوع. الباقي بالقراءة'),
      day: L('كفاية حاجات النهارده. بكرة تاني', 'Enough gifts today. More tomorrow', 'يكفي أشياء اليوم. غدًا مجددًا'),
      only: (n) => L(`فاضل لها ${n} بس الأسبوع ده`, `Only ${n} left to give this week`, `بقي لها ${n} فقط هذا الأسبوع`),
      need: (n, x) => L(`اقرا ${n} كمان عشان تحط لها ${x}`, `Read ${n} more to give it ${x}`, `اقرأ ${n} لتضع لها ${x}`),
      given: (n) => L(`اتحط لها النهارده: ${L.num(n)}`, `Given to it today: ${n}`, `وُضع لها اليوم: ${L.num(n)}`),
      gave: L('حاجات', 'Gifts', 'أشياء'), added: L('اللي اتحط للشجرة', 'Given to the tree', 'ما وُضع للشجرة'), ofThem: (n) => L(`منها ${n} حاجات`, `${n} from gifts`, `منها ${n} أشياء`),
      today: L('سقوها النهارده', 'Watered it today', 'سقوها اليوم'), all: L('كلنا سقيناها! 🎉', 'Everyone watered it! 🎉', 'كلنا سقيناها! 🎉'), gang: L('كلنا سقيناها!', 'All together!', 'كلنا سقيناها!'),
      won: L('طرحت! 🎉', 'Ripe! 🎉', 'أثمرت! 🎉'), done: L('الليمون طرح!', 'Lemons are ripe!', 'أثمر الليمون!'), win: L('الليمون طرح!', 'Lemons are ripe!', 'أثمر الليمون!'),
      winFor: L('لكل اللي شارك بصفحاته', 'For everyone who read a page', 'لكل من ساهم بصفحاته'),
      pick: L('اختار أصيص عشان تشوف أسبوعه', 'Pick a pot to see its week', 'اختر أصيصًا لترى أسبوعه'),
      wins: L('مرة طرحت شجرتنا', 'times our tree bore lemons', 'مرة أثمرت شجرتنا'), winsTitle: L('أسابيع الليمون', 'The lemon weeks', 'أسابيع الليمون'), wonOn: (d) => L(`طرحت ${d}`, `ripe ${d}`, `أثمرت ${d}`),
      help: [L('جنينة الأسبوع', 'Garden of the week', 'حديقة الأسبوع'), [
        L('كل صفحة تقروها بتسقيها، وكل حاجة تحطوها بتكبّرها.', 'Every page you read waters it, and everything you give it helps it grow.', 'كل صفحة تقرؤونها تسقيها، وكل ما تضعونه يكبّرها.'),
        L(`خلّوها تطرح قبل آخر الأسبوع: ${L.xp(50)} لكل اللي قرا.`, `Get lemons before the week ends: ${L.xp(50)} to everyone who read.`, `اجعلوها تثمر قبل نهاية الأسبوع: ${L.xp(50)} لكل من قرأ.`)]],
    }),
  });
})();
