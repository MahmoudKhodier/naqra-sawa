/* «المجلس» (round 50, owner 2026-12-04): one stream of every message in the circle, on the circle tab.

   - The stream is V.thread('_all', filter) (v-books.js): the circle's «عام», every book's «عام» and every portion's
     channel, oldest to newest (old `hd-` chapter channels stay hidden). Day lines, «جديد», the pill, quiet/hold and
     read marking are V.thread's own.
   - A message may carry one tag, `ref = {b, w?, p?}` (a book, a portion of it or a page of it), shown as a small edged
     pill above its words; a tap opens the reader at the page, the portion's sheet, or the book page. Older messages
     take theirs from `b`/`ch` (a portion's channel → that portion, a book's «عام» → the book, the circle's → none).
     For older apps a new message still gets `b`/`ch`: a portion, or a page inside one → that portion's channel; a
     book alone or a page outside the plan → the book's «عام»; no tag → the circle's «عام».
   - «من غير حرق»: someone else's message tagged with a page or portion that starts past my reach is a locked bubble.
   - The tag is picked with «@» typed at the start of a word, or the @ inside the box beside 📷: the circle's books, then the
     whole book, its portions (the current one first) or a page. One tag a message; it sits above the box with ✕.
     notes64 M: the same picker shows the members first (faces): a face puts «@الاسم » in the words (mentions below).
   - V.openMajlis(b, ch, mid): the one way in. With a book (and a portion), «المجلس» shows only that book's (or
     portion's) messages under one filter pill «📖 ⁨title⁩ › الورد ٣ ✕», and the box starts with that tag; with a page
     (the reader) the box starts with the page. With mid, the stream goes to that message and lights it.
   - Unread: one seen time for the whole stream, and one per filter (read under a filter counts for its messages
     only), per circle on this phone (`mjSeen:<circle>`); the circle tab's badge is one total. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;

  /* ---------- a message's tag ---------- */
  const bookOk = (id) => !!id && S.books.has(id) && !D.isPrivate(id);
  const wirdOf = (book, wid) => (book && wid ? G.wirds(book).find((w) => w.id === wid) || null : null);
  const wirdAt = (book, p) => (book && p ? G.wirds(book).find((w) => p >= w.from && p <= w.to) || null : null);
  V.mjRef = (m) => {
    if (!m) return null;
    const r = m.ref;
    if (r && typeof r === 'object' && bookOk(r.b)) {
      if (+r.p > 0) return { b: r.b, p: Math.round(+r.p) };
      if (r.w && wirdOf(S.books.get(r.b), r.w)) return { b: r.b, w: r.w };
      return { b: r.b };
    }
    if (!m.b || m.b === '_c' || !bookOk(m.b)) return null;
    const ch = m.ch || 'gen';
    return ch !== 'gen' && wirdOf(S.books.get(m.b), ch) ? { b: m.b, w: ch } : { b: m.b };
  };
  // where a tag starts (a page, a portion's first page; a whole book: 0)
  const startOf = (r) => (!r ? 0 : r.p ? r.p : r.w ? (wirdOf(S.books.get(r.b), r.w) || {}).from || 0 : 0);
  const shortT = (t) => (A.Hd && A.Hd.short ? A.Hd.short(t) : String(t || ''));
  const wordW = (w) => L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`, `الورد ${L.num(w.n)}`);
  const wordP = (p) => L(`ص ${L.num(p)}`, `p. ${p}`, `ص ${L.num(p)}`);
  // «📖 ⁨title⁩ › الورد ٣» / «… › ص ٤٥» (the title cut short by CSS)
  const tagHtml = (r) => {
    const book = S.books.get(r.b);
    if (!book) return '';
    const w = r.w && wirdOf(book, r.w);
    const tail = r.p ? wordP(r.p) : w ? wordW(w) : '';
    return `<span class="mj-bk" aria-hidden="true">📖</span><bdi class="mj-tt">${esc(shortT(book.title))}</bdi>${tail ? `<span class="mj-sep" aria-hidden="true">›</span><span class="mj-tl">${tail}</span>` : ''}`;
  };
  const tagWords = (r) => {
    const book = S.books.get(r.b);
    const w = r.w && wirdOf(book, r.w);
    return `${book ? book.title : ''}${r.p ? ` • ${wordP(r.p)}` : w ? ` • ${wordW(w)}` : ''}`;
  };
  // the pill on a message: a tap opens what it points to
  // Under a filter (climb 52) a pill says only what the filter pill above doesn't: none when it points where the
  // filter does, and only «› الورد ٣ / ص ٤٥» when it is inside the filter's book.
  const filterNow = () => (V.state && V.state.route === 'circle' ? filterOf(V.state.opts) : null);
  V.mjTagPill = (m) => {
    const r = V.mjRef(m);
    if (!r) return '';
    const f = filterNow();
    const inF = !!f && f.b === r.b;
    if (inF && !r.p && (r.w || '') === (f.w || '')) return '';
    let inner = tagHtml(r);
    if (inF) {
      const w = r.w && wirdOf(S.books.get(r.b), r.w);
      inner = `<span class="mj-tl">${r.p ? wordP(r.p) : w ? wordW(w) : ''}</span>`;
    }
    return `<button type="button" class="mj-tag${inF ? ' in-f' : ''}" data-act="mj-go" data-b="${esc(r.b)}"${r.w ? ` data-w="${esc(r.w)}"` : ''}${r.p ? ` data-p="${r.p}"` : ''} aria-label="${esc(L('افتح', 'Open', 'افتح') + ': ' + tagWords(r))}">${inner}</button>`;
  };
  V.actions['mj-go'] = (a) => {
    const b = a.dataset.b;
    if (!bookOk(b)) return;
    if (a.dataset.p) return A.R.open(b, { page: +a.dataset.p });
    if (a.dataset.w && V.actions.wird) return V.actions.wird({ dataset: { b, w: a.dataset.w } });
    V.go('book-' + b);
  };
  /* «من غير حرق»: someone else's message tagged past how far I've got, or a reply to a message locked for me (an
     answer most likely talks about what it answers): the words to show instead, else ''. */
  let byId = { msgs: null, map: null };
  const msgById = (id) => {
    if (byId.msgs !== S.msgs) byId = { msgs: S.msgs, map: new Map(S.msgs.map((x) => [x.id, x])) };
    return byId.map.get(id) || null;
  };
  V.mjLock = (m, depth = 0) => {
    if (!m || m.by === S.me || !V.noSpoil || !V.noSpoil()) return '';
    const r = V.mjRef(m);
    const st = startOf(r);
    // majlis-r2-7: the news' locked card's words (v-notes.js), beside the bubble's 🔒: no «— من غير حرق 👀» tail
    if (st && st > D.reach(r.b)) return L(`تبان لما توصل ص ${L.num(st)}`, `Opens at p. ${st}`, `تظهر حين تصل ص ${L.num(st)}`);
    const re = m.re && depth < 8 ? msgById(m.re) : null;
    return re && re !== m ? V.mjLock(re, depth + 1) : '';
  };

  /* ---------- the stream and its filter ---------- */
  const inStream = (m) => !!m.b && !/^hd-/.test(m.ch || '') && (m.b === '_c' || bookOk(m.b));
  let cache = { msgs: null, books: null, list: [] };
  const stream = () => {
    if (cache.msgs !== S.msgs || cache.books !== S.books) cache = { msgs: S.msgs, books: S.books, list: S.msgs.filter(inStream) };
    return cache.list;
  };
  // a filter: null (everything), {b} or {b, w}; its key: 'all', 'b:<book>', 'w:<book>:<portion>'
  const fkOf = (f) => (!f ? 'all' : f.w ? `w:${f.b}:${f.w}` : `b:${f.b}`);
  const parseF = (fk) => {
    const [k, b, w] = String(fk || 'all').split(':');
    if (k === 'b' && bookOk(b)) return { b };
    if (k === 'w' && bookOk(b) && wirdOf(S.books.get(b), w)) return { b, w };
    return null;
  };
  const fits = (f, m) => {
    if (!f) return true;
    const r = V.mjRef(m);
    if (!r || r.b !== f.b) return false;
    if (!f.w) return true;
    if (r.w) return r.w === f.w;
    const w = r.p && wirdOf(S.books.get(f.b), f.w);
    return !!w && r.p >= w.from && r.p <= w.to;
  };
  V.mjList = (fk) => {
    const f = parseF(fk);
    return f ? stream().filter((m) => fits(f, m)) : stream();
  };

  /* ---------- unread: one seen time for the stream and one per filter, per circle on this phone ---------- */
  const seenKey = () => `mjSeen:${(A.P && A.P.circle && A.P.circle() && A.P.circle().id) || ''}`;
  let SEEN = null, SEENK = '';
  const seenMap = () => {
    const k = seenKey();
    if (SEEN && SEENK === k) return SEEN;
    let s = U.store.get(k, null);
    // the first time on this phone: what is here already counts as read, except in a channel opened before «المجلس»
    // (its old cursor `seen:<book>:<channel>`, kept as 'o:<book>:<channel>' until a read mark here passes it), so
    // upgrading never marks unread messages read
    if (!s || typeof s !== 'object' || !s.all) {
      s = { all: U.nowIso() };
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const lk = localStorage.key(i);
          const mm = /^qs:seen:([^:]+):(.+)$/.exec(lk || '');
          const v = mm && U.store.get(lk.slice(3), null);
          if (typeof v === 'string' && v < s.all && !/^hd-/.test(mm[2])) s[`o:${mm[1]}:${mm[2]}`] = v;
        }
      } catch (e) {}
      U.store.set(k, s);
    }
    SEEN = s;
    SEENK = k;
    return s;
  };
  let toPhone = '';
  const saveSeen = (s) => {
    SEEN = s;
    SEENK = seenKey();
    U.store.set(SEENK, s);
    // nothing left unread in the whole stream (whichever view was read): the Android app's next look for new messages
    // starts after its newest (reminders.js). The phone keeps one cursor for every circle, so only when I'm in one
    // circle (else: new since its last look); it never moves back
    const IN = A.Remind && A.Remind.inbox;
    if (!IN || !IN.seenMsgs || (A.CIRCLES || []).length > 1) return;
    const list = stream();
    const last = list[list.length - 1];
    if (last && last.at !== toPhone && !unreadIn(list)) {
      toPhone = last.at;
      IN.seenMsgs(last.at);
    }
  };
  const seenFor = (s, m) => {
    let t = s.all;
    // a channel opened before «المجلس», not read here since: its old cursor stands in for the first look's time
    const o = s[`o:${m.b}:${m.ch || 'gen'}`];
    if (o && o < t) t = o;
    const r = V.mjRef(m);
    if (!r) return t;
    const kb = s['b:' + r.b];
    if (kb > t) t = kb;
    const w = r.w || (r.p && (wirdAt(S.books.get(r.b), r.p) || {}).id);
    const kw = w && s[`w:${r.b}:${w}`];
    if (kw > t) t = kw;
    return t;
  };
  const unreadIn = (list) => {
    const s = seenMap();
    let n = 0;
    for (const m of list) if (m.by !== S.me && m.at > seenFor(s, m)) n++;
    return n;
  };
  const base = { seenAt: V.seenAt, isUnread: V.isUnread, unread: V.unread, markRead: V.markRead };
  V.seenAt = (b, ch) => (b === '_all' ? seenMap().all : base.seenAt(b, ch));
  V.isUnread = (b, ch, m, seen) => (b === '_all' ? m.by !== S.me && m.at > seenFor(seenMap(), m) : base.isUnread(b, ch, m, seen));
  V.unread = (b, ch) => (b === '_all' ? unreadIn(V.mjList(ch)) : base.unread(b, ch));
  V.markRead = (b, ch) => {
    if (b !== '_all') return base.markRead(b, ch);
    const list = V.mjList(ch);
    const last = list[list.length - 1];
    const t = last ? last.at : U.nowIso();
    const s = Object.assign({}, seenMap());
    const f = parseF(ch);
    if (!f) {
      // all read: the filters' own times are behind it now
      const all = t > s.all ? t : s.all;
      const out = { all };
      for (const [k, v] of Object.entries(s)) if (k !== 'all' && v > all) out[k] = v;
      return saveSeen(out);
    }
    const k = fkOf(f);
    if (!(s[k] >= t)) s[k] = t;
    saveSeen(s);
  };
  // unread messages: all of «المجلس» (one total), or a book's / a portion's
  V.mjUnread = (f) => unreadIn(V.mjList(fkOf(f && bookOk(f.b) ? f : null)));

  /* ---------- the box: its tag, the @ picker ---------- */
  const DRAFT = new Map(); // composer key → its tag ({b, w?, p?}) or null (taken off); none = the filter's
  const DEF = new Map(); // composer key → the filter's tag (what the box starts with)
  const draftOf = (key) => {
    const d = DRAFT.has(key) ? DRAFT.get(key) : DEF.get(key);
    return d && bookOk(d.b) ? d : null;
  };
  // where a tag writes, for older apps (b, ch), and where its pictures are (pics.js pl)
  const where = (t) => {
    if (!t) return { b: '_c', ch: 'gen', ref: null, pl: null };
    const book = S.books.get(t.b);
    if (t.p) {
      const w = wirdAt(book, t.p);
      return { b: t.b, ch: w ? w.id : 'gen', ref: { b: t.b, p: t.p }, pl: { k: 'p', from: t.p, to: t.p } };
    }
    const w = t.w && wirdOf(book, t.w);
    if (w) return { b: t.b, ch: w.id, ref: { b: t.b, w: w.id }, pl: { k: 'w', wid: w.id, from: w.from, to: w.to } };
    return { b: t.b, ch: 'gen', ref: { b: t.b }, pl: { k: 'book' } };
  };
  V.mjWhere = (key) => where(draftOf(key));
  // sent (words, pictures or voice, tagged or not): the box goes back to the filter's tag; the function puts this one
  // back (the message didn't go)
  V.mjSent = (key) => {
    const had = DRAFT.has(key), prev = DRAFT.get(key);
    DRAFT.delete(key);
    return () => {
      if (had) DRAFT.set(key, prev);
      V.render();
    };
  };
  // gone out where the box's filter doesn't show it (the tag taken off or changed): say so, with a way to see it
  V.mjShown = (key, to) => {
    const f = DEF.get(key);
    if (!f || !bookOk(f.b) || !to || fits(f, { b: to.b, ch: to.ch, ref: to.ref })) return;
    U.toast(`<span>${L('اتبعتت — مش ظاهرة هنا عشان الفلتر', 'Sent — the filter hides it here', 'أُرسلت — لا تظهر هنا بسبب الفلتر')}</span><button type="button" class="lnk undo" data-act="mj-unfilter">${L('اعرض الكل', 'Show all', 'اعرض الكل')}</button>`, 'undo');
  };
  // a reply starts with the tag of the message it answers (none: none), not the filter's or the reader's; it can
  // still be changed or taken off
  V.mjReplyTag = (key, m) => {
    if (!m || !String(key).startsWith('_all-')) return;
    DRAFT.set(key, V.mjRef(m));
  };
  // a voice note goes back to the filter's tag too, and says when the filter hides it (voice.js sends it)
  if (A.Voice && A.Voice.send) {
    const send = A.Voice.send;
    A.Voice.send = async (st) => {
      const to = st && st.mj ? V.mjWhere(st.key) : null;
      const ok = await send(st);
      if (ok && to) {
        V.mjSent(st.key);
        V.mjShown(st.key, to);
      }
      return ok;
    };
  }
  // a message's pictures: their «📍 …» line goes when it says what the message's tag says already (climb 52: «📖 الكتاب»
  // above and «📍 الكتاب كله» under the pictures were one fact twice); a different place, or locked ones, keep it
  if (A.Pics && A.Pics.bubble) {
    const bubble = A.Pics.bubble;
    A.Pics.bubble = (m, ch) => {
      const html = bubble(m, ch);
      const r = html && V.mjRef(m);
      if (!r || !Array.isArray(m.pics)) return html;
      const same = A.Pics.plLabel(r.b, where(r).pl);
      const list = A.Pics.ofMsg(m);
      if (!list.length || list.some((p) => p.b !== r.b || A.Pics.locked(p) || A.Pics.plLabel(p.b, p.pl) !== same)) return html;
      return html.replace(/<span class="pic-pl">[^<]*<\/span>$/, '');
    };
  }
  const picsOk = () => !!(A.Pics && A.P.pics && D.canWrite() && [...S.books.keys()].some(bookOk));
  // the box's tag is the filter's own: the filter pill above the list already says it (climb 52), so the box shows none
  const sameTag = (a, b) => !!(a && b && a.b === b.b && (a.w || '') === (b.w || '') && !a.p && !b.p);
  V.mjCompose = (key, opts) => {
    DEF.set(key, opts.mjDef || null);
    const t = draftOf(key);
    const w = where(t);
    // both always there (the tag's row empty without one) and keyed: a redraw (V.patch) never shifts the box's
    // children, which would move the textarea being typed in (and blur it), nor puts one onto the other
    const top = `<div class="mj-draft" data-key="mjdr-${esc(key)}">${t && !sameTag(t, opts.mjDef) ? `<span class="mj-dp">${tagHtml(t)}<button type="button" class="mj-x" data-act="mj-untag" data-k="${esc(key)}" aria-label="${L('شيل الربط', 'Remove the tag', 'أزل الربط')}">${icon('close')}</button></span>` : ''}</div><div class="mj-pk" data-key="mjpk-${esc(key)}" data-k="${esc(key)}" data-rt-skip></div>`;
    const at = `<button type="button" class="ib mj-at${PK && PK.key === key ? ' on' : ''}" data-act="mj-at" data-k="${esc(key)}" aria-label="${L('اذكر حد أو اربط بكتاب', 'Mention someone or tag a book', 'اذكر أحدًا أو اربط بكتاب')}">${icon('at')}</button>`;
    // 📷: pictures belong to a book; with no tag yet, the picker asks which one first
    const cam = !A.Pics ? '' : t && A.Pics.can(t.b) ? A.Pics.button(w.b, w.ch, key) : picsOk() ? `<button type="button" class="ib pic-btn" data-act="mj-pic" data-k="${esc(key)}" aria-label="${L('ضيف صور', 'Add pictures', 'أضف صورًا')}">${icon('camera')}</button>` : '';
    // @ and 📷 sit inside the box at its end, as in WhatsApp (owner, 2026-12-06; majlis.css): @ steps out once there
    // are words, 📷 stays
    return { b: w.b, ch: w.ch, pl: w.pl, top, tools: `${at}${cam}` };
  };
  // @ and 📷 never take the focus from the box while it has it (the keyboard stays up)
  document.addEventListener('pointerdown', (e) => {
    const t = e.target.closest && e.target.closest('.mj-comp .mj-at, .mj-comp .pic-btn');
    if (!t) return;
    const ta = t.closest('form') && t.closest('form').querySelector(':scope > textarea');
    if (ta && document.activeElement === ta) e.preventDefault();
  });
  V.actions['mj-untag'] = (a) => {
    // pictures on their way out keep their book
    if (A.Pics && A.Pics.busy && A.Pics.busy(a.dataset.k)) return;
    DRAFT.set(a.dataset.k, null);
    ASKED.delete(a.dataset.k);
    if (PK && PK.key === a.dataset.k) PK = null;
    V.render();
  };

  /* The picker: above the box, drawn in place (no redraw while typing after «@»). */
  let PK = null; // {key, step: 'books' | 'book', b, all, q, at (where «@» was typed, -1: the tile), pic}
  const boxOf = (key) => document.querySelector(`[data-send][data-key="${CSS.escape(key)}"]`);
  const taOf = (key) => document.getElementById('in-' + key);
  const books = () => {
    const rank = (b) => ({ reading: 0, planned: 1, done: 2 })[b.status || 'reading'] ?? 1;
    return [...S.books.values()].filter((b) => bookOk(b.id)).sort((x, y) => rank(x) - rank(y) || String(y.addedAt || '').localeCompare(String(x.addedAt || '')));
  };
  // notes64 M: the members' faces, a sliding row of edged tiles (a tap = a mention)
  const facesHtml = (us) => (us.length ? `<div class="mj-pk-ppl">${us.map((u) => `<button type="button" class="mj-pk-u" data-act="mj-pk-u" data-u="${esc(u)}">${D.avatar(u, 'md')}<bdi class="mj-pk-un">${esc(D.name(u))}</bdi></button>`).join('')}</div>` : '');
  const row = (attrs, inner, cls = '') => `<button type="button" class="mj-pk-r${cls}" ${attrs}>${inner}</button>`;
  const pkHtml = () => {
    if (!PK) return '';
    const x = `<button type="button" class="ib sm mj-pk-x" data-act="mj-pk-close" aria-label="${L('اقفل', 'Close', 'أغلق')}">${icon('close')}</button>`;
    if (PK.step === 'books' || !bookOk(PK.b)) {
      const norm = V._arNorm || ((s) => String(s || '').toLowerCase());
      const q = norm(PK.q || '');
      // notes64 M: the circle's members first (faces + names, never me), then the books; pictures ask a book only
      const ppl = PK.pic ? [] : menWho(PK.q);
      const list = /\s/.test(PK.q || '') ? [] : books().filter((b) => !q || norm(b.title).includes(q) || norm(b.author || '').includes(q));
      const faces = facesHtml(ppl);
      const none = !ppl.length && !list.length ? `<p class="muted mj-pk-none">${PK.pic ? L('مفيش كتاب بالاسم ده', 'No book by that name', 'لا يوجد كتاب بهذا الاسم') : L('مفيش حد ولا كتاب بالاسم ده', 'Nobody and no book by that name', 'لا أحد ولا كتاب بهذا الاسم')}</p>` : '';
      return `<div class="mj-pk-in" role="dialog" aria-label="${PK.pic ? L('اربط بكتاب', 'Tag a book', 'اربط بكتاب') : L('اذكر حد أو اربط بكتاب', 'Mention someone or tag a book', 'اذكر أحدًا أو اربط بكتاب')}">
        <header><b>${PK.pic ? L('الصور دي عن أنهي كتاب؟', 'Which book are these pictures about?', 'عن أي كتاب هذه الصور؟') : L('اذكر حد أو اربط بكتاب', 'Mention someone or tag a book', 'اذكر أحدًا أو اربط بكتاب')}</b>${x}</header>
        <div class="mj-pk-l">${faces}${list.map((b) => row(`data-act="mj-pk-b" data-b="${esc(b.id)}"`, `${V.cover(b, 'xs')}<span class="mj-pk-t" dir="auto">${esc(b.title)}</span>${icon('fwd', 'flip-rtl mj-pk-go')}`)).join('')}${none}</div>
      </div>`;
    }
    const book = S.books.get(PK.b);
    const ws = G.wirds(book);
    const cur = G.myCurrent(book) || G.groupCurrent(book);
    const ci = cur ? ws.indexOf(cur) : -1;
    // the current portion first and lit, then the ones near it; «كل الأوراد» for the rest
    const near = PK.all ? ws.filter((w) => w !== cur) : ws.filter((w, i) => w !== cur && i >= ci - 2 && i <= ci + 3);
    const list = cur ? [cur, ...near] : near;
    const prog = D.prog(book.id) || {};
    const sp = G.span(book);
    const page = Math.max(1, prog.last || sp.from || 1);
    const pw = (w) => `${L('ص', 'p.')} ${L.num(w.from)}–${L.num(w.to)}`;
    // the box's tag is the filter's own (its pill hidden): taking it off lives here, first
    // notes64 M: opened straight here (the @ tile on a tagged box): the members' faces still come first
    const ppl = PK.direct && !PK.pic ? menWho('') : [];
    const faces = facesHtml(ppl);
    const off = !PK.pic && sameTag(draftOf(PK.key), DEF.get(PK.key)) ? row(`data-act="mj-untag" data-k="${esc(PK.key)}"`, `<span class="mj-pk-ic" aria-hidden="true">${icon('close')}</span><span class="mj-pk-t">${L('من غير ربط', 'No tag', 'بلا ربط')}</span>`) : '';
    return `<div class="mj-pk-in" role="dialog" aria-label="${esc(book.title)}">
      <header><button type="button" class="ib sm mj-pk-back" data-act="mj-pk-back" aria-label="${L('الكتب', 'Books', 'الكتب')}">${icon('back', 'flip')}</button><b dir="auto">${esc(book.title)}</b>${x}</header>
      <div class="mj-pk-l">
        ${faces}${off}${row(`data-act="mj-pk-pick" data-b="${esc(book.id)}"`, `<span class="mj-pk-ic" aria-hidden="true">📖</span><span class="mj-pk-t">${L('الكتاب كله', 'The whole book', 'الكتاب كله')}</span>`)}
        ${list.map((w) => row(`data-act="mj-pk-pick" data-b="${esc(book.id)}" data-w="${esc(w.id)}"`, `<span class="mj-pk-t">${wordW(w)}</span><small>${pw(w)}</small>${w === cur ? `<i class="mj-pk-now">${L('دلوقتي', 'now', 'الآن')}</i>` : ''}`, w === cur ? ' cur' : '')).join('')}
        ${ws.length > list.length ? row('data-act="mj-pk-all"', `<span class="mj-pk-t">${L('كل الأوراد', 'All portions', 'كل الأوراد')}</span><small>${L.num(ws.length)}</small>`, ' more') : ''}
        <div class="mj-pk-pg"><label><span>${L('صفحة…', 'A page…', 'صفحة…')}</span><input type="number" min="1" max="${Math.max(1, +book.pages || 9999)}" value="${page}" inputmode="numeric" data-mj-page aria-label="${L('رقم الصفحة', 'Page number', 'رقم الصفحة')}"></label><button type="button" class="btn sm" data-act="mj-pk-page" data-b="${esc(book.id)}">${L('تمام', 'Done', 'تم')}</button></div>
      </div>
    </div>`;
  };
  const paint = () => {
    for (const el of document.querySelectorAll('.mj-pk[data-k]')) {
      // compared with what was painted last (never with innerHTML, whose serialisation differs): a redraw must not
      // replace the rows under a finger mid-tap
      const html = PK && PK.key === el.dataset.k ? pkHtml() : '';
      if (el._pk !== html || (html && !el.firstElementChild)) {
        el._pk = html;
        el.innerHTML = html;
      }
      // notes64 M: never taller than the room above the box (under the top bar), so its header stays in sight on a
      // short «المجلس» (the faces made it taller); the rows scroll inside
      if (html) {
        const hud = document.getElementById('hud');
        const top = hud ? Math.max(0, hud.getBoundingClientRect().bottom) : 0;
        const room = Math.round(el.parentElement.getBoundingClientRect().top - 6 - top - 8);
        el.style.setProperty('--pk-room', Math.max(180, room) + 'px');
      }
    }
    for (const b of document.querySelectorAll('.mj-at[data-k]')) b.classList.toggle('on', !!PK && PK.key === b.dataset.k);
  };
  const openPk = (key, o = {}) => {
    PK = Object.assign({ key, step: 'books', b: '', all: false, q: '', at: -1, pic: false }, o);
    // a book already tagged: straight to its portions and pages
    const t = draftOf(key);
    if (o.step == null && PK.at < 0 && t) Object.assign(PK, { step: 'book', b: t.b, direct: true });
    paint();
  };
  const closePk = () => {
    PK = null;
    paint();
  };
  V.after = V.after || [];
  V.after.push(() => {
    if (PK && !boxOf(PK.key)) PK = null;
    paint();
  });
  // the typed «@…» goes once a tag is picked
  const stripAt = (key) => {
    const ta = taOf(key);
    if (!ta || !PK || PK.at < 0) return;
    const v = ta.value;
    const typed = '@' + (PK.q || '');
    if (v.slice(PK.at, PK.at + typed.length) !== typed) return;
    let a = PK.at, z = PK.at + typed.length;
    if (v[z] === ' ' && (a === 0 || v[a - 1] === ' ')) z++;
    ta.value = v.slice(0, a) + v.slice(z);
    ta.setSelectionRange(a, a);
  };
  const pick = (t) => {
    const key = PK && PK.key;
    if (!key) return;
    const pic = PK.pic;
    stripAt(key);
    DRAFT.set(key, t);
    ASKED.delete(key);
    closePk();
    V.render();
    // asked from 📷: the pictures' tray opens on that book
    if (pic && A.Pics && A.Pics.can(t.b) && !A.Pics.count(key)) {
      const w = where(t);
      V.actions['pic-tray']({ dataset: { k: key, b: w.b, ch: w.ch } });
    }
    const ta = taOf(key);
    if (ta && !pic) ta.focus({ preventScroll: true });
  };
  V.actions['mj-at'] = (a) => (PK && PK.key === a.dataset.k ? closePk() : openPk(a.dataset.k));
  V.actions['mj-pic'] = (a) => openPk(a.dataset.k, { pic: true, step: 'books' });
  // words sent from an untagged box with pictures in the tray: said once (the tray stays in sight with «اختار كتاب»
  // and its ✕), never the picker each time; the words stay in the box
  const ASKED = new Set();
  V.mjAsk = (key) => {
    if (ASKED.has(key)) return;
    ASKED.add(key);
    U.toast(L('الصور لازم تبقى عن كتاب: اختار كتاب أو شيلها.', 'Pictures go with a book: pick one or take them out.', 'الصور تكون عن كتاب: اختر كتابًا أو أزلها.'), 'warn');
  };
  V.actions['mj-pk-close'] = () => closePk();
  V.actions['mj-pk-back'] = () => PK && (Object.assign(PK, { step: 'books', b: '', all: false, direct: false }), paint());
  V.actions['mj-pk-b'] = (a) => PK && (Object.assign(PK, { step: 'book', b: a.dataset.b, all: false }), paint());
  V.actions['mj-pk-all'] = () => PK && ((PK.all = true), paint());
  V.actions['mj-pk-pick'] = (a) => pick(a.dataset.w ? { b: a.dataset.b, w: a.dataset.w } : { b: a.dataset.b });
  const pickPage = (b) => {
    const inp = document.querySelector('.mj-pk [data-mj-page]');
    const book = S.books.get(b);
    const n = Math.round(+(inp && inp.value) || 0);
    if (!book || !(n >= 1)) return inp && inp.focus();
    pick({ b, p: Math.min(n, Math.max(1, +book.pages || n)) });
  };
  V.actions['mj-pk-page'] = (a) => pickPage(a.dataset.b);
  // «@» typed at the start of a word opens it; what follows narrows the books
  document.addEventListener('input', (e) => {
    const ta = e.target;
    const f = ta && ta.matches && ta.matches('[data-stream] textarea') && ta.form;
    if (!f) return;
    const key = f.dataset.key;
    const caret = ta.selectionStart || 0;
    // notes64 M: a name may have spaces: past a space it stays open while what was typed still matches a member
    // (and isn't a name picked already, «@سارة » then more words)
    const m = /(^|\s)@(\S[^@\n]{0,39})?$/.exec(ta.value.slice(0, caret));
    const q = (m && m[2]) || '';
    // a name picked already followed by more words closes it, unless another member's longer name still fits
    // («@سارة م…» while «سارة محمد» is in the circle); right after the pick («@سارة ») it stays shut
    const pre = (MEN.get(key) || []).filter((x) => q.startsWith(x.n + ' '));
    const who = m && /\s/.test(q) ? menWho(q) : [];
    const open = !/\s/.test(q) || (who.length && (!pre.length || (who.some((u) => !pre.some((x) => x.u === u)) && !pre.some((x) => q === x.n + ' '))));
    if (m && open) {
      const at = caret - q.length - 1;
      if (!PK || PK.key !== key || PK.at !== at) PK = { key, step: 'books', b: '', all: false, q, at, pic: false };
      else PK.q = q;
      return paint();
    }
    if (PK && PK.key === key && PK.at >= 0) closePk();
  });
  document.addEventListener(
    'keydown',
    (e) => {
      if (!PK) return;
      if (e.key === 'Escape' && e.target.closest && e.target.closest('[data-stream]')) {
        e.preventDefault();
        e.stopPropagation();
        return closePk();
      }
      if (e.key !== 'Enter' || e.isComposing) return;
      // Enter in the page box picks the page; in the message box (typing «@…») the first book in the list
      if (e.target.matches && e.target.matches('[data-mj-page]')) {
        e.preventDefault();
        e.stopPropagation();
        return pickPage(PK.b);
      }
      if (e.target.matches && e.target.matches('[data-stream] textarea') && PK.step === 'books' && PK.at >= 0) {
        // the first member, else the first book
        const u = document.querySelector('.mj-pk [data-act="mj-pk-u"]');
        if (u) {
          e.preventDefault();
          e.stopPropagation();
          return pickMan(u.dataset.u);
        }
        const first = document.querySelector('.mj-pk [data-act="mj-pk-b"]');
        if (!first) return;
        e.preventDefault();
        e.stopPropagation();
        Object.assign(PK, { step: 'book', b: first.dataset.b });
        paint();
      }
    },
    true
  );
  // a tap anywhere else closes it
  document.addEventListener('pointerdown', (e) => {
    if (!PK || !e.target.closest) return;
    if (e.target.closest('.mj-pk, .mj-at, [data-act="mj-pic"]') || e.target.closest(`[data-send][data-key="${CSS.escape(PK.key)}"] textarea`)) return;
    closePk();
  });

  /* ---------- notes64 M: mentions ----------
     Picked in the picker above (typed «@…» or the @ tile): «@الاسم » goes into the words and {u, n} into the box's
     draft (MEN, by box key). Sent: `men = [{u, n}]` on the message (≤10, never me, only those whose «@n» is still in
     the words, one each); the server checks it and never lets it change (20261212070000_mentions.sql). Shown: each
     «@n» still in the words is the member's current name, bold lapis, a tap = their profile; older apps print the
     words as they are. */
  const MEN = new Map(); // box key → [{u, n}] picked
  // «@n» counts only as a word of its own: at the start or after a space or punctuation, and the end, a space or
  // punctuation after it (a shorter name never lights the start of a longer «@word»); the same rule at send and drawn
  const BND = /[\s.,!?؟،:؛()[\]«»"'…]/;
  const menAt = (t, i, n) => t.startsWith('@' + n, i) && (i === 0 || BND.test(t[i - 1])) && (i + 1 + n.length >= t.length || BND.test(t[i + 1 + n.length]));
  const menHas = (t, n) => {
    for (let i = t.indexOf('@' + n); i >= 0; i = t.indexOf('@' + n, i + 1)) if (menAt(t, i, n)) return true;
    return false;
  };
  V._menHas = menHas;
  // fix2 #11: the one rule for which «@…» names whom, at send, drawn and in «الجديد ليك»: the words read from the
  // start, each «@» at a word's start taken once, by the longest name that fits there as a whole word («@سارة محمد»
  // is سارة محمد, never also سارة). Two members with the same name: both entries count at that «@» (fix3 #3; the
  // server's msg_men_hits says the same). Returns [{i, x}] (x an entry {u, n} of `list`; several at one i then).
  const menScan = (t, list) => {
    const men = list.slice().sort((a, b) => b.n.length - a.n.length);
    const out = [];
    for (let i = 0; i < t.length; ) {
      const x = t[i] === '@' ? men.find((y) => menAt(t, i, y.n)) : null;
      if (!x) {
        i++;
        continue;
      }
      for (const y of men) if (y.n === x.n) out.push({ i, x: y });
      i += x.n.length + 1;
    }
    return out;
  };
  V._menScan = menScan;
  const nameOf = (u) => Array.from(String(D.name(u) || '').trim()).slice(0, 60).join('');
  // members a typed query fits (Arabic folded, spaces ignored), those it starts first; never me
  const menWho = (q) => {
    const norm = V._arNorm || ((s) => String(s || '').toLowerCase());
    const k = norm(q || '');
    if (/\s/.test(q || '') && !k) return [];
    const us = D.memberIds().filter((u) => u !== S.me && S.members.has(u));
    if (!k) return us;
    const hit = us.filter((u) => norm(D.name(u)).includes(k));
    return [...hit.filter((u) => norm(D.name(u)).startsWith(k)), ...hit.filter((u) => !norm(D.name(u)).startsWith(k))];
  };
  const pickMan = (u) => {
    const key = PK && PK.key;
    const ta = key && taOf(key);
    const n = nameOf(u);
    if (!ta || !n || u === S.me) return closePk();
    const v = ta.value;
    let a, z;
    const typed = '@' + (PK.q || '');
    if (PK.at >= 0 && v.slice(PK.at, PK.at + typed.length) === typed) (a = PK.at), (z = PK.at + typed.length);
    else (a = ta.selectionStart == null ? v.length : ta.selectionStart), (z = ta.selectionEnd == null ? a : ta.selectionEnd);
    let ins = `@${n} `;
    if (a > 0 && !/\s/.test(v[a - 1])) ins = ' ' + ins;
    if (v[z] === ' ') z++;
    ta.value = v.slice(0, a) + ins + v.slice(z);
    const c = a + ins.length;
    ta.setSelectionRange(c, c);
    MEN.set(key, [...(MEN.get(key) || []).filter((x) => x.u !== u), { u, n }]);
    closePk();
    V.growTa(ta);
    ta.focus({ preventScroll: true });
  };
  V.actions['mj-pk-u'] = (a) => pickMan(a.dataset.u);
  // at send: the box's mentions still in the words (taken from the draft; V.mjMenBack puts them back if not sent)
  V.mjMenTake = (key, text) => {
    const list = (MEN.get(key) || []).filter((y) => y.u !== S.me && S.members.has(y.u));
    MEN.delete(key);
    // a short name erased, or written over by a longer one at the same «@», mentions nobody; fix4: per name only as
    // many picks as «@name» tokens are left, the latest picks first (a same-name member picked, erased, then the
    // other one picked: only the second is sent)
    const left = new Map(); // name → the «@» places it names
    for (const { i, x } of menScan(String(text || ''), list)) left.set(x.n, (left.get(x.n) || new Set()).add(i));
    const keep = new Set();
    for (let k = list.length - 1; k >= 0; k--) {
      const s = left.get(list[k].n);
      if (s && s.size > [...keep].filter((j) => list[j].n === list[k].n).length) keep.add(k);
    }
    // in pick order, so the k-th «@name» in the words goes to the k-th pick of that name (V.mjText)
    return list
      .filter((_, k) => keep.has(k))
      .filter((x, k, a) => a.findIndex((y) => y.u === x.u) === k) // one entry per member (the server refuses a double)
      .map((x) => ({ u: x.u, n: x.n }))
      .slice(0, 10);
  };
  V.mjMenBack = (key, men) => {
    if (!men || !men.length) return;
    const cur = MEN.get(key) || []; // picked again while it was sending: that later pick stays, the old one goes
    MEN.set(key, [...men.filter((x) => !cur.some((y) => y.u === x.u)), ...cur]);
  };
  const menList = (m) => (Array.isArray(m && m.men) ? m.men.filter((x) => x && typeof x.u === 'string' && typeof x.n === 'string' && x.n) : []);
  // a message that mentions me (sent by someone else) and still does: an edit that took «@me» out of the words drops
  // its «منشن من …» line (as the drawn mention goes)
  V.mjMenMe = (m) => !!m && m.by !== S.me && menScan(String(m.text || ''), menList(m)).some((h) => h.x.u === S.me);
  // the words with each mention drawn (escaped); no mentions: the words escaped, as before
  V.mjText = (m) => {
    const t = String((m && m.text) || '');
    // (someone who left still claims their «@name»: it is printed as words, never lit as a shorter member's name)
    const all = menScan(t, menList(m)).filter((h) => S.members.has(h.x.u));
    if (!all.length) return esc(t);
    // fix4: same names: the k-th «@name» is the k-th entry of that name (in `men`'s order); with fewer «@name» than
    // entries (an older message, an edit) the first ones are me first, as before
    const ids = new Map(); // name → [uid] in men order
    for (const h of all) {
      const l = ids.get(h.x.n) || ids.set(h.x.n, []).get(h.x.n);
      if (!l.includes(h.x.u)) l.push(h.x.u);
    }
    const at = new Map(); // «@» place → the name there
    for (const h of all) at.set(h.i, h.x.n);
    const used = new Map(); // name → «@name» drawn so far
    const hits = [...at].map(([i, n]) => {
      let l = ids.get(n);
      const occ = [...at.values()].filter((y) => y === n).length;
      if (occ < l.length && l.includes(S.me)) l = [S.me, ...l.filter((u) => u !== S.me)];
      const k = used.get(n) || 0;
      used.set(n, k + 1);
      return { i, x: { u: l[Math.min(k, l.length - 1)], n } };
    });
    let out = '', from = 0;
    for (const { i, x } of hits) {
      out += esc(t.slice(from, i)) + `<bdi class="mj-men${x.u === S.me ? ' me' : ''}" data-act="member" data-uid="${esc(x.u)}" role="button" tabindex="0">@${esc(D.name(x.u))}</bdi>`;
      from = i + x.n.length + 1;
    }
    return out + esc(t.slice(from));
  };
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.mj-men')) {
      e.preventDefault();
      e.target.click();
    }
  });
  // a mention's push opens …/?mj=<message>&c=<circle>: that message in «المجلس» (another of my circles: switched to)
  let mjLink = null;
  try {
    const sp = new URLSearchParams(location.search);
    if (sp.get('mj')) mjLink = { id: sp.get('mj'), c: sp.get('c') || '', t: Date.now() };
  } catch (e) {}
  V.after.push(() => {
    if (!mjLink || !S.me || !D.joined() || !S.loaded.msgs) return;
    const cur = A.CIRCLE && A.CIRCLE.id;
    const x = mjLink;
    let moved = '';
    try {
      moved = sessionStorage.getItem('mjMoved') || '';
    } catch (e) {}
    if (x.c && cur && x.c !== cur && (A.CIRCLES || []).some((c) => c.id === x.c) && moved !== x.id) {
      try {
        sessionStorage.setItem('mjMoved', x.id); // once: never a loop of reloads
      } catch (e) {
        return;
      }
      U.store.set('circle', x.c);
      return location.reload();
    }
    const there = S.msgs.some((m) => m.id === x.id);
    if (!there && !(D.fresh && D.fresh()) && Date.now() - x.t < 15000) return;
    mjLink = null;
    try {
      history.replaceState(history.state, '', location.pathname + location.hash);
    } catch (e) {}
    if (there) setTimeout(() => V.openMajlis(null, null, x.id), 0);
  });

  /* ---------- the circle tab's «المجلس» ---------- */
  const filterOf = (opts) => {
    if (!opts || !bookOk(opts.mb)) return null;
    return opts.mw && wirdOf(S.books.get(opts.mb), opts.mw) ? { b: opts.mb, w: opts.mw } : { b: opts.mb };
  };
  V.majlisSeg = (opts = {}) => {
    const f = filterOf(opts);
    const fk = fkOf(f);
    const book = f && S.books.get(f.b);
    const w = f && f.w ? wirdOf(book, f.w) : null;
    // the chip alone (notes-r5-3): no «٨ رسايل» beside it, the messages are right under it
    const pill = f
      ? `<div class="mj-filter"><span class="mj-fp">${icon('filter')}${tagHtml(f)}<button type="button" class="mj-x" data-act="mj-unfilter" aria-label="${L('اعرض كل الرسايل', 'Show every message', 'اعرض كل الرسائل')}">${icon('close')}</button></span></div>`
      : '';
    // the book or portion is in the tag above the box: the placeholder is one short word, never cut
    const ph = L('رسالة…', 'Message…', 'رسالة…');
    // «جلسة الكتاب» (session.js): pinned under the voice room row, this book's only with the filter on
    // majlis-r3-4: an empty filtered stream says what nobody wrote about yet, in one line
    // majlis-r4-4: «رسايل» (the takeaways above are writing too, so «محدش كتب» read as a contradiction)
    const empty = w ? L(`لسه مفيش رسايل عن الورد ${L.num(w.n)}`, `No messages about portion ${w.n} yet`, `لا رسائل عن الورد ${L.num(w.n)} بعد`) : book ? L(`لسه مفيش رسايل عن ⁨${esc(book.title)}⁩`, `No messages about ⁨${esc(book.title)}⁩ yet`, `لا رسائل عن ⁨${esc(book.title)}⁩ بعد`) : '';
    return `${V.voiceRow ? V.voiceRow() : ''}${A.Sess ? A.Sess.block(f) : ''}${pill}${w && V.takesBlock ? V.takesBlock(book, w) : ''}<section class="card chat">${V.thread('_all', fk, { cls: 'tall', mjDef: f, placeholder: esc(ph), mineEnd: true, empty, emptyIc: 'chat' })}</section>`;
  };
  V.actions['mj-unfilter'] = () => V.go('circle', { seg: 'chat' });

  /* ---------- the one way in ---------- */
  V.openMajlis = (b, ch, mid) => {
    let bid = b && typeof b === 'object' ? b.id : b ? String(b) : '';
    if (bid === '_c' || bid === '_all') bid = '';
    if (bid && D.isPrivate(bid)) return; // a private book has no «المجلس»
    if (A.Use) A.Use.hit('mj.open');
    if (bid && !bookOk(bid)) bid = '';
    let w = '', p = 0;
    if (ch && typeof ch === 'object') {
      w = ch.w || '';
      p = Math.round(+ch.p || 0);
    } else if (typeof ch === 'string') {
      if (/^p:\d+$/.test(ch)) p = +ch.slice(2);
      else if (ch !== 'gen') w = ch;
    }
    const book = bid ? S.books.get(bid) : null;
    if (w && !wirdOf(book, w)) w = ''; // an old chapter channel (hd-…) or a portion gone: the book
    const f = bid ? (w ? { b: bid, w } : { b: bid }) : null;
    const fk = fkOf(f);
    // a message the filter leaves out: the whole stream
    if (mid && f && !V.mjList(fk).some((m) => m.id === mid)) return V.openMajlis(null, null, mid);
    const key = V.threadKey('_all', fk);
    if (f) DRAFT.set(key, p > 0 ? { b: bid, p } : Object.assign({}, f));
    if (mid) V.threadJump('_all', fk, mid);
    PK = null;
    if (A.R && A.R.isOpen && A.R.isOpen()) A.R.close();
    V.go('circle', f ? Object.assign({ seg: 'chat', mb: bid }, w ? { mw: w } : {}) : { seg: 'chat' });
  };
  V.actions.majlis = (a) => V.openMajlis(a.dataset.b, a.dataset.ch, a.dataset.mid);
  // an old way to a book page's chat tab (a link, a sheet drawn by an older page, a test) lands here
  V.routeFix = (route, opts) => {
    if (!/^book-/.test(route) || !opts || opts.tab !== 'talk') return false;
    const id = route.slice(5);
    if (!bookOk(id)) return false;
    V.openMajlis(id, opts.ch);
    return true;
  };
})();
