#!/usr/bin/env node
// Prints one part of the dashboard's data.json, small enough for a chat (used by the naqra-dash skill).
//   node tools/dash/ask.mjs [part] [--sample]
// parts: brief (default: age, alarms, summary), alarms, summary, limits, members, member <email|nick>, features,
//        circles, daily, retention, deploy, checklist, errors
// Read-only. The live file has emails: what this prints stays in the owner's own chat.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2).filter((a) => a !== '--sample');
const file = process.argv.includes('--sample') ? join(HERE, 'out', 'data.json') : join(process.env.NAQRA_DASH_OUT || resolve(HERE, '..', '..', '..', 'dashboard'), 'data.json');
let d;
try { d = JSON.parse(readFileSync(file, 'utf8')); } catch { console.error(`no data yet: ${file} — run node tools/dash/report.mjs`); process.exit(2); }
const V = d.db.views;
const ageMin = Math.round((Date.now() - Date.parse(d.generated_at)) / 60000);
const name = (k) => d.keys?.names?.[k] || k;
const out = (x) => console.log(JSON.stringify(x, null, 1));
const part = args[0] || 'brief';
const brief = (m) => m && { email: m.email, nick: m.nick, last_active: m.last_active, signed_up: m.signed_up, circles: (m.circles || []).map((c) => `${c.name} (${c.role})`), pages_30d: m.pages_30d, pages_total: m.pages_total, notes: m.notes, msgs: m.msgs, features_30d: Object.keys(m.features_30d || {}).length, plan: m.plan, spent: m.spent };

switch (part) {
  case 'brief': out({ file, generated_at: d.generated_at, age_minutes: ageMin, mode: d.mode, alarms: d.alarms.filter((a) => a.level !== 'ok'), ok: d.alarms.filter((a) => a.level === 'ok').length, summary: { ...d.summary, purchases: d.summary.purchases.length } }); break;
  case 'alarms': out(d.alarms); break;
  case 'summary': out(d.summary); break;
  case 'limits': out({ used: V.limits?.[0] ?? null, caps: d.limits }); break;
  case 'members': out((V.members || []).map(brief)); break;
  case 'member': {
    const q = (args[1] || '').toLowerCase();
    const m = (V.members || []).find((x) => (x.email || '').toLowerCase() === q || (x.nick || '').toLowerCase() === q) || (V.members || []).find((x) => `${x.email} ${x.nick}`.toLowerCase().includes(q));
    if (!m) { console.error('no such member'); process.exit(1); }
    out({ ...m, features: (V.member_features || []).filter((r) => r.uid === m.uid).sort((a, b) => b.n_30d - a.n_30d).map((r) => ({ name: name(r.key), key: r.key, n_30d: r.n_30d, n_all: r.n_all, last_day: r.last_day })) });
    break;
  }
  case 'features': out((V.features || []).sort((a, b) => b.uses_30d - a.uses_30d).map((f) => ({ name: name(f.key), key: f.key, users_30d: f.users_30d, uses_30d: f.uses_30d, circles_30d: f.circles_30d, users_all: f.users_all, last_day: f.last_day })).concat((d.keys?.order || []).filter((k) => !(V.features || []).some((f) => f.key === k)).map((k) => ({ name: name(k), key: k, never: true })))); break;
  case 'circles': out(V.circles); break;
  case 'daily': out((V.daily || []).slice(-30)); break;
  case 'retention': out(V.retention); break;
  case 'deploy': out({ github: d.github, applied: (V.migrations || []).slice(-5) }); break;
  case 'checklist': out(d.checklist); break;
  case 'errors': out({ db: d.db.errors, github: d.github?.errors ?? null }); break;
  default: console.error('parts: brief alarms summary limits members member features circles daily retention deploy checklist errors'); process.exit(1);
}
