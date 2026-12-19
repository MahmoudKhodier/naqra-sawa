/* Play: characters, «ورقات», throwing things at friends, and the weekly boss.

   - Characters: a member's mark (members/<uid>.emoji) is their character; the animated ones (CHARS) open as you
     read in the app (pages read here, members/<uid>.days, never pages from Goodreads or marked on paper).
   - «ورقات»: one per page read in the app, minus what you threw (col 'throws': {by, to, it, at}, author-only).
   - Throwing: friendly things make the friend's character happy, pranks make it sad; a friend sees everything
     thrown at them once, as a short scene, the next time they open the app (then it stays in «الجديد ليك»).
   - The weekly boss: the circle's weekly goal as a monster's health; every page anyone reads this week hits it;
     opening the card after a while replays the hits since you last looked.
   Animations: Google's Noto Animated Emoji through A.Lot (lot.js). */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;
  const P = (A.Play = {});
  const vib = (ms) => U.buzz(ms); // Settings «اهتزاز خفيف» (haptics)

  /* ---------- characters ---------- */
  // [emoji, pages read in the app to open it]; the first ones are open from the start
  // (2026-12-06: 30 more, not only animals — the 4 free ones after the first 12, the rest merged into the ladder)
  P.CHARS = [
    ['🦁', 0], ['🐢', 0], ['🐧', 0], ['🦊', 0], ['🦉', 0], ['🐼', 0], ['🐱', 0], ['🐻', 0], ['🐣', 0], ['🐕', 0], ['🐇', 0], ['🐮', 0],
    ['🤖', 0], ['👽', 0], ['🌵', 0], ['🍩', 0],
    ['🤓', 10], ['🐤', 15], ['🍉', 20], ['🐝', 30], ['🐞', 35], ['🐌', 45], ['👻', 50], ['🐬', 60], ['🍕', 70], ['🦇', 80], ['🦀', 90],
    ['🦋', 100], ['🌈', 110], ['🐺', 120], ['🐙', 135], ['🐸', 150], ['🍦', 175], ['🐳', 200], ['🦝', 225], ['🐿️', 250], ['🍄', 275],
    ['🦄', 300], ['⛄', 350], ['🦔', 400], ['🦘', 450], ['🦚', 500], ['🚀', 550], ['🐒', 600], ['🐊', 650], ['🛸', 700], ['🦈', 800],
    ['🐅', 900], ['🦍', 1000], ['📚', 1100], ['🦅', 1150], ['🦩', 1300], ['🪐', 1400], ['🦦', 1600], ['🐉', 1800], ['🦖', 2000],
    ['👑', 2200], ['🦥', 2500], ['🐦‍🔥', 3000], ['💎', 3500], ['🔮', 4000], ['🎓', 5000],
  ];
  /* A member with no character yet (no mark, or a plain mark from before characters): the chick, on screen only. */
  P.DEFAULT = '🐣';
  const codeOf = (e) => (A.Lot ? A.Lot.code(e) : '');
  const ANIM = new Set(P.CHARS.map(([e]) => codeOf(e))); // every character has its site/anim/<code>.json
  P.animated = (e) => !!e && ANIM.has(codeOf(e));
  P.isChar = (e) => !!e && P.CHARS.some((c) => c[0] === e);
  /* Pages read in the app (the reader counts them into members/<uid>.days). */
  P.appPages = (uid = S.me) => {
    const d = (S.members.get(uid) || {}).days || {};
    let n = 0;
    for (const v of Object.values(d)) n += +v || 0;
    return n;
  };
  P.unlocked = (e, uid = S.me) => {
    const c = P.CHARS.find((x) => x[0] === e);
    return !c || P.appPages(uid) >= c[1];
  };
  /* A member's character, animated (the chick for a member with no character yet, D.mark); someone who isn't a
     member any more: their letter. */
  P.mascot = (uid, key, cls = '') => {
    const e = D.mark(uid);
    if (P.animated(e)) return `<i class="lot mascot ${cls}" data-lot="${codeOf(e)}" data-key="m-${esc(uid)}-${esc(key || '')}" data-fb="${esc(e)}"></i>`;
    return `<span class="mascot-st ${cls}">${e ? esc(e) : D.avatar(uid, 'lg')}</span>`;
  };
  /* The mark picker in Settings: the animated characters only (open, or with the pages still to go). An older
     plain mark stays until its owner picks a character. */
  // characters whose animation is mostly far away and tiny (the bee flies off): a still frame where they're big
  // (and the ones that are gone for part of their loop: eaten, vanished, flown off or burnt to ash; the dolphin
  // dives out and the shark is mostly fins; the bat's loop is three parts with a fraction of a frame between them,
  // where its tile was caught empty; the ghost spins small and sideways for half its loop, a pale blob on the tile:
  // settings-fix-4 holds it at rest, whole and upright; the robot spins round for frames 70–164 and was caught side-on,
  // only its red ear showing: held at its file's «rest» frame, the face whole and front-on, notes67 first r3 #4)
  const STILL = { '1f41d': 300, '1f369': 10, '1f355': 60, '1f308': 60, '1f366': 118, '1f344': 10, '1f6f8': 40, '1f4da': 90, '1f409': 70, '1f426_200d_1f525': 40, '1f42c': 44, '1f988': 70, '1f987': 10, '1f47b': 100, '1f916': 13 };
  P.stillOf = (e) => STILL[codeOf(e)] || 0; // the join screen's tiles too
  // a locked tile's pages, without a thousands mark («١٠٠٠», never «١,٠٠٠»): the tile and the line a tap on it shows
  const lockN = (n) => L.num(n, { useGrouping: false });
  const lockCount = (n, kase) => L.count(n, 'page', kase).replace(L.num(n), lockN(n));
  /* a locked character's face: the plain emoji; one made of several joined emoji (🐦‍🔥) is a still frame of its
     animation, as phones without it draw the parts side by side */
  const poster = (e) => (e.includes('\u200d') ? `<i class="lot char-poster" data-lot="${codeOf(e)}" data-key="poster-${codeOf(e)}" data-fb="${e}" data-still="${STILL[codeOf(e)] || 30}"></i>` : `<span class="char-poster">${e}</span>`);
  /* The next character to open (the gold tile in the picker: the fewest pages to go, the first of them in the
     ladder) → {e, need, pages, left}, or null when every one is open. */
  P.nextChar = (m = S.members.get(S.me) || {}) => {
    const pages = P.appPages();
    const cur = P.isChar(m.emoji) ? m.emoji : P.DEFAULT;
    const shut = P.CHARS.filter(([e, need]) => !(pages >= need || cur === e));
    if (!shut.length) return null;
    const need = Math.min(...shut.map((c) => c[1]));
    return { e: shut.find((c) => c[1] === need)[0], need, pages, left: need - pages };
  };
  /* notes67 settings r1-5: how far the next character is, as one line: its face on a small gold-edged tile and
     «فاضل ٤١ صفحة». In «غيّر علامتك»'s row (closed), and over the open picker with a gold bar (`bar`). */
  V.markNext = (bar, m) => {
    const n = P.nextChar(m);
    if (!n) return '';
    const words = L(`فاضل ${lockCount(n.left)}`, `${lockCount(n.left)} to go`, `بقي ${lockCount(n.left, 'nom')}`);
    // its own animation key (the picker's locked tile has the poster's), a still frame for a joined emoji (🐦‍🔥)
    // notes67 settings r4-4: in the closed row the face carries the small lock of the picker's locked tiles on its corner
    // (`.emo-nx-lk`), so it reads as a character still to open
    const face = `<i class="emo-nx-f" aria-hidden="true">${poster(n.e).replace(`data-key="poster-`, `data-key="nx${bar ? 'b' : 'r'}-`)}${bar ? '' : `<i class="emo-nx-lk">${icon('lock')}</i>`}</i>`;
    const fill = `<i style="width:${Math.round((n.pages / n.need) * 100)}%"></i>`;
    // notes67 settings r3-6: the closed row draws the way too: a 4px gold bar under its words (`.emo-nx-rb`)
    return bar
      ? `<div class="emo-nxl">${face}<span class="emo-nx-t"><small>${words}</small><i class="emo-nx-bar" aria-hidden="true">${fill}</i></span></div>`
      : `<b class="emo-nx">${face}<small>${words}</small></b><i class="emo-nx-bar emo-nx-rb" aria-hidden="true">${fill}</i>`;
  };
  V.markPicker = (m) => {
    const pages = P.appPages();
    const cur = P.isChar(m.emoji) ? m.emoji : P.DEFAULT; // the chick until a character is picked
    /* climb52 settings-r6-6: the next one to open (the fewest pages to go) shows how near it is: its face in full
       colour, a small gold bar filled pages/need, and «فاضل ٩١ صفحة» read out; the other locked ones stay as they are */
    const nextNeed = Math.min(...P.CHARS.filter(([e, need]) => !(pages >= need || cur === e)).map(([, need]) => need));
    const tile = ([e, need]) => {
      const open = pages >= need || cur === e;
      const next = !open && need === nextNeed;
      const left = next ? L(`، فاضل ${lockCount(need - pages)}`, `, ${need - pages} to go`, `، بقي ${lockCount(need - pages)}`) : '';
      return `<button type="button" class="emo-b char${cur === e ? ' on' : ''}${open ? '' : ' locked'}${next ? ' next' : ''}" data-act="set-emoji" data-emo="${e}" role="radio" aria-checked="${cur === e}" aria-label="${e}${open ? '' : ' ' + L(`يتفتح بعد ${lockCount(need)}`, `opens at ${need} pages`, `يُفتح بعد ${lockCount(need)}`) + left}"${open ? '' : ' aria-disabled="true"'}>${open ? `<i class="lot" data-lot="${codeOf(e)}" data-key="pick-${codeOf(e)}" data-fb="${e}"${STILL[codeOf(e)] ? ` data-still="${STILL[codeOf(e)]}"` : ''}></i>` : poster(e)}${next ? `<i class="emo-next" aria-hidden="true" style="--p:${Math.round((pages / need) * 100)}%"></i>` : ''}${open ? '' : `<small>${icon('lock')}${lockN(need)}</small>`}</button>`;
    };
    const isOpen = ([e, need]) => pages >= need || cur === e;
    /* one quiet line, only the number bold; a locked tile shows «🔒 ٤٠٠», a tap says the rest. climb52 settings-r5-3:
       the open ones first, then this line right over the locked ones, so their numbers read as pages wherever the
       picker is scrolled to (the line led the grid, nine rows away from the last lock) */
    const cnt = L.count(pages, 'page').replace(L.num(pages), `<b>${L.num(pages)}</b>`);
    const line = `<p class="emo-h">${L(`قريت ${cnt}`, `${cnt} read`, `قرأت ${cnt}`)}</p>`;
    const shut = P.CHARS.filter((c) => !isOpen(c));
    return `${V.markNext(true, m)}${shut.length ? '' : line}<div class="emo emo-chars">${P.CHARS.filter(isOpen).map(tile).join('')}</div>
      ${shut.length ? `${line}<div class="emo emo-chars emo-locked">${shut.map(tile).join('')}</div>` : ''}`;
  };
  /* The marks to pick from when joining: the open characters. */
  V.firstMarks = () => P.CHARS.filter((c) => !c[1]).map((c) => c[0]);
  const setEmoji = V.actions['set-emoji'];
  V.actions['set-emoji'] = (a) => {
    const e = a.dataset.emo || '';
    const now = (S.members.get(S.me) || {}).emoji;
    if (e && e === P.DEFAULT && !P.isChar(now) && now) return; // the chick already shows for an old plain mark: it stays in the data
    if (e && !P.unlocked(e) && (S.members.get(S.me) || {}).emoji !== e) {
      const c = P.CHARS.find((x) => x[0] === e);
      return U.toast(`${icon('lock')}<span>${L(`${e} بيتفتح لما تقرا ${lockCount(c[1])} جوه التطبيق — فاضلك ${lockCount(c[1] - P.appPages())}`, `${e} opens at ${c[1]} pages read in the app — ${c[1] - P.appPages()} to go`, `${e} يُفتح حين تقرأ ${lockCount(c[1])} داخل التطبيق — بقي ${lockCount(c[1] - P.appPages(), 'nom')}`)}</span>`);
    }
    return setEmoji(a);
  };
  /* My own mark left empty (a letter until 2026-12-06): this phone saves the chick as it, once per circle, so older
     apps show it too. Only an empty mark: an old plain mark (☕) stays in the data and just shows as the chick. */
  P.saveChick = () => {
    const m = S.members.get(S.me);
    if (!m || m.emoji || !D.canWrite()) return;
    const cid = (A.P && A.P.circle && A.P.circle() && A.P.circle().id) || '';
    const key = `chickSaved:${cid}:${S.me}`;
    if (U.store.get(key, false)) return;
    U.store.set(key, true);
    D.updateMe((cur) => (cur.emoji ? {} : { emoji: P.DEFAULT }), { quiet: true });
  };
  /* A new character opened: a small celebration, once. */
  P.checkUnlocks = () => {
    const pages = P.appPages();
    const key = 'charsSeen:' + S.me;
    const seen = U.store.get(key, null);
    const open = P.CHARS.filter((c) => c[1] > 0 && pages >= c[1]).map((c) => c[0]);
    if (seen === null) return U.store.set(key, open); // the first time on this phone: no fuss
    const fresh = open.filter((e) => !seen.includes(e));
    if (!fresh.length) return;
    if (A.Goals && A.Goals.off) return U.store.set(key, open); // celebrations switched off (as for «أول مرة»)
    U.store.set(key, open);
    const e = fresh[fresh.length - 1];
    setTimeout(() => {
      if (V.sheets.length || (A.R && A.R.isOpen()) || !V.takeAuto()) return U.store.set(key, seen); // later, when nothing is in the way
      U.chime && U.chime('big');
      U.confetti && U.confetti(0.8);
      // the celebrations' one layout: handle and ✕ in the header, the character on a gold disc, one title, the
      // reason as a gold pill
      const t = L('شخصية جديدة', 'New character', 'شخصية جديدة');
      V.sheet({
        cls: 'celebrate moment',
        onMount: (body, api) => api.el.setAttribute('aria-label', t),
        html: `<div class="celeb"><span class="unlock-disc"><i class="lot unlock-big" data-lot="${codeOf(e)}" data-fb="${e}"></i></span>
          <h2>${t}</h2>
          <span class="mo-pill">${L(`قريت ${L.count(pages, 'page')}`, `Read ${pages} pages`, `قرأت ${L.count(pages, 'page')}`)}</span>
          <div class="row-btns center"><button class="btn gold" data-act="set-emoji" data-emo="${e}" data-close>${L('خليها شخصيتي', 'Make it mine', 'اجعلها شخصيتي')}</button><button class="btn ghost" data-close>${L('بعدين', 'Later', 'لاحقًا')}</button></div></div>`,
      });
    }, 900);
  };

  /* ---------- «ورقات» and things to throw ---------- */
  // [id, emoji, price, kind, mood]: the friendly ones first, then the pranks, each by price (25 = five rows of five)
  P.ITEMS = [
    ['balloon', '🎈', 1, 'pop', 'happy'], ['flowers', '💐', 1, 'love', 'happy'], ['clap', '👏', 1, 'clap', 'happy'], ['cheer', '💪', 1, 'cheer', 'happy'], ['cookie', '🍪', 1, 'yum', 'happy'],
    ['coffee', '☕', 1, 'sip', 'happy'], ['drum', '🥁', 1, 'drum', 'happy'], ['magic', '🪄', 2, 'magic', 'happy'], ['crown', '👑', 3, 'crown', 'happy'],
    ['alarm', '⏰', 1, 'ring', 'sad'], ['pizza', '🍕', 2, 'pizza', 'sad'], ['tomato', '🍅', 2, 'tomato', 'sad'], ['cake', '🎂', 2, 'cake', 'sad'], ['egg', '🥚', 2, 'egg', 'sad'],
    ['snow', '❄️', 2, 'ice', 'sad'], ['splash', '🌊', 2, 'splash', 'sad'], ['zap', '⚡', 2, 'zap', 'sad'], ['ball', '⚽', 2, 'bonk', 'sad'], ['onion', '🧅', 2, 'onion', 'sad'],
    ['bee', '🐝', 2, 'bee', 'sad'], ['rain', '🌧️', 2, 'rain', 'sad'], ['spider', '🕷️', 3, 'spider', 'sad'], ['boo', '👻', 3, 'boo', 'sad'], ['ufo', '🛸', 3, 'ufo', 'sad'], ['bomb', '💣', 3, 'bomb', 'sad'],
  ];
  const ITEM_NAME = () => ({
    balloon: L('بلونة', 'balloon', 'بالونة'), flowers: L('ورد', 'flowers', 'ورود'), clap: L('تصقيف', 'applause', 'تصفيق'), cheer: L('شد حيلك', 'you got this', 'هِمّة'), cookie: L('بسكوتة', 'cookie', 'كعكة'),
    coffee: L('فنجان قهوة', 'cup of coffee', 'فنجان قهوة'), drum: L('تطبيل', 'hype drum', 'طبلة تشجيع'), magic: L('لمسة سحر', 'magic sparkle', 'لمسة سحر'), crown: L('تاج', 'crown', 'تاج'),
    alarm: L('منبّه القراية', 'wake-up alarm', 'منبّه القراءة'), egg: L('بيضة في الوش', 'egg splat', 'بيضة في الوجه'), splash: L('جردل مية', 'cold splash', 'رشة ماء'), ball: L('كورة شراب', 'football', 'كرة قدم'), onion: L('بصلة', 'onion', 'بصلة'), ufo: L('طبق طاير', 'UFO beam', 'طبق طائر'),
    pizza: L('بيتزا في الوش', 'pizza in the face', 'بيتزا في الوجه'), tomato: L('طماطماية', 'tomato', 'طماطم'), cake: L('تورتة في الوش', 'cake in the face', 'كعكة في الوجه'), snow: L('كورة تلج', 'snowball', 'كرة ثلج'), zap: L('صاعقة', 'zap', 'صاعقة'),
    bee: L('نحلة', 'bee', 'نحلة'), rain: L('سحابة مطر', 'rain cloud', 'سحابة مطر'), spider: L('عنكبوت', 'spider', 'عنكبوت'), boo: L('بخ!', 'boo!', 'بخ!'), bomb: L('قنبلة ضحك', 'laugh bomb', 'قنبلة ضحك'),
  });
  /* A thing this app doesn't know (thrown from a newer app): what the throw itself says ({e, p, m}, written since
     2026-11-30), else a plain gift at one sheet; it plays a generic effect. (Apps before 2026-11-30 show any id they
     don't know as P.ITEMS[0], the balloon, at one sheet.) */
  const unknownItem = (id, t) => [id, (t && typeof t.e === 'string' && t.e.length <= 16 && t.e) || '🎁', Math.min(3, Math.max(1, Math.round(+(t && t.p)) || 1)), 'gen', t && t.m === 'sad' ? 'sad' : 'happy'];
  P.item = (id, t) => P.ITEMS.find((x) => x[0] === id) || (id ? unknownItem(id, t) : P.ITEMS[0]);
  P.itemName = (id) => ITEM_NAME()[id] || '';
  /* Noto has no animated egg (1f95a is a 404): it shows and flies as the plain emoji. */
  const NOLOT = new Set(['1f95a']);
  P.hasLot = (e) => !NOLOT.has(codeOf(e));
  /* The emoji as text: a lone symbol with U+FE0F, so it draws in colour (⚡ ☕ came out as small black glyphs). */
  const glyph = (e) => (Array.from(e).length === 1 && e.codePointAt(0) < 0x1f000 ? e + String.fromCharCode(0xfe0f) : e);
  P.glyph = glyph;
  P.spent = (uid = S.me) => {
    let n = 0;
    for (const t of (S.throws || new Map()).values()) if (t.by === uid) n += P.item(t.it, t)[2];
    return n;
  };
  P.coins = (uid = S.me) => Math.max(0, P.appPages(uid) - P.spent(uid));
  const MAX_DAY = 30, MAX_EACH = 10;
  const thrownToday = (to) => {
    const d = U.today();
    let all = 0, each = 0;
    for (const t of (S.throws || new Map()).values()) {
      if (t.by !== S.me || U.isoKey(t.at) !== d) continue;
      all++;
      if (t.to === to) each++;
    }
    return { all, each };
  };
  // n68 أفكار ٣٥: Settings «ارمي بدوسة واحدة» (per phone, on by default): the throw sheet throws on the first tap
  P.oneTap = () => U.store.get('throwOneTap', true) !== false;
  P.canThrowAt = (uid) => uid !== S.me && S.members.has(uid) && !(S.members.get(uid) || {}).noThrows && D.canWrite();
  let pick = U.store.get('throwPick', 'tomato');
  if (!P.ITEMS.some((x) => x[0] === pick)) pick = 'tomato';

  /* «العب مع صحابك» on top of the members list: my «ورقات», the things, the friends' characters. */
  function playCard() {
    if (!D.canWrite() || (S.members.get(S.me) || {}).noThrows) return '';
    const friends = D.memberIds().filter((u) => P.canThrowAt(u));
    if (!friends.length) return '';
    // circle-r7-9: no sheets yet shows the 📄 alone, as the top bar's chip does (a big lone «٠» read as a dot)
    const coins = P.coins();
    const names = ITEM_NAME();
    // n67 area 6 r1 #9: the picked thing's emoji as a small badge on each friend's corner (what a tap throws); no words
    const itBadge = `<span class="tf-it" aria-hidden="true">${glyph(P.item(pick)[1])}</span>`;
    return `<section class="card sect playc">
      <header class="sec-h"><h3>${icon('sparkle')}${L('ارمي حاجة على صاحبك', 'Throw something at a friend', 'ارمِ شيئًا على صديقك')}${V.setHelp('throw')}</h3><span class="coins" title="${L('ورقة لكل صفحة تقراها جوه التطبيق', 'One for every page you read in the app', 'ورقة لكل صفحة تقرؤها داخل التطبيق')}"><span class="coin">📄</span>${coins ? `<b>${L.num(coins)}</b>` : `<span class="vh">${L.num(0)}</span>`}</span></header>
      <div class="throw-items" role="radiogroup">${P.ITEMS.map(([id, e, price]) => `<button class="ti${id === pick ? ' on' : ''}${coins < price ? ' poor' : ''}" data-act="throw-pick" data-it="${id}" role="radio" aria-checked="${id === pick}" aria-label="${esc(names[id])}">${id === pick && P.hasLot(e) ? `<i class="lot" data-lot="${codeOf(e)}" data-key="ti-${id}" data-fb="${glyph(e)}"></i>` : `<span class="ti-e">${glyph(e)}</span>`}<small><span class="coin sm">📄</span>${L.num(price)}</small></button>`).join('')}</div>
      <div class="throw-friends${friends.length > 4 ? ' many' : ''}">${friends.map((u) => `<button class="tf" data-act="throw" data-to="${esc(u)}"><span class="tf-st pl-st">${P.mascot(u, 'play')}</span><b dir="auto">${esc(D.name(u))}</b>${itBadge}</button>`).join('')}</div>
    </section>`;
  }
  V.addSection('circle-members', { order: 5, render: () => playCard() });
  /* the picked thing in sight the first time the strip is drawn (it may sit past the first five); circle-p-3: when it
     is already whole the row opens on the first thing; else it opens with the picked thing flush at the start edge,
     and the start fade waits for a finger (`data-rest`), so no faint sliver of a tile shows before it */
  V.after = V.after || [];
  V.after.push(() => {
    const strip = document.querySelector('.playc .throw-items:not([data-seen])');
    if (!strip) return;
    strip.dataset.seen = '1';
    const on = strip.querySelector('.ti.on');
    if (!on || strip.scrollLeft !== 0 || on === strip.firstElementChild) return;
    const sr = strip.getBoundingClientRect(), r = on.getBoundingClientRect();
    if (r.left >= sr.left + 8 && r.right <= sr.right - 8) return; // circle-r6-11: clear of the 8px fade
    const rtl = getComputedStyle(strip).direction === 'rtl';
    const pad = parseFloat(getComputedStyle(strip).paddingInlineStart) || 0;
    strip.toggleAttribute('data-rest', true);
    strip.scrollLeft += rtl ? r.right - (sr.right - pad) : r.left - (sr.left + pad);
    const off = () => strip.removeAttribute('data-rest');
    for (const ev of ['pointerdown', 'touchstart', 'wheel']) strip.addEventListener(ev, off, { once: true, passive: true });
  });
  V.actions['throw-pick'] = (a) => {
    pick = a.dataset.it;
    U.store.set('throwPick', pick);
    // the strip slides (25 things): the re-draw keeps it where it was
    const x = (a.closest('.throw-items') || {}).scrollLeft || 0;
    V.render();
    const strip = document.querySelector('.playc .throw-items');
    if (strip) {
      strip.removeAttribute('data-rest');
      strip.scrollLeft = x;
      // circle-r6-11: a picked tile half under the edge slides in, clear of the fade (scroll-padding 8px)
      const on = strip.querySelector('.ti.on');
      if (on) on.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  };
  V.actions.throw = (a) => P.throwAt(a.dataset.to, pick, a.querySelector('.tf-st'), `.playc .tf[data-to="${CSS.escape(a.dataset.to)}"] .tf-st`);
  P.throwAt = async (to, it, targetEl, sel) => {
    if (!P.canThrowAt(to)) return;
    const item = P.item(it);
    const missing = item[2] - P.coins();
    if (missing > 0) return U.toast(L(`اقرا ${L.count(missing, 'page')} كمان عشان ترمي ${item[1]}`, `Read ${L.count(missing, 'page')} more to throw ${item[1]}`, `اقرأ ${L.count(missing, 'page')} لتتمكّن من رمي ${item[1]}`));
    const lim = thrownToday(to);
    if (lim.all >= MAX_DAY || lim.each >= MAX_EACH) return U.toast(L('كفاية كده النهارده 😄 بكره ترمي تاني', "That's enough for today 😄 more tomorrow", 'يكفي هذا اليوم 😄 غدًا ترمي مجددًا'));
    vib(15);
    if (A.Use) A.Use.hit('throw');
    const from = document.querySelector('.playc .coins') || document.body;
    if (targetEl) await fly(item[1], from, targetEl).then((at) => P.effect(targetEl, it, at, sel));
    // e/p/m: the emoji, price and mood, so an app that doesn't know this id yet still draws and counts it
    await D.set(`throws/${D.newId()}`, { by: S.me, to, it, e: item[1], p: item[2], m: item[4], at: U.nowIso() }).catch(() => U.toast(L('ماوصلتش، جرّب تاني', "Didn't go through — try again", 'لم تصل، حاول مجددًا'), 'warn'));
  };

  /* My «ورقات» as a chip: what I can spend now (the pages read in the app in its title), a tap goes to the members,
     where the throwing is. «حصيلتك» (the top bar's pill, v-core.js) asks it whether «ورقات» are on for me. */
  V.hudCoins = (home) => {
    const m = S.members.get(S.me);
    if (!m || m.noThrows || !D.canWrite() || !D.joined()) return '';
    const n = P.coins();
    const all = P.appPages();
    return `<button class="hchip coins-h" data-act="coins-go" title="${esc(L(`${L.count(all, 'page')} جوه التطبيق • صرفت ${L.num(all - n)}`, `${all} pages in the app • ${all - n} spent`, `${L.count(all, 'page')} داخل التطبيق • أنفقت ${L.num(all - n)}`))}" aria-label="${esc(L(`معاك ${L.num(n)} ورقة — العب مع صحابك`, `${n} sheets — play with friends`, `لديك ${L.num(n)} ورقة — العب مع أصدقائك`))}"><span class="coin">📄</span>${n ? `<b>${L.num(n)}</b>` : ""}</button>`;
  };
  V.actions['coins-go'] = () => V.go('circle', { seg: 'members' });

  /* ---------- effects ---------- */
  const center = (el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  /* Something flying along an arc from one element to another (fixed, above everything). */
  function fly(emoji, fromEl, toEl, ms, cls) {
    const a = center(fromEl), b = center(toEl);
    const f = document.createElement('div');
    f.className = 'pl-fly' + (cls ? ' ' + cls : '');
    f.style.left = a.x + 'px';
    f.style.top = a.y + 'px';
    document.body.appendChild(f);
    if (A.Lot && P.hasLot(emoji)) A.Lot.play(f, codeOf(emoji), { fallback: glyph(emoji), detached: true });
    else f.textContent = glyph(emoji);
    const soft = ['🎈', '🌧️', '🐝', '👻', '🕷️', '☕', '👑', '🛸', '🌊'].includes(emoji);
    const spin = soft ? 0 : 720;
    const mid = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 110 };
    const kf = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12, u = 1 - t;
      kf.push({ left: u * u * a.x + 2 * u * t * mid.x + t * t * b.x + 'px', top: u * u * a.y + 2 * u * t * mid.y + t * t * b.y + 'px', transform: `rotate(${spin * t}deg) scale(${1 + Math.sin(t * Math.PI) * 0.35})` });
    }
    return f.animate(kf, { duration: ms || (soft ? 720 : 540), easing: 'cubic-bezier(.4,.1,.6,1)', fill: 'forwards' }).finished.then(() => {
      f.remove();
      return b;
    });
  }
  P.fly = fly;
  function floats(at, set) {
    for (let k = 0; k < 7; k++) {
      const h = document.createElement('span');
      h.className = 'pl-float';
      h.textContent = glyph(set[k % set.length]);
      h.style.left = at.x + (Math.random() * 70 - 35) + 'px';
      h.style.top = at.y + (Math.random() * 20 - 10) + 'px';
      h.style.animationDelay = k * 70 + 'ms';
      document.body.appendChild(h);
      setTimeout(() => h.remove(), 1800);
    }
  }
  /* A smooth blob through points around an ellipse (k = each point's share of the radius). */
  const blob = (cx, cy, rx, ry, k) => {
    const p = k.map((r, i) => { const a = (i / k.length) * Math.PI * 2; return [cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]; });
    const mid = (a, b) => `${((a[0] + b[0]) / 2).toFixed(1)} ${((a[1] + b[1]) / 2).toFixed(1)}`;
    let d = `M${mid(p[p.length - 1], p[0])}`;
    p.forEach((q, i) => { d += `Q${q[0].toFixed(1)} ${q[1].toFixed(1)} ${mid(q, p[(i + 1) % p.length])}`; });
    return d + 'Z';
  };
  /* The egg: it cracks on the head (a burst, the two half-shells pop off and fall), then the white runs down in
     drips and the yolk slides slowly down the face. One SVG in the character's box (100 = the box). */
  const EGG = (() => {
    const pow = [200, 232, 308, 340, 165, 15].map((a) => { const r = (a * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return `<line x1="${(50 + c * 15).toFixed(1)}" y1="${(16 + s * 15).toFixed(1)}" x2="${(50 + c * 23).toFixed(1)}" y2="${(16 + s * 23).toFixed(1)}"/>`; }).join('');
    const zig = 'M50 1L47 6L51 10L47 15L51 20L48 27';
    // a drip: tapering from the splat's edge to a round drop at its end
    const drip = (x, y, w, h) => {
      const r = w * 0.42, f = (n) => n.toFixed(1);
      return `M${f(x - w)} ${y}C${f(x - w * 0.45)} ${y + 3} ${f(x - w * 0.45)} ${f(y + h * 0.4)} ${f(x - r)} ${f(y + h - r)}A${f(r)} ${f(r)} 0 1 0 ${f(x + r)} ${f(y + h - r)}C${f(x + w * 0.45)} ${f(y + h * 0.4)} ${f(x + w * 0.45)} ${y + 3} ${f(x + w)} ${y}Z`;
    };
    const drips = [[28, 48, 4, 20, 0.25], [40, 53, 5.5, 32, 0.4], [57, 53, 4.5, 19, 0.6], [70, 47, 3.6, 27, 0.35]]
      .map(([x, y, w, h, dl]) => `<path class="eg-d" style="animation-delay:${dl}s" d="${drip(x, y, w, h)}"/>`).join('');
    return `<div class="pl-egg"><svg viewBox="0 0 100 100" aria-hidden="true"><defs>
      <radialGradient id="pl-eg-y" cx=".36" cy=".32" r=".75"><stop offset="0" stop-color="#fff2a0"/><stop offset=".4" stop-color="#ffc21a"/><stop offset="1" stop-color="#ee8a00"/></radialGradient>
      <linearGradient id="pl-eg-d" x1="0" x2="1"><stop offset="0" stop-color="#efe6cf"/><stop offset=".45" stop-color="#fffdf6"/><stop offset="1" stop-color="#e9dfc4"/></linearGradient></defs>
      <g class="eg-pow" stroke="#f5a300" stroke-width="2.6" stroke-linecap="round">${pow}</g>
      <g class="eg-white">
        <g fill="url(#pl-eg-d)" fill-opacity=".85" stroke="#c4ad7e" stroke-opacity=".45" stroke-width=".6">${drips}<circle class="eg-fall" cx="40" cy="88" r="3.4"/></g>
        <g fill="#fffef8" fill-opacity=".8" stroke="#c4ad7e" stroke-opacity=".7" stroke-width=".8"><path d="${blob(50, 36, 33, 20, [1, 0.74, 1.16, 0.86, 1.08, 0.72, 1.18, 0.84, 1.06, 0.78, 1.16, 0.82, 1, 0.8, 1.1, 0.76])}"/>
          <circle cx="11" cy="27" r="3.4"/><circle cx="90" cy="30" r="2.8"/><circle cx="18" cy="56" r="2.2"/><circle cx="86" cy="55" r="3.2"/><circle cx="50" cy="9" r="2.2"/></g>
        <g fill="#fff"><ellipse cx="31" cy="29" rx="8" ry="2.6" transform="rotate(-22 31 29)"/><ellipse cx="70" cy="45" rx="4.5" ry="1.7" transform="rotate(18 70 45)"/><circle cx="63" cy="25" r="1.6"/></g></g>
      <g class="eg-yolk"><rect class="eg-trail" x="48.5" y="36" width="10" height="32" rx="5" fill="#ffc21a" opacity=".5"/>
        <g class="eg-yb"><ellipse cx="53.5" cy="36" rx="12" ry="10.5" fill="url(#pl-eg-y)" stroke="#d97400" stroke-opacity=".5" stroke-width=".8"/><ellipse cx="49" cy="32" rx="4" ry="2.3" fill="#fff" opacity=".85" transform="rotate(-25 49 32)"/></g></g>
      <g class="eg-sh l" fill="#fbf3e2" stroke="#c9b083" stroke-width="1" stroke-linejoin="round"><path d="${zig}A10 13 0 0 1 50 1Z"/></g>
      <g class="eg-sh r" fill="#f6ead3" stroke="#c9b083" stroke-width="1" stroke-linejoin="round"><path d="${zig}A10 13 0 0 0 50 1Z"/></g>
    </svg></div>`;
  })();
  const SPLAT = (col, hi, cake) => `<svg viewBox="0 0 100 100" class="pl-splat"><g fill="${col}"${cake ? ' stroke="#f2c9b8" stroke-width="1.5"' : ''}><path d="M50 18c9 0 13 9 21 8s14 9 9 18 4 15-4 21-8 15-18 13-14 6-21 0-15-5-15-15-10-12-4-21 6-17 15-17 9-7 17-7z" opacity=".94"/><circle cx="22" cy="22" r="5"/><circle cx="84" cy="30" r="4"/><circle cx="16" cy="70" r="4"/><circle cx="82" cy="78" r="6"/><rect class="drip" x="40" y="70" width="6" height="16" rx="3"/><rect class="drip" x="58" y="72" width="5" height="12" rx="2.5"/></g><g fill="${hi}" opacity=".8"><circle cx="40" cy="38" r="4"/><circle cx="58" cy="46" r="3"/>${cake ? '<circle cx="48" cy="30" r="3" fill="#e5352b"/>' : ''}</g></svg>`;
  /* The effect plays on a copy of the character laid over it, above everything: the screen under it may draw
     itself again meanwhile (the throw being saved re-draws the members list), and that must not cut it short.
     sel finds the character again after such a re-draw, so the copy stays on it and the one underneath stays
     hidden until the copy goes. */
  const stages = new Map(); // the character (its selector, or the element) → the effect on it now
  function stage(el, sel, ms) {
    // a second throw at the same character before the first one ended: the first copy goes at once (two copies
    // would show twice when one moves, as in the UFO's lift)
    const prev = stages.get(sel || el);
    if (prev) prev();
    const r0 = el.getBoundingClientRect();
    const box = document.createElement('div');
    box.className = 'pl-st pl-stage';
    box.style.cssText = `left:${r0.left}px;top:${r0.top}px;width:${r0.width}px;height:${r0.height}px;font-size:${getComputedStyle(el).fontSize}`;
    const lotEl = el.querySelector('.lot.mascot[data-lot]');
    if (lotEl && A.Lot) {
      box.innerHTML = '<i class="lot mascot"></i>';
      A.Lot.play(box.firstChild, lotEl.dataset.lot, { fallback: lotEl.dataset.fb || '', detached: true });
    } else box.innerHTML = el.innerHTML;
    document.body.appendChild(box);
    let alive = true, miss = 0;
    const find = () => (el.isConnected ? el : (sel && document.querySelector(sel)) || null);
    const key = sel || el;
    const end = () => {
      if (!alive) return;
      alive = false;
      clearTimeout(timer);
      if (stages.get(key) === drop) stages.delete(key);
      const t = find();
      if (t) t.style.visibility = '';
      box.classList.add('out');
      setTimeout(() => box.remove(), 220);
    };
    const follow = () => {
      if (!alive) return;
      const t = find();
      const r = t && t.getBoundingClientRect();
      if (r && r.width) {
        miss = 0;
        el = t;
        t.style.visibility = 'hidden';
        box.style.left = r.left + 'px';
        box.style.top = r.top + 'px';
      } else if (++miss > 3) return end(); // the character left the screen (another tab or route): the copy goes with it
      requestAnimationFrame(follow);
    };
    const timer = setTimeout(end, ms);
    follow();
    const drop = () => {
      alive = false;
      clearTimeout(timer);
      box.remove(); // the character underneath stays hidden: the new copy takes over
    };
    stages.set(key, drop);
    return box;
  }
  /* What it does to the character in el: happy things make it bounce, pranks make it sad (and messy). */
  const MOODS = ['pl-happy', 'pl-sad', 'pl-squish', 'pl-shiver', 'pl-dizzy', 'pl-scared', 'pl-sway', 'pl-drum', 'pl-glow', 'pl-hop', 'pl-jolt', 'pl-abduct', 'pl-sob'];
  P.effect = (el0, it, at, sel, t) => {
    const [, e, , kind, mood] = P.item(it, t);
    at = at || center(el0);
    vib(({ drum: [40, 140, 20, 90, 20, 230, 40, 140, 20, 90, 20], ring: [70, 50, 70, 50, 70, 50, 70], egg: [30, 25, 70] })[kind] || (mood === 'sad' ? [20, 30, 20] : 20));
    const el = stage(el0, sel, 3400);
    const ov = (html, ms) => {
      const o = document.createElement('div');
      o.className = 'pl-ov';
      o.innerHTML = html;
      el.appendChild(o);
      setTimeout(() => o.remove(), ms);
      return o;
    };
    el.classList.remove(...MOODS);
    void el.offsetWidth;
    const moodCls = {
      tomato: 'pl-squish', cake: 'pl-squish', pizza: 'pl-squish', ice: 'pl-shiver', rain: 'pl-shiver', zap: 'pl-dizzy', bomb: 'pl-dizzy', bee: 'pl-scared', spider: 'pl-scared', boo: 'pl-scared',
      egg: 'pl-squish', splash: 'pl-shiver', bonk: 'pl-dizzy', onion: 'pl-sob', ring: 'pl-jolt', ufo: 'pl-abduct',
    }[kind];
    const happyCls = { sip: 'pl-sway', drum: 'pl-drum', magic: 'pl-glow', crown: 'pl-hop' }[kind];
    el.classList.add(mood === 'happy' ? happyCls || 'pl-happy' : moodCls || 'pl-sad');
    // then it sulks for a moment (after its own move: the sulk takes over the character's animation)
    const sulk = { splash: 1450, bonk: 1800, ring: 1300, onion: 0, ufo: 0 }[kind];
    if (mood === 'sad' && sulk !== 0) setTimeout(() => { el.classList.add('pl-sad'); }, sulk || 650);
    setTimeout(() => el.classList.remove(...MOODS), 3200);
    // an animated emoji in the box (its plain emoji while it loads or offline); inner = more parts beside it
    const lot = (code, cls, ms, fb, inner = '') => {
      const o = ov(`<div class="${cls}"><i class="lot">${fb ? glyph(fb) : ''}</i>${inner}</div>`, ms);
      if (A.Lot) A.Lot.play(o.querySelector('.lot'), code, { fallback: fb ? glyph(fb) : '' });
      return o;
    };
    const parts = (cls, n) => Array.from({ length: n }, (_, i) => `<i class="${cls} ${cls}${i + 1}"></i>`).join('');
    if (kind === 'egg') { ov(EGG, 3300); floats(at, ['😖', '🥚', '😤']); }
    else if (kind === 'sip') { lot('2615', 'pl-cup', 3200, '☕', parts('pl-steam', 3)); floats(at, ['😌', '☕', '✨']); }
    else if (kind === 'drum') { lot('1f941', 'pl-drumk', 3100, '🥁'); ov(parts('pl-beat', 3), 3100); floats(at, ['🎶', '🥁', '🎵']); }
    else if (kind === 'magic') { lot('1fa84', 'pl-wand', 1700, '🪄'); ov(`<i class="pl-halo">${parts('pl-spk', 6)}</i>`, 3200); floats(at, ['🪄', '✨', '🌟', '💫']); }
    else if (kind === 'crown') { lot('1f451', 'pl-crown', 3400, '👑', parts('pl-glint', 3)); floats(at, ['👑', '✨', '🌟']); }
    else if (kind === 'ring') { lot('23f0', 'pl-alarm', 2700, '⏰', parts('pl-arc', 2)); floats(at, ['⏰', '😳', '‼️']); }
    else if (kind === 'ufo') { lot('1f6f8', 'pl-ufo', 3300, '🛸', '<i class="pl-beam"></i>'); setTimeout(() => vib(40), 2350); floats(at, ['🛸', '😵', '👽']); }
    else if (kind === 'onion') { lot('1f9c5', 'pl-onion', 3200, '🧅'); ov(`<i class="pl-tears">${parts('pl-tear', 2)}${parts('pl-spurt', 4)}</i>`, 3100); floats(at, ['😭', '🧅', '💧']); }
    else if (kind === 'bonk') { lot('26bd', 'pl-ball', 2000, '⚽'); ov(`<i class="pl-stars">${parts('pl-star', 3)}</i>`, 2700); floats(at, ['💫', '⚽', '😵']); }
    else if (kind === 'splash') { lot('1f30a', 'pl-wave', 1100, '🌊'); ov(`<i class="pl-wet">${parts('pl-spray', 6)}${parts('pl-drop', 5)}<b class="pl-puddle"></b></i>`, 3200); floats(at, ['💦', '🌊', '🥶']); }
    else if (kind === 'gen') floats(at, [e, '✨', mood === 'sad' ? '😵' : '😊']);
    else if (kind === 'tomato') { ov(SPLAT('#e5352b', '#ffd1c9'), 3200); floats(at, ['😭', '🍅', '😤']); }
    else if (kind === 'cake') { ov(SPLAT('#fff6ee', '#ff9ac2', true), 3200); floats(at, ['😭', '🎂', '😤']); }
    else if (kind === 'pizza') { ov(SPLAT('#f7c04a', '#e5352b'), 3000); floats(at, ['😩', '🍕', '😤']); }
    else if (kind === 'pop') { floats(at, ['🎉', '✨', '🎊']); U.confetti && U.confetti(0.4); }
    else if (kind === 'love') floats(at, ['❤️', '💕', '🌸', '💖']);
    else if (kind === 'clap') floats(at, ['👏', '✨', '👏']);
    else if (kind === 'cheer') floats(at, ['💪', '🔥', '⭐']);
    else if (kind === 'yum') { ov('<i class="pl-crumbs"></i>', 1600); floats(at, ['😋', '🤤', '✨']); }
    else if (kind === 'ice') { ov('<i class="pl-frost"></i>', 2800); floats(at, ['🥶', '❄️', '😖']); }
    else if (kind === 'zap') { ov('<i class="pl-zap"></i>', 700); floats(at, ['😵', '⚡', '💫']); }
    else if (kind === 'bee') { lot('1f41d', 'pl-orbit', 2800); floats(at, ['😖', '😣']); }
    else if (kind === 'rain') { lot('1f327_fe0f', 'pl-cloud', 3000); ov('<i class="pl-drops"></i>', 3000); floats(at, ['😢']); }
    else if (kind === 'spider') { lot('1f577_fe0f', 'pl-thread', 2600); floats(at, ['😱', '😨']); }
    else if (kind === 'boo') { lot('1f47b', 'pl-boo', 1500); floats(at, ['😱', '‼️']); }
    else if (kind === 'bomb') {
      const b = document.createElement('div');
      b.className = 'pl-boom';
      b.style.left = at.x + 'px';
      b.style.top = at.y + 'px';
      document.body.appendChild(b);
      if (A.Lot) A.Lot.play(b, '1f4a5', { loop: false, speed: 1.6, detached: true, once: () => b.remove() });
      setTimeout(() => b.remove(), 2000);
      ov('<i class="pl-soot"></i>', 2600);
      floats(at, ['😵', '💫', '⭐']);
    }
  };

  /* ---------- what was thrown at me: a scene, once, when I next open the app ---------- */
  // per circle (priv is too): a throw seen in one circle never hides an older one in another
  const seenKey = () => V.circleKey('throwsSeen');
  const seenAt = () => {
    const a = U.store.get(seenKey(), '') || '';
    const b = (S.priv && S.priv.throwsSeen) || '';
    return a > b ? a : b;
  };
  const markSeen = (t) => {
    U.store.set(seenKey(), t);
    if (D.canWrite() && t > ((S.priv && S.priv.throwsSeen) || '')) D.privUpdate((c) => Object.assign(c, { throwsSeen: t })).catch(() => {});
  };
  P.received = () => {
    const since = seenAt();
    return [...(S.throws || new Map()).values()].filter((t) => t.to === S.me && t.by !== S.me && S.members.has(t.by) && String(t.at) > since).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  };
  let scene = false;
  P.checkReceived = () => {
    if (scene || !S.loaded.throws || !S.loaded.priv || (S.members.get(S.me) || {}).noThrows) return;
    const list = P.received();
    // the first time here: what came before stays in «الجديد ليك», the scenes start from now
    if (!seenAt()) return markSeen(list.length ? list[list.length - 1].at : U.nowIso());
    if (!list.length) return;
    if (V.sheets.length || (A.R && A.R.isOpen())) return;
    scene = true;
    setTimeout(() => {
      if (V.takeAuto()) P.scene(list);
      else scene = false;
    }, 700);
  };
  P.scene = (list) => {
    const names = ITEM_NAME();
    const shown = list.slice(-6);
    const box = document.createElement('div');
    box.className = 'pl-scene';
    box.innerHTML = `<div class="pl-sc-in" role="dialog" aria-label="${L('اللي اترمى عليك', 'What was thrown at you', 'ما رُمي عليك')}">
      <b class="pl-sc-t">${L('وانت مش هنا…', 'While you were away…', 'وأنت غائب…')}</b>
      <div class="pl-sc-from" aria-hidden="true"></div>
      <div class="pl-sc-me"><div class="pl-st">${P.mascot(S.me, 'scene')}</div></div>
      <p class="pl-sc-cap" aria-live="polite"></p>
      <div class="pl-sc-acts" hidden></div>
      <button class="pl-sc-skip">${L('تخطّي', 'Skip', 'تخطَّ')}</button></div>`;
    document.body.appendChild(box);
    if (A.Lot) A.Lot.mount(box);
    const me = box.querySelector('.pl-st');
    const cap = box.querySelector('.pl-sc-cap');
    const fromBox = box.querySelector('.pl-sc-from');
    let i = 0, skip = false;
    const end = () => {
      markSeen(list[list.length - 1].at);
      const who = [...new Set(list.map((t) => t.by))].slice(0, 2);
      const sum = `${[...new Set(shown.map((t) => glyph(P.item(t.it, t)[1])))].join(' ')} ${L('من', 'from', 'من')} ${who.map((u) => D.name(u)).join(L(' و', ' & ', ' و'))} — `;
      cap.textContent = sum + (list.length > shown.length ? L(`و${L.num(list.length - shown.length)} كمان — عايز ترد؟`, `and ${list.length - shown.length} more — throw something back?`, `و${L.num(list.length - shown.length)} غيرها — أتريد الرد؟`) : L('عايز ترد؟ 😏', 'Throw something back? 😏', 'أتريد الرد؟ 😏'));
      const acts = box.querySelector('.pl-sc-acts');
      acts.hidden = false;
      acts.innerHTML = who.map((u, n) => `<button class="btn ${n === 0 ? 'gold' : 'ghost'}" data-back="${esc(u)}">${L(`ردّ على ${esc(D.name(u))}`, `Back at ${esc(D.name(u))}`, `ردّ على ${esc(D.name(u))}`)}</button>`).join('') + `<button class="btn ghost" data-ok>${L('تمام', 'OK', 'حسنًا')}</button>`;
      box.querySelector('.pl-sc-skip').hidden = true;
    };
    const next = () => {
      if (skip || !box.isConnected) return;
      if (i >= shown.length) return end();
      const t = shown[i++];
      const item = P.item(t.it, t);
      const g = glyph(item[1]);
      fromBox.innerHTML = `<span class="pl-st sm">${P.mascot(t.by, 'scene-from')}</span><small>${esc(D.name(t.by))}</small>`;
      if (A.Lot) A.Lot.mount(fromBox);
      cap.textContent = L(`${names[t.it] || ''} ${g} من ${D.name(t.by)}`, `${names[t.it] || ''} ${g} from ${D.name(t.by)}`, `${names[t.it] || ''} ${g} من ${D.name(t.by)}`);
      setTimeout(() => fly(item[1], fromBox, me).then((at) => {
        P.effect(me, t.it, at, null, t);
        // the longer effects play out before the next thing comes
        setTimeout(next, { egg: 2700, ufo: 2900, crown: 2300, onion: 2400, drum: 2300, splash: 2000, bonk: 1900, ring: 1900, sip: 1900, magic: 1900 }[item[3]] || 1500);
      }), 400);
    };
    box.addEventListener('click', (e) => {
      const back = e.target.closest('[data-back]');
      if (back) {
        box.remove();
        scene = false;
        return P.throwSheet(back.dataset.back);
      }
      if (e.target.closest('[data-ok]')) {
        box.remove();
        scene = false;
      }
      if (e.target.closest('.pl-sc-skip')) {
        skip = true;
        end();
      }
    });
    setTimeout(next, 500);
  };
  /* Throw at one person (from the scene's «ردّ», or a member's menu). */
  P.throwSheet = (to) => {
    if (!P.canThrowAt(to)) return U.toast(L('مينفعش ترمي عليه حاجة دلوقتي', 'You can’t throw at them now', 'لا يمكنك الرمي عليه الآن'));
    const names = ITEM_NAME();
    const have = (n) => L(`معاك ${L.num(n)} ورقة`, `You have ${n} sheets`, `لديك ${L.num(n)} ورقة`);
    const coins = P.coins();
    /* Turning off one-tap throws adds a confirmation button. A tap selects a thing, and the button
       «ارمي 🍅 على ⁨سارة⁩» throws it (again and again while it stays lit).
       The lit thing starts as the one last picked here or on the members' card (`throwPick`) when I can pay for it. */
    const one = P.oneTap();
    let sel = !one && P.ITEMS.some((x) => x[0] === pick && coins >= x[2]) ? pick : '';
    const tile = ([id, e, price]) => `<button class="ti${coins < price ? ' poor' : ''}${id === sel ? ' on' : ''}" data-it="${id}" data-p="${price}" aria-label="${esc(names[id])}"${one ? '' : ` aria-pressed="${id === sel}"`}><span class="ti-e">${glyph(e)}</span><span class="ti-n" aria-hidden="true">${esc(names[id])}</span><small><span class="coin sm">📄</span>${L.num(price)}</small></button>`;
    // circle-r2-7: the same tiles in the same order, under two small headings: the friendly ones (the friend's
    // character is happy) first, then the pranks (it is sad); they ran together as one wall of 25
    const group = (mood, title) => `<section class="ts-g ${mood}"><h4 class="ts-h">${title}</h4><div class="throw-items">${P.ITEMS.filter((x) => x[4] === mood).map(tile).join('')}</div></section>`;
    const nm = esc(D.name(to));
    const goLabel = (id) => {
      if (!id) return L('اختار حاجة ترميها', 'Pick something to throw', 'اختر شيئًا لترميه');
      const e = glyph(P.item(id)[1]);
      return L(`ارمي ${e} على ⁨${nm}⁩`, `Throw ${e} at ⁨${nm}⁩`, `ارمِ ${e} على ⁨${nm}⁩`);
    };
    const foot = one ? '' : `<div class="row-btns pin ts-foot"><button type="button" class="btn full ts-go" data-ts-go${sel ? '' : ' disabled'}><span class="ts-go-t">${goLabel(sel)}</span></button></div>`;
    const throwIt = (body, it) => {
      const st = body.querySelector('.ts-to .pl-st');
      const sh = body.closest('.sheet');
      // a thing low in the list, with the friend scrolled out of sight: back up to them first, then throw
      if (sh && st && sh.scrollTop > 0 && st.getBoundingClientRect().top < sh.getBoundingClientRect().top + 60) {
        sh.scrollTo({ top: 0, behavior: 'smooth' });
        return setTimeout(() => P.throwAt(to, it, st), 380);
      }
      P.throwAt(to, it, st);
    };
    const light = (body, id) => {
      sel = id;
      for (const b of body.querySelectorAll('.ti[data-it]')) {
        b.classList.toggle('on', b.dataset.it === id);
        b.setAttribute('aria-pressed', String(b.dataset.it === id));
      }
      const go = body.querySelector('.ts-go');
      if (go) {
        go.disabled = !id;
        go.querySelector('.ts-go-t').textContent = goLabel(id);
      }
    };
    const api = V.sheet({
      // circle-r4-4: the friend's name isolated (⁨…⁩) inside the Arabic title
      title: L(`ارمي حاجة على ⁨${nm}⁩`, `Throw something at ⁨${nm}⁩`, `ارمِ شيئًا على ⁨${nm}⁩`),
      html: `<div class="ts${one ? '' : ' two'}"><div class="ts-to"><span class="pl-st">${P.mascot(to, 'sheet')}</span></div>
        <p class="muted sm"><span class="coin sm">📄</span> <span class="ts-n">${have(coins)}</span></p>
        ${group('happy', L('حاجات حلوة', 'Nice things', 'أشياء لطيفة'))}${group('sad', L('مقالب', 'Pranks', 'مقالب'))}</div>${foot}`,
      // after a throw (or pages read meanwhile): the count and the things I can't pay for follow, in place (a
      // re-draw would cut the effect on the character short)
      onData: (body) => {
        const n = P.coins();
        const c = body.querySelector('.ts-n');
        if (c) c.textContent = have(n);
        for (const b of body.querySelectorAll('.ti[data-p]')) b.classList.toggle('poor', n < +b.dataset.p);
      },
      onMount: (body) =>
        body.addEventListener('click', (e) => {
          if (e.target.closest('[data-ts-go]')) return sel && throwIt(body, sel);
          const b = e.target.closest('[data-it]');
          if (!b) return;
          if (one) return throwIt(body, b.dataset.it);
          // a thing I can't pay for yet says how many pages it needs (as a throw of it would) and is not lit
          if (P.item(b.dataset.it)[2] > P.coins()) return P.throwAt(to, b.dataset.it);
          pick = b.dataset.it;
          U.store.set('throwPick', pick);
          light(body, pick);
        }),
    });
    return api;
  };

  /* ---------- the weekly boss ---------- */
  // [code, name, its line]: a new one every Saturday, in turn
  const MONSTERS = () => [
    ['1f40d', L('ثعبان التأجيل', 'The Procrastination Snake', 'ثعبان التسويف'), L('بيوشوشك «بكره أقرا»', 'whispers "I\'ll read tomorrow"', 'يهمس لك «سأقرأ غدًا»')],
    ['1f47e', L('فضائي التشتت', 'The Distraction Alien', 'فضائي التشتت'), L('كل شوية يفتحلك تطبيق تاني', 'keeps opening another app', 'يفتح لك تطبيقًا آخر كل حين')],
    ['1f479', L('غول الملل', 'The Boredom Ogre', 'غول الملل'), L('بيخلّي كل صفحة شبه اللي قبلها', 'makes every page feel the same', 'يجعل كل صفحة تشبه سابقتها')],
    ['1f47b', L('شبح السهر', 'The Late-Night Ghost', 'شبح السهر'), L('بينيّمك والكتاب على وشك', 'puts you to sleep with the book on your face', 'ينيمك والكتاب على وجهك')],
    ['1f996', L('ديناصور الكسل', 'The Lazy Dinosaur', 'ديناصور الكسل'), L('تقيل وبطيء وعايزك زيه', 'slow and heavy and wants you the same', 'ثقيل بطيء ويريدك مثله')],
    ['1f916', L('روبوت الإشعارات', 'The Notification Robot', 'روبوت الإشعارات'), L('تن تن تن… كل دقيقة', 'ding ding ding… every minute', 'تن تن تن… كل دقيقة')],
    ['1f419', L('أخطبوط الموبايل', 'The Phone Octopus', 'أخطبوط الهاتف'), L('بتمن إيدين ماسك تمن موبايلات', 'eight arms, eight phones', 'بثماني أذرع يمسك ثمانية هواتف')],
    ['1f480', L('جمجمة النسيان', 'The Forgetting Skull', 'جمجمة النسيان'), L('بتمسح اللي قريته امبارح', "erases what you read yesterday", 'تمحو ما قرأته أمس')],
  ];
  const WEAPONS = ['📚', '🔥', '🪄', '💣'];
  P.weekIndex = (ws) => Math.round((U.parseD(ws) - U.parseD('2026-01-03')) / (7 * 864e5)); // weeks since a Saturday
  P.monster = (ws) => {
    const m = MONSTERS();
    return m[((P.weekIndex(ws) % m.length) + m.length) % m.length];
  };
  /* The boss card's state: health = the circle's weekly goal; hits = pages this week (in the app or on paper). */
  P.boss = (ws = U.weekStart()) => {
    const goal = G.weekGoal(ws); // smaller in a week with days off
    const hits = D.memberIds().map((u) => ({ u, n: G.weekPagesOf(u, ws).pages })).sort((a, b) => b.n - a.n);
    const total = hits.reduce((s, x) => s + x.n, 0);
    return { ws, goal, hits, total, hp: Math.max(0, goal - total), dead: total >= goal, mon: P.monster(ws) };
  };
  /* circle-r6-2: the number on the health bar says it is the health left («باقي ٢٦١ من ٣٠٠»), as the red bar shows;
     a bare «٢٦١ من ٣٠٠» was read as the hits (or, in the small bold face, as «٢١») */
  // circle-r7-7: a beaten boss's line says its health is gone (a lone «٠» in «باقي ٠ من ٣٠٠» read as a dot)
  const hpTxt = (hp, goal) => (hp > 0 ? L(`باقي ${L.of(hp, goal)}`, `${L.of(hp, goal)} left`, `بقي ${L.of(hp, goal)}`) : L('خلصت صحته', 'No health left', 'نفدت صحته'));
  // n67 area 6 r1 #4: `head` = the planners' small ✏️ «غيّر الهدف» pill, beside «؟» in the header
  // n67 area 6 r2 #1: it sits in the header row's end group beside «فاضل ٦ أيام» (`.ar-te`), never on the stage under it
  // n67 area 6 r3 #11: «فاضل ٦ أيام» left the header for a small pill at the end of the health bar's row (`.ar-hpr`,
  // `.ar-left`), in every language: in English and فصحى at 360px the one-row header would wrap; the ✏️ keeps the row's end
  P.bossCard = (extra, head = '') => {
    const b = P.boss();
    const [code, name, line] = b.mon;
    const today = U.today();
    const daysLeft = Math.max(1, U.diffDays(today, U.addDays(b.ws, 6)) + 1);
    const max = Math.max(1, b.hits[0] ? b.hits[0].n : 1);
    /* circle-r5-6: each hit is under its character (the top one crowned); the list under the scene holds only the
       hitters past the eighth, so no hit shows twice */
    const party = b.hits.slice(0, 8);
    // keyed: on another tab the page's re-draw replaces this card instead of reusing it (with a replay still in it)
    return `<section class="card cweek boss${b.dead ? ' dead full' : ''}" data-ws="${b.ws}" data-key="boss-card">
      <div class="arena" data-total="${b.total}" data-goal="${b.goal}">
        <div class="ar-stars"></div>
        <div class="ar-plate">
          ${/* n68 الحلقة ٣٢ (owner: «we remove the words «زعيم الأسبوع»»): the head shows the monster's name only; the
             title is still read out (`.vh`) */ ''}<div class="ar-t"><span><span class="vh">${L('زعيم الأسبوع:', 'Boss of the week:', 'زعيم الأسبوع:')} </span><b>${esc(name)}</b>${V.setHelp('boss')}</span>${head ? `<span class="ar-te">${head}</span>` : ''}</div>
          <div class="ar-hpr"><div class="ar-hp"><i class="lag" style="width:${(b.hp / b.goal) * 100}%"></i><i class="now" style="width:${(b.hp / b.goal) * 100}%"></i><span class="seg"></span><b>${hpTxt(b.hp, b.goal)}</b></div><small class="ar-left">${b.dead ? L('اتهزم! 🎉', 'Defeated! 🎉', 'هُزم! 🎉') : L(`فاضل ${L.count(daysLeft, 'day')}`, `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`, `بقي ${L.count(daysLeft, 'day', 'nom')}`)}</small></div>
        </div>
        <div class="ar-floor"></div>
        <div class="ar-mon"><i class="lot" data-lot="${code}" data-key="boss-${b.ws}"></i></div>
        ${b.dead ? '' : `<p class="ar-say" dir="auto">${esc(line)}</p>`}
        ${b.dead ? `<div class="ar-win"><i class="lot" data-lot="1f381" data-key="boss-gift" data-fb="🎁"></i><b>${L(`هزمنا ${esc(name)}!`, `We beat ${esc(name)}!`, `هزمنا ${esc(name)}!`)}</b><span class="ar-prize" dir="ltr">+${L.num(G.XP.boss)} XP</span><small>${L('لكل اللي شارك بصفحاته', 'For everyone who read a page', 'لكل من ساهم بصفحاته')}</small></div>` : ''}
        <div class="ar-party${party.length > 5 ? ' many' : ''}">${party.map((x, i) => `<div class="ar-mate${x.n ? ' pb-hit' : ' idle'}" data-uid="${esc(x.u)}" data-w="${WEAPONS[i % WEAPONS.length]}"${x.n ? ` data-act="pb-week" data-who="${esc(x.u)}" data-ws="${b.ws}" role="button" tabindex="0"` : ''}><span class="pl-st sm">${P.mascot(x.u, 'boss')}${i === 0 && x.n ? '<i class="ar-crown" aria-hidden="true">👑</i>' : ''}</span><b dir="auto">${x.u === S.me ? L('إنت', 'You', 'أنت') : esc(D.name(x.u))}</b>${x.n ? `<small class="ar-n">${/* n67 area 6 r1 #5: no ‹ after the hit (it read as «more»); the tap stays */ L.signed(-x.n)}</small>` : `<small>${L('لسه', 'not yet', 'ليس بعد')}</small>`}</div>`).join('')}</div>
      </div>
      ${b.dead ? `<button class="btn gold full" data-go="books">${L('نكمّل القراية', 'Keep reading', 'نواصل القراءة')}</button>` : ''}
      <div class="ar-board">${b.hits.slice(party.length).filter((x) => x.n).map((x, i) => `<div class="ar-row pb-hit" data-act="pb-week" data-who="${esc(x.u)}" data-ws="${b.ws}" role="button" tabindex="0"><span class="rk">${L.num(i + party.length + 1)}</span>${D.avatar(x.u, 'xs')}<b dir="auto">${x.u === S.me ? L('إنت', 'You', 'أنت') : esc(D.name(x.u))}</b><span class="bb"><i style="width:${(x.n / max) * 100}%"></i></span><small>${L.signed(-x.n)}${V.pbGo ? V.pbGo() : ''}</small></div>`).join('')}</div>
      ${extra || ''}
    </section>`;
  };

  /* Opening the boss card (coming to the screen, not a re-draw of it): the week so far, replayed — the monster
     starts at full health and everyone hits it once with their pages, from the smallest hit to the biggest. A tap
     on the arena skips to the end. */
  let replaying = false, shownFor = null, replayStop = null;
  V.after = V.after || [];
  V.after.push((scr) => {
    const card = scr.querySelector('.cweek.boss');
    if (replaying && replayStop && (!card || shownFor !== V.state)) replayStop(); // another tab or screen: stop it now
    if (!card || replaying) return;
    if (shownFor === V.state) return; // the same visit: data came in and the screen drew itself again
    shownFor = V.state;
    if (V.state.route === 'circle' && A.Use) A.Use.hit('boss.open'); // the arena's card, not Today's small one
    const b = P.boss(card.dataset.ws);
    const seq = b.hits.filter((x) => x.n > 0).reverse();
    if (!seq.length || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // wait until it's on screen
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      if (card.isConnected) replay(card, b, seq);
    }, { threshold: 0.6 });
    io.observe(card.querySelector('.arena') || card);
  });
  P._replaying = () => replaying;
  // usage.js: any tap on the boss card (the arena, the party, its buttons)
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('.cweek.boss') && A.Use) A.Use.hit('boss.tap');
  }, true);
  /* The boss replay or the «beaten» moment after it is on screen: a level-up or a «first time» sheet waits (P.busy). */
  let winUntil = 0;
  P.busy = () => replaying || (Date.now() < winUntil && !!document.querySelector('.cweek.boss .arena'));
  function replay(card, b, seq) {
    const arena = card.querySelector('.arena');
    if (!arena) return;
    replaying = true;
    // the screen may draw itself again meanwhile (data coming in): it leaves the arena alone until the end
    arena.setAttribute('data-rt-skip', '');
    arena.setAttribute('data-rt-replay', '');
    let hp = b.goal;
    const setHp = (now) => {
      const w = (Math.max(0, hp) / b.goal) * 100 + '%';
      arena.querySelector('.ar-hp .now').style.width = w;
      if (now) arena.querySelector('.ar-hp .lag').style.width = w;
      arena.querySelector('.ar-hp b').textContent = hpTxt(Math.max(0, hp), b.goal);
    };
    // everyone waits (dimmed) until their turn; the hit's number flies off the monster (the ranked list keeps it)
    const mates = [...arena.querySelectorAll('.ar-mate')];
    for (const m of mates) m.classList.add('wait');
    setHp(true);
    const tag = document.createElement('div');
    tag.className = 'ar-replay';
    tag.textContent = L('الأسبوع لحد دلوقتي ⏩', 'The week so far ⏩', 'الأسبوع حتى الآن ⏩');
    arena.appendChild(tag);
    const gap = U.clamp(Math.round(3200 / seq.length), 380, 750);
    let i = 0, stop = false;
    const finish = () => {
      if (!replaying) return;
      stop = true;
      replaying = false;
      tag.remove();
      if (!arena.isConnected) document.querySelectorAll('.boss-fx').forEach((x) => x.remove()); // left the screen: nothing keeps flying
      for (const m of mates) m.classList.remove('wait');
      hp = b.hp;
      setHp(true);
      if (b.dead && arena.isConnected) winUntil = Date.now() + 4500; // the monster goes down, then the prize: a moment of its own
      const mon = arena.querySelector('.ar-mon');
      const done = () => {
        arena.removeAttribute('data-rt-skip');
        arena.removeAttribute('data-rt-replay');
        if (arena.isConnected) V.render(); // catch up with anything that came in meanwhile
      };
      if (b.dead && mon && arena.isConnected) {
        mon.classList.add('ko'); // down it goes, then the prize
        setTimeout(done, 700);
      } else done();
    };
    arena.addEventListener('click', () => {
      if (replaying && A.Use) A.Use.hit('boss.skip'); // usage.js: a tap skipped the replay
      finish();
    }, { once: true });
    replayStop = () => {
      finish();
      document.querySelectorAll('.boss-fx').forEach((x) => x.remove());
    };
    const step = () => {
      if (stop) return;
      if (!arena.isConnected) return finish();
      if (i >= seq.length)
        return setTimeout(() => {
          if (replaying && !stop && arena.isConnected && A.Use) A.Use.hit('boss.end'); // usage.js: watched to its end
          finish();
        }, 500);
      const h = seq[i++];
      hit(arena, h.u, h.n, () => {
        hp -= h.n;
        setHp();
        const m = arena.querySelector(`.ar-mate[data-uid="${CSS.escape(h.u)}"]`);
        if (m) m.classList.remove('wait');
      });
      setTimeout(step, gap);
    };
    setTimeout(step, 450);
  }
  function hit(arena, uid, n, done) {
    const mon = arena.querySelector('.ar-mon');
    const mate = arena.querySelector(`.ar-mate[data-uid="${CSS.escape(uid)}"]`) || arena.querySelector('.ar-party');
    if (!mon || !mate) return done && done();
    const w = mate.dataset.w || '📚';
    mate.classList.remove('jump');
    void mate.offsetWidth;
    mate.classList.add('jump');
    fly(w, mate.querySelector('.pl-st') || mate, mon.querySelector('.lot') || mon, 460, 'boss-fx').then((at) => {
      if (!arena.isConnected) return; // the screen moved on meanwhile
      done && done();
      const boom = document.createElement('div');
      boom.className = 'pl-boom boss-fx';
      boom.style.left = at.x + 'px';
      boom.style.top = at.y + 'px';
      document.body.appendChild(boom);
      if (A.Lot) A.Lot.play(boom, '1f4a5', { loop: false, speed: 1.8, detached: true, once: () => boom.remove() });
      setTimeout(() => boom.remove(), 1500);
      mon.classList.remove('hit');
      void mon.offsetWidth;
      mon.classList.add('hit');
      arena.classList.remove('shake');
      void arena.offsetWidth;
      arena.classList.add('shake');
      const d = document.createElement('div');
      d.className = 'ar-dmg';
      d.innerHTML = `<small dir="auto">${esc(uid === S.me ? L('إنت', 'You', 'أنت') : D.name(uid))}</small>${L.signed(-n)}`;
      const r = arena.getBoundingClientRect();
      d.style.left = at.x - r.left + 'px';
      d.style.top = at.y - r.top - 30 + 'px';
      arena.appendChild(d);
      setTimeout(() => d.remove(), 1000);
      vib(18);
    });
  }

  /* ---------- hooks ---------- */
  const celebrate = V.celebrate;
  V.celebrate = () => {
    celebrate();
    if (!['members', 'throws', 'priv'].every((k) => S.loaded[k]) || !D.joined()) return;
    P.saveChick();
    P.checkUnlocks();
    P.checkReceived();
  };
  // a member's menu: throw something at them
  if (V.addMemberMenu) V.addMemberMenu((uid) => (P.canThrowAt(uid) ? { ic: 'sparkle', t: L(`ارمي حاجة على ⁨${esc(D.name(uid))}⁩ 😄`, `Throw something at ⁨${esc(D.name(uid))}⁩ 😄`, `ارمِ شيئًا على ⁨${esc(D.name(uid))}⁩ 😄`), fn: () => P.throwSheet(uid) } : null));
})();
