#!/usr/bin/env node
/*
 * The reader's computed styles, for proving a CSS change shows nothing new (cleanup step A0, .ui-climb/notes55).
 *
 *   OUT=.ui-climb/rd-snap/a node tests/e2e/rd-style-snap.js        # one JSON file per state × size
 *   node tests/e2e/rd-style-diff.js .ui-climb/rd-snap/a .ui-climb/rd-snap/b
 *
 * It seeds the lived-in circle of polish-shots.js (same frozen calendar and random numbers), adds a 12-page English
 * book, then opens the reader in every state of the matrix below at each of its sizes. For every element under
 * #reader and #layers (the sheets), and its ::before and ::after, plus <html> and <body> themselves, it writes all
 * computed properties (custom properties included) and the bounding box. To keep the files small a property is
 * written only when it differs from a plain <div style="all: initial"> (`ref` in each file holds those values);
 * a ::before/::after that draws nothing (content none/normal) is left out (one that appears or goes shows as
 * "new"/"gone"). A few DOM facts that the JS sets from measurements are written too: @class, @hidden, @style, @scroll.
 * Pictures: each capture at a size in PNG_SIZES is also saved as <name>.png (input for rd-pixel-diff.py).
 *
 *   ONLY='hl|pen'   only the states whose name matches     SIZES='740x360,568x320'   only these sizes
 * About 15 minutes for the whole matrix (244 captures) on the owner's PC with other tests running.
 *
 * Nothing is masked; what would change by itself is held still instead:
 *   - the calendar and Math.random are frozen (polish-audit.js), the reading clock is stopped (R._focusSpeed), so no
 *     page counts and no time text moves;
 *   - before each capture localStorage's app keys go back to one clean copy, «وقفت هنا» is put back by hand on the
 *     page that opens (an automatic place keeps the last scroll position, a few hundredths apart from run to run),
 *     and the book is opened afresh;
 *   - the page waits until nothing in the DOM changed for 500 ms; the marks are drawn again once the zoom settled
 *     (R.setEdge with the colour already on: the «وقفت هنا» dots of the page next to the one on screen kept the
 *     zoom of the moment they were drawn, before or after the fit, by timing);
 *   - running animations and transitions are finished, endless ones paused at their start; a state shown for a
 *     moment only (placing, the place toast) is held on by its `pin` in the same task as the reading.
 * The caret's blink is not a style, and Playwright's screenshots hide the caret. :hover is covered by the
 * mouse resting on a button in `hover-tools`, :focus by `page-box`.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const C = require('./polish-shared');

const { H, chromium, T } = C;
const OUT = path.resolve(process.env.OUT || path.join(__dirname, '..', '..', '.ui-climb', 'rd-snap', 'run'));
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const ONLY_SIZES = process.env.SIZES ? process.env.SIZES.split(',') : null;

/* ------------------------------------------------------------------ the matrix
 * Breakpoints of the reader's rules in site/index.html (and ink.css): max-width 460, 520, 699, 760, 899.98;
 * min-width 700, 900; max-height 260, 340, 400, 500; (orientation: landscape) and (max-height: 500px);
 * (hover: hover), (hover: hover) and (pointer: fine), prefers-color-scheme: dark, prefers-reduced-motion.
 * In reader.js: sideways = wider than tall and at most 560 high; wide tools ≥ 1000 wide; the panel beside the
 * page ≥ 1100; upright phone < 640. Phones (both ways) are touch (isMobile, hover: none); tablets and laptops a
 * mouse (hover: hover, pointer: fine).
 */
const SZ = {
  '360x640': 'touch', '390x844': 'touch', '412x915': 'touch', '480x800': 'touch', '600x960': 'touch', // upright: ≤460 | 461–520 | 521–699
  '740x250': 'touch', '568x320': 'touch', '740x360': 'touch', '844x390': 'touch', '915x412': 'touch', '960x540': 'touch', // sideways: ≤260, ≤340, ≤400 (w 700–760), ≤400 (761–899), ≤500 (≥900), >500 but sideways in JS
  '768x1024': 'mouse', '820x1180': 'mouse', '1024x768': 'mouse', '1180x820': 'mouse', '1280x720': 'mouse', '1440x900': 'mouse',
};
const ALL = Object.keys(SZ);
const REP = ['360x640', '568x320', '740x360', '844x390', '915x412', '768x1024', '1024x768', '1440x900'];
const FEW = ['390x844', '740x360', '820x1180', '1280x720'];
const LAND = ['568x320', '740x360', '844x390', '915x412', '960x540', '740x250'];
const WIDE = ['1024x768', '1180x820', '1280x720', '1440x900'];
const PNG_SIZES = ['740x360', '568x320'];

/* Each state: sizes, prefs before opening ({store}, app theme, colour scheme, book, page), and what to do after. */
const ST = [];
const st = (name, sizes, o = {}) => ST.push(Object.assign({ name, sizes }, o));
const panel = (tab) => async (p) => {
  await C.click(p, '#reader .rd-top [data-act="panel"]');
  await p.waitForSelector('#rd-panel:not([hidden])');
  await C.click(p, `#rd-panel [data-act="ptab"][data-tab="${tab}"]`);
};
const tool = (k) => async (p) => {
  if (!(await p.isVisible(`#reader [data-tool="${k}"]`))) await p.evaluate(() => window.A.R._dock(true));
  await C.click(p, `#reader [data-tool="${k}"]`);
};
const look = async (p) => {
  await p.evaluate(() => [...document.querySelectorAll('#reader .rd-lookb, #reader .rd-lookt')].find((b) => b.offsetWidth).click());
  await p.waitForSelector('.sheet-wrap.in .rdm-ways');
};
st('base', ALL);
st('bars-hidden', REP, { act: hideBars });
st('dock-open', REP, { act: (p) => p.evaluate(() => window.A.R._dock(true)) });
st('tool-hl', ALL, { act: tool('hl') });
st('tool-pin', REP, { act: tool('pin') });
st('tool-head', REP, { act: tool('head') });
st('pen', REP, { act: penOn });
st('browsing', REP, { page: 33 });
st('placing', FEW, { act: placing, pin: () => document.querySelector('#reader .rd').classList.add('placing') });
st('panel-toc', FEW, { act: panel('toc') });
st('panel-bm', FEW, { act: panel('bm') });
st('panel-notes', REP, { act: panel('notes') });
st('panel-pics', FEW, { act: panel('pics') });
st('eye', REP, { act: async (p) => { await C.click(p, '#rd-eye'); await p.waitForSelector('#rd-mk:not([hidden])'); } });
st('swap', LAND, { store: { rdTools: 'right' } });
st('swap-hl', ['568x320', '740x360'], { store: { rdTools: 'right' }, act: tool('hl') });
st('paged', REP, { store: { readerPrefs: { zoom: 1, theme: 'day', paged: true } } });
st('book-look', LAND, { store: { rdLandBook: true, rdBook: true } });
st('book-look-wide', ['1024x768', '1440x900'], { store: { readerPrefs: { zoom: 0.3, theme: 'day', paged: true }, rdBook: true } });
st('spread', REP, { act: (p) => p.evaluate(() => window.A.R._way('spread')) });
st('quick-hl', WIDE, { act: async (p) => { await p.click('#rd-qt [data-qk="hl"]').catch(() => p.click('#rd-qt [data-qk]')); } });
st('zoom-menu', ['1024x768', '1280x720'], { act: (p) => C.click(p, '#reader #rd-zoom') });
st('look-sheet', REP, { act: look });
st('menu', FEW, { act: async (p) => { await C.click(p, '#reader .rd-top [data-act="more"]'); await C.sheetUp(p); } });
st('note-open', FEW, { act: async (p) => { await p.evaluate(() => window.A.V.openNote('pn13')); await C.sheetUp(p); } });
st('composer', FEW, { act: async (p, x) => { await p.evaluate((b) => window.A.V.composeNote({ bookId: b, page: 17, rect: { x: 0.2, y: 0.3, w: 0.5, h: 0.03 }, crop: null }), x.B1); await C.sheetUp(p); } });
st('cheer', FEW, { act: (p) => p.evaluate(() => window.A.R._cheer('علّمت مكانك: ص ١٧')), pin: () => { const c = document.querySelector('#rd-cheer'); c.hidden = false; c.classList.add('in'); } });
st('size-hint', FEW, { act: async (p) => { await p.evaluate(() => window.A.R._sizeHint()); await p.waitForSelector('#rd-szhint:not([hidden])', { timeout: 8000 }); } });
st('focus', FEW, { act: (p) => p.evaluate(() => window.A.R.focusQuick(5)) });
st('page-box', FEW, { act: (p) => p.focus('#rd-pgin') });
st('hover-tools', ['768x1024', '1280x720'], { act: async (p) => { await p.hover('#reader .rd-top [data-act="panel"]'); } });
// paper day / sepia / night × the app light / dark / system (dark)
for (const paper of ['day', 'sepia', 'night']) for (const app of ['light', 'dark', 'system']) {
  if (paper === 'day' && app === 'light') continue;
  st(`paper-${paper}-app-${app}`, ['390x844', '740x360', '1280x720'], { store: { readerPrefs: { zoom: 1, theme: paper, paged: false } }, app, dark: app === 'system' });
}
st('pen-night-dark', ['390x844', '740x360'], { store: { readerPrefs: { zoom: 1, theme: 'night', paged: false } }, app: 'dark', act: penOn });
st('en-base', REP, { book: 'en', page: 3 });
st('en-hl', REP, { book: 'en', page: 3, act: tool('hl') });
st('en-paged', FEW, { book: 'en', page: 3, store: { readerPrefs: { zoom: 1, theme: 'day', paged: true } } });
st('en-spread', ['390x844', '1280x720'], { book: 'en', page: 3, act: (p) => p.evaluate(() => window.A.R._way('spread')) });
st('app-en', FEW, { lang: 'en' });
st('app-en-hl', ['390x844', '740x360'], { lang: 'en', act: tool('hl') });

/* ------------------------------------------------------------------ actions */
// the reader's own key for the bars (F), the same as a tap in the middle of the page
async function hideBars(p) {
  await p.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());
  await p.keyboard.press('KeyF');
  await p.waitForSelector('#reader .rd.ui-off', { timeout: 4000 });
}
async function penOn(p) {
  if (await p.isVisible('#rd-qt [data-qk="pen"]')) await p.click('#rd-qt [data-qk="pen"]');
  else {
    if (!(await p.isVisible('#reader [data-tool="ink"]'))) await p.evaluate(() => window.A.R._dock(true));
    await C.click(p, '#reader [data-tool="ink"]');
  }
  await p.waitForFunction(() => { const e = document.querySelector('#rd-ink'); return e && !e.hidden && e.dataset.fit; }, null, { timeout: 8000 });
}
async function placing(p) {
  await p.evaluate(() => {
    const pill = [...document.querySelectorAll('.pg[data-p="17"] .pill-edge')].find((e) => !e.classList.contains('on'));
    if (!pill) throw new Error('no «وقفت هنا» dot on page 17');
    pill.click();
  });
  await p.waitForSelector('#reader .rd.placing');
  // the place toast goes by itself; the snapshot comes after it, with `placing` held on (see `pin`)
  await p.waitForFunction(() => document.querySelector('#rd-cheer').hidden, null, { timeout: 8000 });
}

/* ------------------------------------------------------------------ in the page: wait, then read */
// the place of each book back to the one wanted (p, y, by hand); `at` is now, so it wins over anything older
const PLACE = async (docs) => {
  const A = window.A, want = JSON.parse(docs), have = (A.S.priv || {}).place || {};
  const same = (a, b) => a && b && a.p === b.p && a.y === b.y && !!a.manual === !!b.manual && a.x == null;
  if (Object.keys(want).every((k) => same(have[k], want[k]))) return;
  const at = A.U.nowIso();
  await A.D.privUpdate((c) => Object.assign(c, { place: Object.assign({}, c.place || {}, ...Object.entries(want).map(([k, v]) => ({ [k]: Object.assign({ at }, v) }))) }));
};

const QUIET = () => new Promise((resolve) => {
  let last = performance.now(), n = 0;
  const mo = new MutationObserver(() => { last = performance.now(); n++; });
  mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  const t0 = performance.now();
  const check = () => {
    const now = performance.now();
    if (now - last >= 500 || now - t0 > 10000) {
      mo.disconnect();
      return resolve({ waited: Math.round(now - t0), changes: n });
    }
    setTimeout(check, 50);
  };
  requestAnimationFrame(() => requestAnimationFrame(check));
});

function SNAP(pin) {
  if (pin) (0, eval)('(' + pin + ')')();
  // what runs by itself: finished, or held at its start when it never ends
  for (const a of document.getAnimations()) {
    try {
      const t = a.effect && a.effect.getComputedTiming();
      if (t && t.endTime === Infinity) { a.pause(); a.currentTime = 0; }
      else a.finish();
    } catch (e) { try { a.cancel(); } catch (x) {} }
  }
  const r2 = (n) => Math.round(n * 100) / 100;
  const refEl = document.createElement('div');
  refEl.setAttribute('style', 'all: initial');
  document.documentElement.appendChild(refEl);
  const rcs = getComputedStyle(refEl);
  const ref = {};
  for (let i = 0; i < rcs.length; i++) ref[rcs[i]] = rcs.getPropertyValue(rcs[i]);
  refEl.remove();
  const read = (cs) => {
    const o = {};
    for (let i = 0; i < cs.length; i++) {
      const k = cs[i], v = cs.getPropertyValue(k);
      if (ref[k] !== v) o[k] = v;
    }
    return o;
  };
  const nodes = {};
  const put = (el, key, deep) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const o = read(cs);
    o['@box'] = [r2(r.left), r2(r.top), r2(r.width), r2(r.height)].join(' ');
    if (el.getAttribute('class')) o['@class'] = el.getAttribute('class');
    if (el.hidden) o['@hidden'] = '1';
    if (el.getAttribute('style')) o['@style'] = el.getAttribute('style');
    if (el.scrollTop || el.scrollLeft) o['@scroll'] = r2(el.scrollLeft) + ' ' + r2(el.scrollTop);
    nodes[key] = o;
    for (const pe of ['::before', '::after']) {
      const ps = getComputedStyle(el, pe);
      const c = ps.getPropertyValue('content');
      if (c === 'none' || c === 'normal') continue;
      nodes[key + pe] = read(ps);
    }
    if (!deep) return;
    let i = 0;
    for (const k of el.children) put(k, key + '>' + k.localName + (k.id ? '#' + k.id : '') + ':' + i++, true);
  };
  put(document.documentElement, 'html', false);
  put(document.body, 'body', false);
  put(document.getElementById('reader'), '#reader', true);
  put(document.getElementById('layers'), '#layers', true);
  return { ref, nodes, url: location.hash, vp: [innerWidth, innerHeight] };
}

/* ------------------------------------------------------------------ the run */
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const t0 = Date.now();
  const env = await H.start();
  const browser = await chromium.launch();
  const made = [], failed = [];
  try {
    for (const [i, m] of [C.VIEWER, ...C.OTHERS].entries())
      await env.fake.sql('insert into auth.users (id, email) values ($1, $2)', [`00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, `${m.mail}@polish.local`]);
    const S0 = await C.seed(browser, env);
    await C.consume(S0.p, S0.B1);
    const desk = S0.p;
    // the English book (12 pages, portions of 6), added through the form
    await desk.evaluate(() => window.A.V.go('books'));
    await T(600);
    await desk.locator('[data-act="add-book"]:visible').first().click();
    await desk.setInputFiles('#ab-file', path.join(H.FIXTURES, 'english-12.pdf'));
    await desk.waitForSelector('#ab-form', { timeout: 30000 });
    await desk.click('#ab-form .bk-lang .sp:has(input[value="en"])');
    await desk.click('#ab-form button.btn.big');
    await desk.waitForSelector('#pl-form', { timeout: 30000 });
    await desk.fill('#pl-per', '6');
    await desk.click('#pl-form .row-btns.end > .btn:last-child');
    await desk.waitForFunction(() => [...window.A.S.books.values()].some((b) => b.lang === 'en' && (b.wirds || []).length), null, { timeout: 20000 });
    const EN = await desk.evaluate(() => [...window.A.S.books.values()].find((b) => b.lang === 'en').id);
    await desk.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
    C.log('English book added');
    // the same member on a phone (touch)
    const ph = await H.newUser(browser, env, `${C.VIEWER.mail}@polish.local`, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
    const touch = ph.page;
    await touch.waitForSelector('.shell #screen > *', { timeout: 30000 });
    const pages = { touch, mouse: desk };
    const X = { B1: S0.B1, EN };
    // one clean copy of the app's keys for each, and the data docs the reader writes when it closes
    const clean = {};
    for (const [k, p] of Object.entries(pages)) {
      await p.waitForFunction(() => ['books', 'prog', 'notes', 'priv', 'heads'].every((k) => window.A.S.loaded[k]), null, { timeout: 30000 });
      await p.evaluate(({ B1, EN }) => {
        const { U, R } = window.A;
        window.A.Goals.off = true;
        R._focusSpeed(0.0005); // the reading clock stops: no page counts by itself
        const today = U.today();
        for (const [k, v] of Object.entries({ rdSizeHint: true, rdMoveTip: true, rdSpTip: 9, rdSpPull: 9, rdFocusOffered: today, rdOrientAsked: today, inkShareTip: 9, hdOn: true, rdMarks: 'all', rdPanelPin: false, theme: 'light' })) U.store.set(k, v);
        for (const k of ['rdLandBook', 'rdWay', 'rdTools', 'rdThemeSet', 'rdPtab', 'zoom:' + B1, 'zoom:' + EN, 'zoomS:' + B1, 'zoomS:' + EN]) U.store.del(k);
        U.store.set('readerPrefs', { zoom: 1, theme: 'day', paged: false });
      }, X);
      // open and close once, so the place sits where every capture opens
      await p.evaluate((b) => window.A.R.open(b, { page: 17 }), X.B1);
      await p.waitForSelector('.pg[data-p="17"] canvas', { timeout: 30000 });
      await T(800);
      await p.evaluate(() => window.A.R.close(true));
      await T(1500);
      clean[k] = await p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith('qs:')).map((k) => [k, localStorage.getItem(k)])));
    }
    // «وقفت هنا» put by hand on the page every capture opens: the reader never moves a place put by hand on the page
    // it closes on (an automatic one keeps the last scroll position, a few hundredths apart from run to run)
    const docs = JSON.stringify({ [X.B1]: { p: 17, y: 0.3, manual: true }, [X.EN]: { p: 3, y: 0.3, manual: true } });
    for (const p of Object.values(pages)) await p.evaluate(PLACE, docs);
    C.log('ready');

    const want = ST.filter((s) => !ONLY || ONLY.test(s.name));
    let cur = { touch: '', mouse: '' };
    for (const size of ALL) {
      if (ONLY_SIZES && !ONLY_SIZES.includes(size)) continue;
      const states = want.filter((s) => s.sizes.includes(size));
      if (!states.length) continue;
      const kind = SZ[size], p = pages[kind];
      const [w, h] = size.split('x').map(Number);
      if (cur[kind] !== size) await p.setViewportSize({ width: w, height: h }), (cur[kind] = size);
      for (const s of states) {
        const name = `${s.name}@${size}`;
        try {
          await reset(p, clean[kind], docs, X, s);
          const bid = s.book === 'en' ? X.EN : X.B1, pg = s.page || (s.book === 'en' ? 3 : 17);
          await p.evaluate(([b, pg]) => window.A.R.open(b, { page: pg }), [bid, pg]);
          await p.waitForFunction((pg) => { const c = document.querySelector(`.pg[data-p="${pg}"] canvas`); return c && c.width > 50; }, pg, { timeout: 30000 });
          await p.evaluate(QUIET);
          if (s.act) await s.act(p, X);
          if (kind === 'mouse' && s.name !== 'hover-tools') await p.mouse.move(w - 3, Math.round(h / 2)); // off every button
          // the marks drawn again for the zoom the page settled at: a page next to the one on screen keeps the «وقفت هنا»
          // dots spaced for the zoom of the moment it was drawn (before or after the fit, by timing); the same call as
          // Settings' line colour (R.setEdge), with the colour it already has
          if (s.act) await p.evaluate(QUIET);
          await p.evaluate(() => window.A.R.setEdge('rdLineColor', window.A.R.lineColor()));
          const q = await p.evaluate(QUIET);
          const snap = await p.evaluate(SNAP, s.pin ? String(s.pin) : null);
          snap.name = name;
          snap.settle = q;
          fs.writeFileSync(path.join(OUT, name + '.json.gz'), zlib.gzipSync(JSON.stringify(snap)));
          if (PNG_SIZES.includes(size)) await p.screenshot({ path: path.join(OUT, name + '.png') });
          made.push(name);
          if (q.waited > 9000) C.log(`  ! ${name}: the DOM kept changing (${q.changes} changes)`);
        } catch (e) {
          failed.push(name);
          C.log(`  FAIL ${name}: ${String(e.message || e).split('\n')[0]}`);
        }
      }
      C.log(`${size}: ${states.length} states`);
    }
  } finally {
    await browser.close();
    await env.stop();
  }
  const errs = H.errors.filter((e) => !/ResizeObserver loop/.test(e.message));
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ made, failed, errors: errs.map((e) => e.message), seconds: Math.round((Date.now() - t0) / 1000) }, null, 1));
  C.log(`${made.length} captures in ${OUT}, ${failed.length} failed, ${errs.length} page errors, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (failed.length || errs.length) process.exitCode = 1;
}

/* Back to one starting point: no sheet, the reader closed, the app keys as in the clean copy (plus the state's own),
   the place and progress docs as they were, the app theme and language. */
async function reset(p, clean, docs, X, s) {
  await p.evaluate(() => {
    const A = window.A;
    if (A.R.isOpen()) A.R.close(true);
    A.V.sheets.slice().forEach((x) => x.close());
  });
  await p.emulateMedia({ colorScheme: s.dark ? 'dark' : 'light' });
  await p.evaluate(async ({ clean, docs, X, s }) => {
    const A = window.A;
    for (const k of Object.keys(localStorage)) if (k.startsWith('qs:') && !(k in clean)) localStorage.removeItem(k);
    for (const [k, v] of Object.entries(clean)) if (localStorage.getItem(k) !== v) localStorage.setItem(k, v);
    for (const [k, v] of Object.entries(s.store || {})) A.U.store.set(k, v);
    A.U.store.set('theme', s.app || 'light');
    A.V.applyTheme();
    const lang = s.lang || 'eg';
    if (A.L.lang() !== lang) {
      A.L.set(lang);
      document.getElementById('app').innerHTML = '';
      A.V.render(true);
    }
  }, { clean, docs, X, s: { store: s.store, app: s.app, lang: s.lang } });
  await p.evaluate(PLACE, docs);
  // the sheets' closing (220 ms) and the app re-drawn
  await T(300);
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
