#!/usr/bin/env node
/*
 * A finished book and the circle's reviews of it (notes63 B6). A lived-in circle: me (the owner) and a mate,
 * two circle books being read, each with a plan.
 *   - B6-1: «خلّصت الكتاب» on one of them moves it from «بنقرأ دلوقتي» to «خلّصته» on «كتبنا» (✓, the day, my
 *     stars); the search ranks it with the finished ones; every book finished → «مفيش كتاب دلوقتي.», no add card.
 *
 *   node tests/e2e/finished.js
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
const closeSheets = (p) =>
  p.evaluate(() => {
    const V = window.A.V;
    while (V.sheets && V.sheets.length) V.sheets[V.sheets.length - 1].close();
  }).then(() => T(250));
const day = (k) => new Date(Date.now() + k * 864e5).toISOString().slice(0, 10);

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const sql = (q, params) => env.fake.sql(q, params);
  const vp = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  let p, me, cid;
  const mate = '00000000-0000-4000-8000-0000000b6e01';
  const goBooks = async () => {
    await closeSheets(p);
    await p.evaluate(() => window.A.V.go('books'));
    await p.waitForSelector('#screen[data-route="books"] .books');
    await T(200);
  };
  // a member's progress doc, merged into what is there (or a new one)
  const putProg = async (b, u, data) => {
    const id = b + '~' + u;
    const up = await sql(`update public.docs set data = data || $3::jsonb, deleted = false, updated_at = now() where circle_id = $1 and col = 'prog' and id = $2 returning id`, [cid, id, JSON.stringify(data)]);
    if (!up.length) await sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'prog', $2, $3::jsonb)`, [cid, id, JSON.stringify(Object.assign({ b, u }, data))]);
  };
  const secIds =(sel) => p.evaluate((s) => [...document.querySelectorAll(`${s} [data-go^="book-"]`)].map((x) => x.dataset.go.slice(5)), sel);

  try {
    await step('Setup: my circle, a mate, two circle books being read with a plan', async () => {
      const u = await H.newUser(browser, env, 'b6fin@test.local', vp);
      p = u.page;
      await p.fill('#cn-name', 'حلقة الروايات');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'منى');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await p.evaluate(() => (window.A.Goals.off = true));
      me = await p.evaluate(() => window.A.S.me);
      cid = (await sql('select circle_id::text as c from public.circle_members where user_id = $1', [me]))[0].c;
      await sql(`insert into auth.users (id, email) values ($1, 'b6mate@test.local') on conflict do nothing`, [mate]);
      await sql(`insert into public.profiles (user_id, data) values ($1, '{"nick": "سارة"}') on conflict (user_id) do update set data = excluded.data`, [mate]);
      await sql(`insert into public.circle_members (circle_id, user_id, role) values ($1, $2, 'member') on conflict do nothing`, [cid, mate]);
      const now = new Date().toISOString();
      const wirds = [
        { id: 'w1', n: 1, from: 1, to: 20, start: day(-4), due: day(-3) },
        { id: 'w2', n: 2, from: 21, to: 40, start: day(-2), due: day(0) },
        { id: 'w3', n: 3, from: 41, to: 60, start: day(1), due: day(2) },
      ];
      const book = (id, title, at) => sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'books', $2, $3::jsonb)`, [cid, id, JSON.stringify({ title, author: 'مؤلف', pages: 60, status: 'reading', addedBy: me, addedAt: at, wirds })]);
      await book('bkA', 'رواية النهر', now);
      await book('bkB', 'تاريخ المدن', new Date(Date.now() - 1000).toISOString());
      await until(p, 'both books and the mate', () => window.A.S.books.size === 2 && window.A.S.members.size === 2, null, 15000);
      return 'circle ' + cid.slice(0, 8);
    });

    await step('B6-1: «خلّصت الكتاب» with stars and a review; the book moves to «خلّصته» on «كتبنا»', async () => {
      await goBooks();
      let now = await secIds('.lib-now');
      assert(now.includes('bkA') && now.includes('bkB'), 'before: ' + now);
      await p.evaluate(() => window.A.V.finishBook('bkA'));
      await p.waitForSelector('.sheet #fin-stars');
      await T(1500); // the sheet's rise; a badge or level-up the finish earned may open over it (a moment sheet)
      await p.evaluate(() => {
        const V = window.A.V;
        for (let i = 0; i < 5 && V.sheets.length && !V.sheets[V.sheets.length - 1].el.querySelector('#fin-stars'); i++) V.sheets[V.sheets.length - 1].close();
      });
      await T(400);
      await p.click('.sheet #fin-stars [data-star="4"]');
      await p.fill('.sheet #fin-review', 'رواية جميلة جدًا، النهاية فاجأتني');
      await p.click('.sheet [data-save]');
      await until(p, 'my together item', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.together === 'bkA' && x.rating === 4 && !x.virtual), null, 15000);
      await goBooks();
      now = await secIds('.lib-now');
      const fin = await secIds('.lib-fin');
      assert(!now.includes('bkA') && now.includes('bkB'), 'now: ' + now);
      assert(JSON.stringify(fin) === '["bkA"]', 'fin: ' + fin);
      const h = await p.textContent('.lib-fin h2');
      assert(h.includes('خلّصته'), 'heading: ' + h);
      assert(await p.$('.lib-fin .rcard.rc-sm .rc-done'), 'the ✓ and the day');
      assert((await p.$$('.lib-fin .rc-stars .st.on')).length === 4, 'my four stars');
      // order on the page: «بنقرأ دلوقتي», then «خلّصته» (no «الجاي» / «خلّصناها» here)
      const order = await p.evaluate(() => [...document.querySelectorAll('.books > .lib-sec')].map((s) => s.className));
      assert(order.indexOf('lib-sec lib-now') < order.indexOf('lib-sec lib-fin'), 'order: ' + order);
      // «رتّب» needs two books left in «بنقرأ دلوقتي»: no drag on one
      assert(!(await p.$('.lib-now .rcards[data-bo-drag]')), 'no drag on one book');
      return 'bkA under «خلّصته» with ★★★★';
    });

    await step('B6-1: the search ranks a book I finished with the finished ones (its compact row)', async () => {
      await p.evaluate(() => window.A.V.go('books', { q: 'ر' }));
      await p.waitForSelector('.books .lib-sec .rcard');
      const rows = await p.evaluate(() => [...document.querySelectorAll('.books .lib-sec .rcards > [data-go^="book-"]')].map((x) => x.dataset.go.slice(5) + (x.classList.contains('rc-sm') ? ':sm' : ':full')));
      const a = rows.indexOf('bkA:sm');
      const b = rows.indexOf('bkB:full');
      assert(a >= 0 && b >= 0 && b < a, 'rows: ' + rows);
      return rows.join(' ');
    });

    await step('B6-1: every book I read finished: «مفيش كتاب دلوقتي.», never the add card', async () => {
      await putProg('bkB', me, { finished: new Date().toISOString(), last: 60 });
      await until(p, 'bkB finished here', () => !!(window.A.D.prog('bkB') || {}).finished, null, 15000);
      await goBooks();
      const none = await p.textContent('.lib-none-now');
      assert(none.includes('مفيش كتاب دلوقتي') && !(await p.$('.lib-first')), 'empty: ' + none);
      assert(JSON.stringify(await secIds('.lib-fin')) === '["bkB","bkA"]', 'fin: ' + (await secIds('.lib-fin')));
      await sql(`update public.docs set data = data - 'finished', updated_at = now() where circle_id = $1 and col = 'prog' and id = $2`, [cid, 'bkB~' + me]);
      await until(p, 'bkB back to reading', () => !(window.A.D.prog('bkB') || {}).finished, null, 15000);
      return none.trim();
    });

    // the phone's day moves the way quests-safe.js moves it (U.today), then comes back
    const setDay = (k) => p.evaluate((k) => {
      const { U } = window.A;
      window.__today0 = window.__today0 || U.today;
      const d = U.addDays(window.__today0(), k);
      U.today = () => d;
      window.A.V.render();
      return d;
    }, k);
    const goHome = async () => {
      await closeSheets(p);
      await p.evaluate(() => window.A.V.go('home'));
      await p.waitForSelector('#screen[data-route="home"] .home');
      await T(200);
    };
    const homeIds = () => p.evaluate(() => window.A.V.homeBooks().map((b) => b.id));

    await step('B6-2: on Today the book I finished stays the day I finished it', async () => {
      await goHome();
      const ids = await homeIds();
      assert(ids.includes('bkA') && ids.includes('bkB'), 'today: ' + ids);
      assert((await p.$$('.hb-tabs .hb-tab')).length === 2, 'two book tabs');
      await p.evaluate(() => window.A.V.actions['home-book']({ dataset: { b: 'bkA' } }));
      await p.waitForSelector('.hero');
      const hero = await p.textContent('.hero');
      // its portions aren't all marked here, so the card may be a portion's; the strip still has it
      return 'strip: ' + ids.join(' ') + (hero.includes('وخلّصت الكتاب كمان') ? ' (hero: the book too)' : '');
    });

    await step('B6-2: the next day it is gone from Today: the strip, the card («رتّب كتبك» reads the same list), the widget', async () => {
      await setDay(1);
      await goHome();
      const ids = await homeIds();
      assert(JSON.stringify(ids) === '["bkB"]', 'tomorrow: ' + ids);
      assert(!(await p.$('.hb-tabs')), 'no strip with one book');
      assert(await p.$('.hero [data-go="book-bkB"]'), 'the card is bkB');
      const w = await p.evaluate(() => (window.A.Widget.primary() || {}).id);
      assert(w === 'bkB', 'widget: ' + w);
      assert(await p.evaluate(() => window.A.V.finishedBefore(window.A.S.books.get('bkA')) && !window.A.V.finishedBefore(window.A.S.books.get('bkB'))), 'finishedBefore');
      // every book I read finished before today: Today's own «no book» card, no new one
      await putProg('bkB', me, { finished: new Date().toISOString() }); // today, so yesterday seen from tomorrow
      await until(p, 'bkB finished', () => !!(window.A.D.prog('bkB') || {}).finished, null, 15000);
      await p.evaluate(() => window.A.V.render());
      await T(300);
      assert(JSON.stringify(await homeIds()) === '[]', 'none left: ' + (await homeIds()));
      const empty = await p.textContent('#screen .home .hero-empty');
      assert(/الكتاب الجاي/.test(empty), 'empty card: ' + empty);
      await sql(`update public.docs set data = data - 'finished', updated_at = now() where circle_id = $1 and col = 'prog' and id = $2`, [cid, 'bkB~' + me]);
      await until(p, 'bkB back to reading', () => !(window.A.D.prog('bkB') || {}).finished, null, 15000);
      await setDay(0);
      return 'gone the next day; none left → «يلا نختار الكتاب الجاي»';
    });

    // a member's review: their shelf row for the circle book (as V.finishBook's sheet saves it)
    const review = (u, id, rating, text, at) =>
      sql(`insert into public.shelf_books (user_id, id, data) values ($1, $2, $3::jsonb) on conflict (user_id, id) do update set data = excluded.data, deleted = false`, [u, id, JSON.stringify({ title: 'رواية النهر', author: 'مؤلف', status: 'read', rating, review: text, finished: day(0).slice(0, 7), pages: 60, together: 'bkA', tags: [], at, updatedAt: at })]);
    const goBook = async (bid) => {
      await closeSheets(p);
      await p.evaluate((b) => window.A.V.go('book-' + b), bid);
      await p.waitForSelector(`.bookpage [data-act="book-menu"][data-b="${bid}"]`);
      await T(200);
    };

    await step('B6-3: a book nobody reviewed has no «آراء الحلقة»; another member\'s review shows on the book\'s page', async () => {
      await goBook('bkB');
      assert(!(await p.$('#bp-revs')), 'a card on bkB');
      await putProg('bkA', mate, { finished: new Date(Date.now() - 3600e3).toISOString(), last: 60 });
      await review(mate, 'rvMate', 5, 'من أحلى الروايات اللي قريتها السنة دي. الشخصيات حقيقية جدًا والنهاية مفتوحة بشكل يخليك تفكر فيها أيام.', new Date(Date.now() - 3600e3).toISOString());
      await until(p, 'the mate\'s review here', (u) => window.A.V.shelfItems(u).some((x) => x.id === 'rvMate'), mate, 15000);
      await goBook('bkA');
      await p.waitForSelector('#bp-revs');
      // under the hero card, above the tabs
      const where = await p.evaluate(() => {
        const c = document.querySelector('#bp-revs');
        return c.previousElementSibling.classList.contains('bp-hero') && !!c.nextElementSibling.querySelector('.tabs');
      });
      assert(where, 'not between the hero and the tabs');
      const head = (await p.textContent('#bp-revs .bpr-head')).replace(/\s+/g, ' ');
      assert(head.includes('آراء الحلقة') && head.includes('★ ٤٫٥') && head.includes('رأيين'), 'head: ' + head);
      const rows = await p.$$eval('#bp-revs .bpr-row', (rs) => rs.map((r) => r.dataset.u));
      assert(rows.length === 2 && rows[0] === me && rows[1] === mate, 'rows (mine first): ' + rows);
      const t = await p.textContent(`#bp-revs .bpr-row[data-u="${mate}"] .bpr-t`);
      assert(t.includes('من أحلى الروايات'), 'text: ' + t);
      assert((await p.$$(`#bp-revs .bpr-row[data-u="${mate}"] .st.on`)).length === 5, 'five stars');
      // clamped to three lines
      const lines = await p.$eval(`#bp-revs .bpr-row[data-u="${mate}"] .bpr-t`, (e) => Math.round(e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight)));
      assert(lines <= 3, 'lines: ' + lines);
      assert(!(await p.$('#bp-revs .bpr-all')), 'no «كل الآراء» with two');
      // a tap opens that member's shelf item
      await p.click(`#bp-revs .bpr-row[data-u="${mate}"] .bpr-open`);
      await p.waitForSelector('.sheet.sd-sheet');
      const sd = await p.textContent('.sheet.sd-sheet');
      assert(sd.includes('رواية النهر') && sd.includes('من أحلى الروايات'), 'the shelf item: ' + sd.slice(0, 80));
      return head.trim();
    });

    await step('B6-3: more than two: «كل الآراء» (B12-5: no count, the heading has it) opens all of them in a sheet', async () => {
      const third = '00000000-0000-4000-8000-0000000b6e02';
      await sql(`insert into auth.users (id, email) values ($1, 'b6third@test.local') on conflict do nothing`, [third]);
      await sql(`insert into public.profiles (user_id, data) values ($1, '{"nick": "يوسف"}') on conflict (user_id) do update set data = excluded.data`, [third]);
      await sql(`insert into public.circle_members (circle_id, user_id, role) values ($1, $2, 'member') on conflict do nothing`, [cid, third]);
      await review(third, 'rvThird', 3, '', new Date().toISOString());
      await until(p, 'the third review', (u) => window.A.S.members.has(u) && window.A.V.shelfItems(u).some((x) => x.id === 'rvThird'), third, 15000);
      await goBook('bkA');
      await p.waitForSelector('#bp-revs .bpr-all');
      const all = (await p.textContent('#bp-revs .bpr-all')).trim();
      assert(all === 'كل الآراء', 'button: ' + all); // B12-5: the count is in the heading
      assert((await p.$$('#bp-revs .bpr-row')).length === 2, 'two rows on the card');
      await p.click('#bp-revs .bpr-all');
      await p.waitForSelector('.sheet.bpr-sheet');
      const rows = await p.$$eval('.sheet.bpr-sheet .bpr-row', (rs) => rs.map((r) => r.dataset.u));
      assert(rows.length === 3 && rows[0] === me && rows[1] === third && rows[2] === mate, 'sheet rows (mine, then newest): ' + rows);
      assert((await p.textContent('.sheet.bpr-sheet .bpr-sum')).includes('٣ آراء'), 'count');
      return '٣ آراء';
    });

    const myItems = (bid) => p.evaluate((b) => window.A.V.shelfItems(window.A.S.me).filter((x) => x.together === b && !x.virtual).map((x) => ({ id: x.id, rating: x.rating, review: x.review })), bid);

    await step('B6-4: finished without rating: the card offers «قيّم الكتاب» (B12-6: a pill on the heading row); the sheet saves, no confetti, prog.finished kept', async () => {
      // I finished bkB and closed the rating sheet (only the progress doc says so)
      const fin0 = new Date(Date.now() - 2 * 3600e3).toISOString();
      await putProg('bkB', me, { finished: fin0, last: 60 });
      await until(p, 'bkB finished', (f) => (window.A.D.prog('bkB') || {}).finished === f, fin0, 15000);
      await goBook('bkB');
      await p.waitForSelector('#bp-revs .bpr-rate');
      assert(!(await p.$('#bp-revs .bpr-row')), 'no rows yet');
      assert((await p.textContent('#bp-revs .bpr-rate')).trim() === 'قيّم الكتاب', 'button');
      // B12-6: one row: the pill sits on the heading's line
      const one = await p.evaluate(() => { const h = document.querySelector('#bp-revs .bpr-head h2').getBoundingClientRect(); const b = document.querySelector('#bp-revs .bpr-rate').getBoundingClientRect(); return b.top < h.bottom && b.bottom > h.top && !!document.querySelector('#bp-revs .bpr-head .bpr-rate'); });
      assert(one, 'the pill is not on the heading row');
      await p.evaluate(() => (window.__chimes = 0, window.__confetti = 0, (() => {
        const U = window.A.U;
        const c0 = U.chime, f0 = U.confetti;
        U.chime = (...a) => { if (a[0] === 'big') window.__chimes++; return c0.apply(U, a); };
        U.confetti = (...a) => { window.__confetti++; return f0.apply(U, a); };
      })()));
      await p.click('#bp-revs .bpr-rate');
      await p.waitForSelector('.sheet.rate-book #fin-stars');
      const title = await p.textContent('.sheet.rate-book .sh-head b');
      assert(title.includes('قيّم الكتاب') && !title.includes('خلّصت الكتاب'), 'title: ' + title);
      assert(!(await p.$('.sheet.rate-book .xp-lines')), 'no XP line');
      // B12-6: not on my shelf yet: one short line says where it goes; the cover is the smaller one
      const rs = await p.evaluate(() => ({ t: document.querySelector('.sheet.rate-book .celeb > p').textContent, w: Math.round(document.querySelector('.sheet.rate-book .cover').getBoundingClientRect().width) }));
      assert(rs.t === 'هيتحط في مكتبتك تحت «قريته»' && rs.w <= 100, JSON.stringify(rs));
      await T(400);
      await p.click('.sheet.rate-book #fin-stars [data-star="3"]');
      await p.fill('.sheet.rate-book #fin-review', 'مفيد بس طويل شوية');
      await p.click('.sheet.rate-book [data-save]');
      await until(p, 'my bkB item', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.together === 'bkB' && x.rating === 3), null, 15000);
      const fx = await p.evaluate(() => [window.__chimes, window.__confetti]);
      assert(fx[0] === 0 && fx[1] === 0, 'chime/confetti: ' + fx);
      assert((await p.evaluate(() => window.A.D.prog('bkB').finished)) === fin0, 'prog.finished written again');
      await goBook('bkB');
      await p.waitForSelector(`#bp-revs .bpr-row[data-u="${me}"]`);
      assert(!(await p.$('#bp-revs .bpr-rate')), 'the button stays after a review');
      return 'saved ★★★, finished kept';
    });

    await step('B6-4: «عدّل» on my row opens the sheet filled and updates the same item (no second one)', async () => {
      const before = await myItems('bkB');
      assert(before.length === 1, 'items before: ' + JSON.stringify(before));
      // B12-5: a round ✏️ pill, named for a screen reader
      const ed = await p.$eval(`#bp-revs .bpr-row[data-u="${me}"] .bpr-edit`, (e) => ({ t: e.textContent.trim(), a: e.getAttribute('aria-label'), w: Math.round(e.getBoundingClientRect().width) }));
      assert(!ed.t && /عدّل رأيك/.test(ed.a) && ed.w >= 44 && ed.w <= 48, JSON.stringify(ed));
      await p.click(`#bp-revs .bpr-row[data-u="${me}"] .bpr-edit`);
      await p.waitForSelector('.sheet.rate-book #fin-stars');
      const filled = await p.evaluate(() => [document.querySelector('.sheet.rate-book #fin-stars').dataset.v, document.querySelector('.sheet.rate-book #fin-review').value]);
      assert(filled[0] === '3' && filled[1] === 'مفيد بس طويل شوية', 'filled: ' + filled);
      await T(400);
      await p.click('.sheet.rate-book #fin-stars [data-star="5"]');
      await p.fill('.sheet.rate-book #fin-review', 'غيّرت رأيي: الجزء الأخير يستاهل');
      await p.click('.sheet.rate-book [data-save]');
      await until(p, 'updated', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.together === 'bkB' && x.rating === 5), null, 15000);
      const after = await myItems('bkB');
      assert(after.length === 1 && after[0].id === before[0].id && after[0].review.startsWith('غيّرت رأيي'), 'items after: ' + JSON.stringify(after));
      const rows = await sql(`select count(*)::int as n from public.shelf_books where user_id = $1 and not deleted and data ->> 'together' = 'bkB'`, [me]);
      assert(rows[0].n === 1, 'server rows: ' + rows[0].n);
      await goBook('bkB');
      await p.waitForSelector(`#bp-revs .bpr-row[data-u="${me}"]`);
      assert((await p.$$(`#bp-revs .bpr-row[data-u="${me}"] .st.on`)).length === 5, 'five stars on the card');
      return 'one item, ★★★★★';
    });

    await step('B6-5: the news card «خلص الكتاب» carries the stars and the review\'s first line; a tap scrolls to «آراء الحلقة»', async () => {
      await closeSheets(p);
      await p.evaluate(() => window.A.V.go('circle', { seg: 'news' }));
      const sel = `#news-list .ev .ev-rev[data-b="bkA"]`;
      await p.waitForSelector('#news-list .ev');
      // the mate's finish of bkA: their five stars and the first line of their words
      const card = await p.evaluateHandle((s) => [...document.querySelectorAll(s)].find((b) => b.closest('.ev').querySelector('[data-uid]').dataset.uid !== window.A.S.me), sel);
      assert(await card.evaluate((b) => !!b), 'no review line on the mate\'s card');
      const got = await card.evaluate((b) => [b.querySelectorAll('.st.on').length, (b.querySelector('.ev-rv-t') || {}).textContent || '', b.closest('.ev').textContent]);
      assert(got[0] === 5 && got[1].startsWith('من أحلى الروايات') && got[2].includes('خلص الكتاب'), 'card: ' + JSON.stringify(got).slice(0, 160));
      // the third member reviewed without finishing (no card); a finish without a review has no line
      await putProg('bkB', mate, { finished: new Date().toISOString(), last: 60 });
      await until(p, 'the mate finished bkB', (u) => !!(window.A.D.prog('bkB', u) || {}).finished, mate, 15000);
      await p.evaluate(() => window.A.V.render());
      await T(300);
      const bare = await p.evaluate((u) => [...document.querySelectorAll('#news-list .ev')].filter((e) => (e.querySelector('[data-uid]') || {}).dataset?.uid === u && e.textContent.includes('تاريخ المدن')).map((e) => !!e.querySelector('.ev-rev')), mate);
      assert(bare.length === 1 && bare[0] === false, 'bkB finish card: ' + bare);
      // (the list was drawn again: find the mate's line anew)
      await p.evaluate((s) => {
        const b = [...document.querySelectorAll(s)].find((x) => x.closest('.ev').querySelector('[data-uid]').dataset.uid !== window.A.S.me);
        b.setAttribute('data-t', 'mate');
        b.scrollIntoView({ block: 'center' });
      }, sel);
      await p.click(`${sel}[data-t="mate"]`);
      await p.waitForSelector('.bookpage #bp-revs');
      assert((await p.evaluate(() => window.A.V.state.route)) === 'book-bkA', 'route');
      await until(p, 'the card in view at the top', () => {
        const r = document.getElementById('bp-revs').getBoundingClientRect();
        return r.top >= 0 && r.top < 160;
      }, null, 5000);
      return 'stars + line; scrolled';
    });

    await step('No page errors', async () => {
      const errs = (p.__errors || []).filter((e) => !/favicon|fonts\.g|404 \(Not Found\)/.test(e));
      assert(!errs.length, errs.slice(0, 3).join('\n'));
    });
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fails = results.filter((r) => r === 'FAIL').length;
  console.log(`\n${results.length - fails} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
