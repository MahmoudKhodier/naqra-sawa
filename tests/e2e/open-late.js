#!/usr/bin/env node
/*
 * «كمّل» opens the circle's portion, not my place (owner's report 2026-12-10, .ui-climb/notes59/open-bug/problem.md).
 *
 * A member who joined a book late reads in portion 3 while the circle is on portion 10. A 120-page book, 15 portions
 * of 8 pages (portion k = pp. 8k-7 … 8k: portion 3 = 17–24, portion 10 = 73–80, due today; portions 1–9 were due
 * before the member joined the book today, `prog.in`). The member read pp. 17–20 in the app and their place is 20.
 *
 * Part 1, the matrix (state written on the server, the phone catches up with P.resync, no tap in between): every mix
 * of the start with the circle (`prog.from.k` join at 10 / catch at 10 / slow / none) × how the place was put (by
 * hand / saved by itself) × portions 1–2 (not marked / «خلّصته» by hand / marked by V.autoDone) × `prog.last` (20, at
 * the place / 74, a page of portion 10 opened since). Each case reads every way in: Today's button, the book page's
 * button, the widget's data, the reading quest, the sheets of portion 3 and of my current portion, «خطة اللحاق» when
 * it shows, the reader opened from Today and opened again with no page (a subset), the copy shown before the first
 * refresh (a subset). The table goes to stdout (and to $OPEN_LATE_JSON when set).
 *
 * Part 2, the walks (the real reader, autoDone on as in the app): how `prog.last` gets ahead of the place.
 *
 * Round 59's fix (owner, 2026-12-10: every way in opens where I am; opening or skimming a page never moves my place,
 * only reading or my own hand does): the 28 steps that printed «BUG:» on main 2d1edbb are plain checks now. bugStep
 * is kept for a known failure to come (it prints «BUG:», XPASS once it passes; OPEN_LATE_STRICT=1 makes it fail).
 *
 *   node tests/e2e/open-late.js
 */
'use strict';
const path = require('path');
const fs = require('fs');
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
const STRICT = process.env.OPEN_LATE_STRICT === '1';
const results = [];
const ctx = {};
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
async function step(name, fn, needs = [], bug = false) {
  const missing = needs.filter((k) => ctx[k] === undefined);
  if (missing.length) {
    results.push({ name, status: 'SKIP' });
    return console.log(`SKIP  ${name}  (needs ${missing.join(', ')})`);
  }
  const t0 = Date.now();
  try {
    const d = await fn();
    if (bug) {
      results.push({ name, status: 'XPASS' });
      console.log(`XPASS ${name}  (${Date.now() - t0} ms)${d ? '  — ' + d : ''}\n      passes now: take its BUG mark off`);
    } else {
      results.push({ name, status: 'PASS' });
      console.log(`PASS  ${name}  (${Date.now() - t0} ms)${d ? '  — ' + d : ''}`);
    }
  } catch (e) {
    const msg = String((e && e.message) || e).split('\n').slice(0, 8).join('\n      ');
    if (bug) {
      results.push({ name, status: STRICT ? 'FAIL' : 'BUG' });
      console.log(`BUG:  ${name}  (${Date.now() - t0} ms)\n      ${msg}`);
    } else {
      results.push({ name, status: 'FAIL' });
      console.log(`FAIL  ${name}  (${Date.now() - t0} ms)\n      ${msg}`);
    }
  }
}
const bugStep = (name, fn, needs = []) => step(name, fn, needs, true);
async function until(page, what, fn, arg, timeout = 15000) {
  try {
    await page.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    throw new Error('timed out waiting for: ' + what);
  }
}
const sheets = (p) => p.evaluate(() => window.A.V.sheets.length);
async function closeSheets(p) {
  for (let i = 0; i < 4 && (await sheets(p)); i++) await p.keyboard.press('Escape').then(() => T(250));
}
async function closeBook(p) {
  await closeSheets(p);
  await p.evaluate(() => window.A.R.isOpen() && window.A.R.close());
  await until(p, 'book closed', () => !window.A.R.isOpen());
}
const opened = (p, what) => until(p, 'book open (' + what + ')', () => window.A.R.isOpen() && !!document.querySelector(`.pg[data-p="${window.A.R.current().page}"] canvas`), null, 30000);
async function home(p) {
  await closeSheets(p);
  await p.evaluate(() => window.A.V.go('home'));
  await p.waitForSelector('.hero .btn.cta[data-act="read"]', { timeout: 15000 });
  await T(250);
}
const heroBtn = (p) => p.evaluate(() => {
  const b = document.querySelector('.hero .btn.cta[data-act="read"]');
  const w = document.querySelector('.hero .hi-w');
  const d = document.querySelector('.hero .hero-done');
  return b && { t: b.textContent.trim(), p: +b.dataset.p, w: w ? w.textContent.trim() : '', done: d ? d.dataset.w : '' };
});
async function tapHero(p) {
  const sel = '.hero .btn.cta[data-act="read"]';
  await closeSheets(p);
  await p.bringToFront();
  try {
    await p.click(sel, { timeout: 8000 });
  } catch (e) {
    await p.$eval(sel, (el) => el.click());
  }
}
// Arabic digits back to a number: «كمّل من ص ٧٣» → 73
const arNum = (s) => {
  const m = String(s || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).match(/ص\s*(\d+)/);
  return m ? +m[1] : null;
};
const lbl = (t) => {
  const s = String(t || '');
  if (/كمّل/.test(s)) return 'كمّل ' + (arNum(s) || '');
  if (/يلا نقرأ/.test(s)) return 'يلا نقرأ';
  if (/ابدأ القراية/.test(s)) return 'ابدأ القراية';
  if (/اقرأ الورد/.test(s)) return 'اقرأ الورد';
  if (/ابدأ من الورد/.test(s)) return s.replace(/.*(ابدأ من الورد\s*\S+).*/, '$1');
  return s.slice(0, 30);
};

async function onServer(env, b, me) {
  const pr = ((await env.fake.sql(`select data from public.docs where col = 'prog' and id = $1 and not deleted`, [b + '~' + me]))[0] || {}).data || {};
  const pv = ((await env.fake.sql(`select data from public.docs where col = $1 and id = 'priv' and not deleted`, ['data/users/' + me]))[0] || {}).data || {};
  return { last: pr.last, seen: pr.seen, done: Object.keys(pr.done || {}), from: pr.from, place: (pv.place || {})[b] || null };
}
/** Write `prog/<book>~<me>` whole and `priv.place[book]` on the server, then let the phone catch up. */
async function seed(env, p, prog, place) {
  const { b, me, cid } = ctx;
  const id = b + '~' + me;
  const data = JSON.stringify(Object.assign({ b, u: me, joined: new Date(Date.now() - 86400e3).toISOString(), updatedAt: new Date().toISOString() }, prog));
  const up = await env.fake.sql(`update public.docs set data = $3::jsonb, deleted = false, updated_at = now() where circle_id = $1 and col = 'prog' and id = $2 returning id`, [cid, id, data]);
  if (!up.length) await env.fake.sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'prog', $2, $3::jsonb)`, [cid, id, data]);
  const col = 'data/users/' + me;
  const pv = await env.fake.sql(`select data from public.docs where circle_id = $1 and col = $2 and id = 'priv'`, [cid, col]);
  const priv = Object.assign({}, (pv[0] && pv[0].data) || {});
  priv.place = Object.assign({}, priv.place || {});
  if (place) priv.place[b] = place;
  else delete priv.place[b];
  if (pv.length) await env.fake.sql(`update public.docs set data = $3::jsonb, deleted = false, updated_at = now() where circle_id = $1 and col = $2 and id = 'priv'`, [cid, col, JSON.stringify(priv)]);
  else await env.fake.sql(`insert into public.docs (circle_id, col, id, data) values ($1, $2, 'priv', $3::jsonb)`, [cid, col, JSON.stringify(priv)]);
  await p.evaluate((b) => {
    const { U } = window.A;
    U.store.del('last:' + b);
    U.store.del('autoLive:' + b);
  }, b);
  await p.evaluate(() => window.A.P.resync());
  await until(p, 'the phone has the seeded state', ([b, last, pp, at]) => {
    const { D, S } = window.A;
    const pr = D.prog(b) || {};
    const pl = (S.priv.place || {})[b] || null;
    return D.fresh() && (pr.last || 0) === last && (pp ? !!pl && pl.p === pp && pl.at === at : !pl);
  }, [b, prog.last || 0, place ? place.p : 0, place ? place.at : ''], 15000);
  await p.evaluate(() => window.A.D.bump && window.A.D.bump());
  await T(300);
}

// ---------- the scene ----------
const PAGE_AT = 20; // my place in portion 3 (pp. 17–24)
const C10 = 73; // portion 10's first page
const iso = (minAgo) => new Date(Date.now() - minAgo * 60e3).toISOString();
const hand = (pg, at = iso(30)) => ({ p: pg, y: 0.31, at, manual: true }); // «وقفت هنا» by hand on page pg
const auto = (pg, at = iso(30)) => ({ p: pg, y: 0.42, at, manual: false }); // a place saved by itself
function stateOf(c) {
  const t = iso(30);
  const prog = { in: iso(240), seen: [[17, PAGE_AT]], done: {}, doneR: {}, doneP: [], last: c.last };
  if (c.from === 'join' || c.from === 'catch') prog.from = { k: c.from, w: 'w10', n: 10, at: iso(240) };
  else if (c.from === 'slow') prog.from = { k: 'slow', at: iso(240) };
  if (c.marks !== 'none') {
    prog.done = { w1: iso(120), w2: iso(100) };
    prog.doneR = { w1: [1, 8], w2: [9, 16] };
    prog.doneP = [[1, 16]];
  }
  if (c.marks === 'auto') {
    prog.seen = [[1, PAGE_AT]];
    prog.doneA = { w1: prog.done.w1, w2: prog.done.w2 };
  }
  const place = c.place === 'hand' ? { p: PAGE_AT, y: 0.31, at: t, manual: true } : { p: PAGE_AT, y: 0.4213, at: t, manual: false };
  return { prog, place };
}

/** Every way in, read on the phone as it is now (no tap that writes). */
async function waysIn(p, o = {}) {
  const b = ctx.b;
  const out = {};
  await home(p);
  const hb = await heroBtn(p);
  out.today = { p: hb.p, l: lbl(hb.t), w: hb.w, done: hb.done };
  const g = await p.evaluate((b) => {
    const { G, S, D, Q, Widget } = window.A;
    const book = S.books.get(b);
    const cur = G.myCurrent(book);
    const pl = G.place(b);
    const wd = Widget && Widget.data ? Widget.data() : null;
    const qs = (Q && Q.list ? Q.list() : []).filter((x) => x.act && x.act.read === b).map((x) => ({ id: x.id, p: x.act.p }));
    const st = G.startOf(book);
    return {
      cur: cur ? cur.n : null,
      place: { p: pl.p, by: pl.by },
      last: (D.prog(b) || {}).last,
      openAt: G.openAt(book, cur),
      widget: wd && { p: wd.page, cta: wd.cta, line: wd.line },
      quest: qs,
      start: { k: st.k, i: st.i, pre: st.pre },
      late: G.behind(book).late.map((w) => w.n),
    };
  }, b);
  Object.assign(out, { cur: g.cur, place: g.place, last: g.last, start: g.start });
  out.widget = g.widget ? { p: g.widget.p, l: g.widget.cta, line: g.widget.line } : null;
  out.quest = g.quest.length ? { p: g.quest[0].p, l: g.quest.map((x) => x.id).join('+') } : null;
  // the book page's button
  await p.evaluate((b) => window.A.V.go('book-' + b), b);
  await p.waitForSelector('.bp-read-t', { timeout: 10000 });
  await T(200);
  out.book = await p.evaluate(() => {
    const t = document.querySelector('.bp-read-t');
    const btn = t.closest('button');
    return { p: btn.dataset.p ? +btn.dataset.p : null, t: t.textContent.trim() };
  });
  out.book.l = lbl(out.book.t);
  delete out.book.t;
  // the sheets: portion 3 and my current portion
  const sheet = async (w) => {
    await p.evaluate(([b, w]) => window.A.V.actions.wird({ dataset: { b, w } }), [b, w]);
    await p.waitForSelector('.sheet-wrap .ws-read', { timeout: 6000 });
    const r = await p.evaluate(() => { const x = document.querySelector('.sheet-wrap .ws-read'); return { p: +x.dataset.p, t: x.textContent.trim() }; });
    await closeSheets(p);
    return { p: r.p, l: lbl(r.t) };
  };
  if (o.sheet3 !== false) out.sheet3 = await sheet('w3');
  if (g.cur && g.cur !== 3) out.sheetCur = await sheet('w' + g.cur);
  // «خطة اللحاق», when I'm behind
  if (g.late.length) {
    await p.evaluate((b) => window.A.V.actions['catch-up']({ dataset: { b } }), b);
    await p.waitForSelector('.sheet-wrap .cu-btns [data-act="read"]', { timeout: 6000 });
    const r = await p.evaluate(() => { const x = document.querySelector('.sheet-wrap .cu-btns [data-act="read"]'); return { p: +x.dataset.p, t: x.textContent.trim() }; });
    await closeSheets(p);
    out.catchUp = { p: r.p, l: lbl(r.t) };
  } else out.catchUp = null;
  await p.evaluate(() => window.A.V.go('home'));
  return out;
}
/** The reader: opened from Today's button, closed after a moment; then opened again with no page; then Today again. */
async function readerWays(p) {
  const b = ctx.b;
  await home(p);
  await tapHero(p);
  await opened(p, 'Today');
  const first = await p.evaluate(() => ({ p: window.A.R.current().page, browsing: window.A.R._state().browsing }));
  await T(1200);
  await closeBook(p);
  await T(600);
  await p.evaluate((b) => window.A.R.open(b), b);
  await opened(p, 'again, no page');
  const again = await p.evaluate(() => window.A.R.current().page);
  await T(800);
  await closeBook(p);
  await T(800);
  await home(p);
  const hb = await heroBtn(p);
  return { first: first.p, browsing: first.browsing, again, todayAfter: { p: hb.p, l: lbl(hb.t) } };
}

const ROWS = [];
const fmt = (x) => (x ? `${x.p ?? '—'} ${x.l || ''}`.trim() : '—');
const arD = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
/* Round 59's review rows: one state, every way in, all at page `want.p` with «كمّل», Today's card on portion
   `want.card` (its «خلّصته» too, and the widget's line); `want.catchUp`: «خطة اللحاق» must show. */
async function wayRow(env, p, name, prog, place, want) {
  let row = null;
  await step('Seed + read every way in: ' + name, async () => {
    await seed(env, p, prog, place);
    const w = await waysIn(p, { sheet3: want.sheet3 !== false });
    row = Object.assign({ c: { name } }, w);
    ROWS.push(row);
    return `cur ${w.cur}, place ${w.place.p}/${w.place.by}, Today ${fmt(w.today)} «${w.today.w}», book ${fmt(w.book)}, widget ${fmt(w.widget)}, quest ${fmt(w.quest)}${w.sheetCur ? ', sheet' + w.cur + ' ' + fmt(w.sheetCur) : ''}${w.catchUp ? ', catch-up ' + fmt(w.catchUp) : ''}, late ${JSON.stringify(w.start)}`;
  }, ['b']);
  if (!row) return;
  await step(`«كمّل» at p. ${want.p}, card portion ${want.card}: ${name}`, async () => {
    const bad = [];
    for (const k of ['today', 'book', 'widget']) if (!(row[k] && row[k].p === want.p && /كمّل/.test(row[k].l))) bad.push(`${k} ${fmt(row[k])}`);
    if (row.quest && row.quest.p !== want.p) bad.push('quest ' + fmt(row.quest));
    if (row.sheetCur && !(row.sheetCur.p === want.p && /كمّل/.test(row.sheetCur.l))) bad.push('sheet' + row.cur + ' ' + fmt(row.sheetCur));
    if (want.catchUp && !row.catchUp) bad.push('no «خطة اللحاق» (late ' + JSON.stringify(row.start) + ')');
    if (row.catchUp && !(row.catchUp.p === want.p && /كمّل/.test(row.catchUp.l))) bad.push('catch-up ' + fmt(row.catchUp));
    const cardT = 'الورد ' + arD(want.card);
    if (!(row.today.w || '').includes(cardT) || row.today.done !== 'w' + want.card) bad.push(`card «${row.today.w}» «خلّصته» ${row.today.done}`);
    if (row.widget && !(row.widget.line || '').includes(cardT)) bad.push(`widget line «${row.widget.line}»`);
    assert(!bad.length, `${bad.join(', ')} [G.place ${row.place.p}/${row.place.by}, last ${row.last}]`);
    return `all at p. ${want.p}; card «${row.today.w}»${row.catchUp ? '; «خطة اللحاق» ' + fmt(row.catchUp) : ''}`;
  }, ['b']);
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let p;
  try {
    await step('A circle, a 120-page book, 15 portions of 8 pages; portion 10 (pp. 73–80) due today', async () => {
      const u = await H.newUser(browser, env, 'late@test.local', { viewport: { width: 412, height: 915 } });
      p = u.page;
      ctx.context = u.context;
      await p.fill('#cn-name', 'حلقة اللص');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'مالك');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await p.evaluate(() => window.A.V.go('books'));
      await T(600);
      await p.locator('[data-act="add-book"]:visible').first().click();
      await p.setInputFiles('#ab-file', path.join(H.FIXTURES, 'outline-120.pdf'));
      await p.waitForSelector('#ab-form', { timeout: 30000 });
      await p.click('#ab-form .bk-lang .sp:has(input[value="ar"])');
      await p.click('#ab-form button.btn.big');
      await p.waitForSelector('#pl-form', { timeout: 30000 });
      await p.click('#pl-form .row-btns.end > .btn:last-child');
      await until(p, 'book with a plan', () => [...window.A.S.books.values()].some((b) => (b.wirds || []).length), null, 20000);
      await closeSheets(p);
      ctx.b = await p.evaluate(async () => {
        const { S, D, U, V } = window.A;
        const b = [...S.books.values()][0];
        const t = U.today();
        // portion k = pp. 8k-7 … 8k, one a day; portion 10 is today's (the circle is there)
        const wirds = Array.from({ length: 15 }, (_, i) => ({ id: 'w' + (i + 1), n: i + 1, from: i * 8 + 1, to: (i + 1) * 8, start: U.addDays(t, i - 9), due: U.addDays(t, i - 9) }));
        await D.set(`books/${b.id}`, Object.assign({}, V.clean(b), { wirds }));
        return b.id;
      });
      await until(p, 'new plan', (id) => window.A.S.books.get(id).wirds.length === 15, ctx.b);
      ctx.me = await p.evaluate(() => window.A.S.me);
      ctx.cid = await p.evaluate(() => window.A.P.circle().id);
      const grp = await p.evaluate((id) => { const { G, S } = window.A; const g = G.groupCurrent(S.books.get(id)); return g && g.n; }, ctx.b);
      assert(grp === 10, 'the circle is on portion ' + grp);
      return 'book ' + ctx.b;
    });

    // ---------- Part 1: the matrix (OPEN_LATE_PART=walks skips it) ----------
    if (process.env.OPEN_LATE_PART !== 'walks') {
    const FROMS = ['join', 'catch', 'slow', 'none'];
    const PLACES = ['hand', 'auto'];
    const MARKS = ['none', 'hand', 'auto'];
    const LASTS = [PAGE_AT, C10 + 1];
    const BOOK_WAYS = ['today', 'book', 'widget'];
    for (const last of LASTS)
      for (const from of FROMS)
        for (const place of PLACES)
          for (const marks of MARKS) {
            const c = { from, place, marks, last };
            const name = `from ${from}, place ${place}, 1–2 ${marks}, last ${last}`;
            // the reader for one marks variant each (it writes the place on closing)
            const withReader = marks === 'hand';
            let row = null;
            await step('Seed + read every way in: ' + name, async () => {
              const s = stateOf(c);
              await seed(env, p, s.prog, s.place);
              const w = await waysIn(p);
              if (withReader) w.reader = await readerWays(p);
              row = Object.assign({ c }, w);
              ROWS.push(row);
              return `cur ${w.cur}, place ${w.place.p}/${w.place.by}, Today ${fmt(w.today)}, book ${fmt(w.book)}, widget ${fmt(w.widget)}, quest ${fmt(w.quest)}, sheet3 ${fmt(w.sheet3)}${w.sheetCur ? ', sheet' + w.cur + ' ' + fmt(w.sheetCur) : ''}${w.catchUp ? ', catch-up ' + fmt(w.catchUp) : ''}${w.reader ? `, reader ${w.reader.first}→again ${w.reader.again}, Today after ${fmt(w.reader.todayAfter)}` : ''}`;
            }, ['b']);
            if (!row) continue;
            // the rule (CLAUDE.md, Round 39, «A mark means I read what comes before it»): Today, the book page and the
            // widget go on from where I am, «كمّل من ص ٢٠»
            const ok = BOOK_WAYS.every((k) => row[k] && row[k].p === PAGE_AT && /كمّل|كمل/.test(row[k].l)) && row.sheet3.p === PAGE_AT && (!row.reader || (row.reader.first === PAGE_AT && row.reader.again === PAGE_AT));
            const check = async () => {
              const bad = BOOK_WAYS.filter((k) => !(row[k] && row[k].p === PAGE_AT && /كمّل/.test(row[k].l))).map((k) => `${k} ${fmt(row[k])}`);
              if (row.sheet3.p !== PAGE_AT) bad.push('sheet3 ' + fmt(row.sheet3));
              // round 59: the reading quest, my current portion's sheet and «خطة اللحاق» name a portion ahead of my
              // place (the circle's, for a start with the circle): they open my place too, «كمّل من ص ٢٠»
              if (row.quest && row.quest.p !== PAGE_AT) bad.push('quest ' + fmt(row.quest));
              if (row.sheetCur && !(row.sheetCur.p === PAGE_AT && /كمّل/.test(row.sheetCur.l))) bad.push('sheet' + row.cur + ' ' + fmt(row.sheetCur));
              if (row.catchUp && !(row.catchUp.p === PAGE_AT && /كمّل/.test(row.catchUp.l))) bad.push('catch-up ' + fmt(row.catchUp));
              if (row.reader && row.reader.first !== PAGE_AT) bad.push('reader from Today ' + row.reader.first);
              if (row.reader && row.reader.again !== PAGE_AT) bad.push('reader again ' + row.reader.again);
              // round 59 (owner, 2026-12-10): Today's card names the portion holding my place (portion 3) when I
              // started with the circle and read before its portion; its «خلّصته» marks that portion, and the
              // widget's line names the same one. Otherwise my current portion, as before
              const cardN = from === 'join' || from === 'catch' ? 3 : row.cur;
              const cardT = 'الورد ' + '٠١٢٣٤٥٦٧٨٩'[cardN];
              if (!(row.today.w || '').includes(cardT) || row.today.done !== 'w' + cardN) bad.push(`card «${row.today.w}» «خلّصته» ${row.today.done} (want portion ${cardN})`);
              if (row.widget && !(row.widget.line || '').includes(cardT)) bad.push(`widget line «${row.widget.line}»`);
              assert(!bad.length, `opens away from my place (p. ${PAGE_AT}): ${bad.join(', ')} [G.place ${row.place.p}/${row.place.by}, last ${row.last}]`);
              return `all at p. ${PAGE_AT}; card «${row.today.w}»`;
            };
            // `prog.last` more than 2 pages past the place (a page of portion 10 opened since) no longer wins over it
            // (G.place: a place by hand never gives way to `last`; one saved by itself only to pages read past it)
            await step(`«كمّل» at my place: ${name}`, check);
            row.ok = ok;
          }

    // ---------- Part 1b: the copy shown before the first refresh ----------
    await step('Stale copy: the cached copy (last 74, auto place 20) shown before the first refresh; the server has a place by hand at 20 and last 20', async () => {
      const old = stateOf({ from: 'join', place: 'auto', marks: 'hand', last: C10 + 1 });
      await seed(env, p, old.prog, old.place);
      await home(p);
      // the cache now holds last 74; the server moves on
      const now = stateOf({ from: 'join', place: 'hand', marks: 'hand', last: PAGE_AT });
      const at = now.place.at;
      ctx.staleNow = now;
      let hold = null;
      const gate = new Promise((r) => (hold = r));
      await p.route('**/rest/v1/**', async (route) => {
        await gate;
        route.continue().catch(() => {});
      });
      const cid = ctx.cid, me = ctx.me, b = ctx.b;
      await env.fake.sql(`update public.docs set data = $3::jsonb, updated_at = now() where circle_id = $1 and col = 'prog' and id = $2`, [cid, b + '~' + me, JSON.stringify(Object.assign({ b, u: me }, now.prog))]);
      const pv = (await env.fake.sql(`select data from public.docs where circle_id = $1 and col = $2 and id = 'priv'`, [cid, 'data/users/' + me]))[0].data;
      pv.place = Object.assign({}, pv.place, { [b]: now.place });
      await env.fake.sql(`update public.docs set data = $3::jsonb, updated_at = now() where circle_id = $1 and col = $2 and id = 'priv'`, [cid, 'data/users/' + me, JSON.stringify(pv)]);
      await p.reload({ waitUntil: 'load' });
      await p.waitForSelector('.hero .btn.cta[data-act="read"]', { timeout: 30000 });
      await T(600);
      const before = await heroBtn(p);
      const fresh0 = await p.evaluate(() => window.A.D.fresh());
      hold();
      await p.unroute('**/rest/v1/**');
      await until(p, 'fresh', () => window.A.D.fresh(), null, 20000);
      await until(p, 'the place by hand', ([b, at]) => ((window.A.S.priv.place || {})[b] || {}).at === at, [b, at]);
      await home(p);
      const after = await heroBtn(p);
      ROWS.push({ c: { from: 'join', place: 'stale copy', marks: 'hand', last: 'cache 74 → server 20' }, today: { p: before.p, l: lbl(before.t) }, todayFresh: { p: after.p, l: lbl(after.t) }, fresh0 });
      ctx.stale = { before, after, fresh0 };
      assert(!fresh0, 'the first refresh was not held back');
      return `before the refresh: ${fmt({ p: before.p, l: lbl(before.t) })}; after: ${fmt({ p: after.p, l: lbl(after.t) })}`;
    }, ['b']);
    await step('Stale copy: Today before the first refresh already says where I am (p. 20)', async () => {
      const s = ctx.stale;
      assert(s.before.p === PAGE_AT, `before the refresh Today says «${s.before.t}» (p. ${s.before.p}), the cached last 74 wins over the cached place 20`);
    }, ['stale']);
    await step('Stale copy: after the refresh Today says «كمّل من ص ٢٠»', async () => {
      const s = ctx.stale;
      assert(s.after.p === PAGE_AT && /كمّل/.test(s.after.t), JSON.stringify(s.after));
    }, ['stale']);

    // ---------- Part 1c (round 59 review, Neon + Fable): the states the matrix left out ----------
    const join10 = { k: 'join', w: 'w10', n: 10, at: iso(240) };
    // a portion late for me: joined the book a week ago, «كمّل مع الحلقة» from portion 5 (due 5 days ago), so 5–9 are
    // late and «خطة اللحاق» shows; my place 20 is before portion 5: it opens my place, «كمّل من ص ٢٠»
    await wayRow(env, p, 'catch at 5 (portions 5–9 late), place by hand 20', { in: iso(7 * 1440 + 60), from: { k: 'catch', w: 'w5', n: 5, at: iso(1) }, seen: [[17, PAGE_AT]], done: {}, last: PAGE_AT }, hand(PAGE_AT), { p: PAGE_AT, card: 3, catchUp: true });
    // pages of portion 10 read before «وقفت هنا» was put back at 20 by hand (Fable M2, B1): `last` 75. The place by
    // hand stays: `last` moved before it (`lastAt`), whatever else rewrote the doc since (`updatedAt` now)
    const read10 = { in: iso(240), from: join10, seen: [[17, PAGE_AT], [C10, C10 + 1]], done: {}, last: C10 + 2, lastAt: iso(60) };
    await wayRow(env, p, 'join, 73–74 read before a place by hand at 20 (lastAt older than the place)', read10, hand(PAGE_AT), { p: PAGE_AT, card: 3 });
    // the same with no `lastAt` at all (a progress doc from before round 59): the place by hand stays
    await wayRow(env, p, 'join, 73–74 read, place by hand 20, no lastAt (an older doc)', Object.assign({}, read10, { lastAt: undefined }), hand(PAGE_AT), { p: PAGE_AT, card: 3 });
    // a place saved by itself gives way to pages read past it: `last` 75, no further than the page after them
    await wayRow(env, p, 'join, 73–74 read, place saved by itself at 20', read10, auto(PAGE_AT), { p: C10 + 2, card: 10 });
    // `last` moved on after the place by hand (reading on another phone after it): it gives way too
    await wayRow(env, p, 'join, 73–74 read after a place by hand at 20 (lastAt newer than the place)', Object.assign({}, read10, { lastAt: iso(5) }), hand(PAGE_AT), { p: C10 + 2, card: 10 });
    // my place 1 or 2 pages before portion 10 (the old «more than 2 pages before» rule's blind spot): every portion
    // button opens my place too
    for (const pg of [C10 - 2, C10 - 1]) await wayRow(env, p, `join, place by hand at ${pg} (portion 9)`, { in: iso(240), from: join10, seen: [[66, pg]], done: {}, last: pg }, hand(pg), { p: pg, card: 9 });
    // portion 3 already marked done and my place inside it (moved back to read again, or V.autoDone left it at 23):
    // the card names the next portion not done (4), never a dead «خلّصته» on portion 3
    const done3 = { in: iso(240), from: join10, seen: [[17, 24]], done: { w3: iso(60) }, doneR: { w3: [17, 24] }, doneP: [[17, 24]], last: 23 };
    await wayRow(env, p, 'join, portion 3 done, place by hand 23', done3, hand(23), { p: 23, card: 4, sheet3: false });
    await wayRow(env, p, 'join, portion 3 done, place saved by itself 23', done3, auto(23), { p: 23, card: 4, sheet3: false });
    }

    // ---------- Part 2: the walks, autoDone on (as in the app) ----------
    await p.close();
    await ctx.context.close();
    const u2 = await H.newUser(browser, env, 'late@test.local', { viewport: { width: 412, height: 915 }, autoDone: true });
    p = u2.page;
    ctx.context = u2.context;
    await p.waitForSelector('.shell #screen', { timeout: 20000 });
    await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
    await until(p, 'fresh', () => window.A.D.fresh(), null, 20000);

    // W1: joined with the circle at 10; Today's «يلا نقرأ» opens 73; half a minute there (nothing turned); back to
    // portion 3 from its sheet; «كمّل من هنا» (a look around until then); read 17 → 20; close (place saved by itself)
    await step('Walk 1 setup: joined today «ابدأ مع الحلقة» (from join at 10), nothing read, no place → Today «يلا نقرأ» at 73', async () => {
      await seed(env, p, { in: iso(10), from: { k: 'join', w: 'w10', n: 10, at: iso(10) }, seen: [], done: {}, last: 1 }, null);
      await home(p);
      const hb = await heroBtn(p);
      assert(/يلا نقرأ/.test(hb.t) && hb.p === C10, 'Today: ' + JSON.stringify(hb));
      ctx.w1 = 1;
      return 'Today: ' + hb.t + ' (' + hb.w + ')';
    }, ['b']);
    await step('Walk 1: Today\'s button → p. 73, 32 s there without turning a page → close: `last` and the place stay (nothing read)', async () => {
      await tapHero(p);
      await opened(p, 'Today');
      const s = await p.evaluate(() => ({ page: window.A.R.current().page, st: window.A.R._state() }));
      assert(s.page === C10 && !s.st.browsing && s.st.front === C10, 'opened: ' + JSON.stringify({ page: s.page, b: s.st.browsing, f: s.st.front }));
      await T(32000);
      await closeBook(p);
      await T(1500);
      const sv = await onServer(env, ctx.b, ctx.me);
      ctx.w1last = sv.last;
      // round 59: half a minute on a page with none counted is not reading: `last` and the place stay
      assert((sv.last || 0) < C10 && !sv.place, 'sitting on p. 73 moved my place: ' + JSON.stringify(sv));
      return 'server ' + JSON.stringify(sv);
    }, ['w1']);
    // the 32 s on p. 73 saved `last` 73 and a place saved by itself at 73 with nothing read there; portion 3's sheet
    // then says «كمّل من ص ٧٣» (G.openFor 'portion': my place is past the portion's end, round 44's «read elsewhere»)
    await step('Walk 1: portion 3\'s sheet opens portion 3 (p. 17, «اقرأ الورد»), not p. 73 where nothing was read', async () => {
      await home(p);
      await p.evaluate((b) => window.A.V.actions.wird({ dataset: { b, w: 'w3' } }), ctx.b);
      await p.waitForSelector('.sheet-wrap .ws-read', { timeout: 6000 });
      const sh = await p.evaluate(() => { const x = document.querySelector('.sheet-wrap .ws-read'); return { p: +x.dataset.p, t: x.textContent.trim() }; });
      await closeSheets(p);
      ctx.w1sheet = sh;
      assert(sh.p === 17, `portion 3's sheet: «${sh.t}» (p. ${sh.p})`);
      return sh.t;
    }, ['w1last']);
    await step('Walk 1: the reader at 73 → p. 17 (a look around) → «كمّل من هنا» → read 17–20 → close', async () => {
      await home(p);
      await tapHero(p);
      await opened(p, 'Today');
      await p.evaluate(() => window.A.R.goTo(17));
      await until(p, 'at 17', () => window.A.R.current().page === 17);
      await T(600);
      const s0 = await p.evaluate(() => ({ page: window.A.R.current().page, b: window.A.R._state().browsing, f: window.A.R._state().front }));
      const sh = ctx.w1sheet || {};
      if (s0.b) {
        await p.click('#rd-browse [data-act="browse-here"]');
        await until(p, 'reading from here', () => !window.A.R._state().browsing);
      }
      for (let pg = s0.page; pg < PAGE_AT; pg++) {
        await until(p, '5 s on p. ' + pg, (pg) => (window.A.R._state().dwell[pg] || 0) >= 5, pg, 20000);
        await p.evaluate((n) => window.A.R.goTo(n), pg + 1);
        await until(p, 'at ' + (pg + 1), (n) => window.A.R.current().page === n, pg + 1);
      }
      await T(2500);
      await closeBook(p);
      await T(1500);
      const sv = await onServer(env, ctx.b, ctx.me);
      ctx.w1read = sv;
      return `sheet «${sh.t}» p. ${sh.p}; opened ${JSON.stringify(s0)}; server last ${sv.last}, seen ${JSON.stringify(sv.seen)}, place ${JSON.stringify(sv.place)}`;
    }, ['w1last']);
    await step('Walk 1: Today\'s button and the book page say «كمّل من ص ٢٠»', async () => {
      await home(p);
      const hb = await heroBtn(p);
      const g = await p.evaluate((b) => ({ place: window.A.G.place(b), last: (window.A.D.prog(b) || {}).last }), ctx.b);
      assert(hb.p === PAGE_AT && /كمّل/.test(hb.t), `Today «${hb.t}» p. ${hb.p}; G.place ${JSON.stringify(g)}`);
      return hb.t;
    }, ['w1read']);

    // W2: my place by hand at 20; the reading quest (it names the circle's portion for a start with the circle) opens
    // 73 as reading; 32 s there; close
    await step('Walk 2 setup: from join at 10, read 17–20, «وقفت هنا» by hand at 20, last 20 → Today «كمّل من ص ٢٠»', async () => {
      const s = stateOf({ from: 'join', place: 'hand', marks: 'hand', last: PAGE_AT });
      await seed(env, p, s.prog, s.place);
      await home(p);
      const hb = await heroBtn(p);
      assert(hb.p === PAGE_AT && /كمّل/.test(hb.t), 'Today: ' + JSON.stringify(hb));
      ctx.w2 = 1;
      return hb.t + ' (' + hb.w + ')';
    }, ['b']);
    await step('Walk 2: the reading quest\'s page and the hero\'s portion (portion 10) — where they open', async () => {
      const q = await p.evaluate((b) => (window.A.Q.list() || []).filter((x) => x.act && x.act.read === b).map((x) => ({ id: x.id, p: x.act.p, text: x.text })), ctx.b);
      ctx.w2q = q;
      // round 59: the reading quests name the circle's portion 10, but open my place (p. 20)
      assert(q.length && q.every((x) => x.p === PAGE_AT), 'quests open away from my place: ' + JSON.stringify(q));
      return JSON.stringify(q);
    }, ['w2']);
    await step('Walk 2: opening portion 10 the quest\'s old way (p. 73, a portion\'s button) is a look ahead; 32 s; close → what the server has', async () => {
      await p.evaluate((b) => window.A.R.open(b, { page: 73, wird: true }), ctx.b);
      await opened(p, 'quest');
      const s = await p.evaluate(() => ({ page: window.A.R.current().page, b: window.A.R._state().browsing, f: window.A.R._state().front }));
      // round 59: a page more than 2 past my place, in a book I started, is a look ahead (the bar offers «كمّل من هنا»)
      assert(s.page === C10 && s.b && s.f === PAGE_AT, 'opened as reading: ' + JSON.stringify(s));
      await T(32000);
      await closeBook(p);
      await T(1500);
      const sv = await onServer(env, ctx.b, ctx.me);
      ctx.w2sv = sv;
      return `opened ${JSON.stringify(s)}; server last ${sv.last}, place ${JSON.stringify(sv.place)}`;
    }, ['w2']);
    // nothing was read on p. 73 (32 s, no page turned), yet the reader's close wrote `last` 73 (flush: `secs`) and a
    // place saved by itself at 73 over «وقفت هنا» put by hand at 20 (savePlace keeps a hand place only when it is
    // further on)
    await step('Walk 2: after a visit to portion 10 with nothing read, «وقفت هنا» (hand, 20) stays and Today says «كمّل من ص ٢٠»', async () => {
      await home(p);
      const hb = await heroBtn(p);
      ctx.w2hb = hb;
      const sv = ctx.w2sv;
      assert(hb.p === PAGE_AT && sv.place && sv.place.p === PAGE_AT && sv.place.manual, `Today «${hb.t}»; server last ${sv.last}, place ${JSON.stringify(sv.place)}`);
      return hb.t;
    }, ['w2sv']);

    // W3: a second device (the same member, a second tab) left open on p. 73 since before; the first one puts its
    // place by hand at 20 and closes; the second reads on for half a minute and saves
    await step('Walk 3 setup: last 73, auto place 73 (as after Walk 1\'s first open)', async () => {
      const s = stateOf({ from: 'join', place: 'hand', marks: 'hand', last: C10 });
      s.place = { p: C10, y: 0.4, at: iso(20), manual: false };
      await seed(env, p, s.prog, s.place);
      ctx.w3 = 1;
    }, ['b']);
    await step('Walk 3: phone 2 open at 73; phone 1 goes to 20 by «وقفت هنا» (hand) and closes; phone 2 stays 32 s and closes', async () => {
      const p2 = (ctx.p2 = H.attachErrors(await p.context().newPage()));
      await p2.goto(env.siteUrl, { waitUntil: 'load' });
      await p2.waitForSelector('.shell #screen .home', { timeout: 20000 });
      await p2.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await until(p2, 'phone 2 fresh', () => window.A.D.fresh(), null, 20000);
      await p2.evaluate((b) => window.A.R.open(b), ctx.b);
      await opened(p2, 'phone 2');
      const s2 = await p2.evaluate(() => window.A.R.current().page);
      // phone 1: put the place by hand at 20 through the reader's own path (R.open at 20 + setPlace via «وقفت هنا»)
      await p.bringToFront();
      await p.evaluate((b) => window.A.R.open(b, { page: 20, read: true }), ctx.b);
      await opened(p, 'phone 1 at 20');
      // «وقفت هنا» by hand, through the reader's own setPlace (its test hook)
      await p.evaluate(() => window.A.R._setPlace(window.A.R.current().page, 0.3));
      await until(p, 'the place by hand', ([b, pg]) => { const pl = (window.A.S.priv.place || {})[b]; return !!pl && pl.manual && pl.p === pg; }, [ctx.b, PAGE_AT]);
      const pl = await p.evaluate((b) => (window.A.S.priv.place || {})[b] || null, ctx.b);
      await closeBook(p);
      await T(1500);
      const mid = await onServer(env, ctx.b, ctx.me);
      await p2.bringToFront();
      await T(32000);
      await p2.evaluate(() => window.A.R.close());
      await T(2000);
      const sv = await onServer(env, ctx.b, ctx.me);
      await p2.close();
      await p.bringToFront();
      ctx.w3sv = sv;
      return `phone 2 at ${s2}; phone 1 place ${JSON.stringify(pl)}; server after phone 1: last ${mid.last} place ${JSON.stringify(mid.place)}; after phone 2: last ${sv.last} place ${JSON.stringify(sv.place)}`;
    }, ['w3']);
    if (ctx.p2 && !ctx.p2.isClosed()) await ctx.p2.close();
    await step('Walk 3: phone 1\'s Today still says «كمّل من ص ٢٠» after phone 2 saved', async () => {
      await until(p, 'phone 1 heard phone 2', ([b, l]) => ((window.A.D.prog(b) || {}).last || 0) === l, [ctx.b, ctx.w3sv.last], 10000).catch(() => {});
      await home(p);
      const hb = await heroBtn(p);
      const g = await p.evaluate((b) => ({ place: window.A.G.place(b), saved: window.A.G.place(b, true), last: (window.A.D.prog(b) || {}).last }), ctx.b);
      assert(hb.p === PAGE_AT, `Today «${hb.t}» (p. ${hb.p}); G.place ${JSON.stringify(g)}`);
      return hb.t;
    }, ['w3sv']);

    // W4 (Neon H1): «وقفت هنا» by hand at 20, then offline: reading 21–24 waits in the outbox. Where I go on is 24
    // already offline (the outbox's pages after the place count), and still once it is sent
    await step('Walk 4: offline, «وقفت هنا» by hand at 20 then pages 21–24 read → Today «كمّل من ص ٢٤» offline and after sending', async () => {
      const s = stateOf({ from: 'join', place: 'hand', marks: 'hand', last: PAGE_AT });
      s.prog.updatedAt = iso(60); // the progress doc last written before the place (nothing else hides the outbox)
      await seed(env, p, s.prog, s.place);
      await p.evaluate((b) => window.A.R.open(b), ctx.b);
      await opened(p, 'at my place');
      assert((await p.evaluate(() => window.A.R.current().page)) === PAGE_AT, 'opened away from 20');
      // «وقفت هنا» by hand on another line of p. 20 (the seed's line, 0.31, would take it off), saved online
      await p.evaluate(() => window.A.R._setPlace(window.A.R.current().page, 0.6));
      await until(p, 'the new place saved', (b) => { const pl = (window.A.S.priv.place || {})[b]; return !!pl && pl.manual && Math.abs(pl.y - 0.6) < 0.01; }, ctx.b);
      await T(800);
      await closeSheets(p);
      await ctx.context.setOffline(true);
      try {
        for (let pg = PAGE_AT + 1; pg <= PAGE_AT + 4; pg++) {
          await p.evaluate((n) => window.A.R.goTo(n), pg);
          await until(p, 'at ' + pg, (n) => window.A.R.current().page === n, pg);
          await p.evaluate((n) => window.A.R._markSeen(n), pg);
        }
        await T(400);
        await closeBook(p);
        await T(1500);
        const off = await p.evaluate((b) => ({ place: window.A.G.place(b), box: window.A.D.outboxTo(b), saved: window.A.G.place(b, true) }), ctx.b);
        await home(p);
        const hb = await heroBtn(p);
        ctx.w4off = { hb, off };
        assert(off.box >= PAGE_AT + 4, 'the pages did not wait in the outbox: ' + JSON.stringify(off));
        assert(off.saved && off.saved.by === 'hand' && off.saved.p === PAGE_AT && Math.abs(off.saved.y - 0.6) < 0.01, 'the place by hand is gone: ' + JSON.stringify(off.saved));
        assert(hb.p === PAGE_AT + 4 && /كمّل/.test(hb.t), `offline: Today «${hb.t}» (p. ${hb.p}); ${JSON.stringify(off)}`);
      } finally {
        await ctx.context.setOffline(false);
      }
      await p.evaluate(() => window.dispatchEvent(new Event('online')));
      await p.evaluate(() => window.A.D.flushOutbox());
      await until(p, 'outbox sent', () => window.A.D.outboxCount() === 0, null, 20000);
      await until(p, 'last 24 here', ([b, l]) => ((window.A.D.prog(b) || {}).last || 0) === l, [ctx.b, PAGE_AT + 4], 15000);
      await home(p);
      const hb = await heroBtn(p);
      const sv = await onServer(env, ctx.b, ctx.me);
      assert(hb.p === PAGE_AT + 4 && /كمّل/.test(hb.t), `after sending: Today «${hb.t}» (p. ${hb.p}); server last ${sv.last}, place ${JSON.stringify(sv.place)}`);
      return `offline Today «${ctx.w4off.hb.t}»; after sending «${hb.t}», server last ${sv.last}`;
    }, ['b']);

    // W5 (Neon H2 / M3, Fable M3): phone 2 left open on p. 73 counted that page; then phone 1 puts «وقفت هنا» by hand
    // at 20. Phone 2 closing (no page counted since) must not write `last` or its place back over it; once phone 2
    // counts a page after it, it may
    const phone2At73 = async () => {
      const s = stateOf({ from: 'join', place: 'hand', marks: 'hand', last: C10 });
      s.place = auto(C10, iso(20));
      await seed(env, p, s.prog, s.place);
      const p2 = (ctx.p2 = H.attachErrors(await p.context().newPage()));
      await p2.goto(env.siteUrl, { waitUntil: 'load' });
      await p2.waitForSelector('.shell #screen .home', { timeout: 20000 });
      await p2.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await until(p2, 'phone 2 fresh', () => window.A.D.fresh(), null, 20000);
      await p2.evaluate((b) => window.A.R.open(b), ctx.b);
      await opened(p2, 'phone 2');
      const at = await p2.evaluate(() => window.A.R.current().page);
      assert(at === C10, 'phone 2 opened at ' + at);
      await p2.evaluate((n) => window.A.R._markSeen(n), C10); // a page counted on phone 2, before the place by hand
      await T(1200);
      // phone 1: the book at 20 (a look back), «وقفت هنا» by hand there, close
      await p.bringToFront();
      await p.evaluate(([b, pg]) => window.A.R.open(b, { page: pg }), [ctx.b, PAGE_AT]);
      await opened(p, 'phone 1 at 20');
      await p.evaluate(() => window.A.R._setPlace(window.A.R.current().page, 0.3));
      await T(800);
      await closeBook(p);
      await until(p, 'phone 1 saved', ([b, pg]) => { const pl = (window.A.S.priv.place || {})[b]; return !!pl && pl.manual && pl.p === pg && (window.A.D.prog(b) || {}).last === pg; }, [ctx.b, PAGE_AT], 15000);
      const mid = await onServer(env, ctx.b, ctx.me);
      assert(mid.last === PAGE_AT && mid.place && mid.place.manual && mid.place.p === PAGE_AT, 'phone 1 on the server: ' + JSON.stringify(mid));
      // phone 2 hears it (live, else a refresh)
      await p2.bringToFront();
      const heard = ([b, pg]) => { const pl = (window.A.S.priv.place || {})[b]; return !!pl && pl.manual && pl.p === pg && (window.A.D.prog(b) || {}).last === pg; };
      await until(p2, 'phone 2 heard', heard, [ctx.b, PAGE_AT], 8000).catch(async () => {
        await p2.evaluate(() => window.A.P.resync());
        await until(p2, 'phone 2 heard (refresh)', heard, [ctx.b, PAGE_AT], 15000);
      });
      return p2;
    };
    await step('Walk 5: phone 2 counted p. 73, then phone 1 put «وقفت هنا» by hand at 20; phone 2 closes with nothing counted since → last 20 and the place by hand stay', async () => {
      const p2 = await phone2At73();
      await T(3000); // not long enough for the page to count by staying on it (that would be reading after the place)
      await p2.evaluate(() => window.A.R.close());
      await T(2500);
      const sv = await onServer(env, ctx.b, ctx.me);
      await p2.close();
      await p.bringToFront();
      await home(p);
      const hb = await heroBtn(p);
      assert(sv.last === PAGE_AT && sv.place && sv.place.manual && sv.place.p === PAGE_AT, 'phone 2 wrote over the place by hand: ' + JSON.stringify(sv));
      assert(hb.p === PAGE_AT && /كمّل/.test(hb.t), `phone 1's Today «${hb.t}» (p. ${hb.p})`);
      return `server last ${sv.last}, place ${JSON.stringify(sv.place)}; Today «${hb.t}»`;
    }, ['b']);
    if (ctx.p2 && !ctx.p2.isClosed()) await ctx.p2.close();
    await step('Walk 5: the same, but phone 2 counts p. 74 after the place by hand → `last` 74 goes on and Today follows the reading', async () => {
      const p2 = await phone2At73();
      await p2.evaluate((n) => window.A.R.goTo(n), C10 + 1);
      await until(p2, 'at 74', (n) => window.A.R.current().page === n, C10 + 1);
      await p2.evaluate((n) => window.A.R._markSeen(n), C10 + 1); // read after the place by hand
      await T(600);
      await p2.evaluate(() => window.A.R.close());
      await T(2500);
      const sv = await onServer(env, ctx.b, ctx.me);
      await p2.close();
      await p.bringToFront();
      await until(p, 'phone 1 heard phone 2', ([b, l]) => ((window.A.D.prog(b) || {}).last || 0) === l, [ctx.b, C10 + 1], 10000).catch(() => p.evaluate(() => window.A.P.resync()));
      await T(800);
      await home(p);
      const hb = await heroBtn(p);
      const g = await p.evaluate((b) => window.A.G.place(b), ctx.b);
      assert(sv.last === C10 + 1, 'server last ' + sv.last);
      assert(hb.p >= C10 && /كمّل/.test(hb.t), `phone 1's Today «${hb.t}» (p. ${hb.p}); G.place ${JSON.stringify(g)}`);
      return `server last ${sv.last}, place ${JSON.stringify(sv.place)}; Today «${hb.t}»`;
    }, ['b']);
    if (ctx.p2 && !ctx.p2.isClosed()) await ctx.p2.close();
    // backElsewhere() on its own: phone 2 has `last` 20 from phone 1 but not yet its place by hand (another doc,
    // another message): here its copy of the place is put back to the old one saved by itself at 73
    await step('Walk 5: phone 2 hears `last` 20 before phone 1\'s place by hand and closes → nothing goes back to 73', async () => {
      const p2 = await phone2At73();
      await p2.evaluate(([b, old]) => {
        const S = window.A.S;
        S.priv = Object.assign({}, S.priv, { place: Object.assign({}, S.priv.place, { [b]: old }) });
      }, [ctx.b, auto(C10, iso(20))]);
      const g = await p2.evaluate((b) => { const s = window.A.R._state(); return { pl: window.A.S.priv.place[b], last: window.A.D.prog(b).last, up: window.A.D.prog(b).updatedAt, readAt: s.readAt, lastKnown: s.lastKnown, back: s.back }; }, ctx.b);
      assert(!g.pl.manual && g.pl.p === C10 && g.last === PAGE_AT, 'phone 2 state: ' + JSON.stringify(g));
      assert(g.back, 'phone 2 does not see `last` moved back elsewhere: ' + JSON.stringify(g));
      await T(3000); // as above: staying ~20 s on p. 73 would count it (reading)
      await p2.evaluate(() => window.A.R.close());
      await T(2500);
      const sv = await onServer(env, ctx.b, ctx.me);
      await p2.close();
      await p.bringToFront();
      assert(sv.last === PAGE_AT && sv.place && sv.place.manual && sv.place.p === PAGE_AT, 'phone 2 wrote over: ' + JSON.stringify(sv));
      return `server last ${sv.last}, place ${JSON.stringify(sv.place)}`;
    }, ['b']);
    if (ctx.p2 && !ctx.p2.isClosed()) await ctx.p2.close();

    // W6 (round 59 review, Neon H1 = Fable M1): a place by hand at 20 holding against a `last` dragged to 75 (pages
    // 73–74 read, or portion 10 marked, before the update). Reading on from it brings `last` down to where I read:
    // Today follows the reading (21–24), never back to 75
    for (const kind of ['73–74 read', 'portion 10 marked']) {
      await step(`Walk 6: place by hand 20, last 75, ${kind} (no lastAt) → read 20–23 from Today → Today says where I read, not 75`, async () => {
        const prog = { in: iso(240), from: { k: 'join', w: 'w10', n: 10, at: iso(240) }, seen: [[17, PAGE_AT]], done: {}, doneR: {}, doneP: [], last: C10 + 2 };
        if (kind === '73–74 read') prog.seen.push([C10, C10 + 1]);
        else Object.assign(prog, { done: { w10: iso(60) }, doneR: { w10: [C10, C10 + 7] }, doneP: [[C10, C10 + 7]] });
        await seed(env, p, prog, hand(PAGE_AT));
        await home(p);
        const hb0 = await heroBtn(p);
        assert(hb0.p === PAGE_AT, 'before reading Today says ' + hb0.t);
        await tapHero(p);
        await opened(p, 'Today at 20');
        for (let pg = PAGE_AT; pg < PAGE_AT + 3; pg++) {
          await p.evaluate((n) => window.A.R._markSeen(n), pg);
          await p.evaluate((n) => window.A.R.goTo(n), pg + 1);
          await until(p, 'at ' + (pg + 1), (n) => window.A.R.current().page === n, pg + 1);
        }
        await p.evaluate((n) => window.A.R._markSeen(n), PAGE_AT + 3);
        await T(400);
        await closeBook(p);
        await T(1500);
        const sv = await onServer(env, ctx.b, ctx.me);
        await home(p);
        const hb = await heroBtn(p);
        const g = await p.evaluate((b) => window.A.G.place(b), ctx.b);
        assert(sv.last >= PAGE_AT + 3 && sv.last <= PAGE_AT + 4, 'server last ' + sv.last);
        assert(hb.p >= PAGE_AT + 3 && hb.p <= PAGE_AT + 4 && /كمّل/.test(hb.t), `Today «${hb.t}» (p. ${hb.p}); G.place ${JSON.stringify(g)}`);
        return `server last ${sv.last}, place ${JSON.stringify(sv.place)}; Today «${hb.t}»`;
      }, ['b']);
    }

    // Round 59 review 3: the same dragged state (place by hand 20, `last` 75, pp. 73–74 read, no lastAt), the cases
    // the first Walk 6 left out
    const dragged6 = async () => {
      const prog = { in: iso(240), from: { k: 'join', w: 'w10', n: 10, at: iso(240) }, seen: [[17, PAGE_AT], [C10, C10 + 1]], done: {}, doneR: {}, doneP: [], last: C10 + 2 };
      await seed(env, p, prog, hand(PAGE_AT));
      await home(p);
      const hb0 = await heroBtn(p);
      assert(hb0.p === PAGE_AT, 'before reading Today says ' + hb0.t);
      await tapHero(p);
      await opened(p, 'Today at 20');
    };
    const readPg = async (pg, flush) => {
      if (pg > PAGE_AT) {
        await p.evaluate((n) => window.A.R.goTo(n), pg);
        await until(p, 'at ' + pg, (n) => window.A.R.current().page === n, pg);
      }
      await p.evaluate((n) => window.A.R._markSeen(n), pg);
      if (flush) await p.evaluate(() => window.A.R.flush());
    };
    const todayNow = async () => {
      await home(p);
      return { hb: await heroBtn(p), g: await p.evaluate((b) => window.A.G.place(b), ctx.b) };
    };
    // Neon M1: p. 20 finished (already read, so nothing new to save), on to p. 21, closed within 30 s
    await step('Walk 6: dragged state, p. 20 (already read) finished, on to 21, closed within 30 s → `last` comes down; Today 20–21, not 75', async () => {
      await dragged6();
      await readPg(PAGE_AT, false);
      await p.evaluate((n) => window.A.R.goTo(n), PAGE_AT + 1);
      await until(p, 'at 21', (n) => window.A.R.current().page === n, PAGE_AT + 1);
      await T(500);
      await closeBook(p);
      await T(1500);
      const sv = await onServer(env, ctx.b, ctx.me);
      const { hb, g } = await todayNow();
      assert(sv.last <= PAGE_AT + 1, 'server last ' + sv.last + ', place ' + JSON.stringify(sv.place));
      assert(hb.p >= PAGE_AT && hb.p <= PAGE_AT + 1, `Today «${hb.t}» (p. ${hb.p}); G.place ${JSON.stringify(g)}`);
      return `server last ${sv.last}, place ${JSON.stringify(sv.place)}; Today «${hb.t}»`;
    }, ['b']);
    // Fable M1: reading 20–23 offline, with two saves failing on the way, then back online
    await step('Walk 6: dragged state, read 20–23 offline (saves fail twice), then online → `last` 23–24 on the server, Today 23–24', async () => {
      await dragged6();
      await ctx.context.setOffline(true);
      let off;
      try {
        await readPg(PAGE_AT, false);
        await readPg(PAGE_AT + 1, true);
        await readPg(PAGE_AT + 2, true);
        await readPg(PAGE_AT + 3, false);
        await T(400);
        await closeBook(p);
        await T(1200);
        off = await todayNow();
      } finally {
        await ctx.context.setOffline(false);
      }
      await p.evaluate(() => window.A.D.flushOutbox());
      await until(p, 'outbox sent', () => window.A.D.outboxCount() === 0 && !(window.A.U.store.get(window.A.D.outboxKey(), []) || []).length, null, 20000);
      await T(800);
      const sv = await onServer(env, ctx.b, ctx.me);
      const { hb, g } = await todayNow();
      assert(off.hb.p >= PAGE_AT + 3 && off.hb.p <= PAGE_AT + 4, `offline Today «${off.hb.t}»`);
      assert(sv.last >= PAGE_AT + 3 && sv.last <= PAGE_AT + 4, 'server last ' + sv.last + ', place ' + JSON.stringify(sv.place));
      assert(hb.p >= PAGE_AT + 3 && hb.p <= PAGE_AT + 4 && /كمّل/.test(hb.t), `Today «${hb.t}» (p. ${hb.p}); G.place ${JSON.stringify(g)}`);
      return `offline «${off.hb.t}»; server last ${sv.last}, place ${JSON.stringify(sv.place)}; Today «${hb.t}»`;
    }, ['b']);
    // the same, back online in the middle of the session (two saves failed, the next one lands)
    await step('Walk 6: dragged state, read 20–22 offline (saves fail twice), online again, read 23 and close → `last` 23–24, Today 23–24', async () => {
      await dragged6();
      await ctx.context.setOffline(true);
      try {
        await readPg(PAGE_AT, false);
        await readPg(PAGE_AT + 1, true);
        await readPg(PAGE_AT + 2, true);
      } finally {
        await ctx.context.setOffline(false);
      }
      await readPg(PAGE_AT + 3, true);
      await T(400);
      await closeBook(p);
      await p.evaluate(() => window.A.D.flushOutbox());
      await until(p, 'outbox sent', () => !(window.A.U.store.get(window.A.D.outboxKey(), []) || []).length, null, 20000);
      await T(800);
      const sv = await onServer(env, ctx.b, ctx.me);
      const { hb, g } = await todayNow();
      assert(sv.last >= PAGE_AT + 3 && sv.last <= PAGE_AT + 4, 'server last ' + sv.last + ', place ' + JSON.stringify(sv.place));
      assert(hb.p >= PAGE_AT + 3 && hb.p <= PAGE_AT + 4 && /كمّل/.test(hb.t), `Today «${hb.t}» (p. ${hb.p}); G.place ${JSON.stringify(g)}`);
      return `server last ${sv.last}, place ${JSON.stringify(sv.place)}; Today «${hb.t}»`;
    }, ['b']);
    // Fable L1: the book closed while the save that brings `last` down is still on its way (a slow network): the
    // place is saved where I read, not left at the place by hand
    await step('Walk 6: dragged state, read 20–22, the book closed while the save bringing `last` down is on its way → the place goes on with the reading', async () => {
      await dragged6();
      await readPg(PAGE_AT, false);
      await readPg(PAGE_AT + 1, false);
      await readPg(PAGE_AT + 2, false);
      let slow = 0;
      await p.route('**/rpc/prog_merge', async (route) => {
        slow++;
        await T(4000);
        route.continue().catch(() => {});
      });
      try {
        await p.evaluate(() => { window.A.R.flush(); }); // on its way, not waited for
        await T(400);
        await p.evaluate(() => window.A.R.close());
        await T(6000);
      } finally {
        await p.unroute('**/rpc/prog_merge');
      }
      await T(1000);
      const sv = await onServer(env, ctx.b, ctx.me);
      const { hb, g } = await todayNow();
      assert(slow >= 1, 'no save went through the slow route');
      assert(sv.place && sv.place.p >= PAGE_AT + 1 && !sv.place.manual, 'the place stayed: ' + JSON.stringify(sv.place) + ', last ' + sv.last);
      assert(hb.p >= PAGE_AT + 1 && hb.p <= PAGE_AT + 3, `Today «${hb.t}» (p. ${hb.p}); G.place ${JSON.stringify(g)}`);
      return `server last ${sv.last}, place ${JSON.stringify(sv.place)}; Today «${hb.t}»`;
    }, ['b']);

    // W7 (round 59 review, Neon M1): «وقفت هنا» by hand, then a skim a few pages on (2.5 s a page, nothing counted)
    // and close: the new place by hand and `last` stay on it
    await step('Walk 7: «وقفت هنا» by hand at 20, then a skim to 24 with nothing counted → place by hand and last stay 20', async () => {
      const s = stateOf({ from: 'join', place: 'hand', marks: 'hand', last: PAGE_AT });
      await seed(env, p, s.prog, s.place);
      await home(p);
      await tapHero(p);
      await opened(p, 'Today at 20');
      await p.evaluate(() => window.A.R._setPlace(window.A.R.current().page, 0.6));
      await until(p, 'the new place saved', (b) => { const pl = (window.A.S.priv.place || {})[b]; return !!pl && pl.manual && Math.abs(pl.y - 0.6) < 0.01; }, ctx.b);
      const at = await p.evaluate((b) => window.A.S.priv.place[b].at, ctx.b);
      await T(600);
      await closeSheets(p);
      for (let pg = PAGE_AT + 1; pg <= PAGE_AT + 4; pg++) {
        await p.evaluate((n) => window.A.R.goTo(n), pg);
        await until(p, 'at ' + pg, (n) => window.A.R.current().page === n, pg);
        await T(2500);
      }
      const s1 = await p.evaluate(() => ({ f: window.A.R._state().front, pending: [...window.A.R._state().pending] }));
      await closeBook(p);
      await T(1500);
      const sv = await onServer(env, ctx.b, ctx.me);
      const local = await p.evaluate((b) => +window.A.U.store.get('last:' + b, 0), ctx.b);
      await home(p);
      const hb = await heroBtn(p);
      assert(sv.place && sv.place.manual && sv.place.p === PAGE_AT && sv.place.at === at, 'the place by hand was replaced: ' + JSON.stringify(sv.place) + ' ' + JSON.stringify(s1));
      assert(sv.last === PAGE_AT, 'server last ' + sv.last + ' ' + JSON.stringify(s1));
      assert(local <= PAGE_AT, 'this phone\'s last: ' + local);
      assert(hb.p === PAGE_AT, `Today «${hb.t}»`);
      return `skimmed to front ${s1.f} (counted ${JSON.stringify(s1.pending)}); server last ${sv.last}, place ${JSON.stringify(sv.place)}`;
    }, ['b']);

    // W8: reading waiting offline is sent with the time it was read, not the time it was sent: pp. 21–24 read
    // offline, then (before the phone is back) «وقفت هنا» put back at 20 by hand elsewhere. Once sent, the older
    // reading does not beat the newer place by hand (with the send time it would: 24)
    await step('Walk 8: pages read offline before a place by hand put elsewhere → sent with their own time; the place by hand stays', async () => {
      const s = stateOf({ from: 'join', place: 'auto', marks: 'hand', last: PAGE_AT });
      await seed(env, p, s.prog, s.place);
      await p.evaluate((b) => window.A.R.open(b), ctx.b);
      await opened(p, 'at my place');
      await ctx.context.setOffline(true);
      let at0 = '';
      try {
        for (let pg = PAGE_AT + 1; pg <= PAGE_AT + 4; pg++) {
          await p.evaluate((n) => window.A.R.goTo(n), pg);
          await until(p, 'at ' + pg, (n) => window.A.R.current().page === n, pg);
          await p.evaluate((n) => window.A.R._markSeen(n), pg);
        }
        await T(400);
        await closeBook(p);
        await T(1500);
        // the first entry that moves `last` on is the one whose time `lastAt` takes
        at0 = await p.evaluate(([b, l]) => { const e = (window.A.U.store.get(window.A.D.outboxKey(), []) || []).filter((x) => x.b === b && (x.last || 0) > l); return e.length ? e[0].at : ''; }, [ctx.b, PAGE_AT]);
        assert(at0, 'no reading waiting in the outbox');
        await T(1200);
        // elsewhere, now: «وقفت هنا» back at 20 by hand (and `last` with it)
        const cid = ctx.cid, me = ctx.me, b = ctx.b;
        const pv = (await env.fake.sql(`select data from public.docs where circle_id = $1 and col = $2 and id = 'priv'`, [cid, 'data/users/' + me]))[0].data;
        pv.place = Object.assign({}, pv.place, { [b]: { p: PAGE_AT, y: 0.6, at: new Date().toISOString(), manual: true } });
        await env.fake.sql(`update public.docs set data = $3::jsonb, updated_at = now() where circle_id = $1 and col = $2 and id = 'priv'`, [cid, 'data/users/' + me, JSON.stringify(pv)]);
      } finally {
        await ctx.context.setOffline(false);
      }
      await p.evaluate(() => window.A.P.resync());
      await until(p, 'the place by hand here', (b) => { const pl = (window.A.S.priv.place || {})[b]; return !!pl && pl.manual && Math.abs(pl.y - 0.6) < 0.01; }, ctx.b, 20000);
      await p.evaluate(() => window.A.D.flushOutbox());
      await until(p, 'outbox sent', () => window.A.D.outboxCount() === 0, null, 20000);
      const pr = ((await env.fake.sql(`select data from public.docs where col = 'prog' and id = $1 and not deleted`, [ctx.b + '~' + ctx.me]))[0] || {}).data || {};
      const sv = await onServer(env, ctx.b, ctx.me);
      await until(p, 'last 24 here', ([b, l]) => ((window.A.D.prog(b) || {}).last || 0) === l, [ctx.b, PAGE_AT + 4], 15000);
      await home(p);
      const hb = await heroBtn(p);
      assert(pr.lastAt === at0 && pr.lastAt < sv.place.at, `lastAt ${pr.lastAt}, the entry's time ${at0}, the place's ${sv.place.at}`);
      assert(hb.p === PAGE_AT, `Today «${hb.t}» (p. ${hb.p}); server last ${sv.last}`);
      return `lastAt = the entry's time ${at0} < the place's ${sv.place.at}; Today «${hb.t}»`;
    }, ['b']);

    // ---------- Part 3 (round 59, owner 2026-12-10): «خلّصته» on the book while I don't read it asks how I start ----------
    const outOfBook = async () => {
      await seed(env, p, { in: 0, seen: [], done: {}, last: 1 }, null);
      await until(p, 'out of the book', (b) => !window.A.G.reads(window.A.S.books.get(b)), ctx.b);
    };
    // the mark (portion 3, the circle on 10) → its celebration → closed → the join sheet, «على مهلي» ticked
    const markAndAsk = async () => {
      await closeSheets(p);
      await p.evaluate(() => window.A.V.go('home')); // no main card for a book I don't read
      await T(400);
      await p.evaluate((b) => window.A.V.markWird(b, 'w3'), ctx.b);
      await p.waitForSelector('.sheet.celebrate', { timeout: 10000 });
      const mid = await onServer(env, ctx.b, ctx.me);
      await T(800);
      assert(!(await p.$('.jsheet')), 'the join sheet over the celebration');
      // close the mark's own sheets one at a time (its celebration, a «أول مرة!» after it) until the join sheet comes
      for (let i = 0; i < 40 && !(await p.$('.jsheet')); i++) {
        if (await sheets(p)) await p.keyboard.press('Escape');
        await T(300);
      }
      await p.waitForSelector('.jsheet .js-o[data-k="slow"].on', { timeout: 10000 });
      const title = (await p.textContent('.jsheet-s .sh-head')).replace(/\s+/g, ' ');
      return { mid, title };
    };
    const toasts = () => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent).join(' | '));
    await step('Mark joins: «خلّصته» on portion 3 of a book I left saves «على مهلي» with the mark, then asks with the join sheet («على مهلي» ticked); closing it keeps «على مهلي»', async () => {
      await outOfBook();
      const { mid, title } = await markAndAsk();
      assert(mid.from && mid.from.k === 'slow' && mid.done.includes('w3'), 'saved with the mark: ' + JSON.stringify(mid));
      assert(/تبدأ منين/.test(title), 'title: ' + title);
      await p.keyboard.press('Escape');
      await until(p, 'sheet closed', () => !document.querySelector('.jsheet'));
      await until(p, 'the toast', () => [...document.querySelectorAll('#toasts .toast')].some((t) => /على مهلك/.test(t.textContent)));
      const tt = await toasts();
      assert(!/مع الحلقة/.test(tt), 'toasts: ' + tt);
      const g = await p.evaluate((b) => { const { G, S, D } = window.A; const bk = S.books.get(b); return { reads: G.reads(bk), k: G.startOf(bk).k, cur: G.myCurrent(bk).n, from: D.prog(b).from }; }, ctx.b);
      assert(g.reads && g.k === 'slow' && g.cur === 1, 'after closing: ' + JSON.stringify(g));
      return tt.slice(0, 80);
    }, ['b']);
    await step('Mark joins: «ابدأ مع الحلقة» picked in that sheet → from join at 10, toast «مع الحلقة من الورد ١٠»', async () => {
      await T(1600); // V.markWird's pause between two marks of a book
      await outOfBook();
      await markAndAsk();
      await p.click('.jsheet .js-o[data-k="join"]');
      await p.click('.jsheet .js-go');
      await until(p, 'sheet closed', () => !document.querySelector('.jsheet'));
      await until(p, 'the toast', () => [...document.querySelectorAll('#toasts .toast')].some((t) => /مع الحلقة من الورد ١٠/.test(t.textContent)));
      const sv = await onServer(env, ctx.b, ctx.me);
      assert(sv.from && sv.from.k === 'join' && sv.from.n === 10, 'server: ' + JSON.stringify(sv));
      return JSON.stringify(sv.from);
    }, ['b']);

    if (p) {
      // ERR_INTERNET_DISCONNECTED: Walk 4's saves while the context is offline (on purpose)
      const errs = (p.__errors || []).filter((e) => !/favicon|ERR_ABORTED|404|ERR_INTERNET_DISCONNECTED/.test(e));
      await step('No page errors', async () => assert(!errs.length, errs.slice(0, 5).join('\n')));
    }
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  // the table
  console.log('\n==== table: case | cur | G.place | last | Today | book page | widget | quest | sheet 3 | sheet cur | catch-up | reader (Today → again → Today after)');
  for (const r of ROWS) {
    const c = r.c;
    console.log(`${c.from}/${c.place}/${c.marks}/last ${c.last} | ${r.cur ?? ''} | ${r.place ? r.place.p + '/' + r.place.by : ''} | ${r.last ?? ''} | ${fmt(r.today)}${r.todayFresh ? ' → fresh ' + fmt(r.todayFresh) : ''} | ${fmt(r.book)} | ${fmt(r.widget)} | ${fmt(r.quest)} | ${fmt(r.sheet3)} | ${fmt(r.sheetCur)} | ${fmt(r.catchUp)} | ${r.reader ? `${r.reader.first}${r.reader.browsing ? ' (look around)' : ''} → ${r.reader.again} → ${fmt(r.reader.todayAfter)}` : ''}`);
  }
  if (process.env.OPEN_LATE_JSON) fs.writeFileSync(process.env.OPEN_LATE_JSON, JSON.stringify({ rows: ROWS, results, walks: { w1last: ctx.w1last, w1read: ctx.w1read, w2q: ctx.w2q, w2sv: ctx.w2sv, w2hb: ctx.w2hb, w3sv: ctx.w3sv, stale: ctx.stale } }, null, 1));
  const fails = results.filter((r) => r.status === 'FAIL' || r.status === 'XPASS').length;
  const skips = results.filter((r) => r.status === 'SKIP').length;
  const bugs = results.filter((r) => r.status === 'BUG').length;
  console.log(`\n==== ${results.filter((r) => r.status === 'PASS').length} passed, ${fails} failed, ${skips} skipped, ${bugs} BUG (known, expected to fail until fixed)`);
  process.exit(fails || skips ? 1 : 0);
})();
