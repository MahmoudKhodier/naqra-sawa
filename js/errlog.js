/* Errors from this phone (A.Err; owner's picks «إضافات ١ أ / ٢ أ / ٣ أ / ٨ أ», study .ui-climb/notes67/extras/report.md §1).
   Loaded first, right after config.js, so it hears errors in every later script. Nothing here may throw or wait.
   - What it hears: window errors, unhandled rejections, console.error, failed saves (data.js, by code only), a failed
     start (main.js), and what the APK's Java side kept from a crash or a killed WebView (DiagPlugin, on the next open).
   - Each one becomes a signature: the error's name + the first frame of our own code ("TypeError|reader.js:120:7"),
     or "save|<code>|<db code>|<collection>". Its message is scrubbed here (anything quoted that is not a code name,
     any non-Latin letters, URLs, emails, long numbers and tokens), and dropped whole for database and JSON errors.
     Never a book title, a note's words, a name or an email.
   - Two boxes on this phone: the last 10 for «حصلت مشكلة؟ ابعتهالنا» (Settings › عن التطبيق; the member sees it and
     chooses to send it, under their account: RPC err_report, 3 a day), and, only while «ساعدنا نحسّن التطبيق» is on,
     a queue of signatures with a count (20 a day) that goes at most every hour, never while a book is open, through
     RPC err_add (the server keeps a hash, never who). Once a day it also sends how long opening took (Err.marks).
   - A database without the migration answers "no such function": the phone goes quiet for a day. */
(function () {
  'use strict';
  const A = (window.A = window.A || {});
  const E = (A.Err = {});
  const pnow = () => {
    try {
      return Math.round(performance.now());
    } catch (e) {
      return 0;
    }
  };

  /* ---------- this phone's boxes (the app's U.store keys: 'qs:' + JSON; U isn't loaded yet) ---------- */
  const get = (k, d) => {
    try {
      const v = localStorage.getItem('qs:' + k);
      return v == null ? d : JSON.parse(v);
    } catch (e) {
      return d;
    }
  };
  const set = (k, v) => {
    if (window.__qsSigningOut) return;
    try {
      localStorage.setItem('qs:' + k, JSON.stringify(v));
    } catch (e) {}
  };
  const del = (k) => {
    try {
      localStorage.removeItem('qs:' + k);
    } catch (e) {}
  };
  const pad = (n) => String(n).padStart(2, '0');
  const dayOf = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const iso = () => new Date().toISOString();

  // the usage switch (usage.js keeps it as 'useOn'); tests that don't count anything set NAQRA_NO_USAGE
  E.on = () => !window.NAQRA_NO_USAGE && get('useOn', true) !== false;

  const LAST = 10; // the report sheet's list
  const DAY_SIGS = 20; // signatures queued a day
  const SIG_MAX = 1000; // a signature's count a day
  const KEEP_DAYS = 7; // the server takes today − 7 … today
  const GAP = 3600e3; // between two sends
  const WAIT = 24 * 3600e3; // after "no such function"
  E.BURST = 40; // errors handled a minute (an error loop stops here)

  /* ---------- scrubbing ---------- */
  const ID = /^[A-Za-z_$][\w$.\-]{0,40}$/;
  /* A message with nothing of the member's in it: only code names and the browser's own words stay. */
  E.scrub = (s) => {
    let m = String(s == null ? '' : s).slice(0, 600);
    // an apostrophe inside a word ("can't") is not a quote
    m = m.replace(/([A-Za-z])'([A-Za-z])/g, '$1$2');
    // quoted: a code name stays as [name], anything else goes as [~] («…», “…”, '…', "…", `…`; each closed by its
    // own mark, so a quote inside a quote goes whole)
    for (const [a, b] of [["'", "'"], ['"', '"'], ['`', '`'], ['«', '»'], ['“', '”'], ['‘', '’']]) {
      m = m.replace(new RegExp(`${a}([^${b}\\n]*)${b}`, 'g'), (all, x) => (ID.test(x) ? `[${x}]` : '[~]'));
    }
    // a quote left open: everything after it
    m = m.replace(/['"`«»“”‘’][^]*$/, '~');
    m = m.replace(/\b[a-z][a-z0-9+.\-]*:\/\/[^\s'")]+/gi, 'url');
    m = m.replace(/[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+\.[A-Za-z0-9.\-]+/g, '~');
    m = m.replace(/[^\x20-\x7e]+/g, '~'); // any word not in Latin letters (Arabic notes, names, titles)
    m = m.replace(/[0-9]{7,}/g, '~');
    m = m.replace(/\b[0-9a-f\-]{16,}\b/gi, '~');
    m = m.replace(/[^\s:/()~]{32,}/g, '~');
    m = m.replace(/\s+/g, ' ').trim();
    return m.slice(0, 200);
  };

  /* ---------- stack frames: file:line:col of our own code, nothing else ---------- */
  const FRAME = /(?:(https?|capacitor|file):\/\/([^/\s)]*))?(\/[^\s)?#:]*?)?\/?([A-Za-z0-9_.\-]+\.(?:js|html|mjs))(?:\?[^\s):]*)?:(\d+):(\d+)/;
  const frames = (stack) => {
    const out = [];
    for (const line of String(stack || '').split('\n')) {
      const m = FRAME.exec(line);
      if (!m) continue;
      if (m[2] && m[2] !== location.host) continue; // another origin (an extension, a CDN)
      const file = (/\/vendor\//.test(m[3] || '') ? 'vendor/' : '') + m[4];
      out.push(`${file}:${m[5]}:${m[6]}`);
      if (out.length >= 5) break;
    }
    return out;
  };
  // the first frame that isn't this file (the console wrapper) or a library, else the first one
  const appFrame = (fs) => fs.find((f) => !/^(errlog\.js|vendor\/)/.test(f)) || fs.find((f) => !/^errlog\.js/.test(f)) || '?';
  const word = (s, n = 30) => String(s || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, n) || 'x';

  /* ---------- where the member was (never a book id or title) ---------- */
  const ROUTES = /^(home|books|circle|me|shelf|settings|book|reader|notebook|friend|inbox|majlis|plan|guide|signin|nodb|join|boot)$/;
  E.route = () => {
    try {
      if (A.R && A.R.isOpen && A.R.isOpen()) return 'reader';
      const S = A.S;
      if (S && S.phase && S.phase !== 'ready') return ROUTES.test(S.phase) ? S.phase : 'boot';
      let r = (A.V && A.V.state && A.V.state.route) || 'boot';
      if (/^book-/.test(r)) r = 'book';
      return /^[a-z][a-z0-9-]{0,23}$/.test(r) ? r : 'other';
    } catch (e) {
      return 'boot';
    }
  };

  /* ---------- the phone ---------- */
  E.platform = () => {
    try {
      const C = window.Capacitor;
      if (C && C.isNativePlatform && C.isNativePlatform()) return 'apk';
      if ((window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone) return 'pwa';
    } catch (e) {}
    return 'web';
  };
  const UA = () => navigator.userAgent || '';
  // Android / iOS and the browser's major versions: "a13 c120"
  E.os = () => {
    const u = UA();
    const a = /Android (\d+)/.exec(u);
    const i = /(?:iPhone|iPad).*? OS (\d+)_/.exec(u);
    const c = /Chrome\/(\d+)/.exec(u);
    const f = /Firefox\/(\d+)/.exec(u);
    const sf = !c && /Version\/(\d+).*Safari/.exec(u);
    return [a ? 'a' + a[1] : i ? 'i' + i[1] : /Windows/.test(u) ? 'win' : /Mac OS/.test(u) ? 'mac' : /Linux/.test(u) ? 'linux' : '', c ? 'c' + c[1] : f ? 'f' + f[1] : sf ? 's' + sf[1] : ''].filter(Boolean).join(' ');
  };
  // the phone's model as its browser says it (the report sheet only, which the member reads before sending)
  E.device = () => {
    const u = UA();
    const m = /Android [\d.]+; ([^;)]+?)(?: Build\/|\))/.exec(u);
    const model = m && m[1] !== 'K' ? m[1].trim() : /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : '';
    const os = /Android ([\d.]+)/.exec(u);
    return E.scrub([model, os ? 'Android ' + os[1] : ''].filter(Boolean).join(' · ') || E.os()).slice(0, 60);
  };
  E.textScale = () => {
    try {
      return Math.round((parseFloat(getComputedStyle(document.documentElement).fontSize) / 16) * 100) || 100;
    } catch (e) {
      return 100;
    }
  };
  const WIDTHS = [320, 360, 390, 412, 480, 600, 768, 1024, 1280, 1440, 1920];
  E.widthBucket = () => {
    const w = window.innerWidth || 0;
    let b = 0;
    for (const x of WIDTHS) if (w >= x) b = x;
    return b;
  };
  // the app's version: the APK's build number, else the service worker's cache version (web)
  let ver = null;
  E.version = async () => {
    if (ver) return ver;
    try {
      if (E.platform() === 'apk') {
        const App = A.P && A.P.plugin && A.P.plugin('App');
        const info = App && App.getInfo ? await App.getInfo() : null;
        const b = parseInt(info && info.build, 10) || (A.Upd && A.Upd.current) || 0;
        if (b) return (ver = String(b));
      } else if (window.caches && caches.keys) {
        const k = (await caches.keys()).find((x) => /^naqra-sawa-[A-Za-z0-9]+$/.test(x));
        if (k) return (ver = k.slice('naqra-sawa-'.length, 'naqra-sawa-'.length + 12));
      }
    } catch (e) {}
    return '';
  };

  /* ---------- the two boxes ---------- */
  let busy = false;
  let burst = [0, 0]; // [minute, count]
  E._burst0 = () => (burst = [0, 0]); // tests
  /* One error: into the last-10 list, and (switch on) into the queue to send. */
  const add = (kind, sig, msg, stack, plat) => {
    if (busy) return;
    busy = true;
    try {
      const minute = Math.floor(Date.now() / 60000);
      if (burst[0] !== minute) burst = [minute, 0];
      if (++burst[1] > E.BURST) return;
      sig = String(sig).replace(/[^\x20-\x7e]/g, '').slice(0, 120);
      msg = E.scrub(msg);
      stack = (stack || []).join('\n').slice(0, 600);
      const r = E.route();
      const at = iso();
      const last = get('errLast', []);
      const list = Array.isArray(last) ? last : [];
      list.unshift({ k: kind, sig, m: msg, r, at });
      set('errLast', list.slice(0, LAST));
      if (!E.on()) return;
      const q = readQ();
      const day = dayOf();
      const d = q[day] || (q[day] = {});
      const it = d[sig];
      if (it) {
        it.n = Math.min(SIG_MAX, (it.n || 0) + 1);
        it.l = at;
        it.r = r;
      } else {
        if (Object.keys(d).length >= DAY_SIGS) return;
        d[sig] = { k: kind, m: msg, s: stack, n: 1, f: at, l: at, r, o: navigator.onLine !== false, p: plat || '' };
      }
      set('errQ', q);
    } catch (e) {
    } finally {
      busy = false;
    }
  };
  const readQ = () => {
    const q = get('errQ', null);
    if (!q || typeof q !== 'object') return {};
    const from = dayOf(new Date(Date.now() - KEEP_DAYS * 86400e3));
    for (const d of Object.keys(q)) if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < from || !q[d] || typeof q[d] !== 'object') delete q[d];
    return q;
  };
  E.queue = () => readQ();
  E.last = () => {
    const l = get('errLast', []);
    return Array.isArray(l) ? l.slice(0, LAST) : [];
  };
  /* The switch went off: nothing waits to be sent (the last-10 list stays on the phone, for the report sheet). */
  E.clear = () => {
    del('errQ');
    del('perfQ');
  };

  /* An Error (or anything thrown): its name, our first frame, the scrubbed message. */
  const seen = typeof WeakSet === 'function' ? new WeakSet() : null; // one error told twice (caught, then logged) counts once
  E.error = (kind, err, extra) => {
    try {
      if (seen && err && typeof err === 'object') {
        if (seen.has(err)) return;
        seen.add(err);
      }
      if (err && typeof err === 'object' && !(err instanceof Error) && !err.stack) {
        // a plain object: a database / API answer ({code, message, details, hint}): the code only
        const code = word(err.code || err.name || err.error || 'obj', 24);
        return add(kind, `${kind}|${code}`, '', [], extra);
      }
      if (err == null || typeof err !== 'object') return add(kind, `${kind}|${typeof err}`, '', [], extra);
      const name = word(err.name || (err.constructor && err.constructor.name) || 'Error');
      const fs = frames(err.stack);
      // a database / API error (it carries a code) or JSON: the message can hold the words it was given
      const code = err.code != null ? word(err.code, 24) : '';
      const drop = !!code || (name === 'SyntaxError' && /JSON/i.test(String(err.message || ''))) || /JSON/.test(String(err.message || '').slice(0, 40));
      const sig = code ? `${name}|${code}|${appFrame(fs)}` : `${name}|${appFrame(fs)}`;
      add(kind, sig, drop ? '' : err.message, fs, extra);
    } catch (e) {}
  };

  /* A save that didn't go (data.js): its code, the database's code and the collection, never the path's ids. */
  E.save = (err, path) => {
    try {
      const segs = String(path || '').split('/');
      let col = segs[0] || '';
      if (segs[0] === 'data' && segs[1] === 'users') col = segs[3] === 'my' ? 'my-' + (segs[4] || '') : segs[3] || 'priv';
      col = col.replace(/[^a-z-]/g, '').slice(0, 16) || 'x';
      const code = word((err && err.code) || 'unknown', 20);
      const pg = err && err.pg ? word(err.pg, 12) : navigator.onLine === false ? 'offline' : /fetch|network|load failed/i.test(String((err && err.message) || '')) ? 'net' : '-';
      add('save', `save|${code}|${pg}|${col}`, '', []);
    } catch (e) {}
  };
  /* The start failed (main.js): the whole app shows «nodb». */
  E.boot = (err) => E.error('boot', err);

  /* ---------- listening ---------- */
  window.addEventListener('error', (e) => {
    try {
      if (!(e instanceof ErrorEvent)) return; // a picture or a script that didn't load (those don't bubble anyway)
      const msg = String(e.message || '');
      if (/ResizeObserver loop/.test(msg)) return; // the browser's own note, harmless
      if (e.error) return E.error('js', e.error);
      if (!e.filename && /^Script error\.?$/.test(msg)) return; // another origin's error: nothing to learn
      const fs = e.filename ? frames(`${e.filename}:${e.lineno || 0}:${e.colno || 0}`) : [];
      add('js', `Error|${appFrame(fs)}`, msg, fs);
    } catch (x) {}
  });
  window.addEventListener('unhandledrejection', (e) => {
    try {
      E.error('rej', e && e.reason);
    } catch (x) {}
  });
  const orig = console.error;
  console.error = function () {
    try {
      const args = Array.prototype.slice.call(arguments);
      const err = args.find((a) => a instanceof Error);
      if (err) E.error('console', err);
      // words only: where it was said, never what
      else if (!busy) add('console', `console|${appFrame(frames(new Error().stack).filter((f) => !/^errlog\.js/.test(f)))}`, '', []);
    } catch (x) {}
    return orig.apply(console, arguments);
  };

  /* ---------- the APK's crashes and killed WebViews (DiagPlugin, Java), taken once on the next open ---------- */
  E.takeNative = async () => {
    try {
      const C = window.Capacitor;
      if (!C || !(C.isNativePlatform && C.isNativePlatform())) return 0;
      const has = typeof C.isPluginAvailable === 'function' ? C.isPluginAvailable('Diag') : !!(C.Plugins && C.Plugins.Diag);
      if (!has) return 0; // an APK from before (nothing native kept)
      const D = A.P && A.P.plugin ? A.P.plugin('Diag') : C.Plugins && C.Plugins.Diag;
      const r = D && D.take ? await D.take() : null;
      const items = (r && Array.isArray(r.items) && r.items) || [];
      for (const it of items.slice(0, 10)) {
        if (!it || typeof it !== 'object') continue;
        const fs = (Array.isArray(it.frames) ? it.frames : []).map((f) => String(f).replace(/[^A-Za-z0-9_.$:]/g, '').slice(0, 100)).filter(Boolean).slice(0, 5);
        if (it.kind === 'renderer') add('native', `renderer|${it.didCrash ? 'crash' : 'gone'}`, '', [], 'apk-native');
        else add('native', `crash|${word(String(it.cls || '').split('.').pop(), 40)}|${fs[0] || '?'}`, '', fs, 'apk-native');
      }
      return items.length;
    } catch (e) {
      return 0;
    }
  };

  /* ---------- how long opening took (once a day) ---------- */
  E.marks = { js: pnow() };
  if (typeof window.NAQRA_T0 === 'number') E.marks.html = Math.round(window.NAQRA_T0);
  const bucket = (ms) => {
    ms = Math.max(0, Math.round(+ms || 0));
    const step = ms < 1000 ? 50 : ms < 5000 ? 100 : ms < 20000 ? 500 : 1000;
    return Math.min(600000, Math.round(ms / step) * step);
  };
  const size2 = (n) => {
    n = Math.max(0, Math.round(+n || 0));
    if (n < 100) return n;
    const p = Math.pow(10, String(n).length - 2);
    return Math.round(n / p) * p;
  };
  let perfDone = false;
  let hidden0 = document.visibilityState === 'hidden';
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && !E.marks.paint && (hidden0 = true));
  E.mark = (k) => {
    if (E.marks[k] == null) E.marks[k] = pnow();
    if (k === 'main') ui(); // main.js starts: every script is in, before the first screen is drawn
    if (k === 'fresh' || k === 'paint') perfTry();
  };
  const perfTry = () => {
    if (perfDone || !E.marks.paint || (!E.marks.fresh && pnow() - E.marks.paint < 20000)) return;
    perfDone = true;
    try {
      // the first open of the day, seen on screen from its start, with the switch on
      if (hidden0 || !E.on() || get('perfDay', '') === dayOf()) return;
      const m = {};
      for (const k of ['html', 'js', 'main', 'paint', 'fresh']) if (E.marks[k] != null) m[k] = bucket(E.marks[k]);
      const b = (A.P && A.P.boot) || {};
      if (b.docs != null) m.docs = size2(b.docs);
      if (b.idb != null) m.idb = bucket(b.idb);
      if (b.cache != null) m.cache = b.cache ? 1 : 0;
      set('perfQ', { marks: m, day: dayOf() });
      set('perfDay', dayOf());
    } catch (e) {}
  };
  window.addEventListener('naqra:fresh', () => E.mark('fresh'));
  setTimeout(() => {
    if (!E.marks.fresh && E.marks.paint) perfTry();
  }, 25000);

  /* ---------- sending ---------- */
  let sending = false;
  const sb = () => {
    try {
      return A.P && A.P.configured && A.P.sb ? A.P.sb() : null;
    } catch (e) {
      return null;
    }
  };
  /* What was sent comes off the queue; what came meanwhile stays. */
  const subtract = (sent) => {
    const q = readQ();
    for (const s of sent) {
      const d = q[s.day];
      const it = d && d[s.sig];
      if (!it) continue;
      it.n -= s.n;
      if (it.n <= 0) delete d[s.sig];
      if (!Object.keys(d).length) delete q[s.day];
    }
    if (Object.keys(q).length) set('errQ', q);
    else del('errQ');
  };
  /* At most every hour (force: now), online, signed in, never while a book is open or another send runs. */
  E.flush = async (force) => {
    if (sending) return;
    try {
      if (!E.on() || navigator.onLine === false || !A.S || !A.S.me) return;
      if (!force && A.R && A.R.isOpen && A.R.isOpen()) return;
      const s = sb();
      if (!s) return;
      const now = Date.now();
      if (now < (+get('errWait', 0) || 0)) return;
      if (!force && now - (+get('errAt', 0) || 0) < GAP) return;
      const q = readQ();
      const items = [];
      for (const day of Object.keys(q).sort()) for (const [sig, it] of Object.entries(q[day])) if (items.length < 20 && it && it.n > 0) items.push({ day, sig, it });
      const pq = get('perfQ', null);
      const perf = pq && pq.marks && pq.day === dayOf() ? pq : null;
      if (pq && !perf) del('perfQ'); // a day old: the server keeps today's only
      if (!items.length && !perf) return;
      sending = true;
      set('errAt', now);
      const build = await E.version();
      const plat = E.platform();
      const os = E.os();
      const w = E.widthBucket();
      const ts = E.textScale();
      const p_items = items.map(({ day, sig, it }) => ({ sig, kind: it.k, msg: it.m || '', stack: it.s || '', n: it.n, day, first: it.f, last: it.l, route: it.r || '', build, platform: it.p || plat, os, w, ts, on: it.o !== false }));
      const args = { p_items };
      if (perf) args.p_perf = { marks: perf.marks, build, platform: plat, os };
      const { error } = await s.rpc('err_add', args);
      if (!error) {
        subtract(items.map(({ day, sig, it }) => ({ day, sig, n: it.n })));
        if (perf) del('perfQ');
        return;
      }
      const code = String(error.code || '');
      if (code === 'PGRST202' || code === '42883') set('errWait', Date.now() + WAIT); // no such function: quiet for a day
      else if (code === '22023') {
        subtract(items.map(({ day, sig, it }) => ({ day, sig, n: it.n }))); // a batch the server won't take: never again
        del('perfQ');
      }
      // anything else (offline, a timeout, signed out): kept for next time
    } catch (e) {
    } finally {
      sending = false;
    }
  };

  /* ---------- «حصلت مشكلة؟ ابعتهالنا» ---------- */
  const REP_MAX = 3;
  E.reportsLeft = () => {
    const r = get('errRep', null);
    return r && r.d === dayOf() ? Math.max(0, REP_MAX - (+r.n || 0)) : REP_MAX;
  };
  const repUsed = (n) => set('errRep', { d: dayOf(), n });
  // the screen before Settings (the sheet opens from Settings)
  let lastScreen = 'boot';
  E.lastScreen = () => lastScreen;
  /* Exactly what the sheet shows and sends. */
  E.reportInfo = async () => ({
    v: (await E.version()) || '',
    plat: E.platform(),
    dev: E.device(),
    os: E.os(),
    ts: E.textScale(),
    sc: `${window.innerWidth || 0}x${window.innerHeight || 0}`,
    route: lastScreen,
    on: navigator.onLine !== false,
    lang: (A.L && A.L.lang && A.L.lang()) || '',
  });
  E.reportErrors = () => E.last().map((x) => ({ k: x.k, sig: x.sig, m: x.m || '', r: x.r || '', at: x.at }));
  /* Send it: 'ok' | 'offline' | 'limit' | 'fail'. */
  E.sendReport = async (words) => {
    if (navigator.onLine === false) return 'offline';
    if (E.reportsLeft() <= 0) return 'limit';
    const s = sb();
    if (!s || !A.S || !A.S.me) return 'fail';
    try {
      const c = A.P.circle && A.P.circle();
      const { error } = await s.rpc('err_report', {
        p_circle: (c && c.id) || null,
        p_words: String(words || '').trim().slice(0, 1000),
        p_info: await E.reportInfo(),
        p_errors: E.reportErrors(),
      });
      if (!error) {
        repUsed(REP_MAX - E.reportsLeft() + 1);
        return 'ok';
      }
      if (/report limit/.test(error.message || '')) {
        repUsed(REP_MAX);
        return 'limit';
      }
      return 'fail';
    } catch (e) {
      return 'fail';
    }
  };

  /* The sheet and its Settings row need the app's views: they come once every script is in. */
  let uiDone = false;
  const ui = () => {
    const { U, L, S, V } = A;
    if (uiDone || !V || !L || !U) return;
    uiDone = true;
    const esc = U.esc;
    V.after = V.after || [];
    let started = false;
    V.after.push(() => {
      try {
        const r = E.route();
        if (r !== 'settings') lastScreen = r;
        if (!E.marks.paint && S.phase === 'ready' && V.state && V.state.route === 'home' && document.querySelector('#screen .home'))
          requestAnimationFrame(() => E.mark('paint'));
        if (started || !S.me || !(A.D && A.D.fresh && A.D.fresh())) return;
        started = true;
        E.takeNative().then((n) => n && setTimeout(() => E.flush(true), 1500));
        setTimeout(() => E.flush(), 6000);
      } catch (e) {}
    });
    const WHERE = {
      home: L('اليوم', 'Today', 'اليوم'),
      books: L('كتبنا', 'Our books', 'كتبنا'),
      book: L('صفحة كتاب', 'A book page', 'صفحة كتاب'),
      reader: L('القراية', 'Reading', 'القراءة'),
      circle: L('الحلقة', 'Circle'),
      me: L('أنا', 'Me'),
      shelf: L('مكتبتي', 'My shelf', 'مكتبتي'),
      settings: L('الإعدادات', 'Settings'),
    };
    const KIND = { js: 'JS', rej: 'Promise', console: 'Log', save: L('حفظ', 'Save', 'حفظ'), boot: L('فتح', 'Start', 'فتح'), native: 'Android' };
    const row = (k, v, ltr) => `<div class="er-r"><dt>${k}</dt><dd${ltr ? ' dir="ltr"' : ''}>${esc(String(v))}</dd></div>`;
    V.actions['err-report'] = async () => {
      const info = await E.reportInfo();
      const errs = E.reportErrors();
      const where = WHERE[info.route] || info.route;
      const list = errs.length
        ? `<ol class="er-list">${errs.map((x) => `<li><span class="er-k">${esc(KIND[x.k] || x.k)}</span><code dir="ltr">${esc(x.sig)}${x.m ? ' — ' + esc(x.m) : ''}</code><small>${esc(L.ago ? L.ago(x.at) : x.at)}</small></li>`).join('')}</ol>`
        : `<p class="muted sm er-none">${L('مفيش أخطاء متسجّلة على الموبايل ده', 'No errors recorded on this phone', 'لا أخطاء مسجّلة على هذا الجهاز')}</p>`;
      V.sheet({
        title: L('حصلت مشكلة؟', 'Something wrong?', 'حدثت مشكلة؟'),
        cls: 'er-sheet',
        html: `<p class="lead">${L('ده كل اللي هيتبعت:', 'This is everything that will be sent:', 'هذا كل ما سيُرسَل:')}</p>
          <dl class="er-info">
            ${row(L('نسخة التطبيق', 'App version', 'إصدار التطبيق'), (info.v ? info.v + ' · ' : '') + info.plat, true)}
            ${row(L('الجهاز', 'Device', 'الجهاز'), info.dev || '—', true)}
            ${row(L('حجم الخط', 'Text size', 'حجم الخط'), L.num ? L.num(info.ts) + '٪' : info.ts + '%')}
            ${row(L('الشاشة', 'Screen', 'الشاشة'), info.sc.replace('x', '×'), true)}
            ${row(L('كنت فين', 'You were on', 'كنتَ في'), where)}
            ${row(L('النت', 'Connection', 'الاتصال'), info.on ? L('شغال', 'Online', 'متصل') : L('مقطوع', 'Offline', 'غير متصل'))}
          </dl>
          <h3 class="er-h">${L('آخر الأخطاء', 'Latest errors', 'آخر الأخطاء')}${errs.length ? ` <small class="er-n">${L.num ? L.num(errs.length) : errs.length}</small>` : ''}</h3>
          ${list}
          <label class="vh" for="er-words">${L('حصل إيه؟', 'What happened?', 'ماذا حدث؟')}</label>
          <textarea id="er-words" class="er-words" rows="3" maxlength="1000" dir="auto" placeholder="${L('حصل إيه؟ (مش لازم)', 'What happened? (optional)', 'ماذا حدث؟ (اختياري)')}"></textarea>
          <div class="row-btns foot"><button class="btn" data-act="err-send">${L('ابعت', 'Send', 'أرسل')}</button></div>`,
      });
    };
    V.actions['err-send'] = async (b) => {
      if (b.disabled) return;
      b.disabled = true;
      const box = document.getElementById('er-words');
      const r = await E.sendReport(box ? box.value : '');
      b.disabled = false;
      if (r === 'ok') {
        const sh = V.sheets && V.sheets[V.sheets.length - 1];
        if (sh) sh.close();
        return U.toast(L('وصلت، شكرًا! 🙏', 'Sent. Thank you! 🙏', 'وصلت، شكرًا! 🙏'));
      }
      if (r === 'offline') return U.toast(L('محتاج إنترنت', 'Needs internet', 'يحتاج إلى إنترنت'), 'warn');
      if (r === 'limit') return U.toast(L('بعتّ ٣ النهارده. جرّب بكرة', 'You sent 3 today. Try tomorrow', 'أرسلتَ ٣ اليوم. حاول غدًا'), 'warn');
      U.toast(L('مقدرتش أبعتها. جرّب تاني بعدين', "Couldn't send it. Try again later", 'تعذّر الإرسال. حاول لاحقًا'), 'warn');
    };
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && E.flush());
    window.addEventListener('online', () => setTimeout(() => E.flush(), 2000));
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ui);
  else setTimeout(ui, 0);
})();
