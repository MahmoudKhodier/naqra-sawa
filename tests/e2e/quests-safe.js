#!/usr/bin/env node
/*
 * Round 43, part «safe»: my private doc (data/users/<me>/priv) is merged on the server, so a phone that has not caught
 * up never erases private notes, bookmarks, «وقفت هنا» or quests another device wrote (RPC my_doc_merge; without it
 * the whole doc is written, as before); the day's quests are saved only from fresh data (a phone opening on its cache
 * shows a set without saving it, and takes the server's set when there is one); a failed first save is tried again;
 * a swap that can't be saved is taken back with the usual «not saved» message.
 *
 *   node tests/e2e/quests-safe.js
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
const QUERY = /\/rest\/v1\/__query/;
const MY_RPC = '**/rest/v1/rpc/my_doc_merge';
const SIG = 'public.my_doc_merge(uuid, text, text, jsonb, jsonb, jsonb)';
// the same JSON whatever the key order (jsonb keeps keys in its own order)
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((y) => [y, x[y]])) : x));
const down = (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"message":"down"}' });
// a docs write refused by the fake's one query endpoint (reads go on)
const docsWriteDown = async (r) => {
  let q = null;
  try {
    q = JSON.parse(r.request().postData() || 'null');
  } catch (e) {}
  return q && q.table === 'docs' && q.method !== 'select' ? down(r) : r.continue().catch(() => {});
};
const setup = (p) =>
  p.evaluate(() => {
    window.A.Goals && (window.A.Goals.off = true);
    window.__toasts = [];
    const t = window.A.U.toast;
    window.A.U.toast = (h, k) => (window.__toasts.push(String(h)), t(h, k));
  });

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, ctx, me, cid, bookId;
  const privRow = async () => ((await env.fake.sql("select data from public.docs where circle_id = $1 and col = $2 and id = 'priv' and not deleted", [cid, 'data/users/' + me]))[0] || {}).data || {};
  const setServerQuests = (q) => env.fake.sql("update public.docs set data = jsonb_set(data, '{quests}', $3::jsonb) where circle_id = $1 and col = $2 and id = 'priv'", [cid, 'data/users/' + me, JSON.stringify(q)]);
  const errs = [];
  // the server's row (not the phone's optimistic copy) until fn(row) holds
  const untilRow = async (what, fn, ms) => {
    const t0 = Date.now();
    for (;;) {
      const r = await privRow();
      if (fn(r)) return r;
      if (Date.now() - t0 > ms) throw new Error('timed out waiting for: ' + what + ' — ' + JSON.stringify(r.quests));
      await T(200);
    }
  };
  try {
    await step('A member and a book', async () => {
      const A = await H.newUser(browser, env, 'qs@test.local', { viewport: { width: 390, height: 844 } });
      a = A.page;
      ctx = A.context;
      await a.fill('#cn-name', 'حلقة الأمان');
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
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      me = await a.evaluate(() => window.A.S.me);
      await setup(a);
      // today's quests saved once everything is in
      await until(a, "today's set saved", () => !!(window.A.S.priv && window.A.S.priv.quests && window.A.S.priv.quests.d === window.A.U.today()), null, 15000);
      return 'quests ' + (await privRow()).quests.list.map((x) => x.k).join(',');
    });

    await step('Two devices: private notes, bookmarks and «وقفت هنا» from one survive a save from the other that has not caught up', async () => {
      // a known start on the laptop: a private note n0, a bookmark on p. 2
      await a.evaluate(async (b) => {
        const { D, U } = window.A;
        await D.privUpdate((c) => Object.assign(c, { notes: Object.assign({}, c.notes, { n0: { b, page: 2, kind: 'note', text: 'قديمة', at: U.nowIso() } }) }));
        await window.A.V.toggleMark(b, 2, true);
      }, bookId);
      await T(600);
      // the phone: the same member, opened now, never hears the live channel afterwards
      const p2 = H.attachErrors(await ctx.newPage());
      await p2.routeWebSocket(/realtime/, () => {});
      await p2.goto(env.siteUrl, { waitUntil: 'load' });
      await p2.waitForSelector('.shell #screen .home', { timeout: 20000 });
      await until(p2, 'p2 has my private doc', () => window.A.D.privReady() && !!(window.A.S.priv.notes || {}).n0, null, 15000);
      // the laptop writes a new private note, a bookmark on p. 5 and its place
      await a.evaluate(async (b) => {
        const { D, U } = window.A;
        await D.privUpdate((c) => Object.assign(c, { notes: Object.assign({}, c.notes, { n1: { b, page: 5, kind: 'note', text: 'من اللابتوب', at: U.nowIso() } }) }));
        await window.A.V.toggleMark(b, 5, true);
        await D.privUpdate((c) => Object.assign(c, { place: Object.assign({}, c.place, { [b]: { p: 5, y: 0.4, manual: 1 } }) }));
      }, bookId);
      await T(800);
      const st2 = await p2.evaluate(() => window.A.S.priv);
      assert(!(st2.notes || {}).n1 && !((st2.marks || {})[bookId] || {})[5], 'the phone heard it (not a stale device): ' + JSON.stringify(st2));
      // the stale phone: a bookmark on p. 7, deletes note n0 (the way «امسح» does), takes the bookmark on p. 2 away
      await p2.evaluate(async (b) => {
        const { D } = window.A;
        await window.A.V.toggleMark(b, 7, true);
        await D.privUpdate((c) => {
          const notes = Object.assign({}, c.notes);
          delete notes.n0;
          return Object.assign(c, { notes });
        });
        await window.A.V.toggleMark(b, 2, true);
      }, bookId);
      const r = await privRow();
      assert(r.notes && r.notes.n1 && !r.notes.n0, 'notes on the server: ' + JSON.stringify(Object.keys(r.notes || {})) + ' (want n1 only)');
      const m = (r.marks || {})[bookId] || {};
      assert(m[5] && m[7] && !m[2], 'bookmarks on the server: ' + JSON.stringify(Object.keys(m)) + ' (want 5, 7)');
      assert(r.place && r.place[bookId] && r.place[bookId].p === 5, 'the laptop\'s place: ' + JSON.stringify(r.place));
      assert(r.quests && r.quests.d, 'the quests stayed: ' + JSON.stringify(r.quests));
      const loc = await p2.evaluate(() => window.A.S.priv);
      assert(loc.notes.n1 && ((loc.marks || {})[bookId] || {})[5], 'the phone now has the server\'s copy: ' + JSON.stringify(loc));
      errs.push(...p2.__errors);
      await p2.close();
      return `notes ${Object.keys(r.notes)}, marks ${Object.keys(m)}`;
    });

    await step('A database without the migration: the RPC is missing, the whole doc is written as before', async () => {
      await env.fake.sql(`alter function ${SIG} rename to my_doc_merge_off`);
      try {
        await a.evaluate(async (b) => {
          const { D, U } = window.A;
          await D.privUpdate((c) => Object.assign(c, { notes: Object.assign({}, c.notes, { n2: { b, page: 6, kind: 'note', text: 'من غير RPC', at: U.nowIso() } }) }));
        }, bookId);
        const r = await privRow();
        assert(r.notes && r.notes.n1 && r.notes.n2 && ((r.marks || {})[bookId] || {})[7], 'without my_doc_merge: ' + JSON.stringify(r));
      } finally {
        await env.fake.sql('alter function public.my_doc_merge_off(uuid, text, text, jsonb, jsonb, jsonb) rename to my_doc_merge');
      }
      // the next start of the app uses the RPC again (noMyRpc is per session)
      return 'whole write';
    });

    let c2;
    // reopen the same member on a slow network: the cache shows at once, the first refresh takes `ms`
    const reopen = async (ms) => {
      const prev = c2 || a;
      // the cache on this phone holds the set of a day gone by: no today's set. readOnly keeps the open page from
      // saving a new one meanwhile.
      await prev.evaluate(async () => {
        const { D, S } = window.A;
        S.readOnly = true;
        await D.privUpdate((c) => Object.assign(c, { quests: { d: '2000-01-01', swap: 0, list: [{ k: 'talk' }] } }));
      });
      await T(2500);
      errs.push(...prev.__errors);
      await prev.close();
      const p = H.attachErrors(await ctx.newPage());
      await p.route(QUERY, async (r) => {
        let q = null;
        try {
          q = JSON.parse(r.request().postData() || 'null');
        } catch (e) {}
        if (q && q.table === 'docs' && q.method === 'select') await T(ms);
        return r.continue().catch(() => {});
      });
      await p.goto(env.siteUrl, { waitUntil: 'load' });
      await p.waitForSelector('.shell #screen .home', { timeout: 20000 });
      await setup(p);
      c2 = p;
      return p;
    };

    await step('Opening on the cache: the day\'s set shows but is not saved before the first refresh; then it is', async () => {
      const p = await reopen(6000);
      await T(2500);
      const early = await p.evaluate(() => ({ fresh: window.A.D.fresh(), ready: window.A.D.privReady(), st: window.A.Q.state(), today: window.A.U.today(), row: !!document.querySelector('.qrow') }));
      assert(!early.fresh && !early.ready, 'already fresh: ' + JSON.stringify(early));
      assert(early.st.d === early.today && early.st.list.length >= 3, 'a set shows: ' + JSON.stringify(early.st));
      const r0 = await privRow();
      assert(r0.quests && r0.quests.d === '2000-01-01', 'saved from the cache: ' + JSON.stringify(r0.quests));
      await until(p, 'fresh', () => window.A.D.privReady(), null, 20000);
      await until(p, 'saved after the refresh', () => !!(window.A.S.priv.quests && window.A.S.priv.quests.d === window.A.U.today()), null, 10000);
      // the phone's copy shows it before the server has it
      const r1 = await untilRow('saved on the server', (x) => x.quests && x.quests.d === early.today, 10000);
      const shown = await p.evaluate(() => window.A.Q.state());
      assert(r1.quests.d === early.today && canon(r1.quests.list) === canon(shown.list), 'server vs shown: ' + JSON.stringify([r1.quests, shown]));
      return r1.quests.list.map((x) => x.k).join(',');
    });

    await step('Opening on the cache while another phone already saved today\'s set: that set is used, nothing is written over it', async () => {
      const today = await c2.evaluate(() => window.A.U.today());
      const p = await reopen(6000);
      // meanwhile another phone of mine saved today's set
      const Y = { d: today, swap: 0, list: [{ k: 'read', n: 7 }, { k: 'talk' }, { k: 'askW' }, { k: 'focus', m: 15, bonus: 1 }] };
      await setServerQuests(Y);
      await T(2500);
      const early = await p.evaluate(() => ({ fresh: window.A.D.fresh(), st: window.A.Q.state() }));
      assert(!early.fresh && early.st.d === today, 'before the refresh: ' + JSON.stringify(early));
      assert(canon((await privRow()).quests) === canon(Y), 'written over before the refresh: ' + JSON.stringify((await privRow()).quests));
      await until(p, 'fresh', () => window.A.D.privReady(), null, 20000);
      await T(1500);
      const st = await p.evaluate(() => window.A.Q.state());
      assert(canon(st.list) === canon(Y.list) && st.swap === 0, 'the server\'s set is not the one shown: ' + JSON.stringify(st));
      assert(canon((await privRow()).quests) === canon(Y), 'written over after the refresh: ' + JSON.stringify((await privRow()).quests));
      const txt = await p.evaluate(() => window.A.Q.list().map((x) => x.id).join(','));
      return txt;
    });

    await step('A first save that fails is tried again on a later render, and when back online', async () => {
      const p = c2;
      await p.unroute(QUERY);
      const n0 = p.__errors.length;
      for (const [k, how] of [[1, 'render'], [2, 'online']]) {
        // a new day on this phone (the same set rules), the save refused
        await p.route(MY_RPC, down);
        await p.route(QUERY, docsWriteDown);
        await p.evaluate(() => (window.__toasts = []));
        const day = await p.evaluate((k) => {
          const { U } = window.A;
          window.__today0 = window.__today0 || U.today;
          const d = U.addDays(window.__today0(), k);
          U.today = () => d;
          window.A.V.render();
          return d;
        }, k);
        await until(p, 'the save failed', (d) => window.A.Q.state().d === d && !!window.__toasts.length, day, 10000).catch(() => {});
        await T(1500);
        const shown = await p.evaluate(() => window.A.Q.state());
        assert(shown.d === day, 'shown: ' + JSON.stringify(shown));
        assert((await privRow()).quests.d !== day, 'saved though refused');
        await p.unroute(MY_RPC, down);
        await p.unroute(QUERY, docsWriteDown);
        if (how === 'online') {
          await T(500);
          await p.evaluate(() => window.dispatchEvent(new Event('online')));
          await untilRow('saved once online', (r) => r.quests && r.quests.d === day, 8000);
        } else await untilRow('saved on a later render', (r) => r.quests && r.quests.d === day, 25000);
        const r = await privRow();
        assert(r.quests.d === day && canon(r.quests.list) === canon(shown.list), `after ${how}: ` + JSON.stringify(r.quests));
      }
      p.__errors.splice(n0); // the refused writes
      return 'retried';
    });

    await step('A swap whose save fails is taken back (not used up) with the usual message; then it works', async () => {
      const p = c2;
      const before = await p.evaluate(() => window.A.Q.state());
      assert(!before.swap, 'already swapped: ' + JSON.stringify(before));
      const n0 = p.__errors.length;
      await p.route(MY_RPC, down);
      await p.route(QUERY, docsWriteDown);
      await p.evaluate(() => (window.__toasts = []));
      await p.evaluate(() => window.A.V.actions.quests());
      await p.waitForSelector('.sheet .qlist [data-act="quest-swap"][data-i="2"]', { timeout: 10000 });
      await p.click('.sheet .qlist [data-act="quest-swap"][data-i="2"]');
      await until(p, 'taken back', (l) => { const s = window.A.Q.state(); return !s.swap && JSON.stringify(s.list) === l; }, JSON.stringify(before.list), 10000);
      const toasts = await p.evaluate(() => window.__toasts.join(' | '));
      assert(/ماتحفظش/.test(toasts), 'no «not saved» message: ' + toasts);
      assert(!(await privRow()).quests.swap, 'the swap reached the server');
      await p.unroute(MY_RPC, down);
      await p.unroute(QUERY, docsWriteDown);
      p.__errors.splice(n0);
      // the sheet re-drew with the swap still there; it works now
      await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
      await T(300);
      await p.evaluate(() => window.A.V.actions.quests());
      await p.waitForSelector('.sheet .qlist [data-act="quest-swap"][data-i="2"]', { timeout: 10000 });
      await p.click('.sheet .qlist [data-act="quest-swap"][data-i="2"]');
      await until(p, 'swapped', () => window.A.Q.state().swap === 1, null, 10000);
      await T(800);
      const r = await privRow();
      const after = await p.evaluate(() => window.A.Q.state());
      assert(r.quests.swap === 1 && canon(r.quests.list) === canon(after.list) && after.list[2].k !== before.list[2].k, 'after the swap: ' + JSON.stringify([r.quests, before.list[2]]));
      return `${before.list[2].k} → ${after.list[2].k}`;
    });

    await step('Background saves (a done mark, the chest) stay quiet and slow down while they fail; a done mark never writes the set back', async () => {
      const p = c2;
      const n0 = p.__errors.length;
      const day = await p.evaluate(() => window.A.U.today());
      // a set with nothing done, kept on the server and here
      const set = { d: day, swap: 0, list: [{ k: 'read', n: 1 }, { k: 'talk' }, { k: 'askW' }, { k: 'focus', m: 15, bonus: 1 }] };
      await p.evaluate(async (set) => {
        const { D } = window.A;
        await D.privUpdate((c) => Object.assign(c, { questOk: null, quests: set }));
        window.A.Q._t.forget();
      }, set);
      await untilRow('the set kept', (r) => r.quests && r.quests.d === day && r.quests.list[0].n === 1);
      let calls = 0;
      const count = (r) => (calls++, down(r));
      await p.route(MY_RPC, count);
      await p.route(QUERY, docsWriteDown);
      await p.evaluate(() => (window.__toasts = []));
      // the reading quest gets done (pages today), its done mark can't be saved
      await p.evaluate(() => window.A.D.addPagesToday(2, 60, window.A.U.today()));
      await until(p, 'done', () => window.A.Q.list()[0].done, null, 10000);
      await T(6000);
      const c1 = calls;
      const toasts = await p.evaluate(() => window.__toasts.join(' | '));
      assert(c1 >= 1 && c1 <= 3, 'saves tried in 6 s: ' + c1);
      assert(!/ماتحفظش|Not saved/.test(toasts), 'a toast for a save nobody asked for: ' + toasts);
      // the chest, opened while saves fail: kept to save later
      await p.evaluate(() => window.A.Q.openChest());
      await T(1000);
      assert((await privRow()).chestSeen !== day, 'chest saved though refused');
      // meanwhile another phone swapped (this phone doesn't know): the done mark must not write the old set back
      const other = Object.assign({}, set, { swap: 1, list: [set.list[0], set.list[1], { k: 'hlW' }, set.list[3]] });
      await setServerQuests(other);
      await p.unroute(MY_RPC, count);
      await p.unroute(QUERY, docsWriteDown);
      await p.evaluate(() => window.dispatchEvent(new Event('online')));
      const r = await untilRow('done mark and chest saved once online', (x) => ((x.questOk || {})[day] || {})[0] === 'read::' && x.chestSeen === day, 15000);
      assert(r.quests.swap === 1 && r.quests.list[2].k === 'hlW', 'the other phone\'s swap undone: ' + JSON.stringify(r.quests));
      p.__errors.splice(n0);
      return `${c1} tries in 6 s, no toast; saved once online; the swap kept`;
    });

    await step('A slow chest save that fails is kept and saved later; the day\'s record failing is quiet and slow; a new day during a catch-up still saves', async () => {
      const p = c2;
      const n0 = p.__errors.length;
      const day = await p.evaluate(() => window.A.U.today());
      // the chest: the save is slow and then fails; renders meanwhile see the phone's own copy
      await p.evaluate(() => { window.A.U.store.set('chestP:' + window.A.S.me, ''); });
      await p.evaluate(async () => window.A.D.privUpdate((c) => Object.assign(c, { chestSeen: null })));
      const slowDown = async (r) => { await T(1600); return down(r); };
      await p.route(MY_RPC, slowDown);
      await p.evaluate(() => window.A.Q.openChest());
      for (let i = 0; i < 6; i++) { await T(300); await p.evaluate(() => (window.A.Q.list(), window.A.V.render())); }
      await T(800);
      const pend = await p.evaluate(() => window.A.U.store.get('chestP:' + window.A.S.me, ''));
      assert(pend && pend.endsWith('|' + day), 'the chest\'s pending save went: ' + JSON.stringify(pend));
      await p.unroute(MY_RPC, slowDown);
      await p.evaluate(() => window.dispatchEvent(new Event('online')));
      await untilRow('chest saved once back', (x) => x.chestSeen === day, 15000);

      // the day's record: all three done, its save refused: quiet, not every frame
      const calls = await p.evaluate(async () => {
        const { D, U, Q } = window.A;
        // refused from here on (the day's record goes through D.updateMe); the test's own writes use the real one
        const real = (window.__up = D.updateMe);
        window.__upN = 0;
        D.updateMe = () => (window.__upN++, Promise.reject(new Error('down')));
        await real((m) => { const all = Object.assign({}, m.questDays || {}); delete all[U.today()]; return { questDays: all }; });
        for (let i = 0; i < 60 && ((window.A.S.members.get(window.A.S.me) || {}).questDays || {})[U.today()]; i++) await new Promise((r) => setTimeout(r, 100));
        const st = Q.state();
        const keys = Q.keys();
        window.__upN = 0;
        window.__toasts = [];
        await D.privUpdate((c) => Object.assign(c, { questOk: { [st.d]: { 0: keys[0].split("|")[0], 1: keys[1].split("|")[0], 2: keys[2].split("|")[0] } } }));
        for (let i = 0; i < 40; i++) { window.A.V.render(); await new Promise((r) => setTimeout(r, 50)); }
        await new Promise((r) => setTimeout(r, 1000));
        const n = window.__upN;
        D.updateMe = window.__up;
        return { n, toasts: window.__toasts.join(' | '), dbg: { core: Q.core().map((x) => x.done), rec: ((window.A.S.members.get(window.A.S.me) || {}).questDays || {})[U.today()], ok: window.A.S.priv.questOk, keys } };
      });
      assert(calls.n >= 1 && calls.n <= 2, 'the day\'s record tried: ' + calls.n + ' ' + JSON.stringify(calls.dbg));
      assert(!/ماتحفظش|Not saved/.test(calls.toasts), 'toast: ' + calls.toasts);
      await p.evaluate(() => window.dispatchEvent(new Event('online')));
      await until(p, 'the day recorded once back', () => !!((window.A.S.members.get(window.A.S.me) || {}).questDays || {})[window.A.U.today()], null, 15000);

      // a new day while a catch-up from the server is still on its way: the new day's set is still saved
      await p.route(QUERY, async (r) => {
        let q = null;
        try { q = JSON.parse(r.request().postData() || 'null'); } catch (e) {}
        if (q && q.table === 'docs' && q.method === 'select') await T(2500);
        return r.continue().catch(() => {});
      });
      const next = await p.evaluate(async () => {
        const { U, P, V } = window.A;
        P.resync();
        await new Promise((r) => setTimeout(r, 400));
        const d = U.addDays(U.today(), 1);
        U.today = () => d;
        V.render();
        return d;
      });
      await T(500);
      await p.unroute(QUERY);
      await untilRow('the new day\'s set saved', (x) => x.quests && x.quests.d === next, 20000);
      p.__errors.splice(n0);
      return 'chest kept and saved; record tried ' + calls.n + '×, no toast; new day saved';
    });

    await step('No errors in the console', async () => {
      // the 503s are the saves this test refused on purpose
      const all = [...errs, ...((c2 && c2.__errors) || [])].filter((e) => !/favicon|fonts|404/.test(e) && !/status of 503/.test(e));
      assert(!all.length, all.slice(0, 4).join('\n'));
    });
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
    const fail = results.filter((r) => r === 'FAIL').length;
    console.log(`\n==== ${results.length - fail} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
