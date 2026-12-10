#!/usr/bin/env node
/*
 * «صفحتين»: two pages side by side (package 1 of .ui-climb/notes30/spread-fable.md: both pages whole), against the
 * fake Supabase. A laptop (1440×900, a mouse): the third tile and what is kept per way of holding the screen; the
 * pairs (the cover alone on its side, 2 right of 3, the spine in the middle, 40 alone, the English book mirrored);
 * both pages between the bars; turning two pages by every input; the page box «١٦–١٧ من ٤٠»; the
 * counting of §4 with the clock driven by hand (3 s / 6 s / 8 s, a mark on the second page, the stay, past my
 * portion, turning back); the portion bar's two rings; looking around; «وقفت هنا» on a page and on leaving, and
 * reopening; a note's «الصفحة»; zoom in and back; the panel beside it; a tablet turned upright and back. Then a
 * phone sideways (844×390, touch): the tile, both pages between the rails, a swipe, and the pen on the second page.
 * Package 2 (the spread at any size): a phone upright (390×844) at its home (one page's words across, the map, the
 * tip once), the reading step's order both ways, a swipe that pans and one pushed past the edge, a pinch out to both
 * pages (nothing counts there) and a double tap back, the map, the facing page not counted when scrolled past, a
 * note and a heading in rows, the English book; sideways home and the second pass; a laptop zoomed in (the eye-line
 * rule, ctrl-wheel, Space, «وقفت هنا» with x), the heading's flash, and Settings' switch keeping «صفحتين».
 * Package 3 (the finish): upright, the facing-page pill, a pan settling on a half, the first-time pull-in and a tool
 * from both pages going home; a laptop, «الصفحتين كلهم / كبّر الكلام» (the words of both pages, kept per book), the
 * notes panel lighting both pages (the one being read first), the pairing fix from ⋯ with the pen after it and in
 * rows; the keys never hide the bars.
 *
 *   node tests/e2e/spread.js        # PASS/FAIL per step, exit 1 on any FAIL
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
const T = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const ctx = {};
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
async function step(name, fn, needs = []) {
  const missing = needs.filter((k) => ctx[k] === undefined);
  if (missing.length) {
    results.push({ name, status: 'SKIP' });
    return console.log(`SKIP  ${name}  (needs ${missing.join(', ')})`);
  }
  const t0 = Date.now();
  try {
    const d = await fn();
    results.push({ name, status: 'PASS' });
    console.log(`PASS  ${name}  (${Date.now() - t0} ms)${d ? '  — ' + d : ''}`);
  } catch (e) {
    results.push({ name, status: 'FAIL' });
    console.log(`FAIL  ${name}  (${Date.now() - t0} ms)\n      ${String((e && e.message) || e).split('\n').slice(0, 12).join('\n      ')}`);
  }
}
async function until(page, what, fn, arg, timeout = 15000) {
  try {
    await page.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    throw new Error('timed out waiting for: ' + what);
  }
}
const sheets = (p) => p.evaluate(() => window.A.V.sheets.length);
async function closeSheets(p) {
  for (let i = 0; i < 3 && (await sheets(p)); i++) await p.keyboard.press('Escape').then(() => T(300));
  await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
}
async function addBook(p, file, lang, per) {
  await p.evaluate(() => window.A.V.go('books'));
  await T(600);
  await p.locator('[data-act="add-book"]:visible').first().click();
  await p.setInputFiles('#ab-file', path.join(H.FIXTURES, file));
  await p.waitForSelector('#ab-form', { timeout: 30000 });
  await p.click(`#ab-form .bk-lang .sp:has(input[value="${lang}"])`);
  await p.click('#ab-form button.btn.big');
  await p.waitForSelector('#pl-form', { timeout: 30000 });
  if (per) await p.fill('#pl-per', String(per));
  await p.click('#pl-form .row-btns.end > .btn:last-child');
  await T(800);
  await closeSheets(p);
}
async function openBook(p, id, page, extra) {
  await closeSheets(p);
  await p.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
  await T(300);
  await p.evaluate(([b, pg, x]) => window.A.R.open(b, Object.assign(pg ? { page: pg } : {}, x || {})), [id, page || 0, extra || null]);
  await until(p, 'reader open', () => window.A.R.isOpen() && !!document.querySelector('.pg canvas'), null, 30000);
  await T(700);
}
const sp = (p) => p.evaluate(() => window.A.R._spread());
const cur = (p) => p.evaluate(() => window.A.R._state().cur);
const counted = (p, pg) => p.evaluate((x) => window.A.R._counted(x), pg);
const tick = (p, n) => p.evaluate((k) => window.A.R._tick(k), n);
const pgBox = (p) => p.evaluate(() => document.querySelector('#rd-pgin').value);
/** the pages of the spread on screen, their boxes on the screen */
const boxes = (p) =>
  p.evaluate(() => {
    const R = window.A.R;
    return R.pagesOnScreen().map((q) => {
      const r = document.querySelector(`.pg[data-p="${q}"]`).getBoundingClientRect();
      return { p: q, l: r.left, r: r.right, t: r.top, b: r.bottom, side: document.querySelector(`.pg[data-p="${q}"]`).dataset.side };
    });
  });
/** the words of each page (its column), on the screen */
const colsOn = (pg, pages) =>
  pg.evaluate((ps) => {
    const R = window.A.R, tbx = R._tbx(), tb = R._tb();
    return ps.map((q) => {
      const r = document.querySelector(`.pg[data-p="${q}"]`).getBoundingClientRect();
      const c = tbx ? (q % 2 ? tbx.o : tbx.e) : tb || [0, 1];
      return { p: q, a: r.left + c[0] * r.width, b: r.left + c[1] * r.width };
    });
  }, pages);
/** until the scroller stops moving (a glide) */
async function settle(pg) {
  let last = '';
  for (let i = 0; i < 40; i++) {
    await T(90);
    const n = await pg.evaluate(() => { const s = document.querySelector('#rd-scroll'); return Math.round(s.scrollTop) + ',' + Math.round(s.scrollLeft); });
    if (n === last) return;
    last = n;
  }
}
const scrollBy = (pg, dy, dx) => pg.evaluate(([y, x]) => { const s = document.querySelector('#rd-scroll'); s.scrollTop += y; s.scrollLeft += x || 0; }, [dy, dx || 0]);
const tipNow = (pg) => pg.evaluate(() => { const e = document.querySelector('#rd-sptip'); return e && !e.hidden ? e.dataset.k + '|' + e.textContent : ''; });
async function touchSwipe(cdp, x0, x1, y) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y, id: 1 }] });
  for (let i = 1; i <= 6; i++) {
    await T(16);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / 6, y, id: 1 }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await T(600);
}
async function lookTile(p, way) {
  await p.evaluate(() => [...document.querySelectorAll('#reader .rd-lookb, #reader .rd-lookt')].find((b) => b.offsetWidth).click());
  await p.waitForSelector('.sheet .rdm-ways', { timeout: 5000 });
  await T(300);
  const n = await p.$$eval('.sheet .rdm-ways[role="radiogroup"]:not(.rdm-wfit) button', (x) => x.length);
  if (way) {
    await p.click(`.sheet .rdm-ways [data-lk="${way}"]`);
    await T(700);
  }
  await closeSheets(p);
  await T(300);
  return n;
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let p;
  try {
    await step('Laptop (1440×900, mouse): a circle, a 40-page Arabic book (portions of 8) and a 12-page English one', async () => {
      const u = await H.newUser(browser, env, 'spread@test.local', { viewport: { width: 1440, height: 900 } });
      p = u.page;
      await p.fill('#cn-name', 'حلقة الصفحتين');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'قارئ');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      // the reading clock stops (R._tick runs its seconds where a step counts), so no page counts by itself meanwhile
      await p.evaluate(() => { window.A.Goals && (window.A.Goals.off = true); window.A.R._focusSpeed(0.0005); });
      await addBook(p, 'arabic-40.pdf', 'ar', 8);
      await addBook(p, 'english-12.pdf', 'en', 6);
      const bs = await p.evaluate(() => [...window.A.S.books.values()].map((b) => ({ id: b.id, lang: b.lang, pages: b.pages, w: (b.wirds || []).length })));
      ctx.ar = (bs.find((b) => b.lang === 'ar') || {}).id;
      ctx.en = (bs.find((b) => b.lang === 'en') || {}).id;
      assert(ctx.ar && ctx.en, 'books: ' + JSON.stringify(bs));
      ctx.p = p;
      return JSON.stringify(bs);
    });

    await step('The tile: three tiles wide, «صفحتين» picks the open book and is kept for wide only', async () => {
      await openBook(p, ctx.ar, 1);
      assert(!(await sp(p)).on, 'a spread before it was picked');
      const n = await lookTile(p, 'spread');
      assert(n === 3, 'tiles: ' + n);
      const s = await sp(p);
      assert(s.on && s.way === 'spread' && s.shape === 'wide', 'not a spread: ' + JSON.stringify(s));
      const kept = await p.evaluate(() => [window.A.U.store.get('rdWay', null), window.A.U.store.get('readerPrefs', {}).paged]);
      assert(kept[0] && kept[0].wide === 'spread' && kept[0].up === 'scroll' && kept[1] === true, 'kept: ' + JSON.stringify(kept));
      // and «تمرير» / «صفحة صفحة» find their own zoom: zoom:<book> untouched, the spread's in zoomS:<book>
      const z = await p.evaluate((b) => [window.A.U.store.get('zoomS:' + b, null), window.A.U.store.get('zoom:' + b, 'none')], ctx.ar);
      assert(z[0] && z[0].wide === 'fit', 'zoomS: ' + JSON.stringify(z));
      await openBook(p, ctx.ar, 1);
      assert((await sp(p)).on, 'not kept on reopening');
      ctx.tile = 1;
      return JSON.stringify(kept[0]);
    }, ['ar']);

    await step('Pairs: the cover alone on the left, 2 right of 3, one spine for every spread, 40 alone on the right', async () => {
      const at = async (pg) => {
        await p.evaluate((x) => window.A.R.goTo(x), pg);
        await T(500);
        return { s: await sp(p), b: await boxes(p) };
      };
      const a = await at(1);
      assert(a.s.pages.join() === '1' && a.s.sides[0] === 'l', 'cover: ' + JSON.stringify(a.s));
      const spine = a.b[0].r;
      const c = await at(2);
      assert(c.s.pages.join() === '2,3', 'pair: ' + c.s.pages);
      const r2 = c.b.find((x) => x.p === 2), r3 = c.b.find((x) => x.p === 3);
      assert(r2.side === 'r' && r3.side === 'l' && Math.abs(r2.l - spine) < 1.5 && Math.abs(r3.r - spine) < 1.5, 'spine: ' + JSON.stringify({ spine, r2, r3 }));
      const e = await at(17);
      assert(e.s.pages.join() === '16,17' && Math.abs(e.b.find((x) => x.p === 17).r - spine) < 1.5, '16–17: ' + JSON.stringify(e));
      const z = await at(40);
      assert(z.s.pages.join() === '40' && z.s.sides[0] === 'r' && Math.abs(z.b[0].l - spine) < 1.5, 'last: ' + JSON.stringify(z));
      // a page alone has the inside of the board beside it in the book look
      const ends = await p.$$eval('#rd-pages .pg-end', (x) => x.map((e) => e.dataset.side + ':' + Math.round(e.getBoundingClientRect().width)));
      assert(ends.length === 2, 'endsheets: ' + ends);
      return `spine at ${Math.round(spine)} of 1440`;
    }, ['tile']);

    await step('Both pages whole between the bars, with the frame; no page under a bar', async () => {
      await p.evaluate(() => window.A.R.goTo(16));
      await T(500);
      const b = await boxes(p);
      const bars = await p.evaluate(() => [document.querySelector('#reader .rd-top').getBoundingClientRect().bottom, document.querySelector('#reader .rd-bot').getBoundingClientRect().top]);
      for (const x of b) assert(x.t >= bars[0] + 10 && x.b <= bars[1] - 10 && x.l > 30 && x.r < 1410, 'page outside the room: ' + JSON.stringify({ x, bars }));
      assert(Math.abs(b[0].t - b[1].t) < 1, 'tops not level');
      const px = await p.evaluate(() => window.A.R._textPx());
      return `pages ${Math.round(b[0].r - b[0].l)}px wide, letters ${px}px`;
    }, ['tile']);

    await step('Turning two pages: ← → Space, an edge click, the mouse arrows; the page box; the keys keep the bars', async () => {
      await p.evaluate(() => window.A.R.goTo(16));
      await T(400);
      assert((await pgBox(p)) === '١٦–١٧', 'page box: ' + (await pgBox(p)));
      // (no slider on a laptop: the top bar holds the tools, round 30)
      const pages = async () => (await sp(p)).pages.join();
      await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
      await p.keyboard.press('ArrowLeft'); // an Arabic book: the next pages are on the left
      await T(400);
      assert((await pages()) === '18,19', '← ' + (await pages()));
      await p.keyboard.press('ArrowRight');
      await T(400);
      assert((await pages()) === '16,17', '→ ' + (await pages()));
      await p.keyboard.press('Space');
      await T(400);
      assert((await pages()) === '18,19', 'Space ' + (await pages()));
      assert(!(await p.$('#reader .rd.ui-off')), 'turning with the keys hid the bars');
      await p.mouse.click(40, 450); // the outer quarter on the left: on
      await T(500);
      assert((await pages()) === '20,21', 'edge click ' + (await pages()));
      const arrows = await p.$$eval('.rd-turn:not([hidden])', (x) => x.map((b) => ({ d: b.dataset.d, l: b.getBoundingClientRect().left, lbl: b.getAttribute('aria-label') })));
      assert(arrows.length === 2, 'arrows: ' + JSON.stringify(arrows));
      const b = await boxes(p);
      const left = Math.min(...b.map((x) => x.l)), right = Math.max(...b.map((x) => x.r));
      for (const a of arrows) assert(a.l + 44 < left - 10 || a.l > right + 10, 'an arrow on the book: ' + JSON.stringify({ a, left, right }));
      await p.click('.rd-turn[data-d="-1"]');
      await T(500);
      assert((await pages()) === '18,19', 'arrow back ' + (await pages()));
      // typing 17 in the page box: 16–17, with 17 the page being read
      await p.evaluate(() => document.activeElement && document.activeElement.blur());
      await p.keyboard.press('KeyG'); // the page box, ready for a number
      await p.keyboard.type('17');
      await p.keyboard.press('Enter');
      await T(500);
      assert((await pages()) === '16,17' && (await cur(p)) === 17, 'typed 17: ' + (await pages()) + ' cur ' + (await cur(p)));
      assert((await pgBox(p)) === '١٦–١٧', 'page box after: ' + (await pgBox(p)));
      return arrows.map((a) => a.lbl).join(' / ');
    }, ['tile']);

    await step('Counting (§4), the clock by hand: 3 s → none, 8 s → both, 6 s → the first only, the two rings', async () => {
      await openBook(p, ctx.ar, 2);
      await p.evaluate(() => window.A.R._markSeen(1));
      let s = await sp(p);
      assert(s.pages.join() === '2,3' && (await cur(p)) === 2, 'start: ' + JSON.stringify(s));
      const ring = await p.$$eval('#rd-wprog i.c', (x) => x.length);
      assert(ring === 2, 'ringed squares: ' + ring);
      const label = await p.$eval('#rd-wird', (e) => e.textContent);
      assert(/ص ٢–٣ من ٨/.test(label), 'portion words: ' + label);
      // 3 s, then on: nothing counts
      await tick(p, 3);
      await p.evaluate(() => window.A.R._step(1));
      await T(200);
      assert(!(await counted(p, 2)) && !(await counted(p, 3)), '3 s counted something');
      // back to 2 (asked for: it is the page being read), 8 s more and on → both count, 4 s each
      await p.evaluate(() => window.A.R.goTo(2));
      await T(200);
      await tick(p, 8);
      await p.evaluate(() => window.A.R._step(1));
      await T(300);
      assert((await counted(p, 2)) && (await counted(p, 3)), '8 s: ' + [await counted(p, 2), await counted(p, 3)]);
      const w = await p.evaluate(() => window.A.R._wird());
      assert(w.width === '3/8', 'squares filled: ' + JSON.stringify(w));
      assert(/محطة ١ من ٣/.test(w.cheer), 'station cheer: ' + w.cheer);
      // 4–5: 6 s and on → only 4
      assert((await cur(p)) === 4, 'arrived on ' + (await cur(p)));
      await tick(p, 6);
      await p.evaluate(() => window.A.R._step(1));
      await T(200);
      assert((await counted(p, 4)) && !(await counted(p, 5)), '6 s: ' + [await counted(p, 4), await counted(p, 5)]);
      const w2 = await p.evaluate(() => window.A.R._wird());
      return `squares ${w.width} → ${w2.width}`;
    }, ['tile']);

    await step('Counting: a highlight on the second page moves the page being read; past my portion it needs 10 s', async () => {
      // 6–7 (2 s: where reading goes on moves with it) → on to 8–9 (8 is the portion's last page, 9 is past it)
      await tick(p, 2);
      await p.evaluate(() => window.A.R._step(1));
      await T(300);
      assert((await sp(p)).pages.join() === '8,9' && (await cur(p)) === 8, 'at ' + JSON.stringify(await sp(p)));
      await tick(p, 5);
      // a mouse drag over a line of page 9 (the left page): a highlight there
      const l = await p.evaluate(async () => {
        const R = window.A.R;
        const lines = (await R._lines(9)) || [];
        const r = document.querySelector('.pg[data-p="9"]').getBoundingClientRect();
        const ln = lines.filter((x) => x.x1 - x.x0 > 0.3)[3];
        return ln && { y: r.top + ((ln.t + ln.b) / 2) * r.height, x0: r.left + (ln.x0 + 0.05) * r.width, x1: r.left + (ln.x1 - 0.05) * r.width };
      });
      assert(l, 'no line on page 9');
      await p.mouse.move(l.x1, l.y);
      await p.mouse.down();
      for (let i = 1; i <= 8; i++) await p.mouse.move(l.x1 + ((l.x0 - l.x1) * i) / 8, l.y);
      await p.mouse.up();
      await T(600);
      assert((await cur(p)) === 9, 'the highlight did not move the page being read: ' + (await cur(p)));
      assert(await counted(p, 8), 'the first page (5 s) did not count when the eye moved on');
      await closeSheets(p); // the compose sheet
      await p.evaluate(() => document.querySelectorAll('.hl-draft').forEach((e) => e.remove()));
      // 9 is past my portion: 6 s and on is not enough
      await tick(p, 6);
      await p.evaluate(() => window.A.R._step(1));
      await T(200);
      assert(!(await counted(p, 9)), '9 counted with 6 s past the portion');
      // 10–11, both past the portion: 14 s and on → 10 (10 s), the 4 left are not enough for 11
      assert((await cur(p)) === 10, 'arrived on ' + (await cur(p)));
      await tick(p, 14);
      await p.evaluate(() => window.A.R._step(1));
      await T(200);
      assert((await counted(p, 10)) && !(await counted(p, 11)), '14 s past the portion: ' + [await counted(p, 10), await counted(p, 11)]);
      return 'ok';
    }, ['tile']);

    await step('Counting: turning back counts nothing and arrives on the second page; staying: the first, then the second', async () => {
      assert((await sp(p)).pages.join() === '12,13', 'at ' + (await sp(p)).pages);
      await tick(p, 6);
      await p.evaluate(() => window.A.R._step(-1));
      await T(200);
      assert(!(await counted(p, 12)), 'a turn back counted the page');
      assert((await cur(p)) === 11, 'back: arrived on ' + (await cur(p)));
      await p.evaluate(() => window.A.R._step(1));
      await T(200);
      assert((await cur(p)) === 12, 'on again: ' + (await cur(p)));
      const need = await p.evaluate(() => window.A.R._stayNeed());
      await tick(p, need);
      await T(100);
      assert((await counted(p, 12)) && (await cur(p)) === 13, `after ${need} s: 12 ${await counted(p, 12)}, on ${await cur(p)}`);
      await tick(p, need);
      await T(100);
      assert(await counted(p, 13), `13 not counted after twice ${need} s`);
      return `stay ${need} s`;
    }, ['tile']);

    await step('Looking around: two quick turns show the bar, «ارجع لمكانك» goes back to the spread', async () => {
      await p.evaluate(() => window.A.R._step(1));
      await T(150);
      await p.evaluate(() => window.A.R._step(1));
      await T(400);
      const s = await p.evaluate(() => window.A.R._state());
      assert(s.browsing && !(await p.$eval('#rd-browse', (e) => e.hidden)), 'not looking around: ' + JSON.stringify({ cur: s.cur, front: s.front }));
      await p.click('#rd-browse [data-act="browse-back"]');
      await T(600);
      const s2 = await p.evaluate(() => window.A.R._state());
      assert(s2.spread.pages.join() === '12,13' && !s2.browsing, 'back: ' + JSON.stringify(s2.spread));
      return `front ${s.front}`;
    }, ['tile']);

    await step('«وقفت هنا»: a dot on the left page puts the line on it only; reopening lands on that spread and page', async () => {
      await p.evaluate(() => window.A.R.goTo(12));
      await T(300);
      const dot = await p.$eval('.pg[data-p="13"]', (pg) => {
        const e = pg.querySelectorAll('.pill-edge')[4];
        const r = e.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, pr: e.closest('.pg').getBoundingClientRect().left };
      });
      // the dots of the left page run down its outer (left) edge
      assert(dot.x < dot.pr + 4, 'the left page\'s dots are not on its outer edge: ' + JSON.stringify(dot));
      await p.mouse.click(dot.x, dot.y);
      await until(p, 'place saved', () => { const pl = window.A.R._state().place; return pl && pl.p === 13 && pl.manual; });
      await T(400);
      const lines = await p.$$eval('.place-line', (x) => x.map((e) => e.closest('.pg').dataset.p));
      assert(lines.join() === '13', 'place lines: ' + lines);
      assert((await cur(p)) === 13, 'the dot did not make 13 the page being read');
      await openBook(p, ctx.ar);
      const s = await sp(p);
      assert(s.pages.join() === '12,13' && (await cur(p)) === 13, 'reopened: ' + JSON.stringify(s) + ' cur ' + (await cur(p)));
      // leaving with no line of my own: the page being read is kept (y 0), and reopening is on it
      await p.click('.pg[data-p="13"] .pl-tab');
      await until(p, 'place gone', () => !window.A.R._state().place);
      await p.evaluate(() => window.A.R.goTo(12));
      await T(300);
      await p.evaluate(() => window.A.R.close(true));
      await until(p, 'place saved on leaving', () => { const pl = window.A.S.priv && window.A.S.priv.place && Object.values(window.A.S.priv.place)[0]; return pl && pl.p === 12; });
      await openBook(p, ctx.ar);
      assert((await sp(p)).pages.join() === '12,13' && (await cur(p)) === 12, 'reopened after leaving: ' + (await cur(p)));
      return 'ok';
    }, ['tile']);

    await step('A note\'s «الصفحة» on the left page: its spread, the note flashing, the page being read, nothing counted', async () => {
      const nid = await p.evaluate(async (b) => {
        const { D, S, U } = window.A;
        const id = 'n-spread-' + Date.now().toString(36);
        await D.set('notes/' + id, { b, page: 21, rect: { x: 0.5, y: 0.45, w: 0, h: 0 }, kind: 'note', text: 'على الصفحة الشمال', by: S.me, at: U.nowIso() });
        return id;
      }, ctx.ar);
      await until(p, 'note in', (id) => window.A.S.notes.has(id), nid);
      await p.evaluate(() => window.A.R.close(true));
      await p.evaluate(([b, id]) => window.A.R.open(b, { page: 21, flash: id }), [ctx.ar, nid]);
      await until(p, 'reader open', () => window.A.R.isOpen() && !!document.querySelector('.pg canvas'), null, 30000);
      await T(600);
      const s = await sp(p);
      assert(s.pages.join() === '20,21' && (await cur(p)) === 21, 'at ' + JSON.stringify(s) + ' cur ' + (await cur(p)));
      const on = await p.evaluate((id) => window.A.R._noteOnScreen(id), nid);
      assert(on && on.y > 0 && on.y < 1 && on.x > 0 && on.x < 0.5, 'the note is not on screen on the left: ' + JSON.stringify(on));
      await tick(p, 30);
      assert(!(await counted(p, 21)) && !(await counted(p, 20)), 'a note visit counted a page');
      return JSON.stringify(on);
    }, ['tile']);

    await step('Zoom in: the spread goes on in rows at that zoom (zoomS kept, zoom: untouched); back to the fit: the same spread', async () => {
      await openBook(p, ctx.ar, 16);
      const z0 = await p.evaluate(() => window.A.R._fitZ());
      const zOld = await p.evaluate((b) => JSON.stringify(window.A.U.store.get('zoom:' + b, null)), ctx.ar);
      await p.evaluate((z) => window.A.R._zoom(z * 1.6), z0);
      await T(600);
      const a = await sp(p);
      assert(a.on && a.rows && a.pref && [16, 17].includes(await cur(p)), 'zoomed: ' + JSON.stringify(a));
      const zs = await p.evaluate((b) => window.A.U.store.get('zoomS:' + b, null), ctx.ar);
      assert(zs && typeof zs.wide === 'number', 'zoomS: ' + JSON.stringify(zs));
      assert(zOld === (await p.evaluate((b) => JSON.stringify(window.A.U.store.get('zoom:' + b, null)), ctx.ar)), 'zoom: changed');
      // the two pages still meet at the spine, tops level
      const b0 = await boxes(p);
      const pr = await p.evaluate(() => [16, 17].map((q) => document.querySelector(`.pg[data-p="${q}"]`).getBoundingClientRect().toJSON()));
      assert(Math.abs(pr[0].left - pr[1].right) < 1.5 && Math.abs(pr[0].top - pr[1].top) < 1, 'rows spine: ' + JSON.stringify(pr));
      await p.evaluate((z) => window.A.R._zoom(z * 1.01), z0); // within 2%: settles on the whole spread
      await T(600);
      const b = await sp(p);
      assert(b.on && !b.rows && b.pages.join() === '16,17', 'back: ' + JSON.stringify(b));
      return `${b0.map((x) => x.p)} at ${Math.round((zs.wide / z0) * 100)}%`;
    }, ['tile']);

    await step('The panel beside the page at 1440: the spread re-fits in the room left and stays a spread', async () => {
      await p.keyboard.press('KeyM');
      await until(p, 'panel open', () => !document.querySelector('#rd-panel').hidden);
      await T(700);
      const s = await sp(p);
      const pn = await p.$eval('#rd-panel', (e) => e.getBoundingClientRect().toJSON());
      const b = await boxes(p);
      assert(s.on && s.pages.length === 2, 'not a spread with the panel: ' + JSON.stringify(s));
      for (const x of b) assert(x.r <= pn.left + 2 || x.l >= pn.right - 2, 'a page under the panel: ' + JSON.stringify({ x, pn }));
      const px = await p.evaluate(() => window.A.R._textPx());
      await p.keyboard.press('KeyM');
      await T(500);
      await p.evaluate(() => window.A.U.store.del('rdPanelPin'));
      return `letters ${px}px beside the panel`;
    }, ['tile']);

    await step('The English book mirrors: the cover alone on the right, 2 left of 3; → is on', async () => {
      await openBook(p, ctx.en, 1);
      const a = await sp(p);
      assert(a.on && a.pages.join() === '1' && a.sides[0] === 'r', 'cover: ' + JSON.stringify(a));
      await p.keyboard.press('ArrowRight');
      await T(400);
      const b = await sp(p);
      assert(b.pages.join() === '2,3' && b.sides.join() === 'l,r' && (await cur(p)) === 2, 'pair: ' + JSON.stringify(b));
      const box = await p.evaluate(() => [document.querySelector('#rd-pgin').value, document.querySelector('#rd-pgin').dir]);
      // «٢–٣» drawn left to right (the dash is marked LTR, else the Arabic digits' run turns it «٣–٢»)
      assert(box[0] === `٢${String.fromCharCode(0x200e)}–${String.fromCharCode(0x200e)}٣` && box[1] === 'ltr', 'page box: ' + box);
      return 'ok';
    }, ['tile']);

    await step('A tablet (1180×820) turned upright goes to its own view, and back to the spread sideways', async () => {
      await p.setViewportSize({ width: 1180, height: 820 });
      await openBook(p, ctx.ar, 16);
      assert((await sp(p)).on, 'not a spread at 1180×820');
      await p.setViewportSize({ width: 820, height: 1180 });
      await T(900);
      const up = await sp(p);
      assert(!up.on && up.way === 'scroll' && up.shape === 'up', 'upright: ' + JSON.stringify(up));
      const tiles = await lookTile(p);
      assert(tiles === 3, 'upright tiles: ' + tiles); // package 2: «صفحتين» on every screen
      await p.setViewportSize({ width: 1180, height: 820 });
      await T(900);
      const back = await sp(p);
      assert(back.on && back.pages.includes(16), 'back: ' + JSON.stringify(back));
      await p.setViewportSize({ width: 1440, height: 900 });
      await T(600);
      return 'ok';
    }, ['tile']);

    await step('Phone sideways (844×390, touch): the tile, both pages between the rails, a swipe, the pen on the second page', async () => {
      // a second member of the circle, on a phone held sideways
      const cid = await p.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const U2 = await H.newUser(browser, env, 'spread-phone@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      const q = U2.page, u = U2.context;
      await q.waitForSelector('#join-name', { timeout: 20000 });
      await q.fill('#join-name', 'موبايل');
      await q.click('#join-form button[type=submit]');
      await q.waitForSelector('.shell #screen', { timeout: 20000 });
      await until(q, 'the book', (b) => !!window.A.D.book(b), ctx.ar);
      await q.evaluate(() => { window.A.Goals && (window.A.Goals.off = true); window.A.R._focusSpeed(0.0005); window.A.U.store.set('inkPrefs', { tips: { fingers: 9, hold: 9, mouse: 9, stylus: 9 } }); });
      await openBook(q, ctx.ar, 24);
      assert(!(await sp(q)).on, 'sideways opened as a spread before it was picked');
      const n = await lookTile(q, 'spread');
      assert(n === 3, 'sideways tiles: ' + n);
      // package 2: sideways the spread opens at its home, both pages' words across between the rails (rows)
      await until(q, 'the sideways home', () => { const s = window.A.R._spread(); return s.rows && s.text && s.both; });
      const s = await sp(q);
      const kept = await q.evaluate(() => [window.A.U.store.get('rdWay', null), window.A.U.store.get('rdLandBook', false)]);
      assert(s.on && s.shape === 'land' && kept[0].land === 'spread' && kept[1] === true, 'sideways: ' + JSON.stringify({ s, kept }));
      const rails = await q.evaluate(() => [...document.querySelectorAll('#reader .rd-top, #reader .rd-bot')].map((e) => e.getBoundingClientRect().toJSON()).sort((a, b) => a.left - b.left));
      const cols = await colsOn(q, s.pages);
      for (const c of cols) assert(c.a >= rails[0].right - 2 && c.b <= rails[1].left + 2, 'words under a rail at home: ' + JSON.stringify({ cols, rails }));
      ctx.landPx = await q.evaluate(() => window.A.R._textPx());
      // both pages whole for the rest (package 1)
      await q.evaluate(() => window.A.R._zoom(window.A.R._fitZ()));
      await T(600);
      const b = await boxes(q);
      for (const x of b) assert(x.l >= rails[0].right - 1 && x.r <= rails[1].left + 1 && x.t >= 0 && x.b <= 390, 'a page under a rail: ' + JSON.stringify({ x, rails }));
      const box = await pgBox(q);
      assert(box === '٢٤–٢٥', 'page box in the rail: ' + box);
      // a swipe in the book's direction: on (Arabic: from left to right)
      const cdp = await q.context().newCDPSession(q);
      const sw = async (x0, x1) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: 200, id: 1 }] });
        for (let i = 1; i <= 6; i++) {
          await T(16);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + ((x1 - x0) * i) / 6, y: 200, id: 1 }] });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await T(600);
      };
      await sw(300, 520);
      const s2 = await sp(q);
      assert(s2.pages.join() === '26,27', 'swipe: ' + s2.pages);
      // the pen: a stroke on page 27 (the left page, the second) makes it the page being read
      assert((await cur(q)) === 26, 'cur ' + (await cur(q)));
      await q.evaluate(() => {
        const rd = document.querySelector('.rd');
        const bt = document.createElement('button');
        bt.dataset.act = 'tool';
        bt.dataset.tool = 'ink';
        rd.appendChild(bt);
        bt.click();
        bt.remove();
      });
      await until(q, 'pen on', () => document.querySelector('.rd').dataset.mode === 'ink');
      await T(500);
      const ov = await q.$eval('.pg-ov[data-p="27"]', (e) => e.getBoundingClientRect().toJSON());
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: ov.left + ov.width * 0.3, y: ov.top + ov.height * 0.5, id: 1 }] });
      for (let i = 1; i <= 10; i++) {
        await T(16);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: ov.left + ov.width * (0.3 + i * 0.03), y: ov.top + ov.height * (0.5 + (i % 2 ? 0.02 : 0)), id: 1 }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await T(500);
      const ink = await q.evaluate(() => [window.A.Ink._doc(27), window.A.Ink._doc(26)]);
      assert(ink[0] && ink[0].s && ink[0].s.length === 1 && !(ink[1] && ink[1].s && ink[1].s.length), 'ink: ' + JSON.stringify(ink).slice(0, 200));
      const paths = await q.$$eval('.pg-ov[data-p="27"] svg.ink-pen > *', (x) => x.length);
      assert(paths >= 1, 'no stroke drawn in page 27\'s own layer');
      assert((await cur(q)) === 27, 'the stroke did not move the page being read: ' + (await cur(q)));
      await q.evaluate(() => window.A.Ink.undo());
      await T(300);
      await cdp.detach();
      await H.shot(q, 'sp-sideways');
      await q.evaluate(() => { for (let i = 0; i < 3 && document.querySelector('.rd').dataset.mode !== 'none'; i++) window.A.R.back(); });
      ctx.q = q;
      ctx.u = u;
      return `${b.map((x) => Math.round(x.r - x.l)).join('+')}px between rails at ${Math.round(rails[0].right)}–${Math.round(rails[1].left)}; letters ${ctx.landPx}px at home`;
    }, ['tile']);

    /* ---------- package 2: the spread at any size, and upright phones ---------- */
    const home = (pg, what, fn) => until(pg, what, fn || (() => { const s = window.A.R._spread(); return s.rows && s.text; }));
    await step('Upright phone (390×844): the tile; «صفحتين» opens on one page\'s words across, the map shows the half, the tip once', async () => {
      const q = ctx.q;
      await q.setViewportSize({ width: 390, height: 844 });
      await T(900);
      await openBook(q, ctx.ar, 16, { read: true });
      assert(!(await sp(q)).on, 'upright opened as a spread before it was picked');
      const n = await lookTile(q, 'spread');
      assert(n === 3, 'upright tiles: ' + n);
      await home(q, 'the upright home');
      // the first time upright the page grows in from the open book (a 650 ms transform): measure once it has landed
      await until(q, 'the pull-in landed', () => !document.getAnimations().some((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.contains && a.effect.target.contains(document.querySelector('.pg[data-p="16"]'))));
      const s = await sp(q);
      assert(!s.both && (await cur(q)) === 16 && (await pgBox(q)) === '١٦' && s.map === '01', 'home: ' + JSON.stringify(s) + ' box ' + (await pgBox(q)));
      const c = (await colsOn(q, [16]))[0];
      assert(c.a >= 0 && c.b <= 390 && c.b - c.a > 390 * 0.75, 'the words are not across the screen: ' + JSON.stringify(c));
      const px = await q.evaluate(() => window.A.R._textPx());
      assert(px >= 9, 'letters ' + px);
      const tip = await tipNow(q);
      assert(/^first\|.*الشمال/.test(tip), 'tip: ' + tip);
      const kept = await q.evaluate((b) => [window.A.U.store.get('rdWay', null), window.A.U.store.get('zoomS:' + b, null)], ctx.ar);
      assert(kept[0].up === 'spread' && kept[1].up === 'text', 'kept: ' + JSON.stringify(kept));
      await H.shot(q, 'sp-upright-home');
      await openBook(q, ctx.ar, 16, { read: true });
      await home(q, 'the upright home again');
      await T(500);
      assert(!/^first/.test(await tipNow(q)), 'the tip came twice');
      ctx.up = 1;
      return `letters ${px}px, words ${Math.round(c.a)}–${Math.round(c.b)}`;
    }, ['q']);

    await step('The reading step upright: down page 16, across to 17, down, then 18 — and back the same way', async () => {
      const q = ctx.q;
      const stops = (await q.evaluate(() => window.A.R._stops())).list.map((x) => +x.split(':')[0]);
      assert(stops[0] === 16 && stops[stops.length - 1] === 17 && stops.includes(17), 'stops: ' + stops); // a short page: one band each
      const seen = [];
      for (let i = 0; i < 30; i++) {
        await q.evaluate(() => window.A.R._step(1));
        await settle(q);
        const s = await sp(q);
        seen.push(await cur(q));
        if (s.slot !== 8) break;
        const c = (await colsOn(q, [seen[seen.length - 1]]))[0];
        assert(c.a >= -2 && c.b <= 392, `step ${i + 1}: page ${seen[seen.length - 1]}'s words not across: ` + JSON.stringify(c));
      }
      assert(seen.join() === [...stops.slice(1), 18].join(), 'forward: ' + seen + ' stops ' + stops);
      const back = [];
      for (let i = 0; i < 30; i++) {
        await q.evaluate(() => window.A.R._step(-1));
        await settle(q);
        back.push(await cur(q));
        if ((await sp(q)).slot === 7) break;
      }
      assert(back.join() === [...stops.slice().reverse(), 15].join(), 'back: ' + back);
      return `${seen.join(' → ')} | ${back.join(' → ')}`;
    }, ['up']);

    await step('A swipe pans; a swipe from the edge turns (push past the edge)', async () => {
      const q = ctx.q;
      await openBook(q, ctx.ar, 16, { read: true });
      await home(q, 'home');
      await settle(q);
      const cdp = await q.context().newCDPSession(q);
      const L0 = await q.evaluate(() => document.querySelector('#rd-scroll').scrollLeft);
      await touchSwipe(cdp, 120, 300, 500); // towards the facing page (on the left in an Arabic book)
      await settle(q);
      const a = await sp(q);
      const L1v = await q.evaluate(() => document.querySelector('#rd-scroll').scrollLeft);
      assert(a.slot === 8, 'a swipe in the middle turned: ' + JSON.stringify(a));
      // at the left edge: the same swipe turns to the next spread
      await q.evaluate(() => (document.querySelector('#rd-scroll').scrollLeft = 0));
      await T(300);
      await touchSwipe(cdp, 120, 300, 500);
      await settle(q);
      const b = await sp(q);
      await cdp.detach();
      assert(b.slot === 9 && (await cur(q)) === 18, 'from the edge: ' + JSON.stringify(b));
      return `panned ${Math.round(L0)} → ${Math.round(L1v)}, then turned to ${b.pages}`;
    }, ['up']);

    await step('A pinch out shows both pages, too small to count; a double tap on the left page goes home on it', async () => {
      const q = ctx.q;
      await openBook(q, ctx.ar, 20, { read: true });
      await home(q, 'home');
      await settle(q);
      const cdp = await q.context().newCDPSession(q);
      const pt = (x, id) => ({ x, y: 420, id });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt(80, 1), pt(310, 2)] });
      for (let i = 1; i <= 8; i++) {
        await T(16);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pt(80 + i * 12, 1), pt(310 - i * 12, 2)] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await T(700);
      const s = await sp(q);
      assert(!s.rows && s.both && !s.legible && (await pgBox(q)) === '٢٠–٢١', 'both pages: ' + JSON.stringify(s) + ' box ' + (await pgBox(q)));
      assert(/^over\|/.test(await tipNow(q)), 'the overview tip: ' + (await tipNow(q)));
      const d0 = await q.evaluate(() => JSON.stringify(window.A.R._state().dwell));
      await tick(q, 120);
      assert(d0 === (await q.evaluate(() => JSON.stringify(window.A.R._state().dwell))) && !(await counted(q, 20)) && !(await counted(q, 21)), 'the overview counted');
      await H.shot(q, 'sp-upright-both');
      // the marks shrink with the small pages (--mk), and come back whole at home
      const mk = await q.evaluate(() => ({ k: window.A.R._mk(), cls: document.querySelector('.rd-pages').classList.contains('mk') }));
      assert(mk.cls && +mk.k >= 0.6 && +mk.k < 0.98, 'marks not scaled with the pages: ' + JSON.stringify(mk));
      const r = await q.$eval('.pg[data-p="21"]', (e) => e.getBoundingClientRect().toJSON());
      await q.touchscreen.tap(r.left + r.width * 0.8, r.top + r.height * 0.4);
      await T(90);
      await q.touchscreen.tap(r.left + r.width * 0.8, r.top + r.height * 0.4);
      await home(q, 'home on 21');
      await settle(q);
      assert((await cur(q)) === 21 && !(await sp(q)).both, 'after the double tap: ' + (await cur(q)));
      assert((await q.evaluate(() => window.A.R._mk())) === '', 'marks still small at home');
      const c = (await colsOn(q, [21]))[0];
      assert(c.a >= -2 && c.b <= 392, '21 not across: ' + JSON.stringify(c));
      return `letters in the overview ${s.legible ? '≥' : '<'} 6px`;
    }, ['up']);

    await step('The little map: a tap shows both pages, a tap again comes back to the same spot; a tap on a page goes home on it', async () => {
      const q = ctx.q;
      assert((await sp(q)).map === '10', 'map on 21: ' + (await sp(q)).map);
      const t0 = await q.evaluate(() => [document.querySelector('#rd-scroll').scrollTop, document.querySelector('#rd-scroll').scrollLeft]);
      await q.click('.rd-map');
      await T(600);
      const a = await sp(q);
      assert(!a.rows && a.both && a.map === '11', 'map → both: ' + JSON.stringify(a));
      await q.click('.rd-map');
      await home(q, 'back home');
      await settle(q);
      const t1 = await q.evaluate(() => [document.querySelector('#rd-scroll').scrollTop, document.querySelector('#rd-scroll').scrollLeft]);
      assert((await cur(q)) === 21 && Math.abs(t1[0] - t0[0]) < 30 && Math.abs(t1[1] - t0[1]) < 30, 'not back on the spot: ' + JSON.stringify({ t0, t1 }));
      await q.click('.rd-map');
      await T(600);
      const r = await q.$eval('.pg[data-p="20"]', (e) => e.getBoundingClientRect().toJSON());
      await q.touchscreen.tap(r.left + r.width * 0.3, r.top + r.height * 0.5);
      await home(q, 'home on 20');
      await settle(q);
      assert((await cur(q)) === 20 && (await sp(q)).map === '01', 'a tap on 20: ' + (await cur(q)));
      return 'ok';
    }, ['up']);

    await step('Zoomed onto the first page and scrolled on to the next spread: the facing page is not counted', async () => {
      const q = ctx.q;
      await openBook(q, ctx.ar, 28, { read: true });
      await home(q, 'home');
      await settle(q);
      assert((await cur(q)) === 28, 'cur ' + (await cur(q)));
      await tick(q, 12); // past my portion a page needs 10 s
      for (let i = 0; i < 40 && (await sp(q)).slot === 14; i++) await scrollBy(q, 120), await T(80);
      await settle(q);
      assert((await cur(q)) === 30, 'scrolled down to ' + (await cur(q)));
      assert((await counted(q, 28)) && !(await counted(q, 29)), 'counted: ' + [await counted(q, 28), await counted(q, 29)]);
      return 'ok';
    }, ['up']);

    await step('A note\'s «الصفحة» in rows lands on its half and spot; a heading in rows sits 22% down', async () => {
      const q = ctx.q;
      const nid = await q.evaluate(async (b) => {
        const { D, S, U } = window.A;
        const id = 'n-rows-' + Date.now().toString(36);
        await D.set('notes/' + id, { b, page: 33, rect: { x: 0.5, y: 0.55, w: 0, h: 0 }, kind: 'note', text: 'في الصفحة الشمال', by: S.me, at: U.nowIso() });
        return id;
      }, ctx.ar);
      await until(q, 'note in', (id) => window.A.S.notes.has(id), nid);
      await openBook(q, ctx.ar, 32, { read: true });
      await home(q, 'home');
      await q.evaluate(([id]) => window.A.R.goTo(33, id), [nid]);
      await T(1500);
      const on = await q.evaluate((id) => window.A.R._noteOnScreen(id), nid);
      assert(on && Math.abs(on.y - 0.4) < 0.08 && on.x > 0.3 && on.x < 0.7 && (await cur(q)) === 33, 'note: ' + JSON.stringify(on) + ' cur ' + (await cur(q)));
      // a heading on page 32 (both directions are the same code): its line 22% down the screen
      const hid = await q.evaluate(async (b) => {
        const { D, S, U } = window.A;
        const id = 'h-rows-' + Date.now().toString(36);
        await D.set('heads/' + id, { b, page: 32, y: 0.5, l: 1, t: 'فصل في الصفحتين', by: S.me, at: U.nowIso() });
        return id;
      }, ctx.ar);
      await until(q, 'heading in', (id) => window.A.Hd.hand(window.A.R.bookId()).some((h) => h.id === id), hid);
      await T(3000); // the note's own re-aim (goToNote, ~3 s) is over
      await q.evaluate(() => window.A.R.goToY(32, 0.5));
      await T(500);
      const hy = await q.evaluate(() => { const sc = document.querySelector('#rd-scroll'); const pg = document.querySelector('.pg[data-p="32"]').getBoundingClientRect(); return (pg.top + pg.height * 0.5 - sc.getBoundingClientRect().top) / sc.clientHeight; });
      assert(Math.abs(hy - 0.22) < 0.03 && (await cur(q)) === 32, 'heading line at ' + hy);
      ctx.hid = hid;
      return `note at ${on.x.toFixed(2)}, ${on.y.toFixed(2)}; heading at ${hy.toFixed(2)}`;
    }, ['up']);

    await step('The English book upright: home on page 2, the facing page is to the right (the tip), the step walks 2 → 3 → 4', async () => {
      const q = ctx.q;
      await q.evaluate(() => window.A.U.store.del('rdSpTip'));
      await openBook(q, ctx.en, 2, { read: true });
      await home(q, 'home');
      const s = await sp(q);
      assert((await cur(q)) === 2 && s.map === '10', 'home: ' + JSON.stringify(s));
      const tip = await tipNow(q);
      assert(/^first\|.*اليمين/.test(tip), 'tip: ' + tip);
      const seen = [];
      for (let i = 0; i < 20; i++) {
        await q.evaluate(() => window.A.R._step(1));
        await settle(q);
        seen.push(await cur(q));
        if ((await sp(q)).slot !== 1) break;
      }
      const u = [...new Set(seen)];
      assert(u.join() === '2,3,4' || u.join() === '3,4', 'walk: ' + seen);
      await H.shot(q, 'sp-upright-english');
      return seen.join(' → ');
    }, ['up']);

    /* ---------- package 3: the finish ---------- */
    const face = (pg) => pg.evaluate(() => { const e = document.querySelector('#rd-face'); if (!e || e.hidden) return null; const r = e.getBoundingClientRect(); return { t: e.textContent.trim(), side: e.dataset.side, l: r.left, r: r.right, h: r.height }; });
    await step('Upright: the facing-page pill «‹ ص ٣٧» at the foot of 36 on the spine\'s side; a tap glides to 37; none once the facing page is read', async () => {
      const q = ctx.q;
      await openBook(q, ctx.ar, 36, { read: true });
      await home(q, 'home');
      await settle(q);
      assert((await cur(q)) === 36 && !(await face(q)), 'before the foot: ' + (await cur(q)) + ' ' + JSON.stringify(await face(q)));
      // down the page by the wheel (the reader's own scroll)
      await q.mouse.move(195, 420);
      for (let i = 0; i < 14 && !(await face(q)) && (await cur(q)) === 36; i++) await q.mouse.wheel(0, 40), await T(200);
      const f = await face(q);
      assert(f && /٣٧/.test(f.t) && f.side === 'l' && f.l < 60 && f.h >= 44, 'the pill: ' + JSON.stringify(f) + ' cur ' + (await cur(q)));
      await H.shot(q, 'sp-face');
      await q.tap('#rd-face');
      await settle(q);
      await T(300);
      const c = (await colsOn(q, [37]))[0];
      assert((await cur(q)) === 37 && !(await face(q)) && c.a >= -2 && c.b <= 392, 'after the tap: ' + (await cur(q)) + ' ' + JSON.stringify(c));
      // a page that fits the screen: the pill after a few seconds on it, without scrolling
      await openBook(q, ctx.ar, 38, { read: true });
      await home(q, 'home on 38');
      await settle(q);
      const one = (await q.evaluate(() => window.A.R._stops())).list.filter((x) => x.startsWith('38:')).length === 1;
      if (one) {
        await tick(q, 6);
        assert(await face(q), 'no pill after 6 s on a page that fits');
      }
      // the facing page read already: no pill
      await openBook(q, ctx.ar, 34, { read: true });
      await q.evaluate(() => window.A.R._markSeen(35));
      await home(q, 'home on 34');
      await settle(q);
      await q.mouse.move(195, 420);
      for (let i = 0; i < 4 && (await cur(q)) === 34; i++) await q.mouse.wheel(0, 40), await T(200);
      await tick(q, 6);
      assert(!(await face(q)), 'a pill for a page read already');
      return `${f.t} on the ${f.side === 'l' ? 'left' : 'right'}${one ? '; after 6 s on 38' : ''}`;
    }, ['up']);

    await step('Upright at home: a pan that stops between the halves settles on the half with more of the screen', async () => {
      const q = ctx.q;
      await openBook(q, ctx.ar, 20, { read: true });
      await home(q, 'home');
      await settle(q);
      const L0 = await q.evaluate(() => document.querySelector('#rd-scroll').scrollLeft);
      const cdp = await q.context().newCDPSession(q);
      const pan = async (dx) => {
        // slow (not a swipe): the finger moves dx and lifts
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 120, y: 500, id: 1 }] });
        for (let i = 1; i <= 16; i++) {
          await T(50);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 120 + (dx * i) / 16, y: 500, id: 1 }] });
        }
        await T(60);
        const mid = await q.evaluate(() => document.querySelector('#rd-scroll').scrollLeft);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await T(400);
        await settle(q);
        await T(300);
        await settle(q);
        return mid;
      };
      const m1 = await pan(110);
      const L1 = await q.evaluate(() => document.querySelector('#rd-scroll').scrollLeft);
      assert(Math.abs(m1 - L0) > 40, 'the pan did not move the view: ' + JSON.stringify({ L0, m1 }));
      assert(Math.abs(L1 - L0) < 6 && (await cur(q)) === 20, 'did not settle back on 20: ' + JSON.stringify({ L0, m1, L1, cur: await cur(q) }));
      const m2 = await pan(250);
      const c = (await colsOn(q, [21]))[0];
      await cdp.detach();
      assert((await cur(q)) === 21 && c.a >= -2 && c.b <= 392, 'did not settle on 21: ' + JSON.stringify({ m2, c, cur: await cur(q) }));
      return `${Math.round(L0)} → ${Math.round(m1)} → ${Math.round(L1)}; then 21`;
    }, ['up']);

    await step('Upright, the first time: both pages show, then the view pulls in to the half being read; a tool from both pages goes home first', async () => {
      const q = ctx.q;
      await openBook(q, ctx.ar, 20, { read: true });
      await home(q, 'home');
      await q.evaluate(() => { window.A.U.store.del('rdSpPull'); window.A.R._way('scroll'); });
      await T(500);
      await q.evaluate(() => window.A.R._way('spread'));
      await T(350);
      const a = await sp(q);
      assert(a.on && a.both && !a.rows, 'not on both pages first: ' + JSON.stringify(a));
      await home(q, 'pulled in');
      const b = await sp(q);
      assert(b.pull > 0 && !b.both && [20, 21].includes(await cur(q)), 'no pull-in: ' + JSON.stringify(b));
      // again: no pull (once a device)
      await q.evaluate(() => window.A.R._way('scroll'));
      await T(400);
      await q.evaluate(() => window.A.R._way('spread'));
      await home(q, 'home again');
      assert((await sp(q)).pull === b.pull, 'pulled in twice');
      // both pages whole (the map), then «ظلّل»: home on the page being read first
      await settle(q);
      const c0 = await cur(q);
      await q.click('.rd-map');
      await T(600);
      assert((await sp(q)).both && !(await sp(q)).rows, 'the map did not show both');
      await q.evaluate(() => { const rd = document.querySelector('.rd'), bt = document.createElement('button'); bt.dataset.act = 'tool'; bt.dataset.tool = 'hl'; rd.appendChild(bt); bt.click(); bt.remove(); });
      await home(q, 'home for the tool');
      assert((await cur(q)) === c0 && (await q.evaluate(() => document.querySelector('.rd').dataset.mode)) === 'hl', 'tool: ' + (await cur(q)));
      await q.evaluate(() => { const rd = document.querySelector('.rd'), bt = document.createElement('button'); bt.dataset.act = 'tool'; bt.dataset.tool = 'hl'; rd.appendChild(bt); bt.click(); bt.remove(); });
      return 'ok';
    }, ['up']);

    await step('Phone sideways, home: both pages\' words across; going down the spread and back up moves the eye to the second page', async () => {
      const q = ctx.q;
      await q.setViewportSize({ width: 844, height: 390 });
      await T(900);
      await q.evaluate((b) => { const U = window.A.U, k = 'zoomS:' + b, v = U.store.get(k, {}); delete v.land; U.store.set(k, v); }, ctx.ar);
      await openBook(q, ctx.ar, 24, { read: true });
      await home(q, 'the sideways home', () => { const s = window.A.R._spread(); return s.rows && s.text && s.both; });
      await settle(q);
      assert((await cur(q)) === 24 && (await pgBox(q)) === '٢٤–٢٥', 'home: ' + (await cur(q)) + ' ' + (await pgBox(q)));
      const stops = (await q.evaluate(() => window.A.R._stops())).list.map((x) => x.split(':'));
      assert(stops[0][0] === '24' && stops[stops.length - 1][0] === '25' && stops.find((x) => x[0] === '25')[1] === stops[0][1], 'sideways stops: ' + stops.map((x) => x.join(':')));
      await tick(q, 12);
      for (let i = 0; i < 40 && !(await sp(q)).deep; i++) await scrollBy(q, 40), await T(80);
      assert((await sp(q)).deep && (await cur(q)) === 24, 'not deep: ' + JSON.stringify(await sp(q)));
      for (let i = 0; i < 40 && (await cur(q)) === 24; i++) await scrollBy(q, -40), await T(80);
      assert((await cur(q)) === 25 && (await counted(q, 24)), 'the second pass: cur ' + (await cur(q)) + ' 24 counted ' + (await counted(q, 24)));
      await H.shot(q, 'sp-sideways-home');
      return `${stops.length} stops`;
    }, ['up']);

    await step('Phones sideways (568×320, 740×360 Arabic and English, 844×390 English): home is one page\'s words across, letters ≥ 10px, the page counts; 844×390 Arabic keeps both pages (≥ 10px); zoomed, the dots and the tab keep off the rails; a tool\'s hint leaves the page box in the rail', async () => {
      const q = ctx.q, out = [];
      const railsOf = () => q.evaluate(() => [...document.querySelectorAll('#reader .rd-top, #reader .rd-bot')].map((e) => e.getBoundingClientRect().toJSON()).sort((a, b) => a.left - b.left).map((r) => [r.left, r.right]));
      // the cut-off is 10px for Arabic and English alike (owner, 2026-11-30): 740×360 Arabic (8.8px) and 844×390
      // English (7.3px) open on one page; 844×390 Arabic (10.5px) keeps both
      for (const [w, h, b, pg, both] of [[568, 320, ctx.ar, 16, false], [740, 360, ctx.ar, 16, false], [740, 360, ctx.en, 4, false], [844, 390, ctx.en, 4, false], [844, 390, ctx.ar, 16, true]]) {
        await q.setViewportSize({ width: w, height: h });
        await T(700);
        await q.evaluate((x) => { const U = window.A.U, k = 'zoomS:' + x, v = U.store.get(k, {}); delete v.land; U.store.set(k, v); }, b);
        await openBook(q, b, pg, { read: true });
        if (!(await sp(q)).on) await lookTile(q, 'spread');
        await home(q, `home at ${w}×${h}`);
        await settle(q);
        const s = await sp(q), px = await q.evaluate(() => window.A.R._textPx());
        const tag = `${w}×${h} ${b === ctx.en ? 'en' : 'ar'}`;
        assert(s.legible && px >= 10, `${tag}: letters ${px}px ${JSON.stringify(s).slice(0, 160)}`);
        assert(s.both === both && s.text, `${tag}: both ${s.both} (want ${both}), words across ${s.text}, ${px}px`);
        // one page's words across, still a spread: the facing page a slide away (rows, panning)
        if (!both) assert(s.on && s.rows, `${tag}: not a spread in rows ${JSON.stringify(s).slice(0, 200)}`);
        if (w === 740 && b === ctx.ar) await H.shot(q, 'sp-740-ar-one');
        const rl0 = await railsOf(), cols = await colsOn(q, s.pages);
        for (const c of cols) assert(c.a >= rl0[0][1] - 2 && c.b <= rl0[1][0] + 2, `${w}×${h}: words under a rail at home ${JSON.stringify({ cols, rl0 })}`);
        const c = await cur(q);
        await tick(q, 95);
        assert(await counted(q, c), `${w}×${h}: page ${c} not counted at home`);
        out.push(`${tag}:${px}px${s.both ? ' both' : ' one'}`);
      }
      // zoomed in (rows) at 568×320, «وقفت هنا» on the left page: its dots, lit dot and tab between the words and the rails
      await q.setViewportSize({ width: 568, height: 320 });
      await T(700);
      await openBook(q, ctx.ar, 16, { read: true });
      await home(q, 'home at 568');
      await q.evaluate(() => { const b = document.createElement('button'); b.dataset.act = 'place'; b.dataset.p = 17; b.dataset.y = '0.32'; document.querySelector('#reader .rd').appendChild(b); b.click(); b.remove(); });
      await T(500);
      await q.evaluate(() => window.A.R._zoom(window.A.R._fitZ() * 3));
      await T(800);
      await q.evaluate(() => window.A.R.goTo(17));
      await T(900);
      const rl = await railsOf();
      const under = await q.evaluate(([L0, R0]) => {
        const bad = [];
        for (const e of document.querySelectorAll('.pg[data-p="17"] .pill-edge, .pg[data-p="17"] .pl-tab')) {
          const r = e.getBoundingClientRect();
          if (!r.width || r.bottom < 0 || r.top > innerHeight) continue;
          if (r.left < L0 - 1 || r.right > R0 + 1) bad.push(e.className + '@' + Math.round(r.left) + '–' + Math.round(r.right));
        }
        return { bad, n: document.querySelectorAll('.pg[data-p="17"] .pill-edge').length, tab: !!document.querySelector('.pg[data-p="17"] .pl-tab') };
      }, [rl[0][1], rl[1][0]]);
      assert(under.n && under.tab && !under.bad.length, 'under a rail: ' + JSON.stringify({ under, rl }));
      await H.shot(q, 'sp-small-zoomed');
      // a tool's hint at 568×320 and 740×360: the page box stays inside the tools rail
      await q.evaluate(() => window.A.R._way('scroll'));
      await T(600);
      for (const [w, h] of [[740, 360], [568, 320]]) {
        await q.setViewportSize({ width: w, height: h });
        await T(800);
        for (const t of ['hl', 'pin']) {
          await q.evaluate((x) => document.querySelector(`#reader [data-tool="${x}"]`).click(), t);
          await T(400);
          const m = await q.evaluate(() => {
            const b = document.querySelector('#reader .rd-bot').getBoundingClientRect(), g = document.querySelector('#reader .rd-bot .rd-pg').getBoundingClientRect();
            return { hint: !document.querySelector('#rd-hint').hidden, top: Math.round(g.top), bot: Math.round(g.bottom), rail: Math.round(b.bottom), h: Math.round(g.height) };
          });
          assert(m.hint && m.h > 30 && m.bot <= m.rail - 2, `${w}×${h} ${t}: the page box out of the rail ${JSON.stringify(m)}`);
          if (w === 568 && t === 'hl') await H.shot(q, 'sp-small-hint');
          await q.evaluate(() => { const on = document.querySelector('#reader .tool.on'); on && on.click(); });
          await T(300);
        }
      }
      await q.setViewportSize({ width: 844, height: 390 });
      await T(600);
      return out.join(', ');
    }, ['up']);

    await step('Laptop, zoomed in (rows): the eye-line picks the page, sticky to 60%; ctrl-wheel keeps the point under the mouse', async () => {
      await p.setViewportSize({ width: 1440, height: 900 });
      await openBook(p, ctx.ar, 16, { read: true });
      const z0 = await p.evaluate(() => window.A.R._fitZ());
      await p.evaluate((z) => window.A.R._zoom(z * 2.4), z0);
      await T(500);
      await p.evaluate(() => window.A.R.goTo(16));
      await T(500);
      let s = await sp(p);
      assert(s.rows && !s.both && (await cur(p)) === 16 && (await pgBox(p)) === '١٦', 'rows on 16: ' + JSON.stringify(s));
      const mid = await p.evaluate(() => document.querySelector('.pg[data-p="16"]').offsetLeft);
      const at = async (f) => { await p.evaluate(([m, x]) => (document.querySelector('#rd-scroll').scrollLeft = m - x), [mid, f * 1440]); await T(300); return cur(p); };
      const c1 = await at(0.5), c2 = await at(0.7), c3 = await at(0.5), c4 = await at(0.3);
      assert(c1 === 16 && c2 === 17 && c3 === 17 && c4 === 16, 'eye-line: ' + [c1, c2, c3, c4]);
      // ctrl + wheel at a point on page 16: the same spot of the page stays under the mouse
      const spot = () => p.evaluate(() => { const e = document.elementFromPoint(500, 450).closest('.pg'); const r = e.getBoundingClientRect(); return { p: +e.dataset.p, fx: (500 - r.left) / r.width, fy: (450 - r.top) / r.height }; });
      const a = await spot();
      await p.mouse.move(500, 450);
      await p.keyboard.down('Control');
      await p.mouse.wheel(0, -120);
      await p.keyboard.up('Control');
      await T(700);
      const b = await spot();
      assert(a.p === b.p && Math.abs(a.fx - b.fx) < 0.01 && Math.abs(a.fy - b.fy) < 0.01, 'the point moved: ' + JSON.stringify({ a, b }));
      const zs = await p.evaluate((k) => window.A.U.store.get('zoomS:' + k, null), ctx.ar);
      assert(typeof zs.wide === 'number' && zs.wide > z0 * 2.4, 'zoomS: ' + JSON.stringify(zs));
      await H.shot(p, 'sp-laptop-rows');
      return `page ${a.p} at ${a.fx.toFixed(2)},${a.fy.toFixed(2)}`;
    }, ['tile']);

    await step('Laptop rows: the step order, a note, leaving zoomed saves the line and x, reopening is on them', async () => {
      await p.evaluate(() => window.A.R.goTo(16));
      await T(400);
      const stops = (await p.evaluate(() => window.A.R._stops())).list.map((x) => +x.split(':')[0]);
      assert(stops[0] === 16 && stops[stops.length - 1] === 17, 'stops: ' + stops);
      await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
      const seen = [];
      for (let i = 0; i < 30; i++) {
        await p.keyboard.press('Space');
        await settle(p);
        seen.push(await cur(p));
        if ((await sp(p)).slot !== 8) break;
      }
      assert(seen.join() === [...stops.slice(1), 18].join(), 'Space walk: ' + seen + ' / ' + stops);
      await p.keyboard.press('ArrowRight'); // back, in an Arabic book
      await settle(p);
      assert((await cur(p)) === 17 && (await sp(p)).slot === 8, '→ back: ' + (await cur(p)));
      // leaving zoomed: «وقفت هنا» keeps the line and the part of it
      await p.evaluate(() => (document.querySelector('#rd-scroll').scrollTop += 200));
      await T(400);
      const a0 = await p.evaluate(() => window.A.R._anchor());
      await p.evaluate(() => window.A.R.close(true));
      await until(p, 'place saved', () => { const pl = window.A.S.priv && window.A.S.priv.place && Object.values(window.A.S.priv.place).find((x) => x.p === 17); return pl && pl.x != null; });
      const pl = await p.evaluate((b) => window.A.S.priv.place[b], ctx.ar);
      await openBook(p, ctx.ar);
      await T(400);
      const a1 = await p.evaluate(() => window.A.R._anchor());
      assert((await sp(p)).rows && a1.p === 17 && Math.abs(a1.fy - pl.y) < 0.02 && Math.abs(a1.fx - pl.x) < 0.05, 'reopened: ' + JSON.stringify({ pl, a0, a1 }));
      return `place ${JSON.stringify({ p: pl.p, y: pl.y, x: pl.x })}`;
    }, ['tile']);

    await step('Laptop, both pages whole: a heading from the contents flashes its mark; Settings\' «صفحة صفحة» switch keeps «صفحتين»', async () => {
      await p.evaluate(() => window.A.R._zoom(window.A.R._fitZ()));
      await T(400);
      if (ctx.hid) {
        await until(p, 'the heading here', (id) => window.A.Hd.hand(window.A.R.bookId()).some((h) => h.id === id), ctx.hid, 20000);
        await p.evaluate(() => window.A.R.goToY(32, 0.5));
        await until(p, 'the heading\'s mark flashes', () => !!document.querySelector('.pg[data-p="32"] .hdm.flash'), null, 4000);
        assert((await sp(p)).pages.join() === '32,33' && (await cur(p)) === 32, 'heading: ' + JSON.stringify(await sp(p)));
      }
      await p.evaluate(() => window.A.R.close(true));
      await p.evaluate(() => window.A.V.actions['rd-paged']({ dataset: { v: 'scroll' } }));
      await T(300);
      await openBook(p, ctx.ar, 16);
      const s = await sp(p);
      const w = await p.evaluate(() => window.A.U.store.get('rdWay', null));
      assert(s.on && s.way === 'spread' && w.up === 'scroll' && w.wide === 'spread', 'after the Settings switch: ' + JSON.stringify({ s, w }));
      return JSON.stringify(w);
    }, ['tile']);

    await step('Laptop: «الصفحتين كلهم / كبّر الكلام» in the ٪ pill\'s menu;«كبّر الكلام» fits both pages\' words, bigger and whole, kept for the book', async () => {
      await p.setViewportSize({ width: 1440, height: 900 });
      await openBook(p, ctx.ar, 16, { read: true });
      await p.evaluate(() => window.A.R._zoom(window.A.R._fitZ()));
      await until(p, 'the segment', () => { const w = document.querySelector('#rd-wfit'); return w && !w.hidden; });
      const seg = () => p.$$eval('#rd-wfit button', (x) => x.map((b) => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' / '));
      const s0 = await seg();
      assert(s0 === 'الصفحتين كلهم* / كبّر الكلام', 'segment: ' + s0);
      const px0 = await p.evaluate(() => window.A.R._textPx());
      // the segment lives in the ٪ pill's menu (owner, 2026-11-29: one pill for − ٪ + and the two homes)
      await p.click('#rd-zoom');
      await p.waitForSelector('#rd-zm:not([hidden]) #rd-wfit [data-v="text"]', { timeout: 5000 });
      await p.click('#rd-wfit [data-v="text"]');
      await until(p, 'the menu closed', () => document.querySelector('#rd-zm').hidden);
      await until(p, 'the words across', () => { const s = window.A.R._spread(); return s.rows && s.text && s.both; });
      await settle(p);
      const px1 = await p.evaluate(() => window.A.R._textPx());
      assert(px1 > px0 * 1.05, `letters ${px0} → ${px1}`);
      assert((await seg()) === 'الصفحتين كلهم / كبّر الكلام*', 'segment after: ' + (await seg()));
      const s = await sp(p);
      const cols = await colsOn(p, s.pages);
      for (const c of cols) assert(c.a >= 0 && c.b <= 1440, 'words cut across: ' + JSON.stringify(cols));
      // the block of words, top to foot, between the bars
      const blk = await p.evaluate((ps) => {
        const y = window.A.R._tbx().y;
        // (the dock's own row: a prompt above it comes and goes, and the fit leaves it out, as barRoom does)
        return { bars: [document.querySelector('#reader .rd-top').getBoundingClientRect().bottom, document.querySelector('#reader .rd-botrow').getBoundingClientRect().top], b: ps.map((q) => { const r = document.querySelector(`.pg[data-p="${q}"]`).getBoundingClientRect(); return [r.top + y[0] * r.height, r.top + y[1] * r.height]; }) };
      }, s.pages);
      for (const [a, b] of blk.b) assert(a >= blk.bars[0] - 4 && b <= blk.bars[1] + 4, 'words under a bar: ' + JSON.stringify(blk));
      assert(!(await p.$('#reader .rd.ui-off')), 'the bars hid');
      const zs = await p.evaluate((b) => window.A.U.store.get('zoomS:' + b, null), ctx.ar);
      assert(zs.wide === 'text', 'zoomS: ' + JSON.stringify(zs));
      await H.shot(p, 'sp-laptop-text');
      // one step is the next spread, still the words across; the keys keep the bars
      await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
      await p.keyboard.press('Space');
      await settle(p);
      const s2 = await sp(p);
      assert(s2.pages.join() === '18,19' && s2.text && !(await p.$('#reader .rd.ui-off')), 'Space: ' + JSON.stringify(s2));
      // reopening: the words across again
      await openBook(p, ctx.ar, 18, { read: true });
      await until(p, 'reopened at the words', () => { const s = window.A.R._spread(); return s.rows && s.text; });
      // «حجم الكلام»: the same two tiles
      await p.evaluate(() => [...document.querySelectorAll('#reader .rd-lookb, #reader .rd-lookt')].find((b) => b.offsetWidth).click());
      await p.waitForSelector('.sheet .rdm-wfit');
      const tiles = await p.$$eval('.sheet .rdm-wfit button', (x) => x.map((b) => b.querySelector('b').textContent + (b.classList.contains('on') ? '*' : '')).join(' / '));
      assert(tiles === 'الصفحتين كلهم / كبّر الكلام*' && !(await p.$('.sheet .rdm-text')), 'sheet: ' + tiles);
      await p.click('.sheet .rdm-wfit [data-lk="wpage"]');
      await until(p, 'both whole', () => { const s = window.A.R._spread(); return !s.rows && s.both; });
      await closeSheets(p);
      return `letters ${px0} → ${px1}px`;
    }, ['tile']);

    await step('Laptop: the notes panel beside a spread lists both pages, the page being read first', async () => {
      const ids = await p.evaluate(async (b) => {
        const { D, S, U } = window.A;
        const mk = async (page, t) => { const id = 'n-both-' + page + '-' + Date.now().toString(36); await D.set('notes/' + id, { b, page, rect: { x: 0.4, y: 0.3, w: 0.2, h: 0.04 }, kind: 'note', text: t, by: S.me, at: U.nowIso() }); return id; };
        return [await mk(16, 'على ص ١٦'), await mk(17, 'على ص ١٧')];
      }, ctx.ar);
      await until(p, 'notes in', (x) => x.every((id) => window.A.S.notes.has(id)), ids);
      await p.evaluate(() => window.A.R.goTo(16));
      await T(400);
      await p.keyboard.press('KeyM');
      await until(p, 'panel open', () => !document.querySelector('#rd-panel').hidden);
      await T(700);
      const lit = () => p.$$eval('#rd-panel .rp-item.cur', (x) => x.map((e) => e.dataset.p).join());
      const s = await sp(p);
      assert(s.on && s.pages.join() === '16,17' && (await lit()) === '16,17', 'lit: ' + (await lit()) + ' ' + JSON.stringify(s.pages));
      await p.evaluate(() => window.A.R.goTo(17));
      await until(p, 'the page being read first', () => [...document.querySelectorAll('#rd-panel .rp-item.cur')].map((e) => e.dataset.p).join() === '17,16');
      await H.shot(p, 'sp-panel-both');
      await p.keyboard.press('KeyM');
      await T(400);
      await p.evaluate(() => window.A.U.store.del('rdPanelPin'));
      return 'ok';
    }, ['tile']);

    await step('Laptop: ⋯ «بدّل ترتيب الصفحتين»: 1–2, 3–4, the sides follow, kept for the book; the pen works after it and in rows', async () => {
      await p.evaluate(() => window.A.U.store.set('inkPrefs', Object.assign({}, window.A.U.store.get('inkPrefs', {}), { tips: { fingers: 9, hold: 9, mouse: 9, stylus: 9 } })));
      const flip = async () => {
        await p.click('#reader .rd-top [data-act="more"]');
        await p.waitForSelector('.sheet .mi');
        await T(300);
        const ok = await p.evaluate(() => { const b = [...document.querySelectorAll('.sheet .mi')].find((x) => /بدّل ترتيب الصفحتين/.test(x.textContent)); return b && (b.click(), true); });
        assert(ok, 'no pairing fix in ⋯');
        await T(800);
        await closeSheets(p);
      };
      const at = async (pg) => (await p.evaluate((x) => window.A.R.goTo(x), pg), await T(400), sp(p));
      await flip();
      const a = await at(3), c = await at(1);
      assert(a.pages.join() === '3,4' && a.sides.join() === 'r,l' && c.pages.join() === '1,2' && c.sides.join() === 'r,l' && a.shift === 1, 'shifted: ' + JSON.stringify({ a, c }));
      const kept = await p.evaluate((b) => window.A.U.store.get('pair:' + b, null), ctx.ar);
      assert(kept === 1, 'kept: ' + kept);
      await openBook(p, ctx.ar, 3);
      const r = await sp(p);
      assert(r.pages.join() === '3,4' && r.shift === 1, 'reopened: ' + JSON.stringify(r));
      await H.shot(p, 'sp-flipped');
      // the pen after the flip: a stroke on page 4 (the left page) is page 4's, in its own layer
      const stroke = async (pg) => {
        const box = await p.evaluate((x) => {
          const r = document.querySelector(`.pg-ov[data-p="${x}"]`).getBoundingClientRect();
          const l = Math.max(r.left, 0) + 40, rr = Math.min(r.right, 1440) - 40;
          return { x0: l, x1: Math.min(rr, l + 160), y: Math.max(r.top, 120) + 160 };
        }, pg);
        await p.mouse.move(box.x0, box.y);
        await p.mouse.down();
        for (let i = 1; i <= 10; i++) await p.mouse.move(box.x0 + ((box.x1 - box.x0) * i) / 10, box.y + (i % 2 ? 3 : 0));
        await p.mouse.up();
        await T(400);
        return p.evaluate((x) => { const d = window.A.Ink._doc(x); return [d && d.s ? d.s.length : 0, document.querySelectorAll(`.pg-ov[data-p="${x}"] :is(svg.ink-pen, svg.ink-hl) > *`).length]; }, pg);
      };
      await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
      await p.keyboard.press('KeyP');
      await until(p, 'pen on', () => document.querySelector('.rd').dataset.mode === 'ink');
      const k4 = await stroke(4);
      assert(k4[0] === 1 && k4[1] >= 1, 'page 4 after the flip: ' + k4);
      // zoomed in (rows): a stroke on each page
      await p.evaluate(() => window.A.R._zoom(window.A.R._fitZ() * 1.6));
      await T(600);
      await p.evaluate(() => window.A.R.goTo(3));
      await T(500);
      assert((await sp(p)).rows, 'not in rows');
      const k3 = await stroke(3), k4b = await stroke(4);
      assert(k3[0] === 1 && k3[1] >= 1 && k4b[0] === 2, 'rows: 3 ' + k3 + ', 4 ' + k4b);
      await p.evaluate(() => { window.A.Ink.undo(); window.A.Ink.undo(); window.A.Ink.undo(); });
      await p.keyboard.press('Escape');
      await T(300);
      await p.evaluate(() => window.A.R._zoom(window.A.R._fitZ()));
      await T(400);
      // and back
      await flip();
      const z = await at(2);
      assert(z.pages.join() === '2,3' && z.shift === 0 && (await p.evaluate((b) => window.A.U.store.get('pair:' + b, null), ctx.ar)) === 0, 'back: ' + JSON.stringify(z));
      return `after the flip 3–4 (${a.sides}), ink on 4 and in rows on 3 and 4`;
    }, ['tile']);

    await step('The phone: no console errors', async () => {
      const q = ctx.q;
      const errs = (q.__errors || []).filter((e) => !/favicon|fonts|404/.test(e));
      await ctx.u.close();
      assert(!errs.length, errs.slice(0, 3).join('\n'));
    }, ['q']);

    await step('No errors in the console', async () => {
      await p.evaluate(() => window.A.R._focusSpeed(1));
      const errs = p.__errors.filter((e) => !/favicon|fonts|404/.test(e));
      assert(!errs.length, errs.slice(0, 4).join('\n'));
    }, ['p']);
  } catch (e) {
    console.error('crash', e);
  } finally {
    await browser.close();
    await env.stop();
    const fail = results.filter((r) => r.status === 'FAIL').length;
    console.log(`\n==== ${results.filter((r) => r.status === 'PASS').length} passed, ${fail} failed, ${results.filter((r) => r.status === 'SKIP').length} skipped — screenshots in tests/e2e/shots`);
    process.exit(fail ? 1 : 0);
  }
})();
// Arabic digits, as the page box writes a page
function L1(n) {
  return String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
}
