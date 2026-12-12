#!/usr/bin/env node
/*
 * «اقرا معاهم» (owner's pick «ب», 2026-12-01): each member picks the circle books they read with the circle.
 *   - the adder is in; a new book is out for everyone else: not on Today, «كتبنا» shows it under «كتب تانية في
 *     الحلقة» (open while unanswered) with «اقرا معاهم» + «مش دلوقتي», never «متأخر»; the race card lists readers;
 *   - «مش دلوقتي» → prog.in 0, the section folds; «اقرا معاهم» on the first portion → in at once (an ISO time);
 *   - mid-book → no sheet (owner, 2026-12-10): «من الأول على مهلي» saved with `in`, never red; an old «ابدأ مع
 *     الحلقة» ('join', saved before) still greys the past portions;
 *   - the book page: faces + «اقرا معاهم»; ⋯ «مش هكمّل معاهم دلوقتي» with «رجّعها»;
 *   - the one-time step for older books (read in → in, never opened → in: 0 + one sheet, once);
 *   - every phone counts the same readers; «كل اللي بيقروا … خلّصوه» with 2 readers of 3;
 *   - quests, the widget and the inbox never name a book I'm out of.
 * Every member opens with allRead: false (the real rule, not the older suites' "everyone reads everything").
 *
 *   node tests/e2e/book-join.js          (pictures in tests/e2e/shots/book-join, or SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'book-join');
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
const go = async (p, scr, sel) => {
  await closeAll(p);
  await p.evaluate((x) => window.A.V.go(x), scr);
  await p.waitForSelector(sel);
  await T(500);
  await closeAll(p);
};
async function pic(p, name, sel) {
  fs.mkdirSync(OUT, { recursive: true });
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
// round 41: a docs write that fails (the fake's one query endpoint; only upserts to docs are refused, reads go on),
// and the progress merge (RPC prog_merge, g-prog) the same way
const PROG_RPC = '**/rest/v1/rpc/prog_merge';
const failDocs = async (p) => {
  await p.context().route('**/rest/v1/__query', (r) => {
    let q = null;
    try {
      q = JSON.parse(r.request().postData() || 'null');
    } catch (e) {}
    return q && q.table === 'docs' && q.method === 'upsert' ? r.abort() : r.continue();
  });
  await p.context().route(PROG_RPC, (r) => r.abort());
};
const healDocs = async (p) => {
  await p.context().unroute('**/rest/v1/__query');
  await p.context().unroute(PROG_RPC);
};
const screenText = (p) => p.evaluate(() => (document.querySelector('#screen') || document.body).textContent.replace(/\s+/g, ' '));
const homeIds = (p) => p.evaluate(() => window.A.V.homeBooks().map((b) => b.id));
const readersOn = (p, ids) => p.evaluate((ids) => Object.fromEntries(ids.map((id) => [id, window.A.G.readers(window.A.S.books.get(id)).slice().sort()])), ids);
const progIn = (p, id, uid) => p.evaluate(([id, uid]) => {
  const x = window.A.D.prog(id, uid || undefined);
  return x && 'in' in x ? x.in : undefined;
}, [id, uid || null]);
// Today on this book (the strip's pick on this phone)
const homeOn = async (p, id, cid) => {
  await closeAll(p);
  await p.evaluate(([id, cid]) => {
    window.A.U.store.set('homeBook:' + cid, id);
    window.A.V.go('home');
  }, [id, cid]);
  await p.waitForSelector('#screen .home');
  await T(500);
};

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, c, aUid, bUid, cUid, cid, code;
  let B1, B2, B4, B5;
  const TI = { B1: 'رحلة البداية', B2: 'نهر الوسط', B4: 'دفتر قديم', B5: 'دفتر تاني' };
  const VP = { allRead: false, viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 };
  const join = async (mail, name, look) => {
    const U2 = await H.newUser(browser, env, mail, Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, VP));
    const q = U2.page;
    await q.waitForSelector('#join-name', { timeout: 20000 });
    await q.fill('#join-name', name);
    if (look) {
      // first-o-1: the join screen has the sign-in screen's language and theme buttons in the same corner; a tap
      // redraws the screen at once and keeps the name typed and the character picked
      const lbl = () => q.textContent('label[for="join-name"]');
      const th = () => q.evaluate(() => document.documentElement.dataset.theme || '');
      assert(await q.isVisible('.onboard.join > .ob-top [data-auth="lang"]') && await q.isVisible('.onboard.join > .ob-top [data-auth="theme"]'), 'the join screen has the language and theme buttons');
      const box = await q.$eval('.onboard.join > .ob-top', (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top]; });
      assert(box[0] < 100 && box[1] < 40, 'the buttons sit in the top corner: ' + box);
      await q.click('#join-form .emo-b >> nth=2');
      const emo = await q.getAttribute('#join-form .emo-b >> nth=2', 'data-emo');
      await q.click('.ob-top [data-auth="lang"]');
      await until(q, 'English at once', () => document.documentElement.lang === 'en');
      assert((await lbl()).includes('Your name'), 'label: ' + (await lbl()));
      assert((await q.inputValue('#join-name')) === name, 'name kept');
      assert((await q.getAttribute(`#join-form .emo-b[data-emo="${emo}"]`, 'aria-checked')) === 'true', 'character kept');
      assert(!(await q.getAttribute('#join-form button[type=submit]', 'class')).includes('wait'), 'the join button is ready');
      const t0 = await th();
      await q.click('.ob-top [data-auth="theme"]');
      await until(q, 'theme at once', (t0) => (document.documentElement.dataset.theme || '') !== t0, t0);
      await pic(q, 'join-top-en-dark');
      await q.click('.ob-top [data-auth="theme"]');
      await q.click('.ob-top [data-auth="lang"]');
      await until(q, 'Arabic again', () => document.documentElement.lang !== 'en');
      assert((await lbl()).includes('اسمك') && (await q.inputValue('#join-name')) === name, 'back in Arabic, name kept');
    }
    await q.click('#join-form button[type=submit]');
    await q.waitForSelector('.shell #screen .home', { timeout: 15000 });
    await q.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
    return q;
  };
  try {
    await step('1. The adder is in; a new book is out for the others: not on Today, «كتبنا» asks, no «متأخر», race = readers', async () => {
      const A0 = await H.newUser(browser, env, 'bj-owner@test.local', VP);
      a = A0.page;
      await a.fill('#cn-name', 'حلقة اقرا معاهم');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      aUid = await a.evaluate(() => window.A.S.me);
      cid = await a.evaluate(() => window.A.P.circle().id);
      code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      // سارة and هدى are in the circle before any book comes
      b = await join('bj-sara@test.local', 'سارة', true);
      c = await join('bj-hoda@test.local', 'هدى');
      bUid = await b.evaluate(() => window.A.S.me);
      cUid = await c.evaluate(() => window.A.S.me);
      await until(a, 'three members', () => window.A.S.members.size === 3, null, 15000);
      // منى adds a book with a plan (4 pages a portion) that starts today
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
      // B1 from today on; B2 a copy whose plan began 4 days ago (today = portion 5), منى read 1–4 on time
      B2 = await a.evaluate(async ([id, TI]) => {
        const { D, S, U, V } = window.A;
        const b0 = V.clean(S.books.get(id));
        const t = U.today();
        const at = (k) => b0.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(t, i + k), due: U.addDays(t, i + k) }));
        await D.set(`books/${id}`, Object.assign({}, b0, { title: TI.B1, wirds: at(0) }));
        await D.set('books/bjmidbook', Object.assign({}, b0, { title: TI.B2, wirds: at(-4), addedAt: new Date(Date.now() + 1000).toISOString(), addedBy: S.me }));
        return 'bjmidbook';
      }, [B1, TI]);
      await until(a, 'B2 here', (id) => !!window.A.S.books.get(id), B2);
      await a.evaluate(async (id) => {
        const { D, S, G } = window.A;
        const done = {};
        G.wirds(S.books.get(id)).slice(0, 4).forEach((w) => (done[w.id] = new Date(w.due + 'T20:00:00').toISOString()));
        await D.saveProg(id, () => ({ done, seen: [[1, 16]], last: 17 }));
      }, B2);
      for (const q of [b, c]) await until(q, 'both books on her phone', ([x, y, t]) => {
        const S = window.A.S;
        return S.books.has(x) && S.books.has(y) && S.books.get(x).title === t && (S.books.get(y).wirds || []).length === 10;
      }, [B1, B2, TI.B1], 15000);
      // the adder reads both
      const aR = await a.evaluate(([x, y]) => [x, y].map((id) => window.A.G.reads(window.A.S.books.get(id))), [B1, B2]);
      assert(aR[0] && aR[1], 'the adder reads: ' + aR);
      // سارة: out of both
      const bR = await b.evaluate(([x, y]) => [x, y].map((id) => window.A.G.reads(window.A.S.books.get(id))), [B1, B2]);
      assert(!bR[0] && !bR[1], 'سارة reads: ' + bR);
      const late = await b.evaluate(([x, y]) => [x, y].map((id) => window.A.G.behind(window.A.S.books.get(id)).late.length), [B1, B2]);
      assert(late[0] === 0 && late[1] === 0, 'G.behind late: ' + late);
      // Today: no strip, no card for them; the card «الحلقة بتقرا …» leads to «كتبنا»
      await go(b, 'home', '#screen .home');
      assert(!(await homeIds(b)).length, 'V.homeBooks: ' + (await homeIds(b)));
      assert(!(await b.$('.hb-tab')) && !(await b.$('.hero')), 'a strip or a card on Today');
      await b.waitForSelector('.others-empty');
      const oe = (await b.textContent('.others-empty')).replace(/\s+/g, ' ');
      assert(/الحلقة بتقرا/.test(oe) && /اقرا معاهم/.test(oe) && !/اختار اللي هتقراه معاهم/.test(oe), 'others card: ' + oe);
      assert(await b.$('.others-empty [data-go="books"]'), 'no way to «كتبنا»');
      let txt = await screenText(b);
      assert(!/متأخر/.test(txt), '«متأخر» on Today');
      await pic(b, '1-sara-today-others');
      // the widget says where to pick a book
      const wd = await b.evaluate(() => window.A.Widget.data());
      assert(!wd.book && /اختار كتاب تقراه مع الحلقة/.test(wd.empty || ''), 'widget: ' + JSON.stringify(wd));
      // «كتبنا»: «كتب تانية في الحلقة ٢» (a count pill) open, each with «اقرا معاهم» + «مش دلوقتي», no progress bar
      await go(b, 'books', '#screen .books');
      await b.waitForSelector('.lib-others.open .lx-list');
      const head = (await b.textContent('.lib-others .lx-head')).replace(/\s+/g, ' ');
      assert(/كتب تانية في الحلقة ٢/.test(head), 'head: ' + head);
      const rows = await b.$$eval('.lib-others .lx-row', (rs) => rs.map((r) => ({ id: r.querySelector('[data-act="book-join"]').dataset.b, join: /اقرا معاهم/.test(r.textContent), skip: !!r.querySelector('[data-act="book-skip"]'), bar: !!r.querySelector('.bar, progress'), faces: (r.querySelector('.rf') || {}).textContent || '' })));
      assert(rows.length === 2 && rows.every((r) => r.join && r.skip && !r.bar), 'rows: ' + JSON.stringify(rows));
      assert(rows.every((r) => /واحد بيقراه/.test(r.faces)), 'faces: ' + rows.map((r) => r.faces).join(' | '));
      const reading = (await b.textContent('.lib-sec')).replace(/\s+/g, ' ');
      assert(/لسه مختارتش كتاب/.test(reading), '«بنقرأ دلوقتي»: ' + reading);
      txt = await screenText(b);
      assert(!/متأخر/.test(txt), '«متأخر» on «كتبنا»');
      await pic(b, '2-sara-books-others');
      await setTheme(b, 'dark');
      await pic(b, '2-sara-books-others-dark');
      await setTheme(b, 'light');
      // منى's race card on B1: she is its only reader («إنت لوحدك»), nobody else listed
      await homeOn(a, B1, cid);
      await a.waitForSelector('.race');
      const race = (await a.textContent('.race')).replace(/\s+/g, ' ');
      assert((await a.$('.race.solo')) && /لوحدك/.test(race), 'race: ' + race);
      assert(!(await a.$('.race .rc-row')), 'race rows for non-readers');
      return `others ${rows.length} • widget «${wd.empty}»`;
    });

    await step('2. «مش دلوقتي» → prog.in 0, the section folds', async () => {
      for (const id of [B1, B2]) {
        await b.click(`.lib-others .lx-skip[data-b="${id}"]`);
        await until(b, 'in 0', (id) => (window.A.D.prog(id) || {}).in === 0, id);
        await T(300);
      }
      await until(b, 'folded', () => {
        const s = document.querySelector('.lib-others');
        return s && !s.classList.contains('open') && !s.querySelector('.lx-list');
      });
      const exp = await b.getAttribute('.lib-others .lx-head', 'aria-expanded');
      assert(exp === 'false', 'aria-expanded ' + exp);
      // the other phones see her answer
      await until(a, 'منى sees in 0', ([id, u]) => (window.A.D.prog(id, u) || {}).in === 0, [B1, bUid]);
      await pic(b, '3-sara-books-folded');
      return 'B1/B2 in = 0';
    });

    await step('3. «اقرا معاهم» on a book still on its first portion → in at once, on Today', async () => {
      await b.click('.lib-others .lx-head');
      await b.waitForSelector('.lib-others.open .lx-list');
      await b.click(`.lib-others .lx-join[data-b="${B1}"]`);
      await until(b, 'in = an ISO time', (id) => {
        const v = (window.A.D.prog(id) || {}).in;
        return typeof v === 'string' && Date.parse(v) > 0;
      }, B1);
      assert(!(await b.$('.jsheet')), 'a sheet for a book on its first portion');
      const v = await progIn(b, B1);
      await go(b, 'home', '#screen .home .hero');
      const ids = await homeIds(b);
      assert(ids.length === 1 && ids[0] === B1, 'Today: ' + ids);
      const hero = (await b.textContent('.hero')).replace(/\s+/g, ' ');
      assert(hero.includes(TI.B1), 'hero: ' + hero.slice(0, 80));
      await pic(b, '4-sara-today-joined');
      // منى's race now lists her and سارة, not هدى
      await until(a, 'منى sees her in', ([id, u]) => window.A.G.reads(window.A.S.books.get(id), u), [B1, bUid]);
      await homeOn(a, B1, cid);
      await a.waitForSelector('.race .rc-row');
      const us = await a.$$eval('.race .rc-row', (x) => x.map((e) => e.dataset.uid).sort());
      assert(us.join() === [aUid, bUid].sort().join(), 'race rows: ' + us);
      return 'in ' + v;
    });

    await step('4. Mid-book → the welcome sheet (no choice): «مش دلوقتي» joins nothing, «يلا نبدأ» saves «على مهلي» with `in`, never red; an old «ابدأ مع الحلقة» still greys the past', async () => {
      await go(b, 'books', '#screen .books');
      await b.waitForSelector(`.lib-others.open .lx-join[data-b="${B2}"]`);
      // owner, 2026-12-10 («ج»): nobody starts a book from its middle; one sheet says so, with one button
      await b.click(`.lib-others .lx-join[data-b="${B2}"]`);
      await b.waitForSelector('.sheet.wsheet-s .wsheet', { timeout: 8000 });
      const ws = await b.$eval('.sheet.wsheet-s', (e) => ({ head: e.querySelector('.sh-head').textContent, lead: e.querySelector('.js-lead').textContent, tip: !!e.querySelector('.ws-tip'), go: !!e.querySelector('.ws-go'), not: !!e.querySelector('.ws-not'), tiles: e.querySelectorAll('.js-o').length }));
      assert(/أهلًا بيك في/.test(ws.head) && /الحلقة وصلت للورد/.test(ws.lead) && /على مهلك/.test(ws.lead) && ws.tip && ws.go && ws.not && !ws.tiles, 'the welcome: ' + JSON.stringify(ws));
      await T(700); // the sheet's slide in
      await pic(b, '4-welcome');
      // «مش دلوقتي» closes it and joins nothing
      await b.click('.sheet.wsheet-s .ws-not');
      await until(b, 'closed', () => !document.querySelector('.sheet.wsheet-s'));
      const not = await b.evaluate((id) => ({ in: (window.A.D.prog(id) || {}).in, from: (window.A.D.prog(id) || {}).from || null }), B2);
      assert(typeof not.in !== 'string' && !not.from, 'after «مش دلوقتي»: ' + JSON.stringify(not));
      // a save that fails says so in the sheet, which stays with its button; nothing half-saved, no «تمام!»
      await b.click(`.lib-others .lx-join[data-b="${B2}"]`);
      await b.waitForSelector('.sheet.wsheet-s .ws-go', { timeout: 8000 });
      const e0 = b.__errors.length;
      await failDocs(b);
      await b.click('.sheet.wsheet-s .ws-go');
      await b.waitForSelector('.sheet.wsheet-s .ws-err:not([hidden])', { timeout: 8000 });
      const fail = await b.evaluate((id) => ({
        open: !!document.querySelector('.sheet.wsheet-s'),
        btn: !document.querySelector('.sheet.wsheet-s .ws-go').disabled,
        in: (window.A.D.prog(id) || {}).in,
        from: (window.A.D.prog(id) || {}).from || null,
        toasts: [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | '),
      }), B2);
      await healDocs(b);
      b.__errors.splice(e0); // the blocked request
      assert(fail.open && fail.btn && typeof fail.in !== 'string' && !fail.from, 'after a failed save: ' + JSON.stringify(fail));
      assert(!/تمام!/.test(fail.toasts), 'a success toast after a failed save: ' + fail.toasts);
      // «يلا نبدأ» again: saved, closed, the slow toast
      await b.click('.sheet.wsheet-s .ws-go');
      await until(b, 'in + slow', (id) => {
        const p = window.A.D.prog(id) || {};
        return typeof p.in === 'string' && p.from && p.from.k === 'slow' && p.in === p.from.at && !p.from.w;
      }, B2);
      await until(b, 'the slow toast', () => [...document.querySelectorAll('#toasts .toast')].some((t) => /من الأول على راحتك/.test(t.textContent)));
      await until(b, 'the welcome closed', () => !document.querySelector('.sheet.wsheet-s'));
      const st = await b.evaluate((id) => {
        const { G, S } = window.A;
        const bk = S.books.get(id);
        return { s: G.wirds(bk).slice(0, 5).map((w) => G.wirdStatus(bk, w)), late: G.behind(bk).late.length, k: G.startOf(bk).k };
      }, B2);
      assert(!st.s.includes('late') && st.late === 0 && st.k === 'slow', 'سارة: ' + JSON.stringify(st));
      await homeOn(b, B2, cid);
      await b.waitForSelector('.hero');
      assert(!/متأخر/.test(await screenText(b)), '«متأخر» on سارة\'s Today');
      await pic(b, '5-sara-today-slow');
      // هدى from the book page: «اقرا معاهم» → the same welcome, «يلا نبدأ» → slow
      await go(c, 'book-' + B2, '#screen .bp-card');
      await c.click('.bp-join');
      await c.waitForSelector('.sheet.wsheet-s .ws-go', { timeout: 8000 });
      await c.click('.sheet.wsheet-s .ws-go');
      await until(c, 'slow + in', (id) => {
        const p = window.A.D.prog(id) || {};
        return typeof p.in === 'string' && p.from && p.from.k === 'slow';
      }, B2);
      await until(c, 'the welcome closed', () => !document.querySelector('.sheet.wsheet-s'));
      // old data stays honoured: a start with the circle saved before 2026-12-10 ('join' at portion 5) greys the past
      // portions and makes portion 5 hers, on every phone
      await c.evaluate(async (id) => {
        const p = window.A.D.prog(id);
        await window.A.D.saveProg(id, { from: { k: 'join', w: 'w5', n: 5, at: p.in } });
      }, B2);
      const sc = await c.evaluate((id) => {
        const { G, S } = window.A;
        const bk = S.books.get(id);
        return { s: G.wirds(bk).slice(0, 5).map((w) => G.wirdStatus(bk, w)), late: G.behind(bk).late.length, cur: G.myCurrent(bk).n };
      }, B2);
      assert(sc.s.slice(0, 4).every((x) => x === 'pre') && sc.late === 0 && sc.cur === 5, 'هدى (old join): ' + JSON.stringify(sc));
      await until(a, 'منى has her old choice', ([id, u]) => ((window.A.D.prog(id, u) || {}).from || {}).k === 'join', [B2, cUid]);
      const sa = await a.evaluate(([id, u]) => {
        const { G, S } = window.A;
        const bk = S.books.get(id);
        return G.wirds(bk).slice(0, 4).map((w) => G.wirdStatus(bk, w, u));
      }, [B2, cUid]);
      assert(sa.every((x) => x === 'pre'), 'on منى\'s phone: ' + sa);
      // owner, 2026-12-08: Today's bar is pages read, so she sits at the start (where she started moves nobody)
      await homeOn(c, B2, cid);
      await c.waitForSelector('.hero .wbar');
      const bar = await c.evaluate(() => {
        const q = (s) => document.querySelector(s);
        return { me: q('.hero .wb-me').style.getPropertyValue('--x'), pre: (q('.hero .wb-pre') || { style: {} }).style.width || '', cap: q('.hero .wb-cap').textContent.replace(/\s+/g, ' ').trim() };
      });
      assert(bar.me === '0%' && bar.pre === '', 'هدى\'s bar: ' + JSON.stringify(bar));
      assert(/^مع الحلقة$/.test(bar.cap), 'caption: ' + bar.cap); // climb 52: nothing done yet says nothing, «مع الحلقة» stays
      await pic(c, '6-hoda-today-old-join', '.hero');
      return 'سارة ' + st.s.join(',') + ' • هدى ' + sc.s.join(',');
    });

    await step('5. Book page: faces + «اقرا معاهم» for a book I don\'t read; ⋯ «مش هكمّل معاهم دلوقتي» + «رجّعها»', async () => {
      // هدى and B1 (منى and سارة read it)
      await until(c, 'هدى sees two readers', (id) => window.A.G.readers(window.A.S.books.get(id)).length === 2, B1);
      await go(c, 'book-' + B1, '#screen .bp-card');
      const rf = await c.$eval('.bp-rf .rf', (e) => ({ t: e.textContent.replace(/\s+/g, ' '), n: e.querySelectorAll('.rf-avs .av').length }));
      assert(/٢ بيقروه/.test(rf.t) && rf.n === 2, 'faces: ' + JSON.stringify(rf));
      assert(await c.locator('.bp-join').isVisible(), 'no «اقرا معاهم» on the book page');
      assert(/اقرا معاهم/.test(await c.textContent('.bp-join')), 'button words');
      await pic(c, '7-hoda-bookpage-out');
      // سارة leaves B1 from its ⋯ and takes it back
      const prev = await progIn(b, B1);
      await go(b, 'book-' + B1, '#screen .bp-card');
      assert(!(await b.$('.bp-join')), '«اقرا معاهم» on a book I read');
      await b.click('[data-act="book-menu"]');
      await b.waitForSelector('.menu-sheet .mi');
      await b.locator('.menu-sheet .mi', { hasText: 'مش هكمّل دلوقتي' }).click();
      await until(b, 'in 0', (id) => (window.A.D.prog(id) || {}).in === 0, B1);
      await b.waitForSelector('[data-act="book-leave-undo"]', { state: 'visible' });
      assert(!(await homeIds(b)).includes(B1), 'still on Today');
      await T(700); // the menu has closed, the toast has come in
      await pic(b, '8-sara-left-toast');
      // round 41: «رجّعها» that can't save says so and offers «جرّب تاني» (it used to say «رجع زي ما كان»)
      const e0 = b.__errors.length;
      await failDocs(b);
      await b.click('[data-act="book-leave-undo"]');
      await b.waitForSelector('#toasts .toast [data-act="book-leave-undo"]:text("جرّب تاني")', { timeout: 12000 });
      const tt = await b.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | '));
      await healDocs(b);
      b.__errors.splice(e0);
      assert(!/رجع زي ما كان/.test(tt), 'success after a failed undo: ' + tt);
      assert((await progIn(b, B1)) === 0, 'in changed: ' + (await progIn(b, B1)));
      await b.click('#toasts .toast [data-act="book-leave-undo"]');
      await until(b, 'in back', ([id, v]) => (window.A.D.prog(id) || {}).in === v, [B1, prev]);
      await go(b, 'home', '#screen .home');
      const ids = await homeIds(b);
      assert(ids.includes(B1) && ids.includes(B2), 'Today after «رجّعها»: ' + ids);
      return `faces «${rf.t}» • in back to ${prev}`;
    });

    await step('6. Older books: who read stays in; who never opened is out (in: 0) + one sheet, once', async () => {
      // B4: added by منى ten days before «اقرا معاهم» shipped; سارة read pages in it, هدى never opened it
      const jv = await a.evaluate(() => window.A.G.JOIN_V);
      await a.evaluate(async ([id, t, jv, t2]) => {
        const { D, S, U, V } = window.A;
        const b0 = V.clean(S.books.get(id));
        const d = U.today();
        const wirds = b0.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(d, i), due: U.addDays(d, i) }));
        await D.set('books/bjoldbook', Object.assign({}, b0, { title: t, wirds, addedAt: U.addDays(jv, -10) + 'T09:00:00.000Z', addedBy: S.me }));
        // B5 (round 41): a second old book هدى never opened, so the sheet holds two
        await D.set('books/bjoldbook2', Object.assign({}, b0, { title: t2, wirds, addedAt: U.addDays(jv, -9) + 'T09:00:00.000Z', addedBy: S.me }));
      }, [B1, TI.B4, jv, TI.B5]);
      B4 = 'bjoldbook';
      B5 = 'bjoldbook2';
      await until(b, 'B4 on سارة\'s phone', (id) => window.A.S.books.has(id), B4, 15000);
      await b.evaluate(async (id) => window.A.D.saveProg(id, { seen: [[1, 4]], last: 5 }), B4);
      await until(b, 'سارة reads B4', (id) => window.A.G.reads(window.A.S.books.get(id)), B4);
      await until(a, 'منى counts سارة in', ([id, u]) => window.A.G.reads(window.A.S.books.get(id), u), [B4, bUid]);
      const pIn = await progIn(b, B4);
      assert(pIn === undefined || pIn === null, 'سارة has no explicit in: ' + pIn);
      // هدى: the step ran when she joined (nothing then); run it again as on the day the app updates
      await until(c, 'B4 and B5 on هدى\'s phone', (ids) => ids.every((id) => window.A.S.books.has(id)), [B4, B5], 15000);
      await go(c, 'home', '#screen .home');
      const ids = await c.evaluate(() => {
        const { U, P, S, V } = window.A;
        U.store.del(`bookJoinMig:${P.circle().id}:${S.me}`);
        return V.bookJoinStep();
      });
      assert(Array.isArray(ids) && ids.length === 2 && ids.includes(B4) && ids.includes(B5), 'moved: ' + JSON.stringify(ids));
      await until(c, 'in 0 written', (ids) => ids.every((id) => (window.A.D.prog(id) || {}).in === 0), [B4, B5]);
      await until(a, 'منى sees هدى out', ([id, u]) => (window.A.D.prog(id, u) || {}).in === 0, [B4, cUid]);
      await c.waitForSelector('.sheet.bj-s', { timeout: 8000 });
      const sh = await c.$eval('.sheet.bj-s', (e) => ({ head: e.querySelector('.sh-head').textContent.trim(), rows: [...e.querySelectorAll('.bj-row')].map((r) => r.textContent.replace(/\s+/g, ' ')), btn: !!e.querySelector('.bj-in') }));
      assert(/كتب لسه ما بدأتهاش/.test(sh.head), 'head: ' + sh.head);
      assert(sh.rows.length === 2 && sh.rows.some((r) => r.includes(TI.B4)) && sh.rows.some((r) => r.includes(TI.B5)) && sh.btn, 'rows: ' + JSON.stringify(sh.rows));
      await pic(c, '9-hoda-old-books-sheet');
      // round 41: «اقرا معاهم» on one book keeps the sheet open for the other, the joined one marked «✓ انضمّيت»
      await c.click(`.sheet.bj-s .bj-in[data-bj="${B5}"]`);
      await until(c, 'B5 joined', (id) => typeof (window.A.D.prog(id) || {}).in === 'string', B5);
      await c.waitForSelector('.sheet.bj-s .bj-ok', { timeout: 8000 });
      const sh2 = await c.$eval('.sheet.bj-s', (e) => ({ ok: e.querySelectorAll('.bj-ok').length, left: [...e.querySelectorAll('.bj-in')].map((x) => x.dataset.bj) }));
      assert(sh2.ok === 1 && sh2.left.length === 1 && sh2.left[0] === B4, 'after one join: ' + JSON.stringify(sh2));
      await pic(c, '9b-hoda-old-books-one-joined');
      await c.click('.sheet.bj-s .row-btns.foot .btn');
      await until(c, 'closed', () => !document.querySelector('.sheet.bj-s'));
      // not again: on Today a while, then after a reload
      await T(3500);
      assert(!(await c.$('.sheet.bj-s')), 'the sheet came back');
      await c.reload();
      await c.waitForSelector('.shell #screen .home', { timeout: 20000 });
      await c.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await until(c, 'loaded', (id) => window.A.S.books.has(id) && (window.A.D.prog(id) || {}).in === 0, B4, 15000);
      await T(4000);
      assert(!(await c.$('.sheet.bj-s')), 'the sheet came back after a reload');
      const again = await c.evaluate(() => window.A.V.bookJoinStep());
      assert(again === null, 'the step ran twice: ' + JSON.stringify(again));
      // B5 out again, so the steps below see هدى reading only B2 as before
      await c.evaluate((id) => window.A.D.saveProg(id, { in: 0 }), B5);
      return `JOIN_V ${jv} • moved ${ids}`;
    });

    await step('7. Every phone counts the same readers', async () => {
      const ids = [B1, B2, B4];
      const want = { [B1]: [aUid, bUid].sort(), [B2]: [aUid, bUid, cUid].sort(), [B4]: [aUid, bUid].sort() };
      for (const q of [a, b, c]) await until(q, 'readers in', ([ids, want]) => ids.every((id) => JSON.stringify(window.A.G.readers(window.A.S.books.get(id)).slice().sort()) === JSON.stringify(want[id])), [ids, want], 15000);
      const ra = await readersOn(a, ids);
      const rb = await readersOn(b, ids);
      const rc = await readersOn(c, ids);
      assert(JSON.stringify(ra) === JSON.stringify(rb) && JSON.stringify(rb) === JSON.stringify(rc), 'differ: ' + JSON.stringify([ra, rb, rc]));
      return ids.map((id) => `${id}:${ra[id].length}`).join(' ');
    });

    await step('8. «كل اللي بيقروا … خلّصوه» with 2 readers of 3 members', async () => {
      await a.evaluate(async (id) => window.A.D.saveProg(id, { finished: new Date().toISOString() }), B1);
      await homeOn(a, B1, cid);
      await T(500);
      assert(!(await a.$('.together-done')), 'fired with one reader of two done');
      await b.evaluate(async (id) => window.A.D.saveProg(id, { finished: new Date().toISOString() }), B1);
      await until(a, 'سارة finished on منى\'s phone', ([id, u]) => !!(window.A.D.prog(id, u) || {}).finished, [B1, bUid]);
      await homeOn(a, B1, cid);
      await a.waitForSelector('.together-done', { timeout: 8000 });
      const t = (await a.textContent('.together-done .eyebrow')).replace(/\s+/g, ' ');
      assert(/كل اللي بيقروا/.test(t) && t.includes(TI.B1) && !/الحلقة كلها/.test(t), 'eyebrow: ' + t);
      await a.locator('.together-done').scrollIntoViewIfNeeded();
      await T(1500); // the confetti settles
      await pic(a, '10-mona-readers-finished', '.together-done');
      return t.trim();
    });

    await step('9. Quests, the widget and the inbox never name a book I\'m out of', async () => {
      // هدى reads only B2 (out of B1: never answered; out of B4: the step)
      const outs = [B1, B4];
      const outT = [TI.B1, TI.B4];
      await c.evaluate(() => window.A.Q._reset());
      const q = await c.evaluate(() => {
        const st = window.A.Q.state();
        return { raw: st.list, shown: JSON.stringify(window.A.Q.list()) };
      });
      const qb = q.raw.map((x) => x.b).filter(Boolean);
      assert(!qb.some((x) => outs.includes(x)), 'quest books: ' + JSON.stringify(q.raw));
      assert(!outT.some((t) => q.shown.includes(t)), 'a quest names a book: ' + q.shown.slice(0, 300));
      const w = await c.evaluate(() => window.A.Widget.data());
      assert(w.book === TI.B2 && w.bookId === B2, 'widget: ' + JSON.stringify(w));
      assert(!outT.some((t) => JSON.stringify(w).includes(t)), 'widget names a book I\'m out of');
      // a plan change on B4 (out) and on B2 (in): only B2's reaches her inbox
      for (const id of [B4, B2]) {
        await a.evaluate(async (id) => {
          const { S, G, V, U } = window.A;
          const bk = S.books.get(id);
          const ws = G.wirds(bk).map((x) => Object.assign({}, x));
          const k = ws.length - 1;
          ws[k].due = U.addDays(ws[k].due, 1);
          await V.savePlan(bk, ws, { k: 'extend', n: ws[k].n }, 'x');
        }, id);
        await T(400);
      }
      await until(c, 'both plan lines reached هدى', ([x, y]) => {
        const it = window.A.Off.items();
        return it.some((o) => o.kind === 'plan' && o.b === x) && it.some((o) => o.kind === 'plan' && o.b === y);
      }, [B4, B2], 15000);
      const inbox = await c.evaluate(() => window.A.V.inboxItems().filter((x) => x.kind === 'off' && x.o && x.o.kind === 'plan').map((x) => x.o.b));
      assert(inbox.includes(B2) && !inbox.includes(B4) && !inbox.includes(B1), 'plan lines: ' + inbox);
      return `quests ${qb.join(',') || '-'} • widget ${w.bookId} • inbox plan ${inbox}`;
    });

    await step('9a. «خلّصته» on a book I\'m not in joins me (with a toast); reading pages never does', async () => {
      // هدى is out of B1 (a new book she never answered about) and B4 (in: 0)
      const before = await c.evaluate(([x, y]) => [x, y].map((id) => window.A.G.reads(window.A.S.books.get(id))), [B1, B4]);
      assert(!before[0] && !before[1], 'هدى reads already: ' + before);
      // pages read in B4 (as the reader saves them) leave her out
      await c.evaluate((id) => window.A.D.saveProg(id, (p) => ({ seen: window.A.U.rangesAdd(p.seen, [1, 2, 3]), last: 4 })), B4);
      await T(300);
      const r4 = await c.evaluate((id) => ({ reads: window.A.G.reads(window.A.S.books.get(id)), in: (window.A.D.prog(id) || {}).in }), B4);
      assert(!r4.reads && r4.in === 0, 'reading pages joined her: ' + JSON.stringify(r4));
      // past the first portion the mark joins with «على مهلي» (owner, 2026-12-10: the only late start; no sheet,
      // open-late.js) (a copy of B1 four days on; asked before the real mark below, while she is still out of B1)
      const mid = await c.evaluate((id) => {
        const { S, U, V } = window.A;
        const b0 = S.books.get(id);
        const t = U.today();
        const bk = Object.assign({}, b0, { wirds: b0.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(t, i - 4), due: U.addDays(t, i - 4) })) });
        return V.joinOnMark ? V.joinOnMark(bk, 'T') : 'no V.joinOnMark';
      }, B1);
      // B1 is on its first portion: «خلّصته» there (the portion sheet's button) → in = the mark's time
      const w1 = await c.evaluate((id) => window.A.G.wirds(window.A.S.books.get(id))[0].id, B1);
      await closeAll(c);
      await c.evaluate(([b, w]) => window.A.V.markWird(b, w), [B1, w1]);
      await until(c, 'joined by the mark', ([id, w]) => {
        const p = window.A.D.prog(id) || {};
        return typeof p.in === 'string' && p.done && p.done[w] === p.in;
      }, [B1, w1]);
      await until(c, 'the joined toast', () => [...document.querySelectorAll('#toasts .toast')].some((t) => /بقيت بتقرا/.test(t.textContent)));
      const tt = await c.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | '));
      assert(await c.$('.sheet.celebrate'), 'no celebration');
      await until(a, 'منى counts هدى in B1', ([id, u]) => window.A.G.readers(window.A.S.books.get(id)).includes(u), [B1, cUid], 15000);
      await closeAll(c);
      assert((await homeIds(c)).includes(B1), 'B1 not on her Today: ' + (await homeIds(c)));
      assert(mid && mid.in === 'T' && mid.from && mid.from.k === 'slow' && mid.from.at === 'T' && !mid.from.w, 'mid-book: ' + JSON.stringify(mid));
      return 'toast «' + tt.trim().slice(0, 60) + '»';
    });

    // an older book (before G.JOIN_V, added by منى) with a plan from today
    const oldBook = (id, title) => a.evaluate(async ([src, id, t]) => {
      const { D, S, U, V, G } = window.A;
      const b0 = V.clean(S.books.get(src));
      const d = U.today();
      const wirds = b0.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(d, i), due: U.addDays(d, i) }));
      await D.set('books/' + id, Object.assign({}, b0, { title: t, wirds, addedAt: U.addDays(G.JOIN_V, -10) + 'T09:00:00.000Z', addedBy: S.me }));
    }, [B1, id, title]);
    // the fake client sends every query as POST /rest/v1/__query {table, method, …}: fn(route, q) for the docs table
    const QUERY = /\/rest\/v1\/__query/;
    const onDocs = (fn) => async (r) => {
      let q = null;
      try {
        q = JSON.parse(r.request().postData() || 'null');
      } catch (e) {}
      if (q && q.table === 'docs') return fn(r, q);
      return r.continue().catch(() => {});
    };
    const progRow = async (id, uid) => {
      const r = await env.fake.sql("select data from public.docs where circle_id = $1 and col = 'prog' and id = $2 and not deleted", [cid, id + '~' + uid]);
      return r[0] ? r[0].data : null;
    };

    await step('9b. The one-time step is done only once its writes went through: a failed one is tried again (fix round 41)', async () => {
      await go(c, 'home', '#screen .home');
      await oldBook('bjold6', 'كراسة الصيف');
      await until(c, "B6 on هدى's phone", () => window.A.S.books.has('bjold6'), null, 15000);
      const mig = await c.evaluate(() => `bookJoinMig:${window.A.P.circle().id}:${window.A.S.me}`);
      const n0 = (c.__errors || []).length;
      const down = onDocs((r, q) => (q.method === 'select' ? r.continue() : r.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"down"}' })));
      const downRpc = (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"down"}' });
      await c.route(QUERY, down);
      await c.route(PROG_RPC, downRpc);
      const ids = await c.evaluate((k) => {
        window.A.U.store.del(k);
        return window.A.V.bookJoinStep();
      }, mig);
      assert(JSON.stringify(ids) === '["bjold6"]', 'moved: ' + JSON.stringify(ids));
      await T(2000);
      assert(!(await c.evaluate((k) => window.A.U.store.get(k, null), mig)), 'marked done though the write failed');
      assert(!(await progRow('bjold6', cUid)), 'a write reached the server');
      await c.unroute(QUERY, down);
      await c.unroute(PROG_RPC, downRpc);
      if (c.__errors) c.__errors.splice(n0); // the refused writes
      // the connection is back: it runs again and goes through
      await c.evaluate(() => window.dispatchEvent(new Event('online')));
      await until(c, 'done after the retry', (k) => !!window.A.U.store.get(k, null), mig, 15000);
      assert(((await progRow('bjold6', cUid)) || {}).in === 0, 'in: 0 not on the server');
      await c.waitForSelector('.sheet.bj-s', { timeout: 10000 });
      await c.click('.sheet.bj-s .row-btns.foot .btn');
      return 'retried';
    });

    await step('9c. A phone opening on its cached copy waits for the server before the one-time step (fix round 41)', async () => {
      await oldBook('bjold5', 'دفتر الشتا');
      await until(c, "B5 on هدى's phone", () => window.A.S.books.has('bjold5'), null, 15000);
      await T(2500); // the cache on هدى's phone now has the book, and nothing of hers in it
      const mig = await c.evaluate(() => `bookJoinMig:${window.A.P.circle().id}:${window.A.S.me}`);
      const ctx = c.context();
      const errs = c.__errors || [];
      await c.close();
      // meanwhile she reads it on her laptop
      const now = new Date().toISOString();
      await env.fake.sql("insert into public.docs (circle_id, col, id, data) values ($1, 'prog', $2, $3::jsonb)", [cid, 'bjold5~' + cUid, JSON.stringify({ b: 'bjold5', u: cUid, seen: [[1, 6]], done: {}, last: 7, joined: now, updatedAt: now })]);
      // the phone opens again on a slow network (its cache shows at once), on the day the app updates
      const c2 = H.attachErrors(await ctx.newPage());
      await c2.addInitScript((k) => localStorage.removeItem('qs:' + k), mig);
      await c2.route(
        QUERY,
        onDocs(async (r, q) => {
          if (q.method === 'select') await T(6000);
          return r.continue().catch(() => {});
        }),
      );
      await c2.goto(env.siteUrl, { waitUntil: 'load' });
      await c2.waitForSelector('.shell #screen', { timeout: 20000 });
      await T(3500); // well past the step's 800 ms on the cached copy
      const early = await progRow('bjold5', cUid);
      assert(early && !('in' in early) && JSON.stringify(early.seen) === '[[1,6]]', 'written from the cache: ' + JSON.stringify(early));
      await until(c2, 'fresh', () => (!window.A.D.fresh || window.A.D.fresh()), null, 30000);
      await until(c2, 'the step ran', (k) => !!window.A.U.store.get(k, null), mig, 15000);
      const row = await progRow('bjold5', cUid);
      assert(row && !('in' in row) && JSON.stringify(row.seen) === '[[1,6]]', 'after: ' + JSON.stringify(row));
      assert(await c2.evaluate(() => window.A.G.reads(window.A.S.books.get('bjold5'))), 'she does not read it');
      c2.__errors.unshift(...errs); // the closed tab's errors still count in step 10
      c = c2;
      return 'seen ' + JSON.stringify(row.seen);
    });

    await step('9d. Back after leaving, with pages read: no first-time welcome, «رجعت تاني! كمّل من ص N» and «يلا» opens there (walks 60, C2)', async () => {
      // سارة reads B2 «على مهلي» (step 4): pages 1–5 read, then she leaves it
      await b.evaluate(async (id) => {
        const { D, U } = window.A;
        await D.saveProg(id, (c) => ({ seen: U.rangesAdd(c.seen, [1, 2, 3, 4, 5]), last: 5 }));
      }, B2);
      const from0 = await b.evaluate((id) => JSON.stringify((window.A.D.prog(id) || {}).from || null), B2);
      await b.evaluate((id) => window.A.V.leaveBook(id), B2);
      await until(b, 'left', (id) => (window.A.D.prog(id) || {}).in === 0, B2);
      await go(b, 'book-' + B2, '#screen .bp-card');
      await b.click('.bp-join');
      await until(b, 'back in', (id) => typeof (window.A.D.prog(id) || {}).in === 'string', B2);
      await b.waitForSelector('#toasts .toast .rj-go', { state: 'visible', timeout: 8000 });
      await T(400);
      const r = await b.evaluate((id) => {
        const { G, S, D } = window.A;
        const bk = S.books.get(id);
        const t = [...document.querySelectorAll('#toasts .toast')].find((x) => x.querySelector('.rj-go'));
        return { sheet: !!document.querySelector('.sheet.wsheet-s'), t: t.textContent, p: +t.querySelector('.rj-go').dataset.p, want: G.openFor(bk, { w: G.myCurrent(bk) }).p, from: JSON.stringify(D.prog(id).from || null), left: G.leftOf(D.prog(id)).length };
      }, B2);
      assert(!r.sheet, 'the first-time welcome showed again');
      assert(/رجعت تاني!\s*كمّل من ص/.test(r.t) /* one sentence a line (V.splitLines) */ && r.p === r.want && r.p >= 5, 'toast: ' + JSON.stringify(r));
      assert(r.from === from0 && r.left >= 1, 'from or left changed: ' + JSON.stringify(r) + ' was ' + from0);
      await pic(b, '9d-sara-back-again');
      await b.click('#toasts .toast .rj-go');
      await until(b, 'the reader at ' + r.p, (n) => window.A.R.isOpen() && window.A.R.current().page === n, r.p, 20000);
      await b.evaluate(() => window.A.R.close());
      await until(b, 'closed', () => !window.A.R.isOpen());
      return r.t.trim();
    });

    await step('9e. «نادي حد من الحلقة» (notes63 B5-3): from Today\'s «إنت لوحدك» row and the book\'s ⋯, a list of who doesn\'t read it; one invite per friend; she sees «تعالى نقرا … سوا» and joins from Today', async () => {
      // a new book only منى reads (she added it)
      const now = new Date().toISOString();
      // the app's own day (Cairo), not UTC's: between midnight and 2 am they differ and cw1 was past (the welcome sheet)
      const [d0, d1] = await a.evaluate(() => [window.A.U.today(), window.A.U.addDays(window.A.U.today(), 1)]);
      await env.fake.sql("insert into public.docs (circle_id, col, id, data) values ($1, 'books', 'bjcall', $2::jsonb)", [cid, JSON.stringify({ title: 'كتاب النداء', author: 'مؤلف', pages: 40, status: 'reading', addedBy: aUid, addedAt: now, wirds: [{ id: 'cw1', n: 1, from: 1, to: 10, due: d0 }, { id: 'cw2', n: 2, from: 11, to: 20, due: d1 }] })]);
      for (const p of [a, b, c]) await until(p, 'the book', () => window.A.S.books.has('bjcall'), null, 15000);
      // سارة's cheers so far are put away, so Today shows the invite alone
      await b.evaluate(() => window.A.V.dismissAllPokes());
      await homeOn(a, 'bjcall', cid);
      await a.waitForSelector('.race.solo.has-call .rs-call');
      await pic(a, '9e-alone-row', '.race.solo.has-call');
      await a.click('.race.solo .rs-call');
      await a.waitForSelector('.sheet.cf-sheet .cf-row');
      const names = await a.$$eval('.cf-sheet .cf-row b', (x) => x.map((e) => e.textContent).sort());
      // B12-12a: the help line is the message itself
      assert(/^الرسالة: «تعالى نقرا/.test((await a.textContent('.cf-sheet .cf-help')).trim()), 'help line');
      assert(names.length === 2 && names.includes('سارة'), 'who: ' + names);
      await T(700); // the sheet's slide-in
      await pic(a, '9e-call-sheet');
      await a.click(`.cf-sheet .cf-row[data-cf="${bUid}"]`);
      await a.waitForSelector(`.cf-sheet .cf-row.sent[data-cf="${bUid}"]`);
      const rows = await env.fake.sql("select data from public.docs where circle_id = $1 and col = 'pokes' and data ->> 'why' = 'join'", [cid]);
      assert(rows.length === 1 && rows[0].data.to === bUid && rows[0].data.from === aUid && rows[0].data.kind === 'cheer' && rows[0].data.b === 'bjcall', 'poke: ' + JSON.stringify(rows));
      // once per friend per book: the row stays «✓ اتبعتت», a second call sends nothing
      assert(await a.$eval(`.cf-sheet .cf-row[data-cf="${bUid}"]`, (e) => e.disabled && /اتبعتت/.test(e.textContent)), 'the sent row');
      assert((await a.evaluate((u) => window.A.V.callFriend('bjcall', u), bUid)) === false, 'sent twice');
      await closeAll(a);
      // the book's ⋯ has it too
      await go(a, 'book-bjcall', '#screen .bp-card');
      await a.click('.bookpage [data-act="book-menu"]');
      await a.waitForSelector('.menu-sheet .bkm-call');
      await closeAll(a);
      // سارة: «الجديد ليك» and Today's cheers row
      await until(b, 'the invite', () => window.A.V.myPokes().some((p) => p.why === 'join'), null, 15000);
      const line = await b.evaluate(() => {
        const x = window.A.V.inboxItems().find((i) => i.why === 'join');
        return x ? x.kind + '|' + x.b : '';
      });
      assert(line === 'cheer|bjcall', 'inbox item: ' + line);
      await b.evaluate(() => window.A.V.openInbox());
      await b.waitForSelector('.inbox li');
      const ib = await b.$eval('.inbox', (e) => e.textContent.replace(/\s+/g, ' '));
      assert(/منى: تعالى نقرا «كتاب النداء» سوا/.test(ib), 'inbox: ' + ib.slice(0, 160));
      await pic(b, '9e-friend-inbox');
      await closeAll(b);
      await go(b, 'home', '#screen .home');
      await b.waitForSelector('.pokes .pk-join');
      const row = await b.$eval('.pokes', (e) => e.textContent.replace(/\s+/g, ' '));
      assert(/تعالى نقرا «كتاب النداء» سوا/.test(row) && /اقرا معاهم/.test(row) && !/ردّ 👏/.test(row), 'Today: ' + row);
      await pic(b, '9e-friend-today', '.pokes');
      await b.click('.pokes .pk-join');
      await until(b, 'she reads it', () => window.A.G.reads(window.A.S.books.get('bjcall')), null, 10000);
      await until(b, 'the row goes', () => !document.querySelector('.pokes .pk-join'), null, 5000);
      // منى's list no longer has سارة
      await until(a, 'she reads it (his phone)', (u) => window.A.G.reads(window.A.S.books.get('bjcall'), u), bUid, 10000);
      assert(!(await a.evaluate((u) => window.A.V.callable(window.A.S.books.get('bjcall')).includes(u), bUid)), 'still callable');
      return names.join(', ');
    });

    await step('10. No console errors', async () => {
      const errs = [...(a.__errors || []), ...(b.__errors || []), ...(c.__errors || [])].filter((e) => !/favicon|fonts|404/.test(e));
      assert(!errs.length, errs.slice(0, 4).join(' | '));
    });
  } finally {
    await browser.close();
    await env.stop();
  }
  const f = results.filter((x) => x === 'FAIL').length;
  console.log(`\n==== book-join: ${results.length - f}/${results.length} passed`);
  process.exit(f ? 1 : 0);
})();
