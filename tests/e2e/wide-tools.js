#!/usr/bin/env node
/*
 * The reader's quick tools on wide screens (a laptop, a tablet held sideways: the reader ≥1000px wide) against the
 * fake Supabase: no slider (the page box stays), «ظلّل / ملاحظة / عنوان», the quick pens (the highlighter's and the
 * pen's last colours), eraser, lasso, text, shapes, undo and redo always in view in the top bar; a quick pen turns
 * the pen on with its tool and colour and the strip's dot, widths, «كمان» and «تم» join the top bar; «تم» leaves;
 * folding when the bar is short (widths, words, one pen of each, «⋯ كمان»); keys, the keyboard card and the
 * right-click card still work; light, dark, night paper and English. Round 32 (owner, 2026-11-29): «تم» and the page
 * box always on the screen with the pen on (1000–1140, the strip folds instead); the zoom is one ٪ pill with a menu,
 * so 1280 and 1440 keep all 3+3 quick pens with the pen on; the dock's eye, page box and «أأ» grouped in the middle;
 * tablets upright (820×1180, 768×1024) have no slider either (the page box, ✎ and the dock stay); 390×844 and
 * 844×390 (a phone) stay as they were: the page box and dock, nothing in the top bar.
 *
 *   node tests/e2e/wide-tools.js        # PASS/FAIL per step, exit 1 on any FAIL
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
const T = (ms) => new Promise((r) => setTimeout(r, ms));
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
    console.log(`FAIL  ${name}  (${Date.now() - t0} ms)\n      ${String((e && e.message) || e).split('\n').slice(0, 5).join('\n      ')}`);
  }
}
async function until(page, what, fn, arg, timeout = 15000) {
  try {
    await page.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    throw new Error('timed out waiting for: ' + what);
  }
}
const sheets = (p) => p.evaluate(() => window.A.V.sheets.length);
async function closeSheets(p) {
  for (let i = 0; i < 3 && (await sheets(p)); i++) await p.keyboard.press('Escape').then(() => T(300));
}
async function addBook(p, file, lang) {
  await p.evaluate(() => window.A.V.go('books'));
  await T(600);
  await p.locator('[data-act="add-book"]:visible').first().click();
  await p.setInputFiles('#ab-file', path.join(H.FIXTURES, file));
  await p.waitForSelector('#ab-form', { timeout: 30000 });
  await p.click(`#ab-form .bk-lang .sp:has(input[value="${lang}"])`);
  await p.click('#ab-form button.btn.big');
  await p.waitForSelector('#pl-form', { timeout: 30000 });
  await p.click('#pl-form .row-btns.end > .btn:last-child');
  await T(800);
  await closeSheets(p);
}
async function openBook(p, id, page, paged = false) {
  await closeSheets(p);
  await p.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
  await T(300);
  await p.evaluate(([b, pg, paged]) => {
    const U = window.A.U;
    U.store.set('readerPrefs', Object.assign({}, U.store.get('readerPrefs', {}), { paged }));
    U.store.del('zoom:' + b);
    U.store.del('rdPanelPin');
    return window.A.R.open(b, { page: pg });
  }, [id, page, paged]);
  await until(p, 'page painted', (pg) => window.A.R.isOpen() && !!document.querySelector(`.pg[data-p="${pg}"] canvas`), page, 30000);
  await T(900);
}
const closeBook = (p) => p.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
const mode = (p) => p.evaluate(() => document.querySelector('#reader .rd').dataset.mode);

/** The bars as they are: what shows, the quick tools' boxes (inside the top bar and the screen, 44px, no overlaps). */
const bars = (p) =>
  p.evaluate(() => {
    const rd = document.querySelector('#reader .rd');
    const vis = (e) => !!(e && e.offsetWidth && e.offsetHeight && getComputedStyle(e).visibility !== 'hidden');
    const top = rd.querySelector('.rd-top').getBoundingClientRect();
    const qt = rd.querySelector('#rd-qt');
    const title = rd.querySelector('.rd-title');
    const els = qt ? [...qt.querySelectorAll('button')].filter(vis) : [];
    const out = {
      vw: innerWidth,
      wide: rd.classList.contains('wtools'),
      qtIn: rd.classList.contains('qt-in'),
      level: window.A.InkUI._quick().level,
      folds: window.A.InkUI._quick().folds || [],
      qt: vis(qt),
      scrub: !!rd.querySelector('#rd-scrub'), // no slider on any screen (owner, 2026-12-08)
      pg: vis(rd.querySelector('.rd-bot .rd-pg')),
      pgText: ((rd.querySelector('#rd-pgin') || {}).value || '') + ' ' + ((rd.querySelector('.rd-bot .rd-pg') || {}).textContent || ''),
      eye: vis(rd.querySelector('.rd-bot #rd-eye')),
      look: vis(rd.querySelector('.rd-bot .rd-lookb')),
      dockb: vis(rd.querySelector('.rd-bot .rd-dockb')),
      titleW: title ? Math.round(title.getBoundingClientRect().width) : 0,
      titleNat: title ? Math.max(...[...title.children].filter((x) => !x.classList.contains('rd-hstrip')).map((x) => x.scrollWidth)) : 0,
      items: [],
      bad: [],
      small: [],
      topH: Math.round(top.height),
    };
    for (const e of els) {
      const r = e.getBoundingClientRect();
      const name = e.dataset.tool || (e.dataset.qk ? e.dataset.qk + (e.dataset.c != null ? ':' + e.dataset.c : '') : '') || e.dataset.ink || e.dataset.inkW || e.dataset.inkC || e.className;
      out.items.push(name);
      if (r.left < top.left - 0.5 || r.right > top.right + 0.5 || r.top < top.top - 0.5 || r.bottom > top.bottom + 0.5 || r.left < 0 || r.right > innerWidth + 0.5) out.bad.push(`${name} ${Math.round(r.left)},${Math.round(r.top)}`);
      if (r.width < 43.5 || r.height < 43.5) out.small.push(`${name} ${r.width.toFixed(1)}×${r.height.toFixed(1)}`);
    }
    const rs = els.map((e) => e.getBoundingClientRect());
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const [a, b] = [rs[i], rs[j]];
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) out.bad.push(`${out.items[i]} over ${out.items[j]}`);
      }
    // nothing else in the top bar covered or pushed off: the other buttons inside the screen
    for (const e of [...rd.querySelectorAll('.rd-top > .ib, .rd-acts > button, .rd-acts > .seg')].filter(vis)) {
      const r = e.getBoundingClientRect();
      if (r.left < -0.5 || r.right > innerWidth + 0.5) out.bad.push('bar button off the screen: ' + (e.dataset.act || e.className));
      for (const q of rs) if (Math.min(q.right, r.right) - Math.max(q.left, r.left) > 1 && Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 1) out.bad.push('quick tile over ' + (e.dataset.act || e.className));
    }
    return out;
  });
async function quick(p, sel) {
  await p.click(`#rd-qt ${sel}`);
  await T(250);
}
async function done(p) {
  await p.evaluate(() => window.A.InkUI.card(null));
  const dbg = await p.evaluate(() => { const b = document.querySelector('#rd-ink [data-ink="done"]'); const r = b.getBoundingClientRect(); const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { r: [r.left, r.top, r.width, r.height], at: at && at.outerHTML.slice(0, 120), fit: document.querySelector('#rd-ink').dataset.fit }; });
  await p.click('#rd-ink [data-ink="done"]', { timeout: 5000 }).catch(async (e) => { await H.shot(p, 'wt-debug-done'); throw new Error('done: ' + JSON.stringify(dbg)); });
  await until(p, 'the pen off', () => document.querySelector('#reader .rd').dataset.mode === 'none');
  await T(200);
}
/** The open card: under the top bar, inside the screen, above the dock. */
const cardBox = (p) =>
  p.evaluate(() => {
    const c = document.querySelector('.ink-card');
    if (!c) return null;
    const r = c.getBoundingClientRect();
    const top = document.querySelector('#reader .rd-top').getBoundingClientRect();
    const bot = document.querySelector('#reader .rd-bot').getBoundingClientRect();
    return { name: c.dataset.card, down: c.classList.contains('down'), t: r.top, b: r.bottom, l: r.left, r: r.right, ok: r.top >= top.bottom - 0.5 && r.bottom <= bot.top + 0.5 && r.left >= 7.5 && r.right <= innerWidth - 7.5 };
  });

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let p;
  try {
    await step('Laptop (1440×900, mouse): sign in, a circle, an Arabic book, headings on', async () => {
      const u = await H.newUser(browser, env, 'tools@test.local', { viewport: { width: 1440, height: 900 } });
      p = u.page;
      await p.fill('#cn-name', 'حلقة الأدوات');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'قارئ');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await addBook(p, 'outline-120.pdf', 'ar');
      const bs = await p.evaluate(() => [...window.A.S.books.values()].map((b) => ({ id: b.id, lang: b.lang, pages: b.pages })));
      ctx.ar = (bs.find((b) => b.lang === 'ar') || {}).id;
      await p.evaluate(() => window.A.U.store.set('hdOn', true));
      assert(ctx.ar, 'books: ' + JSON.stringify(bs));
      ctx.p = p;
      return JSON.stringify(bs);
    });

    for (const [w, h, name] of [[1440, 900, 'laptop'], [1280, 720, 'laptop-small'], [1180, 820, 'tablet-sideways'], [1024, 768, 'laptop-1024']]) {
      for (const paged of [false, true]) {
        await step(`${w}×${h} ${paged ? 'page by page' : 'scrolling'}: no slider, the page box, the quick tools in the top bar (44px, inside, nothing covered)`, async () => {
          await p.setViewportSize({ width: w, height: h });
          await openBook(p, ctx.ar, 9, paged);
          const b = await bars(p);
          await H.shot(p, `wt01-${name}${paged ? '-paged' : ''}`);
          assert(b.wide, 'not wide');
          assert(!b.scrub, 'the slider still shows');
          assert(b.pg && /٩/.test(b.pgText || ''), 'page box: ' + b.pgText);
          assert(b.eye && b.look, 'the eye / «أأ» gone from the dock');
          assert(b.qt && b.qtIn, 'the quick tools are not in the top bar');
          assert(!b.dockb, 'the ✎ dock button still shows with the tools in the top bar');
          for (const k of ['hl', 'pin', 'head', 'er', ...(b.folds.includes('ur') ? [] : ['undo', 'redo'])]) assert(b.items.includes(k), 'missing ' + k + ': ' + b.items.join(' '));
          assert(b.items.filter((x) => x.startsWith('hl:')).length >= 1 && b.items.filter((x) => x.startsWith('pen:')).length >= 1, 'quick pens: ' + b.items.join(' '));
          assert(!b.bad.length, 'outside / overlapping: ' + b.bad.join(', '));
          assert(!b.small.length, 'small: ' + b.small.join(', '));
          assert(b.titleW >= Math.min(150, b.titleNat) - 1, `title squeezed to ${b.titleW}px (natural ${b.titleNat})`);
          if (w >= 1180) assert(!b.folds.includes('pens1') && b.items.filter((x) => /^(hl|pen):/.test(x)).length === 6, `level ${b.level} at ${w}: ${b.items.join(' ')}`);
          // the zoom is one ٪ pill (− ٪ + and the two homes in its menu)
          const z = await p.evaluate(() => [...document.querySelectorAll('#reader .rd-acts [data-act="zin"], #reader .rd-acts [data-act="zout"], #reader .rd-acts #rd-wfit')].filter((e) => e.offsetWidth).length + '/' + !!document.querySelector('#reader .rd-acts #rd-zoom').offsetWidth);
          assert(z === '0/true', 'the zoom in the top bar: ' + z);
          return `folds ${b.level < 0 ? 'none shown' : b.folds.join('+') || '-'}, title ${b.titleW}px, ${b.items.length} tiles`;
        }, ['ar']);
      }
    }

    await step('1440×900: «ظلّل», «ملاحظة», «عنوان» from the top bar turn their tools on and off', async () => {
      await p.setViewportSize({ width: 1440, height: 900 });
      await openBook(p, ctx.ar, 9);
      const seen = [];
      for (const k of ['hl', 'pin', 'head']) {
        await quick(p, `[data-tool="${k}"]`);
        await until(p, k + ' on', (k) => document.querySelector('#reader .rd').dataset.mode === k, k);
        const lit = await p.evaluate((k) => document.querySelector(`#rd-qt [data-tool="${k}"]`).classList.contains('on'), k);
        assert(lit, k + ' not lit');
        if (k === 'hl') await H.shot(p, 'wt02-hl-on');
        await quick(p, `[data-tool="${k}"]`);
        await until(p, k + ' off', () => document.querySelector('#reader .rd').dataset.mode === 'none');
        seen.push(k);
      }
      ctx.read = true;
      return seen.join(' ');
    }, ['ar']);

    await step('1440×900: a quick highlighter turns the pen on with its colour; the dot, widths, «كمان» and «تم» show in the top bar', async () => {
      const c = await p.evaluate(() => document.querySelectorAll('#rd-qt .qt-p[data-qk="hl"]')[1].dataset.c);
      // the dock's eye, page box and «أأ»: where they are with the pen off (they must not move when it comes on)
      const dock = () => p.evaluate(() => ['#rd-eye', '.rd-bot .rd-pg', '.rd-bot .rd-lookb'].map((q) => { const r = document.querySelector('#reader ' + q).getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width)].join(','); }).join(' '));
      const d0 = await dock();
      await quick(p, `.qt-p[data-qk="hl"][data-c="${c}"]`);
      await until(p, 'the pen on', () => document.querySelector('#reader .rd').dataset.mode === 'ink');
      await T(300);
      const s = await p.evaluate(() => {
        const st = document.querySelector('#rd-ink');
        const pr = window.A.Ink.prefs();
        return { inTop: !!st.closest('.rd-top'), fit: st.dataset.fit, tool: pr.tool, c: String(pr.hl.c), lit: [...document.querySelectorAll('#rd-qt .qt-p.on')].map((b) => b.dataset.qk + ':' + b.dataset.c) };
      });
      const b = await bars(p);
      await H.shot(p, 'wt03-pen-on-laptop');
      assert(s.inTop && s.fit === 'top', 'strip ' + JSON.stringify(s));
      assert(s.tool === 'hl' && s.c === c, 'tool/colour ' + JSON.stringify(s));
      assert(s.lit.length === 1 && s.lit[0] === 'hl:' + c, 'lit ' + s.lit.join(' '));
      for (const k of ['dot', 'more', 'done']) assert(b.items.includes(k), 'missing ' + k + ': ' + b.items.join(' '));
      if (!b.folds.includes('widths')) assert(b.items.filter((x) => /^[0-4]$/.test(x)).length === 5, 'widths ' + b.items.join(' '));
      assert(!b.bad.length && !b.small.length, JSON.stringify({ bad: b.bad, small: b.small }));
      assert(b.eye && b.pg && b.look && !b.scrub, 'the dock while the pen is on ' + JSON.stringify(b));
      // all three highlighters and three pens, like the other app's toolbar (owner, 2026-11-29)
      assert(!b.folds.includes('pens1') && b.items.filter((x) => /^(hl|pen):/.test(x)).length === 6, 'quick pens with the pen on: ' + b.items.join(' '));
      const d1 = await dock();
      assert(d0 === d1, `the dock moved when the pen came on: ${d0} → ${d1}`);
      ctx.penOn = true;
      return `level ${b.level}; ${b.items.join(' ')}`;
    }, ['ar']);

    await step('A quick pen switches to the pen with its colour; a tap on the lit pen opens its colour card (the dot\'s) under that pen, a tap again closes it', async () => {
      const c = await p.evaluate(() => { const ps = [...document.querySelectorAll('#rd-qt .qt-p[data-qk="pen"]')].filter((b) => b.offsetWidth); return (ps.find((b) => !b.classList.contains('cur')) || ps[0]).dataset.c; });
      await quick(p, `.qt-p[data-qk="pen"][data-c="${c}"]`);
      await until(p, 'the pen', (c) => { const pr = window.A.Ink.prefs(); const tip = ['nib', 'pencil'].includes(pr.tip) ? pr.tip : 'ball'; return pr.tool === 'pen' && String(pr[tip].c) === c; }, c);
      await quick(p, `.qt-p[data-qk="pen"][data-c="${c}"]`);
      await until(p, 'the dot card', () => window.A.InkUI.cardOpen() === 'dot');
      await T(200);
      const cb = await cardBox(p);
      // its arrow points at the lit pen (under the finger), and the pen says its card is open
      const at = await p.evaluate(() => {
        const pen = document.querySelector('#rd-qt .qt-p[data-qk="pen"].on').getBoundingClientRect();
        const ar = document.querySelector('.ink-card .ink-arrow').getBoundingClientRect();
        return { dx: Math.round(ar.left + ar.width / 2 - (pen.left + pen.width / 2)), exp: document.querySelector('#rd-qt .qt-p[data-qk="pen"].on').getAttribute('aria-expanded') };
      });
      await H.shot(p, 'wt04-dot-card');
      assert(cb && cb.down && cb.ok, 'card ' + JSON.stringify(cb));
      assert(Math.abs(at.dx) <= 12 && at.exp === 'true', 'the card is not under the lit pen ' + JSON.stringify(at));
      await quick(p, `.qt-p[data-qk="pen"][data-c="${c}"]`);
      await until(p, 'the card closed by a tap on the pen', () => !window.A.InkUI.cardOpen());
      await quick(p, `.qt-p[data-qk="pen"][data-c="${c}"]`);
      await until(p, 'the dot card again', () => window.A.InkUI.cardOpen() === 'dot');
      await p.keyboard.press('Escape');
      await T(200);
      assert(!(await p.evaluate(() => window.A.InkUI.cardOpen())), 'Esc left the card');
      return `pen ${c}, card ${Math.round(cb.l)}–${Math.round(cb.r)} × ${Math.round(cb.t)}–${Math.round(cb.b)}`;
    }, ['penOn']);

    await step('Eraser, lasso, text, shapes from the top bar; undo and redo from the top bar', async () => {
      for (const k of ['er', 'las', 'tx', 'sh']) {
        if (await p.isVisible(`#rd-qt [data-qk="${k}"]`)) await quick(p, `[data-qk="${k}"]`);
        else {
          await quick(p, '[data-qk="more"]');
          await p.click(`.ink-card [data-ink="${k}"]`);
        }
        await until(p, 'tool ' + k, (k) => window.A.Ink.prefs().tool === k && document.querySelector('#reader .rd').dataset.mode === 'ink', k);
      }
      // a pen stroke with the mouse, then undo and redo from the bar
      await quick(p, '.qt-p[data-qk="pen"].cur');
      await p.evaluate(() => window.A.InkUI.card(null));
      const box = await p.evaluate(() => {
        const pg = window.A.R.current().page;
        const r = document.querySelector(`.pg[data-p="${pg}"]`).getBoundingClientRect();
        return { x: r.left + r.width * 0.3, y: Math.max(r.top, 200) + 120, pg };
      });
      const u0 = await p.evaluate(() => window.A.Ink._state().undo);
      await p.mouse.move(box.x, box.y);
      await p.mouse.down();
      for (let i = 1; i <= 10; i++) await p.mouse.move(box.x + i * 20, box.y + (i % 2) * 14);
      await p.mouse.up();
      await until(p, 'a stroke to undo', (u0) => window.A.Ink._state().undo > u0, u0);
      await until(p, 'undo lit', () => !document.querySelector('#rd-qt [data-qk="undo"]').classList.contains('off'));
      await quick(p, '[data-qk="undo"]');
      await until(p, 'undone', (u0) => window.A.Ink._state().undo === u0 && window.A.Ink._state().redo === 1, u0);
      await quick(p, '[data-qk="redo"]');
      await until(p, 'redone', (u0) => window.A.Ink._state().undo === u0 + 1, u0);
      await H.shot(p, 'wt05-stroke');
      return 'er las tx sh; undo/redo';
    }, ['penOn']);

    await step('«تم» in the top bar leaves the pen: the strip goes, the quick tools stay', async () => {
      await done(p);
      const b = await bars(p);
      const st = await p.evaluate(() => ({ hidden: document.querySelector('#rd-ink').hidden, on: window.A.Ink.isOn() }));
      assert(st.hidden && !st.on, 'strip ' + JSON.stringify(st));
      assert(b.qt && !b.items.includes('done') && b.items.includes('hl'), 'bar ' + b.items.join(' '));
      ctx.penOff = true;
      return b.items.join(' ');
    }, ['penOn']);

    await step('The dock on a laptop: the eye, the page box and «أأ» side by side in the middle, the same with the pen on', async () => {
      const g = () => p.evaluate(() => {
        const bx = (q) => { const e = document.querySelector('#reader ' + q); const r = e.getBoundingClientRect(); return [r.left, r.right]; };
        const xs = ['#rd-eye', '.rd-bot .rd-pg', '.rd-bot .rd-lookb'].map(bx).sort((a, b) => a[0] - b[0]);
        const gaps = xs.slice(1).map((x, i) => Math.round(x[0] - xs[i][1]));
        return { mid: Math.round((xs[0][0] + xs[2][1]) / 2 - innerWidth / 2), gaps, span: Math.round(xs[2][1] - xs[0][0]) };
      });
      const out = [];
      for (const [w, h] of [[1440, 900], [1180, 820]]) {
        await p.setViewportSize({ width: w, height: h });
        await openBook(p, ctx.ar, 9);
        const a = await g();
        await p.mouse.move(w / 2, h / 2);
        await p.keyboard.press('KeyP');
        await until(p, 'the pen on', () => document.querySelector('#reader .rd').dataset.mode === 'ink');
        await T(300);
        const b = await g();
        await H.shot(p, `wt12-dock-centred-${w}`);
        await done(p);
        assert(Math.abs(a.mid) <= 30 && a.gaps.every((x) => x >= 0 && x <= 24), `${w}: not grouped in the middle ` + JSON.stringify(a));
        assert(JSON.stringify(a) === JSON.stringify(b), `${w}: the dock moved with the pen on ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
        out.push(`${w}: ${a.span}px wide, ${a.mid >= 0 ? '+' : ''}${a.mid} from the middle`);
      }
      return out.join('; ');
    }, ['penOff']);

    await step('1000–1140 with the pen on (Arabic, English; scrolling, «صفحتين»; and no room at all): «تم» and the page box stay on the screen', async () => {
      const seen = [];
      const check = async (tag, w) => {
        await p.mouse.move(w / 2, 400);
        await p.keyboard.press('KeyP');
        await until(p, 'the pen on', () => document.querySelector('#reader .rd').dataset.mode === 'ink');
        await T(500);
        const g = await p.evaluate(() => {
          const v = (e) => !!(e && e.offsetWidth && e.offsetHeight);
          const d = [...document.querySelectorAll('[data-ink="done"]')].find(v);
          const pg = document.querySelector('#reader .rd-bot .rd-pg');
          const s = document.querySelector('#rd-ink');
          const r = (e) => e && e.getBoundingClientRect();
          return { done: d && [r(d).left, r(d).right], pg: v(pg) && [r(pg).left, r(pg).right], where: s.closest('.rd-top') ? 'top' : 'dock', fit: s.dataset.fit, over: s.scrollWidth - s.clientWidth, pens: [...document.querySelectorAll('#rd-qt .qt-p')].filter(v).length };
        });
        const ok = g.done && g.done[0] >= -0.5 && g.done[1] <= w + 0.5 && g.pg && g.pg[0] >= -0.5 && g.pg[1] <= w + 0.5;
        if (!ok || /squeezed|1024$/.test(tag)) await H.shot(p, `wt13-pen-${tag}`);
        assert(ok, `${tag}: ` + JSON.stringify(g));
        // from 1024 (an iPad sideways) the top bar keeps all 3 highlighters and 3 pens with the pen on (owner, 2026-11-30)
        if (w >= 1024 && !/squeezed/.test(tag)) assert(g.where === 'top' && g.pens === 6, `${tag}: ${g.pens} quick pens (${g.where})`);
        if (g.where === 'dock') assert(g.over <= 1 && !(g.pg[1] > g.done[0] && g.done[1] > g.pg[0]), `${tag}: the strip spills or covers the page box ` + JSON.stringify(g));
        seen.push(`${tag} ${g.where}/${g.fit}/${g.pens}`);
        await done(p);
      };
      for (const lang of ['eg', 'en']) {
        await p.evaluate((l) => window.A.L.set(l), lang);
        for (const w of [1000, 1024, 1060, 1100, 1140]) {
          await p.setViewportSize({ width: w, height: 768 });
          await openBook(p, ctx.ar, 9);
          await check(`${lang}-${w}`, w);
          await p.evaluate(() => window.A.R._way('spread'));
          await T(1200);
          await check(`${lang}-${w}-spread`, w);
          await p.evaluate(() => window.A.R._way('scroll'));
          await T(600);
        }
        // no room in the top bar at all (a long acts row): the strip in the dock folds, «تم» and the page box stay
        await p.setViewportSize({ width: 1024, height: 768 });
        await openBook(p, ctx.ar, 9);
        await p.evaluate(() => { document.querySelector('#reader .rd-top').style.paddingInlineStart = '520px'; });
        await T(400);
        await check(`${lang}-1024-squeezed`, 1024);
        await p.evaluate(() => { document.querySelector('#reader .rd-top').style.paddingInlineStart = ''; });
      }
      await p.evaluate(() => window.A.L.set('eg'));
      return seen.join(', ');
    }, ['penOff']);

    await step('Keys: H, N, P (the strip joins the top bar), Esc; «?» opens the keyboard card; right-click still has its card', async () => {
      await p.mouse.move(700, 450);
      await p.keyboard.press('KeyH');
      await until(p, 'H', () => document.querySelector('#reader .rd').dataset.mode === 'hl');
      assert(await p.evaluate(() => document.querySelector('#rd-qt [data-tool="hl"]').classList.contains('on')), 'H did not light the top bar\'s «ظلّل»');
      await p.keyboard.press('Escape');
      await until(p, 'Esc', () => document.querySelector('#reader .rd').dataset.mode === 'none');
      await p.keyboard.press('KeyN');
      await until(p, 'N', () => document.querySelector('#reader .rd').dataset.mode === 'pin');
      await p.keyboard.press('Escape');
      await until(p, 'Esc', () => document.querySelector('#reader .rd').dataset.mode === 'none');
      await p.keyboard.press('KeyP');
      await until(p, 'P', () => document.querySelector('#reader .rd').dataset.mode === 'ink' && !!document.querySelector('#rd-ink').closest('.rd-top'));
      await done(p);
      await p.keyboard.press('Shift+Slash');
      await p.waitForSelector('.sheet.rd-keys', { timeout: 5000 });
      await closeSheets(p);
      const l = await p.evaluate(async () => {
        const pg = window.A.R.current().page;
        const lines = (await window.A.R._lines(pg)) || [];
        const r = document.querySelector(`.pg[data-p="${pg}"]`).getBoundingClientRect();
        const top = document.querySelector('#reader .rd-top').getBoundingClientRect().bottom;
        const ok = lines.filter((x) => x.x1 - x.x0 > 0.3 && r.top + x.t * r.height > top + 20 && r.top + x.b * r.height < innerHeight - 120);
        const x = ok[Math.floor(ok.length / 2)];
        return x && { x: r.left + ((x.x0 + x.x1) / 2) * r.width, y: r.top + ((x.t + x.b) / 2) * r.height };
      });
      assert(l, 'no line on screen');
      await p.mouse.click(l.x, l.y, { button: 'right' });
      await p.waitForSelector('#rx-bar.ctx', { timeout: 5000 });
      await p.keyboard.press('Escape');
      await T(300);
      return 'H N P Esc ? right-click';
    }, ['penOff']);

    await step('Folding: a short bar keeps every tile inside it, folds in order, and «⋯ كمان» opens lasso / text / shapes', async () => {
      const seen = [];
      for (const [w, h] of [[1100, 800], [1024, 768], [1000, 760]]) {
        await p.setViewportSize({ width: w, height: h });
        await openBook(p, ctx.ar, 9);
        for (const pen of [false, true]) {
          if (pen) {
            if (await p.isVisible('#rd-qt .qt-p[data-qk="hl"].cur')) await quick(p, '.qt-p[data-qk="hl"].cur');
            else await p.mouse.move(700, 450), await p.keyboard.press('KeyP');
            await until(p, 'the pen on', () => document.querySelector('#reader .rd').dataset.mode === 'ink');
            await T(400);
          }
          const b = await bars(p);
          seen.push(`${w}${pen ? '+pen' : ''}: ${b.level < 0 ? 'in the dock' : b.folds.join('+') || 'all'}`);
          if (b.level < 0) {
            // no room even folded: the tools (and the pen's strip) stay in the dock, ✎ is back
            const st = await p.evaluate(() => !!document.querySelector('#rd-ink').closest('.rd-bot'));
            assert(!b.qt && (pen ? st : b.dockb), 'level 5 ' + JSON.stringify({ b, st }));
            if (pen) await p.click('#rd-ink [data-ink="done"]');
            continue;
          }
          const f = await p.evaluate(() => {
            const q = document.querySelector('#rd-qt');
            const v = (s) => [...q.querySelectorAll(s)].some((e) => e.offsetWidth);
            return { widths: v('.ink-wtrack'), words: v('.qt-rt span'), read: v('.qt-rt'), ur: v('.qt-ur button'), pens: [...q.querySelectorAll('.qt-p')].filter((e) => e.offsetWidth).length, extras: v('.qt-x'), more: v('.qt-more') };
          });
          assert(!b.bad.length && !b.small.length, `${w}: ` + JSON.stringify({ bad: b.bad, small: b.small }));
          const has = (k) => b.folds.includes(k);
          // with the pen on lasso/text/shapes fold into «⋯ كمان» before a quick pen goes (owner, 2026-11-30)
          const order = pen ? ['widths', 'words', 'read', 'extras', 'pens2', 'pens1'] : ['words', 'pens1', 'extras', 'ur'];
          assert(b.folds.join() === order.slice(0, b.folds.length).join(), 'out of order: ' + b.folds.join());
          assert(f.words === (!has('words') && !has('read')), 'words ' + JSON.stringify(f) + ' ' + b.folds);
          assert(f.read === !has('read'), 'reading tools ' + JSON.stringify(f) + ' ' + b.folds);
          assert(f.pens === (has('pens1') ? 2 : has('pens2') ? 4 : 6), 'pens ' + f.pens + ' ' + b.folds);
          // 1024 sideways (an iPad) with the pen on: all 3 highlighters and 3 pens (the title gives way to ~105px)
          if (pen && w >= 1024) assert(f.pens === 6 && b.titleW >= Math.min(100, b.titleNat) - 1, `${w} pen: ${f.pens} pens, title ${b.titleW}px`);
          assert(f.extras === !has('extras') && f.more === has('extras'), 'extras ' + JSON.stringify(f) + ' ' + b.folds);
          assert(f.ur === !has('ur'), 'undo ' + JSON.stringify(f) + ' ' + b.folds);
          if (pen) assert(f.widths === !has('widths'), 'widths ' + JSON.stringify(f) + ' ' + b.folds);
          await H.shot(p, `wt06-fold-${w}${pen ? '-pen' : ''}`);
          if (has('extras')) {
            await quick(p, '[data-qk="more"]');
            await until(p, 'the more card', () => window.A.InkUI.cardOpen() === 'more');
            const q = await p.evaluate(() => window.A.InkUI._quick());
            if (q.shown) {
              // the strip fits up there too: the card hangs under the bar with lasso, text and shapes
              const tiles = await p.$$eval('.ink-card [data-ink]', (x) => x.map((e) => e.dataset.ink));
              const inBar = await p.$$eval('#rd-qt .qt-x', (x) => x.filter((e) => e.offsetWidth).map((e) => e.dataset.qk));
              assert(['las', 'tx', 'sh'].every((k) => tiles.includes(k) || inBar.includes(k)), 'more card ' + tiles.join(' ') + ' | bar ' + inBar.join(' '));
              const cb = await cardBox(p);
              assert(cb && cb.down && cb.ok, 'card ' + JSON.stringify(cb));
              await H.shot(p, `wt07-fold-more-${w}${pen ? '-pen' : ''}`);
              if (tiles.includes('tx')) {
                await p.click('.ink-card [data-ink="tx"]');
                await until(p, 'text', () => window.A.Ink.prefs().tool === 'tx');
                const lit = await p.evaluate(() => { const m = document.querySelector('#rd-qt .qt-more'); return m.classList.contains('on') && m.dataset.g === 'tx'; });
                assert(lit, '«⋯» does not show the text tool');
                ctx.folded = true;
                seen.push('⋯ in the top bar');
              } else seen.push('⋯ turned the pen on: lasso / text / shapes back in the bar');
            } else {
              // the pen on does not fit up there: the strip is in the dock with all six tools, «كمان» open over it
              const st = await p.evaluate(() => { const s = document.querySelector('#rd-ink'); return { bot: !!s.closest('.rd-bot'), fit: s.dataset.fit, t: [...s.querySelectorAll('.ink-track [data-ink]')].map((e) => e.dataset.ink) }; });
              assert(st.bot && ['las', 'tx', 'sh'].every((k) => st.t.includes(k)), 'dock strip ' + JSON.stringify(st));
              seen.push('⋯ → the pen in the dock');
            }
            if (!pen) await done(p);
          }
          if (pen) await done(p);
        }
      }
      await p.setViewportSize({ width: 1100, height: 800 });
      await openBook(p, ctx.ar, 9);
      // force the last fold: a narrow bar by a long acts row is hard to make, so squeeze the bar itself
      if (!ctx.folded) {
        await p.evaluate(() => { document.querySelector('#reader .rd-top').style.paddingInlineStart = '360px'; });
        await T(400);
        const b = await bars(p);
        seen.push(`squeezed: ${b.folds.join('+')}`);
        assert(b.folds.includes('extras'), 'still ' + b.folds.join('+'));
        await quick(p, '[data-qk="more"]');
        await until(p, 'the more card', () => window.A.InkUI.cardOpen() === 'more');
        const tiles = await p.$$eval('.ink-card [data-ink]', (x) => x.map((e) => e.dataset.ink));
        // (lasso / text / shapes are in the card, back in the bar, or in the strip when it went to the dock)
        const inBar = await p.$$eval('#rd-qt .qt-x, #rd-ink .ink-track [data-ink]', (x) => x.filter((e) => e.offsetWidth).map((e) => e.dataset.qk || e.dataset.ink));
        assert(['las', 'tx', 'sh'].every((k) => tiles.includes(k) || inBar.includes(k)), 'more card ' + tiles.join(' ') + ' | bar ' + inBar.join(' '));
        await H.shot(p, 'wt07-fold-more-squeezed');
        await done(p);
        await p.evaluate(() => { document.querySelector('#reader .rd-top').style.paddingInlineStart = ''; });
      }
      // so narrow nothing fits: the tools go back to the dock (✎)
      await p.evaluate(() => { document.querySelector('#reader .rd-top').style.paddingInlineStart = '700px'; });
      await T(400);
      const z = await bars(p);
      seen.push(`no room: ${z.level < 0 ? 'in the dock' : z.folds.join('+')}`);
      assert(z.level < 0 && !z.qt && z.dockb && !z.scrub, 'no room ' + JSON.stringify(z));
      await p.evaluate(() => { document.querySelector('#reader .rd-top').style.paddingInlineStart = ''; });
      await T(400);
      assert((await bars(p)).qt, 'the tools did not come back');
      return seen.join('; ');
    }, ['penOff']);

    await step('Light, dark and night paper; English mirrors (title left, tools between, buttons right)', async () => {
      await p.setViewportSize({ width: 1440, height: 900 });
      const out = [];
      for (const [app, paper, lang] of [['light', 'day', 'eg'], ['dark', 'day', 'eg'], ['light', 'night', 'eg'], ['light', 'day', 'en'], ['dark', 'night', 'en']]) {
        await p.evaluate(({ app, paper, lang }) => {
          const A = window.A;
          A.U.store.set('theme', app);
          A.V.applyTheme();
          A.U.store.set('readerPrefs', Object.assign({}, A.U.store.get('readerPrefs', {}), { theme: paper }));
          A.U.store.set('rdThemeSet', true);
          if (A.L.lang !== lang) A.L.set(lang);
        }, { app, paper, lang });
        await openBook(p, ctx.ar, 9, true);
        await quick(p, '.qt-p[data-qk="hl"].cur');
        await until(p, 'the pen on', () => document.querySelector('#reader .rd').dataset.mode === 'ink');
        await T(300);
        const look = await p.evaluate(() => {
          const rd = document.querySelector('#reader .rd');
          const g = (s) => document.querySelector(s).getBoundingClientRect();
          const col = getComputedStyle(document.querySelector('#rd-qt [data-qk="er"]')).color;
          return { paper: rd.dataset.theme, title: g('.rd-title').left, qt: g('#rd-qt').left, acts: g('.rd-acts').left, ink: col, bar: getComputedStyle(document.querySelector('.rd-top')).backgroundColor, done: document.querySelector('#rd-qt [data-ink="done"]').textContent.trim() };
        });
        const b = await bars(p);
        await H.shot(p, `wt08-${lang}-${app}-${paper}`);
        assert(look.paper === paper, 'paper ' + look.paper);
        assert(!b.bad.length && !b.small.length, JSON.stringify({ bad: b.bad, small: b.small }));
        if (lang === 'en') assert(look.title < look.qt && look.qt < look.acts && look.done === 'Done', 'English order ' + JSON.stringify(look));
        else assert(look.title > look.qt && look.qt > look.acts, 'Arabic order ' + JSON.stringify(look));
        await done(p);
        out.push(`${lang}/${app}/${paper} level ${b.level}`);
      }
      await p.evaluate(() => {
        const A = window.A;
        A.L.set('eg');
        A.U.store.set('theme', 'light');
        A.V.applyTheme();
        A.U.store.set('readerPrefs', Object.assign({}, A.U.store.get('readerPrefs', {}), { theme: 'day' }));
      });
      return out.join('; ');
    }, ['penOff']);

    await step('820×1180 and 768×1024 (tablets upright): no slider (owner, 2026-11-29), the page box and ✎ in the dock, nothing in the top bar; the pen in the dock with «تم» and the page box on the screen', async () => {
      const out = [];
      for (const [w, h] of [[820, 1180], [768, 1024]]) {
        await p.setViewportSize({ width: w, height: h });
        await openBook(p, ctx.ar, 9);
        const b = await bars(p);
        await H.shot(p, `wt09-tablet-upright-${w}`);
        const n = await p.$$eval('#rd-qt button', (x) => x.length);
        assert(b.wide && !b.qtIn && !b.qt && n === 0, `${w}: quick tools ` + JSON.stringify({ wide: b.wide, qt: b.qt, n }));
        assert(!b.scrub && b.dockb && b.pg && b.eye && b.look, `${w}: dock ` + JSON.stringify(b));
        // the pen still opens in the dock; it folds so «تم» and the page box keep their places on the screen
        await p.click('#reader .rd-dockb');
        await p.click('#reader .rd-tools [data-tool="ink"]');
        await until(p, 'the strip in the dock', () => { const s = document.querySelector('#rd-ink'); return s && !s.hidden && !!s.closest('.rd-bot') && s.dataset.fit === 'm'; });
        await T(300);
        const g = await p.evaluate(() => {
          const s = document.querySelector('#rd-ink');
          const r = (q) => { const e = document.querySelector(q); const x = e && e.offsetWidth && e.getBoundingClientRect(); return x ? [Math.round(x.left), Math.round(x.right)] : null; };
          return { done: r('#rd-ink [data-ink="done"]'), pg: r('#reader .rd-bot .rd-pg'), over: s.scrollWidth - s.clientWidth, tools: [...s.querySelectorAll('.ink-track [data-ink]')].length, sw: s.querySelectorAll('.ink-tray .ink-sw').length };
        });
        await H.shot(p, `wt09-tablet-upright-${w}-pen`);
        assert(g.done && g.done[0] >= 0 && g.done[1] <= w && g.pg && g.pg[0] >= 0 && g.pg[1] <= w && g.over <= 1, `${w}: ` + JSON.stringify(g));
        assert(g.tools === 6, `${w}: six tools in the strip ` + JSON.stringify(g));
        await done(p);
        out.push(`${w}: page box ${g.pg}, «تم» ${g.done}, ${g.sw} colours`);
      }
      return out.join('; ');
    }, ['ar']);

    await step('Pen on: a tablet sideways (1180×820) has as many one-tap pen tools as upright (820×1180), and 1280/1440 all 3+3 quick pens', async () => {
      const count = async (w, h) => {
        await p.setViewportSize({ width: w, height: h });
        await openBook(p, ctx.ar, 9);
        if (w > h) await quick(p, '.qt-p[data-qk="pen"].cur');
        else await p.click('#reader .rd-dockb'), await p.click('#reader .rd-tools [data-tool="ink"]');
        await until(p, 'the pen on', () => document.querySelector('#reader .rd').dataset.mode === 'ink');
        await T(400);
        const c = await p.evaluate(() => {
          const v = (e) => !!(e && e.offsetWidth);
          const q = [...document.querySelectorAll('#rd-qt [data-qk]')].filter(v).map((e) => e.dataset.qk + (e.dataset.c != null ? ':' + e.dataset.c : ''));
          const s = [...document.querySelectorAll('#rd-ink [data-ink], #rd-ink [data-ink-c]')].filter(v).map((e) => e.dataset.ink || 'c:' + e.dataset.inkC);
          // tools (highlighter, pen, eraser, lasso, text, shapes) one tap away, and the pen colours one tap away
          const tools = new Set([...q, ...s].map((x) => x.split(':')[0]).filter((x) => ['hl', 'pen', 'er', 'las', 'tx', 'sh'].includes(x)));
          const colours = q.filter((x) => /^(hl|pen):/.test(x)).length + s.filter((x) => x.startsWith('c:')).length;
          return { tools: tools.size, colours, pens: q.filter((x) => /^(hl|pen):/.test(x)).length };
        });
        await done(p);
        return c;
      };
      const up = await count(820, 1180);
      const side = await count(1180, 820);
      const l1 = await count(1280, 800);
      const l2 = await count(1440, 900);
      assert(side.tools >= up.tools && side.colours >= up.colours, `sideways ${JSON.stringify(side)} < upright ${JSON.stringify(up)}`);
      assert(l1.pens === 6 && l2.pens === 6, `quick pens 1280 ${l1.pens}, 1440 ${l2.pens}`);
      return `upright ${JSON.stringify(up)}, sideways ${JSON.stringify(side)}, 1280 ${l1.pens} pens, 1440 ${l2.pens} pens`;
    }, ['ar']);

    await step('A phone 390×844 and 844×390 (touch): unchanged — nothing in the top bar, the dock as it was', async () => {
      await closeBook(p);
      const u = await H.newUser(browser, env, 'tools@test.local', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      const q = u.page;
      await q.waitForSelector('.shell #screen', { timeout: 20000 });
      await q.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
      await T(400);
      await openBook(q, ctx.ar, 9);
      const up = await bars(q);
      await H.shot(q, 'wt10-phone');
      await q.setViewportSize({ width: 844, height: 390 });
      await T(1500);
      const side = await bars(q);
      const land = await q.evaluate(() => document.querySelector('#reader .rd').classList.contains('land'));
      await H.shot(q, 'wt11-phone-sideways');
      await u.context.close();
      const n = (b) => b.items.length;
      assert(!up.wide && !up.qt && !n(up) && !up.scrub && up.pg && up.dockb, 'upright ' + JSON.stringify(up));
      assert(land && !side.wide && !side.qt && !n(side), 'sideways ' + JSON.stringify(side));
      return 'upright: page box + ✎; sideways: rails';
    }, ['ar']);

    await step('No errors in the console', async () => {
      const errs = p.__errors.filter((e) => !/favicon|fonts|404/.test(e));
      assert(!errs.length, errs.slice(0, 4).join('\n'));
    }, ['p']);
  } catch (e) {
    console.error('crash', e);
  } finally {
    await browser.close();
    await env.stop();
    const fail = results.filter((r) => r.status === 'FAIL').length;
    console.log(`\n==== ${results.filter((r) => r.status === 'PASS').length} passed, ${fail} failed, ${results.filter((r) => r.status === 'SKIP').length} skipped — screenshots in tests/e2e/shots`);
    process.exit(fail ? 1 : 0);
  }
})();
