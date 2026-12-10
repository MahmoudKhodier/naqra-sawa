#!/usr/bin/env node
/*
 * Daily quests, round 43 part «pick» (ب: a quest ticks when you do it; ج: different every day):
 *   - the reading quest follows the book leading Today (a late book never pins it while another is read on time;
 *     the card's book wins a tie); it ticks when any book's portion is finished today; pages seen on earlier days
 *     don't tick it; «اقرأ N صفحات» counts today's pages in any book;
 *   - the quests are about no one book (owner, 2026-12-06): no book or portion is named, though two books are read
 *     here; «ظلّل أو اكتب ملاحظة»: a highlight / a note on a line / «ليا بس» / a private book, in any book;
 *     «ردّ على سؤال» / «علّق أو اتفاعل»: any friend's question or mark in any book (a set without `a0`/`r0`: the one picked);
 *   - a target that went is replaced in its slot (the swap stays), saved for every phone; a done one stays done;
 *   - the focus quest opens the focus sheet at 15; a portion not due yet only when I'm already reading in it;
 *   - takeaway only for a portion finished today, at most twice in 7 days unless I wrote one lately; a question only
 *     for those who ask; cheers rotate (not who I cheered or reminded lately, not who two others cheered today),
 *     «بارك لـX» for a portion just finished, a reminder isn't a cheer; react: any emoji, up to 5 marks, never past
 *     my reach, a quiet circle gets an older mark; `talk` needs one; no slot repeats yesterday; the set is stable.
 *
 *   node tests/e2e/quests-pick.js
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
    console.log(`FAIL  ${name}\n      ${String((e && e.message) || e).split('\n').slice(0, 6).join('\n      ')}`);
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
const strip = (s) => String(s || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const quests = (p) => p.evaluate(() => window.A.Q.list().map((x) => ({ id: x.id, text: x.text, words: x.words, book: x.book, done: x.done, have: x.have, need: x.need, bonus: x.bonus, act: x.act })));
const raw = (p) => p.evaluate(() => window.A.Q.state().list);
/* Today's set, as given (kept in my private doc), with this phone's memory of replacements / done ones cleared. */
async function setSet(p, list, extra = {}) {
  await p.evaluate(async ({ list, extra }) => {
    const { D, U, Q } = window.A;
    Q._t.forget();
    await D.privUpdate((c) => Object.assign(c, { questOk: null, quests: Object.assign({ d: U.today(), swap: 0, list }, extra) }));
  }, { list, extra });
  await until(p, 'the set is kept', (l) => JSON.stringify(window.A.Q.state().list.map((x) => x.k)) === JSON.stringify(l.map((x) => x.k)), list);
}
const reset = async (p) => {
  await p.evaluate(() => window.A.Q._reset());
  await T(200);
};

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, s, h, y, B1, B2, me, uS, uH, uY, cid, T1;
  const T2 = 'اللص والكلاب';
  const VP = { viewport: { width: 390, height: 844 } };
  const joinAs = async (mail, name, code) => {
    const U2 = await H.newUser(browser, env, mail, Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, VP));
    const q = U2.page;
    await q.waitForSelector('#join-name', { timeout: 20000 });
    await q.fill('#join-name', name);
    await q.click('#join-form button[type=submit]');
    await q.waitForSelector('.shell #screen .home', { timeout: 15000 });
    await q.evaluate(() => {
      window.A.Goals && (window.A.Goals.off = true);
      window.A.G.QUEST_V2 = '2020-01-01';
    });
    return q;
  };
  try {
    await step('Four members; book 1 three portions late for me, book 2 on time (a portion due today)', async () => {
      const A = await H.newUser(browser, env, 'qp-mona@test.local', VP);
      a = A.page;
      await a.fill('#cn-name', 'حلقة المهام');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => {
        window.A.Goals && (window.A.Goals.off = true);
        window.A.G.QUEST_V2 = '2020-01-01';
      });
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '8');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      B1 = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      T1 = await a.evaluate((id) => window.A.S.books.get(id).title, B1);
      cid = await a.evaluate(() => window.A.P.circle().id);
      me = await a.evaluate(() => window.A.S.me);
      // book 1: portions 1–3 due the last three days (late for me), 4 today, 5 tomorrow
      await a.evaluate(async (id) => {
        const { D, S, U, V } = window.A;
        const b = S.books.get(id);
        const t = U.today();
        const wirds = b.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(t, i - 3), due: U.addDays(t, i - 3) }));
        await D.set(`books/${id}`, Object.assign({}, V.clean(b), { wirds, addedAt: new Date(Date.now() - 40 * 864e5).toISOString() }));
      }, B1);
      await until(a, 'plan moved', (id) => window.A.S.books.get(id).wirds[3].due === window.A.U.today(), B1);
      // book 2 (no file): ten portions of 8 pages, the first due today
      B2 = await a.evaluate(async (title) => {
        const { D, S, U } = window.A;
        const t = U.today();
        const id = D.newId();
        const wirds = Array.from({ length: 10 }, (_, i) => ({ id: 'w' + (i + 1), n: i + 1, from: i * 8 + 1, to: (i + 1) * 8, start: U.addDays(t, i), due: U.addDays(t, i) }));
        await D.set(`books/${id}`, { title, author: 'نجيب محفوظ', lang: 'ar', pages: 80, parts: [], cover: null, addedBy: S.me, addedAt: new Date(Date.now() - 864e5).toISOString(), status: 'reading', wirds });
        return id;
      }, T2);
      await until(a, 'book 2', (id) => window.A.S.books.has(id), B2);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      s = await joinAs('qp-sara@test.local', 'سارة', code);
      h = await joinAs('qp-hoda@test.local', 'هدى', code);
      y = await joinAs('qp-yousef@test.local', 'يوسف', code);
      await until(a, 'four members', () => window.A.S.members.size === 4, null, 20000);
      // they joined today, after book 1's plan began: their phones save «على مهلي» by themselves (owner, 2026-12-10).
      // This circle had them all along (joined_at moved back below), so no start of their own: mark it asked, wait for
      // a save already on its way, and take any `from` back off the server
      for (const p of [s, h, y]) await p.evaluate(([c, ids]) => ids.forEach((id) => window.A.U.store.set(`joinAsk:${c}:${id}:${window.A.S.me}`, window.A.U.today())), [cid, [B1, B2]]);
      await T(2000);
      await env.fake.sql(`update public.docs set data = data - 'from', updated_at = now() where circle_id = $1 and col = 'prog' and data ? 'from'`, [cid]);
      await env.fake.sql(`update public.circle_members set joined_at = now() - interval '60 days' where circle_id = $1`, [cid]);
      for (const p of [s, h, y]) await p.evaluate(() => window.A.P.resync());
      await a.reload();
      await a.waitForSelector('.shell #screen', { timeout: 20000 });
      await a.evaluate(() => {
        window.A.Goals && (window.A.Goals.off = true);
        window.A.G.QUEST_V2 = '2020-01-01';
      });
      await until(a, 'back', ([x, z]) => window.A.S.members.size === 4 && window.A.S.books.has(x) && window.A.S.books.has(z), [B1, B2], 20000);
      await until(a, 'the others behind', (x) => window.A.D.memberIds().filter((u) => u !== window.A.S.me).every((u) => window.A.G.behind(window.A.S.books.get(x), u).late.length === 3), B1, 20000);
      [uS, uH, uY] = await Promise.all([s, h, y].map((p) => p.evaluate(() => window.A.S.me)));
      for (const p of [s, h, y]) await until(p, 'the books', ([x, z]) => window.A.S.books.has(x) && window.A.S.books.has(z) && window.A.S.books.get(x).wirds[3].due === window.A.U.today(), [B1, B2], 15000);
      return `${T1} • ${T2}`;
    });

    await step('ب٢ Reading follows what I read: a late book never pins the quest; the card\'s book wins a tie; no book is named, a tap opens it', async () => {
      await reset(a);
      let q = await raw(a);
      assert(q[0].k === 'wird' && q[0].b === B2 && q[0].w === 'w1' && q[0].any === 1 && q[0].s0 === 0, 'reading quest: ' + JSON.stringify(q[0]));
      let l = await quests(a);
      assert(!l[0].book && !l[0].text.includes('q-bk') && !l[0].text.includes(T2) && !l[0].text.includes(T1) && l[0].words === 'خلّص ورد النهارده' && l[0].need === 8, 'named: ' + l[0].text);
      assert(l[0].act && l[0].act.read === B2, 'tap: ' + JSON.stringify(l[0].act));
      // the late book picked on the card: still the book read on time
      await a.evaluate((id) => window.A.U.store.set('homeBook:' + window.A.P.circle().id, id), B1);
      await reset(a);
      q = await raw(a);
      assert(q[0].b === B2, 'the late book pinned it: ' + JSON.stringify(q[0]));
      // book 1 caught up (marked yesterday): both on time, the card's book wins
      await a.evaluate(async (id) => {
        const { D, S, G, U } = window.A;
        const ws = G.wirds(S.books.get(id));
        const y = new Date(Date.now() - 864e5).toISOString();
        const done = {};
        ws.slice(0, 3).forEach((w) => (done[w.id] = y));
        await D.saveProg(id, (c) => ({ done: Object.assign({}, c.done, done), seen: U.rangesAdd(c.seen, Array.from({ length: 24 }, (_, i) => i + 1)), last: 25 }));
      }, B1);
      await until(a, 'caught up', (id) => (window.A.G.myCurrent(window.A.S.books.get(id)) || {}).n === 4, B1);
      await reset(a);
      q = await raw(a);
      assert(q[0].b === B1 && q[0].w === 'w4' && q[0].k === 'wird', 'card book B1: ' + JSON.stringify(q[0]));
      await a.evaluate((id) => window.A.U.store.set('homeBook:' + window.A.P.circle().id, id), B2);
      await reset(a);
      q = await raw(a);
      assert(q[0].b === B2, 'card book B2: ' + JSON.stringify(q[0]));
      return strip(l[0].text);
    });

    await step('ب٢ Pages seen on earlier days don\'t tick it; marking it done today does', async () => {
      await a.evaluate((id) => window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd(c.seen, [1, 2, 3, 4, 5, 6, 7, 8]) })), B2);
      await until(a, 'seen', (id) => window.A.U.rangesCountIn((window.A.D.prog(id) || {}).seen, 1, 8) === 8, B2);
      await reset(a);
      const q = await raw(a);
      assert(q[0].b === B2 && q[0].s0 === 8, 'quest: ' + JSON.stringify(q[0]));
      let l = await quests(a);
      assert(!l[0].done && l[0].have === 7 && /علّم إنك خلّصته/.test(l[0].words), 'old pages ticked it: ' + JSON.stringify(l[0]));
      await a.evaluate((id) => window.A.D.saveProg(id, (c) => ({ done: Object.assign({}, c.done, { w1: window.A.U.nowIso() }) })), B2);
      await until(a, 'done today', () => window.A.Q.list()[0].done);
      return strip(l[0].words);
    });

    await step('ب٢ Any book\'s portion finished today ticks the reading quest (older apps tick on its own portion)', async () => {
      await reset(a);
      const q = await raw(a);
      assert(q[0].b === B1 && q[0].w === 'w4' && q[0].any === 1, 'quest: ' + JSON.stringify(q[0]));
      let l = await quests(a);
      assert(l[0].done, 'not ticked by book 2\'s portion: ' + JSON.stringify(l[0]));
      // a set picked this morning on book 2's portion: its count and tap follow the portion on Today's card now (book 1's)
      await setSet(a, [{ k: 'wird', b: B2, w: 'w1', any: 1, s0: 0 }, { k: 'talk' }, { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      l = await quests(a);
      const mp = await a.evaluate(() => { const m = window.A.Q._t.mainPortion(); return m && { b: m.b.id, w: m.w.id }; });
      assert(mp && mp.b === B1 && mp.w === 'w4' && l[0].act && l[0].act.read === B1 && l[0].need === 8 && l[0].done && l[0].words === 'خلّص ورد النهارده', 'follows the card: ' + JSON.stringify([mp, l[0]]));
      return strip(l[0].text);
    });

    await step('ب٢ «اقرأ N صفحات» counts today\'s pages in any book (a set that named a book too) and opens Today\'s book; `talk` needs one', async () => {
      const pagesToday = (n) => a.evaluate((n) => window.A.D.updateMe((m) => ({ days: Object.assign({}, m.days, { [window.A.U.today()]: n }) })), n);
      const s0 = await a.evaluate((id) => window.A.U.rangesCountIn(window.A.D.prog(id).seen, 1, 80), B2);
      // picked by this app before 2026-12-06 on book 2's portion 2: now any book
      await setSet(a, [{ k: 'read', n: 3, b: B2, w: 'w2', s0 }, { k: 'talk' }, { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      let l = await quests(a);
      assert(l[0].words === 'اقرأ ٣ صفحات' && !l[0].book && !l[0].text.includes('q-bk') && l[0].have === 0, 'page quest: ' + JSON.stringify(l[0]));
      const mp = await a.evaluate(() => { const m = window.A.Q._t.mainPortion(); return m && m.b.id; });
      assert(l[0].act && l[0].act.read === mp, 'tap: ' + JSON.stringify(l[0].act) + ' Today: ' + mp);
      assert(l[1].need === 1 && /شارك/.test(l[1].text), 'talk: ' + JSON.stringify(l[1]));
      // pages read in book 1 (not the one it was picked on) count: the day's pages, whatever the book
      await a.evaluate((id) => window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd(c.seen, [33, 34]) })), B1);
      await pagesToday(2);
      await until(a, 'two pages count', () => window.A.Q.list()[0].have === 2);
      await a.evaluate((id) => window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd(c.seen, [35]) })), B1);
      await a.evaluate((id) => window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd(c.seen, [9, 10, 11]) })), B2); // ب٦: portion 2 started
      await pagesToday(3);
      await until(a, 'three pages tick it', () => window.A.Q.list()[0].done);
      await setSet(a, [{ k: 'read', n: 3 }, { k: 'talk' }, { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      l = await quests(a);
      assert(strip(l[0].text) === 'اقرأ ٣ صفحات' && !l[0].book && l[0].done, 'any book: ' + JSON.stringify(l[0]));
      // back to no pages today, so the steps below don't finish the day by accident
      await pagesToday(0);
      await until(a, 'no pages today', () => !window.A.G.of(window.A.S.me).days[window.A.U.today()]);
    });

    await step('ب١ «سيب علامة» in any book: a set picked on book 1\'s portion 4 names neither; a private book\'s highlight, then a «ليا بس» note on a line in book 2 tick it', async () => {
      // picked on book 1's portion 4 (kept so for older apps): the words name no book and no portion; a tap opens Today's book
      await setSet(a, [{ k: 'read', n: 3 }, { k: 'talk' }, { k: 'hlW', b: B1, w: 'w4' }, { k: 'focus', m: 15, bonus: 1 }]);
      let l = await quests(a);
      const mp = await a.evaluate(() => { const m = window.A.Q._t.mainPortion(); return m && m.b.id; });
      assert(!l[2].done && l[2].words === 'ظلّل أو اكتب ملاحظة النهارده' && !l[2].book && !l[2].text.includes('q-bk'), 'hlW in w4: ' + JSON.stringify(l[2]));
      assert(l[2].act && l[2].act.read === mp, 'tap: ' + JSON.stringify(l[2].act) + ' Today: ' + mp);
      const pid = await a.evaluate(async () => {
        const { D, U } = window.A;
        const id = D.newId();
        await D.set(D.myNotePath(id), { b: 'my-x', page: 3, kind: 'hl', text: '', rect: { x: 0.1, y: 0.2, w: 0.5, h: 0.04 }, at: U.nowIso() });
        return id;
      });
      await until(a, 'a private book\'s highlight', () => window.A.Q.list()[2].done);
      // a set without a book: the same words, ticked the same
      await setSet(a, [{ k: 'read', n: 3 }, { k: 'talk' }, { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      l = await quests(a);
      assert(l[2].done && l[2].words === 'ظلّل أو اكتب ملاحظة النهارده', 'hlW: ' + JSON.stringify(l[2]));
      // that highlight taken away: not done; a «ليا بس» note on a line in book 2 (outside portion 4 of book 1) ticks it
      await a.evaluate((id) => window.A.D.del(window.A.D.myNotePath(id)), pid);
      await until(a, 'highlight gone', (id) => !window.A.S.myNotes.has(id), pid);
      await T(300);
      await setSet(a, [{ k: 'read', n: 3 }, { k: 'talk' }, { k: 'hlW', b: B1, w: 'w4' }, { k: 'focus', m: 15, bonus: 1 }]);
      await until(a, 'no mark today', () => !window.A.Q.list()[2].done);
      await a.evaluate(async (bid) => {
        const { D, U } = window.A;
        const id = D.newId();
        await D.privUpdate((c) => Object.assign(c, { notes: Object.assign({}, c.notes, { [id]: { b: bid, page: 12, rect: { x: 0.8, y: 0.3, w: 0.01, h: 0.01 }, kind: 'note', color: '', text: 'ملاحظة ليا', at: U.nowIso() } }) }));
      }, B2);
      await until(a, 'a «ليا بس» note on a line in another book', () => window.A.Q.list()[2].done);
      return strip(l[2].text);
    });

    let q1, h1, q2, h2;
    await step('ب٣ «ردّ على سؤال» / «علّق أو اتفاعل» name no one; a question or mark of a friend in the other book ticks them; a tap opens the one picked', async () => {
      // سارة: a question and a highlight in each book
      ({ q1, h1, q2, h2 } = await s.evaluate(async ([b1, b2]) => {
        const { D, S, U } = window.A;
        const q1 = D.newId(), h1 = D.newId(), q2 = D.newId(), h2 = D.newId();
        await D.set(`notes/${q1}`, { b: b1, page: 2, kind: 'q', text: 'ليه بدأ كده؟', rect: null, by: S.me, at: U.nowIso(), wid: 'w1', likes: {}, replies: {} });
        await D.set(`notes/${h1}`, { b: b1, page: 3, kind: 'hl', text: '', rect: { x: 0.1, y: 0.2, w: 0.5, h: 0.04 }, by: S.me, at: U.nowIso(), wid: 'w1', likes: {}, replies: {} });
        await D.set(`notes/${q2}`, { b: b2, page: 2, kind: 'q', text: 'مين ده؟', rect: null, by: S.me, at: U.nowIso(), wid: 'w1', likes: {}, replies: {} });
        await D.set(`notes/${h2}`, { b: b2, page: 3, kind: 'hl', text: '', rect: { x: 0.1, y: 0.2, w: 0.5, h: 0.04 }, by: S.me, at: U.nowIso(), wid: 'w1', likes: {}, replies: {} });
        return { q1, h1, q2, h2 };
      }, [B1, B2]));
      await until(a, 'notes', (x) => Object.values(x).every((id) => window.A.S.notes.has(id)), { q1, h1, q2, h2 });
      // picked as before (a target each), with how many I had answered / reacted to then
      const opts = await a.evaluate(() => window.A.Q._t.peopleOptions().filter((x) => x.k === 'answer' || x.k === 'react'));
      const oq = opts.find((x) => x.nid === q1);
      const oh = opts.find((x) => x.nid === h1);
      assert(oq && oq.a0 === 0 && oh && oh.r0 === 0 && opts.some((x) => x.nid === q2) && opts.some((x) => x.nid === h2), 'options: ' + JSON.stringify(opts));
      // the question in book 1 picked; I answer the one in book 2
      await setSet(a, [{ k: 'read', n: 3 }, oq, { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      let l = await quests(a);
      assert(l[1].id === 'answer' && l[1].words === 'ردّ على سؤال من أسئلة الحلقة' && !/سارة|ص [٠-٩]/.test(l[1].text) && !l[1].book && !l[1].done, 'answer: ' + JSON.stringify(l[1]));
      assert(l[1].act && l[1].act.note === q1, 'answer tap: ' + JSON.stringify(l[1].act));
      await a.evaluate(() => window.A.V.actions['quest-go']({ dataset: { i: '1' } }));
      await a.waitForSelector('#nt-replies', { timeout: 6000 });
      await closeAll(a);
      await a.evaluate((id) => {
        const { D, S, U } = window.A;
        return D.update(`notes/${id}`, { replies: { [D.newId()]: { by: S.me, text: 'ده البطل', at: U.nowIso() } } });
      }, q2);
      await until(a, 'a question in the other book ticks it', () => window.A.Q.list()[1].done);
      // a set from before `a0`: only the question picked
      await setSet(a, [{ k: 'read', n: 3 }, { k: 'answer', nid: q1 }, { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      await T(500);
      l = await quests(a);
      assert(!l[1].done, 'a set without a0 ticked by another question: ' + JSON.stringify(l[1]));
      // the highlight in book 1 picked; I react to the one in book 2
      await setSet(a, [{ k: 'read', n: 3 }, oh, { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      l = await quests(a);
      assert(l[1].id === 'react' && l[1].words === 'علّق أو اتفاعل مع إضافة من صحابك' && !/سارة|ص [٠-٩]/.test(l[1].text) && !l[1].book && !l[1].done, 'react: ' + JSON.stringify(l[1]));
      assert(l[1].act && l[1].act.note === h1, 'react tap: ' + JSON.stringify(l[1].act));
      await a.evaluate(({ id, me }) => window.A.D.update('notes/' + id, { rx: { [me]: '😮' } }), { id: h2, me });
      await until(a, 'a mark in the other book ticks it', () => window.A.Q.list()[1].done);
      return `${strip(l[1].words)}`;
    });

    await step('ب٤ A deleted question is replaced in its slot (the swap stays, saved for every phone); a done one stays done', async () => {
      await setSet(a, [{ k: 'read', n: 3 }, { k: 'answer', nid: q1 }, { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      let l = await quests(a);
      assert(l[1].id === 'answer' && !l[1].done && !l[1].book, 'answer: ' + JSON.stringify(l[1]));
      await s.evaluate((id) => window.A.D.del('notes/' + id), q1);
      await until(a, 'replaced', () => window.A.Q.list()[1].id !== 'answer');
      l = await quests(a);
      assert(!l[1].done, 'the replacement is ticked: ' + JSON.stringify(l[1]));
      await until(a, 'saved in my private doc', (id) => {
        const q = window.A.S.priv.quests;
        return q.list[1].nid !== id && q.swap === 0;
      }, q1);
      const row = ((await env.fake.sql("select data from public.docs where circle_id = $1 and col = $2 and id = 'priv' and not deleted", [cid, 'data/users/' + me]))[0] || {}).data;
      assert(row && row.quests.list[1] && row.quests.list[1].nid !== q1 && !row.quests.swap, 'server: ' + JSON.stringify(row && row.quests));
      const repl = row.quests.list[1];
      // done stays done: react with an emoji (not a like), then the highlight is deleted
      await setSet(a, [{ k: 'read', n: 3 }, { k: 'react', nid: h1 }, { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      await a.evaluate(({ id, me }) => window.A.D.update('notes/' + id, { rx: { [me]: '🔥' } }), { id: h1, me });
      await until(a, 'any emoji ticks it', () => window.A.Q.list()[1].done);
      await until(a, 'done kept', () => ((window.A.S.priv.questOk || {})[window.A.U.today()] || {})[1] === 'react::' + window.A.S.priv.quests.list[1].nid);
      await s.evaluate((id) => window.A.D.del('notes/' + id), h1);
      await until(a, 'gone here', (id) => !window.A.S.notes.has(id), h1);
      await T(600);
      l = await quests(a);
      assert(l[1].id === 'react' && l[1].done, 'the done one changed: ' + JSON.stringify(l[1]));
      return `answer → ${repl.k}${repl.why ? ':' + repl.why : ''}`;
    });

    await step('ب٥ The focus quest opens the focus sheet at 15 minutes (10/20/30/45 stay)', async () => {
      await a.evaluate((id) => window.A.U.store.set('homeBook:' + window.A.P.circle().id, id), B1); // the book with a file
      await setSet(a, [{ k: 'read', n: 3 }, { k: 'talk' }, { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      await a.evaluate(() => window.A.V.actions['quest-go']({ dataset: { i: '3' } }));
      await a.waitForSelector('#rf-form [data-min="15"].on', { timeout: 12000 });
      const chips = await a.$$eval('#rf-form [data-min]', (x) => x.map((e) => e.dataset.min));
      assert(['10', '15', '20', '30', '45'].every((m) => chips.includes(m)), 'chips: ' + chips);
      await closeAll(a);
      await a.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
      await T(400);
      await a.evaluate((id) => window.A.U.store.set('homeBook:' + window.A.P.circle().id, id), B2);
      return chips.join(',');
    });

    await step('ب٦ A portion not due yet: reflection names the book only, unless I\'m already reading in it', async () => {
      // book 1: portion 4 done yesterday → portion 5 (tomorrow); book 2: portion 2 started (pages 9–11)
      await a.evaluate(async (id) => {
        const { D } = window.A;
        await D.saveProg(id, (c) => ({ done: Object.assign({}, c.done, { w4: new Date(Date.now() - 864e5).toISOString() }) }));
      }, B1);
      await until(a, 'book 1 ahead', (id) => (window.A.G.myCurrent(window.A.S.books.get(id)) || {}).n === 5, B1);
      let hl = await a.evaluate(() => window.A.Q._t.thinkOptions().find((x) => x.k === 'hlW'));
      assert(hl.b === B2 && hl.w === 'w2', 'reading in it: ' + JSON.stringify(hl));
      await a.evaluate((id) => window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesRemove(c.seen, 9, 11) })), B2);
      await a.evaluate((id) => window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesRemove(c.seen, 33, 35) })), B1);
      await until(a, 'not started', ([x, z]) => !window.A.U.rangesCountIn(window.A.D.prog(x).seen, 9, 16) && !window.A.U.rangesCountIn(window.A.D.prog(z).seen, 33, 40), [B2, B1]);
      hl = await a.evaluate(() => window.A.Q._t.thinkOptions().find((x) => x.k === 'hlW'));
      assert(hl.b && !hl.w, 'a future portion asked for: ' + JSON.stringify(hl));
      return JSON.stringify(hl);
    });

    await step('ج١ Takeaway: only a portion finished today; at most twice in 7 days unless I wrote one in the last 14', async () => {
      const t = await a.evaluate(() => window.A.Q._t.thinkOptions([]).filter((x) => x.k === 'take'));
      assert(t.length === 1 && t[0].b === B2 && t[0].w === 'w1', 'takeaways (B2 w1 finished today; B1 1–4 yesterday): ' + JSON.stringify(t));
      const hist = await a.evaluate(() => {
        const { U } = window.A;
        const d = (n) => U.addDays(U.today(), -n);
        return [{ d: d(1), k: ['wird', 'react', 'take', 'focus'], t: [] }, { d: d(4), k: ['wird', 'answer', 'take', 'more'], t: [] }];
      });
      let t2 = await a.evaluate((hist) => window.A.Q._t.thinkOptions(hist).filter((x) => x.k === 'take'), hist);
      assert(!t2.length, 'a third takeaway in 7 days: ' + JSON.stringify(t2));
      await a.evaluate(async (bid) => {
        const { D, S } = window.A;
        await D.set(`notes/${D.newId()}`, { b: bid, page: 1, kind: 'take', text: 'خلاصة قديمة', rect: null, by: S.me, at: new Date(Date.now() - 10 * 864e5).toISOString(), wid: 'w1', likes: {}, replies: {} });
      }, B1);
      await T(500);
      t2 = await a.evaluate((hist) => window.A.Q._t.thinkOptions(hist).filter((x) => x.k === 'take'), hist);
      assert(t2.length === 1, 'a writer of takeaways: ' + JSON.stringify(t2));
    });

    await step('ج٢ «اكتب سؤال» only for those who ask (else only what a swap gives)', async () => {
      let ask = await a.evaluate(() => window.A.Q._t.thinkOptions([]).find((x) => x.k === 'askW'));
      assert(ask && ask.alt === 1, 'askW: ' + JSON.stringify(ask));
      const picks = await a.evaluate(() => {
        const { U, Q } = window.A;
        return Array.from({ length: 25 }, (_, i) => Q._t.generate(U.addDays(U.today(), i)).list[2].k);
      });
      assert(!picks.includes('askW'), 'askW drawn: ' + picks.join(','));
      await a.evaluate(async (bid) => {
        const { D, S, U } = window.A;
        await D.set(`notes/${D.newId()}`, { b: bid, page: 4, kind: 'q', text: 'سؤالي', rect: null, by: S.me, at: U.nowIso(), wid: 'w1', likes: {}, replies: {} });
      }, B1);
      await T(500);
      ask = await a.evaluate(() => window.A.Q._t.thinkOptions([]).find((x) => x.k === 'askW'));
      assert(ask && !ask.alt, 'an asker: ' + JSON.stringify(ask));
      return [...new Set(picks)].join(',');
    });

    await step('ج٣ Cheers rotate among those behind; not who I reminded lately, not who two others cheered today', async () => {
      const names = { [uS]: 'سارة', [uH]: 'هدى', [uY]: 'يوسف' };
      let opts = await a.evaluate(() => window.A.Q._t.peopleOptions().filter((x) => x.k === 'cheerU'));
      assert([uS, uH, uY].every((u) => opts.some((x) => x.u === u && !x.why)), 'behind: ' + JSON.stringify(opts));
      const targets = await a.evaluate(() => {
        const { U, Q } = window.A;
        return Array.from({ length: 40 }, (_, i) => Q._t.generate(U.addDays(U.today(), i)).list[1]).filter((x) => x.k === 'cheerU').map((x) => x.u);
      });
      assert(new Set(targets).size >= 2, 'one cheer target: ' + targets.map((u) => names[u]).join(','));
      await a.evaluate((u) => window.A.V.poke(u, 'poke', { quiet: true }), uS);
      for (const p of [s, y]) await p.evaluate((u) => window.A.V.poke(u, 'cheer', { quiet: true }), uH);
      await until(a, 'pokes', ([x]) => [...window.A.S.pokes.values()].filter((p) => p.to === x && p.kind === 'cheer').length >= 2, [uH]);
      opts = await a.evaluate(() => window.A.Q._t.peopleOptions().filter((x) => x.k === 'cheerU'));
      assert(!opts.some((x) => x.u === uS) && !opts.some((x) => x.u === uH) && opts.some((x) => x.u === uY), 'after: ' + JSON.stringify(opts));
      return `${new Set(targets).size} targets`;
    });

    await step('ج٣ «بارك لـX» for a portion just finished (a done-poke ticks it); a reminder is not a cheer', async () => {
      await y.evaluate((id) => window.A.D.saveProg(id, (c) => ({ done: Object.assign({}, c.done, { w1: window.A.U.nowIso() }), seen: [[1, 8]] })), B2);
      await until(a, 'his mark', ([id, u]) => !!((window.A.D.prog(id, u) || {}).done || {}).w1, [B2, uY]);
      const opts = await a.evaluate(() => window.A.Q._t.peopleOptions().filter((x) => x.k === 'cheerU' && x.why === 'done'));
      assert(opts.length === 1 && opts[0].u === uY && opts[0].b === B2 && opts[0].w === 'w1', 'done: ' + JSON.stringify(opts));
      await setSet(a, [{ k: 'read', n: 3 }, opts[0], { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      let l = await quests(a);
      assert(/بارك لـ⁨يوسف⁩ على الورد ١/.test(l[1].words) && l[1].book === T2 && !l[1].done, 'quest: ' + JSON.stringify(l[1]));
      await a.evaluate(() => window.A.V.actions['quest-go']({ dataset: { i: '1' } }));
      await until(a, 'congratulated', () => window.A.Q.list()[1].done);
      const pk = await a.evaluate((u) => [...window.A.S.pokes.values()].find((p) => p.from === window.A.S.me && p.to === u), uY);
      assert(pk && pk.why === 'done' && pk.kind === 'cheer', 'poke: ' + JSON.stringify(pk));
      // هدى: a reminder doesn't tick «شجّع», a cheer does
      await setSet(a, [{ k: 'read', n: 3 }, { k: 'cheerU', u: uH }, { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      await a.evaluate((u) => window.A.V.poke(u, 'poke', { quiet: true }), uH);
      await T(600);
      l = await quests(a);
      assert(!l[1].done, 'a reminder ticked the cheer');
      await a.evaluate((u) => window.A.V.poke(u, 'cheer', { quiet: true }), uH);
      await until(a, 'cheered', () => window.A.Q.list()[1].done);
      return strip(l[1].text);
    });

    await step('ج٤ ج٥ React: an older mark when the circle is quiet; up to 5 fresh ones; never past my reach', async () => {
      // nothing fresh to react to (Sara's highlight went): her mark of a month ago in my book is offered
      const old = await s.evaluate(async (bid) => {
        const { D, S } = window.A;
        const id = D.newId();
        await D.set(`notes/${id}`, { b: bid, page: 5, kind: 'quote', text: 'قديم', rect: { x: 0.1, y: 0.5, w: 0.5, h: 0.04 }, by: S.me, at: new Date(Date.now() - 30 * 864e5).toISOString(), wid: 'w1', likes: {}, replies: {} });
        return id;
      }, B1);
      await until(a, 'old note', (id) => window.A.S.notes.has(id), old);
      let rx = await a.evaluate(() => window.A.Q._t.peopleOptions().filter((x) => x.k === 'react').map((x) => x.nid));
      assert(rx.length === 1 && rx[0] === old, 'quiet circle: ' + JSON.stringify(rx));
      const ids = await s.evaluate(async (bid) => {
        const { D, S, U } = window.A;
        const out = [];
        for (let p = 1; p <= 7; p++) {
          const id = D.newId();
          out.push(id);
          await D.set(`notes/${id}`, { b: bid, page: p, kind: 'hl', text: '', rect: { x: 0.1, y: 0.1 * p, w: 0.5, h: 0.04 }, by: S.me, at: U.nowIso(), wid: 'w1', likes: {}, replies: {} });
        }
        const far = D.newId();
        await D.set(`notes/${far}`, { b: bid, page: 39, kind: 'hl', text: '', rect: { x: 0.1, y: 0.2, w: 0.5, h: 0.04 }, by: S.me, at: U.nowIso(), wid: 'w5', likes: {}, replies: {} });
        return { out, far };
      }, B1);
      await until(a, 'fresh notes', (x) => x.out.every((id) => window.A.S.notes.has(id)) && window.A.S.notes.has(x.far), ids);
      rx = await a.evaluate(() => window.A.Q._t.peopleOptions().filter((x) => x.k === 'react').map((x) => x.nid));
      assert(rx.length === 5 && rx.every((id) => ids.out.includes(id)), 'fresh: ' + JSON.stringify(rx));
      assert(!rx.includes(ids.far) && !rx.includes(old), 'past my reach / old: ' + JSON.stringify(rx));
      return `${rx.length} of 7`;
    });

    await step('ج٦ No repeats: not yesterday\'s kind or target in a slot; the history goes with the set; seeded and stable', async () => {
      const yd = await a.evaluate(() => window.A.U.addDays(window.A.U.today(), -1));
      const react = await a.evaluate(() => window.A.Q._t.peopleOptions().find((x) => x.k === 'react'));
      // yesterday's set as kept in my private doc (today's is picked from it; the day's own save is part «safe»'s)
      // written and picked from in one go: the app saves today's set over it on its next render
      const st = await a.evaluate(async ({ yd, react, B1 }) => {
        const { D, S, U, Q } = window.A;
        const set = { d: yd, swap: 0, list: [{ k: 'wird', b: B1, w: 'w4' }, react, { k: 'hlW', b: B1 }, { k: 'focus', m: 15, bonus: 1 }], hist: [{ d: U.addDays(yd, -1), k: ['wird', 'answer', 'take', 'more'], t: ['', 'x', '', ''] }] };
        for (let i = 0; i < 20; i++) {
          await D.privUpdate((c) => Object.assign(c, { questOk: null, quests: set }));
          if (S.priv.quests && S.priv.quests.d === yd) return Q._t.generate(U.today());
          await new Promise((r) => setTimeout(r, 100));
        }
        return { fail: 'yesterday not kept: ' + JSON.stringify(S.priv.quests) };
      }, { yd, react, B1 });
      assert(!st.fail, st.fail);
      assert(st.hist && st.hist.length === 2 && st.hist[0].d === yd && st.hist[0].k[1] === 'react' && st.hist[0].k[2] === 'hlW' && st.hist[1].k[2] === 'take', 'hist: ' + JSON.stringify(st.hist));
      // people: only marks to react to are left (everyone behind was cheered or reminded lately): another one
      assert(st.list[1].k === 'react' && st.list[1].nid !== react.nid, 'people repeated yesterday: ' + JSON.stringify(st.list[1]));
      assert(st.list[2].k !== 'hlW', 'reflection repeated yesterday: ' + JSON.stringify(st.list[2]));
      const again = await a.evaluate(() => JSON.stringify(window.A.Q._t.generate(window.A.U.today())));
      assert(again === JSON.stringify(st), 'not seeded / stable');
      await reset(a);
      return st.list.map((x) => x.k + (x.why ? ':' + x.why : '')).join(' | ');
    });

    await step('English and فصحى words, and no console errors', async () => {
      const both = async () => {
        await a.evaluate(() => window.A.L.set('en'));
        const en = (await quests(a)).map((x) => strip(x.words));
        await a.evaluate(() => window.A.L.set('ar'));
        const ar = (await quests(a)).map((x) => strip(x.words));
        await a.evaluate(() => window.A.L.set('eg'));
        return { en, ar };
      };
      // the people quests and the page count first (the last set below finishes the day)
      await setSet(a, [{ k: 'read', n: 3, b: B2, w: 'w2', s0: 0 }, { k: 'answer', nid: q2 }, { k: 'askW', b: B1, w: 'w4' }, { k: 'focus', m: 15, bonus: 1 }]);
      let w = await both();
      assert(w.en[0] === 'Read 3 pages' && w.en[1] === 'Answer a question from the circle' && w.en[2] === 'Ask the circle a question about your reading', 'en: ' + w.en.join(' | '));
      assert(w.ar[0] === 'اقرأ ٣ صفحات' && w.ar[1] === 'أجب عن سؤال من أسئلة الحلقة' && w.ar[2] === 'اكتب سؤالًا للنقاش عمّا تقرؤه', 'ar: ' + w.ar.join(' | '));
      await setSet(a, [{ k: 'read', n: 3 }, { k: 'react', nid: h2 }, { k: 'hlW' }, { k: 'focus', m: 15, bonus: 1 }]);
      w = await both();
      assert(w.en[1] === "React or reply to a friend's mark" && w.ar[1] === 'علّق أو تفاعل مع إضافة لأصدقائك', 'react: ' + w.en[1] + ' | ' + w.ar[1]);
      await setSet(a, [{ k: 'wird', b: B2, w: 'w2', any: 1, s0: 0 }, { k: 'cheerU', u: uY, why: 'done', b: B2, w: 'w1' }, { k: 'hlW', b: B1, w: 'w4' }, { k: 'focus', m: 15, bonus: 1 }]);
      w = await both();
      const en = w.en.map((words) => ({ words }));
      assert(w.en[0] === 'Finish a portion today' && /Congratulate/.test(w.en[1]) && w.en[2] === 'Highlight or note today', 'en: ' + w.en.join(' | '));
      assert(w.ar[0] === 'أنهِ وردًا اليوم' && /هنّئ/.test(w.ar[1]) && w.ar[2] === 'ظلّل أو اكتب ملاحظة اليوم', 'ar: ' + w.ar.join(' | '));
      const errs = [a, s, h, y].flatMap((p) => p.__errors || []).filter((e) => !/favicon|fonts|404/.test(e));
      assert(!errs.length, errs.slice(0, 4).join('\n'));
      return en.map((x) => strip(x.words)).join(' | ');
    });
  } finally {
    await browser.close();
    await env.stop();
    const fail = results.filter((r) => r === 'FAIL').length;
    console.log(`\n==== ${results.length - fail} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
