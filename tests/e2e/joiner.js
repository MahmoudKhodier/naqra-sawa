#!/usr/bin/env node
/*
 * A kind landing for a late joiner or someone far behind (round 34):
 *   - portions due before a member joined are «قبل ما تنضم» (grey, dashed), never the red «فاته»: Today's
 *     «الأوراد كلها» and «فاتهم أوراد», the «التقدّم» table, the plan calendar/list, the behind lines, quests;
 *   - a late joiner gets «من الأول على مهلي» saved by itself (owner, 2026-12-10: no sheet, no «ابدأ مع الحلقة»),
 *     in their own progress doc (every phone paints the same); a failed save is tried again later;
 *   - «خطة اللحاق» no longer offers «كمّل مع الحلقة من النهارده»; an old 'join' / 'catch' choice stays honoured:
 *     the skipped ones are «فوّتها» (grey), only portions missed after the choice are red; no XP for skipped ones.
 *
 *   node tests/e2e/joiner.js          (pictures in .ui-climb/notes34/joiner/shots, or SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(__dirname, '..', '..', '.ui-climb', 'notes34', 'joiner', 'shots');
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
async function setTheme(p, t) {
  await p.evaluate((t) => {
    window.A.U.store.set('theme', t);
    window.A.V.applyTheme();
    window.A.V.render();
  }, t);
  await T(250);
}
/* A picture of the screen (or of one element) in light and dark. */
async function pics(p, name, sel) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const t of ['light', 'dark']) {
    await setTheme(p, t);
    const file = path.join(OUT, `${name}-${t}.png`);
    if (sel) await p.locator(sel).first().screenshot({ path: file });
    else await p.screenshot({ path: file });
  }
  await setTheme(p, 'light');
}
/* «الأوراد كلها» on Today: the classes of each member's dots, by name. */
const grid = (p) => p.evaluate(() => {
  const out = {};
  const mx = document.querySelector('.rc-mx');
  if (!mx) return null;
  const n = +getComputedStyle(mx).getPropertyValue('--n') || document.querySelectorAll('.rc-mx-h').length;
  let who = null;
  for (const el of mx.children) {
    if (el.classList.contains('rc-mx-n')) who = (el.querySelector('b') || {}).textContent || '';
    else if (el.classList.contains('rc-mx-c') && who) (out[who] = out[who] || []).push(el.className.replace('rc-mx-c', '').trim() || 'soon');
  }
  out.n = n;
  return out;
});
const raceAll = async (p) => {
  await closeAll(p);
  await p.evaluate(() => window.A.V.go('home'));
  await p.waitForSelector('.race .rc-tabs');
  await p.click('[data-act="race-tab"][data-t="all"]');
  await p.waitForSelector('.rc-mx');
  await T(200);
};

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, y, h, bookId, cid, code, yUid, hUid;
  const VP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  const join = async (mail, name) => {
    const U2 = await H.newUser(browser, env, mail, Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, VP));
    const q = U2.page;
    await q.waitForSelector('#join-name', { timeout: 20000 });
    await q.fill('#join-name', name);
    await q.click('#join-form button[type=submit]');
    await q.waitForSelector('.shell #screen .home', { timeout: 15000 });
    await q.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
    return q;
  };
  try {
    await step('Owner adds a book of 10 portions that started 4 days ago; يوسف has been in the circle all along', async () => {
      const A = await H.newUser(browser, env, 'jo-owner@test.local', VP);
      a = A.page;
      await a.fill('#cn-name', 'حلقة المنضمين');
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
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      y = await join('jo-youssef@test.local', 'يوسف');
      yUid = await y.evaluate(() => window.A.S.me);
      // the owner and يوسف were here a month before the book came; the plan began 4 days ago (today = portion 5)
      await env.fake.sql(`update public.circle_members set joined_at = now() - interval '40 days' where circle_id = $1`, [cid]);
      await a.evaluate(async (id) => {
        const { D, S, U, V } = window.A;
        const b = S.books.get(id);
        const t = U.today();
        const wirds = b.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(t, i - 4), due: U.addDays(t, i - 4) }));
        await D.set(`books/${id}`, Object.assign({}, V.clean(b), { wirds, addedAt: new Date(Date.now() - 6 * 864e5).toISOString() }));
      }, bookId);
      for (const q of [a, y]) {
        await q.reload();
        await q.waitForSelector('.shell #screen', { timeout: 20000 });
        await q.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
        await until(q, 'plan moved and join dates in', (id) => window.A.S.books.get(id).wirds[4].due === window.A.U.today() && window.A.P.joinedAt() && window.A.P.joinedAt() < new Date(Date.now() - 30 * 864e5).toISOString(), bookId, 15000);
      }
      // the owner read portions 1–4 on time; يوسف only the first
      await a.evaluate(async (id) => {
        const { D, S, G } = window.A;
        const ws = G.wirds(S.books.get(id));
        const done = {};
        ws.slice(0, 4).forEach((w) => (done[w.id] = new Date(w.due + 'T20:00:00').toISOString()));
        await D.saveProg(id, () => ({ done, seen: [[1, 16]], last: 17 }));
      }, bookId);
      await y.evaluate(async (id) => {
        const { D, S, G } = window.A;
        const w = G.wirds(S.books.get(id))[0];
        await D.saveProg(id, () => ({ done: { [w.id]: new Date(w.due + 'T20:00:00').toISOString() }, seen: [[1, 4]], last: 5 }));
      }, bookId);
      const nW = await a.evaluate((id) => window.A.S.books.get(id).wirds.length, bookId);
      assert(nW === 10, 'portions: ' + nW);
      // nobody here joined after the book came: no grey marks, no sheet
      const st = await a.evaluate((id) => window.A.G.startOf(window.A.S.books.get(id)), bookId);
      assert(st.pre === 0 && st.i === 0, 'owner start: ' + JSON.stringify(st));
    });

    await step('هدى joins today: no sheet; «من الأول على مهلي» (from slow) is saved by itself, once', async () => {
      h = await join('jo-hoda@test.local', 'هدى');
      hUid = await h.evaluate(() => window.A.S.me);
      await until(a, 'three members', () => window.A.S.members.size === 3, null, 15000);
      await until(a, 'her join date', (u) => !!window.A.P.joinedAt(u), hUid, 15000);
      // owner, 2026-12-10: nobody starts a book from its middle; the sheet that asked is gone
      await until(h, 'slow saved by itself', (id) => ((window.A.D.prog(id) || {}).from || {}).k === 'slow', bookId, 15000);
      const f = await h.evaluate((id) => window.A.D.prog(id).from, bookId);
      assert(f.at && !f.w && !f.n, 'from: ' + JSON.stringify(f));
      // the copy on the phone shows «على مهلي» before the server answers; joinAsk is marked once it did
      await until(h, 'joinAsk marked done after the save', ([c, id, u]) => !!window.A.U.store.get(`joinAsk:${c}:${id}:${u}`, ''), [cid, bookId, hUid], 10000);
      // then the welcome (owner's pick «ج»): saved already, so one button that only closes it, no «مش دلوقتي», no choice
      await h.waitForSelector('.sheet.wsheet-s .ws-go', { timeout: 10000 });
      const w = await h.$eval('.sheet.wsheet-s', (e) => ({ lead: e.querySelector('.js-lead').textContent, not: !!e.querySelector('.ws-not'), tiles: e.querySelectorAll('.js-o').length }));
      assert(/على مهلك/.test(w.lead) && !w.not && !w.tiles, 'the welcome: ' + JSON.stringify(w));
      assert(!(await h.$('.jsheet')), 'the old join sheet');
      assert((await h.evaluate(() => typeof window.A.V.joinSheet)) === 'undefined', 'V.joinSheet still there');
      await h.click('.sheet.wsheet-s .ws-go');
      await until(h, 'the welcome closed', () => !document.querySelector('.sheet.wsheet-s'));
      await until(a, 'her start reached the owner', ([id, u]) => ((window.A.D.prog(id, u) || {}).from || {}).k === 'slow', [bookId, hUid], 15000);
      // it is not written again: the same time after a few renders
      await h.evaluate(() => window.A.V.go('circle'));
      await h.evaluate(() => window.A.V.go('home'));
      await T(1800);
      const f2 = await h.evaluate((id) => window.A.D.prog(id).from, bookId);
      assert(f2.at === f.at, 'written again: ' + JSON.stringify(f2));
      return JSON.stringify(f);
    });

    await step('A failed save of that start is tried again later (joinAsk stays open until it lands)', async () => {
      const PROG_RPC = '**/rest/v1/rpc/prog_merge';
      const ctx = h.context();
      const e0 = (h.__errors || []).length;
      // as if she had just joined: no start on the server, nothing marked on this phone
      await env.fake.sql(`update public.docs set data = data - 'from', updated_at = now() where circle_id = $1 and col = 'prog' and id = $2`, [cid, bookId + '~' + hUid]);
      await ctx.route('**/rest/v1/__query', (r) => {
        let q = null;
        try {
          q = JSON.parse(r.request().postData() || 'null');
        } catch (e) {}
        return q && q.table === 'docs' && q.method === 'upsert' ? r.abort() : r.continue();
      });
      await ctx.route(PROG_RPC, (r) => r.abort());
      let tried = 0;
      try {
        await h.evaluate(([c, id, u]) => window.A.U.store.del(`joinAsk:${c}:${id}:${u}`), [cid, bookId, hUid]);
        await h.evaluate(() => window.A.P.resync());
        await until(h, 'her start gone here', (id) => !(window.A.D.prog(id) || {}).from && window.A.D.fresh(), bookId, 15000);
        await h.evaluate(() => window.A.V.go('circle'));
        await h.evaluate(() => window.A.V.go('home'));
        await T(3000);
        const st = await h.evaluate(([c, id, u]) => ({ from: (window.A.D.prog(id) || {}).from || null, key: window.A.U.store.get(`joinAsk:${c}:${id}:${u}`, '') }), [cid, bookId, hUid]);
        assert(!st.from && !st.key, 'after a failed save: ' + JSON.stringify(st));
        tried = 1;
      } finally {
        await ctx.unroute('**/rest/v1/__query');
        await ctx.unroute(PROG_RPC);
      }
      // a later render tries again
      await h.evaluate(() => window.A.V.go('circle'));
      await h.evaluate(() => window.A.V.go('home'));
      await until(h, 'saved on a later try', ([c, id, u]) => ((window.A.D.prog(id) || {}).from || {}).k === 'slow' && !!window.A.U.store.get(`joinAsk:${c}:${id}:${u}`, ''), [cid, bookId, hUid], 15000);
      if (h.__errors) h.__errors.splice(e0); // the blocked requests
      // the welcome comes once it is saved; close it for the steps after
      await h.waitForSelector('.sheet.wsheet-s .ws-go', { timeout: 10000 });
      await h.click('.sheet.wsheet-s .ws-go');
      await until(h, 'the welcome closed', () => !document.querySelector('.sheet.wsheet-s'));
      return tried ? 'failed once, saved on the next render' : '';
    });

    await step('Her early portions: on the owner\'s Today her 4 early portions are grey «قبل ما تنضم», not red; «فاتهم أوراد» names only يوسف', async () => {
      await raceAll(a);
      const g = await grid(a);
      const hd = g['هدى'] || [];
      const yo = g['يوسف'] || [];
      assert(hd.slice(0, 4).every((c) => /\bpre\b/.test(c)) && !hd.some((c) => /late/.test(c)), 'هدى: ' + hd.join(','));
      assert(yo.slice(1, 4).every((c) => /late/.test(c)), 'يوسف: ' + yo.join(','));
      // climb 52 r2: one member behind is named once, on the pill; the line is the count
      const foot = await a.textContent('.rc-missed');
      assert(/يوسف/.test(foot) && !/هدى/.test(foot), 'missed line: ' + foot);
      const key = await a.textContent('.rc-key');
      assert(/قبل ما تنضم/.test(key) && !/فوّتها/.test(key), 'key: ' + key);
      const tip = await a.$$eval('.rc-mx .rc-mx-c.pre', (x) => x[0] && x[0].title);
      assert(/قبل ما تنضم/.test(tip), 'title: ' + tip);
      // the cheer goes to يوسف only
      const to = await a.getAttribute('[data-act="cheer-missed"]', 'data-to');
      assert(to === yUid, 'cheer to: ' + to);
      // the grey mark is a shape of its own (dashed), not the red ring
      const css = await a.$eval('.rc-mx .rc-mx-c.pre', (e) => getComputedStyle(e).borderTopStyle);
      assert(css === 'dashed', 'style: ' + css);
      await pics(a, 'owner-race-all-before', '.race');
      return hd.join(',');
    });

    await step('«مين وصل فين» sheet (was the «التقدّم» table): her early dots are grey, no nudge for her, one for يوسف; quests never pick her as «behind»', async () => {
      await closeAll(a);
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'people' }), bookId);
      await a.waitForSelector('.sheet .rc-sheet');
      if (!(await a.$('.rc-sheet .rc-mx'))) await a.click('.rc-sheet [data-act="race-tab"][data-t="all"]');
      await a.waitForSelector('.rc-sheet .rc-mx');
      const g = await grid(a);
      const hd = g['هدى'] || [];
      const yo = g['يوسف'] || [];
      assert(hd.slice(0, 4).every((c) => /\bpre\b/.test(c)) && !hd.some((c) => /late/.test(c)), 'هدى: ' + hd.join(','));
      assert(yo.slice(1, 4).every((c) => /late/.test(c)), 'يوسف: ' + yo.join(','));
      const key = await a.textContent('.rc-sheet .rc-key');
      assert(/قبل ما تنضم/.test(key), 'key: ' + key);
      await pics(a, 'owner-progress-sheet', '.sheet');
      await a.click('.rc-sheet [data-act="race-tab"][data-t="now"]');
      await a.waitForSelector('.rc-sheet .rc-rows');
      const rows = await a.$$eval('.rc-sheet .rc-rows li', (ls) => ls.map((l) => { const x = l.querySelector('[data-act="poke"]'); return { n: l.querySelector('b').textContent, k: x ? x.dataset.kind : '' }; }));
      const rh = rows.find((r) => r.n === 'هدى');
      const ry = rows.find((r) => r.n === 'يوسف');
      assert(rh && rh.k !== 'poke', 'a nudge for هدى: ' + JSON.stringify(rows));
      assert(ry && ry.k === 'poke', 'no nudge for يوسف: ' + JSON.stringify(rows));
      await closeAll(a);
      const late = await a.evaluate(([id, u]) => window.A.G.behind(window.A.S.books.get(id), u).late.length, [bookId, hUid]);
      assert(late === 0, 'G.behind(هدى) late: ' + late);
    });

    await step('On her phone: Today shows portion 1 at her pace with the personal line, no «متأخر»', async () => {
      await closeAll(h);
      await h.evaluate(() => window.A.V.go('home'));
      await h.waitForSelector('.hero .hi-w');
      const w = await h.textContent('.hero .hi-w');
      assert(/الورد ١ /.test(w), 'hero: ' + w);
      assert(!(await h.$('.hero .tag.late')), 'a «متأخر» tag');
      assert(!(await h.$('.hero .cu-row')), 'a catch-up row');
      const line = await h.textContent('.hero .hi-slow');
      assert(/لو قريت (وردين|٣ أوراد) في اليوم هتلحقهم/.test(line), 'line: ' + line);
      return line.trim();
    });

    await step('Old data: a «ابدأ مع الحلقة من الورد ٥» saved before 2026-12-10 stays honoured: Today is portion 5, every phone paints the same', async () => {
      // the choice is no longer offered; a member who made it keeps it exactly (written as the old sheet wrote it)
      await h.evaluate(async (id) => {
        const { D, S, G, U } = window.A;
        const w = G.wirds(S.books.get(id))[4];
        await D.saveProg(id, { from: { k: 'join', w: w.id, n: w.n, at: U.nowIso() } });
      }, bookId);
      await until(h, 'stored', (id) => ((window.A.D.prog(id) || {}).from || {}).k === 'join', bookId);
      const f = await h.evaluate((id) => window.A.D.prog(id).from, bookId);
      assert(f.w === 'w5' && f.n === 5 && f.at, 'from: ' + JSON.stringify(f));
      await until(h, 'portion 5 on Today', () => /الورد ٥ /.test((document.querySelector('.hero .hi-w') || {}).textContent || ''));
      assert(!(await h.$('.hero .hi-slow')), 'the personal line stays after starting with the circle');
      await pics(h, 'hoda-today', null);
      // the owner's phone gets her choice: the same 4 grey marks, still no red
      await until(a, 'her choice reached the owner', ([id, u]) => ((window.A.D.prog(id, u) || {}).from || {}).k === 'join', [bookId, hUid]);
      await raceAll(a);
      const g = await grid(a);
      assert((g['هدى'] || []).slice(0, 4).every((c) => /\bpre\b/.test(c)), 'هدى after: ' + (g['هدى'] || []).join(','));
      const cur = await a.evaluate(([id, u]) => window.A.G.myCurrent(window.A.S.books.get(id), u).n, [bookId, hUid]);
      assert(cur === 5, 'her current portion on the owner\'s phone: ' + cur);
    });

    await step('Her plan calendar and list: the early portions are «قبل ما تنضم», grey and dashed', async () => {
      await closeAll(h);
      await h.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await h.waitForSelector('.wcal');
      const pre = await h.$$eval('.wcal .wc-c.pre:not(.cont)', (x) => x.map((e) => e.dataset.w));
      assert(pre.join() === 'w1,w2,w3,w4', 'grey tiles: ' + pre.join());
      assert(!(await h.$('.wcal .wc-c.late')), 'a red tile');
      const key = await h.textContent('.wc-key');
      assert(/قبل ما تنضم/.test(key), 'key: ' + key);
      await pics(h, 'hoda-plan-calendar', '.wcal');
      // (the list view is gone, owner 2026-12-08: the calendar's grey tiles and its key say it)
    });

    await step('يوسف, 3 portions behind: «خطة اللحاق» has no «كمّل مع الحلقة» any more; an old «catch» choice still makes the 3 «فوّتها» (grey), no XP for them', async () => {
      await closeAll(y);
      await y.evaluate(() => window.A.V.go('home'));
      // round 35: the behind row is one row on the card; «كمّل مع الحلقة من النهارده» is in its sheet
      await y.waitForSelector('.hero .cu-row');
      await pics(y, 'youssef-behind-row', '.hero');
      const xp0 = await a.evaluate((u) => window.A.G.of(u).xp, yUid);
      await y.click('.hero .cu-row');
      await y.waitForSelector('.sheet .cu .cu-btns');
      const t = (await y.textContent('.sheet .cu')).replace(/\s+/g, ' ');
      // owner, 2026-12-10: nobody jumps to the circle's portion; the rest of the plan stays
      assert(!(await y.$('.sheet .cu .cu-with')) && !/كمّل مع الحلقة/.test(t), '«كمّل مع الحلقة» in «خطة اللحاق»: ' + t);
      // the speeds («~١٠ صفحات في اليوم»; ui-text took off their «اختار السرعة اللي تريحك:» heading, today-23)
      assert(/صفحات في اليوم/.test(t) && (await y.$('.sheet .cu .cu-step [data-act="read"]')) && (await y.$('.sheet .cu .cu-btns .btn.big[data-act="read"]')) && (await y.$('.sheet .cu .cu-mark')), 'the rest of «خطة اللحاق»: ' + t);
      await pics(y, 'youssef-catchup-sheet', '.sheet');
      await closeAll(y);
      // an old choice («كمّل مع الحلقة», saved before 2026-12-10) stays honoured exactly
      await y.evaluate(async (id) => {
        const { D, S, G, U } = window.A;
        const w = G.wirds(S.books.get(id))[4];
        await D.saveProg(id, { from: { k: 'catch', w: w.id, n: w.n, at: U.nowIso() } });
      }, bookId);
      await until(y, 'stored', (id) => ((window.A.D.prog(id) || {}).from || {}).k === 'catch', bookId);
      // round 59 (owner, 2026-12-10): the card names the portion holding his place when it is before portion 5 (the
      // circle's, now his current one), the portion of the page its button opens; «الورد ٥» once he is there
      await until(y, 'no longer behind', (id) => {
        const { G, S } = window.A;
        const b = S.books.get(id);
        const btn = document.querySelector('.hero .btn.cta[data-act="read"]');
        const p = btn ? +btn.dataset.p : 0;
        const w = G.wirds(b).find((x) => p >= x.from && p <= x.to);
        const cur = G.myCurrent(b);
        const want = w && cur && w.from < cur.from ? w : cur;
        const t = (document.querySelector('.hero .hi-w') || {}).textContent || '';
        return cur && cur.n === 5 && !document.querySelector('.hero .cu-row') && !document.querySelector('.hero .tag.late') && !!want && t.includes(`الورد ${String(want.n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d])} `);
      }, bookId);
      assert(!(await y.$('.hero .cu-row')), 'the behind row is still there');
      await until(a, 'his choice reached the owner', ([id, u]) => ((window.A.D.prog(id, u) || {}).from || {}).k === 'catch', [bookId, yUid]);
      await raceAll(a);
      const g = await grid(a);
      const yo = g['يوسف'] || [];
      assert(/\bd\b/.test(yo[0]) && yo.slice(1, 4).every((c) => /\bskip\b/.test(c)) && !yo.some((c) => /late/.test(c)), 'يوسف: ' + yo.join(','));
      const key = await a.textContent('.rc-key');
      assert(/فوّتها/.test(key) && /قبل ما تنضم/.test(key), 'key: ' + key);
      assert(!(await a.$('.rc-missed')), '«فاتهم أوراد» still shows');
      await pics(a, 'owner-race-all-after', '.race');
      const xp1 = await a.evaluate((u) => window.A.G.of(u).xp, yUid);
      assert(xp1 === xp0, `XP for skipped portions: ${xp0} → ${xp1}`);
      const done = await y.evaluate((id) => Object.keys(window.A.D.prog(id).done || {}).length, bookId);
      assert(done === 1, 'portions marked done: ' + done);
      return yo.join(',');
    });

    await step('Red stays for portions missed after the choice: chosen 2 days ago from portion 3, portions 3–4 are «فاته», 2 is «فوّتها»', async () => {
      await y.evaluate(async (id) => {
        const { D, U } = window.A;
        await D.saveProg(id, { from: { k: 'catch', w: 'w3', n: 3, at: new Date(U.addDays(U.today(), -2) + 'T09:00:00').toISOString() } });
      }, bookId);
      await until(a, 'moved back', ([id, u]) => (window.A.D.prog(id, u).from || {}).w === 'w3', [bookId, yUid]);
      await raceAll(a);
      const yo = (await grid(a))['يوسف'] || [];
      assert(/\bskip\b/.test(yo[1]) && /late/.test(yo[2]) && /late/.test(yo[3]), 'يوسف: ' + yo.join(','));
      const foot = await a.textContent('.rc-missed');
      assert(/وردين فايتين/.test(foot) && /شجّع يوسف/.test(foot) && (foot.match(/يوسف/g) || []).length === 1, 'missed: ' + foot);
      const bh = await y.evaluate((id) => window.A.G.behind(window.A.S.books.get(id)).late.map((w) => w.n).join(), bookId);
      assert(bh === '3,4', 'his late portions: ' + bh);
      // late again: «خطة اللحاق» still never offers «كمّل مع الحلقة»
      await closeAll(y);
      await y.evaluate(() => window.A.V.go('home'));
      await y.waitForSelector('.hero .cu-row');
      await y.click('.hero .cu-row');
      await y.waitForSelector('.sheet .cu');
      assert(!(await y.$('.sheet .cu .cu-with')), '«كمّل مع الحلقة» offered');
      await closeAll(y);
    });

    await step('«ابدأ من الأول على مهلي»: her early portions stay grey on every phone, Today goes back to portion 1 with the personal line', async () => {
      await h.evaluate(async (id) => window.A.D.saveProg(id, { from: { k: 'slow', at: new Date().toISOString() } }), bookId);
      await closeAll(h);
      await h.evaluate(() => window.A.V.go('home'));
      await until(h, 'portion 1', () => /الورد ١ /.test((document.querySelector('.hero .hi-w') || {}).textContent || ''));
      const line = await h.textContent('.hero .hi-slow');
      assert(/في اليوم هتلحقهم/.test(line), 'line: ' + line);
      // her reading quest is «خلّص الورد ١», not «الحق الورد ١» (it was due before she joined)
      await h.evaluate(() => window.A.Q._reset());
      const q = await h.evaluate(() => window.A.Q.state().list[0]);
      assert(q.k === 'wird' && q.w === 'w1', 'reading quest: ' + JSON.stringify(q));
      await until(a, 'reached the owner', ([id, u]) => ((window.A.D.prog(id, u) || {}).from || {}).k === 'slow', [bookId, hUid]);
      await raceAll(a);
      const hd = (await grid(a))['هدى'] || [];
      assert(hd.slice(0, 4).every((c) => /\bpre\b/.test(c)), 'هدى: ' + hd.join(','));
      await pics(h, 'hoda-today-slow', '.hero');
    });

    await step('«على مهلي» on the circle\'s portion (5) sheet: no «النهارده», a plain read button, «خلّصته» stays; her own portion\'s sheet unchanged (walks 60, C5)', async () => {
      const sheet = async (wid) => {
        await closeAll(h);
        await h.evaluate(([b, w]) => window.A.V.actions.wird({ dataset: { b, w } }), [bookId, wid]);
        await h.waitForSelector('.sheet-wrap .ws-read', { timeout: 6000 });
        await T(500);
        return h.evaluate(() => {
          const s = document.querySelector('.sheet-wrap .sheet');
          const rd = s.querySelector('.ws-read');
          return { day: (s.querySelector('.ws-day') || {}).textContent || '', ghost: rd.classList.contains('ghost'), bg: getComputedStyle(rd).backgroundColor, mark: !!s.querySelector('[data-act="mark-wird"]') };
        });
      };
      const w5 = await sheet('w5');
      await pics(h, 'hoda-sheet-w5', '.sheet-wrap .sheet');
      const w1 = await sheet('w1');
      await closeAll(h);
      assert(!/النهارده/.test(w5.day) && w5.ghost && w5.mark, 'portion 5: ' + JSON.stringify(w5));
      assert(!w1.ghost && w1.mark && w1.bg !== w5.bg, 'portion 1 (hers): ' + JSON.stringify(w1));
      return `5: «${w5.day}» plain • 1: «${w1.day}»`;
    });

    await step('Three languages: the grey marks and her pace line in English and فصحى', async () => {
      const out = [];
      for (const lang of ['en', 'ar']) {
        await h.evaluate((l) => window.A.L.set(l), lang);
        await closeAll(h);
        await h.evaluate(() => window.A.V.render());
        await h.waitForSelector('.hero .hi-slow');
        const t = (await h.textContent('.hero .hi-slow')).replace(/\s+/g, ' ');
        out.push(t.trim());
        if (lang === 'en') assert(/portions a day/.test(t), 'en: ' + t);
        else assert(/في اليوم فستلحق بهم/.test(t), 'ar: ' + t);
        if (lang === 'en') await pics(h, 'hoda-today-en', '.hero');
        const pre = await h.evaluate(() => window.A.G.preText('pre') + ' / ' + window.A.G.preText('skip'));
        out.push(pre);
        assert(lang === 'en' ? /Before joining/.test(pre) : /قبل الانضمام/.test(pre), lang + ' grey mark: ' + pre);
      }
      await h.evaluate(() => window.A.L.set('eg'));
      return out.join(' | ');
    });

    await step('No errors in the console', async () => {
      const errs = [...(a.__errors || []), ...(y.__errors || []), ...(h.__errors || [])].filter((e) => !/favicon|fonts|404/.test(e));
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
