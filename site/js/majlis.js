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
    // a muted book's unread messages don't hold it back (notes63 B5-1: they never come to the phone either)
    if (last && last.at !== toPhone && !unreadIn(loud(list))) {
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
  // unread messages: all of «المجلس» (one total, without the muted books', notes63 B5-1), or a book's / a portion's
  V.mjUnread = (f) => {
    const ff = f && bookOk(f.b) ? f : null;
    const list = V.mjList(fkOf(ff));
    return unreadIn(ff ? list : loud(list));
  };

  /* ---------- «اسكت رسايل الكتاب ده» (notes63 B5-1) ----------
     My switch per circle book, in my private doc: priv.mjMute = {<book>: 1 | 0} (1 = muted; 0 = on though I don't
     read it; no key = the default: quiet when I don't read the book, G.reads). A quiet book's messages don't light the
     badge (the total, V.mjUnread()) and don't come as «المجلس» lines on the Android app: device_inbox reads the same
     doc with the same rule (20261212040000_mj_mute.sql). Answers to my messages still count and still come (msgreply);
     the book's own count (its filter, the book page's «💬 المجلس N») stays. A key is kept only when it differs from
     the default, so joining or leaving a book moves an untouched one with it. Older apps ignore the key. */
  const muteOf = (bid) => {
    const m = S.priv && S.priv.mjMute;
    const v = m && typeof m === 'object' ? m[bid] : undefined;
    return v === 1 || v === true ? 1 : v === 0 || v === false ? 0 : null;
  };
  V.mjMuted = (bid) => {
    if (!bookOk(bid)) return false;
    const v = muteOf(bid);
    return v != null ? !!v : !G.reads(S.books.get(bid));
  };
  // the messages that light the badge: none of a muted book's, except answers to mine
  const loud = (list) => {
    const quiet = new Map();
    let mine = null;
    return list.filter((m) => {
      const r = V.mjRef(m);
      const b = r && r.b;
      if (!b) return true;
      if (!quiet.has(b)) quiet.set(b, V.mjMuted(b));
      if (!quiet.get(b)) return true;
      mine = mine || new Set(S.msgs.filter((x) => x.by === S.me).map((x) => x.id));
      return !!(m.re && mine.has(m.re));
    });
  };
  V.mjMuteSet = async (bid, mute) => {
    const b = S.books.get(bid);
    if (!b || !bookOk(bid) || !D.canWrite()) return;
    const v = mute === !G.reads(b) ? null : mute ? 1 : 0;
    try {
      await D.privUpdate((cur) => {
        const m = Object.assign({}, cur.mjMute);
        if (v == null) delete m[bid];
        else m[bid] = v;
        return Object.assign(cur, { mjMute: m });
      });
    } catch (e) {
      return; // D.privUpdate said it wasn't saved
    }
    const t = esc(b.title);
    U.toast(mute
      ? L(`رسايل ⁨${t}⁩ مش هتنوّر الجرس ولا هتوصلك إشعار. الردود عليك هتوصل.`, `Messages about ⁨${t}⁩ won't light the badge or notify you. Replies to you still will.`, `لن تُضيء رسائل ⁨${t}⁩ الجرس ولن يصلك إشعار بها. الردود عليك ستصل.`)
      : L(`رسايل ⁨${t}⁩ رجعت ✓`, `Messages about ⁨${t}⁩ are back on ✓`, `عادت رسائل ⁨${t}⁩ ✓`));
    V.render();
  };
  // the switch's words: «اسكت…» / «رجّع…», and why it is quiet when nobody turned it off (I don't read the book)
  const muteWords = (bid) => {
    const on = V.mjMuted(bid);
    return {
      on,
      ic: on ? 'bell' : 'bellOff',
      t: on ? L('رجّع رسايل الكتاب ده', 'Unmute this book’s messages', 'أعِد رسائل هذا الكتاب') : L('اسكت رسايل الكتاب ده', 'Mute this book’s messages', 'أسكِت رسائل هذا الكتاب'),
      why: on && muteOf(bid) == null ? L('ساكتة عشان مش بتقراه', 'Quiet because you don’t read it', 'صامتة لأنك لا تقرؤه') : '',
    };
  };
  V.mjMuteBtn = (bid) => {
    if (!bookOk(bid) || !D.canWrite()) return '';
    const w = muteWords(bid);
    return `<button type="button" class="pill ghost mj-mute${w.on ? ' on' : ''}" data-act="mj-mute" data-b="${esc(bid)}">${icon(w.ic)}<span>${w.t}</span></button>${w.why ? `<small class="mj-why">${w.why}</small>` : ''}`;
  };
  // the book's ⋯ (v-books.js)
  V.mjMuteItem = (bid) => {
    if (!bookOk(bid) || !D.canWrite()) return null;
    const w = muteWords(bid);
    return { ic: w.ic, cls: 'bkm-mute', t: w.t + (w.why ? ` <small>${w.why}</small>` : ''), fn: () => V.mjMuteSet(bid, !w.on) };
  };
  V.actions['mj-mute'] = (a) => V.mjMuteSet(a.dataset.b, !V.mjMuted(a.dataset.b));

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
    const at = `<button type="button" class="ib mj-at${PK && PK.key === key ? ' on' : ''}" data-act="mj-at" data-k="${esc(key)}" aria-label="${L('اربط الرسالة بكتاب أو ورد أو صفحة', 'Tag a book, portion or page', 'اربط الرسالة بكتاب أو ورد أو صفحة')}">${icon('at')}</button>`;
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
  const row = (attrs, inner, cls = '') => `<button type="button" class="mj-pk-r${cls}" ${attrs}>${inner}</button>`;
  const pkHtml = () => {
    if (!PK) return '';
    const x = `<button type="button" class="ib sm mj-pk-x" data-act="mj-pk-close" aria-label="${L('اقفل', 'Close', 'أغلق')}">${icon('close')}</button>`;
    if (PK.step === 'books' || !bookOk(PK.b)) {
      const norm = V._arNorm || ((s) => String(s || '').toLowerCase());
      const q = norm(PK.q || '');
      const list = books().filter((b) => !q || norm(b.title).includes(q) || norm(b.author || '').includes(q));
      return `<div class="mj-pk-in" role="dialog" aria-label="${L('اربط بكتاب', 'Tag a book', 'اربط بكتاب')}">
        <header><b>${PK.pic ? L('الصور دي عن أنهي كتاب؟', 'Which book are these pictures about?', 'عن أي كتاب هذه الصور؟') : L('اربط رسالتك بكتاب', 'Tag your message with a book', 'اربط رسالتك بكتاب')}</b>${x}</header>
        <div class="mj-pk-l">${list.length ? list.map((b) => row(`data-act="mj-pk-b" data-b="${esc(b.id)}"`, `${V.cover(b, 'xs')}<span class="mj-pk-t" dir="auto">${esc(b.title)}</span>${icon('fwd', 'flip-rtl mj-pk-go')}`)).join('') : `<p class="muted mj-pk-none">${L('مفيش كتاب بالاسم ده', 'No book by that name', 'لا يوجد كتاب بهذا الاسم')}</p>`}</div>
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
    const off = !PK.pic && sameTag(draftOf(PK.key), DEF.get(PK.key)) ? row(`data-act="mj-untag" data-k="${esc(PK.key)}"`, `<span class="mj-pk-ic" aria-hidden="true">${icon('close')}</span><span class="mj-pk-t">${L('من غير ربط', 'No tag', 'بلا ربط')}</span>`) : '';
    return `<div class="mj-pk-in" role="dialog" aria-label="${esc(book.title)}">
      <header><button type="button" class="ib sm mj-pk-back" data-act="mj-pk-back" aria-label="${L('الكتب', 'Books', 'الكتب')}">${icon('back', 'flip')}</button><b dir="auto">${esc(book.title)}</b>${x}</header>
      <div class="mj-pk-l">
        ${off}${row(`data-act="mj-pk-pick" data-b="${esc(book.id)}"`, `<span class="mj-pk-ic" aria-hidden="true">📖</span><span class="mj-pk-t">${L('الكتاب كله', 'The whole book', 'الكتاب كله')}</span>`)}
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
    }
    for (const b of document.querySelectorAll('.mj-at[data-k]')) b.classList.toggle('on', !!PK && PK.key === b.dataset.k);
  };
  const openPk = (key, o = {}) => {
    PK = Object.assign({ key, step: 'books', b: '', all: false, q: '', at: -1, pic: false }, o);
    // a book already tagged: straight to its portions and pages
    const t = draftOf(key);
    if (o.step == null && PK.at < 0 && t) Object.assign(PK, { step: 'book', b: t.b });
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
    const m = /^@[^\s@]*/.exec(v.slice(PK.at));
    if (!m) return;
    let a = PK.at, z = PK.at + m[0].length;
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
  V.actions['mj-pk-back'] = () => PK && (Object.assign(PK, { step: 'books', b: '', all: false }), paint());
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
    const m = /(^|\s)@([^\s@]*)$/.exec(ta.value.slice(0, caret));
    if (m) {
      const at = caret - m[2].length - 1;
      if (!PK || PK.key !== key || PK.at !== at) PK = { key, step: 'books', b: '', all: false, q: m[2], at, pic: false };
      else PK.q = m[2];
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
      ? `<div class="mj-filter"><span class="mj-fp">${icon('filter')}${tagHtml(f)}<button type="button" class="mj-x" data-act="mj-unfilter" aria-label="${L('اعرض كل الرسايل', 'Show every message', 'اعرض كل الرسائل')}">${icon('close')}</button></span>${V.mjMuteBtn(f.b)}</div>`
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
