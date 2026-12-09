#!/usr/bin/env node
/*
 * The three suspected "where am I" bugs of the cleanup council (notes55/cleanup), each through the app's own flows:
 *   1. offline: read from p. 10 to p. 25 with no network, close the book: do Today and the reader still say p. 10?
 *   2. the reader's «خلّصته» banner at a portion's end, then closing: is the place saved back inside the finished
 *      portion (the line a third down the screen) instead of its end?
 *   3. a plan change landing while a new «خلّصته» waits behind another save: does reconcileMine's patch, worked out
 *      before the mark was applied, overwrite the mark?
 * Each step says what is right. A suspect that turns out real stays here as a known failure: the step is skipped
 * with a «KNOWN:» line saying what happened (the suite stays green); once fixed it passes, and the mark can go.
 *
 *   node tests/e2e/where-suspects.js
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
/* A suspect: fn runs the flow and returns {bug, said}. bug → a known failure (SKIP «KNOWN: …»), else PASS. */
async function suspect(name, fn, needs = []) {
  // ONLY=2,3 runs those suspects alone
  const n = (/Suspect (\d)/.exec(name) || [])[1];
  if (process.env.ONLY && !process.env.ONLY.split(',').includes(n)) return console.log(`----  ${name}  (not in ONLY)`);
  const missing = needs.filter((k) => ctx[k] === undefined);
  if (missing.length) {
    results.push('FAIL');
    return console.log(`FAIL  ${name}  (needs ${missing.join(', ')})`);
  }
  const t0 = Date.now();
  try {
    const r = await fn();
    if (r.bug) {
      results.push('KNOWN');
      console.log(`SKIP  ${name}  (${Date.now() - t0} ms)\n      KNOWN: ${r.said}`);
    } else {
      results.push('PASS');
      console.log(`PASS  ${name}  (${Date.now() - t0} ms)  — not a bug: ${r.said}`);
    }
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
const opened = (p, pg) => until(p, 'book open at ' + pg, (pg) => window.A.R.isOpen() && window.A.R.current().page === pg && !!document.querySelector(`.pg[data-p="${pg}"] canvas`), pg, 30000);
const where = (p, b) => p.evaluate((b) => ({ last: (window.A.D.prog(b) || {}).last, local: +window.A.U.store.get('last:' + b, 0), place: ((window.A.S.priv && window.A.S.priv.place) || {})[b] || null, myPlace: window.A.G.myPlace(b) }), b);
async function heroBtn(p) {
  await closeAll(p);
  await p.evaluate(() => window.A.V.go('home'));
  await p.waitForSelector('.hero .btn.cta[data-act="read"]', { timeout: 15000 });
  return p.$eval('.hero .btn.cta[data-act="read"]', (e) => ({ t: e.textContent.replace(/\s+/g, ' ').trim(), p: +e.dataset.p }));
}
/* Read on from page `from` to page `to` the way a member does: a few seconds on each page, then the next one. */
async function readOn(p, from, to) {
  for (let pg = from; pg < to; pg++) {
    await until(p, `5 s on p. ${pg}`, (pg) => window.A.R.current().page === pg && (window.A.R._state().dwell[pg] || 0) >= 5, pg, 20000);
    await p.evaluate((n) => window.A.R.goTo(n), pg + 1);
    await until(p, 'p. ' + (pg + 1), (n) => window.A.R.current().page === n, pg + 1);
  }
}
const prog = (p, id) => p.evaluate((b) => JSON.parse(JSON.stringify(window.A.D.prog(b) || {})), id);
async function onServer(env, b, me) {
  const pr = ((await env.fake.sql(`select data from public.docs where col = 'prog' and id = $1 and not deleted`, [b + '~' + me]))[0] || {}).data || {};
  const pv = ((await env.fake.sql(`select data from public.docs where col = $1 and id = 'priv' and not deleted`, ['data/users/' + me]))[0] || {}).data || {};
  return { last: pr.last, seen: pr.seen, done: pr.done || {}, place: (pv.place || {})[b] || null };
}
// portions of `size` pages over the 40 pages, one a day from today (none late)
const planOf = (size, ends) =>
  `(() => { const { U } = window.A; const t = U.today(); const ends = ${JSON.stringify(ends || null)}; const out = []; let a = 1;
    for (let i = 0; a <= 40; i++) { const z = ends ? ends[i] : Math.min(40, a + ${size} - 1); out.push({ id: 'w' + (i + 1), n: i + 1, from: a, to: z, start: U.addDays(t, i), due: U.addDays(t, i) }); a = z + 1; }
    return out; })()`;

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b;
  try {
    await step('A circle of two (منى adds the book and plans it, سارة reads), three 40-page books', async () => {
      const A = await H.newUser(browser, env, 'ws-a@test.local', { viewport: { width: 390, height: 844 } });
      a = A.page;
      await a.fill('#cn-name', 'حلقة المشتبه');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      ctx.books = [];
      for (let i = 0; i < 3; i++) {
        await a.evaluate(() => window.A.V.go('books'));
        await T(500);
        await a.locator('[data-act="add-book"]:visible').first().click();
        await a.setInputFiles('#ab-file', PDF);
        await a.waitForSelector('#ab-form', { timeout: 30000 });
        await a.click('#ab-form button.btn.big');
        await a.waitForSelector('#pl-form', { timeout: 30000 });
        await a.click('#pl-form .row-btns.end > .btn:last-child');
        await until(a, 'book ' + (i + 1) + ' with a plan', (n) => [...window.A.S.books.values()].filter((x) => (x.wirds || []).length).length === n, i + 1, 20000);
        await closeAll(a);
      }
      ctx.books = await a.evaluate(() => [...window.A.S.books.values()].sort((x, y) => String(x.addedAt).localeCompare(String(y.addedAt))).map((x) => x.id));
      // plans: book 1 two portions (1–30, 31–40); books 2 and 3 four of 10 pages
      const plans = [planOf(0, [30, 40]), planOf(10), planOf(10)];
      for (let i = 0; i < 3; i++) {
        await a.evaluate(async ([id, src]) => { const { S, D, V } = window.A; const wirds = eval(src); await D.set(`books/${id}`, Object.assign({}, V.clean(S.books.get(id)), { wirds })); }, [ctx.books[i], plans[i]]);
      }
      await until(a, 'the plans', (ids) => window.A.S.books.get(ids[0]).wirds.length === 2 && window.A.S.books.get(ids[1]).wirds.length === 4, ctx.books);
      ctx.aUid = await a.evaluate(() => window.A.S.me);
      const cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'ws-b@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 } });
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await b.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await until(b, 'the books', (ids) => ids.every((id) => (window.A.S.books.get(id) || {}).wirds && window.A.S.books.get(id).wirds.length >= 2), ctx.books, 20000);
      ctx.bUid = await b.evaluate(() => window.A.S.me);
      await closeAll(b);
      return ctx.books.join(', ');
    });

    await step('Suspect 1 (bug 9, fixed): read p. 10 → 25 with no network, close: Today and the reader go on from about p. 25, not back at p. 10', async () => {
      const id = ctx.books[0];
      // where I am: «وقفت هنا» on p. 10 (pages 1–9 read), saved; the book's file on this phone (opened once online)
      await a.evaluate((id) => window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd((c.seen || []).concat([[1, 9]]), []), last: 10 })), id);
      await a.evaluate((id) => window.A.D.privUpdate((cur) => Object.assign(cur, { place: Object.assign({}, cur.place, { [id]: { p: 10, y: 0.05, at: new Date().toISOString(), manual: false } }) })), id);
      ctx.hbKey = await a.evaluate(() => 'homeBook:' + window.A.P.circle().id);
      await a.evaluate(([k, id]) => window.A.U.store.set(k, id), [ctx.hbKey, id]);
      let hb = await heroBtn(a);
      assert(hb.p === 10 && hb.t.includes('كمّل من ص ١٠'), 'Today before: ' + JSON.stringify(hb));
      await a.click('.hero .btn.cta[data-act="read"]');
      await opened(a, 10);
      await T(800);
      await a.evaluate(() => window.A.R.close());
      await until(a, 'closed', () => !window.A.R.isOpen());
      await T(1500);
      // no network from here
      await a.context().setOffline(true);
      await until(a, 'offline', () => navigator.onLine === false);
      hb = await heroBtn(a);
      await a.click('.hero .btn.cta[data-act="read"]');
      await opened(a, 10);
      await readOn(a, 10, 25);
      await until(a, '5 s on p. 25', () => (window.A.R._state().dwell[25] || 0) >= 5, null, 20000);
      const inBook = await a.evaluate(() => window.A.R._state().front);
      await a.evaluate(() => window.A.R.close());
      await until(a, 'closed', () => !window.A.R.isOpen());
      await T(2500);
      const w1 = await where(a, id);
      const today = await heroBtn(a);
      await a.click('.hero .btn.cta[data-act="read"]');
      await until(a, 'reader open', () => window.A.R.isOpen(), null, 30000);
      await T(1500);
      const reopened = await a.evaluate(() => window.A.R.current().page);
      await a.evaluate(() => window.A.R.close(true));
      await until(a, 'closed', () => !window.A.R.isOpen());
      const outbox = await a.evaluate(() => (window.A.D.outboxKey ? window.A.U.store.get(window.A.D.outboxKey(), []) : []).map((e) => ({ seen: e.seen, last: e.last })));
      // back online: the outbox sends, and the place heals
      await a.context().setOffline(false);
      await until(a, 'online', () => navigator.onLine !== false);
      await a.evaluate(() => window.A.D.flushOutbox());
      await until(a, 'the outbox sent', (id) => ((window.A.D.prog(id) || {}).last || 0) >= 24, id, 30000).catch(() => {});
      await T(1500);
      const healed = await heroBtn(a);
      const said = `offline, read to p. ${inBook}; after closing: last ${w1.last}, this phone's last: ${w1.local}, place ${w1.place && w1.place.p}, G.myPlace ${w1.myPlace}; Today «${today.t}» (p. ${today.p}); the reader reopened at p. ${reopened}; outbox ${JSON.stringify(outbox)}; back online Today says «${healed.t}» (p. ${healed.p})`;
      assert(outbox.some((e) => e.last >= 24), 'nothing waiting in the outbox: ' + said);
      assert(w1.myPlace >= 24, 'G.myPlace offline: ' + said);
      assert(today.p >= 24 && today.t.includes('كمّل من ص'), 'Today offline: ' + said);
      assert(reopened >= 24, 'the reader offline: ' + said);
      assert(healed.p >= 24 && healed.t.includes('كمّل من ص'), 'Today back online: ' + said);
      ctx.s1 = 1;
      return said;
    }, ['books']);
    if (a) await a.context().setOffline(false).catch(() => {});

    await step('Suspect 1, a move back by hand offline: read on to p. 25, put «وقفت هنا» back on p. 15, close: Today goes on from p. 15, also once sent', async () => {
      const id = ctx.books[0];
      await a.context().setOffline(true);
      await until(a, 'offline', () => navigator.onLine === false);
      await heroBtn(a);
      await a.click('.hero .btn.cta[data-act="read"]');
      await until(a, 'reader open', () => window.A.R.isOpen(), null, 30000);
      await T(1000);
      for (let i = 0; i < 10 && !(await a.$('.pg[data-p="15"] .pill-edge')); i++) {
        await a.evaluate(() => window.A.R.goTo(15));
        await T(600);
      }
      assert(await a.$('.pg[data-p="15"] .pill-edge'), 'no «وقفت هنا» dots on p. 15');
      await a.evaluate(() => document.querySelector('.pg[data-p="15"] .pill-edge').click());
      await T(800);
      await a.evaluate(() => window.A.R.close());
      await until(a, 'closed', () => !window.A.R.isOpen());
      await T(2500);
      const w1 = await where(a, id);
      const outbox = await a.evaluate(() => window.A.U.store.get(window.A.D.outboxKey(), []).map((e) => ({ last: e.last, mv: e.mv })));
      const today = await heroBtn(a);
      await a.context().setOffline(false);
      await until(a, 'online', () => navigator.onLine !== false);
      await a.evaluate(() => window.A.D.flushOutbox());
      await until(a, 'the outbox sent', () => !window.A.U.store.get(window.A.D.outboxKey(), []).length, null, 30000);
      await T(1500);
      const sent = await where(a, id);
      const healed = await heroBtn(a);
      const said = `offline: last ${w1.last}, place ${w1.place && w1.place.p}, G.myPlace ${w1.myPlace}, outbox ${JSON.stringify(outbox)}, Today «${today.t}»; sent: last ${sent.last}, G.myPlace ${sent.myPlace}, Today «${healed.t}»`;
      assert(outbox.some((e) => e.last === 15 && e.mv), 'the move is not waiting: ' + said);
      assert(w1.myPlace === 15 && today.p === 15 && today.t.includes('كمّل من ص ١٥'), 'offline: ' + said);
      assert(sent.last === 15 && healed.p === 15 && healed.t.includes('كمّل من ص ١٥'), 'once sent: ' + said);
      return said;
    }, ['s1']);
    if (a) await a.context().setOffline(false).catch(() => {});

    // (bug 10, fixed: savePlace keeps a place at the end of a portion I marked done while I'm still inside it)
    /* Read on to page `to` - 1, then scroll a little at a time, as a reader does, until the banner «وصلت لآخر الورد n»
       comes (page `to` shows at the foot of the screen), and tap its «خلّصته». */
    const bannerMark = async (id, n, to) => {
      const re = new RegExp('الورد ' + n.toLocaleString('ar-EG'));
      const banner = () => b.evaluate((src) => { const e = document.querySelector('#rd-prompt'); return !!e && !e.hidden && new RegExp(src).test(e.textContent) && !!e.querySelector('[data-act="wird-done"]'); }, re.source);
      let pos = null;
      for (let i = 0; i < 60 && !(await banner()); i++) {
        pos = await b.evaluate((to) => {
          const sc = document.getElementById('rd-scroll');
          if (document.querySelector('.rd.paged')) window.A.R.goTo(to);
          else sc.scrollBy(0, 40);
          const pg = document.querySelector(`.pg[data-p="${to}"]`);
          return { top: pg ? Math.round(pg.getBoundingClientRect().top - sc.getBoundingClientRect().top) : null, h: sc.clientHeight };
        }, to);
        await T(250);
      }
      await until(b, 'the banner «وصلت لآخر الورد ' + n + '»', (src) => { const e = document.querySelector('#rd-prompt'); return !!e && !e.hidden && new RegExp(src).test(e.textContent) && !!e.querySelector('[data-act="wird-done"]'); }, re.source, 5000).catch(async (e) => {
        const s = await b.evaluate(() => { const r = document.querySelector('#rd-prompt'); const st = window.A.R._state(); return { prompt: r && { hidden: r.hidden, t: r.textContent }, cur: st.cur, front: st.front, browsing: st.browsing, onScreen: st.spread.pages }; });
        throw new Error(e.message + ' ' + JSON.stringify(Object.assign(s, { pos })));
      });
      const before = await b.evaluate(() => ({ cur: window.A.R.current().page, front: window.A.R._state().front }));
      await b.click('#rd-prompt [data-act="wird-done"]');
      await until(b, 'portion ' + n + ' done', ([id, w]) => !!(((window.A.D.prog(id) || {}).done || {})[w]), [id, 'w' + n]);
      await until(b, 'the place moved to its end', ([id, to]) => ((window.A.S.priv.place || {})[id] || {}).p === to, [id, to]).catch(() => {});
      return { pos, before, marked: await where(b, id) };
    };
    const closeBook = async (id) => {
      await T(800);
      await closeAll(b);
      const atClose = await b.evaluate(() => ({ cur: window.A.R.current().page, front: window.A.R._state().front }));
      await b.evaluate(() => window.A.R.close());
      await until(b, 'closed', () => !window.A.R.isOpen());
      await T(2000);
      const after = await where(b, id);
      await b.evaluate(([id]) => window.A.U.store.set('homeBook:' + window.A.P.circle().id, id), [id]);
      const today = await heroBtn(b);
      const sv = await onServer(env, id, ctx.bUid);
      return { atClose, after, today, sv };
    };
    await step('Suspect 2: the reader\'s «خلّصته» banner at the end of portion 1 (pp. 1–10), then closing: the place stays at its end and Today goes on at p. 11', async () => {
      const id = ctx.books[1];
      await b.evaluate((id) => window.A.R.open(id, { page: 7, read: true }), id);
      await opened(b, 7);
      await readOn(b, 7, 9);
      await until(b, '5 s on p. 9', () => (window.A.R._state().dwell[9] || 0) >= 5, null, 20000);
      const { pos, before, marked } = await bannerMark(id, 1, 10);
      const { atClose, after, today, sv } = await closeBook(id);
      const said = `p. 10 at ${pos ? pos.top : '?'}px of ${pos ? pos.h : '?'}px; at the banner p. ${before.cur} (front ${before.front}); after «خلّصته» place ${marked.place && marked.place.p}; at closing p. ${atClose.cur} (front ${atClose.front}); after closing place ${after.place && after.place.p} (server ${sv.place && sv.place.p}), last ${after.last}; Today «${today.t}» (p. ${today.p})`;
      ctx.s2 = 1;
      assert(after.place && after.place.p === 10 && sv.place && sv.place.p === 10, 'the place: ' + said);
      assert(today.p === 11 && today.t.includes('كمّل من ص ١١'), 'Today: ' + said);
      // still the place the mark wrote (bug 2: taking the mark off puts back what it replaced)
      assert(after.place.mk === 1 && 'was' in after.place, 'the place the mark wrote: ' + JSON.stringify(after.place));
      return said;
    }, ['books']);

    await step('Suspect 2, taken off: «شيل العلامة» on portion 1 after that puts the place back (none before it: G.myPlace = last)', async () => {
      const id = ctx.books[1];
      const pr0 = await where(b, id);
      await b.evaluate(() => { window.__confirm0 = window.A.V.confirm; window.A.V.confirm = async () => true; });
      try {
        await b.evaluate((id) => window.A.V.unmarkWird(id, 'w1'), id);
      } finally {
        await b.evaluate(() => { window.A.V.confirm = window.__confirm0; });
      }
      await until(b, 'the place the mark wrote gone', (id) => !((window.A.S.priv.place || {})[id]), id);
      const after = await where(b, id);
      assert(after.myPlace === after.last && !(((await prog(b, id)).done || {}).w1), 'after: ' + JSON.stringify({ before: pr0, after }));
      // marked again, for the steps after this one (their banners offer «خلّصته» on one portion only)
      await T(1600);
      await b.evaluate((id) => window.A.V.markWird(id, 'w1'), id);
      await until(b, 'portion 1 done again', (id) => !!(((window.A.D.prog(id) || {}).done || {}).w1), id);
      await T(800);
      await closeAll(b);
      return `place ${pr0.place && pr0.place.p} → none, G.myPlace ${after.myPlace} (last ${after.last})`;
    }, ['s2']);

    await step('Suspect 2, reading on: «خلّصته» at the banner of portion 2 (pp. 11–20), read on to p. 22, close: the place is p. 22', async () => {
      const id = ctx.books[1];
      await b.evaluate((id) => window.A.R.open(id, { page: 17, read: true }), id);
      await opened(b, 17);
      await readOn(b, 17, 19);
      await until(b, '5 s on p. 19', () => (window.A.R._state().dwell[19] || 0) >= 5, null, 20000);
      const { before } = await bannerMark(id, 2, 20);
      await readOn(b, before.cur, 22);
      await until(b, '3 s on p. 22', () => (window.A.R._state().dwell[22] || 0) >= 3, null, 20000);
      const { after, today, sv } = await closeBook(id);
      const said = `at the banner p. ${before.cur} (front ${before.front}); after closing place ${after.place && after.place.p} (server ${sv.place && sv.place.p}); Today «${today.t}» (p. ${today.p})`;
      assert(after.place && after.place.p === 22 && sv.place && sv.place.p === 22, 'the place: ' + said);
      assert(today.p === 22, 'Today: ' + said);
      return said;
    }, ['s2']);

    await step('Suspect 2, page by page: «خلّصته» at the banner of portion 3 (pp. 21–30) right after turning to p. 30, close: Today goes on at p. 31', async () => {
      const id = ctx.books[1];
      const paged = (on) => b.evaluate((on) => { const { U, R } = window.A; U.store.set('readerPrefs', Object.assign({}, U.store.get('readerPrefs', {}), { paged: on })); R.setPagedPref(on, on ? 'paged' : 'scroll'); }, on);
      await paged(true);
      try {
        await b.evaluate((id) => window.A.R.open(id, { page: 28, read: true }), id);
        await opened(b, 28);
        await until(b, 'page by page', () => !!document.querySelector('.rd.paged'), null, 5000);
        await readOn(b, 28, 29);
        await until(b, '5 s on p. 29', () => (window.A.R._state().dwell[29] || 0) >= 5, null, 20000);
        const { before, marked } = await bannerMark(id, 3, 30);
        const { atClose, after, today, sv } = await closeBook(id);
        const said = `at the banner p. ${before.cur} (front ${before.front}); after «خلّصته» place ${marked.place && marked.place.p}; at closing p. ${atClose.cur} (front ${atClose.front}); after closing place ${after.place && after.place.p} (server ${sv.place && sv.place.p}); Today «${today.t}» (p. ${today.p})`;
        assert(after.place && after.place.p === 30 && sv.place && sv.place.p === 30, 'the place: ' + said);
        assert(today.p === 31 && today.t.includes('كمّل من ص ٣١'), 'Today: ' + said);
        return said;
      } finally {
        await paged(false);
      }
    }, ['s2']);

    // (bug 11, fixed: reconcileMine works its patch out inside the save queue)
    await step('Suspect 3: a plan change lands while a new «خلّصته» waits behind another save (slow network): the mark stays', async () => {
      const id = ctx.books[2];
      // سارة marked portion 1 (pp. 1–10) earlier
      await b.evaluate(([id]) => window.A.V.markWird(id, 'w1'), [id]);
      await until(b, 'portion 1 done', (id) => !!(((window.A.D.prog(id) || {}).done || {}).w1), id);
      await T(1800);
      await closeAll(b);
      // a slow network on سارة's phone: every save of her reading progress takes 4 s to answer
      // (each save is written down as it leaves: which portions it marks and which marks it drops)
      const slow = (u) => /\/rpc\/prog_merge/.test(String(u));
      const sent = [];
      let t0 = 0;
      await b.route(slow, async (route) => {
        let x = {};
        try {
          x = route.request().postDataJSON() || {};
        } catch (e) {}
        if (x.p_id === id + '~' + ctx.bUid) {
          if (!t0) t0 = Date.now();
          const drop = (x.p_drop || []).filter((d) => d[0] === 'done').map((d) => d[1]);
          sent.push(`@${((Date.now() - t0) / 1000).toFixed(1)}s ${x.p_patch && x.p_patch.done ? 'done=' + Object.keys(x.p_patch.done).sort().join('+') : x.p_ranges && x.p_ranges.seen ? 'seen' : 'other'}${drop.length ? ' drop ' + drop.join('+') : ''}`);
        }
        await T(4000);
        await route.continue().catch(() => {});
      });
      // watch portion 3's mark on her phone
      await b.evaluate((id) => {
        window.__w3 = [];
        let was = null;
        window.__w3T = setInterval(() => {
          const now = !!(((window.A.D.prog(id) || {}).done || {}).w3);
          if (now !== was) window.__w3.push([Date.now(), now]), (was = now);
        }, 50);
      }, id);
      // 1) a save already on its way (the reader closing: a page read), 2) «خلّصته» on portion 3 right after it,
      // 3) منى makes portion 1 two pages longer (the rest move on) at the same moment
      await b.evaluate((id) => { window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd((c.seen || []).concat([[11, 11]]), []), last: 11 })).catch(() => {}); }, id);
      await b.evaluate((id) => { window.__mark = window.A.V.markWird(id, 'w3').then(() => 'ok', (e) => 'failed: ' + (e && e.message)); }, id);
      await a.evaluate(async ([id, src]) => { const { S, D, V } = window.A; const wirds = eval(src); await D.set(`books/${id}`, Object.assign({}, V.clean(S.books.get(id)), { wirds })); }, [id, planOf(0, [12, 20, 30, 40])]);
      await until(b, 'the new plan on سارة\'s phone', (id) => window.A.S.books.get(id).wirds[0].to === 12, id);
      // every save answered, and the reconcile pass done
      await T(18000);
      const mark = await b.evaluate(() => window.__mark);
      await b.unroute(slow);
      await T(3000);
      const pr = await prog(b, id);
      const sv = await onServer(env, id, ctx.bUid);
      const seen = await b.evaluate(() => { clearInterval(window.__w3T); const t0 = (window.__w3[0] || [0])[0]; return window.__w3.map(([t, v]) => `${v ? 'on' : 'off'}@${((t - t0) / 1000).toFixed(1)}s`).join(' '); });
      await closeAll(b);
      const said = `markWird ${mark}; saves sent: ${sent.join(', ')}; portion 3's mark on her phone: ${seen}; now done here ${JSON.stringify(Object.keys(pr.done || {}).sort())}, on the server ${JSON.stringify(Object.keys(sv.done).sort())}`;
      ctx.s3 = 1;
      // portion 3 stays, and portion 1 (now pp. 1–12) is covered by the pages of portions 1 and 2, so it stays too
      assert(mark === 'ok', said);
      assert(pr.done && pr.done.w3 && sv.done.w3, 'portion 3 lost: ' + said);
      assert(pr.done.w1 && sv.done.w1, 'portion 1 lost: ' + said);
      return said;
    }, ['books']);

    await step('Suspect 3, the control: the same slow saves and «خلّصته» (portion 4) with no plan change keep the mark', async () => {
      const id = ctx.books[2];
      await T(1800);
      const slow = (u) => /\/rpc\/prog_merge/.test(String(u));
      await b.route(slow, async (route) => {
        await T(4000);
        await route.continue().catch(() => {});
      });
      await b.evaluate((id) => { window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd((c.seen || []).concat([[12, 12]]), []), last: 12 })).catch(() => {}); }, id);
      await b.evaluate((id) => { window.__mark = window.A.V.markWird(id, 'w4').then(() => 'ok', (e) => 'failed: ' + (e && e.message)); }, id);
      await T(14000);
      await b.unroute(slow);
      await T(2000);
      const pr = await prog(b, id);
      const sv = await onServer(env, id, ctx.bUid);
      await closeAll(b);
      assert(pr.done && pr.done.w4 && sv.done.w4, 'portion 4 lost without a plan change: ' + JSON.stringify({ here: pr.done, server: sv.done }));
      return `done here ${JSON.stringify(Object.keys(pr.done).sort())}, on the server ${JSON.stringify(Object.keys(sv.done).sort())}`;
    }, ['s3']);

    const errs = [...(a ? a.__errors : []), ...(b ? b.__errors : [])].filter((x) => !/favicon|Failed to load resource|ERR_INTERNET_DISCONNECTED|Failed to fetch|NetworkError|websocket|realtime|offline/i.test(x));
    await step('No page errors (other than the ones from being offline on purpose)', async () => assert(!errs.length, errs.slice(0, 5).join('\n')));
  } catch (e) {
    console.log('ERROR', e && e.stack);
    results.push('FAIL');
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fails = results.filter((r) => r === 'FAIL').length;
  const known = results.filter((r) => r === 'KNOWN').length;
  console.log(`\n==== ${results.length - fails - known} passed, ${fails} failed, ${known} skipped (KNOWN)`);
  process.exit(fails ? 1 : 0);
})();
