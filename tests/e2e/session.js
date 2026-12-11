#!/usr/bin/env node
/*
 * Round 51: «جلسة الكتاب» (site/js/session.js, supabase/migrations/20261205000000_sessions_guard.sql).
 * An owner (a planner) and a plain member whose "phone" is the APK (a stand-in LocalNotifications, as native.js).
 * Covers: a member who can't plan sees no «＋ جلسة» (nor the book's ⋯ item, and the database refuses one); the planner
 * makes one from «المجلس» (the sheet, the voice room link by default); the card in the stream and with the book
 * filter (another book's filter hides it); the member says «جاي» (the reminder 15 minutes before) and the faces; the
 * book page's line (the day before / the day); Today's row on the day; an edit moving it (the reminder rescheduled,
 * the answers kept); «مش هقدر» (the reminder off); cancel (the reminder off, the cancelled card); news and inbox lines
 * (none for an answer); notes63 B3 «اقترح ميعاد تاني» (a member suggests, a planner picks: grouped, the inbox line,
 * the edit sheet filled in, a move clears them); export lines (text and backup, no link). Pictures of the card, the sheet, Today's row and the
 * book page line, phone upright light and dark and one laptop.
 *
 *   node tests/e2e/session.js     (pictures in tests/e2e/shots/session, or SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'session');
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
async function until(p, what, fn, arg, timeout = 15000) {
  try {
    await p.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    let extra = '';
    try {
      extra = ' | screen: ' + (await p.evaluate(() => (document.querySelector('#screen') || document.body).innerText.replace(/\s+/g, ' ').slice(0, 300)));
    } catch (x) {}
    throw new Error('timed out waiting for: ' + what + extra);
  }
}
const closeAll = async (p) => {
  await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
  await T(300);
};
async function pic(p, name) {
  fs.mkdirSync(OUT, { recursive: true });
  await p.screenshot({ path: path.join(OUT, name + '.png') });
}
async function setTheme(p, t) {
  await p.evaluate((t) => {
    window.A.U.store.set('theme', t);
    window.A.V.applyTheme();
    window.A.V.render();
  }, t);
  await T(400);
}
const sql = (env, q, args) => env.fake.sql(q, args || []);
// the session's row on the server, once `ok(row)` holds (a write may still be on its way)
async function serverRow(env, id, ok, what) {
  const t0 = Date.now();
  for (;;) {
    const r = await sql(env, "select data from public.docs where col = 'sessions' and id = $1", [id]);
    const row = r[0] && r[0].data;
    if (row && ok(row)) return row;
    if (Date.now() - t0 > 10000) throw new Error(`server row (${what}): ${JSON.stringify(row)}`);
    await T(150);
  }
}
const majlis = async (p, bid) => {
  await closeAll(p);
  await p.evaluate((b) => (b ? window.A.V.openMajlis(b) : window.A.V.go('circle', { seg: 'chat' })), bid || null);
  await p.waitForSelector('.seg-chat [data-send]');
  await T(300);
};
// «جلسة جديدة» lives in the circle's ⋯ (climb 52; it was «＋ جلسة» above the chat): is it there (the menu closes again)
const hasNew = async (p) => {
  await p.click('.circle-head [data-act="circle-more"]');
  await p.waitForSelector('.menu-sheet');
  const has = !!(await p.$('.menu-sheet .mi.sess-new'));
  await closeAll(p);
  return has;
};
const tapNew = async (p) => {
  await p.click('.circle-head [data-act="circle-more"]');
  await p.waitForSelector('.menu-sheet .mi.sess-new');
  await p.click('.menu-sheet .mi.sess-new');
};
const sess = (p) => p.evaluate(() => [...window.A.S.sessions.values()].map((s) => JSON.parse(JSON.stringify(s))));
// the stand-in APK: LocalNotifications logs its calls (native.js's pattern), no inbox plugin (no ask sheet)
function nativeStub() {
  window.__calls = [];
  const log = (method, arg) => window.__calls.push({ method, arg: arg === undefined ? null : JSON.parse(JSON.stringify(arg)) });
  const noop = () => new Proxy({}, { get: (t, m) => (m === 'then' ? undefined : async () => ({})) });
  window.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    Plugins: {
      SystemUi: noop(),
      KeepAwake: noop(),
      Widget: noop(),
      LocalNotifications: {
        // window.__perm: what the phone answers ('granted' unless a step refuses it)
        requestPermissions: async () => (log('requestPermissions'), { display: window.__perm || 'granted' }),
        checkPermissions: async () => ({ display: window.__perm || 'granted' }),
        cancel: async (o) => log('cancel', o),
        schedule: async (o) => (log('schedule', o), { notifications: [] }),
      },
    },
  };
}
const calls = (p) => p.evaluate(() => window.__calls.slice());
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()).join(' | '));
const clearToasts = (p) => p.evaluate(() => { const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
const sessCalls = async (p) => (await calls(p)).filter((c) => (c.arg && c.arg.notifications ? c.arg.notifications : []).some((n) => n.id >= 50000));
// a time later today in the phone's time (a little over an hour on; never past 23:59)
const laterToday = (p) =>
  p.evaluate(() => {
    const d = new Date(Date.now() + 70 * 60e3);
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const t = d.getDate() !== now.getDate() ? '23:59' : `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return { day: window.A.U.today(), time: t };
  });

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bid, bid2, cid, uidA, uidB, sid;
  const vp = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  const VOICE = 'https://discord.gg/naqra-room';
  try {
    await step('Owner and a member (the APK), a book with a plan, a voice room', async () => {
      const A = await H.newUser(browser, env, 'sa@test.local', vp);
      a = A.page;
      await a.fill('#cn-name', 'حلقة الجلسات');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'محمود');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '4');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      bid = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      cid = await a.evaluate(() => window.A.P.circle().id);
      uidA = await a.evaluate(() => window.A.S.me);
      // a second book (straight into the database, as another app would)
      bid2 = 'bk2sess';
      await sql(env, `insert into public.docs (circle_id, col, id, data) values ($1, 'books', $2, jsonb_build_object('title', 'كتاب تاني', 'author', 'حد', 'pages', 120, 'addedBy', $3::text, 'addedAt', now()::text, 'status', 'reading'))`, [cid, bid2, uidA]);
      await a.evaluate(async (url) => {
        const { D, S, V } = window.A;
        await D.set('meta/circle', Object.assign({}, V.clean(S.circle), { voice: { url, name: 'قعدة الخميس' } }));
      }, VOICE);
      const code = (await sql(env, 'select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const ctx = await H.newContext(browser, vp);
      await ctx.addInitScript(nativeStub);
      const B = await H.newUser(browser, env, 'sb@test.local', Object.assign({ context: ctx, url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, vp));
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      assert(await b.evaluate(() => window.A.P.native === true), 'B is not the APK');
      await until(a, 'two members', () => window.A.S.members.size === 2);
      await until(b, 'both books and the room', ([x, y]) => window.A.S.books.has(x) && window.A.S.books.has(y) && !!window.A.V.voice(), [bid, bid2]);
      for (const p of [a, b]) await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      uidB = await b.evaluate(() => window.A.S.me);
      return `book ${bid}`;
    });

    await step('A member who can\'t plan sees no «＋ جلسة» (stream, filter, book ⋯), and the database refuses one', async () => {
      await majlis(b);
      assert(!(await hasNew(b)), '«جلسة جديدة» in the stream');
      await majlis(b, bid);
      assert(!(await hasNew(b)), '«جلسة جديدة» with the filter');
      await closeAll(b);
      await b.evaluate((id) => window.A.V.go('book-' + id), bid);
      await b.waitForSelector('.bp-actions [data-act="book-menu"]');
      await b.click('.bp-actions [data-act="book-menu"]');
      await b.waitForSelector('.menu-sheet');
      const items = await b.evaluate(() => document.querySelector('.menu-sheet').innerText);
      assert(!/جلسة الكتاب/.test(items), 'book ⋯: ' + items);
      await closeAll(b);
      const err = await b.evaluate(async (bk) => {
        const { D, S, U } = window.A;
        try {
          await D.set('sessions/forged', { b: bk, start: new Date(Date.now() + 864e5).toISOString(), url: 'https://x.org/r', by: S.me, at: U.nowIso(), status: 'on', changedAt: U.nowIso(), going: {} });
          return 'saved';
        } catch (e) {
          return String((e && (e.code || e.message)) || e);
        }
      }, bid);
      await T(800);
      const rows = await sql(env, "select id from public.docs where col = 'sessions' and not deleted");
      assert(!rows.length, 'a session row from a member: ' + err);
      return 'refused: ' + err;
    });

    await step('The planner makes one from «المجلس» «＋ جلسة»: the sheet (the voice room link by default)', async () => {
      await majlis(a);
      await tapNew(a);
      await a.waitForSelector('#ss-form');
      await a.selectOption('#ss-b', bid);
      const f = await a.evaluate(() => ({ url: document.getElementById('ss-url').value, books: document.querySelectorAll('#ss-b option').length, w: document.querySelectorAll('#ss-w option').length }));
      assert(f.url === VOICE, 'default link: ' + f.url);
      assert(f.books === 2 && f.w > 2, 'sheet: ' + JSON.stringify(f));
      await a.selectOption('#ss-w', { index: 2 }); // portion 2
      await a.fill('#ss-note', 'هنتكلم عن أول فصلين');
      await T(400);
      await pic(a, 'sheet-phone-light');
      await setTheme(a, 'dark');
      await pic(a, 'sheet-phone-dark');
      await setTheme(a, 'light');
      // a bad link is refused in place
      await a.fill('#ss-url', 'javascript:alert(1)');
      await a.click('#ss-form .row-btns.foot .btn:last-child');
      await until(a, 'the link error', () => !document.getElementById('ss-err').hidden);
      await a.fill('#ss-url', VOICE);
      await a.click('#ss-form .row-btns.foot .btn:last-child');
      await until(a, 'the session saved', () => window.A.S.sessions.size === 1);
      const s = (await sess(a))[0];
      sid = s.id;
      const w2 = await a.evaluate((id) => window.A.G.wirds(window.A.S.books.get(id))[1].id, bid);
      assert(s.b === bid && s.by === uidA && s.status === 'on' && s.url === VOICE && s.w === w2 && s.note === 'هنتكلم عن أول فصلين', 'doc: ' + JSON.stringify(s));
      const start = await a.evaluate((iso) => { const d = new Date(iso); return [window.A.U.dkey(d), d.getHours(), d.getMinutes()]; }, s.start);
      const tomorrow = await a.evaluate(() => window.A.U.addDays(window.A.U.today(), 1));
      assert(start[0] === tomorrow && start[1] === 20 && start[2] === 0, 'start (phone time): ' + JSON.stringify(start));
      assert(s.going && s.going[uidA] === 1, 'the maker is coming: ' + JSON.stringify(s.going));
      return s.start;
    });

    await step('The card in the stream (under the voice room row) and with the filter; another book\'s filter hides it', async () => {
      await majlis(b);
      await until(b, 'the card', () => !!document.querySelector('.circle-body .ss-card'));
      const r = await b.evaluate(() => {
        const body = document.querySelector('.circle-body');
        const kids = [...body.children].map((x) => x.className);
        const c = document.querySelector('.ss-card');
        return { kids, text: c.innerText.replace(/\s+/g, ' '), href: c.querySelector('.ss-open').getAttribute('href'), target: c.querySelector('.ss-open').target, faces: c.querySelectorAll('.ss-avs .av').length };
      });
      assert(/voice-row/.test(r.kids[0]) && /ss-block/.test(r.kids[1]), 'order: ' + JSON.stringify(r.kids));
      assert(/بكرة/.test(r.text) && /الورد ٢/.test(r.text) && /هنتكلم عن أول فصلين/.test(r.text) && /جايين: ١/.test(r.text), 'card: ' + r.text);
      assert(/ص|٨:٠٠/.test(r.text), 'time: ' + r.text);
      assert(r.href === VOICE && r.target === '_blank' && r.faces === 1, 'link/faces: ' + JSON.stringify(r));
      await majlis(b, bid);
      assert(await b.$('.ss-card'), 'no card with the book filter');
      await majlis(b, bid2);
      assert(!(await b.$('.ss-card')), 'the card under another book\'s filter');
      return r.text.slice(0, 90);
    });

    await step('The member says «جاي»: their key only, the faces, the reminder 15 minutes before', async () => {
      await majlis(b, bid);
      await b.click('.ss-card [data-act="sess-go"][data-v="1"]');
      await until(b, 'my answer', ([id, u]) => (window.A.S.sessions.get(id).going || {})[u] === 1, [sid, uidB]);
      const row = await serverRow(env, sid, (r) => r.going[uidB] === 1, 'B coming');
      assert(row.going[uidA] === 1 && Object.keys(row.going).length === 2, 'server going: ' + JSON.stringify(row.going));
      await until(b, 'two faces', () => document.querySelectorAll('.ss-card .ss-avs .av').length === 2);
      await until(a, 'two faces on the planner\'s phone', (id) => Object.values(window.A.S.sessions.get(id).going || {}).filter((v) => v === 1).length === 2, sid);
      await until(b, 'the reminder', () => (window.__calls || []).some((c) => c.method === 'schedule' && c.arg.notifications.some((n) => n.id >= 50000)));
      const sc = (await sessCalls(b)).filter((c) => c.method === 'schedule').pop().arg.notifications[0];
      const want = new Date(row.start).getTime() - 15 * 60e3;
      assert(new Date(sc.schedule.at).getTime() === want, `at ${sc.schedule.at} vs ${new Date(want).toISOString()}`);
      assert(sc.isExactNotification === false && /بعد ربع ساعة/.test(sc.title), 'notification: ' + JSON.stringify(sc));
      await T(300);
      await pic(b, 'card-phone-light');
      await setTheme(b, 'dark');
      await pic(b, 'card-phone-dark');
      await setTheme(b, 'light');
      return sc.title;
    });

    await step('The book page: a line under «💬 المجلس» the day before; none for a session 3 days on', async () => {
      await closeAll(b);
      await b.evaluate((id) => window.A.V.go('book-' + id), bid);
      await b.waitForSelector('.bp-tabrow');
      await until(b, 'the line', () => !!document.querySelector('.bookpage > .ss-line'));
      const t = await b.evaluate(() => document.querySelector('.bookpage > .ss-line').innerText);
      assert(/جلسة بكرة الساعة/.test(t) && /✓/.test(t), 'line: ' + t);
      await b.evaluate(() => document.querySelector('.bookpage > .ss-line').scrollIntoView({ block: 'center' }));
      await T(200);
      await pic(b, 'bookline-phone-light');
      // a session 3 days on (on the other book): no line there yet
      await a.evaluate(async (bk) => {
        const { D, S, U } = window.A;
        const d = new Date(Date.now() + 3 * 864e5);
        d.setHours(19, 0, 0, 0);
        await D.set('sessions/far1', { b: bk, start: d.toISOString(), url: 'https://meet.example.org/far', w: '', note: '', by: S.me, at: U.nowIso(), status: 'on', changedAt: U.nowIso(), going: {} });
      }, bid2);
      await until(b, 'the far session', () => window.A.S.sessions.has('far1'));
      await b.evaluate((id) => window.A.V.go('book-' + id), bid2);
      await b.waitForSelector('.bp-tabrow');
      await T(300);
      assert(!(await b.$('.bookpage > .ss-line')), 'a line 3 days ahead');
      return t;
    });

    await step('Edit: the planner moves it to later today — the answers stay, the reminder is rescheduled', async () => {
      const before = (await sessCalls(b)).length;
      const lt = await laterToday(a);
      await majlis(a, bid);
      await a.click('.ss-card[data-sid="' + sid + '"] [data-act="sess-edit"]');
      await a.waitForSelector('#ss-form');
      assert(!(await a.$('#ss-b')), 'the book can be changed on an edit');
      await a.fill('#ss-day', lt.day);
      await a.fill('#ss-time', lt.time);
      await a.click('#ss-form .row-btns.foot .btn:last-child');
      await until(a, 'moved', ([id, day]) => window.A.U.dkey(new Date(window.A.S.sessions.get(id).start)) === day, [sid, lt.day]);
      const want = await a.evaluate((id) => window.A.S.sessions.get(id).start, sid);
      const row = await serverRow(env, sid, (r) => r.start === want, 'moved');
      assert(row.going[uidB] === 1 && row.going[uidA] === 1, 'answers after the edit: ' + JSON.stringify(row.going));
      await until(b, 'rescheduled', (n) => (window.__calls || []).filter((c) => (c.arg && c.arg.notifications || []).some((x) => x.id >= 50000)).length >= n + 2, before);
      const cs = (await sessCalls(b)).slice(before);
      const cx = cs.find((c) => c.method === 'cancel'), sc = cs.find((c) => c.method === 'schedule');
      assert(cx && sc && cx.arg.notifications[0].id === sc.arg.notifications[0].id, 'cancel + schedule: ' + JSON.stringify(cs));
      assert(new Date(sc.arg.notifications[0].schedule.at).getTime() === new Date(row.start).getTime() - 15 * 60e3, 'new time: ' + JSON.stringify(sc));
      return `${lt.day} ${lt.time}`;
    });

    await step('Today\'s row on its day, and the book page line says «النهارده»', async () => {
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('home'));
      await until(b, 'Today\'s row', () => !!document.querySelector('.home .ss-row'));
      const r = await b.evaluate(() => {
        const x = document.querySelector('.home .ss-row');
        return { t: x.innerText.replace(/\s+/g, ' '), href: (x.querySelector('.ss-go') || {}).href || '' };
      });
      assert(/جلسة النهارده الساعة/.test(r.t) && /جاي ✓/.test(r.t) && r.href.startsWith(VOICE), 'row: ' + JSON.stringify(r));
      await pic(b, 'today-phone-light');
      await setTheme(b, 'dark');
      await pic(b, 'today-phone-dark');
      await setTheme(b, 'light');
      // a tap on the row opens «المجلس» on that book
      await b.click('.home .ss-row .ss-rb');
      await until(b, 'the filtered stream', (id) => window.A.V.state.route === 'circle' && window.A.V.state.opts.mb === id, bid);
      await b.evaluate((id) => window.A.V.go('book-' + id), bid);
      await until(b, 'today\'s line', () => /جلسة النهارده/.test((document.querySelector('.bookpage > .ss-line') || {}).innerText || ''));
      await b.evaluate(() => document.querySelector('.bookpage > .ss-line').scrollIntoView({ block: 'center' }));
      await setTheme(b, 'dark');
      await pic(b, 'bookline-phone-dark');
      await setTheme(b, 'light');
      return r.t;
    });

    await step('News and «الجديد ليك»: a line for the new session (none for an answer)', async () => {
      await closeAll(b);
      const r = await b.evaluate(() => {
        const its = window.A.V.inboxItems().filter((x) => x.kind === 'sess' || x.kind === 'sesscx');
        return its.map((x) => x.kind + ':' + x.x.s.id);
      });
      assert(r.includes('sess:' + sid) && r.filter((x) => x === 'sess:' + sid).length === 1, 'inbox: ' + JSON.stringify(r));
      // A's inbox: B's answer makes no line
      const ra = await a.evaluate(() => window.A.V.inboxItems().filter((x) => /^sess/.test(x.kind)).length);
      assert(ra === 0, 'the planner got a line for an answer: ' + ra);
      await b.evaluate(() => window.A.V.go('circle', { seg: 'news' }));
      await until(b, 'the news line', () => /جلسة جديدة/.test(document.querySelector('.circle-body').innerText));
      const n = await b.evaluate(() => (document.querySelector('.circle-body').innerText.match(/جلسة جديدة/g) || []).length);
      assert(n === 2, 'news lines (this one and the far one): ' + n);
      await b.evaluate(() => window.A.V.openInbox());
      await b.waitForSelector('.inbox');
      const line = await b.evaluate(() => [...document.querySelectorAll('.inbox li')].map((li) => li.innerText.replace(/\s+/g, ' ')).find((t) => /جلسة جديدة في/.test(t)) || '');
      assert(/من محمود/.test(line), 'inbox line: ' + line);
      await closeAll(b);
      return line.slice(0, 80);
    });

    await step('«مش هقدر» takes the reminder off; «جاي» again puts it back', async () => {
      const n0 = (await sessCalls(b)).length;
      await majlis(b, bid);
      await b.click('.ss-card [data-act="sess-go"][data-v="0"]');
      await until(b, 'cancelled', (n) => (window.__calls || []).filter((c) => (c.arg && c.arg.notifications || []).some((x) => x.id >= 50000)).length > n, n0);
      const last = (await sessCalls(b)).pop();
      assert(last.method === 'cancel', 'not cancelled: ' + JSON.stringify(last));
      await serverRow(env, sid, (r) => r.going[uidB] === 0, 'B can\'t make it');
      await b.click('.ss-card [data-act="sess-go"][data-v="1"]');
      await until(b, 'scheduled again', () => ((window.__calls || []).filter((c) => (c.arg && c.arg.notifications || []).some((x) => x.id >= 50000)).pop() || {}).method === 'schedule');
      return 'off, then on';
    });

    await step('«جاي» with the notifications refused, then allowed in the phone\'s Settings: the reminder comes without a restart', async () => {
      const lastSess = () => b.evaluate(() => (window.__calls.filter((c) => (c.arg && c.arg.notifications || []).some((x) => x.id >= 50000)).pop() || {}).method);
      await majlis(b, bid);
      await b.click('.ss-card [data-act="sess-go"][data-v="0"]');
      await until(b, 'taken off', () => ((window.__calls || []).filter((c) => (c.arg && c.arg.notifications || []).some((x) => x.id >= 50000)).pop() || {}).method === 'cancel');
      await b.evaluate(() => (window.__perm = 'denied'));
      const n0 = await b.evaluate(() => window.__calls.length);
      await b.click('.ss-card [data-act="sess-go"][data-v="1"]');
      await until(b, 'asked', (n) => window.__calls.slice(n).some((c) => c.method === 'requestPermissions'), n0);
      await T(1500);
      assert((await lastSess()) === 'cancel', 'scheduled while refused');
      const rem = await b.evaluate(() => Object.keys(window.A.U.store.get('sessRem', {}) || {}).length);
      assert(rem === 0, 'sessRem kept a refused reminder');
      // allowed in Settings, then back to the app (no new answer, no restart)
      await b.evaluate(() => (window.__perm = 'granted'));
      await T(3200);
      await b.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await until(b, 'scheduled after the permission', () => ((window.__calls || []).filter((c) => (c.arg && c.arg.notifications || []).some((x) => x.id >= 50000)).pop() || {}).method === 'schedule');
      const asks = await b.evaluate((n) => window.__calls.slice(n).filter((c) => c.method === 'requestPermissions').length, n0);
      return `asked ${asks}×, then scheduled`;
    });

    // notes63 B3 «اقترح ميعاد تاني» (20261212020000_session_alt.sql): `alt` {uid: ISO} + `altAt` {uid: ISO}, own keys
    let altIso;
    await step('B3: a member suggests another time — the quiet link, the pill after «مش هقدر», the picker (a past time refused), the card; the server refuses one for someone else', async () => {
      await majlis(b, bid);
      await until(b, 'the quiet link', () => !!document.querySelector('.ss-card .ss-alt-link:not(.mine)') && !document.querySelector('.ss-card .ss-alt-btn'));
      await majlis(a, bid);
      assert(!(await a.$('.ss-card .ss-alt-link, .ss-card .ss-alt-btn')), 'the planner has the member\'s link');
      await majlis(b, bid);
      await b.click('.ss-card [data-act="sess-go"][data-v="0"]');
      await until(b, 'the pill after «مش هقدر»', () => /اقترح ميعاد تاني/.test((document.querySelector('.ss-card .ss-alt-btn') || {}).textContent || '') && !document.querySelector('.ss-card .ss-alt-link'));
      await b.click('.ss-card .ss-alt-btn');
      await b.waitForSelector('#sa-form');
      const today = await b.evaluate(() => window.A.U.today());
      await b.fill('#sa-day', today);
      await b.fill('#sa-time', '00:00');
      await b.click('#sa-form [data-save]');
      await until(b, 'the past-time line', () => !document.getElementById('sa-past').hidden);
      const day = await b.evaluate(() => window.A.U.addDays(window.A.U.today(), 2));
      await b.fill('#sa-day', day);
      await b.fill('#sa-time', '21:00');
      altIso = await b.evaluate((d) => new Date(`${d}T21:00`).toISOString(), day);
      await b.click('#sa-form [data-save]');
      await until(b, 'my suggestion', ([id, u]) => ((window.A.S.sessions.get(id).alt || {})[u] || '') !== '' && !document.getElementById('sa-form'), [sid, uidB]);
      const row = await serverRow(env, sid, (r) => r.alt && r.alt[uidB] === altIso, 'B suggested');
      assert(row.altAt && typeof row.altAt[uidB] === 'string' && row.going[uidB] === 0, 'row: ' + JSON.stringify(row));
      await until(b, 'my suggestion on the card', () => /اقتراحك/.test((document.querySelector('.ss-card .ss-alt-link.mine') || {}).textContent || '') && !document.querySelector('.ss-card .ss-alt-btn'));
      // never for someone else (the database refuses it)
      const err = await b.evaluate(async ([id, u, iso]) => {
        try {
          await window.A.D.update('sessions/' + id, { alt: { [u]: iso } });
          return 'saved';
        } catch (e) {
          return String((e && (e.code || e.message)) || e);
        }
      }, [sid, uidA, altIso]);
      await T(600);
      const r2 = await serverRow(env, sid, () => true, 'after the forged one');
      assert(!(r2.alt || {})[uidA], 'a suggestion for someone else was saved: ' + err);
      // «جاي» again (the export below counts two): the suggestion stays
      await b.click('.ss-card [data-act="sess-go"][data-v="1"]');
      await serverRow(env, sid, (r) => r.going[uidB] === 1 && r.alt[uidB] === altIso, 'B coming again, suggestion kept');
      return `${altIso}; forged: ${err}`;
    });

    await step('B3: the planner sees the suggestions grouped and counted, «الجديد ليك» has a line; a tap fills the edit sheet; saving moves it, keeps the answers and clears every suggestion', async () => {
      await majlis(a, bid);
      await until(a, 'one suggestion', () => /اقتراح/.test((document.querySelector('.ss-card .ss-alt-g') || {}).textContent || ''));
      const t1 = await a.evaluate(() => document.querySelector('.ss-card .ss-alt-g').textContent.replace(/\s+/g, ' '));
      assert(/سارة/.test(t1), 'one suggestion: ' + t1);
      const ib = await a.evaluate(() => window.A.V.inboxItems().filter((x) => x.kind === 'sessalt').map((x) => x.who));
      assert(ib.length === 1 && ib[0] === uidB, 'planner inbox: ' + JSON.stringify(ib));
      const ibB = await b.evaluate(() => window.A.V.inboxItems().filter((x) => x.kind === 'sessalt').length);
      assert(ibB === 0, 'a member got a suggestion line: ' + ibB);
      await a.evaluate(() => window.A.V.openInbox());
      await a.waitForSelector('.inbox');
      const line = await a.evaluate(() => [...document.querySelectorAll('.inbox li')].map((li) => li.innerText.replace(/\s+/g, ' ')).find((t) => /اقتراح ميعاد تاني لجلسة/.test(t)) || '');
      assert(/سارة/.test(line), 'inbox line: ' + line);
      await closeAll(a);
      // a second member's suggestion at the same time (straight into the database, as another phone would): one row, counted
      await sql(env, "update public.docs set data = jsonb_set(data, array['alt', $2::text], to_jsonb($3::text)) where col = 'sessions' and id = $1", [sid, uidA, altIso]);
      await majlis(a, bid);
      await until(a, 'two, grouped', () => document.querySelectorAll('.ss-card .ss-alt-g').length === 1 && /٢ اقترحوا/.test(document.querySelector('.ss-card .ss-alt-g').textContent));
      await a.click('.ss-card .ss-alt-g');
      await a.waitForSelector('#ss-form');
      const f = await a.evaluate(() => ({ day: document.getElementById('ss-day').value, time: document.getElementById('ss-time').value, pre: !!document.querySelector('#ss-form .ss-alt-pre') }));
      const want = await a.evaluate((iso) => window.A.U.dkey(new Date(iso)), altIso);
      assert(f.day === want && f.time === '21:00' && f.pre, 'prefilled: ' + JSON.stringify(f));
      await a.click('#ss-form [data-save]');
      const row = await serverRow(env, sid, (r) => r.start === altIso, 'moved to the suggestion');
      assert(row.alt === null && row.altAt === null, 'suggestions after the move: ' + JSON.stringify([row.alt, row.altAt]));
      assert(row.going[uidA] === 1 && row.going[uidB] === 1, 'answers after the move: ' + JSON.stringify(row.going));
      await until(a, 'no suggestions on the card', () => !document.querySelector('.ss-card .ss-alt-g'));
      await majlis(b, bid);
      await until(b, 'the plain link again', () => !!document.querySelector('.ss-card .ss-alt-link:not(.mine)'));
      const ib2 = await a.evaluate(() => window.A.V.inboxItems().filter((x) => x.kind === 'sessalt').length);
      assert(ib2 === 0, 'inbox lines after the move: ' + ib2);
      return t1;
    });

    await step('Export: the text and the backup carry the session (no link)', async () => {
      const r = await b.evaluate(async (bk) => {
        const E = window.A.Export;
        const mk = (fmt) => ({ b: bk, who: 'all', people: new Set(), kinds: new Set(['quote', 'hl', 'note', 'q', 'take']), replies: true, stars: false, fmt });
        const o = mk('text');
        const gg = E.gather(o);
        const gs = E.groups(gg.notes, o, gg.ink, gg.pics, gg.aud);
        const ob = mk('backup');
        const gb = E.groups(gg.notes, ob, gg.ink, gg.pics, gg.aud);
        return { text: E.asText(gs, o), bk: E.asBackup(gb, ob).sess };
      }, bid);
      assert(/━━ 🎧 جلسات الكتاب ━━/.test(r.text), 'text:\n' + r.text);
      const line = r.text.split('\n').find((l) => /^• 🎧 /.test(l)) || '';
      assert(/الساعة/.test(line) && /الورد ٢/.test(line) && /«هنتكلم عن أول فصلين»/.test(line) && /من محمود/.test(line) && /جايين: ٢/.test(line), 'line: ' + line);
      assert(!/discord/.test(r.text), 'the link in the text');
      assert(r.bk.length === 1 && r.bk[0].id === sid && r.bk[0].status === 'on' && r.bk[0].going === 2 && r.bk[0].me === 1 && r.bk[0].w === 2 && !('url' in r.bk[0]) && /🎧/.test(r.bk[0].line), 'backup: ' + JSON.stringify(r.bk));
      return line;
    });

    await step('Export of a book with only a session: the sheet lets it go (text, backup), and an all-books export has its group', async () => {
      // «كتاب تاني» has the far session and nothing else
      const r = await b.evaluate(async (bk2) => {
        const E = window.A.Export;
        const mk = (fmt, b) => ({ b, who: 'all', people: new Set(), kinds: new Set(['quote', 'hl', 'note', 'q', 'take']), replies: true, stars: false, fmt });
        const out = {};
        for (const fmt of ['text', 'backup']) {
          const o = mk(fmt, '');
          const gg = E.gather(o);
          const gs = E.groups(gg.notes, o, gg.ink, gg.pics, gg.aud);
          out[fmt] = gs.filter((g) => g.info.key === bk2).map((g) => g.sess.length);
          if (fmt === 'text') out.txt = E.asText(gs, o);
          else out.bk = E.asBackup(gs, o).sess.filter((x) => x.key === bk2).length;
        }
        return out;
      }, bid2);
      assert(r.text.length === 1 && r.text[0] === 1 && r.backup.length === 1 && r.bk === 1, 'all-books groups: ' + JSON.stringify(r));
      const part = r.txt.split('📖 كتاب تاني')[1] || '';
      assert(/جلسة واحدة/.test(part.split('\n')[1] || '') && !/ • {2}•/.test(r.txt), 'the count line: ' + part.split('\n').slice(0, 2).join(' / '));
      await closeAll(b);
      await b.evaluate((bk) => window.A.V.exportSheet({ b: bk }), bid2);
      await b.waitForSelector('.ex');
      for (const f of ['text', 'backup']) {
        await b.click(`.ex [data-fmt="${f}"]`);
        await b.waitForSelector(`.ex [data-fmt="${f}"].on`);
        await T(200);
        const s = await b.evaluate(() => ({ run: document.querySelector('.ex [data-run]').disabled, count: document.getElementById('ex-count').textContent }));
        assert(!s.run && /جلسة واحدة/.test(s.count), f + ': ' + JSON.stringify(s));
      }
      await closeAll(b);
      return 'text and backup';
    });

    await step('Laptop picture: «المجلس» with the card', async () => {
      const ctx = await H.newContext(browser, { viewport: { width: 1280, height: 800 } });
      const L = await H.newUser(browser, env, 'sa@test.local', { context: ctx, viewport: { width: 1280, height: 800 } });
      const p = L.page;
      await p.waitForSelector('.shell', { timeout: 20000 });
      await until(p, 'sessions', () => window.A.S.sessions && window.A.S.sessions.size >= 1);
      await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await majlis(p);
      await until(p, 'the card', () => !!document.querySelector('.ss-card'));
      await pic(p, 'card-laptop-light');
      await ctx.close();
    });

    await step('Cancel: the reminder goes, the card says «اتلغت», a news and an inbox line', async () => {
      const n0 = (await sessCalls(b)).length;
      await majlis(a, bid);
      await a.click('.ss-card[data-sid="' + sid + '"] [data-act="sess-edit"]');
      await a.waitForSelector('#ss-form [data-cx]');
      await a.click('#ss-form [data-cx]');
      await a.waitForSelector('[data-yes]');
      await T(300);
      await a.click('[data-yes]');
      await until(a, 'cancelled', (id) => window.A.S.sessions.get(id).status === 'cancelled', sid);
      const row = await serverRow(env, sid, (r) => r.status === 'cancelled', 'cancelled');
      assert(row.cby === uidA && row.changedAt, 'row: ' + JSON.stringify(row));
      await until(b, 'the reminder off', (n) => { const cs = (window.__calls || []).filter((c) => (c.arg && c.arg.notifications || []).some((x) => x.id >= 50000)); return cs.length > n && cs[cs.length - 1].method === 'cancel'; }, n0);
      await majlis(b, bid);
      await until(b, 'the cancelled card', () => !!document.querySelector('.ss-card.off'));
      assert(/اتلغت/.test(await b.evaluate(() => document.querySelector('.ss-card.off').innerText)), 'card text');
      assert(!(await b.$('.ss-card.off [data-act="sess-go"]')), 'answers on a cancelled card');
      const ib = await b.evaluate(() => window.A.V.inboxItems().filter((x) => x.kind === 'sesscx').length);
      assert(ib === 1, 'inbox cancel lines: ' + ib);
      await b.evaluate(() => window.A.V.go('circle', { seg: 'news' }));
      await until(b, 'the news line', () => /اتلغت/.test(document.querySelector('.circle-body').innerText));
      await b.evaluate(() => window.A.V.go('home'));
      await T(400);
      assert(!(await b.$('.home .ss-row')), 'Today\'s row for a cancelled session');
      return 'cancelled';
    });

    await step('Saving waits for the write: a failed one keeps the sheet and what was typed (no «✓»), the next try closes it', async () => {
      await majlis(a);
      await tapNew(a);
      await a.waitForSelector('#ss-form');
      if (await a.$('#ss-b')) await a.selectOption('#ss-b', bid);
      await a.fill('#ss-note', 'جلسة النت الواقع');
      const n0 = await a.evaluate(() => window.A.S.sessions.size);
      // the network refuses the write (the fake's queries all go to __query: only a sessions upsert is cut)
      const block = (route) => {
        let q = {};
        try {
          q = JSON.parse(route.request().postData() || '{}');
        } catch (e) {}
        return q.table === 'docs' && q.method !== 'select' && /"sessions"/.test(JSON.stringify(q)) ? route.abort('failed') : route.continue();
      };
      const PAT = '**/rest/v1/__query';
      await a.route(PAT, block);
      await clearToasts(a);
      await a.click('#ss-form [data-save]');
      await until(a, 'the error line', () => !document.getElementById('ss-ferr').hidden);
      const s = await a.evaluate(() => ({ form: !!document.getElementById('ss-form'), note: (document.getElementById('ss-note') || {}).value, url: (document.getElementById('ss-url') || {}).value, save: document.querySelector('#ss-form [data-save]').disabled, toasts: document.getElementById('toasts').textContent }));
      assert(s.form && s.note === 'جلسة النت الواقع' && s.url && !s.save, 'the sheet after a failed save: ' + JSON.stringify(s));
      assert(!/✓/.test(s.toasts), 'a success toast: ' + s.toasts);
      await a.unroute(PAT, block);
      await a.click('#ss-form [data-save]');
      await until(a, 'saved', (n) => window.A.S.sessions.size === n + 1 && !document.getElementById('ss-form'), n0);
      // (one message at a time: it may come after the warning about the failed try)
      await until(a, 'the success toast', () => /الجلسة اتعملت ✓/.test(document.getElementById('toasts').textContent), null, 12000);
      return 'kept, then saved';
    });

    await step('Every book finished: no dead «＋ جلسة» (stream and filter)', async () => {
      await sql(env, "update public.docs set data = data || '{\"status\":\"done\"}'::jsonb where circle_id = $1 and col = 'books'", [cid]);
      await until(a, 'both done', ([x, y]) => window.A.S.books.get(x).status === 'done' && window.A.S.books.get(y).status === 'done', [bid, bid2], 20000);
      await majlis(a);
      await T(300);
      assert(!(await hasNew(a)), '«جلسة جديدة» with every book finished');
      await majlis(a, bid);
      assert(!(await hasNew(a)), '«جلسة جديدة» under a finished book\'s filter');
      return 'hidden';
    });

    await step('No errors in the console', async () => {
      const errs = [...a.__errors, ...b.__errors].filter((e) => !/favicon|ERR_ABORTED|ERR_FAILED|status of 40[034]|Failed to load resource|42501|only who plans|suggest a time only|Failed to fetch|write failed/.test(e)); // the forged session and suggestion is refused on purpose; a save refused by the network on purpose
      assert(!errs.length, errs.slice(0, 5).join('\n'));
    });
  } catch (e) {
    console.log('FATAL', e);
    results.push('FAIL');
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fail = results.filter((r) => r === 'FAIL').length;
  console.log(`==== session: ${results.length - fail} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
