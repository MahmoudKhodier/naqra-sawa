/* «بداية جديدة للكتاب» (round 36, the owner's pick: Neon's «حلّ أ» with «استراحة أسبوع» in the same sheet).
   When the whole circle fell behind in a book (G.stalled), a calm blue card under the «الأوراد كلها» grid offers the
   planner (V.canPlan) to move the plan on: portion k is due from the day picked (today / tomorrow / in 3 days /
   after a week's break), the ones after follow (G.relay: lengths, catch-up days and days off kept), the ones before
   stay. Only `wirds` changes (portion k carries `fresh = {by, at, rest?}` so the days it leaves behind are a rest,
   not catch-up days: G.restDay / G.resting), and one news line (col 'offs', {kind: 'plan', what: {k: 'shift', …}})
   through V.savePlan, so «رجّعها», the news, «الجديد ليك» and the reminders come with it. No migration: older apps
   read the same dates (and print the news as «الخطة اتعدّلت»). Also from the book's ⋯ and a portion's plan tools. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;

  const cid = () => (A.P && A.P.circle && A.P.circle() && A.P.circle().id) || '';
  const hideKey = (bid) => `freshHide:${cid()}:${bid}`;
  const who = (u) => (u === S.me ? L('إنت', 'you', 'أنت') : `⁨${esc(D.name(u))}⁩`);
  const names = (us, max = 3) => {
    const nm = us.slice(0, max).map(who);
    const more = us.length - nm.length;
    return nm.join(L('، ', ', ')) + (more > 0 ? L(` و${L.num(more)} كمان`, ` and ${more} more`, ` و${L.num(more)} آخرون`) : '');
  };
  // the portion the plan is on today: the first one not yet due (the last one when the plan is over)
  const curIdx = (ws, today = U.today()) => {
    const i = ws.findIndex((w) => w.due >= today);
    return i < 0 ? ws.length - 1 : i;
  };
  const whenTxt = (d) => {
    const t = U.today();
    return d === t ? L('النهارده', 'today', 'اليوم') : d === U.addDays(t, 1) ? L('بكرة', 'tomorrow', 'غدًا') : L(`يوم ${L.day(d)}`, `on ${L.day(d)}`, `يوم ${L.day(d)}`);
  };

  /* ---------- the suggestion under «الأوراد كلها» (in place of «فاتهم أوراد») ---------- */
  V.freshCard = (b) => {
    const st = b && G.stalled(b);
    if (!st) return '';
    const can = V.canPlan(b);
    const hid = U.store.get(hideKey(b.id), '');
    if (can && hid && hid > U.addDays(U.today(), -7)) return ''; // «سيبها زي ما هي»: a week on this phone
    return `<div class="fs-sug" role="status">
      <div class="fs-top"><span class="fs-ic" aria-hidden="true">${icon('calendar')}</span><div class="fs-t">
        <b>${L('الحلقة كلها متأخرة في الكتاب ده', 'The whole circle fell behind here', 'تأخرت الحلقة كلها في هذا الكتاب')}</b>
        <small>${L(`محدش خلّص من الورد ${L.num(st.w.n)} وطالع — نرحّل الخطة ونبدأ سوا من غير تراكم؟`, `Nobody finished from portion ${st.w.n} on — shift the plan for a fresh start together?`, `لم يُنهِ أحد من الورد ${L.num(st.w.n)} فصاعدًا — نرحّل الخطة ونبدأ معًا بلا تراكم؟`)}</small>
      </div></div>
      ${can
        ? `<div class="fs-acts"><button class="btn sm" data-act="fresh-open" data-b="${esc(b.id)}">${icon('calendar')}${L('ظبّط الخطة', 'Adjust the plan', 'اضبط الخطة')}</button><button class="lnk sm" data-act="fresh-hide" data-b="${esc(b.id)}">${L('سيبها زي ما هي', 'Keep it as is', 'اتركها كما هي')}</button></div>`
        : `<p class="fs-ro">${L('صاحب الكتاب أو المشرف يقدر يرحّل الخطة للكل.', 'Whoever added the book or an admin can shift the plan for everyone.', 'يستطيع صاحب الكتاب أو المشرف ترحيل الخطة للجميع.')}</p>`}
    </div>`;
  };
  V.actions['fresh-hide'] = (a) => {
    U.store.set(hideKey(a.dataset.b), U.today());
    V.render();
  };
  V.actions['fresh-open'] = (a) => V.freshStart(S.books.get(a.dataset.b));
  V.actions['fresh-start'] = (a) => {
    const b = S.books.get(a.dataset.b);
    const k = b ? G.wirds(b).findIndex((w) => w.id === a.dataset.w) : -1;
    if (b) V.freshStart(b, k >= 0 ? k : undefined);
  };

  /* ---------- the sheet ---------- */
  const WHEN = [
    ['today', 0, () => L('النهارده', 'Today', 'اليوم')],
    ['tom', 1, () => L('بكرة', 'Tomorrow', 'غدًا')],
    ['3d', 3, () => L('بعد ٣ أيام', 'In 3 days', 'بعد ٣ أيام')],
    ['rest', 7, () => L('استراحة أسبوع', 'A week’s break', 'استراحة أسبوع')],
  ];
  /* The plan as it would be: portion k from the day picked (the first reading day on or after it). */
  V.freshPlan = (ws0, k, when, by = S.me, cfg = G.offCfg()) => {
    const today = U.today();
    const wd = WHEN.find((x) => x[0] === when) || WHEN[0];
    const out = G.relay(ws0, k, G.nextOn(U.addDays(today, wd[1]), cfg), cfg);
    out[k].fresh = Object.assign({ by, at: U.nowIso() }, when === 'rest' ? { rest: 1 } : {});
    return out;
  };
  V.freshStart = (b, k0) => {
    if (!b || !V.canPlan(b)) return;
    const ws0 = G.wirds(b).map((w) => Object.assign({}, w));
    if (!ws0.length) return;
    const today = U.today();
    const cur = curIdx(ws0, today);
    const st = G.stalled(b);
    const o = { k: U.clamp(k0 != null ? k0 : st ? st.k : G.freshFrom(b), 0, cur), when: 'today' };
    const ms = G.readers(b); // the book's readers («اقرا معاهم»)
    const html = () => {
      const w = ws0[o.k];
      const out = V.freshPlan(ws0, o.k, o.when, S.me, G.bookOffCfg(b));
      const sd = out[o.k].start;
      const e0 = ws0[ws0.length - 1].due, e1 = out[out.length - 1].due;
      const cleared = ws0.filter((x, j) => j >= o.k && x.due < today && out[j].due >= today).length;
      const later = ws0.slice(o.k);
      const ahead = ms.filter((u) => {
        const p = D.prog(b.id, u);
        return !!(p && p.done && later.some((x) => p.done[x.id]));
      });
      // members still on a portion before it (not one from before they joined or skipped): they stay that late
      const before = ms
        .map((u) => ({ u, w: G.myCurrent(b, u) }))
        .filter((x) => x.w && ws0.findIndex((y) => y.id === x.w.id) < o.k && G.wirdStatus(b, x.w, x.u) === 'late')
        .sort((x, y) => x.w.n - y.w.n);
      const rest = o.when === 'rest';
      return `<p class="fs-lead">${L('كل قراياتكم وملاحظاتكم ونقطكم محفوظة — المواعيد بس اللي بتترحّل.', 'All your reading, notes and points stay — only the dates move.', 'كل قراءاتكم وملاحظاتكم ونقاطكم محفوظة — المواعيد وحدها تتأخر.')}</p>
        <h4 class="fs-h">${L('نبدأ من أي ورد؟', 'Start from which portion?', 'من أي ورد نبدأ؟')}</h4>
        <div class="fs-step">
          <button type="button" class="ib round" data-k="-1" ${o.k > 0 ? '' : 'disabled'} aria-label="${L('الورد اللي قبله', 'The portion before', 'الورد السابق')}">−</button>
          <div class="fs-w"><b>${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`)}</b><small>${L('ص', 'p.')} ${L.num(w.from)}${w.to > w.from ? `–${L.num(w.to)}` : ''}</small></div>
          <button type="button" class="ib round" data-k="1" ${o.k < cur ? '' : 'disabled'} aria-label="${L('الورد اللي بعده', 'The next portion', 'الورد التالي')}">+</button>
        </div>
        <h4 class="fs-h">${L('نبدأ إمتى؟', 'When do we start?', 'متى نبدأ؟')}</h4>
        <div class="fs-when" role="radiogroup">${WHEN.map(([id, , t]) => `<button type="button" class="chip${o.when === id ? ' on' : ''}" data-when="${id}" role="radio" aria-checked="${o.when === id}">${t()}</button>`).join('')}</div>
        <div class="fs-prev">
          <p class="fs-p1">${icon('calendar')}<b>${rest ? L(`استراحة لحد ${esc(L.day(sd))}، والورد ${L.num(w.n)} يبدأ يومها`, `A break until ${esc(L.day(sd))}; portion ${w.n} starts that day`, `استراحة حتى ${esc(L.day(sd))}، ويبدأ الورد ${L.num(w.n)} يومها`) : sd === today ? L(`الورد ${L.num(w.n)} هيبقى ورد النهارده`, `Portion ${w.n} becomes today's portion`, `يصبح الورد ${L.num(w.n)} ورد اليوم`) : L(`الورد ${L.num(w.n)} هيبدأ ${esc(whenTxt(sd))}`, `Portion ${w.n} starts ${esc(whenTxt(sd))}`, `يبدأ الورد ${L.num(w.n)} ${esc(whenTxt(sd))}`)}</b></p>
          <p class="fs-p2">${e1 !== e0 ? L(`آخر يوم في الكتاب: ${esc(L.day(e1))} (بدل ${esc(L.day(e0))})`, `The book's last day: ${esc(L.day(e1))} (was ${esc(L.day(e0))})`, `آخر يوم في الكتاب: ${esc(L.day(e1))} (بدل ${esc(L.day(e0))})`) : L(`آخر يوم في الكتاب زي ما هو: ${esc(L.day(e1))}`, `The book's last day stays ${esc(L.day(e1))}`, `آخر يوم في الكتاب كما هو: ${esc(L.day(e1))}`)}</p>
          ${cleared ? `<p class="fs-p3">${icon('check')}<span>${L(`${L.count(cleared, 'wird')} متأخرين هيرجعوا على الميعاد للحلقة كلها.`, `${cleared} late portion${cleared > 1 ? 's' : ''} come back on time for the whole circle.`, `${L.count(cleared, 'wird')} متأخرة تعود إلى موعدها للحلقة كلها.`)}</span></p>` : ''}
          ${ahead.length ? `<p class="fs-note">${icon('info')}<span>${L(`أوراد من الورد ${L.num(w.n)} وبعده خلصانة عند ${names(ahead)} — بتفضل ✓ زي ما هي.`, `${names(ahead)} already finished portions from ${w.n} on — they stay ✓.`, `أوراد من الورد ${L.num(w.n)} فما بعده منتهية عند ${names(ahead)} — تبقى ✓ كما هي.`)}</span></p>` : ''}
          ${before.length ? `<p class="fs-note">${icon('flag')}<span>${L(`لسه قبله: ${before.slice(0, 3).map((x) => `${who(x.u)} (${L.num(x.w.n)})`).join('، ')}`, `Still before it: ${before.slice(0, 3).map((x) => `${who(x.u)} (${x.w.n})`).join(', ')}`, `ما زال قبله: ${before.slice(0, 3).map((x) => `${who(x.u)} (${L.num(x.w.n)})`).join('، ')}`)}</span></p>` : ''}
          ${rest ? `<p class="fs-note">⏸<span>${L('في الاستراحة الكتاب بيستنّى، واللي يحب يقرا بتتحسبله. السلسلة بتكمل بأي قراية؛ لو الحلقة كلها هترتاح خلّوها أيام إجازة 🌴', 'During the break the book waits, and any reading still counts. Streaks go on with any reading; if the whole circle rests, make those days off 🌴', 'في الاستراحة ينتظر الكتاب، ومن يقرأ تُحسب له. تستمر السلسلة بأي قراءة؛ وإن كانت الحلقة كلها ستستريح فاجعلوها أيام إجازة 🌴')}</span></p>` : ''}
        </div>`;
    };
    V.sheet({
      title: L('بداية جديدة للكتاب', 'A fresh start for the book', 'بداية جديدة للكتاب'),
      cls: 'fs-sheet',
      html: `<div class="fs"><div id="fs-body">${html()}</div>
        <button type="button" class="lnk sm fs-replan">${icon('layers')}${L('عايز كمان تقلّل عدد الصفحات في الورد؟', 'Fewer pages a portion too?', 'أتريد أيضًا تقليل صفحات الورد؟')}</button>
        <div class="row-btns end"><button type="button" class="btn big full fs-go">${icon('check')}<span>${L('رحّل الخطة دلوقتي', 'Shift the plan now', 'رحّل الخطة الآن')}</span></button></div></div>`,
      onMount: (body, api) => {
        const redraw = () => {
          body.querySelector('#fs-body').innerHTML = html();
          V.arFields(body);
        };
        body.addEventListener('click', async (e) => {
          const kb = e.target.closest('[data-k]');
          if (kb) {
            o.k = U.clamp(o.k + +kb.dataset.k, 0, cur);
            return redraw();
          }
          const wb = e.target.closest('[data-when]');
          if (wb) {
            o.when = wb.dataset.when;
            return redraw();
          }
          const more = e.target.closest('.fs-replan');
          if (!more && !e.target.closest('.fs-go')) return;
          api.close();
          const out = await V.freshApply(b, ws0, o.k, o.when);
          // fewer pages too: the plan just moved, then «قسّم الباقي من هنا» on it from the same portion
          if (out && more && V.replan) V.replan(Object.assign({}, b, { wirds: out }), o.k);
        });
      },
    });
  };
  /* Save it: through V.savePlan (news line, «رجّعها» for a minute, the reminders). */
  V.freshApply = async (b, ws0, k, when) => {
    const out = V.freshPlan(ws0, k, when, S.me, G.bookOffCfg(b));
    const w = ws0[k];
    const sd = out[k].start;
    const rest = when === 'rest';
    const what = Object.assign({ k: 'shift', n: w.n, d: sd, days: U.diffDays(w.start, sd) }, rest ? { rest: 1 } : {});
    const msg = rest
      ? L(`الكتاب في استراحة لحد ${L.day(sd)} ⏸`, `The book rests until ${L.day(sd)} ⏸`, `الكتاب في استراحة حتى ${L.day(sd)} ⏸`)
      : L(`بداية جديدة من الورد ${L.num(w.n)} 🌱`, `A fresh start from portion ${w.n} 🌱`, `بداية جديدة من الورد ${L.num(w.n)} 🌱`);
    const ok = await V.savePlan(b, out, what, msg);
    if (!ok) {
      U.toast(L('ماتحفظش. اتأكد من النت وجرّب تاني.', "Didn't save. Check your connection and try again.", 'لم يُحفظ. تأكد من الاتصال وحاول مجددًا.'), 'warn');
      return null;
    }
    U.store.set(hideKey(b.id), ''); // a new stall later is offered again
    return out;
  };

  /* ---------- resting: a slim strip above «مين وصل فين» on «اليوم» (the main card reads G.resting itself) ---------- */
  V.restStrip = (b) => {
    const r = b && G.resting(b);
    if (!r) return '';
    const until = r.until === U.addDays(U.today(), 1) ? L('لحد بكرة', 'until tomorrow', 'حتى الغد') : L(`لحد ${esc(L.day(r.until))}`, `until ${esc(L.day(r.until))}`, `حتى ${esc(L.day(r.until))}`);
    return `<section class="rest-strip" role="status"><span class="rs-ic" aria-hidden="true">⏸</span>
      <p><b>${L(`الكتاب في استراحة ${until}`, `The book is on a break ${until}`, `الكتاب في استراحة ${until}`)}</b> <span>${L(`الورد ${L.num(r.w.n)} بيبدأ يومها، ولو حابب تقرا على راحتك بتتحسبلك.`, `Portion ${r.w.n} starts that day; any reading meanwhile still counts.`, `يبدأ الورد ${L.num(r.w.n)} يومها، ومن يقرأ على راحته تُحسب له.`)}</span></p>
      ${V.canPlan(b) ? `<button class="pill lapis" data-act="rest-back" data-b="${esc(b.id)}">${L('رجّعه دلوقتي', 'Resume now', 'أعده الآن')}</button>` : ''}</section>`;
  };
  // back from the break today: the resting portion is due from today, the rest follow
  V.actions['rest-back'] = async (a) => {
    const b = S.books.get(a.dataset.b);
    const r = b && G.resting(b);
    if (!r || !V.canPlan(b)) return;
    const ws0 = G.wirds(b).map((w) => Object.assign({}, w));
    const k = ws0.findIndex((w) => w.id === r.w.id);
    const cfg = G.bookOffCfg(b);
    const out = G.relay(ws0, k, G.nextOn(U.today(), cfg), cfg);
    out[k].fresh = { by: S.me, at: U.nowIso() };
    await V.savePlan(b, out, { k: 'shift', n: r.w.n, d: out[k].start, back: 1 }, L(`رجعنا للكتاب من الورد ${L.num(r.w.n)} 📖`, `Back to the book from portion ${r.w.n} 📖`, `عدنا إلى الكتاب من الورد ${L.num(r.w.n)} 📖`));
  };
  // a rest day in the plan's calendar or list: what it is
  V.actions['rest-day'] = (a) => {
    const b = S.books.get(a.dataset.b);
    const d = a.dataset.d;
    const w = b && G.wirds(b).find((x) => x.start > d);
    U.toast(esc(`${L.day(d)}: ${w ? L(`استراحة — بداية جديدة من الورد ${L.num(w.n)} (${L.day(w.start)})`, `rest — a fresh start from portion ${w.n} (${L.day(w.start)})`, `استراحة — بداية جديدة من الورد ${L.num(w.n)} (${L.day(w.start)})`) : L('استراحة', 'rest', 'استراحة')}`));
  };

  /* ---------- the reminders follow a plan that moved, on every phone (not only the planner's) ---------- */
  let seen = null;
  V.after = V.after || [];
  V.after.push(() => {
    if (!S.loaded || !S.loaded.books) return;
    const k = U.hash([...S.books.values()].map((b) => b.id + ':' + G.wirds(b).map((w) => w.start + w.due).join(',')).join('|'));
    if (seen !== null && k !== seen && A.Remind && A.Remind.reschedule) A.Remind.reschedule();
    seen = k;
  });
})();
