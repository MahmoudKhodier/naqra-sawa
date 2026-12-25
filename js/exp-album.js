/* «ألبوم الشخصيات». Play owns the thresholds and charsSeen. The demo,
   a real unlock, replay and browsing share the same art, shelf and motion. */
(function () {
  'use strict';
  const A = window.A;
  const { Play: P, Exp, V, S, U, L, D, Lot } = A;
  const Album = (A.Album = {});
  const { esc, icon } = U;
  const enabled = () => !!S.me && Exp.on('album');
  const title = () => L('ألبوم الشخصيات', 'Character album', 'ألبوم الشخصيات');
  Album.replayCue = () => enabled() && {
    label: L('عيد حركة شخصيتك', 'Replay your character’s reveal', 'أعِد عرض شخصيتك'),
    badge: `<i class="al-replay" aria-hidden="true"><svg viewBox="0 0 24 24">
      <path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" d="M3 3v5h5M3.5 8a9.3 9.3 0 1 1-.5 7"/>
      <path fill="currentColor" d="M10 7.6v8.8l7-4.4Z"/></svg></i>`,
  };
  // * marks feminine nouns. The underlying ladder and its order belong to Play.
  const worlds = {
    sea: [
      ['البحر', 'Sea'],
      {
        '🐙': ['الأخطبوط', 'Octopus'],
        '🐢': ['السلحفاة*', 'Turtle'],
        '🐬': ['الدولفين', 'Dolphin', 'الدلفين'],
        '🦀': ['الكابوريا*', 'Crab', 'السلطعون'],
        '🐳': ['الحوت', 'Whale'],
        '🐊': ['التمساح', 'Crocodile'],
        '🦈': ['القرش', 'Shark'],
        '🦦': ['القضاعة*', 'Otter'],
      },
    ],
    grove: [
      ['الغابة', 'Forest'],
      {
        '🐸': ['الضفدع', 'Frog'],
        '🦊': ['التعلب', 'Fox', 'الثعلب'],
        '🐼': ['الباندا', 'Panda'],
        '🐻': ['الدب', 'Bear'],
        '🐇': ['الأرنب', 'Rabbit'],
        '🐮': ['البقرة*', 'Cow'],
        '🐝': ['النحلة*', 'Bee'],
        '🐞': ['الدعسوقة*', 'Ladybird'],
        '🐌': ['الحلزون', 'Snail'],
        '🦋': ['الفراشة*', 'Butterfly'],
        '🦝': ['الراكون', 'Raccoon'],
        '🐿️': ['السنجاب', 'Squirrel'],
        '🍄': ['المشروم', 'Mushroom', 'الفطر'],
        '🦔': ['القنفد', 'Hedgehog', 'القنفذ'],
        '🐒': ['القرد', 'Monkey'],
        '🐅': ['النمر', 'Tiger'],
        '🦍': ['الغوريلا*', 'Gorilla'],
        '🦥': ['الكسلان', 'Sloth'],
      },
    ],
    sky: [
      ['السما', 'Sky', 'السماء'],
      {
        '🦅': ['النسر', 'Eagle'],
        '🐣': ['الكتكوت', 'Hatchling', 'الفرخ'],
        '🐤': ['الكتكوت الصغير', 'Chick', 'الصوص'],
        '🌈': ['قوس قزح', 'Rainbow'],
        '🦚': ['الطاووس', 'Peacock'],
        '🦩': ['الفلامنجو', 'Flamingo', 'النحام'],
      },
    ],
    dunes: [
      ['الصحرا', 'Desert', 'الصحراء'],
      {
        '🦘': ['الكنغر', 'Kangaroo'],
        '🦁': ['الأسد', 'Lion'],
        '🌵': ['الصبّار', 'Cactus'],
        '🦖': ['الديناصور', 'Dinosaur'],
      },
    ],
    space: [
      ['الفضا', 'Space', 'الفضاء'],
      {
        '👻': ['الشبح', 'Ghost'],
        '👽': ['الفضائي', 'Alien'],
        '🤖': ['الروبوت', 'Robot'],
        '🦇': ['الخفاش', 'Bat'],
        '🦉': ['البومة*', 'Owl'],
        '🚀': ['الصاروخ', 'Rocket'],
        '🛸': ['الطبق الطاير', 'UFO', 'الطبق الطائر'],
        '🪐': ['زحل', 'Saturn'],
      },
    ],
    home: [
      ['البيت', 'Home'],
      {
        '🍕': ['البيتزا*', 'Pizza'],
        '🐱': ['القطة*', 'Cat'],
        '🐕': ['الكلب', 'Dog'],
        '🍩': ['الدونات', 'Doughnut'],
        '🤓': ['الشاطر', 'Bookworm', 'المجتهد'],
        '🍉': ['البطيخة*', 'Watermelon'],
        '📚': ['الكتب*', 'Books'],
        '🎓': ['طاقية التخرّج*', 'Graduation cap', 'قبعة التخرّج*'],
      },
    ],
    snow: [
      ['التلج', 'Snow', 'الثلج'],
      {
        '⛄': ['رجل التلج', 'Snowman', 'رجل الثلج'],
        '🐧': ['البطريق', 'Penguin'],
        '🐺': ['الديب', 'Wolf', 'الذئب'],
        '🍦': ['الآيس كريم', 'Ice cream', 'المثلجات*'],
      },
    ],
    magic: [
      ['السحر', 'Magic'],
      {
        '🦄': ['اليونيكورن', 'Unicorn', 'وحيد القرن'],
        '🐉': ['التنين', 'Dragon'],
        '👑': ['التاج', 'Crown'],
        '🐦‍🔥': ['العنقاء*', 'Phoenix'],
        '💎': ['الماسة*', 'Diamond'],
        '🔮': ['البلّورة*', 'Crystal ball'],
        '🧠': ['المخ', 'Brain', 'الدماغ'],
      },
    ],
  };
  const special = {
    '👻': 'ghost', '🦋': 'butterfly', '🐣': 'hatchling', '🐤': 'chick', '🐉': 'dragon',
    '🚀': 'rocket', '🛸': 'ufo', '🐱': 'cat', '🍄': 'mushroom', '🐧': 'penguin', '🤖': 'robot',
  };
  const legendary = { '👑': 'crown', '🐦‍🔥': 'phoenix', '💎': 'diamond', '🔮': 'orb', '🎓': 'cap', '🧠': 'brain' };
  const legend = () => L('أسطوري', 'Legendary', 'أسطوري');
  const chars = P.CHARS.map(([e, at], i) => {
    const world = Object.keys(worlds).find((k) => worlds[k][1][e]) || 'magic';
    const label = () => L(...(worlds[world][1][e] || [e, e]));
    return { e, at, i, world, kind: legendary[e] || special[e] || world, gold: !!legendary[e],
      name: () => label().replace('*', ''), feminine: () => label().endsWith('*') };
  });
  const num = (n) => L.num(n, { useGrouping: false });
  const short = (n) => L(`${num(n)} ص`, `${n}p`);
  // A previously worn mark stays available in Settings even if pages are corrected down.
  const isOpen = (c, pages, current) => c.at <= pages || c.e === current;
  const mark = () => D.mark(S.me);
  const of = (pages, current = mark()) => L.of(chars.filter((c) => isOpen(c, pages, current)).length, chars.length);
  const next = (pages, current) => chars.find((c) => !isOpen(c, pages, current));
  const remaining = (left) => L(`فاضل ${L.count(left, 'page')}`, `${L.count(left, 'page')} left`, `بقي ${L.count(left, 'page', 'nom')}`);
  const circle = () => V.circleKey('album');
  Album.next = () => {
    if (!enabled()) return null;
    const pages = P.appPages(),
      c = next(pages, mark());
    if (!c) return null;
    const start = chars.filter((x) => x.at <= pages).pop().at;
    return { name: c.name(), left: c.at - pages, pct: (pages - start) / (c.at - start) };
  };

  function entry() {
    if (!enabled()) return '';
    const pages = P.appPages(),
      c = next(pages, mark());
    const name = c && `⁨${esc(c.name())}⁩`;
    const hint = c
      ? L(`${remaining(c.at - pages)} لـ${name}`, `${L.count(c.at - pages, 'page')} to ${name}`, `${remaining(c.at - pages)} على ${name}`)
      : L('الألبوم كمل!', 'Album complete!', 'اكتمل الألبوم!');
    const faces = chars.filter((x) => x.at <= pages).slice(-3);
    return `<button type="button" class="hrow al-entry al-profile" data-act="album-open">
      <span class="al-stack" aria-hidden="true">${faces.map((x) => `<i>${x.e}</i>`).join('')}</span>
      <span><b>${title()}</b><small>${hint}</small></span><strong>${of(pages)}</strong>${icon('fwd', 'flip-rtl')}</button>`;
  }
  // right under my head card and its tiles (owner, 2026-12-24: not on «اليوم»)
  V.addSection('me', { order: 5, render: (ctx) => (ctx && ctx.mine ? entry() : '') });

  function tile(c, pages, chosen, current) {
    const open = isOpen(c, pages, current);
    const label = [c.name(), c.gold && legend(), !open && L.count(c.at, 'page')].filter(Boolean).join(' · ');
    // Keep players out of the shelf. Use the picker's Noto still for the joined glyph.
    const poster = c.kind === 'phoenix' ? '<i class="al-ph">🔥</i>' : c.e;
    return `<button type="button" class="al-tile${open ? '' : ' al-lock'}${c.gold ? ' al-gold' : ''}" data-tile="${c.i}" aria-pressed="${c === chosen}" aria-label="${esc(label)}">
      <span class="al-frame"><i class="al-poster">${poster}</i>${c.gold ? '<i class="al-jewel" aria-hidden="true">✦</i>' : ''}${!open ? `<i class="al-key">${icon('lock')}</i>` : current === c.e ? `<i class="al-key al-me">${icon('check')}</i>` : ''}</span>
      ${c.at ? `<small>${short(c.at)}</small>` : ''}</button>`;
  }
  function hero(c, pages, reveal, current) {
    const locked = !isOpen(c, pages, current),
      nx = next(pages, current);
    const nm = `⁨${esc(c.name())}⁩`;
    const gain = c.feminine() ? 'بقت عندك' : 'بقى عندك';
    const heading = reveal === 'unlock' ? L(`${nm} ${gain}`, `${nm} is yours!`, `حصلت على ${nm}`) : nm;
    const intro = reveal === 'replay' ? L('إعادة العرض', 'Replay', 'إعادة العرض') : L('شخصية جديدة', 'New character', 'شخصية جديدة');
    const hint = locked
      ? L(`عند ${L.count(c.at, 'page')}`, `At ${L.count(c.at, 'page')}`)
      : nx
        ? L(`⁨${nx.name()}⁩ عند ${num(nx.at)}`, `⁨${nx.name()}⁩ at ${nx.at}`)
        : L('الألبوم كمل!', 'Album complete!', 'اكتمل الألبوم!');
    const status = locked ? remaining(c.at - pages)
      : c.e === current ? L('شخصيتك', 'Your character', 'شخصيتك')
      : L(c.feminine() ? 'اتفتحت' : 'اتفتح', 'Unlocked', 'مُتاح');
    // Whole words keep joined Arabic letters intact.
    const words = heading
      .split(/ (?=(?:[^⁩]*⁨[^⁩]*⁩)*[^⁩]*$)/)
      .map((w, i) => `<span style="--word:${i * 68}ms">${w}</span>`)
      .join(' ');
    return `<div class="al-hero${locked ? ' al-locked' : ''}${c.gold ? ' al-gold' : ''}" data-world="${c.world}" data-kind="${c.kind}">
      ${A.AlbumArt(c, locked)}
      ${locked ? '' : `<button type="button" class="al-again" data-al-again aria-label="${L('عيد الحركة', 'Replay', 'أعد الحركة')}">${icon('refresh')}</button>`}
      ${c.gold ? `<b class="al-legend">${icon('sparkle')}${legend()}</b>` : ''}
      <div class="al-caption" aria-live="polite">
        <div><h2>${words}</h2><b class="al-state">${icon(locked ? 'lock' : 'check')}${status}</b>
          ${reveal ? `<strong class="al-before">${icon('sparkle')}${intro}</strong>` : ''}</div>
        <div class="al-track"><i style="transform:scaleX(${locked ? pages / c.at : 1})"></i></div>
        <div class="al-hints"><b>${L.count(pages, 'page')}</b><span>${hint}</span></div>
      </div></div>`;
  }

  // Time the haptic and the light to the impact on the prop. All times in ms.
  const peaks = { grove: 830, sky: 770, dunes: 885, space: 890, home: 740, snow: 800, magic: 980,
    ghost: 845, butterfly: 1060, dragon: 815, rocket: 850, ufo: 1010, cat: 900,
    mushroom: 790, penguin: 880, robot: 940, phoenix: 1740, crown: 1420, diamond: 1300, orb: 1560, cap: 1590, brain: 1540 };

  // Play's fixed Noto poses can be shared by the tile, flying copy and
  // hero. A sheet owns the cache. The player can go once its SVG is captured.
  function still(root, c) {
    const owner = root.parentElement;
    const poses = owner._albumPoses || (owner._albumPoses = new Map());
    if (!poses.has(c)) {
      const host = document.createElement('i');
      poses.set(c, Lot.play(host, Lot.code(c.e), {
        detached: true, keep: true, loop: false, autoplay: false, frame: P.stillOf(c.e) || 'rest',
      }).then((a) => {
        if (!a) {
          poses.delete(c);
          return null;
        }
        const svg = host.querySelector('svg');
        svg?.remove();
        a.destroy();
        return svg;
      }));
    }
    return poses.get(c);
  }

  // Start with a whole Noto pose. Once the character lands it can perform
  // its expression without fighting the choreography or disappearing mid-air.
  function motion(root, c, reveal, reduced) {
    const scene = root.querySelector('.al-scene'),
      face = scene.querySelector('.lot');
    const peak = peaks[c.kind] || 770;
    const first = P.stillOf(c.e);
    let active = reveal && !reduced,
      alive = true,
      visible = true,
      anim,
      performed = false,
      started = !active,
      ended = reduced || (c.gold && c.kind !== 'brain') || !!first;
    const timers = [];
    const later = (fn, delay) => timers.push(setTimeout(fn, delay));
    const poster = () => anim && anim.goToAndStop(first || anim._rest || 0, true);
    function sync() {
      const show = visible && !document.hidden && !A.R.isOpen();
      scene.classList.toggle('al-paused', !show);
      if (!anim || ended) return;
      if (!show || !started) return anim.pause();
      // Some whole poses are the closing frame (e.g. the octopus).
      // Rewind once, never on a visibility resume.
      if (!performed && anim.totalFrames - anim._rest <= anim.frameRate / 4) anim.goToAndPlay(0, true);
      else anim.play();
      performed = true;
    }
    const io = new IntersectionObserver(([entry]) => {
      if (!alive) return;
      visible = entry.isIntersecting;
      sync();
    });
    io.observe(scene);
    document.addEventListener('visibilitychange', sync);
    let preparing;
    const prepare = () => (preparing ||= loadPose());
    async function loadPose() {
      const copy = async (x, targets) => {
        const svg = await still(root, x);
        if (!alive || !svg) return;
        for (const el of targets) el.replaceChildren(svg.cloneNode(true));
      };
      const birds = [...root.querySelectorAll('.al-ph')].filter((el) => !el.firstElementChild);
      const ph = chars.find((x) => x.kind === 'phoenix');
      if (c === ph && face) birds.push(face);
      const bird = birds.length && copy(ph, birds);
      if (c === ph) return bird;
      if (!face) return;
      if (ended) return copy(c, [face]);
      const a = await Lot.play(face, Lot.code(c.e), { keep: true, loop: false, autoplay: false, frame: 'rest', fallback: c.e });
      if (!a) return;
      if (!alive) return a.destroy();
      anim = a;
      if (ended) return;
      a.setSubframe(false);
      a.addEventListener('complete', () => {
        ended = true;
        poster();
      });
      sync();
    }
    let print, arm;
    const skip = (e) => {
      if (!active) return;
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      active = false;
      cancelAnimationFrame(arm);
      timers.forEach(clearTimeout);
      root.classList.remove('al-playing', 'al-cued');
      if (print) print.remove();
      if (e) {
        ended = true;
        prepare();
        poster();
      } else if (alive) {
        started = true;
        sync();
      }
    };
    if (active) {
      const selected = root.querySelector('[aria-pressed="true"].al-tile .al-frame');
      const a = scene.getBoundingClientRect(),
        b = selected.getBoundingClientRect(),
        r = root.getBoundingClientRect();
      const x = a.left + a.width / 2 - b.left - b.width / 2,
        y = a.top + a.height * 0.55 - b.top - b.height / 2;
      print = document.createElement('i');
      print.className = 'al-printlet';
      print.setAttribute('aria-hidden', 'true');
      if (c.kind === 'phoenix') print.innerHTML = '<i class="al-ph">🔥</i>';
      else print.textContent = c.e;
      print.style.cssText = `left:${b.left - r.left + b.width / 2}px; top:${b.top - r.top + b.height / 2}px; --from-x:${x}px; --from-y:${y}px; --bend:${x / 2 + (L.isAr() ? -57 : 57)}px`;
      root.appendChild(print);
      root.style.setProperty('--peak', peak + 'ms');
      root.classList.add('al-playing', 'al-cued');
      // Paint the closed container and prepare the compositor before the
      // clock starts. A cold/offline fetch can't hold the reveal hostage.
      const ready = new Promise((resolve) => {
        arm = requestAnimationFrame(() => later(() => resolve(prepare()), 0));
      });
      Promise.race([ready, new Promise((resolve) => later(resolve, 350))]).then(() => {
        if (!active) return;
        arm = requestAnimationFrame(() => {
          arm = requestAnimationFrame(() => {
            root.classList.remove('al-cued');
            later(() => {
              if (visible && !document.hidden && !A.R.isOpen()) U.buzz(c.gold ? 'big' : 'soft');
            }, peak);
            later(() => skip(), c.gold ? 3390 : 2410);
          });
        });
      });
    } else prepare();
    const target = root.closest('.exp-album') || root;
    target.addEventListener('click', skip, true);
    return () => {
      alive = false;
      skip();
      target.removeEventListener('click', skip, true);
      document.removeEventListener('visibilitychange', sync);
      io.disconnect();
      if (anim) anim.destroy();
    };
  }

  function draw(root, c, pages, reveal, reduced) {
    const curr = mark();
    root.className = `al-book${reduced ? ' al-still' : ''}${c.gold ? ' al-grand' : ''}`;
    root.innerHTML = `<div class="al-show">${hero(c, pages, reveal, curr)}</div>
      <div class="al-rack"><div class="al-grid">${chars.map((x) => tile(x, pages, c, curr)).join('')}</div></div>`;
    const rack = root.querySelector('.al-rack'),
      choice = rack.querySelector('[aria-pressed="true"]');
    {
      // Whole rows (two at least) and a cut one after them, so it shows there is more to scroll to (owner, 2026-12-24).
      const tiles = [...rack.querySelectorAll('.al-tile')], y0 = tiles[0].offsetTop;
      const tops = [...new Set(tiles.map((t) => t.offsetTop - y0))], mine = tops.indexOf(choice.offsetTop - y0);
      const from = Math.max(0, mine - 1), upto = (n) => (tops[from + n] ?? rack.scrollHeight - y0) - tops[from];
      if (!rack.closest('.al-demo') && matchMedia('(max-width:699px) and (orientation:portrait)').matches && tops.length > 2) {
        let n = 2;
        while (from + n + 1 < tops.length && upto(n + 1) + 24 <= rack.clientHeight) n++;
        rack.style.height = upto(n) + 11 + 24 + 'px';
      }
      rack.scrollTop = tops[from];
    }
    return motion(root, c, reveal, reduced);
  }

  /* The one album (owner, 2026-12-24: the same from everywhere): «أنا», «غيّر علامتك», the Settings card and the
     introduction all open this sheet, on my own characters. One not opened yet is a shut shell, never its animation.
     `forced`: opened by hand, so it shows with the switch off too. */
  let current;
  function open(character, reveal, forced) {
    if ((!forced && !enabled()) || (reveal === 'unlock' && V.sheets.length) || (current && !current.closed) || A.R.isOpen()) return;
    const key = circle();
    const live = () => (forced || enabled()) && key === circle();
    let pages = P.appPages(),
      picked = character || chars.filter((c) => c.at && c.at <= pages).pop() || next(pages, mark());
    let stop,
      activeMark = mark();
    const api = V.sheet({
      title: `${title()}<span class="al-count">${of(pages)}</span>`,
      cls: 'exp-album',
      html: `<div class="al-book"></div><div class="row-btns foot pin"><button type="button" class="btn" data-al-use></button></div>`,
      onData() {
        if (!live()) return api.close();
        if (P.appPages() === pages && activeMark === mark()) return;
        pages = P.appPages();
        activeMark = mark();
        api.el.querySelector('.al-count').textContent = of(pages);
        const scroll = rack().scrollTop;
        stop();
        stop = draw(root, picked, pages, false, Exp.reduced());
        rack().scrollTop = scroll;
        button();
      },
    });
    current = api;
    if (!reveal) Exp.firstTime?.('album', api);
    const root = api.body.querySelector('.al-book'),
      use = api.body.querySelector('[data-al-use]');
    const rack = () => root.querySelector('.al-rack');
    const button = () => {
      use.dataset.emo = picked.e;
      use.textContent = picked.at > pages || activeMark === picked.e ? L('تمام', 'OK', 'حسنًا') : L('خلّيه شخصيتي', 'Make it mine', 'اجعله شخصيتي');
    };
    button();
    stop = draw(root, picked, pages, reveal, Exp.reduced());
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-al-again]')) {
        stop();
        root.querySelector('.al-show').innerHTML = hero(picked, pages, 'replay', activeMark);
        stop = motion(root, picked, true, Exp.reduced());
        return;
      }
      const t = e.target.closest('[data-tile]');
      if (!t) return;
      stop();
      picked = chars[+t.dataset.tile];
      root.classList.toggle('al-grand', picked.gold);
      rack().querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
      t.setAttribute('aria-pressed', 'true');
      root.querySelector('.al-show').innerHTML = hero(picked, pages, false, activeMark);
      if (!Exp.reduced()) root.querySelector('.al-hero').classList.add('al-change');
      stop = motion(root, picked, false, Exp.reduced());
      button();
    });
    use.addEventListener('click', () => {
      if (live() && picked.e !== mark() && P.unlocked(picked.e)) V.actions['set-emoji'](use);
      api.close();
    });
    api.onClose = () => {
      stop();
      current = null;
    };
    return api;
  }
  V.actions['album-open'] = () => {
    if (A.Use) A.Use.hit('album.open');
    open();
  };
  // «غيّر علامتك» in Settings: the album, at the character I wear
  V.actions['album-mine'] = () => open(chars.find((x) => x.e === mark()), false, true);
  // Only the mark I'm wearing. Replays never run the unlock queue or save a choice.
  V.actions['album-replay'] = () => {
    const e = mark(), c = chars.find((x) => x.e === e);
    if (c) open(c, 'replay');
  };

  // Play.checkUnlocks already checks first visit, loaded member data and quiet
  // mode. Wait for the stage (or classic summary) to leave. Nothing is marked
  // seen if interrupted, so a later Today/Me render can still offer it.
  let closeState, waiting, timer, layers;
  function cancel() {
    clearTimeout(timer);
    if (layers) layers.disconnect();
    document.removeEventListener('visibilitychange', resume);
    waiting = layers = timer = null;
  }
  function resume() {
    if (!waiting || document.hidden || timer) return;
    timer = setTimeout(showIfCalm, 650);
  }
  const here = () =>
    V.state.route === 'home' ||
    (V.state.route === 'me' && (!V.state.opts.uid || V.state.opts.uid === S.me)) ||
    (closeState && closeState.state === V.state && closeState.key === circle());
  function showIfCalm() {
    timer = null;
    if (!enabled() || waiting !== circle() || !here() || !D.joined() || A.R.isOpen() || A.Goals?.off) return cancel();
    if (document.hidden) return;
    if (V.sheets.length || document.querySelector('.sheet-wrap,.pl-scene')) {
      if (!layers) {
        layers = new MutationObserver(resume);
        layers.observe(document.getElementById('layers'), { childList: true });
        layers.observe(document.body, { childList: true });
      }
      return;
    }
    if (P.busy()) return resume();
    cancel();
    const key = 'charsSeen:' + S.me,
      seen = U.store.get(key, []),
      pages = P.appPages();
    const earned = chars.filter((c) => c.at && c.at <= pages && !seen.includes(c.e)).pop();
    if (!earned || !V.takeAuto()) return;
    // one reveal, for the newest: the others that opened with it are already open in the album (never one sheet each)
    if (open(earned, 'unlock')) U.store.set(key, [...new Set(seen.concat(chars.filter((c) => c.at && c.at <= pages).map((c) => c.e)))]);
  }
  Album.readerClosed = (snap) => {
    if (!enabled()) return;
    cancel();
    closeState = snap && !snap.silent ? { key: circle(), state: V.state } : null;
  };
  Album.pending = () => {
    if (A.R.isOpen() || !here()) return;
    if (waiting && waiting !== circle()) cancel();
    if (!waiting) {
      waiting = circle();
      document.addEventListener('visibilitychange', resume);
      resume();
    }
  };
  Exp.onChange((d) => {
    if (d.id === 'album' && !d.value) {
      cancel();
      closeState = null;
      if (current) current.close();
    }
  });
  const newest = () => chars.filter((c) => c.at <= P.appPages()).pop();
  Exp.register({
    id: 'album',
    card: 'today',
    order: 10,
    kind: 'switch',
    icon: 'gift',
    title,
    def: true,
    line: () => L('بيكبر كل ما تقرا', 'Grows as you read', 'يكبر كلما قرأت'),
    sub: () => L('في صفحتك', 'On your page', 'في صفحتك'),
    thumb: () => A.AlbumArt(newest(), false),
    thumbKey: () => newest().e,
    // no sample of its own: the card opens my album, at the newest character I opened, playing its reveal again
    open: () => open(newest(), 'replay', true),
  });
})();
