#!/usr/bin/env node
/*
 * notes63 B2: requests from members to the admins (site/js/asks.js, supabase/migrations/20261212010000_asks.sql) and
 * the anonymous «الورد تقيل؟» (pace_votes, pace_tally).
 * An owner (محمود), an admin (هدى) and a plain member (سارة). Covers, for each request: asking, the inbox line of who
 * may answer it, «وافق» landing in the right tool (and the request turning «yes» once that saved), «مش دلوقتي» with a
 * reason, the requester's answer line, withdrawing; V.noRole's «اطلب»; the server refusing a forged answer; the pulse
 * (the row, a vote, no tally under 2 answers, the planner's counts, nobody reading anyone's answer).
 *
 *   node tests/e2e/asks.js     (pictures in tests/e2e/shots/asks, or SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'asks');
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
    console.log(`FAIL  ${name}\n      ${String((e && e.stack) || e).split('\n').slice(0, 6).join('\n      ')}`);
  }
}
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
async function until(p, what, fn, arg, timeout = 15000) {
  try {
    await p.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    let extra = '';
    try {
      extra = ' | screen: ' + (await p.evaluate(() => [...document.querySelectorAll('.sheet .sh-body, #toasts')].map((x) => x.innerText).join(' / ').replace(/\s+/g, ' ').slice(0, 300)));
    } catch (x) {}
    throw new Error('timed out waiting for: ' + what + extra);
  }
}
const closeAll = async (p) => {
  await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
  await T(300);
};
async function pic(p, name) {
  fs.mkdirSync(OUT, { recursive: true });
  await p.screenshot({ path: path.join(OUT, name + '.png') });
}
const sql = (env, q, args) => env.fake.sql(q, args || []);
// a request's row on the server, once `ok(row)` holds (a write may still be on its way)
async function askRow(env, ok, what) {
  const t0 = Date.now();
  for (;;) {
    const r = await sql(env, "select id, data from public.docs where col = 'asks' and not deleted");
    const row = r.map((x) => Object.assign({ id: x.id }, x.data)).find(ok);
    if (row) return row;
    if (Date.now() - t0 > 12000) throw new Error(`server row (${what}): ${JSON.stringify(r.map((x) => x.data))}`);
    await T(150);
  }
}
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()).join(' | '));
const clearToasts = (p) => p.evaluate(() => { const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
const sheetText = (p) => p.evaluate(() => { const s = window.A.V.sheets[window.A.V.sheets.length - 1]; return s ? s.el.innerText.replace(/\s+/g, ' ') : ''; });
// the portion sheet, as a tap on its tile in the plan calendar (d: that day)
const portion = async (p, bid, wid, d) => {
  await closeAll(p);
  await p.evaluate(([b, w, d]) => window.A.V.actions.wird({ dataset: Object.assign({ b, w }, d ? { d } : {}) }), [bid, wid, d || '']);
  await p.waitForSelector('.ws-s .wsheet');
  await T(300);
};
const inbox = async (p) => {
  await closeAll(p);
  await p.evaluate(() => window.A.V.openInbox());
  await p.waitForSelector('.sheet-wrap.top .sh-body');
  await T(300);
};
// the ask's line in «الجديد ليك», by id: its text and whether its buttons show
const askLine = (p, id) =>
  p.evaluate((id) => {
    const b = document.querySelector(`[data-ask-yes="${id}"], [data-ask-no="${id}"]`);
    const li = b && b.closest('li');
    return li ? li.innerText.replace(/\s+/g, ' ') : '';
  }, id);
const lines = (p) => p.evaluate(() => [...document.querySelectorAll('.inbox li')].map((li) => li.innerText.replace(/\s+/g, ' ')));

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, d, e, bid, cid, uidA, uidD, uidE, nid;
  const vp = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  const wirds = (p) => p.evaluate((b) => window.A.G.wirds(window.A.S.books.get(b)).map((w) => ({ id: w.id, n: w.n, start: w.start, due: w.due, from: w.from, to: w.to })), bid);
  const day = (p, n) => p.evaluate((n) => window.A.U.addDays(window.A.U.today(), n), n);
  try {
    await step('Owner, admin and a plain member; a book whose plan started 8 days ago; a note by the member', async () => {
      const A = await H.newUser(browser, env, 'qa@test.local', vp);
      a = A.page;
      await a.fill('#cn-name', 'حلقة الطلبات');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'محمود');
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
      bid = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      uidA = await a.evaluate(() => window.A.S.me);
      // the plan as if it started 8 days ago (the pulse waits a week)
      await a.evaluate(async (b) => {
        const { D, S, U } = window.A;
        const ws = S.books.get(b).wirds.map((w) => Object.assign({}, w, { start: U.addDays(w.start, -8), due: U.addDays(w.due, -8) }));
        await D.update('books/' + b, { wirds: ws });
      }, bid);
      const code = (await sql(env, 'select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const join = async (mail, name) => {
        const U = await H.newUser(browser, env, mail, Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, vp));
        await U.page.waitForSelector('#join-name', { timeout: 20000 });
        await U.page.fill('#join-name', name);
        await U.page.click('#join-form button[type=submit]');
        await U.page.waitForSelector('.shell #screen .home', { timeout: 15000 });
        return U.page;
      };
      d = await join('qd@test.local', 'هدى');
      e = await join('qe@test.local', 'سارة');
      uidD = await d.evaluate(() => window.A.S.me);
      uidE = await e.evaluate(() => window.A.S.me);
      await until(a, 'three members', () => window.A.S.members.size === 3);
      const err = await a.evaluate(([c, u]) => window.A.P.setRole(c, u, 'admin').then(() => '', (x) => String(x.message || x)), [cid, uidD]);
      assert(!err, 'setRole: ' + err);
      await until(d, 'admin', () => window.A.S.canEdit, null, 15000);
      for (const p of [a, d, e]) {
        await until(p, 'the book with its plan moved back', (b) => { const x = window.A.S.books.get(b); return !!x && x.wirds[0].start < window.A.U.addDays(window.A.U.today(), -6); }, bid);
        await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      }
      nid = await e.evaluate(async (b) => {
        const { D, S, U } = window.A;
        const id = D.newId();
        await D.set('notes/' + id, { b, page: 3, kind: 'note', text: 'الفكرة دي محتاجة كل الحلقة تشوفها', by: S.me, at: U.nowIso() });
        return id;
      }, bid);
      await until(d, 'the note', (n) => window.A.S.notes.has(n), nid);
      return `book ${bid}`;
    });

    await step('The server refuses a forged answer and a second open request; withdrawing works', async () => {
      const out = await e.evaluate(async () => {
        const { D, S, U } = window.A;
        const r = [];
        const id = D.newId();
        const doc = { k: 'off', d: U.addDays(U.today(), 6), by: S.me, at: U.nowIso(), st: 'open' };
        try { await D.set('asks/' + id, doc); r.push('asked'); } catch (x) { r.push('refused'); }
        try { await D.update('asks/' + id, { st: 'yes', ans: { by: S.me, at: U.nowIso() } }); r.push('answered'); } catch (x) { r.push('refused'); }
        try { await D.set('asks/' + D.newId(), Object.assign({}, doc, { d: U.addDays(U.today(), 7) })); r.push('saved'); } catch (x) { r.push('refused'); }
        try { await D.update('asks/' + id, { st: 'gone' }); r.push('withdrawn'); } catch (x) { r.push('refused'); }
        return r;
      });
      await T(500);
      assert(out.join() === 'asked,refused,refused,withdrawn', JSON.stringify(out));
      const rows = await sql(env, "select data from public.docs where col = 'asks' and not deleted");
      assert(rows.length === 1 && rows[0].data.st === 'gone', JSON.stringify(rows));
      return out.join(', ');
    });

    await step('B2-1: the member\'s read-only «أيام الإجازة» has «اطلب يوم إجازة»: a day for every book', async () => {
      await closeAll(e);
      await e.evaluate(() => window.A.V.offSheet());
      await e.waitForSelector('.offs');
      await pic(e, 'b2-1-offsheet');
      await T(600); // the sheet redraws as the data comes in (onData): tap by selector, not a held element
      const btn = await e.$('.offs .ask-btn[data-k="off"]');
      assert(btn, 'no «اطلب يوم إجازة» in the read-only sheet');
      await e.click('.offs .ask-btn[data-k="off"]');
      await e.waitForSelector('.ask-s [data-ask-form] #ask-d');
      assert(!(await e.$('.ask-s [data-who]')), 'from the circle\'s sheet there is no book to pick');
      const d2 = await day(e, 3);
      await e.fill('#ask-d', d2);
      await e.fill('#ask-note', 'عندنا سفر');
      await pic(e, 'b2-1-sheet-all');
      await e.click('.ask-s .row-btns.foot .btn');
      const row = await askRow(env, (r) => r.k === 'off' && !r.b && r.st !== 'gone', 'circle day off');
      assert(row.d === d2 && row.by === uidE && row.st === 'open' && row.note === 'عندنا سفر', JSON.stringify(row));
      // the same button now says it is waiting
      await until(e, 'asked', () => window.A.Asks.mine('off', ''));
      await e.evaluate(() => window.A.V.offSheet());
      await e.waitForSelector('.offs .ask-btn.asked');
      return row.d;
    });

    await step('B2-1: a member\'s tap on a coming day of the plan says why, with «اطلب»: «الكتاب ده بس»', async () => {
      await closeAll(e);
      await clearToasts(e);
      const d1 = await day(e, 1);
      await e.evaluate(([b, d]) => window.A.V.actions['day-off']({ dataset: { b, d } }), [bid, d1]);
      await until(e, 'the toast with «اطلب»', () => !!document.querySelector('#toasts .toast [data-act="ask-new"][data-k="off"]'));
      await pic(e, 'b2-1-toast');
      // the calendar: an empty coming day is a button for the member too (it was a plain number)
      await e.click('#toasts .toast [data-act="ask-new"]');
      await e.waitForSelector('.ask-s #ask-d');
      assert((await e.evaluate(() => document.getElementById('ask-d').value)) === d1, 'the date is prefilled');
      assert(await e.$('.ask-s [data-who="book"].on'), '«الكتاب ده بس» is the default');
      await pic(e, 'b2-1-sheet-book');
      await e.click('.ask-s .row-btns.foot .btn');
      const row = await askRow(env, (r) => r.k === 'off' && r.b === bid, 'book day off');
      assert(row.d === d1, JSON.stringify(row));
      // the portion sheet opened from that day (a tile of the calendar) offers the same request, now waiting
      const ws = await wirds(e);
      const w = ws.find((x) => x.start <= d1 && x.due >= d1);
      await portion(e, bid, w.id, d1);
      assert(await e.$('.ask-ws .ask-btn.asked[data-k="off"]'), 'portion sheet: no waiting day-off button');
      return d1;
    });

    await step('B2-1: the admin\'s inbox line «طلب من ⁨سارة⁩: …»; «وافق» opens the day-off tool with that date, and the request turns yes', async () => {
      await until(d, 'two requests', () => window.A.Asks.inboxItems().filter((x) => x.kind === 'ask').length === 2);
      await inbox(d);
      const row = await askRow(env, (r) => r.k === 'off' && r.b === bid, 'book day off');
      const t = await askLine(d, row.id);
      assert(/طلب من/.test(t) && /سارة/.test(t) && /يوم إجازة/.test(t), 'line: ' + t);
      await pic(d, 'b2-1-admin-inbox');
      await d.click(`[data-ask-yes="${row.id}"]`);
      await until(d, 'Off.ask', () => !!document.querySelector('.off-ask [data-off-go]'));
      await pic(d, 'b2-1-admin-lands');
      await d.click('.off-ask [data-off-go]');
      const done = await askRow(env, (r) => r.id === row.id && r.st === 'yes', 'granted');
      assert(done.ans && done.ans.by === uidD, JSON.stringify(done));
      const off = await d.evaluate(([b, x]) => window.A.G.isOff(x, window.A.G.bookOffCfg(window.A.S.books.get(b))), [bid, row.d]);
      assert(off, 'the day is off');
      return 'yes';
    });

    await step('B2-1: the owner says «مش دلوقتي» with a reason; the member sees both answers', async () => {
      const row = await askRow(env, (r) => r.k === 'off' && !r.b && r.st !== 'gone', 'circle day off');
      await until(a, 'the request', (id) => window.A.S.asks.has(id), row.id);
      await inbox(a);
      await a.click(`[data-ask-no="${row.id}"]`);
      await a.waitForSelector('.ask-s #ask-why');
      assert(!(await a.$('.ask-s label[for="ask-why"]')) && /السبب/.test(await a.getAttribute('#ask-why', 'placeholder')), 'B12-12b: the label is the placeholder');
      await a.fill('#ask-why', 'نشوف الأسبوع الجاي');
      await pic(a, 'b2-1-not-now');
      await a.click('.ask-s .row-btns.foot .btn');
      const no = await askRow(env, (r) => r.id === row.id && r.st === 'no', 'not now');
      assert(no.ans.by === uidA && no.ans.why === 'نشوف الأسبوع الجاي', JSON.stringify(no));
      await until(e, 'two answers', () => window.A.Asks.inboxItems().filter((x) => x.kind === 'askans').length === 2);
      await inbox(e);
      const ls = (await lines(e)).join(' / ');
      assert(/موافقة من/.test(ls) && /هدى/.test(ls), 'yes line: ' + ls);
      assert(/مش دلوقتي/.test(ls) && /نشوف الأسبوع الجاي/.test(ls), 'no line: ' + ls);
      await pic(e, 'b2-1-member-answers');
      return 'answered';
    });

    let wNow;
    await step('B2-2: a non-planner\'s portion sheet: «اطلب يوم زيادة» and «اطلب ورد أقصر» (B12-1); the planner\'s has none', async () => {
      const ws = await wirds(e);
      const today = await day(e, 0);
      wNow = ws.find((x) => x.start <= today && x.due >= today) || ws[ws.length - 1];
      await portion(e, bid, wNow.id);
      assert(await e.$('.ask-ws .ask-btn[data-k="more"]'), 'no «اطلب يوم زيادة»');
      assert(await e.$('.ask-ws .ask-btn[data-k="heavy"]'), 'no «اطلب ورد أقصر»');
      // B12-1: the two asks share one row
      const tops = await e.$$eval('.ask-ws .ask-btn', (xs) => xs.map((x) => Math.round(x.getBoundingClientRect().top)));
      assert(tops.length === 2 && tops[0] === tops[1], 'one row: ' + tops);
      await pic(e, 'b2-2-portion');
      await portion(a, bid, wNow.id);
      assert(!(await a.$('.ask-ws .ask-btn')), 'the planner sees request buttons');
      await e.click('.ask-ws .ask-btn[data-k="more"]');
      await e.waitForSelector('.ask-s [data-ask-form]');
      await pic(e, 'b2-2-sheet');
      // B12-1: the note's label is its placeholder; who it goes to is one short line
      const sh = await e.evaluate(() => ({ ph: document.querySelector('#ask-note').placeholder, lb: !!document.querySelector('.ask-s label[for="ask-note"]'), to: (document.querySelector('.ask-s .ask-to') || {}).textContent || '' }));
      assert(/كلمة للمشرف/.test(sh.ph) && !sh.lb && /^بيروح ل/.test(sh.to.trim()), JSON.stringify(sh));
      await e.click('.ask-s .row-btns.foot .btn');
      const r1 = await askRow(env, (r) => r.k === 'more', 'more');
      assert(r1.b === bid && r1.w === wNow.id, JSON.stringify(r1));
      await portion(e, bid, wNow.id);
      await e.click('.ask-ws .ask-btn[data-k="heavy"]');
      await e.waitForSelector('.ask-s [data-ask-form]');
      await e.fill('#ask-note', 'الصفحات دي طويلة');
      await e.click('.ask-s .row-btns.foot .btn');
      const r2 = await askRow(env, (r) => r.k === 'heavy', 'heavy');
      assert(r2.note === 'الصفحات دي طويلة', JSON.stringify(r2));
      return wNow.id;
    });

    await step('B2-2: V.noRole on a plan tool gains «اطلب» (opens the matching request)', async () => {
      await closeAll(e);
      await clearToasts(e);
      const w2 = (await wirds(e)).find((x) => x.id !== wNow.id && x.due >= (new Date().toISOString().slice(0, 10)));
      await e.evaluate(([b, w]) => window.A.V.actions['wird-extend']({ dataset: { b, w } }), [bid, w2.id]);
      await until(e, 'the toast with «اطلب»', () => !!document.querySelector('#toasts .toast [data-act="ask-new"][data-k="more"]'));
      await pic(e, 'b2-2-norole');
      await e.click('#toasts .toast [data-act="ask-new"]');
      await e.waitForSelector('.ask-s');
      // one open «يوم زيادة» per book: the sheet shows the waiting one
      assert(await e.$('.ask-s [data-ask-edit]'), 'the sheet should show the open request');
      await closeAll(e);
      return 'ok';
    });

    await step('B2-2: the owner\'s «وافق» on «يوم زيادة» opens «يوم زيادة ليه» (confirm), the plan moves, the request turns yes', async () => {
      const r1 = await askRow(env, (r) => r.k === 'more', 'more');
      await until(a, 'the request', (id) => window.A.S.asks.has(id), r1.id);
      const due0 = (await wirds(a)).find((x) => x.id === wNow.id).due;
      await inbox(a);
      await a.click(`[data-ask-yes="${r1.id}"]`);
      await until(a, 'the confirm', () => !!document.querySelector('.sheet [data-yes]'));
      await pic(a, 'b2-2-admin-lands');
      await a.click('.sheet [data-yes]');
      await askRow(env, (r) => r.id === r1.id && r.st === 'yes', 'granted');
      const due1 = (await wirds(a)).find((x) => x.id === wNow.id).due;
      assert(due1 > due0, `due ${due0} → ${due1}`);
      return `${due0} → ${due1}`;
    });

    await step('B2-2: the admin\'s «وافق» on «تقيل» opens «صفحاته»; the member withdraws it and the line goes', async () => {
      const r2 = await askRow(env, (r) => r.k === 'heavy', 'heavy');
      await until(d, 'the request', (id) => window.A.S.asks.has(id), r2.id);
      await inbox(d);
      assert(/تقصير الورد/.test(await askLine(d, r2.id)), 'line'); // B12-1: what was asked
      await d.click(`[data-ask-yes="${r2.id}"]`);
      await d.waitForSelector('#wp-form');
      await pic(d, 'b2-2-admin-pages');
      await closeAll(d);
      // still open: nothing was saved
      assert((await askRow(env, (r) => r.id === r2.id, 'heavy')).st === 'open', 'turned yes without a save');
      await closeAll(e);
      await e.evaluate(([b, w]) => window.A.Asks.sheet('heavy', { b, w }), [bid, wNow.id]);
      await e.waitForSelector('.ask-s [data-ask-gone]');
      await pic(e, 'b2-2-withdraw');
      await e.click('.ask-s [data-ask-gone]');
      await askRow(env, (r) => r.id === r2.id && r.st === 'gone', 'withdrawn');
      await until(d, 'the line gone', (id) => !window.A.Asks.inboxItems().some((x) => x.a.id === id), r2.id);
      return 'gone';
    });

    await step('B2-3: the reader\'s ⋯ «الصفحة دي فيها مشكلة»; the owner\'s «اتصلّحت»; the member\'s line', async () => {
      await closeAll(e);
      await e.evaluate((b) => window.A.R.open(b, { page: 5 }), bid);
      await e.waitForSelector('#reader [data-act="more"]', { timeout: 20000 });
      await T(800);
      await e.click('#reader [data-act="more"]');
      await e.waitForSelector('.rd-more .mi.rd-ask-page');
      await pic(e, 'b2-3-menu');
      await e.click('.rd-more .mi.rd-ask-page');
      await e.waitForSelector('.ask-s #ask-p');
      const onPage = await e.evaluate(() => (window.A.R.current() || {}).page);
      // the box shows ٥ (V.arFields); the app reads «5» from .value
      const pv = await e.evaluate(() => document.getElementById('ask-p').value);
      assert(+pv === onPage, `the page on screen is prefilled: ${pv} vs ${onPage}`);
      await e.click('.ask-s [data-r="blur"]');
      assert(await e.evaluate(() => document.getElementById('ask-p').dataset.ar === 'n' && document.getElementById('ask-p').value === String((window.A.R.current() || {}).page)), 'the page box after a redraw');
      await pic(e, 'b2-3-sheet');
      await e.click('.ask-s .row-btns.foot .btn');
      const r = await askRow(env, (x) => x.k === 'page', 'page');
      assert(r.p === onPage && r.r === 'blur' && r.b === bid, JSON.stringify(r));
      await e.evaluate(() => window.A.R.close());
      await until(a, 'the request', (id) => window.A.S.asks.has(id), r.id);
      await inbox(a);
      const t = await askLine(a, r.id);
      assert(/ص/.test(t) && /مش واضحة/.test(t) && /اتصلّحت/.test(t), 'line: ' + t);
      await pic(a, 'b2-3-admin-inbox');
      await a.click(`[data-ask-yes="${r.id}"]`);
      await askRow(env, (x) => x.id === r.id && x.st === 'yes', 'fixed');
      await until(e, 'the answer', (id) => window.A.Asks.inboxItems().some((x) => x.kind === 'askans' && x.a.id === id), r.id);
      await inbox(e);
      assert((await lines(e)).some((l) => /اتصلّحت/.test(l)), 'member line');
      return 'fixed';
    });

    await step('B2-4: a note\'s ⋯ «اطلب تثبيتها» (B12-2; not for who can pin); the admin\'s «وافق» opens the pin menu; pinned → yes', async () => {
      await closeAll(e);
      await e.evaluate((n) => window.A.V.openNote(n), nid);
      await e.waitForSelector('.nt [data-ntmore]');
      await e.click('.nt [data-ntmore]');
      await e.waitForSelector('.nt [data-pinask]');
      await pic(e, 'b2-4-note-more');
      await e.click('.nt [data-pinask]');
      await e.waitForSelector('.ask-s .ask-q');
      // B12-2: «اطلب تثبيتها»; the note's words in one line (the note is open behind the sheet)
      const q1 = await e.evaluate(() => ({ t: document.querySelector('.ask-s .sh-head b').textContent, h: document.querySelector('.ask-s .ask-q').getBoundingClientRect().height }));
      assert(/اطلب تثبيتها/.test(q1.t) && q1.h < 50, JSON.stringify(q1));
      await pic(e, 'b2-4-sheet');
      await e.click('.ask-s .row-btns.foot .btn');
      const r = await askRow(env, (x) => x.k === 'pin', 'pin');
      assert(r.nid === nid, JSON.stringify(r));
      await closeAll(d);
      await d.evaluate((n) => window.A.V.openNote(n), nid);
      await d.waitForSelector('.nt [data-ntmore]');
      await d.click('.nt [data-ntmore]');
      await d.waitForSelector('.nt [data-pin]');
      assert(!(await d.$('.nt [data-pinask]')), 'an admin is offered «رشّحها»');
      await until(d, 'the request', (id) => window.A.S.asks.has(id), r.id);
      await inbox(d);
      await d.click(`[data-ask-yes="${r.id}"]`);
      await d.waitForSelector('.menu .mi[data-i="0"]');
      await pic(d, 'b2-4-admin-lands');
      await d.click('.menu .mi[data-i="0"]');
      await askRow(env, (x) => x.id === r.id && x.st === 'yes', 'pinned');
      assert(await d.evaluate((n) => !!window.A.V.pinOf(n), nid), 'pinned');
      return 'pinned';
    });

    await step('B2-5: «الورد تقيل؟» in the portion sheet; no tally under 2 answers; the planner sees counts, nobody sees who', async () => {
      // today's portion (its own lookup: this step stands without the B2-2 ones)
      const today = await day(e, 0);
      const ws = await wirds(e);
      const wp = ws.find((x) => x.start <= today && x.due >= today) || ws[ws.length - 1];
      await portion(e, bid, wp.id);
      await e.waitForSelector('.pace [data-pace-v="3"]');
      assert(!(await e.$('.pace [data-pace-t]')), 'a member sees a tally line');
      await e.click('.pace [data-pace-v="3"]');
      await until(e, 'chosen', () => !!document.querySelector('.pace [data-pace-v="3"].on'));
      await T(600);
      await pic(e, 'b2-5-pulse');
      const rows = await sql(env, 'select uid::text, v from public.pace_votes');
      assert(rows.length === 1 && rows[0].uid === uidE && rows[0].v === 3, JSON.stringify(rows));
      // one answer: the planner sees nothing yet
      await portion(a, bid, wp.id);
      await T(1000);
      assert(await a.$eval('.pace [data-pace-t]', (x) => x.hidden), 'tally shows with 1 answer');
      // a second member answers
      await portion(d, bid, wp.id);
      await d.click('.pace [data-pace-v="2"]');
      await T(800);
      await portion(a, bid, wp.id);
      await until(a, 'the tally', () => { const t = document.querySelector('.pace [data-pace-t]'); return t && !t.hidden; });
      const t = await a.$eval('.pace [data-pace-t]', (x) => x.innerText);
      assert(/١ تقيل/.test(t) && /١ مناسب/.test(t) && !/الأسبوع/.test(t), 'tally: ' + t); // B12-3: short, this week unnamed
      await pic(a, 'b2-5-tally');
      // nobody reads anyone's answer: the owner's own select sees none; a member's tally call is refused
      const seen = await a.evaluate(async () => {
        const { data } = await window.A.P.sb().from('pace_votes').select('uid, v');
        return (data || []).length;
      });
      assert(seen === 0, 'the owner read answers: ' + seen);
      const err = await e.evaluate(async (b) => {
        const { error } = await window.A.P.sb().rpc('pace_tally', { p_circle: window.A.P.circle().id, p_book: b });
        return error ? String(error.code) : 'answered';
      }, bid);
      assert(err === '42501', 'member tally: ' + err);
      // my own answer comes back on another open (the row says it)
      await e.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('pace:')).forEach((k) => localStorage.removeItem(k)));
      await portion(e, bid, wp.id);
      await until(e, 'my answer from the server', () => !!document.querySelector('.pace [data-pace-v="3"].on'));
      return t.trim();
    });
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fail = results.filter((r) => r === 'FAIL').length;
  console.log(`==== asks: ${results.length - fail} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
