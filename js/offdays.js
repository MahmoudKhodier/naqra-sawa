/* «يوم إجازة»: days the circle doesn't read — a date (a feast, a trip) or a day every week (كل جمعة).
   Stored in meta/circle.off (see G.offCfg in game.js); the owner and admins set them from «أيام الإجازة» (the
   circle's ⋯ menu, the circle details) or by tapping a day in a plan's calendar. Setting one moves the portions
   after it by a day (G.redate), and a line goes to the circle's news and everyone's «الجديد ليك» (col 'offs':
   {by, add, date | wd, at}). On the day itself «اليوم» says so, nothing is expected and the streak waits.
   Round 48: a day off set from a book (a day of its calendar, a portion's sheet) asks «الكتاب ده بس» (the default)
   or «الكتب كلها». A book's own days off live on the book doc, `book.off = {dates, weekly}` (G.bookOffCfg = the
   circle's + its own); only that book's portions move, and the news doc carries `b`. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;
  const Off = (A.Off = {});

  const canEdit = () => !!((S.isOwner || S.canEdit) && D.canWrite());
  // who may make a day off for one book: the same people as for the whole circle (the owner and admins)
  Off.canBook = (b) => !!b && canEdit() && !D.isPrivate(b.id);
  /* Saturday first, like the app's weeks: the day-of-week numbers 6, 0, 1 … 5. */
  const WEEK = [6, 0, 1, 2, 3, 4, 5];
  const wdName = (d) => new Intl.DateTimeFormat(L.isAr() ? 'ar-EG' : 'en', { weekday: 'long' }).format(new Date(2026, 10, 1 + ((d - 0 + 7) % 7))); // 1 Nov 2026 is a Sunday
  Off.wdName = wdName;
  // the sheet's chips: English takes the short name ("Wednesday" and a ✓ don't fit a quarter of a phone)
  const wdChip = (d) => (L.isAr() ? wdName(d) : new Intl.DateTimeFormat('en', { weekday: 'short' }).format(new Date(2026, 10, 1 + ((d - 0 + 7) % 7))));
  const dayName = (d) => L.day(d);
  const bdi = (t) => `⁨${esc(t)}⁩`; // a title inside an Arabic sentence (FSI … PDI)
  const bookOf = (id) => (id && (D.book(id) || (S.gone && S.gone.get(id)))) || null;

  /* A day off can also be set on a day that has gone by, up to a week back (a feast nobody read on): the
     portions from that day on move a day later. */
  Off.PAST = 7;
  Off.pastFrom = () => U.addDays(U.today(), -Off.PAST);
  /* The text of a change, for the news and «الجديد ليك». */
  Off.text = (o) => {
    // a day off for one book is saved as a plan line ({kind: 'plan', b, what: {k: 'off', add, date | wd, past?}}), so
    // an older app prints «تعديل في خطة «…»: الخطة اتعدّلت» to that book's readers only (fix b1-A5)
    if (o.kind === 'plan' && o.what && o.what.k === 'off') o = Object.assign({}, o.what, { b: o.b });
    if (o.kind === 'plan') {
      const b = D.book(o.b) || (S.gone && S.gone.get(o.b));
      const w = o.what || {};
      const n = L.num(w.n || '');
      const what =
        w.k === 'pages' ? L(`صفحات الورد ${n} اتغيّرت`, `portion ${w.n}'s pages changed`, `تغيّرت صفحات الورد ${n}`)
        : w.k === 'extend' ? L(`الورد ${n} بقى ياخد يوم زيادة`, `portion ${w.n} has a day more`, `صار للورد ${n} يوم زيادة`)
        : w.k === 'gap' ? L(`يوم تعويض بعد الورد ${n} 🔄`, `a catch-up day after portion ${w.n} 🔄`, `يوم تعويض بعد الورد ${n} 🔄`)
        : w.k === 'ungap' ? L('يوم التعويض اتشال', 'the catch-up day is gone', 'أُزيل يوم التعويض')
        : w.k === 'replan' && w.ch ? L(`الأوراد من ${n} اتقسّمت على الفصول`, `portions from ${w.n} split by chapter`, `قُسّمت الأوراد من ${n} على الفصول`)
        // «بداية جديدة» (round 36); an older app prints the generic line below, with the same last day
        : w.k === 'shift' && w.rest && w.d ? L(`استراحة لحد ${dayName(w.d)}، وبعدها بداية جديدة من الورد ${n}`, `a break until ${dayName(w.d)}, then a fresh start from portion ${w.n}`, `استراحة حتى ${dayName(w.d)}، ثم بداية جديدة من الورد ${n}`)
        : w.k === 'shift' && w.back ? L(`رجعنا للكتاب من الورد ${n}`, `back to the book from portion ${w.n}`, `عدنا إلى الكتاب من الورد ${n}`)
        : w.k === 'shift' ? L(`بداية جديدة من الورد ${n}`, `a fresh start from portion ${w.n}`, `بداية جديدة من الورد ${n}`)
        // «صفحات الكتاب» (round 37); an older app prints the generic line below
        : w.k === 'range' ? L(`الكتاب بقى من ص ${L.num(w.from)} لحد ص ${L.num(w.to)}`, `the book now runs p. ${w.from}–${w.to}`, `صار الكتاب من ص ${L.num(w.from)} إلى ص ${L.num(w.to)}`) + (w.gone ? L(` (${w.gone > 1 ? `${L.count(w.gone, 'wird')} اتشالوا` : 'ورد اتشال'})`, ` (${w.gone} portion${w.gone > 1 ? 's' : ''} out)`, ` (${w.gone > 1 ? `حُذفت ${L.count(w.gone, 'wird', 'nom')}` : 'حُذف ورد'})`) : w.add ? L(` (${w.add > 1 ? `${L.count(w.add, 'wird')} جداد` : 'ورد جديد'})`, ` (${w.add} new portion${w.add > 1 ? 's' : ''})`, ` (${w.add > 1 ? `${L.count(w.add, 'wird')} جديدة` : 'ورد جديد'})`) : '')
        : w.k === 'replan' ? L(`الأوراد من ${n} اتقسّمت من جديد${w.per ? ` (${L.count(w.per, 'page')} في اليوم)` : ''}`, `portions from ${w.n} re-split${w.per ? ` (${w.per} pages a day)` : ''}`, `أُعيد تقسيم الأوراد من ${n}${w.per ? ` (${L.count(w.per, 'page')} في اليوم)` : ''}`)
        : L('الخطة اتعدّلت', 'the plan changed', 'عُدّلت الخطة');
      const end = o.end0 && o.end1 && o.end0 !== o.end1 ? L(` — آخر يوم بقى ${dayName(o.end1)} بدل ${dayName(o.end0)}`, ` — the last day is now ${dayName(o.end1)} instead of ${dayName(o.end0)}`, ` — صار آخر يوم ${dayName(o.end1)} بدل ${dayName(o.end0)}`) : '';
      return `📅 ${L('تعديل في خطة', 'Plan of', 'تعديل في خطة')} «${esc((b && b.title) || '')}»: ${what}${end}`;
    }
    // a day off for one book (round 48): the line names it
    const bk = o.b ? bookOf(o.b) : null;
    if (bk) {
      const t = bdi(bk.title || '');
      if (o.date && o.add && o.past) return L(`يوم ${dayName(o.date)} بقى إجازة في ${t} 🌴 — الأوراد اترحّلت يوم`, `${dayName(o.date)} became a day off in ${t} 🌴 — the portions moved a day`, `صار يوم ${dayName(o.date)} إجازة في ${t} 🌴 — وتأخرت الأوراد يومًا`);
      if (o.date) return o.add ? L(`يوم ${dayName(o.date)} إجازة في ${t} 🌴`, `${dayName(o.date)} is a day off in ${t} 🌴`, `يوم ${dayName(o.date)} إجازة في ${t} 🌴`) : L(`إجازة ${dayName(o.date)} في ${t} اتلغت — يوم قراية عادي`, `${dayName(o.date)} is a reading day again in ${t}`, `أُلغيت إجازة ${dayName(o.date)} في ${t} — يوم قراءة عادي`);
      if (o.wd != null) return o.add ? L(`كل ${wdName(o.wd)} إجازة في ${t} من دلوقتي 🌴`, `Every ${wdName(o.wd)} is a day off in ${t} from now on 🌴`, `كل ${wdName(o.wd)} إجازة في ${t} من الآن 🌴`) : L(`${wdName(o.wd)} رجع يوم قراية في ${t}`, `${wdName(o.wd)} is a reading day again in ${t}`, `عاد ${wdName(o.wd)} يوم قراءة في ${t}`);
    }
    if (o.date && o.add && o.past) return L(`يوم ${dayName(o.date)} بقى إجازة 🌴 — الأوراد اترحّلت يوم`, `${dayName(o.date)} became a day off 🌴 — the portions moved a day`, `صار يوم ${dayName(o.date)} إجازة 🌴 — وتأخرت الأوراد يومًا`);
    if (o.date) return o.add ? L(`يوم ${dayName(o.date)} إجازة 🌴`, `${dayName(o.date)} is a day off 🌴`, `يوم ${dayName(o.date)} إجازة 🌴`) : L(`إجازة ${dayName(o.date)} اتلغت — يوم قراية عادي`, `${dayName(o.date)} is a reading day again`, `أُلغيت إجازة ${dayName(o.date)} — يوم قراءة عادي`);
    if (o.wd != null) return o.add ? L(`كل ${wdName(o.wd)} إجازة من دلوقتي 🌴`, `Every ${wdName(o.wd)} is a day off from now on 🌴`, `كل ${wdName(o.wd)} إجازة من الآن 🌴`) : L(`${wdName(o.wd)} رجع يوم قراية`, `${wdName(o.wd)} is a reading day again`, `عاد ${wdName(o.wd)} يوم قراءة`);
    return '';
  };

  // a copy of a days-off record ({dates, weekly}) to change
  const copyOff = (cur) => {
    cur = cur || {};
    return { dates: [...(Array.isArray(cur.dates) ? cur.dates : [])], weekly: (Array.isArray(cur.weekly) ? cur.weekly : []).map((w) => Object.assign({}, w)) };
  };
  const pivotOf = (pivot) => (pivot && pivot < U.today() ? pivot : U.today());
  const savedToast = (news, moved) => U.toast(`${icon('calendar')}<span>${Off.text(news)}${moved ? L(' • الأوراد اتظبطت عليها', ' • the portions moved with it', ' • ضُبطت الأوراد عليها') : ''}</span>`);
  /* Days off that would leave a book (or the circle) no reading day in the week are refused (fix b1-A3): the circle's
     weekly days and a book's own together. Only a change that makes it so; one already so (an older app) may be undone. */
  const readingBooks = () => [...S.books.values()].filter((b) => b && !D.isPrivate(b.id) && (b.status || 'reading') === 'reading');
  const noDayLeft = (b) =>
    U.toast(
      b
        ? L(`كده ${bdi(b.title || '')} مش هيفضل ليه ولا يوم قراية في الأسبوع. سيب يوم واحد على الأقل.`, `That would leave ${bdi(b.title || '')} no reading day in the week. Keep at least one.`, `بهذا لن يبقى لكتاب ${bdi(b.title || '')} أي يوم قراءة في الأسبوع. اترك يومًا واحدًا على الأقل.`)
        : L('كده مش هيفضل ولا يوم قراية في الأسبوع. سيب يوم واحد على الأقل.', 'That would leave no reading day in the week. Keep at least one.', 'بهذا لن يبقى أي يوم قراءة في الأسبوع. اترك يومًا واحدًا على الأقل.'),
      'warn',
    );

  /* Change the circle's days off: write the circle, move every book's portions after them, tell everyone. */
  async function change(mut, news, pivot) {
    if (!(await D.whenFresh())) return D.notFreshToast();
    const c = S.circle || {};
    const next = copyOff(c.off);
    if (mut(next) === false) return;
    next.dates = [...new Set(next.dates)].sort();
    const nc = Object.assign({}, V.clean(c), { off: next });
    if (G.noReadDay(G.offCfg(nc)) && !G.noReadDay(G.offCfg(c))) return noDayLeft(null);
    const stuck = readingBooks().find((b) => G.noReadDay(G.offCfg(nc, b)) && !G.noReadDay(G.offCfg(c, b)));
    if (stuck) return noDayLeft(stuck);
    try {
      await D.set('meta/circle', nc);
    } catch (e) {
      return D.notSaved(e); // a refusal already said why (handleWriteError); only a lost save says «النت»
    }
    let moved = 0;
    for (const b of S.books.values()) {
      // each book with its own days off as well (they don't change here)
      const r = G.redate(b, G.offCfg(c, b), G.offCfg(nc, b), pivotOf(pivot));
      if (!r) continue;
      moved++;
      await D.update(`books/${b.id}`, { wirds: r }).catch(() => {});
    }
    if (A.Use) A.Use.hit('off.set');
    D.set(`offs/${D.newId()}`, Object.assign({ by: S.me, at: U.nowIso() }, news)).catch(() => {});
    if (A.Remind && A.Remind.reschedule) A.Remind.reschedule();
    savedToast(news, moved);
  }
  /* Change one book's own days off (book.off): the book and its moved portions in one write; the other books stay. */
  async function changeBook(b0, mut, news, pivot) {
    // as change(): built from a fresh copy, never over another planner's day off (notes67 bug climb r2)
    if (b0 && !(await D.whenFresh())) return D.notFreshToast();
    const b = b0 && S.books.get(b0.id);
    if (!b || !Off.canBook(b)) return;
    const next = copyOff(b.off);
    if (mut(next) === false) return;
    next.dates = [...new Set(next.dates)].sort();
    const nb = Object.assign({}, b, { off: next });
    if (G.noReadDay(G.bookOffCfg(nb)) && !G.noReadDay(G.bookOffCfg(b))) return noDayLeft(b);
    const r = G.redate(b, G.bookOffCfg(b), G.bookOffCfg(nb), pivotOf(pivot));
    try {
      await D.update(`books/${b.id}`, Object.assign({ off: next }, r ? { wirds: r } : {}));
    } catch (e) {
      return D.notSaved(e); // a refusal already said why (handleWriteError); only a lost save says «النت»
    }
    // a plan line for older apps (see Off.text); this app reads `what` as the book's day off
    const n = { by: S.me, at: U.nowIso(), b: b.id, kind: 'plan', what: Object.assign({ k: 'off' }, news) };
    if (A.Use) A.Use.hit('off.set');
    D.set(`offs/${D.newId()}`, n).catch(() => {});
    if (A.Remind && A.Remind.reschedule) A.Remind.reschedule();
    savedToast(n, r ? 1 : 0);
  }
  const addDateTo = (n, d) => {
    if (d < Off.pastFrom()) return false;
    n.dates.push(d);
  };
  const removeDateFrom = (n, d) => {
    if (!n.dates.includes(d) || d < Off.pastFrom()) return false;
    n.dates = n.dates.filter((x) => x !== d);
  };
  const weeklyTo = (n, wd, on) => {
    const today = U.today();
    const live = n.weekly.filter((w) => +w.d === wd && (!w.to || w.to >= today));
    if (on) {
      if (live.length) return false;
      n.weekly.push({ d: wd, from: today });
    } else {
      if (!live.length) return false;
      // from today on it's a reading day; the days off before stay as they were (streaks, goals)
      n.weekly = n.weekly.filter((w) => !(live.includes(w) && w.from >= today));
      for (const w of n.weekly) if (live.includes(w)) w.to = U.addDays(today, -1);
    }
  };
  const dateNews = (add, d) => Object.assign({ add, date: d }, add && d < U.today() ? { past: true } : {});
  Off.addDate = (d) => change((n) => addDateTo(n, d), dateNews(true, d), d);
  Off.removeDate = (d) => change((n) => removeDateFrom(n, d), { add: false, date: d }, d);
  Off.setWeekly = (wd, on) => change((n) => weeklyTo(n, wd, on), { add: on, wd });
  /* The same for one book («الكتاب ده بس»). */
  Off.addBookDate = (b, d) => changeBook(b, (n) => addDateTo(n, d), dateNews(true, d), d);
  Off.removeBookDate = (b, d) => changeBook(b, (n) => removeDateFrom(n, d), { add: false, date: d }, d);
  Off.setBookWeekly = (b, wd, on) => changeBook(b, (n) => weeklyTo(n, wd, on), { add: on, wd });

  /* «أيام الإجازة»: the days of the week and the dates to come; the owner and admins change them. Each book's own
     days off are listed under its name, and can be taken out there (only that book's portions move back). */
  const weeklyOn = (cfg, today) => {
    const s = new Set(G.offWeekdays(cfg));
    for (const w of cfg.weekly) if (w.from > today && !w.to) s.add(w.d);
    return s;
  };
  const rmBtn = (attrs) => `<button class="ib" ${attrs} aria-label="${L('شيل الإجازة دي', 'Remove this day off', 'أزل هذه الإجازة')}">${icon('close')}</button>`;
  const bookBlocks = (edit, today) =>
    [...S.books.values()]
      .filter((b) => !D.isPrivate(b.id) && G.hasOwnOff(b))
      .map((b) => {
        const own = G.bookOwnOff(b);
        const cfg = { dates: own.dates, weekly: own.weekly, none: false };
        const wk = [...weeklyOn(cfg, today)].sort((x, y) => WEEK.indexOf(x) - WEEK.indexOf(y));
        const dates = [...own.dates].filter((d) => d >= Off.pastFrom()).sort();
        if (!wk.length && !dates.length) return '';
        const id = esc(b.id);
        const rows = [
          ...wk.map((d) => `<li><span>🌴 ${L(`كل ${wdName(d)}`, `Every ${wdName(d)}`, `كل ${wdName(d)}`)}</span>${edit ? rmBtn(`data-rb="${id}" data-rw="${d}"`) : ''}</li>`),
          ...dates.map((d) => `<li><span>🌴 ${esc(dayName(d))}</span>${edit ? rmBtn(`data-rb="${id}" data-rm="${d}"`) : ''}</li>`),
        ];
        return `<h4 class="off-bk">${icon('book')}<span dir="auto">${esc(b.title || '')}</span></h4><ul class="off-list">${rows.join('')}</ul>`;
      })
      .join('');
  const sheetHtml = () => {
    const cfg = G.offCfg();
    const today = U.today();
    const weekly = weeklyOn(cfg, today);
    const dates = [...cfg.dates].filter((d) => d >= Off.pastFrom()).sort();
    const edit = canEdit();
    const books = bookBlocks(edit, today);
    return `<div class="offs">
      <p class="muted">${L('مفيش ورد، والسلسلة في أمان، والأوراد بتتأخر يوم.', 'No portion, streaks stay safe, portions move a day.', 'لا ورد، والسلسلة في أمان، وتتأخر الأوراد يومًا.')}</p>
      <h4>${icon('refresh')}${L('كل أسبوع', 'Every week', 'كل أسبوع')}</h4>
      <div class="off-wk" role="group" aria-label="${L('أيام الإجازة كل أسبوع', 'Weekly days off', 'أيام الإجازة الأسبوعية')}">${WEEK.map((d) => `<button type="button" class="off-d${weekly.has(d) ? ' on' : ''}" ${edit ? `data-wd="${d}"` : 'disabled'} aria-pressed="${weekly.has(d)}"${L.isAr() ? '' : ` aria-label="${esc(wdName(d))}"`}>${esc(wdChip(d))}</button>`).join('')}</div>
      <h4>${icon('calendar')}${L('أيام معيّنة', 'Particular days', 'أيام محددة')}</h4>
      ${dates.length ? `<ul class="off-list">${dates.map((d) => `<li><span>🌴 ${esc(dayName(d))}</span>${edit ? rmBtn(`data-rm="${d}"`) : ''}</li>`).join('')}</ul>` : edit ? '' : `<p class="muted sm">${L('مفيش أيام إجازة جاية.', 'No days off coming up.', 'لا أيام إجازة قادمة.')}</p>`}
      ${edit ? `<form class="off-add row"><input type="date" id="off-date" min="${Off.pastFrom()}" value="${U.addDays(today, 1)}" required><button class="btn sm">${icon('plus')}${L('ضيف', 'Add', 'أضف')}</button></form>
      <p class="muted sm">${L('ينفع يوم فات، لحد أسبوع.', 'A past day works too, up to a week back.', 'يصلح يوم مضى، حتى أسبوع.')}</p>` : `<p class="muted sm">${L('صاحب الحلقة والمشرفين بس يقدروا يغيّروها.', 'Only the owner and admins can change these.', 'يغيّرها صاحب الحلقة والمشرفون فقط.')}</p>${A.Asks ? A.Asks.offBtn() : ''}`}
      ${books ? `<div class="off-books"><h4>${icon('book')}<span>${L('إجازات كتاب واحد', 'Days off for one book', 'إجازات كتاب واحد')}</span></h4>${books}</div>` : ''}
    </div>`;
  };
  V.offSheet = () =>
    V.sheet({
      title: `🌴 ${L('أيام الإجازة', 'Days off', 'أيام الإجازة')}`,
      html: sheetHtml(),
      onData: (body) => {
        const picked = body.querySelector('#off-date');
        body.innerHTML = sheetHtml();
        const box = body.querySelector('#off-date');
        if (box && picked) box.value = picked.value;
      },
      onMount: (body) => {
        body.addEventListener('click', (e) => {
          const wd = e.target.closest('[data-wd]');
          if (wd) return Off.setWeekly(+wd.dataset.wd, !wd.classList.contains('on'));
          const rb = e.target.closest('[data-rb]');
          if (rb) {
            const b = S.books.get(rb.dataset.rb);
            if (!b) return;
            return rb.dataset.rw != null ? Off.setBookWeekly(b, +rb.dataset.rw, false) : Off.removeBookDate(b, rb.dataset.rm);
          }
          const rm = e.target.closest('[data-rm]');
          if (rm) return Off.removeDate(rm.dataset.rm);
        });
        body.addEventListener('submit', (e) => {
          if (!e.target.closest('.off-add')) return;
          e.preventDefault();
          const d = body.querySelector('#off-date').value;
          if (!d || d < Off.pastFrom()) return U.toast(L('ينفع لحد أسبوع فات بس', 'Only up to a week back', 'حتى أسبوع مضى فقط'), 'warn');
          if (G.isOff(d)) return U.toast(L('اليوم ده إجازة أصلًا 🌴', 'That day is already off 🌴', 'هذا اليوم إجازة أصلًا 🌴'));
          Off.addDate(d);
        });
      },
    });
  V.actions['days-off'] = () => V.offSheet();

  // «اعمل … إجازة»; a day gone by also says the portions move
  const offLabel = (d) =>
    d < U.today()
      ? L(`اعمل ${dayName(d)} إجازة 🌴 ورحّل الأوراد`, `Make ${dayName(d)} a day off 🌴 and move the portions`, `اجعل ${dayName(d)} إجازة 🌴 وأخّر الأوراد`)
      : L(`اعمل ${dayName(d)} إجازة 🌴`, `Make ${dayName(d)} a day off 🌴`, `اجعل ${dayName(d)} إجازة 🌴`);

  /* From a book: «الكتاب ده بس» (the default: the member started from this book) or «الكتب كلها»; that date only or
     the same day every week (from today on; not for a day gone by). */
  Off.ask = (b, d, pre = {}) => {
    if (!b || !Off.canBook(b)) return Off.addDate(d);
    const past = d < U.today();
    // the circle reads only this book: no question, a day off for the whole circle (fix b1-A2: the weekly goal, the
    // boss, the chest and older apps all see it); a day gone by has nothing else to ask
    const solo = !readingBooks().some((x) => x.id !== b.id);
    if (solo && past) return Off.addDate(d);
    const wd = U.parseD(d).getDay();
    const o = { who: solo ? 'all' : pre.who || 'book', wk: false }; // pre.who: a member's request (asks.js)
    const pill = (attr, on, t) => `<button type="button" class="off-d${on ? ' on' : ''}" ${attr} aria-pressed="${on}">${t}</button>`;
    const html = () => `<div class="off-ask">
      <p class="lead">${L(`من خطة ${bdi(b.title || '')}`, `From the plan of ${bdi(b.title || '')}`, `من خطة ${bdi(b.title || '')}`)}</p>
      ${past ? '' : `<h4>${icon('calendar')}${L('إيه اللي يبقى إجازة؟', 'What is off?', 'ما الذي يكون إجازة؟')}</h4>
      <div class="off-pick" role="group">${pill('data-wk="0"', !o.wk, esc(dayName(d)))}${pill('data-wk="1"', o.wk, L(`كل ${wdName(wd)}`, `Every ${wdName(wd)}`, `كل ${wdName(wd)}`))}</div>`}
      ${solo ? '' : `<h4>${icon('book')}${L('لأنهي كتب؟', 'For which books?', 'لأي الكتب؟')}</h4>
      <div class="off-pick" role="group">${pill('data-who="book"', o.who === 'book', L('الكتاب ده بس', 'This book only', 'هذا الكتاب فقط'))}${pill('data-who="all"', o.who === 'all', L('الكتب كلها', 'All books', 'كل الكتب'))}</div>`}
      <p class="muted sm">${o.who === 'book' ? L('الكتب التانية زي ما هي.', 'The other books stay as they are.', 'تبقى الكتب الأخرى كما هي.') : L('أوراد كل الكتب بتتأخر، والسلسلة في أمان.', 'Every book’s portions move; streaks stay safe.', 'تتأخر أوراد كل الكتب، والسلسلة في أمان.')}</p>
      <div class="row-btns foot"><button type="button" class="btn" data-off-go>${offLabel(d)}</button></div>
    </div>`;
    V.sheet({
      title: `🌴 ${L('يوم إجازة', 'A day off', 'يوم إجازة')}`,
      needs: () => Off.canBook(S.books.get(b.id) || b),
      html: html(),
      onMount: (body, api) =>
        body.addEventListener('click', (e) => {
          const k = e.target.closest('[data-wk], [data-who]');
          if (k) {
            if (k.dataset.wk != null) o.wk = k.dataset.wk === '1';
            if (k.dataset.who) o.who = k.dataset.who;
            body.innerHTML = html();
            return;
          }
          if (!e.target.closest('[data-off-go]')) return;
          api.close();
          const wk = o.wk && !past;
          if (o.who === 'all') return wk ? Off.setWeekly(wd, true) : Off.addDate(d);
          return wk ? Off.setBookWeekly(b, wd, true) : Off.addBookDate(b, d);
        }),
    });
  };

  /* A day in a plan's calendar (or from a portion's sheet). */
  V.actions['day-off'] = (a) => {
    const d = a.dataset.d;
    if (!d) return;
    const b = a.dataset.b ? S.books.get(a.dataset.b) : null;
    const off = G.isOff(d, b ? G.bookOffCfg(b) : G.offCfg());
    const mine = !!b && !G.isOff(d) && off; // off for this book only
    if (!canEdit() || d < Off.pastFrom()) {
      const what = off ? (mine ? L(`${dayName(d)} إجازة في ${bdi(b.title || '')} 🌴`, `${dayName(d)} is a day off in ${bdi(b.title || '')} 🌴`, `${dayName(d)} إجازة في ${bdi(b.title || '')} 🌴`) : L(`${dayName(d)} إجازة 🌴`, `${dayName(d)} is a day off 🌴`, `${dayName(d)} إجازة 🌴`)) : esc(dayName(d));
      // a member who can't set days off is told why the tap does nothing more (walks-a #10)
      const why = canEdit() ? '' : `<br><small>${L('أيام الإجازة بيحددها صاحب الحلقة والمشرفين', 'The owner and admins set the days off', 'أيام الإجازة يحددها صاحب الحلقة والمشرفون')}</small>`;
      // …and may ask the owner and admins for that day (asks.js)
      const ask = !canEdit() && d >= U.today() && !off && A.Asks ? A.Asks.roleBtn({ k: 'off', b: b && b.id, d }) : '';
      return U.toast(`<span>${what}${why}</span>${ask}`, ask ? 'undo' : '');
    }
    const cfg = G.offCfg();
    const items = [];
    if (!off) items.push({ ic: 'calendar', t: offLabel(d), fn: () => (b ? Off.ask(b, d) : Off.addDate(d)) });
    else if (cfg.dates.has(d)) items.push({ ic: 'close', t: L(`شيل إجازة ${dayName(d)}`, `Remove the day off on ${dayName(d)}`, `أزل إجازة ${dayName(d)}`), fn: () => Off.removeDate(d) });
    else if (mine && G.bookOwnOff(b).dates.has(d)) items.push({ ic: 'close', t: L(`شيل إجازة ${dayName(d)} من الكتاب ده`, `Remove the day off on ${dayName(d)} from this book`, `أزل إجازة ${dayName(d)} من هذا الكتاب`), fn: () => Off.removeBookDate(b, d) });
    items.push({ ic: 'list', t: L('كل أيام الإجازة', 'All days off', 'كل أيام الإجازة'), fn: () => V.offSheet() });
    V.menu(items);
  };
  // a portion's sheet opened from a day of the calendar: that day can be made a day off from there too
  const wird = V.actions.wird;
  V.actions.wird = (a) => {
    wird(a);
    if (a.dataset && D.isPrivate(a.dataset.b)) return; // my own plan: the circle's days off aren't set from it
    const d = a.dataset && a.dataset.d;
    const b = a.dataset && a.dataset.b ? S.books.get(a.dataset.b) : null;
    if (!d || !canEdit() || d < Off.pastFrom() || G.isOff(d, b ? G.bookOffCfg(b) : G.offCfg())) return;
    // a day gone by whose portion the others marked: only I am behind, and moving everyone's plan is not the answer
    // (owner, 2026-12-08)
    const lw = b && a.dataset && a.dataset.w && G.wirds(b).find((x) => x.id === a.dataset.w);
    if (lw && d < U.today() && G.wirdStatus(b, lw) === 'late' && G.readers(b).some((u) => u !== S.me && ((D.prog(b.id, u) || {}).done || {})[lw.id])) return;
    const api = V.sheets[V.sheets.length - 1];
    if (!api || !api.body) return;
    const row = document.createElement('div');
    row.className = 'off-row';
    row.innerHTML = `<button class="btn ghost sm" data-act="day-off-set"${b ? ` data-b="${esc(b.id)}"` : ''} data-d="${d}" data-close><i class="off-ic" aria-hidden="true">🌴</i><span>${offLabel(d).replace(/\s*🌴/, '')}</span>${icon('fwd', 'flip-rtl off-chev')}</button>`;
    api.body.appendChild(row);
  };
  V.actions['day-off-set'] = (a) => {
    const b = a.dataset.b ? S.books.get(a.dataset.b) : null;
    return b ? Off.ask(b, a.dataset.d) : Off.addDate(a.dataset.d);
  };

  /* «اليوم»: a day off today, or tomorrow, as a small chip beside the date (owner's pick «ب», 2026-12-03: the strip
     pushed the books down); a tap on today's says the rest. With a book (the one on Today's card, round 48) its
     own days off count too; a day off for that book alone says so (the streak waits only on a day off for all). */
  const OFF_MORE = () => L('النهارده إجازة: مفيش ورد مطلوب وسلسلتك في أمان، ولو قريت بتتحسبلك.', 'Day off today: no portion due, your streak is safe, and reading still counts.', 'اليوم إجازة: لا ورد مطلوب وسلسلتك في أمان، وإن قرأت تُحسب لك.');
  const OFF_BOOK = (b) => L(`${bdi(b.title || '')} إجازة النهارده: مفيش ورد مطلوب فيه، ولو قريت بتتحسبلك.`, `${bdi(b.title || '')} has a day off today: no portion due in it, and reading still counts.`, `${bdi(b.title || '')} في إجازة اليوم: لا ورد مطلوب فيه، وإن قرأت تُحسب لك.`);
  V.offBanner = (b) => {
    const today = U.today();
    const cfg = b ? G.bookOffCfg(b) : G.offCfg();
    if (G.isOff(today, cfg)) {
      const solo = !!b && !G.isOff(today);
      return `<button type="button" class="off-chip off-today${solo ? ' off-book' : ''}" data-act="off-more"${solo ? ` data-b="${esc(b.id)}"` : ''} role="status" aria-label="${esc(solo ? OFF_BOOK(b).replace(/[⁨⁩]/g, '') : OFF_MORE())}">🌴 ${L('إجازة', 'Day off', 'إجازة')}</button>`;
    }
    const tom = U.addDays(today, 1);
    if (G.isOff(tom, cfg)) return `<button type="button" class="off-chip off-next" data-act="days-off">🌴 ${L('بكره إجازة', 'Tomorrow off', 'غدًا إجازة')}</button>`;
    return '';
  };
  V.actions['off-more'] = (a) => {
    const b = a && a.dataset && a.dataset.b ? S.books.get(a.dataset.b) : null;
    U.toast(b ? OFF_BOOK(b) : OFF_MORE());
  };

  /* The news and «الجديد ليك». */
  Off.items = () => [...(S.offs || new Map()).values()].filter((o) => o && o.at && S.members.has(o.by));

  // the reminders follow the days off as they come in (the circle's and every book's own)
  let seenOff = null;
  const onData = () => {
    const k = JSON.stringify([(S.circle && S.circle.off) || null, [...S.books.values()].filter((b) => b.off).map((b) => [b.id, b.off])]);
    if (seenOff !== null && k !== seenOff && A.Remind && A.Remind.reschedule) A.Remind.reschedule();
    seenOff = k;
  };
  V.after = V.after || [];
  V.after.push(onData);
})();
