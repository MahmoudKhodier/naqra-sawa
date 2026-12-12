#!/usr/bin/env node
/*
 * Private messages, «خاص» (notes64 D; site/js/dm.js, P.dm in platform.js, 20261212064000_dm.sql):
 * the pills «المجلس | خاص» and their badges, a thread started from a profile, sending and receiving live between
 * two pages, unread on «خاص», the «المجلس» segment and «الحلقة», the «الجديد ليك» line, mute (no line, no count),
 * block (refused neutrally), reply with a quote, delete my own (a tombstone both see), the member's own switch and
 * the owner's circle switch, the member menu.
 * notes64 fix1: the switches followed live (no refresh by hand), a thread opened with nothing sent hidden from the other
 * person, DM.start on a thread that has history, a live message at the bottom scrolls in and is read, a list scrolled
 * up isn't pulled down by a redraw, a catch-up after a delete counts once, the list rows are edged tiles.
 * notes64 fix2: no thread row before the first message (the first send makes it, the other person sees it live), the
 * box on screen at a keyboard-sized 360px viewport with a multi-line message, a failed load backs off (and retries on
 * reconnect / «جرّب تاني»), a late confirmation leaves one bubble, an old thread opened from the other side takes its
 * «جديد» line from the server's seen, invisible-only words aren't sent.
 *
 *   node tests/e2e/dm.js          (pictures in tests/e2e/shots/dm, or SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'dm');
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
async function pic(p, name) {
  fs.mkdirSync(OUT, { recursive: true });
  await T(350);
  await p.screenshot({ path: path.join(OUT, name + '.png') });
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const VP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
  const SITE = env.siteUrl.replace(/\/?$/, '/');
  const signIn = async (mail, url) => {
    const ctx = await H.newContext(browser, VP);
    const p = H.attachErrors(await ctx.newPage());
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForSelector('#auth-mail', { timeout: 15000 });
    await p.fill('#auth-mail', mail);
    await p.click('#auth-email button[type=submit]');
    await p.waitForSelector('#auth-otp', { timeout: 15000 });
    await p.fill('#auth-otp', '123456');
    await p.click('#auth-code button[type=submit]');
    return p;
  };
  const joinForm = async (q, name) => {
    await q.waitForSelector('#join-name', { timeout: 20000 });
    await q.fill('#join-name', name);
    await q.click('#join-form button[type=submit]');
    await q.waitForSelector('.shell #screen', { timeout: 15000 });
    await q.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
  };
  const until = async (fn, what, ms = 12000) => {
    const t0 = Date.now();
    let v;
    while (Date.now() - t0 < ms) {
      v = await fn();
      if (v && v.ok) return v;
      await T(200);
    }
    throw new Error('timed out: ' + what + ' ' + JSON.stringify(v));
  };
  const closeSheets = (p) => p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
  const toList = async (p) => {
    await closeSheets(p);
    await p.evaluate(() => window.A.V.go('circle', { seg: 'chat', dm: 'list' }));
    await p.waitForSelector('.dm-list', { timeout: 8000 });
  };
  const badges = (p) =>
    p.evaluate(() => {
      const n = (s) => {
        const el = document.querySelector(s);
        return el ? el.textContent.replace(/[^\d٠-٩]/g, '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)) : '';
      };
      return { pill: n('.dm-pill[data-dm="list"] .dm-n'), seg: n('.segs [data-seg="chat"] .nv-b'), nav: n('#nav .nv[data-go="circle"] .nv-b'), dm: window.A.DM.unread() };
    });
  const lastToast = (p) => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()).pop() || '');
  const send = async (p, text) => {
    await p.fill('.dm-comp textarea', text);
    await p.click('.dm-comp button.icon-only');
  };
  const ids = {};
  let a, b, c, cid, tid;
  try {
    await step('1. Three members; «المجلس» has the pills «المجلس | خاص»; «خاص» is empty and says who sees it', async () => {
      const A0 = await H.newUser(browser, env, 'dm-mona@test.local', VP);
      a = A0.page;
      await a.fill('#cn-name', 'حلقة الخاص');
      await a.click('#circle-new button');
      await joinForm(a, 'منى');
      cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      b = await signIn('dm-sara@test.local', `${SITE}#join-${code}`);
      await joinForm(b, 'سارة');
      c = await signIn('dm-hoda@test.local', `${SITE}#join-${code}`);
      await joinForm(c, 'هدى');
      for (const [n, p] of [['منى', a], ['سارة', b], ['هدى', c]]) ids[n] = await p.evaluate(() => window.A.S.me);
      await a.waitForFunction(() => window.A.S.members.size === 3, null, { timeout: 10000 });
      await a.evaluate(() => window.A.V.go('circle', { seg: 'chat' }));
      await a.waitForSelector('.dm-pills', { timeout: 8000 });
      const pills = await a.$$eval('.dm-pill', (els) => els.map((e) => e.textContent.trim()));
      assert(pills.length === 2 && /المجلس/.test(pills[0]) && /خاص/.test(pills[1]), 'pills: ' + JSON.stringify(pills));
      assert(await a.$('.dm-pill.on[data-dm=""]'), '«المجلس» is the one shown');
      assert(await a.$('.seg-chat .chat'), 'the stream is still there under the pills');
      await pic(a, '1-pills');
      await a.click('.dm-pill[data-dm="list"]');
      await a.waitForSelector('.dm-list .dm-empty', { timeout: 8000 });
      const t = await a.$eval('.dm-list .dm-empty', (e) => e.textContent.trim());
      assert(/بينكم إنتوا الاتنين بس/.test(t) && /المشرفين/.test(t), 'empty line: ' + t);
      assert(await a.$('[data-act="dm-new"]'), '«رسالة جديدة»');
      await pic(a, '1-empty');
    });

    await step('2. سارة starts a thread from منى\'s profile and sends; منى gets it live with the badges', async () => {
      await b.evaluate((u) => window.A.V.go('me', { uid: u }), ids['منى']);
      await b.waitForSelector('.pf-acts .pf-dm', { timeout: 8000 });
      await pic(b, '2-profile');
      await b.click('.pf-acts .pf-dm');
      await b.waitForSelector('.dm-page .dm-comp textarea', { timeout: 8000 });
      const top = await b.$eval('.dm-top', (e) => e.textContent.replace(/\s+/g, ' ').trim());
      assert(/خاص/.test(top) && /منى/.test(top), 'thread top: ' + top);
      const ph = await b.$eval('.dm-comp textarea', (e) => e.placeholder);
      assert(/منى/.test(ph), 'placeholder: ' + ph);
      // fix2 #5: nothing on the server until the first message (a stand-in on her phone)
      tid = await b.evaluate(() => window.A.V.state.opts.t);
      assert(/^new-/.test(tid), 'a stand-in before the first message: ' + tid);
      assert((await env.fake.sql('select count(*)::int n from public.dm_threads'))[0].n === 0, 'a thread row before the first message');
      assert(!(await a.evaluate(async () => (await window.A.P.sb().from('dm_threads').select('id')).data.length)), 'منى reads a thread before the first message');
      await toList(a);
      await send(b, 'أهلا يا منى، خلّصتي الفصل؟');
      await b.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg.mine p')].some((p) => /خلّصتي الفصل/.test(p.textContent)) && !document.querySelector('.dm-thread .msg.dm-pend'), null, { timeout: 8000 });
      tid = await b.evaluate(() => window.A.V.state.opts.t);
      assert(/^[0-9a-f-]{36}$/.test(tid), 'the screen moved to the thread the first message made: ' + tid);      const row = (await env.fake.sql('select sender, body from public.dm_messages where thread_id = $1', [tid]))[0];
      assert(row && row.sender === ids['سارة'] && /خلّصتي/.test(row.body), 'on the server: ' + JSON.stringify(row));
      await until(async () => {
        const v = await badges(a);
        return { ok: v.pill === '1' && v.seg === '1' && v.nav === '1', v };
      }, 'منى\'s badges');
      const r = await a.$eval('.dm-row', (e) => e.textContent.replace(/\s+/g, ' ').trim());
      assert(/سارة/.test(r) && /خلّصتي الفصل/.test(r), 'row: ' + r);
      assert(await a.$('.dm-row.unread'), 'the row is unread');
      // the owner's taste: an edged tile with the lip, not a hairline row
      const look = await a.$eval('.dm-row', (e) => { const cs = getComputedStyle(e); return { bw: cs.borderTopWidth, sh: cs.boxShadow, r: parseFloat(cs.borderTopLeftRadius) }; });
      assert(look.bw !== '0px' && look.sh !== 'none' && look.r >= 8, 'row look: ' + JSON.stringify(look));
      await pic(a, '2-list');
      await pic(b, '2-thread');
    });

    await step('3. «الجديد ليك» has one line «رسالة خاصة من ⁨سارة⁩» (no words); a tap opens the thread', async () => {
      const items = await a.evaluate(() => window.A.V.inboxItems().filter((x) => x.kind === 'dm').map((x) => x.line().replace(/<[^>]+>/g, '')));
      assert(items.length === 1 && /رسالة خاصة من/.test(items[0]) && /سارة/.test(items[0]) && !/خلّصتي/.test(items[0]), 'lines: ' + JSON.stringify(items));
      await a.evaluate(() => window.A.V.openInbox());
      await a.waitForSelector('.inbox li button', { timeout: 5000 });
      const li = await a.$$eval('.inbox li', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      const i = li.findIndex((t) => /رسالة خاصة من/.test(t));
      assert(i >= 0, 'inbox: ' + JSON.stringify(li));
      await pic(a, '3-inbox');
      await a.click(`.inbox li:nth-child(${i + 1}) button`);
      await a.waitForSelector('.dm-page .dm-thread', { timeout: 8000 });
      await a.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg:not(.mine) p')].some((p) => /خلّصتي الفصل/.test(p.textContent)), null, { timeout: 8000 });
    });

    await step('4. Read in the thread: the counts go to 0 on the server and on the page', async () => {
      await until(async () => {
        const v = await badges(a);
        return { ok: v.dm === 0 && v.nav === '', v };
      }, 'badges cleared');
      await until(async () => {
        const r = await env.fake.sql('select seen_seq from public.dm_state where thread_id = $1 and user_id = $2', [tid, ids['منى']]);
        return { ok: r[0] && +r[0].seen_seq > 0, r };
      }, 'seen on the server');
    });

    await step('5. منى answers with a quote; سارة sees it live, quote and all', async () => {
      await a.click('.dm-thread .msg:not(.mine) .msg-more');
      await a.waitForSelector('.menu-sheet .mi', { timeout: 5000 });
      await a.click('.menu-sheet .mi:has-text("رد")');
      await a.waitForSelector('.dm-comp .replying', { timeout: 5000 });
      await send(a, 'لسه، بالليل إن شاء الله');
      await b.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg:not(.mine)')].some((m) => /بالليل/.test(m.textContent) && m.querySelector('.re') && /خلّصتي/.test(m.querySelector('.re').textContent)), null, { timeout: 10000 });
      await pic(b, '5-reply');
    });

    await step('6. Mute: no count and no «الجديد ليك» line for منى; the server keeps it', async () => {
      await a.click('.dm-top .dm-more');
      await a.waitForSelector('.menu-sheet .mi.dm-mute', { timeout: 5000 });
      await a.click('.menu-sheet .mi.dm-mute');
      await until(async () => {
        const r = await env.fake.sql('select muted from public.dm_state where thread_id = $1 and user_id = $2', [tid, ids['منى']]);
        return { ok: r[0] && r[0].muted === true, r };
      }, 'muted on the server');
      await toList(a);
      await send(b, 'منى؟');
      await a.waitForFunction(() => /منى؟/.test((document.querySelector('.dm-row') || {}).textContent || ''), null, { timeout: 10000 });
      const v = await badges(a);
      assert(v.dm === 0 && v.pill === '' && v.nav === '', 'muted counts: ' + JSON.stringify(v));
      const n = await a.evaluate(() => window.A.V.inboxItems().filter((x) => x.kind === 'dm').length);
      assert(n === 0, 'inbox lines while muted: ' + n);
      // unmuted: the waiting message counts again
      await a.evaluate((t) => window.A.V.go('dm', { t }), tid);
      await a.waitForSelector('.dm-top .dm-more');
      await a.click('.dm-top .dm-more');
      await a.click('.menu-sheet .mi.dm-mute');
      await until(async () => {
        const r = await env.fake.sql('select muted from public.dm_state where thread_id = $1 and user_id = $2', [tid, ids['منى']]);
        return { ok: r[0] && r[0].muted === false, r };
      }, 'unmuted');
    });

    await step('7. Block: سارة\'s message is refused with a neutral word and never stored; she isn\'t told why', async () => {
      await a.click('.dm-top .dm-more');
      await a.click('.menu-sheet .mi.dm-block');
      await a.waitForSelector('[data-yes]', { timeout: 5000 });
      await a.click('[data-yes]');
      await until(async () => {
        const r = await env.fake.sql('select blocked from public.dm_state where thread_id = $1 and user_id = $2', [tid, ids['منى']]);
        return { ok: r[0] && r[0].blocked === true, r };
      }, 'blocked on the server');
      await a.waitForSelector('.dm-closed', { timeout: 5000 });
      const cl = await a.$eval('.dm-closed', (e) => e.textContent.trim());
      assert(/مانع/.test(cl), 'منى sees her block: ' + cl);
      await send(b, 'إنتي فين؟');
      await until(async () => ({ ok: /مش هتقدر تبعت هنا دلوقتي/.test(await lastToast(b)), t: await lastToast(b) }), 'neutral refusal');
      const n = (await env.fake.sql("select count(*)::int n from public.dm_messages where body = 'إنتي فين؟'"))[0].n;
      assert(n === 0, 'stored: ' + n);
      assert((await b.$eval('.dm-comp textarea', (e) => e.value)) === 'إنتي فين؟', 'the words stay in the box');
      assert(!(await b.$('.dm-closed')), 'سارة has no «blocked» line');
      await pic(b, '7-refused');
      await a.click('.dm-closed [data-act="dm-block"]');
      await until(async () => {
        const r = await env.fake.sql('select blocked from public.dm_state where thread_id = $1 and user_id = $2', [tid, ids['منى']]);
        return { ok: r[0] && r[0].blocked === false, r };
      }, 'unblocked');
    });

    await step('8. سارة deletes her message: «اتمسحت» on both pages, the body gone from the server', async () => {
      await b.fill('.dm-comp textarea', '');
      await send(b, 'دي غلط');
      await a.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg p')].some((p) => /دي غلط/.test(p.textContent)), null, { timeout: 10000 });
      const mid = await b.evaluate(() => [...document.querySelectorAll('.dm-thread .msg.mine')].find((m) => /دي غلط/.test(m.textContent)).dataset.mid);
      await b.click(`.dm-thread .msg[data-mid="${mid}"] .msg-more`);
      await b.click('.menu-sheet .mi.dm-del-b');
      await b.waitForSelector('[data-yes]', { timeout: 5000 });
      await b.click('[data-yes]');
      for (const p of [b, a]) await p.waitForFunction((m) => { const el = document.querySelector(`.dm-thread .msg[data-mid="${m}"]`); return el && el.querySelector('.dm-gone') && !/دي غلط/.test(el.textContent); }, mid, { timeout: 10000 });
      const r = (await env.fake.sql('select body, deleted from public.dm_messages where id = $1', [mid]))[0];
      assert(r.deleted === true && r.body === '', 'server: ' + JSON.stringify(r));
      await pic(a, '8-deleted');
    });

    await step('9. هدى turns hers off in Settings: not in منى\'s picker, a tap on her profile says so', async () => {
      await closeSheets(c);
      await c.evaluate(() => window.A.V.go('settings', { g: 'notifications' }));
      await c.waitForSelector('#set-inbox-dm', { timeout: 8000 });
      await pic(c, '9-settings');
      await c.click('#set-inbox-dm-row label.switch');
      await until(async () => {
        const r = await env.fake.sql("select data->'dmOff' v from public.profiles where user_id = $1", [ids['هدى']]);
        return { ok: r[0] && r[0].v === true, r };
      }, 'dmOff on the profile');
      await a.waitForFunction((u) => !!(window.A.S.members.get(u) || {}).dmOff, ids['هدى'], { timeout: 10000 });
      await toList(a);
      await a.click('[data-act="dm-new"]');
      await a.waitForSelector('.menu-sheet .mi.dm-pick', { timeout: 5000 });
      const names = await a.$$eval('.menu-sheet .mi.dm-pick', (els) => els.map((e) => e.textContent.trim()));
      assert(names.length === 1 && /سارة/.test(names[0]), 'picker: ' + JSON.stringify(names));
      await closeSheets(a);
      await a.evaluate((u) => window.A.V.go('me', { uid: u }), ids['هدى']);
      await a.click('.pf-acts .pf-dm');
      await until(async () => ({ ok: /مقفولة عند/.test(await lastToast(a)), t: await lastToast(a) }), 'off toast');
      // her own «خاص» says so
      await toList(c);
      const note = await c.$eval('.dm-list .dm-note', (e) => e.textContent.trim());
      assert(/قافل/.test(note), 'her note: ' + note);
      await c.evaluate(() => window.A.V.go('settings', { g: 'notifications' }));
      await c.waitForSelector('#set-inbox-dm');
      await c.click('#set-inbox-dm-row label.switch');
      await until(async () => {
        const r = await env.fake.sql("select data->'dmOff' v from public.profiles where user_id = $1", [ids['هدى']]);
        return { ok: r[0] && r[0].v === false, r };
      }, 'dmOff off again');
    });

    await step('10. The owner turns them off for the circle: سارة\'s thread says so, no «رسالة جديدة»; on again', async () => {
      await closeSheets(a);
      await a.evaluate(() => window.A.V.actions['edit-circle']());
      await a.waitForSelector('#ec-dm', { timeout: 5000 });
      await pic(a, '10-details');
      await a.click('.ec-dm label.switch');
      await a.click('#ec-form .row-btns.foot .btn');
      await until(async () => {
        const r = await env.fake.sql("select settings->'dmOff' v from public.circles where id = $1", [cid]);
        return { ok: r[0] && r[0].v === true, r };
      }, 'circle dmOff');
      await b.waitForFunction(() => !!(window.A.S.circle || {}).dmOff, null, { timeout: 10000 });
      // no refresh by hand: the thread follows the switch by itself (fix1 #9)
      await b.evaluate((t) => window.A.V.go('dm', { t }), tid);
      await b.waitForSelector('.dm-closed', { timeout: 8000 });
      const cl = await b.$eval('.dm-closed', (e) => e.textContent.trim());
      assert(/مقفولة في الحلقة/.test(cl), 'closed line: ' + cl);
      await pic(b, '10-closed');
      await toList(b);
      assert(!(await b.$('[data-act="dm-new"]')), 'no «رسالة جديدة»');
      // a member can't write it (the server refuses; the sheet isn't offered either)
      const refused = await b.evaluate(async (id) => {
        try {
          await window.A.P.sb().rpc('circle_settings_merge', { p_circle: id, p_patch: {}, p_drop: [['dmOff']] }).then((r) => { if (r.error) throw r.error; });
          return false;
        } catch (e) {
          return true;
        }
      }, cid);
      assert(refused, 'a member turned it back on');
      await a.evaluate(() => window.A.V.actions['edit-circle']());
      await a.waitForSelector('#ec-dm', { timeout: 5000 });
      await a.click('.ec-dm label.switch');
      await a.click('#ec-form .row-btns.foot .btn');
      await until(async () => {
        const r = await env.fake.sql("select settings->'dmOff' v from public.circles where id = $1", [cid]);
        return { ok: r[0] && r[0].v == null, r };
      }, 'circle dmOff removed');
      // and back: سارة's open thread gets its box again, still with no refresh by hand
      await b.evaluate((t) => window.A.V.go('dm', { t }), tid);
      await b.waitForSelector('.dm-comp textarea', { timeout: 10000 });
      assert(!(await b.$('.dm-closed')), 'the closed line went');
    });

    await step('11. A member\'s menu names them: «رسالة خاصة لـ⁨هدى⁩» opens a new thread', async () => {
      await closeSheets(a);
      await a.evaluate((u) => window.A.V.memberMenu(u), ids['هدى']);
      await a.waitForSelector('.menu-sheet .mi.dm-mm', { timeout: 5000 });
      const t = await a.$eval('.menu-sheet .mi.dm-mm', (e) => e.textContent.trim());
      assert(/رسالة خاصة/.test(t) && /هدى/.test(t), 'item: ' + t);
      await a.click('.menu-sheet .mi.dm-mm');
      await a.waitForSelector('.dm-page .dm-comp', { timeout: 8000 });
      const top = await a.$eval('.dm-top', (e) => e.textContent);
      assert(/هدى/.test(top), 'thread with هدى: ' + top);
      const n = (await env.fake.sql('select count(*)::int n from public.dm_threads'))[0].n;
      assert(n === 1, 'threads (none made by opening one): ' + n);
    });

    let tid2 = '';
    const listEnd = (p) => p.evaluate(() => { const m = document.querySelector('.dm-chat .msgs'); return m ? { top: m.scrollTop, end: m.scrollTop + m.clientHeight >= m.scrollHeight - 30 } : null; });
    await step('11b. A thread منى opened with nothing sent doesn\'t exist: nobody\'s list, no row, nothing live for هدى', async () => {
      tid2 = await a.evaluate(() => window.A.V.state.opts.t);
      assert(/^new-/.test(tid2), 'a stand-in: ' + tid2);
      const hers = await c.evaluate(() => window.A.P.dm.list());
      assert(!hers.some((t) => t.other === ids['منى']), 'هدى sees it: ' + JSON.stringify(hers.map((t) => t.other)));
      const rows = await c.evaluate(async () => (await window.A.P.sb().from('dm_threads').select('id')).data.length);
      assert(rows === 0, 'هدى reads a thread row: ' + rows);
      await T(800);
      assert(!(await c.evaluate((u) => [...window.A.DM._t.T.values()].some((t) => t.other === u), ids['منى'])), 'هدى\'s phone holds it');
    });

    await step('11c. A message, then هدى starts from منى\'s side while her phone has no thread yet: the history loads', async () => {
      await send(a, 'أهلا يا هدى');
      await a.waitForFunction(() => !document.querySelector('.dm-thread .msg.dm-pend') && document.querySelector('.dm-thread .msg.mine'), null, { timeout: 8000 });
      tid2 = await a.evaluate(() => window.A.V.state.opts.t);
      assert(/^[0-9a-f-]{36}$/.test(tid2), 'the first message made the thread: ' + tid2);
      // the box was kept (the stand-in's element ids stay: the keyboard isn't dropped)
      assert(await a.evaluate(() => !!document.querySelector('.dm-comp textarea[id^="in-dm-new-"]')), 'the box kept its element');
      await closeSheets(c);
      // her list hasn't caught it yet: DM.start goes through dm_open, which hands back the thread that was there
      await c.evaluate((u) => { window.A.DM._t.T.clear(); window.A.DM._t.M.clear(); return window.A.DM.start(u); }, ids['منى']);
      await c.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg:not(.mine) p')].some((p) => /أهلا يا هدى/.test(p.textContent)), null, { timeout: 10000 });
      // never read: «جديد» above it, taken once the server's seen came
      await c.waitForSelector('.dm-thread .new-line', { timeout: 8000 });
    });

    await step('11c2. Read, then opened again from منى\'s side with no thread on the phone: no «جديد» line, at its end (fix2 #6)', async () => {
      for (let i = 1; i <= 8; i++) await a.evaluate(([t, i]) => window.A.P.dm.send(t, 'قديمة ' + i + '\nسطر تاني'), [tid2, i]);
      await c.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg p')].some((p) => /قديمة 8/.test(p.textContent)), null, { timeout: 10000 });
      await c.evaluate(() => { const m = document.querySelector('.dm-chat .msgs'); m.scrollTop = m.scrollHeight; m.dispatchEvent(new Event('scroll')); });
      await until(async () => {
        const r = await env.fake.sql('select s.seen_seq, (select max(seq) from public.dm_messages where thread_id = $1) mx from public.dm_state s where s.thread_id = $1 and s.user_id = $2', [tid2, ids['هدى']]);
        return { ok: r[0] && +r[0].seen_seq === +r[0].mx, r };
      }, 'all read on the server');
      await closeSheets(c);
      await c.evaluate(() => window.A.V.go('circle', { seg: 'chat', dm: 'list' }));
      await c.evaluate((u) => { window.A.DM._t.T.clear(); window.A.DM._t.M.clear(); return window.A.DM.start(u); }, ids['منى']);
      await c.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg p')].some((p) => /قديمة 8/.test(p.textContent)), null, { timeout: 10000 });
      await T(900);
      assert(!(await c.$('.dm-thread .new-line')), 'a «جديد» line on messages read before');
      const e = await listEnd(c);
      assert(e && e.end, 'not at its end: ' + JSON.stringify(e));
    });

    await step('11d. هدى at the bottom: منى\'s live messages scroll into view and are read (the server too)', async () => {
      await c.waitForFunction(() => window.A.DM.unread() === 0, null, { timeout: 8000 });
      for (let i = 1; i <= 14; i++) await a.evaluate(([t, i]) => window.A.P.dm.send(t, 'سطر رقم ' + i + '\nوسطر تاني عشان القايمة تطول'), [tid2, i]);
      await c.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg p')].some((p) => /سطر رقم 14/.test(p.textContent)), null, { timeout: 15000 });
      await until(async () => {
        const e = await listEnd(c);
        return { ok: e && e.end && (await c.evaluate(() => window.A.DM.unread())) === 0, e };
      }, 'هدى kept at the end with nothing unread');
      await until(async () => {
        const r = await env.fake.sql('select s.seen_seq, (select max(seq) from public.dm_messages where thread_id = $1) mx from public.dm_state s where s.thread_id = $1 and s.user_id = $2', [tid2, ids['هدى']]);
        return { ok: r[0] && +r[0].seen_seq === +r[0].mx, r };
      }, 'read on the server');
      await pic(c, '11d-live');
    });

    await step('11e. Scrolled up, a redraw or a new message never pulls هدى down nor marks it read', async () => {
      await c.evaluate(() => { const m = document.querySelector('.dm-chat .msgs'); m.scrollTop = 0; m.dispatchEvent(new Event('scroll')); });
      await T(300);
      await c.evaluate(() => { window.A.V.render(); window.A.V.render(); });
      await T(400);
      let e = await listEnd(c);
      assert(e && e.top < 40, 'after a redraw: ' + JSON.stringify(e));
      ids.n1 = (await a.evaluate((t) => window.A.P.dm.send(t, 'جديدة ١'), tid2)).id;
      ids.n2 = (await a.evaluate((t) => window.A.P.dm.send(t, 'جديدة ٢'), tid2)).id;
      await c.waitForFunction(() => window.A.DM.unread() === 2, null, { timeout: 10000 });
      await T(400);
      e = await listEnd(c);
      assert(e && e.top < 40 && !e.end, 'after new ones: ' + JSON.stringify(e));
    });

    await step('11f. A catch-up after one of two unread was deleted counts it once (1 left, not 0)', async () => {
      await c.evaluate(() => window.A.DM._t.st.unsub && window.A.DM._t.st.unsub());
      await a.evaluate((id) => window.A.P.dm.del(id), ids.n1);
      await c.evaluate(() => window.A.DM._t.catchUp());
      const n = await c.evaluate((t) => window.A.DM._t.T.get(t).unread, tid2);
      assert(n === 1, 'unread after the catch-up: ' + n);
      await c.evaluate(() => { const d = window.A.DM._t; d.st.unsub = window.A.P.dm.subscribe(d.onRt); });
    });

    await step('11g. A keyboard-sized 360px screen with a multi-line message: the box stays on screen (fix2 #1)', async () => {
      await closeSheets(b);
      await b.setViewportSize({ width: 360, height: 760 });
      await b.evaluate((t) => window.A.V.go('dm', { t }), tid);
      await b.waitForSelector('.dm-comp textarea');
      await T(500);
      await b.focus('.dm-comp textarea');
      await b.setViewportSize({ width: 360, height: 520 }); // the keyboard up
      await T(300);
      await b.fill('.dm-comp textarea', 'سطر ١\nسطر ٢\nسطر ٣\nسطر ٤\nسطر ٥\nسطر ٦\nسطر ٧');
      await T(300);
      const r = await b.evaluate(() => {
        window.scrollTo(0, 0);
        const sc = document.getElementById('screen');
        if (sc) sc.scrollTop = 0;
        window.dispatchEvent(new Event('resize'));
        const f = document.querySelector('.dm-comp').getBoundingClientRect();
        const nav = document.getElementById('nav');
        const nr = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect() : null;
        const bottom = nr && nr.top > innerHeight / 2 ? nr.top : innerHeight;
        const m = document.querySelector('.dm-chat .msgs');
        const cs = getComputedStyle(m);
        return { fb: Math.round(f.bottom), bottom: Math.round(bottom), min: cs.minHeight, max: cs.maxHeight, h: m.clientHeight, ta: document.querySelector('.dm-comp textarea').offsetHeight };
      });
      await pic(b, '11g-keyboard');
      assert(parseFloat(r.min) <= 100 && r.h <= parseFloat(r.max) + 1 && r.fb <= r.bottom + 2, 'the box under the fold: ' + JSON.stringify(r));
      await b.fill('.dm-comp textarea', '');
      await b.setViewportSize(VP.viewport);
      return JSON.stringify(r);
    });

    await step('11h. A failed load backs off (no loop) and loads again on reconnect or «جرّب تاني» (fix2 #2)', async () => {
      let calls = 0, block = true;
      const rt = (route) => {
        if (block && /"table":"dm_messages"/.test(route.request().postData() || '')) {
          calls++;
          return route.abort();
        }
        return route.continue();
      };
      await c.route('**/rest/v1/__query', rt);
      // a list from the phone's cache (stale) whose newest page can't come
      await c.evaluate((t) => { const box = window.A.DM._t.M.get(t); box.stale = true; box.retryAt = 0; box.fails = 0; window.A.V.render(); }, tid2);
      await T(3000);
      assert(calls >= 1 && calls <= 3, 'loads in 3 s while they fail (cached): ' + calls);
      assert(await c.$('.dm-thread .msg'), 'the cached list still shows');
      block = false;
      await c.evaluate(() => window.dispatchEvent(new Event('online')));
      await c.waitForFunction((t) => !window.A.DM._t.M.get(t).stale, tid2, { timeout: 8000 });
      // nothing cached: «محتاج إنترنت» with «جرّب تاني», which loads it
      block = true;
      calls = 0;
      await c.evaluate((t) => { window.A.DM._t.M.delete(t); window.A.V.go('circle', { seg: 'chat', dm: 'list' }); window.A.V.go('dm', { t }); }, tid2);
      await c.waitForSelector('.dm-thread .dm-retry', { timeout: 8000 });
      await T(2500);
      assert(calls >= 1 && calls <= 3, 'loads in 2.5 s while they fail (nothing cached): ' + calls);
      await pic(c, '11h-retry');
      block = false;
      await c.click('.dm-thread .dm-retry');
      await c.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg p')].some((p) => /جديدة ٢/.test(p.textContent)), null, { timeout: 8000 });
      await c.unroute('**/rest/v1/__query', rt);
    });

    await step('11i. A send whose answer is lost but went in: the words come back, then leave when it shows; one bubble (fix2 #4)', async () => {
      await closeSheets(b);
      await b.evaluate((t) => window.A.V.go('dm', { t }), tid);
      await b.waitForSelector('.dm-comp textarea');
      let held = null;
      const rt = async (route) => {
        const q = route.request();
        held = { url: q.url(), headers: q.headers(), body: q.postData() };
        await route.abort();
      };
      await b.route('**/rest/v1/rpc/dm_send', rt);
      await send(b, 'وصلت ولا لأ؟');
      await until(async () => ({ ok: (await b.$eval('.dm-comp textarea', (e) => e.value)) === 'وصلت ولا لأ؟' }), 'the words back in the box');
      await b.unroute('**/rest/v1/rpc/dm_send', rt);
      assert(held, 'the send was never asked');
      // the first try went in after all (only its answer got lost): the server takes it now and the row comes live
      const r = await b.request.post(held.url, { headers: held.headers, data: held.body });
      assert(r.ok(), 'late send: ' + r.status());
      await b.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg.mine p')].some((p) => /وصلت ولا لأ/.test(p.textContent)), null, { timeout: 10000 });
      await T(500);
      const v = await b.evaluate(() => ({ n: [...document.querySelectorAll('.dm-thread .msg.mine')].filter((m) => /وصلت ولا لأ/.test(m.textContent)).length, pend: document.querySelectorAll('.dm-thread .msg.dm-pend').length, box: document.querySelector('.dm-comp textarea').value }));
      assert(v.n === 1 && v.pend === 0 && v.box === '', 'after the late row: ' + JSON.stringify(v));
      const n = (await env.fake.sql("select count(*)::int n from public.dm_messages where body = 'وصلت ولا لأ؟'"))[0].n;
      assert(n === 1, 'on the server: ' + n);
    });

    await step('11j. Invisible characters alone are no message (fix2 #9)', async () => {
      const n0 = (await env.fake.sql('select count(*)::int n from public.dm_messages'))[0].n;
      // (escapes, never raw: zero-width, a bidi mark, a space, isolates, a BOM; fix3 #9: the Hangul filler U+3164, the
      // braille blank and a soft hyphen)
      await send(b, '\u200B\u200F \u2066\u2069\uFEFF');
      await T(400);
      await send(b, '\u3164\u2800\u00AD');
      await T(800);
      assert(!(await b.$('.dm-thread .msg.dm-pend')), 'a bubble for it');
      const n1 = (await env.fake.sql('select count(*)::int n from public.dm_messages'))[0].n;
      assert(n1 === n0, 'stored: ' + (n1 - n0));
      await b.fill('.dm-comp textarea', '');
    });

    await step('12. Nobody else reads them: هدى\'s page holds none of سارة and منى\'s words', async () => {
      const rows = await c.evaluate(async () => (await window.A.P.sb().from('dm_messages').select('body')).data || []);
      assert(!rows.some((r) => /خلّصتي|بالليل/.test(r.body)), 'هدى read: ' + JSON.stringify(rows));
      const list = await c.evaluate(() => window.A.P.dm.list());
      assert(list.every((t) => t.other !== ids['سارة'] || false), 'هدى\'s threads: ' + JSON.stringify(list.map((t) => t.other)));
    });

    // ---------- fix3 (council r3) ----------
    const hasSeqGap = (p, t) => p.evaluate(async (t) => {
      const box = window.A.DM._t.M.get(t);
      const mine = box.list.filter((m) => !m.pending).map((m) => +m.seq);
      const lo = Math.min(...mine), hi = Math.max(...mine);
      const { data } = await window.A.P.sb().from('dm_messages').select('seq').eq('thread_id', t).gte('seq', lo).lte('seq', hi);
      const have = new Set(mine);
      return { lo, hi, top: box.top, missing: data.map((r) => +r.seq).filter((s) => !have.has(s)).length, n: mine.length };
    }, t);
    await step('14. fix3 #4: a deletion outside the loaded page (live, then caught up) never moves «رسايل أقدم»; no message is skipped', async () => {
      // 60 more from منى (made as the database, dated before this minute: the 30-a-minute cap), so هدى's newest page is 50 of many
      await env.fake.sql("insert into public.dm_messages (thread_id, sender, body, created_at, updated_at) select $1, $2, 'كتير ' || g, now() - interval '2 minutes', now() - interval '2 minutes' from generate_series(1, 60) g", [tid2, ids['منى']]);
      await T(1500); // (their live inserts reach هدى's phone first)
      await closeSheets(c);
      await c.evaluate((t) => { window.A.DM._t.M.delete(t); window.A.V.go('circle', { seg: 'chat', dm: 'list' }); window.A.V.go('dm', { t }); }, tid2);
      await c.waitForFunction((t) => { const b = window.A.DM._t.M.get(t); return b && b.loaded && !b.stale && b.list.length >= 50; }, tid2, { timeout: 10000 });
      const top0 = await c.evaluate((t) => window.A.DM._t.M.get(t).top, tid2);
      // two of منى's older messages under that page: one deleted live, one while هدى's channel is down (a catch-up)
      const old = await env.fake.sql('select id, seq from public.dm_messages where thread_id = $1 and sender = $2 and not deleted and seq < $3 order by seq desc limit 12', [tid2, ids['منى'], top0]);
      assert(old.length >= 12, 'older ones: ' + old.length);
      await a.evaluate((id) => window.A.P.dm.del(id), old[10].id);
      await T(1200);
      await c.evaluate(() => window.A.DM._t.st.unsub && window.A.DM._t.st.unsub());
      await a.evaluate((id) => window.A.P.dm.del(id), old[11].id);
      await c.evaluate(() => window.A.DM._t.catchUp());
      const v = await c.evaluate(([t, ids]) => { const b = window.A.DM._t.M.get(t); return { top: b.top, more: b.more, strays: b.list.filter((m) => ids.includes(m.id)).length }; }, [tid2, [old[10].id, old[11].id]]);
      assert(v.top === top0 && v.more && v.strays === 0, 'after the deletions: ' + JSON.stringify(v) + ' top0 ' + top0);
      await c.evaluate(() => { const d = window.A.DM._t; d.st.unsub = window.A.P.dm.subscribe(d.onRt); });
      await c.click('.dm-older');
      await c.waitForFunction(([t, t0]) => window.A.DM._t.M.get(t).top < t0, [tid2, top0], { timeout: 8000 });
      const g = await hasSeqGap(c, tid2);
      assert(g.missing === 0, 'skipped after «رسايل أقدم»: ' + JSON.stringify(g));
      const tomb = await c.evaluate(([t, ids]) => window.A.DM._t.M.get(t).list.filter((m) => ids.includes(m.id) && m.deleted).length, [tid2, [old[10].id, old[11].id]]);
      assert(tomb === 2, 'the two tombstones in their places once their page came: ' + tomb);
      return JSON.stringify(g);
    });

    await step('15. fix3 #5: a message between the list and the first subscription shows; back in the app, an open thread catches up', async () => {
      await c.evaluate((t) => window.A.V.go('dm', { t }), tid2);
      await c.waitForSelector('.dm-thread .msg');
      await c.evaluate(() => window.A.DM._t.st.unsub && window.A.DM._t.st.unsub());
      await a.evaluate((t) => window.A.P.dm.send(t, 'بين القايمة والقناة'), tid2);
      await T(600);
      assert(!(await c.evaluate(() => [...document.querySelectorAll('.dm-thread .msg p')].some((p) => /بين القايمة والقناة/.test(p.textContent)))), 'came with the channel down');
      // a new channel (its first «subscribed»): what came before it is caught up
      await c.evaluate(() => { const d = window.A.DM._t; d.st.unsub = window.A.P.dm.subscribe(d.onRt); });
      await c.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg p')].some((p) => /بين القايمة والقناة/.test(p.textContent)), null, { timeout: 8000 });
      // the app comes back to the front: the open thread's messages, not only the list's last line
      await c.evaluate(() => window.A.DM._t.st.unsub && window.A.DM._t.st.unsub());
      await a.evaluate((t) => window.A.P.dm.send(t, 'وإنتي برا التطبيق'), tid2);
      await T(400);
      await c.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      await c.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg p')].some((p) => /وإنتي برا التطبيق/.test(p.textContent)), null, { timeout: 8000 });
      await c.evaluate(() => { const d = window.A.DM._t; d.st.unsub = window.A.P.dm.subscribe(d.onRt); });
    });

    await step('16. fix3 #6: a load that brings my message while its send waits (and then fails) leaves one bubble, no «بتتبعت…»', async () => {
      await closeSheets(b);
      await b.evaluate((t) => window.A.V.go('dm', { t }), tid);
      await b.waitForSelector('.dm-comp textarea');
      await b.evaluate(() => window.A.DM._t.st.unsub && window.A.DM._t.st.unsub());
      let release;
      const gate = new Promise((ok) => (release = ok));
      const rt = async (route) => {
        await route.fetch(); // it goes in on the server…
        await gate;
        await route.abort(); // …and the answer is lost
      };
      await b.route('**/rest/v1/rpc/dm_send', rt);
      await send(b, 'هتوصل مع التحميل');
      await until(async () => ({ ok: (await env.fake.sql("select count(*)::int n from public.dm_messages where body = 'هتوصل مع التحميل'"))[0].n === 1 }), 'in on the server');
      // the thread's newest page loads meanwhile (a reconnect, reopening it)
      await b.evaluate(async (t) => { const box = window.A.DM._t.M.get(t); box.stale = true; await window.A.DM._t.load(t); }, tid);
      release();
      await T(800);
      await b.unroute('**/rest/v1/rpc/dm_send', rt);
      const v = await b.evaluate(() => ({ n: [...document.querySelectorAll('.dm-thread .msg.mine')].filter((m) => /هتوصل مع التحميل/.test(m.textContent)).length, pend: document.querySelectorAll('.dm-thread .msg.dm-pend').length, box: document.querySelector('.dm-comp textarea').value }));
      assert(v.n === 1 && v.pend === 0 && v.box === '', 'after the load and the lost answer: ' + JSON.stringify(v));
      // a send refused on the way (its words back in the box) that went in after all, seen first by a load: the words leave
      let held = null;
      const rt2 = async (route) => {
        const q = route.request();
        held = { url: q.url(), headers: q.headers(), body: q.postData() };
        await route.abort();
      };
      await b.route('**/rest/v1/rpc/dm_send', rt2);
      await send(b, 'رجعت للصندوق');
      await until(async () => ({ ok: (await b.$eval('.dm-comp textarea', (e) => e.value)) === 'رجعت للصندوق' }), 'the words back in the box');
      await b.unroute('**/rest/v1/rpc/dm_send', rt2);
      const r = await b.request.post(held.url, { headers: held.headers, data: held.body });
      assert(r.ok(), 'late send: ' + r.status());
      await b.evaluate(async (t) => { const box = window.A.DM._t.M.get(t); box.stale = true; await window.A.DM._t.load(t); }, tid);
      await T(300);
      const w = await b.evaluate(() => ({ n: [...document.querySelectorAll('.dm-thread .msg.mine')].filter((m) => /رجعت للصندوق/.test(m.textContent)).length, box: document.querySelector('.dm-comp textarea').value, un: window.A.DM._t.UNSENT.size }));
      assert(w.n === 1 && w.box === '' && w.un === 0, 'after the load: ' + JSON.stringify(w));
      await b.evaluate(() => { const d = window.A.DM._t; d.st.unsub = window.A.P.dm.subscribe(d.onRt); });
    });

    await step('17. fix3 #7: a stand-in left empty is no row; it shows the closed line when the other person turns «خاص» off', async () => {
      await closeSheets(c);
      await c.evaluate((u) => window.A.DM.start(u), ids['سارة']);
      await c.waitForFunction(() => /^new-/.test(window.A.V.state.opts.t || '') && document.querySelector('.dm-comp textarea'), null, { timeout: 8000 });
      await toList(c);
      const rows = await c.$$eval('.dm-row', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      assert(!rows.some((r) => /سارة/.test(r)), 'an empty row for the stand-in: ' + JSON.stringify(rows));
      await c.evaluate((u) => window.A.DM.start(u), ids['سارة']);
      await c.waitForSelector('.dm-comp textarea', { timeout: 8000 });
      // سارة turns hers off: the stand-in's box goes, the closed line says why (no refresh by hand)
      await b.evaluate(() => window.A.D.updateMe(() => ({ dmOff: true })));
      await c.waitForSelector('.dm-closed', { timeout: 10000 });
      const cl = await c.$eval('.dm-closed', (e) => e.textContent.trim());
      assert(/مقفولة عند/.test(cl), 'closed line: ' + cl);
      await pic(c, '17-standin-closed');
      await b.evaluate(() => window.A.D.updateMe(() => ({ dmOff: false })));
      await c.waitForSelector('.dm-comp textarea', { timeout: 10000 });
      // the owner turns «خاص» off for the circle: the server's why (dm_can) closes the stand-in too
      await closeSheets(a);
      await a.evaluate(() => window.A.V.actions['edit-circle']());
      await a.waitForSelector('#ec-dm', { timeout: 5000 });
      await a.click('.ec-dm label.switch');
      await a.click('#ec-form .row-btns.foot .btn');
      await c.waitForSelector('.dm-closed', { timeout: 10000 });
      const cl2 = await c.$eval('.dm-closed', (e) => e.textContent.trim());
      assert(/مقفولة في الحلقة/.test(cl2), 'closed line (circle): ' + cl2);
      await a.evaluate(() => window.A.V.actions['edit-circle']());
      await a.waitForSelector('#ec-dm', { timeout: 5000 });
      await a.click('.ec-dm label.switch');
      await a.click('#ec-form .row-btns.foot .btn');
      await c.waitForSelector('.dm-comp textarea', { timeout: 10000 });
    });

    await step('18. fix3 #7/#8: سارة writes first while هدى\'s stand-in is open: «جديد» above it; the stand-in in the back trail opens it', async () => {
      const sid = 'new-' + ids['سارة'];
      await c.waitForFunction((k) => window.A.V.state.opts.t === k && window.A.DM._t.MARK.has(k), sid, { timeout: 8000 });
      await b.evaluate((u) => window.A.P.dm.send(null, 'أنا اللي هبدأ', null, null, u), ids['هدى']);
      await c.waitForFunction(() => /^[0-9a-f-]{36}$/.test(window.A.V.state.opts.t || '') && [...document.querySelectorAll('.dm-thread .msg:not(.mine) p')].some((p) => /أنا اللي هبدأ/.test(p.textContent)), null, { timeout: 10000 });
      await c.waitForSelector('.dm-thread .new-line', { timeout: 8000 });
      const real = await c.evaluate(() => window.A.V.state.opts.t);
      // a screen with the stand-in id (a back step from her profile) opens the thread it became
      await c.evaluate((k) => { window.A.V.go('me', { uid: k.slice(4) }); window.A.V.go('dm', { t: k }); }, sid);
      await c.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg p')].some((p) => /أنا اللي هبدأ/.test(p.textContent)), null, { timeout: 8000 });
      assert(!/مش موجودة/.test(await c.$eval('.dm-page', (e) => e.textContent)), '«المحادثة دي مش موجودة»');
      return real.slice(0, 8);
    });

    await step('19. r5: a thread first opened with a long backlog of new ones opens at its «جديد» line, not at the end, nothing read', async () => {
      // سارة ↔ هدى (منى is near the 30-a-minute cap by now)
      const r0 = await env.fake.sql('select id from public.dm_threads where (user_a = $1 and user_b = $2) or (user_a = $2 and user_b = $1)', [ids['سارة'], ids['هدى']]);
      const t3 = r0[0] && r0[0].id;
      assert(t3, 'no thread between سارة and هدى');
      const allRead = () => until(async () => {
        const r = await env.fake.sql('select s.seen_seq, (select max(seq) from public.dm_messages where thread_id = $1) mx from public.dm_state s where s.thread_id = $1 and s.user_id = $2', [t3, ids['هدى']]);
        return { ok: r[0] && +r[0].seen_seq === +r[0].mx, r };
      }, 'all read before the backlog');
      await closeSheets(c);
      await c.evaluate((u) => { window.A.DM._t.T.clear(); window.A.DM._t.M.clear(); return window.A.DM.start(u); }, ids['سارة']);
      await c.waitForSelector('.dm-chat .msgs', { timeout: 8000 });
      await T(600);
      await c.evaluate(() => { const m = document.querySelector('.dm-chat .msgs'); m.scrollTop = m.scrollHeight; m.dispatchEvent(new Event('scroll')); });
      await allRead();
      await closeSheets(c);
      await c.evaluate(() => window.A.V.go('circle', { seg: 'chat', dm: 'list' }));
      for (let i = 1; i <= 12; i++) await b.evaluate(([t, i]) => window.A.P.dm.send(t, 'متراكمة ' + i + '\nسطر تاني\nوسطر تالت\nورابع\nوخامس'), [t3, i]);
      await c.evaluate((u) => { window.A.DM._t.T.clear(); window.A.DM._t.M.clear(); return window.A.DM.start(u); }, ids['سارة']);
      await c.waitForFunction(() => [...document.querySelectorAll('.dm-thread .msg p')].some((p) => /متراكمة 12/.test(p.textContent)), null, { timeout: 10000 });
      await c.waitForSelector('.dm-thread .new-line', { timeout: 8000 });
      await T(900);
      const r = await c.evaluate(() => {
        const m = document.querySelector('.dm-chat .msgs'), nl = m.querySelector('.new-line');
        const a = m.getBoundingClientRect(), b = nl.getBoundingClientRect();
        return { inView: b.top >= a.top - 2 && b.bottom <= a.bottom + 2, end: m.scrollTop + m.clientHeight >= m.scrollHeight - 30, unread: window.A.DM.unread() };
      });
      assert(r.inView && !r.end, 'not at the «جديد» line: ' + JSON.stringify(r));
      assert(r.unread >= 12, 'read before scrolling: ' + JSON.stringify(r));
      await pic(c, '19-backlog');
    });

    await step('13. No page errors', async () => {
      // (11h and 11i abort requests on purpose: those failures are the test's own)
      const errs = [a, b, c].flatMap((p) => p.__errors.filter((e) => !/favicon|404 \(Not Found\)|Failed to load resource/.test(e) && !/^requestfailed: POST \S+\/rest\/v1\/(rpc\/dm_send|__query) — net::ERR_FAILED$/.test(e)));
      assert(!errs.length, errs.slice(0, 5).join('\n'));
    });
  } finally {
    await browser.close();
    await env.stop();
  }
  const pass = results.filter((r) => r === 'PASS').length;
  console.log(`==== dm: ${pass}/${results.length} passed`);
  process.exit(pass === results.length ? 0 : 1);
})();
