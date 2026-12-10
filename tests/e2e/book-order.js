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
          await D.set(`books/${nid}`, Object.assign({}, b, { title, wirds, addedAt: added }));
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
