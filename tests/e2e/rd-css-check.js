#!/usr/bin/env node
/*
 * Cleanup step A1 (.ui-climb/notes55, Fable's plan A): the reader's CSS moved word for word from the inline <style>
 * of site/index.html to site/reader.css.
 *
 *   node tests/e2e/rd-css-check.js            # check: exit 1 unless the move is exact (see below)
 *   node tests/e2e/rd-css-check.js --write    # make the move from BASE (rewrites site/index.html, site/reader.css)
 *
 * It holds for the move itself (e1d5f36) and stops matching once reader.css is folded (A2 on): check those steps
 * with rd-css-fold.js (the cascade) and rd-style-snap.js (the browser), e.g. `git show e1d5f36:site/reader.css`.
 *
 * What moves: every rule whose selectors all name .rd, .rd-… or #reader (lib: rd-css-lib.js), in its present order,
 * with the comments right before it. A @media/@supports block that holds only such rules moves whole; one that
 * mixes them with other rules is split, the same query written again in reader.css around the reader's part.
 * A section banner (a comment that starts with ---- or ====) that stays inline is copied above the first rule it
 * heads in reader.css, marked «(the rest of this section stays in index.html)».
 * What stays: every other rule, @keyframes, and the rules in KEEP (order dependencies found by rd-style-snap.js).
 *
 * The check reads BASE's index.html from git and compares rule by rule (a rule = its whole text, with the chain of
 * @media/@supports around it):
 *   - reader.css holds exactly BASE's moved rules, in BASE's order;
 *   - the inline <style> holds exactly the rest (rules, @keyframes, …), in BASE's order;
 *   - outside <style> nothing changed but one new line, <link rel="stylesheet" href="reader.css">, right after
 *     </style> and before ink.css.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const L = require('./rd-css-lib');

const BASE = process.env.BASE || '5f5a443'; // main before the move
const ROOT = path.resolve(__dirname, '..', '..');
const INDEX = path.join(ROOT, 'site', 'index.html');
const READER = path.join(ROOT, 'site', 'reader.css');
const LINK = '<link rel="stylesheet" href="reader.css">';
/* Reader rules that stay inline: a later inline rule of the same specificity sets the same property on the same
   element, so in reader.css (after all the inline CSS) they would win where they lost before. key: the @media chain
   and the selector (`@media (…) | … :: selector`, '' for no @media); prop: only the rules with that key that set it. */
const KEEP = [
  // rd-style-diff.js: the zoom menu's text-size switch (#rd-wfit) is also a .seg; «.seg button.on, .segs button.on
  // { background: var(--seg-on) }» (round 52, after the reader) gives the picked one its background
  { key: ' :: .rd-wfit button.on', why: '.seg button.on sets its background later' },
  // found by reading, not by the snapshot (it never asks for less motion): «@media (prefers-reduced-motion: reduce)
  // { .rd-top, .rd-bot, .tool { transition: none } }» and «{ .rd-focus, .rf-arc, .rf-ring, .rd-foffer { … } }» stay
  // inline (they name other things too) and must still win over the bars' and the focus cards' transitions
  { key: ' :: .rd-top', prop: 'transition', why: 'reduced motion turns its transition off later' },
  { key: ' :: .rd-bot', prop: 'transition', why: 'reduced motion turns its transition off later' },
  { key: ' :: .rd-top, .rd-bot', prop: 'transition', why: 'reduced motion turns its transition off later' },
  { key: ' :: .rd-focus', prop: 'transition', why: 'reduced motion turns its transition off later' },
  { key: ' :: .rd-foffer', prop: 'transition', why: 'reduced motion turns its transition off later' },
];

const styleSpan = (html) => {
  const a = html.indexOf('<style>');
  const b = html.indexOf('</style>');
  if (a < 0 || b < a) throw new Error('no <style> in index.html');
  return [a + '<style>'.length, b];
};
const keyOf = (conds, sel) => conds.join(' | ') + ' :: ' + sel;
const sets = (item, prop) => new RegExp('(^|[{;\\s])' + prop + '\\s*:').test(item.body || '');
const kept = (item, conds) => KEEP.some((k) => k.key === keyOf(conds, item.sel) && (!k.prop || sets(item, k.prop)));
const moves = (item, conds) => L.isReaderRule(item) && !kept(item, conds);
const BANNER = /^\/\*\s*(-{3,}|={3,})/;

/* Every rule and other at-rule in order, with the chain of groups around it: [{cond, text, sel?}] */
function flatten(s, items, conds = []) {
  const out = [];
  for (const it of items) {
    if (it.t === 'c') continue;
    if (it.t === 'g') out.push(...flatten(s, it.kids, [...conds, it.prelude]));
    else out.push({ cond: conds.join(' | '), text: s.slice(it.a, it.b), sel: it.sel, item: it, conds });
  }
  return out;
}

/* ------------------------------------------------------------------ the move */
// how much of a group moves: 'all' | 'none' | 'some'
function share(items, conds) {
  let yes = 0, no = 0;
  for (const it of items) {
    if (it.t === 'c') continue;
    if (it.t === 'g') {
      const k = share(it.kids, [...conds, it.prelude]);
      if (k !== 'none') yes++;
      if (k !== 'all') no++;
    } else if (it.t === 'r' && moves(it, conds)) yes++;
    else no++;
  }
  return !yes ? 'none' : !no ? 'all' : 'some';
}

/* Items with their comments: a comment on its own line(s) goes with the item after it; one on the same line as the
   item before it (a trailing remark) goes with that item. -> [{a, b, item, lead: [comments]}] (a..b spans all) */
function units(s, items) {
  const out = [];
  let lead = [];
  for (const it of items) {
    if (it.t === 'c') {
      const prev = out[out.length - 1];
      if (!lead.length && prev && !s.slice(prev.b, it.a).includes('\n')) {
        prev.b = it.b;
        continue;
      }
      lead.push(it);
      continue;
    }
    out.push({ a: lead.length ? lead[0].a : it.a, b: it.b, item: it, lead });
    lead = [];
  }
  if (lead.length) out.push({ a: lead[0].a, b: lead[lead.length - 1].b, item: null, lead }); // comments at the end
  return out;
}

// a span grown to whole lines when it fills them, else with the blanks before it on its line
function grow(s, a, b) {
  let ls = a;
  while (ls > 0 && (s[ls - 1] === ' ' || s[ls - 1] === '\t')) ls--;
  let le = b;
  while (le < s.length && (s[le] === ' ' || s[le] === '\t')) le++;
  if ((ls === 0 || s[ls - 1] === '\n') && (le === s.length || s[le] === '\n')) return [ls, Math.min(s.length, le + 1)];
  return [ls, b];
}
const indentOf = (s, a) => {
  let i = a;
  while (i > 0 && (s[i - 1] === ' ' || s[i - 1] === '\t')) i--;
  return i === 0 || s[i - 1] === '\n' ? s.slice(i, a) : null;
};

function split(html) {
  const [sa, sb] = styleSpan(html);
  const s = html;
  const cuts = []; // spans to take out of the inline style
  const css = []; // reader.css, piece by piece
  let banner = null, bannerUsed = false; // the last section banner left inline

  const textOf = (u) => s.slice(u.a, u.b);
  // the reader's part of a group that is split: the same query around it
  function partOf(g, conds) {
    const inner = [...conds, g.prelude];
    const pieces = [];
    for (const u of units(s, g.kids)) {
      if (!u.item) continue;
      const k = u.item.t === 'g' ? share(u.item.kids, [...inner, u.item.prelude]) : moves(u.item, inner) ? 'all' : 'none';
      if (k === 'none') continue;
      if (k === 'all') {
        cuts.push(grow(s, u.a, u.b));
        pieces.push({ text: textOf(u), ind: indentOf(s, u.a) });
      } else pieces.push({ text: partOf(u.item, inner), ind: indentOf(s, u.a) });
    }
    const oneLine = !s.slice(g.a, g.b).includes('\n');
    if (oneLine) return `${g.prelude} { ${pieces.map((p) => p.text).join(' ')} }`;
    return `${g.prelude} {\n${pieces.map((p) => (p.ind == null ? '  ' : p.ind) + p.text).join('\n')}\n}`;
  }

  for (const u of units(s, L.parse(s, sa, sb))) {
    const it = u.item;
    if (!it) continue;
    const k = it.t === 'g' ? share(it.kids, [it.prelude]) : it.t === 'r' && moves(it, []) ? 'all' : 'none';
    if (k === 'none') {
      const b = u.lead.filter((c) => BANNER.test(s.slice(c.a, c.b)));
      if (b.length) (banner = s.slice(b[b.length - 1].a, b[b.length - 1].b)), (bannerUsed = false);
      continue;
    }
    // a blank line before it in index.html: one in reader.css too
    let w = u.a;
    while (w > sa && /\s/.test(s[w - 1])) w--;
    const blank = css.length && (s.slice(w, u.a).match(/\n/g) || []).length >= 2;
    const own = u.lead.some((c) => BANNER.test(s.slice(c.a, c.b)));
    if (own) {
      banner = null;
      if (css.length) css.push('');
    } else if (banner && !bannerUsed) {
      css.push((css.length ? '\n' : '') + banner.replace(/\s*\*\/$/, ' (the rest of this section stays in index.html) */'));
      bannerUsed = true;
    } else if (blank) css.push('');
    if (k === 'all') {
      cuts.push(grow(s, u.a, u.b));
      css.push(textOf(u));
    } else {
      // a split group: its comments stay inline and come here too
      const lead = u.lead.map((c) => s.slice(c.a, c.b));
      css.push(...lead, partOf(it, []));
    }
  }
  // take the cuts out, last first
  cuts.sort((x, y) => y[0] - x[0]);
  let out = s;
  for (let i = 0; i < cuts.length; i++) {
    if (i && cuts[i][1] > cuts[i - 1][0]) throw new Error('overlapping cuts at ' + cuts[i][0]);
    out = out.slice(0, cuts[i][0]) + out.slice(cuts[i][1]);
  }
  const end = out.indexOf('</style>') + '</style>'.length;
  out = out.slice(0, end) + '\n' + LINK + out.slice(end);
  const head = `/* The reader (reader.js): moved word for word from index.html's <style> (cleanup step A1, .ui-climb/notes55),
   in the same order. It loads right after that <style> and before ink.css, which must stay after it.
   tests/e2e/rd-css-check.js checks the move. */\n`;
  return { html: out, css: head + css.join('\n') + '\n' };
}

/* ------------------------------------------------------------------ the check */
function check(baseHtml, html, css) {
  const errs = [];
  const [ba, bb] = styleSpan(baseHtml);
  const base = flatten(baseHtml, L.parse(baseHtml, ba, bb));
  const want = { moved: base.filter((r) => r.item.t === 'r' && moves(r.item, r.conds)), kept: base.filter((r) => !(r.item.t === 'r' && moves(r.item, r.conds))) };
  const [na, nb] = styleSpan(html);
  const got = { kept: flatten(html, L.parse(html, na, nb)), moved: flatten(css, L.parse(css)) };
  for (const k of ['moved', 'kept']) {
    const a = want[k], b = got[k];
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      const x = a[i], y = b[i];
      if (x && y && x.cond === y.cond && x.text === y.text) continue;
      errs.push(`${k === 'moved' ? 'reader.css' : 'inline <style>'} rule ${i + 1}: expected ${x ? `${x.cond ? '[' + x.cond + '] ' : ''}${x.text.slice(0, 120)}` : 'nothing'}\n      found    ${y ? `${y.cond ? '[' + y.cond + '] ' : ''}${y.text.slice(0, 120)}` : 'nothing'}`);
      if (errs.length > 20) break;
    }
  }
  // outside <style>: only the new link
  const outside = (h) => { const [a, b] = styleSpan(h); return h.slice(0, a) + h.slice(b); };
  const end = html.indexOf('</style>') + '</style>'.length;
  if (html.slice(end, end + 1 + LINK.length + 1) !== '\n' + LINK + '\n') errs.push('the reader.css link is not the line right after </style>');
  const ink = html.indexOf('href="ink.css"'), rd = html.indexOf('href="reader.css"');
  if (!(rd > 0 && ink > rd)) errs.push('reader.css must load before ink.css');
  if (outside(html).replace('\n' + LINK, '') !== outside(baseHtml)) errs.push('index.html changed outside <style> (besides the reader.css link)');
  // every KEEP entry holds back at least one reader rule (a typo would quietly let it move)
  const held = base.filter((r) => r.item.t === 'r' && L.isReaderRule(r.item) && !moves(r.item, r.conds));
  for (const k of KEEP) if (!held.some((r) => keyOf(r.conds, r.item.sel) === k.key)) errs.push(`KEEP matches no reader rule: ${k.key}${k.prop ? ' (' + k.prop + ')' : ''}`);
  return { errs, held, moved: want.moved.length, kept: want.kept.length, rules: base.filter((r) => r.item.t === 'r').length };
}

function main() {
  const baseHtml = execFileSync('git', ['show', `${BASE}:site/index.html`], { cwd: ROOT, maxBuffer: 64 << 20 }).toString();
  if (process.argv.includes('--write')) {
    const r = split(baseHtml);
    fs.writeFileSync(INDEX, r.html);
    fs.writeFileSync(READER, r.css);
    console.log(`wrote site/index.html (${r.html.split('\n').length} lines) and site/reader.css (${r.css.split('\n').length} lines)`);
  }
  if (!fs.existsSync(READER)) {
    console.error('site/reader.css is missing');
    process.exit(1);
  }
  const res = check(baseHtml, fs.readFileSync(INDEX, 'utf8'), fs.readFileSync(READER, 'utf8'));
  const keptRules = res.rules - res.moved;
  console.log(`${BASE}: ${res.rules} rules in the inline <style>; ${res.moved} moved to reader.css, ${keptRules} stay inline (${res.held.length} of them reader rules kept for order)`);
  for (const r of res.held) console.log(`  kept inline: ${r.cond ? '[' + r.cond + '] ' : ''}${r.item.sel}  (line ${baseHtml.slice(0, r.item.a).split('\n').length} of ${BASE})`);
  if (res.errs.length) {
    console.log('FAIL\n  ' + res.errs.join('\n  '));
    process.exit(1);
  }
  console.log('OK: reader.css holds exactly the moved rules in order; the inline rest is unchanged');
}

if (require.main === module) main();
module.exports = { split, check, KEEP };
