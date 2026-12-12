#!/usr/bin/env node
/*
 * notes63 B14: reviews in the export and the notebook, shelf news, the review XP limit, a friend's shelf in neutral
 * words, the «قريناه سوا» filter, exporting my shelf. A lived-in circle: me (the owner, «منى») and a mate («سارة»),
 * two circle books: bkA finished by both of us (each with a review), bkC the mate finished and reviewed while I am
 * still at its start (a review past my reach).
 *
 *   node tests/e2e/shelf-b14.js           (PICS=<dir> also writes the PDF pages it draws there)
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
const PICS = process.env.PICS || '';

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const sql = (q, params) => env.fake.sql(q, params);
  const vp = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  let p, me, cid;
  const mate = '00000000-0000-4000-8000-0000000b1401';
  const putProg = async (b, u, data) => {
    const id = b + '~' + u;
    const up = await sql(`update public.docs set data = data || $3::jsonb, deleted = false, updated_at = now() where circle_id = $1 and col = 'prog' and id = $2 returning id`, [cid, id, JSON.stringify(data)]);
    if (!up.length) await sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'prog', $2, $3::jsonb)`, [cid, id, JSON.stringify(Object.assign({ b, u }, data))]);
  };
  // a shelf row of a member (as the app saves it)
  const shelfRow = (u, id, data) =>
    sql(`insert into public.shelf_books (user_id, id, data) values ($1, $2, $3::jsonb) on conflict (user_id, id) do update set data = excluded.data, deleted = false`, [u, id, JSON.stringify(data)]);
  const lastText = () => p.evaluate(() => window.A.V.lastExport.blob.text());
  const runExport = async (opts, fmt) => {
    await closeSheets(p);
    await p.evaluate(() => (window.A.V.lastExport = null));
    await p.evaluate((o) => window.A.V.exportSheet(o), opts);
    await p.waitForSelector('.sheet.ex-sheet .ex');
    await T(400); // the sheet's rise
    await p.$eval(`.ex-fmt[data-fmt="${fmt}"]`, (e) => e.click());
    await T(200);
  };
  const tap = (sel) => p.$eval(sel, (e) => e.click()).then(() => T(200));
  const go = async () => {
    await tap('.ex [data-run]');
    await until(p, 'the file', () => window.A.V.lastExport && !document.querySelector('.ex.busy'), null, 30000);
  };

  try {
    await step('Setup: my circle, a mate, two circle books with reviews', async () => {
      const u = await H.newUser(browser, env, 'b14me@test.local', vp);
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
      await sql(`insert into auth.users (id, email) values ($1, 'b14mate@test.local') on conflict do nothing`, [mate]);
      await sql(`insert into public.profiles (user_id, data) values ($1, '{"nick": "سارة"}') on conflict (user_id) do update set data = excluded.data`, [mate]);
      await sql(`insert into public.circle_members (circle_id, user_id, role) values ($1, $2, 'member') on conflict do nothing`, [cid, mate]);
      const now = new Date().toISOString();
      const wirds = [
        { id: 'w1', n: 1, from: 1, to: 30, start: day(-10), due: day(-8) },
        { id: 'w2', n: 2, from: 31, to: 60, start: day(-7), due: day(-5) },
      ];
      const book = (id, title, status) => sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'books', $2, $3::jsonb)`, [cid, id, JSON.stringify({ title, author: 'مؤلف', pages: 60, status, addedBy: me, addedAt: now, wirds })]);
      await book('bkA', 'رواية النهر', 'done');
      await book('bkC', 'مدن الملح', 'reading');
      const t1 = new Date(Date.now() - 3 * 864e5).toISOString();
      await putProg('bkA', me, { finished: t1, last: 60 });
      await putProg('bkA', mate, { finished: t1, last: 60 });
      await putProg('bkC', mate, { finished: t1, last: 60 });
      await putProg('bkC', me, { last: 5 });
      await shelfRow(me, 'rvMe', { title: 'رواية النهر', author: 'مؤلف', status: 'read', rating: 4, review: 'النهاية فاجأتني، والشخصيات حقيقية', finished: t1.slice(0, 7), pages: 60, together: 'bkA', tags: [], at: t1, updatedAt: t1 });
      await shelfRow(mate, 'rvMateA', { title: 'رواية النهر', author: 'مؤلف', status: 'read', rating: 5, review: 'من أحلى الروايات اللي قريتها السنة دي', finished: t1.slice(0, 7), pages: 60, together: 'bkA', tags: [], at: t1, updatedAt: t1 });
      await shelfRow(mate, 'rvMateC', { title: 'مدن الملح', author: 'مؤلف', status: 'read', rating: 2, review: 'السر في آخر فصل: البطل يموت', finished: t1.slice(0, 7), pages: 60, together: 'bkC', tags: [], at: t1, updatedAt: t1 });
      // one note of mine in bkA (the notebook lists books by their notes)
      await sql('insert into public.docs (circle_id, col, id, data) values ($1, $2, $3, $4)', [cid, 'notes', 'nMeA', JSON.stringify({ b: 'bkA', page: 10, kind: 'quote', rect: { x: 0.1, y: 0.2, w: 0.6, h: 0.05 }, color: '', text: 'الكلام اللي بيفضل', by: me, at: t1, wid: 'w1', likes: {}, replies: {} })]);
      await until(p, 'books, the mate and the reviews', (u) => window.A.S.books.size === 2 && window.A.S.members.size === 2 && window.A.V.bookReviews('bkA').length === 2 && window.A.V.bookReviews('bkC').length === 1 && !!window.A.V.shelfItems(u), mate, 15000);
      return 'circle ' + cid.slice(0, 8);
    });

    await step('B14-1: the text export carries «آراء الحلقة» (stars, who, words) for whoever «مين» picks', async () => {
      await runExport({ b: 'bkA' }, 'text');
      // «مين»: the whole circle
      await p.evaluate(() => document.querySelector('.ex-more').setAttribute('open', ''));
      await tap('[data-who="all"]');
      await T(200);
      const cnt = await p.textContent('#ex-count');
      assert(/رأيين/.test(cnt), 'count line: ' + cnt);
      await go();
      const t = await lastText();
      assert(t.includes('آراء الحلقة') && t.includes('سارة — ★★★★★') && t.includes('من أحلى الروايات') && t.includes('منى — ★★★★☆') && t.includes('النهاية فاجأتني'), 'text:\n' + t.slice(0, 400));
      // «أنا بس»: only mine
      await runExport({ b: 'bkA' }, 'text');
      await p.evaluate(() => document.querySelector('.ex-more').setAttribute('open', ''));
      await tap('[data-who="me"]');
      await T(200);
      await go();
      const t2 = await lastText();
      assert(t2.includes('النهاية فاجأتني') && !t2.includes('من أحلى الروايات'), 'only me:\n' + t2.slice(0, 400));
      return 'both, then mine only';
    });

    await step('B14-1: a review past my reach stays out («من غير حرق»); the backup keeps the reviews, a restore leaves them', async () => {
      await runExport({}, 'backup');
      await p.evaluate(() => document.querySelector('.ex-more').setAttribute('open', ''));
      await tap('[data-who="all"]');
      await T(200);
      await go();
      const j = JSON.parse(await lastText());
      const revs = j.revs || [];
      assert(revs.length === 2 && revs.every((r) => r.key === 'bkA') && revs.some((r) => r.by === mate && r.rating === 5 && r.name === 'سارة') && revs.some((r) => r.by === me && r.mine && r.review.startsWith('النهاية')), 'revs: ' + JSON.stringify(revs));
      assert(!JSON.stringify(j).includes('البطل يموت'), 'the spoiler went out');
      assert(j.books.some((b) => b.key === 'bkA'), 'bkA has its group with reviews alone');
      // a restore of that file brings no review and adds no note or shelf item
      const before = await p.evaluate(() => [window.A.S.myNotes.size, window.A.V.shelfItems(window.A.S.me).length]);
      await closeSheets(p);
      await p.evaluate(async (txt) => {
        const f = new File([txt], 'b.json', { type: 'application/json' });
        await window.A.V.importFile(f);
      }, JSON.stringify(j));
      await p.waitForSelector('.sheet .imp');
      const run = await p.$('.sheet .imp [data-run]:not([disabled])');
      if (run) await run.click();
      await T(1200);
      await closeSheets(p);
      const after = await p.evaluate(() => [window.A.S.myNotes.size, window.A.V.shelfItems(window.A.S.me).length]);
      assert(JSON.stringify(before) === JSON.stringify(after), `restore changed things: ${before} → ${after}`);
      return `${revs.length} reviews, no spoiler`;
    });

    await step('B14-1: the PDF report and «ذكرى الكتاب» carry the reviews (drawn to pictures)', async () => {
      await runExport({ b: 'bkA' }, 'pdf');
      await p.evaluate(() => document.querySelector('.ex-more').setAttribute('open', ''));
      await tap('[data-who="all"]');
      await T(200);
      await go();
      const draw = (name) => p.evaluate(async () => {
        const buf = new Uint8Array(await window.A.V.lastExport.blob.arrayBuffer());
        const doc = await window.A.R.openPdf(buf);
        const pg = await doc.getPage(doc.numPages);
        const v = pg.getViewport({ scale: 1 });
        const cv = document.createElement('canvas');
        cv.width = v.width;
        cv.height = v.height;
        await pg.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise;
        return { n: doc.numPages, png: cv.toDataURL('image/png') };
      });
      const r = await draw();
      assert(r.n >= 1, 'pages ' + r.n);
      if (PICS) fs.writeFileSync(path.join(PICS, 'B14-1-report.png'), Buffer.from(r.png.split(',')[1], 'base64'));
      await closeSheets(p);
      await p.evaluate(() => (window.A.V.lastExport = null));
      await p.evaluate(() => window.A.V.memoryBook('bkA'));
      await p.waitForSelector('.sheet .ex.mem [data-run]');
      await p.click('.sheet .ex.mem [data-run]');
      await until(p, 'the keepsake', () => window.A.V.lastExport && /ذكرى/.test(window.A.V.lastExport.filename), null, 40000);
      // the reviews' page: the one before the last
      const m = await p.evaluate(async () => {
        const buf = new Uint8Array(await window.A.V.lastExport.blob.arrayBuffer());
        const doc = await window.A.R.openPdf(buf);
        const out = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const pg = await doc.getPage(i);
          const v = pg.getViewport({ scale: 1 });
          const cv = document.createElement('canvas');
          cv.width = v.width;
          cv.height = v.height;
          await pg.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise;
          out.push(cv.toDataURL('image/png'));
        }
        return out;
      });
      if (PICS) m.forEach((png, i) => fs.writeFileSync(path.join(PICS, `B14-1-memory-${i + 1}.png`), Buffer.from(png.split(',')[1], 'base64')));
      return `report ${r.n} pages, keepsake ${m.length} pages`;
    });

    await step('B14-1: the notebook\'s page of a book shows my stars and words; a tap opens my shelf item', async () => {
      await closeSheets(p);
      await p.evaluate(() => window.A.V.go('quotes', { bk: 'bkA' }));
      await p.waitForSelector('.qn-bookpage .qn-rev');
      const r = await p.$eval('.qn-rev', (e) => ({ st: e.querySelectorAll('.st.on').length, t: (e.querySelector('.qn-rev-t') || {}).textContent || '', h: Math.round(e.getBoundingClientRect().height) }));
      assert(r.st === 4 && r.t.startsWith('النهاية فاجأتني') && r.h >= 44, JSON.stringify(r));
      await p.click('.qn-rev');
      await p.waitForSelector('.sheet.sd-sheet');
      const sd = await p.textContent('.sheet.sd-sheet');
      assert(sd.includes('رواية النهر'), 'sheet: ' + sd.slice(0, 80));
      await closeSheets(p);
      return '★★★★ + words';
    });

    // ---------- B14-2: shelf news ----------
    const goNews = async () => {
      await closeSheets(p);
      await p.evaluate(() => window.A.V.go('circle', { seg: 'news' }));
      await p.waitForSelector('#news-list');
      await T(250);
    };
    // the news cards of a member that came from their shelf (B14-2's own kind)
    const libCards = (u) => p.evaluate((u) => [...document.querySelectorAll('#news-list .ev')].filter((e) => e.querySelector('.ev-b') && (e.querySelector('[data-uid]') || {}).dataset?.uid === u && /^(تقييم|تقييمات|اتقرا|في المكتبة):/.test(e.querySelector('.ev-l1').textContent.trim())).map((e) => ({ l1: e.querySelector('.ev-l1').textContent.trim(), tiles: [...e.querySelectorAll('.lib-rev')].map((t) => ({ lock: t.classList.contains('locked'), st: t.querySelectorAll('.st.on').length, t: (t.querySelector('.ev-rv-t') || {}).textContent || '' })), all: e.textContent })), u);

    await step('B14-2: a book of mine moved to «قريته», then rated: one card that day, a noun first («اتقرا»، then «تقييم»)', async () => {
      const old = new Date(Date.now() - 5 * 864e5).toISOString();
      await shelfRow(me, 'myWant', { title: 'ساق البامبو', author: 'سعود السنعوسي', status: 'want', rating: 0, review: '', tags: [], pages: 390, at: old, updatedAt: old });
      await until(p, 'my want item', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.id === 'myWant'), null, 15000);
      await p.evaluate(() => window.A.V.saveShelfItem('myWant', { status: 'read', finished: new Date().toISOString().slice(0, 7) }));
      await until(p, 'readAt stamped', () => !!((window.A.S.shelf.get(window.A.S.me).items || {}).myWant || {}).readAt, null, 10000);
      await goNews();
      let c = await libCards(me);
      assert(c.length === 1 && c[0].l1 === 'اتقرا: «ساق البامبو»' && !c[0].tiles.length, 'after the move: ' + JSON.stringify(c));
      await p.evaluate(() => window.A.V.saveShelfItem('myWant', { rating: 4, review: 'رواية عن الهوية\nوالسطر التاني' }));
      await until(p, 'rateAt stamped', () => !!((window.A.S.shelf.get(window.A.S.me).items || {}).myWant || {}).rateAt, null, 10000);
      await goNews();
      c = await libCards(me);
      assert(c.length === 1 && c[0].l1 === 'تقييم: «ساق البامبو»' && c[0].tiles.length === 1 && c[0].tiles[0].st === 4 && c[0].tiles[0].t === 'رواية عن الهوية', 'after rating: ' + JSON.stringify(c));
      return c[0].l1;
    });

    await step('B14-2: a friend\'s day: two ratings in one card; a circle book past my reach is locked; a book read alone is never named', async () => {
      const now = new Date().toISOString();
      const old = new Date(Date.now() - 20 * 864e5).toISOString();
      await shelfRow(mate, 'mtShelf', { title: 'عزازيل', author: 'يوسف زيدان', status: 'read', rating: 3, review: 'لغة حلوة بس طويلة', finished: '2026-01', tags: [], pages: 380, at: old, updatedAt: now, rateAt: now });
      // her review of bkC (a circle book I am still at the start of), rated today (she finished it three days ago)
      const t1 = new Date(Date.now() - 3 * 864e5).toISOString();
      await shelfRow(mate, 'rvMateC', { title: 'مدن الملح', author: 'مؤلف', status: 'read', rating: 2, review: 'السر في آخر فصل: البطل يموت', finished: t1.slice(0, 7), pages: 60, together: 'bkC', tags: [], at: t1, updatedAt: now, rateAt: now });
      await until(p, 'her items', (u) => window.A.V.shelfItems(u).some((x) => x.id === 'mtShelf') && !!(window.A.V.shelfItems(u).find((x) => x.id === 'rvMateC') || {}).rateAt, mate, 15000);
      await goNews();
      const c = await libCards(mate);
      assert(c.length === 1, 'cards: ' + JSON.stringify(c));
      assert(c[0].l1 === 'تقييمات: «عزازيل»، «مدن الملح»' || c[0].l1 === 'تقييمات: «مدن الملح»، «عزازيل»', 'line: ' + c[0].l1);
      const open = c[0].tiles.find((t) => !t.lock), locked = c[0].tiles.find((t) => t.lock);
      assert(open && open.st === 3 && open.t === 'لغة حلوة بس طويلة', 'open tile: ' + JSON.stringify(c[0].tiles));
      assert(locked && locked.st === 0 && /من غير حرق/.test(locked.t) && !c[0].all.includes('البطل يموت'), 'locked tile: ' + JSON.stringify(c[0].tiles));
      // a private book of hers put on her shelf (`pv`): «🔒 كتاب لوحده», never its title or words
      await shelfRow(mate, 'mtPv', { title: 'مذكراتي السرية', author: 'س', status: 'read', rating: 5, review: 'كلام عن الكتاب', finished: '2026-12', tags: [], pages: 100, at: now, updatedAt: now, rateAt: now, pv: 1 });
      await until(p, 'the pv item', (u) => window.A.V.shelfItems(u).some((x) => x.title === 'مذكراتي السرية'), mate, 15000);
      await goNews();
      const c2 = await libCards(mate);
      const all = await p.textContent('#news-list');
      assert(c2.length === 1 && c2[0].l1.includes('🔒 كتاب لوحده') && !all.includes('مذكراتي السرية') && !all.includes('كلام عن الكتاب'), 'pv: ' + JSON.stringify(c2));
      // the kind chip «المكتبة» keeps these cards only
      const chip = await p.$('.feed-k [data-k="lib"]');
      assert(chip, 'no «المكتبة» chip');
      await chip.evaluate((e) => e.click());
      await T(300);
      const kinds = await p.evaluate(() => [...document.querySelectorAll('#news-list .ev .ev-l1, #news-list .ncard')].map((e) => e.textContent.trim().split(':')[0]));
      assert(kinds.length >= 2 && kinds.every((k) => /^(تقييم|تقييمات|اتقرا|في المكتبة|جديد في المكتبة)$/.test(k)), 'filtered: ' + kinds);
      await p.evaluate(() => window.A.V.actions['news-k']({ dataset: { k: '' } }));
      return c[0].l1;
    });

    await step('B14-1: a circle book I don\'t read («مش دلوقتي»): her review of it is open (owner, 2026-12-12)', async () => {
      await putProg('bkC', me, { in: 0 });
      await until(p, 'my «مش دلوقتي»', () => (window.A.D.prog('bkC') || {}).in === 0, null, 15000);
      assert(await p.evaluate((m) => !window.A.V.reviewSpoils(m, 'bkC'), mate), 'still a spoiler');
      await goNews();
      const c = await libCards(mate);
      const tile = c.length ? c[0].tiles.find((t) => t.st === 2) : null;
      assert(tile && !tile.lock && tile.t.includes('البطل يموت'), 'tile: ' + JSON.stringify(c));
      // back in: locked again
      await sql(`update public.docs set data = data - 'in', updated_at = now() where circle_id = $1 and col = 'prog' and id = $2`, [cid, 'bkC~' + me]);
      await until(p, 'back in', () => (window.A.D.prog('bkC') || {}).in === undefined, null, 15000);
      assert(await p.evaluate((m) => window.A.V.reviewSpoils(m, 'bkC'), mate), 'not locked again');
      return 'open, then locked again';
    });

    await step('B14-2: nothing in «الجديد ليك» from a rating (the news only)', async () => {
      const inbox = await p.evaluate(() => (window.A.V.inboxItems ? window.A.V.inboxItems() : []).map((x) => x.kind));
      assert(!inbox.some((k) => /lib|rate|shelf/.test(String(k))), 'inbox: ' + inbox);
      return 'inbox kinds: ' + (inbox.join(' ') || 'none');
    });

    // ---------- B14-3: the review XP limit ----------
    await step('B14-3: G.reviewXp: the old rule before G.REVIEW_V2; from it once per book and three a day', async () => {
      const r = await p.evaluate(() => {
        const G = window.A.G;
        const v0 = G.REVIEW_V2;
        G.REVIEW_V2 = '2026-06-01';
        const long = 'كلام كفاية عن الكتاب ده كله يعني';
        const it = (title, at, extra) => Object.assign({ title, author: 'م', status: 'read', review: long, at, updatedAt: at }, extra || {});
        const entries = [
          ['o1', it('قديم', '2026-05-01T10:00:00Z', { updatedAt: '2026-05-03T10:00:00Z' })], // old: on its last save
          ['o2', it('قديم', '2026-05-02T10:00:00Z')], // the same book, old: still counts (never taken away)
          ['a', it('أ', '2026-07-01T10:00:00Z')],
          ['b', it('ب', '2026-07-01T11:00:00Z')],
          ['c', it('ج', '2026-07-01T12:00:00Z')],
          ['d', it('د', '2026-07-01T13:00:00Z')], // the 4th that day: none
          ['e', it('أ', '2026-07-02T10:00:00Z')], // «أ» again: none
          ['f', it('هـ', '2026-05-20T10:00:00Z', { revAt: '2026-07-02T09:00:00Z' })], // added before, reviewed after: its review's day
          ['g', it('و', '2026-07-03T10:00:00Z', { review: 'قصير' })], // under 20 characters: no review
          ['h', it('قديم', '2026-07-04T10:00:00Z')], // a new copy of the old book: none
        ];
        const m = G.reviewXp(entries);
        G.REVIEW_V2 = v0;
        return [...m.entries()].map(([k, d]) => `${k}:${d}`).sort();
      });
      const want = ['a:2026-07-01', 'b:2026-07-01', 'c:2026-07-01', 'f:2026-07-02', 'o1:2026-05-03', 'o2:2026-05-02'];
      assert(JSON.stringify(r) === JSON.stringify(want), 'got ' + JSON.stringify(r));
      return r.join(' ');
    });

    await step('B14-3: in the app: three reviews a day at most (the B14-2 one + two of four new; two +٥ XP pop-ups), older ones keep their XP', async () => {
      const today = await p.evaluate(() => window.A.U.today());
      await p.evaluate((d) => {
        window.__rv0 = window.A.G.REVIEW_V2;
        window.A.G.REVIEW_V2 = d; // from today
        window.A.S.ver++;
      }, today);
      const xp0 = await p.evaluate(() => {
        const s = window.A.G.of(window.A.S.me);
        return { reviews: s.reviews, xp: s.events.filter((e) => e.kind === 'review').length };
      });
      // the B14-1 reviews (written before today) earn under the old rule
      assert(xp0.reviews >= 1 && xp0.xp === xp0.reviews, 'before: ' + JSON.stringify(xp0));
      await p.evaluate(() => {
        window.__pops = 0;
        const U = window.A.U;
        const f0 = U.xpPop;
        U.xpPop = (n, l) => { if (n >= 5) window.__pops++; return f0.call(U, n, l); };
      });
      const long = 'رأيي في الكتاب ده بالتفصيل الممل';
      for (const t of ['كتاب ١', 'كتاب ٢', 'كتاب ٣', 'كتاب ٤']) await p.evaluate(([t, r]) => window.A.V.saveShelfItem(null, { title: t, author: 'م', status: 'want', rating: 0, review: r, tags: [], pages: 0 }), [t, long]);
      await until(p, 'four items', () => window.A.V.shelfItems(window.A.S.me).filter((x) => /^كتاب /.test(x.title)).length === 4, null, 10000);
      const r = await p.evaluate((d) => {
        window.A.S.ver++;
        const s = window.A.G.of(window.A.S.me);
        return { reviews: s.reviews, today: s.events.filter((e) => e.kind === 'review' && e.day === d).length, pops: window.__pops, rev: [...(window.A.S.shelf.get(window.A.S.me).items ? Object.values(window.A.S.shelf.get(window.A.S.me).items) : [])].filter((x) => /^كتاب /.test(x.title)).every((x) => !!x.revAt) };
      }, today);
      assert(r.today === 3 && r.reviews === xp0.reviews + 2 && r.pops === 2 && r.rev, 'after: ' + JSON.stringify(r));
      // editing an earned review's words keeps its day and its XP
      const id = await p.evaluate(() => Object.entries(window.A.S.shelf.get(window.A.S.me).items).find(([, x]) => x.title === 'كتاب ١')[0]);
      const at0 = await p.evaluate((id) => window.A.S.shelf.get(window.A.S.me).items[id].revAt, id);
      await p.evaluate((id) => window.A.V.saveShelfItem(id, { review: 'رأيي في الكتاب ده بعد ما فكرت تاني' }), id);
      await T(300);
      const r2 = await p.evaluate(([id, d]) => {
        window.A.S.ver++;
        return [window.A.S.shelf.get(window.A.S.me).items[id].revAt, window.A.G.of(window.A.S.me).events.filter((e) => e.kind === 'review' && e.day === d).length];
      }, [id, today]);
      assert(r2[0] === at0 && r2[1] === 3, 'after an edit: ' + JSON.stringify(r2));
      await p.evaluate(() => (window.A.G.REVIEW_V2 = window.__rv0));
      return `${r.today} earning today, ${r.pops} pop-ups`;
    });

    // ---------- B14-4: a friend's shelf in neutral words ----------
    const goShelf = async (o) => {
      await closeSheets(p);
      await p.evaluate((o) => window.A.V.go('shelf', o), o);
      await p.waitForSelector('#screen[data-route="shelf"] .shelfpage');
      await T(250);
    };
    const tabs = () => p.$$eval('.shelfpage .tabs .tab > span', (x) => x.map((e) => e.textContent.trim()));

    await step('B14-4: a friend\'s shelf: tabs, the sheet\'s pill and «في الحلقة» say «مقروء / حالي / مؤجّل»; mine keeps «قريته / عايز أقرأه»', async () => {
      const old = new Date(Date.now() - 2 * 864e5).toISOString();
      await shelfRow(mate, 'mtWant', { title: 'ساق البامبو', author: 'سعود السنعوسي', status: 'want', rating: 0, review: '', tags: [], pages: 390, at: old, updatedAt: old });
      await until(p, 'her want item', (u) => window.A.V.shelfItems(u).some((x) => x.id === 'mtWant'), mate, 15000);
      await goShelf({ uid: mate });
      const t = await tabs();
      assert(t.includes('مقروء') && t.includes('مؤجّل') && !t.some((x) => /قريته|عايز|بقرأه/.test(x)), 'her tabs: ' + t);
      // her read book's sheet: the pill
      await p.evaluate(() => window.A.V.actions['shelf-item']({ dataset: { id: 'mtShelf' } }));
      await p.waitForSelector('.sheet.sd-sheet .sd-st');
      const pill = (await p.textContent('.sheet.sd-sheet .sd-st')).trim();
      assert(pill === 'مقروء', 'pill: ' + pill);
      await goShelf({});
      const mt = await tabs();
      assert(mt.includes('قريته') && mt.includes('عايز أقرأه'), 'my tabs: ' + mt);
      // my book's sheet: her line under «في الحلقة» says «مؤجّل»
      await p.evaluate(() => window.A.V.actions['shelf-item']({ dataset: { id: 'myWant' } }));
      await p.waitForSelector('.sheet.sd-sheet .sd-others');
      const line = (await p.textContent(`.sheet.sd-sheet .sd-o[data-uid="${mate}"] small`)).trim();
      assert(line === 'مؤجّل', 'her line: ' + line);
      const mine = (await p.textContent('.sheet.sd-sheet .sd-st')).trim();
      assert(mine === 'قريته', 'my pill: ' + mine);
      await closeSheets(p);
      return `${t.join(' / ')} — mine ${mt.join(' / ')}`;
    });

    // ---------- B14-5: «قريناه سوا» ----------
    await step('B14-5: «قريناه سوا» is the first chip of the one sliding filter row; it keeps the circle\'s books, ✕ takes it off', async () => {
      await goShelf({ st: 'read' });
      const ids = () => p.$$eval('.shelfpage .shelf-list [data-id]', (x) => x.map((e) => e.dataset.id));
      const all = await ids();
      assert(all.includes('rvMe') && all.includes('myWant'), 'all: ' + all);
      const row = await p.$eval('.shelfpage .sh-lists', (r) => ({ first: r.firstElementChild.className, t: r.firstElementChild.textContent.trim(), wrap: getComputedStyle(r).flexWrap }));
      assert(/sh-tg/.test(row.first) && row.t.startsWith('قريناه سوا') && row.wrap !== 'wrap', 'row: ' + JSON.stringify(row));
      await p.$eval('.shelfpage .sh-tg', (e) => e.click());
      await T(300);
      const only = await ids();
      assert(JSON.stringify(only) === '["rvMe"]', 'filtered: ' + only);
      const act = (await p.textContent('.shelfpage .sh-active')).trim();
      assert(act.includes('قريناه سوا'), 'active: ' + act);
      assert(!(await p.$('.shelfpage .sh-tg')), 'the chip stays in the row while on');
      await p.$eval('.shelfpage .sh-active [data-k="tg"]', (e) => e.click());
      await T(300);
      assert((await ids()).length === all.length, 'back: ' + (await ids()));
      return `${all.length} → 1 → ${all.length}`;
    });

    // ---------- B14-6: export my shelf ----------
    await step('B14-6: «صدّر مكتبتي» from the ⋯: a Goodreads CSV that our import reads back as the same shelf (nothing new), and a text list', async () => {
      const old = new Date(Date.now() - 9 * 864e5).toISOString();
      await shelfRow(me, 'myDnf', { title: 'الحرافيش, الجزء الأول', author: 'نجيب محفوظ', status: 'dnf', rating: 2, review: 'قال "طويلة" <جدًا>،\nوبعدين & سبتها', tags: [], lists: ['كلاسيكيات'], pages: 560, isbn: '9789770900000', at: old, updatedAt: old });
      await until(p, 'my dnf item', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.id === 'myDnf'), null, 15000);
      await goShelf({});
      await p.$eval('[data-act="shelf-more"]', (e) => e.click());
      await p.waitForSelector('.menu .mi');
      const mi = await p.$$('.menu .mi');
      let hit = null;
      for (const m of mi) if ((await m.textContent()).includes('صدّر مكتبتي')) hit = m;
      assert(hit, 'no «صدّر مكتبتي» in the ⋯');
      await hit.evaluate((e) => e.click());
      await p.waitForSelector('.sheet .ex.shx');
      await T(400);
      await p.evaluate(() => (window.A.V.lastExport = null));
      await p.$eval('.ex.shx [data-run]', (e) => e.click());
      await until(p, 'the csv', () => window.A.V.lastExport && /\.csv$/.test(window.A.V.lastExport.filename), null, 10000);
      const r = await p.evaluate(async () => {
        const { V, S, Imp } = window.A;
        const csv = await V.lastExport.blob.text();
        const mine = V.shelfItems(S.me);
        const back = Imp.readExport(csv);
        const plan = Imp.plan(back.items);
        const diff = [];
        // «سبته» goes out as Goodreads' `did-not-finish`, which the import leaves out on purpose (and says so)
        const dnf = mine.filter((x) => x.status === 'dnf');
        for (const x of mine.filter((x) => x.status !== 'dnf')) {
          const y = back.items.find((z) => Imp.key(z.title, z.author) === Imp.key(x.title, x.author));
          if (!y) { diff.push('missing ' + x.title); continue; }
          const fm = /^\d{4}-\d{2}/.test(String(x.finished || '')) && x.status === 'read' ? String(x.finished).slice(0, 7) : '';
          for (const [k, a, b] of [['status', x.status, y.status], ['rating', +x.rating || 0, y.rating], ['review', String(x.review || '').trim(), y.review], ['finished', fm, y.finished], ['lists', (x.lists || []).join('|'), (y.lists || []).join('|')], ['pages', +x.pages || 0, y.pages]])
            if (a !== b) diff.push(`${x.title} ${k}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`);
        }
        // the import's own rule (B7-1): a circle book I read now ('rd-') is not on my shelf yet, so it is the one "new" book
        const add = plan.add.filter((z) => !mine.some((x) => String(x.id).startsWith('rd-') && Imp.key(x.title, x.author) === Imp.key(z.title, z.author))).length;
        const row = Imp.parseCsv(csv).find((c) => /الحرافيش/.test(c[1])) || [];
        return { n: mine.length - dnf.length, back: back.items.length, nDnf: dnf.length, left: back.otherShelves['did-not-finish'] || 0, add, rd: plan.add.length - add, fill: plan.fill.map((f) => Object.keys(f.patch).join('+')), diff, head: csv.split('\r\n')[0], dnf: [row[1], row[4], row[10]].join('|') };
      });
      // nothing new but that, and only a missing cover filled (from the ISBN)
      assert(r.n === r.back && r.nDnf === 1 && r.left === 1 && !r.diff.length && r.add === 0 && r.fill.every((f) => f === 'cover'), JSON.stringify(r));
      assert(/^﻿?Book Id,Title,Author,ISBN,ISBN13,My Rating/.test(r.head) && r.dnf === 'الحرافيش, الجزء الأول|="9789770900000"|did-not-finish', 'head/dnf row: ' + r.head + ' ' + r.dnf);
      // the sheet closed once the file was saved; the text list
      await until(p, 'the sheet closes once saved', () => !document.querySelector('.sheet .ex.shx'), null, 8000);
      await p.evaluate(() => window.A.V.shelfExport());
      await p.waitForSelector('.sheet .ex.shx');
      await T(400);
      await p.$eval('.ex.shx [data-fmt="text"]', (e) => e.click());
      await T(200);
      await p.evaluate(() => (window.A.V.lastExport = null));
      await p.$eval('.ex.shx [data-run]', (e) => e.click());
      await until(p, 'the text', () => window.A.V.lastExport && /\.txt$/.test(window.A.V.lastExport.filename), null, 10000);
      const t = await lastText();
      assert(/━━ قريته \(/.test(t) && /━━ سبته \(/.test(t) && t.includes('• ساق البامبو — سعود السنعوسي ★★★★') && t.includes('• الحرافيش, الجزء الأول — نجيب محفوظ ★★'), 'text:\n' + t.slice(0, 500));
      await closeSheets(p);
      return `${r.n} books out and back, fill: ${r.fill.join(' ') || 'none'}`;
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
