#!/usr/bin/env node
/*
 * Round 44 «never lose my place» (option A of .ui-climb/notes44/outside-reading.md), on a laptop (1440×900, mouse)
 * against the fake Supabase. Pages read outside the app, then «وقفت هنا» further on:
 *   - G → 50 → right-click «وقفت هنا» → close → Today's button says «كمّل من ص ٥٠» → open it → close → place still 50
 *   - the portion sheet, «خطة اللحاق» and the reading quest open at my place too; a look back into the portion
 *     (a heading, a search hit) moves nothing
 *   - another phone (the same member in a second tab) left open on an older page doesn't pull `last` or a
 *     «وقفت هنا» put further on back
 *   - «كمّل من هنا» / «وقفت هنا» on an earlier page, done by hand, still moves the place back
 *
 *   node tests/e2e/place-keep.js        # PASS/FAIL per step, exit 1 on any FAIL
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
  for (let i = 0; i < 4 && (await sheets(p)); i++) {
    const n = await sheets(p);
    await p.keyboard.press('Escape').then(() => T(300));
    // Escape reaches a sheet only with the focus inside it: the «أول مرة!» celebration that came while this test
    // opened a portion's sheet over it and then the reader keeps none, and stays under the reader. Its own button
    if ((await sheets(p)) >= n) {
      await p.evaluate(() => {
        const s = window.A.V.sheets[window.A.V.sheets.length - 1];
        const x = s && s.el && s.el.querySelector('[data-close]');
        if (x) x.click();
        else if (s) s.close();
      });
      await T(300);
    }
  }
}
const key = (p, k, code) =>
  p.evaluate(([k, code]) => {
    const t = document.activeElement && document.activeElement !== document.body ? document.activeElement : document;
    t.dispatchEvent(new KeyboardEvent('keydown', { key: k, code, bubbles: true, cancelable: true }));
  }, [k, code]);
/** A line of words on the page now showing (screen coords). */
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
    return { p: pg, y: r.top + ((l.t + l.b) / 2) * r.height, xm: r.left + ((l.x0 + l.x1) / 2) * r.width, fy: (l.t + l.b) / 2 };
  }, which);
}
async function placeHere(p) {
  const l = await lineOn(p);
  assert(l, 'no line of words on the page');
  // under load a re-draw can close the right-click card before its «وقفت هنا» item is tapped: open it again
  for (let i = 0; ; i++) {
    await p.mouse.move(l.xm, l.y);
    await p.mouse.click(l.xm, l.y, { button: 'right' });
    try {
      await p.waitForSelector('#rx-bar.ctx [data-do="place"]', { state: 'visible', timeout: 5000 });
      await T(250);
      await p.click('#rx-bar.ctx [data-do="place"]', { timeout: 5000 });
      break;
    } catch (e) {
      if (i >= 2) throw e;
      await p.keyboard.press('Escape').catch(() => {});
      await T(400);
    }
  }
  await until(p, 'place saved', (pg) => { const s = window.A.R._state(); return s.place && s.place.manual && s.place.p === pg; }, l.p);
  return l;
}
async function gotoPage(p, n) {
  // a sheet that comes by itself (the «أول مرة!» celebration after the marks «وقفت هنا» made, late on a busy
  // machine) takes the keys; the tab brought to front may not have the keyboard yet: close it, wait for the
  // focus, press again if it never came
  const focused = () => p.evaluate(() => document.activeElement && document.activeElement.id === 'rd-pgin');
  for (let i = 0; i < 3 && !(await focused()); i++) {
    await closeSheets(p);
    await p.bringToFront();
    await key(p, 'ل', 'KeyG');
    await until(p, 'page box focused', () => document.activeElement && document.activeElement.id === 'rd-pgin', null, 2500).catch(() => {});
  }
  if (!(await focused())) {
    const why = await p.evaluate(() => ({ open: window.A.R.isOpen(), active: document.activeElement && (document.activeElement.id || document.activeElement.tagName), sheets: window.A.V.sheets.length, layers: [...document.querySelectorAll('#layers > *')].map((x) => x.className + ': ' + x.textContent.replace(/\s+/g, ' ').slice(0, 160)).slice(0, 4), hasFocus: document.hasFocus(), hidden: document.hidden, st: window.A.R._state && window.A.R._state() && { b: window.A.R._state().browsing, f: window.A.R._state().front, cur: window.A.R._state().cur } }));
    throw new Error('G did not focus the page box: ' + JSON.stringify(why));
  }
  await p.keyboard.type(String(n));
  await p.keyboard.press('Enter');
  await until(p, 'page ' + n, (n) => window.A.R.current().page === n, n);
  await T(500);
}
async function closeBook(p) {
  await closeSheets(p);
  await p.evaluate(() => window.A.R.isOpen() && window.A.R.close());
  await until(p, 'book closed', () => !window.A.R.isOpen());
}
const opened = (p, pg) => until(p, 'book open at ' + pg, (pg) => window.A.R.isOpen() && window.A.R.current().page === pg && !!document.querySelector(`.pg[data-p="${pg}"] canvas`), pg, 30000);
const mine = (p, b) => p.evaluate((b) => ({ last: (window.A.D.prog(b) || {}).last, place: (window.A.S.priv.place || {})[b] || null }), b);
async function onServer(env, b, me) {
  const pr = ((await env.fake.sql(`select data from public.docs where col = 'prog' and id = $1 and not deleted`, [b + '~' + me]))[0] || {}).data || {};
  const pv = ((await env.fake.sql(`select data from public.docs where col = $1 and id = 'priv' and not deleted`, ['data/users/' + me]))[0] || {}).data || {};
  return { last: pr.last, seen: pr.seen, place: (pv.place || {})[b] || null };
}
async function home(p) {
  await closeSheets(p);
  await p.evaluate(() => window.A.V.go('home'));
  await p.waitForSelector('.hero .btn.cta[data-act="read"]', { timeout: 15000 });
  await T(300);
}
// Under load a page that shared the screen with a second tab can stop drawing frames for a while, and Playwright's
// click then waits for the button to be "stable" forever. Bring the page to the front each try; the last try presses
// the button through the DOM (what is tested is where it opens, not the tap).
async function tapHero(p) {
  const sel = '.hero .btn.cta[data-act="read"]';
  for (let i = 0; ; i++) {
    await closeSheets(p);
    await p.bringToFront();
    try {
      if (i < 2) await p.click(sel, { timeout: 8000 });
      else await p.$eval(sel, (el) => el.click());
      return;
    } catch (e) {
      if (i >= 2) throw e;
    }
  }
}
const heroBtn = (p) => p.evaluate(() => {
  const b = document.querySelector('.hero .btn.cta[data-act="read"]');
  return b && { t: b.textContent.trim(), p: +b.dataset.p, w: b.dataset.wird };
});

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let p;
  try {
    await step('Laptop (1440×900, mouse): a circle, a 120-page book with 8-page portions, none late', async () => {
      const u = await H.newUser(browser, env, 'place@test.local', { viewport: { width: 1440, height: 900 } });
      p = u.page;
      await p.fill('#cn-name', 'حلقة المكان');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'منى');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await p.evaluate(() => window.A.V.go('books'));
      await T(600);
      await p.locator('[data-act="add-book"]:visible').first().click();
      await p.setInputFiles('#ab-file', path.join(H.FIXTURES, 'outline-120.pdf'));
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
        // portion k = pages 8k-7 … 8k, one a day from today: nothing late, portion 1 (pp. 1–8) is mine now
        const wirds = Array.from({ length: 15 }, (_, i) => ({ id: 'w' + (i + 1), n: i + 1, from: i * 8 + 1, to: (i + 1) * 8, start: U.addDays(t, i), due: U.addDays(t, i) }));
        await D.set(`books/${b.id}`, Object.assign({}, V.clean(b), { wirds }));
        return b.id;
      });
      await until(p, 'new plan', (id) => window.A.S.books.get(id).wirds.length === 15, ctx.b);
      ctx.me = await p.evaluate(() => window.A.S.me);
      await home(p);
      const hb = await heroBtn(p);
      assert(/يلا نقرأ/.test(hb.t) && hb.p === 1 && hb.w === '1', 'Today before: ' + JSON.stringify(hb));
      return 'Today: ' + hb.t;
    });

    await step('Today «يلا نقرأ» → G → 50 → right-click «وقفت هنا» → close: place 50 (by hand), last 50 on the server', async () => {
      await tapHero(p);
      await opened(p, 1);
      await T(800);
      await closeSheets(p);
      await gotoPage(p, 50);
      const s0 = await p.evaluate(() => window.A.R._state());
      assert(s0.browsing && s0.front < 50, 'a jump is looking around: ' + JSON.stringify({ b: s0.browsing, f: s0.front }));
      await placeHere(p);
      const s1 = await p.evaluate(() => window.A.R._state());
      assert(s1.front === 50 && !s1.browsing, 'after «وقفت هنا»: ' + JSON.stringify({ b: s1.browsing, f: s1.front }));
      // owner, 2026-12-08: the line marks what is before it (portions 1–6); its celebration comes, then goes
      await until(p, 'portions 1–6 done', (b) => !!(((window.A.D.prog(b) || {}).done || {}).w6), ctx.b, 15000);
      await T(400);
      await closeSheets(p);
      await closeBook(p);
      await until(p, 'last 50 here', (b) => (window.A.D.prog(b) || {}).last === 50, ctx.b);
      const sv = await onServer(env, ctx.b, ctx.me);
      assert(sv.last === 50 && sv.place && sv.place.p === 50 && sv.place.manual, 'server: ' + JSON.stringify(sv));
      ctx.placed = 1;
      return 'server: last ' + sv.last + ', place ' + JSON.stringify(sv.place);
    }, ['b']);

    await step('Today\'s button says «كمّل من ص ٥٠»; it opens at 50 (reading, not looking around); closing keeps 50', async () => {
      await home(p);
      const hb = await heroBtn(p);
      assert(hb.t.includes('كمّل من ص ٥٠') && hb.p === 50, 'Today: ' + JSON.stringify(hb));
      await tapHero(p);
      await opened(p, 50);
      const s = await p.evaluate(() => window.A.R._state());
      assert(s.front === 50 && !s.browsing, 'opened: ' + JSON.stringify({ b: s.browsing, f: s.front, cur: s.cur }));
      await T(2500);
      await closeBook(p);
      await T(1200);
      const m = await mine(p, ctx.b);
      const sv = await onServer(env, ctx.b, ctx.me);
      assert(m.last === 50 && m.place && m.place.p === 50 && m.place.manual, 'here: ' + JSON.stringify(m));
      assert(sv.last === 50 && sv.place && sv.place.p === 50 && sv.place.manual, 'server: ' + JSON.stringify(sv));
      return hb.t;
    }, ['placed']);

    await step('«مستعجل؟», the portion sheet, «خطة اللحاق»-style buttons and the reading quest go on from 50 too', async () => {
      // owner, 2026-12-08: «وقفت هنا» on 50 read what is before it: portions 1–6 (pp. 1–48) done, p. 49 read outside;
      // the portion sheet of portion 7 (mine now, pp. 49–56)
      const dn = await p.evaluate((b) => Object.keys((window.A.D.prog(b) || {}).done || {}).sort(), ctx.b);
      assert(JSON.stringify(dn) === JSON.stringify(['w1', 'w2', 'w3', 'w4', 'w5', 'w6']), 'done before 50: ' + JSON.stringify(dn));
      await p.evaluate((b) => window.A.V.actions.wird({ dataset: { b, w: 'w7' } }), ctx.b);
      await p.waitForSelector('.sheet-wrap .ws-read', { timeout: 6000 });
      const ws = await p.evaluate(() => { const x = document.querySelector('.sheet-wrap .ws-read'); return { t: x.textContent.trim(), p: +x.dataset.p, w: x.dataset.wird }; });
      assert(ws.p === 50 && ws.t.includes('ص ٥٠') && ws.w === '1', 'portion sheet: ' + JSON.stringify(ws)); // data-wird: a portion's button
      await p.click('.sheet-wrap .ws-read');
      await opened(p, 50);
      const s = await p.evaluate(() => window.A.R._state());
      assert(s.front === 50 && !s.browsing, 'from the sheet: ' + JSON.stringify({ b: s.browsing, f: s.front }));
      await closeBook(p);
      // «مستعجل؟ ٥ دقايق بس» carries the same page
      await home(p);
      const q = await p.evaluate(() => { const x = document.querySelector('.hero [data-act="read-quick"]'); return x && { p: +x.dataset.p, w: x.dataset.wird }; });
      assert(q && q.p === 50 && q.w === '1', '«مستعجل؟»: ' + JSON.stringify(q)); // data-wird: a portion's button
      // the helpers every portion button uses (the reading quest's resumeIn and «خطة اللحاق» call G.resumeAt)
      const r = await p.evaluate((id) => { const { G, S } = window.A; const b = S.books.get(id); const w = G.wirds(b)[0]; return { place: G.myPlace(b), at: G.resumeAt(b, w), atIn: G.resumeAt(b, w, false), next: G.resumeAt(b, G.wirds(b)[7]) }; }, ctx.b);
      // portion 8 (pp. 57–64) is ahead of my place: its button opens my place too (round 59, owner 2026-12-10: every
      // way in opens where I am; it said 57 before)
      assert(r.place === 50 && r.at === 50 && r.atIn === 50 && r.next === 50, 'resumeAt: ' + JSON.stringify(r));
      // (the old-style call «portion 1's first page as a portion's button» is gone with portion 1: «وقفت هنا» on 50 marked
      // it done, owner 2026-12-08; resumeAt above still sends its buttons to 50)
      return `sheet «${ws.t}», resumeAt ${JSON.stringify(r)}`;
    }, ['placed']);

    await step('A look back into the portion (a heading, a search hit at p. 3) is looking around: place and last stay 50', async () => {
      await p.evaluate((b) => window.A.R.open(b, { page: 3 }), ctx.b);
      await opened(p, 3);
      const s = await p.evaluate(() => window.A.R._state());
      assert(s.browsing && s.front === 50, 'p. 3: ' + JSON.stringify({ b: s.browsing, f: s.front }));
      await T(1500);
      await closeBook(p);
      await T(1200);
      const sv = await onServer(env, ctx.b, ctx.me);
      assert(sv.last === 50 && sv.place && sv.place.p === 50 && sv.place.manual, 'server: ' + JSON.stringify(sv));
    }, ['placed']);

    await step('Another phone left open on an older page (p. 50) doesn\'t pull `last` or «وقفت هنا» back after the laptop moved on to 70', async () => {
      // the phone: the same member in a second tab, open at 50 (where the place was)
      const p2 = (ctx.p2 = await p.context().newPage());
      await p2.goto(env.siteUrl, { waitUntil: 'load' });
      await p2.waitForSelector('.shell #screen .home', { timeout: 20000 });
      await until(p2, 'phone has my place', (b) => ((window.A.S.priv.place || {})[b] || {}).p === 50 && (window.A.D.prog(b) || {}).last === 50, ctx.b);
      await p2.click('.hero .btn.cta[data-act="read"]');
      await opened(p2, 50);
      // the laptop: G → 70, «وقفت هنا», close
      await p.bringToFront();
      await home(p);
      await tapHero(p);
      await opened(p, 50);
      await gotoPage(p, 70);
      await placeHere(p);
      await closeBook(p);
      await until(p, 'last 70 on the laptop', (b) => (window.A.D.prog(b) || {}).last === 70, ctx.b);
      await until(p2, 'the phone heard 70', (b) => (window.A.D.prog(b) || {}).last === 70 && ((window.A.S.priv.place || {})[b] || {}).p === 70, ctx.b);
      // the phone reads on at its old page: 50 counts on going on to 51, and it saves
      await p2.bringToFront();
      // past the end of my portion a page needs ~10 s before going on counts it
      await until(p2, '11 s read on p. 50', () => (window.A.R._state().dwell[50] || 0) >= 11, null, 25000);
      await p2.evaluate(() => window.A.R.goTo(51));
      await until(p2, 'phone at 51', () => window.A.R.current().page === 51);
      await until(p2, 'page 50 counted', () => window.A.R._state().pending.has(50));
      await p2.evaluate(() => window.A.R.flush());
      await T(800);
      await p2.evaluate(() => window.A.R.close());
      await T(1500);
      const sv = await onServer(env, ctx.b, ctx.me);
      await p2.close();
      await p.bringToFront();
      assert(sv.last === 70, 'last pulled back: ' + JSON.stringify(sv));
      assert(JSON.stringify(sv.seen).includes('50'), "the phone's page 50 was not saved: " + JSON.stringify(sv.seen));
      assert(sv.place && sv.place.p === 70 && sv.place.manual, '«وقفت هنا» pulled back: ' + JSON.stringify(sv.place));
      const m = await mine(p, ctx.b);
      assert(m.last === 70 && m.place && m.place.p === 70, 'laptop: ' + JSON.stringify(m));
      return 'server: last ' + sv.last + ', seen ' + JSON.stringify(sv.seen) + ', place ' + sv.place.p;
    }, ['placed']);
    if (ctx.p2 && !ctx.p2.isClosed()) await ctx.p2.close(); // never left open to save on its own after a failure
    await p.bringToFront();
    await closeBook(p);

    await step('Moving back by hand still works: «وقفت هنا» at 40 → last and place 40; Today then opens at 40', async () => {
      await home(p);
      await tapHero(p);
      await opened(p, 70);
      await gotoPage(p, 40);
      const at = (await placeHere(p)).p; // the line under the pointer: page 40 (or the end of 39 above it)
      assert(at >= 39 && at <= 40, 'placed on ' + at);
      await closeBook(p);
      await until(p, 'last ' + at, ([b, at]) => (window.A.D.prog(b) || {}).last === at, [ctx.b, at]);
      const sv = await onServer(env, ctx.b, ctx.me);
      assert(sv.last === at && sv.place && sv.place.p === at && sv.place.manual, 'server: ' + JSON.stringify(sv));
      await home(p);
      const hb = await heroBtn(p);
      assert(hb.t.includes('كمّل من ص ' + (at === 40 ? '٤٠' : '٣٩')) && hb.p === at, 'Today: ' + JSON.stringify(hb));
      ctx.at = at;
      return hb.t;
    }, ['placed']);

    await step('«كمّل من هنا» on an earlier page moves the place back too (last 30)', async () => {
      await tapHero(p);
      await opened(p, ctx.at);
      await gotoPage(p, 30);
      await p.click('#rd-browse [data-act="browse-here"]');
      await until(p, 'reading from here', () => { const s = window.A.R._state(); return !s.browsing && s.front === s.cur && s.cur >= 29 && s.cur <= 30; });
      const at = await p.evaluate(() => window.A.R._state().front);
      await closeBook(p);
      await until(p, 'last ' + at, ([b, at]) => (window.A.D.prog(b) || {}).last === at, [ctx.b, at]);
      await T(800);
      const sv = await onServer(env, ctx.b, ctx.me);
      assert(sv.last === at && sv.place && sv.place.p === at, 'server: ' + JSON.stringify(sv));
      ctx.at2 = at;
      return 'place and last ' + at;
    }, ['at']);

    await step('English and فصحى: Today\'s button words', async () => {
      const out = [];
      const n = ctx.at2;
      for (const [lang, want] of [['en', 'Continue from p. ' + n], ['ar', 'تابِع من ص ' + (n === 30 ? '٣٠' : '٢٩')]]) {
        await p.evaluate((l) => window.A.L.set(l), lang);
        await home(p);
        const hb = await heroBtn(p);
        assert(hb.t.includes(want), lang + ': ' + hb.t);
        out.push(hb.t);
      }
      await p.evaluate(() => window.A.L.set('eg'));
      return out.join(' | ');
    }, ['at2']);

    // walks 60 (B1, C3): opening an earlier page moves nothing; pages skimmed past after one counted move nothing
    const readOn = async (pg, s) => {
      await until(p, s + ' s on p. ' + pg, ([pg, s]) => (window.A.R._state().dwell[pg] || 0) >= s, [pg, s], 30000);
      await p.evaluate((n) => window.A.R.goTo(n), pg + 1);
      await until(p, 'at ' + (pg + 1), (n) => window.A.R.current().page === n, pg + 1);
    };
    // (three pages: the place then sits after the end of portion 4, pp. 25–32, which «وقفت هنا» on 50 marked done; a
    // place on that end has its own guard, markedEnd)
    await step('Reading on from my place (pp. ' + (ctx.at2 || 30) + '–' + ((ctx.at2 || 30) + 2) + ' counted) leaves a place saved by itself past them', async () => {
      const a = ctx.at2;
      await p.evaluate(() => window.A.L.set('eg'));
      await home(p);
      await tapHero(p);
      await opened(p, a);
      await closeSheets(p);
      await readOn(a, 5);
      await readOn(a + 1, 5);
      await readOn(a + 2, 5);
      await T(2500);
      await closeBook(p);
      await until(p, 'last ' + (a + 2), ([b, n]) => (window.A.D.prog(b) || {}).last === n, [ctx.b, a + 2]);
      await T(1000);
      const sv = await onServer(env, ctx.b, ctx.me);
      assert(sv.last === a + 2 && sv.place && !sv.place.manual && !sv.place.hand && sv.place.p === a + 3, 'server: ' + JSON.stringify(sv));
      ctx.auto = sv.place.p;
      return 'last ' + sv.last + ', place ' + JSON.stringify(sv.place);
    }, ['at2']);

    await step('B1: a page 2 before my place opened (a note, the notebook, the contents) and closed moves neither the place nor «كمّل»', async () => {
      const pl = ctx.auto;
      await p.evaluate(([b, n]) => window.A.R.open(b, { page: n }), [ctx.b, pl - 2]);
      await opened(p, pl - 2);
      const s = await p.evaluate(() => window.A.R._state());
      assert(!s.browsing, 'within 2 pages it is not a look around: ' + JSON.stringify({ b: s.browsing, f: s.front }));
      await T(3000);
      await closeBook(p);
      await T(1500);
      const sv = await onServer(env, ctx.b, ctx.me);
      assert(sv.place && sv.place.p === pl && sv.last === ctx.at2 + 2, 'moved back: ' + JSON.stringify(sv));
      await home(p);
      const hb = await heroBtn(p);
      assert(hb.p === pl, 'Today: ' + JSON.stringify(hb));
      ctx.open = hb.p;
      return hb.t;
    }, ['auto']);

    await step('C3: one page counted, then pages skimmed past (2.5 s each): `last` and the place stop at the page read', async () => {
      const pl = ctx.open;
      await tapHero(p);
      await opened(p, pl);
      await closeSheets(p);
      await readOn(pl, 5); // counts
      for (let pg = pl + 1; pg < pl + 8; pg++) await readOn(pg, 2.5); // front follows, nothing counts
      const s = await p.evaluate(() => window.A.R._state());
      assert(s.front >= pl + 6 && s.reach === pl, 'skimmed: ' + JSON.stringify({ f: s.front, r: s.reach }));
      await closeBook(p);
      await T(1500);
      const sv = await onServer(env, ctx.b, ctx.me);
      assert(sv.last === pl, 'last skimmed on: ' + JSON.stringify(sv));
      assert(sv.place && sv.place.p <= pl + 2, 'place skimmed on: ' + JSON.stringify(sv.place));
      await home(p);
      const hb = await heroBtn(p);
      assert(hb.p >= pl && hb.p <= pl + 1, 'Today: ' + JSON.stringify(hb));
      return 'last ' + sv.last + ', place ' + sv.place.p + ', ' + hb.t;
    }, ['open']);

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
