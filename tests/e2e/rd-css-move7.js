#!/usr/bin/env node
/*
 * Cleanup step A7, first half (.ui-climb/notes55, Fable's plan A): the page marks that A1 left in the inline <style>
 * of site/index.html move word for word to the top of site/reader.css.
 *
 *   node tests/e2e/rd-css-move7.js            # check: exit 1 unless the move is exact (see below)
 *   node tests/e2e/rd-css-move7.js --write    # make the move from BASE (rewrites site/index.html, site/reader.css)
 *   node tests/e2e/rd-css-move7.js --cascade  # also write old/new "inline + reader.css" files for rd-css-fold.js
 *
 * It holds for the move itself and stops matching once the moved rules are folded: check later steps with
 * rd-css-fold.js and rd-style-snap.js, as for A2 on.
 *
 * What moves: every rule whose selectors each name a page mark (.pg, .pill-edge, .place-line, .hlb, .rx-m, .pl-tab,
 * .pinb: the class itself, anywhere in the selector) or the reader (.rd, .rd-…, #reader, as A1), at least one of them
 * a mark, in its present order, with the comments right before it. A rule whose list also names something else
 * (`.hl-tag i, .pinb i`) stays. Groups and section banners as in rd-css-check.js (A1): a mixed @media is split, the
 * same query written again around the marks' part; a banner that stays inline is copied above the first rule it
 * heads. The moved rules go at the top of reader.css, after its header and before every rule already there: since
 * A1 every one of them came before the reader's rules, and still does.
 * What stays: every other rule, @keyframes, and the rules in KEEP (order dependencies: a later inline rule of the
 * same specificity sets the same property on the same element).
 *
 * The check reads BASE's index.html and reader.css from git and compares rule by rule (a rule = its whole text, with
 * the chain of @media/@supports around it):
 *   - reader.css holds BASE's moved rules in BASE's order, then exactly BASE's reader.css rules;
 *   - the inline <style> holds exactly the rest, in BASE's order;
 *   - outside <style> index.html did not change.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const L = require('./rd-css-lib');
const A1 = require('./rd-css-check');

const BASE = process.env.BASE || '031c279'; // the branch before the move (A6)
const ROOT = path.resolve(__dirname, '..', '..');
const INDEX = path.join(ROOT, 'site', 'index.html');
const READER = path.join(ROOT, 'site', 'reader.css');
const MARKS = /(?:^|[^\w-])\.(?:pg|pill-edge|place-line|hlb|rx-m|pl-tab|pinb)(?![\w-])/;
const KEEP = [];

const bare = (sel) => sel.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');
const namesMark = (one) => MARKS.test(bare(one));
const isMarkRule = (item) => {
  if (item.t !== 'r') return false;
  const sels = L.splitSelectors(item.sel);
  return sels.some(namesMark) && sels.every((one) => namesMark(one) || L.namesReader(one));
};
const keyOf = (conds, sel) => conds.join(' | ') + ' :: ' + sel;
const sets = (item, prop) => new RegExp('(^|[{;\\s])' + prop + '\\s*:').test(item.body || '');
const kept = (item, conds) => KEEP.some((k) => k.key === keyOf(conds, item.sel) && (!k.prop || sets(item, k.prop)));
const moves = (item, conds) => isMarkRule(item) && !kept(item, conds);
// A1's KEEP rules name only the reader, so none of them can move here (isMarkRule needs a mark)
for (const k of A1.KEEP) if (MARKS.test(k.key.split(' :: ')[1])) throw new Error('an A1 KEEP rule names a mark: ' + k.key);
const BANNER = /^\/\*\s*(-{3,}|={3,})/;

const styleSpan = (html) => {
  const a = html.indexOf('<style>');
  const b = html.indexOf('</style>');
  if (a < 0 || b < a) throw new Error('no <style> in index.html');
  return [a + '<style>'.length, b];
};
function flatten(s, items, conds = []) {
  const out = [];
  for (const it of items) {
    if (it.t === 'c') continue;
    if (it.t === 'g') out.push(...flatten(s, it.kids, [...conds, it.prelude]));
    else out.push({ cond: conds.join(' | '), text: s.slice(it.a, it.b), sel: it.sel, item: it, conds });
  }
  return out;
}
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
  if (lead.length) out.push({ a: lead[0].a, b: lead[lead.length - 1].b, item: null, lead });
  return out;
}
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

// the reader.css header A1 wrote (its first comment), then the rest
function headOf(css) {
  const m = /^\/\*[\s\S]*?\*\/\n/.exec(css);
  if (!m) throw new Error('reader.css has no header comment');
  return [m[0], css.slice(m[0].length)];
}
const MARK_HEAD = `
/* ==== page marks (cleanup step A7): moved word for word from index.html's <style>, in the same order, ahead of
   every reader rule below (they came before all of them since A1). tests/e2e/rd-css-move7.js checks the move. ==== */
`;
const MARK_END = `
/* ==== end of the page marks moved in A7 ==== */
`;

function split(html, oldCss) {
  const [sa, sb] = styleSpan(html);
  const s = html;
  const cuts = [];
  const css = [];
  let banner = null, bannerUsed = false;
  const textOf = (u) => s.slice(u.a, u.b);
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
      const lead = u.lead.map((c) => s.slice(c.a, c.b));
      css.push(...lead, partOf(it, []));
    }
  }
  cuts.sort((x, y) => y[0] - x[0]);
  let out = s;
  for (let i = 0; i < cuts.length; i++) {
    if (i && cuts[i][1] > cuts[i - 1][0]) throw new Error('overlapping cuts at ' + cuts[i][0]);
    out = out.slice(0, cuts[i][0]) + out.slice(cuts[i][1]);
  }
  const [head, rest] = headOf(oldCss);
  return { html: out, css: head + MARK_HEAD + css.join('\n') + '\n' + MARK_END + rest };
}

function check(baseHtml, baseCss, html, css) {
  const errs = [];
  const [ba, bb] = styleSpan(baseHtml);
  const base = flatten(baseHtml, L.parse(baseHtml, ba, bb));
  const isMoved = (r) => r.item.t === 'r' && moves(r.item, r.conds);
  const want = { moved: base.filter(isMoved).concat(flatten(baseCss, L.parse(baseCss))), kept: base.filter((r) => !isMoved(r)) };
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
  const outside = (h) => { const [a, b] = styleSpan(h); return h.slice(0, a) + h.slice(b); };
  if (outside(html) !== outside(baseHtml)) errs.push('index.html changed outside <style>');
  const held = base.filter((r) => r.item.t === 'r' && isMarkRule(r.item) && !moves(r.item, r.conds));
  for (const k of KEEP) if (!held.some((r) => keyOf(r.conds, r.item.sel) === k.key)) errs.push(`KEEP matches no mark rule: ${k.key}${k.prop ? ' (' + k.prop + ')' : ''}`);
  // rules that name a mark but stay because their list also names something else
  const mixed = base.filter((r) => r.item.t === 'r' && !isMarkRule(r.item) && L.splitSelectors(r.item.sel).some(namesMark));
  return { errs, held, mixed, moved: base.filter(isMoved).length, rules: base.filter((r) => r.item.t === 'r').length };
}

// the inline <style> followed by reader.css: the whole cascade the two make, for rd-css-fold.js
const cascade = (html, css) => { const [a, b] = styleSpan(html); return html.slice(a, b) + '\n' + css; };

function main() {
  const show = (f) => execFileSync('git', ['show', `${BASE}:${f}`], { cwd: ROOT, maxBuffer: 64 << 20 }).toString();
  const baseHtml = show('site/index.html');
  const baseCss = show('site/reader.css');
  if (process.argv.includes('--write')) {
    const r = split(baseHtml, baseCss);
    fs.writeFileSync(INDEX, r.html);
    fs.writeFileSync(READER, r.css);
    console.log(`wrote site/index.html (${r.html.split('\n').length} lines) and site/reader.css (${r.css.split('\n').length} lines)`);
  }
  const html = fs.readFileSync(INDEX, 'utf8'), css = fs.readFileSync(READER, 'utf8');
  if (process.argv.includes('--cascade')) {
    const dir = process.env.CASCADE || path.join(ROOT, '.ui-climb', 'a7');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'old.css'), cascade(baseHtml, baseCss));
    fs.writeFileSync(path.join(dir, 'new.css'), cascade(html, css));
    console.log(`cascades in ${dir}: node tests/e2e/rd-css-fold.js ${path.join(dir, 'old.css')} ${path.join(dir, 'new.css')}`);
  }
  const res = check(baseHtml, baseCss, html, css);
  console.log(`${BASE}: ${res.rules} rules in the inline <style>; ${res.moved} page-mark rules moved to reader.css, ${res.held.length} kept inline for order`);
  for (const r of res.held) console.log(`  kept inline: ${r.cond ? '[' + r.cond + '] ' : ''}${r.item.sel}  (line ${baseHtml.slice(0, r.item.a).split('\n').length} of ${BASE})`);
  for (const r of res.mixed) console.log(`  names something else too, stays: ${r.cond ? '[' + r.cond + '] ' : ''}${r.item.sel}  (line ${baseHtml.slice(0, r.item.a).split('\n').length})`);
  if (res.errs.length) {
    console.log('FAIL\n  ' + res.errs.join('\n  '));
    process.exit(1);
  }
  console.log('OK: reader.css holds the moved marks in order, then its own rules; the inline rest is unchanged');
}

if (require.main === module) main();
module.exports = { split, check, KEEP, isMarkRule };
