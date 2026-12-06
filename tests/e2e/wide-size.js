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
/** The ٪ pill's menu (tablets, laptops): − ٪ + and «الصفحة كلها / كبّر الكلام»; a choice closes it */
async function zoomMenu(p) {
  if (await p.$('#rd-zm[hidden]')) await p.click('#rd-zoom');
  await p.waitForSelector('#rd-zm:not([hidden])', { timeout: 5000 });
  return p.evaluate(() => {
    const m = document.querySelector('#rd-zm');
    const r = m.getBoundingClientRect(), pill = document.querySelector('#rd-zoom').getBoundingClientRect();
    const vis = (e) => !!(e && e.offsetWidth);
    return { in: r.left >= 0 && r.right <= innerWidth && r.top >= pill.bottom - 1, zin: vis(m.querySelector('[data-act="zin"]')), zout: vis(m.querySelector('[data-act="zout"]')), seg: vis(m.querySelector('#rd-wfit')), fit: vis(m.querySelector('#rd-zfit')) };
  });
}
async function wfit(p, v) {
  await zoomMenu(p);
  await p.click(`#rd-wfit [data-v="${v}"]`);
  await until(p, 'the menu closed', () => document.querySelector('#rd-zm').hidden);
}
const forget =(p) => p.evaluate((b) => window.A.U.store.del('zoom:' + b), ctx.book);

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
      await p.click('#ab-form .bk-lang .sp:has(input[value="ar"])');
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
        await wfit(p, 'page');
        await until(p, 'whole page', () => window.A.U.store.get('zoom:' + window.A.R._bookId(), null) === 'page');
        await T(500);
        const b = await now(p);
        const room = await p.evaluate(() => innerHeight - document.querySelector('#reader .rd-top').offsetHeight - document.querySelector('#reader .rd-bot').offsetHeight);
        assert(b.h <= room + 2, `the whole page (${Math.round(b.h)}px) taller than the room (${room}px)`);
        assert(b.lit === 'page', `lit after «الصفحة كلها»: ${b.lit}`);
        assert(b.a.p === a.a.p && Math.abs(b.a.fy - a.a.fy) < 0.06, `the line moved: page ${a.a.p} at ${a.a.fy.toFixed(3)} → page ${b.a.p} at ${b.a.fy.toFixed(3)}`);
        await shot(p, `${name}-page`);
        await wfit(p, 'text');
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

    await step('1440×900: a size set by hand stays (none of the two lit); the ٪ pill\'s menu goes back to «كبّر الكلام»', async () => {
      await p.evaluate((b) => window.A.U.store.set('zoom:' + b, 0.8), ctx.book);
      await openBook(p, 6);
      const m = await now(p);
      assert(Math.abs(m.z - 0.8) < 0.01, `zoom ${m.z}`);
      assert(m.lit === 'none', `lit: ${m.lit}`);
      assert(m.kept === 0.8, `kept: ${m.kept}`);
      // the ٪ pill opens its menu (− ٪ +, the two homes); «كبّر الكلام» there goes back
      const zm = await zoomMenu(p);
      assert(zm.in && zm.zin && zm.zout && zm.seg && !zm.fit, 'the ٪ menu: ' + JSON.stringify(zm));
      await shot(p, 'laptop-zoom-menu');
      await p.click('#rd-wfit [data-v="text"]');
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

    await step('820×1180 and 768×1024 (tablets upright): the page width as before, letters ≥ 17px, both with «الصفحة كلها / كبّر الكلام»', async () => {
      const out = [];
      for (const [w, h] of [[820, 1180], [768, 1024]]) {
        await p.setViewportSize({ width: w, height: h });
        await T(300);
        await forget(p);
        await openBook(p, 6);
        const m = await now(p);
        const zm = await zoomMenu(p);
        await shot(p, w === 820 ? 'tablet' : 'tablet-768');
        await p.keyboard.press('Escape');
        await closeBook(p);
        assert(Math.abs(m.z - 1) < 0.002, `${w}: zoom ${m.z}`);
        assert(m.px >= 17, `${w}: letters ${m.px}px`);
        assert(m.lit === 'text', `${w}: the choice lit: ${m.lit}`);
        assert(zm.in && zm.seg && zm.zin && zm.zout, `${w}: the ٪ menu ` + JSON.stringify(zm));
        out.push(`${w}: ${m.px}px letters, page ${Math.round(m.w)}px`);
      }
      return out.join('; ');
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

    await step('«صفحة صفحة» picked on a tablet (1180×820, 1024×768, 820×1180) stays the whole page after the book is closed, and turns; a zoom of 1 kept by an older build heals on open', async () => {
      const out = [];
      const state = () => p.evaluate(() => ({ paged: document.querySelector('#reader .rd').classList.contains('paged'), z: window.A.R._zoomNow(), fitZ: window.A.R._fitZ(), page: window.A.R.current().page }));
      const turns = async () => {
        const a = (await state()).page;
        await p.mouse.move(2, 2);
        await p.keyboard.press('ArrowLeft'); // an Arabic book: ← is the next page
        await T(700);
        return (await state()).page === a + 1;
      };
      for (const [w, h] of [[1180, 820], [1024, 768], [820, 1180]]) {
        await p.setViewportSize({ width: w, height: h });
        await T(300);
        await forget(p);
        await openBook(p, 6);
        await p.evaluate(() => [...document.querySelectorAll('#reader .rd-lookb, #reader .rd-lookt')].find((b) => b.offsetWidth).click());
        await p.waitForSelector('.sheet .rdm-ways [data-lk="paged"]', { timeout: 5000 });
        await p.click('.sheet .rdm-ways [data-lk="paged"]');
        await T(700);
        await closeSheets(p);
        const kept = await p.evaluate((b) => [window.A.U.store.get('zoom:' + b, null), window.A.U.store.get('readerPrefs', {}).zoom], ctx.book);
        await closeBook(p);
        await T(300);
        await openBook(p, 6);
        const s = await state();
        assert(s.paged && Math.abs(s.z - s.fitZ) < 0.01, `${w}×${h}: reopened ${JSON.stringify(s)} (kept ${JSON.stringify(kept)})`);
        assert(await turns(), `${w}×${h}: ← did not turn the page after reopening`);
        // a zoom of 1 kept before this fix (setWay saved it before the fit): the book opens whole all the same
        await closeBook(p);
        await p.evaluate((b) => { const U = window.A.U; U.store.set('zoom:' + b, 1); U.store.set('readerPrefs', Object.assign({}, U.store.get('readerPrefs', {}), { zoom: 1 })); }, ctx.book);
        await openBook(p, 6);
        const s2 = await state();
        assert(s2.paged && Math.abs(s2.z - s2.fitZ) < 0.01, `${w}×${h}: the old zoom 1 ${JSON.stringify(s2)}`);
        assert(await turns(), `${w}×${h}: ← did not turn after healing`);
        out.push(`${w}: ${Math.round(s.fitZ * 100)}% kept ${JSON.stringify(kept[0])}`);
        await p.evaluate(() => window.A.R._way('scroll'));
        await closeBook(p);
      }
      await p.evaluate(() => { const U = window.A.U; U.store.del('rdWay'); U.store.del('rdLandBook'); U.store.set('readerPrefs', { zoom: 1, theme: 'day', paged: false }); });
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
