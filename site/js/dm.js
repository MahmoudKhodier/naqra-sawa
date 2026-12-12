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
  const T = new Map(); // thread id → {id, other, nick, last, unread, seen, muted, blocked, why, at}
  const M = new Map(); // thread id → {list (oldest first), more, loaded, loading}
  const REPLY = new Map(); // thread id → message id being answered
  const st = { on: false, ready: false, gone: false, unsub: null, err: '' };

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
  const bdi = (s) => `⁨${esc(s)}⁩`;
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
      for (const [id, b] of M) if (b.loaded) msgs[id] = b.list.filter((m) => !m.pending).slice(-PAGE);
      P.dm.cachePut({ v: 1, me: me(), threads: [...T.values()], msgs }).catch(() => {});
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
      st.ready = true;
      st.err = '';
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
  const merge = (row, live) => {
    if (!row || !row.id || !row.thread_id) return;
    const t = T.get(row.thread_id);
    const box = M.get(row.thread_id);
    let fresh = true, wasDel = false;
    if (box) {
      const i = byId(box, row.id);
      if (i >= 0) {
        fresh = !!box.list[i].pending;
        wasDel = !!box.list[i].deleted;
        box.list[i] = row;
      } else box.list.push(row);
      sortBox(box);
    }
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
    if (ev.type === 'reconnect') return catchUp();
    if (!ev.row) return;
    if (ev.table === 'dm_messages') {
      // a message I hadn't seen before (an insert, or a delete of one I never had)
      const t = T.get(ev.row.thread_id);
      const box = M.get(ev.row.thread_id);
      const known = (box && byId(box, ev.row.id) >= 0) || (t && t.last && t.last.id === ev.row.id);
      // at the bottom of this open thread before the redraw: the new one scrolls into view and is read (V.after)
      if (ev.type === 'INSERT' && atEnd(ev.row.thread_id)) pin = ev.row.thread_id;
      merge(ev.row, ev.type === 'INSERT' || !known ? 'new' : 'rt');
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
  // every change since the newest one held, page after page (by updated_at, then id; a page starts at the last time
  // seen, so rows sharing it are read again and skipped), never only the first 500
  const catchUp = async () => {
    await refresh();
    for (const [id, box] of M) {
      if (!box.loaded) continue;
      let at = box.list.filter((m) => !m.pending).reduce((a, m) => (m.updated_at > a ? m.updated_at : a), '');
      if (!at) continue;
      const had = new Set();
      try {
        for (let i = 0; i < 100; i++) {
          const rows = await P.dm.since(id, at);
          let fresh = 0;
          for (const r of rows) {
            const k = r.id + '|' + r.updated_at;
            if (had.has(k)) continue;
            had.add(k);
            fresh++;
            merge(r, false);
          }
          if (rows.length < P.dm.SINCE || !fresh) break;
          at = rows[rows.length - 1].updated_at;
        }
      } catch (e) {}
    }
    redraw();
  };
  const boot = async () => {
    if (st.on || !P || !P.dm || !S.me) return;
    st.on = true;
    try {
      const c = await P.dm.cacheGet();
      if (c && c.v === 1 && c.me === S.me && !T.size) {
        for (const t of c.threads || []) T.set(t.id, t);
        for (const [id, list] of Object.entries(c.msgs || {})) M.set(id, { list, more: list.length >= PAGE, loaded: true, stale: true });
        st.ready = true;
        redraw();
      }
    } catch (e) {}
    await refresh();
    if (st.gone) return;
    st.unsub = P.dm.subscribe(onRt);
    window.addEventListener('online', () => catchUp());
    document.addEventListener('visibilitychange', () => !document.hidden && refreshSoon());
    openAsked();
  };
  // a thread's messages: the newest page (the cache shows meanwhile), or older ones before the first shown
  const load = async (id, older) => {
    let box = M.get(id);
    if (!box) M.set(id, (box = { list: [], more: false, loaded: false }));
    if (box.loading) return;
    box.loading = true;
    try {
      const first = box.list.find((m) => !m.pending);
      const rows = await P.dm.msgs(id, older && first ? { before: first.seq, limit: PAGE } : { limit: PAGE });
      if (older) {
        box.list = rows.concat(box.list);
        box.more = rows.length >= PAGE;
      } else {
        const pend = box.list.filter((m) => m.pending);
        // the newest page replaces the cached one; older pages already drawn stay
        const oldest = rows.length ? +rows[0].seq : Infinity;
        const kept = box.stale ? [] : box.list.filter((m) => !m.pending && +m.seq < oldest);
        box.list = kept.concat(rows, pend);
        box.more = kept.length ? box.more : rows.length >= PAGE;
        box.stale = false;
      }
      box.loaded = true;
      sortBox(box);
      save();
    } catch (e) {
      if (!box.loaded) box.err = true;
    }
    box.loading = false;
    redraw();
  };

  /* ---------- opening ---------- */
  DM.open = (id) => {
    if (A.R && A.R.isOpen && A.R.isOpen()) A.R.close();
    V.go('dm', { t: id });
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
      default: return L('ماتبعتتش. اتأكد من النت', 'Not sent. Check your connection', 'لم تُرسل. تحقّق من الاتصال');
    }
  };
  DM.start = async (uid) => {
    if (!avail() || !uid || uid === me()) return;
    const t = threadWith(uid);
    if (t) return DM.open(t.id);
    try {
      const row = await P.dm.open(uid);
      if (!row || !row.id) return;
      // a thread that was there already (another phone, before the list came) has its history: the screen loads it
      T.set(row.id, { id: row.id, other: uid, nick: '', last: null, unread: 0, seen: 0, muted: false, blocked: false, why: null, at: row.last_at || '' });
      DM.open(row.id);
      refreshSoon();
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
    return `<div class="dm-pills" role="tablist" aria-label="${L('المجلس والرسايل الخاصة', 'Majlis and private messages', 'المجلس والرسائل الخاصة')}">
      <button type="button" role="tab" aria-selected="${!dm}" class="dm-pill${dm ? '' : ' on'}" data-act="dm-seg" data-dm="">${L('المجلس', 'Majlis', 'المجلس')}${dm && mj ? `<i class="dm-n">${num(mj)}</i>` : ''}</button>
      <button type="button" role="tab" aria-selected="${dm}" class="dm-pill${dm ? ' on' : ''}" data-act="dm-seg" data-dm="list">${icon('lock')}${L('خاص', 'Private', 'خاص')}${n ? `<i class="dm-n">${num(n)}</i>` : ''}</button>
    </div>`;
  };
  if (baseSeg) {
    V.majlisSeg = (opts = {}) => {
      if (!avail()) return baseSeg(opts);
      if (!st.on) setTimeout(boot, 0);
      return opts.dm ? pills(true) + listHtml() : pills(false) + baseSeg(opts);
    };
  }
  V.actions['dm-seg'] = (a) => V.go('circle', a.dataset.dm ? { seg: 'chat', dm: 'list' } : { seg: 'chat' });

  const myOff = () => !!(S.members.get(S.me) || {}).dmOff;
  const circleOff = () => !!(S.circle || {}).dmOff;
  const lastLine = (t) => {
    const m = t.last;
    if (!m) return `<span class="dm-last muted">${L('لسه مفيش رسايل', 'No messages yet', 'لا رسائل بعد')}</span>`;
    const words = m.deleted ? L('اتمسحت', 'Deleted', 'حُذفت') : String(m.body || '').replace(/\s+/g, ' ').slice(0, 120);
    const mine = m.sender === me() ? `${L('إنت', 'You', 'أنت')}: ` : '';
    return `<span class="dm-last${m.deleted ? ' gone' : ''}" dir="auto">${mine}${esc(words)}</span>`;
  };
  function listHtml() {
    const rows = [...T.values()].sort((a, b) => String(b.at).localeCompare(String(a.at)));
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
      ? `<p class="dm-empty card sect">${icon('lock')}<span>${L('الرسايل دي بينكم إنتوا الاتنين بس، والمشرفين مايشوفوهاش.', 'Only the two of you see these — the admins don’t.', 'هذه الرسائل بينكما فقط، ولا يراها المشرفون.')}</span></p>`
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
    const why = myOff() ? 'mineoff' : t.blocked ? 'iblocked' : t.why;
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
  const quote = (m) => (m.deleted ? L('اتمسحت', 'Deleted', 'حُذفت') : String(m.body || '').replace(/\s+/g, ' ').slice(0, 90));
  V.screens.dm = (opts = {}) => {
    const t = T.get(opts.t);
    if (!avail()) return `<div class="dm-page">${V.empty(L('الرسايل الخاصة مش متاحة دلوقتي', 'Private messages aren’t available right now', 'الرسائل الخاصة غير متاحة الآن'), '')}</div>`;
    if (!st.on) setTimeout(boot, 0);
    const back = `<button class="back" data-act="dm-back">${icon('back', 'flip')}<span>${L('خاص', 'Private', 'خاص')}</span></button>`;
    if (!t) return `<div class="dm-page"><header class="dm-top">${back}</header>${st.ready ? V.empty(L('المحادثة دي مش موجودة', 'This conversation isn’t here', 'هذه المحادثة غير موجودة'), '') : `<p class="dm-empty muted">${L('ثانية…', 'One moment…', 'لحظة…')}</p>`}</div>`;
    let box = M.get(t.id);
    if (!box || (!box.loaded && !box.loading && !box.err) || box.stale) setTimeout(() => load(t.id), 0);
    box = box || { list: [], more: false, loaded: false };
    const nm = nameOf(t);
    const member = S.members.has(t.other);
    const who = `${avatarOf(t.other, 'sm')}<b><bdi>${esc(nm)}</bdi></b>`;
    // the «جديد» line: taken once when the thread opens (the first unread from the other person), never from a cached
    // list still waiting for the server's (it has no new ones yet)
    if (!MARK.has(t.id) && box.loaded && !box.stale) {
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
      const more = !m.pending ? `<button class="ib sm msg-more" data-act="dm-msg" data-t="${esc(t.id)}" data-mid="${esc(m.id)}" aria-label="${L('اختيارات', 'Options', 'خيارات')}">${icon('more')}</button>` : '';
      const time = `<small>${m.pending ? L('بتتبعت…', 'Sending…', 'تُرسَل…') : L.ago(m.created_at)}</small>`;
      rows.push(`<div class="msg${mine ? ' mine me-end' : ''}${cont ? ' cont' : ''}${m.deleted ? ' dm-del' : ''}${m.pending ? ' dm-pend' : ''}" data-mid="${esc(m.id)}">
        ${mine ? '' : cont ? '<span class="av-sp"></span>' : avatarOf(m.sender, 'sm')}
        <div class="bub">${cont ? (m.deleted ? '' : more) : `<header${mine ? ' class="me-h"' : ''}>${time}${m.deleted ? '' : more}</header>`}
          ${m.deleted
            ? `<p class="dm-gone">${icon('trash')}<span>${L('اتمسحت', 'Deleted', 'حُذفت')}</span></p>`
            : `${re ? `<button type="button" class="re" dir="auto" data-act="dm-jump" data-mid="${esc(re.id)}"><b><bdi>${esc(re.sender === me() ? L('إنت', 'You', 'أنت') : nm)}</bdi></b> ${esc(quote(re))}</button>` : ''}<p dir="auto">${esc(m.body)}</p>`}
        </div></div>`);
    }
    const replyTo = REPLY.has(t.id) ? ids.get(REPLY.get(t.id)) : null;
    const closed = closedLine(t);
    const older = box.more ? `<div class="dm-older-w"><button type="button" class="btn ghost sm dm-older" data-act="dm-older" data-t="${esc(t.id)}">${L('رسايل أقدم', 'Older messages', 'رسائل أقدم')}</button></div>` : '';
    const empty = !rows.length
      ? box.loaded
        ? `<div class="empty sm"><span class="th-eic">${icon('lock')}</span><p>${L('الرسايل دي بينكم إنتوا الاتنين بس، والمشرفين مايشوفوهاش.', 'Only the two of you see these — the admins don’t.', 'هذه الرسائل بينكما فقط، ولا يراها المشرفون.')}</p></div>`
        : `<div class="empty sm"><p class="muted">${box.err ? L('محتاج إنترنت', 'You need a connection', 'تحتاج إلى اتصال') : L('ثانية…', 'One moment…', 'لحظة…')}</p></div>`
      : '';
    const composer = closed
      ? closed
      : `<form class="composer dm-comp" data-dm-send data-t="${esc(t.id)}">
        ${replyTo ? `<div class="replying">${icon('chat')}<span dir="auto">${L('رد على', 'Replying to', 'ردًا على')} <b><bdi>${esc(replyTo.sender === me() ? L('رسالتك', 'your message', 'رسالتك') : nm)}</bdi></b>: ${esc(quote(replyTo).slice(0, 60))}</span><button type="button" class="ib sm" data-act="dm-unreply" data-t="${esc(t.id)}" aria-label="${L('إلغاء', 'Cancel')}">${icon('close')}</button></div>` : ''}
        <textarea id="in-dm-${esc(t.id)}" rows="1" dir="auto" maxlength="${MAX}" placeholder="${esc(L(`رسالة لـ⁨${nm}⁩…`, `Message ⁨${nm}⁩…`, `رسالة إلى ⁨${nm}⁩…`))}"></textarea>
        <button class="btn icon-only" aria-label="${L('ابعت', 'Send', 'أرسل')}">${icon('send', 'flip-rtl')}</button></form>`;
    return `<div class="dm-page">
      <header class="dm-top">${back}${member ? `<button type="button" class="dm-who" data-act="dm-profile" data-uid="${esc(t.other)}">${who}</button>` : `<span class="dm-who">${who}</span>`}<button type="button" class="ib round dm-more" data-act="dm-more" data-t="${esc(t.id)}" aria-label="${L('اختيارات', 'Options', 'خيارات')}">${icon('more')}</button></header>
      <section class="card chat dm-chat"><div class="thread tall me-sides dm-thread">
        <div class="msgs" id="dmm-${esc(t.id)}" data-keep-scroll>${older}${rows.join('') || empty}</div>
        ${composer}
      </div></section>
    </div>`;
  };
  V.actions['dm-back'] = () => V.go('circle', { seg: 'chat', dm: 'list' });
  V.actions['dm-profile'] = (a) => V.go('me', { uid: a.dataset.uid });
  V.actions['dm-older'] = async (a) => {
    const box = document.getElementById('dmm-' + a.dataset.t);
    const h0 = box ? box.scrollHeight - box.scrollTop : 0;
    await load(a.dataset.t, true);
    V.render();
    const b2 = document.getElementById('dmm-' + a.dataset.t);
    if (b2) b2.scrollTop = b2.scrollHeight - h0;
  };
  V.actions['dm-unreply'] = (a) => {
    REPLY.delete(a.dataset.t);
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
  V.actions['dm-msg'] = (a) => {
    const box = M.get(a.dataset.t);
    const m = box && box.list.find((x) => x.id === a.dataset.mid);
    const t = T.get(a.dataset.t);
    if (!m || !t) return;
    const items = [];
    if (!m.deleted && !closedLine(t))
      items.push({ ic: 'chat', t: L('رد', 'Reply'), fn: () => {
        REPLY.set(t.id, m.id);
        V.render();
        setTimeout(() => { const ta = document.getElementById('in-dm-' + t.id); if (ta) ta.focus(); }, 30);
      } });
    if (!m.deleted && m.body) items.push({ ic: 'copy', t: L('انسخ', 'Copy', 'انسخ'), fn: () => navigator.clipboard && navigator.clipboard.writeText(m.body).then(() => U.toast(L('اتنسخت', 'Copied', 'نُسخت')), () => {}) });
    if (m.sender === me() && !m.deleted)
      items.push({ ic: 'trash', danger: true, cls: 'dm-del-b', t: L('امسحها', 'Delete', 'احذفها'), fn: async () => {
        if (!(await V.confirm(L('هتتمسح عند الاتنين.', 'It goes for both of you.', 'ستُحذف لدى الطرفين.'), L('امسحها', 'Delete', 'احذفها'), true))) return;
        try {
          merge(await P.dm.del(m.id), false);
          redraw();
        } catch (e) {
          U.toast(L('ماتمسحتش. اتأكد من النت', 'Not deleted. Check your connection', 'لم تُحذف. تحقّق من الاتصال'), 'warn');
        }
      } });
    if (items.length) V.menu(items);
  };
  const setMine = async (t, o, ok) => {
    try {
      const row = await P.dm.mark(t.id, o);
      if (row) {
        t.muted = !!row.muted;
        t.blocked = !!row.blocked;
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
  // Words sent again after a failure keep the first try's id (UNSENT): if that try went in and only its answer got
  // lost, dm_send hands back the same message instead of a second one
  const UNSENT = new Map(); // thread id → {id, body}
  document.addEventListener('submit', async (e) => {
    const f = e.target.closest && e.target.closest('[data-dm-send]');
    if (!f) return;
    e.preventDefault();
    const id = f.dataset.t;
    const t = T.get(id);
    const t0 = t;
    const ta = f.querySelector('textarea');
    const text = ta.value.trim();
    if (!t || !text) return;
    if (text.length > MAX) return U.toast(L(`الرسالة أطول من ${L.num(MAX)} حرف`, `Longer than ${MAX} characters`, `الرسالة أطول من ${L.num(MAX)} حرف`), 'warn');
    ta.value = '';
    if (V.growTa) V.growTa(ta);
    else ta.style.height = '';
    const re = REPLY.get(id) || null;
    REPLY.delete(id);
    const un = UNSENT.get(id);
    const mid = un && un.body === text ? un.id : uuid();
    UNSENT.delete(id);
    let box = M.get(id);
    if (!box) M.set(id, (box = { list: [], more: false, loaded: true }));
    const pend = { id: mid, thread_id: id, seq: 0, sender: me(), body: text, re, deleted: false, created_at: U.nowIso(), updated_at: U.nowIso(), pending: true };
    box.list.push(pend);
    t.last = pend;
    t.at = pend.created_at;
    MARK.set(id, '');
    V.render();
    const lb = document.getElementById('dmm-' + id);
    if (lb) lb.scrollTop = lb.scrollHeight;
    try {
      merge(await P.dm.send(id, text, re, mid), false);
      redraw();
    } catch (err) {
      const t = T.get(id) || t0; // refresh() may have put new objects in T meanwhile
      box = M.get(id) || box;
      const i = byId(box, mid);
      // a live event already brought it in: it went, whatever the answer said
      if (i >= 0 && !box.list[i].pending) return redraw();
      UNSENT.set(id, { id: mid, body: text });
      if (i >= 0) box.list.splice(i, 1);
      if (t.last && t.last.id === mid) {
        const prev = box.list.filter((m) => !m.pending).pop() || null;
        t.last = prev;
        t.at = prev ? prev.created_at : t.at;
      }
      if (re) REPLY.set(id, re);
      U.toast(errText(err, t.other), 'warn');
      if (/^dm_(off|mineoff|closed|apart|iblocked)$/.test((err && err.code) || '')) refreshSoon();
      V.render();
      const ta2 = document.getElementById('in-dm-' + id);
      if (ta2 && V.restoreText) V.restoreText(ta2, text);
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
    const id = el.id.slice(4);
    const t = T.get(id);
    const box = M.get(id);
    if (!t || !box || !box.loaded || box.stale || document.hidden) return;
    if (el.scrollTop + el.clientHeight < el.scrollHeight - 30) return;
    const last = box.list.filter((m) => !m.pending).pop();
    if (!last || (+last.seq <= t.seen && !t.unread)) return;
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
  document.addEventListener('scroll', (e) => e.target.id && String(e.target.id).startsWith('dmm-') && readIfEnd(e.target), true);
  // the list takes the room down to the tab bar, the box in view: the circle's chat's own fit (V.fitList, v-circle.js:
  // what the screen shows with the keyboard open, a lower floor while it is up), again when the screen changes size
  const fit = (end) => {
    const m = document.querySelector('.dm-chat .msgs');
    if (m && V.fitList) V.fitList(m, end);
  };
  addEventListener('resize', () => fit());
  if (window.visualViewport) visualViewport.addEventListener('resize', () => fit());
  // is the open thread's list at its end now (before a redraw adds to it)?
  let pin = '';
  function atEnd(id) {
    const m = document.getElementById('dmm-' + id);
    return !!m && m.scrollTop + m.clientHeight >= m.scrollHeight - 30;
  }
  (V.after = V.after || []).push((root) => {
    if (!st.on && avail() && S.phase === 'ready') setTimeout(boot, 0);
    const m = root && root.querySelector && root.querySelector('.dm-chat .msgs');
    if (!m) return;
    const id = m.id.slice(4);
    const box = M.get(id);
    fit();
    // the first scroll, once per thread shown (a data-rt-* attribute: the morph keeps it on this list, a thread opened
    // again draws a new one); a cached list waiting for the server's sits at its end without counting as opened
    if (!m.hasAttribute('data-rt-init') && box && box.loaded && !box.stale) {
      m.setAttribute('data-rt-init', '');
      const nl = m.querySelector('.new-line');
      m.scrollTop = nl ? Math.min(m.scrollHeight, nl.offsetTop - 8) : m.scrollHeight;
    } else if (!m.hasAttribute('data-rt-init') && box && box.stale && !m._dmStale) {
      m._dmStale = 1;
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
    if (route !== 'dm') MARK.clear();
    else if (opts && opts.t && V.state && V.state.opts && V.state.opts.t !== opts.t) MARK.delete(opts.t);
    return go(route, opts, back);
  };

  /* ---------- ways in: a member's profile and menu ---------- */
  V.dmBtn = (uid) => (avail() && uid && uid !== S.me ? `<button class="btn ghost pf-dm" data-act="dm-start" data-uid="${esc(uid)}">${icon('chat')}<span>${L('رسالة خاصة', 'Private message', 'رسالة خاصة')}</span></button>` : '');
  V.actions['dm-start'] = (a) => DM.start(a.dataset.uid);
  if (V.addMemberMenu)
    V.addMemberMenu((uid) => (avail() && uid !== S.me ? { ic: 'chat', cls: 'dm-mm', t: L(`رسالة خاصة لـ${bdi(D.name(uid))}`, `Private message to ${bdi(D.name(uid))}`, `رسالة خاصة إلى ${bdi(D.name(uid))}`), fn: () => DM.start(uid) } : null));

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
      if (add) out.sort((a, b) => String(b.t).localeCompare(String(a.t)));
      return out;
    };
  }

  /* ---------- my switch (Settings › الإشعارات) and the circle's (its details sheet) ---------- */
  const baseExtra = V.extraSettings;
  if (baseExtra)
    V.extraSettings = () =>
      baseExtra() +
      (avail() && S.members.has(S.me)
        ? `<div class="set-row" id="set-inbox-dm-row"><span>${icon('lock')}<span>${L('الرسايل الخاصة', 'Private messages', 'الرسائل الخاصة')}<small class="muted">${L('لو قفلتها محدش يقدر يبعتلك', 'Off: nobody can write to you', 'إن أغلقتها لن يراسلك أحد')}</small></span></span><label class="switch"><input type="checkbox" id="set-inbox-dm" ${myOff() ? '' : 'checked'}><i></i></label></div>`
        : '');
  document.addEventListener('change', (e) => {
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
  let offSig = null;
  D.onChange(() => {
    if (!avail() || !st.on) return;
    const sig = [circleOff(), myOff(), ...[...T.values()].map((t) => t.other + ':' + !!(S.members.get(t.other) || {}).dmOff)].join('|');
    if (offSig !== null && sig !== offSig) refreshSoon();
    offSig = sig;
  });

  /* ---------- the Android line's tap (reminders.js IN.launch) ---------- */
  DM.launch = (thread) => {
    if (A.R && A.R.isOpen && A.R.isOpen()) A.R.close();
    while (V.sheets && V.sheets.length) V.sheets[V.sheets.length - 1].close();
    return DM.openThread(thread);
  };

  // tests
  DM._t = { T, M, st, refresh, catchUp, onRt };
})();
