#!/usr/bin/env node
/*
 * Places stuck from before the fix of «خلّصته» taken off (round 58, task «heal»; .ui-climb/notes58/heal/report.md).
 * Before c428b19 a «خلّصته» on a portion past my place moved the place to the portion's end without `mk`/`was`; taking
 * the mark off left it there (Today «كمّل من ص ٤٠» though I read to 25). V.placeHealStep removes such a place once per
 * phone, circle and member, so G.place falls back to prog.last, and leaves every other place alone.
 *
 * A 40-page book, portions of 10 pages (w3 = pp. 21–30 is today's). Each case writes the progress and the place
 * through the app (so they are on the server), forgets the one-time step on this phone, reloads, waits for the step
 * to finish and reads the place back here and on the server:
 *   healed: the old mark's place (40, y 0, after the mark shipped, w4's mark taken off, last 25, 26–40 unread); the
 *           same with last 37 (3 pages short)
 *   kept:   the step already done on this phone; put by hand (`manual`, `hand`); a line on the page (y, x); written
 *           before placeToMark shipped; a new mark's place (`mk`); no mark taken off there; w4 marked again; last 38
 *           (2 pages short: a place the reader saves itself); pages read up to it; pages read outside the app there
 *
 *   node tests/e2e/place-heal.js        # PASS/FAIL per step, exit 1 on any FAIL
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
const sheets = (p) => p.evaluate(() => window.A.V.sheets.length);
async function closeSheets(p) {
  for (let i = 0; i < 3 && (await sheets(p)); i++) await p.keyboard.press('Escape').then(() => T(300));
}
async function onServer(env, b, me) {
  const pr = ((await env.fake.sql(`select data from public.docs where col = 'prog' and id = $1 and not deleted`, [b + '~' + me]))[0] || {}).data || {};
  const pv = ((await env.fake.sql(`select data from public.docs where col = $1 and id = 'priv' and not deleted`, ['data/users/' + me]))[0] || {}).data || {};
  return { last: pr.last, done: pr.done || {}, autoOff: pr.autoOff || {}, place: (pv.place || {})[b] || null };
}
const healKey = (p) => p.evaluate(() => `placeHeal:${window.A.P.circle().id}:${window.A.S.me}`);
const heroBtn = (p) =>
  p.evaluate(() => {
    const b = document.querySelector('.hero .hero-acts [data-act="read"]');
    return b && { t: b.textContent.trim(), p: b.dataset.p ? +b.dataset.p : null };
  });
async function home(p) {
  await closeSheets(p);
  await p.evaluate(() => window.A.V.go('home'));
  await p.waitForSelector('.hero .hero-acts [data-act="read"]', { timeout: 15000 });
  await T(300);
}

const W = (...ids) => Object.fromEntries(ids.map((id) => [id, new Date(Date.now() - 3600e3).toISOString()]));
const R = (...ids) => Object.fromEntries(ids.map((id) => [id, [(+id.slice(1) - 1) * 10 + 1, +id.slice(1) * 10]]));
// read 1–25, portions 1–2 marked, «خلّصته» on portion 4 (31–40) by mistake then taken off (autoOff, as V.unmarkWird)
const BASE = () => ({ seen: [[1, 25]], done: W('w1', 'w2'), doneR: R('w1', 'w2'), doneP: [[1, 20]], last: 25, autoOff: { w4: [31, 40] }, outP: [] });
// the place old placeToMark wrote
const OLD = () => ({ p: 40, y: 0, at: new Date(Date.now() - 1800e3).toISOString(), manual: false });

/** Write the progress and the place through the app, check the server has them, then reload with the one-time step
 *  forgotten (unless keep) and wait until it has run. Returns {here, server}. */
async function run(env, p, prog, place, keep = false) {
  const b = ctx.b, me = ctx.me;
  await p.evaluate(
    async ([b, prog, place]) => {
      const { D } = window.A;
      await D.saveProg(b, () => prog);
      await D.privUpdate((cur) => Object.assign(cur, { place: Object.assign({}, cur.place, { [b]: place }) }));
    },
    [b, prog, place],
  );
  for (let i = 0; ; i++) {
    const sv = await onServer(env, b, me);
    if (sv.place && sv.place.p === place.p && sv.place.y === place.y && sv.last === prog.last) break;
    if (i > 50) throw new Error('state never reached the server: ' + JSON.stringify(sv));
    await T(200);
  }
  const k = await healKey(p);
  if (!keep) await p.evaluate((k) => window.A.U.store.del(k), k);
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('.shell #screen', { timeout: 30000 });
  await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
  await until(p, 'the heal step done', (k) => !!window.A.U.store.get(k, null), k, 20000);
  await T(400);
  const here = await p.evaluate((b) => ({ place: (window.A.S.priv.place || {})[b] || null, myPlace: window.A.G.myPlace(b) }), b);
  const server = await onServer(env, b, me);
  return { here, server };
}
const healed = (r) => !r.here.place && !r.server.place && r.here.myPlace === r.server.last;
const kept = (r, p) => r.here.place && r.here.place.p === p && r.server.place && r.server.place.p === p && r.here.myPlace === p;

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let p;
  try {
    await step('A circle, a 40-page book, portions of 10 pages (portion 3 today)', async () => {
      const u = await H.newUser(browser, env, 'heal@example.com', { viewport: { width: 412, height: 915 } });
      p = u.page;
      await p.fill('#cn-name', 'حلقة المكان');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'ندى');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await p.evaluate(() => window.A.V.go('books'));
      await T(600);
      await p.locator('[data-act="add-book"]:visible').first().click();
      await p.setInputFiles('#ab-file', path.join(H.FIXTURES, 'arabic-40.pdf'));
      await p.waitForSelector('#ab-form', { timeout: 30000 });
      await p.click('#ab-form .bk-lang .sp:has(input[value="ar"])');
      await p.click('#ab-form button.btn.big');
      await p.waitForSelector('#pl-form', { timeout: 30000 });
      await p.click('#pl-form .row-btns.end > .btn:last-child');
      await until(p, 'book with a plan', () => [...window.A.S.books.values()].some((b) => (b.wirds || []).length), null, 20000);
      await closeSheets(p);
      ctx.b = await p.evaluate(async () => {
        const { S, D, U, V } = window.A;
        const b = [...S.books.values()][0];
        const t = U.today();
        const wirds = Array.from({ length: 4 }, (_, i) => ({ id: 'w' + (i + 1), n: i + 1, from: i * 10 + 1, to: (i + 1) * 10, start: U.addDays(t, i - 2), due: U.addDays(t, i - 2) }));
        await D.set(`books/${b.id}`, Object.assign({}, V.clean(b), { wirds }));
        return b.id;
      });
      await until(p, 'new plan', (id) => window.A.S.books.get(id).wirds.length === 4, ctx.b);
      ctx.me = await p.evaluate(() => window.A.S.me);
      const k = await healKey(p);
      await until(p, 'the step ran once with nothing to heal', (k) => !!window.A.U.store.get(k, null), k, 20000);
      return 'book ' + ctx.b;
    });

    await step('Stuck: place 40 from an old «خلّصته» on portion 4, the mark taken off, read to 25 → place removed here and on the server; Today «كمّل من ص ٢٥»', async () => {
      const r = await run(env, p, BASE(), OLD());
      assert(healed(r), JSON.stringify(r));
      assert(r.here.myPlace === 25, 'myPlace ' + r.here.myPlace);
      await home(p);
      const hb = await heroBtn(p);
      assert(hb && /كمّل من ص ٢٥/.test(hb.t) && hb.p === 25, 'Today: ' + JSON.stringify(hb));
      const at = await p.evaluate((b) => window.A.G.openAt(b, window.A.G.wirds(window.A.S.books.get(b))[2]), ctx.b);
      assert(at.p === 25 && at.cont, 'openAt ' + JSON.stringify(at));
      ctx.healed = 1;
      return 'Today: ' + hb.t + ', server place ' + JSON.stringify(r.server.place);
    }, ['b']);

    await step('Once per phone: the same stuck place written again after the step ran → stays (40)', async () => {
      const r = await run(env, p, BASE(), OLD(), true);
      assert(kept(r, 40), JSON.stringify(r));
      await home(p);
      const hb = await heroBtn(p);
      assert(hb && /كمّل من ص ٤٠/.test(hb.t), 'Today: ' + JSON.stringify(hb));
      return 'Today: ' + hb.t;
    }, ['healed']);

    const KEEP = [
      ['put by hand («وقفت هنا», manual)', BASE(), Object.assign(OLD(), { manual: true })],
      ['moved on purpose («كمّل من هنا», hand)', BASE(), Object.assign(OLD(), { hand: true })],
      ['a line on the page (y 0.3)', BASE(), Object.assign(OLD(), { y: 0.3 })],
      ['zoomed in (x)', BASE(), Object.assign(OLD(), { x: 0.5 })],
      ['written before placeToMark shipped (2026-12-08 10:00 UTC)', BASE(), Object.assign(OLD(), { at: '2026-12-08T10:00:00.000Z' })],
      ['a new mark\'s place (mk, was)', BASE(), Object.assign(OLD(), { mk: 1, was: 0 })],
      ['no mark taken off there (no autoOff)', Object.assign(BASE(), { autoOff: {} }), OLD()],
      ['portion 4 marked again', Object.assign(BASE(), { done: W('w1', 'w2', 'w4'), doneR: R('w1', 'w2', 'w4'), doneP: [[1, 20], [31, 40]] }), OLD()],
      ['last 38 (2 pages short: a place the reader saves itself)', Object.assign(BASE(), { last: 38 }), OLD()],
      ['pages 36–40 read in the app', Object.assign(BASE(), { seen: [[1, 25], [36, 40]] }), OLD()],
      ['pages 31–35 read outside the app', Object.assign(BASE(), { outP: [[31, 35]] }), OLD()],
    ];
    for (const [what, prog, place] of KEEP)
      await step('Kept: ' + what, async () => {
        const r = await run(env, p, prog, place);
        assert(kept(r, 40), JSON.stringify(r));
        return 'place ' + JSON.stringify(r.server.place);
      }, ['healed']);

    await step('Healed: last 37 (3 pages short) → place removed, myPlace 37', async () => {
      const r = await run(env, p, Object.assign(BASE(), { last: 37 }), OLD());
      assert(healed(r) && r.here.myPlace === 37, JSON.stringify(r));
      return 'myPlace ' + r.here.myPlace;
    }, ['healed']);

    if (p) {
      const errs = (p.__errors || []).filter((e) => !/favicon|ERR_ABORTED|404/.test(e));
      await step('No page errors', async () => assert(!errs.length, errs.slice(0, 5).join('\n')));
    }
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fails = results.filter((r) => r.status === 'FAIL').length;
  const skips = results.filter((r) => r.status === 'SKIP').length;
  console.log(`\n==== ${results.length - fails - skips} passed, ${fails} failed, ${skips} skipped`);
  process.exit(fails || skips ? 1 : 0);
})();
