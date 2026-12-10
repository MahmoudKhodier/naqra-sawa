#!/usr/bin/env node
/*
 * Round 48 «زراير التقليب»: small round next / previous buttons drawn on the page (owner's pick «١ · دايرة صغيرة»,
 * placement «أ»: previous above the words in the page's top corner, next under them in its bottom corner).
 *   - on by default; previous top right and next bottom left in an Arabic book (mirrored in English), never over
 *     the words; a tap turns the page (bars stay, no double tap); they grow with the zoom (page by page at 245%
 *     sideways, the owner's way); «تمرير» next → the next page's top; «صفحتين» on the spread's outer corners
 *   - none on the first page (previous) or the last (next), while the highlighter or the pen is on, on «صفحة نضيفة»
 *   - Settings «زراير التقليب» hides them and is kept (rdTurnBtns)
 *   - a laptop with a mouse: the round arrows beside a whole page, the page buttons once zoomed in
 *   - a page cut tight (mocks/tight-book.js), a heading by its first line and a reaction by its last: neither circle
 *     nor touch area on a line or a mark (boxes and the browser's hit test), sideways, upright, scrolling, «صفحتين»
 *   Pictures in $SHOTS (default tests/e2e/shots/turn-btns).
 *
 *   node tests/e2e/turn-btns.js        # PASS/FAIL per step, exit 1 on any FAIL
 */
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');
const H = require('./harness');
const Tight = require('./mocks/tight-book');

function loadPlaywright() {
  try {
    return require('playwright');
  } catch (e) {
    return require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
  }
}
const { chromium } = loadPlaywright();
const SHOTS = process.env.SHOTS || path.join(__dirname, 'shots', 'turn-btns');
fs.mkdirSync(SHOTS, { recursive: true });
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
}
async function openBook(p, id, page, o) {
  await closeSheets(p);
  await p.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
  await T(300);
  await p.evaluate(([b, pg, o]) => window.A.R.open(b, Object.assign(pg ? { page: pg } : {}, o)), [id, page || 0, o || {}]);
  await until(p, 'reader open', () => window.A.R.isOpen() && !!document.querySelector('.pg canvas'), null, 30000);
  await T(700);
  await closeSheets(p);
}
const cur = (p) => p.evaluate(() => window.A.R.current().page);
/** The page buttons showing: {p, k: 'pv'|'nx', x, y, w, h, px, py (in the page), pw, ph} */
const btns = (p) => p.evaluate(() => window.A.R._turnBtns());
const btn = async (p, pg, k) => (await btns(p)).find((b) => b.p === pg && b.k === k);
/** Wait for page pg painted, then its buttons placed from its measured words */
async function painted(p, pg) {
  await until(p, 'page ' + pg + ' painted', (pg) => !!document.querySelector(`.pg[data-p="${pg}"] canvas`), pg, 20000);
  await T(500);
}
/** Neither the circle nor the touch area of page pg's buttons on a line of its words or on a mark (fails when no
 *  lines were found): by their boxes (the touch area's box as the page lays it out, its ::after), and by the browser's
 *  own hit test at the points of each line and mark inside that box. want: marks that must be on the page. */
const MARKS = '.hdm, .rx-m, .pill-edge, .pl-tab, .pinb, .hl-tag, .pg-mark, .mt, .mg-grp, .inko-f';
async function clearOfAll(p, pg, want = []) {
  const r = await p.evaluate(async ([pg, MARKS]) => {
    const ls = (await window.A.R._lines(pg)) || [];
    const el = document.querySelector(`.pg[data-p="${pg}"]`);
    const P = el.getBoundingClientRect();
    const lines = ls.filter((l) => l.b > l.t).map((l) => ({ what: 'line «' + (l.s || '').slice(0, 10) + '»', x0: P.left + l.x0 * P.width, y0: P.top + l.t * P.height, x1: P.left + l.x1 * P.width, y1: P.top + l.b * P.height }));
    const marks = [...el.querySelectorAll(MARKS)].map((m) => [m, m.getBoundingClientRect()]).filter(([, b]) => b.width > 0 && b.height > 0).map(([m, b]) => ({ what: m.classList[0], x0: b.left, y0: b.top, x1: b.right, y1: b.bottom }));
    const bs = window.A.R._turnBtns().filter((b) => b.p === pg);
    const els = { pv: el.querySelector('.pg-turn.pv'), nx: el.querySelector('.pg-turn.nx') };
    const hit = [];
    let probed = 0;
    for (const b of bs) {
      const [t0, u0, t1, u1] = b.touch; // the touch area's box
      for (const o of lines.concat(marks)) {
        const box = o.x0 < b.x + b.w && o.x1 > b.x && o.y0 < b.y + b.h && o.y1 > b.y;
        const touch = o.x0 < t1 - 0.5 && o.x1 > t0 + 0.5 && o.y0 < u1 - 0.5 && o.y1 > u0 + 0.5;
        if (box || touch) hit.push({ k: b.k, what: o.what, circle: box, touch, btn: [b.x, b.y, b.w].map(Math.round), area: b.touch.map(Math.round), it: [o.x0, o.y0, o.x1, o.y1].map(Math.round) });
        // the hit test: every 2px of it inside the touch area's box and the circle's, where that is on the screen
        let pressed = null;
        const X0 = Math.min(t0, b.x), Y0 = Math.min(u0, b.y), X1 = Math.max(t1, b.x + b.w), Y1 = Math.max(u1, b.y + b.h);
        for (let y = Math.max(o.y0, Y0) + 0.5; y < Math.min(o.y1, Y1) && !pressed; y += 2) {
          for (let x = Math.max(o.x0, X0) + 0.5; x < Math.min(o.x1, X1) && !pressed; x += 2) {
            if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
            probed++;
            const at = document.elementFromPoint(x, y);
            if (at && at.closest('.pg-turn') === els[b.k]) pressed = [Math.round(x), Math.round(y)];
          }
        }
        if (pressed) hit.push({ k: b.k, what: o.what, pressed });
      }
      // and that box is where a finger presses it: its middle and 4px inside its sides, where on the page on screen
      const mx = (t0 + t1) / 2, my = (u0 + u1) / 2;
      for (const [x, y] of [[mx, my], [t0 + 4, my], [t1 - 4, my], [mx, u0 + 4], [mx, u1 - 4]]) {
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        const at = document.elementFromPoint(x, y);
        if (!at || at.closest('.pg') !== el) continue; // under a bar, or off what scrolling shows of the page (clipped)
        probed++;
        if (at.closest('.pg-turn') !== els[b.k]) hit.push({ k: b.k, what: 'not pressed inside its touch area', at: [Math.round(x), Math.round(y)], el: at.className && String(at.className).slice(0, 30) });
      }
    }
    return { n: lines.length, marks: [...new Set(marks.map((m) => m.what))], bs: bs.map((b) => `${b.k} ${Math.round(b.w)}/${Math.round(b.t)}px`), probed, hit };
  }, [pg, MARKS]);
  assert(r.n > 0, 'no lines of words found on page ' + pg);
  assert(r.bs.length > 0, 'no buttons on page ' + pg);
  for (const m of want) assert(r.marks.includes(m), `no ${m} on page ${pg}: ${JSON.stringify(r.marks)}`);
  assert(!r.hit.length, 'a button on the words or a mark: ' + JSON.stringify(r.hit.slice(0, 4)));
  return `p.${pg}: ${r.n} lines, marks ${r.marks.join('/') || '-'}, ${r.bs.join(', ')} (circle/touch), ${r.probed} points hit-tested`;
}
/** Where page pg's button k sits, in the page's own px (its CSS vars): circle size s, touch area t, whether the circle
 *  is in its column's corner (its outer side at the column's edge, ±3px: previous at the start edge, next at the end)
 *  and whether it is on the paper */
const fitOf = (p, pg, k) =>
  p.evaluate(([pg, k]) => {
    const el = document.querySelector(`.pg[data-p="${pg}"]`), cs = getComputedStyle(el), v = k === 'pv' ? 'tbv' : 'tbn';
    const num = (n) => parseFloat(el.style.getPropertyValue(`--${v}-${n}`));
    const w = parseFloat(el.style.width), h = parseFloat(el.style.height), x = num('x'), y = num('y'), s = num('s'), t = num('t');
    const rtl = !el.closest('.rd-pages').classList.contains('ltr'), right = (k === 'pv') === rtl;
    const edge = (parseFloat(cs.getPropertyValue(right ? '--tx1' : '--tx0')) / 100) * w;
    const inCol = Math.abs((right ? x + s / 2 : x - s / 2) - edge) <= 3;
    return { s, t, x: Math.round(x), y: Math.round(y), edge: Math.round(edge), inCol, onPaper: x - s / 2 >= 0 && x + s / 2 <= w && y - s / 2 >= 0 && y + s / 2 <= h };
  }, [pg, k]);
const uiOff = (p) => p.evaluate(() => document.querySelector('#reader .rd').classList.contains('ui-off'));
/** Bars hidden (off) or shown, by a single tap in the middle of the page */
async function setBars(p, off) {
  if ((await uiOff(p)) === off) return;
  const vp = p.viewportSize();
  await p.touchscreen.tap(Math.round(vp.width / 2), Math.round(vp.height / 2));
  await T(700);
  assert((await uiOff(p)) === off, 'could not ' + (off ? 'hide' : 'show') + ' the bars');
}
async function shot(p, name) {
  await p.mouse.move(2, 2).catch(() => {});
  await T(300);
  await p.screenshot({ path: path.join(SHOTS, name + '.png') });
}
/** Scroll so page pg's button k sits in the middle of the room between the bars */
async function bringTo(p, pg, k) {
  await p.evaluate(([pg, k]) => {
    const b = document.querySelector(`.pg[data-p="${pg}"] .pg-turn.${k}`);
    const sc = document.querySelector('#reader .rd-scroll');
    const r = b.getBoundingClientRect(), s = sc.getBoundingClientRect();
    sc.scrollTop += r.top + r.height / 2 - (s.top + s.height / 2);
    const dx = r.left + r.width / 2 - (s.left + s.width / 2);
    if (sc.scrollWidth > sc.clientWidth + 2) sc.scrollLeft += dx;
  }, [pg, k]);
  await T(700);
}

async function addBook(p, file, lang) {
  await closeSheets(p);
  await p.evaluate(() => window.A.V.go('books'));
  await T(600);
  const ids0 = await p.evaluate(() => [...window.A.S.books.keys()]);
  const n0 = ids0.length;
  await p.locator('[data-act="add-book"]:visible').first().click();
  await p.setInputFiles('#ab-file', path.isAbsolute(file) ? file : path.join(H.FIXTURES, file));
  await p.waitForSelector('#ab-form', { timeout: 30000 });
  await p.click(`#ab-form .bk-lang .sp:has(input[value="${lang}"])`);
  await p.click('#ab-form button.btn.big');
  await p.waitForSelector('#pl-form', { timeout: 30000 });
  await p.click('#pl-form .row-btns.end > .btn:last-child');
  await until(p, 'book added', (n0) => window.A.S.books.size > n0, n0, 30000);
  await closeSheets(p);
  return p.evaluate((ids0) => [...window.A.S.books.keys()].find((id) => !ids0.includes(id)), ids0);
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let q, lap;
  const EMAIL = 'turn@test.local';
  try {
    await step('Phone sideways (844×390, touch, dark app): a circle, an Arabic book (40 pp.) and an English one (12 pp.)', async () => {
      const u = await H.newUser(browser, env, EMAIL, { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, colorScheme: 'dark' });
      q = u.page;
      await q.fill('#cn-name', 'حلقة التقليب');
      await q.click('#circle-new button');
      await q.waitForSelector('#join-name', { timeout: 20000 });
      await q.fill('#join-name', 'منى');
      await q.click('#join-form button[type=submit]');
      await q.waitForSelector('.shell #screen', { timeout: 15000 });
      await q.evaluate(() => {
        const { U } = window.A;
        U.store.set('theme', 'dark');
        document.documentElement.dataset.theme = 'dark';
        window.A.Goals && (window.A.Goals.off = true);
        U.store.set('rdOrientAsk', false);
        U.store.set('rdSizeHint', true);
        U.store.set('rdFocusAsk', false);
      });
      ctx.ar = await addBook(q, 'arabic-40.pdf', 'ar');
      ctx.en = await addBook(q, 'english-12.pdf', 'en');
      assert(ctx.ar && ctx.en && ctx.ar !== ctx.en, 'books: ' + JSON.stringify([ctx.ar, ctx.en]));
      const def = await q.evaluate(() => [window.A.U.store.get('rdTurnBtns', 'unset'), window.A.R.turnBtns()]);
      assert(def[0] === 'unset' && def[1] === true, 'on by default: ' + JSON.stringify(def));
      return 'rdTurnBtns unset → on';
    });

    await step('«صفحة صفحة» whole page: previous top right, next bottom left (Arabic), clear of the words', async () => {
      await openBook(q, ctx.ar, 5);
      await q.evaluate(() => window.A.R._way('paged'));
      await T(900);
      await painted(q, 5);
      const pv = await btn(q, 5, 'pv'), nx = await btn(q, 5, 'nx');
      assert(pv && nx, 'both on page 5: ' + JSON.stringify(await btns(q)));
      assert(pv.py + pv.h / 2 < pv.ph * 0.3 && pv.px + pv.w / 2 > pv.pw / 2, 'previous not top right: ' + JSON.stringify(pv));
      assert(nx.py + nx.h / 2 > nx.ph * 0.7 && nx.px + nx.w / 2 < nx.pw / 2, 'next not bottom left: ' + JSON.stringify(nx));
      // the touch area: 44px even when the circle is smaller
      const hit = await q.evaluate(() => {
        const b = document.querySelector('.pg-turn.nx:not([style*="none"])');
        const a = getComputedStyle(b, '::after');
        return [b.getBoundingClientRect().width, parseFloat(a.width), parseFloat(a.height)];
      });
      assert(hit[1] >= 43.5 && hit[2] >= 43.5, 'touch area: ' + JSON.stringify(hit));
      await clearOfAll(q, 5);
      ctx.fitW = nx.w;
      ctx.paged = 1;
      return `size ${nx.w}px on a ${Math.round(nx.pw)}px page, touch ${hit[1]}×${hit[2]}`;
    }, ['ar']);

    await step('A tap on «الجاية» turns to 6, «اللي قبلها» back to 5; the tap never toggles the bars or makes a double tap', async () => {
      // turning forward hides the bars and back shows them (the reader's scroll rule, the tap zones alike), so a
      // toggle shows as: bars hidden + next → shown, or bars shown + previous → hidden
      await setBars(q, true);
      await q.locator('.pg[data-p="5"] .pg-turn.nx').tap();
      await until(q, 'page 6', () => window.A.R.current().page === 6);
      await T(600);
      assert((await uiOff(q)) === true, 'bars hidden + next: the bars came back');
      await painted(q, 6);
      await setBars(q, false);
      await q.locator('.pg[data-p="6"] .pg-turn.pv').tap();
      await until(q, 'page 5', () => window.A.R.current().page === 5);
      await T(600);
      assert((await uiOff(q)) === false, 'bars shown + previous: the bars went away');
      // a second tap right after on the same spot is not a double tap (no zoom)
      const z0 = await q.evaluate(() => window.A.R._zoomNow());
      await q.locator('.pg[data-p="5"] .pg-turn.nx').tap();
      await T(120);
      await q.locator('.pg[data-p="6"] .pg-turn.pv').tap();
      await until(q, 'page 5 again', () => window.A.R.current().page === 5);
      await T(600);
      const z1 = await q.evaluate(() => window.A.R._zoomNow());
      assert(Math.abs(z1 - z0) < 0.001, 'zoom changed: ' + JSON.stringify({ z0, z1 }));
      // the button turns as the outer-quarter tap does, and that tap still turns
      await setBars(q, false);
      await q.touchscreen.tap(140, 200);
      await until(q, 'page 6 by the tap zone', () => window.A.R.current().page === 6);
      return 'next → 6, previous → 5, next+previous fast → 5 (no zoom), tap zone → 6';
    }, ['paged']);

    await step('Night paper, zoomed to 245% (the owner\'s way): bigger buttons, at the top and the foot of the page; next → the next page', async () => {
      await q.evaluate(() => window.A.R._theme('night'));
      await q.evaluate(() => window.A.R.goTo(5));
      await T(600);
      await q.evaluate(() => window.A.R._zoom(window.A.R._fitZ() * 2.45));
      await T(1200);
      const pill = await q.evaluate(() => (document.querySelector('#rd-zoom') || {}).textContent);
      await painted(q, 5);
      await bringTo(q, 5, 'pv');
      const pv = await btn(q, 5, 'pv');
      assert(pv && pv.w > ctx.fitW, 'previous at 245%: ' + JSON.stringify({ pv, fitW: ctx.fitW }));
      await clearOfAll(q, 5);
      await shot(q, 'land-245-top-night');
      await bringTo(q, 5, 'nx');
      const nx = await btn(q, 5, 'nx');
      assert(nx && nx.w > ctx.fitW && nx.w <= 36, 'next at 245%: ' + JSON.stringify(nx));
      await shot(q, 'land-245-bottom-night');
      await setBars(q, true); // reading: the bars away (a toggle would bring them back)
      await q.locator('.pg[data-p="5"] .pg-turn.nx').tap();
      await until(q, 'page 6', () => window.A.R.current().page === 6);
      await T(600);
      const top6 = await q.evaluate(() => {
        const r = document.querySelector('.pg[data-p="6"]').getBoundingClientRect();
        const c = getComputedStyle(document.querySelector('.pg[data-p="6"]'));
        return r.top + (parseFloat(c.getPropertyValue('--cy0')) / 100) * r.height;
      });
      assert(top6 > -5 && top6 < 120, 'page 6 shows from its top: ' + top6);
      assert((await uiOff(q)) === true, 'the bars came back');
      const p6 = await btn(q, 6, 'pv');
      assert(p6 && p6.y > 0 && p6.y < 200, 'previous at the top of page 6: ' + JSON.stringify(p6));
      await q.locator('.pg[data-p="6"] .pg-turn.pv').tap();
      await until(q, 'page 5', () => window.A.R.current().page === 5);
      ctx.zoomed = 1;
      return `pill ${pill}: ${ctx.fitW}px → ${nx.w}px; next → page 6 from its top (${Math.round(top6)}px)`;
    }, ['paged']);

    await step('None on the first page (previous) or the last (next)', async () => {
      await q.evaluate(() => window.A.R._zoom(window.A.R._fitZ()));
      await T(800);
      await q.evaluate(() => window.A.R.goTo(1));
      await until(q, 'page 1', () => window.A.R.current().page === 1);
      await painted(q, 1);
      assert(!(await btn(q, 1, 'pv')) && (await btn(q, 1, 'nx')), 'page 1: ' + JSON.stringify(await btns(q)));
      const N = await q.evaluate(() => window.A.D.book(window.A.R.bookId()).pages || document.querySelectorAll('.pg').length);
      await q.evaluate(() => window.A.R.goTo(40));
      await until(q, 'page 40', () => window.A.R.current().page === 40);
      await painted(q, 40);
      assert(!(await btn(q, 40, 'nx')) && (await btn(q, 40, 'pv')), 'page 40: ' + JSON.stringify(await btns(q)));
      return 'pages: ' + N;
    }, ['paged']);

    await step('Hidden while the highlighter, the note tool or the pen is on, and on «صفحة نضيفة»', async () => {
      await q.evaluate(() => window.A.R.goTo(10));
      await until(q, 'page 10', () => window.A.R.current().page === 10);
      await painted(q, 10);
      assert((await btns(q)).length, 'none before');
      const tool = async (t) => {
        await q.evaluate((t) => document.querySelector(`#reader [data-tool="${t}"]`).click(), t);
        await T(500);
        const n = (await btns(q)).length;
        const mode = await q.evaluate(() => document.querySelector('#reader .rd').dataset.mode);
        await q.evaluate((t) => document.querySelector(`#reader [data-tool="${t}"]`).click(), t);
        await T(500);
        return [mode, n];
      };
      const hl = await tool('hl');
      assert(hl[0] === 'hl' && hl[1] === 0, 'highlighter: ' + JSON.stringify(hl));
      const pin = await tool('pin');
      assert(pin[0] === 'pin' && pin[1] === 0, 'note: ' + JSON.stringify(pin));
      const hasInk = await q.evaluate(() => !!document.querySelector('#reader [data-tool="ink"]'));
      let ink = ['-', 0];
      if (hasInk) {
        ink = await tool('ink');
        assert(ink[0] === 'ink' && ink[1] === 0, 'pen: ' + JSON.stringify(ink));
      }
      assert((await btns(q)).length, 'not back after the tools');
      await q.evaluate(() => window.A.R.setMarks('none', true));
      await T(400);
      const clean = (await btns(q)).length;
      // a page placed while the page is clean (far on, a new page) shows them when the marks come back
      await q.evaluate(() => window.A.R.goTo(25));
      await until(q, 'page 25', () => window.A.R.current().page === 25);
      await painted(q, 25);
      await q.evaluate(() => window.A.R.setMarks('all', true));
      await T(400);
      assert(clean === 0 && (await btn(q, 25, 'nx')), 'clean page: ' + clean + ', after: ' + JSON.stringify(await btns(q)));
      return `hl ${hl[1]}, note ${pin[1]}, pen ${hasInk ? ink[1] : 'n/a'}, clean ${clean}`;
    }, ['paged']);

    await step('English book: previous top left, next bottom right', async () => {
      await openBook(q, ctx.en, 4);
      await q.evaluate(() => window.A.R._way('paged'));
      await T(900);
      await painted(q, 4);
      const pv = await btn(q, 4, 'pv'), nx = await btn(q, 4, 'nx');
      assert(pv && nx, 'both: ' + JSON.stringify(await btns(q)));
      assert(pv.py < pv.ph * 0.3 && pv.px + pv.w / 2 < pv.pw / 2, 'previous not top left: ' + JSON.stringify(pv));
      assert(nx.py > nx.ph * 0.7 && nx.px + nx.w / 2 > nx.pw / 2, 'next not bottom right: ' + JSON.stringify(nx));
      await clearOfAll(q, 4);
      await q.locator('.pg[data-p="4"] .pg-turn.nx').tap();
      await until(q, 'page 5', () => window.A.R.current().page === 5);
      return 'tap → 5';
    }, ['en']);

    await step('«صفحتين»: next on the later page\'s outer bottom corner, previous on the earlier page\'s outer top; a tap turns two', async () => {
      // read on from p. 10 («كمّل من هنا»): my place is p. 5 from the steps before, and opening a page more than 2
      // past it is a look ahead (round 59), whose «بتتصفّح» bar sits over the later page's bottom corner
      await openBook(q, ctx.ar, 10, { read: true });
      await q.evaluate(() => window.A.R._way('spread'));
      await T(1200);
      await q.evaluate(() => window.A.R._zoom(window.A.R._fitZ()));
      await T(1000);
      const s = await q.evaluate(() => window.A.R._spread());
      assert(s.on && s.pages.length === 2, 'spread: ' + JSON.stringify(s));
      const [a, b] = s.pages;
      await painted(q, a);
      await painted(q, b);
      const all = (await btns(q)).filter((x) => s.pages.includes(x.p)); // the spreads before and after are drawn too
      const pv = all.find((x) => x.p === a && x.k === 'pv'), nx = all.find((x) => x.p === b && x.k === 'nx');
      assert(pv && nx && all.length === 2, 'buttons: ' + JSON.stringify({ pages: s.pages, all }));
      // Arabic: the earlier page is on the right, so its outer top corner is top right; the later one bottom left
      assert(pv.x > nx.x && pv.y < nx.y, 'outer corners: ' + JSON.stringify({ pv, nx }));
      await shot(q, 'land-spread-night');
      await q.locator(`.pg[data-p="${b}"] .pg-turn.nx`).tap();
      await until(q, 'next spread', (b) => window.A.R._spread().pages[0] > b, b);
      const s2 = await q.evaluate(() => window.A.R._spread().pages);
      // looking around (2+ spreads on): the «بتتصفّح» bar shows and never covers «الجاية» (it sat on its outer foot)
      for (let i = 0; i < 3 && !(await q.evaluate(() => window.A.R._state().browsing)); i++) {
        const p0 = await q.evaluate(() => window.A.R._spread().pages);
        await q.locator(`.pg[data-p="${p0[1]}"] .pg-turn.nx`).tap();
        await until(q, 'next spread', (p) => window.A.R._spread().pages[0] > p, p0[1]);
        await T(700);
      }
      assert(await q.evaluate(() => window.A.R._state().browsing), 'not looking around after three spreads');
      await T(800); // the bar's slide-in
      const s3 = await q.evaluate(() => window.A.R._spread().pages);
      const hit = await q.evaluate((p) => {
        const bar = document.querySelector('#rd-browse'), b = document.querySelector(`.pg[data-p="${p}"] .pg-turn.nx`);
        if (!bar || bar.hidden || !b) return { bar: !!bar && !bar.hidden, b: !!b };
        const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
        const top = document.elementFromPoint(x, y), br = bar.getBoundingClientRect();
        return { ok: !!top && !!top.closest('.pg-turn.nx'), on: top && top.className, bar: [Math.round(br.left), Math.round(br.top), Math.round(br.right), Math.round(br.bottom)], btn: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] };
      }, s3[1]);
      assert(hit.ok, '«الجاية» under the «بتتصفّح» bar: ' + JSON.stringify(hit));
      await shot(q, 'land-spread-browsing');
      await q.locator(`.pg[data-p="${s3[1]}"] .pg-turn.nx`).tap();
      await until(q, 'next spread while looking around', (p) => window.A.R._spread().pages[0] > p, s3[1]);
      await q.evaluate(() => { const b = document.querySelector('#reader [data-act="browse-back"]'); if (b && b.offsetParent) b.click(); });
      await T(600);
      return `${s.pages} → ${s2}; looking around at ${s3}, bar ${JSON.stringify(hit.bar)} clear of ${JSON.stringify(hit.btn)}`;
    }, ['ar']);

    await step('«تمرير»: next at a page\'s foot goes to the next page\'s top, previous to the page before', async () => {
      await q.evaluate(() => window.A.R._way('scroll'));
      await T(1200);
      await q.evaluate(() => window.A.R.goTo(12));
      await T(900);
      await painted(q, 12);
      await bringTo(q, 12, 'nx');
      assert(await btn(q, 12, 'nx'), 'next on 12: ' + JSON.stringify(await btns(q)));
      await q.locator('.pg[data-p="12"] .pg-turn.nx').tap();
      await until(q, 'page 13', () => window.A.R.current().page === 13);
      await painted(q, 13);
      const pv = await btn(q, 13, 'pv');
      assert(pv && pv.y < 200, 'previous at the top of 13: ' + JSON.stringify(pv));
      await q.locator('.pg[data-p="13"] .pg-turn.pv').tap();
      await until(q, 'page 12', () => window.A.R.current().page === 12);
      return '12 → 13 → 12';
    }, ['ar']);

    await step('Phone upright (390×844): the buttons on the page in «تمرير» and «صفحة صفحة»', async () => {
      await q.setViewportSize({ width: 390, height: 844 });
      await T(1200);
      await q.evaluate(() => window.A.R.goTo(7));
      await T(900);
      await painted(q, 7);
      await bringTo(q, 7, 'pv');
      assert(await btn(q, 7, 'pv'), 'upright scroll: ' + JSON.stringify(await btns(q)));
      const c7 = await clearOfAll(q, 7);
      // a normal page: the circle stays in its column's corner, its touch area close to 44px (scrolling cuts it at
      // the page's band)
      const k7 = await fitOf(q, 7, 'pv');
      assert(k7.inCol && k7.t >= 38, 'upright scroll, previous: ' + JSON.stringify(k7) + ' ' + c7);
      await shot(q, 'up-scroll-night');
      await q.evaluate(() => window.A.R._way('paged'));
      await T(1500);
      await painted(q, await cur(q));
      const c = await cur(q);
      const pv = await btn(q, c, 'pv'), nx = await btn(q, c, 'nx');
      assert(pv && nx, 'upright paged: ' + JSON.stringify(await btns(q)));
      // cut to the words, they sit in the paper's margin: on the screen once the bars are away (reading)
      await q.evaluate(() => window.A.R._theme('day'));
      // «كمّل من هنا»: the looking-around card off the foot of the page for the picture
      await q.evaluate(() => { const b = document.querySelector('#reader [data-act="browse-here"]'); if (b && b.offsetParent) b.click(); });
      await T(600);
      await setBars(q, true);
      const b2 = (await btns(q)).filter((b) => b.p === c);
      assert(b2.length === 2 && b2.every((b) => b.y >= 0 && b.y + b.h <= 844), 'off the screen: ' + JSON.stringify(b2));
      await clearOfAll(q, c);
      await shot(q, 'up-paged-day');
      await setBars(q, false);
      await q.setViewportSize({ width: 844, height: 390 });
      await T(1000);
      return `page ${c}: ${pv.w}px`;
    }, ['ar']);

    // A page cut tight (a scan, a cheap print): the words 2.5 mm from the top and the foot and 7 mm from the sides,
    // a heading mark by its first line and a reaction by its last, beside the corners the buttons go to
    const tight = async (pg, what, want = ['hdm', 'rx-m']) => {
      await painted(q, pg);
      if (want.length) await until(q, 'the marks on page ' + pg, (pg) => !!document.querySelector(`.pg[data-p="${pg}"] .hdm`) && !!document.querySelector(`.pg[data-p="${pg}"] .rx-m`), pg);
      await T(400); // placed again a frame after the overlay (tbQueue)
      const got = [];
      for (const k of ['pv', 'nx']) {
        if (!(await btn(q, pg, k))) continue;
        await bringTo(q, pg, k);
        got.push(await clearOfAll(q, pg, want));
      }
      assert(got.length, what + ': no buttons on page ' + pg + ': ' + JSON.stringify(await btns(q)));
      return got[got.length - 1];
    };
    await step('A tightly cut page, sideways «صفحة صفحة»: both buttons on, neither circle nor touch area on a line, the heading or the reaction', async () => {
      const PDF = path.join(os.tmpdir(), 'naqra-tight-turn.pdf');
      await Tight.make(browser, PDF);
      ctx.tight = await addBook(q, PDF, 'ar');
      await openBook(q, ctx.tight, 3);
      await q.evaluate(() => window.A.R._way('paged'));
      await T(900);
      await painted(q, 3);
      // a heading on the first line and a reaction on the last, on pages 2–5
      await q.evaluate(async (b) => {
        const { D, R, S } = window.A;
        const at = new Date().toISOString();
        for (let p = 2; p <= 5; p++) {
          const ls = ((await R._lines(p)) || []).filter((l) => l.b > l.t).sort((u, v) => u.t - v.t);
          if (!ls.length) continue;
          const mid = (l) => (l.t + l.b) / 2;
          await D.set(`heads/tb-h${p}`, { b, page: p, y: mid(ls[0]), l: 2, t: 'باب الرحلة', by: S.me, at });
          await D.set(`reacts/tb-r${p}`, { b, page: p, y: Math.round(mid(ls[ls.length - 1]) * 40) / 40, e: '❤️', by: S.me, at });
        }
      }, ctx.tight);
      const n = await q.evaluate(async () => ((await window.A.R._lines(3)) || []).length);
      assert(n >= 20, 'the tight page has lines: ' + n);
      const pv = await btn(q, 3, 'pv'), nx = await btn(q, 3, 'nx');
      assert(pv && nx, 'both buttons on: ' + JSON.stringify(await btns(q)));
      const r = await tight(3, 'sideways paged');
      await shot(q, 'tight-land-paged');
      await setBars(q, true);
      await q.locator('.pg[data-p="3"] .pg-turn.nx').tap();
      await until(q, 'page 4', () => window.A.R.current().page === 4);
      ctx.tightOn = 1;
      return r + '; a tap → 4';
    }, ['ar']);

    await step('The tight page upright (390×844) in «صفحة صفحة» and «تمرير», and sideways in «صفحتين»', async () => {
      const out = [];
      await q.setViewportSize({ width: 390, height: 844 });
      await T(1200);
      await q.evaluate(() => window.A.R.goTo(4));
      await T(900);
      out.push(await tight(4, 'upright paged'));
      await setBars(q, true);
      await shot(q, 'tight-up-paged');
      await setBars(q, false);
      await q.evaluate(() => window.A.R._way('scroll'));
      await T(1200);
      await q.evaluate(() => window.A.R.goTo(3));
      await T(900);
      out.push(await tight(3, 'upright scroll'));
      await shot(q, 'tight-up-scroll');
      await q.setViewportSize({ width: 844, height: 390 });
      await T(1000);
      await q.evaluate(() => window.A.R._way('spread'));
      await T(1200);
      await q.evaluate(() => window.A.R.goTo(4));
      await T(1200);
      const s = await q.evaluate(() => window.A.R._spread());
      assert(s.on && s.pages.length === 2, 'spread: ' + JSON.stringify(s));
      for (const pg of s.pages) out.push(await tight(pg, 'spread'));
      await shot(q, 'tight-land-spread');
      await q.evaluate(() => window.A.R._way('paged'));
      await T(800);
      return out.join(' | ');
    }, ['tightOn']);

    await step('Margins of about 20px (10 mm, sideways «صفحة صفحة»): both circles in their column corner, touch areas close to 44px', async () => {
      const PDF = path.join(os.tmpdir(), 'naqra-mid-turn.pdf');
      await Tight.make(browser, PDF, { v: 10, h: 10 });
      ctx.mid = await addBook(q, PDF, 'ar');
      await openBook(q, ctx.mid, 3);
      await q.evaluate(() => window.A.R._way('paged'));
      await T(900);
      const r = await tight(3, 'sideways paged', []);
      const m = await q.evaluate(async () => {
        const ls = ((await window.A.R._lines(3)) || []).filter((l) => l.b > l.t);
        const P = document.querySelector('.pg[data-p="3"]').getBoundingClientRect();
        return Math.round(Math.min(...ls.map((l) => l.t)) * P.height);
      });
      assert(m >= 14 && m <= 30, 'the top margin is about 20px: ' + m);
      const out = [];
      for (const k of ['pv', 'nx']) {
        const f = await fitOf(q, 3, k);
        assert(f.inCol && f.t >= 40, k + ': ' + JSON.stringify(f));
        out.push(`${k} ${f.s}/${f.t}px`);
      }
      await shot(q, 'mid-land-paged');
      return `top margin ${m}px: ${out.join(', ')}; ${r}`;
    }, ['ar']);

    await step('No margin at all (0.5 mm): no spot on the paper, so the buttons go beside it, never on a line (sideways and upright page by page, scrolling, «صفحتين»)', async () => {
      const PDF = path.join(os.tmpdir(), 'naqra-bare-turn.pdf');
      await Tight.make(browser, PDF, { v: 0.5, h: 0.5 });
      ctx.bare = await addBook(q, PDF, 'ar');
      const out = [];
      await openBook(q, ctx.bare, 3);
      await q.evaluate(() => window.A.R._way('paged'));
      await T(900);
      out.push('land ' + (await tight(3, 'sideways paged', [])));
      await shot(q, 'bare-land-paged');
      await q.setViewportSize({ width: 390, height: 844 });
      await T(1200);
      await q.evaluate(() => window.A.R.goTo(4));
      await T(900);
      out.push('up ' + (await tight(4, 'upright paged', [])));
      await setBars(q, true);
      await shot(q, 'bare-up-paged');
      await setBars(q, false);
      await q.evaluate(() => window.A.R._way('scroll'));
      await T(1200);
      await q.evaluate(() => window.A.R.goTo(3));
      await T(1500);
      out.push('scroll ' + (await tight(3, 'upright scroll', [])));
      await shot(q, 'bare-up-scroll');
      await q.setViewportSize({ width: 844, height: 390 });
      await T(1000);
      await q.evaluate(() => window.A.R._way('spread'));
      await T(1200);
      await q.evaluate(() => window.A.R.goTo(4));
      await T(1200);
      const s = await q.evaluate(() => window.A.R._spread());
      for (const pg of s.pages) out.push('spread ' + (await tight(pg, 'spread', [])));
      await shot(q, 'bare-land-spread');
      await q.evaluate(() => window.A.R._way('paged'));
      await T(800);
      return out.join(' | ');
    }, ['ar']);

    await step('Settings «زراير التقليب» off: none on the pages; kept after a reload; on again', async () => {
      await q.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
      await T(400);
      await q.evaluate(() => window.A.V.go('settings', { g: 'reader' }));
      await q.waitForSelector('#set-rdturn', { state: 'attached', timeout: 10000 });
      assert(await q.isChecked('#set-rdturn'), 'not on by default in Settings');
      const row = await q.evaluate(() => document.querySelector('#set-rdturn').closest('.set-row').textContent.trim().replace(/\s+/g, ' '));
      await q.evaluate(() => document.querySelector('#set-rdturn').click());
      await T(300);
      assert((await q.evaluate(() => window.A.U.store.get('rdTurnBtns', 'unset'))) === false, 'not kept as false');
      await openBook(q, ctx.ar, 8);
      await q.evaluate(() => window.A.R._way('paged'));
      await T(900);
      assert((await btns(q)).length === 0, 'still showing: ' + JSON.stringify(await btns(q)));
      await q.evaluate(() => window.A.R.close(true));
      await q.reload({ waitUntil: 'load' });
      await q.waitForSelector('.shell #screen', { timeout: 20000 });
      await q.evaluate(() => window.A.V.go('settings', { g: 'reader' }));
      await q.waitForSelector('#set-rdturn', { state: 'attached', timeout: 10000 });
      assert(!(await q.isChecked('#set-rdturn')), 'not remembered after a reload');
      await q.evaluate(() => document.querySelector('#set-rdturn').click());
      await T(300);
      assert((await q.evaluate(() => window.A.U.store.get('rdTurnBtns'))) === true, 'not on again');
      await openBook(q, ctx.ar, 8);
      await painted(q, 8);
      assert((await btns(q)).length > 0, 'back after on');
      return row;
    }, ['ar']);

    await step('Laptop (1280×800, mouse): the arrows beside a whole page; zoomed in, the page buttons (light)', async () => {
      const u = await H.newUser(browser, env, EMAIL, { viewport: { width: 1280, height: 800 } });
      lap = u.page;
      await lap.waitForSelector('.shell #screen', { timeout: 20000 });
      await lap.evaluate(() => { window.A.Goals && (window.A.Goals.off = true); window.A.U.store.set('rdSizeHint', true); window.A.U.store.set('rdFocusAsk', false); });
      await until(lap, 'the book', (b) => !!window.A.D.book(b), ctx.ar);
      await openBook(lap, ctx.ar, 9);
      await lap.evaluate(() => window.A.R._way('paged'));
      await T(1200);
      await painted(lap, 9);
      const arrows = await lap.evaluate(() => [...document.querySelectorAll('#reader .rd-turn')].filter((b) => !b.hidden).length);
      assert(arrows === 2 && (await btns(lap)).length === 0, 'whole page: ' + JSON.stringify({ arrows, b: await btns(lap) }));
      await shot(lap, 'laptop-whole-arrows-light');
      await lap.evaluate(() => window.A.R._zoom(window.A.R._fitZ() * 1.8));
      await T(1200);
      await painted(lap, await cur(lap));
      const arrows2 = await lap.evaluate(() => [...document.querySelectorAll('#reader .rd-turn')].filter((b) => !b.hidden).length);
      const c = await cur(lap);
      await bringTo(lap, c, 'nx');
      const nx = await btn(lap, c, 'nx');
      assert(arrows2 === 0 && nx, 'zoomed: ' + JSON.stringify({ arrows2, b: await btns(lap) }));
      await shot(lap, 'laptop-zoomed-light');
      await lap.locator(`.pg[data-p="${c}"] .pg-turn.nx`).click();
      await until(lap, 'next page', (c) => window.A.R.current().page === c + 1, c);
      await lap.evaluate(() => window.A.R._theme('night'));
      await lap.evaluate(() => { window.A.U.store.set('theme', 'dark'); document.documentElement.dataset.theme = 'dark'; });
      await T(500);
      await bringTo(lap, c + 1, 'pv');
      await shot(lap, 'laptop-zoomed-night');
      return `zoomed: ${nx.w}px, click → ${c + 1}`;
    }, ['ar']);

    for (const pg of [q, lap].filter(Boolean)) {
      const errs = (pg.__errors || []).filter((e) => !/favicon|ERR_ABORTED|404/.test(e));
      await step('No page errors', async () => assert(!errs.length, errs.slice(0, 5).join('\n')));
    }
  } catch (e) {
    console.log('ERROR', e);
    results.push({ name: 'run', status: 'FAIL' });
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const f = results.filter((r) => r.status === 'FAIL').length, s = results.filter((r) => r.status === 'SKIP').length;
  console.log(`==== ${results.length - f - s} passed, ${f} failed, ${s} skipped`);
  process.exit(f ? 1 : 0);
})();
