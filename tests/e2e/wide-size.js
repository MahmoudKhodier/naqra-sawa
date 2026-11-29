#!/usr/bin/env node
/*
 * «الكلام بحجم مريح على اللاب»: the size of the words when scrolling on a laptop or a tablet.
 *
 *   node tests/e2e/wide-size.js        # PASS/FAIL per step, exit 1 on any FAIL
 *
 * 1440×900, 1280×720, 1180×820 (a tablet sideways): a book with no saved size opens scrolling with body letters of
 * 17–22px, the page inside the screen; «الصفحة كلها / كبّر الكلام» beside the zoom (and in «حجم الكلام») switch to
 * the whole page and back on the same line, kept per book as 'page' / 'text'; a size set by hand stays; a scan (no
 * words) gets the page at the capped column. 820×1180 (a tablet upright) keeps the page width. 390×844 and 844×390
 * (a phone upright and sideways) give the same zoom as before.
 * Pictures: .ui-climb/notes30/S-shots/test-*.png
 */
'use strict';
const fs = require('fs');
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
const SHOTS = path.join(__dirname, '..', '..', '.ui-climb', 'notes30', 'S-shots');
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
    console.log(`FAIL  ${name}  (${Date.now() - t0} ms)\n      ${String((e && e.message) || e).split('\n').slice(0, 6).join('\n      ')}`);
  }
}
async function until(page, what, fn, arg, timeout = 15000) {
  try {
    await page.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    throw new Error('timed out waiting for: ' + what);
  }
}
async function shot(p, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await p.mouse.move(2, 2); // no hover look in the picture
  await p.screenshot({ path: path.join(SHOTS, `test-${name}.png`) });
}
async function closeSheets(p) {
  const open = () => p.evaluate(() => !!(window.A && window.A.V && window.A.V.sheets && window.A.V.sheets.length));
  for (let i = 0; i < 3 && (await open()); i++) await p.keyboard.press('Escape').then(() => T(300));
}
async function showBars(p) {
  if (await p.$('.rd.ui-off')) {
    const vp = p.viewportSize();
    await p.mouse.click(vp.width / 2, vp.height / 2);
    await T(450);
  }
}
/** What the reader shows now: letters, zoom, the page on screen, the choice lit in the top bar, the kept size */
const now = (p) =>
  p.evaluate(async (b) => {
    const R = window.A.R, U = window.A.U;
    const px = await R._textPx();
    const c = R.current();
    const el = c && document.querySelector(`.pg[data-p="${c.page}"]`);
    const r = el && el.getBoundingClientRect();
    const wf = document.querySelector('#rd-wfit');
    const lit = wf && !wf.hidden ? [...wf.querySelectorAll('button.on')].map((x) => x.dataset.v).join(',') || 'none' : 'hidden';
    const sc = document.querySelector('#rd-scroll');
    return { px, z: R._zoomNow(), page: c && c.page, l: r && r.left, r: r && r.right, w: r && r.width, h: r && r.height, lit, kept: U.store.get('zoom:' + b, null), a: R._anchor(), sw: sc.clientWidth, sh: sc.clientHeight, tb: R._tb(), tbx: R._tbx() };
  }, ctx.book);
async function openBook(p, page) {
  await p.evaluate(({ id, page }) => window.A.R.open(id, page ? { page } : {}), { id: ctx.book, page });
  await until(p, 'page painted', () => [...document.querySelectorAll('.pg canvas')].some((c) => c.width > 100), null, 30000);
  await T(900);
}
const closeBook = (p) => p.evaluate(() => window.A.R.close(true));
const forget = (p) => p.evaluate((b) => window.A.U.store.del('zoom:' + b), ctx.book);

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let p;
  try {
    await step('Sign in on a laptop (1440×900), a circle, a 40-page Arabic book', async () => {
      const u = await H.newUser(browser, env, 'wsize@test.local', { viewport: { width: 1440, height: 900 } });
      p = u.page;
      await p.fill('#cn-name', 'حلقة اللاب');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'قارئ');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await p.locator('[data-act="add-book"]:visible').first().click();
      await p.setInputFiles('#ab-file', path.join(H.FIXTURES, 'arabic-40.pdf'));
      await p.waitForSelector('#ab-form', { timeout: 30000 });
      await p.selectOption('#ab-lang', 'ar');
      await p.click('#ab-form button.btn.big');
      await p.waitForSelector('#pl-form', { timeout: 30000 });
      await p.click('#pl-form .row-btns.end > .btn:last-child');
      await until(p, 'book with plan', () => [...window.A.S.books.values()].some((b) => (b.wirds || []).length > 0), null, 20000);
      ctx.book = await p.evaluate(() => [...window.A.S.books.values()][0].id);
      await p.evaluate(() => {
        window.A.U.store.del('rdPanelPin');
        window.A.U.store.set('readerPrefs', { zoom: 1, theme: 'day', paged: false });
      });
      await closeSheets(p);
      ctx.p = p;
    });

    for (const [w, h, name] of [[1440, 900, 'laptop'], [1280, 720, 'laptop-small'], [1180, 820, 'tablet-sideways']]) {
      await step(`${w}×${h}: a book with no saved size opens scrolling with letters of 17–22px, the page inside the screen, «كبّر الكلام» lit`, async () => {
        await p.setViewportSize({ width: w, height: h });
        await T(300);
        await forget(p);
        await openBook(p, 6);
        const m = await now(p);
        assert(m.px >= 17 && m.px <= 22, `letters ${m.px}px (zoom ${m.z}, page ${Math.round(m.w)}px)`);
        assert(m.l >= -1 && m.r <= w + 1, `the page runs off the screen: ${Math.round(m.l)}–${Math.round(m.r)}`);
        assert(m.w <= 900, `page wider than the cap: ${Math.round(m.w)}`);
        assert(m.lit === 'text', `the choice lit: ${m.lit}`);
        assert(m.kept === 'text', `kept for the book: ${JSON.stringify(m.kept)}`);
        await shot(p, `${name}-text`);
        ctx['ok' + w] = 1;
        return `${m.px}px letters, page ${Math.round(m.w)}px wide at ${Math.round(m.l)}–${Math.round(m.r)}`;
      }, ['p']);

      await step(`${w}×${h}: «الصفحة كلها» shows the whole page on the same line, «كبّر الكلام» brings the letters back`, async () => {
        await showBars(p);
        // a few lines down the page, so the line a third down the screen is inside it
        await p.evaluate(() => { const sc = document.querySelector('#rd-scroll'); sc.scrollTop += 200; });
        await T(500);
        const a = await now(p);
        await p.click('#rd-wfit [data-v="page"]');
        await until(p, 'whole page', () => window.A.U.store.get('zoom:' + window.A.R._bookId(), null) === 'page');
        await T(500);
        const b = await now(p);
        const room = await p.evaluate(() => innerHeight - document.querySelector('#reader .rd-top').offsetHeight - document.querySelector('#reader .rd-bot').offsetHeight);
        assert(b.h <= room + 2, `the whole page (${Math.round(b.h)}px) taller than the room (${room}px)`);
        assert(b.lit === 'page', `lit after «الصفحة كلها»: ${b.lit}`);
        assert(b.a.p === a.a.p && Math.abs(b.a.fy - a.a.fy) < 0.06, `the line moved: page ${a.a.p} at ${a.a.fy.toFixed(3)} → page ${b.a.p} at ${b.a.fy.toFixed(3)}`);
        await shot(p, `${name}-page`);
        await p.click('#rd-wfit [data-v="text"]');
        await until(p, 'larger text', () => window.A.U.store.get('zoom:' + window.A.R._bookId(), null) === 'text');
        await T(500);
        const c = await now(p);
        assert(c.px >= 17 && c.px <= 22, `letters back at ${c.px}px`);
        assert(c.lit === 'text', `lit after «كبّر الكلام»: ${c.lit}`);
        assert(c.a.p === a.a.p && Math.abs(c.a.fy - a.a.fy) < 0.06, `the line moved: page ${a.a.p} at ${a.a.fy.toFixed(3)} → page ${c.a.p} at ${c.a.fy.toFixed(3)}`);
        return `whole page ${Math.round(b.w)}×${Math.round(b.h)} (${b.px}px letters), back to ${c.px}px; line on page ${c.a.p}`;
      }, ['p', 'ok' + w]);
      await p.evaluate(() => window.A.R.close(true));
    }

    await step('1440×900: «الصفحة كلها» is kept for the book and opens again; «حجم الكلام» has the same two choices', async () => {
      await p.setViewportSize({ width: 1440, height: 900 });
      await T(300);
      await p.evaluate((b) => window.A.U.store.set('zoom:' + b, 'page'), ctx.book);
      await openBook(p, 6);
      const m = await now(p);
      assert(m.lit === 'page', `lit: ${m.lit}`);
      assert(m.px < 17, `whole page letters ${m.px}px`);
      await showBars(p);
      await p.locator('#reader [data-act="look"]:visible').first().click();
      await p.waitForSelector('.rd-lk .rdm-wfit [data-lk="wtext"]');
      const on = await p.evaluate(() => [...document.querySelectorAll('.rd-lk .rdm-wfit button.on')].map((b) => b.dataset.lk).join(','));
      assert(on === 'wpage', `sheet lit: ${on}`);
      assert(!(await p.$('.rd-lk .rdm-text')), '«على قد الكلام» still in the sheet');
      await shot(p, 'laptop-look-sheet');
      await p.click('.rd-lk .rdm-wfit [data-lk="wtext"]');
      await until(p, 'larger text', () => window.A.U.store.get('zoom:' + window.A.R._bookId(), null) === 'text');
      await T(600);
      const on2 = await p.evaluate(() => [...document.querySelectorAll('.rd-lk .rdm-wfit button.on')].map((b) => b.dataset.lk).join(','));
      assert(on2 === 'wtext', `sheet lit after: ${on2}`);
      const m2 = await now(p);
      assert(m2.px >= 17 && m2.px <= 22 && m2.lit === 'text', `letters ${m2.px}px, lit ${m2.lit}`);
      await closeSheets(p);
      await closeBook(p);
      return `whole page ${m.px}px → ${m2.px}px`;
    }, ['p']);

    await step('1440×900: a size set by hand stays (none of the two lit); the % goes back to «كبّر الكلام»', async () => {
      await p.evaluate((b) => window.A.U.store.set('zoom:' + b, 0.8), ctx.book);
      await openBook(p, 6);
      const m = await now(p);
      assert(Math.abs(m.z - 0.8) < 0.01, `zoom ${m.z}`);
      assert(m.lit === 'none', `lit: ${m.lit}`);
      assert(m.kept === 0.8, `kept: ${m.kept}`);
      await p.click('#rd-zoom');
      await until(p, 'back home', () => window.A.U.store.get('zoom:' + window.A.R._bookId(), null) === 'text');
      await T(400);
      const b = await now(p);
      assert(b.px >= 17 && b.px <= 22 && b.lit === 'text', `letters ${b.px}px, lit ${b.lit}`);
      await closeBook(p);
      return `${m.px}px at 80% by hand; the % → ${b.px}px`;
    }, ['p']);

    await step('1440×900: a scan (no words to measure) gets the page at the capped column', async () => {
      const saved = await p.evaluate((b) => window.A.U.store.get('tb2:' + b, null), ctx.book);
      await p.evaluate((b) => { window.A.U.store.set('tb2:' + b, 0); window.A.U.store.del('zoom:' + b); }, ctx.book);
      await openBook(p, 6);
      const m = await now(p);
      await closeBook(p);
      await p.evaluate(([b, s]) => (s ? window.A.U.store.set('tb2:' + b, s) : window.A.U.store.del('tb2:' + b)), [ctx.book, saved]);
      assert(!m.tb, 'the words were measured');
      assert(m.w >= 820 && m.w <= 900, `page ${Math.round(m.w)}px wide`);
      assert(m.lit === 'text', `lit: ${m.lit}`);
      return `page ${Math.round(m.w)}px`;
    }, ['p']);

    await step('820×1180 (a tablet upright): the page width as before, letters ≥ 17px', async () => {
      await p.setViewportSize({ width: 820, height: 1180 });
      await T(300);
      await forget(p);
      await openBook(p, 6);
      const m = await now(p);
      await shot(p, 'tablet');
      await closeBook(p);
      assert(Math.abs(m.z - 1) < 0.002, `zoom ${m.z}`);
      assert(m.px >= 17, `letters ${m.px}px`);
      return `${m.px}px letters, page ${Math.round(m.w)}px`;
    }, ['p']);

    await step('390×844 and 844×390 (a phone): the same zoom as before, no «الصفحة كلها / كبّر الكلام»', async () => {
      const out = [];
      for (const [w, h] of [[390, 844], [844, 390]]) {
        await p.setViewportSize({ width: w, height: h });
        await T(400);
        await forget(p);
        // with no size kept for the book, sideways opens at the last zoom used (readerPrefs), as before
        const last = await p.evaluate(() => +window.A.U.store.get('readerPrefs', {}).zoom || 1);
        await openBook(p, 6);
        await T(800);
        const m = await now(p);
        await closeBook(p);
        assert(m.lit === 'hidden', `${w}×${h}: the choice shows (${m.lit})`);
        let want = Math.min(4, Math.max(0.5, last));
        if (w < h) {
          // upright: «على قد الكلام», the words and the marks' margins across the screen (reader.js textZoom)
          const colW = m.tbx ? Math.max(m.tbx.o[1] - m.tbx.o[0], m.tbx.e[1] - m.tbx.e[0]) : 1;
          const z = (m.sw - 34 - 24) / ((m.sw - 12) * colW);
          want = z >= 1.06 ? Math.min(1.9, Math.max(1, Math.floor(z * 100) / 100)) : 1;
        }
        assert(Math.abs(m.z - want) < 0.002, `${w}×${h}: zoom ${m.z}, before ${want}`);
        out.push(`${w}×${h} ${m.px}px (zoom ${m.z})`);
      }
      return out.join('; ');
    }, ['p']);

    await step('No errors in the console', async () => {
      const errs = p.__errors.filter((e) => !/favicon|fonts|404|INTERNET_DISCONNECTED/.test(e));
      assert(!errs.length, errs.slice(0, 4).join('\n'));
    }, ['p']);
  } catch (e) {
    console.error('crash', e);
  } finally {
    await browser.close();
    await env.stop();
    const fail = results.filter((r) => r.status === 'FAIL').length;
    console.log(`\n==== ${results.filter((r) => r.status === 'PASS').length} passed, ${fail} failed, ${results.filter((r) => r.status === 'SKIP').length} skipped — pictures in .ui-climb/notes30/S-shots`);
    process.exit(fail ? 1 : 0);
  }
})();
