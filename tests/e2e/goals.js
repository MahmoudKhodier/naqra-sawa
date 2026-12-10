#!/usr/bin/env node
/*
 * Personal motivation on «اليوم»: the finish-date forecast and how it compares with the plan, time estimates
 * (portion, whole book, plan preview), the daily goal that grows and eases, the weekly streak, one-time
 * celebrations of firsts (once, and never for history) and the whole-circle badge — in مصري and English.
 *
 *   node tests/e2e/goals.js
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
    console.log(`FAIL  ${name}\n      ${String((e && e.message) || e).split('\n').slice(0, 6).join('\n      ')}`);
  }
}
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
async function until(p, what, fn, arg, timeout = 8000) {
  try {
    await p.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    let extra = '';
    try {
      extra = ' | screen: ' + (await p.evaluate(() => (document.querySelector('#screen') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 300)));
    } catch (x) {}
    throw new Error('timed out waiting for: ' + what + extra);
  }
}
/* Close every sheet that pops up (level-ups, firsts…) until things are quiet; returns the firsts that showed. */
/* `want`: keep waiting (up to maxMs) until that first has shown — on a busy machine the portion's
   celebration can come later than the quiet window (saving progress is debounced). */
async function drain(p, quietMs = 2600, maxMs = 20000, want = '') {
  const firsts = [];
  const t0 = Date.now();
  let quietSince = Date.now();
  while (Date.now() - t0 < maxMs) {
    const k = await p.evaluate(() => {
      const w = document.querySelector('#layers .sheet-wrap.in .sheet');
      if (!w) return null;
      const f = w.querySelector('.first-celeb');
      return { first: f ? f.dataset.first : '', title: w.getAttribute('aria-label') };
    });
    if (k) {
      if (k.first) firsts.push(k.first);
      await p.evaluate(() => {
        const ws = document.querySelectorAll('#layers .sheet-wrap.in');
        const w = ws[ws.length - 1];
        const b = w && (w.querySelector('.sh-body [data-close]') || w.querySelector('.sh-head [data-close]'));
        b && b.click();
      });
      await T(450);
      quietSince = Date.now();
      continue;
    }
    if (Date.now() - quietSince > quietMs && (!want || firsts.includes(want))) break;
    await T(200);
  }
  return firsts;
}
/* Close other sheets (a level-up…) until the given first shows. */
async function waitFirst(p, key, timeout = 10000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const st = await p.evaluate((key) => {
      const ws = document.querySelectorAll('#layers .sheet-wrap.in');
      const w = ws[ws.length - 1];
      if (!w) return 'none';
      if (w.querySelector(`.first-celeb[data-first="${key}"]`)) return 'ok';
      const b = w.querySelector('.sh-head [data-close]');
      b && b.click();
      return 'closed';
    }, key);
    if (st === 'ok') return;
    await T(st === 'closed' ? 450 : 200);
  }
  throw new Error('first not shown: ' + key);
}
const lang = async (p, l) => {
  await p.evaluate((l) => {
    window.A.L.set(l);
    document.getElementById('app').innerHTML = '';
    window.A.V.render(true);
  }, l);
  await T(200);
};
const go = (p, r, o) => p.evaluate(([r, o]) => window.A.V.go(r, o), [r, o || {}]).then(() => T(250));
// book-r3-o20 (owner, round 3): the book card has no forecast pill (`.bp-fc`) and no toast; the forecast itself
// (G.forecast: the day and how it sits with the plan) is still worked out, for the catch-up line in «الأوراد»
const noPill = async (p) => {
  const c = await p.evaluate(() => { const e = document.querySelector('.bp-card'); return [!!document.querySelector('.bp-fc, [data-act="bp-fc"]'), e ? e.innerText.replace(/\s+/g, ' ').trim() : '']; });
  assert(!c[0] && !/هتخلّصه|بدري|بعد آخر الخطة|ستنهيه|مبكرًا|Done on|early/.test(c[1]), 'a forecast on the book card: ' + c[1]);
  return c[1];
};
const fcOf = (p, b) => p.evaluate((b) => { const { G, S, U } = window.A; const f = G.forecast(S.books.get(b)); return f ? { days: U.diffDays(U.today(), f.date), diff: f.diff } : null; }, b);
const text = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/\s+/g, ' ').trim()).join(' | '), sel);
/* Replace my reading days: {offset from today: pages}. */
const setDays = (p, map, extra) =>
  p.evaluate(
    async ([map, extra]) => {
      const { D, U } = window.A;
      const days = {};
      for (const [k, v] of Object.entries(map)) days[/^-?\d+$/.test(k) ? U.addDays(U.today(), +k) : k] = v;
      await D.updateMe(() => Object.assign({ days }, extra || {}));
    },
    [map, extra || null]
  );

/** A setting shown as one button with a menu of choices (V.pick): open it, pick one. */
async function pickOpt(p, act, v) {
  await p.click(`[data-act="pick-open"][data-pk="${act}"]`);
  await p.click(`.menu-sheet .mi[data-v="${v}"]`);
  await new Promise((r) => setTimeout(r, 350));
}
(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const vp = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  let p, q, bookId, site, code;
  try {
    await step('Sign in, make a circle; firsts start out quiet and the goal starts small', async () => {
      const u = await H.newUser(browser, env, 'goals@test.local', vp);
      p = u.page;
      await p.fill('#cn-name', 'حلقة');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'منى');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(p, 'firsts initialised', () => !!(window.A.S.priv && window.A.S.priv.firsts && window.A.S.priv.firsts._since));
      await until(p, 'goal stored', () => ((window.A.S.members.get(window.A.S.me) || {}).goalDaily || {}).pages === 5);
      const f = await drain(p);
      assert(!f.length, 'firsts fired for a new member: ' + f);
      const g = await p.evaluate(() => window.A.G.goalOf());
      assert(g.on && g.pages === 5 && g.have === 0, 'goal: ' + JSON.stringify(g));
      const fz = await p.evaluate(() => Object.keys(window.A.S.priv.firsts));
      assert(fz.length === 1, 'firsts already marked: ' + fz);
    });

    await step('Upload a book; the plan preview shows the day it ends and minutes per portion (the whole book: the book page)', async () => {
      await p.locator('[data-act="add-book"]:visible').first().click();
      await p.setInputFiles('#ab-file', PDF);
      await p.waitForSelector('#ab-form', { timeout: 30000 });
      await p.click('#ab-form button.btn.big');
      await p.waitForSelector('#pl-form', { timeout: 30000 });
      await p.fill('#pl-per', '8');
      await T(200);
      // the minutes per portion sit beside «صفحات كل ورد» (notes-r7-3), the card keeps the day it ends
      const pv = await text(p, '#pl-pv .pv-sum');
      const tip = await text(p, '#pl-per-w [data-pl-hint]');
      assert(pv.includes('نخلّص') && tip.includes('حوالي ١٠ دقايق'), 'preview: ' + pv + ' | ' + tip);
      await H.shot(p, 'goals-plan');
      await p.click('#pl-form .row-btns.end > .btn:last-child');
      await p.waitForFunction(() => [...window.A.S.books.values()].some((b) => (b.wirds || []).length === 5));
      bookId = await p.evaluate(() => [...window.A.S.books.values()][0].id);
      await drain(p);
      return pv;
    });

    await step('Estimates on «اليوم» and the book page (1.2 min a page until there is reading time)', async () => {
      await go(p, 'home');
      const sub = await text(p, '.hero .hi-sub');
      // climb 52 r2: the card says the pages left only; the time is in the portion's sheet, the book page and the plan
      assert(sub.includes('فاضل ٨ صفحات') && !/حوالي/.test(sub), 'hero: ' + sub);
      assert(!(await p.$('.fcast')), 'a forecast without enough data');
      await go(p, 'book-' + bookId);
      const bt = await text(p, '.bp-time');
      assert(bt.includes('الكتاب كله ٥٠ دقيقة'), 'book page: ' + bt);
      // the portion's time is in its sheet (today's gold tile in the calendar opens it; the list is gone, owner 2026-12-08)
      await p.click('.wcal .wc-c.cur');
      await p.waitForSelector('.wsheet .ws-prog small');
      const pt = await text(p, '.wsheet .ws-prog small');
      assert(pt.includes('١٠ دقايق للورد'), 'portion sheet: ' + pt); // book-fix-2: the time says of what
      for (let i = 0; i < 5 && (await p.$('.sheet-wrap')); i++) await p.keyboard.press('Escape').then(() => T(250));
      const n = await p.evaluate(() => [window.A.G.minutesFor(8), window.A.G.minutesFor(0), window.A.G.timeText(300), window.A.G.timeText(270), window.A.G.timeText(7)]);
      assert(JSON.stringify(n) === JSON.stringify([10, 0, '٥ ساعات', '٤ ساعات ونص', '٧ دقايق']), 'helpers: ' + JSON.stringify(n));
    });

    await step('Forecast: behind the plan, with the pages a day that catch up (earlier days are history: no party)', async () => {
      await setDays(p, { '-1': 3, '-3': 3, '-5': 3, '-7': 3, '-9': 3, '-11': 3, '-13': 3 });
      await until(p, 'days in', () => window.A.G.of(window.A.S.me).pages === 21);
      await until(p, 'marked quietly', () => !!window.A.S.priv.firsts.pages10);
      const f = await drain(p);
      assert(!f.length, 'history celebrated: ' + JSON.stringify(f));
      // round 36: no «متأخر» on Today's card; behind the plan is said on the book page
      await go(p, 'home');
      assert(!(await p.$('.hero .fcast')), 'a behind-the-plan forecast on the main card');
      await go(p, 'book-' + bookId);
      // the forecast: 24 days from today, 20 past the plan's end; not on the book card (book-r3-o20)
      const fc = await fcOf(p, bookId);
      assert(fc && fc.days === 24 && fc.diff === -20, 'forecast: ' + JSON.stringify(fc));
      const card = await noPill(p);
      assert(!card.includes('متأخر'), 'late on the card: ' + card);
      // the pages a day that catch up: the end of «الأوراد»'s quiet foot (climb 53 P8; was «التقدّم»)
      await p.evaluate((b) => window.A.V.go('book-' + b, { tab: 'plan' }), bookId);
      const cu = await text(p, '.plan-foot .plan-cu');
      assert(cu.includes('٨ صفحات في اليوم تلحقك بالخطة'), 'catch-up in «الأوراد»: ' + cu);
      return JSON.stringify(fc);
    });

    await step('Forecast: ahead of the plan, on neither the main card nor the book card', async () => {
      await p.evaluate(async (b) => {
        const { D, U } = window.A;
        await D.saveProg(b, (c) => ({ seen: U.rangesAdd(c.seen, [1, 2, 3, 4, 5, 6, 7, 8]), last: 8 }));
      }, bookId);
      await setDays(p, { '-1': 20, '-3': 20, '-5': 20, '-7': 20, '-9': 20, '-11': 20, '-13': 20 });
      await until(p, 'days in', () => window.A.G.of(window.A.S.me).pages === 140);
      await drain(p);
      await go(p, 'home');
      const want = await p.evaluate(() => window.A.L.dayShort(window.A.U.addDays(window.A.U.today(), 2)));
      // ahead of the plan is good news for the book page; the main card keeps to one status line
      assert(!(await p.$('.hero .fcast')), 'an ahead-of-plan forecast on the main card');
      await H.shot(p, 'goals-home');
      await go(p, 'book-' + bookId);
      // two days from today, two days before the plan's end; the book card says neither (book-r3-o20)
      const bf = await fcOf(p, bookId);
      assert(bf && bf.days === 2 && bf.diff === 2 && want, 'forecast: ' + JSON.stringify(bf));
      await noPill(p);
      await H.shot(p, 'goals-book');
      await lang(p, 'en');
      await noPill(p);
      const ent = await text(p, '.bp-time');
      // one line (book-r2-14): the time, then the forecast and its pill
      assert(/^.+ left\b|^The whole book: 50 minutes/.test(ent.trim()) && !/ of /.test(ent), 'English time: ' + ent);
      await lang(p, 'ar');
      await noPill(p);
      await lang(p, 'eg');
      return JSON.stringify(bf);
    });

    await step('With reading time, estimates follow my own speed', async () => {
      await p.evaluate(async () => {
        const { D, U } = window.A;
        await D.updateMe(() => ({ secs: { [U.addDays(U.today(), -1)]: 140 * 120 } }));
      });
      await until(p, 'speed', () => Math.round(window.A.G.secsPerPage()) === 120);
      await go(p, 'book-' + bookId);
      const pt = await text(p, '.bp-time');
      // the time left at my own speed (2 minutes a page), said once: no «من …» total (book-r1-2)
      const left = await p.evaluate((b) => { const { G, D, S } = window.A; const bk = S.books.get(b); const sp = G.span(bk); return G.timeText(G.minutesFor(Math.round(sp.n * (1 - G.readPct(bk, D.prog(b)))))); }, bookId);
      assert(/ساعة/.test(left) && pt.includes('فاضل ' + left + ' في الكتاب') && !pt.includes(' من '), 'book page: ' + pt + ' / want ' + left);
      await lang(p, 'en');
      const en = await text(p, '.bp-time');
      assert(/\b(hours?|hr)\b.* left in the book/.test(en), 'English: ' + en); // c53-T19: «2 hr left» on the card's line
      await lang(p, 'eg');
      return pt;
    });

    await step('Hitting the daily goal celebrates once', async () => {
      await go(p, 'home');
      await p.evaluate(() => window.A.D.addPagesToday(5, 0));
      await until(p, 'goal done', () => window.A.G.goalOf().done);
      await until(p, 'celebrated', () => window.A.Goals.hits === 1);
      await until(p, 'toast', () => /هدف النهارده اتحقق/.test((document.getElementById('toasts') || {}).innerText || ''), null, 15000);
      const g = await p.evaluate(() => window.A.G.goalOf());
      assert(g.have === 5 && g.pages === 5, 'goal: ' + JSON.stringify(g));
      await p.evaluate(() => window.A.D.addPagesToday(1, 0));
      await T(1500);
      await drain(p);
      assert((await p.evaluate(() => window.A.Goals.hits)) === 1, 'celebrated twice');
    });

    await step('The goal grows after 5 of 7 days, waits a week, and eases after a bad week; 7 days in a row celebrate once', async () => {
      const ago = (n) => p.evaluate((n) => window.A.U.addDays(window.A.U.today(), n), n);
      await setDays(p, { 0: 6, '-1': 6, '-2': 6, '-3': 2, '-4': 6, '-5': 6, '-6': 6, '-7': 0 }, { goalDaily: { auto: true, pages: 5, at: await ago(-7) } });
      await until(p, 'days in', () => window.A.G.of(window.A.S.me).best >= 7);
      const up = await p.evaluate(() => window.A.Goals.evalGoal(true));
      assert(up && up.dir === 'up' && up.pages === 7 && up.hits === 5, 'up: ' + JSON.stringify(up));
      await until(p, 'stored 7', () => window.A.G.goalOf().pages === 7);
      const f = await drain(p);
      assert(JSON.stringify(f) === '["streak7"]', 'firsts: ' + JSON.stringify(f));
      const again = await p.evaluate(() => window.A.Goals.evalGoal(true));
      assert(again === null, 'changed again within a week: ' + JSON.stringify(again));
      await setDays(p, { 0: 6, '-1': 7, '-2': 1, '-3': 0, '-4': 2, '-5': 0, '-6': 1, '-7': 0 }, { goalDaily: { auto: true, pages: 7, at: await ago(-8) } });
      await until(p, 'days in', () => window.A.G.of(window.A.S.me).pagesToday === 6 && (window.A.S.members.get(window.A.S.me).days || {})[window.A.U.addDays(window.A.U.today(), -2)] === 1);
      const down = await p.evaluate(() => window.A.Goals.evalGoal(true));
      assert(down && down.dir === 'down' && down.pages === 5, 'down: ' + JSON.stringify(down));
      await until(p, 'stored 5', () => window.A.G.goalOf().pages === 5);
      const mid = await p.evaluate(() => window.A.G.goalNext({ on: true, auto: true, pages: 5, at: '2026-01-01' }, { '2026-03-09': 5, '2026-03-08': 9, '2026-03-05': 5, '2026-03-04': 3 }, '2026-03-10'));
      assert(mid === null, 'a so-so week changed the goal: ' + JSON.stringify(mid));
      await drain(p);
    });

    await step('Settings → Reading: daily goal off / number / auto', async () => {
      await go(p, 'settings', { g: 'reading' });
      await pickOpt(p, 'goal-mode', 'num');
      await p.waitForSelector('#set-goal-n');
      await p.fill('#set-goal-n', '12');
      await p.dispatchEvent('#set-goal-n', 'change');
      await until(p, '12 stored', () => window.A.G.goalOf().pages === 12 && !window.A.G.goalOf().auto);
      await until(p, 'row shows 12', () => /١٢/.test(document.querySelector('#set-goal-row').textContent));
      const g = await text(p, '#set-goal-row');
      assert(g.includes('١٢') && !g.includes('بيكبر'), 'fixed goal: ' + g);
      await pickOpt(p, 'goal-mode', 'off');
      await until(p, 'off', () => !window.A.G.goalOf().on);

      await pickOpt(p, 'goal-mode', 'auto');
      await until(p, 'auto', () => window.A.G.goalOf().auto && window.A.G.goalOf().pages === window.A.G.goalStart());
      await p.evaluate(() => document.getElementById('set-goal-row').scrollIntoView({ block: 'center' }));
      await H.shot(p, 'goals-settings');
    });

    await step('Weekly streak: weeks with at least N reading days; HUD and hint', async () => {
      await p.click('[data-act="streak-mode"][data-v="week"]');
      await p.waitForSelector('#set-streak-n');
      const map = await p.evaluate(() => {
        const { U } = window.A;
        const ws = U.weekStart(U.today());
        const m = { [ws]: 4 };
        for (let k = 1; k <= 4; k++) for (const d of [0, 2, 4]) m[U.addDays(ws, -7 * k + d)] = 3;
        return m;
      });
      await setDays(p, map);
      await until(p, 'weeks', () => window.A.G.of(window.A.S.me).weekStreak === 4);
      const s = await p.evaluate(() => {
        const s = window.A.G.of(window.A.S.me);
        return { w: s.weekStreak, b: s.bestWeekStreak, left: s.weekLeft, risk: s.weekAtRisk, daily: s.streak >= 0 };
      });
      assert(s.w === 4 && s.b === 4 && s.left === 2 && s.risk && s.daily, JSON.stringify(s));
      await go(p, 'home');
      const chip = await p.evaluate(() => {
        const c = document.querySelector('.hud .hchip.flame');
        return { t: c.innerText.replace(/\s+/g, ' ').trim(), title: c.title, cls: c.className };
      });
      assert(chip.t === '٤ أسابيع' && chip.title === 'فاضل يومين قراية الأسبوع ده' && /risk/.test(chip.cls), 'HUD: ' + JSON.stringify(chip));
      await H.shot(p, 'goals-weekly');
      await go(p, 'settings', { g: 'reading' });
      await p.selectOption('#set-streak-n', '2');
      await until(p, 'n=2', () => window.A.G.streakPref().n === 2);
      await go(p, 'home');
      assert((await p.$eval('.hud .hchip.flame', (c) => c.title)) === 'فاضل يوم قراية واحد الأسبوع ده', 'n=2 hint');
      await go(p, 'settings', { g: 'reading' });
      await p.selectOption('#set-streak-n', '1');
      await until(p, 'n=1', () => window.A.G.of(window.A.S.me).weekStreak === 5 && !window.A.G.of(window.A.S.me).weekAtRisk);
      await lang(p, 'en');
      await go(p, 'home');
      const en = await p.evaluate(() => {
        const c = document.querySelector('.hud .hchip.flame');
        return c.innerText.replace(/\s+/g, ' ').trim() + ' | ' + c.title;
      });
      assert(en.startsWith('5 weeks') && en.includes('5 weeks in a row with at least 1 reading day'), 'English: ' + en);
      await lang(p, 'eg');
      await go(p, 'settings', { g: 'reading' });
      await p.selectOption('#set-streak-n', '3');
      await p.click('[data-act="streak-mode"][data-v="day"]');
      await until(p, 'daily again', () => window.A.G.streakPref().mode === 'day');
      await go(p, 'home');
      const d = await p.$eval('.hud .hchip.flame', (c) => c.innerText.replace(/\s+/g, ' ').trim());
      const dn = await p.evaluate(() => window.A.G.streakView(window.A.S.me).n);
      // the count and its unit, a zero streak too («٠ يوم»)
      assert(dn ? /يوم$/.test(d) : d === '٠ يوم', 'daily HUD: ' + d + ' (n=' + dn + ')');
      return chip.t;
    });

    await step('Firsts: quote, portion, book (after the finish sheet) — each once', async () => {
      await p.evaluate(async (b) => {
        const { D, S, U } = window.A;
        await D.set(`notes/${D.newId()}`, { b, page: 2, kind: 'quote', text: 'القراءة سفر بلا حقائب.', rect: { x: 0.12, y: 0.3, w: 0.7, h: 0.06 }, by: S.me, at: U.nowIso(), wid: 'w1', likes: {}, replies: {} });
      }, bookId);
      let f = await drain(p, 2600, 20000, 'quote');
      assert(JSON.stringify(f) === '["quote"]', 'quote: ' + JSON.stringify(f));
      await p.evaluate((b) => window.A.D.saveProg(b, (c) => ({ done: Object.assign({}, c.done, { w1: new Date().toISOString() }) })), bookId);
      f = await drain(p, 2600, 20000, 'wird');
      assert(JSON.stringify(f) === '["wird"]', 'portion: ' + JSON.stringify(f));
      await p.evaluate((b) => window.A.V.finishBook(b), bookId);
      await p.waitForSelector('.sheet.celebrate #fin-stars');
      await T(2600);
      assert(!(await p.$('.first-celeb')), 'the first came over the finish sheet');
      await p.evaluate(() => document.querySelector('#fin-stars').closest('.sheet').querySelector('.sh-head [data-close]').click());
      await waitFirst(p, 'book');
      await H.shot(p, 'goals-first');
      f = await drain(p);
      assert(f[0] === 'book' && f.filter((x) => x === 'book').length === 1, 'book: ' + JSON.stringify(f));
    });

    await step('A friend joins: 10 pages today celebrate once; history does not celebrate on the first run', async () => {
      const cid = await p.evaluate(() => window.A.P.circle().id);
      code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      site = env.siteUrl.replace(/\/?$/, '/');
      const u = await H.newUser(browser, env, 'friend@test.local', Object.assign({ url: site + '#join-' + code }, vp));
      q = u.page;
      await q.waitForSelector('#join-name', { timeout: 20000 });
      await q.fill('#join-name', 'سارة');
      await q.click('#join-form button[type=submit]');
      await q.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(q, 'firsts initialised', () => !!(window.A.S.priv && window.A.S.priv.firsts));
      // reading 12 pages today: the first 10 pages celebrate, once
      await q.evaluate(() => window.A.D.addPagesToday(12, 600));
      let f = await drain(q);
      assert(JSON.stringify(f) === '["pages10"]', 'pages10: ' + JSON.stringify(f));
      await q.evaluate(() => window.A.D.addPagesToday(3, 60));
      f = await drain(q);
      assert(!f.length, 'again: ' + JSON.stringify(f));
      // As if this person used the app before firsts existed: pause, build history, forget the firsts, reopen.
      await q.evaluate(async () => {
        const { D, S, U } = window.A;
        S.loaded.myProg = false;
        await D.updateMe(() => ({ days: { [U.addDays(U.today(), -1)]: 12 } }));
        const to = [...S.members.keys()].find((x) => x !== S.me);
        await D.set(`pokes/${D.newId()}`, { to, from: S.me, kind: 'cheer', at: U.nowIso(), b: '', wid: '' });
        await D.privUpdate((cur) => {
          delete cur.firsts;
          return cur;
        });
      });
      await until(q, 'firsts gone', () => !!window.A.S.priv && !window.A.S.priv.firsts);
      await q.reload({ waitUntil: 'load' });
      await q.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(q, 'firsts marked', () => !!(window.A.S.priv && window.A.S.priv.firsts && window.A.S.priv.firsts.pages10 && window.A.S.priv.firsts.cheer));
      f = await drain(q, 3500);
      assert(!f.length, 'history celebrated: ' + f);
      await drain(p);
    });

    await step('Whole-circle days: G.circleFullDays and the «الحلقة كاملة» badge', async () => {
      const days = await p.evaluate(() => Array.from({ length: 7 }, (_, i) => window.A.U.addDays(window.A.U.today(), -60 + i)));
      const mine = await p.evaluate(() => Object.assign({}, window.A.S.members.get(window.A.S.me).days));
      for (const d of days) mine[d] = 2;
      await setDays(p, mine);
      const theirs = { '-61': 3 };
      days.forEach((d, i) => (theirs[d] = i + 1));
      await setDays(q, theirs);
      await until(p, 'circle days', (n) => window.A.G.circleFullDays().length === n, days.length, 10000);
      const r = await p.evaluate(() => {
        const s = window.A.G.of(window.A.S.me);
        const got = s.badges.filter((x) => x.b.g === 'together' && x.got).map((x) => x.b.id);
        return { days: window.A.G.circleFullDays(), n: s.circleFull, got, group: window.A.G.badgeGroups(s).some((g) => g.g === 'together') };
      });
      assert(JSON.stringify(r.days) === JSON.stringify(days), 'days: ' + JSON.stringify(r.days));
      assert(r.n === 7 && JSON.stringify(r.got) === '["together1","together7"]' && r.group, JSON.stringify(r));
      const theirN = await q.evaluate(() => window.A.G.of(window.A.S.me).circleFull);
      assert(theirN === 7, 'friend sees ' + theirN);
      await drain(p);
      return days[0] + ' … ' + days[6];
    });

    await step('English: the first cheer celebrates', async () => {
      await lang(p, 'en');
      await go(p, 'home');
      const to = await q.evaluate(() => window.A.S.me);
      await p.evaluate((to) => window.A.V.poke(to, 'cheer', {}), to);
      await waitFirst(p, 'cheer');
      const t = await text(p, '.sheet.celebrate');
      assert(t.includes('Your first cheer!') && t.includes('A first!'), 'sheet: ' + t);
      await H.shot(p, 'goals-first-en');
      const f = await drain(p);
      assert(JSON.stringify(f) === '["cheer"]', JSON.stringify(f));
      await lang(p, 'eg');
    });

    await step('After a reload nothing celebrates again; every first is remembered', async () => {
      await p.reload({ waitUntil: 'load' });
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      const f = await drain(p, 4000);
      assert(!f.length, 'again: ' + f);
      const keys = await p.evaluate(() => Object.keys(window.A.S.priv.firsts).sort());
      assert(JSON.stringify(keys) === JSON.stringify(['_since', 'book', 'cheer', 'pages10', 'quote', 'streak7', 'wird']), 'remembered: ' + keys);
      return keys.join(', ');
    });

    await step('A celebration’s confetti stays under its sheet: never over the ✕, the title or the buttons (climb 52 r5)', async () => {
      await go(p, 'home');
      await p.evaluate(() => window.A.V.levelUp(9));
      await p.waitForSelector('.sheet-wrap.in .sheet.lvup');
      await T(200);
      const r = await p.evaluate(() => {
        const c = document.querySelector('canvas.confetti');
        const sh = document.querySelector('.sheet.lvup');
        if (!c) return { reduced: matchMedia('(prefers-reduced-motion: reduce)').matches };
        return {
          inWrap: c.parentNode === sh.closest('.sheet-wrap'),
          before: !!(c.compareDocumentPosition(sh) & Node.DOCUMENT_POSITION_FOLLOWING),
          pos: getComputedStyle(sh).position,
          z: getComputedStyle(c).zIndex,
        };
      });
      assert(r.reduced || (r.inWrap && r.before && r.pos !== 'static' && r.z === 'auto'), 'confetti layer: ' + JSON.stringify(r));
      await p.click('.sheet.lvup .celeb > .btn[data-close]');
      await p.waitForSelector('.sheet.lvup', { state: 'detached' });
      return JSON.stringify(r);
    });

    await step('Two devices: a phone that has not caught up never erases today’s pages or a key written elsewhere (fix round 41)', async () => {
      // the second device: the same member in another tab that never hears the live channel (its copy goes stale)
      const p2 = await p.context().newPage();
      await p2.routeWebSocket(/realtime/, () => {});
      await p2.goto(env.siteUrl, { waitUntil: 'load' });
      await p2.waitForSelector('.shell #screen .home', { timeout: 20000 });
      await until(p2, 'p2 loaded and fresh', () => window.A.S.loaded.members && (!window.A.D.fresh || window.A.D.fresh()) && window.A.S.members.has(window.A.S.me), null, 15000);
      const me = await p.evaluate(() => window.A.S.me);
      const today = await p.evaluate(() => window.A.U.today());
      const row = async () => (await env.fake.sql('select data from public.profiles where user_id = $1', [me]))[0].data;
      const d0 = ((await row()).days || {})[today] || 0;
      // the laptop: 10 pages and a key of its own
      await p.evaluate(async () => {
        await window.A.D.addPagesToday(10);
        await window.A.D.updateMe(() => ({ fx41a: 1 }));
      });
      const r1 = await row();
      assert((r1.days || {})[today] === d0 + 10 && r1.fx41a === 1, 'laptop: ' + JSON.stringify([r1.days && r1.days[today], r1.fx41a]));
      await T(800);
      const stale = await p2.evaluate((t) => [((window.A.S.members.get(window.A.S.me).days || {})[t]) || 0, 'fx41a' in window.A.S.members.get(window.A.S.me)], today);
      assert(stale[0] === d0 && !stale[1], 'the second tab heard it (not a stale device): ' + JSON.stringify(stale));
      // the stale phone: 5 pages, then its own key
      await p2.evaluate(async () => {
        await window.A.D.addPagesToday(5, 60);
        await window.A.D.updateMe(() => ({ fx41b: 1 }));
      });
      const r2 = await row();
      assert((r2.days || {})[today] === d0 + 15, `today's pages: ${(r2.days || {})[today]} (want ${d0 + 15})`);
      assert(r2.fx41a === 1 && r2.fx41b === 1, 'keys: ' + JSON.stringify([r2.fx41a, r2.fx41b]));
      const seen = await p2.evaluate((t) => [window.A.S.members.get(window.A.S.me).days[t], window.A.S.members.get(window.A.S.me).fx41a], today);
      assert(seen[0] === d0 + 15 && seen[1] === 1, 'the stale phone now has the server’s row: ' + JSON.stringify(seen));
      await p2.close();
      return `today ${d0} → ${d0 + 15}`;
    });

    await step('Two devices: reading progress saved from a copy that has not caught up keeps the pages and marks saved elsewhere; un-counting and un-marking still take away (fix round 41)', async () => {
      const me = await p.evaluate(() => window.A.S.me);
      const row = async () => ((await env.fake.sql(`select data from public.docs where col = 'prog' and id = $1 and not deleted`, [bookId + '~' + me]))[0] || {}).data || {};
      const ws = await p.evaluate((b) => window.A.G.wirds(window.A.S.books.get(b)).map((w) => ({ id: w.id, from: w.from, to: w.to })), bookId);
      const [w1, w2] = ws;
      // a known start, saved on the laptop: pages 1–2, no marks
      await p.evaluate(async (b) => {
        await window.A.D.saveProg(b, () => ({ seen: [[1, 2]], last: 2, done: {}, doneR: {}, doneP: [] }));
      }, bookId);
      await T(600);
      // the phone: the same member, opened now, never hears the live channel afterwards
      const p2 = await p.context().newPage();
      await p2.routeWebSocket(/realtime/, () => {});
      await p2.goto(env.siteUrl, { waitUntil: 'load' });
      await p2.waitForSelector('.shell #screen .home', { timeout: 20000 });
      await until(p2, 'p2 has my progress', (b) => window.A.S.loaded.prog && (!window.A.D.fresh || window.A.D.fresh()) && JSON.stringify((window.A.D.prog(b) || {}).seen) === '[[1,2]]', bookId, 15000);
      // the laptop reads pages 5–6 and marks portion 1 «خلّصته»
      await p.evaluate(
        async ([b, w]) => {
          const { D, U } = window.A;
          await D.saveProg(b, (c) => ({ seen: U.rangesAdd(c.seen, [5, 6]), last: 6 }));
          await D.saveProg(b, (c) => ({ done: Object.assign({}, c.done, { [w.id]: U.nowIso() }), doneR: Object.assign({}, c.doneR, { [w.id]: [w.from, w.to] }), doneP: U.rangesAdd((c.doneP || []).concat([[w.from, w.to]]), []) }));
        },
        [bookId, w1]
      );
      await T(800);
      const st2 = await p2.evaluate((b) => window.A.D.prog(b), bookId);
      assert(JSON.stringify(st2.seen) === '[[1,2]]' && !(st2.done || {})[w1.id], 'the phone heard it (not a stale device): ' + JSON.stringify(st2));
      // the stale phone reads pages 9–10, the way the reader saves
      await p2.evaluate(async (b) => {
        const { D, U } = window.A;
        await D.saveProg(b, (c) => ({ seen: U.rangesAdd(c.seen, [9, 10]), last: 10 }));
      }, bookId);
      const r1 = await row();
      assert(JSON.stringify(r1.seen) === '[[1,2],[5,6],[9,10]]', 'pages on the server: ' + JSON.stringify(r1.seen) + ' (want [[1,2],[5,6],[9,10]])');
      assert((r1.done || {})[w1.id] && JSON.stringify((r1.doneR || {})[w1.id]) === JSON.stringify([w1.from, w1.to]) && JSON.stringify(r1.doneP) === JSON.stringify([[w1.from, w1.to]]), 'the laptop\'s mark: ' + JSON.stringify([r1.done, r1.doneR, r1.doneP]));
      assert(r1.last === 10 && r1.u === me && r1.b === bookId, 'last/u/b: ' + JSON.stringify([r1.last, r1.u, r1.b]));
      // taking away on purpose: the laptop reads 12–13 and marks portion 2; the phone (stale again) un-counts 1–2 and
      // un-marks portion 1 → only those go
      await p.evaluate(
        async ([b, w]) => {
          const { D, U } = window.A;
          await D.saveProg(b, (c) => ({ seen: U.rangesAdd(c.seen, [12, 13]) }));
          await D.saveProg(b, (c) => ({ done: Object.assign({}, c.done, { [w.id]: U.nowIso() }), doneR: Object.assign({}, c.doneR, { [w.id]: [w.from, w.to] }), doneP: U.rangesAdd((c.doneP || []).concat([[w.from, w.to]]), []) }));
        },
        [bookId, w2]
      );
      await T(800);
      await p2.evaluate(
        async ([b, w]) => {
          const { D, U } = window.A;
          await D.saveProg(b, (c) => ({ seen: U.rangesRemove(c.seen, 1, 2) }));
          await D.saveProg(b, (c) => {
            const done = Object.assign({}, c.done);
            const doneR = Object.assign({}, c.doneR);
            const r = doneR[w.id];
            delete done[w.id];
            delete doneR[w.id];
            return { done, doneR, doneP: r ? U.rangesRemove(c.doneP || [], r[0], r[1]) : c.doneP || [] };
          });
        },
        [bookId, w1]
      );
      const r2 = await row();
      assert(JSON.stringify(r2.seen) === '[[5,6],[9,10],[12,13]]', 'pages after un-counting 1–2: ' + JSON.stringify(r2.seen) + ' (want [[5,6],[9,10],[12,13]])');
      assert(!(r2.done || {})[w1.id] && !(r2.doneR || {})[w1.id] && (r2.done || {})[w2.id] && JSON.stringify(r2.doneP) === JSON.stringify([[w2.from, w2.to]]), 'marks after un-marking portion 1: ' + JSON.stringify([r2.done, r2.doneR, r2.doneP]));
      const loc = await p2.evaluate((b) => window.A.D.prog(b), bookId);
      assert(JSON.stringify(loc.seen) === JSON.stringify(r2.seen) && (loc.done || {})[w2.id], 'the phone now has the server\'s copy: ' + JSON.stringify(loc));
      // a database without the migration: the RPC is missing, the whole doc is written as before
      const SIG = 'public.prog_merge(uuid, text, text, jsonb, jsonb, jsonb, jsonb)';
      await env.fake.sql(`alter function ${SIG} rename to prog_merge_off`);
      await p2.evaluate(async (b) => {
        const { D, U } = window.A;
        await D.saveProg(b, (c) => ({ seen: U.rangesAdd(c.seen, [20]), last: 20 }));
      }, bookId);
      const r3 = await row();
      assert(JSON.stringify(r3.seen) === '[[5,6],[9,10],[12,13],[20,20]]' && r3.last === 20 && (r3.done || {})[w2.id], 'without prog_merge: ' + JSON.stringify(r3));
      await env.fake.sql('alter function public.prog_merge_off(uuid, text, text, jsonb, jsonb, jsonb, jsonb) rename to prog_merge');
      await p2.close();
      return `seen ${JSON.stringify(r2.seen)}, marks ${Object.keys(r2.done || {}).length}`;
    });

    await step('No errors in the console', async () => {
      const errs = [...(p.__errors || []), ...((q && q.__errors) || [])].filter((e) => !/favicon|fonts|404/.test(e));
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
