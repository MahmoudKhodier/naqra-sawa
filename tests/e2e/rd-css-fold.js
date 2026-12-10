#!/usr/bin/env node
/*
 * The reader's CSS folds (cleanup steps A2 on, .ui-climb/notes55 plan A): proof from the cascade's own rules that an
 * edit of site/reader.css that only folds, moves or drops dead declarations changes nothing. rd-style-snap.js is the
 * proof in a browser; this one also covers what the snapshot never drives (reduced motion, :hover on a phone, …).
 *
 *   node tests/e2e/rd-css-fold.js                 # HEAD's site/reader.css → the working tree's
 *   node tests/e2e/rd-css-fold.js <old> [<new>]   # a git revision or a file each (new: the working tree's)
 *
 * Each rule is cut into entries: one selector of its list × one declaration, with the chain of @media/@supports
 * around it. Then:
 *   1. Dead entries are dropped on both sides: a later entry with the same selector, the same chain and the same
 *      property, at least as important, always beats it (it matches the same elements under the same conditions).
 *   2. The live entries must be the same on both sides (selector, chain, property, value, !important).
 *   3. Order: for every two live entries whose order flipped, it reports the pair when it could decide an element's
 *      value: the same specificity, the same importance, properties that overlap (a shorthand and its longhands, by
 *      family: padding*, margin*, border*, inset/top/…, font*, grid*, …) and subjects that could be one element
 *      (the same pseudo-element; the last compound's classes, ids and tags carried together by some element of the
 *      snapshot's DOM, see loadDom, or not known to differ).
 *   Every pair found is printed for a look by eye; exit 1 on any difference or pair. KNOWN lists pairs checked by eye.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const L = require('./rd-css-lib');

const ROOT = path.resolve(__dirname, '..', '..');
const FILE = 'site/reader.css';

const read = (spec) => {
  if (spec && fs.existsSync(spec)) return fs.readFileSync(spec, 'utf8');
  if (!spec) return fs.readFileSync(path.join(ROOT, FILE), 'utf8');
  return execFileSync('git', ['show', `${spec}:${FILE}`], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
};

/* ---------------------------------------------------------------- declarations */
function decls(body) {
  const out = [];
  let depth = 0, from = 0;
  const push = (s) => {
    s = s.replace(/\/\*[\s\S]*?\*\//g, ' ').trim();
    if (!s) return;
    const c = s.indexOf(':');
    if (c < 0) throw new Error('bad declaration: ' + s);
    let prop = s.slice(0, c).trim().toLowerCase();
    let value = s.slice(c + 1).trim();
    let imp = false;
    const m = /!\s*important\s*$/i.exec(value);
    if (m) {
      imp = true;
      value = value.slice(0, m.index).trim();
    }
    out.push({ prop, value: value.replace(/\s+/g, ' '), imp });
  };
  for (let i = 0; i < body.length; i++) {
    if (body[i] === '/' && body[i + 1] === '*') {
      i = body.indexOf('*/', i + 2) + 1;
      continue;
    }
    if (body[i] === '"' || body[i] === "'") {
      const q = body[i];
      i++;
      while (i < body.length && body[i] !== q) i += body[i] === '\\' ? 2 : 1;
      continue;
    }
    if (body[i] === '(') depth++;
    else if (body[i] === ')') depth--;
    else if (body[i] === ';' && !depth) {
      push(body.slice(from, i));
      from = i + 1;
    }
  }
  push(body.slice(from));
  return out;
}

/* ---------------------------------------------------------------- selectors */
const norm = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\s+/g, ' ').replace(/\s*([>+~,])\s*/g, ' $1 ').replace(/\( /g, '(').replace(/ \)/g, ')').trim();

// [a, b, c] for one complex selector (Selectors 4: :is/:not/:has take their most specific argument, :where none)
function specificity(sel) {
  let a = 0, b = 0, c = 0;
  let i = 0;
  const s = sel;
  while (i < s.length) {
    const ch = s[i];
    if (ch === '#') {
      a++;
      i++;
      while (i < s.length && /[\w-]/.test(s[i])) i++;
    } else if (ch === '.') {
      b++;
      i++;
      while (i < s.length && /[\w-]/.test(s[i])) i++;
    } else if (ch === '[') {
      b++;
      let d = 0;
      for (; i < s.length; i++) {
        if (s[i] === '[') d++;
        else if (s[i] === ']' && --d === 0) break;
      }
      i++;
    } else if (ch === ':') {
      if (s[i + 1] === ':') {
        c++;
        i += 2;
        while (i < s.length && /[\w-]/.test(s[i])) i++;
        continue;
      }
      i++;
      let name = '';
      while (i < s.length && /[\w-]/.test(s[i])) name += s[i++];
      name = name.toLowerCase();
      let arg = null;
      if (s[i] === '(') {
        let d = 0, j = i;
        for (; j < s.length; j++) {
          if (s[j] === '(') d++;
          else if (s[j] === ')' && --d === 0) break;
        }
        arg = s.slice(i + 1, j);
        i = j + 1;
      }
      if (['before', 'after', 'first-line', 'first-letter', 'placeholder', 'selection', 'marker'].includes(name)) c++;
      else if (name === 'where') continue;
      else if (['is', 'not', 'has', 'matches'].includes(name)) {
        let best = [0, 0, 0];
        for (const one of L.splitSelectors(arg)) {
          const x = specificity(one.replace(/^\s*[>+~]\s*/, ''));
          if (cmp(x, best) > 0) best = x;
        }
        a += best[0];
        b += best[1];
        c += best[2];
      } else b++;
    } else if (/[a-zA-Z]/.test(ch)) {
      c++;
      while (i < s.length && /[\w-]/.test(s[i])) i++;
    } else i++; // combinators, *, spaces
  }
  return [a, b, c];
}
function cmp(x, y) {
  for (let k = 0; k < 3; k++) if (x[k] !== y[k]) return x[k] - y[k];
  return 0;
}

// the last compound, outside any (): its own classes, ids, tag and pseudo-element
function subject(sel) {
  let d = 0, from = 0;
  for (let i = 0; i < sel.length; i++) {
    if (sel[i] === '(' || sel[i] === '[') d++;
    else if (sel[i] === ')' || sel[i] === ']') d--;
    else if (!d && /[\s>+~]/.test(sel[i])) from = i + 1;
  }
  let last = sel.slice(from);
  let top = '';
  d = 0;
  for (const ch of last) {
    if (ch === '(' || ch === '[') d++;
    if (!d) top += ch;
    if (ch === ')' || ch === ']') d--;
  }
  const pe = (/::?(before|after|placeholder|marker|first-line|first-letter)\b/.exec(top) || [])[1] || '';
  const cls = new Set((top.match(/\.[\w-]+/g) || []).map((x) => x.slice(1)));
  const ids = new Set((top.match(/#[\w-]+/g) || []).map((x) => x.slice(1)));
  const tag = (/^[a-zA-Z][\w-]*/.exec(top) || [])[0] || '';
  return { pe, cls, ids, tag };
}
/* Classes the reader gives one element at most (an element never carries two of these): the components. Two
   subjects whose components differ are two elements. */
const COMPONENTS = ['rd-pg', 'rd-bot', 'rd-top', 'rd-botrow', 'rd-tools', 'tool', 'rd-dockb', 'rd-lookb', 'rd-hint',
  'rd-cheer', 'rd-browse', 'rd-prompt', 'rd-focus', 'rd-foffer', 'rd-orient', 'rd-panel', 'rd-mk', 'rd-title', 'rd-hstrip',
  'rd-wprog', 'rd-wline', 'rd-acts', 'rd-today', 'rd-map', 'rd-wfit', 'rd-zm', 'rd-scroll', 'rd-pages', 'rd-face',
  'rd-sptip', 'rd-szhint', 'pg', 'pg-ov', 'pill-edge', 'rx-m', 'hlb', 'place-line', 'pl-tab', 'ib', 'rd-lookt', 'rd-wtag',
  'hint-x', 'tool-eye-w', 'rd-ahead', 'rd-load', 'rd-turn', 'rd'];
// a tool button (.tool) may also be .tool-eye, .tool-hd, .rd-dockb (rd-dockb is a .tool with its own class) …
const SAME = [['tool', 'rd-dockb'], ['tool', 'rd-lookb'], ['tool', 'rd-map'], ['ib', 'rd-lookt'], ['ib', 'zl'], ['tool', 'rd-picsb'], ['ib', 'rd-bm']];
const pairOk = (x, y) => SAME.some(([p, q]) => (p === x && q === y) || (p === y && q === x));
/* The elements the reader really has: tag, id and classes of every element in a rd-style-snap.js folder (DOM=,
   default .ui-climb/rd-snap/base). Two subjects are one element only if some element carries both; a subject
   that no element carries is kept (it may be a state the matrix doesn't open). */
let ELS = null;
function loadDom() {
  const dir = process.env.DOM || path.join(ROOT, '.ui-climb', 'rd-snap', 'base');
  if (!fs.existsSync(dir)) return;
  const zlib = require('zlib');
  const seen = new Set();
  ELS = [];
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.json.gz'))) {
    const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(dir, f))));
    for (const [p, n] of Object.entries(j.nodes)) {
      if (p.includes('::')) continue;
      const seg = p.split('>').pop();
      const m = /^([a-zA-Z][\w-]*)?(?:#([\w-]+))?/.exec(seg);
      const tag = (m[1] || '').toLowerCase(), id = m[2] || '';
      const cls = String(n['@class'] || '').split(/\s+/).filter(Boolean).sort();
      const k = tag + '#' + id + '.' + cls.join('.');
      if (seen.has(k)) continue;
      seen.add(k);
      ELS.push({ tag, id, cls: new Set(cls) });
    }
  }
  for (const b of BUILT) {
    const [, tag, cls] = /^(\w+)((?:\.[\w-]+)*)$/.exec(b);
    ELS.push({ tag, id: '', cls: new Set(cls.split('.').filter(Boolean)) });
  }
}
/* Elements reader.js builds (tag and every class, as written in its templates) in states the snapshot's matrix never
   opens, so that they count as known elements too (cleanup A4/A5): the cards' insides (looking around, the landscape
   hint, the focus offer, the end-of-portion question), the keyboard card's rows, a private book's lock, a station's
   square in the portion bar. */
const BUILT = ['span.rb-t', 'span.rb-acts', 'span.ro-t', 'button.lnk.ro-never', 'span.rfo-t', 'button.lnk.rfo-never',
  'span.rd-out-qt', 'div.kb-rows', 'span.rd-lock', 'button.ib.rd-bm.on', 'div.rd-orient.in', 'div.rd-foffer.in', 'i.se', 'i.r.se', 'i.c.se', 'i.c.r.se', 'i.o.se', 'i.c.o.se'];
/* The reader's root states a selector asks for on the `.rd` compound: classes it needs and classes it forbids
   (`:not(.x)`). `.rd.land …` and `.rd:not(.land) …` never hold together. */
function rootState(sel) {
  const m = /(?:^|[\s>+~])((?:[^\s>+~()]|\([^()]*\))*\.rd(?![\w-])(?:[^\s>+~()]|\([^()]*\))*)/.exec(sel);
  if (!m) return { need: new Set(), not: new Set() };
  const c = m[1];
  const not = new Set([...c.matchAll(/:not\(\.([\w-]+)\)/g)].map((x) => x[1]));
  const need = new Set((c.replace(/:[\w-]+\([^()]*\)/g, '').match(/\.[\w-]+/g) || []).map((x) => x.slice(1)));
  return { need, not };
}
const exclusive = (a, b) => {
  const x = rootState(a), y = rootState(b);
  return [...x.need].some((k) => y.not.has(k)) || [...y.need].some((k) => x.not.has(k));
};
const carries = (el, s) => (!s.tag || s.tag === el.tag) && [...s.ids].every((i) => i === el.id) && [...s.cls].every((c) => el.cls.has(c));
function sameElement(s, t) {
  if (s.pe !== t.pe) return false;
  if (ELS && (s.cls.size || s.ids.size) && (t.cls.size || t.ids.size)) {
    const sa = ELS.some((el) => carries(el, s)), ta = ELS.some((el) => carries(el, t));
    if (sa && ta) return ELS.some((el) => carries(el, s) && carries(el, t));
  }
  if (s.tag && t.tag && s.tag !== t.tag) return false;
  for (const i of s.ids) for (const j of t.ids) if (i !== j) return false;
  const cs = [...s.cls].filter((c) => COMPONENTS.includes(c));
  const ct = [...t.cls].filter((c) => COMPONENTS.includes(c));
  for (const x of cs) for (const y of ct) if (x !== y && !pairOk(x, y)) return false;
  // a tag subject (input, span, b, i) against a component class: a component is never an input/span here, but be safe
  return true;
}

/* ---------------------------------------------------------------- properties */
const FAM = [
  [/^(-webkit-)?backdrop-filter$/, 'backdrop-filter'],
  [/^padding/, 'padding'], [/^margin/, 'margin'], [/^border-.*radius$|^border-radius/, 'radius'], [/^border/, 'border'],
  [/^(inset|top|right|bottom|left)(-|$)/, 'inset'], [/^font|^line-height$/, 'font'], [/^background/, 'background'],
  [/^grid/, 'grid'], [/^(row-|column-)?gap$/, 'gap'], [/^flex/, 'flex'], [/^transition/, 'transition'],
  [/^animation/, 'animation'], [/^overflow/, 'overflow'], [/^(place|align|justify)-/, 'align'],
  [/^outline/, 'outline'], [/^text-decoration/, 'text-decoration'], [/^list-style/, 'list-style'],
  [/^(-webkit-)?mask/, 'mask'], [/^(-webkit-)?user-select$/, 'user-select'], [/^scroll-snap/, 'scroll-snap'],
  [/^(-webkit-)?line-clamp$|^-webkit-box-orient$/, 'clamp'], [/^columns?(-|$)/, 'columns'],
];
// a shorthand and every longhand it sets (only the ones the reader uses; `font` and `border` leave out the parts
// whose reset is in doubt)
const COVERS = {
  padding: /^padding-(top|right|bottom|left|inline|block)(-start|-end)?$/,
  'padding-inline': /^padding-inline-(start|end)$/, 'padding-block': /^padding-block-(start|end)$/,
  margin: /^margin-(top|right|bottom|left|inline|block)(-start|-end)?$/,
  'margin-inline': /^margin-inline-(start|end)$/, 'margin-block': /^margin-block-(start|end)$/,
  inset: /^(top|right|bottom|left|inset-(inline|block)(-start|-end)?)$/,
  border: /^border-(top|right|bottom|left|inline|block)?(-start|-end)?-?(color|style|width)?$/,
  'border-block': /^border-(top|bottom|block-start|block-end)(-color|-style|-width)?$|^border-block-(color|style|width)$/,
  'border-inline': /^border-(left|right|inline-start|inline-end)(-color|-style|-width)?$|^border-inline-(color|style|width)$/,
  background: /^background-(color|image|position|size|repeat|attachment|origin|clip)$/,
  font: /^(font-(size|weight|family|style)|line-height)$/,
  gap: /^(row|column)-gap$/, flex: /^flex-(grow|shrink|basis)$/,
  'grid-template': /^grid-template-(areas|columns|rows)$/,
  'place-items': /^(align|justify)-items$/, overflow: /^overflow-[xy]$/,
};
const LONG = { gap: ['row-gap', 'column-gap'] }; // a shorthand dead once all of these come later
const covers = (short, long) => short !== long && !!COVERS[short] && COVERS[short].test(long);
const family = (p) => {
  for (const [re, f] of FAM) if (re.test(p)) return f;
  return p;
};

/* ---------------------------------------------------------------- entries */
function entries(css) {
  const out = [];
  let n = 0;
  const walk = (items, chain) => {
    for (const it of items) {
      if (it.t === 'g') walk(it.kids, chain.concat(it.prelude.replace(/\s+/g, ' ')));
      else if (it.t === 'r') {
        const ds = decls(it.body);
        for (const one of L.splitSelectors(it.sel)) {
          const sel = norm(one);
          const sp = specificity(sel);
          const sub = subject(sel);
          for (const d of ds) out.push({ sel, chain: chain.join(' | '), ...d, sp, sub, fam: family(d.prop), idx: n++ });
        }
      } else if (it.t === 'x') out.push({ sel: '@' + it.prelude, chain: chain.join(' | '), prop: '@', value: css.slice(it.a, it.b).replace(/\s+/g, ' '), imp: false, sp: [0, 0, 0], sub: subject(''), fam: '@', idx: n++ });
    }
  };
  walk(L.parse(css), []);
  /* dead: a later entry with the same selector, under the same chain or a shorter one (it holds wherever this one
     does), the same property or a shorthand that sets it (or every longhand of this shorthand), at least as
     important */
  const groups = new Map();
  for (const e of out) {
    if (!groups.has(e.sel)) groups.set(e.sel, []);
    groups.get(e.sel).push(e);
  }
  const within = (inner, outer) => !outer || inner === outer || inner.startsWith(outer + ' | '); // outer holds wherever inner does
  for (const list of groups.values()) {
    list.forEach((e, i) => {
      if (e.prop === '@') return void (e.dead = false);
      const later = list.slice(i + 1).filter((l) => within(e.chain, l.chain) && (l.imp || !e.imp));
      e.dead = later.some((l) => l.prop === e.prop || covers(l.prop, e.prop)) ||
        (!!LONG[e.prop] && LONG[e.prop].every((p) => later.some((l) => l.prop === p)));
    });
  }
  return out;
}
const key = (e) => [e.chain, e.sel, e.prop, e.value, e.imp ? '!' : ''].join('\u0001');

/* Pairs looked at by eye: [selector a, selector b, property family or '*', why they never meet on one element]. */
const KNOWN = [
  // '*' as a selector: any (the reason holds for every element of the reader's bars)
  ['.rd-onlyme', '*', '*', '.rd-onlyme is the «ليا بس» line in the note sheet, never part of the reader\'s bars'],
  ['.rd-wp', '*', '*', 'no JS makes .rd-wp (the top bar\'s old portion row)'],
  ['.rd-pages.ltr .mg-back', '*', '*', 'a mark\'s «back» button on the page, never part of the reader\'s bars'],
  ['.rd-pages.ltr .pg-ov .mt', '*', '*', 'a mark on the page, never part of the reader\'s bars'],
  ['.rd .pg .pg-ov > .fan', '*', '*', 'a mark on the page, never part of the reader\'s bars'],
  ['.rd.land .tool span', '.rd-bot .rd-hint > span.h-s', '*', 'the hint is no tool button: its spans are the hint\'s children'],
  // A3, the dock
  ['.rd-hint .lnk', '.rd-orient .ro-never', '*', 'a link in the hint vs a button in the sideways offer'],
  ['.rd-hint .lnk', '.rd-bm.on', '*', 'a link in the hint vs the bookmark button in the top bar'],
  ['.rd-hint .lnk', '.rd-foffer .rfo-never', '*', 'a link in the hint vs a button in the focus offer'],
  ['.rd:not(.land) .tool.tool-eye.on', '.rd .tool[data-tool="hl"]:not(.on) .ic', '*', 'a tool button vs the icon inside another one'],
  ['.rd:not(.land) .tool.tool-eye.on', '.rd .tool[data-tool="pin"]:not(.on) .ic', '*', 'a tool button vs the icon inside another one'],
  ['.rd-lookb .lk-g b', '.rd-title .rd-hstrip b', '*', '«أأ»\'s glyph in the dock vs the heading in the title'],
  ['.rd.land .rd-pg span', '.rd-bot .rd-hint > span.h-s', '*', 'the hint is no part of the page box: its spans are the hint\'s children'],
  ['.rd-bot .rd-pg span', '.rd-bot .rd-hint > span', '*', 'the hint is no part of the page box: its spans are the hint\'s children'],
  // A4, the top bar
  ['.rd-title b', '.rd-ahead b', '*', 'the book\'s title in the top bar vs the 👀 count\'s number in the dock'],
  ['.rd-onlyme .ic', '*', '*', '.rd-onlyme is the «ليا بس» line in the note sheet, never part of the reader\'s bars'],
  ['.rd-pages.ltr .pinb.mg', '*', '*', 'a mark on the page, never part of the reader\'s bars'],
  // A5, the messages over the page
  ['.rd.land .rd-focus', '.rd.ui-off .rd-focus', 'inset', 'inset-inline-end against top: two sides, neither sets the other (each top keeps its place)'],
  ['.rd-prompt .ib', '.rd-bm.on', '*', 'a button in the end-of-portion banner (in the dock) vs the bookmark button in the top bar'],
  ['.rd-prompt .ib', '.rd-bm[aria-pressed="true"]', '*', 'a button in the end-of-portion banner (in the dock) vs the bookmark button in the top bar'],
  // A7, the margin marks (no level-4 heading in the snapshot's book, so its DOM can't tell these apart)
  ['.rd.paged.booky .pill-edge.on', '.rd[data-theme="night"] .hdm .hd-i.l4', '*', 'the lit «وقفت هنا» dot is a button of its own, the heading icon an <i> inside a heading mark'],
];
const sm = (k, s) => k === '*' || k === s;
const known = (x, y) => KNOWN.find((k) => ((sm(k[0], x.sel) && sm(k[1], y.sel)) || (sm(k[0], y.sel) && sm(k[1], x.sel))) && (k[2] === '*' || k[2] === x.fam));

function main() {
  const [oldSpec, newSpec] = process.argv.slice(2);
  loadDom();
  const A = entries(read(oldSpec || 'HEAD'));
  const B = entries(read(newSpec));
  const la = A.filter((e) => !e.dead);
  const lb = B.filter((e) => !e.dead);
  let bad = 0;
  // 2. same live entries
  const pool = new Map();
  for (const e of lb) {
    const k = key(e);
    if (!pool.has(k)) pool.set(k, []);
    pool.get(k).push(e);
  }
  const pairOf = new Map();
  for (const e of la) {
    const list = pool.get(key(e));
    if (!list || !list.length) {
      console.log(`gone   ${e.chain ? '@' + e.chain + ' ' : ''}${e.sel} { ${e.prop}: ${e.value}${e.imp ? ' !important' : ''} }`);
      bad++;
      continue;
    }
    pairOf.set(e, list.shift());
  }
  for (const list of pool.values()) for (const e of list) {
    console.log(`new    ${e.chain ? '@' + e.chain + ' ' : ''}${e.sel} { ${e.prop}: ${e.value}${e.imp ? ' !important' : ''} }`);
    bad++;
  }
  const deadA = A.filter((e) => e.dead).length, deadB = B.filter((e) => e.dead).length;
  // 3. order flips that could matter
  const ps = la.filter((e) => pairOf.has(e));
  const pos = new Map(ps.map((e) => [e, pairOf.get(e).idx]));
  const byFam = new Map();
  for (const e of ps) {
    if (!byFam.has(e.fam)) byFam.set(e.fam, []);
    byFam.get(e.fam).push(e);
  }
  let pairs = 0, seen = 0;
  for (const list of byFam.values()) {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const x = list[i], y = list[j]; // x before y in old
      if (pos.get(x) < pos.get(y)) continue;
      if (x.imp !== y.imp || cmp(x.sp, y.sp) !== 0) continue;
      if (x.sel === y.sel && x.chain === y.chain && x.prop === y.prop) continue; // can't both be live
      if (!sameElement(x.sub, y.sub) || exclusive(x.sel, y.sel)) continue;
      seen++;
      if (known(x, y)) continue;
      pairs++;
      console.log(`order  ${x.fam}: [${x.chain}] ${x.sel} { ${x.prop}: ${x.value} }  was before  [${y.chain}] ${y.sel} { ${y.prop}: ${y.value} }`);
    }
  }
  console.log(`entries ${A.length} → ${B.length}; dead ${deadA} → ${deadB}; live ${la.length} → ${lb.length}; differences ${bad}; order pairs to look at ${pairs} (${seen - pairs} known)`);
  process.exit(bad || pairs ? 1 : 0);
}
if (require.main === module) main();
module.exports = { entries, specificity };
