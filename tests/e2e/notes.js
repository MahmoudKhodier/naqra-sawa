/* Notes in the news and their sheet, on a phone with touch:
 * a short note opens with a tap; one row of buttons on the card (like, reply, page, share, edit); «الصفحة» opens
 * the book at the note itself (zoomed in too); the sheet closes with a swipe down; «عدّل» moves a note between
 * the whole circle and «ليا بس», and deletes it.
 *
 *   node tests/e2e/notes.js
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

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bookId, nid;
  try {
    await step('A circle with a book; a short note of mine on p. 20, low on the page', async () => {
      const A = await H.newUser(browser, env, 'na@test.local', { viewport: { width: 390, height: 844 }, hasTouch: true });
      a = A.page;
      await a.fill('#cn-name', 'حلقة الملاحظات');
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
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      // read up to there, so no-spoilers doesn't close it
      await a.evaluate((id) => window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd(c.seen, Array.from({ length: 30 }, (_, i) => i + 1)) })), bookId);
      nid = await a.evaluate(async (id) => {
        const { D, S, U } = window.A;
        const n = D.newId();
        await D.set(`notes/${n}`, { b: id, page: 20, kind: 'note', text: 'ملاحظة صغيرة', rect: { x: 0.8, y: 0.85, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: {} });
        return n;
      }, bookId);
      await until(a, 'note in', (id) => window.A.S.notes.has(id), nid);
      // a friend in the circle (for reactions)
      const cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'nb@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 } });
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await b.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await until(a, 'two members', () => window.A.S.members.size === 2);
    });

    await step('The card: one row of buttons; a tap on a short note opens it', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle'));
      const card = `.feed .ncard:has([data-nid="${nid}"])`;
      await a.waitForSelector(card);
      const row = await a.$eval(`${card} .nc-acts`, (f) => {
        const bs = [...f.querySelectorAll('button')];
        return { acts: bs.map((b) => b.dataset.act), tops: new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top))).size };
      });
      const has = await a.$eval(`${card} .nc-acts`, (f) => !!f.querySelector('[data-rx="note"]'));
      // the card's row: reply, then the page, share as picture and edit (mine) on the far side
      assert(!has && ['open-note', 'note-page', 'note-share', 'note-edit'].every((x) => row.acts.includes(x)), 'buttons: ' + row.acts + (has ? ' (a reaction button on my own note with none)' : ''));
      assert(row.tops === 1, 'buttons on ' + row.tops + ' rows');
      await H.shot(a, 'notes-card');
      await a.click(`${card} .nc-text`);
      await a.waitForSelector('.sheet .nt');
      assert(!(await a.$('.sheet .nt [data-del]')), '«امسح» is still in the note\'s sheet');
    });

    await step('The sheet closes with a swipe down', async () => {
      const cdp = await a.context().newCDPSession(a);
      const r = await a.$eval('.sheet', (e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + 30 }; });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [r] });
      for (let i = 1; i <= 8; i++) {
        await T(20);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: r.x, y: r.y + i * 25 }] });
      }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      await until(a, 'closed', () => !window.A.V.sheets.length, null, 3000);
    });

    await step('A long list scrolled down still closes from its handle (bottom sheet: the header; the inbox: its foot)', async () => {
      const cdp = await a.context().newCDPSession(a);
      const drag = async (x, y, dy) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 8; i++) {
          await T(20);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * dy }] });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      const rows = Array.from({ length: 40 }, (_, i) => `<p style="margin:0;padding:12px 0">row ${i}</p>`).join('');
      for (const top of [false, true]) {
        await a.evaluate(([html, top]) => window.A.V.sheet({ title: 'long', html, top }), [rows, top]);
        await T(400);
        // scroll the list away from the edge the swipe would need
        await a.evaluate((top) => { const s = document.querySelector('.sheet'); s.scrollTop = top ? 0 : s.scrollHeight / 2; }, top);
        await T(200);
        const r = await a.$eval('.sheet', (e, top) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: top ? b.bottom - 12 : b.top + 20, mid: e.scrollTop > 0 || top }; }, top);
        assert(r.mid, 'the list did not scroll');
        await drag(r.x, r.y, top ? -25 : 25);
        await until(a, (top ? 'top' : 'bottom') + ' sheet closed', () => !window.A.V.sheets.length, null, 3000);
        await T(300);
      }
      await cdp.detach();
    });

    await step('A list inside a sheet (a note\'s replies) scrolls back up without closing the sheet; at its top, or from the header, it closes', async () => {
      const cdp = await a.context().newCDPSession(a);
      const drag = async (x, y, dy) => {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let i = 1; i <= 8; i++) {
          await T(20);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + i * dy }] });
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      const rows = Array.from({ length: 30 }, (_, i) => `<p style="margin:0;padding:12px 0">reply ${i}</p>`).join('');
      const open = async () => {
        await a.evaluate((html) => window.A.V.sheet({ title: 'note', html: `<p>the note</p><div id="t-inner" style="max-height:40vh;overflow-y:auto;overscroll-behavior:contain">${html}</div>` }), rows);
        await T(400);
        await a.evaluate(() => (document.querySelector('#t-inner').scrollTop = 600));
        await T(150);
      };
      const inner = () => a.$eval('#t-inner', (e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + 30, top: e.scrollTop, sheet: document.querySelector('.sheet').scrollTop }; });
      await open();
      let r = await inner();
      assert(r.top > 0 && r.sheet <= 0, 'set-up: inner ' + r.top + ', sheet ' + r.sheet);
      await drag(r.x, r.y, 20);
      await T(500);
      const after = await a.evaluate(() => ({ n: window.A.V.sheets.length, top: document.querySelector('#t-inner') && document.querySelector('#t-inner').scrollTop, tf: document.querySelector('.sheet').style.transform }));
      assert(after.n === 1, 'the sheet closed while its inner list was scrolled');
      assert(!after.tf || after.tf === 'none' || /\(0px\)/.test(after.tf), 'the sheet moved: ' + after.tf);
      assert(after.top < r.top, `the inner list did not scroll back (${r.top} → ${after.top})`);
      const top0 = r.top;
      // the list back at its top: the same pull now closes the sheet
      await a.evaluate(() => (document.querySelector('#t-inner').scrollTop = 0));
      await T(150);
      r = await inner();
      await drag(r.x, r.y, 25);
      await until(a, 'closed from the inner list at its top', () => !window.A.V.sheets.length, null, 3000);
      await T(300);
      // the header closes it whatever the inner list's scroll
      await open();
      const h = await a.$eval('.sheet .sh-head', (e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 3, y: b.top + 12 }; });
      await drag(h.x, h.y, 25);
      await until(a, 'closed from the header', () => !window.A.V.sheets.length, null, 3000);
      await T(300);
      await cdp.detach();
      return `inner list ${top0}→${after.top} without closing`;
    });

    await step('«الصفحة» opens the book at the note itself, zoomed in too', async () => {
      // read it zoomed in, like the owner does
      await a.evaluate((id) => window.A.U.store.set('zoom:' + id, 1.8), bookId);
      await a.click(`.feed .ncard:has([data-nid="${nid}"]) [data-act="note-page"]`);
      await until(a, 'painted', () => window.A.R.isOpen() && [...document.querySelectorAll('.pg canvas')].some((x) => x.width > 100), null, 20000);
      await T(700);
      const at = await a.evaluate(() => window.A.R._anchor());
      // the screen's point 40% down sits on the note (p. 20, near y 0.85)
      const mid = await a.evaluate(() => {
        const sc = document.querySelector('#rd-scroll');
        const st = window.A.R._state();
        return { cur: st.cur };
      });
      const shown = await a.evaluate((id) => {
        const el = document.querySelector(`.pg [data-nid="${id}"]`);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: r.top, left: r.left, vh: innerHeight, vw: innerWidth };
      }, nid);
      assert(shown && shown.top > 0 && shown.top < shown.vh && shown.left > -10 && shown.left < shown.vw, 'the note is not on screen: ' + JSON.stringify(shown) + ' ' + JSON.stringify(at));
      await H.shot(a, 'notes-page');
      // the note opened in the reader on its own page: «ورّيني مكانها» (not «روح لصفحة ٢٠»), which flashes its mark
      await a.evaluate((id) => window.A.V.openNote(id), nid);
      await a.waitForSelector('.sheet [data-gopage]');
      const lbl = (await a.textContent('.sheet [data-gopage]')).trim();
      assert(/ورّيني مكانها/.test(lbl), 'the page button on its own page: ' + lbl);
      await a.click('.sheet [data-gopage]');
      await until(a, 'its mark flashes', (id) => !!document.querySelector(`.pg [data-nid="${id}"].flash`), nid, 6000);
      await a.evaluate(() => window.A.R.close(true));
      return `p. ${mid.cur}, note at ${Math.round(shown.top)}px; «${lbl}»`;
    });

    await step('«عدّل»: only me, back to the circle, then delete from inside', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle'));
      // «عدّل» is on the card (and behind ⋯ in the note's sheet too)
      await a.click(`.feed .ncard:has([data-nid="${nid}"]) .nc-text`);
      await a.click('.sheet [data-ntmore]');
      await a.waitForSelector('.sheet [data-editnote]');
      await closeAll(a);
      await a.click(`.feed .ncard:has([data-nid="${nid}"]) [data-act="note-edit"]`);
      await a.waitForSelector('.sheet [data-vis="me"]');
      await a.click('.sheet [data-vis="me"]');
      await a.click('.sheet [data-save]');
      await until(a, 'private', (id) => !window.A.S.notes.has(id) && !!(window.A.S.priv && window.A.S.priv.notes && window.A.S.priv.notes[id]), nid);
      await a.evaluate((id) => window.A.V.editNote(Object.assign({ id, by: window.A.S.me, priv: true }, window.A.S.priv.notes[id])), nid);
      await a.waitForSelector('.sheet [data-vis="all"]');
      await a.click('.sheet [data-vis="all"]');
      await a.click('.sheet [data-save]');
      await until(a, 'shared again', (id) => window.A.S.notes.has(id) && !(window.A.S.priv.notes || {})[id], nid);
      const n = await a.evaluate((id) => window.A.S.notes.get(id), nid);
      assert(n.text === 'ملاحظة صغيرة' && n.page === 20 && n.by === (await a.evaluate(() => window.A.S.me)), 'note: ' + JSON.stringify(n));
      await a.evaluate((id) => window.A.V.editNote(window.A.S.notes.get(id)), nid);
      await a.waitForSelector('.sheet [data-del]');
      await a.click('.sheet [data-del]');
      await a.click('.sheet [data-yes]');
      await until(a, 'deleted', (id) => !window.A.S.notes.has(id), nid);
    });

    await step('«انسخ» copies the words; the owner pins a note on top of the news for a day; it goes when the time is up', async () => {
      await a.context().grantPermissions(['clipboard-read', 'clipboard-write']);
      const id2 = await a.evaluate(async (id) => {
        const { D, S, U } = window.A;
        const n = D.newId();
        await D.set(`notes/${n}`, { b: id, page: 12, kind: 'note', text: 'ملاحظة مهمة للحلقة كلها', rect: { x: 0.5, y: 0.3, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: {} });
        return n;
      }, bookId);
      await until(a, 'in', (id) => window.A.S.notes.has(id), id2);
      await closeAll(a);
      await a.evaluate((id) => window.A.V.openNote(id), id2);
      await a.click('.sheet [data-ntmore]');
      await a.click('.sheet [data-copy]');
      await T(300);
      const clip = await a.evaluate(() => navigator.clipboard.readText().catch(() => ''));
      assert(clip === 'ملاحظة مهمة للحلقة كلها', 'clipboard: ' + clip);
      await a.click('.sheet [data-pin]');
      await a.click('.menu-sheet .mi:has-text("يوم")');
      await until(a, 'pinned', (id) => ((window.A.S.circle || {}).pins || []).some((p) => p.nid === id), id2);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle'));
      await a.waitForSelector(`.pinned .ncard [data-nid="${id2}"]`);
      assert(!(await a.$(`#news-list [data-nid="${id2}"]`)), 'also in the news below');
      await H.shot(a, 'notes-pinned');
      // the day is over: it goes back among the news
      await a.evaluate(async () => {
        const { D, S, V } = window.A;
        await D.set('meta/circle', Object.assign({}, V.clean(S.circle), { pins: S.circle.pins.map((p) => Object.assign({}, p, { until: '2020-01-01T00:00:00.000Z' })) }));
      });
      await until(a, 'unpinned', () => !document.querySelector('.pinned'));
    });

    await step('Share as pictures: a long note over several, square, night, the cover colours; the sheet\'s few choices', async () => {
      const long = Array.from({ length: 14 }, (_, i) => `فقرة ${i + 1}: جَهّز الجيش قوامه ثلاثة آلاف مقاتل، ووضع نظامًا فريدًا للقيادة المتعاقبة لحماية الراية، ثم كانت المعركة.`).join('\n\n');
      const r = await a.evaluate(async ({ id, text }) => {
        const { V, S, U } = window.A;
        const n = { id: 'x', b: id, page: 7, kind: 'note', text, by: S.me, at: U.nowIso() };
        const dims = async (b) => { const im = await createImageBitmap(b); return [im.width, im.height]; };
        const story = await V.storyCards(n, { size: 'story', theme: 'paper' });
        const sq = await V.storyCards(n, { size: 'square', theme: 'night' });
        const one = await V.storyCards(Object.assign({}, n, { text: 'جملة قصيرة' }), { size: 'story', theme: 'cover' });
        const toUrl = (b) => new Promise((res) => { const f = new FileReader(); f.onload = () => res(f.result); f.readAsDataURL(b); });
        return { n: story.length, sq: sq.length, sqDims: await dims(sq[0]), stDims: await dims(story[0]), one: one.length, shots: [await toUrl(story[0]), await toUrl(story[1]), await toUrl(sq[0]), await toUrl(one[0])] };
      }, { id: bookId, text: long });
      assert(r.n >= 2 && r.n <= 6, 'story pages ' + r.n);
      assert(r.sqDims.join() === '1080,1080' && r.stDims.join() === '1080,1920', 'sizes ' + r.sqDims + ' / ' + r.stDims);
      assert(r.one === 1, 'a short note made ' + r.one + ' pictures');
      const fs = require('fs');
      r.shots.forEach((d, i) => fs.writeFileSync(path.join(H.SHOTS, `notes-story-${i + 1}.png`), Buffer.from(d.split(',')[1], 'base64')));
      // the sheet: a few choices up front, the rest folded away
      const nid3 = await a.evaluate(async ({ id, text }) => {
        const { D, S, U } = window.A;
        const n = D.newId();
        await D.set(`notes/${n}`, { b: id, page: 7, kind: 'note', text, rect: { x: 0.5, y: 0.5, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: {} });
        return n;
      }, { id: bookId, text: long });
      await until(a, 'in', (id) => window.A.S.notes.has(id), nid3);
      await closeAll(a);
      await a.evaluate((id) => window.A.V.storySheet(window.A.S.notes.get(id)), nid3);
      await until(a, 'pictures', () => document.querySelectorAll('#story-prev img').length >= 2, null, 15000);
      assert(!(await a.isVisible('.st-sws')), 'the switches are not folded away');
      await a.click('[data-size="square"]');
      await until(a, 'square', () => document.querySelector('#story-prev.sq img'), null, 15000);
      const lay = await a.evaluate(() => { const box = document.querySelector('#story-prev'); const im = [...box.querySelectorAll('img')]; return { disp: getComputedStyle(box).display, tops: new Set(im.map((i) => Math.round(i.getBoundingClientRect().top))).size, w: Math.round(im[0].getBoundingClientRect().width) }; });
      if (lay.tops !== 1) lay.rules = await a.evaluate(() => { const out = []; for (const ss of document.styleSheets) { try { for (const r of ss.cssRules) if (r.cssText && r.cssText.includes('story-prev')) out.push(r.cssText.slice(0, 120)); } catch (e) { out.push('x ' + ss.href); } } return out; });
      assert(lay.tops === 1, 'pictures not side by side: ' + JSON.stringify(lay));
      await H.shot(a, 'notes-story-sheet');
      await closeAll(a);
      return `${r.n} story pictures, ${r.sq} square`;
    });

    await step('Reactions: a friend\'s note — a tap is 👍, hold and slide to 😂, nothing gets selected; not on my own; replies, chat, «خلّص الورد» (the line does not move)', async () => {
      // Sara's note with Sara's reply, and her finished portion
      const id4 = await b.evaluate(async (id) => {
        const { D, S, U } = window.A;
        const n = D.newId();
        await D.set(`notes/${n}`, { b: id, page: 9, kind: 'note', text: 'جملة حلوة من سارة', rect: { x: 0.5, y: 0.5, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: { r1: { by: S.me, text: 'رد صغير', at: U.nowIso() } } });
        await window.A.D.saveProg(id, (c) => ({ seen: window.A.U.rangesAdd(c.seen, Array.from({ length: 30 }, (_, i) => i + 1)) }));
        await window.A.V.markWird(id, window.A.S.books.get(id).wirds[0].id);
        await D.set(`msgs/${D.newId()}`, { b: '_c', ch: 'gen', by: S.me, text: 'أهلًا يا جماعة', at: U.nowIso(), re: '', react: {} });
        return n;
      }, bookId);
      await until(a, 'in', (id) => window.A.S.notes.has(id) && window.A.S.msgs.some((m) => m.text === 'أهلًا يا جماعة'), id4);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle'));
      const pill = `.feed .ncard:has([data-nid="${id4}"]) [data-rx="note"]`;
      await a.waitForSelector(pill);
      await a.click(pill);
      await until(a, '👍', (id) => { const n = window.A.S.notes.get(id); return n.rx && n.rx[window.A.S.me] === '👍' && n.likes[window.A.S.me]; }, id4);
      // hold, slide to 😂, let go — and no text gets selected on the way
      const cdp = await a.context().newCDPSession(a);
      const b0 = await a.$eval(pill, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [b0] });
      await T(650);
      await a.waitForSelector('#rx-gbar .rx-i');
      const t = await a.$eval('#rx-gbar [data-e="😂"]', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      for (let i = 1; i <= 8; i++) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: b0.x + ((t.x - b0.x) * i) / 8, y: b0.y + ((t.y - b0.y) * i) / 8 }] });
        await T(30);
      }
      const sel = await a.evaluate(() => String(window.getSelection()) + '|' + getComputedStyle(document.querySelector('.feed .nc-text')).userSelect);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await cdp.detach();
      assert(/^\|none$/.test(sel), 'text selectable while sliding: ' + sel);
      await until(a, '😂', (id) => window.A.S.notes.get(id).rx[window.A.S.me] === '😂', id4);
      await until(b, 'Sara sees 😂', (id) => ((window.A.S.notes.get(id) || {}).rx || {})[Object.keys(window.A.S.notes.get(id).rx)[0]] === '😂', id4);
      await T(400);
      await H.shot(a, 'notes-react');
      const look = await a.$eval(pill, (e) => e.textContent.replace(/\s+/g, ''));
      assert(/😂/.test(look) && !/👍/.test(look), 'pill: ' + look);
      // a tap now takes it back
      await a.click(pill);
      await until(a, 'taken back', (id) => !window.A.S.notes.get(id).likes[window.A.S.me], id4);
      // my own note: no reacting, the button only shows who reacted
      const myId = await a.evaluate(async (bk) => {
        const { D, S, U } = window.A;
        const n = D.newId();
        await D.set(`notes/${n}`, { b: bk, page: 8, kind: 'note', text: 'ملاحظتي أنا', rect: { x: 0.5, y: 0.4, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: {} });
        return n;
      }, bookId);
      await until(b, 'Sara has it', (n) => window.A.S.notes.has(n), myId);
      const nid = myId;
      const own = `.feed .ncard:has([data-nid="${nid}"])`;
      await b.evaluate((n) => window.A.D.update(`notes/${n}`, { rx: { [window.A.S.me]: '❤️' }, likes: { [window.A.S.me]: window.A.U.nowIso() } }), nid);
      await until(a, 'Sara ❤️ on mine', (n) => Object.values((window.A.S.notes.get(n) || {}).rx || {}).includes('❤️'), nid);
      await a.waitForSelector(`${own} [data-rx="note"][data-rx-own]`);
      await a.click(`${own} [data-rx="note"]`);
      await a.waitForSelector('#rx-gbar .rx-who');
      assert(!(await a.$('#rx-gbar .rx-pick')), 'I can react to my own note');
      await a.evaluate(() => window.A.V.rxClose());
      const mine = await a.evaluate((n) => (window.A.S.notes.get(n).rx || {})[window.A.S.me], nid);
      assert(!mine, 'my own reaction on my note: ' + mine);
      // a reply of Sara's
      await a.evaluate((id) => window.A.V.openNote(id), id4);
      await a.waitForSelector('.sheet .rep [data-rx="rep"]');
      await a.click('.sheet .rep [data-rx="rep"]');
      await until(a, 'reply 👍', (id) => ((window.A.S.notes.get(id).rrx || {}).r1 || {})[window.A.S.me] === '👍', id4);
      await closeAll(a);
      // Sara's chat message, from its ⋯ menu
      await a.evaluate(() => window.A.V.go('circle', { seg: 'chat' }));
      await a.click('.msg:not(.mine) [data-act="msg-menu"]');
      await a.click('.menu-sheet .mi:has-text("تفاعل")');
      await a.waitForSelector('#rx-gbar [data-e="🔥"]');
      await a.click('#rx-gbar [data-e="🔥"]');
      await until(a, 'chat 🔥', () => { const m = window.A.S.msgs.find((x) => x.text === 'أهلًا يا جماعة'); return m && m.react && m.react['🔥'] && m.react['🔥'][window.A.S.me]; });
      await a.waitForSelector('.msg .reacts [data-rx="msg"]');
      // Sara's «خلّص الورد» in the news: the words beside the button don't move when it fills
      await a.evaluate(() => window.A.V.go('circle'));
      await closeAll(a);
      const ev = '.feed .ev:has([data-rx="ev"]:not([data-rx-own]))';
      await a.waitForSelector(ev);
      const w0 = await a.$eval(`${ev} p`, (e) => Math.round(e.getBoundingClientRect().width));
      await a.click(`${ev} [data-rx="ev"]`);
      await until(a, 'event 👍', () => [...window.A.S.evrx.values()].some((r) => r.e === '👍' && r.by === window.A.S.me));
      await T(400);
      const w1 = await a.$eval(`${ev} p`, (e) => Math.round(e.getBoundingClientRect().width));
      assert(Math.abs(w1 - w0) <= 2, `the line moved: ${w0} → ${w1}px`);
      // the card's buttons fit in one row, inside the card
      const fit = await a.$$eval('.feed .ncard .nc-acts', (fs) => fs.every((f) => { const r = f.getBoundingClientRect(); const bs = [...f.children].filter((c) => !c.classList.contains('nc-gap') && c.getClientRects().length); return bs.every((c) => { const cr = c.getBoundingClientRect(); return cr.left >= r.left - 1 && cr.right <= r.right + 1 && Math.abs(cr.top - bs[0].getBoundingClientRect().top) < 3; }); }));
      assert(fit, 'a card\'s buttons spill out of the row');
      await H.shot(a, 'notes-react-feed');
    });

    await step('Reacting with no connection: no error, it goes through once back online; an old reaction on my own note is not shown', async () => {
      const id6 = await b.evaluate(async (bk) => {
        const { D, S, U } = window.A;
        const n = D.newId();
        await D.set(`notes/${n}`, { b: bk, page: 6, kind: 'note', text: 'من غير نت', rect: { x: 0.4, y: 0.4, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: {} });
        return n;
      }, bookId);
      await until(a, 'in', (x) => window.A.S.notes.has(x), id6);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle'));
      const pill = `.feed .ncard:has([data-nid="${id6}"]) [data-rx="note"]`;
      await a.waitForSelector(pill);
      const ctxA = a.context();
      await ctxA.setOffline(true);
      await a.click(pill);
      await T(800);
      const warn = await a.evaluate(() => [...document.querySelectorAll('.toast.warn')].map((t) => t.textContent).join(' | '));
      const shown = await a.$eval(pill, (e) => e.textContent.replace(/\s+/g, ''));
      assert(/👍/.test(shown) && /[1١]/.test(shown), 'not shown as done while offline: ' + shown);
      await ctxA.setOffline(false);
      await until(b, 'Sara gets 👍 after reconnecting', (x) => Object.values(((window.A.S.notes.get(x) || {}).rx) || {}).includes('👍'), id6, 20000);
      assert(!/مسموح/.test(warn), 'a permission error while offline: ' + warn);
      // my own reaction on my own note (left from before): not counted, not shown
      const own = await a.evaluate(async (bk) => {
        const { D, S, U } = window.A;
        const n = D.newId();
        await D.set(`notes/${n}`, { b: bk, page: 6, kind: 'note', text: 'قديمة', rect: { x: 0.4, y: 0.6, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: '', likes: { [S.me]: U.nowIso() }, replies: {}, rx: { [S.me]: '😂' } });
        return n;
      }, bookId);
      await until(a, 'in', (x) => window.A.S.notes.has(x), own);
      await T(500);
      assert(!(await a.$(`.feed .ncard:has([data-nid="${own}"]) [data-rx="note"]`)), 'my own old 😂 still shows on my note');
      return warn ? 'offline note: ' + warn : 'no warning';
    });

    await step('Reactions wait per circle: one made offline is kept in this circle\'s box, another circle\'s stays there, the old box goes out here', async () => {
      const id6g = await a.evaluate(() => [...window.A.S.notes.values()].find((n) => n.text === 'من غير نت').id);
      const ids = await a.evaluate(() => ({ cid: window.A.P.circle().id, me: window.A.S.me }));
      const here = `rxQueue:${ids.cid}:${ids.me}`, old = 'rxQueue:' + ids.me, other = `rxQueue:circle-elsewhere:${ids.me}`;
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle'));
      const pill = `.feed .ncard:has([data-nid="${id6g}"]) [data-rx="note"]`;
      await a.waitForSelector(pill);
      await a.context().setOffline(true);
      let box;
      try {
        await a.click(pill); // 👍 again = take it back, queued
        await T(600);
        box = await a.evaluate(([h, o]) => ({ here: (window.A.U.store.get(h, []) || []).length, old: window.A.U.store.get(o, null) }), [here, old]);
        // a reaction made in another circle, and one left in the old box (one per member) by an older version
        await a.evaluate(([h, o, x, id]) => {
          const { U } = window.A;
          U.store.set(h, []);
          U.store.set(x, [{ kind: 'note', id: 'note-elsewhere', e: '😮', at: 1 }]);
          U.store.set(o, [{ kind: 'note', id, e: '❤️', at: 2 }]);
        }, [here, old, other, id6g]);
      } finally {
        await a.context().setOffline(false);
      }
      assert(box.here === 1 && !box.old, 'the offline reaction is not in this circle\'s box: ' + JSON.stringify(box));
      await T(300);
      await a.evaluate(() => window.A.V.rxFlush());
      await until(b, 'Sara gets ❤️ from the old box', (x) => Object.values(((window.A.S.notes.get(x) || {}).rx) || {}).includes('❤️'), id6g, 15000);
      const left = await a.evaluate(([h, o, x]) => ({ here: (window.A.U.store.get(h, []) || []).length, old: window.A.U.store.get(o, null), other: window.A.U.store.get(x, []) }), [here, old, other]);
      assert(!left.here && !left.old, 'boxes not emptied: ' + JSON.stringify(left));
      assert(left.other.length === 1 && left.other[0].id === 'note-elsewhere', 'the other circle\'s reaction was touched: ' + JSON.stringify(left.other));
      await a.evaluate((x) => window.A.U.store.del(x), other);
      return JSON.stringify(left);
    });

    await step('A chat message or a reply that cannot go out comes back in its box, with a warning each time', async () => {
      const id6g = await a.evaluate(() => [...window.A.S.notes.values()].find((n) => n.text === 'من غير نت').id); // the note from the step before
      const ctxA = a.context();
      const warns = () => a.evaluate(() => [...document.querySelectorAll('.toast.warn')].length);
      // chat
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle', { seg: 'chat' }));
      const box = '[data-send] textarea';
      await a.waitForSelector(box);
      const msg = 'رسالة من غير نت';
      await a.fill(box, msg);
      await ctxA.setOffline(true);
      await a.click('[data-send] button[type=submit], [data-send] .btn');
      await until(a, 'the message back in the box', (t) => document.querySelector('[data-send] textarea').value === t, msg, 8000);
      assert(!(await a.evaluate((t) => window.A.S.msgs.some((m) => m.text === t), msg)), 'the unsent message is still listed');
      const w1 = await warns();
      assert(w1 >= 1, 'no warning for the unsent message');
      // a reply, a moment later: warned again (not only once a minute)
      await T(5500);
      await a.evaluate((id) => window.A.V.openNote(id), id6g);
      await a.waitForSelector('[data-reply] textarea');
      const rep = 'رد من غير نت';
      await a.fill('[data-reply] textarea', rep);
      await a.click('[data-reply] button[type=submit], [data-reply] .btn');
      await until(a, 'the reply back in the box', (t) => { const ta = document.querySelector('[data-reply] textarea'); return ta && ta.value === t; }, rep, 8000);
      await until(a, 'a warning for the reply too', () => [...document.querySelectorAll('.toast.warn')].some((t) => /النت/.test(t.textContent)), null, 4000);
      await ctxA.setOffline(false);
      await T(500);
      // back online: send it from the box as it is
      await a.click('[data-reply] button[type=submit], [data-reply] .btn');
      await until(a, 'the reply saved once online', ({ id, t }) => Object.values((window.A.S.notes.get(id) || {}).replies || {}).some((r) => r.text === t), { id: id6g, t: rep }, 10000);
      await closeAll(a);
      return 'kept both';
    });

    await step('A visit to a note changes nothing of my reading: where I go on, «وقفت هنا», pages read, zoom', async () => {
      // I'm reading at p. 10 (a line placed there), zoom 1.4
      const setup = await a.evaluate(async (bk) => {
        const { D, S, U } = window.A;
        await D.saveProg(bk, (c) => ({ last: 10, seen: U.rangesAdd([], Array.from({ length: 10 }, (_, i) => i + 1)) }));
        U.store.set('last:' + bk, 10);
        await D.privUpdate((c) => Object.assign(c, { place: Object.assign({}, c.place, { [bk]: { p: 10, y: 0.42, at: U.nowIso(), manual: false } }) }));
        U.store.set('zoom:' + bk, 1.4);
        const mk = async (page, y) => {
          const n = D.newId();
          await D.set(`notes/${n}`, { b: bk, page, kind: 'note', text: 'زيارة ص ' + page, rect: { x: 0.5, y, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: {} });
          return n;
        };
        return { near: await mk(12, 0.7), same: await mk(10, 0.9), far: await mk(30, 0.2) };
      }, bookId);
      await until(a, 'notes', (x) => Object.values(x).every((n) => window.A.S.notes.has(n)), setup);
      const before = await a.evaluate((bk) => ({ last: window.A.D.prog(bk).last, place: JSON.stringify(window.A.S.priv.place[bk]), seen: JSON.stringify(window.A.D.prog(bk).seen) }), bookId);
      const out = [];
      for (const [k, nid] of Object.entries(setup)) {
        await closeAll(a);
        await a.evaluate(() => window.A.V.go('circle'));
        await a.click(`.feed .ncard:has([data-nid="${nid}"]) [data-act="note-page"]`);
        await until(a, 'open', () => window.A.R.isOpen() && [...document.querySelectorAll('.pg canvas')].some((x) => x.width > 100), null, 20000);
        await T(6500); // long enough on the page for it to count, if it were reading
        const st = await a.evaluate(() => ({ front: window.A.R._state().front, browsing: window.A.R._state().browsing, zoom: Math.round(window.A.R._zoomNow() * 10) / 10 }));
        // look around a bit, as one does, then leave
        await a.evaluate(() => { const sc = document.querySelector('#rd-scroll'); sc.scrollTop += 300; });
        await T(2500);
        await a.evaluate(() => window.A.R.close(true));
        await T(1200);
        const now = await a.evaluate((bk) => ({ last: window.A.D.prog(bk).last, place: JSON.stringify(window.A.S.priv.place[bk]), seen: JSON.stringify(window.A.D.prog(bk).seen) }), bookId);
        out.push(`${k}: front ${st.front} ${st.browsing ? 'looking' : 'same page'} zoom ${st.zoom}`);
        assert(st.front === 10, `${k}: reading point moved to ${st.front}`);
        assert(st.zoom === 1.4, `${k}: zoom ${st.zoom}`);
        assert(now.last === before.last && now.place === before.place && now.seen === before.seen, `${k}: changed ${JSON.stringify(before)} → ${JSON.stringify(now)}`);
      }
      // «كمّل» goes back to p. 10, at the line
      await a.evaluate((bk) => window.A.R.open(bk, { page: window.A.D.prog(bk).last }), bookId);
      await until(a, 'open', () => window.A.R.isOpen(), null, 20000);
      await T(800);
      const back = await a.evaluate(() => window.A.R._anchor());
      await a.evaluate(() => window.A.R.close(true));
      await a.evaluate((bk) => window.A.U.store.set('zoom:' + bk, 1), bookId);
      assert(back.p === 10 && Math.abs(back.fy - 0.42) < 0.05, 'continue: ' + JSON.stringify(back));
      return out.join(' | ');
    });

    await step('«الصفحة» lands on each note: top, middle, bottom, sides; at fit, zoomed in, and page by page', async () => {
      const ids = await a.evaluate(async (bk) => {
        const { D, S, U } = window.A;
        const spots = [{ page: 3, rect: { x: 0.1, y: 0.08, w: 0.35, h: 0.04 } }, { page: 5, rect: { x: 0.5, y: 0.5, w: 0, h: 0 } }, { page: 7, rect: { x: 0.6, y: 0.9, w: 0.3, h: 0.04 } }, { page: 11, rect: { x: 0.05, y: 0.7, w: 0, h: 0 } }, { page: 15, rect: { x: 0.85, y: 0.3, w: 0, h: 0 } }];
        const out = [];
        for (const sp of spots) {
          const n = D.newId();
          await D.set(`notes/${n}`, Object.assign({ b: bk, kind: sp.rect.w ? 'hl' : 'note', text: 'مكان ' + sp.page, by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: {}, color: '#f5c542' }, sp));
          out.push(n);
        }
        return out;
      }, bookId);
      await until(a, 'notes in', (xs) => xs.every((x) => window.A.S.notes.has(x)), ids);
      const res = [];
      for (const [mode, zoom, paged] of [['fit', 1, false], ['zoom', 1.8, false], ['page', 0.3, true]]) {
        await a.evaluate(([bk, z, pg]) => {
          window.A.U.store.set('zoom:' + bk, z);
          const p = Object.assign({ theme: 'day' }, window.A.U.store.get('readerPrefs', {}));
          p.paged = pg;
          p.zoom = z;
          window.A.U.store.set('readerPrefs', p);
        }, [bookId, zoom, paged]);
        for (const id of ids) {
          await closeAll(a);
          await a.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
          await a.evaluate(() => window.A.V.go('circle'));
          const btn = `.feed .ncard:has([data-nid="${id}"]) [data-act="note-page"]`;
          await a.waitForSelector(btn);
          await a.click(btn);
          await until(a, 'painted', () => window.A.R.isOpen() && [...document.querySelectorAll('.pg canvas')].some((x) => x.width > 100), null, 20000);
          await T(3400);
          const at = await a.evaluate((x) => window.A.R._noteOnScreen(x), id);
          const ok = at && at.y > 0.08 && at.y < 0.8 && at.x > 0.02 && at.x < 0.98;
          res.push(`${mode}:${at ? at.y.toFixed(2) + ',' + at.x.toFixed(2) : 'none'}${ok ? '' : '✗'}`);
          if (!ok) await H.shot(a, `notes-page-miss-${mode}`);
        }
      }
      await a.evaluate(([bk]) => { window.A.U.store.set('zoom:' + bk, 1); const p = window.A.U.store.get('readerPrefs', {}); p.paged = false; p.zoom = 1; window.A.U.store.set('readerPrefs', p); }, [bookId]);
      await a.evaluate(() => window.A.R.isOpen() && window.A.R.close(true));
      assert(!res.some((r) => r.endsWith('✗')), res.join(' '));
      return res.join(' ');
    });

    await step('«اختار جزء من الكلام»: tap sentences to leave them out of the picture', async () => {
      const id5 = await a.evaluate(async (bk) => {
        const { D, S, U } = window.A;
        const n = D.newId();
        await D.set(`notes/${n}`, { b: bk, page: 4, kind: 'note', text: 'الجملة الأولى هنا. الجملة التانية هنا؟ الجملة التالتة هنا!', rect: { x: 0.5, y: 0.5, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: {} });
        return n;
      }, bookId);
      await until(a, 'in', (x) => window.A.S.notes.has(x), id5);
      await closeAll(a);
      await a.evaluate((x) => window.A.V.storySheet(window.A.S.notes.get(x)), id5);
      await a.waitForSelector('#story-prev img');
      await a.click('.st-more summary');
      await a.click('[data-trim]');
      await a.waitForSelector('.st-part', { timeout: 4000 }).catch(async (e) => {
        throw new Error('no sentences: ' + JSON.stringify(await a.evaluate(() => ({ trim: !!document.querySelector('[data-trim]'), hidden: document.querySelector('.st-trim') && document.querySelector('.st-trim').hidden, parts: document.querySelectorAll('.st-part').length, open: document.querySelector('.st-more').open, html: (document.querySelector('.st-more') || {}).innerHTML.slice(0, 300) }))));
      });
      const n = await a.$$eval('.st-part', (x) => x.length);
      assert(n === 3, 'sentences: ' + n);
      const src0 = await a.$eval('#story-prev img', (i) => i.src);
      await a.click('.st-part[data-part="1"]');
      await until(a, 'redrawn', (s0) => document.querySelector('#story-prev img') && document.querySelector('#story-prev img').src !== s0, src0, 5000);
      const off = await a.$eval('.st-part[data-part="1"]', (e) => !e.classList.contains('on'));
      assert(off, 'the sentence stays chosen');
      await H.shot(a, 'notes-story-trim');
      // «شارك» sends the pictures (the night look too, with the page set to dark)
      await a.click('[data-st-theme="night"]');
      await T(600);
      const sent = await a.evaluate(async () => {
        let got = null;
        navigator.canShare = () => true;
        navigator.share = async (d) => (got = (d.files || []).length);
        document.querySelector('[data-story-share]').click();
        for (let i = 0; i < 50 && got == null; i++) await new Promise((r) => setTimeout(r, 100));
        return got;
      });
      assert(sent >= 1, 'nothing was shared: ' + sent);
      await closeAll(a);
    });

    await step('Deleting my reply asks first, like deleting a note', async () => {
      await closeAll(a);
      const { n: qn, rid } = await a.evaluate(async (bid) => {
        const { D, S, U } = window.A;
        const n = D.newId(), id = D.newId();
        await D.set(`notes/${n}`, { b: bid, page: 2, kind: 'q', text: 'سؤال للرد', rect: null, by: S.me, at: U.nowIso(), likes: {}, replies: { [id]: { by: S.me, text: 'رد هيتمسح', at: U.nowIso() } } });
        return { n, rid: id };
      }, bookId);
      const nid = qn;
      await a.evaluate((n) => window.A.V.openNote(n), nid);
      await a.waitForSelector(`[data-delrep="${rid}"]`, { timeout: 8000 });
      await a.click(`[data-delrep="${rid}"]`);
      await a.waitForSelector('.sheet [data-no]', { timeout: 5000 });
      await a.click('.sheet [data-no]');
      await T(500);
      assert(await a.evaluate(({ n, rid }) => ((window.A.S.notes.get(n).replies || {})[rid] || {}).text === 'رد هيتمسح', { n: nid, rid }), 'the reply went without asking');
      await a.click(`[data-delrep="${rid}"]`);
      await a.waitForSelector('.sheet [data-yes]', { timeout: 5000 });
      await a.click('.sheet [data-yes]');
      await until(a, 'reply deleted', ({ n, rid }) => !((window.A.S.notes.get(n).replies || {})[rid] || {}).text, { n: nid, rid });
      await closeAll(a);
    });

    await step('A draft keeps «ليا بس» and the kind: closed by mistake and opened again, it is still only mine', async () => {
      await closeAll(a);
      const open = () => a.evaluate((bid) => window.A.V.composeNote({ bookId: bid, page: 7, rect: { x: 0.5, y: 0.5, w: 0, h: 0 } }), bookId);
      await a.evaluate((bid) => window.A.U.store.del(`draft:nk:${bid}:7`), bookId);
      await open();
      await a.waitForSelector('.sheet #nk-text');
      await a.fill('.sheet #nk-text', 'كلام ليا لوحدي');
      await a.click('.sheet [data-kind="q"]');
      await a.click('.sheet [data-vis="me"]');
      await closeAll(a); // closed by mistake (or a save that failed)
      await open();
      await a.waitForSelector('.sheet #nk-text');
      const st = await a.evaluate(() => ({
        t: document.querySelector('.sheet #nk-text').value,
        me: document.querySelector('.sheet [data-vis="me"]').classList.contains('on'),
        all: document.querySelector('.sheet [data-vis="all"]').classList.contains('on'),
        q: document.querySelector('.sheet [data-kind="q"]').classList.contains('on'),
        xp: document.querySelector('.sheet .xp-hint').hidden,
      }));
      assert(st.t === 'كلام ليا لوحدي' && st.me && !st.all && st.q && st.xp, 'the draft came back as: ' + JSON.stringify(st));
      await a.click('.sheet [data-save]');
      await until(a, 'saved privately', () => Object.values((window.A.S.priv || {}).notes || {}).some((n) => n.text === 'كلام ليا لوحدي' && n.kind === 'q'));
      assert(!(await a.evaluate(() => [...window.A.S.notes.values()].some((n) => n.text === 'كلام ليا لوحدي'))), 'the private draft went to the circle');
      await until(a, 'the draft gone once saved', (bid) => window.A.U.store.get(`draft:nk:${bid}:7`, null) == null, bookId);
      // a draft from before (only its words) still comes back, for the whole circle as before
      await closeAll(a);
      await until(a, 'the saved sheet gone', () => !document.querySelector('.sheet #nk-text'));
      await a.evaluate((bid) => window.A.U.store.set(`draft:nk:${bid}:7`, 'مسودة قديمة'), bookId);
      await open();
      await a.waitForSelector('.sheet #nk-text');
      const old = await a.evaluate(() => [document.querySelector('.sheet #nk-text').value, document.querySelector('.sheet [data-vis="all"]').classList.contains('on')]);
      assert(old[0] === 'مسودة قديمة' && old[1], 'old draft: ' + JSON.stringify(old));
      await closeAll(a);
      await a.evaluate((bid) => window.A.U.store.del(`draft:nk:${bid}:7`), bookId);
    });

    await step('Round 45: a wide note sheet has no ⋯ — every button in the front row (1000×700, 844×390); upright 390 keeps ⋯', async () => {
      await closeAll(a);
      const id = await a.evaluate(async (bid) => {
        const { D, S, U } = window.A;
        const n = D.newId();
        await D.set(`notes/${n}`, { b: bid, page: 14, kind: 'note', text: 'ملاحظة للصف الواحد', rect: { x: 0.5, y: 0.4, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: {} });
        return n;
      }, bookId);
      await until(a, 'in', (n) => window.A.S.notes.has(n), id);
      const look = () =>
        a.evaluate(() => {
          const s = document.querySelector('.sheet .nt');
          const vis = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
          const qs = [...s.querySelectorAll('.nt-more .nt-q')];
          const front = [...s.querySelectorAll('.nt-main > button, .nt-main > .rxp')].filter((e) => !e.matches('[data-ntmore]'));
          const all = [...front, ...qs].filter(vis);
          const r = s.querySelector('.nt-acts').getBoundingClientRect();
          return {
            w: Math.round(s.getBoundingClientRect().width),
            dots: vis(s.querySelector('[data-ntmore]')),
            nq: qs.length,
            qVis: qs.filter(vis).length,
            rows: new Set(all.map((e) => Math.round(e.getBoundingClientRect().top))).size,
            small: all.filter((e) => e.getBoundingClientRect().height < 43.5).map((e) => e.textContent.trim()),
            out: all.filter((e) => { const b = e.getBoundingClientRect(); return b.left < r.left - 1 || b.right > r.right + 1; }).length,
            order: all.map((e) => (e.dataset.star != null ? 'star' : e.dataset.story != null ? 'story' : e.dataset.copy != null ? 'copy' : e.dataset.pin != null ? 'pin' : e.dataset.editnote != null ? 'edit' : e.dataset.replyto != null ? 'reply' : e.dataset.gopage != null ? 'page' : 'rx')),
          };
        });
      const out = [];
      // upright phone: ⋯ as before, the rest hidden until it opens
      await a.setViewportSize({ width: 390, height: 844 });
      await a.evaluate((n) => window.A.V.openNote(n), id);
      await a.waitForSelector('.sheet .nt');
      await T(400);
      const up = await look();
      assert(up.dots && up.qVis === 0 && up.nq >= 4, 'upright: ' + JSON.stringify(up));
      out.push(`390: ⋯, .nt ${up.w}px`);
      await closeAll(a);
      for (const [w, h] of [[1000, 700], [844, 390]]) {
        await a.setViewportSize({ width: w, height: h });
        await T(400);
        await a.evaluate((n) => window.A.V.openNote(n), id);
        await a.waitForSelector('.sheet .nt');
        await T(500);
        const s = await look();
        assert(!s.dots, `${w}×${h}: ⋯ still there ` + JSON.stringify(s));
        assert(s.qVis === s.nq && s.nq >= 4, `${w}×${h}: not every button shows ` + JSON.stringify(s));
        assert(!s.small.length, `${w}×${h}: under 44px: ` + s.small);
        assert(!s.out, `${w}×${h}: buttons outside the row`);
        const ord = s.order.filter((x) => ['reply', 'page', 'star', 'story', 'copy', 'pin', 'edit'].includes(x));
        assert(ord.join() === 'reply,page,star,story,copy,pin,edit', `${w}×${h}: order ` + s.order);
        // the buttons still work there: ⭐ and «انسخ»
        const starred = await a.evaluate((n) => window.A.V.isStar(n), id);
        await a.click('.sheet [data-star]');
        await until(a, 'starred', ([n, was]) => window.A.V.isStar(n) !== was, [id, starred]);
        await a.evaluate(() => navigator.clipboard.writeText(''));
        await a.click('.sheet [data-copy]');
        await until(a, 'copied', () => navigator.clipboard.readText().then((t) => t === 'ملاحظة للصف الواحد'), null, 4000).catch(async () => {
          const c = await a.evaluate(() => navigator.clipboard.readText().catch(() => ''));
          throw new Error(`${w}×${h}: clipboard «${c}»`);
        });
        out.push(`${w}×${h}: no ⋯, ${s.nq + 2} buttons on ${s.rows} rows, .nt ${s.w}px`);
        await closeAll(a);
      }
      await a.setViewportSize({ width: 390, height: 844 });
      await T(300);
      return out.join('; ');
    });

    await step('«سؤالي اتحل» (notes63 B5-2): the asker marks a reply «دي الإجابة»; it goes first as «الإجابة», the card says ✓ «اتحلّت», «لسه مستنية إجابة» leaves it out; only the asker; a locked question stays locked; the mark comes off', async () => {
      await closeAll(a);
      await closeAll(b);
      const qid = await a.evaluate(async (bid) => {
        const { D, S, U } = window.A;
        const n = D.newId();
        await D.set(`notes/${n}`, { b: bid, page: 5, kind: 'q', text: 'مين اللي كتب الجواب؟', rect: { x: 0.5, y: 0.5, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: {} });
        return n;
      }, bookId);
      await until(b, 'B has the question', (id) => window.A.S.notes.has(id), qid);
      const [r1, r2] = await b.evaluate(async (id) => {
        const { D, S } = window.A;
        const x = D.newId(), y = D.newId();
        await D.update(`notes/${id}`, { replies: { [x]: { by: S.me, text: 'يمكن أخوه', at: new Date(Date.now() - 60e3).toISOString() } } });
        await D.update(`notes/${id}`, { replies: { [y]: { by: S.me, text: 'أمه، في ص ١٢', at: new Date().toISOString() } } });
        return [x, y];
      }, qid);
      await until(a, 'both replies', ([id, y]) => !!((window.A.S.notes.get(id) || {}).replies || {})[y], [qid, r2]);
      // the friend sees no mark buttons on my question
      await b.evaluate((id) => window.A.V.openNote(id), qid);
      await b.waitForSelector(`.sheet .rep[data-rid="${r2}"]`);
      assert(!(await b.$('.sheet .rep-mark')), 'a mark button for someone else\'s question');
      await closeAll(b);
      // nor can the friend set it on the server (the notes guard: only the author changes `ans`)
      const refused = await b.evaluate(([id, rid]) => window.A.D.update(`notes/${id}`, { ans: rid }).then(() => false, () => true), [qid, r1]);
      await T(500);
      const srv0 = (await env.fake.sql(`select data ->> 'ans' as ans from public.docs where col = 'notes' and id = $1`, [qid]))[0].ans;
      assert(refused && !srv0, `a friend set the answer: refused ${refused}, server ${srv0}`);
      // that refusal (403 on doc_merge) was the point: not a console error to report below
      if (b.__errors) b.__errors.splice(0, b.__errors.length, ...b.__errors.filter((e) => !/403|doc_merge/.test(e)));
      // the asker: «دي الإجابة» under each reply
      await a.evaluate((id) => window.A.V.openNote(id), qid);
      await a.waitForSelector(`.sheet .rep[data-rid="${r2}"] .rep-mark`);
      assert((await a.$$('.sheet .rep-mark')).length === 2, 'a mark under each reply');
      await a.click(`.sheet .rep[data-rid="${r2}"] .rep-mark`);
      await until(a, 'ans saved', ([id, y]) => (window.A.S.notes.get(id) || {}).ans === y, [qid, r2]);
      await a.waitForSelector(`.sheet .rep.ans[data-rid="${r2}"] .rep-ans`);
      const order = await a.$$eval('.sheet #nt-replies .rep', (els) => els.map((e) => e.dataset.rid));
      assert(order[0] === r2 && order[1] === r1, 'the answer first: ' + order);
      const lbl = await a.textContent(`.sheet .rep[data-rid="${r2}"]`);
      assert(lbl.includes('الإجابة') && lbl.includes('شيل علامة الإجابة'), 'label: ' + lbl);
      const srv1 = (await env.fake.sql(`select data ->> 'ans' as ans from public.docs where col = 'notes' and id = $1`, [qid]))[0].ans;
      assert(srv1 === r2, 'server ans: ' + srv1);
      // the friend sees it too
      await until(b, 'B sees the answer', ([id, y]) => window.A.V.qAns(window.A.S.notes.get(id)) === y, [qid, r2]);
      await closeAll(a);
      // the card: ✓ «اتحلّت»; the book's notes on «سؤال» with «لسه مستنية إجابة»
      await a.evaluate((bid) => window.A.V.go('book-' + bid, { tab: 'notes', nf: 'q' }), bookId);
      const card = `.ncard:has([data-nid="${qid}"])`;
      await a.waitForSelector(`${card} .nc-ans`);
      assert((await a.textContent(`${card} .nc-ans`)).includes('اتحلّت'), 'card badge');
      const others = await a.$$eval('.notes-list .ncard', (els) => els.length);
      await a.click('.notes-bar .q-open');
      await a.waitForSelector('.notes-bar .q-open.set');
      assert(!(await a.$(card)), 'an answered question under «لسه مستنية إجابة»');
      const left = await a.$$eval('.notes-list .ncard', (els) => els.length);
      assert(left === others - 1, `cards: ${others} → ${left}`);
      await a.click('.notes-bar .q-open');
      await a.waitForSelector(card);
      // another kind picked: no toggle
      await a.evaluate((bid) => window.A.V.go('book-' + bid, { tab: 'notes', nf: 'all' }), bookId);
      await a.waitForSelector('.notes-bar');
      assert(!(await a.$('.notes-bar .q-open')), 'the toggle without «سؤال» picked');
      // the news: the same toggle with «سؤال»
      await a.evaluate(() => window.A.V.go('circle', { seg: 'news' }));
      await a.waitForSelector('.news-bar [data-act="news-k"][data-k="q"]');
      await a.click('.news-bar [data-act="news-k"][data-k="q"]');
      await a.waitForSelector('.news-bar .q-open');
      assert(await a.$(`#news-list [data-nid="${qid}"]`), 'the news without the answered question');
      await a.click('.news-bar .q-open');
      await a.waitForSelector('.news-bar .q-open.set');
      assert(!(await a.$(`#news-list [data-nid="${qid}"]`)), 'the news kept an answered question');
      await a.click('.news-bar .q-open');
      await a.click('.news-bar [data-act="news-k"][data-k=""]');
      // a friend's answered question past my reach stays locked («من غير حرق»): no words, no badge
      const far = await b.evaluate(async (bid) => {
        const { D, S, U } = window.A;
        const n = D.newId(), r = D.newId();
        await D.set(`notes/${n}`, { b: bid, page: 38, kind: 'q', text: 'سؤال عن النهاية', rect: { x: 0.5, y: 0.5, w: 0, h: 0 }, by: S.me, at: U.nowIso(), wid: '', likes: {}, replies: { [r]: { by: S.me, text: 'رد', at: U.nowIso() } }, ans: r });
        return n;
      }, bookId);
      await until(a, 'the far question', (id) => window.A.S.notes.has(id), far);
      assert(await a.evaluate((id) => window.A.V.isSpoiler(window.A.S.notes.get(id)) && !/nc-ans|سؤال عن النهاية/.test(window.A.V.noteCard(window.A.S.notes.get(id))), far), 'the far question is not locked, or shows its badge');
      // the mark comes off
      await a.evaluate((id) => window.A.V.openNote(id), qid);
      await a.waitForSelector(`.sheet .rep[data-rid="${r2}"] .rep-mark`);
      await a.click(`.sheet .rep[data-rid="${r2}"] .rep-mark`);
      await until(a, 'ans off', (id) => !window.A.V.qAns(window.A.S.notes.get(id)), qid);
      await a.waitForSelector(`.sheet .rep[data-rid="${r2}"]:not(.ans)`);
      await closeAll(a);
      return 'marked, shown, filtered, refused to the friend, taken off';
    });

    await step('No console errors', async () => {
      const errs = [...(a.__errors || []), ...((b && b.__errors) || [])].filter((e) => !/favicon|fonts|404|INTERNET_DISCONNECTED|Failed to fetch|realtime|websocket/i.test(e));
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
