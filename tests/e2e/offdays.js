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
/* The choice a day off from a book asks (round 48): who ('book' | 'all'), and optionally every week. 'solo': the
 * circle reads only this book, so the sheet doesn't ask who (a day off for the whole circle, fix b1-A2). */
async function chooseOff(p, who, weekly) {
  await p.waitForSelector('.off-ask [data-off-go]');
  if (who === 'solo') assert(!(await p.$('.off-ask [data-who]')), 'one book in the circle, and the sheet asks which books');
  else assert(await p.$('.off-ask [data-who="book"].on'), '«الكتاب ده بس» is not the default');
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

    await step('A member (walks 2026-12-11): a tapped day off says who sets them; the weekly pills look shown, not tappable; a refused change says so (never «النت»), a second one too', async () => {
      const errs0 = (b.__errors || []).length;
      await closeAll(b);
      await b.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await b.waitForSelector(`.wcal [data-d="${tom}"].off`);
      await b.evaluate(() => document.querySelectorAll('#toasts .toast').forEach((t) => t.remove()));
      await b.click(`.wcal [data-d="${tom}"].off`);
      await until(b, 'day toast', () => /أيام الإجازة بيحددها صاحب الحلقة والمشرفين/.test((document.getElementById('toasts') || {}).textContent || ''));
      assert(!(await b.$('.menu-sheet')), 'a member got the day-off menu');
      // the weekly pills: no fill, a dashed edge (they can't be tapped)
      await b.evaluate(() => window.A.V.offSheet());
      await b.waitForSelector('.offs .off-d[disabled]');
      const look = await b.$eval('.offs .off-wk .off-d[disabled]:not(.on)', (e) => { const cs = getComputedStyle(e); return { bg: cs.backgroundColor, bs: cs.borderTopStyle, sh: cs.boxShadow }; });
      assert(/rgba\(0, 0, 0, 0\)|transparent/.test(look.bg) && look.bs === 'dashed', 'disabled pills look tappable: ' + JSON.stringify(look));
      await H.shot(b, 'off-member-pills');
      await closeAll(b);
      // a refused change (a stale screen could still send one): the app's own refusal, never «اتأكد من النت»
      const msg = () => b.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent.replace(/\s+/g, ' ')).join(' | '));
      await b.evaluate(() => window.A.Off.setWeekly(5, true));
      await until(b, 'refusal toast', () => /مش مسموح/.test((document.getElementById('toasts') || {}).textContent || ''));
      await T(600);
      let t = await msg();
      assert(!/النت/.test(t), 'a refusal read as a network problem: ' + t);
      // the same refusal a second later: the toast stays up and nudges (it never goes silent)
      await b.evaluate(() => window.A.Off.setWeekly(5, true));
      await until(b, 'nudged', () => !!document.querySelector('#toasts .toast.in.again'));
      t = await msg();
      assert(/مش مسموح/.test(t) && !/النت/.test(t), 'second refusal: ' + t);
      assert(!(await b.evaluate(() => (window.A.S.circle.off || {}).weekly || [])).some((w) => w.d === 5 && !w.to), 'the refused weekly day was kept');
      // the refused writes' 4xx in the console belong to this step
      b.__errors.splice(errs0, b.__errors.length - errs0, ...b.__errors.slice(errs0).filter((e) => !/status of 4\d\d|403|400/.test(e)));
    });

    await step('A day from the calendar: the portion\'s sheet offers «اعمل … إجازة»; taking it back moves them back', async () => {
      const d3 = await a.evaluate(() => window.A.U.addDays(window.A.U.today(), 3));
      const before = await wirds(a, bookId);
      await a.click(`.wcal [data-d="${d3}"]`);
      await a.click('[data-act="day-off-set"]');
      // from a book: the circle reads only this one, so no «لأنهي كتب؟»: a day off for the whole circle (fix b1-A2)
      await chooseOff(a, 'solo');
      await until(a, 'saved', (d) => window.A.G.isOff(d) && ((window.A.S.circle.off || {}).dates || []).includes(d), d3);
      assert(!(await a.evaluate((id) => window.A.G.hasOwnOff(window.A.S.books.get(id)), bookId)), 'one book in the circle, and the day went on the book');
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
      // a day gone by (no «every week» choice) in a circle with one book (no «which books»): nothing to ask
      await until(a, 'saved for the circle', (d) => ((window.A.S.circle.off || {}).dates || []).includes(d), d2);
      assert(!(await a.$('.off-ask')), 'a sheet for a day gone by in a one-book circle');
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

    await step('The news and «الجديد ليك» name the book (FSI/PDI); the `offs` doc is a plan line for older apps', async () => {
      const isBookOff = (x) => x.kind === 'off' && x.o && x.o.kind === 'plan' && x.o.what && x.o.what.k === 'off';
      await until(b, 'inbox line', (id) => window.A.V.inboxItems().some((x) => x.kind === 'off' && x.o && x.o.b === id && x.o.kind === 'plan' && x.o.what && x.o.what.k === 'off'), bookId);
      const o = await b.evaluate((id) => window.A.V.inboxItems().find((x) => x.kind === 'off' && x.o && x.o.b === id && x.o.kind === 'plan' && x.o.what && x.o.what.k === 'off').o, bookId);
      // fix b1-A5: no top-level date/wd, so an app from before round 48 (Off.text at 36059b6) prints its generic
      // «📅 تعديل في خطة «…»: الخطة اتعدّلت» to that book's readers, never «يوم … إجازة 🌴» for the whole circle
      assert(isBookOff({ kind: 'off', o }) && !o.date && o.wd == null && o.what.date, 'doc: ' + JSON.stringify(o));
      const line = await b.evaluate((o) => window.A.Off.text(o), o);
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

    await step('Streak judged by the books of each day (fix b1-A1): earned on one book\'s own day off, then a second book joined, then the first finished; the streak stays', async () => {
      const me = await a.evaluate(() => window.A.S.me);
      // a past reading day x inside book 1's plan; read the two days before it and every day after it
      const x = await a.evaluate(async (id) => {
        const { U, D, G, S } = window.A;
        const t = U.today();
        const ws = G.wirds(S.books.get(id));
        let x = null;
        for (let i = 2; i <= 6 && !x; i++) {
          const d = U.addDays(t, -i);
          if (!G.isOff(d) && d > ws[0].start) x = d;
        }
        if (!x) return null;
        const days = { [U.addDays(x, -3)]: 0, [U.addDays(x, -2)]: 3, [U.addDays(x, -1)]: 3, [x]: 0 };
        for (let d = U.addDays(x, 1); d <= t; d = U.addDays(d, 1)) days[d] = 2;
        await D.updateMe(() => ({ days }));
        return x;
      }, bookId);
      assert(x, 'no reading day in book 1\'s plan to use');
      const n0 = await a.evaluate((x) => window.A.U.diffDays(x, window.A.U.today()), x);
      await until(a, 'plain streak', (n) => window.A.G.of(window.A.S.me).streak === n, n0);
      // I read book 1 only (book 2: «مش دلوقتي», never joined); book 1 off on x: the streak waits over it
      await a.evaluate((id) => window.A.D.saveProg(id, { in: 0 }), book2);
      await until(a, 'not reading book 2', (id) => !window.A.G.reads(window.A.S.books.get(id)), book2);
      await a.evaluate(({ id, x }) => window.A.Off.addBookDate(window.A.S.books.get(id), x), { id: bookId, x });
      await until(a, 'the streak waits over book 1\'s day off', (n) => window.A.G.of(window.A.S.me).streak >= n + 2, n0);
      await T(400);
      const want = await a.evaluate(() => window.A.G.of(window.A.S.me).streak);
      const wk = () => a.evaluate((x) => { const { G, U } = window.A; return G.offInWeek(U.weekStart(x), G.memberOffCfg()); }, x);
      const wk0 = await wk();
      assert(wk0 >= 1, 'the week of x has no day off for me: ' + wk0);
      // now I join book 2 (no day off on x): x was before I read it, so it stays off
      await a.evaluate((id) => window.A.D.saveProg(id, { in: window.A.U.nowIso() }), book2);
      await until(a, 'reading book 2', (id) => window.A.G.reads(window.A.S.books.get(id)), book2);
      await T(500);
      const n1 = await a.evaluate(() => window.A.G.of(window.A.S.me).streak);
      assert(n1 === want, `joining book 2 changed the streak: ${n1}, want ${want}`);
      // then book 1 is finished: x was inside its plan, so it stays off
      await a.evaluate((id) => window.A.D.update(`books/${id}`, { status: 'done', doneAt: window.A.U.nowIso() }), bookId);
      await until(a, 'book 1 done', (id) => window.A.S.books.get(id).status === 'done', bookId);
      await T(500);
      const n2 = await a.evaluate(() => window.A.G.of(window.A.S.me).streak);
      assert(n2 === want, `finishing book 1 changed the streak: ${n2}, want ${want}`);
      assert((await wk()) === wk0, 'the weekly count of days off changed');
      // leaving book 2 then doesn't change it either; the member's phone agrees
      await a.evaluate((id) => window.A.V.leaveBook(id), book2);
      await until(a, 'left book 2', (id) => !window.A.G.reads(window.A.S.books.get(id)) && !!(window.A.D.prog(id) || {}).left, book2);
      await T(500);
      assert((await a.evaluate(() => window.A.G.of(window.A.S.me).streak)) === want, 'leaving book 2 changed the streak');
      await until(b, 'member: same streak', (arg) => window.A.G.of(arg.u).streak === arg.n, { u: me, n: want });
      // back as it was for the steps after
      await a.evaluate(async ({ id1, id2, x }) => {
        const { D, S, Off } = window.A;
        await D.update(`books/${id1}`, { status: 'reading' });
        await D.saveProg(id2, { in: 1, left: null });
        await Off.removeBookDate(S.books.get(id1), x);
      }, { id1: bookId, id2: book2, x });
      await until(a, 'back', (id) => window.A.S.books.get(id).status === 'reading' && !window.A.G.hasOwnOff(window.A.S.books.get(id)), bookId);
      return `x ${x}: ${n0} → book 1 off ${want} → joined book 2 ${n1} → book 1 done ${n2}`;
    });

    await step('Round 2 (fix2 b1-A1..3): a day off on the plan\'s first day protects it; a book counts to its doneAt (early or late); leave, rejoin, leave keeps the first time', async () => {
      const me = await a.evaluate(() => window.A.S.me);
      const isOffX = (x) => a.evaluate((x) => window.A.G.isOff(x, window.A.G.memberOffCfg()), x);
      const streak = () => a.evaluate(() => window.A.G.of(window.A.S.me).streak);
      // x: a past reading day; book 2's plan starts on x; I read book 2 only
      const r0 = await a.evaluate(async ({ id1, id2 }) => {
        const { U, D, G, S } = window.A;
        const t = U.today();
        let x = null;
        for (let i = 2; i <= 5 && !x; i++) if (!G.isOff(U.addDays(t, -i))) x = U.addDays(t, -i);
        if (!x) return null;
        const b2 = S.books.get(id2);
        const cfg2 = G.bookOffCfg(b2);
        const ws2 = G.relay(G.wirds(b2).map((w) => { const c = Object.assign({}, w); delete c.start0; return c; }), 0, x, cfg2);
        await D.update(`books/${id2}`, { wirds: ws2 });
        await D.saveProg(id1, { in: 0, left: null });
        await D.saveProg(id2, { in: 1, left: null });
        const days = { [U.addDays(x, -3)]: 0, [U.addDays(x, -2)]: 3, [U.addDays(x, -1)]: 3, [x]: 0 };
        for (let d = U.addDays(x, 1); d <= t; d = U.addDays(d, 1)) days[d] = 2;
        await D.updateMe(() => ({ days }));
        return { x, w1: JSON.parse(JSON.stringify(S.books.get(id1).wirds)) };
      }, { id1: bookId, id2: book2 });
      assert(r0, 'no past reading day to use');
      const x = r0.x;
      await until(a, 'book 2 starts on x', (arg) => window.A.S.books.get(arg.id).wirds[0].start === arg.x && !window.A.G.reads(window.A.S.books.get(arg.id1)), { id: book2, id1: bookId, x });
      const n0 = await a.evaluate((x) => window.A.U.diffDays(x, window.A.U.today()), x);
      await until(a, 'plain streak', (n) => window.A.G.of(window.A.S.me).streak === n, n0);
      // (2) book 2's own day off on its first day: the plan moves on a day, x is still off for me
      await a.evaluate(({ id, x }) => window.A.Off.addBookDate(window.A.S.books.get(id), x), { id: book2, x });
      await until(a, 'first portion moved', (arg) => window.A.S.books.get(arg.id).wirds[0].start0 === arg.x, { id: book2, x });
      await until(a, 'the streak waits over the first day', (n) => window.A.G.of(window.A.S.me).streak >= n + 2, n0);
      await T(300);
      const want = await streak();
      assert(await isOffX(x), 'x is not a day off for me');
      const dayIso = (d, h) => a.evaluate(({ d, h }) => new Date(window.A.U.parseD(d).getTime() + h * 3600e3).toISOString(), { d, h });
      // (1a) book 1 read by me too, its plan over before x and still being read: it counts on x (not off there)
      const xm3 = await a.evaluate((x) => window.A.U.addDays(x, -3), x);
      await a.evaluate(async ({ id, x, w1 }) => {
        const { D, U } = window.A;
        const ws = [Object.assign({}, w1[0], { start: U.addDays(x, -3), due: U.addDays(x, -2) }), Object.assign({}, w1[1], { start: U.addDays(x, -1), due: U.addDays(x, -1) })];
        ws.forEach((w) => delete w.start0);
        await D.update(`books/${id}`, { wirds: ws, status: 'reading' });
        await D.saveProg(id, { in: 1 });
      }, { id: bookId, x, w1: r0.w1 });
      await until(a, 'book 1 read, plan over', (arg) => window.A.G.reads(window.A.S.books.get(arg.id)) && window.A.S.books.get(arg.id).wirds.length === 2, { id: bookId });
      await T(300);
      assert(!(await isOffX(x)), 'a book read past its last due stopped counting');
      // (1b) finished today (late): the days it was read past its due stay as they were
      await a.evaluate((id) => window.A.D.update(`books/${id}`, { status: 'done', doneAt: window.A.U.nowIso() }), bookId);
      await until(a, 'book 1 done', (id) => window.A.S.books.get(id).status === 'done', bookId);
      await T(300);
      assert(!(await isOffX(x)), 'finishing late changed a day gone by');
      // (1c) finished early: a plan that runs past x, done the day before x → it doesn't count on x
      const doneEarly = await dayIso(await a.evaluate((x) => window.A.U.addDays(x, -1), x), 12);
      await a.evaluate(async ({ id, start, w1, doneAt }) => {
        const { D, S, G } = window.A;
        const b = S.books.get(id);
        const ws = G.relay(w1.map((w) => { const c = Object.assign({}, w); delete c.start0; return c; }), 0, start, G.bookOffCfg(b));
        await D.update(`books/${id}`, { wirds: ws, status: 'done', doneAt });
      }, { id: bookId, start: xm3, w1: r0.w1, doneAt: doneEarly });
      await until(a, 'book 1 plan over x', (arg) => { const ws = window.A.S.books.get(arg.id).wirds; return ws.length > 2 && ws[ws.length - 1].due > arg.x; }, { id: bookId, x });
      await until(a, 'x off again', (x) => window.A.G.isOff(x, window.A.G.memberOffCfg()), x);
      assert((await streak()) === want, `finished early: streak ${await streak()}, want ${want}`);
      // (3) book 1 out of the way; leave book 2, come back, leave again: x stays off
      await a.evaluate((id) => window.A.D.saveProg(id, { in: 0, left: null }), bookId);
      await until(a, 'not reading book 1', (id) => !window.A.G.reads(window.A.S.books.get(id)), bookId);
      const leftN = (id) => a.evaluate((id) => window.A.G.leftOf(window.A.D.prog(id)).length, id);
      await a.evaluate((id) => window.A.V.leaveBook(id), book2);
      await until(a, 'left once', (id) => window.A.G.leftOf(window.A.D.prog(id)).length === 1, book2);
      await a.evaluate((id) => window.A.D.saveProg(id, { in: window.A.U.nowIso() }), book2);
      await until(a, 'back in', (id) => window.A.G.reads(window.A.S.books.get(id)), book2);
      await a.evaluate((id) => window.A.V.leaveBook(id), book2);
      await until(a, 'left twice', (id) => window.A.G.leftOf(window.A.D.prog(id)).length === 2, book2);
      await T(300);
      assert(await isOffX(x), 'the second leave erased the first time I read book 2');
      assert((await streak()) === want, `after leave, rejoin, leave: streak ${await streak()}, want ${want}`);
      // «رجّعها» on the second leave: in and left back as they were
      await a.evaluate(() => window.A.V.actions['book-leave-undo']());
      await until(a, 'undone', (id) => window.A.G.reads(window.A.S.books.get(id)) && window.A.G.leftOf(window.A.D.prog(id)).length === 1, book2);
      assert((await leftN(book2)) === 1 && (await isOffX(x)) && (await streak()) === want, 'after undo');
      await until(b, 'member: same streak', (arg) => window.A.G.of(arg.u).streak === arg.n, { u: me, n: want });
      // back for the steps after: both books read and being read, no days off of their own
      await a.evaluate(async ({ id1, id2, x }) => {
        const { D, S, Off } = window.A;
        await D.update(`books/${id1}`, { status: 'reading' });
        await D.saveProg(id1, { in: 1, left: null });
        await D.saveProg(id2, { in: 1, left: null });
        await Off.removeBookDate(S.books.get(id2), x);
      }, { id1: bookId, id2: book2, x });
      await until(a, 'back', (arg) => window.A.S.books.get(arg.id1).status === 'reading' && !window.A.G.hasOwnOff(window.A.S.books.get(arg.id2)), { id1: bookId, id2: book2 });
      return `x ${x}: ${n0} → first-day off ${want}; book 1 late/early finish; leave·rejoin·leave·undo ${want}`;
    });

    await step('No reading day left (fix b1-A3): six circle days off a week plus a book\'s own seventh is refused, from either side; the date helpers never return their limit', async () => {
      const r = await a.evaluate(async ({ id1 }) => {
        const { S, G, U, Off } = window.A;
        const b1 = () => S.books.get(id1);
        const have = new Set(S.circle.off.weekly.filter((w) => !w.to).map((w) => +w.d));
        const tw = U.parseD(U.today()).getDay();
        const w7 = [0, 1, 2, 3, 4, 5, 6].find((d) => !have.has(d) && d !== tw);
        const rest = [0, 1, 2, 3, 4, 5, 6].filter((d) => !have.has(d) && d !== w7);
        const said = [];
        const toast0 = window.A.U.toast;
        window.A.U.toast = (h, k) => (said.push(h), toast0(h, k));
        const toasts = () => said.join(' | ');
        const wk = (o) => new Set(((o && o.weekly) || []).filter((w) => !w.to).map((w) => +w.d));
        const out = {};
        // the book's own day first, then the circle's: the last circle day is refused
        await Off.setBookWeekly(b1(), w7, true);
        out.bookSet = wk(b1().off).has(w7);
        for (const d of rest.slice(0, -1)) await Off.setWeekly(d, true);
        const last = rest[rest.length - 1];
        await Off.setWeekly(last, true);
        out.circleRefused = !wk(S.circle.off).has(last) && wk(S.circle.off).size === 5;
        out.toast1 = /ولا يوم قراية/.test(toasts()) && toasts().includes(b1().title);
        // the other side: the circle's six first, then the book's seventh is refused
        await Off.setBookWeekly(b1(), w7, false);
        await Off.setWeekly(last, true);
        out.circleSix = wk(S.circle.off).size === 6;
        await Off.setBookWeekly(b1(), w7, true);
        out.bookRefused = !wk(b1().off).has(w7);
        // a cfg with all seven days off: the helpers fall back to calendar days, never 60 / 4000 days on
        const all7 = { dates: new Set(), weekly: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ d, from: '2026-01-01', to: '' })), none: false };
        const t = U.today();
        out.noRead = G.noReadDay(all7);
        out.helpers = [G.nextOn(t, all7) === t, G.endAfter(t, 1, all7) === t, G.endAfter(t, 3, all7) === U.addDays(t, 2), G.addWork(t, 2, all7) === U.addDays(t, 2), G.wirdEnd(t, 1, 1, all7) === t];
        // the plans stayed in reach (one reading day a week: well within two years)
        out.far = [id1].concat([...S.books.keys()]).some((id) => (S.books.get(id).wirds || []).some((w) => w.due > U.addDays(t, 730)));
        for (const d of rest) await Off.setWeekly(d, false);
        out.cleaned = wk(S.circle.off).size === have.size;
        window.A.U.toast = toast0;
        return out;
      }, { id1: bookId });
      assert(r.bookSet && r.circleRefused && r.toast1, 'circle side: ' + JSON.stringify(r));
      assert(r.circleSix && r.bookRefused, 'book side: ' + JSON.stringify(r));
      assert(r.noRead && r.helpers.every(Boolean), 'helpers: ' + JSON.stringify(r));
      assert(!r.far && r.cleaned, JSON.stringify(r));
    });

    await step('Removing a day off on a plan\'s first date puts the plan back (fix b1-A4)', async () => {
      // book 2's plan laid out to start three days from now (a reading day)
      const plan = await a.evaluate(async (id) => {
        const { D, S, U, G } = window.A;
        const b = S.books.get(id);
        const cfg = G.bookOffCfg(b);
        const ws = G.relay(G.wirds(b).map((w) => { const x = Object.assign({}, w); delete x.start0; return x; }), 0, G.nextOn(U.addDays(U.today(), 3), cfg), cfg);
        await D.update(`books/${id}`, { wirds: ws });
        return ws.map((w) => [w.start, w.due]);
      }, book2);
      await until(a, 'plan laid', (arg) => window.A.S.books.get(arg.id).wirds[0].start === arg.s, { id: book2, s: plan[0][0] });
      const first = plan[0][0];
      for (const who of ['book', 'circle']) {
        await a.evaluate(({ id, d, who }) => (who === 'book' ? window.A.Off.addBookDate(window.A.S.books.get(id), d) : window.A.Off.addDate(d)), { id: book2, d: first, who });
        await until(a, 'moved', (arg) => window.A.S.books.get(arg.id).wirds[0].start !== arg.d, { id: book2, d: first });
        const mid = await wirds(a, book2);
        assert(mid[0][1] > first, `${who}: the first portion didn't move: ${JSON.stringify(mid[0])}`);
        await a.evaluate(({ id, d, who }) => (who === 'book' ? window.A.Off.removeBookDate(window.A.S.books.get(id), d) : window.A.Off.removeDate(d)), { id: book2, d: first, who });
        await until(a, 'back', (arg) => window.A.S.books.get(arg.id).wirds[0].start === arg.d, { id: book2, d: first });
        const back = await a.evaluate((id) => window.A.S.books.get(id).wirds.map((w) => [w.start, w.due, w.start0 || '']), book2);
        assert(JSON.stringify(back.map((w) => [w[0], w[1]])) === JSON.stringify(plan), `${who}: not back:\n${JSON.stringify(back)}\nvs ${JSON.stringify(plan)}`);
        assert(!back.some((w) => w[2]), `${who}: start0 left behind`);
      }
      return `first portion ${first} → moved → back (book and circle)`;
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
