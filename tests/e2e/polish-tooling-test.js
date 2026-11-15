#!/usr/bin/env node
'use strict';
// Calibration fixtures for the review tools, not tests of the app. OUT must be a cov-* trial folder.
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { measure } = require('./polish-measure');
const { CaptureAudit, makeHarness, captureViewport } = require('./polish-audit');

(async () => {
  const out = path.resolve(process.env.OUT);
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    const p = await context.newPage();
    await p.setContent(`<style>
      body { margin:0; color:#000; background:white; font:16px Arial }
      #clip, #allowed { width:60px; overflow:hidden; white-space:nowrap }
      #small { font-size:12px } #hidden { display:none; font-size:6px }
      #low { color:#aaa } #alpha { color:rgba(0,0,0,.3) }
      #gradient { background:linear-gradient(white,gray) }
      #tiny { width:25px; height:25px; padding:0; border:0 }
      #padded { padding:15px; font:16px Arial; border:0 }
      #nav { position:fixed; bottom:0; height:60px; width:100%; background:#000; color:white }
      #under { position:fixed; bottom:20px; margin:0 }
      #wide { width:460px } #bg { background:#000; color:#fff }
      #backing { position:absolute; top:450px; left:0; width:200px; height:50px; background:black }
      #sibling { position:absolute; top:455px; left:5px; color:white }
      #above { position:fixed; bottom:10px; left:210px; z-index:2; background:white }
      #graphic { overflow:hidden; width:50px } #graphic i { display:block; width:1000px; height:2px }
      #large { font:700 20px Arial; color:#888 }
      #expanded, #ignored-expanded { position:relative; z-index:3; width:20px; height:20px; margin:24px; padding:0; border:0 }
      #expanded::after, #ignored-expanded::after { content:''; position:absolute; left:-12px; top:-12px; width:44px; height:44px }
      #ignored-expanded::after { pointer-events:none }
      #check-label { display:flex; align-items:center; width:140px; height:50px }
      #round-expanded { position:relative; z-index:4; width:36px; height:36px; padding:0; margin:10px; border:0; border-radius:50% }
      #round-expanded::after { content:''; position:absolute; inset:-4px; border-radius:50% }
    </style><div id="app"><div id="screen">
      <p id="clip">This text must overflow</p><p id="allowed">Deliberate ellipsis</p>
      <p id="small">Too small</p><p id="hidden">Invisible</p>
      <p id="low">Low contrast</p><p id="alpha">Transparent ink</p>
      <p id="gradient">Unknown background</p><p id="bg">Resolved dark background</p>
      <button id="tiny">x</button><button id="padded">Padding counts</button>
      <div id="wide">Overflowing page</div><p id="under">Covered by navigation</p>
      <div id="backing"></div><span id="sibling">Painted over a sibling</span>
      <span id="above">Above the bar</span><div id="graphic">OK<i></i></div>
      <p id="large">Large bold threshold</p>
      <button id="expanded" aria-label="Expanded"></button><button id="ignored-expanded" aria-label="Not expanded"></button>
      <label id="check-label"><input type="checkbox" id="check">Large label</label>
      <div style="opacity:.5"><span id="opacity" style="background:white">Group opacity</span></div>
      <button id="round-expanded" aria-label="Round expanded"></button>
      </div><nav id="nav">Navigation</nav></div>`);
    const result = await p.evaluate(measure, { ellipsis: [{ selector: '#allowed', reason: 'calibration' }] });
    const has = (type, id) => result.violations.some((v) => v.type === type && v.selector === id);
    assert(result.violations.some((v) => v.type === 'overflow'));
    assert(has('clipping', '#clip'));
    assert(!has('clipping', '#allowed'));
    assert(!has('clipping', '#graphic'));
    assert(has('font-size', '#small'));
    assert(!has('font-size', '#hidden'));
    assert(has('tap-target', '#tiny'));
    assert(!has('tap-target', '#padded'));
    assert(!has('tap-target', '#expanded'));
    assert(has('tap-target', '#ignored-expanded'));
    assert(!has('tap-target', '#check'));
    assert(!has('tap-target', '#round-expanded'));
    assert(has('contrast', '#low'));
    assert(has('contrast', '#alpha'));
    assert(!has('contrast', '#bg'));
    assert(!has('contrast', '#sibling'));
    assert(!has('contrast', '#large'));
    assert(result.skipped.some((v) => v.check === 'contrast' && v.selector === '#gradient'));
    assert(result.skipped.some((v) => v.check === 'contrast' && v.selector === '#opacity'));
    assert(has('bar-overlap', '#under'));
    assert(!has('bar-overlap', '#above'));
    assert(result.violations.every((v) => v.selector && v.rect && v.value !== undefined));
    fs.writeFileSync(path.join(out, 'measurement-calibration.json'), JSON.stringify(result, null, 2));

    const audit = new CaptureAudit({ out, langs: ['eg'], themes: ['light', 'dark'], names: ['one', 'omitted'], selected: () => true });
    audit.expect({ lang: 'eg', theme: 'light', name: 'one', file: 'eg-light-one.png' });
    audit.complete({ lang: 'eg', theme: 'light', name: 'one', file: 'eg-light-one.png' });
    const missing = audit.finish().missing;
    assert(missing.includes('eg/light/omitted')); // a forgotten view
    assert(missing.includes('eg/dark/one')); // a forgotten theme
    assert(missing.includes('eg-light-one.png')); // completion without the actual file

    const H = makeHarness({ newContext: (b, opts) => b.newContext(opts) });
    const c2 = await H.newContext(browser);
    const q = await c2.newPage();
    await q.goto('about:blank');
    await q.evaluate(() => { console.error('calibration console failure'); setTimeout(() => { throw new Error('calibration page failure'); }, 0); });
    await q.waitForTimeout(100);
    assert(H.errors.some((e) => e.type === 'console' && /calibration console/.test(e.message)));
    assert(H.errors.some((e) => e.type === 'pageerror' && /calibration page/.test(e.message)));
    const a = await q.evaluate(() => ({ calendar: +new Date(), elapsed: Date.now() }));
    await q.waitForTimeout(50);
    assert.equal(await q.evaluate(() => +new Date()), a.calendar);
    assert(await q.evaluate(() => Date.now()) > a.elapsed);
    await p.setContent('<html dir="rtl"><body style="margin:0;background:white"><div style="width:1000px;height:1400px">Overflow</div><div style="position:fixed;top:20px;left:20px;width:44px;height:44px;background:red"></div></body></html>');
    const physical = path.join(out, 'rtl-viewport.png');
    await captureViewport(p, physical);
    const png = fs.readFileSync(physical);
    assert.equal(png.readUInt32BE(16), 780);
    assert.equal(png.readUInt32BE(20), 1688);
    const pixel = await p.evaluate(async (data) => {
      const im = new Image(); im.src = data; await im.decode();
      const canvas = document.createElement('canvas'); canvas.width = im.width; canvas.height = im.height;
      const ctx = canvas.getContext('2d'); ctx.drawImage(im, 0, 0);
      return [...ctx.getImageData(60, 60, 1, 1).data];
    }, 'data:image/png;base64,' + png.toString('base64'));
    assert.deepEqual(pixel, [255, 0, 0, 255], 'RTL viewport capture must show its actual fixed red target, at 2x');
    assert.equal(await p.evaluate(() => devicePixelRatio), 2, 'Capture must preserve emulation');
    await p.evaluate(() => window.scrollTo(0, 200));
    await captureViewport(p, path.join(out, 'rtl-viewport-scrolled.png'));
    const again = fs.readFileSync(path.join(out, 'rtl-viewport-scrolled.png'));
    assert.equal(again.readUInt32BE(16), 780);
    assert.equal(again.readUInt32BE(20), 1688);
    assert.equal(await p.evaluate(() => devicePixelRatio), 2, 'Repeated capture must preserve emulation');
    console.log('PASS: measurement calibration, missing view/theme/file detection, console/page errors, frozen calendar + monotonic elapsed time');
  } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exitCode = 1; });
