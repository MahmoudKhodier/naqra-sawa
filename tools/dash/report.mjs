#!/usr/bin/env node
// The developer dashboard's generator (spec .ui-climb/notes56/dashboard/spec.md, Part B).
// Reads the read-only views of the `report` schema with psql (service `naqra_report` from ~/.pg_service.conf, password
// in ~/.pgpass; never a host, user or password in this repo), the latest GitHub Actions runs, the APK release and the
// migration files, works out the alarms, and writes one self-contained page plus data.json OUTSIDE the repo
// (../dashboard beside the app folder). The output holds members' emails: it never goes in the repo, a commit, a task
// brief or an outside service.
//
//   node tools/dash/report.mjs            live: the database + GitHub → /mnt/e/Projects/Fun Apps/Niqraa Sawa/dashboard/
//   node tools/dash/report.mjs --sample   tools/dash/sample.json (made-up people) → tools/dash/out/ (gitignored)
//   --out DIR                              write somewhere else
//
// Node 24, no npm packages. Read-only: it only runs `select`s (and the role itself is read-only).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { renderPage } from './page.mjs';
import { addDays, agoAr, bytesAr, cairoDay, hoursAgoAr, num } from './lib.mjs';

/* ---------------------------------------------------------------------------------------------------------------
   Limits and alarm thresholds: change them here.
   --------------------------------------------------------------------------------------------------------------- */
export const LIMITS = {
  DB_BYTES: 500 * 1024 * 1024, // Supabase free plan: 500 MB database
  STORAGE_BYTES: 1024 * 1024 * 1024, // Supabase free plan: 1 GB file storage (all buckets together)
  MAU: 50000, // Supabase free plan: 50,000 monthly active users (auth users are gauged against it too)
  AUTH_EMAILS_PER_HOUR: 30, // Supabase Auth → Rate limits → "emails sent per hour" (30 by default with custom SMTP)
  EMAILS_PER_DAY: 500, // Gmail's daily sending limit for a normal account (the app's SMTP is Gmail)
  WARN: 0.7, // amber from 70% of a limit
  CRIT: 0.9, // red from 90%
  LAST_WRITE_AMBER_DAYS: 5, // the free plan pauses a project after 7 days without activity
  LAST_WRITE_RED_DAYS: 6,
  // keep-signing-key.yml keeps the Android signing key's cache alive. GitHub stops scheduled workflows in a repo with
  // no activity for 60 days; the key is lost for good after 90 days without a successful run (owner's spec).
  SIGNING_AMBER_DAYS: 60,
  SIGNING_RED_DAYS: 80,
};

export const OWNER_REPO = 'MahmoudKhodier/naqra-sawa';
// The contract with Part A2: every view of the `report` schema, read whole.
export const VIEWS = ['members', 'circles', 'daily', 'features', 'member_features', 'limits', 'retention', 'migrations'];
export const WORKFLOWS = { pages: 'pages.yml', android: 'android.yml', migrate: 'migrate.yml', 'keep-signing-key': 'keep-signing-key.yml' };

const HERE = dirname(fileURLToPath(import.meta.url));
export const REPO = resolve(HERE, '..', '..');
export const LIVE_OUT = process.env.NAQRA_DASH_OUT || resolve(REPO, '..', 'dashboard');
export const SAMPLE_OUT = join(HERE, 'out');
const DAY = 86400000;

/* ---------- repo files ---------- */
// Arabic (Egyptian) names of the usage keys, parsed from site/js/usage.js `const KEYS = {...}` so a new key gets its
// name without touching this tool. On any trouble the key itself is shown.
export function readKeys(repo = REPO) {
  try {
    const src = readFileSync(join(repo, 'site/js/usage.js'), 'utf8');
    const block = src.match(/const KEYS = \{([\s\S]*?)\n\s*\};/);
    if (!block) return { names: {}, order: [], ok: false };
    const names = {};
    const order = [];
    for (const line of block[1].split('\n')) {
      const m = line.match(/^\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z_][\w.]*))\s*:\s*\[\s*(['"])((?:\\.|(?!\4).)*)\4/);
      if (!m) continue;
      const k = m[1] || m[2] || m[3];
      names[k] = m[5].replace(/\\(.)/g, '$1');
      order.push(k);
    }
    return { names, order, ok: order.length > 0 };
  } catch {
    return { names: {}, order: [], ok: false };
  }
}

// docs/RELEASE-CHECKLIST.md: "## group" headings and "- [ ]" / "- [x]" items.
export function readChecklist(repo = REPO) {
  try {
    const src = readFileSync(join(repo, 'docs/RELEASE-CHECKLIST.md'), 'utf8');
    const items = [];
    let group = null;
    for (const line of src.split(/\r?\n/)) {
      const h = line.match(/^#{2,4}\s+(.*)$/);
      if (h) { group = h[1].trim(); continue; }
      const m = line.match(/^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/);
      if (m) items.push({ group, done: m[1] !== ' ', text: m[2].trim() });
    }
    return { ok: true, items };
  } catch (e) {
    return { ok: false, items: [], error: String(e.message || e) };
  }
}

export function localMigrations(repo = REPO) {
  try { return readdirSync(join(repo, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort(); } catch { return []; }
}

/* ---------- database ---------- */
export function serviceFile() {
  return process.env.PGSERVICEFILE || join(homedir(), '.pg_service.conf');
}
function serviceReady() {
  try { execFileSync('psql', ['--version'], { stdio: 'ignore' }); } catch { return 'psql'; }
  try {
    if (!/^\s*\[naqra_report\]\s*$/m.test(readFileSync(serviceFile(), 'utf8'))) return 'service';
  } catch { return 'service'; }
  return null;
}

const SETUP_HELP = `
الداشبورد محتاج يقرا من قاعدة البيانات، والاتصال لسه مش متظبط على الجهاز ده.
الناقص: خدمة اسمها naqra_report في ~/.pg_service.conf (والباسورد في ~/.pgpass) جوه WSL.
١) شغّل supabase/setup/report-role.sql مرة واحدة في SQL Editor بتاع Supabase (بعد ما تحط باسورد مكان الـ placeholder).
٢) اطلب من Claude يكتب الملفين دول بالـ Session pooler والباسورد ده (ممنوع يدخلوا الريبو).
٣) شغّل الداشبورد تاني.
عايز تشوف الشكل بس؟  node tools/dash/report.mjs --sample
`;

function psqlJson(sql) {
  return execFileSync('psql', ['service=naqra_report', '-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-c', sql], {
    encoding: 'utf8',
    maxBuffer: 512 * 1024 * 1024,
    timeout: 120000,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PGCONNECT_TIMEOUT: process.env.PGCONNECT_TIMEOUT || '20', PGAPPNAME: 'naqra-dash' },
  });
}

export function readDb() {
  const views = {};
  const errors = {};
  for (const v of VIEWS) {
    try {
      views[v] = JSON.parse(psqlJson(`select coalesce(json_agg(t), '[]') from report.${v} t`).trim() || '[]');
    } catch (e) {
      const msg = String((e.stderr && e.stderr.toString()) || e.message || e).trim().split('\n')[0].slice(0, 300);
      if (e.status === 2 || /could not connect|connection to server|password authentication|timeout/i.test(msg)) {
        return { ok: false, views: {}, errors: { _connect: msg } };
      }
      views[v] = null;
      errors[v] = msg;
    }
  }
  return { ok: Object.keys(errors).length < VIEWS.length, views, errors };
}

/* ---------- GitHub ---------- */
// `gh.exe api` (the owner's signed-in GitHub CLI, through WSL interop) first, else the public REST API without a token.
function ghClient() {
  let via = null;
  const viaGh = (path) => {
    for (const bin of ['gh.exe', 'gh']) {
      try {
        return JSON.parse(execFileSync(bin, ['api', '-H', 'Accept: application/vnd.github+json', path], { encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }));
      } catch (e) {
        if (e.code === 'ENOENT') continue;
        throw e;
      }
    }
    const err = new Error('no gh');
    err.code = 'ENOENT';
    throw err;
  };
  const viaRest = async (path) => {
    const r = await fetch('https://api.github.com/' + path, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'naqra-dash' }, signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return r.json();
  };
  const get = async (path) => {
    if (via === 'gh') return viaGh(path);
    if (via === 'rest') return viaRest(path);
    try { const j = viaGh(path); via = 'gh'; return j; } catch { /* try the public API */ }
    const j = await viaRest(path);
    via = 'rest';
    return j;
  };
  return { get, via: () => via };
}

const runOf = (r) => (r ? { status: r.status, conclusion: r.conclusion, at: r.run_started_at || r.created_at, url: r.html_url, branch: r.head_branch, event: r.event } : null);

export async function readGithub() {
  const gh = ghClient();
  const out = { ok: false, source: null, runs: {}, signing_last_success: null, release: null, migration_files: null, migration_source: null, errors: {} };
  for (const [name, file] of Object.entries(WORKFLOWS)) {
    try {
      const branch = name === 'keep-signing-key' ? '' : '&branch=main';
      const j = await gh.get(`repos/${OWNER_REPO}/actions/workflows/${file}/runs?per_page=5${branch}`);
      const runs = j.workflow_runs || [];
      out.runs[name] = runOf(runs[0]);
      // the alarm looks at the latest run that finished (a run still going says nothing yet)
      if (runs[0] && runs[0].status !== 'completed') out.runs[name].last_done = runOf(runs.find((r) => r.status === 'completed'));
      out.ok = true;
    } catch (e) {
      out.runs[name] = null;
      out.errors[name] = String(e.message || e).slice(0, 200);
    }
  }
  try {
    const j = await gh.get(`repos/${OWNER_REPO}/actions/workflows/${WORKFLOWS['keep-signing-key']}/runs?status=success&per_page=1`);
    out.signing_last_success = j.workflow_runs?.[0] ? j.workflow_runs[0].run_started_at || j.workflow_runs[0].created_at : null;
    out.signing_checked = true;
  } catch (e) {
    out.errors.signing = String(e.message || e).slice(0, 200);
  }
  try {
    const r = await gh.get(`repos/${OWNER_REPO}/releases/tags/android-latest`);
    const apk = (r.assets || []).find((a) => /\.apk$/i.test(a.name));
    out.release = { tag: r.tag_name, at: r.published_at || r.created_at, apk_bytes: apk ? apk.size : null, url: r.html_url };
    out.ok = true;
  } catch (e) {
    out.errors.release = String(e.message || e).slice(0, 200);
  }
  try {
    const list = await gh.get(`repos/${OWNER_REPO}/contents/supabase/migrations?ref=main`);
    out.migration_files = list.filter((f) => f.type === 'file' && f.name.endsWith('.sql')).map((f) => f.name).sort();
    out.migration_source = 'main';
    out.ok = true;
  } catch (e) {
    out.errors.migrations = String(e.message || e).slice(0, 200);
    out.migration_files = localMigrations();
    out.migration_source = 'local';
  }
  out.source = gh.via();
  return out;
}

/* ---------- alarms and the summary ---------- */
const pct = (a, b) => (b > 0 ? a / b : 0);
const n = num;

const iso = (s) => `⁨${s}⁩`; // a Latin name inside an Arabic line keeps its own direction
const level = (frac) => (frac >= LIMITS.CRIT ? 'red' : frac >= LIMITS.WARN ? 'amber' : 'ok');
const stripSql = (s) => String(s).replace(/\.sql$/, '');

export function computeAlarms(d) {
  const A = [];
  const now = Date.parse(d.now);
  const add = (lvl, area, text) => A.push({ level: lvl, area, text });
  const db = d.db;
  const gh = d.github;
  const lim = db.views.limits?.[0] || null;

  if (!db.ok) add('red', 'db', `مقدرتش أقرا من قاعدة البيانات: ${db.errors?._connect || 'مش متاحة'}`);
  for (const [v, e] of Object.entries(db.errors || {})) if (v !== '_connect') add('amber', 'db', `مقدرتش أقرا ${iso('report.' + v)} — القسم بتاعه فاضي: ${iso(e)}`);

  // GitHub
  if (!gh || !gh.ok) add('amber', 'deploy', 'بيانات جيت هب مش متاحة دلوقتي (الرنات والـ APK والهجرات).');
  else {
    for (const [name, r0] of Object.entries(gh.runs || {})) {
      const r = r0 && r0.status !== 'completed' ? r0.last_done : r0;
      if (!r) continue;
      const when = hoursAgoAr(now - Date.parse(r.at));
      if (['failure', 'timed_out', 'startup_failure'].includes(r.conclusion)) add('red', 'deploy', `آخر تشغيل لـ ${iso(name)} فشل — ${when}.`);
      else if (r.conclusion === 'cancelled') add('amber', 'deploy', `آخر تشغيل لـ ${iso(name)} اتلغى — ${when}.`);
    }
    const okRuns = Object.entries(gh.runs || {}).filter(([, r]) => r && ['success', 'skipped', 'neutral'].includes((r.status !== 'completed' ? r.last_done : r)?.conclusion)).length;
    if (okRuns && !A.some((a) => a.area === 'deploy' && a.level !== 'ok')) add('ok', 'deploy', 'آخر تشغيل لكل الـ workflows نجح.');
    if (gh.signing_checked !== false && 'signing_last_success' in gh) {
      if (!gh.signing_last_success) {
        if (gh.signing_checked || gh.source === 'sample') add('red', 'signing', `مفيش ولا تشغيل ناجح لـ ${iso('keep-signing-key')} — مفتاح توقيع الأندرويد ممكن يضيع.`);
      } else {
        const days = Math.floor((now - Date.parse(gh.signing_last_success)) / DAY);
        const lvl = days >= LIMITS.SIGNING_RED_DAYS ? 'red' : days >= LIMITS.SIGNING_AMBER_DAYS ? 'amber' : 'ok';
        add(lvl, 'signing', lvl === 'ok'
          ? `${iso('keep-signing-key')} نجح ${agoAr(days)} — مفتاح توقيع الأندرويد بخير.`
          : `آخر تشغيل ناجح لـ ${iso('keep-signing-key')} كان ${agoAr(days)} — المفتاح بيضيع بعد ٩٠ يوم من غير تشغيل؛ شغّله من Actions.`);
      }
    }
  }

  // migrations on main vs applied
  const files = gh?.migration_files || null;
  const applied = db.views.migrations;
  if (files && applied) {
    const done = new Set(applied.map((m) => stripSql(m.name)));
    const missing = files.filter((f) => !done.has(stripSql(f)));
    if (missing.length) add('red', 'migrations', `${missing.length === 1 ? 'ملف قاعدة بيانات' : `${n(missing.length)} ملفات قاعدة بيانات`} لسه ما اتطبقش على السيرفر: ${missing.map(iso).join('، ')}`);
    else add('ok', 'migrations', `كل ملفات قاعدة البيانات متطبقة: ${n(files.length)} ملف.`);
  }

  if (lim) {
    if (lim.last_write) {
      const days = (now - Date.parse(lim.last_write)) / DAY;
      const lvl = days > LIMITS.LAST_WRITE_RED_DAYS ? 'red' : days > LIMITS.LAST_WRITE_AMBER_DAYS ? 'amber' : 'ok';
      add(lvl, 'pause', lvl === 'ok'
        ? `آخر كتابة في القاعدة ${hoursAgoAr(now - Date.parse(lim.last_write))}.`
        : `آخر كتابة في القاعدة ${agoAr(Math.floor(days))} — الخطة المجانية بتوقف المشروع بعد ٧ أيام من غير نشاط.`);
    }
    if (lim.db_bytes != null) {
      const f = pct(+lim.db_bytes, LIMITS.DB_BYTES);
      add(level(f), 'db-size', `حجم القاعدة ${bytesAr(+lim.db_bytes)} من ${bytesAr(LIMITS.DB_BYTES)} — ${n(f * 100)}٪.`);
    }
    if (lim.storage && typeof lim.storage === 'object') {
      const tot = Object.values(lim.storage).reduce((s, x) => s + (+x || 0), 0);
      const f = pct(tot, LIMITS.STORAGE_BYTES);
      add(level(f), 'storage', `الملفات ${bytesAr(tot)} من ${bytesAr(LIMITS.STORAGE_BYTES)} — ${n(f * 100)}٪.`);
    }
    if (lim.emails_1h != null) {
      const f = pct(+lim.emails_1h, LIMITS.AUTH_EMAILS_PER_HOUR);
      add(level(f), 'emails', `إيميلات الدخول آخر ساعة: ${n(+lim.emails_1h)} من حد ${n(LIMITS.AUTH_EMAILS_PER_HOUR)} في الساعة.`);
    }
    if (lim.emails_24h != null) {
      const f = pct(+lim.emails_24h, LIMITS.EMAILS_PER_DAY);
      if (f >= LIMITS.WARN) add(level(f), 'emails', `إيميلات آخر ٢٤ ساعة: ${n(+lim.emails_24h)} من حد جيميل ${n(LIMITS.EMAILS_PER_DAY)} في اليوم.`);
    }
    if (lim.mau != null) {
      const f = pct(+lim.mau, LIMITS.MAU);
      if (f >= LIMITS.WARN) add(level(f), 'mau', `المستخدمين النشطين في الشهر ${n(+lim.mau)} من ${n(LIMITS.MAU)}.`);
    }
  }
  const rank = { red: 0, amber: 1, ok: 2 };
  return A.sort((a, b) => rank[a.level] - rank[b.level]);
}

export function summarize(d) {
  const V = d.db.views;
  const today = cairoDay(d.now);
  const members = V.members || [];
  const circles = V.circles || [];
  const daily = [...(V.daily || [])].sort((a, b) => (a.day < b.day ? -1 : 1));
  const dmap = Object.fromEntries(daily.map((r) => [r.day, r]));
  const sum = (field, from, to) => daily.filter((r) => r.day >= from && r.day <= to).reduce((s, r) => s + (+r[field] || 0), 0);
  const inDays = (t, a, b) => { const day = cairoDay(t); return day != null && day >= addDays(today, -b) && day <= addDays(today, -a); };
  const w0 = [addDays(today, -6), today];
  const w1 = [addDays(today, -13), addDays(today, -7)];
  const rel = (a, b) => (b > 0 ? (a - b) / b : a > 0 ? null : 0);
  const active = (from) => members.filter((m) => m.last_active && cairoDay(m.last_active) >= addDays(today, -from)).length;
  const new0 = members.filter((m) => inDays(m.signed_up, 0, 6)).length;
  const new1 = members.filter((m) => inDays(m.signed_up, 7, 13)).length;
  const actToday = dmap[today] ? +dmap[today].active_users : members.filter((m) => m.last_active && cairoDay(m.last_active) === today).length;
  const actPrev = dmap[addDays(today, -7)] ? +dmap[addDays(today, -7)].active_users : null;
  const ud0 = sum('active_users', ...w0);
  const ud1 = sum('active_users', ...w1);
  const um0 = sum('active_users', addDays(today, -29), today);
  const um1 = sum('active_users', addDays(today, -59), addDays(today, -30));
  const pg0 = sum('pages', ...w0);
  const pg1 = sum('pages', ...w1);
  const purchases = members.flatMap((m) => (Array.isArray(m.purchases) ? m.purchases.map((p) => ({ ...normPurchase(p), uid: m.uid, email: m.email, nick: m.nick })) : []));
  return {
    today,
    members: members.length,
    new_7d: new0,
    new_prev_7d: new1,
    active_today: actToday,
    active_today_prev: actPrev,
    active_7d: active(6),
    active_30d: active(29),
    activity_change_7d: rel(ud0, ud1),
    activity_change_30d: rel(um0, um1),
    circles: circles.length,
    circles_new_7d: circles.filter((c) => inDays(c.created, 0, 6)).length,
    circles_active_7d: circles.filter((c) => +c.active_7d > 0).length,
    pages_7d: pg0,
    pages_prev_7d: pg1,
    paying: members.filter((m) => (m.plan && m.plan !== 'free') || (Array.isArray(m.purchases) && m.purchases.length)).length,
    revenue_month: purchases.filter((p) => p.at && cairoDay(p.at).slice(0, 7) === today.slice(0, 7)).reduce((s, p) => s + (p.amount || 0), 0),
    revenue_all: purchases.reduce((s, p) => s + (p.amount || 0), 0) || members.reduce((s, m) => s + (+m.spent || 0), 0),
    purchases: purchases.sort((a, b) => String(b.at).localeCompare(String(a.at))),
  };
}

// A purchase's shape isn't fixed yet (no payments exist): read the likely names.
export function normPurchase(p) {
  if (!p || typeof p !== 'object') return { at: null, amount: 0, currency: '', item: String(p ?? '') };
  return {
    at: p.at || p.date || p.created_at || p.purchased_at || null,
    amount: +(p.amount ?? p.price ?? p.total ?? 0) || 0,
    currency: p.currency || p.cur || '',
    item: p.item || p.product || p.sku || p.name || p.plan || '',
  };
}

/* ---------- build and write ---------- */
// raw = {now?, db: {ok, views, errors}, github}; returns everything the page and data.json carry.
export function build(raw, { mode = 'live', repo = REPO, generatedAt = new Date().toISOString() } = {}) {
  const views = {};
  for (const v of VIEWS) views[v] = raw.db?.views?.[v] ?? null;
  const d = {
    generated_at: generatedAt,
    now: raw.now || generatedAt,
    mode,
    limits: LIMITS,
    db: { ok: raw.db?.ok !== false, views, errors: raw.db?.errors || {} },
    github: raw.github || null,
    keys: readKeys(repo),
    checklist: readChecklist(repo),
  };
  d.alarms = computeAlarms(d);
  d.summary = summarize(d);
  return d;
}

export function writeOut(d, dir) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'data.json'), JSON.stringify(d, null, 1) + '\n');
  writeFileSync(join(dir, 'index.html'), renderPage(d));
  return { dir, html: join(dir, 'index.html'), json: join(dir, 'data.json') };
}

async function main(argv) {
  const sample = argv.includes('--sample');
  const oi = argv.indexOf('--out');
  const outDir = oi >= 0 ? resolve(argv[oi + 1]) : sample ? SAMPLE_OUT : LIVE_OUT;
  let raw;
  let code = 0;
  if (sample) {
    const s = JSON.parse(readFileSync(join(HERE, 'sample.json'), 'utf8'));
    raw = { now: s.now, db: { ok: true, views: s.report, errors: {} }, github: s.github };
  } else {
    const missing = serviceReady();
    if (missing) {
      console.error(missing === 'psql' ? '\nبرنامج psql مش موجود في WSL: sudo apt install postgresql-client\n' + SETUP_HELP : SETUP_HELP);
      process.exit(2);
    }
    console.log('بقرا من قاعدة البيانات…');
    const db = readDb();
    if (!db.ok) {
      console.error(`\nمقدرتش أقرا من قاعدة البيانات: ${db.errors._connect || Object.values(db.errors)[0] || ''}\nاتأكد من الباسورد في ~/.pgpass وإن المشروع شغال (مش متوقف).\n`);
      code = 3;
    }
    console.log('بقرا من جيت هب…');
    raw = { db, github: await readGithub() };
  }
  const d = build(raw, { mode: sample ? 'sample' : 'live' });
  const w = writeOut(d, outDir);
  const red = d.alarms.filter((a) => a.level === 'red').length;
  const amber = d.alarms.filter((a) => a.level === 'amber').length;
  console.log(`اتعمل: ${w.html}`);
  console.log(red || amber ? `تنبيهات: ${red} أحمر، ${amber} أصفر` : 'كله تمام ✓');
  process.exit(code);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error('الداشبورد وقع: ' + (e && e.stack ? e.stack : e));
    process.exit(1);
  });
}
