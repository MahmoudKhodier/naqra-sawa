#!/usr/bin/env node
/*
 * The plan: the calendar, who may change it (owner, admins, who added the book), a portion's pages moved by
 * a page or two (the next portion takes the difference), «الورد يخلص في الصفحة دي» from the reader, and the
 * «مين وصل فين» tabs.
 *
 *   node tests/e2e/plan.js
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
// the planner's tools (and «مقرتش فيه؟») fold behind «عدّل الخطة» at the end of a portion's sheet
const tools = async (p) => {
  await p.waitForSelector('.wsheet');
  const s = await p.$('.wsheet details.ws-more:not([open]) > summary');
  if (s) await s.click();
};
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
  for (let i = 0; i < 5 && (await p.$('.sheet-wrap')); i++) await p.keyboard.press('Escape').then(() => T(250));
};
const ranges = (p) => p.evaluate(() => [...window.A.S.books.values()][0].wirds.map((w) => `${w.from}-${w.to}`).join(' '));

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bookId, cid, bUid;
  try {
    await step('Owner adds a book with 8 pages a portion; a member joins', async () => {
      const A = await H.newUser(browser, env, 'owner@test.local', { viewport: { width: 390, height: 844 } });
      a = A.page;
      await a.fill('#cn-name', 'حلقة الخطة');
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
      await a.fill('#pl-per', '8');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'member@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 } });
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(a, 'two members', () => window.A.S.members.size === 2);
      bUid = await b.evaluate(() => window.A.S.me);
      for (const pg of [a, b]) await pg.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      return await ranges(a);
    });

    await step('Plan tab is a calendar; only the owner (who added the book) can change it', async () => {
      await closeAll(a);
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await a.waitForSelector('.wcal');
      const cells = await a.$$eval('.wcal .wc-c:not(.cont)', (x) => x.map((e) => e.textContent.trim()));
      assert(cells.length === 5, 'a lead cell per portion: ' + cells.join('|'));
      assert(await a.$('[data-act="plan"]'), 'owner has no «عدّل الخطة»');
      await closeAll(b);
      await b.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await b.waitForSelector('.wcal');
      assert(!(await b.$('[data-act="plan"]')), 'a member can change the plan');
      await b.click('.wc-c:not(.cont)[data-w="w2"]');
      await b.waitForSelector('.wsheet');
      assert(!(await b.$('.wsheet [data-act="wird-pages"]')), 'a member can change the pages');
      await closeAll(b);
    });

    await step('The plan as a list: a row per portion with its pages; the calendar shows the page counts; the choice stays', async () => {
      await closeAll(a);
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await a.waitForSelector('.wcal');
      const small = await a.$$eval('.wcal .wc-c:not(.cont) small', (x) => x.map((e) => e.textContent.trim()));
      // a tile says its pages («٦ ص») only when its portion isn't the usual size (owner's pick after climb 53); one far
      // from the usual size in red
      const [n, odd] = await a.evaluate((id) => { const { G, S } = window.A; const ws = G.wirds(S.books.get(id)); const t = G.typSize(ws); return [ws.filter((w) => w.to - w.from + 1 !== t).length, ws.filter((w) => G.oddSize(w, t)).length]; }, bookId);
      const oddN = await a.$$eval('.wcal .wc-c:not(.cont) small.odd', (x) => x.length);
      assert(small.length === n && small.every((t) => /ص$/.test(t)) && oddN === odd, 'page counts in the calendar: ' + small.join('|') + ' / odd ' + oddN + ' of ' + odd);
      // the days are the calendar alone (owner, 2026-12-08: no list, no today card; today is the gold tile)
      assert(!(await a.$('.wlist')) && !(await a.$('.wc-now')) && (await a.$('.wcal .wc-c.cur')), 'the calendar alone');
      assert(!(await a.$('.plan-views [data-v="list"]')), 'a «قايمة» button');
      await a.click('.wcal .wc-c:not(.cont)[data-w="w2"]');
      await a.waitForSelector('.wsheet');
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('home'));
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await a.waitForSelector('.wcal');
      return small.join(' ');
    });

    await step('Calendar: a month\'s name sits over the column of its 1st (never over the last days of the month before)', async () => {
      const ws0 = await a.evaluate((id) => JSON.parse(JSON.stringify(window.A.S.books.get(id).wirds)), bookId);
      // the same portions, a day each from three days before a month ends (so the month turns mid-week)
      await a.evaluate(([id, ws0]) => {
        const U = window.A.U;
        const t = U.today(), next1 = U.addDays(t.slice(0, 8) + '28', 7).slice(0, 8) + '01';
        const ws = ws0.map((w, i) => Object.assign({}, w, { start: U.addDays(next1, i - 3), due: U.addDays(next1, i - 3) }));
        return window.A.D.update(`books/${id}`, { wirds: ws });
      }, [bookId, ws0]);
      try {
        await until(a, 'the calendar re-drawn', () => document.querySelectorAll('.wcal .wc-mo').length === 2, null, 8000);
        const r = await a.$$eval('.wcal .wc-mo', (los) =>
          los.map((lo) => {
            const R = lo.getBoundingClientRect();
            let c = lo.nextElementSibling;
            // the first row's names sit above the weekday letters (book-r3-6): the day under a name is the first tile below it
            while (c && (c.classList.contains('wc-mo') || c.classList.contains('wc-h') || Math.abs(c.getBoundingClientRect().right - R.right) > 3)) c = c.nextElementSibling;
            return { t: lo.textContent.trim(), w: Math.round(R.width), day: c ? (c.querySelector('.wc-d') || {}).textContent : '' };
          }),
        );
        assert(r[1].day === '١' || r[1].day === '1', 'the second month\'s name is not over its 1st: ' + JSON.stringify(r));
      } finally {
        await a.evaluate(([id, ws0]) => window.A.D.update(`books/${id}`, { wirds: ws0 }), [bookId, ws0]);
        await until(a, 'plan back', ([id, s]) => window.A.S.books.get(id).wirds[0].start === s, [bookId, ws0[0].start]);
      }
    });

    await step('«التقدّم» is a sheet now (climb 53 R1): no tab; an old link lands on «الأوراد» with «مين وصل فين» open; the faces pill beside «المجلس» opens it too', async () => {
      await closeAll(a);
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'people' }), bookId);
      await a.waitForSelector('.sheet .rc-sheet .rc-tabs');
      const st = await a.evaluate(() => ({ tabs: [...document.querySelectorAll('.bookpage .tabs .tab')].map((t) => t.dataset.tab), on: (document.querySelector('.bookpage .tab.on') || {}).dataset.tab, title: document.querySelector('.sheet .sh-head b').textContent }));
      assert(!st.tabs.includes('people') && st.on === 'plan' && /مين وصل فين/.test(st.title), 'page: ' + JSON.stringify(st));
      await closeAll(a);
      // c54: a pill of faces in the top row before «المجلس», no word (its name is its label), 44px to the finger
      const row = await a.$eval('.bp-bar [data-act="book-who"]', (e) => ({ h: e.getBoundingClientRect().height, touch: parseFloat(getComputedStyle(e, '::after').top) * -2 + e.getBoundingClientRect().height, t: e.textContent.trim(), l: e.getAttribute('aria-label'), next: (e.nextElementSibling || {}).dataset.act }));
      assert(row.touch >= 44 && row.l === 'مين وصل فين' && !/وصل/.test(row.t) && row.next === 'majlis', 'the pill: ' + JSON.stringify(row));
      await a.click('.bp-bar [data-act="book-who"]');
      await a.waitForSelector('.sheet .rc-sheet');
      await closeAll(a);
      await a.waitForSelector('.wcal');
    });

    await step('Owner moves the end of portion 2 one page later: portion 3 starts a page later', async () => {
      await a.click('.wc-c:not(.cont)[data-w="w2"]');
      await tools(a);
      await a.click('.wsheet [data-act="wird-pages"]');
      await a.waitForSelector('#wp-form');
      assert((await a.$$('#wp-form [data-mode]')).length === 3, 'no «الفرق يروح فين؟» choices');
      await a.click('#wp-form [data-mode="next"]');
      await a.click('#wp-form [data-step="to"][data-d="1"]');
      await a.click('#wp-form [data-step="to"][data-d="1"]');
      await a.click('#wp-form [data-step="to"][data-d="-1"]');
      const shown = await a.textContent('#wp-form');
      assert(/كان/.test(shown), 'no "was" in the preview: ' + shown);
      await a.click('#wp-form .row-btns.end > .btn:last-child');
      await until(a, 'saved', () => [...window.A.S.books.values()][0].wirds[1].to === 17);
      await until(b, 'the member sees it', () => [...window.A.S.books.values()][0].wirds[2].from === 18);
      const r = await ranges(a);
      assert(r === '1-8 9-17 18-24 25-32 33-40', 'ranges: ' + r);
      return r;
    });

    await step('Made an admin, the member can change the pages too', async () => {
      const err = await a.evaluate(([c, u]) => window.A.P.setRole(c, u, 'admin').then(() => '', (e) => String(e.message || e)), [cid, bUid]);
      assert(!err, 'setRole: ' + err);
      await b.reload();
      await b.waitForSelector('.shell #screen', { timeout: 20000 });
      await until(b, 'admin', () => window.A.S.canEdit, null, 15000).catch(async (e) => {
        throw new Error(e.message + ' ' + JSON.stringify(await env.fake.sql('select role from public.circle_members where user_id = $1', [bUid]).catch((x) => String(x))) + ' ' + JSON.stringify(await b.evaluate(() => ({ r: window.A.P.role && window.A.P.role(), me: window.A.S.meInfo }))));
      });
      await b.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await closeAll(b);
      await b.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await b.waitForSelector('.wcal');
      assert(await b.$('[data-act="plan"]'), 'admin has no «عدّل الخطة»');
      await b.click('.wc-c:not(.cont)[data-w="w4"]');
      assert(await b.waitForSelector('.wsheet [data-act="wird-pages"]', { timeout: 4000, state: 'attached' }), 'admin cannot change the pages');
      await closeAll(b);
    });

    await step('From the reader: «الورد ٣ يخلص في الصفحة دي»', async () => {
      await closeAll(a);
      await a.evaluate((id) => window.A.R.open(id, { page: 21 }), bookId);
      await until(a, 'reader on 21', () => window.A.R.isOpen() && window.A.R.current().page === 21, null, 15000);
      await T(600);
      await a.evaluate(() => document.querySelector('.rd [data-act="more"]').click());
      await a.click('.mi:has-text("الورد ٣ يخلص هنا")');
      await a.waitForSelector('#wp-form');
      await a.click('#wp-form [data-mode="next"]');
      await a.click('#wp-form .row-btns.end > .btn:last-child');
      await until(a, 'saved', () => [...window.A.S.books.values()][0].wirds[2].to === 21);
      const r = await ranges(a);
      assert(r === '1-8 9-17 18-21 22-32 33-40', 'ranges: ' + r);
      // at the start of a portion: the one before can run on to this page
      await a.evaluate(() => window.A.R.goTo(23, false));
      await until(a, 'on 23', () => window.A.R.current().page === 23);
      await a.evaluate(() => document.querySelector('.rd [data-act="more"]').click());
      await a.click('.mi:has-text("الورد ٣ يكمّل لهنا")');
      await a.waitForSelector('#wp-form');
      await a.click('#wp-form .row-btns.end > .btn:last-child');
      await until(a, 'extended', () => [...window.A.S.books.values()][0].wirds[2].to === 23);
      await a.evaluate(() => window.A.R.close(true));
      return await ranges(a);
    });

    await step('«مين وصل فين»: the three tabs, all portions with a cheer for whoever is behind', async () => {
      await closeAll(a);
      await b.evaluate((id) => window.A.D.saveProg(id, (c) => ({ done: Object.assign({}, c.done, { w1: window.A.U.nowIso() }) })), bookId);
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.race .rc-tabs');
      await a.click('[data-act="race-tab"][data-t="all"]');
      await a.waitForSelector('.rc-mx');
      const dots = await a.$$eval('.rc-mx .rc-mx-c.d', (x) => x.length);
      assert(dots === 1, 'done dots: ' + dots);
      await a.click('[data-act="race-tab"][data-t="book"]');
      await a.waitForSelector('.rc-lanes');
      const lanes = await a.$$eval('.rc-lanes li', (x) => x.length);
      assert(lanes === 2, 'lanes: ' + lanes);
      await a.click('[data-act="race-tab"][data-t="now"]');
      await a.waitForSelector('.rc-rows');
    });

    await step('«الأول» (from the old «التقدّم» table): a gold star on the first finisher\'s dot and in the key, on Today and in the book\'s sheet; the sheet\'s rows have a cheer for the others', async () => {
      await a.click('[data-act="race-tab"][data-t="all"]');
      await a.waitForSelector('.race .rc-key');
      const t = await a.evaluate(() => {
        const f = document.querySelector('.race .rc-mx .rc-mx-c.fst');
        return { n: document.querySelectorAll('.race .rc-mx .rc-mx-c.fst').length, d: !!f && f.classList.contains('d'), star: f ? getComputedStyle(f, '::after').clipPath : '', key: document.querySelector('.race .rc-key').textContent, cur: getComputedStyle(document.querySelector('.race .rc-mx-c.cur')).outlineStyle };
      });
      assert(t.n === 1 && t.d && /polygon/.test(t.star) && /الأول/.test(t.key) && t.cur === 'solid', 'Today: ' + JSON.stringify(t));
      await a.click('[data-act="race-tab"][data-t="now"]');
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'people' }), bookId);
      await a.waitForSelector('.sheet .rc-sheet');
      if (!(await a.$('.rc-sheet .rc-mx'))) await a.click('.rc-sheet [data-act="race-tab"][data-t="all"]');
      await a.waitForSelector('.rc-sheet .rc-key');
      assert((await a.$$('.rc-sheet .rc-mx .rc-mx-c.fst')).length === 1, 'sheet: no «الأول»');
      assert(/الأول/.test(await a.textContent('.rc-sheet .rc-key')), 'sheet key');
      // the sheet keeps its own tab: Today stays on «الورد ده»
      assert((await a.evaluate(() => window.A.U.store.get('raceTab'))) === 'now', 'the sheet changed Today\'s tab');
      await a.click('.rc-sheet [data-act="race-tab"][data-t="now"]');
      await a.waitForSelector('.rc-sheet .rc-rows');
      const pk = await a.$$eval('.rc-sheet .rc-rows li', (ls) => ls.map((l) => { const x = l.querySelector('[data-act="poke"]'); return x ? x.dataset.kind : null; }));
      assert(pk.filter(Boolean).length === 1 && pk.filter((k) => k === null).length === 1, 'pokes: ' + JSON.stringify(pk));
      await closeAll(a);
    });

    await step('Pages of a portion counted by mistake come off from its sheet', async () => {
      await closeAll(b);
      await b.evaluate((id) => window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd(c.seen, [24, 25]), last: 25 })), bookId);
      await b.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await b.waitForSelector('.wcal');
      await b.click('.wc-c:not(.cont)[data-w="w4"]');
      await tools(b);
      await b.click('.wsheet [data-act="wird-uncount"]');
      await b.click('.sheet [data-yes]');
      await until(b, 'seen cleared', (id) => !window.A.U.rangesCountIn(window.A.D.prog(id).seen, 24, 32), bookId);
      const last = await b.evaluate((id) => window.A.D.prog(id).last, bookId);
      assert(last === 23, 'the place to go on from: ' + last);
    });

    await step('Shorter portion, «رحّل الباقي»: the ones after keep their sizes and move, the pages left over are a new portion at the end', async () => {
      await closeAll(a);
      const before = await a.evaluate(() => [...window.A.S.books.values()][0].wirds.map((w) => ({ id: w.id, n: w.n, from: w.from, to: w.to, start: w.start, due: w.due })));
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await a.waitForSelector('.wcal');
      await a.click('.wc-c:not(.cont)[data-w="w1"]');
      await tools(a);
      await a.click('.wsheet [data-act="wird-pages"]');
      await a.waitForSelector('#wp-form');
      await a.click('#wp-form [data-mode="roll"]');
      // three pages less: a little left over, it goes on the last portion
      for (let i = 0; i < 3; i++) await a.click('#wp-form [data-step="to"][data-d="-1"]');
      let sum = await a.textContent('#wp-form .wp-sum');
      assert(/بنفس أحجامها/.test(sum) && /اتضافت على آخر ورد/.test(sum), 'summary (3): ' + sum);
      // five less: more than half a portion, a new one at the end
      for (let i = 0; i < 2; i++) await a.click('#wp-form [data-step="to"][data-d="-1"]');
      sum = await a.textContent('#wp-form .wp-sum');
      assert(/بنفس أحجامها/.test(sum) && /ورد جديد/.test(sum), 'summary (5): ' + sum);
      await H.shot(a, 'plan-roll');
      await a.click('#wp-form .row-btns.end > .btn:last-child');
      await until(a, 'saved', () => [...window.A.S.books.values()][0].wirds.length === 6);
      const after = await a.evaluate(() => [...window.A.S.books.values()][0].wirds);
      const size = (w) => w.to - w.from + 1;
      assert(after[0].to === before[0].to - 5, 'portion 1: ' + JSON.stringify(after[0]));
      for (let i = 1; i < before.length; i++) assert(size(after[i]) === size(before[i]) && after[i].from === before[i].from - 5 && after[i].start === before[i].start, `portion ${i + 1}: ${JSON.stringify(after[i])}`);
      const nw = after[5];
      const want = await a.evaluate((d) => window.A.G.nextOn(window.A.U.addDays(d, 1)), before[4].due);
      assert(nw.n === 6 && nw.from === before[4].to - 4 && nw.to === before[4].to && nw.start === want, 'the new one: ' + JSON.stringify(nw));
      return await ranges(a);
    });

    await step('Longer portion, «وزّعه على الأوراد اللي جاية»: the ones after share it, the end stays', async () => {
      const before = await a.evaluate(() => [...window.A.S.books.values()][0].wirds.map((w) => ({ from: w.from, to: w.to, due: w.due })));
      await a.click('.wc-c:not(.cont)[data-w="w1"]');
      await tools(a);
      await a.click('.wsheet [data-act="wird-pages"]');
      await a.waitForSelector('#wp-form');
      await a.click('#wp-form [data-mode="spread"]');
      for (let i = 0; i < 3; i++) await a.click('#wp-form [data-step="to"][data-d="1"]');
      const sum = await a.textContent('#wp-form .wp-sum');
      assert(/بيتقسم عليهم الفرق/.test(sum), 'summary: ' + sum);
      await H.shot(a, 'plan-spread');
      await a.click('#wp-form .row-btns.end > .btn:last-child');
      await until(a, 'saved', (t) => [...window.A.S.books.values()][0].wirds[0].to === t, before[0].to + 3);
      const after = await a.evaluate(() => [...window.A.S.books.values()][0].wirds);
      assert(after.length === before.length, 'portions: ' + after.length);
      assert(after[after.length - 1].to === before[before.length - 1].to && after[after.length - 1].due === before[before.length - 1].due, 'the end moved');
      for (let i = 1; i < after.length; i++) assert(after[i].from === after[i - 1].to + 1 && after[i].to >= after[i].from, 'not one after another: ' + JSON.stringify(after.map((w) => [w.from, w.to])));
      const lost = after.slice(1).reduce((s, w, i) => s + Math.abs((w.to - w.from) - (before[i + 1].to - before[i + 1].from)), 0);
      assert(lost === 3, 'the 3 pages were not shared out: ' + JSON.stringify(after.map((w) => [w.from, w.to])));
      return await ranges(a);
    });

    await step('Demoted with a portion sheet open (walks 2026-12-11): «مابقتش مشرف», the sheet and «رجّعها» go; a dead tool says why', async () => {
      const errs0 = (b.__errors || []).length;
      await closeAll(b);
      await b.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await b.waitForSelector('.wcal');
      // a plan change: «رجّعها» is up
      await b.click('.wc-c:not(.cont)[data-w="w5"]');
      await tools(b);
      await b.click('.ws-plan [data-act="wird-extend"]');
      await b.click('.sheet [data-yes]');
      await b.waitForSelector('#toasts [data-act="plan-undo"]', { timeout: 8000 });
      await closeAll(b);
      // the portion sheet with the plan tools open
      await b.click('.wc-c:not(.cont)[data-w="w4"]');
      await tools(b);
      await b.waitForSelector('.wsheet [data-act="wird-extend"]');
      const err = await a.evaluate(([c, u]) => window.A.P.setRole(c, u, 'member').then(() => '', (e) => String(e.message || e)), [cid, bUid]);
      assert(!err, 'setRole: ' + err);
      await until(b, 'demoted', () => window.A.S.canEdit === false, null, 15000);
      await until(b, 'the toast', () => /مابقتش مشرف/.test((document.getElementById('toasts') || {}).textContent || ''), null, 8000);
      await until(b, 'the sheet closed', () => !document.querySelector('.wsheet'), null, 4000);
      assert(!(await b.$('#toasts [data-act="plan-undo"]')), '«رجّعها» stayed after the role went');
      await H.shot(b, 'plan-demoted');
      // a tool tapped from a stale screen says why, never nothing (it shows after the demotion's own toast)
      await b.evaluate((id) => { const x = document.createElement('button'); x.dataset.b = id; x.dataset.w = 'w4'; return window.A.V.actions['wird-extend'](x); }, bookId);
      // notes63 B2: the words sit in a <span> beside «اطلب», so the toast's sentences go on two lines (« — » → <br>)
      await until(b, 'why', () => /مابقتش مشرف\s*(—\s*)?التعديل ده لصاحب الحلقة/.test((document.getElementById('toasts') || {}).textContent || ''), null, 12000);
      assert(!(await b.$('.sheet [data-yes]')), 'the extend confirm opened for a member');
      // the circle details check the role before opening
      await b.evaluate(() => window.A.V.actions['edit-circle']());
      await T(500);
      assert(!(await b.$('#ec-form')), '«بيانات الحلقة» opened for a member');
      b.__errors.splice(errs0, b.__errors.length - errs0, ...b.__errors.slice(errs0).filter((e) => !/status of 4\d\d|403|400/.test(e)));
    });

    await step('Made «مشرف» again with the app open: «بقيت مشرف في ⁨…⁩», and the tools are back', async () => {
      await closeAll(b);
      await b.evaluate(() => document.querySelectorAll('#toasts .toast').forEach((t) => t.remove()));
      const err = await a.evaluate(([c, u]) => window.A.P.setRole(c, u, 'admin').then(() => '', (e) => String(e.message || e)), [cid, bUid]);
      assert(!err, 'setRole: ' + err);
      await until(b, 'promoted', () => window.A.S.canEdit === true, null, 15000);
      await until(b, 'the toast', () => /بقيت مشرف في \u2068/.test((document.getElementById('toasts') || {}).textContent || ''), null, 8000);
      await b.click('.wc-c:not(.cont)[data-w="w4"]');
      await tools(b);
      assert(await b.waitForSelector('.wsheet [data-act="wird-extend"]', { timeout: 4000, state: 'attached' }), 'no tools after the promotion');
      await closeAll(b);
    });

    await step('A member\'s menu names the member in مصري, English and فصحى, the name in FSI/PDI (walks 2026-12-11)', async () => {
      const name = await a.evaluate((u) => window.A.D.name(u), bUid);
      const nm = '\u2068' + name + '\u2069';
      const want = {
        eg: [`ملف ${nm}`, `شيل الإشراف من ${nm}`, `ارمي حاجة على ${nm}`, `شيل ${nm} من الحلقة`],
        en: [`${nm}'s profile`, `Remove ${nm}'s admin role`, `Throw something at ${nm}`, `Remove ${nm} from the circle`],
        ar: [`ملف ${nm}`, `ألغِ إشراف ${nm}`, `ارمِ شيئًا على ${nm}`, `أزل ${nm} من الحلقة`],
      };
      try {
        for (const lang of ['eg', 'en', 'ar']) {
          await closeAll(a);
          await a.evaluate((l) => window.A.L.set(l), lang);
          await a.evaluate((u) => window.A.V.memberMenu(u), bUid);
          await a.waitForSelector('.menu-sheet .mi');
          const items = await a.$$eval('.menu-sheet .mi', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
          for (const w of want[lang]) assert(items.some((x) => x.includes(w)), `${lang}: no «${w}» in ${JSON.stringify(items)}`);
        }
        // the remove confirm puts the name in FSI/PDI too
        await closeAll(a);
        await a.evaluate(() => window.A.L.set('eg'));
        await a.evaluate((u) => window.A.V.memberMenu(u), bUid);
        await a.waitForSelector('.menu-sheet .mi.danger');
        await a.click('.menu-sheet .mi.danger');
        await a.waitForSelector('.sheet [data-yes]');
        const t = await a.textContent('.sheet:has([data-yes]) .lead');
        assert(t.includes(`هتشيل ${nm} من الحلقة`), 'confirm: ' + t);
        await a.click('.sheet [data-no]');
      } finally {
        await a.evaluate(() => window.A.L.set('eg'));
        await closeAll(a);
      }
    });

    await step('Deleting the book (walks 2026-12-11): a member is told before anything is written; a delete that fails takes its `gone` copy back', async () => {
      const goneRow = async () => (await env.fake.sql(`select deleted from public.docs where circle_id = $1 and col = 'gone' and id = $2`, [cid, bookId]))[0] || null;
      // b is an admin again: the delete itself fails (the connection drops on it)
      const errs0 = (b.__errors || []).length;
      await closeAll(b);
      await b.context().route('**/rest/v1/**', (rt) => {
        const body = rt.request().postData() || '';
        return /"deleted":\s*true/.test(body) && /"books"/.test(body) ? rt.abort('failed') : rt.continue();
      });
      try {
        const p = b.evaluate((id) => window.A.V.deleteBook(id), bookId);
        await b.waitForSelector('.sheet [data-yes]');
        await b.click('.sheet [data-yes]');
        const res = await p;
        assert(res === false, 'deleteBook said ' + res);
      } finally {
        await b.context().unroute('**/rest/v1/**');
      }
      await T(800);
      const g = await goneRow();
      assert(!g || g.deleted === true, 'a live book kept its `gone` copy: ' + JSON.stringify(g));
      assert(await b.evaluate((id) => window.A.S.books.has(id) && !(window.A.S.gone || new Map()).has(id), bookId), 'the book or its `gone` copy on the phone');
      // a plain member: nothing is written, a toast says why
      const err = await a.evaluate(([c, u]) => window.A.P.setRole(c, u, 'member').then(() => '', (e) => String(e.message || e)), [cid, bUid]);
      assert(!err, 'setRole: ' + err);
      await until(b, 'demoted', () => window.A.S.canEdit === false, null, 15000);
      await closeAll(b);
      const res2 = await b.evaluate((id) => window.A.V.deleteBook(id), bookId);
      assert(!(await b.$('.sheet [data-yes]')), 'a member got the delete confirm');
      await until(b, 'why', () => /التعديل ده لصاحب الحلقة/.test((document.getElementById('toasts') || {}).textContent || ''), null, 12000);
      const g2 = await goneRow();
      assert(!g2 || g2.deleted === true, 'a member wrote `gone`: ' + JSON.stringify(g2) + ' ' + res2);
      b.__errors.splice(errs0, b.__errors.length - errs0, ...b.__errors.slice(errs0).filter((e) => !/status of 4\d\d|403|400|ERR_FAILED|requestfailed/.test(e)));
    });

    await step('No errors in the console', async () => {
      const errs = [...(a.__errors || []), ...(b.__errors || [])].filter((e) => !/favicon|fonts|404/.test(e));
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
