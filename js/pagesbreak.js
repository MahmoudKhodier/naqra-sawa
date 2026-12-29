/* «الصفحات دي من إيه؟» (notes67; the owner's pick: Opus's form أ, with Fable's day tap «هـ» and the stats bars by
   book «ز»). A pages number with a small ‹ opens one short sheet: the total with a thin bar coloured by book, an edged
   row per book (cover, title, «ص ٢١٦–٣٣٣ • ٤ أيام», the count at the end, «١٩ برّه التطبيق» as a small tag), a
   grey «كتب تانية» row (books this viewer can't see) and a grey «من غير تفصيل» row (days from before the split),
   then «تمام». A row opens the book page. Sideways and on laptops it is a side panel at the screen's end.
   Numbers from G.pagesBreak (game.js); the rows always add up to the number that was tapped. The week's «الأوراد
   اللي خلصت» opens the same sheet with portions (V.wirdsSheet). */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, D, S, G, V } = A;
  const esc = U.esc;
  const icon = U.icon;

  // the unit after a number shown on its own («صفحة», «صفحات» for 3–10; as the stats card's tiles)
  const unitOf = (noun) => (n) => {
    const m = n >= 3 ? n : L.isAr() ? 100 : n === 1 ? 1 : 2;
    return L.count(m, noun).replace(L.num(m), '').trim();
  };
  // ‹ beside a number: the app's forward chevron, small
  V.pbGo = () => icon('fwd', 'flip-rtl pb-go');

  const span = (r) => {
    if (!r.length) return '';
    const one = ([a, b]) => (a === b ? L.num(a) : `${L.num(a)}–${L.num(b)}`);
    const t = r.length <= 2 ? r.map(one).join(L('، ', ', ')) : one([r[0][0], r[r.length - 1][1]]);
    return `<span class="pb-pp">${L('ص', 'p.', 'ص')} ${t}</span>`;
  };
  const faces = (set) => {
    const us = [...set];
    return `<span class="pb-faces">${us.slice(0, 4).map((u) => D.avatar(u, 'xs')).join('')}${us.length > 4 ? `<small>+${L.num(us.length - 4)}</small>` : ''}</span>`;
  };
  const sideNow = () => {
    const w = innerWidth, h = innerHeight;
    return (w > h && w >= 640) || w >= 900;
  };

  /* The sheet: {title, face, total, unit, sub, rows: [{b, n, line}], greys: [{ic, t, s, n, c}]} */
  function render(o) {
    const unit = o.unit || unitOf('page');
    const parts = o.rows.map((r) => ({ n: r.n, c: G.bookCol(r.b) })).concat(o.greys.map((g) => ({ n: g.n, c: g.c })));
    const bar = o.total ? `<div class="pb-bar" aria-hidden="true">${parts.map((p) => `<i style="flex:${p.n};background:${p.c}"></i>`).join('')}</div>` : '';
    const count = (n) => `<span class="pb-n"><b>${L.num(n)}</b><small>${unit(n)}</small></span>`;
    const rows = o.rows.map((r) => {
      const bk = D.book(r.b) || S.books.get(r.b) || {};
      const lock = D.isPrivate(r.b) ? `<span class="pb-lk" title="${L('ليك لوحدك', 'Only yours', 'لك وحدك')}">🔒</span>` : '';
      const label = `${bk.title || ''}: ${L.count(r.n, o.noun || 'page')}`;
      return `<li><button type="button" class="pb-row" data-act="pb-book" data-b="${esc(r.b)}" style="--bc:${G.bookCol(r.b)}" aria-label="${esc(label)}">${V.cover(bk, 'xs')}<span class="pb-t"><span class="pb-tt"><b dir="auto">${esc(bk.title || '')}</b>${lock}</span><small>${r.line}</small></span>${count(r.n)}${V.pbGo()}</button></li>`;
    });
    for (const g of o.greys) {
      const acts = g.acts && g.acts.length > 1 ? `<ul class="pb-acts">${g.acts.map((a) => `<li><span>${a.t}</span><span class="pa-n">${L.num(a.n)}</span><span class="pa-x">${L.signed(a.xp)}</span></li>`).join('')}</ul>` : `<small>${g.s}</small>`;
      rows.push(`<li><div class="pb-row${g.plain ? ' kind' : ' grey'}${g.acts && g.acts.length > 1 ? ' has-acts' : ''}" style="--bc:${g.c}"><span class="pb-ic" aria-hidden="true">${g.ic}</span><span class="pb-t"><b>${g.t}</b>${acts}</span>${count(g.n)}</div></li>`);
    }
    const side = sideNow() ? (document.documentElement.dir === 'rtl' ? 'l' : 'r') : '';
    return V.sheet({
      title: `${o.face ? `<span class="pb-face">${o.face}</span>` : ''}<span>${o.title}</span>`,
      cls: 'pb-sheet',
      side,
      html: `<div class="pb">
        <p class="pb-tot"><b>${V.digits ? V.digits(L.num(o.total)) : L.num(o.total)}</b><small>${[unit(o.total), o.sub].filter(Boolean).join(' • ')}</small></p>
        ${bar}
        ${rows.length ? `<ul class="pb-rows">${rows.join('')}</ul>` : `<p class="muted pb-none">${L('مفيش حاجة في الفترة دي', 'Nothing in this period', 'لا شيء في هذه الفترة')}</p>`}
        ${o.foot || ''}
        <button class="btn full" data-close autofocus>${L('تمام', 'OK', 'حسنًا')}</button>
      </div>`,
    });
  }

  /* Pages: o = {who: uid | 'all', from, to, out, raw, title, sub, face, oneDay} */
  V.pagesSheet = (o) => {
    const br = G.pagesBreak(o.who, o.from || '', o.to || '', { out: !!o.out, raw: !!o.raw });
    const all = o.who === 'all';
    const rows = br.books.map((r) => {
      const out = r.out ? `<span class="pb-out">${r.app ? L(`${L.num(r.out)} برّه التطبيق`, `${r.out} outside the app`, `${L.num(r.out)} خارج التطبيق`) : L('برّه التطبيق', 'outside the app', 'خارج التطبيق')}</span>` : '';
      const bits = all ? [faces(r.who)] : [span(r.ranges), o.oneDay ? '' : L.count(r.days.size, 'day', 'nom')];
      return { b: r.b, n: r.n, line: bits.filter(Boolean).join('<i class="pb-dot">•</i>') + out };
    });
    const greys = [];
    if (br.other) greys.push({ ic: '🔒', t: L('كتب تانية', 'Other books', 'كتب أخرى'), s: L('برّه الحلقة دي أو من غير تفصيل', 'Outside this circle, or not split', 'خارج هذه الحلقة أو دون تفصيل'), n: br.other, c: 'var(--pb-grey)' });
    if (br.unsplit) greys.push({ ic: '…', t: L('صفحات من غير تفصيل', 'Pages without a breakdown', 'صفحات دون تفصيل'), s: L(`بدأنا نسجّل كل كتاب لوحده ${L.dayShort(G.SEEN_V)}`, `We started tracking each book separately on ${L.dayShort(G.SEEN_V)}`, `بدأنا تسجيل كل كتاب على حدة في ${L.dayShort(G.SEEN_V)}`), n: br.unsplit, c: 'var(--pb-grey2)' });
    return render({ title: o.title, face: o.face, sub: o.sub, total: br.total, rows, greys, foot: o.foot });
  };

  /* A member's XP on «الصدارة», by kind (owner, 2026-12-25: «يبقي مفصل واخده من ايه»): G.xpBreak's groups, biggest
     first, each with what it counted; the rows add up to the board's number. mode: 'week' | 'all'. */
  // «صندوق واحد / صندوقين / ٣ صناديق / ١١ صندوق» (and the English plain count)
  const many = (n, en, [one, two, few, lot]) => (L.isAr() ? (n === 1 ? one : n === 2 ? two : `${L.num(n)} ${n <= 10 ? few : lot}`) : `${n} ${en}`);
  const XP_KIND = {
    read: ['scroll', '#3552b3', () => L('قراية الصفحات', 'Reading pages', 'قراءة الصفحات'), (c) => [L.count(c.pages, 'page')]],
    wird: ['check', '#1f9a6c', () => L('الأوراد', 'Portions', 'الأوراد'), (c) => [c.wird && L.count(c.wird, 'wird'), c.onTime && L(`${c.onTime === 1 ? 'واحد' : L.num(c.onTime)} في الميعاد`, `${c.onTime} on time`, `${c.onTime === 1 ? 'واحد' : L.num(c.onTime)} في الموعد`), c.first && (L.isAr() ? `الأول ${many(c.first, '', ['مرة', 'مرتين', 'مرات', 'مرة'])}` : `first ${c.first}×`)]],
    book: ['trophy', '#7a56c6', () => L('كتب خلصت', 'Books finished', 'كتب أُنهيت'), (c) => [L.count(c.book, 'book')]],
    talk: ['chat', '#c2477f', () => L('ملاحظات وكلام', 'Notes and talk', 'ملاحظات ونقاش'), (c) => [(c.note || c.take) && L.count((c.note || 0) + (c.take || 0), 'note'), c.reply && L.count(c.reply, 'reply'), c.liked && many(c.liked, 'likes', ['إعجاب واحد', 'إعجابين', 'إعجابات', 'إعجاب']), c.cheer && L.count(c.cheer, 'cheer')]],
    quests: ['chest', '#d08a1f', () => L('مهام اليوم والصناديق', 'Daily quests and chests', 'مهام اليوم والصناديق'), (c) => [c.quests && L.count(c.quests, 'day'), (c.chest || c.bigchest) && many((c.chest || 0) + (c.bigchest || 0), 'chests', ['صندوق واحد', 'صندوقين', 'صناديق', 'صندوق'])]],
    boss: ['bolt', '#c0592f', () => L('الفوز في الملعب', 'Playground wins', 'الفوز في الملعب'), (c) => [L.count(c.boss, 'week')]],
    shelf: ['shelf', '#1d8ea3', () => L('المكتبة والآراء', 'Shelf and reviews', 'المكتبة والآراء'), (c) => [(c.shelf || c.import) && L.count((c.shelf || 0) + (c.import || 0), 'book'), c.review && many(c.review, 'reviews', ['رأي واحد', 'رأيين', 'آراء', 'رأي'])]],
    head: ['hl', '#7b8a2b', () => L('الفهرس', 'The index', 'الفهرس'), (c) => [L.count(c.head, 'heading')]],
    gold: ['sparkle', '#b8902a', () => L('الصفحة الذهبية', 'Golden pages', 'الصفحة الذهبية'), (c) => [L.isAr() ? many(c.gold, '', ['مرة', 'مرتين', 'مرات', 'مرة']) : `${c.gold}×`]],
    other: ['more', 'var(--pb-grey)', () => L('حاجات تانية', 'Other', 'أخرى'), () => []],
  };
  /* Every action that gives XP, by name (owner, 2026-12-25: «كل حاجه بتدي xp تتحلل» — how many notes, quotes,
     highlights…): a group with two or more lists each one, its count and the XP it brought. */
  const XP_ACT = {
    pages: () => L('صفحات قريتها', 'Pages read', 'صفحات قرأتها'),
    wird: () => L('أوراد خلصت', 'Portions finished', 'أوراد أُنهيت'),
    onTime: () => L('في الميعاد', 'On time', 'في الموعد'),
    first: () => L('الأول في الورد', 'First to finish', 'الأول في الورد'),
    book: () => L('كتب خلصت', 'Books finished', 'كتب أُنهيت'),
    'note.note': () => L('ملاحظات', 'Notes', 'ملاحظات'),
    'note.quote': () => L('اقتباسات', 'Quotes', 'اقتباسات'),
    'note.hl': () => L('تظليلات', 'Highlights', 'تظليلات'),
    'note.q': () => L('أسئلة', 'Questions', 'أسئلة'),
    'note.ink': () => L('خط إيد', 'Handwriting', 'خط اليد'),
    'note.pic': () => L('صور', 'Pictures', 'صور'),
    take: () => L('خلاصات', 'Takeaways', 'خلاصات'),
    firstReply: () => L('أول رد على صاحبك', 'First reply to a friend', 'أول رد على زميل'),
    carry: () => L('سند الحلقة', 'Team MVP', 'نجم الحلقة'),
    reply: () => L('ردود', 'Replies', 'ردود'),
    liked: () => L('إعجابات وصلتك', 'Likes received', 'إعجابات وصلتك'),
    cheer: () => L('تشجيع لصحابك', 'Cheers sent', 'تشجيع للأصحاب'),
    quests: () => L('أيام المهام كاملة', 'Days with every quest', 'أيام المهام كاملة'),
    bonus: () => L('المهمة الإضافية', 'Bonus quests', 'المهمة الإضافية'),
    chest: () => L('صناديق', 'Chests', 'صناديق'),
    bigchest: () => L('الصندوق الكبير', 'Big chests', 'الصندوق الكبير'),
    boss: () => L('أسابيع فوز', 'Weeks won', 'أسابيع فوز'),
    shelf: () => L('كتب على الرف', 'Books on the shelf', 'كتب على الرف'),
    import: () => L('كتب جت من برّه', 'Imported books', 'كتب مستوردة'),
    review: () => L('آراء', 'Reviews', 'آراء'),
    head: () => L('عناوين الفهرس', 'Headings', 'عناوين الفهرس'),
    gold: () => L('الصفحة الذهبية', 'Golden pages', 'الصفحة الذهبية'),
  };
  const ACT_ORDER = Object.keys(XP_ACT);
  V.xpSheet = (uid, mode, o = {}) => {
    const br = G.xpBreak(uid, mode);
    const greys = br.rows.map((r) => {
      const [ic, c, t, line] = XP_KIND[r.k] || XP_KIND.other;
      const acts = Object.entries(r.d || {})
        .sort(([a], [b]) => (ACT_ORDER.indexOf(a) + 1 || 99) - (ACT_ORDER.indexOf(b) + 1 || 99))
        .map(([a, v]) => ({ k: a, t: (XP_ACT[a] || XP_KIND.other[2])(), n: v.n, xp: v.xp }));
      return { plain: true, ic: icon(ic), c, t: t(), s: line(r.c).filter(Boolean).join(' • '), n: r.n, acts };
    });
    return render({ title: o.title, face: o.face, sub: o.sub, total: br.total, rows: [], greys, unit: () => 'XP', foot: o.foot });
  };

  /* The week's finished portions («الأوراد اللي خلصت»), by book: «الورد ٤، ٥، ٦» and who marked them. */
  V.wirdsSheet = (ws, title, we = U.addDays(ws, 6)) => {
    const by = new Map();
    let total = 0, other = 0;
    for (const p of S.prog.values()) {
      if (!S.members.has(p.u)) continue;
      for (const [wid, t] of Object.entries(p.done || {})) {
        const k = t && U.isoKey(t);
        if (!k || k < ws || k > we) continue;
        total++;
        const book = S.books.get(p.b);
        if (!book) {
          other++;
          continue;
        }
        const r = by.get(p.b) || by.set(p.b, { b: p.b, n: 0, ks: new Set(), who: new Set() }).get(p.b);
        r.n++;
        r.who.add(p.u);
        const i = G.wirds(book).findIndex((w) => w.id === wid);
        if (i >= 0) r.ks.add(i + 1);
      }
    }
    const rows = [...by.values()].sort((a, b) => b.n - a.n).map((r) => {
      const ks = [...r.ks].sort((a, b) => a - b);
      const names = ks.length ? `<span>${L('الورد', ks.length > 1 ? 'Portions' : 'Portion', 'الورد')} ${(ks.length > 6 ? ks.slice(0, 5) : ks).map((k) => L.num(k)).join(L('، ', ', '))}${ks.length > 6 ? '…' : ''}</span>` : '';
      return { b: r.b, n: r.n, line: names + faces(r.who) };
    });
    const greys = other ? [{ ic: '…', t: L('كتب اتشالت', 'Removed books', 'كتب أُزيلت'), s: L('مش في الحلقة دلوقتي', 'No longer in the circle', 'لم تعد في الحلقة'), n: other, c: 'var(--pb-grey)' }] : [];
    return render({ title, total, rows, greys, unit: unitOf('wird'), noun: 'wird' });
  };

  const weekSpan = (a, b) => {
    const year = (d) => L.num(+d.slice(0, 4), { useGrouping: false });
    if (a.slice(0, 4) !== b.slice(0, 4)) return `${L.dayShort(a)} ${year(a)} – ${L.dayShort(b)} ${year(b)}`;
    const span = a.slice(0, 7) === b.slice(0, 7) ? `${L.num(+a.slice(8))}–${L.dayShort(b)}` : `${L.dayShort(a)} – ${L.dayShort(b)}`;
    return a.slice(0, 4) === U.today().slice(0, 4) ? span : `${span} ${year(b)}`;
  };
  /* The week's pages: the circle (data-who="all") or one member, from the week sheet and the boss card. */
  V.actions['pb-week'] = (a) => {
    if (A.Play && A.Play._replaying && A.Play._replaying()) return; // a tap on the arena skips the replay first
    const ws = a.dataset.ws || U.weekStart();
    const who = a.dataset.who || S.me;
    const we = a.dataset.we || U.addDays(ws, 6), sub = weekSpan(ws, we);
    if (who === 'all') return V.pagesSheet({ who, from: ws, to: we, out: true, raw: true, sub, title: L('صفحات الحلقة', "The circle's pages", 'صفحات الحلقة'), foot: A.Play && we === U.addDays(ws, 6) ? A.Play.thrownLine(ws) : '' });
    V.pagesSheet({ who, from: ws, to: we, out: true, raw: true, sub: a.dataset.activity ? sub + ' · ' + esc(a.dataset.activity) : sub, face: D.avatar(who, 'sm'), title: who === S.me ? L('صفحاتك', 'Your pages', 'صفحاتك') : L(`صفحات <bdi>${esc(D.name(who))}</bdi>`, `<bdi>${esc(D.name(who))}</bdi>'s pages`, `صفحات <bdi>${esc(D.name(who))}</bdi>`) });
  };
  /* the profile's «من البداية»: every day, by book */
  V.actions['pb-all'] = (a) => {
    const uid = a.dataset.uid || S.me;
    V.pagesSheet({ who: uid, title: uid === S.me ? L('صفحاتك من البداية', 'Your pages, all time', 'صفحاتك منذ البداية') : L(`صفحات <bdi>${esc(D.name(uid))}</bdi> من البداية`, `<bdi>${esc(D.name(uid))}</bdi>'s pages, all time`, `صفحات <bdi>${esc(D.name(uid))}</bdi> منذ البداية`), face: uid === S.me ? '' : D.avatar(uid, 'sm') });
  };
  V.actions['pb-wirds'] = (a) => {
    const ws = a.dataset.ws || U.weekStart();
    const we = a.dataset.we || U.addDays(ws, 6), sp = weekSpan(ws, we);
    V.wirdsSheet(ws, L(`الأوراد اللي خلصت • ${sp}`, `Portions done • ${sp}`, `الأوراد المنجزة • ${sp}`), we);
  };
  // the boss card's hits are tiles inside the arena (role=button): Enter and Space press them
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.pb-hit')) {
      e.preventDefault();
      e.target.click();
    }
  });
  V.actions['pb-book'] = (a) => {
    const b = a.dataset.b;
    V.sheets.slice().forEach((s) => s.close());
    if (!D.book(b)) return;
    // a book of my own has no book page: it opens as from «مكتبتي» (the reader; a paper book's «وصلت لصفحة كام؟»)
    if (D.isPrivate(b) && A.R && A.R.open) return A.R.open(b);
    V.go('book-' + b);
  };
})();
