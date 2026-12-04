#!/usr/bin/env node
/*
 * R1 (round 49): a book's discussion is «المجلس»; the optional «أوضة الصوت» (an https:// link the owner/admins set
 * in the circle details, meta/circle.voice; nothing anywhere when unset); the chat touches in V.thread: day lines,
 * the «جديد» line held while the thread stays open, the «رسايل جديدة ↓» pill, a tap on a quote jumps to it (older
 * ones drawn first), and «كتابة من …» drawn in place from presence (no redraw).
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
const openTalk = async (p, bid, ch) => {
  await closeAll(p);
  await p.evaluate(([b, ch]) => window.A.V.go('book-' + b, { tab: 'talk', ch }), [bid, ch || 'gen']);
  await p.waitForSelector('.talk-chips');
  await T(400);
};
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
      keyGen = (bid + '-gen').replace(/[^a-z0-9_-]/gi, '');
      await closeAll(a);
      await closeAll(b);
    });

    await step('The book\'s discussion is «المجلس»: the tab, the portion sheet, the reader ⋯; the circle chat keeps «النقاش»', async () => {
      await openTalk(a, bid);
      const tabs = await a.$$eval('.bookpage [role="tab"]', (els) => els.map((e) => e.textContent.trim()));
      assert(tabs.some((t) => /^المجلس/.test(t)), 'tabs: ' + tabs.join(' | '));
      assert(!tabs.some((t) => /النقاش/.test(t)), 'old name on a tab: ' + tabs.join(' | '));
      // the portion sheet
      await a.evaluate((id) => window.A.V.actions.wird({ dataset: { b: id, w: window.A.S.books.get(id).wirds[0].id } }), bid);
      await a.waitForSelector('.wsheet [data-tab="talk"]');
      const sheetBtn = (await a.textContent('.wsheet [data-tab="talk"]')).replace(/\s+/g, ' ').trim();
      await closeAll(a);
      assert(/مجلس الورد/.test(sheetBtn) && !/نقاش/.test(sheetBtn), 'portion sheet: ' + sheetBtn);
      // the circle's own chat keeps its name
      await a.evaluate(() => window.A.V.go('circle'));
      await a.waitForSelector('.segs');
      const segs = await a.$$eval('.segs button', (els) => els.map((e) => e.textContent.trim()));
      assert(segs.some((t) => /النقاش/.test(t)), 'circle chat renamed: ' + segs.join(' | '));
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
      return `tab «${tabs.find((t) => /المجلس/.test(t))}», sheet «${sheetBtn}»`;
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
        assert(await p.$eval('.tabpane', (e) => e.firstElementChild.classList.contains('talk-chips')), '«المجلس» does not start with its chips');
      }
      assert(!(await b.$('[data-act="edit-circle"]')), 'the member can open the circle details');
      assert(!(await settings(env, cid)).voice, 'voice in settings');
    });

    await step('Only https:// is taken: http://, javascript:, ftp:, spaces, a host with no dot are refused (sheet stays)', async () => {
      await openEdit(a);
      const help = await a.textContent('#ec-v-h');
      assert(/اعملوا سيرفر ديسكورد \(أو أي لينك\) وحطّوا لينك أوضة الصوت هنا/.test(help), 'help line: ' + help);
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
      await b.evaluate(() => window.A.V.go('circle'));
      await b.waitForSelector('.circle > .voice-row');
      const row = await b.$eval('.voice-row', (e) => ({ href: e.getAttribute('href'), target: e.target, rel: e.rel, t: e.textContent.replace(/\s+/g, ' ').trim() }));
      assert(row.href === 'https://discord.gg/naqra-voice' && row.target === '_blank' && /noopener/.test(row.rel), 'row: ' + JSON.stringify(row));
      assert(/🎧/.test(row.t) && /أوضة الصوت/.test(row.t) && /ادخل/.test(row.t) && /قعدة الخميس/.test(row.t), 'row words: ' + row.t);
      // the edged row: a border, the lip, 44px+
      const look = await b.$eval('.voice-row', (e) => {
        const s = getComputedStyle(e);
        return { bw: s.borderTopWidth, sh: s.boxShadow !== 'none', h: e.getBoundingClientRect().height };
      });
      assert(look.bw === '1px' && look.sh && look.h >= 44, 'look: ' + JSON.stringify(look));
      await openTalk(b, bid);
      assert(await b.$eval('.tabpane', (e) => e.firstElementChild.classList.contains('voice-row')), '«المجلس» does not start with the row');
      // a portion's «المجلس» too
      const w1 = await b.evaluate((id) => window.A.S.books.get(id).wirds[0].id, bid);
      await openTalk(b, bid, w1);
      assert(await b.$eval('.tabpane', (e) => e.firstElementChild.classList.contains('voice-row')), 'a portion\'s «المجلس» has no row');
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
        await closeAll(b);
        await b.evaluate(() => window.A.V.go('circle'));
        await b.waitForSelector('.circle > .voice-row');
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
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('circle'));
      await b.waitForSelector('.segs');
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
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('circle'));
      await b.waitForSelector('.circle > .voice-row');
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
      const d3 = await iso(a, 3 * 1440 + 30), d1 = await iso(a, 1440 + 30);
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
      await until(a, 'the new ones', (id) => window.A.V.unread(id, 'gen') === 2, bid);
      await openTalk(a, bid, 'gen');
      const next = await a.$eval(`#msgs-${keyGen} .new-line`, (e) => e.nextElementSibling && e.nextElementSibling.dataset.mid);
      assert(next === ids[0], `«جديد» before ${next}, want ${ids[0]}`);
      await until(a, 'read at the bottom', (id) => window.A.V.unread(id, 'gen') === 0, bid);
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
        await a.evaluate(() => document.querySelector('.bookpage .tabs, .bookpage [role="tablist"]').scrollIntoView({ block: 'start' }));
        await T(300);
        await pic(a, `r1-majlis-${t}`);
      }
      await setTheme(a, 'light');
      await a.setViewportSize({ width: 1280, height: 800 });
      await T(700);
      await a.evaluate(() => document.querySelector('.bookpage .tabs, .bookpage [role="tablist"]').scrollIntoView({ block: 'start' }));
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
      assert((await a.evaluate((id) => window.A.V.unread(id, 'gen'), bid)) === 2, 'marked read while scrolled up');
      assert(await a.evaluate((k) => document.getElementById('msgs-' + k).scrollTop < 50, keyGen), 'the list moved');
      await a.evaluate(() => document.querySelector('.thread .th-float').scrollIntoView({ block: 'center' }));
      await T(300);
      await pic(a, 'r1-majlis-pill');
      await a.click('.thread .new-pill');
      await until(a, 'at the bottom and read', ([k, id]) => {
        const m = document.getElementById('msgs-' + k);
        return m.scrollTop + m.clientHeight >= m.scrollHeight - 40 && window.A.V.unread(id, 'gen') === 0;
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
      await until(a, 'read', (id) => window.A.V.unread(id, 'gen') === 0, bid);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('books'));
      // one comes while a is elsewhere: it is in the saved copy, unread
      const [cached] = await post(b, [{ b: bid, text: 'دي وصلت قبل ما تقفل.' }]);
      await until(a, 'one unread', (id) => window.A.V.unread(id, 'gen') === 1, bid);
      await T(2500);
      const seen0 = await a.evaluate((id) => window.A.U.store.get('seen:' + id + ':gen', null), bid);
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
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'talk', ch: 'gen' }), bid);
      await a.waitForSelector('.talk-chips');
      await T(800);
      const cold = await a.evaluate(([id, k]) => {
        const m = document.getElementById('msgs-' + k);
        return { fresh: window.A.D.fresh(), seen: window.A.U.store.get('seen:' + id + ':gen', null), nl: !!document.querySelector('.new-line'), n: m.querySelectorAll('.msg').length, end: m.scrollTop + m.clientHeight >= m.scrollHeight - 30 };
      }, [bid, keyGen]);
      await pic(a, 'r1-cold-held');
      assert(!cold.fresh, 'the refresh was not slow');
      await until(a, 'the refresh', () => window.A.D.fresh(), null, 15000);
      slow = 0;
      await until(a, '«جديد» before the first unread (the cached one)', ([k, id]) => {
        const e = document.querySelector(`#msgs-${k} .new-line`);
        return !!(e && e.nextElementSibling && e.nextElementSibling.dataset.mid === id);
      }, [keyGen, cached]);
      const unread = await a.evaluate((id) => window.A.V.unread(id, 'gen'), bid);
      assert(cold.seen === seen0, `marked read before the refresh: ${cold.seen} (was ${seen0})`);
      assert(!cold.nl, 'a «جديد» line before the refresh');
      assert(cold.n > 5 && cold.end, 'held at its oldest messages, not its bottom: ' + JSON.stringify(cold));
      assert(unread === 4, 'read as they came: ' + unread);
      assert(await a.$(`#msgs-${keyGen} .msg[data-mid="${ids2[0]}"]`), 'the refresh did not bring the three');
      // on screen, they are read once the moment passes
      await until(a, 'read once shown', (id) => window.A.V.unread(id, 'gen') === 0, bid, 8000);
    });

    await step('Messages coming while the page is hidden (phone locked) stay unread; back on the page, «جديد» is on the first of them', async () => {
      await openTalk(a, bid, 'gen');
      await a.evaluate((k) => { const m = document.getElementById('msgs-' + k); m.scrollTop = m.scrollHeight; }, keyGen);
      await until(a, 'read', (id) => window.A.V.unread(id, 'gen') === 0, bid);
      await T(3500);
      await a.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      const ids3 = await post(b, [{ b: bid, text: 'إنت فين؟' }, { b: bid, text: 'رد لما تفضى.' }]);
      await until(a, 'both came', (id) => window.A.V.unread(id, 'gen') === 2, bid);
      await T(1000);
      assert((await a.evaluate((id) => window.A.V.unread(id, 'gen'), bid)) === 2, 'read while hidden');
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
      await until(a, 'read once shown', (id) => window.A.V.unread(id, 'gen') === 0, bid, 8000);
    });

    await step('A slow catch-up after unlocking: what comes before it lands stays unread (no fixed 3 s); then «جديد» on the first of them', async () => {
      await openTalk(a, bid, 'gen');
      await a.evaluate((k) => { const m = document.getElementById('msgs-' + k); m.scrollTop = m.scrollHeight; }, keyGen);
      await until(a, 'read', (id) => window.A.V.unread(id, 'gen') === 0, bid, 8000);
      await T(3500);
      await hidePage(a);
      await T(300);
      slow = 7000;
      await showPage(a);
      await T(3600);
      const ids4 = await post(b, [{ b: bid, text: 'لسه فاتح؟' }, { b: bid, text: 'طيب.' }]);
      await until(a, 'both came', (id) => window.A.V.unread(id, 'gen') === 2, bid);
      await T(1200);
      const mid = await a.evaluate((id) => window.A.V.unread(id, 'gen'), bid);
      assert(mid === 2, 'read before the catch-up landed: ' + mid);
      await lineBefore(a, ids4[0], 15000);
      slow = 0;
      await until(a, 'read once shown', (id) => window.A.V.unread(id, 'gen') === 0, bid, 15000);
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
      if (!(await b.$(`.pic-tray[data-key="tray-${keyGen}"]`))) await b.click(`[data-send][data-key="${keyGen}"] [data-act="pic-tray"]`);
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
      await until(a, 'read', (id) => window.A.V.unread(id, 'gen') === 0, bid, 8000);
      await a.click(`#msgs-${keyGen} .pgrid .ptile`);
      await a.waitForSelector('.pxv.in');
      assert(await a.evaluate(() => window.A.Pics.viewing()), 'Pics.viewing() is false with the viewer open');
      const [under] = await post(b, [{ b: bid, text: 'شفت الصورة؟' }]);
      await until(a, 'it came', (id) => window.A.V.unread(id, 'gen') === 1, bid);
      await T(1200);
      assert((await a.evaluate((id) => window.A.V.unread(id, 'gen'), bid)) === 1, 'read under the viewer');
      await a.keyboard.press('Escape');
      await until(a, 'closed', () => !document.querySelector('.pxv'));
      await lineBefore(a, under, 8000);
      await until(a, 'read once shown', (id) => window.A.V.unread(id, 'gen') === 0, bid, 8000);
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
      await until(a, 'one unread', (id) => window.A.V.unread(id, 'gen') === 1, bid);
      await openTalk(a, bid, 'gen');
      await until(a, 'read in the thread', (id) => window.A.V.unread(id, 'gen') === 0, bid, 8000);
    });

    await step('401 unread: drawn back to the first unread, «جديد» on it, nothing marked read', async () => {
      const ch = await a.evaluate((id) => window.A.S.books.get(id).wirds[1].id, bid);
      const key = (bid + '-' + ch).replace(/[^a-z0-9_-]/gi, '');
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
      await until(a, '401 unread', ([id, ch]) => window.A.V.unread(id, ch) === 401, [bid, ch], 25000);
      await openTalk(a, bid, ch);
      await T(1000);
      const r = await a.evaluate(([k, id, ch]) => {
        const m = document.getElementById('msgs-' + k);
        const nl = m.querySelector('.new-line');
        return { n: m.querySelectorAll('.msg').length, next: nl && nl.nextElementSibling && nl.nextElementSibling.dataset.mid, unread: window.A.V.unread(id, ch), end: m.scrollTop + m.clientHeight >= m.scrollHeight - 30 };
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
      await until(a, '416 unread', ([id, ch]) => window.A.V.unread(id, ch) === 416, [bid, ch], 15000);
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
      await until(a, 'drawn and read', (id) => !!document.querySelector('.msgs .msg:last-child') && /رسالة وإنت تحت/.test(document.querySelector('.msgs .msg:last-child').textContent) && window.A.V.unread(id, 'gen') === 0, bid);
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
      const tk = `${bid}|gen`;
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
      // another portion's thread: no line
      const w1 = await b.evaluate((id) => window.A.S.books.get(id).wirds[0].id, bid);
      await openTalk(b, bid, w1);
      assert(!(await b.$('.typing:not([hidden])')), 'typing shows in another thread');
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
      const tk = `${bid}|gen`;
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

    await step('«الجديد ليك»: a reply to my message in a book says «… على رسالتك في مجلس «…»»', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.openInbox());
      await a.waitForSelector('.sheet');
      await T(500);
      const txt = await a.evaluate(() => document.querySelector('.sheet').textContent.replace(/\s+/g, ' '));
      await closeAll(a);
      assert(/على رسالتك في مجلس/.test(txt), 'inbox: ' + txt.slice(0, 300));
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
