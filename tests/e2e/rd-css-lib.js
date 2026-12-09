/*
 * A small CSS reader for the inline <style> of site/index.html (no nesting there): comments, rules, at-rule
 * groups (@media / @supports / @container / @layer, read recursively) and other at-rules (@keyframes, …) kept as
 * opaque text. Every item keeps its exact source span, so a split can be checked character for character.
 * Used by rd-css-check.js (the reader's CSS move, cleanup step A1).
 */
'use strict';

const GROUPS = /^@(media|supports|container|layer|document)\b/i;

// index after a comment or string that starts at i, or -1 when none starts there
function skipQuoted(s, i) {
  if (s[i] === '/' && s[i + 1] === '*') {
    const j = s.indexOf('*/', i + 2);
    if (j < 0) throw new Error('unclosed comment at ' + i);
    return j + 2;
  }
  if (s[i] === '"' || s[i] === "'") {
    const q = s[i];
    let j = i + 1;
    while (j < s.length && s[j] !== q) j += s[j] === '\\' ? 2 : 1;
    return j + 1;
  }
  return -1;
}

// the index of the '}' that closes the '{' at `open`
function matchBrace(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i++) {
    const k = skipQuoted(s, i);
    if (k >= 0) {
      i = k - 1;
      continue;
    }
    if (s[i] === '{') depth++;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  throw new Error('unclosed { at ' + open);
}

/** Items between a and b: {t:'c'} comment, {t:'r', sel, body} rule, {t:'g', prelude, kids, open, close} group,
    {t:'x', prelude} other block at-rule, {t:'s'} statement (`@import …;`). a/b = the item's span. */
function parse(s, a = 0, b = s.length) {
  const out = [];
  let i = a;
  while (i < b) {
    if (/\s/.test(s[i])) {
      i++;
      continue;
    }
    if (s[i] === '/' && s[i + 1] === '*') {
      const j = skipQuoted(s, i);
      out.push({ t: 'c', a: i, b: j });
      i = j;
      continue;
    }
    let j = i, paren = 0;
    for (; j < b; j++) {
      const k = skipQuoted(s, j);
      if (k >= 0) {
        j = k - 1;
        continue;
      }
      if (s[j] === '(' || s[j] === '[') paren++;
      else if (s[j] === ')' || s[j] === ']') paren--;
      else if (!paren && (s[j] === '{' || s[j] === ';')) break;
    }
    if (j >= b) throw new Error('stray text at ' + i + ': ' + s.slice(i, i + 60));
    const prelude = s.slice(i, j).trim();
    if (s[j] === ';') {
      out.push({ t: 's', a: i, b: j + 1, prelude });
      i = j + 1;
      continue;
    }
    const close = matchBrace(s, j);
    if (prelude[0] === '@') {
      if (GROUPS.test(prelude)) out.push({ t: 'g', a: i, b: close + 1, prelude, open: j, close, kids: parse(s, j + 1, close) });
      else out.push({ t: 'x', a: i, b: close + 1, prelude });
    } else out.push({ t: 'r', a: i, b: close + 1, sel: prelude, body: s.slice(j + 1, close) });
    i = close + 1;
  }
  return out;
}

/** Split a selector list at its top-level commas. */
function splitSelectors(sel) {
  const out = [];
  let depth = 0, from = 0;
  for (let i = 0; i < sel.length; i++) {
    const k = skipQuoted(sel, i);
    if (k >= 0) {
      i = k - 1;
      continue;
    }
    if (sel[i] === '(' || sel[i] === '[') depth++;
    else if (sel[i] === ')' || sel[i] === ']') depth--;
    else if (sel[i] === ',' && !depth) {
      out.push(sel.slice(from, i).trim());
      from = i + 1;
    }
  }
  out.push(sel.slice(from).trim());
  return out.filter(Boolean);
}

// `.rd`, `.rd-…` (a class) or `#reader` (the id), anywhere in the selector (comments and strings removed)
const NAMES = /(?:^|[^\w-])(?:\.rd(?:-[\w-]+)?|#reader)(?![\w-])/;
const bare = (sel) => sel.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');
const namesReader = (one) => NAMES.test(bare(one));
/** Every selector of the list names .rd, .rd-… or #reader. */
const isReaderRule = (item) => item.t === 'r' && splitSelectors(item.sel).every(namesReader);

module.exports = { parse, splitSelectors, isReaderRule, namesReader, matchBrace };
