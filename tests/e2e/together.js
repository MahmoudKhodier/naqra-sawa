#!/usr/bin/env node
/*
 * The circle together: a book everyone finished moves to «خلّصناها», the whole circle reading today, and the
 * circle's week recap.
 *
 *   node tests/e2e/together.js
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
  for (let i = 0; i < 5 && (await p.$('.sheet-wrap')); i++) await p.keyboard.press('Escape').then(() => T(250));
};

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bookId;
  try {
    await step('Two members, a book with a plan', async () => {
      const A = await H.newUser(browser, env, 'ahmed@test.local', { viewport: { width: 390, height: 844 } });
      a = A.page;
      await a.fill('#cn-name', 'حلقة سوا');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'أحمد');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      const cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'basma@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 } });
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'بسمة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(a, 'two members', () => window.A.S.members.size === 2);
      // firsts and the daily goal have their own test (goals.js); here they'd only cover the screen
      for (const pg of [a, b]) await pg.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
    });

    await step('«قراية الحلقة النهارده»: one of two, then the whole circle', async () => {
      await a.evaluate(() => window.A.D.addPagesToday(4));
      await a.evaluate(() => window.A.V.go('circle', { seg: 'board' })); // the boss lives on «الساحة»
      await until(a, 'today line', () => /١ من ٢/.test((document.querySelector('.cweek .cw-today') || {}).textContent || ''));
      await b.evaluate(() => window.A.D.addPagesToday(2));
      await until(a, 'full', () => document.querySelector('.cweek.full'));
      const t = await a.$eval('.cweek', (e) => e.textContent);
      assert(/الحلقة كاملة/.test(t) && /زعيم الأسبوع/.test(t), 'no full-circle line: ' + t);
      await closeAll(a);
    });

    await step('Everyone finished the book: a card on Today, then it moves to «خلّصناها»', async () => {
      await a.evaluate((id) => window.A.D.saveProg(id, () => ({ finished: window.A.U.nowIso() })), bookId);
      await a.evaluate(() => window.A.V.go('home'));
      await T(500);
      assert(!(await a.$('.together-done')), 'card before everyone finished');
      // «فاضل ١ ويخلّص الكل»: the title is isolated, so an English sentence that starts with it keeps its order
      await until(a, 'almost card', () => !!document.querySelector('.together-almost bdi'));
      await a.evaluate(() => (window.A.L.set('en'), window.A.V.render()));
      await until(a, 'almost card in English', () => /^“[^”]+”: 1 more and everyone's done/.test((document.querySelector('.together-almost span') || {}).textContent || ''));
      await H.shot(a, 'together-almost-en');
      await a.evaluate(() => (window.A.L.set('eg'), window.A.V.render()));
      await b.evaluate((id) => window.A.D.saveProg(id, () => ({ finished: window.A.U.nowIso() })), bookId);
      await until(a, 'all-done card', () => document.querySelector('.together-done'));
      await closeAll(a);
      await a.click('.together-done [data-act="to-done"]');
      await until(a, 'status done', (id) => window.A.S.books.get(id).status === 'done', bookId);
      await until(b, 'B sees it done', (id) => window.A.S.books.get(id).status === 'done', bookId);
      await b.evaluate(() => window.A.V.go('books'));
      await T(400);
      const t = await b.$eval('.books', (e) => e.textContent);
      assert(/خلّصناها/.test(t), 'not under «خلّصناها»: ' + t.slice(0, 200));
      await closeAll(a);
    });

    await step('The circle’s week: pages per member, full days, portions, best note, open questions', async () => {
      await a.evaluate(async (id) => {
        const { D, S, U } = window.A;
        await D.set(`notes/${D.newId()}`, { b: id, page: 3, kind: 'quote', text: 'جملة الأسبوع', rect: null, by: S.me, at: U.nowIso(), wid: 'w1', likes: {}, replies: {} });
        await D.set(`notes/${D.newId()}`, { b: id, page: 5, kind: 'q', text: 'ليه البطل عمل كده؟', rect: null, by: S.me, at: U.nowIso(), wid: 'w1', likes: {}, replies: {} });
        await D.saveProg(id, (c) => ({ done: Object.assign({}, c.done, { w1: U.nowIso() }) }));
      }, bookId);
      await T(600);
      await a.evaluate(() => window.A.V.circleRecap(window.A.U.weekStart()));
      await a.waitForSelector('.circle-recap');
      const t = await a.$eval('.circle-recap', (e) => e.textContent);
      // 6 pages read in the app, and portion 1 marked done without reading it here: its pages count too
      assert(/أحمد/.test(t) && /بسمة/.test(t) && /برّه التطبيق/.test(t), 'pages/members missing: ' + t.slice(0, 300));
      assert(/جملة الأسبوع/.test(t), 'best note missing');
      assert(/ليه البطل/.test(t), 'open question missing');
      const rows = await a.$$eval('.cr-rows li', (x) => x.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      assert(/أحمد/.test(rows[0]), 'order: ' + rows.join(' | '));
      await H.shot(a, 'together-recap');
      await closeAll(a);
      // shown by itself once a week
      await a.evaluate(() => window.A.U.store.del(window.A.V.recapKey ? window.A.V.recapKey() : 'circleRecap:' + window.A.S.me));
      await a.evaluate(() => window.A.V.checkRecap());
      await T(1800);
      const ws = await a.evaluate(() => window.A.U.store.get(window.A.V.recapKey ? window.A.V.recapKey() : 'circleRecap:' + window.A.S.me, ''));
      const shown = await a.$('.circle-recap');
      const isFri = await a.evaluate(() => window.A.U.parseD(window.A.U.today()).getDay() === 5);
      // on any day but Friday it's last week's, which is empty here: nothing to show
      assert(isFri ? !!shown && ws : !shown, `auto recap: shown=${!!shown} friday=${isFri} key=${ws}`);
      await closeAll(a);
    });

    await step('Invite card: a picture with the circle and the book, sent with the link', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle'));
      await a.click('[data-act="invite"]');
      await a.waitForSelector('#inv-card img', { timeout: 8000 });
      const img = await a.$eval('#inv-card img', (e) => ({ w: e.naturalWidth, h: e.naturalHeight }));
      assert(img.w === 1080 && img.h === 1080, 'card size ' + JSON.stringify(img));
      await H.shot(a, 'together-invite');
      // a phone that can share files gets the picture and the message together
      const shared = await a.evaluate(async () => {
        let got = null;
        navigator.canShare = () => true;
        navigator.share = async (d) => (got = { text: d.text, files: (d.files || []).map((f) => f.type + ':' + f.size) });
        document.querySelector('[data-share-card]').click();
        for (let i = 0; i < 50 && !got; i++) await new Promise((r) => setTimeout(r, 100));
        return got;
      });
      assert(shared && /#join-/.test(shared.text) && shared.files.length === 1 && /^image\/png:\d{4,}/.test(shared.files[0]), 'shared: ' + JSON.stringify(shared));
      await closeAll(a);
    });

    let c, bk2;
    await step('Today\'s cheer pill: «شجّع» who hasn\'t started a due portion, then «بارك» who just finished; never twice', async () => {
      await closeAll(a);
      bk2 = await a.evaluate(async () => {
        const { D, S, U } = window.A;
        const id = D.newId();
        const t = U.today();
        await D.set(`books/${id}`, { title: 'كتاب التشجيع', author: '', pages: 20, status: 'reading', addedBy: S.me, addedAt: U.nowIso(),
          wirds: [{ id: 'w1', n: 1, from: 1, to: 10, start: U.addDays(t, -2), due: t }, { id: 'w2', n: 2, from: 11, to: 20, start: U.addDays(t, 1), due: U.addDays(t, 3) }] });
        return id;
      });
      const cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const C = await H.newUser(browser, env, 'yusuf@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 } });
      c = C.page;
      await c.waitForSelector('#join-name', { timeout: 20000 });
      await c.fill('#join-name', 'يوسف');
      await c.click('#join-form button[type=submit]');
      await c.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await c.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await until(a, 'three members', () => window.A.S.members.size === 3);
      await until(a, 'the book', (id) => window.A.S.books.has(id), bk2);
      // بسمة finished portion 1; يوسف hasn't started it, and it is due today
      await b.evaluate((id) => window.A.D.saveProg(id, (x) => ({ last: 10, done: Object.assign({}, x.done, { w1: window.A.U.nowIso() }) })), bk2);
      await until(a, 'بسمة done', (id) => [...window.A.S.prog.values()].some((p) => p.b === id && p.u !== window.A.S.me && p.done && p.done.w1), bk2);
      await a.evaluate(() => window.A.V.go('home'));
      const pill = () => a.evaluate(() => ((document.querySelector('.race header [data-act="poke"]') || {}).textContent || '').trim());
      await until(a, 'pill for يوسف', () => /شجّع.*يوسف/.test((document.querySelector('.race header [data-act="poke"]') || {}).textContent || ''));
      const p1 = await pill();
      await a.click('.race header [data-act="poke"]');
      await until(a, 'pill for بسمة', () => /بارك.*بسمة/.test((document.querySelector('.race header [data-act="poke"]') || {}).textContent || ''));
      const p2 = await pill();
      await H.shot(a, 'together-cheer-pill');
      await a.click('.race header [data-act="poke"]');
      await until(a, 'no name twice', () => !document.querySelector('.race header [data-act="poke"]'));
      const sent = await a.evaluate(() => [...window.A.S.pokes.values()].filter((p) => p.from === window.A.S.me).map((p) => `${window.A.D.name(p.to)}:${p.kind}:${p.why || ''}`).sort());
      assert(sent.join(' ') === 'بسمة:cheer:done يوسف:cheer:', 'sent: ' + sent.join(' '));
      // بسمة: «تهنئة» on Today and in «الجديد ليك»; يوسف: a plain «تشجيع»
      await b.evaluate(() => window.A.V.go('home'));
      await until(b, 'congratulations on Today', () => /تهنئة من .*أحمد.* على الورد ١/.test((document.querySelector('.pokes') || {}).textContent || ''));
      const lineB = await b.evaluate(() => { window.A.V.openInbox(); return (document.querySelector('.sheet .inbox li') || {}).textContent || ''; });
      assert(/تهنئة من .*أحمد.* على الورد ١ 🎉/.test(lineB), 'inbox: ' + lineB);
      await closeAll(b);
      await until(c, 'cheer on Today', () => /تشجيع من .*أحمد/.test((document.querySelector('.pokes') || {}).textContent || ''), null, 8000).catch(() => {});
      return `${p1} → ${p2}`;
    });

    await step('«الجديد ليك»: reactions to one note fold into one row; a reply\'s reaction is new when made; فصحى lines', async () => {
      await closeAll(a);
      const ids = await a.evaluate(async (bid) => {
        const { D, S, U } = window.A;
        const n = D.newId(), q = D.newId();
        await D.set(`notes/${n}`, { b: bid, page: 1, kind: 'note', text: 'ملاحظة أحمد', rect: null, by: S.me, at: U.nowIso(), likes: {}, replies: {} });
        await D.set(`notes/${q}`, { b: bid, page: 1, kind: 'note', text: 'نقاش', rect: null, by: S.me, at: U.addDays(U.today(), -2) + 'T09:00:00.000Z', likes: {}, replies: { rA: { by: S.me, text: 'رد أحمد القديم', at: U.addDays(U.today(), -2) + 'T09:00:00.000Z' } } });
        return { n, q };
      }, bk2);
      for (const [pg, e] of [[b, '😂'], [c, '❤️']]) {
        await until(pg, 'note arrived', (x) => window.A.S.notes.has(x.n) && window.A.S.notes.has(x.q), ids);
        await pg.evaluate(({ n, e }) => window.A.D.update(`notes/${n}`, { likes: { [window.A.S.me]: window.A.U.nowIso() }, rx: { [window.A.S.me]: e } }), { n: ids.n, e });
      }
      // يوسف reacts to my two-day-old reply now, with the button
      await c.evaluate((q) => window.A.V.openNote(q), ids.q);
      await c.waitForSelector('.sheet .rep [data-rx="rep"]');
      await c.click('.sheet .rep [data-rx="rep"]');
      await until(c, 'reply 👍', (q) => ((window.A.S.notes.get(q).rrx || {}).rA || {})[window.A.S.me] === '👍', ids.q);
      await closeAll(c);
      // both react to my finished portion
      const aUid = await a.evaluate(() => window.A.S.me);
      for (const [pg, e] of [[b, '🔥'], [c, '👍']]) await pg.evaluate(({ k, e }) => { const { D, S, U } = window.A; return D.set(`evrx/${D.newId()}`, { k, e, by: S.me, at: U.nowIso() }); }, { k: `wird|${aUid}|${bk2}|w1`, e });
      await until(a, 'all arrived', (x) => {
        const it = window.A.V.inboxItems();
        return it.some((y) => y.kind === 'like' && y.nid === x.n && y.whos.length === 2) && it.some((y) => y.kind === 'rrx') && it.some((y) => y.kind === 'evrx' && y.whos.length === 2);
      }, ids);
      const it = await a.evaluate((x) => window.A.V.inboxItems().filter((y) => ['like', 'rrx', 'evrx'].includes(y.kind)).map((y) => ({ k: y.kind, nid: y.nid, es: y.es.join(''), n: y.whos.length, t: y.t })), ids);
      const rows = it.filter((y) => y.nid === ids.n);
      assert(rows.length === 1 && /😂/.test(rows[0].es) && /❤️/.test(rows[0].es), 'note rows: ' + JSON.stringify(rows));
      const rr = it.find((y) => y.k === 'rrx');
      assert(rr && Date.now() - Date.parse(rr.t) < 5 * 60e3, 'the reply reaction kept the reply\'s time: ' + JSON.stringify(rr));
      // in فصحى
      await a.evaluate(() => window.A.L.set('ar'));
      await a.evaluate(() => window.A.V.openInbox());
      await a.waitForSelector('.sheet .inbox li');
      const lines = await a.$$eval('.sheet .inbox li', (x) => x.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      await T(900); // the sheet drops from the top
      await H.shot(a, 'together-inbox-ar');
      await closeAll(a);
      await a.evaluate(() => window.A.L.set('eg'));
      const ev = lines.find((l) => /🔥/.test(l) && /👍/.test(l));
      assert(ev && /الورد الذي أنهيته/.test(ev) && /بسمة/.test(ev) && /يوسف/.test(ev), 'فصحى: ' + lines.join(' | '));
      const nl = lines.filter((l) => /ملاحظة أحمد/.test(l));
      assert(nl.length === 1 && /بسمة/.test(nl[0]) && /يوسف/.test(nl[0]), 'note line: ' + nl.join(' | '));
      return lines.slice(0, 4).join(' | ');
    });

    await step('«من غير حرق»: folded highlights, a takeaway and the week\'s recap keep pages ahead closed', async () => {
      await closeAll(a);
      await c.evaluate((id) => window.A.D.saveProg(id, () => ({ last: 3 })), bk2);
      const ids = await b.evaluate(async (bid) => {
        const { D, S, U } = window.A;
        const mk = async (o, ms) => {
          const id = D.newId();
          await D.set(`notes/${id}`, Object.assign({ b: bid, rect: null, by: S.me, at: new Date(Date.now() - ms).toISOString(), likes: {}, replies: {} }, o));
          return id;
        };
        // three highlights in a row: two ahead of يوسف, then one he has read
        await mk({ page: 15, kind: 'hl', text: 'حرق خمستاشر' }, -3000); // the newest in the news, nothing between them
        await mk({ page: 16, kind: 'hl', text: 'حرق ستاشر' }, -4000);
        await mk({ page: 2, kind: 'hl', text: 'تظليل مقروء' }, -5000);
        const take = await mk({ kind: 'take', wid: 'w2', text: 'خلاصة بعدين' }, 4000);
        const quote = await mk({ page: 17, kind: 'quote', text: 'اقتباس حرق', likes: { x: U.nowIso(), y: U.nowIso() } }, 5000);
        const q = await mk({ page: 3, kind: 'q', text: 'سؤال مفتوح', replies: { r0: { by: 'nobody', text: '', at: U.nowIso() } } }, 6000);
        return { take, quote, q };
      }, bk2);
      await until(c, 'notes arrived', (x) => window.A.S.notes.has(x.q) && window.A.S.notes.has(x.take), ids);
      await c.evaluate(() => window.A.V.go('circle', { seg: 'news' }));
      await c.waitForSelector('.feed .ncard');
      await T(500);
      const news = await c.evaluate(() => document.querySelector('.feed').textContent.replace(/\s+/g, ' '));
      assert(!/حرق خمستاشر|حرق ستاشر|اقتباس حرق|خلاصة بعدين/.test(news), 'ahead shows in the news: ' + news.slice(0, 400));
      assert(/تظليل مقروء/.test(news), 'the highlight already read is missing');
      const locks = await c.$$eval('.feed .ncard.locked .nc-lock', (x) => x.map((e) => e.textContent.trim()));
      assert(locks.length >= 3 && !locks.some((t) => /ص ٠/.test(t)) && locks.some((t) => /ص ١١/.test(t)), 'locked lines: ' + locks.join(' | '));
      // the two ahead fold into one closed card; the one read stays open on its own
      const hlLocked = await c.$$eval('.feed .ncard.locked.k-hl', (x) => x.length);
      assert(hlLocked === 1, 'closed highlight cards: ' + hlLocked);
      await H.shot(c, 'together-news-spoilers');
      await c.evaluate(() => window.A.V.circleRecap(window.A.U.weekStart()));
      await c.waitForSelector('.circle-recap');
      const r = await c.evaluate(() => ({ locked: document.querySelectorAll('.circle-recap .ncard.locked').length, open: (document.querySelector('.cr-open') || {}).textContent || '', t: document.querySelector('.circle-recap').textContent }));
      await closeAll(c);
      assert(!r.locked && !/اقتباس حرق/.test(r.t), 'the recap shows a page ahead: ' + r.locked);
      assert(/سؤال مفتوح/.test(r.open), 'a question with only a deleted reply is not open: ' + r.open.slice(0, 200));
      return locks.join(' | ');
    });

    // pictures for the owner: PICS=<folder> (default: the shots folder)
    const PICS = process.env.PICS || H.SHOTS;
    const savePic = async (pg, name, d, o) => {
      const b64 = await pg.evaluate(async ([d, o]) => {
        const blob = await window.A.V.recapCard(d, o);
        const buf = new Uint8Array(await blob.arrayBuffer());
        let s = '';
        for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
        return { type: blob.type, b64: btoa(s) };
      }, [d, o]);
      fs.mkdirSync(PICS, { recursive: true });
      fs.writeFileSync(path.join(PICS, name + '.png'), Buffer.from(b64.b64, 'base64'));
      return b64.type;
    };
    let picD;
    await step('«ابعتها صورة» picks: the week\'s most-liked notes and highlights + a pinned one; no question, no «ليا بس», nothing past most of the circle', async () => {
      await closeAll(a);
      await a.evaluate((id) => window.A.D.saveProg(id, () => ({ last: 12 })), bk2); // أحمد 12, بسمة 10, يوسف 3
      const uids = { a: await a.evaluate(() => window.A.S.me), b: await b.evaluate(() => window.A.S.me), c: await c.evaluate(() => window.A.S.me) };
      // بسمة has a character (a face on the picture), أحمد his first letter
      await b.evaluate(() => window.A.D.updateMe(() => ({ emoji: '🐢' })));
      await until(a, 'بسمة\'s character', (u) => (window.A.S.members.get(u) || {}).emoji === '🐢', uids.b);
      const mk = (pg, o) =>
        pg.evaluate(async ([bid, o]) => {
          const { D, S, U } = window.A;
          const id = D.newId();
          await D.set(`notes/${id}`, Object.assign({ b: bid, rect: null, by: S.me, at: U.nowIso(), likes: {}, replies: {} }, o));
          return id;
        }, [bk2, o]);
      const now = new Date().toISOString();
      const ids = {
        nB: await mk(b, { page: 2, kind: 'note', text: 'سطر بسمة الحلو عن الصبر والقراية كل يوم', likes: { [uids.a]: now, [uids.c]: now }, rx: { [uids.a]: '❤️', [uids.c]: '❤️' } }),
        nC: await mk(c, { page: 3, kind: 'hl', text: 'تظليل يوسف', likes: { [uids.a]: now, [uids.b]: now } }),
        // past بسمة and يوسف: two of three haven't got there, though it has the most likes
        nSpoil: await mk(a, { page: 11, kind: 'quote', text: 'حرق على الحلقة', likes: { [uids.b]: now, [uids.c]: now, x: now } }),
        nQ: await mk(b, { page: 3, kind: 'q', text: 'سؤال كبير', likes: { [uids.a]: now, [uids.c]: now, x: now, y: now } }),
        nPin: await mk(c, { page: 1, kind: 'note', text: 'ملاحظة متثبّتة من زمان', at: new Date(Date.now() - 20 * 864e5).toISOString() }),
      };
      // a «ليا بس» note of mine, with words and likes
      await a.evaluate(async (bid) => {
        const { D, S, U } = window.A;
        await D.mutate(`data/users/${S.me}/priv`, () => {
          const cur = S.priv || {};
          return Object.assign({}, cur, { notes: Object.assign({}, cur.notes, { pv1: { b: bid, page: 1, kind: 'note', text: 'سر ليا بس', at: U.nowIso(), priv: true, likes: { x: U.nowIso() } } }) });
        });
      }, bk2);
      await until(a, 'notes arrived', (x) => Object.values(x).every((id) => window.A.S.notes.has(id)), ids);
      await a.evaluate(async (nid) => {
        const { D, S, U, V } = window.A;
        await D.set('meta/circle', Object.assign({}, V.clean(S.circle || {}), { pins: [{ nid, until: '', by: S.me, at: U.nowIso() }] }));
      }, ids.nPin);
      await until(a, 'pinned', (nid) => window.A.V.pinnedIds().has(nid), ids.nPin);
      picD = await a.evaluate(() => window.A.V.recapPicture(window.A.U.weekStart()));
      const got = picD.notes.map((n) => n.id);
      const all = JSON.stringify(picD);
      assert(picD.circle === 'حلقة سوا' && /–/.test(picD.range), 'circle/week: ' + picD.circle + ' ' + picD.range);
      assert(picD.total > 0 && picD.portions >= 1, 'numbers: ' + picD.total + '/' + picD.portions);
      const names = picD.people.map((p) => p.name);
      assert(names.includes('أحمد') && names.includes('بسمة') && !/@/.test(all), 'people: ' + names.join(','));
      assert(!got.includes(ids.nSpoil) && !/حرق على الحلقة/.test(all), 'a page past most of the circle is on it');
      assert(!got.includes(ids.nQ) && !picD.notes.some((n) => n.kind === 'q' || n.kind === 'take'), 'a question/takeaway is on it');
      assert(!/سر ليا بس/.test(all), 'a «ليا بس» note is on it');
      assert(!/حرق خمستاشر|حرق ستاشر|اقتباس حرق/.test(all), 'my own spoilers are on it');
      const pin = picD.notes.find((n) => n.pin);
      assert(pin && pin.id === ids.nPin, 'the pinned note: ' + JSON.stringify(picD.notes.map((n) => [n.id, n.pin])));
      const week = picD.notes.filter((n) => !n.pin);
      assert(week.length === 2 && week.every((n) => n.rx >= 2 && n.book && n.page), 'the week\'s two: ' + JSON.stringify(week.map((n) => [n.text, n.rx, n.book, n.page])));
      assert(week.some((n) => n.id === ids.nB && n.rxTop === '❤️'), 'the most-liked note: ' + JSON.stringify(week.map((n) => n.text)));
      return picD.notes.map((n) => `${n.who}: ${n.text.slice(0, 16)} (${n.rx})${n.pin ? ' 📌' : ''}`).join(' | ');
    });

    await step('«ابعتها صورة» in the recap: one 1080×1920 picture, light and night, sent as a PNG', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.circleRecap(window.A.U.weekStart()));
      await a.waitForSelector('.circle-recap [data-act="recap-pic"]');
      const label = await a.$eval('.circle-recap [data-act="recap-pic"]', (e) => e.textContent.trim());
      assert(label === 'ابعتها صورة', 'button: ' + label);
      await a.$eval('.circle-recap [data-act="recap-pic"]', (e) => e.scrollIntoView({ block: 'center' }));
      await T(700);
      fs.mkdirSync(PICS, { recursive: true });
      await a.screenshot({ path: path.join(PICS, '1-recap-with-button.png') });
      await a.click('.circle-recap [data-act="recap-pic"]');
      await a.waitForSelector('#rp-prev img', { timeout: 10000 });
      const img = await a.$eval('#rp-prev img', (e) => ({ w: e.naturalWidth, h: e.naturalHeight }));
      assert(img.w === 1080 && img.h === 1920, 'picture size ' + JSON.stringify(img));
      await T(500);
      await a.screenshot({ path: path.join(PICS, '2-picture-sheet.png') });
      // night look from the dots, kept for next time
      await a.click('[data-rp-theme="night"]');
      await until(a, 'night kept', () => window.A.U.store.get('recapPic', '') === 'night');
      await a.waitForSelector('#rp-prev img');
      await T(400);
      await a.screenshot({ path: path.join(PICS, '2b-picture-sheet-night.png') });
      const shared = await a.evaluate(async () => {
        let got = null;
        navigator.canShare = () => true;
        navigator.share = async (d) => (got = { text: d.text, files: (d.files || []).map((f) => f.type + ':' + f.size + ':' + f.name) });
        document.querySelector('[data-rp-share]').click();
        for (let i = 0; i < 50 && !got; i++) await new Promise((r) => setTimeout(r, 100));
        return got;
      });
      assert(shared && shared.files.length === 1 && /^image\/png:\d{5,}:naqra-sawa-week\.png$/.test(shared.files[0]) && /حلقة سوا/.test(shared.text), 'shared: ' + JSON.stringify(shared));
      await a.click('[data-rp-theme="paper"]');
      await closeAll(a);
      // the pictures themselves
      assert((await savePic(a, '3-picture-light', picD, { theme: 'paper' })) === 'image/png', 'not a PNG');
      await savePic(a, '4-picture-night', picD, { theme: 'night' });
      await a.evaluate(() => window.A.L.set('en'));
      const en = await a.evaluate(() => window.A.V.recapPicture(window.A.U.weekStart()));
      await savePic(a, '5-picture-english', en, { theme: 'paper' });
      await a.evaluate(() => window.A.L.set('eg'));
      return `${img.w}×${img.h}, ${shared.files[0]}`;
    });

    // owner2-week: the owner's «أسبوعنا» had names cut to «عب…» by «٢٠٨ صفحات (١٦ برّه التطبيق)» on the same line
    await step('«أسبوعنا» rows read easily at 390 and 360: whole names (2 lines at most), the pages one number, the days and «برّه التطبيق» under them', async () => {
      await closeAll(a);
      // more members on this phone only (nothing written): long names, 3 words, pages read outside the app
      await a.evaluate(() => {
        const { S, U } = window.A;
        const today = U.today();
        S.books.set('wk-bk', { id: 'wk-bk', title: 'كتاب', pages: 400, wirds: [], status: 'reading' });
        [['عبدالرحمن عبدالعزيز الشافعي', 0, 90], ['عبدالله الشافعي', 192, 16], ['أيمن', 5, 78], ['سهيله', 16, 1]].forEach(([nick, app, paper], i) => {
          const id = 'wk-fake' + i;
          S.members.set(id, { id, nick, emoji: '🦉', joinedAt: '2026-01-0' + (i + 1), days: app ? { [today]: app } : {} });
          if (paper) S.prog.set('wk-bk_' + id, { u: id, b: 'wk-bk', ['outP@' + today]: [[1, paper]] });
        });
        S.ver = (S.ver || 0) + 1;
      });
      const out = [];
      try {
        for (const [w, lg] of [[390, 'eg'], [360, 'eg'], [360, 'en'], [360, 'ar']]) {
          await a.setViewportSize({ width: w, height: 844 });
          await a.evaluate((lg) => (window.A.L.set(lg), window.A.V.circleRecap(window.A.U.weekStart())), lg);
          await a.waitForSelector('.circle-recap .cr-rows li');
          await T(300);
          const rows = await a.$$eval('.circle-recap .cr-rows li', (xs) =>
            xs.map((li) => {
              const nm = li.querySelector('.cr-nm'), pg = li.querySelector('.cr-m'), d = li.querySelector('.cr-d');
              const r = (e) => e.getBoundingClientRect();
              const lh = parseFloat(getComputedStyle(nm).lineHeight);
              return {
                name: nm.textContent,
                lines: Math.round(r(nm).height / lh),
                cut: nm.scrollHeight > nm.clientHeight + 1 || nm.scrollWidth > nm.clientWidth + 1,
                // the pages beside the name, never over it; the outside-the-app part is not on the name's line
                clash: r(pg).left < r(nm).right - 1 && r(pg).right > r(nm).left + 1,
                pages: pg.textContent,
                below: !d || r(d).top >= r(nm).top + lh * 0.8,
                paper: /برّه|outside|خارج/.test(pg.textContent),
                hasD: !!d,
                over: li.scrollWidth > li.clientWidth + 1 || r(li).right > document.documentElement.clientWidth + 1,
                edged: getComputedStyle(li).borderTopStyle === 'solid' && parseFloat(getComputedStyle(li).borderTopWidth) >= 1,
                bar: !!li.querySelector('.cr-bar'),
              };
            })
          );
          await H.shot(a, `together-week-${w}-${lg}`);
          const long = rows.find((x) => /عبدالرحمن عبدالعزيز/.test(x.name));
          assert(long && !long.cut && long.lines <= 2, `${w} ${lg}: the 3-word name: ` + JSON.stringify(long));
          for (const x of rows) {
            assert(!x.cut && x.lines <= 2, `${w} ${lg}: name cut: ` + JSON.stringify(x));
            assert(!x.clash && !x.paper && x.below && !x.over && x.edged && x.bar, `${w} ${lg}: row: ` + JSON.stringify(x));
          }
          const paperRows = await a.$$eval('.circle-recap .cr-d .cr-x', (xs) => xs.length);
          assert(paperRows >= 4, `${w} ${lg}: «برّه التطبيق» beside the days: ${paperRows}`);
          out.push(`${w} ${lg}: ${long.lines} line(s)`);
          await closeAll(a);
        }
      } finally {
        await a.evaluate(() => {
          const { S } = window.A;
          for (let i = 0; i < 4; i++) S.members.delete('wk-fake' + i), S.prog.delete('wk-bk_wk-fake' + i);
          S.books.delete('wk-bk');
          S.ver = (S.ver || 0) + 1;
          window.A.L.set('eg');
        });
        await a.setViewportSize({ width: 390, height: 844 });
      }
      return out.join(' | ');
    });

    // owner2-week: «الكلام المقتبس مش باين»: every quote was cut to one line while the band under them stayed empty
    await step('The week\'s picture: long quotes get several lines (no empty band), no dots from the source, a lone name never «…»', async () => {
      await closeAll(a);
      const LONG1 = 'قال مالك كما في التمهيد لابن عبد البر (٦٧/١) : ( . . . لا يؤخذ العلم من أربعة ويؤخذ ممن سوى ذلك: لا يؤخذ من سفيه معلن بالسفه وإن كان أروى الناس، ولا يؤخذ من كذاب يكذب في أحاديث الناس، ولا من صاحب هوى يدعو الناس إلى هواه . . . ) ....';
      const LONG2 = '"لا بد أن يكون مع الإنسان أصول كلية يرد إليها الجزئيات ليتكلم بعلم وعدل، ثم يعرف الجزئيات كيف وقعت، وإلا فيبقى في كذب وجهل في الجزئيات، وجهل وظلم في الكليات..."';
      const PIN = 'الخلاف في المسائل الاجتهادية لا يفسد للود قضية، والإنصاف أن تعرف لمخالفك قدره وفضله.';
      const P8 = [['عبد الله', 208], ['محمود خضير', 106], ['عبدالرحمن', 90], ['أيمن', 83], ['أحمد', 26], ['أحمد حلمي', 23], ['سهيله', 17], ['ساره', 4]];
      const people = (k) => P8.slice(0, k).map(([name, pages]) => ({ name, emoji: '🦉', letter: name[0], col: '#2a6f97', pages }));
      const note = (text, o) => Object.assign({ kind: 'quote', kindLabel: 'اقتباس', who: 'محمود خضير', text, crop: '', book: 'منهجية التعامل مع المخالفين', page: 58, rx: 2, rxTop: '❤️', pin: false }, o);
      const base = { circle: 'احتضان الملل', range: '٥ ديسمبر – ١١ ديسمبر', total: 553, portions: 46, full: 0 };
      const sets = {
        'big-long': Object.assign({}, base, { people: people(8), notes: [note(LONG1), note(LONG2, { page: 52 }), note(PIN, { kind: 'note', kindLabel: 'ملاحظة', who: 'أيمن', page: 12, rx: 0, pin: true })] }),
        'owner-7': Object.assign({}, base, { people: people(7), notes: [note(LONG1), note(LONG2, { page: 52, rx: 0 })] }),
        'small-short': Object.assign({}, base, { people: people(3), notes: [note('الصبر مفتاح الفرج'), note('العلم بالتعلم', { kind: 'hl', kindLabel: 'تظليل' }), note('اقرأ كل يوم ولو صفحة', { kind: 'note', kindLabel: 'ملاحظة', pin: true })] }),
      };
      const out = [];
      for (const [k, d] of Object.entries(sets))
        for (const theme of ['paper', 'night']) {
          await savePic(a, `6-${k}-${theme}`, d, { theme });
          const r = await a.evaluate(() => window.A.V.recapCard.last);
          assert(r && r.cards.length, `${k} ${theme}: no quote on it: ` + JSON.stringify(r));
          for (const c of r.cards) {
            // a long quote with room under it gets more than one line, and the room is used
            if (c.full > 1) assert(c.lines > 1, `${k} ${theme}: a long quote on one line: ` + JSON.stringify(r));
            assert(c.lines === c.full || r.space < 100, `${k} ${theme}: a quote cut short over an empty band: ` + JSON.stringify(r));
            assert(!/(\.\s*){2,}…?$|\(\s*\.|…\s*…/.test(c.text) && (c.text.match(/…/g) || []).length <= (c.cut ? 2 : 1), `${k} ${theme}: dots from the source: ` + c.text);
            assert(!c.cut || /…$/.test(c.text), `${k} ${theme}: cut without «…»: ` + c.text);
          }
          assert(r.fs >= 40, `${k} ${theme}: words too small: ${r.fs}`);
          if (k === 'small-short') assert(r.cards.length === 3 && r.cards.every((c) => c.lines === 1 && !c.cut), 'three short quotes: ' + JSON.stringify(r));
          if (k === 'big-long') assert(r.cards.some((c) => c.lines >= 3) && r.cards.length >= 2, '7–8 readers and long quotes: ' + JSON.stringify(r));
          out.push(`${k}/${theme}: ${r.cards.map((c) => c.lines).join('+')} lines @${r.fs}px, ${r.space}px left`);
        }
      // the quote's words on the picture lose the junk at the ends; the note itself keeps them
      const w = await a.evaluate(([l1, l2]) => [window.A.V.recapWords(l1), window.A.V.recapWords(l2)], [LONG1, LONG2]);
      assert(/^قال مالك/.test(w[0]) && /هواه$/.test(w[0]) && !/\(\s*\./.test(w[0]), 'LONG1 tidied: ' + w[0]);
      assert(/^لا بد/.test(w[1]) && /الكليات$/.test(w[1]), 'LONG2 tidied: ' + w[1]);
      // a name of one word too wide for its line keeps its letters with one «…»; a two-word name keeps its first word
      const nm = await a.evaluate(() => {
        const c = document.createElement('canvas').getContext('2d');
        c.font = '600 26px "Readex Pro"';
        const { wrap } = window.A.V.cardKit;
        return [wrap(c, 'محمود خضير', c.measureText('محمود').width + 30, 1)[0], wrap(c, 'عبدالرحمنعبدالعزيز', 80, 1)[0]];
      });
      assert(nm[0] === 'محمود…' && nm[1].length > 2 && /…$/.test(nm[1]), 'names: ' + JSON.stringify(nm));
      return out.join(' | ');
    });

    await step('The week\'s recap pops up by itself in each of my circles (seen in one doesn\'t hide the other\'s)', async () => {
      await closeAll(a);
      // a day of the week the recap is about (Friday: this week; else last week), with reading in it
      const day = await a.evaluate(() => {
        const { U } = window.A;
        const ws = U.parseD(U.today()).getDay() === 5 ? U.weekStart() : U.addDays(U.weekStart(), -7);
        return U.addDays(ws, 1);
      });
      const first = await a.evaluate(() => window.A.P.circle().id);
      await a.evaluate((d) => window.A.D.addPagesToday(3, 0, d), day);
      await a.evaluate(() => {
        for (const k of Object.keys(localStorage)) if (k.startsWith('qs:circleRecap:')) localStorage.removeItem(k);
        window.A.V.checkRecap();
      });
      await a.waitForSelector('.circle-recap', { timeout: 5000 });
      await closeAll(a);
      // my second circle, with reading that week too
      await a.evaluate(async () => {
        const c = await window.A.P.createCircle('حلقة العيلة');
        window.A.U.store.set('circle', typeof c === 'string' ? c : c.id);
        location.reload();
      });
      await a.waitForFunction((cid) => window.A && window.A.P && window.A.P.circle && window.A.P.circle() && window.A.P.circle().id !== cid && (document.getElementById('join-name') || window.A.D.joined()), first, { timeout: 20000 });
      if (await a.$('#join-name')) {
        await a.fill('#join-name', 'أحمد');
        await a.click('#join-form button[type=submit]');
      }
      await a.waitForSelector('.shell #screen', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await closeAll(a);
      // (a member's days live on their profile, the same in every circle: the reading above is there too)
      await until(a, 'my reading that week here too', (d) => ((window.A.S.members.get(window.A.S.me) || {}).days || {})[d] >= 3, day);
      await a.evaluate(() => window.A.V.checkRecap());
      await T(1900);
      const shown = !!(await a.$('.circle-recap'));
      const t = shown ? await a.$eval('.circle-recap', (e) => e.textContent) : '';
      await closeAll(a);
      // back to the first circle for the rest
      await a.evaluate((cid) => {
        window.A.U.store.set('circle', cid);
        location.reload();
      }, first);
      await a.waitForFunction((cid) => window.A && window.A.P && window.A.P.circle && window.A.P.circle() && window.A.P.circle().id === cid && window.A.D.joined(), first, { timeout: 20000 });
      await a.waitForSelector('.shell #screen', { timeout: 15000 });
      await T(2000); // its own recap was seen: nothing pops up
      const again = !!(await a.$('.circle-recap'));
      await closeAll(a);
      assert(shown && /أحمد/.test(t), 'the second circle\'s recap did not pop up: ' + t.slice(0, 120));
      assert(!again, 'the first circle\'s recap popped up again');
      return 'both circles';
    });

    await step('English and no console errors', async () => {
      await a.evaluate(() => {
        window.A.L.set('en');
        window.A.V.go('circle', { seg: 'board' });
      });
      await a.waitForSelector('.cweek');
      const t = await a.$eval('.cweek', (e) => e.textContent);
      assert(/Boss of the week/.test(t), 'English: ' + t);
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
