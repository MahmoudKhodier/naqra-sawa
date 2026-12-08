#!/usr/bin/env node
/*
 * Owner, 2026-12-08: a portion whose every page I read is done by itself; the book's front pages count as read once
 * I read on right after them.
 *  - reading p. 3–4 of portion 1 (p. 1–4): p. 1–2 count as read, portion 1 is done by itself (full points), a toast
 *  - portion 2 read whole: done by itself; portion 5 read in part: not done; the pages between stay unread
 *  - the front pages are the first portion's only: reading that starts in portion 2 fills nothing
 *  - a mark taken off by hand («شيل علامة خلّصته») is never written again by itself
 *
 *   node tests/e2e/autodone.js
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
const PDF = path.join(H.FIXTURES, 'arabic-40.pdf');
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
const prog = (p, id) => p.evaluate((b) => JSON.parse(JSON.stringify(window.A.D.prog(b) || {})), id);
const pct = (p, id) => p.evaluate((b) => Math.round(window.A.G.readPct(window.A.S.books.get(b), window.A.D.prog(b)) * 100), id);
const doneIds = (pr) => Object.keys(pr.done || {}).filter((k) => pr.done[k]);
const read = (p, id, r) => p.evaluate(([b, r]) => window.A.D.saveProg(b, (c) => ({ seen: window.A.U.rangesAdd((c.seen || []).concat([r]), []) })), [id, r]);

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, bookId, ws;
  try {
    await step('A circle of one, a 40-page book in portions of 4 pages', async () => {
      const A = await H.newUser(browser, env, 'ad@test.local', { viewport: { width: 390, height: 844 }, autoDone: true });
      a = A.page;
      await a.fill('#cn-name', 'حلقة التعليم');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '4');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      ws = await a.evaluate((id) => window.A.G.wirds(window.A.S.books.get(id)).map((w) => ({ id: w.id, n: w.n, from: w.from, to: w.to })), bookId);
      assert(ws.length === 10 && ws[0].from === 1 && ws[0].to === 4, 'plan: ' + JSON.stringify(ws.slice(0, 2)));
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await until(a, 'caught up', () => window.A.D.fresh(), null, 15000);
      await T(2000); // the first pass over my books has seen the portions not read yet
      return ws.length + ' portions';
    });

    await step('Reading p. 3–4 (portion 1 is p. 1–4): p. 1–2 count as read, portion 1 is done by itself with its full points, a toast says so', async () => {
      await read(a, bookId, [3, 4]);
      await until(a, 'portion 1 done', ([id, w]) => !!((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[0].id], 10000);
      const pr = await prog(a, bookId);
      assert(!(pr.doneO || {})[ws[0].id], 'an outside mark (+20 only): ' + JSON.stringify({ doneO: pr.doneO, seen: pr.seen, doneP: pr.doneP }));
      assert((await pct(a, bookId)) === 10, 'pct ' + (await pct(a, bookId)));
      // toasts come one at a time («الخطة جاهزة» may still be up)
      await until(a, 'the toast', () => [...document.querySelectorAll('#toasts .toast')].some((t) => /قريت الورد ١ كله/.test(t.textContent)), null, 12000).catch(() => {});
      const toast = await a.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | '));
      assert(/قريت الورد ١ كله/.test(toast), 'toast: ' + toast);
      return toast;
    });

    await step('Portion 2 read whole: done by itself; portion 5 read in part: not done; p. 9–16 stay unread', async () => {
      await read(a, bookId, [5, 8]);
      await until(a, 'portion 2 done', ([id, w]) => !!((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[1].id], 10000);
      await read(a, bookId, [17, 19]);
      await T(2600);
      const pr = await prog(a, bookId);
      assert(!pr.done[ws[4].id], 'portion 5 done with 3 of 4 pages');
      const gap = await a.evaluate((id) => window.A.U.rangesCountIn(window.A.G.readRanges(window.A.S.books.get(id), window.A.D.prog(id)), 9, 16), bookId);
      assert(gap === 0, 'pages 9–16 counted: ' + gap);
      assert((await pct(a, bookId)) === 28, 'pct ' + (await pct(a, bookId)));
      return doneIds(pr).length + ' done';
    });

    await step('The front pages: only from reading in the app that starts a few pages into the first portion; never after pages there were taken off, never from a mark', async () => {
      const r = await a.evaluate((id) => {
        const b = window.A.S.books.get(id), G = window.A.G, F = G.frontRead;
        const late = { seen: [[3, 4]], from: { k: 'join', w: G.wirds(b)[1].id } };
        return [F(b, { seen: [[9, 12]] }), F(b, { seen: [[2, 3]] }), F(b, { seen: [[3, 3]] }), F(b, { seen: [[1, 4]] }), F(b, { seen: [[3, 4]], frontOff: 1 }), F(b, { seen: [], doneP: [[3, 4]] }), F(b, { seen: [[1, 1], [3, 4]] }), F(b, late)];
      }, bookId);
      const want = [null, [1, 1], null, null, null, null, [1, 2], [1, 2]];
      assert(JSON.stringify(r) === JSON.stringify(want), 'frontRead: ' + JSON.stringify(r));
      return JSON.stringify(r);
    });

    await step('«مقرتش فيه؟» on a portion marked by itself: the mark goes with the pages, and it is not marked again', async () => {
      await a.evaluate(() => { window.A.V.confirm = async () => true; });
      await read(a, bookId, [9, 12]);
      await until(a, 'portion 3 done', ([id, w]) => !!((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[2].id], 10000);
      let pr = await prog(a, bookId);
      assert(pr.doneA && pr.doneA[ws[2].id] === pr.done[ws[2].id] && !(pr.doneO || {})[ws[2].id], 'a live mark: ' + JSON.stringify({ A: pr.doneA, O: pr.doneO }));
      await a.evaluate(([id, w]) => window.A.V.actions['wird-uncount']({ dataset: { b: id, w } }), [bookId, ws[2].id]);
      await until(a, 'portion 3 not done', ([id, w]) => !((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[2].id], 10000);
      await read(a, bookId, [9, 12]); // read again: still not by itself (taken off by hand)
      await T(2600);
      pr = await prog(a, bookId);
      assert(!pr.done[ws[2].id] && JSON.stringify((pr.autoOff || {})[ws[2].id]) === '[9,12]', 'after «مقرتش فيه؟»: ' + JSON.stringify({ d: doneIds(pr), off: pr.autoOff }));
      return 'autoOff ' + JSON.stringify(pr.autoOff);
    });

    await step('A portion found read whole when the app starts (read before this update, or on a phone away for days): marked quietly (+20 only, not today\'s quest)', async () => {
      await read(a, bookId, [25, 28]);
      await a.reload();
      await until(a, 'loaded again', () => !!(window.A && window.A.D && window.A.D.fresh && window.A.D.fresh()), null, 20000);
      await until(a, 'portion 7 done', ([id, w]) => !!((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[6].id], 15000);
      const pr = await prog(a, bookId);
      assert(pr.doneA[ws[6].id] === 'b' + pr.done[ws[6].id] && pr.doneO[ws[6].id], 'a quiet mark: ' + JSON.stringify({ A: pr.doneA, O: pr.doneO }));
      return JSON.stringify({ A: pr.doneA, O: pr.doneO });
    });

    await step('A mark taken off by hand («شيل علامة خلّصته») is never written again by itself', async () => {
      await a.evaluate(() => { window.A.V.confirm = async () => true; });
      await a.evaluate(([id, w]) => window.A.V.unmarkWird(id, w), [bookId, ws[1].id]);
      await until(a, 'portion 2 not done', ([id, w]) => !((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[1].id]);
      await read(a, bookId, [20, 20]); // another change, which completes portion 5 (p. 17–20): the pass runs again
      await until(a, 'portion 5 done', ([id, w]) => !!((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[4].id], 10000);
      await T(1500);
      const pr = await prog(a, bookId);
      assert(!pr.done[ws[1].id] && (pr.autoOff || {})[ws[1].id], 'marked again: ' + JSON.stringify({ d: doneIds(pr), off: pr.autoOff }));
      return 'autoOff ' + JSON.stringify(pr.autoOff);
    });

    await step('Marked again by hand after that: a mark by hand (G.autoOf empty), its paper pages count', async () => {
      await a.evaluate(([id, w]) => window.A.V.markWird(id, w), [bookId, ws[1].id]);
      await until(a, 'portion 2 done', ([id, w]) => !!((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[1].id], 10000);
      const k = await a.evaluate(([id, w]) => window.A.G.autoOf(window.A.D.prog(id), w), [bookId, ws[1].id]);
      assert(k === '', 'autoOf: ' + k);
      return 'by hand';
    });

    await step('Read whole with the book open in the reader: not marked while it is open (its own «خلّصته» first); marked with its full points once it closes', async () => {
      await a.evaluate((id) => window.A.R.open(id, { page: 21 }), bookId);
      await until(a, 'reader open', () => window.A.R.isOpen(), null, 20000);
      await read(a, bookId, [21, 24]);
      await T(2600);
      let pr = await prog(a, bookId);
      assert(!pr.done[ws[5].id], 'marked while the reader is open');
      await a.evaluate(() => window.A.R.close(true));
      await until(a, 'portion 6 done', ([id, w]) => !!((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[5].id], 10000);
      pr = await prog(a, bookId);
      assert(pr.doneA[ws[5].id] === pr.done[ws[5].id] && !(pr.doneO || {})[ws[5].id], 'full points: ' + JSON.stringify({ A: pr.doneA[ws[5].id], d: pr.done[ws[5].id], O: pr.doneO }));
      return 'closed → done';
    });

    const errs = (a ? a.__errors : []).filter((x) => !/favicon|Failed to load resource: the server responded with a status of 404/.test(x));
    await step('No page errors', async () => assert(!errs.length, errs.slice(0, 5).join('\n')));
  } catch (e) {
    console.log('ERROR', e && e.stack);
    results.push('FAIL');
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fails = results.filter((r) => r === 'FAIL').length;
  console.log(`\n==== ${results.length - fails} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
