#!/usr/bin/env node
/*
 * «اليوم» with several books (round 35, the owner's pick «رف فوق الكارت») and the five small fixes:
 *   - the strip of book tabs: hidden with one book in total; shown with two; my private books in progress join it
 *     (a lock on the tab, their own card: «لوحدي», ٪, one read button, no path / late row / race); a tap switches the
 *     card and «مين وصل فين» in place; the pick is kept on this phone, back to the book due first when it ends;
 *   - F1 the calm card («متأخر» once, the «فاضل» line counts this portion only, one row that opens «خطة اللحاق»,
 *     which holds what left the card); F2 «كتبنا» says late in portions; F3 «الأوراد كلها» opens with the current
 *     portion near the far edge; F4 the numbers over the grid are inside it; F5 «مين وصل فين» names its book.
 *
 *   node tests/e2e/home-books.js          (pictures in tests/e2e/shots/home-books, or SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'home-books');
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
  await T(700);
  await closeAll(p); // a badge or celebration that came by itself
};
const txt = (p, sel) => p.evaluate((s) => ((document.querySelector(s) || {}).textContent || '').replace(/\s+/g, ' ').trim(), sel);
async function pic(p, name, sel) {
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, name + '.png');
  if (sel) await p.locator(sel).first().screenshot({ path: file });
  else await p.screenshot({ path: file });
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, s, B1, B2, P1, P2, cid;
  const VP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  try {
    await step('One book in total: no strip, the card alone, «مين وصل فين» names no book', async () => {
      const A = await H.newUser(browser, env, 'hb-owner@test.local', VP);
      a = A.page;
      await a.fill('#cn-name', 'حلقة الكتب');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '4');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      B1 = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const U2 = await H.newUser(browser, env, 'hb-sara@test.local', Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, VP));
      s = U2.page;
      await s.waitForSelector('#join-name', { timeout: 20000 });
      await s.fill('#join-name', 'سارة');
      await s.click('#join-form button[type=submit]');
      await s.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await s.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      // the plan began 6 days ago: today is portion 7, I'm on portion 3 (4 late, 2 pages read of it); سارة on time
      await a.evaluate(async (id) => {
        const { D, S, U, V } = window.A;
        const b = S.books.get(id);
        const t = U.today();
        const wirds = b.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(t, i - 6), due: U.addDays(t, i - 6) }));
        await D.set(`books/${id}`, Object.assign({}, V.clean(b), { wirds }));
      }, B1);
      await until(a, 'plan moved', (id) => window.A.S.books.get(id).wirds[6].due === window.A.U.today(), B1);
      await a.evaluate(async (id) => {
        const { D, S, G } = window.A;
        const ws = G.wirds(S.books.get(id));
        const done = {};
        ws.slice(0, 2).forEach((w) => (done[w.id] = new Date(w.due + 'T20:00:00').toISOString()));
        await D.saveProg(id, () => ({ done, seen: [[1, ws[1].to + 2]], last: ws[1].to + 3 }));
      }, B1);
      await until(s, 'book on سارة\'s phone', (id) => (window.A.S.books.get(id) || {}).wirds && window.A.S.books.get(id).wirds[6].due === window.A.U.today(), B1);
      await s.evaluate(async (id) => {
        const { D, S, G } = window.A;
        const ws = G.wirds(S.books.get(id));
        const done = {};
        ws.slice(0, 6).forEach((w) => (done[w.id] = new Date(w.due + 'T20:00:00').toISOString()));
        await D.saveProg(id, () => ({ done, seen: [[1, ws[5].to]], last: ws[5].to + 1 }));
      }, B1);
      await until(a, 'سارة\'s progress', (id) => !!window.A.D.prog(id, [...window.A.S.members.keys()].find((u) => u !== window.A.S.me)), B1);
      await home(a);
      assert(await a.$('.hero'), 'no card');
      assert(!(await a.$('.hb-tabs')), 'a strip with one book');
      assert(await a.$('.race'), 'no race card');
      assert(!(await a.$('.race .rc-book')), 'the race names its book with one book being read');
      await pic(a, 'one-book');
    });

    await step('F1: «متأخر» once; the «فاضل» line counts this portion only; one row opens «خطة اللحاق» with what left the card', async () => {
      const t = await txt(a, '.hero');
      const n = (t.match(/متأخر/g) || []).length;
      assert(n === 1, `«متأخر» ${n} times: ${t}`);
      assert(/متأخر ٤ أوراد/.test(await txt(a, '.hero .tag.late')), 'tag: ' + (await txt(a, '.hero .tag.late')));
      const st = await txt(a, '.hero .hi-st');
      // portion 3 is pages 9–12, pages 9–10 read: 2 left (not the 16+ pages of the 4 late portions)
      assert(/فاضل صفحتين/.test(st) && !/تلحق/.test(st), 'status line: ' + st);
      assert(!(await a.$('.hero .catchup')) && !(await a.$('.hero .hi-slow')), 'the pink box or the catch-up line is still on the card');
      assert(!(await a.$('.hero [data-act="join-sheet"]')) && !(await a.$('.hero .cu-row [data-act="read"]')), 'a button that moved is still on the card');
      const row = await txt(a, '.hero .cu-row');
      assert(/اقرا ١٠ صفحات بس النهارده/.test(row) && /خطة اللحاق/.test(row), 'row: ' + row);
      // the row sits under the read button
      const order = await a.evaluate(() => {
        const r = document.querySelector('.hero .cu-row').getBoundingClientRect().top;
        const b = document.querySelector('.hero .cta').getBoundingClientRect().top;
        return r > b;
      });
      assert(order, 'the row is above the read button');
      const h = await a.evaluate(() => document.querySelector('.hero .cu-row').getBoundingClientRect().height);
      assert(h >= 44, 'row height ' + h);
      await pic(a, 'f1-card', '.hero');
      await a.click('.hero .cu-row');
      await a.waitForSelector('.sheet .cu');
      const sh = await txt(a, '.sheet .cu');
      // the 4 late portions' unread pages: 2 + 4 + 4 + 4
      assert(/إنت متأخر ٤ أوراد \(١٤ صفحة • حوالي/.test(sh), 'sheet lead: ' + sh.slice(0, 120));
      assert(/لو قريت (وردين|٣ أوراد) في اليوم هتلحقهم/.test(sh), 'no «لو قريت وردين…» in the sheet');
      assert(/اقرا ١٠ صفحات بس النهارده وانت كده بتقرّب/.test(sh), 'no small step in the sheet');
      assert(/يلا ١٠ صفحات/.test(await txt(a, '.sheet .cu .cu-step [data-act="read"]')), 'no «يلا ١٠ صفحات» in the sheet');
      assert(await a.$('.sheet .cu .cu-with'), 'no «كمّل مع الحلقة من النهارده» in the sheet (4 late)');
      assert(/ابدأ من الورد ٣/.test(await txt(a, '.sheet .cu .cu-btns .btn.big')), 'main button');
      await pic(a, 'f1-sheet', '.sheet');
      // «يلا ١٠ صفحات» opens the book at my place in portion 3
      await a.click('.sheet .cu .cu-step [data-act="read"]');
      await until(a, 'reader open', () => window.A.R.isOpen(), null, 20000);
      await a.evaluate(() => window.A.R.close(true));
      await T(400);
      return st;
    });

    await step('F2: «كتبنا» says late in portions, as «اليوم» does', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      await a.waitForSelector('.rcard');
      const t = await txt(a, '.rcard .rc-w');
      assert(/متأخر ٤ أوراد/.test(t) && !/يوم/.test(t), '«كتبنا»: ' + t);
      return t;
    });

    await step('Two books: the strip shows, the book due first is the first tab, «مين وصل فين» names its book (F5)', async () => {
      B2 = await a.evaluate(async () => {
        const { D, S, U } = window.A;
        const t = U.today();
        const id = D.newId();
        const wirds = Array.from({ length: 8 }, (_, i) => ({ id: 'w' + (i + 1), n: i + 1, from: i * 10 + 1, to: (i + 1) * 10, start: U.addDays(t, i * 2 - 1), due: U.addDays(t, i * 2 + 1) }));
        await D.set(`books/${id}`, { title: 'اللص والكلاب', author: 'نجيب محفوظ', lang: 'ar', pages: 80, parts: [], cover: null, addedBy: S.me, addedAt: new Date().toISOString(), status: 'reading', wirds });
        return id;
      });
      await until(a, 'second book', (id) => window.A.S.books.has(id), B2);
      await home(a);
      const tabs = await a.$$eval('.hb-tab', (x) => x.map((e) => e.dataset.b));
      assert(tabs.length === 2 && tabs[0] === B1 && tabs[1] === B2, 'tabs: ' + tabs.join());
      assert(await a.$(`.hb-tab.on[data-b="${B1}"]`), 'the first tab is not the chosen one');
      assert(await a.$(`.hb-tab[data-b="${B1}"] .hb-m.late`), 'no late count on the late book');
      assert(await a.$(`.race[data-b="${B1}"] .rc-book`), 'the race names no book');
      const t1 = await a.evaluate((id) => window.A.S.books.get(id).title, B1);
      assert((await txt(a, '.race .rc-book bdi')) === t1, 'race book: ' + (await txt(a, '.race .rc-book bdi')));
      const box = await a.evaluate(() => [...document.querySelectorAll('.hb-tab')].map((e) => Math.round(e.getBoundingClientRect().height)));
      assert(box.every((h) => h >= 44), 'tab heights ' + box);
      await pic(a, 'two-books');
    });

    await step('Private books: one in progress joins the strip with a lock; one not started and one finished do not', async () => {
      [P1, P2] = await a.evaluate(async () => {
        const { D, U } = window.A;
        const ids = ['my-' + U.rid(10), 'my-' + U.rid(10), 'my-' + U.rid(10)];
        const at = new Date(Date.now() - 864e5).toISOString();
        await D.set(D.myBookPath(ids[0]), { title: 'فن اللامبالاة', author: 'مارك مانسون', lang: 'ar', pages: 40, parts: [], cover: null, addedAt: at });
        await D.set(D.myBookPath(ids[1]), { title: 'كتاب لسه ما بدأتهوش', lang: 'ar', pages: 40, parts: [], cover: null, addedAt: at });
        await D.set(D.myBookPath(ids[2]), { title: 'كتاب خلّصته', lang: 'ar', pages: 40, parts: [], cover: null, addedAt: at });
        await D.saveProg(ids[0], () => ({ seen: [[1, 14]], last: 15 }));
        await D.saveProg(ids[2], () => ({ seen: [[1, 40]], last: 40, finished: U.nowIso() }));
        return ids;
      });
      await until(a, 'private books in', (id) => window.A.S.myBooks.size === 3 && !!window.A.D.prog(id), P1);
      await home(a);
      const tabs = await a.$$eval('.hb-tab', (x) => x.map((e) => e.dataset.b));
      assert(tabs.length === 3 && tabs[2] === P1, 'tabs: ' + tabs.join());
      assert(await a.$(`.hb-tab[data-b="${P1}"] .hb-m.my`), 'no lock on the private tab');
      return tabs.length + ' tabs';
    });

    await step('A tap switches the card and the race in place (no navigation, no scroll jump)', async () => {
      await a.evaluate(() => window.__T0 = window.A.V.state.route);
      const y0 = await a.evaluate(() => { const sc = document.scrollingElement; sc.scrollTop = 40; return sc.scrollTop; });
      await a.click(`.hb-tab[data-b="${B2}"]`);
      await until(a, 'card switched', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`) && /اللص والكلاب/.test(document.querySelector('.hero .book-t').textContent), B2);
      const y1 = await a.evaluate(() => document.scrollingElement.scrollTop);
      assert(Math.abs(y1 - y0) < 2, `scroll moved ${y0} → ${y1}`);
      assert((await a.evaluate(() => window.A.V.state.route)) === 'home', 'navigated away');
      assert(await a.$(`.race[data-b="${B2}"]`), 'the race did not follow');
      assert((await txt(a, '.race .rc-book bdi')) === 'اللص والكلاب', 'race book: ' + (await txt(a, '.race .rc-book bdi')));
      assert(!(await a.$('.hero .tag.late')) && !(await a.$('.hero .cu-row')), 'late things on the book on time');
      // «الأوراد كلها» follows too
      await a.click('[data-act="race-tab"][data-t="all"]');
      await a.waitForSelector(`.race[data-b="${B2}"] .rc-mx`);
      const n = await a.$$eval('.race .rc-mx-h', (x) => x.length);
      assert(n === 8, 'grid portions ' + n);
      await a.click('[data-act="race-tab"][data-t="now"]');
      await T(200);
      await pic(a, 'second-tab');
    });

    await step('The pick is kept on this phone; when that book is no longer read it falls back to the one due first', async () => {
      await a.reload();
      await a.waitForSelector('.shell #screen', { timeout: 20000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await home(a);
      assert(await a.$(`.hb-tab.on[data-b="${B2}"]`), 'the pick was not kept');
      const key = await a.evaluate(() => Object.keys(localStorage).find((k) => /homeBook/.test(k)) || '');
      assert(key.endsWith('homeBook:' + cid), 'key: ' + key);
      await a.evaluate(async (id) => window.A.D.update(`books/${id}`, { status: 'planned' }), B2);
      await until(a, 'book 2 planned', (id) => window.A.S.books.get(id).status === 'planned', B2);
      await home(a);
      assert(await a.$(`.hb-tab.on[data-b="${B1}"]`), 'no fall back to the book due first');
      await a.evaluate(async (id) => window.A.D.update(`books/${id}`, { status: 'reading' }), B2);
      await until(a, 'book 2 back', (id) => window.A.S.books.get(id).status === 'reading', B2);
      return key;
    });

    await step('The private book\'s card: «لوحدي», ٪, one button; no path, late row or race; its file elsewhere → pick it here', async () => {
      await home(a);
      await a.click(`.hb-tab[data-b="${P1}"]`);
      await a.waitForSelector('.hero.my-hero');
      await T(300);
      const tag = await txt(a, '.hero .tag');
      assert(/لوحدي/.test(tag) && /٣٥/.test(tag), 'tag: ' + tag);
      assert(!(await a.$('.hero .wpath')) && !(await a.$('.hero .cu-row')) && !(await a.$('.hero .tag.late')), 'plan things on a private card');
      assert(!(await a.$('.race')), 'a race for a private book');
      // never uploaded and not on this phone: «الملف على جهاز تاني», the button picks the file
      await until(a, 'checked the device', (id) => window.A.D.localBook(id) === false, P1);
      await home(a);
      const btn = await txt(a, '.hero .cta');
      assert(/اختار الملف/.test(btn) && /جهاز تاني/.test(await txt(a, '.hero')), 'away card: ' + btn);
      const [fc] = await Promise.all([a.waitForEvent('filechooser', { timeout: 5000 }), a.click('.hero .cta')]);
      assert(fc, 'no file chooser');
      await pic(a, 'private-away', '.hero');
      // with its file on this phone: «كمّل من ص ١٥» opens it
      await a.evaluate(async ({ id, b64 }) => {
        const bin = atob(b64);
        const buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        await window.A.D.putLocalBook(id, buf.buffer);
        window.A.V.render();
      }, { id: P1, b64: fs.readFileSync(PDF).toString('base64') });
      await until(a, 'button reads «كمّل»', () => /كمّل من ص ١٥/.test((document.querySelector('.hero .cta') || {}).textContent || ''));
      await pic(a, 'private-card');
      await a.click('.hero .cta');
      await until(a, 'reader open on the private book', (id) => window.A.R.isOpen() && document.querySelector('.rd'), P1, 20000);
      await a.evaluate(() => window.A.R.close(true));
      await T(400);
      return tag;
    });

    await step('A finished private book leaves the strip; the card goes back to the book due first', async () => {
      await a.evaluate(async (id) => window.A.D.saveProg(id, { finished: new Date().toISOString() }), P1);
      await until(a, 'finished', (id) => !!(window.A.D.prog(id) || {}).finished, P1);
      await home(a);
      const tabs = await a.$$eval('.hb-tab', (x) => x.map((e) => e.dataset.b));
      assert(tabs.length === 2 && !tabs.includes(P1) && !tabs.includes(P2), 'tabs: ' + tabs.join());
      assert(await a.$(`.hb-tab.on[data-b="${B1}"]`), 'not back on the first book');
    });

    await step('F3/F4: «الأوراد كلها» opens with the current portion near the far edge; its numbers sit inside the grid', async () => {
      // a longer plan so the grid scrolls: 20 portions, today is 14
      await a.evaluate(async (id) => {
        const { D, S, U, V } = window.A;
        const b = S.books.get(id);
        const t = U.today();
        const wirds = Array.from({ length: 20 }, (_, i) => ({ id: 'w' + (i + 1), n: i + 1, from: i * 2 + 1, to: i * 2 + 2, start: U.addDays(t, i - 13), due: U.addDays(t, i - 13) }));
        await D.set(`books/${id}`, Object.assign({}, V.clean(b), { wirds }));
      }, B1);
      await until(a, 'new plan', (id) => window.A.S.books.get(id).wirds.length === 20, B1);
      await home(a);
      await a.click('[data-act="race-tab"][data-t="all"]');
      await a.waitForSelector('.race .rc-mx-h.cur');
      await T(400);
      const m = await a.evaluate(() => {
        const w = document.querySelector('.race .rc-mx-wrap').getBoundingClientRect();
        const c = document.querySelector('.race .rc-mx-h.cur').getBoundingClientRect();
        const hs = [...document.querySelectorAll('.race .rc-mx-h')].map((h) => h.getBoundingClientRect());
        return { far: c.left - w.left, ww: w.width, inside: c.left >= w.left && c.right <= w.right, top: Math.min(...hs.map((r) => r.top)) - w.top };
      });
      assert(m.inside && m.far < m.ww / 3, 'current portion not near the far edge: ' + JSON.stringify(m));
      assert(m.top >= 0, 'numbers above the grid\'s top: ' + JSON.stringify(m));
      await pic(a, 'f3-grid', '.race');
      await a.evaluate(() => document.querySelector('[data-act="race-tab"][data-t="now"]').click());
      return JSON.stringify(m);
    });

    await step('360px phone, a laptop, dark: no sideways page scroll, tabs 44px+', async () => {
      await a.evaluate(async (id) => window.A.D.saveProg(id, { finished: null }), P1);
      for (const [w, h] of [[360, 780], [1280, 800]]) {
        await a.setViewportSize({ width: w, height: h });
        await home(a);
        const r = await a.evaluate(() => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth, tabs: [...document.querySelectorAll('.hb-tab')].map((e) => Math.round(e.getBoundingClientRect().height)) }));
        assert(r.sw <= r.iw + 1, `page wider than the screen at ${w}: ${r.sw}`);
        assert(r.tabs.length === 3 && r.tabs.every((x) => x >= 44), `tabs at ${w}: ${r.tabs}`);
        await pic(a, 'strip-' + w);
      }
      await a.setViewportSize({ width: 390, height: 844 });
      await a.evaluate(() => { window.A.U.store.set('theme', 'dark'); window.A.V.applyTheme(); window.A.V.render(); });
      await T(300);
      await pic(a, 'strip-dark');
      await a.evaluate(() => { window.A.U.store.set('theme', 'light'); window.A.V.applyTheme(); window.A.V.render(); });
    });

    await step('English and فصحى: the strip, the row and the sheet', async () => {
      // behind with nothing read elsewhere (the plan above changed sizes): the row is the one-line kind
      await a.evaluate(async (id) => {
        const { D, S, G } = window.A;
        const w = G.wirds(S.books.get(id))[0];
        await D.saveProg(id, () => ({ done: { [w.id]: new Date(w.due + 'T20:00:00').toISOString() }, doneR: { [w.id]: [w.from, w.to] }, doneP: [[w.from, w.to]], seen: [[1, 2]], last: 3 }));
      }, B1);
      await until(a, 'progress reset', (id) => (window.A.D.prog(id).last === 3), B1);
      const out = [];
      for (const lang of ['en', 'ar']) {
        await a.evaluate((l) => window.A.L.set(l), lang);
        await home(a);
        await a.click(`.hb-tab[data-b="${B1}"]`);
        await T(300);
        const row = await txt(a, '.hero .cu-row');
        out.push(row);
        if (lang === 'en') assert(/Just 10 pages today/.test(row) && /Catch-up plan/.test(row), 'en row: ' + row);
        else assert(/اقرأ ١٠ صفحات فقط اليوم/.test(row), 'ar row: ' + row);
        await a.click('.hero .cu-row');
        await a.waitForSelector('.sheet .cu');
        const sh = await txt(a, '.sheet .cu');
        if (lang === 'en') assert(/pages • about/.test(sh) && /and you're closer/.test(sh), 'en sheet: ' + sh.slice(0, 160));
        await closeAll(a);
      }
      await a.evaluate(() => window.A.L.set('eg'));
      return out.join(' | ');
    });

    await step('No errors in the console', async () => {
      const errs = [...(a.__errors || []), ...(s.__errors || [])].filter((e) => !/favicon|fonts|404/.test(e));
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
