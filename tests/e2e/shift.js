#!/usr/bin/env node
/*
 * «بداية جديدة للكتاب» (round 36): the whole circle fell behind in a book.
 *   - the rule (G.stalled): fires for this circle, not for one slow member, not for a circle on time, yes for a
 *     circle of one; a member who chose «كمّل مع الحلقة» doesn't hold it back;
 *   - «الأوراد كلها» on Today: the calm suggestion for the planner («ظبّط الخطة» / «سيبها زي ما هي»), the line for
 *     a member; the sheet (portion − / +, the four «نبدأ إمتى؟» chips, the live preview, the notes);
 *   - apply from today: dates, G.behind, Today, the grid, the calendar/list (no 🔄 on the skipped days), «كتبنا»,
 *     the widget, the news and a member's inbox, quests said as they stand, reminders rescheduled on a member's
 *     phone, G.startOf for a «catch» member, XP never drops, an old app's reading of `wirds`; «رجّعها»;
 *   - a week's break from the book's ⋯: G.resting, the strip on Today (planner and member), the calendar/list,
 *     quests, widget, news; «رجّعه دلوقتي»; the plan tools' entry.
 *
 *   node tests/e2e/shift.js        (pictures in tests/e2e/shots/shift, or SHOTS_DIR)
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
const PDF = path.join(H.FIXTURES, 'outline-120.pdf'); // 40 portions of 3 pages
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(__dirname, 'shots', 'shift');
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
    console.log(`FAIL  ${name}\n      ${String((e && e.message) || e).split('\n').slice(0, 6).join('\n      ')}`);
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
/* A picture (the screen, or scrolled so an element is in view); dark too when asked. */
/* Where the marks go on a picture (CSS px), kept in OUT/rects.json for the report's numbered red marks. */
async function rects(p, name, marks) {
  if (!marks || !marks.length) return;
  const got = await p.evaluate((ms) => ms.map(([sel, n]) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const r = e.getBoundingClientRect();
    return { n, r: [r.x, r.y, r.width, r.height] };
  }).filter(Boolean), marks);
  const f = path.join(OUT, 'rects.json');
  const all = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {};
  all[name] = got;
  fs.writeFileSync(f, JSON.stringify(all, null, 1));
}
async function pic(p, name, { sel, dark, toast, marks } = {}) {
  fs.mkdirSync(OUT, { recursive: true });
  // the pictures show the screen, not the passing messages (unless asked)
  await p.evaluate((show) => {
    let st = document.getElementById('shot-quiet');
    if (!st) (st = document.createElement('style')).id = 'shot-quiet', document.head.appendChild(st);
    st.textContent = show ? '' : '.toast, canvas.confetti { display: none !important; }';
  }, !!toast);
  for (const t of dark ? ['light', 'dark'] : ['light']) {
    await setTheme(p, t);
    if (sel) await p.evaluate((s) => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block: 'center' }); }, sel);
    else await p.evaluate(() => window.scrollTo(0, 0));
    await T(350);
    await p.screenshot({ path: path.join(OUT, `${name}${dark ? '-' + t : ''}.png`) });
    await rects(p, `${name}${dark ? '-' + t : ''}`, marks);
  }
  if (dark) await setTheme(p, 'light');
}
/* «الأوراد كلها» on Today: each member's dots (classes) by name. */
const grid = (p) => p.evaluate(() => {
  const out = {};
  const mx = document.querySelector('.rc-mx');
  if (!mx) return null;
  let who = null;
  for (const el of mx.children) {
    if (el.classList.contains('rc-mx-n')) who = (el.querySelector('b') || {}).textContent || '';
    else if (el.classList.contains('rc-mx-c') && who) (out[who] = out[who] || []).push(el.className.replace('rc-mx-c', '').trim() || 'soon');
  }
  return out;
});
const raceAll = async (p) => {
  await closeAll(p);
  await p.evaluate(() => window.A.V.go('home'));
  await p.waitForSelector('.race .rc-tabs');
  // a celebration («مستوى جديد!» for the seeded XP) can open a moment after arriving: close it and tap again
  let ok = false;
  for (let i = 0; i < 4 && !ok; i++) {
    try {
      await p.click('[data-act="race-tab"][data-t="all"]', { timeout: 4000 });
      ok = true;
    } catch (e) {
      await closeAll(p);
    }
  }
  if (!ok) {
    fs.mkdirSync(OUT, { recursive: true });
    await p.screenshot({ path: path.join(OUT, 'debug-race.png') });
    const info = await p.evaluate(() => ({ sheets: window.A.V.sheets.length, layers: document.getElementById('layers').innerHTML.slice(0, 400) }));
    throw new Error('race tab: ' + JSON.stringify(info));
  }
  await p.waitForSelector('.rc-mx');
  await T(250);
};
const books = (p) => p.evaluate(() => window.A.V.go('books'));
/* Everything the app says about the book right now (on that phone). */
const views = (p, id) =>
  p.evaluate((id) => {
    const { G, S, D, U, Widget, Q } = window.A;
    const b = S.books.get(id);
    const w = G.myCurrent(b);
    const late = {};
    for (const u of D.memberIds()) late[D.name(u)] = G.behind(b, u).late.length;
    const wd = Widget && Widget.data ? Widget.data() : null;
    const q = Q && Q.list ? Q.list()[0] : null;
    return { mine: w && w.n, start: w && w.start, group: (G.groupCurrent(b) || {}).n, late, gapToday: G.gapDay(b), resting: G.resting(b), stalled: !!G.stalled(b), widget: wd && wd.line, widgetProgress: wd && wd.progress, quest: q && q.text, questId: q && q.id, today: U.today() };
  }, id);

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, s, bookId, cid, code, uids = {};
  const VP = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, reducedMotion: 'reduce' };
  const ctxs = [];
  const join = async (mail, name) => {
    const U2 = await H.newUser(browser, env, mail, Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, VP));
    ctxs.push(U2.context);
    const q = U2.page;
    await q.waitForSelector('#join-name', { timeout: 20000 });
    await q.fill('#join-name', name);
    await q.click('#join-form button[type=submit]');
    await q.waitForSelector('.shell #screen .home', { timeout: 15000 });
    await q.evaluate(() => { if (window.A.Goals) window.A.Goals.off = true; window.A.V.levelUp = () => {}; }); // no «مستوى جديد!» over the screens (seeded XP)
    uids[name] = await q.evaluate(() => window.A.S.me);
    return q;
  };
  // portions 1..n finished on their day (and any extra ones, finished yesterday), pages read as well
  const readUpTo = (q, n, extra = [], from = null) =>
    q.evaluate(async ([id, n, extra, from]) => {
      const { D, S, G, U } = window.A;
      const ws = G.wirds(S.books.get(id));
      const done = {};
      ws.slice(0, n).forEach((w) => (done[w.id] = new Date(w.due + 'T20:00:00').toISOString()));
      for (const k of extra) done[ws[k - 1].id] = new Date(U.addDays(U.today(), -1) + 'T20:00:00').toISOString();
      const seen = [[1, ws[n - 1].to]].concat(extra.map((k) => [ws[k - 1].from, ws[k - 1].to]));
      await D.saveProg(id, () => Object.assign({ done, seen, last: ws[n - 1].to + 1 }, from ? { from } : {}));
    }, [bookId, n, extra, from]);
  const today = () => a.evaluate(() => window.A.U.today());
  try {
    await step('A circle of four on a 40-portion book: the plan is on portion 27 today, the circle on 16–18', async () => {
      const A = await H.newUser(browser, env, 'sh-owner@test.local', VP);
      a = A.page;
      await a.fill('#cn-name', 'حلقة الكتب');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'محمود');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => { if (window.A.Goals) window.A.Goals.off = true; window.A.V.levelUp = () => {}; }); // no «مستوى جديد!» over the screens (seeded XP)
      uids['محمود'] = await a.evaluate(() => window.A.S.me);
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.fill('#ab-title', 'التاريخ الإسلامي الوجيز');
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '3');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      s = await join('sh-sara@test.local', 'سارة');
      const o = await join('sh-omar@test.local', 'عمر');
      const h = await join('sh-hoda@test.local', 'هدى');
      await env.fake.sql(`update public.circle_members set joined_at = now() - interval '60 days' where circle_id = $1`, [cid]);
      // the plan began 26 days ago, a portion a day: portion 27 is today's
      await a.evaluate(async (id) => {
        const { D, S, U, V } = window.A;
        const b = S.books.get(id);
        const t = U.today();
        const wirds = b.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(t, i - 26), due: U.addDays(t, i - 26) }));
        // (no outline: the test file's English chapter names would only clutter the pictures)
        await D.set(`books/${id}`, Object.assign({}, V.clean(b), { wirds, toc: null, addedAt: new Date(Date.now() - 40 * 864e5).toISOString() }));
      }, bookId);
      for (const q of [a, s, o, h]) {
        await q.reload();
        await q.waitForSelector('.shell #screen', { timeout: 20000 });
        await q.evaluate(() => { if (window.A.Goals) window.A.Goals.off = true; window.A.V.levelUp = () => {}; }); // no «مستوى جديد!» over the screens (seeded XP)
        await until(q, 'the plan on portion 27', (id) => { const b = window.A.S.books.get(id); return b && b.wirds.length === 40 && b.wirds[26].due === window.A.U.today(); }, bookId, 15000);
      }
      // محمود and سارة finished 1–17, عمر 1–16 and 20 (out of order), هدى 1–15 and later chose «كمّل مع الحلقة» at 27
      await readUpTo(a, 17);
      await readUpTo(s, 17);
      await readUpTo(o, 16, [20]);
      await readUpTo(h, 15, [], { k: 'catch', w: 'w27', n: 27, at: new Date().toISOString() });
      await until(a, 'all progress in', (id) => ['done'].every(() => window.A.D.memberIds().every((u) => (window.A.D.prog(id, u) || {}).done)), bookId, 15000);
      await until(a, 'هدى\'s choice in', ([id, u]) => !!((window.A.D.prog(id, u) || {}).from), [bookId, uids['هدى']], 15000);
      for (const q of [o, h]) await q.context().close();
      const v = await views(a, bookId);
      assert(v.group === 27, 'group on ' + v.group);
      assert(v.late['محمود'] === 9 && v.late['سارة'] === 9 && v.late['عمر'] === 9, 'late: ' + JSON.stringify(v.late));
      assert(v.late['هدى'] === 0, 'هدى chose to go on with the circle: ' + v.late['هدى']);
      return JSON.stringify(v.late);
    });

    await step('The rule (G.stalled): here from portion 18; not for one slow member, not on time; yes for a circle of one', async () => {
      const r = await a.evaluate((id) => {
        const { G, S, D } = window.A;
        const b = S.books.get(id);
        const st = G.stalled(b);
        const real = { prog: D.prog, ids: D.memberIds };
        const ws = G.wirds(b);
        const mk = (n, extra = []) => {
          const done = {};
          ws.slice(0, n).forEach((w) => (done[w.id] = new Date(w.due + 'T20:00:00').toISOString()));
          extra.forEach((k) => (done[ws[k - 1].id] = new Date().toISOString()));
          return { done };
        };
        const run = (map) => {
          D.memberIds = () => Object.keys(map);
          D.prog = (bid, u) => map[u];
          try {
            return !!G.stalled(b);
          } finally {
            D.prog = real.prog;
            D.memberIds = real.ids;
          }
        };
        return {
          k: st && st.k, n: st && st.w.n, late: st && st.late, of: st && st.of,
          oneSlow: run({ x1: mk(26), x2: mk(26), x3: mk(26), x4: mk(10) }),
          onTime: run({ x1: mk(26), x2: mk(17), x3: mk(17), x4: mk(17) }),
          aFew: run({ x1: mk(24), x2: mk(24), x3: mk(24) }), // 2 late each: not «well behind»
          twoOfThree: run({ x1: mk(17), x2: mk(17), x3: mk(23) }), // the third is 3 late
          oneOfThree: run({ x1: mk(17), x2: mk(23), x3: mk(23) }),
          solo: run({ x1: mk(17) }),
          soloOnTime: run({ x1: mk(26) }),
        };
      }, bookId);
      assert(r.n === 18 && r.late === 3 && r.of === 3, 'stalled: ' + JSON.stringify(r));
      assert(!r.oneSlow && !r.onTime && !r.aFew && !r.oneOfThree, 'fired where it should not: ' + JSON.stringify(r));
      assert(r.twoOfThree && r.solo && !r.soloOnTime, 'did not fire: ' + JSON.stringify(r));
      return JSON.stringify(r);
    });

    await step('Planner\'s Today: «الأوراد كلها» ends in the calm suggestion (not «فاتهم أوراد»), with «ظبّط الخطة» and «سيبها زي ما هي»', async () => {
      await raceAll(a);
      await a.waitForSelector('.race .fs-sug');
      assert(!(await a.$('.race .rc-missed')), '«فاتهم أوراد» still there');
      const t = await a.textContent('.race .fs-sug');
      assert(/الحلقة كلها متأخرة في الكتاب ده/.test(t) && /محدش خلّص من الورد ١٨ وطالع/.test(t), 'text: ' + t);
      assert(await a.$('.fs-sug [data-act="fresh-open"]') && await a.$('.fs-sug [data-act="fresh-hide"]'), 'buttons');
      const h = await a.$eval('.fs-sug [data-act="fresh-open"]', (e) => e.getBoundingClientRect().height);
      assert(h >= 44, 'button height ' + h);
      const g = await grid(a);
      assert(g['إنت'].slice(17, 26).every((c) => /late/.test(c)), 'red before: ' + g['إنت'].slice(17, 26));
      await pic(a, '01-planner-grid-before', { sel: '.race .fs-sug', marks: [['.race .rc-mx-wrap', 1], ['.race .fs-sug', 2], ['.fs-sug [data-act="fresh-open"]', 3]] });
      await pic(a, '05a-today-before', { marks: [['.hero .tag.late', 1], ['.hero .cu-row', 2]] });
      await closeAll(a);
      await a.evaluate(() => window.A.U.store.set('planView', 'cal'));
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await a.waitForSelector('.wcal');
      await pic(a, '07a-plan-calendar-before', { sel: '.wcal .wc-c.cur', marks: [['.wcal .wc-c.late', 1], ['.wcal .wc-c.cur', 2]] });
      await raceAll(a);
      // «سيبها زي ما هي» hides it on this phone (a week), the grid's own line comes back
      await a.click('.fs-sug [data-act="fresh-hide"]');
      await a.waitForSelector('.race .rc-missed');
      assert(!(await a.$('.race .fs-sug')), 'still shown after «سيبها»');
      await a.evaluate(() => window.A.U.store.set(`freshHide:${window.A.P.circle().id}:${[...window.A.S.books.keys()][0]}`, window.A.U.addDays(window.A.U.today(), -8)));
      await raceAll(a);
      assert(await a.$('.race .fs-sug'), 'not back after a week');
      return t.replace(/\s+/g, ' ').trim();
    });

    await step('A member (سارة) sees the same card with «صاحب الكتاب أو المشرف يقدر يرحّل الخطة للكل.», no buttons', async () => {
      await raceAll(s);
      await s.waitForSelector('.race .fs-sug');
      const t = await s.textContent('.race .fs-sug .fs-ro');
      assert(/صاحب الكتاب أو المشرف يقدر يرحّل الخطة للكل/.test(t), 'line: ' + t);
      assert(!(await s.$('.fs-sug button')), 'a member got a button');
      await pic(s, '02-member-grid-before', { sel: '.race .fs-sug', marks: [['.race .fs-ro', 1]] });
    });

    let xp0;
    await step('The sheet: portion 18 (− / +), «النهارده» chosen, the preview (today, the last day, 9 back on time), the notes', async () => {
      xp0 = await a.evaluate(() => window.A.D.memberIds().map((u) => window.A.G.of(u).xp));
      await a.evaluate(() => window.A.Q && window.A.Q._reset());
      await T(300);
      const q0 = await views(a, bookId);
      // picked as «الحق» portion 18 (kept so for older apps), said about no one book (owner, 2026-12-06)
      const st0 = await a.evaluate((id) => {
        const x = window.A.Q.state().list[0];
        return { k: x.k, w: x.w, w18: window.A.S.books.get(id).wirds[17].id };
      }, bookId);
      assert(st0.k === 'catch' && st0.w === st0.w18, 'stored quest before: ' + JSON.stringify(st0));
      assert(q0.questId === 'catch' && q0.quest === 'خلّص ورد النهارده', 'quest before: ' + q0.quest);
      await a.click('.fs-sug [data-act="fresh-open"]');
      await a.waitForSelector('.fs-sheet .fs-step');
      const w = await a.textContent('.fs-step .fs-w b');
      assert(/الورد ١٨/.test(w), 'portion: ' + w);
      assert(await a.$('.fs-when .chip.on[data-when="today"]'), 'today not chosen');
      const chips = await a.$$eval('.fs-when .chip', (x) => x.map((e) => e.textContent.trim()));
      assert(chips.join('|') === 'النهارده|بكرة|بعد ٣ أيام|استراحة أسبوع', 'chips: ' + chips.join('|'));
      const prev = await a.textContent('.fs-prev');
      assert(/الورد ١٨ هيبقى ورد النهارده/.test(prev), 'p1: ' + prev);
      assert(/آخر يوم في الكتاب: .*\(بدل /.test(prev), 'p2: ' + prev);
      assert(/٩ أوراد متأخرين هيرجعوا على الميعاد للحلقة كلها/.test(prev), 'p3: ' + prev);
      assert(/خلصانة عند ⁨عمر⁩/.test(prev), 'ahead note: ' + prev);
      assert(/لسه قبله: ⁨عمر⁩ \(١٧\)/.test(prev), 'before note: ' + prev);
      assert(await a.$('.fs-sheet .fs-replan'), 'no «تقلّل عدد الصفحات»');
      const last = await a.$eval('.fs-sheet .fs', (e) => e.lastElementChild.querySelector('.btn.full') && e.lastElementChild.textContent.trim());
      assert(/رحّل الخطة دلوقتي/.test(last || ''), 'the sheet does not end in its main button: ' + last);
      await pic(a, '03-sheet-today', { marks: [['.fs-step', 1], ['.fs-when', 2], ['.fs-prev', 3], ['.fs-replan', 4], ['.fs-go', 5]] });
      // − / + move the portion, never past today's
      await a.click('.fs-step [data-k="-1"]');
      assert(/الورد ١٧/.test(await a.textContent('.fs-step .fs-w b')), '−');
      for (let i = 0; i < 10; i++) await a.click('.fs-step [data-k="1"]');
      assert(/الورد ٢٧/.test(await a.textContent('.fs-step .fs-w b')), 'capped at 27: ' + (await a.textContent('.fs-step .fs-w b')));
      assert(await a.$('.fs-step [data-k="1"][disabled]'), '+ still on at today\'s portion');
      for (let i = 0; i < 9; i++) await a.click('.fs-step [data-k="-1"]');
      assert(/الورد ١٨/.test(await a.textContent('.fs-step .fs-w b')), 'back to 18');
      // the break chip: the preview says so
      await a.click('.fs-when [data-when="rest"]');
      const pr = await a.textContent('.fs-prev');
      assert(/استراحة لحد .*والورد ١٨ يبدأ يومها/.test(pr) && /أيام إجازة/.test(pr), 'break preview: ' + pr);
      await pic(a, '04-sheet-break', { dark: true, marks: [['.fs-when [data-when="rest"]', 1], ['.fs-p1', 2], ['.fs-prev .fs-note:last-child', 3]] });
      await a.click('.fs-when [data-when="today"]');
      return prev.replace(/\s+/g, ' ').trim();
    });

    let before, oldEnd, resched0;
    await step('«رحّل الخطة دلوقتي»: portion 18 is today\'s, 17 and before stay, the end moves 9 days; G.behind 0 for those on 18', async () => {
      before = await a.evaluate((id) => window.A.S.books.get(id).wirds.map((w) => Object.assign({}, w)), bookId);
      oldEnd = before[39].due;
      resched0 = await s.evaluate(() => {
        const R = window.A.Remind;
        window.__resched = 0;
        const f = R.reschedule;
        R.reschedule = (...x) => (window.__resched++, f.apply(R, x));
        return 0;
      });
      await a.click('.fs-sheet .fs-go');
      const t = await today();
      await until(a, 'saved', ([id, t]) => window.A.S.books.get(id).wirds[17].start === t, [bookId, t]);
      const ws = await a.evaluate((id) => window.A.S.books.get(id).wirds, bookId);
      assert(ws.slice(0, 17).every((w, i) => w.start === before[i].start && w.due === before[i].due), 'portions before 18 moved');
      assert(ws[17].fresh && ws[17].fresh.by === uids['محمود'] && !ws[17].fresh.rest, 'fresh mark: ' + JSON.stringify(ws[17].fresh));
      assert(ws[39].due > oldEnd, 'end: ' + ws[39].due + ' vs ' + oldEnd);
      const v = await views(a, bookId);
      assert(v.late['محمود'] === 0 && v.late['سارة'] === 0, 'late after: ' + JSON.stringify(v.late));
      assert(v.late['عمر'] === 1 && v.late['هدى'] === 0, 'others: ' + JSON.stringify(v.late));
      assert(v.mine === 18 && v.group === 18 && !v.gapToday && !v.stalled && !v.resting, 'views: ' + JSON.stringify(v));
      const toast = await a.textContent('#toast, .toast').catch(() => '');
      return `end ${oldEnd} → ${ws[39].due}; toast: ${String(toast).trim().slice(0, 60)}`;
    });

    await step('Today after: the card is portion 18 with no «متأخر»; the grid has no red from 18 on and no suggestion; «كتبنا» not late', async () => {
      await raceAll(a);
      assert(!(await a.$('.race .fs-sug')), 'suggestion still there');
      const hw = await a.textContent('.hero .hi-w');
      assert(/الورد ١٨ /.test(hw), 'hero: ' + hw);
      assert(!(await a.$('.hero .tag.late')) && !(await a.$('.hero .cu-row')) && !(await a.$('.hero .hi-gap')), 'late bits on the card');
      const g = await grid(a);
      assert(!g['إنت'].some((c) => /late/.test(c)), 'my row: ' + g['إنت']);
      assert(g['عمر'].filter((c) => /late/.test(c)).length === 1, 'عمر: ' + g['عمر']);
      const foot = await a.textContent('.race .rc-missed'); // one member behind: named on the pill (climb 52 r2)
      assert(/عمر/.test(foot) && !/سارة/.test(foot), 'missed: ' + foot);
      await pic(a, '05-today-after', { marks: [['.hero .hi-w', 1], ['.hero .wpath', 2]] });
      await pic(a, '06-grid-after', { sel: '.race .fs-sug, .race .rc-missed', marks: [['.race .rc-mx-wrap', 1], ['.race .rc-missed', 2]] });
      await closeAll(a);
      await books(a);
      await a.waitForSelector('.screen, #screen');
      await T(400);
      const lib = await a.evaluate(() => document.querySelector('#screen').textContent);
      assert(!/متأخر ٩/.test(lib), '«كتبنا» still says late');
      // the book's «مين وصل فين» (was «التقدّم»): no red dot left for those on 18, one for عمر
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'people' }), bookId);
      await a.waitForSelector('.sheet .rc-sheet');
      if (!(await a.$('.rc-sheet .rc-mx'))) await a.click('.rc-sheet [data-act="race-tab"][data-t="all"]');
      await a.waitForSelector('.rc-sheet .rc-mx');
      const gs = await grid(a);
      const m = Object.fromEntries(Object.entries(gs).map(([n, cs]) => [n, cs.filter((c) => /\blate\b/.test(c)).length]));
      assert(m['سارة'] === 0 && m['عمر'] === 1, '«مين وصل فين»: ' + JSON.stringify(m));
    });

    await step('Plan calendar and list: the skipped days are a calm rest, never 🔄; the key says «استراحة»', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.U.store.set('planView', 'cal'));
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await a.waitForSelector('.wcal');
      const c = await a.evaluate(() => ({ gap: document.querySelectorAll('.wcal .wc-x.gap').length, rest: document.querySelectorAll('.wcal .wc-x.rest').length, key: document.querySelector('.wc-key').textContent }));
      assert(c.gap === 0, '🔄 days: ' + c.gap);
      assert(c.rest >= 8, 'rest days: ' + c.rest);
      assert(/استراحة/.test(c.key) && !/يوم تعويض/.test(c.key), 'key: ' + c.key);
      const old = await a.evaluate((id) => {
        const { G, S, U } = window.A;
        const b = S.books.get(id);
        const ws = b.wirds;
        let gaps = 0;
        for (let d = ws[16].due; d < ws[17].start; d = U.addDays(d, 1)) if (G.gapDay(b, d)) gaps++;
        return gaps;
      }, bookId);
      assert(old === 0, 'G.gapDay on the skipped days: ' + old);
      await pic(a, '07-plan-calendar-after', { sel: '.wcal .wc-c.cur', marks: [['.wcal .wc-x.rest', 1], ['.wcal .wc-c.cur', 2], ['.wc-key', 3]] });
      await a.evaluate(() => { window.A.U.store.set('planView', 'list'); window.A.V.render(); });
      await a.waitForSelector('.wlist');
      assert(!(await a.$('.wlist .wl-off.gap')), 'a 🔄 row in the list');
      await a.evaluate(() => { window.A.U.store.set('planView', 'cal'); window.A.V.render(); });
      return `${c.rest} rest days`;
    });

    await step('News and «الجديد ليك» on سارة\'s phone: «بداية جديدة من الورد ١٨ — آخر يوم بقى …»; her reminders were rescheduled; her Today follows', async () => {
      await until(s, 'the news', () => window.A.V.inboxItems().some((x) => x.kind === 'off' && x.o && x.o.what && x.o.what.k === 'shift'), null, 15000);
      const line = await s.evaluate(() => {
        const x = window.A.V.inboxItems().find((x) => x.kind === 'off' && x.o.what && x.o.what.k === 'shift');
        return window.A.Off.text(x.o);
      });
      assert(/بداية جديدة من الورد ١٨ — آخر يوم بقى .* بدل /.test(line), 'line: ' + line);
      await until(s, 'reminders rescheduled', () => window.__resched > 0, null, 8000);
      const v = await views(s, bookId);
      assert(v.mine === 18 && v.late['سارة'] === 0, 'her views: ' + JSON.stringify(v));
      assert(/الورد ١٨/.test(v.widget || ''), 'widget: ' + v.widget);
      await raceAll(s);
      assert(!(await s.$('.race .fs-sug')), 'her suggestion still there');
      await closeAll(s);
      await s.evaluate(() => window.A.V.go('circle', { seg: 'feed' }));
      await T(800);
      await s.evaluate(() => { const e = [...document.querySelectorAll('#screen *')].find((x) => x.children.length < 4 && /بداية جديدة من الورد/.test(x.textContent)); if (e) e.scrollIntoView({ block: 'center' }); });
      await pic(s, '08-news-line', { marks: [['#screen .feed .ev', 1]] });
      await closeAll(s);
      await s.evaluate(() => window.A.V.openInbox());
      await s.waitForSelector('.sheet-wrap.top .sheet');
      await T(500);
      await pic(s, '08b-inbox-line', { sel: '.sheet-wrap.top .sheet', marks: [['.inbox li:first-child', 1]] });
      await closeAll(s);
      return line;
    });

    await step('Quests say what stands now («خلّص ورد النهارده», no «الحق», counting portion 18\'s pages); هدى (who chose «كمّل مع الحلقة» at 27) is back on 18, not ahead with skips; XP never drops', async () => {
      const v = await views(a, bookId);
      assert(v.quest === 'خلّص ورد النهارده' && v.questId === 'catch', 'quest: ' + v.quest);
      const qn = await a.evaluate((id) => {
        const q = window.A.Q.list()[0];
        const w = window.A.S.books.get(id).wirds[17];
        return { need: q.need, pages: w.to - w.from + 1, read: q.act && q.act.read };
      }, bookId);
      assert(qn.need === qn.pages && qn.read === bookId, 'its count / tap: ' + JSON.stringify(qn));
      const st = await a.evaluate(([id, u]) => {
        const { G, S } = window.A;
        const b = S.books.get(id);
        return { s: G.startOf(b, u), cur: (G.myCurrent(b, u) || {}).n, w17: G.wirdStatus(b, b.wirds[16], u), w18: G.wirdStatus(b, b.wirds[17], u) };
      }, [bookId, uids['هدى']]);
      assert(st.s.i === 17 && st.cur === 18, 'هدى: ' + JSON.stringify(st));
      assert(st.w17 === 'skip' && st.w18 === 'now', 'هدى statuses: ' + JSON.stringify(st));
      const xp1 = await a.evaluate(() => window.A.D.memberIds().map((u) => window.A.G.of(u).xp));
      assert(xp1.every((x, i) => x >= xp0[i]), 'XP dropped: ' + xp0 + ' → ' + xp1);
      return JSON.stringify(st) + ' xp ' + xp0 + ' → ' + xp1;
    });

    await step('An older app reading `wirds` as it always did: portion 18 today, nobody on 18 is late, dates in order', async () => {
      const rows = await env.fake.sql(`select data from public.docs where circle_id = $1 and col = 'books' and id = $2`, [cid, bookId]);
      const ws = rows[0].data.wirds;
      const t = await today();
      // the old app: group current = the first portion not yet due; late = due before today and not done
      const grp = ws.find((w) => t <= w.due);
      assert(grp.n === 18, 'old app group: ' + grp.n);
      for (let i = 1; i < ws.length; i++) assert(ws[i].start > ws[i - 1].due && ws[i].due >= ws[i].start, 'order at ' + i);
      const prog = await env.fake.sql(`select data from public.docs where circle_id = $1 and col = 'prog' and id = $2`, [cid, bookId + '~' + uids['سارة']]);
      const done = prog[0].data.done || {};
      const late = ws.filter((w) => !done[w.id] && w.due < t).length;
      assert(late === 0, 'old app late for سارة: ' + late);
      return `fields on 18: ${Object.keys(ws[17]).join(',')}`;
    });

    await step('«رجّعها» puts the dates back (no fresh mark), deletes the news line; the suggestion comes back', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.actions['plan-undo']());
      await until(a, 'undone', ([id, d]) => window.A.S.books.get(id).wirds[17].start === d, [bookId, before[17].start]);
      const ws = await a.evaluate((id) => window.A.S.books.get(id).wirds, bookId);
      assert(!ws[17].fresh && ws[39].due === oldEnd, 'not as it was');
      await until(s, 'news gone for her', () => !window.A.V.inboxItems().some((x) => x.kind === 'off' && x.o.what && x.o.what.k === 'shift'), null, 15000);
      await raceAll(a);
      assert(await a.$('.race .fs-sug'), 'suggestion not back');
    });

    await step('A week\'s break from the book\'s ⋯ «بداية جديدة للكتاب»: 18 starts after the week, the book rests (G.resting), news says so', async () => {
      await closeAll(a);
      await a.evaluate((id) => window.A.V.go('book-' + id), bookId);
      await a.click('[data-act="book-menu"]');
      await a.waitForSelector('.menu-sheet .mi');
      const item = a.locator('.menu-sheet .mi', { hasText: 'بداية جديدة' });
      assert(await item.count(), 'no menu item');
      await item.first().click();
      await a.waitForSelector('.fs-sheet .fs-when');
      await a.click('.fs-when [data-when="rest"]');
      await T(150);
      await a.click('.fs-sheet .fs-go');
      const back = await a.evaluate(() => window.A.G.nextOn(window.A.U.addDays(window.A.U.today(), 7)));
      await until(a, 'saved', ([id, d]) => window.A.S.books.get(id).wirds[17].start === d, [bookId, back]);
      const v = await views(a, bookId);
      assert(v.resting && v.resting.until === back && v.resting.rest === 1 && v.resting.w.n === 18, 'resting: ' + JSON.stringify(v.resting));
      assert(!v.gapToday && !v.stalled, 'views: ' + JSON.stringify(v));
      assert(v.late['محمود'] === 0 && v.late['سارة'] === 0, 'late: ' + JSON.stringify(v.late));
      assert(/استراحة/.test(v.widgetProgress || ''), 'widget: ' + v.widgetProgress);
      await until(a, 'the news line', () => [...window.A.S.offs.values()].some((o) => o.what && o.what.k === 'shift' && o.what.rest), null, 8000);
      const line = await a.evaluate(() => window.A.Off.text([...window.A.S.offs.values()].find((o) => o.what && o.what.k === 'shift' && o.what.rest)));
      assert(/استراحة لحد .*، وبعدها بداية جديدة من الورد ١٨/.test(line), 'news: ' + line);
      return line;
    });

    await step('Resting on Today: the strip above «مين وصل فين» (planner: «رجّعه دلوقتي»; member: none); no 🔄 line; quests ask for pages, not the portion', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.rest-strip');
      const t = await a.textContent('.rest-strip');
      assert(/الكتاب في استراحة لحد/.test(t) && /الورد ١٨ بيبدأ يومها/.test(t), 'strip: ' + t);
      assert(await a.$('.rest-strip [data-act="rest-back"]'), 'no «رجّعه دلوقتي»');
      assert(!(await a.$('.hero .hi-gap')), 'a 🔄 line');
      const hs = await a.textContent('.hero .hi-st');
      assert(/استراحة لحد/.test(hs) && !/قدامك/.test(hs), 'card line: ' + hs);
      await a.evaluate(() => window.A.Q._reset());
      await T(300);
      const v = await views(a, bookId);
      assert(v.questId === 'read', 'quest: ' + v.questId + ' ' + v.quest);
      await pic(a, '09-break-today', { sel: '.rest-strip', dark: true, marks: [['.rest-strip', 1], ['.rest-strip [data-act="rest-back"]', 2]] });
      await until(s, 'her copy', ([id]) => !!window.A.G.resting(window.A.S.books.get(id)), [bookId], 15000);
      await closeAll(s);
      await s.evaluate(() => window.A.V.go('home'));
      await s.waitForSelector('.rest-strip');
      assert(!(await s.$('.rest-strip button')), 'a member got «رجّعه»');
      await pic(s, '10-break-today-member', { sel: '.rest-strip', marks: [['.rest-strip', 1]] });
      return t.replace(/\s+/g, ' ').trim();
    });

    await step('Resting in the plan: today is a rest day (tinted, not 🔄), the list has one «استراحة» row', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.U.store.set('planView', 'cal'));
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      const t = await today();
      await a.waitForSelector(`.wcal .wc-x.rest[data-d="${t}"]`);
      assert(!(await a.$('.wcal .wc-x.gap')), '🔄 in the calendar');
      await pic(a, '11-break-calendar', { sel: `.wcal .wc-x.rest[data-d="${t}"]`, marks: [[`.wcal .wc-x.rest[data-d="${t}"]`, 1], ['.wcal .wc-c.cur, .wcal .wc-c[data-w="w18"]', 2]] });
      await a.evaluate(() => { window.A.U.store.set('planView', 'list'); window.A.V.render(); });
      await a.waitForSelector('.wlist .wl-off.rest');
      const n = await a.$$eval('.wlist .wl-off.rest', (x) => x.length);
      assert(n === 1 && !(await a.$('.wlist .wl-off.gap')), 'rows: ' + n);
      await a.evaluate(() => { window.A.U.store.set('planView', 'cal'); window.A.V.render(); });
    });

    await step('«رجّعه دلوقتي»: 18 is today\'s again, the book no longer rests, a news line «رجعنا للكتاب»', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('home'));
      await a.click('.rest-strip [data-act="rest-back"]');
      const t = await today();
      await until(a, 'back', ([id, t]) => window.A.S.books.get(id).wirds[17].start === t, [bookId, t]);
      const v = await views(a, bookId);
      assert(!v.resting && v.mine === 18, 'views: ' + JSON.stringify(v));
      await until(a, 'news', () => [...window.A.S.offs.values()].some((o) => o.what && o.what.back), null, 8000);
      await a.waitForFunction(() => !document.querySelector('.rest-strip'));
    });

    await step('Also in a portion\'s plan tools: «بداية جديدة من هنا» opens the sheet on that portion; a member has no entry', async () => {
      await closeAll(a);
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await a.click('.wcal .wc-c:not(.cont)[data-w="w20"]');
      await a.waitForSelector('.ws-more summary');
      await a.click('.ws-more summary');
      await a.click('[data-act="fresh-start"]');
      await a.waitForSelector('.fs-sheet .fs-step');
      const w = await a.textContent('.fs-step .fs-w b');
      assert(/الورد ١٨/.test(w), 'opened on: ' + w); // 20 isn't due yet: capped at today's (18)
      await closeAll(a);
      await closeAll(s);
      await s.evaluate((id) => window.A.V.go('book-' + id), bookId);
      await s.click('[data-act="book-menu"]');
      await s.waitForSelector('.menu-sheet .mi');
      assert(!(await s.locator('.menu-sheet .mi', { hasText: 'بداية جديدة' }).count()), 'a member has the menu item');
      const priv = await s.evaluate(() => window.A.G.stalled({ id: 'my-x', wirds: [] }) === null && !window.A.V.canPlan({ id: 'my-x', addedBy: window.A.S.me }));
      assert(priv, 'private book');
      await closeAll(s);
      return w;
    });

    const errs = [a, s].flatMap((p) => (p.__errors || []).filter((e) => !/favicon|ERR_|net::|Failed to load resource/.test(String(e))));
    await step('No page errors', async () => {
      assert(!errs.length, errs.slice(0, 5).join('\n'));
    });
  } finally {
    await browser.close().catch(() => {});
    await env.stop();
  }
  const pass = results.filter((r) => r === 'PASS').length;
  console.log(`\n==== shift: ${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})();
