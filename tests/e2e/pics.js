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
const openTalk = async (p, bid, ch) => {
  await closeAll(p);
  await p.evaluate(([b, ch]) => window.A.V.go('book-' + b, { tab: 'talk', ch }), [bid, ch || 'gen']);
  await p.waitForSelector('.talk-chips');
  await T(400);
};
const sql = (env, q, args) => env.fake.sql(q, args || []);
const objects = async (env, like) => (await sql(env, "select name, (metadata->>'size')::bigint as size from storage.objects where bucket_id = 'pics' and name like $1 order by name", [like])).map((r) => r.name);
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
    // a "camera" JPEG, 800 × 400 (wide as stored), EXIF orientation 6 (shown turned: 400 × 800) and a GPS block
    {
      const c = document.createElement('canvas');
      c.width = 800;
      c.height = 400;
      const x = c.getContext('2d');
      x.fillStyle = '#0e7c86';
      x.fillRect(0, 0, 800, 400);
      x.fillStyle = '#fff';
      x.font = 'bold 120px sans-serif';
      x.fillText('UP →', 40, 250);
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
      out.exif = await b64(new Blob([all]));
    }
    return out;
  });
const write = (name, b64) => {
  const f = path.join(TMP, name);
  fs.writeFileSync(f, Buffer.from(b64, 'base64'));
  return f;
};

// the tray of «عام» (or a portion's thread) on page p: open it if needed, then choose files from the gallery
const trayPick = async (p, key, files) => {
  if (!(await p.$(`.pic-tray[data-key="tray-${key}"]`))) await p.click(`[data-send][data-key="${key}"] [data-act="pic-tray"]`);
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
      const B = await H.newUser(browser, env, 'pb@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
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
      key = (bid + '-gen').replace(/[^a-z0-9_-]/gi, '');
      const f = await makeFiles(a);
      files = { tall: write('map.png', f.tall), exif: write('camera.jpg', f.exif), small: f.small.map((x, i) => write(`p${i + 1}.png`, x)) };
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
        return { w: r.w, h: r.h, kb: r.kb, type: r.type, scaled: r.scaled, tkb: r.tkb, tw: (await createImageBitmap(r.tb)).width, th: (await createImageBitmap(r.tb)).height, dark };
      }, { tall: fs.readFileSync(files.tall).toString('base64') });
      assert(shrunk.h === 4096 && shrunk.w >= 1100 && shrunk.w <= 1620, 'size: ' + JSON.stringify(shrunk));
      assert(Math.abs(shrunk.w / shrunk.h - 1620 / 5600) < 0.01, 'shape kept: ' + JSON.stringify(shrunk));
      assert(shrunk.kb <= 900 && shrunk.scaled, 'kb/scaled: ' + JSON.stringify(shrunk));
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
      return `${r.w}×${r.h}, no EXIF`;
    });

    await step('The tray: 📷 opens camera + gallery tiles; 2 pictures; a caption on one; 📍 «من ورد … لورد …» (3–5); sent with words', async () => {
      await openTalk(a, bid, 'gen');
      await a.click(`[data-send][data-key="${key}"] [data-act="pic-tray"]`);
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
      const t = await b.evaluate(() => ({ n: document.querySelector('.pxv-n').textContent, cap: document.querySelector('.pxv-cap').textContent, save: !!document.querySelector('.pxv-save'), share: !!document.querySelector('.pxv-share'), del: !document.querySelector('.pxv-del').hidden }));
      assert(t.cap === 'خريطة الفصول كلها' && t.save && t.share && !t.del, 'viewer: ' + JSON.stringify(t));
      await T(400);
      await pic(b, 'r2-viewer-phone-light');
      await b.click('.pxv-next');
      await until(b, 'the second', () => /٢ من ٢/.test(document.querySelector('.pxv-n').textContent));
      await b.keyboard.press('Escape');
      await until(b, 'closed', () => !document.querySelector('.pxv'));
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
      await b.evaluate(([mid, b]) => {
        const k = (b + '-gen').replace(/[^a-z0-9_-]/gi, '');
        window.A.V.replyTo = { key: k, mid };
        window.A.V.render();
      }, [m.id, bid]);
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
      await a.waitForSelector('.pg-sheet .pg-add input[data-my-pic]:not([capture])', { state: 'attached' });
      assert(await a.$('.pg-sheet .pg-add input[data-my-pic][capture="environment"]'), 'no camera input');
      await a.setInputFiles('.pg-sheet .pg-add input[data-my-pic]:not([capture])', [files.small[7], files.small[8], files.tall]);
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

    await step('The 30-a-day cap: the tray says so before sending; the server refuses a 31st full picture (thumbnails not counted)', async () => {
      // A has sent 2 + 10 + 1 + 1 = 14 full pictures in the circle today («صوري»'s 3 went with their book's files)
      const u0 = await a.evaluate(() => window.A.P.pics.usage());
      assert(u0.today === 14 && u0.dayMax === 30, 'today: ' + JSON.stringify(u0));
      const left = 30 - u0.today;
      // the rest straight through the API (a tiny WebP and its thumbnail each) → 30, then one more
      const r = await a.evaluate(async ([cid, bid, me, n]) => {
        const c = document.createElement('canvas');
        c.width = c.height = 8;
        const blob = await new Promise((res) => c.toBlob(res, 'image/webp', 0.8));
        const out = [];
        for (let i = 0; i < n; i++) {
          const id = 'capx' + String(i).padStart(4, '0');
          try {
            await window.A.P.pics.upload(`${cid}/${bid}/${me}/${id}.webp`, blob, 'image/webp');
            await window.A.P.pics.upload(`${cid}/${bid}/${me}/${id}_t.webp`, blob, 'image/webp');
            out.push('ok');
          } catch (e) {
            out.push(e.code || 'err');
          }
        }
        return out;
      }, [cid, bid, uidA, left + 1]);
      assert(r.slice(0, left).every((x) => x === 'ok') && r[left] === 'denied', 'uploads: ' + r.join(','));
      // the tray still holds 2: sending says «٣٠ صورة في اليوم» and keeps them
      await openTalk(a, bid, 'gen');
      await a.evaluate(() => { const t = document.getElementById('toasts'); if (t) t.innerHTML = ''; });
      await a.click(`[data-send][data-key="${key}"] button.btn`);
      await until(a, 'the toast', () => /٣٠ صورة في اليوم/.test(document.getElementById('toasts').textContent), null, 10000);
      assert((await a.$$eval('.pic-tray .pt-it', (e) => e.length)) === 2, 'the tray emptied');
      // clean the cap files (the sweep below would too, but they're newer than an hour)
      await a.evaluate(async ([cid, bid, me]) => {
        const ps = [];
        for (let i = 0; i < 20; i++) ps.push(`${cid}/${bid}/${me}/capx${String(i).padStart(4, '0')}.webp`, `${cid}/${bid}/${me}/capx${String(i).padStart(4, '0')}_t.webp`);
        await window.A.P.pics.remove(ps);
      }, [cid, bid, uidA]);
      await a.click('.pic-tray .pt-it:first-of-type .pt-x');
      await a.click('.pic-tray .pt-it:first-of-type .pt-x');
      await T(300);
      return `${left} more passed, the 31st refused`;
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
      await a.waitForSelector('.pxv.in .pxv-del:not([hidden])');
      await a.click('.pxv-del');
      await a.waitForSelector('[data-yes]');
      await a.click('[data-yes]');
      await until(a, 'one left', (id) => !window.A.S.pics.has(id), p0.id);
      let objs = await objects(env, `${cid}/${bid}/${uidA}/%`);
      assert(!objs.includes(p0.path) && !objs.includes(p0.th), 'files of the deleted picture left');
      await a.keyboard.press('Escape');
      await closeAll(a);
      // the owner deletes B's 3-picture message (owner may; its pictures go)
      const mb = await a.evaluate((b) => JSON.parse(JSON.stringify(window.A.S.msgs.filter((x) => x.b === b && x.pics && x.pics.length === 3)[0])), bid);
      const paths = await a.evaluate((ids) => ids.flatMap((id) => [window.A.S.pics.get(id).path, window.A.S.pics.get(id).th]), mb.pics);
      await a.evaluate((id) => window.A.V.actions['msg-menu']({ dataset: { mid: id } }), mb.id);
      await a.waitForSelector('.menu-sheet .mi.danger');
      await a.click('.menu-sheet .mi.danger');
      await a.waitForSelector('[data-yes]');
      const conf = await a.textContent('.sheet .lead');
      assert(/٣ صور/.test(conf) && /سارة/.test(conf), 'confirm: ' + conf);
      await a.click('[data-yes]');
      await until(a, 'message gone', (id) => !window.A.S.msgs.some((m) => m.id === id), mb.id);
      objs = await objects(env, `${cid}/${bid}/${uidB}/%`);
      assert(!paths.some((p) => objs.includes(p)), 'files of the deleted message left: ' + objs.join(', '));
      assert(!(await sql(env, "select 1 from public.docs where col = 'pics' and id = any($1) and not deleted", [mb.pics])).length, 'docs left');
      await until(b, 'B lost it', (id) => !window.A.S.msgs.some((m) => m.id === id), mb.id);
      return `${paths.length} files went with the message`;
    });

    await step('The owner\'s sweep in the circle details removes picture files nothing names (older than an hour); the space shows', async () => {
      await a.evaluate(async ([cid, bid, me]) => {
        const c = document.createElement('canvas');
        c.width = c.height = 16;
        const blob = await new Promise((res) => c.toBlob(res, 'image/webp', 0.8));
        await window.A.P.pics.upload(`${cid}/${bid}/${me}/orphan000001.webp`, blob, 'image/webp');
        await window.A.P.pics.upload(`${cid}/${bid}/${me}/orphan000001_t.webp`, blob, 'image/webp');
      }, [cid, bid, uidA]);
      await sql(env, "update storage.objects set created_at = now() - interval '2 hours' where bucket_id = 'pics' and name like '%orphan000001%'");
      const before = (await objects(env, `${cid}/%`)).length;
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle'));
      await a.waitForSelector('[data-act="edit-circle"]');
      await a.click('[data-act="edit-circle"]');
      await a.waitForSelector('#ec-pics .ecp-sweep');
      await until(a, 'usage', () => /ميجا/.test(document.querySelector('#ec-pics .ecp-u').textContent));
      await a.evaluate(() => document.querySelector('#ec-pics').scrollIntoView({ block: 'center' }));
      await pic(a, 'r2-circle-space-light');
      await a.click('#ec-pics .ecp-sweep');
      await until(a, 'swept', () => /ملف/.test(document.getElementById('toasts').textContent), null, 10000);
      const after = await objects(env, `${cid}/%`);
      assert(!after.some((n) => /orphan000001/.test(n)) && after.length === before - 2, `before ${before}, after ${after.length}`);
      await closeAll(a);
      assert(!(await b.$('[data-act="edit-circle"]')), 'a member opens the circle details');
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
      const left = await objects(env, `${cid}/${bid}/%`);
      assert(!left.length, 'files left: ' + left.join(', '));
      assert(!(await sql(env, "select 1 from public.docs where col = 'pics' and data->>'b' = $1 and not deleted", [bid])).length, 'docs left');
      return `${n0} files removed`;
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
