#!/usr/bin/env node
/*
 * «صفحات الكتاب» (round 37): the book's own start and end pages, on a running plan.
 *   - the planner's sheet from the book's ⋯ (help line, − / + and typing, the live preview, the warning about
 *     reading that falls outside), the plan tab's pill and the reader's ⋯ («الكتاب يخلص عند الصفحة دي»);
 *   - the end cut on a running plan: a finished portion cut stays ✓ (V.reconcileDone), the one past goes; an
 *     unfinished one cut; the start moved later (dates stay), the end extended; the rules (V.rangePlan) for a start
 *     past today's portion (it hands its day on), the start earlier (joins / its own portion), the end later with a
 *     finished last portion (a new one);
 *   - «رجّعها» (plan and range back, marks still right), the news line and «الجديد ليك», a member's phone (sees the
 *     change, has no tool, the database refuses her), ٪ = 100 at the plan's end (book page, «التقدّم», «كتبنا», the
 *     race «الكتاب كله»), the widget, a private book, an older app reading `wirds`, the reader's «خارج الأوراد»;
 *   - the cover, big: the book page's cover opens it; a tap, Esc and back close it; Today's cover still opens the
 *     book page.
 *
 *   node tests/e2e/range.js        (pictures in tests/e2e/shots/range, or SHOTS_DIR)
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
const PDF = path.join(H.FIXTURES, 'outline-120.pdf'); // 12 portions of 10 pages
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(__dirname, 'shots', 'range');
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
async function pic(p, name, { sel, dark, toast, marks, block = 'center', keep } = {}) {
  fs.mkdirSync(OUT, { recursive: true });
  await p.evaluate((show) => {
    let st = document.getElementById('shot-quiet');
    if (!st) (st = document.createElement('style')).id = 'shot-quiet', document.head.appendChild(st);
    st.textContent = show ? '' : '.toast, canvas.confetti { display: none !important; }';
  }, !!toast);
  for (const t of dark ? ['light', 'dark'] : ['light']) {
    if (dark) await setTheme(p, t);
    if (sel) await p.evaluate(([s, block]) => { const e = document.querySelector(s); if (e) e.scrollIntoView({ block }); }, [sel, block]);
    else if (!keep) await p.evaluate(() => window.scrollTo(0, 0));
    await T(350);
    await p.screenshot({ path: path.join(OUT, `${name}${dark ? '-' + t : ''}.png`) });
    await rects(p, `${name}${dark ? '-' + t : ''}`, marks);
  }
  if (dark) await setTheme(p, 'light');
}
const plan = (p, id) => p.evaluate((id) => (window.A.S.books.get(id).wirds || []).map((w) => ({ id: w.id, n: w.n, from: w.from, to: w.to, start: w.start, due: w.due })), id);
const book = (p, id) => p.evaluate((id) => { const b = window.A.S.books.get(id); return { range: b.range || null, pages: b.pages, status: b.status || 'reading' }; }, id);
const bookPage = async (p, id, tab = 'plan') => {
  await closeAll(p);
  await p.evaluate(([id, tab]) => window.A.V.go('book-' + id, { tab }), [id, tab]);
  await p.waitForSelector('.bookpage .bp-card');
  await T(250);
};
const menuItem = async (p, id, text) => {
  await bookPage(p, id);
  await p.click('[data-act="book-menu"]');
  await p.waitForSelector('.menu-sheet .mi');
  return p.locator('.menu-sheet .mi', { hasText: text });
};
const sheetText = (p) => p.textContent('.rg-sheet');
// «صفحات الكتاب» from the book's ⋯ (the plan tab has no pill since book-r1-4)
const openRange = async (p, id) => {
  await (await menuItem(p, id, 'صفحات الكتاب')).click();
  await p.waitForSelector('.rg-sheet');
};

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, s, bookId, cid, code;
  const uids = {};
  const VP = { viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, reducedMotion: 'reduce' };
  const quiet = (q) => q.evaluate(() => { if (window.A.Goals) window.A.Goals.off = true; window.A.V.levelUp = () => {}; });
  try {
    await step('A circle of two on a 120-page book in 12 portions of 10: portion 5 is today\'s; محمود finished 1–4 and 11, سارة read 8–115 and finished 1–11', async () => {
      const A = await H.newUser(browser, env, 'rg-owner@test.local', VP);
      a = A.page;
      await a.fill('#cn-name', 'حلقة الكتب');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'محمود');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await quiet(a);
      uids['محمود'] = await a.evaluate(() => window.A.S.me);
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.fill('#ab-title', 'التاريخ الإسلامي الوجيز');
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '10');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length === 12));
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const U2 = await H.newUser(browser, env, 'rg-sara@test.local', Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, VP));
      s = U2.page;
      await s.waitForSelector('#join-name', { timeout: 20000 });
      await s.fill('#join-name', 'سارة');
      await s.click('#join-form button[type=submit]');
      await s.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await quiet(s);
      uids['سارة'] = await s.evaluate(() => window.A.S.me);
      await env.fake.sql(`update public.circle_members set joined_at = now() - interval '30 days' where circle_id = $1`, [cid]);
      // a portion a day, portion 5 today (no outline: the test file's English chapter names would clutter the pictures)
      await a.evaluate(async (id) => {
        const { D, S, U, V } = window.A;
        const b = S.books.get(id);
        const t = U.today();
        const wirds = b.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(t, i - 4), due: U.addDays(t, i - 4) }));
        await D.set(`books/${id}`, Object.assign({}, V.clean(b), { wirds, toc: null, addedAt: new Date(Date.now() - 40 * 864e5).toISOString() }));
      }, bookId);
      for (const q of [a, s]) {
        await q.reload();
        await q.waitForSelector('.shell #screen', { timeout: 20000 });
        await quiet(q);
        await until(q, 'the plan on portion 5', (id) => { const b = window.A.S.books.get(id); return b && b.wirds.length === 12 && b.wirds[4].due === window.A.U.today(); }, bookId, 15000);
      }
      // marks with their pages recorded (prog.doneR / doneP), as a phone keeps them
      const mark = (q, ids, seen, last) =>
        q.evaluate(async ([id, ids, seen, last]) => {
          const { D, S, U } = window.A;
          const ws = S.books.get(id).wirds;
          const done = {}, doneR = {};
          for (const k of ids) {
            const w = ws[k - 1];
            done[w.id] = new Date((w.due <= U.today() ? w.due : U.today()) + 'T08:00:00').toISOString();
            doneR[w.id] = [w.from, w.to];
          }
          const doneP = U.rangesAdd(Object.values(doneR), []);
          await D.saveProg(id, () => ({ done, doneR, doneP, seen, last }));
        }, [bookId, ids, seen, last]);
      await mark(a, [1, 2, 3, 4, 11], [[1, 40], [101, 110]], 41);
      await mark(s, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], [[8, 115]], 115);
      await until(a, 'both progress docs', (id) => window.A.D.memberIds().every((u) => (window.A.D.prog(id, u) || {}).doneR), bookId, 15000);
      const ws = await plan(a, bookId);
      assert(ws.length === 12 && ws[10].from === 101 && ws[11].to === 120, 'plan: ' + JSON.stringify(ws.slice(-2)));
    });

    let before;
    await step('Before: سارة\'s book page says «٩٠٪» (108 of the file\'s 120 pages), «التقدّم» the same', async () => {
      before = await plan(a, bookId);
      await bookPage(s, bookId);
      // the card has no bar (owner, 2026-12-08): the % it said, from the same numbers
      const t = await s.evaluate((id) => { const { A } = window; return A.L.num(Math.round(A.G.readPct(A.S.books.get(id), A.D.prog(id)) * 100)) + '٪'; }, bookId);
      assert(/^\s*٩٦٪\s*$/.test(t), 'before: ' + t);
      await pic(s, '01-book-before', { marks: [['.bp-time', 2], ['.bp-meta', 3]] });
      return t;
    });

    await step('A member (سارة) has no tool: not in the book\'s ⋯, no pill in the plan tab, V.canRange false; the database refuses her range', async () => {
      const item = await menuItem(s, bookId, 'صفحات الكتاب');
      assert(!(await item.count()), 'a member has «صفحات الكتاب»');
      await closeAll(s);
      await bookPage(s, bookId);
      assert(!(await s.$('.rg-pill')), 'a pill on the plan tab');
      const r = await s.evaluate((id) => window.A.S.db.doc('books/' + id).update({ range: { from: 1, to: 2 } }).then(() => 'ok', (e) => 'denied ' + ((e && (e.code || e.message)) || '')), bookId);
      assert(/denied/.test(r), 'database: ' + r);
      const can = await s.evaluate((id) => window.A.V.canRange(window.A.S.books.get(id)), bookId);
      assert(!can, 'canRange');
      return r;
    });

    await step('The planner\'s sheet from the book\'s ⋯: help line, «الكتاب بيبدأ من ص ١» / «بيخلص عند ص ١٢٠», one full-width main button', async () => {
      const item = await menuItem(a, bookId, 'صفحات الكتاب');
      assert(await item.count(), 'no «صفحات الكتاب» in the ⋯');
      await item.first().click();
      await a.waitForSelector('.rg-sheet #rg-from');
      const t = await sheetText(a);
      assert(/الغلاف والمقدمة والفهرس اللي في الآخر مش من الأوراد/.test(t), 'help: ' + t);
      assert(/الكتاب بيبدأ من/.test(t) && /بيخلص عند/.test(t), 'labels');
      const v = await a.evaluate(() => [document.querySelector('#rg-from').value, document.querySelector('#rg-to').value]);
      assert(v[0] === '1' && v[1] === '120', 'values: ' + v);
      // a 360px phone: nothing wider than the sheet, each stepper row on one line
      await a.setViewportSize({ width: 360, height: 800 });
      await T(300);
      const fit = await a.evaluate(() => {
        const sh = document.querySelector('.rg-sheet');
        const rows = [...sh.querySelectorAll('.wp-step')].map((r) => Math.round(r.getBoundingClientRect().height));
        const over = [...sh.querySelectorAll('*')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1).length;
        return { sw: sh.scrollWidth, cw: sh.clientWidth, rows, over };
      });
      await pic(a, '02b-range-sheet-360', { keep: true });
      await a.setViewportSize({ width: 412, height: 915 });
      await T(300);
      assert(fit.sw <= fit.cw && !fit.over && fit.rows.every((h) => h <= 80), '360px: ' + JSON.stringify(fit));
      assert(await a.$('.rg-sheet [data-rs="to"][data-d="1"][disabled]'), '+ past the file\'s last page');
      const btn = await a.$eval('.rg-sheet .row-btns.end .btn', (e) => ({ full: e.classList.contains('full'), w: e.getBoundingClientRect().width, h: e.getBoundingClientRect().height }));
      assert(btn.full && btn.w > 300 && btn.h >= 44, 'main button: ' + JSON.stringify(btn));
      const steps = await a.$$eval('.rg-sheet .wp-step .ib', (x) => x.map((e) => e.getBoundingClientRect().height));
      assert(steps.every((h) => h >= 44), '− / + heights ' + steps);
      return t.replace(/\s+/g, ' ').slice(0, 90);
    });

    await step('The end cut to 105 (typed): portion 11 (finished by محمود) becomes 101–105 and stays ✓, 12 goes; the warning names both readers', async () => {
      await a.fill('#rg-to', '105');
      await T(250);
      const t = await a.textContent('#rg-body');
      assert(/كان ١٠١–١١٠/.test(t), 'portion 11 cut: ' + t);
      assert(/هيتشال/.test(t), 'portion 12 goes: ' + t);
      assert(/الورد ١١ بيفضل ✓ عند اللي خلّصه/.test(t), 'stays done: ' + t);
      assert(/آخر يوم في الكتاب: .*\(بدل /.test(t), 'end line: ' + t);
      assert(/١٠٥ صفح[ةا]ت? للكتاب من ١٢٠ صفحة في الملف/.test(t), 'of: ' + t);
      const w = await a.textContent('.rg-warn');
      assert(/قراية برّه الحدود الجديدة/.test(w) && /إنت: قرا ٥ صفحات/.test(w) && /⁨سارة⁩: قرا ١٠ صفحات/.test(w), 'warning: ' + w);
      assert(/قرايتهم بتفضل محسوبة/.test(w), 'still counted: ' + w);
      await pic(a, '02-range-sheet-end', { keep: true, marks: [['.rg-help', 1], ['.rg-steps .wp-step:last-child', 2], ['.rg-list', 3]] });
      await a.evaluate(() => document.querySelector('.rg-sheet .sh-body, .rg-sheet').scrollTo(0, 1e5));
      await pic(a, '03-range-preview-warning', { keep: true, marks: [['.rg-list', 1], ['.rg-end', 2], ['.rg-warn', 3], ['.rg-sheet .row-btns.end .btn', 4]] });
      await a.evaluate(() => { window.A.U.store.set('theme', 'dark'); window.A.V.applyTheme(); });
      await T(300);
      await a.screenshot({ path: path.join(OUT, '03-range-preview-warning-dark.png') });
      await rects(a, '03-range-preview-warning-dark', [['.rg-list', 1], ['.rg-end', 2], ['.rg-warn', 3]]);
      await a.evaluate(() => { window.A.U.store.set('theme', 'light'); window.A.V.applyTheme(); });
      await a.click('.rg-sheet .row-btns.end .btn');
      await until(a, 'saved', (id) => { const b = window.A.S.books.get(id); return b.range && b.range.to === 105 && b.wirds.length === 11; }, bookId);
      const ws = await plan(a, bookId);
      const bk = await book(a, bookId);
      assert(bk.pages === 120 && bk.status === 'reading' && bk.range.from === 1, 'book: ' + JSON.stringify(bk));
      assert(ws[10].id === before[10].id && ws[10].from === 101 && ws[10].to === 105, 'portion 11: ' + JSON.stringify(ws[10]));
      assert(ws.every((w, i) => w.id === before[i].id && w.start === before[i].start && w.due === before[i].due && w.n === i + 1), 'ids or dates moved');
      await T(2600); // V.reconcileDone on each phone (debounced 1.2 s)
      const marks = await a.evaluate((id) => {
        const { D } = window.A;
        return D.memberIds().map((u) => { const p = D.prog(id, u); return { u, w11: !!p.done.w11, r11: p.doneR.w11, w12: !!p.done.w12 }; });
      }, bookId);
      const m = marks.find((x) => x.u === uids['محمود']);
      assert(m.w11 && m.r11 && m.r11[1] === 105, 'محمود\'s ✓ on 11: ' + JSON.stringify(m));
      const sm = marks.find((x) => x.u === uids['سارة']);
      assert(sm.w11, 'سارة\'s ✓ on 11: ' + JSON.stringify(sm));
      const st = await a.evaluate((id) => { const { G, S } = window.A; const b = S.books.get(id); return G.wirdStatus(b, b.wirds[10]); }, bookId);
      assert(st === 'done' || st === 'late-done', 'status: ' + st);
      return `11 → ${ws[10].from}–${ws[10].to}, ${ws.length} portions, ✓ kept`;
    });

    await step('سارة\'s phone: the news / «الجديد ليك» line, her book page «ص ١–١٠٥», her ٪ against 105 pages', async () => {
      await until(s, 'the news', () => window.A.V.inboxItems().some((x) => x.kind === 'off' && x.o && x.o.what && x.o.what.k === 'range'), null, 15000);
      const line = await s.evaluate(() => window.A.Off.text(window.A.V.inboxItems().find((x) => x.kind === 'off' && x.o.what && x.o.what.k === 'range').o));
      assert(/الكتاب بقى من ص ١ لحد ص ١٠٥ \(ورد اتشال\) — آخر يوم بقى .* بدل /.test(line), 'line: ' + line);
      await bookPage(s, bookId);
      const meta = await s.textContent('.bp-meta');
      assert(/ص ١–١٠٥/.test(meta), 'meta: ' + meta);
      const t = await s.evaluate((id) => { const { A } = window; return A.L.num(Math.round(A.G.readPct(A.S.books.get(id), A.D.prog(id)) * 100)) + '٪'; }, bookId);
      assert(/^\s*١٠٠٪\s*$/.test(t), '٪: ' + t); // 105 of 105 (portions 1–11 finished)
      await closeAll(s);
      await s.evaluate(() => window.A.V.go('circle', { seg: 'feed' }));
      await T(900);
      await s.evaluate(() => { const e = [...document.querySelectorAll('#screen .feed .ev, #screen .ev')].find((x) => /الكتاب بقى من ص/.test(x.textContent)); if (e) { e.id = 'rg-ev'; e.scrollIntoView({ block: 'center' }); } });
      await pic(s, '04-news-line', { keep: true, marks: [['#rg-ev', 1]] });
      await closeAll(s);
      await s.evaluate(() => window.A.V.openInbox());
      await s.waitForSelector('.sheet-wrap.top .sheet');
      await T(500);
      await pic(s, '04b-inbox-line', { keep: true, marks: [['.inbox li:first-child', 1]] });
      await closeAll(s);
      return line;
    });

    await step('«رجّعها»: 12 portions and no range again, the news line goes; محمود\'s ✓ on 11 is still there (its pages were kept)', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.actions['plan-undo']());
      await until(a, 'undone', (id) => { const b = window.A.S.books.get(id); return b.wirds.length === 12 && !b.range; }, bookId);
      const ws = await plan(a, bookId);
      assert(JSON.stringify(ws) === JSON.stringify(before), 'not as it was');
      await until(s, 'news gone', () => !window.A.V.inboxItems().some((x) => x.kind === 'off' && x.o.what && x.o.what.k === 'range'), null, 15000);
      await T(2600);
      const m = await a.evaluate(([id, u]) => { const p = window.A.D.prog(id, u); return { w11: !!p.done.w11, r: p.doneR.w11 }; }, [bookId, uids['محمود']]);
      assert(m.w11 && m.r[0] === 101 && m.r[1] === 110, 'mark: ' + JSON.stringify(m));
      return JSON.stringify(m);
    });

    await step('The reader\'s ⋯ at page 115: «الكتاب يخلص عند الصفحة دي» opens the sheet ending there; portion 12 (unfinished) is cut to 111–115', async () => {
      await a.evaluate((id) => window.A.R.open(id, { page: 115 }), bookId);
      await until(a, 'reader', () => window.A.R.isOpen() && document.querySelector('#rd-wird') && /الورد ١٢/.test(document.querySelector('#rd-wird').textContent), null, 20000);
      await a.click('.rd [data-act="more"]', { timeout: 8000 });
      await a.waitForSelector('.rd-more .mi');
      const items = await a.$$eval('.rd-more .mi', (x) => x.map((e) => e.textContent.trim()));
      assert(items.includes('الكتاب يخلص عند الصفحة دي') && items.includes('الكتاب يبدأ من الصفحة دي'), 'items: ' + items.join(' | '));
      await a.click('.rd-more .mi:has-text("الكتاب يخلص عند الصفحة دي")');
      await a.waitForSelector('.rg-sheet #rg-to');
      const v = await a.$eval('#rg-to', (e) => e.value);
      assert(v === '115', 'to: ' + v);
      const t = await a.textContent('#rg-body');
      assert(/كان ١١١–١٢٠/.test(t) && !/هيتشال/.test(t) && /آخر يوم في الكتاب زي ما هو/.test(t), 'preview: ' + t);
      await a.click('.rg-sheet .row-btns.end .btn');
      await until(a, 'saved', (id) => { const b = window.A.S.books.get(id); return b.range && b.range.to === 115 && b.wirds[11].to === 115; }, bookId);
      // a page after the book's last: «خارج الأوراد», no portion bar
      await a.evaluate(() => window.A.R.goTo(118));
      await until(a, 'outside', () => /خارج الأوراد/.test(document.querySelector('#rd-wird').textContent), null, 10000);
      await T(400);
      await pic(a, '05-reader-outside', { keep: true, marks: [['#rd-wird', 1]] });
      await a.evaluate(() => window.A.R.close(true));
      await T(300);
      const ws = await plan(a, bookId);
      return `12 → ${ws[11].from}–${ws[11].to}`;
    });

    await step('The start moved to 8 from the book\'s ⋯ «صفحات الكتاب»: portion 1 becomes 8–10 and stays ✓ for both; no date moves; the warning names محمود', async () => {
      await bookPage(a, bookId);
      assert(!(await a.$('.rg-pill')), 'a pill on the plan tab');
      const meta = await a.textContent('.bp-meta');
      assert(/ص ١–١١٥/.test(meta), 'meta: ' + meta);
      await openRange(a, bookId);
      await a.waitForSelector('.rg-sheet #rg-from');
      for (let i = 0; i < 7; i++) await a.click('.rg-sheet [data-rs="from"][data-d="1"]');
      const v = await a.$eval('#rg-from', (e) => e.value);
      assert(v === '8', 'from: ' + v);
      const t = await a.textContent('#rg-body');
      assert(/كان ١–١٠/.test(t) && /الورد ١ بيفضل ✓/.test(t) && /آخر يوم في الكتاب زي ما هو/.test(t), 'preview: ' + t);
      const w = await a.textContent('.rg-warn');
      assert(/إنت: قرا ٧ صفحات/.test(w) && !/سارة/.test(w), 'warning: ' + w);
      await a.click('.rg-sheet .row-btns.end .btn');
      await until(a, 'saved', (id) => { const b = window.A.S.books.get(id); return b.range && b.range.from === 8 && b.wirds[0].from === 8; }, bookId);
      const ws = await plan(a, bookId);
      assert(ws.every((x, i) => x.id === before[i].id && x.start === before[i].start && x.due === before[i].due), 'dates or ids moved');
      await T(2600);
      const m = await a.evaluate((id) => window.A.D.memberIds().map((u) => !!window.A.D.prog(id, u).done.w1), bookId);
      assert(m.every(Boolean), 'portion 1 ✓: ' + m);
      return JSON.stringify(ws.map((x) => `${x.from}-${x.to}`));
    });

    await step('The rules (V.rangePlan): a start past today\'s portion hands today to the next; the start earlier joins or makes its own portion; the end later after a finished last portion adds one', async () => {
      const r = await a.evaluate(([id, me]) => {
        const { V, S, D, U, G } = window.A;
        const b = S.books.get(id);
        const t = U.today();
        const real = { prog: D.prog, ids: D.memberIds };
        const none = (fn) => {
          D.prog = () => null;
          try {
            return fn();
          } finally {
            D.prog = real.prog;
          }
        };
        const lastDone = (fn) => {
          D.prog = (bid, u) => (u === me ? { done: { [b.wirds[11].id]: new Date().toISOString() } } : null);
          try {
            return fn();
          } finally {
            D.prog = real.prog;
          }
        };
        const past = V.rangePlan(b, 51, 115); // portions 1–5 out, 5 is today's
        const join = none(() => V.rangePlan(b, 5, 115)); // 3 pages, nobody finished portion 1: they join it
        const own = V.rangePlan(b, 5, 115); // portion 1 is finished: its own portion before it
        const longer = V.rangePlan(b, 1, 115); // 7 pages ≥ half a portion: its own portion
        const top = none(() => V.rangePlan(b, 8, 120)); // the last (111–115) comes up to 120
        const added = lastDone(() => V.rangePlan(b, 8, 120)); // finished last: a new portion after it
        return {
          past: { first: past.out[0].id, start: past.out[0].start, due: past.out[0].due, n: past.out[0].n, gone: past.gone.length, handed: past.handed, t },
          join: { first: `${join.out[0].from}-${join.out[0].to}`, n: join.out.length, added: join.added.length, start: join.out[0].start },
          own: { first: `${own.out[0].from}-${own.out[0].to}`, n: own.out.length, id: own.out[0].id, due: own.out[0].due, before: b.wirds[0].start, second: own.out[1].id, secondN: own.out[1].n },
          longer: { first: `${longer.out[0].from}-${longer.out[0].to}`, n: longer.out.length },
          top: { last: `${top.out[top.out.length - 1].from}-${top.out[top.out.length - 1].to}`, n: top.out.length },
          added: { last: `${added.out[added.out.length - 1].from}-${added.out[added.out.length - 1].to}`, n: added.out.length, start: added.out[added.out.length - 1].start, prevDue: added.out[added.out.length - 2].due, next: G.nextOn(U.addDays(added.out[added.out.length - 2].due, 1)), id: added.out[added.out.length - 1].id },
          none: V.rangePlan(b, 116, 120) === null,
        };
      }, [bookId, uids['محمود']]);
      assert(r.past.first === before[5].id && r.past.start === r.past.t && r.past.due === before[5].due && r.past.n === 1 && r.past.gone === 5 && r.past.handed === r.past.t, 'past: ' + JSON.stringify(r.past));
      assert(r.join.first === '5-10' && r.join.n === 12 && !r.join.added, 'join: ' + JSON.stringify(r.join));
      assert(r.own.first === '5-7' && r.own.n === 13 && r.own.due < r.own.before && r.own.second === before[0].id && r.own.secondN === 2 && r.own.id && r.own.id !== before[0].id, 'own: ' + JSON.stringify(r.own));
      assert(r.longer.first === '1-7' && r.longer.n === 13, 'longer: ' + JSON.stringify(r.longer));
      assert(r.top.last === '111-120' && r.top.n === 12, 'top: ' + JSON.stringify(r.top));
      assert(r.added.last === '116-120' && r.added.n === 13 && r.added.start === r.added.next && r.added.id, 'added: ' + JSON.stringify(r.added));
      assert(r.none, 'a range past the plan should be refused');
      return JSON.stringify(r.past);
    });

    await step('The end extended to 120: portion 12 (111–115, unfinished) comes back up to 120; the plan calendar after', async () => {
      await openRange(a, bookId);
      await a.waitForSelector('.rg-sheet #rg-to');
      for (let i = 0; i < 5; i++) await a.click('.rg-sheet [data-rs="to"][data-d="1"]');
      const t = await a.textContent('#rg-body');
      assert(/كان ١١١–١١٥/.test(t), 'preview: ' + t);
      await a.click('.rg-sheet .row-btns.end .btn');
      await until(a, 'saved', (id) => { const b = window.A.S.books.get(id); return b.range && b.range.to === 120 && b.wirds[11].to === 120; }, bookId);
      await closeAll(a);
      await a.evaluate(() => window.A.U.store.set('planView', 'cal'));
      await bookPage(a, bookId);
      await a.waitForSelector('.wcal');
      await pic(a, '06-plan-calendar-after', { sel: '.bookpage .plan-views', block: 'start', marks: [['.bookpage .wcal .wc-c.cur', 1], ['.wcal .wc-c.cur, .wcal .wc-c[data-w="w5"]', 2]] });
      // back to 115 for the rest (the plan's end is the book's end)
      await openRange(a, bookId);
      await a.waitForSelector('.rg-sheet #rg-to');
      await a.fill('#rg-to', '115');
      await T(200);
      await a.click('.rg-sheet .row-btns.end .btn');
      await until(a, 'saved', (id) => { const b = window.A.S.books.get(id); return b.range && b.range.to === 115 && b.wirds[11].to === 115; }, bookId);
    });

    await step('٪ at the plan\'s end: سارة read 8–115 = the whole book: 100٪ on the book page, «التقدّم», «كتبنا» and the race «الكتاب كله»', async () => {
      await until(s, 'her copy', (id) => { const b = window.A.S.books.get(id); return b.range && b.range.from === 8 && b.range.to === 115; }, bookId, 15000);
      await bookPage(s, bookId);
      const t = await s.evaluate((id) => { const { A } = window; return A.L.num(Math.round(A.G.readPct(A.S.books.get(id), A.D.prog(id)) * 100)) + '٪'; }, bookId);
      assert(/^\s*١٠٠٪\s*$/.test(t), 'book page: ' + t);
      // book-r1-1: read through, the card says no time (no «فاضل …», no «الكتاب كله …»)
      const time = await s.evaluate(() => (document.querySelector('.bp-time') || {}).textContent || '');
      assert(!/فاضل|الكتاب كله/.test(time), 'time: ' + time);
      await pic(s, '07-book-after', { marks: [['.bp-time', 2], ['.bp-meta', 3]] });
      // the book's «مين وصل فين» (climb 53: was the «التقدّم» table), «الكتاب كله»: my lane says ١٠٠٪
      await s.evaluate((id) => window.A.V.go('book-' + id, { tab: 'people' }), bookId);
      await s.waitForSelector('.sheet .rc-sheet');
      if (!(await s.$('.rc-sheet .rc-lanes'))) await s.click('.rc-sheet [data-act="race-tab"][data-t="book"]');
      await s.waitForSelector('.rc-sheet .rc-lanes li.me');
      const row = await s.textContent('.rc-sheet .rc-lanes li.me small');
      assert(/١٠٠٪/.test(row), '«مين وصل فين»: ' + row);
      await s.evaluate(() => window.A.V.sheets.slice().forEach((x) => x.close()));
      await s.evaluate(() => window.A.V.go('books'));
      await s.waitForSelector('.rcard .rc-p');
      const lib = await s.textContent('.rcard .rc-p');
      assert(/١٠٠٪/.test(lib), '«كتبنا»: ' + lib);
      await s.evaluate(() => window.A.V.go('home'));
      await s.waitForSelector('.race .rc-tabs');
      await s.click('[data-act="race-tab"][data-t="book"]');
      await s.waitForSelector('.rc-lanes');
      const lane = await s.$eval('.rc-lanes li.me small', (e) => e.textContent);
      // the lane's ٪ counts the book's own pages (100% = all 108); the footer no longer prints the page count (today-r2-9)
      const lab = await s.textContent('.rc-labels');
      assert(/١٠٠٪/.test(lane) && /الحلقة كلها/.test(lab) && !/صفح/.test(lab), 'race: ' + lane + ' / ' + lab);
      // محمود: 33 + 10 of 108
      const mine = await a.evaluate((id) => Math.round(window.A.G.readPct(window.A.S.books.get(id), window.A.D.prog(id)) * 100), bookId);
      assert(mine === 40, 'محمود ' + mine);
      // the forecast and «فهرس كامل» count the book's own pages (only the headings given here: the reader may have
      // filled the book's contents from the file by now, and those would close every gap)
      const fc = await a.evaluate((id) => { const { G, S } = window.A; const b = S.books.get(id), nt = Object.assign({}, b, { toc: [] }); return { sp: G.span(b), idx: G.indexedToEnd(nt, [{ page: 30 }, { page: 60 }, { page: 88 }]), idx0: G.indexedToEnd(Object.assign({}, nt, { range: null }), [{ page: 30 }, { page: 60 }, { page: 88 }]) }; }, bookId);
      assert(fc.sp.from === 8 && fc.sp.to === 115 && fc.sp.n === 108 && fc.idx && !fc.idx0, 'span / index: ' + JSON.stringify(fc));
      return `${t}; race ${lane}`;
    });

    await step('The widget: today\'s portion line follows; with no plan its ٪ is against the book\'s own pages', async () => {
      const w = await a.evaluate((id) => {
        const { Widget, S } = window.A;
        const d = Widget.data();
        const b = S.books.get(id);
        S.books.set(id, Object.assign({}, b, { wirds: [] }));
        try {
          const d2 = Widget.data();
          return { line: d.line, pct2: d2.pct, short2: d2.short, prog2: d2.progress };
        } finally {
          S.books.set(id, b);
        }
      }, bookId);
      assert(/الورد ٥ • ص ٤١–٥٠/.test(w.line), 'line: ' + w.line);
      assert(w.pct2 === 40 && /٤٣ من ١٠٨ صفح/.test(w.prog2) && /من ١١٥/.test(w.short2), 'no plan: ' + JSON.stringify(w));
      return JSON.stringify(w);
    });

    await step('An older app reading `wirds` and `pages` only: numbered 1…12 in order, inside 8–115, nothing else changed; its ٪ is as before', async () => {
      const rows = await env.fake.sql(`select data from public.docs where circle_id = $1 and col = 'books' and id = $2`, [cid, bookId]);
      const d = rows[0].data;
      assert(d.pages === 120 && (d.status || 'reading') === 'reading' && d.range.from === 8 && d.range.to === 115, 'doc: ' + JSON.stringify({ pages: d.pages, status: d.status, range: d.range }));
      const ws = d.wirds;
      assert(ws.length === 12 && ws.every((w, i) => w.n === i + 1 && w.from >= 8 && w.to <= 115 && (!i || (w.from === ws[i - 1].to + 1 && w.start > ws[i - 1].due))), 'wirds: ' + JSON.stringify(ws.map((w) => [w.n, w.from, w.to])));
      const p = await env.fake.sql(`select data from public.docs where circle_id = $1 and col = 'prog' and id = $2`, [cid, bookId + '~' + uids['سارة']]);
      const seen = p[0].data.seen.reduce((n, r) => n + r[1] - r[0] + 1, 0);
      const old = Math.round((seen / d.pages) * 100);
      assert(old === 90, 'old app ٪: ' + old);
      const t = await a.evaluate(() => window.A.U.today());
      const grp = ws.find((w) => t <= w.due);
      assert(grp.n === 5, 'old app group: ' + grp.n);
      return `old ٪ ${old}, group ${grp.n}`;
    });

    await step('A private book (40 pages, read 3–38): its owner sets 3–38 from its ⋯; the shelf row goes from ٩٠٪ to ١٠٠٪; «رجّعها» takes the range off', async () => {
      const id = await a.evaluate(async () => {
        const { D, S, U } = window.A;
        const id = 'my-rgtest';
        await D.set(D.myBookPath(id), { title: 'كتاب ليا', author: '', pages: 40, parts: [], addedAt: U.nowIso() });
        await D.saveProg(id, () => ({ seen: [[3, 38]], last: 38 }));
        return id;
      });
      await until(a, 'private book in', (id) => window.A.S.myBooks.has(id) && window.A.D.prog(id), id, 10000);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('shelf'));
      await a.waitForSelector('#mylib .my-it');
      const before = await a.textContent('#mylib .my-it .rc-p small');
      assert(/٩٠٪/.test(before), 'before: ' + before);
      await a.click('#mylib [data-act="my-menu"]');
      await a.waitForSelector('.menu-sheet .mi');
      await a.click('.menu-sheet .mi:has-text("صفحات الكتاب")');
      await a.waitForSelector('.rg-sheet #rg-from');
      const v = await a.evaluate(() => [document.querySelector('#rg-from').value, document.querySelector('#rg-to').value]);
      assert(v[0] === '1' && v[1] === '40', 'values: ' + v);
      await a.fill('#rg-from', '3');
      await a.fill('#rg-to', '38');
      await T(200);
      const t = await a.textContent('#rg-body');
      // book-r1-6: no plan: the ٪ line and «القارئ بيفتح كل الصفحات» (no «مفيش خطة أوراد: …» saying the ٪ twice)
      assert(/القارئ بيفتح كل الصفحات/.test(t) && /٣٦ صفحة للكتاب من ٤٠ صفحة/.test(t), 'preview: ' + t);
      await a.click('.rg-sheet .row-btns.end .btn');
      await until(a, 'saved', (id) => { const b = window.A.S.myBooks.get(id); return b.range && b.range.from === 3 && b.range.to === 38; }, id);
      await until(a, 'row', () => /١٠٠٪/.test((document.querySelector('#mylib .my-it .rc-p small') || {}).textContent || ''), null, 8000);
      assert(await a.evaluate((id) => window.A.V.canRange(window.A.S.myBooks.get(id)), id), 'canRange private');
      await a.evaluate(() => window.A.V.actions['range-undo']());
      await until(a, 'undone', (id) => !window.A.S.myBooks.get(id).range, id);
      return before + ' → ١٠٠٪ → undone';
    });

    await step('The cover, big: the book page\'s cover opens it (light and dark); a tap, Esc and back close it; Today\'s cover still opens the book page', async () => {
      await bookPage(a, bookId);
      const open = async () => {
        await a.click('.bp-top .cv-tap');
        await a.waitForSelector('.cv-big.in .cover.big');
        await T(450); // past the ghost-click guard
      };
      await open();
      const box = await a.evaluate(() => {
        const c = document.querySelector('.cv-big .cover.big').getBoundingClientRect();
        const x = document.querySelector('.cv-big .cv-x').getBoundingClientRect();
        return { w: c.width, h: c.height, xw: x.width, xh: x.height, vw: innerWidth };
      });
      assert(box.w >= 340 && box.xw >= 44 && box.xh >= 44, 'size: ' + JSON.stringify(box));
      await pic(a, '08-cover-big', { keep: true, dark: true, marks: [['.cv-big .cover.big', 1], ['.cv-big .cv-x', 2]] });
      await a.waitForSelector('.cv-big.in');
      await a.mouse.click(30, 860);
      await a.waitForFunction(() => !document.querySelector('.cv-big'));
      assert(await a.evaluate((id) => window.A.V.state.route === 'book-' + id, bookId), 'left the book page (tap)');
      await open();
      await a.keyboard.press('Escape');
      await a.waitForFunction(() => !document.querySelector('.cv-big'));
      assert(await a.evaluate((id) => window.A.V.state.route === 'book-' + id && !window.A.V.sheets.length, bookId), 'Esc');
      await open();
      await a.goBack();
      await a.waitForFunction(() => !document.querySelector('.cv-big'));
      await T(400);
      assert(await a.evaluate((id) => window.A.V.state.route === 'book-' + id, bookId), 'back left the book page');
      await open();
      await a.click('.cv-big .cv-x');
      await a.waitForFunction(() => !document.querySelector('.cv-big'));
      // the cover on Today keeps its own tap: the book page
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.hero .hero-cover');
      await a.click('.hero .hero-cover');
      await until(a, 'book page', (id) => window.A.V.state.route === 'book-' + id, bookId);
      assert(!(await a.$('.cv-big')), 'Today\'s cover opened the big view');
      return JSON.stringify(box);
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
  console.log(`\n==== range: ${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})();
