#!/usr/bin/env node
/*
 * R2 (round 49): pictures in «المجلس» and «صوري» (site/js/pics.js, supabase/migrations/20261204000000_pics.sql).
 * A tall infographic (a real PNG made here) shrunk to a long side of 4096 px and still readable; a camera JPEG with
 * EXIF (orientation + a GPS block) comes out upright with no EXIF; the tray (camera / gallery, a caption per picture,
 * 📍 with a range), 10 pictures a message (2×2 + «+6»), the stand-in text old apps print, the server's 30-a-day and
 * 200 MB caps (the fake runs the real storage policies), spoiler locks for a page and for a range (never fetched),
 * another member sees the pictures, the viewer, deleting a message and one picture (files and docs), the owner's
 * sweep of orphan files, V.deleteBook, and a private book's «صوري» (only its owner reads the files).
 *
 *   node tests/e2e/pics.js       (pictures in tests/e2e/shots/pics, or SHOTS_DIR)
 */
'use strict';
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'pics');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'naqra-pics-'));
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
// «المجلس» (round 50): one stream on the circle tab; a book's (or a portion's) messages under its filter, the box
// tagged with it. The thread's key: '_all-b<book>' or '_all-w<book><portion>'.
const tkey = (b, w) => (w && w !== 'gen' ? `_all-w${b}${w}` : `_all-b${b}`).replace(/[^a-z0-9_-]/gi, '');
const openTalk = async (p, bid, ch) => {
  await closeAll(p);
  await p.evaluate(([b, ch]) => window.A.V.openMajlis(b, ch), [bid, ch || 'gen']);
  await p.waitForSelector(`.seg-chat [data-send][data-key="${tkey(bid, ch)}"]`);
  await T(400);
};
const sql = (env, q, args) => env.fake.sql(q, args || []);
const objects = async (env, like) => (await sql(env, "select name, (metadata->>'size')::bigint as size from storage.objects where bucket_id = 'pics' and name like $1 order by name", [like])).map((r) => r.name);
// a condition checked from here (the server's tables), until it holds
async function waitFor(what, fn, timeout = 15000) {
  const t0 = Date.now();
  for (;;) {
    if (await fn()) return;
    if (Date.now() - t0 > timeout) throw new Error('timed out waiting for ' + what);
    await T(200);
  }
}
/* A flaky network on one phone (every query of the fake client is a POST to /rest/v1/__query):
   lose(body)  a docs upsert the server writes, whose answer never comes back (the connection drops)
   blind(q)    a docs read of one row (maybeSingle) that fails on the way
   Returns a function that puts the network back. */
async function net(pg, o) {
  const h = async (r) => {
    let q = null;
    try {
      q = JSON.parse(r.request().postData() || 'null');
    } catch (e) {}
    if (q && q.table === 'docs' && q.method === 'upsert' && o.lose && q.body && !Array.isArray(q.body) && o.lose(q.body)) {
      const res = await r.fetch(); // the server writes it…
      await res.body().catch(() => null);
      return r.abort('connectionreset'); // …and the connection drops before the phone hears so
    }
    if (q && q.table === 'docs' && q.method === 'select' && q.single === 'maybe' && o.blind && o.blind(q)) return r.abort();
    return r.fallback();
  };
  await pg.route('**/rest/v1/__query', h);
  return () => pg.unroute('**/rest/v1/__query', h);
}
// the viewer's ⋯ (R3) → «امسحها» (the confirm follows)
const viewerDel = async (p) => {
  await p.waitForSelector('.pxv.in .pxv-more:not([hidden])');
  await p.click('.pxv-more');
  await p.waitForSelector('.menu-sheet .mi.pxm-del');
  await p.click('.menu-sheet .mi.pxm-del');
};
// «＋ ضيف صورة» (R3): the add sheet from «صوري»'s tab, files from the gallery, then «ضيف»
const libAdd = async (p, files, opts = {}) => {
  await p.click('.pg-sheet [data-act="pic-add"]');
  await p.waitForSelector('.lib-sheet input[data-pic-in]:not([capture])', { state: 'attached' });
  await p.setInputFiles('.lib-sheet input[data-pic-in]:not([capture])', files);
  await p.waitForFunction((n) => { const t = document.querySelector('.lib-sheet .pic-tray'); return t && t.querySelectorAll('.pt-it').length === n && !t.querySelector('.pt-it.prep'); }, files.length, { timeout: 40000 });
  if (opts.check) await opts.check();
  await p.click('.lib-sheet [data-act="pic-lib-send"]');
};
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent.replace(/\s+/g, ' ').trim()).join(' | '));

/* Files made in the page (a real canvas): a tall PNG infographic, small PNGs, a JPEG with an EXIF block */
const makeFiles = (p) =>
  p.evaluate(async () => {
    const out = {};
    const b64 = async (blob) => {
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
      return btoa(s);
    };
    const blobOf = (c, type, q) => new Promise((r) => c.toBlob(r, type, q));
    // a tall infographic: 1620 × 5600, a title and 60 lines of Arabic and numbers
    {
      const c = document.createElement('canvas');
      c.width = 1620;
      c.height = 5600;
      const x = c.getContext('2d');
      x.fillStyle = '#fdf8ec';
      x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#2441a3';
      x.fillRect(0, 0, c.width, 260);
      x.fillStyle = '#fff';
      x.font = 'bold 96px sans-serif';
      x.textAlign = 'center';
      x.fillText('خريطة الكتاب', 810, 170);
      x.textAlign = 'right';
      for (let i = 0; i < 60; i++) {
        x.fillStyle = i % 2 ? '#1b1f2a' : '#7f5200';
        x.font = '44px sans-serif';
        x.fillText(`${i + 1} — الفصل ${i + 1}: سطر مكتوب بخط ٤٤ عشان يتقرا بعد التصغير`, 1560, 380 + i * 86);
        x.fillStyle = ['#c2421f', '#1a9a58', '#2441a3'][i % 3];
        x.fillRect(60, 340 + i * 86, 40, 40);
      }
      out.tall = await b64(await blobOf(c, 'image/png'));
    }
    // 11 small PNGs (each a different colour and number)
    out.small = [];
    for (let i = 0; i < 11; i++) {
      const c = document.createElement('canvas');
      c.width = 640;
      c.height = 480;
      const x = c.getContext('2d');
      x.fillStyle = `hsl(${i * 33} 60% 55%)`;
      x.fillRect(0, 0, 640, 480);
      x.fillStyle = '#fff';
      x.font = 'bold 200px sans-serif';
      x.textAlign = 'center';
      x.fillText(String(i + 1), 320, 310);
      out.small.push(await b64(await blobOf(c, 'image/png')));
    }
    // a very tall screenshot, 1080 × 12000 (past 4.5:1: the 4096 cap takes its short side under 900)
    {
      const c = document.createElement('canvas');
      c.width = 1080;
      c.height = 12000;
      const x = c.getContext('2d');
      x.fillStyle = '#f4f1ea';
      x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = '#1b1f2a';
      x.font = '40px sans-serif';
      x.textAlign = 'right';
      for (let i = 0; i < 200; i++) x.fillText(`${i + 1} — سطر في سكرين شوت طويلة`, 1040, 80 + i * 58);
      out.thin = await b64(await blobOf(c, 'image/png'));
    }
    // "camera" JPEGs, W × H as stored, EXIF orientation 6 (shown turned: H × W) and a GPS block: 800 × 400, and a big
    // one (4000 × 2000) that is decoded straight to its smaller size
    const exifJpeg = async (W, H) => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const x = c.getContext('2d');
      x.fillStyle = '#0e7c86';
      x.fillRect(0, 0, W, H);
      x.fillStyle = '#fff';
      x.font = `bold ${Math.round(H * 0.3)}px sans-serif`;
      x.fillText('UP →', W * 0.05, H * 0.62);
      const jpg = new Uint8Array(await (await blobOf(c, 'image/jpeg', 0.9)).arrayBuffer());
      const desc = 'SECRET-GPS-TAG\0';
      const t = new Uint8Array(84);
      const dv = new DataView(t.buffer);
      t.set([0x4d, 0x4d, 0, 42, 0, 0, 0, 8]);
      dv.setUint16(8, 3);
      const ent = (o, tag, type, count, val) => {
        dv.setUint16(o, tag);
        dv.setUint16(o + 2, type);
        dv.setUint32(o + 4, count);
        val(o + 8);
      };
      ent(10, 0x010e, 2, desc.length, (o) => dv.setUint32(o, 50));
      ent(22, 0x0112, 3, 1, (o) => dv.setUint16(o, 6));
      ent(34, 0x8825, 4, 1, (o) => dv.setUint32(o, 66));
      dv.setUint32(46, 0);
      for (let i = 0; i < desc.length; i++) t[50 + i] = desc.charCodeAt(i);
      dv.setUint16(66, 1);
      ent(68, 0x0001, 2, 2, (o) => (t[o] = 0x4e));
      dv.setUint32(80, 0);
      const head = [0xff, 0xe1, 0, 0, 0x45, 0x78, 0x69, 0x66, 0, 0];
      const app1 = new Uint8Array(head.length + t.length);
      app1.set(head);
      app1.set(t, head.length);
      new DataView(app1.buffer).setUint16(2, app1.length - 2);
      const all = new Uint8Array(jpg.length + app1.length);
      all.set(jpg.subarray(0, 2));
      all.set(app1, 2);
      all.set(jpg.subarray(2), 2 + app1.length);
      return b64(new Blob([all]));
    };
    out.exif = await exifJpeg(800, 400);
    out.exifBig = await exifJpeg(4000, 2000);
    return out;
  });
const write = (name, b64) => {
  const f = path.join(TMP, name);
  fs.writeFileSync(f, Buffer.from(b64, 'base64'));
  return f;
};

/* Take the box's tag off: its pill's ✕, or (the tag is the filter's own, so no pill: climb 52) the @ picker's «من غير ربط» */
const untag = async (p, key) => {
  const sel = `[data-send][data-key="${key}"]`;
  if (await p.isVisible(`${sel} .mj-draft [data-act="mj-untag"]`)) return p.click(`${sel} .mj-draft [data-act="mj-untag"]`);
  await p.click(`${sel} .mj-at`);
  await p.click(`${sel} .mj-pk [data-act="mj-untag"]`);
};
/* «المجلس»'s 📷: inside the box at its end (owner, 2026-12-06, as in WhatsApp) */
const camTile = async (p, key) => {
  const sel = `[data-send][data-key="${key}"]`;
  await p.click(`${sel} [data-act="pic-tray"]`);
};
// the tray of «عام» (or a portion's thread) on page p: open it if needed, then choose files from the gallery
const trayPick = async (p, key, files) => {
  if (!(await p.$(`.pic-tray[data-key="tray-${key}"]`))) await camTile(p, key);
  await p.waitForSelector(`.pic-tray[data-key="tray-${key}"] input[data-pic-in]:not([capture])`, { state: 'attached' });
  await p.setInputFiles(`.pic-tray[data-key="tray-${key}"] input[data-pic-in]:not([capture])`, files);
};
const trayReady = (p, key, n) => until(p, `${n} pictures ready in the tray`, ([k, n]) => {
  const t = document.querySelector(`.pic-tray[data-key="tray-${k}"]`);
  return t && t.querySelectorAll('.pt-it').length === n && !t.querySelector('.pt-it.prep');
}, [key, n], 40000);
const lastMsg = (p, bid) => p.evaluate((b) => {
  const m = window.A.S.msgs.filter((x) => x.b === b).slice(-1)[0];
  return m ? JSON.parse(JSON.stringify(m)) : null;
}, bid);

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bid, cid, key, files, ws, uidA, uidB;
  let rtDrop = null; // (message text) → true to drop that realtime message on its way to B
  try {
    await step('Owner and a member, a book with a plan (portions of 4 pages)', async () => {
      const A = await H.newUser(browser, env, 'pa@test.local', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      a = A.page;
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
      // B's realtime goes through here, so a step can drop an event (a blip that loses both an answer and its event)
      const ctxB = await H.newContext(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
      await ctxB.routeWebSocket(/\/realtime\/v1\/websocket/, (wr) => {
        const server = wr.connectToServer();
        wr.onMessage((m) => server.send(m));
        server.onMessage((m) => {
          if (rtDrop && rtDrop(String(m))) return;
          wr.send(m);
        });
      });
      const B = await H.newUser(browser, env, 'pb@test.local', { context: ctxB, url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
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
      key = tkey(bid);
      const f = await makeFiles(a);
      files = { tall: write('map.png', f.tall), thin: write('long.png', f.thin), exif: write('camera.jpg', f.exif), exifBig: write('camera-big.jpg', f.exifBig), small: f.small.map((x, i) => write(`p${i + 1}.png`, x)) };
      await closeAll(a);
      await closeAll(b);
      return `${ws.length} portions; tall PNG ${Math.round(fs.statSync(files.tall).size / 1024)} KB`;
    });

    let shrunk;
    await step('Shrinking: the tall infographic is scaled to a long side of 4096 px (one file), short side ≥ 1100, ≤ 900 KB, still readable', async () => {
      shrunk = await a.evaluate(async (b64s) => {
        const bin = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
        const r = await window.A.Pics.shrink(new File([bin(b64s.tall)], 'map.png', { type: 'image/png' }));
        // readability: the words' strokes survive (dark pixels in a line's band, not a blur)
        const bm = await createImageBitmap(r.blob);
        const c = document.createElement('canvas');
        c.width = bm.width;
        c.height = bm.height;
        const x = c.getContext('2d');
        x.drawImage(bm, 0, 0);
        const y = Math.round((380 - 22) * (bm.height / 5600));
        const row = x.getImageData(0, y, bm.width, Math.max(2, Math.round(30 * bm.height / 5600))).data;
        let dark = 0;
        for (let i = 0; i < row.length; i += 4) if (row[i] + row[i + 1] + row[i + 2] < 200) dark++;
        return { w: r.w, h: r.h, kb: r.kb, type: r.type, thin: r.thin, tkb: r.tkb, tw: (await createImageBitmap(r.tb)).width, th: (await createImageBitmap(r.tb)).height, dark };
      }, { tall: fs.readFileSync(files.tall).toString('base64') });
      assert(shrunk.h === 4096 && shrunk.w >= 1100 && shrunk.w <= 1620, 'size: ' + JSON.stringify(shrunk));
      assert(Math.abs(shrunk.w / shrunk.h - 1620 / 5600) < 0.01, 'shape kept: ' + JSON.stringify(shrunk));
      assert(shrunk.kb <= 900 && !shrunk.thin, 'kb/thin: ' + JSON.stringify(shrunk));
      assert(/webp|jpeg/.test(shrunk.type), 'type: ' + shrunk.type);
      assert(shrunk.dark > 200, 'the words in the first line are gone: ' + shrunk.dark);
      // the thumbnail keeps the width and is cut from the top at 4:5 (480 px on its long side)
      assert(shrunk.th === 480 && Math.abs(shrunk.tw - 384) <= 1, 'thumbnail: ' + shrunk.tw + '×' + shrunk.th);
      return `${shrunk.w}×${shrunk.h} ${shrunk.kb} KB ${shrunk.type}, thumb ${shrunk.tw}×${shrunk.th} ${shrunk.tkb} KB`;
    });

    await step('A camera JPEG with EXIF: turned upright (orientation applied) and no EXIF (no GPS, no description) in the file', async () => {
      const r = await a.evaluate(async (b64) => {
        const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const has = (u, s) => {
          const t = new TextDecoder('latin1').decode(u);
          return t.includes(s);
        };
        const x = await window.A.Pics.shrink(new File([bin], 'camera.jpg', { type: 'image/jpeg' }));
        const out = new Uint8Array(await x.blob.arrayBuffer());
        const th = new Uint8Array(await x.tb.arrayBuffer());
        return { w: x.w, h: x.h, inSrc: has(bin, 'SECRET-GPS-TAG') && has(bin, 'Exif'), secret: has(out, 'SECRET-GPS-TAG') || has(th, 'SECRET-GPS-TAG'), exif: has(out, 'Exif\0') || has(th, 'Exif\0') };
      }, fs.readFileSync(files.exif).toString('base64'));
      assert(r.inSrc, 'the fixture has no EXIF');
      assert(r.w === 400 && r.h === 800, 'not upright: ' + r.w + '×' + r.h);
      assert(!r.secret && !r.exif, 'EXIF left in the file: ' + JSON.stringify(r));
      // a big camera photo (4000 × 2000 stored, turned by its EXIF) is decoded straight to 1620 × 3240, upright
      const big = await a.evaluate(async (b64) => {
        const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const x = await window.A.Pics.shrink(new File([bin], 'camera-big.jpg', { type: 'image/jpeg' }));
        return { w: x.w, h: x.h, thin: x.thin };
      }, fs.readFileSync(files.exifBig).toString('base64'));
      assert(Math.abs(big.w - 1620) <= 1 && Math.abs(big.h - 3240) <= 2 && !big.thin, 'big photo: ' + JSON.stringify(big));
      return `${r.w}×${r.h}, no EXIF; big ${big.w}×${big.h}`;
    });

    await step('A very tall picture (1080 × 12000): one file 4096 tall, its short side under 900, so the tray says to cut it in two; a picture taken out while still shrinking is dropped', async () => {
      const r = await a.evaluate(async (b64) => {
        const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        const x = await window.A.Pics.shrink(new File([bin], 'long.png', { type: 'image/png' }));
        return { w: x.w, h: x.h, thin: x.thin, kb: x.kb };
      }, fs.readFileSync(files.thin).toString('base64'));
      assert(r.h === 4096 && r.w < 900 && Math.abs(r.w / r.h - 1080 / 12000) < 0.01 && r.thin, 'tall: ' + JSON.stringify(r));
      await openTalk(a, bid, 'gen');
      await trayPick(a, key, [files.thin]);
      await trayReady(a, key, 1);
      const line = await a.textContent('.pic-tray .pt-thin');
      assert(/قصّها جزئين/.test(line), 'tray line: ' + line);
      await a.click('.pic-tray .pt-it .pt-x');
      await until(a, 'tray empty', (k) => !document.querySelector(`.pic-tray[data-key="tray-${k}"] .pt-it`), key);
      // two chosen; the first taken out while it is still being shrunk
      await trayPick(a, key, [files.thin, files.small[0]]);
      await a.waitForSelector('.pic-tray .pt-it.prep');
      const wasPrep = await a.evaluate(() => !!document.querySelector('.pic-tray .pt-it:first-of-type.prep'));
      await a.click('.pic-tray .pt-it:first-of-type .pt-x');
      await trayReady(a, key, 1);
      await T(1500);
      const left = await a.evaluate(() => document.querySelectorAll('.pic-tray .pt-it').length);
      assert(left === 1 && !(await a.$('.pic-tray .pt-thin')), 'tray after taking one out: ' + left);
      await a.click('.pic-tray .pt-it .pt-x');
      await until(a, 'tray empty', (k) => !document.querySelector(`.pic-tray[data-key="tray-${k}"] .pt-it`), key);
      // close the empty tray (📷 again)
      await camTile(a, key);
      await until(a, 'tray closed', (k) => !document.querySelector(`.pic-tray[data-key="tray-${k}"]`), key);
      await closeAll(a);
      if (!wasPrep) return `${r.w}×${r.h} (${r.kb} KB), the line shows (the removed one had finished shrinking)`;
      return `${r.w}×${r.h} (${r.kb} KB), the line shows`;
    });

    await step('The tray: 📷 opens camera + gallery tiles; 2 pictures; a caption on one; 📍 «من ورد … لورد …» (3–5); sent with words', async () => {
      await openTalk(a, bid, 'gen');
      await camTile(a, key);
      await a.waitForSelector(`.pic-tray[data-key="tray-${key}"]`);
      const cam = await a.$eval(`.pic-tray input[capture]`, (e) => ({ cap: e.getAttribute('capture'), multi: e.multiple, acc: e.accept }));
      const gal = await a.$eval(`.pic-tray input[data-pic-in]:not([capture])`, (e) => ({ multi: e.multiple, acc: e.accept }));
      assert(cam.cap === 'environment' && !cam.multi && gal.multi && /image/.test(gal.acc), 'inputs: ' + JSON.stringify({ cam, gal }));
      await trayPick(a, key, [files.tall, files.exif]);
      await trayReady(a, key, 2);
      // a caption on the first
      await a.click(`.pic-tray .pt-it:first-of-type [data-act="pic-cap"]`);
      await a.waitForSelector('#pcf-t');
      await a.fill('#pcf-t', 'خريطة الفصول كلها');
      await a.click('.pic-capf .btn');
      await T(400);
      // the place: portions 3 to 5
      await a.click('.pic-tray [data-act="pic-place"]');
      await a.waitForSelector('.plk');
      await a.click('.plk [data-plk="ww"]');
      await a.selectOption('#plk-wa', ws[2].id);
      await a.selectOption('#plk-wb', ws[4].id);
      await T(200);
      const note = await a.textContent('.plk-note');
      assert(new RegExp(`ص ${await a.evaluate((n) => window.A.L.num(n), ws[2].from)}`).test(note), 'note: ' + note);
      await pic(a, 'r2-place-phone-light');
      await a.click('[data-plk-ok]');
      await T(400);
      const pill = (await a.textContent('.pic-tray .pt-pl')).replace(/\s+/g, ' ').trim();
      assert(/الأوراد ٣–٥/.test(pill), 'pill: ' + pill);
      await a.fill(`#in-${key}`, 'دي خريطة الكتاب والصورة اللي صورتها');
      await a.evaluate(() => document.querySelector('.pic-tray').scrollIntoView({ block: 'center' }));
      await T(300);
      await pic(a, 'r2-tray-phone-light');
      await a.click(`[data-send][data-key="${key}"] button.btn`);
      await until(a, 'sent', ([b, k]) => { const m = window.A.S.msgs.filter((x) => x.b === b).slice(-1)[0]; return m && m.pics && m.pics.length === 2 && !document.querySelector(`.pic-tray[data-key="tray-${k}"]`); }, [bid, key], 40000);
      const m = await lastMsg(a, bid);
      assert(m.text === 'دي خريطة الكتاب والصورة اللي صورتها' && !m.pt, 'message: ' + JSON.stringify(m));
      const docs = await a.evaluate((ids) => ids.map((id) => JSON.parse(JSON.stringify(window.A.S.pics.get(id)))), m.pics);
      assert(docs.every((d) => d.msg === m.id && d.by === uidA && d.pl.k === 'r' && d.pl.from === ws[2].from && d.pl.to === ws[4].to && d.pl.of && d.pl.of.w.length === 2), 'docs: ' + JSON.stringify(docs));
      assert(docs[0].cap === 'خريطة الفصول كلها' && !docs[1].cap, 'captions: ' + JSON.stringify(docs.map((d) => d.cap)));
      const objs = await objects(env, `${cid}/${bid}/${uidA}/%`);
      assert(objs.length === 4 && docs.every((d) => objs.includes(d.path) && objs.includes(d.th)), 'files: ' + objs.join(', '));
      // the server's copy of the camera picture: upright size recorded, no EXIF in the bytes
      assert(docs[1].w === 400 && docs[1].h === 800, 'camera size: ' + docs[1].w + '×' + docs[1].h);
      await a.waitForSelector(`#msgs-${key} .msg:last-child .pgrid.g2 .ptile img[src]`);
      return `${objs.length} files, place «${pill}»`;
    });

    await step('The member sees the pictures (bytes downloaded once, kept in IndexedDB); the caption is on the picture only, never in the message text', async () => {
      await b.evaluate((b) => window.A.D.saveProg(b, () => ({ last: 40 })), bid); // B is past everything here
      await openTalk(b, bid, 'gen');
      await b.waitForSelector(`#msgs-${key} .msg:last-child .pgrid .ptile img`);
      await until(b, 'images loaded', (k) => [...document.querySelectorAll(`#msgs-${k} .msg:last-child .pgrid img`)].every((i) => i.complete && i.naturalWidth > 0), key);
      const kept = await b.evaluate(() => Object.keys(window.A.U.store.get('picIx', {})).length);
      // a redraw keeps the same src (no blank)
      const s0 = await b.$eval(`#msgs-${key} .msg:last-child .pgrid img`, (e) => e.src);
      await b.evaluate(() => window.A.V.render());
      const s1 = await b.$eval(`#msgs-${key} .msg:last-child .pgrid img`, (e) => e.src);
      assert(s0 === s1 && /^blob:/.test(s0), 'src changed on redraw: ' + s0 + ' → ' + s1);
      const m = await lastMsg(b, bid);
      assert(!/خريطة الفصول/.test(m.text), 'caption in the message text');
      return `kept ${kept} paths on B's phone`;
    });

    await step('The viewer: full screen, the full file, «٢ من ٢» swipe/next, share + save (web), close with Esc', async () => {
      await b.click(`#msgs-${key} .msg:last-child .pgrid .ptile:first-child`);
      await b.waitForSelector('.pxv.in');
      await until(b, 'the full picture', () => { const i = document.querySelector('.pxv-img'); return i && i.complete && i.naturalHeight > 1000; });
      const t = await b.evaluate(() => ({ n: document.querySelector('.pxv-n').textContent, cap: document.querySelector('.pxv-cap').textContent, save: !!document.querySelector('.pxv-save'), share: !!document.querySelector('.pxv-share'), del: window.A.Pics.canDel(window.A.Pics.get(document.querySelector('.pxv-img').dataset.p)) }));
      assert(t.cap === 'خريطة الفصول كلها' && t.save && t.share && !t.del, 'viewer: ' + JSON.stringify(t));
      await T(400);
      await pic(b, 'r2-viewer-phone-light');
      await b.click('.pxv-next');
      await until(b, 'the second', () => /٢ من ٢/.test(document.querySelector('.pxv-n').textContent));
      await b.keyboard.press('Escape');
      await until(b, 'closed', () => !document.querySelector('.pxv'));
      // memory: only thumbnails keep an object URL (the viewer's full picture was its own, revoked on close)
      const urls = await b.evaluate(() => window.A.Pics._urls());
      assert(urls.length && urls.every((p) => /_t\.\w+$/.test(p)), 'full pictures kept as object URLs: ' + urls.join(', '));
      const mine = await a.evaluate(() => window.A.Pics._urls());
      assert(mine.every((p) => /_t\.\w+$/.test(p)), 'the sender keeps full pictures as object URLs: ' + mine.join(', '));
      // the cache full: the thumbnails on screen lose their bytes in IndexedDB but keep their object URLs (they'd go
      // blank on the next redraw otherwise)
      const keepOn = await b.evaluate(async () => {
        const P = window.A.Pics;
        const shown = [...new Set([...document.querySelectorAll('img[data-pic]')].filter((i) => (i.getAttribute('src') || '').startsWith('blob:')).map((i) => i.dataset.pic))];
        P._limit(1);
        await P._keep('test/evict-all.bin', new ArrayBuffer(16), 'application/octet-stream');
        P._limit(0);
        window.A.V.render();
        await new Promise((r) => setTimeout(r, 600));
        const urls = P._urls();
        const imgs = [...document.querySelectorAll('img[data-pic]')].filter((i) => shown.includes(i.dataset.pic));
        return { shown: shown.length, lost: shown.filter((p) => !urls.includes(p)), blank: imgs.filter((i) => !(i.getAttribute('src') || '').startsWith('blob:') || !i.complete || !i.naturalWidth).map((i) => i.dataset.pic) };
      });
      assert(keepOn.shown > 0 && !keepOn.lost.length && !keepOn.blank.length,'on-screen thumbnails after the cache evicted them: ' + JSON.stringify(keepOn));
      return t.n;
    });

    await step('10 pictures a message: 11 chosen → 10 kept (a note says so); sent with no words → stand-in text «📷 …» + pt for old apps, hidden here; 2×2 with «+٦»', async () => {
      await openTalk(a, bid, 'gen');
      await trayPick(a, key, files.small);
      await trayReady(a, key, 10);
      const n = await a.$$eval('.pic-tray .pt-it', (e) => e.length);
      assert(n === 10, 'tray: ' + n);
      assert(!(await a.$('.pic-tray .pt-src:not(.off) input')), 'more can be added past 10');
      await a.click(`[data-send][data-key="${key}"] button.btn`);
      await until(a, 'sent', (b) => { const m = window.A.S.msgs.filter((x) => x.b === b).slice(-1)[0]; return m && m.pics && m.pics.length === 10; }, bid, 60000);
      const m = await lastMsg(a, bid);
      assert(m.pt === 1 && /^📷 /.test(m.text) && /١٠ صور/.test(m.text), 'stand-in: ' + JSON.stringify(m.text) + ' pt ' + m.pt);
      await b.waitForSelector(`#msgs-${key} .msg[data-mid="${m.id}"] .pgrid.g4`);
      const look = await b.$eval(`#msgs-${key} .msg[data-mid="${m.id}"]`, (e) => ({ tiles: e.querySelectorAll('.ptile').length, more: (e.querySelector('.pmore') || {}).textContent, p: [...e.querySelectorAll('.bub > p')].map((x) => x.textContent) }));
      assert(look.tiles === 4 && look.more === '+٦' && !look.p.some((t) => /📷/.test(t)), 'bubble: ' + JSON.stringify(look));
      // an old app prints the message's text: the stand-in, no caption
      return `old apps print «${m.text}»`;
    });

    await step('A reply quoting a picture message shows «📷 …» (not empty); the member\'s reply notification text has no caption', async () => {
      const m = await lastMsg(b, bid);
      await b.evaluate(([mid, k]) => {
        window.A.V.replyTo = { key: k, mid };
        window.A.V.render();
      }, [m.id, tkey(bid)]);
      await b.waitForSelector('.replying');
      const r = await b.textContent('.replying');
      assert(/📷/.test(r), 'replying: ' + r);
      await b.click('[data-act="cancel-reply"]');
    });

    await step('Pictures of a bubble with 1, 3 and 10, light and dark (phone), a laptop, a phone sideways', async () => {
      // one picture (a page) and three (the whole book), sent by B
      await openTalk(b, bid, 'gen');
      await trayPick(b, key, [files.small[0]]);
      await trayReady(b, key, 1);
      await b.fill(`#in-${key}`, 'صورة واحدة بس');
      await b.click(`[data-send][data-key="${key}"] button.btn`);
      await until(b, 'sent 1', (b) => (window.A.S.msgs.filter((x) => x.b === b).slice(-1)[0].pics || []).length === 1, bid, 30000);
      await trayPick(b, key, files.small.slice(1, 4));
      await trayReady(b, key, 3);
      await b.click(`[data-send][data-key="${key}"] button.btn`);
      await until(b, 'sent 3', (b) => (window.A.S.msgs.filter((x) => x.b === b).slice(-1)[0].pics || []).length === 3, bid, 30000);
      await until(a, 'A has them', (b) => (window.A.S.msgs.filter((x) => x.b === b).slice(-1)[0].pics || []).length === 3, bid);
      await openTalk(a, bid, 'gen');
      const ids = await a.evaluate((b) => window.A.S.msgs.filter((x) => x.b === b && x.pics).map((x) => [x.id, x.pics.length]), bid);
      const want = { 1: ids.find((x) => x[1] === 1)[0], 3: ids.find((x) => x[1] === 3)[0], 10: ids.find((x) => x[1] === 10)[0] };
      for (const t of ['light', 'dark']) {
        await setTheme(a, t);
        for (const n of [1, 3, 10]) {
          await a.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), want[n]);
          await until(a, 'loaded', (id) => [...document.querySelectorAll(`.msg[data-mid="${id}"] .pgrid img`)].every((i) => i.complete && i.naturalWidth > 0), want[n]);
          await T(250);
          await pic(a, `r2-bubble${n}-phone-${t}`);
        }
      }
      await setTheme(a, 'light');
      // laptop
      await a.setViewportSize({ width: 1280, height: 800 });
      await T(700);
      await a.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), want[10]);
      await T(400);
      await pic(a, 'r2-bubbles-laptop-light');
      // sideways phone
      await a.setViewportSize({ width: 844, height: 390 });
      await T(700);
      await a.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), want[3]);
      await T(400);
      await pic(a, 'r2-bubbles-land-light');
      await a.setViewportSize({ width: 390, height: 844 });
      await T(500);
    });

    await step('Spoilers: a picture on ص ٣٠ and one on the portions 6–8 range are locked tiles for a member at ص ١٠ (no caption, never fetched); a range unlocks at its first page', async () => {
      await b.evaluate((b) => window.A.D.saveProg(b, () => ({ last: 10, seen: [[1, 10]], done: {} })), bid);
      await until(b, 'reach 10', (b) => window.A.D.reach(b) === 10, bid);
      await openTalk(a, bid, 'gen');
      // ص ٣٠
      await trayPick(a, key, [files.small[5]]);
      await trayReady(a, key, 1);
      await a.click(`.pic-tray .pt-it [data-act="pic-cap"]`);
      await a.waitForSelector('#pcf-t');
      await a.fill('#pcf-t', 'سر النهاية في ص ٣٠');
      await a.click('.pic-capf .btn');
      await T(300);
      await a.click('.pic-tray [data-act="pic-place"]');
      await a.waitForSelector('.plk');
      await a.click('.plk [data-plk="p"]');
      await a.fill('#plk-p', '30');
      await a.click('[data-plk-ok]');
      await T(300);
      await a.click(`[data-send][data-key="${key}"] button.btn`);
      await until(a, 'sent p30', (b) => { const m = window.A.S.msgs.filter((x) => x.b === b).slice(-1)[0]; return m.pics && window.A.S.pics.get(m.pics[0]) && window.A.S.pics.get(m.pics[0]).pl.k === 'p'; }, bid, 30000);
      const pageMsg = (await lastMsg(a, bid)).id;
      // portions 6–8
      await trayPick(a, key, [files.small[6]]);
      await trayReady(a, key, 1);
      await a.click('.pic-tray [data-act="pic-place"]');
      await a.waitForSelector('.plk');
      await a.click('.plk [data-plk="ww"]');
      await a.selectOption('#plk-wa', ws[5].id);
      await a.selectOption('#plk-wb', ws[7].id);
      await a.click('[data-plk-ok]');
      await T(300);
      await a.click(`[data-send][data-key="${key}"] button.btn`);
      await until(a, 'sent range', (b) => { const m = window.A.S.msgs.filter((x) => x.b === b).slice(-1)[0]; const p = m.pics && window.A.S.pics.get(m.pics[0]); return p && p.pl.k === 'r'; }, bid, 30000);
      const rangeMsg = (await lastMsg(a, bid)).id;
      const rangePath = await a.evaluate((id) => { const m = window.A.S.msgs.find((x) => x.id === id); return window.A.S.pics.get(m.pics[0]).path; }, rangeMsg);
      // B: both locked, no <img>, no caption
      await until(b, 'both arrived', ([x, y]) => window.A.S.msgs.some((m) => m.id === x) && window.A.S.msgs.some((m) => m.id === y), [pageMsg, rangeMsg]);
      await openTalk(b, bid, 'gen');
      for (const id of [pageMsg, rangeMsg]) {
        await b.waitForSelector(`.msg[data-mid="${id}"] .ptile.lock`);
        const t = await b.$eval(`.msg[data-mid="${id}"]`, (e) => ({ img: !!e.querySelector('.pgrid img'), txt: e.textContent }));
        assert(!t.img && !/سر النهاية/.test(t.txt) && /🔒/.test(t.txt), 'not locked: ' + JSON.stringify(t));
      }
      const fetched = await b.evaluate((p) => !!window.A.Pics.url(p) || Object.keys(window.A.U.store.get('picIx', {})).includes(p), rangePath);
      assert(!fetched, 'a locked picture was fetched');
      await b.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), pageMsg);
      await T(300);
      await pic(b, 'r2-locked-phone-light');
      await setTheme(b, 'dark');
      await pic(b, 'r2-locked-phone-dark');
      await setTheme(b, 'light');
      // the range unlocks at its first page (portion 6's start), the page picture still waits for ص ٣٠
      await b.evaluate(([b, p]) => window.A.D.saveProg(b, () => ({ last: p })), [bid, ws[5].from]);
      await until(b, 'range open', (id) => !!document.querySelector(`.msg[data-mid="${id}"] .pgrid img`), rangeMsg);
      assert(await b.$(`.msg[data-mid="${pageMsg}"] .ptile.lock`), 'the page picture opened too early');
      // «من غير حرق» off: everything shows
      await b.evaluate(() => { window.A.U.store.set('noSpoil', false); window.A.V.render(); });
      await until(b, 'page open', (id) => !!document.querySelector(`.msg[data-mid="${id}"] .pgrid img`), pageMsg);
      await b.evaluate(() => { window.A.U.store.set('noSpoil', true); window.A.V.render(); });
      return 'page + range locked, range opened at ص ' + ws[5].from;
    });

    await step('Spoilers inside a future portion\'s own «مجلس الورد»: a picture placed there by default (that portion) is locked for a member who hasn\'t reached it, even in that thread (round 50: the whole message is a locked bubble)', async () => {
      const w = ws[ws.length - 1];
      const k2 = tkey(bid, w.id);
      await openTalk(a, bid, w.id);
      await trayPick(a, k2, [files.small[4]]);
      await trayReady(a, k2, 1);
      const pill = (await a.textContent(`.pic-tray[data-key="tray-${k2}"] .pt-pl`)).replace(/\s+/g, ' ');
      await a.click(`[data-send][data-key="${k2}"] button.btn`);
      await until(a, 'sent', ([b, ch]) => { const m = window.A.S.msgs.filter((x) => x.b === b && x.ch === ch).slice(-1)[0]; return m && m.pics && window.A.S.pics.get(m.pics[0]); }, [bid, w.id], 30000);
      const m = await a.evaluate(([b, ch]) => JSON.parse(JSON.stringify(window.A.S.msgs.filter((x) => x.b === b && x.ch === ch).slice(-1)[0])), [bid, w.id]);
      const pl = await a.evaluate((id) => window.A.S.pics.get(id).pl, m.pics[0]);
      assert(pl.k === 'w' && pl.wid === w.id && pl.from === w.from, 'default place: ' + JSON.stringify(pl));
      const reach = await b.evaluate((b) => window.A.D.reach(b), bid);
      assert(reach < w.from, 'B already reached it: ' + reach);
      await until(b, 'arrived', (id) => window.A.S.msgs.some((x) => x.id === id), m.id);
      assert(m.ref && m.ref.b === bid && m.ref.w === w.id, 'the tag: ' + JSON.stringify(m.ref));
      await openTalk(b, bid, w.id);
      await b.waitForSelector(`.msg.locked[data-mid="${m.id}"] .mj-lock`);
      const t = await b.$eval(`.msg[data-mid="${m.id}"]`, (e) => ({ img: !!e.querySelector('.pgrid img, .ptile') }));
      assert(!t.img, 'a picture in the locked message');
      return `«${pill.trim()}», locked for B at ص ${reach}`;
    });

    await step('A thumbnail that failed (offline) loads again when the phone is back online', async () => {
      await openTalk(b, bid, 'gen');
      const m = await b.evaluate((b) => JSON.parse(JSON.stringify(window.A.S.msgs.filter((x) => x.b === b && x.pics && x.pics.length === 1)[0])), bid);
      const th = await b.evaluate((id) => window.A.S.pics.get(id).th, m.pics[0]);
      const errs0 = (b.__errors || []).length;
      await b.route('**/storage/v1/object/**', (r) => r.abort());
      await b.evaluate((th) => window.A.Pics.forget([th]), th);
      await T(300);
      await b.evaluate(() => window.A.V.render());
      await b.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), m.id);
      await until(b, 'the tile failed', (id) => !!document.querySelector(`.msg[data-mid="${id}"] .ptile.fail`), m.id, 15000);
      await b.unroute('**/storage/v1/object/**');
      await b.evaluate(() => window.dispatchEvent(new Event('online')));
      await until(b, 'loaded again', (id) => { const t = document.querySelector(`.msg[data-mid="${id}"] .ptile`); const i = t && t.querySelector('img'); return t && !t.classList.contains('fail') && i && i.complete && i.naturalWidth > 0; }, m.id, 15000);
      if (b.__errors) b.__errors.length = errs0; // the aborted requests above
      return 'failed, then loaded on «online»';
    });

    await step('A lost answer: the message went in but its answer was lost → kept, and shown in the sender\'s chat; a picture doc\'s answer lost → that doc is taken back too; can\'t ask the server → nothing deleted; a message that really didn\'t go in → its files and docs are taken back', async () => {
      await openTalk(b, bid, 'gen');
      const count = async () => ({
        files: (await objects(env, `${cid}/${bid}/${uidB}/%`)).length,
        docs: (await sql(env, "select count(*)::int as n from public.docs where col = 'pics' and not deleted and data->>'by' = $1", [uidB]))[0].n,
      });
      const errs0 = (b.__errors || []).length;
      const isMsg = (x) => x.col === 'msgs' && !x.deleted;
      const clearToasts = (pg) => pg.evaluate(() => { const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
      // 1. the server writes the message, its answer is lost on the way back (the phone took its copy back): the server
      //    is asked, says it's there, and the message shows in the sender's own chat (no realtime needed)
      const c0 = await count();
      rtDrop = (m) => m.includes('الرد ضاع في السكة'); // realtime misses it too
      let off = await net(b, { lose: isMsg });
      await trayPick(b, key, [files.small[9]]);
      await trayReady(b, key, 1);
      await b.fill(`#in-${key}`, 'الرد ضاع في السكة');
      await b.click(`[data-send][data-key="${key}"] button.btn`);
      await until(b, 'tray emptied', (k) => !document.querySelector(`.pic-tray[data-key="tray-${k}"] .pt-it`), key, 30000);
      await off();
      const sent = await sql(env, "select id, data from public.docs where col = 'msgs' and not deleted and data->>'text' = 'الرد ضاع في السكة'");
      const c1 = await count();
      assert(sent.length === 1 && sent[0].data.pics.length === 1, 'the message: ' + JSON.stringify(sent));
      assert(c1.files === c0.files + 2 && c1.docs === c0.docs + 1, `kept: ${JSON.stringify([c0, c1])}`);
      await until(b, 'the message in the sender\'s chat', (id) => !!document.querySelector(`.msg[data-mid="${id}"]`) && window.A.S.msgs.some((m) => m.id === id), sent[0].id, 10000);
      await T(1500);
      assert(await b.$(`.msg[data-mid="${sent[0].id}"]`), 'the message left the sender\'s chat');
      rtDrop = null;
      // 2. a picture's doc goes in but its answer is lost: everything of that send is taken back, that doc too
      await clearToasts(b);
      off = await net(b, { lose: (x) => x.col === 'pics' && !x.deleted });
      await trayPick(b, key, [files.small[10]]);
      await trayReady(b, key, 1);
      await b.click(`[data-send][data-key="${key}"] button.btn`);
      await until(b, 'the error toast', () => /مااتبعتتش|مش متاحة دلوقتي/.test(document.getElementById('toasts').textContent), null, 30000);
      await off();
      await waitFor('taken back', async () => { const c = await count(); return c.files === c1.files && c.docs === c1.docs; }, 8000).catch(async () => {
        throw new Error('a lost picture doc stayed: ' + JSON.stringify([c1, await count()]));
      });
      assert((await b.$$eval('.pic-tray .pt-it', (e) => e.length)) === 1, 'the tray emptied after a failure');
      // 3. the message's answer is lost and the server can't be asked: nothing is deleted, the tray stays, a toast says so
      await clearToasts(b);
      off = await net(b, { lose: isMsg, blind: (q) => (q.filters || []).some((f) => f.column === 'col' && f.value === 'msgs') });
      await b.click(`[data-send][data-key="${key}"] button.btn`);
      await until(b, 'the not-sure toast', () => /مش متأكد إن الصور اتبعتت/.test(document.getElementById('toasts').textContent), null, 30000);
      await off();
      const c1b = await count();
      assert(c1b.files === c1.files + 2 && c1b.docs === c1.docs + 1, `nothing deleted when the phone can't tell: ${JSON.stringify([c1, c1b])}`);
      assert((await b.$$eval('.pic-tray .pt-it', (e) => e.length)) === 1, 'the tray emptied though the phone couldn\'t tell');
      await b.click('.pic-tray .pt-it .pt-x');
      await camTile(b, key);
      if (b.__errors) b.__errors.length = errs0; // the 503s and aborted reads above
      // 4. the message write really fails (before it reaches the server) → files and docs go back, the tray stays
      await clearToasts(b);
      await b.evaluate(() => {
        const D = window.A.D;
        D.__set = D.set;
        D.set = async (p, body) => {
          if (p.startsWith('msgs/')) throw Object.assign(new Error('refused'), { code: 'upstream_error' });
          return D.__set(p, body);
        };
      });
      await trayPick(b, key, [files.small[10]]);
      await trayReady(b, key, 1);
      await b.click(`[data-send][data-key="${key}"] button.btn`);
      await until(b, 'the error toast', () => /مااتبعتتش/.test(document.getElementById('toasts').textContent), null, 30000);
      await b.evaluate(() => (window.A.D.set = window.A.D.__set));
      await T(1500);
      const c2 = await count();
      assert(c2.files === c1b.files && c2.docs === c1b.docs, `taken back: ${JSON.stringify([c1b, c2])}`);
      assert((await b.$$eval('.pic-tray .pt-it', (e) => e.length)) === 1, 'the tray emptied after a real failure');
      await b.click('.pic-tray .pt-it .pt-x');
      await camTile(b, key);
      return `kept ${c1.files - c0.files} files on a lost answer; took back on a real failure`;
    });

    await step('Editing a picture message: the words can be emptied (the stand-in comes back for old apps); 📍 with one portion or none doesn\'t break', async () => {
      await openTalk(a, bid, 'gen');
      const m = await a.evaluate((b) => JSON.parse(JSON.stringify(window.A.S.msgs.filter((x) => x.b === b && x.pics && x.by === window.A.S.me && x.text === 'دي خريطة الكتاب والصورة اللي صورتها')[0])), bid);
      await a.evaluate((id) => window.A.V.actions['msg-menu']({ dataset: { mid: id } }), m.id);
      await a.waitForSelector('.menu-sheet .mi');
      await a.click('.menu-sheet .mi:has-text("عدّل")');
      await a.waitForSelector('#et-text');
      await a.fill('#et-text', '');
      await a.click('[data-edit-text] .row-btns.end > .btn:last-child');
      await until(a, 'stand-in back', (id) => { const x = window.A.S.msgs.find((y) => y.id === id); return x && x.pt === 1 && /^📷 /.test(x.text); }, m.id, 10000);
      const p = await a.$eval(`.msg[data-mid="${m.id}"] .bub`, (e) => [...e.querySelectorAll(':scope > p')].map((x) => x.textContent).join('|'));
      assert(!/📷/.test(p), 'the stand-in shows: ' + p);
      // the place picker on a book with one portion (in memory only), with a place of a range of portions
      const r = await a.evaluate((b) => {
        const book = window.A.S.books.get(b);
        const keep = book.wirds;
        book.wirds = keep.slice(0, 1);
        try {
          window.A.Pics.placeSheet(b, 'gen', { k: 'r', from: 5, to: 12, of: { w: [keep[1].id, keep[2].id] } }, () => {});
          return { ok: true, on: (document.querySelector('.plk-o.on') || {}).dataset };
        } catch (e) {
          return { ok: false, e: String(e) };
        } finally {
          book.wirds = keep;
        }
      }, bid);
      await T(300);
      const on = await a.evaluate(() => (document.querySelector('.plk-o.on') || {}).dataset && document.querySelector('.plk-o.on').dataset.k);
      assert(r.ok && on === 'book', 'place picker: ' + JSON.stringify(r) + ' on ' + on);
      await closeAll(a);
      return 'emptied → «📷 …» + pt; picker falls back to «الكتاب كله»';
    });

    await step('Private book «صوري»: «＋ ضيف صورة» from the book\'s menu, a plain grid; files in my private folder; another member can\'t read them', async () => {
      const my = 'my-picsbook01';
      await a.evaluate((id) => window.A.D.set(window.A.D.myBookPath(id), { title: 'كتابي لوحدي', author: 'كاتب', pages: 40, parts: [], addedAt: new Date().toISOString() }), my);
      await until(a, 'private book', (id) => window.A.S.myBooks.has(id), my);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('shelf'));
      await a.waitForSelector(`#mylib [data-act="my-menu"][data-b="my-picsbook01"]`);
      await a.click(`#mylib [data-act="my-menu"][data-b="my-picsbook01"]`);
      await a.waitForSelector('.menu-sheet .mi.my-pics');
      await a.click('.menu-sheet .mi.my-pics');
      await a.waitForSelector('.pg-sheet .ptab [data-act="pic-add"]');
      await libAdd(a, [files.small[7], files.small[8], files.tall], { check: async () => assert(await a.$('.lib-sheet input[data-pic-in][capture="environment"]'), 'no camera input') });
      await until(a, 'three in «صوري»', () => document.querySelectorAll('.pg-sheet .pg-it').length === 3, null, 40000);
      const docs = await a.evaluate((id) => [...window.A.S.myPics.values()].filter((p) => p.b === id).map((p) => p.path), my);
      assert(docs.length === 3 && docs.every((p) => p.startsWith(`${cid}/private/${uidA}/pics/`)), 'paths: ' + docs.join(', '));
      const objs = await objects(env, `${cid}/private/${uidA}/pics/%`);
      assert(objs.length === 6, 'files: ' + objs.length);
      // nothing in the circle's docs
      assert(!(await sql(env, "select 1 from public.docs where col = 'pics' and data->>'b' = $1", [my])).length, 'a private picture in the circle');
      const denied = await b.evaluate(async (p) => { try { await window.A.P.pics.download(p); return 'read'; } catch (e) { return 'refused'; } }, docs[0]);
      assert(denied === 'refused', 'another member read a private picture');
      await until(a, 'loaded', () => [...document.querySelectorAll('.pg-sheet .pg-it img')].every((i) => i.complete && i.naturalWidth > 0));
      await pic(a, 'r2-private-phone-light');
      await setTheme(a, 'dark');
      await pic(a, 'r2-private-phone-dark');
      await setTheme(a, 'light');
      // the shelf row's pill
      await closeAll(a);
      await a.waitForSelector('#mylib .my-pics-p');
      const pill = await a.textContent('#mylib .my-pics-p');
      assert(/٣/.test(pill), 'pill: ' + pill);
      // deleting the private book deletes «صوري» (files and docs)
      await a.evaluate((id) => window.A.D.deletePrivateBook(id), my);
      await until(a, 'gone', (id) => ![...window.A.S.myPics.values()].some((p) => p.b === id), my);
      assert(!(await objects(env, `${cid}/private/${uidA}/pics/%`)).length, 'files left after deleting the private book');
      return '3 pictures, 6 files, deleted with the book';
    });

    await step('«صوري» (B): leftovers an hour old are swept when it opens; a save whose answer was lost is kept (the doc is on the server and shows); when the phone can\'t tell nothing is deleted', async () => {
      const my = 'my-picsbook02';
      const pre = `${cid}/private/${uidB}/pics/`;
      const live = async () => (await sql(env, 'select count(*)::int as n from public.docs where col = $1 and not deleted', [`data/users/${uidB}/my/pics`]))[0].n;
      await b.evaluate((id) => window.A.D.set(window.A.D.myBookPath(id), { title: 'ألبوم ب', author: 'ب', pages: 20, parts: [], addedAt: new Date().toISOString() }), my);
      await until(b, 'private book', (id) => window.A.S.myBooks.has(id), my);
      await closeAll(b);
      // a leftover: a private file no doc names (an app closed half way), two hours old; and one just uploaded
      const upTiny = (p) => b.evaluate(async (p) => {
        const c = document.createElement('canvas');
        c.width = c.height = 8;
        const bl = await new Promise((r) => c.toBlob(r, 'image/webp', 0.8));
        await window.A.P.pics.upload(p, bl, 'image/webp');
      }, p);
      await upTiny(pre + 'leftover01.webp');
      await upTiny(pre + 'leftover02.webp');
      await sql(env, "update storage.objects set created_at = now() - interval '2 hours' where bucket_id = 'pics' and name = $1", [pre + 'leftover01.webp']);
      const errs0 = (b.__errors || []).length;
      // 1. «صوري» opens: the old leftover goes, the new one stays (it may be a save under way)
      await b.evaluate((id) => {
        window.A.Pics.sweepMine.at = 0;
        window.A.Pics.gridSheet(id);
      }, my);
      await b.waitForSelector('.pg-sheet .ptab [data-act="pic-add"]');
      await waitFor('the old leftover swept', async () => !(await objects(env, pre + 'leftover01%')).length, 10000);
      assert((await objects(env, pre + 'leftover02%')).length === 1, 'a leftover under an hour old was swept');
      // 2. the doc goes in, its answer is lost: the server is asked, the picture is kept and shows
      await b.evaluate(() => { const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
      let off = await net(b, { lose: (x) => /\/my\/pics$/.test(x.col || '') && !x.deleted });
      await libAdd(b, [files.small[6]]);
      await until(b, 'saved', () => /اتحفظ/.test(document.getElementById('toasts').textContent), null, 30000);
      await off();
      assert((await live()) === 1, 'the doc on the server: ' + (await live()));
      assert((await objects(env, pre + '%')).filter((n) => !/leftover/.test(n)).length === 2, 'files: ' + (await objects(env, pre + '%')).join(', '));
      await until(b, 'its tile', () => document.querySelectorAll('.pg-sheet .pg-it').length === 1 && window.A.S.myPics.size >= 1, null, 10000);
      // 3. the answer is lost and the server can't be asked: nothing is deleted, a toast says so
      await b.evaluate(() => { const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
      off = await net(b, { lose: (x) => /\/my\/pics$/.test(x.col || '') && !x.deleted, blind: (q) => (q.filters || []).some((f) => f.column === 'col' && /\/my\/pics$/.test(String(f.value))) });
      await libAdd(b, [files.small[5]]);
      await until(b, 'the not-sure toast', () => /مش متأكد إن الصورة اتحفظت/.test(document.getElementById('toasts').textContent), null, 30000);
      await off();
      assert((await live()) === 2 && (await objects(env, pre + '%')).filter((n) => !/leftover/.test(n)).length === 4, 'nothing deleted when the phone can\'t tell');
      if (b.__errors) b.__errors.length = errs0; // the dropped requests above
      await closeAll(b);
      await b.evaluate((id) => window.A.D.deletePrivateBook(id), my);
      await until(b, 'gone', (id) => !window.A.S.myBooks.has(id), my);
      const left = await objects(env, pre + '%');
      if (left.length) await b.evaluate((ns) => window.A.P.pics.remove(ns), left);
      return 'swept the old leftover, kept the new one; a lost answer kept the picture; a blind check deleted nothing';
    });

    await step('Pictures: the tray and the place picker in dark, and the viewer in dark', async () => {
      await setTheme(a, 'dark');
      await openTalk(a, bid, 'gen');
      await trayPick(a, key, [files.small[9], files.small[10]]);
      await trayReady(a, key, 2);
      await a.evaluate(() => document.querySelector('.pic-tray').scrollIntoView({ block: 'center' }));
      await T(300);
      await pic(a, 'r2-tray-phone-dark');
      await a.click('.pic-tray [data-act="pic-place"]');
      await a.waitForSelector('.plk');
      await a.click('.plk [data-plk="ww"]');
      await T(300);
      await pic(a, 'r2-place-phone-dark');
      await closeAll(a);
      // keep them in the tray for the cap test below; the viewer in dark
      const id = await a.evaluate((b) => window.A.S.msgs.filter((x) => x.b === b && x.pics && x.pics.length === 3).slice(-1)[0].id, bid);
      await a.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), id);
      await a.click(`.msg[data-mid="${id}"] .ptile:first-child`);
      await a.waitForSelector('.pxv.in');
      await until(a, 'the full picture', () => { const i = document.querySelector('.pxv-img'); return i && i.complete && i.naturalWidth > 100; });
      await T(400);
      await pic(a, 'r2-viewer-phone-dark');
      await a.keyboard.press('Escape');
      await setTheme(a, 'light');
    });

    await step('The 30-a-day cap: the owner has none (dayFree: past 30 at the upload and at the doc); a member (B): the 30th goes in, the 31st is refused at the upload, and its doc (files put in past the policy) at the backstop; deleting gives no slot back at either; the tray says so before sending', async () => {
      // pictures straight through the API on page p: two tiny files and a picture doc each
      const run = (p, uid, from, n, past) =>
        p.evaluate(async ([cid, bid, me, from, n, past]) => {
          const c = document.createElement('canvas');
          c.width = c.height = 8;
          const blob = await new Promise((res) => c.toBlob(res, 'image/webp', 0.8));
          const out = [];
          for (let i = from; i < from + n; i++) {
            const id = 'capx' + String(i).padStart(4, '0');
            const base = `${cid}/${bid}/${me}/${id}`;
            try {
              if (!past) await window.A.P.pics.upload(`${base}.webp`, blob, 'image/webp');
              if (!past) await window.A.P.pics.upload(`${base}_t.webp`, blob, 'image/webp');
            } catch (e) {
              out.push('file:' + (e.code || 'err'));
              continue;
            }
            try {
              await window.A.D.set(`pics/${id}`, { b: bid, by: me, at: new Date().toISOString(), path: `${base}.webp`, th: `${base}_t.webp`, w: 8, h: 8, kb: 1, tkb: 1, bg: '#808080', pl: { k: 'book' } });
              out.push('ok');
            } catch (e) {
              out.push('doc:refused');
            }
          }
          return out;
        }, [cid, bid, uid, from, n, past]);
      // the files of a picture put in past the upload policy, as a signed upload URL writes them
      const putPast = async (uid, i) => {
        for (const sfx of ['', '_t'])
          await sql(env, "insert into storage.objects (bucket_id, name, owner, metadata) values ('pics', $1, $2, '{\"size\": 60}') on conflict do nothing",
            [`${cid}/${bid}/${uid}/capx${String(i).padStart(4, '0')}${sfx}.webp`, uid]);
      };
      // pictures admitted by hand, up to `to` today
      const fill = async (p, uid, to) => {
        const left = to - (await p.evaluate(() => window.A.P.pics.usage())).today;
        if (left > 0) await sql(env, "insert into public.pic_admits (uid, circle_id, kind) select $1::uuid, $2::uuid, 'c' from generate_series(1, $3::int)", [uid, cid, left]);
      };
      const clean = (p, uid, re, past) =>
        p.evaluate(async ([cid, bid, me, re, past]) => {
          await window.A.Pics.remove([...window.A.S.pics.values()].filter((x) => new RegExp(re).test(x.id) && x.by === me));
          await window.A.P.pics.remove(past.flatMap((i) => ['', '_t'].map((s) => `${cid}/${bid}/${me}/capx${String(i).padStart(4, '0')}${s}.webp`)));
        }, [cid, bid, uid, re, past]).catch(() => {});

      // the owner: no day cap (an app from before dayFree reads a dayMax no one reaches)
      const u0 = await a.evaluate(() => window.A.P.pics.usage());
      assert(u0.dayFree === true && u0.dayMax > 1000 && u0.today >= 18, 'owner: ' + JSON.stringify(u0));
      await fill(a, uidA, 30);
      const ra = await run(a, uidA, 0, 2);
      assert(ra.every((x) => x === 'ok'), 'the owner past 30: ' + ra.join(','));
      await putPast(uidA, 2);
      const rap = await run(a, uidA, 2, 1, true);
      assert(rap[0] === 'ok', 'the owner past 30, a doc with its files put in past the policy: ' + rap.join(','));
      const ua = await a.evaluate(() => window.A.P.pics.usage());
      assert(ua.today >= 33 && ua.dayFree === true, 'owner usage: ' + JSON.stringify(ua));
      // the two left in A's tray by the dark pictures above: taken out, the tray closed
      await openTalk(a, bid, 'gen');
      await trayReady(a, key, 2);
      await a.click('.pic-tray .pt-it:first-of-type .pt-x');
      await a.click('.pic-tray .pt-it:first-of-type .pt-x');
      await camTile(a, key);
      await clean(a, uidA, '^capx000[0-2]$', []);

      // a member: 30 a day as before
      const v0 = await b.evaluate(() => window.A.P.pics.usage());
      assert(!v0.dayFree && v0.dayMax === 30 && v0.today < 29, 'member: ' + JSON.stringify(v0));
      await fill(b, uidB, 28);
      const r = await run(b, uidB, 200, 3);
      // the 31st: refused at the upload already (the pictures admitted today count there too)…
      assert(r[0] === 'ok' && r[1] === 'ok' && /^file:/.test(r[2]), 'the member\'s 29th–31st: ' + r.join(','));
      // …and its doc, with its files put in past the policy, at the doc
      await putPast(uidB, 202);
      const rp = await run(b, uidB, 202, 1, true);
      assert(rp[0] === 'doc:refused', 'the 31st doc with its files: ' + rp.join(','));
      // deleting two of them gives nothing back, at the upload or at the doc
      await b.evaluate(async () => {
        const mine = [...window.A.S.pics.values()].filter((p) => /^capx020[01]$/.test(p.id));
        await window.A.Pics.remove(mine);
      });
      const r2 = await run(b, uidB, 300, 1);
      assert(/^file:/.test(r2[0]), 'after deleting, the upload: ' + r2.join(','));
      await putPast(uidB, 300);
      const r3 = await run(b, uidB, 300, 1, true);
      assert(r3[0] === 'doc:refused', 'after deleting, the doc: ' + r3.join(','));
      const u1 = await b.evaluate(() => window.A.P.pics.usage());
      assert(u1.today >= 30, 'usage after deleting: ' + JSON.stringify(u1));
      // the tray: sending says «٣٠ صورة ورسالة صوتية في اليوم» (pictures and voice share the 30) and keeps the picture
      await openTalk(b, bid, 'gen');
      await trayPick(b, key, [files.small[2]]);
      await trayReady(b, key, 1);
      await b.evaluate(() => { const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
      await b.click(`[data-send][data-key="${key}"] button.btn`);
      await until(b, 'the toast', () => /٣٠ صورة ورسالة صوتية في اليوم/.test(document.getElementById('toasts').textContent), null, 10000);
      assert((await b.$$eval('.pic-tray .pt-it', (e) => e.length)) === 1, 'the tray emptied');
      await b.click('.pic-tray .pt-it:first-of-type .pt-x');
      await camTile(b, key);
      // clean up B's cap pictures (docs and files) and the 31st's files; B's day back to its real pictures (the 200 MB
      // step below sends as B)
      await clean(b, uidB, '^capx0', [202, 300]);
      await sql(env, 'delete from public.pic_admits where uid = $1', [uidB]);
      await T(300);
      return `the owner at ${ua.today} today; the member's 31st refused, still refused after deleting two`;
    });

    await step('The 200 MB cap (B): with the circle at 199.99 MB the tray says the space is full; the server refuses the upload', async () => {
      // a big file recorded as already there (as superuser: its size is what counts)
      await sql(env, "insert into storage.objects (bucket_id, name, owner, metadata) values ('pics', $1, $2, $3)", [`${cid}/${bid}/${uidA}/bigfill000001.webp`, uidA, { size: 209715000 }]);
      const u = await b.evaluate(() => window.A.P.pics.usage());
      assert(u.bytes >= 209715000, 'usage: ' + JSON.stringify(u));
      await openTalk(b, bid, 'gen');
      await trayPick(b, key, [files.small[2]]);
      await trayReady(b, key, 1);
      await b.evaluate(() => { const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
      await b.click(`[data-send][data-key="${key}"] button.btn`);
      await until(b, 'the toast', () => /٢٠٠ ميجا/.test(document.getElementById('toasts').textContent), null, 10000);
      const r = await b.evaluate(async ([cid, bid, me]) => {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const blob = await new Promise((res) => c.toBlob(res, 'image/webp', 0.8));
        try {
          await window.A.P.pics.upload(`${cid}/${bid}/${me}/overcap0001.webp`, blob, 'image/webp');
          return 'ok';
        } catch (e) {
          return e.code;
        }
      }, [cid, bid, uidB]);
      assert(r === 'denied', 'server: ' + r);
      await sql(env, "delete from storage.objects where bucket_id = 'pics' and name = $1", [`${cid}/${bid}/${uidA}/bigfill000001.webp`]);
      await b.click('.pic-tray .pt-it .pt-x');
      return 'client and server both refuse';
    });

    await step('Delete: one picture from the viewer (its two files and doc go); a whole message from its ⋯ (all its pictures and files go)', async () => {
      await openTalk(a, bid, 'gen');
      const m3 = await a.evaluate((b) => JSON.parse(JSON.stringify(window.A.S.msgs.filter((x) => x.b === b && x.pics && x.pics.length === 2 && x.by === window.A.S.me)[0])), bid);
      const p0 = await a.evaluate((id) => JSON.parse(JSON.stringify(window.A.S.pics.get(id))), m3.pics[0]);
      // the owner deletes one picture (their own) in the viewer
      await a.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), m3.id);
      await a.click(`.msg[data-mid="${m3.id}"] .ptile:first-child`);
      await viewerDel(a);
      await a.waitForSelector('[data-yes]');
      await a.click('[data-yes]');
      await until(a, 'one left', (id) => !window.A.S.pics.has(id), p0.id);
      let objs = await objects(env, `${cid}/${bid}/${uidA}/%`);
      assert(!objs.includes(p0.path) && !objs.includes(p0.th), 'files of the deleted picture left');
      await a.keyboard.press('Escape');
      await closeAll(a);
      // the owner can't delete B's message from its ⋯ (only its sender can), but can delete one of its pictures
      const mb = await a.evaluate((b) => JSON.parse(JSON.stringify(window.A.S.msgs.filter((x) => x.b === b && x.pics && x.pics.length === 3)[0])), bid);
      await a.evaluate((id) => window.A.V.actions['msg-menu']({ dataset: { mid: id } }), mb.id);
      await a.waitForSelector('.menu-sheet .mi');
      assert(!(await a.$('.menu-sheet .mi.danger')), 'the owner gets «امسح الرسالة» on someone else\'s message');
      await closeAll(a);
      const pb = await a.evaluate((id) => JSON.parse(JSON.stringify(window.A.S.pics.get(id))), mb.pics[0]);
      await a.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), mb.id);
      await a.click(`.msg[data-mid="${mb.id}"] .ptile:first-child`);
      await viewerDel(a);
      await a.waitForSelector('[data-yes]');
      await a.click('[data-yes]');
      await until(a, 'B\'s picture gone', (id) => !window.A.S.pics.has(id), pb.id);
      objs = await objects(env, `${cid}/${bid}/${uidB}/%`);
      assert(!objs.includes(pb.path) && !objs.includes(pb.th), 'files of B\'s deleted picture left');
      await a.keyboard.press('Escape');
      await closeAll(a);
      // B deletes the message itself from its ⋯: the two pictures left go with it
      await until(b, 'B sees two', ([id, p]) => { const m = window.A.S.msgs.find((x) => x.id === id); return m && window.A.Pics.ofMsg(m).length === 2 && !window.A.S.pics.has(p); }, [mb.id, pb.id]);
      const rest = mb.pics.filter((x) => x !== pb.id);
      const paths = await b.evaluate((ids) => ids.flatMap((id) => [window.A.S.pics.get(id).path, window.A.S.pics.get(id).th]), rest);
      await openTalk(b, bid, 'gen');
      await b.evaluate((id) => window.A.V.actions['msg-menu']({ dataset: { mid: id } }), mb.id);
      await b.waitForSelector('.menu-sheet .mi.danger');
      await b.click('.menu-sheet .mi.danger');
      await b.waitForSelector('[data-yes]');
      const conf = await b.textContent('.sheet .lead');
      assert(/صور/.test(conf), 'confirm: ' + conf);
      await b.click('[data-yes]');
      await until(b, 'message gone', (id) => !window.A.S.msgs.some((m) => m.id === id), mb.id);
      objs = await objects(env, `${cid}/${bid}/${uidB}/%`);
      assert(!paths.some((p) => objs.includes(p)), 'files of the deleted message left: ' + objs.join(', '));
      assert(!(await sql(env, "select 1 from public.docs where col = 'pics' and id = any($1) and not deleted", [mb.pics])).length, 'docs left');
      await until(a, 'A lost it', (id) => !window.A.S.msgs.some((m) => m.id === id), mb.id);
      return `the owner took one of B's; ${paths.length} files went with B's message`;
    });

    await step('Release fixes: a picture message\'s time is when it goes in; deleting its last picture keeps words added on another phone (the server\'s copy decides); the row key wins over an id in the data; a book is deleted while pics_files is missing', async () => {
      await openTalk(b, bid, 'gen');
      const sendOne = async (f) => {
        const n0 = await b.evaluate((bk) => window.A.S.msgs.filter((x) => x.b === bk && x.pics && x.by === window.A.S.me).length, bid);
        await trayPick(b, key, [f]);
        await trayReady(b, key, 1);
        await b.click(`[data-send][data-key="${key}"] button.btn`);
        await until(b, 'sent', ([bk, n]) => window.A.S.msgs.filter((x) => x.b === bk && x.pics && x.by === window.A.S.me).length === n + 1, [bid, n0], 30000);
        return b.evaluate((bk) => JSON.parse(JSON.stringify(window.A.S.msgs.filter((x) => x.b === bk && x.pics && x.by === window.A.S.me).slice(-1)[0])), bid);
      };
      const delInViewer = async (m) => {
        await b.evaluate((id) => document.querySelector(`.msg[data-mid="${id}"]`).scrollIntoView({ block: 'center' }), m.id);
        await b.click(`.msg[data-mid="${m.id}"] .ptile:first-child`);
        await viewerDel(b);
        await b.waitForSelector('[data-yes]');
        await b.click('[data-yes]');
        await until(b, 'picture gone', (id) => !window.A.S.pics.has(id), m.pics[0]);
        await T(800);
        if (await b.$('.pxv')) await b.keyboard.press('Escape');
        await closeAll(b);
        await openTalk(b, bid, 'gen');
      };
      const srvMsg = async (id) => (await sql(env, 'select deleted, data from public.docs where col = $1 and id = $2', ['msgs', id]))[0];
      // 1. its time: after its pictures' (taken when it goes in, not when the send started)
      const m1 = await sendOne(files.small[3]);
      const p1 = await sql(env, "select data->>'at' as at from public.docs where col = 'pics' and id = $1", [m1.pics[0]]);
      assert(m1.at > p1[0].at, `the message's time ${m1.at} is not after its picture's ${p1[0].at}`);
      // 2. words added on another phone that never reached this one (realtime dropped): deleting the last picture
      //    keeps the message
      rtDrop = (msg) => msg.includes('كلام اتضاف من موبايل تاني');
      await sql(env, `update public.docs set data = data || '{"text": "كلام اتضاف من موبايل تاني", "pt": 0}'::jsonb where col = 'msgs' and id = $1`, [m1.id]);
      await T(500);
      assert(await b.evaluate((id) => window.A.Pics.hideText(window.A.S.msgs.find((x) => x.id === id)), m1.id), 'the words reached the phone (the test needs them not to)');
      await delInViewer(m1);
      rtDrop = null;
      const s1 = await srvMsg(m1.id);
      assert(s1 && !s1.deleted && s1.data.text === 'كلام اتضاف من موبايل تاني', 'the message with words was deleted: ' + JSON.stringify(s1));
      // …and a message that is still only its pictures goes with its last one
      const m2 = await sendOne(files.small[4]);
      await delInViewer(m2);
      await waitFor('the stand-in message gone', async () => { const s = await srvMsg(m2.id); return s && s.deleted; }, 8000);
      // 3. the row key wins over an `id` in the data
      await sql(env, `insert into public.docs (circle_id, col, id, data) values ($1, 'pics', 'rowkey00001', $2)`, [cid, { b: bid, by: uidB, id: 'notthekey01', at: new Date().toISOString(), path: `${cid}/${bid}/${uidB}/rowkey00001.webp`, th: `${cid}/${bid}/${uidB}/rowkey00001_t.webp`, w: 8, h: 8, kb: 1, pl: { k: 'book' } }]);
      await until(a, 'the doc came', () => window.A.S.pics.has('rowkey00001'));
      assert((await a.evaluate(() => window.A.S.pics.get('rowkey00001').id)) === 'rowkey00001', 'an id in the data won over the row key');
      await sql(env, "update public.docs set deleted = true, data = '{}' where col = 'pics' and id = 'rowkey00001'");
      // 4. pics_files missing (the pictures' migration not live yet): a book with no pictures is still deleted
      await a.evaluate(() => window.A.D.set('books/nopicsbook1', { title: 'كتاب من غير صور', author: 'حد', pages: 10, parts: [], addedBy: window.A.S.me, addedAt: new Date().toISOString() }));
      await until(a, 'the book', () => window.A.S.books.has('nopicsbook1'));
      await sql(env, 'alter function public.pics_files(uuid, text) rename to pics_files_away');
      try {
        await closeAll(a);
        const p = a.evaluate(() => window.A.V.deleteBook('nopicsbook1'));
        await a.waitForSelector('[data-yes]');
        await a.click('[data-yes]');
        await p;
        await until(a, 'the book went', () => !window.A.S.books.has('nopicsbook1'), null, 10000);
      } finally {
        await sql(env, 'alter function public.pics_files_away(uuid, text) rename to pics_files');
      }
      await closeAll(a);
      return 'later time; words kept; stand-in went; row key; book deleted without pics_files';
    });

    await step('The owner\'s sweep in the circle details, decided on the server: files nothing names (an hour old) and a picture whose message is gone go; a member\'s new picture the owner\'s phone hasn\'t seen stays; a phone not up to date doesn\'t sweep', async () => {
      // an orphan pair (no doc) of A's, two hours old (put in as the server has it: A is at 30 today, so an upload now
      // would be refused)
      for (const sfx of ['', '_t'])
        await sql(env, "insert into storage.objects (bucket_id, name, owner, metadata, created_at) values ('pics', $1, $2, '{\"size\": 120}', now() - interval '2 hours')",
          [`${cid}/${bid}/${uidA}/orphan000001${sfx}.webp`, uidA]);
      // B: a live picture sent just now (two hours old files, so age alone wouldn't keep it), and a stray picture doc
      // whose message never came (an hour old)
      await openTalk(b, bid, 'gen');
      await trayPick(b, key, [files.small[8]]);
      await trayReady(b, key, 1);
      await b.fill(`#in-${key}`, 'صورة جديدة لسه');
      await b.click(`[data-send][data-key="${key}"] button.btn`);
      await until(b, 'sent', (b) => { const m = window.A.S.msgs.filter((x) => x.b === b).slice(-1)[0]; return m && m.text === 'صورة جديدة لسه' && m.pics; }, bid, 30000);
      const live = await b.evaluate((b) => { const m = window.A.S.msgs.filter((x) => x.b === b).slice(-1)[0]; const p = window.A.S.pics.get(m.pics[0]); return { id: p.id, path: p.path, th: p.th }; }, bid);
      await sql(env, `update storage.objects set created_at = now() - interval '2 hours' where bucket_id = 'pics' and name in ('${live.path}', '${live.th}')`);
      const stray = await b.evaluate(async ([cid, bid, me]) => {
        const c = document.createElement('canvas');
        c.width = c.height = 16;
        const blob = await new Promise((res) => c.toBlob(res, 'image/webp', 0.8));
        const id = 'stray0000001';
        const base = `${cid}/${bid}/${me}/${id}`;
        await window.A.P.pics.upload(`${base}.webp`, blob, 'image/webp');
        await window.A.P.pics.upload(`${base}_t.webp`, blob, 'image/webp');
        await window.A.D.set(`pics/${id}`, { b: bid, by: me, at: new Date().toISOString(), path: `${base}.webp`, th: `${base}_t.webp`, w: 16, h: 16, kb: 1, tkb: 1, bg: '#808080', pl: { k: 'book' }, msg: 'gonemsg00001', ch: 'gen' });
        return { id, path: `${base}.webp`, th: `${base}_t.webp` };
      }, [cid, bid, uidB]);
      // (as superuser, past docs_touch: the doc was written an hour and more ago)
      await env.fake.sql(`begin; set local session_replication_role = replica; update public.docs set updated_at = now() - interval '2 hours' where col = 'pics' and id = '${stray.id}'; commit;`);
      // the owner's phone hasn't seen B's new picture (stale): it must survive anyway
      await until(a, 'A has the stray doc', (id) => window.A.S.pics.has(id), stray.id);
      await a.evaluate((id) => window.A.S.pics.delete(id), live.id);
      const before = await objects(env, `${cid}/%`);
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle'));
      await a.waitForSelector('[data-act="edit-circle"]');
      await a.click('[data-act="edit-circle"]');
      await a.waitForSelector('#ec-pics .ecp-sweep');
      await until(a, 'usage', () => /ميجا/.test(document.querySelector('#ec-pics .ecp-u').textContent));
      await a.evaluate(() => document.querySelector('#ec-pics').scrollIntoView({ block: 'center' }));
      await pic(a, 'r2-circle-space-light');
      // a phone that isn't up to date refuses to sweep
      await a.evaluate(() => { window.A.P.__fresh = window.A.P.fresh; window.A.P.fresh = () => false; const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
      await a.click('#ec-pics .ecp-sweep');
      await until(a, 'the stale toast', () => /تتحدّث/.test(document.getElementById('toasts').textContent), null, 10000);
      await a.evaluate(() => { window.A.P.fresh = window.A.P.__fresh; const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
      assert((await objects(env, `${cid}/%`)).length === before.length, 'a stale phone swept');
      await a.click('#ec-pics .ecp-sweep');
      await until(a, 'swept', () => /ملف/.test(document.getElementById('toasts').textContent), null, 10000);
      const after = await objects(env, `${cid}/%`);
      assert(!after.some((n) => /orphan000001|stray0000001/.test(n)), 'orphan or stray files left: ' + after.filter((n) => /orphan|stray/.test(n)).join(', '));
      assert(after.includes(live.path) && after.includes(live.th), 'B\'s live picture was swept');
      assert(after.length === before.length - 4, `before ${before.length}, after ${after.length}`);
      assert(!(await sql(env, "select 1 from public.docs where col = 'pics' and id = $1 and not deleted", [stray.id])).length, 'the stray doc is still live');
      assert((await sql(env, "select 1 from public.docs where col = 'pics' and id = $1 and not deleted", [live.id])).length === 1, 'B\'s live doc went');
      await closeAll(a);
      assert(!(await b.$('[data-act="edit-circle"]')), 'a member opens the circle details');
      return 'orphan pair + stray picture went; B\'s new one stayed';
    });

    await step('The tag taken off with a picture in the tray: the tray stays in sight («اختار كتاب للصور», ✕); sending the words says once that pictures need a book (no picker), the words stay; picture out → the words go to the circle', async () => {
      const k = tkey(bid, ws[1].id);
      await openTalk(a, bid, ws[1].id);
      await trayPick(a, k, [files.small[1]]);
      await trayReady(a, k, 1);
      // the box's tag is the filter's own, so its pill is hidden (climb 52): «من غير ربط» in the @ picker
      await untag(a, k);
      await T(300);
      assert(await a.$(`.pic-tray[data-key="tray-${k}"] .pt-it`), 'the tray went with the tag');
      assert(await a.$(`.pic-tray[data-key="tray-${k}"] .pt-ask[data-act="mj-pic"]`), 'no «اختار كتاب» in the tray');
      await a.evaluate(() => {
        window.__tq = [];
        const o = window.A.U.toast;
        window.A.U.__toast = o;
        window.A.U.toast = (h, kd) => (window.__tq.push(String(h)), o(h, kd));
      });
      await a.fill(`#in-${k}`, 'كلام من غير كتاب');
      for (let i = 0; i < 3; i++) {
        await a.click(`[data-send][data-key="${k}"] button.btn:not(.ib)`);
        await T(300);
      }
      const r = await a.evaluate((k) => ({ asks: window.__tq.filter((h) => /الصور لازم تبقى عن كتاب/.test(h)).length, picker: !!document.querySelector('.mj-pk-in'), box: document.getElementById('in-' + k).value }), k);
      assert(r.asks === 1 && !r.picker && r.box === 'كلام من غير كتاب', 'asked: ' + JSON.stringify(r));
      // the picture out: the tray goes, the words go out untagged, the box back on the portion
      await a.click(`.pic-tray[data-key="tray-${k}"] [data-act="pic-rm"]`);
      await until(a, 'the tray gone', (k) => !document.querySelector(`.pic-tray[data-key="tray-${k}"]`), k);
      await a.click(`[data-send][data-key="${k}"] button.btn:not(.ib)`);
      await until(a, 'sent', () => window.A.S.msgs.some((m) => m.text === 'كلام من غير كتاب'));
      const m = await a.evaluate(() => JSON.parse(JSON.stringify(window.A.S.msgs.find((x) => x.text === 'كلام من غير كتاب'))));
      assert(m.b === '_c' && !m.ref, 'not to the circle: ' + JSON.stringify(m));
      // (its pill hidden: the filter's own tag, climb 52)
      await until(a, 'the box back on the portion', ([k, w]) => (document.querySelector(`[data-send][data-key="${k}"]`) || {}).dataset?.ch === w, [k, ws[1].id]);
      await a.evaluate(() => (window.A.U.toast = window.A.U.__toast));
      assert(await a.evaluate(() => window.__tq.some((h) => /مش ظاهرة هنا عشان الفلتر/.test(h))), 'no «the filter hides it» toast');
      // the toasts in line play out (the next step waits for its own)
      await until(a, 'the toasts done', () => !document.querySelector('#toasts .toast'), null, 25000);
      return JSON.stringify(r);
    });

    await step('V.deleteBook stops when the pictures can\'t be removed: the book stays and a toast asks to try again', async () => {
      await closeAll(a);
      await a.evaluate(() => { window.A.Pics.__remove = window.A.Pics.remove; window.A.Pics.remove = async () => { throw Object.assign(new Error('offline'), { code: 'upstream_error' }); }; const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
      const p = a.evaluate((id) => window.A.V.deleteBook(id), bid);
      await a.waitForSelector('[data-yes]');
      await a.click('[data-yes]');
      const r = await p;
      await a.evaluate(() => (window.A.Pics.remove = window.A.Pics.__remove));
      await until(a, 'the toast', () => /الكتاب لسه موجود/.test(document.getElementById('toasts').textContent), null, 10000);
      assert(r === false, 'deleteBook returned ' + r);
      assert(await a.evaluate((id) => window.A.S.books.has(id), bid), 'the book went');
      assert(!(await sql(env, "select 1 from public.docs where col = 'books' and id = $1 and deleted", [bid])).length, 'the book was deleted on the server');
      return 'the book stayed';
    });

    await step('V.deleteBook: the book\'s pictures and every file in its folder go (the confirm names them)', async () => {
      const n0 = (await objects(env, `${cid}/${bid}/%`)).length;
      assert(n0 > 0, 'nothing to delete');
      await closeAll(a);
      const p = a.evaluate((id) => window.A.V.deleteBook(id), bid);
      await a.waitForSelector('[data-yes]');
      const conf = await a.textContent('.sheet .lead');
      assert(/صور/.test(conf), 'confirm: ' + conf);
      await a.click('[data-yes]');
      await p;
      await until(a, 'book gone', (id) => !window.A.S.books.has(id), bid);
      // B's picture the owner's phone never saw (the stale case above) is left: the server's sweep takes it, its book
      // being gone
      const left0 = await sql(env, "select id from public.docs where col = 'pics' and data->>'b' = $1 and not deleted", [bid]);
      assert(left0.length <= 1, 'docs left: ' + JSON.stringify(left0));
      const r = await a.evaluate(() => window.A.Pics.sweep());
      const left = await objects(env, `${cid}/${bid}/%`);
      assert(!left.length, 'files left: ' + left.join(', '));
      assert(!(await sql(env, "select 1 from public.docs where col = 'pics' and data->>'b' = $1 and not deleted", [bid])).length, 'docs left');
      return `${n0} files removed; the sweep then took ${left0.length} picture(s) of the gone book (${r.n} files)`;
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
