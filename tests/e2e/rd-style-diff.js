#!/usr/bin/env node
/*
 * Compare two folders written by rd-style-snap.js (cleanup step A0).
 *
 *   node tests/e2e/rd-style-diff.js <old> <new>      # exit 1 on any difference
 *   MAX=40 node tests/e2e/rd-style-diff.js a b       # lines printed per capture (default 60; all are counted)
 *
 * Each difference is printed as   <state@size>  <element path>  <property>: <old> → <new>
 * A capture in one folder only, or that failed in either run (manifest.json), counts as a difference too.
 * MASK: properties that change by themselves between two runs of the same tree; they are not compared. Empty: two
 * runs of the whole matrix on the same tree gave no difference, because rd-style-snap.js holds those things still
 * instead (see its header: frozen clock and random numbers, the reading clock stopped, a fixed «وقفت هنا», the marks
 * drawn again once the zoom settled, animations finished).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const MASK = new Set([]);
const MAX = +(process.env.MAX || 60);

const [A, B] = process.argv.slice(2);
if (!A || !B) {
  console.error('usage: node tests/e2e/rd-style-diff.js <old folder> <new folder>');
  process.exit(2);
}
const load = (dir, f) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f))).toString());
const list = (dir) => fs.readdirSync(dir).filter((f) => f.endsWith('.json.gz')).sort();
const manifest = (dir) => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')); } catch (e) { return { failed: [], errors: [] }; } };

let total = 0, files = 0;
const out = (s) => process.stdout.write(s + '\n');
for (const [dir, m] of [[A, manifest(A)], [B, manifest(B)]]) {
  for (const f of m.failed || []) out(`${f}  (failed in ${dir})`), total++;
  for (const e of m.errors || []) out(`page error in ${dir}: ${String(e).split('\n')[0]}`), total++;
}
const fa = list(A), fb = list(B);
for (const f of fa.filter((x) => !fb.includes(x))) out(`${f.replace('.json.gz', '')}  only in ${A}`), total++;
for (const f of fb.filter((x) => !fa.includes(x))) out(`${f.replace('.json.gz', '')}  only in ${B}`), total++;
for (const f of fa.filter((x) => fb.includes(x))) {
  const a = load(A, f), b = load(B, f), name = f.replace('.json.gz', '');
  const lines = [];
  // values left out of a node are the reference's; each file carries its own reference
  const val = (s, n, k) => (k in n ? n[k] : k[0] === '@' ? '' : s.ref[k] === undefined ? '' : s.ref[k]);
  for (const key of new Set([...Object.keys(a.nodes), ...Object.keys(b.nodes)])) {
    const na = a.nodes[key], nb = b.nodes[key];
    if (!na || !nb) {
      lines.push(`${key}  ${na ? 'gone' : 'new'}`);
      continue;
    }
    for (const k of new Set([...Object.keys(na), ...Object.keys(nb)])) {
      if (MASK.has(k)) continue;
      const va = val(a, na, k), vb = val(b, nb, k);
      if (va !== vb) lines.push(`${key}  ${k}: ${va} → ${vb}`);
    }
  }
  for (const k of new Set([...Object.keys(a.ref), ...Object.keys(b.ref)])) if (!MASK.has(k) && a.ref[k] !== b.ref[k]) lines.push(`(reference)  ${k}: ${a.ref[k]} → ${b.ref[k]}`);
  if (!lines.length) continue;
  files++;
  total += lines.length;
  out(`== ${name}: ${lines.length} difference${lines.length > 1 ? 's' : ''}`);
  for (const l of lines.slice(0, MAX)) out(`${name}  ${l}`);
  if (lines.length > MAX) out(`${name}  … ${lines.length - MAX} more`);
}
out(total ? `${total} difference(s) in ${files} capture(s) of ${fa.length}` : `no differences (${fa.length} captures)`);
process.exitCode = total ? 1 : 0;
