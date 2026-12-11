#!/usr/bin/env node
/*
 * Round 44 «out»: pages read outside the app.
 *  - «كمّل من هنا» jumping past unread pages asks «قريت من ص X لـ ص Y برّه التطبيق؟» once («وقفت هنا» by hand marks
 *    them by itself since 2026-12-08, with «رجّعها»: markback.js)
 *    (a sheet on a phone, a small card on a laptop); «لا» changes nothing, «أيوه» marks the whole portions done and
 *    puts the rest into prog.outP (never seen); the same jump is never asked twice
 *  - those marks get +20 only: no «أول واحد يخلّص», no on-time; a member who reads it in the app is first
 *  - members.days untouched (no page XP, streak, daily goal, «ورقات»)
 *  - the ٪ is the same on Today's chip, the book page, «كتبنا» and «الكتاب كله»
 *  - the reader's portion bar draws outside pages (quieter, not gold)
 *  - Today's green row «علّم الأوراد ٣–٥ خلصوا» when my place is past whole portions not late
 *  - the reader banner past several portions offers one «علّم الأوراد ٦–٧ خلصوا»
 *  - the weekly boss counts every page once («برّه التطبيق»)
 *  - «مقرتش فيه؟» takes outside pages off too
 *  - English and فصحى words
 *
 *   node tests/e2e/outside.js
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
const closeReader = (p) => p.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
const readerReady = (p) => until(p, 'reader open', () => window.A.R.isOpen() && document.querySelector('.pg canvas'), null, 20000);
// a place put on purpose («كمّل من هنا»), as the reader saves it; Today's green row reads only such a place
const handPlace = (p, id, pg) => p.evaluate(([id, pg]) => window.A.D.privUpdate((cur) => Object.assign(cur, { place: Object.assign({}, cur.place, { [id]: { p: pg, y: 0, at: new Date().toISOString(), manual: false, hand: true } }) })), [id, pg]);
const txt = (p, sel) => p.$eval(sel, (e) => e.textContent.replace(/\s+/g, ' ').trim()).catch(() => '');
const prog = (p, id) => p.evaluate((b) => JSON.parse(JSON.stringify(window.A.D.prog(b) || {})), id);
/* Jump to page n (looking around), then «كمّل من هنا». */
async function jumpHere(p, n) {
  // a jump, not a glide: R.goTo scrolls smoothly through the pages between, and on a slow box the reading place
  // (`front`) then follows it a few pages forward when the page it left had been in view ~2 s in all: the question
  // started at p. 3 and portion 1 was no longer whole. With reduced motion goTo goes there in one step.
  await p.emulateMedia({ reducedMotion: 'reduce' });
  try {
    await jumpTo(p, n);
  } finally {
    await p.emulateMedia({ reducedMotion: 'no-preference' });
  }
}
async function jumpTo(p, n) {
  // just after opening, the pages may not be laid out yet (the jump lands short): jump again until it lands
  for (let i = 0; i < 12; i++) {
    await p.evaluate((x) => window.A.R.goTo(x), n);
    await T(700);
    if (await p.evaluate((x) => window.A.R._state().cur === x, n)) break;
  }
  try {
    await until(p, 'on p. ' + n, (x) => window.A.R._state().cur === x, n);
  } catch (e) {
    const s = await p.evaluate(() => { const s = window.A.R._state(); return JSON.stringify({ cur: s && s.cur, front: s && s.front, br: s && s.browsing, sheets: window.A.V.sheets.map((x) => (x.el && x.el.className) || '?'), sc: (document.querySelector('.rd-scroll') || {}).scrollTop }); });
    throw new Error(e.message + ' ' + s);
  }
  await T(250);
  await until(p, '«بتتصفّح» bar', () => !!document.querySelector('.rd [data-act="browse-here"]') && window.A.R._state().browsing);
  await p.evaluate(() => document.querySelector('.rd [data-act="browse-here"]').click()); // a toast or offer may sit over it
  await until(p, 'front at ' + n, (x) => window.A.R._state().front === x && !window.A.R._state().browsing, n);
}
const askSheet = (p) => p.$('.sheet-wrap .out-q');

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bookId, ws;
  try {
    await step('A circle of two, a 40-page book in portions of 4 pages', async () => {
      const A = await H.newUser(browser, env, 'oa@test.local', { viewport: { width: 390, height: 844 }, hasTouch: true });
      a = A.page;
      await a.fill('#cn-name', 'حلقة الورق');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '4');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      ws = await a.evaluate((id) => window.A.G.wirds(window.A.S.books.get(id)).map((w) => ({ id: w.id, n: w.n, from: w.from, to: w.to, due: w.due })), bookId);
      assert(ws.length === 10 && ws[0].from === 1 && ws[0].to === 4 && ws[2].from === 9, 'plan: ' + JSON.stringify(ws.slice(0, 3)));
      const cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'ob@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 } });
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(a, 'two members', () => window.A.S.members.size === 2);
      for (const pg of [a, b]) await pg.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      return ws.length + ' portions';
    });

    await step('A jump past unread pages asks once; «لا، كنت بتصفّح بس» changes nothing', async () => {
      await closeAll(a);
      await a.evaluate((id) => window.A.R.open(id, { page: 1 }), bookId);
      await readerReady(a);
      await until(a, 'on p. 1', () => window.A.R._state().cur === 1 && window.A.R._state().front === 1);
      const before = await prog(a, bookId);
      await jumpHere(a, 4); // 1 → 4: pages 1–3 jumped over
      await until(a, 'the question sheet', () => !!document.querySelector('.sheet-wrap .out-q'));
      const q = await txt(a, '.sheet-wrap .out-q .out-qt');
      assert(q === 'قريت من ص ١ لـ ص ٣ برّه التطبيق؟', 'question: ' + q);
      const what = await txt(a, '.sheet-wrap .out-q .muted');
      assert(/هنحسبها صفحات مقروءة/.test(what), 'what yes does: ' + what);
      assert(/لا، كنت بتصفّح بس/.test(await txt(a, '.sheet-wrap .out-q [data-out="no"]')), 'no button');
      await a.click('.sheet-wrap .out-q [data-out="no"]');
      await T(600);
      const after = await prog(a, bookId);
      assert(!after.outP && JSON.stringify(after.done || {}) === JSON.stringify(before.done || {}), 'changed: ' + JSON.stringify(after));
      // back to p. 1, then the same jump again: not asked twice
      await jumpHere(a, 1);
      await T(400);
      assert(!(await askSheet(a)), 'asked going back');
      await jumpHere(a, 4);
      await T(800);
      assert(!(await askSheet(a)), 'the same jump was asked twice');
      return q;
    });

    let xp0;
    await step('«أيوه»: whole portions marked done (+20 each, no «first», no on-time), the rest into outP, never seen', async () => {
      await jumpHere(a, 1);
      xp0 = await a.evaluate(() => window.A.G.of(window.A.S.me).xp);
      await jumpHere(a, 11); // 1 → 11: portions 1 (1–4), 2 (5–8) whole; pages 9–10 of portion 3
      await until(a, 'the question sheet', () => !!document.querySelector('.sheet-wrap .out-q'));
      const q = await txt(a, '.sheet-wrap .out-q .out-qt');
      // on a slow box page 1 (or 2) may have counted while the last step stayed on it: the question then starts later
      const m = /^قريت من ص ([١٢٣]) لـ ص ١٠ برّه التطبيق؟$/.exec(q);
      assert(m, 'question: ' + q);
      const from = '١٢٣'.indexOf(m[1]) + 1;
      const what = await txt(a, '.sheet-wrap .out-q .muted');
      assert(/الأوراد ١–٢ خلصوا ونحسب الباقي صفحات مقروءة/.test(what), 'what yes does: ' + what);
      await a.click('.sheet-wrap .out-q [data-out="yes"]');
      await until(a, 'marked', (id) => { const p = window.A.D.prog(id); return p && p.done && Object.keys(p.done).length === 2 && p.outP; }, bookId);
      await until(a, 'celebration', () => !!document.querySelector('.sheet-wrap .out-celeb'));
      const cel = await txt(a, '.sheet-wrap .out-celeb');
      assert(/خلّصت ٢ ورد|خلّصت وردين/.test(cel) && /٤٠/.test(cel) && /صفحتين|٢ صفحة/.test(cel) && /برّه التطبيق/.test(cel) && !/أول/.test(cel), 'celebration: ' + cel);
      await closeAll(a);
      const p = await prog(a, bookId);
      assert(p.done[ws[0].id] && p.done[ws[1].id] && p.doneO[ws[0].id] && p.doneO[ws[1].id], 'marks: ' + JSON.stringify(p));
      assert(JSON.stringify(p.outP) === '[[9,10]]', 'outP: ' + JSON.stringify(p.outP));
      const today = await a.evaluate(() => window.A.U.today());
      assert(JSON.stringify(p['outP@' + today]) === '[[9,10]]', 'by the day: ' + JSON.stringify(p));
      const seenIn = await a.evaluate(([pp, f]) => window.A.U.rangesCountIn(pp.seen, Math.max(2, f), 10), [p, from]);
      assert(seenIn === 0, 'outside pages in seen: ' + JSON.stringify(p.seen));
      // on the server too (prog_merge merges outP like seen)
      const row = (await env.fake.sql("select data from public.docs where col = 'prog' and id like $1 || '~%' and data->>'u' = $2", [bookId, await a.evaluate(() => window.A.S.me)]))[0];
      assert(row && JSON.stringify(row.data.outP) === '[[9,10]]' && row.data.doneO, 'server doc: ' + JSON.stringify(row && row.data));
      const s = await a.evaluate(() => { const s = window.A.G.of(window.A.S.me); return { xp: s.xp, firsts: s.firsts, onTime: s.onTime, wirds: s.wirdsDone, ev: s.events.filter((e) => ['wird', 'onTime', 'first'].includes(e.kind)).map((e) => e.kind + e.xp) }; });
      assert(s.firsts === 0 && s.onTime === 0 && s.wirds === 2, 'stats: ' + JSON.stringify(s));
      assert(JSON.stringify(s.ev) === '["wird20","wird20"]', 'xp events: ' + JSON.stringify(s.ev));
      assert(s.xp - xp0 === 40, 'xp +' + (s.xp - xp0));
      await closeReader(a);
      return `outP ${JSON.stringify(p.outP)}, +${s.xp - xp0} XP`;
    });

    await step('members.days untouched; a member who reads it in the app is «first»', async () => {
      const days = await a.evaluate(() => (window.A.S.members.get(window.A.S.me) || {}).days || {});
      assert(!Object.values(days).some((n) => +n > 0), 'days: ' + JSON.stringify(days));
      const meA = await a.evaluate(() => window.A.S.me);
      const prof = (await env.fake.sql('select data from public.profiles where user_id = $1', [meA]))[0];
      assert(!(prof && prof.data && prof.data.days && Object.values(prof.data.days).some((n) => +n > 0)), 'profile days: ' + JSON.stringify(prof && prof.data && prof.data.days));
      assert((await a.evaluate(([id, w]) => window.A.G.firstFinisher(id, w), [bookId, ws[0].id])) === null, 'an outside mark is first');
      await b.evaluate(([id, w]) => window.A.V.markWird(id, w), [bookId, ws[0].id]);
      const bUid = await b.evaluate(() => window.A.S.me);
      await until(a, 'B marked', ([id, u, w]) => !!((window.A.D.prog(id, u) || {}).done || {})[w], [bookId, bUid, ws[0].id]);
      const cel = await txt(b, '.sheet-wrap .celeb');
      assert(/أول واحد يخلّص/.test(cel), 'B\'s celebration has no «first»: ' + cel);
      assert((await a.evaluate(([id, w]) => window.A.G.firstFinisher(id, w), [bookId, ws[0].id])) === bUid, 'B is not first');
      const f = await a.evaluate((u) => window.A.G.of(u).firsts, bUid);
      assert(f === 1, 'B firsts ' + f);
      await closeAll(b);
    });

    await step('The ٪ agrees: Today\'s chip, the book page, «كتبنا», «الكتاب كله» (pages 1–10 of 40 = ٢٥٪)', async () => {
      const pct = await a.evaluate((id) => Math.round(window.A.G.readPct(window.A.S.books.get(id), window.A.D.prog(id)) * 100), bookId);
      assert(pct === 25, 'readPct ' + pct);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.hero .pct-chip');
      const chip = await txt(a, '.hero .pct-chip');
      assert(chip === '٢٥٪', 'chip: ' + chip);
      // the status line counts pages read outside: portion 3 (9–12) has 2 left
      const st = await txt(a, '.hero .hi-st');
      assert(/فاضل صفحتين|فاضل ٢ صفحة/.test(st), 'status: ' + st);
      await a.click('[data-act="race-tab"][data-t="book"]');
      await a.waitForSelector('.rc-lanes li.me small');
      const lane = await txt(a, '.rc-lanes li.me small');
      assert(/^٢٥٪/.test(lane), '«الكتاب كله»: ' + lane);
      await a.click('[data-act="race-tab"][data-t="now"]');
      await a.evaluate(() => window.A.V.go('books'));
      await a.waitForSelector('.rcard .rc-p small');
      const lib = await txt(a, '.rcard .rc-p small');
      assert(lib === '٢٥٪', '«كتبنا»: ' + lib);
      await a.evaluate((id) => window.A.V.go('book-' + id), bookId);
      await a.waitForSelector('.bp-hero');
      // the card has no bar (owner, 2026-12-08); the % it said, from the same numbers
      const page = await a.evaluate((id) => { const { A } = window; return A.L.num(Math.round(A.G.readPct(A.S.books.get(id), A.D.prog(id)) * 100)) + '٪'; }, bookId);
      assert(page === '٢٥٪' && !(await a.$('.bp-card .bp-track')), 'book page: ' + page);
      return [chip, lane, lib].join(' | ');
    });

    await step('The reader\'s portion bar draws outside pages (quieter, not gold)', async () => {
      await a.evaluate((id) => window.A.R.open(id, { page: 9 }), bookId);
      await readerReady(a);
      await until(a, 'portion 3 on the bar', () => document.querySelectorAll('#rd-wprog i').length === 4);
      const cls = await a.$$eval('#rd-wprog i', (xs) => xs.map((x) => (x.classList.contains('o') ? 'o' : x.classList.contains('r') ? 'r' : '-')).join(''));
      assert(cls === 'oo--', 'squares: ' + cls);
      const bg = await a.$eval('#rd-wprog i.o:not(.c)', (e) => getComputedStyle(e).backgroundImage);
      assert(/gradient/.test(bg), 'outside square look: ' + bg);
      await closeReader(a);
      return cls;
    });

    await step('E: Today\'s green row «علّم الأوراد ٣–٥ خلصوا» when my place is past whole portions, not late', async () => {
      await handPlace(a, bookId, 21); // «كمّل من هنا» on p. 21 (portion 6)
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('home'));
      await until(a, 'green row', () => !!document.querySelector('.hero .out-row [data-act="mark-out"]'));
      const t = await txt(a, '.hero .out-row [data-act="mark-out"]');
      assert(t === 'علّم الأوراد ٣–٥ خلصوا', 'row: ' + t);
      assert(!(await a.$('.hero .cu-row:not(.out-row)')), 'a catch-up row too');
      await a.click('.hero .out-row [data-act="mark-out"]');
      await until(a, 'marked 3–5', ([id, w]) => { const p = window.A.D.prog(id); return w.every((x) => p.done && p.done[x]); }, [bookId, [ws[2].id, ws[3].id, ws[4].id]]);
      await until(a, 'celebration', () => !!document.querySelector('.sheet-wrap .out-celeb'));
      await closeAll(a);
      const p = await prog(a, bookId);
      assert(p.doneO[ws[2].id] && p.doneO[ws[3].id] && p.doneO[ws[4].id], 'doneO: ' + JSON.stringify(p.doneO));
      assert(!(await a.$('.hero .out-row')), 'the row stays');
      return t;
    });

    await step('The reader banner past several portions offers one «علّم الأوراد ٦–٧ خلصوا»', async () => {
      await a.evaluate((id) => window.A.D.saveProg(id, () => ({ last: 29 })), bookId);
      await a.evaluate((id) => window.A.R.open(id, { page: 29 }), bookId);
      await readerReady(a);
      await until(a, 'on p. 29, reading', () => window.A.R._state().cur === 29);
      if (await a.evaluate(() => window.A.R._state().browsing)) {
        await a.evaluate(() => document.querySelector('.rd [data-act="browse-here"]').click());
        await T(500);
        if (await askSheet(a)) await a.click('.sheet-wrap .out-q [data-out="no"]');
      }
      await until(a, 'banner', () => !!document.querySelector('#rd-prompt:not([hidden]) [data-act="out-mark"]'));
      const t = await txt(a, '#rd-prompt [data-act="out-mark"]');
      assert(t === 'علّم الأوراد ٦–٧ خلصوا', 'banner: ' + t);
      assert(!(await a.$('#rd-prompt [data-act="wird-done"]')), 'a single «خلّصته» too');
      await T(1600); // one mark at a time per book: a second within 1.5 s of the last is a double tap (V.markOutside)
      await closeAll(a); // a level-up sheet from the marks before
      await a.evaluate(() => document.querySelector('#rd-prompt [data-act="out-mark"]').click());
      await until(a, 'marked 6–7', ([id, w]) => { const p = window.A.D.prog(id); return w.every((x) => p.done && p.done[x]); }, [bookId, [ws[5].id, ws[6].id]]);
      await until(a, 'one celebration', () => document.querySelectorAll('.sheet-wrap .out-celeb').length === 1);
      await closeAll(a);
      await closeReader(a);
      return t;
    });

    await step('The weekly boss counts each page once (portions read outside + outP «برّه التطبيق»)', async () => {
      const r = await a.evaluate((id) => {
        const { G, U, D, S } = window.A;
        const p = D.prog(id);
        const wk = G.weekPagesOf(S.me);
        return { wk, seen: U.rangesCountIn(p.seen, 1, 28), app: Object.values((S.members.get(S.me) || {}).days || {}).reduce((s, n) => s + +n, 0) };
      }, bookId);
      // pages 1–28 are behind me: done portions 1–7, nothing read in the app there
      assert(r.wk.paper === 28 - r.seen, 'paper ' + JSON.stringify(r));
      assert(r.wk.pages === r.wk.app + r.wk.paper && r.wk.app === r.app, 'pages ' + JSON.stringify(r));
      // the circle's week (the boss's hits) adds B's in-app-less mark of portion 1 (4 pages) to mine
      const grp = await a.evaluate(() => window.A.G.groupWeek().pages);
      assert(grp === r.wk.pages + 4, 'group week ' + grp + ' vs ' + JSON.stringify(r));
      return `${r.wk.paper} pages outside`;
    });

    await step('«مقرتش فيه؟» takes outside pages off too', async () => {
      // portion 9 (33–36): «كمّل من هنا» 29 → 35 says pages 29–34 were read outside: portion 8 done, 33–34 in outP
      await a.evaluate((id) => window.A.R.open(id, { page: 29 }), bookId);
      await readerReady(a);
      await until(a, 'front 29', () => window.A.R._state().front === 29);
      await jumpHere(a, 35);
      await until(a, 'the question sheet', () => !!document.querySelector('.sheet-wrap .out-q'));
      await a.click('.sheet-wrap .out-q [data-out="yes"]');
      await until(a, 'outP 33–34', (id) => window.A.U.rangesCountIn(window.A.D.prog(id).outP, 33, 34) === 2, bookId);
      await closeAll(a);
      await closeReader(a);
      const outDays = (id) => { const p = window.A.D.prog(id); return Object.keys(p).filter((k) => k.startsWith('outP@')).reduce((s, k) => s + window.A.U.rangesCount(p[k]), 0); };
      const n0 = await a.evaluate(`(${outDays})(${JSON.stringify(bookId)})`);
      await a.evaluate(([id, w]) => window.A.V.actions.wird({ dataset: { b: id, w } }), [bookId, ws[8].id]);
      await until(a, '«مقرتش فيه؟»', () => !!document.querySelector('.sheet-wrap [data-act="wird-uncount"]'));
      const t = await txt(a, '.sheet-wrap [data-act="wird-uncount"]');
      assert(/\(٢\)/.test(t), 'uncount label: ' + t);
      await a.evaluate(() => document.querySelector('.sheet-wrap [data-act="wird-uncount"]').click());
      await until(a, 'confirm', () => !!document.querySelector('.sheet-wrap [data-yes]'));
      await a.click('.sheet-wrap [data-yes]');
      await until(a, 'outP 33–34 gone', (id) => !window.A.U.rangesCountIn(window.A.D.prog(id).outP, 33, 34), bookId);
      const n1 = await a.evaluate(`(${outDays})(${JSON.stringify(bookId)})`);
      assert(n1 === n0 - 2, `outside pages by day ${n0} → ${n1}`);
      await closeAll(a);
      return t;
    });

    await step('On a laptop the question is a small card in the reader, not a sheet', async () => {
      const L2 = await H.newUser(browser, env, 'oa@test.local', { viewport: { width: 1280, height: 800 } });
      const w = L2.page;
      await w.waitForSelector('.shell #screen .home', { timeout: 20000 });
      await w.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await until(w, 'progress loaded', (id) => !!window.A.D.prog(id), bookId);
      const f = await w.evaluate((id) => window.A.D.prog(id).last, bookId);
      await w.evaluate(([id, p]) => window.A.R.open(id, { page: p }), [bookId, f]);
      await readerReady(w);
      await until(w, 'front ' + f, (x) => window.A.R._state().front === x, f);
      await jumpHere(w, 40); // → 40: pages of portion 9 (un-counted above) and 37–39 never read
      await until(w, 'the card', () => !!document.querySelector('#rd-prompt:not([hidden]) [data-act="out-yes"]'));
      assert(!(await w.$('.sheet-wrap .out-q')), 'a sheet on a laptop');
      const t = await txt(w, '#rd-prompt .rd-out-qt');
      assert(/^قريت من ص ٣[٣-٦] لـ ص ٣٩ برّه التطبيق؟$/.test(t), 'card: ' + t);
      await w.evaluate(() => document.querySelector('#rd-prompt [data-act="out-no"]').click());
      await until(w, 'card gone', () => !document.querySelector('#rd-prompt [data-act="out-yes"]'));
      await w.evaluate(() => window.A.R.close(true));
      await L2.context.close();
      return t;
    });

    await step('Outside pages are kept by the day they were recorded; a page read in the app later counts there, not twice', async () => {
      const r = await a.evaluate(async (id) => {
        const { D, U, G } = window.A;
        const day = U.today();
        await D.saveProg(id, (c) => ({ ['outP@' + day]: U.rangesAdd((c['outP@' + day] || []).concat([[37, 38]]), []), outP: U.rangesAdd((c.outP || []).concat([[37, 38]]), []) }));
        await new Promise((r) => setTimeout(r, 400));
        const both = U.rangesCountIn(D.prog(id)['outP@' + day], 37, 38);
        const before = G.outOn(D.prog(id), day);
        await D.saveProg(id, (c) => ({ seen: U.rangesAdd(c.seen, [37, 38]) }));
        await new Promise((r) => setTimeout(r, 400));
        return { both, before, after: G.outOn(D.prog(id), day) };
      }, bookId);
      // on the server: a range key of its own (prog_merge)
      const row = (await env.fake.sql("select data from public.docs where col = 'prog' and id like $1 || '~%' and data->>'u' = $2", [bookId, await a.evaluate(() => window.A.S.me)]))[0];
      const today = await a.evaluate(() => window.A.U.today());
      assert(row && Array.isArray(row.data['outP@' + today]), 'server: ' + JSON.stringify(row && row.data));
      assert(r.both === 2, 'kept: ' + JSON.stringify(r));
      assert(r.after === r.before - 2, 'read in the app later: ' + JSON.stringify(r));
      return JSON.stringify(r);
    });

    await step('«Read here» needs a page read in the app (a one-page portion too); the question names only my own portions', async () => {
      const r = await a.evaluate((id) => {
        const G = window.A.G;
        const w = (from, to) => ({ from, to });
        const here = {
          one0: G.readHere({ seen: [] }, w(5, 5)),
          one1: G.readHere({ seen: [[5, 5]] }, w(5, 5)),
          two1: G.readHere({ seen: [[5, 5]] }, w(5, 6)),
          two0: G.readHere({ seen: [] }, w(5, 6)),
          four3: G.readHere({ seen: [[5, 7]] }, w(5, 8)),
          four2: G.readHere({ seen: [[5, 6]] }, w(5, 8)),
        };
        const b = window.A.S.books.get(id);
        const plan = window.A.V.outsidePlan(b, 1, 60, { seen: [], done: {} });
        return { here, x: plan.x, y: plan.y };
      }, bookId);
      const h = r.here;
      assert(!h.one0 && h.one1 && h.two1 && !h.two0 && h.four3 && !h.four2, 'readHere: ' + JSON.stringify(h));
      assert(r.x === 1 && r.y === 40, 'question pages: ' + JSON.stringify(r));
      return JSON.stringify(r);
    });

    await step('Today\'s green row hides for a portion read in the app (its own «خلّصته» is there)', async () => {
      await closeAll(a);
      const w = await a.evaluate((id) => {
        const b = window.A.S.books.get(id);
        return window.A.G.myCurrent ? (window.A.G.myCurrent(b) || {}) : {};
      }, bookId);
      assert(w && w.id && w.from, 'no current portion: ' + JSON.stringify(w));
      await handPlace(a, bookId, w.to + 2);
      await a.evaluate(() => window.A.V.go('home'));
      await until(a, 'green row', () => !!document.querySelector('.hero .out-row [data-act="mark-out"]'));
      await a.evaluate(([id, f, t]) => window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd((c.seen || []).concat([[f, t]]), []) })), [bookId, w.from, w.to]);
      await a.evaluate(() => window.A.V.go('home'));
      try {
        await until(a, 'no green row', () => !document.querySelector('.hero .out-row') && !!document.querySelector('.hero'));
      } catch (e) {
        const dbg = await a.evaluate(([id, ww]) => {
          const b = window.A.S.books.get(id), p = window.A.D.prog(id);
          const plan = window.A.V.outsidePlan(b, ww.from, p.last - 1, p);
          return { seen: p.seen, last: p.last, whole: plan.whole.map((x) => [x.n, x.from, x.to, window.A.G.readHere(p, x)]), row: (document.querySelector('.hero .out-row') || {}).textContent };
        }, [bookId, w]);
        throw new Error(e.message + ' ' + JSON.stringify(dbg));
      }
      return `portion ${w.n}: hidden once read here`;
    });

    await step('English and فصحى words', async () => {
      const out = [];
      for (const [lang, q, yes, no, mark, row] of [
        ['en', 'Did you read pp. 3–9 outside the app?', 'Yes', 'No, I was just looking around', 'Mark portions 3–5 done', 'Mark portion 3 done'],
        ['ar', 'هل قرأت من ص ٣ إلى ص ٩ خارج التطبيق؟', 'نعم', 'لا، كنت أتصفح فقط', 'علّم أنك أنهيت الأوراد ٣–٥', 'علّم أنك أنهيت الورد ٣'],
      ]) {
        const got = await a.evaluate((l) => {
          const { L, V } = window.A;
          L.set(l);
          const r = [V.outsideQ(3, 9), V.outsideYes(), V.outsideNo(), V.markWordsLbl([{ n: 3 }, { n: 4 }, { n: 5 }]), V.markWordsLbl([{ n: 3 }])];
          L.set('eg');
          return r;
        }, lang);
        assert(JSON.stringify(got) === JSON.stringify([q, yes, no, mark, row]), lang + ': ' + JSON.stringify(got));
        out.push(got[0]);
      }
      return out.join(' | ');
    });

    const errs = [...(a ? a.__errors : []), ...(b ? b.__errors : [])].filter((x) => !/favicon|Failed to load resource: the server responded with a status of 404/.test(x));
    await step('No page errors', async () => assert(!errs.length, errs.slice(0, 5).join('\n')));
  } catch (e) {
    console.log('ERROR', e && e.stack);
    results.push('FAIL');
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fails = results.filter((r) => r === 'FAIL').length;
  console.log(`\n${results.length - fails} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
