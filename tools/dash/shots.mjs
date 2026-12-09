// Pictures of the dashboard page for a visual check: 1440×900, 1280×800 and 390×844, light and dark, the whole page,
// plus the member panel, a chart's hover and (on the phone) the open section menu. Uses the global Playwright in WSL:
//   NODE_PATH=$(npm root -g) node tools/dash/shots.mjs [page.html] [out dir]
// Only ever point it at the sample page (tools/dash/out/index.html): the live page has real emails.
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const page0 = resolve(process.argv[2] || join(HERE, 'out', 'index.html'));
const out = resolve(process.argv[3] || join(HERE, 'out', 'shots'));
mkdirSync(join(out, 'sections'), { recursive: true });

const browser = await chromium.launch();
const errors = [];
for (const [w, h, tag] of [[1440, 900, 'pc'], [1280, 800, 'laptop'], [390, 844, 'phone']]) {
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, colorScheme: scheme, deviceScaleFactor: tag === 'phone' ? 2 : 1, locale: 'ar-EG', timezoneId: 'Africa/Cairo' });
    const p = await ctx.newPage();
    p.on('pageerror', (e) => errors.push(`${tag}-${scheme}: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(`${tag}-${scheme}: ${m.text()}`); });
    await p.goto(pathToFileURL(page0).href);
    await p.evaluate(() => document.fonts.ready);
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 0) errors.push(`${tag}-${scheme}: the page scrolls sideways by ${overflow}px`);
    await p.screenshot({ path: join(out, `${tag}-${scheme}-full.png`), fullPage: true });
    await p.screenshot({ path: join(out, `${tag}-${scheme}-top.png`) });
    // each section on its own, to look at closely
    for (const id of await p.$$eval('section.card', (s) => s.map((x) => x.id))) {
      await p.locator('#' + id).screenshot({ path: join(out, 'sections', `${tag}-${scheme}-${id}.png`) });
    }
    // the section menu folded into the top menu on a phone
    if (tag === 'phone') {
      await p.click('#menu-btn');
      await p.screenshot({ path: join(out, `${tag}-${scheme}-menu.png`) });
      await p.click('#menu-btn');
    }
    // a chart's hover
    const plot = p.locator('#activity .plot').first();
    if (await plot.count()) {
      await plot.scrollIntoViewIfNeeded();
      const b = await plot.boundingBox();
      await p.mouse.move(b.x + b.width * 0.3, b.y + b.height / 2);
      await p.waitForTimeout(100);
      await p.screenshot({ path: join(out, `${tag}-${scheme}-activity-hover.png`) }); // the viewport: the tip is fixed
      await p.mouse.move(0, 0);
    }
    // the member panel
    const row = p.locator('#mt tbody tr').first();
    if (await row.count()) {
      await row.scrollIntoViewIfNeeded();
      await row.click();
      await p.waitForSelector('dialog[open]');
      await p.screenshot({ path: join(out, `${tag}-${scheme}-member.png`) });
      await p.keyboard.press('Escape');
    }
    await ctx.close();
  }
}
await browser.close();
console.log(`pictures in ${out}`);
if (errors.length) { console.log('PROBLEMS:\n' + errors.join('\n')); process.exitCode = 1; }
