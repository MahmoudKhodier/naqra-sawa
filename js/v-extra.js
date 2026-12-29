/* Extras: reading-session summary, weekly recap, streak protection notices, Hijri dates,
   a getting-started checklist and reading-plan presets. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;

  /* The reward logic lives with Today's quests; give its one-time reveal the same character as the arena. */
  const openChest = V.actions.chest;
  V.actions.chest = () => {
    openChest();
    const chest = document.querySelector('.sheet.celebrate .chest-open');
    if (!chest) return;
    chest.innerHTML = '<i class="lot" data-lot="1f381" data-key="chest-prize" data-fb="🎁"></i>';
    // the saying opens its own card (no label over it), its author under it
    if (A.Lot) A.Lot.mount(chest);
  };

  /* ---------- time ---------- */
  L.duration = (secs) => {
    const m = Math.round((secs || 0) / 60);
    if (m < 60) return L.count(Math.max(m, secs ? 1 : 0), 'minute');
    const h = Math.floor(m / 60), r = m % 60;
    return r ? L(`${L.count(h, 'hour')} و${L.count(r, 'minute')}`, `${h} h ${r} min`) : L.count(h, 'hour');
  };

  /* Short, for tiles: «٢ س ١٧ د», «٤٥ د», "2h 17m"; from 10 hours on the hours alone («١٢ س», «١٢٨ س»). */
  L.durShort = (secs) => {
    const m = Math.round((secs || 0) / 60);
    if (m >= 600) return L(`${L.num(Math.round(m / 60))} س`, `${Math.round(m / 60)}h`, `${L.num(Math.round(m / 60))} س`);
    const h = Math.floor(m / 60), r = m % 60;
    if (!h) return L(`${L.num(Math.max(m, secs ? 1 : 0))} د`, `${Math.max(m, secs ? 1 : 0)}m`, `${L.num(Math.max(m, secs ? 1 : 0))} د`);
    return r ? L(`${L.num(h)} س ${L.num(r)} د`, `${h}h ${r}m`, `${L.num(h)} س ${L.num(r)} د`) : L(`${L.num(h)} س`, `${h}h`, `${L.num(h)} س`);
  };

  /* ---------- Hijri calendar ---------- */
  /* n68 أفكار ١٢: the Hijri date's numbers are the app's own (`L.num`, the digits chosen in Settings, as the date
     beside it), whatever the phone's calendar data gives; in English the months that carry Roman numerals («Jumada II»,
     whose «II» read as another face) are named in words («Jumada al-Akhira»), as the Arabic names are */
  const EN_MONTH = { 'Rabi I': 'Rabi al-Awwal', 'Rabi II': 'Rabi al-Thani', 'Jumada I': 'Jumada al-Ula', 'Jumada II': 'Jumada al-Akhira' };
  const hjParts = (fmt, k) =>
    fmt.formatToParts(U.parseD(k || U.today())).map((p) => {
      if (p.type === 'day') return L.num(+String(p.value).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
      if (p.type === 'year') return L.num(+String(p.value).replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)), { useGrouping: false });
      if (p.type === 'month' && !L.isAr()) return EN_MONTH[String(p.value).replace(/[ʻʿ'’]/g, '')] || p.value;
      return p.value;
    }).join('');
  let hfmt = null;
  L.hijri = (k) => {
    try {
      hfmt = hfmt && hfmt.lang === L.lang() + L.digits() ? hfmt : Object.assign(new Intl.DateTimeFormat(L.isAr() ? 'ar-SA-u-ca-islamic-umalqura-nu-' + L.digits() : 'en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }), { lang: L.lang() + L.digits() });
      return hjParts(hfmt, k);
    } catch (e) {
      return '';
    }
  };
  let hsfmt = null;
  L.hijriShort = (k) => {
    try {
      hsfmt = hsfmt && hsfmt.lang === L.lang() + L.digits() ? hsfmt : Object.assign(new Intl.DateTimeFormat(L.isAr() ? 'ar-SA-u-ca-islamic-umalqura-nu-' + L.digits() : 'en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long' }), { lang: L.lang() + L.digits() });
      return hjParts(hsfmt, k);
    } catch (e) {
      return '';
    }
  };
  V.showHijri = () => U.store.get('hijri', true);

  /* ---------- reading-session summary (after closing the reader) ---------- */
  V.sessionSummary = ({ bookId, pages, secs }) => {
    const b = D.book(bookId);
    if (!b || !D.joined()) return;
    const s = G.of(S.me);
    const w = G.myCurrent(b);
    const prog = D.prog(bookId);
    let wird = '';
    if (w) {
      const total = w.to - w.from + 1;
      const seen = G.readIn(b, prog, w.from, w.to, 'app');
      wird = `<div class="ss-wird">${V.star(L.num(w.n), 'gold sm')}<div><b>${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`)}</b>${V.bar(seen / total, seen >= total ? 'jade' : 'gold')}<small>${L(`${L.num(seen)} من ${L.count(total, 'page')}`, `${seen} of ${total} pages`)} • ${L.due(w.due)}</small></div>
        ${seen >= Math.max(1, total - 1) && D.canWrite() ? `<button class="btn jade sm" data-act="mark-wird" data-b="${esc(b.id)}" data-w="${esc(w.id)}" data-close>${icon('check')}${L('خلّصته', 'Done', 'أنهيته')}</button>` : ''}</div>`;
    }
    V.sheet({
      title: L('جلسة قراية ✓', 'Reading session ✓', 'جلسة قراءة ✓'),
      cls: 'celebrate',
      html: `<div class="ss">
        <p class="ss-book" dir="auto">${esc(b.title)}</p>
        <div class="ss-stats">
          <div><b>${L.num(pages)}</b><small>${L('صفحة جديدة', 'new pages')}</small></div>
          <div><b>${L.num(Math.max(1, Math.round(secs / 60)))}</b><small>${L('دقيقة', 'minutes')}</small></div>
          <div class="gold-t"><b>+${L.num(pages * G.XP.page)}</b><small>XP</small></div>
        </div>
        ${s.streak ? `<p class="ss-streak">${icon('flame')}${L(`سلسلتك ${L.count(s.streak, 'day')}`, `Streak: ${L.count(s.streak, 'day')}`, `سلسلتك ${L.count(s.streak, 'day', 'nom')}`)}${s.freezes ? ` • ${icon('snow')}${L(`حماية ×${L.num(s.freezes)}`, `${s.freezes} freeze${s.freezes > 1 ? 's' : ''}`)}` : ''}</p>` : ''}
        ${wird}
        <button class="btn gold full" data-close autofocus>${L('تمام', 'Nice', 'رائع')}</button>
      </div>`,
    });
  };

  /* ---------- weekly recap (first visit of a new week) ---------- */
  V.weeklyRecap = () => {
    const s = G.of(S.me);
    const rows = [...G.all().values()].filter((x) => S.members.has(x.uid)).sort((a, b) => b.prevWeek - a.prevWeek);
    const rank = rows.findIndex((x) => x.uid === S.me) + 1;
    const top = rows[0];
    const prevStart = U.addDays(U.weekStart(), -7);
    let best = null;
    for (const n of S.notes.values()) {
      const d = U.isoKey(n.at);
      if (d < prevStart || d >= U.weekStart() || !n.text) continue;
      const likes = V.likeCount(n);
      if (!best || likes > best.likes) best = { n, likes };
    }
    const groupPages = rows.reduce((t, x) => t + x.pagesPrevWeek, 0);
    V.sheet({
      title: L('ملخّص الأسبوع اللي فات', "Last week's recap", 'ملخّص الأسبوع الماضي'),
      cls: 'celebrate',
      html: `<div class="recap">
        ${rank ? V.star(L.num(rank), rank === 1 ? 'gold huge spin-in' : 'lapis big') : ''}
        <h2>${rank === 1 ? L('كنت الأول في الحلقة! 🏆', 'You topped the circle! 🏆') : rank ? L(`المركز ${L.num(rank)} من ${L.num(rows.length)}`, `#${rank} of ${rows.length}`) : ''}</h2>
        <div class="ss-stats">
          <div><b>${L.num(s.pagesPrevWeek)}</b><small>${L('صفحة قريتها', 'pages you read', 'صفحة قرأتها')}</small></div>
          <div class="gold-t"><b>${L.num(s.prevWeek)}</b><small>XP</small></div>
          <div><b>${L.num(groupPages)}</b><small>${L('صفحة للحلقة كلها', 'pages, whole circle')}</small></div>
        </div>
        ${top && top.uid !== S.me && top.prevWeek ? `<p class="muted">${L(`الأول الأسبوع اللي فات: <b>${esc(D.name(top.uid))}</b> بـ ${L.num(top.prevWeek)} XP`, `Top reader last week: <b>${esc(D.name(top.uid))}</b> with ${top.prevWeek} XP`, `الأول في الأسبوع الماضي: <b>${esc(D.name(top.uid))}</b> بـ ${L.num(top.prevWeek)} XP`)}</p>` : ''}
        ${best && best.likes ? `<div class="recap-best"><small class="eyebrow">${L('أكتر ملاحظة عجبت الحلقة', 'Most-liked note', 'أكثر ملاحظة أعجبت الحلقة')}</small>${V.noteCard(best.n, { showBook: true })}</div>` : ''}
        <p>${L('أسبوع جديد بدأ — يلا نكسّر الهدف!', "A new week has started — let's beat the goal!", 'بدأ أسبوع جديد — هيا نتجاوز الهدف!')}</p>
        <button class="btn gold full" data-close autofocus>${L('يلا', "Let's go", 'هيا')}</button>
      </div>`,
    });
  };
  V.checkRecap = () => {
    const wk = U.weekStart();
    const key = 'recapWeek:' + S.me;
    const last = U.store.get(key, null);
    U.store.set(key, wk);
    if (!last || last === wk) return;
    const s = G.of(S.me);
    if (s.prevWeek > 0 || s.pagesPrevWeek > 0) setTimeout(V.weeklyRecap, 1500);
  };

  /* ---------- getting started ---------- */
  V.startChecklist = () => {
    if (U.store.get('startDone:' + S.me, false) || !D.canWrite()) return '';
    const shelf = S.shelf.get(S.me);
    const steps = [
      { id: 'invite', done: S.members.size > 1, t: L('اعزم صحابك أو عيلتك', 'Invite friends or family', 'ادعُ أصدقاءك أو عائلتك'), act: 'invite' },
      // notes63 B1-7: a plain member suggests it (done once the circle has a book or a suggestion of theirs)
      V.canAddBook && !V.canAddBook()
        ? { id: 'book', done: S.books.size > 0 || [...S.proposals.values()].some((p) => p.by === S.me), t: L('اقترح أول كتاب', 'Suggest the first book', 'اقترح أول كتاب'), act: 'add-book' }
        : { id: 'book', done: S.books.size > 0, t: L('ضيف أول كتاب', 'Add the first book', 'أضف أول كتاب'), act: 'add-book' },
      { id: 'plan', done: [...S.books.values()].some((b) => G.wirds(b).length), t: L('قسّم الكتاب أوراد', 'Split it into portions', 'قسّم الكتاب إلى أوراد'), act: 'first-plan' },
      { id: 'shelf', done: !!(shelf && Object.keys(shelf.items || {}).length), t: L('ضيف كتب قريتها قبل كده', 'Add books you have read', 'أضف كتبًا قرأتها من قبل'), act: 'bulk-shelf' },
      { id: 'remind', done: !!U.store.get('remind', { on: false }).on, t: L('فعّل التذكير اليومي', 'Turn on daily reminders'), act: 'go-settings', hide: !(A.Remind && A.Remind.available && A.Remind.available()) },
    ].filter((x) => !x.hide);
    const n = steps.filter((x) => x.done).length;
    if (n === steps.length) {
      U.store.set('startDone:' + S.me, true);
      return '';
    }
    return `<section class="card start">
      <header><h3>${icon('target')}${L('ابدأ صح', 'Get started', 'خطوات البداية')}</h3><span class="muted sm">${L.of(n, steps.length)}</span><button class="ib sm" data-act="start-hide" aria-label="${L('إخفاء', 'Hide')}">${icon('close')}</button></header>
      ${V.bar(n / steps.length, 'jade')}
      <ul class="start-list">${steps.map((x) => `<li class="${x.done ? 'done' : ''}"><button data-act="${x.done ? '' : x.act}" ${x.done ? 'disabled' : ''}><span class="q-ic">${icon(x.done ? 'check' : 'fwd', x.done ? '' : 'flip')}</span><span>${x.t}</span></button></li>`).join('')}</ul>
    </section>`;
  };
  V.actions['start-hide'] = () => {
    U.store.set('startDone:' + S.me, true);
    V.render();
  };
  V.actions['first-plan'] = () => {
    const b = [...S.books.values()].find((x) => !G.wirds(x).length);
    if (b) V.planWizard(b.id);
  };
  V.actions['go-settings'] = () => {
    V.go('settings', { g: 'notifications' }); // the reminder's row lives on that page, not on the main one
    setTimeout(() => {
      const el = document.getElementById('set-remind');
      if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 200);
  };

  /* ---------- reading-plan presets ---------- */
  V.planPresets = (pages) => [
    // two full rows on a phone, nothing cut at the edge (notes-r5-4): by time first, then pages a day
    { id: 'khatma30', t: L('في شهر', 'In a month', 'في شهر'), apply: (st) => Object.assign(st, { mode: 'end', every: 1, end: U.addDays(st.start, 29) }) },
    { id: 'w2', t: L('في أسبوعين', 'In 2 weeks', 'في أسبوعين'), apply: (st) => Object.assign(st, { mode: 'end', every: 1, end: U.addDays(st.start, 13) }) },
    { id: 'weekly', t: L('ورد أسبوعي', 'A portion a week'), apply: (st) => Object.assign(st, { mode: 'end', every: 7, end: U.addDays(st.start, 7 * Math.max(1, Math.ceil(pages / 50)) - 1) }) },
    { id: 'p10', t: L('١٠ ص في اليوم', '10 p. a day', '١٠ ص يوميًا'), apply: (st) => Object.assign(st, { mode: 'per', every: 1, per: Math.min(10, pages) }) },
    { id: 'p20', t: L('٢٠ ص في اليوم', '20 p. a day', '٢٠ ص يوميًا'), apply: (st) => Object.assign(st, { mode: 'per', every: 1, per: Math.min(20, pages) }) },
  ];

  /* ---------- streak protection notices (called from V.celebrate) ---------- */
  V.freezeNotices = (prev, now) => {
    if (prev.fz != null && now.fz > prev.fz) {
      setTimeout(() => {
        U.chime('ok');
        U.toast(`${icon('snow')}<span><b>${L('كسبت حماية للسلسلة!', 'You earned a streak freeze!', 'ربحت حماية للسلسلة!')}</b></span>`, 'badge');
      }, 1600);
    }
    // notes73 r5: 7 days in a row while two are held: XP instead of a freeze that would be lost
    if (prev.fzr != null && now.fzr > prev.fzr) {
      setTimeout(() => {
        U.chime('ok');
        U.toast(`${icon('snow')}<span><b>${L('معاك حمايتين، فخدت', 'You hold two freezes, so', 'لديك حمايتان، فنلت')} ${L.xp(G.XP.chestXp)}</b></span>`, 'badge');
      }, 1600);
    }
    const newFrozen = (now.frozen || []).filter((d) => !(prev.frozen || []).includes(d));
    if (prev.frozen && newFrozen.length) {
      setTimeout(() => U.toast(`${icon('snow')}<span class="n73-fzt">${V.freezeUsedText(newFrozen)}</span>`, 'gold'), 2200);
    }
  };
  /* notes73 ws-streak: what a used freeze did, named by the frozen day's own weekday (s.frozen, not "yesterday"):
     «الحماية غطّت يوم الأحد», two at once «الحماية غطّت السبت والأحد» (r3: the owner's words, the day's full name) */
  const WD = {
    ar: ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'],
    en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  };
  V.freezeUsedText = (days) => {
    const names = L.lang() === 'en' ? WD.en : WD.ar;
    const list = [...days].sort().map((d) => names[U.parseD(d).getDay()]);
    const said = list.length === 1 ? L(`يوم ${list[0]}`, list[0], `يوم ${list[0]}`) : L(list.join(' و'), list.join(' and '), list.join(' و'));
    return L(`الحماية غطّت ${said}`, `${list.length === 1 ? 'A freeze' : 'Freezes'} covered ${said}`, `غطّت الحماية ${said}`);
  };
})();
