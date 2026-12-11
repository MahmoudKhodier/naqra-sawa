#!/usr/bin/env node
/*
 * My own pace (notes63 B4):
 *   - «أنا في إجازة» (B4-1): set from Settings › القراية (and «أنا»), at most 14 days and 14 in any 30; a 🌴 on my face
 *     in the members list and «مين وصل فين» on a friend's phone, «في إجازة لحد …» in my menu, no «تذكير» to me (the
 *     app hides it, the server refuses it), my streak waits over it, portions due on those days are never late for
 *     me, my daily reminders skip those days, «رجعت خلاص» with «رجّعها»;
 *   - «محدش يفكّرني» (B4-2): `noNudge`, «مش عايز تذكير دلوقتي» on a friend's phone, the server refuses, cheers go;
 *     the one-a-day limit (B4-4) through the app and a raw write;
 *
 *   - «كمّل على مهلي» (B4-3) in «خطة اللحاق»: from = slow, nothing late, ✓ and XP kept, the owner's card follows, «رجّعها»;
 *
 *   node tests/e2e/away.js          (pictures with SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : '';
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
async function shot(p, name, sel) {
  if (!OUT) return;
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, name + '.png');
  if (sel) await p.locator(sel).first().screenshot({ path: file });
  else await p.screenshot({ path: file });
}
// a toast saying this shows (now or next: toasts come one at a time, a badge's may be first)
const toastSays = (p, re) =>
  p.waitForFunction((src) => [...document.querySelectorAll('.toast')].some((e) => new RegExp(src).test(e.textContent)), re.source, { timeout: 9000, polling: 100 }).then(() => true, () => false);

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, y, bookId, cid, code, yUid;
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
  const day = (p, n) => p.evaluate((n) => window.A.U.addDays(window.A.U.today(), n), n);
  try {
    await step('Owner منى adds a book of 10 portions that started 4 days ago; يوسف read only the first', async () => {
      const A = await H.newUser(browser, env, 'aw-owner@test.local', VP);
      a = A.page;
      await a.fill('#cn-name', 'حلقة على مهلي');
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
      y = await join('aw-youssef@test.local', 'يوسف');
      yUid = await y.evaluate(() => window.A.S.me);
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
        await until(q, 'plan moved and join dates in', (id) => window.A.S.books.get(id).wirds[4].due === window.A.U.today() && window.A.P.joinedAt(), bookId, 15000);
      }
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
      await until(a, 'يوسف late on 3 portions (owner\'s phone)', ([id, u]) => window.A.G.behind(window.A.S.books.get(id), u).late.length === 3, [bookId, yUid], 15000);
    });

    await step('B4-1 Before the break: the owner can remind يوسف (sheet and menu), no 🌴 anywhere', async () => {
      await a.evaluate(() => window.A.V.go('circle', { seg: 'members' }));
      await a.waitForSelector('.members li');
      assert(!(await a.$('.members .away-b')), 'a 🌴 before any break');
      await a.evaluate((id) => window.A.V.raceSheet(id), bookId);
      await a.waitForSelector('.rc-sheet .rc-row');
      const nudge = await a.$(`.rc-sheet .rc-poke.nudge[data-to="${yUid}"]`);
      assert(nudge, 'no «تذكير» for يوسف in «مين وصل فين»');
      await closeAll(a);
    });

    await step('B4-1 Settings › القراية: «أنا في إجازة»; 20 days are refused, so is a 14-in-30 overrun; 5 days from today are saved', async () => {
      await y.evaluate(() => window.A.V.go('settings', { g: 'reading' }));
      await y.waitForSelector('#set-away-row');
      const row = (await y.textContent('#set-away-row')).replace(/\s+/g, ' ');
      assert(/أنا في إجازة/.test(row) && /مش في إجازة/.test(row), 'row: ' + row);
      await shot(y, 'settings-reading');
      await y.click('#set-away-row [data-act="away-open"]');
      await y.waitForSelector('.aw-sheet #aw-from');
      // too long
      await y.fill('#aw-to', await day(y, 19));
      await y.click('.aw-sheet .foot .btn');
      await until(y, 'the 14-day error', () => !document.querySelector('.aw-err').hidden && /١٤|14/.test(document.querySelector('.aw-err').textContent));
      // 14 in any 30: 10 days of break a week ago, 7 more now
      await y.evaluate(async () => {
        const { D, U } = window.A;
        await D.updateMe(() => ({ awayLog: [{ from: U.addDays(U.today(), -12), to: U.addDays(U.today(), -3) }] }));
      });
      await y.fill('#aw-to', await day(y, 6));
      await y.click('.aw-sheet .foot .btn');
      await until(y, 'the 14-in-30 error', () => /أي ٣٠ يوم/.test(document.querySelector('.aw-err').textContent));
      await y.evaluate(async () => window.A.D.updateMe(() => ({ awayLog: undefined })));
      // five days, travelling
      await y.fill('#aw-to', await day(y, 4));
      await y.click('.aw-sheet [data-why="travel"]');
      await shot(y, 'B4-1-sheet', '.sheet-wrap .sheet');
      await y.click('.aw-sheet .foot .btn');
      await until(y, 'saved', () => !!(window.A.S.members.get(window.A.S.me).away || {}).from, null, 10000);
      const aw = await y.evaluate(() => window.A.S.members.get(window.A.S.me).away);
      const t = await day(y, 0);
      assert(aw.from === t && aw.to === (await day(y, 4)) && aw.why === 'travel' && aw.at, 'away: ' + JSON.stringify(aw));
      assert(await toastSays(y, /إجازة سعيدة/), 'no «إجازة سعيدة» toast');
      await until(y, 'the row says until when', () => /لحد/.test(document.querySelector('#set-away-row').textContent));
      await shot(y, 'settings-reading-after');
      return JSON.stringify(aw);
    });

    await step('B4-1 «أنا»: my break as one edged row (opens the same sheet)', async () => {
      await y.evaluate(() => window.A.V.go('me'));
      await y.waitForSelector('.away-row.on');
      const t = (await y.textContent('.away-row')).replace(/\s+/g, ' ');
      assert(/أنا في إجازة/.test(t) && /لحد/.test(t), 'row: ' + t);
      await y.click('.away-row');
      await y.waitForSelector('.aw-sheet .aw-now');
      assert(/رجعت خلاص/.test(await y.textContent('.aw-sheet .foot .btn')), 'no «رجعت خلاص»');
      await closeAll(y);
    });

    await step('B4-1 A friend\'s phone: 🌴 on يوسف in the members list and «مين وصل فين», «في إجازة لحد …» in his menu, no «تذكير»', async () => {
      await until(a, 'his break reached the owner', (u) => !!window.A.G.awayNow(u), yUid, 15000);
      await a.evaluate(() => window.A.V.go('circle', { seg: 'members' }));
      await a.waitForSelector('.members .away-b');
      const tag = await a.$eval('.members .away-b', (e) => ({ t: e.getAttribute('aria-label'), li: e.closest('button').dataset.uid }));
      assert(tag.li === yUid && /في إجازة لحد/.test(tag.t), 'tag: ' + JSON.stringify(tag));
      await shot(a, 'members');
      await a.evaluate((u) => window.A.V.memberMenu(u), yUid); // what a tap on his row does
      await a.waitForSelector('.menu .away-l');
      assert(/في إجازة لحد/.test(await a.textContent('.menu .away-l')), 'menu line');
      await shot(a, 'member-menu', '.sheet-wrap .sheet');
      await closeAll(a);
      // Today's race card and the book's «مين وصل فين»
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.race .rc-row');
      assert(await a.$('.race .rc-av-s .away-b'), 'no 🌴 on Today\'s race card');
      await shot(a, 'race', '.race');
      await a.evaluate((id) => window.A.V.raceSheet(id), bookId);
      await a.waitForSelector('.rc-sheet .rc-row');
      assert(await a.$('.rc-sheet .rc-av-s .away-b'), 'no 🌴 in «مين وصل فين»');
      assert(!(await a.$(`.rc-sheet .rc-poke.nudge[data-to="${yUid}"]`)), '«تذكير» still offered');
      assert(await a.$(`.rc-sheet .rc-poke.cheer[data-to="${yUid}"]`), 'no cheer in its place');
      await shot(a, 'race-sheet', '.sheet-wrap .sheet');
      // his row's menu: no «ابعت تذكير بالورد»
      await a.click(`.rc-sheet .rc-row[data-uid="${yUid}"]`);
      await a.waitForSelector('.menu .mi');
      const items = await a.$$eval('.menu .mi', (es) => es.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      assert(!items.some((t) => /تذكير بالورد/.test(t)) && items.some((t) => /في إجازة لحد/.test(t)), 'menu: ' + items.join(' | '));
      await closeAll(a);
    });

    await step('B4-1 The server refuses a reminder to someone on a break (V.poke says why; a raw write is refused); a cheer goes', async () => {
      const r = await a.evaluate(([u, b]) => window.A.V.poke(u, 'poke', { b }), [yUid, bookId]);
      assert(r === false && (await toastSays(a, /في إجازة/)), 'V.poke: ' + r);
      const raw = await a.evaluate(async ([u, b]) => {
        const { D, S, U } = window.A;
        try {
          await D.set('pokes/rawnudge', { to: u, from: S.me, kind: 'poke', at: U.nowIso(), b, wid: '' });
          return 'saved';
        } catch (e) {
          return e.code + ': ' + e.message;
        }
      }, [yUid, bookId]);
      assert(/^refused: nudge refused/.test(raw), 'raw write: ' + raw);
      const n = (await env.fake.sql(`select count(*)::int n from public.docs where circle_id = $1 and col = 'pokes' and data ->> 'kind' = 'poke'`, [cid]))[0].n;
      assert(n === 0, 'reminders stored: ' + n);
      const c = await a.evaluate(([u, b]) => window.A.V.poke(u, 'cheer', { b }), [yUid, bookId]);
      assert(c === true, 'cheer: ' + c);
      return raw;
    });

    await step('B4-1 His streak waits over the break, portions due on it are never late for him, and his reminders skip it', async () => {
      // a break from 3 days ago (as if set then): he read 5 and 4 days ago, nothing since
      await y.evaluate(async () => {
        const { D, U } = window.A;
        const t = U.today();
        await D.updateMe((m) => ({ away: Object.assign({}, m.away, { from: U.addDays(t, -3) }), days: { [U.addDays(t, -5)]: 6, [U.addDays(t, -4)]: 5 } }));
      });
      await until(a, 'break and days reached the owner', (u) => (window.A.S.members.get(u).away || {}).from < window.A.U.today() && Object.keys(window.A.S.members.get(u).days || {}).length >= 2, yUid, 15000);
      const s1 = await a.evaluate((u) => window.A.G.streakView(u).n, yUid);
      const late = await a.evaluate(([id, u]) => window.A.G.behind(window.A.S.books.get(id), u).late.length, [bookId, yUid]);
      const st = await a.evaluate(([id, u]) => window.A.G.wirds(window.A.S.books.get(id)).slice(0, 5).map((w) => window.A.G.wirdStatus(window.A.S.books.get(id), w, u)), [bookId, yUid]);
      assert(s1 === 2, 'streak with the break: ' + s1);
      assert(late === 0 && !st.includes('late'), 'late: ' + late + ' ' + st.join(','));
      // reminders on his phone: none on a break day
      const sched = await y.evaluate(async () => {
        const { P, U } = window.A;
        const calls = [];
        const LN = { requestPermissions: async () => ({ display: 'granted' }), cancel: async () => {}, schedule: async (o) => calls.push(o) };
        const nat = P.native, pl = P.plugin;
        P.native = true;
        P.plugin = (n) => (n === 'LocalNotifications' ? LN : pl(n));
        U.store.set('remind', { on: true, hour: 23 });
        window.A.Remind.reschedule();
        await new Promise((r) => setTimeout(r, 500));
        P.native = nat;
        P.plugin = pl;
        U.store.set('remind', { on: false, hour: 23 });
        const days = (calls.pop() || { notifications: [] }).notifications.map((n) => n.schedule.at && U.dkey(new Date(n.schedule.at)));
        return { days, t: U.today(), end: U.addDays(U.today(), 4) };
      });
      assert(sched.days.length && sched.days.every((d) => d > sched.end), 'reminders on break days: ' + sched.days.slice(0, 6).join(','));
      // without the break (an older app's view) the streak would have broken and the portions be late
      await env.fake.sql(`update public.profiles set data = data - 'away' where user_id = $1`, [yUid]);
      await a.evaluate(() => window.A.P.resync());
      await until(a, 'break gone on the owner', (u) => !window.A.S.members.get(u).away, yUid, 15000);
      const s0 = await a.evaluate((u) => window.A.G.streakView(u).n, yUid);
      const late0 = await a.evaluate(([id, u]) => window.A.G.behind(window.A.S.books.get(id), u).late.length, [bookId, yUid]);
      assert(s0 === 0 && late0 === 3, 'without the break: streak ' + s0 + ', late ' + late0);
      return `streak ${s1} (0 without), late 0 (3 without), first reminder ${sched.days[0]}`;
    });

    await step('B4-1 «رجعت خلاص» ends it yesterday (its past days stay a break); «رجّعها» puts it back', async () => {
      await y.evaluate(async () => {
        const { D, U } = window.A;
        const t = U.today();
        await D.updateMe(() => ({ away: { from: U.addDays(t, -3), to: U.addDays(t, 4), why: 'travel', at: U.nowIso() } }));
      });
      await until(y, 'break on', () => !!window.A.G.awayNow());
      await y.evaluate(() => window.A.V.awaySheet());
      await y.waitForSelector('.aw-sheet [data-act="away-end"]');
      await shot(y, 'B4-1-sheet-on', '.sheet-wrap .sheet');
      await y.click('.aw-sheet [data-act="away-end"]');
      await until(y, 'ended yesterday', () => (window.A.S.members.get(window.A.S.me).away || {}).to === window.A.U.addDays(window.A.U.today(), -1));
      assert(!(await y.evaluate(() => window.A.G.awayNow())), 'still away');
      assert(await y.evaluate(() => window.A.G.awayOn(window.A.S.me, window.A.U.addDays(window.A.U.today(), -2))), 'its past days went');
      await y.waitForSelector('.toast [data-act="away-undo"]');
      await y.click('.toast [data-act="away-undo"]');
      await until(y, 'back on', () => !!window.A.G.awayNow());
      // a break that hasn't started is taken away whole
      await y.evaluate(async () => {
        const { D, U } = window.A;
        await D.updateMe(() => ({ away: { from: U.addDays(U.today(), 2), to: U.addDays(U.today(), 5), at: U.nowIso() } }));
      });
      await y.evaluate(() => window.A.V.awaySheet());
      await y.waitForSelector('.aw-sheet [data-act="away-end"]');
      assert(/الغي الإجازة/.test(await y.textContent('.aw-sheet [data-act="away-end"]')), 'cancel label');
      await y.click('.aw-sheet [data-act="away-end"]');
      await until(y, 'gone', () => !window.A.S.members.get(window.A.S.me).away);
      // back on for the steps after: from today for 5 days
      await y.evaluate(async () => {
        const { D, U } = window.A;
        await D.updateMe(() => ({ away: { from: U.today(), to: U.addDays(U.today(), 4), why: 'travel', at: U.nowIso() } }));
      });
      await until(a, 'on again (owner)', (u) => !!window.A.G.awayNow(u), yUid, 15000);
    });

    await step('B4-1 English and فصحى: the row and the menu line', async () => {
      const out = [];
      for (const l of ['en', 'ar']) {
        await a.evaluate((l) => window.A.L.set(l), l);
        out.push(await a.evaluate((u) => window.A.V.nudgeOffText(u), yUid));
        await y.evaluate((l) => window.A.L.set(l), l);
        await y.evaluate(() => window.A.V.go('settings', { g: 'reading' }));
        await y.waitForSelector('#set-away-row');
        out.push((await y.textContent('#set-away-row')).replace(/\s+/g, ' ').trim());
      }
      for (const q of [a, y]) await q.evaluate(() => window.A.L.set('eg'));
      assert(/On a break until/.test(out[0]) && /break/.test(out[1]) && /في إجازة حتى/.test(out[2]) && /حتى/.test(out[3]), out.join(' | '));
      return out.join(' | ');
    });

    await step('B4-2 «محدش يفكّرني»: a switch under the break; others see «مش عايز تذكير دلوقتي», no «تذكير», the server refuses; cheers go', async () => {
      // the break ends first (its 🌴 would hide «تذكير» on its own)
      await y.evaluate(async () => window.A.D.updateMe(() => ({ away: undefined })));
      await until(a, 'break gone (owner)', (u) => !window.A.G.awayNow(u), yUid, 15000);
      await y.evaluate(() => window.A.V.go('settings', { g: 'reading' }));
      await y.waitForSelector('#set-nonudge');
      const row = (await y.$eval('#set-nonudge', (e) => e.closest('.set-row').textContent)).replace(/\s+/g, ' ');
      assert(/محدش يفكّرني/.test(row) && /التشجيع يفضل يوصل/.test(row), 'row: ' + row);
      assert(!(await y.$eval('#set-nonudge', (e) => e.checked)), 'on by default');
      await y.$eval('#set-nonudge', (e) => e.click()); // (a celebration sheet may cover the page)
      await until(y, 'saved', () => window.A.S.members.get(window.A.S.me).noNudge === 1, null, 10000);
      await shot(y, 'B4-2-settings');
      await until(a, 'noNudge reached the owner', (u) => window.A.V.nudgeOff(u) === 'off', yUid, 15000);
      await a.evaluate((u) => window.A.V.memberMenu(u), yUid);
      await a.waitForSelector('.menu .away-l');
      assert(/مش عايز تذكير دلوقتي/.test(await a.textContent('.menu .away-l')), 'menu line');
      await shot(a, 'B4-2-menu', '.sheet-wrap .sheet');
      await closeAll(a);
      await a.evaluate((id) => window.A.V.raceSheet(id), bookId);
      await a.waitForSelector('.rc-sheet .rc-row');
      assert(!(await a.$(`.rc-sheet .rc-poke.nudge[data-to="${yUid}"]`)) && (await a.$(`.rc-sheet .rc-poke.cheer[data-to="${yUid}"]`)), '«تذكير» still offered');
      assert(!(await a.$('.rc-sheet .away-b')), 'a 🌴 with no break');
      await closeAll(a);
      const r = await a.evaluate(([u, b]) => window.A.V.poke(u, 'poke', { b }), [yUid, bookId]);
      assert(r === false && (await toastSays(a, /مش عايز تذكير دلوقتي/)), 'V.poke: ' + r);
      const raw = await a.evaluate(async ([u, b]) => {
        const { D, S, U } = window.A;
        try {
          await D.set('pokes/rawnudge2', { to: u, from: S.me, kind: 'poke', at: U.nowIso(), b, wid: '' });
          return 'saved';
        } catch (e) {
          return e.code + ': ' + e.message;
        }
      }, [yUid, bookId]);
      assert(/^refused: nudge refused: reminders are off/.test(raw), 'raw: ' + raw);
      // a congratulation still goes (no book: the owner cheered him about this one already today, V.poke's own check)
      assert((await a.evaluate((u) => window.A.V.poke(u, 'cheer', { why: 'done', quiet: true }), yUid)) === true, 'congratulation refused');
      return raw;
    });

    await step('B4-2 Switched back on: one reminder goes; a second the same day is refused by the app and by the server (B4-4)', async () => {
      await y.$eval('#set-nonudge', (e) => e.click()); // (a celebration sheet may cover the page)
      await until(y, 'off', () => !('noNudge' in window.A.S.members.get(window.A.S.me)), null, 10000);
      await until(a, 'reached the owner', (u) => !window.A.V.nudgeOff(u), yUid, 15000);
      const r1 = await a.evaluate(([u, b]) => window.A.V.poke(u, 'poke', { b }), [yUid, bookId]);
      assert(r1 === true, 'first reminder: ' + r1);
      await until(a, 'stored here', (u) => [...window.A.S.pokes.values()].some((p) => p.to === u && p.kind === 'poke'), yUid);
      const r2 = await a.evaluate(([u, b]) => window.A.V.poke(u, 'poke', { b }), [yUid, bookId]);
      assert(r2 === false && (await toastSays(a, /اتبعت النهارده خلاص/)), 'second: ' + r2);
      const raw = await a.evaluate(async ([u, b]) => {
        const { D, S, U } = window.A;
        try {
          await D.set('pokes/rawnudge3', { to: u, from: S.me, kind: 'poke', at: U.nowIso(), b, wid: '' });
          return 'saved';
        } catch (e) {
          return e.code + ': ' + e.message;
        }
      }, [yUid, bookId]);
      assert(/^refused: nudge limit/.test(raw), 'raw second: ' + raw);
      const n = (await env.fake.sql(`select count(*)::int n from public.docs where circle_id = $1 and col = 'pokes' and data ->> 'kind' = 'poke'`, [cid]))[0].n;
      assert(n === 1, 'reminders stored: ' + n);
      return raw;
    });

    await step('B4-3 «خطة اللحاق» has «كمّل على مهلي» for يوسف, who fell behind (he finished portion 2 late today)', async () => {
      await y.evaluate(async (id) => {
        const { D, S, G, U } = window.A;
        const w = G.wirds(S.books.get(id))[1];
        await D.saveProg(id, (c) => ({ done: Object.assign({}, c.done, { [w.id]: U.nowIso() }), seen: [[1, 8]], last: 9 }));
      }, bookId);
      await until(y, 'late on 2 now', (id) => window.A.G.behind(window.A.S.books.get(id)).late.length === 2, bookId, 10000);
      await closeAll(y);
      await y.evaluate(() => window.A.V.go('home'));
      await y.waitForSelector('.hero .cu-row');
      await y.click('.hero .cu-row');
      await y.waitForSelector('.cu .cu-slow');
      const t = (await y.textContent('.cu .cu-slow')).replace(/\s+/g, ' ');
      assert(/هتكمّل من مكانك على راحتك، ومش هيتحسب عليك ورد متأخر/.test(t) && /كمّل على مهلي/.test(t), 'row: ' + t);
      await shot(y, 'B4-3-sheet', '.sheet-wrap .sheet');
    });

    await step('B4-3 A tap saves from = slow: nothing late, finished portions keep ✓ and points; the owner\'s race card follows; «رجّعها» undoes', async () => {
      const before = await y.evaluate((id) => {
        const { S, G } = window.A;
        const b = S.books.get(id);
        return { xp: G.of(S.me).xp, st: G.wirds(b).slice(0, 5).map((w) => G.wirdStatus(b, w)) };
      }, bookId);
      assert(before.st.join(',') === 'done,late-done,late,late,now', 'before: ' + before.st.join(','));
      await y.click('.cu .cu-slow [data-act="cu-slow"]');
      await until(y, 'saved', (id) => ((window.A.D.prog(id) || {}).from || {}).k === 'slow', bookId, 10000);
      const f = await y.evaluate((id) => window.A.D.prog(id).from, bookId);
      assert(f.at && !f.w && !f.n, 'from: ' + JSON.stringify(f));
      const after = await y.evaluate((id) => {
        const { S, G } = window.A;
        const b = S.books.get(id);
        return { xp: G.of(S.me).xp, st: G.wirds(b).slice(0, 5).map((w) => G.wirdStatus(b, w)), late: G.behind(b).late.length };
      }, bookId);
      assert(after.st.join(',') === 'done,done,soon,soon,now' && after.late === 0, 'after: ' + JSON.stringify(after));
      assert(after.xp === before.xp, `XP ${before.xp} → ${after.xp}`);
      await until(y, 'the catch-up row gone', () => !document.querySelector('.hero .cu-row'));
      await shot(y, 'B4-3-today');
      // the owner's phone: «الأوراد كلها» has no red ring for him, «فاتهم أوراد» doesn't name him
      await until(a, 'his start reached the owner', ([id, u]) => ((window.A.D.prog(id, u) || {}).from || {}).k === 'slow', [bookId, yUid], 15000);
      const own = await a.evaluate(([id, u]) => window.A.G.wirds(window.A.S.books.get(id)).slice(0, 5).map((w) => window.A.G.wirdStatus(window.A.S.books.get(id), w, u)).join(','), [bookId, yUid]);
      assert(own === 'done,done,soon,soon,now', 'owner sees: ' + own);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.race .rc-tabs');
      await a.click('[data-act="race-tab"][data-t="all"]');
      await a.waitForSelector('.rc-mx');
      await T(300);
      await shot(a, 'B4-3-race-all', '.race');
      await a.click('[data-act="race-tab"][data-t="now"]');
      // undo
      await y.waitForSelector('.toast [data-act="cu-slow-undo"]');
      await y.click('.toast [data-act="cu-slow-undo"]');
      await until(y, 'undone', (id) => !(window.A.D.prog(id) || {}).from, bookId, 10000);
      const back = await y.evaluate((id) => window.A.G.behind(window.A.S.books.get(id)).late.length, bookId);
      assert(back === 2, 'late after undo: ' + back);
      return `${before.st.join(',')} → ${after.st.join(',')}, XP ${after.xp}`;
    });

    await step('B4-3 Already «على مهلي»: the sheet has no row (and a late joiner never sees it: never late)', async () => {
      await y.evaluate(async (id) => window.A.D.saveProg(id, { from: { k: 'slow', at: window.A.U.nowIso() } }), bookId);
      const row = await y.evaluate((id) => window.A.V.slowRow(window.A.S.books.get(id)), bookId);
      assert(row === '', 'row: ' + row);
    });

    await step('No errors in the console', async () => {
      const errs = [...(a.__errors || []), ...(y.__errors || [])].filter((e) => !/favicon|fonts|404|nudge refused|42501|403/.test(e));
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
