#!/usr/bin/env node
/*
 * Shelf, badges and app updates on a phone (390×844) against the fake Supabase:
 * Goodreads import, search/sort, quick status moves, duplicate warning, friends who read a book,
 * badge levels and details, and the Android update prompt (with a stand-in native layer).
 *
 *   node tests/e2e/shelf.js        # PASS/FAIL per step, exit 1 on any FAIL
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
const ctx = {};
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
async function step(name, fn, needs = []) {
  const missing = needs.filter((k) => ctx[k] === undefined);
  if (missing.length) {
    results.push({ name, status: 'SKIP' });
    return console.log(`SKIP  ${name}  (needs ${missing.join(', ')})`);
  }
  const t0 = Date.now();
  try {
    const d = await fn();
    results.push({ name, status: 'PASS' });
    console.log(`PASS  ${name}  (${Date.now() - t0} ms)${d ? '  — ' + d : ''}`);
  } catch (e) {
    results.push({ name, status: 'FAIL' });
    console.log(`FAIL  ${name}  (${Date.now() - t0} ms)\n      ${String((e && e.message) || e).split('\n').slice(0, 6).join('\n      ')}`);
  }
}
async function until(page, what, fn, arg, timeout = 10000) {
  try {
    await page.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    throw new Error('timed out waiting for: ' + what);
  }
}
const closeSheets = async (p) => {
  for (let i = 0; i < 4 && (await p.$('.sheet-wrap')); i++) await p.keyboard.press('Escape').then(() => T(300));
};
/** Click, and once more after closing a sheet that opened late: a celebration held back while another sheet was open
 *  (a new character, «أول مرة!») opens as soon as that one closes; on a busy runner (CI) that is just when the next
 *  click comes, and it sits over the tab bar. */
async function clickAgain(p, sel) {
  try {
    await p.click(sel, { timeout: 10000 });
  } catch (e) {
    await closeSheets(p);
    await T(500);
    await p.click(sel, { timeout: 15000 });
  }
}
const items = (p) => p.evaluate(() => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}));

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const pages = [];
  let p, q;
  try {
    await step('Two members join a circle', async () => {
      const a = await H.newUser(browser, env, 'mahmoud@test.local', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      p = a.page;
      pages.push(p);
      // Cover images come from Open Library; the sandbox has no internet, so answer with a tiny picture.
      const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8z8AARwMB/1t+5gUAAAAASUVORK5CYII=', 'base64');
      await a.page.context().route('https://covers.openlibrary.org/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: png }));
      await p.fill('#cn-name', 'حلقة المكتبة');
      await p.click('#circle-new button');
      await p.waitForSelector('#join-name');
      await p.fill('#join-name', 'محمود');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.home');
      await T(400);
      await closeSheets(p);
      const code = (await env.fake.sql('select invite_code from public.circles'))[0].invite_code;
      const b = await H.newUser(browser, env, 'sara@test.local', { url: env.siteUrl + '#join-' + code, viewport: { width: 390, height: 844 } });
      q = b.page;
      pages.push(q);
      await q.waitForSelector('#join-name', { timeout: 20000 });
      await q.fill('#join-name', 'سارة');
      await q.click('#join-form button[type=submit]');
      await q.waitForSelector('.home');
      await closeSheets(q);
      ctx.joined = true;
    });

    // shelf-r2-1: «🔒 لوحدي» is a tile beside the challenge; a tap unfolds the help, «＋ ضيف» (and the books) under it
    await step('Private books: one folded tile (help and add a tap away), folds again on return, survives reload, tolerates blocked phone storage', async () => {
      await p.click('[data-go="shelf"]');
      await p.waitForSelector('.my-tile[aria-expanded="false"]');
      // shelf-r6-1: the header is the title, ＋ and ⋯; the challenge and «كتبي لوحدي» share one row under the people
      assert(!(await p.$('.shelf-head .ss-pill')) && await p.$('.shelf-bar > .ss-pill[data-act="set-goal"]') && await p.$('.shelf-bar > .mylib > .my-tile'), 'the challenge and «لوحدي» do not share the row under the people');
      const row = await p.evaluate(() => {
        const a = document.querySelector('.shelf-bar > .ss-pill').getBoundingClientRect(), b = document.querySelector('.shelf-bar .my-tile').getBoundingClientRect();
        return { same: Math.abs(a.top - b.top) < 2, h: Math.round(Math.max(a.height, b.height)) };
      });
      assert(row.same && row.h >= 44 && row.h <= 48, `the challenge and «لوحدي» are not one 44–48px row: ${JSON.stringify(row)}`);
      // at 360px in the three languages: the title beside ＋ ⋯, the two tiles on one row, no words cut, nothing past the edge
      const vp = p.viewportSize();
      await p.setViewportSize({ width: 360, height: 780 });
      for (const lang of ['eg', 'en', 'ar']) {
        await p.evaluate((l) => window.A.L.set(l), lang);
        await p.waitForTimeout(300);
        const m = await p.evaluate(() => {
          const q = (s) => document.querySelector(s);
          const r = (s) => q(s).getBoundingClientRect();
          const h1 = r('.shelf-head h1'), btns = r('.shelf-head .row-btns'), a = r('.shelf-bar > .ss-pill'), b = r('.shelf-bar .my-tile');
          const W = document.documentElement.clientWidth;
          const cut = ['.shelf-bar > .ss-pill .ss-goal > b', '.shelf-bar .my-tile > b'].some((s) => q(s).scrollWidth > q(s).clientWidth + 1);
          return { head: Math.abs((h1.top + h1.bottom) / 2 - (btns.top + btns.bottom) / 2) < 12, row: Math.abs(a.top - b.top) < 2, inside: [h1, btns, a, b].every((x) => x.left >= -0.5 && x.right <= W + 0.5), cut, w: [a.width, b.width].map(Math.round) };
        });
        assert(m.head && m.row && m.inside && !m.cut, `${lang} at 360px: ${JSON.stringify(m)}`);
      }
      await p.evaluate(() => window.A.L.set('eg'));
      await p.setViewportSize(vp);
      await p.click('.my-tile');
      await p.waitForSelector('#my-panel:not([hidden]) [data-act="my-add"]');
      await p.click('[data-go="me"]');
      await p.waitForSelector('.profile');
      await p.click('[data-go="shelf"]');
      await p.waitForSelector('.my-tile[aria-expanded="false"]');
      assert(await p.$('#my-panel[hidden] [data-act="my-add"]'), 'the folded tile lost its add action');
      await p.reload();
      await p.waitForSelector('.shelfpage');
      assert(await p.$('.my-tile[aria-expanded="false"]'), 'the help did not stay folded after reload');
      const safe = await p.evaluate(() => {
        const get = Storage.prototype.getItem, set = Storage.prototype.setItem;
        try {
          Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new Error('storage blocked'); };
          return window.A.V.screens.shelf().includes('my-tile');
        } finally {
          Storage.prototype.getItem = get;
          Storage.prototype.setItem = set;
        }
      });
      assert(safe, 'blocked local storage broke the shelf');
    }, ['joined']);

    await step('Bulk-add one book, then import a Goodreads export: preview counts, other shelves left out', async () => {
      await p.click('[data-go="shelf"]');
      await T(400);
      await p.click('[data-act="shelf-more"]');
      await p.click('.mi:has-text("ضيف كذا كتاب")');
      await p.fill('#bulk-text', 'الأيام - طه حسين');
      await p.click('[data-bulk]');
      await until(p, 'bulk item saved', () => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).length === 1);
      await closeSheets(p);
      await p.click('[data-act="shelf-more"]');
      await p.click('.mi:has-text("Goodreads")');
      await p.setInputFiles('#imp-file', path.join(H.FIXTURES, 'goodreads_library_export.csv'));
      await p.waitForSelector('.imp-sum');
      const sum = await p.$$eval('.imp-sum b', (x) => x.map((e) => e.textContent));
      const notes = await p.$eval('.imp-notes', (e) => e.textContent);
      await H.shot(p, 's01-import-preview');
      assert(sum.join(',') === '٣,١,١', 'read/reading/want: ' + sum.join(','));
      assert(/did-not-finish/.test(notes), 'the did-not-finish shelf is not reported: ' + notes);
      assert(/موجود عندك/.test(notes), 'the existing «الأيام» should be completed, not added: ' + notes);
      await p.click('[data-imp-go]');
      await until(p, 'imported', () => Object.values((window.A.S.shelf.get(window.A.S.me) || {}).items || {}).length === 6);
      const it = await items(p);
      const lotr = it.find((x) => /Fellowship/.test(x.title));
      assert(lotr && lotr.title === 'The Fellowship of the Ring', 'series not stripped: ' + (lotr && lotr.title));
      assert(lotr.rating === 5 && lotr.finished === '2021-03' && lotr.pages === 398, 'rating/date/pages: ' + JSON.stringify(lotr));
      assert(lotr.review === 'Loved it.\n\n"Not all those who wander are lost", truly & deeply.', 'review: ' + JSON.stringify(lotr.review));
      assert(/covers\.openlibrary\.org\/b\/isbn\/9780618346257/.test(lotr.cover), 'cover: ' + lotr.cover);
      const gr = it.find((x) => x.title === 'ثلاثية غرناطة');
      assert(gr && gr.review === 'رواية جميلة،\nفيها حزن كتير.' && gr.author === 'رضوى عاشور', 'Arabic row: ' + JSON.stringify(gr));
      const ayam = it.filter((x) => x.title === 'الأيام');
      assert(ayam.length === 1 && ayam[0].rating === 5 && ayam[0].finished === '2019-05', 'existing book not completed: ' + JSON.stringify(ayam));
      const st = it.reduce((m, x) => ((m[x.status] = (m[x.status] || 0) + 1), m), {});
      assert(st.read === 4 && st.reading === 1 && st.want === 1, 'statuses: ' + JSON.stringify(st));
      await T(600);
      await H.shot(p, 's02-shelf-after-import');
      // importing the same file again adds nothing
      await p.click('[data-act="shelf-more"]');
      await p.click('.mi:has-text("Goodreads")');
      await p.setInputFiles('#imp-file', path.join(H.FIXTURES, 'goodreads_library_export.csv'));
      await p.waitForSelector('.imp-sum');
      const again = await p.$eval('[data-imp-go]', (b) => b.disabled);
      assert(again, 'a second import of the same file offers to add books again');
      await closeSheets(p);
      ctx.imported = true;
      return `${it.length} books; statuses ${JSON.stringify(st)}`;
    }, ['joined']);

    // owner's pick «أ» (2026-12-11): the people row is face tiles — the face, a book-count badge, the name under it
    await step('«مكتبتي» people row: face tiles with the name and a book count, me first and lit; 5+ fit at 390, it slides; 360, dark, English and فصحى', async () => {
      await p.evaluate(() => window.A.V.go('shelf'));
      await p.waitForSelector('.shelfpage .owners.faces .owner');
      const row = () => p.evaluate(() => {
        const { S, V, L } = window.A;
        const box = document.querySelector('.shelfpage .owners');
        const ts = [...box.querySelectorAll('.owner')];
        const t0 = ts[0].getBoundingClientRect();
        const gap = parseFloat(getComputedStyle(box).columnGap) || 0;
        return {
          ids: ts.map((t) => t.dataset.uid),
          me: S.me,
          on: ts.filter((t) => t.classList.contains('on')).map((t) => t.dataset.uid),
          sel: ts.filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.dataset.uid),
          tiles: ts.map((t) => {
            const r = t.getBoundingClientRect(), f = t.querySelector('.of-av .av').getBoundingClientRect(), n = t.querySelector('.of-nm'), b = t.querySelector('.of-n');
            const want = V.shelfCount(t.dataset.uid); // read + reading (notes63 B7-2)
            return { n: n.textContent, under: n.getBoundingClientRect().top >= f.bottom - 1, one: getComputedStyle(n).whiteSpace === 'nowrap' && getComputedStyle(n).textOverflow === 'ellipsis', badge: b ? b.textContent : '', want: want ? L.num(want, { useGrouping: false }) : '', onFace: b ? (() => { const x = b.getBoundingClientRect(); return x.top < f.bottom && x.bottom > f.top; })() : true, h: Math.round(r.height), edge: getComputedStyle(t).borderTopWidth, lip: getComputedStyle(t).boxShadow, label: t.getAttribute('aria-label') };
          }),
          fit: Math.floor((box.clientWidth + gap) / (t0.width + gap)),
          slides: getComputedStyle(box).overflowX === 'auto' && getComputedStyle(box).flexWrap === 'nowrap',
          sw: document.scrollingElement.scrollWidth <= innerWidth + 1,
        };
      });
      let m = await row();
      assert(m.ids[0] === m.me && m.on.join() === m.me && m.sel.join() === m.me, 'me first and lit: ' + JSON.stringify(m));
      assert(m.tiles.every((t) => t.under && t.one && t.badge === t.want && t.onFace && t.h >= 44 && t.edge !== '0px' && /rgb/.test(t.lip)), 'tiles: ' + JSON.stringify(m.tiles));
      assert(m.tiles[0].n === 'أنا' && m.tiles[0].badge && /كتب|كتاب/.test(m.tiles[0].label), 'my tile: ' + JSON.stringify(m.tiles[0]));
      assert(m.fit >= 5 && m.slides && m.sw, `5+ tiles at 390 and a sliding row: ${JSON.stringify({ fit: m.fit, slides: m.slides, sw: m.sw })}`);
      await H.shot(p, 's01b-people-row');
      // a tap on سارة's face: her shelf, her tile lit
      const sara = m.ids[1];
      await p.click(`.shelfpage .owners .owner[data-uid="${sara}"]`);
      await until(p, 'her shelf', (u) => (document.querySelector('.shelfpage .owners .owner.on') || {}).dataset?.uid === u && /سارة/.test(document.querySelector('.shelf-head h1').textContent), sara);
      m = await row();
      assert(m.ids[0] === m.me && m.on.join() === sara, 'her tile lit, me still first: ' + JSON.stringify(m.on));
      await p.click(`.shelfpage .owners .owner[data-uid="${m.me}"]`);
      await until(p, 'my shelf again', () => /مكتبتي/.test(document.querySelector('.shelf-head h1').textContent));
      // 360, the three languages and dark
      const vp = p.viewportSize();
      await p.setViewportSize({ width: 360, height: 780 });
      const setLang = (l) => p.evaluate((l) => { window.A.L.set(l); window.A.V.render(true); }, l).then(() => p.waitForTimeout(400));
      try {
      for (const [lang, me, re] of [['eg', 'أنا', /كتب|كتاب/], ['en', 'Me', /\d+ books?$/], ['ar', 'أنا', /كتب|كتاب/]]) {
        await setLang(lang);
        m = await row();
        assert(m.tiles[0].n === me && re.test(m.tiles[0].label) && m.sw && m.fit >= 4, `${lang} at 360: ${JSON.stringify({ t: m.tiles[0], fit: m.fit, sw: m.sw })}`);
        assert(m.tiles.every((t) => t.badge === t.want), `${lang} badges: ` + JSON.stringify(m.tiles.map((t) => [t.badge, t.want])));
      }
      await setLang('eg');
      await p.evaluate(() => (document.documentElement.dataset.theme = 'dark'));
      await p.waitForTimeout(300);
      const dark = await p.evaluate(() => { const t = document.querySelector('.shelfpage .owners .owner'); const s = getComputedStyle(t); return { bg: s.backgroundColor, edge: s.borderTopColor, badge: getComputedStyle(t.querySelector('.of-n')).color }; });
      assert(dark.bg !== dark.edge, 'no edge in dark: ' + JSON.stringify(dark));
      await H.shot(p, 's01c-people-row-dark-360');
      } finally {
        await setLang('eg');
        await p.evaluate(() => (document.documentElement.dataset.theme = 'light'));
        await p.setViewportSize(vp);
      }
      return m.tiles.map((t) => `${t.n} ${t.badge || '-'}`).join(' | ');
    }, ['imported']);

    await step('Search and sort the shelf', async () => {
      // make the read tab long enough to show the tools
      await p.evaluate(async () => {
        const { D, S, U } = window.A;
        const t = U.nowIso();
        await D.mutate(`shelf/${S.me}`, () => {
          const items = Object.assign({}, S.shelf.get(S.me).items);
          for (const [i, n] of ['أولاد حارتنا|نجيب محفوظ', 'عبقرية عمر|العقاد', 'Dune|Frank Herbert'].entries()) {
            const [title, author] = n.split('|');
            items['x' + i] = { title, author, status: 'read', rating: i + 1, finished: '', tags: [], pages: 0, review: '', at: t, updatedAt: t };
          }
          return { items };
        });
      });
      await p.evaluate(() => window.A.V.go('shelf', { st: 'read' }));
      await p.waitForSelector('#sh-q');
      await p.fill('#sh-q', 'محفوظ');
      await T(300);
      const hits = await p.$$eval('.shelf-list .sl-t b', (x) => x.map((e) => e.textContent));
      assert(hits.length === 1 && hits[0] === 'أولاد حارتنا', 'search by author: ' + hits.join(' | '));
      await p.fill('#sh-q', 'غرناطه'); // ه for ة still finds it
      await T(300);
      const hits2 = await p.$$eval('.shelf-list .sl-t b', (x) => x.map((e) => e.textContent));
      assert(hits2.length === 1 && hits2[0] === 'ثلاثية غرناطة', 'search ignoring spelling: ' + hits2.join(' | '));
      await p.fill('#sh-q', '');
      await p.selectOption('#sh-sort', 'rating');
      await T(300);
      const first = await p.$eval('.shelf-list .sl-t b', (e) => e.textContent);
      assert(['The Fellowship of the Ring', 'الأيام', "Man's Search for Meaning"].includes(first), 'sorted by rating, first is ' + first);
      // the line under a title wraps (to two lines at most) instead of cutting «قريناه سوا» and the like
      const cut = await p.$$eval('.shelf-list .sl-t small', (x) => x.filter((e) => e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 || getComputedStyle(e).whiteSpace === 'nowrap').map((e) => e.textContent));
      assert(!cut.length, 'cut under a title: ' + cut.slice(0, 3).join(' | '));
      await H.shot(p, 's03-shelf-search');
      return 'author, spelling-insensitive title, rating sort';
    }, ['imported']);

    await step('Want → reading → read from the book sheet, then rate it', async () => {
      await p.evaluate(() => window.A.V.go('shelf', { st: 'want' }));
      await T(300);
      await p.click('.shelf-list li button');
      await p.click('[data-move="reading"]');
      await until(p, 'moved to reading', () => Object.values(window.A.S.shelf.get(window.A.S.me).items).some((x) => /Sapiens/.test(x.title) && x.status === 'reading'));
      await T(400);
      await p.evaluate(() => window.A.V.go('shelf', { st: 'reading' }));
      await T(300);
      await p.click('.shelf-list li button:has-text("Sapiens")');
      await p.click('[data-move="read"]');
      await p.waitForSelector('#sf-form', { timeout: 4000 });
      await p.click('#sf-stars [data-star="4"]');
      await p.click('#sf-form .row-btns.end > .btn:last-child');
      await until(p, 'finished and rated', () => Object.values(window.A.S.shelf.get(window.A.S.me).items).some((x) => /Sapiens/.test(x.title) && x.status === 'read' && x.rating === 4 && x.finished));
      return 'Sapiens: want → reading → read ★4';
    }, ['imported']);

    await step('Adding a book that is already there asks first', async () => {
      await closeSheets(p);
      await p.click('[data-act="shelf-add"]');
      await p.fill('#sf-title', 'الايام'); // different hamza spelling
      await p.fill('#sf-author', 'طه حسين');
      await p.click('#sf-form .row-btns.end > .btn:last-child');
      await p.waitForSelector('.sheet-wrap.in [data-ok], .confirm', { timeout: 4000 }).catch(() => {});
      const asked = await p.evaluate(() => /موجود في مكتبتك/.test(document.body.textContent));
      assert(asked, 'no duplicate warning');
      await closeSheets(p);
      const n = (await items(p)).filter((x) => /الأيام|الايام/.test(x.title)).length;
      assert(n === 1, 'duplicate was added anyway: ' + n);
    }, ['imported']);

    await step("A friend's copy shows in the book sheet", async () => {
      await q.evaluate(async () => {
        const { D, S, U } = window.A;
        const t = U.nowIso();
        await D.mutate(`shelf/${S.me}`, () => ({ items: { a1: { title: 'ثلاثية غرناطة', author: 'رضوى عاشور', status: 'read', rating: 5, finished: '2024-01', tags: [], pages: 0, review: '', at: t, updatedAt: t } } }));
      });
      await until(p, 'friend shelf synced', () => [...window.A.S.shelf.values()].some((s) => s.id !== window.A.S.me && s.items && s.items.a1), null, 8000);
      await p.evaluate(() => window.A.V.go('shelf', { st: 'read' }));
      await T(300);
      await p.click('.shelf-list li button:has-text("ثلاثية غرناطة")');
      await p.waitForSelector('.sd-others');
      const who = await p.$eval('.sd-others', (e) => e.textContent);
      await H.shot(p, 's04-book-sheet-friends');
      assert(/سارة/.test(who), 'friend not listed: ' + who);
      await closeSheets(p);
    }, ['imported']);

    await step('A big library (1,500 books): pages as you scroll, years, letters, filters', async () => {
      await q.evaluate(async () => {
        const { D, S, U } = window.A;
        const t = U.nowIso();
        const items = {};
        const tags = ['novel', 'history', 'philo'];
        for (let i = 0; i < 1500; i++) {
          const y = 2026 - (i % 6);
          items['big' + i] = { title: (i % 2 ? 'Book ' : 'كتاب ') + String(i).padStart(4, '0'), author: 'Author ' + (i % 40), status: i % 10 === 9 ? 'want' : 'read', rating: i % 6, finished: `${y}-${String(1 + (i % 12)).padStart(2, '0')}`, tags: [tags[i % 3]], lists: i % 7 === 0 ? ['كلاسيكيات'] : [], pages: 100 + (i % 400), review: '', at: t, updatedAt: t };
        }
        await D.mutate(`shelf/${S.me}`, () => ({ items }));
      });
      await T(1500);
      await closeSheets(q); // 1,500 books is a level up: its celebration opens on top
      const t0 = Date.now();
      await q.evaluate(() => window.A.V.go('shelf', { st: 'read' }));
      await q.waitForSelector('.shelf-list li');
      const ms = Date.now() - t0;
      const rows = await q.$$eval('.shelf-list li', (x) => x.length);
      assert(rows <= 100, 'drew ' + rows + ' rows at once');
      const years = await q.$$eval('.sh-year', (x) => x.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      assert(years.length >= 1 && /٢٠٢٦/.test(years[0]), 'no year groups: ' + years.join(' | '));
      await q.evaluate(() => document.querySelector('.sh-more').scrollIntoView());
      await q.waitForFunction(() => document.querySelectorAll('.shelf-list li').length > 100, null, { timeout: 5000 });
      // sorted by name: a letter index jumps
      await closeSheets(q);
      await q.selectOption('#sh-sort', 'title');
      await q.waitForSelector('.sh-az button');
      const letters = await q.$$eval('.sh-az button', (x) => x.map((e) => e.textContent));
      assert(letters.includes('B') && letters.includes('ك'), 'letters: ' + letters.join(''));
      await q.click('.sh-az button:has-text("ك")');
      await T(600);
      const top = await q.evaluate(() => [...document.querySelectorAll('.shelf-list li')].find((li) => li.getBoundingClientRect().top >= 0).textContent);
      assert(/كتاب/.test(top), 'the jump landed on ' + top.slice(0, 40));
      // filters: ★5, a tag and one of my shelves
      await q.click('[data-act="shelf-filter"]');
      await q.click('.sheet [data-k="rating"][data-v="5"]');
      await q.click('.sheet [data-k="tag"][data-v="philo"]');
      await q.click('.sheet [data-apply]');
      await T(300);
      const shown = await q.$eval('.sh-active', (e) => e.textContent);
      const want = await q.evaluate(() => Object.values(window.A.S.shelf.get(window.A.S.me).items).filter((x) => x.status === 'read' && x.rating >= 5 && x.tags.includes('philo')).length);
      assert(new RegExp(want.toLocaleString('ar-EG')).test(shown) || shown.includes(String(want)), `filter count: ${shown} vs ${want}`);
      await q.click('.sh-active [data-k="tag"]');
      await q.click('.sh-active [data-k="rating"]');
      await q.click('.sh-lists [data-list="كلاسيكيات"]');
      await T(300);
      const cls = await q.$eval('.sh-active', (e) => e.textContent);
      assert(/كلاسيكيات/.test(cls), 'list filter not on: ' + cls);
      await H.shot(q, 's08-big-library');
      return `${ms} ms to the first rows; ${rows} rows drawn, ${years.length} years`;
    }, ['imported']);

    await step('My shelves, didn’t finish, and reading a book again', async () => {
      await closeSheets(p);
      await p.evaluate(() => window.A.V.go('shelf', { st: 'read' }));
      await p.click('.shelf-list li button:has-text("الأيام")');
      await p.click('.sheet [data-edit]');
      await p.fill('#sf-list-new', 'أعيده');
      await p.click('[data-addlist]');
      await p.click('#sf-form .row-btns.end > .btn:last-child');
      await until(p, 'on my shelf «أعيده»', () => Object.values(window.A.S.shelf.get(window.A.S.me).items).some((x) => /الأيام/.test(x.title) && (x.lists || []).includes('أعيده')));
      // read it again: the old date goes into its history
      await T(400);
      await p.click('.shelf-list li button:has-text("الأيام")');
      await p.click('.sheet [data-reread]');
      await p.fill('#rr-m', '2026-09');
      await p.click('#rr-f .row-btns.end > .btn:last-child');
      await until(p, 'second read saved', () => Object.values(window.A.S.shelf.get(window.A.S.me).items).some((x) => /الأيام/.test(x.title) && x.finished === '2026-09' && (x.reads || []).length === 1));
      // reading → didn't finish → back to reading
      await p.evaluate(async () => window.A.V.saveShelfItem('dnf1', { title: 'كتاب طويل', author: '', status: 'reading', rating: 0, review: '', tags: [], pages: 900 }));
      await p.evaluate(() => window.A.V.go('shelf', { st: 'reading' }));
      await T(300);
      await p.click('.shelf-list li button:has-text("كتاب طويل")');
      await p.click('[data-move="dnf"]');
      await until(p, 'dnf', () => window.A.S.shelf.get(window.A.S.me).items.dnf1.status === 'dnf');
      await p.evaluate(() => window.A.V.go('shelf', { st: 'dnf' }));
      await p.waitForSelector('.tab.on:has-text("سبته")');
      // rename and remove a shelf from ⋯ → «رفوفي»
      await p.click('[data-act="shelf-more"]');
      await p.click('.mi:has-text("رفوفي")');
      await p.click('[data-ren="أعيده"]');
      await p.fill('#ask-v', 'أقرأه تاني');
      await p.click('#ask-f button');
      await until(p, 'renamed', () => Object.values(window.A.S.shelf.get(window.A.S.me).items).some((x) => (x.lists || []).includes('أقرأه تاني')) && !Object.values(window.A.S.shelf.get(window.A.S.me).items).some((x) => (x.lists || []).includes('أعيده')));
      await closeSheets(p);
      return 'shelf added, renamed; re-read kept 2 dates; dnf tab';
    }, ['imported']);

    await step('Badges: earned and near first, three per row, remaining catalogue folds, tier details stay', async () => {
      await p.evaluate(async () => {
        const { D, U } = window.A;
        const days = {}, secs = {};
        for (let i = 0; i < 40; i++) {
          const d = U.addDays(U.today(), -i);
          days[d] = i === 3 ? 120 : 30;
          secs[d] = 1100;
        }
        await D.updateMe(() => ({ days, secs }));
      });
      await T(800);
      await closeSheets(p);
      await p.click('[data-go="me"]');
      await T(500);
      const grid = await p.evaluate(() => {
        const cards = [...document.querySelectorAll('.badges .bdg')];
        const tops = new Set(cards.slice(0, 6).map((c) => Math.round(c.getBoundingClientRect().top)));
        return { n: cards.length, perRow: 6 / tops.size, got: document.querySelectorAll('.badges .bdg.got').length };
      });
      assert(grid.perRow === 3, 'cards per row: ' + grid.perRow);
      // 23 + the 7 newer ones (boss, big chest, gifts, pranks, reactions, characters, day-off reading) + the contents' 2
      // (headings, a book indexed to the end); the golden page's badge only shows to those who earned it (taken out 2026-11-29)
      assert(grid.n === 32, 'groups: ' + grid.n);
      assert(await p.$('.bdg-all:not([open])'), 'the remaining catalogue should start folded');
      const visible = await p.$$eval('.badges .bdg', (cards) => cards.filter((c) => c.checkVisibility()).length);
      assert(visible <= 9, 'too many badges before expanding: ' + visible);
      await p.click('.bdg-all summary');
      await p.click('.bdg[data-g="pages"]');
      await p.waitForSelector('.bd-tiers');
      const tiers = await p.$$eval('.bd-tiers li', (x) => x.map((e) => e.classList.contains('got')));
      assert(tiers.join() === 'true,true,false,false', 'page levels: ' + tiers.join());
      assert(await p.$('.bd-tip'), 'no how-to tip');
      await H.shot(p, 's05-badge-detail');
      await closeSheets(p);
      return `${grid.n} groups, ${grid.got} with a level earned`;
    }, ['joined']);

    await step('Android update: checks by itself, asks with what is new since my build, installs the newest', async () => {
      await p.route('https://api.github.com/**', (route) =>
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            name: 'نقرأ سوا — Android (build 15)',
            published_at: new Date().toISOString(),
            assets: [{ name: 'naqra-sawa.apk', size: 9800000, updated_at: new Date().toISOString() }],
            body: 'notes\n\n<!-- whats-new\n15|ميزة ١٥|Feature 15\n14|ميزة ١٤|Feature 14\n13|ميزة ١٣|Feature 13\n12|قديمة|Old\n-->',
          }),
        }),
      );
      await p.evaluate(() => {
        const A = window.A;
        A.P.native = true;
        A.P.cfg.apkUrl = 'https://github.com/o/r/releases/download/android-latest/naqra-sawa.apk';
        window.__inst = [];
        const plugins = { App: { getInfo: async () => ({ build: '12' }) }, AppUpdate: { canInstall: async () => ({ allowed: true }), addListener: async () => ({ remove() {} }), install: async (o) => window.__inst.push(o) } };
        A.P.plugin = (n) => plugins[n] || null;
        A.U.store.del('updCheckedAt');
        A.U.store.del('updLater');
      });
      await p.evaluate(() => window.A.Upd.check());
      await p.waitForSelector('.upd-ask', { timeout: 5000 });
      const news = await p.$$eval('.upd-news li', (x) => x.map((e) => e.textContent));
      assert(news.join('|') === 'ميزة ١٥|ميزة ١٤|ميزة ١٣', 'what is new: ' + news.join('|'));
      assert(await p.$('[data-go="settings"] .nv-b'), 'no dot on the Settings tab');
      await H.shot(p, 's06-update-prompt');
      await p.click('[data-upd-later]');
      await T(400);
      await p.evaluate(() => window.A.Upd.check(true));
      await T(500);
      assert(!(await p.$('.upd-ask')), 'asked again right after «Later»');
      // a celebration held back while the prompt was open shows now (a slow box: just as the tab is tapped): let it
      // open, close it, then tap «إعدادات» (once more, under anything that opened later still)
      await T(1200);
      await closeSheets(p);
      await clickAgain(p, '[data-go="settings"]');
      await until(p, 'Settings open', () => window.A.V.state.route === 'settings' && !!document.querySelector('.upd-row [data-act="app-update"]'));
      await p.click('.upd-row [data-act="app-update"]');
      await until(p, 'install requested', () => window.__inst.length === 1);
      const req = await p.evaluate(() => window.__inst[0]);
      assert(req.minBuild === 15 && /android-latest/.test(req.url), 'install request: ' + JSON.stringify(req));
      return 'prompt with builds 13–15, «Later» respected, installs build ≥ 15';
    }, ['joined']);
    await step('Settings › «عن التطبيق»: the version on one line and «أحدث نسخة ✓» under it, at 360–412px', async () => {
      const vp = p.viewportSize();
      await p.evaluate(async () => {
        const A = window.A;
        const app = A.P.plugin('App');
        app.getInfo = async () => ({ build: '15' });
        await A.Upd.check(true);
        A.V.go('settings', { g: 'app' });
      });
      await p.waitForSelector('.settings .upd-row .upd-ok');
      const out = [];
      for (const w of [360, 390, 412]) {
        await p.setViewportSize({ width: w, height: 800 });
        await T(250);
        const r = await p.evaluate(() => {
          const row = document.querySelector('.settings .upd-row');
          const v = row.querySelector('.upd-v'), ok = row.querySelector('.upd-ok'), btn = row.querySelector('[data-act="upd-check"]');
          const lh = (e) => parseFloat(getComputedStyle(e).lineHeight) || 20;
          const vr = v.getBoundingClientRect(), kr = ok.getBoundingClientRect(), br = btn.getBoundingClientRect();
          const apart = (a) => a.right <= br.left + 1 || a.left >= br.right - 1;
          return { v: v.textContent, ok: ok.textContent, vLines: Math.round(vr.height / lh(v)), okLines: Math.round(kr.height / lh(ok)), apart: apart(vr) && apart(kr), under: kr.top >= vr.bottom - 1, fits: v.scrollWidth <= v.clientWidth + 1 };
        });
        out.push(w + ':' + JSON.stringify(r));
        assert(r.vLines === 1 && r.okLines === 1 && r.apart && r.under && r.fits && r.ok === 'أحدث نسخة ✓' && /١٥/.test(r.v), w + 'px: ' + JSON.stringify(r));
      }
      await H.shot(p, 's06b-settings-version');
      await p.setViewportSize(vp);
      return out.length + ' widths';
    }, ['joined']);
    await step('Edit what I wrote: a note, a reply, a chat message, a suggestion, the book title and cover', async () => {
      await p.unroute('https://api.github.com/**').catch(() => {});
      await p.evaluate(() => {
        window.A.P.native = false; // back to the web app for the rest
        window.A.V.go('books');
      });
      await closeSheets(p);
      await p.locator('[data-act="add-book"]:visible').first().click();
      await p.setInputFiles('#ab-file', path.join(H.FIXTURES, 'arabic-40.pdf'));
      await p.waitForSelector('#ab-form');
      await p.click('#ab-form button.btn.big');
      await p.waitForSelector('#pl-form');
      await p.click('#pl-form [data-preset="p10"]');
      await T(200);
      await p.click('#pl-form .row-btns.end > .btn:last-child');
      await T(1000);
      await closeSheets(p);
      const bid = await p.evaluate(() => [...window.A.S.books.keys()][0]);
      // a note
      await p.evaluate((bid) => window.A.V.composeNote({ bookId: bid, page: 2, rect: { x: 0.5, y: 0.5, w: 0, h: 0 }, crop: null }), bid);
      await p.waitForSelector('.sheet-wrap.in #nk-text');
      await p.fill('#nk-text', 'ملاحظة أولى');
      await p.click('.sheet-wrap.in [data-save]');
      await until(p, 'note saved', () => [...window.A.S.notes.values()].some((n) => n.text === 'ملاحظة أولى'));
      await until(p, 'sheet gone', () => !document.querySelector('.sheet-wrap'));
      const nid = await p.evaluate(() => [...window.A.S.notes.values()].find((n) => n.text === 'ملاحظة أولى').id);
      await p.evaluate((nid) => window.A.V.openNote(nid), nid);
      await p.click('[data-ntmore]'); // «عدّل» is behind ⋯ in the note's sheet
      await p.click('[data-editnote]');
      await p.waitForSelector('#en-text');
      await p.fill('#en-text', 'ملاحظة بعد التعديل');
      await p.click('.sheet-wrap.in [data-kind="q"]');
      await p.click('.sheet-wrap.in [data-save]');
      await until(p, 'note edited', (nid) => { const n = window.A.S.notes.get(nid); return n.text === 'ملاحظة بعد التعديل' && n.kind === 'q' && n.edited; }, nid);
      // a reply on it, then edit the reply
      await until(p, 'sheet gone', () => !document.querySelector('.sheet-wrap'));
      await p.evaluate((nid) => window.A.V.openNote(nid), nid);
      await p.fill('[data-reply] textarea', 'رد أول');
      await p.click('[data-reply] button');
      await until(p, 'reply saved', (nid) => Object.values(window.A.S.notes.get(nid).replies || {}).some((r) => r.text === 'رد أول'), nid);
      await p.click('[data-editrep]');
      await p.waitForSelector('#et-text');
      await p.fill('#et-text', 'رد بعد التعديل');
      await p.click('[data-edit-text] .row-btns.end > .btn:last-child');
      await until(p, 'reply edited', (nid) => Object.values(window.A.S.notes.get(nid).replies || {}).some((r) => r.text === 'رد بعد التعديل' && r.edited), nid);
      await T(400);
      const tag = await p.evaluate(() => document.querySelectorAll('.sheet .edited').length);
      assert(tag >= 2, '«معدّلة» labels shown: ' + tag);
      await H.shot(p, 's07-edited-note');
      await closeSheets(p);
      // a chat message
      await p.evaluate((bid) => window.A.V.openMajlis(bid), bid); // «المجلس» on this book (round 50)
      await T(300);
      await p.fill('textarea[id^="in-"]', 'رسالة فيها غلطة');
      await p.click('.composer button.btn');
      await until(p, 'message sent', () => window.A.S.msgs.some((m) => m.text === 'رسالة فيها غلطة'));
      await T(300);
      await p.click('.msg.mine .msg-more');
      await p.click('.menu .mi:has-text("عدّل الرسالة")');
      await p.waitForSelector('#et-text');
      await p.fill('#et-text', 'رسالة من غير غلطة');
      await p.click('[data-edit-text] .row-btns.end > .btn:last-child');
      await until(p, 'message edited', () => window.A.S.msgs.some((m) => m.text === 'رسالة من غير غلطة' && m.edited));
      // a suggestion
      await p.evaluate(() => window.A.V.propose());
      await p.fill('#pr-title', 'كتاب مقترح');
      await p.click('#prop-form .row-btns.end > .btn:last-child');
      await until(p, 'suggested', () => [...window.A.S.proposals.values()].some((x) => x.title === 'كتاب مقترح'));
      await until(p, 'sheet gone', () => !document.querySelector('.sheet-wrap'));
      const pid = await p.evaluate(() => [...window.A.S.proposals.values()].find((x) => x.title === 'كتاب مقترح').id);
      await p.evaluate((pid) => window.A.V.actions['prop-menu']({ dataset: { id: pid } }), pid);
      await p.click('.menu .mi:has-text("عدّل الاقتراح")');
      await p.waitForSelector('#prop-form');
      await p.fill('#pr-title', 'كتاب مقترح (اسم صح)');
      await p.fill('#pr-note', 'عشان جميل');
      await p.click('#prop-form .row-btns.end > .btn:last-child');
      await until(p, 'suggestion edited', (pid) => { const x = window.A.S.proposals.get(pid); return x.title === 'كتاب مقترح (اسم صح)' && x.note === 'عشان جميل'; }, pid);
      // book cover removed + title
      await p.evaluate((bid) => window.A.V.editBook(bid), bid);
      await p.waitForSelector('#eb-form');
      const hadCover = await p.evaluate((bid) => !!window.A.S.books.get(bid).cover, bid);
      if (hadCover) await p.click('#eb-cover [data-cf-clear]');
      await p.fill('#eb-title', 'عنوان جديد');
      await p.click('#eb-form .row-btns button.btn');
      await until(p, 'book edited', (bid) => { const b = window.A.S.books.get(bid); return b.title === 'عنوان جديد' && !b.cover; }, bid);
      return `note, reply, message, suggestion, book (cover ${hadCover ? 'removed' : 'none'})`;
    }, ['joined']);
  } finally {
    console.log('\n==== console / page errors ====');
    for (const pg of pages) for (const e of pg.__errors || []) console.log('  ' + e);
    const bad = results.filter((r) => r.status === 'FAIL').length;
    const skip = results.filter((r) => r.status === 'SKIP').length;
    console.log(`==== ${results.length - bad - skip} passed, ${bad} failed, ${skip} skipped — screenshots in tests/e2e/shots`);
    await browser.close();
    await env.stop();
    process.exit(bad ? 1 : 0);
  }
})();
