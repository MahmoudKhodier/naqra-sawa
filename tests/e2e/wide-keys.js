#!/usr/bin/env node
/*
 * The reader with a mouse and a keyboard (laptop, 1440×900, a fine pointer) against the fake Supabase:
 * the right-click card on a line and each of its actions, a mouse drag that highlights with no tool on, the
 * page-by-page arrows in an Arabic and an English book, the keys by their place (e.code, so an Arabic layout
 * works), «?» / «؟», Space on a focused button, no slider on a laptop (an arrow is one page), keys inside the notes panel.
 * And a phone (touch): a finger drag still scrolls.
 *
 *   node tests/e2e/wide-keys.js        # PASS/FAIL per step, exit 1 on any FAIL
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
const cur = (p) => p.evaluate(() => window.A.R.current() && window.A.R.current().page);
const sheets = (p) => p.evaluate(() => window.A.V.sheets.length);
async function closeSheets(p) {
  for (let i = 0; i < 3 && (await sheets(p)); i++) await p.keyboard.press('Escape').then(() => T(300));
}
async function addBook(p, file, lang) {
  await p.evaluate(() => window.A.V.go('books'));
  await T(600);
  await p.locator('[data-act="add-book"]:visible').first().click();
  await p.setInputFiles('#ab-file', path.join(H.FIXTURES, file));
  await p.waitForSelector('#ab-form', { timeout: 30000 });
  await p.click(`#ab-form .bk-lang .sp:has(input[value="${lang}"])`);
  await p.click('#ab-form button.btn.big');
  await p.waitForSelector('#pl-form', { timeout: 30000 });
  await p.click('#pl-form .row-btns.end > .btn:last-child');
  await T(800);
  await closeSheets(p);
}
async function openBook(p, id, page) {
  await closeSheets(p);
  await p.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
  await T(300);
  await p.evaluate(([b, pg]) => window.A.R.open(b, { page: pg }), [id, page]);
  await until(p, 'page painted', (pg) => window.A.R.isOpen() && !!document.querySelector(`.pg[data-p="${pg}"] canvas`), page, 30000);
  await T(900);
}
/** A line of words on the page now showing (screen coords): its middle, its two ends. */
async function lineOn(p, which = 0.4) {
  return p.evaluate(async (which) => {
    const R = window.A.R;
    const pg = R.current().page;
    const lines = (await R._lines(pg)) || [];
    const el = document.querySelector(`.pg[data-p="${pg}"]`);
    const r = el.getBoundingClientRect();
    const top = document.querySelector('#reader .rd-top').getBoundingClientRect().bottom;
    const bot = document.querySelector('#reader .rd-bot').getBoundingClientRect().top;
    const vis = lines.filter((l) => l.x1 - l.x0 > 0.3 && r.top + l.t * r.height > top + 10 && r.top + l.b * r.height < bot - 10);
    const l = vis[Math.min(vis.length - 1, Math.floor(vis.length * which))];
    if (!l) return null;
    const y = r.top + ((l.t + l.b) / 2) * r.height;
    return { p: pg, y, x0: r.left + l.x0 * r.width, x1: r.left + l.x1 * r.width, xm: r.left + ((l.x0 + l.x1) / 2) * r.width, fy: (l.t + l.b) / 2, h: l.b - l.t, page: r };
  }, which);
}
async function rightClick(p, x, y) {
  await p.mouse.move(x, y);
  await p.mouse.click(x, y, { button: 'right' });
  await p.waitForSelector('#rx-bar.ctx', { timeout: 5000 });
  await T(250);
}
const key = (p, k, code, extra = {}) =>
  p.evaluate(([k, code, extra]) => {
    const t = document.activeElement && document.activeElement !== document.body ? document.activeElement : document;
    const ev = new KeyboardEvent('keydown', Object.assign({ key: k, code, bubbles: true, cancelable: true }, extra));
    t.dispatchEvent(ev);
    return ev.defaultPrevented;
  }, [k, code, extra]);

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let p;
  try {
    await step('Laptop (1440×900, mouse): sign in, a circle, an Arabic and an English book', async () => {
      const u = await H.newUser(browser, env, 'mouse@test.local', { viewport: { width: 1440, height: 900 } });
      p = u.page;
      await p.fill('#cn-name', 'حلقة الماوس');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'قارئ');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await addBook(p, 'outline-120.pdf', 'ar');
      await addBook(p, 'english-12.pdf', 'en');
      const bs = await p.evaluate(() => [...window.A.S.books.values()].map((b) => ({ id: b.id, lang: b.lang, pages: b.pages })));
      ctx.ar = (bs.find((b) => b.lang === 'ar') || {}).id;
      ctx.en = (bs.find((b) => b.lang === 'en') || {}).id;
      const fine = await p.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches);
      assert(ctx.ar && ctx.en, 'books: ' + JSON.stringify(bs));
      assert(fine, 'this browser has no fine pointer');
      ctx.p = p;
      return JSON.stringify(bs);
    });

    await step('Right-click on a line: the card at the pointer (reactions + 5 rows)', async () => {
      await openBook(p, ctx.ar, 9);
      const l = await lineOn(p);
      assert(l, 'no line of words on the page');
      ctx.line = l;
      await rightClick(p, l.xm, l.y);
      const c = await p.evaluate(() => {
        const el = document.querySelector('#rx-bar.ctx');
        const r = el.getBoundingClientRect();
        const ys = new Set([...el.querySelectorAll('.rx-i')].map((b) => b.offsetTop)); // laid out (they are still popping in)
        return { rx: el.querySelectorAll('.rx-i').length, ry: ys.size, w: el.offsetWidth, rows: [...el.querySelectorAll('.ctx-menu .mi')].map((b) => b.dataset.do + ':' + b.textContent.trim()), r: [r.left, r.top, r.right, r.bottom] };
      });
      await H.shot(p, 'wk01-context-card');
      assert(c.rx === 10 && c.ry === 2, `reactions in the card: ${c.rx} in ${c.ry} rows`); // two rows of five, as on a phone
      assert(c.w <= 260, 'card width ' + c.w);
      // pic-line: «ضيف صورة هنا» beside «ملاحظة هنا»
      assert(c.rows.length === 5 && c.rows[0].startsWith('hl:') && c.rows[1].startsWith('note:') && c.rows[2].startsWith('pic:') && c.rows[4].startsWith('mark:'), 'rows: ' + c.rows.join(' | '));
      assert(c.r[0] >= 0 && c.r[2] <= 1440 && c.r[1] >= 0 && c.r[3] <= 900, 'card off the screen: ' + c.r);
      assert(Math.abs(c.r[1] - l.y) < 20 || Math.abs(c.r[3] - l.y) < 20, `card not at the pointer: ${c.r} vs y ${Math.round(l.y)}`);
      await p.keyboard.press('Escape');
      await T(300);
      assert(!(await p.$('#rx-bar')), 'Esc left the card open');
      ctx.card = true;
      return c.rows.join(' | ');
    }, ['ar']);

    await step('The card: a reaction is saved on that line', async () => {
      const l = ctx.line;
      await rightClick(p, l.xm, l.y);
      // the mouse over one names it in the one label pill above the card
      await T(300);
      await p.hover('#rx-bar.ctx .rx-i[data-e="🤔"]');
      await until(p, 'label pill', () => (document.querySelector('#rx-bar.capon .rx-cap') || {}).textContent === 'خلّاني أفكّر', null, 3000);
      await H.shot(p, 'wk01b-context-hover');
      await p.click('#rx-bar.ctx .rx-i[data-e="❤️"]');
      await until(p, 'reaction saved', (pg) => [...window.A.S.reacts.values()].some((r) => r.by === window.A.S.me && r.page === pg && r.e === '❤️'), l.p);
      await until(p, 'card closed', () => !document.querySelector('#rx-bar'), null, 3000);
      await T(600);
    }, ['card']);

    await step('The card: «ظلّل السطر ده» opens the compose sheet with that line snapped', async () => {
      const l = ctx.line;
      await rightClick(p, l.xm, l.y);
      await p.click('#rx-bar.ctx [data-do="hl"]');
      await p.waitForSelector('.sheet-wrap #nk-kinds', { timeout: 6000 });
      const d = await p.evaluate(() => {
        const el = document.querySelector('.hl-draft.snap');
        return { crop: !!document.querySelector('.sheet-wrap .crop-prev img'), h: el ? parseFloat(el.style.height) / 100 : 0, top: el ? parseFloat(el.style.top) / 100 : 0 };
      });
      await H.shot(p, 'wk02-line-highlight');
      assert(d.crop, 'no picture of the line in the sheet');
      assert(d.h > 0 && d.h < l.h * 1.6 + 0.004, `the highlight is not one line: h ${d.h} vs line ${l.h}`);
      assert(Math.abs(d.top + d.h / 2 - l.fy) < 0.01, 'the highlight is on another line');
      await closeSheets(p);
      assert(!(await p.$('.hl-draft')), 'the draft stayed after closing');
    }, ['card']);

    await step('The card: «ملاحظة هنا» opens the note sheet at the pointer', async () => {
      const l = ctx.line;
      await rightClick(p, l.xm, l.y);
      await p.click('#rx-bar.ctx [data-do="note"]');
      await p.waitForSelector('.sheet-wrap #nk-kinds', { timeout: 6000 });
      assert(await p.$('.sheet-wrap .pin-prev'), 'not a pinned-note sheet');
      await closeSheets(p);
    }, ['card']);

    await step('The card: «وقفت هنا» puts the place line there; again takes it off', async () => {
      const l = ctx.line;
      await rightClick(p, l.xm, l.y);
      await p.click('#rx-bar.ctx [data-do="place"]');
      await until(p, 'place saved', (pg) => { const s = window.A.R._state(); return s.place && s.place.manual && s.place.p === pg; }, l.p);
      const pl = await p.evaluate(() => window.A.R._state().place);
      assert(Math.abs(pl.y - l.fy) < 0.02, `place at ${pl.y}, line at ${l.fy}`);
      await T(400);
      await rightClick(p, l.xm, l.y);
      const label = await p.textContent('#rx-bar.ctx [data-do="place"]');
      await p.click('#rx-bar.ctx [data-do="place"]');
      await until(p, 'place removed', () => !window.A.R._state().place || !window.A.R._state().place.manual);
      return 'second time: ' + label.trim();
    }, ['card']);

    await step('The card: «علّم الصفحة» bookmarks the right-clicked page', async () => {
      const l = ctx.line;
      await rightClick(p, l.xm, l.y);
      await p.click('#rx-bar.ctx [data-do="mark"]');
      await until(p, 'bookmark saved', ([b, pg]) => !!((window.A.S.priv.marks || {})[b] || {})[pg], [ctx.ar, l.p]);
      await T(300);
      await rightClick(p, l.xm, l.y);
      const label = (await p.textContent('#rx-bar.ctx [data-do="mark"]')).trim();
      await p.click('#rx-bar.ctx [data-do="mark"]');
      await until(p, 'bookmark removed', ([b, pg]) => !((window.A.S.priv.marks || {})[b] || {})[pg], [ctx.ar, l.p]);
      return 'second time: ' + label;
    }, ['card']);

    await step('Right-click in a text box keeps the browser menu; on a blank desk it does nothing of ours', async () => {
      const prevented = await p.evaluate(() => {
        const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 });
        document.querySelector('#rd-pgin').dispatchEvent(ev);
        return ev.defaultPrevented;
      });
      assert(!prevented, 'the page box lost its menu');
      await p.mouse.click(30, 450, { button: 'right' }); // beside the page
      await T(300);
      assert(!(await p.$('#rx-bar')), 'a card opened off the page');
    }, ['card']);

    await step('Mouse drag along a line (no tool on): the highlight sheet; a drag on the margin: nothing', async () => {
      await closeSheets(p);
      const l = await lineOn(p, 0.6);
      const mode0 = await p.$eval('#reader .rd', (e) => e.dataset.mode);
      assert(mode0 === 'none', 'a tool is on: ' + mode0);
      // a drag in the white margin beside the words
      const mx = Math.min(l.page.left, l.page.right) + 6;
      await p.mouse.move(mx, l.y);
      await p.mouse.down();
      for (let i = 1; i <= 6; i++) await p.mouse.move(mx, l.y + i * 4);
      await p.mouse.up();
      await T(500);
      assert(!(await sheets(p)), 'a drag beside the words made a highlight');
      await T(400);
      const ui0 = await p.$eval('#reader .rd', (e) => e.classList.contains('ui-off'));
      // along the words: from the line's start to its middle (the start is on the right in an Arabic book)
      const a = l.x1 - 4, b = l.xm;
      await p.mouse.move(a, l.y);
      await p.mouse.down();
      for (let i = 1; i <= 10; i++) {
        await p.mouse.move(a + ((b - a) * i) / 10, l.y + 1);
        await T(16);
      }
      const live = await p.evaluate(() => !!document.querySelector('.hl-draft'));
      await p.mouse.up();
      await p.waitForSelector('.sheet-wrap #nk-kinds', { timeout: 6000 });
      await H.shot(p, 'wk03-mouse-drag');
      assert(live, 'no highlight drawn while dragging');
      assert(await p.$('.sheet-wrap .crop-prev img'), 'not a highlight sheet');
      const ui = await p.$eval('#reader .rd', (e) => e.classList.contains('ui-off'));
      await closeSheets(p);
      assert(ui === ui0, 'the click after the drag hid or showed the bars');
    }, ['ar']);

    await step('Page by page: two round arrows beside the page, the next one on the left (Arabic book)', async () => {
      await closeSheets(p);
      await p.evaluate(() => window.A.R._paged(true));
      await T(1500);
      const g = await p.evaluate(() => {
        const pg = document.querySelector(`.pg[data-p="${window.A.R.current().page}"]`).getBoundingClientRect();
        const bs = [...document.querySelectorAll('#reader .rd-turn')].map((b) => ({ cls: b.className, hidden: b.hidden, d: b.dataset.d, r: b.getBoundingClientRect().toJSON(), label: b.getAttribute('aria-label') }));
        return { pg: pg.toJSON(), bs };
      });
      await H.shot(p, 'wk04-arrows-ar');
      const L = g.bs.find((b) => / tl/.test(b.cls)), R = g.bs.find((b) => / tr/.test(b.cls));
      assert(L && R && !L.hidden && !R.hidden, 'arrows hidden: ' + JSON.stringify(g.bs));
      assert(L.d === '1' && R.d === '-1', `directions: left ${L.d}, right ${R.d}`);
      assert(Math.round(L.r.width) === 44 && Math.round(L.r.height) === 44, 'not 44px: ' + L.r.width);
      assert(L.r.right <= g.pg.left && R.r.left >= g.pg.right, `not beside the page: ${L.r.right} / ${g.pg.left}–${g.pg.right} / ${R.r.left}`);
      const c0 = await cur(p);
      await p.click('#reader .rd-turn.tl');
      await until(p, 'next page', (c) => window.A.R.current().page === c + 1, c0);
      await T(400);
      await p.click('#reader .rd-turn.tr');
      await until(p, 'back', (c) => window.A.R.current().page === c, c0);
      ctx.paged = true;
      return `${L.label} / ${R.label}`;
    }, ['ar']);

    await step('Page by page, English book: the next arrow is on the right', async () => {
      await openBook(p, ctx.en, 3);
      await p.evaluate(() => window.A.R._paged(true));
      await T(1200);
      const d = await p.evaluate(() => [...document.querySelectorAll('#reader .rd-turn')].map((b) => b.className.split(' ').pop() + ':' + b.dataset.d + (b.hidden ? ':hidden' : '')));
      assert(d.join() === 'tl:-1,tr:1', 'arrows: ' + d.join());
      const c0 = await cur(p);
      await p.click('#reader .rd-turn.tr');
      await until(p, 'next page', (c) => window.A.R.current().page === c + 1, c0);
      // the keyboard too: → next, ← back in an English book
      await p.focus('#rd-scroll');
      await T(400);
      await key(p, 'ArrowLeft', 'ArrowLeft');
      await until(p, 'back with ←', (c) => window.A.R.current().page === c, c0);
      await H.shot(p, 'wk05-arrows-en');
      await p.evaluate(() => window.A.R._paged(false));
      return d.join();
    }, ['en']);

    await step('Keys by their place: an Arabic layout (key «ا», code KeyH) turns on «ظلّل»; N, B, M, F, G, 0', async () => {
      await openBook(p, ctx.ar, 20);
      const out = [];
      await key(p, 'ا', 'KeyH');
      assert((await p.$eval('#reader .rd', (e) => e.dataset.mode)) === 'hl', 'KeyH (Arabic «ا») did not turn on highlight');
      await key(p, 'Escape', 'Escape');
      await key(p, 'ى', 'KeyN');
      assert((await p.$eval('#reader .rd', (e) => e.dataset.mode)) === 'pin', 'KeyN (Arabic «ى») did not turn on note');
      await key(p, 'Escape', 'Escape');
      out.push('H N');
      const pg = await cur(p);
      await key(p, 'لا', 'KeyB');
      await until(p, 'bookmark by B', ([b, pg]) => !!((window.A.S.priv.marks || {})[b] || {})[pg], [ctx.ar, pg]);
      await key(p, 'لا', 'KeyB');
      await until(p, 'bookmark off by B', ([b, pg]) => !((window.A.S.priv.marks || {})[b] || {})[pg], [ctx.ar, pg]);
      out.push('B');
      await key(p, 'ة', 'KeyM');
      await until(p, 'notes panel by M', () => { const el = document.querySelector('#rd-panel'); return el && !el.hidden && !!el.querySelector('[data-tab="notes"].on'); });
      await key(p, 'ة', 'KeyM');
      await until(p, 'panel closed by M', () => document.querySelector('#rd-panel').hidden);
      out.push('M');
      await key(p, 'ب', 'KeyF');
      assert(await p.$('#reader .rd.ui-off'), 'F did not hide the bars');
      await key(p, 'ب', 'KeyF');
      assert(!(await p.$('#reader .rd.ui-off')), 'F did not bring the bars back');
      out.push('F');
      await key(p, 'ل', 'KeyG');
      assert((await p.evaluate(() => document.activeElement && document.activeElement.id)) === 'rd-pgin', 'G did not focus the page box');
      await p.keyboard.type('30');
      await p.keyboard.press('Enter');
      await until(p, 'page 30', () => window.A.R.current().page === 30);
      out.push('G');
      const z0 = await p.evaluate(() => window.A.R._zoomNow());
      await key(p, '+', 'Equal');
      await key(p, '+', 'Equal');
      await T(500);
      const z1 = await p.evaluate(() => window.A.R._zoomNow());
      await key(p, '0', 'Digit0');
      await T(600);
      const z2 = await p.evaluate(() => window.A.R._zoomNow());
      // the same as the fit button in the top bar
      await key(p, '+', 'Equal');
      await T(400);
      // the fit button (it rests out of sight at a fit); on a laptop the size pill opens a menu with it
      await p.evaluate(() => { document.querySelector('#rd-zoom').click(); const m = document.querySelector('#rd-zm'); if (m && !m.hidden) document.querySelector('#rd-zfit').click(); });
      await T(600);
      const z3 = await p.evaluate(() => window.A.R._zoomNow());
      assert(z1 > z0 * 1.3 && z2 < z1 && Math.abs(z2 - z3) < 0.02, `zoom ${z0} → ${z1} → 0: ${z2} (fit button: ${z3})`);
      out.push('0');
      return out.join(', ');
    }, ['ar']);

    await step('Scrolling: ← / → turn a page in the book\'s direction; Shift+Space goes back', async () => {
      await p.focus('#rd-scroll');
      await T(500);
      const c0 = await cur(p);
      await key(p, 'ArrowLeft', 'ArrowLeft');
      await until(p, '← next page (Arabic book)', (c) => window.A.R.current().page === c + 1, c0, 8000);
      await T(700);
      await key(p, 'ArrowRight', 'ArrowRight');
      await until(p, '→ back', (c) => window.A.R.current().page === c, c0, 8000);
      await p.evaluate(() => window.A.R._paged(true));
      await T(1200);
      const c1 = await cur(p);
      await key(p, ' ', 'Space');
      await until(p, 'Space forward', (c) => window.A.R.current().page === c + 1, c1);
      await key(p, ' ', 'Space', { shiftKey: true });
      await until(p, 'Shift+Space back', (c) => window.A.R.current().page === c, c1);
    }, ['ar']);

    await step('No slider on a laptop (owner, 2026-11-29): one arrow press is still one page', async () => {
      const c0 = await cur(p);
      assert(!(await p.isVisible('#rd-scrub')), 'the slider shows on the laptop');
      await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
      await p.keyboard.press('ArrowLeft');
      await T(900);
      const c1 = await cur(p);
      assert(c1 === c0 + 1, `one press moved ${c1 - c0} pages`);
      await p.keyboard.press('ArrowRight');
      await T(900);
      assert((await cur(p)) === c0, 'back did not return');
    }, ['paged']);

    await step('Space on a focused button presses the button (no page turn)', async () => {
      const c0 = await cur(p);
      await p.focus('#rd-bm');
      await p.keyboard.press('Space');
      await until(p, 'bookmarked by Space on the button', ([b, pg]) => !!((window.A.S.priv.marks || {})[b] || {})[pg], [ctx.ar, c0]);
      await T(600);
      assert((await cur(p)) === c0, 'the page turned too');
      await p.keyboard.press('Space');
      await until(p, 'bookmark off', ([b, pg]) => !((window.A.S.priv.marks || {})[b] || {})[pg], [ctx.ar, c0]);
    }, ['paged']);

    await step('Keys inside the notes panel stay in the panel', async () => {
      await p.evaluate(() => window.A.R._paged(false));
      await T(800);
      const c0 = await cur(p);
      await p.click('#reader [data-act="panel"]');
      await p.waitForSelector('#rd-panel:not([hidden])');
      await p.focus('#rd-panel [data-act="ptab"]');
      const st0 = await p.evaluate(() => document.querySelector('#rd-scroll').scrollTop);
      const prevented = await key(p, 'PageDown', 'PageDown');
      await T(600);
      const st1 = await p.evaluate(() => document.querySelector('#rd-scroll').scrollTop);
      assert(!prevented && st1 === st0 && (await cur(p)) === c0, `the book moved: ${st0} → ${st1}`);
      await p.click('#rd-panel [data-act="panel"]');
      await T(300);
    }, ['ar']);

    await step('«?» and «؟» open «اختصارات الكيبورد»; ⋯ has it too', async () => {
      await p.focus('#rd-scroll');
      await T(400);
      await key(p, '?', 'Slash', { shiftKey: true });
      await p.waitForSelector('.sheet.rd-keys', { timeout: 4000 });
      const n = await p.$$eval('.rd-keys .kb-r', (r) => r.length);
      await H.shot(p, 'wk06-shortcuts');
      await closeSheets(p);
      await key(p, '؟', 'Slash', { shiftKey: true });
      await p.waitForSelector('.sheet.rd-keys', { timeout: 4000 });
      await closeSheets(p);
      await p.click('#reader [data-act="more"]');
      await p.waitForSelector('.rd-more');
      await T(300);
      await p.click('.rd-more .mi:has-text("اختصارات الكيبورد")');
      await p.waitForSelector('.sheet.rd-keys', { timeout: 4000 });
      await closeSheets(p);
      const titles = await p.evaluate(() => [...document.querySelectorAll('#reader [data-tool="hl"], #reader [data-tool="pin"], #rd-bm')].map((b) => b.title));
      assert(titles.every((t) => /\([A-Z]\)$/.test(t)), 'tooltips without keys: ' + titles.join(' | '));
      return `${n} rows; ${titles.join(' | ')}`;
    }, ['ar']);

    // fix round 32 («keys»): Ctrl/⌘ + − 0 and Ctrl+wheel zoom the book only; the wheel keeps the quick tools' bar;
    // a wheel notch turns one page page by page and in «صفحتين»; Esc closes one layer at a time
    const wheelAt = (p, sel, o) =>
      p.evaluate(([sel, o]) => {
        const el = document.querySelector(sel);
        const r = el.getBoundingClientRect();
        const ev = new WheelEvent('wheel', Object.assign({ bubbles: true, cancelable: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }, o));
        el.dispatchEvent(ev);
        return ev.defaultPrevented;
      }, [sel, o]);
    const fitZoom = async (p) => {
      await key(p, '0', 'Digit0'); // the fit (the same as the size pill's, the step above)
      await T(700);
      return p.evaluate(() => window.A.R._zoomNow());
    };

    await step('Ctrl/⌘ with + − 0 zoom the book and hold back the browser\'s zoom; Ctrl+0 goes back to the fit', async () => {
      await openBook(p, ctx.ar, 20);
      await p.focus('#rd-scroll');
      const fz = await fitZoom(p);
      const out = [];
      const pIn = await key(p, '=', 'Equal', { ctrlKey: true });
      await T(400);
      const z1 = await p.evaluate(() => window.A.R._zoomNow());
      const pIn2 = await key(p, '+', 'Equal', { metaKey: true, shiftKey: true });
      await T(400);
      const z2 = await p.evaluate(() => window.A.R._zoomNow());
      const pOut = await key(p, '-', 'Minus', { ctrlKey: true });
      await T(400);
      const z3 = await p.evaluate(() => window.A.R._zoomNow());
      const p0 = await key(p, '0', 'Digit0', { ctrlKey: true });
      await T(600);
      const z4 = await p.evaluate(() => window.A.R._zoomNow());
      out.push(`fit ${fz.toFixed(3)} → ${z1.toFixed(3)} → ${z2.toFixed(3)} → ${z3.toFixed(3)} → Ctrl+0 ${z4.toFixed(3)}`);
      assert(pIn && pIn2 && pOut && p0, `the browser kept a key: ${[pIn, pIn2, pOut, p0]}`);
      assert(z1 > fz * 1.1 && z2 > z1 * 1.1 && z3 < z2 && Math.abs(z4 - fz) < 0.02, out[0]);
      // a real press: the page's own zoom (devicePixelRatio) stays
      const dpr0 = await p.evaluate(() => devicePixelRatio);
      await p.keyboard.press('Control+Equal');
      await T(400);
      const z5 = await p.evaluate(() => window.A.R._zoomNow());
      await p.keyboard.press('Control+Digit0');
      await T(600);
      const dpr1 = await p.evaluate(() => devicePixelRatio);
      assert(z5 > fz * 1.1 && dpr1 === dpr0, `real Ctrl+=: zoom ${z5}, devicePixelRatio ${dpr0} → ${dpr1}`);
      ctx.zfit = fz;
      return out[0];
    }, ['ar']);

    await step('Ctrl+wheel zooms the book over the page and over the bars; a trackpad pinch (small ctrl steps) too, no page turn', async () => {
      const z0 = await p.evaluate(() => window.A.R._zoomNow());
      const onPage = await wheelAt(p, '#rd-scroll', { ctrlKey: true, deltaY: -100 });
      await T(400);
      const z1 = await p.evaluate(() => window.A.R._zoomNow());
      const onBar = await wheelAt(p, '#reader .rd-top', { ctrlKey: true, deltaY: -100 });
      await T(400);
      const z2 = await p.evaluate(() => window.A.R._zoomNow());
      assert(onPage && onBar && z1 > z0 * 1.1 && z2 > z1 * 1.1, `page ${onPage} ${z0} → ${z1}, bar ${onBar} → ${z2}`);
      await fitZoom(p);
      // page by page: a pinch is ctrl+wheel in many small steps; it zooms and never turns the page
      await p.evaluate(() => window.A.R._paged(true));
      await T(1200);
      const c0 = await cur(p), zp = await p.evaluate(() => window.A.R._zoomNow());
      for (let i = 0; i < 24; i++) {
        await wheelAt(p, '#rd-scroll', { ctrlKey: true, deltaY: -4 });
        await T(12);
      }
      await T(700);
      const zq = await p.evaluate(() => window.A.R._zoomNow());
      const c1 = await cur(p);
      for (let i = 0; i < 24; i++) {
        await wheelAt(p, '#rd-scroll', { ctrlKey: true, deltaY: 4 });
        await T(12);
      }
      await T(700);
      const c2 = await cur(p);
      await fitZoom(p);
      await p.evaluate(() => window.A.R._paged(false));
      await T(900);
      assert(zq > zp * 1.15, `the pinch did not zoom: ${zp} → ${zq}`);
      assert(c1 === c0 && c2 === c0, `the pinch turned pages: ${c0} → ${c1} → ${c2}`);
      return `${z0.toFixed(3)} → ${z1.toFixed(3)} → ${z2.toFixed(3)}; pinch ${zp.toFixed(3)} → ${zq.toFixed(3)}`;
    }, ['ar']);

    await step('Scrolling with the quick tools (.rd.wtools): the mouse wheel keeps the top bar', async () => {
      await openBook(p, ctx.ar, 20);
      assert(await p.$('#reader .rd.wtools'), 'no quick tools at 1440px');
      assert(!(await p.$('#reader .rd.ui-off')), 'the bars are hidden at the start');
      const pg = await p.$eval('#rd-scroll', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await p.mouse.move(pg.x, pg.y);
      const t0 = await p.evaluate(() => document.querySelector('#rd-scroll').scrollTop);
      for (let i = 0; i < 8; i++) {
        await p.mouse.wheel(0, 120);
        await T(80);
      }
      await T(900);
      const t1 = await p.evaluate(() => document.querySelector('#rd-scroll').scrollTop);
      const off = !!(await p.$('#reader .rd.ui-off'));
      const qt = await p.isVisible('#rd-qt');
      await H.shot(p, 'wk08-wheel-bars');
      assert(t1 > t0 + 400, `the wheel did not scroll: ${t0} → ${t1}`);
      assert(!off && qt, 'the wheel hid the top bar with the quick tools');
      return `scrolled ${Math.round(t1 - t0)} px, bar kept`;
    }, ['ar']);

    await step('Page by page: one wheel notch turns one page (deltaMode 0 and 1); a trackpad swipe turns one; the bars stay', async () => {
      await p.evaluate(() => window.A.R._paged(true));
      await T(1400);
      const pg = await p.$eval('#rd-scroll', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await p.mouse.move(pg.x, pg.y);
      const seq = [await cur(p)];
      await p.mouse.wheel(0, 100); // a real notch
      await T(500);
      seq.push(await cur(p));
      await p.mouse.wheel(0, 100);
      await T(500);
      seq.push(await cur(p));
      await p.mouse.wheel(0, -100);
      await T(500);
      seq.push(await cur(p));
      await wheelAt(p, '#rd-scroll', { deltaMode: 1, deltaY: 3 }); // a line step (Firefox)
      await T(500);
      seq.push(await cur(p));
      // a trackpad swipe: many small steps, then its glide fading out
      let d = 14;
      for (let i = 0; i < 45; i++) {
        await wheelAt(p, '#rd-scroll', { deltaY: d });
        d = i < 8 ? d + 3 : Math.max(1, d * 0.9);
        await T(14);
      }
      await T(600);
      seq.push(await cur(p));
      const off = !!(await p.$('#reader .rd.ui-off'));
      const s = seq[0];
      const want = [s, s + 1, s + 2, s + 1, s + 2, s + 3];
      assert(seq.join() === want.join(), `pages ${seq.join(' → ')} (wanted ${want.join(' → ')})`);
      assert(!off, 'a wheel turn hid the bars');
      return seq.join(' → ');
    }, ['ar']);

    await step('«صفحتين» both pages whole: a wheel notch turns one spread', async () => {
      await p.evaluate(() => window.A.R._way('spread'));
      await T(1600);
      let s = await p.evaluate(() => window.A.R._spread());
      if (s.rows) {
        // at «كبّر الكلام»: back to both pages whole
        // (the segment may sit in the size pill's menu, out of sight: its click goes through all the same)
        await p.evaluate(() => { const b = document.querySelector('#rd-wfit [data-v="page"]'); if (b) b.click(); });
        await T(1200);
        s = await p.evaluate(() => window.A.R._spread());
      }
      assert(s.on && !s.rows, 'not both pages whole: ' + JSON.stringify({ on: s.on, rows: s.rows, zoom: s.zoom, fitZ: s.fitZ }));
      const pg = await p.$eval('#rd-scroll', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await p.mouse.move(pg.x, pg.y);
      const a = s.slot;
      await p.mouse.wheel(0, 100);
      await T(600);
      const b1 = (await p.evaluate(() => window.A.R._spread())).slot;
      await p.mouse.wheel(0, -100);
      await T(600);
      const b2 = (await p.evaluate(() => window.A.R._spread())).slot;
      await p.evaluate(() => window.A.R._way('scroll'));
      await T(1200);
      assert(b1 === a + 1 && b2 === a, `spreads ${a} → ${b1} → ${b2}`);
      return `slot ${a} → ${b1} → ${b2}`;
    }, ['ar']);

    await step('Esc one layer at a time: pen, then (soon after) the book stays; a later Esc closes it', async () => {
      await openBook(p, ctx.ar, 20);
      await p.focus('#rd-scroll');
      // the panel open on a laptop is a layer of its own: close it first so the pen is the only one
      await p.evaluate(() => { const el = document.querySelector('#rd-panel'); if (el && !el.hidden) document.querySelector('#reader [data-act="panel"]').click(); });
      await T(500);
      await key(p, 'p', 'KeyP');
      await until(p, 'pen on', () => document.querySelector('#reader .rd').dataset.mode === 'ink', null, 5000);
      await T(400);
      await p.keyboard.press('Escape');
      await T(200);
      const m1 = await p.$eval('#reader .rd', (e) => e.dataset.mode);
      await p.keyboard.press('Escape'); // the second of a double press
      await T(400);
      const open1 = await p.evaluate(() => window.A.R.isOpen());
      await T(1100);
      await p.keyboard.press('Escape');
      await T(600);
      const open2 = await p.evaluate(() => window.A.R.isOpen());
      assert(m1 === 'none', 'the first Esc left the pen on: ' + m1);
      assert(open1, 'Esc Esc from the pen closed the book');
      assert(!open2, 'a later Esc did not close the book');
      return 'pen → stays → closed';
    }, ['ar']);

    await step('Esc with the pen\'s card open: card, then pen, then the book stays', async () => {
      await T(1000); // the step before ends with an Esc that closes the book: let its way back settle first
      await openBook(p, ctx.ar, 20);
      await p.evaluate(() => { const el = document.querySelector('#rd-panel'); if (el && !el.hidden) document.querySelector('#reader [data-act="panel"]').click(); });
      await T(500);
      await p.focus('#rd-scroll');
      await key(p, 'p', 'KeyP');
      await until(p, 'pen on', () => document.querySelector('#reader .rd').dataset.mode === 'ink', null, 5000);
      await T(400);
      const opened = await p.evaluate(() => {
        const U = window.A.InkUI;
        U.card('more');
        if (!U.cardOpen()) U.card('dot');
        return U.cardOpen();
      });
      await T(300);
      const seq = [];
      for (let i = 0; i < 3; i++) {
        await p.keyboard.press('Escape');
        await T(250);
        seq.push(await p.evaluate(() => (window.A.InkUI.cardOpen() ? 'card' : '') + '/' + document.querySelector('#reader .rd').dataset.mode + '/' + (window.A.R.isOpen() ? 'open' : 'closed')));
      }
      assert(opened, 'no card opened');
      assert(seq[0] === '/ink/open' && seq[1] === '/none/open' && seq[2] === '/none/open', 'layers: ' + seq.join(' · '));
      return `${opened}: ${seq.join(' · ')}`;
    }, ['ar']);

    await step('A phone (touch): a finger drag still scrolls, no highlight, no arrows, no fine pointer', async () => {
      await p.evaluate(() => window.A.R.close(true));
      const u = await H.newUser(browser, env, 'mouse@test.local', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      const q = u.page;
      await q.waitForSelector('.shell #screen', { timeout: 20000 });
      await q.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
      await T(400);
      await openBook(q, ctx.ar, 9);
      const fine = await q.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches);
      const cdp = await q.context().newCDPSession(q);
      const y0 = await q.evaluate(() => document.querySelector('#rd-scroll').scrollTop);
      const pts = [0, 1, 2, 3, 4, 5, 6].map((i) => [{ x: 200 - i * 12, y: 600 - i * 50 }]);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts[0] });
      for (let i = 1; i < pts.length; i++) {
        await T(16);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts[i] });
      }
      await T(16);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await T(900);
      const y1 = await q.evaluate(() => document.querySelector('#rd-scroll').scrollTop);
      const s = await q.evaluate(() => ({ sheets: window.A.V.sheets.length, draft: !!document.querySelector('.hl-draft') }));
      await q.evaluate(() => window.A.R._paged(true));
      await T(1200);
      const arrows = await q.evaluate(() => [...document.querySelectorAll('#reader .rd-turn')].filter((b) => !b.hidden).length);
      await q.evaluate(() => window.A.R._paged(false));
      await H.shot(q, 'wk07-phone');
      await cdp.detach();
      await u.context.close();
      assert(!fine, 'the phone has a fine pointer');
      assert(y1 > y0 + 100, `the finger did not scroll: ${y0} → ${y1}`);
      assert(!s.sheets && !s.draft, 'a finger drag made a highlight');
      assert(!arrows, 'arrows on the phone');
      return `scrolled ${Math.round(y1 - y0)} px`;
    }, ['ar']);

    await step('No errors in the console', async () => {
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
