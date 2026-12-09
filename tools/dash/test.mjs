// Checks for the dashboard generator (no database, no GitHub): builds the page from the sample, from an empty data
// set (no rows anywhere), with nothing available at all, and with a purchase; checks the alarms, the key names and the
// checklist; then, when Playwright is there, opens each page and checks it runs without errors and shows every section.
//   node tools/dash/test.mjs                               (page checks only)
//   NODE_PATH=$(npm root -g) node tools/dash/test.mjs      (+ the pages in Chromium)
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build, readChecklist, readKeys, VIEWS, writeOut } from './report.mjs';
import { SECTIONS } from './page.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const sample = JSON.parse(readFileSync(join(HERE, 'sample.json'), 'utf8'));
const NOW = sample.now;
let fails = 0;
let passes = 0;
const check = (name, fn) => {
  try { fn(); passes++; console.log('ok   ' + name); } catch (e) { fails++; console.log('FAIL ' + name + '\n     ' + (e.message || e).split('\n').join('\n     ')); }
};
const visibleText = (html) => html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<template[\s\S]*?<\/template>/g, (t) => t.replace(/<[^>]+>/g, ' ')).replace(/<[^>]+>/g, ' ');
const pageOk = (html) => {
  for (const [id, title] of SECTIONS) {
    assert.ok(html.includes(`id="${id}"`), `section #${id} missing`);
    assert.ok(html.includes(`>${title}</h2>`), `heading «${title}» missing`);
  }
  const t = visibleText(html);
  for (const bad of ['undefined', 'NaN', 'Invalid Date', '[object Object]', 'null']) assert.ok(!t.includes(bad), `the page shows "${bad}": …${t.slice(Math.max(0, t.indexOf(bad) - 80), t.indexOf(bad) + 40)}…`);
  assert.ok(!/https?:\/\/(cdn|unpkg|fonts\.g)/.test(html), 'the page loads something from outside');
  assert.ok(html.includes('dir="rtl"'), 'not RTL');
};

const raw = (views, github = null, now = NOW) => ({ now, db: { ok: true, views, errors: {} }, github });
const sets = {};
sets.sample = build(raw(sample.report, sample.github), { mode: 'sample' });
sets.empty = build(raw(Object.fromEntries(VIEWS.map((v) => [v, []])), { ok: true, source: 'sample', runs: {}, signing_last_success: null, release: null, migration_files: [], migration_source: 'sample' }), { mode: 'sample' });
sets.nothing = build({ now: NOW, db: { ok: false, views: {}, errors: { _connect: 'could not connect' } }, github: null }, { mode: 'live' });
const paid = structuredClone(sample.report);
paid.members[0].plan = 'monthly';
paid.members[0].purchases = [{ at: '2026-12-05T10:00:00Z', amount: 50, currency: 'EGP', item: 'اشتراك شهري' }];
paid.members[0].spent = 50;
sets.paid = build(raw(paid, sample.github), { mode: 'sample' });
const allGood = structuredClone(sample.github);
allGood.runs.android.conclusion = 'success';
allGood.migration_files = sample.report.migrations.map((m) => m.name);
const calm = structuredClone(sample.report);
calm.limits[0].db_bytes = 100 * 1048576;
sets.calm = build(raw(calm, allGood), { mode: 'sample' });

const dir = mkdtempSync(join(tmpdir(), 'naqra-dash-'));
const pages = {};
for (const [k, d] of Object.entries(sets)) {
  check(`${k}: the page builds and shows every section`, () => {
    const w = writeOut(d, join(dir, k));
    pages[k] = w.html;
    pageOk(readFileSync(w.html, 'utf8'));
    JSON.parse(readFileSync(w.json, 'utf8'));
  });
}

check('sample: alarms — android failed, a migration missing (red), DB at 76% (amber)', () => {
  const a = sets.sample.alarms;
  assert.ok(a.some((x) => x.level === 'red' && x.text.includes('android')), 'android failure');
  assert.ok(a.some((x) => x.level === 'red' && x.text.includes('20261210000000_report.sql')), 'missing migration');
  assert.ok(a.some((x) => x.level === 'amber' && x.area === 'db-size'), 'db size amber');
  assert.equal(a[0].level, 'red', 'red first');
});
check('calm data: nothing red or amber → one green line', () => {
  assert.equal(sets.calm.alarms.filter((x) => x.level !== 'ok').length, 0, JSON.stringify(sets.calm.alarms.filter((x) => x.level !== 'ok')));
  assert.ok(readFileSync(pages.calm, 'utf8').includes('كله تمام.'));
});
check('signing key: 65 days → amber, 85 days → red', () => {
  const at = (days) => new Date(Date.parse(NOW) - days * 86400000).toISOString();
  for (const [days, lvl] of [[65, 'amber'], [85, 'red'], [3, 'ok']]) {
    const g = structuredClone(allGood);
    g.signing_last_success = at(days);
    const a = build(raw(calm, g), { mode: 'sample' }).alarms.find((x) => x.area === 'signing');
    assert.equal(a?.level, lvl, `${days} days`);
  }
});
check('last write 6 days ago → amber; DB 95% → red; emails 28 an hour → red', () => {
  const r = structuredClone(calm);
  r.limits[0].last_write = new Date(Date.parse(NOW) - 5.5 * 86400000).toISOString();
  r.limits[0].db_bytes = 0.95 * 500 * 1048576;
  r.limits[0].emails_1h = 28;
  const a = build(raw(r, allGood), { mode: 'sample' }).alarms;
  assert.equal(a.find((x) => x.area === 'pause')?.level, 'amber');
  assert.equal(a.find((x) => x.area === 'db-size')?.level, 'red');
  assert.equal(a.find((x) => x.area === 'emails')?.level, 'red');
});
check('nothing available: red DB alarm, GitHub marked unavailable, page still whole', () => {
  const a = sets.nothing.alarms;
  assert.ok(a.some((x) => x.level === 'red' && x.area === 'db'));
  assert.ok(a.some((x) => x.area === 'deploy' && x.level === 'amber'));
  assert.ok(readFileSync(pages.nothing, 'utf8').includes('مش متاح'));
});
check('empty data set: members/circles/features say there is nothing yet', () => {
  const t = visibleText(readFileSync(pages.empty, 'utf8'));
  assert.ok(t.includes('مفيش أعضاء لسه'));
  assert.ok(t.includes('مفيش حلقات لسه'));
  assert.ok(t.includes('لسه مفيش مدفوعات'));
});
check('sample: no payments → the calm line; a member\'s empty purchases → «لسه مفيش مشتريات»', () => {
  const h = readFileSync(pages.sample, 'utf8');
  assert.ok(h.includes('لسه مفيش مدفوعات'));
  assert.ok(h.includes('لسه مفيش مشتريات'));
  assert.ok(h.includes('مش في أي حلقة'), 'the member with no circles');
});
check('a purchase: the money section fills itself', () => {
  const s = sets.paid.summary;
  assert.equal(s.paying, 1);
  assert.equal(s.revenue_month, 50);
  const h = readFileSync(pages.paid, 'utf8');
  assert.ok(!h.includes('لسه مفيش مدفوعات'));
  assert.ok(h.includes('اشتراك شهري') && h.includes('مشترك'));
});
check('feature names come from site/js/usage.js', () => {
  const k = readKeys();
  assert.ok(k.ok && k.order.length >= 40, `only ${k.order.length} keys`);
  assert.equal(k.names['app.open'], 'فتح التطبيق');
  assert.equal(k.names.rx, 'تفاعل');
});
check('the release checklist is read', () => {
  const c = readChecklist();
  assert.ok(c.ok && c.items.length >= 13, `${c.items.length} items`);
  assert.ok(c.items.every((x) => x.group));
});
check('sample emails are all made up', () => {
  for (const m of sample.report.members) assert.ok(/@example\.com$/.test(m.email), m.email);
});

// In a browser: no errors, every section visible, the member panel, search and sorting.
let chromium = null;
try { chromium = createRequire(import.meta.url)('playwright').chromium; } catch { console.log('skip  browser checks (no Playwright on NODE_PATH)'); }
if (chromium) {
  const browser = await chromium.launch();
  for (const [k, file] of Object.entries(pages)) {
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } });
      const p = await ctx.newPage();
      const errs = [];
      p.on('pageerror', (e) => errs.push(e.message));
      p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
      await p.goto(pathToFileURL(file).href);
      const r = await p.evaluate(() => ({
        hidden: [...document.querySelectorAll('section.card')].filter((s) => !s.offsetHeight).map((s) => s.id),
        count: document.querySelectorAll('section.card').length,
        sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      }));
      let panel = null;
      if (k === 'sample' && w === 1440) {
        await p.fill('#mq', 'b@example');
        const shown = await p.$$eval('#mt tbody tr', (rs) => rs.filter((r) => !r.hidden).length);
        await p.fill('#mq', '');
        await p.click('#mt thead th:nth-child(6)'); // pages over 30 days
        const order = await p.$$eval('#mt tbody tr td:nth-child(6)', (td) => td.map((x) => +x.dataset.v));
        await p.click('#mt tbody tr:first-child');
        panel = { shown, order, open: await p.$eval('#panel', (d) => d.open), text: await p.$eval('#panel', (d) => d.textContent) };
        await p.keyboard.press('Escape');
      }
      await ctx.close();
      check(`browser ${k} ${w}px: runs clean, all ${SECTIONS.length} sections shown, no sideways scroll`, () => {
        assert.deepEqual(errs, []);
        assert.equal(r.count, SECTIONS.length);
        assert.deepEqual(r.hidden, []);
        assert.ok(r.sideways <= 0, `scrolls sideways by ${r.sideways}px`);
      });
      if (panel) {
        check('browser sample: search, sort and the member panel', () => {
          assert.equal(panel.shown, 1, 'search for one email');
          assert.deepEqual(panel.order, [...panel.order].sort((a, b) => b - a), 'sorted by pages, most first');
          assert.ok(panel.open, 'panel opened');
          assert.ok(panel.text.includes('المزايا') && panel.text.includes('@example.com'));
        });
      }
    }
  }
  await browser.close();
}
rmSync(dir, { recursive: true, force: true });
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
