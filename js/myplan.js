/* «خطتي»: a daily plan on my own book. Older readers ignore myPlan. Only the input to the
   circle planner lives on the book, so even a long book at one page a day fits the doc.
   The same page ranges always get the same ids, including after a break or on another phone. */
(function () {
  'use strict';
  const A = window.A;
  const { D, G, S, U, V, L } = A;
  const { icon, esc } = U;
  const M = (A.MyPlan = {});
  M.title = () => L('خطتي', 'My plan', 'خطّتي');
  M.books = () => [...S.myBooks.values()].filter((b) => b.myPlan && !V.finishedBefore(b) && G.wirds(b).length);
  const memo = new WeakMap();
  const generate = (b, plan) => {
    const sp = G.span(b);
    const keep = (plan.keep || []).filter((w) => w.from >= sp.from && w.to <= sp.to);
    return V.planPortions(b, { ...plan, to: sp.to, every: 1, mode: 'per' }, keep).out;
  };
  M.wirds = (b) => {
    const member = S.members.get(S.me);
    const old = memo.get(b);
    if (old && old.member === member && old.plan === b.myPlan) return old.ws;
    const ws = generate(b, b.myPlan);
    memo.set(b, { member, plan: b.myPlan, ws });
    return ws;
  };
  M.backup = (b) => {
    const { done, doneA, autoOff } = D.prog(b.id) || {};
    return { myPlan: b.myPlan, planMarks: { done, doneA, autoOff } };
  };
  // Backup files are untrusted. Restore only to a private copy of the same size, only when
  // it has no plan. Rebuild the portion ids and page ranges here, never take keys from the file.
  const validDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s));
  M.imports = (books, target, paper) => {
    const out = [];
    for (const bk of books) {
      if (!bk?.priv || !bk.myPlan) continue;
      const to = target.get(bk.key), b = S.myBooks.get(to);
      if (to ? !b || b.myPlan || b.pages !== bk.pages : !paper.some((x) => x.bk === bk)) continue;
      const { from, per, start, end, keep } = bk.myPlan;
      const page = (n) => Number.isInteger(n) && n > 0 && n <= bk.pages;
      if (!page(from) || !page(per) || !validDate(start) || (end !== '' && !validDate(end)) || !Array.isArray(keep)) continue;
      if (!keep.every((w, i) => w && page(w.from) && page(w.to) && w.from <= w.to && w.to < from && (!i || w.from > keep[i - 1].to) && validDate(w.due))) continue;
      const prefix = keep.map((w, i) => ({ id: 'p' + w.from + '-' + w.to, n: i + 1, from: w.from, to: w.to, start: w.due, due: w.due }));
      out.push({ to, bk, plan: { from, per, start, end, keep: prefix } });
    }
    return out;
  };
  M.restore = async ({ bk, plan }, id) => {
    if (!id || !D.isPrivate(id) || S.myBooks.get(id)?.myPlan || await V.planMoved(id, null)) return;
    const ws = generate(S.myBooks.get(id) || { id, pages: bk.pages }, plan);
    const marks = bk.planMarks || {};
    await D.saveProg(id, (c) => {
      const done = { ...c.done }, doneR = { ...c.doneR }, doneA = { ...c.doneA }, autoOff = { ...c.autoOff };
      const ranges = [];
      for (const w of ws) {
        const k = w.id, t = marks.done?.[k];
        if (done[k] || autoOff[k]) continue;
        if (typeof t === 'string' && t.length <= 30 && Number.isFinite(Date.parse(t))) {
          done[k] = t;
          doneR[k] = [w.from, w.to];
          ranges.push(doneR[k]);
          if (marks.doneA?.[k] === t || marks.doneA?.[k] === 'b' + t) doneA[k] = marks.doneA[k];
        } else if (marks.autoOff?.[k]) autoOff[k] = [w.from, w.to];
      }
      return { done, doneR, doneA, autoOff, doneP: U.rangesAdd((c.doneP || []).concat(ranges), []) };
    });
    await D.update(D.myBookPath(id), { myPlan: plan });
  };
  const rate = (per) => L(`${L.count(per, 'page')} في اليوم`, `${L.count(per, 'page')} a day`, `${L.count(per, 'page')} يوميًا`);
  const summary = (per, day) => `${M.title()}: ${rate(per)} • ${L(`تخلص ${L.dayShort(day)}`, `finish ${L.dayShort(day)}`, `تنتهي ${L.dayShort(day)}`)}`;
  M.summary = (b) => {
    const ws = G.wirds(b);
    return ws.length && b.myPlan ? summary(b.myPlan.per, ws[ws.length - 1].due) : '';
  };
  const portion = (w, n) => L(`ورد ${L.num(w.n)} من ${L.num(n)}`, `Portion ${w.n} of ${n}`, `الورد ${L.num(w.n)} من ${L.num(n)}`) +
    ` • ${L('ص', 'p.', 'ص')} ${L.num(w.from)}${w.to > w.from ? '–' + L.num(w.to) : ''}`;
  const pill = (line, id) => `<button type="button" class="mp-pill" data-act="my-plan" data-b="${esc(id)}">${icon('calendar')}<span>${esc(line)}</span></button>`;
  // the ⋯ sheet's few words for a book with a plan
  M.state = (b) => (b.myPlan && G.wirds(b).length ? L(`${L.num(b.myPlan.per)} ص في اليوم`, `${L.count(b.myPlan.per, 'page')} a day`, `${L.num(b.myPlan.per)} ص يوميًا`) : '');
  M.notebook = (b) => {
    const line = b && b.myPlan && M.summary(b);
    return line ? pill(line, b.id) : '';
  };
  M.doneToday = (b, p = D.prog(b.id)) => {
    const t = U.today(), done = p?.done || {};
    return G.wirds(b).filter((w) => done[w.id] && U.isoKey(done[w.id]) === t && G.autoOf(p, w.id) !== 'b').pop();
  };
  M.card = (b, p) => {
    const ws = G.wirds(b);
    if (!ws.length) return { line: '', actions: '' };
    const t = U.today();
    const cur = G.myCurrent(b);
    const recent = M.doneToday(b, p);
    const complete = !cur || (recent && cur.start > t);
    const w = complete ? recent || ws[ws.length - 1] : cur;
    const late = !complete && !G.awayNow() && G.wirdStatus(b, w) === 'late';
    const grp = late && G.groupCurrent(b);
    const pace = !late ? '' : grp.n > w.n
      ? L(`الخطة في الورد ${L.num(grp.n)}`, `Plan at portion ${grp.n}`, `الخطة في الورد ${L.num(grp.n)}`)
      : L(`ميعاده كان ${L.dayShort(w.due)}`, `Was due ${L.dayShort(w.due)}`, `كان موعده ${L.dayShort(w.due)}`);
    const mark = !complete && D.canWrite() ? `<button class="lnk sm hero-done" data-act="mark-wird" data-b="${esc(b.id)}" data-w="${esc(w.id)}">${icon('check')}${L('خلّصته', 'Mark done', 'أنهيته')}</button>` : '';
    const undo = recent && D.canWrite() ? `<button class="lnk sm mp-undo" data-act="unmark-wird" data-b="${esc(b.id)}" data-w="${esc(recent.id)}">${icon('undo', 'flip-rtl')}${L('رجّعها', 'Undo', 'تراجع')}</button>` : '';
    const check = complete || recent ? `<span class="mp-ok">${icon('check')}${!cur ? L('خلّصت كل الأوراد!', 'All portions done!', 'أنهيت كل الأوراد!') : L(`خلّصت الورد ${L.num(recent.n)}`, `Portion ${recent.n} done`, `أنهيت الورد ${L.num(recent.n)}`)}</span>` : '';
    return {
      line: `<p class="hi-w mp-line">${portion(w, ws.length)}</p>`,
      actions: `<div class="hero-more mp-actions">${mark}${pace ? `<span class="mp-pace">${pace}</span>` : ''}${check}${undo}</div>${pill(M.summary(b), b.id)}`,
    };
  };

  V.actions['my-plan'] = (a) => M.sheet(a.dataset.b);
  M.sheet = (id) => {
    const b = S.myBooks.get(id);
    if (!b || !D.canWrite()) return;
    const sp = G.span(b), today = U.today(), old = b.myPlan;
    const ws = G.wirds(b), p = D.prog(id) || {};
    // Keep the completed beginning when editing. A new plan starts where I read, never at a page only skimmed.
    const first = G.myCurrent(b);
    const keep = first ? ws.slice(0, ws.indexOf(first)) : ws.slice();
    const at = G.openFor(b);
    const next = at.cont ? at.p + (G.readIn(b, p, at.p, at.p, 'all') ? 1 : 0) : sp.from;
    const from = first ? first.from : U.clamp(next, sp.from, sp.to);
    const start = keep.length && keep[keep.length - 1].due >= today ? U.addDays(keep[keep.length - 1].due, 1) : today;
    const min = G.nextOn(start, G.bookOffCfg(b));
    const pages = sp.to - from + 1;
    const presets = V.planPresets(pages).filter((x) => ['khatma30', 'w2', 'p10', 'p20'].includes(x.id));
    const byDate = !!(old && old.end);
    const byPages = L('صفحات في اليوم', 'Pages a day', 'صفحات يوميًا');
    const finish = L('أخلّص يوم', 'Finish by', 'أنتهي يوم');
    const remove = L('شيل الخطة', 'Remove plan', 'أزل الخطة');
    const mode = (k, label, on) => `<label class="sp"><input type="radio" name="mp-mode" value="${k}" ${on ? 'checked' : ''}><span>${label}</span></label>`;
    V.sheet({
      title: V.bookHead(b, `<bdi>${esc(b.title)}</bdi>`, M.title()), cls: 'mp-sheet my-bk',
      html: `<form class="plan-form" id="mp-form">
        <div class="seg pl-mode" role="radiogroup">${mode('per', byPages, !byDate)}${mode('end', finish, byDate)}</div>
        <div class="form pl-one">
          <div><input id="mp-per" type="number" required min="1" max="${b.pages}" value="${old ? old.per : Math.min(10, pages)}" aria-label="${byPages}"></div>
          <div><input id="mp-end" type="date" required min="${min}" value="${byDate && old.end >= min ? old.end : U.addDays(min, 13)}" aria-label="${finish}"></div>
        </div>
        <div class="chips pl-presets"></div>
        <div class="pv" aria-live="polite"></div>
        <div class="row-btns foot"><button class="btn big full" type="submit">${old ? L('احفظ', 'Save', 'احفظ') : L('ابدأ', 'Start', 'ابدأ')}</button></div>
        ${old ? `<button type="button" class="lnk mp-remove">${icon('trash')}${remove}</button>` : ''}
      </form>`,
      onMount(body, api) {
        api.el.setAttribute('aria-label', `${M.title()}: ${b.title}`);
        const form = body.querySelector('form');
        const per = form.querySelector('#mp-per'), end = form.querySelector('#mp-end');
        const chips = form.querySelector('.pl-presets'), go = form.querySelector('[type=submit]');
        const read = () => {
          const mode = form.elements['mp-mode'].value, date = mode === 'end';
          per.disabled = per.closest('.pl-one > div').hidden = date;
          end.disabled = end.closest('.pl-one > div').hidden = !date;
          form.querySelectorAll('.sp').forEach((el) => el.classList.toggle('on', el.querySelector('input').checked));
          const st = { start, from, to: sp.to, every: 1, mode, per: +per.value, end: end.value };
          chips.innerHTML = presets.map((x) => {
            const preset = x.apply({ start: min });
            if (preset.mode !== mode || (!date && (x.id === 'p20' ? pages < 20 : pages < 10))) return '';
            const on = preset[mode] === st[mode];
            return `<button type="button" class="chip${on ? ' on' : ''}" data-preset="${x.id}" aria-pressed="${on}">${x.t}</button>`;
          }).join('');
          const ok = date ? !!end.value && end.value >= min : Number.isInteger(st.per) && st.per > 0 && st.per <= b.pages;
          const plan = ok && V.planPortions(b, st, keep);
          go.disabled = !ok || keep.length === ws.length && !!old;
          form.querySelector('.pv').innerHTML = plan ? V.planPreview(plan.out, keep.length, true) : '';
          return ok && { start, from, per: plan.per, end: date ? end.value : '', keep };
        };
        let saving = false;
        const save = async (plan) => {
          if (saving || !S.myBooks.has(id)) return;
          saving = true;
          try {
            if (await V.planMoved(id, old)) return api.close();
            await D.update(D.myBookPath(id), { myPlan: plan });
            api.close();
            U.chime('ok');
          } catch (e) { D.notSaved(e); }
          finally { saving = false; }
        };
        form.addEventListener('input', read);
        form.addEventListener('change', read);
        form.addEventListener('click', (e) => {
          if (e.target.closest('.mp-remove')) return save(null);
          const btn = e.target.closest('[data-preset]');
          if (!btn) return;
          const st = presets.find((x) => x.id === btn.dataset.preset).apply({ start: min });
          if (st.mode === 'end') end.value = st.end;
          else per.value = st.per;
          read();
        });
        form.addEventListener('submit', (e) => {
          e.preventDefault();
          const plan = read();
          if (plan && !go.disabled) save(plan);
        });
        read();
      },
    });
  };
})();
