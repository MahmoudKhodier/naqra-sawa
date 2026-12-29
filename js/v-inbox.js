/* Activity for me: replies to my notes, likes, cheers and nudges, replies to my messages, new books.
   Reading receipts are private to the account in this circle. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;

  const seenKey = () => 'inboxSeen:' + S.me + ':' + ((A.CIRCLE && A.CIRCLE.id) || 'c');

  // Opening the bell reads the ordinary inbox. Page discussions have a separate
  // receipt per note/reply, so a later answer on the same page stays visible.
  const receiptKey = () => seenKey()+':pages';
  // Use the first device's start date on a new device too. An upgrade keeps
  // its earlier date, so pending discussions don't vanish on first sync.
  const reviewStart = () => {
    const here = U.store.get(receiptKey()+':since', '');
    const there = S.pageReviews?.since;
    return there && (!here || there < here) ? there : here;
  };
  // The old local list doubles as a durable outbox, including reviews made
  // offline. Upload only missing IDs, never the text or image of a note.
  let writing = false, retry = 0;
  /* notes71 B1: the local list only waits for the server. Keys the synced doc already holds (the server only ever adds
     keys) leave it, and it never holds more than RECEIPTS_MAX (the newest stay). */
  const RECEIPTS_MAX = 600;
  function pruneReceipts() {
    const list = U.store.get(receiptKey(), []);
    if (!Array.isArray(list)) return U.store.set(receiptKey(), []);
    const on = S.pageReviews?.seen || {};
    const keep = [...new Set(list.filter(k => !on[k]))].slice(-RECEIPTS_MAX);
    if (keep.length !== list.length) U.store.set(receiptKey(), keep);
  }
  function syncReviews() {
    if (S.pageReviews) pruneReceipts();
    if (writing || retry || !D.joined() || !S.pageReviews || !D.settled() || !D.canWrite()) return;
    const since = reviewStart();
    if (!since) return;
    const patch = {};
    if (since !== S.pageReviews.since) patch.since = since;
    const missing = U.store.get(receiptKey(), []).filter(k => !S.pageReviews.seen?.[k]);
    if (missing.length) patch.seen = Object.fromEntries(missing.map(k => [k, 1]));
    if (!missing.length && !patch.since) return;
    writing = true;
    D.savePageReviews(patch).then(() => {
      writing = false;
      // A second card may have been opened while the first was in flight.
      syncReviews();
    }, () => {
      writing = false;
      retry = setTimeout(() => { retry = 0; syncReviews(); }, 30000);
    });
  }
  window.addEventListener('online', () => {
    clearTimeout(retry);
    retry = 0;
    syncReviews();
  });
  const titlePages = () => L('جديد على اللي قريته','New on pages you read','جديد على ما قرأت');
  /* «جديد على اللي قريته» is judged the same on every device of mine (notes71 B1): by the day I first read the page, from
     the synced progress doc (`seen@<day>`): what came before that day is old, what came on it or after is new. Only the
     device I read the page on knows the hour (`readKey()`, kept READ_DAYS): what came earlier that same day was on the
     page when I read it, so that device writes a reviewed receipt for it (`receiptKey()`, synced as before) and my other
     devices drop it too. Before, the hour hid it on that device only, and the others kept counting it for good. */
  const readKey = () => receiptKey()+':read';
  const READ_DAYS = 7;
  const readTimes = (trim) => {
    const times = U.store.get(readKey(),{});
    if (!times || typeof times !== 'object' || Array.isArray(times)) return {};
    if (!trim) return times;
    const cut = new Date(Date.now() - READ_DAYS*864e5).toISOString();
    let gone = 0;
    for (const k of Object.keys(times)) if (!(typeof times[k] === 'string' && times[k] >= cut)) { delete times[k]; gone++; }
    if (gone) U.store.set(readKey(),times);
    return times;
  };
  V.pageReadAt = (book,pages) => {
    if (!S.me || D.isPrivate(book)) return;
    const times = readTimes(true), at = U.nowIso();
    for (const p of pages) times[book+'/'+p] ||= at;
    U.store.set(readKey(),times);
  };
  /* notes71 B4: a switch in Settings › الحلقة, on by default, kept in my private doc of this circle like the news'
     filters (`priv.pageUpdOff`, so on all my devices); this phone keeps its copy (`pageUpd:<me>:<circle>`) and a choice
     made offline waits in `…:pending` until it is saved. Off: no row on the bell, Today or the news, no count. */
  const updKey = () => V.circleKey('pageUpd');
  V.pageUpdOn = () => {
    if (!S.me) return true;
    const pend = U.store.get(updKey()+':pending', null);
    if (typeof pend === 'boolean') return pend;
    if (S.priv && typeof S.priv.pageUpdOff === 'boolean') return !S.priv.pageUpdOff;
    return U.store.get(updKey(), true) !== false;
  };
  let updSaving = false, updRetry = 0;
  const sameCircle = () => !A.CIRCLE || !A.P?.circle || A.CIRCLE.id === A.P.circle()?.id;
  function syncUpd() {
    if (updSaving || updRetry || !S.me || !D.joined() || !D.privReady() || !D.settled() || !D.canWrite() || !sameCircle()) return;
    const key = updKey(), pk = key+':pending';
    const on = U.store.get(pk, null);
    if (typeof on !== 'boolean') return;
    updSaving = true;
    D.privUpdate(cur => {
      if (key !== updKey() || !sameCircle()) return null;
      return {...cur, pageUpdOff: !on};
    }, {quiet:true}).then(() => {
      updSaving = false;
      U.store.set(key, on);
      if (U.store.get(pk, null) === on) U.store.del(pk);
      else syncUpd();
    }, () => {
      updSaving = false;
      updRetry = setTimeout(() => { updRetry = 0; syncUpd(); }, 30000);
    });
  }
  V.setPageUpd = (on) => {
    U.store.set(updKey(), !!on);
    U.store.set(updKey()+':pending', !!on);
    syncUpd();
    V.render();
  };
  D.onChange(syncUpd);
  window.addEventListener('online', () => { clearTimeout(updRetry); updRetry = 0; syncUpd(); });
  let autoT = 0;
  function updates() {
    if (!S.me || !V.pageUpdOn()) return [];
    const times = readTimes(false);
    const receipts = new Set(U.store.get(receiptKey(), []));
    const result = [], days = new Map(), auto = [];
    const since = reviewStart();
    for (const n of S.notes.values()) {
      if (!n.page || !S.books.has(n.b) || S.priv?.hidden?.[n.id] || V.isSpoiler(n)) continue;
      const prog = D.prog(n.b);
      if (!prog) continue;
      const read = p => U.rangesHas(prog.seen,p) || U.rangesHas(prog.outP,p);
      if (!read(n.page) || !read(A.Selection.first(n))) continue;
      if (!days.has(n.b)) days.set(n.b,Object.keys(prog).filter(k=>k.startsWith('seen@')).sort());
      const firstDay = days.get(n.b).find(k=>U.rangesHas(prog[k],n.page))?.slice(5);
      const add = (item,rid) => {
        if (!item.at || !item.by || item.by===S.me) return;
        const key = n.id+'/'+(rid||'');
        const day = U.isoKey(item.at);
        if (firstDay && day<firstDay) return;
        // Keep reviewed replies out of the ordinary inbox without showing an archive.
        if (!since || item.at<since) return;
        let fresh = !receipts.has(key) && !S.pageReviews?.seen?.[key];
        // read here, on the page's first day, after it came: already seen (a receipt, so every device agrees)
        const t = times[n.b+'/'+n.page];
        if (fresh && t && item.at < t && (!firstDay || U.isoKey(t) === firstDay)) {
          auto.push(key);
          fresh = false;
        }
        result.push({key,n,rid,by:item.by,at:item.at,fresh});
      };
      add(n);
      for (const r of V.noteReplies(n)) add(r,r.id);
    }
    // written after the draw that found them, never during it
    if (auto.length && !autoT) autoT = setTimeout(() => {
      autoT = 0;
      const had = U.store.get(receiptKey(), []);
      const list = Array.isArray(had) ? had : [];
      const add = auto.filter(k => !list.includes(k) && !S.pageReviews?.seen?.[k]);
      if (!add.length) return;
      U.store.set(receiptKey(), [...list, ...add]);
      syncReviews();
    }, 0);
    return result.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  }
  function splitInbox(items,rows) {
    const grouped = new Set(rows.filter(x=>x.rid).map(x=>x.key));
    return items.filter(x=>!x.rid || !grouped.has(x.nid+'/'+x.rid));
  }
  const noUpdates = () => L('مفيش جديد', 'Nothing new', 'لا جديد');
  V.pageUpdates = (inFeed=false,rows=updates()) => {
    const count = rows.filter(x=>x.fresh).length;
    if (!count) return '';
    return `<button class="page-updates" ${inFeed?'data-act="page-updates"':'data-page-updates'}>${icon('books')}<b>${titlePages()}</b><span>${L.num(count)}</span></button>`;
  };
  function pageCard({key,n,rid,by,at}) {
    const reply=rid && n.replies[rid];
    const kind=reply ? L('ردّ','Reply') : V.kindLabel(n.kind);
    const line=`<span class="nc-k">${kind}</span><span class="nc-pg">${L('ص','p.')} ${A.Selection.label(n)}</span>`;
    const parent=reply && (n.text || A.Selection.said(n));
    const crop=!reply && n.crop;
    const text=reply ? reply.text : n.text || (!crop && A.Selection.said(n));
    return `<li><button type="button" class="ncard compact k-${reply?'note':esc(n.kind)}" data-review="${esc(key)}">
      ${V.newsHead({by,at,book:D.book(n.b),line})}
      ${parent?`<span class="pu-parent" dir="auto">${esc(cutWords(parent,90))}</span>`:''}
      ${crop?`<span class="nc-crop" style="--c:${U.col(n.color)}"><img src="${esc(crop)}" alt="${L('الجزء المظلّل','Highlighted passage')}" loading="lazy"></span>`:''}
      ${text?`<span class="nc-text${!reply&&n.kind==='quote'?' quote':''}" dir="auto">${esc(cutWords(text,240))}</span>`:''}
    </button></li>`;
  }
  V.actions['page-updates'] = () => {
    function draw(body) {
      const list=updates().filter(x=>x.fresh).map(pageCard).join('');
      V.patch(body,list ? `<ul class="pu-list">${list}</ul>` : V.empty(noUpdates(),''));
    }
    V.sheet({
      title:L('إضافات على اللي قريته','Activity on pages you read','إضافات على ما قرأت'),
      onData:draw,
      onMount(body,api) {
        draw(body);
        body.addEventListener('click',e=>{
          const hit=e.target.closest('[data-review]');
          if (!hit) return;
          // Recheck the current page and reply before recording a view, even after a live reorder.
          const x=updates().find(row=>row.fresh && row.key===hit.dataset.review);
          if (!x) return draw(body);
          U.store.set(receiptKey(),[...U.store.get(receiptKey(),[]),x.key]);
          syncReviews();
          V.render();
          // The reviewed card disappears. Give the discussion a stable focus
          // target to return to so Escape still closes the underlying list.
          api.el.querySelector('.sh-head [data-close]').focus({preventScroll:true});
          V.openNote(x.n.id,{rep:x.rid,onPage:api.close});
        });
      }
    });
  };

  // The private-message rows use the same order when they join the list.
  V.inboxOrder = (a, b) => Number(!!b.waiting) - Number(!!a.waiting) || String(b.t).localeCompare(String(a.t));
  V.inboxItems = () => {
    const me = S.me;
    if (!me) return [];
    const out = [];
    // several reactions to one thing (my note, my reply, my finished portion) fold into one row: every emoji used,
    // who (newest first), the newest one's time
    const rxs = new Map();
    const addRx = (key, x) => (rxs.get(key) || rxs.set(key, []).get(key)).push(x);
    for (const n of S.notes.values()) {
      const book = S.books.get(n.b);
      if (!book) continue;
      const replies = V.noteReplies(n);
      const iReplied = replies.some((r) => r.by === me);
      for (const r of replies) {
        if (r.by === me) continue;
        if (n.by === me) out.push({ t: r.at, kind: 'reply', who: r.by, nid: n.id, rid: r.id, text: r.text, book });
        else if (iReplied && replies.find((x) => x.by === me && x.at < r.at)) out.push({ t: r.at, kind: 'thread', who: r.by, nid: n.id, rid: r.id, text: r.text, book });
      }
      if (n.by === me)
        // a like without an emoji (an older app) reads as 👍
        for (const [uid, v] of Object.entries(n.likes || {})) if (v && uid !== me && typeof v === 'string') addRx('n|' + n.id, { t: v, kind: 'like', who: uid, nid: n.id, book, text: n.text || '', e: (n.rx && n.rx[uid]) || '👍' });
      // reactions to my replies; when each was made is in rrx['at:<reply>'][member] (older ones: the reply's time)
      for (const [rid, m] of Object.entries(n.rrx || {})) {
        const r = (n.replies || {})[rid];
        if (!r || r.by !== me) continue;
        const ts = (n.rrx || {})['at:' + rid] || {};
        for (const [uid, e] of Object.entries(m || {})) if (e && uid !== me) addRx('r|' + n.id + '|' + rid, { t: (typeof ts[uid] === 'string' && ts[uid]) || r.at, kind: 'rrx', who: uid, nid: n.id, book, text: r.text || '', e });
      }
    }
    // «اقرا معاهم»: a circle book I don't read never nags me (no nudge, plan change or headings line for it; its
    // «كتاب جديد» line stays: the book page is where «اقرا معاهم» is)
    const notMine = (bid) => !!bid && S.books.has(bid) && !G.reads(S.books.get(bid));
    // A portion reaction's quiet cheer still counts on Today. Its emoji is already a bell line.
    for (const p of S.pokes.values()) if (p.to === me && p.from !== me && p.why !== 'rx' && !(p.kind !== 'cheer' && notMine(p.b))) out.push({ t: p.at, kind: p.kind === 'cheer' ? 'cheer' : 'poke', who: p.from, b: p.b, wid: p.wid, why: p.why || '' });
    const mine = new Set(S.msgs.filter((m) => m.by === me).map((m) => m.id));
    // chapters' discussions were taken out (2026-11-28): replies left in them have nowhere to open
    // a reply past my reach («من غير حرق», a tagged one in «المجلس») shows no words here either
    // notes64 M: a message that mentions me is one line «منشن من …» (also when it answers mine: never two lines)
    for (const m of S.msgs) {
      if (m.by === me || /^hd-/.test(m.ch || '')) continue;
      // a removed book's messages are gone from «المجلس» (and its pages from my reach): none here either (notes67)
      if (!m.b || (m.b !== '_c' && !S.books.has(m.b)) || (m.ref && m.ref.b && !S.books.has(m.ref.b))) continue;
      const men = V.mjMenMe && V.mjMenMe(m);
      if (men || (m.re && mine.has(m.re))) out.push({ t: m.at, kind: men ? 'mention' : 'msgreply', who: m.by, b: (m.ref && m.ref.b) || m.b, ch: m.ch || 'gen', mid: m.id, text: V.mjLock && V.mjLock(m) ? `🔒 ${L('من غير حرق', 'no spoilers', 'بلا حرق')}` : (A.Voice && A.Voice.quote(m)) || (A.Pics ? A.Pics.quote(m) : m.text) });
    }
    for (const b of S.books.values()) if (b.addedBy && b.addedBy !== me && b.addedAt) out.push({ t: b.addedAt, kind: 'book', who: b.addedBy, b: b.id, book: b });
    // headings others put in a book's contents (one line per person, book and day), when I use «الفهرس»
    if (A.Hd && A.Hd.on()) {
      const g = new Map();
      for (const h of (S.heads || new Map()).values()) {
        if (!h || h.by === me || !h.at || !S.books.has(h.b) || notMine(h.b)) continue;
        const k = `${h.by}|${h.b}|${String(h.at).slice(0, 10)}`;
        const x = g.get(k) || { t: h.at, kind: 'heads', who: h.by, b: h.b, book: S.books.get(h.b), n: 0, hs: [] };
        x.n++;
        if (h.at > x.t) x.t = h.at;
        x.hs.push(h);
        g.set(k, x);
      }
      for (const x of g.values()) {
        x.text = x.hs.sort((a, c) => a.page - c.page || a.y - c.y).map((h) => A.Hd.get(h.b, h.id)).filter((h) => h && h.t).slice(0, 3).map((h) => A.Hd.short(A.Hd.title(h))).join(' • ');
        delete x.hs;
        out.push(x);
      }
    }
    // pictures others added (R3): one line per person, book and day; none for a locked one («من غير حرق»)
    if (A.Pics) out.push(...A.Pics.inboxItems(notMine));
    // requests to the admins (asks.js): who may answer them; the requester, the answer
    if (V.reportInbox) out.push(...V.reportInbox());
    if (A.Asks) out.push(...A.Asks.inboxItems());
    // «جلسة الكتاب»: created, moved or cancelled by someone else, for a book I read or one I said «جاي» to
    if (A.Sess) for (const x of A.Sess.events()) if (x.u !== me && (!notMine(x.s.b) || A.Sess.mine(x.s) === 1)) out.push({ t: x.t, kind: x.cx ? 'sesscx' : 'sess', who: x.u, b: x.s.b, book: S.books.get(x.s.b), x });
    for (const t of (S.throws || new Map()).values()) if (t.to === me && t.by !== me && A.Play) out.push({ t: t.at, kind: 'throw', who: t.by, it: t.it, th: t });
    // a plan change or a book's own day off: only for that book's readers
    if (A.Off) for (const o of A.Off.items()) if (o.by !== me && !(o.b && notMine(o.b))) out.push({ t: o.at, kind: 'off', who: o.by, o });
    // notes63 B1-9: suggestions waiting for an admin, or decided for their suggester (v-books.js V.propInbox)
    if (V.propInbox) out.push(...V.propInbox());
    // reactions to my «خلّص الورد / الكتاب»
    for (const r of (S.evrx || new Map()).values()) {
      const [kind, who, b] = String(r.k || '').split('|');
      if (who === me && r.by !== me && r.e) addRx('e|' + r.k, { t: r.at, kind: 'evrx', who: r.by, e: r.e, b, book: S.books.get(b) || (S.gone && S.gone.get(b)), what: kind });
    }
    for (const g of rxs.values()) {
      g.sort((a, c) => String(c.t).localeCompare(String(a.t)));
      out.push(Object.assign({}, g[0], { es: [...new Set(g.map((x) => x.e))], whos: [...new Set(g.map((x) => x.who))] }));
    }
    out.sort(V.inboxOrder);
    return out.slice(0, 60 + out.filter((x) => x.waiting).length);
  };
  /* Seen up to when: this device or any of mine (kept in my private doc too). Never earlier than the newest
     item marked, so a phone whose clock runs behind does not keep the number up. */
  const seenAt = () => {
    const a = U.store.get(seenKey(), '') || '';
    const b = (S.priv && S.priv.inboxSeen) || '';
    return a > b ? a : b;
  };
  const markSeen = (items) => {
    const newest = items.reduce((t, x) => x.t > t ? x.t : t, '');
    const t = newest > U.nowIso() ? newest : U.nowIso();
    U.store.set(seenKey(), t);
    if (D.canWrite() && t > ((S.priv && S.priv.inboxSeen) || '')) D.privUpdate((cur) => Object.assign(cur, { inboxSeen: t })).catch(() => {});
  };
  // one test for «new» everywhere: the bell, the sheet's count and its highlights (notes67)
  const isNew = (x, seen) => !!(x.waiting || (seen && x.t > seen));
  V.inboxUnread = () => {
    const seen = seenAt();
    const rows = updates();
    return splitInbox(V.inboxItems(),rows).filter((x) => isNew(x, seen)).length + rows.filter(x=>x.fresh).length;
  };
  /* First visit on this device: everything so far counts as seen. */
  V.inboxInit = () => {
    if (S.me && !U.store.get(receiptKey()+':since', '')) U.store.set(receiptKey()+':since', U.nowIso());
    if (S.me && !U.store.get(seenKey(), null)) U.store.set(seenKey(), U.nowIso());
    if (S.me) readTimes(true); // notes71 B1: read times older than a week go
    syncReviews();
  };

  const line = (x) => {
    // <bdi> isolates a name or title written in the other script; the «» go inside with the title, so they open
    // and close it in its own direction even when it wraps onto a second line
    const who = `<b><bdi>${esc(D.name(x.who))}</bdi></b>`;
    // today-r4-8: a short title (24 letters at most) never breaks inside «…»: it moves down whole
    const bdiT = (t) => `<bdi${Array.from(String(t || '')).length <= 24 ? ' class="ib-bt"' : ''}>«${esc(t)}»</bdi>`;
    const title = x.book ? bdiT(x.book.title) : '';
    // reactions folded into one row: every emoji, and who (up to three names, else two and «و٢ كمان»)
    // climb 52 r7: the reactions in their own span, drawn from a colour emoji font (😂 came out black and white)
    const es = `<span class="ib-e">${(x.es || [x.e]).join('')}</span>`;
    const nm = (x.whos || [x.who]).map((u) => `<b><bdi>${esc(D.name(u))}</bdi></b>`);
    // today-r4-8: «و» stands a little apart from the bold name before it («عمر ويوسف» read as one word)
    const and = (list) => list.slice(0, -1).join(L('، ', ', ')) + `<span class="ib-and">${L(' و', ' and ')}</span>` + list[list.length - 1];
    const whos = nm.length > 3 ? L(`${nm[0]}، ${nm[1]}<span class="ib-and"> و</span>${L.num(nm.length - 2)} كمان`, `${nm[0]}, ${nm[1]} and ${nm.length - 2} more`, `${nm[0]}، ${nm[1]} و${L.num(nm.length - 2)} غيرهم`) : nm.length > 1 ? and(nm) : who;
    if (typeof x.line === 'function') return x.line(); // a line drawn by its own module (dm.js: «رسالة خاصة من …»)
    switch (x.kind) {
      case 'reply': return L(`رد من ${who} على ملاحظتك في ${title}`, `${who} replied to your note in ${title}`, `رد من ${who} على ملاحظتك في ${title}`);
      // notes67 UI climb area 5 r3-7: the place is «المجلس» now (CLAUDE.md, R1), not «نقاش». r4-1: one line (the
      // quoted words under it say the rest)
      case 'thread': return L(`رد من ${who} على كلامك في المجلس`, `${who} replied to you in the Majlis`, `ردّ ${who} على كلامك في المجلس`);
      case 'like': return L(`${es} من ${whos} على ملاحظتك في ${title}`, `${es} from ${whos} on your note in ${title}`, `${es} من ${whos} على ملاحظتك في ${title}`);
      case 'rrx': return L(`${es} من ${whos} على ردك`, `${es} from ${whos} on your reply`, `${es} من ${whos} على ردك`);
      case 'evrx': return x.what === 'book' ? L(`${es} من ${whos} على إنك خلّصت ${title}`, `${es} from ${whos} on finishing ${title}`, `${es} من ${whos} على إنهائك ${title}`) : L(`${es} من ${whos} على الورد اللي خلّصته`, `${es} from ${whos} on the portion you finished`, `${es} من ${whos} على الورد الذي أنهيته`);
      case 'cheer': {
        if (x.why === 'join' && V.joinLine) return V.joinLine(who, x.b); // «نادي حد من الحلقة» (notes63 B5-3)
        if (x.why !== 'done') return L(`تشجيع من ${who} 👏`, `${who} cheered you on 👏`, `تشجيع من ${who} 👏`);
        const b = S.books.get(x.b);
        const w = b && x.wid ? G.wirds(b).find((y) => y.id === x.wid) : null;
        return L(`تهنئة من ${who}${w ? ` على الورد ${L.num(w.n)}` : ''} 🎉`, `${who} congratulates you${w ? ` on portion ${w.n}` : ''} 🎉`);
      }
      case 'poke': {
        const b = S.books.get(x.b);
        const w = b && x.wid ? G.wirds(b).find((y) => y.id === x.wid) : null;
        return L(`تذكير من ${who} ${w ? `بالورد ${L.num(w.n)}` : 'بالقراية'} 👋`, `${who} nudged you${w ? ` about portion ${w.n}` : ''} 👋`, `تذكير من ${who} ${w ? `بالورد ${L.num(w.n)}` : 'بالقراءة'} 👋`);
      }
      case 'msgreply': {
        // a book's discussion is «المجلس» (owner, 2026-12-04); the circle's own chat keeps its name
        const bk = x.b && x.b !== '_c' ? S.books.get(x.b) : null;
        const bt = bk ? bdiT(bk.title) : '';
        return bk ? L(`رد من ${who} على رسالتك في مجلس ${bt}`, `${who} replied to your message in the Majlis of ${bt}`, `رد من ${who} على رسالتك في مجلس ${bt}`) : L(`رد من ${who} على رسالتك`, `${who} replied to your message`);
      }
      case 'mention': {
        const bk = x.b && x.b !== '_c' ? S.books.get(x.b) : null;
        const bt = bk ? bdiT(bk.title) : '';
        return bk ? L(`منشن من ${who} في مجلس ${bt}`, `Mention from ${who} in the Majlis of ${bt}`, `إشارة من ${who} في مجلس ${bt}`) : L(`منشن من ${who} في المجلس`, `Mention from ${who} in the Majlis`, `إشارة من ${who} في المجلس`);
      }
      case 'book': return L(`كتاب جديد في الحلقة من ${who}: ${title}`, `${who} added a new book: ${title}`, `كتاب جديد في الحلقة من ${who}: ${title}`);
      case 'off': return L(`${who}: ${A.Off.text(x.o)}`, `${who}: ${A.Off.text(x.o)}`);
      case 'heads': return L(`في فهرس ${title}: ${L.count(x.n, 'heading')} من ${who}`, `${who} added ${L.count(x.n, 'heading')} to the contents of ${title}`, `في فهرس ${title}: ${L.count(x.n, 'heading')} من ${who}`);
      case 'pics': return L(`${x.n > 1 ? `${L.count(x.n, 'picture')} جديدة` : 'صورة جديدة'} من ${who} في ${title} 📷`, `${L.count(x.n, 'picture')} from ${who} in ${title} 📷`, `${x.n > 1 ? `${L.count(x.n, 'picture')} جديدة` : 'صورة جديدة'} من ${who} في ${title} 📷`);
      case 'sess':
      case 'sesscx': return A.Sess.inboxLine(x.x, who, title);
      case 'propose': return L(`اقتراح كتاب من ${who}: ${title} — مستني رأيك`, `${who} suggested ${title} — waiting for your say`, `اقتراح كتاب من ${who}: ${title} — بانتظار رأيك`);
      case 'propok': return L(`اقتراحك ${title} اتقبل 🎉`, `Your suggestion ${title} was accepted 🎉`, `قُبل اقتراحك ${title} 🎉`);
      case 'propno': return L(`اقتراحك ${title}: مش دلوقتي`, `Your suggestion ${title}: not now`, `اقتراحك ${title}: ليس الآن`);
      case 'ask':
      case 'askans': return A.Asks.inboxLine(x, who, title);
      case 'throw': { const g = A.Play.glyph(A.Play.item(x.it, x.th)[1]), n = A.Play.itemName(x.it); return L(`${n} ${g} من ${who}`.trim(), `${n} ${g} from ${who}`.trim()); }
    }
    return '';
  };
  const ICON = { ask: 'hand', askans: 'hand', propose: 'vote', propok: 'check', propno: 'vote', sess: 'clock', sesscx: 'clock', pics: 'image', heads: 'list', reply: 'chat', thread: 'chat', like: 'heart', cheer: 'cheer', poke: 'hand', msgreply: 'chat', mention: 'at', book: 'books', throw: 'sparkle', off: 'calendar', rrx: 'heart', evrx: 'heart' };

  /* climb 52 r7: a quoted note ends on a whole word («…أهم من الإجابة…», never «الإجابة الـ…»): cut at a space here,
     then, once drawn, words come off the end until the line fits (fitWords) */
  const cutWords = (s, n) => {
    s = s.replace(/\s+/g, ' ').trim();
    if (s.length <= n) return s;
    const sp = s.lastIndexOf(' ', n);
    return s.slice(0, sp > n * 0.6 ? sp : n) + '…';
  };
  const fitWords = (root) => root.querySelectorAll('.inbox .ib-q').forEach((q) => {
    if (q.scrollWidth <= q.clientWidth + 1) return;
    const ws = q.textContent.replace(/…$/, '').split(' ');
    while (ws.length > 1) {
      ws.pop();
      q.textContent = ws.join(' ').replace(/[\s،,.:؛]+$/, '') + '…';
      if (q.scrollWidth <= q.clientWidth + 1) break;
    }
  });

  V.openInbox = () => {
    if (A.Use) A.Use.hit('inbox.open');
    const seen = seenAt();
    const rows = updates();
    const items = splitInbox(V.inboxItems(),rows);
    markSeen(items);
    V.seePokes();
    V.render();
    const fresh = items.filter((x) => isNew(x, seen)).length;
    const onToday = V.myPokes().length;
    /* n68 idea 22: the list is split by day: the first row of each day carries its words («النهارده / امبارح», a
       weekday this week, else the date: V.dayLine, as «المجلس») as a pill on a line above it (`data-day`, drawn by
       CSS, so a row stays one <li>). Open requests (waiting for me) stay on top with no line. */
    let lastDay = '';
    const dayOf = (x) => {
      if (x.waiting || !V.dayLine) return '';
      const k = U.isoKey(x.t) || '';
      if (!k || k === lastDay) return '';
      lastDay = k;
      return V.dayLine(k);
    };
    const days = items.map(dayOf);
    let pageRow = V.pageUpdates(false,rows);
    const emptyInbox = () => V.empty(noUpdates(), L('هنا هتلاقي الردود والتشجيع.', 'Replies and cheers show up here.', 'هنا تجد الردود والتشجيع.'));
    V.sheet({
      title: `${icon('bell')} ${L('الجديد ليك', 'For you', 'الجديد لك')}`,
      top: true,
      needs: items.some(x => x.kind === 'report') ? () => S.canEdit : null,
      html: pageRow + (items.length
        ? `<ul class="inbox">${items
            .map(
              // climb 52 r2: the kind is a small edged badge on the face's corner (it gave back a column of width).
              // today-r2-3: who and what take the whole width; the quoted words and the time share the small line under
              // it (the time held a column the card's full height, so titles wrapped onto a third line)
              (x, i) => `<li${x.waiting ? ' data-wait="1"' : ''}${days[i] ? ` data-day="${esc(days[i])}"` : ''} class="${isNew(x, seen) ? 'new' : ''}${x.kind === 'ask' ? ' ib-ask' : ''}${days[i] ? ' ib-dl' : ''}"><button data-i="${i}"><span class="ib-av">${x.av || D.avatar(x.who, 'md')}<span class="ib-ic k-${x.kind}">${icon(ICON[x.kind] || x.ic || 'chat')}</span></span><span class="ib-t"><span class="ib-l">${line(x)}</span><span class="ib-m">${x.text ? `<small class="ib-q" dir="auto">${esc(cutWords(String(x.text), 140))}</small>` : ''}<small class="ib-when">${L.ago(x.t)}</small></span></span></button>${x.kind === 'ask' && A.Asks ? A.Asks.inboxActs(x) : ''}</li>`
            )
            .join('')}</ul>`
        : pageRow ? '' : emptyInbox()),
      onData(body,api) {
        // Leave the ordinary notification buttons and their indices intact.
        const next = V.pageUpdates();
        if (next === pageRow) return;
        pageRow = next;
        const old = body.querySelector('[data-page-updates]');
        const focused = old && old === document.activeElement;
        if (!items.length) V.patch(body, next || emptyInbox());
        else if (old && next) old.outerHTML = next;
        else if (old) old.remove();
        else body.insertAdjacentHTML('afterbegin', next);
        if (focused) (body.querySelector('[data-page-updates]') || api.el.querySelector('.sh-head [data-close]')).focus({preventScroll:true});
      },
      onMount: (body, api) => {
        // final-p-2: the foot's 16px fade only while more rows are below (at the end the last row shows whole)
        const more = () => body.classList.toggle('ib-more', body.scrollTop + body.clientHeight < body.scrollHeight - 2);
        body.addEventListener('scroll', more, { passive: true });
        requestAnimationFrame(more);
        requestAnimationFrame(() => fitWords(body));
        // notes67 UI climb area 5 r1-10: «علّم الكل اتقرا» is a small edged pill in the header between the title and ×,
        // only while something is new here or waits on «اليوم» (the same action; the row above the list is gone)
        const head = api.el.querySelector('.sh-head');
        if (items.length && (fresh || onToday) && head) {
          const all = document.createElement('button');
          all.type = 'button';
          all.className = 'ib-allp';
          all.dataset.all = '';
          all.innerHTML = `${icon('check')}<span>${L('علّم الكل اتقرا', 'Mark all as read', 'علّم الكل كمقروء')}</span>`;
          head.insertBefore(all, head.querySelector('[data-close]'));
          all.addEventListener('click', () => {
            // everything read: the highlights here go, and the cheers and nudges waiting on «اليوم» too
            body.querySelectorAll('.inbox li.new').forEach((li) => {
              if (!li.dataset.wait) li.classList.remove('new'); // what still waits for me stays lit, as the bell counts it
            });
            all.remove();
            more();
            V.dismissAllPokes();
            U.toast(L('تمام، كله اتقرا ✓', 'All caught up ✓', 'تم، قُرئ كل شيء ✓'));
          });
        }
        body.addEventListener('click', (e) => {
          if (e.target.closest('[data-page-updates]')) { api.close(); return V.actions['page-updates'](); }
          const ak = e.target.closest('[data-ask-yes], [data-ask-no]');
          if (ak && A.Asks) return A.Asks.inboxClick(ak, api);
          const b = e.target.closest('[data-i]');
          if (!b) return;
          const x = items[+b.dataset.i];
          api.close();
          if (typeof x.go === 'function') return x.go(); // its own module opens it (dm.js: the thread)
          if ((x.kind === 'ask' || x.kind === 'askans') && A.Asks) return A.Asks.tap(x);
          if (x.pid && V.openProps) V.openProps(); // a suggestion: «كتبنا» at the suggestions
          else if (x.nid) V.openNote(x.nid, x.rid ? { rep: x.rid } : {}); // a reply: the list opens at it
          // «المجلس»: the whole stream, at that reply, lit
          else if (x.kind === 'msgreply' || x.kind === 'mention') V.openMajlis ? V.openMajlis(null, null, x.mid) : V.go('circle', { seg: 'chat' });
          else if (x.kind === 'poke' && x.b && S.books.has(x.b)) A.R.open(x.b);
          else if (x.kind === 'throw' && A.Play) A.Play.throwSheet(x.who);
          else if (x.kind === 'heads' && A.Hd && D.book(x.b)) A.Hd.sheet(x.b);
          else if ((x.kind === 'sess' || x.kind === 'sesscx') && S.books.has(x.b) && V.openMajlis) V.openMajlis(x.b);
          else if (x.kind === 'pics' && S.books.has(x.b)) V.go('book-' + x.b, { tab: 'pics' });
          else if (x.kind === 'off') x.o && x.o.kind === 'plan' && S.books.has(x.o.b) ? V.go('book-' + x.o.b, { tab: 'plan' }) : V.offSheet();
          else if (x.b && S.books.has(x.b)) V.go('book-' + x.b);
          else V.go('home');
        });
      },
    });
  };
  V.actions.inbox = () => V.openInbox();
})();
