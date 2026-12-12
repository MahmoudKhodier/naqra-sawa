#!/usr/bin/env node
/*
 * notes64 M: mentions in «المجلس». Me (the owner, «منى»), a member with a space in her name («سارة أحمد», her own
 * phone) and a third member («سامي», from the database); one circle book.
 *   - «@» typed in the box opens the picker with the members first (faces, not me), then the books;
 *   - «@سارة أ» (past the space) keeps filtering to her; Enter puts «@سارة أحمد » in the words; sent with `men`;
 *   - the bubble draws the mention (hers stronger on her phone), a tap opens the profile;
 *   - her «الجديد ليك» has the line once, also when the message answers hers; a locked one says «🔒 من غير حرق»;
 *   - the token deleted before sending sends no mention; the @ tile on a tagged box still shows the faces;
 *   - picking a book works as before; the server refuses a mention of a non-member.
 *
 *   node tests/e2e/mention.js        (SHOTS_DIR for the pictures)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'mention');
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
async function until(p, what, fn, arg, timeout = 15000) {
  try {
    await p.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    throw new Error('timed out waiting for: ' + what);
  }
}
const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();
const KEY = '_all-all';
const BOX = `[data-send][data-key="${KEY}"]`;

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const sql = (q, params) => env.fake.sql(q, params);
  const vp = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
  let a, b, cid, me, sara;
  const sami = '00000000-0000-4000-8000-0000000a6501';
  const closeAll = (p) => p.evaluate(() => { const V = window.A.V; while (V.sheets && V.sheets.length) V.sheets[V.sheets.length - 1].close(); }).then(() => T(250));
  const majlis = async (p, b) => {
    await closeAll(p);
    await p.evaluate((b) => window.A.V.openMajlis(b || null), b || '');
    await p.waitForSelector(`[data-send][data-key="${b ? '_all-b' + b : KEY}"] textarea`);
    await T(200);
  };
  const shot = async (p, name) => {
    fs.mkdirSync(OUT, { recursive: true });
    await p.screenshot({ path: path.join(OUT, name + '.png') });
  };
  const box = (p) => p.$eval(`${BOX} textarea`, (t) => t.value);
  const send = async (p) => {
    await p.click(`${BOX} button.btn.icon-only`);
    await T(500);
  };
  const lastMine = (p, text) => p.evaluate((t) => window.A.S.msgs.filter((m) => m.by === window.A.S.me && m.text === t).pop() || null, text);
  const picker = (p) => p.evaluate(() => {
    const el = document.querySelector('.mj-pk .mj-pk-in');
    if (!el) return null;
    const l = el.querySelector('.mj-pk-l');
    const kids = [...l.children];
    return {
      title: el.querySelector('header b').textContent,
      faces: [...el.querySelectorAll('.mj-pk-u')].map((x) => x.dataset.u),
      names: [...el.querySelectorAll('.mj-pk-u .mj-pk-un')].map((x) => x.textContent),
      books: [...el.querySelectorAll('[data-act="mj-pk-b"]')].map((x) => x.dataset.b),
      firstIsFaces: !!kids[0] && kids[0].classList.contains('mj-pk-ppl'),
      untag: !!el.querySelector('[data-act="mj-untag"]'),
    };
  });

  try {
    await step('Setup: my circle, a member on her own phone («سارة أحمد»), a third member and a book', async () => {
      const A = await H.newUser(browser, env, 'm64a@test.local', vp);
      a = A.page;
      await a.fill('#cn-name', 'حلقة المنشن');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      me = await a.evaluate(() => window.A.S.me);
      cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'm64b@test.local', Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, vp));
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة أحمد');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      sara = await b.evaluate(() => window.A.S.me);
      await sql(`insert into auth.users (id, email) values ($1, 'm64c@test.local') on conflict do nothing`, [sami]);
      await sql(`insert into public.profiles (user_id, data) values ($1, '{"nick": "سامي"}') on conflict (user_id) do update set data = excluded.data`, [sami]);
      await sql(`insert into public.circle_members (circle_id, user_id, role) values ($1, $2, 'member') on conflict do nothing`, [cid, sami]);
      await sql('insert into public.docs (circle_id, col, id, data) values ($1, $2, $3, $4::jsonb)', [cid, 'books', 'bkM', JSON.stringify({ title: 'رواية النهر', author: 'مؤلف', pages: 120, status: 'reading', addedBy: me, addedAt: ago(100), wirds: [{ id: 'w1', n: 1, from: 1, to: 30 }, { id: 'w2', n: 2, from: 31, to: 60 }] })]);
      for (const p of [a, b]) {
        await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
        await until(p, 'three members and the book', () => window.A.S.members.size === 3 && window.A.S.books.has('bkM') && window.A.D.name('00000000-0000-4000-8000-0000000a6501') === 'سامي');
      }
      return 'circle ' + cid.slice(0, 8);
    });

    await step('«@» typed in the box opens the picker: the members first (faces, never me), then the books', async () => {
      await majlis(a);
      await a.click(`${BOX} textarea`);
      await a.keyboard.type('@');
      await a.waitForSelector('.mj-pk .mj-pk-u');
      const pk = await picker(a);
      assert(pk.firstIsFaces, 'the faces are not first: ' + JSON.stringify(pk));
      assert(pk.faces.length === 2 && pk.faces.includes(sara) && pk.faces.includes(sami) && !pk.faces.includes(me), 'faces: ' + JSON.stringify(pk));
      assert(pk.books.includes('bkM'), 'no book: ' + JSON.stringify(pk));
      assert(/اذكر حد/.test(pk.title), 'title: ' + pk.title);
      await shot(a, 'picker');
      return pk.names.join(' • ');
    });

    let mid1;
    await step('A name with a space: «@سارة أ» still filters to her; Enter puts «@سارة أحمد » in the words; sent with `men`', async () => {
      await a.keyboard.type('سارة');
      let pk = await picker(a);
      assert(pk && pk.faces.length === 1 && pk.faces[0] === sara, 'after «سارة»: ' + JSON.stringify(pk));
      await a.keyboard.type(' أ');
      pk = await picker(a);
      assert(pk && pk.faces.length === 1 && pk.faces[0] === sara && !pk.books.length, 'after the space: ' + JSON.stringify(pk));
      await a.keyboard.press('Enter');
      await T(200);
      assert(!(await picker(a)), 'the picker stayed open');
      assert((await box(a)) === '@سارة أحمد ', 'the box: «' + (await box(a)) + '»');
      await a.keyboard.type('شوفي الصفحة دي');
      await T(150);
      assert(!(await picker(a)), 'the picker opened again while typing after the name');
      await send(a);
      const m = await lastMine(a, '@سارة أحمد شوفي الصفحة دي');
      assert(m && Array.isArray(m.men) && m.men.length === 1 && m.men[0].u === sara && m.men[0].n === 'سارة أحمد', 'the message: ' + JSON.stringify(m));
      const row = (await sql("select data from public.docs where circle_id = $1 and col = 'msgs' and id = $2", [cid, m.id]))[0];
      const sm = row && row.data && row.data.men;
      assert(Array.isArray(sm) && sm.length === 1 && sm[0].u === sara && sm[0].n === 'سارة أحمد', 'on the server: ' + JSON.stringify(row && row.data));
      mid1 = m.id;
    });

    await step('The bubble draws the mention (bold lapis, hers stronger on her phone); a tap opens the profile', async () => {
      await a.waitForSelector(`.msg[data-mid="${mid1}"] .mj-men`);
      const chip = await a.$eval(`.msg[data-mid="${mid1}"] .mj-men`, (e) => ({ t: e.textContent, tag: e.tagName, uid: e.dataset.uid, act: e.dataset.act, me: e.classList.contains('me'), w: getComputedStyle(e).fontWeight }));
      assert(chip.t === '@سارة أحمد' && chip.tag === 'BDI' && chip.uid === sara && chip.act === 'member' && !chip.me && +chip.w >= 700, 'chip: ' + JSON.stringify(chip));
      const p = await a.$eval(`.msg[data-mid="${mid1}"] .bub > p`, (e) => e.textContent);
      assert(p === '@سارة أحمد شوفي الصفحة دي', 'the words: ' + p);
      await shot(a, 'bubble');
      await majlis(b);
      await b.waitForSelector(`.msg[data-mid="${mid1}"] .mj-men.me`);
      await shot(b, 'bubble-hers');
      await a.click(`.msg[data-mid="${mid1}"] .mj-men`);
      await T(400);
      const w = await a.evaluate(() => ({ route: window.A.V.state.route, uid: (window.A.V.state.opts || {}).uid }));
      assert(w.route === 'me' && w.uid === sara, 'the tap: ' + JSON.stringify(w));
    });

    let mid2;
    await step('Her «الجديد ليك»: «منشن من ⁨منى⁩ في المجلس» once; also once when the message answers hers; a tap opens the message', async () => {
      // she writes; I answer her and mention her in the same message
      await majlis(b);
      await b.fill(`${BOX} textarea`, 'سؤال عن الفصل');
      await b.dispatchEvent(`${BOX} textarea`, 'input');
      await send(b);
      const hers = await lastMine(b, 'سؤال عن الفصل');
      assert(hers, 'her message did not go');
      await until(a, 'her message here', (id) => window.A.S.msgs.some((m) => m.id === id), hers.id);
      await majlis(a);
      await a.click(`.msg[data-mid="${hers.id}"] .msg-more`);
      await a.waitForSelector('.menu button');
      await a.locator('.menu button').first().click(); // «رد» is the first item
      await a.waitForSelector(`${BOX} .replying`);
      await T(200);
      await a.click(`${BOX} textarea`);
      await a.keyboard.type('@سا');
      await a.waitForSelector(`.mj-pk .mj-pk-u[data-u="${sara}"]`);
      await a.click(`.mj-pk .mj-pk-u[data-u="${sara}"]`);
      await T(150);
      await a.keyboard.type('الإجابة في ص ١٠');
      await send(a);
      const m2 = await lastMine(a, '@سارة أحمد الإجابة في ص ١٠');
      assert(m2 && m2.re === hers.id && m2.men && m2.men[0].u === sara, 'the answer: ' + JSON.stringify(m2));
      mid2 = m2.id;
      await until(b, 'both messages', ([x, y]) => window.A.S.msgs.some((m) => m.id === x) && window.A.S.msgs.some((m) => m.id === y), [mid1, mid2]);
      const items = await b.evaluate(([x, y]) => window.A.V.inboxItems().filter((i) => i.mid === x || i.mid === y).map((i) => ({ k: i.kind, mid: i.mid })), [mid1, mid2]);
      assert(items.length === 2 && items.every((i) => i.k === 'mention'), 'items: ' + JSON.stringify(items));
      await closeAll(b);
      await b.evaluate(() => window.A.V.openInbox());
      await b.waitForSelector('.inbox li');
      const lines = await b.$$eval('.inbox li .ib-l', (els) => els.map((e) => e.textContent));
      const mine = lines.filter((l) => /منشن من/.test(l));
      assert(mine.length === 2 && mine.every((l) => l === 'منشن من منى في المجلس'), 'lines: ' + JSON.stringify(lines));
      assert(!lines.some((l) => /رد من منى على رسالتك/.test(l)), 'a reply line too: ' + JSON.stringify(lines));
      await shot(b, 'inbox');
      await b.evaluate((id) => { const i = window.A.V.inboxItems().findIndex((x) => x.mid === id); document.querySelector(`.inbox [data-i="${i}"]`).click(); }, mid2);
      await T(600);
      const w = await b.evaluate(() => ({ route: window.A.V.state.route, seg: (window.A.V.state.opts || {}).seg }));
      assert(w.route === 'circle' && w.seg === 'chat', 'the tap: ' + JSON.stringify(w));
      await b.waitForSelector(`.msg[data-mid="${mid2}"]`);
    });

    await step('A locked one («من غير حرق», tagged past her page) says «🔒 من غير حرق» in her line, no words', async () => {
      await sql('insert into public.docs (circle_id, col, id, data) values ($1, $2, $3, $4::jsonb)', [cid, 'msgs', 'mLock', JSON.stringify({ by: me, b: 'bkM', ch: 'w2', ref: { b: 'bkM', p: 50 }, text: '@سارة أحمد سر الصفحة ٥٠', at: new Date().toISOString(), re: '', react: {}, men: [{ u: sara, n: 'سارة أحمد' }] })]);
      await until(b, 'the locked one', () => window.A.S.msgs.some((m) => m.id === 'mLock'));
      const x = await b.evaluate(() => { window.A.U.store.set('noSpoil', true); return window.A.V.inboxItems().find((i) => i.mid === 'mLock'); });
      assert(x && x.kind === 'mention' && x.text === '🔒 من غير حرق', 'item: ' + JSON.stringify(x));
      const html = await b.evaluate(() => window.A.V.inboxItems().length);
      assert(html > 0, 'no items');
    });

    await step('The token deleted before sending sends no mention', async () => {
      await majlis(a);
      // from the @ tile (an empty box): the faces are there too
      await a.click(`${BOX} .mj-at`);
      await a.waitForSelector(`.mj-pk .mj-pk-u[data-u="${sami}"]`);
      await a.click(`.mj-pk .mj-pk-u[data-u="${sami}"]`);
      await T(150);
      assert((await box(a)) === '@سامي ', 'the box: «' + (await box(a)) + '»');
      await a.fill(`${BOX} textarea`, 'كلام عادي من غير منشن');
      await a.dispatchEvent(`${BOX} textarea`, 'input');
      await send(a);
      const m = await lastMine(a, 'كلام عادي من غير منشن');
      assert(m && !('men' in m), 'the message: ' + JSON.stringify(m));
      // a later message doesn't pick up the dropped one either
      await a.fill(`${BOX} textarea`, '@سامي بس كتابة');
      await a.dispatchEvent(`${BOX} textarea`, 'input');
      await a.evaluate(() => document.querySelector('.mj-pk-x') && document.querySelector('.mj-pk-x').click());
      await send(a);
      const m2 = await lastMine(a, '@سامي بس كتابة');
      assert(m2 && !('men' in m2), 'typed by hand (not picked): ' + JSON.stringify(m2));
      const drawn = await a.$(`.msg[data-mid="${m2.id}"] .mj-men`);
      assert(!drawn, 'a hand-typed «@سامي» is drawn as a mention');
    });

    await step('The @ tile on a box tagged with the book: the faces first, then the book\'s rows («من غير ربط» still there)', async () => {
      await majlis(a, 'bkM');
      await a.click('[data-send][data-key="_all-bbkM"] .mj-at');
      await a.waitForSelector('.mj-pk .mj-pk-in');
      const pk = await picker(a);
      assert(pk.firstIsFaces && pk.faces.length === 2 && pk.untag, 'picker: ' + JSON.stringify(pk));
      await shot(a, 'picker-tagged');
      await a.click('.mj-pk [data-act="mj-pk-back"]');
      await T(150);
      await a.click('.mj-pk [data-act="mj-pk-b"][data-b="bkM"]');
      await T(150);
      const pk2 = await picker(a);
      assert(!pk2.faces.length, 'faces again after choosing the book: ' + JSON.stringify(pk2));
      await a.click('.mj-pk [data-act="mj-pk-close"]');
    });

    await step('Picking a book still works: «@رواية» → the book → «الكتاب كله»: the tag above the box, the typed «@…» gone', async () => {
      await majlis(a);
      await a.click(`${BOX} textarea`);
      await a.keyboard.type('بص @روا');
      await a.waitForSelector('.mj-pk [data-act="mj-pk-b"][data-b="bkM"]');
      const pk = await picker(a);
      assert(!pk.faces.length && pk.books.length === 1, 'filtered: ' + JSON.stringify(pk));
      await a.click('.mj-pk [data-act="mj-pk-b"][data-b="bkM"]');
      await a.click('.mj-pk [data-act="mj-pk-pick"]:not([data-w])');
      await T(300);
      assert((await box(a)) === 'بص ', 'the box: «' + (await box(a)) + '»');
      await a.waitForSelector(`${BOX} .mj-dp`);
      await a.keyboard.type('الكتاب ده');
      await send(a);
      const m = await lastMine(a, 'بص الكتاب ده');
      assert(m && m.ref && m.ref.b === 'bkM' && !('men' in m), 'the message: ' + JSON.stringify(m));
    });

    await step('The server refuses a mention of someone outside the circle, and `men` never changes', async () => {
      const r = await a.evaluate(async (cid) => {
        const sb = window.A.P.sb();
        const out = {};
        const bad = await sb.from('docs').insert({ circle_id: cid, col: 'msgs', id: 'forged1', data: { by: window.A.S.me, b: '_c', ch: 'gen', text: '@x', at: new Date().toISOString(), re: '', react: {}, men: [{ u: '00000000-0000-4000-8000-0000000a6599', n: 'x' }] } });
        out.bad = bad.error && bad.error.code;
        return out;
      }, cid);
      assert(r.bad === '42501', 'forged: ' + JSON.stringify(r));
      const ch = await a.evaluate(async (id) => {
        const sb = window.A.P.sb();
        const res = await sb.rpc('doc_merge', { p_circle: window.A.P.circle().id, p_col: 'msgs', p_id: id, p_patch: { men: [] } });
        return res.error && res.error.code;
      }, mid1);
      assert(ch === '42501', 'changed: ' + ch);
    });

    await step('notes64 fix1: «@name» counts only as a word of its own (drawn and sent alike); the server wants it in the words', async () => {
      const r = await a.evaluate((u) => {
        const V = window.A.V;
        const drawn = (text, n) => (V.mjText({ by: 'x', text, men: [{ u, n }] }).match(/class="mj-men/g) || []).length;
        return {
          glued: drawn('@سارةمحمد هنا', 'سارة'), // a shorter name never lights the start of a longer «@word»
          longer: drawn('@سارة أحمدي هنا', 'سارة أحمد'),
          punct: drawn('(@سارة أحمد)، تمام', 'سارة أحمد'),
          end: drawn('شوفي يا @سارة أحمد', 'سارة أحمد'),
          inword: drawn('كلام@سارة أحمد', 'سارة أحمد'),
          has: [V._menHas('@سارة أحمد؟', 'سارة أحمد'), V._menHas('@سارة أحمدx', 'سارة أحمد'), V._menHas('x@سارة أحمد', 'سارة أحمد')],
        };
      }, sara);
      assert(r.glued === 0 && r.longer === 0 && r.inword === 0, 'lit inside a longer word: ' + JSON.stringify(r));
      assert(r.punct === 1 && r.end === 1, 'missed with punctuation / at the end: ' + JSON.stringify(r));
      assert(JSON.stringify(r.has) === '[true,false,false]', 'menHas: ' + JSON.stringify(r.has));
      const hidden = await a.evaluate(async ([cid, u]) => {
        const res = await window.A.P.sb().from('docs').insert({ circle_id: cid, col: 'msgs', id: 'hidden1', data: { by: window.A.S.me, b: '_c', ch: 'gen', text: 'كلام عادي', at: new Date().toISOString(), re: '', react: {}, men: [{ u, n: 'سارة أحمد' }] } });
        return res.error && res.error.code;
      }, [cid, sara]);
      assert(hidden === '42501', 'a hidden mention went in: ' + hidden);
    });

    await step('notes64 fix1: a short name picked already doesn\'t close the picker for a longer name that starts with it', async () => {
      const sara2 = '00000000-0000-4000-8000-0000000a6502';
      await sql(`insert into auth.users (id, email) values ($1, 'm64d@test.local') on conflict do nothing`, [sara2]);
      await sql(`insert into public.profiles (user_id, data) values ($1, '{"nick": "سارة"}') on conflict (user_id) do update set data = excluded.data`, [sara2]);
      await sql(`insert into public.circle_members (circle_id, user_id, role) values ($1, $2, 'member') on conflict do nothing`, [cid, sara2]);
      await until(a, 'four members', () => window.A.S.members.size === 4);
      await majlis(a);
      await a.fill(`${BOX} textarea`, '');
      await a.click(`${BOX} textarea`);
      await a.keyboard.type('@سارة');
      await a.waitForSelector(`.mj-pk .mj-pk-u[data-u="${sara2}"]`);
      await a.click(`.mj-pk .mj-pk-u[data-u="${sara2}"]`);
      await T(200);
      assert((await box(a)) === '@سارة ', 'the box: «' + (await box(a)) + '»');
      assert(!(await picker(a)), 'the picker stayed open right after the pick');
      await a.keyboard.type('و @سارة أ');
      await T(200);
      const pk = await picker(a);
      assert(pk && pk.faces.includes(sara), 'the longer name\'s picker closed: ' + JSON.stringify(pk));
      await a.keyboard.press('Escape');
      await a.fill(`${BOX} textarea`, '');
    });

    await step('fix2 #11: a short name and a longer one that starts with it: only the name the words hold is mentioned', async () => {
      const sara2 = '00000000-0000-4000-8000-0000000a6502';
      const scan = await a.evaluate(() => window.A.V._menScan('@سارة أحمد و@سارة، @سارة', [{ u: 's', n: 'سارة' }, { u: 'l', n: 'سارة أحمد' }]).map((h) => h.x.u + h.i));
      assert(JSON.stringify(scan) === '["l0","s19"]', 'the scan (longest first, each «@» once, whole words): ' + JSON.stringify(scan));
      await majlis(a);
      await a.fill(`${BOX} textarea`, '');
      await a.click(`${BOX} textarea`);
      // the short one picked, then written over by the longer one at the same «@»
      await a.keyboard.type('@سارة');
      await a.waitForSelector(`.mj-pk .mj-pk-u[data-u="${sara2}"]`);
      await a.click(`.mj-pk .mj-pk-u[data-u="${sara2}"]`);
      await T(200);
      await a.keyboard.type('أ');
      await a.waitForSelector(`.mj-pk .mj-pk-u[data-u="${sara}"]`);
      await a.click(`.mj-pk .mj-pk-u[data-u="${sara}"]`);
      await T(200);
      assert((await box(a)) === '@سارة أحمد ', 'the box: «' + (await box(a)) + '»');
      await a.keyboard.type('بس');
      await send(a);
      const m = await lastMine(a, '@سارة أحمد بس');
      assert(m && Array.isArray(m.men) && m.men.length === 1 && m.men[0].u === sara, 'written over: ' + JSON.stringify(m && m.men));
      // both picked, then the short one erased: she is no longer mentioned
      await a.click(`${BOX} textarea`);
      await a.keyboard.type('@سارة');
      await a.waitForSelector(`.mj-pk .mj-pk-u[data-u="${sara2}"]`);
      await a.click(`.mj-pk .mj-pk-u[data-u="${sara2}"]`);
      await T(200);
      await a.keyboard.type('و @سارة أ');
      await a.waitForSelector(`.mj-pk .mj-pk-u[data-u="${sara}"]`);
      await a.click(`.mj-pk .mj-pk-u[data-u="${sara}"]`);
      await T(200);
      assert((await box(a)) === '@سارة و @سارة أحمد ', 'both: «' + (await box(a)) + '»');
      await a.fill(`${BOX} textarea`, 'و @سارة أحمد تاني');
      await a.dispatchEvent(`${BOX} textarea`, 'input');
      await a.evaluate(() => document.querySelector('.mj-pk-x') && document.querySelector('.mj-pk-x').click());
      await send(a);
      const m2 = await lastMine(a, 'و @سارة أحمد تاني');
      assert(m2 && Array.isArray(m2.men) && m2.men.length === 1 && m2.men[0].u === sara, 'the short one erased: ' + JSON.stringify(m2 && m2.men));
      await a.waitForSelector(`.msg[data-mid="${m2.id}"] .mj-men`);
      const chips = await a.$$eval(`.msg[data-mid="${m2.id}"] .mj-men`, (els) => els.map((e) => e.dataset.uid));
      assert(chips.length === 1 && chips[0] === sara, 'drawn: ' + JSON.stringify(chips));
    });

    await step('fix3 #3: two members with the same name, both picked: both are sent, both drawn, both see their line', async () => {
      const sara2 = '00000000-0000-4000-8000-0000000a6502';
      const sara3 = '00000000-0000-4000-8000-0000000a6503';
      await sql(`insert into auth.users (id, email) values ($1, 'm64e@test.local') on conflict do nothing`, [sara3]);
      await sql(`insert into public.profiles (user_id, data) values ($1, '{"nick": "سارة"}') on conflict (user_id) do update set data = excluded.data`, [sara3]);
      await sql(`insert into public.circle_members (circle_id, user_id, role) values ($1, $2, 'member') on conflict do nothing`, [cid, sara3]);
      await until(a, 'five members', () => window.A.S.members.size === 5);
      const scan = await a.evaluate(() => window.A.V._menScan('@سارة و @سارة أحمد', [{ u: 's2', n: 'سارة' }, { u: 'l', n: 'سارة أحمد' }, { u: 's3', n: 'سارة' }]).map((h) => h.x.u + h.i));
      assert(JSON.stringify(scan) === '["s20","s30","l8"]', 'the scan (same names both at one «@»): ' + JSON.stringify(scan));
      await majlis(a);
      await a.fill(`${BOX} textarea`, '');
      await a.click(`${BOX} textarea`);
      await a.keyboard.type('@سارة');
      await a.waitForSelector(`.mj-pk .mj-pk-u[data-u="${sara2}"]`);
      await a.click(`.mj-pk .mj-pk-u[data-u="${sara2}"]`);
      await T(200);
      await a.keyboard.type('و @سارة');
      await a.waitForSelector(`.mj-pk .mj-pk-u[data-u="${sara3}"]`);
      await a.click(`.mj-pk .mj-pk-u[data-u="${sara3}"]`);
      await T(200);
      assert((await box(a)) === '@سارة و @سارة ', 'the box: «' + (await box(a)) + '»');
      await a.keyboard.type('تعالوا');
      await send(a);
      const m = await lastMine(a, '@سارة و @سارة تعالوا');
      const us = m && Array.isArray(m.men) ? m.men.map((x) => x.u).sort() : [];
      assert(JSON.stringify(us) === JSON.stringify([sara2, sara3]), 'both sent: ' + JSON.stringify(m && m.men));
      const row = (await sql("select data from public.docs where circle_id = $1 and col = 'msgs' and id = $2", [cid, m.id]))[0];
      assert(row && Array.isArray(row.data.men) && row.data.men.length === 2, 'the server took both: ' + JSON.stringify(row && row.data));
      await a.waitForSelector(`.msg[data-mid="${m.id}"] .mj-men`);
      const chips = await a.$$eval(`.msg[data-mid="${m.id}"] .mj-men`, (els) => els.map((e) => e.textContent));
      assert(chips.length === 2 && chips.every((t) => t === '@سارة'), 'drawn: ' + JSON.stringify(chips));
      // fix4: each chip opens its own member (the k-th «@سارة» = the k-th pick)
      const uids = await a.$$eval(`.msg[data-mid="${m.id}"] .mj-men`, (els) => els.map((e) => e.dataset.uid));
      assert(JSON.stringify(uids) === JSON.stringify([sara2, sara3]), 'chips\' members: ' + JSON.stringify(uids));
      // whichever of two same-name entries I am, first or second, I'm mentioned (the «منشن من …» line) and lit
      const me2 = await a.evaluate((u2) => {
        const V = window.A.V, me = window.A.S.me;
        const by = '00000000-0000-4000-8000-0000000a6501';
        return [[{ u: u2, n: 'منى' }, { u: me, n: 'منى' }], [{ u: me, n: 'منى' }, { u: u2, n: 'منى' }]].flatMap((men) => {
          const msg = { by, text: '@منى شوفي', men };
          const html = V.mjText(msg);
          return [V.mjMenMe(msg), /class="mj-men me"/.test(html), (html.match(/mj-men/g) || []).length === 1];
        });
      }, sara2);
      assert(me2.every(Boolean), 'mentioned, lit, drawn once: ' + JSON.stringify(me2));
    });

    await step('notes64 fix4: a same-name member picked, erased, then the other one picked: only the second is mentioned', async () => {
      const sara2 = '00000000-0000-4000-8000-0000000a6502';
      const sara3 = '00000000-0000-4000-8000-0000000a6503';
      await majlis(a);
      await a.fill(`${BOX} textarea`, '');
      await a.click(`${BOX} textarea`);
      await a.keyboard.type('@سارة');
      await a.waitForSelector(`.mj-pk .mj-pk-u[data-u="${sara2}"]`);
      await a.click(`.mj-pk .mj-pk-u[data-u="${sara2}"]`);
      await T(200);
      // erased by hand
      await a.keyboard.press('Control+A');
      await a.keyboard.press('Backspace');
      assert((await box(a)) === '', 'not erased: «' + (await box(a)) + '»');
      await a.keyboard.type('@سارة');
      await a.waitForSelector(`.mj-pk .mj-pk-u[data-u="${sara3}"]`);
      await a.click(`.mj-pk .mj-pk-u[data-u="${sara3}"]`);
      await T(200);
      await a.keyboard.type('بس');
      await send(a);
      const m = await lastMine(a, '@سارة بس');
      assert(m && Array.isArray(m.men) && m.men.length === 1 && m.men[0].u === sara3, 'sent: ' + JSON.stringify(m && m.men));
      await a.waitForSelector(`.msg[data-mid="${m.id}"] .mj-men`);
      const uids = await a.$$eval(`.msg[data-mid="${m.id}"] .mj-men`, (els) => els.map((e) => e.dataset.uid));
      assert(JSON.stringify(uids) === JSON.stringify([sara3]), 'drawn: ' + JSON.stringify(uids));
    });

    await step('No console errors', async () => {
      const errs = [...(a.__errors || []), ...(b.__errors || [])].filter((e) => !/favicon|fonts|404|42501|403|Forbidden/.test(e));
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
