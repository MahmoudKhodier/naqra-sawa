#!/usr/bin/env node
/*
 * The app's frame on a phone: back steps (sheets, the book, the screen before), one message at a time,
 * pull down to refresh, the shelf's ⋯ menu, the folded mark picker, the sign-out warning for unsaved reading.
 *
 *   node tests/e2e/ui.js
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
    console.log(`FAIL  ${name}\n      ${String((e && e.message) || e).split('\n').slice(0, 5).join('\n      ')}`);
  }
}
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
async function until(p, what, fn, arg, timeout = 8000) {
  try {
    await p.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    throw new Error('timed out waiting for: ' + what);
  }
}
async function touchDrag(cdp, pts, stepMs = 16) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts[0] });
  for (let i = 1; i < pts.length; i++) {
    await T(stepMs);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts[i] });
  }
  await T(stepMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let p;
  try {
    await step('Sign in on a phone and make a circle', async () => {
      const u = await H.newUser(browser, env, 'ui@test.local', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      p = u.page;
      await p.fill('#cn-name', 'حلقة');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'منى');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await T(3500); // let the welcome messages go by
    });

    await step('«أنا» left the tab bar: five tabs, my picture and name open it, a one-time tip points there', async () => {
      const tabs = await p.$$eval('.nav .nv', (x) => x.map((e) => e.dataset.go).join());
      assert(tabs === 'home,books,circle,shelf,settings', 'tabs: ' + tabs);
      // the tip: once per phone, under my picture, never in the way of a tap
      await p.evaluate(() => {
        localStorage.removeItem('qs:meHint');
        window.A.V.render(true);
      });
      await p.waitForSelector('.me-hint.in', { timeout: 6000 });
      const tipNow = () => p.evaluate(() => {
        const t = document.querySelector('.me-hint').getBoundingClientRect();
        const pic = document.querySelector('#hud .hud-me').getBoundingClientRect();
        const rg = document.createRange();
        rg.selectNodeContents(document.querySelector('#screen .home-date'));
        const d = rg.getBoundingClientRect();
        const over = d.bottom > t.top && d.top < t.bottom && d.left < t.right && d.right > t.left;
        return { text: document.querySelector('.me-hint').textContent, below: t.top >= pic.bottom, side: Math.abs(t.right - pic.right) < 12, pe: getComputedStyle(document.querySelector('.me-hint')).pointerEvents, over };
      });
      // a new phone (nothing of the app stored before this build): «صفحتك هنا», not «بقت» (walks 60, C4), clear of the date
      const tip = await tipNow();
      assert(tip.text === 'صفحتك هنا ↑' && tip.below && tip.side && tip.pe === 'none' && !tip.over, 'tip: ' + JSON.stringify(tip));
      await H.shot(p, 'ui-me-tip-new');
      // a phone the app ran on before (its circles list kept by an earlier build, `meTab` not decided yet): «بقت هنا»
      await p.evaluate(() => {
        localStorage.removeItem('qs:meTab');
        localStorage.removeItem('qs:meHint');
      });
      await p.reload({ waitUntil: 'load' });
      await p.waitForSelector('.shell #screen .home', { timeout: 20000 });
      await p.waitForSelector('.me-hint.in', { timeout: 8000 });
      const tip2 = await tipNow();
      assert(tip2.text === 'صفحتك بقت هنا ↑' && tip2.below && !tip2.over, 'tip on an old phone: ' + JSON.stringify(tip2));
      assert((await p.evaluate(() => localStorage.getItem('qs:meTab'))) === '"old"', 'meTab not kept');
      await p.click('[data-go="books"]');
      await until(p, 'the tip goes at a tap', () => !document.querySelector('.me-hint'));
      await p.evaluate(() => window.A.V.render(true));
      await T(2000);
      assert(!(await p.$('.me-hint')), 'the tip came back');
      // the name is a way in too, and the top bar lights while «أنا» is open (no tab does)
      await p.click('#hud .hud-t');
      await until(p, '«أنا» from the name', () => window.A.V.state.route === 'me' && !!document.querySelector('.profile'));
      const lit = await p.evaluate(() => ({ top: !!document.querySelector('#hud .hud-who.on[aria-current="page"]'), tab: !!document.querySelector('.nav .nv.on') }));
      assert(lit.top && !lit.tab, 'lit: ' + JSON.stringify(lit));
      await p.click('[data-go="home"]');
      assert(!(await p.$('#hud .hud-who.on')), 'the top bar stays lit on Today');
    });

    await step('The phone’s back closes a sheet first, then goes to the screen before', async () => {
      await p.click('[data-go="circle"]');
      await p.click('[data-go="shelf"]');
      await p.click('[data-act="shelf-more"]');
      await p.waitForSelector('.menu-sheet');
      await p.goBack();
      await until(p, 'menu closed', () => !document.querySelector('.sheet-wrap'));
      assert((await p.evaluate(() => window.A.V.state.route)) === 'shelf', 'back left the shelf instead of closing the menu');
      await p.evaluate(() => window.A.V.back());
      assert((await p.evaluate(() => window.A.V.state.route)) === 'circle', 'back did not return to the circle');
      await p.evaluate(() => window.A.V.back());
      assert((await p.evaluate(() => window.A.V.state.route)) === 'home', 'back did not return to Today');
      // a menu item that navigates still lands where it should, although the sheet steps back in history
      await p.click('[data-go="shelf"]');
      await p.click('[data-act="shelf-more"]');
      await p.click('.mi:has-text("ضيف كذا كتاب")');
      await p.waitForSelector('.sheet-wrap');
      await T(400);
      assert((await p.evaluate(() => location.hash)) === '#shelf', 'hash moved: ' + (await p.evaluate(() => location.hash)));
      await p.keyboard.press('Escape');
      await T(300);
    });

    await step('Messages show one at a time; the answer to a tap shows at once', async () => {
      await T(1400); // not right after a tap
      await p.evaluate(() => {
        window.__seen = [];
        new MutationObserver(() => window.__seen.push(document.querySelectorAll('#toasts .toast.in, #toasts .toast:not(.in)').length)).observe(document.getElementById('toasts'), { childList: true });
        ['١', '٢', '٣'].forEach((n) => window.A.U.toast('رسالة ' + n));
      });
      await T(300);
      const shown = await p.$$eval('#toasts .toast', (x) => x.map((t) => t.textContent));
      assert(shown.length === 1 && shown[0] === 'رسالة ١', 'more than one at a time: ' + JSON.stringify(shown));
      await until(p, 'all three went by', () => !document.querySelector('#toasts .toast') && window.__seen.length >= 5, null, 9000);
      const most = await p.evaluate(() => Math.max(...window.__seen));
      assert(most <= 2, 'up to ' + most + ' on screen at once'); // one leaving while the next comes in
      await p.evaluate(() => window.A.U.toast('تلقائي'));
      await p.click('[data-go="home"]');
      await p.evaluate(() => window.A.U.toast('رد على الضغطة'));
      await T(150);
      const now = await p.$$eval('#toasts .toast', (x) => x.map((t) => t.textContent));
      assert(now.includes('رد على الضغطة'), 'the answer to a tap waited: ' + JSON.stringify(now));
    });

    await step('Pull down at the top of Today fetches what’s new', async () => {
      const cdp = await p.context().newCDPSession(p);
      await p.evaluate(() => {
        window.__resynced = 0;
        const r = window.A.P.resync;
        window.A.P.resync = () => (window.__resynced++, r());
      });
      await touchDrag(cdp, [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [{ x: 195, y: 160 + i * 30 }]), 20);
      await until(p, 'resync ran', () => window.__resynced === 1);
      await until(p, 'indicator gone', () => !document.querySelector('.ptr.on'));
      await touchDrag(cdp, [0, 1, 2].map((i) => [{ x: 195, y: 160 + i * 15 }]), 20); // a short pull does nothing
      await T(700);
      assert((await p.evaluate(() => window.__resynced)) === 1, 'a short pull refreshed too');
      await cdp.detach();
    });

    await step('Shelf: books first; the challenge is one small line; more in ⋯', async () => {
      await p.click('[data-go="shelf"]');
      const top = await p.$eval('.shelf-sum', (e) => e.getBoundingClientRect().bottom);
      assert(top < 260, 'the summary line ends at ' + top + 'px');
      assert(!(await p.$('.shelf-head [data-act="import-shelf"]')), 'Goodreads is still a big button');
    });

    await step('Settings: the 40 marks wait behind one row', async () => {
      await p.click('[data-go="settings"]');
      assert(!(await p.isVisible('.emo-all')), 'the marks are open');
      await p.click('.emo-pick summary');
      assert(await p.isVisible('.emo-all'), 'the marks did not open');
      assert(!(await p.$('.hud .theme-t')), 'light/dark is still in the header');
    });

    await step('Digits: ١٢٣ or 123 from Settings, in numbers, dates and texts', async () => {
      await p.click('[data-go="settings"]');
      await p.click('[data-act="digits"][data-d="latn"]');
      await T(300);
      const t = await p.evaluate(() => ({ n: window.A.L.num(1234), d: window.A.L.dayShort('2026-10-30'), s: window.A.L('٣ صفحات', '3 pages'), page: document.querySelector('#screen').innerText }));
      assert(t.n === '1,234' || t.n === '1٬234' || /^1.?234$/.test(t.n), 'number: ' + t.n);
      assert(/30/.test(t.d) && !/[٠-٩]/.test(t.d + t.s), 'still Arabic digits: ' + t.d + ' / ' + t.s);
      const left = (t.page.match(/[^\n]*[٠-٩][^\n]*/g) || []).filter((l) => !/١٢٣/.test(l));
      assert(!left.length, 'Arabic digits left on Settings: ' + left.slice(0, 5).join(' | '));
      await p.click('[data-act="digits"][data-d="arab"]');
      await T(300);
      assert((await p.evaluate(() => window.A.L.num(12))) === '١٢', 'back to ١٢٣');
    });

    await step('Settings «صفحة الكتاب»: «التقليب» has the reader\'s three ways; «فعّل التذكير» opens the notifications page; «اهتزاز خفيف» off stops every vibration', async () => {
      await p.evaluate(() => window.A.V.go('settings', { g: 'reader' }));
      await p.waitForSelector('[data-act="pick-open"][data-pk="rd-paged"]');
      await p.click('[data-act="pick-open"][data-pk="rd-paged"]');
      const opts = await p.$$eval('.menu-sheet .mi', (x) => x.map((e) => e.dataset.v));
      assert(opts.join() === 'scroll,page,spread', 'ways: ' + opts.join());
      await p.click('.menu-sheet .mi[data-v="spread"]');
      await T(350);
      const w = await p.evaluate(() => ({ up: window.A.R.upWay(), rd: window.A.U.store.get('rdWay', null), paged: window.A.U.store.get('readerPrefs', {}).paged, shown: document.querySelector('[data-pk="rd-paged"] > span').textContent }));
      assert(w.up === 'spread' && w.paged === true && /صفحتين/.test(w.shown), 'picked «صفحتين»: ' + JSON.stringify(w));
      const help = await p.textContent('#screen');
      assert(!/شريط الصفحات/.test(help), 'the tools row still names the slider');
      await p.evaluate(() => window.A.V.actions['rd-paged']({ dataset: { v: 'scroll' } }));
      assert((await p.evaluate(() => window.A.R.upWay())) === 'scroll', 'back to scrolling');
      await p.evaluate(() => window.A.V.actions['go-settings']());
      await T(300);
      assert((await p.evaluate(() => (window.A.V.state.opts || {}).g)) === 'notifications', 'go-settings: ' + JSON.stringify(await p.evaluate(() => window.A.V.state)));
      // vibration: only U.buzz calls navigator.vibrate, and it listens to the switch
      const v = await p.evaluate(async () => {
        const srcs = [...document.querySelectorAll('script[src]')].map((s) => s.getAttribute('src')).filter((s) => /^js\//.test(s));
        const direct = [];
        for (const s of srcs) if (/navigator\.vibrate\s*\(/.test(await (await fetch(s)).text()) && !/util\.js/.test(s)) direct.push(s);
        let n = 0;
        const nv = navigator.vibrate;
        navigator.vibrate = () => (n++, true);
        window.A.U.store.set('haptics', false);
        window.A.U.buzz(12);
        window.A.U.buzz('big');
        const off = n;
        window.A.U.store.set('haptics', true);
        window.A.U.buzz(12);
        navigator.vibrate = nv;
        return { direct, off, on: n - off };
      });
      assert(!v.direct.length && v.off === 0 && v.on === 1, 'vibration: ' + JSON.stringify(v));
      await p.evaluate(() => window.A.V.go('settings')); // back to the main page (sign-out lives there)
      await p.waitForSelector('[data-auth="signout"]');
    });

    await step('Sign-out warns about reading not saved yet, and can stay', async () => {
      await p.context().route(/\/rest\/v1\//, (r) => r.abort('internetdisconnected'));
      try {
        await p.evaluate(() => window.A.D.outboxAdd({ b: 'x', seen: [5, 6], last: 6, n: 2, secs: 0 }));
        await p.click('[data-auth="signout"]');
        await p.waitForSelector('.sheet [data-yes]', { timeout: 8000 });
        const txt = await p.textContent('.sheet');
        assert(/ما اتحفظتش/.test(txt), 'no warning: ' + txt.slice(0, 120));
        await p.keyboard.press('Escape');
        await T(400);
        assert(await p.$('.shell'), 'signed out anyway');
      } finally {
        await p.context().unroute(/\/rest\/v1\//);
      }
    });

    await step('Sign-out also counts ink and reactions waiting on this phone (inkOut, rxQueue)', async () => {
      await p.context().setOffline(true);
      try {
        const w = await p.evaluate(() => {
          const A = window.A;
          A.U.store.set(`inkOut:${A.P.circle().id}:${A.S.me}`, { 'x~3': { b: 'x', page: 3, s: [] }, 'x~4': { b: 'x', page: 4, s: [] } });
          A.U.store.set('rxQueue:' + A.S.me, [{ kind: 'note', id: 'nx', e: '👍', at: 1 }]); // the old box, before one per circle
          A.U.store.set(`rxQueue:${A.P.circle().id}:${A.S.me}`, [{ kind: 'note', id: 'ny', e: '❤️', at: 2 }]);
          return A.Auth.waiting();
        });
        assert(w.ink === 2 && w.rx === 2, 'counted: ' + JSON.stringify(w));
        for (let i = 0; i < 3 && (await p.$('.sheet-wrap')); i++) await p.keyboard.press('Escape').then(() => T(300));
        await p.evaluate(() => window.A.V.go('settings'));
        await p.click('[data-auth="signout"]');
        await p.waitForSelector('.sheet [data-yes]', { timeout: 8000 });
        const txt = await p.textContent('.sheet');
        assert(/خط إيدك/.test(txt) && /تفاعل/.test(txt), 'no ink/reactions in the warning: ' + txt.slice(0, 200));
        await p.keyboard.press('Escape');
        await T(400);
        assert(await p.$('.shell'), 'signed out anyway');
      } finally {
        await p.evaluate(() => {
          const A = window.A;
          A.U.store.del(`inkOut:${A.P.circle().id}:${A.S.me}`);
          A.U.store.del('rxQueue:' + A.S.me);
          A.U.store.del(`rxQueue:${A.P.circle().id}:${A.S.me}`);
        });
        await p.context().setOffline(false);
      }
    });

    await step('Sign-out counts reading waiting in another circle on this phone, and says where it is', async () => {
      await p.context().setOffline(true);
      try {
        const w = await p.evaluate(() => {
          const { U } = window.A;
          U.store.set('outbox:' + window.A.P.circle().id, []);
          U.store.set('outbox:circle-elsewhere', [{ b: 'x', seen: [3, 4, 5], last: 5, n: 3, secs: 0, day: U.today() }]);
          return window.A.Auth.waiting();
        });
        assert(w.pages === 3 && w.away === 3, 'counted: ' + JSON.stringify(w));
        for (let i = 0; i < 3 && (await p.$('.sheet-wrap')); i++) await p.keyboard.press('Escape').then(() => T(300));
        await p.evaluate(() => window.A.V.go('settings'));
        await p.click('[data-auth="signout"]');
        await p.waitForSelector('.sheet [data-yes]', { timeout: 8000 });
        const txt = await p.textContent('.sheet');
        assert(/قراية/.test(txt) && /حلقة تانية/.test(txt), 'no warning for the other circle: ' + txt.slice(0, 200));
        await p.keyboard.press('Escape');
        await T(400);
        assert(await p.$('.shell'), 'signed out anyway');
      } finally {
        await p.evaluate(() => window.A.U.store.del('outbox:circle-elsewhere'));
        await p.context().setOffline(false);
      }
    });

    await step('Sign-out says a private book\'s file kept only on this phone goes with it', async () => {
      await p.evaluate(() => window.A.D.putLocalBook('my-zzui', new Uint8Array([37, 80, 68, 70]).buffer));
      try {
        for (let i = 0; i < 3 && (await p.$('.sheet-wrap')); i++) await p.keyboard.press('Escape').then(() => T(300));
        await p.evaluate(() => window.A.V.go('settings'));
        await p.click('[data-auth="signout"]');
        await p.waitForSelector('.sheet [data-yes]', { timeout: 8000 });
        const txt = await p.textContent('.sheet');
        assert(/لوحدك/.test(txt) && /تختار الملف/.test(txt) && !/ما اتحفظتش/.test(txt), 'no line about the file: ' + txt.slice(0, 240));
        await p.keyboard.press('Escape');
        await T(400);
        assert(await p.$('.shell'), 'signed out anyway');
      } finally {
        await p.evaluate(() => window.A.D.cacheDel(['lb:my-zzui']));
      }
    });

    await step('notes64 fix4: sign-out drops this browser\'s web push (server and browser); the next account subscribes for itself only', async () => {
      // A stand-in push manager (the test site is http on 127.0.0.1: no service worker); its subscription lives in
      // localStorage under a key sign-out keeps, as a real browser keeps its own.
      const ctx = await H.newContext(browser, { viewport: { width: 390, height: 844 } });
      await ctx.addInitScript(() => {
        const KEY = 'fakePushSub';
        const make = (ep) => ({ endpoint: ep, toJSON: () => ({ endpoint: ep, keys: { p256dh: 'k', auth: 'a' } }), unsubscribe: async () => (localStorage.removeItem(KEY), true) });
        const pm = {
          getSubscription: async () => (localStorage.getItem(KEY) ? make(localStorage.getItem(KEY)) : null),
          subscribe: async () => {
            const ep = 'https://push.example/' + Math.random().toString(36).slice(2);
            localStorage.setItem(KEY, ep);
            return make(ep);
          },
        };
        const reg = { pushManager: pm };
        if (!('PushManager' in window)) window.PushManager = function () {};
        Object.defineProperty(navigator.serviceWorker, 'ready', { get: () => Promise.resolve(reg) });
        navigator.serviceWorker.getRegistration = async () => reg;
        Object.defineProperty(Notification, 'permission', { get: () => 'granted' });
      });
      const subs = () => env.fake.sql('select endpoint, user_id::text as u from public.push_subscriptions order by endpoint');
      const local = (q) => q.evaluate(() => localStorage.getItem('fakePushSub'));
      const signIn = async (email, name) => {
        const { page } = await H.newUser(browser, env, email, { context: ctx });
        await page.fill('#cn-name', 'حلقة ' + name);
        await page.click('#circle-new button');
        await page.waitForSelector('#join-name', { timeout: 20000 });
        await page.fill('#join-name', name);
        await page.click('#join-form button[type=submit]');
        await page.waitForSelector('.shell #screen .home', { timeout: 15000 });
        await page.evaluate(() => window.A.Remind.set(true, 20));
        return { page, uid: await page.evaluate(() => window.A.S.me) };
      };
      const signOut = async (q) => {
        for (let i = 0; i < 3 && (await q.$('.sheet-wrap')); i++) await q.keyboard.press('Escape').then(() => T(300));
        await q.evaluate(() => window.A.V.go('settings'));
        await q.click('[data-auth="signout"]');
        await q.waitForSelector('#auth-mail', { timeout: 15000 });
      };
      try {
        const one = await signIn('push1@test.local', 'سارة');
        const ep1 = await local(one.page);
        let s = await subs();
        assert(ep1 && s.length === 1 && s[0].endpoint === ep1 && s[0].u === one.uid, 'first subscription: ' + JSON.stringify(s));
        await signOut(one.page);
        s = await subs();
        assert(!s.length, 'the first account\'s row is still on the server: ' + JSON.stringify(s));
        assert(!(await local(one.page)), 'the browser kept its subscription');
        await one.page.close();
        // the second account turns reminders on: a fresh subscription, in its name only
        const two = await signIn('push2@test.local', 'منى');
        const ep2 = await local(two.page);
        s = await subs();
        assert(ep2 && ep2 !== ep1 && s.length === 1 && s[0].u === two.uid, 'second subscription: ' + JSON.stringify(s));
        // the server can't be reached: the browser still unsubscribes
        // (the fake client sends every table query to /rest/v1/__query, the table in its body)
        await ctx.route(/\/rest\/v1\//, (r) => (/push_subscriptions/.test(r.request().postData() || '') ? r.abort('internetdisconnected') : r.continue()));
        await signOut(two.page);
        assert(!(await local(two.page)), 'the browser kept its subscription when the server call failed');
        s = await subs();
        assert(s.length === 1 && s[0].u === two.uid, 'the server delete was not blocked: ' + JSON.stringify(s));
        return 'the failed delete left its row; the browser unsubscribed anyway';
      } finally {
        await ctx.close().catch(() => {});
      }
    });

    await step('No errors in the console', async () => {
      const errs = (p.__errors || []).filter((e) => !/favicon|fonts|404|INTERNET_DISCONNECTED|Failed to fetch/.test(e));
      assert(!errs.length, errs.slice(0, 4).join('\n'));
    });
  } finally {
    await browser.close();
    await env.stop();
    const fail = results.filter((r) => r === 'FAIL').length;
    console.log(`\n==== ${results.length - fail} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
