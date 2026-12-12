#!/usr/bin/env node
/*
 * notes63 B1: book suggestions with the admins' approval, and what a plain member may no longer do alone.
 * An owner (أحمد), an admin (دينا) and a plain member (بسمة):
 *  - the plain member's «كتبنا» says «اقترح» (no «ضيف»); its sheet says the admins decide; a PDF picked there goes up
 *    with the suggestion (B13-1: its own folder `prop/<uid>/<id>/`, a failed upload brings the form back with why)
 *  - votes; «كتبنا»'s tab counts the waiting suggestions for the owner and admins; «عدّل الاقتراح» only for its author
 *  - «مش دلوقتي» with a reason (the suggester's inbox line); «اقبله» on one with its file makes the book at once, the
 *    suggester its adder (B13-2), «نزّله للحلقة» after an older app's «اقبله»; without a file «اتقبل — مستني الملف»
 *  - the suggester uploads the file and becomes the book's adder; the admin uploads another accepted one
 *  - «اقترحه على الحلقة» on a private book, then «استخدم الملف اللي عندك»
 *  - the plain member's «عدّل البيانات» has no status, and the server refuses a status change and a direct add
 *  - the circle details show the book files' line «… من ٤٠٠ ميجا»
 *
 *   node tests/e2e/suggest.js            (PICS=<dir> also writes the report's pictures there)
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
  for (let i = 0; i < 6 && (await p.$('.sheet-wrap')); i++) await p.keyboard.press('Escape').then(() => T(250));
};
// a circle book being read opens its plan wizard 350 ms after the add sheet closes: wait for it, then close it
const afterAdd = async (p) => {
  await p.waitForSelector('#pl-form', { timeout: 8000 }).catch(() => {});
  await closeAll(p);
};
const propBy = (p, title) => p.evaluate((t) => { const x = [...window.A.S.proposals.values()].find((q) => q.title === t); return x ? JSON.parse(JSON.stringify(x)) : null; }, title);
const inbox = (p) => p.evaluate(() => window.A.V.inboxItems().filter((x) => /^prop/.test(x.kind)).map((x) => ({ kind: x.kind, title: x.book && x.book.title, text: x.text || '' })));
const tabCount = (p) => p.evaluate(() => { const b = document.querySelector('#nav [data-go="books"] .nv-b'); return b ? b.textContent : ''; });

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, d, b, cid, code, bookA, bUid, dUid;
  const goBooks = async (p) => {
    await closeAll(p);
    await p.evaluate(() => window.A.V.go('books'));
    await p.waitForSelector('#screen .books', { timeout: 10000 });
  };
  const suggest = async (p, title, withFile) => {
    await goBooks(p);
    await p.click('#screen .lib-add[data-act="add-book"]');
    await p.waitForSelector('#prop-form', { timeout: 10000 });
    if (withFile) {
      await p.setInputFiles('#pr-file', PDF);
      await until(p, 'pages shown', () => /٤٠ صفحة/.test((document.querySelector('.pr-file-t') || {}).textContent || ''), null, 20000);
    }
    await p.fill('#pr-title', title);
    await p.click('#prop-form .row-btns .btn');
    await until(p, 'suggestion saved', (t) => [...window.A.S.proposals.values()].some((q) => q.title === t), title);
  };
  try {
    await step('Owner, admin and a plain member; the owner adds a book', async () => {
      const A = await H.newUser(browser, env, 'ahmed@test.local');
      a = A.page;
      await a.fill('#cn-name', 'حلقة الاقتراحات');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'أحمد');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      bookA = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const join = async (mail, name) => {
        const U2 = await H.newUser(browser, env, mail, { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code });
        await U2.page.waitForSelector('#join-name', { timeout: 20000 });
        await U2.page.fill('#join-name', name);
        await U2.page.click('#join-form button[type=submit]');
        await U2.page.waitForSelector('.shell #screen .home', { timeout: 15000 });
        await U2.page.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
        return U2.page;
      };
      d = await join('dina@test.local', 'دينا');
      b = await join('basma@test.local', 'بسمة');
      dUid = await d.evaluate(() => window.A.S.me);
      bUid = await b.evaluate(() => window.A.S.me);
      const err = await a.evaluate(([c, u]) => window.A.P.setRole(c, u, 'admin').then(() => '', (e) => String(e.message || e)), [cid, dUid]);
      assert(!err, 'setRole: ' + err);
      await d.reload();
      await d.waitForSelector('.shell #screen', { timeout: 20000 });
      await until(d, 'admin', () => window.A.S.canEdit, null, 15000);
      await d.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await until(b, 'the book on the member\'s phone', (id) => window.A.S.books.has(id), bookA);
    });

    await step('A plain member\'s «كتبنا» says «اقترح»; the sheet shows the PDF\'s pages and uploads it with the suggestion (B13-1)', async () => {
      await goBooks(b);
      const add = await b.textContent('#screen .lib-add');
      assert(/اقترح/.test(add) && !/ضيف/.test(add), 'header button: ' + add);
      assert(/اقترح كتاب/.test(await b.getAttribute('#screen .lib-add', 'aria-label')), 'its name');
      await goBooks(a);
      assert(/ضيف/.test(await a.textContent('#screen .lib-add')), 'the owner keeps «ضيف»');
      const files0 = (await env.fake.sql("select count(*)::int n from storage.objects where bucket_id = 'books'"))[0].n;
      await goBooks(b);
      await b.click('#screen .lib-add[data-act="add-book"]');
      await b.waitForSelector('#prop-form', { timeout: 10000 });
      assert(/المشرفين هيشوفوه ويقرروا/.test(await b.textContent('#prop-form .pr-who')), 'the line «المشرفين هيشوفوه ويقرروا»');
      await b.setInputFiles('#pr-file', PDF);
      await until(b, 'pages shown', () => /٤٠ صفحة/.test((document.querySelector('.pr-file-t') || {}).textContent || ''), null, 20000);
      await b.fill('#pr-title', 'كتاب بسمة');
      await b.fill('#pr-note', 'كتاب حلو قوي');
      assert(await b.isVisible('[data-pr-x]'), 'the file has its ✕');
      // a failed upload: the form comes back with why, nothing saved (as the add sheet)
      await b.evaluate(() => {
        const S = window.A.S;
        window.__assets = S.assets;
        S.assets = Object.assign({}, S.assets, { upload: () => Promise.reject(Object.assign(new Error('x'), { code: 'upstream_error' })) });
      });
      await b.click('#prop-form .row-btns .btn');
      await b.waitForSelector('#prop-form:not([hidden]) .pr-err:not([hidden])', { timeout: 10000 });
      assert(/الرفع وقف/.test(await b.textContent('.pr-err')), 'the error line: ' + (await b.textContent('.pr-err')));
      assert((await b.inputValue('#pr-title')) === 'كتاب بسمة' && /٤٠ صفحة/.test(await b.textContent('.pr-file-t')), 'the form as it was');
      assert(!(await propBy(b, 'كتاب بسمة')), 'nothing saved');
      // the upload goes through: its progress shows in the sheet's place, then the suggestion names the file
      let go;
      await b.exposeFunction('__b13go', () => new Promise((r) => (go = r)));
      await b.evaluate(() => {
        const S = window.A.S, real = window.__assets;
        S.assets = Object.assign({}, real, { upload: async (blob, o) => { await window.__b13go(); return real.upload(blob, o); } });
      });
      await b.click('#prop-form .row-btns .btn');
      await b.waitForSelector('.pr-prog:not([hidden]) .ab-prog', { timeout: 10000 });
      assert(/برفع الملف/.test(await b.textContent('.pr-prog')) && await b.$('#prop-form[hidden]'), 'the progress in the form\'s place');
      for (let i = 0; i < 50 && !go; i++) await T(100);
      go();
      await until(b, 'saved', () => [...window.A.S.proposals.values()].some((q) => q.title === 'كتاب بسمة'), null, 20000);
      await b.evaluate(() => (window.A.S.assets = window.__assets));
      const p = await propBy(b, 'كتاب بسمة');
      assert(p.pages === 40 && p.by === bUid && !p.ok && !p.chosen, 'the suggestion: ' + JSON.stringify(p).slice(0, 300));
      const f = p.file || {};
      assert(Array.isArray(f.parts) && f.parts.length === 1 && f.parts[0].id.startsWith(`${cid}/prop/${bUid}/${p.id}/`) && f.parts[0].from === 1 && f.parts[0].to === 40, 'its file: ' + JSON.stringify(f.parts));
      assert(Array.isArray(f.size) && f.lang && typeof f.fp === 'string', 'the book\'s details from the PDF: ' + JSON.stringify({ size: f.size, lang: f.lang }));
      const files1 = (await env.fake.sql("select name from storage.objects where bucket_id = 'books'")).map((r) => r.name);
      assert(files1.length === files0 + 1 && files1.includes(f.parts[0].id), `one file uploaded (${files0} → ${files1.length})`);
      await until(b, 'the sheet closed', () => !document.querySelector('.sheet-wrap #prop-form'));
    });

    await step('Votes; «كتبنا»\'s tab counts waiting suggestions for the owner and admins; edit only for the author', async () => {
      await until(a, 'A sees it', () => [...window.A.S.proposals.values()].some((q) => q.title === 'كتاب بسمة'));
      await goBooks(a);
      await a.click('#props .vote');
      await until(a, 'two votes', () => { const q = [...window.A.S.proposals.values()].find((x) => x.title === 'كتاب بسمة'); return Object.values(q.votes || {}).filter(Boolean).length === 2; });
      await until(a, 'tab count on the owner', () => (document.querySelector('#nav [data-go="books"] .nv-b') || {}).textContent === '١');
      await until(d, 'tab count on the admin', () => (document.querySelector('#nav [data-go="books"] .nv-b') || {}).textContent === '١');
      assert((await tabCount(b)) === '', 'no count for the plain member');
      await goBooks(d);
      assert(await d.isVisible('#props .pl-ok') && await d.isVisible('#props .pl-no'), 'the admin has «اقبله» / «مش دلوقتي»');
      // B13-1: and «الملف» to open the suggestion's file (the server lets the admins read it)
      assert(await d.isVisible('#props .pl-file') && await d.$('#props .pl-fi'), 'the admin has «الملف» and the file mark');
      await goBooks(b);
      assert(!(await b.$('#props .pl-file')) && await b.$('#props .pl-fi'), 'the member sees only the file mark');
      const got = await d.evaluate(() => { const q = [...window.A.S.proposals.values()].find((x) => x.title === 'كتاب بسمة'); return window.A.R.partBytes(q.file.parts[0]).then((x) => x.byteLength, (e) => 'refused ' + (e && e.status)); });
      assert(typeof got === 'number' && got > 1000, 'the admin reads the file: ' + got);
      assert(!(await b.$('#props .pl-ok')), 'the member has no decision buttons');
      await d.click('#props [data-act="prop-menu"]');
      await d.waitForSelector('.menu-sheet .menu', { timeout: 5000 });
      const items = await d.textContent('.menu-sheet .menu');
      assert(!/عدّل الاقتراح/.test(items) && /امسح الاقتراح/.test(items), 'admin\'s ⋯ on someone else\'s: ' + items);
      assert(!/نبدأ الكتاب ده/.test(items), 'B13-4: no «نبدأ الكتاب ده (ارفع الملف)» for a suggestion with its file: ' + items);
      await closeAll(d);
      await goBooks(b);
      await b.click('#props [data-act="prop-menu"]');
      await b.waitForSelector('.menu-sheet .menu', { timeout: 5000 });
      assert(/عدّل الاقتراح/.test(await b.textContent('.menu-sheet .menu')), 'the author edits');
      await closeAll(b);
      const ib = await inbox(a);
      assert(ib.some((x) => x.kind === 'propose' && x.title === 'كتاب بسمة'), 'owner\'s inbox line: ' + JSON.stringify(ib));
      assert(!(await inbox(b)).length, 'no line for the suggester yet');
    });

    await step('«مش دلوقتي» with a reason: gone from the list, the suggester\'s inbox line has the reason', async () => {
      await suggest(b, 'كتاب تاني', false);
      await until(d, 'D sees it', () => [...window.A.S.proposals.values()].some((q) => q.title === 'كتاب تاني'));
      await goBooks(d);
      const row = d.locator('#props li', { hasText: 'كتاب تاني' });
      await row.locator('.pl-no').click();
      await d.waitForSelector('#pn-form', { timeout: 5000 });
      await d.fill('#pn-why', 'نخلّص اللي في إيدينا الأول');
      await d.click('#pn-form .row-btns .btn');
      await until(d, 'refused', () => { const q = [...window.A.S.proposals.values()].find((x) => x.title === 'كتاب تاني'); return q && q.chosen === 'no' && q.no && q.no.why; });
      await until(d, 'gone from the list', () => !/كتاب تاني/.test((document.querySelector('#props') || {}).textContent || ''));
      await until(b, 'the suggester\'s line', () => window.A.V.inboxItems().some((x) => x.kind === 'propno' && x.text === 'نخلّص اللي في إيدينا الأول'));
      await closeAll(b);
      await b.evaluate(() => window.A.V.openInbox());
      await b.waitForSelector('.inbox', { timeout: 5000 });
      const t = await b.textContent('.inbox');
      assert(/مش دلوقتي/.test(t) && /نخلّص اللي في إيدينا الأول/.test(t), 'inbox: ' + t.slice(0, 300));
      await closeAll(b);
    });

    await step('A suggestion\'s file goes with «مش دلوقتي», «امسح الاقتراح», an older app\'s refusal, and the owner\'s sweep (B13-3)', async () => {
      const there = async (name) => (await env.fake.sql("select count(*)::int n from storage.objects where bucket_id = 'books' and name = $1", [name]))[0].n;
      const fileOf = async (t) => { const q = await propBy(b, t); return q && q.file && q.file.parts[0].id; };
      // «مش دلوقتي» by the admin
      await suggest(b, 'كتاب سادس', true);
      const f6 = await fileOf('كتاب سادس');
      assert(f6 && (await there(f6)) === 1, 'uploaded');
      await until(d, 'D sees it', () => [...window.A.S.proposals.values()].some((q) => q.title === 'كتاب سادس' && q.file));
      await goBooks(d);
      await d.locator('#props li', { hasText: 'كتاب سادس' }).locator('.pl-no').click();
      await d.waitForSelector('#pn-form', { timeout: 5000 });
      await d.click('#pn-form .row-btns .btn');
      for (let i = 0; i < 50 && (await there(f6)); i++) await T(200);
      assert((await there(f6)) === 0, '«مش دلوقتي» deleted its file');
      // the suggester deletes their own: the file first, then the suggestion
      await suggest(b, 'كتاب سابع', true);
      const f7 = await fileOf('كتاب سابع');
      await goBooks(b);
      await b.locator('#props li', { hasText: 'كتاب سابع' }).locator('[data-act="prop-menu"]').click();
      await b.waitForSelector('.menu-sheet .menu', { timeout: 5000 });
      await b.locator('.menu-sheet .menu button', { hasText: 'امسح الاقتراح' }).click();
      await b.waitForSelector('[data-yes]', { timeout: 5000 });
      await b.click('[data-yes]');
      await until(b, 'the suggestion gone', () => ![...window.A.S.proposals.values()].some((q) => q.title === 'كتاب سابع'));
      assert((await there(f7)) === 0, 'its file deleted');
      // an older app turns one down (no file delete there): the suggester's phone deletes it
      await suggest(b, 'كتاب تامن', true);
      const f8 = await fileOf('كتاب تامن');
      await until(a, 'A sees it', () => [...window.A.S.proposals.values()].some((q) => q.title === 'كتاب تامن'));
      await a.evaluate(() => { const q = [...window.A.S.proposals.values()].find((x) => x.title === 'كتاب تامن'); return window.A.D.update(`proposals/${q.id}`, { chosen: 'no' }); });
      for (let i = 0; i < 60 && (await there(f8)); i++) await T(250);
      assert((await there(f8)) === 0, 'the suggester\'s phone deleted it');
      // left over (a suggestion that never got saved): the owner's sweep
      const orphan = `${cid}/prop/${bUid}/lost1/x.pdf`;
      await env.fake.sql("insert into storage.objects (bucket_id, name, owner, metadata, created_at) values ('books', $1, $2, '{\"size\": 1234}', now() - interval '2 hours')", [orphan, bUid]);
      const keep = (await propBy(b, 'كتاب بسمة')).file.parts[0].id;
      await closeAll(a);
      const r = await a.evaluate(() => window.A.Pics.sweep().then((x) => x, (e) => ({ err: String(e && (e.code || e.message)) })));
      assert(!r.err && r.n >= 1, 'sweep: ' + JSON.stringify(r));
      assert((await there(orphan)) === 0 && (await there(keep)) === 1, 'the left-over file gone, a waiting one kept');
    });

    await step('«اقبله» on a suggestion with its file publishes the book at once; the suggester is its adder (B13-2)', async () => {
      await goBooks(a);
      await a.locator('#props li', { hasText: 'كتاب بسمة' }).locator('.pl-ok').click();
      await until(a, 'the book', () => [...window.A.S.books.values()].some((x) => x.title === 'كتاب بسمة'), null, 15000);
      const r = await a.evaluate(() => { const x = [...window.A.S.books.values()].find((y) => y.title === 'كتاب بسمة'); return { id: x.id, by: x.addedBy, prop: x.proposal, parts: x.parts, status: x.status, pages: x.pages, size: x.size }; });
      const p = await propBy(a, 'كتاب بسمة');
      assert(r.by === bUid && r.prop === p.id && r.status === 'planned' && r.pages === 40 && Array.isArray(r.size), 'book: ' + JSON.stringify(r).slice(0, 300));
      assert(r.parts.length === 1 && r.parts[0].id === p.file.parts[0].id, 'from the suggestion\'s own file');
      let db;
      for (let i = 0; i < 50; i++) {
        db = await env.fake.sql("select data ->> 'chosen' c, data -> 'ok' ->> 'by' ok, (select count(*)::int from public.docs k where k.col = 'books' and k.id = $1 and not k.deleted) n from public.docs where col = 'proposals' and data ->> 'title' = 'كتاب بسمة'", [r.id]);
        if (db[0].c) break;
        await T(200);
      }
      assert(db[0].c === r.id && db[0].ok && db[0].n === 1, 'the book, chosen and accepted on the server: ' + JSON.stringify(db) + ' ' + JSON.stringify((a.__errors || []).slice(-3)));
      await until(a, 'gone from the list', () => !/كتاب بسمة/.test((document.querySelector('#props') || {}).textContent || ''));
      await until(b, 'the book on the member\'s phone', (id) => window.A.S.books.has(id), r.id);
      await until(b, 'propok line', () => window.A.V.inboxItems().some((x) => x.kind === 'propok'));
      assert(await b.evaluate((id) => window.A.V.canPlan(window.A.S.books.get(id)), r.id), 'the suggester plans their book');
      // every member reads it now (the admin, with nothing cached)
      const got = await d.evaluate((id) => window.A.P.fetchAsset(window.A.S.books.get(id).parts[0].id).then((y) => y.byteLength, () => 'refused'), r.id);
      assert(typeof got === 'number' && got > 1000, 'read: ' + got);
      await until(a, 'count back to ٠', () => !document.querySelector('#nav [data-go="books"] .nv-b'));
    });

    await step('Accepted where it wasn\'t published (an older admin app: only `ok`): «نزّله للحلقة» for the suggester', async () => {
      await suggest(b, 'كتاب خامس', true);
      await until(a, 'A sees it', () => [...window.A.S.proposals.values()].some((q) => q.title === 'كتاب خامس' && q.file));
      await a.evaluate(() => { const q = [...window.A.S.proposals.values()].find((x) => x.title === 'كتاب خامس'); return window.A.D.update(`proposals/${q.id}`, { ok: { by: window.A.S.me, at: window.A.U.nowIso() } }); });
      await until(b, '«نزّله للحلقة»', () => { window.A.V.state.route === 'books' || window.A.V.go('books'); return !!document.querySelector('#props li.pl-acc .pl-pub'); });
      assert(!(await b.$('#props li.pl-acc .pl-up')), 'no «ارفع الملف» for a suggestion with its file');
      await b.click('#props li.pl-acc .pl-pub');
      await until(b, 'the book', () => [...window.A.S.books.values()].some((x) => x.title === 'كتاب خامس'), null, 15000);
      const by = await b.evaluate(() => [...window.A.S.books.values()].find((x) => x.title === 'كتاب خامس').addedBy);
      assert(by === bUid, 'the suggester is its adder');
      await until(b, 'chosen', () => { const q = [...window.A.S.proposals.values()].find((x) => x.title === 'كتاب خامس'); return q && q.chosen && q.chosen !== 'no'; });
    });

    await step('«اقبله» without a file: «اتقبل — مستني الملف»; a tap on the admin\'s line opens the suggestions', async () => {
      await suggest(b, 'كتاب رابع', false);
      await until(a, 'A sees it', () => [...window.A.S.proposals.values()].some((q) => q.title === 'كتاب رابع'));
      await goBooks(a);
      await a.locator('#props li', { hasText: 'كتاب رابع' }).locator('.pl-ok').click();
      await until(a, 'accepted', () => { const q = [...window.A.S.proposals.values()].find((x) => x.title === 'كتاب رابع'); return q && q.ok && q.ok.by; });
      assert(!(await a.evaluate(() => [...window.A.S.books.values()].some((x) => x.title === 'كتاب رابع'))), 'no book without its file');
      await until(b, 'the member sees it accepted', () => /اتقبل — مستني الملف/.test((document.querySelector('#props') || {}).textContent || '') || (window.A.V.go('books'), false));
      assert(await b.isVisible('#props .pl-up'), 'the suggester has «ارفع الملف»');
      // the admin's line for a new one opens «كتبنا» at the suggestions
      await suggest(b, 'كتاب تالت', false);
      await until(d, 'D has the line', () => window.A.V.inboxItems().some((x) => x.kind === 'propose' && x.book.title === 'كتاب تالت'));
      await closeAll(d);
      await d.evaluate(() => window.A.V.go('home'));
      await d.evaluate(() => window.A.V.openInbox());
      await d.waitForSelector('.inbox', { timeout: 5000 });
      await d.locator('.inbox li button', { hasText: 'كتاب تالت' }).click();
      await until(d, 'at the suggestions', () => window.A.V.state.route === 'books' && !!document.querySelector('#props'));
    });

    await step('The suggester uploads the file of an accepted suggestion without one and becomes the book\'s adder', async () => {
      await goBooks(b);
      await b.click('#props .pl-up');
      await b.setInputFiles('#ab-file', PDF);
      await b.waitForSelector('#ab-form', { timeout: 30000 });
      assert(await b.isChecked('#ab-upload'), 'the upload switch is on');
      await b.click('#ab-form button.btn.big');
      await until(b, 'the book', () => [...window.A.S.books.values()].some((x) => x.title === 'كتاب رابع'), null, 30000);
      await afterAdd(b);
      const r = await b.evaluate(() => { const x = [...window.A.S.books.values()].find((y) => y.title === 'كتاب رابع'); return { id: x.id, by: x.addedBy, prop: x.proposal, parts: (x.parts || []).length }; });
      assert(r.by === bUid && r.parts === 1, 'book: ' + JSON.stringify(r));
      await until(b, 'chosen', (id) => { const q = [...window.A.S.proposals.values()].find((x) => x.title === 'كتاب رابع'); return q && q.chosen === id; }, r.id);
      const db = await env.fake.sql("select data ->> 'chosen' c from public.docs where col = 'proposals' and data ->> 'title' = 'كتاب رابع'");
      assert(db[0].c === r.id, 'chosen on the server: ' + JSON.stringify(db));
      await closeAll(b);
      assert(await b.evaluate((id) => window.A.V.canPlan(window.A.S.books.get(id)), r.id), 'the suggester plans their book');
    });

    await step('The admin uploads another accepted suggestion', async () => {
      await goBooks(d);
      await d.locator('#props li', { hasText: 'كتاب تالت' }).locator('.pl-ok').click();
      await until(d, '«ارفع الملف» for the admin', () => !!document.querySelector('#props li.pl-acc .pl-up'));
      await d.click('#props li.pl-acc .pl-up');
      await d.setInputFiles('#ab-file', PDF);
      await d.waitForSelector('#ab-form', { timeout: 30000 });
      await d.click('#ab-form button.btn.big');
      await until(d, 'the book', () => [...window.A.S.books.values()].some((x) => x.title === 'كتاب تالت'), null, 30000);
      await afterAdd(d);
      const by = await d.evaluate(() => [...window.A.S.books.values()].find((x) => x.title === 'كتاب تالت').addedBy);
      assert(by === dUid, 'the admin is its adder');
      await closeAll(d);
      await until(b, 'gone from the member\'s list', () => { window.A.V.state.route === 'books' || window.A.V.go('books'); return !/كتاب تالت/.test((document.querySelector('#props') || {}).textContent || ''); });
    });

    await step('«اقترحه على الحلقة» on a private book, then the same file once accepted', async () => {
      await closeAll(b);
      await b.evaluate(() => window.A.V.addPrivateBook());
      await b.setInputFiles('#ab-file', PDF);
      await b.waitForSelector('#ab-form', { timeout: 30000 });
      await b.fill('#ab-title', 'كتابي أنا');
      await b.click('#ab-form button.btn.big');
      await until(b, 'private book', () => [...window.A.S.myBooks.values()].some((x) => x.title === 'كتابي أنا'), null, 30000);
      await T(800);
      await b.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
      await closeAll(b);
      const my = await b.evaluate(() => [...window.A.S.myBooks.values()].find((x) => x.title === 'كتابي أنا').id);
      await b.evaluate((id) => window.A.V.actions['my-menu']({ dataset: { b: id } }), my);
      await b.waitForSelector('.menu-sheet .menu .my-sug', { timeout: 5000 });
      await b.click('.menu-sheet .menu .my-sug');
      await b.waitForSelector('#prop-form', { timeout: 10000 });
      assert((await b.inputValue('#pr-title')) === 'كتابي أنا', 'title filled');
      assert(/٤٠ صفحة/.test(await b.textContent('.pr-file-t')), 'its pages shown');
      await b.click('#prop-form .row-btns .btn');
      await until(b, 'suggested', (id) => [...window.A.S.proposals.values()].some((q) => q.my === id && q.title === 'كتابي أنا'), my);
      const mine0 = await b.evaluate((id) => !!window.A.S.myBooks.get(id), my);
      assert(mine0, 'the private book stays');
      await until(a, 'A sees it', () => [...window.A.S.proposals.values()].some((q) => q.title === 'كتابي أنا'));
      await goBooks(a);
      await a.locator('#props li', { hasText: 'كتابي أنا' }).locator('.pl-ok').click();
      await until(b, 'accepted on B', () => [...window.A.S.proposals.values()].some((q) => q.title === 'كتابي أنا' && q.ok));
      await goBooks(b);
      await b.locator('#props li', { hasText: 'كتابي أنا' }).locator('.pl-up').click();
      await b.waitForSelector('[data-ab-mine]:not([hidden])', { timeout: 10000 });
      await b.click('[data-ab-mine]');
      await b.waitForSelector('#ab-form', { timeout: 30000 });
      await b.click('#ab-form button.btn.big');
      await until(b, 'circle book from it', () => [...window.A.S.books.values()].some((x) => x.title === 'كتابي أنا'), null, 30000);
      await afterAdd(b);
      await closeAll(b);
      assert(await b.evaluate((id) => !!window.A.S.myBooks.get(id), my), 'the private book is still there');
    });

    await step('A plain member: no status in «عدّل البيانات»; the server refuses a status change and a direct add', async () => {
      await closeAll(b);
      await b.evaluate((id) => window.A.V.editBook(id), bookA);
      await b.waitForSelector('#eb-form', { timeout: 5000 });
      assert(!(await b.$('#eb-form .bk-st')) && !(await b.$('#eb-status')), 'no status segment');
      await b.fill('#eb-author', 'مؤلف معروف');
      await b.click('#eb-form .row-btns .btn');
      await until(b, 'details saved', (id) => window.A.S.books.get(id).author === 'مؤلف معروف', bookA);
      await closeAll(b);
      await a.evaluate((id) => window.A.V.editBook(id), bookA);
      await a.waitForSelector('#eb-form .bk-st', { timeout: 5000 });
      await closeAll(a);
      const st = await b.evaluate((id) => window.A.D.update(`books/${id}`, { status: 'planned' }).then(() => 'saved', (e) => 'refused'), bookA);
      assert(st === 'refused', 'status change: ' + st);
      const add = await b.evaluate(() => window.A.D.set('books/sneaky1', { title: 'sneaky', addedBy: window.A.S.me, addedAt: window.A.U.nowIso(), status: 'reading', wirds: [], parts: [] }).then(() => 'saved', () => 'refused'));
      assert(add === 'refused', 'direct add: ' + add);
      const n = (await env.fake.sql("select count(*)::int n from public.docs where col = 'books' and id = 'sneaky1'"))[0].n;
      assert(n === 0, 'nothing on the server');
      await closeAll(b);
    });

    await step('The circle details show the book files\' line «… من ٤٠٠ ميجا»', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.actions['edit-circle']());
      await a.waitForSelector('#ec-books:not([hidden])', { timeout: 10000 });
      const t = await a.textContent('#ec-books');
      assert(/ملفات الكتب في الحلقة/.test(t) && /من ٤٠٠ ميجا/.test(t), 'line: ' + t);
      await closeAll(a);
    });

    for (const [n, p] of [['أحمد', a], ['دينا', d], ['بسمة', b]]) {
      const errs = (p.__errors || []).filter((x) => !/status of 4\d\d|Failed to load resource|row-level security|42501|not allowed|over their cap|only the circle owner|suggest it instead/i.test(x));
      if (errs.length) console.log(`note: ${n}'s page errors:\n  ` + errs.slice(0, 6).join('\n  '));
    }
  } finally {
    await browser.close();
    await env.stop();
  }
  const pass = results.filter((r) => r === 'PASS').length;
  const fail = results.length - pass;
  console.log(`==== ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
