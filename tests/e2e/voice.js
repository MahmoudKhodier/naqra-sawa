#!/usr/bin/env node
/*
 * Round 50: voice notes in «المجلس» (site/js/voice.js, supabase/migrations/20261204120000_voice.sql).
 * Chromium's fake mic (--use-fake-device-for-media-stream) records a real Opus/WebM. Covers: recording by a tap and
 * by a hold, cancel (slide away, «إلغاء»), the 3-minute cap (shortened), sending (the file, the message, the
 * stand-in text older apps print), another member playing it, the seek bar, one playing at a time, a reply and its
 * quote, reactions, the inbox line, deleting (the author, the owner; not a plain member), the quota (one of the 30 a
 * day, bytes in the 200 MB), the mic refused / no MediaRecorder / an APK from before RECORD_AUDIO, and the export
 * lines (text, PDF report, backup). In the «المجلس» stream (V.openMajlis): a book's filter tags the note with the
 * book; the untagged stream sends with no book (b _c, the file in <circle>/_c/<me>/); a page tag goes with the note
 * (ref, b, ch; the tile follows the tag); another member plays both. Pictures of the box recording, a bubble playing
 * and one with replies.
 *
 *   node tests/e2e/voice.js       (pictures in tests/e2e/shots/voice, or SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'voice');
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
    throw new Error('timed out waiting for: ' + what);
  }
}
/* The @ of «المجلس»'s box: inside the box, it steps out while there are words (owner, 2026-12-06) */
const atTile = async (p, key) => {
  const sel = `[data-send][data-key="${key}"]`;
  await p.click(`${sel} .mj-at`);
};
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
// «المجلس» (majlis.js): one stream on the circle tab; with a book, filtered to it (its box starts tagged with the book)
const K = {
  all: '_all-all',
  b: (b) => ('_all-b' + b).replace(/[^a-z0-9_-]/gi, ''),
};
const openTalk = async (p, bid) => {
  await closeAll(p);
  await p.evaluate((b) => window.A.V.openMajlis(b, 'gen'), bid || null);
  await p.waitForSelector(`[data-send][data-stream][data-key="${bid ? K.b(bid) : K.all}"]`);
  await T(400);
};
const sql = (env, q, args) => env.fake.sql(q, args || []);
const objects = async (env, like) => (await sql(env, "select name from storage.objects where bucket_id = 'pics' and name like $1 order by name", [like])).map((r) => r.name);
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()).join(' | '));
const clearToasts = (p) => p.evaluate(() => { const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
const voices = (p, bid) => p.evaluate((b) => window.A.S.msgs.filter((m) => m.b === b && m.aud).map((m) => JSON.parse(JSON.stringify(m))), bid);
const state = (p) => p.evaluate(() => window.A.Voice._state());
const player = (p) => p.evaluate(() => window.A.Voice._player());
const mic = (p, key) => `[data-send][data-key="${key}"] .vn-mic`;
// «المجلس»'s box: 🎙 keeps its slot (send takes it once there are words); @ and 📷 sit inside the box (owner, 2026-12-06)
async function showMic(p, key) {
  await p.waitForSelector(mic(p, key), { state: 'visible' });
}
// a tap on the tile (a quick press: the recording waits for a button)
async function tapRec(p, key) {
  await showMic(p, key);
  await p.click(mic(p, key));
  await until(p, 'recording (tap)', () => { const s = window.A.Voice._state(); return s && s.rec && s.mode === 'tap'; });
}
// press and hold the tile (the mouse, as a finger's pointer events)
async function holdDown(p, key) {
  await showMic(p, key);
  await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'center' }), mic(p, key));
  await T(300);
  const box = await p.locator(mic(p, key)).boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await p.mouse.move(x, y);
  await p.mouse.down();
  try {
    await until(p, 'recording (hold)', () => { const s = window.A.Voice._state(); return s && s.rec && s.mode === 'hold'; });
  } catch (e) {
    const why = await p.evaluate(([x, y]) => ({ at: (document.elementFromPoint(x, y) || {}).className, st: window.A.Voice._state(), toasts: document.getElementById('toasts').textContent }), [x, y]);
    throw new Error(e.message + ' ' + JSON.stringify(why));
  }
  return { x, y };
}
const sent = (p, bid, n) => until(p, `${n} voice notes`, ([b, n]) => window.A.S.msgs.filter((m) => m.b === b && m.aud).length === n && !window.A.Voice._state(), [bid, n], 20000);

(async () => {
  const env = await H.start();
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  let a, b, bid, cid, key, uidA, uidB;
  const ctxOpts = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, permissions: ['microphone'] };
  try {
    await step('Owner and a member, a book with a plan', async () => {
      const A = await H.newUser(browser, env, 'va@test.local', ctxOpts);
      a = A.page;
      await a.fill('#cn-name', 'حلقة الصوت');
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
      const code = (await sql(env, 'select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'vb@test.local', Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, ctxOpts));
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(a, 'two members', () => window.A.S.members.size === 2);
      await until(b, 'the book', (id) => window.A.S.books.has(id), bid);
      for (const p of [a, b]) await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      uidA = await a.evaluate(() => window.A.S.me);
      uidB = await b.evaluate(() => window.A.S.me);
      key = K.b(bid);
      await closeAll(a);
      await closeAll(b);
    });

    let u0;
    await step('A tap records (the mic is asked for on the first use), the bar shows the timer, «إلغاء» and send; send makes the file and the message', async () => {
      await openTalk(a, bid, 'gen');
      assert(await a.$(mic(a, key)), 'no 🎙 tile in the box');
      // 🎙 sits beside 📷
      const order = await a.$$eval(`[data-send][data-key="${key}"] > *`, (els) => els.map((e) => e.className));
      const ip = order.findIndex((c) => /pic-btn/.test(c)), iv = order.findIndex((c) => /vn-mic/.test(c));
      assert(ip >= 0 && iv === ip + 1, 'not beside 📷: ' + order.join(' | '));
      u0 = await a.evaluate(() => window.A.P.pics.usage());
      await tapRec(a, key);
      await a.waitForSelector('.vrec.tap .vrec-x');
      await a.waitForSelector('.vrec.tap .vrec-go');
      assert(!(await a.isVisible(`[data-send][data-key="${key}"] > textarea`)), 'the words box shows while recording');
      await T(1800);
      const t = await a.textContent('.vrec .vrec-t');
      assert(/[١٢]/.test(t), 'timer: ' + t);
      await a.click('.vrec .vrec-go');
      await sent(a, bid, 1);
      const [m] = await voices(a, bid);
      assert(m.by === uidA && m.pt === 1 && m.text === '🎙 رسالة صوتية', 'the message: ' + JSON.stringify(m));
      // the box's tag (the book's filter) goes with it, as with words
      assert(m.ch === 'gen' && m.ref && m.ref.b === bid && !m.ref.w && !m.ref.p, 'the tag: ' + JSON.stringify(m));
      assert(m.aud.p === `${cid}/${bid}/${uidA}/${m.id}.webm` && m.aud.sec >= 1 && m.aud.sec <= 3 && m.aud.kb >= 1, 'aud: ' + JSON.stringify(m.aud));
      const files = await objects(env, `${cid}/${bid}/${uidA}/%`);
      assert(files.includes(m.aud.p), 'the file is not in the bucket');
      const meta = (await sql(env, "select metadata->>'mimetype' as t from storage.objects where name = $1", [m.aud.p]))[0];
      assert(meta && meta.t === 'audio/webm', 'type: ' + JSON.stringify(meta));
      await a.waitForSelector(`.msg[data-mid="${m.id}"] .vn`);
      assert(!(await a.$(`.msg[data-mid="${m.id}"] .bub > p`)), 'the stand-in text shows in a new app');
      return `${m.aud.sec} s, ${m.aud.kb} KB`;
    });

    await step('The quota: a voice note is one of the 30 a day, its bytes count in the circle\'s 200 MB ("pictures and voice")', async () => {
      const u1 = await a.evaluate(() => window.A.P.pics.usage());
      assert(u1.today === u0.today + 1, `today ${u0.today} → ${u1.today}`);
      assert(u1.bytes > u0.bytes, `bytes ${u0.bytes} → ${u1.bytes}`);
      const ad = await sql(env, "select kind from public.pic_admits where uid = $1", [uidA]);
      assert(ad.length === 1 && ad[0].kind === 'a', 'admits: ' + JSON.stringify(ad));
      const words = await a.evaluate(() => window.A.Pics.usageHtml());
      assert(/الصور والصوت في الحلقة/.test(words), 'the storage words: ' + words);
      return `today ${u1.today}, ${u1.bytes} bytes`;
    });

    await step('A hold records and letting go sends it', async () => {
      await openTalk(a, bid, 'gen');
      await holdDown(a, key);
      await a.waitForSelector('.vrec.hold');
      assert(/سيب تبعت/.test(await a.textContent('.vrec.hold')), 'the hold hint');
      await T(3600);
      await a.mouse.up();
      await sent(a, bid, 2);
      const ms = await voices(a, bid);
      assert(ms[1].aud.sec >= 3 && ms[1].aud.sec <= 5, 'sec: ' + ms[1].aud.sec);
      return `${ms[1].aud.sec} s`;
    });

    await step('Cancel: a hold slid away (the bar turns red, «سيب عشان تلغي»), and «إلغاء» after a tap: nothing is sent', async () => {
      const n0 = (await objects(env, `${cid}/%`)).length;
      const { x, y } = await holdDown(a, key);
      await T(900);
      await a.mouse.move(x, y - 160, { steps: 5 });
      await a.waitForSelector('.vrec.hold.away');
      assert(/سيب عشان تلغي/.test(await a.textContent('.vrec.away')), 'the cancel hint');
      await clearToasts(a);
      await a.mouse.up();
      await until(a, 'no recording', () => !window.A.Voice._state());
      assert(/اتلغى/.test(await toasts(a)), 'toast: ' + (await toasts(a)));
      await tapRec(a, key);
      await T(900);
      await a.click('.vrec .vrec-x');
      await until(a, 'no recording', () => !window.A.Voice._state());
      await T(800);
      assert((await voices(a, bid)).length === 2, 'a voice note was sent');
      assert((await objects(env, `${cid}/%`)).length === n0, 'a file was uploaded');
      assert(await a.isVisible(`[data-send][data-key="${key}"] > textarea`), 'the words box is back');
      // a press let go at once in hold mode is a tap: still recording, with buttons (then cancelled)
      return 'nothing sent';
    });

    await step('The 3-minute cap (shortened to 2.5 s by the test hook): a tap-started recording stops at the cap and waits for send (never sent by itself)', async () => {
      await a.evaluate(() => window.A.Voice._cap(2500));
      await clearToasts(a);
      await tapRec(a, key);
      await until(a, 'stopped at the cap', () => { const s = window.A.Voice._state(); return s && s.mode === 'ready' && !s.live; });
      assert(/٣ دقايق بالكتير — ابعتها/.test(await toasts(a)), 'toast: ' + (await toasts(a)));
      await T(1500);
      assert((await voices(a, bid)).length === 2, 'sent at the cap by itself');
      await a.click('.vrec.ready .vrec-go');
      await sent(a, bid, 3);
      await a.evaluate(() => window.A.Voice._cap(0));
      const ms = await voices(a, bid);
      assert(ms[2].aud.sec >= 2 && ms[2].aud.sec <= 3, 'sec: ' + ms[2].aud.sec);
      return `${ms[2].aud.sec} s`;
    });

    await step('An interrupted hold (the app hidden, or the browser cancels the pointer): the mic stops, the recording waits for send or «إلغاء», nothing goes at the cap', async () => {
      const n0 = (await voices(a, bid)).length;
      await a.evaluate(() => window.A.Voice._cap(4000));
      // the app hidden while holding
      await holdDown(a, key);
      await T(1500);
      await a.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await until(a, 'ready after hiding', () => { const s = window.A.Voice._state(); return s && s.mode === 'ready' && !s.live; });
      await a.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await a.mouse.up();
      await T(4500); // past the cap
      let st = await state(a);
      assert(st && st.mode === 'ready' && st.sec >= 1 && st.sec < 3, 'state: ' + JSON.stringify(st));
      assert((await voices(a, bid)).length === n0, 'sent without a tap');
      await a.waitForSelector('.vrec.ready .vrec-x');
      await a.click('.vrec .vrec-x');
      await until(a, 'no recording', () => !window.A.Voice._state());
      // a cancelled pointer while holding
      await a.evaluate(() => document.addEventListener('pointerdown', (e) => (window.__vpid = e.pointerId), { capture: true, once: true }));
      await holdDown(a, key);
      await T(1500);
      await a.evaluate(() => document.dispatchEvent(new PointerEvent('pointercancel', { pointerId: window.__vpid, bubbles: true })));
      await until(a, 'ready after pointercancel', () => { const s = window.A.Voice._state(); return s && s.mode === 'ready' && !s.live; });
      await a.mouse.up();
      await T(4500);
      st = await state(a);
      assert(st && st.mode === 'ready', 'state: ' + JSON.stringify(st));
      assert((await voices(a, bid)).length === n0, 'sent without a tap');
      // an explicit send still sends it
      await a.click('.vrec.ready .vrec-go');
      await sent(a, bid, n0 + 1);
      await a.evaluate(() => window.A.Voice._cap(0));
      // the rest of the test counts three: this one goes
      const ms = await voices(a, bid);
      await a.evaluate((m) => window.A.Voice.del(m), ms[ms.length - 1]);
      await until(a, 'back to three', (b) => window.A.S.msgs.filter((m) => m.b === b && m.aud).length === 3, bid);
      return 'hidden and pointercancel: kept, not sent';
    });

    let ids;
    await step('Another member plays it: the file is fetched, play/pause, the length in Arabic digits', async () => {
      ids = (await voices(a, bid)).map((m) => m.id);
      await openTalk(b, bid, 'gen');
      await until(b, 'three voice bubbles', (n) => document.querySelectorAll('.vn[data-vn]').length === n, 3);
      const len = await b.textContent(`.vn[data-vn="${ids[1]}"] .vn-t`);
      assert(/^[٠-٩]:[٠-٩]{2}$/.test(len.trim()), 'the length: ' + len);
      await b.click(`.vn[data-vn="${ids[1]}"] .vn-pp`);
      await until(b, 'playing', (id) => { const s = window.A.Voice._player(); return s.mid === id && s.playing && s.pos > 0.3; }, ids[1]);
      assert(await b.$(`.vn.on[data-vn="${ids[1]}"]`), 'the bubble does not show playing');
      assert((await b.getAttribute(`.vn[data-vn="${ids[1]}"] .vn-pp`, 'data-ic')) === 'pause', 'the button is not «وقّف»');
      const pl = await player(b);
      assert(Number.isFinite(pl.duration) && pl.duration > 2, 'duration: ' + pl.duration);
      await b.click(`.vn[data-vn="${ids[1]}"] .vn-pp`);
      await until(b, 'paused', () => !window.A.Voice._player().playing);
      return `duration ${pl.duration.toFixed(1)} s`;
    });

    await step('The seek bar: moved by hand, the player follows (and the time under it)', async () => {
      await b.evaluate((id) => {
        const r = document.querySelector(`.vn[data-vn="${id}"] .vn-seek`);
        r.value = '2.0';
        r.dispatchEvent(new Event('input', { bubbles: true }));
      }, ids[1]);
      const pl = await player(b);
      assert(Math.abs(pl.pos - 2) < 0.3, 'position: ' + pl.pos);
      const t = await b.textContent(`.vn[data-vn="${ids[1]}"] .vn-t`);
      assert(t.trim() === '٠:٠٢', 'time: ' + t);
      await b.click(`.vn[data-vn="${ids[1]}"] .vn-pp`);
      await until(b, 'playing on from there', (id) => { const s = window.A.Voice._player(); return s.mid === id && s.playing && s.pos >= 2; }, ids[1]);
      return `at ${pl.pos.toFixed(2)} s`;
    });

    await step('One plays at a time: starting another pauses the first (which keeps its place)', async () => {
      await b.click(`.vn[data-vn="${ids[0]}"] .vn-pp`);
      await until(b, 'the other one plays', (id) => { const s = window.A.Voice._player(); return s.mid === id && s.playing; }, ids[0]);
      const on = await b.$$eval('.vn.on', (els) => els.map((e) => e.dataset.vn));
      assert(on.length === 1 && on[0] === ids[0], 'playing: ' + on.join(','));
      const kept = await b.$eval(`.vn[data-vn="${ids[1]}"] .vn-seek`, (r) => +r.value);
      assert(kept >= 2, 'the first lost its place: ' + kept);
      assert((await b.evaluate(() => document.querySelectorAll('audio').length)) === 0, 'an <audio> in the page');
      await until(b, 'ended', () => !window.A.Voice._player().playing, null, 10000);
      return 'one <audio> for the app';
    });

    let rid;
    await step('Replies, reactions, the quote «🎙 رسالة صوتية ٠:٠٤», the inbox line; the stand-in text for older apps', async () => {
      // B replies with words to A's voice note, and with a voice note to A's text message
      await b.evaluate(([k, id]) => { window.A.V.replyTo = { key: k, mid: id }; window.A.V.render(); }, [key, ids[1]]);
      await b.fill(`#in-${key}`, 'صوتك واضح جدًا');
      await b.click(`[data-send][data-key="${key}"] > button.btn`);
      await until(b, 'the reply', (id) => window.A.S.msgs.some((m) => m.re === id), ids[1]);
      rid = await b.evaluate((id) => window.A.S.msgs.find((m) => m.re === id).id, ids[1]);
      const q = await b.textContent(`.msg[data-mid="${rid}"] .re`);
      assert(/🎙 رسالة صوتية [٠-٩]:[٠-٩]{2}/.test(q), 'the quote: ' + q);
      await a.evaluate((k) => { const t = document.getElementById('in-' + k); t.value = 'اسمعوا اللي جاي'; t.form.requestSubmit(); }, key);
      await until(b, 'A\'s text', () => window.A.S.msgs.some((m) => m.text === 'اسمعوا اللي جاي'));
      const tid = await b.evaluate(() => window.A.S.msgs.find((m) => m.text === 'اسمعوا اللي جاي').id);
      await b.evaluate(([k, id]) => { window.A.V.replyTo = { key: k, mid: id }; window.A.V.render(); }, [key, tid]);
      await tapRec(b, key);
      assert(/اسمعوا اللي جاي/.test(await b.textContent(`[data-send][data-key="${key}"] .replying`)), 'the reply line left while recording');
      await T(1500);
      await b.click('.vrec .vrec-go');
      await until(b, 'B\'s voice reply', (id) => window.A.S.msgs.some((m) => m.re === id && m.aud), tid);
      // a reaction on A's voice note
      await b.evaluate(([id, me]) => window.A.D.update(`msgs/${id}`, { react: { '❤️': { [me]: true } } }), [ids[1], uidB]);
      await until(a, 'the reaction on A\'s phone', (id) => !!document.querySelector(`.msg[data-mid="${id}"] .reacts`), ids[1]);
      // A's inbox: both replies, the voice one as «🎙 رسالة صوتية ٠:٠١»
      await closeAll(a);
      await a.evaluate(() => window.A.V.openInbox());
      await a.waitForSelector('.inbox li');
      const ib = await a.$$eval('.inbox li', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ')));
      assert(ib.some((t) => /🎙 رسالة صوتية [٠-٩]:[٠-٩]{2}/.test(t)), 'inbox: ' + ib.join(' | '));
      assert(ib.some((t) => /صوتك واضح/.test(t)), 'inbox (words): ' + ib.join(' | '));
      await closeAll(a);
      // what an older app prints: the message's own text
      const raw = (await sql(env, "select data->>'text' as t, data->>'pt' as pt from public.docs where col = 'msgs' and data ? 'aud' limit 1"))[0];
      assert(raw.t === '🎙 رسالة صوتية' && raw.pt === '1', 'stand-in: ' + JSON.stringify(raw));
      return 'quote, inbox, reaction';
    });

    await step('Pictures: the box recording, a bubble playing, a bubble with replies (phone upright, light and dark)', async () => {
      for (const th of ['light', 'dark']) {
        await setTheme(a, th);
        await setTheme(b, th);
        await openTalk(a, bid, 'gen');
        await tapRec(a, key);
        await T(2300);
        await pic(a, `v-recording-phone-${th}`);
        await a.click('.vrec .vrec-x');
        await until(a, 'no recording', () => !window.A.Voice._state());
        await openTalk(b, bid, 'gen');
        await b.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), ids[1]);
        await b.click(`.vn[data-vn="${ids[1]}"] .vn-pp`);
        await until(b, 'playing', (id) => { const s = window.A.Voice._player(); return s.mid === id && s.playing && s.pos > 1; }, ids[1]);
        await pic(b, `v-playing-phone-${th}`);
        if ((await player(b)).playing) await b.click(`.vn[data-vn="${ids[1]}"] .vn-pp`);
        await a.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'start' }), ids[1]);
        await T(300);
        await pic(a, `v-replies-phone-${th}`);
      }
      await setTheme(a, 'light');
      await setTheme(b, 'light');
      return OUT;
    });

    await step('Delete: a plain member can\'t (no item); the owner deletes the member\'s voice note, the author their own: the files go too', async () => {
      await openTalk(b, bid, 'gen');
      await b.click(`.msg[data-mid="${ids[0]}"] .msg-more`);
      await b.waitForSelector('.menu-sheet .mi');
      assert(!(await b.$('.menu-sheet .mi.danger')), 'a member may delete A\'s voice note');
      const items = await b.$$eval('.menu-sheet .mi', (els) => els.map((e) => e.textContent.trim()));
      assert(!items.some((t) => /عدّل/.test(t)), 'edit offered on a voice note: ' + items.join(','));
      await closeAll(b);
      const bv = (await voices(a, bid)).find((m) => m.by === uidB);
      await openTalk(a, bid, 'gen');
      await a.click(`.msg[data-mid="${bv.id}"] .msg-more`);
      await a.click('.menu-sheet .mi.danger');
      await a.click('[data-yes]');
      await until(a, 'B\'s voice note gone', (id) => !window.A.S.msgs.some((m) => m.id === id), bv.id);
      assert(!(await objects(env, bv.aud.p)).length, 'B\'s file is still there');
      const mine = (await voices(a, bid))[2];
      await a.click(`.msg[data-mid="${mine.id}"] .msg-more`);
      await a.click('.menu-sheet .mi.danger');
      await a.click('[data-yes]');
      await until(a, 'A\'s voice note gone', (id) => !window.A.S.msgs.some((m) => m.id === id), mine.id);
      assert(!(await objects(env, mine.aud.p)).length, 'A\'s file is still there');
      assert((await sql(env, "select 1 from public.docs where col = 'msgs' and id = any($1) and not deleted", [[bv.id, mine.id]])).length === 0, 'docs still live');
      await until(b, 'gone on B\'s phone too', (id) => !document.querySelector(`.vn[data-vn="${id}"]`), mine.id);
      return 'files and messages';
    });

    await step('At 30 today the send says so and the recording stays (send again / «إلغاء»)', async () => {
      const left = 30 - (await b.evaluate(() => window.A.P.pics.usage())).today;
      await sql(env, "insert into public.pic_admits (uid, circle_id, kind) select $1::uuid, $2::uuid, 'c' from generate_series(1, $3::int)", [uidB, cid, left]);
      await clearToasts(b);
      await tapRec(b, key);
      await T(1300);
      await b.click('.vrec .vrec-go');
      await until(b, 'the toast', () => /٣٠ صورة ورسالة صوتية/.test(document.getElementById('toasts').textContent), null, 10000);
      await b.waitForSelector('.vrec.ready .vrec-go');
      await b.click('.vrec .vrec-x');
      await until(b, 'no recording', () => !window.A.Voice._state());
      return `${left} admitted by hand`;
    });

    await step('The mic refused, no MediaRecorder, an APK from before RECORD_AUDIO: a short line, no recording', async () => {
      await openTalk(a, bid, 'gen');
      const tryOnce = async (setup, re, what) => {
        await clearToasts(a);
        await a.evaluate(setup);
        await a.click(mic(a, key));
        await until(a, what, (re) => new RegExp(re).test(document.getElementById('toasts').textContent), re, 8000);
        await until(a, 'no recording', () => !window.A.Voice._state());
      };
      await tryOnce(() => { window.__gum = navigator.mediaDevices.getUserMedia; navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('no'), { name: 'NotAllowedError' })); }, 'اسمح بالميكروفون', 'the how-to line');
      await a.evaluate(() => (navigator.mediaDevices.getUserMedia = window.__gum));
      await tryOnce(() => { window.__mr = window.MediaRecorder; delete window.MediaRecorder; }, 'مش بيعرف يسجّل', 'the no-recorder line');
      await a.evaluate(() => (window.MediaRecorder = window.__mr));
      await tryOnce(() => { const P = window.A.P; P.__native = P.native; P.__plugin = P.plugin; P.native = true; P.plugin = (n) => (n === 'AppUpdate' ? { canInstall: async () => ({}) } : null); }, 'حدّث التطبيق عشان تسجّل', 'the update line');
      await a.evaluate(() => { const P = window.A.P; P.native = P.__native; P.plugin = P.__plugin; });
      return 'three lines';
    });

    await step('Export: the text, the PDF report and the backup list each voice note as a line, never the audio', async () => {
      const r = await a.evaluate(async (bid) => {
        const E = window.A.Export;
        const mk = (fmt) => ({ b: bid, who: 'all', people: new Set(), kinds: new Set(['quote', 'hl', 'note', 'q', 'take']), replies: true, stars: false, fmt });
        const o = mk('text');
        const gg = E.gather(o);
        const gs = E.groups(gg.notes, o, gg.ink, gg.pics, gg.aud);
        const text = E.asText(gs, o);
        const bk = E.asBackup(gs, mk('backup'));
        // the report: what is written on its pages
        const drawn = [];
        const fill = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (t, ...rest) {
          drawn.push(String(t));
          return fill.call(this, t, ...rest);
        };
        let pdf;
        try {
          pdf = await E.asReport(gs, mk('pdf'));
        } finally {
          CanvasRenderingContext2D.prototype.fillText = fill;
        }
        const stars = E.gather(Object.assign(mk('text'), { stars: true })).aud.length;
        return { n: gg.aud.length, text, bk: bk.aud, drawn, pdf: pdf.size, stars };
      }, bid);
      assert(r.n === 2, 'voice notes gathered: ' + r.n);
      assert(/━━ 🎙 الرسايل الصوتية ━━/.test(r.text), 'text section:\n' + r.text);
      const lines = r.text.split('\n').filter((l) => /^• 🎙 رسالة صوتية [٠-٩]:[٠-٩]{2} — عام — (محمود|سارة)/.test(l));
      assert(lines.length === 2, 'text lines:\n' + r.text);
      assert(!/\.webm|https?:/.test(r.text), 'a path in the text');
      assert(r.bk.length === 2 && r.bk.every((x) => /🎙 رسالة صوتية/.test(x.line) && x.sec >= 1 && !('p' in x)), 'backup: ' + JSON.stringify(r.bk));
      assert(!JSON.stringify(r.bk).includes('.webm'), 'a path in the backup');
      assert(r.drawn.some((t) => /رسالة صوتية [٠-٩]:[٠-٩]{2}/.test(t)) && r.drawn.some((t) => /الرسايل الصوتية/.test(t)), 'the report: ' + r.drawn.filter((t) => /صوت/.test(t)).join(' | '));
      assert(r.stars === 0, 'voice notes under «⭐ only»');
      // the export sheet counts them and says they go as lines
      await closeAll(a);
      await a.evaluate((b) => window.A.V.exportSheet({ b }), bid);
      await a.waitForSelector('.ex');
      await a.click('.ex [data-fmt="text"]');
      await a.waitForSelector('.ex-naud');
      assert(/رسالتين صوتيتين/.test(await a.textContent('.ex-naud')), 'count: ' + (await a.textContent('.ex-naud')));
      assert(await a.$('.ex-aud'), 'no «lines only» hint');
      await closeAll(a);
      return `${lines.length} lines; report ${Math.round(r.pdf / 1024)} KB`;
    });

    let untagged, paged;
    await step('The whole stream, no tag: 🎙 is there, and the note goes with no book (b _c, its file in <circle>/_c/<me>/)', async () => {
      await openTalk(a, null);
      assert(!(await a.$(`[data-send][data-key="${K.all}"] .mj-draft .mj-dp`)), 'the box has a tag');
      assert(await a.$(mic(a, K.all)), 'no 🎙 tile in the untagged box');
      assert((await a.getAttribute(mic(a, K.all), 'data-b')) === '_c', 'the tile is not for _c');
      const n0 = await a.evaluate(() => window.A.S.msgs.filter((m) => m.b === '_c' && m.aud).length);
      await tapRec(a, K.all);
      await T(1500);
      await a.click('.vrec .vrec-go');
      await sent(a, '_c', n0 + 1);
      const m = (await voices(a, '_c')).pop();
      assert(m.by === uidA && m.ch === 'gen' && !m.ref, 'the message: ' + JSON.stringify(m));
      assert(m.aud.p === `${cid}/_c/${uidA}/${m.id}.webm`, 'path: ' + m.aud.p);
      assert((await objects(env, `${cid}/_c/%`)).includes(m.aud.p), 'the file is not in the bucket');
      await a.waitForSelector(`.msg[data-mid="${m.id}"] .vn`);
      assert(!(await a.$(`.msg[data-mid="${m.id}"] .mj-tag`)), 'a tag pill on an untagged note');
      untagged = m;
      return m.aud.p.split('/').slice(1).join('/');
    });

    await step('Export of an untagged voice note: a whole-circle export (text, PDF report, backup) has it under «المجلس»; a book\'s export leaves it out', async () => {
      const r = await a.evaluate(async (bid) => {
        const E = window.A.Export;
        const mk = (fmt, b) => ({ b, who: 'all', people: new Set(), kinds: new Set(['quote', 'hl', 'note', 'q', 'take']), replies: true, stars: false, fmt });
        const run = (fmt, b) => {
          const o = mk(fmt, b);
          const gg = E.gather(o);
          return { o, gg, gs: E.groups(gg.notes, o, gg.ink, gg.pics, gg.aud) };
        };
        const all = run('text', '');
        const one = run('text', bid);
        const bk = run('backup', '');
        const pdf = run('pdf', '');
        const drawn = [];
        const fill = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (t, ...rest) {
          drawn.push(String(t));
          return fill.call(this, t, ...rest);
        };
        try {
          await E.asReport(pdf.gs, pdf.o);
        } finally {
          CanvasRenderingContext2D.prototype.fillText = fill;
        }
        const back = E.asBackup(bk.gs, bk.o);
        return { all: E.asText(all.gs, all.o), one: E.asText(one.gs, one.o), oneC: one.gg.aud.filter((m) => m.b === '_c').length, bkBook: back.books.find((x) => x.key === '_c') || null, bkAud: back.aud.filter((x) => x.key === '_c'), drawnMj: drawn.includes('المجلس') };
      }, bid);
      const sec = r.all.split('💬 المجلس')[1] || '';
      assert(sec && /^• 🎙 رسالة صوتية [٠-٩]:[٠-٩]{2} — عام — محمود/m.test(sec), 'whole-circle text:\n' + r.all);
      assert(!/كتاب اتشال/.test(r.all), 'a removed-book heading: ' + r.all);
      assert(!/المجلس/.test(r.one) && r.oneC === 0, 'the book export has it:\n' + r.one);
      assert(r.bkBook && r.bkBook.majlis && r.bkBook.ext && r.bkAud.length === 1 && /🎙/.test(r.bkAud[0].line), 'backup: ' + JSON.stringify([r.bkBook, r.bkAud]));
      assert(r.drawnMj, 'no «المجلس» page in the report');
      return 'under «المجلس»';
    });

    await step('A page tag: the tile follows the tag, and the note carries ref {b, p}, b and the portion\'s ch (the tag pill shows)', async () => {
      await atTile(a, K.all);
      await a.click(`.mj-pk [data-act="mj-pk-b"][data-b="${bid}"]`);
      await a.fill('.mj-pk [data-mj-page]', '6');
      await a.click('.mj-pk [data-act="mj-pk-page"]');
      await a.waitForSelector(`[data-send][data-key="${K.all}"] .mj-draft .mj-dp`);
      assert(/ص ٦/.test(await a.textContent(`[data-send][data-key="${K.all}"] .mj-draft`)), 'draft: ' + (await a.textContent('.mj-draft')));
      // the box was drawn again: the tile now writes to the book
      await until(a, 'the tile on the book', ([s, b]) => (document.querySelector(s) || {}).dataset?.b === b, [mic(a, K.all), bid]);
      await tapRec(a, K.all);
      await T(1500);
      await a.click('.vrec .vrec-go');
      await until(a, 'the page-tagged note', (b) => window.A.S.msgs.some((m) => m.aud && m.ref && m.ref.b === b && m.ref.p === 6) && !window.A.Voice._state(), bid, 20000);
      const m = await a.evaluate((b) => JSON.parse(JSON.stringify(window.A.S.msgs.find((m) => m.aud && m.ref && m.ref.b === b && m.ref.p === 6))), bid);
      const w6 = await a.evaluate((b) => { const bk = window.A.S.books.get(b); return window.A.G.wirds(bk).find((w) => 6 >= w.from && 6 <= w.to).id; }, bid);
      assert(m.b === bid && m.ch === w6 && !m.ref.w, 'b/ch: ' + JSON.stringify(m));
      assert(m.aud.p === `${cid}/${bid}/${uidA}/${m.id}.webm`, 'path: ' + m.aud.p);
      await a.waitForSelector(`.msg[data-mid="${m.id}"] .mj-tag`);
      assert(/ص ٦/.test(await a.textContent(`.msg[data-mid="${m.id}"] .mj-tag`)), 'the pill: ' + (await a.textContent(`.msg[data-mid="${m.id}"] .mj-tag`)));
      // sent: the box goes back to no tag, and the tile with it
      await until(a, 'the box untagged', (s) => !document.querySelector(s + ' .mj-draft .mj-dp'), `[data-send][data-key="${K.all}"]`);
      assert((await a.getAttribute(mic(a, K.all), 'data-b')) === '_c', 'the tile kept the book');
      paged = m;
      return `ch ${m.ch}`;
    });

    await step('Another member plays both (the page-tagged one is locked «من غير حرق» until spoilers are allowed)', async () => {
      await openTalk(b, null);
      await until(b, 'both on B\'s phone', ([x, y]) => !!document.querySelector(`.msg[data-mid="${x}"]`) && !!document.querySelector(`.msg[data-mid="${y}"]`), [untagged.id, paged.id]);
      assert(await b.$(`.msg.locked[data-mid="${paged.id}"]`), 'page 6 is not locked for B');
      assert(!(await b.$(`.msg[data-mid="${paged.id}"] .vn`)), 'a locked note shows its player');
      await b.evaluate(() => { window.A.U.store.set('noSpoil', false); window.A.V.render(); });
      await b.waitForSelector(`.vn[data-vn="${paged.id}"]`);
      await b.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), untagged.id);
      await b.click(`.vn[data-vn="${untagged.id}"] .vn-pp`);
      await until(b, 'the untagged one plays', (id) => { const s = window.A.Voice._player(); return s.mid === id && s.playing && s.pos > 0.3; }, untagged.id);
      await b.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), paged.id);
      await b.click(`.vn[data-vn="${paged.id}"] .vn-pp`);
      await until(b, 'the page-tagged one plays', (id) => { const s = window.A.Voice._player(); return s.mid === id && s.playing && s.pos > 0.3; }, paged.id);
      assert(!(await b.$(`.vn.on[data-vn="${untagged.id}"]`)), 'the first still shows playing');
      assert(/ص ٦/.test(await b.textContent(`.msg[data-mid="${paged.id}"] .mj-tag`)), 'no tag pill on B\'s phone');
      await b.click(`.vn[data-vn="${paged.id}"] .vn-pp`);
      await until(b, 'paused', () => !window.A.Voice._player().playing);
      await b.evaluate(() => { window.A.U.store.set('noSpoil', true); window.A.V.render(); });
      return 'both played';
    });

    await step('No console errors', async () => {
      const errs = [...(a.__errors || []), ...(b.__errors || [])].filter((e) => !/favicon|fonts|404|status of 4\d\d/.test(e));
      assert(!errs.length, errs.slice(0, 4).join('\n'));
    });
  } finally {
    await browser.close();
    await env.stop();
    const fail = results.filter((r) => r === 'FAIL').length;
    console.log(`\n==== ${results.length - fail} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
