#!/usr/bin/env node
/*
 * «صفحتين»: two pages side by side (package 1 of .ui-climb/notes30/spread-fable.md: both pages whole), against the
 * fake Supabase. A laptop (1440×900, a mouse): the third tile and what is kept per way of holding the screen; the
 * pairs (the cover alone on its side, 2 right of 3, the spine in the middle, 40 alone, the English book mirrored);
 * both pages between the bars; turning two pages by every input; the page box «١٦–١٧ من ٤٠» and the slider; the
 * counting of §4 with the clock driven by hand (3 s / 6 s / 8 s, a mark on the second page, the stay, past my
 * portion, turning back); the portion bar's two rings; looking around; «وقفت هنا» on a page and on leaving, and
 * reopening; a note's «الصفحة»; zoom in and back; the panel beside it; a tablet turned upright and back. Then a
 * phone sideways (844×390, touch): the tile, both pages between the rails, a swipe, and the pen on the second page.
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
    console.log(`FAIL  ${name}  (${Date.now() - t0} ms)\n      ${String((e && e.message) || e).split('\n').slice(0, 5).join('\n      ')}`);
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
  await p.selectOption('#ab-lang', lang);
  await p.click('#ab-form button.btn.big');
  await p.waitForSelector('#pl-form', { timeout: 30000 });
  if (per) await p.fill('#pl-per', String(per));
  await p.click('#pl-form .row-btns.end > .btn:last-child');
  await T(800);
  await closeSheets(p);
}
async function openBook(p, id, page) {
  await closeSheets(p);
  await p.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
  await T(300);
  await p.evaluate(([b, pg]) => window.A.R.open(b, pg ? { page: pg } : {}), [id, page || 0]);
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
      assert(z[0] === 'fit', 'zoomS: ' + JSON.stringify(z));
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

    await step('Turning two pages: ← → Space, an edge click, the mouse arrows, the slider key; the page box and the thumb', async () => {
      await p.evaluate(() => window.A.R.goTo(16));
      await T(400);
      assert((await pgBox(p)) === '١٦–١٧', 'page box: ' + (await pgBox(p)));
      const thumb = await p.$eval('#rd-scrub .thumb b', (e) => e.textContent);
      assert(thumb === '١٦–١٧', 'thumb: ' + thumb);
      const vt = await p.$eval('#rd-scrub', (e) => e.getAttribute('aria-valuetext'));
      assert(/١٦–١٧/.test(vt || ''), 'aria-valuetext: ' + vt);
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
      await p.focus('#rd-scrub');
      await p.keyboard.press('ArrowLeft');
      await T(400);
      assert((await pages()) === '20,21', 'slider key ' + (await pages()));
      // typing 17 in the page box: 16–17, with 17 the page being read
      await p.click('#rd-pgin');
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

    await step('Zoom in: one page scrolling at that zoom; back to the fit: the same spread', async () => {
      await openBook(p, ctx.ar, 16);
      const z0 = await p.evaluate(() => window.A.R._fitZ());
      await p.evaluate((z) => window.A.R._zoom(z * 1.6), z0);
      await T(600);
      const a = await sp(p);
      assert(!a.on && a.pref && (await pgBox(p)) === L1((await cur(p))), 'zoomed: ' + JSON.stringify(a) + ' box ' + (await pgBox(p)));
      const zs = await p.evaluate((b) => window.A.U.store.get('zoomS:' + b, null), ctx.ar);
      assert(typeof zs === 'number', 'zoomS: ' + zs);
      await p.evaluate((z) => window.A.R._zoom(z), z0);
      await T(600);
      const b = await sp(p);
      assert(b.on && b.pages.join() === '16,17', 'back: ' + JSON.stringify(b));
      return `${a.pages} at ${Math.round(zs * 100)}%`;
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
      assert(tiles === 2, 'upright tiles: ' + tiles);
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
      const s = await sp(q);
      const kept = await q.evaluate(() => [window.A.U.store.get('rdWay', null), window.A.U.store.get('rdLandBook', false)]);
      assert(s.on && s.shape === 'land' && kept[0].land === 'spread' && kept[1] === true, 'sideways: ' + JSON.stringify({ s, kept }));
      const rails = await q.evaluate(() => [...document.querySelectorAll('#reader .rd-top, #reader .rd-bot')].map((e) => e.getBoundingClientRect().toJSON()).sort((a, b) => a.left - b.left));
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
      const errs = (q.__errors || []).filter((e) => !/favicon|fonts|404/.test(e));
      await u.close();
      assert(!errs.length, errs.slice(0, 3).join('\n'));
      return `${b.map((x) => Math.round(x.r - x.l)).join('+')}px between rails at ${Math.round(rails[0].right)}–${Math.round(rails[1].left)}`;
    }, ['tile']);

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
