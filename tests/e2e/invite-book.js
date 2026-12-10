#!/usr/bin/env node
/*
 * Invites (round 41):
 *   - links shared from the app point at the public site (config.js siteUrl) when the page is not on a public
 *     http(s) host: the APK (https://localhost), a computer on the home network; a public host shares itself;
 *   - a good invite survives a dropped connection: the code stays, «جرّب تاني» joins; only the server saying the code
 *     is wrong forgets it;
 *   - an invite to one book: the book's ⋯ «اعزم صاحب على الكتاب ده» (and Today's «إنت لوحدك» row) open the invite
 *     sheet with that book (card, message, link …/?b=<id>#join-<code>, older apps read the code as before);
 *   - after joining from it the friend lands on the book's page with «اقرا معاهم» the main button; a book that is
 *     gone opens «كتبنا»; a member already in the circle lands too;
 *   - Today for someone with no book yet: one book = the book with «اقرا معاهم»; three = a row each with its pill.
 *
 *   node tests/e2e/invite-book.js          (pictures in tests/e2e/shots/invite-book, or SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'invite-book');
const PUBLIC = 'https://mahmoudkhodier.github.io/naqra-sawa/';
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
const home = async (p) => {
  await closeAll(p);
  await p.evaluate(() => window.A.V.go('home'));
  await p.waitForSelector('#screen .home');
  await T(600);
  await closeAll(p);
};
async function pic(p, name, sel) {
  fs.mkdirSync(OUT, { recursive: true });
  // the messages that came by themselves («الخطة جاهزة», «انضميت للحلقة») leave first
  await p.waitForFunction(() => !document.querySelector('#toasts .toast'), null, { timeout: 12000 }).catch(() => {});
  const file = path.join(OUT, name + '.png');
  if (sel) await p.locator(sel).first().screenshot({ path: file });
  else await p.screenshot({ path: file });
}
async function setTheme(p, t) {
  await p.evaluate((t) => {
    window.A.U.store.set('theme', t);
    window.A.V.applyTheme();
    window.A.V.render();
  }, t);
  await T(300);
}
const route = (p) => p.evaluate(() => window.A.V.state.route);

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const VP = { allRead: false, viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 };
  const SITE = env.siteUrl.replace(/\/?$/, '/');
  let a, b, c, cid, code, B1, B2, B3;
  const TI = { B1: 'رحلة البداية', B2: 'نهر الوسط', B3: 'Atomic Habits' };
  // sign in by hand (H.newUser waits for a screen the «جرّب تاني» one isn't)
  const signIn = async (mail, url, before) => {
    const ctx = await H.newContext(browser, VP);
    const p = H.attachErrors(await ctx.newPage());
    if (before) await before(p);
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForSelector('#auth-mail', { timeout: 15000 });
    await p.fill('#auth-mail', mail);
    await p.click('#auth-email button[type=submit]');
    await p.waitForSelector('#auth-otp', { timeout: 15000 });
    await p.fill('#auth-otp', '123456');
    await p.click('#auth-code button[type=submit]');
    return p;
  };
  const joinForm = async (q, name) => {
    await q.waitForSelector('#join-name', { timeout: 20000 });
    await q.fill('#join-name', name);
    await q.click('#join-form button[type=submit]');
    await q.waitForSelector('.shell #screen', { timeout: 15000 });
    await q.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
  };
  try {
    await step('1. Shared links: the public site from the APK / a local host, a public host shares itself', async () => {
      const A0 = await H.newUser(browser, env, 'ib-owner@test.local', VP);
      a = A0.page;
      await a.fill('#cn-name', 'حلقة العزومة');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      cid = await a.evaluate(() => window.A.P.circle().id);
      code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const r = await a.evaluate((code) => {
        const { P } = window.A;
        const out = {
          cfg: P.cfg.siteUrl,
          here: P.inviteLink(code), // the test site is on 127.0.0.1: a local host
          apk: P.shareBase('https://localhost/index.html', true),
          apkWeb: P.shareBase('https://localhost/', false),
          lan: P.shareBase('http://192.168.1.20:8080/app/?x=1#home', false),
          pub: P.shareBase('https://example.org/naqra/?x=1#home', false),
          file: P.shareBase('capacitor://localhost/', false),
        };
        const n0 = P.native;
        P.native = true; // the APK
        out.native = P.inviteLink(code, 'bk1');
        P.native = n0;
        return out;
      }, code);
      assert(r.cfg === PUBLIC, 'config.js siteUrl: ' + r.cfg);
      assert(r.here === PUBLIC + '#join-' + code, 'link on a local host: ' + r.here);
      assert(r.native === PUBLIC + '?b=bk1#join-' + code, 'link in the APK: ' + r.native);
      assert(r.apk === PUBLIC && r.apkWeb === PUBLIC && r.lan === PUBLIC && r.file === PUBLIC, 'local bases: ' + JSON.stringify(r));
      assert(r.pub === 'https://example.org/naqra/', 'a public host: ' + r.pub);
      // the invite sheet copies it
      await a.evaluate(() => window.A.V.go('circle'));
      await a.click('[data-act="invite"]');
      await a.waitForSelector('#inv-url', { state: 'attached' }); // hidden unless a copy fails (circle-fix-1)
      const shown = (await a.textContent('#inv-url')).trim();
      assert(shown === PUBLIC + '#join-' + code, 'the sheet: ' + shown);
      await closeAll(a);
      return r.native;
    });

    await step('2. Owner: a book with a plan, its ⋯ «اعزم صاحب على الكتاب ده» → the sheet names it, the link carries it', async () => {
      await home(a);
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '4');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      B1 = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      await closeAll(a);
      // today is portion 3 (the plan began 2 days ago)
      await a.evaluate(async ([id, t0]) => {
        const { D, S, U, V } = window.A;
        const b = V.clean(S.books.get(id));
        const t = U.today();
        await D.set(`books/${id}`, Object.assign({}, b, { title: t0, wirds: b.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(t, i - 2), due: U.addDays(t, i - 2) })) }));
      }, [B1, TI.B1]);
      await until(a, 'plan moved', ([id, t0]) => window.A.S.books.get(id).title === t0 && window.A.S.books.get(id).wirds[2].due === window.A.U.today(), [B1, TI.B1]);
      // Today: «إنت لوحدك» has the book's invite too (there's nobody else yet: the circle-of-one row)
      await home(a);
      const rs = await a.$eval('.race.solo [data-act="invite"]', (e) => e.dataset.b);
      assert(rs === B1, 'the solo row invites to ' + rs);
      await a.evaluate((id) => window.A.V.go('book-' + id), B1);
      await a.waitForSelector('.bookpage');
      await a.click('.bp-actions [data-act="book-menu"]');
      await a.waitForSelector('.menu-sheet');
      const item = a.locator('.menu-sheet button', { hasText: 'اعزم صاحب' }); // the ⋯ tile's short words (book-r1-5)
      assert((await item.count()) === 1, 'no menu item');
      await item.click();
      await a.waitForSelector('.sheet.inv-book #inv-card img', { timeout: 8000 });
      const sh = await a.$eval('.sheet.inv-book', (e) => ({ head: e.querySelector('.sh-head').textContent.replace(/\s+/g, ' '), lead: e.querySelector('.sh-body > p.muted').textContent, url: e.querySelector('#inv-url').textContent.trim() }));
      assert(/اعزم صاحب على الكتاب ده/.test(sh.head), 'head: ' + sh.head);
      assert(sh.lead.includes('⁨' + TI.B1 + '⁩'), 'lead names the book in FSI/PDI: ' + sh.lead);
      assert(sh.url === `${PUBLIC}?b=${B1}#join-${code}`, 'link: ' + sh.url);
      // older apps read the code from such a link exactly as before (the hash is unchanged)
      const old = await a.evaluate((u) => (new URL(u).hash || '').match(/^#join-([a-z0-9]{6,32})$/i)[1], sh.url);
      assert(old === code, 'the code an older app reads: ' + old);
      const shared = await a.evaluate(async () => {
        let got = null;
        navigator.canShare = () => true;
        navigator.share = async (d) => (got = { text: d.text, files: (d.files || []).length });
        document.querySelector('.sheet.inv-book [data-share-card]').click();
        for (let i = 0; i < 50 && !got; i++) await new Promise((r) => setTimeout(r, 100));
        return got;
      });
      assert(shared && shared.files === 1 && shared.text.includes('⁨' + TI.B1 + '⁩') && shared.text.includes(`?b=${B1}#join-`), 'shared: ' + JSON.stringify(shared));
      await pic(a, '1-book-invite-sheet');
      await setTheme(a, 'dark');
      await T(400);
      await pic(a, '1-book-invite-sheet-dark');
      await setTheme(a, 'light');
      await closeAll(a);
      return shared.text.replace(/\n/g, ' ⏎ ');
    });

    await step('3. A dropped connection keeps the invite: «جرّب تاني» joins and lands on the book with «اقرا معاهم»', async () => {
      let blocked = true;
      b = await signIn('ib-sara@test.local', `${SITE}?b=${B1}#join-${code}`, (p) =>
        p.route('**/rest/v1/rpc/join_circle', (r) => (blocked ? r.abort('aborted') : r.continue())),
      );
      await b.waitForSelector('.join-retry [data-auth="join-retry"]', { timeout: 20000 });
      const kept = await b.evaluate(() => [window.A.U.store.get('pendingJoin', null), window.A.U.store.get('pendingJoinBook', null)]);
      assert(kept[0] === code && kept[1] === B1, 'kept: ' + JSON.stringify(kept));
      const t = (await b.textContent('.join-retry')).replace(/\s+/g, ' ');
      assert(/الدعوة لسه محفوظة/.test(t) && !/اطلب لينك جديد/.test(t), 'retry screen: ' + t);
      assert(!(await b.$('[data-auth="join-later"]')), '«بعدين» with no circle on this phone');
      // the URL no longer shows the book or the code
      const href = await b.evaluate(() => location.search + location.hash);
      assert(!/b=|join-/.test(href), 'url: ' + href);
      // still offline: «جرّب تاني» says so again, the invite stays
      await b.click('[data-auth="join-retry"]');
      await b.waitForSelector('#toasts .toast [data-auth="join-retry"]', { timeout: 8000 });
      assert((await b.evaluate(() => window.A.U.store.get('pendingJoin', null))) === code, 'lost after a second failure');
      // back online
      blocked = false;
      await b.click('.join-retry [data-auth="join-retry"]');
      await joinForm(b, 'سارة');
      await until(b, 'on the book page', (id) => !!(window.A && window.A.V && window.A.V.state) && window.A.V.state.route === 'book-' + id && !!document.querySelector('.bookpage'), B1, 10000);
      await T(500);
      const bp = await b.evaluate(() => {
        const j = document.querySelector('.bp-card .bp-join');
        const blue = [...document.querySelectorAll('.bp-card .btn')].filter((x) => !x.classList.contains('ghost') && x.offsetParent);
        return { join: !!j && j.offsetParent !== null && /اقرا معاهم/.test(j.textContent), blue: blue.map((x) => x.textContent.trim()) };
      });
      assert(bp.join && bp.blue.length === 1 && /اقرا معاهم/.test(bp.blue[0]), 'book page: ' + JSON.stringify(bp));
      assert(!(await b.evaluate(() => window.A.U.store.get('joinBook', null))), 'joinBook kept');
      await pic(b, '2-new-member-lands-on-book');
      await b.unroute('**/rest/v1/rpc/join_circle'); // a route left on the page can stall a later reload's scripts
      // back-where: a landing has nowhere known to go back to: the book's pill says «كتبنا», as before
      const pill = await b.$eval('#screen .bp-bar > .back', (e) => ({ t: e.textContent.replace(/\s+/g, ' ').trim(), fall: e.dataset.fall || '', trail: window.A.V.trail.length }));
      assert(pill.t === 'كتبنا' && pill.fall === 'books' && pill.trail === 0, 'the landing\'s pill: ' + JSON.stringify(pill));
      // back = Today
      await b.evaluate(() => window.A.V.back());
      await b.waitForSelector('#screen .home');
      return 'landed on ' + (await route(b));
    });

    await step('4. A wrong code is forgotten (the server says so); the network one was not', async () => {
      const r = await b.evaluate(async () => {
        const { Auth, U } = window.A;
        const res = await Auth.join('deadbeef0000');
        return { res, pending: U.store.get('pendingJoin', null) };
      });
      assert(r.res === false && r.pending === null, 'wrong code: ' + JSON.stringify(r));
      await b.waitForSelector('#toasts .toast.warn');
      const w = (await b.textContent('#toasts .toast.warn')).replace(/\s+/g, ' ');
      assert(/مش شغال/.test(w), 'toast: ' + w);
    });

    await step('5. Today with one book I don\'t read: the book, where the circle is, who reads it, «اقرا معاهم»', async () => {
      // هدى joins by the plain link (no book)
      c = await signIn('ib-hoda@test.local', `${SITE}#join-${code}`);
      await joinForm(c, 'هدى');
      await home(c);
      assert((await route(c)) === 'home', 'route: ' + (await route(c)));
      await c.waitForSelector('.others-empty.oe-one');
      const card = await c.$eval('.others-empty.oe-one', (e) => ({
        t: e.textContent.replace(/\s+/g, ' '),
        title: e.querySelector('.oe-book .t-title').textContent,
        where: (e.querySelector('.oe-w') || {}).textContent || '',
        faces: (e.querySelector('.rf') || {}).textContent || '',
        blue: [...e.querySelectorAll('.btn')].filter((x) => !x.classList.contains('ghost')).map((x) => x.textContent.trim()),
        go: e.querySelector('.oe-book').dataset.go,
        h: Math.round(e.querySelector('.oe-join').getBoundingClientRect().height),
        seeH: Math.round(e.querySelector('.oe-see').getBoundingClientRect().height),
      }));
      assert(card.title === TI.B1 && card.go === 'book-' + B1, 'book: ' + JSON.stringify(card));
      assert(/الحلقة في الورد ٣/.test(card.where) && /ص ٩–١٢/.test(card.where), 'where: ' + card.where);
      assert(/واحد بيقراه/.test(card.faces), 'faces: ' + card.faces);
      assert(card.blue.length === 1 && /اقرا معاهم/.test(card.blue[0]), 'blue buttons: ' + card.blue);
      assert(card.h >= 44 && card.seeH >= 44, 'tap sizes: ' + card.h + ' / ' + card.seeH);
      assert(!/متأخر/.test(card.t), '«متأخر» on the card');
      await pic(c, '3-today-one-book');
      await setTheme(c, 'dark');
      await pic(c, '3-today-one-book-dark');
      await setTheme(c, 'light');
      return card.where;
    });

    await step('6. Three books: a row each with its «اقرا معاهم» pill, «شوف كتبنا» under them; a pill joins', async () => {
      [B2, B3] = await a.evaluate(async ([id, TI]) => {
        const { D, S, U, V } = window.A;
        const b0 = V.clean(S.books.get(id));
        const t = U.today();
        const at = (k) => b0.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(t, i + k), due: U.addDays(t, i + k) }));
        await D.set('books/ibbook2', Object.assign({}, b0, { title: TI.B2, wirds: at(0), addedAt: U.nowIso(), addedBy: S.me }));
        await D.set('books/ibbook3', Object.assign({}, b0, { title: TI.B3, author: 'James Clear', wirds: at(-1), addedAt: U.nowIso(), addedBy: S.me }));
        return ['ibbook2', 'ibbook3'];
      }, [B1, TI]);
      await until(c, 'three books on هدى\'s phone', ([x, y]) => window.A.S.books.has(x) && window.A.S.books.has(y), [B2, B3], 15000);
      await home(c);
      await c.waitForSelector('.others-empty .oe-list');
      const card = await c.$eval('.others-empty', (e) => ({
        h: e.querySelector('h2').textContent,
        rows: [...e.querySelectorAll('.oe-list .bj-row')].map((r) => ({ t: r.querySelector('.bj-t b').textContent, pill: !!r.querySelector('.pill.bj-in[data-act="book-join"]'), h: Math.round(r.querySelector('.bj-in').getBoundingClientRect().height), go: r.querySelector('.oe-main').dataset.go })),
        books: !!e.querySelector('[data-go="books"]'),
        one: e.classList.contains('oe-one'),
        lbl: e.querySelector('.bj-in').getAttribute('aria-label'),
      }));
      assert(!card.one && /الحلقة بتقرا ٣ كتب/.test(card.h), 'head: ' + card.h);
      assert(card.rows.length === 3 && card.rows.every((r) => r.pill && r.h >= 44 && /^book-/.test(r.go)), 'rows: ' + JSON.stringify(card.rows));
      assert(card.books, 'no «شوف كتبنا»');
      assert(/⁨.+⁩/.test(card.lbl), 'pill label without FSI/PDI: ' + card.lbl);
      await pic(c, '4-today-three-books');
      // «اقرا معاهم» on B2 (its first portion): in at once, Today shows its card
      await c.click(`.others-empty .bj-in[data-b="${B2}"]`);
      await until(c, 'in B2', (id) => window.A.G.reads(window.A.S.books.get(id)), B2);
      await home(c);
      await c.waitForSelector('.hero');
      assert(!(await c.$('.others-empty')), 'the empty card stayed');
      return card.rows.map((r) => r.t).join(' • ');
    });

    await step('7. A book that is gone opens «كتبنا»; a member already in the circle lands on the book too', async () => {
      const x = await signIn('ib-x@test.local', `${SITE}?b=nosuchbook#join-${code}`);
      await joinForm(x, 'خالد');
      await until(x, 'on «كتبنا»', () => !!(window.A && window.A.V && window.A.V.state) && window.A.V.state.route === 'books' && !!document.querySelector('#screen .books'), null, 12000);
      // سارة opens a link to B3 while already in the circle
      await b.goto(`${SITE}?b=${B3}#join-${code}`, { waitUntil: 'load' });
      await until(b, 'on B3', (id) => !!(window.A && window.A.V && window.A.V.state) && window.A.V.state.route === 'book-' + id && !!document.querySelector('.bookpage .bp-join'), B3, 20000);
      await x.context().close();
    });

    await step('8. English and فصحى: the sheet and the card', async () => {
      await home(c);
      await c.evaluate(() => window.A.D.saveProg('ibbook2', { in: 0 }));
      await until(c, 'out of B2', () => !window.A.G.reads(window.A.S.books.get('ibbook2')));
      for (const [lang, want, sheet] of [['en', /Read with them/, /Invite a friend to this book/], ['ar', /اقرأ معهم/, /ادعُ صديقًا إلى هذا الكتاب/]]) {
        await c.evaluate((l) => window.A.L.set(l), lang);
        await home(c);
        const t = (await c.textContent('.others-empty')).replace(/\s+/g, ' ');
        assert(want.test(t), lang + ' card: ' + t);
        await c.evaluate((id) => window.A.V.invite(id), B1);
        await c.waitForSelector('.sheet.inv-book');
        const h = await c.textContent('.sheet.inv-book .sh-head');
        assert(sheet.test(h), lang + ' sheet: ' + h);
        await closeAll(c);
      }
      await c.evaluate(() => window.A.L.set('eg'));
    });

    await step('9. No console errors', async () => {
      const errs = [...(a.__errors || []), ...(b.__errors || []), ...(c.__errors || [])].filter((e) => !/favicon|fonts|404|join_circle/.test(e));
      assert(!errs.length, errs.slice(0, 4).join(' | '));
    });
  } finally {
    await browser.close();
    await env.stop();
  }
  const f = results.filter((x) => x === 'FAIL').length;
  console.log(`\n==== invite-book: ${results.length - f}/${results.length} passed`);
  process.exit(f ? 1 : 0);
})();
