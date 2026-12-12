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

  /* «الحلقة»: news (who is reading, the weekly challenge, activity), the circle chat, the leaderboard and members. */
  V.screens.circle = (opts = {}) => {
    const c = S.circle || {};
    const seg = ['news', 'chat', 'board', 'members'].includes(opts.seg) ? opts.seg : 'news';
    const online = D.onlineIds();
    const canAdmin = S.isOwner || S.canEdit;
    const ids = D.memberIds();
    // «المجلس» (owner, 2026-12-04): one stream of every message in the circle (majlis.js); its badge is one total
    const chatUnread = V.mjUnread ? V.mjUnread() : V.unread('_c', 'gen');
    const segs = [
      ['news', L('الأخبار', 'News')],
      ['chat', L('المجلس', 'Majlis', 'المجلس'), chatUnread],
      ['board', L('الساحة', 'Arena', 'الساحة')], // the weekly boss and the ranking
      ['members', L('الأعضاء', 'Members')],
    ];
    let body = '';
    if (seg === 'news') body = newsSeg();
    else if (seg === 'chat') body = V.majlisSeg ? V.majlisSeg(opts) : `<section class="card chat">${V.thread('_c', 'gen', { cls: 'tall', placeholder: L('اكتب للحلقة…', 'Write to the circle…') })}</section>`;
    else if (seg === 'board') body = boardSeg(opts.board || 'week', online);
    else body = membersSeg(online);
    return `<div class="circle">
      <header class="circle-head">
        <div class="ch-t"><h1 dir="auto">${esc(c.name || L('حلقة القراءة', 'Reading Circle'))}</h1></div>
        <div class="ch-avs" aria-hidden="true">${ids.slice(0, 4).map((u) => D.avatar(u, 'sm')).join('')}</div>
        <button class="btn sm ghost" data-act="invite">${icon('share')}${L('اعزم', 'Invite', 'ادعُ')}</button>
        ${canAdmin && D.canWrite() ? `<button class="ib round" data-act="edit-circle" aria-label="${L('بيانات الحلقة والهدف الأسبوعي', 'Circle details & weekly goal')}">${icon('edit')}</button>` : ''}
        <button class="ib round" data-act="circle-more" aria-label="${L('اختيارات الحلقة', 'Circle options', 'خيارات الحلقة')}">${icon('more')}</button>
        <p class="ch-sub">${L.count(S.members.size, 'member')}${c.motto ? ` • <span dir="auto">${esc(c.motto)}</span>` : ''}</p>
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
    if (canAdmin) items.push({ ic: 'edit', t: L('بيانات الحلقة', 'Circle details', 'بيانات الحلقة'), fn: () => V.actions['edit-circle']() });
    items.push({ ic: 'calendar', t: L('أيام الإجازة', 'Days off', 'أيام الإجازة'), fn: () => V.offSheet() });
    // «جلسة الكتاب» (session.js): under «المجلس»'s book filter, for that book
    const o = (V.state && V.state.opts) || {};
    const fb = o.seg === 'chat' && o.mb && S.books.has(o.mb) ? o.mb : '';
    // circle-r6-12: a session is a meeting at a set time (session.js), not the voice room (its link, «أوضة الصوت» in the
    // details): the clock, so the two no longer share the headphones and read as one thing under two names
    if (A.Sess && A.Sess.canAdd && A.Sess.canAdd(fb)) items.push({ ic: 'clock', cls: 'sess-new', t: L('جلسة جديدة', 'New session', 'جلسة جديدة'), fn: () => A.Sess.sheet(fb) });
    items.push({ ic: 'share', t: L('اعزم صحابك', 'Invite friends', 'ادعُ أصدقاءك'), fn: () => V.actions.invite && V.actions.invite() });
    if (V.circleMenu) items.push({ ic: 'users', t: L('حلقاتي', 'My circles', 'حلقاتي'), fn: () => V.actions['circle-menu']() });
    items.push({ ic: 'bolt', t: L('إزاي أكسب XP؟', 'How do I earn XP?', 'كيف أكسب XP؟'), fn: () => V.actions['xp-help']() });
    // the same steps as Settings › الحلقة (the owner first picks who takes the circle; owner, 2026-12-03)
    if (A.P.role && A.P.role() && V.actions['leave-circle']) items.push({ ic: 'logout', cls: 'leave', danger: true, t: L('اخرج من الحلقة', 'Leave the circle', 'غادر الحلقة'), fn: () => V.actions['leave-circle']() });
    V.menu(items);
  };

  function newsSeg() {
    const feed = newsBlock();
    return `${V.liveBlock ? V.liveBlock() : ''}
      ${V.pinnedBlock ? V.pinnedBlock() : ''}
      ${V.sections('circle-news', {})}
      ${feed || V.empty(L('مفيش أخبار لسه', 'No news yet', 'لا أخبار بعد'), '')}`;
  }

  /* ---------- «آخر الأخبار» (the circle's news; it used to live in v-home.js as V.feedBlock) ----------
     Search, a kind and a person narrow it down, in the filter bar the book's notes have (V.filterBar; owner, round 3:
     it was folded behind «دوّر وفلتر»). Highlights in a row from the same person in the same book
     fold into one card. «خلّص الورد» and the like are two calm lines: who and what, then the book and when. */
  const newsF = { q: '', k: '', u: '', n: 20 };
  /* The kind filter: the note kinds as on the book's notes and in the notebook (V.kindChips: same names, order,
     counts), then the news' own two: portions (finished portions and books, plan changes, days off) and books. */
  const newsKindOf = (x) => (x.kind === 'hls' ? 'hl' : x.kind === 'note' ? (x.n.kind ? V.kindOf(x.n) : 'hl') : x.kind === 'ink' ? 'ink' : x.kind === 'pics' ? 'pic' : x.kind === 'newbook' ? 'books' : x.kind === 'lib' || x.kind === 'shelf' ? 'lib' : 'wird');
  const newsExtra = () => [['ink', V.kindLabel('ink')], ...(A.Pics ? [['pic', V.kindLabel('pic')]] : []), ['wird', L('الأوراد', 'Portions', 'الأوراد')], ['books', L('كتب', 'Books')], ['lib', L('المكتبة', 'Shelves', 'المكتبة')]];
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
      const at = A.InkX ? A.InkX.iso(d.at) : String(d.at || '');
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
    for (const n of S.notes.values()) if (!pinned.has(n.id)) items.push({ t: n.at, kind: 'note', n, u: n.by });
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
    if (A.Sess) items.push(...A.Sess.events()); // «جلسة الكتاب»: a new one and a cancelled one (session.js)
    items.sort((a, b) => String(b.t).localeCompare(String(a.t)));
    // fold highlights in a row (same person and book, within 6 hours) into one card; ones on pages I haven't
    // reached («من غير حرق») fold only with each other, so a card is all open or all locked
    const out = [];
    const spoils = (n) => !!(V.isSpoiler && V.isSpoiler(n));
    for (const x of items) {
      const isHl = x.kind === 'note' && (!x.n.kind || x.n.kind === 'hl');
      const prev = out[out.length - 1];
      if (isHl && prev && (prev.kind === 'hls' || (prev.kind === 'note' && (!prev.n.kind || prev.n.kind === 'hl'))) && prev.u === x.u && (prev.kind === 'hls' ? prev.list[0] : prev.n).b === x.n.b && spoils(prev.kind === 'hls' ? prev.list[0] : prev.n) === spoils(x.n) && new Date(prev.t0 || prev.t) - new Date(x.t) < 6 * 36e5) {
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
    if (x.kind === 'note') parts.push(V.isSpoiler && V.isSpoiler(x.n) ? '' : x.n.text || '', (D.book(x.n.b) || {}).title || '');
    else if (x.kind === 'hls') parts.push(...x.list.map((n) => (V.isSpoiler && V.isSpoiler(n) ? '' : n.text || '')), (D.book(x.list[0].b) || {}).title || '');
    else if (x.kind === 'shelf') parts.push(...x.list.map((it) => `${it.title || ''} ${it.author || ''}`));
    else if (x.kind === 'lib') parts.push(...x.list.map((e) => (e.it.pv ? libTitle(e) : `${e.it.title || ''} ${e.it.author || ''} ${libLock(x.u, e) ? '' : e.it.review || ''}`)));
    else if (x.kind === 'ink') parts.push(V.kindLabel('ink'), x.lock || !A.InkX ? '' : x.list.map((d) => A.InkX.words(d)).join(' '), (D.book(x.b) || {}).title || '');
    else if (x.kind === 'pics') parts.push(A.Pics.newsText(x));
    else if (x.kind === 'sess') parts.push(A.Sess.newsWhat(x), (S.books.get(x.s.b) || {}).title || '', x.s.note || '');
    else if (x.b) parts.push(x.b.title || '');
    return parts.join(' ').toLowerCase();
  };
  function newsList() {
    const q = newsF.q.trim().toLowerCase();
    const all = newsItems();
    const list = all.filter((x) => (!newsF.k || newsKindOf(x) === newsF.k) && (!newsF.u || x.u === newsF.u) && (!q || newsText(x).includes(q)));
    const top = list.slice(0, newsF.n);
    if (!top.length) return all.length ? `<p class="feed-none muted">${L('مفيش أخبار بالشكل ده', 'Nothing matches', 'لا أخبار مطابقة')}</p>` : '';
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
  const newsChips = () => {
    const q = newsF.q.trim().toLowerCase();
    const pool = newsItems().filter((x) => (!newsF.u || x.u === newsF.u) && (!q || newsText(x).includes(q)));
    const n = (k) => pool.filter((x) => newsKindOf(x) === k).length;
    return V.kindChips({ list: pool, cur: newsF.k, act: 'news-k', attr: 'data-k', all: '', cls: 'feed-k', kindOf: (x) => { const k = newsKindOf(x); return V.NOTE_KINDS.includes(k) ? k : ''; }, extra: newsExtra().map(([v, t]) => [v, t, n(v)]) });
  };
  /* circle-r3-o1 (owner, round 3): the book notes' filter bar (V.filterBar), always open: the search box, the kind
     chips with counts, then «كل الناس ⌄» (the person, a menu like «كل الفصول»; it was a row of named tiles) */
  function newsBlock() {
    const body = newsList();
    if (!body) return '';
    const who = D.memberIds().length > 1
      ? V.pickPill({ act: 'news-who', cls: 'news-who', set: !!newsF.u, ic: newsF.u ? D.avatar(newsF.u, 'xs') : icon('users'), t: newsF.u ? esc(D.name(newsF.u)) : L('كل الناس', 'Everyone', 'الجميع') })
      : '';
    const q = V.fbarQ({ id: 'news-q', value: newsF.q, ph: L('دوّر في الأخبار', 'Search the news', 'ابحث في الأخبار') });
    return `<section class="feed" aria-label="${L('آخر الأخبار', 'Latest', 'آخر الأخبار')}">
      ${V.filterBar({ cls: 'news-bar', q, add: who, chips: newsChips() })}
      <div id="news-list">${body}</div></section>`;
  }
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
  };
  V.fitList = fitList;
  const fitChat = (end) => {
    const m = document.querySelector('.seg-chat .chat .msgs');
    if (!m) return;
    fitList(m, end);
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
  V.actions['news-k'] = (a) => ((newsF.k = a.dataset.k), (newsF.n = 20), V.render());
  // «كل الناس ⌄»: everyone, then each member (face and name), the chosen one ✓ (data-v = the member's id)
  V.actions['news-who'] = () => {
    const pick = (u) => () => ((newsF.u = u), (newsF.n = 20), V.render());
    V.menu(
      [{ v: '', ic: newsF.u ? 'blank' : 'check', cls: newsF.u ? '' : 'on', t: L('كل الناس', 'Everyone', 'الجميع'), fn: pick('') }].concat(
        D.memberIds().map((u) => ({ v: u, ic: newsF.u === u ? 'check' : 'blank', cls: `news-who-mi${newsF.u === u ? ' on' : ''}`, t: `${D.avatar(u, 'xs')}<bdi>${esc(D.name(u))}</bdi>`, fn: pick(u) })),
      ),
      L('أخبار مين؟', 'News from', 'أخبار مَن؟'),
    );
  };
  // typing only redraws the list and the kind chips' counts, so the keyboard stays up
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'news-q') return;
    newsF.q = e.target.value;
    newsF.n = 20;
    const el = document.getElementById('news-list');
    if (el) el.innerHTML = newsList();
    V.fbarChips(e.target.closest('.fbar'), newsChips());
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
    if (x.kind === 'note') return V.noteCard(x.n, { showBook: V.newsShowsBook(x.n.b), meta: 'news' });
    if (x.kind === 'ink') return inkCard(x);
    if (x.kind === 'pics') return A.Pics.newsCard(x);
    if (x.kind === 'hls') {
      const ns = x.list.slice().sort((a, b2) => a.page - b2.page);
      if (V.isSpoiler && ns.some((n) => V.isSpoiler(n))) return V.lockedCard(ns[0], { showBook: V.newsShowsBook(ns[0].b), meta: 'news' }); // folded all locked (above)
      const book = D.book(ns[0].b);
      const p0 = ns[0].page, p1 = ns[ns.length - 1].page;
      return `<article class="ncard hls">
        ${V.newsHead({ by: x.u, tap: true, name: L(`${L.count(ns.length, 'highlight')} من ${esc(D.name(x.u))}`, `${ns.length} highlights from ${esc(D.name(x.u))}`, `${L.count(ns.length, 'highlight', 'nom')} من ${esc(D.name(x.u))}`), line: `<span>${L('ص', 'p.')} ${L.num(p0)}${p1 !== p0 ? `–${L.num(p1)}` : ''}</span>`, at: x.t, book: V.newsShowsBook(ns[0].b) && book })}
        <div class="hls-row">${ns.slice(0, 4).map((n) => `<button class="hls-t" data-act="open-note" data-nid="${esc(n.id)}" style="--c:${U.col(n.color)}">${n.crop ? `<img src="${esc(n.crop)}" alt="" loading="lazy">` : `<span dir="auto">${esc((n.text || L('تظليل', 'Highlight')).slice(0, 40))}</span>`}</button>`).join('')}${ns.length > 4 ? `<button type="button" class="hls-more" data-act="book-tab" data-b="${esc(ns[0].b)}" data-tab="notes" aria-label="${esc(L(`كل التظليلات (${L.num(ns.length)})`, `All highlights (${ns.length})`, `كل التظليلات (${L.num(ns.length)})`))}">+${L.num(ns.length - 4)}</button>` : ''}</div>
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
      // «جلسة الكتاب»: made or cancelled (session.js); a tap on the book opens its «المجلس»
      const when = A.Sess.whenLong ? A.Sess.whenLong(x.s.start) : '';
      what = x.cx ? L(`الجلسة اتلغت: ${when}`, `Session cancelled: ${when}`, `أُلغيت الجلسة: ${when}`) : L(`جلسة جديدة: ${when}`, `New session: ${when}`, `جلسة جديدة: ${when}`);
      const bk = S.books.get(x.s.b);
      if (bk) extra = `<button type="button" class="lnk sm" data-act="majlis" data-b="${esc(bk.id)}" dir="auto">${esc(bk.title)}</button>`;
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
    return `<div class="ev ${cls}"><span class="ev-av"${x.u ? ` data-act="member" data-uid="${esc(x.u)}"` : ''}>${D.avatar(x.u, 'sm')}<i class="ev-b">${icon(ic)}</i></span><p${go ? ` class="ev-go" data-act="news-go" role="button" tabindex="0" ${go}` : ''}><span class="ev-l1 ev-w" dir="auto">${what}</span><small class="ev-l2"><b data-act="member" data-uid="${esc(x.u || '')}">${esc(D.name(x.u))}</b><span>${L.ago(x.t)}</span>${extra}</small>${rev}</p>${evKey && x.u && V.rxPill ? V.rxPill('ev', evKey, { cls: 'sm', keep: true }) : ''}</div>`;
  }

  function boardSeg(mode, online) {
    const board = G.board(mode);
    const medal = ['gold', 'silver', 'bronze'];
    return `${V.sections('circle-board', {})}<section class="card board sect">
      <header><h2>${icon('trophy')}${L('الصدارة', 'Leaderboard')}</h2><div class="seg sm"><button class="${mode === 'week' ? 'on' : ''}" data-act="board" data-m="week">${L('الأسبوع ده', 'This week', 'هذا الأسبوع')}</button><button class="${mode === 'all' ? 'on' : ''}" data-act="board" data-m="all">${L('كل الوقت', 'All time', 'منذ البداية')}</button></div></header>
      ${board.length >= 3 ? podium(board.slice(0, 3), mode) : ''}
      <ol class="lb">${board
        .map((s, i) => `<li class="${s.uid === S.me ? 'me' : ''}"><button data-act="member" data-uid="${esc(s.uid)}"><span class="rank ${medal[i] || ''}" aria-label="${L(`المركز ${L.num(i + 1)}`, `#${i + 1}`)}">${L.num(i + 1)}</span>${D.avatar(s.uid, 'md')}${online.has(s.uid) ? '<i class="on-dot"></i>' : ''}
          <span class="lb-n"><b>${esc(D.name(s.uid))}</b><small>${V.star(L.num(s.lv), 'xs gold')} ${esc(G.title(s.lv))}${s.streak ? `<span class="flame-t">${icon('flame')}${L.num(s.streak)}</span>` : ''}</small></span>
          <span class="lb-xp"><b>${L.num(mode === 'week' ? s.week : s.xp)}</b><small>XP</small></span></button></li>`)
        .join('')}</ol>
      <p class="muted sm lb-foot"><button class="lnk" data-act="xp-help">${L('إزاي أكسب XP؟', 'How do I earn XP?', 'كيف أكسب XP؟')}</button></p>
    </section>`;
  }

  /* circle-r6-9: every member row's second line is the same small edged pills, numbers in ink and icons coloured as in
     the top bar: ⭐ level, 🔥 streak (grey at ٠), and for someone reading now a green «📖 ص ١٩»; the words «مستوى» /
     «في القراية» and the book's title are read out (and the title is in the member's sheet, auth.js memberMenu) */
  const memPills = (s, reading) => {
    const pg = reading && reading.p ? L(`ص ${L.num(reading.p)}`, `p. ${reading.p}`, `ص ${L.num(reading.p)}`) : L('بيقرا', 'reading', 'يقرأ');
    const rb = reading && S.books.get(reading.b);
    return `<small class="mem-st"><span class="mpill mp-lv" title="${L(`مستوى ${L.num(s.lv)}`, `Level ${s.lv}`, `المستوى ${L.num(s.lv)}`)}"><span class="vh">${L('مستوى', 'Level', 'المستوى')}</span>${icon('star')}<b>${L.num(s.lv)}</b></span><span class="mpill mp-fl${s.streak ? ' hot' : ''}" title="${L(`${L.count(s.streak || 0, 'day')} ورا بعض`, `${s.streak || 0}-day streak`, `${L.count(s.streak || 0, 'day', 'nom')} متتالية`)}"><span class="vh">${L('السلسلة', 'Streak', 'السلسلة')}</span>${icon('flame')}<b>${L.num(s.streak || 0)}</b></span>${reading ? `<span class="mpill mp-rd"${rb ? ` title="${esc(rb.title)}"` : ''}><span class="vh">${L('في القراية', 'Reading', 'في القراءة')}${rb ? ` «${esc(rb.title)}»` : ''}</span>${icon('book')}<b>${pg}</b></span>` : ''}</small>`;
  };

  function membersSeg(online) {
    // the extra cards («العب مع صحابك» …) first, then the people (who's in the circle, who's reading now)
    return `${V.sections('circle-members', {})}<section class="card members">
      <ul>${D.memberIds()
        .map((u) => {
          const s = G.of(u);
          const reading = D.readingNow().find((x) => x.uid === u);
          const b = reading && S.books.get(reading.b);
          return `<li><button data-act="${V.memberMenu ? 'member-menu' : 'member'}" data-uid="${esc(u)}">${D.avatar(u, 'md')}${online.has(u) ? '<i class="on-dot"></i>' : ''}${V.awayTag ? V.awayTag(u) : ''}<span><b>${esc(D.name(u))}${A.P && A.P.role && A.P.role(u) !== 'member' ? ` <i class="role-tag">${A.P.role(u) === 'owner' ? L('صاحب الحلقة', 'owner') : L('مشرف', 'admin')}</i>` : ''}</b>${memPills(s, reading)}</span>${icon('more')}</button></li>`;
        })
        .join('')}</ul>
      <button class="btn full" data-act="invite">${icon('share')}${L('اعزم صحابك', 'Invite friends', 'ادعُ أصدقاءك')}</button>
    </section>`;
  }

  function podium(top, mode) {
    const order = [top[1], top[0], top[2]];
    const cls = ['silver', 'gold', 'bronze'];
    return `<div class="podium">${order
      .map((s, i) => `<button class="pd ${cls[i]}" data-act="member" data-uid="${esc(s.uid)}">${D.avatar(s.uid, i === 1 ? 'lg' : 'md')}<b>${esc(D.name(s.uid))}</b><small>${L.num(mode === 'week' ? s.week : s.xp)} XP</small><span class="pd-base"><span class="star8 ${cls[i]}"><b>${L.num(i === 1 ? 1 : i === 0 ? 2 : 3)}</b></span></span></button>`)
      .join('')}</div>`;
  }

  // the ranking's «الأسبوع ده / كل الوقت» switches in place: same screen (the boss doesn't replay), same scroll
  V.actions.board = (a) => {
    V.state.opts = Object.assign({}, V.state.opts, { seg: 'board', board: a.dataset.m });
    V.render();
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
        const xp = `<div class="pf-xp">${V.bar(s.span ? s.cur / s.span : 0, 'gold big')}<small>${L(`فاضل ⁧${L.num(s.toNext)} XP⁩ للمستوى ${L.num(s.lv + 1)}`, `${s.toNext} XP to level ${s.lv + 1}`, `بقي ⁧${L.num(s.toNext)} XP⁩ للمستوى ${L.num(s.lv + 1)}`)}</small></div>`;
        // climb52 me-r6-3: a friend's profile keeps the bar only: the XP they have left is a number only they act on
        const xpBar = `<div class="pf-xp">${V.bar(s.span ? s.cur / s.span : 0, 'gold big')}</div>`;
        const lv = live ?`<p class="live-t"><span class="pulse"></span>${L('في القراية دلوقتي', 'Reading right now', 'في القراءة الآن')}</p>` : '';
        /* climb52 me-r5-1: my own profile says only what the top bar doesn't (it already shows my name and streak): one
           edged row with the level's title, the rank and the way to the next level. climb52 me-r6-1: it leads with my
           own character and its gold level badge (a friend's profile's asset), not a stock ✦ tile */
        if (mine) return `<header class="pf-hero pf-mine card sect"><h1 class="vh">${L('أنا', 'Me')}</h1><div class="pf-av" aria-hidden="true">${D.avatar(uid, 'xl')}${V.star(L.num(s.lv), 'gold lvl-big')}</div>
          <div class="pf-t"><p class="pf-title"><b>${esc(G.title(s.lv))}</b>${rk}</p>${xp}${lv}</div></header>`;
        // climb52 me-r6-2: a friend's head is the same edged card as mine (no shadow), with their name
        /* climb52 me-r7-6: their streak is an edged flame pill beside the rank (the top bar's streak chip look), not a
           fourth tile: the tiles under the card are the same row of three as on «أنا» */
        const sv = G.streakView(uid);
        const streak = `<span class="pf-streak${sv.n ? (sv.risk ? ' risk' : ' hot') : ''}" title="${esc(L('ورا بعض', 'in a row', 'على التوالي'))}" aria-label="${esc(`${L.num(sv.n)} ${sv.unit} ${L('ورا بعض', 'in a row', 'على التوالي')}`)}">${icon('flame')}${L.num(sv.n)} ${sv.unit}</span>`;
        return `<header class="pf-hero pf-friend card sect">
        <div class="pf-av">${D.avatar(uid, 'xl')}${V.star(L.num(s.lv), 'gold lvl-big')}</div>
        <div class="pf-t"><h1 dir="auto">${esc(D.name(uid))}</h1><p class="pf-title"><span>${esc(G.title(s.lv))}</span>${rk}${streak}</p>${xpBar}${lv}</div>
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
          const tile = (cls, ic, num, u, label, title) => {
            const long = num.replace(/[^\d٠-٩۰-۹]/g, '').length >= 5 ? ' long' : '';
            return `<div class="stile ${cls}"${title ? ` title="${esc(title)}"` : ''}><span class="st-ic">${icon(ic)}</span><b class="sv${long}">${V.digits && !num.startsWith("<") ? V.digits(num) : num}${u}</b><small>${label}</small></div>`;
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
            tile('pages', 'scroll', L.num(s.pages), ` <i class="u">${unit(s.pages, 'صفحة', 'صفحات', 'page', 'pages')}</i>`, L('من البداية', 'all time', 'منذ البداية')),
            tile('books', 'shelf', L.num(shelf.length), ` <i class="u">${unit(shelf.length, 'كتاب', 'كتب', 'book', 'books')}</i>`, L('خلصت', 'finished', 'مكتملة')),
          ].join('');
        })()}
      </section>
      ${V.sections('me', { uid, mine, s })}
      <section class="card sect">
        ${/* ui-text r4 (me-r4-2): a small gold medal leads the title like its sibling cards' icons; the count is a gold pill */ ''}
        <header class="sec-h"><h2>${V.star('', 'xs bdg-h-ic')}${L('الأوسمة', 'Badges')}</h2><small class="cnt bdg-cnt">${L.of(s.badgeCount, (s.badges || []).length || G.BADGES.length)}</small></header>
        <div class="badges">${G.badgeGroups(s).map((grp) => V.badgeCard(grp, uid)).join('')}</div>
      </section>
    </div>`;
  };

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
    ['circle', 'users', L('الحلقة', 'The circle', 'الحلقة')],
    ['notifications', 'bell', L('التنبيهات والأصوات', 'Reminders & sounds', 'التنبيهات والأصوات')],
    ['look', 'globe', L('اللغة والشكل', 'Language & look', 'اللغة والمظهر')],
    ['notes', 'note', L('ملاحظاتي والبيانات', 'My notes & data', 'ملاحظاتي وبياناتي')],
    ['app', 'download', L('عن التطبيق', 'About the app', 'عن التطبيق')],
    ['leave', '', ''], // the account I'm signed in with and «خروج»: last, away from everything else
  ];
  const SET_PAGES = ['reading', 'reader', 'circle', 'notifications', 'notes', 'app'];
  // each group's colour: its row's icon tile on the main page and the tiles of the rows on its own page
  // climb52 settings-r6-8: notifications/sounds teal, not the red of «اخرج من الحلقة» (red = leaving and deleting only)
  const SET_TONE = { account: 'lapis', reading: 'jade', reader: 'lapis', circle: 'gold', notifications: 'teal', look: 'plum', notes: 'note', app: 'jade', leave: 'grey' };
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
    // the circle details' «نضّف الملفات القديمة» (pics.js): its long wording lives here (climb 52)
    sweep: () => [L('نضّف الملفات القديمة', 'Clean up old files', 'نظّف الملفات القديمة'), L('بيمسح الملفات اللي مالهاش لازمة، فيفضّي مكان.', 'Deletes files nothing uses, to free up space.', 'يحذف الملفات التي لا حاجة لها، فيوفّر مساحة.')],
    hdon: () => [L('حط عناوين للفهرس', 'Add contents headings', 'إضافة عناوين للفهرس'), [L('ضيف عناوين من صفحة الكتاب لفهرس الحلقة.', "Add headings on the book page for the circle's contents.", 'أضف عناوين من صفحة الكتاب لفهرس الحلقة.'), L('عناوين صحابك بتظهر حتى لو قفلتها.', "Your friends' headings show even if you turn this off.", 'عناوين أصدقائك تظهر حتى لو أغلقته.')]],
    nospoil: () => [L('من غير حرق', 'No spoilers', 'بلا حرق'), L('ملاحظات الحلقة على صفحات لسه ماوصلتهاش بتستخبى لحد ما توصلها. تقدر تفتح واحدة بإيدك.', "The circle's notes on pages you haven't reached stay hidden until you get there. You can still open one yourself.", 'تختفي ملاحظات الحلقة على الصفحات التي لم تصلها بعد حتى تبلغها. ويمكنك فتح إحداها بنفسك.')],
    rdfull: () => [L('اخفي شريط الساعة', 'Hide the clock bar', 'أخفِ شريط الساعة'), L('وقت القراية بس. اسحب من فوق تشوف الساعة.', 'Only while reading. Swipe down from the top to see the clock.', 'أثناء القراءة فقط. اسحب من الأعلى لترى الساعة.')],
    // what used to be a grey line under each row («السلسلة» has none: «يومية / أسبوعية» says it)
    focus: () => [L('اقترح قعدة تركيز', 'Suggest a focus session', 'اقترح جلسة تركيز'), L('مرة في اليوم، لما تفتح كتاب.', 'Once a day, when you open a book.', 'مرة في اليوم، عند فتح كتاب.')],
    marks: () => [L('إضافات الصفحة', 'Page marks', 'إضافات الصفحة'), L('تظليل الحلقة وملاحظاتها على الصفحات. وكمان من زرار العين وإنت بتقرا.', "The circle's highlights and notes on the pages. The eye button while reading sets this too.", 'تظليل الحلقة وملاحظاتها على الصفحات. ويضبطها زر العين أثناء القراءة أيضًا.')],
    book: () => [L('شكل الكتاب', 'Book look'), L('في «صفحة صفحة»: غلاف وحافة ورق حوالين الصفحة.', 'In “Page by page”: a cover and page edges around the page.', 'في «صفحة صفحة»: غلاف وحافة أوراق حول الصفحة.')],
    turn: () => [L('زراير التقليب', 'Page turn buttons', 'أزرار التقليب'), L('دايرة صغيرة على الصفحة: اللي قبلها فوق والجاية تحت.', 'A small circle on the page: previous at the top, next at the bottom.', 'دائرة صغيرة على الصفحة: السابقة في الأعلى والتالية في الأسفل.')],
    dots: () => [L('نقط «وقفت هنا»', '«Stopped here» dots', 'نقاط «وقفت هنا»'), L('نقط على حافة الصفحة: دوس على واحدة تعلّم السطر اللي وقفت عنده.', 'Dots on the edge of the page: tap one to mark the line you stopped at.', 'نقاط على حافة الصفحة: اضغط إحداها لتعلّم السطر الذي توقفت عنده.')],
    tools: () => [L('الأدوات بالعرض', 'Tools sideways', 'الأدوات أفقيًا'), L('التظليل والملاحظة والقلم ورقم الصفحة، لما الموبايل بالعرض.', 'Highlight, note, pen and the page box, when the phone is sideways.', 'التظليل والملاحظة والقلم ورقم الصفحة، حين يكون الهاتف أفقيًا.')],
    throws: () => [L('صحابي يرموا عليّا حاجات', 'Friends can throw things at me', 'يرمي أصدقائي عليّ أشياء'), L('بلونات وورد وغيرها، بالورقات اللي بيجمعوها.', 'Balloons, flowers and more, paid in the sheets they earn.', 'بالونات وورود وغيرها، بالأوراق التي يجمعونها.')],
    inbox: () => [L('إشعارات التشجيع والردود', 'Cheer and reply notifications', 'إشعارات التشجيع والردود'), L('بتوصلك حتى والتطبيق مقفول.', 'They reach you even when the app is closed.', 'تصلك حتى والتطبيق مغلق.')],
    // the usage counter (usage.js)
    usage: () => [L('ساعدنا نحسّن التطبيق', 'Help improve the app', 'ساعدنا في تحسين التطبيق'), [L('بنعرف منه إنت بتستخدم إيه في التطبيق وقد إيه، عشان نعرف نهتم بإيه.', 'It tells us which parts of the app you use and how often, so we know what to work on.', 'نعرف منه ما تستخدمه في التطبيق وكم مرة، لنعرف بماذا نهتم.'), L('بيتسجّل على حسابك، ومبيشوفش كلامك ولا ملاحظاتك ولا كتبك.', 'It is tied to your account and never sees your words, notes or books.', 'يُسجَّل على حسابك، ولا يرى كلامك ولا ملاحظاتك ولا كتبك.')]],
    msg: () => [L('إشعار برسايل المجلس', 'Majlis message notifications', 'إشعار برسائل المجلس'), L('من غير الكلام: كام رسالة جديدة وعن أنهي كتاب.', 'No words: just how many new messages, and about which book.', 'دون نص الرسائل: كم رسالة جديدة وعن أي كتاب.')],
  };
  const setHelp = (k) => `<button type="button" class="set-q" data-act="set-help" data-h="${k}" aria-label="${L('يعني إيه؟', 'What is this?', 'ما معنى هذا؟')}"><i aria-hidden="true">${L('؟', '?', '؟')}</i></button>`;
  /* A row's name with its «؟» (rows from other files use it too: reminders.js) */
  V.setName = (name, k) => `<span><span class="set-tl">${name}${setHelp(k)}</span></span>`;
  V.actions['set-help'] = (a) => {
    const h = SET_HELP[a.dataset.h];
    if (!h) return;
    const [t, x] = h();
    // one paragraph, or a few short lines
    V.sheet({ title: t, html: `${[].concat(x).map((l) => `<p class="lead">${l}</p>`).join('')}<div class="row-btns foot"><button class="btn" data-close>${L('تمام', 'OK', 'حسنًا')}</button></div>` });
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
    const m = S.members.get(S.me) || {};
    const theme = U.store.get('theme', 'light');
    const markup = `<section class="card settings">
      <header class="sec-h"><h2>${icon('gear')}${L('الإعدادات', 'Settings')}</h2></header>
      ${D.canWrite() && S.members.has(S.me) ? `<div class="set-me">
        <button class="set-me-av" data-go="me" aria-label="${L('ملفي', 'My profile')}">${D.avatar(S.me, 'xl')}</button>
        <form id="me-form" class="form inline"><label for="me-nick" class="vh">${L('اسمك', 'Your name', 'اسمك')}</label><div class="row"><span class="set-nick"${nickDir(m.nick) ? ` dir="${nickDir(m.nick)}"` : ''}>${icon('edit', 'set-nick-ic')}<input id="me-nick" maxlength="40" dir="auto" value="${esc(m.nick || '')}" data-saved="${esc(m.nick || '')}"></span><button class="btn sm set-save off${Date.now() - savedAt < SAVED_MS ? ' done' : ''}" aria-disabled="true"><span class="ss-t">${L('احفظ', 'Save')}</span>${icon('check', 'ss-ok')}</button></div></form>
      </div>
      <details class="emo-pick"><summary>${setTile('palette').replace('set-ti', 'set-ti tn-gold')}<span>${L('غيّر علامتك', 'Choose your character', 'غيّر علامتك')}</span>${icon('down')}</summary>
      ${V.markPicker ? `<div class="emo-all" role="radiogroup" aria-label="${L('علامتك', 'Your mark')}">${V.markPicker(m)}</div>` : `<div class="emo emo-all" role="radiogroup" aria-label="${L('علامتك', 'Your mark')}">
        <button type="button" class="emo-b letter${m.emoji ? '' : ' on'}" data-act="set-emoji" data-emo="" role="radio" aria-checked="${!m.emoji}" aria-label="${L('أول حرف من اسمي', 'First letter of my name')}">${esc(Array.from(D.name(S.me).trim())[0] || '؟')}</button>
        ${V.EMOJI.map((e) => `<button type="button" class="emo-b${m.emoji === e ? ' on' : ''}" data-act="set-emoji" data-emo="${e}" role="radio" aria-checked="${m.emoji === e}" aria-label="${e}">${e}</button>`).join('')}
      </div>`}</details>
      <div class="set-row"><span>${icon('gift')}${V.setName(L('صحابي يرموا عليّا حاجات', 'Friends can throw things at me', 'يرمي أصدقائي عليّ أشياء'), 'throws')}</span><label class="switch"><input type="checkbox" id="set-throws" ${m.noThrows ? '' : 'checked'}><i></i></label></div>` : ''}
      <div class="set-row"><span>${icon('lang')}${L('اللغة', 'Language')}</span><div class="seg sm">${L.langs.map((l) => `<button class="${L.lang() === l ? 'on' : ''}" data-act="${L.lang() === l ? '' : 'lang'}" data-l="${l}" lang="${l === 'en' ? 'en' : 'ar'}">${L.names[l]}</button>`).join('')}</div></div>
      ${L.isAr() ? `<div class="set-row"><span>${icon('hash')}${L('الأرقام', 'Digits', 'الأرقام')}</span><div class="seg sm"><button class="${L.digits() === 'arab' ? 'on' : ''}" data-act="digits" data-d="arab" lang="ar">١٢٣</button><button class="${L.digits() === 'latn' ? 'on' : ''}" data-act="digits" data-d="latn" lang="en">123</button></div></div>` : ''}
      <div class="set-row"><span>${icon('moon')}${L('المظهر', 'Appearance')}</span>${V.pick('theme', theme, [['system', L('تلقائي', 'Auto'), L('زي الموبايل', 'Like the phone', 'مثل الهاتف')], ['light', L('فاتح', 'Light')], ['dark', L('غامق', 'Dark', 'داكن')]], L('المظهر', 'Appearance'))}</div>
      <div class="set-row"><span>${icon('calendar')}${L('التاريخ الهجري', 'Hijri date')}</span><label class="switch"><input type="checkbox" id="set-hijri" ${U.store.get('hijri', true) ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('speaker')}${L('أصوات الاحتفال', 'Celebration sounds')}</span><label class="switch"><input type="checkbox" id="set-sound" ${U.store.get('sound', true) ? 'checked' : ''}><i></i></label></div>
      ${navigator.vibrate ? `<div class="set-row"><span>${icon('vibrate')}${L('اهتزاز خفيف', 'Light vibration', 'اهتزاز خفيف')}</span><label class="switch"><input type="checkbox" id="set-haptics" ${U.store.get('haptics', true) ? 'checked' : ''}><i></i></label></div>` : ''}
      ${readingSettings()}
      ${V.extraSettings ? V.extraSettings() : ''}
      ${A.Use ? `<div class="set-row"><span>${icon('sparkle')}${V.setName(L('ساعدنا نحسّن التطبيق', 'Help improve the app', 'ساعدنا في تحسين التطبيق'), 'usage')}</span><label class="switch"><input type="checkbox" id="set-usage" ${A.Use.on() ? 'checked' : ''}><i></i></label></div>` : ''}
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
      else if (has('[data-act="lang"], [data-l], [data-act="digits"], [data-pk="theme"], #set-hijri')) group = 'look';
      else if (has('#set-sound, #set-haptics, [id^="rem-"], [id^="set-rem"], [id^="set-inbox"], [data-act="notif-perm"], [data-act="remind-perm"], .rem-ios')) group = 'notifications';
      else if (has('#set-throws, [data-act="circle-menu"], [data-act="leave-circle"]')) { group = 'circle'; reading = false; }
      else if (has('#set-goal-row, #set-streak-row, #set-nospoil, #set-hdon, #set-rdfocus, .set-pace')) group = 'reading';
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
      else if (has('#set-usage')) { group = 'app'; reading = false; } // owner, 2026-12-09: beside the app's own things, not the notes
      else group = reading ? 'reader' : 'account';
      last = group;
      tileUp(row);
      /* climb52 settings-r7-2: a row's «؟» stays right after its name (r6-4 moved it beside the control, where it read
         as help for the switch and left an empty column on rows without one); every control sits on the card's end edge */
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
      const parts = sub === 'reader' && g.els.length
        // ui-text r4 (settings-r4-9): the first card has its label too, like the two after it (an uneven rhythm)
        ? [['page', L('القراية على الصفحة', 'Reading the page', 'القراءة على الصفحة')], ['place', L('وقفت هنا', 'Stopped here', 'وقفت هنا')], ['side', L('بالعرض', 'Sideways', 'أفقيًا')]]
          .map(([k, t]) => [t, g.els.filter((e) => (e.dataset.sg || 'page') === k)])
          .filter(([, els]) => els.length)
          // climb52 settings-r7-8: the first card is the page's one raised card, as on every other settings page
          .map(([t, els], i) => `${t ? `<h2 class="set-part">${t}</h2>` : ''}${card(Object.assign({}, g, { els }), '', i ? ' sect' : '')}`)
          .join('')
        : '';
      /* climb52 settings-r7-7: «اخرج من الحلقة» is not a row among the settings: it stands under the card as its own
         full-width red button (the same button and action, which asks first) */
      const outs = g.els.filter((e) => e.matches('.set-circ-out'));
      const g2 = outs.length ? Object.assign({}, g, { els: g.els.filter((e) => !outs.includes(e)) }) : g;
      const out = outs.length ? `<div class="set-out">${outs.map((e) => e.innerHTML).join('')}</div>` : '';
      return `<header class="page-head set-sub-h"><button class="back" data-act="set-back">${icon('back', 'flip')}<span>${L('الإعدادات', 'Settings', 'الإعدادات')}</span></button><h1>${g.title}</h1></header>
        ${parts || card(g2, '') || (out ? '' : `<p class="muted">${L('مفيش حاجة هنا دلوقتي.', 'Nothing here right now.', 'لا شيء هنا الآن.')}</p>`)}${out}${sub === 'app' ? credits() : ''}`;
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
        // in round 4 and broke both onto two lines at 390px, "No reminder" in round 5 too; settings-fix-4: "No alarm" fits
        // and, unlike "Off", doesn't read as if the sounds were off too)
        if (find('notifications', '#set-remind')) return on('notifications', '#set-remind') ? L(`تذكير ${txt(h)}`, `At ${txt(h)}`, `تذكير ${txt(h)}`) : L('من غير تذكير', 'No alarm', 'دون تذكير');
        // sounds only: which of the two switches is on (a phone with no vibration: the sounds, on or off)
        const snd = on('notifications', '#set-sound'), vib = on('notifications', '#set-haptics');
        if (!find('notifications', '#set-haptics')) return snd ? L('شغّالة', 'On', 'مفعّلة') : L('مقفولة', 'Off', 'مغلقة');
        if (snd && vib) return L('شغّالين', 'On', 'مفعّلان');
        if (snd) return L('الصوت بس', 'Sound only', 'الصوت فقط');
        if (vib) return L('الاهتزاز بس', 'Vibration only', 'الاهتزاز فقط');
        return L('مقفولين', 'Off', 'مغلقان');
      },
      notes: () => L('نسخة واستيراد', 'Backup & import', 'نسخة واستيراد'),
      app: () => {
        const v = find('app', '.upd-row > span b');
        return v ? L(`النسخة ${txt(v)}`, `Version ${txt(v)}`, `النسخة ${txt(v)}`) : label(groups.get('app').els[0]);
      },
    };
    // climb52 settings-r5-2: the first list of groups is the page's one raised card (the account card is edged only)
    const nav = (ks, main) => {
      const gs = ks.map((k) => groups.get(k)).filter((g) => g.els.length);
      if (!gs.length) return '';
      return `<nav class="card${main ? '' : ' sect'} settings set-group set-navs">${gs.map((g) => {
        const s = summary[g.k] ? summary[g.k]() : '';
        return `<button class="set-nav tn-${SET_TONE[g.k]}" data-act="set-g" data-g="${g.k}">${setTile(g.ic)}<span><b>${g.title}</b>${s ? `<small>${esc(s)}</small>` : ''}</span>${icon('fwd', 'flip-rtl set-go')}</button>`;
      }).join('')}</nav>`;
    };
    // an update waiting is worth seeing without looking for it
    const upd = groups.get('app').els.find((e) => e.matches('.upd-row') && e.querySelector('[data-act="app-update"]'));
    return `<header class="page-head"><h1>${L('الإعدادات', 'Settings', 'الإعدادات')}</h1></header>
      ${upd ? `<section class="card sect settings set-group set-upd tn-lapis">${upd.outerHTML}</section>` : ''}
      ${card(groups.get('account'), '', ' sect')}
      ${nav(['reading', 'reader', 'circle', 'notifications'], true)}
      ${card(groups.get('look'), '', ' sect')}
      ${nav(['notes', 'app'])}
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
      <div class="set-row"><span>${icon('lock')}${V.setName(L('من غير حرق', 'No spoilers', 'بلا حرق'), 'nospoil')}</span><label class="switch"><input type="checkbox" id="set-nospoil" ${V.noSpoil() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('list')}${V.setName(L('حط عناوين للفهرس', 'Add contents headings', 'إضافة عناوين للفهرس'), 'hdon')}</span><label class="switch"><input type="checkbox" id="set-hdon" ${A.Hd && A.Hd.on() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('clock')}${V.setName(L('اقترح قعدة تركيز', 'Suggest a focus session', 'اقترح جلسة تركيز'), 'focus')}</span><label class="switch"><input type="checkbox" id="set-rdfocus" ${R.focusAsk && R.focusAsk() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row" data-sg="page"><span>${icon('scroll')}${L('التقليب', 'Page turning')}</span>${V.pick('rd-paged', R.upWay ? { paged: 'page', spread: 'spread' }[R.upWay()] || 'scroll' : paged ? 'page' : 'scroll', [['scroll', L('تمرير', 'Scroll', 'تمرير')], ['page', L('صفحة صفحة', 'Page by page', 'صفحة صفحة')], ['spread', L('صفحتين', 'Two pages', 'صفحتان')]], L('التقليب', 'Page turning'))}</div>
      <div class="set-row" data-sg="page"><span>${icon('eye')}${V.setName(L('إضافات الصفحة', 'Page marks', 'إضافات الصفحة'), 'marks')}</span>${V.pick('rd-marks', R.marksPref(), [['all', L('الكل', 'Everyone')], ['mine', L('بتاعتي', 'Mine', 'إضافاتي')], ['none', L('ولا حاجة', 'None', 'لا شيء')], ...(R.marksPref() === 'custom' ? [['custom', L('على مزاجي', 'Custom', 'مخصص')]] : [])], L('إضافات الصفحة', 'Page marks', 'إضافات الصفحة'))}</div>
      <div class="set-row" data-sg="page"><span>${icon('book')}${V.setName(L('شكل الكتاب', 'Book look'), 'book')}</span><label class="switch"><input type="checkbox" id="set-rdbook" ${R.bookPref() ? 'checked' : ''}><i></i></label></div>
      ${R.turnBtns ? `<div class="set-row" data-sg="page"><span>${icon('pgturn')}${V.setName(L('زراير التقليب', 'Page turn buttons', 'أزرار التقليب'), 'turn')}</span><label class="switch"><input type="checkbox" id="set-rdturn" ${R.turnBtns() ? 'checked' : ''}><i></i></label></div>` : ''}
      <div class="set-row" data-sg="place"><span>${icon('bookmark')}${V.setName(L('النقط', 'Dots', 'النقاط'), 'dots')}</span>${V.pick('rd-pillshow', R.pillShow(), [['always', L('دايمًا', 'Always', 'دائمًا')], ['bars', L('مع الأزرار', 'With the bars')], ['off', L('مخفية', 'Off')]], L('نقط «وقفت هنا»', '«Stopped here» dots', 'نقاط «وقفت هنا»'))}</div>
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
    if (e.target.id === 'set-rdfull') U.store.set('rdFull', e.target.checked);
    if (e.target.id === 'set-rdbook') A.R.setBookLook(e.target.checked);
    if (e.target.id === 'set-rdturn') A.R.setTurnBtns(e.target.checked); // rdTurnBtns, per phone
    if (e.target.id === 'set-rdask') U.store.set('rdOrientAsk', e.target.checked);
    if (e.target.id === 'set-nospoil') U.store.set('noSpoil', e.target.checked);
    if (e.target.id === 'set-hdon') U.store.set('hdOn', e.target.checked);
    if (e.target.id === 'set-throws') D.updateMe(() => ({ noThrows: !e.target.checked })).catch(() => {});
    if (e.target.id === 'set-rdfocus') U.store.set('rdFocusAsk', e.target.checked);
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
