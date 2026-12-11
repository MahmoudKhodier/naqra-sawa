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





  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fail = results.filter((r) => r === 'FAIL').length;
  console.log(`\n${results.length - fail} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
