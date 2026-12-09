#!/usr/bin/env node
/*
 * «وقفت هنا» moved back by hand, and the sheets it opens (bugs 12 and 13 of notes57/bugs):
 *  12. the question «قريت اللي بعدها؟» also comes within one session: read pp. 1 → 8 without closing, put the line
 *      on p. 3 → it names pp. 4–7 (reading goes on from p. 7: p. 8 is not left yet); «لأ، شيلهم» leaves pp. 1–3
 *      and `last` 3. A step back of one page asks nothing. Pages read on another phone (place 5 saved, `last` 20,
 *      portion 1 not marked): opened, the line on p. 10 → the celebration of portion 1 first, then the question.
 * A level-up sheet pops over anything by design (V.levelUp, not part of these acts): stubbed out here.
 *  13. never two sheets at once: portion 5 marked (place 40) with 1–4 unread, the line on p. 20 → only the
 *      celebration of the pages before it; once it closes, the question about the pages after it; «لأ، شيلهم» takes
 *      portion 5's mark and pp. 21–40, portions 1–2 stay done. The book closed while the celebration shows: no
 *      question after it.
 *
 *   node tests/e2e/where-sheets.js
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
const ctx = {};
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
async function step(name, fn, needs = []) {
  const missing = needs.filter((k) => ctx[k] === undefined);
  if (missing.length) {
    results.push('FAIL');
    return console.log(`FAIL  ${name}  (needs ${missing.join(', ')})`);
  }
  const t0 = Date.now();
  try {
    const d = await fn();
    results.push('PASS');
    console.log(`PASS  ${name}  (${Date.now() - t0} ms)${d ? '  — ' + d : ''}`);
  } catch (e) {
    results.push('FAIL');
    console.log(`FAIL  ${name}  (${Date.now() - t0} ms)\n      ${String((e && e.message) || e).split('\n').slice(0, 8).join('\n      ')}`);
  }
}
async function until(p, what, fn, arg, timeout = 15000) {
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
const closeReader = (p) => p.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
const readerReady = (p) => until(p, 'reader open', () => window.A.R.isOpen() && document.querySelector('.pg canvas'), null, 30000);
const prog = (p, id) => p.evaluate((b) => JSON.parse(JSON.stringify(window.A.D.prog(b) || {})), id);
const doneIds = (pr) => Object.keys(pr.done || {}).filter((k) => pr.done[k]).sort();
const readIn = (p, id, lo, hi) => p.evaluate(([id, lo, hi]) => window.A.U.rangesCountIn(window.A.G.readRanges(window.A.S.books.get(id), window.A.D.prog(id)), lo, hi), [id, lo, hi]);
const placeP = (p, id) => p.evaluate((id) => (((window.A.S.priv && window.A.S.priv.place) || {})[id] || {}).p || 0, id);
/* Read on from page `from` to page `to` the way a member does: a few seconds on each page, then the next one. */
async function readOn(p, from, to) {
  for (let pg = from; pg < to; pg++) {
    await until(p, `5 s on p. ${pg}`, (pg) => window.A.R.current().page === pg && (window.A.R._state().dwell[pg] || 0) >= 5, pg, 20000);
    await p.evaluate((n) => window.A.R.goTo(n), pg + 1);
    await until(p, 'p. ' + (pg + 1), (n) => window.A.R.current().page === n, pg + 1);
  }
}
/* «وقفت هنا» by hand on page pg (its first dot), as a tap on the edge */
async function line(p, id, pg) {
  for (let i = 0; i < 10 && !(await p.$(`.pg[data-p="${pg}"] .pill-edge`)); i++) {
    await p.evaluate((q) => window.A.R.goTo(q), pg);
    await T(600);
  }
  await p.evaluate((q) => document.querySelector(`.pg[data-p="${q}"] .pill-edge`).click(), pg);
  await until(p, 'place ' + pg, ([id, q]) => ((window.A.S.priv.place || {})[id] || {}).p === q && !!window.A.S.priv.place[id].manual, [id, pg]);
}
/* How many sheets are open at once, at most, from now on (the app's list and the open wraps on the screen). */
const watchSheets = (p) =>
  p.evaluate(() => {
    clearInterval(window.__shT);
    window.__sh = { list: 0, dom: 0, seen: [] };
    const look = () => {
      const n = window.A.V.sheets.length;
      const d = document.querySelectorAll('#layers .sheet-wrap.in').length;
      window.__sh.list = Math.max(window.__sh.list, n);
      window.__sh.dom = Math.max(window.__sh.dom, d);
      const k = [...document.querySelectorAll('#layers .sheet-wrap.in .sheet')].map((s) => (s.querySelector('.unread-ask, .out-celeb') || s).className.split(' ').find((c) => /unread-ask|out-celeb|celebrate/.test(c)) || 'other').join('+');
      if (k && window.__sh.seen[window.__sh.seen.length - 1] !== k) window.__sh.seen.push(k);
    };
    new MutationObserver(look).observe(document.getElementById('layers'), { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    window.__shT = setInterval(look, 25);
  });
const sheetsSeen = (p) => p.evaluate(() => JSON.parse(JSON.stringify(window.__sh)));

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a;
  try {
    await step('One member, three 40-page books in five portions of 8 pages', async () => {
      const A = await H.newUser(browser, env, 'wsh-a@test.local', { viewport: { width: 390, height: 844 }, hasTouch: true });
      a = A.page;
      await a.fill('#cn-name', 'حلقة الشيتات');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await a.evaluate(() => (window.A.V.levelUp = () => {})); // pops over anything by design; not these acts
      for (let i = 0; i < 3; i++) {
        await a.evaluate(() => window.A.V.go('books'));
        await T(500);
        await a.locator('[data-act="add-book"]:visible').first().click();
        await a.setInputFiles('#ab-file', PDF);
        await a.waitForSelector('#ab-form', { timeout: 30000 });
        await a.click('#ab-form button.btn.big');
        await a.waitForSelector('#pl-form', { timeout: 30000 });
        await a.fill('#pl-per', '8');
        await a.click('#pl-form .row-btns.end > .btn:last-child');
        await until(a, 'book ' + (i + 1) + ' with a plan', (n) => [...window.A.S.books.values()].filter((x) => (x.wirds || []).length).length === n, i + 1, 20000);
        await closeAll(a);
      }
      ctx.books = await a.evaluate(() => [...window.A.S.books.values()].sort((x, y) => String(x.addedAt).localeCompare(String(y.addedAt))).map((x) => x.id));
      ctx.ws = await a.evaluate((id) => window.A.G.wirds(window.A.S.books.get(id)).map((w) => ({ id: w.id, n: w.n, from: w.from, to: w.to })), ctx.books[2]);
      assert(ctx.ws.length === 5 && ctx.ws[4].from === 33 && ctx.ws[4].to === 40, 'plan: ' + JSON.stringify(ctx.ws));
      return ctx.ws.map((w) => `${w.from}–${w.to}`).join(', ');
    });

    await step('12: read pp. 1 → 8 in one session, the line back on p. 3 → «قريت اللي بعدها؟» names pp. 4–7; «لأ، شيلهم» leaves pp. 1–3 and `last` 3', async () => {
      const id = ctx.books[0];
      await a.evaluate((id) => window.A.R.open(id, { page: 1, read: true }), id);
      await readerReady(a);
      await readOn(a, 1, 8);
      await until(a, 'reading goes on from p. 7', () => window.A.R._state().front === 7);
      const front = await a.evaluate(() => window.A.R._state().front);
      const saved = await placeP(a, id); // the saved place is only written on leaving
      assert(front === 7 && saved < 4, 'before the line: ' + JSON.stringify({ front, saved }));
      await watchSheets(a);
      await line(a, id, 3);
      await a.waitForSelector('.unread-ask [data-un="drop"]', { timeout: 10000 });
      const q = await a.$eval('.unread-ask .out-qt', (e) => e.textContent.trim());
      assert(/ص ٤ /.test(q) && /ص ٧ /.test(q), 'question: ' + q);
      await a.click('.unread-ask [data-un="drop"]');
      await until(a, 'pp. 4–7 off', ([id]) => window.A.U.rangesCountIn(window.A.G.readRanges(window.A.S.books.get(id), window.A.D.prog(id)), 4, 8) === 0, [id]);
      await T(800);
      const pr = await prog(a, id);
      assert(JSON.stringify(pr.seen) === '[[1,3]]' && pr.last === 3, 'after «لأ، شيلهم»: ' + JSON.stringify({ seen: pr.seen, last: pr.last }));
      const sh = await sheetsSeen(a);
      assert(sh.list <= 1 && sh.dom <= 1, 'sheets at once: ' + JSON.stringify(sh));
      ctx.s12 = 1;
      return `${q} → seen ${JSON.stringify(pr.seen)}, last ${pr.last}`;
    }, ['books']);

    await step('12, the control: read on pp. 3 → 6 (reading goes on from p. 5), the line on p. 4 (one page back) → no question', async () => {
      const id = ctx.books[0];
      await closeAll(a);
      await a.evaluate(() => window.A.R.goTo(3));
      await until(a, 'p. 3', () => window.A.R.current().page === 3).catch(async (e) => { throw new Error(e.message + ' ' + JSON.stringify(await a.evaluate(() => ({ cur: window.A.R.current(), st: window.A.R._state() })))); });
      await readOn(a, 3, 6);
      await until(a, 'reading goes on from p. 5', () => window.A.R._state().front === 5);
      await line(a, id, 4);
      await T(2500);
      assert(!(await a.$('.unread-ask')), 'asked for a one-page step');
      await closeReader(a);
      await closeAll(a);
    }, ['s12']);

    await step('12, read on another phone: place 5 saved, pp. 1–20 read and `last` 20; opened (at p. 20), the line on p. 10 → portion 1 marked (its celebration), then asked about pp. 11–20', async () => {
      const id = ctx.books[1];
      await a.evaluate((id) => window.A.D.saveProg(id, (c) => ({ seen: [[1, 20]], last: 20 })), id);
      await a.evaluate((id) => window.A.D.privUpdate((cur) => Object.assign(cur, { place: Object.assign({}, cur.place, { [id]: { p: 5, y: 0.3, at: new Date(Date.now() - 3600e3).toISOString(), manual: true } }) })), id);
      await until(a, 'seeded', ([id]) => ((window.A.S.priv.place || {})[id] || {}).p === 5 && (window.A.D.prog(id) || {}).last === 20, [id]);
      await a.evaluate((id) => window.A.R.open(id), id);
      await readerReady(a);
      await T(800);
      const at = await a.evaluate(() => ({ page: window.A.R.current().page, front: window.A.R._state().front }));
      await watchSheets(a);
      await line(a, id, 10);
      await a.waitForSelector('.sheet .out-celeb', { timeout: 10000 });
      await T(1500);
      assert(!(await a.$('.unread-ask')), 'the question over the celebration');
      await a.evaluate(() => document.querySelector('.sheet .out-celeb .btn.gold[data-close]').click());
      await a.waitForSelector('.unread-ask [data-un="keep"]', { timeout: 10000 });
      const q = await a.$eval('.unread-ask .out-qt', (e) => e.textContent.trim());
      assert(/ص ١١ /.test(q) && /ص ٢٠ /.test(q), 'question: ' + q);
      await a.click('.unread-ask [data-un="keep"]');
      await T(1000);
      assert((await readIn(a, id, 11, 20)) === 10, 'kept pages lost: ' + (await readIn(a, id, 11, 20)));
      const sh = await sheetsSeen(a);
      assert(sh.list <= 1 && sh.dom <= 1, 'sheets at once: ' + JSON.stringify(sh));
      await closeReader(a);
      await closeAll(a);
      return `opened at p. ${at.page} (front ${at.front}); ${sh.seen.join(' → ')}; ${q}`;
    }, ['books']);

    await step('13: portion 5 marked (place 40), 1–4 unread; the line on p. 20 → only the celebration; closed → the question; «لأ، شيلهم» → portion 5 and pp. 21–40 off, 1–2 stay done', async () => {
      const id = ctx.books[2];
      const ws = ctx.ws;
      const seed = (id, ws) => {
        const t = new Date(Date.now() - 60e3).toISOString();
        window.A.D.saveProg(id, () => ({ seen: [], outP: [], last: 40, done: { [ws[4].id]: t }, doneR: { [ws[4].id]: [ws[4].from, ws[4].to] }, doneP: [[ws[4].from, ws[4].to]] }));
        window.A.D.privUpdate((cur) => Object.assign(cur, { place: Object.assign({}, cur.place, { [id]: { p: 40, y: 0.9, at: t, manual: false } }) }));
      };
      await closeAll(a);
      await a.evaluate(([id, ws, src]) => eval(src)(id, ws), [id, ws, seed.toString()]);
      await until(a, 'seeded', ([id, w]) => ((window.A.S.priv.place || {})[id] || {}).p === 40 && !!((window.A.D.prog(id) || {}).done || {})[w], [id, ws[4].id]);
      await a.evaluate((id) => window.A.R.open(id), id);
      await readerReady(a);
      await T(800);
      await watchSheets(a);
      await line(a, id, 20);
      await a.waitForSelector('.sheet .out-celeb', { timeout: 10000 });
      await T(2500); // the question waits while the celebration is open
      let sh = await sheetsSeen(a);
      assert(!(await a.$('.unread-ask')) && sh.list === 1, 'with the celebration open: ' + JSON.stringify(sh));
      const celeb = await a.$eval('.sheet .out-celeb', (e) => e.textContent.replace(/\s+/g, ' ').trim());
      let pr = await prog(a, id);
      assert(JSON.stringify(doneIds(pr)) === JSON.stringify([ws[0].id, ws[1].id, ws[4].id].sort()), 'done after the line: ' + JSON.stringify(doneIds(pr)));
      await H.shot(a, 'wsh-celeb');
      await a.evaluate(() => document.querySelector('.sheet .out-celeb .btn.gold[data-close]').click());
      await a.waitForSelector('.unread-ask [data-un="drop"]', { timeout: 10000 });
      const q = await a.$eval('.unread-ask .out-qt', (e) => e.textContent.trim());
      assert(/ص ٢١ /.test(q) && /ص ٤٠/.test(q), 'question: ' + q);
      await H.shot(a, 'wsh-ask');
      await a.click('.unread-ask [data-un="drop"]');
      await until(a, 'portion 5 unmarked', ([id, w]) => !((window.A.D.prog(id) || {}).done || {})[w], [id, ws[4].id]);
      await T(800);
      pr = await prog(a, id);
      assert(JSON.stringify(doneIds(pr)) === JSON.stringify([ws[0].id, ws[1].id].sort()), 'done: ' + JSON.stringify(doneIds(pr)));
      assert((await readIn(a, id, 21, 40)) === 0, 'pp. 21–40 still read: ' + (await readIn(a, id, 21, 40)));
      assert((await readIn(a, id, 1, 19)) === 19, 'pp. 1–19: ' + (await readIn(a, id, 1, 19)));
      sh = await sheetsSeen(a);
      assert(sh.list <= 1 && sh.dom <= 1, 'two sheets at once: ' + JSON.stringify(sh));
      assert(sh.seen.join(' ').indexOf('out-celeb') < sh.seen.join(' ').indexOf('unread-ask'), 'order: ' + JSON.stringify(sh.seen));
      await closeReader(a);
      await closeAll(a);
      ctx.s13 = 1;
      return `«${celeb.slice(0, 40)}» then «${q}»; sheets at once ≤ ${sh.list}; ${sh.seen.join(' → ')}`;
    }, ['books']);

    await step('13: the book closed while the celebration shows → no question after it', async () => {
      const id = ctx.books[2];
      const ws = ctx.ws;
      await T(1600);
      await a.evaluate(([id, ws]) => {
        const t = new Date(Date.now() - 60e3).toISOString();
        const day = window.A.U.today();
        window.A.D.saveProg(id, () => ({ seen: [], outP: [], ['outP@' + day]: [], last: 40, done: { [ws[4].id]: t }, doneR: { [ws[4].id]: [ws[4].from, ws[4].to] }, doneO: {}, doneP: [[ws[4].from, ws[4].to]] }));
        window.A.D.privUpdate((cur) => Object.assign(cur, { place: Object.assign({}, cur.place, { [id]: { p: 40, y: 0.9, at: t, manual: false } }) }));
      }, [id, ws]);
      await until(a, 'seeded again', ([id, w]) => ((window.A.S.priv.place || {})[id] || {}).p === 40 && Object.keys((window.A.D.prog(id) || {}).done || {}).length === 1, [id, ws[4].id]);
      await a.evaluate((id) => window.A.R.open(id), id);
      await readerReady(a);
      await T(800);
      await watchSheets(a);
      await line(a, id, 24);
      await a.waitForSelector('.sheet .out-celeb', { timeout: 10000 });
      await closeReader(a);
      await until(a, 'closed', () => !window.A.R.isOpen());
      await a.evaluate(() => { const x = document.querySelector('.sheet .out-celeb .btn.gold[data-close]'); if (x) x.click(); });
      await T(3000);
      assert(!(await a.$('.unread-ask')), 'asked after the book was closed');
      const sh = await sheetsSeen(a);
      assert(sh.list <= 1 && sh.dom <= 1, 'sheets at once: ' + JSON.stringify(sh));
      await closeAll(a);
      return sh.seen.join(' → ');
    }, ['s13']);

    const errs = [...(a ? a.__errors : [])].filter((x) => !/favicon|Failed to load resource: the server responded with a status of 404/.test(x));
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
