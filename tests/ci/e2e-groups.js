#!/usr/bin/env node
/*
 * Split the e2e suites into balanced groups for the CI matrix (.github/workflows/tests.yml).
 *
 *   node tests/ci/e2e-groups.js 4 2     # the suites of group 2 of 4, space-separated (SUITES for run-all.sh)
 *   node tests/ci/e2e-groups.js 4       # every group with its estimated time (to look at)
 *
 * The suite list is the default SUITES line of tests/e2e/run-all.sh, so a suite added there runs on CI too
 * with no change here. TIMES are rough seconds per suite from a full run on the dev PC; a suite missing
 * from TIMES counts as DEFAULT. Groups are filled longest suite first into the lightest group, so the
 * split is the same every time for the same list.
 */
const fs = require('fs');
const path = require('path');

const TIMES = {
  chat: 220, 'where-suspects': 220, spread: 205, reader: 176, 'wide-tools': 174, notes: 161, 'turn-btns': 146,
  pics: 135, 'pics-tab': 113, 'wide-keys': 106, goals: 102, 'home-books': 95, notebook: 92, ink: 88,
  'ink-share': 88, voice: 82, play: 79, 'place-keep': 79, 'place-heal': 40, 'open-late': 300, 'wide-size': 74, 'ink-ui': 73, focus: 71,
  'where-sheets': 70, 'quests-safe': 70, 'book-join': 68, shift: 67, heads: 63, 'wide-panel': 62, markback: 62,
  range: 57, 'ink-tools': 53, planedit: 51, session: 50, smoke: 47, shelf: 45, 'ink-others': 44, outside: 40,
  private: 39, 'invite-book': 39, joiner: 36, library: 34, ui: 34, native: 32, together: 31, autodone: 31,
  young: 30, 'quests-pick': 30, offdays: 30, 'book-order': 29, usage: 28, 'quests-show': 28, me: 28,
  'ink-news': 27, plan: 23, worm: 20, 'book-hero': 16, goodreads: 14, quests: 13, where: 12, 'leave-owner': 11, circles2: 30, room: 40,
  suggest: 35,
  away: 40,
  asks: 45,
  finished: 30,
  'shelf-fix': 85,
  'shelf-b14': 40,
};
const DEFAULT = 60;

function suites() {
  const sh = fs.readFileSync(path.join(__dirname, '..', 'e2e', 'run-all.sh'), 'utf8');
  const m = sh.match(/^SUITES="\$\{SUITES:-([^}"]*)\}"/m);
  if (!m) throw new Error('no default SUITES line in tests/e2e/run-all.sh');
  return m[1].trim().split(/\s+/);
}

function split(list, k) {
  const groups = Array.from({ length: k }, () => ({ t: 0, s: [] }));
  const t = (s) => (TIMES[s] === undefined ? DEFAULT : TIMES[s]);
  // longest first; ties by name so the order never depends on the list's order
  const order = [...list].sort((a, b) => t(b) - t(a) || (a < b ? -1 : 1));
  for (const s of order) {
    const g = groups.reduce((min, x) => (x.t < min.t ? x : min));
    g.t += t(s);
    g.s.push(s);
  }
  return groups;
}

const k = +process.argv[2];
const i = process.argv[3] === undefined ? 0 : +process.argv[3];
if (!Number.isInteger(k) || k < 1 || !Number.isInteger(i) || i < 0 || i > k) {
  console.error('usage: node tests/ci/e2e-groups.js <groups> [<group 1..groups>]');
  process.exit(2);
}
const list = suites();
const groups = split(list, k);
if (i) {
  process.stdout.write(groups[i - 1].s.join(' ') + '\n');
} else {
  groups.forEach((g, n) => console.log(`group ${n + 1}: ~${g.t}s (${g.s.length}) ${g.s.join(' ')}`));
  const unknown = list.filter((s) => TIMES[s] === undefined);
  if (unknown.length) console.log(`no time yet (counted as ${DEFAULT}s): ${unknown.join(' ')}`);
}
