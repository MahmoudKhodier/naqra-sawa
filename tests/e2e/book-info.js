#!/usr/bin/env node
/*
 * «عن الكتاب» (notes64 B, site/js/bookinfo.js): what the internet says about a book, kept on the book doc as `info`.
 * Google Books, Open Library and Arabic Wikipedia are stubbed in the page (Playwright routes; every other outside host
 * stays a 404, as in every suite). A (the owner) and B (a plain member) in one circle.
 *   - adding a book from a search result saves `info` (plain text, HTML gone, ≤2 categories, https link) and leaves
 *     the title, author and pages as the form had them
 *   - the ⓘ beside ✏️ opens «عن الكتاب»: the description, the facts, the source; A gets the tools, B only reads
 *   - an older book: no ⓘ for B; for A «جيب المعلومات» lists matches (Google, Open Library, Wikipedia), saves
 *     nothing until one is picked, and the Open Library pick brings its work's description and «أول طبعة»
 *   - «اكتب نبذة», «شيل المعلومات», offline keeps what is saved
 *   - a private book: «عن الكتاب» in its ⋯, saved on the private doc
 *   - the text export, the backup and the PDF report carry it
 *
 *   node tests/e2e/book-info.js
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
const ctx = {};
async function step(name, fn, needs = []) {
  const missing = needs.filter((k) => ctx[k] === undefined);
  if (missing.length) {
    results.push('SKIP');
    return console.log(`SKIP  ${name}  (needs ${missing.join(', ')})`);
  }
  const t0 = Date.now();
  try {
    const d = await fn();
    results.push('PASS');
    console.log(`PASS  ${name}  (${Date.now() - t0} ms)${d ? '  — ' + d : ''}`);
  } catch (e) {
    results.push('FAIL');
    console.log(`FAIL  ${name}  (${Date.now() - t0} ms)\n      ${String((e && e.message) || e).split('\n').slice(0, 6).join('\n      ')}`);
  }
}
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
async function until(p, what, fn, arg, timeout = 15000) {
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
  }).then(() => T(300));
const noRecap = (p) =>
  p.evaluate(() => {
    const { U, S } = window.A;
    const ws = U.weekStart();
    U.store.set('circleRecap:' + S.me, U.parseD(U.today()).getDay() === 5 ? ws : U.addDays(ws, -7));
    if (window.A.Goals) window.A.Goals.off = true;
  });

/* The three hosts, answered in the page. `calls` records each request's URL. */
const calls = [];
const json = (route, body) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(body) });
async function stubHosts(context) {
  await context.route('https://www.googleapis.com/books/v1/**', (route) => {
    const u = new URL(route.request().url());
    calls.push(u.href);
    const q = u.searchParams.get('q') || '';
    if (/النيل/.test(q))
      return json(route, {
        items: [
          {
            id: 'nile1',
            volumeInfo: {
              title: 'رواية النيل',
              authors: ['سارة الكاتبة'],
              publisher: 'دار الشروق',
              publishedDate: '1988-05-01',
              pageCount: 220,
              language: 'ar',
              categories: ['Fiction', 'Arabic literature', 'Extra'],
              infoLink: 'http://books.google.com/books?id=nile1',
              industryIdentifiers: [{ type: 'ISBN_13', identifier: '9789770000001' }],
              description: '<p>رواية <b>جميلة</b> عن النيل.</p><script>alert(1)</script><p>الجزء التاني &amp; الأخير.</p>',
            },
          },
        ],
      });
    if (/قديم/.test(q)) return json(route, { items: [{ id: 'old2', volumeInfo: { title: 'كتاب قديم جدا', authors: ['مؤلف آخر'], publishedDate: '2001', language: 'ar' } }] });
    return json(route, { items: [] });
  });
  await context.route('https://openlibrary.org/**', (route) => {
    const u = new URL(route.request().url());
    calls.push(u.href);
    if (u.pathname === '/search.json') {
      const q = u.searchParams.get('q') || '';
      if (/قديم/.test(q)) return json(route, { docs: [{ key: '/works/OL77W', title: 'كتاب قديم', author_name: ['مؤلف الكتاب'], first_publish_year: 1950, language: ['ara'], publisher: ['مكتبة مصر'] }] });
      return json(route, { docs: [] });
    }
    if (u.pathname === '/works/OL77W.json') return json(route, { key: '/works/OL77W', description: { type: '/type/text', value: 'وصف الكتاب القديم من أوبن لايبراري.' } });
    return route.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' });
  });
  await context.route('https://ar.wikipedia.org/**', (route) => {
    const u = new URL(route.request().url());
    calls.push(u.href);
    if (u.pathname === '/w/api.php') {
      if (u.searchParams.get('origin') !== '*') return route.fulfill({ status: 400, body: '' });
      return json(route, { query: { search: /قديم/.test(u.searchParams.get('srsearch') || '') ? [{ title: 'كتاب قديم (رواية)' }] : [] } });
    }
    if (u.pathname.startsWith('/api/rest_v1/page/summary/'))
      return json(route, { type: 'standard', title: 'كتاب قديم (رواية)', extract: 'رواية من ويكيبيديا.', content_urls: { desktop: { page: 'https://ar.wikipedia.org/wiki/x' } } });
    return route.fulfill({ status: 404, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' });
  });
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const sql = (q, params) => env.fake.sql(q, params);
  const vp = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const infoOf = async (id) => ((await sql(`select data -> 'info' as i from public.docs where circle_id = $1 and id = $2`, [ctx.circle, id]))[0] || {}).i;
  let a, b;
  const openBook = async (p, id) => {
    await closeSheets(p);
    await p.evaluate((x) => window.A.V.go('book-' + x), id);
    await p.waitForSelector('#screen .bookpage .bp-trow', { timeout: 10000 });
    await T(200);
  };
  const openInfo = async (p, id) => {
    await openBook(p, id);
    await p.click('.bp-trow .bp-about');
    await p.waitForSelector('.sheet.bi-sheet .bi-view', { timeout: 5000 });
    await T(300);
  };
  try {
    await step('Setup: A makes a circle, B joins with the invite link; the three hosts are stubbed', async () => {
      const A = await H.newUser(browser, env, 'binfo-a@test.local', vp);
      a = A.page;
      await stubHosts(A.context);
      await a.fill('#cn-name', 'حلقة المعلومات');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'أمل');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      ctx.circle = await a.evaluate(() => window.A.P.circle().id);
      ctx.A = await a.evaluate(() => window.A.S.me);
      const code = (await sql('select invite_code from public.circles where id = $1', [ctx.circle]))[0].invite_code;
      const B = await H.newUser(browser, env, 'binfo-b@test.local', Object.assign({ url: env.siteUrl + '#join-' + code }, vp));
      b = B.page;
      await stubHosts(B.context);
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'باسم');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      ctx.B = await b.evaluate(() => window.A.S.me);
      await until(a, 'A sees B', () => window.A.S.members.size === 2);
      for (const p of [a, b]) await noRecap(p);
      // an older book, added before this feature: no info
      await sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'books', 'bkOld', $2::jsonb)`, [ctx.circle, JSON.stringify({ title: 'كتاب قديم', author: 'مؤلف الكتاب', pages: 30, status: 'reading', addedBy: ctx.A, addedAt: new Date().toISOString(), wirds: [] })]);
      await until(a, 'the older book (A)', () => window.A.S.books.has('bkOld'));
      await until(b, 'the older book (B)', () => window.A.S.books.has('bkOld'));
      return 'circle ' + ctx.circle.slice(0, 8);
    });

    await step('Adding a book from a search result saves «عن الكتاب» (plain text, 2 categories, https), title/author/pages as in the form', async () => {
      await closeSheets(a);
      await a.evaluate(() => window.A.V.addBook());
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.fill('#ab-bs-q', 'رواية النيل');
      await a.press('#ab-bs-q', 'Enter');
      await a.waitForSelector('#ab-bs .bs-it', { timeout: 10000 });
      await a.click('#ab-bs .bs-it');
      assert((await a.inputValue('#ab-title')) === 'رواية النيل', 'title not filled');
      await a.fill('#ab-author', 'سارة الكاتبة (تحرير)'); // edited after the pick: the form wins
      await a.$eval('#ab-upload', (e) => (e.checked = false)); // no upload needed here
      await a.click('.ab-when label:nth-child(2)'); // «بعدين»: no plan wizard after it
      await a.click('#ab-form button.btn.big');
      await until(a, 'the new book', () => [...window.A.S.books.values()].some((x) => x.title === 'رواية النيل'), null, 30000);
      await closeSheets(a);
      const bk = await a.evaluate(() => [...window.A.S.books.values()].find((x) => x.title === 'رواية النيل'));
      ctx.bk = bk.id;
      const i = await infoOf(bk.id);
      assert(i && i.src === 'google', 'info: ' + JSON.stringify(i));
      assert(i.desc === 'رواية جميلة عن النيل.\nالجزء التاني & الأخير.', 'desc not plain text: ' + JSON.stringify(i.desc));
      assert(i.year === '1988' && i.publisher === 'دار الشروق' && i.isbn === '9789770000001' && i.lang === 'ar', 'facts: ' + JSON.stringify(i));
      assert(JSON.stringify(i.cats) === '["Fiction","Arabic literature"]', 'cats: ' + JSON.stringify(i.cats));
      assert(i.url === 'https://books.google.com/books?id=nile1', 'url: ' + i.url);
      assert(bk.author === 'سارة الكاتبة (تحرير)' && bk.pages === 40, 'title/author/pages changed: ' + JSON.stringify({ a: bk.author, p: bk.pages }));
      assert(JSON.stringify(i).length < 3000, 'too big: ' + JSON.stringify(i).length);
      return `${JSON.stringify(i).length} bytes`;
    });

    await step('notes64 fix1: a pick whose title is then retyped to another book saves no «عن الكتاب» (nor an unrelated author)', async () => {
      for (const [title, author] of [['كتاب تاني خالص', ''], ['رواية النيل', 'كاتب تاني خالص']]) {
        await closeSheets(a);
        await a.evaluate(() => window.A.V.addBook());
        await a.setInputFiles('#ab-file', PDF);
        await a.waitForSelector('#ab-form', { timeout: 30000 });
        await a.fill('#ab-bs-q', 'رواية النيل');
        await a.press('#ab-bs-q', 'Enter');
        await a.waitForSelector('#ab-bs .bs-it', { timeout: 10000 });
        await a.click('#ab-bs .bs-it');
        await a.fill('#ab-title', title);
        if (author) await a.fill('#ab-author', author);
        await a.$eval('#ab-upload', (e) => (e.checked = false));
        await a.click('.ab-when label:nth-child(2)');
        const before = await a.evaluate(() => window.A.S.books.size);
        await a.click('#ab-form button.btn.big');
        await until(a, 'the retyped book', (n) => window.A.S.books.size > n, before, 30000);
        const id = await a.evaluate(([t, au]) => [...window.A.S.books.values()].filter((x) => x.title === t && (!au || x.author === au)).sort((x, y) => String(y.addedAt).localeCompare(String(x.addedAt)))[0].id, [title, author]);
        const i = await infoOf(id);
        assert(!i, `«${title}» / «${author}» carried info: ` + JSON.stringify(i));
        await sql(`update public.docs set deleted = true where circle_id = $1 and col = 'books' and id = $2`, [ctx.circle, id]); // out of the later steps' way
      }
      await closeSheets(a);
    });

    await step('ⓘ beside ✏️ opens «عن الكتاب»: the description folded, the facts, the source; A has the tools', async () => {
      await openBook(a, ctx.bk);
      const btn = await a.$eval('.bp-trow .bp-about', (e) => {
        const r = e.getBoundingClientRect();
        const ed = e.parentNode.querySelector('.bp-edit').getBoundingClientRect();
        return { w: r.width, h: r.height, has: e.classList.contains('has'), label: e.getAttribute('aria-label'), dy: Math.abs(r.top - ed.top) };
      });
      assert(btn.has && btn.label === 'عن الكتاب' && btn.dy < 4, 'button: ' + JSON.stringify(btn));
      await H.shot(a, 'binfo-01-book-page');
      await a.click('.bp-trow .bp-about');
      await a.waitForSelector('.sheet.bi-sheet .bi-view');
      await T(300);
      const s = await a.evaluate(() => {
        const el = document.querySelector('.sheet.bi-sheet');
        return {
          desc: el.querySelector('.bi-desc').textContent,
          tags: el.querySelectorAll('.bi-desc *').length,
          facts: [...el.querySelectorAll('.bi-facts li')].map((x) => x.className),
          src: el.querySelector('.bi-src') && [el.querySelector('.bi-src').getAttribute('href'), el.querySelector('.bi-src').target, el.querySelector('.bi-src').rel],
          tools: ['.bi-find', '.bi-write', '.bi-clear'].map((q) => !!el.querySelector(q)),
          copy: !!el.querySelector('.bi-f-isbn .bi-copy'),
        };
      });
      assert(/جميلة/.test(s.desc) && !s.tags, 'desc: ' + JSON.stringify(s));
      assert(JSON.stringify(s.facts) === '["bi-f-year","bi-f-pub","bi-f-cats","bi-f-isbn"]', 'facts: ' + s.facts);
      assert(s.src && s.src[0] === 'https://books.google.com/books?id=nile1' && s.src[1] === '_blank' && /noopener/.test(s.src[2]), 'src: ' + s.src);
      assert(s.tools.every(Boolean) && s.copy, 'tools: ' + JSON.stringify(s));
      await H.shot(a, 'binfo-02-sheet-owner');
      return 'year, publisher, categories, ISBN + source';
    }, ['bk']);

    await step('B (a plain member) sees the sheet without the edit buttons; no ⓘ on the older book', async () => {
      await until(b, 'the new book on B', (id) => window.A.S.books.has(id) && !!window.A.S.books.get(id).info, ctx.bk);
      await openInfo(b, ctx.bk);
      const s = await b.evaluate(() => {
        const el = document.querySelector('.sheet.bi-sheet');
        return { desc: !!el.querySelector('.bi-desc'), tools: ['.bi-find', '.bi-write', '.bi-clear', '.bi-tools'].filter((q) => el.querySelector(q)) };
      });
      assert(s.desc && !s.tools.length, 'B: ' + JSON.stringify(s));
      await H.shot(b, 'binfo-03-sheet-member');
      await openBook(b, 'bkOld');
      assert(!(await b.$('.bp-trow .bp-about')), 'B sees ⓘ on a book with no info');
      return 'read only';
    }, ['bk']);

    await step('«جيب المعلومات» on the older book lists matches, saves nothing until a pick; the Open Library pick brings its description', async () => {
      await openInfo(a, 'bkOld');
      assert(await a.$('.bi-sheet .bi-none'), 'no «لسه مفيش معلومات»');
      assert(!(await a.$('.bp-trow .bp-about.has')), 'the empty ⓘ looks filled');
      await H.shot(a, 'binfo-04-empty-owner');
      calls.length = 0;
      await a.click('.bi-sheet .row-btns .bi-find');
      await a.waitForSelector('.bi-sheet .bi-list .bi-m', { timeout: 10000 });
      const rows = await a.$$eval('.bi-sheet .bi-m', (xs) => xs.map((x) => x.querySelector('.bi-m-src').textContent + '|' + x.querySelector('b').textContent + '|' + ((x.querySelector('.bi-m-b > small:not(.bi-m-src)') || {}).textContent || '')));
      assert(rows.length >= 3 && rows.length <= 5, 'rows: ' + rows.join(' / '));
      assert(rows.some((r) => /^Open Library\|كتاب قديم\|.*أول طبعة/.test(r)) && rows.some((r) => /^ويكيبيديا/.test(r)) && rows.some((r) => /^Google Books/.test(r)), 'rows: ' + rows.join(' / '));
      assert(calls.some((u) => /ar\.wikipedia\.org\/w\/api\.php/.test(u) && /origin=\*/.test(decodeURIComponent(u))), 'no wikipedia search: ' + calls.join(' '));
      assert(!(await infoOf('bkOld')), 'saved before a pick');
      await H.shot(a, 'binfo-05-matches');
      const i = rows.findIndex((r) => r.startsWith('Open Library'));
      await a.click(`.bi-sheet .bi-use[data-i="${i}"]`);
      await a.waitForSelector('.bi-sheet .bi-view .bi-desc', { timeout: 10000 });
      const inf = await infoOf('bkOld');
      assert(inf && inf.src === 'openlibrary' && inf.desc === 'وصف الكتاب القديم من أوبن لايبراري.' && inf.first === '1950' && !inf.year && inf.url === 'https://openlibrary.org/works/OL77W', 'saved: ' + JSON.stringify(inf));
      const f = await a.textContent('.bi-sheet .bi-facts');
      assert(/أول طبعة/.test(f) && !/السنة/.test(f), 'facts: ' + f);
      const old = await sql(`select data ->> 'title' as t, data ->> 'author' as au, data -> 'pages' as p from public.docs where circle_id = $1 and id = 'bkOld'`, [ctx.circle]);
      assert(old[0].t === 'كتاب قديم' && old[0].au === 'مؤلف الكتاب' && +old[0].p === 30, 'the book changed: ' + JSON.stringify(old));
      return rows.length + ' matches; picked Open Library';
    });

    await step('«اكتب نبذة»: my words replace the description, the facts stay', async () => {
      await a.click('.bi-sheet .bi-write');
      await a.waitForSelector('.bi-sheet #bi-d');
      const long = ['نبذة كتبتها بإيدي <b>مش</b> HTML'].concat(Array.from({ length: 9 }, (_, k) => `سطر رقم ${k + 2} في النبذة الطويلة دي`)).join('\n');
      await a.fill('.bi-sheet #bi-d', long);
      await a.click('.bi-sheet .bi-savew');
      await a.waitForSelector('.bi-sheet .bi-view .bi-desc');
      const inf = await infoOf('bkOld');
      assert(inf.src === 'hand' && inf.first === '1950' && /بإيدي/.test(inf.desc), 'saved: ' + JSON.stringify(inf));
      const shown = await a.$eval('.bi-sheet .bi-desc', (e) => ({ t: e.textContent, n: e.children.length }));
      assert(!shown.n, 'markup drawn: ' + JSON.stringify(shown));
      // ten lines: folded at six, «اقرا أكتر» opens the rest
      await T(200);
      const fold = await a.$eval('.bi-sheet .bi-desc-w', (w) => ({ more: !w.querySelector('.bi-more').hidden, h: w.querySelector('.bi-desc').clientHeight, full: w.querySelector('.bi-desc').scrollHeight }));
      assert(fold.more && fold.full > fold.h + 20, 'not folded: ' + JSON.stringify(fold));
      await H.shot(a, 'binfo-06-folded');
      await a.click('.bi-sheet .bi-more');
      const open = await a.$eval('.bi-sheet .bi-desc-w', (w) => ({ open: w.classList.contains('open'), more: !w.querySelector('.bi-more').hidden, h: w.querySelector('.bi-desc').clientHeight }));
      assert(open.open && !open.more && open.h > fold.h + 20, 'not opened: ' + JSON.stringify(open));
      return 'src hand; folded ' + fold.h + 'px → ' + open.h + 'px';
    });

    await step('notes64 fix4: a pick with nothing in it, or whose description fetch failed, keeps the saved info and says so', async () => {
      const before = JSON.stringify(await infoOf('bkOld'));
      assert(JSON.parse(before).src === 'hand', 'not the hand-written info: ' + before);
      // Google answers a title-only book; Open Library's work description fails
      const bare = (route) => json(route, { items: [{ id: 'bare', volumeInfo: { title: 'كتاب قديم فاضي' } }] });
      const fail = (route) => route.fulfill({ status: 500, headers: { 'Access-Control-Allow-Origin': '*' }, body: '' });
      await a.context().route('https://www.googleapis.com/books/v1/**', bare);
      await a.context().route('https://openlibrary.org/works/**', fail);
      const toast = () => a.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | '));
      try {
        await a.click('.bi-sheet .bi-find');
        await a.waitForSelector('.bi-sheet .bi-list .bi-m', { timeout: 10000 });
        const rows = await a.$$eval('.bi-sheet .bi-m', (xs) => xs.map((x) => x.querySelector('.bi-m-src').textContent + '|' + x.querySelector('b').textContent));
        const ol = rows.findIndex((r) => r.startsWith('Open Library'));
        const g = rows.findIndex((r) => r === 'Google Books|كتاب قديم فاضي');
        assert(ol >= 0 && g >= 0, 'rows: ' + rows.join(' / '));
        await a.click(`.bi-sheet .bi-use[data-i="${ol}"]`);
        await until(a, 'the failed-description toast', () => /سيبت القديمة/.test([...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join()));
        assert(/النبذة/.test(await toast()), 'toast: ' + (await toast()));
        await a.waitForSelector(`.bi-sheet .bi-use[data-i="${g}"]:not([disabled])`);
        await a.evaluate(() => document.getElementById('toasts').replaceChildren());
        await a.click(`.bi-sheet .bi-use[data-i="${g}"]`);
        await until(a, 'the empty-pick toast', () => /مفيش معلومات فيها، سيبت القديمة/.test([...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join()));
        await T(500);
        assert(JSON.stringify(await infoOf('bkOld')) === before, 'the saved info changed: ' + JSON.stringify(await infoOf('bkOld')));
        assert(await a.$('.bi-sheet .bi-list'), 'the list closed');
        await a.click('.bi-sheet .bi-back');
        await a.waitForSelector('.bi-sheet .bi-view .bi-desc');
        return 'kept twice';
      } finally {
        await a.context().unroute('https://www.googleapis.com/books/v1/**', bare);
        await a.context().unroute('https://openlibrary.org/works/**', fail);
      }
    });

    await step('notes64 r5: a pick with facts but no description keeps the description written by hand, takes the facts', async () => {
      const before = await infoOf('bkOld');
      assert(before && before.desc, 'no description saved: ' + JSON.stringify(before));
      const facts = (route) => json(route, { items: [{ id: 'facts', volumeInfo: { title: 'كتاب قديم بس سنة', publisher: 'دار التجربة', publishedDate: '1999' } }] });
      await a.context().route('https://www.googleapis.com/books/v1/**', facts);
      try {
        await a.click('.bi-sheet .bi-find');
        await a.waitForSelector('.bi-sheet .bi-list .bi-m', { timeout: 10000 });
        const rows = await a.$$eval('.bi-sheet .bi-m', (xs) => xs.map((x) => x.querySelector('.bi-m-src').textContent + '|' + x.querySelector('b').textContent));
        const g = rows.findIndex((r) => r === 'Google Books|كتاب قديم بس سنة');
        assert(g >= 0, 'rows: ' + rows.join(' / '));
        await a.click(`.bi-sheet .bi-use[data-i="${g}"]`);
        let now = null;
        for (let k = 0; k < 50; k++) {
          now = await infoOf('bkOld');
          if (now && now.publisher === 'دار التجربة') break;
          await T(100);
        }
        assert(now && now.publisher === 'دار التجربة' && now.year === '1999', 'the facts were not taken: ' + JSON.stringify(now));
        assert(now.desc === before.desc, 'the description was lost: ' + JSON.stringify(now));
        await a.waitForSelector('.bi-sheet .bi-view .bi-desc');
        return 'kept';
      } finally {
        await a.context().unroute('https://www.googleapis.com/books/v1/**', facts);
      }
    });

    await step('«شيل المعلومات» clears it (A), offline «دوّر تاني» says so and keeps what is saved', async () => {
      await a.click('.bi-sheet .bi-clear');
      await a.click('.sheet [data-yes]');
      await until(a, 'cleared', () => !window.A.S.books.get('bkOld').info);
      // the phone's copy changes at once; the server's a moment later
      for (let k = 0; k < 50 && (await infoOf('bkOld')); k++) await T(100);
      assert(!(await infoOf('bkOld')), 'not cleared on the server');
      await a.waitForSelector('.bi-sheet .bi-none');
      await openInfo(a, ctx.bk);
      const before = JSON.stringify(await infoOf(ctx.bk));
      await a.context().setOffline(true);
      await a.click('.bi-sheet .bi-find');
      await a.waitForSelector('.bi-sheet .bi-res p');
      const t = await a.textContent('.bi-sheet .bi-res');
      await a.context().setOffline(false);
      assert(/اتأكد من النت/.test(t), 'offline: ' + t);
      assert(JSON.stringify(await infoOf(ctx.bk)) === before, 'info changed offline');
      await closeSheets(a);
      return 'cleared; offline kept';
    }, ['bk']);

    await step('A private book: «عن الكتاب» in its ⋯, filled from a pick, saved on the private doc', async () => {
      await closeSheets(a);
      await a.evaluate(() => window.A.V.addPrivateBook());
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.fill('#ab-bs-q', 'رواية النيل');
      await a.press('#ab-bs-q', 'Enter');
      await a.waitForSelector('#ab-bs .bs-it', { timeout: 10000 });
      await a.click('#ab-bs .bs-it');
      await a.click('#ab-form button.btn.big');
      await until(a, 'the private book', () => window.A.S.myBooks.size === 1, null, 30000);
      await T(900); // the reader opens 300 ms after the save
      if (await a.evaluate(() => window.A.R.isOpen())) await a.evaluate(() => window.A.R.close(true));
      await closeSheets(a);
      const id = await a.evaluate(() => [...window.A.S.myBooks.keys()][0]);
      const row = await sql(`select col, data -> 'info' as i from public.docs where circle_id = $1 and id = $2`, [ctx.circle, id]);
      assert(row[0].col === `data/users/${ctx.A}/my/books` && row[0].i && row[0].i.src === 'google', 'private: ' + JSON.stringify(row));
      await a.evaluate((x) => window.A.V.actions['my-menu']({ dataset: { b: x } }), id);
      await a.waitForSelector('.sheet .mi.my-info');
      await a.click('.sheet .mi.my-info');
      await a.waitForSelector('.sheet.bi-sheet .bi-desc');
      assert(await a.$('.sheet.bi-sheet .bi-clear'), 'no tools for the private book\'s owner');
      await closeSheets(a);
      return 'on ' + row[0].col.replace(ctx.A, '<me>');
    });

    await step('The text export, the backup and the PDF report carry «عن الكتاب»', async () => {
      const now = new Date().toISOString();
      await sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'notes', 'n-bi1', $2::jsonb)`, [ctx.circle, JSON.stringify({ b: ctx.bk, page: 3, y: 0.3, kind: 'note', text: 'ملاحظة للتصدير', by: ctx.A, at: now })]);
      await until(a, 'the note', () => window.A.S.notes.has('n-bi1'));
      const out = await a.evaluate(async (bk) => {
        const E = window.A.Export;
        const o = { b: bk, who: 'me', people: new Set(), kinds: new Set(['quote', 'hl', 'note', 'q', 'take']), replies: true, fmt: 'text' };
        const g = E.gather(o);
        const gs = E.groups(g.notes, o, g.ink);
        const text = E.asText(gs, o);
        const back = E.asBackup(gs, o);
        let pdf = 0, err = '';
        try {
          const r = await E.asReport(gs, o, () => {});
          pdf = (r && (r.byteLength || r.size || r.length)) || 0;
        } catch (e) {
          err = String(e && e.message);
        }
        return { text, info: back.books[0] && back.books[0].info, pdf, err };
      }, ctx.bk);
      const lines = out.text.split('\n');
      const at = lines.findIndex((l) => l.startsWith('📖 رواية النيل'));
      assert(at >= 0 && /^ℹ السنة ١٩٨٨ • الناشر دار الشروق • التصنيف Fiction، Arabic literature • ISBN 9789770000001$/.test(lines[at + 1]), 'facts line: ' + JSON.stringify(lines.slice(at, at + 4)));
      assert(lines[at + 2] === 'رواية جميلة عن النيل.' && lines[at + 3] === 'الجزء التاني & الأخير.', 'desc: ' + JSON.stringify(lines.slice(at, at + 5)));
      assert(out.info && out.info.isbn === '9789770000001' && out.info.desc, 'backup: ' + JSON.stringify(out.info));
      assert(out.pdf > 1000 && !out.err, 'report: ' + out.pdf + ' ' + out.err);
      return `report ${Math.round(out.pdf / 1024)} KB`;
    }, ['bk']);

    await step('fix3 #10: the source says «Google Books» only for Google\'s own hosts, else the hostname', async () => {
      const r = await a.evaluate(() => ['https://books.google.com/books?id=x', 'https://books.google.com.eg/books?id=x', 'https://www.googleapis.com/books/v1/volumes/x', 'https://books.google.co.uk/x', 'https://books.google.evil.com/x', 'https://notgoogle.com/x', 'https://google.com.example.org/x', 'https://www.example.com/books.google.x'].map((u) => window.A.BI._srcName(u)));
      const want = ['Google Books', 'Google Books', 'Google Books', 'Google Books', 'books.google.evil.com', 'notgoogle.com', 'google.com.example.org', 'example.com'];
      assert(JSON.stringify(r) === JSON.stringify(want), 'labels: ' + JSON.stringify(r));
    });

    await step('No page errors', async () => {
      const errs = [a, b].flatMap((p) => (p ? p.__errors : [])).filter((e) => !/404|Failed to load resource|requestfailed|ERR_INTERNET_DISCONNECTED|WebSocket/.test(e));
      assert(!errs.length, errs.slice(0, 5).join('\n'));
    });
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
    const fails = results.filter((r) => r !== 'PASS').length;
    console.log(`\n${results.length - fails}/${results.length} passed`);
    process.exit(fails ? 1 : 0);
  }
})();
