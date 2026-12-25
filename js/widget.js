/* Android app: the home-screen widget «وردك النهارده» (WidgetPlugin draws it).
   After the data changes (D.onChange, debounced), the app sends the widget its texts, ready in the app language:
   the main book (the one on «اليوم»), today's portion and how much of it is read, the streak and today's goal.
   Nothing happens on the web. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, G, P } = A;
  const W = (A.Widget = {});
  const plug = () => (P.native ? P.plugin('Widget') : null);

  /* The main book, chosen like «اليوم» does: the first circle book of Today's strip (my «رتّب كتبك» order, else the
     reading book whose next portion of mine is due first), else my own book in progress (notes73 r6), which Today
     leads with too once the order says so. */
  W.primary = () => {
    if (A.V && A.V.homeBooks) return A.V.homeBooks()[0] || null;
    const reading = [...S.books.values()].filter((b) => (b.status || 'reading') === 'reading' && G.reads(b)).sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt)));
    let primary = null;
    let best = '';
    for (const b of reading) {
      const w = G.myCurrent(b);
      const due = w ? w.due : '9999';
      if (!primary || due < best) {
        primary = b;
        best = due;
      }
    }
    return primary;
  };

  const goalText = (have, pages) =>
    have > pages
      ? L(`${L.count(have, 'page')} النهارده ✓ (الهدف ${L.num(pages)})`, `${have} pages today ✓ (goal ${pages})`, `${L.count(have, 'page')} اليوم ✓ (الهدف ${L.num(pages)})`)
      : L(`${L.num(have)} من ${L.count(pages, 'page')} النهارده`, `${have} of ${pages} pages today`, `${L.num(have)} من ${L.count(pages, 'page')} اليوم`);

  W.data = () => {
    const base = { v: 1, lang: L.lang(), rtl: L.isAr(), day: U.today() };
    if (!D.joined()) return Object.assign(base, { empty: L('افتح نقرأ سوا وادخل حلقتك', 'Open Read Together and join your circle', 'افتح نقرأ سوا وادخل حلقتك') });
    const b = W.primary();
    // the circle reads books, none of them with me («اقرا معاهم»): say where to pick one, not «no book»
    if (!b && [...S.books.values()].some((x) => (x.status || 'reading') === 'reading')) return Object.assign(base, { empty: L('اختار كتاب تقراه مع الحلقة من «كتبنا»', 'Pick a book to read with the circle in “Our books”', 'اختر كتابًا تقرؤه مع الحلقة من «كتبنا»') });
    if (!b) return Object.assign(base, { empty: L('مفيش كتاب بنقراه دلوقتي — اختاروا كتاب سوا', 'No book being read right now — pick one together', 'لا يوجد كتاب نقرؤه الآن — اختاروا كتابًا معًا') });
    const out = Object.assign(base, { book: String(b.title || '').slice(0, 120), bookId: b.id });
    const prog = D.prog(b.id);
    // pages read here and said read outside the app (G.seenOut), as Today's line counts them
    const seen = G.readOf(b, prog, 'said');
    const ws = G.wirds(b);
    const w = G.myCurrent(b);
    if (w) {
      const cw = G.cardWird ? G.cardWird(b, w) : w; // the portion Today's card names (round 59)
      const total = cw.to - cw.from + 1;
      const got = Math.min(total, U.rangesCountIn(seen, cw.from, cw.to));
      const at = G.openFor(b, { w }); // where I am, as Today's button (owner, 2026-12-08)
      const startAt = at.p;
      Object.assign(out, {
        line: L(`الورد ${L.num(cw.n)} • ص ${L.num(cw.from)}–${L.num(cw.to)}`, `Portion ${cw.n} • p. ${cw.from}–${cw.to}`),
        short: L(`الورد ${L.num(cw.n)} • ${L.num(got)} من ${L.num(total)}`, `Portion ${cw.n} • ${got} of ${total}`),
        pct: Math.round((got / total) * 100),
        done: got >= total,
        progress: got >= total ? L('قريت صفحاته كلها — علّم إنك خلّصته', 'You read every page — mark it done', 'قرأت صفحاته كلها — علّم أنك أنهيته') : L(`${L.num(got)} من ${L.count(total, 'page')}`, `${got} of ${total} pages`),
        page: startAt,
        cta: at.cont ? L('كمّل', 'Continue', 'تابِع') : L('يلا نقرأ', 'Start reading', 'لنقرأ'),
      });
      // a break after a «بداية جديدة» (round 36): no portion is asked for yet
      const rest = G.resting && G.resting(b);
      if (rest && !out.done) out.progress = L(`في استراحة لحد ${L.dayShort(rest.until)} — اقرا لو حابب`, `On a break until ${L.dayShort(rest.until)} — read if you like`, `في استراحة حتى ${L.dayShort(rest.until)} — اقرأ إن شئت`);
    } else if (ws.length) {
      Object.assign(out, { line: L('خلّصت كل الأوراد!', 'All portions done!', 'أنهيت كل الأوراد!'), short: L('خلّصت كل الأوراد!', 'All portions done!', 'أنهيت كل الأوراد!'), pct: 100, done: true });
    } else {
      // the book's own pages (G.span, round 37): the cover and the indexes at the end aren't counted
      const sp = G.span(b);
      const pages = b.pages ? sp.n : 0;
      const got = pages ? Math.min(pages, U.rangesCountIn(seen, sp.from, sp.to)) : 0;
      const at = G.openFor(b); // where I am, as Today's button and the reader
      const mine = D.isPrivate(b.id);
      const paper = !!(b.paper && A.Paper);
      Object.assign(out, {
        // a book of my own needs no plan: its place
        line: mine ? L(`لوحدي • ص ${L.num(paper ? A.Paper.at(b) : at.p)} من ${L.num(sp.to)}`, `On my own • p. ${paper ? A.Paper.at(b) : at.p} of ${sp.to}`, `وحدي • ص ${L.num(paper ? A.Paper.at(b) : at.p)} من ${L.num(sp.to)}`) : L('لسه مفيش خطة أوراد', 'No reading plan yet', 'لا توجد خطة أوراد بعد'),
        short: pages ? L(`ص ${L.num(at.p)} من ${L.num(sp.to)}`, `p. ${at.p} of ${sp.to}`) : L('لسه مفيش خطة', 'No plan yet', 'لا توجد خطة بعد'),
        page: at.p,
        cta: at.cont ? L('كمّل', 'Continue', 'تابِع') : L('ابدأ', 'Start', 'ابدأ'),
      });
      if (pages) Object.assign(out, { pct: Math.round((got / pages) * 100), done: got >= pages, progress: L(`${L.num(got)} من ${L.count(pages, 'page')}`, `${got} of ${pages} pages`) });
    }
    if (b.paper && A.Paper && !out.done) out.cta = L('سجّل', 'Log', 'سجّل'); // its button asks for the page (paper.js)
    const sv = G.streakView(S.me);
    if (sv.n > 0) Object.assign(out, { streak: L.num(sv.n), risk: !!sv.risk });
    if (G.goalOf) {
      const g = G.goalOf(S.me);
      if (g.on) Object.assign(out, { goal: goalText(g.have, g.pages) + (g.done ? ' 🎯' : ''), goalDone: !!g.done, goalNew: goalText(0, g.pages) });
    }
    // a day off: nothing expected today (the circle's, or a day off in every book I read: the streak waits too)
    if (G.offToday && (G.offToday() || (G.memberOffCfg && G.isOff(U.today(), G.memberOffCfg()))))
      Object.assign(out, { goal: L('النهارده إجازة 🌴 — اقرا لو حابب', 'Day off today 🌴 — read if you like', 'اليوم إجازة 🌴 — اقرأ إن شئت'), goalDone: true, risk: false, off: true });
    // this book alone is off today (round 48): its line says so; the goal and streak stay as they are
    else if (w && G.bookOffToday && G.bookOffToday(b) && !out.done) Object.assign(out, { progress: L('الكتاب ده إجازة النهارده 🌴 — اقرا لو حابب', 'This book has a day off today 🌴 — read if you like', 'هذا الكتاب في إجازة اليوم 🌴 — اقرأ إن شئت'), offBook: true });
    return out;
  };

  let last = '';
  let timer = 0;
  W.push = (leaving) => {
    clearTimeout(timer);
    timer = 0;
    const p = plug();
    if (!p || !p.update || !S.me || !S.loaded.members || !S.loaded.books || !S.loaded.prog) return;
    // my place lives in my private doc, and a cached copy may be older than the server (another phone moved on, or
    // back by hand): wait for both (round 59; `naqra:fresh` bumps D.onChange, which schedules a push). Offline, this
    // phone's own copy is the newest there is; so is it on leaving the app (`leaving`) when the first refresh never
    // finished (a weak signal): what I read here is in it
    if (!S.loaded.priv || !(D.fresh() || navigator.onLine === false || leaving === true)) return;
    let data;
    try {
      data = W.data();
    } catch (e) {
      return console.warn('widget', e);
    }
    const key = JSON.stringify(data);
    if (key === last) return;
    last = key;
    Promise.resolve(p.update({ data })).catch(() => (last = ''));
  };
  W.schedule = () => {
    if (!P.native || timer) return;
    timer = setTimeout(W.push, 1500);
  };
  W.clear = () => {
    const p = plug();
    last = '';
    clearTimeout(timer);
    timer = 0;
    return p && p.clear ? Promise.resolve(p.clear()).catch(() => {}) : Promise.resolve();
  };

  D.onChange(W.schedule);
  // leaving the app (home button, screen off): the widget is up to date right away
  document.addEventListener('visibilitychange', () => document.hidden && P.native && W.push(true));
  const setLang = L.set;
  L.set = function () {
    const r = setLang.apply(this, arguments);
    W.schedule();
    return r;
  };
})();
