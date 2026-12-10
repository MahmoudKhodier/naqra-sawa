#!/usr/bin/env node
/*
 * The usage counter, per person (site/js/usage.js, supabase/migrations/20261209000000_usage.sql; spec
 * .ui-climb/notes56/dashboard/spec.md Part A1):
 *  1. a member throws something and opens the quests: both wait on the phone as counts
 *  2. a key that is not in the closed list (a book's title) changes nothing
 *  3. Use.flush(true): one usage_add call, the box is empty after it, the rows are on the server under the member's uid
 *  4. a second throw adds up on the same row; a box in the earlier [n, first] shape is still sent as counts
 *  5. no owner's sheet: «بيانات الحلقة» has no «إيه اللي بيتستخدم؟», and usage_read is gone from the server
 *  6. Settings › «عن التطبيق»: the switch in all three languages and its help; off empties the box (and an
 *     old useMo box) and counts nothing
 *  7. offline: uses wait; back online (the 6-hour gate reset) one call sends them
 *  8. a database without the RPC (404 PGRST202): no toast, no console error, `useWait` set, the next try makes no call
 *  9. sub-views (round 59): the circle's tab, the book page's tab, a settings page: each change once; re-draws, the
 *     same tab again and the same screen asked for again count nothing
 * 10. the reader: «ظلّل» on (off counts nothing), the B shortcut (+ its bookmark), the page colour (once), the view
 * 11. the boss: a tap skips the replay (skip + tap); a replay left alone counts its end
 * 12. the new keys reach the server under the owner's uid; th.light went once with app.open; the list holds ≤ 120 keys
 *
 *   node tests/e2e/usage.js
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
async function step(name, fn) {
  const t0 = Date.now();
  try {
    const d = await fn();
    results.push('PASS');
    console.log(`PASS  ${name}  (${Date.now() - t0} ms)${d ? '  — ' + d : ''}`);
  } catch (e) {
    results.push('FAIL');
    console.log(`FAIL  ${name}\n      ${String((e && e.message) || e).split('\n').slice(0, 25).join('\n      ')}`);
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
// this phone's waiting counts for the open circle: {day: {key: n}} (null when the box is empty)
const queue = (p) => p.evaluate(() => {
  const k = `qs:useQ:${window.A.P.circle().id}:${window.A.S.me}`;
  const v = localStorage.getItem(k);
  return v == null ? null : JSON.parse(v);
});
const today = (p) => p.evaluate(() => window.A.U.today());
const closeAll = (p) => p.evaluate(() => { while (window.A.V.sheets.length) window.A.V.sheets[window.A.V.sheets.length - 1].close(); });
const calls = (env, uid, from) => env.fake.queries.filter((q) => (!from || q.at >= from) && q.kind === 'rpc' && q.fn === 'usage_add' && (!uid || q.uid === uid));
const resetGate = (p) => p.evaluate(() => localStorage.removeItem(`qs:useAt:${window.A.P.circle().id}:${window.A.S.me}`));

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, ctxB, aUid, bUid, cid;
  try {
    await step('Setup: an owner and one member, both counting', async () => {
      const A = await H.newUser(browser, env, 'ua@test.local', { viewport: { width: 390, height: 844 }, usage: true });
      a = A.page;
      await a.fill('#cn-name', 'حلقة العدّ');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'ub@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 }, usage: true });
      b = B.page;
      ctxB = B.context;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(a, 'two members', () => window.A.S.members.size === 2);
      aUid = await a.evaluate(() => window.A.S.me);
      bUid = await b.evaluate(() => window.A.S.me);
      for (const pg of [a, b]) await pg.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      // each phone sends «فتح التطبيق» once the app has caught up (4 s after its start)
      await until(b, 'caught up', () => window.A.D.fresh(), null, 15000);
      const t0 = Date.now();
      while (Date.now() - t0 < 15000 && !(calls(env, aUid).length && calls(env, bUid).length)) await T(250);
      assert(calls(env, aUid).length === 1 && calls(env, bUid).length === 1, `start sends: owner ${calls(env, aUid).length}, member ${calls(env, bUid).length}`);
      const r = await env.fake.sql(`select uid::text as uid, n from public.usage where circle_id = $1 and key = 'app.open' order by uid`, [cid]);
      const want = [{ uid: aUid, n: 1 }, { uid: bUid, n: 1 }].sort((x, y) => (x.uid < y.uid ? -1 : 1));
      assert(JSON.stringify(r) === JSON.stringify(want), 'app.open on the server: ' + JSON.stringify(r));
      return 'app.open: one row per member';
    });

    let mark = '';
    await step('1. The member throws something and opens the quests: both wait as counts', async () => {
      await b.evaluate(() => window.A.D.addPagesToday(10));
      await until(b, 'sheets to throw', () => window.A.Play.coins() >= 2);
      mark = new Date().toISOString();
      await b.evaluate((to) => window.A.Play.throwAt(to, 'tomato'), aUid);
      await until(b, 'the throw saved', () => window.A.S.throws.size === 1);
      await b.evaluate(() => window.A.V.actions.quests());
      await b.waitForSelector('.sheet');
      await closeAll(b);
      const q = await queue(b);
      const d = (q || {})[await today(b)] || {};
      assert(d.throw === 1, 'throw: ' + JSON.stringify(q));
      assert(d['quests.open'] === 1, 'quests.open: ' + JSON.stringify(q));
      assert(!(await b.evaluate(() => Object.keys(localStorage).some((k) => /^qs:useMo:/.test(k)))), 'a useMo box was made');
      assert(!calls(env, bUid, mark).length, 'sent before 6 hours: ' + calls(env, bUid, mark).length);
      return JSON.stringify(d);
    });

    await step('2. A key outside the closed list (a book title) changes nothing', async () => {
      const before = JSON.stringify(await queue(b));
      await b.evaluate(() => { window.A.Use.hit('book.' + 'عنوان'); window.A.Use.hit('Throw'); window.A.Use.hit('throw ' + 'x'); });
      const after = JSON.stringify(await queue(b));
      assert(before === after, `changed: ${before} → ${after}`);
    });

    await step('3. Use.flush(true): one usage_add call, the box empty after it, the rows on the server under the uid', async () => {
      mark = new Date().toISOString();
      await b.evaluate(() => window.A.Use.flush(true));
      const c = calls(env, bUid, mark);
      assert(c.length === 1, 'calls: ' + c.length);
      const day = await today(b);
      const sent = c[0].args.p_days[day] || {};
      assert(sent.throw === 1 && sent['quests.open'] === 1, 'sent: ' + JSON.stringify(c[0].args));
      assert((await queue(b)) === null, 'box left: ' + JSON.stringify(await queue(b)));
      const r = await env.fake.sql(`select uid::text as uid, key, n from public.usage where circle_id = $1 and key in ('throw', 'quests.open') order by key`, [cid]);
      assert(JSON.stringify(r) === JSON.stringify([{ uid: bUid, key: 'quests.open', n: 1 }, { uid: bUid, key: 'throw', n: 1 }]), 'rows: ' + JSON.stringify(r));
      return Object.keys(sent).join(', ');
    });

    await step('4. A second throw adds up on the same row; an earlier [n, first] box still goes as counts', async () => {
      await b.evaluate((to) => window.A.Play.throwAt(to, 'tomato'), aUid);
      await until(b, 'the second throw saved', () => window.A.S.throws.size === 2);
      const q = await queue(b);
      const day = await today(b);
      const d = (q || {})[day] || {};
      assert(d.throw === 1, 'throw: ' + JSON.stringify(q));
      // a box an earlier build kept: {day: {key: [n, first]}}
      await b.evaluate((dy) => {
        const k = `qs:useQ:${window.A.P.circle().id}:${window.A.S.me}`;
        const v = JSON.parse(localStorage.getItem(k));
        v[dy].poke = [2, 1];
        localStorage.setItem(k, JSON.stringify(v));
      }, day);
      mark = new Date().toISOString();
      await b.evaluate(() => window.A.Use.flush(true));
      const c = calls(env, bUid, mark);
      assert(c.length === 1, 'calls: ' + c.length);
      assert(c[0].args.p_days[day].poke === 2, 'old shape sent as: ' + JSON.stringify(c[0].args.p_days));
      const r = await env.fake.sql(`select key, n from public.usage where circle_id = $1 and uid = $2 and key in ('throw', 'poke') order by key`, [cid, bUid]);
      assert(JSON.stringify(r) === JSON.stringify([{ key: 'poke', n: 2 }, { key: 'throw', n: 2 }]), 'on the server: ' + JSON.stringify(r));
      await env.fake.sql(`delete from public.usage where circle_id = $1 and key = 'poke'`, [cid]);
      return 'throw n 2, poke 2';
    });

    await step('5. No owner\'s sheet: «بيانات الحلقة» has no «إيه اللي بيتستخدم؟», usage_read is gone', async () => {
      await closeAll(a);
      // the owner was thrown at (steps 1 and 4): that scene shows once over everything, so see it out first
      await a.evaluate(() => { window.A.V.go('home'); window.A.V.celebrate(); });
      if (await a.waitForSelector('.pl-scene', { timeout: 8000 }).catch(() => null)) {
        await a.waitForSelector('.pl-sc-acts:not([hidden]) [data-ok]', { timeout: 10000 });
        await a.click('.pl-sc-acts [data-ok]');
        await until(a, 'the scene gone', () => !document.querySelector('.pl-scene'), null, 8000);
      }
      await a.evaluate(() => window.A.V.actions['edit-circle']());
      await a.waitForSelector('.sheet [data-act="days-off"]');
      assert(!(await a.$('.sheet .ec-use, .sheet [data-act="usage-sheet"]')), 'the row is still there');
      assert(await a.evaluate(() => !window.A.Use.sheet && !window.A.Use.rowHtml && !window.A.V.actions['usage-sheet']), 'the sheet code is still there');
      assert(await a.evaluate(() => ![...document.styleSheets].some((x) => /usage\.css/.test(x.href || ''))), 'usage.css still loaded');
      await closeAll(a);
      const err = await a.evaluate(async (c) => {
        const r = await window.A.P.sb().rpc('usage_read', { p_circle: c, p_from: '2026-01-01', p_to: '2026-02-01' });
        return r.error ? r.error.code || 'error' : 'answered';
      }, cid);
      assert(err !== 'answered', 'usage_read answered the owner');
      return 'usage_read: ' + err;
    });

    await step('6. Settings › «عن التطبيق»: the switch in three languages; off empties the box and counts nothing', async () => {
      const words = {};
      for (const [l, want] of [['eg', 'ساعدنا نحسّن التطبيق'], ['en', 'Help improve the app'], ['ar', 'ساعدنا في تحسين التطبيق']]) {
        await b.evaluate((x) => { window.A.L.set(x); window.A.V.go('settings', { g: 'app' }); }, l);
        await b.waitForSelector('.set-app #set-usage', { timeout: 8000 });
        const t = await b.evaluate(() => document.querySelector('#set-usage').closest('.set-row').querySelector('.set-tl').textContent.replace(/[؟?]/g, '').trim());
        assert(t === want, `${l}: «${t}»`);
        words[l] = t;
      }
      await b.evaluate(() => { window.A.L.set('eg'); window.A.V.go('settings', { g: 'app' }); });
      await b.waitForSelector('.set-app #set-usage');
      assert(await b.$eval('#set-usage', (e) => e.checked), 'not on by default');
      // its help behind «؟»
      await b.click('.set-app [data-act="set-help"][data-h="usage"]');
      await b.waitForSelector('.sheet .lead');
      const help = await b.textContent('.sheet .sh-body');
      assert(/نهتم بإيه/.test(help) && /على حسابك/.test(help) && /ملاحظاتك/.test(help), 'help: ' + help);
      await closeAll(b);
      await b.evaluate(() => window.A.Use.hit('rx'));
      assert((await queue(b)) !== null, 'nothing queued before turning off');
      // a first-use box an earlier build kept goes too
      await b.evaluate(() => localStorage.setItem(`qs:useMo:${window.A.P.circle().id}:${window.A.S.me}`, JSON.stringify({ mo: '2026-12', k: { rx: 1 } })));
      await b.click('label.switch:has(#set-usage)');
      await until(b, 'off', () => window.A.Use.on() === false);
      const left = await b.evaluate(() => Object.keys(localStorage).filter((k) => /^qs:use(Q|Mo):/.test(k)));
      assert(!left.length, 'boxes left: ' + left.join(', '));
      await b.evaluate((to) => window.A.Play.throwAt(to, 'tomato'), aUid);
      await until(b, 'the third throw saved', () => window.A.S.throws.size === 3);
      assert((await queue(b)) === null, 'counted while off: ' + JSON.stringify(await queue(b)));
      mark = new Date().toISOString();
      await b.evaluate(() => window.A.Use.flush(true));
      assert(!calls(env, bUid, mark).length, 'sent while off');
      await b.click('label.switch:has(#set-usage)');
      await until(b, 'on again', () => window.A.Use.on() === true);
      return Object.values(words).join(' / ');
    });

    await step('7. Offline: uses wait; back online with the 6-hour gate reset, one call sends them', async () => {
      await ctxB.setOffline(true);
      await until(b, 'offline', () => navigator.onLine === false);
      await b.evaluate(() => { for (let i = 0; i < 3; i++) window.A.Use.hit('poke'); });
      mark = new Date().toISOString();
      await b.evaluate(() => window.A.Use.flush(true));
      assert(!calls(env, bUid, mark).length, 'sent while offline');
      const d = ((await queue(b)) || {})[await today(b)] || {};
      assert(d.poke === 3, 'poke: ' + JSON.stringify(d));
      await resetGate(b);
      await ctxB.setOffline(false);
      const t0 = Date.now();
      while (Date.now() - t0 < 10000 && !calls(env, bUid, mark).length) await T(200);
      await T(1500);
      assert(calls(env, bUid, mark).length === 1, 'calls after coming back: ' + calls(env, bUid, mark).length);
      await until(b, 'box empty', () => localStorage.getItem(`qs:useQ:${window.A.P.circle().id}:${window.A.S.me}`) == null);
      const r = await env.fake.sql(`select n from public.usage where circle_id = $1 and key = 'poke'`, [cid]);
      assert(r[0] && r[0].n === 3, 'poke on the server: ' + JSON.stringify(r));
    });

    await step('8. A database without the RPC: no toast, no console error, useWait set, the next try makes no call', async () => {
      let hits = 0;
      await b.route('**/rest/v1/rpc/usage_add', (route) => {
        if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST' } });
        hits++;
        const e = { code: 'PGRST202', message: 'Could not find the function public.usage_add(p_circle, p_days) in the schema cache', details: null, hint: null };
        route.fulfill({ status: 404, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(Object.assign({ error: e }, e)) });
      });
      const errs0 = b.__errors.length;
      const toasts0 = await b.$$eval('#toasts .toast', (t) => t.length);
      await b.evaluate(() => window.A.Use.hit('rx'));
      await resetGate(b);
      await b.evaluate(() => window.A.Use.flush(true));
      assert(hits === 1, 'calls: ' + hits);
      const wait = await b.evaluate(() => (+JSON.parse(localStorage.getItem('qs:useWait') || '0') || 0) - Date.now());
      assert(wait > 23 * 3600e3 && wait <= 24 * 3600e3, 'useWait in ' + Math.round(wait / 60000) + ' min');
      // the next triggers: coming back to the app, the connection, a forced send
      await resetGate(b);
      await b.evaluate(() => { document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('online')); });
      await T(2200);
      await b.evaluate(() => window.A.Use.flush(true));
      assert(hits === 1, 'called again: ' + hits);
      assert((await queue(b)) !== null, 'the counts were dropped');
      const toasts1 = await b.$$eval('#toasts .toast', (t) => t.length);
      assert(toasts1 <= toasts0, 'a toast showed');
      // the browser's own «Failed to load resource: 404» line is the network log, not the app
      const errs = b.__errors.slice(errs0).filter((x) => !/Failed to load resource/.test(x));
      assert(!errs.length, 'console: ' + errs.join(' | '));
      await b.unroute('**/rest/v1/rpc/usage_add');
    });

    // round 59: sub-views, reader tools and the boss (on the owner's phone, which still sends)
    let bookId = '';
    const counts = async (p) => ((await queue(p)) || {})[await today(p)] || {};
    // what changed between two snapshots of today's counts, only the keys that moved
    const delta = (x, y) => Object.fromEntries(Object.keys(y).filter((k) => (y[k] || 0) !== (x[k] || 0)).map((k) => [k, (y[k] || 0) - (x[k] || 0)]));
    const same = (d, want, what) => assert(JSON.stringify(Object.entries(d).sort()) === JSON.stringify(Object.entries(want).sort()), `${what}: ${JSON.stringify(d)} (want ${JSON.stringify(want)})`);

    await step('9. Sub-views: a tab change counts once, a re-draw or the same tab again nothing', async () => {
      await closeAll(a);
      // step 6's throw shows its scene once over everything: see it out first
      await a.evaluate(() => { window.A.V.go('home'); window.A.V.celebrate(); });
      if (await a.waitForSelector('.pl-scene', { timeout: 6000 }).catch(() => null)) {
        await a.waitForSelector('.pl-sc-acts:not([hidden]) [data-ok]', { timeout: 10000 });
        await a.click('.pl-sc-acts [data-ok]');
        await until(a, 'the scene gone', () => !document.querySelector('.pl-scene'), null, 8000);
      }
      await a.evaluate(() => window.A.V.go('books'));
      await T(600);
      const ids0 = await a.evaluate(() => [...window.A.S.books.keys()]);
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', path.join(H.FIXTURES, 'english-12.pdf'));
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form .bk-lang .sp:has(input[value="en"])');
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await until(a, 'book added', (n) => window.A.S.books.size > n, ids0.length, 30000);
      await closeAll(a);
      bookId = await a.evaluate((ids) => [...window.A.S.books.keys()].find((id) => !ids.includes(id)), ids0);
      await a.evaluate(() => window.A.V.go('home'));
      await T(300);
      // the circle: arriving shows «الأخبار», then a tap on «الأعضاء»
      let c0 = await counts(a);
      await a.evaluate(() => window.A.V.go('circle'));
      await a.waitForSelector('[data-act="circle-seg"][data-seg="members"]');
      await a.click('[data-act="circle-seg"][data-seg="members"]');
      await until(a, 'members tab', () => window.A.V.state.opts.seg === 'members');
      // re-draws, the same tab tapped again, the same screen asked for again: nothing more
      await a.evaluate(() => { for (let i = 0; i < 3; i++) window.A.V.render(true); });
      await a.click('[data-act="circle-seg"][data-seg="members"]');
      await a.evaluate(() => window.A.V.go('circle', { seg: 'members' }));
      await T(300);
      same(delta(c0, await counts(a)), { 'go.circle': 1, 'ci.news': 1, 'ci.members': 1 }, 'circle');
      // the book page: arriving on «الأوراد», «الملاحظات» in place (twice), «الصور», a re-draw
      c0 = await counts(a);
      await a.evaluate((id) => window.A.V.go('book-' + id), bookId);
      await a.waitForSelector('[data-act="book-tab"][data-tab="notes"]');
      for (let i = 0; i < 2; i++) await a.click('[data-act="book-tab"][data-tab="notes"]');
      await a.evaluate(() => window.A.V.render(true));
      const picsTab = await a.$('[data-act="book-tab"][data-tab="pics"]');
      if (picsTab) await picsTab.click();
      await T(300);
      same(delta(c0, await counts(a)), Object.assign({ 'bk.plan': 1, 'bk.notes': 1 }, picsTab ? { 'bk.pics': 1 } : {}), 'book page');
      // a settings page, and the plan's view (a change only)
      c0 = await counts(a);
      await a.evaluate(() => window.A.V.go('settings'));
      await a.click('[data-act="set-g"][data-g="reading"]');
      await a.waitForSelector('.set-reading');
      await a.evaluate(() => window.A.V.render(true));
      same(delta(c0, await counts(a)), { 'go.settings': 1, 'set.reading': 1 }, 'settings');
      return 'circle, book page, settings';
    });

    await step('10. A reader tool, a shortcut, the page colour and the view: counted on the act, not on drawing', async () => {
      await a.evaluate((id) => window.A.R.open(id), bookId);
      await until(a, 'reader open', () => window.A.R.isOpen() && !!document.querySelector('.pg canvas'), null, 30000);
      await T(800);
      await closeAll(a);
      const c0 = await counts(a);
      // «ظلّل» on, then off (off counts nothing)
      await a.evaluate(() => document.querySelector('#reader [data-act="tool"][data-tool="hl"]').click());
      await a.evaluate(() => document.querySelector('#reader [data-act="tool"][data-tool="hl"]').click());
      // B: a shortcut and a bookmark
      await a.keyboard.press('b');
      // night paper twice (the second is no change), «صفحة صفحة»
      await a.evaluate(() => { window.A.R._theme('night'); window.A.R._theme('night'); });
      await a.evaluate(() => window.A.R._way('paged'));
      await T(600);
      // the reader re-drawing its pages and marks counts nothing
      await a.evaluate(() => window.A.V.render(true));
      await T(300);
      const d = delta(c0, await counts(a));
      same(d, { 'rd.hl': 1, 'rd.keys': 1, 'rd.bm': 1, 'pg.night': 1, 'way.paged': 1 }, 'reader');
      await a.evaluate(() => window.A.R.close(true));
      return JSON.stringify(d);
    });

    await step('11. The boss: a tap skips the replay (skip + tap), a replay left to play out counts its end', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('home'));
      await T(300);
      let c0 = await counts(a);
      await a.evaluate(() => window.A.V.go('circle', { seg: 'board' }));
      await until(a, 'the replay', () => window.A.Play._replaying(), null, 10000);
      await a.click('.cweek.boss .arena');
      await until(a, 'the replay skipped', () => !window.A.Play._replaying(), null, 5000);
      await T(900); // its end and the re-draw after it
      same(delta(c0, await counts(a)), { 'go.circle': 1, 'ci.board': 1, 'boss.open': 1, 'boss.skip': 1, 'boss.tap': 1 }, 'skip');
      // away and back: it replays; left alone it plays to its end
      await a.evaluate(() => window.A.V.go('home'));
      await T(300);
      c0 = await counts(a);
      await a.evaluate(() => window.A.V.go('circle', { seg: 'board' }));
      await until(a, 'the second replay', () => window.A.Play._replaying(), null, 10000);
      await until(a, 'the replay ended', () => !window.A.Play._replaying(), null, 15000);
      await T(900);
      same(delta(c0, await counts(a)), { 'go.circle': 1, 'ci.board': 1, 'boss.open': 1, 'boss.end': 1 }, 'watched');
    });

    await step('12. The new keys reach the server under the owner\'s uid; the app\'s theme went once with app.open', async () => {
      mark = new Date().toISOString();
      await a.evaluate(() => window.A.Use.flush(true));
      assert(calls(env, aUid, mark).length === 1, 'calls: ' + calls(env, aUid, mark).length);
      const r = await env.fake.sql(`select key, n from public.usage where circle_id = $1 and uid = $2 and key in ('ci.members', 'bk.notes', 'rd.hl', 'boss.skip', 'boss.end', 'th.light') order by key`, [cid, aUid]);
      const got = Object.fromEntries(r.map((x) => [x.key, x.n]));
      same(got, { 'bk.notes': 1, 'boss.end': 1, 'boss.skip': 1, 'ci.members': 1, 'rd.hl': 1, 'th.light': 1 }, 'rows');
      const all = await a.evaluate(() => Object.keys(window.A.Use.KEYS).length);
      assert(all <= 120, 'more keys than a day may hold: ' + all);
      return all + ' keys in the list';
    });

    await step('No page errors on either phone', async () => {
      const errs = [...a.__errors, ...b.__errors].filter((x) => !/Failed to load resource/.test(x));
      assert(!errs.length, errs.slice(0, 5).join('\n'));
    });
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fails = results.filter((r) => r === 'FAIL').length;
  console.log(`==== usage: ${results.length - fails} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
