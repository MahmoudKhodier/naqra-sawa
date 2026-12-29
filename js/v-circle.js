/* The circle (leaderboard, members, chat, invite) and profiles (level, badges, heatmap, settings). */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const S = A.S;
  const D = A.D;
  const G = A.G;
  const V = A.V;
  const esc = U.esc;
  const icon = U.icon;

  /* Keep the original 'board' route for game links, including Today's garden. */
  V.screens.circle = (opts = {}) => {
    const c = S.circle || {};
    // «المجلس» (owner, 2026-12-04): one stream of every message in the circle (majlis.js); its badge is one total
    const chatUnread = V.mjUnread ? V.mjUnread() : V.unread('_c', 'gen');
    const segs = [
      ['news', L('الأخبار', 'News', 'الأخبار')],
      ['chat', L('المجلس', 'Majlis', 'المجلس'), chatUnread],
      ['members', L('الأعضاء', 'Members', 'الأعضاء')],
      ['board', L('الملعب', 'Play', 'الملعب')],
    ];
    const seg = segs.some(([k]) => k === opts.seg) ? opts.seg : 'news';
    let body = '';
    if (seg === 'news') body = newsSeg();
    else if (seg === 'chat') body = V.majlisSeg ? V.majlisSeg(opts) : `<section class="card chat">${V.thread('_c', 'gen', { cls: 'tall', placeholder: L('اكتب للحلقة…', 'Write to the circle…') })}</section>`;
    else if (seg === 'members') body = membersSeg(opts.board || 'week', boardBy());
    else body = V.sections('circle-board', {});
    /* notes70 (أفكار ٣١ «ب», owner's pick): the head is one row, the name (one line, ellipsized) and «⋯» only. «اعزم»
       and ✏️ live in «⋯» («اعزم صحابك», «بيانات الحلقة»); «٥ أعضاء • الشعار» is the top line of «الأعضاء» */
    return `<div class="circle">
      <header class="circle-head">
        <div class="ch-t"><h1 dir="auto" title="${esc(c.name || '')}">${esc(c.name || L('حلقة القراءة', 'Reading Circle'))}</h1></div>
        <button class="ib round" data-act="circle-more" aria-label="${L('اختيارات الحلقة', 'Circle options', 'خيارات الحلقة')}">${icon('more')}</button>
      </header>
      <nav class="segs" role="tablist" aria-label="${L('أقسام الحلقة', 'Circle sections')}">${segs
        .map(([k, t, n]) => `<button role="tab" aria-selected="${k === seg}" class="${k === seg ? 'on' : ''}" data-act="circle-seg" data-seg="${k}">${t}${n ? `<i class="nv-b">${L.num(Math.min(n, 99))}</i>` : ''}</button>`)
        .join('')}</nav>
      <div class="circle-body seg-${seg}">${body}</div>
    </div>`;
  };
  V.actions['circle-seg'] = (a) => V.go('circle', { seg: a.dataset.seg });
  V.actions['circle-more'] = () => {
    const canAdmin = (S.isOwner || S.canEdit) && D.canWrite();
    const items = [];
    if (canAdmin) items.push({ ic: 'edit', cls: 'cm-edit', t: L('بيانات الحلقة', 'Circle details', 'بيانات الحلقة'), fn: () => V.actions['edit-circle']() });
    items.push({ ic: 'calendar', t: L('أيام الإجازة', 'Days off', 'أيام الإجازة'), fn: () => V.offSheet() });
    // «جلسة الكتاب» (session.js): under «المجلس»'s book filter, for that book
    const o = (V.state && V.state.opts) || {};
    const fb = o.seg === 'chat' && o.mb && S.books.has(o.mb) ? o.mb : '';
    // circle-r6-12: a session is a meeting at a set time (session.js), not the voice room (its link, «أوضة الصوت» in the
    // details): the clock, so the two no longer share the headphones and read as one thing under two names
    if (A.Sess && A.Sess.canAdd && A.Sess.canAdd(fb)) items.push({ ic: 'clock', cls: 'sess-new', t: L('جلسة جديدة', 'New session', 'جلسة جديدة'), fn: () => A.Sess.sheet(fb) });
    items.push({ ic: 'share', cls: 'cm-invite', t: L('اعزم صحابك', 'Invite friends', 'ادعُ أصدقاءك'), fn: () => V.actions.invite && V.actions.invite() });
    if (V.circleMenu) items.push({ ic: 'users', t: L('حلقاتي', 'My circles', 'حلقاتي'), fn: () => V.actions['circle-menu']() });
    items.push({ ic: 'bolt', t: L('إزاي أكسب XP؟', 'How do I earn XP?', 'كيف أكسب XP؟'), fn: () => V.actions['xp-help']() });
    // the same steps as Settings › الحلقة (the owner first picks who takes the circle; owner, 2026-12-03)
    if (A.P.role && A.P.role() && V.actions['leave-circle']) items.push({ ic: 'logout', cls: 'leave', danger: true, t: L('اخرج من الحلقة', 'Leave the circle', 'غادر الحلقة'), fn: () => V.actions['leave-circle']() });
    V.menu(items);
  };

  // notes67 UI climb area 6 r1 #1: the search, «كل الناس» and the kind chips sit right under «في القراية», above the
  // pinned card (they sat between it and the cards they filter); the rows themselves are unchanged
  function newsSeg() {
    const feed = newsBlock();
    // Share the inbox receipts without adding a post to the feed or its totals.
    const showUpdates = !newsF.open && !newsF.q.trim() && !newsF.k && !newsF.u;
    return `${V.liveBlock ? V.liveBlock() : ''}
      ${feed ? feed.bar : ''}
      ${showUpdates ? V.pageUpdates(true) : ''}
      <div id="news-pins">${feed ? feed.pins : ''}</div>
      ${V.sections('circle-news', {})}
      ${feed ? feed.list : V.empty(L('مفيش أخبار لسه', 'No news yet', 'لا أخبار بعد'), '')}`;
  }

  /* ---------- «آخر الأخبار» (the circle's news; it used to live in v-home.js as V.feedBlock) ----------
     Search, a kind and a person narrow it down, in the filter bar the book's notes have (V.filterBar; owner, round 3:
     it was folded behind «دوّر وفلتر»). Highlights in a row from the same person in the same book
     fold into one card. «خلّص الورد» and the like are two calm lines: who and what, then the book and when. */
  const initialNews = () => ({ q: '', k: '', u: '', n: 20, open: false, includeHidden: false });
  const newsF = initialNews();
  const filterTitle = () => L('تصفية الأخبار', 'Filter news', 'تصفية الأخبار');
  // The private document already belongs to this member in this circle. Merge
  // only the types touched here, including explicit "show" actions made offline.
  let syncingNews = false, retryNews = 0;
  const currentCircle = () => !A.CIRCLE || !A.P?.circle || A.CIRCLE.id === A.P.circle()?.id;
  function syncNews() {
    if (syncingNews || retryNews || !D.joined() || !D.privReady() || !D.settled() || !D.canWrite() || !currentCircle()) return;
    const key = V.circleKey('newsHidden'), outbox = key + ':pending';
    const patch = U.store.get(outbox, {});
    // Import the old device setting once. A fresh install with no preference
    // must not wipe the choices already made on another device.
    const old = !S.priv?.newsHidden && U.store.get(key, []);
    if (Array.isArray(old)) {
      for (const k of old) if (!(k in patch)) patch[k] = true;
    }
    if (!Object.keys(patch).length) return;
    syncingNews = true;
    D.privUpdate(cur => {
      if (key !== V.circleKey('newsHidden') || !currentCircle()) return null;
      return {...cur, newsHidden: {...cur.newsHidden, ...patch}};
    }, {quiet:true}).then(() => {
      const rest = U.store.get(outbox, {});
      for (const k of Object.keys(patch)) if (rest[k] === patch[k]) delete rest[k];
      if (Object.keys(rest).length) U.store.set(outbox, rest);
      else U.store.del(outbox);
      syncingNews = false;
      if (Object.keys(rest).length) syncNews();
    }, () => {
      syncingNews = false;
      retryNews = setTimeout(() => { retryNews = 0; syncNews(); }, 30000);
    });
  }
  D.onChange(syncNews);
  window.addEventListener('online', () => { clearTimeout(retryNews); retryNews = 0; syncNews(); });
  function newsScope() {
    const key = V.circleKey('newsHidden');
    if (newsF.key !== key) {
      const saved = U.store.get(key, []);
      Object.assign(newsF, initialNews(), { key, hidden: new Set(Array.isArray(saved) ? saved : []) });
    }
    if (currentCircle() && S.priv?.newsHidden) {
      const prefs = {...S.priv.newsHidden, ...U.store.get(key + ':pending', {})};
      const hidden = new Set(Object.keys(prefs).filter(k => prefs[k]));
      if (hidden.size !== newsF.hidden.size || [...hidden].some(k => !newsF.hidden.has(k))) {
        newsF.hidden = hidden;
        resetHiddenSearch();
        U.store.set(key, [...hidden]);
      }
    }
    if (newsF.u && !D.memberIds().includes(newsF.u)) newsF.u = '';
  }
  /* The kind filter: the note kinds as on the book's notes and in the notebook (V.kindChips: same names, order,
     counts), then the news' own two: portions (finished portions and books, plan changes, days off) and books. */
  const newsKindOf = (x) => (x.kind === 'hls' ? 'hl' : x.kind === 'note' ? (x.n.kind ? V.kindOf(x.n) : 'hl') : x.kind === 'ink' ? 'ink' : x.kind === 'pics' ? 'pic' : x.kind === 'newbook' ? 'books' : x.kind === 'lib' || x.kind === 'shelf' ? 'lib' : 'wird');
  const newsExtra = () => [['ink', V.kindLabel('ink')], ...(A.Pics ? [['pic', V.kindLabel('pic')]] : []), ['wird', L('الأوراد', 'Portions', 'الأوراد')], ['books', L('كتب جديدة', 'New books', 'كتب جديدة')], ['lib', L('نشاط المكتبة', 'Shelf activity', 'نشاط المكتبة')]];
  /* notes63 B14-2: one card per member and day when they rate a book (`rateAt`: its stars or words changed, written by
     V.saveShelfItem) or move one into «قريته» (`readAt`), their own shelf books and the circle's alike. Left to the
     cards that already say it: the day a read book was added («جديد في المكتبة»: the same hour as `at`), a circle
     book's move («خلص الكتاب») and its rating on the day it was finished (that card carries the review, B6-5). A book
     read alone (`pv`, V.shelvePrivate) is never named; someone else's review of a circle book past my reach is locked. */
  const hourOf = (t) => String(t || '').slice(0, 13);
  function libItems() {
    const out = [];
    for (const sh of S.shelf.values()) {
      const u = sh.id;
      const byDay = new Map();
      for (const [id, it] of Object.entries(sh.items || {})) {
        if (!it || it.deleted) continue;
        const circ = !!(it.together && S.books.has(it.together));
        const evs = [];
        // a book read alone has no «جديد في المكتبة» card (it would name it): its card is here, unnamed
        if (it.pv && it.status === 'read' && (it.readAt || it.at)) evs.push(['read', it.readAt || it.at]);
        else if (it.readAt && it.status === 'read' && !circ && hourOf(it.readAt) !== hourOf(it.at)) evs.push(['read', it.readAt]);
        const rated = +it.rating > 0 || !!String(it.review || '').trim();
        const added = !it.pv && it.status === 'read' && !it.together && hourOf(it.rateAt) === hourOf(it.at); // «جديد في المكتبة» has it
        const finDay = circ && (D.prog(it.together, u) || {}).finished;
        if (it.rateAt && rated && !added && !(finDay && U.dkey(new Date(finDay)) === U.dkey(new Date(it.rateAt)))) evs.push(['rate', it.rateAt]);
        for (const [k, t] of evs) {
          const d = new Date(t);
          if (isNaN(d.getTime())) continue;
          const dk = U.dkey(d);
          if (!byDay.has(dk)) byDay.set(dk, new Map());
          const m = byDay.get(dk);
          const e = m.get(id) || { id, it, circ, t: '', read: false, rate: false };
          e[k] = true;
          if (t > e.t) e.t = t;
          m.set(id, e);
        }
      }
      for (const m of byDay.values()) {
        const list = [...m.values()].sort((a, b) => b.t.localeCompare(a.t));
        out.push({ t: list[0].t, kind: 'lib', u, list });
      }
    }
    return out;
  }
  const libTitle = (e) => (e.it.pv ? L('كتاب لوحده', 'A book read alone', 'كتاب منفرد') : e.it.title || '');
  const libLock = (u, e) => e.circ && V.reviewSpoils && V.reviewSpoils(u, e.it.together);
  /* «قلم» pages shared with the circle (col 'ink', S.ink; mine too): one card per person, book and day, its pages
     folded; pages past my reach («من غير حرق») fold only with each other, so a card is all open or all locked. */
  const inkSpoils = (d) => !!(V.isSpoiler && V.isSpoiler({ by: d.by, b: d.b, page: +d.page }));
  function inkItems() {
    const by = new Map();
    for (const d of (S.ink && S.ink.values()) || []) {
      if (!d || !d.by || !d.b || !(+d.page > 0) || !Array.isArray(d.s) || !d.s.length || !S.books.has(d.b)) continue;
      // a page brought back from a backup keeps the day it was drawn (`ra`, notes67 bug climb r6), not today
      const at = A.InkX ? A.InkX.iso(d.ra || d.at) : String(d.ra || d.at || '');
      if (!at) continue;
      const lock = inkSpoils(d);
      const k = [d.by, d.b, U.dkey(new Date(at)), lock ? 1 : 0].join('|');
      if (!by.has(k)) by.set(k, { t: at, kind: 'ink', u: d.by, b: d.b, list: [], top: d, lock });
      const g = by.get(k);
      g.list.push(d);
      if (at > g.t) (g.t = at), (g.top = d);
    }
    for (const g of by.values()) g.list.sort((a, b) => a.page - b.page);
    return [...by.values()];
  }
  function newsItems() {
    const items = [];
    const pinned = V.pinnedIds ? V.pinnedIds() : new Set(); // shown on top instead
    for (const n of S.notes.values()) if (!pinned.has(n.id) && S.books.has(n.b)) items.push({ t: n.at, kind: 'note', n, u: n.by });
    // my «ليا بس» notes on the circle's books, on my phone only (owner, 2026-12-24); what I brought in from a file isn't news
    for (const [id, n] of Object.entries((S.priv && S.priv.notes) || {})) if (n && n.at && S.books.has(n.b)) items.push({ t: n.at, kind: 'note', n: V.noteById(id), u: S.me, mine: true });
    for (const p of S.prog.values()) {
      const b = S.books.get(p.b);
      if (!b) continue;
      for (const [wid, t] of Object.entries(p.done || {})) {
        const w = G.wirds(b).find((x) => x.id === wid);
        if (w && t) items.push({ t, kind: 'wird', u: p.u, b, w });
      }
      if (p.finished) items.push({ t: p.finished, kind: 'book', u: p.u, b });
    }
    for (const sh of S.shelf.values()) {
      const groups = new Map();
      for (const [id, it0] of Object.entries(sh.items || {})) {
        if (!it0 || it0.deleted || it0.status !== 'read' || it0.together || !it0.at || it0.pv) continue; // B14-2: a book read alone isn't named
        const it = Object.assign({}, it0, { id }); // notes64 A3: the id, so a tap opens that item
        const k = String(it.at).slice(0, 13);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(it);
      }
      for (const list of groups.values()) items.push({ t: list[0].at, kind: 'shelf', u: sh.id, list });
    }
    items.push(...libItems()); // B14-2
    for (const b of S.books.values()) if (b.addedAt) items.push({ t: b.addedAt, kind: 'newbook', u: b.addedBy, b });
    if (A.Off) for (const o of A.Off.items()) items.push({ t: o.at, kind: 'off', u: o.by, o });
    items.push(...inkItems());
    if (A.Pics) items.push(...A.Pics.newsItems()); // pictures: a card per person, book and day (R3, pics.js)
    if (A.Sess) items.push(...A.Sess.events()); // «جلسة الكتاب» (session.js)
    items.sort((a, b) => String(b.t).localeCompare(String(a.t)));
    // fold highlights in a row (same person and book, within 6 hours) into one card; ones on pages I haven't
    // reached («من غير حرق») fold only with each other, so a card is all open or all locked
    const out = [];
    const spoils = (n) => !!(V.isSpoiler && V.isSpoiler(n));
    for (const x of items) {
      const isHl = x.kind === 'note' && !x.mine && (!x.n.kind || x.n.kind === 'hl');
      const prev = out[out.length - 1];
      if (isHl && prev && !prev.mine && (prev.kind === 'hls' || (prev.kind === 'note' && (!prev.n.kind || prev.n.kind === 'hl'))) && prev.u === x.u && (prev.kind === 'hls' ? prev.list[0] : prev.n).b === x.n.b && spoils(prev.kind === 'hls' ? prev.list[0] : prev.n) === spoils(x.n) && new Date(prev.t0 || prev.t) - new Date(x.t) < 6 * 36e5) {
        if (prev.kind === 'note') out[out.length - 1] = { t: prev.t, t0: x.t, kind: 'hls', u: x.u, list: [prev.n, x.n] };
        else (prev.list.push(x.n), (prev.t0 = x.t));
        continue;
      }
      out.push(x);
    }
    return out;
  }
  const newsText = (x) => {
    const parts = [D.name(x.u)];
    if (x.kind === 'note') parts.push(V.isSpoiler && V.isSpoiler(x.n) ? '' : x.n.text || '', x.mine ? V.markedWords(x.n) : '', (D.book(x.n.b) || {}).title || '');
    else if (x.kind === 'hls') parts.push(...x.list.map((n) => (V.isSpoiler && V.isSpoiler(n) ? '' : n.text || '')), (D.book(x.list[0].b) || {}).title || '');
    else if (x.kind === 'shelf') parts.push(...x.list.map((it) => `${it.title || ''} ${it.author || ''}`));
    else if (x.kind === 'lib') parts.push(...x.list.map((e) => (e.it.pv ? libTitle(e) : `${e.it.title || ''} ${e.it.author || ''} ${libLock(x.u, e) ? '' : e.it.review || ''}`)));
    else if (x.kind === 'ink') parts.push(V.kindLabel('ink'), x.lock || !A.InkX ? '' : x.list.map((d) => A.InkX.words(d)).join(' '), (D.book(x.b) || {}).title || '');
    else if (x.kind === 'pics') parts.push(A.Pics.newsText(x));
    else if (x.kind === 'sess') parts.push(A.Sess.newsWhat(x), (S.books.get(x.s.b) || {}).title || '', x.s.note || '');
    else if (x.b) parts.push(x.b.title || '');
    return parts.join(' ').toLowerCase();
  };
  // Pinned posts count towards the same filtered totals, but stay above the feed.
  function newsResults() {
    const q = newsF.q.trim().toLowerCase();
    const pins = V.pinnedIds();
    const all = newsItems();
    for (const id of pins) {
      const n = S.notes.get(id);
      if (n) all.push({ kind: 'note', u: n.by, n, pinned: true });
    }
    const pool = all.filter((x) => (!newsF.u || x.u === newsF.u) &&
      ((q && newsF.includeHidden) || (!newsF.hidden.has(newsKindOf(x)) && !(x.mine && newsF.hidden.has('mine')))) && (!q || newsText(x).includes(q)));
    const matches = pool.filter((x) => !newsF.k || newsKindOf(x) === newsF.k);
    const visible = new Set(matches.filter((x) => x.pinned).map((x) => x.n.id));
    const extra = q && newsF.hidden.size ? `<button class="pill nf-include" data-act="news-include" aria-pressed="${newsF.includeHidden}">${icon(newsF.includeHidden ? 'check' : 'search')}${L('دوّر في الأنواع المخفية كمان', 'Include hidden types in search', 'ابحث في الأنواع المخفية أيضًا')}</button>` : '';
    const none = `<div class="feed-none muted">${L('مفيش أخبار بالشكل ده', 'Nothing matches', 'لا أخبار مطابقة')} <button class="pill" data-act="${q ? 'news-q-x' : 'news-who'}">${q ? L('امسح البحث', 'Clear search', 'امسح البحث') : filterTitle()}</button></div>`;
    return {
      chips: newsChips(pool),
      pins: extra + V.pinnedBlock(visible),
      body: matches.length ? newsList(matches.filter((x) => !x.pinned)) : all.length || newsF.hidden.size || q || newsF.k || newsF.u ? none : '',
    };
  }
  function newsList(list) {
    const top = list.slice(0, newsF.n);
    // activity lines in a row (portions done, books, days off) share one quiet card, so notes stand out between them
    let html = '', run = '';
    for (const x of top) {
      const h = newsItem(x);
      if (/^<div class="ev[ "]/.test(h)) run += h;
      else {
        if (run) html += `<div class="ev-run">${run}</div>`;
        run = '';
        html += h;
      }
    }
    if (run) html += `<div class="ev-run">${run}</div>`;
    return html + (list.length > top.length ? `<button class="btn ghost sm feed-more" data-act="news-more">${L(`اعرض أكتر (${L.num(list.length - top.length)})`, `Show more (${list.length - top.length})`, `اعرض المزيد (${L.num(list.length - top.length)})`)}</button>` : '');
  }
  // the kind chips, counted on what the person and the words leave, so the numbers add up to «الكل»
  const newsChips = (pool) => {
    const n = (k) => pool.filter((x) => newsKindOf(x) === k).length;
    return V.kindChips({ list: pool, cur: newsF.k, act: 'news-k', attr: 'data-k', all: '', cls: 'feed-k', kindOf: (x) => { const k = newsKindOf(x); return V.NOTE_KINDS.includes(k) ? k : ''; }, extra: newsExtra().map(([v, t]) => [v, t, n(v)]) });
  };
  function newsBlock() {
    newsScope();
    const { body, pins, chips } = newsResults();
    if (!body && !pins) return null;
    const ph = L('دوّر في الأخبار', 'Search the news', 'ابحث في الأخبار');
    const count = newsF.hidden.size;
    const whoT = newsF.u ? D.name(newsF.u) : L('كل الناس', 'Everyone', 'الجميع');
    const title = esc([filterTitle(), whoT, count ? L(`مخفي ${L.num(count)}`, `${count} hidden`, `المخفي ${L.num(count)}`) : ''].filter(Boolean).join(' · '));
    const who = `<button type="button" class="nb-r nb-who news-who${newsF.u || count ? ' set' : ''}" data-act="news-who" aria-haspopup="dialog" aria-label="${title}" title="${title}">${newsF.u ? D.avatar(newsF.u, 'xs') : icon('sliders')}${count ? `<b aria-hidden="true">${L.num(count)}</b>` : ''}</button>`;
    // two parts (n67 area 6 #1): the bar goes above the pinned card, the list below it; both keep `.feed`
    return {
      bar: `<div class="feed news-top">${V.searchRow({ id: 'news-q', value: newsF.q, ph, open: newsF.open, clear: 'news-q-x', before: who, chips })}</div>`,
      pins,
      list: `<section class="feed" aria-label="${L('آخر الأخبار', 'Latest', 'آخر الأخبار')}"><div id="news-list">${body}</div></section>`,
    };
  }
  V.actions['news-q-x'] = () => {
    newsF.q = '';
    resetHiddenSearch();
    newsF.n = 20;
    newsF.open = false;
    V.render();
    const b = document.querySelector('.news-bar .nb-q');
    if (b) b.focus({ preventScroll: true });
  };
  V.bindSearchRow('news-q', (open) => {
    newsF.open = open;
    V.render();
  }, V.actions['news-q-x']);
  /* The circle's chat: the messages take the room left above the bottom tabs, so the box to write in is in view
     without scrolling the page (worked out again when the screen changes size, e.g. the keyboard). */
  // notes64 A2: measured against what the screen shows (visualViewport: the keyboard open); `true` = keep it at its end
  // (V.growTa, when the list was there before the box grew); no 180px floor while the keyboard leaves less room
  let vhMax = 0, vwAt = 0;
  // notes64 fix1: the list's room, shared with «خاص»'s thread (dm.js, V.fitList): `m` the list, its foot the box (or the
  // closed line) under it
  const fitList = (m, end) => {
    const vh = window.visualViewport ? Math.min(innerHeight, visualViewport.height) : innerHeight;
    if (innerWidth !== vwAt) (vwAt = innerWidth), (vhMax = 0);
    vhMax = Math.max(vhMax, innerHeight, vh);
    const ae = document.activeElement;
    const kb = !!ae && ae.matches('textarea, input') && vh < vhMax * 0.8;
    const nav = document.getElementById('nav');
    const nr = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect() : null;
    const bottom = nr && nr.top > vh / 2 ? Math.min(nr.top, vh) : vh;
    const form = m.parentElement.querySelector('.composer, .dm-closed');
    const top = m.getBoundingClientRect().top + scrollY;
    // under the list: the box and its margin, the card's foot and its gap to the tab bar (owner2 «room»: read from the
    // CSS, --chat-gap; it was a fixed 12 + 26)
    const card = m.closest('.card');
    const cs = card ? getComputedStyle(card) : null;
    const foot = cs ? parseFloat(cs.paddingBottom) + parseFloat(cs.borderBottomWidth) + (parseFloat(cs.getPropertyValue('--chat-gap')) || 15) : 26;
    const h = Math.round(bottom - top - (form ? form.offsetHeight + (parseFloat(getComputedStyle(form).marginTop) || 0) : 0) - foot);
    // ui-text r3 fix: a quote's jump (msg-jump) is a smooth scroll that hasn't moved yet when the size change it
    // caused (majlis-r3-2's shorter list) brings fitChat back: for a second it doesn't count as «at the end», so it
    // isn't pulled back down
    const atEnd = end === true || (!(m._jumpAt > Date.now() - 1000) && m.scrollTop + m.clientHeight >= m.scrollHeight - 4);
    const full = Math.max(kb ? 100 : 180, h);
    m.style.maxHeight = full + 'px';
    if (atEnd) m.scrollTop = m.scrollHeight;
    return h;
  };
  V.fitList = fitList;
  const fitChat = (end) => {
    const m = document.querySelector('.seg-chat .chat .msgs');
    if (!m) return;
    const room = fitList(m, end);
    // notes67 UI climb area 5 r2-3: the list takes that room even when it holds little or nothing (a portion's new
    // stream), so the card reaches the tab bar with the box at its foot and the empty line centred above it (majlis.css);
    // never a floor: with less room (the keyboard, «الخلاصات» opened) it is only as tall as what it holds
    m.style.minHeight = Math.max(0, room) + 'px';
    /* majlis-fix-1: the list keeps its full height (the card reaches the tab bar, the box at its foot); majlis-r3-2 and
       r4-1 made it up to 30% shorter to open on a whole row, which left a band of empty page under the card. */
    // circle-r4-5: the top fade only once older messages are scrolled up behind it
    // circle-r7-1: the list's top edge never slices or washes a line of words: in the row the edge cuts, everything
    // that can't be cut (each line of words, a face, a pill, a picture, a button) and lies across the edge is masked
    // whole (--cut = the bottom of the lowest such thing), so only the bubble's own surface is cut, by a 4px fade;
    // the card shows a thin shadow under its top edge while more is above (data-up on the thread)
    const rg = document.createRange();
    const sc = () => {
      const top = m.scrollTop, up = top > 0;
      let cut = 0;
      if (up) {
        let el = null;
        for (const c of m.children) if (c.offsetTop + c.offsetHeight > top + 1) { el = c; break; }
        // majlis-fix-2: a row cut at the top is never hidden whole (that left a tall blank band inside the card); its
        // lines across the edge are masked as below and the rest of it shows under the fade
        if (el && el.offsetTop < top) {
          const y0 = m.getBoundingClientRect().top, rs = [];
          const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let t; (t = tw.nextNode()); ) {
            if (!t.data.trim()) continue;
            rg.selectNodeContents(t);
            for (const x of rg.getClientRects()) rs.push(x);
          }
          for (const x of el.querySelectorAll('img, svg, video, audio, canvas, button, .av, .pill, .mj-tag, .reacts')) rs.push(x.getBoundingClientRect());
          let y = y0;
          for (let moved = true; moved; ) {
            moved = false;
            for (const x of rs) if (x.height && x.top < y && x.bottom > y) { y = x.bottom + 1; moved = true; }
          }
          // majlis-r2-3: what is left of that row under the edge is only a sliver of bubble (its foot, no words): it
          // goes whole too; an empty lozenge under the edge read as a stray button
          const eb = el.getBoundingClientRect().bottom;
          if (eb - y < 24) y = Math.max(y, eb);
          cut = Math.ceil(y - y0);
        }
      }
      m.toggleAttribute('data-sc', up);
      if (m.parentElement) m.parentElement.toggleAttribute('data-up', up);
      m.style.setProperty('--cut', cut + 'px');
    };
    if (!m._sc) {
      m._sc = 1;
      m.addEventListener('scroll', sc, { passive: true });
    }
    sc();
    // circle-p-1: worked out again when the screen settles after the first draw (something above the chat or the
    // box to write in changing size left the list ~10px short, so it opened scrolled with its first message cut)
    const scr = document.getElementById('screen');
    if (scr && !scr._fitRO && window.ResizeObserver) {
      scr._fitRO = new ResizeObserver(() => requestAnimationFrame(fitChat));
      scr._fitRO.observe(scr);
    }
  };
  (V.after = V.after || []).push(fitChat);
  // Settings' number boxes (the daily goal) in the app's digits, like the ones in sheets
  V.after.push(() => {
    const s = document.querySelector('.settings-page');
    if (s && V.arFields) V.arFields(s);
  });
  addEventListener('resize', fitChat);
  if (window.visualViewport) visualViewport.addEventListener('resize', () => fitChat());
  V.fitChat = fitChat;
  V.actions['news-more'] = () => {
    const y = window.scrollY;
    newsF.n += 20;
    V.render();
    window.scrollTo(0, y); // removing the old button can briefly shorten the page
  };
  V.actions['news-k'] = (a) => ((newsF.k = a.dataset.k), (newsF.n = 20), V.render());
  function resetHiddenSearch() {
    newsF.includeHidden = false;
    if (newsF.hidden.has(newsF.k)) newsF.k = '';
  }
  V.actions['news-include'] = () => {
    if (newsF.includeHidden) resetHiddenSearch();
    else newsF.includeHidden = true;
    newsF.n = 20;
    V.render();
  };
  V.actions['news-who'] = () => {
    const key = newsF.key;
    const kinds = V.NOTE_KINDS.map((k) => [k, V.kindLabel(k)]).concat(newsExtra(), [['mine', icon('lock') + L('ملاحظاتي الخاصة', 'My private notes', 'ملاحظاتي الخاصة')]]);
    const chip = (attr, value, label, on) => `<button type="button" class="chip kf${on ? ' on' : ''}" ${attr}="${esc(value)}" aria-pressed="${on}">${label}${on ? icon('check') : ''}</button>`;
    const content = () => `
      <h3>${L('أخبار مين؟', 'News from', 'أخبار مَن؟')}</h3>
      <div class="chips">${chip('data-member', '', L('كل الناس', 'Everyone', 'الجميع'), !newsF.u)}
        ${D.memberIds().map((u) => chip('data-member', u, D.avatar(u, 'xs') + `<bdi>${esc(D.name(u))}</bdi>`, newsF.u === u)).join('')}</div>
      <div class="nf-heading"><h3>${L('إخفاء أنواع الأخبار', 'Hide news types', 'إخفاء أنواع الأخبار')}</h3>
        <button class="pill" data-show>${L('إظهار الكل', 'Show all', 'إظهار الكل')}</button></div>
      <div class="chips kfs">${kinds.map(([k, t]) => chip('data-kf', k, t, newsF.hidden.has(k))).join('')}</div>
      <p class="muted">${L('اللي عليه ✓ هيفضل مخفي في الحلقة دي على كل أجهزتك.', 'Checked types stay hidden in this circle on all your devices.', 'تبقى الأنواع المحددة مخفية في هذه الحلقة على جميع أجهزتك.')}</p>
      <div class="row-btns foot"><button class="btn ghost" data-reset>${L('مسح الفلاتر', 'Reset filters', 'مسح المرشّحات')}</button><button class="btn" data-close>${L('تم', 'Done', 'تم')}</button></div>`;
    V.sheet({
      title: filterTitle(), cls: 'news-filters', html: content(),
      onData(body, api) {
        if (key !== V.circleKey('newsHidden')) return api.close();
        newsScope();
        V.patch(body, content());
      },
      onMount: (body, api) => {
        body.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-member],[data-kf],[data-show],[data-reset]');
          if (!btn) return;
          if (key !== V.circleKey('newsHidden') || key !== newsF.key) return api.close();
          const { member, kf } = btn.dataset;
          if (member != null) newsF.u = member;
          else {
            if (kf) {
              if (newsF.hidden.has(kf)) newsF.hidden.delete(kf);
              else newsF.hidden.add(kf);
            } else newsF.hidden.clear();
            if (btn.hasAttribute('data-reset')) newsF.u = newsF.k = '';
            resetHiddenSearch();
            U.store.set(key, [...newsF.hidden]);
            const pending = U.store.get(key + ':pending', {});
            for (const k of kf ? [kf] : kinds.map(([k]) => k)) pending[k] = newsF.hidden.has(k);
            U.store.set(key + ':pending', pending);
            syncNews();
          }
          newsF.n = 20;
          V.patch(body, content());
          V.render();
        });
      },
    });
  };
  // typing only redraws the list and the kind chips' counts, so the keyboard stays up
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'news-q') return;
    newsF.q = e.target.value;
    newsF.n = 20;
    const el = document.getElementById('news-list');
    if (!newsF.q.trim()) resetHiddenSearch();
    const { body, pins, chips } = newsResults();
    if (el) el.innerHTML = body;
    document.getElementById('news-pins').innerHTML = pins;
    V.fbarChips(e.target.closest('.fbar'), chips);
  });
  // the search box doesn't stay open behind another screen (its words do)
  V.after.push(() => {
    if (newsF.open && !(V.state.route === 'circle' && document.getElementById('news-q'))) newsF.open = false;
  });

  /* «خط إيدي» in the news: who, the book and the pages («ص ١٢، ١٣، ١٥»), the newest page's picture (th, made when
     the page was saved; else the strokes drawn on paper); a tap opens the reader at that page. No reactions or replies. */
  function inkCard(x) {
    const pages = [...new Set(x.list.map((d) => +d.page))];
    if (x.lock) return V.lockedCard({ by: x.u, b: x.b, kind: 'ink', page: pages[0], at: x.t }, { showBook: V.newsShowsBook(x.b), meta: 'news' });
    const book = D.book(x.b);
    const top = x.top;
    const pic = top.th ? top.th : A.InkX ? A.InkX.picture(top).src : '';
    const more = pages.length - 5;
    const pg = `${L('ص', 'p.')} ${pages.slice(0, 5).map((p) => L.num(p)).join(L('، ', ', '))}${more > 0 ? L(` و${L.num(more)} كمان`, ` +${more}`, ` و${L.num(more)} غيرها`) : ''}`;
    // typed words of the other pages (the pictured page shows its own)
    const words = A.InkX ? x.list.filter((d) => !pic || d !== top).map((d) => A.InkX.words(d)).filter(Boolean).join('\n') : '';
    const open = L(`افتح ص ${L.num(+top.page)}`, `Open p. ${top.page}`, `افتح ص ${L.num(+top.page)}`);
    return `<article class="ncard k-ink inkc">
      ${V.newsHead({ by: x.u, tap: true, line: `<span class="nc-k">${V.kindLabel('ink')}</span> <span>${pg}</span>`, at: x.t, book: V.newsShowsBook(x.b) && book })}
      <button type="button" class="inkc-pic" data-act="ink-open" data-b="${esc(x.b)}" data-p="${+top.page}" aria-label="${open}" title="${open}">${pic ? `<img src="${esc(pic)}" alt="" loading="lazy">` : `<span>${A.InkX ? A.InkX.ic() : ''}</span>`}${pages.length > 1 ? `<i class="inkc-p">${L('ص', 'p.')} ${L.num(+top.page)}</i>` : ''}</button>
      ${words ? `<p class="nc-text inkc-w" dir="auto" data-act="ink-open" data-b="${esc(x.b)}" data-p="${+top.page}">${esc(words.length > 220 ? words.slice(0, 200).replace(/\s+\S*$/, '') + '…' : words)}</p>` : ''}
    </article>`;
  }
  V.actions['ink-open'] = (a) => {
    const b = a.dataset.b, page = +a.dataset.p;
    if (!b || !page || !D.book(b)) return;
    if (A.R.isOpen() && A.R.bookId() === b) A.R.goTo(page);
    else A.R.open(b, { page });
  };
  /* notes63 B6-5: «خلّص الكتاب» carries that member's stars and the first line of their review of the book (their
     together shelf item), when they wrote one; a tap opens the book's page at «آراء الحلقة» (`revs`, the V.after hook
     below). Display only: nothing new is stored. */
  function finRev(x) {
    const it = V.shelfItems ? V.shelfItems(x.u).find((y) => y.together === x.b.id && !y.virtual && (+y.rating > 0 || String(y.review || '').trim())) : null;
    if (!it) return '';
    if (V.reviewSpoils && V.reviewSpoils(x.u, x.b.id)) return `<button type="button" class="ev-rev lib-rev locked" data-act="rev-go" data-b="${esc(x.b.id)}" aria-label="${L('آراء الحلقة', 'The circle’s reviews', 'آراء الحلقة')}">${icon('lock')}<span class="ev-rv-t">${L('مستنياك لما تخلّصه — من غير حرق 👀', 'Waiting for you to finish it — no spoilers 👀', 'بانتظارك حين تنهيه — بلا حرق 👀')}</span></button>`;
    const line = String(it.review || '').trim().split('\n')[0];
    return `<button type="button" class="ev-rev" data-act="rev-go" data-b="${esc(x.b.id)}" aria-label="${L('آراء الحلقة', 'The circle’s reviews', 'آراء الحلقة')}">${+it.rating > 0 ? V.stars(+it.rating) : ''}${line ? `<span class="ev-rv-t" dir="auto">${esc(line)}</span>` : ''}</button>`;
  }
  V.actions['rev-go'] = (a) => V.go('book-' + a.dataset.b, { revs: 1 });
  // B14-2: a shelf book's review in the news opens that member's item (as their shelf does)
  V.actions['lib-open'] = (a) => {
    const it = V.shelfItems ? V.shelfItems(a.dataset.u).find((x) => x.id === a.dataset.id) : null;
    if (it) V.shelfDetail(a.dataset.u, it);
  };
  // the book's page opened with `revs`: «آراء الحلقة» scrolled into view once V.go has put the page at its top
  V.after = V.after || [];
  V.after.push(() => {
    const o = V.state.opts;
    if (!o || !o.revs || !String(V.state.route || '').startsWith('book-')) return;
    delete o.revs;
    setTimeout(() => {
      const c = document.getElementById('bp-revs');
      if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }, 60);
  });
  /* notes64 A3: a news line opens what it is about (its text block, data-act="news-go"; inner buttons, the name, the
     face and the reactions keep their own taps): a new or finished book → its page; shelf books → that member's
     item (one) or shelf (several); ratings/reads → the circle book or that member's item, never a book read alone
     (`pv`); a portion → its sheet; a plan change → the book's plan, a circle day off → the days off; a session → the
     book's «المجلس». Nothing to open (a gone book, only `pv` books) = no tap, no pressed look. */
  const shelfGo = (u, list) => (list.length === 1 ? `data-nk="item" data-u="${esc(u)}" data-id="${esc(list[0].id)}"` : list.length ? `data-nk="shelf" data-u="${esc(u)}"` : '');
  function newsGo(x) {
    const book = (id) => (id && S.books.has(id) ? `data-nk="book" data-b="${esc(id)}"` : '');
    if (x.kind === 'newbook' || x.kind === 'book') return book(x.b && x.b.id);
    if (x.kind === 'wird') return `data-nk="wird" data-b="${esc(x.b.id)}" data-w="${esc(x.w.id)}"`;
    if (x.kind === 'shelf') return shelfGo(x.u, x.list.filter((it) => it.id));
    if (x.kind === 'lib') {
      const open = x.list.filter((e) => !e.it.pv);
      if (open.length === 1 && open[0].circ) return book(open[0].it.together);
      return shelfGo(x.u, open);
    }
    if (x.kind === 'off') return x.o.b ? (S.books.has(x.o.b) ? `data-nk="plan" data-b="${esc(x.o.b)}"` : '') : 'data-nk="off"';
    if (x.kind === 'sess') return S.books.has(x.s.b) && V.openMajlis ? `data-nk="majlis" data-b="${esc(x.s.b)}"` : '';
    return '';
  }
  V.actions['news-go'] = (a, e) => {
    // a tap on something inside with its own job (a review tile, a book read alone's stars, a link) does only that
    const t = e && e.target && e.target.closest ? e.target.closest('button, a, input, textarea, select, [data-rx], [data-act], [data-go], .ev-rev') : null;
    if (t && t !== a) return;
    if (e && e.type === 'click' && String(getSelection ? getSelection() : '').trim()) return; // selecting words
    const d = a.dataset;
    const b = d.b && S.books.get(d.b);
    if (d.nk === 'book' && b) V.go('book-' + b.id);
    else if (d.nk === 'plan' && b) V.go('book-' + b.id, { tab: 'plan' });
    else if (d.nk === 'majlis' && b && V.openMajlis) V.openMajlis(b.id);
    else if (d.nk === 'off' && V.offSheet) V.offSheet();
    else if (d.nk === 'wird' && b) {
      if (b && G.wirds(b).some((w) => w.id === d.w)) V.actions.wird({ dataset: { b: b.id, w: d.w } });
      else V.go('book-' + b.id);
    } else if (d.nk === 'item') {
      const it = V.shelfItems ? V.shelfItems(d.u).find((y) => y.id === d.id) : null;
      if (it) V.shelfDetail(d.u, it);
      else V.go('shelf', { uid: d.u });
    } else if (d.nk === 'shelf') V.go('shelf', { uid: d.u });
  };
  // a news line that opens something takes Enter and Space like a button
  document.addEventListener('keydown', (e) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || !e.target.matches || !e.target.matches('.ev-go')) return;
    e.preventDefault();
    V.actions['news-go'](e.target, { target: e.target, type: 'key' });
  });
  function newsItem(x) {
    if (x.mine) return V.noteCard(x.n, { alone: true, lock: true, showBook: V.newsShowsBook(x.n.b) });
    if (x.kind === 'note') return V.noteCard(x.n, { showBook: V.newsShowsBook(x.n.b), meta: 'news' });
    if (x.kind === 'ink') return inkCard(x);
    if (x.kind === 'pics') return A.Pics.newsCard(x);
    if (x.kind === 'hls') {
      const ns = x.list.slice().sort((a, b2) => a.page - b2.page);
      if (V.isSpoiler && ns.some((n) => V.isSpoiler(n))) return V.lockedCard(ns[0], { showBook: V.newsShowsBook(ns[0].b), meta: 'news' }); // folded all locked (above)
      const book = D.book(ns[0].b);
      const p0 = ns[0].page, p1 = ns[ns.length - 1].page;
      return `<article class="ncard hls">
        ${V.newsHead({ by: x.u, tap: true, name: L(`${L.count(ns.length, 'highlight')} من \u2068${esc(D.name(x.u))}\u2069`, `${ns.length} highlights from ${esc(D.name(x.u))}`, `${L.count(ns.length, 'highlight', 'nom')} من \u2068${esc(D.name(x.u))}\u2069`), line: `<span>${L('ص', 'p.')} ${L.num(p0)}${p1 !== p0 ? `–${L.num(p1)}` : ''}</span>`, at: x.t, book: V.newsShowsBook(ns[0].b) && book })}
        <div class="hls-row"${/* notes71 C: a tile shows the words' start, never a line cut at both ends */ book && book.lang === 'en' ? ' data-ltr' : ''}>${ns.slice(0, 4).map((n) => `<button class="hls-t" data-act="open-note" data-nid="${esc(n.id)}" style="--c:${U.col(n.color)}">${n.crop ? `<img src="${esc(n.crop)}" alt="" loading="lazy">` : `<span dir="auto">${esc((n.text || L('تظليل', 'Highlight')).slice(0, 40))}</span>`}</button>`).join('')}${ns.length > 4 ? `<button type="button" class="hls-more" data-act="book-tab" data-b="${esc(ns[0].b)}" data-tab="notes" aria-label="${esc(L(`كل التظليلات (${L.num(ns.length)})`, `All highlights (${ns.length})`, `كل التظليلات (${L.num(ns.length)})`))}">+${L.num(ns.length - 4)}</button>` : ''}</div>
      </article>`;
    }
    /* line 1: the news itself (ink, bold; a title whole, in FSI/PDI); line 2: who and when, as on the note cards
       (the name bold, the time grey; no bullets, no gendered verb about the member) (climb 52) */
    const t = (b) => `<bdi>${esc(b.title)}</bdi>`;
    let what = '', extra = '', ic = 'sparkle', cls = '', rev = '';
    if (x.kind === 'wird') {
      const first = G.firstFinisher(x.b.id, x.w.id) === x.u;
      // the ✓ is the badge on the face; what the portion covered is in its sheet; its book (several read) the cover
      what = L(`الورد ${L.num(x.w.n)} خلص`, `Portion ${x.w.n} done`, `انتهى الورد ${L.num(x.w.n)}`) + (V.newsShowsBook(x.b.id) ? V.newsCover(x.b, true) : '');
      if (first) extra = `<b class="ev-first">${L('أول من خلّصه', 'first to finish', 'أول من أنهاه')}</b>`;
      ic = 'check';
      cls = first ? 'gold' : 'jade';
    } else if (x.kind === 'book') {
      what = L(`خلص الكتاب: ${t(x.b)}`, `Finished: ${t(x.b)}`, `اكتمل الكتاب: ${t(x.b)}`);
      ic = 'trophy';
      cls = 'gold';
      rev = finRev(x);
    } else if (x.kind === 'shelf') {
      const names = x.list.slice(0, 3).map((it) => `<bdi>«${esc(it.title)}»</bdi>`).join(L('، ', ', '));
      const more = x.list.length - 3;
      const list = `${names}${more > 0 ? L(` و${L.num(more)} كمان`, ` and ${more} more`, ` و${L.num(more)} غيرها`) : ''}${x.list.length === 1 && x.list[0].rating ? ' ' + V.stars(x.list[0].rating) : ''}`;
      what = x.list.length === 1 ? L(`جديد في المكتبة: ${list}`, `New on the shelf: ${list}`, `جديد في المكتبة: ${list}`) : L(`${L.count(x.list.length, 'book')} في المكتبة: ${list}`, `${x.list.length} books on the shelf: ${list}`, `${L.count(x.list.length, 'book', 'nom')} في المكتبة: ${list}`);
      ic = 'shelf';
    } else if (x.kind === 'lib') {
      /* B14-2: a noun first, never a verb about the member: «تقييم: «…»» / «تقييمات: …», «اتقرا: «…»» (the book was
         read), «في المكتبة: …» when a day has both; the stars and the first line of the words under it, a tile each */
      const nm = (e) => (e.it.pv ? `🔒 ${esc(libTitle(e))}` : `<bdi>«${esc(e.it.title)}»</bdi>`);
      const names = x.list.slice(0, 3).map(nm).join(L('، ', ', '));
      const more = x.list.length - 3;
      const list = `${names}${more > 0 ? L(` و${L.num(more)} كمان`, ` and ${more} more`, ` و${L.num(more)} غيرها`) : ''}`;
      const nRate = x.list.filter((e) => e.rate).length;
      what = nRate === x.list.length
        ? (nRate === 1 ? L(`تقييم: ${list}`, `Rated: ${list}`, `تقييم: ${list}`) : L(`تقييمات: ${list}`, `Rated: ${list}`, `تقييمات: ${list}`))
        : !nRate ? L(`اتقرا: ${list}`, `Read: ${list}`, `قُرئ: ${list}`) : L(`في المكتبة: ${list}`, `On the shelf: ${list}`, `في المكتبة: ${list}`);
      rev = x.list.filter((e) => e.rate).slice(0, 3).map((e) => {
        const words = e.it.pv ? '' : String(e.it.review || '').trim().split('\n')[0];
        const stars = +e.it.rating > 0 ? V.stars(+e.it.rating) : '';
        if (libLock(x.u, e)) return `<button type="button" class="ev-rev lib-rev locked" data-act="rev-go" data-b="${esc(e.it.together)}" aria-label="${esc(L(`رأي في «${e.it.title}»`, `A review of “${e.it.title}”`, `رأي في «${e.it.title}»`))}">${icon('lock')}<span class="ev-rv-t">${L('مستنياك لما تخلّصه — من غير حرق 👀', 'Waiting for you to finish it — no spoilers 👀', 'بانتظارك حين تنهيه — بلا حرق 👀')}</span></button>`;
        const label = e.it.pv ? libTitle(e) : e.it.title;
        if (!stars && !words) return '';
        if (e.it.pv) return `<span class="ev-rev lib-rev" aria-label="${esc(label)}">${stars}</span>`;
        return e.circ
          ? `<button type="button" class="ev-rev lib-rev" data-act="rev-go" data-b="${esc(e.it.together)}" aria-label="${esc(label)}">${stars}${words ? `<span class="ev-rv-t" dir="auto">${esc(words)}</span>` : ''}</button>`
          : `<button type="button" class="ev-rev lib-rev" data-act="lib-open" data-u="${esc(x.u)}" data-id="${esc(e.id)}" aria-label="${esc(label)}">${stars}${words ? `<span class="ev-rv-t" dir="auto">${esc(words)}</span>` : ''}</button>`;
      }).join('');
      ic = 'star';
      cls = 'gold';
    } else if (x.kind === 'off') {
      what = A.Off.text(x.o);
      ic = 'calendar';
      cls = 'jade';
    } else if (x.kind === 'sess') {
      // «جلسة الكتاب»: made, moved or cancelled (session.js); a tap opens its «المجلس»
      const when = A.Sess.whenLong ? A.Sess.whenLong(x.s.start) : '';
      const bk = S.books.get(x.s.b);
      what = x.moved ? A.Sess.moveLine(x, t(bk)) : x.cx ? L(`الجلسة اتلغت: ${when}`, `Session cancelled: ${when}`, `أُلغيت الجلسة: ${when}`) : L(`جلسة جديدة: ${when}`, `New session: ${when}`, `جلسة جديدة: ${when}`);
      if (bk && !x.moved) extra = `<button type="button" class="lnk sm" data-act="majlis" data-b="${esc(bk.id)}" dir="auto">${esc(bk.title)}</button>`;
      ic = 'clock';
      cls = x.cx ? '' : 'lapis';
    } else if (x.kind === 'newbook') {
      what = L(`كتاب جديد: ${t(x.b)}`, `New book: ${t(x.b)}`, `كتاب جديد: ${t(x.b)}`);
      ic = 'books';
      cls = 'lapis';
    }
    // «خلّص الورد / الكتاب»: reactions (the first one to a friend's also cheers them on)
    const evKey = x.kind === 'wird' ? `wird|${x.u}|${x.b.id}|${x.w.id}` : x.kind === 'book' ? `book|${x.u}|${x.b.id}` : '';
    const go = newsGo(x);
    return `<div class="ev ${cls}"><span class="ev-av"${x.u ? ` data-act="member" data-uid="${esc(x.u)}"` : ''}>${D.avatar(x.u, 'sm')}<i class="ev-b">${icon(ic)}</i></span><p${go ? ` class="ev-go" data-act="news-go" role="button" tabindex="0" ${go}` : ''}><span class="ev-l1 ev-w" dir="auto">${what}</span><small class="ev-l2"><b data-act="member" data-uid="${esc(x.u || '')}">${esc(D.name(x.u))}</b><span>${L.ago(x.t)}</span>${extra}</small>${rev}</p>${evKey && x.u && V.rxPill ? V.rxPill('ev', evKey, { cls: 'sm', keep: !extra }) : ''}</div>`;
  }

  /* circle-r6-9: every member row's second line is the same small edged pills, numbers in ink and icons coloured as in
     the top bar: ⭐ level, 🔥 streak (grey at ٠), and for someone reading now a green «📖 ص ١٩»; the words «مستوى» /
     «في القراية» and the book's title are read out (and the title is in the member's sheet, auth.js memberMenu) */
  const memPills = (s, reading) => {
    const sv = G.streakView(s.uid);
    const pg = reading && reading.p ? L(`ص ${L.num(reading.p)}`, `p. ${reading.p}`, `ص ${L.num(reading.p)}`) : L('في القراية', 'reading', 'في القراءة');
    const rb = reading && S.books.get(reading.b);
    return `<small class="mem-st"><span class="mpill mp-lv" title="${L(`مستوى ${L.num(s.lv)}`, `Level ${s.lv}`, `المستوى ${L.num(s.lv)}`)}"><span class="vh">${L('مستوى', 'Level', 'المستوى')}</span>${icon('star')}<b>${L.num(s.lv)}</b><span>${esc(G.title(s.lv))}</span></span><span class="mpill mp-fl${sv.n ? ' hot' : ''}" title="${esc(L.streak(sv))}"><span class="vh">${L('السلسلة', 'Streak', 'السلسلة')}</span>${icon('flame')}<b>${sv.weekly ? L.streak(sv) : L.num(sv.n)}</b></span>${reading ? `<span class="mpill mp-rd"${rb ? ` title="${esc(rb.title)}"` : ''}><span class="vh">${L('في القراية', 'Reading', 'في القراءة')}${rb ? ` «${esc(rb.title)}»` : ''}</span>${icon('book')}<b>${pg}</b></span>` : ''}</small>`;
  };

  function memberRole(uid) {
    const role = A.P?.role?.(uid);
    const tag = role === 'owner' ? L('صاحب الحلقة', 'owner', 'صاحب الحلقة') : role === 'admin' ? L('مشرف', 'admin', 'مشرف') : '';
    return tag ? ` <i class="role-tag">${tag}</i>` : '';
  }
  V.memberDetails = (uid) => memPills(G.of(uid));

  /* «الصدارة» by pages or by XP (owner, 2026-12-25), remembered on this phone; pages first: the plainest number */
  const boardBy = () => (U.store.get('lbBy', 'pages') === 'xp' ? 'xp' : 'pages');
  function membersSeg(mode, by = 'pages') {
    const c = S.circle || {};
    const online = D.onlineIds();
    const pages = by === 'pages' ? new Map() : null;
    const board = G.board(mode, by, pages);
    const xp = (s) => (pages ? pages.get(s.uid) : mode === 'week' ? s.week : s.xpHere);
    const unit = pages ? L('صفحة', 'pages', 'صفحة') : 'XP';
    const seg = (act, key, on, items) => `<div class="seg sm${key === 'by' ? ' lb-by' : ''}">${items.map(([m, t]) => `<button class="${m === on ? 'on' : ''}" data-act="${act}" data-m="${m}" aria-pressed="${m === on}">${t}</button>`).join('')}</div>`;
    const start = board.length >= 3 ? 3 : 0;
    const medal = ['gold', 'silver', 'bronze'];
    const place = (i) => L(`المركز ${L.num(i + 1)}`, `#${i + 1}`, `المركز ${L.num(i + 1)}`);
    const face = ({ uid, lv }, pic) => `<span class="mem-face">${pic}${online.has(uid) ? '<i class="on-dot"></i>' : ''}${V.awayTag ? V.awayTag(uid) : ''}
      <span class="mem-level"><span class="vh">${L('مستوى', 'Level', 'المستوى')}</span>${icon('star')}<b>${L.num(lv)}</b></span></span>`;
    // on my own row, when I am not on the podium: how far it is
    const chase = (s, i) => {
      const gap = i > 2 && s.uid === S.me && xp(board[2]) ? G.boardGap(s, board[2], mode, by, pages) : 0;
      if (!(gap > 0)) return '';
      const n = pages ? L.count(gap, 'page') : L.num(gap);
      return `<small class="lb-chase">${icon('trophy')}${L(`فاضلك ${n} للمركز ${L.num(3)}`, `${pages ? gap + ' pages' : gap} to third`, `بقي ${n} للمركز ${L.num(3)}`)}</small>`;
    };
    return `<p class="ch-sub mem-sub"><span>${L.count(S.members.size, 'member')}${c.motto ? ` • <span dir="auto">${esc(c.motto)}</span>` : ''}</span></p>
    <section class="card members board sect mem-compact">
      <header><h2>${icon('trophy')}${L('الصدارة', 'Leaderboard', 'الصدارة')}</h2><button type="button" class="btn sm ghost wk-open" data-act="circle-recap" data-ws="${mode === 'all' ? 'all' : U.weekStart()}" title="${V.weekRecapLabel()}">${icon('calendar')}${L('إحصائيات الحلقة', 'Stats', 'إحصائيات الحلقة')}</button></header>
      <div class="lb-filters">${seg('board', 'mode', mode, [['week', L('الأسبوع ده', 'This week', 'الأسبوع')], ['all', L('كل الوقت', 'All time', 'الكل')]])}
      ${seg('board-by', 'by', by, [['pages', L('الصفحات', 'Pages', 'الصفحات')], ['xp', 'XP']])}</div>
      ${start ? podium(board.slice(0, 3), xp, face, place, unit) : ''}
      <ol class="lb" start="${start + 1}">${board.slice(start).map((s, index) => {
        const i = start + index;
        const u = s.uid;
        // a tap: what the number is made of (lb-why); «⋯» (a 44px button laid over the row's round ⋯): the member's menu
        return `<li class="${u === S.me ? 'me' : ''}"><button class="lb-row" data-act="lb-why" data-uid="${esc(u)}">
          <span class="rank ${medal[i] || ''}" aria-label="${place(i)}">${L.num(i + 1)}</span>
          ${face(s, D.avatar(u, 'sm'))}
          <span class="lb-n"><b><bdi>${esc(D.name(u))}</bdi>${memberRole(u)}</b>${chase(s, i)}</span>
          <span class="lb-xp${pages ? ' pp' : ''}"><b>${L.num(xp(s))}</b><small>${unit}</small></span>${icon('more')}
        </button><button class="lb-more" data-act="member-menu" data-uid="${esc(u)}" aria-label="${esc(L(`اختيارات ${D.name(u)}`, `Options for ${D.name(u)}`, `خيارات ${D.name(u)}`))}"></button></li>`;
      }).join('')}</ol>
      <p class="muted sm lb-foot"><button class="lnk" data-act="xp-help">${L('إزاي أكسب XP؟', 'How do I earn XP?', 'كيف أكسب XP؟')}</button></p>
      <button class="btn full" data-act="invite">${icon('share')}${L('اعزم صحابك', 'Invite friends', 'ادعُ أصدقاءك')}</button>
    </section>`;
  }

  /* The first three (owner, 2026-12-24: «مميزة عشان أصحابها يحسوا بالإنجاز والناس التانية تطمح ليها»): each one's
     character, moving, in a laurel of their own metal, on a step of it; the first wears the crown. */
  const LEAF = [[-29, 15, -58], [-33, 4, -30], [-33, -8, -4], [-28, -19, 24], [-20, -28, 48]];
  const sprig = LEAF.map(([x, y, r]) => `<path transform="translate(${x} ${y}) rotate(${r})" d="M0 7C-5 3-5-4 0-8 5-4 5 3 0 7Z"/>`).join('') + '<path d="M-12 30C-29 25-37 5-27-20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>';
  const laurel = `<svg class="pd-laurel" viewBox="-42 -42 84 84" fill="currentColor" aria-hidden="true"><g>${sprig}</g><g transform="scale(-1 1)">${sprig}</g></svg>`;
  function podium(top, xp, face, place, unit = 'XP') {
    const cls = ['gold', 'silver', 'bronze'];
    return `<div class="podium">${[1, 0, 2].map((i) => {
      const u = top[i].uid;
      const pic = `<span class="av pd-av" style="--c:${esc(D.color(u))}">${A.Play.mascot(u, 'podium')}</span>`;
      return `<button class="pd ${cls[i]}${u === S.me ? ' me' : ''}" data-act="lb-why" data-uid="${esc(u)}">
        <span class="pd-hero">${laurel}${face(top[i], pic)}${i ? '' : '<i class="pd-crown" aria-hidden="true">👑</i>'}</span>
        <span class="pd-base"><span class="star8 ${cls[i]}" aria-label="${place(i)}"><b>${L.num(i + 1)}</b></span>
          <b><bdi>${esc(D.name(u))}</bdi></b>${memberRole(u)}
          <small>${L.num(xp(top[i]))} ${unit}</small>
        </span></button>`;
    }).join('')}</div>`;
  }

  // Change the ranking in place, keeping the members tab and scroll position.
  V.actions.board = (a) => {
    V.state.opts = { ...V.state.opts, board: a.dataset.m };
    V.render();
  };
  V.actions['board-by'] = (a) => {
    U.store.set('lbBy', a.dataset.m === 'xp' ? 'xp' : 'pages');
    V.render();
  };
  /* A tap on someone in «الصدارة»: where the number came from, for the period and the order shown. Pages: by book (the
     pages sheet); XP: by kind (V.xpSheet). The sheet ends with the member's menu («ملف …»), the podium's only way to it. */
  V.actions['lb-why'] = (a) => {
    const uid = a.dataset.uid, mode = (V.state.opts || {}).board || 'week', by = boardBy();
    const nm = `<bdi>${esc(D.name(uid))}</bdi>`, me = uid === S.me;
    const sub = mode === 'week' ? L('الأسبوع ده', 'This week', 'هذا الأسبوع') : L('كل الوقت', 'All time', 'كل الوقت');
    const face = D.avatar(uid, 'sm');
    const foot = `<p class="lb-why-more"><button class="lnk" data-act="member-menu" data-uid="${esc(uid)}">${L(`ملف ${nm}`, `${nm}'s profile`, `ملف ${nm}`)}</button></p>`;
    if (by === 'xp') return V.xpSheet(uid, mode, { title: me ? L('XP بتاعك', 'Your XP', 'XP الخاص بك') : L(`XP ${nm}`, `${nm}'s XP`, `XP ${nm}`), sub, face, foot });
    const [from, to] = G.boardSpan(mode);
    V.pagesSheet({ who: uid, from, to, out: true, raw: mode === 'week', sub, face, foot, title: me ? L('صفحاتك', 'Your pages', 'صفحاتك') : L(`صفحات ${nm}`, `${nm}'s pages`, `صفحات ${nm}`) });
  };
  V.actions['member-menu'] = (a) => (V.memberMenu ? V.memberMenu(a.dataset.uid) : V.go('me', { uid: a.dataset.uid }));
  V.actions['xp-help'] = () => {
    const X = G.XP;
    const rows = [
      // circle-r2-6: no «(تفضل عليها ٣ ثواني)»: the only row on two lines, and the real rule is longer (reader.js)
      ['scroll', L('كل صفحة جديدة تقراها', 'Each new page you read', 'كل صفحة جديدة تقرؤها'), X.page],
      ['check', L('تخلّص ورد', 'Finish a portion', 'تنهي وردًا'), X.wird],
      ['clock', L('تخلّصه في الميعاد', 'Finish it on time', 'تنهيه في موعده'), X.onTime],
      ['bolt', L('تكون أول واحد يخلّصه', 'Be the first to finish it', 'تكون أول من ينهيه'), X.first],
      ['hl', L('ملاحظة أو تظليل للحلقة', 'A shared note or highlight'), X.note],
      ['sparkle', L('خلاصة الورد', 'A portion takeaway'), X.take],
      ['chat', L('رد على ملاحظة', 'Reply to a note'), X.reply],
      ...(G.replyTrial(U.today()) ? [['chat', L('زيادة لأول رد يومي على صاحبك', 'First daily reply to a friend', 'علاوة أول رد يومي على زميل'), X.firstReply]] : []),
      ['trophy', L('تشارك بصفحة في أسبوع فوز', 'Read in a winning week', 'تشارك بصفحة في أسبوع فوز'), X.boss],
      ...(U.weekStart() >= G.REWARDS_FROM ? [['trophy', L('سند الحلقة · أكتر صفحات في نهاية أسبوع فوز', 'Team MVP · most pages at the end of a winning week', 'نجم الحلقة · أكثر الصفحات في نهاية أسبوع فوز'), X.carry]] : []),
      ['heart', L('حد تعجبه ملاحظتك', 'Someone likes your note', 'إعجاب أحدهم بملاحظتك'), X.liked],
      ['shelf', L('كتاب قريته تضيفه لمكتبتك', 'A book you have read, added to your shelf', 'كتاب قرأته تضيفه إلى مكتبتك'), X.shelf],
      ['edit', L('رأيك في كتاب', 'A book review'), X.review],
      ['trophy', L('تخلّص الكتاب', 'Finish the book', 'تنهي الكتاب'), X.book],
      ['chest', L('تخلّص مهام اليوم التلاتة', 'Complete all three daily quests', 'تنهي مهام اليوم الثلاث'), X.quests],
    ];
    V.sheet({
      title: L('إزاي أكسب XP؟', 'How to earn XP', 'كيف أكسب XP؟'),
      // circle-r2-5: an edged list with a line between rows (the eye kept losing its row across the sheet); the value
      // reads «+١٠» with its sign first (L.signed), as the boss's hits read «−١٩»
      html: `<ul class="xp-help">${rows.map(([ic, t, n]) => `<li>${icon(ic)}<span>${t}</span><b>${L.signed(n)}</b></li>`).join('')}</ul>
        <p class="muted sm">${L('السلسلة بتزيد كل يوم تقرا فيه أو تشارك. ترتيب الأسبوع بيبدأ السبت.', 'Your streak grows every day you read or take part. The weekly ranking starts on Saturday.', 'تزيد السلسلة كل يوم تقرأ فيه أو تشارك. يبدأ ترتيب الأسبوع يوم السبت.')}</p>`,
    });
  };

  /* For the weekly goal: the pages of this week's portions for everyone, as a sensible number to start from. */
  function planWeekHint() {
    const ws = U.weekStart();
    const we = U.addDays(ws, 6);
    let per = 0, sum = 0;
    for (const b of S.books.values()) {
      if ((b.status || 'reading') !== 'reading') continue;
      let pg = 0;
      for (const w of G.wirds(b)) if (w.start <= we && w.due >= ws) pg += w.to - w.from + 1;
      per += pg;
      sum += pg * G.readers(b).length; // «اقرا معاهم»: a book's portions are read by its readers only
    }
    const n = S.members.size || 1;
    // not every book is read by everyone: the total over each book's readers
    // one short line (climb 52): the week's portions for the whole circle as one total (no sum to work out)
    const none = L('أي صفحة في أي كتاب بتتحسب', 'Every page of any book counts', 'تُحسب كل صفحة من أي كتاب');
    const all = per && sum !== per * n ? sum : per * n;
    return all ? L(`أوراد الأسبوع: ${L.count(all, 'page')}`, `This week's portions: ${all} pages`, `أوراد الأسبوع: ${L.count(all, 'page')}`) : none;
  }

  /* «أوضة الصوت» (optional, owner 2026-12-04): one https:// link (and a name) in meta/circle.voice = {url, name?},
     set or cleared by the owner and admins in the circle details. With none set nothing shows anywhere. */
  // an explicit «https://» (a bare «https:discord.gg/x» would open as a path inside the app), a dotted host
  // 300 characters at most as stored (the parsed href: Arabic letters in a path grow to %D8%AD…), so a link that
  // saves is never one the read side refuses
  const VOICE_MAX = 300;
  const voiceUrl = (u) => {
    if (typeof u !== 'string' || u.length > 2000 || /\s|["'<>\\]/.test(u) || !/^https:\/\//i.test(u)) return null;
    try {
      const x = new URL(u);
      return x.protocol === 'https:' && /\./.test(x.hostname) && !x.username && !x.password ? x : null;
    } catch (e) {
      return null;
    }
  };
  V.voiceOk = (u) => {
    const x = voiceUrl(u);
    return !!x && x.href.length <= VOICE_MAX;
  };
  // the parsed link's own form (what is stored and drawn)
  const voiceHref = (u) => (V.voiceOk(u) ? new URL(u).href : '');
  V.voice = () => {
    const v = (S.circle || {}).voice;
    const url = v && typeof v === 'object' ? voiceHref(v.url) : '';
    return url ? { url, name: typeof v.name === 'string' ? v.name.slice(0, 40) : '' } : null;
  };
  // the edged row «🎧 أوضة الصوت · ادخل»; it opens the link outside the app (the APK hands other sites to the system)
  V.voiceRow = () => {
    const v = V.voice();
    if (!v) return '';
    return `<a class="hrow voice-row" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer"><span class="vr-ic" aria-hidden="true">🎧</span><span class="vr-t"><b>${L('أوضة الصوت', 'Voice room', 'غرفة الصوت')}</b>${v.name ? `<small dir="auto">${esc(v.name)}</small>` : ''}</span><span class="vr-go">${L('ادخل', 'Join', 'ادخل')}${icon('fwd', 'flip-rtl')}</span></a>`;
  };
  // what was typed: a bare «discord.gg/…» gets https://; any other scheme (http:, javascript:, …) stays and fails
  const voiceIn = (s) => {
    s = String(s || '').trim();
    return !s || /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s;
  };
  V.actions['edit-circle'] = () => {
    if (!S.canEdit) return V.noRole(); // only the owner and admins (the menu hides it; a stale screen or a direct call)
    const c = S.circle || {};
    const v = V.voice();
    V.sheet({
      title: L('بيانات الحلقة', 'Circle details'),
      needs: () => !!S.canEdit,
      html: `<form id="ec-form" class="form">
        <label for="ec-name">${L('اسم الحلقة', 'Circle name')}</label><input id="ec-name" maxlength="60" dir="auto" value="${esc(c.name || L('حلقة القراءة', 'Reading Circle'))}" required>
        <label for="ec-motto">${L('الشعار', 'Motto', 'الشعار')}</label><input id="ec-motto" maxlength="120" dir="auto" value="${esc(c.motto || '')}" placeholder="${L('مثلا: كل يوم ورد، وكل شهر كتاب', 'e.g. A portion a day, a book a month', 'مثلًا: كل يوم ورد، وكل شهر كتاب')}">
        <label for="ec-goal">${L('هدف الأسبوع (صفحات)', 'Weekly goal (pages)', 'هدف الأسبوع (صفحات)')}</label><input id="ec-goal" type="number" min="10" max="100000" value="${esc(c.weeklyGoal || 300)}" aria-describedby="ec-goal-h">
        <small class="muted" id="ec-goal-h">${planWeekHint()}</small>
        <button type="button" class="ec-off" data-act="days-off" data-close><span class="ec-off-t">${icon('calendar')}${L('أيام الإجازة', 'Days off', 'أيام الإجازة')}</span>${icon('fwd', 'flip-rtl')}</button>
        <div class="ec-voice" role="group" aria-labelledby="ec-v-t"><span class="ecp-t" id="ec-v-t">${icon('headphones')}<span>${L('أوضة الصوت', 'Voice room', 'غرفة الصوت')}</span></span>
          <label for="ec-vurl">${L('اللينك', 'Link', 'الرابط')}</label><input id="ec-vurl" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr" maxlength="300" value="${esc(v ? v.url : '')}" placeholder="https://discord.gg/…">
          <label for="ec-vname">${L('اسمها', 'Its name', 'اسمها')}</label><input id="ec-vname" maxlength="40" dir="auto" value="${esc(v ? v.name : '')}" placeholder="${L('مثلًا: قعدة الخميس', 'e.g. Thursday call', 'مثلًا: جلسة الخميس')}">
          <small class="ec-v-err" id="ec-v-err" role="alert" hidden>${L('اللينك لازم يبدأ كده: <bdi>https://</bdi>', 'The link must start with <bdi>https://</bdi>', 'يجب أن يبدأ الرابط هكذا: <bdi>https://</bdi>')}</small>
          ${v ? `<button type="button" class="btn ghost sm ec-v-clear" data-v-clear>${icon('close')}${L('شيل الأوضة', 'Remove the room', 'أزل الغرفة')}</button>` : ''}
        </div>
        ${V.dmCircleRow ? V.dmCircleRow() : ''}
        ${A.Pics ? A.Pics.usageHtml() : ''}
        ${V.bookFilesHtml ? V.bookFilesHtml() : ''}
        <div class="row-btns foot"><button class="btn">${icon('check')}${L('احفظ', 'Save')}</button></div></form>`,
      onMount: (body, api) => {
        if (A.Pics) A.Pics.usageFill(body);
        if (V.bookFilesFill) V.bookFilesFill(body);
        const err = body.querySelector('#ec-v-err');
        body.querySelector('#ec-vurl').addEventListener('input', () => (err.hidden = true));
        const clr = body.querySelector('[data-v-clear]');
        if (clr)
          clr.addEventListener('click', () => {
            body.querySelector('#ec-vurl').value = '';
            body.querySelector('#ec-vname').value = '';
            err.hidden = true;
          });
        // what the room's boxes held when the sheet opened: the room is written only when one of them was changed
        const vurl0 = body.querySelector('#ec-vurl').value.trim(), vname0 = body.querySelector('#ec-vname').value.trim();
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          const raw = body.querySelector('#ec-vurl').value.trim();
          const vname = body.querySelector('#ec-vname').value.trim().slice(0, 40);
          const vTouched = raw !== vurl0 || vname !== vname0;
          const typed = voiceIn(raw);
          if (vTouched && typed && !V.voiceOk(typed)) {
            // a good link that is too long once stored gets its own words
            err.innerHTML = voiceUrl(typed)
              ? L(`اللينك طويل قوي (أكتر من ${L.num(VOICE_MAX)} حرف بعد ما يتحفظ)، جرّب لينك أقصر`, `The link is too long (over ${VOICE_MAX} characters once saved). Try a shorter one`, `الرابط طويل جدًا (أكثر من ${L.num(VOICE_MAX)} حرف بعد حفظه)، جرّب رابطًا أقصر`)
              : L('اللينك لازم يبدأ كده: <bdi>https://</bdi>', 'The link must start with <bdi>https://</bdi>', 'يجب أن يبدأ الرابط هكذا: <bdi>https://</bdi>');
            err.hidden = false;
            body.querySelector('#ec-vurl').focus();
            return;
          }
          const url = typed ? voiceHref(typed) : '';
          api.close();
          // from the circle as it is now (an admin may have changed something while this sheet was open)
          const c = S.circle || {};
          const next = Object.assign({}, V.clean(c), { name: body.querySelector('#ec-name').value.trim(), motto: body.querySelector('#ec-motto').value.trim(), weeklyGoal: +body.querySelector('#ec-goal').value || 300, by: c.by || S.me, createdAt: c.createdAt || U.nowIso() });
          // Keep the base goal of every week already started. A second edit this week only changes next week's goal.
          if (next.weeklyGoal !== (+c.weeklyGoal || 300)) {
            next.weeklyGoals = Object.assign({}, c.weeklyGoals);
            const ws = U.weekStart();
            for (let w = U.weekStart(G.QUEST_V2); w <= ws; w = U.addDays(w, 7))
              if (!next.weeklyGoals[w]) next.weeklyGoals[w] = +c.weeklyGoal || 300;
          }
          // untouched: the room stays as the circle has it now (another admin may have set or removed it meanwhile);
          // cleared: the key goes (the merge drops it), so nothing shows anywhere
          if (!vTouched) {
            /* kept as is */
          } else if (url) next.voice = vname ? { url, name: vname } : { url };
          else delete next.voice;
          if (V.dmCircleSave) V.dmCircleSave(body, next); // private messages on/off for the circle (dm.js)
          await D.set('meta/circle', next).catch(() => {});
        });
      },
    });
  };

  /* ---------- profile ---------- */
  V.screens.me = (opts = {}) => {
    const uid = opts.uid && (S.members.has(opts.uid) || opts.uid === S.me) ? opts.uid : S.me;
    const mine = uid === S.me;
    const s = G.of(uid);
    const shelf = V.shelfItems(uid).filter((x) => x.status === 'read');
    const live = D.readingNow().find((x) => x.uid === uid);
    const rank = G.board('all').findIndex((x) => x.uid === uid) + 1;
    return `<div class="profile">
      ${!mine ? V.backPill('circle') : ''}
      ${(() => {
        const rk = rank ? `<span class="pf-rank">${icon('trophy')}${L(`المركز ${L.num(rank)}`, `Rank ${rank}`, `المركز ${L.num(rank)}`)}</span>` : '';
        /* notes67 UI climb area 7 r4 #1: my level's title wraps to two lines beside the rank pill before it is ever cut;
           where even two lines can't hold it (`rk-down`, measured in v-me.js) the pill moves to the end of the XP line,
           so it is in the markup twice and CSS shows one (the other is display: none, so it is read once) */
        const xp = `<div class="pf-xp">${V.bar(s.span ? s.cur / s.span : 0, 'gold big')}<div class="pf-xpl"><small>${L(`فاضل ⁧${L.num(s.toNext)} XP⁩ للمستوى ${L.num(s.lv + 1)}`, `${s.toNext} XP to level ${s.lv + 1}`, `بقي ⁧${L.num(s.toNext)} XP⁩ للمستوى ${L.num(s.lv + 1)}`)}</small>${rk}</div></div>`;
        // climb52 me-r6-3: a friend's profile keeps the bar only: the XP they have left is a number only they act on
        const xpBar = `<div class="pf-xp">${V.bar(s.span ? s.cur / s.span : 0, 'gold big')}</div>`;
        const lv = live ?`<p class="live-t"><span class="pulse"></span>${L('في القراية دلوقتي', 'Reading right now', 'في القراءة الآن')}</p>` : '';
        /* climb52 me-r5-1: my own profile says only what the top bar doesn't (it already shows my name and streak): one
           edged row with the level's title, the rank and the way to the next level. climb52 me-r6-1: it leads with my
           own character and its gold level badge (a friend's profile's asset), not a stock ✦ tile */
        if (mine) {
          const replay = A.Album?.replayCue();
          const face = D.avatar(uid, 'xl') + V.star(L.num(s.lv), 'gold lvl-big');
          const portrait = replay
            ? `<button type="button" class="pf-av" data-act="album-replay" aria-label="${esc(replay.label)}">${face}${replay.badge}</button>`
            : `<div class="pf-av" aria-hidden="true">${face}</div>`;
          return `<header class="pf-hero pf-mine card sect"><h1 class="vh">${L('أنا', 'Me')}</h1>${portrait}
            <div class="pf-t"><p class="pf-title"><b>${esc(G.title(s.lv))}</b>${rk}</p>${xp}${lv}</div></header>`;
        }
        // climb52 me-r6-2: a friend's head is the same edged card as mine (no shadow), with their name
        /* climb52 me-r7-6: their streak is an edged flame pill beside the rank (the top bar's streak chip look), not a
           fourth tile: the tiles under the card are the same row of three as on «أنا» */
        // notes67 UI climb area 7 r4 #4: the rank and streak pills are one group, so they sit beside the title on one
        // row and wrap under it together, never one alone
        const sv = G.streakView(uid);
        const streak = `<span class="pf-streak${sv.n ? (sv.risk ? ' risk' : ' hot') : ''}" title="${esc(L('ورا بعض', 'in a row', 'على التوالي'))}" aria-label="${esc(`${L.streak(sv)} ${L('ورا بعض', 'in a row', 'على التوالي')}`)}">${icon('flame')}${L.streak(sv)}</span>`;
        return `<header class="pf-hero pf-friend card sect">
        <div class="pf-av">${D.avatar(uid, 'xl')}${V.star(L.num(s.lv), 'gold lvl-big')}</div>
        <div class="pf-t"><h1 dir="auto">${esc(D.name(uid))}</h1><p class="pf-title"><span>${esc(G.title(s.lv))}</span><span class="pf-pills">${rk}${streak}</span></p>${xpBar}${lv}</div>
      </header>`;
      })()}
      ${/* notes63 B8-16: «مكتبة ⁨…⁩» for a read-only member too (it only reads); the cheer needs writing */ !mine ? (() => {
        // a full-width row under the hero: the blue cheer, then «مكتبة سارة» (whose shelf it is, beside «مكتبتي» in the tab bar)
        // only the name shrinks («…») so «مكتبة» / "shelf" always shows
        const nm = `<bdi class="nm">${esc(D.name(uid))}</bdi>`;
        return `<div class="pf-acts">${D.canWrite() ? `<button class="btn" data-act="poke" data-to="${esc(uid)}" data-kind="cheer">${icon('clap')}${L('ابعت تشجيع', 'Cheer', 'أرسل تشجيعًا')}</button>` : ''}<button class="btn ghost" data-go="shelf" data-uid="${esc(uid)}">${icon('shelf')}<span class="pf-lb">${L(`مكتبة&nbsp;${nm}`, `${nm}’s&nbsp;shelf`, `مكتبة&nbsp;${nm}`)}</span></button>${V.dmBtn ? V.dmBtn(uid) : ''}</div>`;
      })() : ''}
      <section class="stat-tiles n3">
        ${(() => {
          /* One rule for every tile (climb52 me-r3-3): the number with its unit on line 1 (never wrapping; a long one a
             step smaller), a label of two words at most on line 2. The units are count-aware like the top bar's pill
             («٩ أيام», «٣٣ يوم», «٣ أسابيع»; «٣ صفحات», «٣٠٩ صفحة»; «٣ كتب», «١١ كتاب»). */
          const unit = (n, one, few, en1, en) => L(n >= 3 && n <= 10 ? few : one, n === 1 ? en1 : en, n >= 3 && n <= 10 ? few : one);
          const tile = (cls, ic, num, u, label, title, act) => {
            const long = num.replace(/[^\d٠-٩۰-۹]/g, '').length >= 5 ? ' long' : '';
            const inner = `<span class="st-ic">${icon(ic)}</span><b class="sv${long}">${V.digits && !num.startsWith("<") ? V.digits(num) : num}${u}</b>`;
            // notes67: «من البداية» opens what the pages are made of (pagesbreak.js)
            if (act) return `<button type="button" class="stile ${cls} pb-open" ${act}>${inner}<small>${label}${V.pbGo()}</small></button>`;
            return `<div class="stile ${cls}"${title ? ` title="${esc(title)}"` : ''}>${inner}<small>${label}</small></div>`;
          };
          // «٨ س ٣٧ د»: each letter is a unit after its number; each number with its unit is one tight part (4px apart),
          // the parts 8px apart, never wrapping (climb52 me-r4-3: the spaces let «د» drift away from «٣٧»)
          const dur = `<span class="dur">${esc(L.durShort(s.secs))
            .split(/\s+(?=[\d٠-٩۰-۹])/)
            .map((p) => `<span class="dp">${p.replace(/\s*([^\s\d٠-٩۰-۹,٬.]+)/g, '<i class="u">$1</i>')}</span>`)
            .join('')}</span>`;
          // climb52 me-r5-2: my own streak is in the top bar (and «حصيلتك» behind it); climb52 me-r7-6: a friend's is a pill
          // in their head card, so both profiles have the same three tiles
          return [
            tile('time', 'clock', dur, '', L('وقت القراية', 'reading', 'وقت القراءة'), L.duration(s.secs)),
            // climb52 me-r6-5: the all-time total names its scope (the stats card under it has the period's total)
            tile('pages', 'scroll', L.num(s.pages), ` <i class="u">${unit(s.pages, 'صفحة', 'صفحات', 'page', 'pages')}</i>`, L('من البداية', 'all time', 'منذ البداية'), '', s.pages && V.pagesSheet ? `data-act="pb-all" data-uid="${esc(uid)}"` : ''),
            tile('books', 'shelf', L.num(shelf.length), ` <i class="u">${unit(shelf.length, 'كتاب', 'كتب', 'book', 'books')}</i>`, L('خلصت', 'finished', 'مكتملة')),
          ].join('');
        })()}
      </section>
      ${V.sections('me', { uid, mine, s })}
    </div>`;
  };
  /* n68 أنا ٣ (owner: «it should be under the statistics»): the medals' strip (notes67 area 7 r3/r4, laid out by
     v-me.js) sits right under «إحصائيات القراية» (order 20), not under the head card */
  V.addSection('me', {
    order: 21,
    render: ({ uid, s }) => `<section class="card sect">
        ${/* ui-text r4 (me-r4-2): a small gold medal leads the title like its sibling cards' icons; the count is a gold pill */ ''}
        <header class="sec-h"><h2>${V.star('', 'xs bdg-h-ic')}${L('الأوسمة', 'Badges')}</h2><small class="cnt bdg-cnt">${L.of(s.badgeCount, (s.badges || []).length || G.BADGES.length)}</small></header>
        <div class="badges">${G.badgeGroups(s).map((grp) => V.badgeCard(grp, uid)).join('')}</div>
      </section>`,
  });

  /* ---------- settings (its own tab) ---------- */
  V.screens.settings = (opts = {}) => `<div class="settings-page">${settings(opts.g)}</div>`;
  // the animated emoji's licence: at the foot of «عن التطبيق» (the main page only when that group has no rows)
  const credits = () => `<p class="credits muted sm">${L('الإيموجي المتحركة: Noto Animated Emoji من Google، برخصة CC BY 4.0.', 'Animated emoji: Noto Animated Emoji by Google, CC BY 4.0.', 'الرموز المتحركة: Noto Animated Emoji من Google، برخصة CC BY 4.0.')}</p>`;

  /* Settings is a short list: «حسابي وعلامتي» and «اللغة والشكل» as small cards, sign-out last, and every other
     group as one row (its name and what it is set to now) that opens a page of its own — any setting is two taps
     away. The rows come from here and from other files (goals, reminders, auth, update); each lands in its group by
     what it holds, so their ids, actions and event hooks stay as they were. */
  const SET_GROUPS = () => [
    ['account', 'user', L('حسابي وعلامتي', 'My account & mark', 'حسابي وعلامتي')],
    ['reading', 'target', L('القراية', 'Reading', 'القراءة')],
    // climb52 settings-r6-1: «القارئ» sat under «القراية» (near twins, and it also reads as "the person reading"): the
    // group is named for what it sets, the book's page (id `reader` and every row's action unchanged)
    ['reader', 'book', L('صفحة الكتاب', 'Book page', 'صفحة الكتاب')],
    // notes73 r5: «مشاهد ومكافآت» (was «تجربة القراية»), the reading experiences: name and rows from exp.js
    ['experience', 'sparkle', A.Exp ? esc(A.Exp.title()) : ''],
    ['circle', 'users', L('الحلقة', 'The circle', 'الحلقة')],
    ['notifications', 'bell', L('التنبيهات والأصوات', 'Reminders & sounds', 'التنبيهات والأصوات')],
    ['look', 'globe', L('اللغة والشكل', 'Language & look', 'اللغة والمظهر')],
    ['notes', 'note', L('نسخ واستيراد', 'Backup & import', 'نسخ واستيراد')],
    ['app', 'download', L('عن التطبيق', 'About the app', 'عن التطبيق')],
    ['leave', '', ''], // the account I'm signed in with and «خروج»: last, away from everything else
  ];
  const SET_PAGES = ['reading', 'reader', 'experience', 'circle', 'notifications', 'notes', 'app'];
  // each group's colour: its row's icon tile on the main page and the tiles of the rows on its own page
  // climb52 settings-r6-8: notifications/sounds teal, not the red of «اخرج من الحلقة» (red = leaving and deleting only)
  /* n68 أفكار ٤٨: one soft tint per group, none twice among the rows (circle was gold, which is for rewards and the game
     layer; backup was the reader's blue; about the app was reading's green); its page's header repeats it.
     notes70 (أفكار ٤٨, owner: «رجّعها دهبي»): the circle is gold again, on its row and its page's header;
     notes70 P0: «مشاهد ومكافآت» is gold too (rewards and the game layer) */
  const SET_TONE = { account: 'lapis', reading: 'jade', reader: 'lapis', experience: 'gold', circle: 'gold', notifications: 'teal', look: 'plum', notes: 'bronze', app: 'slate', leave: 'grey' };
  const setTile = (ic) => `<i class="set-ti" aria-hidden="true">${icon(ic)}</i>`;
  // a row's leading icon goes into its tile (rows from other files too)
  const tileUp = (row) => {
    const ic = row.querySelector(':scope > span > svg.ic:first-child');
    if (!ic) return;
    const t = document.createElement('i');
    t.className = 'set-ti';
    t.setAttribute('aria-hidden', 'true');
    ic.replaceWith(t);
    t.appendChild(ic);
  };
  V.actions['set-g'] = (a) => V.go('settings', { g: a.dataset.g });
  V.actions['set-back'] = () => {
    const t = V.trail[V.trail.length - 1];
    if (t && t.route === 'settings' && !(t.opts || {}).g) return V.back();
    V.go('settings', {}, true);
  };
  /* The longer help of a row, behind its small «؟» (the row itself keeps one line). */
  const SET_HELP = {
    throw: () => [L('الورقات', 'Sheets', 'الأوراق'), L('كل صفحة هنا بورقة. اختار حاجة ودوس على صاحبك ترميهاله.', 'Earn a sheet per page read here. Pick an item, then tap a friend.', 'لك ورقة لكل صفحة هنا. اختر شيئًا واضغط على صديق لترميه إليه.')],
    quests: () => [L('مهام النهارده', "Today's quests", 'مهام اليوم'), L('دوس على مهمة عشان تبدأها. خلّص التلاتة عشان تفتح الصندوق.', 'Tap a quest to start. Finish all three to open the chest.', 'اضغط على مهمة لتبدأها. أنجز الثلاث لتفتح الصندوق.')],
    // notes73 ws-streak: one short line about freezes
    progress: () => [L('حصيلتك', 'Your progress', 'حصيلتك'), [L('القراية بانتظام بتطوّل سلسلتك. كل صفحة هنا بورقة، والنقط بتعلّي مستواك.', 'Read regularly to grow your streak. Pages earn sheets and XP raises your level.', 'تطول سلسلتك بانتظام القراءة. كل صفحة هنا بورقة، والنقاط ترفع مستواك.'), L('❄️ الحماية بتغطي يوم يفوتك. بتكسبها كل ٧ أيام قراية، ومن الصندوق الكبير.', '❄️ A freeze covers a missed day. Earn one every 7 reading days, and from the big chest.', '❄️ الحماية تغطّي يومًا يفوتك. تكسبها كل ٧ أيام قراءة، ومن الصندوق الكبير.')]],
    // notes73 ws-streak: Settings «إنذار السلسلة» (streak.js)
    streakwarn: () => [L('إنذار السلسلة', 'Streak warning', 'إنذار السلسلة'), L('«آخر فرصة» في «اليوم»، وإشعار ٩ بالليل (أندرويد).', '«Last chance» on Today, and a 9 pm alert (Android).', '«فرصة أخيرة» في «اليوم»، وإشعار في التاسعة مساءً (أندرويد).')],
    // the circle details' «نضّف الملفات القديمة» (pics.js): its long wording lives here (climb 52)
    sweep: () => [L('نضّف الملفات القديمة', 'Clean up old files', 'نظّف الملفات القديمة'), L('بيمسح الملفات اللي مالهاش لازمة، فيفضّي مكان.', 'Deletes files nothing uses, to free up space.', 'يحذف الملفات التي لا حاجة لها، فيوفّر مساحة.')],
    hdon: () => [L('حط عناوين للفهرس', 'Add contents headings', 'إضافة عناوين للفهرس'), [L('ضيف عناوين وإنت بتقرا.', 'Add headings while you read.', 'أضف عناوين أثناء القراءة.'), L('عناوين صحابك بتظهر حتى لو قفلتها.', "Your friends' headings show even if you turn this off.", 'عناوين أصدقائك تظهر حتى لو أغلقته.')]],
    nospoil: () => [L('من غير حرق', 'No spoilers', 'بلا حرق'), L('ملاحظات الحلقة بتستخبى لحد ما توصل لصفحتها. تقدر تفتحها بدري.', "The circle's notes stay hidden until you reach their page. You can open them early.", 'تختفي ملاحظات الحلقة حتى تصل إلى صفحتها. يمكنك فتحها قبل ذلك.')],
    // n68 أفكار ٤٤ (notebook.js)
    qnbtn: () => [L('زراير على كروت الدفتر', 'Buttons on notebook cards', 'أزرار على بطاقات الدفتر'), L('«شارك» و«افتح الصفحة» تحت كل كارت في «دفتر ملاحظاتي»، من غير ما تفتحه.', '“Share” and “Open the page” under each card in “My notebook”, without opening it.', '«شارك» و«افتح الصفحة» تحت كل بطاقة في «دفتر ملاحظاتي»، دون أن تفتحها.')],
    rdfull: () => [L('اخفي شريط الساعة', 'Hide the clock bar', 'أخفِ شريط الساعة'), L('وقت القراية بس. اسحب من فوق تشوف الساعة.', 'Only while reading. Swipe down from the top to see the clock.', 'أثناء القراءة فقط. اسحب من الأعلى لترى الساعة.')],
    // what used to be a grey line under each row («السلسلة» has none: «يومية / أسبوعية» says it)
    focus: () => [L('اقترح قعدة تركيز', 'Suggest a focus session', 'اقترح جلسة تركيز'), L('مرة في اليوم، لما تفتح كتاب.', 'Once a day, when you open a book.', 'مرة في اليوم، عند فتح كتاب.')],
    marks: () => [L('إضافات الصفحة', 'Page marks', 'إضافات الصفحة'), L('تظليل الحلقة وملاحظاتها. غيّرها من زرار العين وإنت بتقرا.', "The circle's highlights and notes. Change them with the eye button while reading.", 'تظليل الحلقة وملاحظاتها. غيّرها من زر العين أثناء القراءة.')],
    book: () => [L('شكل الكتاب', 'Book look'), L('في «صفحة صفحة»: غلاف وحافة ورق حوالين الصفحة.', 'In “Page by page”: a cover and page edges around the page.', 'في «صفحة صفحة»: غلاف وحافة أوراق حول الصفحة.')],
    turn: () => [L('زراير التقليب', 'Page turn buttons', 'أزرار التقليب'), L('دايرة صغيرة على الصفحة: اللي قبلها فوق والجاية تحت.', 'A small circle on the page: previous at the top, next at the bottom.', 'دائرة صغيرة على الصفحة: السابقة في الأعلى والتالية في الأسفل.')],
    turnmo: () => [L('حركة التقليب', 'Page-turn motion', 'حركة التقليب'), L('الورقة بتتقلب في «صفحة صفحة» و«صفحتين».', 'The sheet turns in “Page by page” and “Two pages”.', 'تنقلب الورقة في «صفحة صفحة» و«صفحتان».')],
    // n68 idea 16: the reaction button on the notes panel's cards (reader.js noteRow)
    panelrx: () => [L('زرار التفاعل في اللوحة', 'Reactions in the panel', 'زر التفاعل في اللوحة'), L('على كل ملاحظة في لوحة القراية: دوسة 👍، ودوسة طويلة تختار.', 'On each note in the reading panel: tap for 👍, hold to pick.', 'على كل ملاحظة في لوحة القراءة: نقرة 👍، وضغطة مطوّلة للاختيار.')],
    dots: () => [L('نقط «وقفت هنا»', '«Stopped here» dots', 'نقاط «وقفت هنا»'), L('نقط على حافة الصفحة: دوس على واحدة تعلّم السطر اللي وقفت عنده.', 'Dots on the edge of the page: tap one to mark the line you stopped at.', 'نقاط على حافة الصفحة: اضغط إحداها لتعلّم السطر الذي توقفت عنده.')],
    tools: () => [L('الأدوات بالعرض', 'Tools sideways', 'الأدوات أفقيًا'), L('التظليل والملاحظة والقلم ورقم الصفحة، لما الموبايل بالعرض.', 'Highlight, note, pen and the page box, when the phone is sideways.', 'التظليل والملاحظة والقلم ورقم الصفحة، حين يكون الهاتف أفقيًا.')],
    throws: () => [L('صحابي يرموا عليّا حاجات', 'Friends can throw things at me', 'يرمي أصدقائي عليّ أشياء'), L('بلونات وورد وغيرها، بالورقات اللي بيجمعوها.', 'Balloons, flowers and more, paid in the sheets they earn.', 'بالونات وورود وغيرها، بالأوراق التي يجمعونها.')],
    // n68 أفكار ٣٥
    throw1: () => [L('ارمي بدوسة واحدة', 'Throw with one tap', 'ارمِ بلمسة واحدة'), L('الحاجة تترمي أول ما تدوس عليها، من غير زرار «ارمي».', 'A thing is thrown as soon as you tap it, with no “Throw” button.', 'يُرمى الشيء بمجرد لمسه، دون زر «ارمِ».')],
    inbox: () => [L('إشعارات التشجيع والردود', 'Cheer and reply notifications', 'إشعارات التشجيع والردود'), L('بتوصلك حتى والتطبيق مقفول.', 'They reach you even when the app is closed.', 'تصلك حتى والتطبيق مغلق.')],
    // the usage counter (usage.js)
    usage: () => [L('ساعدنا نحسّن التطبيق', 'Help improve the app', 'ساعدنا في تحسين التطبيق'), [L('بنعرف منه بتستخدم إيه وقد إيه، عشان نحسّنه.', 'It tells us what you use and how often, so we can improve it.', 'نعرف منه ما تستخدمه وكم مرة، لنحسّنه.'), L('بيتسجّل على حسابك، ومبيشوفش كلامك ولا ملاحظاتك ولا كتبك.', 'It is tied to your account and never sees your words, notes or books.', 'يُسجَّل على حسابك، ولا يرى كلامك ولا ملاحظاتك ولا كتبك.'), L('ولو التطبيق غلط، بيبعت نوع الغلط ومكانه ووقت الفتح، من غير اسمك.', 'If the app hits an error, it sends what and where, and how long opening took, without your name.', 'وإن أخطأ التطبيق، يرسل نوع الخطأ وموضعه ومدة الفتح، دون اسمك.')]],
    // «حصلت مشكلة؟ ابعتهالنا» (errlog.js)
    errrep: () => [L('حصلت مشكلة؟ ابعتهالنا', 'Something wrong? Tell us', 'حدثت مشكلة؟ أرسلها إلينا'), L('هتشوف كل اللي هيتبعت الأول: الأخطاء، النسخة والجهاز، وكلامك.', 'You see it all first: the errors, app version, device and your words.', 'سترى كل ما سيُرسَل أولًا: الأخطاء، والإصدار والجهاز، وكلامك.')],
    // n68 أفكار ٩ / ١١
    pkwhy: () => [L('سبب التشجيع', 'Why a cheer came', 'سبب التشجيع'), L('سطر صغير تحت كل تشجيع في «اليوم» بيقول عشان إيه، زي «خلّصت الورد ٤».', 'A small line under each cheer on Today saying what it was for, like «You finished portion 4».', 'سطر صغير تحت كل تشجيع في «اليوم» يقول سببه، مثل «أتممت الورد ٤».')],
    rccheer: () => [L('«شجّع» في كل التابات', '«Cheer» on every tab', '«شجّع» في كل التبويبات'), L('زرار «شجّع» فوق التابات التلاتة في «مين وصل فين»، مش في الأول بس.', 'The «Cheer» button over all three tabs of «Group progress», not only the first.', 'زر «شجّع» فوق التبويبات الثلاثة في «أين وصل كل واحد»، لا في الأول فقط.')],
    // notes71 B4 (v-inbox.js)
    pageupd: () => [L('جديد على اللي قريته', 'New on pages you read', 'جديد على ما قرأت'), [L('سطر في الجرس و«اليوم» والأخبار: ردود وملاحظات جديدة على صفحات قريتها.', 'A line in the bell, Today and the news: new replies and notes on pages you read.', 'سطر في الجرس و«اليوم» والأخبار: ردود وملاحظات جديدة على صفحات قرأتها.'), L('اللي تختاره بيمشي على كل أجهزتك في الحلقة دي.', 'Your choice applies on all your devices in this circle.', 'اختيارك يسري على جميع أجهزتك في هذه الحلقة.')]],
    // n68 أفكار ٤٣
    mesay:() => [L('شخصيتي بتتكلم', 'My character talks', 'شخصيتي تتكلم'), L('شخصيتك في «أنا» بتقول جملة صغيرة: تشجيع أو حاجة عن قرايتك.', 'Your character on “Me” says a short line: a cheer or something about your reading.', 'تقول شخصيتك في «أنا» جملة قصيرة: تشجيعًا أو شيئًا عن قراءتك.')],
    msg: () => [L('إشعار برسايل المجلس', 'Majlis message notifications', 'إشعار برسائل المجلس'), L('من غير الكلام: كام رسالة جديدة وعن أنهي كتاب.', 'No words: just how many new messages, and about which book.', 'دون نص الرسائل: كم رسالة جديدة وعن أي كتاب.')],
    // notes67 settings r1-2: notifications blocked in the browser («إزاي أفتحها؟» in its notice, reminders.js)
    notifoff: () => [L('إزاي أفتح الإشعارات؟', 'Turn on notifications', 'كيف أفعّل الإشعارات؟'), [L('دوس على القفل اللي جنب عنوان الموقع، وافتح إعدادات الموقع.', 'Tap the lock beside the address to open the site settings.', 'اضغط القفل بجانب عنوان الموقع، وافتح إعدادات الموقع.'), L('خلّي الإشعارات «مسموح».', 'Set Notifications to Allow.', 'اجعل الإشعارات «مسموحة».')]],
  };
  const setHelp = (k) => `<button type="button" class="set-q" data-act="set-help" data-h="${k}" aria-label="${L('يعني إيه؟', 'What is this?', 'ما معنى هذا؟')}"><i aria-hidden="true">${L('؟', '?', '؟')}</i></button>`;
  V.setHelp = setHelp;
  /* A row's name with its «؟» (rows from other files use it too: reminders.js) */
  /* n68 أفكار ٤٩: a row whose name alone is unclear also shows a short line under it (`line`, `.set-hl`); its «؟» stays
     only when the longer help says more than that line (`q` false drops it) */
  V.setName = (name, k, line = '', q = true) => `<span><span class="set-tl">${name}${q ? setHelp(k) : ''}</span>${line ? `<small class="set-hl">${line}</small>` : ''}</span>`;
  V.actions['set-help'] = (a) => {
    const h = SET_HELP[a.dataset.h] || (A.Arena && A.Arena.help(a.dataset.h)); // a scene of «الملعب» brings its own
    if (!h) return;
    const [t, x] = h();
    // one paragraph, or a few short lines
    // notes67 settings r4-9: the title a step up from the words (`.set-help-sh`, n67-settings.css)
    V.sheet({ title: t, cls: 'set-help-sh', html: `${[].concat(x).map((l) => `<p class="lead">${l}</p>`).join('')}<div class="row-btns foot"><button class="btn" data-close>${L('تمام', 'OK', 'حسنًا')}</button></div>` });
  };

  // climb52 settings-r7-1: when my name was last saved (its ✓ shows for SAVED_MS, even if the page re-draws meanwhile)
  let savedAt = 0;
  const SAVED_MS = 1500;
  /* ui-text r2 (settings-r2-3): the name box follows its own words' direction (the first strong letter), so the pencil
     sits at the end of the words and never on them (an Arabic name with English chosen drew it over the name) */
  const nickDir = (s) => {
    const c = String(s || '').match(/[A-Za-zÀ-ɏ]|[֐-ࣿיִ-﷿ﹰ-﻿]/);
    return c ? (/[A-Za-zÀ-ɏ]/.test(c[0]) ? 'ltr' : 'rtl') : '';
  };
  function settings(sub) {
    if (sub === 'guide') return V.guide();
    // The registry draws its pictures only here. Other settings pages just need the group and its count.
    if (sub === 'experience' && A.Exp) {
      const [k, ic, title] = SET_GROUPS().find(([key]) => key === sub);
      return `<header class="page-head set-sub-h"><button class="back" data-act="set-back">${icon('back', 'flip')}<span>${L('الإعدادات', 'Settings', 'الإعدادات')}</span></button><h1 class="set-sub-t tn-${SET_TONE[k]}">${setTile(ic)}<span>${title}</span></h1></header>
        <div class="exp-list">${A.Exp.settingsRows()}</div>`;
    }
    const m = S.members.get(S.me) || {};
    // Choosing a character redraws Settings while the unsaved name no longer has focus.
    const field = document.getElementById('me-nick');
    const nick = field && field.value !== field.dataset.saved ? field.value : m.nick || '';
    const changed = nick.trim() && nick.trim() !== (m.nick || '');
    const keepPicker = document.querySelector('details.emo-pick[open]');
    const theme = U.store.get('theme', 'light');
    const markup = `<section class="card settings">
      <header class="sec-h"><h2>${icon('gear')}${L('الإعدادات', 'Settings')}</h2></header>
      ${D.canWrite() && S.members.has(S.me) ? `<div class="set-me">
        <button class="set-me-av" data-go="me" aria-label="${L('ملفي', 'My profile')}">${D.avatar(S.me, 'xl')}</button>
        <form id="me-form" class="form inline"><label for="me-nick" class="vh">${L('اسمك', 'Your name', 'اسمك')}</label><div class="row"><span class="set-nick"${nickDir(nick) ? ` dir="${nickDir(nick)}"` : ''}>${icon('edit', 'set-nick-ic')}<input id="me-nick" maxlength="40" dir="auto" value="${esc(nick)}" data-saved="${esc(m.nick || '')}"></span><button class="btn sm set-save${changed ? '' : Date.now() - savedAt < SAVED_MS ? ' off done' : ' off'}"${changed ? '' : ' aria-disabled="true"'}><span class="ss-t">${L('احفظ', 'Save')}</span>${icon('check', 'ss-ok')}</button></div></form>
      </div>
      ${A.Exp?.on('album') ? `<button type="button" class="emo-pick emo-go" data-act="album-mine" aria-haspopup="dialog">${setTile('palette').replace('set-ti', 'set-ti tn-gold')}<span class="emo-pl"><span class="emo-pl-t">${L('غيّر علامتك', 'Choose your character', 'غيّر علامتك')}</span>${V.markNext ? V.markNext(false, m) : ''}</span>${icon('fwd', 'flip-rtl')}</button>` : `<details class="emo-pick"${keepPicker ? ' open' : ''}><summary>${setTile('palette').replace('set-ti', 'set-ti tn-gold')}<span class="emo-pl"><span class="emo-pl-t">${L('غيّر علامتك', 'Choose your character', 'غيّر علامتك')}</span>${V.markNext ? V.markNext(false, m) : ''}</span>${icon('down')}</summary>
      ${V.markPicker ? `<div class="emo-all" role="radiogroup" aria-label="${L('علامتك', 'Your mark')}">${V.markPicker(m)}</div>` : `<div class="emo emo-all" role="radiogroup" aria-label="${L('علامتك', 'Your mark')}">
        <button type="button" class="emo-b letter${m.emoji ? '' : ' on'}" data-act="set-emoji" data-emo="" role="radio" aria-checked="${!m.emoji}" aria-label="${L('أول حرف من اسمي', 'First letter of my name')}">${esc(Array.from(D.name(S.me).trim())[0] || '؟')}</button>
        ${V.EMOJI.map((e) => `<button type="button" class="emo-b${m.emoji === e ? ' on' : ''}" data-act="set-emoji" data-emo="${e}" role="radio" aria-checked="${m.emoji === e}" aria-label="${e}">${e}</button>`).join('')}
      </div>`}</details>`}
      ${/* n68 أفكار ٤٣: my character's speech bubble on «أنا» (v-me.js), per phone */ ''}<div class="set-row" id="set-mesay-row"><span>${icon('chat')}${V.setName(L('شخصيتي بتتكلم', 'My character talks', 'شخصيتي تتكلم'), 'mesay')}</span><label class="switch"><input type="checkbox" id="set-mesay" ${!V.meSayOn || V.meSayOn() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('gift')}${V.setName(L('صحابي يرموا عليّا حاجات', 'Friends can throw things at me', 'يرمي أصدقائي عليّ أشياء'), 'throws')}</span><label class="switch"><input type="checkbox" id="set-throws" ${m.noThrows ? '' : 'checked'}><i></i></label></div>
      <div class="set-row"><span>${icon('sparkle')}${V.setName(L('ارمي بدوسة واحدة', 'Throw with one tap', 'ارمِ بلمسة واحدة'), 'throw1')}</span><label class="switch"><input type="checkbox" id="set-throw1" ${A.Play && A.Play.oneTap() ? 'checked' : ''}><i></i></label></div>` : ''}
      <div class="set-row"><span>${icon('info')}${V.setName(L('سبب التشجيع', 'Why a cheer came', 'سبب التشجيع'), 'pkwhy')}</span><label class="switch"><input type="checkbox" id="set-pkwhy" ${V.pokeWhyOn() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('cheer')}${V.setName(L('«شجّع» في كل التابات', '«Cheer» on every tab', '«شجّع» في كل التبويبات'), 'rccheer')}</span><label class="switch"><input type="checkbox" id="set-rccheer" ${V.raceCheerAll() ? 'checked' : ''}><i></i></label></div>
      ${/* notes71 B4: «جديد على اللي قريته» (v-inbox.js), on all my devices in this circle */ V.pageUpdOn ? `<div class="set-row" id="set-pageupd-row"><span>${icon('books')}${V.setName(L('جديد على اللي قريته', 'New on pages you read', 'جديد على ما قرأت'), 'pageupd')}</span><label class="switch"><input type="checkbox" id="set-pageupd" ${V.pageUpdOn() ? 'checked' : ''}><i></i></label></div>` : ''}
      <div class="set-row"><span>${icon('lang')}${L('اللغة', 'Language')}</span><div class="seg sm">${L.langs.map((l) => `<button class="${L.lang() === l ? 'on' : ''}" data-act="${L.lang() === l ? '' : 'lang'}" data-l="${l}" lang="${l === 'en' ? 'en' : 'ar'}">${L.names[l]}</button>`).join('')}</div></div>
      ${L.isAr() ? `<div class="set-row"><span>${icon('hash')}${L('الأرقام', 'Digits', 'الأرقام')}</span><div class="seg sm"><button class="${L.digits() === 'arab' ? 'on' : ''}" data-act="digits" data-d="arab" lang="ar">١٢٣</button><button class="${L.digits() === 'latn' ? 'on' : ''}" data-act="digits" data-d="latn" lang="en">123</button></div></div>` : ''}
      <div class="set-row"><span>${icon('moon')}${L('المظهر', 'Appearance')}</span>${V.pick('theme', theme, [['system', L('تلقائي', 'Auto'), L('زي الموبايل', 'Like the phone', 'مثل الهاتف')], ['light', L('فاتح', 'Light')], ['dark', L('غامق', 'Dark', 'داكن')]], L('المظهر', 'Appearance'))}</div>
      <div class="set-row"><span>${icon('calendar')}${L('التاريخ الهجري', 'Hijri date')}</span><label class="switch"><input type="checkbox" id="set-hijri" ${U.store.get('hijri', true) ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('speaker')}${L('أصوات الاحتفال', 'Celebration sounds')}</span><label class="switch"><input type="checkbox" id="set-sound" ${U.store.get('sound', true) ? 'checked' : ''}><i></i></label></div>
      ${navigator.vibrate ? `<div class="set-row"><span>${icon('vibrate')}${L('اهتزاز خفيف', 'Light vibration', 'اهتزاز خفيف')}</span><label class="switch"><input type="checkbox" id="set-haptics" ${U.store.get('haptics', true) ? 'checked' : ''}><i></i></label></div>` : ''}
      ${readingSettings()}
      ${V.extraSettings ? V.extraSettings() : ''}
      <div class="set-row"><span>${icon('shield')}${L('سياسة الخصوصية', 'Privacy policy', 'سياسة الخصوصية')}</span><a class="btn ghost sm" target="_blank" rel="noopener" href="${esc(A.P.native ? A.P.cfg.siteUrl : './')}privacy.html">${L('اقراها', 'Read', 'اقرأها')}</a></div>
      <div class="set-row"><span>${icon('flag')}${L('قواعد الحلقة', 'Circle rules', 'قواعد الحلقة')}</span><button class="btn ghost sm" data-act="content-rules">${L('اقراها', 'Read', 'اقرأها')}</button></div>
      ${A.Use ? `<div class="set-row"><span>${icon('sparkle')}${V.setName(L('ساعدنا نحسّن التطبيق', 'Help improve the app', 'ساعدنا في تحسين التطبيق'), 'usage')}</span><label class="switch"><input type="checkbox" id="set-usage" ${A.Use.on() ? 'checked' : ''}><i></i></label></div>` : ''}
      ${A.Err ? `<div class="set-row"><span>${icon('question')}${V.setName(L('حصلت مشكلة؟ ابعتهالنا', 'Something wrong? Tell us', 'حدثت مشكلة؟ أرسلها إلينا'), 'errrep')}</span><button class="btn ghost sm" data-act="err-report">${L('ابعت', 'Send', 'أرسل')}</button></div>` : ''}
      <div class="set-row set-del-acc"><span>${icon('user')}${L('حسابي', 'My account', 'حسابي')}</span><button class="btn ghost sm" data-act="delete-account">${L('امسح حسابي', 'Delete my account', 'احذف حسابي')}</button></div>
    </section>`;
    // Group extension rows here too: their controls and event hooks stay with the original row.
    const page = document.createElement('template');
    page.innerHTML = markup;
    const root = page.content.firstElementChild;
    const groups = new Map(SET_GROUPS().map(([k, ic, t]) => [k, { k, ic, title: t, els: [] }]));
    let reading = false, last = 'account';
    for (const row of [...root.children]) {
      if (row.matches('.sec-h')) continue;
      if (row.matches('.set-h')) { reading = true; continue; }
      const has = (s) => row.matches(s) || !!row.querySelector(s);
      let group;
      if (row.matches('.sub')) group = last; // a row under another one stays with it
      else if (has('[data-auth="signout"]')) group = 'leave';
      else if (has('[data-auth="google-link"], .google-account')) group = 'account';
      else if (has('[data-act="lang"], [data-l], [data-act="digits"], [data-pk="theme"], #set-hijri')) group = 'look';
      else if (has('#set-sound, #set-haptics, [id^="rem-"], [id^="set-rem"], [id^="set-inbox"], #set-streakwarn, [data-act="notif-perm"], [data-act="remind-perm"], .rem-ios')) group = 'notifications';
      else if (has('#set-throws, #set-throw1, #set-mjmore, #set-mjcol, #set-pkwhy, #set-rccheer, #set-pageupd, [data-act="circle-menu"], [data-act="leave-circle"]')) { group = 'circle'; reading = false; }
      else if (has('#set-goal-row, #set-streak-row, #set-nospoil, #set-hdon, #set-rdfocus, .set-pace, #set-qnbtn')) group = 'reading';
      else if (has('[data-act="set-backup"]')) {
        // «ملاحظاتي»: two plain rows, a backup going out of the app (down) and notes coming into it (up); each
        // label names the thing (the import says what it takes on a quiet line under it), its button the act.
        // Same actions as before.
        const backup = row.querySelector('[data-act="set-backup"]');
        const imp = row.querySelector('[data-act="qn-import"]');
        for (const [button, ic, title, word, sub] of [
          [backup, 'download', L('نسخة من ملاحظاتي', 'Copy of my notes', 'نسخة من ملاحظاتي'), L('نزّلها', 'Download', 'نزّلها')],
          [imp, 'upload', L('استورد ملاحظات', 'Import notes', 'استيراد الملاحظات'), L('اختار ملف', 'Choose file', 'اختر ملفًا'), L('نسخة أو Kindle', 'Backup or Kindle', 'نسخة أو Kindle')],
        ]) {
          const b = button.cloneNode(true);
          b.textContent = word;
          const t = document.createElement('template');
          t.innerHTML = `<div class="set-row"><span>${setTile(ic)}${sub ? `<span>${title}<small class="muted">${sub}</small></span>` : title}</span>${b.outerHTML}</div>`;
          groups.get('notes').els.push(t.content.firstElementChild);
        }
        reading = false;
        last = 'notes';
        continue;
      } else if (has('.upd-row, [data-act="install"], a[target="_blank"]')) { group = 'app'; reading = false; }
      else if (has('#set-usage, [data-act="content-rules"], [data-act="err-report"]')) { group = 'app'; reading = false; }
      // notes65 P2 (owner): «امسح حسابي» away from the main page, last in «عن التطبيق», so nobody taps it by mistake
      else if (has('[data-act="delete-account"]')) { group = 'app'; reading = false; } // owner, 2026-12-09: beside the app's own things, not the notes
      else group = reading ? 'reader' : 'account';
      last = group;
      tileUp(row);
      /* climb52 settings-r7-2: a row's «؟» stays 8px after its name's last word (notes67 settings r2-6 moved it into a
         column beside the control, where it floated ~100px from short names and 18px from the switch; r3-1 put it back
         here). The controls still share one column on the card's end edge (n67-settings.css) */
      /* notes67 settings r1-2: notifications blocked is a notice, not a row among the others. r2-3: it sits right above
         the rows that need the browser's permission (the reminder, friends', cheers and messages); sounds and vibration,
         which it doesn't touch, come before it (the order the rows are written in) */
      groups.get(group).els.push(row);
    }
    // no notification rows on this phone (the web): the group is only sounds and vibration, and says so
    const ng = groups.get('notifications');
    if (ng.els.length && ng.els.every((e) => e.querySelector('#set-sound, #set-haptics'))) {
      ng.title = ng.els.some((e) => e.querySelector('#set-haptics')) ? L('الأصوات والاهتزاز', 'Sounds & vibration', 'الأصوات والاهتزاز') : L('الأصوات', 'Sounds', 'الأصوات');
      ng.ic = 'speaker';
    }
    const card = (g, title = g.title, cls = '') => (g.els.length ? `<section class="card settings set-group set-${g.k} tn-${SET_TONE[g.k]}${cls}">${title ? `<h2 class="set-group-title">${title}</h2>` : ''}${g.els.map((e) => e.outerHTML).join('')}</section>` : '');
    // A sub-page: back to Settings and the group's name on one row, then its rows.
    if (sub && SET_PAGES.includes(sub)) {
      const g = groups.get(sub);
      /* climb52 settings-r6-3: the book page's settings were one tall card of 7–8 rows; they come in three bordered
         cards (no shadow), each under a short grey label: the page, «وقفت هنا», sideways. Every row and control stays;
         a row from another file with no part lands in the first card.
         climb52 settings-r7-3: the first card has no label («الصفحة» said the page's title again); the other two keep theirs */
      // climb52 settings-r7-8: the first card is the page's one raised card, as on every other settings page
      const cards = (ps) => ps
        .filter(([, els]) => els.length)
        .map(([t, els], i) => `${t ? `<h2 class="set-part">${t}</h2>` : ''}${card(Object.assign({}, g, { els }), '', i ? ' sect' : '')}`)
        .join('');
      /* notes67 settings r3-2: «التنبيهات والأصوات» mixed sounds with notifications in one card: two cards under short grey
         labels, as «صفحة الكتاب»: sounds and vibration, then the notifications (the browser notice first, then the reminder,
         friends', cheers, messages). Same rows in the same order; a phone with only sounds keeps its one card */
      /* notes67 settings r4-3: the notice covers only what it blocks: while notifications are blocked, the notice and the
         rows right after it that need the permission (the reminder, friends', cheers and replies, «المجلس») go in one
         inset panel (`.set-blk`); «الرسايل الخاصة» stays after it at full strength. Same rows, same order */
      if (sub === 'notifications') {
        const i = g.els.findIndex((e) => e.matches('.set-notice'));
        if (i >= 0) {
          let j = i + 1;
          while (j < g.els.length && g.els[j].matches('.set-rem-row, #set-friends-row, #set-inbox-row, #set-inbox-msg-row')) j++;
          const blk = document.createElement('div');
          blk.className = 'set-blk';
          blk.append(...g.els.slice(i, j));
          g.els.splice(i, j - i, blk);
        }
      }
      const sounds = sub === 'notifications' ? g.els.filter((e) => e.querySelector('#set-sound, #set-haptics')) : [];
      const notifs = g.els.filter((e) => !sounds.includes(e));
      const parts = sub === 'reader' && g.els.length
        // ui-text r4 (settings-r4-9): the first card has its label too, like the two after it (an uneven rhythm)
        ? cards([[L('القراية على الصفحة', 'Reading the page', 'القراءة على الصفحة'), 'page'], [L('وقفت هنا', 'Stopped here', 'وقفت هنا'), 'place'], [L('بالعرض', 'Sideways', 'أفقيًا'), 'side']]
          .map(([t, k]) => [t, g.els.filter((e) => (e.dataset.sg || 'page') === k)]))
        : sounds.length && notifs.length
          ? cards([
            [sounds.some((e) => e.querySelector('#set-haptics')) ? L('الأصوات والاهتزاز', 'Sounds & vibration', 'الأصوات والاهتزاز') : L('الأصوات', 'Sounds', 'الأصوات'), sounds],
            [L('الإشعارات', 'Notifications', 'الإشعارات'), notifs],
          ])
          : '';
      /* climb52 settings-r7-7: «اخرج من الحلقة» is not a row among the settings: it stands under the card as its own
         full-width red button (the same button and action, which asks first) */
      const outs = g.els.filter((e) => e.matches('.set-circ-out'));
      /* notes67 settings r1-1: «امسح حسابي» stands apart in its own edged card (no shadow), 24px under the others,
         its button the red-tinted pill of «امسحها» (same action, which asks first) */
      const dels = g.els.filter((e) => e.matches('.set-del-acc'));
      const g2 = outs.length || dels.length ? Object.assign({}, g, { els: g.els.filter((e) => !outs.includes(e) && !dels.includes(e)) }) : g;
      const out = outs.length ? `<div class="set-out">${outs.map((e) => e.innerHTML).join('')}</div>` : '';
      const del = dels.length ? card(Object.assign({}, g, { els: dels }), '', ' sect set-del-card') : '';
      return `<header class="page-head set-sub-h"><button class="back" data-act="set-back">${icon('back', 'flip')}<span>${L('الإعدادات', 'Settings', 'الإعدادات')}</span></button><h1 class="set-sub-t tn-${SET_TONE[g.k]}">${setTile(g.ic)}<span>${g.title}</span></h1></header>
        ${parts || card(g2, '') || (out || del ? '' : `<p class="muted">${L('مفيش حاجة هنا دلوقتي.', 'Nothing here right now.', 'لا شيء هنا الآن.')}</p>`)}${del}${out}${sub === 'app' ? credits() : ''}`;
    }
    // What each group is set to now, in a few words, read off its own controls.
    const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
    const find = (k, s) => {
      for (const r of groups.get(k).els) {
        const e = r.matches(s) ? r : r.querySelector(s);
        if (e) return e;
      }
      return null;
    };
    const on = (k, s) => {
      const e = find(k, s);
      return !!(e && e.hasAttribute('checked'));
    };
    const label = (r) => {
      const s = r && r.querySelector(':scope > span');
      if (!s) return '';
      const c = s.cloneNode(true);
      c.querySelectorAll('small, svg, button').forEach((x) => x.remove());
      return txt(c);
    };
    const summary = {
      reading: () => {
        // the goal itself («٧ صفحات في اليوم»), or nothing (a mode's name alone, «يكبر معايا», says little here)
        if (!find('reading', '#set-goal-row') || !G.goalOf) return '';
        const g = G.goalOf(S.me);
        return g.on && g.pages ? L(`${L.count(g.pages, 'page')} في اليوم`, `${L.count(g.pages, 'page')} a day`, `${L.count(g.pages, 'page')} في اليوم`) : '';
      },
      reader: () => txt(find('reader', '[data-pk="rd-paged"] > span')),
      circle: () => {
        const b = find('circle', '[data-act="circle-menu"]');
        const r = b && b.closest('.set-row');
        return txt(r && r.querySelector('b')) || label(groups.get('circle').els[0]);
      },
      notifications: () => {
        // one short value: the reminder (its time, or none) where this phone has one, else the sounds
        const h = find('notifications', '#set-remind-hour option[selected]');
        // (settings-r2-5: the English value is short, so "Reminders & sounds" keeps one line; "Reminder off" was tried
        // in round 4 and broke both onto two lines at 390px; settings-fix-4 used "No alarm". notes67 settings r1-9:
        // "No reminder", the feature's own name ("alarm" read as another thing); the row's tile and chevron gave back
        // the room for it, n67-settings.css)
        if (find('notifications', '#set-remind')) return on('notifications', '#set-remind') ? L(`تذكير ${txt(h)}`, `At ${txt(h)}`, `تذكير ${txt(h)}`) : L('من غير تذكير', 'No reminder', 'دون تذكير');
        // sounds only: which of the two switches is on (a phone with no vibration: the sounds, on or off)
        const snd = on('notifications', '#set-sound'), vib = on('notifications', '#set-haptics');
        if (!find('notifications', '#set-haptics')) return snd ? L('شغّالة', 'On', 'مفعّلة') : L('مقفولة', 'Off', 'مغلقة');
        if (snd && vib) return L('شغّالين', 'On', 'مفعّلان');
        if (snd) return L('الصوت بس', 'Sound only', 'الصوت فقط');
        if (vib) return L('الاهتزاز بس', 'Vibration only', 'الاهتزاز فقط');
        return L('مقفولين', 'Off', 'مغلقان');
      },
      experience: () => (A.Exp ? A.Exp.summary() : ''), // «مقفولة» / «٤ شغّالين»
      notes: () => L('ملاحظاتي', 'My notes', 'ملاحظاتي'),
      app: () => {
        const v = find('app', '.upd-row > span b');
        return v ? L(`النسخة ${txt(v)}`, `Version ${txt(v)}`, `النسخة ${txt(v)}`) : label(groups.get('app').els[0]);
      },
    };
    /* climb52 settings-r5-2 made the first list of groups the page's one raised card. notes67 settings r2-5: the account
       card (picture, name, character) is the raised one; every list of groups is an outlined card (`.card.sect`) */
    const nav = (ks, main, lead = '') => {
      const gs = ks.map((k) => groups.get(k)).filter((g) => g.k === 'experience' ? A.Exp?.list().length : g.els.length);
      if (!gs.length && !lead) return '';
      return `<nav class="card${main ? '' : ' sect'} settings set-group set-navs">${lead}${gs.map((g) => {
        const s = summary[g.k] ? summary[g.k]() : '';
        return `<button class="set-nav tn-${SET_TONE[g.k]}" data-act="set-g" data-g="${g.k}">${setTile(g.ic)}<span><b>${g.title}</b>${s ? `<small>${esc(s)}</small>` : ''}</span>${icon('fwd', 'flip-rtl set-go')}</button>`;
      }).join('')}</nav>`;
    };
    // an update waiting is worth seeing without looking for it
    const upd = groups.get('app').els.find((e) => e.matches('.upd-row') && e.querySelector('[data-act="app-update"]'));
    /* notes67 settings r1-3: the account, the groups and «اللغة والشكل» first; «إزاي أستخدم التطبيق» after them (it took
       the best spot and pushed the groups about 380px down); an update waiting still shows on top. r3-3: it was a card of
       one row, and so was «نسخ واستيراد»: both are rows of one card (dividers and values as the groups card), after the
       language card; «امسح حسابي» keeps its own card on «عن التطبيق» */
    return `<header class="page-head"><h1>${L('الإعدادات', 'Settings', 'الإعدادات')}</h1></header>
      ${upd ? `<section class="card sect settings set-group set-upd tn-lapis">${upd.outerHTML}</section>` : ''}
      ${card(groups.get('account'), '')}
      ${nav(['reading', 'reader', 'experience', 'circle', 'notifications'])}
      ${card(groups.get('look'), '', ' sect')}
      ${nav(['notes', 'app'], false, `<button class="set-nav tn-lapis set-guide" data-act="set-g" data-g="guide">${setTile('question')}<span><b>${V.guideTitle()}</b></span>${icon('fwd', 'flip-rtl set-go')}</button>`)}
      ${card(groups.get('leave'), '', ' set-leave sect')}${groups.get('app').els.length ? '' : credits()}`;
  }
  /* Reader preferences (this device): tools side when sideways, whose marks show, page turning. */
  function readingSettings() {
    const R = A.R;
    if (!R || !R.marksPref) return '';
    const seg = (act, cur, opts) => `<div class="seg sm">${opts.map(([k, t]) => `<button class="${cur === k ? 'on' : ''}" data-act="${act}" data-v="${k}" aria-pressed="${cur === k}">${t}</button>`).join('')}</div>`;
    const paged = !!U.store.get('readerPrefs', {}).paged;
    const native = !!(A.Sys && A.Sys.canOrient && A.Sys.canOrient());
    // «القراية» first (goal, streak, spoilers, contents, focus), then «القارئ» (how the book shows and turns);
    // each row is its name and its control; what it does sits behind «؟»
    return `<h3 class="set-h">${icon('book')}${L('القراءة', 'Reading')}</h3>
      ${V.goalSettings ? V.goalSettings() : ''}
      ${V.awaySettings ? V.awaySettings() : ''}
      <div class="set-row"><span>${icon('eyeoff')}${V.setName(L('من غير حرق', 'No spoilers', 'بلا حرق'), 'nospoil', L('ملاحظات الحلقة بتستخبى لحد ما توصل لصفحتها', 'Circle notes stay hidden until you reach their page', 'تختفي ملاحظات الحلقة حتى تصل إلى صفحتها'))}</span><label class="switch"><input type="checkbox" id="set-nospoil" ${V.noSpoil() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('list')}${V.setName(L('حط عناوين للفهرس', 'Add contents headings', 'إضافة عناوين للفهرس'), 'hdon')}</span><label class="switch"><input type="checkbox" id="set-hdon" ${A.Hd && A.Hd.on() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('clock')}${V.setName(L('اقترح قعدة تركيز', 'Suggest a focus session', 'اقترح جلسة تركيز'), 'focus')}</span><label class="switch"><input type="checkbox" id="set-rdfocus" ${R.focusAsk && R.focusAsk() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row" data-sg="page"><span>${icon('scroll')}${L('التقليب', 'Page turning')}</span>${V.pick('rd-paged', R.upWay ? { paged: 'page', spread: 'spread' }[R.upWay()] || 'scroll' : paged ? 'page' : 'scroll', [['scroll', L('تمرير', 'Scroll', 'تمرير')], ['page', L('صفحة صفحة', 'Page by page', 'صفحة صفحة')], ['spread', L('صفحتين', 'Two pages', 'صفحتان')]], L('التقليب', 'Page turning'))}</div>
      <div class="set-row" data-sg="page"><span>${icon('eye')}${V.setName(L('إضافات الصفحة', 'Page marks', 'إضافات الصفحة'), 'marks', L('تظليل الحلقة وملاحظاتها', "The circle's highlights and notes", 'تظليل الحلقة وملاحظاتها'))}</span>${V.pick('rd-marks', R.marksPref(), [['all', L('الكل', 'Everyone')], ['mine', L('بتاعتي', 'Mine', 'إضافاتي')], ['none', L('ولا حاجة', 'None', 'لا شيء')], ...(R.marksPref() === 'custom' ? [['custom', L('على مزاجي', 'Custom', 'مخصص')]] : [])], L('إضافات الصفحة', 'Page marks', 'إضافات الصفحة'))}</div>
      <div class="set-row" data-sg="page"><span>${icon('book')}${V.setName(L('شكل الكتاب', 'Book look'), 'book', L('غلاف وحافة ورق في «صفحة صفحة»', 'A cover and page edges in “Page by page”', 'غلاف وحافة أوراق في «صفحة صفحة»'), false)}</span><label class="switch"><input type="checkbox" id="set-rdbook" ${R.bookPref() ? 'checked' : ''}><i></i></label></div>
      ${R.turnBtns ? `<div class="set-row" data-sg="page"><span>${icon('pgturn')}${V.setName(L('زراير التقليب', 'Page turn buttons', 'أزرار التقليب'), 'turn')}</span><label class="switch"><input type="checkbox" id="set-rdturn" ${R.turnBtns() ? 'checked' : ''}><i></i></label></div>` : ''}
      ${R.turnMotion ? `<div class="set-row" data-sg="page"><span>${icon('scroll')}${V.setName(L('حركة التقليب', 'Page-turn motion', 'حركة التقليب'), 'turnmo')}</span><label class="switch"><input type="checkbox" id="set-rdturnmo" ${R.turnMotion() ? 'checked' : ''}><i></i></label></div>` : ''}
      ${R.panelRx ? `<div class="set-row" data-sg="page"><span>${icon('heart')}${V.setName(L('زرار التفاعل في اللوحة', 'Reactions in the panel', 'زر التفاعل في اللوحة'), 'panelrx')}</span><label class="switch"><input type="checkbox" id="set-rdpanelrx" ${R.panelRx() ? 'checked' : ''}><i></i></label></div>` : ''}
      <div class="set-row" data-sg="place"><span>${icon('bookmark')}${V.setName(L('النقط', 'Dots', 'النقاط'), 'dots', L('دوس على نقطة تعلّم مكانك', 'Tap a dot to mark your place', 'اضغط نقطة لتعلّم مكانك'), false)}</span>${V.pick('rd-pillshow', R.pillShow(), [['always', L('دايمًا', 'Always', 'دائمًا')], ['bars', L('مع الأزرار', 'With the bars')], ['off', L('مخفية', 'Off')]], L('نقط «وقفت هنا»', '«Stopped here» dots', 'نقاط «وقفت هنا»'))}</div>
      ${R.pillShow() !== 'off' ? `<div class="set-row sub" data-sg="place"><span>${L('عدد النقط', 'How many dots', 'عدد النقاط')}</span>${V.pick('rd-pillcount', String(R.pillCount()), [['8', L.num(8)], ['12', L.num(12)], ['20', L.num(20)]], L('عدد النقط', 'How many dots', 'عدد النقاط'))}</div>
      <div class="set-row sub" data-sg="place"><span>${L('لون الخط', 'Line colour', 'لون الخط')}</span><div class="seg sm swatches">${[['green', 'var(--jade)', L('أخضر', 'Green')], ['gold', 'var(--gold)', L('دهبي', 'Gold', 'ذهبي')], ['red', 'var(--rubric)', L('أحمر', 'Red')], ['blue', 'var(--lapis)', L('أزرق', 'Blue')]].map(([k, c, t]) => `<button class="${R.lineColor() === k ? 'on' : ''}" data-act="rd-linecolor" data-v="${k}" aria-pressed="${R.lineColor() === k}" aria-label="${t}" title="${t}"><i style="--c:${c}"></i></button>`).join('')}</div></div>` : ''}
      ${native ? `<div class="set-row" data-sg="side"><span>${icon('swap')}${L('اتجاه القراية', 'Reading orientation', 'اتجاه القراءة')}</span>${V.pick('rd-orient', R.orientPref(), [['auto', L('حسب الموبايل', 'Follow phone', 'حسب الهاتف')], ['portrait', L('بالطول', 'Upright', 'عمودي')], ['landscape', L('بالعرض', 'Sideways', 'أفقي')]], L('اتجاه القراية', 'Reading orientation', 'اتجاه القراءة'))}</div>` : ''}
      <div class="set-row" data-sg="side"><span>${icon('rotate')}${L('اقترح القراية بالعرض', 'Suggest reading sideways', 'اقترح القراءة الأفقية')}</span><label class="switch"><input type="checkbox" id="set-rdask" ${R.orientAsk() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row" data-sg="side"><span>${icon('panel')}${V.setName(L('الأدوات بالعرض', 'Tools sideways', 'الأدوات أفقيًا'), 'tools')}</span>${seg('rd-tools', R.toolsSide(), [['right', L('يمين', 'Right')], ['left', L('شمال', 'Left', 'يسار')]])}</div>
      ${A.P && A.P.native ? `<div class="set-row" data-sg="page"><span>${icon('fit')}${V.setName(L('اخفي شريط الساعة', 'Hide the clock bar', 'أخفِ شريط الساعة'), 'rdfull')}</span><label class="switch"><input type="checkbox" id="set-rdfull" ${R.fullPref() ? 'checked' : ''}><i></i></label></div>` : ''}`;
  }
  V.actions.digits = (a) => {
    L.setDigits(a.dataset.d);
    V.render(true);
  };
  V.actions['set-emoji'] = async (a) => {
    const emoji = a.dataset.emo || '';
    const m = S.members.get(S.me) || {};
    if ((m.emoji || '') === emoji) return;
    if (A.Use) A.Use.hit('char.pick');
    await D.updateMe(() => ({ emoji }));
    U.toast(emoji ? L(`علامتك بقت ${emoji}`, `Your mark is now ${emoji}`, `أصبحت علامتك ${emoji}`) : L('هيظهر أول حرف من اسمك', 'Showing the first letter of your name', 'سيظهر أول حرف من اسمك'));
  };
  V.actions['rd-tools'] = (a) => {
    A.R.setToolsSide(a.dataset.v);
    V.render();
  };
  V.actions['rd-pillshow'] = (a) => {
    A.R.setEdge('rdPillShow', a.dataset.v);
    V.render();
  };
  V.actions['rd-pillcount'] = (a) => {
    A.R.setEdge('rdPillCount', +a.dataset.v);
    V.render();
  };
  V.actions['rd-linecolor'] = (a) => {
    A.R.setEdge('rdLineColor', a.dataset.v);
    V.render();
  };
  V.actions['rd-orient'] = (a) => {
    U.store.set('rdOrient', a.dataset.v);
    V.render();
  };
  V.actions['rd-marks'] = (a) => {
    A.R.setMarks(a.dataset.v, true);
    V.render();
  };
  V.actions['rd-paged'] = (a) => {
    const p = Object.assign({ zoom: 1, theme: 'day' }, U.store.get('readerPrefs', {}));
    const v = a.dataset.v;
    p.paged = v === 'page' || v === 'spread';
    if (p.paged) p.zoom = 1;
    // «صفحتين» kept for the other ways of holding the screen stays
    if (A.R && A.R.setPagedPref) A.R.setPagedPref(p.paged, { scroll: 'scroll', page: 'paged', spread: 'spread' }[v]);
    U.store.set('readerPrefs', p);
    V.render();
  };
  V.actions.theme = (a) => {
    const t = a.dataset.t || a.dataset.v; // a button (data-t) or Settings' menu (data-v)
    if (!['system', 'light', 'dark'].includes(t)) return; // (the reader's page looks have their own)
    U.store.set('theme', t);
    V.applyTheme();
    V.render();
  };
  const darkQ = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  V.applyTheme = () => {
    const t = U.store.get('theme', 'light');
    if (t === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    const dark = t === 'dark' || (t === 'system' && !!(darkQ && darkQ.matches));
    for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = dark ? '#0f1115' : '#f6f4ef';
    // a theme button already drawn (sign-in, circles) follows at once: it shows the theme a tap switches to
    for (const b of document.querySelectorAll('.theme-t')) {
      b.innerHTML = icon(dark ? 'sun' : 'moon');
      b.setAttribute('aria-label', themeLabel(dark));
    }
    if (A.Sys) A.Sys.refresh();
  };
  function themeLabel(dark) { return dark ? L('الوضع الفاتح', 'Light mode') : L('الوضع الغامق', 'Dark mode', 'الوضع الداكن'); }
  V.isDark = () => {
    const t = U.store.get('theme', 'light');
    return t === 'dark' || (t === 'system' && !!(darkQ && darkQ.matches));
  };
  V.toggleTheme = () => {
    U.store.set('theme', V.isDark() ? 'light' : 'dark');
    V.applyTheme();
  };
  V.themeBtn = (attr) => `<button class="ib round theme-t" ${attr} aria-label="${themeLabel(V.isDark())}">${icon(V.isDark() ? 'sun' : 'moon')}</button>`;
  V.actions['theme-toggle'] = () => {
    V.toggleTheme();
    V.render();
  };
  if (darkQ && darkQ.addEventListener) darkQ.addEventListener('change', () => U.store.get('theme', 'light') === 'system' && V.applyTheme());
  document.addEventListener('change', (e) => {
    if (e.target.id === 'set-hijri') {
      U.store.set('hijri', e.target.checked);
      V.render();
    }
    // n68 أفكار ٩ / ١١ (per phone; Today reads them on its next draw)
    if (e.target.id === 'set-pkwhy') U.store.set('pokeWhy', e.target.checked);
    if (e.target.id === 'set-rccheer') U.store.set('raceCheerAll', e.target.checked);
    if (e.target.id === 'set-pageupd' && V.setPageUpd) V.setPageUpd(e.target.checked); // notes71 B4, synced (priv)
    if (e.target.id === 'set-rdfull') U.store.set('rdFull', e.target.checked);
    if (e.target.id === 'set-rdbook') A.R.setBookLook(e.target.checked);
    if (e.target.id === 'set-rdturn') A.R.setTurnBtns(e.target.checked); // rdTurnBtns, per phone
    if (e.target.id === 'set-rdturnmo') A.R.setTurnMotion(e.target.checked); // notes73 r14: rdTurnMotion, per phone
    if (e.target.id === 'set-rdpanelrx') A.R.setPanelRx(e.target.checked); // n68 idea 16: rdPanelRx, per phone
    if (e.target.id === 'set-rdask') U.store.set('rdOrientAsk', e.target.checked);
    if (e.target.id === 'set-nospoil') U.store.set('noSpoil', e.target.checked);
    if (e.target.id === 'set-hdon') U.store.set('hdOn', e.target.checked);
    if (e.target.id === 'set-throw1') U.store.set('throwOneTap', e.target.checked); // n68 أفكار ٣٥, per phone
    if (e.target.id === 'set-throws') D.updateMe(() => ({ noThrows: !e.target.checked })).catch(() => {});
    if (e.target.id === 'set-rdfocus') U.store.set('rdFocusAsk', e.target.checked);
    if (e.target.id === 'set-mesay') U.store.set('meSay', e.target.checked); // n68 أفكار ٤٣
    if (e.target.id === 'set-usage' && A.Use) A.Use.setOn(e.target.checked);
    if (e.target.id === 'set-haptics') {
      U.store.set('haptics', e.target.checked);
      if (e.target.checked) U.buzz('ok');
    }
    if (e.target.id === 'set-sound') {
      U.store.set('sound', e.target.checked);
      if (e.target.checked) U.chime('ok');
    }
  });
  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'me-form') return;
    e.preventDefault();
    const nick = e.target.querySelector('#me-nick').value.trim();
    if (!nick) return;
    await D.updateMe(() => ({ nick: nick.slice(0, 40) }));
    const inp = e.target.querySelector('#me-nick'), b = e.target.querySelector('button');
    if (inp) inp.dataset.saved = nick.slice(0, 40);
    if (b) saveOff(b, true);
    // climb52 settings-r7-1: a green ✓ for a moment after saving (kept across a re-draw), then the quiet «احفظ» again
    savedAt = Date.now();
    const lit = (on) => {
      const x = document.querySelector('#me-form .set-save');
      if (!x || !x.classList.contains('off')) return;
      x.classList.toggle('done', on);
      if (on) x.setAttribute('aria-label', L('اتحفظ', 'Saved', 'تم الحفظ'));
      else x.removeAttribute('aria-label');
    };
    lit(true);
    setTimeout(() => Date.now() - savedAt >= SAVED_MS - 50 && lit(false), SAVED_MS);
    U.toast(L('اتحفظ', 'Saved', 'تم الحفظ'));
  });
  /* «احفظ» is a quiet edged pill (no lip, readable grey words) while the name is the saved one, and the blue button
     with the lip once it differs. climb52 settings-r7-1: r6-5's green ✓ at rest read as "done" or "press me"; the ✓
     shows only for a moment after a save */
  const saveOff = (b, off) => {
    b.classList.toggle('off', off);
    if (off) b.setAttribute('aria-disabled', 'true');
    else b.removeAttribute('aria-disabled');
    if (!off) {
      b.classList.remove('done');
      b.removeAttribute('aria-label');
    }
  };
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'me-nick') return;
    const b = e.target.form && e.target.form.querySelector('button');
    const v = e.target.value.trim();
    if (b) saveOff(b, !v || v === (e.target.dataset.saved || ''));
    const box = e.target.closest('.set-nick'), d = nickDir(v);
    if (box) { if (d) box.setAttribute('dir', d); else box.removeAttribute('dir'); }
  });
})();
