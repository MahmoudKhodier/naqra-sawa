#!/usr/bin/env node
/*
 * One member in two (then three) circles on one phone (walks-a, 2026-12-11):
 *  - an invite link to another circle asks «تنضم لـ⁨حلقة ب⁩؟» first (a sheet in an open app, a screen on opening),
 *    «مش دلوقتي» joins nothing; a link to a circle I'm in and a first sign-up go on as before;
 *  - «اليوم» names the open circle (a pill on the date line) only for a member in 2+ circles;
 *  - a cheer seen in one circle never hides another circle's from the «اليوم» badge (`pokesSeen` per circle; the
 *    old per-phone mark counts once for the circle open);
 *  - a throw seen in one circle never stops another circle's scene (`throwsSeen` per circle);
 *  - the sign-out warning names the circle where reading, ink and reactions wait;
 *  - «مكتبتي» points to private books kept in another circle, and a tap opens that circle.
 *
 *   node tests/e2e/circles2.js          (pictures in tests/e2e/shots/circles2, or SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'circles2');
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
async function pic(p, name) {
  fs.mkdirSync(OUT, { recursive: true });
  await T(400);
  await p.screenshot({ path: path.join(OUT, name + '.png') });
}
const FSI = '⁨', PDI = '⁩';

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const VP = { allRead: false, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  const SITE = env.siteUrl.replace(/\/?$/, '/');
  const until = (p, fn, arg, timeout = 15000) => p.waitForFunction(fn, arg, { timeout, polling: 150 });
  const signIn = async (mail, url) => {
    const ctx = await H.newContext(browser, VP);
    const p = H.attachErrors(await ctx.newPage());
    await p.goto(url || SITE, { waitUntil: 'load' });
    await p.waitForSelector('#auth-mail', { timeout: 15000 });
    await p.fill('#auth-mail', mail);
    await p.click('#auth-email button[type=submit]');
    await p.waitForSelector('#auth-otp', { timeout: 15000 });
    await p.fill('#auth-otp', '123456');
    await p.click('#auth-code button[type=submit]');
    return p;
  };
  const ready = async (p) => {
    await p.waitForSelector('.shell #screen', { timeout: 25000 });
    await until(p, () => !!(window.A && window.A.S && window.A.S.loaded && window.A.S.loaded.priv && window.A.D.fresh && window.A.D.fresh()), null, 25000);
    await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
  };
  const joinForm = async (q, name) => {
    await q.waitForSelector('#join-name', { timeout: 20000 });
    await q.fill('#join-name', name);
    await q.click('#join-form button[type=submit]');
    await ready(q);
  };
  const newCircle = async (mail, circleName, nick) => {
    const p = await signIn(mail);
    await p.waitForSelector('#cn-name', { timeout: 20000 });
    await p.fill('#cn-name', circleName);
    await p.click('#circle-new button');
    await joinForm(p, nick);
    const cid = await p.evaluate(() => window.A.P.circle().id);
    const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
    return { p, cid, code };
  };
  const closeAll = async (p) => {
    await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
    await T(300);
  };
  const isMember = async (cid, uid) => (await env.fake.sql('select 1 from public.circle_members where circle_id = $1 and user_id = $2', [cid, uid])).length > 0;
  const openCircle = (p) => p.evaluate(() => window.A.P.circle().id);
  // open another of my circles the way «بدّل» does (remember it, reload)
  const switchTo = async (p, cid) => {
    await closeAll(p);
    await Promise.all([p.waitForNavigation({ waitUntil: 'load', timeout: 20000 }).catch(() => {}), p.evaluate((c) => { window.A.U.store.set('circle', c); location.reload(); }, cid)]);
    await ready(p);
    assert((await openCircle(p)) === cid, 'switched to the wrong circle');
  };
  const toastText = (p) => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()).join(' | '));

  let y, f, r, k, A, B, C, me;
  try {
    await step('0. Setup: ياسمين owns «حلقة أ» (فريدة joins by link: a first sign-up joins at once), رنا owns «حلقة ب», كريم «حلقة ج»', async () => {
      const a = await newCircle('c2-yasmin@test.local', 'حلقة أ', 'ياسمين');
      y = a.p;
      A = a;
      f = await signIn('c2-farida@test.local', `${SITE}#join-${a.code}`);
      await joinForm(f, 'فريدة'); // no question: she has no circle yet
      const b = await newCircle('c2-rana@test.local', 'حلقة ب', 'رنا');
      r = b.p;
      B = b;
      const c = await newCircle('c2-karim@test.local', 'حلقة ج', 'كريم');
      k = c.p;
      C = c;
      me = await y.evaluate(() => window.A.S.me);
      assert(await isMember(A.cid, await f.evaluate(() => window.A.S.me)), 'فريدة is not in A');
    });

    await step('1. In «حلقة أ», B\'s link in the open app asks «تنضم لـ⁨حلقة ب⁩؟»; «مش دلوقتي» joins nothing', async () => {
      await y.evaluate((code) => (location.hash = '#join-' + code), B.code);
      await y.waitForSelector('.join-ask-s [data-jq="join"]', { timeout: 15000 });
      const t = (await y.textContent('.join-ask-s')).replace(/\s+/g, ' ');
      assert(t.includes(`تنضم لـ${FSI}حلقة ب${PDI}؟`) && /انضم/.test(t) && /مش دلوقتي/.test(t), 'the question: ' + t);
      await pic(y, '1-ask-sheet');
      await y.click('.join-ask-s [data-jq="no"]');
      await T(1500);
      assert(!(await isMember(B.cid, me)), 'joined B anyway');
      assert((await openCircle(y)) === A.cid, 'left A');
      assert(!(await y.evaluate(() => window.A.U.store.get('pendingJoin', null))), 'the invite was kept');
    });

    await step('2. Again with «انضم»: joined B, and B opens', async () => {
      await y.evaluate(() => (location.hash = ''));
      await T(200);
      await y.evaluate((code) => (location.hash = '#join-' + code), B.code);
      await y.waitForSelector('.join-ask-s [data-jq="join"]', { timeout: 15000 });
      await Promise.all([y.waitForNavigation({ waitUntil: 'load', timeout: 20000 }).catch(() => {}), y.click('.join-ask-s [data-jq="join"]')]);
      // the reload after joining: wait for B's own page (a join form, or the app in B)
      for (let i = 0; i < 40; i++) {
        const where = await y.evaluate((c) => (document.querySelector('#join-name') ? 'form' : window.A && window.A.P && window.A.P.circle && (window.A.P.circle() || {}).id === c && document.querySelector('.shell #screen') ? 'app' : ''), B.cid).catch(() => '');
        if (where === 'form') { await joinForm(y, 'ياسمين'); break; }
        if (where === 'app') { await ready(y); break; }
        await T(500);
      }
      assert(await isMember(B.cid, me), 'not in B');
      assert((await openCircle(y)) === B.cid, 'B is not open');
    });

    await step('3. Opening the app on C\'s link: a whole-screen question; «مش دلوقتي» opens my circle and joins nothing', async () => {
      await y.goto(`${SITE}?c2=1#join-${C.code}`, { waitUntil: 'load' });
      await y.waitForSelector('.join-ask [data-jq="no"]', { timeout: 20000 });
      const t = (await y.textContent('.join-ask')).replace(/\s+/g, ' ');
      assert(t.includes(`تنضم لـ${FSI}حلقة ج${PDI}؟`), 'the screen: ' + t);
      await pic(y, '3-ask-screen');
      await y.click('.join-ask [data-jq="no"]');
      await ready(y);
      assert(!(await isMember(C.cid, me)), 'joined C anyway');
      assert([A.cid, B.cid].includes(await openCircle(y)), 'no circle of mine opened');
    });

    await step('4. A link to a circle I\'m in asks nothing and opens it (as before)', async () => {
      await y.goto(`${SITE}?c2=2#join-${A.code}`, { waitUntil: 'load' });
      await y.waitForSelector('.shell #screen, .join-ask', { timeout: 25000 });
      assert(!(await y.$('.join-ask')), 'asked about a circle I\'m in');
      await ready(y);
      assert((await openCircle(y)) === A.cid, 'A did not open');
      assert(!(await y.$('.join-ask-s')), 'a question sheet');
    });

    await step('5. «اليوم» names the open circle for a member in two circles, not for one in one', async () => {
      await closeAll(y);
      await y.evaluate(() => window.A.V.go('home'));
      await until(y, () => !!document.querySelector('#screen .home-date'));
      await until(y, () => (window.A.CIRCLES || []).length > 1);
      await y.evaluate(() => window.A.V.render());
      await until(y, () => !!document.querySelector('#screen .home-date .home-circ'));
      const t = await y.textContent('#screen .home-date .home-circ');
      assert(/حلقة أ/.test(t), 'pill: ' + t);
      const box = await y.$eval('#screen .home-date .home-circ', (e) => { const r = e.getBoundingClientRect(); return { w: r.width, right: r.right, left: r.left, vw: innerWidth }; });
      assert(box.left >= 0 && box.right <= box.vw, 'off the screen: ' + JSON.stringify(box));
      await pic(y, '5-today-circle-name');
      await f.evaluate(() => window.A.V.go('home'));
      await until(f, () => !!document.querySelector('#screen .home-date'));
      assert(!(await f.$('#screen .home-date .home-circ')), 'shown to a member in one circle');
    });

    await step('6. Cheers: one seen in A never hides B\'s from B\'s «اليوم» badge', async () => {
      // رنا cheers in B first (older), then فريدة in A (newer)
      await r.evaluate((u) => window.A.V.poke(u, 'cheer'), me);
      await T(1200);
      await f.evaluate((u) => window.A.V.poke(u, 'cheer'), me);
      await until(y, () => window.A.V.myPokes().length === 1, null, 15000);
      assert((await y.evaluate(() => window.A.V.newPokes())) === 1, 'A: the cheer is not new');
      assert(await y.evaluate(() => window.A.V.seePokes()), 'A: seePokes did nothing');
      assert((await y.evaluate(() => window.A.V.newPokes())) === 0, 'A: still new after seeing');
      await switchTo(y, B.cid);
      await until(y, () => window.A.V.myPokes().length === 1, null, 15000);
      const nb = await y.evaluate(() => window.A.V.newPokes());
      assert(nb === 1, 'B: رنا\'s cheer counted as seen: ' + nb);
      await y.evaluate(() => window.A.V.go('home'));
      await until(y, () => !!document.querySelector('.nav .nv-b, .nav [data-go="home"] .badge, .nav .badge'), null, 8000).catch(() => {});
      await pic(y, '6-today-B-cheer-badge');
    });

    await step('6b. The old per-phone cheers mark counts once, for the circle open, then goes', async () => {
      await y.evaluate(([m, b]) => { window.A.U.store.del(`pokesSeen:${m}:${b}`); window.A.U.store.set('pokesSeen:' + m, '2000-01-01T00:00:00.000Z'); }, [me, B.cid]);
      await y.evaluate(() => window.A.V.newPokes());
      const moved = await y.evaluate(([m, b, a]) => [window.A.U.store.get('pokesSeen:' + m, null), window.A.U.store.get(`pokesSeen:${m}:${b}`, null), window.A.U.store.get(`pokesSeen:${m}:${a}`, null)], [me, B.cid, A.cid]);
      assert(moved[0] === null && moved[1] === '2000-01-01T00:00:00.000Z' && moved[2] && moved[2] !== moved[1], 'old mark: ' + JSON.stringify(moved));
    });

    await step('7. Throws: a scene seen in A never stops B\'s older one', async () => {
      // in B now. رنا throws in B (older), then فريدة in A (newer)
      await r.evaluate(async (u) => { const { D, S, U } = window.A; await D.set(`throws/${D.newId()}`, { by: S.me, to: u, it: 'tomato', at: U.nowIso() }); }, me);
      await T(1200);
      await f.evaluate(async (u) => { const { D, S, U } = window.A; await D.set(`throws/${D.newId()}`, { by: S.me, to: u, it: 'flower', at: U.nowIso() }); }, me);
      await T(800);
      await switchTo(y, A.cid);
      await y.evaluate(() => window.A.V.go('home'));
      await y.waitForSelector('.pl-scene', { timeout: 20000 });
      await pic(y, '7-scene-A');
      await y.click('.pl-scene .pl-sc-skip').catch(() => {});
      await until(y, () => window.A.Play.received().length === 0, null, 15000);
      await y.evaluate(() => document.querySelectorAll('.pl-scene').forEach((x) => x.remove()));
      await switchTo(y, B.cid);
      const n = await y.evaluate(() => window.A.Play.received().length);
      assert(n === 1, 'B: رنا\'s throw waiting: ' + n);
      await y.evaluate(() => window.A.V.go('home'));
      await y.waitForSelector('.pl-scene', { timeout: 20000 });
      await pic(y, '7-scene-B');
      await y.click('.pl-scene .pl-sc-skip').catch(() => {});
      await until(y, () => window.A.Play.received().length === 0, null, 15000);
      await y.evaluate(() => document.querySelectorAll('.pl-scene').forEach((x) => x.remove()));
      const keys = await y.evaluate((m) => Object.keys(localStorage).filter((x) => x.startsWith('qs:throwsSeen:' + m)).map((x) => x.slice(3)), me);
      assert(keys.includes(`throwsSeen:${me}:${A.cid}`) && keys.includes(`throwsSeen:${me}:${B.cid}`) && !keys.includes('throwsSeen:' + me), 'keys: ' + JSON.stringify(keys));
    });

    await step('8. Sign-out from B names «حلقة أ» for the reading, ink and reactions waiting there', async () => {
      await closeAll(y);
      const a1 = 'c2-book';
      await y.evaluate(([a, m, b]) => {
        const { U } = window.A;
        U.store.set('outbox:' + a, [{ b, seen: [5, 6, 7], last: 7, n: 3, secs: 120, day: U.today(), at: U.nowIso() }]);
        U.store.set(`inkOut:${a}:${m}`, { [`${b}~3`]: { b, page: 3, s: [] } });
        U.store.set(`rxQueue:${a}:${m}`, [{ kind: 'note', id: 'nx', e: '👍', at: 1 }]);
      }, [A.cid, me, a1]);
      const w = await y.evaluate(() => window.A.Auth.waiting());
      assert(w.pages === 3 && w.away === 3 && w.ink === 1 && w.rx === 1 && w.in && w.in[A.cid] && w.in[A.cid].ink === 1 && w.in[A.cid].rx === 1, 'waiting: ' + JSON.stringify(w));
      try {
        await y.evaluate(() => window.A.V.go('settings'));
        await y.waitForSelector('[data-auth="signout"]');
        await y.click('[data-auth="signout"]');
        await y.waitForSelector('.sheet [data-yes]', { timeout: 15000 });
        const t = (await y.textContent('.sheet')).replace(/\s+/g, ' ');
        assert(t.includes(`في ${FSI}حلقة أ${PDI}:`) && /قراية/.test(t) && /خط إيدك/.test(t) && /تفاعل/.test(t), 'warning: ' + t);
        assert(/بيتبعت لما تفتحها/.test(t) && !/حلقة تانية/.test(t), 'where it goes out: ' + t);
        await pic(y, '8-signout-names-A');
        await y.click('.sheet [data-no]');
        await T(400);
        assert(await y.$('.shell'), 'signed out anyway');
      } finally {
        await y.evaluate(([a, m]) => { const { U } = window.A; U.store.del('outbox:' + a); U.store.del(`inkOut:${a}:${m}`); U.store.del(`rxQueue:${a}:${m}`); }, [A.cid, me]);
      }
    });

    await step('9. A private book kept in B: «مكتبتي» in A says «كتبك لوحدك في ⁨حلقة ب⁩»; a tap opens B', async () => {
      await y.evaluate(async () => { const { D, U, S } = window.A; await D.set(`data/users/${S.me}/my/books/my-c2`, { title: 'كتابي لوحدي', pages: 40, addedAt: U.nowIso(), status: 'reading' }); });
      await closeAll(y);
      await y.evaluate(() => window.A.V.go('shelf'));
      await T(1200);
      assert(!(await y.$('#screen .my-else')), 'B points to itself');
      await switchTo(y, A.cid);
      await y.evaluate(() => window.A.V.go('shelf'));
      await y.waitForSelector('#screen .my-else', { timeout: 15000 });
      const t = (await y.textContent('#screen .my-else')).replace(/\s+/g, ' ').trim();
      assert(t.includes(`كتبك لوحدك في ${FSI}حلقة ب${PDI}`), 'line: ' + t);
      const box = await y.$eval('#screen .my-else', (e) => { const r = e.getBoundingClientRect(); return { h: r.height, l: r.left, r: r.right, vw: innerWidth }; });
      assert(box.h >= 44 && box.l >= 0 && box.r <= box.vw, 'box: ' + JSON.stringify(box));
      assert((await y.evaluate(() => window.A.S.myBooks.size)) === 0, 'A shows B\'s private book itself');
      await pic(y, '9-shelf-points-to-B');
      await Promise.all([y.waitForNavigation({ waitUntil: 'load', timeout: 20000 }).catch(() => {}), y.click('#screen .my-else')]);
      await ready(y);
      assert((await openCircle(y)) === B.cid, 'the tap did not open B');
      await until(y, () => window.A.S.myBooks.has('my-c2'), null, 15000);
    });

    await step('10. No console errors', async () => {
      for (const [n, p] of [['ياسمين', y], ['فريدة', f], ['رنا', r], ['كريم', k]]) {
        const errs = (p.__errors || []).filter((e) => !/favicon|fonts|404|ERR_FAILED|ERR_ABORTED|INTERNET_DISCONNECTED|Failed to fetch/.test(e));
        assert(!errs.length, n + ': ' + errs.slice(0, 4).join('\n'));
      }
    });
  } finally {
    await browser.close();
    await env.stop();
    const fails = results.filter((x) => x === 'FAIL').length;
    console.log(`\n==== ${results.length - fails}/${results.length} passed`);
    process.exit(fails ? 1 : 0);
  }
})();
