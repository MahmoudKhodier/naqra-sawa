#!/usr/bin/env node
/*
 * «قلم», package C (site/js/ink-tools.js): the lasso (a loop selects the right items; move, resize, recolour, each
 * one undo step; duplicate; copy and paste on another page; delete), text boxes (Arabic and English keep their line
 * breaks after the book is opened again; an empty box leaves nothing), shapes (line, arrow, box, circle), a held
 * closed pen loop becoming a circle or a box, the precise eraser cutting one stroke into two, and «خلّيه تظليل»
 * making a note and taking the band away. A phone (390 × 844, touch), the 4-page Arabic book of heads.js.
 *
 *   node tests/e2e/ink-tools.js      → pictures in .ui-climb/notes30/inkC-shots (light, dark, night paper)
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
const OUT = path.join(__dirname, '..', '..', '.ui-climb', 'notes30', 'inkC-shots');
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
/* touch through CDP, as in reader.js */
async function touchDrag(cdp, pts, stepMs = 16, holdMs = 0) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
  for (let i = 1; i < pts.length; i++) {
    await T(stepMs);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pts[i]] });
  }
  await T(stepMs + holdMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function tap(cdp, x, y) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await T(40);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const line = (a, b, n = 10) => Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
async function shot(p, name) {
  fs.mkdirSync(OUT, { recursive: true });
  await p.addStyleTag({ content: '#toasts { visibility: hidden !important; }' });
  await T(250);
  await p.screenshot({ path: path.join(OUT, name + '.png') });
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const vp = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
  let a, cdp, bookId;
  // page helpers (in the page)
  const S = () => a.evaluate(() => window.A.Ink._state());
  const doc = (pg) => a.evaluate((pg) => JSON.parse(JSON.stringify(window.A.Ink._doc(pg) || { s: [] })), pg);
  const setTool = (patch) => a.evaluate((pt) => window.A.Ink.set(pt), patch);
  const seed = (pg, items) => a.evaluate(([b, pg, items]) => window.A.Ink.apply(b, pg, { add: items, label: 'pen' }), [bookId, pg, items]);
  /** Units on page pg (x, y out of 10000) → a point on the screen. */
  const at = async (pg, x, y) => {
    const r = await a.$eval(`.pg-ov[data-p="${pg}"]`, (e) => {
      const b = e.getBoundingClientRect();
      return { l: b.left, t: b.top, w: b.width, h: b.height };
    });
    return { x: r.l + (x / 10000) * r.w, y: r.t + (y / 10000) * r.h };
  };
  /** Put the page on screen with the spot y (0–1) a third down. */
  const show = async (pg, y = 0.3) => {
    await a.evaluate(([pg, y]) => window.A.R.goToY(pg, Math.max(0, y)), [pg, y - 0.2]);
    await T(500);
  };
  const clearPage = async (pg) => {
    await a.evaluate(([b, pg]) => {
      const d = window.A.Ink.get(b, pg);
      if (d && d.s.length) window.A.Ink.apply(b, pg, { rm: d.s.map((it) => it.i), label: 'clear' });
      window.A.Ink.select(null);
    }, [bookId, pg]);
    await T(150);
  };
  const pen = (i, x0, y0, x1, y1, extra = {}) => Object.assign({ t: 'pen', i, c: 'k', w: 28, p: [x0, y0, (x0 + x1) / 2, (y0 + y1) / 2 + 20, x1, y1] }, extra);

  try {
    await step('A circle of one, the 4-page book, the pen on', async () => {
      const PDF = path.join(os.tmpdir(), 'naqra-inkc-test.pdf');
      await Book.make(browser, PDF);
      const U1 = await H.newUser(browser, env, 'inkc@test.local', vp);
      a = U1.page;
      await a.fill('#cn-name', 'حلقة القلم');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'محمود');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => {
        window.A.Goals && (window.A.Goals.off = true);
        window.A.U.store.set('rdFocusOffered', window.A.U.today());
        // the one-time tips are B's: they are seen here already
        window.A.U.store.set('inkPrefs', { tips: { fingers: 9, hold: 9, mouse: 9, stylus: 9 } });
      });
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.fill('#ab-title', 'الخلافة الراشدة').catch(() => {});
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '4');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length), null, { timeout: 20000 });
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      await a.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
      await T(300);
      await a.evaluate((id) => window.A.R.open(id, { page: 1 }), bookId);
      await a.waitForSelector('.pg[data-p="1"] canvas', { timeout: 20000 });
      await T(1200);
      if (!(await a.isVisible('.rd-tools [data-tool="ink"]'))) await a.click('.rd .rd-dockb');
      await a.click('.rd-tools [data-tool="ink"]');
      await until(a, 'the pen on', () => window.A.Ink._state().on);
      cdp = await a.context().newCDPSession(a);
      await a.evaluate(() => window.A.InkUI && window.A.InkUI.card && window.A.InkUI.card(null));
      return 'book ' + bookId;
    });

    await step('Lasso: a loop takes the strokes with most of their points inside, and leaves the others', async () => {
      await clearPage(1);
      await seed(1, [pen('a', 2000, 3000, 3200, 3050), pen('b', 2200, 3400, 3000, 3450), pen('c', 6500, 4600, 8000, 4700), pen('d', 3000, 3800, 5600, 3850), { t: 'sh', i: 'e', f: 'rc', c: 'r', w: 28, p: [2300, 3150, 2900, 3300] }]);
      await setTool({ tool: 'las' });
      await show(1, 0.33);
      // a loop round 1500..4000 × 2700..4100: a, b and the box in; c far; d has only 2 of its 3 points' worth inside? (its middle is at 4300: 1 of 3 points in)
      const loop = [[1500, 2700], [4000, 2700], [4000, 4100], [1500, 4100], [1500, 2750]];
      const pts = [];
      for (let i = 0; i < loop.length - 1; i++) for (const q of line({ x: loop[i][0], y: loop[i][1] }, { x: loop[i + 1][0], y: loop[i + 1][1] }, 6)) pts.push(await at(1, q.x, q.y));
      await touchDrag(cdp, pts, 12);
      await until(a, 'a selection', () => !!window.A.Ink.sel());
      const s = (await S()).sel;
      assert(s.p === 1 && s.ids.slice().sort().join() === 'a,b,e', 'selected ' + JSON.stringify(s));
      await a.waitForSelector('.pg[data-p="1"] .ink-sel .ink-bar [data-ink-sel="dup"]');
      const bar = await a.$$eval('.ink-sel .ink-bar [data-ink-sel]', (bs) => bs.map((b) => b.dataset.inkSel));
      assert(bar.join() === 'dup,copy,del', 'bar ' + bar);
      // a tap on empty paper clears it; a tap on a stroke selects that one
      const e = await at(1, 7000, 2000);
      await tap(cdp, e.x, e.y);
      await until(a, 'cleared', () => !window.A.Ink.sel());
      const on = await at(1, 7250, 4670);
      await tap(cdp, on.x, on.y);
      await until(a, 'one', () => (window.A.Ink.sel() || { ids: [] }).ids.join() === 'c');
      return bar.join(' · ');
    });

    await step('Lasso: move, resize and recolour change the document, each one undo step', async () => {
      await a.evaluate(() => window.A.Ink.select(1, ['a', 'b']));
      await T(200);
      const d0 = await doc(1);
      const u0 = (await S()).undo;
      // move: a drag from inside the box, 40px right and 30px down
      const c0 = await at(1, 2600, 3200);
      await touchDrag(cdp, line(c0, { x: c0.x + 40, y: c0.y + 30 }, 8), 16);
      await T(250);
      const d1 = await doc(1);
      const A0 = d0.s.find((x) => x.i === 'a'), A1 = d1.s.find((x) => x.i === 'a');
      const wpx = await a.$eval('.pg-ov[data-p="1"]', (e) => e.getBoundingClientRect().width);
      const dx = ((A1.p[0] - A0.p[0]) / 10000) * wpx;
      assert(Math.abs(dx - 40) < 4, 'moved ' + dx + 'px');
      assert(d1.s.find((x) => x.i === 'c').p[0] === d0.s.find((x) => x.i === 'c').p[0], 'c moved too');
      const order = d1.s.map((x) => x.i).join() === d0.s.map((x) => x.i).join(); // checked last: Ink.apply's job
      assert((await S()).undo === u0 + 1, 'move steps ' + ((await S()).undo - u0));
      // resize: the bottom-right (end side in Arabic too: the box's own corner) corner out by 60px
      const b = await a.$eval('.pg[data-p="1"] .ink-sel', (e) => {
        const r = e.getBoundingClientRect();
        return { r: r.right, b: r.bottom, l: r.left, t: r.top };
      });
      await touchDrag(cdp, line({ x: b.r, y: b.b }, { x: b.r + 60, y: b.b + 30 }, 8), 16);
      await T(250);
      const d2 = await doc(1);
      const A2 = d2.s.find((x) => x.i === 'a');
      assert(A2.w > A1.w * 1.1, 'width did not scale: ' + A1.w + ' → ' + A2.w);
      const len = (it) => Math.hypot(it.p[4] - it.p[0], it.p[5] - it.p[1]);
      const k = len(A2) / len(A1);
      assert(Math.abs(k - A2.w / A1.w) < 0.08, `proportions: length ×${k.toFixed(2)}, width ×${(A2.w / A1.w).toFixed(2)}`);
      assert((await S()).undo === u0 + 2, 'resize steps');
      // recolour through the dot (ink-ui.js sets lasC)
      await setTool({ lasC: 'r' });
      await T(200);
      const d3 = await doc(1);
      assert(d3.s.filter((x) => x.i === 'a' || x.i === 'b').every((x) => x.c === 'r'), 'not red');
      assert(d3.s.find((x) => x.i === 'c').c === 'k', 'c recoloured');
      assert((await S()).undo === u0 + 3, 'recolour steps');
      // undo three times: back as it was
      await a.evaluate(() => (window.A.Ink.undo(), window.A.Ink.undo(), window.A.Ink.undo()));
      await T(200);
      const d4 = await doc(1);
      assert(JSON.stringify(d4.s) === JSON.stringify(d0.s), 'undo did not bring it back');
      assert(order, 'a move changed the drawing order (Ink.apply puts re-added items back in reverse)');
      return `moved ${dx.toFixed(0)}px, scaled ×${k.toFixed(2)}`;
    });

    await step('Lasso corners: 14px dots with 44px touch areas; a drag from the area off the page edge resizes', async () => {
      // a stroke along page 2's top edge, so its top corners' touch areas stick out into the gap above the page
      await seed(2, [pen('h', 3000, 40, 4200, 260)]);
      try {
      await setTool({ tool: 'las' });
      await show(1, 1); // page 1's foot near the top of the screen: page 2's top edge well under the top bar
      const sel0 = await a.evaluate(() => (window.A.InkTools.select(2, ['h']), window.A.Ink.sel())); // the lasso's own select draws the box
      assert(sel0 && sel0.p === 2, 'select ' + JSON.stringify(sel0));
      await a.waitForSelector('.pg[data-p="2"] .ink-sel .ink-h.ne', { timeout: 5000 }).catch(async () => {
        throw new Error('no box: ' + JSON.stringify(await a.evaluate(() => ({ sel: window.A.Ink.sel(), boxes: [...document.querySelectorAll('.ink-sel')].map((e) => e.parentNode.dataset.p + ':' + e.outerHTML.slice(0, 160)), doc: window.A.Ink._doc(2) }))));
      });
      await T(200);
      const m = await a.$eval('.pg[data-p="2"] .ink-sel .ink-h.ne', (e) => {
        const r = e.getBoundingClientRect(), af = getComputedStyle(e, '::after');
        const ov = e.closest('.pg').querySelector('.pg-ov').getBoundingClientRect();
        return { w: r.width, h: r.height, aw: parseFloat(af.width), ah: parseFloat(af.height), pe: getComputedStyle(e).pointerEvents, cx: r.left + r.width / 2, cy: r.top + r.height / 2, ovT: ov.top };
      });
      assert(m.w <= 16 && m.h <= 16, 'the dot grew: ' + m.w + '×' + m.h);
      assert(m.aw >= 44 && m.ah >= 44, 'touch area ' + m.aw + '×' + m.ah);
      assert(m.pe === 'auto', 'the dot takes no touches: ' + m.pe);
      // a point 16px out and a little up from the dot's centre (the box's bar is just above it): off the page, inside
      // the dot's touch area
      const x = m.cx + 16, y = m.cy - 5;
      assert(y < m.ovT, `the point is on the page (${y.toFixed(0)} ≥ ${m.ovT.toFixed(0)})`);
      const topB = await a.$eval('.rd-top', (e) => e.getBoundingClientRect().bottom);
      assert(y > topB + 4, `the page's top is under the top bar (${y.toFixed(0)} / ${topB.toFixed(0)})`);
      const hit = await a.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e && e.closest('.ink-h.ne') ? true : e ? e.tagName + '.' + e.className : null; }, [x, y]);
      assert(hit === true, 'the touch area is not under the finger 16px from the dot: ' + hit);
      const w0 = (await doc(2)).s.find((q) => q.i === 'h').w;
      await touchDrag(cdp, line({ x, y }, { x: x + 50, y: y - 30 }, 8), 16);
      await T(250);
      const it = (await doc(2)).s.find((q) => q.i === 'h');
      assert(it && it.w > w0, 'no resize from the touch area: width ' + w0 + ' → ' + (it && it.w));
      return `dot ${m.w}×${m.h}, area ${m.aw}×${m.ah}, start ${(m.ovT - y).toFixed(0)}px above the page, width ${w0} → ${it.w}`;
      } finally {
        // the steps after expect page 2 without it
        await a.evaluate((b) => (window.A.InkTools.select(null), window.A.Ink.apply(b, 2, { rm: ['h'], label: 'clear' })), bookId);
        await T(150);
      }
    });

    await step('Duplicate, then copy and paste on another page; delete is one step', async () => {
      await a.evaluate(() => window.A.Ink.select(1, ['a', 'e']));
      await T(250);
      const n0 = (await doc(1)).s.length;
      await a.click('.ink-sel [data-ink-sel="dup"]');
      await T(250);
      const d1 = await doc(1);
      assert(d1.s.length === n0 + 2, 'dup made ' + (d1.s.length - n0));
      const s1 = (await S()).sel;
      assert(s1.ids.length === 2 && !s1.ids.includes('a'), 'the copies are selected: ' + s1.ids);
      await a.click('.ink-sel [data-ink-sel="copy"]');
      await T(150);
      assert(await a.evaluate(() => window.A.InkTools.canPaste()), 'nothing to paste');
      await a.evaluate(() => window.A.InkTools.paste(2));
      await T(300);
      const d2 = await doc(2);
      assert(d2.s.length === 2 && d2.s.some((x) => x.t === 'sh' && x.f === 'rc'), 'paste on page 2: ' + JSON.stringify(d2.s.map((x) => x.t)));
      assert((await S()).sel.p === 2, 'the pasted ones are selected');
      // delete from the bar
      await show(2, 0.33);
      await a.click('.pg[data-p="2"] .ink-sel [data-ink-sel="del"]');
      await T(250);
      assert(!(await doc(2)).s.length, 'not deleted');
      await a.evaluate(() => window.A.Ink.undo());
      await T(200);
      assert((await doc(2)).s.length === 2, 'undo did not bring the two back');
      await clearPage(2);
      await show(1, 0.33);
    });

    await step('Pictures: the lasso bar (light, dark, night paper)', async () => {
      await a.evaluate(() => window.A.Ink.select(1, ['a', 'b', 'e']));
      await T(300);
      await shot(a, 'lasso-light');
      await a.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await shot(a, 'lasso-dark');
      await a.evaluate(() => (document.querySelector('.rd').dataset.theme = 'night'));
      await shot(a, 'lasso-night');
      await a.evaluate(() => {
        document.querySelector('.rd').dataset.theme = 'day';
        document.documentElement.setAttribute('data-theme', 'light');
        window.A.Ink.select(null);
      });
    });

    const typeBox = async (pg, x, y, text) => {
      const q = await at(pg, x, y);
      await tap(cdp, q.x, q.y);
      await a.waitForSelector(`.pg[data-p="${pg}"] .ink-ed`);
      if (text) await a.keyboard.insertText(text);
      await T(200);
    };
    const AR_TX = 'معنى الكلمة: الخلافة هي النيابة عن صاحب الشرع في حفظ الدين وسياسة الدنيا به';
    const EN_TX = 'Caliphate: succession to the Prophet in keeping the faith and ruling by it';
    await step('Text: an Arabic box and an English box wrap, and keep their lines after the book is opened again', async () => {
      await clearPage(1);
      await setTool({ tool: 'tx' });
      await show(1, 0.3);
      await typeBox(1, 8800, 2400, AR_TX);
      await shot(a, 'text-typing');
      await a.click('.ink-pill [data-ink-tx="ok"]');
      await T(250);
      await typeBox(1, 1200, 4300, EN_TX);
      await a.click('.ink-pill [data-ink-tx="up"]');
      await a.click('.ink-pill [data-ink-tx="ok"]');
      await T(300);
      const d = await doc(1);
      const ar = d.s.find((x) => x.t === 'tx' && x.d === 'r'), en = d.s.find((x) => x.t === 'tx' && x.d === 'l');
      assert(ar && en, 'boxes: ' + JSON.stringify(d.s.map((x) => [x.t, x.d])));
      assert(ar.tx === AR_TX && en.tx === EN_TX, 'words');
      assert(ar.ls.length >= 2 && en.ls.length >= 2, `lines: ${ar.ls.length}, ${en.ls.length}`);
      assert(ar.ls.join(' ') === AR_TX && en.ls.join(' ') === EN_TX, 'the lines lose words');
      assert(ar.x + ar.w <= 8800 + 2 && ar.x >= 0, 'Arabic box from the right: ' + [ar.x, ar.w]);
      assert(en.x >= 1200 - 2 && en.x + en.w <= 10000, 'English box from the left: ' + [en.x, en.w]);
      assert(en.z === 420, 'أ+ size: ' + en.z);
      const tsp = await a.$$eval('.pg[data-p="1"] svg.ink-l text', (ts) => ts.map((t) => t.querySelectorAll('tspan').length));
      assert(tsp.length === 2 && tsp.includes(ar.ls.length) && tsp.includes(en.ls.length), 'painted lines ' + tsp);
      await shot(a, 'text-light');
      await a.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await shot(a, 'text-dark');
      await a.evaluate(() => (document.querySelector('.rd').dataset.theme = 'night'));
      await shot(a, 'text-night');
      await a.evaluate(() => {
        document.querySelector('.rd').dataset.theme = 'day';
        document.documentElement.setAttribute('data-theme', 'light');
      });
      // open again: the same lines
      await a.evaluate(async (id) => {
        await window.A.Ink.flush();
        window.A.R.close();
      }, bookId);
      await T(800);
      await a.evaluate((id) => window.A.R.open(id, { page: 1 }), bookId);
      await a.waitForSelector('.pg[data-p="1"] canvas', { timeout: 20000 });
      await T(1000);
      const again = await a.evaluate((b) => JSON.parse(JSON.stringify(window.A.Ink.get(b, 1))), bookId);
      const ar2 = again.s.find((x) => x.i === ar.i), en2 = again.s.find((x) => x.i === en.i);
      assert(ar2 && en2 && JSON.stringify(ar2.ls) === JSON.stringify(ar.ls) && JSON.stringify(en2.ls) === JSON.stringify(en.ls), 'lines changed after reopening');
      if (!(await a.isVisible('.rd-tools [data-tool="ink"]'))) await a.click('.rd .rd-dockb');
      await a.click('.rd-tools [data-tool="ink"]');
      await until(a, 'the pen on', () => window.A.Ink._state().on);
      return `Arabic ${ar.ls.length} lines, English ${en.ls.length}`;
    });

    await step('Text: an empty box leaves nothing; a tap on a box opens it again; Esc drops the change', async () => {
      await setTool({ tool: 'tx' });
      await show(1, 0.6);
      const n0 = (await doc(1)).s.length;
      const u0 = (await S()).undo;
      await typeBox(1, 5000, 6500, '');
      await a.click('.ink-pill [data-ink-tx="ok"]');
      await T(250);
      assert((await doc(1)).s.length === n0 && (await S()).undo === u0, 'an empty box left something');
      assert(!(await a.$('.ink-ed')), 'the editor stays');
      // open the English box again, change it, Esc
      await show(1, 0.45);
      const en = (await doc(1)).s.find((x) => x.t === 'tx' && x.d === 'l');
      await typeBox(1, en.x + 300, en.y + 200, ' more');
      const was = await a.$eval('.ink-ed', (e) => e.textContent);
      assert(was.startsWith('Caliphate'), 'opened with ' + was);
      await a.keyboard.press('Escape');
      await T(200);
      assert((await doc(1)).s.find((x) => x.i === en.i).tx === EN_TX, 'Esc kept the change');
    });

    await step('Text: the side handles set the width (words re-wrap, the other edge stays), the grip moves the box; one undo step; kept; Esc drops', async () => {
      const mid = (sel) => a.$eval(sel, (e) => {
        const r = e.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      });
      const open = async (it) => {
        await typeBox(1, it.d === 'r' ? it.x + it.w - 300 : it.x + 300, it.y + 200, '');
        assert((await a.$eval('.ink-ed', (e) => e.textContent)) === it.tx, 'opened another box');
      };
      const drag = async (sel, dx, dy = 0) => {
        const c = await mid(sel);
        await touchDrag(cdp, line(c, { x: c.x + dx, y: c.y + dy }, 10), 16);
        await T(150);
      };
      const done = async () => {
        await a.click('.ink-pill [data-ink-tx="ok"]');
        await T(350);
      };
      const box = async (i) => (await doc(1)).s.find((x) => x.i === i);
      await setTool({ tool: 'tx' });
      await show(1, 0.3);
      const ar0 = (await doc(1)).s.find((x) => x.t === 'tx' && x.d === 'r');
      assert(!ar0.fw, 'a box nobody sized has fw');
      // the end handle (left in Arabic): narrower, more lines, the start (right) edge stays
      let u0 = (await S()).undo;
      await open(ar0);
      assert((await a.$$('.pg[data-p="1"] .ink-eh')).length === 2 && (await a.$('.ink-pill [data-ink-tx="mv"][aria-label]')), 'handles and grip');
      const h0 = await a.$eval('.ink-ed', (e) => e.offsetHeight);
      await drag('.pg[data-p="1"] .ink-eh.e', 170);
      assert((await a.$eval('.ink-ed', (e) => e.offsetHeight)) > h0, 'the words did not re-wrap while dragging');
      assert(await a.evaluate(() => document.activeElement && document.activeElement.classList.contains('ink-ed')), 'the box lost the focus');
      await done();
      const ar1 = await box(ar0.i);
      assert(ar1.fw === 1 && ar1.w < ar0.w - 1500 && ar1.ls.length > ar0.ls.length, 'resized: ' + JSON.stringify([ar1.fw, ar0.w, ar1.w, ar0.ls.length, ar1.ls.length]));
      assert(Math.abs(ar1.x + ar1.w - (ar0.x + ar0.w)) < 120, `the start edge moved: ${ar0.x + ar0.w} → ${ar1.x + ar1.w}`);
      assert(ar1.ls.join(' ') === AR_TX && ar1.tx === AR_TX, 'the words changed');
      assert((await S()).undo === u0 + 1, 'not one undo step');
      await a.evaluate(() => window.A.Ink.undo());
      await T(200);
      const back = await box(ar0.i);
      assert(!back.fw && back.w === ar0.w && JSON.stringify(back.ls) === JSON.stringify(ar0.ls), 'undo did not restore the box');
      await a.evaluate(() => window.A.Ink.redo());
      await T(200);
      // the start handle (right in Arabic): the left edge stays
      u0 = (await S()).undo;
      await open(ar1);
      await shot(a, 'text-handles-light');
      await a.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await shot(a, 'text-handles-dark');
      await a.evaluate(() => (document.querySelector('.rd').dataset.theme = 'night'));
      await shot(a, 'text-handles-night');
      await a.evaluate(() => {
        document.querySelector('.rd').dataset.theme = 'day';
        document.documentElement.setAttribute('data-theme', 'light');
      });
      await drag('.pg[data-p="1"] .ink-eh.s', -60);
      await done();
      const ar2 = await box(ar0.i);
      assert(ar2.fw === 1 && ar2.w < ar1.w - 800 && Math.abs(ar2.x - ar1.x) < 60, `start handle: x ${ar1.x} → ${ar2.x}, w ${ar1.w} → ${ar2.w}`);
      assert((await S()).undo === u0 + 1, 'not one undo step (start)');
      // the grip: an English box nobody sized moves as one object (its lines stay)
      const en0 = (await doc(1)).s.find((x) => x.t === 'tx' && x.d === 'l');
      u0 = (await S()).undo;
      await open(en0);
      await drag('.ink-pill [data-ink-tx="mv"]', -20, 60);
      await done();
      const en1 = await box(en0.i);
      assert(en1.x < en0.x - 200 && en1.y > en0.y + 200, `not moved: ${[en0.x, en0.y]} → ${[en1.x, en1.y]}`);
      assert(JSON.stringify(en1.ls) === JSON.stringify(en0.ls) && Math.abs(en1.w - en0.w) < 80 && en1.fw === 1, 'the move re-wrapped: ' + JSON.stringify([en0.ls.length, en1.ls.length, en0.w, en1.w]));
      assert((await S()).undo === u0 + 1, 'not one undo step (move)');
      await shot(a, 'text-sized');
      // open the book again: the same boxes
      await a.evaluate(async () => {
        await window.A.Ink.flush();
        window.A.R.close();
      });
      await T(800);
      await a.evaluate((id) => window.A.R.open(id, { page: 1 }), bookId);
      await a.waitForSelector('.pg[data-p="1"] canvas', { timeout: 20000 });
      await T(1000);
      const again = await a.evaluate((b) => JSON.parse(JSON.stringify(window.A.Ink.get(b, 1))), bookId);
      for (const it of [ar2, en1]) {
        const k = again.s.find((x) => x.i === it.i);
        assert(k && k.fw === 1 && k.x === it.x && k.y === it.y && k.w === it.w && JSON.stringify(k.ls) === JSON.stringify(it.ls), 'changed after reopening: ' + it.i);
      }
      if (!(await a.isVisible('.rd-tools [data-tool="ink"]'))) await a.click('.rd .rd-dockb');
      await a.click('.rd-tools [data-tool="ink"]');
      await until(a, 'the pen on', () => window.A.Ink._state().on);
      // Esc drops a resize and a move
      await setTool({ tool: 'tx' });
      await show(1, 0.3);
      u0 = (await S()).undo;
      await open(ar2);
      await drag('.pg[data-p="1"] .ink-eh.e', -50);
      await drag('.ink-pill [data-ink-tx="mv"]', 0, 40);
      await a.keyboard.press('Escape');
      await T(300);
      const ar3 = await box(ar2.i);
      assert(!(await a.$('.ink-ed')) && !(await a.$('.ink-eh')), 'the editor stays');
      assert(ar3.x === ar2.x && ar3.y === ar2.y && ar3.w === ar2.w && (await S()).undo === u0, 'Esc kept the change');
      return `Arabic w ${ar0.w} → ${ar1.w} → ${ar2.w} (${ar0.ls.length} → ${ar2.ls.length} lines), English moved by ${en1.x - en0.x}, ${en1.y - en0.y}`;
    });

    await step('Shapes: a line, an arrow, a box and a circle by dragging', async () => {
      await clearPage(1);
      await show(1, 0.4);
      const made = [];
      const spots = { ln: [1500, 2500, 4500, 2600], ar: [5500, 2500, 8500, 3200], rc: [1500, 4000, 4000, 5200], el: [5500, 4000, 8500, 5400] };
      for (const f of ['ln', 'ar', 'rc', 'el']) {
        await setTool({ tool: 'sh', sh: { f, c: 'b', w: 42 } });
        const [x0, y0, x1, y1] = spots[f];
        await touchDrag(cdp, line(await at(1, x0, y0), await at(1, x1, y1), 10), 14);
        await T(200);
        const it = (await doc(1)).s.slice(-1)[0];
        assert(it && it.t === 'sh' && it.f === f && it.c === 'b' && it.w === 42, f + ': ' + JSON.stringify(it));
        assert(Math.abs(it.p[0] - Math.min(x0, f === 'ln' || f === 'ar' ? x0 : x1)) < 60, f + ' corner ' + it.p);
        made.push(f);
      }
      assert((await doc(1)).s.length === 4, 'shapes ' + (await doc(1)).s.length);
      // a tap with the shape tool makes nothing
      const q = await at(1, 5000, 8000);
      await tap(cdp, q.x, q.y);
      await T(200);
      assert((await doc(1)).s.length === 4, 'a tap made a shape');
      await shot(a, 'shapes-light');
      await a.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
      await shot(a, 'shapes-dark');
      await a.evaluate(() => (document.querySelector('.rd').dataset.theme = 'night'));
      await shot(a, 'shapes-night');
      await a.evaluate(() => {
        document.querySelector('.rd').dataset.theme = 'day';
        document.documentElement.setAttribute('data-theme', 'light');
      });
      return made.join(' ');
    });

    await step('Shapes by holding: a closed pen loop held still becomes a circle, a squarish one a box', async () => {
      await clearPage(1);
      await setTool({ tool: 'pen', tip: 'ball' });
      await show(1, 0.45);
      const ar = await a.evaluate((b) => {
        const [w, h] = [document.querySelector('.pg-ov[data-p="1"]').getBoundingClientRect().width, document.querySelector('.pg-ov[data-p="1"]').getBoundingClientRect().height];
        return (h / w) * 1000;
      });
      const circ = [];
      for (let k = 0; k <= 36; k++) circ.push(await at(1, 3000 + 1400 * Math.cos((k / 36) * 2 * Math.PI), 4000 + ((1400 * 1000) / ar) * Math.sin((k / 36) * 2 * Math.PI)));
      await touchDrag(cdp, circ, 12, 700);
      await T(250);
      const c = (await doc(1)).s.slice(-1)[0];
      assert(c && c.t === 'sh' && c.f === 'el', 'circle: ' + JSON.stringify(c && { t: c.t, f: c.f }));
      const sq = [];
      const corners = [[6000, 3000], [8500, 3000], [8500, 3000 + 2500000 / ar], [6000, 3000 + 2500000 / ar], [6000, 3050]];
      for (let i = 0; i < corners.length - 1; i++) for (const q of line({ x: corners[i][0], y: corners[i][1] }, { x: corners[i + 1][0], y: corners[i + 1][1] }, 8)) sq.push(await at(1, q.x, q.y));
      await touchDrag(cdp, sq, 12, 700);
      await T(250);
      const b = (await doc(1)).s.slice(-1)[0];
      assert(b && b.t === 'sh' && b.f === 'rc', 'box: ' + JSON.stringify(b && { t: b.t, f: b.f }));
      return 'circle and box';
    });

    await step('The precise eraser cuts one stroke into two where the ring passed; a shape goes whole', async () => {
      await clearPage(1);
      await seed(1, [{ t: 'pen', i: 'z', c: 'k', w: 28, p: [1000, 5000, 4000, 5000, 7000, 5000, 9000, 5000] }, { t: 'sh', i: 'q', f: 'rc', c: 'r', w: 28, p: [2000, 7000, 4000, 7600] }]);
      await setTool({ tool: 'er', er: { mode: 'p', size: 220 } });
      await show(1, 0.5);
      assert((await S()).tool === 'erp', 'the tool on: ' + (await S()).tool);
      const u0 = (await S()).undo;
      // a short rub straight down across the stroke, in the middle
      await touchDrag(cdp, line(await at(1, 5000, 4700), await at(1, 5000, 5300), 6), 16);
      await T(250);
      const d = await doc(1);
      const pens = d.s.filter((x) => x.t === 'pen');
      assert(pens.length === 2 && !pens.some((x) => x.i === 'z'), 'pieces ' + JSON.stringify(pens.map((x) => x.p)));
      const [l, r] = pens.sort((x, y) => x.p[0] - y.p[0]);
      assert(l.p[0] === 1000 && r.p[r.p.length - 2] === 9000, 'the ends stay');
      assert(l.p[l.p.length - 2] < 5000 && r.p[0] > 5000, 'the cut is round the ring');
      assert((await S()).undo === u0 + 1, 'one step');
      // a tap on the box's edge takes it whole
      await tap(cdp, ...Object.values(await at(1, 2000, 7300)));
      await T(250);
      assert(!(await doc(1)).s.some((x) => x.i === 'q'), 'the box stays');
      await a.evaluate(() => (window.A.Ink.undo(), window.A.Ink.undo()));
      await T(200);
      assert((await doc(1)).s.some((x) => x.i === 'z'), 'undo did not bring the stroke back');
      await setTool({ er: { mode: 's', size: 120 } });
      return `cut at ${l.p[l.p.length - 2]} and ${r.p[0]}`;
    });

    await step('«خلّيه تظليل»: a straightened band, selected, becomes a note and the band goes', async () => {
      await clearPage(1);
      await seed(1, [{ t: 'hl', i: 'h', c: 0, w: 260, sn: 1, p: [2500, 3000, 7500, 3000] }]);
      await setTool({ tool: 'las' });
      await show(1, 0.3);
      const q = await at(1, 5000, 3000);
      await tap(cdp, q.x, q.y);
      await a.waitForSelector('.ink-sel [data-ink-sel="tohl"]');
      const n0 = await a.evaluate(() => window.A.S.notes.size);
      await a.click('.ink-sel [data-ink-sel="tohl"]');
      await a.waitForSelector('.sheet [data-save]', { timeout: 8000 });
      await a.click('.sheet [data-save]');
      await until(a, 'a note', (n0) => window.A.S.notes.size > n0, n0);
      await until(a, 'the band gone', (b) => !(window.A.Ink.get(b, 1) || { s: [] }).s.some((x) => x.i === 'h'), bookId, 6000);
      const n = await a.evaluate(() => [...window.A.S.notes.values()].slice(-1)[0]);
      assert(n.kind === 'hl' && n.page === 1 && Math.abs(n.rect.x - 0.25) < 0.01 && Math.abs(n.rect.w - 0.5) < 0.01, 'note ' + JSON.stringify(n.rect));
      return `rect ${JSON.stringify(n.rect)}`;
    });

    await step('No console errors', async () => {
      const errs = (a.__errors || []).filter((e) => !/favicon|fonts|404|42501|doc_merge/.test(e));
      assert(!errs.length, errs.slice(0, 4).join('\n'));
    });
  } catch (e) {
    console.log('FAIL  (setup) ' + e);
    results.push('FAIL');
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
    const f = results.filter((r) => r === 'FAIL').length;
    console.log(`==== ink-tools: ${results.length - f} passed, ${f} failed`);
    process.exit(f ? 1 : 0);
  }
})();
