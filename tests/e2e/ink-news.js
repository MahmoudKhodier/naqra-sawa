#!/usr/bin/env node
/*
 * «خط إيدي» in the circle's news: ink pages shared with the circle (col 'ink', id <uid>~<book>~<page>) by other
 * members (and my own copy) show as a card kind 'ink' — one per person, book and day, the pages folded
 * («ص ٥، ٦، ٨»), the newest page's picture; a tap opens the reader at that page. The kind chip «خط إيدي» counts
 * them and the counts add up; «من غير حرق» locks pages past my reach (V.lockedCard); a deleted page leaves the
 * card; English; dark. No reactions or replies on ink.
 *
 *   node tests/e2e/ink-news.js
 *
 * Screenshots: tests/e2e/shots/inknews-*.png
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
    console.log(`FAIL  ${name}\n      ${String((e && e.stack) || e).split('\n').slice(0, 6).join('\n      ')}`);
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
async function shot(p, name) {
  await p.addStyleTag({ content: '#toasts { visibility: hidden !important; }' });
  await T(300);
  return H.shot(p, name);
}

/* Shared ink pages written in this member's name (as ink.js mirrors a shared page): o = [{page, ago (minutes), th, words}] */
const seed = (p, bookId, list) =>
  p.evaluate(
    async ({ bookId, list }) => {
      const { D, S, InkX } = window.A;
      for (const o of list) {
        const y = 1500 + (o.page % 5) * 900;
        const wave = [];
        for (let i = 0; i <= 10; i++) wave.push(1500 + i * 700, y + (i % 2 ? -260 : 260));
        const s = [
          { t: 'hl', i: 'h' + o.page, c: (o.page % 3) + 1, w: 380, sn: 1, p: [1400, y + 1400, 8600, y + 1400] },
          { t: 'pen', i: 'p' + o.page, c: o.page % 2 ? 'r' : 'b', w: 42, p: wave },
          { t: 'sh', i: 's' + o.page, f: 'el', c: 'g', w: 42, p: [5800, y + 500, 8200, y + 1100] },
        ];
        if (o.words) s.push({ t: 'tx', i: 't' + o.page, c: 'p', z: 300, x: 2500, y: y + 2000, w: 5000, d: 'r', tx: o.words, ls: [o.words] });
        // pages meant for today (under an hour ago) stay after midnight: in the first hour of a day their minutes are
        // squeezed into the part of the day gone by, in the same order (a run just after midnight split them)
        const now = Date.now(), dayStart = new Date(now).setHours(0, 0, 0, 0);
        const squeeze = o.ago < 60 ? Math.min(1, (now - dayStart - 5000) / 3600000) : 1;
        const doc = { b: bookId, page: o.page, by: S.me, at: new Date(now - o.ago * 60000 * squeeze).toISOString(), v: 1, ar: 1414, s };
        if (o.th) {
          const pic = InkX.picture(doc);
          doc.th = pic.src;
          doc.thb = [pic.rect.x, pic.rect.y, pic.rect.w, pic.rect.h];
        }
        await D.set(`ink/${S.me}~${bookId}~${o.page}`, doc);
      }
      return S.me;
    },
    { bookId, list },
  );

/* The ink cards in the news: who, the line under the name, a picture, words, locked */
// circle-r3-o1: the news' person filter is «كل الناس ⌄», a menu (data-v = the member's id, '' = everyone)
const pickWho = async (p, u) => {
  await p.click('.feed [data-act="news-who"]');
  await p.click(`.menu-sheet .mi[data-v="${u}"]`);
  await p.waitForSelector('.menu-sheet', { state: 'detached' }).catch(() => {});
};
const inkCards = (p) =>
  p.$$eval('#news-list .ncard.k-ink', (cs) =>
    cs.map((c) => ({
      who: (c.querySelector('.nc-who b') || {}).textContent || '',
      sub: ((c.querySelector('.nc-l2') || c.querySelector('.nc-who small') || {}).textContent || '').replace(/\s+/g, ' '),
      img: !!c.querySelector('.inkc-pic img'),
      words: ((c.querySelector('.inkc-w') || {}).textContent || '').trim(),
      locked: c.classList.contains('locked'),
      lock: ((c.querySelector('.nc-lock') || {}).textContent || '').trim(),
      extra: !!c.querySelector('[data-rx], .nc-reply, .nc-acts'),
    })),
  );

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, c, bookId, ub, uc;
  const go = (p) => p.evaluate(() => window.A.V.go('circle', { seg: 'news' }));
  try {
    await step('A circle of three with a book; I have read up to p. 12', async () => {
      const A = await H.newUser(browser, env, 'ina@test.local', { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      a = A.page;
      await a.fill('#cn-name', 'حلقة الخط');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'محمود');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.fill('#pl-per', '4');
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length), null, { timeout: 20000 });
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      await a.evaluate((id) => window.A.D.saveProg(id, () => ({ last: 12 })), bookId);
      const cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const join = async (email, name) => {
        const X = await H.newUser(browser, env, email, { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 } });
        await X.page.waitForSelector('#join-name', { timeout: 20000 });
        await X.page.fill('#join-name', name);
        await X.page.click('#join-form button[type=submit]');
        await X.page.waitForSelector('.shell #screen .home', { timeout: 15000 });
        await X.page.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
        await until(X.page, 'the book', (id) => window.A.S.books.has(id), bookId);
        return X.page;
      };
      b = await join('inb@test.local', 'سارة');
      c = await join('inc@test.local', 'ليلى');
      await until(a, 'three members', () => window.A.S.members.size === 3);
      await T(1200);
      await closeAll(a);
    });

    await step('Shared ink seeded: Sara p. 5, 6, 8 (with words) and p. 30 (past my reach) today; Layla p. 3 yesterday and p. 4 today; my own p. 7', async () => {
      ub = await seed(b, bookId, [
        { page: 5, ago: 30, th: true, words: 'سطر في الهامش' },
        { page: 6, ago: 20 },
        { page: 30, ago: 10, th: true },
        { page: 8, ago: 2, th: true, words: 'فكرة حلوة هنا' },
      ]);
      uc = await seed(c, bookId, [
        { page: 3, ago: 26 * 60, th: true },
        { page: 4, ago: 40, th: true },
      ]);
      await seed(a, bookId, [{ page: 7, ago: 50, th: true }]);
      await until(a, 'all 7 pages here', () => window.A.S.ink && window.A.S.ink.size === 7, null, 15000);
      return `${ub.slice(0, 6)} / ${uc.slice(0, 6)}`;
    });

    await step('News: one card per person, book and day, pages folded «ص ٥، ٦، ٨», the newest page\'s picture, words; Layla twice (two days); mine; no reactions or replies', async () => {
      await go(a);
      await a.waitForSelector('#news-list .ncard.k-ink');
      const cards = await inkCards(a);
      const open = cards.filter((x) => !x.locked);
      const sara = open.filter((x) => x.who === 'سارة');
      assert(sara.length === 1, 'Sara\'s open cards: ' + JSON.stringify(cards));
      assert(sara[0].sub.includes('ص ٥، ٦، ٨') && sara[0].sub.includes('خط إيد') && sara[0].img, 'Sara\'s card: ' + JSON.stringify(sara[0]));
      // the pictured page (p. 8) shows its own words; the other pages' typed words go under it
      assert(sara[0].words === 'سطر في الهامش', 'words: ' + sara[0].words);
      const layla = open.filter((x) => x.who === 'ليلى');
      assert(layla.length === 2 && layla.every((x) => x.img) && layla.some((x) => /ص ٣\b|ص ٣ /.test(x.sub + ' ')) && layla.some((x) => x.sub.includes('ص ٤')), 'Layla: ' + JSON.stringify(layla));
      assert(open.some((x) => x.who === 'محمود' && x.sub.includes('ص ٧')), 'mine: ' + JSON.stringify(open));
      assert(!cards.some((x) => x.extra), 'reactions/replies on an ink card: ' + JSON.stringify(cards));
      // newest first: Sara's (2 minutes ago) leads the ink cards
      assert(cards[0].who === 'سارة' && !cards[0].locked, 'order: ' + cards.map((x) => x.who + (x.locked ? '🔒' : '')).join(', '));
      // the picture is the page's own (th) when there is one
      const src = await a.$eval('#news-list .ncard.k-ink:not(.locked) .inkc-pic img', (e) => e.src.slice(0, 22));
      assert(src.startsWith('data:image/'), 'picture: ' + src);
      await a.$eval('#news-list .ncard.k-ink:not(.locked)', (e) => e.scrollIntoView({ block: 'center' }));
      await shot(a, 'inknews-folded');
      const one = await a.$$('#news-list .ncard.k-ink:not(.locked)');
      for (const el of one) {
        const t = await el.$eval('.nc-l2', (e) => e.textContent);
        if (/ص ٤/.test(t)) {
          await el.evaluate((e) => e.scrollIntoView({ block: 'center' }));
          break;
        }
      }
      await shot(a, 'inknews-one');
      return cards.map((x) => `${x.who}${x.locked ? '🔒' : ''}: ${x.sub.trim()}`).join(' | ');
    });

    await step('«من غير حرق»: Sara\'s p. 30 is a locked card of its own (V.lockedCard, «ص ٣٠»), no picture', async () => {
      const cards = await inkCards(a);
      const locked = cards.filter((x) => x.locked);
      assert(locked.length === 1 && locked[0].who === 'سارة' && !locked[0].img && /ص ٣٠/.test(locked[0].lock) && locked[0].sub.includes('خط إيد'), 'locked: ' + JSON.stringify(locked));
      await a.$eval('#news-list .ncard.k-ink.locked', (e) => e.scrollIntoView({ block: 'center' }));
      await shot(a, 'inknews-locked');
      return locked[0].lock;
    });

    await step('The kind chip «خط إيدي» counts the ink cards (5) and the counts add up to «الكل»; picking it leaves only ink; a person narrows it', async () => {
      await a.waitForSelector('.feed-k [data-k="ink"]');
      const chips = await a.$$eval('.feed-k .chip.kf', (cs) => cs.map((e) => ({ k: e.dataset.kf, t: e.textContent.replace(/\s+/g, ' ').trim(), n: e.querySelector('small') ? e.querySelector('small').textContent : '' })));
      const num = (s) => +String(s).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
      const ink = chips.find((x) => x.k === 'ink');
      assert(ink && ink.t.startsWith('خط إيد') && num(ink.n) === 5, 'chip: ' + JSON.stringify(chips));
      const all = chips.find((x) => x.k === '');
      const sum = chips.filter((x) => x.k !== '').reduce((s, x) => s + num(x.n), 0);
      assert(num(all.n) === sum, 'counts don\'t add up: ' + JSON.stringify(chips));
      await a.evaluate(() => window.scrollTo(0, 0));
      await shot(a, 'inknews-chip');
      await a.click('.feed-k [data-k="ink"]');
      await until(a, 'only ink', () => {
        const xs = [...document.querySelectorAll('#news-list > *')];
        return xs.length === 5 && xs.every((e) => e.matches('.ncard.k-ink'));
      });
      await shot(a, 'inknews-chip-on');
      // the search finds ink by its typed words (any page of the card)
      await a.fill('#news-q', 'حلوة');
      await until(a, 'found by its words', () => {
        const xs = [...document.querySelectorAll('#news-list .ncard')];
        return xs.length === 1 && xs[0].matches('.k-ink') && xs[0].querySelector('.nc-who b').textContent === 'سارة';
      });
      await a.fill('#news-q', '');
      await pickWho(a, ub);
      await until(a, 'only Sara', () => document.querySelectorAll('#news-list .ncard.k-ink').length === 2 && [...document.querySelectorAll('#news-list .nc-who b')].every((e) => e.textContent === 'سارة'));
      assert(/سارة/.test(await a.textContent('.feed [data-act="news-who"]')), 'the pill names the person');
      await pickWho(a, '');
      await a.click('.feed-k [data-k=""]');
      return chips.map((x) => `${x.t}`).join(' · ');
    });

    await step('The kind chips are one row that slides sideways (circle-45 put back): a finger drag reaches the last chip, whole, and a tap on it picks it', async () => {
      await a.waitForSelector('.feed-k .chip.kf');
      await a.evaluate(() => window.scrollTo(0, 0));
      // this circle's few kinds fit a phone's width: the row is narrowed to 200px so it has to slide (the owner's
      // circle has all eight kinds, past a phone's width)
      await a.$eval('.feed-k', (row) => { row.style.maxWidth = '200px'; });
      const cdp = await a.context().newCDPSession(a);
      try {
      const geo = () => a.$eval('.feed-k', (row) => {
        const r = row.getBoundingClientRect();
        const cs = [...row.querySelectorAll('.chip.kf')];
        const last = cs[cs.length - 1].getBoundingClientRect();
        return { tops: [...new Set(cs.map((c) => Math.round(c.getBoundingClientRect().top)))], sw: row.scrollWidth, cw: row.clientWidth, sl: row.scrollLeft, rl: r.left, rr: r.right, rt: r.top, rb: r.bottom, ll: last.left, lr: last.right, lt: last.top, lb: last.bottom, k: cs[cs.length - 1].dataset.kf };
      });
      const g0 = await geo();
      assert(g0.tops.length === 1, 'the kinds are not one row: ' + JSON.stringify(g0.tops));
      assert(g0.sw > g0.cw + 20, 'the row does not overflow (nothing to slide): ' + JSON.stringify(g0));
      // the finger drags the row towards the reading way's start (rightwards in Arabic) until it stops
      const y = Math.round((g0.rt + g0.rb) / 2);
      for (let i = 0; i < 4; i++) {
        const x0 = Math.round(g0.rl + 40), x1 = Math.round(g0.rr - 40);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y }] });
        for (let s = 1; s <= 10; s++) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: Math.round(x0 + ((x1 - x0) * s) / 10), y }] });
          await T(16);
        }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await T(500);
      }
      const g1 = await geo();
      assert(Math.abs(g1.sl - g0.sl) > 20, 'a finger drag did not slide the row: ' + JSON.stringify([g0.sl, g1.sl]));
      assert(g1.ll >= g1.rl - 1 && g1.lr <= g1.rr + 1, 'the last chip is not whole in the row: ' + JSON.stringify(g1));
      assert(Math.abs(Math.abs(g1.sl) - (g1.sw - g1.cw)) <= 2, 'the row did not reach its end: ' + JSON.stringify(g1));
      // the row's edge fade is gone at the end (the chip is not under it): the mask's end stop is 0
      const fade = await a.$eval('.feed-k', (row) => getComputedStyle(row).getPropertyValue('--fade-e').trim());
      await shot(a, 'inknews-kinds-end');
      // a tap (finger) on the last chip picks it
      const x = Math.round((g1.ll + g1.lr) / 2), ty = Math.round((g1.lt + g1.lb) / 2);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: ty }] });
      await T(40);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await until(a, 'the last chip picked', (k) => !!document.querySelector(`.feed-k .chip.kf.on[data-kf="${k}"]`), g1.k);
      return `slid ${Math.round(Math.abs(g1.sl - g0.sl))}px of ${g1.sw - g1.cw}; last «${g1.k}» picked; end fade ${fade || '?'}`;
      } finally {
        await cdp.detach().catch(() => {});
        // back as the next steps expect it: «الكل»
        if (await a.$('.feed-k [data-k=""]:not(.on)')) await a.click('.feed-k [data-k=""]');
      }
    });

    await step('A tap on the picture opens the reader at that page (the newest, p. 8)', async () => {
      await a.$eval('#news-list .ncard.k-ink:not(.locked) .inkc-pic', (e) => e.scrollIntoView({ block: 'center' }));
      const p = await a.$eval('#news-list .ncard.k-ink:not(.locked) .inkc-pic', (e) => e.dataset.p);
      assert(p === '8', 'opens p. ' + p);
      await a.click('#news-list .ncard.k-ink:not(.locked) .inkc-pic');
      await until(a, 'reader at p. 8', () => window.A.R.isOpen() && window.A.R.current() && window.A.R.current().page === 8, null, 20000);
      await a.waitForSelector('.pg[data-p="8"] canvas', { timeout: 20000 });
      await a.evaluate(() => window.A.R.close(true));
      await closeAll(a);
    });

    await step('A page taken back (circle copy deleted) leaves the card: «ص ٥، ٨»', async () => {
      await b.evaluate(({ bookId, me }) => window.A.D.del(`ink/${me}~${bookId}~6`), { bookId, me: ub });
      await until(a, 'p. 6 gone', (k) => !window.A.S.ink.has(k), `${ub}~${bookId}~6`);
      await go(a);
      await until(a, 'folded again', () => [...document.querySelectorAll('#news-list .ncard.k-ink:not(.locked) .nc-who small')].some((e) => /ص ٥، ٨ /.test(e.textContent + ' ')));
    });

    await step('With «من غير حرق» off, p. 30 joins Sara\'s card of the day: «ص ٥، ٨، ٣٠»; on again, it locks', async () => {
      await a.evaluate(() => (window.A.U.store.set('noSpoil', false), window.A.V.render()));
      await until(a, 'unlocked', () => !document.querySelector('#news-list .ncard.k-ink.locked') && [...document.querySelectorAll('#news-list .ncard.k-ink .nc-who small')].some((e) => e.textContent.includes('ص ٥، ٨، ٣٠')));
      await a.evaluate(() => (window.A.U.store.set('noSpoil', true), window.A.V.render()));
      await until(a, 'locked again', () => document.querySelectorAll('#news-list .ncard.k-ink.locked').length === 1);
    });

    await step('English: «Handwriting», «p. 5, 8», the chip', async () => {
      await a.evaluate(() => {
        window.A.L.set('en');
        document.getElementById('app').innerHTML = '';
        window.A.V.go('circle', { seg: 'news' });
      });
      await a.waitForSelector('#news-list .ncard.k-ink');
      const cards = await inkCards(a);
      const sara = cards.find((x) => x.who === 'سارة' && !x.locked);
      assert(sara && sara.sub.startsWith('Handwriting') && sara.sub.includes('p. 5, 8'), 'English card: ' + JSON.stringify(sara));
      const lock = cards.find((x) => x.locked);
      assert(lock && /Waiting for you at p\. 30/.test(lock.lock) && lock.sub.startsWith('Handwriting'), 'English lock: ' + JSON.stringify(lock));
      const chip = await a.$eval('.feed-k [data-k="ink"]', (e) => e.textContent.replace(/\s+/g, ' ').trim());
      assert(/^Handwriting ?5$/.test(chip), 'chip: ' + chip);
      await a.$eval('#news-list .ncard.k-ink:not(.locked)', (e) => e.scrollIntoView({ block: 'center' }));
      await shot(a, 'inknews-en');
      return chip;
    });

    await step('Dark (Arabic): the card and the chip in the violet of --k-ink', async () => {
      await a.evaluate(() => {
        window.A.L.set('eg');
        window.A.U.store.set('theme', 'dark');
        window.A.V.applyTheme();
        document.getElementById('app').innerHTML = '';
        window.A.V.go('circle', { seg: 'news' });
      });
      await a.waitForSelector('#news-list .ncard.k-ink');
      const k = await a.$eval('#news-list .ncard.k-ink', (e) => getComputedStyle(e).borderInlineStartColor);
      assert(k === 'rgb(169, 158, 230)', 'dark stripe: ' + k);
      await a.$eval('#news-list .ncard.k-ink:not(.locked)', (e) => e.scrollIntoView({ block: 'center' }));
      await shot(a, 'inknews-dark');
      await a.evaluate(() => {
        window.A.U.store.set('theme', 'light');
        window.A.V.applyTheme();
      });
      const k2 = await a.$eval('#news-list .ncard.k-ink', (e) => getComputedStyle(e).borderInlineStartColor);
      assert(k2 === 'rgb(112, 98, 184)', 'light stripe: ' + k2);
      return k;
    });

    await step('No console errors', async () => {
      const errs = [...(a.__errors || []), ...(b.__errors || []), ...(c.__errors || [])].filter((e) => !/favicon|fonts|404/.test(e));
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
