#!/usr/bin/env node
/*
 * «رتّب كتبك» (owner, 2026-12-01): my own order of the books I'm reading, kept in my private doc (priv.bookOrder).
 *   - without an order: Today's strip = the book due first in front, «بنقرأ دلوقتي» = newest first (as before);
 *   - the «رتّب» button beside «بنقرأ دلوقتي» opens the sheet; ↑ / ↓ move a book; «تمام» saves;
 *   - Today's strip, the card's default book and «بنقرأ دلوقتي» follow it; another member's order does not change;
 *   - a book added later goes at the end; «رجّع الترتيب العادي» forgets the order;
 *   - hold and drag (2026-12-11): a 400ms touch hold lifts a card in «بنقرأ دلوقتي» (only there), a drag moves it,
 *     letting go saves the same order (reload, Today and the widget follow); a tap opens the book, a swipe scrolls;
 *     a second finger, Esc or the app going away put it back; 360px with the auto-scroll and reduced motion; a mouse
 *     (6px drag, a click still opens) and the laptop's grid.
 *   - two looks (owner's picks, 2026-12-11): «ج» a slim row a book (the default) and «أ» a grid of covers, 3 a row,
 *     switched by «☰ / ▦» beside «رتّب» and kept per phone (U.store libView) after a reload; each keeps the card's
 *     facts (title, the «النهارده» / «متأخر» pill or the portion, ٪, the reader) and opens the book; the grid's tag
 *     never covers a made-up cover's title; touch and mouse drags in the grid; 360px, dark, English and فصحى.
 *
 *   node tests/e2e/book-order.js          (pictures in tests/e2e/shots/book-order, or SHOTS_DIR)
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
const PDF = path.join(H.FIXTURES, 'arabic-40.pdf');
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'book-order');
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
const go = async (p, scr, sel) => {
  await closeAll(p);
  await p.evaluate((x) => window.A.V.go(x), scr);
  await p.waitForSelector(sel);
  await T(600);
  await closeAll(p);
};
async function pic(p, name, sel) {
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, name + '.png');
  if (sel) await p.locator(sel).first().screenshot({ path: file });
  else await p.screenshot({ path: file });
}
const tabs = (p) => p.evaluate(() => [...document.querySelectorAll('.hb-tab')].map((x) => x.dataset.b));
const reading = (p) => p.evaluate(() => [...[...document.querySelectorAll('.lib-sec')][0].querySelectorAll('[data-go^="book-"]')].map((x) => x.dataset.go.slice(5)));

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, s, B1, B2, B3, B4, cid;
  const VP = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 };
  const VPT = Object.assign({ hasTouch: true, isMobile: true }, VP); // منى's phone has touch (hold and drag)
  try {
    await step('Three books: without an order Today puts the one due first in front, «كتبنا» the newest', async () => {
      const A = await H.newUser(browser, env, 'bo-owner@test.local', VPT);
      a = A.page;
      await a.fill('#cn-name', 'حلقة الترتيب');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      // «هنبدأه إمتى؟»: a tap on «بعدين» lights it (it used to stay on «دلوقتي»), and back
      const lit = () => a.evaluate(() => (document.querySelector('#ab-form .ab-when .sp.on input') || {}).value);
      await a.click('#ab-form .ab-when .sp:has(input[value="planned"])');
      assert((await lit()) === 'planned', '«بعدين» is not lit: ' + (await lit()));
      await a.click('#ab-form .ab-when .sp:has(input[value="reading"])');
      assert((await lit()) === 'reading', '«دلوقتي» is not lit again');
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '4');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      B1 = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      // one book: nothing to drag
      await go(a, 'books', '#screen .books .lib-now');
      assert(!(await a.$('[data-bo-drag]')), 'one book can be dragged');
      cid = await a.evaluate(() => window.A.P.circle().id);
      // two more books copied from the first: B2 added later and due later, B3 newest and due first (late)
      [B2, B3] = await a.evaluate(async (id) => {
        const { D, S, U, V } = window.A;
        const b = V.clean(S.books.get(id));
        const t = U.today();
        const mk = async (nid, title, shift, added) => {
          const wirds = b.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(t, i + shift), due: U.addDays(t, i + shift) }));
          await D.set(`books/${nid}`, Object.assign({}, b, { title, wirds, addedAt: added }, shift < 0 ? { cover: null } : {}));
        };
        await mk('bk2orderx', 'كتاب تاني', 3, new Date(Date.now() + 1000).toISOString());
        await mk('bk3orderx', 'كتاب تالت', -4, new Date(Date.now() + 2000).toISOString());
        return ['bk2orderx', 'bk3orderx'];
      }, B1);
      await until(a, 'three books', () => window.A.S.books.size === 3);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const U2 = await H.newUser(browser, env, 'bo-sara@test.local', Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, VP));
      s = U2.page;
      await s.waitForSelector('#join-name', { timeout: 20000 });
      await s.fill('#join-name', 'سارة');
      await s.click('#join-form button[type=submit]');
      await s.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await s.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await go(a, 'home', '#screen .home .hb-tabs');
      const t = await tabs(a);
      assert(t[0] === B3, 'the late book leads Today: ' + t.join(','));
      assert((await a.evaluate(() => (window.A.Widget.primary() || {}).id)) === B3, 'the widget shows the late book too');
      await go(a, 'books', '#screen .books');
      const r = await reading(a);
      assert(r[0] === B3 && r[1] === B2 && r[2] === B1, '«كتبنا» newest first: ' + r.join(','));
      assert(await a.locator('[data-act="book-order"]').isVisible(), 'the «رتّب» button shows');
      await pic(a, '1-books-button');
      return 'today ' + t.join(',') + ' • books ' + r.join(',');
    });

    await step('The sheet: ↑ / ↓ move a book, «تمام» saves my order; Today and «كتبنا» follow it', async () => {
      await a.click('[data-act="book-order"]');
      await a.waitForSelector('#bo-list .bo-row');
      const order0 = await a.evaluate(() => [...document.querySelectorAll('#bo-list .bo-row')].map((x) => x.dataset.id));
      assert(order0[0] === B3, 'the sheet starts from Today\'s order');
      assert(await a.locator('#bo-list .bo-row').first().locator('[data-mv="-1"]').isDisabled(), 'the first ↑ is off');
      // the last one (due latest) to the top: two taps on its ↑
      const last = order0[2];
      for (let i = 0; i < 2; i++) {
        await a.locator(`#bo-list .bo-row[data-id="${last}"] [data-mv="-1"]`).click();
        await T(150);
      }
      const order1 = await a.evaluate(() => [...document.querySelectorAll('#bo-list .bo-row')].map((x) => x.dataset.id));
      assert(order1[0] === last && order1[1] === order0[0] && order1[2] === order0[1], 'moved to the top: ' + order1.join(','));
      B1 = last; // from here B1 = my first book
      const box = await a.locator('#bo-list .bo-b').first().boundingBox();
      assert(box.width >= 44 && box.height >= 44, 'the arrows are 44px');
      await pic(a, '2-sheet');
      await a.click('[data-bo-save]');
      await until(a, 'saved', (id) => ((window.A.S.priv || {}).bookOrder || [])[0] === id, B1);
      await go(a, 'books', '#screen .books');
      const r = await reading(a);
      assert(r.join(',') === order1.join(','), '«كتبنا» follows: ' + r.join(','));
      await pic(a, '3-books-after');
      await a.evaluate(() => window.A.U.store.del('homeBook:' + window.A.P.circle().id));
      await go(a, 'home', '#screen .home .hb-tabs');
      const t = await tabs(a);
      assert(t.join(',') === order1.join(','), 'Today follows: ' + t.join(','));
      const card = await a.evaluate(() => document.querySelector('.hb-tab.on').dataset.b);
      assert(card === B1, 'the card opens on my first book');
      const wb = (await a.evaluate(() => (window.A.Widget.primary() || {}).id));
      assert(wb === B1, 'the Android widget follows my order: ' + wb);
      assert((await a.evaluate(() => window.A.Widget.data().bookId)) === B1, 'the widget texts are for my first book');
      await pic(a, '4-today-after');
      return order1.join(',');
    });

    await step('Another member keeps the usual order', async () => {
      await go(s, 'home', '#screen .home .hb-tabs');
      const t = await tabs(s);
      assert(t[0] === B3, 'سارة keeps the book due first in front: ' + t.join(','));
      const priv = await s.evaluate(() => (window.A.S.priv || {}).bookOrder || null);
      assert(!priv, 'her own priv has no order');
      return t.join(',');
    });

    await step('A book added later goes at the end; «رجّع الترتيب العادي» forgets the order', async () => {
      B4 = await a.evaluate(async (id) => {
        const { D, S, U, V } = window.A;
        const b = V.clean(S.books.get(id));
        const t = U.today();
        const wirds = b.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(t, i - 8), due: U.addDays(t, i - 8) }));
        await D.set('books/bk4orderx', Object.assign({}, b, { title: 'كتاب رابع', wirds, addedAt: new Date(Date.now() + 5000).toISOString() }));
        return 'bk4orderx';
      }, B1);
      await until(a, 'four books', () => window.A.S.books.size === 4);
      await go(a, 'home', '#screen .home .hb-tabs');
      let t = await tabs(a);
      assert(t[3] === B4 && t[0] === B1, 'the new one at the end: ' + t.join(','));
      await go(a, 'books', '#screen .books');
      const r = await reading(a);
      assert(r[3] === B4, '«كتبنا» too: ' + r.join(','));
      await a.click('[data-act="book-order"]');
      await a.waitForSelector('[data-bo-reset]');
      await a.click('[data-bo-reset]');
      await until(a, 'forgotten', () => !((window.A.S.priv || {}).bookOrder || []).length);
      await go(a, 'home', '#screen .home .hb-tabs');
      t = await tabs(a);
      assert(t[0] === B4, 'the book due first leads again: ' + t.join(','));
      assert((await a.evaluate(() => (window.A.Widget.primary() || {}).id)) === B4, 'the widget is back to the book due first');
      return t.join(',');
    });

    /* ---- «رتّب كتبك» by hold and drag (owner, 2026-12-11) ---- */
    const cdp = await a.context().newCDPSession(a);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    // the centres of «بنقرأ دلوقتي»'s cards, in the screen's terms
    const cards = () => a.evaluate(() => [...document.querySelectorAll('.lib-now .rcards > .rcard')].map((c) => { const r = c.getBoundingClientRect(); return { id: c.dataset.go.slice(5), x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), top: Math.round(r.top), h: Math.round(r.height) }; }));
    const lifted = () => a.evaluate(() => !!document.querySelector('.lib-now .rcard.bo-lift') && window.A.V.bookDrag());
    const order = () => a.evaluate(() => ((window.A.S.priv || {}).bookOrder || []).join(','));
    // a finger held on (x, y), then moved by dy in n steps; `mid` looks at the page before it lets go
    const hold = async (x, y, dy, o = {}) => {
      await touch('touchStart', [{ x, y }]);
      await T(o.hold || 560);
      const up = await lifted();
      const n = o.n || 10;
      for (let i = 1; i <= n; i++) {
        await touch('touchMove', [{ x, y: Math.round(y + (dy * i) / n) }]);
        await T(30);
      }
      if (o.stay) await T(o.stay);
      const mid = o.mid ? await a.evaluate(o.mid) : null;
      if (o.end !== false) await touch('touchEnd', []);
      return { up, mid };
    };
    const books0 = async () => {
      await go(a, 'books', '#screen .books .lib-now');
      await a.evaluate(() => (document.scrollingElement.scrollTop = 0));
      await T(200);
    };

    await step('Only «بنقرأ دلوقتي» drags; a touch hold of 400ms lifts a card, a drag moves it, letting go saves my order', async () => {
      await books0();
      const boxes = await a.evaluate(() => [...document.querySelectorAll('.rcards[data-bo-drag]')].map((x) => !!x.closest('.lib-now')));
      assert(boxes.length === 1 && boxes[0], 'drag boxes: ' + JSON.stringify(boxes));
      const c = await cards();
      assert(c.length === 4, 'four cards: ' + c.length);
      const before = c.map((x) => x.id);
      const y0 = await a.evaluate(() => scrollY);
      // the first card down past the third one
      const { up, mid } = await hold(c[0].x, c[0].y, c[2].y - c[0].y + 12, {
        mid: () => ({ sy: scrollY, lift: !!document.querySelector('.rcard.bo-lift'), sc: getComputedStyle(document.querySelector('.rcard.bo-lift')).scale, sh: getComputedStyle(document.querySelector('.rcard.bo-lift')).boxShadow, moved: [...document.querySelectorAll('.lib-now .rcards > .rcard:not(.bo-lift)')].map((x) => x.style.translate) }),
      });
      assert(up, 'the card did not lift after the hold');
      assert(mid.lift && mid.sc !== 'none' && parseFloat(mid.sc) > 1 && /rgba?\(/.test(mid.sh), 'the lifted look: ' + JSON.stringify(mid));
      assert(Math.abs(mid.sy - y0) < 2, 'the page scrolled under a lifted card: ' + mid.sy + ' vs ' + y0);
      assert(mid.moved.filter((t) => t && !/^0px 0px$|^0px$/.test(t)).length === 2, 'the two cards it passed did not slide: ' + JSON.stringify(mid.moved));
      const want = [before[1], before[2], before[0], before[3]];
      await until(a, 'the order saved', (w) => ((window.A.S.priv || {}).bookOrder || []).slice(0, 4).join(',') === w, want.join(','));
      await T(400);
      assert((await a.evaluate(() => window.A.V.state.route)) === 'books', 'the lift opened the book');
      assert(!(await a.$('.rcard.bo-lift')), 'a card stayed up');
      const r = await reading(a);
      assert(r.join(',') === want.join(','), '«كتبنا» after the drop: ' + r.join(','));
      assert(await a.evaluate(() => [...document.querySelectorAll('.lib-now .rcards > .rcard')].every((x) => !x.style.translate)), 'a slide offset stayed');
      await pic(a, '6-after-drag');
      return want.join(',');
    });

    await step('The dragged order survives a reload; Today\'s strip and the widget follow', async () => {
      const want = (await reading(a)).join(',');
      await a.reload({ waitUntil: 'load' });
      await a.waitForSelector('.shell #screen', { timeout: 20000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await until(a, 'priv after reload', (w) => ((window.A.S.priv || {}).bookOrder || []).slice(0, 4).join(',') === w, want);
      await books0();
      assert((await reading(a)).join(',') === want, '«كتبنا» after a reload: ' + (await reading(a)).join(','));
      await a.evaluate(() => window.A.U.store.del('homeBook:' + window.A.P.circle().id));
      await go(a, 'home', '#screen .home .hb-tabs');
      const t = await tabs(a);
      assert(t.join(',') === want, 'Today follows the drag: ' + t.join(','));
      assert((await a.evaluate(() => (window.A.Widget.primary() || {}).id)) === want.split(',')[0], 'the widget follows the drag');
      return t.join(',');
    });

    await step('A short tap still opens the book; a vertical swipe scrolls and never lifts', async () => {
      await books0();
      let c = await cards();
      const o0 = await order();
      await touch('touchStart', [{ x: c[1].x, y: c[1].y }]);
      await T(90);
      await touch('touchEnd', []);
      await until(a, 'the book opened', (id) => window.A.V.state.route === 'book-' + id, c[1].id);
      // a short page: make room to scroll (a tall spacer under the list)
      await books0();
      await a.evaluate(() => { const s = document.createElement('div'); s.id = 'bo-spacer'; s.style.height = '1600px'; document.querySelector('#screen .books').appendChild(s); });
      c = await cards();
      const y0 = await a.evaluate(() => scrollY);
      await touch('touchStart', [{ x: c[2].x, y: c[2].y }]);
      for (let i = 1; i <= 10; i++) {
        await T(25);
        await touch('touchMove', [{ x: c[2].x, y: c[2].y - i * 24 }]);
      }
      await T(600); // past the hold time, the finger still down
      const up = await lifted();
      await touch('touchEnd', []);
      await T(500);
      const y1 = await a.evaluate(() => scrollY);
      assert(!up, 'a swipe lifted a card');
      assert(y1 > y0 + 40, 'the page did not scroll: ' + y0 + ' → ' + y1);
      assert((await order()) === o0, 'a swipe changed the order');
      assert((await a.evaluate(() => window.A.V.state.route)) === 'books', 'a swipe opened a book');
      await a.evaluate(() => { const s = document.getElementById('bo-spacer'); if (s) s.remove(); });
      return `scrolled ${y1 - y0}px`;
    });

    await step('Cancel puts it back: a second finger, Esc, the app going away', async () => {
      await books0();
      const o0 = await order();
      const r0 = (await reading(a)).join(',');
      let c = await cards();
      // a second finger
      await hold(c[0].x, c[0].y, c[2].y - c[0].y + 12, { end: false });
      assert(await lifted(), 'not lifted (second finger)');
      await touch('touchStart', [{ x: c[0].x, y: c[2].y + 12 }, { x: c[0].x - 60, y: c[3].y }]);
      await T(50);
      await touch('touchEnd', []);
      await T(400);
      assert(!(await lifted()) && (await order()) === o0 && (await reading(a)).join(',') === r0, 'a second finger did not put it back');
      // Esc
      c = await cards();
      await hold(c[0].x, c[0].y, c[3].y - c[0].y, { end: false });
      assert(await lifted(), 'not lifted (Esc)');
      await a.keyboard.press('Escape');
      await T(100);
      await touch('touchEnd', []);
      await T(400);
      assert((await order()) === o0 && (await reading(a)).join(',') === r0, 'Esc did not put it back');
      assert((await a.evaluate(() => window.A.V.state.route)) === 'books', 'Esc left «كتبنا»');
      // the app going to the background
      c = await cards();
      await hold(c[1].x, c[1].y, c[3].y - c[1].y, { end: false });
      assert(await lifted(), 'not lifted (hidden)');
      await a.evaluate(() => {
        Object.defineProperty(document, 'hidden', { value: true, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        delete document.hidden;
      });
      await T(100);
      await touch('touchEnd', []);
      await T(400);
      assert(!(await lifted()) && (await order()) === o0 && (await reading(a)).join(',') === r0, 'going away did not put it back');
      assert(await a.evaluate(() => [...document.querySelectorAll('.lib-now .rcards > .rcard')].every((x) => !x.style.translate)), 'a slide offset stayed');
    });

    await step('360px wide: the drag works, the page scrolls by itself near the tab bar, reduced motion slides nothing', async () => {
      await a.setViewportSize({ width: 360, height: 560 });
      await a.emulateMedia({ reducedMotion: 'reduce' });
      await books0();
      const sw = await a.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1);
      assert(sw, 'the page is wider than 360');
      let c = await cards();
      const before = c.map((x) => x.id);
      // to the bottom edge (over the tab bar) and wait: the page scrolls by itself
      const y0 = await a.evaluate(() => scrollY);
      const edge = await a.evaluate(() => innerHeight - 30);
      const { up, mid } = await hold(c[0].x, c[0].y, edge - c[0].y, { stay: 700, end: false, mid: () => ({ sy: scrollY, tr: getComputedStyle(document.querySelector('.lib-now .rcard:not(.bo-lift)')).transitionDuration }) });
      assert(up, 'not lifted at 360');
      assert(mid.sy > y0 + 20, 'no auto-scroll near the bottom: ' + y0 + ' → ' + mid.sy);
      assert(mid.tr.split(",").every((d) => parseFloat(d) < 0.01), 'slides with reduced motion: ' + mid.tr);
      await touch('touchEnd', []);
      await until(a, 'saved at 360', (id) => { const o = (window.A.S.priv || {}).bookOrder || []; return o.indexOf(id) > 0; }, before[0]);
      await T(300);
      const r = await reading(a);
      assert(r[r.length - 1] === before[0], 'the card did not go to the end: ' + r.join(','));
      await a.evaluate(() => (document.scrollingElement.scrollTop = 0));
      await T(200);
      await pic(a, '7-360');
      await a.emulateMedia({ reducedMotion: 'no-preference' });
      await a.setViewportSize(VPT.viewport);
      return r.join(',');
    });

    await step('A mouse: press and drag 6px lifts, letting go saves and opens nothing; a click still opens the book', async () => {
      await books0();
      let c = await cards();
      const before = c.map((x) => x.id);
      await a.mouse.move(c[3].x, c[3].y);
      await a.mouse.down();
      await a.mouse.move(c[3].x, c[3].y - 10, { steps: 2 });
      assert(await lifted(), 'a 10px mouse drag did not lift');
      await a.mouse.move(c[3].x, c[0].y - 12, { steps: 12 });
      await a.mouse.up();
      const want = [before[3], before[0], before[1], before[2]];
      await until(a, 'the mouse order saved', (w) => ((window.A.S.priv || {}).bookOrder || []).slice(0, 4).join(',') === w, want.join(','));
      await T(400);
      assert((await a.evaluate(() => window.A.V.state.route)) === 'books', 'the mouse drag opened the book');
      assert((await reading(a)).join(',') === want.join(','), '«كتبنا» after the mouse: ' + (await reading(a)).join(','));
      // a little wobble under 6px is still a click
      c = await cards();
      await a.mouse.move(c[2].x, c[2].y);
      await a.mouse.down();
      await a.mouse.move(c[2].x + 3, c[2].y + 2);
      await a.mouse.up();
      await until(a, 'a click opened the book', (id) => window.A.V.state.route === 'book-' + id, c[2].id);
      // laptop: the cards in a grid; drag the first onto the second place
      await a.setViewportSize({ width: 1280, height: 800 });
      await books0();
      c = await cards();
      const grid = await a.evaluate(() => getComputedStyle(document.querySelector('.lib-now .rcards')).display === 'grid');
      if (grid) {
        const ids = c.map((x) => x.id);
        await a.mouse.move(c[0].x, c[0].y);
        await a.mouse.down();
        await a.mouse.move(c[1].x, c[1].y, { steps: 12 });
        await a.mouse.up();
        const w2 = [ids[1], ids[0], ids[2], ids[3]];
        await until(a, 'the grid order saved', (w) => ((window.A.S.priv || {}).bookOrder || []).slice(0, 4).join(',') === w, w2.join(','));
        await T(400);
        await pic(a, '8-laptop');
      }
      await a.setViewportSize(VPT.viewport);
      return grid ? 'grid too' : 'no grid at 1280';
    });

    /* ---- the two looks (owner's picks, 2026-12-11) ---- */
    const look = () => a.evaluate(() => {
      const box = document.querySelector('.lib-now .rcards');
      return { rows: box.classList.contains('rc-rows'), grid: box.classList.contains('rc-grids'), kept: window.A.U.store.get('libView', ''), on: (document.querySelector('[data-act="lib-look"].on') || {}).dataset?.v };
    });
    await step('«ج» rows by default: cover, title, the pill or the portion, the ٪ ring, the reader; a tap opens the book', async () => {
      await a.evaluate(() => window.A.U.store.del('libView'));
      await books0();
      const l = await look();
      assert(l.rows && !l.grid && l.on === 'row', 'not rows by default: ' + JSON.stringify(l));
      // the switch sits beside «رتّب» in the heading
      const head = await a.evaluate(() => { const h = document.querySelector('.lib-now h2'); const o = h.querySelector('.lib-order').getBoundingClientRect(); const s = h.querySelector('.lib-look').getBoundingClientRect(); return { both: !!h.querySelector('.lib-tools .lib-order + .lib-look'), dy: Math.abs((o.top + o.bottom) / 2 - (s.top + s.bottom) / 2), n: h.querySelectorAll('.lib-look button').length }; });
      assert(head.both && head.dy < 3 && head.n === 2, 'the switch beside «رتّب»: ' + JSON.stringify(head));
      // somebody reads the late book (a made-up cover) right now: their face on its cover, their name in the card's label
      await s.evaluate((b) => window.A.D.presence({ b, p: 3 }), B3);
      await until(a, 'the reader on the cover', (id) => !!document.querySelector(`.lib-now .rcard[data-go="book-${id}"] .rr-cv .rl-face .av`), B3, 15000);
      const face = await a.evaluate((id) => document.querySelector(`.lib-now .rcard[data-go="book-${id}"]`).getAttribute('aria-label'), B3);
      assert(/⁨?سارة⁩? في القراية/.test(face), 'the reader in the label: ' + face);
      const r = await a.evaluate(() => {
        const { S, D } = window.A;
        const cards = [...document.querySelectorAll('.lib-now .rcards > .rcard.rc-row')];
        return cards.map((c) => {
          const id = c.dataset.go.slice(5);
          const t = c.querySelector('.t-title');
          const ring = c.querySelector('.rc-p .ring');
          const r = c.getBoundingClientRect();
          return { id, cover: !!c.querySelector('.rr-cv .cover'), title: t && t.textContent === S.books.get(id).title, one: t && getComputedStyle(t).whiteSpace === 'nowrap', w: c.querySelector('.rc-w').textContent.trim(), late: !!c.querySelector('.rc-w .rc-due.late'), pct: ring ? ring.textContent.trim() : '', h: Math.round(r.height), lip: getComputedStyle(c).boxShadow, label: c.getAttribute('aria-label') };
        });
      });
      assert(r.length === 4 && r.every((x) => x.cover && x.title && x.one && /٪$/.test(x.pct) && x.h >= 48 && x.h <= 76 && /rgb/.test(x.lip)), 'rows: ' + JSON.stringify(r));
      const late = r.filter((x) => x.late);
      assert(late.length >= 1 && late.every((x) => /^متأخر /.test(x.w)), 'the «متأخر» pill: ' + JSON.stringify(r.map((x) => x.w)));
      assert(r.filter((x) => !x.late).every((x) => /^الورد |^النهارده$/.test(x.w)), 'the portion: ' + JSON.stringify(r.map((x) => x.w)));
      assert(r.every((x) => x.label.includes(x.pct) && x.label.length > 10), 'labels: ' + JSON.stringify(r.map((x) => x.label)));
      // a tap opens the book page, whose back pill goes back to «كتبنا»
      await a.click(`.lib-now .rcard[data-go="book-${r[1].id}"]`);
      await until(a, 'the book page', (id) => window.A.V.state.route === 'book-' + id && !!document.querySelector('.bp-bar .back'), r[1].id);
      const back = await a.evaluate(() => document.querySelector('.bp-bar .back').textContent.trim());
      assert(/كتبنا/.test(back), 'the back pill: ' + back);
      await pic(a, '9-rows');
      return r.map((x) => x.w + ' ' + x.pct).join(' | ');
    });

    await step('«أ» a grid of covers, 3 a row: the tag on the cover never covers a made-up cover\'s title; the switch is kept after a reload', async () => {
      await books0();
      await a.click('[data-act="lib-look"][data-v="grid"]');
      await until(a, 'the grid', () => !!document.querySelector('.lib-now .rcards.rc-grids > .rcard.rc-tile'));
      let l = await look();
      assert(l.grid && l.kept === 'grid' && l.on === 'grid', 'grid: ' + JSON.stringify(l));
      const g = await a.evaluate(() => {
        const ts = [...document.querySelectorAll('.lib-now .rcards > .rcard.rc-tile')].map((c) => {
          const r = c.getBoundingClientRect();
          const tag = c.querySelector('.rt-tag');
          const gt = c.querySelector('.rt-cv .cover.gen b');
          const hit = (el) => { if (!el || !gt) return false; const a = el.getBoundingClientRect(), b = gt.getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; };
          const over = hit(tag) || hit(c.querySelector('.rl-face'));
          return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), tag: tag ? tag.textContent : '', cut: tag ? tag.scrollWidth > tag.clientWidth + 1 : false, gen: !!gt, over, meta: (c.querySelector('.rt-m') || {}).textContent, bar: !!c.querySelector(':scope > .bar'), title: !!c.querySelector(':scope > .t-title') };
        });
        return { ts, cols: getComputedStyle(document.querySelector('.lib-now .rcards')).gridTemplateColumns.split(' ').length };
      });
      const t = g.ts;
      assert(g.cols === 3 && t[0].y === t[1].y && t[1].y === t[2].y && t[3].y > t[0].y, '3 a row: ' + JSON.stringify(g));
      assert(t.every((x) => x.bar && x.title && /٪/.test(x.meta) && /الورد|النهارده/.test(x.meta)), 'tile facts: ' + JSON.stringify(t));
      const tagged = t.filter((x) => /متأخر/.test(x.tag));
      assert(tagged.length >= 1 && tagged.every((x) => !x.cut), 'the «متأخر» tag: ' + JSON.stringify(t));
      assert(t.some((x) => x.gen && x.tag) && t.every((x) => !x.over), 'a tag or a face covers a made-up cover\'s title: ' + JSON.stringify(t));
      assert(await a.$('.lib-now .rc-tile .rt-cv:has(.cover.gen) .rl-face'), 'no reader on the made-up cover to check');
      await pic(a, '10-grid');
      // kept per phone: after a reload still the grid
      await a.reload({ waitUntil: 'load' });
      await a.waitForSelector('.shell #screen', { timeout: 20000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await books0();
      l = await look();
      assert(l.grid && l.kept === 'grid', 'not kept after a reload: ' + JSON.stringify(l));
      // only «بنقرأ دلوقتي» changes: the other sections keep their rows
      const others = await a.evaluate(() => [...document.querySelectorAll('.books .lib-sec:not(.lib-now) .rcard')].every((c) => !c.classList.contains('rc-tile')));
      assert(others, 'another section turned into tiles');
      // a tap on a tile opens its book
      const c = await cards();
      await a.click(`.lib-now .rcard[data-go="book-${c[2].id}"]`);
      await until(a, 'the book from a tile', (id) => window.A.V.state.route === 'book-' + id, c[2].id);
      return t.map((x) => x.tag || '-').join(',');
    });

    await step('Drag in the grid: a touch hold moves a tile across a row and down; a mouse too', async () => {
      await books0();
      let c = await cards();
      const before = c.map((x) => x.id);
      // the first tile onto the third place (same row)
      await touch('touchStart', [{ x: c[0].x, y: c[0].y }]);
      await T(560);
      assert(await lifted(), 'a tile did not lift');
      for (let i = 1; i <= 10; i++) {
        await touch('touchMove', [{ x: Math.round(c[0].x + ((c[2].x - c[0].x) * i) / 10), y: c[0].y }]);
        await T(30);
      }
      const moved = await a.evaluate(() => [...document.querySelectorAll('.lib-now .rcards > .rcard:not(.bo-lift)')].map((x) => x.style.translate).filter((t) => t && !/^0px 0px$|^0px$/.test(t)).length);
      await touch('touchEnd', []);
      let want = [before[1], before[2], before[0], before[3]];
      await until(a, 'the grid order saved', (w) => ((window.A.S.priv || {}).bookOrder || []).slice(0, 4).join(',') === w, want.join(','));
      assert(moved === 2, 'the two tiles it passed did not slide: ' + moved);
      await T(400);
      assert((await a.evaluate(() => window.A.V.state.route)) === 'books', 'the lift opened the book');
      assert((await reading(a)).join(',') === want.join(','), 'the grid after the drop: ' + (await reading(a)).join(','));
      // the last tile (second row) up to the first place with a mouse
      c = await cards();
      await a.mouse.move(c[3].x, c[3].y);
      await a.mouse.down();
      await a.mouse.move(c[0].x, c[0].y, { steps: 14 });
      await a.mouse.up();
      want = [c[3].id, c[0].id, c[1].id, c[2].id];
      await until(a, 'the mouse grid order saved', (w) => ((window.A.S.priv || {}).bookOrder || []).slice(0, 4).join(',') === w, want.join(','));
      await T(400);
      assert((await reading(a)).join(',') === want.join(','), 'the grid after the mouse: ' + (await reading(a)).join(','));
      assert(await a.evaluate(() => [...document.querySelectorAll('.lib-now .rcards > .rcard')].every((x) => !x.style.translate)), 'a slide offset stayed');
      return want.join(',');
    });

    await step('Both looks at 360px and in dark; English and فصحى labels', async () => {
      await a.setViewportSize({ width: 360, height: 760 });
      const fit = async (v) => {
        await a.evaluate((v) => window.A.U.store.set('libView', v), v);
        await books0();
        return a.evaluate(() => {
          const sw = document.scrollingElement.scrollWidth <= innerWidth + 1;
          const h = document.querySelector('.lib-now h2').getBoundingClientRect();
          const tools = document.querySelector('.lib-now .lib-tools').getBoundingClientRect();
          const cards = [...document.querySelectorAll('.lib-now .rcards > .rcard')];
          const inside = cards.every((c) => { const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; });
          const pills = [...document.querySelectorAll('.lib-now .rc-due, .lib-now .rt-tag')].every((x) => x.scrollWidth <= x.clientWidth + 1);
          const rings = [...document.querySelectorAll('.lib-now .rc-row .rc-p')].every((x) => { const r = x.getBoundingClientRect(); const c = x.closest('.rcard').getBoundingClientRect(); return r.left >= c.left && r.right <= c.right; });
          return { sw, oneRow: h.height < 56 && tools.left >= h.left - 1, inside, pills, rings };
        });
      };
      for (const v of ['row', 'grid']) {
        const m = await fit(v);
        assert(m.sw && m.oneRow && m.inside && m.pills && m.rings, `${v} at 360: ` + JSON.stringify(m));
        await pic(a, `11-${v}-360`);
      }
      await a.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      await a.setViewportSize(VPT.viewport);
      for (const v of ['row', 'grid']) {
        await a.evaluate((v) => window.A.U.store.set('libView', v), v);
        await books0();
        const edge = await a.evaluate(() => getComputedStyle(document.querySelector('.lib-now .rcards > .rcard')).borderTopColor);
        assert(!/rgba?\(0, 0, 0, 0\)/.test(edge), 'no edge in dark: ' + edge);
        await pic(a, `12-${v}-dark`);
      }
      await a.evaluate(() => (document.documentElement.dataset.theme = 'light'));
      const labels = {};
      for (const [lang, row, grid, re] of [['en', 'One row a book', 'Grid of covers', /^(Portion \d+|Today|\d+ portions? behind)$/], ['ar', 'سطر لكل كتاب', 'شبكة أغلفة', /^(الورد |اليوم$|متأخر بـ)/]]) {
        await a.evaluate((l) => window.A.L.set(l), lang);
        await a.evaluate(() => window.A.U.store.set('libView', 'row'));
        await books0();
        const m = await a.evaluate(() => ({ seg: [...document.querySelectorAll('[data-act="lib-look"]')].map((b) => b.getAttribute('aria-label')), group: document.querySelector('.lib-look').getAttribute('aria-label'), w: [...document.querySelectorAll('.lib-now .rc-row .rc-w')].map((x) => x.textContent.trim()), pct: [...document.querySelectorAll('.lib-now .rc-row .rc-p')].map((x) => x.textContent.trim()) }));
        assert(m.seg[0] === row && m.seg[1] === grid && m.group, `${lang} switch: ` + JSON.stringify(m));
        assert(m.w.every((x) => re.test(x)), `${lang} rows: ` + JSON.stringify(m.w));
        assert(m.pct.every((x) => (lang === 'en' ? /^\d+%$/ : /٪$/).test(x)), `${lang} ٪: ` + JSON.stringify(m.pct));
        await pic(a, `13-rows-${lang}`);
        labels[lang] = m.w.join(' / ');
        // the grid's tags whole at 360 (English says «3 behind» there)
        await a.setViewportSize({ width: 360, height: 760 });
        await a.evaluate(() => window.A.U.store.set('libView', 'grid'));
        await books0();
        const tags = await a.evaluate(() => [...document.querySelectorAll('.lib-now .rt-tag')].map((x) => [x.textContent, x.scrollWidth <= x.clientWidth + 1]));
        assert(tags.length && tags.every((x) => x[1]), `${lang} grid tags at 360: ` + JSON.stringify(tags));
        await pic(a, `13-grid-${lang}-360`);
        await a.setViewportSize(VPT.viewport);
      }
      await a.evaluate(() => window.A.L.set('eg'));
      await a.evaluate(() => window.A.U.store.set('libView', 'row'));
      return JSON.stringify(labels);
    });

    await step('The sheet in dark', async () => {
      await a.evaluate(() => {
        document.documentElement.dataset.theme = 'dark';
      });
      await go(a, 'books', '#screen .books');
      await a.click('[data-act="book-order"]');
      await a.waitForSelector('#bo-list .bo-row');
      await T(600);
      await pic(a, '5-sheet-dark');
      await closeAll(a);
      await a.evaluate(() => {
        document.documentElement.dataset.theme = 'light';
      });
    });

    await step('No console errors', async () => {
      const errs = [...(a.__errors || []), ...(s.__errors || [])].filter((e) => !/favicon|fonts|404/.test(e));
      assert(!errs.length, errs.slice(0, 3).join(' | '));
    });
  } finally {
    await browser.close();
    await env.stop();
  }
  const f = results.filter((x) => x === 'FAIL').length;
  console.log(`\n==== book-order: ${results.length - f}/${results.length} passed`);
  process.exit(f ? 1 : 0);
})();
