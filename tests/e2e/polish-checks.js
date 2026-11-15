#!/usr/bin/env node
/* Measured review, no pictures. See README.md for Windows/WSL invocation and measurement limits.
 * Default LANGS=eg,ar,en THEMES=light,dark GROUPS=core,reader,stress,states.
 * OUT=../polish/cov-checks GROUPS=reader ONLY=sideways node tests/e2e/polish-checks.js
 * Violations exit 0, STRICT=1 exits 1. Missing screens/browser errors always exit 1.
 */
'use strict';
process.env.LANGS ||= 'eg,ar,en';
const fs = require('fs');
const path = require('path');
const C = require('./polish-shared');
const { measure } = require('./polish-measure');
const ellipsis = require('./polish-ellipsis.json');
const screens = [];
const severity = (v) => {
  if (v.type === 'overflow') return v.value.excess / 10;
  if (v.type === 'contrast') return 10 * (parseFloat(v.expected.slice(3)) - v.value.ratio);
  if (v.type === 'font-size') return (13 - v.value) * 3;
  if (v.type === 'tap-target') return 44 - Math.min(v.value.width, v.value.height);
  if (v.type === 'clipping') return Math.max(v.value.excessX, v.value.excessY) / 10;
  return v.value.intersection.h;
};
(async () => {
  const run = await C.run({ observe: async (p, screen) => {
    const result = await p.evaluate(measure, { ellipsis });
    screens.push({ ...screen, ...result });
  } });
  const items = screens.flatMap((s) => s.violations.map((v) => ({ screen: s.file.replace(/\.png$/, ''), ...v })));
  const counts = Object.fromEntries(['overflow', 'clipping', 'font-size', 'tap-target', 'contrast', 'bar-overlap'].map((t) => [t, items.filter((x) => x.type === t).length]));
  const worst = items.toSorted((a, b) => severity(b) - severity(a)).slice(0, 10);
  const report = { clock: run.clock, seed: run.seed, elapsedSeconds: run.elapsedSeconds, groups: run.groups, langs: run.langs, themes: run.themes, toolingFailed: run.toolingFailed, missing: run.missing, errors: run.errors, violations: items.length, counts, worst, screens };
  fs.writeFileSync(path.join(C.OUT, 'polish-checks.json'), JSON.stringify(report, null, 2) + '\n');
  const lines = [
    `${screens.length} screens; ${items.length} violations; ${run.elapsedSeconds}s`,
    ...Object.entries(counts).map(([k, n]) => `${k}: ${n}`),
    `Contrast skips: ${screens.reduce((n, s) => n + s.skipped.filter((x) => x.check === 'contrast').length, 0)} (see JSON for image/gradient/compositing reasons)`,
    `Tooling errors: ${run.toolingFailed ? 'YES — inspect checks-manifest.json' : 'none'}`,
    '', 'Ten worst measured items (heuristic ranking, repeated screens retained):',
    ...worst.map((v) => `${v.screen} | ${v.type} | ${v.selector} | ${JSON.stringify(v.value)} | rect ${JSON.stringify(v.rect)}`),
    '', 'Sideways reader:',
    ...screens.filter((s) => s.metrics.sidewaysReader).map((s) => `${s.file.replace(/\.png$/, '')}: ${JSON.stringify(s.metrics.sidewaysReader)}`),
  ];
  fs.writeFileSync(path.join(C.OUT, 'polish-checks.txt'), lines.join('\n') + '\n');
  console.log(lines.slice(0, 20).join('\n'));
  process.exitCode = run.toolingFailed || (process.env.STRICT === '1' && items.length) ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
