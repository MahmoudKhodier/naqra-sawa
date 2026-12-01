#!/usr/bin/env node
/*
 * «خط إيدي يبان للحلقة», the reader's side (site/js/ink-o.js, A.InkO): the circle's ink by other members, read from
 * col 'ink' (S.ink). A phone (412×915, touch, 2× screen) on a 4-page Arabic book (mocks/heads-book.js), a circle of
 * two; سارة's shared pages are written straight into the fake database (as her app's mirror would), with one copy
 * of my own that must never be drawn by InkO.
 *
 * Checks: her ink paints on the right page in svg.ink-o, before my layers and under them; my own circle copy is not
 * drawn; her face at the ink's start-top corner, quiet; a tap → the card «خط إيدي ⁨سارة⁩ • ص ١»; the eye panel's kind
 * «خط إيدي» and the people filter; the presets «بتاعي بس» / «صفحة نضيفة»; «من غير حرق» (a page past my reach waits,
 * counted in #rd-ahead and the panel); live changes (a new page, a page taken back); the trim keeps her ink; the pen
 * on; every reading way (scroll, page by page, «صفحتين», sideways, wide + zoom); night paper in a dark app; no
 * console errors.
 *
 *   node tests/e2e/ink-others.js      → tests/e2e/shots/inko-*.png
 */
'use strict';
const os = require('os');
const path = require('path');
const { execSync } = require('child_process');
const H = require('./harness');
const Book = require('./mocks/heads-book');

function loadPlaywright() {
  try {
    return require('playwright');
  } catch (e) {
    return require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
  }
}
const { chromium } = loadPlaywright();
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
async function shot(p, name) {
  await p.addStyleTag({ content: '#toasts { visibility: hidden !important; }' });
  await T(350);
  return H.shot(p, name);
}
async function openBook(p, bookId, page = 1) {
  await p.evaluate(([id, pg]) => window.A.R.open(id, { page: pg }), [bookId, page]);
  await p.waitForSelector(`.pg[data-p="${page}"] canvas`, { timeout: 20000 });
  await T(1200);
}
const ovBox = (p, page) =>
  p.$eval(`.pg-ov[data-p="${page}"]`, (e) => {
    const r = e.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height };
  });
const layerOn = (p, page) => p.$(`.pg-ov[data-p="${page}"] > svg.ink-o`);
const faceOn = (p, page) => p.$(`.pg-ov[data-p="${page}"] > .inko-f`);

/* ---- the seeded ink ---- */
const zig = (x0, y0, n = 12, dx = 300, dy = 220) => {
  const out = [];
  for (let i = 0; i <= n; i++) out.push(x0 + i * dx, y0 + (i % 2 ? dy : 0));
  return out;
};
const inkDoc = (b, page, by, s) => ({ b, page, by, at: new Date().toISOString(), v: 1, ar: 1414, s });

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const vp = { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
  let a, bookId, cid, me, sara;
  const put = (page, by, s) =>
    env.fake.sql(
      `insert into public.docs (circle_id, col, id, data) values ($1, 'ink', $2, $3::jsonb)
       on conflict (circle_id, col, id) do update set data = excluded.data, deleted = false, updated_at = now()`,
      [cid, `${by}~${bookId}~${page}`, JSON.stringify(inkDoc(bookId, page, by, s))]
    );
  const takeBack = (page, by) => env.fake.sql(`update public.docs set deleted = true, updated_at = now() where circle_id = $1 and col = 'ink' and id = $2`, [cid, `${by}~${bookId}~${page}`]);
  // her page 1: a highlighter band and a red pen zigzag; page 3: blue pen; my own circle copy on page 2
  const P1 = () => [
    { t: 'hl', i: 'h1', c: 0, w: 240, p: [2200, 2600, 7400, 2600], sn: 1 },
    { t: 'pen', i: 'p1', c: 'r', w: 42, p: zig(2600, 4300) },
  ];
  const P3 = () => [{ t: 'pen', i: 'p3', c: 'b', w: 42, p: zig(3000, 5200) }];
  try {
    await step('A circle of two (محمود + سارة), a 4-page book in portions 1–3 and 4, سارة\'s ink in col ink', async () => {
      const PDF = path.join(os.tmpdir(), 'naqra-inko-test.pdf');
      await Book.make(browser, PDF);
      const A0 = await H.newUser(browser, env, 'inkoa@test.local', vp);
      a = A0.page;
      await a.fill('#cn-name', 'حلقة الخط');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'محمود');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.fill('#ab-title', 'الخلافة الراشدة').catch(() => {});
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '3');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length), null, { timeout: 20000 });
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      await a.evaluate(async (id) => {
        const { D, U } = window.A;
        const wirds = [
          { id: 'w1', n: 1, from: 1, to: 3, start: U.today(), due: U.today() },
          { id: 'w2', n: 2, from: 4, to: 4, start: U.addDays(U.today(), 1), due: U.addDays(U.today(), 1) },
        ];
        await D.update(`books/${id}`, { title: 'الخلافة الراشدة', wirds });
        U.store.set('rdFocusOffered', U.today());
        U.store.set('rdOrientAsk', false);
        U.store.set('rdSizeHint', true);
        U.store.set('inkPrefs', { tips: { fingers: 9, hold: 9, mouse: 9, stylus: 9 } });
      }, bookId);
      me = await a.evaluate(() => window.A.S.me);
      cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'inkob@test.local', Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, vp));
      const b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      sara = await b.evaluate(() => window.A.S.me);
      await B.context.close();
      await until(a, 'two members', () => window.A.S.members.size === 2);
      await put(1, sara, P1());
      await put(3, sara, P3());
      await put(2, me, [{ t: 'pen', i: 'm2', c: 'g', w: 42, p: zig(2000, 3000) }]);
      await until(a, 'S.ink has the three pages', () => window.A.S.ink && window.A.S.ink.size === 3);
      await closeAll(a);
      a.__cdp = await a.context().newCDPSession(a);
      assert(await a.evaluate(() => !!(window.A.InkO && window.A.InkO.list && window.A.InkO.spans)), 'no A.InkO');
      return `me ${me.slice(0, 6)}, سارة ${sara.slice(0, 6)}`;
    });

    await step('Her ink paints on page 1 (a tint group under the pen group), my own circle copy never; «من غير حرق» keeps page 3 back', async () => {
      await openBook(a, bookId, 1);
      await a.waitForSelector('.pg-ov[data-p="1"] > svg.ink-o', { timeout: 10000 });
      const L1 = await a.$eval('.pg-ov[data-p="1"] > svg.ink-o', (s) => ({
        hl: s.querySelectorAll('.ink-o-hl path').length,
        pen: s.querySelectorAll('.ink-o-pen path').length,
        ids: s.querySelectorAll('[data-i]').length,
        cls: s.getAttribute('class'),
        z: getComputedStyle(s).zIndex,
        pe: getComputedStyle(s).pointerEvents,
        red: s.querySelector('.ink-o-pen path').style.stroke,
        hlOp: getComputedStyle(s.querySelector('.ink-o-hl')).opacity,
      }));
      assert(L1.hl === 1 && L1.pen === 1, 'paths ' + JSON.stringify(L1));
      assert(!L1.ids && !/ink-l/.test(L1.cls), 'carries my layers\' marks (the lasso would pick it): ' + JSON.stringify(L1));
      assert(L1.z === '-1' && L1.pe === 'none', 'layer style ' + JSON.stringify(L1));
      assert(/--ink-r/.test(L1.red), 'named ink not a token: ' + L1.red);
      assert(Math.abs(+L1.hlOp - 0.42) < 0.01, 'highlighter tint ' + L1.hlOp);
      assert(!(await layerOn(a, 2)), 'my own circle copy drawn by InkO');
      assert(!(await layerOn(a, 3)), 'page 3 is past my reach and still drawn');
      const list = await a.evaluate((b) => window.A.InkO.list(b).map((d) => d.page), bookId);
      assert(list.join() === '1', 'InkO.list ' + list);
      const p1 = await a.evaluate((b) => window.A.InkO.list(b, 1).map((d) => d.by), bookId);
      assert(p1.length === 1 && p1[0] === sara, 'list(b, 1) ' + p1);
      // #rd-ahead counts her page 3 (no notes ahead)
      await until(a, 'ahead count', () => { const e = document.querySelector('#rd-ahead'); return e && !e.hidden && e.textContent.trim() === '١'; });
      const t = await a.$eval('#rd-ahead', (e) => e.title);
      assert(/خط إيدي/.test(t) && /صفحة واحدة/.test(t), 'ahead title: ' + t);
      return t;
    });

    await step('Mine on top: my own stroke on page 1 sits in my layers after hers, hers stays under (also after my layers re-insert)', async () => {
      await a.evaluate((b) => window.A.Ink.apply(b, 1, { add: [{ t: 'pen', i: 'mine1', c: 'k', w: 42, p: [2000, 6000, 8000, 6100] }] }), bookId);
      await T(400);
      await a.evaluate(() => window.A.R.setMarks('all', true)); // the overlays drawn again: the reader's own order
      await T(300);
      const order = await a.$eval('.pg-ov[data-p="1"]', (ov) => [...ov.children].filter((e) => e.tagName.toLowerCase() === 'svg').map((e) => e.getAttribute('class')));
      assert(order.length === 3 && /ink-o/.test(order[0]) && /ink-hl/.test(order[1]) && /ink-pen/.test(order[2]), 'order ' + order.join(' | '));
      // ink.js puts its layers first again on each repaint: z-index keeps hers under anyway
      await a.evaluate((b) => window.A.Ink.apply(b, 1, { add: [{ t: 'pen', i: 'mine2', c: 'k', w: 42, p: [2000, 6500, 8000, 6600] }] }), bookId);
      await T(300);
      const z = await a.$$eval('.pg-ov[data-p="1"] > svg', (ss) => ss.map((s) => s.getAttribute('class') + ':' + getComputedStyle(s).zIndex));
      assert(z.some((x) => /ink-o:-1/.test(x)) && z.filter((x) => /ink-l/.test(x)).every((x) => !/:-1/.test(x)), 'stacking ' + z);
      await shot(a, 'inko-1-page');
      return order.join(' | ');
    });

    await step('Her face sits at the ink\'s start-top corner (right in an Arabic book), quiet until touched', async () => {
      const f = await faceOn(a, 1);
      assert(f, 'no face');
      const box = await ovBox(a, 1);
      const bb = await a.evaluate((b) => window.A.Ink.bbox(window.A.InkO.list(b, 1)[0]), bookId);
      const fr = await f.boundingBox();
      const cx = fr.x + fr.width / 2, cy = fr.y + fr.height / 2;
      const wantX = box.x + (box.w * bb[2]) / 10000, wantY = box.y + (box.h * bb[1]) / 10000;
      assert(Math.abs(cx - wantX) < 3 && Math.abs(cy - wantY) < 3, `face at ${cx},${cy}, corner ${wantX},${wantY}`);
      const st = await a.$eval('.pg-ov[data-p="1"] > .inko-f', (e) => ({ op: +getComputedStyle(e).opacity, has: !!e.querySelector('.av'), lbl: e.getAttribute('aria-label') }));
      assert(st.op < 0.6 && st.has, 'face ' + JSON.stringify(st));
      assert(/سارة/.test(st.lbl) && /ص ١/.test(st.lbl), 'label ' + st.lbl);
      assert(!(await faceOn(a, 2)), 'a face for my own copy');
      return `${Math.round(cx)},${Math.round(cy)} op ${st.op}`;
    });

    await step('A tap on the face: the card «خط إيدي ⁨سارة⁩ • ص ١», the face lit; a tap elsewhere only closes it', async () => {
      const ui0 = await a.evaluate(() => document.querySelector('.rd').classList.contains('ui-off'));
      await a.locator('.pg-ov[data-p="1"] > .inko-f').click();
      await a.waitForSelector('.inko-pop', { timeout: 5000 });
      const t = await a.$eval('.inko-pop', (e) => e.textContent.replace(/\s+/g, ' ').trim());
      assert(/خط إيدي/.test(t) && /سارة/.test(t) && /ص ١/.test(t), 'card: ' + t);
      assert(await a.evaluate(() => window.A.InkO.cardOpen()), 'cardOpen');
      await until(a, 'face lit', () => +getComputedStyle(document.querySelector('.pg-ov[data-p="1"] > .inko-f')).opacity > 0.95);
      const r = await a.$eval('.inko-pop', (e) => { const b = e.getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; });
      assert(r[0] >= 0 && r[1] <= 412 && r[2] >= 0 && r[3] <= 915, 'card off screen ' + r);
      await shot(a, 'inko-2-card');
      // a tap on the card itself: it stays, the bars stay
      await a.click('.inko-pop');
      await T(500);
      assert(await a.$('.inko-pop'), 'a tap on the card closed it');
      assert((await a.evaluate(() => document.querySelector('.rd').classList.contains('ui-off'))) === ui0, 'a tap on the card hid the bars');
      await T(200);
      await a.mouse.click(206, 700);
      await until(a, 'card closed', () => !document.querySelector('.inko-pop'));
      await T(400);
      const ui1 = await a.evaluate(() => document.querySelector('.rd').classList.contains('ui-off'));
      assert(ui0 === ui1, 'the closing tap also hid/showed the bars');
      return t;
    });

    await step('The eye: kind «خط إيدي» (her pages) beside my own chip; off hides her ink and face, the person filter too', async () => {
      await a.click('#rd-eye');
      await a.waitForSelector('#rd-mk:not([hidden]) [data-k="ink"]');
      const chip = await a.$eval('#rd-mk [data-act="mk-kind"][data-k="ink"]', (e) => ({ t: e.textContent.trim(), on: e.getAttribute('aria-pressed') }));
      assert(/خط إيدي/.test(chip.t) && /٢/.test(chip.t) && chip.on === 'true', 'chip ' + JSON.stringify(chip));
      assert(await a.$('#rd-mk .mk-ink'), 'my own chip gone');
      const person = await a.$eval(`#rd-mk [data-act="mk-person"][data-u="${sara}"]`, (e) => e.textContent.trim());
      assert(/سارة/.test(person) && /٢/.test(person), 'person ' + person);
      // the no-spoil row says what waits
      const ns = await a.$eval('#rd-mk .mk-ns small', (e) => e.textContent);
      assert(/خط إيدي في صفحة واحدة/.test(ns), 'no-spoil row: ' + ns);
      await shot(a, 'inko-3-eye');
      await a.click('#rd-mk [data-act="mk-kind"][data-k="ink"]');
      await until(a, 'hidden by kind', () => !document.querySelector('.pg-ov[data-p="1"] > svg.ink-o') && !document.querySelector('.pg-ov[data-p="1"] > .inko-f'));
      const f = await a.evaluate(() => window.A.R.marksF());
      assert(f.hk.includes('ink'), 'hk ' + JSON.stringify(f));
      assert(await a.$('.pg-ov[data-p="1"] > svg.ink-pen'), 'my ink went with hers');
      await a.click('#rd-mk [data-act="mk-kind"][data-k="ink"]');
      await until(a, 'back', () => !!document.querySelector('.pg-ov[data-p="1"] > svg.ink-o'));
      await a.click(`#rd-mk [data-act="mk-person"][data-u="${sara}"]`);
      await until(a, 'hidden by person', () => !document.querySelector('.pg-ov[data-p="1"] > svg.ink-o'));
      const f2 = await a.evaluate(() => window.A.R.marksF());
      assert(f2.hp.includes(await a.evaluate((u) => u, sara)), 'hp ' + JSON.stringify(f2));
      await a.click(`#rd-mk [data-act="mk-person"][data-u="${sara}"]`);
      await until(a, 'back again', () => !!document.querySelector('.pg-ov[data-p="1"] > svg.ink-o'));
      assert((await a.evaluate(() => window.A.R.marksPref())) === 'all', 'not back to all');
      return chip.t;
    });

    await step('Presets: «بتاعي بس» hides hers and keeps mine, «صفحة نضيفة» hides both, «الكل» brings hers back', async () => {
      await a.click('#rd-mk [data-act="mk-pre"][data-v="mine"]');
      await until(a, 'mine', () => !document.querySelector('.pg-ov[data-p="1"] > svg.ink-o'));
      assert(await a.$('.pg-ov[data-p="1"] > svg.ink-pen'), 'mine hidden on «بتاعي بس»');
      assert(!(await a.evaluate((b) => window.A.InkO.list(b).length, bookId)), 'list not empty');
      await a.click('#rd-mk [data-act="mk-pre"][data-v="none"]');
      await until(a, 'clean', () => !document.querySelector('.pg-ov[data-p="1"] > svg.ink-o') && !document.querySelector('.pg-ov[data-p="1"] > svg.ink-pen'));
      await a.click('#rd-mk [data-act="mk-pre"][data-v="all"]');
      await until(a, 'all', () => !!document.querySelector('.pg-ov[data-p="1"] > svg.ink-o') && !!document.querySelector('.pg-ov[data-p="1"] > .inko-f'));
      // from «بتاعي بس», turning only «خط إيدي» on shows hers and nothing else of the others
      await a.click('#rd-mk [data-act="mk-pre"][data-v="mine"]');
      await until(a, 'mine 2', () => !document.querySelector('.pg-ov[data-p="1"] > svg.ink-o'));
      await a.click('#rd-mk [data-act="mk-kind"][data-k="ink"]');
      await until(a, 'only ink', () => !!document.querySelector('.pg-ov[data-p="1"] > svg.ink-o'));
      const f = await a.evaluate(() => [window.A.R.marksPref(), window.A.R.marksF().hk.join()]);
      assert(f[0] === 'custom' && !f[1].includes('ink') && f[1].includes('hl'), 'custom ' + f);
      // all kinds off again → «بتاعي بس»
      await a.click('#rd-mk [data-act="mk-kind"][data-k="ink"]');
      await until(a, 'mine again', () => window.A.R.marksPref() === 'mine');
      await a.click('#rd-mk [data-act="mk-pre"][data-v="all"]');
      await until(a, 'all 2', () => !!document.querySelector('.pg-ov[data-p="1"] > svg.ink-o'));
    });

    await step('«من غير حرق» off shows page 3 and the count goes; on again hides it; reaching page 3 shows it', async () => {
      await a.click('#rd-mk [data-act="mk-nospoil"]');
      await until(a, 'page 3 drawn', () => !!document.querySelector('.pg-ov[data-p="3"] > svg.ink-o'));
      await until(a, 'ahead hidden', () => document.querySelector('#rd-ahead').hidden);
      await a.click('#rd-mk [data-act="mk-nospoil"]');
      await until(a, 'page 3 hidden', () => !document.querySelector('.pg-ov[data-p="3"] > svg.ink-o'));
      await until(a, 'ahead back', () => !document.querySelector('#rd-ahead').hidden);
      await a.click('#rd-mk [data-act="mk-close"]');
      await T(300);
      await shot(a, 'inko-4-ahead');
      await a.evaluate(() => window.A.R.goTo(3));
      await until(a, 'on page 3', () => window.A.R.current().page === 3, null, 8000);
      await until(a, 'page 3 shows once reached', () => !!document.querySelector('.pg-ov[data-p="3"] > svg.ink-o'));
      await a.evaluate(() => window.A.R.goTo(1));
      await T(600);
    });

    await step('Live: a new page of hers appears, a page taken back goes (S.ink changes repaint)', async () => {
      // page 2 is past my reach too: page 2 counted as read first
      await a.evaluate(() => window.A.R._markSeen(2));
      await a.evaluate(() => window.A.R.goTo(2));
      await until(a, 'on page 2', () => window.A.R.current().page === 2, null, 8000);
      await put(2, sara, [{ t: 'pen', i: 'p2', c: 'o', w: 64, p: zig(2400, 2000) }, { t: 'tx', i: 't2', c: 'p', z: 300, x: 2000, y: 3000, w: 5000, d: 'r', tx: 'سطر سارة' }]);
      await until(a, 'page 2 drawn', () => !!document.querySelector('.pg-ov[data-p="2"] > svg.ink-o text'));
      const own = await a.$$eval('.pg-ov[data-p="2"] > svg.ink-o path', (ps) => ps.map((p) => p.style.stroke).join());
      assert(!/--ink-g/.test(own), 'my green copy drawn on page 2: ' + own);
      await takeBack(2, sara);
      await until(a, 'page 2 gone', () => !document.querySelector('.pg-ov[data-p="2"] > svg.ink-o') && !document.querySelector('.pg-ov[data-p="2"] > .inko-f'));
      await a.evaluate(() => window.A.R.goTo(1));
      await T(600);
    });

    await step('After «تم» the page keeps her ink (InkO.spans in the trim)', async () => {
      const spans = await a.evaluate((b) => {
        const out = [];
        window.A.InkO.spans(b, (p, y0, y1) => out.push([p, y0, y1]));
        return out;
      }, bookId);
      assert(spans.length === 1 && spans[0][0] === 1 && spans[0][1] < 0.26 && spans[0][2] > 0.44, 'spans ' + JSON.stringify(spans));
      const band = await a.evaluate(() => window.A.R._band(1));
      assert(band && band[0] <= spans[0][1] + 0.001 && band[1] >= spans[0][2] - 0.001, `band ${band} vs ${spans[0]}`);
      return JSON.stringify(band);
    });

    /* The pen on and off the way the reader does it (as tests/e2e/ink.js). */
    const pen = async (want) => {
      await a.evaluate((w) => {
        const rd = document.querySelector('.rd');
        if ((rd.dataset.mode === 'ink') === w) return;
        const b = document.createElement('button');
        b.dataset.act = 'tool';
        b.dataset.tool = 'ink';
        b.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0';
        rd.appendChild(b);
        b.click();
        b.remove();
      }, want);
      await until(a, 'pen ' + (want ? 'on' : 'off'), (w) => document.querySelector('.rd').dataset.mode === (w ? 'ink' : 'none'), want);
      await T(400);
    };
    await step('The pen on: hers stays under mine, her face takes no touch', async () => {
      await pen(true);
      assert(await layerOn(a, 1), 'hers hidden with the pen on');
      const pe = await a.$eval('.pg-ov[data-p="1"] > .inko-f', (e) => getComputedStyle(e).pointerEvents);
      assert(pe === 'none', 'face pointer-events ' + pe);
      // under mine whatever the order ink.js leaves its layers in: what is on top at a point of her stroke is not hers
      const z = await a.$eval('.pg-ov[data-p="1"] > svg.ink-o', (s) => getComputedStyle(s).zIndex);
      assert(z === '-1', 'z-index with the pen on: ' + z);
      await pen(false);
    });

    /* every way of reading: the layer and the face on page 1 at its corner */
    const checkWay = async (label) => {
      await until(a, label + ': layer on page 1', () => !!document.querySelector('.pg-ov[data-p="1"] > svg.ink-o') && !!document.querySelector('.pg-ov[data-p="1"] > .inko-f'), null, 10000);
      const box = await ovBox(a, 1);
      const bb = await a.evaluate((b) => window.A.Ink.bbox(window.A.InkO.list(b, 1)[0]), bookId);
      const fr = await (await faceOn(a, 1)).boundingBox();
      const dx = fr.x + fr.width / 2 - (box.x + (box.w * bb[2]) / 10000);
      const dy = fr.y + fr.height / 2 - (box.y + (box.h * bb[1]) / 10000);
      const sv = await a.$eval('.pg-ov[data-p="1"] > svg.ink-o', (s) => { const r = s.getBoundingClientRect(); return [r.width, r.height]; });
      assert(Math.abs(sv[0] - box.w) < 1 && Math.abs(sv[1] - box.h) < 1, `${label}: layer ${sv} vs page ${box.w}×${box.h}`);
      // the face's scale in «صفحتين» (--mk) keeps its centre on the corner
      assert(Math.abs(dx) < 4 && Math.abs(dy) < 4, `${label}: face off the corner by ${dx.toFixed(1)},${dy.toFixed(1)}`);
      return `${label} ok`;
    };

    await step('Page by page', async () => {
      await a.evaluate(() => window.A.R._way('paged'));
      await T(900);
      await a.evaluate(() => window.A.R.goTo(1));
      await T(600);
      return checkWay('paged');
    });

    await step('«صفحتين» upright', async () => {
      await a.evaluate(() => window.A.R._way('spread'));
      await T(1200);
      await a.evaluate(() => window.A.R.goTo(1));
      await T(600);
      const r = await checkWay('spread');
      await a.evaluate(() => window.A.R._way('scroll'));
      await T(900);
      return r;
    });

    await step('Sideways (915×412)', async () => {
      await a.evaluate(() => window.A.R.close());
      await a.setViewportSize({ width: 915, height: 412 });
      await T(500);
      await openBook(a, bookId, 1);
      assert(await a.$('.rd.land'), 'not sideways');
      await a.evaluate(() => window.A.R.goToY(1, 0.2));
      await T(500);
      const r = await checkWay('sideways');
      await shot(a, 'inko-x-sideways');
      await a.evaluate(() => window.A.R.close());
      return r;
    });

    await step('Wide (1280×800) and zoomed in', async () => {
      await a.setViewportSize({ width: 1280, height: 800 });
      await T(500);
      await openBook(a, bookId, 1);
      const r1 = await checkWay('wide');
      const z0 = await a.evaluate(() => window.A.R._zoomNow());
      await a.evaluate((z) => window.A.R._zoom(z * 1.6), z0);
      await T(700);
      await a.evaluate(() => window.A.R.goToY(1, 0.2));
      await T(500);
      const r2 = await checkWay('wide zoomed');
      await a.evaluate(() => window.A.R.close());
      await a.setViewportSize({ width: 412, height: 915 });
      await T(500);
      return r1 + ', ' + r2;
    });

    await step('Night paper in a dark app (picture)', async () => {
      await a.emulateMedia({ colorScheme: 'dark' });
      await openBook(a, bookId, 1);
      await a.evaluate(() => window.A.R._theme('night'));
      await a.evaluate(() => window.A.R._zoom(window.A.R._fitZ())); // the wide step's zoom is kept for the book
      await T(500);
      await a.evaluate(() => window.A.R.goToY(1, 0.12));
      await T(700);
      const op = await a.$eval('.pg-ov[data-p="1"] > svg.ink-o .ink-o-hl', (g) => getComputedStyle(g).opacity);
      assert(Math.abs(+op - 0.3) < 0.01, 'night tint ' + op);
      // the toasts of opening the book (at the top while reading) would take this tap
      await a.evaluate(() => document.querySelectorAll('#toasts > *').forEach((e) => e.remove()));
      // «وقفت هنا» was left on this line by the steps before (leaving the book saves it): its tab would sit on the face
      if (await a.$('.pg-ov[data-p="1"] [data-act="place-off"]')) {
        await a.click('.pg-ov[data-p="1"] [data-act="place-off"]');
        await until(a, 'place line gone', () => !document.querySelector('.pg-ov[data-p="1"] .place-line'));
      }
      await a.locator('.pg-ov[data-p="1"] > .inko-f').click();
      await a.waitForSelector('.inko-pop', { timeout: 5000 });
      await shot(a, 'inko-5-dark');
      await a.keyboard.press('Escape');
      await until(a, 'Esc closes the card', () => !document.querySelector('.inko-pop'));
      assert(await a.evaluate(() => window.A.R.isOpen()), 'Esc closed the book too');
      await a.evaluate(() => window.A.R._theme('day'));
      await a.evaluate(() => window.A.R.close());
      await a.emulateMedia({ colorScheme: 'light' });
    });

    await step('No console errors', async () => {
      const errs = (a.__errors || []).filter((e) => !/favicon|fonts|404|ERR_INTERNET_DISCONNECTED|Failed to fetch|net::|write failed|ink save|snapshot/.test(e));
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
