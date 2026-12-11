#!/usr/bin/env node
/*
 * owner2 «room» (2026-12-11): the circle's «المجلس» and «الأخبار» give the content as much of the screen as they can
 * (owner: «مساحة العرض تكون مستغلة أقصى استغلال»): a shorter tab bar (every tab), a thinner segment control, a compact
 * circle header (smaller round tiles beside the name, a tight motto line), a thinner news search / person filter /
 * kind chips, and a slimmer frame round the chat stream (its edge stays). Every touch area stays 44px.
 * notes61 (same day): the book page's «الملاحظات» and «الصور» tabs take the news filters' sizes (search box, «＋», kind
 * chips, menu pills); measured from the tabs to the first note / picture.
 * notes62 «chips30» (same day, a mock-up): the kind chips of the news and «الملاحظات» and the menu pills of «الملاحظات»
 * and «الصور» at 30px; .chip keeps its 34px elsewhere; the chosen chip, dots and counts stay.
 *
 * Measures the content area at 390×844 and 360×740 (printed as JSON lines «METRIC …»), checks the sizes, the 44px
 * areas, no sideways overflow, the tab bar on every tab and as the wide screen's sticky rail, and that the shared
 * pieces elsewhere (the plan's segments) kept their sizes.
 *
 *   node tests/e2e/room.js                      (pictures in tests/e2e/shots/room, or SHOTS_DIR; PHASE=before|after
 *                                                names them; CHECK=0 only measures, for the old build)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'room');
const PHASE = process.env.PHASE || 'after';
const CHECK = process.env.CHECK !== '0';
const THEMES = (process.env.THEMES || 'light,dark').split(',');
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
    console.log(`FAIL  ${name}\n      ${String((e && e.message) || e).split('\n').slice(0, 8).join('\n      ')}`);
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
async function pic(p, name) {
  fs.mkdirSync(OUT, { recursive: true });
  await p.screenshot({ path: path.join(OUT, `${PHASE}-${name}.png`) });
}
async function setTheme(p, t) {
  await p.evaluate((t) => {
    window.A.U.store.set('theme', t);
    window.A.V.applyTheme();
    window.A.V.render();
  }, t);
  await T(400);
}
const go = async (p, route, opts, sel) => {
  await closeAll(p);
  await p.evaluate(([r, o]) => window.A.V.go(r, o), [route, opts || {}]);
  if (sel) await p.waitForSelector(sel);
  await p.evaluate(() => window.scrollTo(0, 0));
  await T(700);
  // a celebration («أول اقتباس!») that came up meanwhile
  if (await p.evaluate(() => window.A.V.sheets.length)) {
    await closeAll(p);
    await T(300);
  }
};

/* Sizes of the pieces, rounded to the pixel */
const measure = (p) =>
  p.evaluate(() => {
    const r = (s) => {
      const e = document.querySelector(s);
      if (!e || !e.getClientRects().length) return null;
      const b = e.getBoundingClientRect();
      return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width) };
    };
    const nav = r('#nav');
    const o = { vw: innerWidth, vh: innerHeight, nav, hud: r('#hud') || r('.hud'), head: r('.circle-head'), segs: r('.circle > .segs'), sw: document.documentElement.scrollWidth };
    if (document.querySelector('.seg-chat')) {
      Object.assign(o, { card: r('.seg-chat .card.chat'), msgs: r('.seg-chat .card.chat .msgs'), comp: r('.seg-chat .card.chat .composer') });
      o.content = o.msgs && o.msgs.h;
    }
    if (document.querySelector('.seg-news')) {
      Object.assign(o, { fbar: r('.news-bar'), q: r('.news-bar .fbar-q'), who: r('.news-bar .fbar-pick'), chips: r('.news-bar > .kfs'), chip: r('.news-bar > .kfs .chip'), list: r('#news-list') });
      o.content = o.list && nav ? nav.top - o.list.top : null;
    }
    return o;
  });

/* chips30: the slimmer kind chips keep their look: an edge, the chosen one lit in lapis, a 9px dot on the kinds, the
   counts, the words on one line inside the chip */
const chipLook = (p, bar) =>
  p.evaluate((bar) => {
    const cs = [...document.querySelectorAll(`${bar} > .kfs .chip`)];
    if (!cs.length) return { ok: false, why: 'no chips' };
    const on = cs.find((c) => c.classList.contains('on'));
    if (!on) return { ok: false, why: 'no chosen chip' };
    const s = getComputedStyle(on);
    if (s.backgroundColor === getComputedStyle(cs.find((c) => c !== on) || on).backgroundColor) return { ok: false, why: 'the chosen chip looks like the others' };
    if (cs.some((c) => parseFloat(getComputedStyle(c).borderTopWidth) < 1)) return { ok: false, why: 'an edge went' };
    const dots = cs.filter((c) => c.matches('[data-kf]:not([data-kf=""]):not([data-kf="all"])')).map((c) => getComputedStyle(c, '::before').width);
    if (!dots.length || dots.some((w) => w !== '9px')) return { ok: false, why: 'dots ' + dots.join('/') };
    if (!cs.every((c) => c.querySelector('small'))) return { ok: false, why: 'a count went' };
    // the words' drawn line box (a Range over the chip's text) stays inside the chip's edge
    const tall = cs.filter((c) => {
      const b = c.getBoundingClientRect(), rg = document.createRange();
      rg.selectNodeContents(c);
      const t = rg.getBoundingClientRect();
      return t.top < b.top - 0.5 || t.bottom > b.bottom + 0.5;
    }).map((c) => c.textContent.trim());
    if (tall.length) return { ok: false, why: 'words spill: ' + tall.join(', ') };
    return { ok: true };
  }, bar);

/* Every element of `sel` wholly on screen answers taps over a 44px run up and down through its middle and across it
   (its own box or a transparent ::after, which may reach further one way than the other), never taken by a neighbour.
   Returns the failures. */
const tapAreas = (p, sel, min = 44) =>
  p.evaluate(([sel, min]) => {
    const bad = [];
    const mine = (e, x, y) => {
      const hit = document.elementFromPoint(x, y);
      return !!hit && (hit === e || e.contains(hit));
    };
    const run = (e, from, to, at) => {
      let best = 0, cur = 0;
      for (let v = from; v <= to; v++) {
        cur = at(v) ? cur + 1 : 0;
        best = Math.max(best, cur);
      }
      return best;
    };
    for (const e of document.querySelectorAll(sel)) {
      if (!e.getClientRects().length) continue;
      const b = e.getBoundingClientRect();
      if (b.top < 0 || b.bottom > innerHeight || b.left < 0 || b.right > innerWidth) continue;
      const cx = b.left + b.width / 2, cy = b.top + b.height / 2;
      const tall = run(e, Math.floor(b.top - 14), Math.ceil(b.bottom + 14), (y) => mine(e, cx, y + 0.5));
      const wide = run(e, Math.floor(b.left - 14), Math.ceil(b.right + 14), (x) => mine(e, x + 0.5, cy));
      if (tall < min || wide < min) bad.push(`${sel} «${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 14)}» ${Math.round(b.width)}×${Math.round(b.height)}: touch area ${wide}×${tall}`);
    }
    return bad;
  }, [sel, min]);

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bid, ctxA;
  const M = {};
  try {
    await step('Owner and a member, a book with a plan, a motto, messages and news', async () => {
      const A = await H.newUser(browser, env, 'ra@test.local', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      a = A.page;
      ctxA = A.context;
      await a.fill('#cn-name', 'احتضان الملل');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'محمود خضير');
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
      const cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'rb@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 } });
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'عبد الله');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(a, 'two members', () => window.A.S.members.size === 2);
      await until(b, 'the book', (id) => window.A.S.books.has(id), bid);
      await a.evaluate(() => window.A.D.update('meta/circle', { motto: 'طُرقُ العلاء قليلةُ الإيناس!' }));
      // messages from both, and notes for the news
      const seed = (p, who) =>
        p.evaluate(async ([bid, who]) => {
          const { D, S, U } = window.A;
          const lines = ['يا ريت لو حد عنده مشاكل او اقتراحات لتحسين التطبيق يقول عادي', 'تمام', 'الفصل التاني كان حلو جدا', 'مين خلّص الورد؟', 'أنا لسه في النص', 'هنتقابل الجمعة؟'];
          for (let i = 0; i < lines.length; i++) {
            const at = new Date(Date.now() - (lines.length - i) * 37 * 60e3 - (who === 'b' ? 11 * 60e3 : 0)).toISOString();
            await D.set(`msgs/${D.newId()}`, { b: bid, ch: 'gen', by: S.me, text: lines[i], at, re: '', react: {} });
          }
          const kinds = ['hl', 'note', 'quote', 'q', 'hl', 'note'];
          for (let i = 0; i < kinds.length; i++) await D.set(`notes/${D.newId()}`, { b: bid, page: 1 + (i % 3), kind: kinds[i], text: 'سطر من الكتاب رقم ' + (i + 1), rect: null, by: S.me, at: U.nowIso(), likes: {}, replies: {} });
        }, [bid, who]);
      await seed(a, 'a');
      await seed(b, 'b');
      await until(a, 'the messages', () => window.A.S.msgs.length >= 12, null, 20000);
      await until(a, 'the motto', () => /الإيناس/.test((window.A.S.circle || {}).motto || ''), null, 20000).catch(async () => {
        await a.reload();
        await H.settled(a);
        await until(a, 'the motto after a reload', () => /الإيناس/.test((window.A.S.circle || {}).motto || ''), null, 20000);
      });
      // notes61: three pictures in two portions (so the «الصور» tab has its place pill), through «＋ ضيف صورة»'s sheet
      const files = await a.evaluate(async () => {
        const out = [];
        for (let i = 0; i < 3; i++) {
          const c = document.createElement('canvas');
          c.width = 480;
          c.height = 360;
          const x = c.getContext('2d');
          x.fillStyle = `hsl(${i * 90} 60% 50%)`;
          x.fillRect(0, 0, 480, 360);
          const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
          const buf = new Uint8Array(await blob.arrayBuffer());
          let s = '';
          for (let j = 0; j < buf.length; j += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(j, j + 0x8000));
          out.push(btoa(s));
        }
        return out;
      });
      for (const [k, n] of [[0, 2], [1, 1]]) {
        const before = await a.evaluate((b) => window.A.Pics.of(b).length, bid);
        await a.evaluate(([b, k]) => {
          const w = window.A.S.books.get(b).wirds[k];
          window.A.Pics.addSheet(b, { k: 'w', wid: w.id, from: w.from, to: w.to });
        }, [bid, k]);
        await a.waitForSelector('.lib-sheet input[data-pic-in]:not([capture])', { state: 'attached' });
        await a.setInputFiles('.lib-sheet input[data-pic-in]:not([capture])', files.slice(0, n).map((f, i) => ({ name: `p${k}${i}.png`, mimeType: 'image/png', buffer: Buffer.from(f, 'base64') })));
        await until(a, n + ' pictures ready', (n) => { const t = document.querySelector('.lib-sheet .pic-tray'); return t && t.querySelectorAll('.pt-it').length === n && !t.querySelector('.pt-it.prep'); }, n, 40000);
        await a.click('.lib-sheet [data-act="pic-lib-send"]');
        await until(a, 'pictures added', ([b, m]) => window.A.Pics.of(b).length >= m && !document.querySelector('.lib-sheet'), [bid, before + n], 40000);
      }
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await a.addStyleTag({ content: '#toasts, .confetti, .conf { display: none !important; }' });
      await T(2500); // the first-quote celebration comes up a moment later
      await closeAll(a);
    });

    for (const [w, h] of [[390, 844], [360, 740]]) {
      await step(`«المجلس» and «الأخبار» at ${w}×${h}: the content area, the 44px areas, no sideways overflow`, async () => {
        await a.setViewportSize({ width: w, height: h });
        await T(400);
        const out = [];
        for (const th of THEMES) {
          await setTheme(a, th);
          for (const seg of ['chat', 'news']) {
            await go(a, 'circle', { seg }, seg === 'chat' ? '.seg-chat .card.chat .msgs' : '.seg-news #news-list');
            await T(600); // fitChat after the paint
            // on a busy machine fitChat may land a moment later: wait (up to 4 s) for the card to end above the tab bar
            if (seg === 'chat') await a.waitForFunction(() => { const c = document.querySelector('.seg-chat .card.chat'), n = document.getElementById('nav'); return c && n && c.getBoundingClientRect().bottom <= n.getBoundingClientRect().top + 0.5; }, null, { timeout: 4000, polling: 100 }).catch(() => {});
            const m = await measure(a);
            if (th === THEMES[0]) {
              M[`${seg}-${w}`] = m;
              console.log('METRIC ' + JSON.stringify({ phase: PHASE, seg, w, h, content: m.content, share: Math.round((m.content / h) * 100) + '%', nav: m.nav && m.nav.h, head: m.head && m.head.h, segs: m.segs && m.segs.h, card: m.card && { h: m.card.h, left: m.card.left, right: m.vw - m.card.right }, comp: m.comp && m.comp.h, fbar: m.fbar && m.fbar.h, q: m.q && m.q.h, who: m.who && m.who.h, chips: m.chips && m.chips.h, listTop: m.list && m.list.top }));
              out.push(`${seg} ${m.content}px (${Math.round((m.content / h) * 100)}%)`);
            }
            await pic(a, `${seg}-${w}-${th}`);
            assert(m.sw <= m.vw, `sideways overflow on ${seg}: ${m.sw} > ${m.vw}`);
            if (!CHECK) continue;
            const bad = [
              ...(await tapAreas(a, '#nav .nv')),
              ...(await tapAreas(a, '.circle > .segs button')),
              ...(await tapAreas(a, '.circle-head > .btn, .circle-head > .ib')),
              ...(seg === 'news' ? [...(await tapAreas(a, '.news-bar .fbar-q')), ...(await tapAreas(a, '.news-bar .fbar-pick')), ...(await tapAreas(a, '.news-bar .kfs .chip'))] : []),
            ];
            assert(!bad.length, 'touch areas under 44px:\n' + bad.join('\n'));
            // the slimmer pieces
            assert(m.nav.h <= 58, `tab bar ${m.nav.h}px tall`);
            assert(m.segs.h <= 44, `segments ${m.segs.h}px tall`);
            assert(m.head.h <= 64, `header ${m.head.h}px tall`);
            if (seg === 'chat') {
              // the card keeps its edge, a few px from the screen's sides; the composer sits inside it above the tab bar
              assert(m.card.left >= 4 && m.card.left <= 10 && m.vw - m.card.right >= 4 && m.vw - m.card.right <= 10, `chat card's side margins ${m.card.left}/${m.vw - m.card.right}`);
              const bw = await a.$eval('.seg-chat .card.chat', (e) => getComputedStyle(e).borderTopWidth);
              assert(parseFloat(bw) >= 1, 'the chat card lost its edge: ' + bw);
              assert(m.comp.bottom <= m.nav.top && m.card.bottom <= m.nav.top, `the composer/card under the tab bar: ${m.comp.bottom}/${m.card.bottom} vs ${m.nav.top}`);
              assert(m.nav.top - m.card.bottom <= 14, `a band of ${m.nav.top - m.card.bottom}px between the card and the tab bar`);
            } else {
              assert(m.q.h <= 40 && m.who.h <= 40, `search ${m.q.h}px, person ${m.who.h}px`);
              // chips30: 30px kind chips in a 44px row (7px above and under them for their touch areas)
              assert(m.chip && m.chip.h === 30 && m.chips.h === 44, `news kind chips ${m.chip && m.chip.h}px in a ${m.chips && m.chips.h}px row`);
              const look = await chipLook(a, '.news-bar');
              assert(look.ok, 'news chips: ' + look.why);
              // the person's name and the search placeholder are not cut to nothing
              const ok = await a.evaluate(() => {
                const s = document.querySelector('.news-bar .fbar-pick > span');
                return s && s.scrollWidth <= s.clientWidth + 1;
              });
              assert(ok, '«كل الناس» is cut');
            }
          }
        }
        return out.join(', ');
      });
    }

    /* notes61 (owner, 2026-12-11): the book page's «الملاحظات» and «الصور» tabs get the news filters' sizes (a 38px search
       box and «＋», the news' 34px kind chips, 34px menu pills, 7px gaps): the content starts higher. Measured from the tabs' foot
       (.bp-tabrow) to the first note card / picture. */
    const tabMeasure = (p, tab) =>
      p.evaluate((tab) => {
        const r = (s) => {
          const e = document.querySelector(s);
          if (!e || !e.getClientRects().length) return null;
          const b = e.getBoundingClientRect();
          return { top: Math.round(b.top), bottom: Math.round(b.bottom), h: Math.round(b.height), left: Math.round(b.left), right: Math.round(b.right) };
        };
        const bar = tab === 'notes' ? '.notes-bar' : '.ptab-bar';
        const tabs = r('.bp-tabrow');
        const first = tab === 'notes' ? r('.notes-list .ncard') : r('.ptab-list .pg-it');
        // nothing in the bar sticks out sideways or is cut: the pills' words, the search box inside the screen
        const cut = [...document.querySelectorAll(`${bar} .fbar-pick > span`)].filter((s) => s.scrollWidth > s.clientWidth + 1).map((s) => s.textContent);
        const out = [...document.querySelectorAll(`${bar} .fbar-q, ${bar} .ptab-add, ${bar} .fbar-pick`)].filter((e) => { const b = e.getBoundingClientRect(); return b.left < -0.5 || b.right > innerWidth + 0.5; }).map((e) => e.className);
        return {
          tabs, first, gain: tabs && first ? first.top - tabs.bottom : null,
          q: r(`${bar} .fbar-q`), add: r(`${bar} .ptab-add`), chip: r(`${bar} .kfs .chip`), pick: r(`${bar} .fbar-pick`),
          inH: (() => { const i = document.querySelector(`${bar} .fbar-q input`); return i ? Math.round(i.getBoundingClientRect().height) : null; })(),
          cut, out, sw: document.documentElement.scrollWidth, vw: innerWidth,
          // the search box's extra touch room above it never reaches into the tabs: every point of a tab is still the tab's
          tabsTaken: [...document.querySelectorAll('.bp-tabrow .tab')].filter((t) => {
            const b = t.getBoundingClientRect();
            for (let y = Math.ceil(b.top); y < b.bottom; y++) {
              const hit = document.elementFromPoint(b.left + b.width / 2, y + 0.5);
              if (hit && hit.closest(bar)) return true;
            }
            return false;
          }).map((t) => t.textContent.trim()),
        };
      }, tab);
    for (const [w, h] of [[390, 844], [360, 740]]) {
      await step(`The book's «الملاحظات» and «الصور» tabs at ${w}×${h}: slimmer filters, 44px areas, nothing cut or overflowing`, async () => {
        await a.setViewportSize({ width: w, height: h });
        await T(400);
        const out = [];
        for (const th of THEMES) {
          await setTheme(a, th);
          for (const tab of ['notes', 'pics']) {
            await go(a, 'book-' + bid, { tab }, tab === 'notes' ? '.notes-list .ncard' : '.ptab-list .pg-it');
            // the tab row near the screen's top, so the whole bar and the first note/picture are on screen
            await a.evaluate(() => { const t = document.querySelector('.bp-tabrow'); window.scrollTo(0, Math.round(t.getBoundingClientRect().top + scrollY - 100)); });
            await T(400);
            const m = await tabMeasure(a, tab);
            console.log('METRIC ' + JSON.stringify({ phase: PHASE, tab, w, h, theme: th, tabsToFirst: m.gain, q: m.q && m.q.h, add: m.add && m.add.h, chip: m.chip && m.chip.h, pick: m.pick && m.pick.h }));
            if (th === THEMES[0]) out.push(`${tab} ${m.gain}px`);
            await pic(a, `book-${tab}-${w}-${th}`);
            assert(m.sw <= m.vw, `sideways overflow on ${tab}: ${m.sw} > ${m.vw}`);
            assert(!m.out.length, `${tab}: out of the screen: ${m.out.join(', ')}`);
            assert(!m.cut.length, `${tab}: cut pill words: ${m.cut.join(', ')}`);
            if (!CHECK) continue;
            assert(m.q && m.q.h === 38 && m.inH >= 30, `${tab}: search box ${m.q && m.q.h}px (input ${m.inH}px)`);
            if (tab === 'notes') {
              // the kind chips as the news has them (its chip row less its 7px above and under)
              const news = M[`news-${w}`] && M[`news-${w}`].chips && M[`news-${w}`].chips.h - 14;
              assert(m.chip && m.chip.h === 30 && (!news || m.chip.h === news), `kind chips ${m.chip && m.chip.h}px (the news' ${news}px)`);
              assert(m.pick && m.pick.h === 30, `notes' menu pills ${m.pick && m.pick.h}px`);
              assert(m.gain <= 142, `notes: ${m.gain}px from the tabs to the first note`);
              const look = await chipLook(a, '.notes-bar');
              assert(look.ok, 'notes chips: ' + look.why);
            } else {
              assert(m.add && m.add.h === 38, `«＋» ${m.add && m.add.h}px`);
              assert(m.pick && m.pick.h === 30, `place pill ${m.pick && m.pick.h}px`);
              assert(m.gain <= 128, `pictures: ${m.gain}px from the tabs to the first picture`);
            }
            // every edge and the lip stay (owner's taste): the search box, «＋» and the pills keep a 1px+ border
            const edges = await a.evaluate((tab) => [...document.querySelectorAll(`${tab === 'notes' ? '.notes-bar' : '.ptab-bar'} :is(.fbar-q, .ptab-add, .fbar-pick, .kfs .chip)`)].map((e) => parseFloat(getComputedStyle(e).borderTopWidth)), tab);
            assert(edges.length && edges.every((x) => x >= 1), `${tab}: an edge went: ${edges.join('/')}`);
            if (tab === 'pics') {
              const lip = await a.$eval('.ptab-bar .ptab-add', (e) => getComputedStyle(e).boxShadow);
              assert(lip && lip !== 'none', '«＋» lost its lip');
            }
            const bar = tab === 'notes' ? '.notes-bar' : '.ptab-bar';
            const bad = [
              ...(await tapAreas(a, `${bar} .fbar-q`)),
              ...(await tapAreas(a, `${bar} .ptab-add`)),
              ...(await tapAreas(a, `${bar} .fbar-pick`)),
              ...(await tapAreas(a, `${bar} .kfs .chip`)),
            ];
            assert(!bad.length, 'touch areas under 44px:\n' + bad.join('\n'));
            assert(!m.tabsTaken.length, 'the filter bar takes taps from the tabs: ' + m.tabsTaken.join(', '));
          }
        }
        return out.join(', ');
      });
    }

    await step('The tab bar on every tab: one height, labels whole, 44px areas, the active pill; the screens end above it', async () => {
      await a.setViewportSize({ width: 390, height: 844 });
      await setTheme(a, 'light');
      const hs = [];
      for (const [route, sel] of [['home', '.home'], ['books', '.books'], ['circle', '.circle'], ['shelf', '#screen'], ['settings', '#screen']]) {
        await go(a, route, {}, sel);
        const m = await a.evaluate(() => {
          const nav = document.getElementById('nav').getBoundingClientRect();
          const cut = [...document.querySelectorAll('#nav .nv > span')].filter((s) => s.scrollWidth > s.clientWidth + 1 || s.getBoundingClientRect().bottom > nav.bottom + 0.5).map((s) => s.textContent);
          const on = document.querySelector('#nav .nv.on .ic');
          const pill = on ? getComputedStyle(on).backgroundColor : '';
          const scr = document.getElementById('screen');
          const pb = parseFloat(getComputedStyle(scr).paddingBottom);
          return { h: Math.round(nav.height), cut, pill, pb, sw: document.documentElement.scrollWidth, vw: innerWidth };
        });
        hs.push(m.h);
        await pic(a, `nav-${route}-390-light`);
        assert(!m.cut.length, route + ': cut labels ' + m.cut.join(', '));
        assert(m.pill && m.pill !== 'rgba(0, 0, 0, 0)', route + ': no active pill');
        assert(m.pb >= m.h + 16, `${route}: the screen's foot room ${m.pb}px under a ${m.h}px bar`);
        assert(m.sw <= m.vw, route + ': sideways overflow');
        if (CHECK) {
          const bad = await tapAreas(a, '#nav .nv');
          assert(!bad.length, bad.join('\n'));
        }
      }
      assert(new Set(hs).size === 1, 'tab bar heights differ: ' + hs.join('/'));
      return 'tab bar ' + hs[0] + 'px on all five';
    });

    await step('Android\'s bottom inset still lifts the tab bar (env(safe-area-inset-bottom) in its padding)', async () => {
      const pb = await a.evaluate(() => {
        // the rule as written (computed values resolve env() to 0 in a desktop browser)
        for (const sh of document.styleSheets) {
          let rules;
          try {
            rules = sh.cssRules;
          } catch (e) {
            continue;
          }
          for (const r of rules) {
            const list = r.cssRules ? [...r.cssRules] : [r];
            for (const x of list) if (x.selectorText === '.nav' && /safe-area-inset-bottom/.test(x.style.cssText)) return x.style.cssText;
          }
        }
        return '';
      });
      assert(pb, 'no .nav rule pads by env(safe-area-inset-bottom)');
    });

    await step('Wide screen: the tab bar is still the sticky side rail (stays at the top while the page scrolls)', async () => {
      await a.setViewportSize({ width: 1280, height: 800 });
      await go(a, 'circle', { seg: 'news' }, '.seg-news #news-list');
      const m = await a.evaluate(async () => {
        const nav = document.getElementById('nav');
        const cs = getComputedStyle(nav);
        window.scrollTo(0, 400);
        await new Promise((r) => setTimeout(r, 200));
        const b = nav.getBoundingClientRect();
        const items = [...nav.querySelectorAll('.nv')].map((e) => Math.round(e.getBoundingClientRect().height));
        return { pos: cs.position, top: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), y: Math.round(scrollY), items };
      });
      await pic(a, 'wide-1280-light');
      assert(m.pos === 'sticky' && m.top === 0 && m.w >= 200 && m.h >= 790, 'rail: ' + JSON.stringify(m));
      assert(m.items.every((x) => x >= 44), 'rail items: ' + m.items.join('/'));
      // the circle's header and segments on a wide screen: 44px areas too
      if (CHECK) {
        const bad = [...(await tapAreas(a, '.circle > .segs button')), ...(await tapAreas(a, '.circle-head > .btn, .circle-head > .ib'))];
        assert(!bad.length, bad.join('\n'));
      }
      // sideways phone: the slim rail
      await a.setViewportSize({ width: 844, height: 390 });
      await go(a, 'circle', { seg: 'chat' }, '.seg-chat .card.chat .msgs');
      const land = await a.evaluate(() => {
        const nav = document.getElementById('nav');
        return { pos: getComputedStyle(nav).position, items: [...nav.querySelectorAll('.nv')].map((e) => Math.round(e.getBoundingClientRect().height)), sw: document.documentElement.scrollWidth, vw: innerWidth };
      });
      await pic(a, 'land-844-light');
      assert(land.pos === 'sticky' && land.sw <= land.vw, 'sideways: ' + JSON.stringify(land));
      return `rail ${m.w}×${m.h} at top ${m.top} after scrolling ${m.y}px; sideways ${land.items.join('/')}`;
    });

    await step('Shared pieces elsewhere keep their sizes: the plan\'s segments (the book notes\' bar is notes61\'s, above)', async () => {
      await a.setViewportSize({ width: 390, height: 844 });
      await go(a, 'book-' + bid, { tab: 'notes' }, '.bookpage');
      const nq = await a.evaluate(() => {
        const q = document.querySelector('.notes-bar .fbar-q');
        return q ? Math.round(q.getBoundingClientRect().height) : null;
      });
      await pic(a, 'book-notes-390-light');
      // the plan tab's «تقويم / قايمة» (the other .segs control)
      await go(a, 'book-' + bid, {}, '.bookpage .segs.plan-views');
      const rc = await a.evaluate(() => {
        const s = document.querySelector('.bookpage .segs.plan-views');
        return s ? { h: Math.round(s.getBoundingClientRect().height), b: Math.round(s.querySelector('button').getBoundingClientRect().height) } : null;
      });
      await pic(a, 'book-plan-390-light');
      // chips30: the 30px chips are only the three filter bars': a chip anywhere else keeps .chip's 34px
      const other = await a.evaluate(() => {
        const box = document.createElement('div');
        box.innerHTML = '<span class="chip">كتب</span><div class="chips scroll kfs"><button class="chip kf" data-kf="note">ملاحظة <small>٢</small></button></div>';
        document.getElementById('screen').appendChild(box);
        const hs = [...box.querySelectorAll('.chip')].map((c) => Math.round(c.getBoundingClientRect().height));
        box.remove();
        return hs;
      });
      assert(other.every((x) => x === 34), 'a chip elsewhere is ' + other.join('/') + 'px (want 34)');
      console.log('METRIC ' + JSON.stringify({ phase: PHASE, notesSearch: nq, planSegs: rc }));
      // notes61: the book notes' search box is now the news' 38px one (44px to the finger; checked in its own step)
      assert(nq != null && nq >= 38, 'the book notes\' search box is ' + nq + 'px');
      // its own look (a 44px pill of 38px buttons, as before this change): the circle's slimmer segments stay the circle's
      assert(rc && rc.h === 44 && rc.b === 38, 'the plan\'s segments ' + JSON.stringify(rc));
      return `book notes search ${nq}px, the plan's segments ${rc.h}px (buttons ${rc.b}px)`;
    });

    const errs = [...a.__errors, ...b.__errors].filter((e) => !/favicon|fonts|404/.test(e));
    await step('No page errors', async () => assert(!errs.length, errs.join('\n')));
  } catch (e) {
    console.log('FATAL ' + ((e && e.stack) || e));
    results.push('FAIL');
  } finally {
    await browser.close().catch(() => {});
    await env.stop().catch(() => {});
  }
  const fail = results.filter((r) => r === 'FAIL').length;
  console.log(`\n==== ${results.length - fail} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
