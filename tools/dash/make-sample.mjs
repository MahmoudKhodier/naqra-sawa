// Writes tools/dash/sample.json: made-up people only (@example.com), in the exact shapes of the report.* views
// (spec .ui-climb/notes56/dashboard/spec.md, Part A2) plus a GitHub section, so the page can be built and looked at
// without a database. Deterministic: the same file every run. Run: node tools/dash/make-sample.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const NOW = new Date('2026-12-09T09:30:00Z'); // the sample's "now": relative times and alarms are taken from it
const DAY = 86400000;

let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const cairo = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo' }).format(d);
const daysAgo = (n, h = 10) => new Date(NOW.getTime() - n * DAY + (h - 9) * 3600000);
const iso = (d) => d.toISOString();
const uid = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
const cid = (i) => `10000000-0000-4000-8000-${String(i).padStart(12, '0')}`;

const circles = [
  { id: cid(1), name: 'حلقة الخميس', created: daysAgo(150) },
  { id: cid(2), name: 'بنات الجامعة', created: daysAgo(95) },
  { id: cid(3), name: 'نادي الرواية', created: daysAgo(12) },
];

// who, when they joined (days ago), circles [index, role], how busy (0 = never used the counter)
const people = [
  ['سارة', 'a', 160, [[0, 'owner'], [1, 'admin']], 9],
  ['أحمد', 'b', 150, [[0, 'member']], 7],
  ['منى', 'c', 120, [[0, 'member'], [2, 'member']], 6],
  ['يوسف', 'd', 100, [[1, 'owner']], 8],
  ['هالة', 'e', 96, [[1, 'member']], 4],
  ['كريم', 'f', 80, [[0, 'admin']], 3],
  ['نور', 'g', 60, [[1, 'member']], 5],
  ['عمر', 'h', 40, [[2, 'owner']], 6],
  ['ليلى', 'i', 20, [[2, 'member']], 2],
  ['مصطفى', 'j', 9, [[2, 'member']], 0], // in a circle, never used the counter
  [null, 'k', 5, [], 0], // signed up, no nick, no circle
  ['زياد', 'l', 2, [[0, 'member']], 1],
];

const KEYS = ['app.open', 'go.home', 'go.books', 'go.circle', 'go.me', 'rd.open', 'rd.scroll', 'rd.paged', 'rd.spread',
  'toc.open', 'note.new', 'hd.add', 'ink.on', 'focus.start', 'rx', 'rx.line', 'mj.open', 'mj.send', 'pic.send',
  'pic.view', 'voice.send', 'voice.play', 'sess.new', 'sess.going', 'poke', 'throw', 'quests.open', 'chest.open',
  'nb.open', 'exp.run', 'story.open', 'plan.shift'];
// popularity per key (0..1): the rest of Use.KEYS are never used in the sample
const POP = Object.fromEntries(KEYS.map((k, i) => [k, Math.max(0.05, 1 - i * 0.03 - (k.startsWith('voice') ? 0.4 : 0))]));

// usage rows: uid, key, day → n
const usage = []; // [uid, day, key, n]
const lastActive = {};
people.forEach(([, , joined, , busy], i) => {
  if (!busy) return;
  for (let d = Math.min(joined, 179); d >= 0; d--) {
    if (rnd() > busy / 10) continue;
    const day = cairo(daysAgo(d));
    lastActive[uid(i + 1)] = lastActive[uid(i + 1)] && lastActive[uid(i + 1)] > day ? lastActive[uid(i + 1)] : day;
    for (const k of KEYS) if (rnd() < POP[k] * busy / 12) usage.push([uid(i + 1), day, k, int(1, k === 'app.open' ? 6 : 3)]);
  }
});

const today = cairo(NOW);
const d30 = cairo(daysAgo(29));
const members = people.map(([nick, l, joined, cs, busy], i) => {
  const id = uid(i + 1);
  const mine = usage.filter((u) => u[0] === id);
  const f30 = {};
  for (const [, day, k, n] of mine) if (day >= d30) f30[k] = (f30[k] || 0) + n;
  const pages30 = busy ? busy * int(18, 30) : 0;
  return {
    uid: id,
    email: `${l}@example.com`,
    nick,
    signed_up: iso(daysAgo(joined, 8)),
    last_sign_in: busy ? iso(daysAgo(int(0, 6), 9)) : iso(daysAgo(joined, 8)),
    last_active: lastActive[id] ? iso(new Date(lastActive[id] + 'T07:00:00Z')) : busy ? iso(daysAgo(joined, 8)) : null,
    circles: cs.map(([c, role]) => ({ id: circles[c].id, name: circles[c].name, role, joined: iso(daysAgo(Math.min(joined, 150), 9)) })),
    pages_total: pages30 * int(2, 5),
    pages_30d: pages30,
    days_read_30d: busy ? Math.min(30, busy * 3) : 0,
    notes: busy * int(2, 9),
    msgs: busy * int(4, 20),
    pics: int(0, busy),
    voice: busy > 6 ? int(1, 4) : 0,
    books_added: cs.some(([, r]) => r !== 'member') ? int(1, 6) : 0,
    features_30d: f30,
    plan: 'free',
    purchases: [],
    spent: 0,
  };
});

const member_features = [];
for (const m of members) {
  const by = {};
  for (const [u, day, k, n] of usage) {
    if (u !== m.uid) continue;
    const r = (by[k] = by[k] || { uid: u, key: k, n_30d: 0, n_all: 0, last_day: day });
    r.n_all += n;
    if (day >= d30) r.n_30d += n;
    if (day > r.last_day) r.last_day = day;
  }
  member_features.push(...Object.values(by));
}

const weekStart = (day) => { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 1) % 7)); return d.toISOString().slice(0, 10); }; // weeks start on Saturday
const weeks = [];
for (let w = 11; w >= 0; w--) weeks.push(weekStart(cairo(daysAgo(w * 7))));
const circleOf = Object.fromEntries(members.map((m) => [m.uid, m.circles[0]?.id]));
const features = KEYS.map((k) => {
  const rows = usage.filter((u) => u[2] === k);
  const r30 = rows.filter((u) => u[1] >= d30);
  return {
    key: k,
    users_30d: new Set(r30.map((u) => u[0])).size,
    uses_30d: r30.reduce((s, u) => s + u[3], 0),
    circles_30d: new Set(r30.map((u) => circleOf[u[0]]).filter(Boolean)).size,
    users_all: new Set(rows.map((u) => u[0])).size,
    last_day: rows.reduce((a, u) => (!a || u[1] > a ? u[1] : a), null),
    weekly: weeks.map((w) => {
      const rw = rows.filter((u) => weekStart(u[1]) === w);
      return { week: w, users: new Set(rw.map((u) => u[0])).size, uses: rw.reduce((s, u) => s + u[3], 0) };
    }),
  };
}).filter((f) => f.users_all > 0);

const daily = [];
for (let d = 179; d >= 0; d--) {
  const day = cairo(daysAgo(d));
  const rows = usage.filter((u) => u[1] === day);
  const act = new Set(rows.map((u) => u[0])).size;
  daily.push({
    day,
    active_users: act,
    new_users: members.filter((m) => cairo(new Date(m.signed_up)) === day).length,
    pages: act * int(8, 25),
    notes: rows.filter((u) => u[2] === 'note.new').reduce((s, u) => s + u[3], 0),
    msgs: rows.filter((u) => u[2] === 'mj.send').reduce((s, u) => s + u[3], 0),
    app_opens: rows.filter((u) => u[2] === 'app.open').reduce((s, u) => s + u[3], 0),
  });
}

const d7 = cairo(daysAgo(6));
const report = {
  members,
  circles: circles.map((c, i) => {
    const ms = members.filter((m) => m.circles.some((x) => x.id === c.id));
    return {
      id: c.id,
      name: c.name,
      owner_email: ms.find((m) => m.circles.some((x) => x.id === c.id && x.role === 'owner'))?.email ?? null,
      created: iso(c.created),
      members: ms.length,
      active_7d: ms.filter((m) => m.last_active && cairo(new Date(m.last_active)) >= d7).length,
      books: [7, 4, 1][i],
      docs_30d: [412, 236, 18][i],
      storage_bytes: [301e6, 118e6, 2.4e6][i],
    };
  }),
  daily,
  features,
  member_features,
  limits: [{
    db_bytes: 382 * 1048576,
    storage: { books: 398 * 1048576, pics: 41 * 1048576, voice: 9.5 * 1048576 },
    auth_users: members.length,
    mau: members.filter((m) => m.last_sign_in >= iso(daysAgo(30))).length,
    emails_1h: 2,
    emails_24h: 11,
    last_write: iso(new Date(NOW.getTime() - 3 * 3600000)),
  }],
  retention: weeks.slice(-8).map((w, i) => {
    const s = [1, 0, 2, 0, 1, 1, 2, 1][i];
    return { cohort_week: w, signed_up: s, active_w1: i < 7 ? Math.min(s, 1) : null, active_w2: i < 6 ? Math.min(s, i % 2) : null, active_w4: i < 4 ? Math.min(s, i % 3 === 0 ? 1 : 0) : null };
  }),
  migrations: [
    '20261029000000_author_guard.sql', '20261029120000_owner_guard.sql', '20261030000000_shelf_books.sql',
    '20261204000000_pics.sql', '20261204120000_voice.sql', '20261208000000_pics_owner_free.sql', '20261209000000_usage.sql',
  ].map((name, i) => ({ name, applied_at: iso(daysAgo(40 - i * 5, 14)) })),
};

const run = (agoH, conclusion, n) => ({ status: 'completed', conclusion, at: iso(new Date(NOW.getTime() - agoH * 3600000)), url: `https://github.com/example/naqra-sawa/actions/runs/${n}`, branch: 'main', event: 'push' });
const github = {
  ok: true,
  source: 'sample',
  runs: {
    pages: run(5, 'success', 101),
    android: run(5, 'failure', 102),
    migrate: run(26, 'success', 103),
    'keep-signing-key': run(30, 'success', 104),
  },
  signing_last_success: iso(new Date(NOW.getTime() - 30 * 3600000)),
  release: { tag: 'android-latest', at: iso(new Date(NOW.getTime() - 50 * 3600000)), apk_bytes: 9.8 * 1048576, url: 'https://github.com/example/naqra-sawa/releases/tag/android-latest' },
  migration_files: [...report.migrations.map((m) => m.name), '20261210000000_report.sql'],
  migration_source: 'sample',
};

const out = { _note: 'Made-up sample data (tools/dash/make-sample.mjs). Never put real people here.', now: iso(NOW), report, github };
writeFileSync(join(HERE, 'sample.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`sample.json: ${members.length} members, ${features.length} features, ${member_features.length} member_features, ${usage.length} usage rows`);
