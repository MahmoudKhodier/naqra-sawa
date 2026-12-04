/* «صفحات الكتاب» (round 37, the owner: "a way to change the start and end pages of the book without messing things
   up, so that everything adjusts after the change"). Books often start with a cover, an introduction and the
   publisher's pages, and end with the printed contents, indexes and ads: those are not portions, and they are not
   in the ٪. The planner (V.canPlan) of a circle book, or the owner of a private book, sets where the book really
   starts and ends: `books/<id>.range = {from, to}` (a private book: its own doc). `book.pages` and `book.status`
   never change; with no range everything is as before (G.span = the whole file). The books guard
   (20261105000100_books_guard.sql) already keeps `range` to the adder, the owner and admins: no migration.

   How the plan follows (V.rangePlan), every portion left keeping its id, dates, `fresh`, catch-up days and size:
     - the end earlier: portions wholly past it go, the one across it is cut;
     - the end later: the last portion comes up to the usual size (a little left over joins it), the rest become
       portions of the usual size after it, dated like V.reflow's (a reading day after the last, days off skipped);
       a last portion someone marked done is never made longer (its ✓ would go): new portions only;
     - the start later: portions wholly before it go, the one across it starts there; no date moves, except that a
       portion taken out whose days haven't all gone by hands them to the first one left (no empty day before the
       plan; the calmer choice: more time, nobody late);
     - the start earlier: up to half a usual portion joins the first portion when nobody marked it done; otherwise
       the pages become portions of about the usual size before it, dated on the reading days just before it
       (counting back, days off skipped); no other date moves.
   The portions are numbered again from 1 (ids kept, so marks, discussions and takeaways stay). A portion that goes
   takes its «خلّصته» marks with it; a finished portion that is cut stays done (V.reconcileDone: all its pages are
   still in the pages its mark recorded). Pages read outside the range still count as pages read.
   Saved through V.savePlan(b, ws, {k: 'range', from, to, …}, msg): the news line (Off.text), «رجّعها» (the plan and
   the range back together) and the reminders. Older apps read the same `wirds`; their ٪ stays against the file. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;

  V.canRange = (b) => !!b && D.canWrite() && (+b.pages || 0) > 1 && (D.isPrivate(b.id) ? S.myBooks.has(b.id) : V.canPlan(b));

  /* What the sheet starts from: the range when there is one, else the pages the plan covers (so saving as it opens
     only records the range; ٪ then follows the plan), else the whole file. */
  const startOf = (b) => {
    const sp = G.span(b);
    if (sp.set) return { from: sp.from, to: sp.to };
    const ws = G.wirds(b);
    if (ws.length && !D.isPrivate(b.id)) return { from: ws[0].from, to: ws[ws.length - 1].to };
    return { from: 1, to: Math.max(1, +b.pages || 1) };
  };
  const someoneDone = (b, w) => D.memberIds().some((u) => {
    const p = D.prog(b.id, u);
    return !!(p && p.done && p.done[w.id]);
  });
  // n reading days back from d (d itself is the last one)
  // with no reading day to be found, plain calendar days (as G.nextOn / G.addWork; never where the search stopped)
  const backWork = (d, n, cfg = G.offCfg()) => {
    const d0 = d, n0 = n;
    if (n > 0 && G.noReadDay(cfg)) return U.addDays(d0, -n0);
    for (let i = 0; n > 0 && i < 4000; i++) {
      d = U.addDays(d, -1);
      if (!G.isOff(d, cfg)) n--;
    }
    return n > 0 ? U.addDays(d0, -n0) : d;
  };
  const prevOn = (d, cfg = G.offCfg()) => {
    const d1 = U.addDays(d, -1);
    if (!G.isOff(d1, cfg) || G.noReadDay(cfg)) return d1;
    for (let i = 0, x = d1; i < 4000; i++) {
      x = U.addDays(x, -1);
      if (!G.isOff(x, cfg)) return x;
    }
    return d1;
  };

  /* The plan as it would be with the book from page F to page T: {out, gone, changed: [{w, was}], added, handed}
     (handed: the day the first portion now starts on, when portions taken out handed it their days); null when the
     range would leave none of the plan's pages. */
  V.rangePlan = (b, F, T, today = U.today()) => {
    const ws0 = G.wirds(b).map((w) => Object.assign({}, w));
    if (!ws0.length) return { out: [], gone: [], changed: [], added: [], handed: '' };
    const last = ws0.length - 1;
    const S0 = ws0[0].from, E0 = ws0[last].to;
    if (F > T || F > E0 || T < S0) return null;
    const typ = Math.max(1, G.typSize(ws0));
    const cfg = G.bookOffCfg(b); // the circle's days off and this book's own (round 48)
    let out = [];
    const gone = [], changed = [], added = [];
    const was = new Map();
    const touch = (w) => !was.has(w) && was.set(w, [w.from, w.to]);
    for (const w0 of ws0) {
      if (w0.to < F || w0.from > T) {
        gone.push(w0);
        continue;
      }
      const w = Object.assign({}, w0);
      if (w.from < F || w.to > T) {
        touch(w);
        w.from = Math.max(w.from, F);
        w.to = Math.min(w.to, T);
      }
      out.push(w);
    }
    // portions taken out at the start whose days haven't all gone by: the first one left takes those days
    let handed = '';
    const live = gone.filter((w) => w.to < F && w.due >= today);
    if (live.length) {
      const s = G.nextOn(live[0].start < today ? today : live[0].start, cfg);
      if (s < out[0].start) out[0].start = handed = s;
    }
    // the start earlier
    if (F < S0) {
      const m = S0 - F;
      const first = out[0];
      if (m <= Math.floor(typ / 2) && !someoneDone(b, ws0[0])) {
        touch(first);
        first.from = F;
      } else {
        const k = Math.max(1, Math.round(m / typ));
        const len = G.wirdLen(ws0[0], cfg);
        const cal = U.diffDays(ws0[0].start, ws0[0].due) + 1;
        const news = [];
        let next = first.start, to = S0 - 1;
        for (let j = 0; j < k; j++) {
          const size = Math.floor(m / k) + (j < m % k ? 1 : 0);
          const due = prevOn(next, cfg);
          const start = cal >= 7 ? U.addDays(due, -(cal - 1)) : backWork(due, len - 1, cfg);
          news.unshift({ id: '', n: 0, from: to - size + 1, to, start, due });
          to -= size;
          next = start;
        }
        added.push(...news);
        out = news.concat(out);
      }
    }
    // the end later
    if (T > E0) {
      let left = T - E0;
      const tail = out[out.length - 1];
      if (!someoneDone(b, ws0[last])) {
        let add = Math.min(left, Math.max(0, typ - (tail.to - tail.from + 1)));
        if (left - add <= Math.floor(typ / 2)) add = left;
        if (add) {
          touch(tail);
          tail.to += add;
          left -= add;
        }
      }
      if (left > 0) {
        const m = Math.ceil(left / typ);
        let prev = tail;
        for (let j = 0; j < m; j++) {
          const size = Math.ceil(left / (m - j));
          const cal = U.diffDays(prev.start, prev.due) + 1;
          const len = G.wirdLen(prev, cfg);
          const start = G.nextOn(U.addDays(prev.due, 1), cfg);
          const w = { id: '', n: 0, from: prev.to + 1, to: prev.to + size, start, due: G.wirdEnd(start, len, cal >= 7 ? cal : len, cfg) };
          added.push(w);
          out.push(w);
          prev = w;
          left -= size;
        }
      }
    }
    // numbered from 1 again; new portions get ids of their own
    const used = new Set(ws0.map((w) => w.id));
    out.forEach((w, i) => {
      w.n = i + 1;
      if (w.id) return;
      let id = 'w' + w.n;
      if (used.has(id)) id = D.newId();
      used.add(id);
      w.id = id;
    });
    for (const [w, r] of was) if (w.from !== r[0] || w.to !== r[1]) changed.push({ w, was: r });
    return { out, gone, changed, added, handed };
  };

  /* Members whose reading or «خلّصته» falls outside the new range (it stays counted: points, days, stats). */
  const outsiders = (b, lo, hi, F, T, r) => {
    const res = [];
    for (const u of D.memberIds()) {
      const p = D.prog(b.id, u);
      if (!p) continue;
      const read = (F > lo ? U.rangesCountIn(p.seen, lo, F - 1) : 0) + (T < hi ? U.rangesCountIn(p.seen, T + 1, hi) : 0);
      const done = r ? r.gone.filter((w) => p.done && p.done[w.id]).length : 0;
      if (read || done) res.push({ u, read, done });
    }
    return res;
  };
  const who = (u) => (u === S.me ? L('إنت', 'you', 'أنت') : `⁨${esc(D.name(u))}⁩`);

  /* The pill under the plan's head (planners only): «صفحات الكتاب · ص ١١–١١٠». */
  V.rangePill = (b) => {
    if (!V.canRange(b)) return '';
    const sp = G.span(b);
    return `<button type="button" class="pill rg-pill" data-act="range-open" data-b="${esc(b.id)}">${icon('scroll')}<span>${L('صفحات الكتاب', "The book's pages", 'صفحات الكتاب')}</span><small>${sp.set ? `${L('ص', 'p.')} ${L.num(sp.from)}–${L.num(sp.to)}` : L(`كله (${L.count(sp.n, 'page')})`, `all ${sp.n} pages`, `كله (${L.count(sp.n, 'page')})`)}</small></button>`;
  };
  V.actions['range-open'] = (a) => {
    const b = D.book(a.dataset.b);
    if (b) V.rangeSheet(b);
  };

  /* ---------- the sheet ---------- */
  V.rangeSheet = (b, preset = {}) => {
    if (!V.canRange(b)) return;
    const priv = D.isPrivate(b.id);
    const N = +b.pages;
    const s0 = startOf(b);
    const ws0 = priv ? [] : G.wirds(b);
    const S0 = ws0.length ? ws0[0].from : 1, E0 = ws0.length ? ws0[ws0.length - 1].to : N;
    // where the pages that fall outside are measured from: what counts now
    const lo = Math.min(s0.from, S0), hi = Math.max(s0.to, E0);
    const o = { from: s0.from, to: s0.to };
    const ok = (f, t) => f >= 1 && t <= N && f <= t && (!ws0.length || (f <= E0 && t >= S0));
    if (preset.from && ok(U.clamp(preset.from, 1, N), o.to)) o.from = U.clamp(preset.from, 1, N);
    if (preset.to && ok(o.from, U.clamp(preset.to, 1, N))) o.to = U.clamp(preset.to, 1, N);
    const row = (w, cls, note) => `<li class="ch ${cls}"><span class="star8 xs ${cls === 'gone' ? 'faint' : 'gold'}"><b>${L.num(w.n)}</b></span><span>${L('ص', 'p.')} ${L.num(w.from)}–${L.num(w.to)}</span><small>${note}</small></li>`;
    const preview = () => {
      const F = o.from, T = o.to;
      const n = T - F + 1;
      const of = `<p class="rg-of">${L(`${L.count(n, 'page')} للكتاب من ${L.count(N, 'page')} في الملف — الـ٪ هيتحسب منهم`, `${n} of the file's ${N} pages are the book — the % counts these`, `${L.count(n, 'page')} للكتاب من ${L.count(N, 'page')} في الملف — تُحسب النسبة منها`)}</p>`;
      if (!ws0.length) return `${of}<div class="rg-prev"><p>${icon('info')}<span>${L('مفيش خطة أوراد: الصفحات دي بس اللي بتتحسب في الـ٪، والقارئ بيفتح كل الصفحات زي ما هو.', 'No reading plan: only these pages count in the %; the reader still opens every page.', 'لا خطة أوراد: هذه الصفحات وحدها تُحسب في النسبة، ويفتح القارئ كل الصفحات كما هو.')}</span></p></div>`;
      const r = V.rangePlan(b, F, T);
      if (!r) return of;
      const lines = [];
      // the portions that change, in book order
      const old = new Map(ws0.map((w) => [w.id, w]));
      const items = [
        ...r.gone.filter((w) => w.to < F).map((w) => ({ k: w.from, h: row(w, 'gone', L('هيتشال', 'goes', 'سيُحذف')) })),
        ...r.added.map((w) => ({ k: w.from, h: row(w, 'add', `${L('جديد', 'new', 'جديد')} • ${esc(L.dayShort(w.due))}`) })),
        ...r.changed.map((c) => ({ k: c.w.from, h: row(c.w, '', `${L(`كان ${L.num(c.was[0])}–${L.num(c.was[1])}`, `was ${c.was[0]}–${c.was[1]}`, `كان ${L.num(c.was[0])}–${L.num(c.was[1])}`)}${old.get(c.w.id) && old.get(c.w.id).n !== c.w.n ? ` • ${L(`كان الورد ${L.num(old.get(c.w.id).n)}`, `was portion ${old.get(c.w.id).n}`, `كان الورد ${L.num(old.get(c.w.id).n)}`)}` : ''}`) })),
        ...r.gone.filter((w) => w.from > T).map((w) => ({ k: w.from, h: row(w, 'gone', L('هيتشال', 'goes', 'سيُحذف')) })),
      ].sort((x, y) => x.k - y.k);
      const shown = items.length > 7 ? [...items.slice(0, 3), { h: '<li class="gap">⋯</li>' }, ...items.slice(-3)] : items;
      if (shown.length) lines.push(`<ol class="pv-list wp-list rg-list">${shown.map((x) => x.h).join('')}</ol>`);
      else lines.push(`<p>${icon('check')}<span>${L('الأوراد زي ما هي.', 'The portions stay as they are.', 'تبقى الأوراد كما هي.')}</span></p>`);
      const ren = r.out.find((w) => old.get(w.id) && old.get(w.id).n !== w.n);
      if (ren) lines.push(`<p>${icon('list')}<span>${L(`الأوراد بتتعدّ من ١ تاني: الورد ${L.num(old.get(ren.id).n)} بقى الورد ${L.num(ren.n)}.`, `Portions are numbered from 1 again: portion ${old.get(ren.id).n} is now portion ${ren.n}.`, `تُرقَّم الأوراد من ١ من جديد: صار الورد ${L.num(old.get(ren.id).n)} هو الورد ${L.num(ren.n)}.`)}</span></p>`);
      if (r.handed) lines.push(`<p>${icon('calendar')}<span>${L(`الورد ${L.num(r.out[0].n)} بيبدأ ${esc(L.day(r.handed))} وياخد أيام اللي اتشالوا — ومحدش هيتأخر.`, `Portion ${r.out[0].n} starts ${esc(L.day(r.handed))}, taking the days of the ones taken out — nobody falls behind.`, `يبدأ الورد ${L.num(r.out[0].n)} ${esc(L.day(r.handed))} ويأخذ أيام المحذوفة — ولن يتأخر أحد.`)}</span></p>`);
      const e0 = ws0[ws0.length - 1].due, e1 = r.out[r.out.length - 1].due;
      lines.push(`<p class="rg-end">${icon('flag')}<span>${e1 !== e0 ? L(`آخر يوم في الكتاب: <b>${esc(L.day(e1))}</b> (بدل ${esc(L.day(e0))})`, `The book's last day: <b>${esc(L.day(e1))}</b> (was ${esc(L.day(e0))})`, `آخر يوم في الكتاب: <b>${esc(L.day(e1))}</b> (بدل ${esc(L.day(e0))})`) : L(`آخر يوم في الكتاب زي ما هو: <b>${esc(L.day(e1))}</b>`, `The book's last day stays <b>${esc(L.day(e1))}</b>`, `آخر يوم في الكتاب كما هو: <b>${esc(L.day(e1))}</b>`)}</span></p>`);
      // a finished portion that is cut stays done
      const cutDone = r.changed.filter((c) => c.w.to - c.w.from < c.was[1] - c.was[0] && someoneDone(b, c.w));
      if (cutDone.length) lines.push(`<p>${icon('check')}<span>${L(`${cutDone.length > 1 ? `الأوراد ${cutDone.map((c) => L.num(c.w.n)).join('، ')}` : `الورد ${L.num(cutDone[0].w.n)}`} بيفضل ✓ عند اللي خلّصه.`, `${cutDone.length > 1 ? `Portions ${cutDone.map((c) => c.w.n).join(', ')} stay` : `Portion ${cutDone[0].w.n} stays`} ✓ for whoever finished it.`, `${cutDone.length > 1 ? `تبقى الأوراد ${cutDone.map((c) => L.num(c.w.n)).join('، ')}` : `يبقى الورد ${L.num(cutDone[0].w.n)}`} ✓ عند من أنهاه.`)}</span></p>`);
      // reading or marks that fall outside
      const outs = outsiders(b, lo, hi, F, T, r);
      const warn = outs.length
        ? `<p class="rg-warn">${icon('info')}<span><b>${L('قراية برّه الحدود الجديدة', 'Reading outside the new range', 'قراءة خارج الحدود الجديدة')}</b><br>${outs.slice(0, 4).map((x) => `${who(x.u)}: ${[x.read ? L(`قرا ${L.count(x.read, 'page')}`, `read ${x.read} page${x.read > 1 ? 's' : ''}`, `قرأ ${L.count(x.read, 'page')}`) : '', x.done ? L(`خلّص ${x.done > 1 ? L.count(x.done, 'wird') : 'ورد'} هيتشال`, `finished ${x.done} portion${x.done > 1 ? 's' : ''} that go${x.done > 1 ? '' : 'es'}`, `أنهى ${x.done > 1 ? L.count(x.done, 'wird') : 'وردًا'} سيُحذف`) : ''].filter(Boolean).join(L('، و', ', and ', '، و'))}`).join('<br>')}${outs.length > 4 ? `<br>${L(`و${L.num(outs.length - 4)} كمان`, `and ${outs.length - 4} more`, `و${L.num(outs.length - 4)} آخرون`)}` : ''}<br>${L('قرايتهم بتفضل محسوبة (النقط والأيام والسلسلة)، بس مش في الـ٪.', 'Their reading stays counted (points, days, streak), just not in the %.', 'تبقى قراءتهم محسوبة (النقاط والأيام والسلسلة)، لكن ليس في النسبة.')}</span></p>`
        : '';
      return `${of}<div class="rg-prev">${lines.join('')}</div>${warn}`;
    };
    const stepper = (id, label) => `<div class="wp-step"><span>${label}</span><div>
        <button type="button" class="ib round" data-rs="${id}" data-d="-1" aria-label="${L('صفحة أقل', 'One page earlier', 'صفحة أقل')}">−</button>
        <label class="rg-pg"><span aria-hidden="true">${L('ص', 'p.')}</span><input type="number" id="rg-${id}" min="1" max="${N}" value="${o[id]}" aria-label="${label}"></label>
        <button type="button" class="ib round" data-rs="${id}" data-d="1" aria-label="${L('صفحة أكتر', 'One page later', 'صفحة أكثر')}">+</button></div></div>`;
    V.sheet({
      title: L('صفحات الكتاب', "The book's pages", 'صفحات الكتاب'),
      cls: 'rg-sheet',
      html: `<form id="rg-form" class="wp-form">
        <p class="rg-help">${icon('info')}<span>${L('الغلاف والمقدمة والفهرس اللي في الآخر مش من الأوراد', "The cover, the introduction and the contents at the end aren't portions", 'الغلاف والمقدمة والفهرس الذي في الآخر ليست من الأوراد')}</span></p>
        <div class="rg-steps">${stepper('from', L('الكتاب بيبدأ من', 'The book starts on', 'الكتاب يبدأ من'))}${stepper('to', L('بيخلص عند', 'It ends on', 'وينتهي عند'))}</div>
        <div id="rg-body">${preview()}</div>
        <div class="row-btns end"><button class="btn big full">${icon('check')}<span>${L('احفظ', 'Save')}</span></button></div></form>`,
      onMount: (body, api) => {
        const inp = (id) => body.querySelector('#rg-' + id);
        const sync = (keepFocus) => {
          for (const id of ['from', 'to']) {
            const el = inp(id);
            if (keepFocus !== id && +el.value !== o[id]) el.value = o[id];
            const f = id === 'from' ? [o.from - 1, o.to] : [o.from, o.to - 1];
            const g = id === 'from' ? [o.from + 1, o.to] : [o.from, o.to + 1];
            body.querySelector(`[data-rs="${id}"][data-d="-1"]`).disabled = !ok(...f);
            body.querySelector(`[data-rs="${id}"][data-d="1"]`).disabled = !ok(...g);
          }
          body.querySelector('#rg-body').innerHTML = preview();
        };
        sync();
        body.addEventListener('click', (e) => {
          const st = e.target.closest('[data-rs]');
          if (!st) return;
          const id = st.dataset.rs, d = +st.dataset.d;
          const nf = id === 'from' ? o.from + d : o.from, nt = id === 'to' ? o.to + d : o.to;
          if (!ok(nf, nt)) return;
          o.from = nf;
          o.to = nt;
          sync();
        });
        // typing a page: the preview follows while the number makes sense; leaving the box puts a wrong one right
        body.addEventListener('input', (e) => {
          const id = e.target.id === 'rg-from' ? 'from' : e.target.id === 'rg-to' ? 'to' : '';
          if (!id) return;
          const v = Math.round(+e.target.value);
          const nf = id === 'from' ? v : o.from, nt = id === 'to' ? v : o.to;
          if (!v || !ok(nf, nt)) return;
          o.from = nf;
          o.to = nt;
          sync(id);
        });
        body.addEventListener('change', (e) => {
          if (e.target.id === 'rg-from' || e.target.id === 'rg-to') sync();
        });
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          const F = o.from, T = o.to;
          const sp = G.span(b);
          api.close();
          if (sp.set && sp.from === F && sp.to === T) return;
          if (priv) return savePrivate(b, F, T);
          const r = V.rangePlan(b, F, T);
          if (!r) return;
          const what = { k: 'range', from: F, to: T, from0: sp.set ? sp.from : 0, to0: sp.set ? sp.to : 0, gone: r.gone.length, add: r.added.length, cut: r.changed.length };
          const ok2 = await V.savePlan(b, r.out, what, L(`الكتاب بقى من ص ${L.num(F)} لحد ص ${L.num(T)}`, `The book now runs p. ${F}–${T}`, `صار الكتاب من ص ${L.num(F)} إلى ص ${L.num(T)}`));
          if (!ok2) U.toast(L('ماتحفظش. اتأكد من النت وجرّب تاني.', "Didn't save. Check your connection and try again.", 'لم يُحفظ. تأكد من الاتصال وحاول مجددًا.'), 'warn');
        });
      },
    });
  };

  /* A private book: only its range (no plan, no news), with its own «رجّعها». */
  let undoMine = null;
  async function savePrivate(b, F, T) {
    const prev = b.range && typeof b.range === 'object' ? Object.assign({}, b.range) : null;
    try {
      await D.update(D.myBookPath(b.id), { range: { from: F, to: T } });
    } catch (e) {
      return U.toast(L('ماتحفظش. اتأكد من النت وجرّب تاني.', "Didn't save. Check your connection and try again.", 'لم يُحفظ. تأكد من الاتصال وحاول مجددًا.'), 'warn');
    }
    undoMine = { b: b.id, prev, at: Date.now() };
    U.chime('ok');
    U.toast(`${icon('scroll')}<span>${esc(L(`الكتاب بقى من ص ${L.num(F)} لحد ص ${L.num(T)}`, `The book now runs p. ${F}–${T}`, `صار الكتاب من ص ${L.num(F)} إلى ص ${L.num(T)}`))}</span><button type="button" class="lnk undo" data-act="range-undo">${L('رجّعها', 'Undo', 'تراجع')}</button>`, 'undo');
  }
  V.actions['range-undo'] = async () => {
    const u = undoMine;
    undoMine = null;
    if (!u || Date.now() - u.at > 60000) return;
    await D.update(D.myBookPath(u.b), { range: u.prev }).catch(() => {});
    U.toast(L('رجعت زي ما كانت ↩️', 'Back as it was ↩️', 'عادت كما كانت ↩️'));
  };
})();
