#!/usr/bin/env node
/*
 * R1 (round 49): a book's discussion is «المجلس»; the optional «أوضة الصوت» (an https:// link the owner/admins set
 * in the circle details, meta/circle.voice; nothing anywhere when unset); the chat touches in V.thread: day lines,
 * the «جديد» line held while the thread stays open, the «رسايل جديدة ↓» pill, a tap on a quote jumps to it (older
 * ones drawn first), and «كتابة من …» drawn in place from presence (no redraw).
 * Round 50 (part M): «المجلس» is one stream on the circle tab (site/js/majlis.js): every channel in time order, a tag
 * per message (a book, a portion or a page: picked with «@» or the @ tile, a pill above the words that opens it),
 * V.openMajlis with a filter pill (the book page's «💬 المجلس N», the portion sheet, the reader with its page), a
 * locked bubble past my reach, b/ch written for older apps, the inbox and quotes across, one unread total.
 *
 *   node tests/e2e/chat.js          (pictures in tests/e2e/shots/chat, or SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'chat');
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
/* «المجلس»'s 📷: inside the box at its end (owner, 2026-12-06, as in WhatsApp) */
const camTile = async (p, key) => {
  const sel = `[data-send][data-key="${key}"]`;
  await p.click(`${sel} [data-act="pic-tray"]`);
};
/* Take the box's tag off: its pill's ✕, or (the tag is the filter's own, so no pill: climb 52) the @ picker's «من غير ربط» */
const untag = async (p, key) => {
  const sel = `[data-send][data-key="${key}"]`;
  if (await p.isVisible(`${sel} .mj-draft [data-act="mj-untag"]`)) return p.click(`${sel} .mj-draft [data-act="mj-untag"]`);
  await p.click(`${sel} .mj-at`);
  await p.click(`${sel} .mj-pk [data-act="mj-untag"]`);
};
/* The @ of «المجلس»'s box: inside the box, it steps out while there are words (owner, 2026-12-06) */
const atTile = async (p, key) => {
  const sel = `[data-send][data-key="${key}"]`;
  await p.click(`${sel} .mj-at`);
};
const closeAll = async (p) => {
  await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
  await T(300);
};
async function pic(p, name) {
  fs.mkdirSync(OUT, { recursive: true });
  await p.screenshot({ path: path.join(OUT, name + '.png') });
}
async function setTheme(p, t) {
  await p.evaluate((t) => {
    window.A.U.store.set('theme', t);
    window.A.V.applyTheme();
    window.A.V.render();
  }, t);
  await T(400);
}
const screenText = (p) => p.evaluate(() => (document.querySelector('#screen') || document.body).textContent.replace(/\s+/g, ' '));
const iso = (p, mins) => p.evaluate((m) => new Date(Date.now() - m * 60e3).toISOString(), mins);
const plus = (t, mins) => new Date(new Date(t).getTime() + mins * 60e3).toISOString();
// messages written as this phone's member
const post = (p, list) =>
  p.evaluate(async (list) => {
    const { D, S } = window.A;
    const ids = [];
    for (const m of list) {
      const id = m.id || D.newId();
      await D.set(`msgs/${id}`, { b: m.b, ch: m.ch || 'gen', by: S.me, text: m.text, at: m.at || new Date().toISOString(), re: m.re || '', react: {} });
      ids.push(id);
    }
    return ids;
  }, list);
const settings = async (env, cid) => (await env.fake.sql('select settings from public.circles where id = $1', [cid]))[0].settings || {};
// the server's copy once it holds what is wanted (the app shows a write before it lands)
const landed = async (env, cid, ok, what) => {
  for (let i = 0; i < 50; i++) {
    if (ok(await settings(env, cid))) return;
    await T(200);
  }
  throw new Error('the server never got ' + what + ': ' + JSON.stringify((await settings(env, cid)).voice));
};
// «المجلس»'s threads: the whole stream, a book's filter, a portion's filter
const K = {
  all: '_all-all',
  b: (b) => ('_all-b' + b).replace(/[^a-z0-9_-]/gi, ''),
  w: (b, w) => ('_all-w' + b + w).replace(/[^a-z0-9_-]/gi, ''),
};
const kOf = (b, ch) => (!b ? K.all : ch && ch !== 'gen' ? K.w(b, ch) : K.b(b));
// a book's (or a portion's) messages in «المجلس» (V.openMajlis); no book: the whole stream
const openTalk = async (p, bid, ch) => {
  await closeAll(p);
  await p.evaluate(([b, ch]) => window.A.V.openMajlis(b, ch), [bid || null, ch || 'gen']);
  await p.waitForSelector(`.seg-chat [data-send][data-key="${kOf(bid, ch)}"]`);
  await T(400);
};
const unreadB = (p, bid) => p.evaluate((id) => window.A.V.mjUnread({ b: id }), bid);
const msgOf = (p, text) => p.evaluate((t) => JSON.parse(JSON.stringify(window.A.S.msgs.find((m) => m.text === t) || null)), text);
const openEdit = async (p) => {
  await closeAll(p);
  await p.evaluate(() => window.A.V.go('circle'));
  await p.waitForSelector('.circle-head');
  await p.click('[data-act="edit-circle"]');
  await p.waitForSelector('#ec-form #ec-vurl');
  await T(300);
};
const saveEdit = (p) => p.click('#ec-form .row-btns.foot .btn');

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bid, cid, keyGen, old, bUid, ctxA;
  // a's catch-up read of the circle's rows (deltaSync): delayed by `slow` ms, or failed once (`failNext`)
  let slow = 0, failNext = false;
  const slowDocs = async (route) => {
    let q = {};
    try {
      q = JSON.parse(route.request().postData() || '{}');
    } catch (e) {}
    if (q.table === 'docs' && q.method === 'select') {
      if (failNext) {
        failNext = false;
        return route.fulfill({ status: 500, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"message":"down"}' }).catch(() => {});
      }
      if (slow) await T(slow);
    }
    route.continue().catch(() => {});
  };
  const hidePage = (p) => p.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const showPage = (p) => p.evaluate(() => {
    delete document.hidden;
    delete document.visibilityState;
    document.dispatchEvent(new Event('visibilitychange'));
  });
  const lineBefore = (p, id, timeout) => until(p, '«جديد» before ' + id, ([k, id]) => {
    const e = document.querySelector(`#msgs-${k} .new-line`);
    return !!(e && e.nextElementSibling && e.nextElementSibling.dataset.mid === id);
  }, [keyGen, id], timeout);
  try {
    await step('Owner and a member, a book with a plan', async () => {
      const A = await H.newUser(browser, env, 'ca@test.local', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      a = A.page;
      ctxA = A.context;
      await a.fill('#cn-name', 'حلقة المجلس');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'محمود');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '4');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      bid = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'cb@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(a, 'two members', () => window.A.S.members.size === 2);
      bUid = await b.evaluate(() => window.A.S.me);
      await until(b, 'the book', (id) => window.A.S.books.has(id), bid);
      for (const p of [a, b]) {
        await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
        await p.addStyleTag({ content: '#toasts { display: none !important; }' });
      }
      keyGen = K.b(bid);
      await closeAll(a);
      await closeAll(b);
    });

    await step('«المجلس» lives on the circle tab: the book page has no chat tab, only «💬 المجلس»; the portion sheet «مجلس الورد»; the reader ⋯ «مجلس الكتاب»', async () => {
      await closeAll(a);
      await a.evaluate((id) => window.A.V.go('book-' + id), bid);
      await a.waitForSelector('.bookpage .bp-bar .bp-mj'); // c53-T3: beside «كتبنا», named
      const tabs = await a.$$eval('.bookpage nav.tabs [role="tab"]', (els) => els.map((e) => e.textContent.trim()));
      // (R3's «الصور» tab sits beside them; c53-R1: «التقدّم» is a sheet now, so الأوراد / الملاحظات)
      assert(tabs.filter((t) => !/الصور/.test(t)).length === 2 && !tabs.some((t) => /المجلس|النقاش/.test(t)), 'tabs: ' + tabs.join(' | '));
      const btn = (await a.textContent('.bp-mj')).replace(/\s+/g, ' ').trim();
      assert((await a.$('.bp-mj svg.ic')) && /المجلس/.test(btn), 'book page button: ' + btn); // the bubble is the app's line icon (book-r4-10)
      // an old link to the book page's chat tab lands on «المجلس», filtered to the book
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'talk', ch: 'gen' }), bid);
      await a.waitForSelector('.seg-chat .mj-filter');
      const st = await a.evaluate(() => ({ route: window.A.V.state.route, opts: window.A.V.state.opts }));
      assert(st.route === 'circle' && st.opts.seg === 'chat' && st.opts.mb === bid, 'old route: ' + JSON.stringify(st));
      // the portion sheet
      await a.evaluate((id) => window.A.V.actions.wird({ dataset: { b: id, w: window.A.S.books.get(id).wirds[0].id } }), bid);
      await a.waitForSelector('.wsheet [data-act="majlis"]');
      const sheetBtn = (await a.textContent('.wsheet [data-act="majlis"]')).replace(/\s+/g, ' ').trim();
      await closeAll(a);
      assert(/مجلس الورد/.test(sheetBtn) && !/نقاش/.test(sheetBtn), 'portion sheet: ' + sheetBtn);
      // the circle's segment is «المجلس» now
      await a.evaluate(() => window.A.V.go('circle'));
      await a.waitForSelector('.segs');
      const segs = await a.$$eval('.segs button', (els) => els.map((e) => e.textContent.trim()));
      assert(segs.some((t) => /^المجلس/.test(t)) && !segs.some((t) => /النقاش/.test(t)), 'circle segments: ' + segs.join(' | '));
      // the reader's ⋯
      await a.evaluate((id) => window.A.R.open(id, { page: 1 }), bid);
      await a.waitForSelector('.rd [data-act="more"]', { timeout: 20000 });
      await T(800);
      await a.click('.rd [data-act="more"]').catch(async () => {
        await a.mouse.click(195, 420);
        await T(400);
        await a.click('.rd [data-act="more"]');
      });
      await a.waitForSelector('.menu-sheet .mi');
      const items = await a.$$eval('.menu-sheet .mi', (els) => els.map((e) => e.textContent.trim()));
      await closeAll(a);
      await a.evaluate(() => window.A.R.close());
      await T(500);
      assert(items.some((t) => /مجلس الكتاب/.test(t)) && !items.some((t) => /نقاش/.test(t)), 'reader ⋯: ' + items.join(' | '));
      return `button «${btn}», sheet «${sheetBtn}»`;
    });

    await step('No voice room set: no row, no space, no hint on the circle tab or in «المجلس» (owner and member)', async () => {
      for (const p of [a, b]) {
        await closeAll(p);
        await p.evaluate(() => window.A.V.go('circle'));
        await p.waitForSelector('.segs');
        assert(!(await p.$('.voice-row')), 'a row on the circle tab');
        assert(!/أوضة الصوت/.test(await screenText(p)), 'a hint on the circle tab');
        // the segments follow the header at the circle's usual gap
        const gap = await p.evaluate(() => document.querySelector('.segs').getBoundingClientRect().top - document.querySelector('.circle-head').getBoundingClientRect().bottom);
        assert(gap <= 16, 'space under the header: ' + gap);
        await openTalk(p, bid);
        assert(!(await p.$('.voice-row')), 'a row in «المجلس»');
        assert(!/أوضة الصوت/.test(await screenText(p)), 'a hint in «المجلس»');
        // («جلسة الكتاب»'s block, round 51, may come first: a planner's «＋ جلسة»)
        assert(await p.$eval('.circle-body', (e) => [...e.children].find((x) => !x.classList.contains('ss-block') && !x.classList.contains('dm-pills')).classList.contains('mj-filter')), '«المجلس» does not start with its filter');
      }
      assert(!(await b.$('[data-act="edit-circle"]')), 'the member can open the circle details');
      assert(!(await settings(env, cid)).voice, 'voice in settings');
    });

    await step('Only https:// is taken: http://, javascript:, ftp:, spaces, a host with no dot are refused (sheet stays)', async () => {
      await openEdit(a);
      // the room's card has its title inside (climb 52: no «(لو حابين)», no hint line repeating the placeholder)
      const help = await a.textContent('#ec-v-t');
      assert(/أوضة الصوت/.test(help) && !(await a.$('#ec-v-h')), 'title: ' + help);
      await a.evaluate(() => document.querySelector('#ec-form .ec-voice').scrollIntoView({ block: 'center' }));
      await T(300);
      await pic(a, 'r1-setting-light');
      for (const bad of ['http://discord.gg/abc', 'javascript:alert(1)', 'ftp://x.com/a', 'https://exa mple.com', 'https://localhost/x', 'https:discord.gg/room', 'https:/discord.gg/room']) {
        await a.fill('#ec-vurl', bad);
        await saveEdit(a);
        await T(250);
        assert(await a.$('#ec-form'), 'the sheet closed for ' + bad);
        assert(await a.$eval('#ec-v-err', (e) => !e.hidden), 'no error for ' + bad);
      }
      await a.evaluate(() => document.querySelector('#ec-form .ec-voice').scrollIntoView({ block: 'center' }));
      await pic(a, 'r1-setting-error');
      assert(!(await settings(env, cid)).voice, 'a bad link was saved');
      const ok = await a.evaluate(() => ['https://discord.gg/abc', 'javascript:alert(1)', 'http://a.com', 'data:text/html,x', 'https://a.com/"x', 'https:discord.gg/x', 'HTTPS://a.com/x'].map((u) => window.A.V.voiceOk(u)));
      assert(JSON.stringify(ok) === '[true,false,false,false,false,false,true]', 'V.voiceOk: ' + JSON.stringify(ok));
      // a «https:discord.gg/…» already in the row (an older app) is not drawn: it would open a path inside the app
      const drawn = await a.evaluate(() => {
        const { S, V } = window.A;
        const c0 = S.circle;
        S.circle = Object.assign({}, c0, { voice: { url: 'https:discord.gg/room' } });
        const r = [V.voice(), V.voiceRow()];
        S.circle = c0;
        return r;
      });
      assert(drawn[0] === null && drawn[1] === '', 'drawn: ' + JSON.stringify(drawn));
    });

    await step('The owner sets it (a bare discord.gg link gets https://, stored as the parsed link) with a name; the member sees the row and its link', async () => {
      await a.fill('#ec-vurl', 'Discord.GG/naqra-voice');
      await a.fill('#ec-vname', 'قعدة الخميس');
      await saveEdit(a);
      await until(a, 'saved', () => ((window.A.S.circle || {}).voice || {}).url === 'https://discord.gg/naqra-voice');
      await landed(env, cid, (st) => st.voice && st.voice.url === 'https://discord.gg/naqra-voice' && st.voice.name === 'قعدة الخميس', 'the link and its name');
      await until(b, 'the member has it', () => !!((window.A.S.circle || {}).voice || {}).url);
      await closeAll(b);
      // not on the news; once, at the top of «المجلس»
      await b.evaluate(() => window.A.V.go('circle'));
      await b.waitForSelector('.segs');
      assert(!(await b.$('.voice-row')), 'the row on the news');
      await openTalk(b, null);
      await b.waitForSelector('.circle-body.seg-chat > .voice-row');
      // (the pills «المجلس | خاص», notes64 D, sit above everything in «المجلس»: the stream's own blocks start after them)
      assert(await b.$eval('.circle-body', (e) => [...e.children].find((x) => !x.classList.contains('dm-pills')).classList.contains('voice-row')), '«المجلس» does not start with the row');
      assert((await b.$$('.voice-row')).length === 1, 'more than one row');
      const row = await b.$eval('.voice-row', (e) => ({ href: e.getAttribute('href'), target: e.target, rel: e.rel, t: e.textContent.replace(/\s+/g, ' ').trim() }));
      assert(row.href === 'https://discord.gg/naqra-voice' && row.target === '_blank' && /noopener/.test(row.rel), 'row: ' + JSON.stringify(row));
      assert(/🎧/.test(row.t) && /أوضة الصوت/.test(row.t) && /ادخل/.test(row.t) && /قعدة الخميس/.test(row.t), 'row words: ' + row.t);
      // the edged row: a border, the lip, 44px+
      const look = await b.$eval('.voice-row', (e) => {
        const s = getComputedStyle(e);
        return { bw: s.borderTopWidth, sh: s.boxShadow !== 'none', h: e.getBoundingClientRect().height };
      });
      assert(look.bw === '1px' && look.sh && look.h >= 44, 'look: ' + JSON.stringify(look));
      // a book's filter and a portion's: still once, on top
      await openTalk(b, bid);
      assert(await b.$eval('.circle-body', (e) => [...e.children].find((x) => !x.classList.contains('dm-pills')).classList.contains('voice-row')), 'a book\'s «المجلس» does not start with the row');
      const w1 = await b.evaluate((id) => window.A.S.books.get(id).wirds[0].id, bid);
      await openTalk(b, bid, w1);
      assert(await b.$eval('.circle-body', (e) => [...e.children].find((x) => !x.classList.contains('dm-pills')).classList.contains('voice-row')), 'a portion\'s «المجلس» has no row');
      assert((await b.$$('.voice-row')).length === 1, 'more than one row under a filter');
      return row.t;
    });

    await step('A member cannot change it, even writing meta/circle directly (owner/admin only on the server)', async () => {
      const r = await b.evaluate(async () => {
        const { D, S, V } = window.A;
        try {
          await D.set('meta/circle', Object.assign({}, V.clean(S.circle), { voice: { url: 'https://evil.example.com/x' } }));
          return 'no error';
        } catch (e) {
          return 'refused ' + (e.code || e.message);
        }
      });
      await T(800);
      const st = await settings(env, cid);
      assert(st.voice && st.voice.url === 'https://discord.gg/naqra-voice', 'changed by a member: ' + JSON.stringify(st.voice));
      return r;
    });

    await step('Pictures: the voice row on the circle tab and atop «المجلس», and the setting, light and dark', async () => {
      for (const t of ['light', 'dark']) {
        await setTheme(b, t);
        await openTalk(b, null);
        await b.waitForSelector('.seg-chat > .voice-row');
        await T(300);
        await pic(b, `r1-voice-circle-${t}`);
        await openTalk(b, bid);
        await pic(b, `r1-voice-majlis-${t}`);
      }
      await setTheme(b, 'light');
      await openEdit(a);
      await setTheme(a, 'dark');
      await a.evaluate(() => document.querySelector('#ec-form .ec-voice').scrollIntoView({ block: 'center' }));
      await T(300);
      await pic(a, 'r1-setting-dark');
      await setTheme(a, 'light');
      await closeAll(a);
    });

    await step('Cleared by the owner: the key leaves the server, the row leaves every screen', async () => {
      await openEdit(a);
      assert((await a.$eval('#ec-vurl', (e) => e.value)) === 'https://discord.gg/naqra-voice', 'the box does not show the link');
      await a.click('[data-v-clear]');
      await saveEdit(a);
      await until(a, 'cleared', () => !(window.A.S.circle || {}).voice);
      await landed(env, cid, (st) => !('voice' in st), 'no voice key');
      await until(b, 'the member lost it', () => !(window.A.S.circle || {}).voice);
      await openTalk(b, null);
      await T(300);
      assert(!(await b.$('.voice-row')), 'row still on the circle tab');
      await openTalk(b, bid);
      assert(!(await b.$('.voice-row')), 'row still in «المجلس»');
    });

    await step('An Arabic path: stored as its parsed link and still shown; one too long once stored is refused with its own words', async () => {
      const arab = 'https://meet.jit.si/حلقة-القراءة-بتاعتنا';
      const want = await a.evaluate((u) => new URL(u).href, arab);
      await openEdit(a);
      await a.fill('#ec-vurl', arab);
      await saveEdit(a);
      await landed(env, cid, (st) => st.voice && st.voice.url === want, 'the Arabic link');
      await until(b, 'the member has it', (u) => ((window.A.S.circle || {}).voice || {}).url === u, want);
      await openTalk(b, null);
      await b.waitForSelector('.seg-chat > .voice-row');
      assert((await b.$eval('.voice-row', (e) => e.getAttribute('href'))) === want, 'the row\'s link');
      // 50 Arabic letters: 70 typed, 320 once stored
      const long = 'https://meet.jit.si/' + 'ق'.repeat(50);
      const chk = await a.evaluate((u) => ({ typed: u.length, stored: new URL(u).href.length, ok: window.A.V.voiceOk(u) }), long);
      assert(chk.typed <= 300 && chk.stored > 300 && !chk.ok, 'V.voiceOk: ' + JSON.stringify(chk));
      await openEdit(a);
      await a.fill('#ec-vurl', long);
      await saveEdit(a);
      await T(250);
      assert(await a.$('#ec-form'), 'the sheet closed');
      const msg = await a.$eval('#ec-v-err', (e) => (e.hidden ? '' : e.textContent));
      assert(/طويل/.test(msg), 'error: ' + msg);
      await a.evaluate(() => document.querySelector('#ec-form .ec-voice').scrollIntoView({ block: 'center' }));
      await pic(a, 'r1-setting-too-long');
      let st = await settings(env, cid);
      assert(st.voice && st.voice.url === want, 'changed: ' + JSON.stringify(st.voice));
      // cleared again for what follows
      await a.click('[data-v-clear]');
      await saveEdit(a);
      await landed(env, cid, (st) => !('voice' in st), 'cleared');
      await until(b, 'the member lost it', () => !(window.A.S.circle || {}).voice);
      await closeAll(a);
    });

    await step('Two admins: a form opened before the other adds (or removes) the room, saved with only the motto, leaves the room as it is', async () => {
      const err = await a.evaluate(([c, u]) => window.A.P.setRole(c, u, 'admin').then(() => '', (e) => String(e.message || e)), [cid, bUid]);
      assert(!err, 'setRole: ' + err);
      await b.reload();
      await b.waitForSelector('.shell #screen', { timeout: 20000 });
      await until(b, 'admin', () => window.A.S.canEdit, null, 15000);
      await b.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await b.addStyleTag({ content: '#toasts { display: none !important; }' });
      // b opens the details with no room; meanwhile a adds one
      await openEdit(b);
      assert((await b.$eval('#ec-vurl', (e) => e.value)) === '', 'b sees a room');
      await openEdit(a);
      await a.fill('#ec-vurl', 'https://discord.gg/two-admins');
      await saveEdit(a);
      await landed(env, cid, (st) => st.voice && st.voice.url === 'https://discord.gg/two-admins', 'the room from a');
      await until(b, 'b has the room', () => !!((window.A.S.circle || {}).voice || {}).url);
      await b.fill('#ec-motto', 'شعار من المشرفة');
      await saveEdit(b);
      await landed(env, cid, (st) => st.motto === 'شعار من المشرفة', 'b\'s motto');
      await T(600);
      let st = await settings(env, cid);
      assert(st.voice && st.voice.url === 'https://discord.gg/two-admins', 'the room went: ' + JSON.stringify(st.voice));
      // the other way: b's form shows the room, a removes it, b saves only the motto: it stays removed
      await openEdit(b);
      assert((await b.$eval('#ec-vurl', (e) => e.value)) === 'https://discord.gg/two-admins', 'b does not see the room');
      await openEdit(a);
      await a.click('[data-v-clear]');
      await saveEdit(a);
      await landed(env, cid, (st) => !('voice' in st), 'the room removed by a');
      await until(b, 'b lost the room', () => !(window.A.S.circle || {}).voice);
      await b.fill('#ec-motto', 'شعار تاني');
      await saveEdit(b);
      await landed(env, cid, (st) => st.motto === 'شعار تاني', 'b\'s second motto');
      await T(600);
      st = await settings(env, cid);
      assert(!('voice' in st), 'an old form put the room back: ' + JSON.stringify(st.voice));
      await closeAll(b);
    });

    await step('Day lines: one per day («امبارح», then «النهارده» …), none between messages of the same day', async () => {
      // A opens «عام» once (this phone starts counting unread there), then older talk comes in
      await openTalk(a, bid, 'gen');
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      // noon of 3 days ago and of yesterday: «now − a day and 30 minutes» crossed a midnight in a run just after one
      const noon = (days) => a.evaluate((n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - n); return d.toISOString(); }, days);
      const d3 = await noon(3), d1 = await noon(1);
      await post(b, [{ b: bid, text: 'الفصل الأول كان حلو قوي، خصوصًا الجزء بتاع البداية.', at: d3 }]);
      [old] = await post(a, [{ b: bid, text: 'فعلًا، وأنا عجبني إزاي ربط الأحداث ببعض.', at: plus(d3, 5) }]);
      await post(b, [{ b: bid, text: 'حد وصل للفصل التاني؟', at: d1 }]);
      await post(a, [{ b: bid, text: 'لسه، النهارده إن شاء الله.', at: plus(d1, 3) }]);
      await until(a, 'four messages', (id) => window.A.S.msgs.filter((m) => m.b === id).length >= 4, bid);
      await openTalk(a, bid, 'gen');
      const lines = await a.$$eval(`#msgs-${keyGen} .day-line`, (els) => els.map((e) => e.textContent.trim()));
      assert(lines.length === 2, 'day lines: ' + lines.join(' | '));
      assert(lines[1] === 'امبارح', 'yesterday: ' + lines.join(' | '));
      assert(!(await a.$(`#msgs-${keyGen} .new-line`)), 'a «جديد» line for messages older than my last visit');
      return lines.join(' • ');
    });

    let ids;
    await step('«جديد»: at the first unread when opened; held while open (after it is read and more come); gone on return', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      await T(300);
      ids = await post(b, [{ b: bid, text: 'أنا خلّصت الورد، والجزء الأخير محتاج كلام.' }, { b: bid, text: 'مين فاضي نتكلم فيه بالليل؟' }]);
      await until(a, 'the new ones', (id) => window.A.V.mjUnread({ b: id }) === 2, bid);
      await openTalk(a, bid, 'gen');
      const next = await a.$eval(`#msgs-${keyGen} .new-line`, (e) => e.nextElementSibling && e.nextElementSibling.dataset.mid);
      assert(next === ids[0], `«جديد» before ${next}, want ${ids[0]}`);
      await until(a, 'read at the bottom', (id) => window.A.V.mjUnread({ b: id }) === 0, bid);
      await post(b, [{ b: bid, text: 'وكمان عايزة أسأل عن ص ١٢' }]);
      await until(a, 'the third', (k) => document.querySelectorAll(`#msgs-${k} .msg`).length >= 7, keyGen);
      await T(500);
      const still = await a.$eval(`#msgs-${keyGen} .new-line`, (e) => e.nextElementSibling && e.nextElementSibling.dataset.mid).catch(() => null);
      assert(still === ids[0], '«جديد» moved or went: ' + still);
      const days = await a.$$eval(`#msgs-${keyGen} .day-line`, (els) => els.map((e) => e.textContent.trim()));
      assert(days[days.length - 1] === 'النهارده', 'today: ' + days.join(' | '));
      // pictures: phone light and dark, then a laptop
      for (const t of ['light', 'dark']) {
        await setTheme(a, t);
        await a.evaluate(() => document.querySelector('.circle .segs').scrollIntoView({ block: 'start' }));
        await T(300);
        await pic(a, `r1-majlis-${t}`);
      }
      await setTheme(a, 'light');
      await a.setViewportSize({ width: 1280, height: 800 });
      await T(700);
      await a.evaluate(() => document.querySelector('.circle .segs').scrollIntoView({ block: 'start' }));
      await T(300);
      await pic(a, 'r1-majlis-laptop');
      await a.setViewportSize({ width: 390, height: 844 });
      await T(500);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      await T(300);
      await openTalk(a, bid, 'gen');
      assert(!(await a.$(`#msgs-${keyGen} .new-line`)), 'the line came back with nothing new');
    });

    await step('«رسايل جديدة ↓»: messages coming while scrolled up show the pill and stay unread; a tap goes down and reads', async () => {
      const t0 = await iso(b, 600);
      const many = [];
      for (let i = 0; i < 24; i++) many.push({ b: bid, text: `رسالة قديمة رقم ${i + 1} عشان القايمة تطول وتتسحب لفوق.`, at: plus(t0, i) });
      await post(b, many);
      await until(a, 'a long list', (k) => document.querySelectorAll(`#msgs-${k} .msg`).length >= 30, keyGen);
      await T(400);
      await a.evaluate((k) => (document.getElementById('msgs-' + k).scrollTop = 0), keyGen);
      await T(500);
      await post(b, [{ b: bid, text: 'إنتو فين؟ 👀' }, { b: bid, text: 'تعالوا المجلس' }]);
      await a.waitForSelector('.thread .new-pill:not([hidden])', { timeout: 8000 });
      await until(a, 'both counted', () => /٢/.test(document.querySelector('.thread .new-pill').textContent));
      const pill = (await a.textContent('.thread .new-pill')).replace(/\s+/g, ' ').trim();
      assert(/رسايل جديدة/.test(pill), 'pill: ' + pill);
      assert((await a.evaluate((id) => window.A.V.mjUnread({ b: id }), bid)) === 2, 'marked read while scrolled up');
      assert(await a.evaluate((k) => document.getElementById('msgs-' + k).scrollTop < 50, keyGen), 'the list moved');
      await a.evaluate(() => document.querySelector('.thread .th-float').scrollIntoView({ block: 'center' }));
      await T(300);
      await pic(a, 'r1-majlis-pill');
      await a.click('.thread .new-pill');
      await until(a, 'at the bottom and read', ([k, id]) => {
        const m = document.getElementById('msgs-' + k);
        return m.scrollTop + m.clientHeight >= m.scrollHeight - 40 && window.A.V.mjUnread({ b: id }) === 0;
      }, [keyGen, bid]);
      await until(a, 'pill gone', () => document.querySelector('.thread .new-pill').hidden);
      return pill;
    });

    await step('A tap on a quote goes to that message and lights it', async () => {
      await post(b, [{ b: bid, text: 'بالظبط! الربط ده هو اللي شدّني.', re: old }]);
      await until(a, 'the reply', (k) => !!document.querySelector(`#msgs-${k} .bub .re`), keyGen);
      await a.evaluate((k) => { const m = document.getElementById('msgs-' + k); m.scrollTop = m.scrollHeight; }, keyGen);
      await T(500);
      await a.click(`#msgs-${keyGen} .msg:last-child .re`);
      await until(a, 'lit and in view', ([k, id]) => {
        const box = document.getElementById('msgs-' + k);
        const el = box.querySelector(`.msg[data-mid="${id}"]`);
        if (!el || !el.classList.contains('flash-m')) return false;
        const r = el.getBoundingClientRect(), bx = box.getBoundingClientRect();
        return r.top >= bx.top - 2 && r.bottom <= bx.bottom + 2;
      }, [keyGen, old]);
      await a.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), old);
      await pic(a, 'r1-majlis-quote');
    });

    await step('A quote older than the newest 400 (the circle chat): drawn back to it, then lit', async () => {
      await a.evaluate(async () => {
        const { D, S } = window.A;
        const t0 = Date.now() - 3 * 86400e3;
        const rows = [];
        for (let i = 0; i < 410; i++) rows.push([`msgs/old${String(i).padStart(4, '0')}`, { b: '_c', ch: 'gen', by: S.me, text: `رسالة ${i + 1}`, at: new Date(t0 + i * 60e3).toISOString(), re: '', react: {} }]);
        await D.setMany(rows);
      });
      await until(a, '410 in the chat', () => window.A.S.msgs.filter((m) => m.b === '_c').length >= 410, null, 20000);
      await post(b, [{ b: '_c', text: 'فاكرين أول رسالة؟ 😄', re: 'old0000' }]);
      await until(a, 'the reply', () => window.A.S.msgs.some((m) => m.b === '_c' && m.re === 'old0000'));
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle', { seg: 'chat' }));
      await a.waitForSelector('.seg-chat .msgs .msg');
      await T(600);
      assert(!(await a.$('.seg-chat .msg[data-mid="old0000"]')), 'the first is drawn already (no 400 window?)');
      await a.click('.seg-chat .msg:last-child .re');
      await until(a, 'drawn and lit', () => {
        const el = document.querySelector('.seg-chat .msg[data-mid="old0000"]');
        return el && el.classList.contains('flash-m');
      });
      await until(a, 'in view', () => {
        const box = document.querySelector('.seg-chat .msgs');
        const r = document.querySelector('.seg-chat .msg[data-mid="old0000"]').getBoundingClientRect(), bx = box.getBoundingClientRect();
        return r.top >= bx.top - 2 && r.bottom <= bx.bottom + 2;
      });
    });

    await step('A real cold open: the app opens from its cache and the refresh brings what came meanwhile; «جديد» on the first of them, nothing read before', async () => {
      // read to the end, the cache saved, then the app closed
      await openTalk(a, bid, 'gen');
      await a.evaluate((k) => { const m = document.getElementById('msgs-' + k); m.scrollTop = m.scrollHeight; }, keyGen);
      await until(a, 'read', (id) => window.A.V.mjUnread({ b: id }) === 0, bid);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      // one comes while a is elsewhere: it is in the saved copy, unread
      const [cached] = await post(b, [{ b: bid, text: 'دي وصلت قبل ما تقفل.' }]);
      await until(a, 'one unread', (id) => window.A.V.mjUnread({ b: id }) === 1, bid);
      await T(2500);
      const seen0 = await a.evaluate((id) => JSON.stringify(window.A.U.store.get('mjSeen:' + window.A.P.circle().id, null)), bid);
      await a.close();
      const ids2 = await post(b, [{ b: bid, text: 'رسالة وصلت والتطبيق مقفول.' }, { b: bid, text: 'وكمان دي.' }, { b: bid, text: 'وتالتة.' }]);
      // opened again on a slow connection: the refresh of the circle's rows takes 4 s
      a = H.attachErrors(await ctxA.newPage());
      slow = 4000;
      await a.route('**/rest/v1/__query', slowDocs);
      await a.goto(env.siteUrl, { waitUntil: 'load' });
      await a.waitForSelector('.shell #screen', { timeout: 20000 });
      await a.addStyleTag({ content: '#toasts { display: none !important; }' });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      const state = await a.evaluate(() => ({ loaded: !!window.A.S.loaded.msgs, fresh: window.A.D.fresh() }));
      assert(state.loaded && !state.fresh, 'not the cached state: ' + JSON.stringify(state));
      // an old route to the book page's chat: «المجلس» on the book
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'talk', ch: 'gen' }), bid);
      await a.waitForSelector(`.seg-chat [data-send][data-key="${keyGen}"]`);
      await T(800);
      const cold = await a.evaluate(([id, k]) => {
        const m = document.getElementById('msgs-' + k);
        return { fresh: window.A.D.fresh(), seen: JSON.stringify(window.A.U.store.get('mjSeen:' + window.A.P.circle().id, null)), nl: !!document.querySelector('.new-line'), n: m.querySelectorAll('.msg').length, end: m.scrollTop + m.clientHeight >= m.scrollHeight - 30 };
      }, [bid, keyGen]);
      await pic(a, 'r1-cold-held');
      assert(!cold.fresh, 'the refresh was not slow');
      await until(a, 'the refresh', () => window.A.D.fresh(), null, 15000);
      slow = 0;
      await until(a, '«جديد» before the first unread (the cached one)', ([k, id]) => {
        const e = document.querySelector(`#msgs-${k} .new-line`);
        return !!(e && e.nextElementSibling && e.nextElementSibling.dataset.mid === id);
      }, [keyGen, cached]);
      const unread = await a.evaluate((id) => window.A.V.mjUnread({ b: id }), bid);
      assert(cold.seen === seen0, `marked read before the refresh: ${cold.seen} (was ${seen0})`);
      assert(!cold.nl, 'a «جديد» line before the refresh');
      assert(cold.n > 5 && cold.end, 'held at its oldest messages, not its bottom: ' + JSON.stringify(cold));
      assert(unread === 4, 'read as they came: ' + unread);
      assert(await a.$(`#msgs-${keyGen} .msg[data-mid="${ids2[0]}"]`), 'the refresh did not bring the three');
      // on screen, they are read once the moment passes
      await until(a, 'read once shown', (id) => window.A.V.mjUnread({ b: id }) === 0, bid, 8000);
    });

    await step('Messages coming while the page is hidden (phone locked) stay unread; back on the page, «جديد» is on the first of them', async () => {
      await openTalk(a, bid, 'gen');
      await a.evaluate((k) => { const m = document.getElementById('msgs-' + k); m.scrollTop = m.scrollHeight; }, keyGen);
      await until(a, 'read', (id) => window.A.V.mjUnread({ b: id }) === 0, bid);
      await T(3500);
      await a.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      const ids3 = await post(b, [{ b: bid, text: 'إنت فين؟' }, { b: bid, text: 'رد لما تفضى.' }]);
      await until(a, 'both came', (id) => window.A.V.mjUnread({ b: id }) === 2, bid);
      await T(1000);
      assert((await a.evaluate((id) => window.A.V.mjUnread({ b: id }), bid)) === 2, 'read while hidden');
      await a.evaluate(() => {
        delete document.hidden;
        delete document.visibilityState;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await until(a, '«جديد» before the first of them', ([k, id]) => {
        const e = document.querySelector(`#msgs-${k} .new-line`);
        return !!(e && e.nextElementSibling && e.nextElementSibling.dataset.mid === id);
      }, [keyGen, ids3[0]]);
      const inView = await a.evaluate((k) => {
        const m = document.getElementById('msgs-' + k), r = m.querySelector('.new-line').getBoundingClientRect(), bx = m.getBoundingClientRect();
        return r.top >= bx.top - 2 && r.bottom <= bx.bottom + 2;
      }, keyGen);
      assert(inView, 'the line is not on screen');
      await until(a, 'read once shown', (id) => window.A.V.mjUnread({ b: id }) === 0, bid, 8000);
    });

    await step('A slow catch-up after unlocking: what comes before it lands stays unread (no fixed 3 s); then «جديد» on the first of them', async () => {
      await openTalk(a, bid, 'gen');
      await a.evaluate((k) => { const m = document.getElementById('msgs-' + k); m.scrollTop = m.scrollHeight; }, keyGen);
      await until(a, 'read', (id) => window.A.V.mjUnread({ b: id }) === 0, bid, 8000);
      await T(3500);
      await hidePage(a);
      await T(300);
      slow = 7000;
      await showPage(a);
      await T(3600);
      const ids4 = await post(b, [{ b: bid, text: 'لسه فاتح؟' }, { b: bid, text: 'طيب.' }]);
      await until(a, 'both came', (id) => window.A.V.mjUnread({ b: id }) === 2, bid);
      await T(1200);
      const mid = await a.evaluate((id) => window.A.V.mjUnread({ b: id }), bid);
      assert(mid === 2, 'read before the catch-up landed: ' + mid);
      await lineBefore(a, ids4[0], 15000);
      slow = 0;
      await until(a, 'read once shown', (id) => window.A.V.mjUnread({ b: id }) === 0, bid, 15000);
    });

    await step('The picture viewer open over the thread: what comes under it stays unread; closed, «جديد» is on the first of them', async () => {
      // b sends a picture to «عام»
      const png = await b.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 320;
        c.height = 240;
        const g = c.getContext('2d');
        g.fillStyle = '#3a7';
        g.fillRect(0, 0, 320, 240);
        return c.toDataURL('image/png').split(',')[1];
      });
      await openTalk(b, bid, 'gen');
      if (!(await b.$(`.pic-tray[data-key="tray-${keyGen}"]`))) await camTile(b, keyGen);
      await b.waitForSelector(`.pic-tray[data-key="tray-${keyGen}"] input[data-pic-in]:not([capture])`, { state: 'attached' });
      await b.setInputFiles(`.pic-tray[data-key="tray-${keyGen}"] input[data-pic-in]:not([capture])`, [{ name: 'green.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') }]);
      await until(b, 'ready in the tray', (k) => {
        const t = document.querySelector(`.pic-tray[data-key="tray-${k}"]`);
        return t && t.querySelectorAll('.pt-it').length === 1 && !t.querySelector('.pt-it.prep');
      }, keyGen, 30000);
      await b.click(`[data-send][data-key="${keyGen}"] button.btn`);
      // a, at the bottom of «عام», opens it
      await openTalk(a, bid, 'gen');
      await until(a, 'the picture', (k) => !!document.querySelector(`#msgs-${k} .pgrid .ptile`), keyGen, 20000);
      await a.evaluate((k) => { const m = document.getElementById('msgs-' + k); m.scrollTop = m.scrollHeight; }, keyGen);
      await until(a, 'read', (id) => window.A.V.mjUnread({ b: id }) === 0, bid, 8000);
      await a.click(`#msgs-${keyGen} .pgrid .ptile`);
      await a.waitForSelector('.pxv.in');
      assert(await a.evaluate(() => window.A.Pics.viewing()), 'Pics.viewing() is false with the viewer open');
      const [under] = await post(b, [{ b: bid, text: 'شفت الصورة؟' }]);
      await until(a, 'it came', (id) => window.A.V.mjUnread({ b: id }) === 1, bid);
      await T(1200);
      assert((await a.evaluate((id) => window.A.V.mjUnread({ b: id }), bid)) === 1, 'read under the viewer');
      await a.keyboard.press('Escape');
      await until(a, 'closed', () => !document.querySelector('.pxv'));
      await lineBefore(a, under, 8000);
      await until(a, 'read once shown', (id) => window.A.V.mjUnread({ b: id }) === 0, bid, 8000);
    });

    await step('The first refresh failed: a later catch-up (unlocking) makes the phone fresh again, and reading works', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      await T(2500);
      await a.close();
      a = H.attachErrors(await ctxA.newPage());
      failNext = true;
      await a.route('**/rest/v1/__query', slowDocs);
      await a.goto(env.siteUrl, { waitUntil: 'load' });
      await a.waitForSelector('.shell #screen', { timeout: 20000 });
      await a.addStyleTag({ content: '#toasts { display: none !important; }' });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await T(1500);
      assert(!failNext, 'the first refresh did not ask');
      assert(!(await a.evaluate(() => window.A.D.fresh())), 'fresh although the first refresh failed');
      await hidePage(a);
      await showPage(a);
      await until(a, 'fresh after the catch-up', () => window.A.D.fresh(), null, 10000);
      // the browser's own line for the refused read is expected
      a.__errors = a.__errors.filter((e) => !/status of 500/.test(e));
      await T(3500);
      await post(b, [{ b: bid, text: 'رجعت؟' }]);
      await until(a, 'one unread', (id) => window.A.V.mjUnread({ b: id }) === 1, bid);
      await openTalk(a, bid, 'gen');
      await until(a, 'read in the thread', (id) => window.A.V.mjUnread({ b: id }) === 0, bid, 8000);
    });

    await step('401 unread: drawn back to the first unread, «جديد» on it, nothing marked read', async () => {
      const ch = await a.evaluate((id) => window.A.S.books.get(id).wirds[1].id, bid);
      const key = K.w(bid, ch);
      await openTalk(a, bid, ch); // opened once: this phone counts unread there from now
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      await T(500);
      await b.evaluate(async ([id, ch]) => {
        const { D, S } = window.A;
        const t0 = Date.now() + 500;
        const rows = [];
        for (let i = 0; i < 401; i++) rows.push([`msgs/u401${String(i).padStart(4, '0')}`, { b: id, ch, by: S.me, text: `جديدة ${i + 1}`, at: new Date(t0 + i * 10).toISOString(), re: '', react: {} }]);
        await D.setMany(rows);
      }, [bid, ch]);
      await until(a, '401 unread', ([id, ch]) => window.A.V.mjUnread({ b: id, w: ch }) === 401, [bid, ch], 25000);
      await openTalk(a, bid, ch);
      await T(1000);
      const r = await a.evaluate(([k, id, ch]) => {
        const m = document.getElementById('msgs-' + k);
        const nl = m.querySelector('.new-line');
        return { n: m.querySelectorAll('.msg').length, next: nl && nl.nextElementSibling && nl.nextElementSibling.dataset.mid, unread: window.A.V.mjUnread({ b: id, w: ch }), end: m.scrollTop + m.clientHeight >= m.scrollHeight - 30 };
      }, [key, bid, ch]);
      assert(r.next === 'u4010000', '«جديد» before ' + r.next);
      assert(r.n === 401, 'messages drawn: ' + r.n);
      assert(r.unread === 401 && !r.end, 'marked read / jumped to the end: ' + JSON.stringify(r));
      // 15 more come while reading from the line: the first unread and its line stay
      await b.evaluate(async ([id, ch]) => {
        const { D, S } = window.A;
        const t0 = Date.now();
        const rows = [];
        for (let i = 0; i < 15; i++) rows.push([`msgs/u401m${String(i).padStart(2, '0')}`, { b: id, ch, by: S.me, text: `كمان ${i + 1}`, at: new Date(t0 + i * 10).toISOString(), re: '', react: {} }]);
        await D.setMany(rows);
      }, [bid, ch]);
      await until(a, '416 unread', ([id, ch]) => window.A.V.mjUnread({ b: id, w: ch }) === 416, [bid, ch], 15000);
      await until(a, 'drawn', (k) => document.querySelectorAll(`#msgs-${k} .msg`).length >= 416, key);
      await T(500);
      const r2 = await a.evaluate((k) => {
        const m = document.getElementById('msgs-' + k);
        const nl = m.querySelector('.new-line');
        return { n: m.querySelectorAll('.msg').length, next: nl && nl.nextElementSibling && nl.nextElementSibling.dataset.mid, first: !!m.querySelector('.msg[data-mid="u4010000"]') };
      }, key);
      assert(r2.next === 'u4010000' && r2.first && r2.n === 416, 'the first unread or its line went: ' + JSON.stringify(r2));
      return JSON.stringify(r);
    });

    await step('A message while the thread sits at its bottom: drawn once, read at once', async () => {
      await openTalk(a, bid, 'gen');
      await a.evaluate((k) => { const m = document.getElementById('msgs-' + k); m.scrollTop = m.scrollHeight; }, keyGen);
      await T(1500);
      await a.evaluate(() => {
        const V = window.A.V;
        window.__thr = V.thread;
        window.__draws = 0;
        V.thread = (...x) => (window.__draws++, window.__thr(...x));
      });
      await post(b, [{ b: bid, text: 'رسالة وإنت تحت.' }]);
      await until(a, 'drawn and read', (id) => !!document.querySelector('.msgs .msg:last-child') && /رسالة وإنت تحت/.test(document.querySelector('.msgs .msg:last-child').textContent) && window.A.V.mjUnread({ b: id }) === 0, bid);
      await T(1200);
      const n = await a.evaluate(() => {
        window.A.V.thread = window.__thr;
        return window.__draws;
      });
      const end = await a.evaluate((k) => { const m = document.getElementById('msgs-' + k); return m.scrollTop + m.clientHeight >= m.scrollHeight - 30; }, keyGen);
      assert(end, 'left the bottom');
      assert(n === 1, `drawn ${n}× for one message`);
    });

    await step('Typing: «كتابة من …» on the other phone in the same thread only, drawn in place (no redraw); off when sent or emptied', async () => {
      await openTalk(a, bid, 'gen');
      await openTalk(b, bid, 'gen');
      const tk = '_all|all'; // one typing line for the whole stream
      // b counts thread draws: a typing-only presence change must not cause one
      await b.evaluate(() => {
        const V = window.A.V;
        window.__draws = 0;
        const o = V.thread;
        V.thread = (...x) => (window.__draws++, o(...x));
      });
      await T(2000);
      const before = await b.evaluate(() => window.__draws);
      await a.focus(`#in-${keyGen}`);
      await a.keyboard.type('بكتب حاجة', { delay: 40 });
      await b.waitForSelector(`.typing[data-tk="${tk}"]:not([hidden])`, { timeout: 8000 });
      const t = (await b.textContent(`.typing[data-tk="${tk}"]`)).trim();
      assert(/كتابة من/.test(t) && /محمود/.test(t), 'typing line: ' + t);
      await b.evaluate(() => document.querySelector('.thread .th-float').scrollIntoView({ block: 'center' }));
      await T(300);
      await pic(b, 'r1-majlis-typing');
      await T(800);
      const after = await b.evaluate(() => window.__draws);
      assert(after === before, `the thread was drawn again ${after - before}×`);
      assert(!(await a.$(`.typing[data-tk="${tk}"]:not([hidden])`)), 'a sees its own typing');
      // one stream: the whole of «المجلس» shows the same line (round 50)
      await openTalk(b, null);
      await b.waitForSelector(`.typing[data-tk="${tk}"]:not([hidden])`, { timeout: 5000 });
      await openTalk(b, bid, 'gen');
      await b.waitForSelector(`.typing[data-tk="${tk}"]:not([hidden])`, { timeout: 5000 });
      // sent: the line goes
      await a.click(`[data-send][data-key="${keyGen}"] button.btn`);
      await until(b, 'gone after sending', (tk) => { const e = document.querySelector(`.typing[data-tk="${tk}"]`); return !e || e.hidden; }, tk, 8000);
      // typed then emptied
      await a.focus(`#in-${keyGen}`);
      await a.keyboard.type('ا');
      await b.waitForSelector(`.typing[data-tk="${tk}"]:not([hidden])`, { timeout: 8000 });
      await a.keyboard.press('Backspace');
      await until(b, 'gone after emptying', (tk) => { const e = document.querySelector(`.typing[data-tk="${tk}"]`); return !e || e.hidden; }, tk, 8000);
      // typed then left alone for 5 s
      await a.keyboard.type('ب');
      await b.waitForSelector(`.typing[data-tk="${tk}"]:not([hidden])`, { timeout: 8000 });
      await until(b, 'gone after 5 s idle', (tk) => { const e = document.querySelector(`.typing[data-tk="${tk}"]`); return !e || e.hidden; }, tk, 9000);
      return t;
    });

    await step('Typing and «رسايل جديدة ↓» together: stacked, never overlapping; at the bottom the last message stays clear of the line', async () => {
      const tk = '_all|all'; // one typing line for the whole stream
      await openTalk(b, bid, 'gen');
      await b.evaluate((k) => { const m = document.getElementById('msgs-' + k); m.scrollTop = m.scrollHeight; }, keyGen);
      await T(400);
      await a.fill(`#in-${keyGen}`, '');
      await a.focus(`#in-${keyGen}`);
      await a.keyboard.type('لحظة', { delay: 40 });
      await b.waitForSelector(`.typing[data-tk="${tk}"]:not([hidden])`, { timeout: 8000 });
      await T(300);
      const geo = (k) => {
        const m = document.getElementById('msgs-' + k);
        const r = (e) => e && !e.hidden && e.getBoundingClientRect();
        const last = [...m.querySelectorAll('.msg')].pop().querySelector('.bub');
        return { end: m.scrollTop + m.clientHeight >= m.scrollHeight - 2, last: r(last), ty: r(m.parentElement.querySelector('.typing')), pill: r(m.parentElement.querySelector('.new-pill')) };
      };
      const g1 = await b.evaluate(geo, keyGen);
      assert(g1.end && g1.ty && g1.last.bottom <= g1.ty.top, 'the line covers the last message: ' + JSON.stringify(g1));
      await b.evaluate(() => document.querySelector('.thread .th-float').scrollIntoView({ block: 'center' }));
      await T(300);
      await pic(b, 'r1-majlis-typing-end');
      // scrolled up: a sends (the pill), then types again (the line)
      await b.evaluate((k) => (document.getElementById('msgs-' + k).scrollTop = 0), keyGen);
      await T(400);
      await a.click(`[data-send][data-key="${keyGen}"] button.btn`);
      await b.waitForSelector('.thread .new-pill:not([hidden])', { timeout: 8000 });
      await a.focus(`#in-${keyGen}`);
      await a.keyboard.type('وكمان حاجة', { delay: 40 });
      await b.waitForSelector(`.typing[data-tk="${tk}"]:not([hidden])`, { timeout: 8000 });
      await T(300);
      const g2 = await b.evaluate(geo, keyGen);
      assert(g2.pill && g2.ty, 'both not showing: ' + JSON.stringify(g2));
      const apart = g2.pill.bottom <= g2.ty.top || g2.ty.bottom <= g2.pill.top || g2.pill.right <= g2.ty.left || g2.ty.right <= g2.pill.left;
      assert(apart, 'the pill and the line overlap: ' + JSON.stringify(g2));
      await b.evaluate(() => document.querySelector('.thread .th-float').scrollIntoView({ block: 'center' }));
      await T(300);
      await pic(b, 'r1-majlis-typing-pill');
      for (const t of ['dark']) {
        await setTheme(b, t);
        await b.evaluate(() => document.querySelector('.thread .th-float').scrollIntoView({ block: 'center' }));
        await pic(b, `r1-majlis-typing-pill-${t}`);
      }
      await setTheme(b, 'light');
      await a.fill(`#in-${keyGen}`, '');
      await a.keyboard.press('Backspace');
    });

    /* ---------- round 50: one stream with @ tags ---------- */
    let ws, title, S1 = {}, tagged = {};
    const shots = async (p, name, prep) => {
      for (const t of ['light', 'dark']) {
        await setTheme(p, t);
        if (prep) await prep();
        await T(300);
        await pic(p, `${name}-${t}`);
      }
      await setTheme(p, 'light');
      await p.setViewportSize({ width: 1280, height: 800 });
      await T(700);
      if (prep) await prep();
      await T(300);
      await pic(p, `${name}-laptop`);
      await p.setViewportSize({ width: 390, height: 844 });
      await T(500);
    };
    await step('One stream: the circle\'s «عام», a book\'s «عام» and a portion, in time order; old messages (ch only) show their tag', async () => {
      ws = await a.evaluate((id) => window.A.S.books.get(id).wirds.map((w) => ({ id: w.id, n: w.n, from: w.from, to: w.to })), bid);
      title = await a.evaluate((id) => window.A.S.books.get(id).title, bid);
      // the owner has read the first two portions (their messages open); the member has read nothing
      await a.evaluate((id) => window.A.D.saveProg(id, () => ({ last: 8, seen: [[1, 8]] })), bid);
      await until(a, 'reach 8', (id) => window.A.D.reach(id) >= 8, bid);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      // the newest in the circle (written now, one after the other), so all three are in the stream's window
      [S1.circle, S1.portion, S1.book] = await post(b, [
        { b: '_c', text: 'صباح الخير يا حلقة ☀️' },
        { b: bid, ch: ws[0].id, text: 'الورد الأول خلّاني أفكّر كتير.' },
        { b: bid, text: 'الكتاب ده أسلوبه سهل.' },
      ]);
      await until(a, 'the three', (ids) => ids.every((id) => window.A.S.msgs.some((m) => m.id === id)), [S1.circle, S1.portion, S1.book]);
      await openTalk(a, null);
      const r = await a.evaluate(([k, ids]) => {
        const els = [...document.querySelectorAll(`#msgs-${k} .msg`)];
        const at = (id) => els.findIndex((e) => e.dataset.mid === id);
        const tag = (id) => { const e = document.querySelector(`#msgs-${k} .msg[data-mid="${id}"] .mj-tag`); return e ? e.textContent.replace(/\s+/g, ' ').trim() : ''; };
        return { order: ids.map(at), tags: ids.map(tag) };
      }, [K.all, [S1.circle, S1.portion, S1.book]]);
      assert(r.order.every((i) => i >= 0) && r.order[0] < r.order[1] && r.order[1] < r.order[2], 'order: ' + r.order);
      assert(r.tags[0] === '', 'the circle\'s «عام» has a tag: ' + r.tags[0]);
      assert(r.tags[1].includes('الورد ١') && r.tags[1].includes('›'), 'portion tag: ' + r.tags[1]);
      assert(r.tags[2] && !/[‹›]/.test(r.tags[2]), 'book tag: ' + r.tags[2]);
      await a.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), S1.portion);
      await shots(a, 'm-stream', () => a.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), S1.portion));
      return r.tags.join(' | ');
    });

    const send = async (p, key, text) => {
      // the box is drawn again just after the last send (its tag goes back): type once that has settled
      await T(400);
      await p.focus(`#in-${key}`);
      await p.keyboard.type(text);
      await p.click(`[data-send][data-key="${key}"] button.btn:not(.ib)`);
      try {
        await until(p, 'sent: ' + text, (t) => window.A.S.msgs.some((m) => m.text === t), text, 8000);
      } catch (e) {
        const seen = await p.evaluate((k) => ({ box: (document.getElementById('in-' + k) || {}).value, last: window.A.S.msgs.slice(-2).map((m) => [m.text, m.b, m.ch]), toast: [...document.querySelectorAll('.toast')].map((x) => x.textContent) }), key);
        throw new Error(e.message + ' ' + JSON.stringify(seen));
      }
      return msgOf(p, text);
    };
    await step('The @ picker by typing «@»: the books, then the whole book, its portions (the current first, lit) and a page; the typed «@» goes; written b/ch for older apps', async () => {
      await openTalk(a, null);
      await a.focus(`#in-${K.all}`);
      await a.keyboard.type('شوفوا @');
      await a.waitForSelector(`.mj-pk [data-act="mj-pk-b"][data-b="${bid}"]`);
      const books = await a.$$eval('.mj-pk [data-act="mj-pk-b"]', (els) => els.length);
      await a.click(`.mj-pk [data-act="mj-pk-b"][data-b="${bid}"]`);
      await a.waitForSelector('.mj-pk [data-act="mj-pk-pick"][data-w]');
      const rows = await a.$$eval('.mj-pk .mj-pk-r', (els) => els.map((e) => ({ w: e.dataset.w || '', act: e.dataset.act, cur: e.classList.contains('cur'), t: e.textContent.replace(/\s+/g, ' ').trim() })));
      assert(rows[0].act === 'mj-pk-pick' && !rows[0].w && /الكتاب كله/.test(rows[0].t), 'first row: ' + JSON.stringify(rows[0]));
      assert(rows[1].w && rows[1].cur, 'the current portion is not first and lit: ' + JSON.stringify(rows.slice(0, 3)));
      assert(await a.$('.mj-pk [data-mj-page]'), 'no page box');
      await shots(a, 'm-picker', () => a.evaluate(() => document.querySelector('.chat .composer').scrollIntoView({ block: 'end' })));
      if (!(await a.$('.mj-pk [data-act="mj-pk-pick"]'))) {
        // the theme/size changes redrew it: open it on the book again (the typed «@» is still there)
        await atTile(a, K.all);
        await a.click(`.mj-pk [data-act="mj-pk-b"][data-b="${bid}"]`);
      }
      await a.click('.mj-pk [data-act="mj-pk-pick"]:not([data-w])');
      await a.waitForSelector('.mj-draft .mj-dp');
      const box = await a.$eval(`#in-${K.all}`, (e) => e.value);
      assert(!box.includes('@') && box.trim() === 'شوفوا', 'the typed «@» stayed: ' + box);
      await a.fill(`#in-${K.all}`, '');
      const m = await send(a, K.all, 'الكتاب ده حلو');
      assert(m.b === bid && m.ch === 'gen' && JSON.stringify(m.ref) === JSON.stringify({ b: bid }), 'book tag written: ' + JSON.stringify(m));
      tagged.book = m.id;
      await T(300);
      assert(!(await a.$('.mj-draft .mj-dp')), 'the tag stayed after sending');
      return `${books} book(s); rows: ${rows.slice(0, 4).map((x) => x.t).join(' / ')}`;
    });

    await step('The @ tile: a portion (its channel), a page inside the plan (that portion\'s channel), no tag (the circle\'s «عام»)', async () => {
      await openTalk(a, null);
      await atTile(a, K.all);
      await a.click(`.mj-pk [data-act="mj-pk-b"][data-b="${bid}"]`);
      await a.click(`.mj-pk [data-act="mj-pk-pick"][data-w="${ws[1].id}"]`);
      await a.waitForSelector('.mj-draft .mj-dp');
      assert(/الورد ٢/.test(await a.textContent('.mj-draft')), 'draft: ' + (await a.textContent('.mj-draft')));
      let m = await send(a, K.all, 'الورد التاني فيه فكرة جميلة');
      assert(m.b === bid && m.ch === ws[1].id && m.ref.b === bid && m.ref.w === ws[1].id && !m.ref.p, 'portion tag written: ' + JSON.stringify(m));
      tagged.portion = m.id;
      await atTile(a, K.all);
      await a.click(`.mj-pk [data-act="mj-pk-b"][data-b="${bid}"]`);
      await a.fill('.mj-pk [data-mj-page]', '10');
      await a.click('.mj-pk [data-act="mj-pk-page"]');
      await a.waitForSelector('.mj-draft .mj-dp');
      assert(/ص ١٠/.test(await a.textContent('.mj-draft')), 'draft: ' + (await a.textContent('.mj-draft')));
      m = await send(a, K.all, 'شوفوا الصفحة دي');
      const w10 = ws.find((w) => 10 >= w.from && 10 <= w.to);
      assert(m.b === bid && m.ch === w10.id && m.ref.p === 10 && !m.ref.w, 'page tag written: ' + JSON.stringify(m));
      tagged.page = m.id;
      m = await send(a, K.all, 'رسالة من غير ربط');
      assert(m.b === '_c' && m.ch === 'gen' && !m.ref, 'no tag written: ' + JSON.stringify(m));
      // one tag only: picking another replaces it
      await atTile(a, K.all);
      await a.click(`.mj-pk [data-act="mj-pk-b"][data-b="${bid}"]`);
      await a.click(`.mj-pk [data-act="mj-pk-pick"][data-w="${ws[1].id}"]`);
      await atTile(a, K.all);
      await a.click('.mj-pk [data-act="mj-pk-pick"]:not([data-w])');
      assert((await a.$$('.mj-draft .mj-dp')).length === 1 && !/[‹›]/.test(await a.textContent('.mj-draft')), 'two tags or the old one kept');
      await a.click('.mj-draft [data-act="mj-untag"]');
      assert(!(await a.$('.mj-draft .mj-dp')), 'the ✕ did not take it off');
      return `portion → ${ws[1].id}, page 10 → ${w10.id}`;
    });

    await step('Sides (circle-o-1): my messages on the right with no face or name, everyone else\'s on the left with their face on the outer edge and their name, in مصري, فصحى and English', async () => {
      await openTalk(a, null);
      // my untagged message from the step before (no new message: the steps after count the stream)
      const mine = await msgOf(a, 'رسالة من غير ربط');
      assert(mine && mine.b === '_c', 'my message: ' + JSON.stringify(mine));
      const out = [];
      try {
        for (const lang of ['eg', 'ar', 'en']) {
          await a.evaluate((l) => window.A.L.set(l), lang);
          await openTalk(a, null);
          await a.evaluate(([k, id]) => document.querySelector(`#msgs-${k} .msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), [K.all, mine.id]);
          const r = await a.evaluate(([k, id, other]) => {
            const box = document.getElementById('msgs-' + k).getBoundingClientRect();
            const me = document.querySelector(`#msgs-${k} .msg[data-mid="${id}"]`), ot = document.querySelector(`#msgs-${k} .msg[data-mid="${other}"]`);
            const mb = me.querySelector('.bub').getBoundingClientRect(), ob = ot.querySelector('.bub').getBoundingClientRect();
            const av = ot.querySelector(':scope > .av');
            const ab = av ? av.getBoundingClientRect() : null;
            const cs = getComputedStyle(me.querySelector('.bub')), co = getComputedStyle(ot.querySelector('.bub'));
            return {
              meFace: !!me.querySelector(':scope > .av'), meName: !!me.querySelector('header b[data-act="member"]'), otName: !!ot.querySelector('header b[data-act="member"]'),
              meR: Math.round(box.right - mb.right), meL: Math.round(mb.left - box.left), otL: ab ? Math.round(ab.left - box.left) : -1, otR: Math.round(box.right - ob.right),
              faceOut: !!ab && ab.right <= ob.left + 1,
              corners: [cs.borderTopRightRadius, cs.borderTopLeftRadius, co.borderTopLeftRadius, co.borderTopRightRadius],
            };
          }, [K.all, mine.id, S1.circle]);
          out.push(`${lang}: ${JSON.stringify(r)}`);
          assert(!r.meFace && !r.meName && r.otName, `${lang}: faces/names: ` + JSON.stringify(r));
          assert(r.meR <= 24 && r.meL > r.meR, `${lang}: my message is not on the right: ` + JSON.stringify(r));
          assert(r.otL >= 0 && r.otL <= 24 && r.faceOut && r.otR > r.otL, `${lang}: the other message is not on the left (face outside): ` + JSON.stringify(r));
          assert(r.corners[0] === '4px' && r.corners[1] !== '4px' && r.corners[2] === '4px' && r.corners[3] !== '4px', `${lang}: the sharp corners: ` + JSON.stringify(r.corners));
          if (lang === 'eg') await shots(a, 'm-sides', () => a.evaluate(([k, id]) => document.querySelector(`#msgs-${k} .msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), [K.all, mine.id]));
        }
      } finally {
        await a.evaluate(() => window.A.L.set('eg'));
      }
      return out.join(' | ');
    });

    await step('A tag\'s pill opens what it points to: a page → the reader there; a portion → its sheet; a book → the book page', async () => {
      await openTalk(a, null);
      await a.click(`.msg[data-mid="${tagged.page}"] .mj-tag`);
      await until(a, 'the reader at p. 10', () => window.A.R.isOpen() && window.A.R.current().page === 10, null, 20000);
      await a.evaluate(() => window.A.R.close());
      await T(500);
      await openTalk(a, null);
      await a.click(`.msg[data-mid="${tagged.portion}"] .mj-tag`);
      await a.waitForSelector('.wsheet');
      const sheet = await a.evaluate(() => (document.querySelector('.wsheet').closest('.sheet-wrap') || document.body).textContent.replace(/\s+/g, ' '));
      assert(/الورد ٢/.test(sheet), 'the wrong portion\'s sheet: ' + sheet);
      await closeAll(a);
      await openTalk(a, null);
      // majlis-r3-3: a run of messages with the same tag shows its pill once, on the first: the book's message follows
      // another one tagged with the book, so its own pill is hidden and the run's first one carries it
      const bookPill = await a.evaluate(([k, id, b]) => {
        const ms = [...document.querySelectorAll(`#msgs-${k} .msg`)];
        const ref = (e) => JSON.stringify(window.A.V.mjRef(window.A.S.msgs.find((m) => m.id === e.dataset.mid)));
        for (let i = ms.findIndex((e) => e.dataset.mid === id); i >= 0 && ref(ms[i]) === JSON.stringify({ b }); i--) if (ms[i].querySelector('.mj-tag')) return ms[i].dataset.mid;
        return '';
      }, [K.all, tagged.book, bid]);
      assert(bookPill, 'no book pill on the book\'s run');
      await a.click(`.msg[data-mid="${bookPill}"] .mj-tag`);
      await until(a, 'the book page', (id) => window.A.V.state.route === 'book-' + id, bid);
      return 'page → reader, portion → sheet, book → page';
    });

    await step('The filter: the book page\'s «💬 المجلس N» (its unread), ✕; the portion sheet\'s «مجلس الورد»; the reader\'s «مجلس الكتاب» (the page tagged); the circle\'s badge is one total', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      const n0 = await a.evaluate(() => window.A.V.mjUnread());
      await post(b, [{ b: '_c', text: 'مين جاي القعدة؟' }, { b: bid, text: 'فيه حد وصل للآخر؟' }]);
      await until(a, 'two more unread', (n) => window.A.V.mjUnread() === n + 2, n0);
      // the tab bar is drawn again a moment after the data changes
      await until(a, 'the circle tab\'s badge', () => ((document.querySelector('[data-go="circle"] .nv-b') || {}).textContent || '') === window.A.L.num(Math.min(99, window.A.V.mjUnread())), null, 5000).catch(() => {});
      const badges = await a.evaluate(() => ({ nav: (document.querySelector('[data-go="circle"] .nv-b') || {}).textContent || '', want: window.A.L.num(Math.min(99, window.A.V.mjUnread())), book: window.A.V.mjUnread({ b: [...window.A.S.books.keys()][0] }) }));
      assert(badges.nav === badges.want, 'the circle tab\'s badge: ' + JSON.stringify(badges));
      await a.evaluate((id) => window.A.V.go('book-' + id), bid);
      await a.waitForSelector('.bp-mj');
      const n = await a.$eval('.bp-mj .nv-b', (e) => e.textContent).catch(() => '');
      assert(n && n === (await a.evaluate((k) => window.A.L.num(k), badges.book)), `the button's count «${n}», want ${badges.book}`);
      await shots(a, 'm-book-button', () => a.evaluate(() => document.querySelector('.bp-bar').scrollIntoView({ block: 'center' })));
      await a.click('.bp-mj');
      await a.waitForSelector('.seg-chat .mj-filter');
      const f = await a.evaluate(([k, id]) => {
        const { S, V } = window.A;
        const els = [...document.querySelectorAll(`#msgs-${k} .msg`)];
        return { pill: document.querySelector('.mj-fp').textContent.replace(/\s+/g, ' ').trim(), n: els.length, others: els.filter((e) => { const m = S.msgs.find((x) => x.id === e.dataset.mid); const r = V.mjRef(m); return !r || r.b !== id; }).length, draft: (document.querySelector('.mj-draft') || {}).textContent || '', box: document.querySelector(`[data-send][data-key="${k}"]`).dataset.b };
      }, [K.b(bid), bid]);
      assert(f.n > 3 && f.others === 0, 'the filter shows others: ' + JSON.stringify(f));
      assert(f.pill.includes(title.slice(0, 8)) && !/[‹›]/.test(f.pill), 'pill: ' + f.pill);
      // the box is tagged with the book; its pill is hidden, the filter's pill above says it (climb 52)
      assert(!f.draft.trim() && f.box === bid, 'the box is not tagged with the book (or repeats the filter\'s pill): ' + JSON.stringify(f));
      await shots(a, 'm-filter', () => a.evaluate(() => window.scrollTo(0, 0)));
      // read under the filter: the book's count goes, the circle's own message stays unread
      await until(a, 'the book read', (id) => window.A.V.mjUnread({ b: id }) === 0, bid, 8000);
      assert((await a.evaluate(() => window.A.V.mjUnread())) >= 1, 'the circle\'s message was read under the book\'s filter');
      await a.click('[data-act="mj-unfilter"]');
      await a.waitForSelector(`.seg-chat [data-send][data-key="${K.all}"]`);
      assert(!(await a.$('.mj-filter')), '✕ left the filter');
      assert(await a.$(`#msgs-${K.all} .msg[data-mid="${S1.circle}"]`), '✕ did not show the circle\'s own message: ' + JSON.stringify(await a.evaluate((k) => [...document.querySelectorAll(`#msgs-${k} .msg`)].slice(-6).map((e) => e.textContent.replace(/\s+/g, ' ').slice(0, 40)), K.all)));
      // the portion sheet
      await a.evaluate(([id, w]) => window.A.V.actions.wird({ dataset: { b: id, w } }), [bid, ws[1].id]);
      await a.click('.wsheet [data-act="majlis"]');
      await a.waitForSelector(`.seg-chat [data-send][data-key="${K.w(bid, ws[1].id)}"]`);
      const fp = await a.evaluate(([k, wid]) => {
        const { S, V } = window.A;
        const ids = [...document.querySelectorAll(`#msgs-${k} .msg`)].map((e) => e.dataset.mid);
        const box = document.querySelector(`[data-send][data-key="${k}"]`);
        return { pill: document.querySelector('.mj-fp').textContent.replace(/\s+/g, ' ').trim(), ids, draft: document.querySelector('.mj-draft').textContent, ch: box.dataset.ch, takes: !!document.querySelector('.circle-body > .takes') };
      }, [K.w(bid, ws[1].id), ws[1].id]);
      assert(/الورد ٢/.test(fp.pill) && !fp.draft.trim() && fp.ch === ws[1].id && fp.takes, 'portion filter: ' + JSON.stringify(fp));
      assert(fp.ids.includes(tagged.portion) && !fp.ids.includes(tagged.book) && !fp.ids.includes(tagged.page), 'portion filter list: ' + JSON.stringify(fp.ids));
      // the reader's ⋯ «مجلس الكتاب»: the book, the box tagged with the page on screen
      await a.evaluate((id) => window.A.R.open(id, { page: 6 }), bid);
      await a.waitForSelector('.rd [data-act="more"]', { timeout: 20000 });
      await until(a, 'on p. 6', () => window.A.R.current().page === 6, null, 15000);
      await T(800);
      await a.click('.rd [data-act="more"]').catch(async () => {
        await a.mouse.click(195, 420);
        await T(400);
        await a.click('.rd [data-act="more"]');
      });
      await a.click('.menu-sheet .mi:has-text("مجلس الكتاب")');
      await a.waitForSelector(`.seg-chat [data-send][data-key="${K.b(bid)}"] .mj-draft .mj-dp`);
      const fr = await a.evaluate(() => ({ open: window.A.R.isOpen(), opts: window.A.V.state.opts, draft: document.querySelector('.mj-draft').textContent.replace(/\s+/g, ' ') }));
      assert(!fr.open && fr.opts.mb === bid && !fr.opts.mw && /ص ٦/.test(fr.draft), 'from the reader: ' + JSON.stringify(fr));
      return `pill «${f.pill}», portion «${fp.pill}», reader «${fr.draft.trim()}»`;
    });

    await step('«من غير حرق»: a member behind sees messages tagged past their reach as locked bubbles (no words, no pictures); a book tag never locks; off → open', async () => {
      await until(b, 'the tagged ones', (ids) => ids.every((id) => window.A.S.msgs.some((m) => m.id === id)), [tagged.page, tagged.portion, tagged.book]);
      const reach = await b.evaluate((id) => window.A.D.reach(id), bid);
      assert(reach < 5, 'B is not behind: ' + reach);
      await openTalk(b, null);
      const r = await b.evaluate(([k, ids]) => ids.map((id) => { const e = document.querySelector(`#msgs-${k} .msg[data-mid="${id}"]`); return e ? { lock: e.classList.contains('locked'), words: (e.querySelector('.mj-lock') || {}).textContent || '', p: !!e.querySelector('.bub > p[dir]') } : null; }), [K.all, [tagged.page, tagged.portion, tagged.book]]);
      assert(r[0] && r[0].lock && /ص ١٠/.test(r[0].words) && !r[0].p, 'page 10: ' + JSON.stringify(r[0]));
      assert(r[1] && r[1].lock && !r[1].p, 'portion 2: ' + JSON.stringify(r[1]));
      assert(r[2] && !r[2].lock && r[2].p, 'a book tag locked: ' + JSON.stringify(r[2]));
      // the sender sees their own
      await openTalk(a, null);
      assert(!(await a.$(`.msg.locked[data-mid="${tagged.page}"]`)), 'locked for its sender');
      await shots(b, 'm-locked', () => b.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), tagged.page));
      await b.evaluate(() => (window.A.U.store.set('noSpoil', false), window.A.V.render()));
      await T(300);
      assert(!(await b.$(`.msg.locked[data-mid="${tagged.page}"]`)), 'still locked with «من غير حرق» off');
      await b.evaluate(() => (window.A.U.store.set('noSpoil', true), window.A.V.render()));
      return r.map((x) => (x.lock ? 'locked' : 'open')).join(', ');
    });

    await step('A quote of a message the filter leaves out: the whole stream, at that message, lit', async () => {
      const [rid] = await post(b, [{ b: bid, text: 'زي ما قلت الصبح 👆', re: S1.circle }]);
      await until(a, 'the reply', (id) => window.A.S.msgs.some((m) => m.id === id), rid);
      await openTalk(a, bid);
      await a.click(`#msgs-${K.b(bid)} .msg[data-mid="${rid}"] .re`);
      await until(a, 'the whole stream, lit', ([k, id]) => !window.A.V.state.opts.mb && !!document.querySelector(`#msgs-${k} .msg.flash-m[data-mid="${id}"]`), [K.all, S1.circle]);
      const inView = await a.evaluate(([k, id]) => {
        const box = document.getElementById('msgs-' + k), r = box.querySelector(`.msg[data-mid="${id}"]`).getBoundingClientRect(), bx = box.getBoundingClientRect();
        return r.top >= bx.top - 2 && r.bottom <= bx.bottom + 2;
      }, [K.all, S1.circle]);
      assert(inView, 'not in view');
    });

    await step('«الجديد ليك»: a reply to my message in a book says «… على رسالتك في مجلس «…»»; a tap opens «المجلس» at it, lit', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      await a.evaluate(() => window.A.V.openInbox());
      await a.waitForSelector('.sheet');
      await T(500);
      const txt = await a.evaluate(() => document.querySelector('.sheet').textContent.replace(/\s+/g, ' '));
      assert(/على رسالتك في مجلس/.test(txt), 'inbox: ' + txt.slice(0, 300));
      const want = await a.evaluate((old) => (window.A.S.msgs.filter((m) => m.re === old && m.by !== window.A.S.me).slice(-1)[0] || {}).id, old);
      await a.click('.inbox li button:has-text("على رسالتك في مجلس")');
      await until(a, '«المجلس» at the reply, lit', ([k, id]) => window.A.V.state.route === 'circle' && window.A.V.state.opts.seg === 'chat' && !!document.querySelector(`#msgs-${k} .msg.flash-m[data-mid="${id}"]`), [K.all, want]);
    });

    /* ---------- release 50 fixes (group A) ---------- */
    const startReply = async (p, k, mid) => {
      await p.evaluate((id) => window.A.V.actions['msg-menu']({ dataset: { mid: id } }), mid);
      await p.click('.menu-sheet .mi:has-text("رد")');
      await p.waitForSelector(`[data-send][data-key="${k}"] .replying`);
      await T(300);
      return p.evaluate((k) => (document.querySelector(`[data-send][data-key="${k}"] .mj-draft`) || {}).textContent || '', k);
    };
    await step('A reply starts with the replied message\'s tag (not the filter\'s or the reader\'s page); an untagged one: no tag; still changeable', async () => {
      // the reader's «مجلس الكتاب» tags the box with p. 6; a reply to the portion-2 message takes «الورد ٢»
      await closeAll(a);
      await a.evaluate((id) => window.A.V.openMajlis(id, { p: 6 }), bid);
      await a.waitForSelector(`.seg-chat [data-send][data-key="${K.b(bid)}"] .mj-draft .mj-dp`);
      const d0 = await a.textContent('.mj-draft');
      assert(/ص ٦/.test(d0), 'not tagged with the page: ' + d0);
      const d1 = await startReply(a, K.b(bid), tagged.portion);
      assert(/الورد ٢/.test(d1) && !/ص ٦/.test(d1), 'a reply to portion 2: ' + d1);
      // to a book-only message: the book (here the book's filter: the box's pill is hidden, its tag the filter's; climb 52)
      const d2 = await startReply(a, K.b(bid), tagged.book);
      const box2 = await a.evaluate((k) => { const f = document.querySelector(`[data-send][data-key="${k}"]`); return [f.dataset.b, f.dataset.ch]; }, K.b(bid));
      assert(!d2.trim() && box2[0] === bid && box2[1] === 'gen', 'a reply to a book message: ' + JSON.stringify([d2, box2]));
      // the whole stream, a page picked, then a reply to the circle's own message: no tag
      await openTalk(a, null);
      await atTile(a, K.all);
      await a.click(`.mj-pk [data-act="mj-pk-b"][data-b="${bid}"]`);
      await a.click('.mj-pk [data-act="mj-pk-pick"]:not([data-w])');
      await a.waitForSelector('.mj-draft .mj-dp');
      const d3 = await startReply(a, K.all, S1.circle);
      assert(!d3.trim(), 'a reply to an untagged message kept a tag: ' + d3);
      // and a reply's tag can still be picked
      await startReply(a, K.all, tagged.portion);
      await a.click('.mj-draft [data-act="mj-untag"]');
      assert(!(await a.$('.mj-draft .mj-dp')), '✕ did not take the reply\'s tag off');
      await a.click(`[data-send][data-key="${K.all}"] .replying [data-act="cancel-reply"]`);
      return `${d1.trim()} / ${d2.trim()} / none`;
    });

    await step('«من غير حرق»: an untagged reply to a message locked for me is locked too (its quote too); a reply to an open one stays open', async () => {
      const [rid, oid] = await post(a, [{ b: '_c', text: 'مش مصدق اللي حصل في الصفحة دي!', re: tagged.page }, { b: '_c', text: 'فعلًا أسلوبه سهل', re: tagged.book }]);
      await until(b, 'the replies', (ids) => ids.every((id) => window.A.S.msgs.some((m) => m.id === id)), [rid, oid]);
      await openTalk(b, null);
      const r = await b.evaluate(([k, rid, oid]) => {
        const at = (id) => document.querySelector(`#msgs-${k} .msg[data-mid="${id}"]`);
        return { r: at(rid) && at(rid).classList.contains('locked'), rWords: !!(at(rid) && at(rid).querySelector('.bub > p[dir]')), o: at(oid) && at(oid).classList.contains('locked') };
      }, [K.all, rid, oid]);
      assert(r.r && !r.rWords, 'the reply to a locked message shows: ' + JSON.stringify(r));
      assert(r.o === false, 'a reply to an open message locked: ' + JSON.stringify(r));
      assert(!(await a.evaluate((id) => window.A.V.mjLock(window.A.S.msgs.find((m) => m.id === id)), rid)), 'locked for its sender');
      return 'reply locked, other open';
    });

    await step('Sending under a filter: with the tag taken off, the message goes to the circle, a toast says the filter hides it («اعرض الكل»), the box goes back to the book', async () => {
      await openTalk(a, bid);
      await untag(a, K.b(bid));
      await until(a, 'untagged', (k) => document.querySelector(`[data-send][data-key="${k}"]`).dataset.b === '_c', K.b(bid));
      await a.evaluate(() => document.querySelectorAll('#toasts .toast').forEach((t) => t.remove()));
      const m = await send(a, K.b(bid), 'رسالة للحلقة من جوه الفلتر');
      assert(m.b === '_c' && !m.ref, 'not untagged: ' + JSON.stringify(m));
      await until(a, 'the box back on the book', ([k, b]) => document.querySelector(`[data-send][data-key="${k}"]`).dataset.b === b, [K.b(bid), bid]);
      await until(a, 'the filter toast', () => [...document.querySelectorAll('#toasts .toast')].some((t) => /مش ظاهرة هنا عشان الفلتر/.test(t.textContent) && t.querySelector('[data-act="mj-unfilter"]')));
      // a tagged one under the same filter: no toast
      await a.evaluate(() => document.querySelectorAll('#toasts .toast').forEach((t) => t.remove()));
      await send(a, K.b(bid), 'وده عن الكتاب');
      await T(600);
      assert(!(await a.evaluate(() => [...document.querySelectorAll('#toasts .toast')].some((t) => /الفلتر/.test(t.textContent)))), 'a toast for a message the filter shows');
    });

    await step('The plan calendar\'s dot follows «المجلس»: lit for an unread message in a portion, gone once read there', async () => {
      // B away from «المجلس» (a thread open at its bottom reads what comes at once)
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('books'));
      await post(a, [{ b: bid, ch: ws[0].id, text: 'سؤال عن الورد الأول' }]);
      await until(b, 'it came', () => window.A.S.msgs.some((m) => m.text === 'سؤال عن الورد الأول'));
      await closeAll(b);
      await b.evaluate(() => window.A.U.store.set('planView', 'cal'));
      await b.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bid);
      await b.waitForSelector('.wcal');
      const lit = await b.evaluate((w) => !!document.querySelector(`.wc-c[data-w="${w}"] .wc-dot`), ws[0].id);
      assert(lit, 'no dot for the unread message');
      await openTalk(b, bid, ws[0].id);
      await until(b, 'read', ([id, w]) => window.A.V.mjUnread({ b: id, w }) === 0, [bid, ws[0].id]);
      await closeAll(b);
      await b.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bid);
      await b.waitForSelector('.wcal');
      const still = await b.evaluate((w) => !!document.querySelector(`.wc-c[data-w="${w}"] .wc-dot`), ws[0].id);
      assert(!still, 'the dot stayed after reading');
    });

    await step('The phone\'s cursor (IN.seenMsgs) moves when nothing in the stream is unread, also after reading under a book\'s filter', async () => {
      await openTalk(a, null);
      await until(a, 'all read', () => window.A.V.mjUnread() === 0);
      await a.evaluate(() => {
        window.__sm = '';
        window.A.Remind.inbox.seenMsgs = (at) => (window.__sm = at);
      });
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      const [mid] = await post(b, [{ b: bid, text: 'رسالة عن الكتاب للمؤشر' }]);
      await until(a, 'it came', (id) => window.A.S.msgs.some((m) => m.id === id), mid);
      await openTalk(a, bid);
      await until(a, 'the cursor at it', (id) => window.__sm && window.__sm === window.A.S.msgs.find((m) => m.id === id).at, mid);
    });

    await step('Upgrading never marks unread messages read: a channel opened before «المجلس» starts from its old cursor until read here', async () => {
      const before = await b.evaluate(() => new Date(Date.now() - 60e3).toISOString());
      const [mid] = await post(a, [{ b: bid, text: 'جت وإنت لسه على النسخة القديمة' }]);
      await until(b, 'it came', (id) => window.A.S.msgs.some((m) => m.id === id), mid);
      // as an older app left it: no «المجلس» map, the book's «عام» seen a minute ago
      await b.evaluate(([c, id, t]) => {
        localStorage.removeItem('qs:mjSeen:' + c);
        localStorage.setItem('qs:seen:' + id + ':gen', JSON.stringify(t));
      }, [cid, bid, before]);
      await b.reload();
      await b.waitForSelector('.shell #screen', { timeout: 20000 });
      await until(b, 'loaded', (id) => window.A.S.loaded.msgs && window.A.S.msgs.some((m) => m.id === id), mid, 20000);
      await b.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await b.addStyleTag({ content: '#toasts { display: none !important; }' });
      await b.evaluate(() => window.A.V.go('books'));
      const r = await b.evaluate((id) => {
        const { V, S } = window.A;
        const m = S.msgs.find((x) => x.id === id);
        return { un: V.isUnread('_all', 'all', m), n: V.mjUnread({ b: m.b }) };
      }, mid);
      assert(r.un && r.n >= 1, 'marked read on upgrade: ' + JSON.stringify(r));
      await openTalk(b, bid);
      // read to its end (it may open at the «جديد» line)
      await b.evaluate((k) => { const m = document.getElementById('msgs-' + k); m.scrollTop = m.scrollHeight; m.dispatchEvent(new Event('scroll')); }, K.b(bid));
      await until(b, 'read under the filter', (id) => window.A.V.mjUnread({ b: id }) === 0, bid, 8000).catch(async (e) => {
        const why = await b.evaluate((id) => { const { V, S } = window.A; return { seen: window.A.U.store.get('mjSeen:' + window.A.P.circle().id, null), un: V.mjList('b:' + id).filter((m) => V.isUnread('_all', 'b:' + id, m)).map((m) => [m.text, m.at, m.b, m.ch]), loaded: S.loaded.msgs, fresh: window.A.D.fresh && window.A.D.fresh() }; }, bid);
        throw new Error(e.message + ' ' + JSON.stringify(why));
      });
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('books'));
      assert((await b.evaluate((id) => window.A.V.mjUnread({ b: id }), bid)) === 0, 'unread again');
      return JSON.stringify(r);
    });

    /* notes64 A1: a reply to a very long message (and to one long unbroken word) at 360px: the reply bar keeps to the
       box's width, the page never slides sideways, the ✕ stays on the screen */
    await step('notes64 A1: replying to a long message at 360px: no sideways scroll, the ✕ inside the screen', async () => {
      await a.setViewportSize({ width: 360, height: 740 });
      await openTalk(a, bid, 'gen');
      const long = 'رسالة طويلة جدا '.repeat(30);
      const word = 'ا'.repeat(400) + 'abcdefghij'.repeat(20);
      const ids = await post(b, [{ b: bid, text: long }, { b: bid, text: word }]);
      await until(a, 'both came', (ids) => ids.every((id) => window.A.S.msgs.some((m) => m.id === id)), ids);
      const out = [];
      for (const mid of ids) {
        await a.evaluate(([k, mid]) => { window.A.V.replyTo = { key: k, mid }; window.A.V.render(); }, [keyGen, mid]);
        await a.waitForSelector(`[data-send][data-key="${keyGen}"] .replying`);
        await a.focus(`#in-${keyGen}`);
        await T(300);
        const r = await a.evaluate((k) => {
          const f = document.querySelector(`[data-send][data-key="${k}"]`);
          const x = f.querySelector('.replying [data-act="cancel-reply"]').getBoundingClientRect();
          const bar = f.querySelector('.replying').getBoundingClientRect();
          return { sw: document.documentElement.scrollWidth, bw: document.body.scrollWidth, vw: innerWidth, xl: x.left, xr: x.right, bar: bar.width, form: f.getBoundingClientRect().width, sx: scrollX };
        }, keyGen);
        out.push(r);
        assert(r.sw === r.vw && r.bw <= r.vw, 'the page is wider than the screen: ' + JSON.stringify(r));
        assert(r.xl >= 0 && r.xr <= r.vw, 'the ✕ is off the screen: ' + JSON.stringify(r));
        assert(r.bar <= r.form + 0.5, 'the bar is wider than the box: ' + JSON.stringify(r));
      }
      // a sent reply's quote stays inside its bubble too
      await a.fill(`#in-${keyGen}`, 'رد');
      await a.click(`[data-send][data-key="${keyGen}"] button.btn.icon-only`);
      await until(a, 'the reply drawn', (k) => [...document.querySelectorAll(`#msgs-${k} .bub > .re`)].length > 0, keyGen);
      await T(300);
      const sw = await a.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
      assert(sw[0] === sw[1], 'a sent quote widened the page: ' + sw);
      await pic(a, 'n64-reply-360');
      return JSON.stringify(out[0]);
    });

    /* notes64 A2: the box grows with its lines (border-box, so the first line shows whole), keeps its height through a
       redraw (a message from someone else), scrolls inside at its cap and goes back to one line once sent */
    await step('notes64 A2: the message box grows, keeps its height on a redraw, scrolls at its cap, resets when sent', async () => {
      await openTalk(a, bid, 'gen');
      const sel = `#in-${keyGen}`;
      const m = (k) => a.evaluate((k) => {
        const t = document.getElementById('in-' + k);
        const box = document.getElementById('msgs-' + k);
        return { h: t.offsetHeight, sh: t.scrollHeight, ch: t.clientHeight, st: t.scrollTop, oy: getComputedStyle(t).overflowY, style: t.style.height, min: parseFloat(getComputedStyle(t).minHeight), end: box.scrollTop + box.clientHeight >= box.scrollHeight - 30 };
      }, k);
      await a.evaluate((k) => { const b = document.getElementById('msgs-' + k); b.scrollTop = b.scrollHeight; }, keyGen);
      const one = await m(keyGen);
      await a.focus(sel);
      await a.keyboard.type('سطر واحد\nسطر اتنين\nسطر تلاتة', { delay: 10 });
      const three = await m(keyGen);
      assert(three.h > one.h + 20, 'did not grow: ' + JSON.stringify([one, three]));
      assert(three.sh <= three.ch && three.st === 0, 'the first line is cut: ' + JSON.stringify(three));
      assert(three.end, 'the list left its end while the box grew');
      // a redraw (a message from someone else) keeps the height
      const [mid] = await post(b, [{ b: bid, text: 'رسالة وإنت بتكتب' }]);
      await until(a, 'drawn', (id) => !!document.querySelector(`.msg[data-mid="${id}"]`), mid);
      await a.evaluate(() => window.A.V.render());
      await T(300);
      const after = await m(keyGen);
      assert(after.h === three.h && after.style === three.style, 'the redraw dropped the height: ' + JSON.stringify([three, after]));
      // more lines: the cap (≤160px, ~30% of the screen), scrolling inside only there
      await a.keyboard.type('\nأربعة\nخمسة\nستة\nسبعة\nتمانية\nتسعة\nعشرة', { delay: 10 });
      const cap = await m(keyGen);
      const want = Math.max(cap.min, Math.min(160, Math.round(740 * 0.3)));
      assert(Math.abs(cap.h - want) <= 1 && cap.oy === 'auto' && cap.sh > cap.ch, 'not held at its cap: ' + JSON.stringify(cap) + ' want ' + want);
      // sent: one line again
      await a.click(`[data-send][data-key="${keyGen}"] button.btn.icon-only`);
      await until(a, 'emptied', (s) => document.querySelector(s).value === '', sel);
      await T(300);
      const sent = await m(keyGen);
      assert(sent.h === one.h && !sent.style, 'not reset after sending: ' + JSON.stringify([one, sent]));
      await a.setViewportSize({ width: 390, height: 844 });
      return `1 line ${one.h}px, 3 lines ${three.h}px, cap ${cap.h}px`;
    });

    await step('No console errors', async () => {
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
