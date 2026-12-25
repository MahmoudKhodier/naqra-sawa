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
      const w = r.w && wirdOf(S.books.get(r.b), r.w);
      // A planner can remove a portion or reuse its id for different pages. Keep the original start.
      if (+r.from > 0 && (!w || w.from !== +r.from)) return { b: r.b, p: +r.from };
      if (w) return { b: r.b, w: r.w };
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
  // «📖 ⁨title⁩ ‹ الورد ٣» / «… ‹ ص ٤٥» (the title cut short by CSS). n68 idea 28: the chevron points the way the
  // tag reads, from the book on to its portion or page: ‹ in Arabic, › in English. It is set in an LTR box, so the
  // browser never mirrors it (the Arabic pill showed › pointing back at the book).
  const sepHtml = () => `<span class="mj-sep" dir="ltr" aria-hidden="true">${L.isAr() ? '‹' : '›'}</span>`;
  const tagHtml = (r) => {
    const book = S.books.get(r.b);
    if (!book) return '';
    const w = r.w && wirdOf(book, r.w);
    const tail = r.p ? wordP(r.p) : w ? wordW(w) : '';
    return `<span class="mj-bk" aria-hidden="true">📖</span><bdi class="mj-tt">${esc(shortT(book.title))}</bdi>${tail ? `${sepHtml()}<span class="mj-tl">${tail}</span>` : ''}`;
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
    if (w) return { b: t.b, ch: w.id, ref: { b: t.b, w: w.id, from: w.from }, pl: { k: 'w', wid: w.id, from: w.from, to: w.to } };
    return { b: t.b, ch: 'gen', ref: { b: t.b }, pl: { k: 'book' } };
  };
  V.mjWhere = (key) => where(draftOf(key));
  // The words and what goes with them stay on this phone. Each filter has its own box.
  const draftKey = (key) => `mjDraft:${S.me}:${A.P.circle().id}:${key}`;
  V.mjSaveDraft = (key, text = (taOf(key) || {}).value) => {
    if (text == null || /^dm-/.test(key)) return; // «خاص» keeps its own draft (dm.js)
    if (!text) return U.store.del(draftKey(key));
    const re = V.replyTo && V.replyTo.key === key ? V.replyTo.mid : '';
    U.store.set(draftKey(key), { text, re, tag: draftOf(key), men: MEN.get(key) });
  };
  V.mjLoadDraft = (key) => {
    const d = U.store.get(draftKey(key), null);
    if (!d) return '';
    DRAFT.set(key, d.tag);
    if (d.men) MEN.set(key, d.men);
    if (d.re) V.replyTo = { key, mid: d.re };
    return d.text;
  };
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
    U.toast(`<span>${L('اتبعتت بس الفلتر مخبّيها', 'Sent, but hidden by the filter', 'أُرسلت لكن الفلتر يخفيها')}</span><button type="button" class="lnk undo" data-act="mj-unfilter">${L('اعرض الكل', 'Show all', 'اعرض الكل')}</button>`, 'undo');
  };
  // a reply starts with the tag of the message it answers (none: none), not the filter's or the reader's; it can
  // still be changed or taken off
  V.mjReplyTag = (key, m) => {
    if (!m || !/^(?:_all|dm)-/.test(key)) return;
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
        V.mjSaveDraft(st.key); // the words still in the box stay; the reply and the tag it went with don't (notes67 r2)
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
  // the box's tag is the filter's own: the filter pill above the list already says it (climb 52), so the box shows none
  const sameTag = (a, b) => !!(a && b && a.b === b.b && (a.w || '') === (b.w || '') && !a.p && !b.p);
  V.mjCompose = (key, opts) => {
    DEF.set(key, opts.mjDef || null);
    const t = draftOf(key);
    const w = where(t);
    // both always there (the tag's row empty without one) and keyed: a redraw (V.patch) never shifts the box's
    // children, which would move the textarea being typed in (and blur it), nor puts one onto the other
    const top = `<div class="mj-draft" data-key="mjdr-${esc(key)}">${t && !sameTag(t, opts.mjDef) ? `<span class="mj-dp">${tagHtml(t)}<button type="button" class="mj-x" data-act="mj-untag" data-k="${esc(key)}" aria-label="${L('شيل الربط', 'Remove the tag', 'أزل الربط')}">${icon('close')}</button></span>` : ''}</div><div class="mj-pk" data-key="mjpk-${esc(key)}" data-k="${esc(key)}" data-rt-skip></div>`;
    const at = `<button type="button" class="ib mj-at${PK && PK.key === key ? ' on' : ''}" data-act="mj-at" data-k="${esc(key)}" aria-label="${opts.dm ? L('اربط بكتاب', 'Tag a book', 'اربط بكتاب') : L('اذكر حد أو اربط بكتاب', 'Mention someone or tag a book', 'اذكر أحدًا أو اربط بكتاب')}">${icon('at')}</button>`;
    const cam = A.Pics ? A.Pics.button(opts.dm ? '_c' : w.b, w.ch, key) : '';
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
    V.mjSaveDraft(a.dataset.k);
    ASKED.delete(a.dataset.k);
    if (PK && PK.key === a.dataset.k) PK = null;
    V.render();
  };

  /* The picker: above the box, drawn in place (no redraw while typing after «@»). */
  let PK = null; // {key, step: 'books' | 'book', b, all, q, at (where «@» was typed, -1: the tile), pic}
  const boxOf = (key) => document.querySelector(`.mj-comp[data-key="${CSS.escape(key)}"]`);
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
    const dm = PK.key.startsWith('dm-');
    if (PK.step === 'books' || !bookOk(PK.b)) {
      const norm = V._arNorm || ((s) => String(s || '').toLowerCase());
      const q = norm(PK.q || '');
      // notes64 M: the circle's members first (faces + names, never me), then the books; pictures ask a book only
      const ppl = PK.pic || dm ? [] : menWho(PK.q);
      const list = /\s/.test(PK.q || '') ? [] : books().filter((b) => !q || norm(b.title).includes(q) || norm(b.author || '').includes(q));
      const faces = facesHtml(ppl);
      const none = !ppl.length && !list.length ? `<p class="muted mj-pk-none">${PK.pic || dm ? L('مفيش كتاب بالاسم ده', 'No book by that name', 'لا يوجد كتاب بهذا الاسم') : L('مفيش حد ولا كتاب بالاسم ده', 'Nobody and no book by that name', 'لا أحد ولا كتاب بهذا الاسم')}</p>` : '';
      return `<div class="mj-pk-in" role="dialog" aria-label="${PK.pic || dm ? L('اربط بكتاب', 'Tag a book', 'اربط بكتاب') : L('اذكر حد أو اربط بكتاب', 'Mention someone or tag a book', 'اذكر أحدًا أو اربط بكتاب')}">
        <header><b>${dm ? L('اربط بكتاب', 'Tag a book', 'اربط بكتاب') : PK.pic ? L('الصور دي عن أنهي كتاب؟', 'Which book are these pictures about?', 'عن أي كتاب هذه الصور؟') : L('اذكر حد أو اربط بكتاب', 'Mention someone or tag a book', 'اذكر أحدًا أو اربط بكتاب')}</b>${x}</header>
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
    const ppl = PK.direct && !PK.pic && !dm ? menWho('') : [];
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
    V.mjSaveDraft(key);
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
    const f = ta && ta.matches && ta.matches('.mj-comp textarea') && ta.form;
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
      if (e.key === 'Escape' && e.target.closest && e.target.closest('.mj-comp')) {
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
      if (e.target.matches && e.target.matches('.mj-comp textarea') && PK.step === 'books' && PK.at >= 0) {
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
    if (e.target.closest('.mj-pk, .mj-at, [data-act="mj-pic"]') || e.target.closest(`.mj-comp[data-key="${CSS.escape(PK.key)}"] textarea`)) return;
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
    V.mjSaveDraft(key);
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
  /* notes67 UI climb area 5 r1-1: a portion's «الخلاصات» above its stream (the cards of V.takesBlock, v-books.js) is
     one edged row with the lip, «✧ الخلاصات ٢ • ص ١٣–١٦ ›», with «عدّل خلاصتي / اكتب خلاصتك» as a small pill at its
     end; a tap opens the same cards in place under it and a second tap folds them. Open or folded lives on this page
     only (TAKES, never saved): every portion's row starts folded, so the stream and its box show on the first screen. */
  const TAKES = new Set(); // '<book>|<portion>' opened
  const takesRow = (b, w) => {
    const takes = [...S.notes.values()].filter((n) => n.b === b.id && n.kind === 'take' && n.wid === w.id).sort((x, y) => String(x.at).localeCompare(String(y.at)));
    const myTake = takes.find((n) => n.by === S.me);
    const k = `${b.id}|${w.id}`;
    const open = TAKES.has(k);
    const id = `mjt-${b.id}-${w.id}`;
    const pages = `${L('ص', 'p.')} ${L.num(w.from)}–${L.num(w.to)}`;
    const write = D.canWrite() ? `<button type="button" class="btn sm ghost mjt-w" data-act="write-take" data-b="${esc(b.id)}" data-w="${esc(w.id)}" ${myTake ? `data-nid="${esc(myTake.id)}"` : ''}>${myTake ? L('عدّل خلاصتي', 'Edit mine') : L('اكتب خلاصتك', 'Write yours')}</button>` : '';
    const body = !open ? '' : takes.length ? `<div class="take-list" id="${esc(id)}">${takes.map((n) => V.noteCard(n, { noWird: true })).join('')}</div>` : `<p class="muted sm" id="${esc(id)}">${L('لسه مفيش خلاصات', 'No takeaways yet', 'لا خلاصات بعد')}</p>`;
    return `<section class="takes mj-takes${open ? ' open' : ''}" data-key="mjt-${esc(k)}"><div class="mjt-row"><button type="button" class="mjt-go" data-act="mj-takes" data-k="${esc(k)}" aria-expanded="${open}"${open ? ` aria-controls="${esc(id)}"` : ''}>${icon('sparkle', 'mjt-ic')}<b class="mjt-t">${L('الخلاصات', 'Takeaways', 'الخلاصات')}</b>${takes.length ? `<span class="mjt-n">${L.num(takes.length)}</span>` : ''}<span class="mjt-sep" aria-hidden="true">•</span><small class="mjt-p">${pages}</small>${icon('fwd', 'flip-rtl mjt-ch')}</button>${write}</div>${body}</section>`;
  };
  V.actions['mj-takes'] = (a) => {
    const k = a.dataset.k;
    if (TAKES.has(k)) TAKES.delete(k);
    else TAKES.add(k);
    V.render();
  };
  // A search belongs only to the open view. Leave the underlying lists and unread totals alone.
  let searching = null, query = '';
  V.mjSearchButton = () => {
    const open = searching === V.state.opts;
    const label = open ? L('اقفل البحث', 'Close search', 'أغلق البحث') : L('دوّر في المجلس', 'Search Majlis', 'ابحث في المجلس');
    return `<button type="button" class="ib round mj-search" data-act="mj-search" aria-expanded="${open}" aria-label="${label}">${icon(open ? 'close' : 'search')}</button>`;
  };
  V.actions['mj-search'] = () => {
    searching = searching === V.state.opts ? null : V.state.opts;
    query = '';
    V.render();
    if (searching) document.getElementById('mj-q').focus();
  };
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'mj-q') return;
    query = e.target.value;
    V.render();
  });
  // notes67 UI climb area 5 r3-5: a book or portion filter applies only to «المجلس» («خاص» opens its own list,
  // dm.js drops the filter), so while one is on its pill takes the switch row's place, the search tile at its end;
  // its ✕ (the whole stream) brings the switch back
  V.mjFilterOn = (opts) => !!filterOf(opts);
  V.majlisSeg = (opts = {}, how = {}) => {
    const f = filterOf(opts);
    const fk = fkOf(f);
    const book = f && S.books.get(f.b);
    const w = f && f.w ? wirdOf(book, f.w) : null;
    // the chip alone (notes-r5-3): no «٨ رسايل» beside it, the messages are right under it
    const chip = f
      ? `<div class="mj-filter"><span class="mj-fp">${icon('filter')}${tagHtml(f)}<button type="button" class="mj-x" data-act="mj-unfilter" aria-label="${L('اعرض كل الرسايل', 'Show every message', 'اعرض كل الرسائل')}">${icon('close')}</button></span></div>`
      : '';
    const pill = chip && how.row ? `<div class="dm-pills mj-frow">${chip}${V.mjSearchButton()}</div>` : chip;
    // the book or portion is in the tag above the box: the placeholder is one short word, never cut. notes67 UI climb
    // area 5 r1-8: while the box holds the filter's own tag (its pill hidden above the box) the placeholder says it,
    // «رسالة عن ⁨title⁩…» / «رسالة عن الورد ٤…»; a tag taken off or changed, or no filter: «رسالة…»
    const key = V.threadKey('_all', fk);
    const boxTag = DRAFT.has(key) ? DRAFT.get(key) : f;
    const about = f && sameTag(boxTag, f) ? (w ? L(`الورد ${L.num(w.n)}`, `portion ${w.n}`, `الورد ${L.num(w.n)}`) : `⁨${shortT(book.title)}⁩`) : '';
    const ph = about ? L(`رسالة عن ${about}…`, `Message about ${about}…`, `رسالة عن ${about}…`) : L('رسالة…', 'Message…', 'رسالة…');
    // «جلسة الكتاب» (session.js): pinned under the voice room row, this book's only with the filter on
    // The filter already names the book or portion. Use the thread's default «لسه مفيش رسايل» for a book.
    const search = searching === opts ? V._arNorm(query) : '';
    const bar = searching === opts ? V.filterBar({ cls: 'news-bar', q: V.fbarQ({ id: 'mj-q', value: query, ph: L('دوّر في المجلس', 'Search Majlis', 'ابحث في المجلس') }) }) : '';
    // notes67 UI climb area 5 r3-6: an empty stream shows my own character (the chick for a member with none), not a
    // grey icon, and one line naming what nobody talked about yet: the portion, the book; the whole circle keeps its
    // «لسه مفيش رسايل». A search that finds nothing keeps its icon.
    const empty = search ? L('مفيش رسايل بالكلام ده', 'No matching messages', 'لا رسائل مطابقة')
      : w ? L(`لسه محدش اتكلم عن الورد ${L.num(w.n)}`, `No one has talked about portion ${w.n} yet`, `لم يتكلّم أحد عن الورد ${L.num(w.n)} بعد`)
      : f ? L('لسه محدش اتكلم عن الكتاب ده', 'No one has talked about this book yet', 'لم يتكلّم أحد عن هذا الكتاب بعد') : '';
    const emptyArt = search ? '' : `<span class="mj-eav" aria-hidden="true">${A.Play && A.Play.mascot ? A.Play.mascot(S.me, 'mj-empty') : D.avatar(S.me, 'lg')}</span>`;
    const row = pill && how.row; // r3-5: in the switch row's place, at the top
    return `${row ? pill : ''}${bar}${V.voiceRow ? V.voiceRow() : ''}${A.Sess ? A.Sess.block(f) : ''}${row ? '' : pill}${w ? takesRow(book, w) : ''}<section class="card chat" data-key="mj-chat">${V.thread('_all', fk, { cls: 'tall', mjDef: f, placeholder: esc(ph), mineEnd: true, empty, emptyIc: 'chat', emptyArt, emptyAct: f && !search ? V.mjStartBtn(key) : '', search })}</section>`;
  };
  V.actions['mj-unfilter'] = () => V.go('circle', { seg: 'chat' });
  /* n68 idea 25: an empty book or portion stream: «ابدأ الكلام» under «لسه محدش اتكلم…» puts the box's tag back on the
     filter's book or portion (a page of it stays) and opens the box */
  V.mjStartBtn = (key) => (D.canWrite() ? `<button type="button" class="btn mj-start" data-act="mj-start" data-k="${esc(key)}">${icon('chat')}<span>${L('ابدأ الكلام', 'Start the talk', 'ابدأ الحديث')}</span></button>` : '');
  V.actions['mj-start'] = (a) => {
    const key = a.dataset.k;
    const f = filterOf(V.state.opts);
    const cur = draftOf(key);
    if (f && !sameTag(cur, f) && !(cur && cur.p && cur.b === f.b)) DRAFT.set(key, Object.assign({}, f));
    V.render();
    const ta = taOf(key);
    if (ta) ta.focus();
  };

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

  /* ---------- n68 ideas 20 and 26 ---------- */
  /* 20: every message shows a small quiet ⋯ (its menu: reply, react, …), with a mouse too (it used to wait for the
     pointer there). 26: each member's name over their messages in their own colour (D.color), made readable on the
     bubble. Both per phone (U.store `msgMore`, `nameCol`), on by default, drawn by classes on <html> (majlis.css), so
     «خاص» follows and a change needs no redraw. ⋯ off: it shows under the mouse, or on a phone once the message is
     touched; names off: in ink, as before. */
  const lookOn = (k) => U.store.get(k, true) !== false;
  const applyLook = () => {
    const h = document.documentElement.classList;
    h.toggle('mm-hide', !lookOn('msgMore'));
    h.toggle('nc-off', !lookOn('nameCol'));
  };
  applyLook();
  document.addEventListener('click', (e) => {
    if (!document.documentElement.classList.contains('mm-hide') || !e.target.closest) return;
    const msg = e.target.closest('.msgs .msg');
    for (const x of document.querySelectorAll('.msg.mm-sel')) if (x !== msg) x.classList.remove('mm-sel');
    if (msg && !e.target.closest('button, a, [data-act], input, textarea, audio, video')) msg.classList.add('mm-sel');
  });
  const baseExtra = V.extraSettings;
  V.extraSettings = () =>
    (baseExtra ? baseExtra() : '') +
    (S.members.has(S.me)
      ? `<div class="set-row" id="set-mjmore-row"><span>${icon('more')}<span>${L('⋯ على كل رسالة', '⋯ on every message', '⋯ على كل رسالة')}<small class="muted">${L('تفتح قايمة الرسالة: رد، تفاعل…', 'Opens its menu: reply, react…', 'تفتح قائمة الرسالة: رد، تفاعل…')}</small></span></span><label class="switch"><input type="checkbox" id="set-mjmore" ${lookOn('msgMore') ? 'checked' : ''}><i></i></label></div>` +
        `<div class="set-row" id="set-mjcol-row"><span>${icon('palette')}<span>${L('أسامي ملونة في المجلس', 'Coloured names in the Majlis', 'أسماء ملوّنة في المجلس')}<small class="muted">${L('اسم كل واحد بلونه', 'Each name in its member’s colour', 'اسم كل عضو بلونه')}</small></span></span><label class="switch"><input type="checkbox" id="set-mjcol" ${lookOn('nameCol') ? 'checked' : ''}><i></i></label></div>`
      : '');
  document.addEventListener('change', (e) => {
    const k = e.target.id === 'set-mjmore' ? 'msgMore' : e.target.id === 'set-mjcol' ? 'nameCol' : '';
    if (!k) return;
    U.store.set(k, e.target.checked);
    applyLook();
  });
  // a member's colour as two inks for their name: moved toward black (light) or white (dark) only as far as it takes
  // to read at 4.5:1 on the others' bubble (#ece7dd light, #313744 dark); `--nc` / `--nc-d` on the name
  const rgbOf = (h) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(String(h || '').trim());
    if (!m) return null;
    const v = parseInt(m[1], 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  };
  const lumOf = (c) => {
    const f = (x) => ((x /= 255) <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  };
  const ratioOf = (a, b) => {
    const x = lumOf(a), y = lumOf(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  const hexOf = (c) => '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  const readable = (c, bg, to) => {
    for (let i = 0; i <= 20; i++) {
      const x = c.map((v, j) => Math.round(v + ((to[j] - v) * i) / 20));
      if (ratioOf(x, bg) >= 4.5) return hexOf(x);
    }
    return hexOf(to);
  };
  const NC = new Map();
  V.nameInk = (uid) => {
    const col = D.color(uid);
    if (!NC.has(col)) {
      const c = rgbOf(col);
      NC.set(col, c ? `--nc:${readable(c, [0xec, 0xe7, 0xdd], [0, 0, 0])};--nc-d:${readable(c, [0x31, 0x37, 0x44], [255, 255, 255])}` : '');
    }
    return NC.get(col);
  };
  V._nameInk = { readable, ratioOf, rgbOf };

  /* ---------- Swipe-to-reply (shared between «المجلس» and «خاص») ---------- */
  const SW_EXCLUDE = 'button, a, input, textarea, select, [data-act], [data-rx], .vn-seek, .pgrid';
  const SW_THRESH = 48;
  const SW_MAX = 56;
  const SW_ICON = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/></svg>';
  const swHandlers = [];
  let sw = null, swAt = 0, swMsg = null;

  V.bindSwipeReply = (handler) => {
    swHandlers.push(handler);
  };

  const swCleanup = (s, spring) => {
    if (!s) return;
    s.msg.classList.remove('swiping');
    if (s.locked && spring) {
      s.bub.classList.add('sw-spring');
      s.bub.style.transform = '';
      if (s.pill) s.pill.classList.add('out');
      const bub = s.bub, pill = s.pill;
      setTimeout(() => {
        bub.classList.remove('sw-spring');
        if (pill) pill.remove();
      }, 240);
    } else {
      s.bub.style.transform = '';
      if (s.pill) s.pill.remove();
    }
  };

  document.addEventListener('pointerdown', (e) => {
    if (sw || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    if (!e.target || !e.target.closest || e.target.closest(SW_EXCLUDE)) return;
    const msg = e.target.closest('.msgs .msg[data-mid]');
    if (!msg || msg.classList.contains('locked') || msg.classList.contains('dm-del') || msg.classList.contains('dm-pend')) return;
    const bub = msg.querySelector(':scope > .bub');
    if (!bub) return;
    try {
      if (window.getSelection && String(window.getSelection()).trim()) return;
    } catch (er) {}
    let hit = null, ctx = null;
    for (const h of swHandlers) {
      ctx = h.match(msg);
      if (ctx) {
        hit = h;
        break;
      }
    }
    if (!hit) return;
    const dir = msg.classList.contains('me-end') ? -1 : msg.closest('.me-sides') ? 1 : getComputedStyle(msg).direction === 'rtl' ? -1 : 1;
    sw = { hit, ctx, msg, bub, pid: e.pointerId, x0: e.clientX, y0: e.clientY, dir, locked: false, fired: false, pill: null };
  });

  document.addEventListener('pointermove', (e) => {
    if (!sw || e.pointerId !== sw.pid) return;
    const dx = e.clientX - sw.x0;
    const dy = e.clientY - sw.y0;
    if (!sw.locked) {
      if (Math.hypot(dx, dy) < 10) return;
      if (Math.abs(dy) > Math.abs(dx) * 0.9) {
        sw = null;
        return;
      }
      if (dx * sw.dir <= 0) {
        if (Math.abs(dx) > 14) sw = null;
        return;
      }
      try {
        if (window.getSelection && String(window.getSelection()).trim()) {
          sw = null;
          return;
        }
      } catch (er) {}
      sw.locked = true;
      sw.msg.classList.add('swiping');
      sw.bub.classList.remove('sw-spring');
      const pill = document.createElement('span');
      pill.className = 'sw-reply ' + (sw.dir > 0 ? 'sw-l' : 'sw-r');
      pill.setAttribute('aria-hidden', 'true');
      pill.innerHTML = SW_ICON;
      sw.msg.appendChild(pill);
      sw.pill = pill;
    }
    const raw = Math.max(0, dx * sw.dir);
    const shift = raw <= SW_THRESH ? raw : SW_THRESH + Math.min(SW_MAX - SW_THRESH, (raw - SW_THRESH) * 0.25);
    sw.bub.style.transform = `translateX(${(sw.dir * shift).toFixed(1)}px)`;
    const p = Math.min(1, raw / SW_THRESH);
    if (sw.pill) sw.pill.style.setProperty('--swp', p.toFixed(2));
    if (raw >= SW_THRESH && !sw.fired) {
      sw.fired = true;
      if (sw.pill) sw.pill.classList.add('ready');
      if (U.buzz) U.buzz(12);
    } else if (raw < SW_THRESH - 6 && sw.fired) {
      sw.fired = false;
      if (sw.pill) sw.pill.classList.remove('ready');
    }
  });

  const swEnd = (e) => {
    if (!sw || e.pointerId !== sw.pid) return;
    const s = sw;
    sw = null;
    swCleanup(s, true);
    if (s.locked) {
      swAt = Date.now();
      swMsg = s.msg;
    }
    if (e.type === 'pointerup' && s.locked && s.fired) {
      s.hit.onReply(s.msg, s.ctx);
    }
  };
  document.addEventListener('pointerup', swEnd);
  document.addEventListener('pointercancel', swEnd);
  document.addEventListener(
    'click',
    (e) => {
      if (swMsg && Date.now() - swAt < 120 && e.target && swMsg.contains(e.target) && !(e.target.closest && e.target.closest('button, a, [data-act]'))) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true
  );

  // Majlis / Circle chat swipe-to-reply
  V.bindSwipeReply({
    match: (msg) => {
      if (!D.canWrite()) return null;
      const box = msg.closest('.msgs[id^="msgs-"]');
      if (!box) return null;
      const m = S.msgs.find((x) => x.id === msg.dataset.mid);
      if (!m) return null;
      return { m, key: box.id.slice(5) };
    },
    onReply: (_msg, { m, key }) => {
      V.replyTo = { key, mid: m.id };
      if (V.mjReplyTag) V.mjReplyTag(key, m);
      V.mjSaveDraft(key);
      V.render();
      setTimeout(() => {
        const t = document.getElementById('in-' + key);
        if (t) t.focus();
      }, 50);
    },
  });
})();
