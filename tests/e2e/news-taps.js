#!/usr/bin/env node
/*
 * notes64 A3: a line in the circle's news opens what it is about. Me (the owner, «منى») and a mate («سارة»), two
 * circle books; the news holds: a new book, a finished portion (its 👍, its small cover), a finished book, a shelf book
 * (one, then two), a rating of a shelf book, a book read alone (`pv`, never opens), a circle day off, a book's day
 * off, one for a book that's gone, a session, folded highlights with «+N». Each tap lands where it should; the face
 * opens the profile; Enter on a focused line opens it too.
 *
 *   node tests/e2e/news-taps.js        (SHOTS_DIR for a picture of the news)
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
const T = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'news-taps');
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
const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);
const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const sql = (q, params) => env.fake.sql(q, params);
  const vp = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  let p, me, cid;
  const mate = '00000000-0000-4000-8000-0000000a6401';
  const doc = (col, id, data) => sql('insert into public.docs (circle_id, col, id, data) values ($1, $2, $3, $4::jsonb)', [cid, col, id, JSON.stringify(data)]);
  const shelfRow = (u, id, data) =>
    sql(`insert into public.shelf_books (user_id, id, data) values ($1, $2, $3::jsonb) on conflict (user_id, id) do update set data = excluded.data, deleted = false`, [u, id, JSON.stringify(data)]);
  const closeSheets = () => p.evaluate(() => { const V = window.A.V; while (V.sheets && V.sheets.length) V.sheets[V.sheets.length - 1].close(); }).then(() => T(250));
  // back to the news, nothing open
  const news = async () => {
    await closeSheets();
    await p.evaluate(() => window.A.V.go('circle', { seg: 'news' }));
    await p.waitForSelector('#news-list .ev');
    await T(150);
  };
  // the news line whose words hold `txt` (and not `not`): what its text block opens with
  const card = (txt, not) => p.evaluate(([t, n]) => {
    const e = [...document.querySelectorAll('#news-list .ev')].find((x) => x.textContent.includes(t) && !(n && x.textContent.includes(n)));
    if (!e) return null;
    const g = e.querySelector(':scope > p');
    return { go: g.classList.contains('ev-go'), act: g.dataset.act || '', nk: g.dataset.nk || '', role: g.getAttribute('role') || '', tab: g.getAttribute('tabindex') };
  }, [txt, not || '']);
  // a tap on the line's headline (or `sel` inside it)
  const tapCard = (txt, sel, not) => p.evaluate(([t, s, n]) => {
    const e = [...document.querySelectorAll('#news-list .ev')].find((x) => x.textContent.includes(t) && !(n && x.textContent.includes(n)));
    if (!e) throw new Error('no news line with ' + t);
    const el = e.querySelector(s || '.ev-l1');
    if (!el) throw new Error('nothing to tap: ' + s);
    el.click();
  }, [txt, sel || '', not || '']).then(() => T(400));
  const where = () => p.evaluate(() => {
    const V = window.A.V;
    const sh = V.sheets && V.sheets[V.sheets.length - 1];
    const el = sh && [...document.querySelectorAll('.sheet-wrap')].pop();
    return { route: V.state.route, opts: JSON.parse(JSON.stringify(V.state.opts || {})), sheets: (V.sheets || []).length, sheet: el ? el.textContent.replace(/\s+/g, ' ').slice(0, 200) : '' };
  });

  try {
    await step('Setup: my circle, a mate, two books and a news line of each kind', async () => {
      const u = await H.newUser(browser, env, 'n64me@test.local', vp);
      p = u.page;
      await p.fill('#cn-name', 'حلقة الأخبار');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'منى');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await p.evaluate(() => (window.A.Goals.off = true));
      await p.evaluate(() => window.A.U.store.set('noSpoil', false));
      me = await p.evaluate(() => window.A.S.me);
      cid = (await sql('select circle_id::text as c from public.circle_members where user_id = $1', [me]))[0].c;
      await sql(`insert into auth.users (id, email) values ($1, 'n64mate@test.local') on conflict do nothing`, [mate]);
      await sql(`insert into public.profiles (user_id, data) values ($1, '{"nick": "سارة"}') on conflict (user_id) do update set data = excluded.data`, [mate]);
      await sql(`insert into public.circle_members (circle_id, user_id, role) values ($1, $2, 'member') on conflict do nothing`, [cid, mate]);
      const wirds = [
        { id: 'w1', n: 1, from: 1, to: 30, start: day(-10), due: day(-8) },
        { id: 'w2', n: 2, from: 31, to: 60, start: day(-7), due: day(5) },
      ];
      await doc('books', 'bkA', { title: 'رواية النهر', author: 'مؤلف', pages: 60, status: 'reading', addedBy: me, addedAt: ago(200), wirds });
      await doc('books', 'bkB', { title: 'مدن الملح', author: 'مؤلف', pages: 60, status: 'reading', addedBy: me, addedAt: ago(190), wirds });
      await doc('prog', 'bkA~' + mate, { b: 'bkA', u: mate, done: { w1: ago(30) }, last: 30 });
      await doc('prog', 'bkB~' + mate, { b: 'bkB', u: mate, finished: ago(40), last: 60 });
      // shelf: one book (an hour of its own), two books (another hour), a rating of an older one, a book read alone
      await shelfRow(mate, 'sh1', { title: 'الكتاب الوحيد', author: 'أ', status: 'read', at: ago(50), updatedAt: ago(50), tags: [] });
      await shelfRow(mate, 'sh2', { title: 'كتاب اتنين أ', author: 'ب', status: 'read', at: ago(60), updatedAt: ago(60), tags: [] });
      await shelfRow(mate, 'sh3', { title: 'كتاب اتنين ب', author: 'ج', status: 'read', at: ago(60), updatedAt: ago(60), tags: [] });
      await shelfRow(mate, 'rt1', { title: 'كتاب متقيّم', author: 'د', status: 'read', rating: 4, at: ago(400), rateAt: ago(36), updatedAt: ago(36), tags: [] }); // a day+ from the book read alone: its own card at any hour
      await shelfRow(mate, 'pv1', { title: 'سر', author: 'س', status: 'read', pv: 1, at: ago(10), readAt: ago(10), updatedAt: ago(10), tags: [] });
      // days off: the circle's, a book's, a gone book's
      await doc('offs', 'of1', { by: me, at: ago(5), add: true, date: day(3) });
      await doc('offs', 'of2', { kind: 'plan', b: 'bkA', by: me, at: ago(6), what: { k: 'off', add: true, date: day(4) } });
      await doc('offs', 'of3', { kind: 'plan', b: 'bkGone', by: me, at: ago(7), what: { k: 'off', add: true, date: day(4) } });
      // a session
      const start = new Date(Date.now() + 2 * 864e5).toISOString();
      await doc('sessions', 'ss1', { b: 'bkA', start, url: 'https://meet.example.com/room', w: '', note: '', by: me, at: ago(3), status: 'on', changedAt: ago(3), going: {} });
      // six highlights in a row (one card, «+2»)
      for (let i = 0; i < 6; i++) await doc('notes', 'h' + i, { b: 'bkA', page: 2 + i, kind: 'hl', rect: { x: 0.1, y: 0.2, w: 0.6, h: 0.05 }, color: '', text: 'تظليل رقم ' + i, by: mate, at: ago(1 + i * 0.1), wid: 'w1', likes: {}, replies: {} });
      await until(p, 'everything came', () => {
        const S = window.A.S;
        return S.books.size === 2 && S.members.size === 2 && S.offs && S.offs.size === 3 && S.notes.size === 6 && S.shelf.get('00000000-0000-4000-8000-0000000a6401') && window.A.V.shelfItems('00000000-0000-4000-8000-0000000a6401').length >= 5;
      }, null, 15000);
      await news();
      fs.mkdirSync(OUT, { recursive: true });
      await p.screenshot({ path: path.join(OUT, 'news.png'), fullPage: true });
      return 'circle ' + cid.slice(0, 8);
    });

    await step('«كتاب جديد» and «خلص الكتاب» open the book page', async () => {
      await news();
      const c = await card('كتاب جديد', 'مدن الملح');
      assert(c && c.go && c.nk === 'book' && c.role === 'button' && c.tab === '0', 'new book line: ' + JSON.stringify(c));
      await tapCard('كتاب جديد', '', 'مدن الملح');
      let w = await where();
      assert(w.route === 'book-bkA', 'new book went to ' + JSON.stringify(w));
      await news();
      await tapCard('خلص الكتاب');
      w = await where();
      assert(w.route === 'book-bkB', 'finished book went to ' + JSON.stringify(w));
    });

    await step('«خلّص الورد» opens the portion sheet; its 👍 reacts and stays; its small cover opens the book', async () => {
      await news();
      await tapCard('الورد ١ خلص');
      let w = await where();
      assert(w.route === 'circle' && w.sheets === 1, 'no portion sheet: ' + JSON.stringify(w));
      await news();
      await tapCard('الورد ١ خلص', '.rxp');
      w = await where();
      assert(w.route === 'circle' && w.sheets === 0, 'the 👍 navigated: ' + JSON.stringify(w));
      await until(p, 'my reaction', () => [...document.querySelectorAll('#news-list .ev')].some((e) => e.textContent.includes('الورد ١ خلص') && e.querySelector('.rxp.on')));
      await tapCard('الورد ١ خلص', '.nc-cv.go');
      w = await where();
      assert(w.route === 'book-bkA', 'the cover went to ' + JSON.stringify(w));
    });

    await step('Shelf: one book opens that item, two open the mate\'s shelf; a rating opens the item; a book read alone opens nothing', async () => {
      await news();
      await tapCard('الكتاب الوحيد');
      let w = await where();
      assert(w.sheets === 1 && w.sheet.includes('الكتاب الوحيد'), 'one shelf book: ' + JSON.stringify(w));
      await news();
      await tapCard('كتاب اتنين أ');
      w = await where();
      assert(w.route === 'shelf' && w.opts.uid === mate && !w.sheets, 'two shelf books: ' + JSON.stringify(w));
      await news();
      await tapCard('كتاب متقيّم', '.ev-l1');
      w = await where();
      assert(w.sheets === 1 && w.sheet.includes('كتاب متقيّم'), 'a rating: ' + JSON.stringify(w));
      await news();
      const c = await card('كتاب لوحده');
      assert(c && !c.go && !c.act && !c.role, 'a book read alone is tappable: ' + JSON.stringify(c));
      await tapCard('كتاب لوحده');
      w = await where();
      assert(w.route === 'circle' && !w.sheets, 'a book read alone opened something: ' + JSON.stringify(w));
    });

    await step('Days off: the circle\'s → the days off; a book\'s → its plan; a gone book\'s → nothing', async () => {
      await news();
      const gone = await p.evaluate(() => [...document.querySelectorAll('#news-list .ev')].filter((e) => e.querySelector(':scope > p[data-nk="plan"]')).length);
      assert(gone === 1, 'book day-off lines that open: ' + gone);
      await p.evaluate(() => document.querySelector('#news-list .ev > p[data-nk="off"] .ev-l1').click());
      await T(400);
      let w = await where();
      assert(w.sheets === 1, 'no days off sheet: ' + JSON.stringify(w));
      await news();
      await p.evaluate(() => document.querySelector('#news-list .ev > p[data-nk="plan"] .ev-l1').click());
      await T(400);
      w = await where();
      assert(w.route === 'book-bkA' && w.opts.tab === 'plan', 'a book day off: ' + JSON.stringify(w));
      await news();
      // the three day-off lines (jade, not a portion): the circle's and bkA's open, the gone book's doesn't
      const lines = await p.evaluate(() => [...document.querySelectorAll('#news-list .ev.jade')].filter((e) => !e.textContent.includes('الورد')).map((e) => !!e.querySelector(':scope > p.ev-go')));
      assert(lines.length === 3 && lines.filter((x) => !x).length === 1, 'the gone book\'s line is tappable: ' + JSON.stringify(lines));
    });

    await step('A session opens the book\'s «المجلس»', async () => {
      await news();
      await tapCard('جلسة جديدة');
      const w = await where();
      assert(w.route === 'circle' && w.opts.seg === 'chat' && w.opts.mb === 'bkA', 'session: ' + JSON.stringify(w));
    });

    await step('Folded highlights: «+N» opens the book\'s notes; the face opens the profile; Enter on a focused line opens it', async () => {
      await news();
      await p.evaluate(() => document.querySelector('#news-list .ncard.hls .hls-more').click());
      await T(400);
      let w = await where();
      assert(w.route === 'book-bkA' && w.opts.tab === 'notes', '+N: ' + JSON.stringify(w));
      await news();
      await tapCard('خلص الكتاب', '.ev-av');
      w = await where();
      assert(w.route === 'me' && w.opts.uid === mate, 'the face: ' + JSON.stringify(w));
      await news();
      await p.evaluate(() => [...document.querySelectorAll('#news-list .ev > p.ev-go')].find((e) => e.textContent.includes('خلص الكتاب')).focus());
      await p.keyboard.press('Enter');
      await T(400);
      w = await where();
      assert(w.route === 'book-bkB', 'Enter: ' + JSON.stringify(w));
    });

    await step('No console errors', async () => {
      const errs = (p.__errors || []).filter((e) => !/favicon|fonts|404/.test(e));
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
