#!/usr/bin/env node
/*
 * «مكتبتي» fixes (notes63 B7). Two members on phones (390×844) with the real «اقرا معاهم» rule (allRead: false):
 * me (منى, the owner, who added the circle books) and سارة.
 *   - B7-1: the circle books a member reads now show under «بقرأه» on their shelf ('rd-<book>'), on their own phone
 *     and on a friend's view of it; a finished one stays under «قريته»; a book they don't read, a done book and a
 *     private book never; one row per book when a real shelf item is the same book; a tap opens the item's sheet
 *     with «افتح الكتاب»; nothing that counts read books starts counting them.
 *   - B7-2: the badge on a face in the people row counts «قريته» + «بقرأه» only; the row's order follows it.
 *   - B7-3: a tap on a cover asks «صوّر الغلاف / اختار من الصور»: the camera's input has `capture`, the gallery's not.
 *
 *   node tests/e2e/shelf-fix.js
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
  const vp = { allRead: false, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const pages = [];
  let p, q, me, sara, cid;
  // the rows of a shelf tab, as drawn: [id, …]
  const rows = (pg, uid, st) =>
    pg.evaluate(async ({ uid, st }) => {
      const V = window.A.V;
      while (V.sheets && V.sheets.length) V.sheets[V.sheets.length - 1].close();
      V.go('shelf', { uid, st });
      await new Promise((r) => setTimeout(r, 300));
      return [...document.querySelectorAll('.shelfpage .shelf-list [data-act="shelf-item"]')].map((x) => x.dataset.id);
    }, { uid, st });

  try {
    await step('Setup: منى\'s circle, سارة joins; four circle books, سارة reads two, finished one, left one out', async () => {
      const a = await H.newUser(browser, env, 'b7me@test.local', vp);
      p = a.page;
      pages.push(p);
      await p.fill('#cn-name', 'حلقة الروايات');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'منى');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      me = await p.evaluate(() => window.A.S.me);
      cid = (await sql('select circle_id::text as c from public.circle_members where user_id = $1', [me]))[0].c;
      const code = (await sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const b = await H.newUser(browser, env, 'b7sara@test.local', Object.assign({ url: env.siteUrl + '#join-' + code }, vp));
      q = b.page;
      pages.push(q);
      await q.waitForSelector('#join-name', { timeout: 20000 });
      await q.fill('#join-name', 'سارة');
      await q.click('#join-form button[type=submit]');
      await q.waitForSelector('.shell #screen .home', { timeout: 15000 });
      sara = await q.evaluate(() => window.A.S.me);
      for (const pg of [p, q]) await pg.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      const wirds = [
        { id: 'w1', n: 1, from: 1, to: 20, start: day(-4), due: day(-3) },
        { id: 'w2', n: 2, from: 21, to: 40, start: day(-2), due: day(0) },
        { id: 'w3', n: 3, from: 41, to: 60, start: day(1), due: day(2) },
      ];
      const now = Date.now();
      const book = (id, title, author, k, status = 'reading') => sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'books', $2, $3::jsonb)`, [cid, id, JSON.stringify({ title, author, pages: 60, status, addedBy: me, addedAt: new Date(now - k * 864e5).toISOString(), wirds })]);
      await book('bkA', 'ثلاثية غرناطة', 'رضوى عاشور', 5);
      await book('bkB', 'الأيام', 'طه حسين', 4);
      await book('bkC', 'رجال في الشمس', 'غسان كنفاني', 30);
      await book('bkD', 'الحرافيش', 'نجيب محفوظ', 3);
      await book('bkE', 'موسم الهجرة إلى الشمال', 'الطيب صالح', 60, 'done');
      const prog = (bk, u, data) => sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'prog', $2, $3::jsonb)`, [cid, bk + '~' + u, JSON.stringify(Object.assign({ b: bk, u }, data))]);
      await prog('bkA', sara, { in: new Date(now - 4 * 864e5).toISOString(), seen: [1, 2, 3, 4, 5], last: 5 });
      await prog('bkB', sara, { in: 1 });
      await prog('bkC', sara, { in: 1, finished: new Date(now - 10 * 864e5).toISOString(), seen: [1, 2, 3] });
      await prog('bkD', sara, { in: 0 });
      await prog('bkE', sara, { in: 1 }); // a done book (the circle moved it to «خلّصناها») she never finished
      // my shelf: a real item for ثلاثية غرناطة (together) and one with the same title and author as الأيام
      const t = new Date(now - 864e5).toISOString();
      await sql(`insert into public.shelves (user_id, data) values ($1, $2::jsonb) on conflict (user_id) do update set data = excluded.data`, [me, JSON.stringify({ items: {
        mA: { title: 'ثلاثية غرناطة', author: 'رضوى عاشور', status: 'reading', together: 'bkA', at: t, updatedAt: t },
        mB: { title: 'الأيام', author: 'طه حسين', status: 'read', finished: '2019', rating: 5, at: t, updatedAt: t },
      } })]);
      // a private book I read: never on the shelf's «بقرأه» (it belongs to «🔒 كتبي لوحدي»)
      await p.evaluate(async () => { const { D, U, S } = window.A; await D.set(`data/users/${S.me}/my/books/my-b7`, { title: 'كتابي لوحدي', author: 'حد', pages: 40, addedAt: U.nowIso(), status: 'reading' }); });
      for (const pg of [p, q]) await until(pg, 'books, members and shelves', () => window.A.S.books.size === 5 && window.A.S.members.size === 2 && window.A.S.prog.size >= 5, null, 20000);
      await until(p, 'my shelf and private book', () => (window.A.S.shelf.get(window.A.S.me) || {}).items && window.A.S.myBooks.has('my-b7'), null, 15000);
      return 'circle ' + cid.slice(0, 8);
    });

    await step('B7-1: سارة\'s «بقرأه» has the two circle books she reads, «قريته» the one she finished; not the one she left nor the done one', async () => {
      const reading = await rows(q, sara, 'reading');
      assert(reading.length === 2 && reading.includes('rd-bkA') && reading.includes('rd-bkB'), 'reading: ' + reading);
      const tab = await q.evaluate(() => { const t = document.querySelector('.shelfpage .tabs .tab.on'); return t.textContent; });
      assert(/بقرأه/.test(tab) && /٢/.test(tab), 'the tab and its count: ' + tab);
      assert(!(await q.$('.shelfpage .sh-empty')), 'no «لسه فاضي»');
      const read = await rows(q, sara, 'read');
      assert(read.join() === 'tg-bkC', 'read: ' + read);
      // the row says it is read with the circle (the 👥 badge, «بنقراه سوا»)
      await rows(q, sara, 'reading');
      const badge = await q.getAttribute('.shelfpage .shelf-list li .sl-tg', 'aria-label');
      assert(badge === 'بنقراه سوا', 'badge: ' + badge);
      await H.shot(q, 'b7-1-reading-mine');
      return `«بقرأه» ${reading.join(', ')} • «قريته» ${read.join(', ')}`;
    });

    await step('B7-1: a friend\'s view of سارة\'s shelf shows the same; a tap opens the sheet with «افتح الكتاب» → the book', async () => {
      const reading = await rows(p, sara, 'reading');
      assert(reading.length === 2 && reading.includes('rd-bkA') && reading.includes('rd-bkB'), 'reading (my phone): ' + reading);
      await p.click('.shelfpage .shelf-list [data-id="rd-bkA"]');
      await p.waitForSelector('.sheet.sd-sheet');
      const sh = await p.evaluate(() => {
        const s = document.querySelector('.sheet.sd-sheet');
        return { st: s.querySelector('.sd-st').textContent, btns: [...s.querySelectorAll('.btn')].map((b) => b.textContent.trim()), others: [...s.querySelectorAll('.sd-o')].map((b) => b.textContent) };
      });
      assert(/بيتقرا/.test(sh.st), 'status pill (a friend\'s book, notes63 B14-4): ' + sh.st);
      assert(sh.btns.join('|') === 'افتح الكتاب', 'only «افتح الكتاب» (no «عايز أقرأه», no rating): ' + sh.btns.join('|'));
      // «في الحلقة»: me (my real item, «بقرأه»)
      assert(sh.others.length === 1 && /بقرأه/.test(sh.others[0]), 'in the circle: ' + sh.others);
      await H.shot(p, 'b7-1-friend-sheet');
      await p.click('.sheet.sd-sheet [data-book]');
      await until(p, 'the book page', () => window.A.V.state.route === 'book-bkA' && !window.A.V.sheets.length);
      // her own phone: the same sheet, no «قيّم الكتاب», no «شيله»
      await rows(q, sara, 'reading');
      await q.click('.shelfpage .shelf-list [data-id="rd-bkB"]');
      await q.waitForSelector('.sheet.sd-sheet');
      const mine = await q.evaluate(() => [...document.querySelectorAll('.sheet.sd-sheet .btn')].map((b) => b.textContent.trim()).join('|'));
      assert(mine === 'افتح الكتاب', 'her sheet: ' + mine);
      await closeSheets(q);
      return 'sheet: ' + sh.btns.join('|');
    });

    await step('B7-1: one row per book (a real item wins: together or same title+author), and never a private book', async () => {
      const reading = await rows(p, me, 'reading');
      // I read all four reading books (I added them): bkA is my real item mA, so «بقرأه» = mA + rd-bkC + rd-bkD, and
      // rd-bkB (B9-2: my «قريته» mB of the same title is an earlier read, beside it); no rd-bkA, no my-b7
      assert(reading.slice().sort().join() === ['mA', 'rd-bkB', 'rd-bkC', 'rd-bkD'].sort().join(), 'my reading: ' + reading);
      const all = await p.evaluate(() => window.A.V.shelfItems(window.A.S.me).map((x) => x.id));
      assert(!all.some((x) => /my-b7|rd-bkA|rd-bkE/.test(x)), 'items: ' + all);
      // one row per book in each tab (an earlier «قريته» beside the same book read now is B9-2's)
      const titles = await p.evaluate(() => { const k = window.A.V.shelfItems(window.A.S.me).map((x) => x.status + window.A.Imp.key(x.title, x.author)); return k.length === new Set(k).size; });
      assert(titles, 'a book twice');
      return 'mine: ' + reading.join(', ');
    });

    await step('B7-1: nothing that counts read books counts a book in progress (stats, challenges, the rating quest, reviews, import)', async () => {
      const r = await q.evaluate((sara) => {
        const { V, Imp } = window.A;
        const items = V.shelfItems(sara);
        const read = items.filter((x) => x.status === 'read').length;
        const out = {
          read,
          challenge: V.worm.progress(sara, { kind: 'books', from: '2000-01-01', to: '2100-12-31' }),
          yearBooks: V.readingStats ? V.readingStats(sara).booksYear : read,
          reviews: V.bookReviews ? V.bookReviews('bkA').length : 0,
          // the Goodreads import: a book I read now with the circle still comes in (an earlier read of it)
          plan: Imp.plan([{ title: 'ثلاثية غرناطة', author: 'رضوى عاشور', status: 'read', finished: '2020-01' }]).add.length,
        };
        return out;
      }, sara);
      assert(r.read === 1 && r.challenge === 1, 'challenge counts only the finished one: ' + JSON.stringify(r));
      assert(r.yearBooks <= 1, 'stats: ' + JSON.stringify(r));
      assert(r.reviews === 0, 'reviews: ' + JSON.stringify(r));
      assert(r.plan === 1, 'import plan: ' + JSON.stringify(r));
      // a rating quest never targets a book in progress
      const rate = await q.evaluate(() => window.A.V.shelfItems(window.A.S.me).filter((x) => x.status === 'read' && !(+x.rating > 0)).map((x) => x.id));
      assert(!rate.some((x) => x.startsWith('rd-')), 'rate targets: ' + rate);
      return JSON.stringify(r);
    });
    await step('B7-2: the badge on a face counts «قريته» + «بقرأه» (the circle books too), not «عايز أقرأه» or «سبته»', async () => {
      const t = new Date().toISOString();
      const items = { sr: { title: 'عزازيل', author: 'يوسف زيدان', status: 'read', finished: '2026-10', rating: 4, at: t, updatedAt: t }, sd: { title: 'كتاب سبته', author: 'حد', status: 'dnf', at: t, updatedAt: t } };
      for (let i = 0; i < 12; i++) items['sw' + i] = { title: 'كتاب عايزة أقراه ' + i, author: 'مؤلف ' + i, status: 'want', at: t, updatedAt: t };
      await sql(`insert into public.shelves (user_id, data) values ($1, $2::jsonb) on conflict (user_id) do update set data = excluded.data`, [sara, JSON.stringify({ items })]);
      // ليلى: five books read, nothing else (more than سارة's four, fewer than her eighteen items)
      const laila = '00000000-0000-4000-8000-0000000b7e02';
      await sql(`insert into auth.users (id, email) values ($1, 'b7laila@test.local') on conflict do nothing`, [laila]);
      await sql(`insert into public.profiles (user_id, data) values ($1, '{"nick": "ليلى"}') on conflict (user_id) do update set data = excluded.data`, [laila]);
      await sql(`insert into public.circle_members (circle_id, user_id, role) values ($1, $2, 'member') on conflict do nothing`, [cid, laila]);
      const li = {};
      for (let i = 0; i < 5; i++) li['lr' + i] = { title: 'كتاب قريته ' + i, author: 'كاتب ' + i, status: 'read', finished: '2026-0' + (i + 1), at: t, updatedAt: t };
      await sql(`insert into public.shelves (user_id, data) values ($1, $2::jsonb) on conflict (user_id) do update set data = excluded.data`, [laila, JSON.stringify({ items: li })]);
      await until(p, 'both shelves and ليلى', ({ u, l }) => Object.keys((window.A.S.shelf.get(u) || {}).items || {}).length === 14 && Object.keys((window.A.S.shelf.get(l) || {}).items || {}).length === 5 && window.A.S.members.has(l), { u: sara, l: laila }, 20000);
      await rows(p, me, 'read');
      const tiles = await p.evaluate(() => [...document.querySelectorAll('.shelfpage .owners .owner')].map((x) => ({ u: x.dataset.uid, n: (x.querySelector('.of-n') || {}).textContent || '', label: x.getAttribute('aria-label') })));
      const her = tiles.find((x) => x.u === sara);
      // عزازيل + رجال في الشمس (finished with the circle) + ثلاثية غرناطة + الأيام (reading with the circle) = ٤ (not ١٨)
      assert(her && her.n === '٤' && /٤ كتب/.test(her.label), 'her tile: ' + JSON.stringify(her));
      const mine = tiles.find((x) => x.u === me);
      assert(tiles[0].u === me && mine.n === '٥', 'my tile first, ٥ (mA, mB, three circle books: rd-bkB beside mB since B9-2): ' + JSON.stringify(mine));
      // the order follows the same count: me, ليلى (٥), سارة (٤) — by every item it was سارة (١٨) first
      assert(tiles.map((x) => x.u).join() === [me, laila, sara].join(), 'order: ' + JSON.stringify(tiles));
      await H.shot(p, 'b7-2-people-row');
      return tiles.map((x) => `${x.n}`).join(' | ');
    });
    await step('B7-3: a tap on the cover asks «صوّر الغلاف / اختار من الصور» (one input with capture, one without) in the shelf form, a suggestion and «بيانات الكتاب»', async () => {
      const png = path.join(__dirname, 'b7-cover.png');
      require('fs').writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8AARwMB/1t+5gUAAAAASUVORK5CYII=', 'base64'));
      const out = [];
      try {
        for (const [open, field, tap] of [
          [() => window.A.V.shelfForm(), '#sf-cover', '#sf-cover .cf-up'],
          [() => window.A.V.propose(), '#pr-cover', '#pr-cover [data-cf-pick]'],
          [() => window.A.V.editBook('bkA'), '#eb-cover', '#eb-cover [data-cf-pick]'],
        ]) {
          await closeSheets(p);
          await p.evaluate(open);
          await p.waitForSelector(tap);
          await T(300);
          const ins = await p.evaluate((f) => [...document.querySelectorAll(`${f} input[type=file]`)].map((x) => ({ cap: x.getAttribute('capture'), acc: x.accept, cam: x.hasAttribute('data-cf-cam'), gal: x.hasAttribute('data-cf-gal') })), field);
          assert(ins.length === 2 && ins.some((x) => x.cam && x.cap === 'environment') && ins.some((x) => x.gal && x.cap === null) && ins.every((x) => x.acc === 'image/*'), `${field} inputs: ` + JSON.stringify(ins));
          // the tap opens the choice, not a picker
          let chooser = false;
          const onChooser = () => (chooser = true);
          p.on('filechooser', onChooser);
          await p.click(tap);
          await p.waitForSelector('.sheet.cf-pick');
          const items = await p.evaluate(() => [...document.querySelectorAll('.sheet.cf-pick .mi')].map((x) => x.textContent.trim()));
          assert(items.join('|') === 'صوّر الغلاف|اختار من الصور', `${field} choice: ` + items.join('|'));
          assert(!chooser, `${field}: a picker opened on the tap`);
          if (field === '#sf-cover') await H.shot(p, 'b7-3-choice');
          // «اختار من الصور» opens the gallery's input (no capture); a picture from it becomes the cover
          const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), p.click('.sheet.cf-pick .mi.cf-pick-gal')]);
          const cap = await fc.element().getAttribute("capture");
          assert(cap === null, `${field}: the gallery input has capture=${cap}`);
          await fc.setFiles(png);
          await until(p, `${field} cover set`, (f) => !!(document.querySelector(f) || {}).dataset?.cover, field);
          // «صوّر الغلاف» opens the camera's input
          await p.click(tap);
          await p.waitForSelector('.sheet.cf-pick');
          const [fc2] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), p.click('.sheet.cf-pick .mi.cf-pick-cam')]);
          assert((await fc2.element().getAttribute("capture")) === 'environment', `${field}: the camera input`);
          p.off('filechooser', onChooser);
          out.push(field);
        }
        // the keyboard: Enter on the shelf form's cover asks too
        await closeSheets(p);
        await p.evaluate(() => window.A.V.shelfForm());
        await p.waitForSelector('#sf-cover .cf-up');
        await p.focus('#sf-cover .cf-up');
        await p.keyboard.press('Enter');
        await p.waitForSelector('.sheet.cf-pick');
        // «دوّر» (the cover search) is still there
        assert(await p.$('.sheet #sf-bs-q'), 'the search box');
      } finally {
        require('fs').rmSync(png, { force: true });
        await closeSheets(p);
      }
      return out.join(', ');
    });

    // ---- notes63 B8 ----
    await step('B8-1: a circle book and my own item of the same title+author are one item (shown read, counted once); rating takes the item over', async () => {
      // سارة had «رجال في الشمس» in «عايز أقرأه» before the circle read it; she finished it with the circle
      await sql(`update public.docs set data = jsonb_set(data, '{finished}', '"2025-12-30T10:00:00.000Z"') where circle_id = $1 and col = 'prog' and id = $2`, [cid, 'bkC~' + sara]);
      const t = new Date().toISOString();
      await q.evaluate(async (t) => {
        const { D, S } = window.A;
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, { sC: { title: 'رجال في الشمس', author: 'غسان كنفاني', status: 'want', tags: ['novel'], at: t, updatedAt: t } }) }));
      }, t);
      await until(q, 'her item and the finish date', () => { const S = window.A.S; return !!((S.shelf.get(S.me) || {}).items || {}).sC && String((S.prog.get('bkC~' + S.me) || {}).finished).startsWith('2025'); }, null, 15000);
      const v = await q.evaluate(() => window.A.V.shelfItems(window.A.S.me).filter((x) => window.A.Imp.key(x.title, x.author) === window.A.Imp.key('رجال في الشمس', 'غسان كنفاني')).map((x) => ({ id: x.id, st: x.status, tg: x.together, fin: x.finished })));
      assert(v.length === 1 && v[0].id === 'sC' && v[0].st === 'read' && v[0].tg === 'bkC' && v[0].fin === '2025-12', 'one item, read with the circle: ' + JSON.stringify(v));
      const read = await rows(q, sara, 'read');
      assert(read.includes('sC') && !read.includes('tg-bkC'), '«قريته»: ' + read);
      const want = await rows(q, sara, 'want');
      assert(!want.includes('sC'), '«عايز أقرأه» still has it: ' + want);
      // a friend's phone sees one item too
      const fr = await p.evaluate((u) => window.A.V.shelfItems(u).filter((x) => x.title === 'رجال في الشمس').map((x) => x.id + ':' + x.status).join(), sara);
      assert(fr === 'sC:read', 'my phone: ' + fr);
      // rating it (the book page's «قيّم الكتاب») saves into that item, never a second one
      await q.evaluate(() => window.A.V.rateTogether('bkC'));
      await q.waitForSelector('.sheet.rate-book [data-star="4"]');
      await q.click('.sheet.rate-book [data-star="4"]');
      await q.click('.sheet.rate-book [data-save]');
      await until(q, 'the item saved', () => { const S = window.A.S; const it = ((S.shelf.get(S.me) || {}).items || {}).sC; return it && it.rating === 4 && it.together === 'bkC' && it.status === 'read'; }, null, 15000);
      const all = await q.evaluate(() => { const S = window.A.S; return Object.values((S.shelf.get(S.me) || {}).items || {}).filter((x) => x && x.title === 'رجال في الشمس').map((x) => ({ tags: x.tags, st: x.status })); });
      assert(all.length === 1 && all[0].tags.join() === 'novel', 'one stored item, its tags kept: ' + JSON.stringify(all));
      return JSON.stringify(v[0]);
    });
    await step('B8-2: rating a circle book later, and shelving a private book later, keep the month it was finished', async () => {
      // her item gone: the finished book is the virtual 'tg-bkC' again (finished 30 Dec 2025); rated today
      await q.evaluate(async () => {
        const { D, S } = window.A;
        await D.mutate(`shelf/${S.me}`, () => { const items = Object.assign({}, (S.shelf.get(S.me) || {}).items); delete items.sC; return { items }; });
      });
      await until(q, 'tg-bkC back', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.id === 'tg-bkC'));
      await q.evaluate(() => window.A.V.rateTogether('bkC'));
      await q.waitForSelector('.sheet.rate-book [data-star="5"]');
      await q.click('.sheet.rate-book [data-star="5"]');
      await q.click('.sheet.rate-book [data-save]');
      await until(q, 'the rated item', () => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).some((x) => x && x.together === 'bkC' && x.rating === 5), null, 15000);
      const fin = await q.evaluate(() => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).find((x) => x && x.together === 'bkC').finished);
      assert(fin === '2025-12', 'circle book: ' + fin);
      // my private book, finished in November 2025, put on the shelf from its ⋯ today
      await p.evaluate(async () => { const { D, S } = window.A; await D.set(`data/users/${S.me}/my/prog/my-b7`, { b: 'my-b7', u: S.me, finished: '2025-11-15T10:00:00.000Z', last: 40 }); });
      await until(p, 'my private progress', () => !!(window.A.S.myProg.get('my-b7') || {}).finished);
      await closeSheets(p);
      await p.evaluate(() => window.A.V.shelvePrivate('my-b7'));
      await p.waitForSelector('.sheet [data-save]');
      await p.click('.sheet [data-save]');
      await until(p, 'the private book on my shelf', () => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).some((x) => x && x.title === 'كتابي لوحدي'), null, 15000);
      const pf = await p.evaluate(() => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).find((x) => x && x.title === 'كتابي لوحدي').finished);
      assert(pf === '2025-11', 'private book: ' + pf);
      return `${fin} • ${pf}`;
    });
    await step('B8-3: a failed save keeps the sheet open with what was typed (the shelf form, the rating sheet, bulk add); it closes once saved', async () => {
      await closeSheets(q);
      // the fake's one query endpoint: only writes of shelf rows fail (reads go on)
      const block = (r) => {
        let x = null;
        try {
          x = JSON.parse(r.request().postData() || 'null');
        } catch (e) {}
        return x && x.table === 'shelf_books' && x.method === 'upsert' ? r.abort() : r.continue();
      };
      await q.route('**/rest/v1/__query', block);
      const out = [];
      try {
        // the shelf form
        await q.evaluate(() => window.A.V.shelfForm());
        await q.waitForSelector('#sf-title');
        await q.fill('#sf-title', 'كتاب وقت النت فصل');
        await q.fill('#sf-review', 'رأي طويل مكتوب بعناية ومش عايزه يضيع');
        await q.click('#sf-form > .row-btns .btn');
        await until(q, 'the toast', () => [...document.querySelectorAll('.toast')].some((x) => /ماتحفظش/.test(x.textContent)));
        await T(300);
        const kept = await q.evaluate(() => ({ open: !!document.querySelector('#sf-form'), t: (document.querySelector('#sf-title') || {}).value, r: (document.querySelector('#sf-review') || {}).value, btn: (document.querySelector('#sf-form > .row-btns .btn') || {}).disabled }));
        assert(kept.open && kept.t === 'كتاب وقت النت فصل' && /بعناية/.test(kept.r) && kept.btn === false, 'form: ' + JSON.stringify(kept));
        out.push('form');
        await H.shot(q, 'b8-3-form-kept');
        await closeSheets(q);
        // the rating sheet
        await q.evaluate(() => window.A.V.rateTogether('bkC'));
        await q.waitForSelector('.sheet.rate-book #fin-review');
        await q.fill('.sheet.rate-book #fin-review', 'كلام جديد عن الكتاب');
        await q.click('.sheet.rate-book [data-save]');
        await T(1500);
        const r = await q.evaluate(() => ({ open: !!document.querySelector('.sheet.rate-book'), v: (document.querySelector('.sheet.rate-book #fin-review') || {}).value }));
        assert(r.open && r.v === 'كلام جديد عن الكتاب', 'rating sheet: ' + JSON.stringify(r));
        out.push('rating');
        await closeSheets(q);
        // bulk add
        await q.evaluate(() => window.A.V.bulkShelf());
        await q.waitForSelector('#bulk-text');
        await q.fill('#bulk-text', 'كتاب أول - كاتب\nكتاب تاني - كاتب');
        await q.click('[data-bulk]');
        await T(1500);
        const bk = await q.evaluate(() => (document.querySelector('#bulk-text') || {}).value || '');
        assert(/كتاب تاني/.test(bk), 'bulk: ' + bk);
        out.push('bulk');
      } finally {
        await q.unroute('**/rest/v1/__query', block);
      }
      // back online: the same bulk sheet saves and closes
      await q.click('[data-bulk]');
      await until(q, 'saved and closed', () => !document.querySelector('#bulk-text') && Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).some((x) => x && x.title === 'كتاب تاني'), null, 15000);
      out.push('saved once online');
      return out.join(', ');
    });
    await step('B8-4: a friend\'s book I have shows my status, not «عايز أقرأه»; a tap adds one copy only; a shelved private book is not offered again', async () => {
      const sheetBtns = async (pg, uid, id) => {
        await closeSheets(pg);
        await pg.evaluate(({ uid, id }) => { const V = window.A.V; V.shelfDetail(uid, V.shelfItems(uid).find((x) => x.id === id)); }, { uid, id });
        await pg.waitForSelector('.sheet.sd-sheet');
        return pg.evaluate(() => [...document.querySelectorAll('.sheet.sd-sheet .sd-move .btn')].map((b) => b.textContent.trim()).join('|'));
      };
      // سارة's «عزازيل»: I don't have it → «عايز أقرأه»; one tap adds it; the sheet then says it is mine
      assert((await sheetBtns(p, sara, 'sr')) === 'عايز أقرأه', 'first');
      await p.click('.sheet.sd-sheet [data-want]');
      await until(p, 'my copy', () => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).filter((x) => x && x.title === 'عزازيل').length === 1, null, 15000);
      const again = await sheetBtns(p, sara, 'sr');
      assert(again === 'عندك في «عايز أقرأه»', 'then: ' + again); // B12-7: said plainly, with ›
      await H.shot(p, 'b8-4-friend-mine');
      await p.click('.sheet.sd-sheet [data-mycopy]');
      await until(p, 'my own item open', () => /عايز أقرأه/.test((document.querySelector('.sheet.sd-sheet .sd-st') || {}).textContent || '') && !!document.querySelector('.sheet.sd-sheet [data-move]'));
      const n = await p.evaluate(() => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).filter((x) => x && x.title === 'عزازيل').length);
      assert(n === 1, 'copies: ' + n);
      // her phone, my «الأيام» (she reads it with the circle): her status
      const hers = await sheetBtns(q, me, 'mB');
      assert(hers === 'عندك في «بقرأه»', 'her view: ' + hers);
      await closeSheets(q);
      // my private book, shelved in the B8-2 step: its ⋯ no longer offers «حطه على رفّي»; shelving it again updates the item
      await closeSheets(p);
      await until(p, 'shelved', () => !!(window.A.S.myProg.get('my-b7') || {}).shelved);
      await p.evaluate(() => window.A.V.actions['my-menu']({ dataset: { b: 'my-b7' } }));
      await T(300);
      const menu = await p.evaluate(() => [...document.querySelectorAll('.sheet .mi')].map((x) => x.textContent.trim()));
      assert(menu.length && !menu.some((x) => /^حطه/.test(x)), 'menu: ' + menu.join('|'));
      // B12-7: instead, where my copy is; a tap opens it
      assert(menu.includes('عندك في «قريته»'), 'menu: ' + menu.join('|'));
      await p.click('.sheet .mi.my-has');
      await until(p, 'my copy open', () => /قريته/.test((document.querySelector('.sheet.sd-sheet .sd-st') || {}).textContent || '') && /كتابي لوحدي/.test((document.querySelector('.sheet.sd-sheet h2') || {}).textContent || ''));
      await closeSheets(p);
      await p.evaluate(() => window.A.V.shelvePrivate('my-b7', true));
      await p.waitForSelector('.sheet [data-save]');
      await p.click('.sheet [data-save]');
      await until(p, 'closed', () => !document.querySelector('.sheet [data-save]'), null, 15000);
      const pn = await p.evaluate(() => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).filter((x) => x && x.title === 'كتابي لوحدي').length);
      assert(pn === 1, 'private book copies: ' + pn);
      return again;
    });
    await step('B8-5: a circle book on the shelf is edited as one: «عدّل» opens the stars and words, «امسح تقييمي» keeps the book', async () => {
      const tgId = await q.evaluate(() => window.A.V.shelfItems(window.A.S.me).find((x) => x.together === 'bkC' && !x.virtual).id);
      const open = async () => {
        await closeSheets(q);
        await q.evaluate((id) => { const V = window.A.V; V.shelfDetail(window.A.S.me, V.shelfItems(window.A.S.me).find((x) => x.id === id)); }, tgId);
        await q.waitForSelector('.sheet.sd-sheet');
      };
      await open();
      await q.click('.sheet.sd-sheet [data-edit]');
      // since B9-4: the form with its title, author, status and date locked (the stars and words, as the rating sheet)
      await q.waitForSelector('#sf-form.sf-locked #sf-review');
      assert(!(await q.$('#sf-form #sf-title')) && !(await q.$('#sf-form input[name=sf-status]')), 'the full form opened');
      const filled = await q.evaluate(() => document.querySelector('#sf-form #sf-stars').dataset.v);
      assert(filled === '5', 'stars: ' + filled);
      await open();
      const del = await q.evaluate(() => document.querySelector('.sheet.sd-sheet [data-del]').textContent.trim());
      assert(del === 'امسح تقييمي', 'the button: ' + del);
      await H.shot(q, 'b8-5-unrate');
      await q.click('.sheet.sd-sheet [data-del]');
      await q.waitForSelector('.sheet [data-yes]');
      const txt = await q.evaluate(() => document.querySelector('.sheet .lead').textContent);
      assert(/هيفضل في مكتبتك/.test(txt), 'confirm: ' + txt);
      await q.click('.sheet [data-yes]');
      await until(q, 'rating cleared, book still read', (id) => { const it = ((window.A.S.shelf.get(window.A.S.me) || {}).items || {})[id]; return it && !it.rating && it.status === 'read'; }, tgId, 15000);
      const left = await q.evaluate(() => window.A.V.shelfItems(window.A.S.me).filter((x) => x.together === 'bkC').map((x) => x.status).join());
      assert(left === 'read', 'on the shelf: ' + left);
      return del;
    });
    await step('B8-6: a finish date can be cleared, a year alone is a line under the box, a book out of «قريته» loses it, a new «قريته» book starts this month', async () => {
      const month = new Date().toISOString().slice(0, 7);
      const mine = (title) => p.evaluate((t) => Object.entries((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).find(([, x]) => x && x.title === t), title);
      // a new book: «قريته» with this month, and no month past it
      await closeSheets(p);
      await p.evaluate(() => window.A.V.shelfForm());
      await p.waitForSelector('#sf-fin');
      const nb = await p.evaluate(() => ({ v: document.querySelector('#sf-fin').value, max: document.querySelector('#sf-fin').max }));
      assert(nb.v === month && nb.max === month, 'new book: ' + JSON.stringify(nb));
      await p.fill('#sf-title', 'كتاب التاريخ');
      await p.click('#sf-form > .row-btns .btn');
      await until(p, 'saved', (m) => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).some((x) => x && x.title === 'كتاب التاريخ' && x.finished === m), month, 15000);
      // «الأيام» (2019, a year alone): the line under the box, «امسح», saved empty
      await closeSheets(p);
      await p.evaluate(() => { const V = window.A.V; V.shelfForm(V.shelfItems(window.A.S.me).find((x) => x.id === 'mB')); });
      await p.waitForSelector('.sf-fin-y [data-fin-clear]');
      assert(/^سنة ٢٠١٩/.test((await p.textContent('.sf-fin-y')).trim()), 'year line'); // B12-8: «سنة ٢٠١٩ امسح»
      await H.shot(p, 'b8-6-year-line');
      await p.click('.sf-fin-y [data-fin-clear]');
      await p.click('#sf-form > .row-btns .btn');
      await until(p, 'cleared', () => ((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).mB.finished === '', null, 15000);
      // «كتاب التاريخ» moved to «عايز أقرأه» in the form: no finish date
      const [hid] = await mine('كتاب التاريخ');
      await closeSheets(p);
      await p.evaluate((id) => { const V = window.A.V; V.shelfForm(V.shelfItems(window.A.S.me).find((x) => x.id === id)); }, hid);
      await p.waitForSelector('input[name=sf-status][value=want]');
      await p.click('label.sp:has(input[value=want])');
      // B12-8: the month box goes with «قريته» and comes back with it
      assert(await p.$eval('.sf-fin-w', (e) => e.hidden), 'the month box stays beside «عايز أقرأه»');
      await p.click('label.sp:has(input[value=read])');
      assert(!(await p.$eval('.sf-fin-w', (e) => e.hidden)), 'no month box with «قريته»');
      await p.click('label.sp:has(input[value=want])');
      await p.click('#sf-form > .row-btns .btn');
      await until(p, 'want, no date', (id) => { const x = ((window.A.S.shelf.get(window.A.S.me) || {}).items || {})[id]; return x.status === 'want' && x.finished === ''; }, hid, 15000);
      // challenges count a current finish only for a read book
      // (since B9-6 «كتاب التاريخ»'s finish this month is kept as a past read, so it counts: compare before and after)
      const [withIt, n] = await p.evaluate(async (m) => {
        const { D, S, V } = window.A;
        const t = new Date().toISOString();
        const y = m.slice(0, 4);
        const before = V.worm.progress(S.me, { kind: 'books', from: y + '-01-01', to: y + '-12-31' });
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, { b6r: { title: 'بقرأه وله تاريخ', author: 'حد', status: 'reading', finished: m, at: t, updatedAt: t } }) }));
        return [before, V.worm.progress(S.me, { kind: 'books', from: y + '-01-01', to: y + '-12-31' })];
      }, month);
      assert(n === withIt, `challenge ${n} counts a book being read (without it: ${withIt})`);
      return `new ${nb.v} • 2019 cleared • want no date • challenge ${n}`;
    });
    await step('B8-7: «ضيف كذا كتاب» refuses a broken year, drops a line with no title, and an old broken date no longer breaks the sheet', async () => {
      const count = () => p.evaluate(() => Object.keys((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).length);
      const n0 = await count();
      await closeSheets(p);
      await p.evaluate(() => window.A.V.bulkShelf());
      await p.waitForSelector('#bulk-text');
      // (B10-9: a leading «- » is a list's bullet now, so the author-only line starts with «—»)
      await p.fill('#bulk-text', 'كتاب السنة الغلط - كاتب\n— مؤلف من غير كتاب\n— كاتب تاني\n|');
      await p.fill('#bulk-year', '99');
      await p.click('[data-bulk]');
      await until(p, 'the toast', () => [...document.querySelectorAll('.toast')].some((x) => /٤ أرقام/.test(x.textContent)));
      assert(await p.$('#bulk-text'), 'the sheet closed');
      assert((await count()) === n0, 'saved with a broken year');
      await H.shot(p, 'b8-7-year');
      await p.fill('#bulk-year', '2021');
      await p.click('[data-bulk]');
      await until(p, 'saved', () => !document.querySelector('#bulk-text'), null, 15000);
      const added = await p.evaluate(() => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).filter((x) => x && (x.title === 'كتاب السنة الغلط' || x.title === '')).map((x) => x.title + ':' + x.finished));
      assert(added.join() === 'كتاب السنة الغلط:2021', 'added: ' + added);
      // B9-9: one line saved in all («— مؤلف من غير كتاب» is no book)
      await until(p, 'the count', (n) => Object.keys((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).length >= n, n0 + 1, 15000);
      assert((await count()) === n0 + 1, `added ${(await count()) - n0} items, not 1`);
      // an item an older app saved with a broken year opens
      await p.evaluate(async () => {
        const { D, S } = window.A;
        const t = new Date().toISOString();
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, { bad7: { title: 'تاريخه بايظ', author: 'حد', status: 'read', finished: '20266', at: t, updatedAt: t } }) }));
      });
      await until(p, 'the broken item', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.id === 'bad7'));
      await closeSheets(p);
      await p.evaluate(() => { const V = window.A.V; V.shelfDetail(window.A.S.me, V.shelfItems(window.A.S.me).find((x) => x.id === 'bad7')); });
      await p.waitForSelector('.sheet.sd-sheet h2');
      await closeSheets(p);
      return added.join();
    });
    await step('B8-8: a book read with another circle is no «قريناه سوا» here: no 👥, not «مع الحلقة», and it can be suggested', async () => {
      await q.evaluate(async () => {
        const { D, S } = window.A;
        const t = new Date().toISOString();
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, { oc8: { title: 'كتاب من حلقة تانية', author: 'كاتب بعيد', status: 'read', finished: '2026-02', rating: 4, together: 'bk-elsewhere', at: t, updatedAt: t } }) }));
      });
      await until(p, 'her item on my phone', (u) => window.A.V.shelfItems(u).some((x) => x.id === 'oc8'), sara, 15000);
      await rows(p, sara, 'read');
      const r = await p.evaluate(() => {
        const li = document.querySelector('.shelfpage .shelf-list [data-id="oc8"]');
        const sp = document.querySelector('.shelfpage .spine[data-id="oc8"]');
        const tgSp = document.querySelector('.shelfpage .spine[data-id="tg-bkC"], .shelfpage .spine.together');
        return { badge: !!(li && li.querySelector('.sl-tg')), spine: !!(sp && sp.classList.contains('together')), circ: !!tgSp };
      });
      assert(!r.badge && !r.spine, 'marked as read together: ' + JSON.stringify(r));
      await H.shot(p, 'b8-8-other-circle');
      await p.click('.shelfpage .shelf-list [data-id="oc8"]');
      await p.waitForSelector('.sheet.sd-sheet');
      const sh = await p.evaluate(() => ({ prop: !!document.querySelector('.sheet.sd-sheet [data-prop]'), tg: !!document.querySelector('.sheet.sd-sheet .sl-tg, .sheet.sd-sheet .gold-t') }));
      assert(sh.prop && !sh.tg, 'sheet: ' + JSON.stringify(sh));
      await closeSheets(p);
      return JSON.stringify(r);
    });
    await step('B8-9: «قريته تاني» on a book with no date counts the earlier read, and two reads say «مرتين»', async () => {
      await closeSheets(p);
      await p.evaluate(() => { const V = window.A.V; V.shelfDetail(window.A.S.me, V.shelfItems(window.A.S.me).find((x) => x.id === 'mB')); });
      await p.waitForSelector('.sheet.sd-sheet [data-reread]');
      await p.click('.sheet.sd-sheet [data-reread]');
      await p.waitForSelector('#rr-f');
      await p.click('#rr-f .btn');
      await until(p, 'the toast', () => [...document.querySelectorAll('.toast')].some((x) => /قريته مرتين/.test(x.textContent)), null, 15000);
      const it = await p.evaluate(() => ((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).mB);
      assert(it.reads && it.reads.length === 1, 'reads: ' + JSON.stringify(it.reads));
      await p.evaluate(() => { const V = window.A.V; V.shelfDetail(window.A.S.me, V.shelfItems(window.A.S.me).find((x) => x.id === 'mB')); });
      await p.waitForSelector('.sheet.sd-sheet .sd-reads');
      const line = await p.evaluate(() => document.querySelector('.sheet.sd-sheet .sd-reads').textContent);
      assert(/قريته مرتين/.test(line), 'sheet: ' + line);
      await H.shot(p, 'b8-9-twice');
      await closeSheets(p);
      return line;
    });
    await step('B8-10: a Goodreads row for a circle book I finished (no item yet) makes its one real item with the stars and review', async () => {
      await p.evaluate(async () => { await window.A.D.saveProg('bkD', () => ({ finished: '2025-10-05T10:00:00.000Z' })); });
      await until(p, 'the virtual item', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.id === 'tg-bkD'), null, 15000);
      const r = await p.evaluate(async () => {
        const { Imp, V, S } = window.A;
        const plan = Imp.plan([{ title: 'الحرافيش', author: 'نجيب محفوظ', status: 'read', rating: 5, review: 'ملحمة', finished: '2020-01', tags: [] }]);
        await Imp.apply(plan, true);
        return { fill: plan.fill.length, add: plan.add.length };
      });
      assert(r.fill === 1 && r.add === 0, 'plan: ' + JSON.stringify(r));
      await until(p, 'the real item', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.together === 'bkD' && !x.virtual), null, 15000);
      const its = await p.evaluate(() => window.A.V.shelfItems(window.A.S.me).filter((x) => x.together === 'bkD').map((x) => ({ v: !!x.virtual, r: x.rating, rv: x.review, f: x.finished })));
      assert(its.length === 1 && !its[0].v && its[0].r === 5 && its[0].rv === 'ملحمة' && its[0].f === '2025-10', 'items: ' + JSON.stringify(its));
      // again: nothing new
      const again = await p.evaluate(() => { const pl = window.A.Imp.plan([{ title: 'الحرافيش', author: 'نجيب محفوظ', status: 'read', rating: 5, review: 'ملحمة', tags: [] }]); return pl.add.length + pl.fill.length; });
      assert(again === 0, 'a second import: ' + again);
      return JSON.stringify(its[0]);
    });
    await step('B8-11: «تحدي السنة», the goal sheet, «أنا»\'s stats and the challenges count the year\'s books one way (re-reads too)', async () => {
      const y = String(new Date().getFullYear());
      await p.evaluate(async (y) => {
        const { D, S } = window.A;
        const t = new Date().toISOString();
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, { rr11: { title: 'كتاب قريته مرتين السنة دي', author: 'حد', status: 'read', finished: y + '-01', reads: [{ finished: y + '-01' }], at: t, updatedAt: t } }) }));
      }, y);
      await until(p, 'the item', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.id === 'rr11'));
      const r = await p.evaluate((y) => {
        const { V, S } = window.A;
        return {
          list: V.finishList(S.me, y + '-01-01', y + '-12-31').length,
          stats: V.readingStats(S.me).booksYear,
          challenge: V.worm.progress(S.me, { kind: 'books', from: y + '-01-01', to: y + '-12-31' }),
        };
      }, y);
      assert(r.list === r.stats && r.list === r.challenge, 'three counts: ' + JSON.stringify(r));
      // the goal sheet says the same number
      await closeSheets(p);
      await p.evaluate(() => window.A.V.actions['set-goal']());
      await p.waitForSelector('.goal-nums');
      const g = await p.evaluate(() => document.querySelector('.goal-nums .ss-n b').textContent);
      const want = await p.evaluate((n) => window.A.L.num(n), r.list);
      assert(g === want, `goal sheet ${g} vs ${want}`);
      await closeSheets(p);
      return JSON.stringify(r);
    });
    await step('B8-12: a cover photo is a preview until it uploads: saving waits, a failed upload puts the old cover back, a late upload is ignored, the same file picks again', async () => {
      const png = path.join(__dirname, 'b8-cover.png');
      require('fs').writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8AARwMB/1t+5gUAAAAASUVORK5CYII=', 'base64'));
      const stub = (ms, ok) => p.evaluate(({ ms, ok }) => {
        const P = window.A.P;
        P.__up = P.__up || P.uploadCover;
        P.uploadCover = () => new Promise((res, rej) => setTimeout(() => (ok ? res('https://covers.test/c' + Date.now() + '.jpg') : rej(new Error('offline'))), ms));
      }, { ms, ok });
      const cover = () => p.evaluate(() => document.querySelector('#sf-cover').dataset.cover);
      try {
        await closeSheets(p);
        await p.evaluate(() => window.A.V.shelfForm());
        await p.waitForSelector('#sf-cover');
        await p.fill('#sf-title', 'كتاب بغلاف');
        // a slow upload that fails: the preview shows, nothing is the saved value, «احفظ» waits, then the old cover is back
        await stub(1500, false);
        await p.setInputFiles('#sf-cover [data-cf-gal]', png);
        // (busy from the pick since B9-8: the preview comes once the photo is shrunk)
        await until(p, 'busy', () => document.querySelector('#sf-cover').classList.contains('busy') && !!document.querySelector('#sf-cover .cf-prev img'));
        const mid = await p.evaluate(() => ({ v: document.querySelector('#sf-cover').dataset.cover, img: !!document.querySelector('#sf-cover .cf-prev img'), file: document.querySelector('#sf-cover [data-cf-gal]').value }));
        assert(mid.v === '' && mid.img && mid.file === '', 'while uploading: ' + JSON.stringify(mid));
        await H.shot(p, 'b8-12-uploading');
        await p.click('#sf-form > .row-btns .btn');
        await until(p, 'the wait toast', () => [...document.querySelectorAll('.toast')].some((x) => /استنى الغلاف/.test(x.textContent)));
        assert(await p.$('#sf-form'), 'the form closed while uploading');
        await until(p, 'the failure', () => !document.querySelector('#sf-cover').classList.contains('busy'), null, 5000);
        const after = await p.evaluate(() => ({ v: document.querySelector('#sf-cover').dataset.cover, img: !!document.querySelector('#sf-cover .cf-prev img') }));
        assert(after.v === '' && !after.img, 'after a failed upload: ' + JSON.stringify(after));
        // a slow upload then «شيل الغلاف»: the upload, when it ends, changes nothing
        await stub(1200, true);
        await p.setInputFiles('#sf-cover [data-cf-gal]', png);
        await until(p, 'busy again', () => document.querySelector('#sf-cover').classList.contains('busy'));
        await p.click('#sf-cover [data-cf-clear]');
        await T(1600);
        assert((await cover()) === '', 'a late upload set the cover: ' + (await cover()));
        // the same file again, uploads: the link is the cover, and the form saves it
        await stub(200, true);
        await p.setInputFiles('#sf-cover [data-cf-gal]', png);
        await until(p, 'the link', () => /^https:\/\/covers\.test\//.test(document.querySelector('#sf-cover').dataset.cover), null, 5000);
        await p.click('#sf-form > .row-btns .btn');
        await until(p, 'saved', () => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).some((x) => x && x.title === 'كتاب بغلاف' && /^https:/.test(x.cover)), null, 15000);
      } finally {
        await p.evaluate(() => { const P = window.A.P; if (P.__up) P.uploadCover = P.__up; });
        require('fs').rmSync(png, { force: true });
        await closeSheets(p);
      }
      return 'ok';
    });
    await step('B8-13: a circle book\'s row shows the circle book\'s cover (virtual and rated alike)', async () => {
      const cv = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      await sql(`update public.docs set data = jsonb_set(data, '{cover}', to_jsonb($3::text)) where circle_id = $1 and col = 'books' and id = $2`, [cid, 'bkC', cv]);
      await until(q, 'the cover', (cv) => (window.A.S.books.get('bkC') || {}).cover === cv, cv, 15000);
      await rows(q, sara, 'read');
      const id = await q.evaluate(() => window.A.V.shelfItems(window.A.S.me).find((x) => x.together === 'bkC').id);
      const src = await q.evaluate((id) => { const im = document.querySelector(`.shelfpage .shelf-list [data-id="${id}"] .sl-cv img`); return im ? im.getAttribute('src') : ''; }, id);
      assert(src === cv, 'row cover: ' + src.slice(0, 40));
      await H.shot(q, 'b8-13-cover');
      return id;
    });
    await step('B8-14: «الأحدث» puts dated books first and one «من غير تاريخ» group last; the letter index sorts and jumps by the same letters, 44px to the finger', async () => {
      const y = new Date().getFullYear();
      await p.evaluate(async (y) => {
        const { D, S } = window.A;
        const add = {};
        const at = (d) => new Date(Date.now() - d * 864e5).toISOString();
        // read: 8 dated over two years, 6 undated added at different times (they sorted in between the years)
        for (let i = 0; i < 8; i++) add['y' + i] = { title: 'كتاب مؤرخ ' + i, author: 'كاتب', status: 'read', finished: `${i < 4 ? y : y - 1}-0${(i % 4) + 1}`, at: at(400 - i), updatedAt: at(1) };
        for (let i = 0; i < 6; i++) add['u' + i] = { title: 'كتاب من غير تاريخ ' + i, author: 'كاتب', status: 'read', finished: '', at: at(i * 120), updatedAt: at(1) };
        // want: 32 titles, half starting with «ال»
        const words = ['بيت', 'تفاحة', 'ثورة', 'جبل', 'حديقة', 'خيمة', 'دار', 'ذكرى', 'رحلة', 'زمن', 'سفر', 'شمس', 'صحراء', 'ضوء', 'طريق', 'ظل'];
        words.forEach((w, i) => {
          add['wa' + i] = { title: 'ال' + w, author: 'مؤلف', status: 'want', at: at(i), updatedAt: at(1) };
          add['wb' + i] = { title: w + ' تاني', author: 'مؤلف', status: 'want', at: at(i), updatedAt: at(1) };
        });
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, add) }));
      }, y);
      await until(p, 'the items', () => Object.keys((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).filter((k) => /^(y|u|wa|wb)\d/.test(k)).length === 46, null, 20000);
      await closeSheets(p);
      await p.evaluate(() => window.A.V.go('shelf', { st: 'read', sort: 'recent' }));
      await T(400);
      const heads = await p.evaluate(() => [...document.querySelectorAll('.shelfpage .sh-year span')].map((x) => x.textContent));
      assert(new Set(heads).size === heads.length && /غير تاريخ/.test(heads[heads.length - 1]) && heads.filter((h) => /غير تاريخ/.test(h)).length === 1, 'year groups: ' + heads.join(' | '));
      await H.shot(p, 'b8-14-years');
      await p.evaluate(() => window.A.V.go('shelf', { st: 'want', sort: 'title' }));
      await T(400);
      const idx = await p.evaluate(() => {
        const out = [];
        for (const b of document.querySelectorAll('.shelfpage .sh-az button')) {
          const row = document.getElementById('sl-' + b.dataset.i);
          const t = row ? row.querySelector('.sl-t b').textContent.trim().replace(/^ال/, '') : '';
          out.push({ c: b.textContent, t, after: getComputedStyle(b, '::after').content });
        }
        return out;
      });
      assert(idx.length >= 16, 'index: ' + idx.length);
      for (const x of idx) assert(x.t.startsWith(x.c), `«${x.c}» jumps to «${x.t}»`);
      const letters = idx.map((x) => x.c);
      assert(letters.join() === letters.slice().sort((a, b) => a.localeCompare(b, 'ar')).join(), 'order: ' + letters.join(' '));
      assert(idx.every((x) => x.after && x.after !== 'none'), 'no touch area');
      await H.shot(p, 'b8-14-letters');
      return `${heads.join(' | ')} • ${letters.join('')}`;
    });
    await step('B8-15: «كتبنا» → «خلّصناها»: a book I finished (on paper too) shows ✓ and my stars, not «قريت ٥٪»', async () => {
      const id = await q.evaluate(() => window.A.V.shelfItems(window.A.S.me).find((x) => x.together === 'bkC').id);
      await q.evaluate((id) => window.A.V.saveShelfItem(id, { rating: 4 }), id);
      await sql(`update public.docs set data = data || '{"status": "done", "doneAt": "2026-01-10"}'::jsonb where circle_id = $1 and col = 'books' and id = 'bkC'`, [cid]);
      await until(q, 'done', () => (window.A.S.books.get('bkC') || {}).status === 'done', null, 15000);
      await closeSheets(q);
      await q.evaluate(() => window.A.V.go('books'));
      await q.waitForSelector('.rcard[data-go="book-bkC"]');
      const t = await q.evaluate(() => { const c = document.querySelector('.rcard[data-go="book-bkC"]'); return { done: !!c.querySelector('.rc-done'), stars: !!c.querySelector('.rc-stars'), end: (c.querySelector('.rc-end') || {}).textContent || '' }; });
      assert(t.done && t.stars && !/٪/.test(t.end), 'tile: ' + JSON.stringify(t));
      await q.evaluate(() => document.querySelector('.rcard[data-go="book-bkC"]').scrollIntoView({ block: 'center' }));
      await H.shot(q, 'b8-15-finished');
      return JSON.stringify(t);
    });
    await step('B8-16: small slips: «صفحة الكتاب», the rating sheet\'s words, an unknown status, a member who left, «مكتبة …» for a read-only member', async () => {
      // a circle book's sheet has «صفحة الكتاب» → the book's page
      const id = await q.evaluate(() => window.A.V.shelfItems(window.A.S.me).find((x) => x.together === 'bkC').id);
      await closeSheets(q);
      await q.evaluate((id) => { const V = window.A.V; V.shelfDetail(window.A.S.me, V.shelfItems(window.A.S.me).find((x) => x.id === id)); }, id);
      await q.waitForSelector('.sheet.sd-sheet .sd-page');
      // B12-9: a pill in the sheet's head, not a row of its own
      assert(await q.evaluate(() => !!document.querySelector('.sheet.sd-sheet .sh-head > .sd-page') && !document.querySelector('.sheet.sd-sheet .sd-acts .sd-page')), 'the pill is not in the head');
      await H.shot(q, 'b8-16-book-page');
      await q.click('.sheet.sd-sheet .sd-page');
      await until(q, 'the book page', () => window.A.V.state.route === 'book-bkC' && !window.A.V.sheets.length);
      // the rating sheet names a place that exists
      // (B12-6: the line shows only for a book not on my shelf yet; bkC is, so the sheet has none)
      await q.evaluate(() => window.A.V.rateTogether('bkC'));
      await q.waitForSelector('.sheet.rate-book #fin-stars');
      const words = await q.evaluate(() => [...document.querySelectorAll('.sheet.rate-book .celeb > p')].map((x) => x.textContent).join(' '));
      assert(!words && !/قريناه سوا/.test(words), 'rating sheet: ' + words);
      await closeSheets(q);
      // an item with a status no app knows shows under «قريته» and opens
      await q.evaluate(async () => {
        const { D, S } = window.A;
        const t = new Date().toISOString();
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, { odd: { title: 'حالة غريبة', author: 'حد', status: 'abandoned', at: t, updatedAt: t } }) }));
      });
      await until(q, 'the odd item', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.id === 'odd'));
      const read = await rows(q, sara, 'read');
      assert(read.includes('odd'), '«قريته»: ' + read);
      await q.click('.shelfpage .shelf-list [data-id="odd"]');
      await q.waitForSelector('.sheet.sd-sheet h2');
      await closeSheets(q);
      // a shelf opened for a member who is not (or no longer) in the circle: the screen and a tap are mine
      await q.evaluate(() => window.A.V.go('shelf', { uid: '00000000-0000-4000-8000-00000000dead', st: 'read' }));
      await T(300);
      await q.click('.shelfpage .shelf-list [data-id="odd"]');
      await q.waitForSelector('.sheet.sd-sheet h2');
      await closeSheets(q);
      // a read-only member sees «مكتبة ⁨…⁩» on a friend's profile (no cheer)
      await closeSheets(p);
      const pf = await p.evaluate(async (u) => {
        const { V, S } = window.A;
        S.readOnly = true;
        V.go('me', { uid: u });
        await new Promise((r) => setTimeout(r, 300));
        const out = { shelf: !!document.querySelector('.pf-acts [data-go="shelf"]'), cheer: !!document.querySelector('.pf-acts [data-act="poke"]') };
        S.readOnly = false;
        V.render();
        return out;
      }, sara);
      assert(pf.shelf && !pf.cheer, 'read-only profile: ' + JSON.stringify(pf));
      return JSON.stringify(pf);
    });

    // ---- notes63 B9: a circle book matched to my own item (title+author), dates and saves ----
    const OLD = '2024-01-10T10:00:00.000Z';
    const finOf = (k) => new Date(Date.now() - k * 864e5).toISOString();
    const B9 = {};
    // سارة's sheet for one of her items, on a phone: the buttons' words
    const sheetOf = async (pg, uid, id) => {
      await closeSheets(pg);
      await pg.evaluate(({ uid, id }) => { const V = window.A.V; V.shelfDetail(uid, V.shelfItems(uid).find((x) => x.id === id)); }, { uid, id });
      await pg.waitForSelector('.sheet.sd-sheet');
      return pg.evaluate(() => [...document.querySelectorAll('.sheet.sd-sheet .btn')].map((b) => b.textContent.trim()));
    };
    const stored = (pg, id) => pg.evaluate((id) => ((window.A.S.shelf.get(window.A.S.me) || {}).items || {})[id] || null, id);
    await step('B9 setup: circle books سارة had on her own shelf (want, dnf, read with an old date or none, two copies)', async () => {
      const now = Date.now();
      const wirds = [{ id: 'w1', n: 1, from: 1, to: 30, start: day(-4), due: day(2) }];
      const book = (id, title, author, extra = {}) => sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'books', $2, $3::jsonb)`, [cid, id, JSON.stringify(Object.assign({ title, author, pages: 30, status: 'reading', addedBy: me, addedAt: new Date(now - 5 * 864e5).toISOString(), wirds }, extra))]);
      const prog = (bk, data) => sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'prog', $2, $3::jsonb)`, [cid, bk + '~' + sara, JSON.stringify(Object.assign({ b: bk, u: sara, in: 1 }, data))]);
      B9.fin = { b: finOf(2), c: finOf(1), e: finOf(3), f: finOf(1) };
      await book('bk9a', 'بين القصرين', 'نجيب محفوظ');
      await book('bk9b', 'قنديل أم هاشم', 'يحيى حقي');
      await book('bk9c', 'السكرية', 'نجيب محفوظ');
      await book('bk9d', 'اللص والكلاب', 'نجيب محفوظ');
      await book('bk9e', 'زقاق المدق', 'نجيب محفوظ');
      await book('bk9f', 'ميرامار', 'نجيب محفوظ');
      await book('bk9g', 'الطريق', 'نجيب محفوظ');
      await prog('bk9a', {});
      await prog('bk9b', { finished: B9.fin.b });
      await prog('bk9c', { finished: B9.fin.c });
      await prog('bk9d', {});
      await prog('bk9e', { finished: B9.fin.e });
      await prog('bk9f', { finished: B9.fin.f });
      await prog('bk9g', { in: 0 }); // a book she doesn't read with the circle
      // her shelf now: only these (the steps above left many)
      await q.evaluate(async ({ OLD, fe }) => {
        const { D, S } = window.A;
        const it = (title, author, x) => Object.assign({ title, author, rating: 0, review: '', tags: [], at: OLD, updatedAt: OLD }, x);
        const items = {
          s9a: it('بين القصرين', 'نجيب محفوظ', { status: 'dnf', rating: 3, review: 'رأي قديم من زمان', lists: ['كلاسيكيات'] }),
          s9b: it('قنديل أم هاشم', 'يحيى حقي', { status: 'read', finished: '2019-05' }),
          s9c: it('السكرية', 'نجيب محفوظ', { status: 'read', finished: '' }),
          s9d: it('اللص والكلاب', 'نجيب محفوظ', { status: 'read', finished: '2018' }),
          s9e: it('زقاق المدق', 'نجيب محفوظ', { status: 'read', together: 'bk9e', finished: fe, rating: 4 }),
          s9e2: it('زقاق المدق', 'نجيب محفوظ', { status: 'read', finished: '2017-03', rating: 2 }),
          s9f: it('ميرامار', 'نجيب محفوظ', { status: 'want', tags: ['novel'], lists: ['رف قديم'] }),
          s9g: it('الطريق', 'نجيب محفوظ', { status: 'want' }),
        };
        await D.mutate(`shelf/${S.me}`, () => ({ items }));
      }, { OLD, fe: B9.fin.e.slice(0, 7) });
      for (const pg of [p, q]) {
        await until(pg, 'the B9 books and progress', (u) => window.A.S.books.has('bk9g') && ['bk9a', 'bk9b', 'bk9c', 'bk9d', 'bk9e', 'bk9f', 'bk9g'].every((b) => window.A.S.prog.has(b + '~' + u)), sara, 20000);
        await until(pg, 'her B9 shelf', (u) => { const its = (window.A.S.shelf.get(u) || {}).items || {}; return Object.keys(its).length === 8 && !!its.s9g; }, sara, 20000);
      }
      return Object.entries(B9.fin).map(([k, v]) => k + ' ' + v.slice(0, 10)).join(', ');
    });
    await step('B9-1: my own item of a circle book read now (a dnf item) is the circle\'s: only «افتح الكتاب», for me and a friend; its old stars are no review; rating finds my item by title', async () => {
      const reading = await rows(q, sara, 'reading');
      assert(reading.includes('s9a') && !reading.includes('rd-bk9a'), 'reading: ' + reading);
      const mine = await sheetOf(q, sara, 's9a');
      assert(mine.join('|') === 'افتح الكتاب', 'her sheet: ' + mine.join('|'));
      await H.shot(q, 'b9-1-sheet');
      const fr = await sheetOf(p, sara, 's9a');
      assert(fr.join('|') === 'افتح الكتاب', 'a friend\'s sheet: ' + fr.join('|'));
      await closeSheets(p);
      await closeSheets(q);
      const revs = await p.evaluate(() => window.A.V.bookReviews('bk9a').length);
      assert(revs === 0, '«آراء الحلقة» has a review of a book in progress: ' + revs);
      // «الطريق»: a circle book she doesn't read; her «عايز أقرأه» item of it is not linked, the rating sheet still takes it
      await q.evaluate(() => window.A.V.rateTogether('bk9g'));
      await q.waitForSelector('.sheet.rate-book [data-star="3"]');
      await q.click('.sheet.rate-book [data-star="3"]');
      await q.click('.sheet.rate-book [data-save]');
      await until(q, 'saved into s9g', () => { const it = ((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).s9g; return it && it.rating === 3 && it.together === 'bk9g'; }, null, 15000);
      const n = await q.evaluate(() => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).filter((x) => x && x.title === 'الطريق').length);
      assert(n === 1, 'copies of «الطريق»: ' + n);
      return mine.join('|');
    });
    await step('B9-2: a finished circle book is finished then: an old «قريته» takes the circle\'s month (its old date a re-read), one with no date too; a book read now shows under «بقرأه» beside an old «قريته»; saves, import and the rating quest follow', async () => {
      const m = (k) => B9.fin[k].slice(0, 7);
      const y = String(new Date().getFullYear());
      const shown = await q.evaluate(() => Object.fromEntries(window.A.V.shelfItems(window.A.S.me).filter((x) => /^s9/.test(x.id) || /^rd-bk9/.test(x.id)).map((x) => [x.id, { st: x.status, f: x.finished || '', r: (x.reads || []).map((r) => r.finished).join(), tg: x.together || '' }])));
      assert(shown.s9b.st === 'read' && shown.s9b.f === m('b') && shown.s9b.r === '2019-05' && shown.s9b.tg === 'bk9b', 's9b: ' + JSON.stringify(shown.s9b));
      assert(shown.s9c.f === m('c') && shown.s9c.r === '', 's9c: ' + JSON.stringify(shown.s9c));
      assert(shown.s9f.st === 'read' && shown.s9f.f === m('f'), 's9f: ' + JSON.stringify(shown.s9f));
      // while reading: «اللص والكلاب» under «بقرأه» (rd-), her 2018 copy stays «قريته» as it was
      assert(shown['rd-bk9d'] && shown['rd-bk9d'].st === 'reading' && shown.s9d.st === 'read' && shown.s9d.f === '2018' && !shown.s9d.tg, 'bk9d: ' + JSON.stringify([shown['rd-bk9d'], shown.s9d]));
      const reading = await rows(q, sara, 'reading');
      assert(reading.includes('rd-bk9d'), '«بقرأه»: ' + reading);
      // on screen: «قريته مرتين» with both dates
      await sheetOf(q, sara, 's9b');
      const line = await q.evaluate(() => (document.querySelector('.sheet.sd-sheet .sd-reads') || {}).textContent || '');
      assert(/قريته مرتين/.test(line), 'the sheet: ' + line);
      await H.shot(q, 'b9-2-reread');
      await closeSheets(q);
      // the year counts them (they counted for nothing before)
      const yr = await q.evaluate((y) => { const { V, S } = window.A; return V.finishList(S.me, y + '-01-01', y + '-12-31').length; }, y);
      assert(yr >= 4, 'books this year: ' + yr);
      // the rating quest offers one of them (finished days ago, its item added long ago)
      const quest = await q.evaluate(() => window.A.Q._t.thinkOptions([]).filter((o) => o.k === 'rate').map((o) => o.id).join());
      assert(/^s9[bcf]$/.test(quest), 'the rating quest: ' + quest);
      // rating saves what is shown: s9b read, linked, the circle's month, 2019 in reads
      await q.evaluate(() => window.A.V.rateTogether('bk9b'));
      await q.waitForSelector('.sheet.rate-book [data-star="5"]');
      await q.click('.sheet.rate-book [data-star="5"]');
      await q.click('.sheet.rate-book [data-save]');
      await until(q, 's9b saved', () => (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).s9b || {}).rating === 5, null, 15000);
      const sb = await stored(q, 's9b');
      assert(sb.status === 'read' && sb.together === 'bk9b' && sb.finished === m('b') && (sb.reads || []).map((r) => r.finished).join() === '2019-05', 'stored s9b: ' + JSON.stringify(sb));
      // the Goodreads import on «ميرامار» (her «عايز أقرأه», finished with the circle): read, linked, dated
      await q.evaluate(async () => { const { Imp } = window.A; await Imp.apply(Imp.plan([{ title: 'ميرامار', author: 'نجيب محفوظ', status: 'read', rating: 4, review: '', finished: '', tags: [] }]), false); });
      await until(q, 's9f imported', () => (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).s9f || {}).rating === 4, null, 15000);
      const sf = await stored(q, 's9f');
      assert(sf.status === 'read' && sf.together === 'bk9f' && sf.finished === m('f'), 'stored s9f: ' + JSON.stringify(sf));
      // another look changes nothing (what is stored is what is shown)
      const again = await q.evaluate(() => JSON.stringify([window.A.V.shelfLinkPatch('s9b'), window.A.V.shelfLinkPatch('s9f')]));
      assert(again === '[{},{}]', 'left to save: ' + again);
      return `s9b ${shown.s9b.f} (+2019-05) • s9c ${shown.s9c.f} • quest ${quest}`;
    });
    await step('B9-3: an old unlinked «قريته» copy of a circle book I have linked shows once (its date a re-read), on my phone and a friend\'s, and counts once', async () => {
      const read = await rows(q, sara, 'read');
      assert(read.includes('s9e') && !read.includes('s9e2'), '«قريته»: ' + read);
      for (const pg of [q, p]) {
        const r = await pg.evaluate((u) => {
          const { V, Imp } = window.A;
          const its = V.shelfItems(u).filter((x) => Imp.key(x.title, x.author) === Imp.key('زقاق المدق', 'نجيب محفوظ'));
          return its.map((x) => x.id + ':' + (x.reads || []).map((r) => r.finished).join('+')).join();
        }, sara);
        assert(r === 's9e:2017-03', 'items: ' + r);
      }
      // the face's badge counts it once (every read or reading item has its own title)
      const n = await p.evaluate((u) => { const { V, Imp } = window.A; const its = V.shelfItems(u).filter((x) => x.status === 'read' || x.status === 'reading'); return [V.shelfCount(u), new Set(its.map((x) => x.status + Imp.key(x.title, x.author))).size]; }, sara);
      assert(n[0] === n[1], 'badge: ' + n);
      // still stored
      assert(!!(await stored(q, 's9e2')), 'the copy was removed');
      return read.join(', ');
    });
    await step('B9-4: «عدّل» on a circle book\'s item (merged by title) opens the form with its title, status and date locked; tags, «رفوفي» and pages save', async () => {
      const btns = await sheetOf(q, sara, 's9c');
      assert(btns.includes('عدّل'), 'sheet: ' + btns.join('|'));
      await q.click('.sheet.sd-sheet [data-edit]');
      await q.waitForSelector('#sf-form.sf-locked');
      const f = await q.evaluate(() => ({
        title: !!document.querySelector('#sf-form #sf-title'), status: !!document.querySelector('#sf-form input[name=sf-status]'), fin: !!document.querySelector('#sf-form #sf-fin'),
        search: !!document.querySelector('.sheet #sf-bs-q'), cover: !!document.querySelector('#sf-form #sf-cover'),
        words: (document.querySelector('#sf-form .sf-lock') || {}).textContent || '', tags: !!document.querySelector('#sf-tags'), lists: !!document.querySelector('#sf-lists'), pages: !!document.querySelector('#sf-pages'),
      }));
      assert(!f.title && !f.status && !f.fin && !f.search && !f.cover, 'locked: ' + JSON.stringify(f));
      assert(/السكرية/.test(f.words) && /من الحلقة/.test(f.words) && !/اسمه وحالته/.test(f.words) && f.tags && f.lists && f.pages, 'editable: ' + JSON.stringify(f)); // B12-10: «من الحلقة» pill
      await q.click('#sf-tags [data-tag="novel"]');
      await q.fill('#sf-list-new', 'ثلاثية القاهرة');
      await q.click('#sf-lists [data-addlist]');
      await q.fill('#sf-pages', '210');
      await H.shot(q, 'b9-4-locked-form');
      await q.click('#sf-form > .row-btns .btn');
      await until(q, 'saved and closed', () => !document.querySelector('#sf-form') && (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).s9c || {}).pages === 210, null, 15000);
      const st = await stored(q, 's9c');
      assert(st.title === 'السكرية' && st.status === 'read' && st.together === 'bk9c' && st.finished === B9.fin.c.slice(0, 7), 'kept the circle\'s: ' + JSON.stringify(st));
      assert((st.tags || []).join() === 'novel' && (st.lists || []).join() === 'ثلاثية القاهرة', 'tags and lists: ' + JSON.stringify(st));
      return `${st.tags} • ${st.lists} • ${st.pages}`;
    });
    await step('B9-5: an unrated circle book has no «شيله» (it would come straight back); after «امسح تقييمي» no «شيله» comes back either', async () => {
      const c = await sheetOf(q, sara, 's9c');
      assert(!c.includes('شيله') && !c.includes('امسح تقييمي'), 'unrated: ' + c.join('|'));
      await H.shot(q, 'b9-5-unrated');
      const e = await sheetOf(q, sara, 's9e');
      assert(e.includes('امسح تقييمي'), 'rated: ' + e.join('|'));
      await q.click('.sheet.sd-sheet [data-del]');
      await q.waitForSelector('.sheet [data-yes]');
      await q.click('.sheet [data-yes]');
      await until(q, 'cleared', () => { const it = ((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).s9e; return it && !it.rating && it.status === 'read'; }, null, 15000);
      const after = await sheetOf(q, sara, 's9e');
      assert(!after.includes('شيله') && !after.includes('امسح تقييمي'), 'after clearing: ' + after.join('|'));
      await closeSheets(q);
      return `${c.join('|')} • ${after.join('|')}`;
    });
    await step('B9-6: out of «قريته» in the form the old finish becomes a past read; into «قريته» with an empty month it gets this month', async () => {
      const month = new Date().toISOString().slice(0, 7);
      await p.evaluate(async () => {
        const { D, S } = window.A;
        const t = new Date().toISOString();
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, { d96: { title: 'كتاب تواريخ ٩', author: 'حد', status: 'read', finished: '2020-04', at: t, updatedAt: t } }) }));
      });
      await until(p, 'd96', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.id === 'd96'));
      const form = async (st) => {
        await closeSheets(p);
        await p.evaluate(() => { const V = window.A.V; V.shelfForm(V.shelfItems(window.A.S.me).find((x) => x.id === 'd96')); });
        await p.waitForSelector(`input[name=sf-status][value=${st}]`);
        await p.click(`label.sp:has(input[value=${st}])`);
        await p.click('#sf-form > .row-btns .btn');
      };
      await form('reading');
      await until(p, 'reading', () => (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).d96 || {}).status === 'reading', null, 15000);
      const a = await stored(p, 'd96');
      assert(a.finished === '' && (a.reads || []).map((r) => r.finished).join() === '2020-04', 'out of «قريته»: ' + JSON.stringify(a));
      await form('read');
      await until(p, 'read', () => (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).d96 || {}).status === 'read', null, 15000);
      const b = await stored(p, 'd96');
      // notes63 B10-4: back into «قريته» with an empty month, its past read comes back as its date (no read added)
      assert(b.finished === '2020-04' && (b.reads || []).length === 0, 'into «قريته»: ' + JSON.stringify(b));
      await closeSheets(p);
      return `${JSON.stringify(a.reads)} • ${b.finished}`;
    });
    await step('B9-7: a status move, «قريته تاني» and the goal wait for the save: offline the sheet stays open (and closes once saved)', async () => {
      await p.evaluate(async () => {
        const { D, S } = window.A;
        const t = new Date().toISOString();
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, { w97: { title: 'كتاب ٩-٧', author: 'حد', status: 'want', at: t, updatedAt: t } }) }));
      });
      await until(p, 'w97', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.id === 'w97'));
      // the fake's one query endpoint: only writes fail (reads go on)
      const block = (r) => {
        let x = null;
        try {
          x = JSON.parse(r.request().postData() || 'null');
        } catch (e) {}
        return x && x.method && x.method !== 'select' ? r.abort() : r.continue();
      };
      const failed = (what) => until(p, 'the failure toast', () => [...document.querySelectorAll('.toast')].some((x) => /ماتحفظش/.test(x.textContent)), null, 10000).catch(async (e) => {
        const st = await p.evaluate(() => ({ toasts: [...document.querySelectorAll('.toast')].map((x) => x.textContent), sheets: [...document.querySelectorAll('.sheet')].map((x) => x.className), w97: (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).w97 || {}).status }));
        throw new Error(`${what}: ${e.message} ${JSON.stringify(st)}`);
      });
      const clearToasts = () => p.evaluate(() => document.querySelectorAll('.toast').forEach((x) => x.remove()));
      const out = [];
      const blockRpc = (r) => r.abort(); // the goal is written by `profile_merge`
      await p.route('**/rest/v1/__query', block);
      await p.route('**/rest/v1/rpc/profile_merge', blockRpc);
      try {
        await sheetOf(p, me, 'w97');
        await clearToasts();
        await p.click('.sheet.sd-sheet [data-move="reading"]');
        await failed('move');
        await T(300);
        assert(await p.$('.sheet.sd-sheet [data-move="reading"]'), 'the sheet closed on a failed move');
        out.push('move');
        await sheetOf(p, me, 'd96');
        await p.click('.sheet.sd-sheet [data-reread]');
        await p.waitForSelector('#rr-f');
        await clearToasts();
        await p.click('#rr-f .btn');
        await failed('reread');
        await T(300);
        assert(await p.$('#rr-f'), '«قريته تاني» closed on a failed save');
        out.push('reread');
        await closeSheets(p);
        await p.evaluate(() => window.A.V.actions['set-goal']());
        await p.waitForSelector('#goal-form');
        await clearToasts();
        await p.click('#goal-form > .row-btns .btn');
        await failed('goal');
        await T(300);
        assert(await p.$('#goal-form'), 'the goal sheet closed on a failed save');
        out.push('goal');
      } finally {
        await p.unroute('**/rest/v1/__query', block);
        await p.unroute('**/rest/v1/rpc/profile_merge', blockRpc);
      }
      await closeSheets(p);
      await sheetOf(p, me, 'w97');
      await p.click('.sheet.sd-sheet [data-move="reading"]');
      await until(p, 'saved and closed', () => !document.querySelector('.sheet.sd-sheet') && (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).w97 || {}).status === 'reading', null, 15000);
      out.push('saved once online');
      return out.join(', ');
    });
    await step('B9-8: the cover is busy from the pick (while the photo shrinks): saving waits, typing the name doesn\'t drop the photo', async () => {
      const png = path.join(__dirname, 'b9-cover.png');
      require('fs').writeFileSync(png, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8AARwMB/1t+5gUAAAAASUVORK5CYII=', 'base64'));
      try {
        await closeSheets(p);
        await p.evaluate(() => {
          const { B, P } = window.A;
          B.__cf = B.__cf || B.coverFromFile;
          B.coverFromFile = (f) => new Promise((r) => setTimeout(r, 1200)).then(() => B.__cf(f));
          P.__up = P.__up || P.uploadCover;
          P.uploadCover = () => Promise.resolve('https://covers.test/b9.jpg');
        });
        await p.evaluate(() => window.A.V.shelfForm());
        await p.waitForSelector('#sf-cover');
        await p.setInputFiles('#sf-cover [data-cf-gal]', png);
        const busy = await p.evaluate(() => document.querySelector('#sf-cover').classList.contains('busy'));
        assert(busy, 'not busy while the photo shrinks');
        await p.fill('#sf-title', 'كتاب ٩-٨');
        await p.click('#sf-form > .row-btns .btn');
        await until(p, 'the wait toast', () => [...document.querySelectorAll('.toast')].some((x) => /استنى الغلاف/.test(x.textContent)));
        assert(await p.$('#sf-form'), 'saved while the photo shrank');
        await until(p, 'the uploaded cover', () => document.querySelector('#sf-cover').dataset.cover === 'https://covers.test/b9.jpg' && !document.querySelector('#sf-cover').classList.contains('busy'), null, 8000);
      } finally {
        await p.evaluate(() => { const { B, P } = window.A; if (B.__cf) B.coverFromFile = B.__cf; if (P.__up) P.uploadCover = P.__up; });
        require('fs').rmSync(png, { force: true });
        await closeSheets(p);
      }
      return 'ok';
    });
    await step('B9-10: an old broken date («99», «20266») counts as no date: in «الأحدث»\'s year groups and in the form', async () => {
      await p.evaluate(async () => {
        const { D, S } = window.A;
        const t = new Date().toISOString();
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, { bad9: { title: 'تاريخه بايظ برضه', author: 'حد', status: 'read', finished: '99', at: t, updatedAt: t } }) }));
      });
      await until(p, 'bad9', () => window.A.V.shelfItems(window.A.S.me).some((x) => x.id === 'bad9'));
      await closeSheets(p);
      await p.evaluate(() => window.A.V.go('shelf', { st: 'read', sort: 'recent', n: 2000 }));
      await T(400);
      const g = await p.evaluate(() => {
        const out = [];
        let cur = '';
        for (const el of document.querySelectorAll('.shelfpage .sh-year, .shelfpage .shelf-list [data-act="shelf-item"]')) {
          if (el.classList.contains('sh-year')) out.push({ h: (cur = el.querySelector('span').textContent), ids: [] });
          else if (out.length) out[out.length - 1].ids.push(el.dataset.id);
        }
        return out;
      });
      const heads = g.map((x) => x.h);
      assert(heads.length > 1 && new Set(heads).size === heads.length && /غير تاريخ/.test(heads[heads.length - 1]), 'year groups: ' + heads.join(' | '));
      const last = g[g.length - 1].ids;
      assert(last.includes('bad7') && last.includes('bad9'), 'the broken ones under «من غير تاريخ»: ' + last.join());
      // the form: an empty month box, no year line; saved untouched, the broken date is gone
      await p.evaluate(() => { const V = window.A.V; V.shelfForm(V.shelfItems(window.A.S.me).find((x) => x.id === 'bad7')); });
      await p.waitForSelector('#sf-fin');
      const f = await p.evaluate(() => ({ v: document.querySelector('#sf-fin').value, y: !!document.querySelector('.sf-fin-y') }));
      assert(f.v === '' && !f.y, 'form: ' + JSON.stringify(f));
      await p.click('#sf-form > .row-btns .btn');
      await until(p, 'saved', () => (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).bad7 || {}).finished === '', null, 15000);
      await closeSheets(p);
      return heads.join(' | ');
    });
    await step('B9-11: a private book I finished that is on my shelf only as «عايز أقرأه» still offers «حطه في «قريته»» (B12-11); it moves that copy to «قريته»', async () => {
      await p.evaluate(async () => {
        const { D, U, S } = window.A;
        const t = new Date().toISOString();
        await D.set(`data/users/${S.me}/my/books/my-b9`, { title: 'كتاب خاص ٩', author: 'كاتب خاص', pages: 40, addedAt: U.nowIso(), status: 'reading' });
        await D.set(`data/users/${S.me}/my/prog/my-b9`, { b: 'my-b9', u: S.me, finished: t, last: 40 });
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, { pw9: { title: 'كتاب خاص ٩', author: 'كاتب خاص', status: 'want', at: t, updatedAt: t } }) }));
      });
      await until(p, 'the private book', () => window.A.S.myBooks.has('my-b9') && !!(window.A.S.myProg.get('my-b9') || {}).finished && window.A.V.shelfItems(window.A.S.me).some((x) => x.id === 'pw9'), null, 15000);
      await closeSheets(p);
      await p.evaluate(() => window.A.V.actions['my-menu']({ dataset: { b: 'my-b9' } }));
      await T(300);
      const menu = await p.evaluate(() => [...document.querySelectorAll('.sheet .mi')].map((x) => x.textContent.trim()));
      assert(menu.includes('حطه في «قريته»'), 'menu: ' + menu.join('|'));
      await H.shot(p, 'b9-11-menu');
      await closeSheets(p);
      await p.evaluate(() => window.A.V.shelvePrivate('my-b9'));
      await p.waitForSelector('.sheet [data-save]');
      // B12-11: the title asks; one line with the lock says what the circle sees
      const sh = await p.evaluate(() => ({ t: document.querySelector('.sheet.shelve-my .sh-head b').textContent, ps: [...document.querySelectorAll('.sheet.shelve-my .celeb > p')].map((x) => x.textContent.trim()) }));
      assert(sh.t === 'حطه في «قريته»' && sh.ps.join('|') === 'الحلقة هتشوف اسمه وتقييمك بس، والملف ليك لوحدك', JSON.stringify(sh));
      await p.click('.sheet [data-save]');
      await until(p, 'moved to «قريته»', () => (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).pw9 || {}).status === 'read', null, 15000);
      const n = await p.evaluate(() => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).filter((x) => x && x.title === 'كتاب خاص ٩').length);
      assert(n === 1, 'copies: ' + n);
      await closeSheets(p);
      return menu.filter((x) => /قريته/.test(x)).join();
    });
    await step('B9-12: a circle book\'s item carries its real cover (a friend\'s «عايز أقرأه» copy too); an old book with no status is read now; the letter index\'s touch areas don\'t overlap', async () => {
      const cv = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
      await sql(`update public.docs set data = jsonb_set(data, '{cover}', to_jsonb($3::text)) where circle_id = $1 and col = 'books' and id = $2`, [cid, 'bkE', cv]);
      await sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'books', 'bk9n', $2::jsonb)`, [cid, JSON.stringify({ title: 'كتاب قديم من غير حالة', author: 'حد', pages: 30, addedBy: me, addedAt: new Date().toISOString(), wirds: [] })]);
      await sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'prog', $2, $3::jsonb)`, [cid, 'bk9n~' + sara, JSON.stringify({ b: 'bk9n', u: sara, in: 1 })]);
      await q.evaluate(async () => {
        const { D, S } = window.A;
        const t = new Date().toISOString();
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, { s9h: { title: 'موسم الهجرة إلى الشمال', author: 'الطيب صالح', status: 'read', together: 'bkE', finished: '2026-01', rating: 5, at: t, updatedAt: t } }) }));
      });
      await until(p, 'her item and the cover', ({ u, cv }) => (window.A.S.books.get('bkE') || {}).cover === cv && window.A.V.shelfItems(u).some((x) => x.id === 's9h'), { u: sara, cv }, 15000);
      const shownCv = await p.evaluate((u) => window.A.V.shelfItems(u).find((x) => x.id === 's9h').cover, sara);
      assert(shownCv === cv, 'her item\'s cover: ' + String(shownCv).slice(0, 30));
      const btns = await sheetOf(p, sara, 's9h');
      assert(btns.includes('عايز أقرأه'), 'sheet: ' + btns.join('|'));
      await p.click('.sheet.sd-sheet [data-want]');
      await until(p, 'my copy', () => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).some((x) => x && x.title === 'موسم الهجرة إلى الشمال'), null, 15000);
      const mine = await p.evaluate(() => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).find((x) => x && x.title === 'موسم الهجرة إلى الشمال').cover);
      // notes63 B10-1: a data: cover (a PDF's page) is never copied into a shelf item (a row takes 32 KB); a link is
      assert(mine === '', 'my copy\'s cover: ' + String(mine).slice(0, 30));
      // a book doc with no status is a book read now (as Today and «كتبنا» take it)
      await until(q, 'the old book', () => window.A.S.books.has('bk9n') && window.A.S.prog.has('bk9n~' + window.A.S.me), null, 15000);
      const reading = await rows(q, sara, 'reading');
      assert(reading.includes('rd-bk9n'), '«بقرأه»: ' + reading);
      // the letter index: 10px between the buttons (two 5px touch areas meet, none overlap)
      await closeSheets(p);
      await p.evaluate(() => window.A.V.go('shelf', { st: 'want', sort: 'title' }));
      await T(400);
      const gaps = await p.evaluate(() => {
        const bs = [...document.querySelectorAll('.shelfpage .sh-az button')].map((b) => b.getBoundingClientRect());
        const out = [];
        for (let i = 1; i < bs.length; i++) out.push(Math.round(Math.max(bs[i].left, bs[i - 1].left) - Math.min(bs[i].right, bs[i - 1].right)));
        const pad = getComputedStyle(document.querySelector('.shelfpage .sh-az')).paddingInlineStart;
        return { min: Math.min(...out), n: bs.length, pad };
      });
      assert(gaps.n > 2 && gaps.min >= 10 && gaps.pad === '5px', 'index: ' + JSON.stringify(gaps));
      await H.shot(p, 'b9-12-letters');
      return JSON.stringify(gaps);
    });

    // ---- notes63 B10: «مكتبتي», council round 3 ----
    const book10 = (id, title, extra = {}) => sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'books', $2, $3::jsonb)`, [cid, id, JSON.stringify(Object.assign({ title, author: 'كاتب عشرة', pages: 30, status: 'reading', addedBy: me, addedAt: new Date(Date.now() - 60 * 864e5).toISOString(), wirds: [{ id: 'w1', n: 1, from: 1, to: 30, start: day(-4), due: day(2) }] }, extra))]);
    const prog10 = (bk, u, data) => sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'prog', $2, $3::jsonb)`, [cid, bk + '~' + u, JSON.stringify(Object.assign({ b: bk, u, in: 1 }, data))]);
    const item10 = (title, x) => { const t = new Date().toISOString(); return Object.assign({ title, author: 'كاتب عشرة', rating: 0, review: '', tags: [], at: t, updatedAt: t }, x); };
    const putItems = (pg, add) => pg.evaluate(async (add) => { const { D, S } = window.A; await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, add) })); }, add);
    const shelfHas = (pg, uid, ids) => until(pg, 'the items ' + ids, ({ uid, ids }) => { const s = new Set(window.A.V.shelfItems(uid).map((x) => x.id)); return ids.every((i) => s.has(i)); }, { uid, ids }, 20000);
    // the books these steps add raise a level now and then: its sheet («يلا بينا») would cover the one under test
    for (const pg of [p, q]) await pg.evaluate(() => { window.A.V.levelUp = () => {}; });
    const myCopy10 = (pg, title) => pg.evaluate((t) => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).find((x) => x && x.title === t) || null, title);
    await step('B10-1: «عايز أقرأه» on a friend\'s circle book with a PDF cover over 32 KB saves (without that cover), from her shelf and from the profile\'s taste card', async () => {
      const big = 'data:image/jpeg;base64,' + 'A'.repeat(40000);
      const fin = finOf(20);
      await book10('bk10a', 'كتاب الغلاف الكبير', { status: 'done', cover: big });
      await book10('bk10b', 'كتاب الغلاف الكبير التاني', { status: 'done', cover: big });
      await prog10('bk10a', sara, { finished: fin });
      await prog10('bk10b', sara, { finished: fin });
      await until(q, 'the B10-1 books', () => window.A.S.prog.has('bk10b~' + window.A.S.me), null, 20000);
      await putItems(q, {
        s10a: item10('كتاب الغلاف الكبير', { status: 'read', together: 'bk10a', finished: fin.slice(0, 7), rating: 5 }),
        s10b: item10('كتاب الغلاف الكبير التاني', { status: 'read', together: 'bk10b', finished: fin.slice(0, 7), rating: 5 }),
      });
      await shelfHas(p, sara, ['s10a', 's10b']);
      await until(p, 'the big covers', (u) => window.A.V.shelfItems(u).filter((x) => /^s10[ab]$/.test(x.id)).every((x) => (x.cover || '').length > 32000), sara, 15000);
      const clearToasts = () => p.evaluate(() => document.querySelectorAll('.toast').forEach((x) => x.remove()));
      await clearToasts();
      const btns = await sheetOf(p, sara, 's10a');
      assert(btns.includes('عايز أقرأه'), 'sheet: ' + btns.join('|'));
      await p.click('.sheet.sd-sheet [data-want]');
      await until(p, 'my copy from her shelf', () => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).some((x) => x && x.title === 'كتاب الغلاف الكبير' && x.status === 'want'), null, 15000);
      await closeSheets(p);
      // the profile's «من كتب … المفضلة ومش عندك» (wm-want)
      await p.evaluate((u) => window.A.V.actions['wm-want']({ dataset: { uid: u, id: 's10b' } }), sara);
      await until(p, 'my copy from the taste card', () => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).some((x) => x && x.title === 'كتاب الغلاف الكبير التاني' && x.status === 'want'), null, 15000);
      const a = await myCopy10(p, 'كتاب الغلاف الكبير');
      const b = await myCopy10(p, 'كتاب الغلاف الكبير التاني');
      assert(!a.cover && !b.cover, 'a data: cover was copied');
      const toasts = await p.evaluate(() => [...document.querySelectorAll('.toast')].map((x) => x.textContent).join(' | '));
      assert(!/أطول/.test(toasts), 'too large: ' + toasts);
      return `${a.status} • ${b.status}`;
    });
    await step('B10-2: a circle link is stored only for a finished book; an item linked to a book I left (or didn\'t finish) has its normal buttons and an open form', async () => {
      await book10('bk10c', 'كتاب سبته مع الحلقة');
      await book10('bk10d', 'كتاب بنقراه دلوقتي');
      await book10('bk10e', 'كتاب خلص من غيري', { status: 'done' });
      await prog10('bk10c', sara, { in: 0 }); // she left it
      await prog10('bk10d', sara, {});
      await prog10('bk10e', sara, {}); // the circle marked it done before she finished
      await until(q, 'the B10-2 books', () => ['bk10c', 'bk10d', 'bk10e'].every((b) => window.A.S.prog.has(b + '~' + window.A.S.me)), null, 20000);
      // as an import or a private book stored them before the fix: linked while the circle read them
      await putItems(q, {
        s10c: item10('كتاب سبته مع الحلقة', { status: 'want', together: 'bk10c' }),
        s10d: item10('كتاب بنقراه دلوقتي', { status: 'want' }),
        s10e: item10('كتاب خلص من غيري', { status: 'reading', together: 'bk10e' }),
      });
      await shelfHas(q, sara, ['s10c', 's10d', 's10e']);
      // read now: shown as the circle's, but a save (an import's fill) doesn't store the link
      const lp = await q.evaluate(() => JSON.stringify(window.A.V.shelfLinkPatch('s10d')));
      assert(lp === '{}', 'link patch while read now: ' + lp);
      await q.evaluate(() => window.A.V.saveShelfItem('s10d', { pages: 99 }));
      await until(q, 's10d saved', () => (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).s10d || {}).pages === 99, null, 15000);
      const d = await stored(q, 's10d');
      assert(!d.together && d.status === 'want', 'stored s10d: ' + JSON.stringify(d));
      const live = await sheetOf(q, sara, 's10d');
      assert(live.join('|') === 'افتح الكتاب', 'read now: ' + live.join('|'));
      // a book she left: «بدأت أقرأه», «خلّصته», «عدّل», «شيله»
      const c = await sheetOf(q, sara, 's10c');
      assert(c.includes('شيله') && c.includes('عدّل') && c.includes('خلّصته'), 'left: ' + c.join('|'));
      await H.shot(q, 'b10-2-left');
      await q.click('.sheet.sd-sheet [data-edit]');
      await q.waitForSelector('#sf-form');
      const open = await q.evaluate(() => !document.querySelector('#sf-form.sf-locked') && !!document.querySelector('#sf-form #sf-title') && !!document.querySelector('#sf-form input[name=sf-status]'));
      assert(open, 'the form is locked');
      await closeSheets(q);
      // a done book she didn't finish: her «بقرأه» item has «سبته», «خلّصته», «عدّل», «شيله»
      const e = await sheetOf(q, sara, 's10e');
      assert(e.includes('شيله') && e.includes('سبته') && e.includes('خلّصته') && !e.includes('افتح الكتاب'), 'not finished: ' + e.join('|'));
      await closeSheets(q);
      return `${c.join('|')} • ${e.join('|')}`;
    });
    await step('B10-3: a book read once and moved out of «قريته» has no ↻ badge and says «قريته مرة قبل كده»; a re-read book still says ٢×', async () => {
      await putItems(p, {
        r10a: item10('كتاب قريته مرة وسبته', { status: 'want', finished: '', reads: [{ finished: '2020-05' }] }),
        r10b: item10('كتاب قريته مرتين', { status: 'read', finished: '2021-03', reads: [{ finished: '2019-01' }] }),
      });
      await shelfHas(p, me, ['r10a', 'r10b']);
      const badge = (st, id) => p.evaluate(async ({ st, id }) => {
        const V = window.A.V;
        while (V.sheets && V.sheets.length) V.sheets[V.sheets.length - 1].close();
        V.go('shelf', { st });
        await new Promise((r) => setTimeout(r, 300));
        const b = document.querySelector(`.shelfpage .shelf-list [data-id="${id}"]`);
        if (b) b.scrollIntoView({ block: 'center' });
        return b ? ((b.querySelector('.re-n') || {}).textContent || '').trim() : null;
      }, { st, id });
      const a = await badge('want', 'r10a');
      assert(a === '', 'once, now «عايز أقرأه»: ' + a);
      await H.shot(p, 'b10-3-row');
      const b = await badge('read', 'r10b');
      assert(b === '٢×', 'twice: ' + b);
      await sheetOf(p, me, 'r10a');
      const line = await p.evaluate(() => (document.querySelector('.sheet.sd-sheet .sd-reads') || {}).textContent || '');
      assert(/قريته مرة قبل كده/.test(line) && !/مرتين/.test(line), 'the sheet: ' + line);
      await H.shot(p, 'b10-3-sheet');
      await sheetOf(p, me, 'r10b');
      const line2 = await p.evaluate(() => (document.querySelector('.sheet.sd-sheet .sd-reads') || {}).textContent || '');
      assert(/قريته مرتين/.test(line2), 'twice: ' + line2);
      await closeSheets(p);
      return `${line} • ${b}`;
    });
    await step('B10-4: a book put out of «قريته» and back by mistake gets its last read back as its date: no read added, the year\'s count unchanged', async () => {
      await putItems(p, { r10c: item10('كتاب رجعته لقريته', { status: 'read', finished: '2021-02', reads: [{ finished: '2018-01' }] }) });
      await shelfHas(p, me, ['r10c']);
      const y = String(new Date().getFullYear());
      const yearN = () => p.evaluate((y) => { const { V, S } = window.A; return V.finishList(S.me, y + '-01-01', y + '-12-31').length; }, y);
      const n0 = await yearN();
      const form = async (st) => {
        await closeSheets(p);
        await p.evaluate(() => { const V = window.A.V; V.shelfForm(V.shelfItems(window.A.S.me).find((x) => x.id === 'r10c')); });
        await p.waitForSelector(`input[name=sf-status][value=${st}]`);
        await p.click(`label.sp:has(input[value=${st}])`);
        await p.click('#sf-form > .row-btns .btn');
        await until(p, st, (st) => (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).r10c || {}).status === st, st, 15000);
      };
      await form('want');
      const a = await stored(p, 'r10c');
      assert(a.finished === '' && (a.reads || []).map((r) => r.finished).join() === '2018-01,2021-02', 'out: ' + JSON.stringify(a));
      await form('read');
      const b = await stored(p, 'r10c');
      assert(b.finished === '2021-02' && (b.reads || []).map((r) => r.finished).join() === '2018-01', 'back: ' + JSON.stringify(b));
      const n1 = await yearN();
      assert(n1 === n0, `the year's count ${n0} → ${n1}`);
      await closeSheets(p);
      return `${b.finished} (+${b.reads.map((r) => r.finished)}) • ${n0} → ${n1}`;
    });
    await step('B10-5: «قريته تاني» with a month before the circle\'s finish counts two reads, not three', async () => {
      const fin = finOf(20);
      await book10('bk10f', 'كتاب قريته تاني قبل الحلقة', { status: 'done' });
      await prog10('bk10f', sara, { finished: fin });
      await until(q, 'bk10f', () => window.A.S.prog.has('bk10f~' + window.A.S.me), null, 20000);
      await putItems(q, { s10f: item10('كتاب قريته تاني قبل الحلقة', { status: 'read', together: 'bk10f', finished: fin.slice(0, 7), rating: 4 }) });
      await shelfHas(q, sara, ['s10f']);
      const btns = await sheetOf(q, sara, 's10f');
      assert(btns.includes('قريته تاني'), 'sheet: ' + btns.join('|'));
      await q.click('.sheet.sd-sheet [data-reread]');
      await q.waitForSelector('#rr-m');
      await q.fill('#rr-m', '2025-01');
      await q.click('#rr-f .btn');
      await until(q, 'saved', () => (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).s10f || {}).finished === '2025-01', null, 15000);
      const sh = await q.evaluate(() => { const { V, S } = window.A; const x = V.shelfItems(S.me).find((y) => y.id === 's10f'); return { f: x.finished, r: (x.reads || []).map((r) => r.finished).join(), n: V.shelfFinishes(x).length }; });
      assert(sh.f === '2025-01' && sh.r === fin.slice(0, 7) && sh.n === 2, 'shown: ' + JSON.stringify(sh));
      await sheetOf(q, sara, 's10f');
      const line = await q.evaluate(() => (document.querySelector('.sheet.sd-sheet .sd-reads') || {}).textContent || '');
      assert(/قريته مرتين/.test(line), 'the sheet: ' + line);
      await closeSheets(q);
      return JSON.stringify(sh);
    });
    await step('B10-6: a hidden old copy lends its later date, tags, «رفوفي», pages, stars and words to the linked item; the form saves them, and a tag taken off stays off', async () => {
      const fin = finOf(40);
      const now = new Date().toISOString().slice(0, 7);
      await book10('bk10g', 'كتاب ليه نسخة قديمة', { status: 'done' });
      await prog10('bk10g', sara, { finished: fin });
      await until(q, 'bk10g', () => window.A.S.prog.has('bk10g~' + window.A.S.me), null, 20000);
      await putItems(q, {
        s10g: item10('كتاب ليه نسخة قديمة', { status: 'read', together: 'bk10g', finished: fin.slice(0, 7) }),
        s10g2: item10('كتاب ليه نسخة قديمة', { status: 'read', finished: now, reads: [{ finished: '2016' }], tags: ['history'], lists: ['رف النسخة'], pages: 320, rating: 4, review: 'رأي النسخة القديمة' }),
      });
      await shelfHas(q, sara, ['s10g']);
      const shownG = () => q.evaluate(() => { const { V, S } = window.A; const its = V.shelfItems(S.me).filter((x) => x.title === 'كتاب ليه نسخة قديمة'); const x = its[0] || {}; return { ids: its.map((y) => y.id).join(), f: x.finished, r: (x.reads || []).map((r) => r.finished).join(), tags: (x.tags || []).join(), lists: (x.lists || []).join(), pages: x.pages, rating: x.rating, review: x.review || '', shelves: V.shelfLists(S.me).map((l) => l[0]).join() }; });
      const a = await shownG();
      assert(a.ids === 's10g' && a.f === now && a.r === fin.slice(0, 7) + ',2016', 'dates: ' + JSON.stringify(a));
      assert(a.tags === 'history' && a.lists === 'رف النسخة' && +a.pages === 320 && a.rating === 4 && a.review === 'رأي النسخة القديمة' && a.shelves.includes('رف النسخة'), 'details: ' + JSON.stringify(a));
      // the locked form shows them and saves them (a tag taken off)
      const btns = await sheetOf(q, sara, 's10g');
      assert(btns.includes('عدّل'), 'sheet: ' + btns.join('|'));
      await q.click('.sheet.sd-sheet [data-edit]');
      await q.waitForSelector('#sf-form.sf-locked');
      await q.click('#sf-tags [data-tag="history"]');
      await q.click('#sf-form > .row-btns .btn');
      await until(q, 'saved', () => (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).s10g || {}).pages === 320, null, 15000);
      const st = await stored(q, 's10g');
      assert(st.finished === now && (st.reads || []).map((r) => r.finished).join() === fin.slice(0, 7) + ',2016' && (st.lists || []).join() === 'رف النسخة' && st.rating === 4 && st.review === 'رأي النسخة القديمة' && !(st.tags || []).length, 'stored: ' + JSON.stringify(st));
      const cp = await stored(q, 's10g2');
      assert(cp && cp.finished === now && !(cp.tags || []).length && !(cp.lists || []).length && !cp.rating && !cp.review, 'the copy: ' + JSON.stringify(cp));
      const b = await shownG();
      assert(b.tags === '' && b.lists === 'رف النسخة' && b.f === now, 'after: ' + JSON.stringify(b));
      const left = await q.evaluate(() => JSON.stringify(window.A.V.shelfLinkPatch('s10g')));
      assert(left === '{}', 'left to save: ' + left);
      await closeSheets(q);
      return `${b.f} (+${b.r}) • ${b.lists} • ${b.pages}`;
    });
    await step('B10-7: finishing a private book I have as «قريته ٢٠١٩» keeps 2019 as an earlier read', async () => {
      await p.evaluate(async () => {
        const { D, U, S } = window.A;
        const t = new Date().toISOString();
        await D.set(`data/users/${S.me}/my/books/my-b10`, { title: 'كتاب خاص ١٠', author: 'كاتب خاص', pages: 40, addedAt: U.nowIso(), status: 'reading' });
        await D.set(`data/users/${S.me}/my/prog/my-b10`, { b: 'my-b10', u: S.me, finished: t, last: 40 });
        await D.mutate(`shelf/${S.me}`, () => ({ items: Object.assign({}, (S.shelf.get(S.me) || {}).items, { pb10: { title: 'كتاب خاص ١٠', author: 'كاتب خاص', status: 'read', finished: '2019-03', at: t, updatedAt: t } }) }));
      });
      await until(p, 'the private book', () => window.A.S.myBooks.has('my-b10') && !!(window.A.S.myProg.get('my-b10') || {}).finished && window.A.V.shelfItems(window.A.S.me).some((x) => x.id === 'pb10'), null, 15000);
      await closeSheets(p);
      await p.evaluate(() => window.A.V.shelvePrivate('my-b10'));
      await p.waitForSelector('.sheet [data-save]');
      await p.click('.sheet [data-save]');
      await until(p, 'finished again', () => (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).pb10 || {}).finished !== '2019-03', null, 15000);
      const st = await stored(p, 'pb10');
      const fin = await p.evaluate(() => window.A.U.isoKey(window.A.S.myProg.get('my-b10').finished).slice(0, 7));
      assert(st.status === 'read' && st.finished === fin && (st.reads || []).map((r) => r.finished).join() === '2019-03', 'stored: ' + JSON.stringify(st));
      await closeSheets(p);
      return `${st.finished} (+2019-03)`;
    });
    await step('B10-8: a failed rename of a shelf keeps the prompt open with the name typed; it closes once saved', async () => {
      await putItems(p, { l10: item10('كتاب على رف', { status: 'read', finished: '2022-02', lists: ['رف عشرة'] }) });
      await until(p, 'the shelf', () => window.A.V.shelfLists(window.A.S.me).some((l) => l[0] === 'رف عشرة'), null, 15000);
      await closeSheets(p);
      await p.evaluate(() => window.A.V.manageLists());
      await p.waitForSelector('.lists-edit [data-ren="رف عشرة"]');
      await p.click('.lists-edit [data-ren="رف عشرة"]');
      await p.waitForSelector('#ask-v');
      await p.fill('#ask-v', 'رف عشرة الجديد');
      const block = (r) => {
        let x = null;
        try {
          x = JSON.parse(r.request().postData() || 'null');
        } catch (e) {}
        return x && x.method && x.method !== 'select' ? r.abort() : r.continue();
      };
      await p.evaluate(() => document.querySelectorAll('.toast').forEach((x) => x.remove()));
      await p.route('**/rest/v1/__query', block);
      try {
        await p.click('#ask-f .btn');
        await until(p, 'the failure toast', () => [...document.querySelectorAll('.toast')].some((x) => /ماتحفظش/.test(x.textContent)), null, 10000);
        await T(300);
        const v = await p.evaluate(() => (document.querySelector('#ask-v') || {}).value);
        assert(v === 'رف عشرة الجديد', 'the prompt after a failed save: ' + v);
        await H.shot(p, 'b10-8-failed');
      } finally {
        await p.unroute('**/rest/v1/__query', block);
      }
      await p.click('#ask-f .btn');
      await until(p, 'renamed and closed', () => !document.querySelector('#ask-f') && !document.querySelector('.lists-edit') && window.A.V.shelfLists(window.A.S.me).some((l) => l[0] === 'رف عشرة الجديد'), null, 15000);
      return 'ok';
    });
    await step('B10-9: «ضيف كذا كتاب» takes a pasted dashed or bulleted list (the bullet comes off) and says how many lines are left out', async () => {
      const count = () => p.evaluate(() => Object.keys((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).length);
      const n0 = await count();
      await closeSheets(p);
      await p.evaluate(() => window.A.V.bulkShelf());
      await p.waitForSelector('#bulk-text');
      await p.selectOption('#bulk-status', 'want');
      await p.fill('#bulk-text', '- ثلاثية مستعملة - كاتب أول\n• كتاب بنقطة\n* كتاب بنجمة – كاتب تاني\n– كتاب بشرطة\n— مؤلف لوحده');
      await T(200);
      const ui = await p.evaluate(() => { const s = document.querySelector('#bulk-skip'); return { skip: s && !s.hidden ? s.textContent : '', n: document.querySelector('#bulk-count').textContent }; });
      assert(/١/.test(ui.skip) && /مش هتتضاف/.test(ui.skip) && /٤ كتب/.test(ui.n), 'the lines: ' + JSON.stringify(ui));
      await H.shot(p, 'b10-9-bulk');
      await p.click('[data-bulk]');
      await until(p, 'saved', () => !document.querySelector('#bulk-text'), null, 15000);
      await until(p, 'the count', (n) => Object.keys((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).length >= n, n0 + 4, 15000);
      const added = await p.evaluate(() => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).filter((x) => x && /^(ثلاثية مستعملة|كتاب بنقطة|كتاب بنجمة|كتاب بشرطة|مؤلف لوحده)$/.test(x.title)).map((x) => x.title + '/' + (x.author || '')).sort());
      assert(added.join() === ['ثلاثية مستعملة/كاتب أول', 'كتاب بشرطة/', 'كتاب بنجمة/كاتب تاني', 'كتاب بنقطة/'].sort().join() && (await count()) === n0 + 4, 'added: ' + added.join());
      return `${ui.skip} • ${added.join(', ')}`;
    });
    await step('B11-1: a «عايز أقرأه» item holding this month as a past read (moved out of «قريته») is «قريته» once I finish with the circle that month, counted once', async () => {
      const fin = finOf(0);
      await book10('bk11a', 'كتاب رجع لعايز', { status: 'done' });
      await prog10('bk11a', sara, { finished: fin });
      await until(q, 'bk11a', () => window.A.S.prog.has('bk11a~' + window.A.S.me), null, 20000);
      const m = await q.evaluate((f) => window.A.U.isoKey(f).slice(0, 7), fin);
      await putItems(q, { s11a: item10('كتاب رجع لعايز', { status: 'want', finished: '', reads: [{ finished: m }] }) });
      await shelfHas(q, sara, ['s11a']);
      const x = await q.evaluate(() => { const { V, S } = window.A; const x = V.shelfItems(S.me).find((y) => y.id === 's11a'); return { st: x.status, f: x.finished, r: (x.reads || []).length, n: V.shelfFinishes(x).length }; });
      assert(x.st === 'read' && x.f === m && x.r === 0 && x.n === 1, 'shown: ' + JSON.stringify(x));
      return JSON.stringify(x);
    });
    await step('B11-2: saving the linked item empties on the hidden copy only what it lent: its own stars and words stay when the linked item has its own', async () => {
      const fin = finOf(30);
      await book10('bk11b', 'كتاب ليه رأيين', { status: 'done' });
      await prog10('bk11b', sara, { finished: fin });
      await until(q, 'bk11b', () => window.A.S.prog.has('bk11b~' + window.A.S.me), null, 20000);
      await putItems(q, {
        s11b: item10('كتاب ليه رأيين', { status: 'read', together: 'bk11b', finished: fin.slice(0, 7), rating: 5, review: 'رأيي مع الحلقة' }),
        s11b2: item10('كتاب ليه رأيين', { status: 'read', finished: '2017-04', tags: ['novel'], pages: 210, rating: 3, review: 'رأي قديم طويل من جودريدز' }),
      });
      await shelfHas(q, sara, ['s11b']);
      await q.evaluate(() => { const { V, S } = window.A; const x = V.shelfItems(S.me).find((y) => y.id === 's11b'); return V.saveShelfItem('s11b', { rating: x.rating, review: x.review, tags: x.tags, pages: x.pages }); });
      await until(q, 'saved', () => (((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).s11b || {}).pages === 210, null, 15000);
      const cp = await stored(q, 's11b2');
      assert(cp && cp.rating === 3 && cp.review === 'رأي قديم طويل من جودريدز' && !(cp.tags || []).length && !cp.pages, 'the copy: ' + JSON.stringify(cp));
      const st = await stored(q, 's11b');
      assert(st.rating === 5 && st.review === 'رأيي مع الحلقة' && (st.tags || []).join() === 'novel', 'the item: ' + JSON.stringify(st));
      return `copy ★${cp.rating}`;
    });
    await step('B11-3/4: a «قريته» item linked to a book I don\'t read is mine: «شيله» is there and takes its hidden old copy with it', async () => {
      await book10('bk11c', 'كتاب سبته وعندي نسختين');
      await until(q, 'bk11c', () => window.A.S.books.has('bk11c'), null, 20000);
      await putItems(q, {
        s11c: item10('كتاب سبته وعندي نسختين', { status: 'read', together: 'bk11c', finished: '2023-05' }),
        s11c2: item10('كتاب سبته وعندي نسختين', { status: 'read', finished: '2019-02' }),
      });
      await shelfHas(q, sara, ['s11c']);
      const btns = await sheetOf(q, sara, 's11c');
      assert(btns.includes('شيله'), 'sheet: ' + btns.join('|'));
      await q.click('.sheet.sd-sheet [data-del]');
      await q.waitForSelector('.sheet [data-yes]');
      await q.click('.sheet [data-yes]');
      await until(q, 'both gone', () => { const it = (window.A.S.shelf.get(window.A.S.me) || {}).items || {}; return !it.s11c && !it.s11c2; }, null, 15000);
      const left = await q.evaluate(() => window.A.V.shelfItems(window.A.S.me).filter((x) => x.title === 'كتاب سبته وعندي نسختين').length);
      assert(left === 0, 'left on the shelf: ' + left);
      await closeSheets(q);
      return btns.join('|');
    });
    await step('B11-6: a pasted line starting with a direction mark loses the mark and its bullet', async () => {
      await closeSheets(p);
      await p.evaluate(() => window.A.V.bulkShelf());
      await p.waitForSelector('#bulk-text');
      await p.selectOption('#bulk-status', 'want');
      await p.fill('#bulk-text', '‏- كتاب بعلامة اتجاه');
      await T(200);
      await p.click('[data-bulk]');
      await until(p, 'saved', () => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).some((x) => x && x.title === 'كتاب بعلامة اتجاه'), null, 15000);
      return 'ok';
    });
  } finally {
    console.log('\n==== console / page errors ====');
    for (const pg of pages) for (const e of pg.__errors || []) console.log('  ' + e);
    const bad = results.filter((r) => r === 'FAIL').length;
    console.log(`==== ${results.length - bad} passed, ${bad} failed`);
    await browser.close();
    await env.stop();
    process.exit(bad ? 1 : 0);
  }
})();
