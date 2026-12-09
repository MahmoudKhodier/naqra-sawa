#!/usr/bin/env node
/*
 * Owner, 2026-12-08: a mark means I read what comes before it; skimming never counts.
 *  - «خلّصته» on portion 3 with nothing read: 1–2 are done with it, as outside marks (+20 only); the ٪ follows
 *  - a page only opened (`prog.last` far ahead) moves no face and marks nothing: Today's bar and «الكتاب كله» sit
 *    where the pages read end, the same as the ٪
 *  - «وقفت هنا» by hand on p. 21: pages 13–20 read, portions 4–5 done; nothing from p. 21 on; «رجّعها» undoes it
 *  - a start with the circle at portion 6: «خلّصته» on 6 marks nothing before it; on 2 (read anyway) marks 1 too
 *  - review fixes: «وقفت هنا» on the first page of a start with the circle marks nothing before it; Today's button after
 *    an ordinary «خلّصته» on a portion's last page goes on to the next portion; «رجّعها» keeps a mark made since; the
 *    reader's banner for an earlier portion needs it read; several portions at once mark the ones before them too
 *
 *   node tests/e2e/markback.js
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
  await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
  await T(300);
};
/** The «قريت اللي بعدها؟» question waits for any open sheet; under load a celebration can land late. Close the others while waiting. */
async function askFor(p, which, timeout = 25000) {
  const sel = '.unread-ask [data-un="' + which + '"]';
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await p.$(sel)) return;
    await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => { if (!s.el.classList.contains('unread-ask')) s.close(); }));
    await T(400);
  }
  throw new Error('timed out waiting for: ' + sel);
}
const closeReader = (p) => p.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
const readerReady = (p) => until(p, 'reader open', () => window.A.R.isOpen() && document.querySelector('.pg canvas'), null, 20000);
const prog = (p, id) => p.evaluate((b) => JSON.parse(JSON.stringify(window.A.D.prog(b) || {})), id);
const pct = (p, id) => p.evaluate((b) => Math.round(window.A.G.readPct(window.A.S.books.get(b), window.A.D.prog(b)) * 100), id);
const doneIds = (pr) => Object.keys(pr.done || {}).filter((k) => pr.done[k]);

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bookId, ws;
  try {
    await step('A circle of two, a 40-page book in portions of 4 pages', async () => {
      const A = await H.newUser(browser, env, 'ma@test.local', { viewport: { width: 390, height: 844 }, hasTouch: true });
      a = A.page;
      await a.fill('#cn-name', 'حلقة العلامات');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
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
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      ws = await a.evaluate((id) => window.A.G.wirds(window.A.S.books.get(id)).map((w) => ({ id: w.id, n: w.n, from: w.from, to: w.to })), bookId);
      assert(ws.length === 10 && ws[0].from === 1 && ws[2].from === 9, 'plan: ' + JSON.stringify(ws.slice(0, 3)));
      const cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'mb@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 } });
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(a, 'two members', () => window.A.S.members.size === 2);
      for (const pg of [a, b]) await pg.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await closeAll(b);
      return ws.length + ' portions';
    });

    await step('«خلّصته» on portion 3 with nothing read: 1–2 are done with it, outside marks (+20 only); the ٪ is 30', async () => {
      await closeAll(a);
      await a.evaluate(([id, w]) => window.A.V.markWird(id, w), [bookId, ws[2].id]);
      await a.waitForSelector('.sheet.celebrate.wdone');
      const said = await a.$eval('.sheet.celebrate.wdone', (e) => e.textContent.replace(/\s+/g, ' '));
      assert(/خلّصت الورد ٣/.test(said) && /ومعاه وردين قبله/.test(said), 'celebration: ' + said);
      const pr = await prog(a, bookId);
      const d = doneIds(pr).sort();
      assert(JSON.stringify(d) === JSON.stringify([ws[0].id, ws[1].id, ws[2].id].sort()), 'done: ' + JSON.stringify(d));
      assert(pr.doneO && pr.doneO[ws[0].id] && pr.doneO[ws[1].id] && !pr.doneO[ws[2].id], 'outside marks: ' + JSON.stringify(pr.doneO));
      assert((await pct(a, bookId)) === 30, 'pct ' + (await pct(a, bookId)));
      await closeAll(a);
      return said.slice(0, 60);
    });

    await step('A page only opened (p. 30) moves no face and marks nothing: Today\'s bar and «الكتاب كله» at 30٪', async () => {
      await a.evaluate((id) => window.A.D.saveProg(id, () => ({ last: 30 })), bookId);
      await until(a, 'last 30', (id) => (window.A.D.prog(id) || {}).last === 30, bookId);
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.hero .wbar .wb-me');
      const x = await a.evaluate(() => ({ me: parseFloat(document.querySelector('.hero .wb-me').style.getPropertyValue('--x')), fill: parseFloat(document.querySelector('.hero .wb-fill').style.width), pre: !!document.querySelector('.hero .wb-pre'), chip: (document.querySelector('.hero .pct-chip') || {}).textContent }));
      assert(x.me === 30 && x.fill === 30 && !x.pre && /٣٠/.test(x.chip || ''), 'Today bar: ' + JSON.stringify(x));
      assert(doneIds(await prog(a, bookId)).length === 3, 'marks changed');
      // «الكتاب كله»: my face where my fill ends; سارة read nothing: «لسه», no face in her lane
      await a.evaluate((id) => window.A.V.go('book-' + id), bookId);
      await a.waitForSelector('.bp-bar [data-act="book-who"]');
      await a.click('.bp-bar [data-act="book-who"]');
      await T(800);
      const tabs = await a.evaluate(() => [...document.querySelectorAll('.sheet-wrap button, .sheet-wrap [role="tab"]')].filter((e) => /الكتاب كله/.test(e.textContent)).length);
      await a.evaluate(() => { const t = [...document.querySelectorAll('.sheet-wrap button, .sheet-wrap [role="tab"]')].find((e) => /الكتاب كله/.test(e.textContent)); if (t) t.click(); });
      await a.waitForSelector('.sheet-wrap .rc-lanes', { timeout: 8000 }).catch(() => {});
      assert(await a.$('.sheet-wrap .rc-lanes'), 'no lanes (tabs «الكتاب كله»: ' + tabs + ')');
      const lanes = await a.$$eval('.sheet-wrap .rc-lanes li', (ls) => ls.map((l) => ({ me: l.classList.contains('me'), at: (l.querySelector('.rc-at') || { style: {} }).style.insetInlineStart || '', fill: l.querySelector('.rc-fill').style.width, t: l.querySelector('small').textContent })));
      const me = lanes.find((l) => l.me), her = lanes.find((l) => !l.me);
      assert(me && me.at === '30%' && me.fill === '30%', 'my lane: ' + JSON.stringify(me));
      assert(her && !her.at && /لسه/.test(her.t), 'her lane: ' + JSON.stringify(her));
      await H.shot(a, 'mb-lanes');
      await closeAll(a);
      return JSON.stringify(lanes);
    });

    await step('A page only opened by someone else (سارة on p. 38, nothing read) moves her nowhere: «الورد N» says «لسه» with an empty bar, no chapter face, G.readTo 0', async () => {
      await b.evaluate((id) => window.A.D.saveProg(id, () => ({ last: 38 })), bookId);
      const bUid = await b.evaluate(() => window.A.S.me);
      await until(a, 'her last 38', ([id, u]) => (window.A.D.prog(id, u) || {}).last === 38, [bookId, bUid]);
      const to = await a.evaluate(([id, u]) => window.A.G.readTo(window.A.S.books.get(id), window.A.D.prog(id, u)), [bookId, bUid]);
      assert(to === 0, 'G.readTo for her: ' + to);
      // «مين وصل فين» › the current portion, from the book page
      await a.evaluate((id) => window.A.V.go('book-' + id), bookId);
      await a.waitForSelector('.bp-bar [data-act="book-who"]');
      await a.click('.bp-bar [data-act="book-who"]');
      await a.waitForSelector('.sheet-wrap [data-act="race-tab"][data-t="now"]', { timeout: 8000 });
      await a.click('.sheet-wrap [data-act="race-tab"][data-t="now"]');
      await a.waitForSelector('.sheet-wrap .rc-rows', { timeout: 8000 });
      const rows = await a.$$eval('.sheet-wrap .rc-rows .rc-row', (rs) => rs.map((r) => ({ me: r.classList.contains('me'), w: r.querySelector('.rc-mini i').style.width, t: r.querySelector('small').textContent.trim() })));
      const her = rows.find((r) => !r.me);
      assert(her && her.w === '0%' && /لسه/.test(her.t), 'her row: ' + JSON.stringify(rows));
      await H.shot(a, 'mb-now-row');
      await closeAll(a);
      // the chapters path (when the book has chapters): no face of hers anywhere
      await a.evaluate((id) => window.A.V.go('book-' + id, { tab: 'plan' }), bookId);
      await T(800);
      const ch = await a.$('.plan-views [data-v="ch"]');
      let faces = -1;
      if (ch) {
        await ch.click();
        await T(600);
        faces = await a.$$eval('.wch-avs .av', (x) => x.length);
        assert(faces === 0, 'faces on the chapters path: ' + faces);
      }
      await b.evaluate((id) => window.A.D.saveProg(id, () => ({ last: 1 })), bookId);
      return JSON.stringify(her) + ' · chapter faces ' + faces;
    });

    await step('«وقفت هنا» by hand on p. 21: pages 13–20 read, 4–5 done (outside); nothing from p. 21 on; «رجّعها» puts it back', async () => {
      await a.evaluate((id) => window.A.R.open(id, { page: 21 }), bookId);
      await readerReady(a);
      for (let i = 0; i < 10 && !(await a.$('.pg[data-p="21"] .pill-edge')); i++) {
        await a.evaluate(() => window.A.R.goTo(21));
        await T(600);
      }
      const pills = await a.$$('.pg[data-p="21"] .pill-edge');
      assert(pills.length, 'no «وقفت هنا» dots on p. 21');
      await a.evaluate(() => document.querySelector('.pg[data-p="21"] .pill-edge').click());
      await until(a, 'portions 4–5 done', ([id, w4, w5]) => { const p = window.A.D.prog(id) || {}; return !!(p.done && p.done[w4] && p.done[w5]); }, [bookId, ws[3].id, ws[4].id], 15000);
      const pr = await prog(a, bookId);
      const d = doneIds(pr);
      assert(d.length === 5 && !d.includes(ws[5].id), 'done: ' + JSON.stringify(d));
      assert(pr.doneO[ws[3].id] && pr.doneO[ws[4].id], 'outside: ' + JSON.stringify(pr.doneO));
      const after = (r) => (r || []).some((x) => x[1] >= 21);
      assert(!after(pr.outP) && !after(pr.doneP), 'pages from 21 on: ' + JSON.stringify({ outP: pr.outP, doneP: pr.doneP }));
      await a.waitForSelector('.sheet [data-act="out-undo"]', { timeout: 8000 });
      await H.shot(a, 'mb-place-marked');
      await a.evaluate(() => document.querySelector('.sheet [data-act="out-undo"]').click());
      await until(a, 'undone', ([id, w4]) => { const p = window.A.D.prog(id) || {}; return !(p.done && p.done[w4]); }, [bookId, ws[3].id], 10000);
      const back = await prog(a, bookId);
      assert(doneIds(back).length === 3 && !(back.outP || []).length, 'after «رجّعها»: ' + JSON.stringify({ d: doneIds(back), outP: back.outP }));
      await closeReader(a);
      await closeAll(a);
      return 'done ' + d.length + ', then back to ' + doneIds(back).length;
    });

    await step('A start with the circle at portion 6: «خلّصته» on 6 marks nothing before it; on 2 (read anyway) marks 1 too', async () => {
      // a new plan has no portion past yet, so a start chosen today would count from the first again (G.startOf: «بداية
      // جديدة»); a choice dated after the plan's days keeps the start at 6
      await b.evaluate(([id, w6]) => window.A.D.saveProg(id, () => ({ in: new Date().toISOString(), from: { k: 'join', w: w6.id, n: w6.n, at: '2099-01-01T00:00:00.000Z' } })), [bookId, ws[5]]);
      const s = await b.evaluate((id) => window.A.G.startOf(window.A.S.books.get(id)), bookId);
      assert(s.k === 'join' && s.i === 5, 'start: ' + JSON.stringify(s));
      await until(b, 'from saved', (id) => !!((window.A.D.prog(id) || {}).from), bookId);
      await b.evaluate(([id, w]) => window.A.V.markWird(id, w), [bookId, ws[5].id]);
      await until(b, '6 done', ([id, w]) => !!((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[5].id]);
      await T(1700); // one mark at a time per book
      let d = doneIds(await prog(b, bookId));
      assert(d.length === 1, 'after 6: ' + JSON.stringify(d));
      await closeAll(b);
      await b.evaluate(([id, w]) => window.A.V.markWird(id, w), [bookId, ws[1].id]);
      await until(b, '2 done', ([id, w]) => !!((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[1].id]);
      d = doneIds(await prog(b, bookId)).sort();
      assert(JSON.stringify(d) === JSON.stringify([ws[0].id, ws[1].id, ws[5].id].sort()), 'after 2: ' + JSON.stringify(d));
      await closeAll(b);
      return d.length + ' done';
    });

    await step('A start with the circle at portion 8: «وقفت هنا» on its first page (p. 29) marks nothing before it', async () => {
      await b.evaluate(([id, w8]) => window.A.D.saveProg(id, () => ({ from: { k: 'join', w: w8.id, n: w8.n, at: '2099-01-01T00:00:00.000Z' } })), [bookId, ws[7]]);
      await until(b, 'start at 8', (id) => window.A.G.startOf(window.A.S.books.get(id)).i === 7, bookId);
      const before = await prog(b, bookId);
      await b.evaluate((id) => window.A.R.open(id, { page: 29 }), bookId);
      await readerReady(b);
      for (let i = 0; i < 10 && !(await b.$('.pg[data-p="29"] .pill-edge')); i++) {
        await b.evaluate(() => window.A.R.goTo(29));
        await T(600);
      }
      await b.evaluate(() => document.querySelector('.pg[data-p="29"] .pill-edge').click());
      await until(b, 'place 29', (id) => ((window.A.S.priv.place || {})[id] || {}).p === 29, bookId);
      await T(1500);
      const after = await prog(b, bookId);
      assert(JSON.stringify(doneIds(after).sort()) === JSON.stringify(doneIds(before).sort()), 'marks: ' + JSON.stringify([doneIds(before), doneIds(after)]));
      assert(JSON.stringify(after.outP || []) === JSON.stringify(before.outP || []), 'outside pages: ' + JSON.stringify(after.outP));
      await closeReader(b);
      await closeAll(b);
      return 'still ' + doneIds(after).length + ' done';
    });

    await step('Today\'s button after an ordinary «خلّصته» on a portion\'s last page: the next page, «كمّل من ص ١٧» (owner, 2026-12-08), not back to ص ١٦', async () => {
      await T(1600);
      await a.evaluate(([id, w]) => window.A.V.markWird(id, w), [bookId, ws[3].id]);
      await until(a, '4 done', ([id, w]) => !!((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[3].id]);
      await closeAll(a);
      // closing the reader on the portion's last page: `last` and the place (saved by itself) on p. 16, after the mark
      await a.evaluate((id) => window.A.D.saveProg(id, () => ({ last: 16 })), bookId);
      await a.evaluate((id) => window.A.D.privUpdate((cur) => Object.assign(cur, { place: Object.assign({}, cur.place, { [id]: { p: 16, y: 0, at: new Date(Date.now() + 1000).toISOString(), manual: false } }) })), bookId);
      await until(a, 'place 16', (id) => ((window.A.S.priv.place || {})[id] || {}).p === 16, bookId);
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.hero .btn.cta[data-act="read"]');
      const hb = await a.$eval('.hero .btn.cta[data-act="read"]', (e) => ({ t: e.textContent.trim(), p: +e.dataset.p }));
      assert(hb.p === 17 && hb.t.includes('كمّل من ص ١٧'), 'Today: ' + JSON.stringify(hb));
      return hb.t;
    });

    await step('«رجّعها» takes back only what «وقفت هنا» marked: a mark made since (another device) stays', async () => {
      await a.evaluate((id) => window.A.R.open(id, { page: 25 }), bookId);
      await readerReady(a);
      for (let i = 0; i < 10 && !(await a.$('.pg[data-p="25"] .pill-edge')); i++) {
        await a.evaluate(() => window.A.R.goTo(25));
        await T(600);
      }
      await a.evaluate(() => document.querySelector('.pg[data-p="25"] .pill-edge').click());
      await until(a, '5–6 done', ([id, w5, w6]) => { const d = (window.A.D.prog(id) || {}).done || {}; return !!(d[w5] && d[w6]); }, [bookId, ws[4].id, ws[5].id], 15000);
      // portion 9 marked meanwhile (as another device would)
      await a.evaluate(([id, w]) => window.A.D.saveProg(id, (c) => ({ done: Object.assign({}, c.done, { [w.id]: new Date().toISOString() }), doneR: Object.assign({}, c.doneR, { [w.id]: [w.from, w.to] }), doneP: window.A.U.rangesAdd((c.doneP || []).concat([[w.from, w.to]]), []) })), [bookId, ws[8]]);
      await a.waitForSelector('.sheet [data-act="out-undo"]', { timeout: 8000 });
      await a.evaluate(() => document.querySelector('.sheet [data-act="out-undo"]').click());
      await until(a, 'undone', ([id, w5]) => !((window.A.D.prog(id) || {}).done || {})[w5], [bookId, ws[4].id], 10000);
      const pr = await prog(a, bookId);
      const d = doneIds(pr);
      assert(d.includes(ws[8].id) && !d.includes(ws[5].id) && d.includes(ws[3].id), 'after «رجّعها»: ' + JSON.stringify(d));
      assert((pr.doneP || []).some((r) => r[0] <= 33 && r[1] >= 36), 'portion 9 pages: ' + JSON.stringify(pr.doneP));
      // moving the line again in the same sitting doesn't mark them again
      await a.evaluate(() => { const e = document.querySelectorAll('.pg[data-p="25"] .pill-edge'); (e[3] || e[0]).click(); });
      await T(1500);
      assert(!((await prog(a, bookId)).done || {})[ws[4].id], 'marked again after «رجّعها»');
      // the line where I meant it, on p. 23: portion 5 and pp. 21–22; its own «رجّعها» takes back only that
      for (let i = 0; i < 10 && !(await a.$('.pg[data-p="23"] .pill-edge')); i++) {
        await a.evaluate(() => window.A.R.goTo(23));
        await T(600);
      }
      await a.evaluate(() => document.querySelector('.pg[data-p="23"] .pill-edge').click());
      await until(a, '5 done again', ([id, w5]) => !!((window.A.D.prog(id) || {}).done || {})[w5], [bookId, ws[4].id], 15000);
      const o23 = (await prog(a, bookId)).outP || [];
      assert(o23.some((r) => r[0] <= 21 && r[1] >= 22), 'pp. 21–22 outside: ' + JSON.stringify(o23));
      await a.waitForSelector('.sheet [data-act="out-undo"]', { timeout: 8000 });
      await a.evaluate(() => document.querySelector('.sheet [data-act="out-undo"]').click());
      await until(a, '5 taken back', ([id, w5]) => !((window.A.D.prog(id) || {}).done || {})[w5], [bookId, ws[4].id], 10000);
      const p2 = await prog(a, bookId);
      assert(doneIds(p2).includes(ws[8].id) && !(p2.outP || []).length, 'after the second «رجّعها»: ' + JSON.stringify({ d: doneIds(p2), outP: p2.outP }));
      await closeReader(a);
      await closeAll(a);
      return JSON.stringify(d);
    });

    await step('The reader\'s banner for an earlier portion needs it read: a page only opened at its end offers nothing', async () => {
      // سارة (start at 8) opens p. 12, the end of portion 3, before her start: nothing read there
      await b.evaluate((id) => window.A.R.open(id, { page: 12, read: true }), bookId); // reading there, not looking around (the banner never shows while looking)
      await readerReady(b);
      await T(1800);
      const banner = await b.evaluate(() => { const e = document.querySelector('#rd-prompt'); return e && !e.hidden ? e.textContent : ''; });
      assert(!/الورد ٣/.test(banner), 'banner: ' + banner);
      await closeReader(b);
      await closeAll(b);
      return banner || 'no banner';
    });

    await step('Several portions at once («علّم الأوراد ٧–٨ خلصوا»): the ones before them not marked yet go with them', async () => {
      await T(1600);
      await a.evaluate(([id, w7, w8]) => window.A.V.markWirds(id, [w7, w8]), [bookId, ws[6].id, ws[7].id]);
      await until(a, '5–8 done', ([id, ids]) => { const d = (window.A.D.prog(id) || {}).done || {}; return ids.every((x) => d[x]); }, [bookId, [ws[4].id, ws[5].id, ws[6].id, ws[7].id]], 10000);
      const pr = await prog(a, bookId);
      assert(pr.doneO[ws[4].id] && pr.doneO[ws[5].id], 'the ones before: outside marks ' + JSON.stringify(pr.doneO));
      await until(a, 'the celebration', () => [...document.querySelectorAll('.sheet.celebrate')].some((e) => /خلّصت/.test(e.textContent)));
      const said = await a.evaluate(() => [...document.querySelectorAll('.sheet.celebrate')].map((e) => e.textContent.replace(/\s+/g, ' ')).find((t) => /خلّصت/.test(t)));
      assert(/٤ أوراد/.test(said), 'celebration: ' + said);
      await closeAll(a);
      return said.slice(0, 60);
    });

    await step('On a phone that hasn\'t caught up (D.fresh false), «خلّصته» marks only its portion, and «وقفت هنا» marks nothing', async () => {
      // سارة (start at 8): 9 alone, not 8 before it
      await b.evaluate(() => { window.__fresh = window.A.D.fresh; window.A.D.fresh = () => false; });
      await b.evaluate(([id, w]) => window.A.V.markWird(id, w), [bookId, ws[8].id]);
      await until(b, '9 done', ([id, w]) => !!((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[8].id]);
      const d = doneIds(await prog(b, bookId));
      assert(!d.includes(ws[7].id), '8 marked from a stale copy: ' + JSON.stringify(d));
      await closeAll(b);
      // and a line on p. 38 (past portion 8, not marked) marks nothing on the stale copy either
      await b.evaluate((id) => window.A.R.open(id, { page: 38 }), bookId);
      await readerReady(b);
      for (let i = 0; i < 10 && !(await b.$('.pg[data-p="38"] .pill-edge')); i++) {
        await b.evaluate(() => window.A.R.goTo(38));
        await T(600);
      }
      await b.evaluate(() => { window.A.D.fresh = () => false; document.querySelector('.pg[data-p="38"] .pill-edge').click(); });
      await until(b, 'place 38', (id) => ((window.A.S.priv.place || {})[id] || {}).p === 38, bookId);
      await T(1500);
      const pr = await prog(b, bookId);
      assert(!(pr.done || {})[ws[7].id] && !(pr.outP || []).some((r) => r[1] >= 29), 'the line marked on a stale copy: ' + JSON.stringify({ d: doneIds(pr), outP: pr.outP }));
      await closeReader(b);
      await closeAll(b);
      await b.evaluate(() => { window.A.D.fresh = window.__fresh; });
      return JSON.stringify(d);
    });

    await step('The reader\'s banner for an earlier portion shows once it is read here: «وصلت لآخر الورد ٤!» (before سارة\'s start)', async () => {
      await b.evaluate((id) => window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd((c.seen || []).concat([[13, 16]]), []) })), bookId);
      await until(b, 'pp. 13–16 seen', (id) => window.A.U.rangesCountIn((window.A.D.prog(id) || {}).seen, 13, 16) === 4, bookId);
      await b.evaluate((id) => window.A.R.open(id, { page: 16, read: true }), bookId);
      await readerReady(b);
      await until(b, 'the banner', () => { const e = document.querySelector('#rd-prompt'); return !!e && !e.hidden && /الورد ٤/.test(e.textContent); }, null, 10000);
      const t = await b.$eval('#rd-prompt', (e) => e.textContent.replace(/\s+/g, ' ').trim());
      await closeReader(b);
      await closeAll(b);
      return t;
    });

    await step('«وقفت هنا» moved back asks about the pages after it: «لأ، شيلهم» takes them off (and the portions in them), «أيوه» keeps them', async () => {
      const line = async (pg) => {
        for (let i = 0; i < 10 && !(await a.$(`.pg[data-p="${pg}"] .pill-edge`)); i++) {
          await a.evaluate((q) => window.A.R.goTo(q), pg);
          await T(600);
        }
        await a.evaluate((q) => document.querySelector(`.pg[data-p="${q}"] .pill-edge`).click(), pg);
        await until(a, 'place ' + pg, ([id, q]) => ((window.A.S.priv.place || {})[id] || {}).p === q && !!(window.A.S.priv.place || {})[id].manual, [bookId, pg]);
      };
      const readIn = (lo, hi) => a.evaluate(([id, lo, hi]) => window.A.U.rangesCountIn(window.A.G.readRanges(window.A.S.books.get(id), window.A.D.prog(id)), lo, hi), [bookId, lo, hi]);
      await a.evaluate((id) => window.A.R.open(id, { page: 38 }), bookId);
      await readerReady(a);
      await line(38);
      await until(a, 'read to 37', ([id]) => window.A.U.rangesCountIn(window.A.G.readRanges(window.A.S.books.get(id), window.A.D.prog(id)), 1, 37) === 37, [bookId], 15000);
      await closeAll(a);
      // back to p. 22: the question; «لأ، شيلهم»
      await line(22);
      await askFor(a, 'drop');
      const q = await a.$eval('.unread-ask .out-qt', (e) => e.textContent.trim());
      assert(/٢٣/.test(q) && /٣٨/.test(q), 'question: ' + q);
      await H.shot(a, 'mb-unread-ask');
      await a.click('.unread-ask [data-un="drop"]');
      await until(a, 'unmarked', ([id, w]) => !((window.A.D.prog(id) || {}).done || {})[w], [bookId, ws[6].id], 10000);
      const pr = await prog(a, bookId);
      const d = doneIds(pr);
      assert((await readIn(23, 38)) === 0, 'pages 23–38 still read: ' + (await readIn(23, 38)));
      assert((await readIn(1, 22)) >= 21, 'pages before the line lost: ' + (await readIn(1, 22)));
      assert(!d.includes(ws[5].id) && !d.includes(ws[6].id) && d.includes(ws[4].id), 'done: ' + JSON.stringify(d));
      await closeAll(a);
      // again to 38, then back to 30: «أيوه، قريتهم» keeps 31–37
      await line(38);
      await until(a, 'read to 37 again', ([id]) => window.A.U.rangesCountIn(window.A.G.readRanges(window.A.S.books.get(id), window.A.D.prog(id)), 1, 37) === 37, [bookId], 15000);
      await closeAll(a);
      await line(30);
      await askFor(a, 'keep');
      await a.click('.unread-ask [data-un="keep"]');
      await T(1200);
      assert((await readIn(31, 37)) === 7, 'kept pages lost: ' + (await readIn(31, 37)));
      // a step back of one page asks nothing
      await line(29);
      await T(1200);
      assert(!(await a.$('.unread-ask')), 'asked for a one-page step');
      await closeReader(a);
      await closeAll(a);
      return q;
    });

    await step('Today\'s button goes on from my page, as inside the book (owner, 2026-12-08): marks before my place leave it; «خلّصته» at or after it moves it to the portion\'s end and Today goes on after it; a place on the portion\'s first page says «كمّل»; the widget and the book page say the same', async () => {
      await closeAll(a);
      await T(1600);
      const iso = (s) => new Date(Date.now() + s * 1000).toISOString();
      // «اللص والكلاب»: started with the circle at portion 8, read pp. 1–10 anyway, my place saved by itself on p. 10,
      // then portions 1–2 marked after it (one by itself, one by hand)
      const t0 = iso(-30), t1 = iso(-20), t2 = iso(-10);
      await a.evaluate(([id, ws, t0, t2]) => window.A.D.saveProg(id, () => ({
        from: { k: 'join', w: ws[7].id, n: ws[7].n, at: t0 },
        seen: [[1, 10]], last: 10, outP: [], finished: null,
        done: { [ws[0].id]: t2, [ws[1].id]: t2 }, doneA: { [ws[0].id]: 'b' + t2 },
        doneR: { [ws[0].id]: [ws[0].from, ws[0].to], [ws[1].id]: [ws[1].from, ws[1].to] }, doneP: [[ws[0].from, ws[1].to]],
      })), [bookId, ws, t0, t2]);
      await a.evaluate(([id, t1]) => window.A.D.privUpdate((cur) => Object.assign(cur, { place: Object.assign({}, cur.place, { [id]: { p: 10, y: 0.4, at: t1, manual: false } }) })), [bookId, t1]);
      await until(a, 'place 10, 2 done', ([id]) => ((window.A.S.priv.place || {})[id] || {}).p === 10 && Object.keys((window.A.D.prog(id) || {}).done || {}).length === 2, [bookId]);
      const look = async () => {
        await a.evaluate(() => window.A.V.go('home'));
        await a.waitForSelector('.hero .btn.cta[data-act="read"]');
        await T(300);
        const hb = await a.$eval('.hero .btn.cta[data-act="read"]', (e) => ({ t: e.textContent.trim(), p: +e.dataset.p }));
        const wd = await a.evaluate(() => { const d = window.A.Widget.data(); return { page: d.page, cta: d.cta }; });
        await a.evaluate((id) => window.A.V.go('book-' + id), bookId);
        await a.waitForSelector('.bp-actions [data-act="read"]');
        const bp = await a.$eval('.bp-actions [data-act="read"]', (e) => ({ t: e.textContent.trim(), p: +e.dataset.p }));
        return { hb, wd, bp };
      };
      const same = (r, p, pa) => {
        assert(r.hb.p === p && r.hb.t.includes('كمّل من ص ' + pa), 'Today: ' + JSON.stringify(r));
        assert(r.wd.page === p && r.wd.cta === 'كمّل', 'widget: ' + JSON.stringify(r));
        assert(r.bp.p === p && r.bp.t.includes('كمّل من ص ' + pa), 'book page: ' + JSON.stringify(r));
      };
      const r1 = await look();
      same(r1, 10, '١٠');
      // opening it and closing leaves my place where it was (the wrong button used to overwrite it with the portion's start)
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.hero .btn.cta[data-act="read"]');
      await a.click('.hero .btn.cta[data-act="read"]');
      await readerReady(a);
      await T(800);
      await closeReader(a);
      await T(600);
      const pl = await a.evaluate((id) => ((window.A.S.priv.place || {})[id] || {}).p, bookId);
      assert(pl === 10, 'place after opening from Today: ' + pl);
      // «خلّصته» on portion 3 (9–12, holds my place): the place moves to 12, Today goes on at 13
      await closeAll(a);
      await T(1600);
      await a.evaluate(([id, w]) => window.A.V.markWird(id, w), [bookId, ws[2].id]);
      await until(a, 'place 12', (id) => ((window.A.S.priv.place || {})[id] || {}).p === 12, bookId);
      await closeAll(a);
      const r2 = await look();
      same(r2, 13, '١٣');
      // a place put by hand on the current portion's first page: «كمّل من ص N» there, not «يلا نقرأ»
      const w0 = await a.evaluate((id) => { const w = window.A.G.myCurrent(window.A.S.books.get(id)); return w && w.from; }, bookId);
      await a.evaluate(([id, p]) => window.A.D.privUpdate((cur) => Object.assign(cur, { place: Object.assign({}, cur.place, { [id]: { p, y: 0.2, at: new Date().toISOString(), manual: true } }) })), [bookId, w0]);
      await a.evaluate(([id, p]) => window.A.D.saveProg(id, (c) => ({ last: p, seen: window.A.U.rangesAdd((c.seen || []).concat([[p, p]]), []) })), [bookId, w0]);
      await until(a, 'place on the first page', ([id, p]) => ((window.A.S.priv.place || {})[id] || {}).p === p, [bookId, w0]);
      const r3 = await look();
      same(r3, w0, String(w0).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]));
      await closeAll(a);
      return `p. 10 → 13 after «خلّصته» → p. ${w0} by hand; Today, the widget and the book page agree`;
    });

    await step('«خلّصته» by mistake, then taken off: my place goes back where it was (its line too), here and on the server; one moved on since stays; two marks deep', async () => {
      await closeAll(a);
      await T(1600);
      const confirm0 = await a.evaluate(() => { window.__confirm0 = window.A.V.confirm; window.A.V.confirm = async () => true; return true; });
      const iso = (s) => new Date(Date.now() + s * 1000).toISOString();
      const place = () => a.evaluate((id) => JSON.parse(JSON.stringify(((window.A.S.priv && window.A.S.priv.place) || {})[id] || null)), bookId);
      const onServer = async () => {
        const me = await a.evaluate(() => window.A.S.me);
        const pv = ((await env.fake.sql(`select data from public.docs where col = $1 and id = 'priv' and not deleted`, ['data/users/' + me]))[0] || {}).data || {};
        return (pv.place || {})[bookId] || null;
      };
      const setPlace = (v) => a.evaluate(([id, v]) => window.A.D.privUpdate((cur) => { const place = Object.assign({}, cur.place); if (v) place[id] = v; else delete place[id]; return Object.assign(cur, { place }); }), [bookId, v]);
      const mark = async (w, to) => {
        await T(1600);
        await a.evaluate(([id, w]) => window.A.V.markWird(id, w), [bookId, w.id]);
        await until(a, 'place ' + to, ([id, to]) => ((window.A.S.priv.place || {})[id] || {}).p === to, [bookId, to]);
        await closeAll(a);
      };
      const unmark = async (w) => {
        await a.evaluate(([id, w]) => window.A.V.unmarkWird(id, w), [bookId, w.id]);
        await until(a, w.n + ' not done', ([id, w]) => !((window.A.D.prog(id) || {}).done || {})[w], [bookId, w.id]);
        await T(800);
      };
      const today = async () => {
        await a.evaluate(() => window.A.V.go('home'));
        await a.waitForSelector('.hero .btn.cta[data-act="read"]');
        await T(300);
        return a.$eval('.hero .btn.cta[data-act="read"]', (e) => ({ t: e.textContent.trim(), p: +e.dataset.p }));
      };
      try {
        // portions 1–6 (pp. 1–24) done, pp. 1–25 read, my place on p. 25 a little down the page (saved by itself)
        const t0 = iso(-60);
        await a.evaluate(([id, ws, t0]) => window.A.D.saveProg(id, () => ({
          from: null, seen: [[1, 25]], last: 25, outP: [], finished: null, doneA: {}, doneO: {}, autoOff: {},
          done: Object.fromEntries(ws.slice(0, 6).map((w) => [w.id, t0])), doneR: Object.fromEntries(ws.slice(0, 6).map((w) => [w.id, [w.from, w.to]])), doneP: [[1, 24]],
        })), [bookId, ws, t0]);
        const p25 = { p: 25, y: 0.4, at: iso(-30), manual: false };
        await setPlace(p25);
        await until(a, 'place 25', (id) => ((window.A.S.priv.place || {})[id] || {}).p === 25, bookId);
        // 1) «خلّصته» on portion 8 (29–32) by mistake: portion 7 goes with it, my place to 32, Today «كمّل من ص ٣٣»
        await mark(ws[7], 32);
        const m1 = await place();
        assert(m1.mk === 1 && m1.was && m1.was.p === 25 && m1.was.y === 0.4, 'the mark\'s place: ' + JSON.stringify(m1));
        let hb = await today();
        assert(hb.p === 33, 'Today after the mark: ' + JSON.stringify(hb));
        // taken off: the place is 25 again with its line, here and on the server; Today «كمّل من ص ٢٥»
        await unmark(ws[7]);
        await until(a, 'place 25 again', (id) => ((window.A.S.priv.place || {})[id] || {}).p === 25, bookId);
        const u1 = await place();
        assert(u1.y === 0.4 && !u1.mk && !('was' in u1) && u1.manual === false, 'put back: ' + JSON.stringify(u1));
        await T(1500);
        const s1 = await onServer();
        assert(s1 && s1.p === 25 && s1.y === 0.4 && !s1.mk && !s1.was, 'on the server: ' + JSON.stringify(s1));
        hb = await today();
        assert(hb.p === 25 && hb.t.includes('كمّل من ص ٢٥'), 'Today after taking it off: ' + JSON.stringify(hb));
        // 2) two marks deep: «خلّصته» on 8 (→ 32), then 9 (33–36, → 36); off 9 → 32, off 8 → 25
        await mark(ws[7], 32);
        await mark(ws[8], 36);
        await unmark(ws[8]);
        await until(a, 'place 32 again', (id) => ((window.A.S.priv.place || {})[id] || {}).p === 32, bookId);
        await unmark(ws[7]);
        await until(a, 'place 25 again', (id) => ((window.A.S.priv.place || {})[id] || {}).p === 25, bookId);
        const u2 = await place();
        assert(u2.y === 0.4 && !u2.mk, 'two deep: ' + JSON.stringify(u2));
        // 3) no place saved before the mark (only `last` 25): taking it off removes the mark's place, so G.myPlace is 25
        await setPlace(null);
        await until(a, 'no place', (id) => !((window.A.S.priv.place || {})[id]), bookId);
        await mark(ws[7], 32);
        assert((await place()).was === 0, 'was 0: ' + JSON.stringify(await place()));
        await unmark(ws[7]);
        await until(a, 'the place gone', (id) => !((window.A.S.priv.place || {})[id]), bookId);
        const mp = await a.evaluate((id) => window.A.G.myPlace(id), bookId);
        assert(mp === 25, 'G.myPlace with no place: ' + mp);
        // 4) the place moved on since the mark (by hand on p. 34): taking the mark off leaves it
        await mark(ws[7], 32);
        await setPlace({ p: 34, y: 0.2, at: iso(0), manual: true });
        await until(a, 'place 34', (id) => ((window.A.S.priv.place || {})[id] || {}).p === 34, bookId);
        await unmark(ws[7]);
        await T(800);
        const u4 = await place();
        assert(u4.p === 34 && u4.manual, 'moved on since: ' + JSON.stringify(u4));
        return 'p. 25 → 32 → back to 25 (y 0.4, server too); 32 → 36 → 32 → 25; no place → none (G.myPlace 25); moved on to 34 → stays';
      } finally {
        if (confirm0) await a.evaluate(() => { window.A.V.confirm = window.__confirm0; });
        await closeAll(a);
      }
    });

    const errs = [...(a ? a.__errors : []), ...(b ? b.__errors : [])].filter((x) => !/favicon|Failed to load resource: the server responded with a status of 404/.test(x));
    await step('No page errors', async () => assert(!errs.length, errs.slice(0, 5).join('\n')));
  } catch (e) {
    console.log('ERROR', e && e.stack);
    results.push('FAIL');
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fails = results.filter((r) => r === 'FAIL').length;
  console.log(`\n==== ${results.length - fails} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
