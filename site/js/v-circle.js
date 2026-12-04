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
        <div class="ch-t"><h1 dir="auto">${esc(c.name || L('حلقة القراءة', 'Reading Circle'))}</h1>
          <p>${L.count(S.members.size, 'member')}${online.size ? ` • <span class="live-t">${L(`${L.num(online.size)} أونلاين`, `${online.size} online`, `متصل الآن: ${L.num(online.size)}`)}</span>` : ''}${c.motto ? ` • <span dir="auto">${esc(c.motto)}</span>` : ''}</p></div>
        <div class="ch-avs" aria-hidden="true">${ids.slice(0, 4).map((u) => D.avatar(u, 'sm')).join('')}</div>
        <button class="btn sm ghost" data-act="invite">${icon('share')}${L('اعزم', 'Invite', 'ادعُ')}</button>
        ${canAdmin && D.canWrite() ? `<button class="ib round" data-act="edit-circle" aria-label="${L('بيانات الحلقة والهدف الأسبوعي', 'Circle details & weekly goal')}">${icon('edit')}</button>` : ''}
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
    if (canAdmin) items.push({ ic: 'edit', t: L('بيانات الحلقة والهدف الأسبوعي', 'Circle details & weekly goal'), fn: () => V.actions['edit-circle']() });
    items.push({ ic: 'calendar', t: `🌴 ${L('أيام الإجازة', 'Days off', 'أيام الإجازة')}`, fn: () => V.offSheet() });
    items.push({ ic: 'share', t: L('اعزم صحابك', 'Invite friends', 'ادعُ أصدقاءك'), fn: () => V.actions.invite && V.actions.invite() });
    if (V.circleMenu) items.push({ ic: 'users', t: L('حلقاتي (بدّل أو اعمل جديدة)', 'My circles (switch or create)', 'حلقاتي (بدّل أو أنشئ حلقة جديدة)'), fn: () => V.actions['circle-menu']() });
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
      ${feed || V.empty(L('مفيش أخبار لسه', 'No news yet', 'لا أخبار بعد'), L('لما حد يخلّص ورد أو يكتب ملاحظة هتلاقيه هنا.', 'Finished portions and notes will show up here.', 'عندما ينهي أحد وردًا أو يكتب ملاحظة ستجده هنا.'))}`;
  }

  /* ---------- «آخر الأخبار» (the circle's news; it used to live in v-home.js as V.feedBlock) ----------
     Search, a kind and a person narrow it down, folded behind one small button so the news starts near the top
     (what's chosen shows as small chips you can clear). Highlights in a row from the same person in the same book
     fold into one card. «خلّص الورد» and the like are two calm lines: who and what, then the book and when. */
  const newsF = { q: '', k: '', u: '', n: 20, open: false };
  /* The kind filter: the note kinds as on the book's notes and in the notebook (V.kindChips: same names, order,
     counts), then the news' own two: portions (finished portions and books, plan changes, days off) and books. */
  const newsKindOf = (x) => (x.kind === 'hls' ? 'hl' : x.kind === 'note' ? (x.n.kind ? V.kindOf(x.n) : 'hl') : x.kind === 'ink' ? 'ink' : x.kind === 'pics' ? 'pic' : x.kind === 'shelf' || x.kind === 'newbook' ? 'books' : 'wird');
  const newsExtra = () => [['ink', V.kindLabel('ink')], ...(A.Pics ? [['pic', V.kindLabel('pic')]] : []), ['wird', L('الأوراد', 'Portions', 'الأوراد')], ['books', L('كتب', 'Books')]];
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
  const newsKindName = (k) => (V.NOTE_KINDS.includes(k) ? V.kindLabel(k) : (newsExtra().find(([v]) => v === k) || [])[1] || '');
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
      for (const it of Object.values(sh.items || {})) {
        if (!it || it.status !== 'read' || it.together || !it.at) continue;
        const k = String(it.at).slice(0, 13);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(it);
      }
      for (const list of groups.values()) items.push({ t: list[0].at, kind: 'shelf', u: sh.id, list });
    }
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
    if (!top.length) return all.length ? `<p class="feed-none muted">${L('مفيش أخبار بالشكل ده — جرّب فلتر تاني', 'Nothing matches — try another filter', 'لا أخبار مطابقة — جرّب عامل تصفية آخر')}</p>` : '';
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
  function newsBlock() {
    const body = newsList();
    if (!body) return '';
    const people = D.memberIds();
    const on = [newsF.k, newsF.u, newsF.q.trim()].filter(Boolean).length;
    const open = newsF.open;
    // what's chosen, as small chips that clear it (when the filters are folded)
    const kindName = newsKindName(newsF.k);
    const picked = !open && on
      ? `<div class="news-on">${newsF.k ? `<button class="chip on" data-act="news-clear" data-f="k">${kindName}${icon('close')}</button>` : ''}${newsF.u ? `<button class="chip on" data-act="news-clear" data-f="u">${D.avatar(newsF.u, 'xs')}${esc(D.name(newsF.u))}${icon('close')}</button>` : ''}${newsF.q.trim() ? `<button class="chip on" data-act="news-clear" data-f="q">«${esc(newsF.q.trim().slice(0, 20))}»${icon('close')}</button>` : ''}</div>`
      : '';
    return `<section class="feed">
      <header class="news-h"><h3>${L('آخر الأخبار في الحلقة', 'Latest in the circle')}</h3>
        <button class="pill ghost news-fbtn${on ? ' has' : ''}" data-act="news-filt" aria-expanded="${open}">${icon(open ? 'close' : 'search')}<span>${open ? L('اقفل', 'Close', 'أغلق') : L('دوّر وفلتر', 'Search & filter', 'ابحث وصفِّ')}</span>${on && !open ? `<i>${L.num(on)}</i>` : ''}</button></header>
      ${open ? `<div class="feed-bar">
        <label class="feed-q">${icon('search')}<input id="news-q" class="feed-q-in" type="search" enterkeyhint="search" placeholder="${L('دوّر في الأخبار…', 'Search the news…', 'ابحث في الأخبار…')}" value="${esc(newsF.q)}" aria-label="${L('دوّر في الأخبار', 'Search the news', 'ابحث في الأخبار')}"></label>
        ${(() => {
          // counted on what the person and the words leave, so the numbers add up to «الكل»
          const q = newsF.q.trim().toLowerCase();
          const pool = newsItems().filter((x) => (!newsF.u || x.u === newsF.u) && (!q || newsText(x).includes(q)));
          const n = (k) => pool.filter((x) => newsKindOf(x) === k).length;
          return V.kindChips({ list: pool, cur: newsF.k, act: 'news-k', attr: 'data-k', all: '', cls: 'feed-k', kindOf: (x) => { const k = newsKindOf(x); return V.NOTE_KINDS.includes(k) ? k : ''; }, extra: newsExtra().map(([v, t]) => [v, t, n(v)]) });
        })()}
        ${people.length > 1 ? `<div class="feed-u"><small>${L('من:', 'From:', 'من:')}</small>${people.map((u) => `<button class="feed-p${newsF.u === u ? ' on' : ''}${newsF.u && newsF.u !== u ? ' off' : ''}" aria-pressed="${newsF.u === u}" data-act="news-u" data-u="${esc(u)}" title="${esc(D.name(u))}" aria-label="${esc(D.name(u))}">${D.avatar(u, 'sm')}<span dir="auto">${esc(D.name(u))}</span></button>`).join('')}${newsF.u ? `<button class="lnk sm" data-act="news-u" data-u="">${L('الكل', 'All')}</button>` : ''}</div>` : ''}
      </div>` : picked}
      <div id="news-list">${body}</div></section>`;
  }
  /* The circle's chat: the messages take the room left above the bottom tabs, so the box to write in is in view
     without scrolling the page (worked out again when the screen changes size, e.g. the keyboard). */
  const fitChat = () => {
    const m = document.querySelector('.seg-chat .chat .msgs');
    if (!m) return;
    const nav = document.getElementById('nav');
    const nr = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect() : null;
    const bottom = nr && nr.top > innerHeight / 2 ? nr.top : innerHeight;
    const form = m.parentElement.querySelector('.composer');
    const top = m.getBoundingClientRect().top + scrollY;
    const h = Math.round(bottom - top - (form ? form.offsetHeight + 12 : 0) - 26);
    const atEnd = m.scrollTop + m.clientHeight >= m.scrollHeight - 4;
    m.style.maxHeight = Math.max(180, h) + 'px';
    if (atEnd) m.scrollTop = m.scrollHeight;
  };
  (V.after = V.after || []).push(fitChat);
  // Settings' number boxes (the daily goal) in the app's digits, like the ones in sheets
  V.after.push(() => {
    const s = document.querySelector('.settings-page');
    if (s && V.arFields) V.arFields(s);
  });
  addEventListener('resize', fitChat);
  V.actions['news-filt'] = () => {
    newsF.open = !newsF.open;
    V.render();
    if (newsF.open) setTimeout(() => { const q = document.getElementById('news-q'); q && q.focus({ preventScroll: true }); }, 30);
  };
  V.actions['news-k'] = (a) => ((newsF.k = a.dataset.k), (newsF.n = 20), V.render());
  V.actions['news-u'] = (a) => ((newsF.u = newsF.u === a.dataset.u ? '' : a.dataset.u), (newsF.n = 20), V.render());
  V.actions['news-clear'] = (a) => ((newsF[a.dataset.f] = ''), (newsF.n = 20), V.render());
  V.actions['news-more'] = () => ((newsF.n += 20), V.render());
  // typing only redraws the list, so the keyboard stays up
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'news-q') return;
    newsF.q = e.target.value;
    newsF.n = 20;
    const el = document.getElementById('news-list');
    if (el) el.innerHTML = newsList();
  });

  const readingCount = () => [...S.books.values()].filter((b) => (b.status || 'reading') === 'reading').length;
  /* «خط إيدي» in the news: who, the book and the pages («ص ١٢، ١٣، ١٥»), the newest page's picture (th, made when
     the page was saved; else the strokes drawn on paper); a tap opens the reader at that page. No reactions or replies. */
  function inkCard(x) {
    const pages = [...new Set(x.list.map((d) => +d.page))];
    if (x.lock) return V.lockedCard({ by: x.u, b: x.b, kind: 'ink', page: pages[0], at: x.t }, { showBook: true });
    const book = D.book(x.b);
    const top = x.top;
    const pic = top.th ? top.th : A.InkX ? A.InkX.picture(top).src : '';
    const more = pages.length - 5;
    const pg = `${L('ص', 'p.')} ${pages.slice(0, 5).map((p) => L.num(p)).join(L('، ', ', '))}${more > 0 ? L(` و${L.num(more)} كمان`, ` +${more}`, ` و${L.num(more)} غيرها`) : ''}`;
    // typed words of the other pages (the pictured page shows its own)
    const words = A.InkX ? x.list.filter((d) => !pic || d !== top).map((d) => A.InkX.words(d)).filter(Boolean).join('\n') : '';
    const open = L(`افتح ص ${L.num(+top.page)}`, `Open p. ${top.page}`, `افتح ص ${L.num(+top.page)}`);
    return `<article class="ncard k-ink inkc">
      <header>${D.avatar(x.u, 'sm')}<div class="nc-who"><b data-act="member" data-uid="${esc(x.u)}">${esc(D.name(x.u))}</b><small><span class="nc-k">${V.kindLabel('ink')}</span>${book ? ` <span dir="auto" class="nc-bk">${esc(book.title)}</span>` : ''} • ${pg} • ${L.ago(x.t)}</small></div></header>
      <button type="button" class="inkc-pic" data-act="ink-open" data-b="${esc(x.b)}" data-p="${+top.page}" aria-label="${open}" title="${open}">${pic ? `<img src="${esc(pic)}" alt="" loading="lazy">` : `<span>${A.InkX ? A.InkX.ic() : ''}</span>`}${pages.length > 1 ? `<i class="inkc-p">${L('ص', 'p.')} ${L.num(+top.page)}</i>` : ''}</button>
      ${words ? `<p class="nc-text inkc-w" dir="auto">${esc(words.length > 220 ? words.slice(0, 200).replace(/\s+\S*$/, '') + '…' : words)}</p>` : ''}
    </article>`;
  }
  V.actions['ink-open'] = (a) => {
    const b = a.dataset.b, page = +a.dataset.p;
    if (!b || !page || !D.book(b)) return;
    if (A.R.isOpen() && A.R.bookId() === b) A.R.goTo(page);
    else A.R.open(b, { page });
  };
  function newsItem(x) {
    if (x.kind === 'note') return V.noteCard(x.n, { showBook: true });
    if (x.kind === 'ink') return inkCard(x);
    if (x.kind === 'pics') return A.Pics.newsCard(x);
    if (x.kind === 'hls') {
      const ns = x.list.slice().sort((a, b2) => a.page - b2.page);
      if (V.isSpoiler && ns.some((n) => V.isSpoiler(n))) return V.lockedCard(ns[0], { showBook: true }); // folded all locked (above)
      const book = D.book(ns[0].b);
      const p0 = ns[0].page, p1 = ns[ns.length - 1].page;
      return `<article class="ncard hls">
        <header>${D.avatar(x.u, 'sm')}<div class="nc-who"><b data-act="member" data-uid="${esc(x.u)}">${L(`${L.count(ns.length, 'highlight')} من ${esc(D.name(x.u))}`, `${ns.length} highlights from ${esc(D.name(x.u))}`, `${L.count(ns.length, 'highlight', 'nom')} من ${esc(D.name(x.u))}`)}</b><small>${book ? `<span dir="auto">${esc(book.title)}</span> • ` : ''}${L('ص', 'p.')} ${L.num(p0)}${p1 !== p0 ? `–${L.num(p1)}` : ''} • ${L.ago(x.t)}</small></div></header>
        <div class="hls-row">${ns.slice(0, 4).map((n) => `<button class="hls-t" data-act="open-note" data-nid="${esc(n.id)}" style="--c:${U.col(n.color)}">${n.crop ? `<img src="${esc(n.crop)}" alt="" loading="lazy">` : `<span dir="auto">${esc((n.text || L('تظليل', 'Highlight')).slice(0, 40))}</span>`}</button>`).join('')}${ns.length > 4 ? `<span class="hls-more">+${L.num(ns.length - 4)}</span>` : ''}</div>
      </article>`;
    }
    // line 1: who and what; line 2: which book (and what the portion covered) and when
    let what = '', sub = [], ic = 'sparkle', cls = '';
    if (x.kind === 'wird') {
      const first = G.firstFinisher(x.b.id, x.w.id) === x.u;
      // about the portion, not the person (no gendered verb about a member)
      what = L(`• الورد ${L.num(x.w.n)} خلص ✓`, `finished portion ${x.w.n} ✓`, `• انتهى الورد ${L.num(x.w.n)} ✓`);
      if (first) sub.push(`<b class="ev-first">${L('أول من خلّصه', 'first to finish', 'أول من أنهاه')}</b>`);
      // the book's name only when the circle reads more than one (else it's always the same)
      if (readingCount() > 1 || (x.b.status || 'reading') !== 'reading') sub.push(`<span dir="auto">${esc(x.b.title)}</span>`);
      const hd = A.Hd && A.Hd.portionLine(x.b.id, x.w);
      if (hd) sub.push(`<span class="feed-hd" dir="auto">${esc(hd)}</span>`);
      ic = 'check';
      cls = first ? 'gold' : 'jade';
    } else if (x.kind === 'book') {
      what = L('• الكتاب كله خلص 🏆', 'finished the book 🏆', '• اكتملت قراءة الكتاب 🏆');
      sub.push(`<span dir="auto">${esc(x.b.title)}</span>`);
      ic = 'trophy';
      cls = 'gold';
    } else if (x.kind === 'shelf') {
      const names = x.list.slice(0, 3).map((it) => `«${esc(it.title)}»`).join(L('، ', ', '));
      const more = x.list.length - 3;
      what = x.list.length === 1 ? L('• كتاب جديد في المكتبة', 'added a book to their shelf', '• كتاب جديد في المكتبة') : L(`• ${L.count(x.list.length, 'book')} جداد في المكتبة`, `added ${x.list.length} books to their shelf`, `• ${L.count(x.list.length, 'book', 'nom')} جديدة في المكتبة`);
      sub.push(`<span dir="auto">${names}${more > 0 ? L(` و${L.num(more)} كمان`, ` and ${more} more`, ` و${L.num(more)} غيرها`) : ''}</span>${x.list.length === 1 && x.list[0].rating ? ' ' + V.stars(x.list[0].rating) : ''}`);
      ic = 'shelf';
    } else if (x.kind === 'off') {
      what = `• ${A.Off.text(x.o)}`;
      ic = 'calendar';
      cls = 'jade';
    } else if (x.kind === 'sess') {
      // «جلسة الكتاب»: made or cancelled (session.js); a tap on the book opens its «المجلس»
      what = A.Sess.newsWhat(x);
      const bk = S.books.get(x.s.b);
      if (bk) sub.push(`<button type="button" class="lnk sm" data-act="majlis" data-b="${esc(bk.id)}" dir="auto">${esc(bk.title)}</button>`);
      ic = 'clock';
      cls = x.cx ? '' : 'lapis';
    } else if (x.kind === 'newbook') {
      what = L('• كتاب جديد للحلقة', 'added a new book', '• كتاب جديد للحلقة');
      sub.push(`<span dir="auto">${esc(x.b.title)}</span>`);
      ic = 'books';
      cls = 'lapis';
    }
    sub.unshift(L.ago(x.t)); // when first: the end of the line may be cut
    // «خلّص الورد / الكتاب»: reactions (the first one to a friend's also cheers them on)
    const evKey = x.kind === 'wird' ? `wird|${x.u}|${x.b.id}|${x.w.id}` : x.kind === 'book' ? `book|${x.u}|${x.b.id}` : '';
    return `<div class="ev ${cls}"><span class="ev-av">${D.avatar(x.u, 'sm')}<i class="ev-b">${icon(ic)}</i></span><p><span class="ev-l1"><b data-act="member" data-uid="${esc(x.u || '')}">${esc(D.name(x.u))}</b> <span class="ev-w" dir="auto">${what}</span></span><small class="ev-l2">${sub.join(' • ')}</small></p>${evKey && x.u && V.rxPill ? V.rxPill('ev', evKey, { cls: 'sm', keep: true }) : ''}</div>`;
  }

  function boardSeg(mode, online) {
    const board = G.board(mode);
    const medal = ['gold', 'silver', 'bronze'];
    return `${V.sections('circle-board', {})}<section class="card board sect">
      <header><h2>${icon('trophy')}${L('الصدارة', 'Leaderboard')}</h2><div class="seg sm"><button class="${mode === 'week' ? 'on' : ''}" data-act="board" data-m="week">${L('الأسبوع ده', 'This week', 'هذا الأسبوع')}</button><button class="${mode === 'all' ? 'on' : ''}" data-act="board" data-m="all">${L('كل الوقت', 'All time', 'منذ البداية')}</button></div></header>
      ${board.length >= 3 ? podium(board.slice(0, 3), mode) : ''}
      <ol class="lb">${board
        .map((s, i) => `<li class="${s.uid === S.me ? 'me' : ''}"><button data-act="member" data-uid="${esc(s.uid)}"><span class="rank ${medal[i] || ''}" aria-label="${L(`المركز ${L.num(i + 1)}`, `#${i + 1}`)}">${L.num(i + 1)}</span>${D.avatar(s.uid, 'md')}${online.has(s.uid) ? '<i class="on-dot"></i>' : ''}
          <span class="lb-n"><b>${esc(D.name(s.uid))}</b><small>${V.star(L.num(s.lv), 'xs gold')} ${esc(G.title(s.lv))}${s.streak ? ` • <span class="flame-t">${icon('flame')}${L.num(s.streak)}</span>` : ''}</small></span>
          <span class="lb-xp"><b>${L.num(mode === 'week' ? s.week : s.xp)}</b><small>XP</small></span></button></li>`)
        .join('')}</ol>
      <p class="muted sm">${L('الأسبوع بيبدأ السبت. نقط XP بتيجي من الصفحات، الأوراد، الملاحظات، الردود والإعجابات.', 'Weeks start on Saturday. XP comes from pages, portions, notes, replies and likes.', 'يبدأ الأسبوع يوم السبت. تأتي نقاط XP من الصفحات، والأوراد، والملاحظات، والردود والإعجابات.')} <button class="lnk" data-act="xp-help">${L('إزاي أكسب XP؟', 'How do I earn XP?', 'كيف أكسب XP؟')}</button></p>
    </section>`;
  }

  function membersSeg(online) {
    // the extra cards («العب مع صحابك» …) first, then the people (who's in the circle, who's reading now)
    return `${V.sections('circle-members', {})}<section class="card members">
      <ul>${D.memberIds()
        .map((u) => {
          const s = G.of(u);
          const reading = D.readingNow().find((x) => x.uid === u);
          const b = reading && S.books.get(reading.b);
          return `<li><button data-act="${V.memberMenu ? 'member-menu' : 'member'}" data-uid="${esc(u)}">${D.avatar(u, 'md')}${online.has(u) ? '<i class="on-dot"></i>' : ''}<span><b>${esc(D.name(u))}${A.P && A.P.role && A.P.role(u) !== 'member' ? ` <i class="role-tag">${A.P.role(u) === 'owner' ? L('صاحب الحلقة', 'owner') : L('مشرف', 'admin')}</i>` : ''}</b><small>${reading ? `<span class="live-t">${L('في القراية:', 'Reading', 'في القراءة:')}</span> <span dir="auto">${b ? esc(b.title) : ''}</span>` : `${L('مستوى', 'Level')} ${L.num(s.lv)} • ${s.streak ? `${icon('flame')}${L.num(s.streak)} • ` : ''}${L.count(s.badgeCount || 0, 'badge')}`}</small></span>${icon('more')}</button></li>`;
        })
        .join('')}</ul>
      <button class="btn full" data-act="invite">${icon('share')}${L('اعزم صحابك أو عيلتك', 'Invite friends or family', 'ادعُ أصدقاءك أو عائلتك')}</button>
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
      ['scroll', L('كل صفحة جديدة تقراها (تفضل عليها ٣ ثواني)', 'Each new page you read (stay ~3 seconds)', 'كل صفحة جديدة تقرؤها (تبقى عليها ٣ ثوان)'), X.page],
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
      html: `<ul class="xp-help">${rows.map(([ic, t, n]) => `<li>${icon(ic)}<span>${t}</span><b>+${L.num(n)}</b></li>`).join('')}</ul>
        <p class="muted sm">${L('المستويات بتعلى كل ما تجمع XP. والسلسلة بتزيد كل يوم تقرأ فيه أو تشارك.', 'Levels rise as XP adds up. Your streak grows every day you read or take part.', 'ترتفع المستويات كلما جمعت XP. وتزيد السلسلة كل يوم تقرأ فيه أو تشارك.')}</p>`,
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
    if (per && sum !== per * n)
      return sum
        ? L(`أي صفحة يقراها أي حد بتتحسب. للمقارنة: أوراد الأسبوع ده لكل اللي بيقروها = ${L.count(sum, 'page')}`, `Every page anyone reads counts. For reference: this week's portions for everyone reading them = ${sum} pages`, `تُحسب كل صفحة يقرؤها أي عضو. للمقارنة: أوراد هذا الأسبوع لكل من يقرؤها = ${L.count(sum, 'page')}`)
        : L('أي صفحة يقراها أي حد في أي كتاب بتتحسب.', 'Every page anyone reads in any book counts.', 'تُحسب كل صفحة يقرؤها أي عضو في أي كتاب.');
    return per
      ? L(`أي صفحة يقراها أي حد بتتحسب. للمقارنة: أوراد الأسبوع ده ${L.count(per, 'page')} × ${L.count(n, 'member')} = ${L.count(per * n, 'page')}`, `Every page anyone reads counts. For reference: this week's portions are ${per} pages × ${n} members = ${per * n} pages`, `تُحسب كل صفحة يقرؤها أي عضو. للمقارنة: أوراد هذا الأسبوع ${L.count(per, 'page')} × ${L.count(n, 'member')} = ${L.count(per * n, 'page')}`)
      : L('أي صفحة يقراها أي حد في أي كتاب بتتحسب.', 'Every page anyone reads in any book counts.', 'تُحسب كل صفحة يقرؤها أي عضو في أي كتاب.');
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
    const c = S.circle || {};
    const v = V.voice();
    V.sheet({
      title: L('بيانات الحلقة', 'Circle details'),
      html: `<form id="ec-form" class="form">
        <label for="ec-name">${L('اسم الحلقة', 'Circle name')}</label><input id="ec-name" maxlength="60" dir="auto" value="${esc(c.name || L('حلقة القراءة', 'Reading Circle'))}" required>
        <label for="ec-motto">${L('شعار أو جملة تعريف', 'Motto', 'شعار أو جملة تعريفية')}</label><input id="ec-motto" maxlength="120" dir="auto" value="${esc(c.motto || '')}" placeholder="${L('مثلا: كل يوم ورد، وكل شهر كتاب', 'e.g. A portion a day, a book a month', 'مثلًا: كل يوم ورد، وكل شهر كتاب')}">
        <label for="ec-goal">${L('هدف الصفحات الأسبوعي للحلقة', 'Weekly page goal for the circle')}</label><input id="ec-goal" type="number" min="10" max="100000" value="${esc(c.weeklyGoal || 300)}" aria-describedby="ec-goal-h">
        <small class="muted" id="ec-goal-h">${planWeekHint()}</small>
        <button type="button" class="ec-off" data-act="days-off" data-close><span>🌴 ${L('أيام الإجازة', 'Days off', 'أيام الإجازة')}</span>${icon('fwd', 'flip-rtl')}</button>
        <fieldset class="ec-voice"><legend>🎧 ${L('أوضة الصوت', 'Voice room', 'غرفة الصوت')} <small>${L('(لو حابين)', '(optional)', '(اختياري)')}</small></legend>
          <small class="muted" id="ec-v-h">${L('اعملوا سيرفر ديسكورد (أو أي لينك) وحطّوا لينك أوضة الصوت هنا', 'Make a Discord server (or any link) and put the voice room’s link here', 'أنشئوا خادم ديسكورد (أو أي رابط) وضعوا رابط غرفة الصوت هنا')}</small>
          <label for="ec-vurl">${L('اللينك', 'Link', 'الرابط')}</label><input id="ec-vurl" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr" maxlength="300" value="${esc(v ? v.url : '')}" placeholder="https://discord.gg/…" aria-describedby="ec-v-h">
          <label for="ec-vname">${L('اسمها', 'Its name', 'اسمها')}</label><input id="ec-vname" maxlength="40" dir="auto" value="${esc(v ? v.name : '')}" placeholder="${L('مثلًا: قعدة الخميس', 'e.g. Thursday call', 'مثلًا: جلسة الخميس')}">
          <small class="ec-v-err" id="ec-v-err" role="alert" hidden>${L('اللينك لازم يبدأ كده: <bdi>https://</bdi>', 'The link must start with <bdi>https://</bdi>', 'يجب أن يبدأ الرابط هكذا: <bdi>https://</bdi>')}</small>
          ${v ? `<button type="button" class="btn ghost sm ec-v-clear" data-v-clear>${icon('close')}${L('شيل الأوضة', 'Remove the room', 'أزل الغرفة')}</button>` : ''}
        </fieldset>
        ${A.Pics ? A.Pics.usageHtml() : ''}
        <div class="row-btns foot"><button class="btn">${icon('check')}${L('احفظ', 'Save')}</button></div></form>`,
      onMount: (body, api) => {
        if (A.Pics) A.Pics.usageFill(body);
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
      ${!mine ? `<button class="back" data-go="circle">${icon('back', 'flip')}<span>${L('الحلقة', 'Circle')}</span></button>` : ''}
      <header class="pf-hero">
        <div class="pf-av">${D.avatar(uid, 'xl')}${V.star(L.num(s.lv), 'gold lvl-big')}</div>
        <div class="pf-t"><h1 dir="auto">${esc(D.name(uid))}</h1><p class="pf-title">${esc(G.title(s.lv))}${rank ? ` • ${L(`المركز ${L.num(rank)} في الحلقة`, `#${rank} in the circle`)}` : ''}</p>
          <div class="pf-xp">${V.bar(s.span ? s.cur / s.span : 0, 'gold big')}<small>${L.of(s.cur, s.span)} XP • ${L(`فاضل ${L.num(s.toNext)} للمستوى ${L.num(s.lv + 1)}`, `${s.toNext} to level ${s.lv + 1}`, `بقي ${L.num(s.toNext)} للمستوى ${L.num(s.lv + 1)}`)}</small></div>
          ${live ? `<p class="live-t"><span class="pulse"></span>${L('في القراية دلوقتي', 'Reading right now', 'في القراءة الآن')}</p>` : ''}
          ${!mine && D.canWrite() ? `<div class="row-btns"><button class="btn sm" data-act="poke" data-to="${esc(uid)}" data-kind="cheer">${icon('clap')}${L('ابعت تشجيع', 'Cheer', 'أرسل تشجيعًا')}</button><button class="btn ghost sm" data-go="shelf" data-uid="${esc(uid)}">${icon('shelf')}${L('المكتبة', 'Shelf')}</button></div>` : ''}
        </div>
      </header>
      <section class="stat-tiles">
        ${G.streakPref && G.streakPref(uid).mode === 'week'
          ? `<div class="stile flame ${s.weekStreak ? (s.weekAtRisk ? 'risk' : 'hot') : ''}"><span class="st-v">${icon('flame')}<b>${L.num(s.weekStreak)}</b></span><small>${L('أسابيع ورا بعض', 'week streak', 'أسابيع متتالية')}</small><small class="st-x">${L('الأحسن', 'best', 'الأفضل')} ${L.num(s.bestWeekStreak)}</small></div>`
          : `<div class="stile flame ${s.streak ? (s.atRisk ? 'risk' : 'hot') : ''}"><span class="st-v">${icon('flame')}<b>${L.num(s.streak)}</b></span><small>${L('أيام ورا بعض', 'day streak', 'أيام متتالية')}</small><small class="st-x">${L('الأحسن', 'best', 'الأفضل')} ${L.num(s.best)}${s.freezes ? ` • ${L(`حماية ×${L.num(s.freezes)}`, `${s.freezes} freeze`)}` : ''}</small></div>`}
        <div class="stile" title="${esc(L.duration(s.secs))}"><span class="st-v">${icon('clock')}<b>${esc(L.durShort(s.secs))}</b></span><small>${L('وقت القراية', 'time reading', 'وقت القراءة')}</small><small class="st-x">${s.secsWeek && s.secsWeek !== s.secs ? `${L('الأسبوع ده', 'this week', 'هذا الأسبوع')} ${esc(L.durShort(s.secsWeek))}` : s.secsWeek ? L('كله الأسبوع ده', 'all this week', 'كله هذا الأسبوع') : '&nbsp;'}</small></div>
        <div class="stile"><span class="st-v">${icon('scroll')}<b>${L.num(s.pages)}</b></span><small>${L('صفحة', 'pages')}</small><small class="st-x">${s.pagesWeek ? `${L('الأسبوع ده', 'this week', 'هذا الأسبوع')} ${L.num(s.pagesWeek)}` : '&nbsp;'}</small></div>
        <div class="stile"><span class="st-v">${icon('shelf')}<b>${L.num(shelf.length)}</b></span><small>${L('كتب في المكتبة', 'books on shelf')}</small><small class="st-x">${(() => { const y = String(new Date().getFullYear()); const n = shelf.filter((x) => String(x.finished || '').startsWith(y)).length; return n ? `${L('السنة دي', 'this year', 'هذا العام')} ${L.num(n)}` : '&nbsp;'; })()}</small></div>
      </section>
      ${V.sections('me', { uid, mine, s })}
      <section class="card sect">
        <header class="sec-h"><h2>${L('الأوسمة', 'Badges')}</h2><small class="cnt">${L.of(s.badgeCount, (s.badges || []).length || G.BADGES.length)}</small></header>
        <div class="badges">${G.badgeGroups(s).map((grp) => V.badgeCard(grp, uid)).join('')}</div>
      </section>
    </div>`;
  };

  /* ---------- settings (its own tab) ---------- */
  V.screens.settings = (opts = {}) => `<div class="settings-page">${settings(opts.g)}${opts.g ? '' : `<p class="credits muted sm">${L('الإيموجي المتحركة: Noto Animated Emoji من Google، برخصة CC BY 4.0.', 'Animated emoji: Noto Animated Emoji by Google, CC BY 4.0.', 'الرموز المتحركة: Noto Animated Emoji من Google، برخصة CC BY 4.0.')}</p>`}</div>`;

  /* Settings is a short list: «حسابي وعلامتي» and «اللغة والشكل» as small cards, sign-out last, and every other
     group as one row (its name and what it is set to now) that opens a page of its own — any setting is two taps
     away. The rows come from here and from other files (goals, reminders, auth, update); each lands in its group by
     what it holds, so their ids, actions and event hooks stay as they were. */
  const SET_GROUPS = () => [
    ['account', 'user', L('حسابي وعلامتي', 'My account & mark', 'حسابي وعلامتي')],
    ['reading', 'target', L('القراية', 'Reading', 'القراءة')],
    ['reader', 'book', L('القارئ', 'The reader', 'القارئ')],
    ['circle', 'users', L('الحلقة', 'The circle', 'الحلقة')],
    ['notifications', 'bell', L('التنبيهات والأصوات', 'Reminders & sounds', 'التنبيهات والأصوات')],
    ['look', 'globe', L('اللغة والشكل', 'Language & look', 'اللغة والمظهر')],
    ['notes', 'note', L('ملاحظاتي والبيانات', 'My notes & data', 'ملاحظاتي وبياناتي')],
    ['app', 'download', L('عن التطبيق', 'About the app', 'عن التطبيق')],
    ['leave', '', ''], // the account I'm signed in with and «خروج»: last, away from everything else
  ];
  const SET_PAGES = ['reading', 'reader', 'circle', 'notifications', 'notes', 'app'];
  V.actions['set-g'] = (a) => V.go('settings', { g: a.dataset.g });
  V.actions['set-back'] = () => {
    const t = V.trail[V.trail.length - 1];
    if (t && t.route === 'settings' && !(t.opts || {}).g) return V.back();
    V.go('settings', {}, true);
  };
  /* The longer help of a row, behind its small «؟» (the row itself keeps one line). */
  const SET_HELP = {
    hdon: () => [L('الفهرس', 'Contents', 'الفهرس'), L('لما تفتحه، يبقى في القارئ أداة «عنوان»: تحط بيها عناوين الفصول وإنت بتقرا، ويبقى للكتاب فهرس الحلقة كلها تستعمله. عناوين غيرك بتظهر على طول، حتى لو ده مقفول عندك.', 'When it is on, the reader has a “Heading” tool: put in chapter headings as you read, and the book gets contents the whole circle uses. Headings others put in always show, even with this off.', 'عند تفعيله تظهر في القارئ أداة «عنوان»: تضع بها عناوين الفصول أثناء القراءة، فيصير للكتاب فهرس تستعمله الحلقة كلها. عناوين غيرك تظهر دائمًا، ولو كان هذا مغلقًا عندك.')],
    nospoil: () => [L('من غير حرق', 'No spoilers', 'بلا حرق'), L('ملاحظات الحلقة على صفحات لسه ماوصلتهاش بتستخبى لحد ما توصلها: في الأخبار والقارئ والمهام. تقدر تفتح واحدة بإيدك لو حبيت.', "The circle's notes on pages you haven't reached stay hidden until you get there: in the news, the reader and the quests. You can still open one yourself.", 'تختفي ملاحظات الحلقة على الصفحات التي لم تصلها بعد حتى تبلغها: في الأخبار والقارئ والمهام. ويمكنك فتح إحداها بنفسك.')],
    rdfull: () => [L('اخفي شريط الساعة', 'Hide the clock bar', 'أخفِ شريط الساعة'), L('شريط التنقل بتاع الموبايل بيفضل ظاهر. اسحب من فوق تشوف الساعة.', "Your phone's navigation bar stays. Swipe down from the top to see the clock.", 'يبقى شريط التنقل في الهاتف ظاهرًا. اسحب من الأعلى لترى الساعة.')],
  };
  const setHelp = (k) => `<button type="button" class="set-q" data-act="set-help" data-h="${k}" aria-label="${L('يعني إيه؟', 'What is this?', 'ما معنى هذا؟')}">${icon('question')}</button>`;
  V.actions['set-help'] = (a) => {
    const h = SET_HELP[a.dataset.h];
    if (!h) return;
    const [t, x] = h();
    V.sheet({ title: t, html: `<p class="lead">${x}</p><div class="row-btns foot"><button class="btn" data-close>${L('تمام', 'OK', 'حسنًا')}</button></div>` });
  };

  function settings(sub) {
    const m = S.members.get(S.me) || {};
    const theme = U.store.get('theme', 'light');
    const markup = `<section class="card settings">
      <header class="sec-h"><h2>${icon('gear')}${L('الإعدادات', 'Settings')}</h2></header>
      ${D.canWrite() && S.members.has(S.me) ? `<div class="set-me">
        <button class="set-me-av" data-go="me" aria-label="${L('ملفي', 'My profile')}">${D.avatar(S.me, 'xl')}</button>
        <form id="me-form" class="form inline"><label for="me-nick">${L('اسمك في الحلقة', 'Your name in the circle')}</label><div class="row"><input id="me-nick" maxlength="40" dir="auto" value="${esc(m.nick || '')}"><button class="btn sm">${L('احفظ', 'Save')}</button></div></form>
      </div>
      <details class="emo-pick"><summary>${D.avatar(S.me, 'sm')}<span>${L('غيّر علامتك', 'Change your mark', 'غيّر علامتك')}<small>${L('الصورة اللي بتظهر جنب اسمك', 'Shown next to your name', 'الصورة التي تظهر بجانب اسمك')}</small></span>${icon('fwd', 'flip-rtl')}</summary>
      ${V.markPicker ? `<div class="emo-all" role="radiogroup" aria-label="${L('علامتك', 'Your mark')}">${V.markPicker(m)}</div>` : `<div class="emo emo-all" role="radiogroup" aria-label="${L('علامتك', 'Your mark')}">
        <button type="button" class="emo-b letter${m.emoji ? '' : ' on'}" data-act="set-emoji" data-emo="" role="radio" aria-checked="${!m.emoji}" aria-label="${L('أول حرف من اسمي', 'First letter of my name')}">${esc(Array.from(D.name(S.me).trim())[0] || '؟')}</button>
        ${V.EMOJI.map((e) => `<button type="button" class="emo-b${m.emoji === e ? ' on' : ''}" data-act="set-emoji" data-emo="${e}" role="radio" aria-checked="${m.emoji === e}" aria-label="${e}">${e}</button>`).join('')}
      </div>`}</details>
      <div class="set-row"><span>${icon('sparkle')}<span>${L('صحابي يرموا عليّا حاجات', 'Friends can throw things at me', 'يرمي أصدقائي عليّ أشياء')}<small class="muted">${L('بلونات وورد… من الورقات اللي بيجمعوها', 'Balloons, flowers… paid with sheets they earn', 'بالونات وورود… من الأوراق التي يجمعونها')}</small></span></span><label class="switch"><input type="checkbox" id="set-throws" ${m.noThrows ? '' : 'checked'}><i></i></label></div>` : ''}
      <div class="set-row"><span>${icon('lang')}${L('اللغة', 'Language')}</span><div class="seg sm">${L.langs.map((l) => `<button class="${L.lang() === l ? 'on' : ''}" data-act="${L.lang() === l ? '' : 'lang'}" data-l="${l}" lang="${l === 'en' ? 'en' : 'ar'}">${L.names[l]}</button>`).join('')}</div></div>
      ${L.isAr() ? `<div class="set-row"><span>${icon('list')}${L('الأرقام', 'Digits', 'الأرقام')}</span><div class="seg sm"><button class="${L.digits() === 'arab' ? 'on' : ''}" data-act="digits" data-d="arab" lang="ar">١٢٣</button><button class="${L.digits() === 'latn' ? 'on' : ''}" data-act="digits" data-d="latn" lang="en">123</button></div></div>` : ''}
      <div class="set-row"><span>${icon('moon')}${L('المظهر', 'Appearance')}</span>${V.pick('theme', theme, [['system', L('تلقائي', 'Auto'), L('زي الموبايل: فاتح بالنهار وغامق بالليل', 'Like the phone: light by day, dark at night', 'مثل الهاتف: فاتح نهارًا وداكن ليلًا')], ['light', L('فاتح', 'Light')], ['dark', L('غامق', 'Dark', 'داكن')]], L('المظهر', 'Appearance'))}</div>
      <div class="set-row"><span>${icon('calendar')}${L('التاريخ الهجري', 'Hijri date')}</span><label class="switch"><input type="checkbox" id="set-hijri" ${U.store.get('hijri', true) ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('sparkle')}${L('أصوات الاحتفال', 'Celebration sounds')}</span><label class="switch"><input type="checkbox" id="set-sound" ${U.store.get('sound', true) ? 'checked' : ''}><i></i></label></div>
      ${navigator.vibrate ? `<div class="set-row"><span>${icon('bolt')}${L('اهتزاز خفيف', 'Light vibration', 'اهتزاز خفيف')}</span><label class="switch"><input type="checkbox" id="set-haptics" ${U.store.get('haptics', true) ? 'checked' : ''}><i></i></label></div>` : ''}
      ${readingSettings()}
      ${V.extraSettings ? V.extraSettings() : ''}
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
      else if (has('#set-throws, [data-act="circle-menu"]')) { group = 'circle'; reading = false; }
      else if (has('#set-goal-row, #set-streak-row, #set-nospoil, #set-hdon, #set-rdfocus')) group = 'reading';
      else if (has('[data-act="set-backup"]')) {
        // «ملاحظاتي»: two plain rows, a backup and bringing notes in
        const backup = row.querySelector('[data-act="set-backup"]');
        const imp = row.querySelector('[data-act="qn-import"]');
        for (const [button, ic, title] of [[backup, 'note', L('نسخة من ملاحظاتي', 'Back up my notes', 'نسخة من ملاحظاتي')], [imp, 'upload', L('رجّع نسخة أو هات من Kindle', 'Restore a backup or import from Kindle', 'استعد نسخة أو استورد من Kindle')]]) {
          const t = document.createElement('template');
          t.innerHTML = `<div class="set-row"><span>${icon(ic)}${title}</span>${button.outerHTML}</div>`;
          groups.get('notes').els.push(t.content.firstElementChild);
        }
        reading = false;
        last = 'notes';
        continue;
      } else if (has('.upd-row, [data-act="install"], a[target="_blank"]')) { group = 'app'; reading = false; }
      else group = reading ? 'reader' : 'account';
      last = group;
      groups.get(group).els.push(row);
    }
    const card = (g, title = g.title, cls = '') => (g.els.length ? `<section class="card settings set-group set-${g.k}${cls}">${title ? `<h2 class="set-group-title">${title}</h2>` : ''}${g.els.map((e) => e.outerHTML).join('')}</section>` : '');
    // A sub-page: back to Settings, the group's name, its rows.
    if (sub && SET_PAGES.includes(sub)) {
      const g = groups.get(sub);
      return `<button class="back" data-act="set-back">${icon('back', 'flip')}<span>${L('الإعدادات', 'Settings', 'الإعدادات')}</span></button>
        <header class="page-head set-sub-h"><h1>${g.title}</h1></header>
        ${card(g, '') || `<p class="muted">${L('مفيش حاجة هنا دلوقتي.', 'Nothing here right now.', 'لا شيء هنا الآن.')}</p>`}`;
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
        const g = find('reading', '#set-goal-row .pick > span');
        const s = find('reading', '[data-act="streak-mode"].on');
        return [txt(g), s ? L(`سلسلة ${txt(s)}`, `${txt(s).toLowerCase()} streak`, `سلسلة ${txt(s)}`) : ''].filter(Boolean).join(' • ') || label(groups.get('reading').els[0]);
      },
      reader: () => {
        const p = find('reader', '[data-pk="rd-paged"] > span');
        const m = find('reader', '[data-pk="rd-marks"] > span');
        return [txt(p), m ? L(`الإضافات: ${txt(m)}`, `Marks: ${txt(m)}`, `الإضافات: ${txt(m)}`) : ''].filter(Boolean).join(' • ');
      },
      circle: () => {
        const b = find('circle', '[data-act="circle-menu"]');
        const r = b && b.closest('.set-row');
        return txt(r && r.querySelector('b')) || label(groups.get('circle').els[0]);
      },
      notifications: () => {
        const h = find('notifications', '#set-remind-hour option[selected]');
        const bits = [on('notifications', '#set-remind') ? L(`تذكير ${txt(h)}`, `Reminder at ${txt(h)}`, `تذكير ${txt(h)}`) : '', on('notifications', '#set-inbox') ? L('إشعارات التشجيع', 'Cheer notifications', 'إشعارات التشجيع') : '', on('notifications', '#set-sound') ? L('أصوات الاحتفال', 'Celebration sounds', 'أصوات الاحتفال') : '', on('notifications', '#set-haptics') ? L('الاهتزاز', 'Vibration', 'الاهتزاز') : ''].filter(Boolean);
        return bits.length ? bits.join(' • ') : L('كله مقفول', 'All off', 'كلها مغلقة');
      },
      notes: () => L('نسخة احتياطية واستيراد من Kindle', 'Backup and Kindle import', 'نسخة احتياطية واستيراد من Kindle'),
      app: () => {
        const v = find('app', '.upd-row > span b');
        return v ? L(`النسخة ${txt(v)}`, `Version ${txt(v)}`, `النسخة ${txt(v)}`) : label(groups.get('app').els[0]);
      },
    };
    const nav = (ks) => {
      const gs = ks.map((k) => groups.get(k)).filter((g) => g.els.length);
      if (!gs.length) return '';
      return `<nav class="card settings set-group set-navs">${gs.map((g) => {
        const s = summary[g.k] ? summary[g.k]() : '';
        return `<button class="set-nav" data-act="set-g" data-g="${g.k}">${icon(g.ic)}<span><b>${g.title}</b>${s ? `<small>${esc(s)}</small>` : ''}</span>${icon('fwd', 'flip-rtl set-go')}</button>`;
      }).join('')}</nav>`;
    };
    // an update waiting is worth seeing without looking for it
    const upd = groups.get('app').els.find((e) => e.matches('.upd-row') && e.querySelector('[data-act="app-update"]'));
    return `<header class="page-head"><h1>${L('الإعدادات', 'Settings', 'الإعدادات')}</h1></header>
      ${upd ? `<section class="card settings set-group set-upd">${upd.outerHTML}</section>` : ''}
      ${card(groups.get('account'))}
      ${nav(['reading', 'reader', 'circle', 'notifications'])}
      ${card(groups.get('look'))}
      ${nav(['notes', 'app'])}
      ${card(groups.get('leave'), '', ' set-leave')}`;
  }
  /* Reader preferences (this device): tools side when sideways, whose marks show, page turning. */
  function readingSettings() {
    const R = A.R;
    if (!R || !R.marksPref) return '';
    const seg = (act, cur, opts) => `<div class="seg sm">${opts.map(([k, t]) => `<button class="${cur === k ? 'on' : ''}" data-act="${act}" data-v="${k}" aria-pressed="${cur === k}">${t}</button>`).join('')}</div>`;
    const paged = !!U.store.get('readerPrefs', {}).paged;
    const native = !!(A.Sys && A.Sys.canOrient && A.Sys.canOrient());
    // «القراية» first (goal, streak, spoilers, contents, focus), then «القارئ» (how the book shows and turns);
    // each row says what it is in one line, the longer help sits behind «؟»
    return `<h3 class="set-h">${icon('book')}${L('القراءة', 'Reading')}</h3>
      ${V.goalSettings ? V.goalSettings() : ''}
      <div class="set-row"><span>${icon('lock')}<span><span class="set-tl">${L('من غير حرق', 'No spoilers', 'بلا حرق')}${setHelp('nospoil')}</span><small class="muted">${L('ملاحظات الصفحات اللي قدامك تستناك', 'Notes on pages ahead wait for you', 'ملاحظات الصفحات التالية تنتظرك')}</small></span></span><label class="switch"><input type="checkbox" id="set-nospoil" ${V.noSpoil() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('list')}<span><span class="set-tl">${L('الفهرس', 'Contents', 'الفهرس')}${setHelp('hdon')}</span><small class="muted">${L('تحط عناوين الفصول وإنت بتقرا', 'Put in chapter headings as you read', 'تضع عناوين الفصول أثناء القراءة')}</small></span></span><label class="switch"><input type="checkbox" id="set-hdon" ${A.Hd && A.Hd.on() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('clock')}<span>${L('اقترح قعدة تركيز', 'Suggest a focus session', 'اقترح جلسة تركيز')}<small class="muted">${L('مرة في اليوم لما تفتح كتاب', 'Once a day when you open a book', 'مرة في اليوم عند فتح كتاب')}</small></span></span><label class="switch"><input type="checkbox" id="set-rdfocus" ${R.focusAsk && R.focusAsk() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('scroll')}${L('التقليب', 'Page turning')}</span>${V.pick('rd-paged', R.upWay ? { paged: 'page', spread: 'spread' }[R.upWay()] || 'scroll' : paged ? 'page' : 'scroll', [['scroll', L('تمرير', 'Scroll', 'تمرير')], ['page', L('صفحة صفحة', 'Page by page', 'صفحة صفحة')], ['spread', L('صفحتين', 'Two pages', 'صفحتان')]], L('التقليب', 'Page turning'))}</div>
      <div class="set-row"><span>${icon('eye')}<span>${L('الإضافات على الصفحات', 'Highlights and notes on pages')}<small class="muted">${L('وكمان من زرار العين في القارئ', 'Also from the eye button in the reader', 'وأيضًا من زر العين في القارئ')}</small></span></span>${V.pick('rd-marks', R.marksPref(), [['all', L('الكل', 'Everyone')], ['mine', L('بتاعتي', 'Mine', 'إضافاتي')], ['none', L('ولا حاجة', 'None', 'لا شيء')], ...(R.marksPref() === 'custom' ? [['custom', L('على مزاجي', 'Custom', 'مخصص')]] : [])], L('الإضافات على الصفحات', 'Highlights and notes on pages'))}</div>
      <div class="set-row"><span>${icon('book')}<span>${L('شكل الكتاب', 'Book look')}<small class="muted">${L('غلاف وحافة ورق في صفحة صفحة', 'Cover and page edges, page by page', 'غلاف وحافة أوراق في صفحة صفحة')}</small></span></span><label class="switch"><input type="checkbox" id="set-rdbook" ${R.bookPref() ? 'checked' : ''}><i></i></label></div>
      ${R.turnBtns ? `<div class="set-row"><span>${icon('fwd', 'flip-rtl')}<span>${L('زراير التقليب', 'Page turn buttons', 'أزرار التقليب')}<small class="muted">${L('دايرة صغيرة على الصفحة: اللي قبلها فوق والجاية تحت', 'A small circle on the page: previous at the top, next at the bottom', 'دائرة صغيرة على الصفحة: السابقة في الأعلى والتالية في الأسفل')}</small></span></span><label class="switch"><input type="checkbox" id="set-rdturn" ${R.turnBtns() ? 'checked' : ''}><i></i></label></div>` : ''}
      <div class="set-row"><span>${icon('bookmark')}<span>${L('نقط «وقفت هنا»', '«Stopped here» dots', 'نقاط «وقفت هنا»')}<small class="muted">${L('على الحافة: دوس تعلّم السطر', 'On the edge: tap to mark the line', 'على الحافة: اضغط لتعلّم السطر')}</small></span></span>${V.pick('rd-pillshow', R.pillShow(), [['always', L('دايماً', 'Always', 'دائمًا')], ['bars', L('مع الأزرار', 'With the bars')], ['off', L('مخفية', 'Off')]], L('نقط «وقفت هنا»', '«Stopped here» dots', 'نقاط «وقفت هنا»'))}</div>
      ${R.pillShow() !== 'off' ? `<div class="set-row sub"><span>${L('عدد النقط', 'How many dots', 'عدد النقاط')}</span>${V.pick('rd-pillcount', String(R.pillCount()), [['8', L.num(8)], ['12', L.num(12)], ['20', L.num(20)]], L('عدد النقط', 'How many dots', 'عدد النقاط'))}</div>
      <div class="set-row sub"><span>${L('لون الخط', 'Line colour', 'لون الخط')}</span><div class="seg sm swatches">${[['green', 'var(--jade)', L('أخضر', 'Green')], ['gold', 'var(--gold)', L('دهبي', 'Gold', 'ذهبي')], ['red', 'var(--rubric)', L('أحمر', 'Red')], ['blue', 'var(--lapis)', L('أزرق', 'Blue')]].map(([k, c, t]) => `<button class="${R.lineColor() === k ? 'on' : ''}" data-act="rd-linecolor" data-v="${k}" aria-pressed="${R.lineColor() === k}" aria-label="${t}" title="${t}"><i style="--c:${c}"></i></button>`).join('')}</div></div>` : ''}
      ${native ? `<div class="set-row"><span>${icon('swap')}${L('اتجاه القراية', 'Reading orientation', 'اتجاه القراءة')}</span>${V.pick('rd-orient', R.orientPref(), [['auto', L('حسب الموبايل', 'Follow phone', 'حسب الهاتف')], ['portrait', L('بالطول', 'Upright', 'عمودي')], ['landscape', L('بالعرض', 'Sideways', 'أفقي')]], L('اتجاه القراية', 'Reading orientation', 'اتجاه القراءة'))}</div>` : ''}
      <div class="set-row"><span>${icon('swap')}<span>${L('اقترح القراية بالعرض', 'Suggest reading sideways', 'اقترح القراءة الأفقية')}<small class="muted">${L('لما تفتح كتاب والموبايل بالطول', 'When you open a book upright', 'عند فتح كتاب والهاتف عمودي')}</small></span></span><label class="switch"><input type="checkbox" id="set-rdask" ${R.orientAsk() ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>${icon('swap')}<span>${L('مكان الأدوات بالعرض', 'Tools side when sideways', 'مكان الأدوات أفقيًا')}<small class="muted">${L('التظليل والملاحظة والقلم ورقم الصفحة', 'Highlight, note, pen and the page box', 'التظليل والملاحظة والقلم ورقم الصفحة')}</small></span></span>${seg('rd-tools', R.toolsSide(), [['right', L('يمين', 'Right')], ['left', L('شمال', 'Left', 'يسار')]])}</div>
      ${A.P && A.P.native ? `<div class="set-row"><span>${icon('fit')}<span><span class="set-tl">${L('اخفي شريط الساعة', 'Hide the clock bar', 'أخفِ شريط الساعة')}${setHelp('rdfull')}</span><small class="muted">${L('وقت القراية بس', 'Only while reading', 'أثناء القراءة فقط')}</small></span></span><label class="switch"><input type="checkbox" id="set-rdfull" ${R.fullPref() ? 'checked' : ''}><i></i></label></div>` : ''}`;
  }
  V.actions.digits = (a) => {
    L.setDigits(a.dataset.d);
    V.render(true);
  };
  V.actions['set-emoji'] = async (a) => {
    const emoji = a.dataset.emo || '';
    const m = S.members.get(S.me) || {};
    if ((m.emoji || '') === emoji) return;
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
    if (A.Sys) A.Sys.refresh();
  };
  V.isDark = () => {
    const t = U.store.get('theme', 'light');
    return t === 'dark' || (t === 'system' && !!(darkQ && darkQ.matches));
  };
  V.toggleTheme = () => {
    U.store.set('theme', V.isDark() ? 'light' : 'dark');
    V.applyTheme();
  };
  V.themeBtn = (attr) => `<button class="ib round theme-t" ${attr} aria-label="${V.isDark() ? L('الوضع الفاتح', 'Light mode') : L('الوضع الغامق', 'Dark mode', 'الوضع الداكن')}">${icon(V.isDark() ? 'sun' : 'moon')}</button>`;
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
    U.toast(L('اتحفظ', 'Saved', 'تم الحفظ'));
  });
})();
