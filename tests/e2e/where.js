#!/usr/bin/env node
/*
 * "Where am I in this book": a table of hand-built states and every answer the app gives for each (cleanup round 57,
 * step B0 of .ui-climb/notes55/cleanup/fable.md). The cleanup must leave every answer as it is, bugs included.
 *
 * Each state is a progress doc, a place («وقفت هنا», priv.place) and a plan, on a circle book (with a plan or without)
 * or on a private book, put straight into this phone's copy (no write leaves the phone while the table runs). For each
 * state the table records:
 *   G.myPlace · G.openAt · G.resumeAt (both modes) · G.myCurrent · G.readPct · G.readTo · the portion's pages read by
 *   each measure (prog.seen, G.seenOut, G.readRanges) · D.reach · the widget's data (widget.js) · Today's button
 *   (words, page, status line) · the book page's button · the private book's card · V.circlePlace · the forecast's
 *   input count (pages left).
 * States named «bugN-…» are the 8 bugs the council found (notes55/cleanup): their answers are today's, wrong ones too.
 *
 * The answers are compared with tests/e2e/where.golden.json; any difference fails. UPDATE=1 rewrites the file.
 * The table runs twice (the second time in reverse order) and both runs must agree.
 *
 *   node tests/e2e/where.js
 *   UPDATE=1 node tests/e2e/where.js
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
const GOLDEN = path.join(__dirname, 'where.golden.json');
const UPDATE = process.env.UPDATE === '1';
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
    console.log(`FAIL  ${name}\n      ${String((e && e.message) || e).split('\n').slice(0, 40).join('\n      ')}`);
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

/* ---------- the states ----------
   book: 'c' the circle book (40 pages), 'p' the private book (40 pages).
   plan: null (no plan) or { size, cur, from?, to? }: portions of `size` pages over pages from..to (default the whole
     book), ids w1, w2, …; portion i (0-based) is due `i - cur` days from today (cur = today's portion).
   range: «صفحات الكتاب» {from, to}.
   prog: the progress doc (null: none). place: priv.place for the book (null: none). local: this phone's `last:<book>`.
   outbox: reading waiting on this phone to be sent (offline), entries of this book ({seen, last, mv?, n}).
   A string '@d' is today + d days at noon (ISO); '@d:h' at hour h. '%today' is today's date key. */
const P10 = { size: 4, cur: 2 }; // 10 portions of 4 pages, today's is w3 (pp. 9–12)
const P10L = { size: 4, cur: 5 }; // the same, today's is w6 (pp. 21–24): a late joiner's book
const P4 = { size: 10, cur: 1 }; // 4 portions of 10 pages, today's is w2 (pp. 11–20)
const R36 = { from: 1, to: 36 }; // the last 4 pages are the index
const done = (...ids) => Object.fromEntries(ids.map((x) => [x, '@-1']));
const doneR = (size, ...ids) => Object.fromEntries(ids.map((x) => { const i = +x.slice(1) - 1; return [x, [i * size + 1, (i + 1) * size]]; }));
const STATES = [
  // a circle book with a plan
  { name: 'plan-no-doc', book: 'c', plan: P10, prog: null },
  { name: 'plan-fresh', book: 'c', plan: P10, prog: { seen: [], done: {}, last: 1 } },
  { name: 'plan-read-1-6', book: 'c', plan: P10, prog: { seen: [[1, 6]], done: {}, last: 6 }, place: { p: 6, y: 0.3, at: '@0', manual: false } },
  { name: 'plan-hand-place-7', book: 'c', plan: P10, prog: { seen: [[1, 6]], done: {}, last: 6 }, place: { p: 7, y: 0.2, at: '@0', manual: true } },
  { name: 'plan-last-past-place-by-3', book: 'c', plan: P10, prog: { seen: [[1, 12]], done: {}, last: 12 }, place: { p: 5, y: 0.5, at: '@-1', manual: false } },
  { name: 'plan-last-past-place-by-2', book: 'c', plan: P10, prog: { seen: [[1, 7]], done: {}, last: 7 }, place: { p: 5, y: 0.5, at: '@-1', manual: false } },
  { name: 'plan-hand-place-back', book: 'c', plan: P10, prog: { seen: [[1, 10]], done: {}, last: 10 }, place: { p: 3, y: 0.1, at: '@0', manual: true } },
  { name: 'plan-local-last-only', book: 'c', plan: P10, prog: { seen: [[1, 9]], done: {} }, local: 9 },
  { name: 'plan-done-1-2-place-at-end', book: 'c', plan: P10, prog: { seen: [[1, 8]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 8 }, place: { p: 8, y: 0.9, at: '@0', manual: false } },
  { name: 'plan-done-1-2-hand-place-after-mark', book: 'c', plan: P10, prog: { seen: [[1, 8]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 8 }, place: { p: 8, y: 0.4, at: '@0', manual: true } },
  { name: 'plan-done-1-2-hand-place-before-mark', book: 'c', plan: P10, prog: { seen: [[1, 8]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 8 }, place: { p: 8, y: 0.4, at: '@-2', manual: true } },
  { name: 'plan-outside-pages-in-portion', book: 'c', plan: P10, prog: { seen: [[1, 8]], outP: [[9, 10]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 8 }, place: { p: 11, y: 0.2, at: '@0', manual: true } },
  { name: 'plan-front-pages', book: 'c', plan: P10, prog: { seen: [[3, 6]], done: {}, last: 6 }, place: { p: 6, y: 0.5, at: '@0', manual: false } },
  { name: 'plan-front-pages-off', book: 'c', plan: P10, prog: { seen: [[3, 6]], done: {}, last: 6, frontOff: 1 }, place: { p: 6, y: 0.5, at: '@0', manual: false } },
  { name: 'plan-resplit-donep-past-mark', book: 'c', plan: P10, prog: { seen: [], done: done('w1'), doneR: doneR(4, 'w1'), doneP: [[1, 6]], doneO: { w1: 1 }, last: 1 } },
  { name: 'plan-all-done-not-finished', book: 'c', plan: P10, prog: { seen: [[1, 40]], done: done('w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9', 'w10'), doneR: doneR(4, 'w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9', 'w10'), doneP: [[1, 40]], last: 40 }, place: { p: 40, y: 0.9, at: '@0', manual: false } },
  { name: 'plan-finished', book: 'c', plan: P10, prog: { seen: [[1, 30]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 30, finished: '@-1' }, place: { p: 30, y: 0.5, at: '@-1', manual: false } },
  { name: 'plan-late-two-portions', book: 'c', plan: { size: 4, cur: 4 }, prog: { seen: [[1, 2]], done: {}, last: 2 }, place: { p: 2, y: 0.6, at: '@-3', manual: false } },
  { name: 'plan-ahead-done-1-5', book: 'c', plan: P10, prog: { seen: [[1, 20]], done: done('w1', 'w2', 'w3', 'w4', 'w5'), doneR: doneR(4, 'w1', 'w2', 'w3', 'w4', 'w5'), doneP: [[1, 20]], last: 20 }, place: { p: 20, y: 0.95, at: '@0', manual: false } },
  { name: 'plan-join-at-6-nothing-read', book: 'c', plan: P10L, prog: { seen: [], done: {}, last: 1, in: '@0:9', from: { k: 'join', w: 'w6', n: 6, at: '@0:9' } } },
  { name: 'plan-catch-at-5', book: 'c', plan: P10L, prog: { seen: [[1, 8], [17, 18]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 18, from: { k: 'catch', w: 'w5', n: 5, at: '@-1' } }, place: { p: 18, y: 0.5, at: '@0', manual: false } },
  { name: 'plan-slow-from-first', book: 'c', plan: P10L, prog: { seen: [[1, 4]], done: done('w1'), doneR: doneR(4, 'w1'), doneP: [[1, 4]], last: 4, in: '@0:9', from: { k: 'slow', at: '@0:9' } }, place: { p: 4, y: 0.9, at: '@0', manual: false } },
  { name: 'plan-not-reading-in-0', book: 'c', plan: P10, prog: { seen: [[1, 3]], done: {}, last: 3, in: 0 }, place: { p: 3, y: 0.3, at: '@-2', manual: false } },
  { name: 'plan-hand-place-first-page-of-portion', book: 'c', plan: P10, prog: { seen: [[1, 9]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 9 }, place: { p: 9, y: 0.2, at: '@0', manual: true } },
  { name: 'plan-hand-place-p1-nothing-read', book: 'c', plan: P10, prog: { seen: [], done: {}, last: 1 }, place: { p: 1, y: 0.4, at: '@0', manual: true } },
  { name: 'plan-read-here-from-here-hand', book: 'c', plan: P10, prog: { seen: [[1, 4]], done: done('w1'), doneR: doneR(4, 'w1'), doneP: [[1, 4]], last: 14 }, place: { p: 14, y: 0.3, at: '@0', manual: false, hand: true } },
  { name: 'plan-zoomed-place-x', book: 'c', plan: P10, prog: { seen: [[1, 10]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 10 }, place: { p: 10, y: 0.45, x: 0.7, at: '@0', manual: false } },
  { name: 'plan-big-portions-half-read', book: 'c', plan: P4, prog: { seen: [[1, 15]], done: done('w1'), doneR: doneR(10, 'w1'), doneP: [[1, 10]], last: 15 }, place: { p: 15, y: 0.5, at: '@0', manual: false } },
  { name: 'plan-range-1-36-middle', book: 'c', plan: { size: 4, cur: 2, from: 1, to: 36 }, range: R36, prog: { seen: [[1, 10]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 10 }, place: { p: 10, y: 0.5, at: '@0', manual: false } },
  { name: 'plan-range-from-3-fresh', book: 'c', plan: { size: 4, cur: 0, from: 3, to: 38 }, range: { from: 3, to: 38 }, prog: { seen: [], done: {}, last: 1 } },
  // read on offline (fix of bug 9): pp. 10–24 and `last` 24 wait in the outbox; then a move back by hand to 15 (mv)
  { name: 'plan-outbox-read-on-offline', book: 'c', plan: P10, prog: { seen: [[1, 9]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 10 }, place: { p: 10, y: 0.05, at: '@0', manual: false }, outbox: [{ seen: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24], last: 24, n: 15 }] },
  { name: 'plan-outbox-moved-back-by-hand', book: 'c', plan: P10, prog: { seen: [[1, 9]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 10 }, place: { p: 10, y: 0.05, at: '@0', manual: false }, outbox: [{ seen: [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24], last: 24, n: 15 }, { seen: [], last: 15, mv: 1 }] },
  { name: 'plan-place-past-book-plan-end', book: 'c', plan: { size: 4, cur: 2, from: 1, to: 32 }, prog: { seen: [[1, 36]], done: done('w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7'), doneR: doneR(4, 'w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7'), doneP: [[1, 28]], last: 36 }, place: { p: 36, y: 0.5, at: '@0', manual: false } },
  // a circle book with no plan
  { name: 'noplan-fresh', book: 'c', plan: null, prog: { seen: [], done: {}, last: 1 } },
  { name: 'noplan-read-to-12', book: 'c', plan: null, prog: { seen: [[1, 12]], done: {}, last: 12 }, place: { p: 12, y: 0.5, at: '@0', manual: false } },
  { name: 'noplan-finished', book: 'c', plan: null, prog: { seen: [[1, 40]], done: {}, last: 40, finished: '@-1' }, place: { p: 40, y: 0.9, at: '@-1', manual: false } },
  // a private book
  { name: 'private-fresh', book: 'p', prog: { seen: [], done: {}, last: 1 } },
  { name: 'private-read-to-15', book: 'p', prog: { seen: [[1, 15]], done: {}, last: 15 }, place: { p: 15, y: 0.5, at: '@0', manual: false } },
  { name: 'private-last-past-place-by-3', book: 'p', prog: { seen: [[1, 18]], done: {}, last: 18 }, place: { p: 15, y: 0.5, at: '@-1', manual: false } },
  { name: 'private-finished', book: 'p', prog: { seen: [[1, 40]], done: {}, last: 40, finished: '@-1' } },
  // only flipped to p. 5, nothing read: not started (not on Today's strip, «ابدأ»), the "started" rule of circle books
  { name: 'private-flipped-to-5', book: 'p', prog: { seen: [], done: {}, last: 5 } },
  { name: 'private-flipped-to-5-place-saved', book: 'p', prog: { seen: [], done: {}, last: 5 }, place: { p: 5, y: 0.3, at: '@0', manual: false } },
  //   started: «وقفت هنا» put by hand; pages said read outside the app; pages read offline, waiting in the outbox
  { name: 'private-hand-place-5-nothing-read', book: 'p', prog: { seen: [], done: {}, last: 5 }, place: { p: 5, y: 0.3, at: '@0', manual: true } },
  { name: 'private-said-read-outside', book: 'p', prog: { seen: [], outP: [[1, 6]], done: {}, last: 6 } },
  { name: 'private-read-offline', book: 'p', prog: { seen: [], done: {}, last: 1 }, outbox: [{ seen: [4, 5], last: 5, n: 2 }] },
  // the 8 bugs (notes55/cleanup): today's answers, wrong ones included
  // 1. a late joiner flipped to p. 5 (nothing read), then started with the circle at portion 6 (pp. 21–24):
  //    G.openAt takes `last` 5 as "started": «كمّل من ص ٥»
  { name: 'bug1-late-joiner-flipped-to-5', book: 'c', plan: P10L, prog: { seen: [], done: {}, last: 5, in: '@0:9', from: { k: 'join', w: 'w6', n: 6, at: '@0:9' } } },
  //    (its fix) the same, but pp. 4–5 really read offline, waiting in the outbox: started, «كمّل من ص ٥»
  { name: 'bug1-late-joiner-read-offline-before-start', book: 'c', plan: P10L, prog: { seen: [], done: {}, last: 5, in: '@0:9', from: { k: 'join', w: 'w6', n: 6, at: '@0:9' } }, outbox: [{ seen: [4, 5], last: 5, n: 2 }] },
  // 2. place on 25 (read), «خلّصته» on portion 4 (31–40) by mistake moved it to 40 (placeToMark), then the mark taken
  //    off: (fixed) the place goes back to 25 with its line (V.unmarkWird puts back what the mark's place replaced;
  //    the flow is in markback.js), so this is what the app leaves
  { name: 'bug2-unmark-keeps-moved-place', book: 'c', plan: { size: 10, cur: 2 }, prog: { seen: [[1, 25]], done: done('w1', 'w2'), doneR: doneR(10, 'w1', 'w2'), doneP: [[1, 20]], last: 25, autoOff: { w4: [31, 40] } }, place: { p: 25, y: 0.4, at: '@0:5', manual: false } },
  // 3. portion 3 (21–30), pages 21–25 said read outside the app: Today «فاضل ٥ صفحات», the widget «٠ من ١٠»
  { name: 'bug3-widget-counts-seen-only', book: 'c', plan: { size: 10, cur: 2 }, prog: { seen: [[1, 20]], outP: [[21, 25]], done: done('w1', 'w2'), doneR: doneR(10, 'w1', 'w2'), doneP: [[1, 20]], last: 20 }, place: { p: 26, y: 0.1, at: '@0', manual: true } },
  // 4. portions 1–5 marked done on paper (no pages read here or said read outside): 50% read, the forecast counts 40 left
  { name: 'bug4-forecast-ignores-marks', book: 'c', plan: { size: 4, cur: 5 }, prog: { seen: [], done: done('w1', 'w2', 'w3', 'w4', 'w5'), doneR: doneR(4, 'w1', 'w2', 'w3', 'w4', 'w5'), doneP: [[1, 20]], doneO: { w1: 1, w2: 1, w3: 1, w4: 1, w5: 1 }, last: 1 } },
  // 5. joined late at portion 6 and finished it: V.circlePlace puts me (the only reader) on portion 1
  { name: 'bug5-circleplace-ignores-from', book: 'c', plan: P10L, prog: { seen: [[21, 24]], done: { w6: '@0:11' }, doneR: doneR(4, 'w6'), doneP: [[21, 24]], last: 24, in: '@0:9', from: { k: 'join', w: 'w6', n: 6, at: '@0:9' } }, place: { p: 24, y: 0.9, at: '@0:11', manual: false } },
  // 6. portion 3 (9–12): «وقفت هنا» by hand on 11, `last` 10: G.resumeAt opens 10 (and 9 when last is the portion's end)
  { name: 'bug6-resumeat-ignores-place', book: 'c', plan: P10, prog: { seen: [[1, 10]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 10 }, place: { p: 11, y: 0.3, at: '@0', manual: true } },
  { name: 'bug6-resumeat-last-at-portion-end', book: 'c', plan: P10, prog: { seen: [[1, 10]], done: done('w1', 'w2'), doneR: doneR(4, 'w1', 'w2'), doneP: [[1, 8]], last: 12 }, place: { p: 11, y: 0.3, at: '@0', manual: true } },
  // 7. «وقفت هنا» by hand on 30 before p. 29 was counted (`last` 28): the private card and the no-plan card say 28,
  //    the reader opens 30 (G.myPlace)
  { name: 'bug7-private-card-says-last', book: 'p', prog: { seen: [[1, 28]], done: {}, last: 28 }, place: { p: 30, y: 0.2, at: '@0', manual: true } },
  { name: 'bug7-noplan-card-says-last', book: 'c', plan: null, prog: { seen: [[1, 28]], done: {}, last: 28 }, place: { p: 30, y: 0.2, at: '@0', manual: true } },
  // 8. the book's own pages end at 36 (37–40 the index); portion 9 (33–36) marked by an older app, my place on 36:
  //    G.openAt goes on at 37 (b.pages, not G.span(b).to)
  { name: 'bug8-openat-past-span-end', book: 'c', plan: { size: 4, cur: 2, from: 1, to: 36 }, range: R36, prog: { seen: [[29, 36]], done: done('w9'), doneR: doneR(4, 'w9'), doneP: [[33, 36]], last: 36 }, place: { p: 36, y: 0.9, at: '@-2', manual: false } },
];

/* Runs in the page: put one state on this phone's copy and read every answer. */
function runState([st, ids]) {
  const { S, D, G, U, V } = window.A;
  const W = window.A.Widget;
  const td = U.today();
  const fix = (v) => {
    if (typeof v === 'string' && /^@-?\d+(:\d+)?$/.test(v)) {
      const [d, h] = v.slice(1).split(':');
      return U.addDays(td, +d) + `T${String(h == null ? 12 : +h).padStart(2, '0')}:00:00.000Z`;
    }
    if (v === '%today') return td;
    if (Array.isArray(v)) return v.map(fix);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fix(x)]));
    return v;
  };
  const priv = st.book === 'p';
  const id = priv ? ids.p : ids.c;
  const base = window.__whereBase[st.book];
  // the book: its plan and «صفحات الكتاب»
  const book = Object.assign({}, base);
  delete book.range;
  if (!priv) {
    const pl = st.plan;
    const wirds = [];
    if (pl) {
      const from = pl.from || 1, to = pl.to || base.pages;
      for (let i = 0, a = from; a <= to; i++, a += pl.size) {
        const d = U.addDays(td, i - pl.cur);
        wirds.push({ id: 'w' + (i + 1), n: i + 1, from: a, to: Math.min(to, a + pl.size - 1), start: d, due: d });
      }
    }
    book.wirds = wirds;
    if (st.range) book.range = st.range;
    S.books.set(id, book);
  } else S.myBooks.set(id, book);
  // the progress doc
  const prog = st.prog ? Object.assign({ b: id, u: S.me, joined: fix('@-10') }, fix(st.prog)) : null;
  if (priv) prog ? S.myProg.set(id, prog) : S.myProg.delete(id);
  else prog ? S.prog.set(D.progKey(id, S.me), prog) : S.prog.delete(D.progKey(id, S.me));
  // the place and this phone's `last:`
  const place = Object.assign({}, (S.priv && S.priv.place) || {});
  if (st.place) place[id] = fix(st.place);
  else delete place[id];
  S.priv = Object.assign({}, S.priv, { place });
  U.store.set('last:' + id, st.local || 0);
  U.store.set(D.outboxKey(), (st.outbox || []).map((e) => Object.assign({ b: id, day: td }, e)));
  S.ver++;

  const b = D.book(id);
  const p = D.prog(id);
  const ws = G.wirds(b);
  const w = priv ? null : G.myCurrent(b);
  const sp = G.span(b);
  const lo = w ? w.from : sp.from, hi = w ? w.to : sp.to;
  const r4 = (x) => Math.round(x * 10000) / 10000;
  const txt = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : null);
  const out = {
    myPlace: G.myPlace(b),
    openAt: G.openAt(b, w),
    resumeAt: w ? [G.resumeAt(b, w, true), G.resumeAt(b, w, false)] : null,
    myCurrent: w ? { id: w.id, n: w.n, from: w.from, to: w.to } : null,
    readPct: r4(G.readPct(b, p)),
    readTo: G.readTo(b, p),
    count: { of: w ? w.id : 'book', seen: U.rangesCountIn(p && p.seen, lo, hi), seenOut: U.rangesCountIn(G.seenOut(p), lo, hi), readRanges: U.rangesCountIn(G.readRanges(b, p), lo, hi) },
    reach: D.reach(id),
  };
  if (out.reach === Infinity) out.reach = 'all'; // a finished book: every page
  // the forecast's input: the pages it counts as left (the pace is fixed at a page a day, so it never comes out null)
  const pace = G.pace;
  G.pace = () => ({ perDay: 1, perReadingDay: 1, days: 9, span: 9, pages: 9, readToday: true });
  try {
    const f = G.forecast(b);
    out.forecastLeft = f ? f.left : null;
  } finally {
    G.pace = pace;
  }
  out.circlePlace = priv ? null : V.circlePlace(b, ws);
  // the widget, with this book as its book (it shows the first circle book of Today's strip)
  if (!priv) {
    const hb = V.homeBooks;
    V.homeBooks = () => [b];
    let d;
    try {
      d = W.data();
    } finally {
      V.homeBooks = hb;
    }
    out.widget = {};
    for (const k of ['line', 'short', 'pct', 'done', 'progress', 'page', 'cta']) if (d[k] !== undefined) out.widget[k] = d[k];
  } else out.widget = null;
  // Today: this book on the card
  U.store.set(`homeBook:${window.A.P.circle().id}`, id);
  V.go('home');
  const scr = document.getElementById('screen');
  const hero = scr.querySelector('.hero');
  const mine = hero && (hero.querySelector(`[data-go="book-${CSS.escape(id)}"]`) || hero.querySelector(`[data-b="${CSS.escape(id)}"]`));
  if (!mine) out.today = null;
  else {
    const btn = hero.querySelector('.hero-acts [data-act="read"], .hero-acts [data-act="my-read"]');
    out.today = {
      button: txt(btn),
      page: btn && btn.dataset.p ? +btn.dataset.p : null,
      status: txt(hero.querySelector('.hi-st')),
      acts: btn ? undefined : [...hero.querySelectorAll('.hero-acts .btn')].map(txt),
    };
    if (priv) out.privateCard = { button: txt(btn) };
  }
  if (priv && !out.privateCard) out.privateCard = null;
  // the book page (circle books)
  if (!priv) {
    V.go('book-' + id);
    const bb = scr.querySelector('.bp-actions [data-act="read"]');
    out.bookPage = bb ? { button: txt(bb), page: bb.dataset.p ? +bb.dataset.p : null } : null;
  } else out.bookPage = null;
  V.go('home');
  U.store.set(D.outboxKey(), []); // nothing left for the outbox's own timer to send (writes are blocked) meanwhile
  return JSON.parse(JSON.stringify(out));
}

/* every write the app tries while the table runs stays on the phone (the states are this phone's copy only) */
function blockWrites() {
  const { D } = window.A;
  window.__blocked = [];
  window.__writes = {};
  for (const k of ['saveProg', 'privUpdate', 'mutate', 'set', 'update', 'updateMe', 'addPagesToday']) {
    if (typeof D[k] !== 'function') continue;
    window.__writes[k] = D[k];
    D[k] = (...a) => {
      window.__blocked.push(k + ' ' + (typeof a[0] === 'string' ? a[0] : ''));
      return Promise.resolve();
    };
  }
}

function diff(a, b, at = '') {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a) && !Array.isArray(b)) {
    const out = [];
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out.push(...diff(a[k], b[k], at ? at + '.' + k : k));
    return out;
  }
  return [`${at}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`];
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a;
  const ids = {};
  let run1, run2;
  try {
    await step('A circle of one: a 40-page circle book (with a plan) and a 40-page private book', async () => {
      const A = await H.newUser(browser, env, 'where@test.local', { viewport: { width: 390, height: 844 } });
      a = A.page;
      await a.fill('#cn-name', 'حلقة فين');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '4');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await until(a, 'a book with a plan', () => [...window.A.S.books.values()].some((x) => (x.wirds || []).length), null, 20000);
      ids.c = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      await a.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
      await T(300);
      // the private book, from the shelf
      await a.evaluate(() => window.A.V.go('shelf'));
      await a.waitForSelector('#mylib .my-tile', { timeout: 15000 });
      if ((await a.getAttribute('#mylib .my-tile', 'aria-expanded')) !== 'true') await a.click('#mylib .my-tile');
      await a.waitForSelector('#my-panel:not([hidden])');
      await a.click('#mylib [data-act="my-add"]');
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await until(a, 'private book saved', () => window.A.S.myBooks.size === 1, null, 30000);
      ids.p = await a.evaluate(() => [...window.A.S.myBooks.keys()][0]);
      await until(a, 'reader open', () => window.A.R.isOpen(), null, 30000);
      await a.evaluate(() => window.A.R.close(true));
      await a.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
      // let the app settle (first refresh, the day's quests saved) before the table takes this phone's copy over
      await until(a, 'caught up', () => window.A.D.fresh() && window.A.D.privReady && window.A.D.privReady(), null, 20000);
      await a.evaluate(() => window.A.V.go('home'));
      await T(4000);
      await a.evaluate((ids) => {
        const { S } = window.A;
        window.__whereBase = { c: JSON.parse(JSON.stringify(S.books.get(ids.c))), p: JSON.parse(JSON.stringify(S.myBooks.get(ids.p))) };
      }, ids);
      await a.evaluate(blockWrites);
      return JSON.stringify(ids);
    });

    await step(`The table: ${STATES.length} states, every answer`, async () => {
      assert(ids.c && ids.p, 'no books');
      const names = new Set();
      for (const s of STATES) {
        assert(!names.has(s.name), 'two states named ' + s.name);
        names.add(s.name);
      }
      const r = {};
      for (const s of STATES) r[s.name] = await a.evaluate(runState, [s, ids]);
      run1 = r;
      const onToday = Object.values(run1).filter((x) => x.today).length;
      return `${STATES.length} states, ${onToday} on Today's card`;
    });

    await step('The same table again, in reverse order: the same answers (nothing leaks from one state to the next)', async () => {
      assert(run1, 'no first run');
      const r = {};
      for (const s of STATES.slice().reverse()) r[s.name] = await a.evaluate(runState, [s, ids]);
      const d = [];
      for (const s of STATES) for (const x of diff(run1[s.name], r[s.name])) d.push(`${s.name} ${x}`);
      assert(!d.length, 'the two runs differ:\n' + d.slice(0, 30).join('\n'));
      run2 = r;
    });

    await step(UPDATE ? 'UPDATE=1: where.golden.json written' : 'The answers are the ones in where.golden.json', async () => {
      assert(run1 && run2, 'the table did not run through twice the same');
      const now = {};
      for (const s of STATES) now[s.name] = run1[s.name];
      if (UPDATE) {
        fs.writeFileSync(GOLDEN, JSON.stringify(now, null, 1) + '\n');
        return Object.keys(now).length + ' states written';
      }
      assert(fs.existsSync(GOLDEN), 'no golden file: run once with UPDATE=1');
      const want = JSON.parse(fs.readFileSync(GOLDEN, 'utf8'));
      const d = [];
      for (const k of new Set([...Object.keys(want), ...Object.keys(now)])) {
        if (!(k in now)) d.push(`${k}: in the golden file, not in the table`);
        else if (!(k in want)) d.push(`${k}: a new state (UPDATE=1 to add it)`);
        else for (const x of diff(want[k], now[k])) d.push(`${k} ${x}`);
      }
      assert(!d.length, `${d.length} difference(s) (golden → now):\n` + d.slice(0, 40).join('\n'));
      return Object.keys(now).length + ' states agree';
    });

    const blocked = a ? await a.evaluate(() => window.__blocked || []) : [];
    if (blocked.length) console.log(`      (writes kept on the phone while the table ran: ${[...new Set(blocked)].join(', ')})`);
    const errs = (a ? a.__errors : []).filter((x) => !/favicon|Failed to load resource: the server responded with a status of 404/.test(x));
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
