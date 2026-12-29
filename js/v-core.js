/* Views: shell, routing, HUD, sheets, menus, celebrations and shared widgets. */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const S = A.S;
  const D = A.D;
  const G = A.G;
  const V = (A.V = { screens: {}, state: { route: 'home', opts: {} }, sheets: [] });
  const esc = U.esc;
  const icon = U.icon;

  /* ---------- numbers that carry a sign or a Latin unit ----------
     «+٢٠ XP», «−٤٦»: kept in a left-to-right island (Unicode isolates, so it works in text, titles and HTML alike);
     without it Arabic lines show «XP ٢٠+» and «٤٦−». */
  L.xp = (n, sign = '+') => `\u2066${sign}${L.num(n)} XP\u2069`;
  L.signed = (n) => `\u2066${n < 0 ? '−' : '+'}${L.num(Math.abs(n))}\u2069`;

  /* ---------- small widgets ---------- */
  V.star = (content = '', cls = '') => `<span class="star8 ${cls}">${content ? `<b>${content}</b>` : ''}</span>`;
  V.bar = (f, cls = '') => `<span class="bar ${cls}"><i style="width:${Math.round(U.clamp(f, 0, 1) * 100)}%"></i></span>`;
  V.ring = (f, inner = '', cls = '', size = 64) => {
    const r = 42, c = 2 * Math.PI * r;
    const off = c * (1 - U.clamp(f, 0, 1));
    return `<span class="ring ${cls}" style="--s:${size}px"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="rg-bg" cx="50" cy="50" r="${r}"/><circle class="rg-fg" cx="50" cy="50" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"/></svg><span class="rg-in">${inner}</span></span>`;
  };
  V.stars = (n, editable = false, id = '') => {
    let h = `<span class="stars${editable ? ' edit' : ''}" ${id ? `id="${id}"` : ''} data-v="${n || 0}" role="${editable ? 'radiogroup' : 'img'}" aria-label="${L.of(n || 0, 5)}">`;
    for (let i = 1; i <= 5; i++) h += editable ? `<button type="button" class="st${i <= n ? ' on' : ''}" data-star="${i}" aria-label="${L.num(i)}">★</button>` : `<i class="st${i <= n ? ' on' : i - 0.5 <= n ? ' half' : ''}">★</i>`;
    return h + '</span>';
  };
  V.cover = (book, cls = '') => {
    if (book.cover) return `<span class="cover ${cls}"><img src="${esc(book.cover)}" alt=""></span>`;
    return V.genCover(book.title, book.author, cls);
  };
  V.genCover = (title, author, cls = '') => {
    const [bg, fg] = U.spineOf(title);
    return `<span class="cover gen ${cls}" style="--bg:${bg};--fg:${fg}"><span class="gc-star"></span><b dir="auto">${esc(title)}</b>${author ? `<small dir="auto">${esc(author)}</small>` : ''}</span>`;
  };
  /* «الغلاف كبير» (round 37, the owner: "when I tap the book's thumbnail picture it gets bigger"): a cover with no
     tap of its own (the book page's small cover, the notebook's book, a shelf book's sheet) becomes a button that
     opens it as big as fits over a dim layer. A tap anywhere, Esc, back or the 44px «×» closes it. Covers whose tap
     already goes somewhere (Today, «كتبنا», the tabs, the shelf) keep it. */
  V.coverTap = (html, title = '') =>
    `<button type="button" class="cv-tap" data-act="cover-big" aria-label="${esc(L('كبّر الغلاف', 'Show the cover large', 'كبّر الغلاف') + (title ? ` — ${title}` : ''))}">${html}</button>`;
  V.coverBig = (src) => {
    if (!src) return null;
    const c = src.cloneNode(true);
    c.classList.remove('xs', 'sm', 'md', 'lg', 'bp', 'hero');
    c.classList.add('big');
    const wrap = document.createElement('div');
    wrap.className = 'cv-big';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', L('الغلاف', 'The cover', 'الغلاف'));
    wrap.innerHTML = `<button type="button" class="cv-x" aria-label="${L('قفل', 'Close', 'إغلاق')}">${icon('close')}</button><div class="cv-fig"></div>`;
    wrap.querySelector('.cv-fig').appendChild(c);
    document.getElementById('layers').appendChild(wrap);
    const prevFocus = document.activeElement;
    const api = { el: wrap, closed: false };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      api.close();
    };
    api.hist = V.histPush('cover');
    api.close = () => {
      if (api.closed) return;
      api.closed = true;
      V.histDrop(api.hist);
      document.removeEventListener('keydown', onKey, true);
      wrap.classList.remove('in');
      V.sheets = V.sheets.filter((x) => x !== api);
      setTimeout(() => wrap.remove(), 200);
      if (prevFocus && prevFocus.focus) try { prevFocus.focus({ preventScroll: true }); } catch (e) {}
    };
    const openedAt = Date.now();
    // a tap anywhere closes it (a late "ghost" click from the tap that opened it does nothing)
    wrap.addEventListener('click', (e) => {
      if (Date.now() - openedAt < 350 && !e.target.closest('.cv-x')) return;
      api.close();
    });
    document.addEventListener('keydown', onKey, true);
    V.sheets.push(api);
    requestAnimationFrame(() => wrap.classList.add('in'));
    setTimeout(() => !api.closed && wrap.querySelector('.cv-x').focus({ preventScroll: true }), 60);
    return api;
  };
  V.kindLabel = (k) =>
    ({ hl: L('تظليل', 'Highlight'), note: L('ملاحظة', 'Note'), q: L('سؤال', 'Question'), quote: L('اقتباس', 'Quote'), take: L('خلاصة', 'Takeaway'), ink: L('خط إيد', 'Handwriting', 'خط اليد'), pic: L('صور', 'Pictures', 'صور') })[k] || L('ملاحظة', 'Note'); // ink: «قلم» shared with the circle (the news); pic: pictures (R3)
  V.empty = (title, text, action = '') =>
    `<div class="empty"><span class="star8 faint"></span><b>${title}</b>${text ? `<p>${text}</p>` : ''}${action}</div>`;

  /* ---------- routing ---------- */
  const ROUTES = ['home', 'books', 'shelf', 'circle', 'me', 'settings'];
  /* Extension points, so a feature can live in a file of its own:
     V.addRoute('quotes', 'me')            a screen (V.screens.quotes) that lights its parent («أنا»: the top bar's
                                           picture and name, not a tab since ui-text r3);
     V.addSection('me', {order, render})   a block on a screen: render(ctx) returns HTML ('' to skip);
     V.addMenu('shelf', (ctx) => item)     an entry in a ⋯ menu ({ic, t, fn} or null). */
  V.routes = ROUTES;
  V.navParent = {};
  V.addRoute = (name, parent) => {
    if (!ROUTES.includes(name)) ROUTES.push(name);
    if (parent) V.navParent[name] = parent;
  };
  const sections = {};
  V.addSection = (where, sec) => (sections[where] = sections[where] || []).push(Object.assign({ order: 50 }, sec));
  V.sections = (where, ctx) =>
    (sections[where] || [])
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((s) => {
        try {
          return s.render(ctx) || '';
        } catch (e) {
          console.error(where, e);
          return '';
        }
      })
      .join('');
  const menus = {};
  V.addMenu = (where, fn) => (menus[where] = menus[where] || []).push(fn);
  /* «اليوم»  is always the simple one (the owner's pick, 2026-11-02): the portion, who is where in it and today's
     quests, and nothing that suggests other books («اختارلي كتاب», «تحدياتي» are gone too). */
  V.simple = () => true;
  V.menuItems = (where, ctx) => (menus[where] || []).map((fn) => fn(ctx)).filter(Boolean);
  /* Avatar marks people can pick (onboarding shows the first 16; Settings shows all). */
  V.EMOJI = [
    '📚', '🦉', '🌙', '🌿', '☕', '🐢', '🦊', '⭐',
    '🐱', '🐶', '🐼', '🦁', '🐰', '🐧', '🦋', '🌸',
    '🐨', '🐯', '🐻', '🐝', '🐬', '🐳', '🦄', '🐪',
    '☀️', '🌻', '🌵', '🍀', '🌊', '🔥', '🌈', '🏔️',
    '📖', '✏️', '🍵', '🎨', '🎧', '🚀', '💡', '🧩',
  ];
  /* Hints and messages of two sentences or more: one sentence per line. Every hint, empty state, sheet intro,
     error line and toast that lands in the page is looked at (whatever drew it); text people wrote (dir=auto)
     is left as it is. */
  const LINE_SEL = 'p.muted, p.lead, p.hi-sub, p.warn-t, .err-t, p.feed-none, p.rc-behind, .empty p, .celeb p, .ro-note p, .my-empty p, small.muted, .sh-body > p, .toast > span, p.rd-onlyme, p.nc-lock, p.wm-few, ul.hints li, .bd-tip, .banner span, .goal-sub, .hint-l';
  const BREAK = /([.!؟?])\s+(?=[\p{L}«(])|\s+—\s+(?=[\p{L}«(])/gu;
  const splitLines = (el) => {
    if (el.closest('[dir="auto"], [contenteditable], .no-lines')) return;
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const todo = [];
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (n.parentElement && n.parentElement.closest('[dir="auto"], button, a, .chip, .nv-b')) continue;
      BREAK.lastIndex = 0;
      if (BREAK.test(n.data)) todo.push(n);
    }
    // a sentence that ends in one piece of the line and the next that starts in another («<b>…!</b> لو …»)
    const ends = (t) => /[.!؟?]\s*$/.test(t || '');
    const starts = (t) => /^\s*[\p{L}«(]/u.test(t || '');
    for (const n of [...el.childNodes]) {
      if (n.nodeType !== 3) continue;
      const prev = n.previousSibling, next = n.nextSibling;
      if (prev && prev.nodeType === 1 && /^\s+/.test(n.data) && ends(prev.textContent) && starts(n.data)) {
        n.data = n.data.replace(/^\s+/, '');
        n.before(document.createElement('br'));
      }
      if (next && next.nodeType === 1 && next.tagName !== 'BR' && /[.!؟?]\s+$/.test(n.data) && starts(next.textContent)) {
        n.data = n.data.replace(/\s+$/, '');
        n.after(document.createElement('br'));
      }
    }
    for (const n of todo) {
      if (!n.isConnected) continue;
      const parts = [];
      let last = 0;
      n.data.replace(BREAK, (m, punct, i) => {
        // not after «e.g.», «i.e.» and the like
        if (punct === '.' && /\b(e\.g|i\.e|etc|vs|p|pp)$/i.test(n.data.slice(Math.max(0, i - 4), i))) return m;
        parts.push(n.data.slice(last, i) + (punct || ''));
        last = i + m.length;
        return m;
      });
      if (!parts.length) continue;
      parts.push(n.data.slice(last));
      const f = document.createDocumentFragment();
      parts.forEach((t, k) => {
        if (k) f.appendChild(document.createElement('br'));
        f.appendChild(document.createTextNode(t));
      });
      n.replaceWith(f);
    }
  };
  V.splitLines = (root) => {
    if (!root || root.nodeType !== 1 || root instanceof SVGElement) return;
    if (root.matches(LINE_SEL)) splitLines(root);
    root.querySelectorAll(LINE_SEL).forEach(splitLines);
  };
  if (window.MutationObserver) {
    new MutationObserver((recs) => {
      for (const r of recs) {
        if (r.target.nodeType === 1 && r.target.matches && r.target.matches(LINE_SEL)) splitLines(r.target);
        for (const n of r.addedNodes) if (n.nodeType === 1 && !(n instanceof SVGElement) && !n.closest('.pg, .lot')) V.splitLines(n);
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  /* Where back goes: the screens you came through (not just «اليوم»). */
  V.trail = [];
  /* The usage counter's key for the part of a screen shown (usage.js): the circle's tab, a book page's tab (an old
     «talk» / «people» tab shows the portions), a settings page, a shelf's tab. '' = none. */
  const subView = (route, o) => {
    if (route === 'circle') return 'ci.' + (['news', 'chat', 'board', 'members'].includes(o.seg) ? o.seg : 'news');
    if (/^book-/.test(route)) return 'bk.' + (o.tab === 'notes' || o.tab === 'pics' ? o.tab : 'plan');
    if (route === 'settings') return o.g === 'guide' ? 'help.open' : o.g ? 'set.' + o.g : '';
    if (route === 'shelf') return 'sh.' + (['read', 'reading', 'want', 'dnf'].includes(o.st) ? o.st : 'read');
    return '';
  };
  V.subView = subView;
  V.go = (route, opts = {}, back) => {
    ptrReset();
    // an old way to a screen that moved (the book page's chat → «المجلس», majlis.js) goes to its new place
    if (V.routeFix && V.routeFix(route, opts)) return;
    const prev = V.state;
    if (!back && prev && prev.route && (prev.route !== route || JSON.stringify(prev.opts || {}) !== JSON.stringify(opts))) {
      V.trail.push(prev);
      if (V.trail.length > 30) V.trail.shift();
    }
    V.state = { route, opts };
    // the usage counter (usage.js): a main screen reached by moving to it (not back, not a re-draw); the notebook
    if (!back && A.Use && (!prev || prev.route !== route)) A.Use.hit(route === 'quotes' ? 'nb.open' : 'go.' + route);
    // … and the part of it shown (a circle or book tab, a settings page, a shelf tab), when that changes
    const part = subView(route, opts);
    if (!back && A.Use && part && (!prev || prev.route !== route || subView(prev.route, prev.opts || {}) !== part)) A.Use.hit(part);
    setHash('#' + route);
    V.render(true);
    const sc = document.getElementById('screen');
    if (sc) {
      sc.scrollTop = 0;
      // the new screen eases in (a little from below; going back, a little from above)
      sc.classList.remove('enter', 'enter-back');
      void sc.offsetWidth;
      sc.classList.add(back ? 'enter-back' : 'enter');
    }
    window.scrollTo(0, 0);
  };
  /* One step back: the top sheet, then inside the book, the book, then the screen before. false = nothing left. */
  V.back = () => {
    if (V.sheets.length) return V.sheets[V.sheets.length - 1].close(), true;
    if (A.R.isOpen()) return A.R.back() || A.R.close(), true;
    const prev = V.trail.pop();
    if (prev) return V.go(prev.route, prev.opts, true), true;
    if (V.state.route !== 'home') return V.go('home', {}, true), true;
    return false;
  };
  /* A «‹ back» pill that names the screen it goes back to (back-where, 2026-12-10): the last screen in V.trail that is
     not this one (the same route and person: a book page's own tabs are skipped), at its options (a tab, a segment),
     the way back does. Nothing known before it (a link, an invite, a fresh start on this route): the fixed screen
     `fall`, as before. */
  const sameScreen = (t, cur) => t.route === cur.route && (t.opts || {}).uid === (cur.opts || {}).uid;
  const backIndex = () => {
    for (let i = V.trail.length - 1; i >= 0; i--) if (!sameScreen(V.trail[i], V.state)) return i;
    return -1;
  };
  V.screenName = (st) => {
    const r = st.route || '';
    const uid = (st.opts || {}).uid;
    if (r === 'me' && uid && uid !== S.me) return D.name(uid);
    if (r.startsWith('book-')) {
      const b = D.book(r.slice(5)); // a private book too
      if (b) return b.title;
    }
    return (
      {
        home: L('اليوم', 'Today'),
        books: L('كتبنا', 'Our books'),
        circle: L('الحلقة', 'Circle'),
        shelf: L('مكتبتي', 'My shelf'),
        me: L('أنا', 'Me'),
        settings: L('الإعدادات', 'Settings', 'الإعدادات'),
        quotes: L('الدفتر', 'Notebook', 'الدفتر'),
      }[r] || L('رجوع', 'Back') // a screen with no name of its own (a book that is gone)
    );
  };
  // asBack: the fixed screen is reached as a step back (the notebook's «أنا»), not as a new screen (the book's «كتبنا»)
  V.backPill = (fall, asBack) => {
    const i = backIndex();
    const name = V.screenName(i >= 0 ? V.trail[i] : { route: fall, opts: {} });
    return `<button class="back" data-act="back-to" data-fall="${fall}"${asBack ? ' data-fb="1"' : ''}>${icon('back', 'flip')}<span dir="auto">${esc(name)}</span></button>`;
  };
  V.backTo = (fall, asBack) => {
    const i = backIndex();
    if (i < 0) return V.go(fall, {}, !!asBack);
    const t = V.trail[i];
    V.trail.length = i;
    V.go(t.route, t.opts, true);
  };
  /* In the browser (not the app), the phone's back gesture moves through history: give each sheet and the open
     book a history step of its own, so back closes them instead of leaving the screen. */
  const native = () => !!(A.P && A.P.native);
  let popsToIgnore = 0;
  let hashAfterPop = null;
  // A sheet that just closed is still stepping back in history; a new hash set now would be undone by that
  // step, so it waits until the step is done.
  function setHash(h) {
    if (popsToIgnore) return void (hashAfterPop = h);
    if (location.hash !== h) {
      V._silentHash = true;
      location.hash = h;
    }
  }
  V.histPush = (kind) => {
    if (native()) return null;
    const id = kind + ':' + Date.now() + Math.random().toString(36).slice(2, 6);
    try {
      history.pushState({ qs: id }, '');
    } catch (e) {
      return null;
    }
    return id;
  };
  V.histDrop = (id) => {
    if (id && history.state && history.state.qs === id) {
      popsToIgnore++;
      history.back();
    }
  };
  window.addEventListener('popstate', () => {
    if (popsToIgnore) {
      popsToIgnore--;
      if (!popsToIgnore && hashAfterPop) {
        const h = hashAfterPop;
        hashAfterPop = null;
        setHash(h);
      }
      return;
    }
    const top = V.sheets[V.sheets.length - 1];
    // still on the top sheet's own step (Chrome fires this for a download started by a tap): not a step back
    if (top && top.hist && history.state && history.state.qs === top.hist) return;
    if (top && top.hist) {
      top.hist = null; // this step is already gone
      return top.close();
    }
    if (A.R.isOpen() && A.R.hist) {
      if (A.R.back()) return void (A.R.hist = V.histPush('reader'));
      A.R.hist = null;
      A.R.close();
    }
  });
  V.fromHash = () => {
    const h = (location.hash || '').slice(1);
    if (!h) return;
    if (ROUTES.includes(h) || /^book-[a-z0-9-]+$/.test(h)) V.state = { route: h, opts: V.state.route === h ? V.state.opts : {} };
  };

  /* ---------- rendering that keeps inputs (the morph below leaves them alone) and lists kept at their bottom ---------- */
  function keepScrolls(root) {
    const scrolls = {};
    // data-keep-scroll="top" (a note's replies): a list resting at its very top stays there (it was pulled to its end
    // when it overflowed by under 30px)
    for (const el of root.querySelectorAll('[data-keep-scroll][id]')) scrolls[el.id] = { atBottom: el.scrollTop + el.clientHeight >= el.scrollHeight - 30 && !(el.dataset.keepScroll === 'top' && el.scrollTop === 0 && el.scrollHeight > el.clientHeight + 1) };
    return { scrolls };
  }
  /* Minimal DOM morph: update only what changed, so focus, scroll, images and animations survive live updates. */
  const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-key') || n.id || '' : '');
  const same = (a, b) => a.nodeType === b.nodeType && (a.nodeType !== 1 || (a.tagName === b.tagName && keyOf(a) === keyOf(b)));
  function morphAttrs(a, b) {
    // notes64 A2: a textarea keeps its style (the height the box grew to, V.growTa); a redraw used to drop it
    for (const at of Array.from(a.attributes)) if (!b.hasAttribute(at.name) && !at.name.startsWith('data-rt') && !(at.name === 'style' && a.tagName === 'TEXTAREA')) a.removeAttribute(at.name);
    for (const at of Array.from(b.attributes)) if (a.getAttribute(at.name) !== at.value) a.setAttribute(at.name, at.value);
    if (a.tagName === 'INPUT' && document.activeElement !== a) {
      if (a.type === 'checkbox' || a.type === 'radio') a.checked = b.hasAttribute('checked');
      else if (b.hasAttribute('value') && a.value !== b.getAttribute('value')) a.value = b.getAttribute('value');
    }
  }
  function morphKids(a, b) {
    const kids = Array.from(b.childNodes);
    let cur = a.firstChild;
    for (const k of kids) {
      if (cur && same(cur, k)) {
        morphNode(cur, k);
        cur = cur.nextSibling;
        continue;
      }
      const key = keyOf(k);
      let found = null;
      if (key) for (let n = cur; n; n = n.nextSibling) if (same(n, k)) { found = n; break; }
      if (found) {
        // the focused box with only unkeyed nodes before it (a tile that went, e.g. 🎙 when a message loses its book):
        // drop those rather than move the box, since moving it blurs it and the rest of what is being typed is lost
        let plain = found.contains(document.activeElement);
        for (let n = cur; n !== found; n = n.nextSibling) if (keyOf(n)) { plain = false; break; }
        if (plain) {
          while (cur !== found) {
            const nx = cur.nextSibling;
            a.removeChild(cur);
            cur = nx;
          }
          morphNode(found, k);
          cur = found.nextSibling;
          continue;
        }
        a.insertBefore(found, cur);
        morphNode(found, k);
      } else a.insertBefore(k, cur);
    }
    while (cur) {
      const nx = cur.nextSibling;
      a.removeChild(cur);
      cur = nx;
    }
  }
  function morphNode(a, b) {
    if (a.nodeType !== 1) {
      if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
      return;
    }
    if (b.hasAttribute('data-keep-notes')) return; // Only messages changed. Keep the mounted list and filters.
    morphAttrs(a, b);
    if (a.tagName === 'TEXTAREA') return;
    if (a.hasAttribute('data-rt-skip')) return;
    morphKids(a, b);
  }
  V.patch = (root, html) => {
    const k = keepScrolls(root);
    if (!root.firstChild) {
      root.innerHTML = html;
      return;
    }
    const t = document.createElement('template');
    t.innerHTML = html;
    morphKids(root, t.content);
    for (const [id, x] of Object.entries(k.scrolls)) {
      const el = root.querySelector('#' + CSS.escape(id));
      // As in fitList, let a quote jump leave the bottom even if a live update redraws before the first scroll frame.
      if (el && x.atBottom && !(el._jumpAt > Date.now() - 1000)) el.scrollTop = el.scrollHeight;
    }
  };

  /* How often the screen was drawn (tests, speed checks): `screen` every whole draw, `home` those of «اليوم», `msgs`
     the light updates for messages only, `ticks` the minute's time updates. */
  V.renders = { screen: 0, home: 0, msgs: 0, ticks: 0 };
  /* The bell's count alone (as hud() draws it). The bar's saved html is dropped, so its next draw writes it whole. */
  function hudBell() {
    const el = document.getElementById('hud');
    const b = el && el.querySelector('.hud-bell');
    if (!b || !V.inboxUnread) return hud();
    const unread = V.inboxUnread();
    const want = unread ? L.num(Math.min(unread, 99)) : '';
    const i = b.querySelector('.nv-b');
    if ((i ? i.textContent : '') === want) return;
    if (!want) i.remove();
    else if (i) i.textContent = want;
    else b.insertAdjacentHTML('beforeend', `<i class="nv-b">${want}</i>`);
    delete el.dataset.rtH;
  }
  /* The minute's timer on «اليوم»: only the written times («من ٣ دقايق», `data-ago`) change; nothing is drawn again.
     What a draw runs after it (V.after: the steps that wait for a calm screen) and the celebrations still get their
     turn, as with the old whole draw. Other screens are drawn whole as before. */
  V.tick = () => {
    const scr = document.getElementById('screen');
    if (V.state.route !== 'home' || !scr || scr.dataset.route !== 'home' || !scr.firstChild || !document.querySelector('#app .shell')) return V.render();
    V.renders.ticks++;
    for (const el of scr.querySelectorAll('[data-ago]')) {
      const t = L.ago(el.dataset.ago);
      if (el.textContent !== t) el.textContent = t;
    }
    if (!A.R.isOpen()) V.pageHint();
    V.after && V.after.forEach((fn) => fn(scr));
    V.celebrate();
  };
  V.render = (force, onlyMsgs) => {
    const app = document.getElementById('app');
    if (!app) return;
    if (A.CIRCLE && app.querySelector('.circles-pick')) return; // «حلقة جديدة أو كود دعوة» is up: what is typed there stays (notes73 r8)
    if (S.phase === 'loading') return;
    if (S.phase === 'nodb') {
      app.innerHTML = V.screens.nodb();
      return;
    }
    const ready = S.loaded.members && S.loaded.books;
    if (!ready) return;
    if (!D.joined() && !V.viewOnly) {
      if (!app.querySelector('.onboard')) app.innerHTML = V.screens.onboard();
      else V.screens.onboardUpdate && V.screens.onboardUpdate();
      return;
    }
    if (!app.querySelector('.shell')) app.innerHTML = shell();
    if (A.R.isOpen() && !force) {
      A.R.onData();
      hud();
      refreshSheets();
      V.celebrate();
      return;
    }
    // my own book that isn't here (deleted, or a link from another circle): «مكتبتي», never an empty page
    if (V.myBookGone && V.myBookGone(V.state.route)) {
      const gone = V.state.route;
      V.trail = V.trail.filter((t) => t.route !== gone);
      return V.go('shelf', {}, true);
    }
    const r = V.state.route;
    const scr = document.getElementById('screen');
    /* «اليوم» shows no message: a change in messages only (D.bump('msgs'): a message, a reaction on one) updates the
       unread counts (the tab's badge and the bell) and any open sheet, not the whole screen (notes67 n68 xs, «إضافات
       ٧»). Anything else that changed with it in the same frame draws it all as before. */
    if (onlyMsgs && !force && r === 'home' && scr && scr.dataset.route === 'home' && scr.firstChild) {
      V.renders.msgs++;
      nav();
      hudBell();
      refreshSheets();
      return;
    }
    V.before && V.before.forEach((fn) => fn());
    hud();
    nav();
    let html = '';
    V.renders.screen++;
    if (r === 'home') V.renders.home++;
    if (r.startsWith('book-')) html = V.screens.book(r.slice(5), V.state.opts, onlyMsgs && !!scr.querySelector('.notes-bar'));
    else html = (V.screens[r] || V.screens.home)(V.state.opts);
    scr.dataset.route = r.startsWith('book-') ? 'book' : r;
    V.patch(scr, html);
    V.after && V.after.forEach((fn) => fn(scr));
    refreshSheets();
    V.celebrate();
  };

  function shell() {
    return `<div class="shell">
      <nav class="nav" id="nav" aria-label="${L('التنقل', 'Navigation')}"></nav>
      <div class="main">
        <header class="hud" id="hud"></header>
        <main class="screen" id="screen"></main>
      </div>
    </div>`;
  }

  /* The tab a route lights: a book under «كتبنا» (my own under «مكتبتي»), a friend's profile under «الحلقة», an added route under its parent.
     «أنا» has no tab (owner, ui-text r3: five tabs); my picture and name in the top bar open it and light for it. */
  const navOn = () => {
    const st0 = V.state;
    const friend = st0.route === 'me' && st0.opts && st0.opts.uid && st0.opts.uid !== S.me;
    return st0.route.startsWith('book-') ? (D.isPrivate(st0.route.slice(5)) ? 'shelf' : 'books') : friend ? 'circle' : V.navParent[st0.route] || st0.route;
  };
  V.nav = () => nav();
  function nav() {
    const el = document.getElementById('nav');
    const r = navOn();
    const pokes = V.newPokes();
    // every unread message of «المجلس» as one total (majlis.js)
    const unreadCircle = V.mjUnread ? V.mjUnread() : V.unread('_c', 'gen');
    const item = (id, ic, label, badge = 0) =>
      `<a href="#${id}" class="nv${r === id ? ' on' : ''}" data-go="${id}" ${r === id ? 'aria-current="page"' : ''}><i class="nv-icon">${icon(ic)}${badge ? `<i class="nv-b">${L.num(Math.min(badge, 99))}</i>` : ''}</i><span>${label}</span></a>`;
    el.innerHTML = `<div class="brand">${V.star('', 'gold sm')}<b>${L('نقرأ سوا', 'Read Together')}</b></div>
      ${item('home', 'home', L('اليوم', 'Today'), pokes)}
      ${item('books', 'bookOpen', L('كتبنا', 'Our books'), V.propWaiting ? V.propWaiting() : 0)}
      ${item('circle', 'users', L('الحلقة', 'Circle'), unreadCircle)}
      ${item('shelf', 'shelf', L('مكتبتي', 'My shelf'))}
      ${item('settings', 'gear', L('إعدادات', 'Settings'), A.Upd && A.Upd.nag() ? 1 : 0)}`;
  }

  function greeting() {
    const h = new Date().getHours();
    if (h >= 4 && h < 12) return L('صباح الخير', 'Good morning');
    if (h >= 12 && h < 17) return L('يومك سعيد', 'Good afternoon');
    return L('مساء الخير', 'Good evening');
  }
  V.greeting = greeting;

  /* Top bar: one bar, one height, the same on every tab and for every member — my mark (a gold ring filling with
     the level), my name, one pill (streak and level: plain numbers, only the icons coloured), the bell. The pill
     opens «حصيلتك»: the streak and its freezes, my «ورقات» (and where to spend them), the level. */
  function hud() {
    const el = document.getElementById('hud');
    if (!el) return;
    const s = G.of(S.me);
    const sv = G.streakView(S.me); // daily or weekly, as chosen in Settings
    const flame = sv.n ? (sv.risk ? 'risk' : 'hot') : 'cold';
    const pct = s.span ? s.cur / s.span : 0;
    const unread = V.inboxUnread ? V.inboxUnread() : 0;
    const toNext = L(`فاضل ${L.num(s.toNext)} XP للمستوى الجاي`, `${s.toNext} XP to next level`, `بقي ${L.num(s.toNext)} XP للمستوى التالي`);
    // my picture and name are one button to «أنا» (it left the tab bar, ui-text r3), lit while «أنا» is open
    const onMe = navOn() === 'me';
    const me = `<button class="hud-who${onMe ? ' on' : ''}" data-go="me" ${onMe ? 'aria-current="page" ' : ''}aria-label="${L(`ملفي — المستوى ${L.num(s.lv)}`, `My profile — level ${s.lv}`, `ملفي — المستوى ${L.num(s.lv)}`)}"><span class="hud-me" style="--p:${Math.round(pct * 100)}%" title="${esc(toNext)}">${D.avatar(S.me, 'sm')}</span><span class="hud-xp" title="${esc(`${G.title(s.lv)} • ${toNext}`)}"><span class="hud-t" dir="auto">${esc(D.name(S.me))}</span></span></button>`;
    const btns = `${V.inboxUnread ? `<button class="ib round hud-bell" data-act="inbox" aria-label="${L('الجديد ليك', 'For you', 'الجديد لك')}">${icon('bell')}${unread ? `<i class="nv-b">${L.num(Math.min(unread, 99))}</i>` : ''}</button>` : ''}`;
    // a zero streak reads like any other, with its count-aware unit: «٠ يوم» / «0 days» beside the grey flame
    const dual = sv.n === 2 && L.isAr();
    /* n68 أفكار ٥٦: a member who has never read sees «أول يوم» ("Day 1", «اليوم الأول»; weekly «أول أسبوع») instead of
       «٠ يوم», whose Arabic zero reads as a dot («· يوم»); a streak that went back to ٠ after reading keeps its number */
    const first = !sv.n && !s.daysRead && !s.pages;
    const firstT = sv.weekly ? L('أول أسبوع', 'Week 1', 'الأسبوع الأول') : L('أول يوم', 'Day 1', 'اليوم الأول');
    const flameChip = `<span class="hchip flame ${flame}${sv.weekly ? ' weekly' : ''}${first ? ' first' : ''}" title="${esc(sv.hint)}">${icon('flame')}${first ? `<b>${firstT}</b>` : `<b>${dual ? L.streak(sv) : L.num(sv.n)}</b>${dual ? '' : `<span>${sv.unit}</span>`}`}</span>`;
    /* n68 أنا ٢٦ (owner: «the word «مستوى» is also not needed»): the level is its star and number only, at every width;
       the pill's aria-label still says «المستوى ٧» */
    const lvChip = `<span class="hchip lvl" title="${esc(toNext)}">${icon('star')}<b>${L.num(s.lv)}</b></span>`;
    const lvWord = L(`المستوى ${L.num(s.lv)}`, `Level ${s.lv}`);
    const pill = `<button class="hud-stats" data-act="hud-sheet" aria-label="${esc(`${sv.n ? L.streak(sv) : first ? firstT : L('السلسلة', 'Streak', 'السلسلة')} •${lvWord} — ${L('حصيلتك', 'Your progress', 'حصيلتك')}`)}">${flameChip}${lvChip}</button>`;
    // small pills other files add before the bell (notes70: the trial build's «🧪 تجربة», exp.js); none by default
    const extra = (V.hudExtras || []).map((f) => {
      try {
        return f() || '';
      } catch (e) {
        return '';
      }
    }).join('');
    const html = `<div class="hud-row">${me}${pill}${extra}${btns}</div>`;
    el.classList.remove('is-home');
    if (el.dataset.rtH !== html) {
      el.innerHTML = html;
      el.dataset.rtH = html;
    }
    /* notes67 UI climb area 7 r4 #3: the name may shorten («…») down to about 7 letters first; only past that the
       pill drops the word «أيام» (`nounit`). (n68: the level never shows the word «مستوى», so `tight` is gone) */
    const nm = el.querySelector('.hud-t');
    el.classList.remove('tight', 'nounit');
    if (nm) {
      const floor = () => Math.min(nm.scrollWidth, parseFloat(getComputedStyle(nm).fontSize) * 4.3);
      if (nm.clientWidth + 1 < floor()) el.classList.add('nounit');
    }
    if (!A.R.isOpen()) V.pageHint();
    if (S.readOnly && !document.getElementById('ro-banner')) {
      const b = document.createElement('div');
      b.id = 'ro-banner';
      b.className = 'ro-banner';
      b.innerHTML = `${icon('eye')}<span>${L('التغييرات مش بتتحفظ. اتأكد من النت أو اطلب دعوة جديدة.', 'Changes aren’t saving. Check your connection or ask for a new invite.', 'التغييرات لا تُحفظ. تأكد من اتصالك أو اطلب دعوة جديدة.')}</span>`;
      el.after(b);
    }
  }

  /* «صفحتك بقت هنا ↑»: once per phone (`meHint`), a small tip under my picture saying «أنا» moved there from the tab
     bar. It waits for a calm screen (not «أنا», no sheet, no reader), never takes a tap (pointer-events: none), and goes
     at the first touch, key, scroll, resize or another screen, or after 7 s. On a phone that never had the old tab it
     says «صفحتك هنا ↑» (walks 60, C4): see `meTab`. It sits under Today's date line when it would cover it. */
  let hintT = 0, hintBye = null, hintRoute = '';
  /* Did this phone know «أنا» in the tab bar? Every earlier build keeps the circles list once signed in
     (`circles:<uid>`, auth.js), and sign-out clears it: a phone that has one ran the app before this build. Decided once,
     at the first start of this build (before auth writes the list again), and kept (`meTab`: 'old' | 'new'), so a
     reload during sign-in or a later start never turns a new phone into an old one. */
  const meTab = (() => {
    const v = U.store.get('meTab', null);
    if (v === 'old' || v === 'new') return v;
    let old = false;
    try {
      old = Object.keys(localStorage).some((k) => k.startsWith('qs:circles:'));
    } catch (e) {}
    U.store.set('meTab', old ? 'old' : 'new');
    return old ? 'old' : 'new';
  })();
  const tips = {
    books: () => L('كتب الحلقة كلها هنا', 'All your circle books are here', 'كل كتب الحلقة هنا'),
    // n68 أفكار ٤٠: «مكتبتي»'s tip is a tip card in the page itself (v-shelf.js `shelfTip`), so it never floats over a book
    reader: () => L('دوس ✎ عشان تظلّل أو تكتب', 'Tap ✎ to highlight or write', 'اضغط ✎ لتظلّل أو تكتب'),
  };
  V.hideHint = () => {
    clearTimeout(hintT);
    hintT = 0;
    if (hintBye) hintBye();
  };
  V.pageHint = () => {
    const reader = A.R.isOpen();
    const route = reader ? 'reader' : V.state.route;
    if (route !== hintRoute) V.hideHint();
    hintRoute = route;
    const line = tips[route];
    const key = line ? 'tip:' + route + ':' + S.me : 'meHint';
    if (hintT || hintBye || U.store.get(key, false) || V.sheets.length) return;
    if (!line && route !== 'home') return; // only Today makes room for it: elsewhere it covered the page's title (notes73 r6)
    hintT = setTimeout(() => {
      hintT = 0;
      const pic = document.querySelector(reader ? '.rd-top' : '#hud .hud-me');
      if (!pic || U.store.get(key, false) || reader !== A.R.isOpen()) return;
      if (reader && document.querySelector('#reader .rd-panel:not([hidden]), #reader .rd [role=dialog]:not([hidden])')) return;
      if ((!line && navOn() === 'me') || V.sheets.length || document.querySelector('.sheet-wrap, .pl-scene') || document.hidden) return;
      const tip = document.createElement('div');
      tip.className = line ? 'me-hint tab-tip' : 'me-hint';
      tip.setAttribute('role', 'status');
      tip.textContent = line ? line() : meTab === 'old' ? L('صفحتك بقت هنا ↑', 'Your page is here now ↑', 'صفحتك أصبحت هنا ↑') : L('صفحتك هنا ↑', 'Your page is here ↑', 'صفحتك هنا ↑');
      // fixed under the picture (the top bar re-draws and, on phones, scrolls away; a scroll takes the tip with it)
      const pr = pic.getBoundingClientRect();
      const rtl = document.documentElement.dir === 'rtl';
      const boat = reader && document.querySelector('.rd.boating:not(.land) .boat-scene'); // it hangs below the bar
      tip.style.top = `${Math.round((boat ? boat.getBoundingClientRect() : pr).bottom + 10)}px`;
      // notes67 UI climb area 2 r1 #2: a tab's tip is a tip card (the card's surface, an edge, ink words) with a small
      // arrow down at its own tab in the bottom bar (it floated, lapis like a button, pointing at nothing)
      let navTab = null;
      if (line && !reader) {
        const bar = document.querySelector('.nav');
        tip.style.top = 'auto';
        tip.style.bottom = (bar ? innerHeight - bar.getBoundingClientRect().top + 10 : 12) + 'px';
        tip.classList.add('nav-tip');
        navTab = bar && bar.getBoundingClientRect().top > innerHeight / 2 ? bar.querySelector('.nv.on') : null;
      }
      const st0 = Math.max(8, Math.round(rtl ? innerWidth - pr.right : pr.left));
      if (!line) tip.style.insetInlineStart = `${st0}px`;
      // notes67 UI climb area 9 r2 #3: the caret under the picture's centre, measured from the tip's start edge (the
      // same as half the picture while that edge lines up with the picture's)
      tip.style.setProperty('--hx', `${line ? Math.round(pr.width / 2) : Math.round(rtl ? innerWidth - st0 - (pr.left + pr.width / 2) : pr.left + pr.width / 2 - st0)}px`);
      document.body.appendChild(tip);
      if (navTab) {
        const tr = navTab.getBoundingClientRect();
        const w = tip.offsetWidth;
        const cx = tr.left + tr.width / 2;
        const left = Math.round(Math.max(16, Math.min(innerWidth - 16 - w, cx - w / 2)));
        tip.classList.add('at-tab');
        tip.style.left = `${left}px`;
        tip.style.right = 'auto';
        tip.style.setProperty('--ax', `${Math.round(Math.max(14, Math.min(w - 14, cx - left)))}px`);
        // notes67 UI climb area 2 r4 #3: the pointer's tip (7.5px under the bubble, index.html) about 6px above the
        // tab's icon
        const ic = navTab.querySelector('.ic');
        if (ic) tip.style.bottom = `${Math.round(innerHeight - (ic.getBoundingClientRect().top - 6 - 7.5))}px`;
      }
      // never over Today's date line (its words, the day-off chip)
      const date = !line && document.querySelector('#screen .home-date');
      // notes67 UI climb area 9 r2 #3 (r1 #2's slot): on Today the tip hangs from the top bar right under my picture
      // (its caret's point at the bar's foot), and while it shows the date line moves down under it (`body.mh-slot`
      // gives the date line --mh-slot more room above, site/n67-first.css), so it covers neither the date nor the card
      const slot = !!(date && date.getBoundingClientRect().height);
      if (slot) {
        const hud = pic.closest('#hud');
        const top = Math.round((hud ? hud.getBoundingClientRect().bottom : pr.bottom + 4) + 10);
        const head = date.closest('.home-hi') || date;
        document.body.style.setProperty('--mh-slot', `${Math.max(0, Math.round(top + tip.offsetHeight + 8 - head.getBoundingClientRect().top))}px`);
        document.body.classList.add('mh-slot');
        tip.style.top = `${top}px`;
      }
      requestAnimationFrame(() => {
        if (hintBye === bye) tip.classList.add('in');
      });
      // A sheet (especially the timed recap) can arrive on the very same frame.
      const seen = setTimeout(() => {
        if (document.hidden || V.sheets.length || reader !== A.R.isOpen() || !tip.isConnected) return bye();
        U.store.set(key, true);
      }, 250);
      const bye = () => {
        hintBye = null;
        clearTimeout(seen);
        clearTimeout(gone);
        for (const ev of ['pointerdown', 'keydown']) removeEventListener(ev, bye, true);
        for (const ev of ['scroll', 'resize']) removeEventListener(ev, bye);
        if (slot) document.body.classList.remove('mh-slot');
        tip.classList.remove('in');
        setTimeout(() => tip.remove(), 250);
      };
      const gone = setTimeout(bye, 7000);
      hintBye = bye;
      // the page's own scroll only (a strip of chips sliding never fires on window)
      for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, bye, { capture: true, passive: true });
      for (const ev of ['scroll', 'resize']) addEventListener(ev, bye, { passive: true });
    }, line ? 400 : 1500);
  };

  /* «حصيلتك» (the top bar's pill): the streak with its freezes, my «ورقات» and where to spend them, the level.
     The one place for those numbers, one tap from every tab. */
  function hudSheetHtml() {
    const s = G.of(S.me);
    const sv = G.streakView(S.me);
    const pct = s.span ? Math.round((s.cur / s.span) * 100) : 0;
    const coinsOn = !!(V.hudCoins && V.hudCoins());
    const n = coinsOn && A.Play ? A.Play.coins() : 0;
    const fz = s.freezes || 0;
    /* climb 52 r2: one pattern for every number (Duolingo's stat tiles): an edged tile with the lip, the number big with
       its word on one line, a short label under it: streak and freezes side by side, «ورقات» full width with «العب
       بيها» at its end, the level full width with its bar. What a freeze does is its tile's label; nothing twice. */
    const big = (num, word) => `<b class="hs-n"><span>${num}</span> ${word}</b>`;
    // climb 52 r6: a tile whose number says it all has no label (the streak, «ورقات»); the freeze keeps «لو فوّت يوم»
    const tile = (cls, ic, top, lbl, more = '') => `<div class="hs-tile ${cls}"><span class="hs-ic">${ic}</span>${top}${lbl ? `<small class="hs-l">${lbl}</small>` : ''}${more}</div>`;
    const few = L.isAr() && new Intl.PluralRules('ar').select(n) === 'few';
    const streakX = sv.risk
      ? sv.hint
      : sv.weekly
        ? L(`${L.count(sv.need, 'day')} قراية في الأسبوع`, `${sv.need} reading day${sv.need === 1 ? '' : 's'} a week`, `${L.count(sv.need, 'day', 'nom')} قراءة في الأسبوع`)
        : L('قراية ورا بعض', 'Read in a row', 'قراءة متتالية') /* notes67 sheets r3: «٩ أيام» above already says the days */;
    /* notes67 sheets r1: the streak is the sheet's hero (Duolingo's streak card): its last 7 days as a strip, oldest
       first: read ✓ jade, a freeze that covered it ❄, a day off 🌴, today not read yet a gold ring, missed empty. */
    const week = () => {
      if (sv.weekly || !s.active) return '';
      const today = U.today();
      const offc = G.memberOffCfg ? G.memberOffCfg(S.me) : null;
      const fr = new Set(s.frozen || []);
      // short day words (one Arabic letter per day read as a code): «حد» «اتنين» … in Arabic, Mon Tue … in English
      const DAYS = { en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], ar: ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'] }[L.lang()] || ['حد', 'اتنين', 'تلات', 'أربع', 'خميس', 'جمعة', 'سبت'];
      let out = '';
      for (let i = 6; i >= 0; i--) {
        const d = U.addDays(today, -i);
        const wd = DAYS[U.parseD(d).getDay()];
        const k = s.active.has(d) ? 'on' : fr.has(d) ? 'fz' : d === today ? 'now' : offc && G.isOff(d, offc) ? 'off' : 'miss';
        const g = { on: icon('check'), fz: icon('snow'), off: '🌴', now: '', miss: '' }[k];
        const t = { on: L('قريت', 'Read', 'قرأت'), fz: L('حماية', 'Freeze', 'حماية'), off: L('إجازة', 'Day off', 'إجازة'), now: L('النهارده', 'Today', 'اليوم'), miss: L('مقريتش', 'Missed', 'لم تقرأ') }[k];
        out += `<li class="hs-d ${k}" title="${t}"><i aria-hidden="true">${g}</i><small>${wd}</small><span class="sr">${wd}: ${t}</span></li>`;
      }
      return `<ol class="hs-week" aria-label="${L('آخر ٧ أيام', 'The last 7 days', 'آخر ٧ أيام')}">${out}</ol>`;
    };
    /* notes73 ws-streak: the freezes as they are: only the snowflakes held (no grey empty slot) and a count
       («حماية ×٢»); r2: no sentence and no rule line (the rule is one line in the «؟») */
    const fzRow = () => {
      const k = Math.min(fz, 2);
      const words = k
        ? L(`حماية ×${L.num(k)}`, `Freeze ×${k}`, `حماية ×${L.num(k)}`)
        : L('مفيش حماية', 'No freeze', 'لا حماية');
      const flakes = k ? `<span class="hs-fz-t" aria-hidden="true">${Array.from({ length: k }, () => `<i class="on">${icon('snow')}</i>`).join('')}</span>` : '';
      const daily = sv.weekly ? ` <small>${L('لسلسلة الأيام', 'For your daily streak', 'للسلسلة اليومية')}</small>` : '';
      return `<div class="hs-fz freeze n73-fz fz-${k}">${flakes}<span><b>${words}</b>${daily}</span></div>`;
    };
    // final-p-5: «فاضل ١٧٦ XP» in one right-to-left isolate (number, then XP), as on the profile (me-r2-8); L.xp's
    // left-to-right isolate drew «فاضل XP ١٧٦»
    return `<div class="hs-grid">
      ${tile(`flame hero wide ${sv.n ? (sv.risk ? 'risk' : 'hot') : 'cold'}`, icon('flame'), sv.n === 2 && L.isAr() ? `<b class="hs-n hs-dual"><span>${L.streak(sv)}</span></b>` : big(L.num(sv.n), sv.unit), '', (streakX ? `<small class="hs-x${sv.last ? ' hs-last' : ''}">${streakX}</small>` : '') + week() + fzRow())}
      ${coinsOn ? tile('hs-coins wide', '<span class="coin">📄</span>', big(L.num(n), L(few ? 'ورقات' : 'ورقة', n === 1 ? 'sheet' : 'sheets', few ? 'أوراق' : 'ورقة')), '', `<button class="pill coins-h" data-act="coins-go" data-close>${L('العب بيها', 'Play', 'العب بها')}</button>`) : ''}
      ${tile('lvl wide', icon('star'), `<b class="hs-n">${L(`المستوى <span>${L.num(s.lv)}</span>`, `Level <span>${s.lv}</span>`)}</b>`, esc(G.title(s.lv)), `<i class="hs-bar"><i style="width:${pct}%"></i></i><small class="hs-x">${L(`فاضل ⁧${L.num(s.toNext)} XP⁩`, `${L.xp(s.toNext, "")} to go`, `بقي ⁧${L.num(s.toNext)} XP⁩`)}</small>`)}
    </div>
    <div class="row-btns foot"><button class="btn" data-go="me" data-close>${L('افتح صفحتي', 'Open my page', 'افتح صفحتي')}</button></div>`;
  }
  V.hudSheet = () => {
    V.sheet({ title: L('حصيلتك', 'Your progress', 'حصيلتك') + V.setHelp('progress'), html: hudSheetHtml(), cls: 'hud-sheet', onData: (body) => (body.innerHTML = hudSheetHtml()) });
  };

  /* ---------- sheets (dialogs), menus, confirm ---------- */
  /* Text boxes with a limit: a counter shows up near it, and pasting more than fits says so instead of cutting silently. */
  function lenNote(ta) {
    const max = +ta.getAttribute('maxlength') || 0;
    if (!max || max >= 100000) return;
    let c = ta.nextElementSibling && ta.nextElementSibling.classList.contains('tcount') ? ta.nextElementSibling : null;
    const n = ta.value.length;
    if (n < max * 0.85) {
      if (c) c.remove();
      return;
    }
    if (!c) {
      c = document.createElement('small');
      c.className = 'tcount';
      c.setAttribute('aria-live', 'polite');
      ta.after(c);
    }
    c.classList.toggle('full', n >= max);
    c.textContent = n >= max ? L(`وصلت للحد (${L.num(max)} حرف)`, `Limit reached (${max} characters)`, `بلغت الحد الأقصى (${L.num(max)} حرف)`) : L(`فاضل ${L.num(max - n)} حرف`, `${max - n} characters left`, `الأحرف المتبقية: ${L.num(max - n)}`);
  }
  document.addEventListener('input', (e) => e.target.matches && e.target.matches('textarea[maxlength]') && lenNote(e.target));
  document.addEventListener('paste', (e) => {
    const ta = e.target;
    if (!ta.matches || !ta.matches('textarea[maxlength]')) return;
    const max = +ta.getAttribute('maxlength') || 0;
    const add = ((e.clipboardData && e.clipboardData.getData('text')) || '').length;
    const room = max - ta.value.length + ((ta.selectionEnd || 0) - (ta.selectionStart || 0));
    if (max && add > room) {
      U.toast(L(`اتقص آخر اللي لزقته: الحد ${L.num(max)} حرف`, `The end was cut: ${max} characters max`, `قُصّ آخر ما لصقته: الحد ${L.num(max)} حرف`), 'warn');
      setTimeout(() => lenNote(ta), 0);
    }
  });

  /* A message or reply that did not go out: its text goes back in the box (in front of anything typed since). */
  V.restoreText = (ta, text) => {
    if (!ta || !text) return;
    const now = ta.value.trim();
    if (now === text) return;
    ta.value = now ? text + '\n' + ta.value : text;
    ta.dispatchEvent(new Event('input', { bubbles: true })); // grows the box, keeps any draft in step
    try {
      ta.focus({ preventScroll: true });
    } catch (e) {}
  };

  /* Focus rings for the keyboard only: Tab (or an arrow key outside a text box) shows them, a tap or click hides
     them, so a sheet that puts focus on its ✕ when it opens doesn't draw a ring for someone using a finger. */
  const kbd = (on) => document.documentElement.classList.toggle('kbd', on);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Tab' || (/^Arrow/.test(e.key) && !(e.target.matches && e.target.matches('input, textarea, select, [contenteditable]')))) kbd(true);
  }, true);
  document.addEventListener('pointerdown', () => kbd(false), true);

  /* needs: for a sheet that only works with a role (owner/admin/planner tools): a test that it still does. When my role
     changes while it is open (V.roleCheck) and the test fails, the sheet closes with «مابقتش مشرف». */
  V.sheet = ({ title = '', html = '', cls = '', onMount, onData, wide = false, top = false, side = '', needs = null }) => {
    V.hideHint();
    const wrap = document.createElement('div');
    // top: drops down from the top (notifications); side 'l' | 'r': a panel down that side, the rest of the screen in view
    wrap.className = 'sheet-wrap' + (top ? ' top' : '') + (side ? ` side side-${side}` : '');
    wrap.innerHTML = `<div class="sheet-bg" data-close></div><section class="sheet ${wide ? 'wide' : ''} ${cls}" role="dialog" aria-modal="true" aria-label="${esc(title.replace(/<[^>]+>/g, ''))}">
      <header class="sh-head"><b>${title}</b><button class="ib" data-close aria-label="${L('قفل', 'Close', 'إغلاق')}">${icon('close')}</button></header>
      <div class="sh-body">${html}</div></section>`;
    document.getElementById('layers').appendChild(wrap);
    const prevFocus = document.activeElement;
    const api = { el: wrap.querySelector('.sheet'), body: wrap.querySelector('.sh-body'), onData, needs, closed: false };
    api.hist = V.histPush('sheet');
    api.close = () => {
      if (api.closed) return;
      api.closed = true;
      V.histDrop(api.hist);
      wrap.classList.remove('in');
      V.sheets = V.sheets.filter((x) => x !== api);
      setTimeout(() => {
        wrap.remove();
        if (!V.sheets.length && !A.R.isOpen()) V.pageHint();
      }, 220);
      api.onClose && api.onClose();
      if (prevFocus && prevFocus.focus) try { prevFocus.focus({ preventScroll: true }); } catch (e) {}
    };
    const openedAt = Date.now();
    wrap.addEventListener('click', (e) => {
      // A tap that opened this sheet can send a late "ghost" click onto the backdrop: ignore it.
      if (e.target.classList.contains('sheet-bg') && Date.now() - openedAt < 450) return;
      if (e.target.closest('[data-close]')) api.close();
    });
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        api.close();
      }
    });
    V.sheets.push(api);
    if (!side) swipeToClose(api, top);
    requestAnimationFrame(() => wrap.classList.add('in'));
    onMount && onMount(api.body, api);
    V.arFields(api.body);
    A.Lot && A.Lot.mount(api.body);
    setTimeout(() => {
      const f = api.body.querySelector('[autofocus]') || api.el.querySelector('.sh-head .ib');
      f && f.focus({ preventScroll: true });
    }, 60);
    return api;
  };
  /* Number and date boxes in the app's Arabic digits (when it shows ١٢٣): a number box shows and takes ١٢٣ while the
     code still reads «123» from .value (min/max still refuse a value outside them); a date box keeps the phone's own
     picker but shows the date in words («السبت ٧ نوفمبر») instead of «11/07/2026». */
  const VAL = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const toAr = (s) => String(s).replace(/[0-9]/g, (d) => String.fromCharCode(0x660 + +d));
  const toLa = (s) => String(s).replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
  const dayWords = (k) => {
    if (/^\d{4}-\d\d$/.test(k)) return new Intl.DateTimeFormat('ar-EG', { month: 'long', year: 'numeric' }).format(U.parseD(k + '-15'));
    const d = U.parseD(k);
    if (!/^\d{4}-\d\d-\d\d$/.test(k) || isNaN(d)) return '';
    return new Intl.DateTimeFormat('ar-EG', Object.assign({ weekday: 'long', day: 'numeric', month: 'long' }, k.slice(0, 4) !== U.today().slice(0, 4) ? { year: 'numeric' } : {})).format(d);
  };
  V.arFields = (root) => {
    if (!root || !L.isAr() || L.digits() === 'latn') return;
    root.querySelectorAll('input[type="number"]:not([data-ar])').forEach((el) => {
      const v = VAL.get.call(el);
      el.dataset.ar = 'n';
      el.type = 'text';
      el.inputMode = 'numeric';
      el.autocomplete = 'off';
      const check = () => {
        const raw = el.value, n = +raw;
        const bad = raw !== '' && (!/^-?\d+(\.\d+)?$/.test(raw) || (el.min !== '' && n < +el.min) || (el.max !== '' && n > +el.max));
        el.setCustomValidity(bad ? L(`اكتب رقم${el.min !== '' ? ` من ${L.num(+el.min)}` : ''}${el.max !== '' ? ` لحد ${L.num(+el.max)}` : ''}`, `Enter a number${el.min !== '' ? ` from ${el.min}` : ''}${el.max !== '' ? ` to ${el.max}` : ''}`, `اكتب رقمًا${el.min !== '' ? ` من ${L.num(+el.min)}` : ''}${el.max !== '' ? ` إلى ${L.num(+el.max)}` : ''}`) : '');
      };
      Object.defineProperty(el, 'value', {
        configurable: true,
        get() { return toLa(VAL.get.call(this)); },
        set(x) { VAL.set.call(this, toAr(x == null ? '' : x)); check(); },
      });
      el.value = v;
      el.addEventListener('input', () => {
        const raw = VAL.get.call(el), ar = toAr(toLa(raw));
        if (ar !== raw) {
          const at = el.selectionStart;
          VAL.set.call(el, ar);
          try { el.setSelectionRange(at, at); } catch (e) {}
        }
        check();
      });
    });
    root.querySelectorAll('input[type="date"]:not([data-ar]), input[type="month"]:not([data-ar])').forEach((el) => {
      el.dataset.ar = 'd';
      const w = document.createElement('span');
      w.className = 'ar-date';
      el.parentNode.insertBefore(w, el);
      w.appendChild(el);
      const t = document.createElement('span');
      t.className = 'ar-date-t';
      t.setAttribute('aria-hidden', 'true');
      w.appendChild(t);
      w.insertAdjacentHTML('beforeend', icon('calendar'));
      const show = () => {
        // empty: a quiet «اختار» instead of the browser's «mm/dd/yyyy» or «-------»
        const words = dayWords(VAL.get.call(el));
        t.textContent = words || (el.type === 'month' ? L('اختار الشهر', 'Pick the month', 'اختر الشهر') : L('اختار اليوم', 'Pick the day', 'اختر اليوم'));
        w.classList.add('has');
        w.classList.toggle('blank', !words);
      };
      Object.defineProperty(el, 'value', {
        configurable: true,
        get() { return VAL.get.call(this); },
        set(x) { VAL.set.call(this, x); show(); },
      });
      el.addEventListener('input', show);
      el.addEventListener('change', show);
      el.addEventListener('click', () => { try { el.showPicker && el.showPicker(); } catch (e) {} });
      show();
    });
  };
  /* A sheet follows a finger pulling it down (a top sheet: up) from its scrolled-to-the-top edge, and closes when
     let go far or fast enough; anything less springs back. Text boxes and sideways rows keep their own gestures. */
  function swipeToClose(api, top) {
    // the handle closes whatever the list's scroll: a top sheet's foot (its handle stays at the bottom edge),
    // a bottom sheet's header (sticky, with its handle) — a long list used to scroll instead (owner, 2026-11-29)
    V.swipeToClose(api.el, { top, close: () => api.close(), grip: (e, sh) => (top ? e.touches[0].clientY >= sh.getBoundingClientRect().bottom - 40 : !!e.target.closest('.sh-head')) });
  }
  /* Every scroller from the finger up to the sheet is at the edge the pull goes from (a bottom sheet: its top): a
     list inside the sheet (a note's replies, a discussion) scrolled down takes the pull back up as its own scroll,
     and only closes the sheet once it is back at its top (it used to drag the whole sheet away). */
  const atPullEdge = (from, sh, top) => {
    for (let el = from; el && el.nodeType === 1; el = el.parentElement) {
      const mine = el === sh || (el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY)); // +4: a chip row's few pixels of spill is not a list
      if (mine && (top ? el.scrollTop + el.clientHeight < el.scrollHeight - 2 : el.scrollTop > 0)) return false;
      if (el === sh) break;
    }
    return true;
  };
  /* The pull itself, for V.sheet and for surfaces that look like one (the reader's panels upright):
     o.grip(e, el) = the touch is on the handle/header (closes whatever the scroll), o.on() = it acts now,
     o.close() closes it, o.keep = the element stays in the page after closing (its pulled-away look is reset). */
  V.swipeToClose = (sh, o) => {
    const top = !!o.top;
    let g = null;
    sh.addEventListener('touchstart', (e) => {
      g = null;
      if ((o.on && !o.on()) || e.touches.length !== 1 || e.target.closest('textarea, input, select, [contenteditable], .no-swipe')) return;
      const atEdge = atPullEdge(e.target, sh, top);
      const grip = !!(o.grip && o.grip(e, sh));
      if (atEdge || grip) g = { y0: e.touches[0].clientY, x0: e.touches[0].clientX, t0: Date.now(), dy: 0, on: false, grip: grip && !atEdge };
    }, { passive: true });
    sh.addEventListener('touchmove', (e) => {
      if (!g) return;
      const t = e.touches[0];
      const dy = (t.clientY - g.y0) * (top ? -1 : 1), dx = t.clientX - g.x0;
      // on the handle the list must not start scrolling in the first few pixels (the browser would keep it)
      if (g.grip && e.cancelable) e.preventDefault();
      if (!g.on) {
        if (dy > 8 && dy > Math.abs(dx) * 1.3) g.on = true;
        else {
          if (dy < -4 || Math.abs(dx) > 12) g = null; // scrolling the sheet, or a sideways row
          return;
        }
      }
      g.dy = Math.max(0, dy);
      sh.style.transition = 'none';
      sh.style.transform = `translateY(${top ? -g.dy : g.dy}px)`;
      if (e.cancelable) e.preventDefault();
    }, { passive: false });
    const end = () => {
      const d = g;
      g = null;
      if (!d || !d.on) return;
      sh.style.transition = '';
      if (d.dy > 110 || (d.dy > 40 && Date.now() - d.t0 < 260)) {
        if (o.keep) {
          // slides the rest of the way out, then closes and is put back for the next time it opens
          sh.style.transition = 'transform .18s ease-in';
          sh.style.transform = `translateY(${top ? '-' : ''}110%)`;
          setTimeout(() => {
            o.close();
            sh.style.transition = sh.style.transform = '';
          }, 180);
          return;
        }
        sh.style.transform = `translateY(${top ? '-' : ''}110%)`;
        o.close();
      } else sh.style.transform = '';
    };
    sh.addEventListener('touchend', end);
    sh.addEventListener('touchcancel', end);
  };
  function refreshSheets() {
    for (const s of V.sheets) if (s.onData) try { s.onData(s.body, s); V.arFields(s.body); A.Lot && A.Lot.mount(s.body); } catch (e) { console.error(e); }
  }
  V.refreshSheets = refreshSheets;
  /* My role changed while the app is open (P.onRoleChange in auth.js): menus built for the old role close, a sheet
     whose `needs` no longer holds closes, the others redraw (onData); V.roleHooks drop what can't work any more (the
     plan's «رجّعها»). Returns how many sheets closed. */
  V.roleHooks = [];
  V.roleCheck = () => {
    let shut = 0;
    for (const s of V.sheets.slice()) {
      let ok = true;
      if (s.menu) ok = false;
      else if (s.needs) try { ok = !!s.needs(); } catch (e) { ok = false; }
      if (!ok) {
        s.close();
        if (!s.menu) shut++;
      }
    }
    for (const f of V.roleHooks) try { f(); } catch (e) { console.error(e); }
    refreshSheets();
    return shut;
  };
  /* A tap on a tool my role no longer allows: say why instead of doing nothing. ask ({k, b, w, d}): a plan or
     day-off tool, whose toast gains «اطلب» (asks.js) for a member who may ask for it. */
  V.noRole = (ask) => {
    const why = S.lostRole
      ? L('مابقتش مشرف — التعديل ده لصاحب الحلقة والمشرفين', 'You’re no longer an admin — this is for the owner and admins', 'لم تعد مشرفًا — هذا التعديل لصاحب الحلقة والمشرفين')
      : L('التعديل ده لصاحب الحلقة والمشرفين', 'This is for the owner and admins', 'هذا التعديل لصاحب الحلقة والمشرفين');
    const btn = ask && A.Asks ? A.Asks.roleBtn(ask) : '';
    U.toast(btn ? `<span>${why}</span>${btn}` : why, btn ? 'undo' : 'warn');
  };

  // cls: an extra class on the sheet, for a menu with its own layout (the book's ⋯: `.bk-menu`)
  // foot: html after the list (n67 area 6 r3 #8: «أخبار مين؟»'s full-width «تمام», a `[data-close]` button)
  // head: {html, fn(value)}, a row above the items whose `[data-h]` buttons close the sheet and run fn (n68 idea 21:
  // a message's one-tap emoji row)
  V.menu = (items, title, cls, foot = '', head = null) => {
    const html = `${head ? head.html : ''}<div class="menu">${items
      .map((it, i) => `<button class="mi ${it.cls || ''} ${it.danger ? 'danger' : ''}" data-i="${i}"${it.off ? ' disabled' : ''}${it.v != null ? ` data-v="${esc(it.v)}"` : ''}>${icon(it.ic || 'fwd')}<span>${it.t}</span></button>`)
      .join('')}</div>${foot}`;
    return V.sheet({
      title: title || L('اختيارات', 'Options', 'خيارات'),
      html,
      cls: 'menu-sheet' + (cls ? ' ' + cls : ''),
      onMount: (body, api) => {
        api.menu = true; // its items were picked for my role when it opened (V.roleCheck closes it on a change)
        body.addEventListener('click', (e) => {
          const h = head && e.target.closest('[data-h]');
          if (h) {
            api.close();
            return head.fn(h.dataset.h);
          }
          const b = e.target.closest('[data-i]');
          if (!b) return;
          api.close();
          items[+b.dataset.i].fn();
        });
      },
    });
  };
  /* A setting with several choices, as one small button showing the current one (the choices open as a menu):
     keeps a settings row to its name on one side and its control on the other. Runs V.actions[act] with
     data-v = the choice, as a row of segment buttons would. */
  /* The three ways the pages go, drawn (owner, 2026-12-24: the names alone weren't understood): pages one under another
     running through the phone; one whole page with its corner lifting; the open book. */
  V.wayGlyph = (k) => `<svg class="wy-g" viewBox="0 0 64 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${{
    scroll: '<g class="wy-p"><path d="M17 1.5v14.5a2 2 0 0 0 2 2h20a2 2 0 0 0 2-2V1.5"/><path d="M17 46.5V26a2 2 0 0 1 2-2h20a2 2 0 0 1 2 2v20.5"/></g><path class="wy-l" d="M23 5h12M23 11h12M23 31h12M23 37h12M23 43h12"/><path d="M53 7v34M48.5 12 53 7l4.5 5M48.5 36 53 41l4.5-5"/>',
    page: '<path class="wy-p" d="M20 3h24a2 2 0 0 1 2 2v38a2 2 0 0 1-2 2H30L18 33V5a2 2 0 0 1 2-2z"/><path class="wy-l" d="M25 12h14M25 19h14M25 26h14"/><path class="wy-c" d="M30 45 18 33h10a2 2 0 0 1 2 2z"/>',
    spread: '<path class="wy-p" d="M32 10C27 6.5 18 5.5 5 6v33c13-.5 22 .5 27 4 5-3.5 14-4.5 27-4V6c-13-.5-22 .5-27 4z"/><path d="M32 10v33"/><path class="wy-l" d="M11 14c6 0 10.5.5 15 2M11 21c6 0 10.5.5 15 2M11 28c6 0 10.5.5 15 2M53 14c-6 0-10.5.5-15 2M53 21c-6 0-10.5.5-15 2M53 28c-6 0-10.5.5-15 2"/>',
  }[k === 'paged' ? 'page' : k]}</svg>`;
  V.pick = (act, cur, opts, title) => {
    const now = opts.find(([k]) => k === cur) || opts[0];
    return `<button type="button" class="pick" data-act="pick-open" data-pk="${esc(act)}" data-cur="${esc(cur)}" data-opts="${esc(JSON.stringify(opts))}" data-t="${esc(title || '')}" aria-haspopup="menu"><span>${now[1]}</span>${U.icon('down', 'pick-ch')}</button>`;
  };

  V.confirm = (text, ok = L('تمام', 'OK', 'حسنًا'), danger = false, option = '') =>
    new Promise((res) => {
      let done = false;
      const api = V.sheet({
        title: L('متأكد؟', 'Are you sure?', 'هل أنت متأكد؟'),
        html: `<p class="lead">${text}</p>${option ? `<label class="check"><input type="checkbox" data-option><span>${esc(option)}</span></label>` : ''}<div class="row-btns end"><button class="btn ghost" data-no>${L('لأ', 'No', 'لا')}</button><button class="btn ${danger ? 'rubric' : ''}" data-yes autofocus>${ok}</button></div>`,
        onMount: (body, a) =>
          body.addEventListener('click', (e) => {
            if (e.target.closest('[data-yes]')) {
              done = true;
              res(option ? { checked: body.querySelector('[data-option]').checked } : true);
              a.close();
            }
            if (e.target.closest('[data-no]')) a.close();
          }),
      });
      api.onClose = () => !done && res(false);
    });

  /* ---------- unread tracking (local per device) ----------
     A thread's seen time (none: never opened on this phone) and whether a message in it counts unread; «المجلس»'s one
     stream (majlis.js, b = '_all') puts its own in place of these. */
  V.seenAt = (b, ch) => U.store.get('seen:' + b + ':' + ch, null);
  V.isUnread = (b, ch, m, seen = V.seenAt(b, ch)) => !!seen && m.by !== S.me && m.at > seen;
  V.unread = (b, ch) => {
    const seen = V.seenAt(b, ch);
    if (!seen) return 0;
    return S.msgs.filter((m) => m.b === b && (m.ch || 'gen') === ch && V.isUnread(b, ch, m, seen)).length;
  };
  V.markRead = (b, ch) => {
    const last = S.msgs.filter((m) => m.b === b && (m.ch || 'gen') === ch).slice(-1)[0];
    U.store.set('seen:' + b + ':' + ch, last ? last.at : U.nowIso());
  };

  /* Cheers and nudges to me from the last week. Gone once dismissed (on any of my devices), a nudge once its
     portion is done, and nothing from someone who left the circle. */
  V.myPokes = () => {
    const dis = new Set([...U.store.get('dismissed:' + S.me, []), ...((S.priv && S.priv.pokeX) || [])]);
    const week = U.addDays(U.today(), -7);
    const doneNow = (p) => {
      if (p.kind === 'cheer' && p.why === 'join') return !S.books.has(p.b) || G.reads(S.books.get(p.b)); // notes63 B5-3
      const pr = p.kind === 'poke' && p.b && p.wid && D.prog(p.b);
      return !!(pr && pr.done && pr.done[p.wid]);
    };
    return [...S.pokes.values()]
      .filter((p) => p.to === S.me && p.from !== S.me && S.members.has(p.from) && U.isoKey(p.at) >= week && !dis.has(p.id) && !doneNow(p))
      .sort((a, b) => String(b.at).localeCompare(String(a.at)));
  };
  /* A mark this phone keeps for me in the open circle: `<base>:<me>:<circle>` (what belongs to a circle stays in it).
     The old mark for every circle (`<base>:<me>`, before 2026-12-11) counts once for the first circle opened, then goes
     (as the week recap's, `V.recapKey`). */
  V.circleKey = (base) => {
    const c = (A.P && A.P.circle && A.P.circle()) || A.CIRCLE || {};
    const key = base + ':' + S.me + ':' + (c.id || 'c');
    const oldK = base + ':' + S.me;
    const old = U.store.get(oldK, null);
    if (old) {
      U.store.del(oldK);
      if (!U.store.get(key, '')) U.store.set(key, old);
    }
    return key;
  };
  /* The number on the «اليوم» tab: only the ones I haven't seen yet, on «اليوم» or in the bell, in this circle. */
  const pokesSeenAt = () => {
    const a = U.store.get(V.circleKey('pokesSeen'), '');
    const b = (S.priv && S.priv.pokesSeen) || '';
    return a > b ? a : b;
  };
  V.newPokes = () => {
    const seen = pokesSeenAt();
    return V.myPokes().filter((p) => String(p.at) > seen).length;
  };
  V.seePokes = () => {
    const last = V.myPokes()[0];
    if (!last || String(last.at) <= pokesSeenAt()) return false;
    U.store.set(V.circleKey('pokesSeen'), last.at);
    if (D.canWrite()) D.privUpdate((cur) => Object.assign(cur, { pokesSeen: last.at })).catch(() => {});
    return true;
  };
  /* Dismissed cheers: this phone's `dismissed:<me>` (300 kept) and `priv.pokeX` for all my phones (200 kept), as
     before. notes70: one write for several (the row that walks away after «ردّ», a swiped group) */
  V.dismissPokeIds = (ids, draw = true) => {
    ids = [...new Set((ids || []).filter(Boolean))];
    if (!ids.length) return draw && V.render();
    U.store.set('dismissed:' + S.me, [...U.store.get('dismissed:' + S.me, []), ...ids].slice(-300));
    if (D.canWrite()) D.privUpdate((cur) => Object.assign(cur, { pokeX: [...(cur.pokeX || []), ...ids].slice(-200) })).catch(() => {});
    if (draw) V.render();
  };
  V.dismissAllPokes = () => {
    const ids = V.myPokes().map((p) => p.id);
    if (ids.length) V.dismissPokeIds(ids);
  };
  V.dismissPoke = (id) => V.dismissPokeIds([id]);
  V.sentToday = (to, kind, bid) => {
    const today = U.today();
    return [...S.pokes.values()].some((p) => p.from === S.me && p.to === to && p.kind === kind && U.isoKey(p.at) === today && (p.b || '') === (bid || ''));
  };
  V.poke = async (to, kind, ctx = {}) => {
    if (!D.canWrite()) return;
    if (V.sentToday(to, kind, ctx.b)) {
      if (!ctx.quiet) U.toast(L('اتبعت النهارده خلاص 🙂', 'Already sent today 🙂', 'أرسلته اليوم بالفعل 🙂'));
      return false;
    }
    // notes63 B4: a reminder to someone on a break or with reminders off isn't sent (the server refuses it too)
    const off = kind === 'poke' && V.nudgeOff ? V.nudgeOff(to) : '';
    if (off) {
      if (!ctx.quiet) U.toast(V.nudgeOffText(to, off));
      return false;
    }
    const id = D.newId();
    // why: 'done' = a cheer for finishing the portion («بارك لـ…»); the receiver's line says so
    try {
      await D.set(`pokes/${id}`, Object.assign({ to, from: S.me, kind, at: U.nowIso(), b: ctx.b || '', wid: ctx.wid || '' }, ctx.why === 'done' || ctx.why === 'rx' ? { why: ctx.why } : {}));
    } catch (e) {
      // the server's nudge limit (20261212030000_pokes_guard.sql): one a day, or reminders off / a break on another phone
      if (!(e && e.code === 'refused')) throw e;
      if (!ctx.quiet)
        U.toast(/^nudge limit/.test(e.message || '')
          ? L('اتبعت النهارده خلاص 🙂', 'Already sent today 🙂', 'أرسلته اليوم بالفعل 🙂')
          : V.nudgeOffText ? V.nudgeOffText(to, /break/.test(e.message || '') ? 'away' : 'off') : L('مش عايز تذكير دلوقتي', "Doesn't want reminders right now", 'لا يريد تذكيرًا الآن'));
      return false;
    }
    if (A.Use) A.Use.hit('poke');
    U.chime('soft');
    if (ctx.quiet) return true;
    if (ctx.why === 'done') U.toast(L(`التهنئة وصلت لـ⁨${esc(D.name(to))}⁩ 🎉`, `You congratulated <bdi>${esc(D.name(to))}</bdi> 🎉`, `وصلت التهنئة إلى ⁨${esc(D.name(to))}⁩ 🎉`));
    else U.toast(kind === 'cheer' ? L(`التشجيع وصل لـ\u2068${esc(D.name(to))}\u2069 👏`, `You cheered ${esc(D.name(to))} 👏`, `وصل التشجيع إلى ${esc(D.name(to))} 👏`) : L(`التذكير وصل لـ\u2068${esc(D.name(to))}\u2069 👋`, `You nudged ${esc(D.name(to))} 👋`, `وصل التذكير إلى ${esc(D.name(to))} 👋`));
    return true;
  };

  /* ---------- celebrations derived from data changes ---------- */
  let celebBase = null;
  /* A tick for each quest (round 43): a slim toast when one of today's quests goes from not done to done here,
     «✓ مهمة: …» with «فاضل ٢ للصندوق» under it. The baseline is taken in this session only once everything a quest is counted
     from has come and the first refresh from the server is in (D.fresh), so nothing toasts on load or for quests
     done before the app opened (on another phone too). The last of the three gets the «all three» toast instead;
     the bonus done after the chest was opened gets «+٢٠ XP مكافأة» (once a day). */
  let questBase = null;
  const QKEYS = ['members', 'books', 'prog', 'notes', 'shelf', 'pokes', 'priv', 'heads'];
  const questLeft = (n) =>
    n === 1 ? L('فاضل واحدة للصندوق', '1 more for the chest', 'بقيت واحدة للصندوق')
      : n === 2 ? L('فاضل اتنين للصندوق', '2 more for the chest', 'بقيت اثنتان للصندوق')
        : L(`فاضل ${L.num(n)} للصندوق`, `${n} more for the chest`, `بقيت ${L.num(n)} للصندوق`);
  function questTicks() {
    const Q = A.Q;
    if (!Q || !Q.state || !QKEYS.every((k) => S.loaded[k])) return (questBase = null);
    const day = U.today();
    const st = Q.state();
    const all = Q.list();
    const cur = { day, keys: Q.keys ? Q.keys() : st.list.map((x) => JSON.stringify(x)), done: all.map((x) => !!x.done) };
    const prev = questBase;
    if (!D.fresh() || !(S.priv && S.priv.quests && S.priv.quests.d === day)) return (questBase = null); // not settled yet
    questBase = cur;
    if (!prev || prev.day !== day) return;
    const core = all.filter((x) => !x.bonus);
    const left = core.filter((x) => !x.done).length;
    const opened = Q.chestOpened && Q.chestOpened();
    all.forEach((x, i) => {
      // the same quest as before (a swap or a replacement is a new one), and it just got done
      if (!x.done || prev.done[i] || prev.keys[i] !== cur.keys[i]) return;
      if (x.bonus) {
        if (!opened) return void U.toast(`${icon('check')}<span class="qt"><span class="qt-m"><b>${L('مهمة إضافية:', 'Bonus quest:', 'مهمة إضافية:')}</b> <span class="qt-x">${(x.words || G.questText(x))}</span></span></span>`, 'badge qtick');
        // the chest already showed its lines: the bonus's XP gets its own small toast, once a day
        const k = 'bonusSeen:' + S.me;
        if (U.store.get(k, '') === day) return;
        U.store.set(k, day);
        U.chime('ok');
        return void U.xpPop(G.XP.bonus, L('مكافأة', 'Bonus', 'مكافأة'));
      }
      if (!left) return; // the last one: «مهام النهارده خلصت» says it
      U.chime('soft');
      U.toast(`${icon('check')}<span class="qt"><span class="qt-m"><b>${L('مهمة:', 'Quest:', 'مهمة:')}</b> <span class="qt-x">${(x.words || G.questText(x))}</span></span> <span class="qt-l">${questLeft(left)}</span></span>`, 'badge qtick');
    });
  }
  // During week one each automatic prompt keeps its own pending state until it can take this opening.
  V.joinedDay = () => {
    const at = (A.P && A.P.joinedAt && A.P.joinedAt()) || (S.members.get(S.me) || {}).joinedAt;
    return at ? U.isoKey(at) : '';
  };
  // `alone` (notes73 r5, the introduction in intro.js): only when nothing automatic came up since the app opened (or
  // since yesterday), and nothing else comes up by itself in the three minutes after it.
  let autoTaken = false, autoDay = '', aloneAt = 0;
  V.takeAuto = (alone = false) => {
    const joined = V.joinedDay(), day = U.today();
    const first = !!joined && joined > U.addDays(day, -7);
    if (Date.now() - aloneAt < 18e4 || (first && autoTaken) || (alone && autoDay === day)) return false;
    if ((first || alone) && (V.joiningNow || document.hidden || V.sheets.length || A.R.isOpen())) return false;
    if (first) autoTaken = true;
    if (alone) aloneAt = Date.now();
    autoDay = day;
    return true;
  };

  V.celebrate = () => {
    const keys = ['members', 'books', 'prog', 'notes', 'shelf', 'pokes'];
    if (!keys.every((k) => S.loaded[k]) || !D.joined()) return;
    V.inboxInit && V.inboxInit();
    const s = G.of(S.me);
    const q = G.myQuests();
    if (A.Q) A.Q.sync();
    const now = { lv: s.lv, badges: s.badges.filter((b) => b.got).map((b) => b.b.id), qday: U.today(), qdone: q.every((x) => x.done), fz: s.freezes, fzr: s.fzRunXp ? s.fzRunXp.size : 0, frozen: s.frozen || [] };
    questTicks();
    if (!V._recapChecked && V.checkRecap) {
      V._recapChecked = true;
      V.checkRecap();
    }
    /* notes73 r8: one baseline for all my circles (their numbers are one now). The first opening of a circle that has not
       left its part on my profile yet is quiet: its part joins the sum then, and none of it is new. Never twice: the
       highest level and every badge said stay in it (an app from before may show less for a while). */
    const key = 'celeb:' + S.me;
    const quiet = !celebBase && !(A.Circles && A.Circles.known());
    const prev = celebBase || (quiet ? null : U.store.get(key, null));
    const said = prev || U.store.get(key, null);
    if (said) {
      now.lv = Math.max(now.lv, said.lv || 0);
      now.badges = [...new Set([...now.badges, ...(said.badges || [])])];
      now.frozen = [...new Set([...now.frozen, ...(said.frozen || [])])].sort().slice(-60);
    }
    const pendingLevel = !celebBase && !quiet && U.store.get('levelPending:' + S.me, false);
    celebBase = now;
    U.store.set(key, now);
    if (!prev) return;
    if (V.freezeNotices) V.freezeNotices(prev, now);
    if (now.lv > prev.lv || pendingLevel) {
      U.store.set('levelPending:' + S.me, true);
      let tries = 0;
      // after the boss replay and its «beaten» moment (P.busy), not over them
      const lvUp = () => {
        if (A.Play && A.Play.busy && A.Play.busy() && tries++ < 40) return setTimeout(lvUp, 500);
        if (V.sheets.length || A.R.isOpen()) return setTimeout(lvUp, 500); // never over another sheet (a book finished, a first) or a book
        if (!V.takeAuto()) return;
        U.store.del('levelPending:' + S.me);
        V.levelUp(now.lv);
      };
      setTimeout(lvUp, 400);
    }
    const newB = now.badges.filter((id) => !prev.badges.includes(id) && G.BADGES.some((x) => x.id === id));
    if (newB.length > 3) {
      setTimeout(() => {
        U.chime('ok');
        U.toast(`${icon('trophy')}<span class="no-lines"><b>${L(`${L.num(newB.length)} أوسمة جديدة!`, `${newB.length} new badges!`, `أوسمة جديدة: ${L.num(newB.length)}!`)}</b> ${L('شوفهم في صفحة «أنا»', 'See them on your profile', 'شاهدها في صفحة «أنا»')}</span>`, 'badge');
      }, 900);
      return;
    }
    newB.forEach((id, i) => {
      const b = G.BADGES.find((x) => x.id === id);
      setTimeout(() => {
        U.chime('ok');
        const title = b.g === 'boss' && A.ExpGarden ? A.ExpGarden.badgeTitle(b) : b.t;
        U.toast(`${V.badgeIcon(b, true, 'xs')}<span class="no-lines"><b>${L('وسام جديد!', 'New badge!')}</b> ${esc(L(...title))}</span>`, 'badge');
      }, 900 + i * 1200);
    });
    // (the chest already opened on another phone: nothing to open)
    // held while a sheet (the portion's celebration) or the boss replay is up, then one line; dropped after 10 minutes
    // (Today's quests row shows the chest ready anyway)
    if (now.qdone && !(prev.qday === now.qday && prev.qdone) && !(A.Q && A.Q.chestOpened && A.Q.chestOpened())) {
      let waits = 0;
      const chestToast = () => {
        if (V.sheets.length || (A.Play && A.Play.busy && A.Play.busy())) return waits++ < 1200 && setTimeout(chestToast, 500);
        if (A.Q && A.Q.chestOpened && A.Q.chestOpened()) return;
        U.chime('big');
        U.toast(`${icon('chest')}<span><b>${L('مهام النهارده خلصت', 'Daily quests done', 'أُنجزت مهام اليوم')}</b></span>`, 'gold');
      };
      setTimeout(chestToast, 600);
    }
  };

  V.levelUp = (lv) => {
    U.confetti(1.2);
    U.chime('big');
    // one layout for the celebrations (as «خلّصت الورد»): the header holds the handle and ✕ only, the art, one title,
    // the button. The star holds the number; a small gold pill says it's new; the level's name is the title.
    const t = L(`مستوى ${L.num(lv)}`, `Level ${lv}`, `المستوى ${L.num(lv)}`);
    const name = G.title(lv);
    V.sheet({
      cls: 'celebrate moment lvup',
      html: `<div class="celeb">${V.star(L.num(lv), 'gold huge spin-in')}<span class="mo-pill lv-new">${L('مستوى جديد', 'New level', 'مستوى جديد')}</span><h2>${esc(name)}</h2><button class="btn gold" data-close autofocus>${L('يلا بينا', "Let's go", 'هيا بنا')}</button></div>`,
      onMount: (body, api) => api.el.setAttribute('aria-label', `${t}: ${name}`),
    });
  };

  /* Edit one text (a message, a reply…): saves before closing; a failed save keeps the sheet open. */
  V.editText = ({ title, value = '', max = 5000, rows = 5, onSave, allowEmpty = false }) => {
    V.sheet({
      title,
      html: `<form class="form" data-edit-text><textarea id="et-text" rows="${rows}" dir="auto" maxlength="${max}" autofocus>${esc(value)}</textarea>
        <p class="err-t" hidden></p>
        <div class="row-btns end"><button type="button" class="btn ghost" data-close>${L('إلغاء', 'Cancel')}</button><button class="btn">${icon('check')}${L('احفظ', 'Save')}</button></div></form>`,
      onMount: (body, api) => {
        const f = body.querySelector('form');
        const ta = f.querySelector('textarea');
        setTimeout(() => {
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        }, 80);
        f.addEventListener('submit', async (e) => {
          e.preventDefault();
          const text = ta.value.trim();
          if (!text && !allowEmpty) return ta.focus();
          if (text === String(value).trim()) return api.close();
          const btn = f.querySelector('.row-btns.end > .btn:last-child');
          btn.disabled = true;
          try {
            await onSave(text);
            api.close();
            U.toast(L('اتعدّلت ✓', 'Updated ✓', 'تم التعديل ✓'));
          } catch (x) {
            btn.disabled = false;
            const er = f.querySelector('.err-t');
            er.textContent = L('ماتحفظش. اتأكد من النت وجرّب تاني.', 'Not saved. Check your connection and try again.', 'تعذّر الحفظ. تأكد من اتصالك وحاول مجددًا.');
            er.hidden = false;
          }
        });
      },
    });
  };
  V.editedTag = (x) => (x && x.edited ? `<small class="edited" title="${esc(L.ago(x.edited))}">${L('معدّلة', 'edited')}</small>` : '');

  /* Medal colour = level: 1 bronze, 2 silver, 3 gold, 4 diamond. */
  V.badgeIcon = (b, got, size = '') => `<span class="badge8 tier${b.tier || 1} ${got ? 'got' : ''} ${size}">${icon(b.ic)}</span>`;
  const TIER = [null, ['برونزي', 'Bronze'], ['فضي', 'Silver'], ['ذهبي', 'Gold'], ['ماسي', 'Diamond']];
  V.tierName = (n) => (TIER[n] ? L(TIER[n][0], TIER[n][1]) : '');

  /* A badge group on a profile: the highest level earned (or the first one, greyed), level dots, and
     progress to the next level. Tapping opens the details. */
  V.badgeCard = (grp, uid) => {
    const show = grp.top || grp.tiers[0];
    const nx = grp.next;
    return `<button class="bdg${grp.top ? ' got' : ''}" data-act="badge" data-g="${esc(grp.g)}" data-uid="${esc(uid)}">
      ${V.badgeIcon(show.b, !!grp.top)}
      <b>${esc(L(...show.b.t))}</b>
      <span class="bdg-dots" aria-label="${L(`${L.num(grp.tiers.filter((x) => x.got).length)} من ${L.num(grp.tiers.length)}`, `${grp.tiers.filter((x) => x.got).length} of ${grp.tiers.length}`)}">${grp.tiers.map((x) => `<i class="tier${x.b.tier}${x.got ? ' on' : ''}"></i>`).join('')}</span>
      ${nx ? `<small>${L.of(nx.v, nx.b.n)}</small>${V.bar(nx.v / nx.b.n, 'gold')}` : `<small class="gold-t">${L('خلّصت كل المستويات ✓', 'All levels done ✓', 'أنهيت كل المستويات ✓')}</small>`}
    </button>`;
  };

  /* ---------- shared actions ---------- */
  /* One mark at a time per book, and a moment after it: a quick second tap on «خلّصته» lands on the next
     portion's button once the card redraws, and must not mark that one too. */
  const marking = new Map();
  /* «خلّصته» on a portion at or after my place (read it elsewhere): my place moves to its end, so Today, the widget
     and the book page go on after it, not back to the old page (owner, 2026-12-08); a mark before my place leaves it.
     The place it writes says so (`mk: 1`) and keeps the one it replaced (`was`, 0 when there was none), so taking the
     mark off puts that back (V.unmarkWird); any other place write builds a new object without them. Older apps
     ignore both keys. Two marks deep at most (a mark's place over another mark's place keeps that one's `was`). */
  const placeToMark = (bookId, end) => {
    if (!(end > 0) || G.myPlace(bookId) >= end) return;
    D.privUpdate((cur) => {
      const place = Object.assign({}, cur.place);
      const old = place[bookId];
      if (old && old.p >= end) return cur;
      let was = 0;
      if (old && old.p) {
        was = Object.assign({}, old);
        if (was.was) {
          was.was = Object.assign({}, was.was);
          delete was.was.was;
        }
      }
      place[bookId] = { p: end, y: 0, at: U.nowIso(), manual: false, mk: 1, was };
      return Object.assign(cur, { place });
    }).catch(() => {});
  };
  /* The mark that moved my place to page `end` is gone: the place goes back to the one it replaced (none: the place
     goes, so G.place falls back to prog.last). Only while it is still the place that mark wrote. */
  const placeFromMark = (bookId, end) => {
    const pl = S.priv && S.priv.place && S.priv.place[bookId];
    if (!(end > 0) || !pl || !pl.mk || pl.p !== end) return;
    D.privUpdate((cur) => {
      const place = Object.assign({}, cur.place);
      const q = place[bookId];
      if (!q || !q.mk || q.p !== end) return cur;
      if (q.was && q.was.p) place[bookId] = q.was;
      else delete place[bookId];
      return Object.assign(cur, { place });
    }).catch(() => {});
  };
  /* A place a mark moved before the place kept `mk`/`was` (placeToMark from 2026-12-08 until the fix of 2026-12-09)
     stays at the end of a portion when that mark is taken off: Today says «كمّل من ص ٤٠» though I read to 25. Such a
     place is healed (removed, so G.place falls back to prog.last) only when all of these say a mark wrote it:
     - it has the shape that old placeToMark wrote and nothing else writes: `y` exactly 0, no `x`, not `manual`, not
       `hand` (hand-put places carry one of those), no `mk`/`was` (a new mark's place heals by itself on unmark);
     - it was written after placeToMark first shipped (`at`);
     - it is the end of a portion whose mark I took off by hand (`autoOff[wid]` ends there, V.unmarkWird) and that is
       not marked done again (nor is any other portion ending there);
     - it is more than 2 pages past the last page read (`prog.last`, the outbox, this phone's `last:`): a place the
       reader saves by itself is never more than 2 pages past `last`, written on the same close (`st.front`, ±2
       before it counts as looking around);
     - nothing from the page after `last` up to it counts as read (here, outside, a mark, waiting in the outbox). */
  const MARK_PLACE_FROM = '2026-12-08T18:45:00.000Z';
  V.stuckPlace = (bookId, pl = S.priv && S.priv.place && S.priv.place[bookId]) => {
    if (!pl || !(pl.p > 0) || pl.y !== 0 || pl.x != null || pl.manual || pl.hand || pl.mk || pl.was !== undefined) return false;
    if (!(String(pl.at || '') >= MARK_PLACE_FROM)) return false;
    const b = D.book(bookId);
    const p = D.prog(bookId);
    if (!b || !p) return false;
    const E = pl.p;
    const ws = G.wirds(b);
    const done = p.done || {};
    const off = p.autoOff || {};
    if (!ws.some((w) => !done[w.id] && Array.isArray(off[w.id]) && off[w.id][1] === E)) return false;
    if (ws.some((w) => done[w.id] && ((p.doneR && p.doneR[w.id]) || [w.from, w.to])[1] === E)) return false;
    const last = Math.max(+p.last || 0, +D.outboxLast(bookId, +p.last || 0) || 0, +U.store.get('last:' + bookId, 0) || 0);
    if (!(E > last + 2)) return false;
    if (U.rangesCountIn(G.readRanges(b, p), last + 1, E) > 0) return false;
    return ![...D.outboxSeen(bookId)].some((q) => q > last && q <= E);
  };
  /* Once per phone, circle and member (`placeHeal:<circle>:<me>`), on a phone that has caught up (my private doc and
     progress as the server has them), online, the reader closed: stuck places go in one write. Done only once that
     write went through (a failed one is tried again a minute later or when the connection is back). */
  const healKey = () => {
    const c = A.P && A.P.circle && A.P.circle();
    return c && c.id && S.me ? `placeHeal:${c.id}:${S.me}` : '';
  };
  let healing = false;
  let healRetry = 0;
  V.placeHealStep = () => {
    const k = healKey();
    if (!k || healing || U.store.get(k, null)) return null;
    if (!D.privReady() || !D.canWrite() || navigator.onLine === false || Date.now() < healRetry) return null;
    if (!['books', 'prog', 'myBooks', 'myProg'].every((x) => S.loaded && S.loaded[x])) return null;
    if (A.R && A.R.isOpen && A.R.isOpen()) return null; // the reader writes the place itself on leaving
    const ids = Object.keys((S.priv && S.priv.place) || {}).filter((id) => V.stuckPlace(id));
    if (!ids.length) {
      U.store.set(k, U.nowIso());
      return ids;
    }
    healing = true;
    D.privUpdate((cur) => {
      const place = Object.assign({}, cur.place);
      let n = 0;
      for (const id of ids) {
        if (!V.stuckPlace(id, place[id])) continue; // changed meanwhile
        delete place[id];
        n++;
      }
      return n ? Object.assign(cur, { place }) : cur;
    }, { quiet: true }).then(
      () => {
        healing = false;
        U.store.set(k, U.nowIso());
        D.bump();
      },
      () => {
        healing = false;
        healRetry = Date.now() + 60000;
      },
    );
    return ids;
  };
  let healT = 0;
  let healDone = '';
  D.onChange(() => {
    const k = healKey();
    if (!k || k === healDone) return;
    if (U.store.get(k, null)) return void (healDone = k);
    clearTimeout(healT);
    healT = setTimeout(() => V.placeHealStep(), 800);
  });
  window.addEventListener('online', () => {
    healRetry = 0;
    setTimeout(() => V.placeHealStep(), 1500);
  });
  setInterval(() => healRetry && Date.now() >= healRetry && V.placeHealStep(), 15000);
  /* The mark builders: the shape of a «خلّصته» in one place, as a patch for D.saveProg's cur (V.reconcileDone keeps
     its own). Each writer passes its own rules, so what it writes stays as it was.
     unmarkPatch: the marks `ids` come off done, doneR, doneO and doneA (o.keepA: doneA stays); doneP loses o.drop
     (ranges; by default each mark's own pages, doneR), then gains o.keep when a mark came off (pages of those
     portions that stay read); o.off(id) → the autoOff value that stops V.autoDone writing it again (undefined: none;
     no autoOff key when there is none). */
  const unmarkPatch = (c, ids, o = {}) => {
    const done = Object.assign({}, c.done), doneR = Object.assign({}, c.doneR), doneO = Object.assign({}, c.doneO);
    const doneA = o.keepA ? null : Object.assign({}, c.doneA);
    const off = {};
    for (const id of ids) {
      delete done[id];
      delete doneR[id];
      delete doneO[id];
      if (doneA) delete doneA[id];
      const v = o.off ? o.off(id) : undefined;
      if (v !== undefined) off[id] = v;
    }
    const drop = o.drop || ids.map((id) => (c.doneR || {})[id]).filter(Boolean);
    let doneP = drop.reduce((r, x) => U.rangesRemove(r, x[0], x[1]), c.doneP || []);
    if (o.keep && ids.length) doneP = U.rangesAdd(doneP.concat(o.keep), []);
    const p = { done, doneR, doneO };
    if (doneA) p.doneA = doneA;
    p.doneP = doneP;
    if (Object.keys(off).length) p.autoOff = Object.assign({}, c.autoOff, off);
    return p;
  };
  /* markPatch: the portions `ws` marked done at time t (or t(w)): done, doneR and their pages in doneP; o.out(w) →
     an outside mark (doneO, +20 only); o.auto(w, time) → doneA (a mark written by itself); o.each(w, doneO) after
     each one (the points). doneO is written when its size changed, or always with o.allO. */
  const markPatch = (c, ws, t, o = {}) => {
    const done = Object.assign({}, c.done), doneR = Object.assign({}, c.doneR), doneO = Object.assign({}, c.doneO);
    const doneA = o.auto ? Object.assign({}, c.doneA) : null;
    let doneP = c.doneP || [];
    for (const w of ws) {
      const tw = typeof t === 'function' ? t(w) : t;
      done[w.id] = tw;
      doneR[w.id] = [w.from, w.to];
      doneP = U.rangesAdd(doneP.concat([[w.from, w.to]]), []);
      if (o.out && o.out(w)) doneO[w.id] = 1;
      if (doneA) doneA[w.id] = o.auto(w, tw);
      if (o.each) o.each(w, doneO);
    }
    const p = { done, doneR, doneP };
    if (doneA) p.doneA = doneA;
    if (o.allO || Object.keys(doneO).length !== Object.keys(c.doneO || {}).length) p.doneO = doneO;
    return p;
  };
  V.markWird = async (bookId, wid) => {
    if (!D.canWrite()) return;
    if (Date.now() - (marking.get(bookId) || 0) < 1500) return;
    const book = D.book(bookId);
    const w = G.wirds(book).find((x) => x.id === wid);
    if (!w) return;
    const mine = D.prog(bookId);
    if (mine && mine.done && mine.done[wid]) return;
    // A private portion moves my place and uses the usual merged marks. No circle join, XP or takeaway.
    if (D.isPrivate(bookId)) {
      marking.set(bookId, Date.now());
      try {
        await D.saveProg(bookId, (c) => markPatch(c, [w, ...(D.settled() ? G.marksBefore(book, w, c) : [])], U.nowIso()));
        placeToMark(bookId, w.to);
        U.chime('ok');
      } catch (e) { D.notSaved(e); }
      finally { marking.delete(bookId); }
      return;
    }
    const first = !G.of(S.me).wirdsDone && !U.store.get('reminderOffered', false);
    marking.set(bookId, Date.now());
    let someoneFirst = G.firstFinisher(bookId, wid);
    const t = U.nowIso(), day = U.today();
    const join = V.joinOnMark ? V.joinOnMark(book, t) : null; // a circle book I wasn't reading: this mark joins me
    // the portions before it that aren't marked yet are done with it (owner, 2026-12-08: G.marksBefore); not on the
    // mark that joins me (where I start is being chosen by it)
    // only on a phone that has caught up with the server: an older copy could rewrite marks I made on another device
    // (on time, «الأول») as late outside ones; offline or not caught up yet, the portion alone, as before
    const back = !join && D.settled();
    const firsts = new Map((back ? G.marksBefore(book, w, mine) : []).map((x) => [x.id, !G.firstFinisher(bookId, x.id)]));
    let prev = [], prevXp = 0;
    try {
      await D.saveProg(bookId, (c) => {
        // a portion with pages recorded as read outside the app gets +20 only, however it is marked (round 44)
        const out = G.outIn(c, w) && !G.readHere(c, w);
        prev = back ? G.marksBefore(book, w, c) : [];
        prevXp = 0;
        const o = markPatch(c, [w, ...prev], t, {
          // one before it not read in the app: an outside mark (+20 only, as V.markOutside)
          out: (x) => (x === w ? out : !G.readHere(c, x)),
          each: (x, doneO) => {
            if (x !== w) prevXp += G.XP.wird + (doneO[x.id] ? 0 : (day <= x.due ? G.XP.onTime : 0) + (firsts.get(x.id) ? G.XP.first : 0));
          },
        });
        return Object.assign(o, join);
      });
    } finally {
      marking.set(bookId, Date.now());
    }
    placeToMark(bookId, w.to);
    if (A.Use) A.Use.hit('wird.done'); // usage.js: «خلّصته» by hand, saved
    if (join) V.joinedAfterMark(book, join); // the toast: with the circle, or (past the first portion) at my pace
    const outside = G.outMark(D.prog(bookId), wid); // part of it read outside the app: +20 only (round 44)
    const onTime = !outside && U.today() <= w.due;
    if (outside) someoneFirst = true; // no «first» line either
    const xp = G.XP.wird + (onTime ? G.XP.onTime : 0) + (someoneFirst ? 0 : G.XP.first);
    U.confetti(someoneFirst ? 0.8 : 1.3);
    U.chime('big');
    const others = D.bookProgs(bookId).filter((p) => p.u !== S.me).length;
    const offer = first && A.Remind && A.Remind.available() && !U.store.get('remind', {}).on;
    if (first) U.store.set('reminderOffered', true); // closing the moment counts as a dismissal
    // no header title: the star carries a ✓ and «خلّصت الورد ٥» is the one title line (a lone number said nothing)
    V.sheet({
      cls: 'celebrate wdone moment',
      html: `<div class="celeb">${V.star(icon('check'), 'jade huge spin-in')}
        <h2>${L(`خلّصت الورد ${L.num(w.n)}`, `You finished portion ${w.n}`, `أنهيت الورد ${L.num(w.n)}`)}</h2>
        <div class="xp-lines">
          <span>${L('الورد', 'Portion')} <b>${L.xp(G.XP.wird)}</b></span>
          ${onTime ? `<span>${L('في الميعاد', 'On time', 'في الموعد')} <b>${L.xp(G.XP.onTime)}</b></span>` : ''}
          ${!someoneFirst ? `<span class="gold-t">${L('أول واحد يخلّص!', 'First to finish!', 'أول من أنهاه!')} <b>${L.xp(G.XP.first)}</b></span>` : ''}
          ${prev.length ? `<span>${L(`ومعاه ${L.count(prev.length, 'wird')} قبله`, `And ${prev.length} before it`, `ومعه ${L.count(prev.length, 'wird')} قبله`)} <b>${L.xp(prevXp)}</b></span>` : ''}
        </div>
        <div class="row-btns center"><button class="btn gold" data-take autofocus>${icon('sparkle')}${L('اكتب خلاصتي', 'Write my takeaway')} <small class="xp-hint">${L.xp(G.XP.take)}</small></button><button class="btn ghost" data-close>${L('بعدين', 'Later', 'لاحقًا')}</button></div>
        ${offer ? `<button type="button" class="btn sm ghost" data-first-reminder>${icon('bell')}${L('فكّرني كل يوم ٨ م', 'Remind me daily at 8 PM', 'ذكّرني كل يوم الساعة ٨ م')}</button>` : ''}
        <div class="wd-foot">${others ? `<button type="button" class="lnk wd-who" data-race>${L('مين لسه؟', "Who's still reading?", 'من بقي؟')}${icon('fwd', 'flip-rtl')}</button>` : ''}<button type="button" class="lnk wd-who wd-undo muted" data-undo>${icon('undo', 'flip-rtl')}${L('رجّعها', 'Undo', 'تراجع')}</button></div>
      </div>`,
      onMount: (body, api) => {
        api.el.setAttribute('aria-label', L(`الورد ${L.num(w.n)} ✓`, `Portion ${w.n} ✓`));
        body.addEventListener('click', (e) => {
          if (e.target.closest('[data-first-reminder]')) {
            api.close();
            A.Remind.set(true, 20);
          }
          if (e.target.closest('[data-race]')) {
            api.close();
            V.raceSheet(bookId, wid);
          } else if (e.target.closest('[data-undo]')) {
            api.close();
            V.unmarkWird(bookId, wid);
          } else if (e.target.closest('[data-take]')) {
            api.close();
            V.writeTake(bookId, wid);
          }
        });
      },
    });
    void xp;
  };

  /* Mark several portions done at once (catching up), with one celebration. */
  V.markWirds = async (bookId, wids) => {
    if (!D.canWrite() || !wids.length) return;
    if (wids.length === 1) return V.markWird(bookId, wids[0]);
    const book = S.books.get(bookId);
    let ws = G.wirds(book).filter((w) => wids.includes(w.id));
    if (!ws.length) return;
    const t = U.nowIso();
    const join = V.joinOnMark ? V.joinOnMark(book, t) : null;
    const day = U.today();
    // and the portions before the last of them not marked yet (owner, 2026-12-08: G.marksBefore), in order
    const last = ws[ws.length - 1];
    const back = !join && D.settled(); // as V.markWird: only on a phone that has caught up
    const withBefore = (c) => (!back ? ws : G.wirds(book).filter((w) => ws.includes(w) || G.marksBefore(book, last, c).includes(w)));
    const firsts = new Map(withBefore(D.prog(bookId)).map((w) => [w.id, !G.firstFinisher(bookId, w.id)]));
    let xp = 0; // what the marks give (game.js counts the same)
    await D.saveProg(bookId, (c) => {
      xp = 0;
      ws = withBefore(c).filter((w) => !(c.done || {})[w.id]);
      const o = markPatch(c, ws, t, {
        allO: true, // always written here
        // pages of it read outside the app: +20 only; one of the portions before them not read in the app: the same
        out: (w) => (G.outIn(c, w) && !G.readHere(c, w)) || (!wids.includes(w.id) && !G.readHere(c, w)),
        each: (w, doneO) => {
          xp += G.XP.wird + (doneO[w.id] ? 0 : (day <= w.due ? G.XP.onTime : 0) + (firsts.get(w.id) ? G.XP.first : 0));
        },
      });
      return Object.assign(o, join);
    });
    if (join) V.joinedAfterMark(book, join); // the toast: with the circle, or (past the first portion) at my pace
    if (!ws.length) return; // all of them were marked meanwhile (another device, a second tap)
    placeToMark(bookId, Math.max(...ws.map((w) => w.to)));
    if (A.Use) A.Use.hit('wird.done');
    U.confetti(1.3);
    U.chime('big');
    V.sheet({
      title: L('لحقت! ✓', 'Caught up! ✓', 'تداركت ما فاتك! ✓'),
      cls: 'celebrate',
      html: `<div class="celeb">${V.star(L.num(ws.length), 'jade huge spin-in')}
        <h2>${L(`خلّصت ${L.count(ws.length, 'wird')}`, `${ws.length} portions marked done`, `أنهيت ${L.count(ws.length, 'wird')}`)}</h2>
        <div class="xp-lines"><span>${L('الأوراد', 'Portions')} <b>${L.xp(xp)}</b></span></div>
        <button class="btn gold" data-close autofocus>${L('يلا نكمّل', 'Keep going', 'هيا نواصل')}</button></div>`,
    });
  };

  V.unmarkWird = async (bookId, wid) => {
    if (!(await V.confirm(L('هتشيل علامة «خلّصته» من الورد ده.', 'This removes the done mark from this portion.', 'ستزيل علامة «أنهيته» من هذا الورد.'), L('شيل العلامة', 'Remove mark', 'أزل العلامة'), true))) return;
    let end = 0;
    await D.saveProg(bookId, (c) => {
      const r = (c.doneR || {})[wid];
      // taken off by hand: never marked again by itself because its pages are read (V.autoDone)
      const ww = G.wirds(D.book(bookId)).find((x) => x.id === wid);
      end = (r && r[1]) || (ww && ww.to) || 0;
      return unmarkPatch(c, [wid], { off: () => (ww ? [ww.from, ww.to] : 1) });
    });
    placeFromMark(bookId, end); // the place this mark moved goes back
  };

  /* ---------- read outside the app (round 44, owner's picks B + E + «record it as pages») ----------
     «قريت من ص ٢١ لـ ص ٤٩ برّه التطبيق؟» «أيوه»: the portions inside those pages that aren't done get marked done (one
     write, +20 each; `prog.doneO[wid]` unless the portion was read in the app (G.readHere): no «first», no on-time,
     no streak day, see G.outMark), and the pages left over
     (part of a portion) go into `prog.outP` (ranges, never `seen`) and `prog['outP@<day>']` (the same pages by the
     day they were recorded, for the boss and the recap; ranges, so two devices add up and a page counts once). No
     page XP, no `members.days`. */
  const ARn = (n) => L.num(n);
  /* «علّم الأوراد ٣–٥ خلصوا» / «علّم الورد ٣ خلص». */
  V.markWordsLbl = (ws) =>
    ws.length > 1
      ? L(`علّم الأوراد ${ARn(ws[0].n)}–${ARn(ws[ws.length - 1].n)} خلصوا`, `Mark portions ${ws[0].n}–${ws[ws.length - 1].n} done`, `علّم أنك أنهيت الأوراد ${ARn(ws[0].n)}–${ARn(ws[ws.length - 1].n)}`)
      : L(`علّم الورد ${ARn(ws[0].n)} خلص`, `Mark portion ${ws[0].n} done`, `علّم أنك أنهيت الورد ${ARn(ws[0].n)}`);
  /* What «أيوه» would do for pages X..Y: the portions it marks done, and the pages (ranges) it records. */
  V.outsidePlan = (book, X, Y, p = D.prog(book.id)) => {
    const ws = G.wirds(book);
    const done = (p && p.done) || {};
    // as G.myCurrent, portions before my start aren't mine, unless the pages are in them: I read those anyway
    // (owner, 2026-12-08: G.markFloor)
    // where the pages end: the page after the last one marked (for «وقفت هنا» the place itself), so a line on the first
    // page of my start with the circle reaches nothing before it
    const jY = ws.findIndex((w) => w.to >= Y + 1);
    const from = ws.length ? G.markFloor(book, jY < 0 ? ws.length : jY) : 0;
    if (!ws.length || from >= ws.length) return { whole: [], out: [], n: 0, x: X, y: Y };
    const have = G.readRanges(book, p); // read here, outside, and every portion marked done (older marks have no doneP)
    const cover = U.rangesAdd(have.concat([[X, Y]]), []);
    const whole = ws.filter((w, j) => j >= from && !done[w.id] && w.to >= X && w.to <= Y && U.rangesCountIn(cover, w.from, w.to) >= w.to - w.from + 1);
    // only pages of my own portions (not the pages before the first one, nor portions from before my start)
    const lo = ws[from].from;
    const hi = ws[ws.length - 1].to;
    let out = Math.max(X, lo) <= Math.min(Y, hi) ? [[Math.max(X, lo), Math.min(Y, hi)]] : [];
    for (const r of have.concat(whole.map((w) => [w.from, w.to]))) out = U.rangesRemove(out, r[0], r[1]);
    // x..y: the pages the question names (inside my own portions)
    return { whole, out, n: U.rangesCount(out), x: Math.max(X, lo), y: Math.min(Y, hi) };
  };
  /* «وقفت هنا» by hand marks the pages before it by itself (owner, 2026-12-08), so what it did can be taken back for a
     minute: «رجّعها» puts the marks and outside pages as they were (o.undo). */
  const outUndos = new Map(); // a mark's time → what it added, for its own «رجّعها» (never another line's)
  V.outUndone = {}; // book → {page: when}: «رجّعها» on that page's line; the reader doesn't mark it again while open
  V.outUndo = async (a) => {
    const k = (a && a.dataset && a.dataset.k) || '';
    const u = outUndos.get(k);
    if (!u || Date.now() - u.at > 60000) return U.toast(L('فات وقت الرجوع', 'Too late to undo', 'فات وقت التراجع'));
    outUndos.delete(k);
    V.outUndone[u.bookId] = Object.assign({}, V.outUndone[u.bookId], { [u.p]: Date.now() }); // at once: that page's line doesn't mark again
    try {
      // only the marks and pages that mark added, taken off my progress as it is now: a mark made since (here or on
      // another device) stays
      await D.saveProg(u.bookId, (c) => {
        const gone = u.ids.filter((id) => (c.done || {})[id] === u.t); // marked again since: it stays
        const minus = (r, less) => less.reduce((a, x) => U.rangesRemove(a, x[0], x[1]), r || []);
        // the pages this mark added to doneP, only inside the portions taken back
        const less = [];
        for (const id of gone) for (const x of u.doneP) {
          const lo = Math.max(x[0], u.rng[id][0]), hi = Math.min(x[1], u.rng[id][1]);
          if (lo <= hi) less.push([lo, hi]);
        }
        // doneA stays as it was here; autoOff only for the marks taken back (V.autoDone)
        const o = unmarkPatch(c, gone, { keepA: true, drop: less, off: (id) => u.rng[id] || 1 });
        if (u.pages.length) {
          o.outP = minus(c.outP, u.pages);
          o['outP@' + u.day] = minus(c['outP@' + u.day], u.pages);
        }
        return o;
      });
    } catch (e) {
      outUndos.set(k, u); // still within its minute: «رجّعها» can be tapped again
      delete (V.outUndone[u.bookId] || {})[u.p];
      return D.notSaved();
    }
    U.toast(L('رجع زي ما كان ↩️', 'Back as it was ↩️', 'عاد كما كان ↩️'));
  };
  /* «وقفت هنا» moved back (owner, 2026-12-08): pages p+1..hi count as read; ask whether they were. «لأ، شيلهم» takes
     them off my progress (read here, outside, and the pages of marked portions), and every portion with a page in
     them loses its «خلّصته» (its pages outside them stay read). The days' pages, points and streak stay as they were. */
  V.unreadAsk = (bookId, p, hi) => {
    if (!S.books.get(bookId)) return;
    V.sheet({
      title: L('قريت اللي بعدها؟', 'Did you read past it?', 'هل قرأت ما بعدها؟'),
      cls: 'out-ask unread-ask',
      html: `<div class="out-q"><p class="out-qt">${L(`من ص ${L.num(p + 1)} لـ ص ${L.num(hi)} متعلّمين إنك قريتهم`, `Pages ${p + 1}–${hi} are marked as read`, `الصفحات من ${L.num(p + 1)} إلى ${L.num(hi)} معلّمة أنك قرأتها`)}</p>
        <div class="row-btns foot"><button class="btn jade full" data-un="keep">${icon('check')}${L('أيوه، قريتهم', 'Yes, I read them', 'نعم، قرأتها')}</button><button class="btn ghost full" data-un="drop">${L('لأ، شيلهم', 'No, unmark them', 'لا، أزلها')}</button></div></div>`,
      onMount: (body, api) =>
        body.addEventListener('click', (e) => {
          const b = e.target.closest('[data-un]');
          if (!b) return;
          api.close();
          if (b.dataset.un === 'drop') V.unreadAfter(bookId, p, hi);
        }),
    });
  };
  V.unreadAfter = async (bookId, p, hi) => {
    const book = S.books.get(bookId);
    if (!book || !D.canWrite() || !(hi > p)) return;
    try {
      // every mark with a page in them goes too (by hand or by itself); `last` comes back to the line
      await D.saveProg(bookId, (c) => V.takeOff(book, c, p + 1, hi, { marks: 'all', last: 'past' }));
    } catch (e) {
      return D.notSaved();
    }
    U.toast(L('شلتهم ↩️', 'Unmarked ↩️', 'أزلتها ↩️'));
  };
  const undoLnk = (k) => `<button type="button" class="lnk undo" data-act="out-undo" data-k="${esc(k)}" data-close>${L('رجّعها', 'Undo', 'تراجع')}</button>`;
  // a portion read in the app (G.readHere) is an ordinary mark (on time, «first»); the others +20 only
  V.markOutside = async (bookId, X, Y, opt = {}) => {
    if (!D.canWrite() || !(Y >= X)) return;
    // the double-tap guard is for buttons; «وقفت هنا» right after a «خلّصته» is its own act (opt.undo)
    if (!opt.undo && Date.now() - (marking.get(bookId) || 0) < 1500) return;
    const book = S.books.get(bookId);
    if (!book) return;
    const plan = V.outsidePlan(book, X, Y);
    if (!plan.whole.length && !plan.n) return;
    marking.set(bookId, Date.now());
    // a line's marks take the line's own time (opt.t), so Today sees them as one act with it
    const t = opt.t || U.nowIso(), day = U.today();
    const join = plan.whole.length && V.joinOnMark ? V.joinOnMark(book, t) : null;
    let pages = 0;
    let xp = 0; // what the marks give (game.js counts the same)
    const firsts = new Map(plan.whole.map((w) => [w.id, !G.firstFinisher(bookId, w.id)]));
    let snap = null;
    try {
      await D.saveProg(bookId, (c) => {
        xp = 0;
        const o = markPatch(c, plan.whole.filter((w) => !(c.done || {})[w.id]), t, {
          allO: true,
          // not read here: an outside mark (no «first», on-time or streak day)
          out: (w) => !G.readHere(c, w),
          each: (w, doneO) => {
            xp += G.XP.wird + (doneO[w.id] ? 0 : (day <= w.due ? G.XP.onTime : 0) + (firsts.get(w.id) ? G.XP.first : 0));
          },
        });
        // only pages not held anywhere yet (another device may have saved some meanwhile)
        let add = plan.out;
        for (const r of G.readRanges(book, c)) add = U.rangesRemove(add, r[0], r[1]);
        pages = U.rangesCount(add);
        if (opt.undo) {
          // what this mark adds, for «رجّعها»: the portions it marks, their pages new to doneP, the pages read outside
          let dp = o.doneP;
          for (const r of c.doneP || []) dp = U.rangesRemove(dp, r[0], r[1]);
          const ids = plan.whole.filter((w) => !(c.done || {})[w.id]).map((w) => w.id);
          snap = ids.length || add.length ? { ids, doneP: dp, pages: add, rng: Object.fromEntries(plan.whole.map((w) => [w.id, [w.from, w.to]])), p: opt.p || 0 } : null;
        }
        if (pages) {
          o.outP = U.rangesAdd((c.outP || []).concat(add), []);
          o['outP@' + day] = U.rangesAdd((c['outP@' + day] || []).concat(add), []);
        }
        return Object.assign(o, join);
      });
    } finally {
      marking.set(bookId, Date.now());
    }
    if (join) V.joinedAfterMark(book, join); // the toast: with the circle, or (past the first portion) at my pace
    if (snap) {
      for (const [k, x] of outUndos) if (Date.now() - x.at > 60000) outUndos.delete(k);
      outUndos.set(t, Object.assign({ bookId, day, t, at: Date.now() }, snap));
    }
    const ws = plan.whole;
    const pgLine = pages ? L(`و${L.count(pages, 'page')} اتسجّلت إنك قريتها برّه التطبيق`, `and ${pages} page${pages > 1 ? 's' : ''} recorded as read outside the app`, `و${L.count(pages, 'page')} سُجّلت أنك قرأتها خارج التطبيق`) : '';
    if (!ws.length) {
      const said = L(`اتسجّلت ${L.count(pages, 'page')} قريتها برّه التطبيق ✓`, `${pages} page${pages > 1 ? 's' : ''} recorded as read outside the app ✓`, `سُجّلت ${L.count(pages, 'page')} قرأتها خارج التطبيق ✓`);
      return snap ? U.toast(`${icon('book')}<span>${said}</span>${undoLnk(t)}`, 'undo') : U.toast(said);
    }
    U.confetti(1);
    U.chime('big');
    V.sheet({
      title: L('اتسجّلت ✓', 'Recorded ✓', 'سُجّلت ✓'),
      cls: 'celebrate',
      html: `<div class="celeb out-celeb">${V.star(L.num(ws.length), 'jade huge spin-in')}
        <h2>${ws.length > 1 ? L(`خلّصت ${L.count(ws.length, 'wird')}`, `${ws.length} portions marked done`, `أنهيت ${L.count(ws.length, 'wird')}`) : L(`خلّصت الورد ${L.num(ws[0].n)}`, `Portion ${ws[0].n} marked done`, `أنهيت الورد ${L.num(ws[0].n)}`)}</h2>
        <div class="xp-lines"><span>${ws.length > 1 ? L('الأوراد', 'Portions') : L('الورد', 'Portion')} <b>${L.xp(xp)}</b></span></div>
        ${pgLine ? `<p class="muted">${pgLine}</p>` : ''}
        <button class="btn gold" data-close autofocus>${L('يلا نكمّل', 'Keep going', 'هيا نواصل')}</button>${snap ? undoLnk(t) : ''}</div>`,
    });
  };
  /* «مقرتش فيه؟» (un-count pages a..b) takes them out of `outP` and of the day they were recorded on. A patch for
     D.saveProg's cur, {} when none of them were outside pages. */
  V.outRemove = (c, a, b) => {
    if (!c || !U.rangesCountIn(c.outP, a, b)) return {};
    const o = { outP: U.rangesRemove(c.outP, a, b) };
    for (const k of Object.keys(c)) if (k.startsWith('outP@') && U.rangesCountIn(c[k], a, b)) o[k] = U.rangesRemove(c[k], a, b);
    return o;
  };
  /* Pages a..b taken off what I read: one builder for «مقرتش فيه؟» (wird-uncount), «شيل من المقروء» (the reader) and
     «لأ، شيلهم» (V.unreadAfter); a patch for D.saveProg's cur. Each caller keeps its own extra effects (this phone's
     `last:`, the place, the reader's front, today's count).
     o.marks: by default only a mark written by itself (G.autoOf) goes, with its portion's pages; a mark by hand stays
     (it is what I said). 'all' («لأ، شيلهم»): every marked portion with a page in a..b loses its mark, its pages
     outside a..b stay in doneP, and outP and every outP@<day> are written emptied of a..b.
     A mark written by itself that goes isn't written again (`autoOff[wid]` = its pages, so a re-split doesn't move
     it; a portion never marked stays free to be, read again); when they touch the first portion its front pages stop
     counting (`frontOff`).
     o.last: 'in' = a resume point inside a..b goes back to the page before a (at least 1); 'past' = one at or past a
     comes back to a − 1. */
  V.takeOff = (book, c, a, b, o = {}) => {
    const all = o.marks === 'all';
    const ws = book ? G.wirds(book) : [];
    const hit = ws.filter((w) => w.to >= a && w.from <= b);
    const gone = hit.filter((w) => (all ? (c.done || {})[w.id] : G.autoOf(c, w.id)));
    const t = { seen: U.rangesRemove(c.seen, a, b) };
    if (all) {
      t.outP = U.rangesRemove(c.outP, a, b);
      for (const k of Object.keys(c)) if (k.startsWith('outP@') && Array.isArray(c[k])) t[k] = U.rangesRemove(c[k], a, b);
    } else Object.assign(t, V.outRemove(c, a, b));
    if (all || gone.length) {
      const rng = new Map(gone.map((w) => [w.id, [w.from, w.to]]));
      const keep = []; // 'all': its pages before a (and past b) were read with it
      if (all) for (const w of gone) {
        if (w.from < a) keep.push([w.from, a - 1]);
        if (w.to > b) keep.push([b + 1, w.to]);
      }
      Object.assign(t, unmarkPatch(c, [...rng.keys()], {
        drop: all ? [[a, b]] : [...rng.values()],
        keep: all ? keep : null,
        off: (id) => (G.autoOf(c, id) ? rng.get(id) : undefined),
      }));
    }
    if (hit.includes(ws[0])) t.frontOff = 1;
    if (o.last === 'in' && c.last >= a && c.last <= b) t.last = Math.max(1, a - 1);
    if (o.last === 'past' && (c.last || 0) > a - 1) t.last = a - 1;
    return t;
  };
  /* The question itself (a sheet; the reader shows it as a small card on a wide screen with the same words). */
  V.outsideQ = (X, Y) =>
    X === Y
      ? L(`قريت ص ${L.num(X)} برّه التطبيق؟`, `Did you read p. ${X} outside the app?`, `هل قرأت ص ${L.num(X)} خارج التطبيق؟`)
      : L(`قريت ص ${L.num(X)}–${L.num(Y)} برّه التطبيق؟`, `Did you read pp. ${X}–${Y} outside the app?`, `هل قرأت ص ${L.num(X)}–${L.num(Y)} خارج التطبيق؟`);
  V.outsideWhat = (plan) => {
    const ws = plan.whole;
    if (ws.length && plan.n) return L(`هنعلّم ${ws.length > 1 ? `الأوراد ${ARn(ws[0].n)}–${ARn(ws[ws.length - 1].n)} خلصوا` : `الورد ${ARn(ws[0].n)} خلص`} ونحسب الباقي صفحات مقروءة`, `We'll mark ${ws.length > 1 ? `portions ${ws[0].n}–${ws[ws.length - 1].n}` : `portion ${ws[0].n}`} done and count the rest as pages read`, `سنعلّم ${ws.length > 1 ? `الأوراد ${ARn(ws[0].n)}–${ARn(ws[ws.length - 1].n)}` : `الورد ${ARn(ws[0].n)}`} منتهية ونحسب الباقي صفحات مقروءة`);
    if (ws.length) return L(`هنعلّم ${ws.length > 1 ? `الأوراد ${ARn(ws[0].n)}–${ARn(ws[ws.length - 1].n)} خلصوا` : `الورد ${ARn(ws[0].n)} خلص`}`, `We'll mark ${ws.length > 1 ? `portions ${ws[0].n}–${ws[ws.length - 1].n}` : `portion ${ws[0].n}`} done`, `سنعلّم ${ws.length > 1 ? `الأوراد ${ARn(ws[0].n)}–${ARn(ws[ws.length - 1].n)}` : `الورد ${ARn(ws[0].n)}`} منتهية`);
    return L('هنحسبها صفحات مقروءة', "We'll count them as pages read", 'سنحسبها صفحات مقروءة');
  };
  V.outsideYes = () => L('أيوه', 'Yes', 'نعم');
  V.outsideNo = () => L('لا، كنت بتصفّح بس', 'No, I was just looking around', 'لا، كنت أتصفح فقط');
  V.outsideAsk = (bookId, X, Y, after) => {
    const book = S.books.get(bookId);
    if (!book) return;
    const plan = V.outsidePlan(book, X, Y);
    if (!plan.whole.length && !plan.n) return;
    V.sheet({
      title: V.outsideQ(X, Y),
      cls: 'out-ask',
      html: `<div class="out-q">
        <p class="muted sm">${V.outsideWhat(plan)}</p>
        <div class="row-btns foot"><button class="btn jade full" data-out="yes">${icon('check')}${V.outsideYes()}</button><button class="btn ghost full" data-out="no">${V.outsideNo()}</button></div></div>`,
      onMount: (body, api) =>
        body.addEventListener('click', async (e) => {
          const b = e.target.closest('[data-out]');
          if (!b) return;
          api.close();
          let ok = true;
          if (b.dataset.out === 'yes') ok = await V.markOutside(bookId, X, Y).then(() => true, () => (D.notSaved(), false));
          if (after) after(b.dataset.out === 'yes', ok);
        }),
    });
  };

  /* My «خلّصته» marks follow the pages, not the portion's number: each mark keeps the pages its portion had when
     I marked it (prog.doneR[wid] = [from, to]) and every page I finished stays in prog.doneP (ranges), also the
     ones a changed portion no longer holds whole. When a planner changes the pages (a portion shorter, the rest
     moved, the rest re-split), my marks are laid again on the new portions: one counts as done when all its pages
     are inside the pages I had finished (its time: the latest of the marks it came from). Only my own progress,
     on my own phone (nobody else may write it); a day off moves dates only and changes nothing here. Marks from
     before doneR get their pages recorded from the plan as it is the first time this runs. */
  V.reconcileDone = (book, p) => {
    const ws = G.wirds(book);
    const ids = Object.keys((p && p.done) || {}).filter((k) => p.done[k]);
    if (!ws.length || !ids.length) return null;
    const R = p.doneR || {};
    const byId = new Map(ws.map((w) => [w.id, w]));
    const moved = ids.some((id) => R[id] && (!byId.has(id) || byId.get(id).from !== R[id][0] || byId.get(id).to !== R[id][1]));
    const missing = ids.filter((id) => !R[id] && byId.has(id));
    if (!moved) {
      if (!missing.length) return null;
      const doneR = Object.assign({}, R, Object.fromEntries(missing.map((id) => [id, [byId.get(id).from, byId.get(id).to]])));
      return { doneR, doneP: U.rangesAdd((p.doneP || []).concat(Object.values(doneR).map((r) => [r[0], r[1]])), []) };
    }
    let pages = p.doneP || [];
    const marks = [];
    for (const id of ids) {
      const r = R[id] || (byId.has(id) ? [byId.get(id).from, byId.get(id).to] : null);
      if (!r) continue;
      pages = U.rangesAdd(pages.concat([[r[0], r[1]]]), []);
      marks.push({ a: r[0], z: r[1], t: p.done[id], o: G.outMark(p, id), au: G.autoOf(p, id) });
    }
    const done = {}, doneR = {}, doneO = {}, doneA = {};
    for (const w of ws) {
      if (U.rangesCountIn(pages, w.from, w.to) < w.to - w.from + 1) continue;
      const from = marks.filter((m) => m.z >= w.from && m.a <= w.to);
      const ts = from.map((m) => m.t).sort();
      done[w.id] = ts[ts.length - 1] || Object.values(p.done).sort().pop();
      doneR[w.id] = [w.from, w.to];
      if (from.length && from.every((m) => m.o)) doneO[w.id] = 1; // only from marks read outside the app (round 44)
      // only from marks written by themselves: still one (G.autoOf), quiet when any of them was
      if (from.length && from.every((m) => m.au)) doneA[w.id] = from.some((m) => m.au === 'b') ? 'b' + done[w.id] : done[w.id];
    }
    return { done, doneR, doneO, doneA, doneP: pages };
  };
  /* A portion whose every page I read is done by itself (owner, 2026-12-08): «خلّصته» is written for me when all its
     pages count as read (G.readRanges: here, outside, the front pages before my reading) and some of them were read
     in the app; as a mark by hand it gives the portion's points (on time, «الأول»), or +20 only when it wasn't read in
     the app (doneO, as V.markOutside). Only a book I read, on a phone that has caught up, online; never one I took
     the mark off by hand (prog.autoOff); never the portions before it (that is what a mark by hand says). A quiet
     toast, no celebration sheet. */
  // what I had read when the app started (book → pages, G.readRanges): a portion whole now and not then was read
  // whole just now; one whole already then was read before (the first pass after the update, a phone back after days)
  let autoSnap = null;
  const autoNow = new Map(); // book → pages read in the reader on this phone since the app started (never "before")
  V.readNow = (bookId, pages) => autoNow.set(bookId, U.rangesAdd(autoNow.get(bookId) || [], pages));
  const autoCool = new Map(); // book → no try before (a save that failed: no retry storm)
  if (typeof window !== 'undefined') window.addEventListener('online', () => autoCool.clear());
  const autoBlocked = (c, w) => {
    const x = (c.autoOff || {})[w.id];
    return !!x && (!Array.isArray(x) || (x[0] === w.from && x[1] === w.to)); // by its pages: a re-split frees it
  };
  V.autoDone = async (b) => {
    if (typeof window !== 'undefined' && window.NAQRA_NO_AUTODONE) return; // the older test suites
    if (!b || !D.canWrite() || !D.settled()) return;
    if (G.reads && !G.reads(b)) return;
    const ws = G.wirds(b);
    const p = D.prog(b.id);
    if (!ws.length || !p || p.finished) return;
    const whole = (c) => {
      const rr = G.readRanges(b, c);
      const done = c.done || {};
      const out = [];
      for (const w of ws) {
        if (done[w.id] || autoBlocked(c, w)) continue;
        if (U.rangesCountIn(rr, w.from, w.to) >= w.to - w.from + 1 && U.rangesCountIn(c.seen, w.from, w.to) > 0) out.push(w);
      }
      return out;
    };
    if (!autoSnap) return; // not caught up yet: can't tell read just now from read before
    const now0 = whole(p);
    const liveKey = 'autoLive:' + b.id;
    const open = !!(A.R && A.R.isOpen && A.R.isOpen() && A.R.bookId && A.R.bookId() === b.id);
    const kept = Object.assign({}, U.store.get(liveKey, {}) || {});
    // a time kept while the reader was open: gone once the portion is marked (by hand too) or no longer whole
    if (Object.keys(kept).length) {
      for (const k of Object.keys(kept)) if (!now0.some((w) => w.id === k)) delete kept[k];
      if (Object.keys(kept).length) U.store.set(liveKey, kept);
      else U.store.del(liveKey);
    }
    if (!now0.length) return;
    const isLive = (w) => {
      const base = autoSnap.get(b.id);
      return !base || U.rangesCountIn(base, w.from, w.to) < w.to - w.from + 1;
    };
    // the book open in the reader: its own «خلّصته» and celebration first; the ones read whole just now are kept on
    // this phone with their time (a reload before it closes still gives them their full points)
    if (open) {
      for (const w of now0) if (isLive(w) && !kept[w.id]) kept[w.id] = U.nowIso();
      U.store.set(liveKey, kept);
      return;
    }
    if ((autoCool.get(b.id) || 0) > Date.now()) return;
    let got = [];
    const t = U.nowIso();
    try {
      await D.saveProg(b.id, (c) => {
        got = whole(c);
        if (!got.length) return null; // marked meanwhile: nothing to write
        const fr = G.frontRead(b, c); // the front pages before my reading, not read here
        // read whole just now (seen not whole earlier in this session) and in the app (the front pages aside): its
        // full points; read before (the first pass after the update, a phone back after days) or elsewhere: an
        // outside mark (+20 only: no on time, no «الأول», no streak day, not today's quest), as it can't say when
        const live = (w) => !!kept[w.id] || isLive(w);
        return markPatch(c, got, (w) => kept[w.id] || t, { // read whole while the reader was open: that time
          out: (w) => {
            const lo = fr && fr[1] >= w.from && fr[0] <= w.to ? Math.min(w.to, fr[1] + 1) : w.from;
            return !live(w) || !G.readHere(c, { from: lo, to: w.to });
          },
          auto: (w, tw) => (live(w) ? tw : 'b' + tw), // the mark's own time (G.autoOf)
        });
      });
    } catch (e) {
      autoCool.set(b.id, Date.now() + 5 * 60e3);
      return;
    }
    if (!got.length) return;
    if (Object.keys(kept).length) {
      const rest = Object.assign({}, kept);
      for (const w of got) delete rest[w.id];
      U.store.set(liveKey, rest);
    }
    const n = got.map((w) => w.n);
    if (V.autoDoneQuiet && V.autoDoneQuiet(b.id, n)) return; // notes70 P2: «مسرح الختام» already says «الورد ٥ ✓» (once)
    U.toast(n.length > 1
      ? L(`✓ قريت الأوراد ${L.num(n[0])}–${L.num(n[n.length - 1])} كلها: اتعلّموا خلّصتهم`, `✓ You read portions ${n[0]}–${n[n.length - 1]}: marked done`, `✓ قرأت الأوراد ${L.num(n[0])}–${L.num(n[n.length - 1])} كلها: عُلّمت منتهية`)
      : L(`✓ قريت الورد ${L.num(n[0])} كله: اتعلّم خلّصته`, `✓ You read portion ${n[0]}: marked done`, `✓ قرأت الورد ${L.num(n[0])} كله: عُلّم منتهيًا`));
  };
  // ---- notes70 P2 (exp-stage.js, «مسرح الختام»): the portions V.autoDone would mark for this book now, worked out
  // without writing anything (its own guards; my progress + what waits in the outbox + `pages` just counted)
  V.autoDoneCandidates = (b, pages = []) => {
    if ((typeof window !== 'undefined' && window.NAQRA_NO_AUTODONE) || !b || !D.canWrite() || !D.settled() || !autoSnap) return [];
    if (G.reads && !G.reads(b)) return [];
    const ws = G.wirds(b);
    const p = D.prog(b.id);
    if (!ws.length || (p && p.finished)) return [];
    const extra = [...(D.outboxSeen ? D.outboxSeen(b.id) : [])].concat(pages || []); // pages (U.rangesAdd takes pages)
    const c = Object.assign({}, p || {}, { seen: U.rangesAdd((p && p.seen) || [], extra) });
    const rr = G.readRanges(b, c);
    const done = c.done || {};
    return ws.filter((w) => !done[w.id] && !autoBlocked(c, w) && U.rangesCountIn(rr, w.from, w.to) >= w.to - w.from + 1 && U.rangesCountIn(c.seen, w.from, w.to) > 0);
  };
  // ---- end notes70 P2
  // Freeze the initial ranges when fresh data is visible. Only writes wait for the
  // quiet period: a busy second phone would otherwise classify new pages as old.
  const snapshotReading = () => {
    // once caught up with the server, with the pages still waiting on this phone (read offline earlier)
    // pages read on this phone today and still waiting, or read since the app started, are "now"; ones waiting from an
    // earlier day are "before"
    if (!autoSnap && D.fresh()) {
      autoSnap = new Map();
      const obx = D.outboxList ? D.outboxList() : [];
      const td = U.today();
      // Include my books here even before I give one a plan. Pages read
      // before this session must never tick today's quest just because the plan is new.
      for (const b of [...S.books.values(), ...S.myBooks.values()]) {
        const p = D.prog(b.id);
        let seen = (p && p.seen) || [];
        const mine = obx.filter((e) => e && e.b === b.id && e.seen && e.seen.length);
        for (const e of mine) if (e.day && e.day < td) seen = U.rangesAdd(seen, e.seen);
        for (const e of mine) if (!(e.day && e.day < td)) for (const q of e.seen) seen = U.rangesRemove(seen, q, q);
        for (const r of autoNow.get(b.id) || []) seen = U.rangesRemove(seen, r[0], r[1]);
        const r = p || seen.length ? G.readRanges(b, Object.assign({}, p, { seen })) : [];
        if (p || r.length) autoSnap.set(b.id, r);
      }
    }
  };
  let reconciling = false;
  const reconcileMine = async () => {
    if (reconciling || !D.canWrite() || !D.joined() || !S.loaded.books || !S.loaded.prog) return;
    reconciling = true;
    const books = [...S.books.values(), ...A.MyPlan.books()];
    snapshotReading();
    try {
      for (const b of books) {
        const p = D.prog(b.id);
        // a cheap look first; the patch itself is worked out inside the save queue, from the copy a save queued
        // before it left (a «خلّصته» on its way would otherwise be dropped by a patch made before it)
        if (p && V.reconcileDone(b, p)) await D.saveProg(b.id, (c) => V.reconcileDone(D.book(b.id) || b, c));
        await V.autoDone(b);
      }
    } catch (e) {
      console.warn('reconcile', e);
    }
    reconciling = false;
  };
  let reconT = 0;
  D.onChange(() => {
    if (!autoSnap && D.canWrite() && D.joined() && S.loaded.books && S.loaded.prog && S.loaded.myBooks && S.loaded.myProg) snapshotReading();
    clearTimeout(reconT);
    reconT = setTimeout(reconcileMine, 1200);
  });

  V.writeTake = (bookId, wid, existing) => {
    const book = S.books.get(bookId);
    const w = G.wirds(book).find((x) => x.id === wid);
    // the box first; what the portion covered folds into one row under it (the same list, opened in place)
    const cov = A.Hd && w ? A.Hd.cover(bookId, w) : null;
    const nCov = cov ? cov.cont.length + cov.inside.length : 0;
    const covHtml = nCov ? A.Hd.coverHtml(bookId, w, { title: false }) : '';
    V.sheet({
      title: L(`خلاصتي في الورد ${L.num(w ? w.n : '')}`, `My takeaway • Portion ${w ? w.n : ''}`),
      html: `<textarea id="take-text" rows="5" dir="auto" maxlength="${U.MAX.take}" autofocus placeholder="${L('إيه أكتر فكرة فرقت معاك؟', 'What idea stayed with you?', 'ما الفكرة التي أثّرت فيك أكثر؟')}">${esc(existing ? existing.text : U.store.get(`draft:take:${bookId}:${wid}`, ''))}</textarea>
        ${covHtml ? `<details class="tk-cov"><summary>${icon('list')}<span>${L(L.count(nCov, 'heading'), L.count(nCov, 'heading'), L.count(nCov, 'heading', 'nom'))}</span>${icon('down', 'tk-chev')}</summary>${covHtml}</details>` : ''}
        <div class="row-btns end"><button class="btn" data-save>${icon('check')}${L('انشر الخلاصة', 'Share takeaway')}</button></div>`,
      onMount: (body, api) =>
        body.addEventListener('click', async (e) => {
          if (!e.target.closest('[data-save]')) return;
          const text = body.querySelector('#take-text').value.trim();
          if (text.length < 3) return U.toast(L('اكتب كلمتين على الأقل', 'Write a few words first'), 'warn');
          const draftKey = `draft:take:${bookId}:${wid}`;
          U.store.set(draftKey, text);
          api.close();
          const id = existing ? existing.id : D.newId();
          await D.set(`notes/${id}`, V.clean(Object.assign({}, existing || {}, { b: bookId, wid, kind: 'take', text, page: w ? w.to : null, rect: null, by: S.me, at: existing ? existing.at : U.nowIso(), likes: existing ? existing.likes || {} : {}, replies: existing ? existing.replies || {} : {} })));
          U.store.del(draftKey);
          if (!existing) U.xpPop(G.XP.take, L('خلاصة', 'Takeaway'));
          if (!existing && A.Use) A.Use.hit('take.new');
        }),
    });
  };

  /* «خلّصت الكتاب»: a circle book (Today's card, the reader) or one of mine (the reader). Saved the same way for both;
     a private book then offers my shelf (V.shelvePrivate), a circle book its own sheet with the rating. */
  V.finishBook = async (bookId) => {
    const priv = D.isPrivate(bookId);
    const book = priv ? S.myBooks.get(bookId) : S.books.get(bookId);
    if ((priv && !book) || !D.canWrite()) return;
    const finished = U.nowIso();
    await D.saveProg(bookId, () => ({ finished, last: book.pages }));
    const card = A.ExpQuote && A.ExpQuote.finish(book, finished);
    if (!card) {
      U.confetti(priv ? 1.2 : 1.6);
      U.chime('big');
    }
    if (priv) return V.shelvePrivate(bookId, true, card);
    V.rateTogether(bookId, { fin: true, card });
  };
  /* notes63 B6-4: the rating sheet of a circle book, split out of V.finishBook so the book's page can open it later
     («قيّم الكتاب واكتب رأيك», «عدّل» on my review, reviews.js). `fin`: just finished (the title «خلّصت الكتاب!» and
     the XP line; the confetti and the chime are V.finishBook's). Else «قيّم الكتاب», filled with my stars and words
     when I have them; saving updates my together shelf item (never a second one) or makes it. */
  /* My shelf item of a circle book, the one its rating goes on (null: none yet). notes63 B8-1: linked to it
     (`together`), or (V.shelfItems shows it linked) the same title and author on my shelf, which the rating takes over
     instead of adding a second one. notes63 B9-1: or, when nothing is linked, my item with the same title and author
     (not one linked to another book here), so a rating never adds a second item */
  const rateItem = (bookId) => {
    const book = S.books.get(bookId);
    const all = V.shelfItems ? V.shelfItems(S.me) : [];
    const bk = A.Imp.key(book.title, book.author);
    return all.find((x) => x.together === bookId && !x.virtual) || all.find((x) => !x.virtual && (!x.together || !S.books.has(x.together)) && A.Imp.key(x.title, x.author) === bk) || null;
  };
  /* Save my stars and words of a circle book on that item, or make it (n68 أفكار ٤٢: the shelf sheet's stars use it
     too, with the words I had). The item is looked up at save time, so a second tap never makes a second item. */
  V.saveTogetherRate = async (bookId, rating, review) => {
    const book = S.books.get(bookId);
    if (!book) return;
    const mine = rateItem(bookId);
    // B8-2: the month I finished it (`prog.finished`), not the month I rate it in (rating later is B6-4's way)
    const month = U.isoKey((D.prog(bookId) || {}).finished || U.nowIso()).slice(0, 7);
    if (review === undefined) review = (mine && mine.review) || '';
    if (mine) {
      // the stored item may be a manual «عايز أقرأه» / «بقرأه» of this book: it becomes the circle's, read
      const st = ((S.shelf.get(S.me) || {}).items || {})[mine.id] || {};
      const patch = { rating, review };
      if (st.together !== bookId) patch.together = bookId;
      if ((D.prog(bookId) || {}).finished && st.status !== 'read') Object.assign(patch, { status: 'read', finished: month });
      await V.saveShelfItem(mine.id, patch);
    } else await V.saveShelfItem(null, { title: book.title, author: book.author || '', status: 'read', rating, review, finished: month, pages: book.pages, together: bookId, tags: [] });
  };
  V.rateTogether = (bookId, o = {}) => {
    const book = S.books.get(bookId);
    if (!book || !D.canWrite()) return;
    const mine = rateItem(bookId);
    const r0 = (mine && +mine.rating) || 0;
    V.sheet({
      title: o.fin ? L('خلّصت الكتاب!', 'Book finished!', 'أنهيت الكتاب!') : L('قيّم الكتاب', 'Rate the book', 'قيّم الكتاب'),
      cls: o.card ? 'celebrate eq-finish' : o.fin ? 'celebrate' : 'celebrate rate-book',
      html: o.card ? o.card.html(r0, mine && mine.review) : `<div class="celeb">${V.cover(book, o.fin ? 'lg spin-in' : 'lg')}<h2 dir="auto">${esc(book.title)}</h2>
        ${o.fin ? `<div class="xp-lines"><span class="gold-t">${L('خاتم الكتاب', 'Book finisher')} <b>${L.xp(G.XP.book)}</b></span></div>` : ''}
        ${/* B12-6: the stars and the box say «rate and review»; where it goes, only when it isn't on my shelf yet */ o.fin || !mine ? `<p>${L('هيتحط في مكتبتك تحت «قريته»', "It goes on your shelf under 'Read'", 'سنضعه في مكتبتك تحت «قرأته»')}</p>` : ''}
        ${V.stars(r0, true, 'fin-stars')}
        <textarea id="fin-review" rows="3" dir="auto" maxlength="${U.MAX.review}" placeholder="${L('رأيك في سطرين (اختياري)', 'Your review (optional)')}">${esc((mine && mine.review) || '')}</textarea>
        <div class="row-btns center"><button class="btn" data-save autofocus>${o.fin || !mine ? L('احفظ في مكتبتي', 'Save to my shelf') : L('احفظ', 'Save')}</button></div></div>`,
      onMount: (body, api) => {
        if (o.card) o.card.mount(body, api);
        V.bindStars(body);
        body.addEventListener('click', async (e) => {
          if (!e.target.closest('[data-save]')) return;
          const rating = +body.querySelector('#fin-stars').dataset.v || 0;
          const review = body.querySelector('#fin-review').value.trim();
          // B8-3: closes once saved; a failed save keeps the stars and the words
          await V.sheetSave(e.target.closest('[data-save]'), api, () => V.saveTogetherRate(bookId, rating, review));
        });
      },
    });
  };

  V.bindStars = (root) => {
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-star]');
      if (!b) return;
      const wrap = b.closest('.stars');
      const v = +b.dataset.star === +wrap.dataset.v ? 0 : +b.dataset.star;
      wrap.dataset.v = v;
      wrap.querySelectorAll('.st').forEach((s, i) => s.classList.toggle('on', i < v));
    });
  };

  V.toggleMark = async (bookId, page, quiet) => {
    if (!D.canWrite()) return;
    await D.mutate(`data/users/${S.me}/priv`, () => {
      const cur = S.priv || {};
      const marks = Object.assign({}, cur.marks || {});
      const bm = Object.assign({}, marks[bookId] || {});
      if (bm[page]) delete bm[page];
      else bm[page] = U.nowIso();
      marks[bookId] = bm;
      return Object.assign({}, cur, { marks });
    });
    if (!quiet) U.toast(L('اتحفظت', 'Saved', 'تم الحفظ'));
  };

  /* ---------- global click handling for data-go / data-act shared actions ---------- */
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]');
    if (g && !e.defaultPrevented) {
      e.preventDefault();
      const to = g.dataset.go;
      const opts = {};
      if (g.dataset.uid) opts.uid = g.dataset.uid;
      if (g.dataset.tab) opts.tab = g.dataset.tab;
      if (g.dataset.ch) opts.ch = g.dataset.ch;
      V.go(to, opts);
      return;
    }
    const a = e.target.closest('[data-act]');
    if (!a || a.closest('#reader')) return;
    const act = a.dataset.act;
    if (act === 'lang') {
      if (a.dataset.l) L.set(a.dataset.l);
      else L.toggle();
      const app = document.getElementById('app');
      app.innerHTML = '';
      if (A.R.isOpen()) {
        const c = A.R.current();
        A.R.close(true);
        V.render(true);
        A.R.open(c.bookId, { page: c.page });
      } else V.render(true);
    } else if (act === 'read') {
      A.R.open(a.dataset.b, a.dataset.p ? { page: +a.dataset.p, wird: !!a.dataset.wird } : {});
    } else if (act === 'mark-wird') V.markWird(a.dataset.b, a.dataset.w);
    else if (act === 'unmark-wird') V.unmarkWird(a.dataset.b, a.dataset.w);
    else if (act === 'poke') V.poke(a.dataset.to, a.dataset.kind || 'poke', { b: a.dataset.b, wid: a.dataset.w, why: a.dataset.why });
    else if (act === 'dismiss-poke') V.dismissPoke(a.dataset.id);
    else if (act === 'open-note') V.openNote(a.dataset.nid);
    else if (act === 'like') V.like(a.dataset.nid);
    else if (act === 'member') V.go('me', { uid: a.dataset.uid });
    else if (V.actions && V.actions[act]) V.actions[act](a, e);
  });
  V.actions = {};
  V.actions['out-undo'] = (a) => V.outUndo(a); // «رجّعها» after «وقفت هنا» marked the pages before it
  V.actions['hud-sheet'] = () => V.hudSheet();
  V.actions['cover-big'] = (a) => V.coverBig(a.querySelector('.cover'));
  V.actions['back-to'] = (a) => V.backTo(a.dataset.fall || 'books', !!a.dataset.fb); // V.backPill
  V.actions['pick-open'] = (a) => {
    const act = a.dataset.pk, cur = a.dataset.cur;
    let opts = [];
    try {
      opts = JSON.parse(a.dataset.opts || '[]');
    } catch (e) {}
    // «التقليب»: three pictures side by side
    if (act === 'rd-paged') return void V.menu(opts.map(([k, t]) => ({ cls: k === cur ? 'on' : '', v: k, t: V.wayGlyph(k) + `<b>${t}</b>`, fn: () => V.actions[act]({ dataset: { v: k } }) })), a.dataset.t || undefined, 'way-menu');
    // a choice may carry a line saying what it does: [key, name, what]
    V.menu(opts.map(([k, t, d]) => ({ ic: 'check', cls: k === cur ? 'on' : 'blank', v: k, t: d ? `${t}<small class="mi-d">${d}</small>` : t, fn: () => V.actions[act] && V.actions[act]({ dataset: { v: k } }) })), a.dataset.t || undefined);
  };
  V.actions.badge = (a) => V.badgeSheet(a.dataset.g, a.dataset.uid || S.me);
  V.badgeSheet = (g, uid0) => {
    const uid = uid0 || S.me;
    const s = G.of(uid);
    const grp = G.badgeGroups(s).find((x) => x.g === g);
    if (!grp) return;
    const others = D.memberIds().filter((u) => u !== uid);
    const holders = (b) => others.filter((u) => (G.of(u).badges || []).some((x) => x.got && x.b.id === b.id));
    const show = grp.top || grp.tiers[0];
    /* climb52 me-r4-7: where I am is said once, large, under the medal («٢٠ يوم»); each locked level's row says only its
       goal («٣٠ يوم»), in one fixed column at its bar's end, on the bar's line */
    const UNIT = { pages: 'page', marathon: 'page', streak: 'day', days: 'day', together: 'day', offread: 'day', hours: 'hour', wirds: 'wird', ontime: 'wird', books: 'book', notes: 'note', heads: 'heading' };
    const amount = (n) => (UNIT[g] ? L.count(n, UNIT[g]) : L.num(n));
    const next = grp.tiers.find((x) => !x.got);
    /* climb52 me-p-2: where the number is a record, not a running total, it says so under it (the streak badge's is the
       longest streak, not the one in the top bar) */
    const KIND = { streak: ['أطول سلسلة', 'Longest streak', 'أطول سلسلة'], marathon: ['أحسن يوم', 'Best day', 'أفضل يوم'] };
    /* climb52 me-r5-6: the sheet's title names the family («السلسلة»), not its first level (that level's row says its own
       name right under it); a family of one keeps the badge's name. Each level: its name and a small tinted
       pill for the level; an earned one has «✓ اتفتح» at the row's end; a locked one is a bar with my count of its goal
       at its end («٢٠ من ١٠٠ يوم», me-fix-2), in a fixed column so the bars line up (climb52 me-r3-8, me-r4-7). */
    const FAM = {
      pages: ['الصفحات', 'Pages', 'الصفحات'], streak: ['السلسلة', 'Streak', 'السلسلة'], days: ['أيام القراية', 'Reading days', 'أيام القراءة'],
      marathon: ['الماراثون', 'Marathon', 'الماراثون'], hours: ['ساعات القراية', 'Reading hours', 'ساعات القراءة'], wirds: ['الأوراد', 'Portions', 'الأوراد'],
      ontime: ['في الميعاد', 'On time', 'في الموعد'], pioneer: ['الأول في الحلقة', 'First in the circle', 'الأول في الحلقة'], books: ['الكتب', 'Books', 'الكتب'],
      notes: ['الملاحظات', 'Notes', 'الملاحظات'], quotes: ['الاقتباسات', 'Quotes', 'الاقتباسات'], questions: ['الأسئلة', 'Questions', 'الأسئلة'],
      takes: ['الخلاصات', 'Takeaways', 'الخلاصات'], talk: ['النقاش', 'Discussion', 'النقاش'], loved: ['إعجابات ملاحظاتك', 'Likes on your notes', 'إعجابات ملاحظاتك'],
      generous: ['إعجاباتك', 'Likes you give', 'إعجاباتك'], cheer: ['التشجيع', 'Cheering', 'التشجيع'], voter: ['التصويت', 'Voting', 'التصويت'],
      shelf: ['مكتبتك', 'Your shelf', 'مكتبتك'], critic: ['الآراء', 'Reviews', 'المراجعات'], quests: ['المهام', 'Quests', 'المهام'],
      level: ['المستوى', 'Level', 'المستوى'], boss: ['الزعماء', 'Bosses', 'الزعماء'], bigchest: ['الصندوق الكبير', 'Big chest', 'الصندوق الكبير'],
      gifts: ['الهدايا', 'Gifts', 'الهدايا'], pranks: ['المقالب', 'Pranks', 'المقالب'], reacts: ['التفاعل', 'Reactions', 'التفاعل'],
      chars: ['الشخصيات', 'Characters', 'الشخصيات'], offread: ['أيام الإجازة', 'Days off', 'أيام الإجازة'], heads: ['الفهرس', 'Contents', 'الفهرس'],
      together: ['الحلقة كاملة', 'The whole circle', 'الحلقة كاملة'],
    };
    if (g === 'boss' && A.Arena && A.Arena.current().family) FAM.boss = A.Arena.current().family;
    /* notes67 UI climb area 7 r1 #7: under the longest streak, the one going now (the top bar's: days, or weeks when the
       streak is weekly), with its flame */
    const sv = g === 'streak' ? G.streakView(uid) : null;
    const nowLine = sv ? `<p class="bd-cur">${icon('flame')}<span>${uid === S.me ? L('سلسلتك دلوقتي', 'Your streak now', 'سلسلتك الآن') : L('السلسلة دلوقتي', 'Streak now', 'السلسلة الآن')} <b>${L.streak(sv)}</b></span></p>` : '';
    V.sheet({
      title: esc(grp.tiers.length > 1 && FAM[g] ? L(...FAM[g]) : L(...show.b.t)),
      html: `<div class="bd-sheet">
        <div class="bd-hero">${V.badgeIcon(show.b, !!grp.top, 'lg')}
          ${next ? `<p class="bd-now">${amount(next.v)}</p>${KIND[g] ? `<small class="bd-now-k">${L(...KIND[g])}</small>` : ''}` : ''}${nowLine}
          ${grp.top ? '' : `<p class="muted">${L('لسه ما اتفتحش', 'Not earned yet', 'مغلق حتى الآن')}</p>`}</div>
        <p class="bd-tip">${icon(grp.tic || 'info')}<span>${esc(L(...grp.tip).replace(/\.$/, ''))}</span></p>
        <ol class="bd-tiers">${grp.tiers
          .map((x) => {
            const h = holders(x.b);
            // who in the circle has a level; names stay for screen readers and on hover
            const names = h.map((u) => D.name(u)).join('، ');
            const faces = h.length ? h.slice(0, 6).map((u) => D.avatar(u, 'xs')).join('') : '';
            const whoT = h.length === 1 ? esc(D.name(h[0])) : L(`${L.num(h.length)} من الحلقة`, `${h.length} in the circle`);
            /* me-fix-2: every level as the earned one: who has it (faces + «٣ من الحلقة», or the one name) on the line
               under its name, and a locked level's bar ends in my count of its goal («٢٠ من ١٠٠ يوم»; a bare «١٠٠ يوم»
               read as reached, and a friend's face sat over the count) */
            const who = h.length ? `<span class="bd-who" title="${esc(names)}">${faces}<small>${whoT}</small></span>` : '';
            // notes67 UI climb area 7 r2 #4: the level in progress (`cur`, a lapis edge) stands out from the far ones (`far`)
            return `<li class="${x.got ? 'got' : x === next ? 'cur' : 'far'}">${V.badgeIcon(x.b, x.got, 'sm')}
              <div><span class="bd-name"><b>${esc(L(...x.b.t))}</b><i class="bd-tier t${x.b.tier || 1}">${V.tierName(x.b.tier)}</i>${x.got ? `<small class="jade-t bd-ok">${icon('check')}${L('اتفتح', 'Earned', 'مفتوح')}</small>` : ''}</span>
                ${who}
                ${x.got ? '' : `<div class="bd-prog">${V.bar(x.v / x.b.n, 'gold')}<small>${L(`${L.num(x.v || 0)} من ${amount(x.b.n)}`, `${x.v || 0} of ${amount(x.b.n)}`)}${/* n68 أفكار ٤١: the level in progress names what its count is (the longest streak, not the one going now) */ g === 'streak' && x === next ? `<span class="bd-k">${L(...KIND.streak)}</span>` : ''}</small></div>`}
              </div></li>`;
          })
          .join('')}</ol>
        ${/* notes67 UI climb area 7 r1 #7: the sheet ends in one full-width main button, as every sheet does */ ''}<div class="row-btns foot"><button class="btn" data-close>${L('تمام', 'OK', 'حسنًا')}</button></div>
      </div>`,
    });
  };

  /* Pull down at the top of «اليوم» or «الحلقة» to fetch what's new (and send anything still waiting). */
  const ptrReset = (function pullToRefresh() {
    let y0 = null, dy = 0, el = null, busy = false;
    const canPull = () => !busy && window.scrollY <= 0 && !V.sheets.length && !A.R.isOpen() && ['home', 'circle'].includes(V.state.route) && S.phase !== 'loading';
    const mark = () => {
      if (!el) {
        el = document.createElement('div');
        el.className = 'ptr';
        el.innerHTML = '<span class="star8 gold"></span>';
        document.body.appendChild(el);
      }
      return el;
    };
    function reset() {
      y0 = null;
      dy = 0;
      if (!el) return;
      el.classList.remove('on', 'ready', 'spin');
      el.style.setProperty('--pull', '0px');
    }
    document.addEventListener('touchcancel', reset, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) reset(); });
    document.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return reset();
      y0 = canPull() ? e.touches[0].clientY : null;
      dy = 0;
    }, { passive: true });
    document.addEventListener('touchmove', (e) => {
      if (e.touches.length !== 1) return reset();
      if (y0 == null) return;
      dy = e.touches[0].clientY - y0;
      if (!canPull()) return reset();
      if (dy <= 0) return void (el && el.style.setProperty('--pull', '0px'));
      const m = mark();
      m.classList.add('on');
      m.classList.toggle('ready', dy > 90);
      m.style.setProperty('--pull', Math.min(dy * 0.5, 72) + 'px');
    }, { passive: true });
    document.addEventListener('touchend', async () => {
      if (y0 == null) return;
      if (!el || dy <= 90 || !canPull()) return reset();
      y0 = null;
      busy = true;
      el.classList.add('spin');
      el.style.setProperty('--pull', '56px');
      U.buzz('soft');
      try {
        await Promise.all([A.P && A.P.resync ? A.P.resync() : null, D.flushOutbox ? D.flushOutbox() : null, new Promise((r) => setTimeout(r, 600))]);
      } finally {
        busy = false;
        reset();
        V.render();
      }
    }, { passive: true });
    return reset;
  })();

  window.addEventListener('hashchange', () => {
    if (V._silentHash) {
      V._silentHash = false;
      return;
    }
    if (Date.now() - (A.P.dlAt || 0) < 2500 && (location.hash || '').slice(1) === V.state.route) return; // a download, not a move
    if (A.R.isOpen()) A.R.close(true);
    V.fromHash();
    V.render(true);
  });
})();
