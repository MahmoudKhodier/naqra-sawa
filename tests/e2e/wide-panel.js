#!/usr/bin/env node
/*
 * «الملاحظات جنب الصفحة»: the reader's side panel (الفهرس / علاماتي / الملاحظات) on wide screens.
 *
 *   node tests/e2e/wide-panel.js        # PASS/FAIL per step, exit 1 on any FAIL
 *
 * 1440×900 and 1024×768: the panel is an edged card beside the page, between the top bar and the dock, on the
 * UI's end side (left in Arabic, right in English); it covers no bar button and no page; the page keeps its line
 * when the panel opens and closes. ≥1100px: it opens again with the book, the notes tab follows the page (never
 * while the pointer is in it), pointing at or clicking a note lights its mark. 390×844 and a phone held sideways:
 * the panel is what it was (a bottom sheet; the sideways card between the rails).
 * Pictures: .ui-climb/notes30/P-shots/test-*.png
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
const SHOTS = path.join(__dirname, '..', '..', '.ui-climb', 'notes30', 'P-shots');
const results = [];
const ctx = {};
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
async function step(name, fn, needs = []) {
  const missing = needs.filter((k) => ctx[k] === undefined);
  if (missing.length) {
    results.push({ name, status: 'SKIP' });
    return console.log(`SKIP  ${name}  (needs ${missing.join(', ')})`);
  }
  const t0 = Date.now();
  try {
    const d = await fn();
    results.push({ name, status: 'PASS' });
    console.log(`PASS  ${name}  (${Date.now() - t0} ms)${d ? '  — ' + d : ''}`);
  } catch (e) {
    results.push({ name, status: 'FAIL' });
    console.log(`FAIL  ${name}  (${Date.now() - t0} ms)\n      ${String((e && e.message) || e).split('\n').slice(0, 6).join('\n      ')}`);
  }
}
async function until(page, what, fn, arg, timeout = 15000) {
  try {
    await page.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    throw new Error('timed out waiting for: ' + what);
  }
}
async function shot(p, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await p.mouse.move(2, 2); // no hover look in the picture
  await p.screenshot({ path: path.join(SHOTS, `test-${name}.png`) });
}
async function closeSheets(p) {
  const open = () => p.evaluate(() => !!(window.A && window.A.V && window.A.V.sheets && window.A.V.sheets.length));
  for (let i = 0; i < 3 && (await open()); i++) await p.keyboard.press('Escape').then(() => T(300));
}
const panelOpen = (p) => p.evaluate(() => !document.querySelector('#rd-panel').hidden);
/** Bars shown (a tap in the middle of the page hides them) */
async function showBars(p) {
  await closeSheets(p);
  if (await p.$('.rd.ui-off')) {
    const vp = p.viewportSize();
    await p.mouse.click(vp.width / 2, vp.height / 2);
    await T(450);
  }
}
/** Where things are on the screen */
const geo = (p) =>
  p.evaluate(() => {
    const box = (e) => {
      const b = e.getBoundingClientRect();
      return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height };
    };
    const one = (s) => {
      const e = document.querySelector(s);
      return e ? box(e) : null;
    };
    const vis = (e) => {
      const b = e.getBoundingClientRect();
      return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden';
    };
    const ctl = [...document.querySelectorAll('#reader .rd-top button, #reader .rd-top input, #reader .rd-bot button, #reader .rd-bot input, #reader .rd-scrub, #rd-browse:not([hidden]) button')].filter(vis).map((e) => Object.assign(box(e), { a: e.dataset.act || e.id || e.className }));
    const pages = [...document.querySelectorAll('#rd-pages .pg')].map((e) => Object.assign(box(e), { p: +e.dataset.p })).filter((b) => b.b > 0 && b.t < innerHeight);
    const pn = document.querySelector('#rd-panel');
    const cs = getComputedStyle(pn);
    return { panel: box(pn), hidden: pn.hidden, radius: parseFloat(cs.borderTopLeftRadius), edge: parseFloat(cs.borderTopWidth), sc: one('#rd-scroll'), top: one('#reader .rd-top'), bot: one('#reader .rd-bot'), ctl, pages, vw: innerWidth, vh: innerHeight, dir: document.documentElement.dir };
  });
const hit = (a, b) => a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5;
/** The panel beside the page: under the top bar, over the dock, on the UI's end side, covering nothing */
function besides(g, label) {
  assert(!g.hidden, `${label}: panel hidden`);
  const P = g.panel;
  assert(P.t >= g.top.b - 0.5, `${label}: panel top ${P.t} over the top bar (ends ${g.top.b})`);
  assert(P.b <= g.bot.t + 0.5, `${label}: panel bottom ${P.b} over the dock (starts ${g.bot.t})`);
  assert(g.radius >= 12 && g.edge >= 1, `${label}: not an edged rounded card (radius ${g.radius}, edge ${g.edge})`);
  if (g.dir === 'rtl') {
    assert(P.l < 40 && P.r < g.vw / 2, `${label}: panel not on the left (${P.l}–${P.r})`);
    assert(g.sc.l >= P.r - 0.5 && g.sc.r >= g.vw - 1, `${label}: the page's room ${g.sc.l}–${g.sc.r} is not the rest (panel ${P.l}–${P.r})`);
  } else {
    assert(P.r > g.vw - 40 && P.l > g.vw / 2, `${label}: panel not on the right (${P.l}–${P.r})`);
    assert(g.sc.r <= P.l + 0.5 && g.sc.l <= 1, `${label}: the page's room ${g.sc.l}–${g.sc.r} is not the rest (panel ${P.l}–${P.r})`);
  }
  const over = g.ctl.filter((c) => hit(c, P));
  assert(!over.length, `${label}: panel covers ${over.map((c) => c.a).join(', ')}`);
  // what shows of a page is what is inside the page's room (the scroller clips it)
  const shown = g.pages.map((b) => Object.assign({}, b, { l: Math.max(b.l, g.sc.l), r: Math.min(b.r, g.sc.r), t: Math.max(b.t, g.sc.t), b: Math.min(b.b, g.sc.b) })).filter((b) => b.r > b.l && b.b > b.t);
  const pg = shown.filter((b) => hit(b, P));
  assert(!pg.length, `${label}: panel covers page ${pg.map((b) => b.p).join(', ')}`);
  // a page that fits the room shows whole (a narrow room fits the words across instead, as on a phone)
  const cut = g.pages.filter((b) => b.w <= g.sc.w && (b.l < g.sc.l - 1 || b.r > g.sc.r + 1));
  assert(!cut.length, `${label}: page ${cut.map((b) => `${b.p} (${Math.round(b.l)}–${Math.round(b.r)})`).join(', ')} cut by the room ${Math.round(g.sc.l)}–${Math.round(g.sc.r)}`);
  return `panel ${Math.round(P.l)}–${Math.round(P.r)} × ${Math.round(P.t)}–${Math.round(P.b)}, page room ${Math.round(g.sc.l)}–${Math.round(g.sc.r)}`;
}
/** Straight to page n (no glide); the page the reader counts as current, within one of n */
async function jump(p, n) {
  await p.evaluate((n) => window.A.R.goToY(n, 0.5), n);
  await until(p, 'near page ' + n, (n) => Math.abs(window.A.R.current().page - n) <= 1, n, 8000);
  await T(300);
  return p.evaluate(() => window.A.R.current().page);
}
const anchor = (p) => p.evaluate(() => window.A.R._anchor());
/** The «وقفت هنا» line drawn on its page, inside the page's room and clear of the panel */
async function placeLine(p, label) {
  const r = await p.evaluate(() => {
    const t = document.querySelector('#rd-pages .place-line .pl-tab') || document.querySelector('#rd-pages .place-line');
    const ln = document.querySelector('#rd-pages .place-line');
    const pg = ln && ln.closest('.pg');
    const sc = document.querySelector('#rd-scroll').getBoundingClientRect();
    const pn = document.querySelector('#rd-panel');
    const box = (e) => {
      const b = e.getBoundingClientRect();
      return { l: b.left, r: b.right, t: b.top, b: b.bottom };
    };
    return ln && { tab: box(t), line: box(ln), pg: box(pg), sc: { l: sc.left, r: sc.right }, pn: pn.hidden ? null : box(pn), dots: document.querySelectorAll('#rd-pages .pill-edge').length };
  });
  assert(r, `${label}: no «وقفت هنا» line`);
  assert(r.line.l >= r.pg.l - 60 && r.line.r <= r.pg.r + 60, `${label}: the line is off its page`);
  assert(r.tab.l >= r.sc.l - 1 && r.tab.r <= r.sc.r + 1, `${label}: the line's tab ${Math.round(r.tab.l)}–${Math.round(r.tab.r)} is outside the page's room ${Math.round(r.sc.l)}–${Math.round(r.sc.r)}`);
  if (r.pn) assert(!hit(r.tab, r.pn), `${label}: the panel covers the line's tab`);
  return r;
}
async function openBook(p, page) {
  await p.evaluate(({ id, page }) => window.A.R.open(id, page ? { page } : {}), { id: ctx.book, page });
  await until(p, 'page painted', () => [...document.querySelectorAll('.pg canvas')].some((c) => c.width > 100), null, 30000);
  await T(900);
  await closeSheets(p); // a celebration (a first quote…) may have come up
}
const closeBook = (p) => p.evaluate(() => window.A.R.close(true));
/** A finger pulling down from (x, y), through CDP touch events (touch emulation on) */
async function pull(cdp, x, y, dy = 25, n = 8) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= n; i++) {
    await T(20);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * dy }] });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await T(500);
}
/** The sheets' handle line drawn on a panel's header (::before, 40×4) */
const handleOf = (p, sel) =>
  p.evaluate((sel) => {
    const e = document.querySelector(sel);
    if (!e) return null;
    const cs = getComputedStyle(e, '::before');
    return cs.content !== 'none' && cs.content !== 'normal' && parseFloat(cs.width) === 40 && parseFloat(cs.height) === 4;
  }, sel);
const boxOf = (p, sel) => p.$eval(sel, (e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, t: b.top, m: b.top + b.height / 2, b: b.bottom }; });

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let p;
  try {
    await step('Sign in on a laptop (1440×900), a circle, a 40-page Arabic book, notes on its pages', async () => {
      const u = await H.newUser(browser, env, 'wide@test.local', { viewport: { width: 1440, height: 900 } });
      p = u.page;
      await p.fill('#cn-name', 'حلقة الشاشة الكبيرة');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'قارئ');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await p.locator('[data-act="add-book"]:visible').first().click();
      await p.setInputFiles('#ab-file', path.join(H.FIXTURES, 'arabic-40.pdf'));
      await p.waitForSelector('#ab-form', { timeout: 30000 });
      await p.click('#ab-form .bk-lang .sp:has(input[value="ar"])');
      await p.click('#ab-form button.btn.big');
      await p.waitForSelector('#pl-form', { timeout: 30000 });
      await p.click('#pl-form .row-btns.end > .btn:last-child');
      await until(p, 'book with plan', () => [...window.A.S.books.values()].some((b) => (b.wirds || []).length > 0), null, 20000);
      ctx.book = await p.evaluate(() => [...window.A.S.books.values()][0].id);
      // 18 notes over pages 2–24 (two on page 3), enough to scroll the panel's list
      const NOTES = [2, 3, 3, 4, 5, 7, 9, 11, 12, 14, 16, 18, 19, 20, 21, 22, 23, 24].map((pg, i) => ({ id: 'wn' + i, page: pg, kind: ['hl', 'note', 'q', 'quote'][i % 4], y: 0.25 + (i % 3) * 0.18 }));
      ctx.notes = NOTES;
      await p.evaluate(async ({ b, NOTES }) => {
        const { D, S, U, R } = window.A;
        for (const n of NOTES)
          await D.set(`notes/${n.id}`, { b, page: n.page, kind: n.kind, text: `ملاحظة على صفحة ${n.page}`, rect: n.kind === 'note' ? { x: 0.3, y: n.y } : { x: 0.12, y: n.y, w: 0.7, h: 0.05 }, color: R.COLORS[0], by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: {}, crop: null });
        // «وقفت هنا» on page 3, by hand
        await D.privUpdate((cur) => Object.assign(cur, { place: Object.assign({}, cur.place, { [b]: { p: 3, y: 0.42, manual: true } }) }));
      }, { b: ctx.book, NOTES });
      await until(p, 'notes in', (ids) => ids.every((id) => window.A.S.notes.has(id)), NOTES.map((n) => n.id), 15000);
      await p.evaluate(() => {
        window.A.U.store.del('rdPanelPin');
        window.A.U.store.set('rdPtab', 'notes');
      });
      await closeSheets(p);
      ctx.p = p;
      return `${NOTES.length} notes`;
    });

    await step('1440×900: the panel opens beside the page (left in Arabic), covering no button and no page', async () => {
      await openBook(p, 3);
      await showBars(p);
      ctx.a0 = await anchor(p);
      const before = await geo(p);
      await p.click('.rd-top [data-act="panel"]');
      await p.waitForSelector('#rd-panel:not([hidden])');
      await T(500);
      const g = await geo(p);
      const d = besides(g, '1440');
      assert(before.sc.w > g.sc.w + 300, `the page's room did not shrink (${before.sc.w} → ${g.sc.w})`);
      await shot(p, 'w1440-open');
      ctx.open1440 = true;
      return d;
    }, ['p']);

    await step('1440×900: the line read and «وقفت هنا» stay put when the panel opens and closes', async () => {
      const a1 = await anchor(p);
      assert(a1.p === ctx.a0.p && Math.abs(a1.fy - ctx.a0.fy) < 0.02, `line moved on open: ${JSON.stringify(ctx.a0)} → ${JSON.stringify(a1)}`);
      await placeLine(p, 'open');
      await p.click('#rd-panel [data-act="panel"]');
      await T(500);
      assert(!(await panelOpen(p)), 'panel still open');
      const a2 = await anchor(p);
      assert(a2.p === ctx.a0.p && Math.abs(a2.fy - ctx.a0.fy) < 0.02, `line moved on close: ${JSON.stringify(ctx.a0)} → ${JSON.stringify(a2)}`);
      const g = await geo(p);
      assert(g.sc.l <= 1 && g.sc.r >= g.vw - 1, 'the page did not take the whole width back');
      await placeLine(p, 'closed');
      return `p.${a1.p} at ${a1.fy.toFixed(3)} → ${a2.fy.toFixed(3)}`;
    }, ['open1440']);

    await step('≥1100: left open, it opens again with the book; closed, it stays closed', async () => {
      await p.click('.rd-top [data-act="panel"]');
      await p.waitForSelector('#rd-panel:not([hidden])');
      await closeBook(p);
      await openBook(p, 3);
      assert(await panelOpen(p), 'not open again after reopening the book');
      besides(await geo(p), 'reopened');
      await placeLine(p, 'reopened');
      await p.click('#rd-panel [data-act="panel"]');
      await T(300);
      await closeBook(p);
      await openBook(p, 3);
      assert(!(await panelOpen(p)), 'opened although it was closed last time');
      await p.click('.rd-top [data-act="panel"]');
      await p.waitForSelector('#rd-panel:not([hidden])');
      ctx.pinned = true;
      return 'rdPanelPin kept per device';
    }, ['open1440']);

    await step('≥1100: the notes tab follows the page (lit and scrolled to), not while the pointer is in it', async () => {
      await p.click('#rd-panel [data-act="ptab"][data-tab="notes"]');
      await p.click('#rd-panel [data-act="pfilter"][data-f="all"]');
      await p.mouse.move(1100, 450); // over the page, out of the panel
      await T(2200); // a touch in the panel holds the following for 2 s
      const c1 = await jump(p, 19);
      await until(p, 'page notes lit', (c) => [...document.querySelectorAll('#rd-panel .rp-item.cur')].some((e) => +e.dataset.p === c), c1, 4000);
      const seen = () =>
        p.evaluate(() => {
          const list = document.querySelector('#rd-panel .rp-list').getBoundingClientRect();
          const lit = [...document.querySelectorAll('#rd-panel .rp-item.cur')];
          const b = lit[0].getBoundingClientRect();
          return { pages: lit.map((e) => +e.dataset.p), inView: b.top >= list.top - 1 && b.bottom <= list.bottom + 1, scrolled: document.querySelector('#rd-panel .rp-list').scrollTop, hover: document.querySelector('#rd-panel').matches(':hover'), st: window.A.R._panelIn() };
        });
      let r = await seen();
      for (let i = 0; i < 30 && !(r.inView && r.scrolled > 0); i++) await T(100).then(async () => (r = await seen())); // the list glides there
      assert(r.pages.every((x) => x === c1), 'lit cards of other pages: ' + r.pages);
      assert(r.inView && r.scrolled > 0, `page ${c1}'s note not scrolled into view (${JSON.stringify(r)})`);
      await shot(p, 'w1440-follow');
      // the pointer in the panel: the list stays where it is, the lit cards still change
      await p.hover('#rd-panel .rp-head');
      await T(200);
      const top0 = await p.$eval('#rd-panel .rp-list', (e) => e.scrollTop);
      const c2 = await jump(p, 4);
      await T(900);
      const s = await p.evaluate(() => ({ top: document.querySelector('#rd-panel .rp-list').scrollTop, lit: [...document.querySelectorAll('#rd-panel .rp-item.cur')].map((e) => +e.dataset.p) }));
      assert(Math.abs(s.top - top0) < 2, `the list moved under the pointer (${top0} → ${s.top})`);
      assert(s.lit.length && s.lit.every((x) => x === c2), `page ${c2} notes not lit: ${s.lit}`);
      await p.mouse.move(1100, 450);
      ctx.follow = true;
      return `lit ${r.pages.length} on p.${c1}, scrolled ${Math.round(r.scrolled)}px; kept at ${Math.round(top0)}px under the pointer`;
    }, ['pinned']);

    await step('≥1100: pointing at a note card and clicking one light its mark on the page', async () => {
      await p.evaluate(() => document.querySelectorAll('#rd-pages .flash').forEach((e) => e.classList.remove('flash')));
      // page 5's note is on screen: pointing at its card lights it
      await p.hover('#rd-panel .rp-item[data-nid="wn4"]');
      await until(p, 'mark lit on hover', () => !!document.querySelector('#rd-pages [data-nid="wn4"].flash'), null, 4000);
      // a card further on: a click goes to the note and lights it
      await p.mouse.move(1100, 450);
      await p.evaluate(() => document.querySelector('#rd-panel .rp-item[data-nid="wn10"]').scrollIntoView({ block: 'nearest' }));
      await p.click('#rd-panel .rp-item[data-nid="wn10"]');
      await until(p, 'mark lit on click', () => !!document.querySelector('#rd-pages [data-nid="wn10"].flash'), null, 6000);
      const on = await p.evaluate(() => window.A.R._noteOnScreen('wn10'));
      assert(on && on.y > 0 && on.y < 1 && on.x > 0 && on.x < 1, 'clicked note not on screen: ' + JSON.stringify(on));
      assert(await panelOpen(p), 'the panel closed on a click');
      await shot(p, 'w1440-lit');
      return `note at ${on.x.toFixed(2)}, ${on.y.toFixed(2)} of the page's room`;
    }, ['follow']);

    await step('1440×900 in English (left-to-right): the panel on the right, the page on the left', async () => {
      await closeBook(p);
      await p.evaluate(() => window.A.L.set('en'));
      await T(500);
      await openBook(p, 3);
      assert(await panelOpen(p), 'not open again');
      const a0 = await anchor(p);
      const d = besides(await geo(p), 'english');
      await placeLine(p, 'english');
      await shot(p, 'w1440-en');
      await p.click('#rd-panel [data-act="panel"]');
      await T(500);
      const a1 = await anchor(p);
      assert(a1.p === a0.p && Math.abs(a1.fy - a0.fy) < 0.02, `line moved: ${JSON.stringify(a0)} → ${JSON.stringify(a1)}`);
      await p.click('.rd-top [data-act="panel"]');
      await T(300);
      await closeBook(p);
      await p.evaluate(() => window.A.L.set('eg'));
      await T(500);
      return d;
    }, ['pinned']);

    await step('1024×768: beside the page too, the page re-fits and keeps its line; it does not open by itself', async () => {
      await p.setViewportSize({ width: 1024, height: 768 });
      await T(400);
      await openBook(p, 3);
      assert(!(await panelOpen(p)), 'opened by itself under 1100px');
      await showBars(p);
      const a0 = await anchor(p);
      const w0 = (await geo(p)).pages.find((b) => b.p === a0.p).w;
      await p.click('.rd-top [data-act="panel"]');
      await p.waitForSelector('#rd-panel:not([hidden])');
      await T(500);
      const g = await geo(p);
      await shot(p, 'w1024-open');
      const d = besides(g, '1024');
      const w1 = g.pages.find((b) => b.p === a0.p).w;
      // laid out again for the room left (620px: the words across it, as in any window that narrow)
      assert(Math.abs(w1 - w0) > 10, `the page was not laid out again (${w0} → ${w1})`);
      const a1 = await anchor(p);
      assert(a1.p === a0.p && Math.abs(a1.fy - a0.fy) < 0.03, `line moved on open: ${JSON.stringify(a0)} → ${JSON.stringify(a1)}`);
      await placeLine(p, '1024');
      const lit = await p.$$eval('#rd-panel .rp-item.cur', (x) => x.length);
      assert(!lit, 'the notes follow the page under 1100px');
      await shot(p, 'w1024-open');
      await p.click('#rd-panel [data-act="panel"]');
      await T(500);
      const a2 = await anchor(p);
      assert(a2.p === a0.p && Math.abs(a2.fy - a0.fy) < 0.03, `line moved on close: ${JSON.stringify(a0)} → ${JSON.stringify(a2)}`);
      // looking around far ahead: the «ارجع لمكانك» card sits over the page's room, not under the panel
      await p.click('.rd-top [data-act="panel"]');
      await p.waitForSelector('#rd-panel:not([hidden])');
      await p.evaluate(() => window.A.R.goTo(20));
      await until(p, 'looking around', () => !document.querySelector('#rd-browse').hidden, null, 8000);
      await T(600);
      besides(await geo(p), '1024 looking around');
      await shot(p, 'w1024-browse');
      await p.click('#rd-panel [data-act="panel"]');
      await closeBook(p);
      return `${d}; page ${Math.round(w0)} → ${Math.round(w1)}px wide`;
    }, ['p']);

    await step('A tablet turned upright: the panel beside the page closes instead of covering it, and comes back beside it when turned back', async () => {
      await p.setViewportSize({ width: 1180, height: 820 });
      await T(400);
      await openBook(p, 3);
      await showBars(p);
      if (!(await panelOpen(p))) await p.click('.rd-top [data-act="panel"]');
      await p.waitForSelector('#rd-panel:not([hidden])');
      await T(400);
      besides(await geo(p), '1180');
      assert(!(await handleOf(p, '#rd-panel .rp-head')), 'a handle line on the panel beside the page');
      await p.setViewportSize({ width: 820, height: 1180 });
      await T(900);
      const g = await geo(p);
      await shot(p, 'w820-rotated');
      assert(g.hidden, 'the panel covers the page after turning upright: ' + JSON.stringify(g.panel));
      assert(g.sc.l <= 1 && g.sc.r >= g.vw - 1, 'the page did not take the whole width: ' + JSON.stringify(g.sc));
      assert(await p.evaluate(() => window.A.U.store.get('rdPanelPin', false)), '«left open» was forgotten');
      await p.setViewportSize({ width: 1180, height: 820 });
      await T(900);
      besides(await geo(p), 'turned back');
      await p.click('#rd-panel [data-act="panel"]');
      await T(300);
      await closeBook(p);
      return '1180 beside → 820 closed, page whole → 1180 beside again';
    }, ['p']);

    await step('390×844 (phone): the panel is the bottom sheet it was; the page keeps the whole width', async () => {
      await p.setViewportSize({ width: 390, height: 844 });
      await T(400);
      await openBook(p, 3);
      assert(!(await panelOpen(p)), 'opened by itself on a phone');
      await showBars(p);
      await p.click('.rd-top [data-act="panel"]');
      await p.waitForSelector('#rd-panel:not([hidden])');
      await T(400);
      const g = await geo(p);
      const P = g.panel;
      assert(P.l === 0 && P.r === 390 && Math.abs(P.b - 844) < 1, 'not a bottom sheet: ' + JSON.stringify(P));
      assert(Math.abs(P.h - 844 * 0.72) < 2, 'height ' + P.h);
      assert(g.sc.l === 0 && g.sc.w === 390, 'the page lost width: ' + JSON.stringify(g.sc));
      const lit = await p.$$eval('#rd-panel .rp-item.cur', (x) => x.length);
      assert(!lit, 'cards lit on a phone');
      await shot(p, 'w390-open');
      await p.click('#rd-panel [data-act="panel"]');
      await closeBook(p);
      // held sideways: the card between the rails, as before (no bar heights from the upright bars)
      await p.setViewportSize({ width: 844, height: 390 });
      await T(400);
      await openBook(p, 3);
      await showBars(p);
      await p.click('.rd [data-act="panel"]');
      await p.waitForSelector('#rd-panel:not([hidden])');
      await T(400);
      const s = await geo(p);
      assert(Math.abs(s.panel.t - 8) < 1 && Math.abs(s.panel.b - 382) < 1, 'sideways panel moved: ' + JSON.stringify(s.panel));
      await shot(p, 'w844-sideways');
      await p.click('#rd-panel [data-act="panel"]');
      await closeBook(p);
      return `bottom sheet ${Math.round(P.h)}px; sideways ${Math.round(s.panel.l)}–${Math.round(s.panel.r)}`;
    }, ['p']);

    await step('390×844 (phone, touch): both panels have the sheets\' handle and close on a pull down — from the header with the list scrolled, from the list at its top, not from a scrolled list; sideways no handle, no pull', async () => {
      await p.setViewportSize({ width: 390, height: 844 });
      const cdp = await p.context().newCDPSession(p);
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      const out = [];
      try {
        await T(400);
        await openBook(p, 3);
        await showBars(p);
        // «الفهرس / علاماتي / الملاحظات»
        const openPanel = async () => {
          await p.evaluate(() => document.querySelector('.rd-top [data-act="panel"]').click());
          await p.waitForSelector('#rd-panel:not([hidden])');
          if (!(await p.$('#rd-panel .rp-item'))) {
            await p.click('#rd-panel [data-act="ptab"][data-tab="notes"]');
            await p.click('#rd-panel [data-act="pfilter"][data-f="all"]');
          }
          await T(400);
        };
        await openPanel();
        assert(await handleOf(p, '#rd-panel .rp-head'), 'no handle line on the panel');
        await p.$eval('#rd-panel .rp-list', (e) => (e.scrollTop = 300));
        await T(150);
        const s0 = await p.$eval('#rd-panel .rp-list', (e) => e.scrollTop);
        assert(s0 > 100, 'set-up: the list did not scroll (' + s0 + ')');
        let L = await boxOf(p, '#rd-panel .rp-list');
        await pull(cdp, L.x, L.m - 60, 20);
        const s1 = await p.$eval('#rd-panel .rp-list', (e) => e.scrollTop);
        assert(await panelOpen(p), 'the panel closed from its scrolled list');
        assert(s1 < s0, `the list did not scroll back up (${s0} → ${s1})`);
        const P = await boxOf(p, '#rd-panel');
        await pull(cdp, P.x + 60, P.t + 10);
        assert(!(await panelOpen(p)), 'the panel did not close from its header with the list scrolled');
        await openPanel();
        await p.$eval('#rd-panel .rp-list', (e) => (e.scrollTop = 0));
        await T(150);
        L = await boxOf(p, '#rd-panel .rp-list');
        await pull(cdp, L.x, L.m - 60);
        assert(!(await panelOpen(p)), 'the panel did not close from its list at the top');
        await shot(p, 'w390-panel-pulled');
        out.push(`panel: list ${s0}→${s1} stays open, header and top close`);
        // the eye panel «اللي يظهر على الصفحات»
        await p.click('#rd-eye');
        await p.waitForSelector('#rd-mk:not([hidden])');
        await T(300);
        assert(await handleOf(p, '#rd-mk .mk-h'), 'no handle line on the eye panel');
        await shot(p, 'w390-eye');
        let M = await boxOf(p, '#rd-mk');
        await pull(cdp, M.x, M.m);
        assert(await p.$eval('#rd-mk', (e) => e.hidden), 'the eye panel did not close on a pull from its middle (at its top)');
        // a long one (stand-in for a big circle's people), scrolled: the header closes it, the list scrolls
        await p.click('#rd-eye');
        await p.waitForSelector('#rd-mk:not([hidden])');
        await p.$eval('#rd-mk', (e) => { e.insertAdjacentHTML('beforeend', '<div class="t-fill" style="flex:none;height:900px"></div>'); e.scrollTop = 400; });
        await T(150);
        const e0 = await p.$eval('#rd-mk', (e) => e.scrollTop);
        M = await boxOf(p, '#rd-mk');
        await pull(cdp, M.x, M.m, 20);
        const e1 = await p.$eval('#rd-mk', (e) => ({ hidden: e.hidden, top: e.scrollTop }));
        assert(!e1.hidden, 'the eye panel closed from its scrolled list');
        assert(e1.top < e0, `the eye panel did not scroll back (${e0} → ${e1.top})`);
        const hd = await boxOf(p, '#rd-mk .mk-h');
        assert(Math.abs(hd.t - M.t) < 4,'the header did not stay on top: ' + JSON.stringify({ hd, M }));
        await pull(cdp, hd.x - 60, hd.t + 10);
        assert(await p.$eval('#rd-mk', (e) => e.hidden), 'the eye panel did not close from its header while scrolled');
        out.push(`eye: ${e0}→${e1.top} stays open, header closes`);
        await closeBook(p);
        // held sideways: cards between the rails, no handle and no pull
        await p.setViewportSize({ width: 844, height: 390 });
        await T(400);
        await openBook(p, 3);
        await showBars(p);
        await p.click('.rd [data-act="panel"]');
        await p.waitForSelector('#rd-panel:not([hidden])');
        await T(300);
        assert(!(await handleOf(p, '#rd-panel .rp-head')), 'a handle line on the sideways panel');
        const S = await boxOf(p, '#rd-panel');
        await pull(cdp, S.x, S.t + 10, 25);
        assert(await panelOpen(p), 'the sideways panel closed on a pull down');
        await p.click('#rd-panel [data-act="panel"]');
        await T(300);
        await closeBook(p);
        out.push('sideways: no handle, stays');
      } finally {
        await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => {});
        await cdp.detach().catch(() => {});
      }
      return out.join('; ');
    }, ['p']);

    await step('No errors in the console', async () => {
      const errs = p.__errors.filter((e) => !/favicon|fonts|404|INTERNET_DISCONNECTED/.test(e));
      assert(!errs.length, errs.slice(0, 4).join('\n'));
    }, ['p']);
  } catch (e) {
    console.error('crash', e);
  } finally {
    await browser.close();
    await env.stop();
    const fail = results.filter((r) => r.status === 'FAIL').length;
    console.log(`\n==== ${results.filter((r) => r.status === 'PASS').length} passed, ${fail} failed, ${results.filter((r) => r.status === 'SKIP').length} skipped — pictures in .ui-climb/notes30/P-shots`);
    process.exit(fail ? 1 : 0);
  }
})();
