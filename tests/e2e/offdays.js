/* Days off («يوم إجازة»): a date and a day every week, set by the owner; the portions after it move, the plan
 * calendar shows 🌴, the news and the member's «الجديد ليك» say so; on a day off «اليوم» says so, the streak
 * waits, goals and the big chest and the boss count only reading days; a member can see them but not change them.
 *
 *   node tests/e2e/offdays.js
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
const wirds = (p, id) => p.evaluate((id) => window.A.S.books.get(id).wirds.map((w) => [w.n, w.start, w.due]), id);
/* The choice a day off from a book asks (round 48): who ('book' | 'all'), and optionally every week. */
async function chooseOff(p, who, weekly) {
  await p.waitForSelector('.off-ask [data-off-go]');
  assert(await p.$('.off-ask [data-who="book"].on'), '«الكتاب ده بس» is not the default');
  if (weekly) {
    await p.click('.off-ask [data-wk="1"]');
    await p.waitForSelector('.off-ask [data-wk="1"].on');
  }
  if (who === 'all') {
    await p.click('.off-ask [data-who="all"]');
    await p.waitForSelector('.off-ask [data-who="all"].on');
  }
  await p.click('.off-ask [data-off-go]');
  await T(300);
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bookId, today, tom;
  try {
    await step('Owner and a member, a book with a portion a day from today', async () => {
      const A = await H.newUser(browser, env, 'oa@test.local', { viewport: { width: 390, height: 844 } });
      a = A.page;
      await a.fill('#cn-name', 'حلقة الإجازة');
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
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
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
      today = await a.evaluate(() => window.A.U.today());
      tom = await a.evaluate(() => window.A.U.addDays(window.A.U.today(), 1));
      const ws = await wirds(a, bookId);
      assert(ws[0][1] === today && ws[1][1] === tom, 'plan: ' + JSON.stringify(ws.slice(0, 3)));
    });

    await step('«أيام الإجازة» from the circle menu: tomorrow off → the portions from tomorrow move a day', async () => {
      const before = await wirds(a, bookId);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle'));
      await a.click('[data-act="circle-more"]');
      await a.click('.mi:has-text("أيام الإجازة")');
      await a.waitForSelector('.offs .off-add');
      await a.fill('#off-date', tom);
      await a.click('.off-add button');
      await until(a, 'saved', (d) => ((window.A.S.circle.off || {}).dates || []).includes(d), tom);
      await until(a, 'moved', (arg) => window.A.S.books.get(arg.id).wirds[1].start !== arg.tom, { id: bookId, tom });
      const after = await wirds(a, bookId);
      assert(after[0][1] === before[0][1] && after[0][2] === before[0][2], 'today\'s portion moved: ' + JSON.stringify(after[0]));
      for (let i = 1; i < after.length; i++) {
        const want = await a.evaluate((d) => window.A.U.addDays(d, 1), before[i][1]);
        assert(after[i][1] === want, `portion ${i + 1}: ${before[i][1]} → ${after[i][1]}`);
      }
      await until(b, 'member sees it', (d) => window.A.G.isOff(d), tom);
      await H.shot(a, 'off-sheet');
      return `${before[1][1]} → ${after[1][1]}, last ${before[before.length - 1][2]} → ${after[after.length - 1][2]}`;
    });

    await step('The plan calendar shows 🌴; the news and the member\'s «الجديد ليك» tell', async () => {
      await closeAll(a);
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await a.waitForSelector(`.wcal [data-d="${tom}"].off`);
      await H.shot(a, 'off-calendar');
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('circle'));
      await until(b, 'news line', () => [...document.querySelectorAll('.feed .ev')].some((e) => /إجازة/.test(e.textContent)));
      const inbox = await b.evaluate(() => window.A.V.inboxItems().filter((x) => x.kind === 'off').length);
      assert(inbox === 1, 'inbox items: ' + inbox);
      // the member sees the days off, but cannot change them
      await b.evaluate(() => window.A.V.offSheet());
      await b.waitForSelector('.offs');
      assert(!(await b.$('.offs .off-add')) && !(await b.$('.offs [data-wd]')), 'a member can change the days off');
      await closeAll(b);
    });

    await step('A day from the calendar: the portion\'s sheet offers «اعمل … إجازة»; taking it back moves them back', async () => {
      const d3 = await a.evaluate(() => window.A.U.addDays(window.A.U.today(), 3));
      const before = await wirds(a, bookId);
      await a.click(`.wcal [data-d="${d3}"]`);
      await a.click('[data-act="day-off-set"]');
      // from a book: the choice, «الكتاب ده بس» by default; here the whole circle
      await chooseOff(a, 'all');
      await until(a, 'saved', (d) => window.A.G.isOff(d), d3);
      await until(a, 'moved', (arg) => JSON.stringify(window.A.S.books.get(arg.id).wirds.map((w) => w.due)) !== arg.was, { id: bookId, was: JSON.stringify(before.map((w) => w[2])) });
      const mid = await wirds(a, bookId);
      assert(!mid.some((w) => w[1] === d3 || w[2] === d3), 'a portion still on the day off: ' + JSON.stringify(mid));
      // take it back from the sheet: the portions come back to where they were
      await a.evaluate(() => window.A.Off.removeDate(window.A.U.addDays(window.A.U.today(), 3)));
      await T(1500);
      const fin = await wirds(a, bookId);
      if (JSON.stringify(fin.map((w) => w[2])) !== JSON.stringify(before.map((w) => w[2]))) throw new Error('before ' + JSON.stringify(before) + '\nmid ' + JSON.stringify(mid) + '\nafter ' + JSON.stringify(fin));
      await until(a, 'back', (arg) => JSON.stringify(window.A.S.books.get(arg.id).wirds.map((w) => w.due)) === arg.was, { id: bookId, was: JSON.stringify(before.map((w) => w[2])) });
    });

    // the weekly day: a Friday, unless today or tomorrow is one (the steps after need today a reading day); then the
    // day three days from now (round 48: the suite failed when run on a Friday)
    let WD = 5;
    await step('Every Friday off: no portion on a Friday; the week\'s boss and big chest shrink', async () => {
      WD = await a.evaluate(() => {
        const { U } = window.A;
        const t = U.parseD(U.today()).getDay();
        return t === 5 || (t + 1) % 7 === 5 ? (t + 3) % 7 : 5;
      });
      await a.evaluate((wd) => window.A.Off.setWeekly(wd, true), WD);
      await until(a, 'weekly', (wd) => window.A.G.offWeekdays().includes(wd), WD);
      await until(a, 'moved', (arg) => !window.A.S.books.get(arg.id).wirds.some((w) => w.due >= window.A.U.today() && (window.A.U.parseD(w.start).getDay() === arg.wd || window.A.U.parseD(w.due).getDay() === arg.wd)), { id: bookId, wd: WD });
      const r = await a.evaluate((tom) => {
        const { G, U } = window.A;
        const ws = U.addDays(U.weekStart(), 7); // next week: the weekly day off (and tomorrow's date, when it falls there)
        return { goal: G.weekGoal(ws), chest: G.bigChestDays(ws), off: G.offInWeek(ws), want: 1 + (tom >= ws && tom <= U.addDays(ws, 6) ? 1 : 0) };
      }, tom);
      assert(r.off === r.want && r.goal === Math.round((300 * (7 - r.want)) / 7) && r.chest === 5, JSON.stringify(r));
      // a new plan made now skips Fridays too
      const outs = await a.evaluate(() => {
        const { G, U } = window.A;
        const out = [];
        let s = G.nextOn(U.today());
        for (let i = 0; i < 14; i++) {
          const due = G.wirdEnd(s, 1, 1);
          out.push(U.parseD(due).getDay());
          s = G.nextOn(U.addDays(due, 1));
        }
        return out;
      });
      assert(!outs.includes(WD), 'a portion on the weekly day off: ' + outs);
      return JSON.stringify(r);
    });

    await step('On a day off: «اليوم» says so, no push to catch up, the streak waits over it', async () => {
      // make yesterday a day off (as if it had been set before), read the two days before it and today
      const r = await a.evaluate(async () => {
        const { U, D, S, V, G } = window.A;
        const y = U.addDays(U.today(), -1);
        const c = S.circle;
        const off = Object.assign({}, c.off, { dates: [...(c.off.dates || []), y] });
        await D.set('meta/circle', Object.assign({}, V.clean(c), { off }));
        await D.updateMe(() => ({ days: { [U.addDays(y, -2)]: 3, [U.addDays(y, -1)]: 3, [U.today()]: 2 } }));
        return y;
      });
      await until(a, 'streak over the day off', () => window.A.G.of(window.A.S.me).streak === 3);
      const s = await a.evaluate(() => { const s = window.A.G.of(window.A.S.me); return { streak: s.streak, frozen: s.frozen.length }; });
      assert(s.frozen === 0, 'a freeze was spent on a day off: ' + JSON.stringify(s));
      // today off: the banner, no catch-up row, the widget says it, the streak isn't at risk
      await a.evaluate(() => window.A.Off.addDate(window.A.U.today()));
      await until(a, 'today off', () => window.A.G.offToday());
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.home-date .off-chip.off-today');
      assert(!(await a.$('.hero .cu-row')), 'a push to catch up on a day off');
      const w = await a.evaluate(() => window.A.Widget && window.A.Widget.data ? window.A.Widget.data() : null);
      if (w) assert(w.off && !w.risk, 'widget: ' + JSON.stringify(w));
      await H.shot(a, 'off-today');
      await a.evaluate(() => window.A.Off.removeDate(window.A.U.today()));
      await until(a, 'today back', () => !window.A.G.offToday());
      return `${r}: streak ${s.streak}`;
    });

    await step('A day gone by (up to a week) made a day off: its portion and the ones after move a day; older days are refused', async () => {
      // a plan that began four days ago (yesterday is already off): portions on −4, −3, −2, today, tomorrow …
      const plan = await a.evaluate(async (id) => {
        const { D, S, U, G } = window.A;
        const b = S.books.get(id);
        let d = U.addDays(U.today(), -4);
        const wirds = G.wirds(b).map((w) => {
          while (G.isOff(d)) d = U.addDays(d, 1);
          const x = Object.assign({}, w, { start: d, due: d });
          d = U.addDays(d, 1);
          return x;
        });
        await D.update(`books/${id}`, { wirds });
        return wirds.map((w) => w.start);
      }, bookId);
      const d2 = await a.evaluate(() => window.A.U.addDays(window.A.U.today(), -2));
      assert(plan[2] === d2, 'portion 3 is not two days ago: ' + plan.slice(0, 4));
      // from the calendar: the portion's sheet offers «اعمل … إجازة ورحّل الأوراد»
      await closeAll(a);
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await a.click(`.wcal .wc-c[data-d="${d2}"]`);
      await a.waitForSelector('.off-row [data-act="day-off-set"]');
      assert((await a.textContent('.off-row')).includes('ورحّل الأوراد'), 'label: ' + (await a.textContent('.off-row')));
      await a.click('.off-row [data-act="day-off-set"]');
      // a day gone by: no «every week» choice
      await a.waitForSelector('.off-ask');
      assert(!(await a.$('.off-ask [data-wk]')), 'a weekly choice for a day gone by');
      await chooseOff(a, 'all');
      await until(a, 'moved', (arg) => window.A.S.books.get(arg.id).wirds[2].start !== arg.d2, { id: bookId, d2 });
      const after = await wirds(a, bookId);
      assert(after[0][1] === plan[0] && after[1][1] === plan[1], 'the ones before moved: ' + JSON.stringify(after.slice(0, 3)));
      for (let i = 2; i < after.length; i++) {
        const want = await a.evaluate((d) => window.A.G.nextOn(window.A.U.addDays(d, 1)), i === 2 ? d2 : plan[i]);
        assert(after[i][1] === want || after[i][1] > plan[i], `portion ${i + 1}: ${plan[i]} → ${after[i][1]}`);
      }
      assert(after[2][1] === (await a.evaluate(() => window.A.U.today())), 'portion 3 is not today now: ' + after[2][1]);
      await until(b, 'news says it moved', () => [...document.querySelectorAll('.feed .ev')].some((e) => /اترحّلت/.test(e.textContent)) || window.A.V.inboxItems().some((x) => x.kind === 'off' && /اترحّلت/.test(JSON.stringify(x))), null, 8000).catch(() => {});
      // more than a week back: refused
      const d9 = await a.evaluate(() => window.A.U.addDays(window.A.U.today(), -9));
      await a.evaluate((d) => window.A.Off.addDate(d), d9);
      await T(600);
      assert(!(await a.evaluate((d) => window.A.G.isOff(d), d9)), 'a day nine days back became a day off');
      // taken back: the portions come back
      await a.evaluate((d) => window.A.Off.removeDate(d), d2);
      await until(a, 'back', (arg) => window.A.S.books.get(arg.id).wirds[2].start === arg.d2, { id: bookId, d2 });
      const back = await wirds(a, bookId);
      assert(JSON.stringify(back.map((w) => w[1])) === JSON.stringify(plan), 'not back: ' + JSON.stringify(back.map((w) => w[1])) + ' vs ' + JSON.stringify(plan));
      return `${plan[2]} → ${after[2][1]}, then back`;
    });

    await step('Circle settings from a copy that has not caught up: a pin made elsewhere and a day off both stay (fix round 41)', async () => {
      // the owner's second device: another tab that never hears the live channel
      const a2 = await a.context().newPage();
      await a2.routeWebSocket(/realtime/, () => {});
      await a2.goto(env.siteUrl, { waitUntil: 'load' });
      await a2.waitForSelector('.shell #screen', { timeout: 20000 });
      await until(a2, 'a2 loaded and fresh', () => window.A.S.loaded.circle && (!window.A.D.fresh || window.A.D.fresh()) && !!window.A.S.circle, null, 15000);
      const cid = await a.evaluate(() => window.A.P.circle().id);
      const settings = async () => (await env.fake.sql('select settings from public.circles where id = $1', [cid]))[0].settings;
      // on the first device: a note pinned (as V.pinMenu saves it)
      await a.evaluate(async () => {
        const { D, S, V, U } = window.A;
        await D.set('meta/circle', Object.assign({}, V.clean(S.circle), { pins: [{ nid: 'fx41pin', until: '', by: S.me, at: U.nowIso() }] }));
      });
      assert(((await settings()).pins || []).some((x) => x.nid === 'fx41pin'), 'the pin was not saved');
      await T(800);
      assert(!((await a2.evaluate(() => window.A.S.circle.pins)) || []).length, 'the second tab heard it (not a stale copy)');
      // on the stale one: a day off far ahead (no portion moves), through the real «أيام الإجازة» path
      const far = await a2.evaluate(() => window.A.U.addDays(window.A.U.today(), 90));
      await a2.evaluate((d) => window.A.Off.addDate(d), far);
      const st = await settings();
      assert((st.pins || []).some((x) => x.nid === 'fx41pin'), 'the pin was erased: ' + JSON.stringify(st.pins));
      assert(((st.off || {}).dates || []).includes(far), 'the day off was not saved: ' + JSON.stringify(st.off));
      await until(a2, 'the stale tab now has the pin', () => (window.A.S.circle.pins || []).some((x) => x.nid === 'fx41pin'));
      await until(a, 'the first tab has the day off', (d) => ((window.A.S.circle.off || {}).dates || []).includes(d), far);
      await a2.close();
      return `pins ${st.pins.length}, days off ${st.off.dates.length}`;
    });

    /* ---------- round 48: a day off for one book or for all books ---------- */
    let book2;
    const nextPortion = (p, id, after) => p.evaluate(({ id, after }) => {
      const { S, U, G } = window.A;
      const b = S.books.get(id);
      const w = G.wirds(b).find((x) => x.start >= U.addDays(U.today(), after) && !G.isOff(x.start, G.bookOffCfg(b)));
      return w ? w.start : null;
    }, { id, after });
    const openPlan = async (p, id) => {
      await closeAll(p);
      await p.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), id);
      await p.waitForSelector('.wcal');
      if (await p.$('.plan-views [data-v="cal"]:not(.on)')) await p.click('.plan-views [data-v="cal"]');
      await p.waitForSelector('.wcal');
    };

    await step('A second book with the same plan', async () => {
      book2 = await a.evaluate(async (id) => {
        const { D, S, U } = window.A;
        const b1 = JSON.parse(JSON.stringify(S.books.get(id)));
        delete b1.id;
        delete b1.off;
        const nid = D.newId();
        await D.set(`books/${nid}`, Object.assign(b1, { title: 'الكتاب التاني', addedAt: U.nowIso() }));
        return nid;
      }, bookId);
      await until(b, 'member has book 2', (id) => window.A.S.books.has(id), book2);
      const w1 = await wirds(a, bookId), w2 = await wirds(a, book2);
      assert(JSON.stringify(w1) === JSON.stringify(w2), 'plans differ');
    });

    await step('«الكتاب ده بس» from a book\'s calendar: only that book moves; the other book, the circle and a member\'s phone follow', async () => {
      const d = await nextPortion(a, bookId, 2);
      assert(d, 'no portion two days on');
      const b1 = await wirds(a, bookId), b2 = await wirds(a, book2);
      await openPlan(a, bookId);
      await a.click(`.wcal .wc-c[data-d="${d}"]`);
      await a.waitForSelector('.off-row [data-act="day-off-set"]');
      await a.click('.off-row [data-act="day-off-set"]');
      await a.waitForSelector('.off-ask [data-off-go]');
      await T(500);
      await H.shot(a, 'off-ask');
      await chooseOff(a, 'book');
      await until(a, 'book 1 has its own day off', (arg) => ((window.A.S.books.get(arg.id).off || {}).dates || []).includes(arg.d), { id: bookId, d });
      await until(a, 'book 1 moved', (arg) => !window.A.S.books.get(arg.id).wirds.some((w) => w.start === arg.d || w.due === arg.d), { id: bookId, d });
      const r = await a.evaluate(({ id, d }) => {
        const { G, S } = window.A;
        return { circle: G.isOff(d), b1: G.isOff(d, G.bookOffCfg(S.books.get(id))), circleDates: [...G.offCfg().dates] };
      }, { id: bookId, d });
      assert(!r.circle && r.b1 && !r.circleDates.includes(d), 'not book-only: ' + JSON.stringify(r));
      const a2 = await wirds(a, book2);
      assert(JSON.stringify(a2) === JSON.stringify(b2), 'book 2 moved: ' + JSON.stringify(a2));
      const a1 = await wirds(a, bookId);
      assert(JSON.stringify(a1) !== JSON.stringify(b1), 'book 1 did not move');
      // the book's calendar shows 🌴 on that day; the other book's doesn't
      await a.waitForSelector(`.wcal [data-d="${d}"].off`);
      await openPlan(a, book2);
      assert(!(await a.$(`.wcal [data-d="${d}"].off`)), 'book 2 shows the day off');
      // a member's phone: the same, read-only
      await until(b, 'member sees book 1 off', (arg) => {
        const { G, S } = window.A;
        const bk = S.books.get(arg.id);
        return !!bk && G.isOff(arg.d, G.bookOffCfg(bk)) && !G.isOff(arg.d);
      }, { id: bookId, d });
      await openPlan(b, bookId);
      await b.waitForSelector(`.wcal [data-d="${d}"].off`);
      await H.shot(b, 'off-book-member-cal');
      await openPlan(b, book2);
      assert(!(await b.$(`.wcal [data-d="${d}"].off`)), 'member: book 2 shows the day off');
      return `${d}: book 1 ${b1[b1.length - 1][2]} → ${a1[a1.length - 1][2]}, book 2 stays`;
    });

    await step('The news and «الجديد ليك» name the book (FSI/PDI); the `offs` doc has b', async () => {
      await until(b, 'inbox line', (id) => window.A.V.inboxItems().some((x) => x.kind === 'off' && x.o && x.o.b === id && x.o.kind !== 'plan'), bookId);
      const line = await b.evaluate((id) => window.A.Off.text(window.A.V.inboxItems().find((x) => x.kind === 'off' && x.o && x.o.b === id && x.o.kind !== 'plan').o), bookId);
      const title = await b.evaluate((id) => window.A.S.books.get(id).title, bookId);
      assert(line.includes('⁨' + title + '⁩') && /إجازة في/.test(line), 'line: ' + line);
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('circle'));
      await until(b, 'news line names the book', (t) => [...document.querySelectorAll('.feed .ev')].some((e) => e.textContent.includes(t) && /إجازة في/.test(e.textContent)), title);
      return line.replace(/[⁨⁩]/g, '|');
    });

    await step('«أيام الإجازة» lists the book\'s own day under its name; taking it out moves only that book back', async () => {
      const d = await a.evaluate((id) => window.A.S.books.get(id).off.dates[0], bookId);
      const b2 = await wirds(a, book2);
      await closeAll(a);
      await a.evaluate(() => window.A.V.offSheet());
      await a.waitForSelector(`.off-books [data-rb="${bookId}"][data-rm="${d}"]`);
      const t1 = await a.evaluate((id) => window.A.S.books.get(id).title, bookId);
      assert((await a.textContent('.off-books')).includes(t1), 'no book name in the sheet');
      await T(500);
      await a.$eval('.off-books', (e) => e.scrollIntoView());
      await T(200);
      await H.shot(a, 'off-sheet-books');
      await a.click(`.off-books [data-rb="${bookId}"][data-rm="${d}"]`);
      await until(a, 'removed', (arg) => !((window.A.S.books.get(arg.id).off || {}).dates || []).includes(arg.d), { id: bookId, d });
      await until(a, 'book 1 back like book 2', (arg) => JSON.stringify(window.A.S.books.get(arg.a).wirds.map((w) => [w.start, w.due])) === JSON.stringify(window.A.S.books.get(arg.b).wirds.map((w) => [w.start, w.due])), { a: bookId, b: book2 });
      assert(JSON.stringify(await wirds(a, book2)) === JSON.stringify(b2), 'book 2 moved');
      await until(a, 'the list is gone from the sheet', () => !document.querySelector('.off-books'));
      await closeAll(a);
    });

    await step('«الكتب كلها» from a book\'s calendar moves both books', async () => {
      const d = await nextPortion(a, book2, 3);
      const before = await wirds(a, bookId);
      await openPlan(a, book2);
      await a.click(`.wcal .wc-c[data-d="${d}"]`);
      await a.click('.off-row [data-act="day-off-set"]');
      await chooseOff(a, 'all');
      await until(a, 'circle day off', (d) => window.A.G.isOff(d), d);
      await until(a, 'both moved', (arg) => arg.ids.every((id) => !window.A.S.books.get(id).wirds.some((w) => w.start === arg.d)), { ids: [bookId, book2], d });
      const r = await a.evaluate((ids) => ids.map((id) => window.A.S.books.get(id).off || null), [bookId, book2]);
      assert(r.every((o) => !o || !(o.dates || []).length), 'a book got its own day off: ' + JSON.stringify(r));
      await a.evaluate((d) => window.A.Off.removeDate(d), d);
      await until(a, 'both back', (arg) => JSON.stringify(window.A.S.books.get(arg.a).wirds.map((w) => [w.n, w.start, w.due])) === arg.was && JSON.stringify(window.A.S.books.get(arg.b).wirds.map((w) => [w.n, w.start, w.due])) === arg.was, { a: bookId, b: book2, was: JSON.stringify(before) });
      return d;
    });

    await step('A weekly day for one book: no portion of it on that weekday; the other book keeps them; the sheet takes it out', async () => {
      const d = await nextPortion(a, bookId, 1);
      const wd = await a.evaluate((d) => window.A.U.parseD(d).getDay(), d);
      const before = await wirds(a, bookId);
      await openPlan(a, bookId);
      await a.click(`.wcal .wc-c[data-d="${d}"]`);
      await a.click('.off-row [data-act="day-off-set"]');
      await chooseOff(a, 'book', true);
      await until(a, 'weekly on book 1', (arg) => ((window.A.S.books.get(arg.id).off || {}).weekly || []).some((w) => +w.d === arg.wd), { id: bookId, wd });
      const onWd = (id) => a.evaluate(({ id, wd }) => {
        const { S, U } = window.A;
        return S.books.get(id).wirds.filter((w) => w.due >= U.today() && (U.parseD(w.start).getDay() === wd || U.parseD(w.due).getDay() === wd)).length;
      }, { id, wd });
      await until(a, 'book 1 skips it', (arg) => !window.A.S.books.get(arg.id).wirds.some((w) => w.due >= window.A.U.today() && (window.A.U.parseD(w.start).getDay() === arg.wd || window.A.U.parseD(w.due).getDay() === arg.wd)), { id: bookId, wd });
      assert((await onWd(book2)) > 0, 'book 2 lost its portions on that weekday');
      assert(!(await a.evaluate((wd) => window.A.G.offWeekdays().includes(wd), wd)), 'the circle got the weekly day');
      await a.evaluate(() => window.A.V.offSheet());
      await a.waitForSelector(`.off-books [data-rb="${bookId}"][data-rw="${wd}"]`);
      await a.click(`.off-books [data-rb="${bookId}"][data-rw="${wd}"]`);
      await until(a, 'back', (arg) => JSON.stringify(window.A.S.books.get(arg.id).wirds.map((w) => [w.n, w.start, w.due])) === arg.was, { id: bookId, was: JSON.stringify(before) });
      await closeAll(a);
      return `every ${wd}`;
    });

    await step('Streak: waits over a day off for every book I read, not over a day off for one book only; Today\'s chip for the book', async () => {
      // a past day x that is a reading day for the circle; read x−2, x−1 and every day after x up to today
      const r0 = await a.evaluate(async () => {
        const { U, D, G } = window.A;
        const t = U.today();
        let x = null;
        for (let i = 2; i <= 6 && !x; i++) if (!G.isOff(U.addDays(t, -i))) x = U.addDays(t, -i);
        const days = { [U.addDays(x, -3)]: 0, [U.addDays(x, -2)]: 3, [U.addDays(x, -1)]: 3, [x]: 0 };
        for (let d = U.addDays(x, 1); d <= t; d = U.addDays(d, 1)) days[d] = 2;
        await D.updateMe(() => ({ days }));
        return x;
      });
      const x = r0;
      const streak = () => a.evaluate(() => window.A.G.of(window.A.S.me).streak);
      const n0 = await a.evaluate((x) => window.A.U.diffDays(x, window.A.U.today()), x);
      await until(a, 'plain streak', (n) => window.A.G.of(window.A.S.me).streak === n, n0);
      // off for book 1 only: the other book was still to read, so the streak doesn't wait
      await a.evaluate(({ id, x }) => window.A.Off.addBookDate(window.A.S.books.get(id), x), { id: bookId, x });
      await until(a, 'book 1 off on x', (arg) => ((window.A.S.books.get(arg.id).off || {}).dates || []).includes(arg.x), { id: bookId, x });
      await T(400);
      const n1 = await streak();
      assert(n1 === n0, `the streak waited over a day off for one book: ${n1}`);
      // off for both books: the streak waits over it
      await a.evaluate(({ id, x }) => window.A.Off.addBookDate(window.A.S.books.get(id), x), { id: book2, x });
      await until(a, 'streak waits', (n) => window.A.G.of(window.A.S.me).streak > n, n0);
      const n2 = await streak();
      const want = n0 + 2;
      assert(n2 === want, `streak ${n2}, want ${want}`);
      // the member's phone computes the same
      await until(b, 'member: same streak', (arg) => window.A.G.of(arg.u).streak === arg.n, { u: await a.evaluate(() => window.A.S.me), n: n2 });
      for (const id of [bookId, book2]) await a.evaluate(({ id, x }) => window.A.Off.removeBookDate(window.A.S.books.get(id), x), { id, x });
      await until(a, 'streak back', (n) => window.A.G.of(window.A.S.me).streak === n, n0);
      // today off for book 1 only: Today's chip for that book says so; the circle's day is not off; the widget line
      // (skipped when today is a day off for the whole circle, e.g. a Friday with «كل جمعة» above)
      if (await a.evaluate(() => window.A.G.offToday())) return `x ${x}: ${n0} → one book ${n1} → both ${n2} (today is the circle's day off: no chip check)`;
      await a.evaluate((id) => window.A.Off.addBookDate(window.A.S.books.get(id), window.A.U.today()), bookId);
      await until(a, 'book 1 off today', (id) => window.A.G.bookOffToday(window.A.S.books.get(id)) && !window.A.G.offToday(), bookId);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector(`[data-act="home-book"][data-b="${bookId}"]`);
      await a.click(`[data-act="home-book"][data-b="${bookId}"]`);
      await a.waitForSelector('.home-date .off-chip.off-today.off-book');
      await a.evaluate(() => document.querySelector('.home-hi').scrollIntoView({ block: 'start' }));
      await T(300);
      await H.shot(a, 'off-book-today');
      const wd = await a.evaluate((id) => {
        const W = window.A.Widget;
        if (!W || !W.data || !W.primary()) return null;
        const d = W.data();
        return { mine: W.primary().id === id, offBook: !!d.offBook, off: !!d.off };
      }, bookId);
      if (wd) assert(wd.mine ? wd.offBook && !wd.off : !wd.offBook, 'widget: ' + JSON.stringify(wd));
      await a.click(`[data-act="home-book"][data-b="${book2}"]`);
      await until(a, 'no chip for book 2', () => !document.querySelector('.home-date .off-chip.off-today'));
      await a.evaluate((id) => window.A.Off.removeBookDate(window.A.S.books.get(id), window.A.U.today()), bookId);
      await until(a, 'book 1 back today', (id) => !window.A.G.bookOffToday(window.A.S.books.get(id)), bookId);
      return `x ${x}: ${n0} → one book ${n1} → both ${n2}`;
    });

    await step('No console errors', async () => {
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
