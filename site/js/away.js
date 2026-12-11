/* My own pace (notes63 B4, 2026-12-11): «أنا في إجازة», a personal break.
   `members/<me>.away = {from, to, why?, at}` (YYYY-MM-DD, at most 14 days; kept after it ends so the past stays as it
   was) and `awayLog = [{from, to}]` (earlier breaks of the last 60 days); at most 14 days of breaks in any 30.
   While I'm away: a 🌴 on my face (members list, «مين وصل فين»), «في إجازة لحد …» in my menu, no «تذكير» to me (the
   server refuses it too, 20261212030000_pokes_guard.sql), my reminders pause and my streak waits (G.memberOffCfg),
   and portions due on those days are never late for me (G.wirdStatus / G.behind). XP, the boss and the weekly goal
   are as they were. Older apps ignore the fields. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;

  const MAX = 14; // days in one break, and in any 30
  const WHY = {
    travel: () => L('سفر', 'Travel', 'سفر'),
    exams: () => L('امتحانات', 'Exams', 'امتحانات'),
    sick: () => L('تعبان', 'Unwell', 'مريض'),
  };
  const whyText = (k) => (WHY[k] ? WHY[k]() : typeof k === 'string' ? esc(k.slice(0, 30)) : '');
  // «الخميس ١٥ ديسمبر»
  const dayText = (d) => `${L.weekdayLong(d)} ${L.dayShort(d)}`;
  const days = (a, b) => Math.round((U.parseD(b) - U.parseD(a)) / 864e5) + 1;

  /* ---------- what others see ---------- */
  // why my reminders are off: 'away' (a break today), '' (they're on). B4-2 adds 'off' («بلاش تذكير»).
  const offReasons = [(uid) => (G.awayNow(uid) ? 'away' : '')];
  V.nudgeOff = (uid) => {
    for (const f of offReasons) {
      const r = f(uid);
      if (r) return r;
    }
    return '';
  };
  V.nudgeOffReason = (f) => offReasons.push(f);
  V.nudgeOffText = (uid, why = V.nudgeOff(uid)) => {
    const a = G.awayNow(uid);
    if (why === 'away' && a) return L(`🌴 في إجازة لحد ${dayText(a.to)}`, `🌴 On a break until ${dayText(a.to)}`, `🌴 في إجازة حتى ${dayText(a.to)}`);
    if (why === 'away') return L('🌴 في إجازة', '🌴 On a break', '🌴 في إجازة');
    return L('مش عايز تذكير دلوقتي', "Doesn't want reminders right now", 'لا يريد تذكيرًا الآن');
  };
  // the small 🌴 on a face while that member is on a break
  V.awayTag = (uid) => {
    const a = G.awayNow(uid);
    if (!a) return '';
    const t = L(`في إجازة لحد ${dayText(a.to)}`, `On a break until ${dayText(a.to)}`, `في إجازة حتى ${dayText(a.to)}`);
    return `<i class="away-b" title="${esc(t)}" role="img" aria-label="${esc(t)}">🌴</i>`;
  };
  // the quiet line in a member's menu
  V.awayLine = (uid) => {
    const why = V.nudgeOff(uid);
    return why ? `<small class="mi-sub away-l">${V.nudgeOffText(uid, why)}</small>` : '';
  };

  /* ---------- the sheet ---------- */
  // the days of my breaks (the log and the one kept), as a Set, without the one now or coming
  const pastDays = (m) => {
    const out = new Set();
    const t = U.today();
    const spans = [m.away, ...(Array.isArray(m.awayLog) ? m.awayLog : [])].filter((x) => x && /^\d{4}-\d\d-\d\d$/.test(x.from || '') && /^\d{4}-\d\d-\d\d$/.test(x.to || '') && x.from <= x.to);
    for (const s of spans) for (let d = s.from, i = 0; d <= s.to && i < 31; d = U.addDays(d, 1), i++) if (d < t || s !== m.away) out.add(d);
    return out;
  };
  // the most days of breaks in any 30 that hold the new one
  const worst30 = (m, from, to) => {
    const set = pastDays(m);
    for (let d = from, i = 0; d <= to && i < 31; d = U.addDays(d, 1), i++) set.add(d);
    let worst = 0;
    for (let s = U.addDays(from, -29); s <= to; s = U.addDays(s, 1)) {
      let n = 0;
      for (let d = s, i = 0; i < 30; d = U.addDays(d, 1), i++) if (set.has(d)) n++;
      worst = Math.max(worst, n);
    }
    return worst;
  };
  // what's wrong with a break from..to, or ''
  const problem = (m, from, to) => {
    if (!from || !to) return L('اختار من إمتى لحد إمتى', 'Pick when it starts and ends', 'اختر من متى إلى متى');
    if (from < U.today()) return L('الإجازة تبدأ من النهارده أو بعد كده', 'A break starts today or later', 'تبدأ الإجازة اليوم أو بعده');
    if (to < from) return L('آخر يوم قبل أول يوم', 'The last day is before the first', 'آخر يوم قبل أول يوم');
    if (days(from, to) > MAX) return L(`الإجازة ${L.count(MAX, 'day')} بالكتير`, `A break is ${MAX} days at most`, `الإجازة ${L.count(MAX, 'day')} على الأكثر`);
    if (worst30(m, from, to) > MAX)
      return L(`مسموح ${L.count(MAX, 'day')} إجازة بالكتير في أي ٣٠ يوم، وإجازاتك اللي فاتت داخلة فيهم`, `At most ${MAX} days of breaks in any 30, counting your last ones`, `المسموح ${L.count(MAX, 'day')} إجازة على الأكثر في أي ٣٠ يومًا، وإجازاتك السابقة داخلة فيها`);
    return '';
  };
  // the log keeps the breaks of the last 60 days
  const keepLog = (log) => (Array.isArray(log) ? log : []).filter((x) => x && x.to && x.to >= U.addDays(U.today(), -60)).slice(-10);

  const afterChange = () => {
    if (A.Remind && A.Remind.reschedule) A.Remind.reschedule();
  };
  const start = async (from, to, why) => {
    await D.updateMe((m) => {
      const log = keepLog(m.awayLog);
      const old = m.away;
      if (old && old.from && old.to && old.to < U.today()) log.push({ from: old.from, to: old.to });
      return { away: Object.assign({ from, to, at: U.nowIso() }, why ? { why } : {}), awayLog: keepLog(log) };
    });
    afterChange();
  };
  // back early: a break not started yet goes; one under way ends yesterday (its past days stay a break)
  const end = async () => {
    const before = (S.members.get(S.me) || {}).away;
    await D.updateMe((m) => {
      const a = m.away;
      if (!a || !a.from) return {};
      const y = U.addDays(U.today(), -1);
      return a.from > y ? { away: undefined } : { away: Object.assign({}, a, { to: y }) };
    });
    afterChange();
    return before;
  };
  // «رجّعها» for a minute after «رجعت خلاص»: the break back as it was
  let undo = null;
  V.actions['away-undo'] = async () => {
    const u = undo;
    undo = null;
    if (!u || Date.now() - u.at > 60000) return;
    try {
      await D.updateMe(() => ({ away: u.before }));
    } catch (e) {
      undo = u;
      return;
    }
    afterChange();
    U.toast(L('الإجازة رجعت 🌴', 'The break is back 🌴', 'عادت الإجازة 🌴'));
  };

  V.awaySheet = () => {
    if (!D.canWrite()) return;
    const draw = () => {
      const a = G.awayOf();
      if (a) {
        const now = a.from <= U.today();
        const head = now
          ? L(`إنت في إجازة لحد ${dayText(a.to)}`, `You're on a break until ${dayText(a.to)}`, `أنت في إجازة حتى ${dayText(a.to)}`)
          : L(`إجازتك من ${dayText(a.from)} لحد ${dayText(a.to)}`, `Your break: ${dayText(a.from)} to ${dayText(a.to)}`, `إجازتك من ${dayText(a.from)} حتى ${dayText(a.to)}`);
        return `<div class="aw"><p class="aw-now"><span class="aw-ic" aria-hidden="true">🌴</span><span><b>${head}</b>${a.why ? `<small>${whyText(a.why)}</small>` : ''}</span></p>
          ${helpLines()}
          <div class="row-btns foot"><button class="btn" data-act="away-end">${now ? L('رجعت خلاص', "I'm back", 'عدتُ') : L('الغي الإجازة', 'Cancel the break', 'ألغِ الإجازة')}</button></div></div>`;
      }
      const t = U.today();
      return `<form class="aw aw-form" novalidate>
        ${helpLines()}
        <div class="grid2 aw-dates"><div><label for="aw-from">${L('من', 'From', 'من')}</label><input id="aw-from" type="date" min="${t}" value="${t}" required></div>
          <div><label for="aw-to">${L('لحد', 'To', 'إلى')}</label><input id="aw-to" type="date" min="${t}" value="${U.addDays(t, 6)}" required></div></div>
        <p class="aw-n" aria-live="polite"></p>
        <fieldset class="aw-why"><legend>${L('ليه؟ (لو حابب)', 'Why? (optional)', 'لماذا؟ (اختياري)')}</legend>
          <div class="chips">${Object.keys(WHY).map((k) => `<button type="button" class="chip" data-why="${k}" aria-pressed="false">${WHY[k]()}</button>`).join('')}</div></fieldset>
        <p class="aw-err" role="alert" hidden></p>
        <div class="row-btns foot"><button class="btn">${L('ابدأ الإجازة', 'Start the break', 'ابدأ الإجازة')}</button></div>
      </form>`;
    };
    const helpLines = () => `<ul class="aw-help">
        <li>${L('محدش هيقدر يبعتلك تذكير، والتشجيع يفضل يوصلك', "Nobody can send you a reminder; cheers still reach you", 'لن يستطيع أحد أن يرسل لك تذكيرًا، ويظل التشجيع يصلك')}</li>
        <li>${L('سلسلتك تستنى، والتذكير اليومي يقف', 'Your streak waits and the daily reminder pauses', 'تنتظرك سلسلتك ويتوقف التذكير اليومي')}</li>
        <li>${L('أوراد الأيام دي مش هتتحسب عليك متأخرة', "Those days' portions won't count as late", 'لن تُحسب عليك أوراد هذه الأيام متأخرة')}</li></ul>`;
    V.sheet({
      title: L('أنا في إجازة', "I'm on a break", 'أنا في إجازة'),
      html: draw(),
      cls: 'aw-sheet',
      onMount: (body, api) => {
        let why = '';
        const count = () => {
          const f = body.querySelector('#aw-from');
          const to = body.querySelector('#aw-to');
          if (!f || !to) return;
          // no `max`: with min and max in one year Chromium draws the year as a read-only field over the words (the
          // 14 days are checked on save)
          if (f.value) to.min = f.value;
          const n = body.querySelector('.aw-n');
          if (n) n.textContent = f.value && to.value && to.value >= f.value ? L(`${L.count(days(f.value, to.value), 'day')}`, `${days(f.value, to.value)} days`, `${L.count(days(f.value, to.value), 'day', 'nom')}`) : '';
        };
        count();
        // a new date: the old error goes until the next try
        const fresh = () => {
          count();
          const err = body.querySelector('.aw-err');
          if (err) err.hidden = true;
        };
        body.addEventListener('input', fresh);
        body.addEventListener('change', fresh);
        body.addEventListener('click', async (e) => {
          const c = e.target.closest('[data-why]');
          if (c) {
            why = why === c.dataset.why ? '' : c.dataset.why;
            body.querySelectorAll('[data-why]').forEach((x) => {
              x.classList.toggle('on', x.dataset.why === why);
              x.setAttribute('aria-pressed', String(x.dataset.why === why));
            });
            return;
          }
          if (e.target.closest('[data-act="away-end"]')) {
            e.stopPropagation();
            let before;
            try {
              before = await end();
            } catch (err) {
              return;
            }
            api.close();
            undo = { before, at: Date.now() };
            U.toast(`<span>${L('أهلًا بيك تاني 👋', 'Welcome back 👋', 'أهلًا بعودتك 👋')}</span><button type="button" class="lnk undo" data-act="away-undo">${L('رجّعها', 'Undo', 'تراجع')}</button>`, 'undo');
          }
        });
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          const from = body.querySelector('#aw-from').value;
          const to = body.querySelector('#aw-to').value;
          const err = body.querySelector('.aw-err');
          const bad = problem(S.members.get(S.me) || {}, from, to);
          if (bad) {
            err.textContent = bad;
            err.hidden = false;
            return;
          }
          err.hidden = true;
          const btn = body.querySelector('.foot .btn');
          btn.disabled = true;
          try {
            await start(from, to, why);
          } catch (x) {
            btn.disabled = false;
            return;
          }
          if (A.Use) A.Use.hit('off.set');
          api.close();
          U.toast(L(`إجازة سعيدة 🌴 لحد ${dayText(to)}`, `Enjoy your break 🌴 until ${dayText(to)}`, `إجازة سعيدة 🌴 حتى ${dayText(to)}`));
        });
      },
    });
  };
  V.actions['away-open'] = () => V.awaySheet();

  /* ---------- where I set it: Settings › القراية, and «أنا» ---------- */
  const state = () => {
    const a = G.awayOf();
    if (!a) return L('مش في إجازة', 'Not on a break', 'لست في إجازة');
    return a.from <= U.today()
      ? L(`لحد ${dayText(a.to)}`, `Until ${dayText(a.to)}`, `حتى ${dayText(a.to)}`)
      : L(`من ${dayText(a.from)}`, `From ${dayText(a.from)}`, `من ${dayText(a.from)}`);
  };
  V.awaySettings = () => {
    if (!D.canWrite() || !S.members.has(S.me)) return '';
    const a = G.awayOf();
    return `<div class="set-row set-pace" id="set-away-row"><span>${icon('calendar')}<span>${L('أنا في إجازة', "I'm on a break", 'أنا في إجازة')}<small class="muted">${state()}</small></span></span><button class="btn ghost sm" data-act="away-open">${a ? L('غيّرها', 'Change', 'غيّرها') : L('خد إجازة', 'Take one', 'خذ إجازة')}</button></div>`;
  };
  V.addSection('me', {
    order: 15,
    render: (ctx) => {
      if (!ctx.mine || !D.canWrite() || !S.members.has(S.me)) return '';
      const a = G.awayOf();
      return `<button type="button" class="hrow away-row${a ? ' on' : ''}" data-act="away-open"><span class="aw-ic" aria-hidden="true">🌴</span><span class="aw-t"><b>${L('أنا في إجازة', "I'm on a break", 'أنا في إجازة')}</b><small>${state()}</small></span>${icon('fwd', 'flip-rtl aw-go')}</button>`;
    },
  });

  /* My break set on another phone: reminders follow here too (as offdays.js does for days off). */
  let seen = null;
  V.after.push(() => {
    if (!S.loaded || !S.loaded.members || !S.me) return;
    const k = JSON.stringify(G.awaySpans(S.me));
    if (seen !== null && k !== seen) afterChange();
    seen = k;
  });

  /* ---------- «بلاش تذكير» (B4-2): `members/<me>.noNudge: 1` ----------
     Others' «تذكير» for me is hidden (a cheer in its place, «مش عايز تذكير دلوقتي» in my menu) and the server
     refuses it; cheers and congratulations still come. A switch in Settings › القراية, under the break. */
  V.nudgeOffReason((uid) => ((S.members.get(uid) || {}).noNudge ? 'off' : ''));
  const awayRow = V.awaySettings;
  V.awaySettings = () => {
    const base = awayRow();
    if (!base) return '';
    const on = !!(S.members.get(S.me) || {}).noNudge;
    return `${base}<div class="set-row set-pace"><span>${icon('bell')}<span>${L('محدش يفكّرني', 'No reminders from others', 'لا يذكّرني أحد')}<small class="muted">${L('التشجيع يفضل يوصل', 'Cheers still come', 'يظل التشجيع يصل')}</small></span></span><label class="switch"><input type="checkbox" id="set-nonudge" ${on ? 'checked' : ''}><i></i></label></div>`;
  };
  document.addEventListener('change', (e) => {
    if (e.target.id !== 'set-nonudge') return;
    const on = e.target.checked;
    D.updateMe(() => ({ noNudge: on ? 1 : undefined }))
      .then(() => U.toast(on ? L('تمام، محدش هيفكّرك. التشجيع هيفضل يوصلك 👏', "Done: no reminders from others. Cheers still come 👏", 'حسنًا، لن يذكّرك أحد. سيظل التشجيع يصلك 👏') : L('صحابك يقدروا يفكّروك تاني', 'Friends can remind you again', 'يستطيع أصدقاؤك تذكيرك من جديد')))
      .catch(() => (e.target.checked = !on));
  });

  /* ---------- «كمّل على مهلي» after falling behind (B4-3) ----------
     In «خطة اللحاق» (v-home.js) for a member who is late and not on «على مهلي» already: `prog.from = {k: 'slow', at}`,
     the late joiners' mark (G.startOf: no days to keep, i = all portions), so my unread past portions turn grey
     «على مهلك» and stop counting as late (the race card, the tabs, «فاتهم أوراد» follow). Finished ones keep their
     ✓ and their points (XP counts `done` times, not the start). «رجّعها» for a minute puts my old `from` back. */
  V.slowRow = (b) => {
    if (!b || !D.canWrite() || G.startOf(b).k === 'slow') return '';
    return `<div class="cu-slow"><p>${L('هتكمّل من مكانك على راحتك، ومش هيتحسب عليك ورد متأخر', "Go on from where you are at your own pace; no portion will count as late", 'ستكمل من مكانك على راحتك، ولن يُحسب عليك ورد متأخر')}</p>
      <button class="btn ghost full" data-act="cu-slow" data-b="${esc(b.id)}">${icon('clock')}${L('كمّل على مهلي', "I'll go at my own pace", 'سأكمل على مهلي')}</button></div>`;
  };
  let slowUndo = null;
  V.actions['cu-slow'] = async (a) => {
    const b = S.books.get(a.dataset.b);
    if (!b || !D.canWrite()) return;
    const p = D.prog(b.id);
    const prev = p && p.from ? p.from : undefined;
    a.disabled = true;
    try {
      await D.saveProg(b.id, { from: { k: 'slow', at: U.nowIso() } });
    } catch (e) {
      a.disabled = false;
      return;
    }
    V.sheets.slice().forEach((s) => s.close());
    slowUndo = { b: b.id, prev, at: Date.now() };
    U.toast(`<span>${L('تمام، على مهلك 🌿 مفيش ورد متأخر', 'Your own pace now 🌿 nothing is late', 'حسنًا، على مهلك 🌿 لا ورد متأخر')}</span><button type="button" class="lnk undo" data-act="cu-slow-undo">${L('رجّعها', 'Undo', 'تراجع')}</button>`, 'undo');
  };
  V.actions['cu-slow-undo'] = async () => {
    const u = slowUndo;
    slowUndo = null;
    if (!u || Date.now() - u.at > 60000) return;
    try {
      await D.saveProg(u.b, { from: u.prev });
    } catch (e) {
      slowUndo = u;
      return;
    }
    U.toast(L('رجعت زي ما كانت', 'Back as it was', 'عادت كما كانت'));
  };
})();
