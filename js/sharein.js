/* notes73 ws-share: a PDF shared to the app from another one («Share» in Telegram, WhatsApp, Files…) or opened with it.
   Where it comes from:
     - the APK: IncomingPlugin.java («Incoming»): the file copied into the app's cache, {id, name, size, path}; the bytes
       are read through Capacitor.convertFileSrc(path) as a Blob (never base64 over the bridge), then release({id});
     - the installed web app: the manifest's share_target POSTs the file to the service worker, which keeps it in the
       Cache Storage box `naqra-share` and opens `./?share=<id>`.
   What waits is described in U.store `shareIn` ({src, id, name, size, path?, at}), so it outlives a reload (sign-in,
   «بدّل») and, for a day, the app being closed. Once signed in with the circle loaded, the sheet asks:
   «ليا لوحدي» (V.addPrivateBook) or «للحلقة» (V.addBook). With no circle add permission it goes
   straight to private add. Closing the choice sheet drops the file. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, P } = A;
  const esc = U.esc;
  const icon = (n, c) => U.icon(n, c);
  const SI = (A.ShareIn = {});
  const KEY = 'shareIn';
  const CACHE = 'naqra-share'; // the worker's box (sw.js); never one of its versioned `naqra-sawa-*` caches
  const KEEP_MS = 24 * 3600e3;

  const plug = () => (P.native ? P.plugin('Incoming') : null);
  // an APK from before this build has no such plugin: nothing to listen to
  const hasPlug = () => {
    const C = window.Capacitor;
    if (!P.native || !C) return false;
    if (C.Plugins && C.Plugins.Incoming) return true;
    return !!(C.isPluginAvailable && C.isPluginAvailable('Incoming'));
  };
  const pwa = () => !P.native && typeof caches !== 'undefined';

  let busyToast = 0;
  let asking = null; // the sheet open now
  const handled = new Set(); // ids asked about in this session (the event and take() can both bring one)

  const cur = () => {
    const w = U.store.get(KEY, null);
    if (!w || !w.id) return null;
    if (Date.now() - (+w.at || 0) > KEEP_MS) {
      release(w);
      U.store.del ? U.store.del(KEY) : U.store.set(KEY, null);
      return null;
    }
    return w;
  };
  const forget = () => (U.store.del ? U.store.del(KEY) : U.store.set(KEY, null));

  function release(w) {
    if (!w) return;
    if (w.src === 'apk') {
      const p = plug();
      if (p && p.release) Promise.resolve(p.release({ id: w.id })).catch(() => {});
    } else if (w.src === 'pwa' && pwa()) caches.open(CACHE).then((c) => c.delete(w.key)).catch(() => {});
  }
  /* Release a cancelled share or one handed to an add form. */
  SI.drop = () => {
    const w = U.store.get(KEY, null);
    if (w) release(w);
    forget();
    if (asking) {
      asking.onClose = null;
      asking.close();
      asking = null;
    }
  };

  const errWords = (e) =>
    e === 'too_big' ? L('الملف ده كبير قوي على التطبيق.', 'This file is too big for the app.', 'هذا الملف كبير جدًّا على التطبيق.')
      : e === 'space' ? L('مفيش مساحة كفاية على الموبايل للملف ده.', 'Not enough space on the phone for this file.', 'لا توجد مساحة كافية على الهاتف لهذا الملف.')
        : L('مقدرتش أفتح الملف ده. جرّب تبعته تاني.', "Couldn't open this file. Try sending it again.", 'تعذّر فتح هذا الملف. حاول إرساله مرة أخرى.');

  /* Something arrived: keep it (a newer one replaces an older one), then ask when the app is ready. */
  function arrive(w) {
    if (!w || !w.id || handled.has(w.id)) return;
    if (w.error) {
      handled.add(w.id);
      release(w);
      return U.toast(errWords(w.error), 'warn');
    }
    const old = U.store.get(KEY, null);
    if (old && old.id !== w.id) SI.drop();
    U.store.set(KEY, Object.assign({}, w, { at: +w.at || Date.now() }));
    SI.check();
  }
  const fromApk = (f) => f && Object.assign({ src: 'apk' }, f.error ? { id: f.id, error: f.error } : { id: f.id, name: f.name || 'book.pdf', size: +f.size || 0, path: f.path, at: f.at });

  /* Ready to ask: signed in, in a circle, its books loaded. */
  const ready = () => S.phase === 'ready' && S.loaded && S.loaded.books && D.joined && D.joined();
  let signHint = 0;
  SI.check = () => {
    const w = cur();
    if (!w || handled.has(w.id) || (asking && !asking.closed)) return;
    if (!ready()) {
      // the sign-in screen (or a circle still to join): say once that the book waits
      if (!S.me && !signHint && document.querySelector('#auth-email, #auth-code, .auth')) {
        signHint = 1;
        U.toast(L('سجّل دخولك الأول، والكتاب هيستناك.', 'Sign in first; the book will wait for you.', 'سجّل دخولك أولًا، والكتاب سينتظرك.'));
      }
      return;
    }
    handled.add(w.id);
    if (A.R.isOpen()) A.R.close();
    while (V.sheets && V.sheets.length) V.sheets[V.sheets.length - 1].close();
    SI.ask(w);
  };

  /* Fetch once per share, shared by the thumbnail and the add form. */
  SI.file = async (w) => {
    let blob = null;
    if (w.src === 'apk') {
      const C = window.Capacitor;
      const url = C && C.convertFileSrc ? C.convertFileSrc(w.path) : w.path;
      const r = await fetch(url);
      if (!r.ok) throw new Error('gone');
      blob = await r.blob();
    } else if (w.src === 'pwa') {
      const r = await (await caches.open(CACHE)).match(w.key);
      if (!r) throw new Error('gone');
      blob = await r.blob();
    } else if (w.src === 'test' && SI._testBlob) blob = SI._testBlob(w);
    if (!blob || !blob.size) throw new Error('empty');
    return new File([blob], w.name || 'book.pdf', { type: 'application/pdf' });
  };

  const sizeWords = (n) => {
    const mb = n / 1048576;
    if (!n) return '';
    if (mb < 1) return L(`${L.num(Math.max(1, Math.round(n / 1024)))} كيلو`, `${Math.max(1, Math.round(n / 1024))} KB`, `${L.num(Math.max(1, Math.round(n / 1024)))} كيلوبايت`);
    const v = mb < 10 ? Math.round(mb * 10) / 10 : Math.round(mb);
    return L(`${L.num(v)} ميجا`, `${v} MB`, `${L.num(v)} ميغابايت`);
  };
  const titleOf = (w) => (V._cleanFileName ? V._cleanFileName(w.name) : String(w.name || '').replace(/\.pdf$/i, '')) || L('كتاب', 'Book', 'كتاب');

  /* Show the first page without measuring the rest of the book. Keep the file glyph for
     large or unreadable PDFs. A preview must never hold up the choice or the add form. */
  async function preview(api, read) {
    let pdf;
    try {
      const file = await read();
      if (api.closed) return;
      pdf = await A.R.openPdf(new Uint8Array(await file.arrayBuffer()));
      if (api.closed) return;
      const page = await pdf.getPage(1);
      const { width, height } = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: Math.min(128 / width, 192 / height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      if (!api.closed) api.el.querySelector('.si-cover').replaceChildren(canvas);
    } catch (e) {
      // The add form handles invalid / encrypted files.
    } finally {
      if (pdf) pdf.destroy().catch(() => {});
    }
  }

  /* Pick a destination, then Continue to its add form. Saving stays in that form. */
  SI.ask = (w) => {
    const readOnly = () => U.toast(L('مقدرش أضيف كتب دلوقتي.', "Can't add books right now.", 'لا يمكن إضافة كتب الآن.'), 'warn');
    if (!D.canWrite()) {
      SI.drop();
      return readOnly();
    }
    let api, pending;
    const read = () => (pending ||= SI.file(w));
    const add = async (to) => {
      if (api) {
        if (api.closed || api.body.hasAttribute('aria-busy')) return;
        api.body.setAttribute('aria-busy', 'true');
        for (const b of api.body.querySelectorAll('button')) b.disabled = true;
      }
      const file = await read().catch(() => null);
      // A close or a newer share during the fetch wins, including on the direct private path.
      if (api?.closed || cur()?.id !== w.id) return;
      SI.drop();
      if (!file) return U.toast(errWords(), 'warn');
      // Permissions may have changed while the chooser was open or the PDF was loading.
      if (!D.canWrite()) return readOnly();
      if (to === 'circle' && V.canAddBook()) V.addBook({ file });
      else V.addPrivateBook({ file });
    };
    if (!V.canAddBook()) return add('mine');

    const cname = A.CIRCLE?.name || S.circle?.name;
    const circle = A.CIRCLES?.length > 1 && cname ? `<span class="si-name">⁨${esc(cname)}⁩</span>` : '';
    const tile = (to, glyph, label) => `<button type="button" class="si-pick" data-si-pick="${to}">${icon(glyph)}${label}${icon('check', 'si-check')}</button>`;
    api = V.sheet({
      cls: 'si',
      title: `<span class="si-cover" aria-hidden="true">${icon('file')}</span>
        <span class="si-file"><bdi dir="auto">${esc(titleOf(w))}</bdi>
          <small><bdi>PDF</bdi>${w.size ? ` · ${sizeWords(w.size)}` : ''}</small></span>`,
      html: `${tile('mine', 'lock', L('ليا لوحدي', 'Just for me', 'لي وحدي'))}
        ${tile('circle', 'users', L('للحلقة', 'For the circle', 'للحلقة') + circle)}
        <button type="button" class="btn big full" data-si-continue>${L('كمّل', 'Continue', 'تابِع')}</button>`,
    });
    asking = api;
    api.onClose = SI.drop; // ✕, back, backdrop or swipe
    const tiles = api.body.querySelectorAll('[data-si-pick]');
    let picked;
    const pick = (to) => {
      picked = to;
      for (const button of tiles) button.setAttribute('aria-pressed', button.dataset.siPick === to);
    };
    pick(U.store.get('shareInPick', 'mine') === 'circle' ? 'circle' : 'mine');
    for (const button of tiles) button.onclick = () => {
      pick(button.dataset.siPick);
      U.store.set('shareInPick', picked);
    };
    api.body.querySelector('[data-si-continue]').onclick = () => add(picked);
    if (w.size > 0 && w.size <= 8 * 1024 * 1024) preview(api, read);
    return api;
  };

  /* ---------- where files come from ---------- */
  async function fromPlugin() {
    const p = plug();
    if (!p || !p.take) return;
    try {
      const r = await p.take();
      if (r && r.file) arrive(fromApk(r.file));
      else if (r && r.busy && !busyToast) {
        busyToast = 1; // a big file is still being copied: its "shared" event brings it
        U.toast(L('بجهّز الملف…', 'Getting the file ready…', 'أجهّز الملف…'));
      }
    } catch (e) {}
  }
  async function fromWorker() {
    if (!pwa()) return;
    const q = new URLSearchParams(location.search);
    const id = q.get('share');
    if (id != null) {
      // the address the worker opened: tidy it (a reload must not ask again), keep the hash route
      q.delete('share');
      const s = q.toString();
      try {
        history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash);
      } catch (e) {}
      if (id === '0') return U.toast(L('مقدرتش أفتح الملف ده. جرّب تبعته تاني.', "Couldn't open this file. Try sending it again.", 'تعذّر فتح هذا الملف. حاول إرساله مرة أخرى.'), 'warn');
    }
    try {
      const c = await caches.open(CACHE);
      const keys = await c.keys();
      if (!keys.length) return;
      // the newest one; older ones go
      let best = null;
      for (const k of keys) {
        const r = await c.match(k);
        const at = +((r && r.headers.get('X-At')) || 0);
        if (!best || at > best.at) best = { k, r, at };
      }
      for (const k of keys) if (k !== best.k) c.delete(k).catch(() => {});
      const wid = best.k.url.split('/').pop();
      if (handled.has(wid)) return;
      const w = cur();
      if (w && w.id === wid) return SI.check(); // already waiting (a reload)
      let name = 'book.pdf';
      try {
        name = decodeURIComponent(best.r.headers.get('X-Name') || '') || name;
      } catch (e) {}
      arrive({ src: 'pwa', id: wid, key: best.k.url, name, size: +(best.r.headers.get('X-Size') || 0), at: best.at || Date.now() });
    } catch (e) {}
  }

  SI.boot = () => {
    const p = hasPlug() && plug();
    if (p && p.addListener) Promise.resolve(p.addListener('shared', (f) => arrive(fromApk(f)))).catch(() => {});
    if (p) fromPlugin();
    fromWorker();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      if (p) fromPlugin();
      SI.check();
    });
    if (V.after) V.after.push(() => SI.check());
    SI.check();
  };
  // for tests: what a share would hand the app, without Android or a worker
  SI._arrive = arrive;
  SI._state = () => ({ waiting: U.store.get(KEY, null), asking: !!(asking && !asking.closed) });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => SI.boot());
  else setTimeout(() => SI.boot(), 0);
})();
