/* The circle together: a book everyone finished moves to «خلّصناها», the whole circle reading today
   («الحلقة كاملة»), and the circle's week on Fridays. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;

  const members = () => D.memberIds().filter((u) => S.members.has(u));
  const pagesOn = (uid, day) => {
    const m = S.members.get(uid);
    return (m && m.days && +m.days[day]) || 0;
  };

  /* ---------- a book the whole circle finished ---------- */
  // «اقرا معاهم»: a book counts its readers (G.readers), not the whole circle
  const readersOf = (b) => G.readers(b).filter((u) => S.members.has(u));
  const finishedBy = (b, rs = readersOf(b)) => rs.filter((u) => {
    const p = D.prog(b.id, u);
    return p && p.finished;
  });
  function allDoneCard() {
    const all = members().length;
    const books = [...S.books.values()].filter((b) => (b.status || 'reading') === 'reading');
    let out = '';
    for (const b of books) {
      const ms = readersOf(b);
      if (ms.length < 2) continue;
      const fin = finishedBy(b, ms);
      if (fin.length === ms.length) {
        if (U.store.get('allDoneSeen:' + b.id, '') !== 'hide') {
          if (!U.store.get('allDoneSeen:' + b.id, '')) {
            U.store.set('allDoneSeen:' + b.id, U.today());
            setTimeout(() => {
              U.confetti(1.4);
              U.chime('big');
            }, 400);
          }
          out += `<section class="card together-done">${V.cover ? V.cover(b, 'sm') : ''}<div>
            <small class="eyebrow">${icon('trophy')}${ms.length < all ? L(`كل اللي بيقروا ⁨«${esc(b.title)}»⁩ خلّصوه 🎉`, `Everyone reading “<bdi>${esc(b.title)}</bdi>” finished it 🎉`, `أنهاه كل من يقرأ ⁨«${esc(b.title)}»⁩ 🎉`) : L('الحلقة كلها خلّصته!', 'The whole circle finished it!', 'أنهته الحلقة كلها!')}</small>
            <h3 dir="auto">«${esc(b.title)}»</h3>
            <p class="muted">${L(`${L.count(ms.length, 'member')} وصلوا للآخر. برافو عليكم! 🎉`, `All ${ms.length} members reached the end. Well done! 🎉`, `وصل ${L.count(ms.length, 'member', 'nom')} إلى النهاية. أحسنتم! 🎉`)}</p>
            <div class="row-btns">${D.canWrite() ? `<button class="btn sm" data-act="to-done" data-b="${esc(b.id)}">${icon('check')}${L('انقلوه على «خلّصناها»', 'Move it to “Finished together”', 'انقلوه إلى «أنهيناها»')}</button>` : ''}${V.memoryBook ? `<button class="btn ghost sm" data-act="memory-book" data-b="${esc(b.id)}">${icon('trophy')}${L('ذكرى الكتاب', 'A keepsake', 'ذكرى الكتاب')}</button>` : ''}<button class="btn ghost sm" data-act="to-done-later" data-b="${esc(b.id)}">${L('بعدين', 'Later', 'لاحقًا')}</button></div>
          </div></section>`;
        }
      } else if (fin.length && ms.length - fin.length <= 2 && fin.includes(S.me)) {
        // almost there: how many are left, never who
        out += `<section class="card together-almost">${icon('users')}<span>${L(`<bdi>«${esc(b.title)}»</bdi>: فاضل ${L.count(ms.length - fin.length, 'member')} ويخلّص الكل`, `“<bdi>${esc(b.title)}</bdi>”: ${ms.length - fin.length} more and everyone's done`, `<bdi>«${esc(b.title)}»</bdi>: بقي ${L.count(ms.length - fin.length, 'member', 'nom')} ويُنهيه الجميع`)}</span></section>`;
      }
    }
    return out;
  }
  V.actions['to-done'] = async (a) => {
    const b = S.books.get(a.dataset.b);
    if (!b) return;
    await D.update(`books/${b.id}`, { status: 'done', doneAt: U.nowIso() });
    U.confetti(1);
    U.chime('ok');
    U.toast(L(`<bdi>«${esc(b.title)}»</bdi> بقى في «خلّصناها» 🏆 — ذكرى الكتاب في صفحته`, `“<bdi>${esc(b.title)}</bdi>” is now in “Finished together” 🏆 — its keepsake is on its page`, `<bdi>«${esc(b.title)}»</bdi> صار في «أنهيناها» 🏆 — ذكرى الكتاب في صفحته`));
  };
  V.actions['to-done-later'] = (a) => {
    U.store.set('allDoneSeen:' + a.dataset.b, 'hide');
    V.render();
  };
  V.addSection('home', { order: 5, render: () => allDoneCard() });

  /* ---------- the whole circle reading today ---------- */
  /* Days on which every current member read (game.js has it too, for the «الحلقة كاملة» badge). */
  const fullDays = () => {
    if (G.circleFullDays) return G.circleFullDays();
    const ms = members();
    if (ms.length < 2) return [];
    const days = new Set();
    for (const u of ms) for (const [d, n] of Object.entries((S.members.get(u) || {}).days || {})) if (+n > 0) days.add(d);
    return [...days].filter((d) => ms.every((u) => pagesOn(u, d) > 0)).sort();
  };
  V.circleFullRun = () => {
    const set = new Set(fullDays());
    let run = 0;
    const offc = G.offCfg();
    let d = set.has(U.today()) ? U.today() : U.addDays(U.today(), -1);
    // days off nobody read on are stepped over: they don't break the run
    for (let i = 0; i < 4000; i++) {
      if (set.has(d)) run++;
      else if (!G.isOff(d, offc)) break;
      d = U.addDays(d, -1);
    }
    return run;
  };
  function todayCard() {
    const ms = members();
    if (ms.length < 2) return '';
    const today = U.today();
    const done = ms.filter((u) => pagesOn(u, today) > 0);
    const all = done.length === ms.length;
    if (all && U.store.get('fullDay', '') !== today) {
      U.store.set('fullDay', today);
      setTimeout(() => {
        U.confetti(1);
        U.chime('big');
      }, 500);
    }
    const run = V.circleFullRun();
    return `<section class="card together-today${all ? ' full' : ''}">
      <header class="sec-h"><h3>${icon('users')}${all ? L('الحلقة كاملة النهارده! 🎉', 'The whole circle read today! 🎉', 'الحلقة كاملة اليوم! 🎉') : L('قراية الحلقة النهارده', "The circle's reading today", 'قراءة الحلقة اليوم')}</h3><small class="muted">${L(`${L.num(done.length)} من ${L.num(ms.length)}`, `${done.length} of ${ms.length}`)}</small></header>
      ${V.bar(done.length / ms.length, all ? 'jade big' : 'gold big')}
      ${done.length ? `<div class="tt-avs">${done.map((u) => `<span title="${esc(D.name(u))}">${D.avatar(u, 'sm')}</span>`).join('')}</div>` : ''}
      <p class="muted sm">${all ? (run > 1 ? L(`${L.count(run, 'day')} ورا بعض والحلقة كاملة 🔥`, `${run} days in a row with everyone reading 🔥`, `${L.count(run, 'day', 'nom')} متتالية والحلقة كاملة 🔥`) : L('كل واحد قرأ صفحة على الأقل. شارة «الحلقة كاملة» بتعدّ الأيام دي.', 'Everyone read at least a page. The “Whole circle” badge counts these days.', 'قرأ الجميع صفحة على الأقل. شارة «الحلقة كاملة» تَعُدّ هذه الأيام.')) : pagesOn(S.me, today) ? L('قريت النهارده ✓ — شجّع الباقيين من صفحة الحلقة.', 'You read today ✓ — cheer the others on from the circle page.', 'قرأت اليوم ✓ — شجّع الباقين من صفحة الحلقة.') : L('صفحة واحدة منك وتقرّب الحلقة إنها تبقى كاملة النهارده.', 'One page from you brings the circle closer to a full day.', 'صفحة واحدة منك تقرّب الحلقة من يوم كامل.')}</p>
    </section>`;
  }
  V.addSection('home-side', { order: 10, render: () => (D.canWrite() ? todayCard() : '') });
  V.addSection('circle-board', { order: 10, render: () => weekCard() }); // the weekly challenge opens «الملعب»

  /* «الحلقة الأسبوع ده»: who read today, the week's goal (with portions read elsewhere), who read what, and
     the week's recap — one card instead of three. */
  function weekCard() {
    const ms = members();
    const today = U.today();
    const ws = U.weekStart();
    const { pages, goal } = G.groupWeek();
    const daysLeft = Math.max(1, U.diffDays(today, U.addDays(ws, 6)) + 1);
    const editPill = (S.isOwner || S.canEdit) && D.canWrite() ? `<button type="button" class="ar-edit cw-edit" data-act="edit-circle" aria-label="${L('غيّر الهدف', 'Change goal', 'غيّر الهدف')}" title="${L('غيّر الهدف', 'Change goal', 'غيّر الهدف')}">${icon('edit')}</button>` : '';
    const last = U.addDays(ws, -7);
    const lastHad = U.parseD(today).getDay() !== 5 && weekOf(last).total > 0;
    const recapBtns = `<div class="row-btns cw-btns"><button class="btn sm ghost cw-main" data-act="circle-recap" data-ws="${ws}">${icon('sparkle')}${L('تفاصيل الأسبوع', "This week's details", 'تفاصيل الأسبوع')}</button>${lastHad ? `<button class="btn sm ghost" data-act="circle-recap" data-ws="${last}">${icon('calendar')}${L('الأسبوع اللي فات', 'Last week', 'الأسبوع الماضي')}</button>` : ''}</div>`;
    // «الملعب» off: the goal and the week's two buttons, nothing of the game
    if (A.ExpGarden?.enabled() === false) {
      return `<section class="card cweek cw-plain" data-key="week-goal">
        <header class="eg-line"><h3>${L('هدف الأسبوع', 'Weekly goal', 'هدف الأسبوع')}</h3>${editPill}</header>
        ${V.bar(pages / goal, pages >= goal ? 'jade' : 'lapis')}
        <div class="eg-line"><b>${L.of(pages, goal)} ${L('صفحة', 'pages', 'صفحة')}</b>
          <span>${L(`فاضل ${L.count(daysLeft, 'day')}`, `${L.count(daysLeft, 'day')} left`, `بقي ${L.count(daysLeft, 'day', 'nom')}`)}</span></div>
        ${A.Play ? A.Play.thrownLine(ws) : ''}
        ${recapBtns}
      </section>`;
    }
    const done = ms.filter((u) => pagesOn(u, today) > 0);
    const all = ms.length > 1 && done.length === ms.length;
    const run = all ? V.circleFullRun() : 0;
    const who = ms.map((u) => ({ u, n: G.weekPagesOf(u, ws).pages })).filter((x) => x.n).sort((a, b) => b.n - a.n);
    // circle-r4-4: the health bar and the hits say how it works; planners get the edged pill to change the goal.
    // circle-r2-3: who read today and the week's buttons come first, the goal pill last at the card's end (it sat alone
    // between the boss and today's row); «تفاصيل الأسبوع» is lapis-tinted, the card's one next step
    // n67 area 6 r1 #2: a 1×14px divider between «قراية النهارده» and «٣ من ٥» (a «•» touching «٣» read as «٣٠»)
    // (a screen reader still hears a pause: the hidden «•»)
    const sep = '<i class="cw-sep"><span class="vh"> • </span></i>';
    // the open skin's words (arena.js): who hit it, or watered it, today
    const w = A.Arena.current().w(A.Play.boss());
    const today1 = all ? w.all : `${w.today}${sep}${L.of(done.length, ms.length)}`;
    const extra = `${ms.length > 1 ? `<div class="cw-today"><span>${today1}${run > 1 ? `${sep}${L(`${L.count(run, 'day')} ورا بعض 🔥`, `${run} days in a row 🔥`, `${L.count(run, 'day', 'nom')} متتالية 🔥`)}` : ''}</span>${done.length ? `<span class="tt-avs">${done.map((u) => `<span title="${esc(D.name(u))}">${D.avatar(u, 'xs')}</span>`).join('')}</span>` : ''}</div>` : ''}
      ${recapBtns}`;
    // circle-r3-2: the week's buttons are equal white edged tiles with the lip, lapis words and icons (the chosen-chip
    // tint on «تفاصيل الأسبوع» read as a selected toggle). n67 area 6 r1 #4: «تفاصيل الأسبوع» and «الأسبوع اللي فات»
    // share one row; «غيّر الهدف» (planners) is a small edged ✏️ pill in the boss's header beside «؟» (its words are
    // its label), so «الصدارة» comes up into view
    if (A.Arena) return A.Arena.card(extra, editPill, all);
    return `<section class="card cweek${all ? ' full' : ''}">
      <header class="sec-h"><h3>${icon('users')}${L('الحلقة الأسبوع ده', 'The circle this week', 'الحلقة هذا الأسبوع')}</h3><small class="muted">${pages >= goal ? L('الهدف خلص! 🎉', 'Goal reached! 🎉', 'تحقق الهدف! 🎉') : L(`فاضل ${L.count(daysLeft, 'day')}`, `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`, `بقي ${L.count(daysLeft, 'day', 'nom')}`)}</small></header>
      ${V.bar(pages / goal, pages >= goal ? 'jade big' : 'gold big')}
      <p class="muted sm">${L(`${L.num(pages)} من ${L.count(goal, 'page')} مع بعض`, `${pages} of ${goal} pages together`, `${L.num(pages)} من ${L.count(goal, 'page')} معًا`)}</p>
      <p class="cw-goal">${L('الهدف ده حطه مشرف الحلقة، وأي صفحة في أي كتاب بتتحسب فيه', 'An admin set this goal; every page of any book counts', 'هذا الهدف وضعه مشرف الحلقة، وتُحسب فيه كل صفحة من أي كتاب')}${(S.isOwner || S.canEdit) && D.canWrite() ? ` <button class="lnk sm" data-act="edit-circle">${icon('edit')}${L('غيّره', 'Change it', 'غيّره')}</button>` : ''}</p>
      ${who.length ? `<ul class="contrib-k">${who.map((x) => `<li style="--c:${esc(D.color(x.u))}"><i></i><bdi>${esc(D.name(x.u))}</bdi> <b>${L.num(x.n)}</b></li>`).join('')}</ul>` : ''}
      ${ms.length > 1 ? `<div class="cw-today"><span>${all ? L('النهارده الحلقة كاملة! 🎉', 'Everyone read today! 🎉', 'الحلقة كاملة اليوم! 🎉') : L(`قراية النهارده${sep}${L.of(done.length, ms.length)}`, `Today: ${L.of(done.length, ms.length)} read`, `قراءة اليوم${sep}${L.of(done.length, ms.length)}`)}${run > 1 ? `${sep}${L(`${L.count(run, 'day')} ورا بعض 🔥`, `${run} days in a row 🔥`, `${L.count(run, 'day', 'nom')} متتالية 🔥`)}` : ''}</span>${done.length ? `<span class="tt-avs">${done.map((u) => `<span title="${esc(D.name(u))}">${D.avatar(u, 'xs')}</span>`).join('')}</span>` : ''}</div>` : ''}
      <div class="row-btns two"><button class="btn sm ghost" data-act="circle-recap" data-ws="${ws}">${icon('sparkle')}${L('تفاصيل الأسبوع', "This week's details", 'تفاصيل الأسبوع')}</button>${lastHad ? `<button class="btn sm ghost" data-act="circle-recap" data-ws="${last}">${L('ملخص الأسبوع اللي فات', "Last week's recap", 'ملخص الأسبوع الماضي')}</button>` : ''}</div>
    </section>`;
  }

  /* ---------- the circle's week, every Friday (the week runs Saturday → Friday) ---------- */
  const weekOf = (ws) => {
    const we = U.addDays(ws, 6);
    const inWeek = (iso) => {
      const k = U.isoKey(iso);
      return k >= ws && k <= we;
    };
    const ms = members();
    const rows = ms
      .map((u) => {
        const x = G.weekPagesOf(u, ws); // the app's pages + portions marked done but read elsewhere
        return { u, pages: x.pages, paper: x.paper, days: x.days };
      })
      .sort((a, b) => b.pages - a.pages);
    const full = fullDays().filter((d) => d >= ws && d <= we).length;
    let portions = 0;
    for (const p of S.prog.values()) {
      if (!S.members.has(p.u)) continue;
      for (const t of Object.values(p.done || {})) if (t && inWeek(t)) portions++;
    }
    let best = null;
    // nothing from pages I haven't reached («من غير حرق»); a question with only deleted replies is still open
    const spoils = (n) => !!(V.isSpoiler && V.isSpoiler(n));
    for (const n of S.notes.values()) {
      if (!n.text || !inWeek(n.at) || n.kind === 'take' || spoils(n)) continue;
      const likes = V.likeCount ? V.likeCount(n) : 0;
      if (!best || likes > best.likes || (likes === best.likes && n.kind === 'quote')) best = { n, likes };
    }
    const past = we < U.today();
    const open = [...S.notes.values()].filter((n) => n.kind === 'q' && (!past || inWeek(n.at)) && !V.noteReplies(n).length && !spoils(n) && D.book(n.b)).sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 3);
    const finished = [...S.books.values()].filter((b) => b.doneAt && inWeek(b.doneAt));
    return { ws, we, past, rows, total: rows.reduce((t, r) => t + r.pages, 0), full, portions, best, open, finished };
  };
  // circle-r4-2: the pages and the days as two quiet pieces (no «•»)
  // circle-r7-4: one fact leads each row: the pages, bold in ink beside the name; a row with no reading says «لسه»
  // once (it said «من غير قراية» on every such row)
  // owner2-week: the pages are one number on the name's line; the days and the pages read outside the app go under
  // it, beside the track, as a quiet detail (with them on the first line the names were cut to «عب…»)
  const rowLine = (r) =>
    `<b class="cr-m">${r.pages ? L.count(r.pages, 'page', 'nom') : L('لسه', 'Not yet', 'ليس بعد')}</b>`;
  const rowDays = (r) =>
    r.pages
      ? `<small class="cr-d"><span>${L.count(r.days, 'day', 'nom')}</span>${r.paper ? `<span class="cr-x">${L(`${L.num(r.paper)} برّه التطبيق`, `${r.paper} outside the app`, `${L.num(r.paper)} خارج التطبيق`)}</span>` : ''}</small>`
      : '';
  // «١٤–٢٠ نوفمبر» (the month once; two months: «٢٨ نوفمبر – ٤ ديسمبر»)
  V.weekSpan = (a, withYear = false) => {
    const b = U.addDays(a, 6);
    const year = (day) => L.num(+day.slice(0, 4), { useGrouping: false });
    if (withYear && a.slice(0, 4) !== b.slice(0, 4)) return `${L.dayShort(a)} ${year(a)} – ${L.dayShort(b)} ${year(b)}`;
    const span = a.slice(0, 7) === b.slice(0, 7) ? `${L.num(+a.slice(8))}–${L.dayShort(b)}` : `${L.dayShort(a)} – ${L.dayShort(b)}`;
    return withYear ? `${span} ${year(b)}` : span;
  };
  V.circleRecap = (ws) => {
    const w = weekOf(ws);
    const span = V.weekSpan(w.ws, w.ws.slice(0, 4) !== U.today().slice(0, 4));
    const max = Math.max(1, ...w.rows.map((r) => r.pages));
    V.sheet({
      title: L(`أسبوعنا: ${span}`, `Our week: ${span}`, `أسبوعنا: ${span}`),
      cls: 'celebrate',
      // circle-r4-3: the compact «الأحلى» card opens from the keyboard too (Enter / Space)
      onMount: (body) =>
        body.addEventListener('keydown', (e) => {
          if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.ncard.compact')) {
            e.preventDefault();
            e.target.click();
          }
        }),
      html: `<div class="recap circle-recap">
        <div class="ss-stats">
          <!-- circle-r7-2: a tile at zero says «لسه» (grey, on the numbers' line): a big Arabic «٠» reads as a dot
               (n67 area 6 r2 #3 put the word back after r1's «٠») -->
          ${/* notes67: the pages and the portions open what they are made of (pagesbreak.js) */ ''}
          ${[[w.total, '', L.recapLabel('page', w.total), 'pb-week" data-who="all'], [w.portions, '', L.recapLabel('wird', w.portions), 'pb-wirds'], [w.full, 'jade-t', L.recapLabel('day', w.full)]]
            .map(([n, cls, t, act]) => (n && act
              ? `<button type="button" class="pb-open ${cls}" data-act="${act}" data-ws="${esc(w.ws)}"><b>${L.num(n)}</b><small>${t}${V.pbGo()}</small></button>`
              : `<div class="${n ? cls : 'zero yet'}"><b>${n ? L.num(n) : L('لسه', 'None yet', 'ليس بعد')}</b><small>${t}</small></div>`))
            .join('')}
        </div>
        ${/* n67 area 6 r1 #6a / r2 #2: one fixed status column in every row (n67-circle.css `--crw`) */ ''}
        <ol class="cr-rows">${w.rows
          .map((r, i) => {
            const inner = `<span class="cr-n">${i === 0 && r.pages ? `<span aria-hidden="true">👑</span><span class="vh">${L.num(1)}</span>` : L.num(i + 1)}</span>${D.avatar(r.u, 'sm')}<span class="cr-t"><b class="cr-nm">${esc(D.name(r.u))}</b>${rowLine(r)}<span class="cr-l2"><i class="cr-bar" style="--f:${r.pages / max}"></i>${rowDays(r)}</span></span>`;
            // notes67: a row with pages opens its books (pagesbreak.js)
            return `<li class="${r.u === S.me ? 'me' : ''}${r.pages ? ' pb-li' : ' none'}${i === 0 && r.pages ? ' top' : ''}">${r.pages ? `<button type="button" class="pb-who" data-act="pb-week" data-who="${esc(r.u)}" data-ws="${esc(w.ws)}">${inner}${V.pbGo()}</button>` : inner}</li>`;
          })
          .join('')}</ol>
        ${/* notes73 r7: the pages above and what the throws added make the week's total */ A.Play ? A.Play.thrownLine(w.ws) : ''}
        ${w.finished.length ? `<p class="gold-t">${icon('trophy')}${L('خلّصنا:', 'We finished:', 'أنهينا:')} ${w.finished.map((b) => `<bdi>«${esc(b.title)}»</bdi>`).join(L('، ', ', '))}</p>` : ''}
        ${w.best ? `<div class="recap-best"><small class="eyebrow">${L('الأحلى', 'The best', 'الأجمل')}</small>${V.noteCard(w.best.n, { showBook: V.newsShowsBook(w.best.n.b), meta: 'news', compact: true })}</div>` : ''}
        ${w.open.length ? `<div class="cr-open"><small class="eyebrow">${L('أسئلة مستنية رد', 'Open questions', 'أسئلة تنتظر ردًا')}</small>${w.open.map((n) => V.noteCard(n, { showBook: V.newsShowsBook(n.b), meta: 'news' })).join('')}</div>` : ''}
        ${/* n67 area 6 r3 #3: «تمام» in a sticky foot (the sheets' `.row-btns.pin`: the sheet's colour, a 1px edge above, the
           safe area under), so it always shows whole. r4 #1: the foot covered «ابعتها صورة» above it, so both share
           the foot as one row (n67-circle.css `.cr-foot`), the same look, words and actions. n68 أفكار ٣٣ (owner: «two
           colours, gold and blue»). notes70 (أفكار ٣٣ «اعكسهم»): «تمام» is the blue main button, «ابعتها صورة» beside it
           light gold (`.gold-soft`, n68-ic.css); alone (nothing to picture) «تمام» is blue too */ ''}
        <div class="row-btns pin cr-foot${w.total && V.recapCard ? ' two' : ''}">${w.total && V.recapCard ? `<button class="btn gold-soft cr-pic" data-act="recap-pic" data-ws="${esc(w.ws)}">${icon('share')}<span>${L('ابعتها صورة', 'Send it as a picture', 'أرسلها صورة')}</span></button>` : ''}<button class="btn cr-ok full" data-close autofocus>${L('تمام', 'OK', 'حسنًا')}</button></div>
      </div>`,
    });
  };

  /* ---------- the week as a picture for the circle's WhatsApp group (owner's pick, 2026-12-02) ----------
     What goes on it: the circle and the week, pages and portions, who read, and the week's most-liked notes and
     highlights (questions and takeaways stay out) plus a pinned note, each with its book and page. Never a «ليا بس»
     note (those live in priv, not in S.notes) nor one in a private book; nothing on a page past most of the
     circle's readers of that book («من غير حرق» for the group that will see it), nor past my own reach; names as
     the app shows them (the nick). The drawing is V.recapCard (story.js). */
  const PIC_KINDS = ['note', 'hl', 'quote'];
  // most of the book's readers (the author counts) have got to the note's page
  const mostReached = (n) => {
    const book = S.books.get(n.b);
    if (!book || !n.page) return !!book;
    const rs = readersOf(book);
    if (!rs.includes(n.by)) rs.push(n.by);
    const got = rs.filter((u) => u === n.by || D.reach(n.b, u) >= n.page).length;
    return got * 2 > rs.length;
  };
  const picOk = (n) =>
    !!n && PIC_KINDS.includes(n.kind) && !n.priv && !n.deleted && !!S.books.get(n.b) && !D.isPrivate(n.b) && S.members.has(n.by) &&
    !!(String(n.text || '').trim() || n.crop) && !(V.isSpoiler && V.isSpoiler(n)) && mostReached(n);
  // reactions as the note's pill counts them (a like without an emoji is 👍; none from the author)
  const rxOf = (n) => {
    const by = {};
    let k = 0;
    for (const [u, v] of Object.entries(n.likes || {})) {
      if (!v || u === n.by) continue;
      const e = (n.rx && n.rx[u]) || '👍';
      by[e] = (by[e] || 0) + 1;
      k++;
    }
    const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    return { n: k, top: top ? top[0] : '' };
  };
  V.recapPicture = (ws) => {
    const w = weekOf(ws);
    const inWeek = (iso) => {
      const k = U.isoKey(iso);
      return !!k && k >= w.ws && k <= w.we;
    };
    const item = (n, pin) => {
      const r = rxOf(n);
      return { id: n.id, kind: n.kind, kindLabel: V.kindLabel(n.kind), who: D.name(n.by), text: String(n.text || '').trim(), crop: n.crop || '', book: (S.books.get(n.b) || {}).title || '', page: n.page || 0, rx: r.n, rxTop: r.top, pin: !!pin };
    };
    const week = [...S.notes.values()]
      .filter((n) => picOk(n) && inWeek(n.at))
      .map((n) => ({ n, r: rxOf(n).n }))
      .sort((a, b) => b.r - a.r || !!String(b.n.text || '').trim() - !!String(a.n.text || '').trim() || String(b.n.at).localeCompare(String(a.n.at)));
    const notes = week.slice(0, 2).map((x) => item(x.n));
    const pinned = V.pinnedIds ? [...V.pinnedIds()].reverse().map((id) => S.notes.get(id)).find((n) => picOk(n) && (!w.past || inWeek(n.at)) && !notes.some((x) => x.id === n.id)) : null;
    if (pinned) notes.push(item(pinned, true));
    else if (week[2]) notes.push(item(week[2].n));
    const c = (A.P && A.P.circle && A.P.circle()) || S.circle || {};
    return {
      circle: c.name || '',
      range: w.past ? V.weekSpan(ws, true) : `${L.dayShort(w.ws)} – ${L.dayShort(w.we)}`,
      total: w.total,
      portions: w.portions,
      full: w.full,
      people: w.rows.filter((r) => r.pages).map((r) => {
        const nm = D.name(r.u);
        return { name: nm, emoji: D.mark(r.u), letter: Array.from(nm.trim())[0] || '؟', col: D.color(r.u), pages: r.pages };
      }),
      notes,
    };
  };
  V.recapShare = (ws) => {
    const d = V.recapPicture(ws);
    let theme = U.store.get('recapPic', 'paper') === 'night' ? 'night' : 'paper';
    let url = null, gen = 0;
    const api = V.sheet({
      title: L('ملخص الأسبوع صورة', 'The week as a picture', 'ملخص الأسبوع صورة'),
      html: `<div class="story-prev no-swipe" id="rp-prev"><div class="inv-ph"></div></div>
        <div class="st-quick"><div class="st-themes" role="group" aria-label="${L('الشكل', 'Look', 'الشكل')}">${[['paper', '#f7f1e3', L('ورق', 'Paper', 'ورق')], ['night', '#141a33', L('ليلي', 'Night', 'ليلي')]].map(([k, c, t]) => `<button class="st-th${theme === k ? ' on' : ''}" data-rp-theme="${k}" style="--c:${c}" aria-label="${t}" title="${t}"></button>`).join('')}</div></div>
        <button class="btn full" data-rp-share>${icon('share')}<span>${L('ابعت', 'Send', 'أرسل')}</span></button>`,
      onMount(body) {
        const draw = async () => {
          const g = ++gen;
          const box = body.querySelector('#rp-prev');
          box.classList.add('busy');
          const blob = await V.recapCard(d, { theme });
          if (g !== gen || api.closed) return;
          if (url) URL.revokeObjectURL(url);
          url = URL.createObjectURL(blob);
          api.blob = blob;
          box.classList.remove('busy');
          box.innerHTML = `<img src="${url}" alt="${esc(L('ملخص الأسبوع', 'The week', 'ملخص الأسبوع'))}">`;
        };
        draw();
        body.addEventListener('click', async (e) => {
          const t = e.target.closest('[data-rp-theme]');
          if (t) {
            theme = t.dataset.rpTheme;
            U.store.set('recapPic', theme);
            body.querySelectorAll('[data-rp-theme]').forEach((b) => b.classList.toggle('on', b === t));
            return draw();
          }
          if (!e.target.closest('[data-rp-share]')) return;
          try {
            const blob = api.blob || (await V.recapCard(d, { theme }));
            await V.sharePicture(blob, 'naqra-sawa-week.png', L(`أسبوعنا في «${d.circle}»: ${L.count(d.total, 'page')} مع بعض 📚`, `Our week in “${d.circle}”: ${d.total} pages together 📚`, `أسبوعنا في «${d.circle}»: ${L.count(d.total, 'page')} معًا 📚`), L('ابعت ملخص الأسبوع', 'Send the week', 'أرسل ملخص الأسبوع'));
          } catch (er) {
            if (er && er.name !== 'AbortError') console.warn('recap picture', er);
          }
        });
      },
    });
    api.onClose = () => url && URL.revokeObjectURL(url);
  };
  V.actions['recap-pic'] = (a) => (A.Use && A.Use.hit('recap.pic'), V.recapShare(a.dataset.ws));
  // Friday: this week's recap; later in the week: last week's, if it hasn't been seen.
  const recapWeek = () => {
    const ws = U.weekStart();
    return U.parseD(U.today()).getDay() === 5 ? ws : U.addDays(ws, -7);
  };
  V.actions['circle-recap'] = (a) => V.circleRecap(a.dataset.ws);
  // Shown by itself once per week (instead of the old Saturday recap of my own numbers), in each of my circles:
  // the «seen» mark is per circle and member. The old mark (per member only, before 2026-12-02) counts once for
  // the first circle opened after the update, then goes.
  const recapKey = () => {
    const c = (A.P && A.P.circle && A.P.circle()) || A.CIRCLE || S.circle || {};
    const key = 'circleRecap:' + (c.id || '') + ':' + S.me;
    const old = U.store.get('circleRecap:' + S.me, null);
    if (old) {
      U.store.del('circleRecap:' + S.me);
      if (!U.store.get(key, '')) U.store.set(key, old);
    }
    return key;
  };
  V.recapKey = recapKey;
  V.checkRecap = () => {
    const ws = recapWeek();
    const joined = V.joinedDay();
    if (!joined || joined >= ws) return;
    const key = recapKey();
    if (U.store.get(key, '') === ws) return;
    const w = weekOf(ws);
    if (!w.total) return;
    // not over another sheet or the open book: then it waits for the next time the app looks
    setTimeout(() => {
      if (V.sheets.length || (A.R && A.R.isOpen && A.R.isOpen()) || U.store.get(key, '') === ws) return;
      if (!V.takeAuto()) return;
      U.store.set(key, ws);
      V.circleRecap(ws);
    }, 1500);
  };
})();
