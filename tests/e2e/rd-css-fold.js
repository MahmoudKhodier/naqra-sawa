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
 *      (the same pseudo-element; the last compound's classes, ids and tags not known to differ).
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
function sameElement(s, t) {
  if (s.pe !== t.pe) return false;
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
  // dead: a later entry, same selector + chain + property, at least as important
  const last = new Map();
  for (let i = out.length - 1; i >= 0; i--) {
    const e = out[i];
    const k = e.chain + '\u0001' + e.sel + '\u0001' + e.prop;
    const later = last.get(k);
    e.dead = !!(later && (later.imp || !e.imp) && e.prop !== '@');
    if (!later || (e.imp && !later.imp)) last.set(k, e);
  }
  return out;
}
const key = (e) => [e.chain, e.sel, e.prop, e.value, e.imp ? '!' : ''].join('\u0001');

/* Pairs looked at by eye: [selector a, selector b, property family, why it cannot change anything]. */
const KNOWN = [];
const known = (x, y) => KNOWN.find((k) => ((k[0] === x.sel && k[1] === y.sel) || (k[0] === y.sel && k[1] === x.sel)) && k[2] === x.fam);

function main() {
  const [oldSpec, newSpec] = process.argv.slice(2);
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
      if (!sameElement(x.sub, y.sub)) continue;
      seen++;
      if (known(x, y)) continue;
      pairs++;
      console.log(`order  ${x.fam}: [${x.chain}] ${x.sel} { ${x.prop}: ${x.value} }  was before  [${y.chain}] ${y.sel} { ${y.prop}: ${y.value} }`);
    }
  }
  console.log(`entries ${A.length} → ${B.length}; dead ${deadA} → ${deadB}; live ${la.length} → ${lb.length}; differences ${bad}; order pairs to look at ${pairs} (${seen - pairs} known)`);
  process.exit(bad || pairs ? 1 : 0);
}
main();
