/* Today (home), onboarding and the signed-out screen. */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const S = A.S;
  const D = A.D;
  const G = A.G;
  const V = A.V;
  const esc = U.esc;
  const icon = U.icon;

  const WISDOM = [
    ['وخيرُ جليسٍ في الزمانِ كتابُ', 'المتنبي', 'And the best companion in any age is a book', 'al-Mutanabbi'],
    ['اقرأ', 'سورة العلق', 'Read', 'Surat al-ʿAlaq'],
    ['القراءة تمنحني أكثر من حياة واحدة', 'عباس محمود العقاد', 'Reading gives me more than one life', 'Abbas al-Aqqad'],
    ['من لم يقرأ إلا كتابًا واحدًا فاحذره', 'مثل', 'Beware the reader of a single book', 'Proverb'],
    ['الكتاب وعاءٌ مُلئ علمًا', 'الجاحظ', 'A book is a vessel filled with knowledge', 'al-Jahiz'],
    ['العلم صيدٌ والكتابة قيده', 'الإمام الشافعي', 'Knowledge is the catch; writing is its tether', 'al-Shafiʿi'],
    ['بيتٌ بلا كتب كجسدٍ بلا روح', 'شيشرون', 'A room without books is like a body without a soul', 'Cicero'],
    ['الكتب حدائق العلماء', 'مثل عربي', 'Books are the gardens of the learned', 'Arabic proverb'],
  ];

  /* «اليوم»: one phone screen — today's portion, who is where in it, and a swipeable row of small cards.
     The circle's news, notes and leaderboard live in the «الحلقة» tab. */
  V.screens.home = () => {
    const reading = [...S.books.values()].filter((b) => (b.status || 'reading') === 'reading').sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt)));
    // The main book: the one whose next portion of mine is due first.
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
    // A circle with no book yet gets a short checklist; the game cards wait until there is something to read.
    const fresh = !S.books.size;
    return `<div class="home simple">
      <div class="home-main">
        ${A.Upd ? A.Upd.banner() : ''}
        ${V.offBanner ? V.offBanner() : ''}
        ${pokesBlock()}
        ${V.sections('home', { primary, reading })}
        ${primary ? heroCard(primary) : fresh ? startList() : noBooks()}
        ${primary ? raceCard(primary) : ''}
      </div>
      <div class="home-side">${D.canWrite() && !fresh ? homeCards(true) : ''}</div>
    </div>`;
  };

  /* First steps of a new circle: add a book → make a plan → invite people, each ticked when done. */
  function startList() {
    const canUp = D.canWrite();
    const people = D.memberIds().length;
    const steps = [
      { k: 'book', done: false, t: L('ضيف أول كتاب', 'Add the first book', 'أضف أول كتاب'), s: L('ارفع الـPDF اللي هتقروه سوا', "Upload the PDF you'll read together", 'ارفع ملف PDF الذي ستقرؤونه معًا'), btn: canUp ? (c) => `<button class="btn sm ${c}" data-act="add-book">${icon('upload')}${L('ضيف', 'Add', 'أضف')}</button>` : null },
      { k: 'plan', done: false, t: L('اعملوا خطة', 'Make a plan', 'ضعوا خطة'), s: L('قسّموه أوراد: ورد صغير كل يوم', 'Split it into small daily portions', 'قسّموه أورادًا: وردًا صغيرًا كل يوم'), btn: null },
      { k: 'invite', done: people > 1, t: L('اعزم صحابك', 'Invite your friends', 'ادعُ أصدقاءك'), s: people > 1 ? L(`الحلقة فيها ${L.count(people, 'member')}`, `${people} members so far`, `في الحلقة ${L.count(people, 'member')}`) : L('ابعتلهم لينك الحلقة', 'Send them the circle link', 'أرسل إليهم رابط الحلقة'), btn: (c) => `<button class="btn sm ${c}" data-act="invite">${icon('share')}${people > 1 ? L('اعزم تاني', 'Invite more', 'ادعُ المزيد') : L('اعزم', 'Invite', 'ادعُ')}</button>` },
    ];
    const next = steps.find((x) => !x.done);
    const nDone = steps.filter((x) => x.done).length;
    return `<section class="card hero-empty first-steps">
      <div class="he-art" aria-hidden="true">${[0, 1, 2].map((i) => `<span class="star8 ${['gold', 'lapis', 'jade'][i]}"></span>`).join('')}</div>
      <h2>${L('يلا نبدأ الحلقة', "Let's get the circle going", 'لنبدأ الحلقة')}</h2>
      <p>${L(`٣ خطوات وتبدأوا تقرأوا سوا${nDone ? ` • ${L.of(nDone, 3)} خلصت` : ''}`, `Three steps to reading together${nDone ? ` • ${nDone} of 3 done` : ''}`, `ثلاث خطوات وتبدؤون القراءة معًا${nDone ? ` • ${L.of(nDone, 3)} تمّت` : ''}`)}</p>
      <ol class="sl-steps">${steps.map((x, i) => `<li class="sl-${x.k}${x.done ? ' done' : x === next ? ' now' : ' later'}">
          <span class="sl-n">${x.done ? icon('check') : L.num(i + 1)}</span>
          <span class="sl-t"><b>${x.t}</b><small>${x.s}</small></span>
          ${x.btn ? x.btn(x === next ? 'gold' : 'ghost') : ''}</li>`).join('')}</ol>
      <button class="lnk sm" data-act="bulk-shelf">${icon('shelf')}${L('وعلى ما ييجي: ضيف كتب قريتها لمكتبتك', 'Meanwhile: add books you have read', 'وإلى أن يصل: أضف كتبًا قرأتها')}</button>
    </section>`;
  }

  function noBooks() {
    const canUp = D.canWrite();
    return `<section class="card hero-empty">
      <div class="he-art" aria-hidden="true">${[0, 1, 2].map((i) => `<span class="star8 ${['gold', 'lapis', 'jade'][i]}"></span>`).join('')}</div>
      <h2>${L('يلا نختار أول كتاب', "Let's pick our first book", 'لنختر أول كتاب')}</h2>
      <p>${L('ارفع كتاب PDF، قسّموه أوراد، وابدأوا تقرأوا سوا. ولحد ما الكتاب ييجي، ضيف الكتب اللي قريتها قبل كده لمكتبتك واكسب XP.', 'Upload a PDF, split it into daily portions and start reading together. Meanwhile, add books you have already read to your shelf and earn XP.', 'ارفع كتاب PDF، وقسّموه أورادًا، وابدؤوا القراءة معًا. وإلى أن يصل الكتاب، أضف الكتب التي قرأتها من قبل إلى مكتبتك واكسب XP.')}</p>
      <div class="row-btns center">${canUp ? `<button class="btn gold" data-act="add-book">${icon('upload')}${L('ضيف كتاب', 'Add a book', 'أضف كتابًا')}</button>` : ''}<button class="btn ghost" data-act="bulk-shelf">${icon('shelf')}${L('ضيف كتب قريتها', 'Add books I have read', 'أضف كتبًا قرأتها')}</button></div>
    </section>`;
  }

  /* Today's small goal: a ring with the pages read today, the pages left and about how long they take. */
  function goalStrip() {
    if (!D.joined()) return '';
    const g = G.goalOf(S.me);
    const sv = G.streakView(S.me);
    const wk = sv.weekly && sv.risk ? `<span class="dg-wk">${icon('flame')}${sv.hint}</span>` : '';
    if (!g.on) return wk ? `<div class="dgoal only-wk">${wk}</div>` : '';
    const left = Math.max(0, g.pages - g.have);
    const sub = g.done
      ? L('هدف النهارده اتحقق 🎯', "Today's goal is done 🎯", 'تحقق هدف اليوم 🎯')
      : L(`فاضل ${L.count(left, 'page')} • حوالي ${G.timeText(G.minutesFor(left))}`, `${left} to go • about ${G.timeText(G.minutesFor(left))}`, `بقي ${L.count(left, 'page', 'nom')} • نحو ${G.timeText(G.minutesFor(left))}`);
    return `<button class="dgoal${g.done ? ' done' : ''}" data-go="settings" aria-label="${L('هدفك اليومي — غيّره من الإعدادات', 'Your daily goal — change it in Settings', 'هدفك اليومي — غيّره من الإعدادات')}">
      ${V.ring(g.have / g.pages, icon(g.done ? 'check' : 'target'), g.done ? 'jade' : 'gold', 42)}
      <span class="dg-t"><b>${g.have > g.pages
        ? L(`${L.count(g.have, 'page')} النهارده ✓ (الهدف ${L.num(g.pages)})`, `${g.have} pages today ✓ (goal ${g.pages})`, `${L.count(g.have, 'page')} اليوم ✓ (الهدف ${L.num(g.pages)})`)
        : L(`${L.num(g.have)} من ${L.count(g.pages, 'page')} النهارده`, `${g.have} of ${g.pages} pages today`, `${L.num(g.have)} من ${L.count(g.pages, 'page')} اليوم`)}</b>
        <small>${sub}${g.auto ? ` • ${L('هدف بيكبر معاك', 'a goal that grows with you', 'هدف ينمو معك')}` : ''}</small>${wk}</span>
    </button>`;
  }

  /* "At this pace you'll finish on …" and how that compares with the plan (only with enough reading to go on). */
  V.forecastLine = (b, cls = '') => {
    const f = G.forecast(b);
    if (!f) return '';
    const cmp = G.forecastCompare(f);
    return `<p class="fcast ${cls}${f.diff != null && f.diff < 0 ? ' behind' : ''}">${icon('flag')}<span>${G.forecastText(f)}${cmp ? `<small>${cmp}</small>` : ''}</span></p>`;
  };

  /* The hero's forecast in one line: «هتخلّص الكتاب يوم ١٥ نوفمبر • قبل الخطة بيوم» (as on the book page). */
  function heroForecast(b) {
    const f = G.forecast(b);
    if (!f) return '';
    const cmp = G.forecastCompare(f);
    return `<p class="fcast hero-fc${f.diff != null && f.diff < 0 ? ' behind' : ''}">${icon('flag')}<span>${G.forecastShort(f)}${cmp ? `<span class="hi-dot"> • </span><small>${cmp}</small>` : ''}</span></p>`;
  }

  function heroCard(b) {
    const ws = G.wirds(b);
    const prog = D.prog(b.id);
    const w = G.myCurrent(b);
    const last = (prog && prog.last) || 1;
    const pct = Math.round(Math.min(1, U.rangesCountIn(prog && prog.seen, 1, b.pages || 1) / (b.pages || 1)) * 100);
    const head = (lines) => `<div class="hero-top">
        <button class="hero-cover" data-go="book-${esc(b.id)}" aria-label="${L('صفحة الكتاب', 'Book page')}">${V.cover(b, 'hero')}</button>
        <div class="hero-info">
          <span class="tag">${L('بنقراه سوا', 'Reading together', 'نقرؤه معًا')}${pct ? `<span class="tag-pct">${L.num(pct)}${L.isAr() ? '٪' : '%'}</span>` : ''}</span>
          <h2 class="book-t" dir="auto"><button data-go="book-${esc(b.id)}">${esc(b.title)}</button></h2>
          ${lines}
        </div>
      </div>`;
    if (!ws.length) {
      return `<section class="card wcard hero">${head(`${b.author ? `<p class="muted" dir="auto">${esc(b.author)}</p>` : ''}<p class="hi-sub">${L('لسه مفيش خطة. قسّموه أوراد عشان كل واحد يعرف هيقرأ إيه وإمتى.', 'No plan yet. Split it into portions so everyone knows what to read and when.', 'لا توجد خطة بعد. قسّموه أورادًا ليعرف كل واحد ماذا سيقرأ ومتى.')}</p>`)}
        ${heroForecast(b)}
        <div class="hero-acts">${V.canPlan(b) ? `<button class="btn gold big" data-act="plan" data-b="${esc(b.id)}">${icon('calendar')}${L('اعمل خطة', 'Make a plan', 'ضع خطة')}</button>` : ''}<button class="btn big${V.canPlan(b) ? ' ghost' : ''}" data-act="read" data-b="${esc(b.id)}">${icon('play', 'flip-rtl')}${last > 1 ? L(`كمّل من ص ${L.num(last)}`, `Continue from p. ${last}`, `تابِع من ص ${L.num(last)}`) : L('ابدأ القراية', 'Start reading', 'ابدأ القراءة')}</button></div>
      </section>`;
    }
    if (!w) {
      const fin = prog && prog.finished;
      return `<section class="card wcard hero">${head(`<p class="hi-w">${L('خلّصت كل الأوراد!', 'All portions done!', 'أنهيت كل الأوراد!')}</p><p class="hi-sub">${fin ? L('وخلّصت الكتاب كمان. شجّع الباقيين 👏', 'And you finished the book. Cheer the others on 👏', 'وأنهيت الكتاب أيضًا. شجّع الآخرين 👏') : L('فاضل تعلّم إنك خلّصت الكتاب', 'Mark the book as finished', 'بقي أن تعلّم أنك أنهيت الكتاب')}</p>`)}
        ${pathStrip(b, ws, null)}
        <div class="hero-acts">${!fin && D.canWrite() ? `<button class="btn big" data-act="finish-book" data-b="${esc(b.id)}">${icon('trophy')}${L('خلّصت الكتاب', 'I finished the book', 'أنهيت الكتاب')}</button>` : ''}<button class="btn ghost big" data-go="book-${esc(b.id)}">${L('صفحة الكتاب', 'Book page')}</button></div>
      </section>`;
    }
    const total = w.to - w.from + 1;
    const seen = U.rangesCountIn(prog && prog.seen, w.from, w.to);
    const left = Math.max(0, total - seen);
    const startAt = last >= w.from && last <= w.to ? last : w.from;
    const st = G.wirdStatus(b, w);
    const bh = G.behind(b);
    const behind = bh.late.length > 0;
    const t = G.timeText(G.minutesFor(behind ? bh.pages : left));
    const sub = behind
      ? L(`فاضل ${L.count(bh.pages, 'page')} عشان تلحق الحلقة • حوالي ${t}`, `${bh.pages} pages to catch up • about ${t}`, `بقي ${L.count(bh.pages, 'page', 'nom')} لتلحق بالحلقة • نحو ${t}`)
      : left === total
        ? L(`${L.count(total, 'page')} • الورد ده حوالي ${t}`, `${total} pages • this portion takes about ${t}`, `${L.count(total, 'page')} • هذا الورد نحو ${t}`)
        : left
          ? L(`فاضل ${L.count(left, 'page')} • حوالي ${t}`, `${left} pages left • about ${t}`, `بقي ${L.count(left, 'page', 'nom')} • نحو ${t}`)
          : L('قريت صفحاته كلها — علّم إنك خلّصته', 'You read every page — mark it done', 'قرأت صفحاته كلها — علّم أنك أنهيته');
    const ready = bh.readyToMark;
    const catchRow = behind && !G.offToday() // no push to catch up on a day off
      ? `<div class="catchup">
          ${ready.length > 1
            ? `<button class="btn jade sm" data-act="mark-wirds" data-b="${esc(b.id)}" data-ws="${esc(ready.map((x) => x.id).join(','))}">${icon('check')}${L(`علّم الأوراد ${L.num(ready[0].n)}–${L.num(ready[ready.length - 1].n)} خلصوا`, `Mark portions ${ready[0].n}–${ready[ready.length - 1].n} done`, `علّم أنك أنهيت الأوراد ${L.num(ready[0].n)}–${L.num(ready[ready.length - 1].n)}`)}</button>`
            : `<span>${icon('bolt')}${L(`اقرا ${L.count(Math.min(10, bh.pages), 'page')} بس النهارده وانت كده بتقرّب`, `Just ${Math.min(10, bh.pages)} pages today and you're closer`, `اقرأ ${L.count(Math.min(10, bh.pages), 'page')} فقط اليوم وستقترب`)}</span><button class="btn ghost sm" data-act="read" data-b="${esc(b.id)}" data-p="${startAt}">${icon('play', 'flip-rtl')}${L(`يلا ${L.count(Math.min(10, bh.pages), 'page')}`, `Go: ${Math.min(10, bh.pages)} pages`, `هيا: ${L.count(Math.min(10, bh.pages), 'page')}`)}</button>`}
          <button class="lnk" data-act="catch-up" data-b="${esc(b.id)}">${L('خطة اللحاق', 'Catch-up plan')}</button>
        </div>`
      : '';
    // Beside the cover: the book, this portion (its chapter) and its day. Under it, two quiet lines: the time
    // left, and where this pace ends the book. Then the path and the buttons.
    return `<section class="card wcard hero${behind ? ' behind' : ''}">
      ${head(`${behind ? `<span class="tag late">${L(`متأخر ${L.count(bh.late.length, 'wird')}`, `${bh.late.length} portion${bh.late.length > 1 ? 's' : ''} behind`, `متأخر بـ${L.count(bh.late.length, 'wird')}`)}</span>` : ''}<p class="hi-w">${L(`الورد ${L.num(w.n)} • ص ${L.num(w.from)}–${L.num(w.to)}`, `Portion ${w.n} • p. ${w.from}–${w.to}`)}</p>
        ${A.Hd && A.Hd.portionLine(b.id, w) ? `<p class="hi-hd">${icon('list')}<span dir="auto">${esc(A.Hd.portionLine(b.id, w))}</span></p>` : ''}
        <p class="due ${st}">${L.due(w.due)}</p>`)}
      <div class="hi-meta">
        <p class="hi-sub">${icon('clock')}<span>${sub}</span></p>
        ${G.gapDay(b) ? `<p class="hi-gap">🔄 ${behind ? L('النهارده يوم تعويض: الحق اللي فاتك', 'Today is a catch-up day: catch up', 'اليوم يوم تعويض: الحق ما فاتك') : L('النهارده يوم تعويض: مفيش ورد جديد', 'Today is a catch-up day: no new portion', 'اليوم يوم تعويض: لا ورد جديد')}</p>` : ''}
        ${heroForecast(b)}
      </div>
      ${catchRow}
      ${pathStrip(b, ws, w)}
      <div class="hero-acts">
        <button class="btn big cta" data-act="read" data-b="${esc(b.id)}" data-p="${startAt}">${startAt > w.from ? L(`كمّل من ص ${L.num(startAt)}`, `Continue from p. ${startAt}`, `تابِع من ص ${L.num(startAt)}`) : L('يلا نقرأ', 'Start reading', 'لنقرأ')}${icon('play', 'flip-rtl')}</button>
        ${D.canWrite() ? `<button class="btn jade big" data-act="mark-wird" data-b="${esc(b.id)}" data-w="${esc(w.id)}" aria-label="${L('خلّصته', 'Done', 'أنهيته')}">${icon('check')}<span>${L('خلّصته', 'Done', 'أنهيته')}</span></button>` : ''}
      </div>
      <button class="lnk sm hero-quick" data-act="read-quick" data-b="${esc(b.id)}" data-p="${startAt}">${icon('clock')}${L(`مستعجل؟ ${L.count(5, 'minute')} بس`, 'In a hurry? Just 5 minutes', `مستعجل؟ ${L.count(5, 'minute')} فقط`)}</button>
    </section>`;
  }

  /* A short path of portions around the current one: done ✓, today ★, the rest numbered, the last one a trophy. */
  function pathStrip(b, ws, w) {
    if (ws.length < 2) return '';
    const ci = w ? ws.indexOf(w) : ws.length - 1;
    const n = Math.min(7, ws.length);
    let from = Math.max(0, Math.min(ci - 2, ws.length - n));
    const slice = ws.slice(from, from + n);
    let doneN = 0;
    const nodes = slice
      .map((x) => {
        const st = G.wirdStatus(b, x);
        const done = st === 'done' || st === 'late-done';
        if (done) doneN++;
        const cur = w && x.id === w.id;
        const lastOne = x === ws[ws.length - 1];
        const cls = done ? 'done' : cur ? 'cur' : st === 'late' ? 'late' : '';
        const inner = done ? icon('check') : cur ? '<span class="star8 xs"></span>' : lastOne ? icon('trophy') : L.num(x.n);
        return `<span class="wp-n ${cls}" title="${L(`الورد ${L.num(x.n)}`, `Portion ${x.n}`)}">${inner}</span>`;
      })
      .join('');
    const fill = slice.length > 1 ? Math.min(1, Math.max(0, (doneN - 0.5) / (slice.length - 1))) : 0;
    return `<button class="wpath" data-go="book-${esc(b.id)}" aria-label="${L(`الأوراد: ${L.num(G.wirds(b).filter((x) => /done/.test(G.wirdStatus(b, x))).length)} من ${L.num(ws.length)} خلصوا`, `Portions: ${ws.filter((x) => /done/.test(G.wirdStatus(b, x))).length} of ${ws.length} done`, `الأوراد المنتهية: ${L.num(G.wirds(b).filter((x) => /done/.test(G.wirdStatus(b, x))).length)} من ${L.num(ws.length)}`)}">
      <i class="wp-line"><i style="width:${Math.round(fill * 100)}%"></i></i>${nodes}</button>`;
  }

  /* Where everyone is inside the current portion: a track from its first page to its last. */
  function raceCard(b) {
    const mine = G.myCurrent(b);
    const grp = G.groupCurrent(b);
    const iAmBehind = !!(mine && grp && mine.n < grp.n);
    const w = iAmBehind ? grp : mine || grp;
    if (!w) return '';
    const members = D.memberIds();
    if (members.length < 2) {
      return `<section class="card race solo">${icon('users')}<div><b>${L('القراية أحلى مع حد', 'Reading is better together', 'القراءة أجمل مع الآخرين')}</b><p class="muted sm">${L('اعزم صحابك أو عيلتك، وشوفوا مين وصل فين في الورد.', 'Invite friends or family and see who is where in each portion.', 'ادعُ أصدقاءك أو عائلتك، وشاهدوا أين وصل كل واحد في الورد.')}</p></div><button class="btn sm gold" data-act="invite">${icon('share')}${L('ادعُ', 'Invite')}</button></section>`;
    }
    const total = w.to - w.from + 1;
    const live = new Map(D.readingNow(b.id).map((x) => [x.uid, x.p]));
    const rows = members.map((uid) => {
      const p = D.prog(b.id, uid);
      const done = !!(p && p.done && p.done[w.id]);
      const at = live.has(uid) ? live.get(uid) : (p && p.last) || 0;
      const f = done ? 1 : at < w.from ? 0 : U.clamp((at - w.from + 1) / total, 0, 0.94);
      return { uid, done, at, f, live: live.has(uid), t: done ? p.done[w.id] : '' };
    });
    const me = rows.find((r) => r.uid === S.me);
    const doneRows = rows.filter((r) => r.done).sort((a, b2) => String(a.t).localeCompare(String(b2.t)));
    const first = doneRows[0];
    const liveOther = rows.find((r) => r.live && r.uid !== S.me);
    let action = '';
    if (D.canWrite() && first && first.uid !== S.me)
      action = `<button class="pill gold" data-act="poke" data-to="${esc(first.uid)}" data-kind="cheer" data-b="${esc(b.id)}" data-w="${esc(w.id)}">${icon('clap')}${L(`شجّع ${esc(D.name(first.uid))}`, `Cheer ${esc(D.name(first.uid))}`)}</button>`;
    else if (liveOther) action = `<button class="pill jade" data-act="read" data-b="${esc(b.id)}" ${liveOther.at ? `data-p="${liveOther.at}"` : ''}><span class="pulse"></span>${L(`اقرا مع ${esc(D.name(liveOther.uid))}`, `Read with ${esc(D.name(liveOther.uid))}`, `اقرأ مع ${esc(D.name(liveOther.uid))}`)}</button>`;
    // One row per member: their place in the portion, never piled on top of each other.
    const order = rows.slice().sort((a, b2) => b2.f - a.f || (a.uid === S.me ? -1 : 1));
    const shown = order.length > 6 ? order.slice(0, 5) : order;
    if (me && !shown.includes(me)) shown[shown.length - 1] = me;
    const rowHtml = (r) => `<li><button class="rc-row${r.uid === S.me ? ' me' : ''}${r.done ? ' done' : ''}" data-act="who" data-uid="${esc(r.uid)}" data-b="${esc(b.id)}" data-w="${esc(w.id)}">
        <span class="rc-av-s">${D.avatar(r.uid, 'sm')}${r.live ? '<i class="on-dot"></i>' : ''}</span>
        <b dir="auto">${r.uid === S.me ? L('إنت', 'You', 'أنت') : esc(D.name(r.uid))}</b>
        <i class="rc-mini"><i style="width:${Math.round(r.f * 100)}%"></i></i>
        <small>${r.done ? L('خلاص ✓', 'Done ✓', 'تمّ ✓') : r.at >= w.from ? `${L('ص', 'p.')} ${L.num(r.at)}` : L('لسه', 'Not yet', 'ليس بعد')}</small></button></li>`;
    const tab = ['now', 'all', 'book'].includes(raceTab) ? raceTab : 'now';
    const tabs = [['now', L('الورد ده', 'This portion', 'هذا الورد')], ['all', L('الأوراد كلها', 'All portions', 'كل الأوراد')], ['book', L('الكتاب كله', 'Whole book', 'الكتاب كله')]];
    let pane = '';
    if (tab === 'now')
      pane = `<ul class="rc-rows">${shown.map(rowHtml).join('')}</ul>
      <div class="rc-labels"><span>${L('ص', 'p.')} ${L.num(w.from)} – ${L.num(w.to)}</span><span>${doneRows.length ? L(`${L.num(doneRows.length)} من ${L.num(members.length)} خلّصوا`, `${doneRows.length} of ${members.length} done`, `${L.num(doneRows.length)} من ${L.num(members.length)} أنهوا`) : L('لسه محدش خلّصه', 'Nobody has finished it yet', 'لم يُنهِه أحد بعد')}</span>${order.length > shown.length ? `<button class="lnk sm" data-go="book-${esc(b.id)}" data-tab="people">${L(`و${L.num(order.length - shown.length)} كمان`, `+${order.length - shown.length} more`, `و${L.num(order.length - shown.length)} آخرون`)}</button>` : ''}</div>
      ${iAmBehind ? `<p class="rc-behind">${L(`الحلقة في الورد ${L.num(grp.n)} وإنت لسه في الورد ${L.num(mine.n)} — شد حيلك وهتلحقهم`, `The circle is on portion ${grp.n}, you're on ${mine.n} — you can catch up`, `الحلقة في الورد ${L.num(grp.n)} وأنت ما زلت في الورد ${L.num(mine.n)} — اجتهد وستلحق بهم`)}</p>` : ''}`;
    else if (tab === 'all') pane = raceAll(b, members, grp || w);
    else pane = raceBook(b, members, live);
    return `<section class="card race" data-b="${esc(b.id)}">
      <header><h3>${tab === 'now' ? L(`مين وصل فين في الورد ${L.num(w.n)}`, `Who is where in portion ${w.n}`, `أين وصل كل واحد في الورد ${L.num(w.n)}`) : L('مين وصل فين', 'Who is where', 'أين وصل كل واحد')}</h3>${tab === 'now' ? action : ''}</header>
      <div class="seg rc-tabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-act="race-tab" data-t="${k}">${t}</button>`).join('')}</div>
      <div class="rc-pane" data-tab="${tab}">${pane}</div>
    </section>`;
  }

  /* The race card's tab (kept per phone); a swipe on the card moves between them too. */
  let raceTab = U.store.get('raceTab', 'now');
  V.actions['race-tab'] = (a) => {
    raceTab = a.dataset.t;
    U.store.set('raceTab', raceTab);
    V.render();
  };
  const RACE_TABS = ['now', 'all', 'book'];
  let swipe0 = null;
  document.addEventListener('touchstart', (e) => {
    const pane = e.target.closest && e.target.closest('.race .rc-pane');
    swipe0 = pane && e.touches.length === 1 && !e.target.closest('.rc-mx-wrap') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (!swipe0) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipe0.x;
    const dy = t.clientY - swipe0.y;
    swipe0 = null;
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    const rtl = document.documentElement.dir === 'rtl';
    const step = (dx > 0) === rtl ? 1 : -1; // the next tab sits towards the reading direction
    const i = RACE_TABS.indexOf(raceTab) + step;
    if (i < 0 || i >= RACE_TABS.length) return;
    raceTab = RACE_TABS[i];
    U.store.set('raceTab', raceTab);
    V.render();
  }, { passive: true });

  /* «الأوراد كلها»: a dot per portion and member (✓ done, half: started, red ring: late), the circle's
     current portion marked; it opens scrolled to it. One tap cheers everyone who missed a portion. */
  function raceAll(b, members, cur) {
    const ws = G.wirds(b);
    const today = U.today();
    const people = members.slice().sort((x, y) => (x === S.me ? -1 : y === S.me ? 1 : 0));
    const missed = [];
    let head = '<span class="rc-mx-n"></span>';
    for (const w of ws) head += `<button class="rc-mx-h${w.id === cur.id ? ' cur' : ''}" data-act="wird" data-b="${esc(b.id)}" data-w="${esc(w.id)}" aria-label="${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`)}">${L.num(w.n)}</button>`;
    let body = '';
    for (const u of people) {
      const p = D.prog(b.id, u);
      let late = 0;
      body += `<span class="rc-mx-n${u === S.me ? ' me' : ''}">${D.avatar(u, 'xs')}<b dir="auto">${u === S.me ? L('إنت', 'You', 'أنت') : esc(D.name(u))}</b></span>`;
      for (const w of ws) {
        const done = !!(p && p.done && p.done[w.id]);
        const seen = !done && U.rangesCountIn(p && p.seen, w.from, w.to);
        const f = seen ? Math.max(8, Math.round((seen / (w.to - w.from + 1)) * 100)) : 0; // how much of it, as a slice
        const isLate = !done && w.due < today;
        if (isLate) late++;
        const t = done ? L('خلّص', 'done', 'أنهى') : isLate ? L('فاته', 'missed', 'فاته') : seen ? L('بدأ', 'started', 'بدأ') : L('لسه', 'not yet', 'ليس بعد');
        body += `<i class="rc-mx-c${done ? ' d' : seen ? ' h' : ''}${isLate ? ' late' : ''}${w.id === cur.id ? ' cur' : ''}"${seen ? ` style="--f:${f}%"` : ''} title="${esc(D.name(u))} • ${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`)}: ${t}${seen ? ` (${L.of(seen, w.to - w.from + 1)})` : ''}"></i>`;
      }
      if (late && u !== S.me) missed.push({ u, late });
    }
    const names = missed.map((x) => `${esc(D.name(x.u))} (${L.num(x.late)})`).join('، ');
    const foot = missed.length
      ? `<div class="rc-missed"><small>${L(`فاتهم أوراد: ${names}`, `Behind: ${names}`, `فاتتهم أوراد: ${names}`)}</small>${D.canWrite() ? `<button class="pill gold" data-act="cheer-missed" data-b="${esc(b.id)}" data-to="${esc(missed.map((x) => x.u).join(','))}">${icon('clap')}${missed.length > 1 ? L('شجّعهم كلهم', 'Cheer them all', 'شجّعهم جميعًا') : L(`شجّع ${esc(D.name(missed[0].u))}`, `Cheer ${esc(D.name(missed[0].u))}`)}</button>` : ''}</div>`
      : `<small class="rc-ok">${L('الحلقة كلها ماشية مع الخطة 👏', 'The whole circle is on track 👏', 'الحلقة كلها ماضية مع الخطة 👏')}</small>`;
    return `<div class="rc-mx-wrap"><div class="rc-mx" style="--n:${ws.length}">${head}${body}</div></div>
      <p class="rc-key"><span><i class="rc-mx-c d"></i>${L('خلّص', 'Done', 'أنهى')}</span><span><i class="rc-mx-c h"></i>${L('بدأ', 'Started', 'بدأ')}</span><span><i class="rc-mx-c"></i>${L('لسه', 'Not yet', 'ليس بعد')}</span><span><i class="rc-mx-c late"></i>${L('فاته', 'Missed', 'فاته')}</span></p>
      ${foot}`;
  }

  /* «الكتاب كله»: everyone on a line across the whole book (ticks at portions), how much of it they read. */
  function raceBook(b, members, live) {
    const ws = G.wirds(b);
    const N = Math.max(1, b.pages || (ws.length ? ws[ws.length - 1].to : 1));
    const people = members.map((u) => {
      const p = D.prog(b.id, u);
      // pages read in the app, plus the pages of portions marked done (read on paper or elsewhere)
      const doneWs = ws.filter((w) => p && p.done && p.done[w.id]);
      let read = 0;
      for (let pg = 1; pg <= N; pg++) if (U.rangesHas(p && p.seen, pg) || doneWs.some((w) => pg >= w.from && pg <= w.to)) read++;
      const reach = doneWs.reduce((m, w) => Math.max(m, w.to), 0);
      const at = Math.max(live.has(u) ? live.get(u) : (p && p.last) || 0, reach);
      const done = doneWs.length;
      return { u, f: Math.min(1, read / N), at: U.clamp(at, 0, N), done };
    }).sort((x, y) => y.f - x.f || (x.u === S.me ? -1 : 1));
    const pos = (pg) => Math.round(((Math.max(1, pg) - 1) / Math.max(1, N - 1)) * 1000) / 10;
    const ticks = ws.slice(1).map((w) => `<i style="inset-inline-start:${pos(w.from)}%"></i>`).join('');
    const avg = people.reduce((s, x) => s + x.f, 0) / people.length;
    return `<ul class="rc-lanes">${people.map((x) => `<li class="${x.u === S.me ? 'me' : ''}"><button class="rc-lane" data-act="who" data-uid="${esc(x.u)}" data-b="${esc(b.id)}">
        <b dir="auto">${x.u === S.me ? L('إنت', 'You', 'أنت') : esc(D.name(x.u))}</b>
        <span class="rc-tr"><span class="rc-tk">${ticks}</span><i class="rc-fill" style="width:${Math.round(x.f * 100)}%"></i>${x.at ? `<span class="rc-at" style="inset-inline-start:${pos(x.at)}%">${D.avatar(x.u, 'xs')}</span>` : ''}</span>
        <small>${!x.f && !x.done ? L('لسه', 'Not yet', 'ليس بعد') : `${L.num(Math.round(x.f * 100))}${L.isAr() ? '٪' : '%'}${ws.length && x.done ? ` • ${L(`${L.num(x.done)} من ${L.count(ws.length, 'wird')}`, `${x.done} of ${ws.length}`, `${L.num(x.done)} من ${L.count(ws.length, 'wird')}`)}` : ''}`}</small></button></li>`).join('')}</ul>
      <p class="rc-labels"><span>${L(`الحلقة كلها قرت ${L.num(Math.round(avg * 100))}٪ من الكتاب`, `The circle has read ${Math.round(avg * 100)}% of the book together`, `قرأت الحلقة ${L.num(Math.round(avg * 100))}٪ من الكتاب`)}</span><span>${L.count(N, 'page')}</span></p>`;
  }

  // «الأوراد كلها» opens on the circle's current portion (once per book, so it doesn't fight the finger)
  let mxShown = '';
  V.after = V.after || [];
  V.after.push((scr) => {
    const wrap = scr.querySelector('.rc-mx-wrap');
    const cur = wrap && wrap.querySelector('.rc-mx-h.cur');
    if (!cur) return;
    const key = cur.dataset.b + '|' + cur.dataset.w;
    if (key === mxShown) return;
    mxShown = key;
    const r = cur.getBoundingClientRect();
    const c = wrap.getBoundingClientRect();
    wrap.scrollLeft += r.left + r.width / 2 - (c.left + c.width / 2);
  });

  V.actions['cheer-missed'] = async (a) => {
    const to = (a.dataset.to || '').split(',').filter(Boolean);
    a.disabled = true;
    let sent = 0;
    for (const u of to) if (await V.poke(u, 'cheer', { b: a.dataset.b, quiet: true })) sent++;
    U.toast(sent ? L(`التشجيع وصل لـ${L.count(sent, 'member')} 👏`, `Cheered ${sent} ${sent > 1 ? 'members' : 'member'} 👏`, `وصل التشجيع إلى ${L.count(sent, 'member')} 👏`) : L('اتبعت النهارده خلاص 🙂', 'Already sent today 🙂', 'أرسلته اليوم بالفعل 🙂'));
  };


  function otherBooks(list) {
    return `<section class="obooks"><h3>${L('كتب تانية بنقراها', 'Also reading', 'كتب أخرى نقرؤها')}</h3>${list
      .map((b) => {
        const w = G.myCurrent(b);
        const st = w ? G.wirdStatus(b, w) : '';
        return `<button class="obook" data-go="book-${esc(b.id)}">${V.cover(b, 'xs')}<span><b dir="auto">${esc(b.title)}</b><small>${w ? `${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`)} • <span class="due ${st}">${L.due(w.due)}</span>` : G.wirds(b).length ? L('كل الأوراد خلصت', 'All portions done', 'انتهت كل الأوراد') : L('من غير خطة', 'No plan yet', 'بلا خطة')}</small></span>${icon('fwd', 'flip')}</button>`;
      })
      .join('')}</section>`;
  }

  /* Small cards: today's quests, this week's reading days, the circle's weekly challenge. */
  function homeCards(questOnly) {
    const q = G.myQuests();
    const nDone = q.filter((x) => x.done).length;
    const next = q.find((x) => !x.done);
    const opened = U.store.get('chest:' + S.me, '') === U.today();
    const chestReady = !next && !opened;
    const s = G.of(S.me);
    const ws = U.weekStart();
    const today = U.today();
    const DAYS = L.isAr() ? ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'] : ['S', 'S', 'M', 'T', 'W', 'T', 'F'];
    let readDays = 0;
    const days = DAYS.map((d, i) => {
      const k = U.addDays(ws, i);
      const on = s.active.has(k);
      if (on && k <= today) readDays++;
      const cls = on ? 'on' : k === today ? 'today' : k > today ? 'later' : 'miss';
      return `<li class="${cls}${k === today ? ' is-today' : ''}"><span>${d}</span><i></i></li>`;
    }).join('');
    const { pages, goal } = G.groupWeek();
    const daysLeft = Math.max(1, U.diffDays(today, U.addDays(ws, 6)) + 1);
    if (questOnly) return `<div class="hcards one">${questsBlock()}</div>`;
    return `<div class="hcards" aria-label="${L('مهام وتحديات', 'Quests and challenges')}">
      <button class="hcard quest${chestReady ? ' ready' : ''}" data-act="${chestReady ? 'chest' : 'quests'}">
        <span class="hc-h"><span class="hc-ic">${icon(chestReady ? 'chest' : 'target')}</span><b>${L('مهام اليوم', "Today's quests")}</b><small>${L.of(nDone, q.length)}</small></span>
        <span class="hc-t">${next ? G.questText(next) : opened ? L('خلّصت مهام النهارده ✓', 'All done for today ✓', 'أنهيت مهام اليوم ✓') : L('افتح الصندوق!', 'Open the chest!')}</span>
        ${V.bar(next ? next.have / next.need : 1, next ? 'gold' : 'jade')}
        <small>${next && next.need > 1 ? `${L.of(Math.min(next.have, next.need), next.need)} • ` : ''}${!opened ? `${L('الصندوق', 'Chest')} +${L.num(G.XP.quests)} XP` : ''}</small>
      </button>
      <button class="hcard week" data-go="me">
        <span class="hc-h"><b>${L('الأسبوع ده', 'This week', 'هذا الأسبوع')}</b><small>${L.of(readDays, 7)}</small></span>
        <span class="hc-t">${s.streak ? L(`${L.count(s.streak, 'day')} ورا بعض`, `${s.streak}-day streak`, `${L.count(s.streak, 'day')} على التوالي`) : L('ابدأ سلسلة النهارده', 'Start a streak today', 'ابدأ سلسلتك اليوم')}</span>
        <ol class="wk">${days}</ol>
      </button>
      ${A.Play ? (() => {
        const bb = A.Play.boss();
        return `<button class="hcard goal boss-mini${bb.dead ? ' dead' : ''}" data-go="circle">
        <span class="hc-h"><b>${L('زعيم الأسبوع', 'Weekly boss', 'زعيم الأسبوع')}</b></span>
        <span class="bm-row"><i class="lot" data-lot="${bb.dead ? '1f381' : bb.mon[0]}" data-key="boss-mini" data-still="40"></i><span class="hc-t">${esc(bb.mon[1])}</span></span>
        <span class="bar"><i style="width:${Math.round((bb.hp / bb.goal) * 100)}%;background:linear-gradient(90deg,#ff6b5a,#e0262f)"></i></span>
        <small>${bb.dead ? L('اتهزم! 🎉', 'Defeated! 🎉', 'هُزم! 🎉') : L(`حياته ${L.num(bb.hp)} من ${L.num(bb.goal)}`, `${bb.hp} of ${bb.goal} health left`, `حياته ${L.num(bb.hp)} من ${L.num(bb.goal)}`)}</small>`;
      })() : `<button class="hcard goal" data-go="circle">
        <span class="hc-h"><b>${L('تحدي الحلقة', 'Circle challenge')}</b></span>
        <span class="hc-t">${L(`${L.num(pages)} من ${L.count(goal, 'page')}`, `${pages} of ${goal} pages`)}</span>
        ${V.bar(pages / goal, pages >= goal ? 'jade' : 'gold')}
        <small>${pages >= goal ? L('الحلقة وصلت للهدف!', 'The circle hit the goal!', 'حققت الحلقة الهدف!') : L(`فاضل ${L.count(daysLeft, 'day')}`, `${daysLeft} days left`, `بقي ${L.count(daysLeft, 'day', 'nom')}`)}</small>`}
      </button>
    </div>`;
  }
  V.actions['mark-wirds'] = (a) => V.markWirds(a.dataset.b, a.dataset.ws.split(',').filter(Boolean));

  /* Catch-up plan: pages a day for a few choices of days, read the late portions in order, or mark the ones read elsewhere. */
  V.actions['catch-up'] = (a) => {
    const b = S.books.get(a.dataset.b);
    if (!b) return;
    const bh = G.behind(b);
    if (!bh.late.length) return;
    // Longer options only while they still lighten the load (stop once a day is already easy).
    const opts = [];
    for (const d of [2, 3, 5, 7, 14]) {
      const n = G.catchUpPerDay(b, d);
      opts.push({ d, n });
      if (n <= 12 && opts.length >= 2) break;
    }
    const first = bh.late[0];
    const prog = D.prog(b.id);
    const last = (prog && prog.last) || 0;
    const startAt = last >= first.from && last < first.to ? last : first.from;
    V.sheet({
      title: L('خطة اللحاق', 'Catch-up plan'),
      html: `<div class="cu">
        <p>${L(`إنت متأخر ${L.count(bh.late.length, 'wird')} (${L.count(bh.pages, 'page')})${bh.group ? ` والحلقة دلوقتي في الورد ${L.num(bh.group.n)}` : ''}. اختار هتلحق في قد إيه:`, `You are ${bh.late.length} portion${bh.late.length > 1 ? 's' : ''} (${bh.pages} pages) behind${bh.group ? ` and the circle is on portion ${bh.group.n}` : ''}. Pick how fast to catch up:`, `أنت متأخر بـ${L.count(bh.late.length, 'wird')} (${L.count(bh.pages, 'page')})${bh.group ? ` والحلقة الآن في الورد ${L.num(bh.group.n)}` : ''}. اختر المدة التي ستلحق خلالها:`)}</p>
        <ul class="cu-opts">${opts.map((o) => `<li><b>${o.d === 7 ? L('أسبوع', 'A week') : o.d === 14 ? L('أسبوعين', 'Two weeks') : L.count(o.d, 'day')}</b><span>${L(`~${L.count(o.n, 'page')} في اليوم`, `~${o.n} pages a day`)}</span></li>`).join('')}</ul>
        <p class="muted sm">${L('ده بيحسب الصفحات اللي فاتتك + الأوراد الجاية في نفس المدة. اقرأ الأوراد بالترتيب، وكل ما تخلّص واحد علّمه.', 'This counts the pages you missed plus the portions due in that time. Read the portions in order and mark each one done.', 'يحسب هذا الصفحات التي فاتتك + الأوراد القادمة في المدة نفسها. اقرأ الأوراد بالترتيب، وكلما أنهيت وردًا علّمه.')}</p>
        <div class="row-btns"><button class="btn big" data-act="read" data-b="${esc(b.id)}" data-p="${startAt}" data-close>${icon('play', 'flip-rtl')}${L(`ابدأ من الورد ${L.num(first.n)}`, `Start with portion ${first.n}`)}</button></div>
        <details class="cu-mark"><summary>${L('قريتهم برّه التطبيق؟ علّم إنهم خلصوا', 'Read them elsewhere? Mark them done', 'قرأتها خارج التطبيق؟ علّم أنها انتهت')}</summary>
          <form id="cu-form">${bh.late.map((w) => `<label class="check"><input type="checkbox" value="${esc(w.id)}" ${bh.readyToMark.includes(w) ? 'checked' : ''}><span>${L(`الورد ${L.num(w.n)} • ص ${L.num(w.from)}–${L.num(w.to)}`, `Portion ${w.n} • p. ${w.from}–${w.to}`)}</span></label>`).join('')}
          <button class="btn jade full">${icon('check')}${L('علّم اللي اخترته', 'Mark selected', 'علّم ما اخترته')}</button></form>
        </details></div>`,
      onMount: (body, api) =>
        body.addEventListener('submit', (e) => {
          e.preventDefault();
          const ids = [...body.querySelectorAll('#cu-form input:checked')].map((x) => x.value);
          if (!ids.length) return;
          api.close();
          V.markWirds(b.id, ids);
        }),
    });
  };

  V.actions.quests = () => V.sheet({ title: L('مهام النهارده', "Today's quests", 'مهام اليوم'), html: questsBlock(), onData: (body) => (body.innerHTML = questsBlock()) });

  V.actions.who = (a) => {
    const uid = a.dataset.uid;
    const items = [{ ic: 'user', t: L(`ملف ${esc(D.name(uid))}`, `${esc(D.name(uid))}'s profile`), fn: () => V.go('me', { uid }) }];
    if (uid !== S.me && D.canWrite()) {
      items.unshift({ ic: 'clap', t: L('ابعت تشجيع 👏', 'Send a cheer 👏', 'أرسل تشجيعًا 👏'), fn: () => V.poke(uid, 'cheer', { b: a.dataset.b, wid: a.dataset.w }) });
      const p = D.prog(a.dataset.b, uid);
      if (!(p && p.done && p.done[a.dataset.w])) items.splice(1, 0, { ic: 'hand', t: L('ابعت تذكير بالورد 👋', 'Send a reminder 👋', 'أرسل تذكيرًا بالورد 👋'), fn: () => V.poke(uid, 'poke', { b: a.dataset.b, wid: a.dataset.w }) });
    }
    V.menu(items);
  };
  V.actions['finish-book'] = (a) => V.finishBook(a.dataset.b);
  /* «مستعجل؟ ٥ دقايق بس»: the book with a 5-minute focus session (at the end it offers 5 more). */
  V.actions['read-quick'] = async (a) => {
    await A.R.open(a.dataset.b, a.dataset.p ? { page: +a.dataset.p } : {});
    if (A.R.focusQuick) setTimeout(() => A.R.focusQuick(5), 700);
  };

  function pokesBlock() {
    const all = V.myPokes();
    const ps = all.slice(0, 4);
    if (!ps.length) return '';
    // On «اليوم» they count as seen: the tab's number goes once they have been on screen a moment.
    setTimeout(() => V.state.route === 'home' && V.seePokes() && V.nav(), 1500);
    const row = (p) => {
      const b = S.books.get(p.b);
      const w = b && p.wid ? G.wirds(b).find((x) => x.id === p.wid) : null;
      const txt =
        p.kind === 'cheer'
          ? L(`تشجيع من ${esc(D.name(p.from))} 👏`, `${esc(D.name(p.from))} is cheering you on 👏`)
          : L(`تذكير من ${esc(D.name(p.from))} ${w ? `بالورد ${L.num(w.n)}` : 'بالقراية'} 👋`, `${esc(D.name(p.from))} nudged you${w ? ` about portion ${w.n}` : ''} 👋`, `تذكير من ${esc(D.name(p.from))} ${w ? `بالورد ${L.num(w.n)}` : 'بالقراءة'} 👋`);
      return `<div class="poke ${p.kind}">${D.avatar(p.from, 'sm')}<span class="pk-t"><b>${txt}</b><small>${L.ago(p.at)}</small></span>
          ${p.kind === 'poke' && b ? `<button class="btn sm ghost" data-act="read" data-b="${esc(b.id)}">${L('اقرأ', 'Read')}</button>` : D.canWrite() ? `<button class="btn sm ghost" data-act="poke" data-to="${esc(p.from)}" data-kind="cheer">${L('رد التشجيع', 'Cheer back')}</button>` : ''}
          <button class="ib sm" data-act="dismiss-poke" data-id="${esc(p.id)}" aria-label="${L('إخفاء', 'Dismiss')}">${icon('close')}</button></div>`;
    };
    if (ps.length === 1) return `<section class="pokes">${row(ps[0])}</section>`;
    // Several: one row that says who, with «رد التشجيع» for all of them; a tap on it shows each one.
    const from = [...new Set(ps.map((p) => p.from))];
    const back = [...new Set(ps.filter((p) => p.kind === 'cheer').map((p) => p.from))];
    const nm = from.map((u) => esc(D.name(u)));
    const names = nm.length > 3 ? L(`${nm.slice(0, 2).join('، ')} و${L.num(nm.length - 2)} كمان`, `${nm.slice(0, 2).join(', ')} and ${nm.length - 2} more`, `${nm.slice(0, 2).join('، ')} و${L.num(nm.length - 2)} غيرهم`) : nm.length > 1 ? nm.slice(0, -1).join(L('، ', ', ')) + L(' و', ' and ') + nm[nm.length - 1] : nm[0];
    const kinds = new Set(ps.map((p) => p.kind));
    const kind = kinds.size > 1 ? L('تشجيع وتذكير 👏', 'Cheers and nudges 👏', 'تشجيع وتذكير 👏') : kinds.has('cheer') ? L(`${L.num(ps.length)} تشجيع 👏`, `${ps.length} cheers 👏`, `${L.num(ps.length)} تشجيعات 👏`) : L('تذكير بالقراية 👋', 'Nudges to read 👋', 'تذكير بالقراءة 👋');
    return `<section class="pokes many${pokesOpen ? ' open' : ''}">
      <div class="poke sum ${kinds.has('cheer') ? 'cheer' : 'poke'}">
        <button class="pk-open" data-act="pokes-open" aria-expanded="${pokesOpen}"><span class="pk-avs">${from.slice(0, 3).map((u) => D.avatar(u, 'sm')).join('')}</span>
          <span class="pk-t"><b>${names}${icon('fwd', 'pk-chev')}</b><small>${kind} • ${L.ago(ps[0].at)}${all.length > ps.length ? ` • ${L(`و${L.num(all.length - ps.length)} أقدم`, `+${all.length - ps.length} older`, `و${L.num(all.length - ps.length)} أقدم`)}` : ''}</small></span></button>
        ${D.canWrite() && back.length ? `<button class="btn sm ghost" data-act="cheer-back" data-to="${esc(back.join(','))}">${L('رد التشجيع', 'Cheer back')}</button>` : ''}
        <button class="ib sm" data-act="dismiss-pokes" aria-label="${L('إخفاء الكل', 'Dismiss all', 'إخفاء الكل')}">${icon('close')}</button>
      </div>
      ${pokesOpen ? `<div class="pk-list">${ps.map(row).join('')}</div>` : ''}
    </section>`;
  }
  let pokesOpen = false;
  V.actions['pokes-open'] = () => ((pokesOpen = !pokesOpen), V.render());
  V.actions['dismiss-pokes'] = () => ((pokesOpen = false), V.dismissAllPokes(), V.render());
  /* «رد التشجيع» for everyone who cheered (once a day each, like any cheer). */
  V.actions['cheer-back'] = async (a) => {
    const to = (a.dataset.to || '').split(',').filter(Boolean);
    a.disabled = true;
    const done = [];
    for (const u of to) if (await V.poke(u, 'cheer', { quiet: true })) done.push(u);
    const sent = done.length;
    U.toast(sent ? (sent === 1 ? L(`التشجيع وصل لـ${esc(D.name(done[0]))} 👏`, `You cheered ${esc(D.name(done[0]))} 👏`, `وصل التشجيع إلى ${esc(D.name(done[0]))} 👏`) : L(`التشجيع وصل لـ${L.count(sent, 'member')} 👏`, `Cheered ${sent} members 👏`, `وصل التشجيع إلى ${L.count(sent, 'member')} 👏`)) : L('اتبعت النهارده خلاص 🙂', 'Already sent today 🙂', 'أرسلته اليوم بالفعل 🙂'));
  };

  /* Today's quests: each one takes you to it; one people/reflection quest can be swapped a day; the bonus is
     extra; the chest opens when the three are done; five full days in a week open the big chest. */
  function questsBlock() {
    const Q = A.Q;
    const q = G.myQuests();
    const bonus = Q ? Q.bonus() : null;
    const n = q.filter((x) => x.done).length;
    const all = n === q.length;
    const opened = U.store.get('chest:' + S.me, '') === U.today();
    const now = new Date();
    const mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const hrs = Math.max(1, Math.ceil((mid - now) / 36e5));
    const canSwap = Q && Q.canSwap();
    // A row: icon, what to do (with a thin bar once it has started), and at the end its count, «تم ✓», or ›.
    // Done ones stay readable (no line through them). «بدّلها» is a small quiet button beside the row.
    const row = (x) => {
      const started = x.need > 1 && x.have > 0;
      const end = x.done ? `<small class="q-done">${L('تم ✓', 'Done ✓', 'تمّ ✓')}</small>` : started ? `<small>${L.of(Math.min(x.have, x.need), x.need)}</small>` : x.act ? `<small>${icon('fwd', 'flip-rtl')}</small>` : '<small></small>';
      const swap = canSwap && x.swappable && !x.done;
      return `<li class="${x.done ? 'done' : ''}${x.bonus ? ' bonus' : ''}${swap ? ' swappable' : ''}">
        <button class="q-go" data-act="quest-go" data-i="${x.i}" data-close ${x.act && !x.done ? '' : 'disabled'}><span class="q-ic">${icon(x.done ? 'check' : x.ic)}</span><div><span>${x.bonus ? `<i class="q-tag">${L(`إضافي +${L.num(G.XP.bonus)} XP`, `Bonus +${G.XP.bonus} XP`, `إضافية +${L.num(G.XP.bonus)} XP`)}</i>` : ''}${G.questText(x)}</span>${started && !x.done ? V.bar(x.have / x.need, 'gold') : ''}</div>${end}</button>
        ${swap ? `<button class="q-swap" data-act="quest-swap" data-i="${x.i}" title="${L('بدّلها بمهمة تانية', 'Swap for another quest', 'بدّلها بمهمة أخرى')}" aria-label="${L('بدّلها', 'Swap', 'بدّلها')}">${icon('refresh')}<span>${L('بدّلها', 'Swap', 'بدّلها')}</span></button>` : ''}</li>`;
    };
    const s = G.of(S.me);
    const bigN = G.bigChestDays(); // five, or fewer in a week with days off
    const wk = Math.min(s.questWeek || 0, bigN);
    const dots = Array.from({ length: bigN }, (_, i) => `<i class="${i < wk ? 'on' : ''}"></i>`).join('');
    const weekT = wk >= bigN
      ? L('اتفتح الصندوق الكبير الأسبوع ده 🎉', 'Big chest opened this week 🎉', 'فُتح الصندوق الكبير هذا الأسبوع 🎉')
      : wk
        ? L(`${L.of(wk, bigN)} أيام للصندوق الكبير <bdi>+${L.num(G.XP.bigChest)} XP</bdi>`, `${wk} of ${bigN} days to the big chest <bdi>+${G.XP.bigChest} XP</bdi>`, `${L.of(wk, bigN)} أيام للصندوق الكبير <bdi>+${L.num(G.XP.bigChest)} XP</bdi>`)
        : L(`${L.count(bigN, 'day')} كاملين = الصندوق الكبير <bdi>+${L.num(G.XP.bigChest)} XP</bdi>`, `${bigN} full days = the big chest <bdi>+${G.XP.bigChest} XP</bdi>`, `${L.count(bigN, 'day')} كاملة = الصندوق الكبير <bdi>+${L.num(G.XP.bigChest)} XP</bdi>`);
    return `<section class="card quests${all ? ' complete' : ''}">
      <header><h3>${L('مهام النهارده', "Today's quests", 'مهام اليوم')}</h3><span class="q-n">${L.of(n, q.length)}</span><span class="muted sm q-reset">${L(`بتتجدد بعد ${L.count(hrs, 'hour')}`, `Resets in ${L.count(hrs, 'hour')}`, `تتجدد بعد ${L.count(hrs, 'hour')}`)}</span></header>
      ${G.offToday() ? `<p class="q-off">🌴 ${L('النهارده إجازة — المهام على راحتك', "Day off today — quests if you like", 'اليوم إجازة — المهام اختيارية')}</p>` : ''}
      <ul class="qlist">${q.map(row).join('')}${bonus ? row(bonus) : ''}</ul>
      <button class="chest${all ? ' ready' : ''}${opened ? ' opened' : ''}" data-act="chest" ${all && !opened ? '' : 'disabled'} aria-label="${L('صندوق المكافأة', 'Reward chest')}">
        <span class="chest-ic">${icon('chest')}</span>
        <span class="chest-t"><span class="chest-h"><b>${opened ? L('الصندوق اتفتح النهارده', 'Chest opened today', 'فُتح الصندوق اليوم') : all ? L('افتح الصندوق!', 'Open the chest!') : L('خلّص التلاتة للصندوق', 'Finish all three for the chest', 'أنهِ الثلاث لتفتح الصندوق')} <i class="chest-xp">${opened ? '✓ ' : ''}+${L.num(G.XP.quests)} XP</i></b></span>
          <small class="q-week"><span class="q-dots">${dots}</span><span>${weekT}</span></small></span>
      </button>
    </section>`;
  }

  V.actions.chest = () => {
    U.store.set('chest:' + S.me, U.today());
    const w = WISDOM[U.hash(S.me + U.today()) % WISDOM.length];
    const c = A.Q ? A.Q.chest() : { reward: 'wisdom' };
    U.chime('big');
    if (c.big) U.confetti(1.2);
    const lines = [`<span class="gold-t">${L('مهام اليوم', 'Daily quests')} <b>+${L.num(G.XP.quests)} XP</b></span>`];
    if (c.bonus) lines.push(`<span class="gold-t">${L('المهمة الإضافية', 'Bonus quest', 'المهمة الإضافية')} <b>+${L.num(G.XP.bonus)} XP</b></span>`);
    if (c.reward === 'xp') lines.push(`<span class="gold-t">${L('مفاجأة الصندوق', 'Chest surprise', 'مفاجأة الصندوق')} <b>+${L.num(G.XP.chestXp)} XP</b></span>`);
    if (c.reward === 'fz') lines.push(`<span class="sky-t">${icon('snow')}${L('حماية للسلسلة: لو فوّت يوم، سلسلتك محمية', 'A streak freeze: miss a day and your streak is safe', 'حماية للسلسلة: إن فاتك يوم فسلسلتك محمية')}</span>`);
    if (c.big) lines.push(`<span class="gold-t big">${L('الصندوق الكبير! ٥ أيام الأسبوع ده', 'The big chest! 5 days this week', 'الصندوق الكبير! ٥ أيام هذا الأسبوع')} <b>+${L.num(G.XP.bigChest)} XP</b></span>`);
    V.sheet({
      title: c.big ? L('الصندوق الكبير', 'The big chest', 'الصندوق الكبير') : L('صندوق النهارده', "Today's chest", 'صندوق اليوم'),
      cls: 'celebrate',
      html: `<div class="celeb"><div class="chest-open${c.big ? ' big' : ''}">${icon('chest')}</div>
        <div class="xp-lines">${lines.join('')}</div>
        <blockquote class="wisdom"><p dir="auto">${esc(L(w[0], w[2]))}</p><cite>${esc(L(w[1], w[3]))}</cite></blockquote>
        <button class="btn gold" data-close autofocus>${L('حلو!', 'Nice!', 'رائع!')}</button></div>`,
    });
    V.render();
  };

  V.liveBlock = () => liveBlock();
  V.feedBlock = () => feedBlock();
  function liveBlock() {
    const live = D.readingNow();
    if (!live.length) return '';
    return `<section class="card live">
      <h3><span class="pulse"></span>${L('بيقرأوا دلوقتي', 'Reading right now', 'يقرؤون الآن')}</h3>
      <div class="live-list">${live
        .map((x) => {
          const b = S.books.get(x.b);
          return `<button class="live-it" data-act="read" data-b="${esc(x.b)}" ${x.p ? `data-p="${x.p}"` : ''}>${D.avatar(x.uid, 'sm')}<span><b>${esc(D.name(x.uid))}</b><small dir="auto">${b ? esc(b.title) : ''}${x.p ? ` • ${L('ص', 'p.')} ${L.num(x.p)}` : ''}</small></span><span class="join">${L('انضم', 'Join in')}</span></button>`;
        })
        .join('')}</div>
    </section>`;
  }

  /* «آخر الأخبار»: search, a kind and a person to narrow it down; several highlights in a row from the same
     person in the same book fold into one small card. */
  const feedF = { q: '', k: '', u: '', n: 20 };
  const FEED_K = {
    note: (x) => x.kind === 'note' && ['note', 'quote', 'take'].includes(x.n.kind),
    hl: (x) => (x.kind === 'note' || x.kind === 'hls') && (x.kind === 'hls' || !x.n.kind || x.n.kind === 'hl'),
    q: (x) => x.kind === 'note' && x.n.kind === 'q',
    wird: (x) => x.kind === 'wird' || x.kind === 'book',
    books: (x) => x.kind === 'shelf' || x.kind === 'newbook',
  };
  function feedItems() {
    const items = [];
    const pinned = V.pinnedIds ? V.pinnedIds() : new Set(); // shown on top instead
    for (const n of S.notes.values()) if (!pinned.has(n.id)) items.push({ t: n.at, kind: 'note', n, u: n.by });
    for (const p of S.prog.values()) {
      const b = S.books.get(p.b);
      if (!b) continue;
      for (const [wid, t] of Object.entries(p.done || {})) {
        const w = G.wirds(b).find((x) => x.id === wid);
        if (w && t) items.push({ t, kind: 'wird', u: p.u, b, w });
      }
      if (p.finished) items.push({ t: p.finished, kind: 'book', u: p.u, b });
    }
    for (const sh of S.shelf.values()) {
      const groups = new Map();
      for (const it of Object.values(sh.items || {})) {
        if (!it || it.status !== 'read' || it.together || !it.at) continue;
        const k = String(it.at).slice(0, 13);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(it);
      }
      for (const list of groups.values()) items.push({ t: list[0].at, kind: 'shelf', u: sh.id, list });
    }
    for (const b of S.books.values()) if (b.addedAt) items.push({ t: b.addedAt, kind: 'newbook', u: b.addedBy, b });
    if (A.Off) for (const o of A.Off.items()) items.push({ t: o.at, kind: 'off', u: o.by, o });
    items.sort((a, b) => String(b.t).localeCompare(String(a.t)));
    // fold highlights in a row (same person and book, within 6 hours) into one card
    const out = [];
    for (const x of items) {
      const isHl = x.kind === 'note' && (!x.n.kind || x.n.kind === 'hl');
      const prev = out[out.length - 1];
      if (isHl && prev && (prev.kind === 'hls' || (prev.kind === 'note' && (!prev.n.kind || prev.n.kind === 'hl'))) && prev.u === x.u && (prev.kind === 'hls' ? prev.list[0] : prev.n).b === x.n.b && new Date(prev.t0 || prev.t) - new Date(x.t) < 6 * 36e5) {
        if (prev.kind === 'note') out[out.length - 1] = { t: prev.t, t0: x.t, kind: 'hls', u: x.u, list: [prev.n, x.n] };
        else (prev.list.push(x.n), (prev.t0 = x.t));
        continue;
      }
      out.push(x);
    }
    return out;
  }
  const feedText = (x) => {
    const parts = [D.name(x.u)];
    if (x.kind === 'note') parts.push(V.isSpoiler && V.isSpoiler(x.n) ? '' : x.n.text || '', (D.book(x.n.b) || {}).title || '');
    else if (x.kind === 'hls') parts.push(...x.list.map((n) => n.text || ''), (D.book(x.list[0].b) || {}).title || '');
    else if (x.kind === 'shelf') parts.push(...x.list.map((it) => `${it.title || ''} ${it.author || ''}`));
    else if (x.b) parts.push(x.b.title || '');
    return parts.join(' ').toLowerCase();
  };
  function feedList() {
    const q = feedF.q.trim().toLowerCase();
    const all = feedItems();
    const list = all.filter((x) => (!feedF.k || FEED_K[feedF.k](x)) && (!feedF.u || x.u === feedF.u) && (!q || feedText(x).includes(q)));
    const top = list.slice(0, feedF.n);
    if (!top.length) return all.length ? `<p class="feed-none muted">${L('مفيش أخبار بالشكل ده — جرّب فلتر تاني', 'Nothing matches — try another filter', 'لا أخبار مطابقة — جرّب عامل تصفية آخر')}</p>` : '';
    return top.map(feedItem).join('') + (list.length > top.length ? `<button class="btn ghost sm feed-more" data-act="feed-more">${L(`اعرض أكتر (${L.num(list.length - top.length)})`, `Show more (${list.length - top.length})`, `اعرض المزيد (${L.num(list.length - top.length)})`)}</button>` : '');
  }
  function feedBlock() {
    const body = feedList();
    if (!body) return '';
    const kinds = [['', L('الكل', 'All')], ['note', L('ملاحظات', 'Notes')], ['hl', L('تظليلات', 'Highlights')], ['q', L('أسئلة', 'Questions')], ['wird', L('أوراد خلصت', 'Portions done', 'أوراد انتهت')], ['books', L('كتب', 'Books')]];
    const people = D.memberIds();
    return `<section class="feed"><h3>${L('آخر الأخبار في الحلقة', 'Latest in the circle')}</h3>
      <div class="feed-bar">
        <label class="feed-q">${icon('search')}<input id="feed-q" class="feed-q-in" type="search" enterkeyhint="search" placeholder="${L('دوّر في الأخبار…', 'Search the news…', 'ابحث في الأخبار…')}" value="${esc(feedF.q)}" aria-label="${L('دوّر في الأخبار', 'Search the news', 'ابحث في الأخبار')}"></label>
        <div class="chips feed-k">${kinds.map(([k, t]) => `<button class="chip${feedF.k === k ? ' on' : ''}" aria-pressed="${feedF.k === k}" data-act="feed-k" data-k="${k}">${t}</button>`).join('')}</div>
        ${people.length > 1 ? `<div class="feed-u"><small>${L('من:', 'From:', 'من:')}</small>${people.map((u) => `<button class="feed-p${feedF.u === u ? ' on' : ''}${feedF.u && feedF.u !== u ? ' off' : ''}" aria-pressed="${feedF.u === u}" data-act="feed-u" data-u="${esc(u)}" title="${esc(D.name(u))}">${D.avatar(u, 'sm')}</button>`).join('')}${feedF.u ? `<button class="lnk sm" data-act="feed-u" data-u="">${L('الكل', 'All')}</button>` : ''}</div>` : ''}
      </div>
      <div id="feed-list">${body}</div></section>`;
  }
  V.actions['feed-k'] = (a) => ((feedF.k = a.dataset.k), (feedF.n = 20), V.render());
  V.actions['feed-u'] = (a) => ((feedF.u = feedF.u === a.dataset.u ? '' : a.dataset.u), (feedF.n = 20), V.render());
  V.actions['feed-more'] = () => ((feedF.n += 20), V.render());
  // typing only redraws the list, so the keyboard stays up
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'feed-q') return;
    feedF.q = e.target.value;
    feedF.n = 20;
    const el = document.getElementById('feed-list');
    if (el) el.innerHTML = feedList();
  });

  function feedItem(x) {
    if (x.kind === 'note') return V.noteCard(x.n, { showBook: true });
    if (x.kind === 'hls') {
      const ns = x.list.slice().sort((a, b2) => a.page - b2.page);
      if (V.isSpoiler && ns.every((n) => V.isSpoiler(n))) return V.lockedCard(ns[0], { showBook: true });
      const book = D.book(ns[0].b);
      const p0 = ns[0].page, p1 = ns[ns.length - 1].page;
      return `<article class="ncard hls">
        <header>${D.avatar(x.u, 'sm')}<div class="nc-who"><b data-act="member" data-uid="${esc(x.u)}">${L(`${L.count(ns.length, 'highlight')} من ${esc(D.name(x.u))}`, `${ns.length} highlights from ${esc(D.name(x.u))}`, `${L.count(ns.length, 'highlight', 'nom')} من ${esc(D.name(x.u))}`)}</b><small>${book ? `<span dir="auto">${esc(book.title)}</span> • ` : ''}${L('ص', 'p.')} ${L.num(p0)}${p1 !== p0 ? `–${L.num(p1)}` : ''} • ${L.ago(x.t)}</small></div></header>
        <div class="hls-row">${ns.slice(0, 4).map((n) => `<button class="hls-t" data-act="open-note" data-nid="${esc(n.id)}" style="--c:${U.col(n.color)}">${n.crop ? `<img src="${esc(n.crop)}" alt="" loading="lazy">` : `<span dir="auto">${esc((n.text || L('تظليل', 'Highlight')).slice(0, 40))}</span>`}</button>`).join('')}${ns.length > 4 ? `<span class="hls-more">+${L.num(ns.length - 4)}</span>` : ''}</div>
      </article>`;
    }
    let txt = '', ic = 'sparkle', cls = '';
    if (x.kind === 'wird') {
      const first = G.firstFinisher(x.b.id, x.w.id) === x.u;
      txt = L(`• الورد ${L.num(x.w.n)} من «${esc(x.b.title)}» خلص ✓${first ? ' — أول من خلّصه!' : ''}`, `finished portion ${x.w.n} of “${esc(x.b.title)}”${first ? ' — first!' : ''}`, `• انتهى الورد ${L.num(x.w.n)} من «${esc(x.b.title)}» ✓${first ? ' — أول من أنهاه!' : ''}`);
      const hd = A.Hd && A.Hd.portionLine(x.b.id, x.w);
      if (hd) txt += ` <small class="feed-hd">(${esc(hd)})</small>`;
      ic = 'check';
      cls = first ? 'gold' : 'jade';
    } else if (x.kind === 'book') {
      txt = L(`• كتاب «${esc(x.b.title)}» خلص 🏆`, `finished “${esc(x.b.title)}” 🏆`, `• اكتملت قراءة «${esc(x.b.title)}» 🏆`);
      ic = 'trophy';
      cls = 'gold';
    } else if (x.kind === 'shelf') {
      const names = x.list.slice(0, 3).map((it) => `«${esc(it.title)}»`).join(L('، ', ', '));
      const more = x.list.length - 3;
      txt = x.list.length === 1
        ? L(`• كتاب جديد في المكتبة: ${names}`, `added ${names} to their shelf`) + (x.list[0].rating ? ' ' + V.stars(x.list[0].rating) : '')
        : L(`• ${L.count(x.list.length, 'book')} جداد في المكتبة: ${names}${more > 0 ? ` و${L.num(more)} كمان` : ''}`, `added ${x.list.length} books to their shelf: ${names}${more > 0 ? ` and ${more} more` : ''}`, `• إضافة ${L.count(x.list.length, 'book')} إلى المكتبة: ${names}${more > 0 ? ` و${L.num(more)} غيرها` : ''}`);
      ic = 'shelf';
    } else if (x.kind === 'off') {
      txt = `• ${A.Off.text(x.o)}`;
      ic = 'calendar';
      cls = 'jade';
    } else if (x.kind === 'newbook') {
      txt = L(`• كتاب جديد للحلقة: «${esc(x.b.title)}»`, `added a new book: “${esc(x.b.title)}”`);
      ic = 'books';
      cls = 'lapis';
    }
    // «خلّص الورد / الكتاب»: reactions (the first one to a friend's also cheers them on)
    const evKey = x.kind === 'wird' ? `wird|${x.u}|${x.b.id}|${x.w.id}` : x.kind === 'book' ? `book|${x.u}|${x.b.id}` : '';
    return `<div class="ev ${cls}"><span class="ev-ic">${icon(ic)}</span>${D.avatar(x.u, 'sm')}<p><b data-act="member" data-uid="${esc(x.u || '')}">${esc(D.name(x.u))}</b> <span dir="auto">${txt}</span><small>${L.ago(x.t)}</small></p>${evKey && x.u && V.rxPill ? V.rxPill('ev', evKey, { cls: 'sm', keep: true }) : ''}</div>`;
  }

  /* ---------- onboarding ---------- */
  V.screens.onboard = () => {
    const pname = (S.meInfo && S.meInfo.name) || '';
    const canJoin = D.canWrite();
    const circle = S.circle && S.circle.name;
    const n = S.members.size;
    // drawn outside V.render's after-hooks: start the characters (their still emoji first) once it's on the page
    if (A.Lot) setTimeout(() => A.Lot.mount(document.querySelector('.onboard')), 0);
    return `<div class="onboard join">
      <div class="ob-art" aria-hidden="true"><span class="star8 gold big"></span><span class="star8 lapis"></span><span class="star8 jade sm"></span><span class="star8 rubric xs"></span></div>
      <div class="ob-card">
        <small class="eyebrow">${circle ? esc(circle) : L('حلقة قراءة', 'A reading circle')}${n ? ' • ' + L.count(n, 'member') : ''}</small>
        <h1>${L('نقرأ سوا', 'Read Together')}</h1>
        <p class="lead">${L('كتاب واحد، ورد صغير كل يوم، وصحابك معاك على نفس الصفحة.', 'One book, a small portion a day, and your friends on the same page.', 'كتاب واحد، وورد صغير كل يوم، وأصدقاؤك معك على الصفحة نفسها.')}</p>
        <ul class="ob-feats">
          <li>${icon('books')}<span>${L('اقرا الـPDF هنا', 'Read the PDF here', 'اقرأ الـPDF هنا')}</span></li>
          <li>${icon('hl')}<span>${L('ظلّل وعلّق سوا', 'Highlight together', 'ظلّلوا وعلّقوا معًا')}</span></li>
          <li>${icon('flame')}<span>${L('سلسلة ومهام', 'Streaks & quests', 'سلسلة ومهام')}</span></li>
        </ul>
        ${canJoin
          ? `<form id="join-form" class="ob-form">
          <label for="join-name">${L('اسمك اللي صحابك هيشوفوه', 'The name your friends will see', 'الاسم الذي سيراه أصدقاؤك')}</label>
          <input id="join-name" maxlength="40" required autocomplete="nickname" dir="auto" value="${esc(pname)}" placeholder="${L('مثلا: محمود', 'e.g. Sam', 'مثلًا: محمود')}">
          <span class="lbl">${L('اختار شخصيتك', 'Pick your character', 'اختر شخصيتك')} <small>${L('(تقدر تغيّرها بعدين)', '(you can change it later)', '(يمكنك تغييرها لاحقًا)')}</small></span>
          <div class="emo" role="radiogroup">${(V.firstMarks ? V.firstMarks() : V.EMOJI.slice(0, 16)).map((e) => `<button type="button" class="emo-b char" data-emo="${e}" role="radio" aria-checked="false" aria-label="${e}">${A.Lot ? `<i class="lot" data-lot="${A.Lot.code(e)}" data-key="ob-${A.Lot.code(e)}" data-fb="${e}"></i>` : e}</button>`).join('')}</div>
          <button class="btn big full" type="submit">${L('انضم للحلقة', 'Join the circle', 'انضم إلى الحلقة')}</button>
        </form>`
          : `<div class="ro-note">${icon('eye')}<p>${L('مش قادر تكتب في الحلقة دي دلوقتي. اطلب لينك دعوة جديد من صاحب الحلقة.', 'You cannot write in this circle right now. Ask the owner for a new invite link.', 'لا يمكنك الكتابة في هذه الحلقة الآن. اطلب رابط دعوة جديدًا من صاحب الحلقة.')}</p><button class="btn ghost" data-act="view-only">${L('اتفرّج بس', 'Just look around', 'تصفّح فقط')}</button></div>`}
      </div>
    </div>`;
  };
  let pickedEmoji = '';
  document.addEventListener('click', (e) => {
    const b = e.target.closest('.emo-b');
    if (!b) return;
    pickedEmoji = pickedEmoji === b.dataset.emo ? '' : b.dataset.emo;
    document.querySelectorAll('.emo-b').forEach((x) => {
      x.classList.toggle('on', x.dataset.emo === pickedEmoji);
      if (x.closest('#join-form')) x.setAttribute('aria-checked', String(x.dataset.emo === pickedEmoji));
    });
  });
  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'join-form') return;
    e.preventDefault();
    const name = e.target.querySelector('#join-name').value.trim();
    if (!name) return;
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    try {
      await D.join(name, pickedEmoji);
      U.confetti(1);
      U.chime('big');
      document.getElementById('app').innerHTML = '';
      V.go('home');
    } catch (err) {
      btn.disabled = false;
    }
  });
  V.actions['view-only'] = () => {
    V.viewOnly = true;
    document.getElementById('app').innerHTML = '';
    V.render(true);
  };

  V.screens.nodb = () => `<div class="onboard"><div class="ob-art" aria-hidden="true"><span class="star8 gold big"></span><span class="star8 lapis"></span></div>
    <div class="ob-card"><h1>${L('نقرأ سوا', 'Read Together')}</h1>
    <p class="lead">${L('التطبيق لسه مش متوصّل بالسيرفر. صاحب التطبيق محتاج يكمّل الإعداد (Supabase) في ملف config.js.', 'The app is not connected to its server yet. The owner needs to finish the Supabase setup in config.js.', 'التطبيق غير متصل بالخادم بعد. على صاحب التطبيق أن يكمل الإعداد (Supabase) في ملف config.js.')}</p></div></div>`;
})();
