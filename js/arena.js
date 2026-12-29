/* «الملعب»: ONE game, many skins (notes73 r9, the owner's rule: whatever is done in one scene is done in every other,
   only the shapes and the movement differ).

   This file owns all a finger or an eye learns: the parts and their order, the head, the bar and its quarters, the
   bubble, «what is next», the readers, the main button, the tray and its limits, today's marks, the group moment, the
   win, the record, the replay, the words' places, the demo. The circle's week is the game's data (P.boss below).
   A scene is a SKIN: art, movement and words. It never adds a control, a number or a rule.

   Arena.add({
     id, label(),          saved as the scene's id; its name in Settings
     fills,                the bar fills and numbers read +N (a garden) / it drains and they read −N (a boss)
     back(o), art(o),      still pictures behind everything / of the thing itself. Drawn once a week and theme
     figure(o)?,           what moves by itself in it (a Lot), drawn with the card
     quarters(n, goal, was)?  the four quarters as html, when they are not part of `art`. was = quarters down before
                           this hit (the ones between change now, in motion)
     step(fig, o)?         `art` follows {q, f, g, was}: quarters passed, share of the next one, share of the goal
     spots                 eight [x, y] in % of the thing's box: where what is given today stays
     things                {alarm, tomato, egg, cake, bomb} (the five ids stored, the same in every skin) →
                           {pic (emoji or svg), name(), says(), mark (svg)?, puff: [emoji]?}
     life                  what one sheet changes by one (emoji): in the tray's «📄 = ±1»
     held                  my waiting pages (emoji or svg): over my head, on the button and in the air
     ammo                  what each reader sends in the replay: [emoji]
     send(x)?              my pages on their way: x = {arena, from, to, n, size} → a promise of the point they land on
     burst(x)              something landed: x = {arena, at, size, it}
     bits(q)               what flies when quarter q is passed: [svg or emoji]
     gang()                the drawing of the group moment
     beaten?()             what is drawn over the thing once the week is won (it stays on the stage in every skin)
     mini(b), thumb(fx)    Today's small picture / the still in Settings
     cell(o)               a week in the record, o = {b, dead, now}
     badges?, badgeTip?, family?   other names for the boss's badges
     w(b)                  every word: see the two skins, the keys are the same
   })
   An unknown saved scene is the first skin. Tests: one-game.js runs the same script once per skin. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const P = A.Play;
  const { esc, icon } = U;
  const Ar = (A.Arena = {});
  const vib = (ms) => U.buzz(ms);
  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pc = (n, goal) => (U.clamp(n, 0, goal) / goal) * 100;
  const restart = (el, cls) => {
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  };

  Ar.skins = [];
  Ar.add = (skin) => Ar.skins.push(skin);
  Ar.skin = (id) => Ar.skins.find((k) => k.id === id) || Ar.skins[0];
  // the scene on this phone for me (exp-garden.js keeps the choice)
  Ar.current = () => (A.ExpGarden ? A.ExpGarden.skin() : Ar.skins[0]);
  Ar.help = (id) => {
    const k = Ar.skins.find((x) => x.id === id);
    return k && (() => k.w(P.boss()).help);
  };

  /* ---------- the week: the same for every skin ---------- */
  P.weekIndex = (ws) => Math.round((U.parseD(ws) - U.parseD('2026-01-03')) / (7 * 864e5)); // weeks since a Saturday
  Ar.turn = (ws) => ((P.weekIndex(ws) % 8) + 8) % 8; // eight monsters, eight pots, in turn
  /* goal = the circle's weekly goal; hits = pages this week (in the app or on paper); thrown = what the week's throws
     added (G.bossThrown). total = both, for every face of the week; hp = what is left. */
  P.boss = (ws = U.weekStart()) => {
    const goal = G.weekGoal(ws);
    const hits = D.memberIds().map((u) => ({ u, n: G.weekPagesOf(u, ws).pages })).sort((a, b) => b.n - a.n);
    const read = hits.reduce((s, x) => s + x.n, 0);
    const { total: thrown } = G.bossThrown(ws);
    const total = read + thrown;
    return { ws, goal, hits, read, thrown, total, hp: Math.max(0, goal - total), dead: total >= goal };
  };
  /* How many quarters of `goal` n passed (4 = done), and how far it is into the next one. */
  Ar.quarter = (n, goal) => {
    const x = Math.max(0, (4 * n) / Math.max(1, goal));
    return x >= 4 ? { q: 4, f: 0 } : { q: Math.floor(x), f: x - Math.floor(x) };
  };
  const quarter = Ar.quarter;
  // pages until the next quarter
  Ar.toNext = (b) => Math.max(1, Math.ceil((b.goal * (quarter(b.total, b.goal).q + 1)) / 4 - b.total));

  /* My pages since this phone last spent them wait in my hand. The number is already true for everyone; only my part
     of the show (the quarters, a finishing blow) waits for my tap. Nothing waits once the goal was reached without it. */
  const landKey = () => V.circleKey('bossLand');
  const landed = (ws) => { const x = U.store.get(landKey(), null); return x && x.ws === ws ? +x.n || 0 : 0; };
  const mineOf = (b) => (b.hits.find((x) => x.u === S.me) || { n: 0 }).n;
  P.bossBlow = (b = P.boss()) => {
    const n = Math.max(0, mineOf(b) - landed(b.ws));
    return b.total - n >= b.goal ? 0 : n;
  };

  /* The tray: what I can still give. Mine on their way (P.onWay, play.js) count before S.throws has them. */
  const TRAY = ['alarm', 'tomato', 'egg', 'cake', 'bomb'];
  Ar.TRAY = TRAY;
  const DAY = 5; // a day each, inside the 30
  P.bossTray = (b = P.boss()) => {
    const { cap, left: free } = G.bossThrown(b.ws);
    const sum = P.onWay('boss').reduce((n, x) => n + x.price, 0);
    const { all, each } = P.thrownToday('boss');
    const left = Math.max(0, free - sum);
    return { cap, left, used: cap - left, way: sum, coins: P.coins(),
      state: !cap || b.dead ? 'off' : !left ? 'full' : each >= DAY || all >= P.MAX_DAY ? 'day' : 'open' };
  };

  /* A game = where the week comes from and where a tap goes: the circle's (live), or made-up readers (a demo). */
  const live = {
    b: () => P.boss(), blow: (b) => P.bossBlow(b), tray: (b) => P.bossTray(b),
    skin: () => Ar.current(),
    can: () => D.canWrite() && D.joined(),
    given: (b) => { const today = U.today(); return G.bossThrown(b.ws).list.filter((x) => x.day === today).map((x) => ({ id: x.id, it: x.t.it, t: x.t, e: D.mark(x.t.by) })); },
    last: (b) => { const x = G.bossThrown(b.ws).list.filter((y) => y.n).pop(); return x && x.t.it; },
    name: (x) => (x.u === S.me ? L('إنت', 'You', 'أنت') : D.name(x.u)),
    isMe: (u) => u === S.me,
    land: (b) => U.store.set(landKey(), { ws: b.ws, n: mineOf(b) }),
    arena: () => document.querySelector('#screen .cweek.arc .arena'),
    draw: () => V.render(),
    read: () => V.readMine(),
    ready: () => navigator.onLine !== false && D.fresh(), // an old copy could miss that the limit is used up
    give: (it) => {
      const id = P.reserve('boss', it);
      return { id, saved: P.saveThrow(id) };
    },
    said: '',
  };
  const gameOf = (el) => (el && el.closest && el.closest('[data-arena-demo]') || {})._game || live;

  /* ---------- the card ---------- */
  const left = (hp, goal, w) => (hp > 0 ? L(`باقي ${L.of(hp, goal)}`, `${L.of(hp, goal)} left`, `بقي ${L.of(hp, goal)}`) : w.none);
  const sg = (k, n) => L.signed(k.fills ? n : -n);
  const pic = (x) => (/^</.test(x) ? x : `<span class="em">${P.glyph(x)}</span>`);
  // a thing by its stored id: this skin's, else (thrown by a newer app) what the throw itself says
  const thing = (k, it, t) => k.things[it] || { pic: P.item(it, t)[1], name: () => P.itemName(it) || '', says: () => '' };
  /* The bar. A boss's: red = what is left, gold behind it = what my tap takes. A garden's: blue = what is in, gold =
     what my tap adds. The number says what is left in both. */
  const bar = (k, hp, wait, goal) => {
    const n = goal - Math.max(0, hp);
    return k.fills ? { now: pc(n - wait, goal), lag: pc(n, goal) } : { now: pc(hp, goal), lag: pc(Math.max(0, hp) + wait, goal) };
  };
  const opts = (b, shown, over) => ({ over, b, ws: b.ws, i: Ar.turn(b.ws), dark: V.isDark(), n: shown, ...quarter(shown, b.goal), g: Math.min(1, shown / b.goal) });
  const box = (k, part, b) => `<div class="ar-${part}" data-fill="${part}" data-k="${k.id}" data-ws="${b.ws}" data-key="${part}-${k.id}-${Ar.turn(b.ws)}-${V.isDark()}" data-rt-skip aria-hidden="true"></div>`;

  // «what is next»: always close, always on the scene
  const nextHtml = (k, b, blow) => {
    const w = k.w(b);
    const q = quarter(b.total - blow, b.goal).q;
    if (blow && quarter(b.total, b.goal).q > q) return `<b>${w.tapNext(quarter(b.total, b.goal).q)}</b>`;
    const n = Ar.toNext(b);
    return `<b>${L.count(n, 'page', 'nom')}</b> ${w.next(quarter(b.total, b.goal).q + 1)}`;
  };
  const isNear = (b) => Ar.toNext(b) <= Math.max(3, b.goal * 0.05);

  // Count only the accepted part of a throw, after the weekly cap. Never
  // present the unconfirmed flight or the price as an individual contribution.
  P.throwShare = (ws, uid = S.me) => {
    const hits = G.bossThrown(ws).list.filter((x) => x.t.by === uid);
    return { hits, total: hits.reduce((n, x) => n + x.n, 0), last: hits.at(-1) };
  };
  const impactLabel = (k) => k.fills ? L('اللي زوّدته', 'You added', 'ما أضفته') :
    L('خصمت من الطاقة', 'Energy you took off', 'خصمت من الطاقة');
  const capNote = () => L('الحلقة وصلت لحدّ الرميات الأسبوعي', 'Weekly throw limit reached', 'بلغت الحلقة حدّ الرميات الأسبوعي');
  const myImpact = (b, k) => {
    const { total, last } = P.throwShare(b.ws);
    if (!last) return '';
    const pages = G.weekPagesOf(S.me, b.ws).pages;
    const when = k.fills ? L('آخر مرة', 'Latest', 'آخر مرة') : L('آخر رمية', 'Last throw', 'آخر رمية');
    const stat = (label, n, mark = '') => `<span>${label}<bdi>${L.num(n)} ${mark}</bdi></span>`;
    return `<button type="button" class="btn ghost bh-mine" data-act="throw-share" data-ws="${b.ws}">
      ${stat(L('صفحاتي', 'My pages', 'صفحاتي'), pages, icon('book'))}
      ${stat(k.fills ? L('هداياي', 'Gifts', 'هداياي') : L('ضرر رمياتي', 'Throw damage', 'أثر رمياتي'), total, pic(k.life))}
      ${stat(when, last.n, pic(k.life))}${icon('fwd', 'flip-rtl')}
      ${last.n ? '' : `<small>${capNote()}</small>`}</button>`;
  };
  V.actions['throw-share'] = (el) => {
    const ws = el.dataset.ws, k = Ar.current(), { hits, total } = P.throwShare(ws);
    V.sheet({ title: L('مساهمتك الأسبوع ده', 'Your impact this week', 'مساهمتك هذا الأسبوع'),
      html: `<div class="bh-list"><button type="button" class="btn ghost full sm" data-act="pb-week" data-who="${esc(S.me)}" data-ws="${ws}">${icon('book')}${L.count(G.weekPagesOf(S.me, ws).pages, 'page')}${icon('fwd', 'flip-rtl')}</button>
      <p><b>${impactLabel(k)} <bdi>${L.num(total)} ${pic(k.life)}</bdi></b> ${L('بالرمي بس', 'from throws only', 'بالرميات فقط')}</p>
      ${hits.some(({ n, t }) => n < P.item(t.it, t)[2]) ? `<p class="muted sm">${capNote()}. ${L('كل رقم هو اللي اتحسب فعلًا من الرمية.', 'Each number shows the actual effect of that throw.', 'كل رقم هو الأثر الفعلي للرمية.')}</p>` : ''}
      ${hits.reverse().map(({ day, t, n }) => {
        const th = thing(k, t.it, t);
        return `<div><span>${pic(th.pic)}</span>${esc(th.name())}<small>${L.dayShort(day)}</small><bdi>${L.num(n)} ${pic(k.life)}</bdi></div>`;
      }).join('')}</div>` });
  };

  function party(g, k, b, blow, demo) {
    const w = k.w(b);
    const eight = b.hits.slice(0, 8);
    const idle = (x) => {
      const n = !demo && b.thrown && P.throwShare(b.ws, x.u).total;
      return n ? `<small class="ar-n"><bdi>${L.num(n)} ${pic(k.life)}</bdi></small>` : `<small>${w.idle}</small>`;
    };
    const act = (x) => `data-act="pb-week" data-who="${esc(x.u)}" data-ws="${b.ws}" role="button" tabindex="0"`;
    const stage = `<div class="ar-party${eight.length > 5 ? ' many' : ''}">${eight.map((x, i) => `<div class="ar-mate${!x.n ? ' idle' : demo ? '' : ' pb-hit'}" data-uid="${esc(x.u)}" data-w="${i % k.ammo.length}"${x.n && !demo ? ' ' + act(x) : ''}>
        <span class="pl-st sm">${P.mascot(x.u, demo ? 'demo' : 'boss', '', x.e)}${i === 0 && x.n ? '<i class="ar-crown" aria-hidden="true">👑</i>' : ''}${blow && g.isMe(x.u) ? `<i class="bh-held" aria-hidden="true">${pic(k.held)}</i>` : ''}</span>
        <b dir="auto">${esc(g.name(x))}</b>${x.n ? `<small class="ar-n">${sg(k, x.n)}</small>` : idle(x)}
      </div>`).join('')}</div>`;
    const max = Math.max(1, b.hits[0]?.n || 0);
    const rows = `<div class="ar-board">${b.hits.slice(8).filter((x) => x.n).map((x, i) =>
      `<div class="ar-row pb-hit" ${act(x)}><span class="rk">${L.num(i + 9)}</span>${D.avatar(x.u, 'xs')}<b dir="auto">${esc(g.name(x))}</b><span class="bb"><i style="width:${(x.n / max) * 100}%"></i></span><small>${sg(k, x.n)}${V.pbGo ? V.pbGo() : ''}</small></div>`).join('')}</div>`;
    return { stage, rows };
  }

  /* What was given today (clean every morning), the newest eight, each with its giver's animal. */
  const marks = (g, k, b, fresh) => {
    const list = g.given(b), more = list.length - 8;
    return list.map((x, i) => [x, i]).slice(-8).map(([x, i]) => {
      const [l, t] = k.spots[i % 8], th = thing(k, x.it, x.t);
      return `<span class="bh-sp it-${esc(x.it)}${x.id === fresh ? ' new' : ''}" data-key="sp-${esc(x.id)}" style="left:${l}%;top:${t}%">${th.mark ? `<svg viewBox="-17 -17 34 38">${th.mark}</svg>` : `<i>${pic(th.pic)}</i>`}<b>${esc(x.e)}</b></span>`;
    }).join('') + (more > 0 ? `<span class="bh-more">+${L.num(more)}</span>` : '');
  };

  function tray(g, k, b) {
    const t = g.tray(b), w = k.w(b);
    if (!g.can() || t.state === 'off') return '';
    const note = { full: w.full, day: w.day }[t.state];
    const tile = (id) => {
      const price = P.item(id)[2], th = k.things[id];
      return `<button type="button" class="bh-t${price > t.coins || price > t.left ? ' poor' : ''}" data-act="boss-throw" data-it="${id}" aria-label="${esc(w.giveOne(th.name(), price))}"><span class="bh-e" aria-hidden="true">${pic(th.pic)}</span><small aria-hidden="true"><span class="coin sm">📄</span>${L.num(price)}</small></button>`;
    };
    return `<div class="bh-tray" role="group" aria-label="${w.trayAria}">
      <div class="bh-h"><b>${w.tray}</b><span class="bh-rate" role="img" aria-label="${w.rate}"><bdi>📄</bdi><i>=</i><bdi>${sg(k, 1)}</bdi><bdi>${pic(k.life)}</bdi></span><span class="coins" aria-label="${L(`معاك ${L.num(t.coins)} ورقة`, `You have ${t.coins} sheets`, `لديك ${L.num(t.coins)} ورقة`)}"><span class="coin">📄</span>${t.coins ? `<b>${L.num(t.coins)}</b>` : ''}</span></div>
      ${note ? `<p class="bh-note">${note}</p>` : `<div class="bh-ts">${TRAY.map(tile).join('')}</div>`}
      <div class="bh-lim" role="meter" aria-label="${w.limit}" aria-valuemin="0" aria-valuemax="${t.cap}" aria-valuenow="${t.used}"><span>${w.limit}</span><span class="bh-bar"><i style="width:${(100 * t.used) / t.cap}%"></i></span><b>${L.of(t.used, t.cap)}</b></div>
    </div>`;
  }

  const lines = (b, k) => k.lines(b)[Math.min(3, quarter(b.total, b.goal).q)];
  function html(g, k, { extra = '', edit = '', full = false, demo = false } = {}) {
    const b = g.b(), w = k.w(b);
    const blow = g.blow(b);
    const over = b.dead && !blow; // a finishing blow of mine still in my hand: it stands until I land it
    const o = opts(b, b.total - blow, over);
    const { now, lag } = bar(k, b.hp, blow, b.goal);
    const days = g.daysLeft || Math.max(1, U.diffDays(U.today(), U.addDays(b.ws, 6)) + 1);
    const { stage, rows } = party(g, k, b, blow, demo);
    const box1 = tray(g, k, b);
    const given = g.given(b).length;
    const main = over ? `<button type="button" class="btn gold full ar-go" ${demo ? 'data-act="arena-again"' : 'data-go="books"'}>${demo ? L('من الأول', 'Again', 'من البداية') : L('نكمّل القراية', 'Keep reading', 'نواصل القراءة')}</button>`
      : blow ? `<button type="button" class="btn full ar-go bh-hit" data-act="boss-hit" aria-label="${esc(w.hitAria(L.count(blow, 'page')))}"><span aria-hidden="true">${pic(k.held)}</span>${w.hit} <bdi>${sg(k, blow)}</bdi></button>`
        : `<button type="button" class="btn ghost full ar-go ar-read" data-act="arena-read">${icon('book')}${w.read}</button>`;
    // keyed: on another tab, or in another skin, the page's re-draw replaces this card instead of reusing it
    return `<section class="card cweek arc ${k.id}${k.fills ? ' fills' : ''}${over ? ' dead full' : full ? ' full' : ''}" data-ws="${b.ws}" data-key="${k.id}-card"${full ? ' data-gang' : ''}>
      <div class="arena" data-total="${b.total}" data-goal="${b.goal}" tabindex="-1">
        ${box(k, 'back', b)}
        <div class="ar-fig" data-q="${o.q}">
          <div class="ar-thing">${k.art ? box(k, 'art', b) : ''}${k.figure ? k.figure(o) : ''}${over && k.beaten ? `<span class="ar-beaten" aria-hidden="true">${k.beaten()}</span>` : ''}<span class="bh-sps" aria-hidden="true">${marks(g, k, b)}</span></div>
          <div class="ar-q" role="img" aria-label="${esc(w.stage(o.q))}" data-down="${o.q}">${k.quarters ? k.quarters(o.n, b.goal) : ''}</div>
        </div>
        <div class="ar-plate">
          <div class="ar-t"><span><span class="vh">${w.title}: </span><b>${esc(w.name)}</b>${V.setHelp(k.id)}${recordButton(g, k, b)}</span>${edit ? `<span class="ar-te">${edit}</span>` : ''}</div>
          <div class="ar-hpr"><div class="ar-hp${blow ? ' wait' : ''}"><i class="lag" style="width:${lag}%"></i><i class="now" style="width:${now}%"></i><span class="seg"></span><b>${left(b.hp, b.goal, w)}</b></div><small class="ar-left">${over ? w.won : L(`فاضل ${L.count(days, 'day')}`, `${days} ${days === 1 ? 'day' : 'days'} left`, `بقي ${L.count(days, 'day', 'nom')}`)}</small></div>
        </div>
        ${over ? '' : `<p class="ar-say" dir="auto">${esc(g.said || k.lines(b)[Math.min(3, o.q)])}</p>${given ? `<span class="vh">${w.given(given)}</span>` : ''}
        <p class="ar-next${isNear(b) || (blow && quarter(b.total, b.goal).q > o.q) ? ' near' : ''}">${nextHtml(k, b, blow)}</p>`}
        ${over ? `<div class="ar-win"><span class="ar-gap"></span><b>${w.win}</b><span class="ar-prize" dir="ltr">+${L.num(G.XP.boss)} XP</span><small>${w.winFor}</small></div>` : ''}
        ${stage}
      </div>
      ${main}
      ${!demo && b.thrown ? myImpact(b, k) : ''}
      ${box1 || P.thrownLine(b.ws, b, k)}
      ${rows}
      ${extra}
    </section>`;
  }
  Ar.card = (extra, edit, full) => html(live, Ar.current(), { extra, edit, full });

  /* The sum under a list of the week's pages, when things given added to it: «الرمي على الوحش +١٢ | المجموع …». */
  P.thrownLine = (ws, b = P.boss(ws), k = Ar.current()) => {
    if (!b.thrown) return '';
    const w = k.w(b);
    return `<p class="bh-sum"><span aria-hidden="true">${pic(k.things.tomato.pic)}</span><span>${w.added} <b>${L.signed(b.thrown)}</b></span><i></i><span>${L('المجموع', 'Total', 'المجموع')} <b>${L.of(b.total, b.goal)}</b></span></p>`;
  };

  /* Today's small row: where the week stands, and what waits. */
  Ar.mini = () => {
    const b = P.boss(), k = Ar.current(), w = k.w(b), blow = P.bossBlow(b), over = b.dead && !blow;
    const { now, lag } = bar(k, b.hp, blow, b.goal);
    const line = over ? w.won : blow ? `<b>${w.hit} ${sg(k, blow)}</b>` : `${L.count(Ar.toNext(b), 'page', 'nom')} ${w.next(quarter(b.total, b.goal).q + 1)}`;
    const row = `<button type="button" class="hrow eg-mini ${k.id}${k.fills ? ' fills' : ''}" data-act="arena-open" data-level="${quarter(b.total, b.goal).q}" data-total="${b.total}">
      <span class="eg-icon" aria-hidden="true">${k.mini(b)}</span>
      <span class="eg-copy"><span class="eg-line"><strong>${esc(over ? w.done : w.name)}</strong><small${blow ? ' class="go"' : ''}>${line}</small></span>
      <span class="eg-track" role="img" aria-label="${left(b.hp, b.goal, w)}"><i class="lag" style="width:${blow ? lag : 0}%"></i><i style="width:${now}%"></i></span></span>${icon(L.isAr() ? 'back' : 'fwd')}</button>`;
    return over ? V.doneRow('arena', b.ws, row) : row;
  };
  V.actions['arena-open'] = () => V.go('circle', { seg: 'board' });
  V.actions['arena-read'] = (el) => gameOf(el).read();
  V.actions['arena-again'] = (el) => gameOf(el).again?.();

  /* The still pictures go in once and stay (`data-rt-skip`); coming back to the screen, the same ones go in again (they
     are heavy to build). `step` follows the week. */
  const drawn = new Map();
  function fill(root) {
    for (const el of root.querySelectorAll('.arc [data-fill]')) {
      if (el.firstChild) continue;
      const key = el.dataset.key, old = drawn.get(key);
      if (old && !old.isConnected) el.append(...old.childNodes);
      else el.innerHTML = Ar.skin(el.dataset.k)[el.dataset.fill](opts({ ws: el.dataset.ws, goal: 1 }, 0));
      drawn.set(key, el);
    }
    for (const card of root.querySelectorAll('.arc')) {
      const g = gameOf(card), k = g.skin(), fig = card.querySelector('.ar-fig');
      if (!k.step || card.querySelector('.arena').hasAttribute('data-rt-skip')) continue;
      const b = g.b();
      k.step(fig, opts(b, b.total - g.blow(b)));
    }
  }

  /* ---------- moments: my pages, a thing given, everyone's turn ---------- */
  let teller = null;
  const tell = (t) => { // for screen readers
    if (!teller) {
      teller = document.createElement('div');
      teller.className = 'vh';
      teller.setAttribute('aria-live', 'polite');
      document.body.appendChild(teller);
    }
    teller.textContent = t;
  };
  /* While something plays on the stage, the page's re-draws leave it alone (the button and the tray follow at once). */
  let holds = 0, held = null; // held = {g, arena, visit}: another visit to the screen drops what still plays
  let winUntil = 0;
  const freeze = (arena, on) => { for (const x of ['data-rt-skip', 'data-rt-replay']) arena.toggleAttribute(x, on); };
  function hold(g, arena) {
    holds++;
    freeze(arena, true);
    const mine = holds > 1 && held ? held : (held = { g, arena, visit: V.state });
    return () => {
      if (held !== mine || --holds) return;
      held = null;
      freeze(arena, false);
      if (arena.isConnected) g.draw(); // catch up with what came in meanwhile
    };
  }
  const FX = '.bh-gang, .ar-dmg, .ar-cry, .ar-flash';
  function dropHold() {
    if (!held) return;
    holds = 0;
    freeze(held.arena, false);
    held.arena.querySelectorAll(FX).forEach((x) => x.remove());
    held = null;
    document.querySelectorAll('.boss-fx').forEach((x) => x.remove());
  }
  function setBar(k, w, arena, hp, wait, goal) {
    const { now, lag } = bar(k, hp, wait, goal);
    arena.querySelector('.ar-hp .now').style.width = now + '%';
    arena.querySelector('.ar-hp .lag').style.width = lag + '%';
    arena.querySelector('.ar-hp').classList.toggle('wait', wait > 0);
    arena.querySelector('.ar-hp b').textContent = left(Math.max(0, hp), goal, w);
  }
  // → the quarter just passed (0 = none)
  function setStage(k, w, arena, b, n, move = true) {
    const fig = arena.querySelector('.ar-fig'), el = arena.querySelector('.ar-q');
    const o = opts(b, n), prev = +el.dataset.down;
    const was = move && !still() ? prev : o.q;
    if (k.quarters) el.innerHTML = k.quarters(n, b.goal, was);
    fig.dataset.q = el.dataset.down = o.q;
    el.setAttribute('aria-label', w.stage(o.q));
    if (k.step) k.step(fig, { ...o, was });
    return o.q > prev ? o.q : 0;
  }
  function setNext(k, arena, b, blow) {
    const el = arena.querySelector('.ar-next');
    if (!el) return;
    const x = nextHtml(k, b, blow);
    if (el.innerHTML === x) return;
    el.innerHTML = x;
    el.classList.toggle('near', isNear(b));
    restart(el, 'pop');
  }
  const pt = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
  // where today's next mark will sit
  const spotOf = (g, k, b, arena) => {
    const [x, y] = k.spots[g.given(b).length % 8], r = arena.querySelector('.ar-thing').getBoundingClientRect();
    return { getBoundingClientRect: () => ({ left: r.left + (r.width * x) / 100, top: r.top + (r.height * y) / 100, width: 0, height: 0 }) };
  };
  const aim = (arena) => arena.querySelector('.ar-aim') || arena.querySelector('.ar-thing');

  /* Small things flying out of a point and falling. */
  Ar.scatter = (at, bits, n, { spread = 90, up = 70, fall = 90, ms = 800, size = 1 } = {}) => {
    for (let i = 0; i < n; i++) {
      const el = document.createElement('i');
      el.className = 'ar-bit boss-fx';
      el.innerHTML = pic(bits[i % bits.length]);
      el.style.left = at.x + 'px';
      el.style.top = at.y + 'px';
      document.body.appendChild(el);
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.6, x = Math.cos(a) * spread * (0.5 + Math.random() * 0.5), y = -up * (0.35 + Math.random() * 0.65), r = Math.random() * 420 - 210;
      el.animate([
        { transform: 'translate(-50%,-50%) scale(.3)', opacity: 1 },
        { transform: `translate(calc(-50% + ${x * 0.6}px), calc(-50% + ${y}px)) rotate(${r / 2}deg) scale(${size})`, opacity: 1, offset: 0.35, easing: 'ease-in' },
        { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${fall}px)) rotate(${r}deg) scale(${size * 0.8})`, opacity: 0 },
      ], { duration: ms * (0.8 + Math.random() * 0.4), easing: 'ease-out' }).finished.then(() => el.remove(), () => el.remove());
    }
  };

  // three sizes, by how much of the goal it is
  const sizeOf = (n, goal) => (n < goal * 0.04 ? 1 : n < goal * 0.11 ? 2 : 3);
  /* It landed: the burst, the shake and the number. */
  function impact(k, arena, at, n, size, { who = '', it = '' } = {}) {
    k.burst({ arena, at, size, it });
    arena.dataset.size = size;
    restart(arena.querySelector('.ar-fig'), 'hit');
    restart(arena, 'shake');
    const d = document.createElement('div');
    d.className = 'ar-dmg s' + size;
    d.innerHTML = `${who ? `<small dir="auto">${esc(who)}</small>` : ''}${sg(k, n)}`;
    const r = arena.getBoundingClientRect();
    d.style.left = U.clamp(at.x - r.left, 46, r.width - 46) + 'px';
    d.style.top = at.y - r.top - 24 - size * 8 + 'px';
    arena.appendChild(d);
    setTimeout(() => d.remove(), 1000);
    vib([0, 12, 20, [26, 30, 26]][size]);
  }
  /* A quarter passed by my hand: the stage's strongest moment. */
  function cross(k, w, arena, q) {
    const flash = document.createElement('i');
    flash.className = 'ar-flash';
    const cry = document.createElement('div');
    cry.className = 'ar-cry';
    cry.innerHTML = `<b>${w.crossed(q)}</b>`;
    arena.append(flash, cry);
    arena.dataset.size = 3;
    restart(arena, 'shake');
    Ar.scatter(pt(arena.querySelector('.ar-thing')), k.bits(q), 14, { spread: 150, up: 110, fall: 130, ms: 1000 });
    U.chime('big');
    setTimeout(() => { flash.remove(); cry.remove(); }, 900);
  }
  /* The end of a hit: when it was the last one, the thing goes down (or shines) first, then the prize shows. */
  function settle(g, arena, release) {
    const b = g.b();
    if (!arena.isConnected || !held || held.arena !== arena || !b.dead || g.blow(b) || holds > 1) return release();
    winUntil = Date.now() + 4500;
    arena.querySelector('.ar-fig').classList.add('ko');
    U.chime('big');
    U.confetti && U.confetti(0.6);
    setTimeout(release, 700);
  }

  V.actions['boss-hit'] = (el) => {
    const g = gameOf(el), k = g.skin();
    if (rp) rp.stop();
    const b = g.b(), n = g.blow(b), arena = g.arena(), w = k.w(b);
    if (n) g.land(b);
    if (!n || !arena) return g.draw();
    g.said = '';
    const passed = quarter(b.total, b.goal).q > quarter(b.total - n, b.goal).q ? quarter(b.total, b.goal).q : 0;
    tell(`${sg(k, n)}. ${passed ? w.crossed(passed) + ' ' : ''}${left(b.hp, b.goal, w)}`);
    if (still()) {
      g.draw();
      return arena.focus({ preventScroll: true });
    }
    const release = hold(g, arena);
    g.draw(); // the button changes at once
    arena.focus({ preventScroll: true });
    arena.querySelector('.bh-held')?.remove();
    const size = sizeOf(n, b.goal);
    const mate = [...arena.querySelectorAll('.ar-mate')].find((m) => g.isMe(m.dataset.uid)) || arena.querySelector('.ar-party');
    restart(mate, 'jump');
    restart(arena.querySelector('.ar-fig'), 'brace');
    const from = mate.querySelector('.pl-st') || mate, to = aim(arena);
    const go = k.send ? k.send({ arena, from, to, n, size }) : P.fly(k.held, from, to, 420, 'boss-fx big');
    go.then((at) => {
      if (!arena.isConnected) return;
      const now = g.b(), w1 = k.w(now);
      setBar(k, w1, arena, now.hp, 0, now.goal);
      impact(k, arena, at, n, size);
      const q = setStage(k, w1, arena, now, now.total);
      const say = arena.querySelector('.ar-say');
      if (say) say.textContent = lines(now, k);
      if (q && !now.dead) setTimeout(() => arena.isConnected && cross(k, w1, arena, q), 80);
      else U.chime(size > 1 ? 'ok' : 'soft');
      setTimeout(() => arena.isConnected && setNext(k, arena, now, 0), 260);
      setTimeout(() => settle(g, arena, release), q && !now.dead ? 900 : 520);
    });
  };

  V.actions['boss-throw'] = async (el) => {
    const g = gameOf(el), k = g.skin();
    if (!g.can()) return;
    if (rp) rp.stop();
    const it = el.dataset.it, th = k.things[it], price = P.item(it)[2];
    const b = g.b(), t = g.tray(b), w = k.w(b);
    if (t.state !== 'open') return g.draw();
    if (price > t.left) return U.toast(w.only(L.num(t.left)));
    if (price > t.coins) return U.toast(w.need(L.count(price - t.coins, 'page'), th.name()));
    if (!g.ready()) return U.toast(L('محتاج إنترنت', 'Needs the internet', 'يحتاج إلى الإنترنت'), 'warn');
    const arena = g.arena();
    const show = arena && !still();
    const release = show ? hold(g, arena) : () => g.draw();
    vib(15);
    const to = show && spotOf(g, k, b, arena);
    // it leaves with its number on it, and the bar moves by that number at once
    const flight = show ? P.fly(th.pic, el.querySelector('.bh-e') || el, to, 430, 'boss-fx', `${pic(th.pic)}<b class="bh-fx">${sg(k, price)}</b>`) : Promise.resolve();
    if (show) setBar(k, w, arena, b.hp - t.way - price, g.blow(b), b.goal);
    let failed = false;
    const { id, saved } = g.give(it);
    const done = saved.catch(() => {
      failed = true;
      U.toast(L('ماوصلتش، جرّب تاني', "Didn't go through — try again", 'لم تصل، حاول مجددًا'), 'warn');
      D.bump(); // its sheets are back (a late refusal: the moment may be over)
    });
    const at = await flight;
    const now = g.b(), w1 = k.w(now);
    if (!failed) {
      g.said = th.says();
      tell(`${sg(k, price)}. ${left(now.hp, now.goal, w1)}`);
    }
    if (failed || !show || !arena.isConnected) {
      await done;
      return release();
    }
    const blow = g.blow(now);
    setBar(k, w1, arena, now.hp - g.tray(now).way, blow, now.goal);
    impact(k, arena, at, price, 1, { it });
    if (th.puff) Ar.scatter(at, th.puff, 5, { spread: 60, up: 60, fall: 30 });
    U.chime('soft');
    const q = setStage(k, w1, arena, now, now.total - blow);
    if (q && !now.dead) setTimeout(() => arena.isConnected && cross(k, w1, arena, q), 80);
    arena.querySelector('.bh-sps').innerHTML = marks(g, k, now, id);
    setNext(k, arena, now, blow);
    const say = arena.querySelector('.ar-say');
    if (say) {
      say.textContent = g.said;
      restart(say, 'pop');
    }
    setTimeout(() => settle(g, arena, release), q ? 900 : 600);
  };

  /* Everyone read today: once a day on this phone, a show with no prize. */
  function gang(card) {
    const arena = card.querySelector('.arena'), k = live.skin();
    const key = V.circleKey('bossGang');
    if (!card.hasAttribute('data-gang') || card.classList.contains('dead') || card.querySelector('.bh-hit') || still() || document.hidden || V.sheets.length || U.store.get(key, '') === U.today()) return;
    U.store.set(key, U.today());
    const release = hold(live, arena);
    const x = document.createElement('div');
    x.className = 'bh-gang';
    x.setAttribute('aria-hidden', 'true');
    x.innerHTML = `${k.gang()}<b>${k.w(live.b()).gang}</b>`;
    arena.appendChild(x);
    arena.dataset.size = 2;
    restart(arena, 'shake');
    restart(arena.querySelector('.ar-fig'), 'hit');
    vib([20, 40, 20, 40, 40]);
    setTimeout(() => {
      x.remove();
      release();
    }, 1700);
  }

  /* ---------- opening it: the week so far, replayed ----------
     Coming to the screen (not a re-draw of it): from the start of the week, what was given, then everyone once with
     their pages, the smallest first. A tap skips to the end. My waiting pages are not in it: they are in my hand. */
  let rp = null; // {g, stop}
  let shownFor = null, waiting = null;
  const turns = (g, b, blow) => {
    const seq = b.hits.map((x) => (g.isMe(x.u) ? { ...x, n: x.n - blow } : x)).filter((x) => x.n > 0).sort((x, y) => x.n - y.n);
    if (b.thrown) seq.unshift({ u: '', n: b.thrown, it: g.last(b) });
    return seq;
  };
  V.after = V.after || [];
  V.after.push((scr) => {
    fill(scr);
    const card = scr.querySelector('.cweek.arc');
    if (held && held.g === live && (!card || held.visit !== V.state)) dropHold();
    if (rp && rp.g === live && (!card || shownFor !== V.state)) rp.stop(); // another tab or screen: stop it now
    if (!card) {
      if (waiting) waiting.disconnect();
      waiting = null;
      return;
    }
    if (rp || holds) return;
    if (shownFor === V.state) { // the same visit: data came in and the screen drew itself again
      if (!waiting) gang(card);
      return;
    }
    shownFor = V.state;
    live.said = '';
    if (waiting) waiting.disconnect();
    waiting = null;
    if (V.state.route === 'circle' && A.Use) A.Use.hit('boss.open'); // the arena's card, not Today's small one
    const b = P.boss(card.dataset.ws);
    // pages taken off my count since: what this phone already spent comes down with them
    if (landed(b.ws) > mineOf(b)) U.store.set(landKey(), { ws: b.ws, n: mineOf(b) });
    if (still()) return;
    if (!turns(live, b, P.bossBlow(b)).length) return gang(card);
    const io = new IntersectionObserver((es) => { // wait until it's on screen
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      waiting = null;
      if (card.isConnected && !holds) replay(live, card);
    }, { threshold: 0.6 });
    waiting = io;
    io.observe(card.querySelector('.arena'));
  });
  P._replaying = () => !!rp && rp.g === live;
  // usage.js: any tap on the card (the stage, the party, its buttons)
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('#screen .cweek.arc') && A.Use) A.Use.hit('boss.tap');
  }, true);
  /* A replay, a moment or the win on screen: a level-up or a «first time» sheet waits (P.busy). */
  P.busy = () => P._replaying() || (holds > 0 && held && held.g === live) || (Date.now() < winUntil && !!live.arena());

  function replay(g, card) {
    const arena = card.querySelector('.arena'), k = g.skin();
    const b = g.b(), w = k.w(b), blow = g.blow(b), over = b.dead && !blow;
    const seq = turns(g, b, blow);
    if (!seq.length) return;
    freeze(arena, true); // the screen may draw itself again meanwhile: it leaves the stage alone until the end
    let hp = b.goal, i = 0, stop = false;
    // everyone waits (dimmed) until their turn
    const mates = [...arena.querySelectorAll('.ar-mate')];
    for (const m of mates) m.classList.add('wait');
    arena.classList.add('jumpy');
    setBar(k, w, arena, hp, 0, b.goal);
    setStage(k, w, arena, b, 0, false);
    void arena.offsetWidth;
    arena.classList.remove('jumpy');
    const tag = document.createElement('div');
    tag.className = 'ar-replay';
    tag.textContent = L('الأسبوع لحد دلوقتي ⏩', 'The week so far ⏩', 'الأسبوع حتى الآن ⏩');
    arena.appendChild(tag);
    const gap = U.clamp(Math.round(3000 / seq.length), 360, 700);
    // cut = skipped, or gone from the screen: nothing keeps flying
    const finish = (cut) => {
      if (stop) return; // a tap reaches an earlier replay too when the stage was reused
      stop = true;
      rp = null;
      tag.remove();
      if (cut || !arena.isConnected) document.querySelectorAll('.boss-fx').forEach((x) => x.remove());
      for (const m of mates) m.classList.remove('wait');
      setBar(k, w, arena, b.hp, blow, b.goal);
      setStage(k, w, arena, b, b.total - blow, false);
      const done = () => {
        freeze(arena, false);
        if (arena.isConnected) g.draw(); // catch up with anything that came in meanwhile
      };
      if (over && arena.isConnected) {
        winUntil = Date.now() + 4500; // the last one, then the prize: a moment of its own
        arena.querySelector('.ar-fig').classList.add('ko');
        setTimeout(done, 700);
      } else done();
    };
    arena.addEventListener('click', () => {
      if (!stop && g === live && A.Use) A.Use.hit('boss.skip'); // usage.js: a tap skipped the replay
      finish(true);
    }, { once: true });
    rp = { g, stop: () => finish(true) };
    const step = () => {
      if (stop) return;
      if (!arena.isConnected) return finish(true);
      if (i >= seq.length)
        return void setTimeout(() => {
          if (!stop && arena.isConnected && g === live && A.Use) A.Use.hit('boss.end'); // usage.js: watched to its end
          finish();
        }, 500);
      const h = seq[i++];
      const mate = (h.u && arena.querySelector(`.ar-mate[data-uid="${CSS.escape(h.u)}"]`)) || arena.querySelector('.ar-party');
      if (h.u) restart(mate, 'jump');
      const what = h.u ? k.ammo[+mate.dataset.w || 0] : thing(k, h.it).pic;
      P.fly(what, mate.querySelector('.pl-st') && h.u ? mate.querySelector('.pl-st') : mate, aim(arena), 440, 'boss-fx', h.u && !/^</.test(what) ? '' : pic(what)).then((at) => {
        if (stop || !arena.isConnected) return; // skipped while it flew: the end is on screen already
        hp -= h.n;
        setBar(k, w, arena, hp, 0, b.goal);
        impact(k, arena, at, h.n, sizeOf(h.n, b.goal), { who: h.u ? g.name(h) : w.gave });
        setStage(k, w, arena, b, b.goal - hp);
        mate.classList.remove('wait');
      });
      setTimeout(step, gap);
    };
    setTimeout(step, 420);
  }

  /* ---------- the record 🏆 ---------- */
  const recordTitle = () => L('سجل الأسابيع', 'Weekly record', 'سجل الأسابيع');
  const pages = (n, goal) => `${L.of(n, goal)} ${L('صفحة', 'pages', 'صفحة')}`;
  const weekState = (ws) => { const { total, goal, dead, thrown } = P.boss(ws); return { ws, total, goal, dead, thrown }; };
  /* The seven weeks before b's. Every draw of the card asks (the button's label): worked out again only when the points
     are (G.all gives the same Map while nothing it reads changed), not for a presence, a picture or a minute's tick. */
  let past = {};
  const recent = (b) => {
    const all = G.all();
    if (past.all !== all || past.ws !== b.ws) past = { all, ws: b.ws, list: Array.from({ length: 7 }, (_, k) => weekState(U.addDays(b.ws, (k - 7) * 7))) };
    return past.list;
  };
  const winsOf = (weeks) => weeks.slice(-8).filter((x) => x.dead).length;
  function recordButton(g, k, b) {
    const wins = winsOf((g.weeks || recent)(b).concat(b));
    return `<button type="button" class="eg-record" data-act="arena-record" aria-label="${recordTitle()}${L('، ', ', ', '، ')}${L.of(wins, 8)}" aria-haspopup="dialog">${icon('trophy')}</button>`;
  }
  V.actions['arena-record'] = (el) => {
    const g = gameOf(el), k = g.skin(), b = g.b();
    if (rp) rp.stop();
    let weeks = (g.weeks || recent)(b);
    if (g === live) {
      // back to the circle's first week. Older offline caches may lack circles.created_at.
      const created = A.P.circle?.()?.created_at || [S.circle?.createdAt, ...D.memberIds().map((u) => A.P.joinedAt?.(u) || S.members.get(u)?.joinedAt)]
        .filter((d) => d && Number.isFinite(Date.parse(d))).sort()[0];
      const older = [];
      for (let ws = created ? U.weekStart(U.isoKey(created)) : weeks[0].ws; ws < weeks[0].ws; ws = U.addDays(ws, 7)) older.push(weekState(ws));
      weeks = older.concat(weeks);
    }
    weeks = weeks.concat(b);
    const sheet = V.sheet({
      title: `${recordTitle()} <span class="eg-chip">${icon('trophy')}${L.of(winsOf(weeks), 8)}</span>`,
      html: `<div class="eg-weeks ${k.id}">
        <div class="eg-pots">${weeks.map((x, i) => {
          const now = i === weeks.length - 1, w = k.w(x), { q } = quarter(x.total, x.goal);
          const text = `${w.name} · ${V.weekSpan(x.ws, x.ws.slice(0, 4) !== b.ws.slice(0, 4))} · ${pages(x.total, x.goal)}`
            + (x.thrown ? ` · ${w.ofThem(L.num(x.thrown))}` : '') + (x.dead ? '' : ` · ${w.stage(q)}`);
          return `<button type="button" class="eg-pot${now ? ' eg-now' : ''}${x.dead ? ' eg-filled' : ''}" data-act="arena-week"
            data-week="${x.ws}" data-text="${esc(text)}" aria-label="${esc(x.dead ? text + ' · ' + w.won : text)}" aria-pressed="false"${now ? ' aria-current="date"' : ''}>
            ${k.cell({ b: x, i: Ar.turn(x.ws), dead: x.dead, now, old: i < weeks.length - 16 })}${x.dead ? icon('check') : ''}<span class="bh-pips">${[0, 1, 2, 3].map((j) => `<i${j < q ? ' class="d"' : ''}></i>`).join('')}</span></button>`;
        }).join('')}</div><output class="eg-detail" data-hint="${k.w(b).pick}"></output>
        <button class="btn full" data-close>${L('تمام', 'Done', 'حسنًا')}</button>
      </div>`,
    });
    const pots = sheet.body.querySelector('.eg-pots');
    pots.scrollTop = pots.scrollHeight;
  };
  V.actions['arena-week'] = (a) => {
    const record = a.closest('.eg-weeks');
    const show = a.getAttribute('aria-pressed') !== 'true';
    for (const p of record.querySelectorAll('.eg-pot')) p.setAttribute('aria-pressed', String(show && a === p));
    record.querySelector('output').textContent = show ? a.dataset.text : '';
  };

  /* ---------- «جرّبها»: the same game with made-up readers. Nothing is read from the circle or written ---------- */
  Ar.demo = (k) => ({
    render(fx, _v, el, ctx) {
      const goal = fx.week.goal, ws = '2026-12-05';
      let land = 6, coins = 40, seq = 0;
      const hits = fx.members.map((m) => ({ u: m.uid, e: m.e, nick: m.nick, n: m.me ? 20 : m.week }));
      const me = hits.find((x) => x.u === fx.me.uid);
      const gifts = [{ id: 'd0', it: 'cake', e: fx.company.e }];
      const sum = (list) => list.reduce((n, x) => n + P.item(x.it)[2], 0);
      const cap = Math.floor(goal / 4);
      const g = {
        said: '', daysLeft: fx.week.daysLeft, skin: () => k,
        b() {
          const list = [...hits].sort((a, b) => b.n - a.n), read = list.reduce((n, x) => n + x.n, 0), thrown = sum(gifts), total = read + thrown;
          return { ws, goal, hits: list, read, thrown, total, hp: Math.max(0, goal - total), dead: total >= goal };
        },
        blow: (b) => (b.total - (me.n - land) >= goal ? 0 : me.n - land),
        tray: (b) => { const used = sum(gifts); return { cap, left: cap - used, used, way: 0, coins, state: b.dead ? 'off' : gifts.length > DAY ? 'day' : 'open' }; },
        can: () => true, ready: () => true, given: () => gifts, last: () => 'cake',
        name: (x) => x.nick || (hits.find((y) => y.u === x.u) || {}).nick || '', isMe: (u) => u === me.u,
        land: () => { land = me.n; },
        give: (it) => { const id = 'd' + ++seq; gifts.push({ id, it, e: fx.me.e }); coins -= P.item(it)[2]; return { id, saved: Promise.resolve() }; },
        read: () => { me.n += 20; g.draw(); }, // as if I went and read
        again: () => ctx.replay(),
        arena: () => el.querySelector('.arena'),
        draw() {
          V.patch(el, html(g, k, { demo: true }));
          fill(el);
          A.Lot && A.Lot.mount(el);
        },
        weeks: () => [310, 354, 306, 348, 328, 196, 272].map((n, i) => ({ ws: U.addDays(ws, (i - 7) * 7), goal, total: n, dead: n >= goal })),
      };
      el.dataset.arenaDemo = k.id;
      el._game = g;
      g.draw();
      if (!ctx.reduced) replay(g, el.querySelector('.arc'));
      ctx.onStop(() => {
        if (rp && rp.g === g) rp.stop();
        if (held && held.g === g) dropHold();
      });
    },
  });
})();
