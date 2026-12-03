#!/usr/bin/env node
/*
 * «قلم»: my own ink on the pages (site/js/ink.js, package A, and the steps that cross packages). A phone (390×844,
 * touch, 2× screen) on a 4-page Arabic book made on the spot (mocks/heads-book.js), against the fake Supabase.
 * Touch goes through CDP (Input.dispatchTouchEvent), like reader.js.
 *
 * A (core): a stroke is one item in page fractions; the same stroke after a pinch lands in the same place; a second
 * finger within 250 ms drops the stroke and moves the page; a highlighter swipe inside a line becomes a band on it;
 * holding straightens; the nib and the pencil; the eraser takes a whole stroke; undo and redo across two pages; the
 * cap; reopening; one document at the right path; night paper; trimming keeps the ink after «تم».
 * Across packages: page by page (a two-finger swipe turns), sideways, the eye's chip «خط إيدي», «صفحة نضيفة», a
 * read-only member (no tile, no P), offline then online.
 * B's and C's steps are in ink-ui.js and ink-tools.js; D's in notebook.js.
 *
 *   node tests/e2e/ink.js      → tests/e2e/shots/ink-*.png
 */
'use strict';
const os = require('os');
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
async function shot(p, name) {
  await p.addStyleTag({ content: '#toasts { visibility: hidden !important; }' });
  await T(300);
  return H.shot(p, name);
}

/* ---- touch (CDP), like reader.js ---- */
async function touchDrag(cdp, pts, stepMs = 16, holdMs = 0) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts[0] });
  for (let i = 1; i < pts.length; i++) {
    await T(stepMs);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts[i] });
  }
  if (holdMs) await T(holdMs);
  await T(stepMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function pinch(cdp, cx, cy, d0, d1) {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const d = d0 + ((d1 - d0) * i) / 8;
    pts.push([{ x: cx - d / 2, y: cy, id: 1 }, { x: cx + d / 2, y: cy, id: 2 }]);
  }
  await touchDrag(cdp, pts, 20);
}
/** Two fingers moving together by (dx, dy). */
async function twoFinger(cdp, cx, cy, dx, dy, n = 8) {
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push([{ x: cx - 40 + (dx * i) / n, y: cy + (dy * i) / n, id: 1 }, { x: cx + 40 + (dx * i) / n, y: cy + (dy * i) / n, id: 2 }]);
  await touchDrag(cdp, pts, 20);
}
const one = (x, y) => [{ x, y, id: 1 }];
/* ---- the page ---- */
const ovBox = (p, page) => p.$eval(`.pg-ov[data-p="${page}"]`, (e) => {
  const r = e.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
});
const at = (b, fx, fy) => ({ x: b.x + b.w * fx, y: b.y + b.h * fy });
/** A zigzag pen stroke on page `page` from (fx, fy), in page fractions, through CDP. */
async function zig(p, cdp, page, fx, fy, o = {}) {
  const b = await ovBox(p, page);
  const pts = [];
  for (let i = 0; i <= 10; i++) {
    const q = at(b, fx + i * 0.02, fy + (i % 2 ? 0.02 : 0));
    pts.push(one(q.x, q.y));
  }
  await touchDrag(p.__cdp, pts, 16, o.hold || 0);
  await T(150);
  return b;
}
const doc = (p, page) => p.evaluate((pg) => window.A.Ink._doc(pg), page);
const items = async (p, page) => ((await doc(p, page)) || { s: [] }).s;
const state = (p) => p.evaluate(() => window.A.Ink._state());
/* The pen on and off the way the reader does it (the tile is ink-ui.js's; this is the reader's own path). */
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
  await T(400);
}
const useTool = (p, patch) => p.evaluate((pt) => window.A.Ink.set(pt), patch);
async function openBook(p, bookId, page = 1) {
  await p.evaluate(([id, pg]) => window.A.R.open(id, { page: pg }), [bookId, page]);
  await p.waitForSelector(`.pg[data-p="${page}"] canvas`, { timeout: 20000 });
  await T(1200);
}
const inkRows = (env) => env.fake.sql("select id, data, deleted from public.docs where col like 'data/users/%/my/ink' order by id");

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const vp = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
  let a, A0, bookId, marks, me;
  try {
    await step('A circle, a 4-page Arabic book, the reader open on page 1', async () => {
      const PDF = path.join(os.tmpdir(), 'naqra-ink-test.pdf');
      marks = await Book.make(browser, PDF);
      A0 = await H.newUser(browser, env, 'inka@test.local', vp);
      a = A0.page;
      await a.fill('#cn-name', 'حلقة القلم');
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
      await a.evaluate(() => {
        const U = window.A.U;
        U.store.set('rdFocusOffered', U.today());
        U.store.set('rdOrientAsk', false);
        U.store.set('rdSizeHint', true);
        // the first-time tips are ink-ui.js's; count them as seen so they don't cover the page here
        U.store.set('inkPrefs', { tips: { fingers: 9, hold: 9, mouse: 9, stylus: 9 } });
      });
      await a.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
      a.__cdp = await a.context().newCDPSession(a);
      await openBook(a, bookId, 1);
      assert(await a.evaluate(() => !!window.A.Ink && typeof window.A.Ink.apply === 'function'), 'no A.Ink');
      assert(await a.$('#rd-ink'), 'no #rd-ink in the dock');
    });

    /* ================= A: core ================= */
    await step('A stroke with one finger is one pen item, in page fractions, where the finger went', async () => {
      await pen(a, true);
      await useTool(a, { tool: 'pen', tip: 'ball' });
      const s0 = await state(a);
      assert(s0.on && s0.tool === 'pen', JSON.stringify(s0));
      // whole pages while the pen is on
      const clip = await a.$eval('.pg[data-p="1"]', (e) => e.style.clipPath);
      assert(!clip, 'page 1 still trimmed: ' + clip);
      await zig(a, a.__cdp, 1, 0.3, 0.5);
      const s = await items(a, 1);
      assert(s.length === 1 && s[0].t === 'pen' && !s[0].tip, JSON.stringify(s));
      const p = s[0].p;
      assert(Math.abs(p[0] - 3000) < 60 && Math.abs(p[1] - 5000) < 60, 'first point ' + p.slice(0, 2));
      assert(p.every((v) => v >= 0 && v <= 10000) && p.length >= 4 && p.length <= 800, 'points ' + p.length);
      const svg = await a.$$eval('.pg-ov[data-p="1"] > svg.ink-pen path[data-i]', (e) => e.length);
      assert(svg === 1, 'paths in the layer: ' + svg);
      const first = await a.$eval('.pg-ov[data-p="1"]', (e) => [e.firstElementChild.getAttribute('class'), e.children[1].getAttribute('class')]);
      assert(/ink-hl/.test(first[0]) && /ink-pen/.test(first[1]), 'layers not first: ' + first);
      return `${p.length / 2} points`;
    });

    await step('The same stroke after a two-finger pinch lands in the same place on the page', async () => {
      const z0 = await a.evaluate(() => document.querySelector('#rd-zoom').textContent);
      const b0 = await ovBox(a, 1);
      await pinch(a.__cdp, 195, 420, 120, 230);
      await T(900);
      const b1 = await ovBox(a, 1);
      assert(b1.w > b0.w * 1.3, `no zoom: ${b0.w} → ${b1.w} (${z0})`);
      // a stroke at the same fractions, which must now be on screen
      await a.evaluate(() => window.A.R.goToY(1, 0.35));
      await T(500);
      const b = await ovBox(a, 1);
      const fx = Math.min(0.75, Math.max(0.05, (195 - b.x) / b.w - 0.1)), fy = (430 - b.y) / b.h;
      await zig(a, a.__cdp, 1, fx, fy);
      const s = await items(a, 1);
      assert(s.length === 2, 'items ' + s.length);
      const p = s[1].p;
      assert(Math.abs(p[0] - fx * 10000) < 40 && Math.abs(p[1] - fy * 10000) < 40, `at ${p.slice(0, 2)} not ${[fx, fy].map((v) => Math.round(v * 1e4))}`);
      // its line width is the same share of the page as before the zoom
      assert(s[1].w === s[0].w, 'width ' + s[1].w);
      // back to the fit
      await a.evaluate(() => document.querySelector('.rd [data-act="fit"]').click());
      await T(700);
    });

    await step('A second finger within 250 ms drops the stroke and moves the page', async () => {
      await a.evaluate(() => window.A.R.goToY(2, 0.3));
      await T(600);
      const n0 = (await items(a, 2)).length;
      const top0 = await a.$eval('#rd-scroll', (e) => e.scrollTop);
      const cdp = a.__cdp;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 160, y: 500, id: 1 }] });
      await T(40);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 162, y: 498, id: 1 }] });
      await T(40);
      const pts = [];
      for (let i = 0; i <= 8; i++) pts.push([{ x: 162, y: 498 - i * 30, id: 1 }, { x: 242, y: 500 - i * 30, id: 2 }]);
      for (const tp of pts) {
        await cdp.send('Input.dispatchTouchEvent', { type: tp === pts[0] ? 'touchStart' : 'touchMove', touchPoints: tp });
        await T(20);
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await T(900);
      const n1 = (await items(a, 2)).length;
      const top1 = await a.$eval('#rd-scroll', (e) => e.scrollTop);
      assert(n1 === n0, `a stroke was kept: ${n0} → ${n1}`);
      assert(top1 - top0 > 120, `the page did not move: ${top0} → ${top1}`);
      return `moved ${Math.round(top1 - top0)}px`;
    });

    await step('A palm landing on a stroke older than 250 ms is ignored: the stroke goes on, the page stays', async () => {
      const pg = await a.evaluate(() => +document.elementFromPoint(120, 450).closest('.pg-ov').dataset.p);
      const n0 = (await items(a, pg)).length;
      const top0 = await a.$eval('#rd-scroll', (e) => e.scrollTop);
      const z0 = await a.evaluate(() => document.querySelector('#rd-zoom').textContent);
      const cdp = a.__cdp;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 120, y: 450, id: 1 }] });
      for (let i = 1; i <= 12; i++) {
        await T(30);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 120 + i * 8, y: 450 + (i % 2) * 6, id: 1 }] });
      }
      // the palm, far below, moving a little
      for (let i = 0; i <= 6; i++) {
        await T(30);
        await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [{ x: 216 + i * 6, y: 456, id: 1 }, { x: 300, y: 700 - i * 15, id: 2 }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await T(900);
      const n1 = (await items(a, pg)).length;
      const top1 = await a.$eval('#rd-scroll', (e) => e.scrollTop);
      const z1 = await a.evaluate(() => document.querySelector('#rd-zoom').textContent);
      assert(n1 === n0 + 1, `the stroke was dropped: ${n0} → ${n1}`);
      assert(Math.abs(top1 - top0) < 4 && z1 === z0, `the page moved: ${top0} → ${top1}, ${z0} → ${z1}`);
      await a.evaluate(() => window.A.Ink.undo());
    });

    await step('A highlighter swipe inside one line of words becomes a band on that line', async () => {
      await useTool(a, { tool: 'hl' });
      const ln = marks.lines.find((l) => l.p === 1 && l.k === 1).first;
      await a.evaluate((y) => window.A.R.goToY(1, Math.max(0, y - 0.1)), ln.y);
      await T(700);
      const b = await ovBox(a, 1);
      const y = ln.y + ln.h / 2;
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const q = at(b, ln.x + ln.w * 0.85 - (ln.w * 0.6 * i) / 12, y + (i % 3 ? 0.002 : -0.002));
        pts.push(one(q.x, q.y));
      }
      await touchDrag(a.__cdp, pts, 16);
      await T(200);
      const s = (await items(a, 1)).filter((it) => it.t === 'hl');
      assert(s.length === 1 && s[0].sn === 1 && s[0].p.length === 4, JSON.stringify(s));
      const band = s[0];
      const midY = band.p[1] / 10000;
      // its line: the one the reader read from the file (a little off the browser's own box is fine)
      assert(Math.abs(midY - y) < ln.h * 0.6, `band at ${midY} not on the line at ${y}`);
      const ar = (await doc(a, 1)).ar;
      const hFrac = (band.w * 1000) / ar / 10000;
      assert(hFrac > ln.h * 0.5 && hFrac < ln.h * 1.6, `band height ${hFrac} for a line ${ln.h}`);
      const blend = await a.$eval('.pg-ov[data-p="1"] > svg.ink-hl', (e) => [getComputedStyle(e).mixBlendMode, getComputedStyle(e).opacity]);
      assert(blend[0] === 'multiply' && Math.abs(+blend[1] - 0.42) < 0.01, 'layer ' + blend);
      await shot(a, 'ink-a-band');
    });

    await step('Holding still at the end straightens a wobbly pen line (and it stays level)', async () => {
      await useTool(a, { tool: 'pen' });
      const b = await ovBox(a, 1);
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const q = at(b, 0.2 + i * 0.04, 0.8 + (i % 2 ? 0.004 : -0.004) + i * 0.0005);
        pts.push(one(q.x, q.y));
      }
      const n0 = (await items(a, 1)).length;
      await touchDrag(a.__cdp, pts, 16, 700);
      await T(200);
      const s = await items(a, 1);
      assert(s.length === n0 + 1, 'items ' + s.length);
      const it = s[s.length - 1];
      assert(it.t === 'pen' && it.sn === 1 && it.p.length === 4 && it.p[1] === it.p[3], JSON.stringify(it));
    });

    /* Round 45: the highlighter is straight by default (`inkHlMode` 'line'); «حر» ('free') keeps the old way. */
    const wobble = async (page, fx0, fx1, fy, amp, hook = 0) => {
      const b = await ovBox(a, page);
      const pts = [];
      const n = 24;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        // a hand's wobble (two waves), and at the end a hook up towards the line above
        let y = fy + amp * Math.sin(t * Math.PI * 3.2) * 0.8 + amp * 0.4 * Math.sin(t * Math.PI * 7.4);
        if (hook && i > n - 3) y -= hook * ((i - (n - 3)) / 3);
        const q = at(b, fx0 + (fx1 - fx0) * t, y);
        pts.push(one(q.x, q.y));
      }
      await touchDrag(a.__cdp, pts, 16);
      await T(250);
      return pts.map((pp) => (pp[0].y - b.y) / b.h);
    };
    const lastHl = async (page) => (await items(a, page)).filter((it) => it.t === 'hl').pop();
    await step('Round 45 «خط مستقيم»: a wobbly level swipe over a line of words (a hook up at its end) is a straight band on that line', async () => {
      await useTool(a, { tool: 'hl', hl: { c: 0, w: 1 } });
      assert(await a.evaluate(() => !window.A.Ink.hlFree()), 'not straight by default');
      const ln = marks.lines.find((l) => l.p === 1 && l.k === 2).first;
      await a.evaluate((y) => window.A.R.goToY(1, Math.max(0, y - 0.1)), ln.y);
      await T(700);
      const n0 = (await items(a, 1)).filter((it) => it.t === 'hl').length;
      const y = ln.y + ln.h / 2;
      // ±0.4 of a line of wobble, then a hook 1.2 lines up at the end: the old band (whole swipe within ±0.45) said no
      await wobble(1, ln.x + ln.w * 0.9, ln.x + ln.w * 0.15, y, ln.h * 0.4, ln.h * 1.2);
      const hs = (await items(a, 1)).filter((it) => it.t === 'hl');
      assert(hs.length === n0 + 1, 'items ' + hs.length);
      const it = hs[hs.length - 1];
      assert(it.sn === 1 && it.p.length === 4 && it.p[1] === it.p[3], 'not a level band: ' + JSON.stringify(it));
      assert(Math.abs(it.p[1] / 10000 - y) < ln.h * 0.6, `band at ${it.p[1] / 10000}, the line at ${y}`);
      assert(it.p[0] > it.p[2], 'not drawn from its start (right) to its end: ' + it.p);
      await shot(a, 'ink-a-straight-line');
      return `band at y ${(it.p[1] / 10000).toFixed(4)} (line ${y.toFixed(4)}), w ${it.w}`;
    });

    await step('Round 45 «خط مستقيم»: with no line of words under it, a wobbly swipe is a level band at its median y, its own width, start to end', async () => {
      await useTool(a, { hl: { w: 1.4 } });
      await a.evaluate(() => window.A.R.goToY(4, 0.45));
      await T(800);
      const fy = 0.72; // page 4 ends its words about half way down
      const ys = await wobble(4, 0.25, 0.75, fy, 0.006);
      const it = await lastHl(4);
      assert(it && it.sn === 1 && it.p.length === 4 && it.p[1] === it.p[3], 'not a level band: ' + JSON.stringify(it));
      const sorted = ys.slice().sort((p, q) => p - q);
      const med = sorted[sorted.length >> 1];
      assert(Math.abs(it.p[1] / 10000 - med) < 0.002, `y ${it.p[1] / 10000}, the median ${med}`);
      assert(Math.abs(it.p[0] - 2500) < 80 && Math.abs(it.p[2] - 7500) < 80, 'x ' + it.p);
      // its own width: 1.4 × the page's line height, where a band on a line takes the line's own height (1×)
      const first = (await items(a, 1)).filter((x) => x.t === 'hl' && x.sn).pop();
      assert(first && it.w > first.w * 1.2, `width ${it.w} vs the line band ${first && first.w}`);
      await useTool(a, { hl: { w: 1 } });
      await shot(a, 'ink-a-straight-blank');
      return `y ${(it.p[1] / 10000).toFixed(4)} (median ${med.toFixed(4)}), w ${it.w} (a line band ${first.w})`;
    });

    await step('Round 45: a ring round a word and an upright margin mark stay as drawn', async () => {
      const ln = marks.lines.find((l) => l.p === 1 && l.k === 0).first;
      await a.evaluate((y) => window.A.R.goToY(1, Math.max(0, y - 0.1)), ln.y);
      await T(700);
      const b = await ovBox(a, 1);
      const cx = ln.x + ln.w * 0.5, cy = ln.y + ln.h / 2;
      const pts = [];
      for (let i = 0; i <= 28; i++) {
        const t = (i / 28) * Math.PI * 2.1;
        const q = at(b, cx + 0.07 * Math.cos(t), cy + ln.h * 0.9 * Math.sin(t));
        pts.push(one(q.x, q.y));
      }
      await touchDrag(a.__cdp, pts, 16);
      await T(250);
      const ring = await lastHl(1);
      assert(ring && !ring.sn && ring.p.length > 12, 'the ring was straightened: ' + JSON.stringify(ring).slice(0, 160));
      // an upright mark down the side of the words (the margin itself is off screen at «على قد الكلام»)
      const v = [];
      for (let i = 0; i <= 12; i++) {
        const q = at(b, 0.2 + (i % 2 ? 0.003 : 0), ln.y + i * 0.006);
        v.push(one(q.x, q.y));
      }
      await touchDrag(a.__cdp, v, 16);
      await T(250);
      const up = await lastHl(1);
      assert(up && up !== ring && !up.sn && up.p.length > 4, 'the margin mark was straightened: ' + JSON.stringify(up).slice(0, 160));
      await shot(a, 'ink-a-ring');
      await a.evaluate(() => window.A.Ink.undo());
      await a.evaluate(() => window.A.Ink.undo());
      return `ring ${ring.p.length / 2} points, mark ${up.p.length / 2}`;
    });

    await step('Round 45 (council 7): a swipe across a line and back is a band; a zigzag over two lines stays as drawn', async () => {
      const l2 = marks.lines.find((l) => l.p === 1 && l.k === 2).first;
      const l3 = marks.lines.find((l) => l.p === 1 && l.k === 3).first;
      await a.evaluate((y) => window.A.R.goToY(1, Math.max(0, y - 0.1)), l2.y);
      await T(700);
      const b = await ovBox(a, 1);
      const draw = async (path) => {
        const pts = path.map(([fx, fy]) => { const q = at(b, fx, fy); return one(q.x, q.y); });
        await touchDrag(a.__cdp, pts, 16);
        await T(250);
        return lastHl(1);
      };
      const y2 = l2.y + l2.h / 2, y3 = l3.y + l3.h / 2;
      const back = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const fx = t <= 0.5 ? 0.85 - (0.65 * t) / 0.5 : 0.2 + (0.6 * (t - 0.5)) / 0.5;
        back.push([l2.x + l2.w * fx, y2 + l2.h * 0.2 * Math.sin(t * Math.PI * 5)]);
      }
      const bk = await draw(back);
      assert(bk && bk.sn === 1 && bk.p.length === 4 && bk.p[1] === bk.p[3], 'across and back stayed wobbly: ' + JSON.stringify(bk).slice(0, 160));
      assert(Math.abs(bk.p[1] / 10000 - y2) < l2.h * 0.6, `band at ${bk.p[1] / 10000}, the line at ${y2}`);
      await a.evaluate(() => window.A.Ink.undo());
      const z = [];
      for (let i = 0; i <= 10; i++) z.push([l2.x + l2.w * (0.85 - 0.07 * i), y2]);
      for (let i = 1; i <= 6; i++) z.push([l2.x + l2.w * (0.15 + (0.7 * i) / 6), y2 + ((y3 - y2) * i) / 6]);
      for (let i = 1; i <= 10; i++) z.push([l3.x + l3.w * (0.85 - 0.07 * i), y3]);
      const zz = await draw(z);
      // as drawn: its corners on both lines (a straight-sided stroke is kept as its corners)
      const zy = zz ? zz.p.filter((v, i) => i % 2) : [];
      assert(zz && !zz.sn && zz.p.length >= 8 && Math.max(...zy) - Math.min(...zy) > (y3 - y2) * 10000 * 0.6, 'the zigzag became one band: ' + JSON.stringify(zz).slice(0, 160));
      await a.evaluate(() => window.A.Ink.undo());
      return `back: band at ${(bk.p[1] / 10000).toFixed(4)}; zigzag ${zz.p.length / 2} points`;
    });

    await step('Round 45 «حر»: the same wobbly swipe stays as drawn; the choice is kept (inkHlMode); hold still straightens', async () => {
      await a.evaluate(() => window.A.Ink.setHlFree(true));
      assert(await a.evaluate(() => window.A.U.store.get('inkHlMode', null) === 'free'), 'not kept');
      const ln = marks.lines.find((l) => l.p === 1 && l.k === 2).first;
      await a.evaluate((y) => window.A.R.goToY(1, Math.max(0, y - 0.1)), ln.y);
      await T(700);
      const y = ln.y + ln.h / 2;
      await wobble(1, ln.x + ln.w * 0.9, ln.x + ln.w * 0.15, y, ln.h * 0.4, ln.h * 1.2);
      const it = await lastHl(1);
      assert(it && !it.sn && it.p.length > 8, 'free hand was straightened: ' + JSON.stringify(it).slice(0, 160));
      await shot(a, 'ink-a-free');
      await a.evaluate(() => window.A.Ink.undo());
      // hold-to-straighten still works in «حر»
      const b = await ovBox(a, 1);
      const pts = [];
      for (let i = 0; i <= 12; i++) {
        const q = at(b, ln.x + ln.w * 0.85 - ln.w * 0.05 * i, y + (i % 2 ? 0.002 : -0.002));
        pts.push(one(q.x, q.y));
      }
      await touchDrag(a.__cdp, pts, 16, 700);
      await T(250);
      const held = await lastHl(1);
      assert(held && held.sn === 1 && held.p.length === 4, 'hold did not straighten in «حر»: ' + JSON.stringify(held));
      await a.evaluate(() => window.A.Ink.undo());
      await a.evaluate(() => window.A.Ink.setHlFree(false));
      // the two round-45 bands stay (pages 1 and 4); take them off so the counts below are as before
      await a.evaluate(() => window.A.Ink.undo());
      await a.evaluate(() => window.A.Ink.undo());
      const left = (await items(a, 1)).filter((x) => x.t === 'hl').length;
      const l1 = marks.lines.find((l) => l.p === 1 && l.k === 1).first;
      await a.evaluate((yy) => window.A.R.goToY(1, Math.max(0, yy - 0.1)), l1.y);
      await T(700);
      return `free: ${it.p.length / 2} points; hold: straight; hl on p.1 now ${left}`;
    });

    await step('The nib «خط» paints filled quads; the pencil is the pen at 62%', async () => {
      await useTool(a, { tool: 'pen', tip: 'nib' });
      await zig(a, a.__cdp, 1, 0.15, 0.6);
      await useTool(a, { tool: 'pen', tip: 'pencil' });
      await zig(a, a.__cdp, 1, 0.15, 0.7);
      const s = await items(a, 1);
      const nib = s[s.length - 2], pc = s[s.length - 1];
      assert(nib.tip === 'n' && nib.w === 64 && pc.tip === 'c' && pc.c === 'y', JSON.stringify([nib, pc]));
      const r = await a.evaluate(([i1, i2]) => {
        const g = document.querySelector(`.pg-ov[data-p="1"] svg.ink-pen [data-i="${i1}"]`);
        const p = document.querySelector(`.pg-ov[data-p="1"] svg.ink-pen [data-i="${i2}"]`);
        return { g: g && g.tagName, quads: g ? (g.querySelector('path').getAttribute('d').match(/Z/g) || []).length : 0, op: p && getComputedStyle(p).opacity };
      }, [nib.i, pc.i]);
      assert(r.g === 'g' && r.quads > 10 && Math.abs(+r.op - 0.62) < 0.01, JSON.stringify(r));
      // the same items on a canvas (the notebook and the PDF draw with Ink.paint)
      const inked = await a.evaluate((pg) => {
        const d = window.A.Ink._doc(pg);
        const c = document.createElement('canvas');
        c.width = 300;
        c.height = Math.round((300 * d.ar) / 1000);
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
        window.A.Ink.paint(g, d, { box: [0, 0, c.width, c.height], theme: 'day' });
        const px = g.getImageData(0, 0, c.width, c.height).data;
        let n = 0;
        for (let i = 0; i < px.length; i += 4) if (px[i] < 200) n++;
        return n;
      }, 1);
      assert(inked > 200, 'Ink.paint drew ' + inked + ' dark pixels');
      await useTool(a, { tool: 'pen', tip: 'ball' });
      await shot(a, 'ink-a-tips');
    });

    await step('The eraser takes a whole stroke the finger passes over, in one undo step', async () => {
      const s0 = await items(a, 1);
      const target = s0.find((it) => it.t === 'pen' && it.tip === 'c');
      const u0 = (await state(a)).undo;
      await useTool(a, { tool: 'er' });
      const b = await ovBox(a, 1);
      // a short vertical rub across the pencil zigzag
      const x = target.p[4] / 10000, y = target.p[5] / 10000;
      const pts = [0, 1, 2, 3, 4].map((i) => {
        const q = at(b, x, y - 0.02 + i * 0.01);
        return one(q.x, q.y);
      });
      await touchDrag(a.__cdp, pts, 20);
      await T(200);
      const s1 = await items(a, 1);
      assert(!s1.some((it) => it.i === target.i), 'still there');
      assert(s1.length === s0.length - 1, `${s0.length} → ${s1.length}`);
      const st = await state(a);
      assert(st.undo === u0 + 1, 'undo steps ' + st.undo);
      const last = await a.evaluate(() => window.A.Ink.steps()[0].label);
      assert(/مسح/.test(last), 'label ' + last);
      await useTool(a, { tool: 'pen' });
    });

    await step('Undo and redo across two pages: undoing a step on a page not on screen goes there first', async () => {
      await a.evaluate(() => window.A.R.goToY(3, 0.3));
      await T(600);
      await zig(a, a.__cdp, 3, 0.3, 0.45);
      assert((await items(a, 3)).length === 1, 'no stroke on page 3');
      await a.evaluate(() => window.A.R.goToY(1, 0.3));
      await T(800);
      const cur0 = await a.evaluate(() => window.A.R.current().page);
      assert(cur0 === 1, 'on page ' + cur0);
      await a.evaluate(() => window.A.Ink.undo());
      await until(a, 'went to page 3', () => window.A.R.current().page === 3, null, 5000);
      assert((await items(a, 3)).length === 0, 'page 3 still inked');
      const toast = await a.evaluate(() => (document.querySelector('#toasts') || document.body).textContent);
      assert(/ص\s*٣/.test(toast), 'no toast: ' + toast.slice(-80));
      // and the page-1 eraser step is next
      const n1 = (await items(a, 1)).length;
      await a.evaluate(() => window.A.Ink.undo());
      await T(500);
      assert((await items(a, 1)).length === n1 + 1, 'the erased stroke did not come back');
      await a.evaluate(() => window.A.Ink.redo());
      await a.evaluate(() => window.A.Ink.redo());
      await T(500);
      assert((await items(a, 1)).length === n1 && (await items(a, 3)).length === 1, 'redo');
      const st = await state(a);
      assert(st.redo === 0 && st.undo >= 6, JSON.stringify(st));
      // undoTo: back to before the page-3 stroke, then forward again
      const steps = await a.evaluate(() => window.A.Ink.steps());
      await a.evaluate((n) => window.A.Ink.undoTo(n), steps[0].n);
      await T(300);
      assert((await items(a, 3)).length === 0 && (await state(a)).redo === 1, 'undoTo');
      await a.evaluate(() => window.A.Ink.redo());
      await T(300);
    });

    await step('The cap: a page holds 600 items at most; past that nothing is kept and a toast says so', async () => {
      const r = await a.evaluate((b) => {
        const Ink = window.A.Ink;
        const add = [];
        for (let i = 0; i < 600; i++) add.push({ t: 'pen', c: 'k', w: 18, p: [100 + (i % 30) * 300, 200 + Math.floor(i / 30) * 400] });
        const ok = Ink.apply(b, 4, { add, label: 'test' });
        const more = Ink.apply(b, 4, { add: [{ t: 'pen', c: 'k', w: 18, p: [5000, 5000] }], label: 'test' });
        return { ok, more, n: Ink._doc(4).s.length, toast: document.querySelector('#toasts') ? document.querySelector('#toasts').textContent : '' };
      }, bookId);
      assert(r.ok && !r.more && r.n === 600, JSON.stringify(r));
      assert(/اتملت/.test(r.toast), 'toast: ' + r.toast.slice(-60));
      await a.evaluate(() => window.A.Ink.undo());
      await T(300);
      assert(!(await doc(a, 4)) || (await items(a, 4)).length === 0, 'page 4 not emptied');
    });

    await step('Saved: one document per inked page at data/users/<me>/my/ink/<book>~<page>, with its picture', async () => {
      await a.evaluate(() => window.A.Ink.flush());
      await T(1500);
      const rows = await inkRows(env);
      const live = rows.filter((r) => !r.deleted);
      const ids = live.map((r) => r.id).sort();
      assert(ids.join() === [`${bookId}~1`, `${bookId}~3`].join(), 'docs ' + ids.join());
      const d1 = live.find((r) => r.id === `${bookId}~1`).data;
      assert(d1.b === bookId && d1.page === 1 && d1.by === me && d1.v === 1 && d1.ar > 1300 && d1.ar < 1500, JSON.stringify(Object.assign({}, d1, { s: d1.s.length, th: !!d1.th })));
      assert(Array.isArray(d1.s) && d1.s.length === (await items(a, 1)).length, 'items');
      assert(/^data:image\/jpeg/.test(d1.th || '') && d1.th.length <= 24000 && Array.isArray(d1.thb) && d1.thb.length === 4, 'picture ' + (d1.th || '').length + ' ' + JSON.stringify(d1.thb));
      // the page emptied by undo was deleted, never left as an empty document
      const p4 = rows.find((r) => r.id === `${bookId}~4`);
      assert(!p4 || p4.deleted, 'page 4: ' + JSON.stringify(p4 && p4.data && p4.data.s && p4.data.s.length));
      const path = (await env.fake.sql("select col from public.docs where id = $1", [`${bookId}~1`]))[0].col;
      assert(path === `data/users/${me}/my/ink`, path);
      return `${d1.s.length} items, picture ${Math.round(d1.th.length / 1024)} KB`;
    });

    await step('Night paper: named inks take their night colours, the highlighter layer screens at 30%', async () => {
      await useTool(a, { tool: 'pen', tip: 'ball', ball: { c: 'r', w: 28 } });
      await a.evaluate(() => window.A.R.goToY(1, 0.2));
      await T(500);
      await zig(a, a.__cdp, 1, 0.55, 0.3);
      const it = (await items(a, 1)).slice(-1)[0];
      assert(it.c === 'r', 'colour ' + it.c);
      const col = (sel) => a.$eval(sel, (e) => getComputedStyle(e).stroke);
      const sel = `.pg-ov[data-p="1"] svg.ink-pen [data-i="${it.i}"]`;
      const day = await col(sel);
      await a.evaluate(() => document.querySelector('.rd').dataset.theme = 'night');
      await T(200);
      const night = await col(sel);
      const hl = await a.$eval('.pg-ov[data-p="1"] > svg.ink-hl', (e) => [getComputedStyle(e).mixBlendMode, getComputedStyle(e).opacity]);
      await shot(a, 'ink-a-night');
      await a.evaluate(() => document.querySelector('.rd').dataset.theme = 'day');
      assert(day === 'rgb(210, 59, 59)' && night === 'rgb(255, 123, 114)', `${day} / ${night}`);
      assert(hl[0] === 'screen' && Math.abs(+hl[1] - 0.3) < 0.01, 'layer ' + hl);
      await useTool(a, { ball: { c: 'k', w: 28 } });
    });

    await step('«تم»: the pages trim again around the ink, a stroke in the blank foot of the page stays in view', async () => {
      await a.evaluate(() => window.A.R.goToY(2, 0.75));
      await T(600);
      const b = await ovBox(a, 2);
      const fy = 0.955;
      const q0 = at(b, 0.3, fy), q1 = at(b, 0.6, fy + 0.01);
      await touchDrag(a.__cdp, [one(q0.x, q0.y), one((q0.x + q1.x) / 2, q0.y + 4), one(q1.x, q1.y)], 20);
      await T(200);
      assert((await items(a, 2)).length === 1, 'no stroke');
      const whole = await a.$$eval('.pg', (els) => els.filter((e) => e.classList.contains('trim')).map((e) => e.dataset.p));
      assert(!whole.length, 'trimmed while the pen is on: ' + whole);
      await pen(a, false);
      await T(900);
      const trimmed = await a.$$eval('.pg', (els) => els.filter((e) => e.classList.contains('trim')).map((e) => e.dataset.p));
      assert(trimmed.length, 'nothing trimmed again after «تم»');
      const cut = await a.$eval('.pg[data-p="2"]', (e) => [e.classList.contains('trim'), parseFloat(e.style.getPropertyValue('--cy1'))]);
      const bottom = 1 - cut[1] / 100;
      assert(bottom >= fy + 0.01, `the band ends at ${bottom}, the ink is at ${fy}`);
      const svg = await a.$$eval('.pg-ov[data-p="2"] > svg.ink-pen path[data-i]', (e) => e.length);
      assert(svg === 1, 'ink hidden after «تم»: ' + svg);
      return `page 2 shows to ${bottom.toFixed(3)}${cut[0] ? ' (trimmed)' : ''}`;
    });

    await step('Reopen the book: the ink is on its pages (from the server)', async () => {
      const n1 = (await items(a, 1)).length;
      await a.evaluate(() => window.A.R.close());
      await T(6000); // past the 5 s the editing copy is kept for
      await openBook(a, bookId, 1);
      const d = await doc(a, 1);
      assert(d && d.s.length === n1, 'items ' + (d && d.s.length));
      const svg = await a.$$eval('.pg-ov[data-p="1"] > svg.ink-l [data-i]', (e) => e.length);
      assert(svg === n1, 'drawn ' + svg + ' of ' + n1);
      const st = await state(a);
      assert(st.undo === 0 && !st.on, 'stack kept: ' + JSON.stringify(st));
      await shot(a, 'ink-a-reopen');
    });

    /* ================= across packages ================= */
    await step('The eye: the chip «خط إيدي» with the inked pages, turning my ink off and on', async () => {
      await a.click('#rd-eye');
      await a.waitForSelector('#rd-mk .mk-ink');
      const t = await a.textContent('#rd-mk .mk-ink');
      assert(/٣/.test(t), 'chip: ' + t);
      await shot(a, 'ink-x-eye');
      await a.click('#rd-mk .mk-ink');
      await T(400);
      assert(await a.evaluate(() => window.A.U.store.get('rdInkShow', true) === false), 'still on');
      assert(!(await a.$('.pg-ov[data-p="1"] > svg.ink-l')), 'ink still drawn');
      await a.click('#rd-mk .mk-ink');
      await T(400);
      assert(await a.$('.pg-ov[data-p="1"] > svg.ink-l'), 'ink not back');
      await a.click('#rd-mk [data-act="mk-close"]');
    });

    await step('«صفحة نضيفة» hides my ink; the pen on brings it back as «بتاعي بس»', async () => {
      await a.evaluate(() => window.A.R.setMarks('none', true));
      await T(400);
      assert(!(await a.$('.pg-ov[data-p="1"] > svg.ink-l')), 'shown on a clean page');
      await pen(a, true);
      assert(await a.evaluate(() => window.A.R.marksPref()) === 'mine', 'marks ' + (await a.evaluate(() => window.A.R.marksPref())));
      assert(await a.$('.pg-ov[data-p="1"] > svg.ink-l'), 'not shown with the pen on');
      await pen(a, false);
      await a.evaluate(() => window.A.R.setMarks('all', true));
    });

    await step('Page by page: one finger draws, a sideways two-finger swipe turns the page', async () => {
      await a.evaluate(() => window.A.R.close());
      await a.evaluate(() => {
        const U = window.A.U;
        U.store.set('readerPrefs', Object.assign({}, U.store.get('readerPrefs', {}), { paged: true }));
      });
      await openBook(a, bookId, 2);
      assert(await a.$('.rd.paged'), 'not page by page');
      if ((await a.evaluate(() => window.A.R.current().page)) !== 2) await a.evaluate(() => window.A.R.goTo(2));
      await until(a, 'on page 2', () => window.A.R.current().page === 2, null, 5000);
      await T(600);
      await pen(a, true);
      const n0 = (await items(a, 2)).length;
      const bx = await ovBox(a, 2);
      const hitEl = await a.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className) + ' ' + e.tagName + ' p=' + (e.dataset && e.dataset.p); }, [bx.x + bx.w * 0.35, bx.y + bx.h * 0.4]);
      await zig(a, a.__cdp, 2, 0.3, 0.4);
      assert((await items(a, 2)).length === n0 + 1, 'no stroke page by page; under the finger: ' + hitEl + ' box ' + JSON.stringify(bx) + ' cur ' + (await a.evaluate(() => window.A.R.current().page)));
      const c0 = await a.evaluate(() => window.A.R.current().page);
      await twoFinger(a.__cdp, 195, 420, 160, 0);
      await until(a, 'turned', (c) => window.A.R.current().page !== c, c0, 5000);
      const c1 = await a.evaluate(() => window.A.R.current().page);
      // an Arabic book: a swipe to the right is the next page
      assert(c1 === c0 + 1, `page ${c0} → ${c1}`);
      assert((await items(a, c1)).length === (c1 === 3 ? 1 : 0), 'the swipe drew');
      await shot(a, 'ink-x-paged');
      await pen(a, false);
      await a.evaluate(() => window.A.R.close());
      await a.evaluate(() => {
        const U = window.A.U;
        U.store.set('readerPrefs', Object.assign({}, U.store.get('readerPrefs', {}), { paged: false }));
      });
    });

    await step('Sideways (844×390): a stroke lands in page fractions too', async () => {
      await a.setViewportSize({ width: 844, height: 390 });
      await T(500);
      await openBook(a, bookId, 1);
      assert(await a.$('.rd.land'), 'not sideways');
      await pen(a, true);
      await a.evaluate(() => window.A.R.goToY(1, 0.4));
      await T(500);
      const n0 = (await items(a, 1)).length;
      const b = await ovBox(a, 1);
      const fy = (195 - b.y) / b.h;
      await zig(a, a.__cdp, 1, 0.3, fy);
      const s = await items(a, 1);
      assert(s.length === n0 + 1, 'no stroke');
      const p = s[s.length - 1].p;
      assert(Math.abs(p[0] - 3000) < 60 && Math.abs(p[1] - fy * 10000) < 60, 'at ' + p.slice(0, 2));
      await shot(a, 'ink-x-sideways');
      await a.evaluate(() => window.A.Ink.undo());
      await pen(a, false);
      await a.evaluate(() => window.A.R.close());
      await a.setViewportSize({ width: 390, height: 844 });
      await T(500);
    });

    await step('Offline then online: the ink waits on the phone and goes out when the connection is back', async () => {
      await openBook(a, bookId, 1);
      await pen(a, true);
      await a.context().setOffline(true);
      await a.evaluate(() => window.dispatchEvent(new Event('offline')));
      const n0 = (await items(a, 1)).length;
      await zig(a, a.__cdp, 1, 0.4, 0.15);
      await a.evaluate(() => window.A.Ink.flush());
      await T(800);
      const obx = await a.evaluate(() => window.A.Ink._obx());
      assert(obx === `inkOut:${await a.evaluate(() => window.A.P.circle().id)}:${me}`, 'outbox key ' + obx);
      const waiting = await a.evaluate((k) => Object.keys(window.A.U.store.get(k, {})), obx);
      assert(waiting.length === 1, 'waiting ' + waiting);
      const row0 = (await inkRows(env)).find((r) => r.id === `${bookId}~1`);
      assert(row0.data.s.length === n0, 'reached the server offline');
      assert((await items(a, 1)).length === n0 + 1, 'not shown offline');
      await a.context().setOffline(false);
      await a.evaluate(() => window.dispatchEvent(new Event('online')));
      await until(a, 'sent', (k) => !Object.keys(window.A.U.store.get(k, {})).length, obx, 10000);
      const row1 = (await inkRows(env)).find((r) => r.id === `${bookId}~1`);
      assert(row1.data.s.length === n0 + 1, 'server has ' + row1.data.s.length);
      assert(typeof row1.data.at === 'string' && !isNaN(Date.parse(row1.data.at)) && /^\d{4}-\d\d-\d\dT/.test(row1.data.at), 'at is not an ISO time: ' + JSON.stringify(row1.data.at));
      await pen(a, false);
    });

    await step('The ink outbox is per circle: another circle\'s waiting ink stays put; the old per-member box is read once', async () => {
      await a.evaluate(() => window.A.R.close());
      await T(300);
      const cid = await a.evaluate(() => window.A.P.circle().id);
      const row = (await inkRows(env)).find((r) => r.id === `${bookId}~1`);
      const it = { i: 'zzOld1', t: 'pen', c: 'k', w: 40, p: [2000, 6000, 3000, 6500, 4000, 6000] };
      const other = 'circle-elsewhere';
      // page 9 has never been inked here (no editing copy), so the waiting body is what goes out
      const body = { b: bookId, page: 9, by: me, at: Date.now(), v: 1, ar: row.data.ar, s: [it] };
      await a.evaluate(([me, other, body]) => {
        const { U } = window.A;
        // waiting from before the change (one box per member, a number for its time), and in another circle
        U.store.set('inkOut:' + me, { [`${body.b}~9`]: body });
        U.store.set(`inkOut:${other}:${me}`, { 'b-else~3': Object.assign({}, body, { b: 'b-else', page: 3 }) });
      }, [me, other, body]);
      await a.evaluate(() => window.dispatchEvent(new Event('online')));
      await until(a, 'old box moved and sent', ([me, k]) => !window.A.U.store.get('inkOut:' + me, null) && !Object.keys(window.A.U.store.get(k, {})).length, [me, `inkOut:${cid}:${me}`], 15000);
      let row9 = null;
      for (let i = 0; i < 30 && !row9; i++) {
        row9 = (await inkRows(env)).find((r) => r.id === `${bookId}~9` && !r.deleted);
        if (!row9) await T(300);
      }
      assert(row9 && row9.data.s.some((x) => x.i === 'zzOld1'), 'the old box\'s ink did not reach the server');
      assert(typeof row9.data.at === 'string' && /^\d{4}-\d\d-\d\dT/.test(row9.data.at), 'an old number time went out as ' + JSON.stringify(row9.data.at));
      await until(a, 'page 9 came back', (b) => window.A.S.myInk.has(b + '~9'), bookId, 8000);
      const left = await a.evaluate(([me, other]) => window.A.U.store.get(`inkOut:${other}:${me}`, {}), [me, other]);
      assert(Object.keys(left).length === 1, 'the other circle\'s box was touched: ' + JSON.stringify(Object.keys(left)));
      assert(!(await inkRows(env)).some((r) => r.id === 'b-else~3'), 'the other circle\'s ink was written here');
      // clean up: take the test page out again
      await a.evaluate((b) => window.A.Ink.apply(b, 9, { rm: ['zzOld1'] }), bookId);
      await a.evaluate(() => window.A.Ink.flush());
      await a.evaluate(([me, other]) => window.A.U.store.del(`inkOut:${other}:${me}`), [me, other]);
      await until(a, 'page 9 gone', (b) => !window.A.Ink.pagesOf(b).some((d) => d.page === 9), bookId, 5000);
    });

    await step('A private book: the pen works there too, its ink stays in my own tree', async () => {
      await a.evaluate(() => window.A.R.close());
      const pid = 'my-inktest';
      await a.evaluate(async ([src, id]) => {
        const { D, S } = window.A;
        const bk = Object.assign({}, S.books.get(src));
        delete bk.id;
        delete bk.wirds;
        bk.title = 'كتاب ليا لوحدي';
        await D.set(D.myBookPath(id), bk);
      }, [bookId, pid]);
      await until(a, 'private book', (id) => window.A.S.myBooks.has(id), pid);
      await openBook(a, pid, 1);
      assert(await a.$('.rd-title .rd-lock'), 'not opened as a private book');
      await pen(a, true);
      await zig(a, a.__cdp, 1, 0.3, 0.3);
      assert((await items(a, 1)).length === 1, 'no stroke');
      await pen(a, false);
      await T(800);
      const rows = await env.fake.sql("select col, id from public.docs where id like 'my-inktest~%'");
      assert(rows.length === 1 && rows[0].col === `data/users/${me}/my/ink` && rows[0].id === `${pid}~1`, JSON.stringify(rows));
      const shared = await env.fake.sql("select col from public.docs where data::text like '%my-inktest%' and col not like 'data/users/%'");
      assert(!shared.length, 'outside my tree: ' + JSON.stringify(shared));
      await a.evaluate(() => window.A.R.close());
    });

    await step('A read-only member sees no «قلم» tile and P does nothing', async () => {
      await a.evaluate(() => window.A.R.close());
      await a.evaluate(() => {
        window.A.S.readOnly = true;
      });
      await openBook(a, bookId, 1);
      const tile = await a.$('.rd-tools [data-tool="ink"], .rd-tools [data-ink], .rd-tools .tool-ink');
      assert(!tile, 'a tile shows');
      await a.keyboard.press('p');
      await T(300);
      assert((await a.$eval('.rd', (e) => e.dataset.mode)) === 'none', 'P turned the pen on');
      await a.evaluate(() => window.A.R.close());
      await a.evaluate(() => {
        window.A.S.readOnly = false;
      });
    });

    await step('With the tile (ink-ui.js): P turns the pen on and off', async () => {
      const hasUI = await a.evaluate(() => !!(window.A.InkUI && window.A.InkUI.tile));
      if (!hasUI) return 'ink-ui.js not in yet: skipped';
      await openBook(a, bookId, 1);
      await a.keyboard.press('p');
      await until(a, 'on', () => document.querySelector('.rd').dataset.mode === 'ink');
      await a.keyboard.press('p');
      await until(a, 'off', () => document.querySelector('.rd').dataset.mode === 'none');
      await a.evaluate(() => window.A.R.close());
    });

    await step('No console errors', async () => {
      const errs = (a.__errors || []).filter((e) => !/favicon|fonts|404|ERR_INTERNET_DISCONNECTED|Failed to fetch|net::|write failed|ink save|snapshot/.test(e));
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
