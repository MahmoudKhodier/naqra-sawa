#!/usr/bin/env node
/*
 * «رتّب كتبك» (owner, 2026-12-01): my own order of the books I'm reading, kept in my private doc (priv.bookOrder).
 *   - without an order: Today's strip = the book due first in front, «بنقرأ دلوقتي» = newest first (as before);
 *   - the «رتّب» button beside «بنقرأ دلوقتي» opens the sheet; ↑ / ↓ move a book; «تمام» saves;
 *   - Today's strip, the card's default book and «بنقرأ دلوقتي» follow it; another member's order does not change;
 *   - a book added later goes at the end; «رجّع الترتيب العادي» forgets the order.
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
  try {
    await step('Three books: without an order Today puts the one due first in front, «كتبنا» the newest', async () => {
      const A = await H.newUser(browser, env, 'bo-owner@test.local', VP);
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
      const lit = () => a.evaluate(() => (document.querySelector('#ab-form .seg-pick .sp.on input') || {}).value);
      await a.click('#ab-form .seg-pick .sp:has(input[value="planned"])');
      assert((await lit()) === 'planned', '«بعدين» is not lit: ' + (await lit()));
      await a.click('#ab-form .seg-pick .sp:has(input[value="reading"])');
      assert((await lit()) === 'reading', '«دلوقتي» is not lit again');
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '4');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      B1 = await a.evaluate(() => [...window.A.S.books.keys()][0]);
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
