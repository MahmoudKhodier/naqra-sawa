/* «المركب» (notes72). Cut-paper scenes on the portion bar. The reader owns the
   squares and all counting. A fresh count or a turned page sets sail here, never a redraw or a sync. */
(function () {
  'use strict';
  const A = window.A;
  const { U, D, S, L, Exp } = A;
  if (!Exp) return;

  const choices = [
    { id: 'boat', label: () => L('المركب', 'Sailboat', 'المركب') },
    { id: 'dunes', label: () => L('القافلة', 'Caravan', 'القافلة') },
    { id: 'space', label: () => L('الصاروخ', 'Rocket', 'الصاروخ') },
    { id: 'city', label: () => L('المنطاد', 'Balloon', 'المنطاد') },
    { id: 'train', label: () => L('القطر', 'Train', 'القطار') },
  ];
  const options = [...choices, { id: 'shuffle', label: () => L('كل ورد شكل', 'Per portion', 'مشهد لكل ورد') }];
  // Normal plans use w1, w2, … . Keep the cycle across digit boundaries and use
  // the entire stable id for portions inserted when someone edits a plan.
  function pick(id) {
    const choice = Exp.val('boat.scene');
    if (choice !== 'shuffle') return choice;
    let index = 0;
    if (/^w[1-9]\d*$/.test(id)) index = Number(id.slice(1)) - 1;
    else for (const ch of String(id)) index = (index * 31 + ch.charCodeAt(0)) >>> 0;
    return choices[index % choices.length].id;
  }

  // Only the distant hills stretch. Landmarks, vehicles and the member's
  // passenger are separate cut-outs in the same 52 × 34 frame as the boat.
  // A vehicle is a stack of parts in that frame. A part named here turns on its own
  // pivot (exp-boat.css): .boat-loop ones idle in CSS, the rest move only in a ride.
  const part = (name, art, loop) => `<svg class="boat-p boat-${name}${loop ? ' boat-loop' : ''}" viewBox="0 0 52 34">${art}</svg>`;
  const group = (name, inner, loop) => `<span class="boat-p boat-${name}${loop ? ' boat-loop' : ''}">${inner}</span>`;
  const puffs = (n, name, art, loop) => Array.from({ length: n }, (_, i) => part(name + ' n' + i, art, loop)).join('');
  const hills = (far, near, detail = '') => `<svg class="boat-coast" viewBox="0 0 360 34" preserveAspectRatio="none">
    <path fill="var(--hill)" d="${far}V34H0Z"/><path fill="var(--ridge)" d="${near}V34H0Z"/>${detail}</svg>`;
  const seat = (mate) => mate && group('seat', mate, 1);
  const limb = (d, fill, w) => `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="#693524" stroke-width="${w + .9}"/><path d="${d}" stroke="${fill}" stroke-width="${w}"/></g>`;
  // Hip above, knee below: the shin hangs from the thigh and bends as the foot lifts.
  const leg = (name, x, fill) => `<span class="boat-p boat-leg boat-${name}" style="transform-origin:${x}px 21px"><span class="boat-p boat-shin" style="transform-origin:${x}px 26px">${
    part('foot', limb(`M${x} 26V30.4L${x - 1} 30.7`, fill, 1.1))}</span>${part('thigh', limb(`M${x} 21V26`, fill, 1.7))}</span>`;
  const calfLeg = (name, x, fill) => `<svg class="boat-p boat-leg boat-${name}" style="transform-origin:${x}px 24.6px" viewBox="0 0 52 34"><path d="M${x} 24.6V30.6L${x - .8} 31" stroke="${fill}" stroke-width="1.8" stroke-linecap="round" fill="none"/></svg>`;
  // Five spokes and one heavy side, so a turn can be seen.
  const wheel = (x, y, r) => `<g transform="translate(${x} ${y})"><circle r="${r}" fill="#28324c" stroke="#ffe3b6" stroke-width="1.1"/>
    <path d="${[0, 1, 2, 3, 4].map((i) => `M0 0L${(Math.cos(i * 1.2566) * (r - .5)).toFixed(2)} ${(Math.sin(i * 1.2566) * (r - .5)).toFixed(2)}`).join('')}" stroke="#ffe3b6" stroke-width="${r > 4 ? .8 : .7}"/>
    <path d="M${(-r * .42).toFixed(2)} ${(-r * .78).toFixed(2)}A${(r * .88).toFixed(2)} ${(r * .88).toFixed(2)} 0 0 0 ${(-r * .42).toFixed(2)} ${(r * .78).toFixed(2)}Z" fill="#ff5a3c"/><circle r="1.1" fill="#ffc34d"/></g>`;
  function pieces(kind, mate) {
    switch (kind) {
      case 'boat': return harbour(mate);
      case 'dunes': return {
        coast: hills('M0 15Q34 9 68 20T142 19Q186 3 227 18T301 18Q340 9 360 15', 'M0 27Q30 13 92 22T183 23Q211 10 258 21T360 19',
          `<path fill="var(--sand)" d="M0 24Q22 15 56 19Q52 24 77 27Q122 31 165 24Q209 15 231 17Q213 25 262 26T360 19V34H0Z"/>
          <path fill="var(--water)" d="M0 27Q35 31 87 26T170 28Q204 32 266 26T360 27V34H0Z"/>
          <path d="M48 21q14-1 23 2m-17 8 15-1m5 0h3m48-2 16 1m56-7 13-3m6 12 24-1m32-6 17-1m11 8h18" stroke="#fff2ab" opacity=".65" fill="none" stroke-linecap="round"/>`),
        tower: `<path fill="var(--ridge)" d="M0 28 12 13 26 29M9 28 28 6 48 28"/>
          <path fill="var(--sand)" d="M0 28 12 13 15 28M9 28 28 6 32 28"/>
          <path d="M23 12 28 6 33 12Z" fill="#fff3bc"/>
          <path d="M6 31Q7 23 4 17M12 31Q10 20 14 12" stroke="#613940" fill="none" stroke-width="2"/>
          <path d="M14 12Q7 4 6 12L12 11Q6 12 7 16L14 13 18 18 17 13 23 15Q22 10 16 11Q23 7 19 5L14 10Q11 4 9 6ZM4 17Q-1 12-3 18L3 17 0 22 5 18 10 22Q9 16 5 17L8 13Q5 13 4 17" fill="#115252"/>
          <path fill="#704343" d="M0 31Q10 27 29 31Q14 34 0 32"/>`,
        back: part('shade', `<ellipse cx="20" cy="31.4" rx="17" ry="1.5" fill="#5a3048" opacity=".42"/><ellipse cx="46" cy="31.4" rx="6" ry="1.2" fill="#5a3048" opacity=".42"/>`)
          + puffs(4, 'dust', '<path d="M31 31.5Q30.5 28.6 33 28.8 34 26.6 36 28 38.6 27.4 38.4 29.6 40 31 38 31.6Z" fill="#fff0c4"/>'),
        rider: leg('ff', 20.7, '#8f4a22') + leg('fh', 33.4, '#8f4a22') + leg('nf', 17.4, '#c56a29') + leg('nh', 30, '#c56a29')
          + group('calf', calfLeg('cf', 44.6, '#50202a') + calfLeg('ch', 49, '#50202a') + calfLeg('cn', 43.6, '#713239') + calfLeg('cm', 48, '#713239')
            + part('calfneck', '<path fill="#713239" d="M45.5 25Q40.6 24.6 40 19.4L37 20.2V18.2L40 16 41 13.8 42 16.4Q42.4 20 45.6 20.6Z"/>', 1)
            + part('calfbody', '<path fill="#713239" d="M42.4 22.5Q43.6 16.6 46.6 17 49.6 17.4 50.4 21.6L50.8 25.4Q46.4 27.2 42.8 25.4Z"/><path d="M43 22.8Q46.5 24.6 50.4 22.8" stroke="#ffca68" fill="none"/>'))
          + group('trunk', part('tail', '<path d="M34.8 16.6Q37.6 18 36.8 22.4" stroke="#693524" stroke-width="1.3" stroke-linecap="round" fill="none"/><path d="M36 21.4 37.8 21.6 37.2 24.6 35.8 23.6Z" fill="#693524"/>', 1)
            + part('rope', '<path d="M35 18.6Q36.6 22.6 38.4 19" stroke="#693524" stroke-width=".7" fill="none"/>')
            + group('torso', part('belly', '<path d="M14 17Q15.4 14.8 18 14.6 21.6 6.4 26.6 8 31 9 32.4 14.6 36.6 16 35.6 20.2 34.4 23.2 29 22.8 21 24.6 15.6 22.8 12.4 20.6 14 17Z" fill="#c56a29" stroke="#693524" stroke-width="1.3"/>')
              + part('cloth', `<path fill="#146071" d="M16 14H32L31 22 24 24 17 22Z"/><path fill="#ffbe47" d="M17 17H32L31 19 24 22 17 19Z"/><path d="M19 17H30L25 20Z" fill="#ef392a"/>`), 1)
            + group('neck', part('head', `<path d="M17.4 16.4 14.4 17.4 11 8 9 5 5 6 1 9 2 12 8 11Q8.8 24.6 17.4 23" fill="#c56a29" stroke="#693524" stroke-width="1.3" stroke-linejoin="round"/>
              <path d="M10 6 12 2 13 7M10 6 8 2 7 6" fill="#84391f"/><circle cx="6" cy="8" r="1" fill="#331f2e"/>
              <path d="M3 11Q12 17.6 19 14.4" fill="none" stroke="#843123"/>`, 1)) + seat(mate)),
      };
      case 'space': return {
        coast: `<span class="boat-orbit"></span>
          <svg class="boat-horizon" viewBox="0 0 360 34" preserveAspectRatio="none">
            <path d="M0 32Q90 19 179 29T360 25V34H0" fill="var(--water)"/>
            <path d="M0 32Q90 19 179 29T360 25" stroke="#97ddff" opacity=".7" fill="none"/>
            <path d="M25 31 62 28 48 31M80 30Q97 27 112 29L119 31M302 33 330 30 348 31" fill="#393477" opacity=".52"/>
          </svg>`,
        tower: `<g transform="rotate(-22 23 17)">
          <ellipse cx="23" cy="17" rx="22" ry="5" fill="none" stroke="#fcd693" stroke-width="2"/>
          <circle cx="23" cy="17" r="12" fill="#ffac58"/>
          <path fill="#ed694c" d="M11 17Q19 20 35 16L34 22Q25 25 12 22ZM16 7Q23 4 30 7Q26 11 14 9Z"/>
          <path d="M13 12Q21 15 34 12" fill="none" stroke="#ffe39b" stroke-width="2"/>
          <path d="M24 5A12 12 0 0 1 19 28Q33 22 24 5" fill="#8e4361" opacity=".5"/>
          <path d="M1 17A22 5 0 0 0 45 17" fill="none" stroke="#fff5bd" stroke-width="2.5"/></g>`,
        back: puffs(5, 'spark', '<path d="M41 15.4 42 17.2 44 17.6 42 18.4 41.4 20 40.6 18.4 39 17.8 40.6 17Z" fill="#fff0a0"/>'),
        rider: group('flame', part('fire', '<path d="M31 11.6Q42 11.4 52 17 42 22.6 31 22.4Z" fill="#ff723d"/>', 1)
            + part('core', '<path d="M31 13.6Q39 13.6 45.6 17 39 20.4 31 20.4Z" fill="#fff6a3"/>', 1))
          + part('fins', '<path d="M21 10Q26 2 38 3L32 12V22L38 31Q26 31 21 23" fill="#fa5755" stroke="#832447"/>')
          + part('body', `<path fill="#88d7f5" stroke="#60487a" stroke-width=".6" d="M29 11H35.6L37 13V21L35.6 23H29Z"/><path d="M1 17Q14 4 32 9V25Q14 30 1 17" stroke="#60487a" fill="#fffbed"/>
          <path d="M1 17Q6 12 12 10V24Q5 21 1 17" fill="#f35549"/>
          <path d="M4 19Q20 25 32 21V25Q14 29 4 19" fill="#767da8" opacity=".5"/>
          <circle cx="22" cy="17" r="9" stroke="#b3dffc" stroke-width="1.6" fill="#282864"/>
          <path d="M25.6 17 34.6 15.4V18.6Z" fill="#eb4133"/>`) + seat(mate),
      };
      case 'city': return {
        coast: hills('M0 22H35V18H49V23H59V15H64V21H73V16H83V22H92V18H100V14H107V20H120V16H135V22H146V14H153V18H166V10H169V20H181V15H198V19H212V22H227V17H242V21H252V16H265V20H274V11H280V19H300V13H314V21H333V16H350V22H360',
          'M0 26H34V21H40V25H56V19H66V28H83V24H92V21H99V25H120V20Q129 8 138 20V27H159V22H173V26H200V21H218V15H221V23H232V27H240V21H263V25H286V19H300V22H333V18H345V25H360',
          `<path fill="var(--water)" d="M0 25H13V27H40V23H51V28H70V25H94V29H108V25H123V28H136V22H147V28H164V25H179V29H197V26H211V29H221V23H236V27H257V24H271V28H303V24H320V27H360V34H0Z"/>
          <path fill="var(--ridge)" d="M46 24V15H44L47 11 48 6 49 11 52 15H50V24M203 21Q210 11 217 21M251 22V12H249L252 9 253 4 254 9 257 12H255V22"/>
          <path d="M45 17H51M119 20H139M250 14H256M286 19H300M55 19H66" fill="none" stroke="#ffcc8d"/>
          <path fill="#151c51" opacity=".27" d="M59 20H66V28H59ZM129 15Q136 16 138 20V22H136V28H130V20H134Q134 17 129 15M170 22H173V25H170ZM293 20H300V30H293Z"/>
          <path stroke="var(--windows)" stroke-width="2" stroke-dasharray="2 3" d="M42 26H49M58 22H65M73 28H91M95 24H99M111 28H120M138 25H145M138 29H145M169 28H177M204 24H215M224 26H234M224 30H232M259 27H270M288 22H298M307 27H319M341 30H358"/>
          <path class="boat-loop boat-lit-windows" stroke="#ffdc76" stroke-width="2" stroke-dasharray="2 3" d="M58 26H65M122 23H129M165 24H172M244 24H251M291 26H298M333 22H340"/>`),
        tower: `<path d="M4 31V14H34V31Z" fill="#a95853"/>
          <path fill="#277b83" d="M8 18Q8 12 19 8 30 12 30 18ZM4 13V9L6 4 8 9V13M30 13V9L32 4 34 9V13"/>
          <path d="M19 8Q26 14 23 18H30Q30 12 19 8" fill="#11526a"/>
          <path fill="#ffd78e" d="M4 11H8V30H4ZM30 11H34V30H30ZM9 19H29V30H9Z"/>
          <path d="M2 30H36M9 19H29" stroke="#e48a53" stroke-width="2"/>
          <path fill="#854453" d="M12 30V24Q14 20 16 24V30M18 30V24Q20 20 22 24V30M24 30V24Q26 20 28 24V30M3 11H9V13H3ZM29 11H35V13H29Z"/>
          <path stroke="#90524a" d="M19 5V9"/><path d="M21 2A3 3 0 1 0 23 5 2.5 2.5 0 0 1 21 2" fill="#ffd352"/>`,
        rider: group('dome', part('cloth', '<path d="M20.4 20.4Q5.6 8.6 20 4.2 26 2 32 4.2 46.4 8.6 31.6 20.4Z" fill="#f34e3e" stroke="#a9304a"/>')
            + part('gores', `<path d="M22.4 19.8Q12.6 9 22.6 4.2 18.6 10 25 19.8M29.6 19.8Q39.4 9 29.4 4.2 33.4 10 27 19.8" fill="#fff5c2"/>
              <path d="M25 19.8Q20.4 9.6 26 3.6 31.6 9.6 27 19.8" fill="#ffbb3b"/>`, 1)
            + part('fold', '<path d="M13.6 13.4Q26 19 38.4 13.4L31.4 20.2H20.6Z" opacity=".24" fill="#8a1841"/>')
            + part('glow', '<path d="M20.8 20Q9.6 10.8 20.6 6 26 4.4 31.4 6 42.4 10.8 31.2 20Z" fill="#ffc83d" opacity=".34"/><path d="M21.4 20Q14 12.8 21.6 9.6 26 8 30.4 9.6 38 12.8 30.6 20Z" fill="#ffd84d" opacity=".5"/><path d="M22.6 20Q18 14.6 26 11.4 34 14.6 29.4 20Z" fill="#fff3a6" opacity=".8"/>')
            + part('mouth', '<path d="M19.4 20H32.6" stroke="#632840" stroke-width="2" stroke-linecap="round"/>'))
          + group('basket', group('swing', part('ropes', '<path d="M20 20.6 22 28H30L32 20.6" stroke="#743753" stroke-width="1.2" fill="none"/>')
            + part('burner', '<path d="M26 9.6Q30.2 16 28 20.4H24Q21.8 16 26 9.6Z" fill="#ffd34f"/><path d="M26 13.4Q28.2 17.4 27 20.4H25Q23.8 17.4 26 13.4Z" fill="#fffbe0"/>')
            + seat(mate)
            + part('wicker', '<path fill="#7c3937" d="M20 27H32L30 33H22Z"/><path stroke="#f7b444" stroke-width="2" d="M20 28H32"/><path stroke="#e67643" d="M23 31H29"/>'), 1)),
      };
      case 'train': return {
        coast: hills('M0 17 18 11 46 21 82 4 118 20 134 12 166 22 206 5 232 15 245 11 266 18 311 6 360 21',
          'M0 18Q22 8 58 24Q92 12 137 22T229 18Q246 11 285 21L341 14 360 17',
          `<path fill="#153461" opacity=".36" d="M82 4 118 20 98 17 86 12 91 17 80 13ZM206 5 232 15 223 17 208 11 213 16 201 13ZM311 6 341 15 328 16 313 11 318 15 308 13Z"/>
          <path fill="var(--snow)" d="M63 13 82 4 102 13 87 10 82 14 79 9ZM188 13 206 5 223 12 210 10 206 14 201 10ZM295 10 311 6 324 10 315 9 311 11 306 8Z"/>
          <path fill="var(--water)" d="M0 24Q20 16 50 24T132 22T218 24T300 22T360 22V34H0Z"/>
          <path fill="#123f44" opacity=".86" d="M45 30 51 20H49L53 14 57 20H55L60 28 64 22H62L65 18 72 30ZM138 28 145 17 151 28ZM226 30 231 23H229L234 16 239 23H237L242 30 249 19 255 30ZM314 29 320 20 325 29Z"/>
          <path d="M2 31Q70 26 119 31T238 30T360 30V34H0" fill="#114944" opacity=".63"/>`),
        tower: `<path fill="#163f49" d="M0 28 5 19H2L9 8 15 20H12L18 28M30 28 35 21H32L38 13 44 21H41L47 28"/>
          <path fill="#ffdc9a" d="M11 14 22 7 32 14V29H11Z"/><path fill="#bb6247" d="M26 13H33V29H26Z"/>
          <path fill="#a83538" d="M6 16 22 5 37 16H31L22 10 12 16Z"/>
          <circle cx="22" cy="14" r="2" fill="#fff" stroke="#94403d"/>
          <path fill="#224154" d="M14 19H18V24H14ZM20 29V21Q23 18 25 21V29M28 19H31V24H28Z"/>`,
        back: puffs(4, 'chuff', '<path d="M8 8.6Q6.6 5.4 9.6 4.8 10.8 1.8 13.6 3.2 17 2.4 16.8 5.4 18.6 8 15.8 9 12 10.4 8 8.6Z" fill="#fffdf0"/>'),
        rider: puffs(2, 'steam', '<path d="M8.8 8.4Q7.6 5.8 10 5.4 11 3 13.2 4.2 16 3.6 15.8 6 17.2 8 15 8.8 12 9.8 8.8 8.4Z" fill="#fffdf0"/>', 1)
          + group('engine', group('boiler', part('front', `<path fill="#224054" d="M8 26 2 30.4H47V22H8Z"/><path fill="#41708c" d="M15 16H9L8 9H16ZM20 14.6V10H25V14.6Z"/>
              <path d="M7 15H31V25H7Z" fill="#d83036" stroke="#75283c"/>
              <path fill="#ffc34d" d="M7 15H30V18H7ZM7 9H17V11H7ZM4 17H9V22H4Z"/>
              <path d="M17.4 15V25M26 15V25" stroke="#a11f2c" stroke-width=".8"/>`), 1)
            + part('cab', '<path d="M28 6H46V25H28Z" fill="#135566" stroke="#1b364c"/><path d="M30 9H44V21H30Z" fill="#bdeff1"/><path fill="#d6312c" d="M24 8 28 4H46L50 8ZM4 24H49V26.6H4Z"/><path d="M6 24H49" stroke="#ffbe53" stroke-width="1.6"/>')
            + seat(mate))
          + part('wheel sm', wheel(11.4, 28.9, 3.4)) + part('wheel w1', wheel(22, 27.5, 4.8)) + part('wheel w2', wheel(36, 27.5, 4.8))
          + part('rod', '<path d="M24.3 27.5H38.3" stroke="#7a3b24" stroke-width="2" stroke-linecap="round"/><path d="M24.3 27.5H38.3" stroke="#ffb35c" stroke-width="1" stroke-linecap="round"/>'),
      };
    }
  }

  function harbour(sailor) {
    return {
      coast: `<svg class="boat-coast" viewBox="0 0 360 30" preserveAspectRatio="none">
        <path d="M0 22 33 15 77 22 112 18 154 23 211 15 237 19 270 16 323 20 360 14V30H0" fill="var(--hill)"/>
        <path d="M0 21 33 19 67 23 104 22 140 24 179 21 213 23 247 20 296 23 360 16V30H0" fill="var(--ridge)"/>
      </svg>
      <span class="boat-water">
        <span class="boat-far"><span class="boat-swell boat-loop"></span></span>
        <span class="boat-near"><span class="boat-ripple boat-loop"></span></span>
        <span class="boat-reflection"></span>
        <span class="boat-shimmer boat-loop"></span>
      </span>`,
      tower: `<path d="M0 26 7 25 11 22 26 22 34 25 43 30H0" fill="var(--rock)"/>
        <path d="M0 26 9 24 15 24 13 27 28 25 38 28 43 30H0" fill="#133754" opacity=".46"/>
        <path d="M15 26 18 9H25L28 26Z" fill="#fff9e1" stroke="#653d41" stroke-width=".55"/>
        <path d="M16 21 17 16H26L27 21Z" fill="#ee583c"/>
        <path d="M23 10H25L28 26H24Z" fill="#723545" opacity=".2"/>
        <path d="M20 26V24Q21.5 21 23 24V26M20 15V12H23V15" fill="#24445a"/>
        <rect x="17" y="5" width="9" height="6" rx="1" fill="#17394e"/>
        <rect x="18.5" y="6" width="6" height="4" rx=".7" fill="#b4e6ec"/>
        <path d="M15.5 6 21.5 1 27.5 6" fill="#e94d33"/><path d="M16 11H27" stroke="#16364b" stroke-width="2" stroke-linecap="round"/>`,
      back: part('shade', '<path d="M1 31.4Q16 29.4 49 31.4 25 35 1 31.4" fill="#0e4366" opacity=".5"/>')
        + puffs(3, 'wake', '<path d="M47 29.6Q52 27.8 56 29.4T66 28.8M50 32.2Q56 31 62 32" stroke="#f2ffff" stroke-width="1.5" stroke-linecap="round" fill="none"/>'),
      rider: part('mast', '<path d="M17.4 1.8V27" stroke="#743b2c" stroke-width="1.7" stroke-linecap="round"/>')
        + group('flag', group('f1', part('f1a', '<path d="M17.6 1.2 21.8 2.2V5.4L17.6 6.4Z" fill="#ec4031"/>')
          + group('f2', part('f2a', '<path d="M21.4 2.1 25.6 3V4.6L21.4 5.5Z" fill="#ec4031"/>')
            + part('f3', '<path d="M25.2 2.9 29.4 3.8 25.2 4.7Z" fill="#ec4031"/>', 1), 1), 1))
        + group('jib', part('luff', '<path d="M15.6 6.6Q9.4 13.6 4 23.4H15.6Z" fill="#fff7d4" stroke="#a36142" stroke-width=".5"/>', 1))
        + group('sail', part('breeze', `<path d="M19 5Q31 11 35 23H19Q21 15 19 5" fill="#fffbea" stroke="#b06430" stroke-width=".65"/>
            <path d="M21 10Q29 15 32 21H21Q22 16 21 10" fill="#f68435"/><path d="M22 15 30 18 31 20 22 17" fill="#ffcd57"/>`, 1))
        + seat(sailor)
        + part('planks', `<path d="M1.4 22.4Q8 25.4 24 25.4T50 23L44.6 30Q25 32.4 9 30.4Z" fill="#823d34" stroke="#5b3334" stroke-width=".7"/>
            <path d="M2.6 24Q10 26.6 25 26.6T49 24.2" stroke="#ffce64" stroke-width="2.2" stroke-linecap="round" fill="none"/>
            <path d="M12 28.8h18" stroke="#ed7341" stroke-width="1.4" stroke-linecap="round"/>`),
      front: part('bow', '<path d="M13 31.6Q4 32.4-3 26.4 1.6 27.8 3.4 25 5.6 29.8 13 30Z" fill="#f4ffff"/><path d="M-4 24.4h.1M-1 22.6h.1" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>')
        + part('lap', '<path d="M-1 32.4Q4 29.2 9 30.6T19 30.6 29 30.6 39 30.6 53 32.2Q26 36.4-1 32.4Z" fill="var(--water)" opacity=".8"/><path d="M4 30.9Q6.6 29.9 9 30.6T14 31M22 31Q26 29.9 29 30.6M36 31Q40 30 44 30.9" stroke="#e9ffff" stroke-linecap="round" fill="none"/>', 1),
    };
  }

  function artwork(kind, mark) {
    const sailor = mark && A.Play.animated(mark) ? `<i class="lot boat-mate" data-lot="${A.Lot.code(mark)}" data-still="${A.Play.stillOf(mark) || 'rest'}"></i>` : '';
    const { coast, tower, rider, back = '', front = '' } = pieces(kind, sailor);
    return `
      <span class="boat-stars boat-loop"></span><span class="boat-stars boat-loop distant"></span>
      <span class="boat-clouds boat-loop"></span><span class="boat-sun"></span>
      ${coast}
      <div class="boat-landmark">
        <svg class="boat-tower" viewBox="0 0 52 34">${tower}</svg>
        <div class="boat-light"><span class="boat-beam"></span><span class="boat-lamp"></span></div>
        <span class="boat-gleam">✦</span><span class="boat-gleam small">✦</span>
      </div>
      <div class="boat-flock"><svg class="boat-loop boat-flight" viewBox="0 0 34 15" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round">
        <path class="boat-loop boat-wing" d="M2 4q4-1 7 2 3-4 8-4"/><path class="boat-loop boat-wing" d="M21 11q3-1 5 1 2-3 6-3" stroke-width="1.1"/>
      </svg></div>
      <div class="boat-run">
        <div class="boat-fx">${back}</div>
        <div class="boat-bob boat-loop"><div class="boat-hull">${rider}</div></div>
        <div class="boat-fx">${front}</div>
      </div>`;
  }

  const move = 'cubic-bezier(.2,.8,.2,1)';
  const pop = 'cubic-bezier(.2,.9,.3,1.3)';
  /* A ride: one page's move. The vehicle travels on the curve below (a cubic whose time runs evenly, so
     `along` gives its place at any moment); legs step and wheels turn by the distance covered, never by the clock.
     Each scene: when it leaves, how long it travels, how hard it starts (y1 of the curve). All end within a second. */
  const travel = { boat: [120, 740, .04], dunes: [50, 900, .16], space: [190, 640, .42], city: [130, 800, 0], train: [90, 800, 0] };
  const curve = (y) => `cubic-bezier(.3333,${y},.6667,1)`;
  const along = (y, t) => 3 * (1 - t) * (1 - t) * t * y + 3 * (1 - t) * t * t + t * t * t;
  const turn = (deg, x = 0, y = 0) => `translate(${x}px,${y}px) rotate(${deg}deg)`;
  const REST = turn(0);
  // The coupling rod keeps level while its pins go round with the wheels.
  const rolled = {
    wheel: (x, r) => `rotate(${(x / r).toFixed(4)}rad)`,
    rod: (x) => { const a = (x / 4.8).toFixed(4); return `rotate(${a}rad) translateX(2.3px) rotate(${-a}rad) translateX(-2.3px)`; },
  };
  /* The walk. A camel paces: both legs of one side swing together, then the other side's.
     On the ground a leg sweeps straight back; in the air it comes forward with the knee bent.
     `go` = {steps, first, y, going}: how many strides, the stride it is in already, the travel's curve. */
  const stride = (go, t) => go.first + go.steps * along(go.y, t);
  const ramp = (go, t, up, down) => Math.min(1, go.going ? 1 : t / up, (1 - t) / down);
  const samples = (go, each) => {
    const n = each * Math.max(1, Math.round(Math.abs(go.steps)));
    return Array.from({ length: n + 1 }, (_, i) => i / n);
  };
  function walk(go, half, reach, bend, times = 1) {
    const hip = [], knee = [];
    for (const t of samples(go, 10 * times)) {
      const amount = ramp(go, t, .12, .12);
      const at = (((stride(go, t) * times + half + .25) % 1) + 1) % 1;
      const air = Math.max(0, at * 2 - 1);
      const swing = at < .5 ? 1 - 4 * at : -Math.cos(Math.PI * air);
      hip.push(`rotate(${(swing * reach * amount).toFixed(2)}deg)`);
      knee.push(`rotate(${(-Math.sin(Math.PI * air) * bend * amount).toFixed(2)}deg)`);
    }
    return { hip, knee };
  }
  // The body dips each time a side takes the weight: twice a stride. `late` = what trails behind it.
  const sway = (go, late, frame, times = 1) => samples(go, 8 * times).map((t) =>
    frame((1 - Math.cos(4 * Math.PI * times * (stride(go, t) - late))) / 2 * ramp(go, t, .1, .16)));
  /* act(part, transforms, {at: offsets, o: opacities, for: ms, after: ms, ease}). `going`: a second page came
     mid-ride, so there is no winding up: every part goes on from where it was. */
  const rides = {
    boat(act, going) {
      // The sail fills first, the bow dips and lifts, the hull drops back on the water.
      act('sail', [REST, ...going ? [] : ['scaleX(.86) skewX(2deg)'], 'scaleX(1.3) skewX(-7deg)', 'scaleX(1.2) skewX(-4deg)', 'scaleX(.93) skewX(2deg)', 'scaleX(1.03)', 'none'], { at: going ? [0, .2, .55, .8, .92, 1] : [0, .1, .3, .6, .82, .93, 1], for: 1000 });
      act('jib', ['none', ...going ? [] : ['scaleX(.88)'], 'scaleX(1.26) skewX(5deg)', 'scaleX(1.16) skewX(3deg)', 'scaleX(.95)', 'none'], { at: going ? [0, .25, .6, .85, 1] : [0, .12, .36, .62, .86, 1], for: 1000 });
      act('hull', [REST, ...going ? [] : [turn(-3.5, .6, .8)], turn(7.5, 0, -.5), turn(5, 0, -.3), turn(-3.6, 0, .9), turn(1.4), REST], { at: going ? [0, .25, .55, .8, .92, 1] : [0, .16, .4, .62, .82, .93, 1], for: 1000 });
      act('flag', ['rotate(16deg)', 'rotate(24deg)', 'rotate(-5deg) scaleX(1.18)', 'rotate(-2deg) scaleX(1.14)', 'rotate(26deg) scaleX(.94)', 'rotate(16deg)'], { at: [0, .1, .36, .66, .88, 1], for: 1000 });
      act('mate', ['none', ...going ? [] : ['rotate(-4deg)'], 'rotate(11deg)', 'rotate(6deg)', 'rotate(-9deg)', 'none'], { at: going ? [0, .3, .6, .86, 1] : [0, .16, .42, .64, .86, 1], for: 1000 });
      act('bow', ['translate(3px,1px) scale(.2)', 'scale(1.15)', 'scale(.95)', 'scale(1.1,.9)', 'translateX(2px) scale(.7,.3)'], { at: [0, .3, .5, .7, 1], o: [0, 1, 1, .9, 0], for: 740, after: going ? 0 : 160 });
      for (let i = 0; i < 3; i++) act('wake.n' + i, ['translateX(-7px) scaleX(.3)', 'translateX(1px) scaleX(.9)', 'translateX(10px) scaleX(1.15)'], { at: [0, .35, 1], o: [0, .95, 0], for: 460, after: 170 + i * 165, ease: 'ease-out' });
    },
    dunes(act, going, go) {
      const o = { for: go.long, after: go.wait, ease: 'linear' };
      const reach = go.far ? 25 : 12, near = walk(go, 0, reach, 44), away = walk(go, .5, reach, 44);
      act('nf', near.hip, o); act('nh', near.hip, o); act('nf .boat-shin', near.knee, o); act('nh .boat-shin', near.knee, o);
      act('ff', away.hip, o); act('fh', away.hip, o); act('ff .boat-shin', away.knee, o); act('fh .boat-shin', away.knee, o);
      // the calf takes two steps to each of the camel's
      const small = walk(go, .2, reach + 3, 0, 2).hip, other = walk(go, .7, reach + 3, 0, 2).hip;
      act('cn', small, o); act('cm', small, o); act('cf', other, o); act('ch', other, o);
      act('trunk', sway(go, 0, (v) => `translateY(${(v * 1.3).toFixed(2)}px) rotate(${(-v * 1.6).toFixed(2)}deg)`), o);
      act('neck', sway(go, .07, (v) => `rotate(${(-v * 7).toFixed(2)}deg)`), o);
      act('cloth', sway(go, .1, (v) => `rotate(${(v * 4).toFixed(2)}deg)`), o);
      act('mate', sway(go, .12, (v) => `translateY(${(-v * .9).toFixed(2)}px) rotate(${(v * 9).toFixed(2)}deg)`), o);
      act('calf', sway(go, .04, (v) => `translateY(${(-v).toFixed(2)}px) rotate(${(v * 2.4).toFixed(2)}deg)`, 2), o);
      for (let i = 0; i < 4; i++) act('dust.n' + i, [`translateX(${-(i % 2) * 13}px) scale(.3)`, `translate(${5 - (i % 2) * 13}px,-1.4px) scale(1)`, `translate(${11 - (i % 2) * 13}px,-2px) scale(1.25)`], { at: [0, .4, 1], o: [0, .85, 0], for: 420, after: 110 + i * 150, ease: 'ease-out' });
    },
    space(act, going) {
      // Crouch on a held breath, then the flame lets go.
      act('hull', [REST, ...going ? [] : ['translate(3.4px,.6px) rotate(-2deg) scaleX(.92)'], 'translate(-2px,-1.6px) rotate(5deg) scaleX(1.07)', 'translate(-1px,-1px) rotate(2deg) scaleX(1.03)', 'translate(1.2px,.5px) rotate(-2deg) scaleX(.98)', REST], { at: going ? [0, .25, .6, .85, 1] : [0, .19, .4, .62, .85, 1], for: 1000 });
      act('flame', ['scale(.68,.86)', ...going ? [] : ['scale(.34,.66)'], 'scale(1.5,1.24)', 'scale(1.2,1)', 'scale(1.38,1.1)', 'scale(.46,.76)', 'scale(.68,.86)'], { at: going ? [0, .15, .32, .5, .84, 1] : [0, .18, .32, .44, .56, .86, 1], for: 1000 });
      act('mate', ['none', ...going ? [] : ['translateX(-.8px)'], 'translateX(1.8px) rotate(9deg)', 'translateX(1px) rotate(4deg)', 'translateX(-1.4px) rotate(-7deg)', 'none'], { at: going ? [0, .3, .6, .86, 1] : [0, .19, .42, .62, .86, 1], for: 1000 });
      [[4, -4], [9, 3], [2, 5], [7, -2], [5, 1]].forEach(([x, up], i) => act('spark.n' + i, ['translateX(-3px) scale(.4) rotate(0deg)', `translate(${x + 5}px,${up / 2}px) scale(1.1) rotate(60deg)`, `translate(${x + 16}px,${up}px) scale(.3) rotate(140deg)`], { at: [0, .35, 1], o: [0, 1, 0], for: 430, after: (going ? 40 : 230) + i * 85, ease: 'ease-out' }));
    },
    city(act, going) {
      // The burner lights, the dome leads, the basket trails and swings past.
      act('burner', ['scale(.3,.1)', 'scale(1.25,1.3)', 'scale(1,.95)', 'scale(1.2,1.25)', 'scale(.3,.1)'], { at: [0, .22, .45, .7, 1], o: [0, 1, 1, 1, 0], for: 520 });
      act('glow', ['none', 'none', 'none', 'none', 'none'], { at: [0, .2, .4, .62, 1], o: [0, 1, .7, .95, 0], for: 720 });
      act('hull', [REST, ...going ? [] : [turn(1.6, 0, .8)], turn(-7, 0, -1.4), turn(-6, 0, -1.7), turn(2.6, 0, -.4), turn(-.8, 0, .5), REST], { at: going ? [0, .3, .56, .8, .92, 1] : [0, .13, .42, .62, .83, .93, 1], for: 1000 });
      act('basket', ['none', ...going ? [] : ['rotate(1deg)'], 'rotate(-11deg)', 'rotate(-6deg)', 'rotate(9deg)', 'rotate(-3deg)', 'none'], { at: going ? [0, .32, .56, .82, .93, 1] : [0, .15, .46, .64, .84, .94, 1], for: 1000 });
      act('dome', ['none', 'scale(1.03,.97)', 'scale(.98,1.03)', 'scale(1.02,.99)', 'none'], { at: [0, .13, .4, .76, 1], for: 1000 });
      act('mate', ['none', 'translateY(.6px)', 'translateY(-.8px) rotate(5deg)', 'rotate(-4deg)', 'none'], { at: [0, .16, .46, .82, 1], for: 1000 });
    },
    train(act, going) {
      // Weight first back on the wheels, then forward past them at the stop.
      act('engine', ['none', 'translateX(1.3px) rotate(.8deg)', 'translate(.7px,-.5px)', 'translateX(.6px)', 'translate(.3px,-.5px)', 'translateX(-1.6px) rotate(-1deg)', 'translateX(.5px)', 'none'], { at: [0, .16, .32, .46, .6, .84, .93, 1], for: 1000 });
      act('mate', ['none', 'translateX(.9px) rotate(9deg)', 'rotate(4deg)', 'translateX(-.9px) rotate(-9deg)', 'none'], { at: [0, .2, .55, .86, 1], for: 1000 });
      for (let i = 0; i < 4; i++) act('chuff.n' + i, ['translateY(3px) scale(.25)', 'translate(4px,-1.6px) scale(.95)', 'translate(15px,-4px) scale(1.5)'], { at: [0, .3, 1], o: [0, .95, 0], for: 560, after: [0, 170, 310, 430][i], ease: 'ease-out' });
    },
  };
  const same = (a, b) => a && a.id === b.id && a.total === b.total;
  const waveTitle = () => L('حركة المشهد', 'Scene motion', 'حركة المشهد');
  const shuffleIcon = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 6h2c5 0 7 12 12 12h4m-3-3 3 3-3 3M3 18h2c2 0 3-1 4.5-3m5-6C16 7 17 6 19 6h2m-3-3 3 3-3 3"/></svg>`;
  function thumbnail(kind) {
    if (kind === 'shuffle') return shuffleIcon;
    const { coast, tower, rider, back = '' } = pieces(kind, '');
    return `<span class="boat-sun"></span>${coast}<svg class="boat-tower" viewBox="0 0 52 34">${tower}</svg><span class="boat-hull">${back}${rider}</span>`;
  }
  function sceneTiles(act, selected) {
    const night = A.V.isDark() ? ' night' : '';
    return `<div class="boat-tiles" role="group" aria-label="${L('المشهد', 'Scene', 'المشهد')}">${options.map(({ id, label }) =>
      `<button type="button" data-act="${act}" data-v="${id}" aria-pressed="${id === selected}">
        <span class="boat-thumb boat-view${night}" data-scene="${id}" aria-hidden="true">${thumbnail(id)}</span>
        <span>${label()}</span>${id === selected ? U.icon('check') : ''}
      </button>`).join('')}</div>`;
  }

  function scene(host, mark, demo = false) {
    const el = document.createElement('div');
    el.className = 'boat-scene boat-view';
    if (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches) el.classList.add('night');
    el.innerHTML = `<div class="boat-art" aria-hidden="true"></div>
    <span class="boat-status" role="status"><b class="boat-count">0</b><b class="boat-done">${U.icon('check')}${L('الورد خلص', 'Portion done', 'اكتمل الورد')}</b></span>`;
    const find = (s) => el.querySelector('.boat-' + s);
    const count = find('count');
    let run, rolling = [];
    let current, next, landing = false, playing = [];
    // in view though the reader's bars went away: a moment on a turn or a count (boat-peek), or always (boat-stay)
    const shown = () => !host.classList.contains('ui-off') || host.matches('.boat-peek, .boat-stay');
    let place = null, ride = null; // where the vehicle rests, and its move under way: {from, at, list, poses, go}
    // The reader redraws the squares when the current page changes. During arrival only,
    // keep the last portion's row over them until the beam settles, even on a page turn.
    const row = document.createElement('span');
    row.className = 'boat-track';
    // Work in the drawing's coordinates (the art alone is mirrored in English).
    // A spread can ring two squares. Prefer the unread one, then the first.
    function position(gliding = false) {
      if (!current || !el.isConnected) return;
      const track = demo || landing ? row : el.parentElement.querySelector('#rd-wprog, .wl-segs');
      const last = track.lastElementChild;
      if (!last) return;
      const done = current.read === current.total;
      const cell = done ? last : track.querySelector('i.c:not(.r,.o)') || track.querySelector('i.c') || last;
      const scene = el.getBoundingClientRect();
      const mirrored = document.documentElement.dir === 'ltr';
      const centre = (rect) => (mirrored ? scene.right - rect.right : rect.left - scene.left) + rect.width / 2;
      const end = last.getBoundingClientRect();
      // Over 60 pages the reader draws a single fill. Follow its leading edge.
      const solid = current.total > 1 && track.childElementCount === 1;
      const target = solid ? centre(end) - end.width / 2 : centre(cell.getBoundingClientRect());
      const x = Math.max(28, Math.min(scene.width - 28, target));
      const moved = place !== x;
      place = x;
      run.style.transform = `translateX(${x}px)`;
      for (const [node, still] of rolling) node.style.transform = still(x);
      // A turn can count the page just before the reader moves its ring.
      if (gliding && moved && ride) aim();
      // Short portions have very wide squares. Keep the landmark near the last one.
      find('landmark').style.transform = `translateX(${solid ? 0 : Math.max(0, centre(end) - 68)}px)`;
      // The far side also has to fit the tower. When swapping sides, let the
      // rider clear the old square before the count appears above it.
      const departing = !done && x > scene.width * .58;
      if (gliding && el.classList.contains('departing') !== departing) animate('status', { opacity: [0, 1] }, 130, 560);
      el.classList.toggle('departing', departing);
      // who reads with me sits beside the count; where the row would reach the vehicle it steps aside (n75 review:
      // on a phone the scene has no room for both in the middle of a portion)
      const status = find('status'), sig = status.querySelector('.boat-signal');
      if (sig) {
        el.classList.remove('sig-tight');
        if (sig.childElementCount) {
          const r = status.getBoundingClientRect(), half = (find('hull').getBoundingClientRect().width || 56) / 2;
          const at = mirrored ? scene.right - x : scene.left + x;
          el.classList.toggle('sig-tight', r.left < at + half + 4 && r.right > at - half - 4);
        }
      }
    }
    const size = new ResizeObserver(() => position());
    size.observe(el);
    size.observe(find('status')); // the reading-company chip came or went
    const stop = () => {
      for (const a of playing) {
        a.onfinish = null;
        a.cancel();
      }
      playing = [];
      ride = null;
      host.removeEventListener('pointerdown', stop, true);
      el.classList.remove('arriving');
      if (!demo) row.remove();
      else row.querySelectorAll('i > span').forEach((gold) => gold.remove());
      landing = false;
      if (next) {
        const data = next;
        next = null;
        paint(data, false);
      }
    };
    // The reader's ui-off and focusing classes pause the loops directly in CSS.
    // Keep the phase when backgrounded, or when the demo scrolls out of view.
    let waves = Exp.val('boat.wave'), visible = true;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    function sync() {
      const active = visible && !document.hidden && !Exp.reduced();
      el.classList.toggle('moving', active && waves);
      if (!active && playing.length) stop();
    }
    const view = new IntersectionObserver((entries) => {
      // Mounting can deliver the detached and the visible state in the same batch.
      visible = entries[entries.length - 1].isIntersecting;
      sync();
    });
    view.observe(el);
    document.addEventListener('visibilitychange', sync);
    reduced.addEventListener('change', sync);
    sync();
    function wave(on) {
      waves = on;
      sync();
    }
    function close() {
      size.disconnect();
      view.disconnect();
      document.removeEventListener('visibilitychange', sync);
      reduced.removeEventListener('change', sync);
      stop();
      el.remove();
    }
    function animate(target, frames, duration, delay = 0, easing = move) {
      const a = (typeof target === 'string' ? find(target) : target).animate(frames, { duration, delay, easing, fill: 'backwards' });
      playing.push(a);
      return a;
    }
    // Where every part is this instant, for the ride that takes over.
    function hold() {
      const poses = new Map();
      if (!ride) return poses;
      for (const a of ride.list) {
        const node = a.effect.target;
        if (poses.has(node)) continue;
        const { transform, opacity } = getComputedStyle(node);
        poses.set(node, { transform, opacity });
      }
      return poses;
    }
    // How far into a stride the walk is (0 = standing).
    const midway = () => {
      if (!ride) return 0;
      const { go, list } = ride, t = Math.max(0, Math.min(1, (list[0].currentTime - go.wait) / go.long));
      return stride(go, t) % 1;
    };
    const there = (poses, or) => {
      const now = poses.get(run)?.transform;
      return now && now !== 'none' ? new DOMMatrixReadOnly(now).m41 : or;
    };
    function set(from, poses, going, first) {
      const kind = el.dataset.scene;
      const [after, time, start] = travel[kind];
      const dx = place - from;
      const add = (target, frames, duration, delay, easing) => ride.list.push(animate(target, frames, duration, delay, easing));
      const wait = going ? 0 : after, long = time + after - wait, y = going ? .5 : start, pace = curve(y);
      // Strides of about 15px, ending on the feet. On the spot: one.
      const far = Math.abs(dx) >= 2, way = far && dx > 0 ? -1 : 1;
      let last = Math.round(first + way * Math.min(3, far ? Math.abs(dx) / 15 : 1));
      if (Math.abs(last - first) < .6) last += way;
      const go = { first, steps: last - first, y, going, far, long, wait };
      ride = { from, at: performance.now(), list: [], poses, go };
      // Counted where it stands: a short surge and back. Otherwise the end is left open: it follows the resting place.
      const path = (still) => !far && kind !== 'dunes'
        ? { transform: [still(from), still(from - 3.5), still(place)], easing: 'ease-in-out' } : [{ transform: still(from), offset: 0 }];
      add(run, path((x) => `translateX(${x}px)`), long, wait, pace);
      for (const [node, still] of rolling) add(node, path(still), long, wait, pace);
      rides[kind]((name, transform, o) => {
        const node = el.querySelector('.boat-run .boat-' + name);
        if (!node) return; // a member without a drawn character has no rider
        const pose = poses.get(node);
        const frames = { transform: pose ? [pose.transform, ...transform.slice(1)] : transform };
        if (o.o) frames.opacity = pose ? [pose.opacity, ...o.o.slice(1)] : o.o;
        if (o.at) frames.offset = o.at;
        if (!o.ease) frames.easing = 'ease-in-out';
        add(node, frames, o.for, o.after || 0, o.ease || 'linear');
      }, going, go);
    }
    function aim() {
      const early = performance.now() - ride.at < 60, { from, go, poses } = ride;
      const now = early ? poses : hold(), start = early ? from : there(now, from), first = early ? go.first : midway();
      const old = new Set(ride.list);
      for (const a of old) a.cancel();
      playing = playing.filter((a) => !old.has(a));
      set(start, now, go.going || !early, first);
      settle();
    }
    // A tap, hiding the app or another count cancels the old run.
    function settle() {
      const batch = playing = [...playing];
      Promise.all(batch.map((a) => a.finished)).then(() => { if (playing === batch) stop(); }, () => {});
    }
    function glide(from, poses, first, done, cells) {
      host.addEventListener('pointerdown', stop, true);
      set(from, poses, poses.size > 0, first);
      if (find('far')) animate('far', { transform: ['none', 'translateX(-9px)', 'none'] }, 800, 40, 'ease-in-out');
      if (find('near')) animate('near', { transform: ['none', 'translateX(13px)', 'none'] }, 820, 20, 'ease-in-out');
      if (!done) {
        animate(count, { transform: ['scale(.91)', 'scale(1.09)', 'scale(1)'] }, 350, 130);
        return;
      }

      const light = animate('light', { opacity: [0, 1] }, 170, 610);
      light.onfinish = () => {
        if (!demo && !document.hidden && shown() && !A.R.isQuiet()) U.buzz('soft');
      };
      animate('lamp', { transform: ['scale(.4)', 'scale(1.45)', 'scale(1)'] }, 600, 620);
      animate('beam', { transform: ['rotate(22deg) scaleX(.12)', 'rotate(5deg) scaleX(1.35)', 'rotate(-6deg) scaleX(1.08)', 'none'] }, 1200, 630, 'ease-in-out');
      animate('flock', { transform: ['none', 'translate(-45px,-4px)', 'translate(-90px,2px)', 'translate(-135px,-1px)'], opacity: [1, 1, .9, 0] }, 1280, 650, 'linear');
      animate('count', { transform: ['none', 'scale(.7)'], opacity: [1, 0] }, 150, 680);
      animate('done', { transform: ['scale(.5)', 'scale(1)'], opacity: [0, 1] }, 420, 840, pop);
      el.querySelectorAll('.boat-gleam').forEach((star, i) => {
        animate(star, { transform: ['scale(0) rotate(-40deg)', 'scale(1.25)', 'scale(.84)', 'scale(1)'], opacity: [0, 1, .85, 1] }, 640, 1040 + i * 80);
      });
      // From the lighthouse toward the starting point. Group pairs only on very long
      // portions, keeping the whole moment under 2.5 s (over 60 pages = one solid bar).
      cells.forEach((gold, i) => {
        animate(gold, { opacity: [1, 0] }, 160, 690 + Math.floor(i / (cells.length > 40 ? 2 : 1)) * 40);
      });
    }
    function paint(data, counted) {
      if (landing && !counted) {
        next = data;
        return;
      }
      const kind = data.preview || pick(data.id);
      if (same(current, data) && current.read === data.read && el.dataset.scene === kind) {
        if (current.html !== data.html) {
          const was = place, idle = !ride;
          current = data;
          position(playing.length > 0);
          // A page counted by its time and turned later: the ring moves with no new count, and the vehicle travels
          // with it (back too). A move under way is aimed again by position().
          if (idle && was != null && Math.abs(place - was) >= 2 && !document.hidden && shown() && !Exp.reduced()) {
            host.addEventListener('pointerdown', stop, true);
            set(was, new Map(), false, 0);
            settle();
          }
        }
        return;
      }
      const poses = counted ? hold() : new Map();
      const from = there(poses, place), first = poses.size ? midway() : 0;
      if (playing.length) stop();
      if (kind !== el.dataset.scene) {
        el.dataset.scene = kind;
        find('art').innerHTML = artwork(kind, mark);
        run = find('run');
        rolling = [...el.querySelectorAll('.boat-run .boat-wheel')].map((w) => [w, (x) => rolled.wheel(x, w.classList.contains('sm') ? 3.4 : 4.8)]);
        if (rolling.length) rolling.push([find('rod'), rolled.rod]);
        place = null;
        A.Lot.mount(el);
      }
      const prev = current;
      current = data;
      const { read, total, html } = data;
      const done = read === total;
      const advance = counted && same(prev, data) && read > prev.read && !document.hidden && shown();
      const motion = advance && !Exp.reduced();
      let cells;
      if (demo || (done && motion)) {
        row.innerHTML = html;
        if (done && motion) {
          // Assemble the arrival before starting any animation. Interleaved DOM
          // writes and animate() calls force repeated style work on longer rows.
          cells = [...row.children].reverse().map((cell) => cell.appendChild(document.createElement('span')));
          landing = true;
          el.classList.add('arriving');
        }
        el.appendChild(row);
      }
      el.classList.toggle('lit', done);
      count.setAttribute('aria-hidden', String(done));
      find('done').setAttribute('aria-hidden', String(!done));
      if (!done || !motion) count.firstChild.data = L.of(read, total);
      position(motion);
      if (motion) {
        glide(from ?? place, poses, first, done, cells);
        settle();
      }
    }
    return { el, paint, wave, close, busy: () => playing.length > 0 };
  }

  A.ExpBoat = {
    mode(land) {
      if (window.innerWidth < 350 || !Exp.on('boat')) return null;
      if (!land) return 'upright';
      const mode = Exp.val('boat.land');
      return mode === 'off' ? null : mode;
    },
    // clear(): sideways, nothing to read lies where the drawing comes out
    mount(rd, mode, clear = () => true) {
      const { el, paint, wave, close, busy } = scene(rd, D.mark(S.me));
      rd.classList.add('boating');
      const land = mode !== 'upright';
      const auto = mode === 'auto';
      rd.classList.toggle('boat-stay', mode === 'stay');
      const bar = rd.querySelector(land ? '#rd-wline' : '.rd-top');
      bar.appendChild(el);
      // Inside the painted strip only. No extra overlay on a tucked scene or on text.
      const signal = document.createElement('span');
      signal.className = 'boat-signal';
      signal.setAttribute('role', 'status');
      // beside the scene's count, so it follows it away from the vehicle (`.departing`) and never covers either
      (el.querySelector('.boat-status') || el).appendChild(signal);
      let flight;
      // a small chip: the friend's character and name (+ how many more); the sentence is for screen readers
      function show(uid, pass, extra = 0) {
        const nm = D.name(uid), more = extra ? ' +' + L.num(extra) : '';
        const said = pass ? L('عدّيت ' + nm, 'You passed ' + nm, 'تجاوزت ' + nm) : L('معاك دلوقتي ' + nm + more, 'Reading with ' + nm + more, 'معك الآن ' + nm + more);
        signal.className = 'boat-signal' + (pass ? ' passing' : '') + (Exp.reduced() ? ' still' : '');
        signal.setAttribute('aria-label', said);
        signal.innerHTML = `<span class="sig-tail" aria-hidden="true"><i></i><i></i><i></i></span><span class="sig-star" aria-hidden="true">${pass ? '✦' : U.esc(D.mark(uid) || '●')}</span><span aria-hidden="true">${pass
          ? L('عدّيت', 'Passed', 'تجاوزت') + ' <bdi>' + U.esc(nm) + '</bdi>'
          : '<bdi>' + U.esc(nm) + '</bdi>' + (extra ? ' <bdi dir="ltr">+' + L.num(extra) + '</bdi>' : '')}</span>`;
      }
      /* With the bars away (a tap for a clean page) the scene and its chip go with them, so news of a friend shows a
         moment over the page instead (owner, n76: «تظهر لحظة حتى لو الشريط مخفي»): a copy of the chip at the top, gone
         after the same 2.5 s as «عدّيت»; only for something new (a friend who just came, a pass), never on opening. */
      let flash, flashT, seen = null;
      function blink() {
        if (!rd.classList.contains('ui-off') || !signal.childElementCount) return;
        if (!flash) {
          flash = document.createElement('div');
          flash.className = 'boat-flash';
          flash.setAttribute('aria-hidden', 'true'); // the chip in the scene already says it to screen readers
          rd.appendChild(flash);
        }
        flash.replaceChildren(signal.cloneNode(true));
        flash.firstChild.removeAttribute('role');
        flash.classList.remove('on');
        void flash.offsetWidth;
        flash.classList.add('on');
        clearTimeout(flashT);
        flashT = setTimeout(() => flash && flash.classList.remove('on'), 2550);
      }
      function buddy() {
        if (flight) return;
        const id = A.R.current()?.bookId;
        const peers = id && !D.isPrivate(id) ? D.readingNow(id).filter(p => p.uid !== S.me && S.members.has(p.uid)) : [];
        if (peers.length) show(peers[0].uid, false, peers.length - 1);
        else signal.replaceChildren();
        const ids = peers.map(p => p.uid);
        if (seen && ids.some(u => !seen.includes(u))) blink(); // someone came while I read
        seen = ids;
      }
      window.addEventListener('naqra:peers', buddy);
      buddy();
      // The rails can stay open throughout a whole page. Show the drawing on
      // opening, on a fresh count and when the rails return, then leave just
      // the stations clear of the first line. Only auto needs a timer. With the
      // rails away only the stations stay; the reader's boat-peek brings it out.
      let timer, observer, last;
      let ready = !auto || !!rd.querySelector(`.pg[data-p="${A.R.current().page}"] canvas`);
      let hidden = rd.classList.contains('ui-off'), calm = false;
      function reveal() {
        clearTimeout(timer);
        bar.classList.toggle('tucked', auto && hidden);
        if (ready && !hidden) timer = setTimeout(() => bar.classList.add('tucked'), 4000);
      }
      if (land) bar.removeAttribute('aria-hidden');
      if (auto) {
        observer = new MutationObserver(() => {
          if (rd.classList.contains('ui-off') === hidden) return;
          hidden = !hidden;
          if (calm && !hidden) bar.classList.add('tucked');
          else reveal();
          calm = false;
        });
        observer.observe(rd, { attributes: true, attributeFilter: ['class'] });
      }
      const unsubscribe = Exp.onChange(({ id, value }) => {
        if (id === 'boat.wave') wave(value);
        if (id === 'boat.scene' && last) {
          if (auto) reveal();
          paint(last, false);
        }
      });
      return {
        mode,
        busy,
        pass(uid) {
          clearTimeout(flight);
          show(uid, true);
          blink();
          flight = setTimeout(() => { flight = null; buddy(); }, 2550);
        },
        // the rails are about to return over words: only the stations with them
        stayIn() {
          calm = auto;
        },
        pageReady() {
          if (ready) return;
          ready = true;
          if (clear()) reveal();
          else bar.classList.add('tucked');
        },
        paint(data, counted) {
          if (auto && !last && !clear()) bar.classList.add('tucked');
          else if (auto && (!last || ((counted || !same(last, data)) && clear()))) reveal();
          last = data;
          paint(data, counted);
        },
        close() {
          if (land) {
            clearTimeout(timer);
            observer?.disconnect();
            bar.classList.remove('tucked');
            bar.setAttribute('aria-hidden', 'true');
          }
          window.removeEventListener('naqra:peers', buddy);
          clearTimeout(flight);
          clearTimeout(flashT);
          flash?.remove();
          unsubscribe();
          close();
          rd.classList.remove('boating', 'boat-stay', 'boat-peek');
        },
      };
    },
  };
  Exp.onChange(({ id }) => {
    if ((id === 'boat' || id === 'boat.land') && A.R.isOpen()) A.R.onData();
  });

  Exp.register({
    id: 'boat', card: 'reading', order: 20, kind: 'switch', icon: 'flag',
    // r16 (owner, 2026-12-24): not «المركب»: the scenes are a camel, a rocket, a train… too
    title: () => L('رحلة الورد', 'Portion journey', 'رحلة الورد'),
    def: true,
    line: () => L('بتتقدّم مع كل صفحة', 'Moves on with every page', 'تتقدّم مع كل صفحة'),
    sub: () => L('مشاهد الورد', 'Portion scenes', 'مشاهد الورد'),
    thumbKey: () => Exp.val('boat.scene'),
    thumb(fx) {
      const kind = pick('w' + fx.portion.n);
      return `<span class="boat-thumb boat-view${A.V.isDark() ? ' night' : ''}" data-scene="${kind}">${thumbnail(kind)}</span>`;
    },
    subs: [
      { id: 'scene', kind: 'pick', title: () => L('المشهد', 'Scene', 'المشهد'), options, renderPick: sceneTiles },
      { id: 'wave', kind: 'switch', title: waveTitle },
      { id: 'pass', kind: 'switch', title: () => L('فرحة لما تعدّي صاحبك', 'Celebrate passing a friend', 'احتفال بتجاوز صديق') },
      { id: 'land', kind: 'pick', title: () => L('بالعرض', 'Sideways', 'أفقيًا'), def: 'auto',
        options: [
          { id: 'stay', label: () => L('يفضل ظاهر', 'Stay visible', 'يبقى ظاهرًا') },
          { id: 'auto', label: () => L('يستخبى بعد شوية', 'Auto-hide', 'يختفي بعد قليل') },
          { id: 'off', label: () => L('مايظهرش', 'Off', 'لا يظهر') },
        ] },
    ],
    help: () => L('الرسمة بتتقدّم مع كل صفحة. هتشوف مين بيقرأ معاك نفس كتاب الحلقة.', 'The scene advances with each page and shows who is reading the same circle book.', 'يتقدم المشهد مع كل صفحة ويعرض من يقرأ كتاب الحلقة معك.'),
    demo: {
      inlineReplay: true,
      render(fx, variant, host, ctx) {
        const { el, paint, wave, close } = scene(host, fx.me.e, true);
        const { pages, n } = fx.portion;
        const choice = Exp.val('boat.scene');
        const shuffle = choice === 'shuffle';
        const sheet = host.closest('.exp-demo');
        const title = options.find((o) => o.id === choice).label();
        sheet.querySelector('.exp-t').textContent = title;
        const tag = sheet.querySelector('.exp-tag');
        sheet.setAttribute('aria-label', tag ? title + ' ' + tag.textContent : title);
        host.innerHTML = `<div class="boat-controls">
          <button type="button" class="boat-wave" aria-label="${waveTitle()}" aria-pressed="${Exp.val('boat.wave')}">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M5 4h5v16H5zm9 0h5v16h-5z"/></svg>${U.icon('play')}
          </button>
          ${shuffle ? `<button type="button" class="boat-cycle" aria-label="${L('المشهد اللي بعده', 'Next scene', 'المشهد التالي')}">${shuffleIcon}</button>` : ''}
          <button type="button" class="boat-step" autofocus>${L('صفحة كمان', 'Next page', 'صفحة أخرى')}${U.icon('fwd', 'flip')}</button>
          <button type="button" data-exp-again aria-label="${L('عيدها', 'Replay', 'أعِدها')}">${U.icon('refresh')}</button>
        </div>`;
        host.prepend(el);
        const step = host.querySelector('.boat-step');
        const toggle = host.querySelector('.boat-wave');
        let read = 0, index = 0;
        const draw = () => {
          const html = Array.from({ length: pages }, (_, i) => `<i class="${i < read ? 'r' : i === read ? 'c' : ''}${(i + 1) % 3 ? '' : ' se'}"></i>`).join('');
          const preview = shuffle ? choices[index].id : choice;
          paint({ id: n, read, total: pages, html, preview }, read > 0);
          step.disabled = read >= pages;
        };
        draw();
        // One pass only. Touching a control takes over from automatic playback.
        let timer;
        const next = () => { index = (index + 1) % choices.length; draw(); };
        function tour(left = choices.length - 1) {
          if (!left || toggle.getAttribute('aria-pressed') === 'false' || Exp.reduced()) return;
          timer = setTimeout(() => {
            if (!el.classList.contains('moving') || el.classList.contains('arriving')) return;
            next();
            tour(left - 1);
          }, 1800);
        }
        toggle.onclick = () => {
          clearTimeout(timer);
          const on = toggle.getAttribute('aria-pressed') !== 'true';
          toggle.setAttribute('aria-pressed', String(on));
          wave(on); // preview only
          if (on && shuffle) tour();
        };
        step.onclick = () => { clearTimeout(timer); if (read < pages) { read++; draw(); } };
        if (shuffle) {
          host.querySelector('.boat-cycle').onclick = () => { clearTimeout(timer); next(); };
          tour();
        }
        ctx.onStop(() => { clearTimeout(timer); close(); });
      },
    },
  });
})();
