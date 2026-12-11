#!/usr/bin/env node
/*
 * Round 43, part «show»: how the daily quests show.
 * - Today's row names a quest to do (one line, no label; not the card's own reading quest), keeps the steps and the tap.
 * - A slim toast for each quest done («✓ مهمة: … — فاضل اتنين للصندوق»), none on load, none for the last one
 *   (the «all three» toast says it).
 * - The chest opens once on all my phones (priv.chestSeen; chest:<me> still read and written for older apps).
 * - The bonus done after the chest: «+٢٠ XP مكافأة».
 * - About 40 sayings; from G.CHEST_V2 a chest freeze at the cap of two is +15 XP (past days unchanged).
 *
 *   node tests/e2e/quests-show.js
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
    console.log(`FAIL  ${name}\n      ${String((e && e.message) || e).split('\n').slice(0, 5).join('\n      ')}`);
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
// every toast that shows, from the page's start (kept across reloads by an init script)
const WATCH = () => {
  window.__toasts = [];
  new MutationObserver((ms) =>
    ms.forEach((m) =>
      m.addedNodes.forEach((n) => {
        if (n.classList && n.classList.contains('toast')) window.__toasts.push({ cls: n.className, t: n.textContent });
      })
    )
  ).observe(document, { childList: true, subtree: true }); // (an init script runs before <html> exists)
};
const toasts = (p) => p.evaluate(() => window.__toasts.slice());
const ticks = async (p) => (await toasts(p)).filter((x) => /qtick/.test(x.cls));
const quests = (p) => p.evaluate(() => window.A.Q.list().map((x) => ({ id: x.id, text: (x.words || x.text).replace(/<[^>]+>/g, ''), done: x.done, bonus: x.bonus })));
const VP = { viewport: { width: 390, height: 844 } };
const ctx = {};

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, a2;
  try {
    await step('Two members, a book with 8 pages a portion', async () => {
      const A = await H.newUser(browser, env, 'sa@test.local', VP);
      a = A.page;
      ctx.ctxA = A.context;
      await A.context.addInitScript(WATCH);
      await a.evaluate(WATCH);
      await a.fill('#cn-name', 'حلقة الصندوق');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'منى');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '8');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      ctx.bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      const cid = await a.evaluate(() => window.A.P.circle().id);
      ctx.cid = cid;
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'sb@test.local', Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, VP));
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(a, 'two members', () => window.A.S.members.size === 2);
      ctx.sara = await b.evaluate(() => window.A.S.me);
      for (const pg of [a, b]) await pg.evaluate(() => {
        window.A.Goals && (window.A.Goals.off = true);
        window.A.G.QUEST_V2 = '2020-01-01';
      });
    });

    // a known set: my portion, cheer Sara, mark the portion, and the focus bonus
    const setList = (p) =>
      p.evaluate(async ({ bid, sara }) => {
        const { D, U, S } = window.A;
        const w = S.books.get(bid).wirds[0];
        const list = [{ k: 'wird', b: bid, w: w.id }, { k: 'cheerU', u: sara }, { k: 'hlW', b: bid, w: w.id }, { k: 'focus', m: 15, bonus: 1 }];
        await D.privUpdate((c) => Object.assign(c, { questOk: null, quests: { d: U.today(), list, swap: 0 } }));
        window.A.V.render();
      }, { bid: ctx.bookId, sara: ctx.sara });

    await step('Today\'s row: «مهام النهارده ٠ من ٣», the steps, and the next quest on one line under it', async () => {
      await setList(a);
      await until(a, 'the set kept', () => window.A.S.priv && window.A.S.priv.quests && window.A.S.priv.quests.list.length === 4);
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('.home .qrow .qr-next');
      const r = await a.evaluate(() => {
        const row = document.querySelector('.home .qrow');
        const nx = row.querySelector('.qr-next');
        const cs = getComputedStyle(nx);
        return {
          act: row.dataset.act,
          t: row.querySelector('.qr-t').textContent,
          next: nx.textContent,
          steps: row.querySelectorAll('.qr-steps i').length,
          n: row.querySelector('.qr-n').textContent,
          ws: cs.whiteSpace,
          ov: cs.textOverflow,
          h: nx.getBoundingClientRect().height,
          rowH: row.getBoundingClientRect().height,
          fits: row.scrollWidth <= row.clientWidth + 1,
        };
      });
      const q = await quests(a);
      // climb 52: the portion's quest is the card's read button right above: the row names the next other one
      const first = q.find((x) => !x.bonus && !x.done && x.id !== 'wird' && x.id !== 'catch');
      assert(r.act === 'quests' && /مهام النهارده/.test(r.t), 'row: ' + JSON.stringify(r));
      assert(!/الجاية/.test(r.next) && r.next.trim() === first.text.trim(), `next: ${r.next} / ${first.text}`);
      assert(r.steps === 3 && /٠ من ٣/.test(r.n), 'steps/count: ' + JSON.stringify(r));
      assert(r.ws === 'nowrap' && r.ov === 'ellipsis' && r.h < 24 && r.fits, 'one line: ' + JSON.stringify(r));
      assert(r.rowH >= 44, 'row height ' + r.rowH);
      // the tap still opens the quests sheet
      await a.click('.home .qrow');
      await a.waitForSelector('.sheet .quests .qlist');
      await closeAll(a);
      await H.shot(a, 'quests-show-row');
      return r.next;
    });

    await step('The row with the chest opened on a day off: the title stays in its room (no words over the steps)', async () => {
      const r = await a.evaluate(() => {
        const row0 = document.querySelector('.home .qrow');
        const row = row0.cloneNode(true);
        row.classList.remove('has-next');
        row.classList.add('opened');
        const nx = row.querySelector('.qr-next');
        if (nx) nx.remove();
        row.querySelector('.qr-t').textContent = 'مهام النهارده 🌴';
        row.querySelector('.qr-n').textContent = '✓ الصندوق اتفتح';
        row.style.width = '358px';
        row0.after(row);
        const box = (el) => el.getBoundingClientRect();
        const t = box(row.querySelector('.qr-tt')), n = box(row.querySelector('.qr-n'));
        const tIn = row.querySelector('.qr-t');
        const out = {
          steps: getComputedStyle(row.querySelector('.qr-steps')).display,
          apart: t.right <= n.left + 1 || n.right <= t.left + 1,
          clipped: box(tIn).width <= t.width + 1,
          fits: row.scrollWidth <= row.clientWidth + 1,
        };
        row.remove();
        return out;
      });
      assert(r.steps === 'none' && r.apart && r.clipped && r.fits, 'row: ' + JSON.stringify(r));
      return JSON.stringify(r);
    });

    await step('A quest done: a slim toast «✓ مهمة: …» with «فاضل اتنين للصندوق» under it; the words take the room (walks 60, X1)', async () => {
      await a.evaluate(() => (window.__toasts.length = 0));
      await a.evaluate((u) => window.A.V.poke(u, 'cheer', { quiet: true }), ctx.sara);
      await until(a, 'tick toast', () => window.__toasts.some((x) => /qtick/.test(x.cls))).catch(async (e) => {
        throw new Error(e.message + ' ' + JSON.stringify(await a.evaluate(async () => ({ fresh: window.A.D.fresh(), d: window.A.S.priv.quests.d, today: window.A.U.today(), q: window.A.Q.list().map((x) => x.done), toasts: window.__toasts, html: document.getElementById('toasts').innerHTML.slice(0, 300), loaded: ['members', 'books', 'prog', 'notes', 'shelf', 'pokes', 'priv', 'heads'].filter((k) => !window.A.S.loaded[k]), probe: await new Promise((r) => { window.A.U.toast('probe'); setTimeout(() => r(window.__toasts.length + ':' + document.querySelectorAll('.toast').length + ':' + document.querySelectorAll('#toasts').length + ':' + (document.getElementById('toasts') || {}).outerHTML), 200); }) }))));
      });
      const t = await ticks(a);
      assert(t.length === 1, 'ticks: ' + JSON.stringify(t));
      assert(/^مهمة:/.test(t[0].t.trim()) && /شجّع/.test(t[0].t) && /سارة/.test(t[0].t) && /فاضل اتنين للصندوق/.test(t[0].t), 'toast: ' + t[0].t);
      assert(/badge/.test(t[0].cls), 'not the slim pill: ' + t[0].cls);
      await a.waitForSelector('#toasts .toast.qtick.in', { timeout: 8000 }).catch(() => {});
      await H.shot(a, 'quests-show-tick');
      // the layout, on the toast itself and on a copy with a long quest's words: the words get the toast's width (two
      // lines at most, never cut on the first), «فاضل…» on its own line under them, all inside the toast
      const lay = await a.evaluate(() => {
        const t0 = document.querySelector('#toasts .toast.qtick');
        if (!t0) return null;
        const measure = (t) => {
          const box = (e) => e.getBoundingClientRect();
          const m = t.querySelector('.qt-m'), x = t.querySelector('.qt-x'), l = t.querySelector('.qt-l');
          const lh = parseFloat(getComputedStyle(m).lineHeight);
          return {
            xw: Math.round(box(x).width), tw: Math.round(box(t).width),
            lines: Math.round(box(m).height / lh), cut: m.scrollHeight > m.clientHeight + 1,
            under: box(l).top >= box(m).bottom - 1, inside: box(l).bottom <= box(t).bottom + 1 && box(m).top >= box(t).top - 1,
          };
        };
        const own = measure(t0);
        const c = t0.cloneNode(true);
        c.querySelector('.qt-x').textContent = 'شارك في النقاش برد على سؤال في مجلس الورد ٣ من «كتاب طويل الاسم شوية»';
        t0.parentNode.appendChild(c);
        const long = measure(c);
        c.remove();
        return { own, long };
      });
      assert(lay, 'no tick toast on screen');
      assert(!lay.own.cut && lay.own.lines === 1 && lay.own.under && lay.own.inside, 'the toast: ' + JSON.stringify(lay.own));
      assert(lay.long.lines === 2 && lay.long.xw >= 200 && lay.long.under && lay.long.inside, 'a long quest: ' + JSON.stringify(lay.long));
      // the row moves on: still the portion first, «١ من ٣»
      await until(a, 'row 1 of 3', () => /١ من ٣/.test(document.querySelector('.home .qrow .qr-n').textContent));
      return t[0].t.trim();
    });

    await step('No toast on load for quests already done', async () => {
      await a.reload({ waitUntil: 'load' });
      await a.waitForSelector('.shell #screen .home .qrow', { timeout: 20000 });
      await a.evaluate(() => {
        window.A.Goals && (window.A.Goals.off = true);
        window.A.G.QUEST_V2 = '2020-01-01';
      });
      await until(a, 'fresh and the set kept', () => window.A.D.fresh() && window.A.S.priv && window.A.S.priv.quests && window.A.Q.list()[1].done);
      await T(2500);
      const t = await ticks(a);
      assert(!t.length, 'toasted on load: ' + JSON.stringify(t));
    });

    await step('The second: «فاضل واحدة للصندوق»', async () => {
      await a.evaluate(async (bid) => {
        const { D, S, U } = window.A;
        const w = S.books.get(bid).wirds[0];
        await D.set(`notes/${D.newId()}`, { b: bid, page: w.from + 1, kind: 'hl', text: '', rect: { x: 0.1, y: 0.3, w: 0.5, h: 0.04 }, by: S.me, at: U.nowIso(), wid: w.id, likes: {}, replies: {} });
      }, ctx.bookId);
      await until(a, 'tick toast', () => window.__toasts.some((x) => /qtick/.test(x.cls)));
      const t = await ticks(a);
      assert(t.length === 1 && /فاضل واحدة للصندوق/.test(t[0].t), 'toast: ' + JSON.stringify(t));
      return t[0].t.trim();
    });

    await step('The last one: only «مهام النهارده خلصت», no tick; the row says «افتح الصندوق!»', async () => {
      await a.evaluate(() => (window.__toasts.length = 0));
      await a.evaluate(async (bid) => {
        const { D, U, S } = window.A;
        const w = S.books.get(bid).wirds[0];
        const pages = [];
        for (let p = w.from; p <= w.to; p++) pages.push(p);
        await D.saveProg(bid, (c) => ({ seen: U.rangesAdd(c.seen, pages), done: Object.assign({}, c.done, { [w.id]: U.nowIso() }) }));
      }, ctx.bookId);
      await until(a, 'all three', () => window.A.Q.core().every((x) => x.done));
      // the toast waits while a sheet is open (a level-up the portion brings): close it, as the member would
      await until(a, 'the all-three toast', () => {
        for (const sh of window.A.V.sheets.slice()) {
          (window.__closedSheets = window.__closedSheets || []).push(sh.el.getAttribute('aria-label'));
          sh.close();
        }
        return window.__toasts.some((x) => /مهام النهارده خلصت/.test(x.t));
      });
      await T(800);
      const t = await toasts(a);
      assert(!t.some((x) => /qtick/.test(x.cls)), 'a tick for the last one: ' + JSON.stringify(t));
      await until(a, 'row ready', () => !!document.querySelector('.home .qrow.ready[data-act="chest"]'));
      const r = await a.evaluate(() => ({ t: document.querySelector('.home .qrow .qr-t').textContent, next: !!document.querySelector('.home .qrow .qr-next') }));
      assert(/افتح الصندوق/.test(r.t) && !r.next, 'row: ' + JSON.stringify(r));
      return 'sheets closed first: ' + JSON.stringify(await a.evaluate(() => window.__closedSheets || []));
    });

    await step('The chest opens once: kept in my private doc and in chest:<me>; a saying of about forty', async () => {
      await until(a, 'recorded', () => !!((window.A.S.members.get(window.A.S.me) || {}).questDays || {})[window.A.U.today()]);
      // (the ready row's icon bounces: tap it from the page)
      await a.evaluate(() => document.querySelector('.home .qrow[data-act="chest"]').click());
      await a.waitForSelector('.celeb .wisdom');
      const w = await a.evaluate(() => ({ p: document.querySelector('.celeb .wisdom p').textContent, n: window.A.V.WISDOM.length, ok: window.A.V.WISDOM.every((x) => x.length === 4 && x.every((y) => typeof y === 'string' && y.trim())) }));
      assert(w.n >= 38 && w.n <= 50 && w.ok, 'sayings: ' + JSON.stringify(w));
      await closeAll(a);
      await until(a, 'priv.chestSeen', () => window.A.S.priv && window.A.S.priv.chestSeen === window.A.U.today());
      const r = await a.evaluate(() => ({ old: window.A.U.store.get('chest:' + window.A.S.me, ''), today: window.A.U.today(), row: document.querySelector('.home .qrow').className, act: document.querySelector('.home .qrow').dataset.act }));
      assert(r.old === r.today, 'chest:<me> not written: ' + JSON.stringify(r));
      assert(/opened/.test(r.row) && r.act === 'quests', 'row after: ' + JSON.stringify(r));
      return w.p;
    });

    await step('My other phone: the chest is already open there (no «افتح الصندوق!»)', async () => {
      const A2 = await H.newUser(browser, env, 'sa@test.local', VP);
      a2 = A2.page;
      await a2.waitForSelector('.shell #screen .home .qrow', { timeout: 20000 });
      await until(a2, 'opened on this phone too', () => !!document.querySelector('.home .qrow.opened'));
      const r = await a2.evaluate(() => ({ store: window.A.U.store.get('chest:' + window.A.S.me, ''), act: document.querySelector('.home .qrow').dataset.act, t: document.querySelector('.home .qrow').textContent }));
      assert(!r.store && r.act === 'quests' && /الصندوق اتفتح/.test(r.t), 'second phone: ' + JSON.stringify(r));
      await a2.evaluate(() => window.A.V.actions.quests());
      await a2.waitForSelector('.sheet .quests .chest.opened[disabled]');
      await closeAll(a2);
    });

    await step('Older apps\' mark: chest:<me> still counts, but only for its own circle', async () => {
      const r = await a.evaluate((cid) => {
        const { S, U, Q } = window.A;
        const keep = S.priv; // (the doc as it came may be frozen: a copy without the mark stands in)
        const k0 = U.store.get('chestC:' + S.me, null);
        S.priv = Object.assign({}, keep, { chestSeen: null });
        const out = {};
        U.store.set('chest:' + S.me, U.today());
        U.store.del('chestC:' + S.me);
        out.oldApp = Q.chestOpened();
        U.store.set('chestC:' + S.me, 'another-circle');
        out.otherCircle = Q.chestOpened();
        U.store.set('chestC:' + S.me, cid);
        out.thisCircle = Q.chestOpened();
        U.store.set('chest:' + S.me, '2020-01-01');
        out.oldDay = Q.chestOpened();
        S.priv = keep;
        U.store.set('chest:' + S.me, U.today());
        U.store.set('chestC:' + S.me, k0);
        return out;
      }, ctx.cid);
      assert(r.oldApp && !r.otherCircle && r.thisCircle && !r.oldDay, JSON.stringify(r));
    });

    await step('The bonus done after the chest: «+٢٠ XP مكافأة», once', async () => {
      await a.evaluate(() => (window.__toasts.length = 0));
      await a.evaluate(async () => {
        const { D, U } = window.A;
        await D.privUpdate((c) => Object.assign(c, { focus: Object.assign({}, c.focus, { [U.today()]: { secs: 16 * 60 } }) }));
      });
      await until(a, 'bonus done', () => window.A.Q.bonus() && window.A.Q.bonus().done);
      await until(a, 'xp toast', () => window.__toasts.some((x) => /\bxp\b/.test(x.cls)));
      const t = (await toasts(a)).filter((x) => /\bxp\b/.test(x.cls));
      assert(t.length === 1 && /\+٢٠ XP/.test(t[0].t) && /مكافأة/.test(t[0].t), 'toast: ' + JSON.stringify(t));
      assert(!(await ticks(a)).length, 'a tick too');
      // a render later: nothing more
      await a.evaluate(() => window.A.V.render());
      await T(800);
      assert((await toasts(a)).filter((x) => /\bxp\b/.test(x.cls)).length === 1, 'twice');
      return t[0].t.trim();
    });

    await step('The chest\'s freeze at the cap reads +15 XP', async () => {
      await a.evaluate(() => {
        const { Q, V } = window.A;
        window.__keepChest = Q.chest;
        Q.chest = () => ({ reward: 'fz', fzXp: true, bonus: false, big: false });
        V.actions.chest();
      });
      await a.waitForSelector('.celeb .xp-lines .fz-xp');
      const t = await a.textContent('.celeb .xp-lines');
      await a.evaluate(() => (window.A.Q.chest = window.__keepChest));
      await closeAll(a);
      assert(/\+١٥ XP/.test(t) && !/لو فوّت يوم، سلسلتك محمية/.test(t) && /حمايتين/.test(t), 'chest: ' + t);
      return t.replace(/\s+/g, ' ');
    });

    await step('From G.CHEST_V2 a chest freeze at the cap is +15 XP in game.js; past days keep the old rule', async () => {
      // 40 reading days in a row with all quests done: two freezes earned by day 14, then chest freezes find the cap
      await a.evaluate(async () => {
        const { D, U } = window.A;
        const days = {}, qd = {};
        for (let i = 0; i < 40; i++) {
          const d = U.addDays(U.today(), -i);
          days[d] = 5;
          qd[d] = { b: 0 };
        }
        await D.updateMe((m) => ({ days: Object.assign({}, m.days, days), questDays: Object.assign({}, m.questDays, qd) }));
      });
      await until(a, 'days saved', () => Object.keys((window.A.S.members.get(window.A.S.me) || {}).days || {}).length >= 40);
      const r = await a.evaluate(() => {
        const { G, S, U } = window.A;
        const keep = G.CHEST_V2;
        const at = (v) => {
          G.CHEST_V2 = v;
          S.ver = (S.ver || 0) + 1;
          const s = G.of(S.me);
          return { xp: s.xp, fz: s.freezes, conv: s.fzXp.size, gifts: [...s.freezeGifts].length };
        };
        const never = at('2099-01-01');
        const real = at(keep);
        const now = at('2020-01-01');
        G.CHEST_V2 = keep;
        S.ver = (S.ver || 0) + 1;
        const fzDays = Object.keys(S.members.get(S.me).questDays).filter((d) => G.chestReward(S.me, d) === 'fz').length;
        return { keep, never, real, now, fzDays, today: U.today() };
      });
      assert(r.keep === '2026-12-04', 'CHEST_V2 ' + r.keep);
      // the real date is not past yet on this machine's days before it: nothing changes
      if (r.today < r.keep) assert(r.real.xp === r.never.xp && !r.real.conv, 'past XP changed: ' + JSON.stringify(r));
      assert(r.fzDays >= 1 && r.now.conv >= 1, 'no freeze at the cap in 40 days: ' + JSON.stringify(r));
      assert(r.now.xp === r.never.xp + 15 * r.now.conv, 'XP: ' + JSON.stringify(r));
      assert(r.now.fz === 2 && r.never.fz === 2, 'freezes: ' + JSON.stringify(r));
      return `${r.now.conv} of ${r.fzDays} chest freezes at the cap → +${15 * r.now.conv} XP`;
    });

    await step('English and فصحى words; no console errors', async () => {
      await a.evaluate(async () => {
        const { D, U, S } = window.A;
        // a fresh set with nothing done, to see the next-quest line (and today not recorded: a recorded day shows every quest done)
        // the set first, then this phone's memory of quests seen done (a quest seen done stays done), then the day's
        // record; again until it holds (a render in between may record the day again from what it saw before)
        const bid = [...S.books.keys()][0];
        const w = S.books.get(bid).wirds[1];
        const set = { d: U.today(), list: [{ k: 'read', n: 500 }, { k: 'talk' }, { k: 'askW', b: bid, w: w.id }, { k: 'more', n: 30, bonus: 1 }], swap: 0 };
        for (let i = 0; i < 20; i++) {
          await D.privUpdate((c) => Object.assign(c, { questOk: null, quests: set }));
          window.A.Q._t.forget();
          await D.updateMe((m) => { const all = Object.assign({}, m.questDays || {}); delete all[U.today()]; return { questDays: all }; });
          window.A.Q._t.forget();
          await new Promise((r) => setTimeout(r, 200));
          const rec = ((S.members.get(S.me) || {}).questDays || {})[U.today()];
          if (!rec && S.priv.quests && S.priv.quests.list[0].n === 500 && !window.A.Q.list()[0].done) break;
        }
        window.A.L.set('en');
        window.A.V.render();
      });
      await until(a, 'English next line', () => /^Read 500 pages/.test(((document.querySelector('.home .qrow .qr-next') || {}).textContent) || ''));
      const en = await a.textContent('.home .qrow .qr-next');
      await a.evaluate(() => (window.A.L.set('ar'), window.A.V.render()));
      await until(a, 'فصحى next line', () => /^اقرأ ٥٠٠/.test(((document.querySelector('.home .qrow .qr-next') || {}).textContent) || ''));
      const ar = await a.textContent('.home .qrow .qr-next');
      await a.evaluate(() => (window.A.L.set('eg'), window.A.V.render()));
      const errs = [...(a.__errors || []), ...(b.__errors || []), ...((a2 && a2.__errors) || [])].filter((e) => !/favicon|fonts|404/.test(e));
      assert(!errs.length, errs.slice(0, 4).join('\n'));
      return `${en} | ${ar}`;
    });
  } finally {
    await browser.close();
    await env.stop();
    const fail = results.filter((r) => r === 'FAIL').length;
    console.log(`\n==== ${results.length - fail} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
