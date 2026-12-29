/* Platform layer for the standalone app.
   It exposes the same small API the app was written against (window.claude.use('db' | 'user' | 'assets' | 'room' | 'downloads'))
   but backed by Supabase: Postgres tables with Row Level Security, Realtime for live updates and presence,
   and Storage for the PDF files. Documents are cached in IndexedDB and synced incrementally by updated_at,
   so the app opens instantly and keeps working through flaky connections. */
(function () {
  'use strict';
  const A = (window.A = window.A || {});
  const P = (A.P = {});
  const cfg = window.QS_CONFIG || {};

  P.cfg = cfg;
  P.configured = !!(cfg.supabaseUrl && cfg.supabaseAnonKey && window.supabase);
  P.native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  P.plugin = (name) => {
    const C = window.Capacitor;
    if (!C) return null;
    if (C.Plugins && C.Plugins[name]) return C.Plugins[name];
    try {
      return C.registerPlugin ? C.registerPlugin(name) : null;
    } catch (e) {
      return null;
    }
  };

  let sb = null;
  P.sb = () => {
    if (!sb && P.configured) {
      sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce', storageKey: 'qs-auth' },
        realtime: { params: { eventsPerSecond: 20 } },
        global: { fetch: (input, init) => authFetch(input, init) },
      });
      sb.auth.onAuthStateChange((ev) => (ev === 'TOKEN_REFRESHED' || ev === 'SIGNED_IN') && tokenWake());
    }
    return sb;
  };

  /* ---------- requests never go out as a stranger (notes67 n68 xs, «إضافات ٦») ----------
     The app opens with the saved session at once and the sign-in is refreshed in the background (P.session). Every
     request to the data, the files and the functions passes here. While I'm signed in (a saved session):
     - one that would go out with no sign-in of mine (supabase-js gave up refreshing: a weak connection) waits for a
       fresh one and goes with it, instead of going out as a stranger, whom the rules refuse (a lost save) or show
       nothing (an empty circle, «you were removed»);
     - one the server refuses for its sign-in (401: expired or not accepted) waits for a fresh one and is sent once more.
     The wait ends when a refresh lands, the session is gone (then the sign-in screen comes, main.js), the phone is
     offline, or after AUTH_WAIT; then it fails as «no connection», which the writes already handle (the outbox and the
     other boxes keep what waits and send it later). Sign-in's own requests (/auth/v1/) pass untouched. */
  const AUTH_WAIT = 120000;
  const plainFetch = (...a) => window.fetch(...a);
  const usable = (s) => !!(s && s.access_token && s.expires_at && s.expires_at * 1000 > Date.now() + 5000);
  let wakers = [];
  const tokenWake = () => {
    const w = wakers;
    wakers = [];
    w.forEach((f) => f());
  };
  // a moment, a refresh landing, or the connection coming back, whichever is first
  const nap = (ms) =>
    new Promise((res) => {
      const done = () => (clearTimeout(t), res());
      const t = setTimeout(done, ms);
      wakers.push(done);
    });
  let tokenWait = null;
  // a usable access token other than `bad` (the one refused, or none), or null
  const freshToken = (bad) => {
    if (tokenWait) return tokenWait.then((t) => (t && t !== bad ? t : t === null ? null : freshToken(bad)));
    tokenWait = (async () => {
      const until = Date.now() + AUTH_WAIT;
      for (let i = 0; ; i++) {
        const s = storedSession();
        if (!s) return null; // signed out
        if (usable(s) && s.access_token !== bad) return s.access_token;
        // offline it fails at once, as the request itself would (the boxes keep what waits)
        if (Date.now() > until || navigator.onLine === false) return null;
        try {
          await sb.auth.refreshSession();
        } catch (e) {}
        const s2 = storedSession();
        if (!s2) return null;
        if (usable(s2) && s2.access_token !== bad) return s2.access_token;
        await nap(Math.min(1000 * 2 ** i, 8000));
      }
    })().finally(() => (tokenWait = null));
    return tokenWait;
  };
  P._freshToken = freshToken; // tests
  const bearerOf = (init) => {
    const h = init && init.headers;
    if (!h) return '';
    const v = typeof h.get === 'function' ? h.get('Authorization') : h.Authorization || h.authorization;
    return String(v || '').replace(/^Bearer\s+/i, '');
  };
  const withBearer = (init, tok) => {
    const h = new Headers((init && init.headers) || {});
    h.set('Authorization', 'Bearer ' + tok);
    return Object.assign({}, init, { headers: h });
  };
  const noNet = () => new TypeError('Failed to fetch');
  async function authFetch(input, init) {
    const url = typeof input === 'string' ? input : input && input.url ? '' : String(input || '');
    if (!url || !/\/(rest|storage|functions)\/v1\//.test(url) || !storedSession()) return plainFetch(input, init);
    let tok = bearerOf(init);
    if (!tok || tok === cfg.supabaseAnonKey) {
      const t = await freshToken(tok);
      if (!t) throw noNet();
      init = withBearer(init, (tok = t));
    }
    const res = await plainFetch(input, init);
    if (res.status !== 401 || !storedSession()) return res;
    const t = await freshToken(tok);
    if (!t) return res;
    return plainFetch(input, withBearer(init, t));
  }

  const err = (code, message) => Object.assign(new Error(message || code), { code });
  const mapErr0 = (e) => {
    if (!e) return err('unavailable');
    if (e.code && /^(invalid_argument|unavailable|quota_exceeded|too_large|declined|refused)$/.test(e.code)) return e;
    const c = String(e.code || '');
    // the nudge limit (20261212030000_pokes_guard.sql): the caller says why, in words (V.poke)
    if (c === '42501' && /^nudge (refused|limit)/.test(e.message || '')) return err('refused', e.message);
    if (c === '23514' && /data_check/.test(e.message || '')) return err('too_large', e.message);
    if (c === '42501' || c === 'PGRST301' || c === '23514' || c === '22P02' || c === 'P0002' || c === '23503') return err('invalid_argument', e.message);
    if (c === '54000' || /too large|payload/i.test(e.message || '')) return err('invalid_argument', e.message);
    return err('unavailable', e.message);
  };
  /* the database's own code rides along (errlog.js counts failed saves by it; never the message) */
  const mapErr = (e) => {
    const r = mapErr0(e);
    if (e && r !== e && e.code && !r.pg) r.pg = String(e.code).slice(0, 12);
    return r;
  };
  P.mapErr = mapErr;

  /* ---------- auth ---------- */
  /* The stored session, for starting offline (supabase-js would wait ~30 s trying to refresh, then give up). */
  const storedSession = () => {
    try {
      const s = JSON.parse(localStorage.getItem('qs-auth') || 'null');
      return s && s.user && s.refresh_token ? s : null;
    } catch (e) {
      return null;
    }
  };
  /* Opening (notes67 n68 xs, «إضافات ٦»): with a saved session the app goes in at once, without waiting for the server
     to refresh the sign-in (an expired access token meant one network round trip, with no time limit, before «اليوم»
     on nearly every morning's open). supabase-js refreshes it in the background (getSession below), and every request
     waits for that refresh before it goes (and authFetch above never lets one out as a stranger). A session the server
     no longer accepts (expired or revoked) is dropped there: SIGNED_OUT reloads into the sign-in screen (main.js), as
     before. A sign-in link being opened (?code= / #access_token=) still waits, so its new session wins. */
  let bgCheck = null;
  P.session = async () => {
    if (!navigator.onLine) return storedSession();
    const saved = storedSession();
    if (saved && !/[?&#](code|access_token|error_description)=/.test(location.search + location.hash)) {
      if (!bgCheck) bgCheck = P.sb().auth.getSession().catch(() => {});
      return saved;
    }
    try {
      const { data, error } = await P.sb().auth.getSession();
      if (data && data.session) return data.session;
      if (error && (error.name === 'AuthRetryableFetchError' || error.status === 0)) return storedSession();
      return null;
    } catch (e) {
      return storedSession();
    }
  };
  P.sendCode = async (email) => {
    const { error } = await P.sb().auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.href.split('#')[0].split('?')[0] } });
    if (error) throw error;
  };
  P.verifyCode = async (email, token) => {
    const { data, error } = await P.sb().auth.verifyOtp({ email, token, type: 'email' });
    if (error) throw error;
    return data.session;
  };
  P.signOut = async () => {
    window.__qsSigningOut = true; // stops late writes to localStorage (see U.store.set)
    try {
      window.sessionStorage?.removeItem('naqra:reply-trial');
    } catch {}
    try {
      await P.sb().auth.signOut();
    } catch (e) {}
    // kept: this phone's language and look, and `meTab` (did this phone run the app before «أنا» left the tab bar;
    // nothing personal). Wiped, the reload would decide it again with the circles list gone and call an old phone
    // new (v-core.js, walks 60 C4)
    try {
      for (const k of Object.keys(localStorage)) if ((k.startsWith('qs:') && !/^qs:(lang|uiLang|uiLangAr|theme|sound|meTab)$/.test(k)) || k === 'qs-auth') localStorage.removeItem(k);
    } catch (e) {}
    try {
      indexedDB.deleteDatabase('qs-sync');
      indexedDB.deleteDatabase('qs-books');
      indexedDB.deleteDatabase('qs-pics'); // pictures kept on this phone (pics.js)
    } catch (e) {}
    location.replace(location.pathname + location.search);
  };

  /* ---------- circles ---------- */
  let circlesAsk = null; // the last list asked for: {uid, at, p}
  P.myCircles = (uid) => {
    const p = (async () => {
      const { data, error } = await P.sb().from('circle_members').select('role, joined_at, circles(id, name, settings, invite_code, created_at)').eq('user_id', uid);
      if (error) throw error;
      return (data || []).filter((r) => r.circles).map((r) => Object.assign({ role: r.role }, r.circles));
    })();
    circlesAsk = { uid, at: Date.now(), p };
    p.catch(() => {});
    return p;
  };
  P.createCircle = async (name) => {
    const { data, error } = await P.sb().rpc('create_circle', { p_name: name });
    if (error) throw error;
    return data;
  };
  P.joinCircle = async (code) => {
    const { data, error } = await P.sb().rpc('join_circle', { p_code: code });
    if (error) throw error;
    return data;
  };
  /* The circle an invite code is for, before joining it: {id, name, member} (RPC invite_circle, 20261211000000).
     null when the server can't say (no connection, or a database without the RPC); a wrong code throws P0002. */
  P.inviteCircle = async (code) => {
    const { data, error } = await P.sb().rpc('invite_circle', { p_code: code });
    if (error) {
      if (error.code === 'P0002') throw error;
      return null;
    }
    return data && data.id ? data : null;
  };
  P.resetInvite = async (circleId) => {
    const { data, error } = await P.sb().rpc('reset_invite_code', { p_circle: circleId });
    if (error) throw error;
    return data;
  };
  P.removeMember = async (circleId, uid) => {
    const { error } = await P.sb().rpc('remove_member', { p_circle: circleId, p_user: uid });
    if (error) throw error;
  };
  P.setRole = async (circleId, uid, role) => {
    const { error } = await P.sb().rpc('set_member_role', { p_circle: circleId, p_user: uid, p_role: role });
    if (error) throw error;
  };
  P.transferOwnership = async (circleId, uid) => {
    const { error } = await P.sb().rpc('transfer_ownership', { p_circle: circleId, p_user: uid });
    if (error) throw error;
  };
  P.leaveCircle = async (circleId) => {
    const { error } = await P.sb().rpc('leave_circle', { p_circle: circleId });
    if (error) throw error;
  };
  P.deleteCircle = async (circleId) => {
    const { error } = await P.sb().rpc('delete_circle', { p_circle: circleId });
    if (error) throw error;
  };
  // how many are in it as the server has it now; 0 when it can't say (no connection, no answer in 8 s)
  P.memberCount = (circleId) => Promise.race([Promise.resolve(P.sb().from('circle_members').select('user_id').eq('circle_id', circleId)).then((r) => (r.error ? 0 : (r.data || []).length), () => 0), new Promise((r) => setTimeout(() => r(0), 8000))]);
  // files of circles I deleted whose books nobody kept, still there: only the server says which (20261225120000_council_keep.sql)
  P.goneFiles = () => Promise.resolve(P.sb().rpc('gone_files_left')).then((r) => (!r.error && Array.isArray(r.data) ? r.data : []), () => []);
  /* Leaving or being removed keeps my books and reading in a circle of my own (20261223120000_keep_reading.sql). Asked
     before the app promises it; false from a database without it, or with no answer in 3 s. */
  P.keepsReading = () => Promise.race([Promise.resolve(P.sb().rpc('keeps_reading')).then((r) => !r.error && r.data === true, () => false), new Promise((r) => setTimeout(() => r(false), 3000))]);
  // {<a circle I am out of>: <my own circle that holds what was mine in it>}
  P.keptPlaces = () => Promise.resolve(P.sb().rpc('kept_places')).then((r) => (!r.error && r.data) || {}, () => ({}));
  /* Where a shared link points. Inside the APK the page is https://localhost/… (capacitor.config.json), and a page
     opened from this computer or the home network is no better on a friend's phone: those share the public site
     (config.js siteUrl). A page on a public http(s) host (the site, a preview) shares its own address. */
  P.shareBase = (href = location.href, native = P.native) => {
    const here = String(href).split('#')[0].split('?')[0];
    let u = null;
    try {
      u = new URL(here);
    } catch (e) {}
    const h = (u && u.hostname.replace(/^\[|\]$/g, '')) || '';
    const local = native || !u || !/^https?:$/.test(u.protocol) || !h || /^(localhost|0\.0\.0\.0|::1?|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/i.test(h) || /\.(local|localhost)$/i.test(h);
    return local && cfg.siteUrl ? cfg.siteUrl : here;
  };
  /* …/#join-<code>; an invite to one book puts it before the hash (…/?b=<id>#join-<code>), so the apps that read
     only the hash still join. */
  P.inviteLink = (code, book) => `${P.shareBase()}${book ? `?b=${encodeURIComponent(book)}` : ''}#join-${code}`;

  /* ---------- tiny IndexedDB cache for synced documents ---------- */
  const idb = (() => {
    let dbp = null;
    const open = () =>
      (dbp =
        dbp ||
        new Promise((res, rej) => {
          try {
            const r = indexedDB.open('qs-sync', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('kv');
            r.onsuccess = () => res(r.result);
            r.onerror = () => rej(r.error);
          } catch (e) {
            rej(e);
          }
        }));
    const run = (mode, fn) =>
      open().then(
        (db) =>
          new Promise((res) => {
            try {
              const t = db.transaction('kv', mode);
              const q = fn(t.objectStore('kv'));
              t.oncomplete = () => res(q && 'result' in q ? q.result : null);
              t.onerror = t.onabort = () => res(null);
            } catch (e) {
              res(null);
            }
          })
      );
    return {
      get: (k) => run('readonly', (s) => s.get(k)).catch(() => null),
      put: (k, v) => run('readwrite', (s) => s.put(v, k)).catch(() => null),
    };
  })();

  /* ---------- the circle-scoped document store ---------- */
  const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const deepMerge = (a, b) => {
    if (!isObj(a) || !isObj(b)) return clone(b);
    const out = Object.assign({}, a);
    for (const k of Object.keys(b)) out[k] = isObj(a[k]) && isObj(b[k]) ? deepMerge(a[k], b[k]) : clone(b[k]);
    return out;
  };
  /* What profile_merge / circle_settings_merge do on the server, done here for the optimistic copy: patch merged key
     by key, the paths in drop removed, the counters in add added (never below 0). */
  const patchWith = (a, patch, drop, add) => {
    const out = deepMerge(isObj(a) ? a : {}, patch || {});
    for (const p of drop || []) {
      let o = out;
      for (let i = 0; i < p.length - 1 && isObj(o); i++) o = isObj(o[p[i]]) ? (o[p[i]] = Object.assign({}, o[p[i]])) : null;
      if (isObj(o)) delete o[p[p.length - 1]];
    }
    for (const [k, sub] of Object.entries(add || {})) {
      if (!isObj(sub)) continue;
      out[k] = Object.assign({}, isObj(out[k]) ? out[k] : {});
      for (const [s, n] of Object.entries(sub)) if (typeof n === 'number') out[k][s] = Math.max(0, (typeof out[k][s] === 'number' ? out[k][s] : 0) + n);
    }
    return out;
  };
  const freeze = (o) => {
    if (o && typeof o === 'object' && !Object.isFrozen(o)) {
      Object.freeze(o);
      for (const v of Object.values(o)) freeze(v);
    }
    return o;
  };
  const getField = (o, f) => f.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o);

  /* Shelf books: one row each in shelf_books (see migrations/…_shelf_books.sql). */
  const BOOK_ID = /^[A-Za-z0-9_.~:@+-]{1,64}$/;
  const BOOK_PAGE = 1000; // Supabase answers at most 1000 rows per request
  const BOOK_BATCH = 500; // rows per upsert request
  const BOOK_BATCH_CHARS = 1500000; // …and at most this much JSON
  const BOOK_MAX_BYTES = 32000; // per-row cap in the database is 32768 (pg_column_size)
  const noTable = (e) => !!e && (e.code === 'PGRST205' || e.code === '42P01' || (e.code === 'PGRST200' && /shelf_books/.test(e.message || '')));
  const itemTime = (x) => (x && Date.parse(x.updatedAt || x.at)) || 0;
  const utf8Len = (s) => (typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(s).length : unescape(encodeURIComponent(s)).length);
  const legacyOf = (leg) => {
    const { items, ...other } = (leg && leg.data) || {};
    return { other, items: isObj(items) ? items : {} };
  };
  const rowable = (id, v) => BOOK_ID.test(id) && isObj(v);

  P.open = async (circle, me) => {
    const client = P.sb();
    const C = circle.id;
    const cacheKey = 'sync:' + C;
    const st = {
      docs: new Map(), // "col|id" -> {col, id, data, at}
      roles: new Map(), // uid -> role
      joined: new Map(), // uid -> circle_members.joined_at (when they joined this circle)
      profiles: new Map(), // uid -> {data, at}
      shelves: new Map(), // uid -> {data, at}: the shelves row (other keys, plus items an older app version wrote there)
      books: new Map(), // uid -> Map(id -> {data, at, deleted}): shelf_books rows (tombstones too: they hide legacy items)
      bookSince: '1970-01-01T00:00:00Z', // newest shelf_books updated_at fetched for the members in bookUsers
      bookUsers: new Set(), // members whose rows were fully fetched up to bookSince
      circle: Object.assign({}, circle),
      since: '1970-01-01T00:00:00Z',
    };
    const views = new Map(); // uid -> frozen shelf/<uid> view (legacy items ∪ rows), rebuilt after a change
    let booksReady = false; // my own rows were fetched in this session (gates moving legacy items into rows)
    let booksMissing = false; // the shelf_books table is not there yet: fall back to the one-row shelf
    let migrating = false; // moving my legacy shelf items into rows right now
    const listeners = new Set();
    let ready = false;
    /* Fresh: the first refresh from the server has finished (with a cache the app shows it at once and refreshes
       in the background). One-time steps that write from what they read wait for it (P.fresh, the event
       'naqra:fresh'): a phone back after weeks must not write from its old copy. */
    let fresh = false;
    let freshMiss = false; // the first refresh failed: any later catch-up that lands counts as it
    const markFresh = () => {
      if (fresh || P.fresh !== isFresh) return;
      fresh = true;
      window.dispatchEvent(new Event('naqra:fresh'));
    };
    const isFresh = () => fresh;
    P.fresh = isFresh;

    /* ---------- writes are serialised per document (also the legacy shelf move) ---------- */
    const chains = new Map();
    const serial = (key, fn) => {
      const prev = chains.get(key) || Promise.resolve();
      const next = prev.catch(() => {}).then(fn);
      chains.set(key, next);
      next.finally(() => chains.get(key) === next && chains.delete(key)).catch(() => {});
      return next;
    };

    /* Path routing: some collections live in their own tables. */
    const route = (path) => {
      const segs = path.split('/');
      if (path === 'meta/circle') return { kind: 'circle' };
      if (segs.length === 2 && segs[0] === 'members') return { kind: 'profile', uid: segs[1] };
      if (segs.length === 2 && segs[0] === 'shelf') return { kind: 'shelf', uid: segs[1] };
      return { kind: 'doc', col: segs.slice(0, -1).join('/'), id: segs[segs.length - 1] };
    };
    const checkPath = (path, even) => {
      const segs = String(path).split('/');
      if (!segs.every((s) => /^[A-Za-z0-9_.~:@+-]{1,200}$/.test(s) && s !== '.' && s !== '..')) throw new TypeError('bad path segment: ' + path);
      if ((segs.length % 2 === 0) !== even) throw new TypeError(`path "${path}" has ${segs.length} segments`);
    };

    let circleView = null, circleSrc = null;
    const readDoc = (path) => {
      const r = route(path);
      if (r.kind === 'circle') {
        if (circleSrc !== st.circle) {
          circleSrc = st.circle;
          circleView = freeze(Object.assign({}, clone(st.circle.settings) || {}, { name: st.circle.name }));
        }
        return circleView;
      }
      if (r.kind === 'profile') return st.roles.has(r.uid) && st.profiles.has(r.uid) ? st.profiles.get(r.uid).data : undefined;
      if (r.kind === 'shelf') return st.roles.has(r.uid) ? shelfView(r.uid) : undefined;
      if (r.col === privCol && r.id === 'priv') return privView();
      if (r.col === MINE.prog) return progView(r.id);
      const d = isMine6(r.col) ? mineDoc(r.col, r.id) : st.docs.get(r.col + '|' + r.id);
      return d ? d.data : undefined;
    };
    /* shelf/<uid> = the shelves row's other keys + items: legacy shelves.data.items ∪ shelf_books rows
       (a row wins over a legacy item with the same id; a deleted row removes it). Built once per change. */
    function shelfView(uid) {
      if (views.has(uid)) return views.get(uid);
      const leg = st.shelves.get(uid);
      const rows = st.books.get(uid);
      let v;
      if (leg || (rows && rows.size)) {
        const { items: li, ...other } = (leg && leg.data) || {};
        const items = isObj(li) ? Object.assign({}, li) : {};
        if (rows) for (const [id, b] of rows) {
          if (b.deleted) delete items[id];
          else items[id] = b.data;
        }
        v = freeze(Object.assign(other, { items }));
      }
      views.set(uid, v);
      return v;
    }
    const readCol = (col) => {
      const out = [];
      if (col === 'members') {
        for (const uid of st.roles.keys()) if (st.profiles.has(uid)) out.push([uid, st.profiles.get(uid).data]);
      } else if (col === 'shelf') {
        for (const uid of st.roles.keys()) {
          const v = shelfView(uid);
          if (v) out.push([uid, v]);
        }
      } else if (col === MINE.prog && EL.docs.size) {
        const ids = new Set();
        for (const d of st.docs.values()) if (d.col === col && (shownIn(C, d) || twice.has(d.id))) ids.add(d.id);
        for (const d of EL.docs.values()) if (d.col === col && (shownIn(d.c, d) || twice.has(d.id))) ids.add(d.id);
        for (const id of ids) out.push([id, progView(id)]);
      } else if (isMine6(col) && EL.docs.size) {
        for (const d of st.docs.values()) if (d.col === col && shownIn(C, d)) out.push([d.id, d.data]);
        for (const d of EL.docs.values()) if (d.col === col && shownIn(d.c, d)) out.push([d.id, d.data]);
      } else {
        for (const d of st.docs.values()) if (d.col === col) out.push([d.id, d.data]);
      }
      return out;
    };

    /* ---------- listeners ---------- */
    let pending = false;
    const dirty = new Set();
    const touch = (col) => {
      dirty.add(col);
      if (col === privCol || isMine6(col)) mineTouched(col);
      if (pending) return;
      pending = true;
      queueMicrotask(() => {
        pending = false;
        const cols = new Set(dirty);
        dirty.clear();
        if (homes()) MINE6.concat(privCol).forEach((c) => cols.add(c)); // a book shows from another circle now
        else if (EL.docs.size && cols.has(MINE.notes)) cols.add(privCol); // stars and notes are told apart by them
        for (const l of listeners) if (cols.has('*') || cols.has(l.col)) deliver(l);
        saveCache();
      });
    };
    // Stored bodies are frozen once when they enter the store, so snapshots hand them out without copying.
    const docSnap = (path, data) => ({ id: path.split('/').pop(), exists: data !== undefined, data: () => data, metadata: { fromCache: !ready, hasPendingWrites: false } });
    function deliver(l) {
      try {
        if (l.kind === 'doc') {
          const data = readDoc(l.path);
          if (l.seen && data === l.last) return;
          l.seen = true;
          l.last = data;
          l.cb(docSnap(l.path, data));
        } else {
          let rows = readCol(l.col);
          for (const [f, op, v] of l.q.where) rows = rows.filter(([, d]) => cmp(getField(d, f), op, v));
          if (l.q.order) {
            const [f, dir] = l.q.order;
            rows.sort((a, b) => {
              const x = getField(a[1], f), y = getField(b[1], f);
              if (x === undefined) return 1;
              if (y === undefined) return -1;
              return (x < y ? -1 : x > y ? 1 : 0) * (dir === 'desc' ? -1 : 1);
            });
          } else rows.sort((a, b) => (a[0] < b[0] ? -1 : 1));
          if (l.q.limit) rows = rows.slice(0, l.q.limit);
          // Delivered only when this collection changed; skip if the visible rows are the very same objects.
          if (l.lastRows && l.lastRows.length === rows.length && rows.every((r, i) => r[0] === l.lastRows[i][0] && r[1] === l.lastRows[i][1])) return;
          l.lastRows = rows;
          const docs = rows.map(([id, d]) => ({ id, exists: true, data: () => d, metadata: {} }));
          l.cb({ docs, size: docs.length, empty: !docs.length, docChanges: () => [], metadata: { fromCache: !ready, hasPendingWrites: false } });
        }
      } catch (e) {
        console.error(e);
      }
    }
    function cmp(a, op, b) {
      switch (op) {
        case '==': return a === b;
        case '!=': return a !== b;
        case '<': return a < b;
        case '<=': return a <= b;
        case '>': return a > b;
        case '>=': return a >= b;
        case 'in': return Array.isArray(b) && b.includes(a);
        case 'not-in': return Array.isArray(b) && !b.includes(a);
        case 'array-contains': return Array.isArray(a) && a.includes(b);
      }
      return false;
    }

    /* ---------- applying server rows ---------- */
    const applyDoc = (row) => {
      if (row && row.circle_id && row.circle_id !== C) return applyElse(row); // a private doc of mine in another circle
      if (!row || row.circle_id !== C) return;
      const k = row.col + '|' + row.id;
      const cur = st.docs.get(k);
      if (cur && cur.at && row.updated_at && cur.at > row.updated_at) return; // older echo
      if (row.deleted) st.docs.delete(k);
      else st.docs.set(k, { col: row.col, id: row.id, data: freeze(row.data || {}), at: row.updated_at });
      touch(row.col);
    };
    const applyProfile = (row, map, col) => {
      if (!row || !row.user_id) return;
      const cur = map.get(row.user_id);
      if (cur && cur.at && row.updated_at && cur.at > row.updated_at) return;
      if (map === st.shelves) views.delete(row.user_id);
      map.set(row.user_id, { data: freeze(row.data || {}), at: row.updated_at });
      touch(col);
    };
    const applyShelf = (row) => {
      applyProfile(row, st.shelves, 'shelf');
      if (row && row.user_id === me) maybeMigrate();
    };
    // One shelf_books row; true if it changed something. The caller touches 'shelf'.
    const putBook = (row) => {
      if (!row || !row.user_id || typeof row.id !== 'string') return false;
      let m = st.books.get(row.user_id);
      const cur = m && m.get(row.id);
      if (cur && cur.at && row.updated_at && cur.at >= row.updated_at) return false; // older or the same (an echo)
      if (!m) st.books.set(row.user_id, (m = new Map()));
      m.set(row.id, { data: row.deleted ? null : freeze(row.data || {}), at: row.updated_at || null, deleted: !!row.deleted });
      views.delete(row.user_id);
      return true;
    };
    // Live rows come one message each (an import is thousands): apply them together, a moment later.
    // They do not move bookSince (Realtime may drop events under load); after a burst, a delta fetch
    // a little later picks up anything missed and moves it.
    let rtBooks = [], rtBooksT = 0, burstT = 0;
    const queueBook = (row) => {
      rtBooks.push(row);
      if (!rtBooksT) rtBooksT = setTimeout(flushBooks, 80);
    };
    function flushBooks() {
      rtBooksT = 0;
      const rows = rtBooks;
      rtBooks = [];
      let changed = false;
      for (const r of rows) if (st.roles.has(r.user_id) || r.user_id === me) changed = putBook(r) || changed;
      if (changed) touch('shelf');
      if (rows.length >= 50 && ready) {
        clearTimeout(burstT);
        burstT = setTimeout(() => fetchBooks().catch(() => {}), 3000);
      }
    }

    /* ---------- my own books, wherever they live (notes73 r8) ----------
       A personal book (`my-…`) is mine in every circle, and stays stored in the one it was added in: its doc, progress,
       notes, headings, ink and pictures in that circle's data/users/<me>/my/…, its place, bookmarks, private notes and
       stars in that circle's `priv`. This store (EL) holds that part of my private tree from my other circles; the reads
       below (readDoc, readCol) hand the views one joined copy, and every write finds the circle of its book (slotOf,
       splitPriv), so no screen and no caller knows. Nothing is moved or copied, and nothing of it is ever put in the open
       circle's docs. Never read: anything else of another circle.
       One book in two circles (a copy kept in «قراءتي» while I'm back in the circle): the one whose progress was saved
       last shows and is written to (homes), with what was read and marked done in both (progView). The other one stays as
       it is, except that what I take off (pages un-counted, a mark undone) comes off it too, or it would come back. */
    const EL_KEY = 'mine:' + me;
    const privCol = `data/users/${me}`;
    const MINE = { books: `${privCol}/my/books`, prog: `${privCol}/my/prog`, notes: `${privCol}/my/notes`, heads: `${privCol}/my/heads`, ink: `${privCol}/my/ink`, pics: `${privCol}/my/pics` };
    const MINE6 = Object.values(MINE);
    const mineSet = new Set(MINE6);
    const isMine6 = (col) => mineSet.has(col);
    const personal = (b) => typeof b === 'string' && b.startsWith('my-');
    const EPOCH = '1970-01-01T00:00:00Z';
    const EL = {
      docs: new Map(), // "circle|col|id" -> {c, col, id, data, at}: only docs of personal books, and each circle's priv
      ids: new Set(), // my other circles
      solo: new Set(), // the one of my own («قراءتي», settings.solo)
      since: new Map(), // circle -> [docs, ink]: how far each was read (two queries, two checkpoints)
      fresh: false, // read from the server in this session
      at: 0, // when the last read that finished had started
      dirty: false,
    };
    const bookOfDoc = (col, id, data) => (col === MINE.books || col === MINE.prog ? id : col === MINE.ink ? id.slice(0, id.lastIndexOf('~')) : (data && data.b) || '');
    let home = new Map(); // personal book -> the circle it shows from
    let twice = new Map(); // personal book in two circles or more -> those circles
    let homesStale = true, homesMoved = false, homesVer = 0, notesVer = 0;
    function mineTouched(col) {
      EL.dirty = true;
      if (col === MINE.books || col === MINE.prog) homesStale = true;
      if (col === MINE.notes) notesVer++;
    }
    /* Works `home` out again when a book or its progress changed; true when a book shows from somewhere new since the
       last delivery. A book deleted a moment ago keeps its circle, so what is still to be cleaned up finds it. */
    function homes() {
      if (homesStale) {
        homesStale = false;
        const live = new Map();
        const add = (c, id) => personal(id) && (live.get(id) || live.set(id, []).get(id)).push(c);
        for (const d of EL.docs.values()) if (d.col === MINE.books) add(d.c, d.id);
        if (live.size || home.size) for (const d of st.docs.values()) if (d.col === MINE.books) add(C, d.id);
        const readAt = (c, id) => {
          const d = c === C ? st.docs.get(MINE.prog + '|' + id) : EL.docs.get(`${c}|${MINE.prog}|${id}`);
          return String((d && (d.data.updatedAt || d.data.lastAt)) || '');
        };
        twice = new Map([...live].filter(([, cs]) => cs.length > 1));
        for (const [id, cs] of live) {
          // the same rule in whichever circle is open: read last, then a circle before my own place, then by id
          const c = cs.length === 1 ? cs[0] : cs.slice().sort((a, b) => readAt(b, id).localeCompare(readAt(a, id)) || EL.solo.has(a) - EL.solo.has(b) || (a < b ? -1 : 1))[0];
          if (home.get(id) !== c) {
            if (c !== C || home.has(id)) homesMoved = true;
            home.set(id, c);
            homesVer++;
          }
        }
      }
      const moved = homesMoved;
      homesMoved = false;
      return moved;
    }
    const homeOf = (b) => {
      if (!personal(b) || !EL.docs.size) return C;
      if (homesStale && homes()) homesMoved = true; // still to be told to the listeners
      return home.get(b) || C;
    };
    const shownIn = (c, d) => {
      const b = bookOfDoc(d.col, d.id, d.data);
      return personal(b) ? homeOf(b) === c : c === C;
    };
    const mineDoc = (col, id) => {
      const d = st.docs.get(col + '|' + id);
      if ((d && shownIn(C, d)) || !EL.docs.size) return d;
      for (const c of EL.ids) {
        const e = EL.docs.get(`${c}|${col}|${id}`);
        if (e && shownIn(c, e)) return e;
      }
      return undefined;
    };
    /* A book's progress as it shows. In two circles: the pages, days and marks of both; the page I'm on, and anything both
       say differently, from the one it shows from. */
    const rangeKey = (k) => /^(seen|doneP|outP)$|^(seen|outP)@/.test(k);
    const MARKS = ['done', 'doneR', 'doneO', 'doneA'];
    const progAt = (c, id) => (c === C ? st.docs.get(MINE.prog + '|' + id) : EL.docs.get(`${c}|${MINE.prog}|${id}`));
    const others = (id) => (EL.docs.size ? (homeOf(id), twice.get(id) || []).filter((c) => c !== homeOf(id)).map((c) => progAt(c, id)).filter(Boolean) : []);
    const progMemo = new Map(); // book -> {key, view}
    function progView(id) {
      const d = mineDoc(MINE.prog, id);
      const more = others(id);
      if (!more.length) return d && d.data;
      const key = [d && d.data, ...more.map((x) => x.data)];
      const was = progMemo.get(id);
      if (was && was.key.length === key.length && was.key.every((x, i) => x === key[i])) return was.view;
      const own = (d && d.data) || {};
      const view = Object.assign({}, d ? own : more[0].data);
      for (const o of more.map((x) => x.data)) {
        for (const k of Object.keys(o)) if (rangeKey(k) && Array.isArray(o[k])) view[k] = A.U.rangesAdd((Array.isArray(view[k]) ? view[k] : []).concat(o[k]), []);
        for (const w of Object.keys(isObj(o.done) ? o.done : {})) {
          if ((view.done || {})[w] || (own.autoOff || {})[w]) continue; // marked here too, or its mark taken off by hand
          for (const k of MARKS) if (isObj(o[k]) && w in o[k]) view[k] = Object.assign({}, view[k], { [w]: o[k][w] });
        }
        if (o.finished && !view.finished) view.finished = o.finished;
      }
      progMemo.set(id, { key, view: freeze(view) });
      return view;
    }

    /* Where one doc is written: {c, get, put}. put(null) takes it off this phone. A doc of another circle that isn't my
       private one (a circle book's progress sent from here) has no copy on this phone. */
    const slotAt = (c, col, id) => {
      const mine = isMine6(col) || (col === privCol && id === 'priv');
      const map = c === C ? st.docs : mine ? EL.docs : null;
      const k = c === C ? col + '|' + id : `${c}|${col}|${id}`;
      return {
        c, col, id,
        get: () => (map ? map.get(k) : undefined),
        put: (d) => {
          if (!map) return;
          if (d) map.set(k, Object.assign(c === C ? { col, id } : { c, col, id }, { data: d.data, at: d.at }));
          else map.delete(k);
          touch(col);
          if (c !== C) soonElse();
        },
      };
    };
    const slotOf = (r, body, into) => {
      if (into) return slotAt(into, r.col, r.id);
      if (!isMine6(r.col) || !EL.docs.size) return slotAt(C, r.col, r.id);
      const d = mineDoc(r.col, r.id);
      if (d) return slotAt(d.c || C, r.col, r.id);
      return slotAt(homeOf(bookOfDoc(r.col, r.id, body)), r.col, r.id);
    };
    function applyElse(row) {
      const priv = row.col === privCol && row.id === 'priv';
      if (!priv && !isMine6(row.col)) return;
      const k = `${row.circle_id}|${row.col}|${row.id}`;
      const cur = EL.docs.get(k);
      if (cur && cur.at && row.updated_at && cur.at > row.updated_at) return; // older echo
      const keep = !row.deleted && (priv || personal(bookOfDoc(row.col, row.id, row.data)));
      if (!keep && !cur) return;
      if (keep) EL.docs.set(k, { c: row.circle_id, col: row.col, id: row.id, data: freeze(row.data || {}), at: row.updated_at });
      else EL.docs.delete(k);
      touch(row.col);
    }

    /* My private doc: what is about a personal book comes from (and goes to) that book's circle; everything else in it
       (the order of my books, quests, the chest, what I have seen) is the open circle's. */
    const BY_BOOK = ['place', 'marks', 'bookCard']; // {<book>: …}
    const BY_NOTE = ['stars', 'moved', 'hidden']; // {<note>: …}
    const ROUTED = new Set(['notes', ...BY_BOOK, ...BY_NOTE]);
    /* The «أطول قعدة» medals (exp-stage.js) are mine in every circle: each circle's doc keeps the ones earned while it
       was open, and I see them all, each with its first date. A new one is written in the open circle's. */
    const tiersOf = (docs) => {
      const out = {};
      for (const p of docs) for (const [n, at] of Object.entries(isObj(p && p.sitTiers) ? p.sitTiers : {})) if (at && !(out[n] <= at)) out[n] = at;
      return out;
    };
    let privMemo = { key: [], view: undefined, noteAt: new Map() };
    function privView() {
      const own = st.docs.get(privCol + '|priv');
      const raw = own && own.data;
      if (!EL.docs.size) return raw;
      homeOf('my-');
      const others = [];
      for (const c of EL.ids) {
        const d = EL.docs.get(`${c}|${privCol}|priv`);
        if (d) others.push([c, d.data]);
      }
      const key = [raw, homesVer, notesVer, ...others.map((x) => x[1])];
      if (key.length === privMemo.key.length && key.every((x, i) => x === privMemo.key[i])) return privMemo.view;
      const all = [[C, raw || {}], ...others];
      const noteAt = new Map(); // a note on a personal book -> its circle
      for (const [c, p] of all) for (const [id, n] of Object.entries(p.notes || {})) if (n && personal(n.b) && homeOf(n.b) === c) noteAt.set(id, c);
      for (const m of [st.docs, EL.docs]) for (const d of m.values()) if (d.col === MINE.notes && personal(d.data.b) && shownIn(d.c || C, d)) noteAt.set(d.id, d.c || C);
      const at = (k, id, v) => (BY_BOOK.includes(k) ? (personal(id) ? homeOf(id) : C) : k === 'notes' && v && personal(v.b) ? homeOf(v.b) : noteAt.get(id) || C);
      let view = raw;
      for (const k of ROUTED) {
        let differs = false;
        const out = {};
        for (const [c, p] of all) for (const [id, v] of Object.entries(isObj(p[k]) ? p[k] : {})) {
          const here = at(k, id, v) === c && (c === C || personal(BY_BOOK.includes(k) ? id : k === 'notes' ? v && v.b : noteAt.has(id) ? 'my-' : ''));
          if (here) out[id] = v;
          if (here !== (c === C)) differs = true;
        }
        if (!differs) continue;
        if (view === raw) view = Object.assign({}, raw);
        view[k] = out;
      }
      const own0 = (raw && raw.sitTiers) || {}, tiers = tiersOf(all.map((x) => x[1]));
      if (Object.keys(tiers).some((n) => tiers[n] !== own0[n])) view = Object.assign({}, view, { sitTiers: tiers });
      privMemo = { key, view: view === raw ? raw : freeze(view), noteAt };
      return privMemo.view;
    }
    function splitPriv(patch, drop) {
      const view = privView() || {};
      const noteAt = privMemo.noteAt;
      const at = (k, id, v) => (BY_BOOK.includes(k) ? homeOf(id) : k === 'notes' && v && v.b ? homeOf(v.b) : noteAt.get(id) || C);
      const out = new Map();
      const to = (c) => out.get(c) || out.set(c, { patch: {}, drop: [] }).get(c);
      for (const [k, v] of Object.entries(patch)) {
        if (!ROUTED.has(k) || !isObj(v)) to(C).patch[k] = v;
        else for (const [id, x] of Object.entries(v)) {
          const p = to(at(k, id, x)).patch;
          (p[k] = p[k] || {})[id] = x;
        }
      }
      for (const p of drop) {
        if (!ROUTED.has(p[0])) to(C).drop.push(p);
        else if (p.length > 1) to(at(p[0], p[1])).drop.push(p);
        else {
          for (const [id, v] of Object.entries(view[p[0]] || {})) if (at(p[0], id, v) !== C) to(at(p[0], id, v)).drop.push([p[0], id]);
          to(C).drop.push(p);
        }
      }
      return out;
    }

    /* The copy on this phone, one for all my circles: what the open one holds of it goes in too, so the next circle opened
       (offline too) shows my books at once. */
    function loadElse(c) {
      const list = Array.isArray(A.CIRCLES) && A.CIRCLES.some((x) => x.id === C) ? A.CIRCLES : null;
      if (list) for (const x of list) if ((x.settings || {}).solo === me) EL.solo.add(x.id);
      if (c && c.v === 1 && c.me === me) {
        for (const id of c.solo || []) EL.solo.add(id);
        for (const id of c.ids || []) if (id !== C && (!list || list.some((x) => x.id === id))) EL.ids.add(id);
        for (const [id, s] of c.since || []) if (EL.ids.has(id)) EL.since.set(id, s);
        for (const d of c.docs || []) if (EL.ids.has(d.c)) EL.docs.set(`${d.c}|${d.col}|${d.id}`, Object.assign(d, { data: freeze(d.data || {}) }));
      }
      if (list) for (const x of list) if (x.id !== C) EL.ids.add(x.id);
      homesStale = true;
    }
    function saveElse() {
      if (!EL.dirty || !EL.ids.size) return;
      EL.dirty = false;
      const docs = [...EL.docs.values()];
      for (const d of st.docs.values()) if ((isMine6(d.col) && personal(bookOfDoc(d.col, d.id, d.data))) || (d.col === privCol && d.id === 'priv')) docs.push(Object.assign({ c: C }, d));
      idb.put(EL_KEY, { v: 1, me, ids: [C, ...EL.ids], solo: [...EL.solo], since: [[C, [st.since, st.since]], ...EL.since], docs });
    }

    /* Read again on opening, on coming back to the app, with every catch-up, and a while after my own writes there (no live
       channel: only my own devices change these). Only my private tree, and of it only what personal books use; ink on
       circle books, the heavy part, is not asked for. Never throws; a failed one leaves the copy as it is. Someone in one
       circle asks for nothing. `light`: the circles as known (no list asked for). */
    let elRun = null, elT = 0;
    const refreshElse = (again, light) => {
      if (elRun) return again ? elRun.then(() => refreshElse(false, light)) : elRun;
      const p = readElse(light)
        .catch((e) => console.warn('my books elsewhere', e))
        .finally(() => elRun === p && (elRun = null));
      return (elRun = p);
    };
    const soonElse = () => {
      if (!elT) elT = setTimeout(() => ((elT = 0), navigator.onLine !== false && !document.hidden && refreshElse(true, true)), Math.max(5000, 45000 - (Date.now() - EL.at)));
    };
    async function readElse(light) {
      const started = Date.now();
      if (!light || !EL.fresh) {
        if (EL.fresh && !EL.ids.size) return; // one circle, as the server said when the app opened
        // auth.js asks for the list on every start: the same answer
        const ask = circlesAsk && circlesAsk.uid === me && !EL.fresh && started - circlesAsk.at < 60000 ? circlesAsk.p : P.myCircles(me);
        const list = await ask;
        if (!list.some((c) => c.id === C)) return; // out of the open circle (P.onKicked says it), or not to be trusted
        EL.ids = new Set(list.map((c) => c.id).filter((id) => id !== C));
        EL.solo = new Set(list.filter((c) => (c.settings || {}).solo === me).map((c) => c.id));
      }
      const ids = [...EL.ids];
      if (ids.length) {
        const pull = async (part, from, ink) => {
          let cursor = from, skip = 0, newest = '';
          for (let guard = 0; ; guard++) {
            if (guard > 400) throw new Error('incomplete sync');
            let q = client.from('docs').select('circle_id, col, id, data, deleted, updated_at').in('circle_id', part);
            q = ink ? q.eq('col', MINE.ink).like('id', 'my-%') : q.in('col', [privCol, ...MINE6.filter((c) => c !== MINE.ink)]).neq('id', 'pageReviews');
            const { data, error } = await q.gte('updated_at', cursor).order('updated_at', { ascending: true }).order('id', { ascending: true }).range(skip, skip + 499);
            if (error) throw error;
            for (const r of data) applyElse(r);
            const last = data.length && data[data.length - 1].updated_at;
            if (last && last > newest) newest = last;
            if (data.length < 500) return newest;
            if (last === cursor) skip += 500;
            else (cursor = last), (skip = 0);
          }
        };
        const old = ids.filter((c) => EL.since.has(c)), neu = ids.filter((c) => !EL.since.has(c));
        const got = [];
        await Promise.all([0, 1].map(async (i) => {
          if (old.length) {
            // everything since the oldest checkpoint came for all of them: they share the newest one now
            const min = old.map((c) => EL.since.get(c)[i]).sort()[0];
            const n = await pull(old, new Date(new Date(min).getTime() - 5000).toISOString(), i);
            old.forEach((c) => n > EL.since.get(c)[i] && (EL.since.get(c)[i] = n));
          }
          if (neu.length) {
            const n = (await pull(neu, EPOCH, i)) || EPOCH;
            got[i] = n;
          }
        }));
        for (const c of neu) EL.since.set(c, got.slice());
      }
      // a circle I'm out of: its books stop coming from it (after keep_reading they are in «قراءتي», just read above)
      for (const [k, d] of EL.docs) if (!EL.ids.has(d.c)) {
        EL.docs.delete(k);
        touch(d.col);
      }
      for (const [b, c] of home) if (c !== C && !EL.ids.has(c)) {
        home.delete(b);
        homesStale = homesMoved = true;
        homesVer++;
      }
      for (const c of EL.since.keys()) if (!EL.ids.has(c)) EL.since.delete(c);
      if (homesMoved) touch(MINE.books);
      EL.fresh = true;
      EL.at = started;
      EL.dirty = true;
      if (ready) saveCache();
      window.dispatchEvent(new Event('naqra:mine'));
    }

    /* ---------- cache ---------- */
    let saveT = 0;
    function saveCache() {
      if (!ready) return;
      clearTimeout(saveT);
      saveT = setTimeout(() => {
        idb.put(cacheKey, {
          v: 1, me, since: st.since, docSince: st.since, docs: [...st.docs.values()], profiles: [...st.profiles], shelves: [...st.shelves], roles: [...st.roles], joined: [...st.joined], circle: st.circle,
          books: [...st.books].map(([u, m]) => [u, [...m]]), bookSince: st.bookSince, bookUsers: [...st.bookUsers],
        });
        saveElse();
      }, 1500);
    }
    const tIdb = performance.now();
    const [cached, elCached] = await Promise.all([idb.get(cacheKey), idb.get(EL_KEY)]);
    // how big the circle's cache is and how long reading it took (errlog.js sends it once a day, with the switch on)
    P.boot = { cache: !!(cached && cached.v === 1 && cached.me === me), docs: ((cached && cached.docs) || []).length, idb: Math.round(performance.now() - tIdb) };
    if (cached && cached.v === 1 && cached.me === me) {
      for (const d of cached.docs || []) st.docs.set(d.col + '|' + d.id, Object.assign(d, { data: freeze(d.data || {}) }));
      st.profiles = new Map(cached.profiles || []);
      st.shelves = new Map(cached.shelves || []);
      if (Array.isArray(cached.books)) {
        for (const [u, list] of cached.books) st.books.set(u, new Map(list.map(([id, b]) => [id, Object.assign(b, { data: b.data ? freeze(b.data) : null })])));
        st.bookSince = cached.bookSince || st.bookSince;
        st.bookUsers = new Set(cached.bookUsers || []);
      }
      st.roles = new Map(cached.roles || []);
      st.joined = new Map(cached.joined || []);
      // Older caches advanced since on individual writes and live rows. Keep their docs, catch up once from the start.
      st.since = cached.docSince || st.since;
      if (cached.circle) st.circle = Object.assign({}, cached.circle, circle);
    }
    loadElse(elCached);

    /* ---------- fetching ---------- */
    async function fetchPeople() {
      const { data: mem, error } = await client.from('circle_members').select('user_id, role, joined_at').eq('circle_id', C);
      if (error) throw error;
      st.roles = new Map(mem.map((m) => [m.user_id, m.role]));
      st.joined = new Map(mem.filter((m) => m.joined_at).map((m) => [m.user_id, m.joined_at]));
      // my role as the server has it now (made «مشرف» while the app was closed: the cached one is old)
      const mine = st.roles.get(me);
      if (mine && mine !== st.roleSent && P.onRoleChange) {
        st.roleSent = mine;
        P.onRoleChange(mine);
      }
      const ids = [...st.roles.keys()];
      if (ids.length) {
        const [p, s] = await Promise.all([client.from('profiles').select('user_id, data, updated_at').in('user_id', ids), client.from('shelves').select('user_id, data, updated_at').in('user_id', ids)]);
        if (p.error) throw p.error;
        if (s.error) throw s.error;
        for (const r of p.data) applyProfile(r, st.profiles, 'members');
        for (const r of s.data) applyShelf(r);
      }
      touch('members');
      touch('shelf');
    }
    /* Shelf rows of every current member: only what changed since the last fetch for members we already
       have, everything for members new to this device; pages of 1000 by (updated_at, user_id, id). */
    let bookSync = null, bookAgain = false;
    function fetchBooks() {
      if (bookSync) {
        bookAgain = true; // e.g. someone joined while a fetch runs: fetch again after it
        return bookSync;
      }
      bookSync = (async () => {
        for (const u of [...st.books.keys()]) if (!st.roles.has(u)) {
          st.books.delete(u);
          views.delete(u);
        }
        for (const u of [...st.bookUsers]) if (!st.roles.has(u)) st.bookUsers.delete(u);
        const ids = [...st.roles.keys()];
        const known = ids.filter((u) => st.bookUsers.has(u));
        const fresh = ids.filter((u) => !st.bookUsers.has(u));
        let newest = st.bookSince;
        const pull = async (uids, from) => {
          for (let k = 0; k < uids.length; k += 100) {
            const part = uids.slice(k, k + 100);
            let cursor = from, skip = 0;
            for (let guard = 0; guard < 5000; guard++) {
              const { data, error } = await client
                .from('shelf_books')
                .select('user_id, id, data, deleted, updated_at')
                .in('user_id', part)
                .gte('updated_at', cursor)
                .order('updated_at', { ascending: true })
                .order('user_id', { ascending: true })
                .order('id', { ascending: true })
                .range(skip, skip + BOOK_PAGE - 1);
              if (error) throw error;
              let changed = false;
              for (const r of data) {
                changed = putBook(r) || changed;
                if (r.updated_at > newest) newest = r.updated_at;
              }
              if (changed) touch('shelf');
              if (data.length < BOOK_PAGE) break;
              const last = data[data.length - 1].updated_at;
              // A full page on one timestamp: step through it by offset (keyset alone would not move).
              if (last === cursor) skip += BOOK_PAGE;
              else {
                cursor = last;
                skip = 0;
              }
            }
          }
        };
        try {
          // Re-read a small window before the newest row we have, to tolerate clock skew and slow commits.
          if (known.length) await pull(known, new Date(new Date(st.bookSince).getTime() - 5000).toISOString());
          if (fresh.length) await pull(fresh, '1970-01-01T00:00:00Z');
          booksMissing = false;
        } catch (e) {
          if (!noTable(e)) throw e;
          booksMissing = true; // the migration is not applied yet: shelves stay one row each, as before
          return;
        }
        for (const u of fresh) st.bookUsers.add(u);
        if (newest > st.bookSince) st.bookSince = newest;
        if (st.roles.has(me)) booksReady = true;
        touch('shelf');
        maybeMigrate();
      })().finally(() => {
        bookSync = null;
        if (bookAgain) {
          bookAgain = false;
          fetchBooks().catch(() => {});
        }
      });
      return bookSync;
    }
    const fetchPeopleAndBooks = () => fetchPeople().then(fetchBooks);
    async function fetchCircle() {
      const { data, error } = await client.from('circles').select('id, name, settings, invite_code, created_at').eq('id', C).maybeSingle();
      if (error) throw error;
      if (!data) throw err('revoked', 'not a member');
      st.circle = Object.assign({}, st.circle, data);
      touch('meta');
    }
    let syncing = null;
    /* P.syncedAt: when the last catch-up that finished had started (quests.js waits for one that started after the
       app came back to the screen or the day changed); 'naqra:synced' when one finishes. */
    P.syncedAt = 0;
    // again: a catch-up that starts after the one running now (P.resync: a newer one is wanted, not the old one)
    async function deltaSync(again) {
      if (syncing) return again ? syncing.catch(() => {}).then(() => deltaSync()) : syncing;
      const started = Date.now();
      syncing = (async () => {
        // Only a complete fetch advances the checkpoint. Live rows and write replies can arrive across a gap.
        // Keyset paging by updated_at (offset paging can skip a row that changes between pages).
        let cursor = new Date(new Date(st.since).getTime() - 5000).toISOString();
        let skip = 0, newest = st.since;
        for (let guard = 0; guard < 400; guard++) {
          const { data, error } = await client.from('docs').select('circle_id, col, id, data, deleted, updated_at').eq('circle_id', C).gte('updated_at', cursor).order('updated_at', { ascending: true }).range(skip, skip + 499);
          if (error) throw error;
          for (const r of data) applyDoc(r);
          const last = data.length && data[data.length - 1].updated_at;
          if (last && last > newest) newest = last;
          if (data.length < 500) {
            st.since = newest;
            break;
          }
          if (guard === 399) throw new Error('incomplete docs sync');
          // Rows sharing one timestamp across a full page: step through them by offset.
          if (last === cursor) skip += 500;
          else {
            cursor = last;
            skip = 0;
          }
        }
        P.syncedAt = Math.max(P.syncedAt, started);
        if (freshMiss) markFresh();
        window.dispatchEvent(new Event('naqra:synced'));
      })().finally(() => (syncing = null));
      return syncing;
    }
    // a row read from the server by hand lands as a synced one does (the plan's «رجّعها» after a lost answer)
    P.landDoc = (row) => applyDoc(row);
    P.resync = () => {
      const el = refreshElse(true);
      return Promise.all([fetchCircle(), fetchPeopleAndBooks(), deltaSync(true)]).then(() => el).then(markFresh, (e) => console.warn('resync', e));
    };

    /* ---------- realtime ---------- */
    let kicked = false;
    const rt = client
      .channel('db-' + C)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs', filter: `circle_id=eq.${C}` }, (p) => p.new && applyDoc(p.new))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'circle_members', filter: `circle_id=eq.${C}` }, (p) => {
        if (p.new && p.new.circle_id && p.new.circle_id !== C) return;
        if (p.eventType === 'DELETE') {
          if (p.old && p.old.circle_id && p.old.circle_id !== C) return;
          const uid = p.old && p.old.user_id;
          if (uid === me && !kicked) {
            kicked = true;
            P.onKicked && P.onKicked();
            return;
          }
          if (uid) st.roles.delete(uid);
          touch('members');
          touch('shelf');
        } else if (p.new) {
          const isNew = !st.roles.has(p.new.user_id);
          const changedMine = p.new.user_id === me && st.roles.get(me) !== p.new.role;
          st.roles.set(p.new.user_id, p.new.role);
          if (p.new.joined_at) st.joined.set(p.new.user_id, p.new.joined_at);
          if (changedMine && P.onRoleChange) P.onRoleChange((st.roleSent = p.new.role));
          if (isNew) fetchPeopleAndBooks().catch(() => {});
          touch('members');
        }
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, (p) => p.new && applyProfile(p.new, st.profiles, 'members'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shelves' }, (p) => p.new && applyShelf(p.new))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'shelf_books' }, (p) => p.new && p.new.user_id && queueBook(p.new))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'circles', filter: `id=eq.${C}` }, (p) => {
        if (p.new) {
          st.circle = Object.assign({}, st.circle, p.new);
          touch('meta');
        }
      });
    let rtFirst = true;
    rt.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        if (!rtFirst) P.resync();
        rtFirst = false;
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && ready) {
        deltaSync().catch(() => {});
        fetchBooks().catch(() => {});
        refreshElse(true);
      }
    });
    window.addEventListener('online', () => ready && P.resync());
    // no live channel for my books in other circles: my other phone may be reading one (asks nothing in one circle)
    setInterval(() => ready && !document.hidden && navigator.onLine !== false && EL.ids.size && Date.now() - EL.at > 170000 && refreshElse(false, true), 60000);

    // First load: with a cache we show it at once and refresh in the background; without one we wait.
    const first = Promise.all([fetchCircle(), fetchPeopleAndBooks(), deltaSync()]);
    const hasCache = !!(cached && cached.v === 1 && cached.me === me);
    // with nothing to show yet, the circle's own data comes first: my books elsewhere never hold up its first screen
    const firstElse = hasCache ? refreshElse() : first.then(() => refreshElse(), () => {});
    if (hasCache) {
      first
        .then(() => firstElse)
        .then(() => {
          markFresh();
          touch('*');
        })
        .catch((e) => {
          if (e && e.code === 'revoked' && P.onKicked) P.onKicked();
          else {
            freshMiss = true;
            console.warn('background refresh', e);
          }
        });
    } else {
      try {
        await first;
      } catch (e) {
        if (e && e.code === 'revoked') throw e;
        throw mapErr(e);
      }
    }
    ready = true;
    // the screen never waits for my books in other circles; the steps that wait for «fresh» do
    if (!hasCache) firstElse.then(markFresh);
    touch('*');
    maybeMigrate();

    /* ---------- writes (optimistic, one at a time per document) ---------- */
    const role = () => st.roles.get(me);

    /* ---------- my shelf: one row per book ---------- */

    /* Optimistic: rows show at once; sent in batches; a failed batch and the ones after it are put back
       (earlier batches are saved). ups = [{id, data (frozen) | null, deleted}] */
    async function pushRows(ups) {
      if (!ups.length) return;
      let m = st.books.get(me);
      if (!m) st.books.set(me, (m = new Map()));
      const prev = new Map(ups.map((u) => [u.id, m.get(u.id)]));
      for (const u of ups) {
        const p = prev.get(u.id);
        m.set(u.id, { data: u.deleted ? null : u.data, at: p ? p.at : null, deleted: u.deleted });
      }
      views.delete(me);
      touch('shelf');
      const batches = [];
      let cur = [], chars = 0;
      for (const u of ups) {
        const row = { user_id: me, id: u.id, data: u.deleted ? {} : u.data, deleted: u.deleted };
        const n = u.deleted ? 80 : JSON.stringify(row).length;
        if (cur.length && (cur.length >= BOOK_BATCH || chars + n > BOOK_BATCH_CHARS)) {
          batches.push(cur);
          cur = [];
          chars = 0;
        }
        cur.push(row);
        chars += n;
      }
      if (cur.length) batches.push(cur);
      for (let i = 0; i < batches.length; i++) {
        const { data: back, error } = await client.from('shelf_books').upsert(batches[i], { onConflict: 'user_id,id' }).select('id, updated_at');
        if (error) {
          for (const b of batches.slice(i)) for (const r of b) {
            const p = prev.get(r.id);
            if (p) m.set(r.id, p);
            else m.delete(r.id);
          }
          views.delete(me);
          touch('shelf');
          throw mapErr(error);
        }
        for (const r of back || []) {
          const e = m.get(r.id);
          if (e && (!e.at || e.at < r.updated_at)) e.at = r.updated_at;
        }
      }
    }
    /* The shelves row (everything but the books). With `ifAt`, only if nobody wrote it since we read it
       (an older app version may have just written items there): then it is left alone and read again. */
    async function saveShelfRow(data, ifAt) {
      const prev = st.shelves.get(me);
      views.delete(me);
      st.shelves.set(me, { data: freeze(data), at: prev && prev.at });
      touch('shelf');
      const q = ifAt
        ? client.from('shelves').update({ data }).eq('user_id', me).eq('updated_at', ifAt).select('user_id, data, updated_at')
        : client.from('shelves').upsert({ user_id: me, data }).select('user_id, data, updated_at');
      const { data: rows, error } = await q;
      if (error || !rows || !rows.length) {
        views.delete(me);
        if (prev) st.shelves.set(me, prev);
        else st.shelves.delete(me);
        touch('shelf');
        if (error) throw mapErr(error);
        fetchPeople().catch(() => {});
        return;
      }
      applyShelf(rows[0]);
    }

    async function writeShelf(body) {
      if (booksMissing) {
        // Not migrated yet: the whole shelf is one row, as before.
        const data = freeze(clone(body));
        const prev = st.shelves.get(me);
        views.delete(me);
        st.shelves.set(me, { data, at: prev && prev.at });
        touch('shelf');
        const { data: row, error } = await client.from('shelves').upsert({ user_id: me, data }).select('user_id, data, updated_at').single();
        if (error) {
          views.delete(me);
          if (prev) st.shelves.set(me, prev);
          else st.shelves.delete(me);
          touch('shelf');
          throw mapErr(error);
        }
        applyShelf(row);
        return;
      }
      const leg = st.shelves.get(me);
      const L0 = legacyOf(leg);
      const hasItems = Object.prototype.hasOwnProperty.call(body, 'items');
      // Keys other than items are merged into what is there (a write about books never drops e.g. the
      // Goodreads link); a key set to null is removed.
      const { items: nextItems, ...given } = body;
      const other = Object.assign({}, L0.other, given);
      for (const k of Object.keys(other)) if (other[k] === null) delete other[k];
      if (hasItems && !isObj(nextItems)) throw err('invalid_argument', 'items must be an object');
      const view = shelfView(me);
      const cur = (view && view.items) || {};
      const rows = st.books.get(me) || new Map();
      // Once my rows are known, legacy items are moved into rows by this write (never before: a stale
      // legacy copy must not overwrite a newer row).
      const migrate = booksReady;
      const ups = [];
      // The old one-row copy stays as it is for a while (KEEP_LEGACY): app versions from before rows read
      // only that, and should see a shelf, not an empty one. Rows win over it; a deleted row hides it.
      const keepLegacy = {}; // items that cannot be rows (odd ids) stay in shelves.data.items
      if (!migrate || KEEP_LEGACY) for (const id of Object.keys(L0.items)) if (rowable(id, L0.items[id])) keepLegacy[id] = L0.items[id];
      if (hasItems) {
        for (const id of Object.keys(nextItems)) {
          const v = nextItems[id];
          if (!rowable(id, v)) {
            keepLegacy[id] = v;
            continue;
          }
          const c = cur[id];
          const live = rows.get(id);
          const legacyOnly = !(live && !live.deleted) && Object.prototype.hasOwnProperty.call(L0.items, id);
          const same = c !== undefined && (v === c || JSON.stringify(v) === JSON.stringify(c));
          if (same && !(migrate && legacyOnly)) continue;
          const data = same ? c : freeze(clone(v));
          if (utf8Len(JSON.stringify(data)) > BOOK_MAX_BYTES) {
            if (!same) throw err('too_large', 'a shelf item is too large');
            keepLegacy[id] = v; // an old oversized item: it stays where it is
            continue;
          }
          ups.push({ id, data, deleted: false });
        }
        for (const id of Object.keys(cur)) if (!Object.prototype.hasOwnProperty.call(nextItems, id) && BOOK_ID.test(id)) ups.push({ id, data: null, deleted: true });
      } else for (const id of Object.keys(L0.items)) if (!rowable(id, L0.items[id])) keepLegacy[id] = L0.items[id];
      await pushRows(ups);
      const data = Object.assign({}, other, Object.keys(keepLegacy).length ? { items: keepLegacy } : {});
      const otherChanged = JSON.stringify(other) !== JSON.stringify(L0.other);
      const legacyChanged = JSON.stringify(keepLegacy) !== JSON.stringify(L0.items);
      if (!otherChanged && !legacyChanged) return;
      if (!leg && !Object.keys(data).length) return;
      await saveShelfRow(data, !otherChanged && leg && leg.at ? leg.at : null);
    }

    /* Move my legacy shelves.data.items into rows. Repeatable: an older app version on another phone may
       write items there again; the newer copy of a book wins (by its updatedAt / at), a book deleted after
       that copy was made stays deleted. Then items are cleared from the row, unless it changed meanwhile. */
    /* Until every phone has an app that reads rows, the old one-row shelf is kept next to them (read-only for
       this app, except when an older app writes it). Set to false later to let the move clear it. */
    const KEEP_LEGACY = true;
    function maybeMigrate() {
      if (!ready || !booksReady || booksMissing || migrating) return;
      const L0 = legacyOf(st.shelves.get(me));
      if (!Object.keys(L0.items).some((id) => rowable(id, L0.items[id]))) return;
      migrating = true;
      serial('shelf/' + me, migrateLegacy)
        .catch((e) => console.warn('shelf move', e))
        .finally(() => (migrating = false));
    }
    async function migrateLegacy() {
      const leg = st.shelves.get(me);
      if (!leg || !leg.at || booksMissing) return;
      const L0 = legacyOf(leg);
      const rows = st.books.get(me) || new Map();
      const ups = [];
      const keep = {};
      for (const id of Object.keys(L0.items)) {
        const v = L0.items[id];
        if (!rowable(id, v) || KEEP_LEGACY) keep[id] = v;
        if (!rowable(id, v)) continue;
        const row = rows.get(id);
        const take = !row ? true : row.deleted ? itemTime(v) > (Date.parse(row.at) || 0) : itemTime(v) > itemTime(row.data) && JSON.stringify(v) !== JSON.stringify(row.data);
        if (!take) continue;
        const data = freeze(clone(v));
        if (utf8Len(JSON.stringify(data)) > BOOK_MAX_BYTES) {
          keep[id] = v; // too big for a row: leave it where it is
          continue;
        }
        ups.push({ id, data, deleted: false });
      }
      if (!ups.length && JSON.stringify(keep) === JSON.stringify(L0.items)) return;
      await pushRows(ups);
      if (JSON.stringify(keep) === JSON.stringify(L0.items)) return; // the old copy stays (KEEP_LEGACY)
      await saveShelfRow(Object.assign({}, L0.other, Object.keys(keep).length ? { items: keep } : {}), leg.at);
    }

    async function writeSet(path, body, into, options) {
      if (!isObj(body)) throw err('invalid_argument', 'body must be an object');
      const r = route(path);
      if (r.kind === 'shelf') {
        if (r.uid !== me) throw err('invalid_argument', 'not yours');
        return writeShelf(body);
      }
      const data = freeze(clone(body));
      if (r.kind === 'circle') {
        if (!['owner', 'admin'].includes(role())) throw err('invalid_argument', 'only owners and admins');
        const { name, ...settings } = clone(data);
        const prev = Object.assign({}, st.circle);
        st.circle = Object.assign({}, st.circle, { name: name || st.circle.name, settings });
        touch('meta');
        const { data: upd, error: e0 } = await client.from('circles').update({ name: name || prev.name, settings }).eq('id', C).select('id');
        const error = e0 || (!upd || !upd.length ? { code: '42501', message: 'not allowed' } : null);
        if (error) {
          st.circle = prev;
          touch('meta');
          throw mapErr(error);
        }
        return;
      }
      if (r.kind === 'profile' || r.kind === 'shelf') {
        if (r.uid !== me) throw err('invalid_argument', 'not yours');
        const map = r.kind === 'profile' ? st.profiles : st.shelves;
        const col = r.kind === 'profile' ? 'members' : 'shelf';
        const prev = map.get(me);
        map.set(me, { data, at: prev && prev.at });
        touch(col);
        const { data: row, error } = await client.from(r.kind === 'profile' ? 'profiles' : 'shelves').upsert({ user_id: me, data }).select('user_id, data, updated_at').single();
        if (error) {
          if (prev) map.set(me, prev);
          else map.delete(me);
          touch(col);
          throw mapErr(error);
        }
        applyProfile(row, map, col);
        return;
      }
      return setDoc(slotOf(r, body, into), data, r.col === 'notes' && options?.createOnly);
    }
    async function setDoc(sl, data, createOnly) {
      const prev = sl.get();
      sl.put({ data, at: prev && prev.at });
      const fields = 'circle_id, col, id, data, deleted, updated_at';
      const item = { circle_id: sl.c, col: sl.col, id: sl.id, data, deleted: false };
      // A retried creation must never replace replies or edits made after a lost acknowledgement.
      const request = client.from('docs').upsert(item, { ignoreDuplicates: !!createOnly }).select(fields);
      let { data: row, error } = await (createOnly ? request : request.single());
      if (createOnly && !error) {
        row = row?.[0];
        if (!row) ({ data: row, error } = await client.from('docs').select(fields)
          .eq('circle_id', sl.c).eq('col', sl.col).eq('id', sl.id).single());
      }
      if (error) {
        sl.put(prev);
        throw mapErr(error);
      }
      applyDoc(row);
    }
    async function writeUpdate(path, patch) {
      if (!isObj(patch)) throw err('invalid_argument', 'patch must be an object');
      const r = route(path);
      const cur = readDoc(path);
      if (cur === undefined) throw err('invalid_argument', 'document does not exist');
      if (r.kind !== 'doc') return writeSet(path, deepMerge(cur, patch));
      if (r.col === privCol && r.id === 'priv') return writeMyDoc(path, patch, [], null);
      const sl = slotOf(r);
      const prev = sl.get();
      if (!prev) throw err('invalid_argument', 'document does not exist');
      sl.put({ data: freeze(deepMerge(prev.data, patch)), at: prev.at });
      const { data: row, error } = await client.rpc('doc_merge', { p_circle: sl.c, p_col: r.col, p_id: r.id, p_patch: patch });
      if (error) {
        sl.put(prev);
        throw mapErr(error);
      }
      applyDoc(Array.isArray(row) ? row[0] : row);
    }
    /* members/<me> and meta/circle: only what this phone changed goes out (patch / drop / add, as in patchWith) and
       the server merges it into the row as it is now (RPCs profile_merge, circle_settings_merge), so a phone that has
       not caught up never erases what another device or admin wrote. Without the RPCs (the migration not applied
       yet) the whole row is written, as before. */
    let noMergeRpc = false;
    const rpcMissing = (e) => !!e && (e.code === 'PGRST202' || e.code === '42883');
    async function writeMerge(path, patch, drop, add) {
      if (!isObj(patch) || (drop && !Array.isArray(drop)) || (add && !isObj(add))) throw err('invalid_argument', 'bad merge');
      drop = (drop || []).filter((p) => Array.isArray(p) && p.length && p.every((k) => typeof k === 'string'));
      add = add || {};
      const r = route(path);
      if (r.kind === 'circle') {
        if (!['owner', 'admin'].includes(role())) throw err('invalid_argument', 'only owners and admins');
        const { name, ...sp } = clone(patch);
        const sdrop = drop.filter((p) => p[0] !== 'name');
        const prev = st.circle;
        const settings = patchWith(prev.settings, sp, sdrop);
        if (noMergeRpc) return writeSet(path, Object.assign({}, settings, { name: name || prev.name }));
        st.circle = Object.assign({}, prev, { name: name || prev.name, settings });
        touch('meta');
        const { data: row, error } = await client.rpc('circle_settings_merge', { p_circle: C, p_patch: sp, p_drop: sdrop, p_name: typeof name === 'string' ? name : null });
        if (error) {
          st.circle = prev;
          touch('meta');
          if (rpcMissing(error)) {
            noMergeRpc = true;
            return writeSet(path, Object.assign({}, settings, { name: name || prev.name }));
          }
          throw mapErr(error);
        }
        const got = Array.isArray(row) ? row[0] : row;
        if (got) st.circle = Object.assign({}, st.circle, got);
        touch('meta');
        return;
      }
      if (r.kind !== 'profile' || r.uid !== me) throw err('invalid_argument', 'only my profile or the circle');
      const prev = st.profiles.get(me);
      const data = freeze(patchWith(prev && prev.data, clone(patch), drop, add));
      if (noMergeRpc) return writeSet(path, data);
      st.profiles.set(me, { data, at: prev && prev.at });
      touch('members');
      const { data: row, error } = await client.rpc('profile_merge', { p_patch: patch, p_drop: drop, p_add: add });
      if (error) {
        if (prev) st.profiles.set(me, prev);
        else st.profiles.delete(me);
        touch('members');
        if (rpcMissing(error)) {
          noMergeRpc = true;
          return writeSet(path, data);
        }
        throw mapErr(error);
      }
      applyProfile(Array.isArray(row) ? row[0] : row, st.profiles, 'members');
    }
    /* My reading progress (prog/<book>~<me>, a private book's data/users/<me>/my/prog/<book>) is merged on the server
       too (RPC prog_merge): patch / drop as above, page ranges as {seen: {add, del}, doneP: {…}} added to and taken
       from the server's ranges, init = the whole doc when there is none yet. Without the RPC the whole doc is written,
       as before. */
    let noProgRpc = false;
    const isProgCol = (col) => col === 'prog' || col === `data/users/${me}/my/prog`;
    const rangesWith = (have, rg) => {
      let out = A.U.rangesAdd(Array.isArray(have) ? have : [], []).concat((rg && rg.add) || []);
      out = A.U.rangesAdd(out, []);
      for (const r of (rg && rg.del) || []) out = A.U.rangesRemove(out, r[0], r[1]);
      return out;
    };
    async function writeProg(path, patch, drop, ranges, init, into, reading) {
      if (!isObj(patch) || (drop && !Array.isArray(drop)) || (ranges && !isObj(ranges)) || (init && !isObj(init))) throw err('invalid_argument', 'bad merge');
      const r = route(path);
      if (r.kind !== 'doc' || !isProgCol(r.col)) throw err('invalid_argument', 'only reading progress');
      drop = (drop || []).filter((p) => Array.isArray(p) && p.length && p.every((k) => typeof k === 'string'));
      ranges = ranges || {};
      if (r.col === MINE.prog && !into) await takeOffOthers(r.id, patch, drop, ranges);
      const sl = slotOf(r, null, into);
      const prev = sl.get();
      let data;
      if (prev) {
        data = patchWith(prev.data, clone(patch), drop);
        for (const [key, rg] of Object.entries(ranges)) if (isObj(rg)) data[key] = rangesWith(data[key], rg);
      } else data = clone(init || patch);
      data = freeze(data);
      if (noProgRpc && !reading) return setDoc(sl, data);
      sl.put({ data, at: prev && prev.at });
      const args = { p_circle: sl.c, p_col: r.col, p_id: r.id, p_patch: patch, p_drop: drop, p_ranges: ranges, p_init: init || null };
      let { data: row, error } = await client.rpc('prog_merge', reading ? { ...args, p_reading: reading.payload } : args);
      // An older server can still merge progress. Only retry a missing overload, never an ambiguous network failure.
      if (reading && error?.code === 'PGRST202' && reading.pinLegacy()) {
        reading = undefined;
        ({ data: row, error } = await client.rpc('prog_merge', args));
      }
      if (error) {
        sl.put(prev);
        // 42883 can also mean a dependency failed inside the atomic RPC. Never replace the doc in that case.
        if (!reading && rpcMissing(error)) {
          noProgRpc = true;
          return setDoc(sl, data);
        }
        throw mapErr(error);
      }
      applyDoc(Array.isArray(row) ? row[0] : row);
    }
    // pages and marks I take off a book kept in two circles go off its other copy as well (progView joins the two)
    async function takeOffOthers(id, patch, drop, ranges) {
      for (const d of others(id)) {
        const off = {};
        for (const [k, rg] of Object.entries(ranges)) if (isObj(rg) && (rg.del || []).length && Array.isArray(d.data[k])) off[k] = { add: [], del: rg.del };
        const gone = drop.filter((p) => (p[0] === 'finished' || MARKS.includes(p[0]) || rangeKey(p[0])) && p.reduce((o, k) => (isObj(o) ? o[k] : undefined), d.data) !== undefined);
        if ('finished' in patch && !patch.finished && d.data.finished) gone.push(['finished']);
        if (gone.length || Object.keys(off).length) await writeProg(`${MINE.prog}/${id}`, {}, gone, off, d.data, d.c || C);
      }
    }
    /* My private documents (data/users/<me>/priv: private notes, bookmarks, «وقفت هنا», the day's quests, …) are merged
       on the server too (RPC my_doc_merge): patch / drop as above, init = the whole doc the phone built, written when
       there is none yet. So a phone that has not caught up never erases what another device of mine wrote. Without the
       RPC (the migration not applied yet) the whole doc is written, as before. */
    let noMyRpc = false;
    const isMyCol = (col) => col === `data/users/${me}` || String(col).startsWith(`data/users/${me}/`);
    async function writeMyDoc(path, patch, drop, init) {
      if (!isObj(patch) || (drop && !Array.isArray(drop)) || (init && !isObj(init))) throw err('invalid_argument', 'bad merge');
      const r = route(path);
      if (r.kind !== 'doc' || !isMyCol(r.col)) throw err('invalid_argument', 'only my own private documents');
      drop = (drop || []).filter((p) => Array.isArray(p) && p.length && p.every((k) => typeof k === 'string'));
      if (r.col === privCol && r.id === 'priv' && EL.docs.size) {
        // each part goes to the circle its book lives in; one that has no such doc yet gets only that part
        for (const [c, x] of splitPriv(patch, drop)) await mergeMy(slotAt(c, r.col, r.id), x.patch, x.drop, null);
        return;
      }
      return mergeMy(slotOf(r, init || patch), patch, drop, init);
    }
    async function mergeMy(sl, patch, drop, init) {
      const prev = sl.get();
      if (!init && !prev) init = patchWith({}, clone(patch), drop);
      const data = freeze(prev ? patchWith(prev.data, clone(patch), drop) : clone(init || patch));
      if (noMyRpc) return setDoc(sl, data);
      sl.put({ data, at: prev && prev.at });
      const pending = sl.get();
      const args = { p_circle: sl.c, p_col: sl.col, p_id: sl.id, p_patch: patch, p_drop: drop, p_init: init || (prev && data) || null };
      let { data: row, error } = await client.rpc('my_doc_merge', args);
      // Retry the exact assignment once inside the same document queue. Never
      // replay a mutator, a counter, another circle's patch or a database rejection.
      const same = () => pending && sl.get() === pending && P.fresh === isFresh && !window.__qsSigningOut;
      if (error && sl.col === privCol && sl.id === 'priv' && same() && navigator.onLine !== false &&
          (!error.code || error.code === 'unavailable') && !error.pg && /fetch|network|load failed/i.test(error.message)) {
        await new Promise(resolve => setTimeout(resolve, 550));
        if (same() && navigator.onLine !== false) ({ data: row, error } = await client.rpc('my_doc_merge', args));
      }
      if (error) {
        if (sl.get() === pending) sl.put(prev);
        if (rpcMissing(error)) {
          noMyRpc = true;
          return setDoc(sl, data);
        }
        throw mapErr(error);
      }
      applyDoc(Array.isArray(row) ? row[0] : row);
    }
    async function writeDelete(path, at, into) {
      const r = route(path);
      if (r.kind !== 'doc') throw err('invalid_argument', 'cannot delete this document');
      const sl = slotOf(r, null, into);
      const prev = sl.get();
      sl.put(null);
      const { data: row, error } = await client.from('docs').upsert({ circle_id: sl.c, col: r.col, id: r.id, data: at ? { at } : {}, deleted: true }).select('circle_id, col, id, data, deleted, updated_at').single();
      if (error) {
        if (prev) sl.put(prev);
        throw mapErr(error);
      }
      applyDoc(row);
    }
    /* Many plain documents at once (an import): they show at once and go out in batches (up to 200 rows or
       ~1.5 MB each); a failed batch and the ones after it are taken back, earlier batches stay saved. */
    async function writeMany(entries, onProg) {
      const rows = [];
      for (const [path, body] of entries) {
        checkPath(path, true);
        if (!isObj(body)) throw err('invalid_argument', 'body must be an object');
        const r = route(path);
        if (r.kind !== 'doc') throw err('invalid_argument', 'only documents');
        rows.push({ sl: slotOf(r, body), col: r.col, id: r.id, data: freeze(clone(body)) });
      }
      if (!rows.length) return;
      const prev = new Map(rows.map((x) => [x, x.sl.get()]));
      for (const x of rows) x.sl.put({ data: x.data, at: prev.get(x) ? prev.get(x).at : null });
      const batches = [];
      let cur = [], chars = 0;
      for (const x of rows) {
        const n = JSON.stringify(x.data).length + 120;
        if (cur.length && (cur.length >= 200 || chars + n > 1500000)) {
          batches.push(cur);
          cur = [];
          chars = 0;
        }
        cur.push(x);
        chars += n;
      }
      if (cur.length) batches.push(cur);
      let done = 0;
      for (let i = 0; i < batches.length; i++) {
        const { data: back, error } = await client
          .from('docs')
          .upsert(batches[i].map((x) => ({ circle_id: x.sl.c, col: x.col, id: x.id, data: x.data, deleted: false })))
          .select('circle_id, col, id, data, deleted, updated_at');
        if (error) {
          for (const b of batches.slice(i)) for (const x of b) x.sl.put(prev.get(x));
          throw mapErr(error);
        }
        for (const row of back || []) applyDoc(row);
        done += batches[i].length;
        if (onProg) onProg(done / rows.length);
      }
    }

    function docRef(path, into) {
      checkPath(path, true);
      return {
        id: path.split('/').pop(),
        path,
        get: async () => docSnap(path, readDoc(path)),
        set: (body, options) => serial(path, () => writeSet(path, body, into, options)),
        update: (patch) => serial(path, () => writeUpdate(path, patch)),
        merge:
          route(path).kind === 'profile' || route(path).kind === 'circle'
            ? (patch, drop, add) => serial(path, () => writeMerge(path, patch, drop, add))
            : route(path).kind === 'doc' && isMyCol(route(path).col) && !isProgCol(route(path).col)
              ? (patch, drop, add, init) => serial(path, () => writeMyDoc(path, patch, drop, init))
              : undefined,
        mergeProg: route(path).kind === 'doc' && isProgCol(route(path).col) ? (patch, drop, ranges, init, reading) => serial(path, () => writeProg(path, patch, drop, ranges, init, into, reading)) : undefined,
        delete: (at) => serial(path, () => writeDelete(path, at, into)),
        onSnapshot(next) {
          const l = { kind: 'doc', path, col: route(path).kind === 'circle' ? 'meta' : route(path).kind === 'doc' ? route(path).col : route(path).kind === 'profile' ? 'members' : 'shelf', cb: next, last: undefined };
          listeners.add(l);
          queueMicrotask(() => listeners.has(l) && deliver(l));
          return () => listeners.delete(l);
        },
        collection: (sub) => colRef(path + '/' + sub),
      };
    }
    function query(col, q) {
      const self = {
        where: (f, op, v) => query(col, Object.assign({}, q, { where: q.where.concat([[f, op, v]]) })),
        orderBy: (f, dir = 'asc') => query(col, Object.assign({}, q, { order: [f, dir] })),
        limit: (n) => query(col, Object.assign({}, q, { limit: n })),
        get: async () => {
          let out;
          const l = { kind: 'col', col, q, cb: (s) => (out = s) };
          deliver(l);
          return out;
        },
        onSnapshot(next) {
          const l = { kind: 'col', col, q, cb: next, last: undefined };
          listeners.add(l);
          queueMicrotask(() => listeners.has(l) && deliver(l));
          return () => listeners.delete(l);
        },
      };
      return self;
    }
    function colRef(col) {
      checkPath(col, false);
      return Object.assign(query(col, { where: [], order: null, limit: 0 }), {
        path: col,
        doc: (id) => docRef(col + '/' + (id || A.U.rid(20))),
        add: async (body) => {
          const ref = docRef(col + '/' + A.U.rid(20));
          await ref.set(body);
          return ref;
        },
      });
    }
    const db = Object.freeze({ doc: docRef, collection: colRef, setMany: (entries, onProg) => writeMany(entries, onProg) });

    /* ---------- people ---------- */
    const color = (uid) => A.U.SPINES[A.U.hash(uid || '') % A.U.SPINES.length][0];
    const nameOf = (uid) => {
      const p = st.profiles.get(uid);
      return (p && p.data && p.data.nick) || '';
    };
    const sess = await P.session();
    const email = sess && sess.user ? sess.user.email : null;
    const user = Object.freeze({
      isOwner: async () => role() === 'owner',
      canEdit: async () => ['owner', 'admin'].includes(role()),
      can: async (name) => (name === 'data.write' || name === 'assets.write' ? st.roles.has(me) : name === 'people.add' ? true : false),
      id: async () => me,
      me: async () => ({ id: me, name: nameOf(me), avatarUrl: '', color: color(me), email, isOwner: role() === 'owner', canEdit: ['owner', 'admin'].includes(role()) }),
      name: async () => nameOf(me),
      avatarUrl: async () => null,
      email: async () => email,
      profiles: async (ids) => {
        const out = {};
        for (const id of [].concat(ids)) out[id] = { id, name: nameOf(id), avatarUrl: '', color: color(id), email: null, isMe: id === me, guest: false };
        return out;
      },
      search: async () => [],
    });
    P.role = (uid) => st.roles.get(uid || me);
    P.joinedAt = (uid) => st.joined.get(uid || me) || ''; // when a member joined this circle (ISO), '' if not known yet
    P.memberRoles = () => [...st.roles]; // [[uid, role], …] for everyone in this circle
    P.circle = () => st.circle;
    /* ---------- my own books in my other circles (above, EL) ---------- */
    P.homeOf = (b) => homeOf(b); // the circle a personal book lives in (the open one for any other book)
    P.circleIds = () => [C, ...EL.ids]; // the open circle first
    P.elseFresh = () => EL.fresh; // my other circles, and what I have there, read in this session
    P.elseAt = () => EL.at; // when the last read of them that finished had started
    P.refreshElse = refreshElse;
    P.docIn = (path, circle) => docRef(path, circle); // a doc in a circle named by hand (what waits in that circle's box)
    // the doc as that circle has it on the server now: its data, or null when it isn't there
    P.readIn = async (path, circle) => {
      const r = route(path);
      const { data, error } = await client.from('docs').select('circle_id, col, id, data, deleted, updated_at').eq('circle_id', circle).eq('col', r.col).eq('id', r.id).maybeSingle();
      if (error) throw mapErr(error);
      return data && !data.deleted ? freeze(data.data || {}) : null;
    };
    /* The other copies of a personal book (kept in «قراءتي», say), doc by doc: [{c, path, data}]. */
    P.copiesOf = (b) => {
      const h = homeOf(b), out = [];
      for (const m of [st.docs, EL.docs]) for (const d of m.values()) {
        if (isMine6(d.col) && (d.c || C) !== h && bookOfDoc(d.col, d.id, d.data) === b) out.push({ c: d.c || C, path: `${d.col}/${d.id}`, data: d.data });
      }
      return out;
    };


    P.dropCopies = async (b, copies) => {
      for (const x of copies) await docRef(x.path, x.c).delete();
      for (const c of new Set(copies.map((x) => x.c))) {
        const sl = slotAt(c, privCol, 'priv');
        const p = (sl.get() || {}).data || {};
        const drop = BY_BOOK.filter((k) => isObj(p[k]) && b in p[k]).map((k) => [k, b]);
        for (const [id, n] of Object.entries(p.notes || {})) if (n && n.b === b) drop.push(['notes', id]);
        if (drop.length) await serial(privCol + '/priv', () => mergeMy(sl, {}, drop, null));
      }
    };

    /* ---------- files (PDF books) ---------- */
    const bucket = client.storage.from('books');
    const assets = Object.freeze({
      upload: async (blob, opts = {}) => {
        if (!(blob instanceof Blob) || !blob.size) throw err('invalid_request');
        if (blob.size > 50 * 1024 * 1024) throw err('too_large');
        // notes63 B13-1: a suggestion's file goes in its own folder, `prop/<my uid>/<suggestion id>` (opts.dir)
        const dir = typeof opts.dir === 'string' && /^prop\/[0-9a-f-]{36}\/[A-Za-z0-9_-]{1,64}$/.test(opts.dir) ? opts.dir + '/' : '';
        const id = `${C}/${dir}${(crypto.randomUUID ? crypto.randomUUID() : A.U.rid(24)).replace(/-/g, '')}.pdf`;
        const { error } = await bucket.upload(id, blob, { contentType: opts.type || blob.type || 'application/pdf', upsert: false, cacheControl: '31536000' });
        if (error) {
          const m = String(error.message || '') + ' ' + String(error.statusCode || '');
          if (/413|too large|exceeded the maximum/i.test(m)) throw err('too_large', error.message);
          if (/quota|storage.*limit/i.test(m)) throw err('quota_or_state', error.message);
          throw err('upstream_error', error.message);
        }
        return { id, url: id, sizeBytes: blob.size, contentType: 'application/pdf' };
      },
      list: async () => {
        // notes63 B1-2: the circle's book PDFs and their cap, as the server counts them (book_files_usage); a database
        // without it: the older total and the project's whole storage
        const r = await client.rpc('book_files_usage', { p_circle: C });
        if (!r.error && r.data && r.data.max) return { assets: [], usage: { files: 0, bytes: +r.data.bytes || 0, maxFiles: 0, maxBytes: +r.data.max, cap: true } };
        const { data } = await client.rpc('circle_storage_bytes', { p_circle: C });
        return { assets: [], usage: { files: 0, bytes: +data || 0, maxFiles: 0, maxBytes: (cfg.storageLimitMB || 1024) * 1048576 } };
      },
      delete: async (id) => {
        const { error } = await bucket.remove([id]);
        if (error) throw err('upstream_error', error.message);
        return { deleted: true };
      },
    });
    // notes63 B13-3: suggestions' files nothing needs any more (owner and admins; the owner's sweep): [{name, size}]
    P.propStray = async () => {
      const { data, error } = await client.rpc('prop_files_stray', { p_circle: C });
      if (error) throw rpcMissing(error) ? err('unavailable', error.message) : mapErr(error);
      return Array.isArray(data) ? data : [];
    };
    P.uploadCover = async (blob) => {
      const path = `${me}/${A.U.rid(16)}.jpg`;
      const covers = client.storage.from('covers');
      const { error } = await covers.upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' });
      if (error) throw err('upstream_error', error.message);
      return covers.getPublicUrl(path).data.publicUrl;
    };
    /* ---------- pictures (R2, pics.js): bucket 'pics', private; never through a signed URL kept in the page ---------- */
    const picsB = client.storage.from('pics');
    const picErr = (error) => {
      const m = String((error && error.message) || '') + ' ' + String((error && (error.statusCode || error.status)) || '');
      if (/bucket not found/i.test(m)) return err('unavailable', m);
      if (/413|too large|exceeded the maximum/i.test(m)) return err('too_large', m);
      if (/415|mime/i.test(m)) return err('invalid_request', m);
      if (/403|row-level security|unauthori/i.test(m)) return err('denied', m);
      return err('upstream_error', m);
    };
    P.pics = Object.freeze({
      circle: () => C,
      me: () => me,
      upload: async (path, blob, type) => {
        const { error } = await picsB.upload(path, blob, { contentType: type || blob.type, upsert: false, cacheControl: '31536000' });
        if (error) throw picErr(error);
      },
      remove: async (paths) => {
        for (let i = 0; i < paths.length; i += 100) {
          const { error } = await picsB.remove(paths.slice(i, i + 100));
          if (error) throw picErr(error);
        }
      },
      download: async (path) => {
        const { data, error } = await picsB.download(path);
        if (error || !data) throw picErr(error);
        return data;
      },
      usage: async (circle) => {
        const { data, error } = await client.rpc('pics_usage', { p_circle: circle || C });
        if (error) throw rpcMissing(error) ? err('unavailable', error.message) : mapErr(error);
        return data;
      },
      // what the owner's sweep (or a book's removal, with its id) may delete, worked out on the server: {files, docs}
      files: async (book) => {
        const { data, error } = await client.rpc('pics_files', { p_circle: C, p_book: book || null });
        if (error) throw rpcMissing(error) ? err('unavailable', error.message) : mapErr(error);
        return data && typeof data === 'object' && !Array.isArray(data) ? data : { files: [], docs: [] };
      },
      // my own «صوري» files no live private picture of mine names (an hour old), in every circle: [{name, size}]
      myStray: async () => {
        const { data, error } = await client.rpc('pics_my_stray');
        if (error) throw rpcMissing(error) ? err('unavailable', error.message) : mapErr(error);
        return Array.isArray(data) ? data : [];
      },
      // is this doc on the server (live)? after a write whose answer got lost: the write took its copy back here, so
      // what the server has is put back (Realtime may have missed it too)
      // the server's copy of one doc (its data), or null when it isn't there (live)
      get: async (path, into) => {
        checkPath(path, true);
        const r = route(path);
        if (r.kind !== 'doc') throw err('invalid_argument', 'only documents');
        const { data, error } = await client.from('docs').select('circle_id, col, id, data, deleted, updated_at').eq('circle_id', slotOf(r, null, into).c).eq('col', r.col).eq('id', r.id).maybeSingle();
        if (error) throw mapErr(error);
        if (!data || data.deleted) return null;
        applyDoc(data);
        return data.data || {};
      },
      there: async (path, into) => !!(await P.pics.get(path, into)),
      msgThere: (id) => P.pics.there('msgs/' + id),
    });
    /* ---------- private messages (notes64 D, dm.js): tables dm_threads / dm_messages / dm_state, never `docs` ----------
       Threads belong to two people, not to a circle (so this doesn't depend on C). Every write is an RPC the server
       checks (dm_open / dm_send / dm_delete / dm_mark); reads go through RLS (only the two). Errors come back as
       `dm_<why>` (dm_off, dm_apart, dm_closed, dm_mineoff, dm_iblocked, dm_refused, dm_rate, dm_body, dm_not) or
       `dm_missing` (a database without the migration: dm.js then hides «خاص»). The cache is one IndexedDB entry per
       signed-in user in 'qs-sync', which sign-out deletes. */
    const dmErr = (e) => {
      const m = /^dm (\w+)/.exec((e && e.message) || '');
      if (m) return err('dm_' + m[1], e.message);
      if (e && (rpcMissing(e) || e.code === 'PGRST205' || e.code === '42P01')) return err('dm_missing', e.message);
      return mapErr(e);
    };
    const dmRpc = async (fn, args) => {
      const { data, error } = await client.rpc(fn, args);
      if (error) throw dmErr(error);
      return data;
    };
    const DM_COLS = 'id, thread_id, seq, sender, body, re, ref, media, deleted, created_at, updated_at';
    const DM_RX_COLS = 'message_id, user_id, emoji, deleted, updated_at';
    let dmCh = null;
    let dmRxCh = null;
    let dmRxMissing = false;
    const isRxMissing = (e) => !!e && (rpcMissing(e) || e.code === 'PGRST205' || e.code === '42P01');
    const dmRxErr = (e) => {
      if (isRxMissing(e)) {
        dmRxMissing = true;
        return err('dm_rx_missing', e.message);
      }
      const m = /^dm (\w+)/.exec((e && e.message) || '');
      if (m) return err('dm_' + m[1], e.message);
      return mapErr(e);
    };
    P.dm = Object.freeze({
      me: () => me,
      rxAvail: () => !dmRxMissing,
      list: async () => {
        const d = await dmRpc('dm_list', {});
        return Array.isArray(d) ? d : [];
      },
      open: (other) => dmRpc('dm_open', { p_other: other }),
      can: (other) => dmRpc('dm_can', { p_other: other }),
      // into a thread, or (thread null) to a person: the first message makes their thread (fix2)
      send: (thread, body, re, id, to, ref, media) => dmRpc('dm_send', { p_thread: thread || null, p_body: body, p_re: re || null, p_id: id || null, p_to: to || null, p_ref: ref || null, p_media: media || null }),
      get: async (id) => {
        const { data, error } = await client.from('dm_messages').select(DM_COLS).eq('id', id);
        if (error) throw error;
        return data[0] || null;
      },
      del: (id) => dmRpc('dm_delete', { p_id: id }),
      mark: (thread, o = {}) =>
        dmRpc('dm_mark', { p_thread: thread, p_seen: o.seen == null ? null : o.seen, p_muted: o.muted == null ? null : !!o.muted, p_blocked: o.blocked == null ? null : !!o.blocked }),
      // DM reactions (20261218000000_dm_reactions_and_typing.sql); degrades quietly on older DBs
      reactions: async (msgIds) => {
        if (dmRxMissing || !Array.isArray(msgIds) || !msgIds.length) return [];
        const out = [];
        for (let i = 0; i < msgIds.length; i += 100) {
          const { data, error } = await client.from('dm_reactions').select(DM_RX_COLS).in('message_id', msgIds.slice(i, i + 100));
          if (error) {
            if (isRxMissing(error)) {
              dmRxMissing = true;
              return [];
            }
            throw dmRxErr(error);
          }
          if (data && data.length) out.push(...data);
        }
        return out;
      },
      react: async (msgId, emoji) => {
        if (dmRxMissing) throw err('dm_rx_missing');
        const { data, error } = await client.rpc('dm_react', { p_message_id: msgId, p_emoji: emoji || '' });
        if (error) throw dmRxErr(error);
        return data;
      },
      // Private broadcast channel for DM typing ('dm-typing:<thread_id>'): zero table writes, never sends draft text
      typing: (threadId, onPeer) => {
        if (!threadId || !/^[0-9a-f-]{36}$/i.test(String(threadId))) return { send: () => {}, close: () => {} };
        let joined = false;
        let closed = false;
        const ch = client
          .channel('dm-typing:' + threadId, { config: { private: true, broadcast: { self: false } } })
          .on('broadcast', { event: 'typing' }, (msg) => {
            if (closed) return;
            const p = msg && msg.payload;
            if (p && p.u && p.u !== me && onPeer) onPeer({ u: p.u, typing: !!p.typing });
          });
        ch.subscribe((status) => {
          joined = status === 'SUBSCRIBED';
        });
        return {
          send: (typing) => {
            if (closed || !joined) return;
            ch.send({ type: 'broadcast', event: 'typing', payload: { u: me, typing: !!typing } }).catch(() => {});
          },
          close: () => {
            if (closed) return;
            closed = true;
            joined = false;
            client.removeChannel(ch);
          },
        };
      },
      // a thread's messages, newest `limit` (older than `before` = a seq), returned oldest first
      msgs: async (thread, o = {}) => {
        let q = client.from('dm_messages').select(DM_COLS).eq('thread_id', thread);
        if (o.before) q = q.lt('seq', o.before);
        const { data, error } = await q.order('seq', { ascending: false }).limit(o.limit || 50);
        if (error) throw dmErr(error);
        return (data || []).slice().reverse();
      },
      // what changed in a thread after (at, after) (new ones and deletes), after a reconnect: a page of SINCE in the
      // order of updated_at, then id, strictly after that pair (rows of the same time with a greater id, then later
      // times), so a full page of one timestamp never stalls; dm.js asks again from the last one until a page comes
      // back short. No `after`: from `at` on.
      SINCE: 500,
      since: async (thread, at, after) => {
        const base = () => client.from('dm_messages').select(DM_COLS).eq('thread_id', thread);
        let out = [];
        if (after) {
          const { data, error } = await base().eq('updated_at', at).gt('id', after).order('id', { ascending: true }).limit(500);
          if (error) throw dmErr(error);
          out = data || [];
          if (out.length >= 500) return out;
        }
        const q = after ? base().gt('updated_at', at) : base().gte('updated_at', at);
        const { data, error } = await q.order('updated_at', { ascending: true }).order('id', { ascending: true }).limit(500 - out.length);
        if (error) throw dmErr(error);
        return out.concat(data || []);
      },
      // live changes for me (RLS sends only my threads and my own state): fn({table, type, row}); fn({type: 'reconnect'})
      // each time the channel is up again, and fn({type: 'subscribed'}) the first time (fix3 #5: what came between the
      // list and the channel is caught up then)
      subscribe: (fn) => {
        if (dmCh) client.removeChannel(dmCh);
        if (dmRxCh) client.removeChannel(dmRxCh);
        let first = true;
        const on = (table) => (p) => fn({ table, type: p.eventType, row: p.new && Object.keys(p.new).length ? p.new : null });
        dmCh = client
          .channel('dm-' + me)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'dm_messages' }, on('dm_messages'))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'dm_threads' }, on('dm_threads'))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'dm_state', filter: `user_id=eq.${me}` }, on('dm_state'));
        dmCh.subscribe((status) => {
          if (status !== 'SUBSCRIBED') return;
          fn({ type: first ? 'subscribed' : 'reconnect' });
          first = false;
        });
        // dm_reactions rides on its own channel so an older DB without the table never breaks dmCh
        if (!dmRxMissing) {
          dmRxCh = client
            .channel('dm-rx-' + me)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'dm_reactions' }, on('dm_reactions'));
          dmRxCh.subscribe((status, er) => {
            if (status === 'CHANNEL_ERROR' && er && /dm_reactions|PGRST205|42P01/i.test(String(er.message || ''))) {
              dmRxMissing = true;
              if (dmRxCh) {
                client.removeChannel(dmRxCh);
                dmRxCh = null;
              }
            }
          });
        }
        return () => {
          if (dmCh) client.removeChannel(dmCh);
          if (dmRxCh) client.removeChannel(dmRxCh);
          dmCh = null;
          dmRxCh = null;
        };
      },
      cacheGet: () => idb.get('dm:' + me),
      cachePut: (v) => idb.put('dm:' + me, v),
    });
    P.fetchAsset = async (id, onProg) => {
      const { data, error } = await bucket.createSignedUrl(id, 3600);
      if (error || !data) throw Object.assign(new Error('signed url'), { status: 403 });
      return A.U.fetchBuf(data.signedUrl, onProg);
    };

    /* ---------- presence: who is reading right now ---------- */
    const tabKey = me + ':' + A.U.rid(6);
    let mine = { uid: me };
    let peers = [];
    const peerFns = new Set();
    let joined = false;
    // Private channel: Realtime Authorization (see migrations/…_presence_auth.sql) admits members only.
    const pr = client.channel(`room-${C}-${st.circle.invite_code || ''}`, { config: { private: true, presence: { key: tabKey } } });
    pr.on('presence', { event: 'sync' }, () => {
      const stt = pr.presenceState();
      const now = Date.now();
      peers = Object.entries(stt).map(([key, metas]) => {
        const m = metas[metas.length - 1] || {};
        const { presence_ref, ...presence } = m;
        void presence_ref;
        return Object.freeze({ peer: key, by: m.uid || null, isMe: m.uid === me, sameTab: key === tabKey, kind: 'viewer', guest: false, presence: Object.freeze(presence), updatedAt: now });
      });
      for (const fn of peerFns) fn({ peers, joined: [], left: [], updated: [] });
    });
    pr.subscribe((status) => {
      if (status === 'SUBSCRIBED') {
        joined = true;
        pr.track(mine).catch(() => {});
      }
    });
    let trackT = 0;
    const room = Object.freeze({
      presence: async (patch) => {
        const next = Object.assign({}, mine);
        for (const [k, v] of Object.entries(patch || {})) {
          if (v === null) delete next[k];
          else next[k] = v;
        }
        mine = next;
        clearTimeout(trackT);
        trackT = setTimeout(() => joined && pr.track(mine).catch(() => {}), 250);
      },
      peers: () => peers,
      onPeers: (fn) => {
        peerFns.add(fn);
        queueMicrotask(() => fn({ peers, joined: peers, left: [], updated: [] }));
        return () => peerFns.delete(fn);
      },
      connected: () => joined,
      onConnection: () => () => {},
      emit: async () => {},
      on: () => () => {},
    });

    /* ---------- downloads ---------- */
    const downloads = Object.freeze({
      save: async ({ filename, data }) => {
        const blob = data instanceof Blob ? data : new Blob([data]);
        if (P.native) {
          const FS = P.plugin('Filesystem');
          const Share = P.plugin('Share');
          if (FS && Share) {
            const b64 = await new Promise((res, rej) => {
              const r = new FileReader();
              r.onload = () => res(String(r.result).split(',')[1]);
              r.onerror = () => rej(r.error);
              r.readAsDataURL(blob);
            });
            const w = await FS.writeFile({ path: filename, data: b64, directory: 'CACHE' });
            await Share.share({ title: filename, url: w.uri, dialogTitle: filename });
            return { status: 'saved' };
          }
        }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        // Chrome may fire popstate / hashchange for a download started by a tap, though the page stays where it
        // is: the app ignores them for a moment (v-core.js), so the open sheet and screen stay
        P.dlAt = Date.now();
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
        return { status: 'saved' };
      },
    });

    const caps = { db, user, assets, room, downloads };
    window.claude = Object.freeze({ use: (name) => Promise.resolve(caps[name] || null) });
    return st.circle;
  };
})();
