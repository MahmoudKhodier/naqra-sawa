#!/usr/bin/env node
/*
 * «قلم», the strip and its cards (ink-ui.js, Package B of .ui-climb/notes30/ink2-fable.md §6.3).
 *
 *   node tests/e2e/ink-ui.js        # PASS/FAIL per step, exit 1 on any FAIL
 *
 * A circle of one, the 4-page Arabic book (mocks/heads-book.js). The «قلم» tile beside «ظلّل / ملاحظة»; the strip at
 * 360×740, 740×360, 568×320 and 1280×800 (every target ≥44px but the track's tiles under 340px, nothing outside the
 * bar; sideways «تم» in the other rail in the back button's place); each card (the dot for every tool, «لون جديد»,
 * «كمان», history) opens and closes by its tile, Esc and back; a drag on the page closes a card and draws, a tap only
 * closes; colour, width and tip are kept per tool; a custom colour is added and removed; the redo pill comes and
 * goes; the tips show the right number of times; light, dark, sepia and night; English mirrors.
 * While ink.js is still a stub (no core yet) the steps that need it run against a small stand-in core installed
 * before the book opens (it says so), and the drawing steps are skipped.
 * Pictures: .ui-climb/notes30/inkB-shots/
 */
'use strict';
const fs = require('fs');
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
const SHOTS = path.join(__dirname, '..', '..', '.ui-climb', 'notes30', 'inkB-shots');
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
    console.log(`FAIL  ${name}  (${Date.now() - t0} ms)\n      ${String((e && e.stack) || e).split('\n').slice(0, process.env.LONGERR ? 25 : 6).join('\n      ')}`);
  }
}
async function until(p, what, fn, arg, timeout = 10000) {
  try {
    await p.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    throw new Error('timed out waiting for: ' + what);
  }
}
async function shot(p, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  await p.addStyleTag({ content: '#toasts { visibility: hidden !important; }' }).catch(() => {});
  await T(250);
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) });
}
const cdpOf = async (p) => (ctx.cdp && ctx.cdpPage === p ? ctx.cdp : ((ctx.cdpPage = p), (ctx.cdp = await p.context().newCDPSession(p))));
async function touchPath(p, pts, stepMs = 16, holdMs = 0) {
  const cdp = await cdpOf(p);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pts[0]] });
  for (let i = 1; i < pts.length; i++) {
    await T(stepMs);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [pts[i]] });
  }
  if (holdMs) await T(holdMs);
  await T(stepMs);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const tapAt = (p, x, y) => touchPath(p, [{ x, y }], 40);
const holdAt = (p, x, y, ms = 800) => touchPath(p, [{ x, y }], 16, ms);
async function centre(p, sel) {
  const b = await p.$eval(sel, (e) => {
    const r = e.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  });
  return { x: b[0], y: b[1] };
}
const tapEl = async (p, sel) => {
  const c = await centre(p, sel);
  await tapAt(p, c.x, c.y);
  await T(250);
};
const state = (p) => p.evaluate(() => Object.assign({ ui: window.A.InkUI._state() }, window.A.Ink._state ? { ink: window.A.Ink._state() } : {}));
const cardOpen = (p) => p.evaluate(() => window.A.InkUI.cardOpen());
const prefs = (p) => p.evaluate(() => window.A.Ink.prefs());

/* A stand-in core while ink.js is a stub: prefs kept in inkPrefs, listeners, an undo stack of labels. Only the
   calls the strip makes (§6.1) and the wiring Ink.attach/mode → InkUI.show/hide. */
async function standIn(p) {
  return p.evaluate(() => {
    const I = window.A.Ink;
    const U = window.A.U;
    const stub = /^\(\)\s*=>\s*\{\s*\}$/.test(String(I.set)) || /^\(\)\s*=>\s*\{\s*\}$/.test(String(I.mode));
    if (!stub) return false;
    const base = I.prefs();
    let pr = Object.assign(base, U.store.get('inkPrefs', {}) || {});
    const fns = new Set();
    const emit = (w) => fns.forEach((f) => f(w));
    let undo = [];
    let redo = [];
    let c = null;
    let on = false;
    I.prefs = () => JSON.parse(JSON.stringify(pr));
    I.set = (patch) => {
      pr = Object.assign({}, pr, patch);
      U.store.set('inkPrefs', pr);
      emit('tool');
    };
    I.on = (f) => (fns.add(f), () => fns.delete(f));
    I.canUndo = () => undo.length > 0;
    I.canRedo = () => redo.length > 0;
    I.steps = () => undo.map((s, i) => ({ n: i, label: s.label, p: s.p, at: s.at }));
    I.undo = () => {
      if (undo.length) redo.push(undo.pop());
      emit('stack');
    };
    I.redo = () => {
      if (redo.length) undo.push(redo.pop());
      emit('stack');
    };
    I.undoTo = (n) => {
      while (undo.length > n) redo.push(undo.pop());
      emit('stack');
    };
    I._push = (label, pg) => {
      undo.push({ label, p: pg || 1, at: Date.now() });
      redo = [];
      emit('stack');
    };
    I.attach = (x) => (c = x);
    I.detach = () => {
      if (on) window.A.InkUI.hide();
      on = false;
      undo = [];
      redo = [];
    };
    I.mode = (x) => {
      on = !!x;
      if (on) window.A.InkUI.show(c);
      else window.A.InkUI.hide();
    };
    I.back = () => !!(window.A.InkUI.back && window.A.InkUI.back());
    I._state = () => ({ on, tool: pr.tool, sel: null, undo: undo.length, redo: redo.length, card: window.A.InkUI.cardOpen(), pages: {} });
    window.__inkStandIn = true;
    return true;
  });
}

async function openBook(p, page = 1) {
  await p.evaluate(({ id, page }) => window.A.R.open(id, { page }), { id: ctx.book, page });
  await until(p, 'page painted', () => [...document.querySelectorAll('.pg canvas')].some((c) => c.width > 100), null, 30000);
  await T(700);
}
const closeBook = (p) => p.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
async function showBars(p) {
  if (await p.$('.rd.ui-off')) {
    const vp = p.viewportSize();
    await tapAt(p, vp.width / 2, vp.height / 2);
    await T(450);
  }
}
/** The pen on: upright the tile sits in the dock's second row, behind the tools button; on a wide screen (the reader
    ≥1000px) a quick tile in the top bar (wide-tools.js) starts it with the tool that was on. */
const quickSel = (k) => (k === 'hl' || k === 'pen' ? `#rd-qt .qt-p[data-qk="${k}"].cur` : `#rd-qt [data-qk="${k}"]`);
async function penOn(p) {
  await showBars(p);
  const sel = '.rd [data-tool="ink"]';
  if (await p.isVisible('#rd-qt')) {
    const t = await p.evaluate(() => window.A.Ink.prefs().tool);
    await p.click((await p.isVisible(quickSel(t))) ? quickSel(t) : quickSel('pen'));
  } else {
    if (!(await p.isVisible(sel))) await p.click('.rd .rd-dockb');
    await p.click(sel);
  }
  await until(p, 'the strip', () => {
    const el = document.querySelector('#rd-ink');
    return el && !el.hidden && el.offsetWidth > 0 && el.dataset.fit;
  });
  await T(300);
}
async function penOff(p) {
  if (!(await p.evaluate(() => document.querySelector('.rd') && document.querySelector('.rd').dataset.mode === 'ink'))) return;
  await p.evaluate(() => window.A.InkUI.card(null));
  const sel = (await p.evaluate(() => document.querySelector('.rd').classList.contains('land'))) ? '.ink-done-t' : '#rd-ink [data-ink="done"]';
  await p.click(sel);
  await until(p, 'the pen off', () => document.querySelector('.rd').dataset.mode === 'none');
  await T(200);
}
const pickTool = async (p, k) => {
  await p.evaluate(() => window.A.InkUI.card(null));
  if (await p.isVisible(`#rd-ink [data-ink="${k}"]`)) await p.click(`#rd-ink [data-ink="${k}"]`);
  else if (await p.isVisible(quickSel(k))) await p.click(quickSel(k));
  else {
    await p.click('#rd-ink [data-ink="more"]');
    await p.click(`.ink-card [data-ink="${k}"]`);
  }
  await until(p, 'tool ' + k, (k) => window.A.Ink.prefs().tool === k, k);
  await p.evaluate(() => window.A.InkUI.card(null));
};
async function openDot(p) {
  if ((await cardOpen(p)) !== 'dot') await p.click('#rd-ink [data-ink="dot"]');
  await until(p, 'the dot card', () => window.A.InkUI.cardOpen() === 'dot');
  await T(150);
}

/** Every visible button in the strip (and the top rail's «تم»): its box, all inside the bar and the screen. */
const measure = (p) =>
  p.evaluate(() => {
    const vw = innerWidth;
    const vh = innerHeight;
    const bot = document.querySelector('.rd-bot').getBoundingClientRect();
    const out = { fit: document.querySelector('#rd-ink').dataset.fit, items: [], bad: [], small: [] };
    const els = [...document.querySelectorAll('#rd-ink button, .ink-done-t')].filter((e) => e.offsetWidth);
    for (const e of els) {
      const r = e.getBoundingClientRect();
      const name = e.dataset.ink || e.dataset.inkC || e.dataset.inkW || e.className;
      out.items.push(name);
      const inBar = e.closest('.rd-bot') ? r.left >= bot.left - 0.5 && r.right <= bot.right + 0.5 && r.top >= bot.top - 0.5 && r.bottom <= bot.bottom + 0.5 : true;
      if (!inBar || r.left < -0.5 || r.right > vw + 0.5 || r.top < -0.5 || r.bottom > vh + 0.5) out.bad.push(`${name} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}`);
      const minW = e.matches('.ink-track .ink-t') && out.fit === 'xs' ? 40 : 44;
      if (r.width < minW - 0.5 || r.height < 43.5) out.small.push(`${name} ${r.width.toFixed(1)}×${r.height.toFixed(1)}`);
    }
    // no two targets on top of each other
    const rs = els.map((e) => [e.dataset.ink || e.dataset.inkC || e.dataset.inkW, e.getBoundingClientRect()]);
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const [a, b] = [rs[i][1], rs[j][1]];
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.bad.push(`${rs[i][0]} over ${rs[j][0]}`);
      }
    return out;
  });
/** The open card: inside the screen and clear of the bars (upright: above the dock; sideways: between the rails). */
const cardBox = (p) =>
  p.evaluate(() => {
    const c = document.querySelector('.ink-card');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const bot = document.querySelector('.rd-bot').getBoundingClientRect();
    const top = document.querySelector('.rd-top').getBoundingClientRect();
    const land = document.querySelector('.rd').classList.contains('land');
    const small = [...c.querySelectorAll('button, input')].filter((e) => e.offsetWidth).filter((e) => {
      const b = e.getBoundingClientRect();
      return b.height < 43.5 || b.width < 43.5;
    }).map((e) => `${e.dataset.ink || e.dataset.inkC || e.dataset.inkW || e.dataset.inkTip || e.className} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`);
    const overlap = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, in: r.left >= 7.5 && r.right <= innerWidth - 7.5 && r.top >= 0 && r.bottom <= innerHeight, overBot: overlap(r, bot), overTop: land && overlap(r, top), small, scroll: c.querySelector('.ink-cb').scrollHeight > c.querySelector('.ink-cb').clientHeight + 1 };
  });

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const vp = { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
  let p;
  try {
    await step('A circle of one, the 4-page Arabic book, the pen tile in the open dock at 360×740 with its word', async () => {
      const PDF = path.join(os.tmpdir(), 'naqra-inkui-test.pdf');
      await Book.make(browser, PDF);
      const u = await H.newUser(browser, env, 'inkui@test.local', vp);
      p = u.page;
      await p.fill('#cn-name', 'حلقة القلم');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'محمود');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await p.locator('[data-act="add-book"]:visible').first().click();
      await p.setInputFiles('#ab-file', PDF);
      await p.waitForSelector('#ab-form', { timeout: 30000 });
      await p.fill('#ab-title', 'الخلافة الراشدة').catch(() => {});
      await p.click('#ab-form button.btn.big');
      await p.waitForSelector('#pl-form', { timeout: 30000 });
      await p.click('#pl-form .row-btns.end > .btn:last-child');
      await until(p, 'book with plan', () => [...window.A.S.books.values()].some((b) => (b.wirds || []).length > 0), null, 20000);
      ctx.book = await p.evaluate(() => [...window.A.S.books.keys()][0]);
      await p.evaluate(() => {
        const U = window.A.U;
        U.store.set('rdFocusOffered', U.today());
        U.store.set('rdSizeHint', 1);
        U.store.set('rdOrientAsk', false);
        U.store.del('inkPrefs');
      });
      await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
      ctx.standIn = await standIn(p);
      await openBook(p, 1);
      await showBars(p);
      await p.click('.rd .rd-dockb');
      await T(400);
      const m = await p.evaluate(() => {
        const bot = document.querySelector('.rd-bot').getBoundingClientRect();
        return [...document.querySelectorAll('.rd-tools .tool')].filter((t) => t.offsetWidth).map((t) => {
          const r = t.getBoundingClientRect();
          const s = t.querySelector('span');
          return { tool: t.dataset.tool, w: r.width, h: r.height, word: !!(s && s.offsetWidth), fits: !s || s.scrollWidth <= s.clientWidth + 1, inside: r.left >= bot.left && r.right <= bot.right };
        });
      });
      assert(m.some((t) => t.tool === 'ink'), 'no «قلم» tile: ' + JSON.stringify(m));
      for (const t of m) assert(t.word && t.fits && t.inside && t.h >= 43.5, 'a tile: ' + JSON.stringify(t));
      await shot(p, 'b01-dock-tile-360');
      ctx.p = p;
      return `${m.map((t) => t.tool).join(' / ')}${ctx.standIn ? ' (ink.js is a stub: a stand-in core runs under the strip)' : ''}`;
    });

    await step('360×740: the strip takes the dock row, every target ≥44px and inside the bar, the tip shows', async () => {
      await penOn(p);
      const m = await measure(p);
      assert(m.fit === 's', 'fit ' + m.fit);
      assert(!m.bad.length, 'outside the bar: ' + m.bad.join(', '));
      assert(!m.small.length, 'small: ' + m.small.join(', '));
      for (const k of ['hl', 'pen', 'er', 'more', 'dot', 'undo', 'done']) assert(m.items.includes(k), 'missing ' + k + ': ' + m.items.join(' '));
      const hidden = await p.evaluate(() => ['.rd-tools', '.rd-scrub', '.rd-pg', '.rd-lookb', '.rd-dockb', '.rd-bot .tool-eye-w'].filter((s) => { const e = document.querySelector(s); return e && e.offsetWidth; }));
      assert(!hidden.length, 'still showing: ' + hidden.join(', '));
      await until(p, 'the first tip', () => window.A.InkUI._state().tip, null, 3000).catch(() => {});
      const s = await state(p);
      assert(s.ui.tip === 'fingers', 'tip ' + s.ui.tip);
      await shot(p, 'b02-strip-360-tip');
      return m.items.join(' ');
    }, ['p']);

    await step('360×740: the dot card for each tool, over its tile, inside the screen, 44px targets', async () => {
      const out = [];
      for (const k of ['pen', 'hl', 'er', 'tx', 'sh']) {
        await pickTool(p, k);
        await openDot(p);
        const b = await cardBox(p);
        assert(b && b.in && !b.overBot, `${k}: card ${JSON.stringify(b)}`);
        assert(!b.small.length, `${k}: small ${b.small.join(', ')}`);
        await shot(p, `b03-dot-${k}-360`);
        out.push(`${k} ${Math.round(b.w)}×${Math.round(b.h)}${b.scroll ? ' (scrolls)' : ''}`);
        await p.click('#rd-ink [data-ink="dot"]');
        assert((await cardOpen(p)) === null, `${k}: the dot again did not close it`);
      }
      await pickTool(p, 'las');
      const off = await p.$eval('#rd-ink [data-ink="dot"]', (e) => e.classList.contains('off'));
      assert(off, 'the lasso dot is not faded with nothing selected');
      await pickTool(p, 'pen');
      return out.join(', ');
    }, ['p']);

    await step('Cards close by their tile, Esc and back; a second tap on the tool opens its card', async () => {
      await openDot(p);
      await p.keyboard.press('Escape');
      assert((await cardOpen(p)) === null, 'Esc');
      assert(await p.evaluate(() => document.querySelector('.rd').dataset.mode === 'ink'), 'Esc turned the pen off with a card open');
      await openDot(p);
      const back = await p.evaluate(() => window.A.R.back());
      assert(back && (await cardOpen(p)) === null, 'back: ' + back);
      assert(await p.evaluate(() => document.querySelector('.rd').dataset.mode === 'ink'), 'back turned the pen off with a card open');
      await p.click('#rd-ink [data-ink="pen"]');
      assert((await cardOpen(p)) === 'dot', 'a second tap on the pen');
      await p.click('#rd-ink [data-ink="pen"]');
      assert((await cardOpen(p)) === null, 'the pen again');
      await p.click('#rd-ink [data-ink="more"]');
      assert((await cardOpen(p)) === 'more', '«كمان»');
      const b = await cardBox(p);
      assert(b && b.in && !b.overBot && !b.small.length, 'more card ' + JSON.stringify(b));
      await shot(p, 'b04-more-360');
      await p.click('#rd-ink [data-ink="more"]');
      assert((await cardOpen(p)) === null, '«كمان» again');
      await p.click('#rd-ink [data-ink="more"]');
      await p.keyboard.press('Escape');
      assert((await cardOpen(p)) === null, 'Esc on «كمان»');
      return 'dot, more: tile, Esc, back';
    }, ['p']);

    await step('«كمان»: picking a tool closes it and the fourth slot shows that tool lit', async () => {
      await p.click('#rd-ink [data-ink="more"]');
      await p.click('.ink-card [data-ink="tx"]');
      assert((await cardOpen(p)) === null, 'the card stayed');
      const slot = await p.$eval('#rd-ink [data-ink="more"]', (e) => [e.dataset.g, e.classList.contains('on')]);
      assert(slot[0] === 'tx' && slot[1], 'slot ' + slot);
      assert((await prefs(p)).tool === 'tx', 'tool');
      await shot(p, 'b05-slot-text-360');
      await pickTool(p, 'pen');
      return 'tx in the fourth slot';
    }, ['p']);

    await step('Colour, width and tip are kept per tool (and across visits)', async () => {
      await pickTool(p, 'pen');
      await openDot(p);
      await p.click('.ink-card [data-ink-tip="nib"]');
      await p.click('.ink-card .ink-sws.pal [data-ink-c="r"]');
      await p.click('.ink-card [data-ink-w="4"]');
      assert((await cardOpen(p)) === 'dot', 'picking closed the card');
      await p.click('.ink-card [data-ink-tip="pencil"]');
      await p.click('.ink-card .ink-sws.pal [data-ink-c="g"]');
      await p.click('.ink-card [data-ink-w="0"]');
      await pickTool(p, 'hl');
      await openDot(p);
      await p.click('.ink-card .ink-sws.pal [data-ink-c="2"]');
      await p.click('.ink-card [data-ink-w="1"]');
      const a = await prefs(p);
      assert(a.hl.c === 2 && a.hl.w === 0.75, 'hl ' + JSON.stringify(a.hl));
      assert(a.nib.c === 'r' && a.nib.w === 96, 'nib ' + JSON.stringify(a.nib));
      assert(a.pencil.c === 'g' && a.pencil.w === 18, 'pencil ' + JSON.stringify(a.pencil));
      assert(a.tip === 'pencil', 'tip ' + a.tip);
      assert((a.recent.pen || [])[0] === 'g' && (a.recent.pen || [])[1] === 'r' && (a.recent.hl || [])[0] === 2, 'recent ' + JSON.stringify(a.recent));
      await pickTool(p, 'pen');
      await openDot(p);
      await p.click('.ink-card [data-ink-tip="nib"]');
      const lit = await p.evaluate(() => ({ c: document.querySelector('.ink-card .ink-sws.pal .on').dataset.inkC, w: document.querySelector('.ink-card .ink-w.on').dataset.inkW, rec: [...document.querySelectorAll('.ink-card .ink-sws.big .ink-sw')].map((e) => e.dataset.inkC).join('') }));
      assert(lit.c === 'r' && lit.w === '4' && lit.rec === 'gr', 'lit ' + JSON.stringify(lit));
      await shot(p, 'b06-dot-pen-recent-360');
      await penOff(p);
      await closeBook(p);
      await openBook(p, 1);
      await penOn(p);
      const b = await prefs(p);
      assert(b.tool === 'pen' && b.tip === 'nib' && b.nib.c === 'r' && b.hl.c === 2, 'after reopening ' + JSON.stringify(b));
      return `pen/nib r ${a.nib.w}, pencil g ${a.pencil.w}, hl 2 ×${a.hl.w}`;
    }, ['p']);

    await step('Round 45: the highlighter\'s card has «خط مستقيم / حر» (straight lit by default); «حر» is kept across visits; the pen\'s card has none', async () => {
      await pickTool(p, 'hl');
      await openDot(p);
      const seg = () => p.$$eval('.ink-card [data-ink-hlm]', (bs) => bs.map((b) => `${b.dataset.inkHlm}${b.classList.contains('on') ? '*' : ''}:${b.textContent.trim()}`).join(' '));
      const s0 = await seg();
      assert(/^line\*:خط مستقيم free:حر$/.test(s0), 'segment ' + s0);
      assert(await p.evaluate(() => !window.A.Ink.hlFree()), 'not straight by default');
      const small = (await cardBox(p)).small;
      assert(!small.length, 'small ' + small.join(', '));
      await shot(p, 'b06b-dot-hl-way-360');
      await p.click('.ink-card [data-ink-hlm="free"]');
      assert((await cardOpen(p)) === 'dot', 'picking closed the card');
      assert(/free\*/.test(await seg()), 'free not lit: ' + (await seg()));
      assert(await p.evaluate(() => window.A.U.store.get('inkHlMode', null) === 'free'), 'not kept in inkHlMode');
      await penOff(p);
      await closeBook(p);
      await openBook(p, 1);
      await penOn(p);
      await pickTool(p, 'hl');
      await openDot(p);
      const s1 = await seg();
      assert(/free\*/.test(s1), 'after reopening ' + s1);
      await p.click('.ink-card [data-ink-hlm="line"]');
      assert(await p.evaluate(() => !window.A.Ink.hlFree()), 'back to straight');
      await pickTool(p, 'pen');
      await openDot(p);
      assert(!(await p.$('.ink-card [data-ink-hlm]')), 'the pen\'s card has the segment');
      await p.evaluate(() => window.A.InkUI.card(null));
      return s0 + ' → ' + s1;
    }, ['p']);

    await step('A custom colour: «＋» → «لون جديد», added and picked; a long press on it removes it', async () => {
      await openDot(p);
      await p.click('.ink-card [data-ink="colour"]');
      assert((await cardOpen(p)) === 'colour', 'colour card');
      await p.$eval('.ink-card [data-ink-h]', (e) => {
        e.value = 300;
        e.dispatchEvent(new Event('input', { bubbles: true }));
      });
      const b = await cardBox(p);
      assert(b && b.in && !b.overBot, 'colour card ' + JSON.stringify(b));
      await shot(p, 'b07-colour-360');
      await p.click('.ink-card [data-ink="add"]');
      const a = await prefs(p);
      assert((a.custom || []).length === 1 && a.nib.c === a.custom[0], 'custom ' + JSON.stringify([a.custom, a.nib]));
      assert((await cardOpen(p)) === 'dot', 'back on the dot card');
      const sel = `.ink-card [data-custom][data-ink-c="${a.custom[0]}"]`;
      assert(await p.isVisible(sel), 'my colour not in the card');
      await shot(p, 'b08-dot-mine-360');
      const c = await centre(p, sel);
      await holdAt(p, c.x, c.y, 900);
      await T(300);
      const z = await prefs(p);
      assert(!(z.custom || []).length, 'still there ' + JSON.stringify(z.custom));
      await p.evaluate(() => window.A.InkUI.card(null));
      return 'added ' + a.custom[0];
    }, ['p']);

    await step('A long press on undo opens history; a tap on a step goes back to it; the redo pill comes and goes', async () => {
      // three steps on page 1 (with the core: real strokes; with the stand-in: labels)
      if (ctx.standIn) await p.evaluate(() => ['pen', 'hl', 'er:3'].forEach((l) => window.A.Ink._push(l, 1)));
      else {
        for (const y of [0.3, 0.4, 0.5]) {
          const box = await p.$eval('.pg-ov[data-p="1"]', (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
          const y0 = Math.min(600, box[1] + box[3] * y);
          await touchPath(p, [0, 1, 2, 3, 4, 5].map((i) => ({ x: box[0] + box[2] * (0.25 + i * 0.08), y: y0 + i })));
          await T(200);
        }
      }
      await until(p, 'three steps', () => window.A.Ink.steps().length >= 3);
      const c = await centre(p, '#rd-ink [data-ink="undo"]');
      await holdAt(p, c.x, c.y, 900);
      await until(p, 'history', () => window.A.InkUI.cardOpen() === 'hist');
      const rows = await p.$$eval('.ink-card .ink-hr', (r) => r.map((e) => e.textContent));
      assert(rows.length >= 3, 'rows ' + rows.length);
      const b = await cardBox(p);
      assert(b && b.in && !b.overBot && !b.small.length, 'history card ' + JSON.stringify(b));
      assert(!(await p.evaluate(() => window.A.Ink.canRedo())), 'the hold also undid');
      await shot(p, 'b09-history-360');
      await p.click('.ink-card .ink-hr:nth-child(2)'); // the second newest: undo two
      await until(p, 'two undone', () => window.A.Ink.canRedo());
      assert((await cardOpen(p)) === null, 'history stayed open');
      await until(p, 'the redo pill', () => window.A.InkUI._state().pill);
      const pill = await p.evaluate(() => {
        const r = document.querySelector('.ink-redo').getBoundingClientRect();
        const bot = document.querySelector('.rd-bot').getBoundingClientRect();
        return { h: r.height, above: r.bottom <= bot.top, w: r.width };
      });
      assert(pill.h >= 43.5 && pill.above, 'pill ' + JSON.stringify(pill));
      await shot(p, 'b10-redo-pill-360');
      await p.click('#rd-ink [data-ink="more"]');
      await shot(p, 'b11-more-redo-360');
      const fade = await p.$eval('.ink-card [data-ink="redo"]', (e) => e.classList.contains('off'));
      assert(!fade, '«عيد» faded with something to redo');
      await p.evaluate(() => window.A.InkUI.card(null));
      await p.click('.ink-redo');
      await p.click('.ink-redo').catch(() => {});
      await until(p, 'nothing to redo', () => !window.A.Ink.canRedo());
      await until(p, 'pill gone', () => !window.A.InkUI._state().pill);
      return `${rows.length} steps: ${rows.slice(0, 3).join(' | ')}`;
    }, ['p']);

    await step('A drag on the page closes a card and draws; a tap only closes it', async () => {
      if (ctx.standIn) throw new Error('needs the core (ink.js) — still a stub');
      const n0 = await p.evaluate(() => window.A.Ink.steps().length);
      const box = await p.$eval('.pg-ov[data-p="1"]', (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
      await openDot(p);
      // on the page, above the card (it rises over the lower part of the screen)
      const cardTop = await p.$eval('.ink-card', (e) => e.getBoundingClientRect().top);
      const topBar = await p.$eval('.rd-top', (e) => e.getBoundingClientRect().bottom);
      const y = Math.max(topBar + 30, Math.min(cardTop - 60, box[1] + box[3] * 0.3));
      assert(y > box[1] && y < cardTop - 30, `no room on the page above the card: ${y} / ${cardTop}`);
      await tapAt(p, box[0] + box[2] * 0.5, y);
      await T(300);
      assert((await cardOpen(p)) === null, 'a tap left the card open');
      const n1 = await p.evaluate(() => window.A.Ink.steps().length);
      assert(n1 === n0, `a tap drew: ${n0} → ${n1}`);
      await openDot(p);
      await touchPath(p, [0, 1, 2, 3, 4, 5, 6].map((i) => ({ x: box[0] + box[2] * (0.2 + i * 0.09), y: y + 10 + i * 2 })));
      await T(400);
      assert((await cardOpen(p)) === null, 'a drag left the card open');
      const n2 = await p.evaluate(() => window.A.Ink.steps().length);
      assert(n2 === n0 + 1, `a drag did not draw: ${n0} → ${n2}`);
      return 'tap: closed; drag: closed + 1 stroke';
    }, ['p']);

    await step('The tips: «صباع واحد…» on the first two visits only', async () => {
      // a visit that opened a card at once does not use up a turn; go on until it has shown twice
      const seen = [];
      for (let i = 0; i < 3 && (((await prefs(p)).tips || {}).fingers || 0) < 2; i++) {
        await penOff(p);
        await penOn(p);
        await T(500);
        seen.push((await state(p)).ui.tip);
      }
      const t1 = (await prefs(p)).tips || {};
      assert(t1.fingers === 2, `count ${JSON.stringify(t1)} after ${seen.join(',')}`);
      assert(seen.every((x) => x === 'fingers'), 'a visit under two showed no tip: ' + seen.join(','));
      for (let i = 0; i < 2; i++) {
        await penOff(p);
        await penOn(p);
        await T(500);
        const s = await state(p);
        assert(!s.ui.tip, `tip again on a later visit: ${s.ui.tip}`);
      }
      const t2 = (await prefs(p)).tips || {};
      assert(t2.fingers === 2, 'count went on ' + JSON.stringify(t2));
      const again = await p.evaluate(() => window.A.InkUI.tip('fingers', true));
      assert(again, 'forced tip');
      await p.evaluate(() => window.A.InkUI.tip('hold', true));
      await shot(p, 'b12-tip-hold-360');
      return `fingers ${t2.fingers}, hold ${t2.hold || 0}`;
    }, ['p']);

    await step('360×740 looking around: the «بتتصفّح» bar folds while the pen is on (no tip or redo pill on it), back with «تم»', async () => {
      await penOff(p);
      const s0 = await p.evaluate(() => window.A.R._state());
      const to = s0.front <= 1 ? 4 : s0.front >= 4 ? 1 : null;
      assert(to, 'no page far enough from the front ' + s0.front + ' in a 4-page book');
      await p.evaluate((to) => window.A.R.goTo(to), to);
      await until(p, 'looking around', () => window.A.R._state().browsing && !document.querySelector('#rd-browse').hidden, null, 8000);
      await showBars(p);
      const bw0 = await p.$eval('#rd-browse', (e) => e.offsetHeight);
      assert(bw0 > 0, 'the bar does not show with the pen off');
      await penOn(p);
      const look = () => p.evaluate(() => {
        const box = (s) => { const e = document.querySelector(s); if (!e || !e.offsetWidth) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
        const over = (a, b) => !!(a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]);
        const bw = box('#rd-browse'), tip = box('.ink-tip'), pill = box('.ink-redo'), bot = box('.rd-bot');
        return { bw, tip: !!tip, pill: !!pill, onBot: over(tip, bot) || over(pill, bot), browsing: window.A.R._state().browsing };
      });
      assert(await p.evaluate(() => window.A.InkUI.tip('fingers', true)), 'forced tip');
      const m1 = await look();
      assert(m1.browsing, 'turning the pen on ended looking around');
      assert(!m1.bw, 'the «بتتصفّح» bar shows with the pen on');
      assert(m1.tip && !m1.onBot, 'the tip ' + JSON.stringify(m1));
      await shot(p, 'b12b-browse-pen-tip-360');
      // a step to undo, then undo it: the redo pill, with nothing under it
      let m2 = null;
      if (!ctx.standIn) {
        const box = await p.$eval(`.pg-ov[data-p="${to}"]`, (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
        const y0 = Math.max(box[1] + 20, Math.min(400, box[1] + box[3] * 0.5));
        await touchPath(p, [0, 1, 2, 3, 4, 5].map((i) => ({ x: box[0] + box[2] * (0.25 + i * 0.08), y: y0 + i })));
        await T(300);
        await p.evaluate(() => window.A.Ink.undo());
        await until(p, 'the redo pill', () => window.A.InkUI._state().pill, null, 3000);
        m2 = await look();
        assert(m2.pill && !m2.bw && !m2.onBot, 'the pill ' + JSON.stringify(m2));
        await shot(p, 'b12c-browse-pen-redo-360');
        await p.evaluate(() => window.A.Ink.redo());
      }
      await penOff(p);
      await until(p, 'the bar back', () => document.querySelector('#rd-browse').offsetHeight > 0, null, 3000);
      await p.evaluate((f) => window.A.R.goTo(f), s0.front);
      await until(p, 'back home', () => !window.A.R._state().browsing, null, 8000);
      await penOn(p); // the next steps start with the pen on
      return `front ${s0.front}, looked at ${to}; bar gone under the tip${m2 ? ' and the redo pill' : ''}, back after «تم»`;
    }, ['p']);

    await step('320×640 (under 340): «تم» is a ✓, the track tiles 40px, nothing outside the bar', async () => {
      await p.setViewportSize({ width: 320, height: 640 });
      await T(600);
      const m = await measure(p);
      assert(m.fit === 'xs', 'fit ' + m.fit);
      assert(!m.bad.length, 'outside: ' + m.bad.join(', '));
      assert(!m.small.length, 'small: ' + m.small.join(', '));
      await shot(p, 'b13-strip-320');
      await p.setViewportSize({ width: 360, height: 740 });
      await T(500);
      return m.items.join(' ');
    }, ['p']);

    for (const [w, h, name] of [[740, 360, '740x360'], [568, 320, '568x320']]) {
      await step(`${w}×${h} sideways: the strip down the tools rail, «تم» at the top of the other rail in the back button's place, cards beside the rail`, async () => {
        await penOff(p);
        await closeBook(p);
        await p.setViewportSize({ width: w, height: h });
        await T(500);
        await openBook(p, 1);
        await penOn(p);
        const m = await measure(p);
        assert(m.fit === 'rail', 'fit ' + m.fit);
        assert(!m.bad.length, 'outside: ' + m.bad.join(', '));
        assert(!m.small.length, 'small: ' + m.small.join(', '));
        const top = await p.evaluate(() => {
          const t = document.querySelector('.rd-top');
          const d = document.querySelector('.ink-done-t');
          const back = t.querySelector('[data-act="close"]');
          const kids = [...t.children].filter((e) => e.offsetWidth);
          return { first: kids[0] === d, back: !!(back && back.offsetWidth), inTop: !!(d && t.contains(d) && d.offsetWidth), doneInStrip: !!document.querySelector('#rd-ink [data-ink="done"]') };
        });
        assert(top.first && top.inTop && !top.back && !top.doneInStrip, 'top rail ' + JSON.stringify(top));
        await shot(p, `b20-rail-${name}`);
        await pickTool(p, 'pen');
        await openDot(p);
        let b = await cardBox(p);
        assert(b && b.in && !b.overBot && !b.overTop && !b.small.length, 'dot card ' + JSON.stringify(b));
        const cols = await p.$$eval('.ink-card .ink-cols > .ink-col', (c) => c.length);
        assert(cols === 2, 'columns ' + cols);
        await shot(p, `b21-rail-dot-${name}`);
        await p.click('#rd-ink [data-ink="more"]');
        b = await cardBox(p);
        assert(b && b.in && !b.overBot && !b.overTop && !b.small.length, 'more card ' + JSON.stringify(b));
        await shot(p, `b22-rail-more-${name}`);
        await p.keyboard.press('Escape');
        if (ctx.standIn) await p.evaluate(() => { window.A.Ink._push('pen', 1); window.A.Ink.undo(); });
        else await p.evaluate(() => window.A.Ink.canUndo() && window.A.Ink.undo());
        if (await p.evaluate(() => window.A.Ink.canRedo())) {
          const pill = await p.evaluate(() => {
            const r = document.querySelector('.ink-redo').getBoundingClientRect();
            const bot = document.querySelector('.rd-bot').getBoundingClientRect();
            const u = document.querySelector('#rd-ink [data-ink="undo"]').getBoundingClientRect();
            return { beside: r.left >= bot.right || r.right <= bot.left, level: Math.abs(r.top + r.height / 2 - (u.top + u.height / 2)) < 2, h: r.height };
          });
          assert(pill.beside && pill.level && pill.h >= 43.5, 'pill ' + JSON.stringify(pill));
          await shot(p, `b23-rail-redo-${name}`);
          await p.click('.ink-redo');
        }
        await p.click('.ink-done-t');
        await until(p, 'the pen off', () => document.querySelector('.rd').dataset.mode === 'none');
        const back = await p.evaluate(() => { const b = document.querySelector('.rd-top [data-act="close"]'); return !!(b && b.offsetWidth) && !document.querySelector('.ink-done-t'); });
        assert(back, 'the back button did not come back');
        return `${m.items.length} targets; «تم» first in the top rail`;
      }, ['p']);
    }

    for (const [w, h, fit, name] of [[1280, 800, 'top', '1280x800'], [820, 1180, 'm', '820x1180']]) {
      await step(fit === 'top' ? `${w}×${h}: the strip joins the quick tools in the top bar — the dot, «كمان», «تم»; six tools, colours, undo and redo there` : `${w}×${h}: the strip's size «${fit}» — six tools, the recent colours, undo and redo tiles`, async () => {
        await penOff(p);
        await closeBook(p);
        await p.setViewportSize({ width: w, height: h });
        await T(500);
        await openBook(p, 1);
        await penOn(p);
        const m = await measure(p);
        assert(m.fit === fit, 'fit ' + m.fit);
        assert(!m.bad.length, 'outside: ' + m.bad.join(', '));
        assert(!m.small.length, 'small: ' + m.small.join(', '));
        if (fit === 'top') {
          // the tools, the colours, undo and redo are the quick tiles beside it (tests/e2e/wide-tools.js has the rest)
          const q = await p.evaluate(() => ({ inTop: !!document.querySelector('#rd-ink').closest('.rd-top'), qk: [...document.querySelectorAll('#rd-qt [data-qk]')].filter((e) => e.offsetWidth).map((e) => e.dataset.qk) }));
          assert(q.inTop, 'the strip is not in the top bar');
          for (const k of ['hl', 'pen', 'er', 'undo', 'redo']) assert(q.qk.includes(k), 'quick tiles ' + q.qk.join(' '));
          for (const k of ['dot', 'done']) assert(m.items.includes(k), 'missing ' + k);
          await shot(p, `b30-strip-${name}`);
          await pickTool(p, 'pen');
          await openDot(p);
          const b = await cardBox(p);
          assert(b && b.in && !b.overBot && !b.small.length, 'dot card ' + JSON.stringify(b));
          await shot(p, `b31-dot-${name}`);
          await p.keyboard.press('Escape');
          return m.items.join(' ') + ' | ' + q.qk.join(' ');
        }
        for (const k of ['hl', 'pen', 'er', 'las', 'tx', 'sh', 'dot', 'undo', 'redo', 'more', 'done']) assert(m.items.includes(k), 'missing ' + k);
        assert(m.items.filter((k) => /^\d$|^[a-z]$|^#/.test(k)).length >= 4, 'recent colours ' + m.items.join(' '));
        if (fit === 'l') assert(m.items.filter((k) => /^[0-4]$/.test(k)).length >= 5, 'widths ' + m.items.join(' '));
        await shot(p, `b30-strip-${name}`);
        await p.screenshot({ path: path.join(SHOTS, `b30-strip-${name}-crop.png`), clip: { x: w - 520, y: h - 70, width: 520, height: 70 } });
        await pickTool(p, 'pen');
        await openDot(p);
        const b = await cardBox(p);
        assert(b && b.in && !b.overBot && !b.small.length, 'dot card ' + JSON.stringify(b));
        if (fit === 'l') assert(!(await p.$('.ink-card .ink-ws')), 'widths still in the card at l');
        await shot(p, `b31-dot-${name}`);
        await p.click('#rd-ink [data-ink="more"]');
        await shot(p, `b32-more-${name}`);
        await p.keyboard.press('Escape');
        return m.items.join(' ');
      }, ['p']);
    }

    await step('Light, dark, sepia and night: the strip and the pen card take the bar\'s colours', async () => {
      await penOff(p);
      await closeBook(p);
      await p.setViewportSize({ width: 360, height: 740 });
      const out = [];
      for (const [app, paper] of [['dark', 'day'], ['light', 'sepia'], ['light', 'night'], ['dark', 'night']]) {
        await p.evaluate(({ app, paper }) => {
          const A = window.A;
          A.U.store.set('theme', app);
          A.V.applyTheme();
          A.U.store.set('readerPrefs', Object.assign({}, A.U.store.get('readerPrefs', {}), { theme: paper }));
          A.U.store.set('rdThemeSet', true);
        }, { app, paper });
        await openBook(p, 1);
        await penOn(p);
        await pickTool(p, 'pen');
        await openDot(p);
        const look = await p.evaluate(() => {
          const s = getComputedStyle(document.querySelector('#rd-ink [data-ink="undo"]'));
          const c = getComputedStyle(document.querySelector('.ink-card'));
          return { paper: document.querySelector('.rd').dataset.theme, ink: s.color, card: c.backgroundColor, text: c.color };
        });
        assert(look.paper === paper, 'paper ' + look.paper);
        assert(look.card !== look.text, 'card ' + JSON.stringify(look));
        await shot(p, `b40-dot-${app}-${paper}`);
        await p.click('#rd-ink [data-ink="more"]');
        await shot(p, `b41-more-${app}-${paper}`);
        await p.keyboard.press('Escape');
        await penOff(p);
        await closeBook(p);
        out.push(`${app}/${paper} card ${look.card}`);
      }
      await p.evaluate(() => {
        const A = window.A;
        A.U.store.set('theme', 'light');
        A.V.applyTheme();
        A.U.store.set('readerPrefs', Object.assign({}, A.U.store.get('readerPrefs', {}), { theme: 'day' }));
      });
      return out.join('; ');
    }, ['p']);

    await step('English mirrors: the track at the left (start), «Done» at the right, cards in English', async () => {
      await p.evaluate(() => {
        window.A.L.set('en');
        window.A.V.render && window.A.V.render();
      });
      await T(300);
      await openBook(p, 1);
      await penOn(p);
      const m = await measure(p);
      const pos = await p.evaluate(() => ({ track: document.querySelector('#rd-ink .ink-track').getBoundingClientRect().left, done: document.querySelector('#rd-ink [data-ink="done"]').getBoundingClientRect().right, word: document.querySelector('#rd-ink [data-ink="done"]').textContent.trim(), vw: innerWidth }));
      assert(pos.track < 40 && pos.done > pos.vw - 40 && pos.word === 'Done', 'mirror ' + JSON.stringify(pos));
      assert(!m.bad.length && !m.small.length, 'targets ' + JSON.stringify(m));
      await shot(p, 'b50-strip-en-360');
      await openDot(p);
      const cap = await p.$eval('.ink-card', (e) => e.textContent);
      assert(/Tip/.test(cap) && /Ballpoint/.test(cap), 'card words ' + cap.slice(0, 80));
      await shot(p, 'b51-dot-en-360');
      await p.click('#rd-ink [data-ink="more"]');
      await shot(p, 'b52-more-en-360');
      await p.keyboard.press('Escape');
      await penOff(p);
      await closeBook(p);
      await p.evaluate(() => window.A.L.set('eg'));
      return `track at ${Math.round(pos.track)}, Done ends at ${Math.round(pos.done)}`;
    }, ['p']);

    await step('No errors in the page', async () => {
      const errs = (p.__errors || []).filter((e) => !/favicon|ERR_ABORTED|404/.test(e));
      assert(!errs.length, errs.slice(0, 5).join('\n'));
    }, ['p']);
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fails = results.filter((r) => r.status === 'FAIL').length;
  console.log(`==== ink-ui: ${results.filter((r) => r.status === 'PASS').length} passed, ${fails} failed, ${results.filter((r) => r.status === 'SKIP').length} skipped`);
  process.exit(fails ? 1 : 0);
})();
