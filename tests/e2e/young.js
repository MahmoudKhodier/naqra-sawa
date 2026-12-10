#!/usr/bin/env node
/*
 * For young readers: stations in the portion, «مستعجل؟ ٥ دقايق بس», «من غير حرق» (others' notes on pages ahead wait),
 * no golden page any more (past finds keep XP and badge), the portion bar with pages waiting offline, emoji reactions on a line (long-press), «اقرا ١٠ صفحات بس» when behind, the quote as a story
 * picture, «اليوم البسيط» (on this phone, or set by the owner for a member).
 *
 *   node tests/e2e/young.js
 */
'use strict';
const path = require('path');
const { execSync } = require('child_process');
const H = require('./harness');

function loadPlaywright() {
  try {
    return require('playwright');
  } catch (e) {
    return require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
  }
}
const { chromium } = loadPlaywright();
const PDF = path.join(H.FIXTURES, 'arabic-40.pdf');
const T = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
async function step(name, fn) {
  const t0 = Date.now();
  try {
    const d = await fn();
    results.push('PASS');
    console.log(`PASS  ${name}  (${Date.now() - t0} ms)${d ? '  — ' + d : ''}`);
  } catch (e) {
    results.push('FAIL');
    console.log(`FAIL  ${name}\n      ${String((e && e.message) || e).split('\n').slice(0, 5).join('\n      ')}`);
  }
}
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
async function until(p, what, fn, arg, timeout = 10000) {
  try {
    await p.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    throw new Error('timed out waiting for: ' + what);
  }
}
const closeAll = async (p) => {
  await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
  await T(300);
};
const closeReader = (p) => p.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
const readerReady = (p) => until(p, 'reader open', () => window.A.R.isOpen() && document.querySelector('.pg canvas'), null, 20000);
/* Opened away from where reading goes on, the reader is «looking around»: «كمّل من هنا» makes it count. */
const readHere = async (p) => {
  await T(300);
  await p.evaluate(() => window.A.R._state().browsing && document.querySelector('.rd [data-act="browse-here"]').click());
  await T(200);
};

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bookId, bUid, cid;
  try {
    await step('Owner and a young member, a book with 8 pages a portion', async () => {
      const A = await H.newUser(browser, env, 'ya@test.local', { viewport: { width: 390, height: 844 } });
      a = A.page;
      await a.fill('#cn-name', 'حلقة الصغيرين');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'خالو');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '8');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'yb@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 }, hasTouch: true });
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'يوسف');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(a, 'two members', () => window.A.S.members.size === 2);
      bUid = await b.evaluate(() => window.A.S.me);
      for (const pg of [a, b]) await pg.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
    });

    await step('«مستعجل؟ ٥ دقايق بس» opens the book with a 5-minute focus session', async () => {
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('home'));
      await b.waitForSelector('[data-act="read-quick"]');
      await b.click('[data-act="read-quick"]');
      await readerReady(b);
      await until(b, 'focus running', () => { const f = window.A.R._focus(); return f && f.target === 300; }, null, 6000);
      await closeReader(b);
    });

    await step('Stations: a star after every few pages of the portion, and a cheer when one is reached', async () => {
      await b.evaluate((id) => window.A.R.open(id, { page: 9 }), bookId);
      await readerReady(b);
      await until(b, 'on p. 9', () => window.A.R._state().cur === 9);
      await readHere(b);
      const ends = await b.$$eval('#rd-wprog i.se', (x) => x.length);
      assert(ends === 2, 'station ends in an 8-page portion: ' + ends); // 3 + 3 + 2
      let seen = [];
      for (let pg = 9; pg <= 12; pg++) {
        await b.evaluate((x) => window.A.R._markSeen(x), pg);
        await T(80);
        const c = await b.evaluate(() => window.A.R._wird().cheer);
        if (c && seen[seen.length - 1] !== c) seen.push(c);
      }
      assert(seen.some((c) => /محطة ١ من ٣/.test(c)), 'station cheer: ' + seen.join(' | '));
      // the stations reached are the lit stars between the squares (no ⭐ count in the words any more)
      const wd = await b.evaluate(() => window.A.R._wird());
      assert(wd.starsLit >= 1 && /^[1-9]\/3$/.test(wd.stars), 'stars: ' + JSON.stringify(wd));
      await closeReader(b);
      return seen.join(' | ');
    });

    await step('No golden page any more: nothing found, no gold square; past finds keep their XP and badge', async () => {
      assert(await b.evaluate(() => window.A.G.goldenPage === undefined), 'G.goldenPage is still there');
      // portion 3 (p. 17–24): nothing read there yet; read two of its pages
      await b.evaluate((id) => window.A.R.open(id, { page: 18 }), bookId);
      await readerReady(b);
      await until(b, 'on p. 18', () => window.A.R._state().cur === 18);
      await readHere(b);
      const xp0 = await b.evaluate(() => window.A.G.of(window.A.S.me).xp);
      for (const p of [18, 19]) await b.evaluate((x) => window.A.R._markSeen(x), p);
      await b.evaluate(() => window.A.R.flush());
      await until(b, 'pages saved', (id) => window.A.U.rangesHas((window.A.D.prog(id) || {}).seen, 19), bookId);
      await T(600);
      assert(!(await b.$('#rd-wprog i.gd')), 'a golden square on the portion bar');
      assert(!(await b.evaluate(() => ((window.A.S.members.get(window.A.S.me) || {}).gold))), 'a golden page was recorded');
      const xp1 = await b.evaluate(() => window.A.G.of(window.A.S.me).xp);
      assert(xp1 - xp0 < 15, `XP ${xp0} → ${xp1}`);
      // a find from before it was taken out still counts: +15 XP and the badge (only the level earned)
      await b.evaluate((id) => window.A.D.updateMe(() => ({ gold: { [id + '|w1']: window.A.U.addDays(window.A.G.GOLD_END, -2) } })), bookId);
      await until(b, 'old find counted', (x) => window.A.G.of(window.A.S.me).xp >= x + 15, xp1);
      const bd = await b.evaluate(() => {
        const g = window.A.G.badgeGroups(window.A.G.of(window.A.S.me)).find((x) => x.g === 'gold');
        return g ? g.tiers.map((x) => x.b.id + (x.got ? '+' : '-')).join(',') : '';
      });
      assert(bd === 'gold1+', 'gold badges shown: ' + bd);
      const none = await a.evaluate(() => window.A.G.badgeGroups(window.A.G.of(window.A.S.me)).some((x) => x.g === 'gold'));
      assert(!none, 'a member who never found one sees the golden badges');
      await closeReader(b);
      return `XP ${xp0} → ${xp1} (2 pages), badges ${bd}`;
    });

    await step('The portion bar draws a page read but waiting on the phone (offline) as read', async () => {
      await b.evaluate((id) => window.A.R.open(id, { page: 21 }), bookId);
      await readerReady(b);
      await until(b, 'on p. 21', () => window.A.R._state().cur === 21);
      // p. 20 was read while offline: it waits in the outbox, not yet in the saved progress
      const key = await b.evaluate((id) => {
        const { U, P } = window.A;
        const k = 'outbox:' + P.circle().id;
        U.store.set(k, [{ b: id, seen: [20], last: 0, n: 0, secs: 0, day: U.today() }]);
        window.A.R.onData();
        return k;
      }, bookId);
      const sq = () => b.evaluate(() => [...document.querySelectorAll('#rd-wprog i')].map((i) => (i.classList.contains('r') ? 'r' : i.classList.contains('c') ? 'c' : '.')).join(''));
      const on = await sq();
      const saved = await b.evaluate((id) => window.A.U.rangesHas((window.A.D.prog(id) || {}).seen, 20), bookId);
      // portion 3 = p. 17–24: 18, 19 read, 20 waiting, 21 on screen
      assert(on.slice(1, 4) === 'rrr', 'squares: ' + on);
      await b.evaluate((k) => { window.A.U.store.del(k); window.A.R.onData(); }, key);
      const off = await sq();
      if (!saved) assert(off.slice(3, 4) === '.', 'p. 20 still drawn read without the outbox: ' + off);
      await closeReader(b);
      return `with the outbox ${on}, without ${off}`;
    });

    await step('«من غير حرق»: a note ahead waits closed; the reader counts it; it opens once there', async () => {
      // the owner writes on p. 30; the young member has read up to about p. 16
      const nid = await a.evaluate(async (id) => {
        const { D, S, U } = window.A;
        const n = D.newId();
        await D.set(`notes/${n}`, { b: id, page: 30, kind: 'q', text: 'مين توقع اللي حصل هنا؟', rect: { x: 0.3, y: 0.4, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: 'w4', likes: {}, replies: {} });
        return n;
      }, bookId);
      await until(b, 'note arrived', (id) => window.A.S.notes.has(id), nid);
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('circle'));
      await until(b, 'closed card in the news', () => !!document.querySelector('.feed .ncard.locked'));
      assert(!/مين توقع/.test(await b.textContent('.feed')), 'the words show in the news');
      // in the reader: the 👀 count while on portion 3 (the note is on the next portion's last page? no: portion 4)
      await b.evaluate((id) => window.A.R.open(id, { page: 24 }), bookId);
      await readerReady(b);
      await until(b, 'on p. 24', () => window.A.R._state().cur === 24);
      await until(b, '👀 count', () => !document.querySelector('#rd-ahead').hidden);
      // reach p. 30: it shows on the page and in the news
      await b.evaluate((id) => window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd(c.seen, Array.from({ length: 30 }, (_, i) => i + 1)) })), bookId);
      await closeReader(b);
      await b.evaluate(() => window.A.V.go('circle'));
      await until(b, 'open card', (id) => !!document.querySelector(`.feed .ncard [data-nid="${id}"]`), nid);
      return nid;
    });

    await step('Emoji reactions: long-press a line, pick 🔥; the other member sees it on that line', async () => {
      await closeAll(b);
      await b.evaluate((id) => window.A.R.open(id, { page: 20 }), bookId);
      await readerReady(b);
      await until(b, 'on p. 20', () => window.A.R._state().cur === 20);
      await T(500);
      const box = await b.$eval('.pg[data-p="20"]', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.max(r.top, 120) + 60 }; });
      await b.mouse.move(box.x, box.y);
      await b.mouse.down();
      await T(700);
      await b.mouse.up();
      await b.waitForSelector('#rx-bar [data-e="🔥"]', { timeout: 4000 });
      await b.click('#rx-bar [data-e="🔥"]');
      await until(b, 'saved', () => [...window.A.S.reacts.values()].some((r) => r.e === '🔥'));
      await until(b, 'bubble', () => !!document.querySelector('.pg[data-p="20"] .rx-m'));
      // On a phone: hold, then slide the finger up to the bar and across it without lifting; let go picks.
      await T(400);
      const cdp = await b.context().newCDPSession(b);
      const pt = await b.$eval('.pg[data-p="20"]', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.max(r.top, 120) + 260 }; });
      const top0 = await b.$eval('#rd-scroll', (e) => e.scrollTop);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] });
      await T(750);
      await b.waitForSelector('#rx-bar .rx-i', { timeout: 3000 });
      // lifting the finger where it went down picks nothing and leaves the bar open
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await T(300);
      assert(await b.$('#rx-bar:not(.out)'), 'bar stays open after a plain lift');
      assert([...(await b.evaluate(() => [...window.A.S.reacts.values()].map((r) => r.e)))].join() === '🔥', 'a plain lift picks nothing');
      await b.evaluate(() => window.A.R._rxClose && window.A.R._rxClose());
      await T(300);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] });
      await T(750);
      await b.waitForSelector('#rx-bar .rx-i', { timeout: 3000 });
      const at = (e) => b.$eval(`#rx-bar [data-e="${e}"]`, (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      const wow = await at('😮'), laugh = await at('😂'), heart = await at('❤️');
      const path = [];
      for (let i = 1; i <= 6; i++) path.push({ x: pt.x + ((wow.x - pt.x) * i) / 6, y: pt.y + ((wow.y - pt.y) * i) / 6 });
      for (let i = 1; i <= 6; i++) path.push({ x: wow.x + ((heart.x - wow.x) * i) / 6, y: wow.y });
      for (let i = 1; i <= 3; i++) path.push({ x: heart.x + ((laugh.x - heart.x) * i) / 3, y: wow.y - 6 });
      for (const q of path) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [q] });
        await T(30);
      }
      assert(await b.$('#rx-bar [data-e="😂"].hov'), 'the emoji under the finger lifts');
      assert(Math.abs((await b.$eval('#rd-scroll', (e) => e.scrollTop)) - top0) < 4, 'the page does not scroll while sliding');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await until(b, 'slide picked 😂', () => [...window.A.S.reacts.values()].some((r) => r.e === '😂'));
      await cdp.detach();
      await until(a, 'owner has it', () => [...window.A.S.reacts.values()].some((r) => r.e === '😂'));
      await a.evaluate((id) => window.A.R.open(id, { page: 20 }), bookId);
      await readerReady(a);
      await until(a, 'owner sees the bubble', () => !!document.querySelector('.pg[data-p="20"] .rx-m'), null, 8000);
      await H.shot(a, 'young-reaction');
      await closeReader(a);
      await closeReader(b);
    });

    await step('Ten reactions on a 320px phone: two rows of five 16px in, one label pill, a slide up and down the rows, a tap on mine takes it back', async () => {
      await closeAll(b);
      await b.setViewportSize({ width: 320, height: 640 });
      await b.evaluate((id) => window.A.R.open(id, { page: 21 }), bookId);
      await readerReady(b);
      await until(b, 'on p. 21', () => window.A.R._state().cur === 21);
      await T(600);
      const cdp = await b.context().newCDPSession(b);
      const pt = await b.$eval('.pg[data-p="21"]', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width * 0.3, y: Math.min(Math.max(r.top, 100) + 320, innerHeight - 90) }; });
      const top0 = await b.$eval('#rd-scroll', (e) => e.scrollTop);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] });
      await T(750);
      await b.waitForSelector('#rx-bar .rx-i', { timeout: 3000 });
      await T(650); // the pop-in
      const g = await b.evaluate(() => {
        const el = document.querySelector('#rx-bar');
        const r = el.getBoundingClientRect();
        const cells = [...el.querySelectorAll('.rx-i')].map((c) => { const q = c.getBoundingClientRect(); return { e: c.dataset.e, x: Math.round(q.left), y: Math.round(q.top), w: Math.round(q.width), h: Math.round(q.height), lot: Math.round(c.querySelector('.lot').getBoundingClientRect().width) }; });
        return { w: el.offsetWidth, l: Math.round(r.left), rg: Math.round(innerWidth - r.right), rtl: getComputedStyle(el).direction === 'rtl', cells };
      });
      assert(g.cells.length === 10, 'cells: ' + g.cells.length);
      const ys = [...new Set(g.cells.map((c) => c.y))].sort((p, q) => p - q);
      // the grid follows the page's direction (sheets-r4-7): 👍 at the start side, the right in Arabic
      const rows = ys.map((y) => g.cells.filter((c) => c.y === y).sort((p, q) => (g.rtl ? q.x - p.x : p.x - q.x)).map((c) => c.e).join(''));
      assert(rows.length === 2 && rows[0] === '👍❤️😂😮😭' && rows[1] === '🔥🤯🤔🤲💔', 'rows: ' + rows.join(' / '));
      assert(g.cells.every((c) => c.w === 44 && c.h === 44 && c.lot === 38), 'cell sizes: ' + JSON.stringify(g.cells[0]));
      assert(Math.abs(g.w - 256) <= 2 && g.l >= 16 && g.rg >= 16, `bar ${g.w}px wide, ${g.l}px / ${g.rg}px from the edges`);
      const at = (e) => b.$eval(`#rx-bar [data-e="${e}"]`, (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      const amen = await at('🤲'), wow = await at('😮');
      const move = async (q) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [q] }); await T(30); };
      for (let i = 1; i <= 6; i++) await move({ x: pt.x + ((amen.x - pt.x) * i) / 6, y: pt.y + ((amen.y - pt.y) * i) / 6 });
      const cap = () => b.evaluate(() => { const c = document.querySelector('#rx-bar.capon .rx-cap'); if (!c) return null; const r = c.getBoundingClientRect(); return { t: c.textContent, top: r.top, l: r.left, r: r.right }; });
      assert(await b.$('#rx-bar [data-e="🤲"].hov'), 'the bottom-row emoji under the finger lifts');
      const c1 = await cap();
      assert(c1 && c1.t === 'يا رب' && c1.top >= 0 && c1.l >= 0 && c1.r <= 320, 'label pill: ' + JSON.stringify(c1));
      await H.shot(b, 'young-rx-320');
      for (let i = 1; i <= 3; i++) await move({ x: amen.x, y: amen.y + ((wow.y - amen.y) * i) / 3 }); // straight up: the cell above
      assert(await b.$('#rx-bar [data-e="😮"].hov'), 'sliding up picks the top row (2D)');
      assert(((await cap()) || {}).t === 'واو', 'label follows: ' + JSON.stringify(await cap()));
      assert(Math.abs((await b.$eval('#rd-scroll', (e) => e.scrollTop)) - top0) < 4, 'the page scrolled while sliding');
      await move(amen);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await until(b, 'slide picked 🤲', () => [...window.A.S.reacts.values()].some((r) => r.e === '🤲' && r.by === window.A.S.me));
      await cdp.detach();
      // its bubble: the bar opens with 🤲 lit and «شيل تفاعلي» in the who-reacted row; a tap on 🤲 takes it back
      await T(900);
      const bub = await b.evaluate(() => {
        const r = [...window.A.S.reacts.values()].find((x) => x.e === '🤲' && x.by === window.A.S.me);
        const m = [...document.querySelectorAll(`.pg[data-p="${r.page}"] .rx-m`)].find((el) => Math.abs(parseFloat(el.style.top) - r.y * 100) < 0.02);
        if (!m) return null;
        m.click();
        return m.textContent;
      });
      assert(bub && bub.includes('🤲'), 'the margin bubble shows 🤲: ' + bub);
      await b.waitForSelector('#rx-bar .rx-i[data-e="🤲"].on', { timeout: 3000 });
      assert(await b.$('#rx-bar .rx-who .rx-off'), '«شيل تفاعلي» is not in the who-reacted row');
      assert(!(await b.$('#rx-bar .rx-pick .rx-off')), 'an 11th button in the grid');
      await T(600);
      await H.shot(b, 'young-rx-mine');
      await b.click('#rx-bar .rx-i[data-e="🤲"]');
      await until(b, 'taken back', () => ![...window.A.S.reacts.values()].some((r) => r.e === '🤲' && r.by === window.A.S.me));
      await closeReader(b);
      await b.setViewportSize({ width: 390, height: 844 });
      return rows.join(' / ');
    });

    await step('Behind: «اقرا ١٠ صفحات بس النهارده» with a button', async () => {
      // the plan started 3 days ago for the owner's book: portions 1–3 are late for the owner
      await a.evaluate(async (id) => {
        const { D, S, U } = window.A;
        const bk = S.books.get(id);
        const wirds = bk.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(U.today(), i - 3), due: U.addDays(U.today(), i - 3) }));
        await D.update(`books/${id}`, { wirds });
      }, bookId);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('home'));
      // round 36: one calm row on the card («الحلقة في الورد …»); its sheet («خطة اللحاق») has the small step and «يلا»
      await until(a, 'catch-up row', () => /خطة اللحاق/.test((document.querySelector('.hero .cu-row') || {}).textContent || ''), null, 8000);
      await a.click('.hero .cu-row');
      await a.waitForSelector('.sheet .cu .cu-step [data-act="read"]');
      assert(/بس النهارده/.test(await a.textContent('.sheet .cu .cu-step')), 'no small step in the sheet');
      assert(/يلا/.test(await a.textContent('.sheet .cu .cu-step [data-act="read"]')), 'no «يلا» button');
      await closeAll(a);
    });

    await step('The quote as a story picture (1080×1920)', async () => {
      const size = await a.evaluate(async (id) => {
        const { D, S, U, V } = window.A;
        const n = D.newId();
        await D.set(`notes/${n}`, { b: id, page: 5, kind: 'quote', text: 'القراءة سفر بلا حقائب، ورفقة لا تخذلك.', rect: null, by: S.me, at: U.nowIso(), wid: 'w1', likes: {}, replies: {} });
        const blob = await V.storyCard(S.notes.get(n));
        const bmp = await createImageBitmap(blob);
        return { w: bmp.width, h: bmp.height, kb: Math.round(blob.size / 1024) };
      }, bookId);
      assert(size.w === 1080 && size.h === 1920 && size.kb > 20, 'story: ' + JSON.stringify(size));
      return JSON.stringify(size);
    });

    await step('«اليوم» is always the simple one: portion, race, quests; no switch for it anywhere', async () => {
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('home'));
      await until(b, 'simple home', () => !!document.querySelector('.home.simple'));
      assert(!(await b.$('.hcard.week')) && !(await b.$('.dgoal')), 'extra cards still there');
      assert(await b.$('.home.simple .qrow[data-act="quests"], .home.simple .qrow[data-act="chest"]'), 'no quests row');
      const pick = await b.evaluate(() => window.A.V.menuItems('shelf', {}).some((x) => /اختارلي/.test(x.t)));
      assert(!pick, '«اختارلي كتاب» still offered');
      await b.evaluate(() => window.A.V.go('settings'));
      await T(300);
      assert(!(await b.$('#set-simple')), 'the Settings switch is still there');
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle', { seg: 'members' }));
      await a.click(`.members [data-uid="${bUid}"]`);
      await T(400);
      assert(!(await a.$('.mi:has-text("اليوم البسيط")')), 'still in the member menu');
      await closeAll(a);
    });

    await step('The outbox keeps reading added while it sends, and a long time offline (301 saves) drops nothing', async () => {
      await closeAll(b);
      const r = await b.evaluate(async (id) => {
        const { D, U } = window.A;
        const key = 'outbox:' + window.A.P.circle().id;
        const has = (p) => U.rangesHas((D.prog(id) || {}).seen, p);
        const before = [38, 39].map(has);
        // p. 38 waits; while it is being saved, p. 39 is read and can't be saved either (it joins the box then)
        U.store.set(key, [{ b: id, seen: [38], last: 0, n: 0, secs: 0, day: U.today() }]);
        const save = D.saveProg;
        let once = false;
        D.saveProg = async (...a) => {
          const w = save(...a);
          if (!once) (once = true), D.outboxAdd({ b: id, seen: [39], last: 0, n: 0, secs: 0 });
          return w;
        };
        try {
          await D.flushOutbox();
          await D.flushOutbox();
        } finally {
          D.saveProg = save;
        }
        const race = { before, after: [38, 39].map(has), left: U.store.get(key, []).length };
        // 301 saves of different pages with no connection (nothing sends in between: all in one go)
        const k2 = 'zz-long';
        for (let p = 1; p <= 301; p++) D.outboxAdd({ b: k2, seen: [p], last: p, n: 1, secs: 20 });
        const long = { pages: D.outboxSeen(k2).size, first: D.outboxHas(k2, 1), count: D.outboxCount(), boxes: U.store.get(key, []).length };
        U.store.set(key, []);
        return { race, long };
      }, bookId);
      assert(!r.race.before[0] && !r.race.before[1], 'test pages already read: ' + JSON.stringify(r.race));
      assert(r.race.after[0] && r.race.after[1] && !r.race.left, 'reading added while sending was lost: ' + JSON.stringify(r.race));
      assert(r.long.pages === 301 && r.long.first && r.long.count === 301 && r.long.boxes <= 300, 'a long outbox dropped reading: ' + JSON.stringify(r.long));
      return JSON.stringify(r);
    });

    await step('English and no console errors', async () => {
      await b.evaluate(() => window.A.L.set('en'));
      const errs = [...(a.__errors || []), ...(b.__errors || [])].filter((e) => !/favicon|fonts|404/.test(e));
      assert(!errs.length, errs.slice(0, 4).join('\n'));
    });
  } finally {
    await browser.close();
    await env.stop();
    const fail = results.filter((r) => r === 'FAIL').length;
    console.log(`\n==== ${results.length - fail} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
