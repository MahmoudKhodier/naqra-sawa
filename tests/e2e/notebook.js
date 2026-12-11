#!/usr/bin/env node
/*
 * «دفتر اقتباساتي» by book, all, ⭐ favourites and «اقتباس من زمان»; export (text, backup, the PDF report, the book
 * with its notes) with who / what / replies; import: a backup in the same circle (only what is gone comes back) and
 * in another circle (friends' notes kept for me only, on the pages), and Kindle's «My Clippings.txt».
 * The PDFs made are opened with pdf.js and drawn to pictures to look at.
 * Pictures (R2): lines in the text and the backup's «pics» (no files), a restore that says they don't come back,
 * and the notebook's «🖼 صور الكتاب N» row → the grid.
 *
 *   node tests/e2e/notebook.js
 *
 * Screenshots: tests/e2e/shots/nb-*.png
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
const CLIPS = path.join(H.FIXTURES, 'my-clippings.txt');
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
  await T(350);
};
async function shot(p, name) {
  await p.addStyleTag({ content: '#toasts { visibility: hidden !important; }' });
  await T(300);
  return H.shot(p, name);
}
/* The last exported file: its text, or its bytes saved next to the screenshots. */
const lastText = (p) => p.evaluate(() => window.A.V.lastExport.blob.text());
async function lastBytes(p) {
  const b64 = await p.evaluate(async () => {
    const buf = new Uint8Array(await window.A.V.lastExport.blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return btoa(s);
  });
  return Buffer.from(b64, 'base64');
}
/* Pages of the last exported PDF, drawn with pdf.js (annotations too) into PNG files. */
async function drawPdf(p, pages, name, scale = 1.4) {
  const out = await p.evaluate(
    async ({ pages, scale }) => {
      const buf = new Uint8Array(await window.A.V.lastExport.blob.arrayBuffer());
      const doc = await window.A.R.openPdf(buf);
      const meta = await doc.getMetadata().catch(() => ({}));
      const res = { n: doc.numPages, title: (meta.info || {}).Title || '', pages: [] };
      for (const i of pages) {
        if (i > doc.numPages) continue;
        const pg = await doc.getPage(i);
        const vp = pg.getViewport({ scale });
        const cv = document.createElement('canvas');
        cv.width = vp.width;
        cv.height = vp.height;
        await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
        const anns = (await pg.getAnnotations()).map((a) => ({ sub: a.subtype, rect: a.rect, contents: (a.contentsObj && a.contentsObj.str) || a.contents || '', title: (a.titleObj && a.titleObj.str) || a.title || '', color: a.color ? Array.from(a.color) : null }));
        const view = pg.view;
        res.pages.push({ i, png: cv.toDataURL('image/png'), anns, view });
      }
      return res;
    },
    { pages, scale },
  );
  for (const pg of out.pages) {
    fs.mkdirSync(H.SHOTS, { recursive: true });
    fs.writeFileSync(path.join(H.SHOTS, `${name}-p${pg.i}.png`), Buffer.from(pg.png.split(',')[1], 'base64'));
    delete pg.png;
  }
  return out;
}
const pickFile = async (p, clickSel, file) => {
  const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 8000 }), p.click(clickSel)]);
  await fc.setFiles(file);
};

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bookId, cid, ids = {}, backupFile, inkDocs, inkBackupFile;
  const tmp = path.join(H.SHOTS, 'notebook-files');
  fs.mkdirSync(tmp, { recursive: true });
  try {
    await step('A circle of two, a book with a plan, notes from both (one far ahead), a reply, a private note', async () => {
      const A = await H.newUser(browser, env, 'nba@test.local', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      a = A.page;
      await a.fill('#cn-name', 'حلقة الدفتر');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'محمود');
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
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length), null, { timeout: 20000 });
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'nbb@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 } });
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await b.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await until(a, 'two members', () => window.A.S.members.size === 2);
      ids = await a.evaluate(async (bookId) => {
        const { D, S, U, G } = window.A;
        const book = S.books.get(bookId);
        const ws = G.wirds(book);
        const iso = (d) => new Date(Date.now() - d * 864e5).toISOString();
        // a small picture of the highlighted passage, as the reader makes them
        const cv = document.createElement('canvas');
        cv.width = 420;
        cv.height = 60;
        const x = cv.getContext('2d');
        x.fillStyle = '#fff';
        x.fillRect(0, 0, 420, 60);
        x.fillStyle = '#222';
        x.font = '28px Amiri';
        x.direction = 'rtl';
        x.textAlign = 'right';
        x.fillText('الكتب نوافذ نطل منها على العالم', 410, 40);
        const crop = cv.toDataURL('image/jpeg', 0.8);
        const mk = async (o) => {
          const id = D.newId();
          const w = ws.find((w) => o.page >= w.from && o.page <= w.to);
          await D.set(`notes/${id}`, Object.assign({ b: bookId, color: '#f2c94c', by: S.me, wid: w ? w.id : '', likes: {}, replies: {}, crop: null }, o));
          return id;
        };
        const r = {};
        r.old = await mk({ page: 3, kind: 'quote', text: 'القراءة سفر بلا حقائب، ورفقة لا تخذلك أبدًا.', rect: { x: 0.12, y: 0.18, w: 0.7, h: 0.06 }, at: iso(40) });
        r.hl = await mk({ page: 6, kind: 'hl', text: '', rect: { x: 0.1, y: 0.42, w: 0.78, h: 0.05 }, crop, color: '#8fd3a8', at: iso(3) });
        r.pin = await mk({ page: 2, kind: 'note', text: 'ملاحظة على الصفحة: الفكرة دي محتاجة نقاش.', rect: { x: 0.8, y: 0.3, w: 0.004, h: 0.004 }, at: iso(2) });
        r.q = await mk({ page: 9, kind: 'q', text: 'ليه البطل مشي من البيت؟', rect: { x: 0.5, y: 0.6, w: 0.004, h: 0.004 }, at: iso(1) });
        const w1 = ws[0];
        r.take = D.newId();
        await D.set(`notes/${r.take}`, { b: bookId, wid: w1.id, kind: 'take', text: 'خلاصة الورد الأول: الصبر مفتاح.', page: w1.to, rect: null, by: S.me, at: iso(1), likes: {}, replies: {} });
        r.priv = 'pv' + D.newId();
        await D.mutate(`data/users/${S.me}/priv`, () => Object.assign({}, S.priv || {}, { notes: Object.assign({}, (S.priv && S.priv.notes) || {}, { [r.priv]: { b: bookId, page: 5, kind: 'note', text: 'سر صغير عن الإسكندرية', rect: { x: 0.2, y: 0.5, w: 0.004, h: 0.004 }, color: '#f2c94c', at: iso(0.2) } }) }));
        // read up to page 12, so a friend's note on page 30 is a spoiler
        await D.saveProg(bookId, () => ({ last: 12 }));
        return r;
      }, bookId);
      await until(b, 'B sees the notes', (id) => window.A.S.notes.has(id), ids.old);
      Object.assign(
        ids,
        await b.evaluate(
          async ({ bookId, old }) => {
            const { D, S, G } = window.A;
            const ws = G.wirds(S.books.get(bookId));
            const r = {};
            r.bq = D.newId();
            await D.set(`notes/${r.bq}`, { b: bookId, page: 4, kind: 'quote', text: 'اقتباس سارة: الكلمة الطيبة صدقة.', rect: { x: 0.15, y: 0.55, w: 0.6, h: 0.05 }, color: '#7fb3ff', by: S.me, wid: ws[0].id, at: new Date(Date.now() - 5 * 864e5).toISOString(), likes: {}, replies: {}, crop: null });
            r.far = D.newId();
            await D.set(`notes/${r.far}`, { b: bookId, page: 30, kind: 'note', text: 'حرق: البطل بيرجع في الآخر', rect: { x: 0.3, y: 0.3, w: 0.004, h: 0.004 }, color: '#f2c94c', by: S.me, wid: '', at: new Date().toISOString(), likes: {}, replies: {}, crop: null });
            await D.update(`notes/${old}`, { replies: { [D.newId()]: { by: S.me, text: 'رد سارة: جميلة جدًا ✨', at: new Date().toISOString() } } });
            // one of the three newer reactions (😭 🤔 🤲) goes out with the notes like the first seven
            await D.update(`notes/${old}`, { likes: { [S.me]: new Date().toISOString() }, rx: { [S.me]: '😭' } });
            return r;
          },
          { bookId, old: ids.old },
        ),
      );
      await until(a, 'A sees them', (ids) => window.A.S.notes.has(ids.bq) && window.A.S.notes.has(ids.far) && window.A.V.noteReplies(window.A.S.notes.get(ids.old)).length === 1, ids);
      const spoil = await a.evaluate((id) => window.A.V.isSpoiler(window.A.S.notes.get(id)), ids.far);
      assert(spoil, 'the note on page 30 is not a spoiler for A');
      await T(1500);
      await closeAll(a);
      return `${Object.keys(ids).length} notes`;
    });

    await step('Notebook: by book (covers with counts), «اقتباس من زمان» with the 40-day-old quote', async () => {
      await a.evaluate(() => window.A.V.go('quotes'));
      await a.waitForSelector('.qn-shelf .qn-bk');
      const tile = await a.$eval('.qn-shelf .qn-bk', (e) => ({ n: e.dataset.n, t: e.querySelector('b').textContent, on: document.querySelector('.qn-views .on').dataset.v }));
      assert(tile.n === '6' && tile.on === 'books', 'tile: ' + JSON.stringify(tile));
      const old = await a.$eval('.qn-old', (e) => e.textContent);
      assert(old.includes('القراءة سفر بلا حقائب') && /شهر/.test(old), 'old quote: ' + old.replace(/\s+/g, ' '));
      // the same one on the next render
      await a.evaluate(() => window.A.V.render(true));
      assert((await a.$eval('.qn-old q', (e) => e.textContent)).includes('القراءة سفر'), 'old quote changed on a re-render');
      await shot(a, 'nb-books');
      return tile.t;
    });

    await step('A book: its notes by page, in its portions (the takeaway at the end of portion 1)', async () => {
      await a.click('.qn-shelf .qn-bk');
      await a.waitForSelector('.qn-bookpage .qn-wird');
      const groups = await a.$$eval('.qn-wird', (gs) => gs.map((g) => ({ h: g.querySelector('h3 .qw-n').textContent, pages: [...g.querySelectorAll('.qn')].map((c) => (((c.querySelector('.qn-pg') || {}).textContent || '').match(/^(?:ص|p\.) \S+/) || [''])[0] + '|' + c.className.match(/k-(\w+)/)[1]) })));
      const flat = groups.map((g) => g.h + ': ' + g.pages.join(', ')).join(' / ');
      assert(groups.length === 3, 'portions: ' + flat);
      assert(groups[0].h.includes('١') && groups[1].h.includes('٢') && groups[2].h.includes('٣'), 'portion order: ' + flat);
      assert(groups[0].pages.join(',') === 'ص ٢|note,ص ٣|quote,|take', 'portion 1: ' + flat);
      assert(groups[1].pages.join(',') === 'ص ٥|note,ص ٦|hl', 'portion 2: ' + flat);
      assert(groups[2].pages.join(',') === 'ص ٩|q', 'portion 3: ' + flat);
      await shot(a, 'nb-book');
      return flat;
    });

    await step('⭐: star mine from a card and a friend\'s from its sheet; «المفضلة» lists both, with her name', async () => {
      await a.click(`.qn[data-key="qn-${ids.pin}"] .qn-star`);
      await until(a, 'starred', (id) => window.A.V.isStar(id), ids.pin);
      await a.waitForSelector(`.qn[data-key="qn-${ids.pin}"] .qn-star.on`);
      await a.evaluate((id) => window.A.V.openNote(id), ids.bq);
      await a.click('.nt-acts [data-ntmore]'); // ⭐ is behind ⋯ in the note's sheet
      await a.click('.nt-acts [data-star]');
      await until(a, 'friend starred', (id) => window.A.V.isStar(id), ids.bq);
      await a.waitForSelector('.nt-acts [data-star].on');
      await closeAll(a);
      await a.click('[data-act="qn-books"]');
      await a.click('.qn-views [data-v="stars"]');
      await until(a, 'two favourites', () => document.querySelectorAll('.qn-list .qn').length === 2);
      const who = await a.$$eval('.qn-list .qn-who', (x) => x.map((e) => e.textContent.trim()));
      assert(who.length === 1 && who[0].includes('سارة'), 'author shown: ' + who);
      await shot(a, 'nb-stars');
      await a.click(`.qn[data-key="qn-${ids.pin}"] .qn-star`);
      await until(a, 'one favourite', () => document.querySelectorAll('.qn-list .qn').length === 1);
    });

    await step('«الكل»: newest first, kinds, search; the view is remembered', async () => {
      await a.click('.qn-views [data-v="all"]');
      await until(a, 'six', () => document.querySelectorAll('.qn-list .qn').length === 6);
      const first = await a.$eval('.qn-list .qn .qn-text', (e) => e.textContent);
      assert(first.includes('الإسكندرية'), 'newest first: ' + first);
      await a.fill('#qn-q', 'الصبر');
      await until(a, 'search', () => document.querySelectorAll('.qn-list .qn').length === 1);
      await a.fill('#qn-q', '');
      await until(a, 'cleared', () => document.querySelectorAll('.qn-list .qn').length === 6);
      await a.evaluate(() => window.A.V.go('me'));
      await a.evaluate(() => window.A.V.go('quotes'));
      await a.waitForSelector('.qn-views [data-v="all"].on');
      await a.click('.qn-views [data-v="books"]');
    });

    await step('Export sheet: four shapes, «مين وإيه؟» folded; the whole circle / some people; a spoiler is left out', async () => {
      await a.click('.qn-shelf .qn-bk');
      await a.click('[data-act="qn-menu"]'); // the book's export is the ⋯ sheet's first row
      await a.click('.menu-sheet .mi[data-i="0"]');
      await a.waitForSelector('.ex .ex-fmts');
      const fmts = await a.$$eval('.ex-fmt', (x) => x.map((e) => e.dataset.fmt));
      assert(fmts.join() === 'pdf,book,text,backup', 'shapes: ' + fmts);
      const count = () => a.$eval('#ex-count', (e) => e.textContent.replace(/\s+/g, ' '));
      assert((await count()).includes('٦ ملاحظات'), 'mine: ' + (await count()));
      await shot(a, 'nb-export');
      await a.click('.ex-more summary');
      await a.click('[data-who="all"]');
      await until(a, 'circle count', () => /٧ ملاحظات/.test(document.getElementById('ex-count').textContent));
      assert((await count()).includes('مستخبية'), 'the spoiler line: ' + (await count()));
      await a.click('[data-who="some"]');
      await a.waitForSelector('.ex-people .chip.person');
      const people = await a.$$eval('.ex-people .chip.person', (x) => x.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      await a.click('.ex-people .chip.person:has-text("سارة")');
      await until(a, 'her one note', () => /ملاحظة واحدة/.test(document.getElementById('ex-count').textContent));
      await shot(a, 'nb-export-options');
      await a.click('[data-who="me"]');
      await until(a, 'back to mine', () => /٦ ملاحظات/.test(document.getElementById('ex-count').textContent));
      return people.join(' | ');
    });

    await step('Text: the book, portions, words, replies with names; without replies; «انسخ»', async () => {
      await a.click('.ex-fmt[data-fmt="text"]');
      await a.waitForSelector('[data-copytext]');
      await a.click('[data-who="all"]');
      const [dl] = await Promise.all([a.waitForEvent('download', { timeout: 8000 }), a.click('.ex [data-run]')]);
      const name = dl.suggestedFilename();
      const t = await lastText(a);
      fs.writeFileSync(path.join(tmp, 'notes.txt'), t);
      for (const want of ['📖', '━━ الورد ١', 'القراءة سفر بلا حقائب', '↩ سارة: رد سارة: جميلة جدًا', '😭 ١', 'سر صغير عن الإسكندرية', 'اقتباس سارة', 'خلاصة الورد الأول', '— محمود']) assert(t.includes(want), `missing «${want}» in:\n` + t.slice(0, 900));
      assert(!t.includes('حرق'), 'the spoiler went out');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('.ex-sw:has([data-replies]) .switch');
      await a.click('.ex [data-run]');
      await T(400);
      assert(!(await lastText(a)).includes('↩'), 'replies with the switch off');
      await a.click('.ex-sw:has([data-replies]) .switch');
      assert(await a.$eval('[data-replies]', (e) => e.checked), 'replies back on');
      await a.click('[data-copytext]');
      await T(300);
      return name;
    });

    await step('Backup: a JSON file with the books, notes, replies and stars', async () => {
      await a.click('.ex-fmt[data-fmt="backup"]');
      await a.click('.ex [data-run]');
      await T(500);
      const j = JSON.parse(await lastText(a));
      backupFile = path.join(tmp, 'backup.json');
      fs.writeFileSync(backupFile, JSON.stringify(j));
      assert(j.app === 'naqra-sawa' && j.type === 'notes' && j.v === 1, 'header');
      assert(j.books.length === 1 && j.books[0].fp && j.books[0].wirds.length >= 3, 'book: ' + JSON.stringify(j.books[0]).slice(0, 200));
      assert(j.notes.length === 7, 'notes: ' + j.notes.length);
      assert(!j.notes.some((n) => n.id === ids.far), 'the spoiler went into the backup');
      const old = j.notes.find((n) => n.id === ids.old);
      assert(old && old.replies.length === 1 && old.replies[0].name === 'سارة' && old.mine, 'reply kept: ' + JSON.stringify(old && old.replies));
      assert(j.notes.find((n) => n.id === ids.hl).crop.startsWith('data:image/'), 'crop kept');
      assert(j.notes.find((n) => n.id === ids.priv).priv, 'private flag');
      assert(j.stars.includes(ids.bq), 'stars: ' + j.stars);
      return `${j.notes.length} notes, ${Math.round(fs.statSync(backupFile).size / 1024)} KB`;
    });

    await step('PDF report: opens in pdf.js; first pages drawn to pictures', async () => {
      await a.click('.ex-fmt[data-fmt="pdf"]');
      await a.click('.ex [data-run]');
      await until(a, 'pdf made', () => window.A.V.lastExport && /\.pdf$/.test(window.A.V.lastExport.filename) && !document.querySelector('.ex.busy'), null, 30000);
      const r = await drawPdf(a, [1, 2], 'nb-report');
      assert(r.n >= 1, 'pages: ' + r.n);
      assert(/ملاحظات/.test(r.title), 'title: ' + r.title);
      fs.writeFileSync(path.join(tmp, 'report.pdf'), await lastBytes(a));
      return `${r.n} pages, «${r.title}»`;
    });

    await step('The book with its notes: highlights and pins as PDF annotations in their places (words below the pages off; the colour page first)', async () => {
      await a.click('.ex-fmt[data-fmt="book"]');
      await a.$eval('.ex-book [data-onpage]', (e) => e.checked && e.click());
      await a.click('.ex-book [data-colorby="mark"]');
      await a.click('[data-who="me"]');
      await a.click('.ex [data-run]');
      await until(a, 'annotated', () => window.A.V.lastExport && /بالملاحظات/.test(window.A.V.lastExport.filename) && !document.querySelector('.ex.busy'), null, 40000);
      // book page p is the file's page p + 1 (the colour page comes first)
      const r = await drawPdf(a, [1, 3, 4, 5, 7], 'nb-book-pdf', 1.2);
      assert(r.n === 41, 'pages: ' + r.n);
      r.pages.forEach((x) => (x.i -= 1));
      const p3 = r.pages.find((x) => x.i === 3);
      const hl = p3.anns.find((x) => x.sub === 'Highlight');
      assert(hl && hl.contents.includes('القراءة سفر') && hl.contents.includes('سارة') && hl.contents.includes('😭') && hl.title === 'محمود', 'p3 highlight: ' + JSON.stringify(p3.anns));
      // where it is: the note's rect, in the page's own coordinates
      const [x0, y0, x1, y1] = p3.view;
      const W = x1 - x0, Hh = y1 - y0;
      const want = [x0 + 0.12 * W, y0 + Hh - (0.18 + 0.06) * Hh, x0 + 0.82 * W, y0 + Hh - 0.18 * Hh];
      const off = hl.rect.map((v, i) => Math.abs(v - want[i]));
      assert(Math.max(...off) < 1.5, 'place: ' + JSON.stringify({ got: hl.rect, want }));
      const p2 = r.pages.find((x) => x.i === 2);
      assert(p2.anns.some((x) => x.sub === 'Text' && x.contents.includes('محتاجة نقاش')), 'p2 pin: ' + JSON.stringify(p2.anns));
      const p4 = r.pages.find((x) => x.i === 4);
      assert(!p4.anns.some((x) => x.title === 'سارة') && p4.anns.some((x) => x.sub === 'Text' && x.contents.includes('خلاصة الورد الأول')), 'page 4 (her note out with «أنا بس», my takeaway in): ' + JSON.stringify(p4.anns));
      const p6 = r.pages.find((x) => x.i === 6);
      assert(p6.anns.some((x) => x.sub === 'Highlight'), 'p6 highlight without words');
      fs.writeFileSync(path.join(tmp, 'book-with-notes.pdf'), await lastBytes(a));
      await closeAll(a);
      return JSON.stringify(off.map((v) => +v.toFixed(2)));
    });

    await step('…and with the words below the pages: a number by each note, the page longer by a strip at its foot, the highlight colours by person', async () => {
      await a.evaluate((id) => window.A.V.exportSheet({ b: id, send: true }), bookId);
      await a.waitForSelector('.ex .ex-fmts');
      const fmts = await a.$$eval('.ex-fmt', (x) => x.map((e) => e.dataset.fmt));
      assert(fmts.join() === 'file,book,pdf,text', 'formats from the book: ' + fmts);
      await a.click('.ex-fmt[data-fmt="book"]');
      await a.$eval('.ex-book [data-onpage]', (e) => !e.checked && e.click());
      await a.click('.ex-book [data-colorby="person"]');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="all"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'annotated', () => window.A.V.lastExport && /بالملاحظات/.test(window.A.V.lastExport.filename) && !document.querySelector('.ex.busy'), null, 40000);
      const r = await drawPdf(a, [1, 4, 5, 11], 'nb-book-onpage', 1.4);
      assert(r.n === 41, 'pages: ' + r.n);
      const p3 = r.pages.find((x) => x.i === 4), p10 = r.pages.find((x) => x.i === 11);
      const h = (v) => v[3] - v[1];
      assert(h(p3.view) > h(p10.view) * 1.05, `page 3 not longer: ${h(p3.view)} vs ${h(p10.view)}`);
      assert(p3.view[3] === p10.view[3], 'the top moved');
      const hl = p3.anns.find((x) => x.sub === 'Highlight');
      const col = await a.evaluate(() => window.A.D.color(window.A.S.me));
      const want = [1, 3, 5].map((i) => parseInt(col.slice(i, i + 2), 16));
      assert(hl && hl.color && hl.color.every((v, i) => Math.abs(v - want[i]) <= 2), 'colour: ' + JSON.stringify({ got: hl && hl.color, want }));
      await closeAll(a);
      return `page 3: ${Math.round(h(p3.view))} pt (others ${Math.round(h(p10.view))})`;
    });

    await step('A line highlighted by hand in the reader lands on that same line in the exported book', async () => {
      // where a line of page 3 really is, from the PDF's own text
      const line = await a.evaluate(async (bookId) => {
        const { A } = window;
        const b = A.D.book(bookId);
        const buf = b.parts && b.parts.length ? await A.R.partBytes(b.parts[0]) : await A.U.cache.get('lb:' + bookId);
        const doc = await A.R.openPdf(new Uint8Array(buf.slice(0)));
        const pg = await doc.getPage(3);
        const [X0, Y0, X1, Y1] = pg.view;
        // the text comes in runs: put the runs on one baseline together, take the first full-width line
        const lines = new Map();
        for (const t of (await pg.getTextContent()).items) {
          if (!t.str || !t.str.trim()) continue;
          const k = Math.round(t.transform[5]);
          const l = lines.get(k) || { y: t.transform[5], x0: Infinity, x1: -Infinity, h: 0, str: '' };
          l.x0 = Math.min(l.x0, t.transform[4]);
          l.x1 = Math.max(l.x1, t.transform[4] + t.width);
          l.h = Math.max(l.h, t.height || Math.abs(t.transform[3]));
          l.str += t.str;
          lines.set(k, l);
        }
        const it = [...lines.values()].sort((a, b) => b.y - a.y).find((l) => l.x1 - l.x0 > (X1 - X0) * 0.6);
        const x = it.x0, y = it.y, w = it.x1 - it.x0, h = it.h;
        return { str: it.str, box: [x, y - h * 0.25, x + w, y + h], fx0: (x - X0) / (X1 - X0), fx1: (x + w - X0) / (X1 - X0), fy0: (Y1 - (y + h)) / (Y1 - Y0), fy1: (Y1 - (y - h * 0.25)) / (Y1 - Y0) };
      }, bookId);
      await a.evaluate((id) => window.A.R.open(id, { page: 3 }), bookId);
      await a.waitForSelector('.pg[data-p="3"] canvas', { timeout: 20000 });
      await T(800);
      await a.evaluate(() => document.querySelector('[data-tool="hl"]').click());
      const box = await (await a.$('.pg[data-p="3"] .pg-ov')).boundingBox();
      const X = (f) => box.x + f * box.width, Y = (f) => box.y + f * box.height;
      await a.mouse.move(X(line.fx1), Y(line.fy0));
      await a.mouse.down();
      for (let i = 1; i <= 8; i++) await a.mouse.move(X(line.fx1 + ((line.fx0 - line.fx1) * i) / 8), Y(line.fy0 + ((line.fy1 - line.fy0) * i) / 8));
      await a.mouse.up();
      await a.waitForSelector('#nk-text', { timeout: 6000 });
      await a.fill('#nk-text', 'سطر حقيقي متظلّل بالإيد');
      await a.click('.sheet [data-save]');
      await until(a, 'saved', () => [...window.A.S.notes.values()].some((n) => n.text === 'سطر حقيقي متظلّل بالإيد'));
      await a.$eval('.pg[data-p="3"] .hlb', (e) => e.scrollIntoView({ block: 'center' }));
      await T(500);
      await shot(a, 'nb-real-hl-reader');
      await a.evaluate(() => window.A.R.close(true));
      await closeAll(a);
      await a.evaluate((id) => window.A.V.exportSheet({ b: id }), bookId);
      await a.waitForSelector('.ex .ex-fmts');
      await a.click('.ex-fmt[data-fmt="book"]');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="me"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'annotated', () => window.A.V.lastExport && /بالملاحظات/.test(window.A.V.lastExport.filename) && !document.querySelector('.ex.busy'), null, 40000);
      const r = await drawPdf(a, [4], 'nb-real-hl', 2);
      const hl = r.pages[0].anns.find((x) => x.sub === 'Highlight' && x.contents.includes('سطر حقيقي'));
      assert(hl, 'no such highlight: ' + JSON.stringify(r.pages[0].anns));
      // how much of the line's box the highlight covers
      const [lx0, ly0, lx1, ly1] = line.box;
      const [hx0, hy0, hx1, hy1] = hl.rect;
      const ix = Math.max(0, Math.min(lx1, hx1) - Math.max(lx0, hx0)), iy = Math.max(0, Math.min(ly1, hy1) - Math.max(ly0, hy0));
      const cover = (ix * iy) / ((lx1 - lx0) * (ly1 - ly0));
      assert(cover > 0.8, `covers ${Math.round(cover * 100)}% of the line «${line.str.slice(0, 30)}»: ${JSON.stringify({ line: line.box, hl: hl.rect })}`);
      await closeAll(a);
      return `${Math.round(cover * 100)}% of «${line.str.slice(0, 24)}…»`;
    });

    await step('Restore in the same circle: only what was deleted comes back (the reply kept with it); again → nothing', async () => {
      await a.evaluate(async (ids) => {
        const { D, S } = window.A;
        await D.del(`notes/${ids.old}`);
        await D.mutate(`data/users/${S.me}/priv`, () => {
          const n = Object.assign({}, S.priv.notes);
          delete n[ids.priv];
          return Object.assign({}, S.priv, { notes: n });
        });
      }, ids);
      await until(a, 'deleted', (ids) => !window.A.S.notes.has(ids.old) && !window.A.S.priv.notes[ids.priv], ids);
      await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
      await a.click('[data-act="qn-menu"]');
      await pickFile(a, '.mi:has-text("استورد")', backupFile);
      await a.waitForSelector('.imp .imp-books li');
      const sum = await a.$eval('.imp .ex-count', (e) => e.textContent.replace(/\s+/g, ' '));
      assert(/ملاحظتين/.test(sum) && /٥ ملاحظات موجودين/.test(sum), 'summary: ' + sum);
      await shot(a, 'nb-import');
      await a.click('.imp [data-run]');
      await until(a, 'back', () => window.A.V.myQuotes().length === 7, null, 10000);
      const r = await a.evaluate(() => {
        const { S, V } = window.A;
        const c = [...S.notes.values()].find((n) => n.text && n.text.startsWith('القراءة سفر'));
        const m = [...S.myNotes.values()].find((n) => n.text === 'سر صغير عن الإسكندرية');
        const arch = [...S.myNotes.values()].find((n) => n.kind === 'arch' && n.of === (c && c.id));
        return { c: c && { by: c.by === S.me, rect: c.rect, wid: !!c.wid }, m: m && { via: m.via, from: m.from || '', rect: !!m.rect }, arch: arch && arch.arch, star: c ? V.isStar(c.id) : null };
      });
      assert(r.c && r.c.by && r.c.rect && r.c.rect.x === 0.12 && r.c.wid, 'circle note: ' + JSON.stringify(r));
      assert(r.m && r.m.via === 'backup' && !r.m.from && r.m.rect, 'private note: ' + JSON.stringify(r));
      assert(r.arch && r.arch.length === 1 && r.arch[0].n === 'سارة', 'reply kept: ' + JSON.stringify(r.arch));
      // the restored note shows the reply kept for me
      const nid = await a.evaluate(() => [...window.A.S.notes.values()].find((n) => n.text && n.text.startsWith('القراءة سفر')).id);
      await a.evaluate((id) => window.A.V.openNote(id), nid);
      await a.waitForSelector('.replies.arch .rep');
      await shot(a, 'nb-restored-note');
      await closeAll(a);
      // again: nothing new
      await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
      await a.click('[data-act="qn-menu"]');
      await pickFile(a, '.mi:has-text("استورد")', backupFile);
      await a.waitForSelector('.imp .ex-count.none');
      assert(await a.$eval('.imp [data-run]', (e) => e.disabled), 'import button on with nothing new');
      await closeAll(a);
    });

    await step('«سؤالي اتحل» (notes63 B5-2) in the files: the text says which reply was the answer, the backup keeps it, a restore keeps it on the reply kept for me', async () => {
      // her reply to my question; I mark it as the answer
      const rid = await b.evaluate(async (q) => {
        const { D, S } = window.A;
        const r = D.newId();
        await D.update(`notes/${q}`, { replies: { [r]: { by: S.me, text: 'عشان أبوه طرده', at: new Date().toISOString() } } });
        return r;
      }, ids.q);
      await until(a, 'her reply', ([q, r]) => !!((window.A.S.notes.get(q) || {}).replies || {})[r], [ids.q, rid]);
      await a.evaluate(([q, r]) => window.A.D.update(`notes/${q}`, { ans: r }), [ids.q, rid]);
      await until(a, 'marked', ([q, r]) => window.A.V.qAns(window.A.S.notes.get(q)) === r, [ids.q, rid]);
      await closeAll(a);
      await a.evaluate((bid) => window.A.V.exportSheet({ b: bid }), bookId);
      await a.waitForSelector('.ex .ex-fmts');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="all"]');
      await a.click('.ex-fmt[data-fmt="text"]');
      await a.click('.ex [data-run]');
      await T(600);
      const t = await lastText(a);
      assert(t.includes('↩ ✓ الإجابة — سارة: عشان أبوه طرده'), 'the text: ' + t.slice(t.indexOf('ليه البطل'), t.indexOf('ليه البطل') + 200));
      await a.click('.ex-fmt[data-fmt="backup"]');
      await a.click('.ex [data-run]');
      await T(600);
      const j = JSON.parse(await lastText(a));
      const q = j.notes.find((n) => n.id === ids.q);
      assert(q && q.replies.length === 1 && q.replies[0].ans === true, 'backup: ' + JSON.stringify(q && q.replies));
      const qFile = path.join(tmp, 'backup-answer.json');
      fs.writeFileSync(qFile, JSON.stringify(j));
      await closeAll(a);
      // the question goes; the restore brings it back with her reply kept for me, still the answer
      await a.evaluate((q) => window.A.D.del(`notes/${q}`), ids.q);
      await until(a, 'deleted', (q) => !window.A.S.notes.has(q), ids.q);
      await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
      await a.click('[data-act="qn-menu"]');
      await pickFile(a, '.mi:has-text("استورد")', qFile);
      await a.waitForSelector('.imp [data-run]:not([disabled])');
      await a.click('.imp [data-run]');
      await until(a, 'back', () => [...window.A.S.notes.values()].some((n) => n.text === 'ليه البطل مشي من البيت؟'), null, 10000);
      const nq = await a.evaluate(() => [...window.A.S.notes.values()].find((n) => n.text === 'ليه البطل مشي من البيت؟').id);
      ids.q = nq;
      await until(a, 'the kept reply', (q) => [...window.A.S.myNotes.values()].some((x) => x.kind === 'arch' && x.of === q), nq);
      const arch = await a.evaluate((q) => [...window.A.S.myNotes.values()].find((x) => x.kind === 'arch' && x.of === q).arch, nq);
      assert(arch.length === 1 && arch[0].a === 1 && arch[0].n === 'سارة', 'kept: ' + JSON.stringify(arch));
      await a.evaluate((q) => window.A.V.openNote(q), nq);
      await a.waitForSelector('.replies.arch .rep.ans .rep-ans');
      await closeAll(a);
      return 'text, backup, restore';
    });

    await step('Kindle: «My Clippings.txt» → two books (bookmark out, an edited highlight once); again → nothing', async () => {
      await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
      await a.click('[data-act="qn-menu"]');
      await pickFile(a, '.mi:has-text("استورد")', CLIPS);
      await a.waitForSelector('.imp-books.kin li');
      const books = await a.$$eval('.imp-books.kin li', (x) => x.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      assert(books.length === 2, 'books: ' + books);
      const sum = await a.$eval('.imp .ex-count', (e) => e.textContent);
      assert(/٥ ملاحظات/.test(sum), 'count: ' + sum);
      await shot(a, 'nb-kindle');
      await a.click('.imp [data-run]');
      await until(a, 'in', () => [...window.A.S.myNotes.values()].filter((n) => n.via === 'kindle').length === 5);
      const lp = await a.evaluate(() => [...window.A.S.myNotes.values()].filter((n) => n.via === 'kindle' && /Little/.test(n.xt)).map((n) => [n.kind, n.loc, n.kpage, n.text.slice(0, 20)]));
      assert(lp.length === 3 && lp.some((x) => x[1] === '520-523' && x[3].startsWith('You become')), 'Little Prince: ' + JSON.stringify(lp));
      await a.waitForSelector('.qn-bk .qn-bk-k .kind');
      assert((await a.$$('.qn-shelf .qn-bk')).length === 3, 'three books on the shelf');
      await shot(a, 'nb-books-kindle');
      await a.click('.qn-bk:has-text("Little Prince")');
      await a.waitForSelector('.qn-bookpage .qn');
      const order = await a.$$eval('.qn-bookpage .qn .qn-pg', (x) => x.map((e) => (e.textContent.match(/^(?:ص|p\.) \S+/) || [''])[0]));
      assert(order.join('|') === 'ص ٢١|ص ٢١|ص ٤٠', 'order: ' + order);
      await shot(a, 'nb-kindle-book');
      await a.click('.qn-bookpage .qn .qn-main');
      await a.waitForSelector('.nt .nt-text');
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
      await a.click('[data-act="qn-menu"]');
      await pickFile(a, '.mi:has-text("استورد")', CLIPS);
      await a.waitForSelector('.imp .ex-count.none');
      await closeAll(a);
      return books.join(' / ');
    });

    /* ---------- «قلم»: my ink in the notebook and every export shape (ink-x.js) ---------- */
    await step('Ink: seeded pages — pen, nib, highlighter band, a box, an arrow and an Arabic text box on p.7, pencil and a circle on p.8, and a private book with ink alone', async () => {
      inkDocs = await a.evaluate(async (bookId) => {
        const { D, S, U } = window.A;
        const path = (b, p) => `data/users/${S.me}/my/ink/${b}~${p}`;
        const at = U.nowIso();
        const p7 = {
          b: bookId, page: 7, by: S.me, at, v: 1, ar: 1414,
          s: [
            { t: 'pen', i: 'a1', c: 'b', w: 42, p: [2000, 2300, 2600, 2150, 3200, 2400, 3800, 2200, 4400, 2450, 5000, 2250] },
            { t: 'pen', i: 'a2', tip: 'n', c: 'k', w: 64, p: [5600, 3300, 6200, 3000, 6800, 3500, 7400, 3100, 8000, 3400] },
            { t: 'hl', i: 'a3', c: 1, w: 380, sn: 1, p: [1500, 4400, 8500, 4400] },
            { t: 'tx', i: 'a4', c: 'p', z: 300, x: 2500, y: 5000, w: 5000, d: 'r', tx: 'كلمة على الهامش', ls: ['كلمة على الهامش'] },
            { t: 'sh', i: 'a5', f: 'rc', c: 'r', w: 28, p: [6000, 6200, 8500, 7000] },
            { t: 'sh', i: 'a6', f: 'ar', c: 'g', w: 42, p: [1500, 8200, 4500, 7400] },
          ],
        };
        // page 8 as the pen saved it before 2026-11-29: `at` a number (Date.now()); every reader takes both forms
        const p8 = {
          b: bookId, page: 8, by: S.me, at: Date.now() - 60000, v: 1, ar: 1414,
          s: [
            { t: 'pen', i: 'b1', tip: 'c', c: 'y', w: 42, p: [2000, 3000, 3000, 2800, 4000, 3100, 5000, 2900] },
            { t: 'sh', i: 'b2', f: 'el', c: 'b', w: 42, p: [5500, 5000, 8000, 6500] },
          ],
        };
        await D.set(D.myBookPath('my-ink1'), { title: 'كراسة الخط', author: 'محمود', pages: 4, lang: 'ar', status: 'reading', addedAt: at, parts: [] });
        const p2 = { b: 'my-ink1', page: 2, by: S.me, at, v: 1, ar: 1414, s: [{ t: 'pen', i: 'c1', c: 'k', w: 28, p: [3000, 3000, 4000, 3600, 5000, 3000] }] };
        for (const d of [p7, p8, p2]) await D.set(path(d.b, d.page), d);
        return { p7, p8, p2 };
      }, bookId);
      await until(a, 'the ink is in', () => window.A.S.myInk.size === 3 && window.A.D.book('my-ink1'));
      const real = await a.evaluate(() => window.A.InkX._real());
      return `${inkDocs.p7.s.length + inkDocs.p8.s.length + inkDocs.p2.s.length} items on 3 pages; A.Ink in use: ${JSON.stringify(real)}`;
    });

    await step('Notebook: ink cards in page order inside their portion, hidden under a kind filter, found by their words; the ink-only book on the shelf; a card opens its page', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
      await a.waitForSelector('.qn-shelf .qn-bk');
      const tiles = await a.$$eval('.qn-shelf .qn-bk', (x) => x.map((e) => ({ t: e.querySelector('b').textContent, n: +e.dataset.n, pen: !!e.querySelector('.qn-bk-ink svg') })));
      assert(tiles.length === 4, 'tiles: ' + JSON.stringify(tiles));
      const only = tiles.find((t) => t.t === 'كراسة الخط');
      assert(only && only.pen && only.n === 0, 'the ink-only book: ' + JSON.stringify(tiles));
      assert(tiles.some((t) => t.t !== 'كراسة الخط' && t.pen && t.n), 'pen mark on the inked book: ' + JSON.stringify(tiles));
      await shot(a, 'nb-ink-shelf');
      await a.evaluate((id) => window.A.V.go('quotes', { bk: id, v: 'books' }), bookId);
      await a.waitForSelector('.qn-bookpage .qn.k-ink');
      const groups = await a.$$eval('.qn-wird', (gs) => gs.map((g) => [...g.querySelectorAll('.qn')].map((c) => (((c.querySelector('.qn-pg') || {}).textContent || '').match(/^(?:ص|p\.) \S+/) || [''])[0] + '|' + c.className.match(/k-(\w+)/)[1])));
      assert(groups[1].join(',') === 'ص ٥|note,ص ٦|hl,ص ٧|ink,ص ٨|ink', 'portion 2: ' + JSON.stringify(groups));
      const c7 = await a.$eval('.qn.k-ink', (e) => ({ kind: e.querySelector('.kind').textContent.trim(), img: (e.querySelector('.qn-crop') || {}).src || '', text: (e.querySelector('.qn-text') || {}).textContent || '', star: !!e.querySelector('.qn-star') }));
      assert(c7.kind === 'خط إيدي' && c7.img.startsWith('data:image/') && c7.text.includes('كلمة على الهامش') && !c7.star, 'card: ' + JSON.stringify(Object.assign({}, c7, { img: c7.img.slice(0, 30) })));
      await a.$eval('.qn.k-ink', (e) => e.scrollIntoView({ block: 'center' }));
      await shot(a, 'nb-ink-cards');
      await a.click('[data-act="qn-kind"][data-v="note"]');
      await until(a, 'filtered', () => !document.querySelector('.qn.k-ink') && document.querySelector('.qn.k-note'));
      await a.click('[data-act="qn-kind"][data-v=""]');
      await a.waitForSelector('.qn.k-ink');
      await a.fill('#qn-q', 'الهامش');
      await until(a, 'found by its words', () => document.querySelectorAll('.qn').length === 1 && document.querySelector('.qn.k-ink'));
      await a.fill('#qn-q', '');
      await a.waitForSelector('.qn.k-note');
      await a.click('.qn.k-ink .qn-main');
      await a.waitForSelector('.pg[data-p="7"] canvas', { timeout: 20000 });
      await a.evaluate(() => window.A.R.close(true));
      await closeAll(a);
      return groups[1].join(', ');
    });

    await step('Ink in the text and the PDF report: «ص ٧ — خط إيدي», its words or «(خط بالإيد من غير كلام)», a picture per page; the sheet counts it and has its switch', async () => {
      await a.evaluate((id) => window.A.V.exportSheet({ b: id }), bookId);
      await a.waitForSelector('.ex .ex-fmts');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="me"]');
      await until(a, 'ink counted', () => /خط إيدي في صفحتين/.test(document.getElementById('ex-count').textContent));
      assert(await a.$('.ex-sw [data-ink]'), 'no ink switch');
      await shot(a, 'nb-ink-export');
      await a.click('.ex-sw:has([data-ink]) .switch');
      await until(a, 'ink off', () => !/خط إيد/.test(document.getElementById('ex-count').textContent));
      await a.click('.ex-sw:has([data-ink]) .switch');
      await until(a, 'ink on', () => /خط إيدي في صفحتين/.test(document.getElementById('ex-count').textContent));
      await a.click('.ex-fmt[data-fmt="text"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'text made', () => window.A.V.lastExport && /\.txt$/.test(window.A.V.lastExport.filename));
      const t = await lastText(a);
      fs.writeFileSync(path.join(tmp, 'notes-ink.txt'), t);
      for (const want of ['• ص ٧ — خط إيدي — محمود\nكلمة على الهامش', '• ص ٨ — خط إيدي — محمود\n(خط بالإيد من غير كلام)', 'خط إيدي في صفحتين']) assert(t.includes(want), `missing «${want}» in:\n` + t.slice(0, 1400));
      assert(t.indexOf('ص ٦ —') < t.indexOf('ص ٧ — خط إيدي') && t.indexOf('ص ٨ — خط إيدي') < t.indexOf('ص ٩ —'), 'ink out of page order');
      // the report
      const gs = await a.evaluate((bookId) => {
        const { Export } = window.A;
        const o = { b: bookId, who: 'me', people: new Set(), kinds: new Set(['quote', 'hl', 'note', 'q', 'take']), replies: true, ink: true };
        const g = Export.gather(o);
        return Export.groups(g.notes, o, g.ink).map((x) => ({ ink: x.ink.length, recs: x.notes.filter((n) => n.kind === 'ink').map((n) => ({ page: n.page, crop: n.crop.slice(0, 15), rect: n.rect })) }));
      }, bookId);
      assert(gs.length === 1 && gs[0].ink === 2 && gs[0].recs.every((r) => r.crop.startsWith('data:image/') && r.rect.w > 0), 'records: ' + JSON.stringify(gs));
      await a.click('.ex-fmt[data-fmt="pdf"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'report made', () => window.A.V.lastExport && /\.pdf$/.test(window.A.V.lastExport.filename) && !document.querySelector('.ex.busy'), null, 30000);
      const r = await drawPdf(a, [1, 2, 3], 'nb-ink-report');
      fs.writeFileSync(path.join(tmp, 'report-ink.pdf'), await lastBytes(a));
      await closeAll(a);
      return `report ${r.n} pages`;
    });

    await step('The book with our notes: /Ink, /Line, /Square, /Circle and /FreeText on pages 7 and 8, drawn in place by pdf.js and by poppler (pdftoppm)', async () => {
      await a.evaluate((id) => window.A.V.exportSheet({ b: id }), bookId);
      await a.waitForSelector('.ex .ex-fmts');
      await a.click('.ex-fmt[data-fmt="book"]');
      await a.$eval('.ex-book [data-onpage]', (e) => e.checked && e.click());
      await a.click('.ex-book [data-colorby="mark"]');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="me"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'annotated', () => window.A.V.lastExport && /بالملاحظات/.test(window.A.V.lastExport.filename) && !document.querySelector('.ex.busy'), null, 40000);
      const file = path.join(tmp, 'book-with-ink.pdf');
      fs.writeFileSync(file, await lastBytes(a));
      const r = await drawPdf(a, [1, 8, 9], 'nb-ink-book', 1.4);
      const p7 = r.pages.find((x) => x.i === 8), p8 = r.pages.find((x) => x.i === 9);
      const subs = (pg) => pg.anns.map((x) => x.sub).sort().join(',');
      assert(subs(p7) === 'FreeText,Ink,Ink,Ink,Line,Square', 'page 7: ' + subs(p7));
      assert(subs(p8) === 'Circle,Ink', 'page 8: ' + subs(p8));
      const ft = p7.anns.find((x) => x.sub === 'FreeText');
      assert(ft.contents.includes('كلمة على الهامش'), 'free text: ' + JSON.stringify(ft));
      // the highlighter band's box: across 15–85% of the page, at 44% down
      const [x0, y0, x1, y1] = p7.view, W = x1 - x0, Hh = y1 - y0;
      const band = p7.anns.filter((x) => x.sub === 'Ink').find((x) => x.rect[2] - x.rect[0] > W * 0.6);
      assert(band && Math.abs((band.rect[1] + band.rect[3]) / 2 - (y1 - 0.44 * Hh)) < 2 && Math.abs(band.rect[0] - (x0 + 0.15 * W)) < 0.03 * W, 'band: ' + JSON.stringify({ band, view: p7.view }));
      // poppler: draw the page with and without the ink, and see where they differ
      const pop = (pdf, pg, out) => execSync(`pdftoppm -r 72 -f ${pg} -l ${pg} -png -singlefile "${pdf}" "${out}"`);
      pop(file, 8, path.join(H.SHOTS, 'nb-ink-poppler-p7'));
      pop(file, 9, path.join(H.SHOTS, 'nb-ink-poppler-p8'));
      pop(path.join(tmp, 'book-with-notes.pdf'), 8, path.join(tmp, 'plain-p7'));
      const png = (f) => fs.readFileSync(f).toString('base64');
      const items = inkDocs.p7.s.map((it) => ({ i: it.i, box: it.t === 'tx' ? [it.x, it.y, it.x + it.w, it.y + 600] : [Math.min(...it.p.filter((_, k) => k % 2 === 0)), Math.min(...it.p.filter((_, k) => k % 2 === 1)), Math.max(...it.p.filter((_, k) => k % 2 === 0)), Math.max(...it.p.filter((_, k) => k % 2 === 1))] }));
      const d = await a.evaluate(
        async ({ a64, b64, items }) => {
          const load = (s) => new Promise((r) => { const im = new Image(); im.onload = () => r(im); im.src = 'data:image/png;base64,' + s; });
          const [ia, ib] = await Promise.all([load(a64), load(b64)]);
          const data = (im) => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); return x.getImageData(0, 0, im.width, im.height).data; };
          const A0 = data(ia), B0 = data(ib), w = ia.width, h = ia.height;
          const pad = 0.025;
          const inBox = (px, py, b) => px >= (b[0] / 1e4 - pad) * w && px <= (b[2] / 1e4 + pad) * w && py >= (b[1] / 1e4 - pad) * h && py <= (b[3] / 1e4 + pad) * h;
          const per = {};
          let out = 0;
          for (let py = 0; py < h; py++)
            for (let px = 0; px < w; px++) {
              const k = (py * w + px) * 4;
              if (Math.abs(A0[k] - B0[k]) + Math.abs(A0[k + 1] - B0[k + 1]) + Math.abs(A0[k + 2] - B0[k + 2]) < 60) continue;
              let hit = false;
              for (const it of items) if (inBox(px, py, it.box)) (per[it.i] = (per[it.i] || 0) + 1), (hit = true);
              if (!hit) out++;
            }
          return { per, out, size: [w, h], same: ia.width === ib.width && ia.height === ib.height };
        },
        { a64: png(path.join(H.SHOTS, 'nb-ink-poppler-p7.png')), b64: png(path.join(tmp, 'plain-p7.png')), items },
      );
      assert(d.same, 'page sizes differ: ' + JSON.stringify(d));
      for (const it of items) assert((d.per[it.i] || 0) > 30, `poppler drew nothing at ${it.i}: ` + JSON.stringify(d));
      assert(d.out < 40, 'poppler drew ink away from its place: ' + JSON.stringify(d));
      await closeAll(a);
      return `poppler: ${JSON.stringify(d.per)}, ${d.out} px elsewhere`;
    });

    /* ---------- «خط إيدي» shared with the circle (col 'ink'): a friend's pages go out when «who» includes her ---------- */
    await step('A friend\'s shared ink: out with «أنا بس»; in the text, the report and the book with our notes (her name and colour) with «الحلقة كلها»; her p. 30 stays out (no spoilers); a backup keeps my own only, with «sh»', async () => {
      const ub = await b.evaluate(async (bookId) => {
        const { D, S, U } = window.A;
        const mk = (page, s) => D.set(`ink/${S.me}~${bookId}~${page}`, { b: bookId, page, by: S.me, at: U.nowIso(), v: 1, ar: 1414, s });
        await mk(9, [
          { t: 'pen', i: 's1', c: 'r', w: 56, p: [2000, 3000, 3000, 2600, 4000, 3200, 5000, 2700, 6000, 3100] },
          { t: 'hl', i: 's2', c: 2, w: 380, sn: 1, p: [1500, 6200, 8500, 6200] },
          { t: 'tx', i: 's3', c: 'b', z: 300, x: 2500, y: 4500, w: 5000, d: 'r', tx: 'سارة كتبت هنا', ls: ['سارة كتبت هنا'] },
        ]);
        await mk(30, [{ t: 'pen', i: 's4', c: 'k', w: 42, p: [2000, 2000, 6000, 2400] }]);
        return S.me;
      }, bookId);
      // my p. 7 is shared with the circle (sh), as the pen's pill sets it
      await a.evaluate(async (bookId) => {
        const { D, S } = window.A;
        const d = Object.assign({}, S.myInk.get(bookId + '~7'), { sh: 1 });
        delete d.id;
        await D.set(`data/users/${S.me}/my/ink/${bookId}~7`, d);
      }, bookId);
      await until(a, 'her ink here', (k) => window.A.S.ink && window.A.S.ink.has(k + '~9') && window.A.S.ink.has(k + '~30'), `${ub}~${bookId}`);
      await until(a, 'p. 7 shared', (b) => window.A.S.myInk.get(b + '~7').sh === 1, bookId);
      const g = await a.evaluate((bookId) => {
        const { Export } = window.A;
        const o = (who) => ({ b: bookId, who, people: new Set(), kinds: new Set(['quote', 'hl', 'note', 'q', 'take']), replies: true, ink: true, fmt: 'text' });
        const me = Export.gather(o('me')), all = Export.gather(o('all'));
        const recs = Export.groups(all.notes, o('all'), all.ink)[0].notes.filter((n) => n.kind === 'ink' && !n.mine).map((n) => ({ id: n.id, by: n.by, name: n.name, col: n.col, page: n.page, crop: !!n.crop }));
        return { me: me.ink.map((d) => (d.by || '') + ':' + d.page), all: all.ink.map((d) => (d.by || '') + ':' + d.page), hidden: all.hiddenInk, recs };
      }, bookId);
      assert(!g.me.some((x) => x.startsWith(ub)), '«me» has her ink: ' + JSON.stringify(g));
      assert(g.all.includes(`${ub}:9`) && !g.all.includes(`${ub}:30`) && g.hidden === 1, '«all»: ' + JSON.stringify(g));
      assert(g.recs.length === 1 && g.recs[0].name === 'سارة' && /^#[0-9a-f]{6}$/i.test(g.recs[0].col) && g.recs[0].crop, 'her record: ' + JSON.stringify(g.recs));
      // the sheet: «الحلقة كلها» counts her page and says one is waiting past my reach
      await a.evaluate((id) => window.A.V.exportSheet({ b: id }), bookId);
      await a.waitForSelector('.ex .ex-fmts');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="all"]');
      await until(a, 'her page counted', () => /خط إيد في ٣ صفحات/.test(document.getElementById('ex-count').textContent) && /مستخبي لحد ما توصل له/.test(document.getElementById('ex-count').textContent));
      await shot(a, 'nb-ink-friend-export');
      // text
      await a.click('.ex-fmt[data-fmt="text"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'text made', () => window.A.V.lastExport && /\.txt$/.test(window.A.V.lastExport.filename));
      const t = await lastText(a);
      fs.writeFileSync(path.join(tmp, 'notes-ink-friend.txt'), t);
      assert(t.includes('• ص ٩ — خط إيد — سارة\nسارة كتبت هنا') && t.includes('• ص ٧ — خط إيدي — محمود'), 'text: ' + t.slice(0, 1600));
      assert(!/ص ٣٠ — خط إيد/.test(t), 'her p. 30 is in the text');
      // the report
      await a.click('.ex-fmt[data-fmt="pdf"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'report made', () => window.A.V.lastExport && /\.pdf$/.test(window.A.V.lastExport.filename) && !document.querySelector('.ex.busy'), null, 30000);
      const rep = await drawPdf(a, [1, 2, 3, 4], 'nb-ink-friend-report');
      await closeAll(a);
      // with «أنا بس» none of hers
      await a.evaluate((id) => window.A.V.exportSheet({ b: id }), bookId);
      await a.waitForSelector('.ex .ex-fmts');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="me"]');
      await a.click('.ex-fmt[data-fmt="text"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'text made', () => window.A.V.lastExport && /\.txt$/.test(window.A.V.lastExport.filename));
      const tm = await lastText(a);
      assert(!tm.includes('سارة كتبت هنا') && !/خط إيد — سارة/.test(tm), '«me» text has her ink');
      await closeAll(a);
      // the book with our notes: her strokes on p. 9 (file page 10) as /Ink and /FreeText in her name; none on p. 30
      await a.evaluate((id) => window.A.V.exportSheet({ b: id }), bookId);
      await a.waitForSelector('.ex .ex-fmts');
      await a.click('.ex-fmt[data-fmt="book"]');
      await a.$eval('.ex-book [data-onpage]', (e) => !e.checked && e.click());
      await a.click('.ex-book [data-colorby="person"]');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="all"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'annotated', () => window.A.V.lastExport && /بالملاحظات/.test(window.A.V.lastExport.filename) && !document.querySelector('.ex.busy'), null, 40000);
      fs.writeFileSync(path.join(tmp, 'book-with-friend-ink.pdf'), await lastBytes(a));
      const r = await drawPdf(a, [1, 8, 10, 31], 'nb-ink-friend-book', 1.4);
      const p9 = r.pages.find((x) => x.i === 10), p30 = r.pages.find((x) => x.i === 31), p7 = r.pages.find((x) => x.i === 8);
      const hers = (pg) => pg.anns.filter((x) => ['Ink', 'FreeText'].includes(x.sub) && x.title === 'سارة');
      assert(hers(p9).length === 3 && hers(p9).some((x) => x.sub === 'FreeText' && x.contents.includes('سارة كتبت هنا')), 'p. 9: ' + JSON.stringify(p9.anns));
      assert(!hers(p30).length, 'her p. 30 went in: ' + JSON.stringify(p30.anns));
      assert(p7.anns.some((x) => x.sub === 'Ink' && x.title === 'محمود'), 'my p. 7: ' + JSON.stringify(p7.anns.map((x) => [x.sub, x.title])));
      await closeAll(a);
      // a backup with «الحلقة كلها»: her notes as before, but ink is mine only, and p. 7 keeps «sh»
      await a.evaluate(() => window.A.V.exportSheet({ fmt: 'backup' }));
      await a.waitForSelector('.ex-fmt[data-fmt="backup"].on');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="all"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'backup made', () => window.A.V.lastExport && /\.json$/.test(window.A.V.lastExport.filename));
      const j = JSON.parse(await lastText(a));
      await closeAll(a);
      assert(j.ink.length === 3 && !j.ink.some((e) => e.key === bookId && (e.page === 9 || e.page === 30)), 'backup ink: ' + JSON.stringify(j.ink.map((e) => [e.key, e.page])));
      const e7 = j.ink.find((e) => e.key === bookId && e.page === 7);
      assert(e7 && e7.sh === 1 && !('sh' in j.ink.find((e) => e.page === 8)), 'sh in the backup: ' + JSON.stringify(j.ink.map((e) => [e.page, e.sh])));
      return `«all»: ${g.all.join(', ')}; report ${rep.n} pages; p. 9 annotations ${hers(p9).map((x) => x.sub).join(',')}`;
    });

    await step('A member with an old plain mark (☕) is the chick in the export too (notes, ink, the keepsake\'s people), as on screen', async () => {
      const ub = await b.evaluate(() => window.A.S.me);
      const old = await b.evaluate(() => (window.A.S.members.get(window.A.S.me) || {}).emoji || '');
      await b.evaluate(() => window.A.D.updateMe(() => ({ emoji: '☕' })));
      await until(a, 'her ☕', (u) => (window.A.S.members.get(u) || {}).emoji === '☕', ub);
      const g = await a.evaluate(([bookId, ub]) => {
        const { Export, D } = window.A;
        const o = { b: bookId, who: 'all', people: new Set(), kinds: new Set(['quote', 'hl', 'note', 'q', 'take']), replies: true, ink: true, fmt: 'text' };
        const all = Export.gather(o);
        const recs = Export.groups(all.notes, o, all.ink)[0].notes.filter((n) => n.by === ub);
        return { emo: [...new Set(recs.map((n) => n.emo || ''))], kinds: [...new Set(recs.map((n) => n.kind))], av: D.avatar(ub) };
      }, [bookId, ub]);
      await b.evaluate((e) => window.A.D.updateMe(() => ({ emoji: e })), old);
      assert(g.emo.length === 1 && g.emo[0] === '🐣' && g.kinds.includes('ink') && g.av.includes('🐣'), 'her records: ' + JSON.stringify(g));
      return JSON.stringify(g.kinds);
    });

    await step('Ink backup and restore: the backup holds «ink» (no ink records in notes); a lost page and a lost item come back; again → nothing', async () => {
      await a.evaluate(() => window.A.V.exportSheet({ fmt: 'backup' }));
      await a.waitForSelector('.ex-fmt[data-fmt="backup"].on');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="me"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'backup made', () => window.A.V.lastExport && /\.json$/.test(window.A.V.lastExport.filename));
      const j = JSON.parse(await lastText(a));
      inkBackupFile = path.join(tmp, 'backup-ink.json');
      fs.writeFileSync(inkBackupFile, JSON.stringify(j));
      assert(Array.isArray(j.ink) && j.ink.length === 3, 'ink: ' + JSON.stringify(j.ink && j.ink.map((e) => [e.key, e.page])));
      assert(!j.notes.some((n) => n.kind === 'ink' || String(n.id).startsWith('ink:')), 'ink records in notes');
      const e7 = j.ink.find((e) => e.key === bookId && e.page === 7);
      assert(e7 && e7.s.length === 6 && e7.ar === 1414 && e7.sh === 1, 'page 7: ' + JSON.stringify(e7).slice(0, 200));
      assert(j.books.some((b) => b.key === 'my-ink1'), 'the ink-only book in books');
      await closeAll(a);
      // lose page 7 and one item of page 8
      await a.evaluate(async (bookId) => {
        const { D, S } = window.A;
        await D.del(`data/users/${S.me}/my/ink/${bookId}~7`);
        const p8 = S.myInk.get(`${bookId}~8`);
        const body = Object.assign({}, p8, { s: p8.s.slice(0, 1) });
        delete body.id;
        await D.set(`data/users/${S.me}/my/ink/${bookId}~8`, body);
      }, bookId);
      await until(a, 'lost', (b) => !window.A.S.myInk.has(b + '~7') && window.A.S.myInk.get(b + '~8').s.length === 1, bookId);
      await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
      await a.click('[data-act="qn-menu"]');
      await pickFile(a, '.mi:has-text("استورد")', inkBackupFile);
      await a.waitForSelector('.imp .imp-books li');
      const sum = await a.$eval('.imp .ex-count', (e) => e.textContent.replace(/\s+/g, ' '));
      assert(/خط إيدك في صفحتين يرجع/.test(sum), 'summary: ' + sum);
      await shot(a, 'nb-ink-import');
      await a.click('.imp [data-run]');
      await until(a, 'back', (b) => window.A.S.myInk.has(b + '~7') && window.A.S.myInk.get(b + '~7').s.length === 6 && window.A.S.myInk.get(b + '~8').s.length === 2, bookId);
      const p8 = await a.evaluate((b) => window.A.S.myInk.get(b + '~8').s.map((x) => x.i).join(), bookId);
      assert(p8 === 'b1,b2', 'page 8 items: ' + p8);
      await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
      await a.click('[data-act="qn-menu"]');
      await pickFile(a, '.mi:has-text("استورد")', inkBackupFile);
      await a.waitForSelector('.imp .ex-count.none');
      assert(await a.$eval('.imp [data-run]', (e) => e.disabled), 'import on with nothing new');
      await closeAll(a);
      return sum;
    });

    await step('Drawn with the pen (Ink.apply, not seeded): it saves an ISO time, and the report, the book with notes, the text and the backup all come out', async () => {
      const errs = [];
      const onErr = (m) => m.type() === 'error' && /Invalid time|RangeError|export/i.test(m.text()) && errs.push(m.text());
      a.on('console', onErr);
      await a.evaluate((b) => window.A.Ink.apply(b, 7, { add: [{ t: 'pen', c: 'r', w: 42, p: [2000, 9000, 3000, 9200, 4000, 9000] }], label: 'test' }), bookId);
      await a.evaluate(() => window.A.Ink.flush());
      await until(a, 'drawn page saved', (b) => { const d = window.A.S.myInk.get(b + '~7'); return d && d.s.length === 7; }, bookId, 10000);
      const at = await a.evaluate((b) => window.A.S.myInk.get(b + '~7').at, bookId);
      assert(typeof at === 'string' && /^\d{4}-\d\d-\d\dT/.test(at) && !isNaN(Date.parse(at)), 'the pen saved at = ' + JSON.stringify(at));
      const made = [];
      for (const fmt of ['pdf', 'book', 'text']) {
        await a.evaluate((id) => window.A.V.exportSheet({ b: id }), bookId);
        await a.waitForSelector('.ex .ex-fmts');
        await a.$eval('.ex-more', (d) => (d.open = true));
        await a.click('[data-who="me"]');
        await a.click(`.ex-fmt[data-fmt="${fmt}"]`);
        await a.evaluate(() => (window.A.V.lastExport = null));
        await a.click('.ex [data-run]');
        const re = { pdf: /\.pdf$/, book: /بالملاحظات/, text: /\.txt$/ }[fmt];
        await until(a, fmt + ' made', (s) => window.A.V.lastExport && new RegExp(s).test(window.A.V.lastExport.filename) && !document.querySelector('.ex.busy'), re.source, 40000);
        made.push(fmt);
        if (fmt === 'pdf') await drawPdf(a, [1, 2, 3], 'nb-ink-drawn-report');
        await closeAll(a);
      }
      await a.evaluate(() => window.A.V.exportSheet({ fmt: 'backup' }));
      await a.waitForSelector('.ex-fmt[data-fmt="backup"].on');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="me"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'backup made', () => window.A.V.lastExport && /\.json$/.test(window.A.V.lastExport.filename));
      const j = JSON.parse(await lastText(a));
      await closeAll(a);
      const bad = j.ink.filter((e) => typeof e.at !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(e.at));
      assert(!bad.length, 'backup ink times: ' + JSON.stringify(bad.map((e) => [e.page, e.at])));
      // the shelf sorts by the newest thing: the book just drawn in comes first
      await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
      await a.waitForSelector('.qn-shelf .qn-bk');
      const first = await a.$eval('.qn-shelf .qn-bk', (e) => e.dataset.v);
      assert(first === bookId, 'shelf first: ' + first);
      a.off('console', onErr);
      assert(!errs.length, 'console: ' + errs.join(' | '));
      // take the drawn stroke out again
      const id = await a.evaluate((b) => window.A.S.myInk.get(b + '~7').s[6].i, bookId);
      await a.evaluate(([b, id]) => window.A.Ink.apply(b, 7, { rm: [id] }), [bookId, id]);
      await a.evaluate(() => window.A.Ink.flush());
      await until(a, 'stroke out', (b) => window.A.S.myInk.get(b + '~7').s.length === 6, bookId, 10000);
      await closeAll(a);
      return `${made.join(', ')}, backup; at ${at}`;
    });

    /* ---------- pictures (R2): lines in the text and the backup, a row in the notebook; never files ---------- */
    let picBackupFile, picIds;
    await step('Pictures: two of mine on the circle book (a caption on p. 3, one for the whole book), one of hers far ahead, «صوري» on a private book with nothing else', async () => {
      await closeAll(a);
      picIds = { cap: 'nbpic-cap1', book: 'nbpic-book1', far: 'nbpic-far1', mine: 'nbpic-my1' };
      // a picture doc as the guard wants it: files in my own folder of the book, uploaded first (the full one, then
      // its «_t» thumbnail): small real WebP pictures drawn in the page
      const putFiles = async (page, files) =>
        page.evaluate(async (files) => {
          const webp = (w, h, col) =>
            new Promise((res, rej) => {
              const c = document.createElement('canvas');
              c.width = w;
              c.height = h;
              const x = c.getContext('2d');
              x.fillStyle = col;
              x.fillRect(0, 0, w, h);
              x.fillStyle = '#f4ead8';
              x.fillRect(w / 4, h / 4, w / 2, h / 2);
              c.toBlob((bl) => (bl && bl.type === 'image/webp' ? res(bl) : rej(new Error('no webp: ' + (bl && bl.type)))), 'image/webp', 0.8);
            });
          const out = {};
          for (const f of files) {
            const full = await webp(f.w, f.h, f.col);
            const th = await webp(Math.round(f.w / 4), Math.round(f.h / 4), f.col);
            await window.A.P.pics.upload(f.path, full, 'image/webp');
            await window.A.P.pics.upload(f.path.replace(/\.webp$/, '_t.webp'), th, 'image/webp');
            out[f.path] = { kb: Math.max(1, Math.ceil(full.size / 1024)), tkb: Math.max(1, Math.ceil(th.size / 1024)) };
          }
          return out;
        }, files);
      const ids = await a.evaluate(() => ({ C: (window.A.P.pics && window.A.P.pics.circle()) || window.A.P.circle().id, me: window.A.S.me }));
      const bMe = await b.evaluate(() => window.A.S.me);
      const pa = (id) => `${ids.C}/${bookId}/${ids.me}/${id}.webp`;
      const pPriv = `${ids.C}/private/${ids.me}/pics/${picIds.mine}.webp`;
      const pFar = `${ids.C}/${bookId}/${bMe}/${picIds.far}.webp`;
      const sizes = Object.assign(
        await putFiles(a, [
          { path: pa(picIds.cap), w: 1200, h: 900, col: '#806040' },
          { path: pa(picIds.book), w: 1200, h: 900, col: '#604080' },
          { path: pPriv, w: 800, h: 800, col: '#406080' },
        ]),
        await putFiles(b, [{ path: pFar, w: 1200, h: 900, col: '#406040' }]),
      );
      await a.evaluate(
        async ({ bookId, picIds, pa, pPriv, sizes }) => {
          const { D, S } = window.A;
          const doc = (id, extra) => Object.assign({ b: bookId, by: S.me, at: new Date().toISOString(), path: pa[id], th: pa[id].replace(/\.webp$/, '_t.webp'), w: 1200, h: 900, bg: '#806040' }, sizes[pa[id]], extra);
          await D.set(`pics/${picIds.cap}`, doc(picIds.cap, { cap: 'خريطة الرحلة', pl: { k: 'p', from: 3, to: 3 } }));
          await D.set(`pics/${picIds.book}`, doc(picIds.book, { pl: { k: 'book' } }));
          const at = new Date().toISOString();
          await D.set(D.myBookPath('my-pic1'), { title: 'ألبوم صوري', author: 'محمود', pages: 10, lang: 'ar', status: 'reading', addedAt: at, parts: [] });
          await D.set(`data/users/${S.me}/my/pics/${picIds.mine}`, Object.assign({ b: 'my-pic1', by: S.me, at, path: pPriv, th: pPriv.replace(/\.webp$/, '_t.webp'), w: 800, h: 800, bg: '#406080', cap: 'غلاف الألبوم', pl: { k: 'book' } }, sizes[pPriv]));
        },
        { bookId, picIds, pa: { [picIds.cap]: pa(picIds.cap), [picIds.book]: pa(picIds.book) }, pPriv, sizes },
      );
      await b.evaluate(
        async ({ bookId, picIds, pFar, sizes }) => {
          const { D, S } = window.A;
          const id = picIds.far;
          await D.set(`pics/${id}`, Object.assign({ b: bookId, by: S.me, at: new Date().toISOString(), path: pFar, th: pFar.replace(/\.webp$/, '_t.webp'), w: 1200, h: 900, bg: '#406040', cap: 'صورة من آخر الكتاب', pl: { k: 'p', from: 30, to: 31 } }, sizes[pFar]));
        },
        { bookId, picIds, pFar, sizes },
      );
      await until(a, 'the pictures are in', ({ bookId }) => window.A.Pics && window.A.Pics.of(bookId).length === 3 && window.A.Pics.of('my-pic1').length === 1, { bookId }, 15000);
      const r = await a.evaluate(({ bookId, far }) => ({ locked: window.A.Pics.locked(window.A.S.pics.get(far)), n: window.A.Pics.of(bookId).length }), { bookId, far: picIds.far });
      assert(r.locked, 'her picture on p. 30 should be a spoiler for me: ' + JSON.stringify(r));
      return `circle ${r.n}, mine 1 (her p. 30 locked)`;
    });

    await step('Pictures in the notebook: the picture-only private book on the shelf (🖼), «🖼 صور الكتاب ٣» in the book view opens the book page\'s «الصور» tab (R3), «🖼 صوري ١» on the private book opens «صوري»', async () => {
      await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
      await a.waitForSelector('.qn-shelf .qn-bk');
      const tiles = await a.$$eval('.qn-shelf .qn-bk', (x) => x.map((e) => ({ t: e.querySelector('b').textContent, n: +e.dataset.n, pic: !!e.querySelector('.qn-bk-pic') })));
      const alb = tiles.find((t) => t.t === 'ألبوم صوري');
      assert(alb && alb.pic && alb.n === 0, 'the picture-only book on the shelf: ' + JSON.stringify(tiles));
      await a.evaluate((id) => window.A.V.go('quotes', { bk: id, v: 'books' }), bookId);
      await a.waitForSelector('.qn-bookpage [data-act="qn-pics"]');
      const row = await a.$eval('[data-act="qn-pics"]', (e) => e.textContent.replace(/\s+/g, ' ').trim());
      assert(/صور الكتاب/.test(row) && /٣/.test(row), 'row: ' + row);
      await shot(a, 'nb-pics-row');
      await a.click('[data-act="qn-pics"]');
      await a.waitForSelector('#screen .bookpage .ptab .pg-grid');
      const g = await a.evaluate(() => ({ route: window.A.V.state.route, tab: (window.A.V.state.opts || {}).tab, open: document.querySelectorAll('#screen .ptab .pg-it[data-pg]').length, lock: document.querySelectorAll('#screen .ptab .pg-it.lock').length }));
      assert(g.open === 2 && g.lock === 1 && g.tab === 'pics', 'tab: ' + JSON.stringify(g));
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('quotes', { bk: 'my-pic1', v: 'books' }));
      await a.waitForSelector('.qn-bookpage [data-act="qn-pics"]');
      const row2 = await a.$eval('[data-act="qn-pics"]', (e) => e.textContent.replace(/\s+/g, ' ').trim());
      assert(/صوري/.test(row2) && /١/.test(row2), 'private row: ' + row2);
      await a.click('[data-act="qn-pics"]');
      await a.waitForSelector('.pg-sheet .ptab .pg-it');
      await closeAll(a);
      assert(!(await a.$('.qn-bookpage .empty')), 'an empty «nothing matches» under a picture-only book');
      // no row for a book from outside the app (Kindle)
      const kx = await a.evaluate(() => [...window.A.S.myNotes.values()].find((n) => n.xb));
      if (kx) {
        await a.evaluate((k) => window.A.V.go('quotes', { bk: 'x:' + k, v: 'books' }), kx.xb);
        await a.waitForSelector('.qn-bookpage');
        assert(!(await a.$('[data-act="qn-pics"]')), 'a pictures row on a Kindle book');
      }
      return `${row} | ${row2}`;
    });

    await step('Pictures in the text: a line each (caption or «📷 صورة», place, name); hers past my reach left out; the sheet says they go as lines only', async () => {
      await a.evaluate((id) => window.A.V.exportSheet({ b: id, fmt: 'text' }), bookId);
      await a.waitForSelector('.ex .ex-fmts');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="all"]');
      await a.waitForSelector('.ex .ex-pics');
      const hint = await a.$eval('.ex .ex-pics', (e) => e.textContent);
      assert(/سطور بس/.test(hint), 'hint: ' + hint);
      const count = await a.$eval('#ex-count', (e) => e.textContent.replace(/\s+/g, ' '));
      assert(/صور/.test(count) && /مستخبية/.test(count), 'count: ' + count);
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'text made', () => window.A.V.lastExport && /\.txt$/.test(window.A.V.lastExport.filename));
      const t = await lastText(a);
      fs.writeFileSync(path.join(tmp, 'notes-pics.txt'), t);
      for (const want of ['🖼 الصور', '📷 خريطة الرحلة — ص ٣ — محمود', '📷 صورة — الكتاب كله — محمود']) assert(t.includes(want), `missing «${want}» in:\n` + t.slice(-700));
      assert(!t.includes('صورة من آخر الكتاب'), 'the spoiler picture went out');
      assert(!/\.webp|https?:/.test(t), 'a path or link in the text');
      // the PDF shapes carry no picture lines (and no hint)
      await a.click('.ex-fmt[data-fmt="pdf"]');
      await T(200);
      assert(!(await a.$('.ex .ex-pics')), 'the hint on the PDF');
      await closeAll(a);
      return t.split('\n').filter((l) => l.startsWith('• 📷')).join(' | ');
    });

    await step('Pictures in the backup: a top-level «pics» (mine, the private «صوري» too; no paths); a restore doesn\'t make them pictures and says so', async () => {
      await a.evaluate(() => window.A.V.exportSheet({ fmt: 'backup' }));
      await a.waitForSelector('.ex-fmt[data-fmt="backup"].on');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="me"]');
      await a.waitForSelector('.ex .ex-pics');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'backup made', () => window.A.V.lastExport && /\.json$/.test(window.A.V.lastExport.filename));
      const j = JSON.parse(await lastText(a));
      assert(Array.isArray(j.pics) && j.pics.length === 3, 'pics: ' + JSON.stringify(j.pics));
      const cap = j.pics.find((x) => x.id === picIds.cap), whole = j.pics.find((x) => x.id === picIds.book), mine = j.pics.find((x) => x.id === picIds.mine);
      assert(cap && cap.key === bookId && cap.cap === 'خريطة الرحلة' && cap.pl.k === 'p' && cap.pl.from === 3 && cap.pl.to === 3 && cap.pl.label === 'ص ٣' && cap.name === 'محمود' && cap.at && cap.w === 1200 && cap.h === 900, 'p. 3: ' + JSON.stringify(cap));
      assert(whole && whole.pl.k === 'book' && whole.pl.label === 'الكتاب كله' && whole.cap === '', 'whole book: ' + JSON.stringify(whole));
      assert(mine && mine.priv && mine.key === 'my-pic1' && mine.title === 'ألبوم صوري', '«صوري»: ' + JSON.stringify(mine));
      assert(!j.pics.some((x) => x.id === picIds.far), 'her picture in my backup');
      assert(!JSON.stringify(j.pics).match(/webp|path|"th"|https?:/), 'files or links in the backup: ' + JSON.stringify(j.pics));
      assert(j.books.some((x) => x.key === 'my-pic1'), 'the picture-only book in books');
      await closeAll(a);
      // restore: the same backup plus one new note on the private book, and (by hand) a picture someone else posted
      j.notes.push({ id: 'nbpic-note1', key: 'my-pic1', b: 'my-pic1', page: 2, rect: null, kind: 'note', color: '', text: 'ملاحظة على الألبوم من النسخة', at: new Date().toISOString(), edited: '', by: j.me, name: 'محمود', mine: true, priv: true, wid: '', crop: '', replies: [] });
      const otherAt = '2026-11-20T10:00:00.000Z';
      j.pics.push({ id: 'nbpic-other1', key: bookId, title: cap.title, cap: 'صورة من منى', pl: { k: 'p', from: 5, to: 6, label: 'ص ٥–٦' }, by: 'u-mona-elsewhere', name: 'منى', at: otherAt, w: 900, h: 1200, priv: false, mine: false });
      picBackupFile = path.join(tmp, 'backup-pics.json');
      fs.writeFileSync(picBackupFile, JSON.stringify(j));
      const counts = () => a.evaluate(() => ({ c: window.A.S.pics.size, m: window.A.S.myPics.size, notes: [...window.A.S.myNotes.values()].filter((n) => n.kind !== 'arch').length }));
      const picDocs = async () => (await env.fake.sql("select count(*)::int as n from public.docs where col = 'pics'"))[0].n;
      const before = await counts();
      const docs0 = await picDocs();
      const importFile = async (file) => {
        await closeAll(a);
        await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
        await a.click('[data-act="qn-menu"]');
        await pickFile(a, '.mi:has-text("استورد")', file);
        await a.waitForSelector('.imp .imp-books li');
      };
      await importFile(picBackupFile);
      const note = await a.$eval('.imp .imp-pics', (e) => e.textContent.replace(/\s+/g, ' '));
      assert(/سطور في «دفتر اقتباساتي»/.test(note) && /ملفات الصور نفسها مش في النسخة/.test(note), 'the sheet: ' + note);
      const books = await a.$$eval('.imp .imp-books li small', (x) => x.map((e) => e.textContent));
      assert(books.some((s) => /📷/.test(s)), 'pictures per book: ' + books.join(' | '));
      const sum = await a.$eval('.imp .ex-count', (e) => e.textContent.replace(/\s+/g, ' '));
      assert(/📷 ٤ صور كسطور في دفترك/.test(sum), 'summary: ' + sum);
      await shot(a, 'nb-pics-import');
      await a.click('.imp [data-run]');
      await until(a, 'the note came in', () => [...window.A.S.myNotes.values()].some((n) => n.text === 'ملاحظة على الألبوم من النسخة'), null, 10000);
      await until(a, 'the picture lines came in', () => [...window.A.S.myNotes.values()].filter((n) => n.pic).length === 4, null, 10000);
      await until(a, 'the toast says so', () => /رجعت سطور في «دفتر اقتباساتي»/.test((document.getElementById('toasts') || {}).textContent || ''), null, 5000);
      const lines = await a.evaluate(() => [...window.A.S.myNotes.values()].filter((n) => n.pic));
      const byText = (t) => lines.find((n) => n.text === t);
      const lCap = byText('📷 خريطة الرحلة'), lWhole = byText('📷 صورة'), lMine = byText('📷 غلاف الألبوم'), lOther = byText('📷 صورة من منى');
      assert(lCap && lCap.b === bookId && lCap.page === 3 && lCap.at === cap.at && !lCap.from && lCap.via === 'backup' && lCap.kind === 'note' && lCap.pic.pl.k === 'p' && lCap.pic.pl.from === 3 && lCap.pic.label === 'ص ٣' && lCap.wid, 'p. 3 line: ' + JSON.stringify(lCap));
      assert(lWhole && lWhole.b === bookId && !lWhole.page && lWhole.at === whole.at && !lWhole.from && lWhole.pic.pl.k === 'book', 'whole-book line: ' + JSON.stringify(lWhole));
      assert(lMine && lMine.b === 'my-pic1' && !lMine.page && lMine.at === mine.at && !lMine.from, '«صوري» line: ' + JSON.stringify(lMine));
      assert(lOther && lOther.b === bookId && lOther.page === 5 && lOther.at === otherAt && lOther.from === 'منى' && lOther.by === j.me && lOther.pic.label === 'ص ٥–٦', 'her line: ' + JSON.stringify(lOther));
      const after = await counts();
      assert(after.c === before.c && after.m === before.m && (await picDocs()) === docs0, `pictures made by the restore: ${JSON.stringify([before, after])}`);
      assert(after.notes === before.notes + 5, `notes added: ${JSON.stringify([before, after])}`);
      // the notebook shows them as lines of mine, the place under the words, hers with her name
      await closeAll(a);
      await a.evaluate((id) => window.A.V.go('quotes', { bk: id, v: 'books' }), bookId);
      await a.waitForSelector('.qn-bookpage .qn .qn-pl');
      const cards = await a.$$eval('.qn-bookpage .qn', (x) => x.map((e) => ({ t: (e.querySelector('.qn-text') || {}).textContent || '', pl: (e.querySelector('.qn-pl') || {}).textContent || '', who: (e.querySelector('.qn-who') || {}).textContent || '' })));
      const cCap = cards.find((c) => c.t === '📷 خريطة الرحلة'), cOther = cards.find((c) => c.t === '📷 صورة من منى');
      assert(cCap && /ص ٣/.test(cCap.pl) && !cCap.who, 'the p. 3 card: ' + JSON.stringify(cards));
      assert(cOther && /ص ٥–٦/.test(cOther.pl) && /منى/.test(cOther.who), 'her card: ' + JSON.stringify(cards));
      await shot(a, 'nb-pics-lines');
      // the same backup again: nothing new, Import off, nothing added
      await importFile(picBackupFile);
      await a.waitForSelector('.imp .ex-count.none');
      assert(await a.$eval('.imp [data-run]', (e) => e.disabled), 'Import on for the same backup');
      const dupT = await a.$eval('.imp .imp-dpics', (e) => e.textContent);
      assert(/٤ صور/.test(dupT), 'dup line: ' + dupT);
      await closeAll(a);
      assert((await counts()).notes === after.notes, 'the same backup twice added something');
      // a pictures-only backup (books + pics; one new picture, the rest already here as lines): Import on, one line in
      const onlyAt = '2026-11-25T08:00:00.000Z';
      const only = Object.assign({}, j, { notes: [], stars: [], ink: [], heads: [], books: j.books.filter((x) => x.key === bookId || x.key === 'my-pic1') });
      only.pics = [...j.pics, { id: 'nbpic-only1', key: bookId, title: cap.title, cap: 'صورة النسخة بس', pl: { k: 'w', from: 1, to: 5, label: 'الورد ١' }, by: j.me, name: 'محمود', at: onlyAt, w: 800, h: 600, priv: false, mine: true }];
      const onlyFile = path.join(tmp, 'backup-pics-only.json');
      fs.writeFileSync(onlyFile, JSON.stringify(only));
      await importFile(onlyFile);
      const sum2 = await a.$eval('.imp .ex-count', (e) => e.textContent.replace(/\s+/g, ' '));
      assert(/📷 صورة واحدة كسطور/.test(sum2) && /٤ صور/.test(sum2), 'pictures-only summary: ' + sum2);
      assert(!(await a.$eval('.imp [data-run]', (e) => e.disabled)), 'Import off for a pictures-only backup');
      await shot(a, 'nb-pics-only-import');
      await a.click('.imp [data-run]');
      await until(a, 'the line came in', () => [...window.A.S.myNotes.values()].some((n) => n.text === '📷 صورة النسخة بس'), null, 10000);
      const lOnly = await a.evaluate(() => [...window.A.S.myNotes.values()].find((n) => n.text === '📷 صورة النسخة بس'));
      assert(lOnly.b === bookId && lOnly.page === 1 && lOnly.at === onlyAt && !lOnly.from && lOnly.pic.pl.k === 'w' && lOnly.pic.pl.to === 5, 'pictures-only line: ' + JSON.stringify(lOnly));
      await T(500);
      const after2 = await counts();
      assert(after2.notes === after.notes + 1 && after2.c === before.c && after2.m === before.m && (await picDocs()) === docs0, `pictures-only: ${JSON.stringify([after, after2])}`);
      // and once more: nothing
      await importFile(onlyFile);
      await a.waitForSelector('.imp .ex-count.none');
      assert(await a.$eval('.imp [data-run]', (e) => e.disabled), 'Import on for the same pictures-only backup');
      await closeAll(a);
      // the lines go out in my next backup as notes (with their place) and don't come back twice from it either
      await a.evaluate(() => window.A.V.exportSheet({ fmt: 'backup' }));
      await a.waitForSelector('.ex-fmt[data-fmt="backup"].on');
      await a.$eval('.ex-more', (d) => (d.open = true));
      await a.click('[data-who="me"]');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'backup made', () => window.A.V.lastExport && /\.json$/.test(window.A.V.lastExport.filename));
      const j2 = JSON.parse(await lastText(a));
      const n2 = j2.notes.find((n) => n.text === '📷 صورة من منى');
      assert(n2 && n2.pic && n2.pic.label === 'ص ٥–٦' && n2.name === 'منى' && !n2.mine, 'a line in the next backup: ' + JSON.stringify(n2));
      const againFile = path.join(tmp, 'backup-pics-again.json');
      fs.writeFileSync(againFile, JSON.stringify(j2));
      await importFile(againFile);
      await a.waitForSelector('.imp .ex-count.none');
      await closeAll(a);
      assert((await counts()).notes === after2.notes, 'the lines came back twice from the next backup');
      // the pictures of one message share their place and time, often with no caption: a line each (by the picture's
      // id); twice adds nothing; a line brought in before ids were kept counts for one of them
      const batchAt = '2026-11-26T09:00:00.000Z';
      const batch = (ids, page) => ids.map((id) => ({ id, key: bookId, title: cap.title, cap: '', pl: { k: 'p', from: page, to: page, label: 'ص ' + page }, by: j.me, name: 'محمود', at: batchAt, w: 800, h: 600, priv: false, mine: true }));
      const atBatch = (page) => a.evaluate(([at, pg]) => [...window.A.S.myNotes.values()].filter((n) => n.pic && n.pic.at === at && n.page === pg).map((n) => n.pic.id || ''), [batchAt, page]);
      const twoFile = path.join(tmp, 'backup-pics-batch.json');
      fs.writeFileSync(twoFile, JSON.stringify(Object.assign({}, only, { pics: batch(['nbpic-b1', 'nbpic-b2', 'nbpic-b3'], 7) })));
      await importFile(twoFile);
      await a.click('.imp [data-run]');
      await until(a, 'three lines', ([at]) => [...window.A.S.myNotes.values()].filter((n) => n.pic && n.pic.at === at && n.page === 7).length === 3, [batchAt], 10000);
      assert((await atBatch(7)).sort().join() === 'nbpic-b1,nbpic-b2,nbpic-b3', 'their ids: ' + (await atBatch(7)).join());
      await importFile(twoFile);
      await a.waitForSelector('.imp .ex-count.none');
      await closeAll(a);
      assert((await atBatch(7)).length === 3, 'the batch came twice');
      // an old line (no id) for p. 9: three pictures of that message → two more lines, not three
      await a.evaluate(([at, b]) => window.A.D.set(window.A.D.myNotePath('i-legacy-b9'), { kind: 'note', text: '📷 صورة', at, via: 'backup', by: window.A.S.me, b, page: 9, pic: { pl: { k: 'p', from: 9, to: 9 }, label: 'ص 9', cap: '', at } }), [batchAt, bookId]);
      await until(a, 'the old line', () => window.A.S.myNotes.has('i-legacy-b9'));
      const nineFile = path.join(tmp, 'backup-pics-batch9.json');
      fs.writeFileSync(nineFile, JSON.stringify(Object.assign({}, only, { pics: batch(['nbpic-c1', 'nbpic-c2', 'nbpic-c3'], 9) })));
      await importFile(nineFile);
      await a.click('.imp [data-run]');
      await until(a, 'two more', ([at]) => [...window.A.S.myNotes.values()].filter((n) => n.pic && n.pic.at === at && n.page === 9).length === 3, [batchAt], 10000);
      await T(500);
      assert((await atBatch(9)).filter(Boolean).length === 2, 'p. 9: ' + (await atBatch(9)).join());
      await importFile(nineFile);
      await a.waitForSelector('.imp .ex-count.none');
      await closeAll(a);
      // pic-line: a picture at a line of its page keeps its line (pl.y) and its label in the restored line; a y that
      // isn't a fraction of the page is dropped
      const lnFile = path.join(tmp, 'backup-pics-line.json');
      const lnPic = (id, y, label) => ({ id, key: bookId, title: cap.title, cap: 'عند سطر ' + id, pl: { k: 'p', from: 11, to: 11, y, label }, by: j.me, name: 'محمود', at: batchAt, w: 800, h: 600, priv: false, mine: true });
      fs.writeFileSync(lnFile, JSON.stringify(Object.assign({}, only, { pics: [lnPic('nbpic-ln1', 0.4321, 'ص ١١ (عند سطر)'), lnPic('nbpic-ln2', 7, 'ص ١١')] })));
      await importFile(lnFile);
      await a.click('.imp [data-run]');
      await until(a, 'the line pictures', () => [...window.A.S.myNotes.values()].filter((n) => n.pic && /^nbpic-ln/.test(n.pic.id || '')).length === 2, null, 10000);
      const lns = await a.evaluate(() => [...window.A.S.myNotes.values()].filter((n) => n.pic && /^nbpic-ln/.test(n.pic.id || '')).map((n) => ({ id: n.pic.id, pl: n.pic.pl, label: n.pic.label, page: n.page })));
      const ln1 = lns.find((x) => x.id === 'nbpic-ln1'), ln2 = lns.find((x) => x.id === 'nbpic-ln2');
      assert(ln1 && ln1.page === 11 && ln1.pl.k === 'p' && ln1.pl.from === 11 && ln1.pl.to === 11 && ln1.pl.y === 0.4321 && ln1.label === 'ص ١١ (عند سطر)', 'the line kept: ' + JSON.stringify(ln1));
      assert(ln2 && ln2.page === 11 && !('y' in ln2.pl), 'a y past the page: ' + JSON.stringify(ln2));
      await importFile(lnFile);
      await a.waitForSelector('.imp .ex-count.none');
      await closeAll(a);
      // and a backup without «pics» still opens (an older one)
      const old = Object.assign({}, j);
      delete old.pics;
      const oldFile = path.join(tmp, 'backup-nopics.json');
      fs.writeFileSync(oldFile, JSON.stringify(old));
      await importFile(oldFile);
      assert(!(await a.$('.imp .imp-pics')), 'a pictures line for a backup without pictures');
      await closeAll(a);
      return `${note} | ${sum2}`;
    });

    await step('«ابعت نسخة» on the book page (the ⋯ keeps plan, contents, edit, delete); backup and import in Settings', async () => {
      await closeAll(a);
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await a.waitForSelector('.bp-actions [data-act="send-copy"]');
      assert(!(await a.$('.bp-actions [data-act="download"]')), 'the old download button');
      await a.click('.bp-actions [data-act="book-menu"]');
      await a.waitForSelector('.mi');
      const items = await a.$$eval('.mi', (x) => x.map((e) => e.textContent.trim()));
      assert(!items.some((t) => /حمّل الكتاب|صدّر الملاحظات|استورد/.test(t)), 'menu: ' + items.join(' | '));
      assert(items.some((t) => /الفهرس/.test(t)), 'no contents in the menu: ' + items.join(' | '));
      await closeAll(a);
      await a.click('.bp-actions [data-act="send-copy"]');
      await a.waitForSelector('.ex .ex-fmts');
      const title = await a.textContent('.sheet .sh-head');
      assert(/ابعت نسخة/.test(title), 'title: ' + title);
      await a.click('.ex-fmt[data-fmt="file"]');
      assert(!(await a.$('.ex .ex-more')), 'whose/what for the book alone');
      await shot(a, 'nb-send-copy');
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('settings', { g: 'notes' }));
      await a.waitForSelector('[data-act="set-backup"]');
      assert(await a.$('[data-act="qn-import"]'), 'no import in Settings');
      await a.click('[data-act="set-backup"]');
      await a.waitForSelector('.ex-fmt[data-fmt="backup"].on');
      await closeAll(a);
    });

    await step('«ذكرى الكتاب»: once the book is done, a keepsake PDF — cover, numbers, who read it, quotes, takeaways', async () => {
      await a.evaluate(async (id) => {
        const { D, U } = window.A;
        await D.saveProg(id, () => ({ finished: U.nowIso() }));
        await D.update(`books/${id}`, { status: 'done', doneAt: U.nowIso() });
      }, bookId);
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await a.waitForSelector('.bp-actions [data-act="memory-book"]');
      await T(1200);
      await closeAll(a); // the «خلّصت الكتاب» celebration
      await a.click('.bp-actions [data-act="memory-book"]');
      await a.waitForSelector('.sheet .mem [data-run]');
      await shot(a, 'nb-memory-sheet');
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.sheet .mem [data-run]');
      await until(a, 'keepsake made', () => window.A.V.lastExport && /ذكرى/.test(window.A.V.lastExport.filename), null, 40000);
      const r = await drawPdf(a, [1, 2, 3], 'nb-memory', 1);
      assert(r.n >= 3, 'pages: ' + r.n);
      assert(/ذكرى/.test(r.title), 'title: ' + r.title);
      await closeAll(a);
      await a.evaluate((id) => window.A.D.update(`books/${id}`, { status: 'reading' }), bookId);
      return `${r.n} pages`;
    });

    await step('Restore in another circle: my notes go to its circle, hers stay mine only with her name — on the page too', async () => {
      await a.evaluate(async () => {
        const c = await window.A.P.createCircle('حلقة تانية');
        window.A.U.store.set('circle', c.id);
        location.reload();
      });
      // the same person in a second circle: straight in (the name is asked only the first time)
      await a.waitForFunction((cid) => window.A && window.A.P && window.A.P.circle && window.A.P.circle() && window.A.P.circle().id !== cid && (document.getElementById('join-name') || window.A.D.joined()), cid, { timeout: 20000 });
      if (await a.$('#join-name')) {
        await a.fill('#join-name', 'محمود');
        await a.click('#join-form button[type=submit]');
      }
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '5');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length), null, { timeout: 20000 });
      await T(1200);
      await closeAll(a);
      const nb = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      await a.evaluate(() => window.A.V.go('quotes'));
      await a.click('[data-act="qn-menu"]');
      await pickFile(a, '.mi:has-text("استورد")', backupFile);
      await a.waitForSelector('.imp .imp-books li');
      const li = await a.$eval('.imp-books li', (e) => e.textContent);
      assert(li.includes('هتتحط على'), 'book matched: ' + li);
      const sum = await a.$eval('.imp .ex-count', (e) => e.textContent.replace(/\s+/g, ' '));
      assert(/٧ ملاحظات/.test(sum), 'summary: ' + sum);
      await shot(a, 'nb-import-other');
      await a.click('.imp [data-run]');
      await until(a, 'in', (nb) => [...window.A.S.notes.values()].filter((n) => n.b === nb).length === 5 && [...window.A.S.myNotes.values()].filter((n) => n.b === nb && n.kind !== 'arch').length === 2, nb, 12000);
      await until(a, 'the star back', (nb) => Object.keys((window.A.S.priv && window.A.S.priv.stars) || {}).some((id) => window.A.V.noteById(id) && window.A.V.noteById(id).b === nb), nb);
      const r = await a.evaluate((nb) => {
        const { S, V } = window.A;
        const hers = [...S.myNotes.values()].filter((n) => n.b === nb && n.from);
        return { hers: hers.map((n) => n.from + ':' + n.text.slice(0, 12)), stars: Object.keys(S.priv.stars || {}).filter((id) => V.noteById(id) && V.noteById(id).b === nb).length };
      }, nb);
      assert(r.hers.length === 1 && r.hers.every((x) => x.startsWith('سارة:')), 'hers: ' + JSON.stringify(r));
      assert(r.stars === 1, 'the star came back: ' + JSON.stringify(r));
      // nothing of hers is in the new circle's shared notes
      const shared = await env.fake.sql("select count(*)::int as n from public.docs where col = 'notes' and data->>'text' like 'اقتباس سارة%' and circle_id <> $1", [cid]);
      assert(shared[0].n === 0, 'her note went into the other circle');
      // her name from the backup is no member here: her records carry no character and her face is her letter
      await until(a, 'records to export', (nb) => { const o = { b: nb, who: 'me', people: new Set(), kinds: new Set(['quote', 'hl', 'note', 'q', 'take']), replies: true, fmt: 'text' }; const g = window.A.Export.gather(o); return g.notes.length && window.A.Export.groups(g.notes, o, g.ink).some((x) => x.notes.some((n) => n.name === 'سارة')); }, nb);
      const fr = await a.evaluate((nb) => {
        const { Export, S, D } = window.A;
        const o = { b: nb, who: 'me', people: new Set(), kinds: new Set(['quote', 'hl', 'note', 'q', 'take']), replies: true, fmt: 'text' };
        const g = Export.gather(o);
        const recs = Export.groups(g.notes, o, g.ink).flatMap((x) => x.notes);
        const hers = recs.filter((n) => n.name === 'سارة'), mine = recs.filter((n) => n.mine);
        const n = [...S.myNotes.values()].find((x) => x.b === nb && x.from);
        return { hers: hers.map((x) => x.emo || ''), mine: [...new Set(mine.map((x) => x.emo || ''))], me: D.mark(S.me), av: n ? D.authorAvatar(n) : '' };
      }, nb);
      assert(fr.hers.length && fr.hers.every((e) => !e) && /av-ch/.test(fr.av), 'her records: ' + JSON.stringify(fr));
      assert(fr.mine.length === 1 && fr.mine[0] === fr.me && fr.me, 'my records: ' + JSON.stringify(fr));
      // her highlight on page 4, with a letter for her name
      await a.evaluate((nb) => window.A.R.open(nb, { page: 4 }), nb);
      await a.waitForSelector('.pg[data-p="4"] .hlb[data-priv="my"]', { timeout: 20000 });
      const lbl = await a.$eval('.pg[data-p="4"] .hlb[data-priv="my"]', (e) => e.getAttribute('aria-label'));
      assert(lbl.startsWith('سارة'), 'label: ' + lbl);
      await a.$eval('.pg[data-p="4"] .hlb[data-priv="my"]', (e) => e.scrollIntoView({ block: 'center' }));
      await T(600);
      await shot(a, 'nb-other-reader');
      await a.click('.pg[data-p="4"] .hlb[data-priv="my"]');
      await a.waitForSelector('.nt-head');
      const head = await a.$eval('.nt-head', (e) => e.textContent);
      assert(head.includes('سارة') && head.includes('مستورَدة'), 'sheet head: ' + head);
      await shot(a, 'nb-other-note');
      await closeAll(a);
      await a.evaluate(() => window.A.R.close(true));
      await a.evaluate(() => window.A.V.go('quotes', { v: 'all' }));
      await a.waitForSelector('.qn-list .qn-who');
      await shot(a, 'nb-other-all');
      return r.hers.join(' | ');
    });

    await step('Ink restored where there is none (the other circle): on the matched book only (the private book is not here); again → nothing', async () => {
      const nb = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      assert(!(await a.evaluate(() => window.A.S.myInk.size)), 'ink here already');
      await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
      await a.click('[data-act="qn-menu"]');
      await pickFile(a, '.mi:has-text("استورد")', inkBackupFile);
      await a.waitForSelector('.imp .imp-books li');
      const sum = await a.$eval('.imp .ex-count', (e) => e.textContent.replace(/\s+/g, ' '));
      assert(/خط إيدك في صفحتين يرجع/.test(sum), 'summary: ' + sum);
      await a.click('.imp [data-run]');
      await until(a, 'ink in', (nb) => window.A.S.myInk.size === 2 && window.A.S.myInk.get(nb + '~7') && window.A.S.myInk.get(nb + '~7').s.length === 6, nb, 12000);
      // «sh» came back with it: p. 7 shared (and its circle copy written), p. 8 as it was
      await until(a, 'p. 7 shared here too', (nb) => window.A.S.myInk.get(nb + '~7').sh === 1 && !('sh' in window.A.S.myInk.get(nb + '~8')) && window.A.S.ink.has(`${window.A.S.me}~${nb}~7`), nb, 12000);
      await a.evaluate(() => window.A.V.go('quotes', { v: 'books' }));
      await a.click('[data-act="qn-menu"]');
      await pickFile(a, '.mi:has-text("استورد")', inkBackupFile);
      await a.waitForSelector('.imp .ex-count.none');
      await closeAll(a);
      await a.evaluate((nb) => window.A.V.go('quotes', { bk: nb, v: 'books' }), nb);
      await a.waitForSelector('.qn-bookpage .qn.k-ink');
      return sum;
    });

    await step('English and dark: the notebook and the export sheet', async () => {
      await a.evaluate(() => {
        window.A.L.set('en');
        window.A.U.store.set('theme', 'dark');
        window.A.V.applyTheme();
        document.getElementById('app').innerHTML = '';
        window.A.V.go('quotes', { v: 'books' });
      });
      await a.waitForSelector('.qn-shelf');
      await shot(a, 'nb-books-en-dark');
      await a.click('.qn-shelf .qn-bk');
      await a.click('[data-act="qn-menu"]'); // the book's export is the ⋯ sheet's first row
      await a.click('.menu-sheet .mi[data-i="0"]');
      await a.waitForSelector('.ex .ex-fmts');
      await a.click('.ex-more summary');
      await shot(a, 'nb-export-en-dark');
      await closeAll(a);
      await a.evaluate(() => {
        window.A.L.set('eg');
        window.A.U.store.set('theme', 'light');
        window.A.V.applyTheme();
        document.getElementById('app').innerHTML = '';
        window.A.V.render(true);
      });
    });

    await step('No console errors', async () => {
      // the seeded pictures have their files (full and «_t»), so no picture load may fail either
      const errs = [...(a.__errors || []), ...(b.__errors || [])].filter((e) => !/favicon|fonts|404/.test(e));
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
