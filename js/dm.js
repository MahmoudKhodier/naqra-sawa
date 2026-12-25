/* «خاص»: private messages between two members (notes64 package D; data layer P.dm in platform.js, server
   supabase/migrations/20261212064000_dm.sql).

   - Where: two pills «المجلس | خاص» at the top of الحلقة › «المجلس» (V.majlisSeg is wrapped: opts.dm = 'list'
     draws the list instead of the stream). A thread is its own screen, route `dm` ({t: thread id}), under «الحلقة».
     Ways in: «رسالة خاصة» on another member's profile (V.dmBtn, v-circle.js) and in a member's menu.
   - Unread: «خاص» carries my unread count (muted and blocked threads left out); it adds into the «المجلس» segment
     badge and the «الحلقة» tab badge (V.mjUnread() with no filter is wrapped; V.mjUnreadOnly is the majlis alone),
     and «الجديد ليك» gets one line per thread with new messages («رسالة خاصة من ⁨سارة⁩», never the words).
   - Text only (≤ 2000), reply with a quote, delete my own (a tombstone «اتمسحت» both see), day lines, realtime;
     a thread's ⋯ has «اكتم» and «امنع» (a block is never shown to the other person as such).
   - Switches: mine in Settings (profiles.data.dmOff: nobody starts or sends to me; my «خاص» says so), the circle's in
     its details sheet (meta/circle.dmOff; owner/admins). The server enforces both (dm_why).
   - Threads belong to two people (they survive leaving a circle); one whose people no longer share a circle reads,
     with «مابقيتوش في حلقة واحدة» in place of the box.
   - Cache: P.dm.cacheGet/cachePut (IndexedDB per signed-in user; sign-out deletes it). */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V } = A;
  const P = A.P;
  const esc = U.esc;
  const icon = U.icon;
  const MAX = 2000;
  const PAGE = 50;

  const DM = (A.DM = {});
  // thread id → {id, other, nick, last, unread, seen, muted, blocked, why, at}; `stub`: its seen/unread aren't the
  // server's yet (DM.start found it before the list did); `pend`: no thread on the server yet (fix2 #5: the first
  // message makes it; its id is 'new-<their uid>' until then)
  const T = new Map();
  // thread id → {list (oldest first), more, top, cu, loaded, loading, stale, err, fails, retryAt}; top = the seq of the
  // oldest loaded page's first message: «رسايل أقدم» asks before it, and a row from below it that isn't there (a
  // tombstone live or caught up, fix3 #4) waits for that page; cu = where a catch-up cut short goes on from
  const M = new Map();
  const REPLY = new Map(); // thread id → message id being answered
  // DM reactions: msgId → Map(userId → {emoji, deleted, updated_at})
  const RX = new Map();
  /* notes71 B5: `updated_at` is always the server's time, never this phone's clock: a pick shown before the server
     answers keeps the last server time it knew and carries `pend` (a number per pick). While it waits, rows for my own
     reaction from elsewhere (its own echo, mostly) only move that server time on; the answer to the newest pick then
     replaces it (`own`). */
  let rxPick = 0;
  const applyRx = (row, own) => {
    if (!row || !row.message_id || !row.user_id) return false;
    let m = RX.get(row.message_id);
    if (!m) RX.set(row.message_id, (m = new Map()));
    const cur = m.get(row.user_id);
    if (cur && cur.updated_at && row.updated_at && cur.updated_at > row.updated_at) return false;
    if (cur && cur.pend && !own) {
      if (row.updated_at) cur.updated_at = row.updated_at;
      return false;
    }
    m.set(row.user_id, { emoji: row.deleted ? '' : String(row.emoji || ''), deleted: !!row.deleted, updated_at: row.updated_at || '' });
    return true;
  };
  const activeRx = (mid) => {
    const m = RX.get(mid);
    if (!m) return [];
    const out = [];
    for (const [u, r] of m) if (r && !r.deleted && r.emoji) out.push({ u, e: r.emoji });
    return out;
  };
  const findMsg = (mid) => {
    for (const box of M.values()) {
      const m = box.list.find((x) => x.id === mid);
      if (m) return m;
    }
    return null;
  };
  const loadRx = async (ids) => {
    if (!P || !P.dm || !P.dm.reactions || !P.dm.rxAvail || !P.dm.rxAvail()) return;
    const clean = (ids || []).filter((id) => id && !String(id).startsWith('new-'));
    if (!clean.length) return;
    try {
      const rows = await P.dm.reactions(clean);
      let ch = false;
      for (const r of rows) ch = applyRx(r) || ch;
      if (ch) {
        save();
        redraw();
      }
    } catch (e) {}
  };

  /* ---------- DM typing indicator via private broadcast (never writes to DB, never sends draft text) ---------- */
  const TY = { tid: '', ch: null, sentAt: 0, on: false, stopT: 0, peerOn: false, peerT: 0 };
  /* notes71 B2: the words «المجلس» uses (v-books.js typingText): a noun with the friend's name, no gendered verb */
  const typingLabel = (tid) => {
    const nm = `<b>⁨${esc(nameOf(T.get(tid || TY.tid)))}⁩</b>`;
    return `✍️ ${L(`كتابة من ${nm}…`, `${nm} is typing…`, `كتابة من ${nm}…`)}`;
  };
  /* notes71 B7: «ورّي إني بكتب» in Settings beside «الرسايل الخاصة» (per phone, on by default): off = this phone sends
     no typing events; the friend's still show here */
  const tyMine = () => U.store.get('dmTyping', true) !== false;
  const paintDmTyping = () => {
    const el = document.querySelector('.dm-typing[data-dm-ty]');
    if (!el) return;
    const show = !!(TY.peerOn && TY.tid && el.dataset.dmTy === TY.tid);
    el.hidden = !show;
    el.innerHTML = show ? typingLabel(TY.tid) : '';
    const th = el.closest('.dm-thread');
    if (th) th.classList.toggle('ty', show);
  };
  const dmTypeSet = (tid, active) => {
    clearTimeout(TY.stopT);
    TY.stopT = 0;
    if (!TY.ch || !tid || TY.tid !== tid) return;
    if (active && !tyMine()) active = false; // B7: nothing goes out (a «stopped» still does, once, if one went before)
    if (active) {
      const now = Date.now();
      if (!TY.on || now - TY.sentAt >= 2500) {
        TY.on = true;
        TY.sentAt = now;
        TY.ch.send(true);
      }
      TY.stopT = setTimeout(() => dmTypeSet(tid, false), 4500);
    } else if (TY.on) {
      TY.on = false;
      TY.sentAt = 0;
      TY.ch.send(false);
    }
  };
  const syncTyping = (tid) => {
    const t = tid && T.get(tid);
    const want = t && !t.pend && /^[0-9a-f-]{36}$/i.test(t.id) && !closedLine(t) && P && P.dm && P.dm.typing ? t.id : '';
    if (TY.tid === want) return;
    clearTimeout(TY.stopT);
    clearTimeout(TY.peerT);
    if (TY.ch) {
      if (TY.on) TY.ch.send(false);
      TY.ch.close();
    }
    Object.assign(TY, { tid: want, ch: null, sentAt: 0, on: false, stopT: 0, peerOn: false, peerT: 0 });
    paintDmTyping();
    if (!want) return;
    TY.ch = P.dm.typing(want, ({ typing }) => {
      if (TY.tid !== want) return;
      clearTimeout(TY.peerT);
      TY.peerT = 0;
      TY.peerOn = !!typing;
      if (TY.peerOn) {
        TY.peerT = setTimeout(() => {
          if (TY.tid !== want) return;
          TY.peerOn = false;
          paintDmTyping();
        }, 5000);
      }
      paintDmTyping();
    });
  };

  // A first message gets a real thread id only on send. The two people stay the same.
  const draftKey = (t) => `dmDraft:${me()}:${t.other}`;
  const saveDraft = (t, text = (document.getElementById('in-dm-' + dk(t.id)) || {}).value) => {
    if (text) U.store.set(draftKey(t), { text, re: REPLY.get(t.id) });
    else U.store.del(draftKey(t));
  };
  document.addEventListener('input', (e) => {
    if (!e.target.matches || !e.target.matches('[data-dm-send] textarea')) return;
    const tid = e.target.form.dataset.t;
    const t = T.get(tid);
    if (t) saveDraft(t, e.target.value);
    if (e.target.value.trim()) dmTypeSet(tid, true);
    else dmTypeSet(tid, false);
  });
  document.addEventListener('focusout', (e) => {
    if (e.target.matches && e.target.matches('[data-dm-send] textarea')) {
      dmTypeSet(e.target.form && e.target.form.dataset.t, false);
      setTimeout(() => fit(), 60);
    }
  });
  document.addEventListener('focusin', (e) => {
    if (e.target.matches && e.target.matches('[data-dm-send] textarea')) setTimeout(() => fit(), 60);
  });
  document.addEventListener('visibilitychange', () => document.hidden && dmTypeSet(TY.tid, false));
  // listed: this session's dm_list came (the cache's seen/unread may be old: the «جديد» line waits for it)
  const st = { on: false, ready: false, listed: false, gone: false, unsub: null, err: '' };
  // a thread made by its first message keeps its stand-in's element ids (`dmm-…`, `in-dm-…`): the morph keeps the
  // list and the box (and the keyboard up)
  const DK = new Map(); // real thread id → the stand-in id its screen was drawn with
  const dk = (id) => DK.get(id) || id;
  const idOf = (k) => {
    for (const [id, k2] of DK) if (k2 === k) return id;
    return k;
  };
  // words: something that isn't a blank nor invisible (zero-width, bidi marks, BOM, Unicode spaces; fix3 #9: the soft
  // hyphen, U+034F, the Hangul fillers and the braille blank), as the server checks (dm_messages_body, fix2 #9). Every
  // one written as an escape, never raw (\s holds the spaces and U+FEFF)
  const WORDS = /[^\s\u00AD\u034F\u061C\u115F\u1160\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\u2800\u3164\uFFA0]/;
  DM.hasWords = (s) => WORDS.test(String(s || ''));
  const metaOk = (t) => !!t && st.listed && !t.stub;

  const me = () => S.me;
  const avail = () => !!(P && P.dm) && !st.gone && !!S.me;
  DM.on = avail;
  const nameOf = (t) => (t && S.members.has(t.other) ? D.name(t.other) : (t && t.nick) || D.name(t && t.other));
  const nameOfUid = (uid) => nameOf(threadWith(uid) || { other: uid });
  const avatarOf = (uid, size) => {
    if (S.members.has(uid) || !threadWith(uid) || !threadWith(uid).nick) return D.avatar(uid, size);
    const nm = threadWith(uid).nick;
    return `<span class="av av-${size}" style="--c:${esc(D.color(uid))}" title="${esc(nm)}"><span class="av-ch">${esc(Array.from(nm.trim())[0] || '؟')}</span></span>`;
  };
  const bdi0 = (s) => `\u2068${s}\u2069`; // a name between FSI and PDI (unescaped)
  const bdi = (s) => bdi0(esc(s));
  const threadWith = (uid) => [...T.values()].find((t) => t.other === uid) || null;
  const uuid = () => {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    b[6] = (b[6] & 15) | 64;
    b[8] = (b[8] & 63) | 128;
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  };

  /* ---------- state ---------- */
  const fromList = (x) => ({
    id: x.id,
    other: x.other,
    nick: x.nick || '',
    last: x.last || null,
    unread: +x.unread || 0,
    seen: +x.seen_seq || 0,
    muted: !!x.muted,
    blocked: !!x.blocked,
    why: x.why || null,
    at: (x.last && x.last.created_at) || x.last_at || x.created_at || '',
  });
  const counts = (t) => !t.muted && !t.blocked;
  DM.unread = () => {
    let n = 0;
    for (const t of T.values()) if (counts(t)) n += t.unread;
    return n;
  };
  let saveT = 0;
  const save = () => {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      if (!avail()) return;
      const msgs = {};
      const rx = {};
      for (const [id, b] of M) {
        if (b.loaded && !String(id).startsWith('new-')) {
          const slice = b.list.filter((m) => !m.pending).slice(-PAGE);
          msgs[id] = slice;
          for (const m of slice) {
            const rm = RX.get(m.id);
            // a pick still waiting is kept as the server's last answer (B5: no waiting mark survives a restart)
            if (rm && rm.size) rx[m.id] = [...rm].map(([u, r]) => [u, r && r.pend ? r.base : r]).filter(([, r]) => r);
          }
        }
      }
      P.dm.cachePut({ v: 1, me: me(), threads: [...T.values()].filter((t) => !t.pend).map((t) => Object.assign({}, t, { stub: false })), msgs, rx }).catch(() => {});
    }, 800);
  };
  let drawT = 0;
  const redraw = () => {
    clearTimeout(drawT);
    drawT = setTimeout(() => V.render(), 30);
  };
  const refresh = async () => {
    if (!P || !P.dm) return;
    try {
      const list = await P.dm.list();
      const keep = new Map(T);
      T.clear();
      for (const x of list) {
        const t = fromList(x);
        const old = keep.get(t.id);
        // a send of mine on its way keeps its place as the last line
        if (old && old.last && old.last.pending) t.last = old.last;
        T.set(t.id, t);
      }
      // a thread not made yet stays; one the other person made meanwhile (or my first send just made) takes its place.
      // A thread found by DM.start or a first send while this list was on its way stays too (neon r3)
      const pend = [];
      for (const o of keep.values()) {
        if (o.stub && !o.pend && !T.has(o.id)) T.set(o.id, o);
        if (!o.pend) continue;
        const real = [...T.values()].find((t) => t.other === o.other);
        if (real) {
          T.set(o.id, o);
          adopt(o.id, real.id);
        } else {
          T.set(o.id, o);
          pend.push(o);
        }
      }
      // a stand-in's box follows the rules as they are now (fix3 #7: the other person or the circle turned «خاص» off)
      for (const o of pend) {
        try {
          const r = await P.dm.can(o.other);
          o.why = r && r.ok === false && r.why !== 'mineoff' ? r.why : null;
        } catch (e) {}
      }
      st.ready = true;
      st.listed = true;
      st.err = '';
      offSig = sigOf();
      save();
    } catch (e) {
      if (e && e.code === 'dm_missing') st.gone = true;
      else st.err = (e && e.code) || 'unavailable';
    }
    redraw();
  };
  let refT = 0;
  const refreshSoon = () => {
    clearTimeout(refT);
    refT = setTimeout(refresh, 400);
  };
  const byId = (box, id) => box.list.findIndex((m) => m.id === id);
  const sortBox = (box) => box.list.sort((a, b) => (a.pending ? Infinity : +a.seq) - (b.pending ? Infinity : +b.seq) || String(a.created_at).localeCompare(String(b.created_at)));
  // a row from the server (a send's answer, realtime, a catch-up): into its thread's list and its last line.
  // live: 'new' = a realtime row I hadn't seen (counts as unread), 'rt' = a realtime change of one I had; anything else
  // (a catch-up, a send's or a delete's answer) never moves the count: dm_list worked it out already
  // a send whose answer was lost (its words went back into the box) went in after all: the words leave the box and
  // a send again won't make a second bubble (fix2 #4); from merge and from load (fix3 #6)
  function confirmed(row) {
    const un = UNSENT.get(row.thread_id);
    if (!un || un.id !== row.id) return;
    UNSENT.delete(row.thread_id);
    const t = T.get(row.thread_id);
    const draft = t && U.store.get(draftKey(t), null);
    if (draft && draft.text.trim() === un.body) U.store.del(draftKey(t));
    const ta = document.getElementById('in-dm-' + dk(row.thread_id));
    if (ta && ta.value.trim() === un.body) {
      ta.value = '';
      if (V.growTa) V.growTa(ta);
    }
    if (un.re && REPLY.get(row.thread_id) === un.re) REPLY.delete(row.thread_id);
  }
  const topOf = (box) => box.top || +((box.list.find((m) => !m.pending) || {}).seq || 0);
  const merge = (row, live) => {
    if (!row || !row.id || !row.thread_id) return;
    const t = T.get(row.thread_id);
    const box = M.get(row.thread_id);
    let fresh = true, wasDel = false;
    if (box) {
      // upsert by id: one row per message, whatever came first (a pending one, a live one, a retry's)
      const at = [];
      box.list.forEach((m, i) => m.id === row.id && at.push(i));
      if (at.length) {
        fresh = at.every((i) => !!box.list[i].pending);
        wasDel = at.some((i) => !!box.list[i].deleted);
        box.list[at[0]] = row;
        for (const i of at.slice(1).reverse()) box.list.splice(i, 1);
      } else if (!(box.more && +row.seq < topOf(box))) box.list.push(row); // (below the loaded pages: it comes with them)
      sortBox(box);
    }
    confirmed(row);
    if (!t) return refreshSoon();
    if (t.last && t.last.id === row.id) {
      fresh = fresh && !!t.last.pending;
      wasDel = !!t.last.deleted;
    }
    if (!t.last || t.last.pending || +row.seq >= +t.last.seq) {
      t.last = row;
      t.at = row.created_at;
    }
    if (row.sender !== me() && +row.seq > t.seen) {
      if (live === 'new' && fresh && !row.deleted && (!box || byId(box, row.id) >= 0)) t.unread++;
      else if (live && row.deleted && !wasDel) t.unread = Math.max(0, t.unread - 1);
    }
    if (row.sender === me() && +row.seq > t.seen) t.seen = +row.seq; // the server marks my own as read
    save();
  };
  const onRt = (ev) => {
    if (ev.type === 'reconnect' || ev.type === 'subscribed') return catchUp();
    if (!ev.row) return;
    if (ev.table === 'dm_messages') {
      // a message I hadn't seen before (an insert, or a delete of one I never had)
      const t = T.get(ev.row.thread_id);
      const box = M.get(ev.row.thread_id);
      const known = (box && byId(box, ev.row.id) >= 0) || (t && t.last && t.last.id === ev.row.id);
      // at the bottom of this open thread before the redraw: the new one scrolls into view and is read (V.after)
      if (ev.type === 'INSERT' && atEnd(ev.row.thread_id)) pin = ev.row.thread_id;
      merge(ev.row, ev.type === 'INSERT' || !known ? 'new' : 'rt');
    } else if (ev.table === 'dm_reactions') {
      if (applyRx(ev.row)) save();
    } else if (ev.table === 'dm_threads') {
      if (!T.has(ev.row.id)) refreshSoon();
    } else if (ev.table === 'dm_state') {
      const t = T.get(ev.row.thread_id);
      if (!t) return refreshSoon();
      const seen = +ev.row.seen_seq || 0;
      t.muted = !!ev.row.muted;
      t.blocked = !!ev.row.blocked;
      // read on another phone of mine: the count follows (worked out again on the server when it isn't plain)
      if (seen > t.seen) {
        t.seen = seen;
        const box = M.get(t.id);
        if (box && box.loaded && (!box.more || box.list.some((m) => +m.seq <= seen))) t.unread = box.list.filter((m) => m.sender !== me() && !m.deleted && !m.pending && +m.seq > seen).length;
        else refreshSoon();
      }
      save();
    }
    redraw();
  };
  // the newest change a list holds: (updated_at, id)
  const cursorOf = (box) => {
    if (box.cu) return box.cu; // a catch-up cut short goes on from where it stopped (live rows may be newer)
    let c = null;
    for (const m of box.list) if (!m.pending && m.updated_at && (!c || m.updated_at > c.at || (m.updated_at === c.at && m.id > c.id))) c = { at: m.updated_at, id: m.id };
    return c;
  };
  // a thread made by its first message (or found made by the other person): what was drawn under the stand-in id
  // moves to the real one (its list, the box's draft marks, the screen shown)
  function adopt(from, to) {
    if (!from || from === to || !T.has(from)) return;
    const p = T.get(from);
    T.delete(from);
    if (!T.has(to)) T.set(to, Object.assign({}, p, { id: to, pend: false, stub: true }));
    DK.set(to, dk(from));
    const a = M.get(from), b = M.get(to);
    M.delete(from);
    if (a) {
      for (const m of a.list) m.thread_id = to;
      if (b) {
        for (const m of a.list) if (byId(b, m.id) < 0) b.list.push(m);
        sortBox(b);
      } else M.set(to, Object.assign(a, { stale: true, loaded: true })); // its history (theirs, if they wrote first)
    }
    for (const map of [UNSENT, REPLY, MARK]) {
      // an empty «جديد» mark (the stand-in had nothing new) isn't carried: the thread's own first unread is taken
      // once the server's seen comes (fix3 #8)
      if (map.has(from) && !map.has(to) && !(map === MARK && !map.get(from))) map.set(to, map.get(from));
      map.delete(from);
    }
    if (V.state && V.state.route === 'dm' && V.state.opts && V.state.opts.t === from) V.state.opts.t = to;
    redraw();
  }
  // after a reconnect: every change since the newest one each list held before anything new came in (taken before
  // refresh(): a live row meanwhile can't move it past what was missed), page after page strictly after (updated_at,
  // id) (a full page of one timestamp never stalls). A list loaded empty that has messages now loads its newest page.
  // A failed load tries again at once; a catch-up that fails part way marks that list stale (its newest page loads
  // when shown) and tries again later.
  let cuT = 0, cuFails = 0;
  const catchUp = async () => {
    clearTimeout(cuT);
    const from = new Map();
    for (const [id, box] of M) {
      box.retryAt = 0;
      box.fails = 0;
      if (box.loaded && !box.stale && !String(id).startsWith('new-')) from.set(id, cursorOf(box));
      else box.cu = null;
    }
    await refresh();
    let failed = !!st.err, more = false;
    for (const [id, c] of from) {
      const box = M.get(id), t = T.get(id);
      if (!box || !t) continue;
      if (!c) {
        if (t.last) {
          await load(id);
          if (box.err) failed = true;
        }
        continue;
      }
      let cur = c, end = false;
      try {
        for (let i = 0; i < 200; i++) {
          const rows = await P.dm.since(id, cur.at, cur.id);
          for (const r of rows) merge(r, false);
          if (rows.length < P.dm.SINCE) {
            end = true;
            break;
          }
          const l = rows[rows.length - 1];
          cur = { at: l.updated_at, id: l.id };
        }
        // 200 full pages: the next catch-up goes on from here (fix3 #4), never stops silently
        box.cu = end ? null : cur;
        if (!end) more = true;
        loadRx(box.list.filter((m) => !m.pending).map((m) => m.id));
      } catch (e) {
        failed = true;
        box.stale = true;
        box.cu = null;
      }
    }
    if (failed) {
      cuFails++;
      cuT = setTimeout(catchUp, Math.min(60e3, 5000 * 2 ** (cuFails - 1)));
    } else {
      cuFails = 0;
      if (more) cuT = setTimeout(catchUp, 1000);
    }
    redraw();
  };
  let cuSoonT = 0;
  const catchUpSoon = () => {
    clearTimeout(cuSoonT);
    cuSoonT = setTimeout(catchUp, 400);
  };
  const boot = async () => {
    if (st.on || !P || !P.dm || !S.me) return;
    st.on = true;
    try {
      const c = await P.dm.cacheGet();
      if (c && c.v === 1 && c.me === S.me && !T.size) {
        for (const t of c.threads || []) T.set(t.id, t);
        for (const [id, list] of Object.entries(c.msgs || {})) M.set(id, { list, more: list.length >= PAGE, top: list.length ? +list[0].seq : 0, loaded: true, stale: true });
        for (const [mid, entries] of Object.entries(c.rx || {})) {
          const mp = new Map();
          for (const [u, r] of entries || []) mp.set(u, r);
          if (mp.size) RX.set(mid, mp);
        }
        st.ready = true;
        redraw();
      }
    } catch (e) {}
    await refresh();
    if (st.gone) return;
    st.unsub = P.dm.subscribe(onRt);
    window.addEventListener('online', () => catchUp());
    // back in the app: the list and every loaded thread's messages (fix3 #5)
    document.addEventListener('visibilitychange', () => !document.hidden && catchUpSoon());
    openAsked();
  };
  // a thread's messages: the newest page (the cache shows meanwhile), or older ones before the first shown
  // A failed load never loops (fix2 #2): it waits 2 s, 4 s, … up to a minute before the screen asks again; a reconnect,
  // opening the thread again or «جرّب تاني» asks at once. `err` = the last try failed (the screen says so when it has
  // nothing to show).
  const load = async (id, older) => {
    if (String(id).startsWith('new-')) return; // not on the server yet
    let box = M.get(id);
    if (!box) M.set(id, (box = { list: [], more: false, loaded: false }));
    if (box.loading) return;
    box.loading = true;
    try {
      const top = topOf(box);
      const rows = await P.dm.msgs(id, older && top ? { before: top, limit: PAGE } : { limit: PAGE });
      const ids = new Set(rows.map((r) => r.id));
      if (older) {
        // the page before the oldest loaded one (never before a stray tombstone); a row there already gives way to it
        box.list = rows.concat(box.list.filter((m) => !ids.has(m.id)));
        box.more = rows.length >= PAGE;
        if (rows.length) box.top = +rows[0].seq;
      } else {
        // a send still waiting whose message the page holds already went in: no second «بتتبعت…» (fix3 #6)
        const pend = box.list.filter((m) => m.pending && !ids.has(m.id));
        // the newest page replaces the cached one; older pages already drawn stay, and so does a row that came in
        // after the page was read (a send's answer, a live one)
        const oldest = rows.length ? +rows[0].seq : Infinity;
        const newest = rows.length ? +rows[rows.length - 1].seq : 0;
        // (a list never loaded has no older pages: what came live while its first page was on its way is newer or in it)
        const kept = box.stale || !box.loaded ? [] : box.list.filter((m) => !m.pending && +m.seq < oldest);
        const later = box.list.filter((m) => !m.pending && +m.seq > newest && !ids.has(m.id));
        box.list = kept.concat(rows, later, pend);
        box.more = kept.length ? box.more : rows.length >= PAGE;
        box.top = kept.length && box.top ? Math.min(box.top, oldest) : rows.length ? oldest : 0;
        box.stale = false;
        const t = T.get(id);
        for (const r of rows) {
          confirmed(r);
          if (t && t.last && t.last.pending && t.last.id === r.id) t.last = r;
        }
      }
      box.loaded = true;
      box.err = false;
      box.fails = 0;
      box.retryAt = 0;
      sortBox(box);
      save();
      loadRx(rows.map((r) => r.id));
    } catch (e) {
      if (older) U.toast(L('محتاج إنترنت', 'You need a connection', 'تحتاج إلى اتصال'), 'warn');
      else {
        box.err = true;
        box.fails = (box.fails || 0) + 1;
        const wait = Math.min(60e3, 2000 * 2 ** (box.fails - 1));
        box.retryAt = Date.now() + wait;
        clearTimeout(box.rt);
        box.rt = setTimeout(redraw, wait + 50);
      }
    }
    box.loading = false;
    redraw();
  };
  const needsLoad = (t, box) => !t.pend && (!box || ((!box.loaded || box.stale) && !box.loading && !(box.retryAt > Date.now())));

  /* ---------- opening ---------- */
  DM.open = (id) => {
    if (A.R && A.R.isOpen && A.R.isOpen()) A.R.close();
    V.go('dm', { t: id });
    A.Pics.sweepMine().catch(() => {});
  };
  const errText = (e, uid) => {
    const nm = bdi(nameOfUid(uid));
    switch (e && e.code) {
      case 'dm_off': return L(`الرسايل الخاصة مقفولة عند ${nm}`, `${nm} has private messages off`, `الرسائل الخاصة مغلقة عند ${nm}`);
      case 'dm_mineoff': return L('إنت قافل الرسايل الخاصة', 'Your private messages are off', 'رسائلك الخاصة مغلقة');
      case 'dm_closed': return L('الرسايل الخاصة مقفولة في الحلقة', 'Private messages are off in this circle', 'الرسائل الخاصة مغلقة في الحلقة');
      case 'dm_apart': return L('مابقيتوش في حلقة واحدة', 'You’re no longer in a circle together', 'لم تعودا في حلقة واحدة');
      case 'dm_iblocked': return L(`إنت مانع ${nm}`, `You blocked ${nm}`, `أنت تمنع ${nm}`);
      case 'dm_refused': return L('مش هتقدر تبعت هنا دلوقتي', 'You can’t send here right now', 'لا يمكنك الإرسال هنا الآن');
      case 'dm_rate': return L('استنى شوية وابعت تاني', 'Wait a little, then send again', 'انتظر قليلًا ثم أرسل مجددًا');
      // pictures and voice (n68 xq): my own «خاص» space, the day's 30, or an upload Storage refused
      case 'dm_space': return A.Pics.dmFull();
      case 'dm_day': return A.Pics.dayFull();
      case 'denied': return A.Pics.dmDenied();
      default: return L('ماتبعتتش. اتأكد من النت', 'Not sent. Check your connection', 'لم تُرسل. تحقّق من الاتصال');
    }
  };
  DM.start = async (uid) => {
    if (!avail() || !uid || uid === me()) return;
    const t = threadWith(uid);
    if (t) return DM.open(t.id);
    try {
      const row = await P.dm.open(uid);
      if (!row) return;
      if (threadWith(uid)) return DM.open(threadWith(uid).id); // the list brought it meanwhile
      if (!row.id) {
        // none yet (fix2 #5): a stand-in; the first message makes the thread on the server
        const id = 'new-' + uid;
        T.set(id, { id, other: uid, nick: '', last: null, unread: 0, seen: 0, muted: false, blocked: false, why: null, at: '', pend: true });
        M.set(id, { list: [], more: false, loaded: true });
        return DM.open(id);
      }
      // a thread that was there already (another phone, before the list came) has its history: the screen loads it;
      // its seen comes with the list (fix2 #6: the «جديد» line and the first scroll wait for it)
      T.set(row.id, { id: row.id, other: uid, nick: '', last: null, unread: 0, seen: 0, muted: false, blocked: false, why: null, at: row.last_at || '', stub: true });
      DM.open(row.id);
      refresh();
    } catch (e) {
      U.toast(e && e.code === 'unavailable' ? L('محتاج إنترنت', 'You need a connection', 'تحتاج إلى اتصال') : errText(e, uid), 'warn');
    }
  };
  // a thread asked for by a tapped notification (web push `?dm=`, the Android line): once the list is there
  let asked = '';
  try {
    const q = new URLSearchParams(location.search).get('dm');
    if (q && /^[0-9a-f-]{36}$/i.test(q)) {
      asked = q;
      history.replaceState(history.state, '', location.pathname + location.hash);
    }
  } catch (e) {}
  DM.openThread = async (id) => {
    if (!id) return;
    for (let i = 0; i < 60 && !(st.ready || st.gone); i++) await new Promise((ok) => setTimeout(ok, 250));
    if (!T.has(id)) await refresh();
    if (T.has(id)) DM.open(id);
  };
  const openAsked = () => {
    if (!asked) return;
    const id = asked;
    asked = '';
    DM.openThread(id);
  };

  /* ---------- badges ---------- */
  const mjBase = V.mjUnread;
  V.mjUnreadOnly = mjBase;
  if (mjBase) V.mjUnread = (f) => mjBase(f) + (f ? 0 : avail() ? DM.unread() : 0);

  /* ---------- «المجلس | خاص» ---------- */
  const baseSeg = V.majlisSeg;
  const num = (n) => L.num(Math.min(n, 99));
  const pills = (dm) => {
    const mj = mjBase ? mjBase() : 0;
    const n = DM.unread();
    return `<div class="dm-pills"><div class="dm-tabs" role="tablist" aria-label="${L('المجلس والرسايل الخاصة', 'Majlis and private messages', 'المجلس والرسائل الخاصة')}">
      <button type="button" role="tab" aria-selected="${!dm}" class="dm-pill${dm ? '' : ' on'}" data-act="dm-seg" data-dm="">${L('المجلس', 'Majlis', 'المجلس')}${dm && mj ? `<i class="dm-n">${num(mj)}</i>` : ''}</button>
      <button type="button" role="tab" aria-selected="${dm}" class="dm-pill${dm ? ' on' : ''}" data-act="dm-seg" data-dm="list">${icon('lock')}${L('خاص', 'Private', 'خاص')}${n ? `<i class="dm-n">${num(n)}</i>` : ''}</button>
    </div>${dm ? '' : V.mjSearchButton()}</div>`;
  };
  if (baseSeg) {
    V.majlisSeg = (opts = {}) => {
      // notes67 UI climb area 5 r3-5: a book or portion filter (only ever on «المجلس», not «خاص») puts its pill in this row's
      // place, the search tile at its end; its ✕ brings the row back (majlis.js)
      const row = !opts.dm && V.mjFilterOn && V.mjFilterOn(opts);
      if (!avail()) return row ? baseSeg(opts, { row: true }) : `<div class="dm-pills">${V.mjSearchButton()}</div>` + baseSeg(opts);
      if (!st.on) setTimeout(boot, 0);
      return opts.dm ? pills(true) + listHtml() : row ? baseSeg(opts, { row: true }) : pills(false) + baseSeg(opts);
    };
  }
  V.actions['dm-seg'] = (a) => V.go('circle', a.dataset.dm ? { seg: 'chat', dm: 'list' } : { seg: 'chat' });

  const myOff = () => !!(S.members.get(S.me) || {}).dmOff;
  const circleOff = () => !!(S.circle || {}).dmOff;
  // A tag about a book not in the open circle (the two of us share more than one) can't be measured against my
  // reach here: it stays shut until that circle is open. A book removed from this circle has no reach left to keep.
  // A reply to a shut message is shut too, as in «المجلس» (notes67 bug climb).
  const elsewhere = (r) => !!(r && r.b && (+r.p > 0 || r.w) && !S.books.has(r.b) && !(S.gone && S.gone.has(r.b)));
  const lockOf = (m, depth = 0) => {
    if (!m || m.deleted || m.sender === me() || !V.noSpoil || !V.noSpoil()) return '';
    if (m.ref) {
      if (elsewhere(m.ref)) return L('تبان لما تفتح الحلقة بتاعة الكتاب ده', 'Opens in that book’s circle', 'تظهر حين تفتح حلقة هذا الكتاب');
      const l = V.mjLock({ by: m.sender, ref: m.ref });
      if (l) return l;
    }
    if (!m.re || depth >= 8) return '';
    const box = M.get(m.thread_id);
    const re = box && box.list.find((x) => x.id === m.re);
    return re && re !== m ? lockOf(re, depth + 1) : '';
  };
  const preview = (m) => lockOf(m) ? L('🔒 من غير حرق', '🔒 No spoilers', '🔒 بلا حرق') : String(m.body || '').replace(/\s+/g, ' ');
  const lastLine = (t) => {
    // dm_list's `last` doesn't say what it answers: the thread's loaded copy does (a reply to a locked message stays shut)
    const box = t.last && M.get(t.id);
    // a deleted last message: dm_list's word wins over a cached copy from before (notes67 bug climb r3); a thread
    // with no last message yet (a stub) never reads it (r4)
    const m = (box && !t.last.deleted && box.list.find((x) => x.id === t.last.id)) || t.last;
    if (!m) return `<span class="dm-last muted">${L('لسه مفيش رسايل', 'No messages yet', 'لا رسائل بعد')}</span>`;
    const words = m.deleted ? L('اتمسحت', 'Deleted', 'حُذفت') : preview(m).slice(0, 120);
    const mine = m.sender === me() ? `${L('إنت', 'You', 'أنت')}: ` : '';
    return `<span class="dm-last${m.deleted ? ' gone' : ''}" dir="auto">${mine}${esc(words)}</span>`;
  };
  function listHtml() {
    // a stand-in left with nothing sent is no row (fix3 #7: it stays in T, so its screen and the back trail still work)
    const rows = [...T.values()].filter((t) => !t.pend || t.last).sort((a, b) => String(b.at).localeCompare(String(a.at)));
    const note = myOff()
      ? `<p class="dm-note card sect">${icon('lock')}<span>${L('إنت قافل الرسايل الخاصة', 'Your private messages are off', 'رسائلك الخاصة مغلقة')}</span><button type="button" class="lnk" data-act="dm-settings">${L('افتحها', 'Turn on', 'افتحها')}</button></p>`
      : circleOff()
      ? `<p class="dm-note card sect">${icon('lock')}<span>${L('الرسايل الخاصة مقفولة في الحلقة دي', 'Private messages are off in this circle', 'الرسائل الخاصة مغلقة في هذه الحلقة')}</span></p>`
      : '';
    const body = rows.length
      ? `<div class="dm-rows">${rows
          .map((t) => {
            const n = counts(t) ? t.unread : 0;
            const tags = `${t.muted ? `<span class="dm-tag" title="${L('مكتومة', 'Muted', 'مكتومة')}">${icon('bell')}</span>` : ''}${t.blocked ? `<span class="dm-tag" title="${L('ممنوع', 'Blocked', 'ممنوع')}">${icon('hand')}</span>` : ''}`;
            return `<button type="button" class="dm-row${n ? ' unread' : ''}" data-act="dm-open" data-t="${esc(t.id)}">${avatarOf(t.other, 'md')}<span class="dm-rt"><b><bdi>${esc(nameOf(t))}</bdi>${tags}</b>${lastLine(t)}</span><span class="dm-meta">${t.at ? `<small>${L.ago(t.at)}</small>` : ''}${n ? `<i class="dm-n">${num(n)}</i>` : ''}</span></button>`;
          })
          .join('')}</div>`
      : st.ready || st.err
      ? `<p class="dm-empty card sect">${icon('lock')}<span>${L('بينكم بس، حتى المشرفين مش بيشوفوها.', 'Just between you two. Even admins can’t see them.', 'بينكما فقط، حتى المشرفون لا يرونها.')}</span></p>`
      : `<p class="dm-empty card sect muted">${L('ثانية…', 'One moment…', 'لحظة…')}</p>`;
    const canNew = !myOff() && !circleOff();
    // each person an edged tile with the lip (the owner's taste: tappable rows are objects, not hairline rows)
    return `<section class="dm-list">${note}${body}</section>${canNew ? `<div class="dm-new-w"><button type="button" class="btn ghost dm-new" data-act="dm-new">${icon('plus')}${L('رسالة جديدة', 'New message', 'رسالة جديدة')}</button></div>` : ''}`;
  }
  V.actions['dm-open'] = (a) => DM.open(a.dataset.t);
  V.actions['dm-settings'] = () => V.go('settings', { g: 'notifications' });
  // the circle's members, not me, not those who turned theirs off
  V.actions['dm-new'] = () => {
    if (myOff()) return U.toast(errText({ code: 'dm_mineoff' }), 'warn');
    if (circleOff()) return U.toast(errText({ code: 'dm_closed' }), 'warn');
    const ids = D.memberIds().filter((u) => u !== S.me && !(S.members.get(u) || {}).dmOff);
    if (!ids.length) return U.toast(L('مفيش حد تبعتله هنا', 'There’s nobody to write to here', 'لا أحد تراسله هنا'));
    V.menu(
      ids.map((u) => ({ ic: 'user', cls: 'dm-pick', v: u, t: `<bdi>${esc(D.name(u))}</bdi>`, fn: () => DM.start(u) })),
      L('رسالة خاصة لمين؟', 'Private message to…', 'رسالة خاصة إلى من؟'),
    );
  };

  /* ---------- the thread ---------- */
  V.addRoute('dm', 'circle');
  const dayLine = (k) => {
    const d = U.diffDays(k, U.today());
    if (d === 0) return L('النهارده', 'Today', 'اليوم');
    if (d === 1) return L('امبارح', 'Yesterday', 'أمس');
    if (d > 1 && d < 7) return L.weekdayLong(k);
    return k.slice(0, 4) === U.today().slice(0, 4) ? L.day(k) : `${L.day(k)} ${L.num(+k.slice(0, 4), { useGrouping: false })}`;
  };
  const MARK = new Map(); // thread id → the first unread message when the thread opened (the «جديد» line)
  const closedLine = (t) => {
    const nm = bdi(nameOf(t));
    // a stand-in (no dm_list row) knows the other person's own switch at once; the rest from dm_can (refresh)
    const why = myOff() ? 'mineoff' : t.blocked ? 'iblocked' : t.pend && (S.members.get(t.other) || {}).dmOff ? 'off' : t.why;
    if (!why) return '';
    const act =
      why === 'mineoff'
        ? `<button type="button" class="lnk" data-act="dm-settings">${L('افتحها', 'Turn on', 'افتحها')}</button>`
        : why === 'iblocked'
        ? `<button type="button" class="lnk" data-act="dm-block" data-t="${esc(t.id)}" data-on="">${L('شيل المنع', 'Unblock', 'ألغِ المنع')}</button>`
        : '';
    const words =
      { apart: L('مابقيتوش في حلقة واحدة', 'You’re no longer in a circle together', 'لم تعودا في حلقة واحدة'), closed: L('الرسايل الخاصة مقفولة في الحلقة', 'Private messages are off in this circle', 'الرسائل الخاصة مغلقة في الحلقة'), off: L(`الرسايل الخاصة مقفولة عند ${nm}`, `${nm} has private messages off`, `الرسائل الخاصة مغلقة عند ${nm}`), mineoff: L('إنت قافل الرسايل الخاصة', 'Your private messages are off', 'رسائلك الخاصة مغلقة'), iblocked: L(`إنت مانع ${nm}`, `You blocked ${nm}`, `أنت تمنع ${nm}`) }[why] || '';
    return words ? `<p class="dm-closed">${icon('lock')}<span>${words}</span>${act}</p>` : '';
  };
  // Only private rows supply these attachments. Never put them in S.msgs or S.pics (circle feeds, exports).
  const openMedia = (mid) => {
    if (V.state.route !== 'dm') return null;
    const box = M.get(idOf(V.state.opts.t));
    const m = box && box.list.find((x) => x.id === mid);
    return m && !m.deleted && !lockOf(m) ? m : null;
  };
  const pictures = (m) => m.media.pics.map((x, i) => ({
    id: String(i + 1), dm: true, b: '_c', by: m.sender, at: m.created_at,
    path: x.path, th: x.th, w: x.w, h: x.h, cap: x.cap, bg: x.bg,
  }));
  DM.openPicture = (mid, id) => {
    const m = openMedia(mid);
    if (m && m.media && m.media.pics) A.Pics.view(pictures(m), +id - 1);
  };
  const audio = (m) => m && m.media && m.media.aud && { id: m.id, sender: m.sender, aud: m.media.aud };
  DM.audio = (mid) => audio(openMedia(mid));
  const bubble = (m) => {
    const media = m.media;
    if (media && media.aud) return A.Voice.bubble(audio(m), true);
    const pics = media && media.pics ? A.Pics.gridBubble({ id: m.id, b: '_c' }, '', pictures(m)) : '';
    return pics + (pics && media.pt ? '' : `<p dir="auto">${esc(m.body)}</p>`);
  };
  const mediaPaths = (v) => v.aud ? [v.aud.p] : v.pics.flatMap((x) => [x.path, x.th]);

  const quote = (m) => (m.deleted ? L('اتمسحت', 'Deleted', 'حُذفت') : preview(m).slice(0, 90));
  V.screens.dm = (opts = {}) => {
    const t = T.get(opts.t) || T.get(idOf(opts.t)); // a stand-in id in the back trail: the thread it became (fix3 #7)
    if (!avail()) return `<div class="dm-page">${V.empty(L('الرسايل الخاصة مش متاحة دلوقتي', 'Private messages aren’t available right now', 'الرسائل الخاصة غير متاحة الآن'), '')}</div>`;
    if (!st.on) setTimeout(boot, 0);
    const back = `<button class="back" data-act="dm-back">${icon('back', 'flip')}<span>${L('خاص', 'Private', 'خاص')}</span></button>`;
    if (!t) return `<div class="dm-page"><header class="dm-top">${back}</header>${st.ready ? V.empty(L('المحادثة دي مش موجودة', 'This conversation isn’t here', 'هذه المحادثة غير موجودة'), '') : `<p class="dm-empty muted">${L('ثانية…', 'One moment…', 'لحظة…')}</p>`}</div>`;
    let box = M.get(t.id);
    if (needsLoad(t, box)) setTimeout(() => load(t.id), 0);
    box = box || { list: [], more: false, loaded: false };
    const key = esc(dk(t.id));
    const nm = nameOf(t);
    const member = S.members.has(t.other);
    const who = `${avatarOf(t.other, 'sm')}<b><bdi>${esc(nm)}</bdi></b>`;
    // the «جديد» line: taken once when the thread opens (the first unread from the other person), never from a cached
    // list still waiting for the server's (it has no new ones yet), nor before the server's seen is known
    if (!MARK.has(t.id) && box.loaded && !box.stale && metaOk(t)) {
      const first = box.list.find((m) => m.sender !== me() && !m.deleted && !m.pending && +m.seq > t.seen);
      MARK.set(t.id, first ? first.id : '');
    }
    const mark = MARK.get(t.id) || '';
    const rows = [];
    let lastBy = null, lastT = '', lastDay = '';
    const ids = new Map(box.list.map((m) => [m.id, m]));
    for (const m of box.list) {
      const dk = U.isoKey(m.created_at) || '';
      let cont = m.sender === lastBy && new Date(m.created_at) - new Date(lastT) < 5 * 60e3;
      if (dk !== lastDay) {
        rows.push(`<div class="day-line" role="separator"><span>${dayLine(dk)}</span></div>`);
        lastDay = dk;
        cont = false;
      }
      if (m.id === mark) {
        rows.push(`<div class="new-line" role="separator"><span>${L('جديد', 'New', 'جديد')}</span></div>`);
        cont = false;
      }
      lastBy = m.sender;
      lastT = m.created_at;
      const mine = m.sender === me();
      const re = m.re ? ids.get(m.re) : null;
      const lock = lockOf(m);
      const tag = !m.deleted && m.ref ? V.mjTagPill(m) : '';
      const more = !lock && !m.pending && !m.deleted ? `<button class="ib sm msg-more" data-act="dm-msg" data-t="${esc(t.id)}" data-mid="${esc(m.id)}" aria-label="${L('اختيارات', 'Options', 'خيارات')}">${icon('more')}</button>` : '';
      const time = `<small>${m.pending ? L('بتتبعت…', 'Sending…', 'تُرسَل…') : L.ago(m.created_at)}</small>`;
      const hasRx = !lock && !m.deleted && !m.pending && activeRx(m.id).length > 0;
      rows.push(`<div class="msg${lock ? ' locked' : ''}${mine ? ' mine me-end' : ''}${cont ? ' cont' : ''}${m.deleted ? ' dm-del' : ''}${m.pending ? ' dm-pend' : ''}" data-mid="${esc(m.id)}">
        ${mine ? '' : cont ? '<span class="av-sp"></span>' : avatarOf(m.sender, 'sm')}
        <div class="bub">${more}${cont ? tag : `<header${mine ? ' class="me-h"' : ''}>${time}${tag}</header>`}
          ${lock ? `<p class="mj-lock">${icon('lock')}<span>${lock}</span></p>` : m.deleted
            ? `<p class="dm-gone">${icon('trash')}<span>${L('اتمسحت', 'Deleted', 'حُذفت')}</span></p>`
            : `${re ? `<button type="button" class="re" dir="auto" data-act="dm-jump" data-mid="${esc(re.id)}"><b><bdi>${esc(re.sender === me() ? L('إنت', 'You', 'أنت') : nm)}</bdi></b> ${esc(quote(re))}</button>` : ''}${bubble(m)}${hasRx && V.rxPill ? `<div class="reacts">${V.rxPill('dm', m.id, { cls: 'sm' })}</div>` : ''}`}
        </div></div>`);
    }
    const draft = !document.getElementById('in-dm-' + key) && U.store.get(draftKey(t), null);
    if (draft && draft.re) REPLY.set(t.id, draft.re);
    const replyTo = REPLY.has(t.id) ? ids.get(REPLY.get(t.id)) : null;
    const closed = closedLine(t);
    const older = box.more ? `<div class="dm-older-w"><button type="button" class="btn ghost sm dm-older" data-act="dm-older" data-t="${esc(t.id)}">${L('رسايل أقدم', 'Older messages', 'رسائل أقدم')}</button></div>` : '';
    const empty = !rows.length
      ? box.loaded
        ? `<div class="empty sm"><span class="th-eic">${icon('lock')}</span><p>${L('بينكم بس، حتى المشرفين مش بيشوفوها.', 'Just between you two. Even admins can’t see them.', 'بينكما فقط، حتى المشرفون لا يرونها.')}</p></div>`
        : box.err
        ? `<div class="empty sm"><p class="muted">${L('محتاج إنترنت', 'You need a connection', 'تحتاج إلى اتصال')}</p><button type="button" class="btn ghost sm dm-retry" data-act="dm-retry" data-t="${esc(t.id)}">${icon('refresh')}${L('جرّب تاني', 'Try again', 'حاول مجددًا')}</button></div>`
        : `<div class="empty sm"><p class="muted">${L('ثانية…', 'One moment…', 'لحظة…')}</p></div>`
      : '';
    const mj = V.mjCompose('dm-' + key, { dm: true });
    const composer = closed
      ? closed
      : `<form class="composer dm-comp mj-comp" data-key="dm-${key}" data-b="_c" data-ch="gen" data-dm-send data-t="${esc(t.id)}">
        ${replyTo ? `<div class="replying">${icon('chat')}<span dir="auto">${L('رد على', 'Replying to', 'ردًا على')} <b><bdi>${esc(replyTo.sender === me() ? L('رسالتك', 'your message', 'رسالتك') : nm)}</bdi></b>: ${esc(quote(replyTo).slice(0, 60))}</span><button type="button" class="ib sm" data-act="dm-unreply" data-t="${esc(t.id)}" aria-label="${L('إلغاء', 'Cancel')}">${icon('close')}</button></div>` : ''}
        ${mj.top}${A.Pics.tray('_c', 'gen', 'dm-' + key)}${mj.tools}${A.Voice.tile('_c', 'gen', 'dm-' + key)}
        <textarea id="in-dm-${key}" rows="1" dir="auto" maxlength="${MAX}" placeholder="${esc(L(`رسالة لـ${bdi0(nm)}…`, `Message ${bdi0(nm)}…`, `رسالة إلى ${bdi0(nm)}…`))}">${draft ? esc(draft.text) : ''}</textarea>
        <button class="btn icon-only" aria-label="${L('ابعت', 'Send', 'أرسل')}">${icon('send', 'flip-rtl')}</button></form>`;
    const peerTyping = !!(TY.peerOn && TY.tid === t.id && !closed);
    return `<div class="dm-page">
      <header class="dm-top">${back}${member ? `<button type="button" class="dm-who" data-act="dm-profile" data-uid="${esc(t.other)}">${who}</button>` : `<span class="dm-who">${who}</span>`}${t.pend ? '' : `<button type="button" class="ib round dm-more" data-act="dm-more" data-t="${esc(t.id)}" aria-label="${L('اختيارات', 'Options', 'خيارات')}">${icon('more')}</button>`}</header>
      <section class="card chat dm-chat"><div class="thread tall me-sides dm-thread${peerTyping ? ' ty' : ''}">
        <div class="msgs" id="dmm-${key}" data-keep-scroll>${older}${rows.join('') || empty}</div>
        <div class="th-float"><p class="typing dm-typing" data-dm-ty="${esc(t.id)}" aria-live="polite"${peerTyping ? '' : ' hidden'}>${peerTyping ? typingLabel(t.id) : ''}</p></div>
        ${composer}
      </div></section>
    </div>`;
  };
  V.actions['dm-back'] = () => V.go('circle', { seg: 'chat', dm: 'list' });
  V.actions['dm-profile'] = (a) => V.go('me', { uid: a.dataset.uid });
  V.actions['dm-older'] = async (a) => {
    const box = document.getElementById('dmm-' + dk(a.dataset.t));
    const h0 = box ? box.scrollHeight - box.scrollTop : 0;
    await load(a.dataset.t, true);
    V.render();
    const b2 = document.getElementById('dmm-' + dk(a.dataset.t));
    if (b2) b2.scrollTop = b2.scrollHeight - h0;
  };
  V.actions['dm-retry'] = (a) => {
    const box = M.get(a.dataset.t);
    if (box) (box.retryAt = 0), (box.fails = 0);
    load(a.dataset.t);
  };
  V.actions['dm-unreply'] = (a) => {
    REPLY.delete(a.dataset.t);
    saveDraft(T.get(a.dataset.t));
    V.render();
  };
  V.actions['dm-jump'] = (a) => {
    const el = document.querySelector(`.dm-thread .msg[data-mid="${CSS.escape(a.dataset.mid)}"]`);
    if (!el) return U.toast(L('الرسالة دي مش ظاهرة هنا', 'That message isn’t shown here', 'هذه الرسالة غير ظاهرة هنا'));
    const box = el.closest('.msgs');
    box.scrollTo({ top: Math.max(0, el.offsetTop - box.clientHeight / 3), behavior: 'smooth' });
    el.classList.add('flash-m');
    setTimeout(() => el.classList.remove('flash-m'), 2400);
  };
  const startReply = (t, m) => {
    if (!t || !m || m.deleted || closedLine(t)) return;
    REPLY.set(t.id, m.id);
    saveDraft(t);
    V.mjReplyTag('dm-' + dk(t.id), m);
    V.render();
    setTimeout(() => {
      const ta = document.getElementById('in-dm-' + dk(t.id));
      if (ta) ta.focus();
    }, 30);
  };
  V.actions['dm-msg'] = (a) => {
    const box = M.get(a.dataset.t);
    const m = box && box.list.find((x) => x.id === a.dataset.mid);
    const t = T.get(a.dataset.t);
    if (!m || !t) return;
    const anchor = document.querySelector(`.dm-thread .msg[data-mid="${CSS.escape(m.id)}"] .bub`) || a;
    const rxOk = !m.deleted && !m.pending && !lockOf(m) && P && P.dm && P.dm.rxAvail && P.dm.rxAvail() && V.rxPick && V.RX;
    const quick = !!(rxOk && m.sender !== me() && !closedLine(t));
    const mineE = quick && V.rxMine ? V.rxMine('dm', m.id) : '';
    const names = quick && V.rxName ? V.rxName() : {};
    const head = quick
      ? {
          html: `<div class="mq-rx dm-mq-rx" role="group" aria-label="${L('تفاعل', 'React', 'تفاعل')}">${V.RX.slice(0, 6)
            .map((e) => `<button type="button" class="mq-e${mineE === e ? ' on' : ''}" data-h="${e}" aria-label="${esc(names[e] || e)}" aria-pressed="${mineE === e}">${e}</button>`)
            .join('')}<button type="button" class="mq-e mq-more" data-h="+" aria-label="${L('المزيد من التفاعلات', 'More reactions', 'المزيد من التفاعلات')}">${icon('plus')}</button></div>`,
          fn: (e) => {
            if (e === '+') return setTimeout(() => V.rxOpen && V.rxOpen(anchor, 'dm', m.id, { expand: true }), 220);
            const r = anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
            V.rxPick('dm', m.id, e === mineE ? '' : e, r && r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null);
          },
        }
      : null;
    const items = [];
    if (!m.deleted && !closedLine(t))
      items.push({ ic: 'chat', t: L('رد', 'Reply'), fn: () => startReply(t, m) });
    if (rxOk && V.rxOpen && (quick || activeRx(m.id).length > 0))
      items.push({ ic: 'heart', t: quick ? L('كل التفاعلات', 'All reactions', 'كل التفاعلات') : L('مين اتفاعل', 'Who reacted', 'من تفاعل'), fn: () => setTimeout(() => V.rxOpen(anchor, 'dm', m.id), 250) });
    if (!m.deleted && m.body) items.push({ ic: 'copy', t: L('انسخ', 'Copy', 'انسخ'), fn: () => navigator.clipboard && navigator.clipboard.writeText(m.body).then(() => U.toast(L('اتنسخت', 'Copied', 'نُسخت')), () => {}) });
    if (m.sender === me() && !m.deleted)
      items.push({ ic: 'trash', danger: true, cls: 'dm-del-b', t: L('امسحها', 'Delete', 'احذفها'), fn: async () => {
        if (!(await V.confirm(L('هتتمسح عند الاتنين.', 'It goes for both of you.', 'ستُحذف لدى الطرفين.'), L('امسحها', 'Delete', 'احذفها'), true))) return;
        try {
          merge(await P.dm.del(m.id), false);
          if (m.media) {
            const paths = mediaPaths(m.media);
            A.Pics.forget(paths).catch(() => {});
            P.pics.remove(paths).catch(() => {}); // a failed cleanup is retried by the sender's own sweep
          }
          redraw();
        } catch (e) {
          U.toast(L('ماتمسحتش. اتأكد من النت', 'Not deleted. Check your connection', 'لم تُحذف. تحقّق من الاتصال'), 'warn');
        }
      } });
    const first = (m.media && m.media.aud && A.Voice ? A.Voice.standIn() : preview(m)).split('\n').find((x) => x.trim()) || '';
    const senderName = m.sender === me() ? L('إنت', 'You', 'أنت') : nameOf(t);
    const title = `${avatarOf(m.sender, 'sm')}<span class="msh-t"><bdi class="msh-n">${esc(senderName)}</bdi><small class="msh-q" dir="auto">${esc(first.trim().slice(0, 140))}</small></span>`;
    if (items.length || head) V.menu(items, title, 'msg-sheet', '', head);
  };
  const setMine = async (t, o, ok) => {
    try {
      const row = await P.dm.mark(t.id, o);
      const cur = T.get(t.id) || t; // refresh() may have put a new object in T meanwhile (fix2 #8)
      if (row) {
        cur.muted = !!row.muted;
        cur.blocked = !!row.blocked;
      }
      save();
      redraw();
      if (ok) U.toast(ok);
      if ('blocked' in o) refreshSoon();
    } catch (e) {
      U.toast(L('ماتعملش. اتأكد من النت', 'Didn’t work. Check your connection', 'لم يتم. تحقّق من الاتصال'), 'warn');
    }
  };
  V.actions['dm-block'] = async (a) => {
    const t = T.get(a.dataset.t);
    if (!t) return;
    const on = !!a.dataset.on;
    const nm = bdi(nameOf(t));
    if (on && !(await V.confirm(L(`مش هيوصلك رسايل من ${nm}.`, `You won’t get messages from ${nm}.`, `لن تصلك رسائل من ${nm}.`), L('امنع', 'Block', 'امنع'), true))) return;
    setMine(t, { blocked: on }, on ? L(`منعت ${nm}`, `${nm} blocked`, `منعتَ ${nm}`) : L('اتشال المنع', 'Unblocked', 'أُلغي المنع'));
  };
  V.actions['dm-more'] = (a) => {
    const t = T.get(a.dataset.t);
    if (!t) return;
    const nm = bdi(nameOf(t));
    V.menu([
      { ic: 'bell', cls: 'dm-mute', t: t.muted ? L('شيل الكتم', 'Unmute', 'ألغِ الكتم') : L('اكتم', 'Mute', 'اكتم'), fn: () => setMine(t, { muted: !t.muted }, t.muted ? L('اتشال الكتم', 'Unmuted', 'أُلغي الكتم') : L('اتكتمت: مفيش إشعارات منها', 'Muted: no notifications from it', 'كُتمت: لا إشعارات منها')) },
      { ic: 'hand', cls: 'dm-block', danger: !t.blocked, t: t.blocked ? L(`شيل المنع عن ${nm}`, `Unblock ${nm}`, `ألغِ منع ${nm}`) : L(`امنع ${nm}`, `Block ${nm}`, `امنع ${nm}`), fn: () => V.actions['dm-block']({ dataset: { t: t.id, on: t.blocked ? '' : '1' } }) },
    ]);
  };
  // sending: shown at once («بتتبعت…»), the server's row takes its place; a failure puts the words back in the box.
  // The path is known even for a first message. Only dm_send creates the thread and admits the files.
  async function sendMedia(key, text, items, voice) {
    const id = idOf(key.slice(3)), t = T.get(id);
    if (!t || closedLine(t)) return false;
    dmTypeSet(id, false);
    const mid = uuid(), re = REPLY.get(id) || null;
    const ref = V.mjWhere(key).ref;
    const prefix = `${P.pics.circle()}/_dm/${me()}/${mid}/`;
    const files = [];
    let row, tried = false;
    try {
      const upload = async (path, blob, type) => {
        files.push(path);
        await P.pics.upload(path, blob, type);
        return path;
      };
      let media;
      if (voice) {
        const p = await upload(prefix + 'voice.' + voice.ext, voice.blob, voice.type);
        media = { aud: { p, sec: Math.max(1, Math.round(voice.sec)), kb: Math.ceil(voice.blob.size / 1024) } };
      } else {
        const pics = [];
        for (const x of items) {
          const base = prefix + (pics.length + 1);
          const path = await upload(base + '.' + x.ext, x.blob, x.type);
          const th = await upload(base + '_t.' + x.text, x.tb, x.ttype);
          pics.push({ path, th, w: x.w, h: x.h, cap: x.cap || '', bg: x.bg });
        }
        media = text ? { pics } : { pics, pt: 1 };
      }
      tried = true;
      row = await P.dm.send(t.pend ? null : id, text || A.Pics.standIn(items.length), re, mid, t.pend ? t.other : null, ref, media);
    } catch (e) {
      // A lost RPC answer must not make us remove files that went through.
      if (tried) row = await P.dm.get(mid).catch(() => undefined);
      if (!row) {
        if (files.length && (!tried || row === null)) await P.pics.remove(files).catch(() => {});
        U.toast(errText(e, t.other), 'warn');
        return false;
      }
    }
    if (t.pend && T.has(id)) {
      adopt(id, row.thread_id);
      refreshSoon();
    }
    if (REPLY.get(row.thread_id) === re) REPLY.delete(row.thread_id);
    saveDraft(t); // the answered message is gone from the draft (its words stay while still in the box)
    V.mjSent(key);
    merge(row, false);
    pin = row.thread_id;
    redraw();
    return true;
  }
  DM.sendVoice = (st, type) => sendMedia(st.key, A.Voice.standIn(), null, { ext: st.ext, blob: st.blob, sec: st.sec, type });

  // Words sent again after a failure keep the first try's id (UNSENT): if that try went in and only its answer got
  // lost, dm_send hands back the same message instead of a second one
  const UNSENT = new Map(); // thread id → {id, body}
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest && e.target.closest('[data-dm-send]');
    if (!f) return;
    e.preventDefault();
    let id = f.dataset.t;
    const t = T.get(id);
    const t0 = t;
    const ta = f.querySelector('textarea');
    const text = ta.value.trim();
    if (!t || A.Pics.busy(f.dataset.key)) return;
    if (A.Pics.count(f.dataset.key)) {
      dmTypeSet(id, false);
      const key = f.dataset.key;
      const sent = await A.Pics.send({ key, privateSend: (items) => sendMedia(key, DM.hasWords(text) ? text : '', items) });
      if (sent && ta.value.trim() === text) {
        ta.value = '';
        saveDraft(t, '');
        if (V.growTa) V.growTa(ta);
      }
      return;
    }
    if (!DM.hasWords(text)) return;
    if (text.length > MAX) return U.toast(L(`الرسالة أطول من ${L.num(MAX)} حرف`, `Longer than ${MAX} characters`, `الرسالة أطول من ${L.num(MAX)} حرف`), 'warn');
    if (A.Use) A.Use.hit('dm.send');
    ta.value = '';
    saveDraft(t, '');
    dmTypeSet(id, false);
    if (V.growTa) V.growTa(ta);
    else ta.style.height = '';
    const re = REPLY.get(id) || null;
    REPLY.delete(id);
    const { ref } = V.mjWhere(f.dataset.key);
    const restoreTag = V.mjSent(f.dataset.key);
    const un = UNSENT.get(id);
    const mid = un && un.body === text && JSON.stringify(un.ref) === JSON.stringify(ref) ? un.id : uuid();
    UNSENT.delete(id);
    let box = M.get(id);
    if (!box) M.set(id, (box = { list: [], more: false, loaded: true }));
    const pend = { id: mid, thread_id: id, seq: 0, sender: me(), body: text, re, ref, deleted: false, created_at: U.nowIso(), updated_at: U.nowIso(), pending: true };
    // one row per id: a try already there is replaced, never doubled
    const i0 = byId(box, mid);
    if (i0 >= 0 && !box.list[i0].pending) return V.render(); // it went in already (a late confirmation)
    if (i0 >= 0) box.list[i0] = pend;
    else box.list.push(pend);
    t.last = pend;
    t.at = pend.created_at;
    MARK.set(id, '');
    V.render();
    const lb = document.getElementById('dmm-' + dk(id));
    if (lb) lb.scrollTop = lb.scrollHeight;
    try {
      // a thread not made yet: the first message makes it (to the person, fix2 #5)
      const row = await P.dm.send(t.pend ? null : id, text, re, mid, t.pend ? t.other : null, ref);
      if (row && row.thread_id && row.thread_id !== id && T.has(id) && T.get(id).pend) {
        adopt(id, row.thread_id);
        refreshSoon();
      }
      merge(row, false);
      redraw();
    } catch (err) {
      if (!T.has(id) && t0.pend) id = ([...T.values()].find((x) => x.other === t0.other) || {}).id || id; // adopted meanwhile
      const t = T.get(id) || t0; // refresh() may have put new objects in T meanwhile
      box = M.get(id) || box;
      // a live event or a load already brought it in: it went, whatever the answer said (no pending twin left)
      if (box.list.some((m) => m.id === mid && !m.pending)) {
        box.list = box.list.filter((m) => !(m.id === mid && m.pending));
        return redraw();
      }
      const i = byId(box, mid);
      UNSENT.set(id, { id: mid, body: text, re, ref });
      if (ref && !V.mjWhere(f.dataset.key).ref) restoreTag();
      if (i >= 0) box.list.splice(i, 1);
      if (t.last && t.last.id === mid) {
        const prev = box.list.filter((m) => !m.pending).pop() || null;
        t.last = prev;
        t.at = prev ? prev.created_at : t.at;
      }
      if (re) REPLY.set(id, re);
      const why = /^dm_(off|closed|apart)$/.exec((err && err.code) || '');
      if (why && t.pend) t.why = why[1]; // a stand-in shows the closed line at once (fix3 #7)
      U.toast(errText(err, t.other), 'warn');
      if (/^dm_(off|mineoff|closed|apart|iblocked)$/.test((err && err.code) || '')) refreshSoon();
      V.render();
      const ta2 = document.getElementById('in-dm-' + dk(id));
      if (!ta2) saveDraft(t, text);
      else if (V.restoreText) V.restoreText(ta2, text);
      else if (ta2 && !ta2.value) ta2.value = text;
      if (ta2 && V.growTa) V.growTa(ta2);
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.matches && e.target.matches('[data-dm-send] textarea') && window.innerWidth > 700) {
      e.preventDefault();
      e.target.form.requestSubmit();
    }
  });

  /* read up to the bottom of an open thread: marked on the server (all my phones), counts drawn again */
  const markT = new Map(); // thread id → its timer (reading a second thread never drops the first one's mark)
  const readIfEnd = (el) => {
    const id = idOf(el.id.slice(4));
    const t = T.get(id);
    const box = M.get(id);
    // never before the server's seen is known (a stand-in's 0 would mark what was read elsewhere as just read here)
    if (!t || t.pend || !metaOk(t) || !box || !box.loaded || box.stale || document.hidden) return;
    if (el.scrollTop + el.clientHeight < el.scrollHeight - 30) return;
    const last = box.list.filter((m) => !m.pending).pop();
    if (!last || (+last.seq <= t.seen && !t.unread) || !V.threadVisible(el)) return;
    t.seen = Math.max(t.seen, +last.seq);
    t.unread = 0;
    save();
    clearTimeout(markT.get(id));
    markT.set(id, setTimeout(() => {
      markT.delete(id);
      P.dm.mark(id, { seen: t.seen }).catch(() => {});
      V.render();
    }, 250));
  };
  V.watchThread('.dm-chat .msgs', readIfEnd);
  document.addEventListener('scroll', (e) => e.target.id && String(e.target.id).startsWith('dmm-') && readIfEnd(e.target), true);
  // the list takes the room down to the tab bar, the box in view: the circle's chat's own fit (V.fitList, v-circle.js:
  // what the screen shows with the keyboard open, a lower floor while it is up), again when the screen changes size.
  // When tight (height < 170px, e.g. portrait keyboard open), toggle .compact so .empty.sm collapses to a single row.
  const fit = (end) => {
    const m = document.querySelector('.dm-chat .msgs');
    if (!m) return;
    const room = V.fitList ? V.fitList(m, end) : m.clientHeight;
    const vh = window.visualViewport ? Math.min(innerHeight, visualViewport.height) : innerHeight;
    if (room < 170 && vh < 520) m.style.maxHeight = Math.max(52, room) + 'px';
    const eff = Math.min(room, m.clientHeight || room);
    m.classList.toggle('compact', eff < 170 || room < 170);
  };
  addEventListener('resize', () => fit());
  if (window.visualViewport) visualViewport.addEventListener('resize', () => fit());
  // is the open thread's list at its end now (before a redraw adds to it)?
  let pin = '';
  function atEnd(id) {
    const m = document.getElementById('dmm-' + dk(id));
    return !!m && m.scrollTop + m.clientHeight >= m.scrollHeight - 30;
  }
  (V.after = V.after || []).push((root) => {
    if (!st.on && avail() && S.phase === 'ready') setTimeout(boot, 0);
    const m = root && root.querySelector && root.querySelector('.dm-chat .msgs');
    if (!m) {
      if (TY.tid) syncTyping('');
      return;
    }
    const id = idOf(m.id.slice(4));
    syncTyping(id);
    paintDmTyping();
    const box = M.get(id);
    fit();
    // the first scroll, once per thread shown (a data-rt-* attribute: the morph keeps it on this list, a thread opened
    // again draws a new one), once the «جديد» line is taken (the server's list and seen); a cached list waiting for
    // the server's, or one whose seen isn't known yet, sits at its end without counting as opened
    if (!m.hasAttribute('data-rt-init') && box && box.loaded && !box.stale && MARK.has(id)) {
      m.setAttribute('data-rt-init', '');
      V.placeThread(m);
    } else if (!m.hasAttribute('data-rt-init') && box && box.loaded && !m._dmEnd) {
      m._dmEnd = 1;
      m.scrollTop = m.scrollHeight;
    } else if (pin === id) m.scrollTop = m.scrollHeight;
    pin = '';
    readIfEnd(m);
  });
  // a back pill on the screen after a thread (a profile opened from it) says «‹ خاص»
  const screenName = V.screenName;
  if (screenName) V.screenName = (s) => (s && s.route === 'dm' ? L('خاص', 'Private', 'خاص') : screenName(s));
  // a new screen: the «جديد» line is taken again the next time a thread opens
  const go = V.go;
  V.go = (route, opts, back) => {
    if (route !== 'dm') {
      MARK.clear();
      syncTyping('');
    } else if (opts && opts.t && V.state && V.state.opts && V.state.opts.t !== opts.t) {
      MARK.delete(opts.t);
      syncTyping('');
    }
    // opening a thread again asks its messages at once, even right after a failure (fix2 #2)
    const b = route === 'dm' && opts && opts.t ? M.get(opts.t) : null;
    if (b) (b.retryAt = 0), (b.fails = 0);
    return go(route, opts, back);
  };

  /* ---------- ways in: a member's profile and menu ---------- */
  V.dmBtn = (uid) => (avail() && uid && uid !== S.me ? `<button class="btn ghost pf-dm" data-act="dm-start" data-uid="${esc(uid)}">${icon('chat')}<span>${L('رسالة خاصة', 'Private message', 'رسالة خاصة')}</span></button>` : '');
  V.actions['dm-start'] = (a) => DM.start(a.dataset.uid);
  if (V.addMemberMenu)
    V.addMemberMenu((uid) => (avail() && uid !== S.me ? { ic: 'chat', cls: 'dm-mm',
      t: L('رسالة خاصة', 'Private message', 'رسالة خاصة'),
      fn: () => DM.start(uid) } : null));

  /* ---------- «الجديد ليك»: a line per thread with new messages (no words) ---------- */
  const baseItems = V.inboxItems;
  if (baseItems) {
    V.inboxItems = () => {
      const out = baseItems();
      if (!avail()) return out;
      let add = false;
      for (const t of T.values()) {
        if (!counts(t) || !t.unread || !t.last || t.last.sender === me()) continue;
        const nm = `<b><bdi>${esc(nameOf(t))}</bdi></b>`;
        out.push({ t: t.last.created_at, kind: 'dm', who: t.other, av: avatarOf(t.other, 'md'), ic: 'lock', line: () => L(`رسالة خاصة من ${nm}`, `Private message from ${nm}`, `رسالة خاصة من ${nm}`), go: () => DM.open(t.id) });
        add = true;
      }
      if (add) out.sort(V.inboxOrder);
      return out;
    };
  }

  /* ---------- my switch (Settings › الإشعارات) and the circle's (its details sheet) ---------- */
  const baseExtra = V.extraSettings;
  if (baseExtra)
    V.extraSettings = () =>
      baseExtra() +
      (avail() && S.members.has(S.me)
        ? `<div class="set-row" id="set-inbox-dm-row"><span>${icon('chatlock')}<span>${L('الرسايل الخاصة', 'Private messages', 'الرسائل الخاصة')}<small class="muted">${L('لو قفلتها محدش يقدر يبعتلك', 'Off: nobody can write to you', 'إن أغلقتها لن يراسلك أحد')}</small></span></span><label class="switch"><input type="checkbox" id="set-inbox-dm" ${myOff() ? '' : 'checked'}><i></i></label></div>` +
          // notes71 B7: right under it, per phone
          `<div class="set-row" id="set-inbox-dmty-row"><span>${icon('edit')}<span>${L('ورّي إني بكتب', 'Show when I’m typing', 'أظهر أني أكتب')}<small class="muted">${L('في الرسايل الخاصة', 'In private messages', 'في الرسائل الخاصة')}</small></span></span><label class="switch"><input type="checkbox" id="set-inbox-dmty" ${tyMine() ? 'checked' : ''}><i></i></label></div>`
        : '');
  document.addEventListener('change', (e) => {
    if (e.target.id === 'set-inbox-dmty') {
      U.store.set('dmTyping', !!e.target.checked);
      if (!e.target.checked) dmTypeSet(TY.tid, false);
      return;
    }
    if (e.target.id !== 'set-inbox-dm') return;
    const on = e.target.checked;
    D.updateMe(() => ({ dmOff: !on }))
      .then(() => refreshSoon())
      .catch(() => {});
  });
  V.dmCircleRow = () =>
    avail()
      ? `<div class="ec-dm"><span class="ecp-t">${icon('lock')}<span>${L('الرسايل الخاصة في الحلقة', 'Private messages in the circle', 'الرسائل الخاصة في الحلقة')}</span></span><label class="switch"><input type="checkbox" id="ec-dm" ${circleOff() ? '' : 'checked'}><i></i></label></div>`
      : '';
  V.dmCircleSave = (body, next) => {
    const box = body.querySelector('#ec-dm');
    if (!box) return;
    if (box.checked) delete next.dmOff;
    else next.dmOff = true;
    if (!!next.dmOff !== circleOff()) refreshSoon();
  };

  /* the circle's switch, mine and the other person's, as they change: the list and an open thread follow (the
     server's why comes again with dm_list) */
  // (fix2 #7: taken by refresh() too, so the first flip counts; a person who left the circle changes it as well)
  let offSig = null;
  function sigOf() {
    return [circleOff(), myOff(), ...[...T.values()].map((t) => t.other + ':' + (S.members.has(t.other) ? ((S.members.get(t.other) || {}).dmOff ? 2 : 1) : 0))].join('|');
  }
  D.onChange(() => {
    if (!avail() || !st.on) return;
    const sig = sigOf();
    if (offSig !== null && sig !== offSig) refreshSoon();
    offSig = sig;
  });

  /* ---------- the Android line's tap (reminders.js IN.launch) ---------- */
  DM.launch = (thread) => {
    if (A.R && A.R.isOpen && A.R.isOpen()) A.R.close();
    while (V.sheets && V.sheets.length) V.sheets[V.sheets.length - 1].close();
    return DM.openThread(thread);
  };

  /* ---------- DM reactions kind (rx.js) & swipe-to-reply (majlis.js) ---------- */
  if (V.rxKind) {
    V.rxKind('dm', {
      owner: (id) => (findMsg(id) || {}).sender || '',
      list: (id) => activeRx(id),
      set: async (id, e) => {
        if (!P || !P.dm || !P.dm.react || !P.dm.rxAvail()) throw Object.assign(new Error('dm_rx_missing'), { code: 'invalid_argument' });
        const mp = RX.get(id) || (RX.set(id, new Map()), RX.get(id));
        const prev0 = mp.get(me());
        // the last answer from the server under any picks still waiting
        const prev = prev0 && prev0.pend ? prev0.base : prev0;
        const pend = ++rxPick;
        const optimistic = { emoji: e || '', deleted: !e, updated_at: (prev0 && prev0.updated_at) || '', pend, base: prev };
        mp.set(me(), optimistic);
        redraw();
        const latest = () => (mp.get(me()) || {}).pend === pend;
        try {
          const row = await P.dm.react(id, e || '');
          if (row && latest()) {
            // the server's answer and time, not this phone's
            mp.delete(me());
            applyRx(row, true);
          } else if (row) {
            // a newer pick waits: it keeps this answer as what to fall back to
            const cur = mp.get(me());
            if (cur && cur.pend && (!cur.base || !cur.base.updated_at || cur.base.updated_at <= (row.updated_at || ''))) cur.base = { emoji: row.deleted ? '' : String(row.emoji || ''), deleted: !!row.deleted, updated_at: row.updated_at || '' };
            if (cur && row.updated_at && !(cur.updated_at > row.updated_at)) cur.updated_at = row.updated_at;
          } else if (latest()) {
            const cur = mp.get(me());
            delete cur.pend;
            delete cur.base;
          }
          save();
          redraw();
        } catch (er) {
          if (latest()) {
            if (prev) mp.set(me(), prev);
            else mp.delete(me());
          }
          redraw();
          if (er && /^dm_/.test(er.code || '')) {
            const m = findMsg(id);
            const t = m && T.get(m.thread_id);
            if (er.code !== 'dm_rx_missing') U.toast(errText(er, t ? t.other : ''), 'warn');
            throw Object.assign(new Error(er.message || er.code), { code: 'invalid_argument' });
          }
          throw er;
        }
      },
    });
  }

  if (V.bindSwipeReply) {
    V.bindSwipeReply({
      match: (msg) => {
        const boxEl = msg.closest('.dm-chat .msgs[id^="dmm-"]');
        if (!boxEl) return null;
        const tid = idOf(boxEl.id.slice(4));
        const t = T.get(tid);
        const box = M.get(tid);
        if (!t || !box || closedLine(t)) return null;
        const m = box.list.find((x) => x.id === msg.dataset.mid);
        if (!m || m.deleted || m.pending || lockOf(m)) return null;
        return { t, m };
      },
      onReply: (_msg, { t, m }) => startReply(t, m),
    });
  }

  // tests
  DM._t = { T, M, RX, TY, st, DK, MARK, UNSENT, refresh, catchUp, onRt, load, loadRx, syncTyping, dmTypeSet, fit };
})();
