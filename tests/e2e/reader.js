#!/usr/bin/env node
/*
 * PDF reader test on a phone (390×844, touch, 2× screen) through the real UI
 * against the fake Supabase. Exercises everything a reader does in a session.
 *
 *   node tests/e2e/reader.js        # PASS/FAIL per step, exit 1 on any FAIL
 *
 * Book: fixtures/outline-120.pdf (120 A5 pages with a table of contents).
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
const PDF = path.join(H.FIXTURES, 'outline-120.pdf');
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
    console.log(`FAIL  ${name}  (${Date.now() - t0} ms)\n      ${String((e && e.message) || e).split('\n').slice(0, process.env.LONGERR ? 25 : 5).join('\n      ')}`);
  }
}
async function until(page, what, fn, arg, timeout = 15000) {
  try {
    await page.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    throw new Error('timed out waiting for: ' + what);
  }
}
const cur = (p) => p.evaluate(() => window.A.R.current() && window.A.R.current().page);
const rd = (p) => p.evaluate(() => window.A.R._debug && window.A.R._debug());
/** Pages around the current one that are painted (canvas with pixels). */
const painted = (p) =>
  p.evaluate(() => {
    const out = {};
    for (const el of document.querySelectorAll('.pg')) {
      const c = el.querySelector('canvas');
      out[el.dataset.p] = c ? c.width : 0;
    }
    return out;
  });
const canvasMP = (p) => p.evaluate(() => [...document.querySelectorAll('.pg canvas')].reduce((t, c) => t + c.width * c.height, 0) / 1e6);
async function touchDrag(cdp, pts, stepMs = 16) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts[0] });
  for (let i = 1; i < pts.length; i++) {
    await T(stepMs);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts[i] });
  }
  await T(stepMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const swipe = (cdp, x0, x1, y = 430) => touchDrag(cdp, [0, 1, 2, 3, 4].map((i) => [{ x: x0 + ((x1 - x0) * i) / 4, y: y + i }]));
async function pinch(cdp, cx, cy, d0, d1) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const d = d0 + ((d1 - d0) * i) / 8;
    pts.push([{ x: cx - d / 2, y: cy, id: 1 }, { x: cx + d / 2, y: cy, id: 2 }]);
  }
  await touchDrag(cdp, pts, 20);
}
async function tap(cdp, x, y) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await T(40);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
/** Close the open sheets with Escape. Asks the app which sheets are still open: a closing one stays on the page a
    moment, and an Escape with no sheet open closes the book (a busy machine got there and lost every later step). */
async function closeSheets(p) {
  const open = () => p.evaluate(() => !!(window.A && window.A.V && window.A.V.sheets && window.A.V.sheets.length));
  for (let i = 0; i < 3 && (await open()); i++) await p.keyboard.press('Escape').then(() => T(300));
}
/** Tap Today's read button. A celebration (a new character, play.js) can open on a timer after the sheets were
    closed and cover it; close sheets again and retry. */
async function tapRead(p) {
  for (let i = 0; ; i++) {
    await closeSheets(p);
    try {
      await p.locator('[data-act="read"]:visible').first().click({ timeout: 6000 });
      return;
    } catch (e) {
      if (i >= 2) throw e;
    }
  }
}
/** Make sure the reader's bars are showing (a middle tap toggles them). */
async function showBars(p) {
  // a celebration (a new level…) may have come up meanwhile
  for (let i = 0; i < 3 && (await p.evaluate(() => window.A.V.sheets.some((x) => x.el.closest('.sheet-wrap').matches('.celebrate, :has(.celeb), :has(.sheet.celebrate)')))); i++) await p.keyboard.press('Escape').then(() => T(350));
  if (await p.$('.rd.ui-off')) {
    const cdp = await p.context().newCDPSession(p);
    const vp = p.viewportSize();
    await tap(cdp, vp.width / 2, vp.height / 2); // the middle of the page toggles the bars (portrait or landscape)
    await T(450);
    await cdp.detach();
  }
}
/** A marking tool: upright it sits in the dock's second row, behind the tools button (one more tap). */
async function tool(p, name) {
  const sel = `.rd [data-tool="${name}"]`;
  if (!(await p.isVisible(sel))) await p.click('.rd .rd-dockb');
  await p.click(sel);
}
async function menu(p, text) {
  // a celebration (a new level…) may have come up meanwhile
  await closeSheets(p);
  await showBars(p);
  await p.click('.rd [data-act="more"]', { timeout: 8000 }).catch(async (e) => {
    await p.screenshot({ path: require('path').join(__dirname, 'shots', 'debug-more.png') });
    const info = await p.evaluate(() => {
      const b = document.querySelector('.rd [data-act="more"]').getBoundingClientRect();
      const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { b: [b.left, b.top, b.width, b.height], top: top && top.outerHTML.slice(0, 200), cls: document.querySelector('.rd').className };
    });
    throw new Error(e.message.split('\n')[0] + ' ' + JSON.stringify(info));
  });
  await p.click(`.mi:has-text("${text}")`);
  await T(400);
}

/** The ⋯ sheet, open. */
async function openMore(p) {
  await closeSheets(p);
  await showBars(p);
  await p.click('.rd [data-act="more"]', { timeout: 8000 });
  await p.waitForSelector('.rd-more .mi', { timeout: 5000 });
  await T(300);
}

/** «حجم الكلام وشكل الصفحة» from the ⋯ sheet's last row (reader-r3-3: the look rows left ⋯ for their own sheet). */
async function openLook(p) {
  await openMore(p);
  await p.click('.rd-more .mi.rdm-go');
  await p.waitForSelector('.rd-lk .rdm-look', { timeout: 5000 });
  await T(300);
}

/** A setting shown as one button with a menu of choices (V.pick): open it, pick one. */
async function pickOpt(p, act, v) {
  await p.click(`[data-act="pick-open"][data-pk="${act}"]`);
  await p.click(`.menu-sheet .mi[data-v="${v}"]`);
  await new Promise((r) => setTimeout(r, 350));
}
(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let p;
  try {
    await step('Sign in on a phone, create a circle, upload the 120-page book', async () => {
      const u = await H.newUser(browser, env, 'reader@test.local', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      p = u.page;
      ctx.p = p;
      await p.fill('#cn-name', 'حلقة القراية');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'قارئ');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      // Book direction comes from the PDF's text, not the file name.
      const dir = {};
      for (const f of ['arabic-40.pdf', 'english-12.pdf']) {
        await p.locator('[data-act="add-book"]:visible').first().click();
        await p.setInputFiles('#ab-file', path.join(H.FIXTURES, f));
        await p.waitForSelector('#ab-form', { timeout: 30000 });
        dir[f] = await p.$eval('#ab-lang', (e) => e.value);
        await p.keyboard.press('Escape');
        await T(400);
      }
      assert(dir['arabic-40.pdf'] === 'ar' && dir['english-12.pdf'] === 'en', 'direction detection: ' + JSON.stringify(dir));
      await p.locator('[data-act="add-book"]:visible').first().click();
      await p.setInputFiles('#ab-file', PDF);
      await p.waitForSelector('#ab-form', { timeout: 30000 });
      ctx.author = await p.$eval('#ab-author', (e) => e.value);
      await p.click('#ab-form .bk-lang .sp:has(input[value="ar"])'); // read it as an Arabic (right-to-left) book
      await p.click('#ab-form button.btn.big');
      await p.waitForSelector('#pl-form', { timeout: 30000 });
      await p.click('#pl-form .row-btns.end > .btn:last-child');
      await until(p, 'book with plan', () => [...window.A.S.books.values()].some((b) => (b.wirds || []).length > 0), null, 20000);
      const b = await p.evaluate(() => [...window.A.S.books.values()][0]);
      ctx.book = b;
      assert(b.pages === 120, 'pages ' + b.pages);
      assert(!ctx.author, 'junk PDF author kept: ' + ctx.author);
      assert((b.toc || []).length === 11, 'table of contents entries: ' + (b.toc || []).length);
      return `${b.pages} pages, ${b.wirds.length} portions, ${b.toc.length} contents entries; direction ${JSON.stringify(dir)}`;
    });

    await step('Open the reader: first page painted quickly and sharp (2× screen)', async () => {
      await T(800);
      await closeSheets(p);
      await H.shot(p, 'r00-home');
      const t0 = Date.now();
      await tapRead(p);
      await until(p, 'page painted', () => [...document.querySelectorAll('.pg canvas')].some((c) => c.width > 100), null, 30000);
      const ms = Date.now() - t0;
      const pg = await painted(p);
      const first = Object.entries(pg).find(([, w]) => w > 0);
      const cssW = await p.$eval(`.pg[data-p="${first[0]}"]`, (e) => e.getBoundingClientRect().width);
      await H.shot(p, 'r01-open');
      ctx.open = true;
      assert(first[1] >= cssW * 1.9, `canvas ${first[1]}px for ${cssW}px css: not sharp on a 2× screen`);
      return `${ms} ms to first page; canvas ${first[1]}px for ${Math.round(cssW)}css px`;
    }, ['book']);

    await step('Fling-scroll to page ~60: pages around the current one paint, memory stays bounded', async () => {
      const cdp = await p.context().newCDPSession(p);
      ctx.cdp = cdp;
      for (let i = 0; i < 12; i++) {
        await p.evaluate(() => document.getElementById('rd-scroll').scrollBy(0, 2600));
        await T(60);
      }
      await T(2500);
      const c = await cur(p);
      const pg = await painted(p);
      const near = [c - 1, c, c + 1].filter((x) => x >= 1 && x <= 120);
      const blank = near.filter((x) => !pg[x]);
      const mp = await canvasMP(p);
      await H.shot(p, 'r02-scrolled');
      assert(c > 40, 'did not move far: ' + c);
      assert(!blank.length, 'blank pages near current: ' + blank.join(','));
      assert(mp < 40, 'too many canvas pixels kept: ' + mp.toFixed(1) + ' MP');
      return `page ${c}; ${Object.keys(pg).length} page boxes, ${mp.toFixed(1)} MP of canvases`;
    }, ['open']);

    await step('Jump to a page with the page box', async () => {
      await showBars(p);
      await p.click('#rd-pgin');
      await p.fill('#rd-pgin', '١٠٠');
      await p.press('#rd-pgin', 'Enter');
      await T(1500);
      const c = await cur(p);
      assert(Math.abs(c - 100) <= 1, 'landed on ' + c);
      return 'page ' + c;
    }, ['open']);

    await step('The book opened with the words across the screen; «أأ» in the resting dock: أ+ in one tap, «على قد الكلام» back', async () => {
      await showBars(p);
      const st0 = await p.evaluate(() => ({ z: window.A.R._zoomNow(), kept: window.A.U.store.get('zoom:' + window.A.R._bookId()) }));
      const px0 = await p.evaluate(() => window.A.R._textPx());
      assert(st0.kept === 'text' && st0.z > 1.05, 'opened at ' + JSON.stringify(st0));
      // the bars shown take at most 15% of the screen: one slim top row, a dock of one row
      const bars = await p.evaluate(() => (document.querySelector('.rd-top').getBoundingClientRect().bottom + window.innerHeight - document.querySelector('.rd-bot').getBoundingClientRect().top) / window.innerHeight);
      assert(bars <= 0.15, `the bars take ${Math.round(bars * 100)}% of the screen`);
      // the dock rests as one row, «أأ» (the text size) in it; the marking tools wait behind the tools button
      assert(await p.isVisible('.rd-bot [data-act="look"]'), '«أأ» is not in the resting dock');
      assert(!(await p.isVisible('.rd-bot [data-tool="hl"]')), 'the marking tools show before the tools button');
      // no slider (owner, 2026-12-08): «أأ» shares the row with the page box, an edged 44px pill
      assert(!(await p.$('#rd-scrub')), 'the slider is still in the dock');
      const rowH = await p.evaluate(() => { const b = document.querySelector('.rd-bot [data-act="look"]').getBoundingClientRect(), s = document.querySelector('.rd-bot .rd-pg').getBoundingClientRect(); return { off: Math.abs(b.top + b.height / 2 - (s.top + s.height / 2)), h: s.height }; });
      assert(rowH.off < 6, `«أأ» is not on the page box's row (${Math.round(rowH.off)} px off)`);
      assert(Math.abs(rowH.h - 44) < 1, `the page box is ${rowH.h}px tall`);
      await p.click('.rd-bot [data-act="look"]');
      await p.waitForSelector('.rd-lk [data-lk="zin"]', { timeout: 5000 });
      await T(350);
      await p.click('.rd-lk [data-lk="zin"]');
      await T(600);
      const px1 = await p.evaluate(() => window.A.R._textPx());
      assert(px1 > px0 * 1.1, `text ${px0} → ${px1} px`);
      await p.click('.rd-lk [data-lk="text"]');
      await T(800);
      const back = await p.evaluate(() => ({ z: window.A.R._zoomNow(), kept: window.A.U.store.get('zoom:' + window.A.R._bookId()) }));
      assert(back.kept === 'text' && Math.abs(back.z - st0.z) < 0.01, 'back to the words: ' + JSON.stringify(back));
      await closeSheets(p);
      return `letters ${px0} px → ${px1} px → back at ${Math.round(back.z * 100)}%`;
    }, ['open']);

    await step('Pinch to zoom keeps the same page under the fingers, re-renders sharp', async () => {
      const before = await cur(p);
      await pinch(ctx.cdp, 195, 420, 120, 260);
      await T(1800);
      const z = await p.evaluate(() => JSON.parse(localStorage.getItem('qs:readerPrefs')).zoom);
      const after = await cur(p);
      const pg = await painted(p);
      const w = await p.$eval(`.pg[data-p="${after}"]`, (e) => e.getBoundingClientRect().width);
      await H.shot(p, 'r03-pinched');
      assert(z > 1.6, 'zoom only ' + z);
      assert(Math.abs(after - before) <= 1, `jumped from page ${before} to ${after}`);
      assert(pg[after] >= Math.min(w * 1.9, 3000), `page ${after} canvas ${pg[after]} for ${Math.round(w)} css px (blurry)`);
      return `zoom ${z}; page ${before}→${after}`;
    }, ['open', 'cdp']);

    await step('Zoomed way in (max): memory stays bounded', async () => {
      for (let i = 0; i < 4; i++) await pinch(ctx.cdp, 195, 420, 100, 260).then(() => T(900));
      await p.evaluate(() => document.getElementById('rd-scroll').scrollBy(0, 4000));
      await T(2500);
      const z = await p.evaluate(() => JSON.parse(localStorage.getItem('qs:readerPrefs')).zoom);
      const mp = await canvasMP(p);
      assert(mp < 60, `${mp.toFixed(1)} MP of canvases kept at zoom ${z}`);
      return `zoom ${z}: ${mp.toFixed(1)} MP`;
    }, ['open', 'cdp']);

    await step('Back to fit width from «حجم الكلام», opened from ⋯ (its size row keeps the sheet open)', async () => {
      await showBars(p);
      await openLook(p);
      await p.click('.rd-more [data-lk="fit"]');
      await closeSheets(p);
      await T(800);
      const z = await p.evaluate(() => JSON.parse(localStorage.getItem('qs:readerPrefs')).zoom);
      assert(z === 1, 'zoom ' + z);
    }, ['open']);

    await step('Page colour from «حجم الكلام», opened from ⋯: day → sepia → night, kept once picked', async () => {
      const seen = [];
      await openLook(p);
      for (const v of ['sepia', 'night', 'day']) {
        await p.click(`.rd-more [data-act="theme"][data-v="${v}"]`);
        seen.push(await p.$eval('.rd', (e) => e.dataset.theme));
      }
      await p.click('.rd-more [data-act="theme"][data-v="night"]');
      await closeSheets(p);
      await H.shot(p, 'r04-night');
      const kept = await p.evaluate(() => [JSON.parse(localStorage.getItem('qs:readerPrefs')).theme, JSON.parse(localStorage.getItem('qs:rdThemeSet'))]);
      await openLook(p);
      await p.click('.rd-more [data-act="theme"][data-v="day"]');
      await closeSheets(p);
      assert(seen.join() === 'sepia,night,day', seen.join());
      assert(kept[0] === 'night' && kept[1] === true, 'not kept: ' + kept);
    }, ['open']);

    await step('Page-by-page mode: swipe and edge taps turn pages in the Arabic direction', async () => {
      await menu(p, 'صفحة صفحة');
      await T(900);
      const c0 = await cur(p);
      // a turn under load can take longer than a fixed pause: wait (up to 5 s) for the page it should land on, and
      // let the turn settle before the next gesture
      const landed = async (want) => {
        let c = await cur(p);
        for (let t = 0; c !== want && t < 25; t++) { await T(200); c = await cur(p); }
        await T(400);
        return c;
      };
      await swipe(ctx.cdp, 80, 320); // finger moves right → next page in an RTL book
      const c1 = await landed(c0 + 1);
      await swipe(ctx.cdp, 320, 80); // back
      const c2 = await landed(c0);
      // the left quarter → next in RTL (upright the page is cut to the words: the very edge holds its «وقفت هنا»
      // dots while the bars show, so a little further in)
      await tap(ctx.cdp, 50, 430);
      const c3 = await landed(c0 + 1);
      await H.shot(p, 'r05-paged');
      assert(c1 === c0 + 1 && c2 === c0 && c3 === c0 + 1, `pages ${c0} → ${c1} → ${c2} → ${c3}`);
      return `${c0} → ${c1} → ${c2} → ${c3}`;
    }, ['open', 'cdp']);

    await step('Middle tap shows/hides the toolbars', async () => {
      const off0 = await p.$eval('.rd', (e) => e.classList.contains('ui-off'));
      await tap(ctx.cdp, 195, 430);
      await T(500);
      const off1 = await p.$eval('.rd', (e) => e.classList.contains('ui-off'));
      await tap(ctx.cdp, 195, 430);
      await T(500);
      const off2 = await p.$eval('.rd', (e) => e.classList.contains('ui-off'));
      assert(off0 !== off1 && off1 !== off2, `${off0} ${off1} ${off2}`);
    }, ['open', 'cdp']);

    await step('Highlight a passage with a finger and save a note', async () => {
      await menu(p, 'تمرير');
      await showBars(p);
      await showBars(p);
      await tool(p, 'hl');
      const c = await cur(p);
      const box = await (await p.$(`.pg[data-p="${c}"] .pg-ov`)).boundingBox();
      const y = Math.max(box.y + 40, 180);
      await touchDrag(ctx.cdp, [0, 1, 2, 3, 4, 5].map((i) => [{ x: box.x + 30 + i * 50, y: y + i * 12 }]));
      await p.waitForSelector('#nk-text', { timeout: 5000 });
      await p.fill('#nk-text', 'جملة مهمة');
      await p.click('.sheet [data-save]');
      await until(p, 'highlight drawn', (pg) => !!document.querySelector(`.pg[data-p="${pg}"] .hlb`), c, 8000);
      await H.shot(p, 'r06-highlight');
      ctx.hlPage = c;
      return 'on page ' + c;
    }, ['open', 'cdp']);

    await step('Pin a note with a tap (the note box stays open on a phone)', async () => {
      await closeSheets(p);
      await showBars(p);
      await tool(p, 'pin');
      const c = await cur(p);
      const box = await (await p.$(`.pg[data-p="${c}"] .pg-ov`)).boundingBox();
      await tap(ctx.cdp, box.x + box.width * 0.7, Math.max(box.y + 80, 260));
      await p.waitForSelector('#nk-text', { timeout: 5000 });
      await T(700);
      assert(await p.$('.sheet-wrap.in #nk-text'), 'the note box closed by itself right after the tap');
      await p.fill('#nk-text', 'سؤال؟');
      await p.click('.sheet [data-save]', { timeout: 6000 });
      await until(p, 'pin drawn', (pg) => !!document.querySelector(`.pg[data-p="${pg}"] .pinb`), c, 8000);
      await closeSheets(p);
    }, ['open', 'cdp']);

    await step('A long note (2,700 characters) saves in full: shared, private, takeaway and chat; cards offer «اقرأ الباقي»', async () => {
      await closeSheets(p);
      const text = fs.readFileSync(path.join(H.FIXTURES, 'long-note-ar.txt'), 'utf8').trim();
      const c = await cur(p);
      const bid = ctx.book.id;
      const compose = async () => {
        await until(p, 'previous sheet gone', () => !document.querySelector('.sheet-wrap'), null, 4000);
        await p.evaluate(({ bid, c }) => window.A.V.composeNote({ bookId: bid, page: c, rect: { x: 0.8, y: 0.85, w: 0, h: 0 }, crop: null }), { bid, c });
        await p.waitForSelector('.sheet-wrap.in #nk-text');
      };
      // shared, typed as one paste-like insert (respects the box's limit like a real paste)
      await compose();
      await p.waitForSelector('#nk-text');
      await p.focus('#nk-text');
      await p.keyboard.insertText(text);
      const inBox = await p.$eval('#nk-text', (e) => e.value.length);
      assert(inBox === text.length, `the box kept ${inBox} of ${text.length} characters`);
      await p.click('.sheet-wrap.in [data-save]');
      await until(p, 'shared note saved', (n) => [...window.A.S.notes.values()].some((x) => x.text && x.text.length === n), text.length, 6000);
      // private
      await compose();
      await p.waitForSelector('#nk-text');
      await p.focus('#nk-text');
      await p.keyboard.insertText(text);
      await p.click('.sheet-wrap.in [data-vis="me"]');
      await p.click('.sheet-wrap.in [data-save]');
      try {
        await until(p, 'private note saved', (n) => Object.values((window.A.S.priv && window.A.S.priv.notes) || {}).some((x) => x.text && x.text.length === n), text.length, 6000);
      } catch (e) {
        const dbg = await p.evaluate(() => ({ priv: Object.values((window.A.S.priv && window.A.S.priv.notes) || {}).map((x) => x.text && x.text.length), notes: [...window.A.S.notes.values()].map((x) => x.text && x.text.length), sheets: document.querySelectorAll('.sheet-wrap').length, toasts: [...document.querySelectorAll('.toast')].map((t) => t.textContent) }));
        throw new Error(e.message + ' ' + JSON.stringify(dbg));
      }
      const db = await env.fake.sql("select max(length(data->>'text')) as n from public.docs where col = 'notes'");
      assert(+db[0].n === [...text].length, `database has ${db[0].n} of ${[...text].length} characters`); // Postgres counts an emoji as one
      // a paste longer than the box allows says so
      await compose();
      await p.waitForSelector('#nk-text');
      await p.evaluate(() => {
        const ta = document.getElementById('nk-text');
        const dt = new DataTransfer();
        dt.setData('text/plain', 'x'.repeat(+ta.getAttribute('maxlength') + 5));
        ta.focus();
        ta.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
      });
      // the warning cuts in front of a message already on screen («اتحفظت ليك لوحدك»), after it slides away
      const warned = await p
        .waitForFunction(() => [...document.querySelectorAll('.toast')].some((t) => /اتقص آخر اللي لزقته/.test(t.textContent)), null, { timeout: 4000 })
        .then(() => true, () => false);
      assert(warned, 'no warning for a paste that does not fit');
      await closeSheets(p);
      // the card shows the start and «اقرأ الباقي», which opens the whole note
      await showBars(p);
      await p.click('.rd [data-act="close"]');
      await T(700); // the session summary shows after closing the book
      await closeSheets(p);
      await p.evaluate((id) => window.A.V.go('book-' + id, { tab: 'notes' }), bid);
      await T(500);
      await p.click('.nc-more');
      await p.waitForSelector('.nt-text');
      const shown = await p.$eval('.nt-text', (e) => e.textContent.length);
      assert(shown === text.length, `the note sheet shows ${shown} characters`);
      await H.shot(p, 'r07b-long-note');
      await closeSheets(p);
      // a chat message and a takeaway of the same length
      await p.evaluate((id) => window.A.V.openMajlis(id), bid); // «المجلس» on this book (round 50)
      await T(400);
      await p.focus('textarea[id^="in-"]');
      await p.keyboard.insertText(text);
      await p.click('.composer button.btn');
      await until(p, 'long message saved', (n) => [...window.A.S.msgs].some((m) => m.text && m.text.length === n), text.length, 6000);
      const w = ctx.book.wirds[0].id;
      await until(p, 'sheets closed', () => !document.querySelector('.sheet-wrap'), null, 4000);
      await p.evaluate(({ bid, w }) => window.A.V.writeTake(bid, w), { bid, w });
      await p.waitForSelector('#take-text');
      await p.focus('#take-text');
      await p.keyboard.insertText(text);
      await p.click('.sheet-wrap.in [data-save]');
      await until(p, 'long takeaway saved', (n) => [...window.A.S.notes.values()].some((x) => x.kind === 'take' && x.text.length === n), text.length, 6000);
      // drafts are dropped once the server has the text
      try {
        await until(p, 'drafts cleared', () => !Object.keys(localStorage).some((k) => k.startsWith('qs:draft:')), null, 6000);
      } catch (e) {
        throw new Error('drafts left after saving: ' + (await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('qs:draft:')).join(', '))));
      }
      // back on the book page (the old talk tab was there), so closing the book later lands where «كمّل» is
      await p.evaluate((id) => window.A.V.go('book-' + id), bid);
      await T(300);
      await p.evaluate(({ bid, c }) => window.A.R.open(bid, { page: c }), { bid, c });
      await T(1200);
      return `${text.length} characters kept everywhere`;
    }, ['open', 'cdp']);

    await step('Bookmark this page, then find it and the notes in the panel', async () => {
      await menu(p, 'علّم الصفحة');
      await T(600);
      const c = await cur(p);
      await showBars(p);
      await p.click('.rd [data-act="panel"]');
      await p.click('.rd-panel [data-act="pfilter"][data-f="all"]');
      const items = await p.$$eval('.rp-item', (x) => x.length);
      await H.shot(p, 'r07-panel');
      await p.click('.rd-panel [data-act="ptab"][data-tab="bm"]');
      const marks = await p.$$eval('.rp-bm-go b', (x) => x.map((e) => e.textContent));
      await p.click('.rd-panel [data-act="ptab"][data-tab="notes"]');
      assert(items >= 2, 'notes in panel: ' + items);
      assert(marks.length >= 1, 'no bookmark chip');
      await p.click('.rd [data-act="panel"]');
      return `${items} notes, bookmarks ${marks.join(' ')} (page ${c})`;
    }, ['open', 'cdp']);

    await step("Eye button hides other people's marks; the menu gives a clean page; your own stay", async () => {
      const c = await cur(p);
      const bid = ctx.book.id;
      // someone else's highlight on this page
      // posted by someone else: written straight into the database (the app only posts in your own name)
      const cid = (await env.fake.sql('select id from public.circles limit 1'))[0].id;
      const other = '00000000-0000-4000-8000-0000000000aa';
      for (const [id, rect, kind] of [['other-hl-1', { x: 0.2, y: 0.5, w: 0.5, h: 0.04 }, 'hl'], ['other-pin-1', { x: 0.25, y: 0.62, w: 0, h: 0 }, 'note']])
        await env.fake.sql('insert into public.docs (circle_id, col, id, data) values ($1, $2, $3, $4)', [cid, 'notes', id, JSON.stringify({ b: bid, page: c, kind, rect, color: '', text: 'من حد تاني', by: other, at: new Date().toISOString(), wid: '', likes: {}, replies: {} })]);
      ctx.otherPin = 'other-pin-1';
      await until(p, "the other person's highlight drawn", (pg) => !!document.querySelector(`.pg[data-p="${pg}"] .hlb[data-nid="other-hl-1"]`), c, 6000);
      const count = () => p.evaluate((pg) => ({ all: document.querySelectorAll(`.pg[data-p="${pg}"] .hlb, .pg[data-p="${pg}"] .pinb`).length, other: document.querySelectorAll(`.pg[data-p="${pg}"] [data-nid="other-hl-1"]`).length }), c);
      const before = await count();
      // a highlight and its mark (on its corner upright, in the margin sideways) share the note's id: each note once
      const shown = () => p.evaluate((pg) => [...new Set([...document.querySelectorAll(`.pg[data-p="${pg}"] [data-nid^="other-"]`)].map((e) => e.dataset.nid))].sort().join(','), c);
      await showBars(p);
      await p.click('#rd-eye');
      await p.waitForSelector('#rd-mk:not([hidden]) [data-act="mk-pre"]');
      await p.click('#rd-mk [data-act="mk-pre"][data-v="mine"]');
      await T(300);
      const mine = await count();
      assert(mine.other === 0, "others' highlight still showing after «بتاعي بس»");
      assert(mine.all === before.all - 2, `your own marks should stay: ${before.all} → ${mine.all}`);
      assert(await p.$eval('#rd-eye', (e) => e.classList.contains('on')), 'eye button does not show the filter is on');
      // from «بتاعي بس», one kind back on: only others' highlights, not their notes
      await p.click('#rd-mk [data-act="mk-kind"][data-k="hl"]');
      await T(300);
      assert((await shown()) === 'other-hl-1', 'only highlights should show: ' + (await shown()));
      // all kinds on, that one person off
      await p.click('#rd-mk [data-act="mk-pre"][data-v="all"]');
      await p.click(`#rd-mk [data-act="mk-person"][data-u="${other}"]`);
      await T(300);
      assert((await shown()) === '', "the hidden person's marks still show: " + (await shown()));
      assert((await p.evaluate(() => window.A.U.store.get('rdMarks'))) === 'custom', 'not custom');
      await H.shot(p, 'r08-others-hidden');
      await p.click('#rd-mk [data-act="mk-pre"][data-v="none"]');
      await T(300);
      const none = await count();
      assert(none.all === 0, 'clean page still shows ' + none.all + ' marks');
      // a tap on the page folds the panel away
      await p.mouse.click(200, 300);
      await T(300);
      assert(await p.$eval('#rd-mk', (e) => e.hidden), 'the panel stayed open');
      await showBars(p);
      await p.click('#rd-eye');
      await p.click('#rd-mk [data-act="mk-pre"][data-v="all"]');
      await T(400);
      const back = await count();
      assert(back.all === before.all, `«الكل» did not bring everything back: ${back.all}/${before.all}`);
      await p.keyboard.press('Escape');
      await T(200);
      const kept = await p.evaluate(() => window.A.U.store.get('rdMarks'));
      assert(kept === 'all', 'preference not saved: ' + kept);
      await closeSheets(p);
      return `${before.all} marks → ${mine.all} (mine only) → 0 (clean) → ${back.all}`;
    }, ['open', 'cdp']);

    await step('Move tip: once per phone, beside a pin that can be moved, no touches, gone with a tap', async () => {
      await closeSheets(p);
      const c = await cur(p);
      const sel = `.pg[data-p="${c}"] .pinb`;
      assert(await p.$(sel), 'no pin on this page');
      // this phone may have had it already (the pins of earlier steps): let it come again
      await p.evaluate(() => window.A.R._moveTip());
      await p.$eval(sel, (e) => e.scrollIntoView({ block: 'center' }));
      await p.waitForSelector('#rd-mvtip.in', { timeout: 6000 });
      // the tip may show while the page still settles from the scroll: give it a moment to sit by its pin
      await p
        .waitForFunction((s) => {
          const t = document.querySelector('#rd-mvtip').getBoundingClientRect();
          return [...document.querySelectorAll(s)].some((e) => { const r = e.getBoundingClientRect(); return Math.hypot(r.left + r.width / 2 - (t.left + t.width / 2), r.top + r.height / 2 - (t.top + t.height / 2)) < t.height + 60; });
        }, sel, { timeout: 3000, polling: 100 })
        .catch(() => {});
      const m = await p.evaluate((s) => {
        const tip = document.querySelector('#rd-mvtip'), t = tip.getBoundingClientRect();
        const near = [...document.querySelectorAll(s)].map((e) => e.getBoundingClientRect()).map((r) => Math.hypot(r.left + r.width / 2 - (t.left + t.width / 2), r.top + r.height / 2 - (t.top + t.height / 2)));
        return { pe: getComputedStyle(tip).pointerEvents, d: Math.min(...near), h: t.height, inView: t.left >= 0 && t.right <= innerWidth && t.top >= 0 && t.bottom <= innerHeight, text: tip.textContent, kept: window.A.U.store.get('rdMoveTip', false) };
      }, sel);
      assert(m.pe === 'none', 'the tip takes touches: ' + m.pe);
      assert(m.d < m.h + 60, 'the tip is not beside a pin: ' + Math.round(m.d) + 'px away');
      assert(m.inView, 'the tip is off the screen');
      assert(/حرّكها/.test(m.text), 'tip words: ' + m.text);
      assert(m.kept === true, 'not remembered on this phone');
      await p.evaluate(() => document.querySelector('#rd-pages').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); // any tap
      await until(p, 'tip gone', () => document.querySelector('#rd-mvtip').hidden, undefined, 3000);
      // never again on this phone
      await p.evaluate(() => document.querySelector('#rd-scroll').scrollBy(0, 200));
      await T(400);
      await p.$eval(sel, (e) => e.scrollIntoView({ block: 'center' }));
      await T(2600);
      assert(await p.evaluate(() => document.querySelector('#rd-mvtip').hidden), 'the tip came a second time');
      // a few seconds on its own and it goes
      await p.evaluate(() => window.A.R._moveTip());
      await p.waitForSelector('#rd-mvtip.in', { timeout: 6000 });
      await until(p, 'tip gone by itself', () => document.querySelector('#rd-mvtip').hidden, undefined, 7000);
      return `beside a pin (${Math.round(m.d)}px), gone with a tap, not again, gone by itself`;
    }, ['open', 'cdp']);

    await step("Move notes: mine moves for everyone; someone else's only on my screen; hide for me and bring back", async () => {
      await closeSheets(p);
      const c = await cur(p);
      const hold = async (sel, dx, dy) => {
        await p.$eval(sel, (e) => e.scrollIntoView({ block: 'center' }));
        await T(400);
        const b = await (await p.$(sel)).boundingBox();
        const x = b.x + b.width / 2, y = b.y + b.height / 2;
        await ctx.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        await T(650);
        for (let i = 1; i <= 6; i++) {
          await ctx.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / 6, y: y + (dy * i) / 6 }] });
          await T(30);
        }
        await ctx.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await T(700);
      };
      // mine
      const myPin = await p.evaluate((pg) => {
        const mine = [...window.A.S.notes.values()].filter((x) => x.by === window.A.S.me && x.page === pg && x.rect && x.rect.w === 0);
        mine.sort((a, b) => Math.abs(a.rect.y - 0.4) - Math.abs(b.rect.y - 0.4));
        const n = mine[0];
        return n && { id: n.id, x: n.rect.x, y: n.rect.y };
      }, c);
      assert(myPin, 'no pin of mine on this page');
      const under = await p.evaluate((sel) => { const e = document.querySelector(sel); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); const t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return (t && t.outerHTML.slice(0, 120)) + ' @' + [b.left, b.top, b.width].map(Math.round); }, `.pg[data-p="${c}"] .pinb[data-nid="${myPin.id}"]`);
      await p.evaluate(() => window.A.U.store.del('rdMoveTip')); // a move retires the tip (checked in the sheet below)
      await hold(`.pg[data-p="${c}"] .pinb[data-nid="${myPin.id}"]`, -50, -60);
      const moved = await p.evaluate((id) => window.A.S.notes.get(id).rect, myPin.id);
      // upright a pin sits on its spot: it moves across and down with the finger
      assert(Math.abs(moved.x - myPin.x) > 0.01 && Math.abs(moved.y - myPin.y) > 0.03, `my pin did not move: ${JSON.stringify(myPin)} → ${JSON.stringify(moved)}; under the finger: ${under}`);
      const db = await env.fake.sql("select data->'rect' as r from public.docs where col = 'notes' and id = $1", [myPin.id]);
      assert(Math.abs(db[0].r.x - moved.x) < 0.001, 'the move did not reach the database (others would not see it)');
      assert(!(await p.$('.sheet-wrap')), 'the note sheet opened after a drag');
      // someone else's
      const before = (await env.fake.sql("select data->'rect' as r from public.docs where id = 'other-pin-1'"))[0].r;
      // moving someone else's pin down the page
      const under2 = await p.evaluate((sel) => { const e = document.querySelector(sel); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); const t = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return (t && t.outerHTML.slice(0, 160)) + ' @' + [b.left, b.top, b.width, innerWidth].map(Math.round); }, `.pg[data-p="${c}"] .pinb[data-nid="other-pin-1"]`);
      await hold(`.pg[data-p="${c}"] .pinb[data-nid="other-pin-1"]`, -30, 50);
      // the move lands in my private doc a moment later on a busy machine
      await until(p, 'moved on my screen', () => !!(window.A.S.priv && window.A.S.priv.moved && window.A.S.priv.moved['other-pin-1']), undefined, 5000).catch(() => {});
      const mv = await p.evaluate(() => window.A.S.priv && window.A.S.priv.moved && window.A.S.priv.moved['other-pin-1']);
      const after = (await env.fake.sql("select data->'rect' as r from public.docs where id = 'other-pin-1'"))[0].r;
      assert(mv && mv.y > before.y + 0.03, 'not moved on my screen: ' + JSON.stringify(mv) + ' from ' + JSON.stringify(before) + '; under the finger: ' + under2);
      assert(after.x === before.x && after.y === before.y, "someone else's note changed in the database");
      await H.shot(p, 'r08b-moved-notes');
      // put back, hide for me, bring back
      await p.$eval(`.pg[data-p="${c}"] .pinb[data-nid="other-pin-1"]`, (e) => e.scrollIntoView({ block: 'center' }));
      await T(400);
      await tap(ctx.cdp, ...(await (async () => { const b = await (await p.$(`.pg[data-p="${c}"] .pinb[data-nid="other-pin-1"]`)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; })()));
      await p.waitForSelector('[data-ntmore]', { timeout: 4000 });
      assert(!(await p.$('.nt-movehint')), 'the note sheet still says how to move it (notes-o-1)');
      // a note moved: the reader's move tip never comes again on this phone (notes-o-2)
      assert(await p.evaluate(() => window.A.U.store.get('rdMoveTip', false) === true), 'moving a note did not retire the move tip');
      await p.click('[data-ntmore]'); // «رجّعها مكانها» / «اخفيها عندي» are behind ⋯ in the note's sheet
      await p.waitForSelector('[data-unmove]', { timeout: 4000 });
      await T(500);
      const sheets = await p.$$eval('.sheet-wrap', (x) => x.length);
      assert(sheets === 1, 'one tap opened ' + sheets + ' note sheets');
      await p.click('[data-unmove]');
      await until(p, 'put back', () => !(window.A.S.priv.moved || {})['other-pin-1']);
      await p.click('[data-hideme]');
      await T(300);
      const hidT = await p.$$eval('.toast', (x) => x.filter((t) => /اتخبّت/.test(t.textContent)).length);
      assert(hidT === 1, 'hide toast shown ' + hidT + ' times');
      await until(p, 'hidden for me', (pg) => !document.querySelector(`.pg[data-p="${pg}"] [data-nid="other-pin-1"]`), c);
      await menu(p, 'رجّع الملاحظات اللي خبّيتها');
      await until(p, 'shown again', (pg) => !!document.querySelector(`.pg[data-p="${pg}"] [data-nid="other-pin-1"]`), c);
      return 'mine → database; theirs → my private copy only; hide + bring back';
    }, ['open', 'cdp']);

    await step('Portion progress while reading: bar fills, cheers at the start, half-way, last pages and the end', async () => {
      await closeSheets(p);
      const w = ctx.book.wirds[1];
      await p.evaluate((pg) => window.A.R.goTo(pg, false), w.from);
      await until(p, 'arrived at the portion', (pg) => window.A.R._state().cur === pg, w.from, 6000);
      await T(300);
      if (await p.evaluate(() => window.A.R._state().browsing)) {
        await showBars(p);
        await p.click('[data-act="browse-here"]');
        await T(300);
      }
      const seen = [];
      for (let pg = w.from; pg <= w.to; pg++) {
        await p.evaluate((x) => window.A.R._markSeen(x), pg);
        await T(60);
        const s = await p.evaluate(() => window.A.R._wird());
        if (s.cheer && seen[seen.length - 1] !== s.cheer) seen.push(s.cheer);
        if (pg === Math.floor((w.from + w.to) / 2)) await H.shot(p, 'r08c-portion-progress');
      }
      const s = await p.evaluate(() => window.A.R._wird());
      assert(s.squares === w.to - w.from + 1, `a square per page: ${s.squares}`);
      assert(/الورد/.test(s.label) && /من/.test(s.label), 'label: ' + s.label);
      assert(s.width === '100%', 'bar not full at the end: ' + s.width + ' ' + JSON.stringify(await p.evaluate(() => window.A.R._state())) + ' w ' + JSON.stringify(w));
      const joined = seen.join(' | ');
      assert(/محطة/.test(joined) && /فاضل/.test(joined) && /خلّصت صفحات الورد/.test(joined), 'cheers: ' + joined);
      await showBars(p);
      return `${w.to - w.from + 1} pages; ${seen.length} cheers`;
    }, ['open', 'cdp']);

    await step('Looking around does not count; «كمّل من هنا» counts again; un-count pages', async () => {
      await closeSheets(p);
      const s0 = await p.evaluate(() => window.A.R._state());
      const far = s0.front + 30;
      await p.evaluate((pg) => window.A.R.goTo(pg, false), far);
      await until(p, 'arrived', (pg) => window.A.R._state().cur === pg, far, 6000);
      await T(300);
      const s1 = await p.evaluate(() => window.A.R._state());
      assert(s1.browsing, 'a jump of 30 pages is not treated as looking around');
      assert(await p.$('#rd-browse:not([hidden])'), 'no browsing bar');
      await H.shot(p, 'r08d-browsing');
      await p.evaluate((pg) => window.A.R._markSeen(pg), far);
      await p.evaluate(() => window.A.R.flush());
      await T(400);
      const seenFar = await p.evaluate(({ id, pg }) => window.A.U.rangesHas((window.A.D.prog(id) || {}).seen, pg), { id: ctx.book.id, pg: far });
      assert(!seenFar, 'a page counted while looking around');
      await showBars(p);
      // the bar slides in with the toolbars: tap it once it has settled
      await p.waitForSelector('#rd-browse:not([hidden]) [data-act="browse-here"]');
      await T(400);
      await p.click('[data-act="browse-here"]', { timeout: 8000 }).catch(() => p.evaluate(() => document.querySelector('[data-act="browse-here"]').click()));
      await T(300);
      const s2 = await p.evaluate(() => window.A.R._state());
      assert(!s2.browsing && s2.front === far, 'continue-from-here did not move the reading point: ' + JSON.stringify(s2));
      await p.evaluate((pg) => { window.A.R._markSeen(pg); window.A.R._markSeen(pg + 1); }, far);
      await p.evaluate(() => window.A.R.flush());
      await T(500);
      const counted = await p.evaluate(({ id, pg }) => window.A.U.rangesHas((window.A.D.prog(id) || {}).seen, pg), { id: ctx.book.id, pg: far });
      assert(counted, 'page not counted after «كمّل من هنا»');
      // take them back off (a portion read whole was marked by itself, V.autoDone: its level-up sheet goes first)
      await T(1200);
      await closeSheets(p);
      await menu(p, 'شيل من المقروء');
      await p.waitForSelector('#uc-form');
      await p.fill('#uc-from', String(far));
      await p.fill('#uc-to', String(far + 1));
      await p.click('#uc-form button.btn');
      await until(p, 'un-counted', ({ id, pg }) => !window.A.U.rangesHas((window.A.D.prog(id) || {}).seen, pg) && !window.A.U.rangesHas((window.A.D.prog(id) || {}).seen, pg + 1), { id: ctx.book.id, pg: far }, 6000);
      return `jump to ${far}: not counted; read from here: counted; un-counted again`;
    }, ['open', 'cdp']);

    await step('A page counts once you go on from it, not when you get to it', async () => {
      await closeSheets(p);
      const s0 = await p.evaluate(() => window.A.R._state());
      const q = s0.front + 1;
      await p.evaluate((pg) => window.A.R.goTo(pg, false), q);
      await until(p, 'on the next page', (pg) => window.A.R._state().cur === pg, q, 6000);
      await T(300);
      if (await p.evaluate(() => window.A.R._state().browsing)) {
        await showBars(p);
        await p.click('[data-act="browse-here"]');
      }
      await p.evaluate((pg) => window.A.R._uncount && window.A.R._uncount(pg), q);
      // on the page a while (past the end of my portion a look needs ~10 seconds): still not counted
      await T(11000);
      assert(!(await p.evaluate((pg) => window.A.R._counted(pg), q)), `page ${q} counted on arrival`);
      // on to the next page: now the one before counts, the new one does not yet
      await p.evaluate((pg) => window.A.R.goTo(pg, false), q + 1);
      await until(p, 'moved on', (pg) => window.A.R._state().cur === pg, q + 1, 6000);
      await T(1500);
      assert(await p.evaluate((pg) => window.A.R._counted(pg), q), `page ${q} not counted after going on ` + JSON.stringify(await p.evaluate(() => window.A.R._state())));
      assert(!(await p.evaluate((pg) => window.A.R._counted(pg), q + 1)), `page ${q + 1} counted on arrival`);
      // straight on after a moment only: a page flicked past does not count
      await p.evaluate((pg) => window.A.R.goTo(pg, false), q + 2);
      await until(p, 'flicked on', (pg) => window.A.R._state().cur === pg, q + 2, 6000);
      await T(500);
      assert(!(await p.evaluate((pg) => window.A.R._counted(pg), q + 1)), `page ${q + 1} counted after a second`);
      return `p. ${q} counted on leaving; p. ${q + 1} passed in a second: not counted`;
    }, ['open', 'cdp']);

    await step('«وقفت هنا»: a pill on the edge puts the line; book look pages alternate sides; bookmarks get names', async () => {
      await closeSheets(p);
      await menu(p, 'صفحة صفحة');
      await T(800);
      const c = await cur(p);
      // upright on a phone the page takes the width, cut to the words, no cover board; sideways the book look is back
      const up = await p.evaluate((pg) => ({ booky: !!document.querySelector('.rd.booky'), crop: !!document.querySelector('.rd.paged.crop'), w: Math.round(document.querySelector(`.pg[data-p="${pg}"]`).getBoundingClientRect().width) }), c);
      assert(!up.booky && up.crop && up.w >= 380, 'upright page by page: ' + JSON.stringify(up));
      await p.setViewportSize({ width: 844, height: 390 });
      await T(1200);
      // sideways goes on scrolling with the words at the screen's width; the book look is its own choice there
      const side0 = await p.evaluate(() => ({ paged: !!document.querySelector('.rd.paged'), w: Math.round(document.querySelector(`.pg[data-p="${window.A.R.current().page}"]`).getBoundingClientRect().width) }));
      assert(!side0.paged && side0.w > 700, 'sideways did not scroll at the width: ' + JSON.stringify(side0));
      await menu(p, 'صفحة صفحة');
      await T(1000);
      const sides = await p.evaluate(() => [...document.querySelectorAll('.pg')].map((e) => [+e.dataset.p, e.dataset.side, getComputedStyle(e).getPropertyValue('--stack').trim()]));
      for (const [pg, side] of sides) assert(side === (pg % 2 ? 'l' : 'r'), `Arabic book: page ${pg} should be a ${pg % 2 ? 'left' : 'right'}-hand page, got ${side}`);
      assert(await p.$('.rd.paged.booky'), 'book look is not on sideways in page-by-page mode');
      // back to scrolling sideways (kept for sideways only: upright stays page by page)
      await menu(p, 'تمرير');
      await T(800);
      assert(!(await p.evaluate(() => window.A.U.store.get('rdLandBook', false))), 'the sideways choice was not kept');
      await p.setViewportSize({ width: 390, height: 844 });
      await T(1200);
      const cBack = await cur(p);
      assert(cBack === c, `turned sideways and back: page ${c} → ${cBack}`);
      const pills = await p.$$(`.pg[data-p="${c}"] .pill-edge`);
      assert(pills.length === 12, 'pills on the edge: ' + pills.length);
      await pills[5].click();
      await until(p, 'line placed', (pg) => { const s = window.A.R._state(); return s.place && s.place.p === pg && s.place.manual; }, c, 5000);
      await until(p, 'line drawn', (pg) => !!document.querySelector(`.pg[data-p="${pg}"] .place-line`), c, 5000);
      // owner, 2026-12-08: the line marks the pages before it as read (portions done, a celebration with «رجّعها»):
      // let it come, then close it so the steps after find the reader as they expect
      await p.waitForSelector('.sheet.celebrate', { timeout: 6000 }).catch(() => {});
      await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
      await T(300);
      // upright: a line across the page with its tab «وقفت هنا», and the dots show by default (with the bars or not)
      const look = await p.evaluate((pg) => { const t = document.querySelector(`.pg[data-p="${pg}"] .place-line .pl-tab`); return { words: t ? t.textContent.trim() : '', show: document.querySelector('.rd').dataset.pills }; }, c);
      assert(/وقفت هنا/.test(look.words) && look.show === 'always', 'upright «وقفت هنا»: ' + JSON.stringify(look));
      await H.shot(p, 'r08e-book-look-line');
      // bookmark button, name
      await showBars(p);
      await p.click('#rd-bm');
      await until(p, 'bookmarked', ({ id, pg }) => !!((window.A.S.priv.marks || {})[id] || {})[pg], { id: ctx.book.id, pg: c }, 5000);
      // the button draws a moment after the mark is saved (a fast machine checked too soon)
      await p.waitForSelector('#rd-bm.on', { timeout: 3000 }).catch(() => {});
      assert(await p.$('#rd-bm.on'), 'bookmark button not lit');
      await p.click('.rd [data-act="panel"]');
      await p.click('.rd-panel [data-act="ptab"][data-tab="bm"]');
      await p.click(`.rp-bm [data-act="bm-name"][data-p="${c}"]`);
      await p.waitForSelector('#et-text');
      await p.fill('#et-text', 'تعريف مهم');
      await p.click('[data-edit-text] .row-btns.end > .btn:last-child');
      await until(p, 'named', ({ id, pg }) => (((window.A.S.priv.marks || {})[id] || {})[pg] || {}).t === 'تعريف مهم', { id: ctx.book.id, pg: c }, 5000);
      await T(300);
      const listed = await p.$eval('.rp-bms', (e) => e.textContent);
      assert(/تعريف مهم/.test(listed), 'name not listed: ' + listed);
      await p.click('.rd [data-act="panel"]');
      await menu(p, 'تمرير');
      return `pages ${sides.map((x) => x[0] + x[1]).join(' ')}; line on p. ${c}; bookmark named`;
    }, ['open', 'cdp']);

    await step('Close and reopen: resumes where you were reading (not where you only looked), opens from the device cache', async () => {
      const c = await p.evaluate(() => window.A.R._state().front);
      await p.evaluate((pg) => window.A.R.goTo(pg + 15, false), c); // a look ahead before closing
      await T(600);
      await showBars(p);
      await p.click('.rd [data-act="close"]');
      await T(600);
      await closeSheets(p);
      const reqs = [];
      const on = (r) => /storage\/v1\/object/.test(r.url()) && reqs.push(r.url());
      p.on('request', on);
      const t0 = Date.now();
      await tapRead(p);
      await until(p, 'painted', () => [...document.querySelectorAll('.pg canvas')].some((x) => x.width > 100), null, 20000);
      const ms = Date.now() - t0;
      p.off('request', on);
      await T(600);
      const c2 = await cur(p);
      assert(Math.abs(c2 - c) <= 1, `reopened on ${c2}, was ${c}`);
      assert(!reqs.length, 'fetched the file again: ' + reqs.length);
      return `page ${c2}, ${ms} ms, no download`;
    }, ['open', 'cdp']);

    await step('Close and reopen at a zoom: the book opens at the same zoom (free scrolling and page-by-page)', async () => {
      const z = async () => p.evaluate(() => Math.round(window.A.R._zoomNow() * 100));
      const reopen = async () => {
        const bookId = await p.evaluate(() => window.A.R._bookId());
        await p.evaluate(() => window.A.R.close(true));
        await T(400);
        await p.evaluate((id) => window.A.R.open(id), bookId);
        await until(p, 'painted', () => [...document.querySelectorAll('.pg canvas')].some((x) => x.width > 100), null, 20000);
        await T(400);
      };
      await p.evaluate(() => window.A.R._zoom(1.6));
      const z1 = await z();
      await reopen();
      const z2 = await z();
      assert(z1 > 100 && z1 === z2, `zoom ${z1} → ${z2}`);
      // page-by-page, zoomed a little past the whole page
      await p.evaluate(() => window.A.R._paged(true));
      await T(300);
      await p.evaluate(() => window.A.R._zoom(window.A.R._fitZ() * 1.3));
      const z3 = await z();
      await reopen();
      const z4 = await z();
      assert(z3 === z4, `page-by-page zoom ${z3} → ${z4}`);
      await p.evaluate(() => (window.A.R._paged(false), window.A.R._zoom(1)));
      // zoomed in, half-way down a page and over to one side: «كمّل» from Today comes back to that spot
      // (no «وقفت هنا» put by hand: that one would win)
      await p.evaluate(() => { const b = window.A.R._bookId(); return window.A.D.privUpdate((c) => { const place = Object.assign({}, c.place); delete place[b]; return Object.assign(c, { place }); }); });
      await p.evaluate(() => window.A.R._zoom(1.8));
      await T(300);
      await p.evaluate(() => {
        const sc = document.querySelector('#rd-scroll');
        sc.scrollTop += Math.round(sc.clientHeight * 0.6);
        sc.scrollLeft = sc.scrollLeft > 0 ? sc.scrollLeft - 120 : sc.scrollLeft + 120 * (sc.scrollLeft < 0 ? -1 : 1);
      });
      await T(2600); // a few seconds on the page: reading goes on here
      const a0 = await p.evaluate(() => window.A.R._anchor());
      const bid = await p.evaluate(() => window.A.R._bookId());
      await p.evaluate(() => window.A.R.close(true));
      await T(700);
      // as «كمّل من ص …» on Today does: the page you were on
      await p.evaluate((b) => window.A.R.open(b, { page: window.A.D.prog(b).last || window.A.U.store.get('last:' + b) }), bid);
      await until(p, 'painted', () => [...document.querySelectorAll('.pg canvas')].some((x) => x.width > 100), null, 20000);
      await T(500);
      const a1 = await p.evaluate(() => window.A.R._anchor());
      assert(a1.p === a0.p && Math.abs(a1.fy - a0.fy) < 0.04 && Math.abs(a1.fx - a0.fx) < 0.06, `spot ${JSON.stringify(a0)} → ${JSON.stringify(a1)}`);
      await p.evaluate(() => window.A.R._zoom(1));
      return `${z1}% → ${z2}%, ${z3}% → ${z4}%; spot p. ${a0.p} ${a0.fy.toFixed(2)},${a0.fx.toFixed(2)} → ${a1.fy.toFixed(2)},${a1.fx.toFixed(2)}`;
    }, ['open']);

    await step('Pages read offline are kept after closing the book and saved once back online', async () => {
      const ctxB = p.context();
      const me = await p.evaluate(() => window.A.S.me);
      const today = await p.evaluate(() => window.A.U.today());
      const daysOf = async () => {
        const r = await env.fake.sql(`select coalesce((data -> 'days' ->> $2)::int, 0) as n from public.profiles where user_id = $1`, [me, today]);
        return r[0] ? r[0].n : 0;
      };
      const d0 = await daysOf();
      await ctxB.route(/\/rest\/v1\//, (r) => r.abort('internetdisconnected'));
      try {
        // three pages read with no connection (as the dwell timer would add them), then the book is closed
        await p.evaluate(() => [110, 111, 112].forEach((x) => window.A.R._state().pending.add(x)));
        await showBars(p);
        await p.click('.rd [data-act="close"]');
        await until(p, 'pages wait in the outbox', () => Object.keys(localStorage).some((k) => k.startsWith('qs:outbox:') && localStorage.getItem(k).includes('110')), null, 8000);
        await closeSheets(p);
      } finally {
        await ctxB.unroute(/\/rest\/v1\//);
      }
      await p.evaluate(() => window.dispatchEvent(new Event('online')));
      await until(p, 'outbox emptied', () => !Object.keys(localStorage).some((k) => k.startsWith('qs:outbox:') && localStorage.getItem(k) !== '[]'), null, 15000);
      const d1 = await daysOf();
      const bookId = await p.evaluate(() => [...window.A.S.books.keys()][0]);
      const pr = await env.fake.sql(`select data -> 'seen' as seen from public.docs where col = 'prog' and id = $1`, [bookId + '~' + me]);
      const seen = JSON.stringify(pr[0] && pr[0].seen);
      assert(d1 === d0 + 3, `today's pages ${d0} → ${d1}`);
      assert(/110/.test(seen) || /\[1\d\d,\s*112\]/.test(seen), 'pages not in progress: ' + seen);
      await T(1200); // the pages that came in may bring a celebration
      await closeSheets(p);
      await tapRead(p);
      await until(p, 'painted', () => [...document.querySelectorAll('.pg canvas')].some((x) => x.width > 100), null, 20000);
      return `today ${d0} → ${d1}, seen ${seen}`;
    }, ['open', 'cdp']);

    await step('Table of contents: lists chapters and jumps to one', async () => {
      await showBars(p);
      await menu(p, 'الفهرس');
      await p.waitForSelector('.rd-panel .hd-row', { timeout: 8000 });
      const rows = await p.$$eval('.rd-panel .hd-row', (x) => x.map((e) => e.textContent.trim()));
      await H.shot(p, 'r08-toc');
      await p.click('.rd-panel .hd-row:has-text("Hijra")');
      const trail = [];
      for (let i = 0; i < 8; i++) {
        trail.push(await cur(p));
        await T(200);
      }
      const c = await cur(p);
      console.log('      page after the jump:', trail.join(' '), 'paged', await p.$eval('.rd', (e) => e.classList.contains('paged')));
      assert(Math.abs(c - 58) <= 1, 'landed on ' + c);
      return `${rows.length} entries; Hijra → page ${c}`;
    }, ['open', 'cdp']);

    await step('Contents also jumps correctly in page-by-page mode', async () => {
      await menu(p, 'صفحة صفحة');
      await T(700);
      await menu(p, 'الفهرس');
      await p.waitForSelector('.rd-panel .hd-row', { timeout: 8000 });
      await p.click('.rd-panel .hd-row:has-text("Medina")');
      const trail = [];
      for (let i = 0; i < 8; i++) {
        trail.push(await cur(p));
        await T(200);
      }
      assert(trail.every((x) => x === 77), 'pages after the jump: ' + trail.join(' '));
      await menu(p, 'تمرير');
      await T(600);
      return 'page 77';
    }, ['open', 'cdp']);

    await step('Double-tap zooms in at that spot, double-tap again goes back to the fit', async () => {
      const zoom = () => p.evaluate(() => JSON.parse(localStorage.getItem('qs:readerPrefs')).zoom);
      // two taps count as a double tap only within 300 ms; on a busy machine the second one can arrive later and
      // then they are two single taps (the bars go and come back). Try the pair once more in that case.
      const dbl = async (from) => {
        for (let i = 0; i < 2; i++) {
          await tap(ctx.cdp, 200, 400);
          await T(60);
          await tap(ctx.cdp, 200, 400);
          await T(1200);
          const z = await zoom();
          if (z !== from) return z;
          await T(400);
        }
        return zoom();
      };
      // upright on a phone the fit is «على قد الكلام» (the words across the screen), where the book opens
      const z0 = await zoom();
      const z1 = await dbl(z0);
      const z2 = await dbl(z1);
      assert(z0 >= 1 && z1 >= z0 * 1.8 && Math.abs(z2 - z0) < 0.01, `zoom ${z0} → ${z1} → ${z2}`);
      return `zoom ${z0} → ${z1} → ${z2}`;
    }, ['open', 'cdp']);

    await step('Landscape: bars become side rails (no slider, no session count; the page box jumps), page uses the width; back to portrait', async () => {
      await showBars(p);
      await p.setViewportSize({ width: 844, height: 390 });
      await T(1200);
      const info = await p.evaluate(() => {
        const r = (sel) => {
          const b = document.querySelector(sel).getBoundingClientRect();
          return { l: Math.round(b.left), r: Math.round(b.right), t: Math.round(b.top), b: Math.round(b.bottom), w: Math.round(b.width), h: Math.round(b.height) };
        };
        const shown = (sel) => { const e = document.querySelector(sel); return !!e && getComputedStyle(e).display !== 'none'; };
        return { land: document.querySelector('.rd').classList.contains('land'), top: r('.rd-top'), bot: r('.rd-bot'), gone: ['#rd-today', '#rd-wtag'].filter(shown), pg: shown('.rd-pg'), page: r(`.pg[data-p="${window.A.R.current().page}"]`) };
      });
      await H.shot(p, 'r09-landscape');
      assert(info.land, 'no landscape layout');
      assert(info.top.w < 100 && info.top.h > 300 && info.top.r >= 820, 'top rail not on the right side: ' + JSON.stringify(info.top));
      assert(info.bot.w < 100 && info.bot.l <= 24, 'bottom rail not on the left side: ' + JSON.stringify(info.bot));
      // the owner took these off the sideways rails (2026-11-29); the page box stays
      assert(!info.gone.length && info.pg, 'sideways rails still show ' + info.gone.join(', ') + (info.pg ? '' : ', and no page box'));
      assert(info.page.w > 700, 'page does not use the width: ' + JSON.stringify(info.page));
      // the page box takes you far into the book
      await p.click('#rd-pgin');
      await p.fill('#rd-pgin', '١٠٠');
      await p.press('#rd-pgin', 'Enter');
      await T(900);
      const c = await cur(p);
      assert(c > 95 && c < 105, 'page box landed on page ' + c);
      // tools to the other side from ⋯, and back
      await menu(p, 'انقل الأدوات لليمين');
      await T(500);
      const sw = await p.evaluate(() => {
        const t = document.querySelector('.rd-top').getBoundingClientRect();
        const b = document.querySelector('.rd-bot').getBoundingClientRect();
        return { topL: Math.round(t.left), botR: Math.round(b.right), store: window.A.U.store.get('rdTools') };
      });
      await H.shot(p, 'r09b-landscape-swapped');
      assert(sw.topL <= 24 && sw.botR >= 820 && sw.store === 'right', 'rails did not swap: ' + JSON.stringify(sw));
      await tap(ctx.cdp, 420, 200);
      await T(700);
      const swHidden = await p.evaluate(() => document.querySelector('.rd-bot').getBoundingClientRect().left >= 840 && document.querySelector('.rd-top').getBoundingClientRect().right <= 4);
      assert(swHidden, 'swapped rails did not slide off their own edges');
      await menu(p, 'انقل الأدوات للشمال');
      await T(500);
      const unsw = await p.evaluate(() => document.querySelector('.rd-top').getBoundingClientRect().right >= 820);
      assert(unsw, 'rails did not go back');
      await tap(ctx.cdp, 420, 200);
      await T(700);
      const hidden = await p.evaluate(() => {
        const t = document.querySelector('.rd-top').getBoundingClientRect();
        return document.querySelector('.rd').classList.contains('ui-off') && t.left >= 840;
      });
      assert(hidden, 'rails did not slide away on tap');
      await H.shot(p, 'r10-landscape-reading');
      await p.setViewportSize({ width: 390, height: 844 });
      await T(1000);
      const back = await p.evaluate(() => !document.querySelector('.rd').classList.contains('land'));
      assert(back, 'still in landscape layout after rotating back');
      return `page box → page ${c}; rails ${info.top.w}px / ${info.bot.w}px`;
    }, ['open', 'cdp']);

    await step('Screen stays awake while reading', async () => {
      const s = await p.evaluate(() => window.A.R._awake && window.A.R._awake());
      assert(s === true, 'keep-awake not requested: ' + s);
    }, ['open', 'cdp']);

    await step('Book discussion («المجلس», round 50): a portion\'s filter shows only its messages (also from the path), the box tagged with it', async () => {
      if (await p.evaluate(() => window.A.R.isOpen())) {
        await showBars(p);
        await p.click('.rd [data-act="close"]');
        await T(600);
      }
      await closeSheets(p);
      const bid = ctx.book.id;
      const ws = ctx.book.wirds;
      const body = () => p.evaluate(() => document.querySelector('.circle-body').textContent);
      await p.evaluate(([id, w]) => window.A.V.openMajlis(id, w), [bid, ws[0].id]);
      await p.waitForSelector('.mj-filter');
      await p.fill('textarea[id^="in-"]', 'رسالة في الورد الأول');
      await p.click('.composer button.btn'); // on a phone Enter makes a new line; the button sends
      await until(p, 'sent to portion 1', ([b, w]) => window.A.S.msgs.some((m) => m.text === 'رسالة في الورد الأول' && m.b === b && m.ch === w), [bid, ws[0].id], 6000);
      await p.evaluate(([id, w]) => window.A.V.openMajlis(id, w), [bid, ws[1].id]);
      await T(400);
      assert(!/رسالة في الورد الأول/.test(await body()), "portion 1's message shows under portion 2");
      await p.evaluate(([id, w]) => window.A.V.openMajlis(id, w), [bid, ws[0].id]);
      await T(400);
      assert(/رسالة في الورد الأول/.test(await body()), "portion 1's message is missing when going back");
      // from the portions path: portion 5 → sheet → its «المجلس»
      await p.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bid);
      await T(400);
      await p.click(`.wc-c:not(.cont)[data-w="${ws[4].id}"]`);
      await p.waitForSelector('.wsheet', { timeout: 4000 });
      await p.click('.wsheet [data-act="majlis"]');
      await T(600);
      const opts = await p.evaluate(() => window.A.V.state.opts);
      assert(opts.mb === bid && opts.mw === ws[4].id, 'the portion sheet opened the wrong filter: ' + JSON.stringify(opts));
      await H.shot(p, 'r11-portion-talk');
      return `${ws.length} portions; the filter and the path open the right messages`;
    }, ['open']);

    await step('Rename a book from the pencil by its title; the Reading settings change the reader', async () => {
      await closeSheets(p);
      const bid = ctx.book.id;
      await p.evaluate((id) => window.A.V.go('book-' + id), bid);
      await T(500);
      await p.click('.bp-edit');
      await p.waitForSelector('#eb-form');
      await p.fill('#eb-title', 'كتاب باسم جديد');
      await p.fill('#eb-author', 'مؤلف معروف');
      await p.click('#eb-form .row-btns button.btn');
      await until(p, 'title saved', () => [...window.A.S.books.values()].some((b) => b.title === 'كتاب باسم جديد' && b.author === 'مؤلف معروف'), null, 6000);
      await until(p, 'sheet closed after saving', () => !document.querySelector('#eb-form'), null, 4000);
      const h1 = await p.$eval('.bp-info h1', (e) => e.textContent.trim());
      assert(h1.startsWith('كتاب باسم جديد'), 'page still shows ' + h1);
      // Settings → Reading
      await p.click('[data-go="settings"]'); await p.click('[data-act="set-g"][data-g="reader"]'); // Settings → «القارئ»
      await T(600);
      await p.click('[data-act="rd-tools"][data-v="right"]');
      await pickOpt(p, 'rd-marks', 'mine');
      await T(300);
      await H.shot(p, 'r12-reading-settings');
      const prefs = await p.evaluate(() => ({ tools: window.A.U.store.get('rdTools'), marks: window.A.U.store.get('rdMarks') }));
      assert(prefs.tools === 'right' && prefs.marks === 'mine', JSON.stringify(prefs));
      await p.click('[data-act="rd-tools"][data-v="left"]');
      await pickOpt(p, 'rd-marks', 'all');
      return `renamed to «${h1}»; settings saved`;
    }, ['open']);

    await step('Landscape hint when opening upright; turn sideways; default orientation from Settings (stand-in Android layer)', async () => {
      await closeSheets(p);
      if (await p.evaluate(() => window.A.R.isOpen())) {
        await showBars(p);
        await p.click('.rd [data-act="close"]');
        await T(700);
        await closeSheets(p);
      }
      await p.evaluate(() => {
        const A = window.A;
        window.__or = [];
        A.__realNative = A.P.native;
        A.P.native = true;
        const orig = A.P.plugin;
        A.__realPlugin = orig;
        const stub = { paint: async () => {}, fullscreen: async () => {}, orientation: async (o) => window.__or.push(o.mode) };
        A.P.plugin = (n) => (n === 'SystemUi' ? stub : orig(n));
        A.U.store.del('rdOrientAsked');
        A.U.store.set('rdOrientAsk', true);
        A.U.store.set('rdOrient', 'auto');
      });
      await p.evaluate((id) => window.A.R.open(id), ctx.book.id);
      await p.waitForSelector('.rd-orient.in', { timeout: 5000 });
      await H.shot(p, 'r13-landscape-hint');
      await p.click('.rd-orient [data-act="orient"]');
      await until(p, 'asked to turn sideways', () => window.__or.includes('landscape'), null, 3000);
      await showBars(p);
      await p.click('.rd [data-act="close"]');
      await until(p, 'released on close', () => window.__or[window.__or.length - 1] === 'auto', null, 3000);
      await closeSheets(p);
      // once a day: no hint the second time
      await p.evaluate((id) => window.A.R.open(id), ctx.book.id);
      await T(2200);
      assert(!(await p.$('.rd-orient.in')), 'the hint came back the same day');
      await showBars(p);
      await p.click('.rd [data-act="close"]');
      await T(500);
      await closeSheets(p);
      // Settings: always sideways
      await p.click('[data-go="settings"]'); await p.click('[data-act="set-g"][data-g="reader"]');
      await T(400);
      await pickOpt(p, 'rd-orient', 'landscape');
      await p.evaluate(() => (window.__or = []));
      await p.evaluate((id) => window.A.R.open(id), ctx.book.id);
      await until(p, 'opened sideways', () => window.__or[0] === 'landscape', null, 3000);
      await showBars(p);
      await p.click('.rd [data-act="close"]');
      await T(500);
      await p.evaluate(() => {
        const A = window.A;
        A.P.native = A.__realNative;
        A.P.plugin = A.__realPlugin;
        A.U.store.set('rdOrient', 'auto');
      });
      return 'hint → sideways → released on close; once a day; Settings default applied';
    }, ['open']);

    await step('First open (walks 60, B3): the size hint waits for the sideways offer, then for the «بتتصفّح» bar to go', async () => {
      await closeSheets(p);
      if (await p.evaluate(() => window.A.R.isOpen())) {
        await showBars(p);
        await p.click('.rd [data-act="close"]');
        await T(700);
        await closeSheets(p);
      }
      await p.evaluate(() => {
        const A = window.A;
        A.__realNative = A.P.native;
        A.__realPlugin = A.P.plugin;
        A.P.native = true;
        const orig = A.__realPlugin;
        const stub = { paint: async () => {}, fullscreen: async () => {}, orientation: async () => {} };
        A.P.plugin = (n) => (n === 'SystemUi' ? stub : orig(n));
        A.U.store.del('rdOrientAsked');
        A.U.store.del('rdSizeHint');
        A.U.store.set('rdOrientAsk', true);
        A.U.store.set('rdOrient', 'auto');
      });
      const shown = (sel) => p.evaluate((sel) => { const e = document.querySelector(sel); return !!(e && !e.hidden && e.classList.contains('in')); }, sel);
      try {
        await p.evaluate((id) => window.A.R.open(id), ctx.book.id);
        await p.waitForSelector('.rd-orient.in', { timeout: 5000 });
        await T(2500); // past the hint's own 1.4 s
        assert(!(await shown('#rd-szhint')), 'the size hint showed with the sideways offer');
        await H.shot(p, 'r13b-offer-alone');
        await p.click('.rd-orient [data-act="orient-x"]');
        await p.waitForSelector('#rd-szhint.in', { timeout: 6000 });
        assert(!(await shown('#rd-orient')), 'the offer came back with the hint');
        await H.shot(p, 'r13c-size-hint-after');
        await showBars(p);
        await p.click('.rd [data-act="close"]');
        await T(600);
        await closeSheets(p);
        // a look ahead on the first open: no hint over «ارجع لمكانك» until the bar goes
        await p.evaluate(() => window.A.U.store.del('rdSizeHint'));
        const far = await p.evaluate((id) => Math.min(window.A.S.books.get(id).pages, ((window.A.D.prog(id) || {}).last || 1) + 40), ctx.book.id);
        await p.evaluate(([id, n]) => window.A.R.open(id, { page: n }), [ctx.book.id, far]);
        await until(p, 'looking around', () => window.A.R.isOpen() && window.A.R._state().browsing, null, 8000);
        await T(2500);
        assert(!(await shown('#rd-szhint')), 'the size hint showed over the «بتتصفّح» bar');
        await p.evaluate(() => document.querySelector('#rd-browse [data-act="browse-back"]').click());
        await p.waitForSelector('#rd-szhint.in', { timeout: 6000 });
        await showBars(p);
        await p.click('.rd [data-act="close"]');
        await T(500);
        await closeSheets(p);
      } finally {
        await p.evaluate(() => {
          const A = window.A;
          A.P.native = A.__realNative;
          A.P.plugin = A.__realPlugin;
          A.U.store.set('rdSizeHint', true);
        });
      }
      return 'offer alone → gone → the hint; a look ahead → back → the hint';
    }, ['open']);

    await step('Settings for the «وقفت هنا» dots: how many, line colour, only with the bars, off', async () => {
      await closeSheets(p);
      if (await p.evaluate(() => window.A.R.isOpen())) {
        await showBars(p);
        await p.click('.rd [data-act="close"]');
        await T(700);
        await closeSheets(p);
      }
      await p.click('[data-go="settings"]'); await p.click('[data-act="set-g"][data-g="reader"]');
      await T(400);
      await pickOpt(p, 'rd-pillshow', 'bars');
      await pickOpt(p, 'rd-pillcount', '20');
      await p.click('[data-act="rd-linecolor"][data-v="red"]');
      await H.shot(p, 'r14-dot-settings');
      await p.evaluate((id) => window.A.R.open(id), ctx.book.id);
      await T(1500);
      const s1 = await p.evaluate(() => ({ n: document.querySelector('.pg-ov').querySelectorAll('.pill-edge').length, line: document.querySelector('.rd').dataset.line, show: document.querySelector('.rd').dataset.pills }));
      assert(s1.n === 20 && s1.line === 'red' && s1.show === 'bars', 'settings not applied: ' + JSON.stringify(s1));
      await showBars(p);
      await p.click('.rd [data-act="close"]');
      await T(600);
      await closeSheets(p);
      await p.click('[data-go="settings"]'); await p.click('[data-act="set-g"][data-g="reader"]');
      await T(300);
      await pickOpt(p, 'rd-pillshow', 'off');
      await p.evaluate((id) => window.A.R.open(id), ctx.book.id);
      await T(1200);
      const off = await p.evaluate(() => document.querySelectorAll('.pill-edge').length);
      assert(off === 0, 'dots still shown when off: ' + off);
      await showBars(p);
      await p.click('.rd [data-act="close"]');
      await T(500);
      await p.evaluate(() => {
        const U = window.A.U;
        U.store.set('rdPillShow', 'always');
        U.store.set('rdPillCount', 12);
        U.store.set('rdLineColor', 'green');
      });
      return '20 dots, red line, with the bars; off hides them';
    }, ['open']);

    await step('No errors in the console', async () => {
      const errs = p.__errors.filter((e) => !/favicon|fonts|404|INTERNET_DISCONNECTED/.test(e)); // the offline step cuts the network on purpose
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
