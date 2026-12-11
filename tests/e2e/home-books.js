#!/usr/bin/env node
/*
 * «اليوم» with several books (round 35, the owner's pick «رف فوق الكارت») and the five small fixes:
 *   - the strip of book tabs: hidden with one book in total; shown with two; my private books in progress join it
 *     (a lock on the tab, their own card: «لوحدي», ٪, one read button, no path / late row / race); a tap switches the
 *     card and «مين وصل فين» in place; the pick is kept on this phone, back to the book due first when it ends;
 *   - F1 the calm card (round 36, Neon's «خطوتك دلوقتي» + Fable's whole-book bar: no «متأخر» and no red on it,
 *     three lines beside the cover, the «فاضل» line counts this portion only, the bar (today-o-2: no «N ورد ورا ضهرك» under it, only «✓ مع الحلقة» when I am), one calm
 *     row «الحلقة في الورد N • خطة اللحاق ›» that opens the sheet with the count and what left the card;
 *     «الخطة في الورد N» when the whole circle is behind the plan; ⚡ on the late book's tab); F2 «كتبنا» says late in portions; F3 «الأوراد كلها» opens with the current
 *     portion near the far edge; F4 the numbers over the grid are inside it; F5 «مين وصل فين» names its book.
 *
 *   node tests/e2e/home-books.js          (pictures in tests/e2e/shots/home-books, or SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'home-books');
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
const home = async (p) => {
  await closeAll(p);
  await p.evaluate(() => window.A.V.go('home'));
  await p.waitForSelector('#screen .home');
  await T(700);
  await closeAll(p); // a badge or celebration that came by itself
};
const txt = (p, sel) => p.evaluate((s) => ((document.querySelector(s) || {}).textContent || '').replace(/\s+/g, ' ').trim(), sel);
async function pic(p, name, sel) {
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, name + '.png');
  if (sel) await p.locator(sel).first().screenshot({ path: file });
  else await p.screenshot({ path: file });
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, s, B1, B2, P1, P2, cid;
  const VP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  try {
    await step('One book in total: no strip, the card alone, «مين وصل فين» names no book', async () => {
      const A = await H.newUser(browser, env, 'hb-owner@test.local', VP);
      a = A.page;
      await a.fill('#cn-name', 'حلقة الكتب');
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
      B1 = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const U2 = await H.newUser(browser, env, 'hb-sara@test.local', Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, VP));
      s = U2.page;
      await s.waitForSelector('#join-name', { timeout: 20000 });
      await s.fill('#join-name', 'سارة');
      await s.click('#join-form button[type=submit]');
      await s.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await s.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      // the plan began 6 days ago: today is portion 7, I'm on portion 3 (4 late, 2 pages read of it); سارة on time
      await a.evaluate(async (id) => {
        const { D, S, U, V } = window.A;
        const b = S.books.get(id);
        const t = U.today();
        const wirds = b.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(t, i - 6), due: U.addDays(t, i - 6) }));
        await D.set(`books/${id}`, Object.assign({}, V.clean(b), { wirds }));
      }, B1);
      await until(a, 'plan moved', (id) => window.A.S.books.get(id).wirds[6].due === window.A.U.today(), B1);
      await a.evaluate(async (id) => {
        const { D, S, G } = window.A;
        const ws = G.wirds(S.books.get(id));
        const done = {};
        ws.slice(0, 2).forEach((w) => (done[w.id] = new Date(w.due + 'T20:00:00').toISOString()));
        await D.saveProg(id, () => ({ done, seen: [[1, ws[1].to + 2]], last: ws[1].to + 3 }));
      }, B1);
      await until(s, 'book on سارة\'s phone', (id) => (window.A.S.books.get(id) || {}).wirds && window.A.S.books.get(id).wirds[6].due === window.A.U.today(), B1);
      await s.evaluate(async (id) => {
        const { D, S, G } = window.A;
        const ws = G.wirds(S.books.get(id));
        const done = {};
        ws.slice(0, 6).forEach((w) => (done[w.id] = new Date(w.due + 'T20:00:00').toISOString()));
        await D.saveProg(id, () => ({ done, seen: [[1, ws[5].to]], last: ws[5].to + 1 }));
      }, B1);
      await until(a, 'سارة\'s progress', (id) => !!window.A.D.prog(id, [...window.A.S.members.keys()].find((u) => u !== window.A.S.me)), B1);
      await home(a);
      assert(await a.$('.hero'), 'no card');
      assert(!(await a.$('.hb-tabs')), 'a strip with one book');
      assert(await a.$('.race'), 'no race card');
      assert(!(await a.$('.race .rc-book')), 'the race names its book with one book being read');
      await pic(a, 'one-book');
    });

    await step('Round 36: no «متأخر» and no red on the late card; three lines; the bar; one calm row opens «خطة اللحاق» with the count', async () => {
      const t = await txt(a, '.hero');
      assert(!/متأخر/.test(t), '«متأخر» on the card: ' + t);
      assert(!(await a.$('.hero .tag.late')) && !(await a.$('.hero .tag')), 'a tag on the card');
      // nothing red on the card: no element whose text, background or border takes the red
      const red = await a.evaluate(() => {
        const probe = document.createElement('i');
        probe.style.color = 'var(--rubric)';
        document.body.appendChild(probe);
        const rub = getComputedStyle(probe).color;
        probe.style.color = 'var(--rubric-t)';
        const rubT = getComputedStyle(probe).color;
        probe.remove();
        const bad = [];
        for (const el of [document.querySelector('.hero'), ...document.querySelectorAll('.hero *')]) {
          const cs = getComputedStyle(el);
          for (const k of ['color', 'backgroundColor', 'borderTopColor']) if (cs[k] === rub || cs[k] === rubT) bad.push(el.className + ' ' + k);
          if (/rubric/.test(el.className)) bad.push(el.className);
        }
        return bad;
      });
      assert(!red.length, 'red on the card: ' + red.slice(0, 4).join(' | '));
      // beside the cover: the title, «الورد ٣ • ص ٩–١٢» with a quiet ٪ chip, ONE status line (this portion only)
      // climb 52 r2: the ٪ chip is the book's: it sits at the end of the whole-book bar, not on the portion's line
      assert(/^الورد ٣ • ص ٩–١٢$/.test(await txt(a, '.hero .hi-w')) && (await a.$('.hero .wbar .pct-chip')), 'portion line: ' + (await txt(a, '.hero .hi-w')));
      const st = await txt(a, '.hero .hi-st');
      // portion 3 is pages 9–12, pages 9–10 read: 2 left (not the 16+ pages of the 4 late portions)
      assert(/فاضل صفحتين/.test(st) && !/تلحق/.test(st), 'status line: ' + st);
      assert(!(await a.$('.hero .hi-hd')) && !(await a.$('.hero .fcast')), 'a chapter or forecast line on the card');
      // the whole-book bar instead of the dots: 2 of 10 done, my mark, the circle's mark at portion 7
      assert(!(await a.$('.hero .wpath')) && !(await a.$('.hero .wp-n')), 'the dots are still there');
      const bar = await a.evaluate(() => {
        const q = (s) => document.querySelector(s);
        return { cap: (q('.hero .wbar .wb-cap') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim(), fill: q('.hero .wb-fill').style.width, me: !!q('.hero .wb-me .av'), flag: (q('.hero .wb-o') || { style: { getPropertyValue: () => '' } }).style.getPropertyValue('--x'), faces: document.querySelectorAll('.hero .wb-o .av').length, flagOld: !!q('.hero .wb-flag'), go: q('.hero .wbar').dataset.go, label: q('.hero .wbar').getAttribute('aria-label') };
      });
      // today-o-2 (owner): no «وردين ورا ضهرك» under the bar, and behind the circle no «مع الحلقة» either: no row at all
      assert(bar.cap === '' && !(await a.$('.hero .wb-cap')), 'bar caption: ' + bar.cap);
      // the others on the bar, each at their portion (owner, 2026-12-01; was one 👥 mark): سارة on portion 7
      // owner, 2026-12-08: the green is the pages read (G.readPct, the ٪ chip): 2 portions done and 2 pages of the third
      assert(bar.fill === '25%' && /٢٥/.test(await txt(a, '.hero .wbar .pct-chip')) && bar.me && bar.flag === '60%' && bar.faces === 1 && !bar.flagOld && bar.go === 'book-' + B1, 'bar: ' + JSON.stringify(bar));
      assert(/الحلقة في الورد ٧/.test(bar.label), 'bar label: ' + bar.label);
      assert(!(await a.$('.hero .catchup')) && !(await a.$('.hero .hi-slow')), 'the pink box or the catch-up line is still on the card');
      assert(!(await a.$('.hero .cu-row [data-act="read"]')), 'a button that moved is still on the card');
      const row = await txt(a, '.hero .cu-row');
      assert(/^الحلقة في الورد ٧/.test(row) && /خطة اللحاق/.test(row) && !/بس النهارده/.test(row), 'row: ' + row);
      // the row sits under «خلّصته / مستعجل؟»
      const order = await a.evaluate(() => document.querySelector('.hero .cu-row').getBoundingClientRect().top > document.querySelector('.hero .hero-more').getBoundingClientRect().bottom - 1);
      assert(order, 'the row is above «خلّصته / مستعجل؟»');
      const h = await a.evaluate(() => document.querySelector('.hero .cu-row').getBoundingClientRect().height);
      assert(h >= 44, 'row height ' + h);
      await pic(a, 'f1-card', '.hero');
      // a tap on the bar opens the book page, as the dots did
      await a.click('.hero .wbar');
      await until(a, 'book page', (id) => window.A.V.state.route === 'book-' + id, B1);
      await home(a);
      await a.click('.hero .cu-row');
      await a.waitForSelector('.sheet .cu');
      const sh = await txt(a, '.sheet .cu');
      // what left the card: the count first (the 4 late portions' unread pages: 2 + 4 + 4 + 4)
      // today-r3-9: the time with no «حوالي» («(١٤ صفحة • ٢٥ دقيقة)»)
      assert(/^فاضلك ٤ أوراد \(١٤ صفحة • (?!حوالي)[^)]+\) عشان تلحق الحلقة في الورد ٧ /.test(sh), 'sheet lead: ' + sh.slice(0, 140));
      assert(/لو قريت (وردين|٣ أوراد) في اليوم هتلحقهم/.test(sh), 'no «لو قريت وردين…» in the sheet');
      assert(/اقرا ١٠ صفحات بس النهارده/.test(sh) && !/وانت كده بتقرّب|اختار السرعة|ده بيحسب الصفحات/.test(sh), 'no small step in the sheet');
      // today-r2-11: the count is said once, on the line; the button is «يلا»
      assert(/^\s*يلا\s*$/.test(await txt(a, '.sheet .cu .cu-step [data-act="read"]')), 'no «يلا» button in the small step');
      // owner, 2026-12-10: no «كمّل مع الحلقة من النهارده» any more, however late
      assert(!(await a.$('.sheet .cu .cu-with')) && !/كمّل مع الحلقة/.test(sh), '«كمّل مع الحلقة» in the sheet (4 late)');
      assert(/ابدأ من الورد ٣/.test(await txt(a, '.sheet .cu .cu-btns .btn.big')), 'main button');
      await pic(a, 'f1-sheet', '.sheet');
      // «يلا» (the small step's button) opens the book at my place in portion 3
      await a.click('.sheet .cu .cu-step [data-act="read"]');
      await until(a, 'reader open', () => window.A.R.isOpen(), null, 20000);
      await a.evaluate(() => window.A.R.close(true));
      await T(400);
      return `${st} | ${bar.cap} | ${row}`;
    });

    await step('Round 36: the whole circle behind the plan — the row and the sheet say «الخطة في الورد ٧», the bar marks where they are', async () => {
      // سارة starts again from the first portion (2 pages read): the circle (her and me) is 4+ portions behind the plan
      await s.evaluate(async (id) => {
        const { D } = window.A;
        await D.saveProg(id, () => ({ done: {}, doneR: {}, doneP: [], seen: [[1, 2]], last: 3 }));
      }, B1);
      await until(a, 'سارة went back', (id) => !Object.keys((window.A.D.prog(id, [...window.A.S.members.keys()].find((u) => u !== window.A.S.me)) || {}).done || {}).length, B1);
      await home(a);
      const row = await txt(a, '.hero .cu-row');
      assert(/^الخطة في الورد ٧/.test(row), 'row: ' + row);
      // سارة's face sits where she really is: on page 3, inside the first portion (by the page, round 42), behind me
      const flag = await a.evaluate(() => ((document.querySelector('.hero .wb-o') || { style: { getPropertyValue: () => '' } }).style.getPropertyValue('--x')));
      assert(parseFloat(flag) > 0 && parseFloat(flag) < 10, 'سارة on the bar: ' + flag + ' / ' + (await a.evaluate(() => document.querySelector('.hero .wbar').outerHTML.slice(0, 400))));
      // climb 52: who is ahead / behind left the card for «مين وصل فين»; the bar's label still says it
      assert(!(await a.$('.hero .wb-who')), 'the who line is still on the card');
      const who = await a.getAttribute('.hero .wbar', 'aria-label');
      assert(/مفيش حد قدامك/.test(who) && /سارة.*وراك/.test(who), 'who in the bar label: ' + who);
      assert(/مع الحلقة$/.test(await txt(a, '.hero .wb-cap')), 'with the circle where it really is: ' + (await txt(a, '.hero .wb-cap')));
      await a.click('.hero .cu-row');
      await a.waitForSelector('.sheet .cu');
      assert(/عشان تلحق الخطة في الورد ٧/.test(await txt(a, '.sheet .cu-lead')), 'sheet lead: ' + (await txt(a, '.sheet .cu-lead')));
      await closeAll(a);
      // back as before
      await s.evaluate(async (id) => {
        const { D, S, G } = window.A;
        const ws = G.wirds(S.books.get(id));
        const done = {};
        ws.slice(0, 6).forEach((w) => (done[w.id] = new Date(w.due + 'T20:00:00').toISOString()));
        const doneR = {};
        ws.slice(0, 6).forEach((w) => (doneR[w.id] = [w.from, w.to]));
        await D.saveProg(id, () => ({ done, doneR, doneP: [[1, ws[5].to]], seen: [[1, ws[5].to]], last: ws[5].to + 1 }));
      }, B1);
      await until(a, 'سارة back on 7', (id) => Object.keys((window.A.D.prog(id, [...window.A.S.members.keys()].find((u) => u !== window.A.S.me)) || {}).done || {}).length === 6, B1);
      return row;
    });

    await step('Round 42: the bar puts people by the page they reached (سارة 3 pages ahead in my portion shows ahead, «⁨سارة⁩ قدامك بـ٣ صفحات»); the book page shows the readers on its bar; the circle ⋯ has «اخرج من الحلقة»', async () => {
      const before = await s.evaluate((id) => JSON.stringify(window.A.D.prog(id) || {}), B1);
      // owner, 2026-12-08: the bar is pages read (G.readPct), so «ahead» is pages read: the end of what I read
      const mine = await a.evaluate((id) => { const { G, S, D } = window.A; const r = G.readRanges(S.books.get(id), D.prog(id)); return { page: r.length ? r[r.length - 1][1] : 0 }; }, B1);
      await s.evaluate(async ([id, page]) => {
        // her marks off: she is 3 pages into my portion, ahead of me only by pages
        await window.A.D.saveProg(id, () => ({ done: {}, doneR: {}, doneP: [], seen: [[1, page]], last: page }));
      }, [B1, mine.page + 3]);
      await until(a, 'سارة moved on', ([id, page]) => (window.A.D.prog(id, [...window.A.S.members.keys()].find((u) => u !== window.A.S.me)) || {}).last === page, [B1, mine.page + 3]);
      await home(a);
      const who = await a.getAttribute('.hero .wbar', 'aria-label');
      const her = await a.evaluate((id) => { const { G, S, D } = window.A; const u = [...S.members.keys()].find((x) => x !== S.me); return { pl: G.readPct(S.books.get(id), D.prog(id, u)), prog: D.prog(id, u), ws: G.wirds(S.books.get(id)).map((w) => [w.from, w.to]) }; }, B1);
      await pic(a, 'r42-bar-ahead', '.hero');
      assert(/سارة.*قدامك بـ٣ صفحات/.test(who), 'who line: ' + who + ' (me ' + JSON.stringify(mine) + ' her ' + JSON.stringify(her) + ')');
      const xs = await a.evaluate(() => ({ me: parseFloat(document.querySelector('.hero .wb-me').style.getPropertyValue('--x')), her: parseFloat(document.querySelector('.hero .wb-o').style.getPropertyValue('--x')) }));
      assert(xs.her > xs.me, 'سارة not ahead on the bar: ' + JSON.stringify(xs));
      await pic(a, 'r42-bar-ahead', '.hero');
      // the book page: no bar on its card (owner, 2026-12-08: «كتبنا» shows it); «مين وصل فين» is the faces pill beside «المجلس»
      await a.evaluate((id) => window.A.V.go('book-' + id), B1);
      await a.waitForSelector('.bp-bar [data-act="book-who"]');
      assert(!(await a.$('.bp-card .bp-track')) && !(await a.$('.bp-card .bp-who')), 'a bar on the book page');
      await pic(a, 'r42-book-page', '.bp-card');
      // the circle ⋯: «اخرج من الحلقة» last, opening the owner's «مين يمسك الحلقة بعدك؟»
      await a.evaluate(() => window.A.V.go('circle'));
      await a.waitForSelector('[data-act="circle-more"]');
      await a.click('[data-act="circle-more"]');
      await a.waitForSelector('.menu-sheet .mi.leave');
      const lastItem = await a.$eval('.menu-sheet .mi:last-child', (e) => e.textContent.trim());
      assert(/اخرج من الحلقة/.test(lastItem), 'last item: ' + lastItem);
      await pic(a, 'r42-circle-menu');
      await a.click('.menu-sheet .mi.leave');
      await a.waitForSelector('.menu-sheet .mi.heir');
      assert(/سارة/.test(await txt(a, '.menu-sheet .mi.heir')), 'heir picker');
      await closeAll(a);
      await s.evaluate(async ([id, p]) => {
        const old = JSON.parse(p);
        await window.A.D.saveProg(id, () => ({ done: old.done || {}, doneR: old.doneR || {}, doneP: old.doneP || [], seen: old.seen || [], last: old.last || 1 }));
      }, [B1, before]);
      await home(a);
      return who + ' | no bar on the book page';
    });

    await step('F2: «كتبنا» says late in portions, as «اليوم» does', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      await a.waitForSelector('.rcard');
      const t = await txt(a, '.rcard .rc-w');
      assert(/متأخر ٤ أوراد/.test(t) && !/يوم/.test(t), '«كتبنا»: ' + t);
      return t;
    });

    await step('Two books: the strip shows, the book due first is the first tab, «مين وصل فين» names its book (F5)', async () => {
      B2 = await a.evaluate(async () => {
        const { D, S, U } = window.A;
        const t = U.today();
        const id = D.newId();
        const wirds = Array.from({ length: 8 }, (_, i) => ({ id: 'w' + (i + 1), n: i + 1, from: i * 10 + 1, to: (i + 1) * 10, start: U.addDays(t, i * 2 - 1), due: U.addDays(t, i * 2 + 1) }));
        await D.set(`books/${id}`, { title: 'اللص والكلاب', author: 'نجيب محفوظ', lang: 'ar', pages: 80, parts: [], cover: null, addedBy: S.me, addedAt: new Date().toISOString(), status: 'reading', wirds });
        return id;
      });
      await until(a, 'second book', (id) => window.A.S.books.has(id), B2);
      await home(a);
      const tabs = await a.$$eval('.hb-tab', (x) => x.map((e) => e.dataset.b));
      assert(tabs.length === 2 && tabs[0] === B1 && tabs[1] === B2, 'tabs: ' + tabs.join());
      assert(await a.$(`.hb-tab.on[data-b="${B1}"]`), 'the first tab is not the chosen one');
      // round 36: the late book's tab has a calm gold ⚡ (no red count); its label still says how many late
      assert(await a.$(`.hb-tab[data-b="${B1}"] .hb-m.pace .ic`) && !(await a.$('.hb-m.late')), 'no ⚡ on the late book');
      assert(/متأخر ٤ أوراد/.test(await a.getAttribute(`.hb-tab[data-b="${B1}"]`, 'aria-label')), 'tab label: ' + (await a.getAttribute(`.hb-tab[data-b="${B1}"]`, 'aria-label')));
      assert(!/[٠-٩0-9]/.test(await txt(a, `.hb-tab[data-b="${B1}"] .hb-m`)), 'a count on the late tab');
      assert(await a.$(`.race[data-b="${B1}"] .rc-book`), 'the race names no book');
      const t1 = await a.evaluate((id) => window.A.S.books.get(id).title, B1);
      assert((await txt(a, '.race .rc-book bdi')) === t1, 'race book: ' + (await txt(a, '.race .rc-book bdi')));
      const box = await a.evaluate(() => [...document.querySelectorAll('.hb-tab')].map((e) => Math.round(e.getBoundingClientRect().height)));
      assert(box.every((h) => h >= 44), 'tab heights ' + box);
      // owner, round 3 of «ui-text»: covers only (no title on the tab; the title is still its name), and a sliver of
      // the next book's card peeks in at the card's left (in Arabic a pull to the right brings it), inside the screen
      const tt = await a.evaluate(() => [...document.querySelectorAll('.hb-tab')].map((e) => { const c = e.cloneNode(true); c.querySelectorAll('.cover').forEach((x) => x.remove()); return c.textContent.trim(); }).join(''));
      assert(!tt && !(await a.$('.hb-tt')), 'words on the tabs: ' + tt);
      assert((await a.getAttribute(`.hb-tab[data-b="${B2}"]`, 'aria-label')).startsWith('اللص والكلاب'), 'tab name: ' + (await a.getAttribute(`.hb-tab[data-b="${B2}"]`, 'aria-label')));
      const pk = await a.evaluate(() => {
        const p = document.querySelector('.hb-deck > .hb-peek.pk-nx');
        const h = document.querySelector('.hb-deck > .hero');
        if (!p || !h) return null;
        const r = p.getBoundingClientRect();
        const c = h.getBoundingClientRect();
        return { l: Math.round(r.left), r: Math.round(r.right), w: Math.round(r.width), hl: Math.round(c.left), cv: !!p.querySelector('.cover'), hid: p.getAttribute('aria-hidden'), sw: document.scrollingElement.scrollWidth, iw: innerWidth };
      });
      assert(pk && pk.l >= 0 && pk.l <= 1 && pk.r <= pk.hl - 4 && pk.w >= 8 && pk.cv && pk.hid === 'true' && pk.sw <= pk.iw + 1, 'the peek: ' + JSON.stringify(pk));
      await pic(a, 'two-books');
    });

    await step('back-where: the book page\'s back pill names where I came from and goes back there: «اليوم» (card, bar) → «‹ اليوم»; a friend from it → «‹ the book» → the book still says «‹ اليوم»; «كتبنا» → «‹ كتبنا»; a fresh load on the book → «‹ كتبنا»', async () => {
      const back = () => a.evaluate(() => {
        const e = document.querySelector('#screen .bp-bar > .back, #screen .profile > .back');
        // the book page's pill keeps its 40px look with a 44px touch area (.bp-bar > .back::after)
        return e ? { t: e.textContent.replace(/\s+/g, ' ').trim(), act: e.dataset.act || '', go: e.dataset.go || '', h: Math.round(e.getBoundingClientRect().height) } : null;
      });
      const onBook = (id) => until(a, 'the book page', (x) => window.A.V.state.route === 'book-' + x && !!document.querySelector('#screen .bp-bar > .back'), id);
      // «اليوم» → the main card's cover → the book; its pill says «اليوم» and goes back there
      await home(a);
      await a.click('.hero .hero-cover');
      await onBook(B1);
      let k = await back();
      assert(k && k.t === 'اليوم' && k.act === 'back-to' && k.h >= 40, 'from Today: ' + JSON.stringify(k));
      await pic(a, 'back-where-from-today', '.bp-bar');
      await a.click('#screen .bp-bar > .back');
      await until(a, 'back on Today', () => window.A.V.state.route === 'home' && !!document.querySelector('#screen .home .hero'));
      assert(await a.$(`.hb-tab.on[data-b="${B1}"]`), 'Today lost its book');
      // the whole-book bar too; then a friend's profile from the book names the book, and the book still names «اليوم»
      await a.click('.hero .wbar');
      await onBook(B1);
      assert((await back()).t === 'اليوم', 'from the bar: ' + JSON.stringify(await back()));
      const t1 = await a.evaluate((id) => window.A.S.books.get(id).title, B1);
      await a.evaluate(() => window.A.V.go('me', { uid: [...window.A.S.members.keys()].find((u) => u !== window.A.S.me) }));
      await a.waitForSelector('#screen .profile > .back');
      k = await back();
      assert(k.t === t1 && k.act === 'back-to', 'a friend from the book: ' + JSON.stringify(k));
      await a.click('#screen .profile > .back');
      await onBook(B1);
      assert((await back()).t === 'اليوم', 'the book after the friend: ' + JSON.stringify(await back()));
      await a.click('#screen .bp-bar > .back');
      await until(a, 'back on Today again', () => window.A.V.state.route === 'home');
      // «كتبنا» → a book → «‹ كتبنا» → «كتبنا» (the book page is not left on the way back)
      await a.click('#nav [data-go="books"]');
      await a.waitForSelector(`#screen [data-go="book-${B1}"]`);
      const tr0 = await a.evaluate(() => window.A.V.trail.map((x) => x.route).join());
      await a.click(`#screen [data-go="book-${B1}"]`);
      await onBook(B1);
      k = await back();
      assert(k.t === 'كتبنا' && k.act === 'back-to', 'from «كتبنا»: ' + JSON.stringify(k));
      await a.click('#screen .bp-bar > .back');
      await until(a, 'back on «كتبنا»', () => window.A.V.state.route === 'books');
      // a step back: the trail is what it was on «كتبنا» (the book page is not left in it, as «‹ كتبنا» used to)
      const tr = await a.evaluate(() => window.A.V.trail.map((x) => x.route).join());
      assert(tr === tr0, 'the trail: ' + tr + ' (was ' + tr0 + ')');
      // English names the screen too
      await a.evaluate(() => window.A.L.set('en'));
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('#screen .home .hero');
      await a.click('.hero .hero-cover');
      await onBook(B1);
      assert((await back()).t === 'Today', 'English: ' + JSON.stringify(await back()));
      await a.evaluate(() => window.A.L.set('eg'));
      // a fresh start on the book's route: nowhere known to go back to → «كتبنا», as before
      await a.evaluate((id) => { location.hash = '#book-' + id; }, B1);
      await a.reload();
      await a.waitForSelector('.shell #screen', { timeout: 20000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await onBook(B1);
      k = await back();
      assert(k.t === 'كتبنا' && k.act === 'back-to', 'a fresh load: ' + JSON.stringify(k));
      await a.click('#screen .bp-bar > .back');
      await until(a, '«كتبنا» after a fresh load', () => window.A.V.state.route === 'books');
      await home(a);
      return 'اليوم / the book / كتبنا / Today / fresh load → كتبنا';
    });

    await step('Private books: one in progress joins the strip with a lock; one not started and one finished do not', async () => {
      [P1, P2] = await a.evaluate(async () => {
        const { D, U } = window.A;
        const ids = ['my-' + U.rid(10), 'my-' + U.rid(10), 'my-' + U.rid(10)];
        const at = new Date(Date.now() - 864e5).toISOString();
        await D.set(D.myBookPath(ids[0]), { title: 'فن اللامبالاة', author: 'مارك مانسون', lang: 'ar', pages: 40, parts: [], cover: null, addedAt: at });
        await D.set(D.myBookPath(ids[1]), { title: 'كتاب لسه ما بدأتهوش', lang: 'ar', pages: 40, parts: [], cover: null, addedAt: at });
        await D.set(D.myBookPath(ids[2]), { title: 'كتاب خلّصته', lang: 'ar', pages: 40, parts: [], cover: null, addedAt: at });
        await D.saveProg(ids[0], () => ({ seen: [[1, 14]], last: 15 }));
        await D.saveProg(ids[2], () => ({ seen: [[1, 40]], last: 40, finished: U.nowIso() }));
        return ids;
      });
      await until(a, 'private books in', (id) => window.A.S.myBooks.size === 3 && !!window.A.D.prog(id), P1);
      await home(a);
      const tabs = await a.$$eval('.hb-tab', (x) => x.map((e) => e.dataset.b));
      assert(tabs.length === 3 && tabs[2] === P1, 'tabs: ' + tabs.join());
      assert(await a.$(`.hb-tab[data-b="${P1}"] .hb-m.my`), 'no lock on the private tab');
      // on the last book the one before peeks in on the other side (the right, in Arabic)
      await a.click(`.hb-tab[data-b="${P1}"]`);
      await until(a, 'on the private book', () => !!document.querySelector('.hero.my-hero') && !!document.querySelector('.hb-peek.pk-pv'));
      await T(300);
      const pv = await a.evaluate(() => { const p = document.querySelector('.hb-peek.pk-pv'); const r = p.getBoundingClientRect(); const c = document.querySelector('.hero').getBoundingClientRect(); return { l: Math.round(r.left), r: Math.round(r.right), hr: Math.round(c.right), iw: innerWidth }; });
      assert(!(await a.$('.hb-peek.pk-nx')) && pv.l >= pv.hr + 4 && pv.r <= pv.iw && pv.r >= pv.iw - 1, 'the peek on the last book: ' + JSON.stringify(pv));
      await a.click(`.hb-tab[data-b="${B1}"]`);
      await until(a, 'back on the first book', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`), B1);
      return tabs.length + ' tabs';
    });

    await step('A tap switches the card and the race in place (no navigation, no scroll jump)', async () => {
      await a.evaluate(() => window.__T0 = window.A.V.state.route);
      const y0 = await a.evaluate(() => { const sc = document.scrollingElement; sc.scrollTop = 40; return sc.scrollTop; });
      await a.click(`.hb-tab[data-b="${B2}"]`);
      await until(a, 'card switched', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`) && /اللص والكلاب/.test(document.querySelector('.hero .book-t').textContent), B2);
      const y1 = await a.evaluate(() => document.scrollingElement.scrollTop);
      assert(Math.abs(y1 - y0) < 2, `scroll moved ${y0} → ${y1}`);
      assert((await a.evaluate(() => window.A.V.state.route)) === 'home', 'navigated away');
      assert(await a.$(`.race[data-b="${B2}"]`), 'the race did not follow');
      assert((await txt(a, '.race .rc-book bdi')) === 'اللص والكلاب', 'race book: ' + (await txt(a, '.race .rc-book bdi')));
      assert(!(await a.$('.hero .tag.late')) && !(await a.$('.hero .cu-row')), 'late things on the book on time');
      // on time (portion 1 of 8, due tomorrow): no row; the bar with nothing done yet says something kind
      // nothing done yet: no caption (or only «مع الحلقة»)
      const cap = (await a.$('.hero .wb-cap')) ? await txt(a, '.hero .wb-cap') : '';
      assert(!/ورا ضهرك/.test(cap), 'bar caption at 0: ' + cap);
      // climb 52: the card's line is one fact, the pages left; when it is due and how long are in the portion's sheet
      const hs = await txt(a, '.hero .hi-st');
      assert(/^فاضل/.test(hs) && !/ميعاده|قدامك|حوالي|•/.test(hs), 'status line: ' + hs);
      // «الأوراد كلها» follows too
      await a.click('[data-act="race-tab"][data-t="all"]');
      await a.waitForSelector(`.race[data-b="${B2}"] .rc-mx`);
      const n = await a.$$eval('.race .rc-mx-h', (x) => x.length);
      assert(n === 8, 'grid portions ' + n);
      await a.click('[data-act="race-tab"][data-t="now"]');
      await T(200);
      await pic(a, 'second-tab');
    });

    await step('owner2-cards: every book\'s card has one skeleton — the button, «خلّصته / مستعجل؟» and the bar sit at the same place with the catch-up line, the catch-up row or neither; those go in one slot under the bar', async () => {
      const at = async (id) => {
        await home(a);
        await a.click(`.hb-tab[data-b="${id}"]`);
        await until(a, 'card switched', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`), id);
        await T(300);
        return a.evaluate(() => {
          const h = document.querySelector('.hb-deck > .hero');
          const top = h.getBoundingClientRect().top;
          const y = (sel) => { const e = h.querySelector(sel); return e ? Math.round(e.getBoundingClientRect().top - top) : null; };
          const bar = h.querySelector(':scope > .wbar');
          const notes = [...h.querySelectorAll(':scope > .hero-note, :scope > .cu-row')];
          return {
            btn: y('.hero-acts .btn'), more: y('.hero-more'), bar: y(':scope > .wbar'), cover: Math.round(h.querySelector('.hero-cover').getBoundingClientRect().height),
            slow: !!h.querySelector('.hi-slow'), row: !!h.querySelector('.cu-row'), meta: !!h.querySelector('.hi-meta'),
            under: !!bar && notes.every((n) => n.getBoundingClientRect().top >= bar.getBoundingClientRect().bottom - 1 && n.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_PRECEDING),
            look: notes.map((n) => { const c = getComputedStyle(n); return [Math.round(n.getBoundingClientRect().height) >= 44, c.borderTopWidth, c.borderRadius].join(); }),
          };
        });
      };
      const row = await at(B1); // behind: the catch-up row
      const plain = await at(B2); // on time: nothing
      // the same late book read «على مهلي»: the line «لو قريت … هتلحقهم …» in place of the row
      await a.evaluate((id) => window.A.D.saveProg(id, { from: { k: 'slow', at: new Date().toISOString() } }), B1);
      await until(a, 'slow saved', (id) => ((window.A.D.prog(id) || {}).from || {}).k === 'slow', B1);
      const slow = await at(B1);
      await pic(a, 'cards-slow', '.hb-deck > .hero');
      await a.evaluate((id) => window.A.D.saveProg(id, { from: null }), B1);
      await until(a, 'slow taken back', (id) => !(window.A.D.prog(id) || {}).from, B1);
      await at(B2); // the steps after this one start on the second book, as the step before left it
      const out = JSON.stringify({ row, plain, slow });
      assert(row.row && !row.slow && slow.slow && !slow.row && !plain.row && !plain.slow, 'states: ' + out);
      assert(!row.meta && !slow.meta && !plain.meta, 'the old slot between the cover and the button is back: ' + out);
      for (const k of ['btn', 'more', 'bar', 'cover']) assert(row[k] === plain[k] && slow[k] === plain[k], `${k} moves between books: ` + out);
      assert(row.under && slow.under, 'the line or the row is not under the bar: ' + out);
      assert(slow.look[0] === row.look[0] && /^true,1px,/.test(slow.look[0]), 'the line and the row look different: ' + out);
      return out;
    });

    await step('A sideways pull on the card switches books (RTL: right = next), no wrap, guards (edge, vertical, a button, the race card), English reverses', async () => {
      const cdp = await a.context().newCDPSession(a);
      const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
      // a pull from (x0, y0) by (dx, dy) in n moves; `mid` looks at the page before the finger lifts
      const pull = async (x0, y0, dx, dy = 0, o = {}) => {
        const n = o.n || 8;
        await touch('touchStart', [{ x: x0, y: y0 }]);
        for (let i = 1; i <= n; i++) {
          await T(o.wait || 20);
          await touch('touchMove', [{ x: Math.round(x0 + (dx * i) / n), y: Math.round(y0 + (dy * i) / n) }]);
        }
        const mid = o.mid ? await a.evaluate(o.mid) : null;
        await touch('touchEnd', []);
        await T(450);
        return mid;
      };
      const card = () => a.evaluate(() => { const r = document.querySelector('.hero').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + 30) }; });
      const on = () => a.evaluate(() => (document.querySelector('.hb-tab.on') || {}).dataset.b);
      const swipe = async (dx, o) => { const c = await card(); return pull(c.x, c.y, dx, 0, o); };
      const wide = () => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth, hbx: document.getElementById('screen').style.getPropertyValue('--hbx'), tf: getComputedStyle(document.querySelector('.hero')).transform });
      await a.evaluate(() => (document.scrollingElement.scrollTop = 0));
      assert((await on()) === B2, 'not starting on the second book');
      // forward: B2 → P1 (the private card); the page is never wider than the screen, during or after
      const y0 = await a.evaluate(() => document.scrollingElement.scrollTop);
      const mid = await swipe(150, { mid: wide });
      assert(mid.sw <= mid.iw + 1 && mid.hbx && mid.tf !== 'none', 'mid-pull: ' + JSON.stringify(mid));
      await until(a, 'on the private book', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`) && !!document.querySelector('.hero.my-hero'), P1);
      const after = await a.evaluate(wide);
      assert(after.sw <= after.iw + 1 && !after.hbx, 'after: ' + JSON.stringify(after));
      assert((await a.evaluate(() => window.A.V.state.route)) === 'home', 'navigated away');
      assert(Math.abs((await a.evaluate(() => document.scrollingElement.scrollTop)) - y0) < 2, 'the page scrolled');
      assert((await a.evaluate((k) => window.A.U.store.get(k), 'homeBook:' + cid)) === P1, 'the pick was not kept');
      // the last book: no wrap; the card springs back
      await swipe(150);
      assert((await on()) === P1, 'wrapped past the last book: ' + (await on()));
      assert(!(await a.evaluate(wide)).hbx, 'the offset stayed after a spring back');
      // back: P1 → B2 → B1, the race follows; the first book: no wrap
      await swipe(-150);
      await until(a, 'back on B2', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`) && !!document.querySelector(`.race[data-b="${id}"]`), B2);
      await swipe(-150);
      await until(a, 'back on B1', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`) && !!document.querySelector(`.race[data-b="${id}"]`), B1);
      await swipe(-150);
      assert((await on()) === B1, 'wrapped past the first book: ' + (await on()));
      // a short slow pull springs back; a vertical drag scrolls (no switch); a pull from the screen's edge does nothing
      await swipe(30, { wait: 60, n: 6 });
      assert((await on()) === B1, 'a 30px pull switched');
      let c = await a.evaluate(() => { const r = document.querySelector('.hero').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(Math.min(r.bottom, innerHeight) - 20) }; });
      await pull(c.x, c.y, 30, -Math.min(200, c.y - 20));
      assert((await on()) === B1, 'a vertical drag switched');
      await a.evaluate(() => (document.scrollingElement.scrollTop = 0));
      await T(200);
      c = await card();
      assert(await a.evaluate((y) => !!(document.elementFromPoint(20, y) || document.body).closest('.hero'), c.y), 'x = 20 is not on the card');
      await pull(20, c.y, 160);
      assert((await on()) === B1, 'a pull from the edge switched');
      // a pull that starts on «يلا نقرأ» switches without opening the reader
      const cta = await a.evaluate(() => { const r = document.querySelector('.hero .cta').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
      await pull(cta.x, cta.y, 140);
      await until(a, 'on B2 from the button', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`), B2);
      await T(400);
      assert(!(await a.evaluate(() => window.A.R.isOpen())), 'the pull on the button opened the reader');
      // a pull that starts on «خلّصته» marks nothing
      const done0 = await a.evaluate((id) => JSON.stringify(((window.A.D.prog(id) || {}).done) || {}), B2);
      const hd = await a.evaluate(() => { const e = document.querySelector('.hero .hero-done'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
      if (hd) {
        await pull(hd.x, hd.y, hd.x > 200 ? -140 : 140);
        await T(300);
        assert((await a.evaluate((id) => JSON.stringify(((window.A.D.prog(id) || {}).done) || {}), B2)) === done0, 'a pull on «خلّصته» marked the portion');
        assert(!(await a.evaluate(() => window.A.V.sheets.length)), 'a pull on «خلّصته» opened something');
        await a.click(`.hb-tab[data-b="${B2}"]`);
        await until(a, 'B2 again', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`), B2);
      }
      // a tap on the button still reads (on B1, the book with a file)
      await a.click(`.hb-tab[data-b="${B1}"]`);
      await until(a, 'B1 for the tap', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`), B1);
      await T(300);
      const cta2 = await a.evaluate(() => { const r = document.querySelector('.hero .cta').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
      await touch('touchStart', [cta2]);
      await T(60);
      await touch('touchEnd', []);
      await until(a, 'reader open from a tap', () => window.A.R.isOpen(), null, 15000);
      await a.evaluate(() => window.A.R.close(true));
      await T(500);
      await home(a);
      // the race card's own swipe changes its tab, not the book
      const rc = await a.evaluate(() => { const p = document.querySelector('.race .rc-pane'); p.scrollIntoView({ block: 'center' }); const r = p.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + Math.min(40, r.height / 2)) }; });
      await T(200);
      const tab0 = await a.evaluate(() => window.A.U.store.get('raceTab', 'now'));
      await pull(rc.x, rc.y, 120);
      const tab1 = await a.evaluate(() => window.A.U.store.get('raceTab', 'now'));
      assert(tab1 !== tab0 && (await on()) === B1, `race swipe: tab ${tab0} → ${tab1}, book ${await on()}`);
      await a.evaluate(() => document.querySelector('[data-act="race-tab"][data-t="now"]').click());
      await a.evaluate(() => (document.scrollingElement.scrollTop = 0));
      await T(300);
      // reduced motion: the card does not move, the pull still switches
      await a.emulateMedia({ reducedMotion: 'reduce' });
      const rm = await swipe(150, { mid: wide });
      assert(rm.tf === 'none', 'the card moved under reduced motion: ' + rm.tf);
      await until(a, 'switched under reduced motion', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`), B2);
      await a.emulateMedia({ reducedMotion: 'no-preference' });
      await swipe(-150);
      await until(a, 'B1 again', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`), B1);
      // English: the same pull to the right goes back (nothing before B1); to the left goes on
      await a.evaluate(() => window.A.L.set('en'));
      await home(a);
      await swipe(150);
      assert((await on()) === B1, 'English: a pull right went forward');
      await swipe(-150);
      await until(a, 'English: left goes on', (id) => !!document.querySelector(`.hb-tab.on[data-b="${id}"]`), B2);
      await a.evaluate(() => window.A.L.set('eg'));
      await home(a);
      await cdp.detach();
      assert((await on()) === B2, 'not left on B2 for the next step');
      return hd ? 'pull on «خلّصته» checked' : 'no «خلّصته» on the card';
    });

    await step('The pick is kept on this phone; when that book is no longer read it falls back to the one due first', async () => {
      await a.reload();
      await a.waitForSelector('.shell #screen', { timeout: 20000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await home(a);
      assert(await a.$(`.hb-tab.on[data-b="${B2}"]`), 'the pick was not kept');
      const key = await a.evaluate(() => Object.keys(localStorage).find((k) => /homeBook/.test(k)) || '');
      assert(key.endsWith('homeBook:' + cid), 'key: ' + key);
      await a.evaluate(async (id) => window.A.D.update(`books/${id}`, { status: 'planned' }), B2);
      await until(a, 'book 2 planned', (id) => window.A.S.books.get(id).status === 'planned', B2);
      await home(a);
      assert(await a.$(`.hb-tab.on[data-b="${B1}"]`), 'no fall back to the book due first');
      await a.evaluate(async (id) => window.A.D.update(`books/${id}`, { status: 'reading' }), B2);
      await until(a, 'book 2 back', (id) => window.A.S.books.get(id).status === 'reading', B2);
      return key;
    });

    await step('The private book\'s card: «لوحدي», ٪, one button; no path, late row or race; its file elsewhere → pick it here', async () => {
      await home(a);
      await a.click(`.hb-tab[data-b="${P1}"]`);
      await a.waitForSelector('.hero.my-hero');
      await T(300);
      const tag = await txt(a, '.hero .tag');
      assert(/لوحدي/.test(tag) && /٣٥/.test(tag), 'tag: ' + tag);
      assert(!(await a.$('.hero .wbar')) && !(await a.$('.hero .cu-row')) && !(await a.$('.hero .tag.late')), 'plan things on a private card');
      assert(!(await a.$('.race')), 'a race for a private book');
      // never uploaded and not on this phone: «الملف على جهاز تاني», the button picks the file
      await until(a, 'checked the device', (id) => window.A.D.localBook(id) === false, P1);
      await home(a);
      const btn = await txt(a, '.hero .cta');
      assert(/اختار الملف/.test(btn) && /جهاز تاني/.test(await txt(a, '.hero')), 'away card: ' + btn);
      const [fc] = await Promise.all([a.waitForEvent('filechooser', { timeout: 5000 }), a.click('.hero .cta')]);
      assert(fc, 'no file chooser');
      await pic(a, 'private-away', '.hero');
      // with its file on this phone: «كمّل من ص ١٥» opens it
      await a.evaluate(async ({ id, b64 }) => {
        const bin = atob(b64);
        const buf = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
        await window.A.D.putLocalBook(id, buf.buffer);
        window.A.V.render();
      }, { id: P1, b64: fs.readFileSync(PDF).toString('base64') });
      await until(a, 'button reads «كمّل»', () => /كمّل من ص ١٥/.test((document.querySelector('.hero .cta') || {}).textContent || ''));
      await pic(a, 'private-card');
      await a.click('.hero .cta');
      await until(a, 'reader open on the private book', (id) => window.A.R.isOpen() && document.querySelector('.rd'), P1, 20000);
      await a.evaluate(() => window.A.R.close(true));
      await T(400);
      return tag;
    });

    await step('A finished private book leaves the strip; the card goes back to the book due first', async () => {
      await a.evaluate(async (id) => window.A.D.saveProg(id, { finished: new Date().toISOString() }), P1);
      await until(a, 'finished', (id) => !!(window.A.D.prog(id) || {}).finished, P1);
      await home(a);
      const tabs = await a.$$eval('.hb-tab', (x) => x.map((e) => e.dataset.b));
      assert(tabs.length === 2 && !tabs.includes(P1) && !tabs.includes(P2), 'tabs: ' + tabs.join());
      assert(await a.$(`.hb-tab.on[data-b="${B1}"]`), 'not back on the first book');
    });

    await step('F3/F4: «الأوراد كلها» opens with the current portion near the far edge; its numbers sit inside the grid', async () => {
      // a longer plan so the grid scrolls: 20 portions, today is 14
      await a.evaluate(async (id) => {
        const { D, S, U, V } = window.A;
        const b = S.books.get(id);
        const t = U.today();
        const wirds = Array.from({ length: 20 }, (_, i) => ({ id: 'w' + (i + 1), n: i + 1, from: i * 2 + 1, to: i * 2 + 2, start: U.addDays(t, i - 13), due: U.addDays(t, i - 13) }));
        await D.set(`books/${id}`, Object.assign({}, V.clean(b), { wirds }));
      }, B1);
      await until(a, 'new plan', (id) => window.A.S.books.get(id).wirds.length === 20, B1);
      await home(a);
      await a.click('[data-act="race-tab"][data-t="all"]');
      await a.waitForSelector('.race .rc-mx-h.cur');
      await T(400);
      const m = await a.evaluate(() => {
        const w = document.querySelector('.race .rc-mx-wrap').getBoundingClientRect();
        const c = document.querySelector('.race .rc-mx-h.cur').getBoundingClientRect();
        const hs = [...document.querySelectorAll('.race .rc-mx-h')].map((h) => h.getBoundingClientRect());
        return { far: c.left - w.left, ww: w.width, inside: c.left >= w.left && c.right <= w.right, top: Math.min(...hs.map((r) => r.top)) - w.top };
      });
      assert(m.inside && m.far < m.ww / 3, 'current portion not near the far edge: ' + JSON.stringify(m));
      assert(m.top >= 0, 'numbers above the grid\'s top: ' + JSON.stringify(m));
      await pic(a, 'f3-grid', '.race');
      await a.evaluate(() => document.querySelector('[data-act="race-tab"][data-t="now"]').click());
      return JSON.stringify(m);
    });

    await step('360px phone, a laptop, dark: no sideways page scroll, tabs 44px+', async () => {
      await a.evaluate(async (id) => window.A.D.saveProg(id, { finished: null }), P1);
      for (const [w, h] of [[360, 780], [1280, 800]]) {
        await a.setViewportSize({ width: w, height: h });
        await home(a);
        const r = await a.evaluate(() => ({ sw: document.scrollingElement.scrollWidth, iw: innerWidth, tabs: [...document.querySelectorAll('.hb-tab')].map((e) => Math.round(e.getBoundingClientRect().height)) }));
        assert(r.sw <= r.iw + 1, `page wider than the screen at ${w}: ${r.sw}`);
        assert(r.tabs.length === 3 && r.tabs.every((x) => x >= 44), `tabs at ${w}: ${r.tabs}`);
        // the peek shows on a phone, not beside the middle column of a wide screen
        const pk = await a.evaluate(() => { const p = document.querySelector('.hb-peek'); return !!p && p.getBoundingClientRect().width > 0; });
        assert(pk === (w < 1000), `peek at ${w}: ${pk}`);
        await pic(a, 'strip-' + w);
      }
      await a.setViewportSize({ width: 390, height: 844 });
      await a.evaluate(() => { window.A.U.store.set('theme', 'dark'); window.A.V.applyTheme(); window.A.V.render(); });
      await T(300);
      await pic(a, 'strip-dark');
      await a.evaluate(() => { window.A.U.store.set('theme', 'light'); window.A.V.applyTheme(); window.A.V.render(); });
    });

    await step('English and فصحى: the strip, the row and the sheet', async () => {
      // behind with nothing read elsewhere (the plan above changed sizes): the row is the one-line kind
      await a.evaluate(async (id) => {
        const { D, S, G } = window.A;
        const w = G.wirds(S.books.get(id))[0];
        await D.saveProg(id, () => ({ done: { [w.id]: new Date(w.due + 'T20:00:00').toISOString() }, doneR: { [w.id]: [w.from, w.to] }, doneP: [[w.from, w.to]], seen: [[1, 2]], last: 3 }));
      }, B1);
      await until(a, 'progress reset', (id) => (window.A.D.prog(id).last === 3), B1);
      const out = [];
      for (const lang of ['en', 'ar']) {
        await a.evaluate((l) => window.A.L.set(l), lang);
        await home(a);
        await a.click(`.hb-tab[data-b="${B1}"]`);
        await T(300);
        const row = await txt(a, '.hero .cu-row');
        out.push(row);
        if (lang === 'en') assert(/^The (circle|plan) is on portion 14/.test(row) && /Catch-up plan/.test(row), 'en row: ' + row);
        else assert(/^(الحلقة|الخطة) في الورد ١٤/.test(row) && /خطة اللحاق/.test(row), 'ar row: ' + row);
        // today-o-2 (owner): no count of portions under the bar; at most «✓ مع الحلقة»
        const cap = (await a.$('.hero .wb-cap')) ? await txt(a, '.hero .wb-cap') : '';
        out.push(cap);
        if (lang === 'en') assert(/^(With the circle)?$/.test(cap), 'en bar: ' + cap);
        else assert(/^(مع الحلقة)?$/.test(cap), 'ar bar: ' + cap);
        await a.click('.hero .cu-row');
        await a.waitForSelector('.sheet .cu');
        const sh = await txt(a, '.sheet .cu');
        if (lang === 'en') assert(/^\d+ portions \(\d+ pages • (?!about)[^)]+\) to catch up with the (circle|plan) on portion 14/.test(sh) && /Just \d+ pages today/.test(sh), 'en sheet: ' + sh.slice(0, 160));
        else assert(/^بقي لك .+ لتلحق بال(حلقة|خطة) في الورد ١٤/.test(sh), 'ar sheet: ' + sh.slice(0, 160));
        await closeAll(a);
      }
      await a.evaluate(() => window.A.L.set('eg'));
      return out.join(' | ');
    });

    await step('Every circle book finished: the empty card asks for the next book, not the first', async () => {
      const ids = await a.evaluate(() => [...window.A.S.books.keys()]);
      await a.evaluate(async (ids) => {
        for (const id of ids) await window.A.D.update(`books/${id}`, { status: 'done', doneAt: new Date().toISOString() });
      }, ids);
      await until(s, 'all done on her phone', (n) => [...window.A.S.books.values()].filter((b) => b.status === 'done').length === n, ids.length);
      await home(s);
      await s.waitForSelector('#screen .home .hero-empty h2');
      const h = await txt(s, '#screen .home .hero-empty h2');
      assert(/الكتاب الجاي/.test(h) && !/أول كتاب/.test(h), 'the empty card says: ' + h);
      return h;
    });

    // books-looks (2026-12-11): the circle's books I don't read (منى adds three; سارة looks) are listed in one order on both screens — Today's
    // «الحلقة بتقرا …» rows and «كتبنا»'s «كتب تانية في الحلقة» (Today had the load order, «كتبنا» the newest first)
    await step('«كتب تانية في الحلقة» in the order of Today\'s «الحلقة بتقرا …» rows', async () => {
      const ids = await a.evaluate(async () => {
        const { D, U } = window.A;
        const t = U.today();
        const out = [];
        // added one after the other; the first added is due first, the newest due last
        for (const [i, title] of ['كتاب الحلقة أ', 'كتاب الحلقة ب', 'كتاب الحلقة ج'].entries()) {
          const id = 'hbother' + i;
          const wirds = Array.from({ length: 4 }, (_, k) => ({ id: 'w' + (k + 1), n: k + 1, from: k * 10 + 1, to: (k + 1) * 10, start: U.addDays(t, k + i * 3), due: U.addDays(t, k + i * 3) }));
          await D.set(`books/${id}`, { title, author: '', lang: 'ar', pages: 40, parts: [], cover: null, addedBy: window.A.S.me, addedAt: new Date(Date.now() + 60000 + i * 1000).toISOString(), status: 'reading', wirds });
          out.push(id);
        }
        return out;
      });
      await until(s, 'three circle books on her phone', (ids) => ids.every((id) => window.A.S.books.has(id)), ids);
      // the real rule on her phone (the older suites have everyone read every circle book): she reads none of them
      await s.evaluate(() => (window.NAQRA_ALL_READ = 0));
      try {
        await home(s);
        const why = await s.evaluate(() => ({ home: window.A.V.homeBooks().map((b) => b.id + ':' + b.status), others: window.A.V.othersBooks().map((b) => b.id), card: [...document.querySelectorAll('#screen .home-main > *')].map((e) => e.className).join(' | ') }));
        assert(await s.$('#screen .home .oe-list .oe-main'), 'no «الحلقة بتقرا …» rows: ' + JSON.stringify(why));
        const today = await s.evaluate(() => [...document.querySelectorAll('.home .oe-list .oe-main')].map((x) => x.dataset.go.slice(5)));
        const fn = await s.evaluate(() => window.A.V.othersBooks().map((b) => b.id));
        await s.evaluate(() => window.A.U.store.set('libOthers', '1'));
        await s.evaluate(() => window.A.V.go('books'));
        await s.waitForSelector('.lib-others .lx-list .lx-main');
        const books = await s.evaluate(() => [...document.querySelectorAll('.lib-others .lx-main')].map((x) => x.dataset.go.slice(5)));
        assert(today.length === 3 && today.join() === books.join() && books.join() === fn.join(), `Today ${today} vs «كتبنا» ${books} vs ${fn}`);
        // the rule: the one due first in front, as Today's strip (not the newest first)
        assert(books.join() === ids.join(), 'due first: ' + books.join() + ' (added ' + ids.join() + ')');
        await pic(s, 'others-order-books');
        return books.join(',');
      } finally {
        await s.evaluate(() => (window.NAQRA_ALL_READ = 1));
      }
    });

    await step('Round 42: the top of «اليوم» is one small line (no greeting): the date, and a day off as a chip; today\'s says the rest on a tap; tomorrow\'s opens the days off', async () => {
      await home(a);
      const hi = await a.evaluate(() => {
        const h = document.querySelector('.home-hi');
        const d = document.querySelector('.home-date');
        return { h: h.getBoundingClientRect().height, h1: document.querySelector('.home-hi h1').getBoundingClientRect().height, date: d.textContent.trim(), greet: /صباح الخير|مساء الخير|يومك سعيد/.test(h.innerText) };
      });
      assert(hi.h <= 48 && hi.h1 <= 1 && !hi.greet && hi.date.length > 4, 'header: ' + JSON.stringify(hi));
      await a.evaluate(() => window.A.Off.addDate(window.A.U.today()));
      await until(a, 'today off', () => window.A.G.offToday());
      await home(a);
      await a.waitForSelector('.home-date .off-chip.off-today');
      await pic(a, 'r42-top-off-today');
      const h2 = await a.evaluate(() => document.querySelector('.home-hi').getBoundingClientRect().height);
      assert(h2 <= 48, 'header with the chip: ' + h2);
      await a.click('.home-date .off-chip.off-today');
      await a.waitForSelector('#toasts .toast:has-text("مفيش ورد مطلوب")', { timeout: 5000 });
      await a.evaluate(() => window.A.Off.removeDate(window.A.U.today()));
      await until(a, 'today back', () => !window.A.G.offToday());
      const tom = await a.evaluate(() => window.A.U.addDays(window.A.U.today(), 1));
      await a.evaluate((d) => window.A.Off.addDate(d), tom);
      await home(a);
      await a.waitForSelector('.home-date .off-chip.off-next');
      await pic(a, 'r42-top-off-tomorrow');
      await a.evaluate((d) => window.A.Off.removeDate(d), tom);
      return JSON.stringify(hi);
    });

    await step('No errors in the console', async () => {
      const errs = [...(a.__errors || []), ...(s.__errors || [])].filter((e) => !/favicon|fonts|404/.test(e));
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
