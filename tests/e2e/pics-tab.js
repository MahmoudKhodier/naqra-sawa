#!/usr/bin/env node
/*
 * R3 (round 50): the «الصور» tab (site/js/pics.js), spec .ui-climb/notes48/spec-v2.md «R3» + owner change 6.
 * The book page's 5th tab: the place menu («كل الأوراد ⌄», «الكتاب كله», a portion, then a chapter once the book has
 * headings; book-r3-o3: the shared filter bar, it was a row of chips), sections (📌, «الكتاب كله», chapter › portion in book order, 6 then «اعرض الكل»), the caption search,
 * «＋ ضيف صورة» (no message, the place from «الصورة دي عن إيه؟»), the viewer's ⋯ (move, pin / unpin, delete,
 * «روح للمجلس» only for a picture with a message) with the server's guard behind each (the whole doc written again:
 * the upsert's update branch), locks for another member (tiles, search, reader, news, inbox), the reader's 📷 mark,
 * its list, the panel's «الصور» tab, the eye's «صور» and ⋯ «ضيف صورة للصفحة دي», the news card and its «صور» chip,
 * the inbox line, the PDF report's pinned pictures (drawn to pictures), the notebook's row, and a private book's
 * «صوري» (the same tab in a sheet).
 *
 *   node tests/e2e/pics-tab.js       (pictures in tests/e2e/shots/pics-tab, or SHOTS_DIR)
 */
'use strict';
/* «المجلس»'s 📷: inside the box at its end (owner, 2026-12-06, as in WhatsApp) */
const camTile = async (p, key) => {
  const sel = `[data-send][data-key="${key}"]`;
  await p.click(`${sel} [data-act="pic-tray"]`);
};
const fs = require('fs');
const os = require('os');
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
let OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'pics-tab');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'naqra-ptab-'));
const T = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const DBG = []; // pages to picture on a failure (PT_DEBUG=1)
async function step(name, fn) {
  const t0 = Date.now();
  try {
    const d = await fn();
    results.push('PASS');
    console.log(`PASS  ${name}  (${Date.now() - t0} ms)${d ? '  — ' + d : ''}`);
  } catch (e) {
    results.push("FAIL");
    if (process.env.PT_DEBUG) for (const [i, pg] of DBG.entries()) await pg.screenshot({ path: path.join(OUT, `fail-${results.length}-${i}.png`) }).catch(() => {});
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
const closeAll = async (p) => {
  await p.evaluate(() => {
    document.querySelectorAll('.pxv').forEach(() => window.A.V.sheets.filter((s) => s.el && s.el.classList.contains('pxv')).forEach((s) => s.close()));
    window.A.V.sheets.slice().forEach((s) => s.close());
  });
  await T(350);
};
async function pic(p, name) {
  fs.mkdirSync(OUT, { recursive: true });
  await T(250);
  // passing toasts (a badge, a quest, «اتحفظ») would cover what the picture is for
  await p.evaluate(() => { const s = document.createElement('style'); s.id = 'pt-shot'; s.textContent = '[class*="toast"] { visibility: hidden !important; }'; document.head.appendChild(s); });
  await p.screenshot({ path: path.join(OUT, name + '.png') });
  await p.evaluate(() => document.getElementById('pt-shot').remove());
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
const objects = async (env, like) => (await sql(env, "select name from storage.objects where bucket_id = 'pics' and name like $1 order by name", [like])).map((r) => r.name);
const doc = async (env, id) => ((await sql(env, "select data, deleted from public.docs where col = 'pics' and id = $1", [id]))[0] || null);
// the same place: the same keys (no old ones left behind) and values, in any order
const samePl = (a, b) => !!a && Object.keys(a).sort().join() === Object.keys(b).sort().join() && Object.keys(b).every((k) => JSON.stringify(a[k]) === JSON.stringify(b[k]));
async function waitFor(what, fn, timeout = 15000) {
  const t0 = Date.now();
  for (;;) {
    if (await fn()) return;
    if (Date.now() - t0 > timeout) throw new Error('timed out waiting for ' + what);
    await T(200);
  }
}
const num = (p, n) => p.evaluate((n) => window.A.L.num(n), n);

// small PNGs, each its own colour and number
const makeFiles = (p, n) =>
  p.evaluate(async (n) => {
    const out = [];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('canvas');
      c.width = 640;
      c.height = 480;
      const x = c.getContext('2d');
      x.fillStyle = `hsl(${(i * 37) % 360} 62% 52%)`;
      x.fillRect(0, 0, 640, 480);
      x.fillStyle = 'rgba(255,255,255,.9)';
      x.font = 'bold 180px sans-serif';
      x.textAlign = 'center';
      x.fillText(String(i + 1), 320, 300);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let j = 0; j < buf.length; j += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(j, j + 0x8000));
      out.push(btoa(s));
    }
    return out;
  }, n);

/* «＋ ضيف صورة» through its sheet: Pics.addSheet(b, pl) (the tab's button and the reader's ⋯ open the same one),
   files from the gallery, a caption on some, then «ضيف». Resolves the new pictures' ids. */
async function addPics(p, bid, pl, files, caps = [], opts = {}) {
  const before = await p.evaluate((b) => window.A.Pics.of(b).map((x) => x.id), bid);
  if (!opts.open) await p.evaluate(([b, pl]) => window.A.Pics.addSheet(b, pl || undefined), [bid, pl]);
  await p.waitForSelector('.lib-sheet input[data-pic-in]:not([capture])', { state: 'attached' });
  await p.setInputFiles('.lib-sheet input[data-pic-in]:not([capture])', files);
  await until(p, `${files.length} ready`, (n) => { const t = document.querySelector('.lib-sheet .pic-tray'); return t && t.querySelectorAll('.pt-it').length === n && !t.querySelector('.pt-it.prep'); }, files.length, 40000);
  for (let i = 0; i < caps.length; i++) {
    if (!caps[i]) continue;
    await p.click(`.lib-sheet span.pt-it:nth-of-type(${i + 1}) [data-act="pic-cap"]`);
    await p.waitForSelector('#pcf-t');
    await p.fill('#pcf-t', caps[i]);
    await p.click('.pic-capf .btn');
    await T(350);
  }
  if (opts.before) await opts.before();
  await p.click('.lib-sheet [data-act="pic-lib-send"]');
  await until(p, 'added', ([b, n]) => window.A.Pics.of(b).length >= n && !document.querySelector('.lib-sheet'), [bid, before.length + files.length], 40000);
  return p.evaluate(([b, old]) => window.A.Pics.of(b).filter((x) => !old.includes(x.id)).sort((x, y) => String(x.at).localeCompare(String(y.at))).map((x) => x.id), [bid, before]);
}
const openTab = async (p, bid) => {
  await closeAll(p);
  await p.evaluate((b) => window.A.V.go('book-' + b, { tab: 'pics' }), bid);
  await p.waitForSelector('#screen .ptab');
  await T(300);
};
const tabState = (p) =>
  p.evaluate(() => {
    const q = (s) => [...document.querySelectorAll('#screen ' + s)];
    return {
      secs: q('.ps-sec').map((s) => ({ k: s.dataset.k, t: s.querySelector('.ps-h span').textContent.trim(), n: s.querySelectorAll('.pg-it').length, more: !!s.querySelector('.ps-more') })),
      tiles: q('.ptab .pg-it').length,
      locks: q('.ptab .pg-it.lock').length,
    };
  });
// book-r3-o3: the place filter is one pill in the shared filter bar, «كل الفصول ⌄» / «كل الأوراد ⌄», opening a menu
// (data-v = the place's key, '' = all; each item «name count»). scope: '#screen' or '#rd-panel'
const placeMenu = async (p, scope = '#screen') => {
  if (!(await p.$(`${scope} .ptab-pl`))) return [];
  await p.click(`${scope} .ptab-pl`);
  await p.waitForSelector('.menu-sheet .mi');
  const items = await p.$$eval('.menu-sheet .mi', (x) => x.map((e) => ({ v: e.dataset.v, t: e.querySelector('span').textContent.replace(/\s+/g, ' ').trim(), on: e.classList.contains('on') })));
  await p.click('.menu-sheet .mi.on');
  await p.waitForSelector('.menu-sheet', { state: 'detached' }).catch(() => {});
  await T(200);
  return items;
};
const pickPlace = async (p, v, scope = '#screen') => {
  await p.click(`${scope} .ptab-pl`);
  await p.click(`.menu-sheet .mi[data-v="${v}"]`);
  await p.waitForSelector('.menu-sheet', { state: 'detached' }).catch(() => {});
  await T(200);
};
const viewerMenu = async (p) => {
  await p.waitForSelector('.pxv.in .pxv-more:not([hidden])');
  await p.click('.pxv-more');
  await p.waitForSelector('.menu-sheet .mi');
  return p.$$eval('.menu-sheet .mi', (x) => x.map((e) => e.className.replace(/\bmi\b/, '').trim().split(/\s+/)[0]));
};

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bid, cid, ws, uidA, uidB, files, ids = {};
  try {
    await step('Owner and a member; a 40-page book in portions of 4 pages', async () => {
      const A = await H.newUser(browser, env, 'ta@test.local', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      a = A.page;
      DBG.push(a);
      await a.fill('#cn-name', 'حلقة الصور');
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
      ws = await a.evaluate((id) => window.A.S.books.get(id).wirds.map((w) => ({ id: w.id, n: w.n, from: w.from, to: w.to })), bid);
      const code = (await sql(env, 'select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'tb@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      b = B.page;
      DBG.push(b);
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(a, 'two members', () => window.A.S.members.size === 2);
      await until(b, 'the book', (id) => window.A.S.books.has(id), bid);
      for (const p of [a, b]) await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      uidA = await a.evaluate(() => window.A.S.me);
      uidB = await b.evaluate(() => window.A.S.me);
      // both have read up to p. 16 (someone else's pictures placed past it are locked: A's p. 30 for B)
      for (const p of [a, b]) {
        await p.evaluate((x) => window.A.D.saveProg(x, () => ({ last: 16, seen: [[1, 16]], done: {} })), bid);
        await until(p, 'reach 16', (x) => window.A.D.reach(x) === 16, bid);
      }
      files = (await makeFiles(a, 14)).map((x, i) => {
        const f = path.join(TMP, `p${i + 1}.png`);
        fs.writeFileSync(f, Buffer.from(x, 'base64'));
        return f;
      });
      await closeAll(a);
      await closeAll(b);
      return `${ws.length} portions`;
    });

    await step('The tab: «الصور» last (climb 53 R1: «التقدّم» is a sheet now); empty, it says what it is for and offers «ضيف صورة»', async () => {
      await openTab(a, bid);
      const tabs = await a.$$eval('.bookpage nav.tabs [role="tab"]', (x) => x.map((e) => e.dataset.tab));
      assert(tabs.join() === 'plan,notes,pics', 'tabs: ' + tabs.join());
      // «النقاش» left the tabs for «💬 المجلس» (round 50), a named pill beside «كتبنا» since c53-T3; the page doesn't slide
      const row = await a.$eval('.bookpage .bp-bar', (r) => {
        const btn = r.querySelector(':scope > .bp-mj[data-act="majlis"]'), rr = r.getBoundingClientRect();
        const out = btn ? btn.getBoundingClientRect() : null;
        return { btn: !!btn, inside: !!out && out.left >= rr.left - 1 && out.right <= rr.right + 1, page: document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      assert(row.btn && row.inside && row.page, 'the «المجلس» button beside «كتبنا»: ' + JSON.stringify(row));
      const t = await a.textContent('#screen .ptab');
      assert(/لسه مفيش صور/.test(t) && (await a.$('#screen .ptab [data-act="pic-add"]')), 'empty tab: ' + t);
      return 'four tabs + «المجلس»';
    });

    await step('«＋ ضيف صورة» from the tab: the sheet (camera + gallery, captions, 📍 «الصورة دي عن إيه؟»); no message is made', async () => {
      const m0 = await a.evaluate(() => window.A.S.msgs.length);
      await a.click('#screen .ptab [data-act="pic-add"]');
      await a.waitForSelector('.lib-sheet');
      assert(await a.$('.lib-sheet input[data-pic-in][capture="environment"]'), 'no camera');
      const ask = await a.getAttribute('.lib-sheet [data-act="pic-place"]', 'aria-label');
      assert(/الصورة دي عن إيه/.test(ask), 'pill: ' + ask);
      ids.book = await addPics(a, bid, null, [files[0], files[1]], ['خريطة الشخصيات'], {
        open: true,
        before: async () => {
          // the place sheet asks «الصورة دي عن إيه؟»; the whole book stays
          await a.click('.lib-sheet [data-act="pic-place"]');
          await a.waitForSelector('.plk');
          const title = await a.textContent('.plk-sheet .sh-head');
          assert(/الصورة دي عن إيه/.test(title), 'place sheet: ' + title);
          await pic(a, 'p-place-phone-light');
          await a.click('[data-plk-ok]');
          await T(300);
          await pic(a, 'p-add-phone-light');
        },
      });
      const docs = await Promise.all(ids.book.map((id) => doc(env, id)));
      assert(docs.every((d) => d && !d.deleted && !d.data.msg && d.data.pl.k === 'book' && d.data.by === uidA), 'docs: ' + JSON.stringify(docs.map((d) => d && d.data)));
      assert(docs.some((d) => d.data.cap === 'خريطة الشخصيات'), 'caption');
      assert((await objects(env, `${cid}/${bid}/${uidA}/%`)).length === 4, 'files');
      assert((await a.evaluate(() => window.A.S.msgs.length)) === m0, 'a message was made');
      return `${ids.book.length} pictures, no message`;
    });

    await step('More pictures: 7 on portion 2, one on p. 30, one over portions 3–5; then the chips, sections (6 then «اعرض الكل»)', async () => {
      const w2 = ws[1], w3 = ws[2], w5 = ws[4];
      ids.w2 = await addPics(a, bid, { k: 'w', wid: w2.id, from: w2.from, to: w2.to }, files.slice(2, 9), ['شجرة العيلة']);
      ids.p30 = await addPics(a, bid, { k: 'p', from: 30, to: 30 }, [files[9]], ['رسم المعركة']);
      ids.r = await addPics(a, bid, { k: 'r', from: w3.from, to: w5.to, of: { w: [w3.id, w5.id] } }, [files[10]], ['ملخص الأوراد']);
      await openTab(a, bid);
      const s = await tabState(a);
      const n = await num(a, 11);
      assert(/كل الأوراد/.test(await a.textContent('#screen .ptab-pl')), 'the place pill: ' + (await a.textContent('#screen .ptab-pl')));
      const pl = await placeMenu(a);
      const chips = pl.map((x) => x.t);
      assert(chips[0] === `كل الأوراد ${n}` && pl[0].on, 'places: ' + chips.join(' | '));
      assert(chips.length === 5 && chips.includes(`الكتاب كله ${await num(a, 2)}`) && chips.includes(`الورد ${await num(a, 2)} ${await num(a, 7)}`) && chips.includes(`الورد ${await num(a, 8)} ${await num(a, 1)}`), 'places: ' + chips.join(' | '));
      assert(s.secs.map((x) => x.t).join(' / ') === ['الكتاب كله', `الورد ${await num(a, 2)}`, `الورد ${await num(a, 3)}`, `الورد ${await num(a, 8)}`].join(' / '), 'sections: ' + JSON.stringify(s.secs));
      const sw2 = s.secs[1];
      assert(sw2.n === 6 && sw2.more, 'portion 2 shows 6 then «اعرض الكل»: ' + JSON.stringify(sw2));
      await pic(a, 'p-tab-phone-light');
      // book-r3-o1 (owner, round 3): a group is one row that slides sideways, «اعرض الكل» its last tile
      const row = await a.$eval(`#screen .ps-sec[data-k="${sw2.k}"] .pg-grid`, (g) => {
        const tops = [...g.children].map((c) => Math.round(c.getBoundingClientRect().top));
        return { one: new Set(tops).size === 1, slides: g.scrollWidth > g.clientWidth + 20, last: g.lastElementChild.matches('.ps-more'), n: g.children.length };
      });
      assert(row.one && row.slides && row.last && row.n === 7, 'one sliding row ending in «اعرض الكل»: ' + JSON.stringify(row));
      await a.$eval(`#screen .ps-sec[data-k="${sw2.k}"]`, (s) => { s.scrollIntoView({ block: 'center' }); const g = s.querySelector('.pg-grid'); g.scrollLeft = -g.scrollWidth; });
      await T(300);
      await pic(a, 'p-tab-row-end-phone-light');
      await a.click(`#screen .ps-sec[data-k="${sw2.k}"] .ps-more`);
      await until(a, 'all 7', (k) => document.querySelectorAll(`#screen .ps-sec[data-k="${k}"] .pg-it`).length === 7, sw2.k);
      return chips.join(' | ');
    });

    await step('A place narrows the sections; the search finds by caption («شجرة»), and says when nothing matches', async () => {
      const w = (await placeMenu(a)).find((x) => /^w:/.test(x.v));
      await pickPlace(a, w.v);
      let s = await tabState(a);
      assert(s.secs.length === 1 && /الورد/.test(s.secs[0].t), 'one place: ' + JSON.stringify(s));
      const pill = await a.$eval('#screen .ptab-pl', (e) => ({ t: e.textContent.trim(), set: e.classList.contains('set') }));
      assert(pill.set && /الورد/.test(pill.t), 'the pill names the place: ' + JSON.stringify(pill));
      await pickPlace(a, '');
      await a.fill('#screen .ptab-q', 'شجرة');
      await until(a, 'one found', () => document.querySelectorAll('#screen .ptab .pg-it').length === 1);
      const cap = await a.textContent('#screen .ptab .pg-cap');
      assert(/شجرة العيلة/.test(cap), 'found: ' + cap);
      await a.fill('#screen .ptab-q', 'مفيش حاجة كده');
      await until(a, 'none', () => /مفيش صورة كلامها فيه/.test(document.querySelector('#screen .ptab-list').textContent));
      await a.fill('#screen .ptab-q', '');
      await until(a, 'back', () => document.querySelectorAll('#screen .ptab .pg-it').length === 11);
      return 'chip, search, none';
    });

    await step('Headings: the chips become chapters («الفصل الأول», «الفصل الثاني»), sections chapter › portion in book order', async () => {
      await a.evaluate((x) => {
        const at = new Date().toISOString();
        window.A.D.set('heads/hdA1', { b: x, page: 1, y: 0.1, l: 1, t: 'الفصل الأول: البداية', by: window.A.S.me, at });
        return window.A.D.set('heads/hdA2', { b: x, page: 21, y: 0.1, l: 1, t: 'الفصل الثاني: الرحلة', by: window.A.S.me, at });
      }, bid);
      await until(a, 'chapters', (x) => window.A.V.chaptersOf(window.A.S.books.get(x)).length === 2, bid);
      await openTab(a, bid);
      const s = await tabState(a);
      const chips = (await placeMenu(a)).map((x) => x.t);
      assert(chips.length === 4 && /^كل الفصول/.test(chips[0]) && /الفصل الأول/.test(chips[2]) && /الفصل الثاني/.test(chips[3]), 'places: ' + chips.join(' | '));
      const t = s.secs.map((x) => x.t);
      assert(t[0] === 'الكتاب كله' && /الفصل الأول ?الورد/.test(t[1]) && /الفصل الأول ?الورد/.test(t[2]) && /الفصل الثاني ?الورد/.test(t[3]), 'sections: ' + t.join(' / '));
      // c53-G6: between chapter and portion a chevron that points forward in Arabic (flipped), not a «›»
      const sep = await a.evaluate(() => { const i = document.querySelector('.ps-h .ps-c .ps-sep'); return i ? getComputedStyle(i).transform : 'none'; });
      assert(/matrix\(-1/.test(sep), 'separator not flipped in RTL: ' + sep);
      await pic(a, 'p-tab-chapters-phone-light');
      return t.join(' / ');
    });

    await step('The viewer\'s ⋯ (owner): «غيّر مكانها», «ثبّتها», «امسحها» (no «روح للمجلس»: no message); pin → 📌 on top, written whole (the upsert\'s update branch); unpin', async () => {
      const id = ids.w2[3];
      await a.click(`#screen .pg-it[data-pg="${id}"]`);
      await a.waitForSelector('.pxv.in');
      const items = await viewerMenu(a);
      assert(items.join() === 'pxm-save,pxm-move,pxm-pin,pxm-read,pxm-del', 'menu: ' + items.join());
      await pic(a, 'p-viewer-menu-phone-light');
      await a.click('.menu-sheet .mi.pxm-pin');
      await waitFor('pinned on the server', async () => { const d = await doc(env, id); return d && d.data.pin; });
      const d = await doc(env, id);
      assert(d.data.pl.k === 'w' && d.data.by === uidA && !d.data.id, 'the doc: ' + JSON.stringify(d.data));
      // the pinned count in admissions didn't move (a change, not a new picture)
      const adm = (await sql(env, 'select count(*)::int as n from public.pic_admits where uid = $1', [uidA]))[0];
      await until(a, 'meta says pinned', () => /متثبتة/.test(document.querySelector('.pxv-meta').textContent));
      await a.keyboard.press('Escape');
      await until(a, 'closed', () => !document.querySelector('.pxv'));
      const s = await tabState(a);
      assert(s.secs[0].k === 'pin' && s.secs[0].n === 1, 'pinned section: ' + JSON.stringify(s.secs));
      assert(await a.$(`#screen .ps-sec[data-k="pin"] .pg-it[data-pg="${id}"] .pg-pin`), 'the 📌 on its tile');
      ids.pinned = id;
      // unpin, then pin again (kept for the report)
      await a.click(`#screen .pg-it[data-pg="${id}"]`);
      await viewerMenu(a);
      const label = await a.textContent('.menu-sheet .mi.pxm-pin');
      assert(/شيل التثبيت/.test(label), 'unpin label: ' + label);
      await a.click('.menu-sheet .mi.pxm-pin');
      await waitFor('unpinned', async () => { const x = await doc(env, id); return x && !x.data.pin; });
      await viewerMenu(a);
      await a.click('.menu-sheet .mi.pxm-pin');
      await waitFor('pinned again', async () => { const x = await doc(env, id); return x && x.data.pin; });
      await a.keyboard.press('Escape');
      return `admissions for A: ${adm.n}`;
    });

    await step('Pin writes only pin (a merge on the live row): a copy opened before someone moved the picture never puts its old place back', async () => {
      const id = ids.pinned;
      const stale = await a.evaluate((x) => JSON.parse(JSON.stringify(window.A.Pics.get(x))), id);
      const pl0 = (await doc(env, id)).data.pl;
      // moved meanwhile (another phone): the server's row has the whole book now
      await sql(env, "update public.docs set data = jsonb_set(data, '{pl}', $2::jsonb) where col = 'pics' and id = $1", [id, JSON.stringify({ k: 'book' })]);
      await a.evaluate((p) => window.A.Pics.pin(p), stale);
      await waitFor('unpinned', async () => { const x = await doc(env, id); return x && !x.data.pin; });
      let d = await doc(env, id);
      assert(d.data.pl.k === 'book' && !d.data.pl.wid, 'the old place came back: ' + JSON.stringify(d.data.pl));
      // put back and pinned again (the report below draws it)
      await sql(env, "update public.docs set data = jsonb_set(data, '{pl}', $2::jsonb) where col = 'pics' and id = $1", [id, JSON.stringify(pl0)]);
      await a.evaluate((x) => window.A.Pics.pin(Object.assign({}, window.A.Pics.get(x), { pin: null })), id);
      await waitFor('pinned again', async () => { const x = await doc(env, id); return x && x.data.pin; });
      d = await doc(env, id);
      assert(JSON.stringify(d.data.pl) === JSON.stringify(pl0), 'the place: ' + JSON.stringify(d.data.pl));
      await until(a, 'pinned here too', (x) => !!window.A.Pics.get(x).pin && window.A.Pics.get(x).pl.k === 'w', id);
      return 'pl kept';
    });

    await step('«غيّر مكانها»: a whole-book picture moved to p. 12 — the whole new place is written (no old keys left), it moves section', async () => {
      const id = ids.book[1];
      await openTab(a, bid);
      await a.click(`#screen .pg-it[data-pg="${id}"]`);
      await viewerMenu(a);
      await a.click('.menu-sheet .mi.pxm-move');
      await a.waitForSelector('.plk');
      await a.click('.plk [data-plk="p"]');
      await a.fill('#plk-p', '12');
      await T(200);
      await a.click('[data-plk-ok]');
      await waitFor('moved', async () => { const d = await doc(env, id); return d && d.data.pl.k === 'p'; });
      const d = await doc(env, id);
      assert(samePl(d.data.pl, { k: "p", from: 12, to: 12 }), 'place: ' + JSON.stringify(d.data.pl));
      await until(a, 'meta', () => /ص ١٢/.test(document.querySelector('.pxv-meta').textContent));
      // and back from a range to the whole book: no from/to left behind
      const rid = ids.r[0];
      await a.keyboard.press('Escape');
      await a.evaluate((x) => window.A.Pics.move(window.A.Pics.get(x)), rid);
      await a.waitForSelector('.plk');
      await a.click('.plk [data-plk="book"]');
      await a.click('[data-plk-ok]');
      await waitFor('to the book', async () => { const x = await doc(env, rid); return x && x.data.pl.k === 'book'; });
      assert(samePl((await doc(env, rid)).data.pl, { k: "book" }), 'left keys: ' + JSON.stringify((await doc(env, rid)).data.pl));
      // put it back over portions 3–5
      const w3 = ws[2], w5 = ws[4];
      await a.evaluate(([x, pl]) => window.A.D.set('pics/' + x, Object.assign({}, window.A.Pics.get(x), { pl, id: undefined })), [rid, { k: 'r', from: w3.from, to: w5.to, of: { w: [w3.id, w5.id] } }]);
      await waitFor('back to the range', async () => (await doc(env, rid)).data.pl.k === 'r');
      return 'book → p. 12; range → book → range';
    });

    await step('Another member (B, at p. 16): a 🔒 tile for p. 30 (no caption, not found by search); no ⋯ on A\'s pictures; the server refuses B\'s pin; B adds and moves B\'s own', async () => {
      await openTab(b, bid);
      await until(b, 'B sees them', () => document.querySelectorAll('#screen .ptab .pg-it').length >= 11, null, 20000);
      const s = await tabState(b);
      assert(s.locks === 1, 'locks: ' + s.locks);
      const lt = await b.textContent('#screen .ptab .pg-it.lock');
      assert(/ص ٣٠/.test(lt) && !/المعركة/.test(await b.textContent('#screen .ptab')), 'lock: ' + lt);
      assert(!(await b.$(`#screen .ptab img[data-pic*="${ids.p30[0]}"]`)), 'a locked picture drawn');
      await b.fill('#screen .ptab-q', 'المعركة');
      await until(b, 'not found', () => /مفيش صورة كلامها فيه/.test(document.querySelector('#screen .ptab-list').textContent));
      await b.fill('#screen .ptab-q', '');
      await pic(b, 'p-locked-phone-light');
      await b.click(`#screen .pg-it[data-pg="${ids.book[0]}"]`);
      await b.waitForSelector('.pxv.in');
      const bOnA = await viewerMenu(b);
      assert(bOnA.join() === 'pxm-save', 'B\'s ⋯ on A\'s picture: ' + bOnA.join());
      await closeAll(b);
      const refused = await b.evaluate((x) => window.A.D.set('pics/' + x, Object.assign({}, window.A.Pics.get(x), { pin: new Date().toISOString(), id: undefined })).then(() => 'saved', (e) => 'refused: ' + (e && (e.code || e.message))), ids.book[0]);
      assert(/^refused/.test(refused), 'B pinned A\'s picture: ' + refused);
      assert(!(await doc(env, ids.book[0])).data.pin, 'pinned on the server');
      // B's own: added from the tab, then moved by B
      ids.b = await addPics(b, bid, null, [files[11]], ['سؤال عن الخريطة']);
      await openTab(b, bid);
      await b.click(`#screen .pg-it[data-pg="${ids.b[0]}"]`);
      const items = await viewerMenu(b);
      assert(items.join() === 'pxm-save,pxm-move,pxm-del', 'B\'s menu on B\'s picture: ' + items.join());
      await b.click('.menu-sheet .mi.pxm-move');
      await b.waitForSelector('.plk');
      await b.click('.plk [data-plk="p"]');
      await b.fill('#plk-p', '14');
      await b.click('[data-plk-ok]');
      await waitFor('B moved it', async () => samePl((await doc(env, ids.b[0])).data.pl, { k: "p", from: 14, to: 14 }));
      await b.keyboard.press('Escape');
      return 'locked, refused, B moved B\'s';
    });

    await step('«امسحها»: the owner deletes B\'s picture from the viewer\'s ⋯ (its files and doc go)', async () => {
      await until(a, 'A sees B\'s', (x) => !!window.A.Pics.get(x), ids.b[0]);
      const p0 = await a.evaluate((x) => JSON.parse(JSON.stringify(window.A.Pics.get(x))), ids.b[0]);
      await openTab(a, bid);
      await a.click(`#screen .pg-it[data-pg="${ids.b[0]}"]`);
      const items = await viewerMenu(a);
      assert(items.includes('pxm-del') && items.includes('pxm-move') && items.includes('pxm-pin'), 'owner menu: ' + items.join());
      await a.click('.menu-sheet .mi.pxm-del');
      await a.waitForSelector('[data-yes]');
      await a.click('[data-yes]');
      await until(a, 'gone', (x) => !window.A.Pics.get(x), ids.b[0]);
      const objs = await objects(env, `${cid}/${bid}/${uidB}/%`);
      assert(!objs.includes(p0.path) && !objs.includes(p0.th), 'files left');
      assert((await doc(env, ids.b[0])).deleted, 'doc left');
      await closeAll(a);
      return 'deleted';
    });

    await step('«روح للمجلس»: only for a picture sent in «المجلس»; it opens the stream at the message', async () => {
      // the book's filter in the one stream (round 50): its box is tagged with the book, so 📷 is there
      const key = ('_all-b' + bid).replace(/[^a-z0-9_-]/gi, '');
      await closeAll(a);
      await a.evaluate((x) => window.A.V.openMajlis(x, 'gen'), bid);
      await a.waitForSelector(`[data-send][data-key="${key}"] [data-act="pic-tray"]`, { state: 'attached' });
      await camTile(a, key);
      await a.waitForSelector(`.pic-tray[data-key="tray-${key}"] input[data-pic-in]:not([capture])`, { state: 'attached' });
      await a.setInputFiles(`.pic-tray[data-key="tray-${key}"] input[data-pic-in]:not([capture])`, [files[12]]);
      await until(a, 'ready', (k) => { const t = document.querySelector(`.pic-tray[data-key="tray-${k}"]`); return t && t.querySelectorAll('.pt-it').length === 1 && !t.querySelector('.pt-it.prep'); }, key, 30000);
      await a.fill(`[data-send][data-key="${key}"] textarea`, 'صورة من المجلس');
      await a.click(`[data-send][data-key="${key}"] button.btn`);
      await until(a, 'sent', (x) => window.A.S.msgs.some((m) => m.b === x && m.pics && m.text === 'صورة من المجلس'), bid, 30000);
      const m = await a.evaluate((x) => JSON.parse(JSON.stringify(window.A.S.msgs.find((y) => y.b === x && y.text === 'صورة من المجلس'))), bid);
      // more messages after it, so the jump has somewhere to go
      for (let i = 0; i < 12; i++) await a.evaluate(([x, i]) => window.A.D.set('msgs/' + window.A.D.newId(), { b: x, ch: 'gen', by: window.A.S.me, text: 'رسالة بعدها ' + i, at: new Date(Date.now() + i * 1000).toISOString(), re: '', react: {} }), [bid, i]);
      await openTab(a, bid);
      await a.click(`#screen .pg-it[data-pg="${m.pics[0]}"]`);
      const items = await viewerMenu(a);
      assert(items.includes('pxm-majlis'), 'no «روح للمجلس»: ' + items.join());
      await a.click('.menu-sheet .mi.pxm-majlis');
      await until(a, 'the stream', (x) => { const o = window.A.V.state.opts || {}; return window.A.V.state.route === 'circle' && o.seg === 'chat' && o.mb === x && !document.querySelector('.pxv'); }, bid);
      await until(a, 'in view', (id) => {
        const el = document.querySelector(`.msg[data-mid="${id}"]`), box = el && el.closest('.msgs');
        if (!el || !box) return false;
        const r = el.getBoundingClientRect(), q = box.getBoundingClientRect();
        return r.bottom > q.top && r.top < q.bottom;
      }, m.id, 5000);
      await until(a, 'lit', (id) => !!document.querySelector(`.msg[data-mid="${id}"].flash-m`), m.id, 5000);
      return 'jumped to ' + m.id;
    });

    await step('«احفظ في الصور» (round 50): the APK\'s Gallery gets the picture\'s own bytes, album «نقرأ سوا», named caption + day; a refusal says so; an APK without Gallery and the web download it (V.download)', async () => {
      // the stand-in native layer, only around each save (the rest of this suite is the web app)
      const natOn = (o) =>
        a.evaluate((o) => {
          window.__gal = [];
          window.__fs = [];
          const Plugins = {};
          if (o.gallery)
            Plugins.Gallery = {
              save: async (x) => {
                window.__gal.push(x);
                if (o.fail) throw Object.assign(new Error('no'), { code: o.fail });
                return { uri: 'content://media/external/images/media/7' };
              },
            };
          if (o.share) {
            Plugins.Filesystem = { writeFile: async (x) => (window.__fs.push({ m: 'write', path: x.path, dir: x.directory, data: x.data }), { uri: 'file:///cache/' + x.path }) };
            Plugins.Share = { share: async (x) => (window.__fs.push({ m: 'share', title: x.title, url: x.url }), {}) };
          }
          window.__webCap = window.Capacitor;
          window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: (n) => !!Plugins[n], Plugins };
          window.A.P.native = true;
        }, o);
      const natOff = () => a.evaluate(() => ((window.Capacitor = window.__webCap), (window.A.P.native = false)));
      await a.evaluate(() => {
        window.__toasts = [];
        const t = window.A.U.toast;
        window.A.U.toast = (h, k) => (window.__toasts.push(String(h)), t(h, k));
      });
      // the bytes on the server, read afresh (not this phone's cache)
      const serverB64 = (id) =>
        a.evaluate(async (id) => {
          const b = await window.A.P.pics.download(window.A.Pics.get(id).path);
          const u = new Uint8Array(await b.arrayBuffer());
          let s = '';
          for (let j = 0; j < u.length; j += 0x8000) s += String.fromCharCode.apply(null, u.subarray(j, j + 0x8000));
          return { b64: btoa(s), n: u.length, type: b.type };
        }, id);
      const dayOf = (id) => a.evaluate((id) => window.A.U.dkey(new Date(window.A.Pics.get(id).at)), id);
      const id = ids.w2[0]; // «شجرة العيلة»
      const srv = await serverB64(id);
      const day = await dayOf(id);
      const ext = /png/.test(srv.type) ? 'png' : /jpe?g/.test(srv.type) ? 'jpg' : 'webp';
      await openTab(a, bid);
      await a.click(`#screen .pg-it[data-pg="${id}"]`);
      await a.waitForSelector('.pxv.in .pxv-save');
      await until(a, 'the full picture', () => { const i = document.querySelector('.pxv-img'); return i && i.complete && i.naturalWidth > 0; });
      await pic(a, 'g-viewer-save-phone-light');
      // 1. the APK: the top bar's «احفظ»
      await natOn({ gallery: true });
      await a.click('.pxv-save');
      await until(a, 'Gallery.save', () => window.__gal.length === 1);
      const g = await a.evaluate(() => window.__gal[0]);
      assert(g.album === 'نقرأ سوا', 'album: ' + g.album);
      assert(g.name === `شجرة العيلة ${day}.${ext}`, 'name: ' + g.name);
      assert(g.mime === srv.type, 'mime: ' + g.mime + ' vs ' + srv.type);
      assert(g.data === srv.b64, `bytes: ${g.data.length} base64 chars vs ${srv.b64.length} from the server`);
      await until(a, 'the toast', () => window.__toasts.includes('اتحفظت في الصور ✓'));
      // 2. the same from ⋯ «احفظ في الصور»
      const items = await viewerMenu(a);
      assert(items[0] === 'pxm-save', 'menu: ' + items.join());
      assert(/احفظ في الصور/.test(await a.textContent('.menu-sheet .mi.pxm-save')), 'the item\'s words');
      await pic(a, 'g-viewer-menu-phone-light');
      await a.click('.menu-sheet .mi.pxm-save');
      await until(a, 'Gallery.save from ⋯', () => window.__gal.length === 2);
      assert((await a.evaluate(() => window.__gal[1].data)) === srv.b64, 'the ⋯ save\'s bytes');
      // 3. refused (Android 9 and below said no to storage): a short error, nothing downloaded
      await natOn({ gallery: true, fail: 'denied' });
      await a.evaluate(() => (window.__toasts = []));
      await a.click('.pxv-save');
      await until(a, 'the refusal', () => window.__toasts.some((t) => /إذن التخزين/.test(t)));
      assert(!(await a.evaluate(() => window.__toasts.includes('اتحفظت في الصور ✓'))), 'a «saved» toast on a refusal');
      // 4. an APK from before Gallery: it falls back as the web does (V.download → the share sheet in an APK)
      await natOn({ share: true });
      await a.click('.pxv-save');
      await until(a, 'shared', () => window.__fs.some((x) => x.m === 'share'));
      const fsc = await a.evaluate(() => window.__fs);
      assert(fsc[0].m === 'write' && fsc[0].path === `شجرة العيلة ${day}.${ext}` && fsc[0].data === srv.b64, 'old APK write: ' + JSON.stringify(Object.assign({}, fsc[0], { data: fsc[0].data.length })));
      assert(!(await a.evaluate(() => window.__gal.length)), 'Gallery called on an old APK');
      await natOff();
      // 5. the web: a download, no caption → «صورة» + the day
      await closeAll(a);
      const id2 = ids.w2[1];
      const srv2 = await serverB64(id2);
      const day2 = await dayOf(id2);
      const ext2 = /png/.test(srv2.type) ? 'png' : /jpe?g/.test(srv2.type) ? 'jpg' : 'webp';
      assert(!(await a.evaluate((x) => window.A.Pics.get(x).cap, id2)), 'the second picture has a caption');
      await a.click(`#screen .pg-it[data-pg="${id2}"]`);
      await a.waitForSelector('.pxv.in .pxv-save');
      const [dl] = await Promise.all([a.waitForEvent('download', { timeout: 15000 }), a.click('.pxv-save')]);
      assert(dl.suggestedFilename() === `صورة ${day2}.${ext2}`, 'download name: ' + dl.suggestedFilename());
      const fp = path.join(TMP, 'dl-' + ext2);
      await dl.saveAs(fp);
      assert(fs.readFileSync(fp).toString('base64') === srv2.b64, 'downloaded bytes differ from the server\'s');
      await T(600);
      assert(await a.$('.pxv.in'), 'the viewer closed on the download');
      await closeAll(a);
      return `${g.name} (${srv.n} bytes), web «${dl.suggestedFilename()}»`;
    });

    await step('360px: the four tabs (counts on «الصور» and «الملاحظات») fit one row, every tab whole; «💬 المجلس» whole beside «كتبنا»', async () => {
      await a.setViewportSize({ width: 360, height: 780 });
      await openTab(a, bid);
      const r = await a.$eval('.bookpage .bp-tabrow', (row) => {
        const nav = row.querySelector('nav.tabs'), q = nav.getBoundingClientRect(), btn = document.querySelector('.bookpage .bp-bar > .bp-mj').getBoundingClientRect(), rr = document.querySelector('.bookpage .bp-bar').getBoundingClientRect();
        const cut = [...nav.querySelectorAll('[role="tab"]')].filter((t) => { const b = t.getBoundingClientRect(); return b.left < q.left - 1 || b.right > q.right + 1; }).map((t) => t.dataset.tab);
        return { cut, w: [nav.scrollWidth, nav.clientWidth, Math.round(btn.width)], slides: nav.scrollWidth > nav.clientWidth + 1, btn: btn.left >= rr.left - 1 && btn.right <= rr.right + 1, page: document.documentElement.scrollWidth <= innerWidth + 1 };
      });
      const prev = OUT;
      try { if (process.env.M360_DIR) OUT = process.env.M360_DIR; await pic(a, 'merged-360'); } finally { OUT = prev; }
      await a.setViewportSize({ width: 390, height: 844 });
      assert(!r.cut.length && !r.slides && r.btn && r.page, 'crowded at 360: ' + JSON.stringify(r));
      return 'fits';
    });

    await step('The reader: 📷 at the first page of a place (p. 5 «٧», p. 12 one); a tap lists or opens; ⋯ «ضيف صورة للصفحة دي»; the panel\'s «الصور» tab; the eye\'s «صور» hides them', async () => {
      await closeAll(a);
      await a.evaluate((x) => window.A.R.open(x, { page: 5 }), bid);
      await a.waitForSelector('.pg-ov[data-p="5"] .pic-m', { timeout: 20000 });
      const n5 = await a.textContent('.pg-ov[data-p="5"] .pic-m i');
      assert(n5 === (await num(a, 7)), 'count at p. 5: ' + n5);
      await pic(a, 'p-reader-mark-phone-light');
      await a.click('.pg-ov[data-p="5"] .pic-m');
      await a.waitForSelector('.pm-sheet .pg-it');
      assert((await a.$$('.pm-sheet .pg-it')).length === 7, 'the list');
      await pic(a, 'p-reader-marklist-phone-light');
      await a.click('.pm-sheet .pg-it');
      await a.waitForSelector('.pxv.in');
      await a.keyboard.press('Escape');
      await closeAll(a);
      // p. 12: one picture → the viewer at once
      await a.evaluate(() => window.A.R.goToY(12, 0));
      await a.waitForSelector('.pg-ov[data-p="12"] .pic-m', { timeout: 15000 });
      assert(!(await a.$('.pg-ov[data-p="12"] .pic-m i')), 'a count on one');
      await a.click('.pg-ov[data-p="12"] .pic-m');
      await a.waitForSelector('.pxv.in');
      await a.keyboard.press('Escape');
      await until(a, 'closed', () => !document.querySelector('.pxv'));
      // ⋯ «ضيف صورة للصفحة دي»: the place is this page
      await T(600);
      const cur = await a.evaluate(() => window.A.R.current().page);
      await a.click('.rd [data-act="more"]');
      await a.waitForSelector('.rd-more .mi.rd-pic-add');
      await a.click('.rd-more .mi.rd-pic-add');
      await a.waitForSelector('.lib-sheet');
      const pill = await a.textContent('.lib-sheet .pt-pl span');
      assert(pill.includes(await num(a, cur)), 'pill: ' + pill + ' at ' + cur);
      ids.page = await addPics(a, bid, null, [files[13]], ['صورة للصفحة'], { open: true });
      assert(samePl((await doc(env, ids.page[0])).data.pl, { k: "p", from: cur, to: cur }), 'place');
      // the panel: «الصور» lists what covers this page (the range over portions 3–5 and the picture on it)
      await a.evaluate(() => window.A.R.goToY(12, 0));
      await T(700);
      await a.click('.rd-top [data-act="panel"], .rd [data-act="panel"]');
      await a.waitForSelector('#rd-panel [data-act="ptab"][data-tab="pics"]');
      await a.click('#rd-panel [data-act="ptab"][data-tab="pics"]');
      await a.waitForSelector('#rd-panel .rp-pic');
      const rows = await a.$$eval('#rd-panel .rp-pic', (x) => x.length);
      assert(rows >= 2, 'rows: ' + rows);
      assert(await a.$('#rd-panel [data-act="rp-pic-add"]'), 'add from the panel');
      await pic(a, 'p-reader-panel-phone-light');
      await a.click('#rd-panel .rp-pic');
      await a.waitForSelector('.pxv.in');
      await a.keyboard.press('Escape');
      await until(a, 'closed', () => !document.querySelector('.pxv'));
      await a.click('#rd-panel [data-act="panel"]');
      await T(400);
      // the eye: «صور» off hides every 📷
      await a.click('#rd-eye');
      await a.waitForSelector('#rd-mk [data-act="mk-kind"][data-k="pic"]');
      await a.click('#rd-mk [data-act="mk-kind"][data-k="pic"]');
      await T(400);
      assert(!(await a.$('.pg-ov[data-p="12"] .pic-m')), 'still a 📷 with «صور» off');
      await a.click('#rd-mk [data-act="mk-pre"][data-v="all"]');
      await T(400);
      assert(await a.$('.pg-ov[data-p="12"] .pic-m'), 'no 📷 after «الكل»');
      await a.click('#rd-mk [data-act="mk-close"]').catch(() => {});
      await setTheme(a, 'dark');
      await a.evaluate(() => window.A.R.goToY(12, 0));
      await T(500);
      await pic(a, 'p-reader-mark-phone-dark');
      await setTheme(a, 'light');
      await a.evaluate(() => window.A.R.close());
      return `p. 5 «${n5}», p. 12, ${rows} rows in the panel`;
    });

    await step('The reader\'s 🖼 (round 51): all the book\'s pictures in the panel while reading elsewhere; chips, search; a tile opens; ⋯ «اقرا الصفحة دي» jumps (looking around)', async () => {
      await closeAll(a);
      await a.evaluate((x) => window.A.R.open(x, { page: 36 }), bid);
      await a.waitForSelector('#rd-picsb:not([hidden])', { timeout: 20000 });
      await T(600);
      const front = await a.evaluate(() => window.A.R._state().front);
      await a.click('#rd-picsb');
      await a.waitForSelector('#rd-panel .rp-allpics .ptab .pg-it');
      const tab = await a.getAttribute('#rd-panel [data-act="ptab"][data-tab="pics"]', 'aria-selected');
      assert(tab === 'true', 'the «الصور» tab is not on');
      const secs = await a.$$eval('#rd-panel .ps-sec', (x) => x.map((e) => e.dataset.k));
      assert(secs.includes('book') && secs.some((k) => /^s:/.test(k)), 'sections: ' + secs.join());
      assert(!(await a.$('#rd-panel [data-act="pic-add"]')) && (await a.$('#rd-panel [data-act="rp-pic-add"]')), 'one add button, at the foot');
      await until(a, 'thumbs', () => [...document.querySelectorAll('#rd-panel .pg-it img')].slice(0, 4).every((i) => i.complete && i.naturalWidth > 0), null, 20000);
      await pic(a, 'p-reader-allpics-phone-light');
      // the place menu redraws the panel in place (still «الصور»); its pill runs once (one menu)
      await a.evaluate(() => { window.__pf = 0; const f = window.A.V.actions["ptab-pl"]; window.A.V.actions["ptab-pl"] = (x) => (window.__pf++, f(x)); });
      await pickPlace(a, 'book', '#rd-panel');
      await until(a, 'place set', () => { const c = document.querySelector('#rd-panel .ptab-pl'); return c && c.classList.contains('set'); });
      assert((await a.$$eval('#rd-panel .ps-sec', (x) => x.map((e) => e.dataset.k))).join() === 'book', 'the place did not filter');
      assert((await a.evaluate(() => window.__pf)) === 1, 'the pill ran ' + (await a.evaluate(() => window.__pf)) + ' times');
      assert(!(await a.$('#rd-panel[hidden]')), 'the panel closed');
      await pickPlace(a, '', '#rd-panel');
      await T(300);
      // the search keeps the keyboard (the list only)
      await a.fill('#rd-panel .ptab-q', 'المعركة');
      await until(a, 'one found', () => document.querySelectorAll('#rd-panel .ptab-list .pg-it').length === 1);
      await a.click('#rd-panel .ptab-list .pg-it');
      await a.waitForSelector('.pxv.in');
      const items = await viewerMenu(a);
      assert(items.includes('pxm-read'), 'menu: ' + items.join());
      await a.click('.menu-sheet .mi.pxm-read');
      await until(a, 'at p. 30', () => window.A.R.current().page === 30 && !document.querySelector('.pxv'));
      await T(500);
      const s = await a.evaluate(() => window.A.R._state());
      assert(s.browsing && s.front === front, 'not looking around: ' + JSON.stringify({ b: s.browsing, f: s.front, front }));
      assert(await a.$eval('#rd-panel', (e) => e.hidden), 'the panel stayed over the page');
      await a.fill('#rd-panel .ptab-q', '').catch(() => {});
      await a.evaluate(() => { const q = document.querySelector('#rd-panel .ptab-q'); if (q) { q.value = ''; q.dispatchEvent(new Event('input', { bubbles: true })); } });
      // 🖼 again: open, then a second tap closes it
      await a.click('#rd-picsb');
      await a.waitForSelector('#rd-panel:not([hidden]) .rp-allpics');
      await a.click('#rd-picsb').catch(() => a.click('#rd-panel [data-act="panel"]'));
      await T(400);
      // sideways: the button in the rail, the panel between the rails
      await a.setViewportSize({ width: 844, height: 390 });
      await T(900);
      assert(await a.$eval('#rd-picsb', (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.bottom <= innerHeight + 1; }), 'the 🖼 is cut sideways');
      assert(await a.$eval('#rd-picsb', (e) => !!e.closest('.rd-tools') && e.classList.contains('tool')), 'sideways the 🖼 is not in the tools rail');
      await pic(a, 'p-reader-allpics-btn-land-light');
      await a.click('#rd-picsb');
      await a.waitForSelector('#rd-panel:not([hidden]) .rp-allpics .pg-it');
      await T(500);
      await pic(a, 'p-reader-allpics-land-light');
      await a.evaluate(() => window.A.R.close());
      await a.setViewportSize({ width: 390, height: 844 });
      await T(400);
      return `${secs.length} sections, p. ${front} → 30 and back offered`;
    });

    await step('Locks in the reader: B (at p. 16) gets no 📷 for p. 30; B\'s 📷 at p. 5', async () => {
      const at30 = await b.evaluate((x) => window.A.Pics.startingAt(x, 30).length, bid);
      assert(at30 === 0, 'B has p. 30\'s: ' + at30);
      await closeAll(b);
      await b.evaluate((x) => window.A.R.open(x, { page: 5 }), bid);
      await b.waitForSelector('.pg-ov[data-p="5"] .pic-m', { timeout: 20000 });
      await b.evaluate(() => window.A.R.close());
      return 'none for p. 30';
    });

    await step('News: A\'s pictures fold into one card a day (+ a 🔒 card for p. 30) on B\'s phone; the «صور» chip; the inbox line', async () => {
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('circle'));
      await b.waitForSelector('#news-list .ncard.k-pic', { timeout: 15000 });
      const cards = await b.$$eval('#news-list .ncard.k-pic', (x) => x.map((e) => ({ lock: e.classList.contains('locked'), who: (e.querySelector('.nc-who b') || {}).textContent, n: e.querySelectorAll('.picc-row .ptile').length })));
      const open = cards.filter((c) => !c.lock && c.who === 'محمود'), locked = cards.filter((c) => c.lock);
      assert(open.length === 1 && open[0].who === 'محمود' && open[0].n === 4, 'open cards: ' + JSON.stringify(cards));
      assert(locked.length === 1, 'locked cards: ' + JSON.stringify(cards));
      await b.evaluate(() => document.querySelector('#news-list .ncard.k-pic:not(.locked)').scrollIntoView({ block: 'center' }));
      await pic(b, 'p-news-phone-light');
      await setTheme(b, 'dark');
      await pic(b, 'p-news-phone-dark');
      await setTheme(b, 'light');
      // the «صور» chip leaves only picture cards
      await b.waitForSelector('.feed-k [data-k="pic"]');
      await b.click('.feed-k [data-k="pic"]');
      await T(400);
      const kinds = await b.$$eval('#news-list > *', (x) => x.map((e) => e.className));
      assert(kinds.length && kinds.every((c) => /k-pic/.test(c)), 'filtered: ' + kinds.join(' | '));
      await b.click('.feed-k [data-k=""]');
      // a tile opens the viewer on that card's pictures
      await b.click('#news-list .ncard.k-pic:not(.locked) .ptile');
      await b.waitForSelector('.pxv.in');
      await b.keyboard.press('Escape');
      // the inbox: one line for A's pictures today, the locked one not counted
      const items = await b.evaluate(() => window.A.V.inboxItems().filter((x) => x.kind === 'pics').map((x) => ({ who: x.who, n: x.n })));
      const nOpen = await b.evaluate(() => [...window.A.S.pics.values()].filter((p) => p.by !== window.A.S.me && !window.A.Pics.locked(p)).length);
      assert(items.length === 1 && items[0].n === nOpen, 'inbox: ' + JSON.stringify(items) + ' open ' + nOpen);
      await b.evaluate(() => window.A.V.openInbox());
      await b.waitForSelector('.inbox li');
      const line = await b.$$eval('.inbox li', (x) => x.map((e) => e.textContent.replace(/\s+/g, ' ')).find((t) => /📷/.test(t)) || '');
      assert(/(صور|صورة) جديدة من محمود/.test(line), 'line: ' + line);
      await pic(b, 'p-inbox-phone-light');
      await b.click('.inbox li:has(.k-pics) button');
      await until(b, 'the tab', (x) => window.A.V.state.route === 'book-' + x && (window.A.V.state.opts || {}).tab === 'pics', bid);
      return `${open.length} open + ${locked.length} locked; inbox «${line.trim().slice(0, 60)}»`;
    });

    await step('back-where: a book page opened from the circle news («كل صور الكتاب») says «‹ الحلقة» and goes back to the news', async () => {
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('circle', { seg: 'news' }));
      await b.waitForSelector('#news-list .ncard.k-pic:not(.locked) .picc-all', { timeout: 15000 });
      await b.evaluate(() => document.querySelector('#news-list .ncard.k-pic:not(.locked) .picc-all').scrollIntoView({ block: 'center' }));
      await b.click('#news-list .ncard.k-pic:not(.locked) .picc-all');
      await until(b, 'the book\'s «الصور»', (x) => window.A.V.state.route === 'book-' + x && (window.A.V.state.opts || {}).tab === 'pics' && !!document.querySelector('#screen .bp-bar > .back'), bid);
      const k = await b.$eval('#screen .bp-bar > .back', (e) => ({ t: e.textContent.replace(/\s+/g, ' ').trim(), act: e.dataset.act || '' }));
      assert(k.t === 'الحلقة' && k.act === 'back-to', 'the pill: ' + JSON.stringify(k));
      // a tab changed on the book page is the same screen: back still goes to the news
      await b.click('#screen .bookpage nav.tabs [data-tab="notes"]');
      await T(300);
      await b.click('#screen .bp-bar > .back');
      await until(b, 'back on the news', () => window.A.V.state.route === 'circle' && !!document.querySelector('#news-list'));
      const seg = await b.evaluate(() => (window.A.V.state.opts || {}).seg || '');
      assert(seg === 'news', 'segment: ' + seg);
      return '«‹ ' + k.t + '» → the news';
    });

    await step('The PDF report: «الصور المتثبتة» with the pinned picture drawn, its caption and place (pages drawn to pictures)', async () => {
      await closeAll(a);
      await a.evaluate((x) => window.A.V.exportSheet({ b: x }), bid);
      await a.waitForSelector('.ex-fmt[data-fmt="pdf"]');
      await a.click('.ex-fmt[data-fmt="pdf"]');
      await a.waitForSelector('.ex-pics');
      const hint = await a.textContent('.ex-pics');
      assert(/المتثبتة/.test(hint), 'hint: ' + hint);
      await a.evaluate(() => (window.A.V.lastExport = null));
      await a.click('.ex [data-run]');
      await until(a, 'pdf made', () => window.A.V.lastExport && /\.pdf$/.test(window.A.V.lastExport.filename) && !document.querySelector('.ex.busy'), null, 40000);
      const bg = await a.evaluate((x) => window.A.Pics.get(x).bg, ids.pinned);
      const r = await a.evaluate(async (bg) => {
        const buf = new Uint8Array(await window.A.V.lastExport.blob.arrayBuffer());
        const pdf = await window.A.R.openPdf(buf);
        const want = [1, 3, 5].map((i) => parseInt(bg.slice(i, i + 2), 16));
        const out = { n: pdf.numPages, hits: 0, pngs: [] };
        for (let i = 1; i <= pdf.numPages; i++) {
          const pg = await pdf.getPage(i);
          const vp = pg.getViewport({ scale: 1 });
          const cv = document.createElement('canvas');
          cv.width = vp.width;
          cv.height = vp.height;
          await pg.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
          const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
          for (let j = 0; j < d.length; j += 4) if (Math.abs(d[j] - want[0]) + Math.abs(d[j + 1] - want[1]) + Math.abs(d[j + 2] - want[2]) < 40) out.hits++;
          out.pngs.push(cv.toDataURL('image/png'));
        }
        return out;
      }, bg);
      fs.mkdirSync(OUT, { recursive: true });
      r.pngs.forEach((u, i) => fs.writeFileSync(path.join(OUT, `p-report-p${i + 1}.png`), Buffer.from(u.split(',')[1], 'base64')));
      assert(r.hits > 20000, 'the pinned picture is not drawn: ' + r.hits + ' pixels of ' + bg);
      // the text and the backup mark it 📌
      await a.click('.ex-fmt[data-fmt="text"]');
      await a.click('.ex [data-run]');
      await T(600);
      const txt = await a.evaluate(() => window.A.V.lastExport.blob.text());
      assert(/• 📌 📷/.test(txt), 'text: ' + txt.slice(-600));
      await closeAll(a);
      return `${r.n} page(s), ${r.hits} pixels of the pinned picture`;
    });

    await step('Notebook: «🖼 صور الكتاب N» opens this tab', async () => {
      await a.evaluate((x) => window.A.V.go('quotes', { bk: x, v: 'books' }), bid);
      await a.waitForSelector('.qn-bookpage [data-act="qn-pics"]');
      await a.click('[data-act="qn-pics"]');
      await until(a, 'the tab', (x) => window.A.V.state.route === 'book-' + x && (window.A.V.state.opts || {}).tab === 'pics', bid);
      await a.waitForSelector('#screen .ptab .pg-it');
      return 'ok';
    });

    await step('A private book: «صوري» (shelf ⋯) is the same tab in a sheet; add with a place (p. 3); pin; ⋯ has move/pin/delete', async () => {
      const my = 'my-ptabbook1';
      await a.evaluate((id) => window.A.D.set(window.A.D.myBookPath(id), { title: 'كتابي لوحدي', author: 'كاتب', pages: 40, parts: [], addedAt: new Date().toISOString() }), my);
      await until(a, 'private book', (id) => window.A.S.myBooks.has(id), my);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('shelf'));
      await a.waitForSelector(`#mylib [data-act="my-menu"][data-b="${my}"]`);
      await a.click(`#mylib [data-act="my-menu"][data-b="${my}"]`);
      await a.click('.menu-sheet .mi.my-pics');
      await a.waitForSelector('.pg-sheet .ptab [data-act="pic-add"]');
      await a.click('.pg-sheet .ptab [data-act="pic-add"]');
      const mine = await addPics(a, my, null, [files[3], files[4]], ['خريطة لنفسي'], {
        open: true,
        before: async () => {
          await a.click('.lib-sheet [data-act="pic-place"]');
          await a.waitForSelector('.plk [data-plk="p"]');
          await a.click('.plk [data-plk="p"]');
          await a.fill('#plk-p', '3');
          await a.click('[data-plk-ok]');
          await T(300);
        },
      });
      const docs = await sql(env, 'select data from public.docs where col = $1 and not deleted', [`data/users/${uidA}/my/pics`]);
      assert(docs.length === 2 && docs.every((d) => d.data.pl.k === 'p' && d.data.pl.from === 3 && d.data.path.startsWith(`${cid}/private/${uidA}/pics/`)), 'docs: ' + JSON.stringify(docs.map((d) => d.data.pl)));
      assert(!(await sql(env, "select 1 from public.docs where col = 'pics' and data->>'b' = $1", [my])).length, 'in the circle');
      await until(a, 'two tiles', () => document.querySelectorAll('.pg-sheet .ptab .pg-it').length === 2, null, 15000);
      await a.click(`.pg-sheet .pg-it[data-pg="${mine[0]}"]`);
      const items = await viewerMenu(a);
      assert(items.join() === 'pxm-save,pxm-move,pxm-pin,pxm-read,pxm-del', 'private menu: ' + items.join());
      await a.click('.menu-sheet .mi.pxm-pin');
      await until(a, 'pinned', (x) => !!(window.A.Pics.get(x) || {}).pin, mine[0]);
      await a.keyboard.press('Escape');
      await until(a, 'pinned section', () => !!document.querySelector('.pg-sheet .ps-sec[data-k="pin"]'));
      await until(a, 'loaded', () => [...document.querySelectorAll('.pg-sheet .pg-it img')].every((i) => i.complete && i.naturalWidth > 0));
      await pic(a, 'p-private-phone-light');
      await setTheme(a, 'dark');
      await pic(a, 'p-private-phone-dark');
      await setTheme(a, 'light');
      // its reader: the 📷 on p. 3
      await closeAll(a);
      await a.evaluate((id) => window.A.R.open(id, { page: 3 }), my).catch(() => {});
      await T(1500);
      const mark = await a.evaluate((id) => window.A.Pics.startingAt(id, 3).length, my);
      assert(mark === 2, 'private marks at p. 3: ' + mark);
      await a.evaluate(() => window.A.R.isOpen() && window.A.R.close());
      await closeAll(a);
      await a.evaluate((id) => window.A.D.deletePrivateBook(id), my);
      await until(a, 'gone', (id) => ![...window.A.S.myPics.values()].some((p) => p.b === id), my);
      return '2 pictures on p. 3, one pinned';
    });

    await step('Pictures: the tab in dark, the viewer\'s ⋯ in dark, a laptop, the reader sideways', async () => {
      await openTab(a, bid);
      await setTheme(a, 'dark');
      await until(a, 'thumbs', () => [...document.querySelectorAll('#screen .ptab .pg-it img')].slice(0, 6).every((i) => i.complete && i.naturalWidth > 0), null, 20000);
      await pic(a, 'p-tab-phone-dark');
      await a.click(`#screen .pg-it[data-pg="${ids.pinned}"]`);
      await viewerMenu(a);
      await pic(a, 'p-viewer-menu-phone-dark');
      await closeAll(a);
      await setTheme(a, 'light');
      await a.setViewportSize({ width: 1280, height: 800 });
      await openTab(a, bid);
      await until(a, 'thumbs', () => [...document.querySelectorAll('#screen .ptab .pg-it img')].slice(0, 6).every((i) => i.complete && i.naturalWidth > 0), null, 20000);
      await pic(a, 'p-tab-laptop-light');
      await a.setViewportSize({ width: 844, height: 390 });
      await closeAll(a);
      await a.evaluate((x) => window.A.R.open(x, { page: 12 }), bid);
      await a.waitForSelector('.pg-ov[data-p="12"] .pic-m', { timeout: 20000 });
      await a.evaluate(() => window.A.R.goToY(12, 0));
      await T(800);
      await pic(a, 'p-reader-mark-land-light');
      await a.evaluate(() => window.A.R.close());
      await a.setViewportSize({ width: 390, height: 844 });
      return 'ok';
    });

    await step('pic-line: a right-click on a line → «ضيف صورة هنا» beside «ملاحظة هنا»; the 📷 by that line (two fold into «٢»); ⋯ «اقرا الصفحة دي» lands on the line (from the tab and in the reader); text and backup carry it; the 📍 sheet «ص ١٤ • عند السطر ده»: kept, «شيل السطر», another page', async () => {
      const P0 = 14;
      await closeAll(a);
      assert(!(await a.evaluate(([x, p]) => window.A.Pics.startingAt(x, p).length, [bid, P0])), 'p. 14 has pictures already');
      await a.evaluate(([x, p]) => window.A.R.open(x, { page: p }), [bid, P0]);
      await until(a, 'page painted', (p) => window.A.R.isOpen() && !!document.querySelector(`.pg[data-p="${p}"] canvas`), P0, 30000);
      await T(900);
      // a line of words in view (as wide-keys.js): its middle on the screen and as a fraction of the page
      const l = await a.evaluate(async (pg) => {
        const lines = (await window.A.R._lines(pg)) || [];
        const r = document.querySelector(`.pg[data-p="${pg}"]`).getBoundingClientRect();
        const top = document.querySelector('#reader .rd-top').getBoundingClientRect().bottom;
        const bot = document.querySelector('#reader .rd-bot').getBoundingClientRect().top;
        const vis = lines.filter((l) => l.x1 - l.x0 > 0.3 && r.top + l.t * r.height > top + 10 && r.top + l.b * r.height < bot - 10);
        const ln = vis[Math.floor(vis.length * 0.4)];
        return ln && { y: r.top + ((ln.t + ln.b) / 2) * r.height, xm: r.left + ((ln.x0 + ln.x1) / 2) * r.width, fy: (ln.t + ln.b) / 2 };
      }, P0);
      assert(l, 'no line of words on p. 14');
      await a.mouse.move(l.xm, l.y);
      await a.mouse.click(l.xm, l.y, { button: 'right' });
      await a.waitForSelector('#rx-bar.ctx .ctx-menu [data-do="pic"]', { timeout: 5000 });
      const rows = await a.$$eval('#rx-bar.ctx .ctx-menu .mi', (x) => x.map((b) => b.dataset.do + ':' + b.textContent.trim()));
      assert(rows[1].startsWith('note:') && rows[2] === 'pic:ضيف صورة هنا', 'menu: ' + rows.join(' | '));
      await pic(a, 'p-line-menu-phone-light');
      await a.click('#rx-bar.ctx [data-do="pic"]');
      await a.waitForSelector('.lib-sheet');
      const pill = await a.textContent('.lib-sheet .pt-pl span');
      assert(pill.includes(await num(a, P0)) && pill.includes('عند سطر'), 'pill: ' + pill);
      ids.ln = await addPics(a, bid, null, [files[2], files[3]], ['صورة عند السطر'], { open: true });
      for (const id of ids.ln) {
        const pl = (await doc(env, id)).data.pl;
        assert(pl.k === 'p' && pl.from === P0 && pl.to === P0 && typeof pl.y === 'number' && Math.abs(pl.y - l.fy) < 0.002, 'place: ' + JSON.stringify(pl) + ' line ' + l.fy);
      }
      const yLn = (await doc(env, ids.ln[0])).data.pl.y;
      // the mark: one, by the line, with «٢»; none at the page's top
      const markAt = () =>
        a.evaluate((pg) => {
          const ms = [...document.querySelectorAll(`.pg-ov[data-p="${pg}"] .pic-m`)];
          const r = document.querySelector(`.pg[data-p="${pg}"]`).getBoundingClientRect();
          const sc = document.querySelector('#reader .rd-scroll').getBoundingClientRect();
          return ms.map((m) => { const b = m.getBoundingClientRect(); return { ln: m.classList.contains('at-ln'), n: (m.querySelector('i') || {}).textContent || '', cy: b.top + b.height / 2, fy: (b.top + b.height / 2 - r.top) / r.height, sy: (b.top + b.height / 2 - sc.top) / sc.height, ids: m.dataset.ids }; });
        }, P0);
      await until(a, 'the mark at the line', (pg) => !!document.querySelector(`.pg-ov[data-p="${pg}"] .pic-m.at-ln`), P0);
      let ms = await markAt();
      assert(ms.length === 1 && ms[0].ln && ms[0].n === (await num(a, 2)), 'marks: ' + JSON.stringify(ms));
      assert(Math.abs(ms[0].fy - yLn) < 0.004, `the mark is not by the line: ${ms[0].fy} vs ${yLn}`);
      // beside that line on the screen (the one right-clicked; nothing scrolled since)
      const l2 = await a.evaluate(([pg, fy]) => { const r = document.querySelector(`.pg[data-p="${pg}"]`).getBoundingClientRect(); return r.top + fy * r.height; }, [P0, l.fy]);
      assert(Math.abs(ms[0].cy - l2) < 3, `mark ${ms[0].cy} vs line ${l2}`);
      await pic(a, 'p-line-mark-phone-light');
      await a.click(`.pg-ov[data-p="${P0}"] .pic-m.at-ln`);
      await a.waitForSelector('.pm-sheet .pg-it');
      assert((await a.$$('.pm-sheet .pg-it')).length === 2, 'the two at the line');
      await closeAll(a);
      // ⋯ «اقرا الصفحة دي» from the «الصور» tab: the reader opens with that line 22% down the screen, not the page's top
      await a.evaluate(() => window.A.R.close());
      await openTab(a, bid);
      await a.click(`#screen .pg-it[data-pg="${ids.ln[0]}"]`);
      await a.waitForSelector('.pxv.in');
      await viewerMenu(a);
      await a.click('.menu-sheet .mi.pxm-read');
      await until(a, 'at p. 14', (pg) => window.A.R.isOpen() && window.A.R.current().page === pg && !document.querySelector('.pxv'), P0, 20000);
      await until(a, 'the mark drawn', (pg) => !!document.querySelector(`.pg-ov[data-p="${pg}"] .pic-m.at-ln`), P0, 20000);
      await T(1200);
      ms = await markAt();
      assert(Math.abs(ms[0].sy - 0.22) < 0.06, 'opened: the line at ' + ms[0].sy + ' of the screen');
      await pic(a, 'p-line-jump-phone-light');
      // … and in the reader, from another page
      await a.evaluate(() => window.A.R.goTo(30));
      await until(a, 'at p. 30', () => window.A.R.current().page === 30, null, 10000);
      await T(700);
      await a.evaluate((id) => window.A.Pics.view([window.A.Pics.get(id)], 0), ids.ln[1]);
      await a.waitForSelector('.pxv.in');
      await viewerMenu(a);
      await a.click('.menu-sheet .mi.pxm-read');
      await until(a, 'back at p. 14', (pg) => window.A.R.current().page === pg && !document.querySelector('.pxv'), P0, 10000);
      await T(900);
      ms = await markAt();
      assert(Math.abs(ms[0].sy - 0.22) < 0.06, 'in the reader: the line at ' + ms[0].sy + ' of the screen');
      await a.evaluate(() => window.A.R.close());
      await closeAll(a);
      // text and backup: the place with its line («ص ١٤ (عند سطر)», y in the backup)
      const run = async (fmt, who) => {
        await a.evaluate(([b, f]) => window.A.V.exportSheet({ b, fmt: f }), [bid, fmt]);
        await a.waitForSelector(`.ex-fmt[data-fmt="${fmt}"].on`);
        await a.$eval('.ex-more', (d) => (d.open = true));
        await a.click(`[data-who="${who}"]`);
        await a.evaluate(() => (window.A.V.lastExport = null));
        await a.click('.ex [data-run]');
        await until(a, fmt + ' made', () => !!window.A.V.lastExport, null, 20000);
        const t = await a.evaluate(() => window.A.V.lastExport.blob.text());
        await closeAll(a);
        return t;
      };
      const label = `ص ${await num(a, P0)} (عند سطر)`;
      const txt = await run('text', 'all');
      assert(txt.includes(`📷 صورة عند السطر — ${label} — محمود`), 'text: ' + txt.split('\n').filter((x) => x.includes('📷')).join(' | '));
      const j = JSON.parse(await run('backup', 'me'));
      const bp = (j.pics || []).filter((x) => ids.ln.includes(x.id));
      assert(bp.length === 2 && bp.every((x) => x.pl.k === 'p' && x.pl.from === P0 && x.pl.to === P0 && x.pl.y === yLn && x.pl.label === label), 'backup: ' + JSON.stringify(bp));
      // 📍 «غيّر مكانها»: the sheet says the line; «تمام» keeps it (the page stays)
      const moveSheet = async (id) => {
        await closeAll(a);
        await a.evaluate((id) => window.A.Pics.view([window.A.Pics.get(id)], 0), id);
        await a.waitForSelector('.pxv.in');
        await viewerMenu(a);
        await a.click('.menu-sheet .mi.pxm-move');
        await a.waitForSelector('.plk-sheet .plk-o[data-k="p"].on');
        await T(300);
      };
      await moveSheet(ids.ln[0]);
      const sub = await a.textContent('.plk-sheet .plk-o[data-k="p"] .plk-h small');
      assert(sub === `ص ${await num(a, P0)} • عند السطر ده`, 'the choice: ' + sub);
      assert(await a.isVisible('.plk-sheet .plk-ln [data-plk-ln]'), 'no «شيل السطر»');
      await pic(a, 'p-line-place-sheet-phone-light');
      await a.click('.plk-sheet [data-plk-ok]');
      await T(1200);
      assert(samePl((await doc(env, ids.ln[0])).data.pl, { k: 'p', from: P0, to: P0, y: yLn }), 'kept: ' + JSON.stringify((await doc(env, ids.ln[0])).data.pl));
      // «شيل السطر»: the whole page (written whole: no y left behind)
      await moveSheet(ids.ln[0]);
      await a.click('.plk-sheet [data-plk-ln]');
      assert(!(await a.$('.plk-sheet .plk-ln')) && !(await a.$('.plk-sheet .plk-o[data-k="p"] .plk-h small')), 'the line words stayed');
      await a.click('.plk-sheet [data-plk-ok]');
      await waitFor('the line dropped', async () => samePl((await doc(env, ids.ln[0])).data.pl, { k: 'p', from: P0, to: P0 }));
      // another page: the line goes with the old page (the words hide; back to p. 14 they show again)
      await moveSheet(ids.ln[1]);
      await a.fill('.plk-sheet #plk-p', String(P0 + 1));
      await T(200);
      assert(!(await a.isVisible('.plk-sheet .plk-ln')), 'the line shown for another page');
      await a.fill('.plk-sheet #plk-p', String(P0));
      await T(200);
      assert(await a.isVisible('.plk-sheet .plk-ln'), 'the line not back on its page');
      await a.fill('.plk-sheet #plk-p', String(P0 + 1));
      await a.click('.plk-sheet [data-plk-ok]');
      await waitFor('moved to p. 15', async () => samePl((await doc(env, ids.ln[1])).data.pl, { k: 'p', from: P0 + 1, to: P0 + 1 }));
      await closeAll(a);
      // the reader: p. 14's picture now at the page's top, p. 15's too (no line any more)
      await a.evaluate(([x, p]) => window.A.R.open(x, { page: p }), [bid, P0]);
      await until(a, 'the top marks', ([a0, a1]) => { const m0 = document.querySelector(`.pg-ov[data-p="${a0}"] .pic-m`), m1 = document.querySelector(`.pg-ov[data-p="${a1}"] .pic-m`); return m0 && m1 && !m0.classList.contains('at-ln') && !m1.classList.contains('at-ln'); }, [P0, P0 + 1], 20000);
      await a.evaluate(() => window.A.R.close());
      return `y ${yLn}, ${rows.length} rows in the menu`;
    });

    await step('pic-line on a phone (owner\'s pick «أ»): a long-press on a line → «ضيف صورة هنا» in its own row under the emoji, inside the card, over none of them; a tap opens «ضيف صورة» at that line; sliding the finger onto it and letting go does too', async () => {
      const P0 = 14;
      await closeAll(a);
      await a.evaluate(([x, p]) => window.A.R.open(x, { page: p }), [bid, P0]);
      await until(a, 'page painted', (p) => window.A.R.isOpen() && !!document.querySelector(`.pg[data-p="${p}"] canvas`), P0, 30000);
      await T(900);
      const l = await a.evaluate(async (pg) => {
        const lines = (await window.A.R._lines(pg)) || [];
        const r = document.querySelector(`.pg[data-p="${pg}"]`).getBoundingClientRect();
        const top = document.querySelector('#reader .rd-top').getBoundingClientRect().bottom;
        const bot = document.querySelector('#reader .rd-bot').getBoundingClientRect().top;
        const vis = lines.filter((l) => l.x1 - l.x0 > 0.3 && r.top + l.t * r.height > top + 10 && r.top + l.b * r.height < bot - 10);
        const ln = vis[Math.floor(vis.length * 0.7)];
        return ln && { y: r.top + ((ln.t + ln.b) / 2) * r.height, xm: r.left + ((ln.x0 + ln.x1) / 2) * r.width, fy: (ln.t + ln.b) / 2 };
      }, P0);
      assert(l, 'no line of words on p. 14');
      const press = async () => {
        await a.mouse.move(l.xm, l.y);
        await a.mouse.down();
        await T(700);
        await a.waitForSelector('#rx-bar:not(.ctx) .rx-pic', { timeout: 4000 });
        await T(450); // the pop-in
      };
      await press();
      await a.mouse.up();
      await T(200);
      // the row: under every emoji, inside the card and the screen, 44px to the finger, no emoji cut or covered
      const g = await a.evaluate(() => {
        const bar = document.querySelector('#rx-bar');
        const R = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, h: b.height }; };
        const em = [...bar.querySelectorAll('.rx-i')].map(R);
        const pb = bar.querySelector('.rx-pic');
        const hit = (x, y) => { const e = document.elementFromPoint(x, y); return e && e.closest('.rx-i'); };
        return { bar: R(bar), pic: R(pb), em, txt: pb.textContent.trim(), last: bar.lastElementChild === pb, vw: innerWidth, vh: innerHeight,
          seen: [...bar.querySelectorAll('.rx-i')].every((b) => { const r = b.getBoundingClientRect(); return hit(r.left + r.width / 2, r.top + r.height / 2) === b; }) };
      });
      assert(g.txt === 'ضيف صورة هنا' && g.last, 'the row: ' + g.txt);
      assert(g.em.length === 10 && g.em.every((e) => e.b <= g.pic.t + 0.5), 'an emoji runs into the row: ' + JSON.stringify(g.em.map((e) => e.b)) + ' row ' + g.pic.t);
      assert(g.em.every((e) => e.l >= g.bar.l && e.r <= g.bar.r && e.t >= g.bar.t), 'an emoji cut by the card');
      assert(g.pic.l >= g.bar.l - 0.5 && g.pic.r <= g.bar.r + 0.5 && g.pic.b <= g.bar.b + 0.5 && g.pic.h >= 44, 'the row outside the card: ' + JSON.stringify(g.pic) + ' ' + JSON.stringify(g.bar));
      assert(g.bar.t >= 0 && g.bar.b <= g.vh && g.bar.l >= 0 && g.bar.r <= g.vw, 'the card off the screen');
      assert(g.seen, 'an emoji is covered');
      assert(g.bar.b < l.y - 10 || g.bar.t > l.y + 10, 'the card hides the line pressed');
      await pic(a, 'p-line-phone-bar-light');
      // a tap: «ضيف صورة» at that line
      await a.click('#rx-bar .rx-pic');
      await a.waitForSelector('.lib-sheet');
      assert(!(await a.$('#rx-bar:not(.out)')), 'the bar stayed open');
      const pill = await a.textContent('.lib-sheet .pt-pl span');
      assert(pill.includes(await num(a, P0)) && pill.includes('عند سطر'), 'pill: ' + pill);
      await closeAll(a);
      await T(300);
      // slide onto it without lifting, then let go: the same
      await press();
      const pr = await a.$eval('#rx-bar .rx-pic', (e) => { const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
      for (let i = 1; i <= 8; i++) await a.mouse.move(l.xm + ((pr.x - l.xm) * i) / 8, l.y + ((pr.y - l.y) * i) / 8);
      await T(100);
      assert((await a.$('#rx-bar .rx-pic.hov')) && !(await a.$('#rx-bar .rx-i.hov')), 'the row is not the one lit');
      await a.mouse.up();
      await a.waitForSelector('.lib-sheet');
      const rx = await a.evaluate((pg) => [...window.A.S.reacts.values()].filter((r) => r.page === pg).length, P0);
      assert(!rx, 'an emoji was picked');
      await closeAll(a);
      await a.evaluate(() => window.A.R.close());
      return `card ${Math.round(g.bar.b - g.bar.t)}px, row ${Math.round(g.pic.h)}px`;
    });

    await step('No console errors', async () => {
      const errs = [...(a.__errors || []), ...(b.__errors || [])].filter((e) => !/favicon|fonts|404|status of 4\d\d/.test(e));
      assert(!errs.length, errs.slice(0, 4).join('\n'));
    });
  } finally {
    await browser.close();
    await env.stop();
    fs.rmSync(TMP, { recursive: true, force: true });
    const fail = results.filter((r) => r === 'FAIL').length;
    console.log(`\n==== ${results.length - fail} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
