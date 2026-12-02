#!/usr/bin/env node
/*
 * «خط إيدي يبان للحلقة»: my free-hand ink shared with the circle (ink.js / ink-ui.js, spec
 * .ui-climb/notes39/ink-share/spec.md). Two members on phones (412×915, touch) against the fake Supabase, a 4-page
 * Arabic book made on the spot (mocks/heads-book.js).
 *
 * A new page shares by default: the private page gets sh: 1 and its copy appears in col 'ink'
 * (<uid>~<book>~<page>), which the second member's app reads; the pill in «⋯ كمان» flips the page to «ليا بس» (sh: 0,
 * the copy goes) and sets the default for new pages; sh: 0 survives later saves; an emptied page takes its copy down;
 * the one-time step shares old pages (no sh key) and never one made private by hand, waits while the pen is on, and
 * «خلّيه ليا بس» puts back exactly those pages («تمام» keeps them); a private book never shares; offline drawing
 * mirrors when the connection is back; the guard (another member cannot write or change a copy in my name, an admin
 * can take it down); the pill in the strip on a tablet and in the rail sideways.
 *
 *   node tests/e2e/ink-share.js     → tests/e2e/shots/ink-share-*.png (and $PICS/ when set)
 */
'use strict';
const os = require('os');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const H = require('./harness');
const Book = require('./mocks/heads-book');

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
async function untilNode(what, fn, timeout = 10000) {
  const t0 = Date.now();
  let last;
  while (Date.now() - t0 < timeout) {
    last = await fn();
    if (last) return last;
    await T(200);
  }
  throw new Error('timed out waiting for: ' + what);
}
const PICS = process.env.PICS || '';
async function shot(p, name, keepToasts) {
  if (!keepToasts) await p.addStyleTag({ content: '#toasts { visibility: hidden !important; }' });
  await T(350);
  const f = await H.shot(p, 'ink-share-' + name);
  if (PICS) {
    fs.mkdirSync(PICS, { recursive: true });
    fs.copyFileSync(f, path.join(PICS, name + '.png'));
  }
  return f;
}
const closeAll = async (p) => {
  await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
  await T(300);
};

/* ---- touch (CDP), like ink.js ---- */
async function touchDrag(cdp, pts, stepMs = 16) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts[0] });
  for (let i = 1; i < pts.length; i++) {
    await T(stepMs);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts[i] });
  }
  await T(stepMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const ovBox = (p, page) => p.$eval(`.pg-ov[data-p="${page}"]`, (e) => {
  const r = e.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
});
/** A zigzag pen stroke on page `page` at (fx, fy), in page fractions (the page is brought into view first). */
async function zig(p, page, fx, fy) {
  await p.evaluate(([pg, y]) => window.A.R.goToY(pg, Math.max(0, y - 0.15)), [page, fy]);
  await T(600);
  const b = await ovBox(p, page);
  const pts = [];
  for (let i = 0; i <= 10; i++) pts.push([{ x: b.x + b.w * (fx + i * 0.02), y: b.y + b.h * (fy + (i % 2 ? 0.02 : 0)), id: 1 }]);
  await touchDrag(p.__cdp, pts);
  await T(200);
}
async function pen(p, wantOn) {
  await p.evaluate((want) => {
    const rd = document.querySelector('.rd');
    if ((rd.dataset.mode === 'ink') === want) return;
    const b = document.createElement('button');
    b.dataset.act = 'tool';
    b.dataset.tool = 'ink';
    b.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0';
    rd.appendChild(b);
    b.click();
    b.remove();
  }, wantOn);
  await until(p, 'pen ' + (wantOn ? 'on' : 'off'), (w) => document.querySelector('.rd').dataset.mode === (w ? 'ink' : 'none'), wantOn);
  await T(450);
}
async function openBook(p, bookId, page = 1) {
  await p.evaluate(([id, pg]) => window.A.R.open(id, { page: pg }), [bookId, page]);
  await p.waitForSelector(`.pg[data-p="${page}"] canvas`, { timeout: 20000 });
  await T(1200);
}
const closeBook = async (p) => {
  await p.evaluate(() => window.A.R.isOpen() && window.A.R.close());
  await T(400);
};
const flush = (p) => p.evaluate(() => window.A.Ink.flush());

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const vp = { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
  let a, b, bookId, me, bUid, cid;
  const sql = (q, args) => env.fake.sql(q, args);
  const copyRow = async (page, book = bookId) => (await sql("select data, deleted from public.docs where col = 'ink' and id = $1", [`${me}~${book}~${page}`]))[0] || null;
  const privRow = async (page, book = bookId) => (await sql('select data, deleted from public.docs where col = $1 and id = $2', [`data/users/${me}/my/ink`, `${book}~${page}`]))[0] || null;
  const live = (r) => !!(r && !r.deleted);
  const bSees = (page, want) => until(b, `B ${want ? 'sees' : 'no longer sees'} page ${page}`, ([id, w]) => window.A.S.ink.has(id) === w, [`${me}~${bookId}~${page}`, want], 12000);
  try {
    await step('A circle, a 4-page Arabic book, a second member', async () => {
      const PDF = path.join(os.tmpdir(), 'naqra-ink-share-test.pdf');
      await Book.make(browser, PDF);
      const A0 = await H.newUser(browser, env, 'insa@test.local', vp);
      a = A0.page;
      await a.fill('#cn-name', 'حلقة الخط');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'محمود');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.fill('#ab-title', 'الخلافة الراشدة').catch(() => {});
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '3');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length), null, { timeout: 20000 });
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      me = await a.evaluate(() => window.A.S.me);
      cid = await a.evaluate(() => window.A.P.circle().id);
      await a.evaluate(() => {
        const U = window.A.U;
        U.store.set('rdFocusOffered', U.today());
        U.store.set('rdOrientAsk', false);
        U.store.set('rdSizeHint', true);
        // a member who has used the pen before this update: the first-time tips have had their turns
        U.store.set('inkPrefs', { tips: { fingers: 9, hold: 9, mouse: 9, stylus: 9 } });
      });
      await closeAll(a);
      a.__cdp = await a.context().newCDPSession(a);
      const code = (await sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B0 = await H.newUser(browser, env, 'insb@test.local', Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, vp));
      b = B0.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await b.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      bUid = await b.evaluate(() => window.A.S.me);
      await until(a, 'two members', () => window.A.S.members.size === 2);
      await closeAll(b);
      // nothing from before here: the one-time step ran and found nothing to move
      await until(a, 'the step ran', (k) => !!window.A.U.store.get(k, null), `inkShareMig:${cid}:${me}`);
      assert(!(await a.evaluate(() => window.A.Ink.oldAsk().length)), 'something to ask about');
      return `book ${bookId}`;
    });

    await step('The pen opens: the one-time tip over «⋯» (the pill is in «⋯ كمان» on a phone), the mark says «الحلقة»', async () => {
      await openBook(a, bookId, 1);
      await pen(a, true);
      await until(a, 'the share tip', () => window.A.InkUI._state().stip, null, 3000);
      const s = await a.evaluate(() => window.A.InkUI._state());
      assert(s.fit === 's' && s.share.can && s.share.on, JSON.stringify(s));
      assert(!s.tip, 'another tip too: ' + s.tip);
      assert(!(await a.$('#rd-ink [data-ink="share"]')), 'a pill in the phone strip');
      assert(await a.$('#rd-ink [data-ink="more"] .ink-shm.shared'), 'no mark on «⋯»');
      const txt = await a.textContent('.ink-stip');
      assert(/بيبان للحلقة/.test(txt) && /دوس هنا/.test(txt), txt);
      // the tip points at «⋯»: its arrow is over it
      const g = await a.evaluate(() => {
        const m = document.querySelector('#rd-ink [data-ink="more"]').getBoundingClientRect();
        const ar = document.querySelector('.ink-stip .ink-arrow').getBoundingClientRect();
        const t = document.querySelector('.ink-stip').getBoundingClientRect();
        return { dx: Math.abs(ar.left + ar.width / 2 - (m.left + m.width / 2)), above: t.bottom <= m.top, inside: t.left >= 0 && t.right <= innerWidth };
      });
      assert(g.dx < 12 && g.above && g.inside, 'tip place ' + JSON.stringify(g));
      await shot(a, '1-tip-412');
      assert(await a.evaluate(() => window.A.U.store.get('inkShareTip', false)), 'the tip is not marked as seen');
      // a tap on the tip opens «⋯ كمان» with the row
      await a.click('.ink-stip');
      await until(a, 'the more card', () => window.A.InkUI.cardOpen() === 'more');
      assert(await a.$('.ink-card .ink-shr [data-ink="share"].shared'), 'no row in the card');
      await a.keyboard.press('Escape');
      await T(300);
      await shot(a, '2-strip-412');
      // once only
      await pen(a, false);
      await pen(a, true);
      await T(500);
      assert(!(await a.evaluate(() => window.A.InkUI._state().stip)), 'the tip came again');
    });

    await step('A new page shares by default: sh: 1 on my page, its copy in col ink (by me, no sh), and the second member reads it', async () => {
      await zig(a, 1, 0.3, 0.4);
      await flush(a);
      const pr = await untilNode('my page saved', async () => { const r = await privRow(1); return r && r.data.s && r.data.s.length === 1 && r; });
      assert(pr.data.sh === 1, 'private sh ' + JSON.stringify(pr.data.sh));
      const cp = await untilNode('the copy', async () => { const r = await copyRow(1); return live(r) && r; });
      assert(cp.data.by === me && cp.data.b === bookId && cp.data.page === 1 && cp.data.v === 1 && cp.data.s.length === 1 && !('sh' in cp.data), 'copy ' + JSON.stringify(Object.assign({}, cp.data, { th: !!cp.data.th })));
      assert(cp.data.s[0].i === pr.data.s[0].i && cp.data.ar === pr.data.ar && cp.data.at === pr.data.at, 'the copy differs from my page');
      await bSees(1, true);
      const seen = await b.evaluate((id) => { const d = window.A.S.ink.get(id); return { by: d.by, n: d.s.length, page: d.page }; }, `${me}~${bookId}~1`);
      assert(seen.by === me && seen.n === 1 && seen.page === 1, JSON.stringify(seen));
      assert(await a.evaluate((b) => window.A.Ink.isShared(b, 1) && window.A.Ink.shareCount(b) === 1, bookId), 'isShared / shareCount');
      // a second stroke on the page: the copy follows
      await zig(a, 1, 0.3, 0.6);
      await flush(a);
      await untilNode('the copy follows', async () => { const r = await copyRow(1); return live(r) && r.data.s.length === 2; });
      return `copy ${me.slice(0, 6)}…~${bookId}~1${cp.data.th ? ' with its picture' : ''}`;
    });

    await step('«⋯ كمان»: the row «مين يشوف خطك…» with the pill; a tap → «ليا بس»: sh: 0, the copy goes, the toast, the default for new pages', async () => {
      await a.click('#rd-ink [data-ink="more"]');
      await until(a, 'the more card', () => window.A.InkUI.cardOpen() === 'more');
      const row = await a.evaluate(() => {
        const r = document.querySelector('.ink-card .ink-shr');
        const p = r.querySelector('[data-ink="share"]').getBoundingClientRect();
        return { t: r.textContent, h: p.height, w: p.width, first: r === document.querySelector('.ink-card .ink-col').firstElementChild };
      });
      assert(/مين يشوف خطك/.test(row.t) && /الحلقة/.test(row.t) && row.h >= 43.5 && row.w >= 44 && row.first, JSON.stringify(row));
      await shot(a, '3-more-row-412');
      await a.click('.ink-card [data-ink="share"]');
      await until(a, 'the toast', () => /بقت ليك بس/.test(document.querySelector('#toasts') ? document.querySelector('#toasts').textContent : ''), null, 4000);
      await until(a, 'the pill flips', () => !!document.querySelector('.ink-card [data-ink="share"].mine'));
      assert(/ليا بس/.test(await a.textContent('.ink-card [data-ink="share"]')), 'pill word');
      assert(await a.$('#rd-ink [data-ink="more"] .ink-shm.mine'), 'the mark on «⋯» did not follow');
      await shot(a, '4-more-row-mine-412', true);
      await untilNode('sh: 0 on my page', async () => { const r = await privRow(1); return r.data.sh === 0; });
      await untilNode('the copy goes', async () => { const r = await copyRow(1); return r && r.deleted; });
      await bSees(1, false);
      const pref = await a.evaluate(() => [window.A.Ink.sharePref(), window.A.U.store.get('inkShare', null)]);
      assert(pref[0] === false && pref[1] === false, 'default ' + pref);
      await a.keyboard.press('Escape');
      await T(300);
    });

    await step('sh: 0 survives a later save; a new page takes the default («ليا بس» now); flipping it back writes its copy', async () => {
      await zig(a, 1, 0.5, 0.75);
      await flush(a);
      await untilNode('saved', async () => { const r = await privRow(1); return r.data.s.length === 3; });
      assert((await privRow(1)).data.sh === 0, 'sh changed');
      assert(!live(await copyRow(1)), 'a copy came back');
      await zig(a, 2, 0.3, 0.3);
      await flush(a);
      const p2 = await untilNode('page 2', async () => { const r = await privRow(2); return live(r) && r; });
      assert(p2.data.sh === 0, 'page 2 sh ' + p2.data.sh);
      assert(!(await copyRow(2)), 'page 2 shared');
      // the page in view is 2: its pill says «ليا بس»; a tap shares it and the default goes back to «الحلقة»
      const st = await a.evaluate(() => window.A.InkUI._state().share);
      assert(st.p === 2 && !st.on, 'pill state ' + JSON.stringify(st));
      await a.click('#rd-ink [data-ink="more"]');
      await a.click('.ink-card [data-ink="share"]');
      await untilNode('page 2 copy', async () => live(await copyRow(2)));
      assert((await privRow(2)).data.sh === 1 && (await a.evaluate(() => window.A.Ink.sharePref())), 'page 2 / default');
      await a.keyboard.press('Escape');
      await bSees(2, true);
    });

    await step('A page emptied (undo) takes its copy down with it', async () => {
      await a.evaluate(() => window.A.Ink.undo());
      await flush(a);
      await untilNode('page 2 deleted', async () => { const r = await privRow(2); return r && r.deleted; });
      await untilNode('page 2 copy deleted', async () => { const r = await copyRow(2); return r && r.deleted; });
      await bSees(2, false);
      await pen(a, false);
      await closeBook(a);
    });

    await step('Ink from before: the one-time step shares pages with no sh (never one made private by hand, never a private book), and waits while the pen is on', async () => {
      // page 1 shared again by hand (it is mine and must stay shared after «خلّيه ليا بس»)
      await a.evaluate((b) => window.A.Ink.setShared(b, 1, true), bookId);
      await untilNode('page 1 copy', async () => live(await copyRow(1)));
      // ink saved before this update: no sh at all (pages 2 and 3), one made private by hand (page 4), a private book
      await a.evaluate(async (bookId) => {
        const { D, S, U } = window.A;
        const path = (b, p) => `data/users/${S.me}/my/ink/${b}~${p}`;
        const at = U.nowIso();
        const it = (i, y) => [{ t: 'pen', i, c: 'r', w: 42, p: [2000, y, 3000, y + 300, 4000, y, 5000, y + 300] }];
        const bk = Object.assign({}, S.books.get(bookId)); // the same file, as a book of my own
        delete bk.id;
        delete bk.wirds;
        bk.title = 'كراسة قديمة';
        await D.set(D.myBookPath('my-old'), bk);
        await D.set(path(bookId, 2), { b: bookId, page: 2, by: S.me, at, v: 1, ar: 1414, s: it('o2', 3000) });
        await D.set(path(bookId, 3), { b: bookId, page: 3, by: S.me, at: Date.now() - 86400000, v: 1, ar: 1414, s: it('o3', 5000) });
        await D.set(path(bookId, 4), { b: bookId, page: 4, by: S.me, at, v: 1, ar: 1414, sh: 0, s: it('o4', 2000) });
        await D.set(path('my-old', 1), { b: 'my-old', page: 1, by: S.me, at, v: 1, ar: 1414, s: it('m1', 2000) });
      }, bookId);
      await until(a, 'seeded', (b) => ['~2', '~3', '~4'].every((k) => window.A.S.myInk.has(b + k)) && window.A.S.myInk.has('my-old~1') && window.A.D.book('my-old'), bookId);
      await T(5000); // page 2's editing copy (emptied above) is older than 5 s: the server's page is the one that counts
      // the pen on: the step runs, the sheet waits
      await openBook(a, bookId, 1);
      await pen(a, true);
      const keys = await a.evaluate((k) => {
        window.A.U.store.del(k);
        return window.A.Ink.shareOld();
      }, `inkShareMig:${cid}:${me}`);
      assert(JSON.stringify(keys.sort()) === JSON.stringify([`${bookId}~2`, `${bookId}~3`]), 'moved ' + JSON.stringify(keys));
      assert(await a.evaluate((k) => !!window.A.U.store.get(k, null), `inkShareMig:${cid}:${me}`), 'flag not set');
      assert((await a.evaluate(() => window.A.Ink.shareOld())) === null, 'ran twice');
      await untilNode('copies of 2 and 3', async () => live(await copyRow(2)) && live(await copyRow(3)));
      assert((await privRow(2)).data.sh === 1 && (await privRow(3)).data.sh === 1, 'sh on the old pages');
      assert(typeof (await copyRow(3)).data.at === 'string', 'an old number time went out as a number');
      assert((await privRow(4)).data.sh === 0 && !(await copyRow(4)), 'page 4 (private by hand) was touched');
      assert(!(await sql("select id from public.docs where col = 'ink' and id like '%my-old%'")).length, 'a private book shared');
      assert(!('sh' in (await privRow(1, 'my-old')).data), 'the private book page got sh');
      await T(1500);
      assert(!(await a.$('.sheet.ink-old')), 'the sheet opened over the pen');
      await bSees(3, true);
      await pen(a, false);
      await T(1200);
      assert(!(await a.$('.sheet.ink-old')), 'the sheet opened over the reader');
      await closeBook(a);
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.sheet.ink-old', { timeout: 8000 });
      await T(500);
      const t = await a.textContent('.sheet.ink-old');
      assert(/خطك اللي رسمته قبل كده بقى بيبان للحلقة زي الملاحظات/.test(t) && /صفحتين/.test(t), t);
      assert(await a.$('.sheet.ink-old [data-ink-old="ok"]') && await a.$('.sheet.ink-old [data-ink-old="mine"]'), 'buttons');
      await shot(a, '5-old-sheet-412');
    });

    await step('«خلّيه ليا بس» puts exactly those pages back (sh: 0, copies gone); page 1 shared before stays shared', async () => {
      await a.click('.sheet.ink-old [data-ink-old="mine"]');
      await until(a, 'closed', () => !document.querySelector('.sheet.ink-old'));
      await untilNode('back to me', async () => (await privRow(2)).data.sh === 0 && (await privRow(3)).data.sh === 0);
      await untilNode('copies gone', async () => { const [c2, c3] = [await copyRow(2), await copyRow(3)]; return c2.deleted && c3.deleted; });
      assert(live(await copyRow(1)) && (await privRow(1)).data.sh === 1, 'page 1 changed');
      assert((await privRow(4)).data.sh === 0, 'page 4');
      assert(!(await a.evaluate(() => window.A.Ink.oldAsk().length)), 'still asking');
      await bSees(3, false);
    });

    await step('«تمام» keeps them with the circle (dark)', async () => {
      await a.evaluate(() => {
        window.A.U.store.set('theme', 'dark');
        window.A.V.applyTheme();
      });
      await a.evaluate(async (bookId) => {
        const { D, S, U } = window.A;
        await D.set(`data/users/${S.me}/my/ink/${bookId}~2`, { b: bookId, page: 2, by: S.me, at: U.nowIso(), v: 1, ar: 1414, s: [{ t: 'pen', i: 'o2', c: 'r', w: 42, p: [2000, 3000, 3000, 3300, 4000, 3000] }] });
      }, bookId);
      await until(a, 'page 2 without sh', (b) => { const d = window.A.S.myInk.get(b + '~2'); return d && !('sh' in d); }, bookId);
      await T(5200); // past the editing copy's 5 s
      const keys = await a.evaluate((k) => {
        window.A.U.store.del(k);
        return window.A.Ink.shareOld();
      }, `inkShareMig:${cid}:${me}`);
      assert(keys.length === 1 && keys[0] === `${bookId}~2`, 'moved ' + JSON.stringify(keys));
      await a.waitForSelector('.sheet.ink-old', { timeout: 8000 });
      assert(/صفحة واحدة/.test(await a.textContent('.sheet.ink-old')), 'count');
      await shot(a, '6-old-sheet-412-dark');
      await a.click('.sheet.ink-old [data-ink-old="ok"]');
      await until(a, 'closed', () => !document.querySelector('.sheet.ink-old'));
      await T(800);
      assert((await privRow(2)).data.sh === 1 && live(await copyRow(2)), 'page 2 not kept shared');
      await a.evaluate(() => {
        window.A.U.store.set('theme', 'light');
        window.A.V.applyTheme();
      });
    });

    await step('A private book never shares: no pill, no mark, no sh, nothing in col ink; setShared says no', async () => {
      await openBook(a, 'my-old', 1);
      await pen(a, true);
      const s = await a.evaluate(() => window.A.InkUI._state().share);
      assert(!s.can, JSON.stringify(s));
      assert(!(await a.$('#rd-ink [data-ink="share"], #rd-ink .ink-shm')), 'a pill or a mark');
      await a.click('#rd-ink [data-ink="more"]');
      await until(a, 'the more card', () => window.A.InkUI.cardOpen() === 'more');
      assert(!(await a.$('.ink-card .ink-shr')), 'the row in a private book');
      await a.keyboard.press('Escape');
      await zig(a, 2, 0.3, 0.3);
      await flush(a);
      const r = await untilNode('saved', async () => { const x = await privRow(2, 'my-old'); return live(x) && x; });
      assert(!('sh' in r.data), 'sh on a private book page');
      assert((await a.evaluate(() => window.A.Ink.setShared('my-old', 2, true))) === false, 'setShared on a private book');
      assert(!(await a.evaluate(() => window.A.Ink.shareable('my-old'))), 'shareable');
      await T(600);
      assert(!(await sql("select id from public.docs where col = 'ink' and id like '%my-old%'")).length, 'shared a private book');
      await pen(a, false);
      await closeBook(a);
    });

    await step('Offline: the page waits on the phone with its sh, and its copy goes out with it when the connection is back', async () => {
      await openBook(a, bookId, 1);
      await pen(a, true);
      const n0 = (await copyRow(1)).data.s.length;
      await a.context().setOffline(true);
      await a.evaluate(() => window.dispatchEvent(new Event('offline')));
      await zig(a, 1, 0.55, 0.3);
      await flush(a);
      await T(600);
      const obx = await a.evaluate(() => window.A.U.store.get(window.A.Ink._obx(), {}));
      const w = obx[`${bookId}~1`];
      assert(w && w.sh === 1 && w.s.length === n0 + 1, 'waiting ' + JSON.stringify(w && { sh: w.sh, n: w.s.length }));
      assert((await copyRow(1)).data.s.length === n0, 'the copy changed offline');
      await a.context().setOffline(false);
      await a.evaluate(() => window.dispatchEvent(new Event('online')));
      await untilNode('the copy caught up', async () => (await copyRow(1)).data.s.length === n0 + 1, 15000);
      await until(a, 'the outbox empty', () => !Object.keys(window.A.U.store.get(window.A.Ink._obx(), {})).length, null, 10000);
      await until(b, 'B sees the new stroke', ([id, n]) => { const d = window.A.S.ink.get(id); return d && d.s.length === n; }, [`${me}~${bookId}~1`, n0 + 1], 12000);
      await pen(a, false);
      await closeBook(a);
    });

    await step('The guard: another member cannot write or change a copy in my name; made an admin, they can take it down', async () => {
      const tryIt = (fn, arg) => b.evaluate(([src, x]) => (0, eval)(src)(x).then(() => 'ok', (e) => 'refused:' + ((e && e.code) || e)), [String(fn), arg]);
      const body = { b: bookId, page: 1, by: me, at: new Date().toISOString(), v: 1, ar: 1414, s: [] };
      const r1 = await tryIt((x) => window.A.D.set(`ink/${x.me}~${x.b}~1`, x.body), { me, b: bookId, body });
      const r2 = await tryIt((x) => window.A.D.set(`ink/${x.me}~${x.b}~7`, Object.assign({}, x.body, { page: 7, by: window.A.S.me })), { me, b: bookId, body });
      const r3 = await tryIt((x) => window.A.D.update(`ink/${x.me}~${x.b}~1`, { s: [] }), { me, b: bookId });
      const r4 = await tryIt((x) => window.A.D.set(`ink/${window.A.S.me}~${x.b}~7`, Object.assign({}, x.body, { page: 7 })), { b: bookId, body });
      const r5 = await tryIt((x) => window.A.D.del(`ink/${x.me}~${x.b}~1`), { me, b: bookId });
      assert([r1, r2, r3, r4, r5].every((r) => r.startsWith('refused')), [r1, r2, r3, r4, r5].join(' | '));
      const row = await copyRow(1);
      assert(live(row) && row.data.s.length > 0 && row.data.by === me, 'my copy changed');
      // her own copy, in her own name, under her own id: fine
      const r6 = await tryIt((x) => window.A.D.set(`ink/${window.A.S.me}~${x.b}~2`, Object.assign({}, x.body, { page: 2, by: window.A.S.me })), { b: bookId, body });
      assert(r6 === 'ok', 'her own: ' + r6);
      // made an admin («مشرف»): she takes my page down, still cannot rewrite it
      const err = await a.evaluate(([c, u]) => window.A.P.setRole(c, u, 'admin').then(() => '', (e) => String(e.message || e)), [cid, bUid]);
      assert(!err, err);
      const r7 = await tryIt((x) => window.A.D.update(`ink/${x.me}~${x.b}~1`, { s: [] }), { me, b: bookId });
      assert(r7.startsWith('refused'), 'an admin rewrote it: ' + r7);
      const r8 = await tryIt((x) => window.A.D.del(`ink/${x.me}~${x.b}~1`), { me, b: bookId });
      assert(r8 === 'ok', 'the admin: ' + r8);
      await untilNode('taken down', async () => (await copyRow(1)).deleted);
      await until(a, 'gone from my app', (id) => !window.A.S.ink.has(id), `${me}~${bookId}~1`, 12000);
      return `refused ${[r1, r2, r3, r4, r5, r7].length}, admin delete ok`;
    });

    await step('The pill in the strip: a tablet upright (820×1180, «m») and a phone sideways (915×412, the rail)', async () => {
      const out = [];
      for (const [w, h, name] of [[820, 1180, '7-strip-tablet-820'], [915, 412, '8-rail-915x412']]) {
        await a.setViewportSize({ width: w, height: h });
        await T(400);
        await openBook(a, bookId, 3);
        await pen(a, true);
        await T(400);
        const s = await a.evaluate(() => {
          const e = document.querySelector('#rd-ink [data-ink="share"]');
          const r = e && e.getBoundingClientRect();
          const bot = document.querySelector('.rd-bot').getBoundingClientRect();
          return { fit: window.A.InkUI._state().fit, has: !!e, w: r && r.width, h: r && r.height, in: r && r.left >= bot.left - 1 && r.right <= bot.right + 1 && r.top >= bot.top - 1 && r.bottom <= bot.bottom + 1, over: (() => { const s = document.querySelector('#rd-ink'); return s.scrollWidth - s.clientWidth; })(), word: e && e.textContent };
        });
        assert(s.over <= 1, 'the strip overflows ' + JSON.stringify(s));
        // in the strip when it has room (before the recent colours fold), else in «⋯ كمان» with the mark on «⋯»
        const sel = s.has ? '#rd-ink [data-ink="share"]' : '.ink-card [data-ink="share"]';
        if (s.has) assert(s.h >= 43.5 && s.w >= 43.5 && s.in, `${w}: ` + JSON.stringify(s));
        else {
          assert(await a.$('#rd-ink [data-ink="more"] .ink-shm'), `${w}: no pill and no mark on «⋯»`);
          await a.click('#rd-ink [data-ink="more"]');
          await until(a, 'the more card', () => window.A.InkUI.cardOpen() === 'more');
        }
        await shot(a, name);
        // a tap flips the page in view (3: «ليا بس» → «الحلقة»)
        const before = await a.evaluate(() => window.A.InkUI._state().share.on);
        await a.click(sel);
        await until(a, 'flipped', (v) => window.A.InkUI._state().share.on === !v, before);
        await a.click(sel);
        await until(a, 'flipped back', (v) => window.A.InkUI._state().share.on === v, before);
        if (!s.has) await a.keyboard.press('Escape');
        out.push(`${w}×${h} ${s.fit} ${s.has ? `pill in the strip «${(s.word || '').trim()}»` : 'pill in «⋯ كمان»'}`);
        await pen(a, false);
        await closeBook(a);
      }
      await a.setViewportSize({ width: 412, height: 915 });
      return out.join('; ');
    });

    await step('A phone opening on its cached copy waits for the server before sharing old ink (fix round 41)', async () => {
      await closeAll(a);
      const mig = `inkShareMig:${cid}:${me}`;
      // page 3 with one stroke and no sh, on this phone (the step already ran here, so nothing moves it now)
      await a.evaluate(async (bookId) => {
        const { D, S, U } = window.A;
        await D.set(`data/users/${S.me}/my/ink/${bookId}~3`, { b: bookId, page: 3, by: S.me, at: U.nowIso(), v: 1, ar: 1414, s: [{ t: 'pen', i: 'x1', c: 'r', w: 42, p: [2000, 3000, 3000, 3300, 4000, 3000] }] });
      }, bookId);
      await until(a, 'page 3 without sh', (b) => { const d = window.A.S.myInk.get(b + '~3'); return d && !('sh' in d) && d.s.length === 1; }, bookId);
      await T(5200); // past the editing copy's 5 s, and the cache has saved it
      const ctx = a.context();
      const errs = a.__errors || [];
      await a.close();
      // meanwhile, on the laptop: a second stroke on that page, shared
      const r0 = await privRow(3);
      const newer = Object.assign({}, r0.data, { sh: 1, at: new Date().toISOString(), s: r0.data.s.concat([{ t: 'pen', i: 'x2', c: 'b', w: 42, p: [2000, 5000, 3000, 5300, 4000, 5000] }]) });
      await sql('update public.docs set data = $3::jsonb where col = $1 and id = $2', [`data/users/${me}/my/ink`, `${bookId}~3`, JSON.stringify(newer)]);
      // the phone opens on a slow network on the day the app updates: its cache shows at once
      const a2 = H.attachErrors(await ctx.newPage());
      await a2.addInitScript((k) => localStorage.removeItem('qs:' + k), mig);
      await a2.route(/\/rest\/v1\/__query/, async (r) => {
        let q = null;
        try {
          q = JSON.parse(r.request().postData() || 'null');
        } catch (e) {}
        if (q && q.table === 'docs' && q.method === 'select') await T(6000);
        return r.continue().catch(() => {});
      });
      await a2.goto(env.siteUrl, { waitUntil: 'load' });
      await a2.waitForSelector('.shell #screen', { timeout: 20000 });
      await T(3500); // well past the step's 800 ms on the cached copy
      const early = (await privRow(3)).data;
      assert(early.s.length === 2 && early.sh === 1, 'written from the cache: ' + early.s.length + ' strokes');
      await until(a2, 'fresh', () => !window.A.D.fresh || window.A.D.fresh(), null, 30000);
      await until(a2, 'the step ran', (k) => !!window.A.U.store.get(k, null), mig, 15000);
      await T(1500);
      const after = (await privRow(3)).data;
      assert(after.s.length === 2 && after.sh === 1, 'after: ' + after.s.length + ' strokes');
      a2.__errors.unshift(...errs);
      a2.__cdp = null;
      a = a2;
      return `${after.s.length} strokes kept`;
    });

    await step('No console errors', async () => {
      const ok = (e) => !/favicon|fonts|404|ERR_INTERNET_DISCONNECTED|Failed to fetch|net::|write failed|ink save|ink share|snapshot|42501|permission|status of 4\d\d/.test(e);
      const errs = [...(a.__errors || []), ...(b.__errors || [])].filter(ok);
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
