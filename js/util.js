/* نقرأ سوا — shared helpers */
(function () {
  'use strict';
  const A = (window.A = window.A || {});
  const U = (A.U = {});

  U.CDN = {
    pdfjs: 'vendor/pdf.min.js',
    pdflib: 'vendor/pdf-lib.min.js',
  };

  U.$ = (s, r = document) => r.querySelector(s);
  U.$$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  U.esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  U.clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  U.rid = (n = 14) => {
    const abc = 'abcdefghijkmnopqrstuvwxyz0123456789';
    const r = crypto.getRandomValues(new Uint8Array(n));
    let s = '';
    for (const x of r) s += abc[x % abc.length];
    return s;
  };

  U.hash = (str) => {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  U.rng = (seed) => {
    let s = seed >>> 0 || 1;
    return () => {
      s ^= s << 13; s >>>= 0;
      s ^= s >> 17;
      s ^= s << 5; s >>>= 0;
      return s / 4294967296;
    };
  };

  /* ---------- dates (local calendar days as YYYY-MM-DD) ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  U.dkey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  U.today = () => U.dkey(new Date());
  U.parseD = (k) => {
    const [y, m, d] = String(k).split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
  };
  U.addDays = (k, n) => {
    const d = U.parseD(k);
    d.setDate(d.getDate() + n);
    return U.dkey(d);
  };
  U.diffDays = (a, b) => Math.round((U.parseD(b) - U.parseD(a)) / 864e5);
  /* Weeks start on Saturday (Egyptian week). */
  U.weekStart = (k = U.today()) => {
    const d = U.parseD(k);
    d.setDate(d.getDate() - ((d.getDay() + 1) % 7));
    return U.dkey(d);
  };
  U.isoKey = (iso) => (iso ? U.dkey(new Date(iso)) : null);
  U.nowIso = () => new Date().toISOString();

  /* ---------- page ranges [[a,b],...] sorted & merged ---------- */
  U.rangesAdd = (ranges, pages) => {
    const all = (ranges || []).map((r) => [r[0], r[1]]);
    for (const p of pages) all.push([p, p]);
    all.sort((x, y) => x[0] - y[0]);
    const out = [];
    for (const r of all) {
      const last = out[out.length - 1];
      if (last && r[0] <= last[1] + 1) last[1] = Math.max(last[1], r[1]);
      else out.push(r);
    }
    return out;
  };
  /* Ranges minus the pages a..b. */
  U.rangesRemove = (ranges, a, b) => {
    const out = [];
    for (const [x, y] of ranges || []) {
      if (y < a || x > b) out.push([x, y]);
      else {
        if (x < a) out.push([x, a - 1]);
        if (y > b) out.push([b + 1, y]);
      }
    }
    return out;
  };
  U.rangesCount = (ranges) => (ranges || []).reduce((s, r) => s + (r[1] - r[0] + 1), 0);
  U.rangesCountIn = (ranges, a, b) =>
    (ranges || []).reduce((s, r) => s + Math.max(0, Math.min(r[1], b) - Math.max(r[0], a) + 1), 0);
  U.rangesHas = (ranges, p) => (ranges || []).some((r) => p >= r[0] && p <= r[1]);

  U.debounce = (fn, ms) => {
    let t;
    return (...a) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...a), ms);
    };
  };

  U.store = {
    get(k, d) {
      try {
        const v = localStorage.getItem('qs:' + k);
        return v == null ? d : JSON.parse(v);
      } catch (e) {
        return d;
      }
    },
    set(k, v) {
      if (window.__qsSigningOut) return;
      try {
        localStorage.setItem('qs:' + k, JSON.stringify(v));
      } catch (e) {}
    },
    del(k) {
      try {
        localStorage.removeItem('qs:' + k);
      } catch (e) {}
    },
  };
  /* Longest text each kind of box takes. Generous: a document row holds 256 KB, and private notes share one row. */
  U.MAX = { note: 10000, take: 10000, msg: 5000, reply: 5000, review: 5000, suggest: 1500 };

  /* The address of one of our scripts fetched later, with this page's own hash of it (index.html, build-sw.js): a page
     newer than the service worker gets the script that goes with it. */
  U.asset = (src) => {
    const v = (window.NAQRA_LAZY || {})[src];
    return v ? src + '?v=' + v : src;
  };
  U.loadScript = (src) =>
    new Promise((res, rej) => {
      const existing = document.querySelector(`script[data-src="${src}"]`);
      if (existing) {
        if (existing.dataset.loaded) return res();
        existing.addEventListener('load', () => res());
        existing.addEventListener('error', () => rej(new Error('script')));
        return;
      }
      const s = document.createElement('script');
      s.src = U.asset(src);
      s.dataset.src = src;
      s.onload = () => {
        s.dataset.loaded = '1';
        res();
      };
      s.onerror = () => {
        s.remove(); // a later retry must create a fresh script, not wait for an event that already fired
        rej(new Error('script ' + src));
      };
      document.head.appendChild(s);
    });

  /* ---------- blob cache in IndexedDB (books open instantly the second time) ---------- */
  U.cache = (() => {
    let dbp = null;
    const LIMIT = 450 * 1024 * 1024;
    function open() {
      if (!dbp)
        dbp = new Promise((res, rej) => {
          try {
            const r = indexedDB.open('qs-books', 1);
            r.onupgradeneeded = () => {
              r.result.createObjectStore('blobs');
            };
            r.onsuccess = () => res(r.result);
            r.onerror = () => rej(r.error);
          } catch (e) {
            rej(e);
          }
        });
      return dbp;
    }
    function tx(mode, fn) {
      return open().then(
        (db) =>
          new Promise((res) => {
            let out = null;
            try {
              const t = db.transaction('blobs', mode);
              out = fn(t.objectStore('blobs'));
              t.oncomplete = () => res(out && 'result' in out ? out.result : null);
              t.onerror = () => res(null);
              t.onabort = () => res(null);
            } catch (e) {
              res(null);
            }
          })
      );
    }
    const index = () => U.store.get('cacheIndex', {});
    return {
      async get(key) {
        try {
          const v = await tx('readonly', (s) => s.get(key));
          if (v) {
            const ix = index();
            if (ix[key]) {
              ix[key].t = Date.now();
              U.store.set('cacheIndex', ix);
            }
          }
          return v || null;
        } catch (e) {
          return null;
        }
      },
      async put(key, buf) {
        try {
          const ix = index();
          ix[key] = { size: buf.byteLength || 0, t: Date.now() };
          let total = Object.values(ix).reduce((s, x) => s + x.size, 0);
          const old = Object.entries(ix).sort((a, b) => a[1].t - b[1].t);
          for (const [k, v] of old) {
            if (total <= LIMIT || k === key) continue;
            await tx('readwrite', (s) => s.delete(k));
            delete ix[k];
            total -= v.size;
          }
          U.store.set('cacheIndex', ix);
          await tx('readwrite', (s) => s.put(buf, key));
        } catch (e) {}
      },
      async del(key) {
        try {
          const ix = index();
          if (ix[key]) {
            delete ix[key];
            U.store.set('cacheIndex', ix);
          }
          await tx('readwrite', (s) => s.delete(key));
        } catch (e) {}
      },
    };
  })();

  U.fetchBuf = async (url, onProg) => {
    const r = await fetch(url);
    if (!r.ok) {
      const e = new Error('http ' + r.status);
      e.status = r.status;
      throw e;
    }
    const total = +r.headers.get('content-length') || 0;
    if (!r.body || !r.body.getReader || !total) {
      const b = await r.arrayBuffer();
      onProg && onProg(1);
      return b;
    }
    const reader = r.body.getReader();
    const chunks = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      got += value.length;
      onProg && onProg(Math.min(1, got / total));
    }
    const out = new Uint8Array(got);
    let o = 0;
    for (const c of chunks) {
      out.set(c, o);
      o += c.length;
    }
    return out.buffer;
  };

  /* ---------- colours for generated covers / spines ---------- */
  U.SPINES = [
    ['#23408f', '#f6d77a'],
    ['#0f7a5a', '#f3efe2'],
    ['#b23a1d', '#fbe3b6'],
    ['#6b2f80', '#f2d7ff'],
    ['#1d5d7a', '#d7f0ff'],
    ['#8a5a12', '#fff1cc'],
    ['#2c2f45', '#e9c46a'],
    ['#9c2b4e', '#ffd9e4'],
    ['#3c6b2a', '#e8f5c8'],
    ['#14576b', '#ffe3a3'],
  ];
  // a made-up cover and its spine (by title): twelve hues, no two alike (U.SPINES has two teals, which made most of
  // the shelf one colour, shelf-r7-7): blue, green, rust, plum, teal, ochre, slate, wine, olive, walnut, indigo,
  // sky. U.SPINES stays as it is: members' colours come from it (D.color)
  U.COVERS = [...U.SPINES.slice(0, 9), ['#6e4426', '#f8dfb8'], ['#4a3d8f', '#e4ddff'], ['#2f6fa8', '#fff3cf']];
  U.spineOf = (s) => U.COVERS[U.hash(String(s || '')) % U.COVERS.length];

  U.col = (c, d = '#f5c542') => (/^#[0-9a-f]{3,8}$/i.test(String(c || '')) ? c : d);
  U.isArabic = (s) => /[؀-ۿ]/.test(String(s || ''));

  /* ---------- icons (24px stroke) ---------- */
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h5v-6h4v6h5V9.5"/>',
    books: '<path d="M4 4h4v16H4z"/><path d="M10 4h4v16h-4z"/><path d="m16.5 4.6 3.6-.9 3 15.6-3.6.8z" transform="translate(-2 0)"/>',
    bookOpen: '<path d="M12 6.6C10.2 5.2 7.6 4.6 3.5 4.8v13.6c4.1-.2 6.7.4 8.5 1.9 1.8-1.5 4.4-2.1 8.5-1.9V4.8c-4.1-.2-6.7.4-8.5 1.8z"/><path d="M12 6.6v13.6"/>',
    shelf: '<path d="M3 20h18"/><path d="M5 20V8h3v12"/><path d="M9.5 20V5h3v15"/><path d="m14.5 20 2.2-13 3 .5-2.2 12.5"/>',
    users: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.5"/><path d="M15.8 14.2c2.4-.3 4.3 1.2 4.8 4.3"/>',
    user: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    fwd: '<path d="M9 5l7 7-7 7"/>',
    up: '<path d="M5 15l7-7 7 7"/>',
    down: '<path d="M5 9l7 7 7-7"/>',
    sort: '<path d="M8 20V4M4 8l4-4 4 4"/><path d="M16 4v16M12 16l4 4 4-4"/>',
    // ‹ ›: the reader's page-turn buttons (Settings «زراير التقليب»; ui-text settings-r4-4)
    pgturn: '<path d="M9.5 6 4 12l5.5 6"/><path d="m14.5 6 5.5 6-5.5 6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3.5" y="14" width="4.5" height="6.5" rx="1.6"/><rect x="16" y="14" width="4.5" height="6.5" rx="1.6"/>',
    check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3.5" y="14" width="4.5" height="6.5" rx="1.8"/><rect x="16" y="14" width="4.5" height="6.5" rx="1.8"/>',
    userAdd: '<circle cx="10" cy="8" r="3.4"/><path d="M3.5 20c.7-3.6 3.3-5.8 6.5-5.8 1.5 0 2.8.4 3.9 1.2"/><path d="M18 14v6M15 17h6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    flame: '<path d="M12 3c.6 3.2 4.8 5.2 4.8 10a4.8 4.8 0 1 1-9.6 0c0-2.3 1.2-3.8 2.4-4.8.2 1.6.9 2.6 2 3 0-3.2-.7-5.6.4-8.2z"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    note: '<path d="M5 4h14v11l-5 5H5z"/><path d="M14 20v-5h5"/>',
    hl: '<path d="m4 20 3.5-1 10-10-2.5-2.5-10 10z"/><path d="m14 6.5 2.5 2.5"/><path d="M13 20h7"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    pin: '<path d="M12 21s6-5.4 6-11a6 6 0 1 0-12 0c0 5.6 6 11 6 11z"/><circle cx="12" cy="10" r="2.2"/>',
    zin: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4M11 8v6M8 11h6"/>',
    zout: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.4-4.4M8 11h6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    scroll: '<path d="M7 4h11a2 2 0 0 1 2 2v1h-4"/><path d="M16 7v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-1h10"/><path d="M7 4a2 2 0 0 0-2 2v11"/><path d="M9 9h4M9 12.5h4"/>',
    download: '<path d="M12 4v11"/><path d="m7 11 5 5 5-5"/><path d="M5 20h14"/>',
    upload: '<path d="M12 16V5"/><path d="m7 9 5-5 5 5"/><path d="M5 20h14"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    send: '<path d="M4.5 4.5 20.5 12l-16 7.5L7.5 12z"/><path d="M7.5 12H13"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H4.5c0 3 1.5 4.5 3.7 4.8M16 6h3.5c0 3-1.5 4.5-3.7 4.8"/><path d="M12 13v3.5M8.5 20h7l-.8-3.5h-5.4z"/>',
    chest: '<path d="M4 10h16v9H4z"/><path d="M4 10c0-3 2-5 5-5h6c3 0 5 2 5 5"/><path d="M10 10v3h4v-3"/>',
    // a clapping hand with motion (climb 52 r2: the cheer pills, the inbox's cheer badge, the cheer quest); `clap` is
    // the same drawing since final-p-7
    cheer: '<path d="M6.4 9.6 4.6 7.8a1.3 1.3 0 0 1 1.9-1.8l4.3 4.3"/><path d="M8.5 6.3 7.6 5.4a1.3 1.3 0 0 1 1.9-1.9l5.3 5.3"/><path d="M12.6 7 15 9.4V7.2a1.4 1.4 0 0 1 2.8 0v5.3a7.2 7.2 0 0 1-12.3 5.1L3.3 15.4a1.3 1.3 0 0 1 1.9-1.9l1.8 1.8"/><path d="M19.5 3.2 20.4 2M21.2 6.5l1.3-.5M17.6 2.4l.1-1.4"/>',
    hand: '<path d="M8 13V6.5a1.5 1.5 0 0 1 3 0V12"/><path d="M11 11V5a1.5 1.5 0 0 1 3 0v6"/><path d="M14 11V6.5a1.5 1.5 0 0 1 3 0V14c0 3.6-2.4 6.5-6 6.5-2.6 0-4.1-1.3-5.3-3.5L4 13.6a1.5 1.5 0 0 1 2.5-1.6L8 14"/>',
    // final-p-7: one drawing for «تشجيع» everywhere: `clap` (badges, firsts, the member menu, «التقدّم», the profile)
    // draws the waving hand of `cheer` (Today's cheers, the inbox, the quest), set after this list; me-r3-11's two
    // raised hands read as two thin shapes at 20px
    sparkle: '<path d="M12 3c.8 4.2 2.8 6.2 7 7-4.2.8-6.2 2.8-7 7-.8-4.2-2.8-6.2-7-7 4.2-.8 6.2-2.8 7-7z"/><path d="M19 15.5c.3 1.6 1 2.3 2.5 2.5-1.5.3-2.2 1-2.5 2.5-.3-1.5-1-2.2-2.5-2.5 1.5-.2 2.2-.9 2.5-2.5z"/>',
    calendar: '<path d="M4 6h16v14H4z"/><path d="M4 10h16M8 3.5v4M16 3.5v4"/>',
    edit: '<path d="m4 20 1-4L16.5 4.5l3 3L8 19z"/>',
    trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3.5 3.5l17 17"/><path d="M10.4 5.6c.5-.1 1-.1 1.6-.1 6 0 9.5 6.5 9.5 6.5a17.6 17.6 0 0 1-3 3.9M6.7 6.8C4 8.6 2.5 12 2.5 12S6 18.5 12 18.5c1.9 0 3.5-.6 4.9-1.5"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    swap: '<path d="M7 4 3.5 7.5 7 11"/><path d="M3.5 7.5h13"/><path d="m17 13 3.5 3.5L17 20"/><path d="M20.5 16.5h-13"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5S9.5 6.1 12 3.5z"/>',
    bookmark: '<path d="M6 3.5h12V21l-6-4.5L6 21z"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    // ▦: «كتبنا»'s grid of covers (the look switch beside «رتّب»)
    tiles: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    play: '<path d="M7 4.5v15l12-7.5z"/>',
    question: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.5v.6"/><circle cx="12" cy="17" r=".6"/>',
    /* two filled marks, a round head and a tail (”), so it never reads as the digits «55» */
    quote: '<path fill="currentColor" stroke="none" d="M3.6 8.6a3.4 3.4 0 1 1 6.8 0c0 4.3-2.4 7.6-5.9 9a.85.85 0 0 1-.95-1.3c1.25-1.45 2-2.9 2.1-4.45A3.4 3.4 0 0 1 3.6 8.6zM13.6 8.6a3.4 3.4 0 1 1 6.8 0c0 4.3-2.4 7.6-5.9 9a.85.85 0 0 1-.95-1.3c1.25-1.45 2-2.9 2.1-4.45a3.4 3.4 0 0 1-2.05-3.25z"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
    target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
    vote: '<path d="M4 13h16v7H4z"/><path d="m8.5 9.5 2.5 2.5 5-5.5"/>',
    lang: '<path d="M4 5h8M8 3.5V5M5.5 5c.6 3 2.6 5.6 5.5 7M10.5 5c-.6 3.4-2.8 6.4-6 8"/><path d="m12 20 4-9 4 9M13.4 17h5.2"/>',
    // n68 أفكار ٤٥: a cog with eight teeth (the rays round a circle read as a sun / brightness)
    gear: '<path d="M10.06 4.76L10.47 2.32L13.53 2.32L13.94 4.76L15.75 5.5L17.76 4.07L19.93 6.24L18.5 8.25L19.24 10.06L21.68 10.47L21.68 13.53L19.24 13.94L18.5 15.75L19.93 17.76L17.76 19.93L15.75 18.5L13.94 19.24L13.53 21.68L10.47 21.68L10.06 19.24L8.25 18.5L6.24 19.93L4.07 17.76L5.5 15.75L4.76 13.94L2.32 13.53L2.32 10.47L4.76 10.06L5.5 8.25L4.07 6.24L6.24 4.07L8.25 5.5Z"/><circle cx="12" cy="12" r="3"/>',
    bolt: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".6"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    claude: '<path d="M12 3.5v4M12 16.5v4M3.5 12h4M16.5 12h4M6 6l2.8 2.8M15.2 15.2 18 18M6 18l2.8-2.8M15.2 8.8 18 6"/>',
    share: '<circle cx="6" cy="12" r="2.5"/><circle cx="17.5" cy="6" r="2.5"/><circle cx="17.5" cy="18" r="2.5"/><path d="m8.3 10.8 7-3.6M8.3 13.2l7 3.6"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    layers: '<path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/>',
    filter: '<path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/>',
    // three sliders: «خيارات تانية» in the share-picture sheet (notes-r6-10; the gear read as a sun / the theme)
    sliders: '<path d="M4 6h8M16 6h4M4 12h2M10 12h10M4 18h10M18 18h2"/><circle cx="14" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20v-4h-4"/>',
    bell: '<path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    snow: '<path d="M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9"/><path d="m9.5 4.5 2.5 2 2.5-2M9.5 19.5l2.5-2 2.5 2"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>',
    star: '<path d="M12 3.3l2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.7l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
    tack: '<path d="M9 3.5h6"/><path d="M10 3.5v5.2L7 12.5v1.5h10v-1.5l-3-3.8V3.5"/><path d="M12 14v6.5"/>',
    logout: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 8l4 4-4 4"/><path d="M19 12H9.5"/>',
    camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2.2l1.4-2h5.8l1.4 2h2.2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="12.8" r="3.4"/>',
    image: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><circle cx="9" cy="9.5" r="1.7"/><path d="m4 17 5-5 4 4 2.5-2.5L20 18"/>',
    // a painter's palette: «غيّر علامتك» in Settings
    palette: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.6 1.6-1.6h2.2a3.9 3.9 0 0 0 3.9-3.9C20.5 7 16.7 3.5 12 3.5z"/><circle cx="7.6" cy="11.2" r="1"/><circle cx="9.8" cy="7.4" r="1"/><circle cx="14.3" cy="7.4" r="1"/>',
    // Settings' sounds, vibration and throws
    speaker: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
    vibrate: '<rect x="8" y="4" width="8" height="16" rx="1.8"/><path d="M11 17h2"/><path d="M4.5 9v6M19.5 9v6M2 10.5v3M22 10.5v3"/>',
    gift: '<rect x="4" y="9" width="16" height="4" rx="1"/><path d="M5.5 13v7h13v-7M12 9v11"/><path d="M12 9C10.5 5.5 6.5 5 6.5 7.5S10 9 12 9zM12 9c1.5-3.5 5.5-4 5.5-1.5S14 9 12 9z"/>',
    // Settings › صفحة الكتاب: a phone turning sideways («اقترح القراية بالعرض») and a side panel («الأدوات بالعرض»)
    rotate: '<rect x="7.5" y="11.5" width="13.5" height="8.5" rx="1.8"/><path d="M18 16h.01"/><path d="M3.5 14V9.5a4 4 0 0 1 4-4h5"/><path d="m10 3 2.5 2.5L10 8"/>',
    panel: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M14.5 4.5v15"/><path d="M17 8.5h1M17 11.5h1M17 14.5h1"/>',
    // Settings › «الأرقام» (climb52 settings-r5-4: it shared the list icon with «حط عناوين للفهرس»)
    hash: '<path d="M10 4 8 20M16 4l-2 16M5 9h15M4 15h15"/>',
    // ui-text r2 (me-r2-8): «إحصائيات القراية» (the target means the goal: shelf, Settings › القراية)
    chart: '<path d="M4 20h16"/><path d="M7 16v-4"/><path d="M12 16V7"/><path d="M17 16v-7"/>',
    // a stack of pictures: the book's «الصور» (the reader's bar)
    images: '<path d="M7 7V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-2"/><rect x="3" y="7" width="14" height="14" rx="2"/><circle cx="7.6" cy="11.4" r="1.4"/><path d="m3.5 18.6 4.2-4 3.1 2.9 2-1.9 3.7 3.4"/>',
    // majlis-r3-5: «@» in «المجلس»'s box, a line drawing the weight of 📷 and 🎙 beside it (the text glyph was heavier)
    at: '<circle cx="12" cy="12" r="3.6"/><path d="M15.6 8.4v4.8a2.6 2.6 0 0 0 5.2 0V12a8.8 8.8 0 1 0-3.5 7"/>',
    // notes65 G1 (owner): «رجّعها» in «خلّصت الورد» reads as an undo
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    // notes67 settings r1-6: one icon per row in Settings (three bells, and the lock for three different things):
    // an alarm clock (the daily reminder), people with a bell (friends' notifications), a chat bubble with a lock
    // (private messages), a bell struck through (notifications blocked), a shield (the privacy policy)
    alarm: '<circle cx="12" cy="13" r="7"/><path d="M12 9.5V13l2.5 1.6"/><path d="M3.8 6.2 6.6 3.6M20.2 6.2l-2.8-2.6M6.8 18.6 5.2 20.6M17.2 18.6l1.6 2"/>',
    usersbell: '<circle cx="8" cy="10" r="3"/><path d="M2.8 20.5c.6-3.2 2.7-5 5.2-5s4.6 1.8 5.2 5"/><path d="M14.8 15.7c2.8-.7 5.5.9 6.3 4.8"/><path d="M14.6 9.6V7.4a2.7 2.7 0 0 1 5.4 0v2.2l1 1.3h-7.4z"/><path d="M16.5 12.6a.9.9 0 0 0 1.6 0"/>',
    chatlock: '<path d="M4 5h16v11H9l-5 4z"/><rect x="9" y="9.6" width="6" height="4.4" rx=".8"/><path d="M10.4 9.6V8.4a1.6 1.6 0 0 1 3.2 0v1.2"/>',
    belloff: '<path d="M6 16.5V11a6 6 0 0 1 9.3-5M18 11v5.5l1.5 2H8.5"/><path d="M10 20.5a2 2 0 0 0 4 0"/><path d="M3.5 3.5l17 17"/>',
    shield: '<path d="M12 3 5 6v5.5c0 4.3 2.9 7.8 7 9.5 4.1-1.7 7-5.2 7-9.5V6z"/><path d="m9 12 2.2 2.2L15.3 10"/>',
  };
  P.clap = P.cheer; // final-p-7
  U.icon = (name, cls = '') =>
    `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${P[name] || ''}</svg>`;

  /* The eight-pointed star (rub el hizb), used for levels, badges and wird markers. */
  U.STAR_PTS =
    '50,0 64.64,14.64 85.36,14.64 85.36,35.36 100,50 85.36,64.64 85.36,85.36 64.64,85.36 50,100 35.36,85.36 14.64,85.36 14.64,64.64 0,50 14.64,35.36 14.64,14.64 35.36,14.64';

  /* ---------- feedback: toasts, confetti, chime ---------- */
  /* One message at a time: the rest wait their turn (faster when several pile up); the same one twice in a
     row shows once. Warnings go to the front of the line. */
  const toastQ = [];
  let toastOn = null;
  const toastNext = () => {
    const root = document.getElementById('toasts');
    const t = toastQ.shift();
    if (!root || !t) return (toastOn = null);
    const el = document.createElement('div');
    el.className = 'toast ' + t.kind;
    el.setAttribute('role', 'status');
    el.innerHTML = t.html;
    root.appendChild(el);
    toastOn = t;
    t.el = el;
    // a message taken off before its first frame (U.toastDrop right after it came) never shows: the frame would put
    // `in` back on it after end() took it off, and it stayed on screen beside the next one for its last 260 ms
    requestAnimationFrame(() => t.done || el.classList.add('in'));
    const end = () => {
      if (t.done) return;
      t.done = true;
      clearTimeout(t.timer);
      el.classList.remove('in');
      setTimeout(() => el.remove(), 260);
      if (t.cut) toastNext();
      else setTimeout(toastNext, 260);
    };
    t.end = end;
    t.timer = setTimeout(end, t.kind === 'undo' ? 8000 : toastQ.length ? 1700 : t.kind === 'warn' ? 4200 : 3000);
  };
  // The answer to something you just did shows at once; messages that arrive on their own wait in line.
  let tappedAt = 0;
  document.addEventListener('pointerdown', () => (tappedAt = Date.now()), true);
  document.addEventListener('keydown', () => (tappedAt = Date.now()), true);
  U.toast = (html, kind = '') => {
    if (A.going) return; // the page is on its way to another circle (V.switchCircle): a save it cut is no failure
    if (A.R && A.R.hold && A.R.hold(html, kind)) return; // a focus session in the reader keeps it for later
    const last = toastQ[toastQ.length - 1] || toastOn;
    if (last && last.html === html) {
      // the same message again (a second refusal a moment later): the one on screen stays up longer and nudges, so
      // an answer to a new tap is never silent; one already going away (or taken off the page) shows again
      if (last !== toastOn) return;
      if (!last.done && last.el && last.el.isConnected) {
        clearTimeout(last.timer);
        last.timer = setTimeout(last.end, last.kind === 'warn' ? 4200 : 3000);
        last.el.classList.remove('again');
        void last.el.offsetWidth;
        last.el.classList.add('again');
        return;
      }
      if (!last.done && last.el && !last.el.isConnected) {
        last.cut = true;
        last.end();
      }
    }
    const now = kind === 'warn' || Date.now() - tappedAt < 1200;
    const t = { html, kind, tap: now ? tappedAt || 1 : 0 };
    if (now) {
      // ahead of the ones that came on their own, behind earlier answers to the same tap
      let i = 0;
      while (i < toastQ.length && toastQ[i].tap) i++;
      toastQ.splice(i, 0, t);
    } else toastQ.push(t);
    if (toastQ.length > 4) toastQ.splice(toastQ.findIndex((x) => !x.tap) >= 0 ? toastQ.findIndex((x) => !x.tap) : 0, 1); // drop one waiting
    if (!toastOn) toastNext();
    else if (toastOn.kind !== 'warn' && (kind === 'warn' || (now && toastOn.tap !== t.tap))) {
      toastOn.cut = true; // the message on screen makes way for the answer to a new tap
      toastOn.end();
    }
  };

  /* Take a message off the screen (and out of the line) when what it offers can't work any more (the plan's «رجّعها»
     after my role went). */
  U.toastDrop = (test) => {
    for (let i = toastQ.length - 1; i >= 0; i--) if (test(toastQ[i].html, toastQ[i].kind)) toastQ.splice(i, 1);
    if (toastOn && !toastOn.done && test(toastOn.html, toastOn.kind)) {
      toastOn.cut = true;
      toastOn.end();
    }
  };

  /* While the circle loads: the outline of the home screen in soft grey instead of a spinner. */
  U.skeleton = (label) => `<div class="skel" role="status" aria-busy="true">
      <div class="sk-hud"><i class="sk-av"></i><span><i class="sk-l w60"></i><i class="sk-l w35"></i></span></div>
      <div class="sk-chips"><i class="sk-chip"></i><i class="sk-chip wide"></i></div>
      <div class="sk-card tall"></div>
      <div class="sk-row"><div class="sk-card"></div><div class="sk-card"></div></div>
      <div class="sk-card"></div>
      <small class="sk-t">${U.esc(label || '')}</small>
    </div>`;

  U.xpPop = (n, label = '') => {
    if (!n) return;
    U.toast(`<span class="xp-chip">${A.L.xp ? A.L.xp(n) : `+${A.L.num(n)} XP`}</span><span>${U.esc(label)}</span>`, 'xp');
  };

  const reduced = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  U.confetti = (power = 1) => {
    if (reduced()) return;
    const c = document.createElement('canvas');
    c.className = 'confetti';
    document.body.appendChild(c);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = (c.width = innerWidth * dpr),
      H = (c.height = innerHeight * dpr);
    const ctx = c.getContext('2d');
    const cols = ['#d9a22b', '#2440a0', '#14946c', '#e2512f', '#f0bf4c', '#6f8cff'];
    const n = Math.round(110 * power);
    // Two party poppers from the lower corners: the burst flies up the sides and over the top, and is gone
    // before it sits on what you are reading.
    const parts = Array.from({ length: n }, (_, i) => {
      const side = i % 2 ? 1 : -1;
      return {
        x: side > 0 ? W * 0.02 : W * 0.98,
        y: H * 0.92,
        vx: side * (4 + Math.random() * 9) * dpr * Math.min(1.6, W / dpr / 400),
        vy: (-Math.random() * 14 - 14) * dpr * Math.min(1.25, H / dpr / 760),
        r: (3 + Math.random() * 5) * dpr,
        a: Math.random() * 6,
        va: (Math.random() - 0.5) * 0.4,
        c: cols[(Math.random() * cols.length) | 0],
        s: Math.random() < 0.35,
      };
    });
    const t0 = performance.now();
    // With a bottom sheet open (a celebration opens right after its confetti), the canvas moves into that sheet's
    // layer, between the scrim and the sheet: over the scrim in full colour, falling around the sheet, never over its
    // header, ✕, title, words or buttons (a moved canvas keeps its drawing)
    const seat = () => {
      const wraps = document.querySelectorAll('#layers > .sheet-wrap:not(.side):not(.top)');
      const wrap = wraps[wraps.length - 1];
      const sheet = wrap && wrap.querySelector(':scope > .sheet');
      if (sheet && c.parentNode !== wrap) wrap.insertBefore(c, sheet);
    };
    const step = (t) => {
      const el = t - t0;
      if (c.parentNode === document.body) seat();
      ctx.clearRect(0, 0, W, H);
      for (const p of parts) {
        p.vy += 0.42 * dpr;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.a += p.va;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        ctx.globalAlpha = Math.max(0, 1 - el / 2000);
        ctx.fillStyle = p.c;
        if (p.s) {
          ctx.beginPath();
          for (let k = 0; k < 8; k++) {
            const ang = (k * Math.PI) / 4;
            const rr = k % 2 ? p.r * 0.55 : p.r;
            ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
          }
          ctx.fill();
        } else ctx.fillRect(-p.r, -p.r / 2.5, p.r * 2, p.r / 1.25);
        ctx.restore();
      }
      if (el < 2000) requestAnimationFrame(step);
      else c.remove();
    };
    requestAnimationFrame(step);
  };

  let actx = null;
  /* A light buzz on the phone for moments that matter (Settings → «اهتزاز خفيف»). Every vibration in the app goes
     through here, so the switch stops them all; kind: 'ok' | 'soft' | 'big', or milliseconds / a pattern. */
  U.buzz = (kind = 'ok') => {
    if (U.store.get('haptics', true) === false || !navigator.vibrate) return;
    try {
      navigator.vibrate(typeof kind === 'number' || Array.isArray(kind) ? kind : kind === 'big' ? [18, 60, 28] : kind === 'soft' ? 10 : 16);
    } catch (e) {}
  };
  U.chime = (kind = 'ok') => {
    U.buzz(kind);
    if (!U.store.get('sound', true)) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const notes = kind === 'big' ? [523.25, 659.25, 783.99, 1046.5] : kind === 'soft' ? [659.25] : [659.25, 987.77];
      notes.forEach((f, i) => {
        const o = actx.createOscillator();
        const g = actx.createGain();
        o.type = 'triangle';
        o.frequency.value = f;
        const t = actx.currentTime + i * 0.09;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
        o.connect(g).connect(actx.destination);
        o.start(t);
        o.stop(t + 0.5);
      });
    } catch (e) {}
  };

  U.copy = async (text, el) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (e) {
      if (el) {
        const r = document.createRange();
        r.selectNodeContents(el);
        const s = getSelection();
        s.removeAllRanges();
        s.addRange(r);
      }
      return false;
    }
  };
})();
