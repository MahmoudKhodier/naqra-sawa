#!/usr/bin/env node
/*
 * «اسكت رسايل الكتاب ده» (notes63 B5-1): one book's «المجلس» muted for me.
 *   - the default: a circle book I don't read is quiet (its messages leave the red badge's total and the phone's
 *     «المجلس» lines), a book I read is not; the book's own count (the book page's «💬 المجلس N») stays;
 *   - the book's ⋯: «اسكت رسايل الكتاب ده» / «رجّع رسايل الكتاب ده» (with «ساكتة عشان مش بتقراه» for a book I
 *     don't read), kept in my private doc (`priv.mjMute`), only a key that differs from the default;
 *   - the same switch beside the book's filter pill in «المجلس»;
 *   - device_inbox (the APK's call with the `msgnew` flag) leaves a muted book's line out; an answer to my message in
 *     a muted book still lights the badge and still comes as a reply line; an older APK's call gets nothing new.
 * Every member opens with allRead: false (the real «اقرا معاهم» rule, the one the server keeps).
 *
 *   node tests/e2e/mjmute.js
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
const closeSheets = (p) =>
  p.evaluate(() => {
    const V = window.A.V;
    while (V.sheets && V.sheets.length) V.sheets[V.sheets.length - 1].close();
  }).then(() => T(250));

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const sql = (q, params) => env.fake.sql(q, params);
  const vp = { allRead: false, viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  let p, me, cid;
  const mate = '00000000-0000-4000-8000-0000000b5e01';
  const TOKEN = 'b5'.repeat(32);
  const msg = (id, by, data) =>
    sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'msgs', $2, $3::jsonb)`, [cid, id, JSON.stringify(Object.assign({ by, at: new Date().toISOString(), ch: 'gen' }, data))]);
  const badge = () => p.evaluate(() => window.A.V.mjUnread());
  const navBadge = () => p.evaluate(() => {
    const b = document.querySelector('#nav [data-go="circle"] .nv-b');
    return b ? b.textContent : '';
  });
  // the APK's background call (anon key + the phone's token): [bid or 'circle', …]
  const phone = async (caps) => {
    await sql('update public.devices set last_seen = null');
    return p.evaluate(async ([token, caps]) => {
      const c = window.QS_CONFIG;
      const since = new Date(Date.now() - 3600e3).toISOString();
      const body = caps ? { p_token: token, p_since: since, p_caps: caps, p_msince: since } : { p_token: token, p_since: since };
      const r = await fetch(c.supabaseUrl + '/rest/v1/rpc/device_inbox', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: c.supabaseAnonKey, Authorization: 'Bearer ' + c.supabaseAnonKey },
        body: JSON.stringify(body),
      });
      const j = await r.json();
      return j && 'status' in j && 'data' in j ? j.data : j;
    }, [TOKEN, caps || null]);
  };
  const lines = (j) => (j.msgs || []).map((g) => g.bid || 'circle').sort();
  const mjMute = () => p.evaluate(() => Object.assign({}, (window.A.S.priv || {}).mjMute));
  const openMenu = async (bid) => {
    await closeSheets(p);
    await p.evaluate((b) => window.A.V.go('book-' + b), bid);
    await p.waitForSelector(`.bookpage [data-act="book-menu"][data-b="${bid}"]`);
    await p.click(`.bookpage [data-act="book-menu"][data-b="${bid}"]`);
    await p.waitForSelector('.menu-sheet .bkm-mute');
    await T(300);
    return p.evaluate(() => document.querySelector('.menu-sheet .bkm-mute').innerText.replace(/\s+/g, ' ').trim());
  };

  try {
    await step('Setup: my circle, a circle-mate, a book I added and one the mate added that I don\'t read', async () => {
      const u = await H.newUser(browser, env, 'b5mute@test.local', vp);
      p = u.page;
      await p.fill('#cn-name', 'حلقة الكتم');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', 'منى');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await p.evaluate(() => (window.A.Goals.off = true));
      me = await p.evaluate(() => window.A.S.me);
      cid = (await sql('select circle_id::text as c from public.circle_members where user_id = $1', [me]))[0].c;
      await sql(`insert into auth.users (id, email) values ($1, 'b5mate@test.local') on conflict do nothing`, [mate]);
      await sql(`insert into public.profiles (user_id, data) values ($1, '{"nick": "سارة"}') on conflict (user_id) do update set data = excluded.data`, [mate]);
      await sql(`insert into public.circle_members (circle_id, user_id, role) values ($1, $2, 'member') on conflict do nothing`, [cid, mate]);
      const now = new Date().toISOString();
      const book = (id, title, by) => sql(`insert into public.docs (circle_id, col, id, data) values ($1, 'books', $2, $3::jsonb)`, [cid, id, JSON.stringify({ title, author: 'مؤلف', pages: 40, status: 'reading', addedBy: by, addedAt: now, wirds: [{ id: 'w1', n: 1, from: 1, to: 10, due: now.slice(0, 10) }] })]);
      await book('bkR', 'كتابي', me);
      await book('bkN', 'كتاب سارة', mate);
      // this phone asks for my inbox (as register_device would have stored it)
      await sql(`insert into public.devices (user_id, token_hash) values ($1, encode(sha256(convert_to($2, 'UTF8')), 'hex'))`, [me, TOKEN]);
      await until(p, 'both books and the mate', () => window.A.S.books.size === 2 && window.A.S.members.size === 2, null, 15000);
      const reads = await p.evaluate(() => [window.A.G.reads(window.A.S.books.get('bkR')), window.A.G.reads(window.A.S.books.get('bkN'))]);
      assert(reads[0] === true && reads[1] === false, 'reads: ' + reads);
      // the first look at «المجلس» on this phone counts what is there as read: look now, before the messages
      await p.evaluate(() => window.A.V.mjUnread());
      await T(1100);
      return 'circle ' + cid.slice(0, 8);
    });

    await step('A book I don\'t read is quiet by default: not in the badge, not on the phone; the book\'s own count stays', async () => {
      await msg('m1', mate, { b: 'bkR', ref: { b: 'bkR' }, text: 'عن كتابي ١' });
      await msg('m2', mate, { b: 'bkR', ref: { b: 'bkR', p: 3 }, text: 'عن كتابي ٢' });
      await msg('m3', mate, { b: 'bkN', ref: { b: 'bkN' }, text: 'عن كتاب سارة ١' });
      await msg('m4', mate, { b: 'bkN', ref: { b: 'bkN' }, text: 'عن كتاب سارة ٢' });
      await msg('m5', mate, { b: '_c', text: 'صباح الخير' });
      await until(p, 'the five messages', () => window.A.S.msgs.length === 5, null, 15000);
      assert((await badge()) === 3, 'badge: ' + (await badge()));
      await p.evaluate(() => window.A.V.nav());
      assert((await navBadge()) === '٣', 'the tab\'s badge: ' + (await navBadge()));
      const own = await p.evaluate(() => [window.A.V.mjUnread({ b: 'bkN' }), window.A.V.mjUnread({ b: 'bkR' })]);
      assert(own[0] === 2 && own[1] === 2, 'each book\'s own count: ' + own);
      assert(await p.evaluate(() => window.A.V.mjMuted('bkN') && !window.A.V.mjMuted('bkR')), 'mjMuted');
      const j = await phone(['msgnew']);
      assert(JSON.stringify(lines(j)) === JSON.stringify(['bkR', 'circle']), 'phone lines: ' + JSON.stringify(j.msgs));
      return 'badge ٣ (2 + the circle\'s 1), the phone: bkR + circle';
    });

    await step('The book\'s ⋯ says why it is quiet; «رجّع رسايل الكتاب ده» turns it on (a 0 kept, since I don\'t read it)', async () => {
      const t = await openMenu('bkN');
      assert(t.includes('رجّع رسايل الكتاب ده') && t.includes('ساكتة عشان مش بتقراه'), 'tile: ' + t);
      await p.click('.menu-sheet .bkm-mute');
      await until(p, 'mjMute.bkN = 0', () => ((window.A.S.priv || {}).mjMute || {}).bkN === 0);
      await until(p, 'the toast', () => /رجعت/.test((document.querySelector('.toast') || {}).textContent || ''));
      assert((await badge()) === 5, 'badge: ' + (await badge()));
      const j = await phone(['msgnew']);
      assert(JSON.stringify(lines(j)) === JSON.stringify(['bkN', 'bkR', 'circle']), 'phone lines: ' + JSON.stringify(j.msgs));
      const row = (await sql(`select data -> 'mjMute' as m from public.docs where circle_id = $1 and col = $2 and id = 'priv'`, [cid, 'data/users/' + me]))[0];
      assert(row && row.m && row.m.bkN === 0, 'stored: ' + JSON.stringify(row));
      return 'badge ٥, three lines';
    });

    await step('Muting a book I read: «اسكت رسايل الكتاب ده» in its ⋯ (1 kept); its messages leave the badge and the phone', async () => {
      const t = await openMenu('bkR');
      assert(t.includes('اسكت رسايل الكتاب ده') && !t.includes('ساكتة'), 'tile: ' + t);
      await p.click('.menu-sheet .bkm-mute');
      await until(p, 'mjMute.bkR = 1', () => ((window.A.S.priv || {}).mjMute || {}).bkR === 1);
      await until(p, 'the toast', () => /مش هتنوّر الجرس/.test((document.querySelector('.toast') || {}).textContent || ''));
      assert((await badge()) === 3, 'badge: ' + (await badge()));
      assert((await p.evaluate(() => window.A.V.mjUnread({ b: 'bkR' }))) === 2, 'the book\'s own count stays');
      const j = await phone(['msgnew']);
      assert(JSON.stringify(lines(j)) === JSON.stringify(['bkN', 'circle']), 'phone lines: ' + JSON.stringify(j.msgs));
      // the book page's «💬 المجلس N» still counts its own
      await closeSheets(p);
      await p.evaluate(() => window.A.V.go('book-bkR'));
      await p.waitForSelector('.bp-mj');
      const pill = await p.textContent('.bp-mj');
      assert(/٢/.test(pill), 'book page pill: ' + pill);
      return 'badge ٣, lines bkN + circle';
    });

    await step('An answer to my message in a muted book still lights the badge and still comes as a reply line', async () => {
      await msg('mMe', me, { b: 'bkR', ref: { b: 'bkR' }, text: 'سؤالي' });
      await msg('mRe', mate, { b: 'bkR', ref: { b: 'bkR' }, re: 'mMe', text: 'ردي عليك' });
      await until(p, 'the answer', () => window.A.S.msgs.some((m) => m.id === 'mRe'), null, 15000);
      assert((await badge()) === 4, 'badge: ' + (await badge()));
      const j = await phone(['msgnew']);
      assert(JSON.stringify(lines(j)) === JSON.stringify(['bkN', 'circle']), 'phone lines: ' + JSON.stringify(j.msgs));
      assert((j.events || []).some((e) => e.kind === 'msgreply' && e.id === 'm:mRe'), 'reply event: ' + JSON.stringify(j.events));
      const old = await phone(null);
      assert(!('msgs' in old) && (old.events || []).some((e) => e.id === 'm:mRe'), 'an older APK: ' + JSON.stringify(old));
      return 'badge ٤; msgreply comes; an older APK unchanged';
    });

    await step('Beside the book\'s filter pill in «المجلس»: the same switch; back on drops the key (I read it)', async () => {
      await closeSheets(p);
      await p.evaluate(() => window.A.V.openMajlis('bkR'));
      await p.waitForSelector('.mj-filter .mj-mute');
      const t = await p.textContent('.mj-filter .mj-mute');
      assert(t.includes('رجّع رسايل الكتاب ده') && (await p.$('.mj-filter .mj-mute.on')), 'pill: ' + t);
      assert(!(await p.$('.mj-filter .mj-why')), 'no «why» for a book I muted myself');
      await p.click('.mj-filter .mj-mute');
      await until(p, 'mjMute.bkR gone', () => !('bkR' in ((window.A.S.priv || {}).mjMute || {})));
      await p.waitForSelector('.mj-filter .mj-mute:not(.on)');
      assert((await p.textContent('.mj-filter .mj-mute')).includes('اسكت رسايل الكتاب ده'), 'after');
      // a book I don't read, muted by default: «ساكتة عشان مش بتقراه» beside it
      await p.evaluate(() => window.A.V.mjMuteSet('bkN', true));
      await until(p, 'mjMute.bkN gone (back to the default)', () => !('bkN' in ((window.A.S.priv || {}).mjMute || {})));
      await p.evaluate(() => window.A.V.openMajlis('bkN'));
      await p.waitForSelector('.mj-filter .mj-why');
      assert((await p.textContent('.mj-filter .mj-why')).includes('مش بتقراه'), 'why');
      return 'both keys gone: the defaults again';
    });

    await step('English and فصحى words', async () => {
      const w = await p.evaluate(() => {
        const out = [];
        for (const lang of ['en', 'ar']) {
          window.A.L.set(lang);
          out.push(window.A.V.mjMuteItem('bkN').t, window.A.V.mjMuteItem('bkR').t);
        }
        window.A.L.set('eg');
        return out;
      });
      assert(/Unmute/.test(w[0]) && /don’t read/.test(w[0]) && /^Mute/.test(w[1]) && /أعِد/.test(w[2]) && /أسكِت/.test(w[3]), JSON.stringify(w));
      return w.join(' | ').slice(0, 90);
    });
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fails = results.filter((r) => r === 'FAIL').length;
  console.log(`\n${results.length - fails} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
})();
