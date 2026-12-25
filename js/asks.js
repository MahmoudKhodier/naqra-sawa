/* Requests from members to the admins (notes63 B2) and «الورد تقيل؟», the anonymous pace pulse.
   - col `asks`, one doc per request: {k, b?, w?, d?, p?, r?, nid?, note?, by, at, st: 'open' | 'yes' | 'no' | 'gone',
     ans?: {by, at, why?}}. Guard `20261212010000_asks.sql`: asked in my own name and open; one open request per
     member, kind and book; I may change my own `note` or withdraw (st 'gone'); only who may grant it answers.
     k: 'off' a day off on d (b = that book only, no b = every book: owner and admins answer);
        'more' a day more for portion w of b, 'heavy' portion w of b is heavy, 'page' page p of b has a problem (r):
        b's planners answer (V.canPlan: owner, admins, its adder); 'pin' note nid on top of the news (owner, admins).
   - Asked from: a member's read-only days-off sheet, a tap on a plan calendar day, a non-planner's portion sheet,
     V.noRole's toast about a plan tool, the reader's ⋯ (a page), a note's ⋯ (a pin).
   - «الجديد ليك»: who may answer sees «طلب من ⁨سارة⁩: …» with «وافق» and «مش دلوقتي» (an optional reason); the
     requester sees the answer. «وافق» opens the existing tool, prefilled (Off.ask / «أيام الإجازة», «يوم زيادة ليه»,
     «صفحاته», V.pinMenu); once that is saved the request becomes st 'yes'. A page report's «اتصلّحت» is the answer.
   - pace_votes (a table of its own, never docs): my own row per book and week (U.weekStart); pace_tally gives a
     planner the counts of the newest week answered, from 2 answers on, never who. Older apps never read either. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;
  const Ak = (A.Asks = {});
  const bdi = (t) => `⁨${esc(t)}⁩`; // a title or a name inside an Arabic sentence (FSI … PDI)
  const KINDS = ['off', 'more', 'heavy', 'page', 'pin'];
  const REASONS = () => [
    ['miss', L('ناقصة', 'Missing', 'ناقصة')],
    ['blur', L('مش واضحة', 'Blurry', 'غير واضحة')],
    ['flip', L('مقلوبة', 'Upside down', 'مقلوبة')],
    ['other', L('غير كده', 'Something else', 'غير ذلك')],
  ];
  const reasonText = (r) => (REASONS().find((x) => x[0] === r) || [, ''])[1];

  /* ---------- reading the docs ---------- */
  const all = () => [...((S.asks && S.asks.values()) || [])].filter((a) => a && KINDS.includes(a.k) && a.by && a.at);
  const bookOf = (a) => (a && a.b ? S.books.get(a.b) || null : null);
  const wirdOf = (a) => {
    const b = bookOf(a);
    return b && a.w ? G.wirds(b).find((w) => w.id === a.w) || null : null;
  };
  // a request that still means something: its book (and portion, note) still there
  const alive = (a) => {
    if (a.k === 'off') return !a.b || !!bookOf(a);
    if (a.k === 'pin') return !!a.nid && S.notes.has(a.nid) && S.books.has(S.notes.get(a.nid).b); // notes67 r2: a removed book's note too
    if (!bookOf(a) || D.isPrivate(a.b)) return false;
    return a.k === 'page' || !!wirdOf(a);
  };
  const isOpen = (a) => (a.st || 'open') === 'open';
  const admin = () => !!(S.isOwner || S.canEdit);
  /* Who may answer it (the server's ask_can_answer): the owner and admins; a book's adder its portion and page requests. */
  Ak.canAnswer = (a) => {
    if (!a || !D.canWrite()) return false;
    if (admin()) return true;
    const b = bookOf(a);
    return ['more', 'heavy', 'page'].includes(a.k) && !!b && b.addedBy === S.me;
  };
  // my open request of this kind about this book (one at a time, as the server keeps it); one whose note or portion
  // is gone no longer counts, here or on the server (notes67 bug climb r3)
  Ak.mine = (k, b) => all().find((a) => a.by === S.me && a.k === k && (a.b || '') === (b || '') && isOpen(a) && alive(a)) || null;
  // may I ask this at all: a member who can write, about a circle book (never a private one)
  const canAsk = (b) => D.canWrite() && !!S.me && (!b || (S.books.has(b) && !D.isPrivate(b)));
  Ak.canAskOff = (b) => canAsk(b && b.id) && !(A.Off && (b ? A.Off.canBook(b) : admin()));
  Ak.canAskPlan = (b) => !!b && canAsk(b.id) && !V.canPlan(b) && G.reads(b);
  Ak.canAskPage = (b) => !!b && canAsk(b.id) && b.addedBy !== S.me;
  Ak.canAskPin = (n) => !!n && !n.priv && !n.my && S.notes.has(n.id) && canAsk(n.b) && !(V.canPin && V.canPin());

  /* ---------- the words ---------- */
  const dayName = (d) => L.day(d);
  // what was asked, as the end of a sentence («يوم إجازة الخميس ١٨ ديسمبر في «…»»)
  Ak.what = (a, titleHtml) => {
    const b = bookOf(a);
    const t = titleHtml != null ? titleHtml : b ? `«${bdi(b.title || '')}»` : '';
    const w = wirdOf(a);
    switch (a.k) {
      case 'off':
        return b
          ? L(`يوم إجازة ${esc(dayName(a.d))} في ${t}`, `a day off on ${esc(dayName(a.d))} in ${t}`, `يوم إجازة ${esc(dayName(a.d))} في ${t}`)
          : L(`يوم إجازة ${esc(dayName(a.d))} للكتب كلها`, `a day off on ${esc(dayName(a.d))} for every book`, `يوم إجازة ${esc(dayName(a.d))} لكل الكتب`);
      case 'more':
        return L(`يوم زيادة للورد ${L.num(w ? w.n : '')} في ${t}`, `a day more for portion ${w ? w.n : ''} in ${t}`, `يوم زيادة للورد ${L.num(w ? w.n : '')} في ${t}`);
      case 'heavy': // B12-1: asked as «اطلب ورد أقصر», so the line says what was asked
        return L(`تقصير الورد ${L.num(w ? w.n : '')} في ${t}`, `a shorter portion ${w ? w.n : ''} in ${t}`, `تقصير الورد ${L.num(w ? w.n : '')} في ${t}`);
      case 'page':
        return L(`ص ${L.num(a.p)} في ${t} فيها مشكلة: ${esc(reasonText(a.r))}`, `p. ${a.p} in ${t} has a problem: ${esc(reasonText(a.r))}`, `ص ${L.num(a.p)} في ${t} فيها مشكلة: ${esc(reasonText(a.r))}`);
      case 'pin':
        return L('تثبيت ملاحظة', 'pinning a note', 'تثبيت ملاحظة'); // B12-2: the note's words follow in quotes
    }
    return '';
  };
  const noteText = (a) => {
    if (a.k !== 'pin') return a.note || '';
    const n = S.notes.get(a.nid);
    const q = n ? (V.isSpoiler && V.isSpoiler(n) ? `🔒 ${L('من غير حرق', 'no spoilers', 'بلا حرق')}` : String(n.text || '').trim()) : '';
    return [q && `«${q}»`, a.note].filter(Boolean).join(' — ');
  };

  /* ---------- «الجديد ليك» ---------- */
  Ak.inboxItems = () => {
    const me = S.me;
    const out = [];
    if (!me) return out;
    for (const a of all()) {
      if (!alive(a) || !S.members.has(a.by)) continue;
      const book = bookOf(a);
      const base = { b: a.b, book, a, nid: a.k === 'pin' ? a.nid : undefined };
      if (a.by !== me && a.st !== 'gone' && Ak.canAnswer(a)) out.push(Object.assign({ t: a.at, kind: 'ask', waiting: isOpen(a), who: a.by, text: noteText(a) }, base));
      else if (a.by === me && (a.st === 'yes' || a.st === 'no') && a.ans && a.ans.by && a.ans.by !== me && a.ans.at)
        out.push(Object.assign({ t: a.ans.at, kind: 'askans', who: a.ans.by, text: a.st === 'no' ? (a.ans.why || '') : '' }, base));
    }
    return out;
  };
  Ak.inboxLine = (x, who, title) => {
    const a = x.a;
    const what = Ak.what(a, title || undefined);
    if (x.kind === 'ask') {
      const st = a.st === 'yes' ? ` <span class="ask-st yes">${a.k === 'page' ? L('اتصلّحت ✓', 'Fixed ✓', 'أُصلحت ✓') : L('اتوافق عليه ✓', 'Granted ✓', 'تمت الموافقة ✓')}</span>` : a.st === 'no' ? ` <span class="ask-st no">${L('مش دلوقتي', 'Not now', 'ليس الآن')}</span>` : '';
      return L(`طلب من ${who}: ${what}`, `A request from ${who}: ${what}`, `طلب من ${who}: ${what}`) + st;
    }
    if (a.st === 'yes')
      return a.k === 'page'
        ? L(`${who}: ص ${L.num(a.p)} في ${title} اتصلّحت ✓`, `${who}: p. ${a.p} in ${title} is fixed ✓`, `${who}: أُصلحت ص ${L.num(a.p)} في ${title} ✓`)
        : L(`موافقة من ${who} على طلبك: ${what} ✓`, `${who} granted your request: ${what} ✓`, `موافقة من ${who} على طلبك: ${what} ✓`);
    return L(`رد من ${who} على طلبك (${what}): مش دلوقتي`, `${who} on your request (${what}): not now`, `رد من ${who} على طلبك (${what}): ليس الآن`);
  };
  // the buttons under an open request's line, for who may answer it
  Ak.inboxActs = (x) => {
    if (x.kind !== 'ask' || !isOpen(x.a)) return '';
    const id = esc(x.a.id);
    const yes = x.a.k === 'page' ? L('اتصلّحت', 'Fixed', 'أُصلحت') : L('وافق', 'Grant', 'وافق');
    return `<div class="ask-acts"><button type="button" class="btn sm jade" data-ask-yes="${id}">${icon('check')}${yes}</button><button type="button" class="btn ghost sm" data-ask-no="${id}">${L('مش دلوقتي', 'Not now', 'ليس الآن')}</button></div>`;
  };
  // a tap on the line itself: where the request is about
  Ak.tap = (x) => {
    const a = x.a;
    if (a.k === 'pin' && S.notes.has(a.nid)) {
      // «من غير حرق»: a note past my reach stays shut here as in the news (notes67)
      if (V.isSpoiler && V.isSpoiler(S.notes.get(a.nid))) return U.toast(L('الملاحظة دي بعد ما وصلتله — من غير حرق 🔒', 'That note is past where you are — no spoilers 🔒', 'هذه الملاحظة بعد موضعك — بلا حرق 🔒'));
      return V.openNote(a.nid);
    }
    if (a.k === 'page' && S.books.has(a.b)) return A.R.open(a.b, { page: +a.p });
    if ((a.k === 'more' || a.k === 'heavy') && S.books.has(a.b)) return V.go('book-' + a.b, { tab: 'plan' });
    if (a.k === 'off') return a.b && S.books.has(a.b) ? V.go('book-' + a.b, { tab: 'plan' }) : V.offSheet();
    V.go('home');
  };
  // «وافق» / «مش دلوقتي» from the inbox (the sheet closes first: the tool opens on its own)
  Ak.inboxClick = (el, api) => {
    const id = el.dataset.askYes || el.dataset.askNo;
    const a = S.asks && S.asks.get(id);
    if (!a) return;
    if (el.dataset.askNo) return Ak.no(a);
    api.close();
    Ak.yes(a);
  };

  /* ---------- answering ---------- */
  const answer = (a, st, why) =>
    D.update('asks/' + a.id, { st, ans: Object.assign({ by: S.me, at: U.nowIso() }, why ? { why } : {}) });
  // «وافق»: the tool, prefilled; the request turns «yes» once the tool has saved (pending + the hooks below)
  let pending = null; // {id, k, b, d, nid, until}
  const PENDING_MS = 15 * 60e3;
  const done = (a) =>
    answer(a, 'yes').then(
      // B12-12b: no gendered «طلبه»; shorter
      () => U.toast(`${icon('check')}<span>${L(`اتبعت الرد لـ${bdi(D.name(a.by))}`, `Reply sent to ${bdi(D.name(a.by))}`, `أُرسل الرد إلى ${bdi(D.name(a.by))}`)}</span>`),
      (e) => D.notSaved(e),
    );
  Ak.yes = (a) => {
    if (!a || !isOpen(a)) return;
    if (!Ak.canAnswer(a)) return V.noRole();
    const until = Date.now() + PENDING_MS;
    pending = a.k === 'off' || a.k === 'pin' ? { id: a.id, k: a.k, b: a.b, d: a.d, nid: a.nid, until } : null;
    const b = bookOf(a);
    if (a.k === 'page') return done(a);
    if (a.k === 'pin') {
      const n = S.notes.get(a.nid);
      if (!n) return;
      if (V.pinOf && V.pinOf(n.id)) return (pending = null), done(a); // pinned already
      return V.pinMenu(n);
    }
    if (a.k === 'off') {
      const cfg = b ? G.bookOffCfg(b) : G.offCfg();
      if (G.isOff(a.d, cfg)) return (pending = null), done(a); // a day off already
      if (a.d < A.Off.pastFrom()) {
        pending = null;
        return U.toast(L('اليوم ده فات من أكتر من أسبوع', 'That day is more than a week ago', 'مضى هذا اليوم منذ أكثر من أسبوع'), 'warn');
      }
      if (b) return A.Off.ask(b, a.d, { who: 'book' });
      // every book: the circle's «أيام الإجازة» with that date in its box (the admin taps «ضيف»)
      V.offSheet();
      const top = V.sheets[V.sheets.length - 1];
      const box = top && top.body && top.body.querySelector('#off-date');
      if (box) {
        box.value = a.d;
        box.classList.add('ask-lit');
        box.focus({ preventScroll: true });
      }
      return;
    }
    const w = wirdOf(a);
    if (!b || !w) return;
    const ds = { dataset: { b: b.id, w: w.id } };
    // Only this tool can grant the request. Closing it leaves nothing for a later plan edit to pick up.
    const onSaved = () => {
      const current = S.asks.get(a.id);
      if (current && isOpen(current) && Date.now() < until) done(current);
    };
    if (a.k === 'more') return V.actions['wird-extend'](ds).then((saved) => saved && onSaved());
    return V.wirdPages(b, G.wirds(b).findIndex((x) => x.id === w.id), { onSaved });
  };
  // a day off or a pin: seen when the data comes back with it
  const watch = () => {
    const p = pending;
    if (!p) return;
    if (Date.now() > p.until) return (pending = null);
    const a = S.asks && S.asks.get(p.id);
    if (!a || !isOpen(a)) return (pending = null);
    let ok = false;
    if (p.k === 'off') {
      const b = p.b ? S.books.get(p.b) : null;
      ok = !!p.d && G.isOff(p.d, b ? G.bookOffCfg(b) : G.offCfg());
    } else if (p.k === 'pin') ok = !!(V.pinOf && V.pinOf(p.nid));
    if (!ok) return;
    pending = null;
    done(a);
  };
  D.onChange(watch);
  // «مش دلوقتي»: an optional reason
  Ak.no = (a) => {
    if (!a || !Ak.canAnswer(a)) return V.noRole();
    V.sheet({
      title: L('مش دلوقتي', 'Not now', 'ليس الآن'),
      cls: 'ask-s',
      html: `<form class="ask-f" data-ask-noform>
        <p class="lead">${L(`طلب من ${bdi(D.name(a.by))}: ${Ak.what(a)}`, `A request from ${bdi(D.name(a.by))}: ${Ak.what(a)}`, `طلب من ${bdi(D.name(a.by))}: ${Ak.what(a)}`)}</p>
        ${/* B12-12b: the label is the placeholder (one line less), as in the request sheet */ ''}<textarea id="ask-why" rows="2" dir="auto" maxlength="300" aria-label="${L('السبب (لو حابب)', 'Why (optional)', 'السبب (اختياري)')}" placeholder="${L('السبب (لو حابب): نشوف الأسبوع الجاي…', 'Why (optional): let’s see next week…', 'السبب (اختياري): نرى الأسبوع القادم…')}"></textarea>
        <div class="row-btns foot"><button class="btn">${icon('send', 'flip-rtl')}${L('ابعت الرد', 'Send the answer', 'أرسل الرد')}</button></div>
      </form>`,
      onMount: (body, api) =>
        body.addEventListener('submit', (e) => {
          e.preventDefault();
          const why = body.querySelector('#ask-why').value.trim().slice(0, 300);
          api.close();
          answer(a, 'no', why).then(() => U.toast(L('اتبعت الرد', 'Answer sent', 'أُرسل الرد')), (err) => D.notSaved(err));
        }),
    });
  };

  /* ---------- asking ---------- */
  const TITLES = {
    off: () => `🌴 ${L('اطلب يوم إجازة', 'Ask for a day off', 'اطلب يوم إجازة')}`,
    more: () => `${icon('calendar')} ${L('اطلب يوم زيادة', 'Ask for a day more', 'اطلب يوم زيادة')}`,
    heavy: () => `${icon('layers')} ${L('اطلب ورد أقصر', 'Ask for a shorter portion', 'اطلب وردًا أقصر')}`,
    page: () => `${icon('flag')} ${L('الصفحة دي فيها مشكلة', 'Something’s wrong with this page', 'في هذه الصفحة مشكلة')}`,
    pin: () => `${icon('tack')} ${L('اطلب تثبيتها', 'Ask to pin it', 'اطلب تثبيتها')}`,
  };
  // who the request goes to, one short line over the send button (B12-1: no «الطلب», no «(ضاف الكتاب)»)
  const toWhom = (k, b) =>
    k === 'off' || k === 'pin'
      ? L('بيروح لصاحب الحلقة والمشرفين', 'Goes to the owner and admins', 'يذهب إلى صاحب الحلقة والمشرفين')
      : b && b.addedBy && S.members.has(b.addedBy) && b.addedBy !== S.me
        ? L(`بيروح لـ${bdi(D.name(b.addedBy))} والمشرفين`, `Goes to ${bdi(D.name(b.addedBy))} and the admins`, `يذهب إلى ${bdi(D.name(b.addedBy))} والمشرفين`)
        : L('بيروح للمشرفين', 'Goes to the admins', 'يذهب إلى المشرفين');
  const pill = (attr, on, t) => `<button type="button" class="off-d${on ? ' on' : ''}" ${attr} aria-pressed="${on}">${t}</button>`;
  const noteLb = (k) => (k === 'page' ? L('كلمة توضّح (لو حابب)', 'A word more (optional)', 'كلمة توضيح (اختياري)') : L('كلمة للمشرف (لو حابب)', 'A word for them (optional)', 'كلمة للمشرف (اختياري)'));
  /* One sheet for every kind. ctx: {b (book id), w, d, p, nid}. With an open request of mine of that kind and book, it
     shows it: my note can change, or I take it back. */
  Ak.sheet = (k, ctx = {}) => {
    if (!KINDS.includes(k) || !D.canWrite()) return;
    const n = k === 'pin' ? S.notes.get(ctx.nid) : null;
    const bid = k === 'pin' ? n && n.b : ctx.b;
    const b = bid ? S.books.get(bid) : null;
    if (k !== 'off' && k !== 'pin' && !b) return;
    if (k === 'pin' && !n) return;
    const today = U.today();
    const o = { d: ctx.d && ctx.d >= today ? ctx.d : U.addDays(today, 1), who: b ? 'book' : 'all', p: +ctx.p || 1, r: 'miss' };
    const w = b && ctx.w ? G.wirds(b).find((x) => x.id === ctx.w) : null;
    const keyB = () => (k === 'off' ? (o.who === 'book' && b ? b.id : '') : bid || '');
    const head = () => {
      if (k === 'off') return b ? L(`من خطة ${bdi(b.title || '')}`, `From the plan of ${bdi(b.title || '')}`, `من خطة ${bdi(b.title || '')}`) : '';
      if (k === 'more' || k === 'heavy') return w ? L(`الورد ${L.num(w.n)} في ${bdi(b.title || '')} (ص ${L.num(w.from)}–${L.num(w.to)})`, `Portion ${w.n} of ${bdi(b.title || '')} (p. ${w.from}–${w.to})`, `الورد ${L.num(w.n)} في ${bdi(b.title || '')} (ص ${L.num(w.from)}–${L.num(w.to)})`) : '';
      if (k === 'page') return L(`في «${bdi(b.title || '')}»`, `In «${bdi(b.title || '')}»`, `في «${bdi(b.title || '')}»`);
      return n && n.text ? `<q class="ask-q" dir="auto">${esc(String(n.text).slice(0, 200))}</q>` : '';
    };
    const fields = () => {
      if (k === 'off')
        return `<h4>${icon('calendar')}${L('أنهي يوم؟', 'Which day?', 'أي يوم؟')}</h4>
          <input type="date" id="ask-d" min="${today}" value="${o.d}" required>
          ${b ? `<h4>${icon('book')}${L('لأنهي كتب؟', 'For which books?', 'لأي الكتب؟')}</h4>
          <div class="off-pick" role="group">${pill('data-who="book"', o.who === 'book', L('الكتاب ده بس', 'This book only', 'هذا الكتاب فقط'))}${pill('data-who="all"', o.who === 'all', L('الكتب كلها', 'All books', 'كل الكتب'))}</div>` : ''}`;
      if (k === 'page')
        return `<h4>${icon('file')}${L('أنهي صفحة؟', 'Which page?', 'أي صفحة؟')}</h4>
          <input type="number" id="ask-p" inputmode="numeric" min="1" max="${+b.pages || 100000}" value="${o.p}" required>
          <h4>${icon('flag')}${L('مالها؟', 'What’s wrong?', 'ما مشكلتها؟')}</h4>
          <div class="off-pick ask-rs" role="group">${REASONS().map(([r, t]) => pill(`data-r="${r}"`, o.r === r, t)).join('')}</div>`;
      return '';
    };
    const form = () => `<form class="ask-f" data-ask-form>
        ${head() ? `<p class="lead">${head()}</p>` : ''}
        ${fields()}
        ${/* B12-1: the note's label is its placeholder (one line less) */ ''}<textarea id="ask-note" rows="2" dir="auto" maxlength="300" aria-label="${noteLb(k)}" placeholder="${noteLb(k)}"></textarea>
        <p class="muted sm ask-to">${icon('send', 'flip-rtl')}<span>${toWhom(k, b)}</span></p>
        <div class="row-btns foot"><button class="btn">${icon('send', 'flip-rtl')}${L('ابعت الطلب', 'Send the request', 'أرسل الطلب')}</button></div>
      </form>`;
    // my open request: what I asked, my note (it can change) and «اسحب الطلب»
    const status = (a) => `<form class="ask-f ask-mine" data-ask-edit="${esc(a.id)}">
        <p class="lead">${L(`طلبت ${Ak.what(a)}`, `You asked for ${Ak.what(a)}`, `طلبت ${Ak.what(a)}`)}</p>
        <p class="ask-wait">${icon('clock')}<span>${L(`طلبته ${L.ago(a.at)} • مستني الرد`, `Asked ${L.ago(a.at)} • waiting for an answer`, `طلبته ${L.ago(a.at)} • في انتظار الرد`)}</span></p>
        <textarea id="ask-note" rows="2" dir="auto" maxlength="300" aria-label="${L('كلمتك', 'Your note', 'كلمتك')}" placeholder="${L('كلمتك (لو حابب)', 'Your note (optional)', 'كلمتك (اختياري)')}">${esc(a.note || '')}</textarea>
        <div class="row-btns two foot"><button type="button" class="btn ghost" data-ask-gone>${icon('close')}${L('اسحب الطلب', 'Take it back', 'اسحب الطلب')}</button><button class="btn">${icon('check')}${L('احفظ', 'Save', 'احفظ')}</button></div>
      </form>`;
    const draw = () => {
      const mine = Ak.mine(k, keyB());
      return mine ? status(mine) : form();
    };
    V.sheet({
      title: TITLES[k](),
      cls: 'ask-s',
      html: draw(),
      onMount: (body, api) => {
        const redraw = () => {
          const note = body.querySelector('#ask-note');
          const keep = note && !body.querySelector('[data-ask-edit]') ? note.value : null;
          const dv = body.querySelector('#ask-d');
          if (dv && dv.value) o.d = dv.value;
          const pv = body.querySelector('#ask-p');
          if (pv && +pv.value) o.p = +pv.value;
          body.innerHTML = draw();
          V.arFields(body); // the number and date boxes in the app's digits again
          const n2 = body.querySelector('#ask-note');
          if (keep != null && n2 && !body.querySelector('[data-ask-edit]')) n2.value = keep;
        };
        body.addEventListener('click', (e) => {
          const pk = e.target.closest('[data-who], [data-r]');
          if (pk) {
            if (pk.dataset.who) o.who = pk.dataset.who;
            if (pk.dataset.r) o.r = pk.dataset.r;
            return redraw();
          }
          if (e.target.closest('[data-ask-gone]')) {
            const f = body.querySelector('[data-ask-edit]');
            const a = f && S.asks.get(f.dataset.askEdit);
            if (!a) return;
            api.close();
            D.update('asks/' + a.id, { st: 'gone' }).then(() => U.toast(L('اتسحب الطلب', 'Request taken back', 'سُحب الطلب')), (err) => D.notSaved(err));
          }
        });
        body.addEventListener('submit', (e) => {
          e.preventDefault();
          const note = body.querySelector('#ask-note').value.trim().slice(0, 300);
          const ed = body.querySelector('[data-ask-edit]');
          if (ed) {
            const a = S.asks.get(ed.dataset.askEdit);
            api.close();
            if (a && (a.note || '') !== note) D.update('asks/' + a.id, { note }).then(() => U.toast(L('اتحفظ ✓', 'Saved ✓', 'حُفظ ✓')), (err) => D.notSaved(err));
            return;
          }
          const doc = { k, by: S.me, at: U.nowIso(), st: 'open' };
          if (k === 'off') {
            const d = body.querySelector('#ask-d').value;
            if (!d || d < today) return U.toast(L('اختار يوم جاي', 'Pick a day to come', 'اختر يومًا قادمًا'), 'warn');
            doc.d = d;
            if (o.who === 'book' && b) doc.b = b.id;
          } else if (k === 'page') {
            const p = Math.round(+body.querySelector('#ask-p').value);
            if (!(p >= 1) || (+b.pages && p > +b.pages)) return U.toast(L('رقم الصفحة مش مظبوط', 'That page number isn’t right', 'رقم الصفحة غير صحيح'), 'warn');
            Object.assign(doc, { b: b.id, p, r: o.r });
          } else if (k === 'pin') Object.assign(doc, { nid: n.id }, n.b && S.books.has(n.b) ? { b: n.b } : {});
          else Object.assign(doc, { b: b.id, w: w ? w.id : ctx.w });
          if (note) doc.note = note;
          if (Ak.mine(k, doc.b || '')) return redraw(); // asked meanwhile (another device)
          const send = body.querySelector('[data-ask-form] .foot button');
          if (send.disabled) return;
          send.disabled = true;
          D.set('asks/' + D.newId(), doc).then(
            () => {
              api.close();
              U.toast(`${icon('send', 'flip-rtl')}<span>${L('اتبعت الطلب ✓', 'Request sent ✓', 'أُرسل الطلب ✓')}</span>`);
            },
            (err) => {
              send.disabled = false;
              D.notSaved(err);
            },
          );
        });
      },
    });
  };
  V.actions['ask-new'] = (a) => (A.Use && A.Use.hit('ask.new'), Ak.sheet(a.dataset.k, { b: a.dataset.b, w: a.dataset.w, d: a.dataset.d, p: a.dataset.p, nid: a.dataset.nid }));
  // what a waiting button says it asked (two of them side by side must not read alike)
  const ASKED = {
    off: () => L('طلبت إجازة', 'Day off asked', 'طلبت إجازة'),
    more: () => L('طلبت يوم زيادة', 'Day more asked', 'طلبت يومًا إضافيًا'),
    heavy: () => L('طلبت ورد أقصر', 'Shorter asked', 'طلبت وردًا أقصر'),
  };
  // a button that asks (or, with my request open, says so and opens it). B12-1: waiting = the clock and the gold tint;
  // «مستني الرد» is said in its label for a screen reader and in the sheet it opens
  Ak.btn = (k, ctx, label, cls = 'btn ghost sm') => {
    const mine = Ak.mine(k, ctx.b || '');
    const attrs = Object.entries(ctx).filter(([, v]) => v != null && v !== '').map(([n, v]) => ` data-${n}="${esc(String(v))}"`).join('');
    const what = (ASKED[k] || (() => L('طلبت', 'Asked', 'طلبت')))();
    const asked = `${icon('clock')}${what}`;
    const aria = mine ? ` aria-label="${esc(`${what} • ${L('مستني الرد', 'waiting', 'في انتظار الرد')}`)}"` : '';
    return `<button type="button" class="${cls} ask-btn${mine ? ' asked' : ''}" data-act="ask-new" data-k="${k}"${attrs}${aria} data-close>${mine ? asked : label}</button>`;
  };
  // the read-only «أيام الإجازة» sheet (offdays.js): a member asks for one
  Ak.offBtn = () => (Ak.canAskOff(null) ? `<div class="ask-row">${Ak.btn('off', {}, `${icon('calendar')}${L('اطلب يوم إجازة', 'Ask for a day off', 'اطلب يوم إجازة')}`)}</div>` : '');
  // V.noRole's «اطلب» (a plan or day-off tool): the matching request
  Ak.roleBtn = (ask) => {
    if (!ask || !ask.k || !D.canWrite()) return '';
    const b = ask.b ? S.books.get(ask.b) : null;
    if (ask.k === 'off' ? !Ak.canAskOff(b) : !Ak.canAskPlan(b)) return '';
    return `<button type="button" class="lnk undo" data-act="ask-new" data-k="${esc(ask.k)}"${ask.b ? ` data-b="${esc(ask.b)}"` : ''}${ask.w ? ` data-w="${esc(ask.w)}"` : ''}${ask.d ? ` data-d="${esc(ask.d)}"` : ''}>${L('اطلب', 'Ask', 'اطلب')}</button>`;
  };

  /* ---------- «الورد تقيل؟» (pace_votes) ---------- */
  const cid = () => (A.CIRCLE && A.CIRCLE.id) || (A.P && A.P.circle && A.P.circle() && A.P.circle().id) || '';
  const sb = () => (A.P && A.P.sb ? A.P.sb() : null);
  const voteKey = (b, wk) => `pace:${cid()}:${S.me}:${b}:${wk}`;
  const myVote = (b, wk) => +U.store.get(voteKey(b, wk), 0) || 0;
  // a book I read whose plan started a week ago or more, not finished
  Ak.paceOn = (b) => {
    if (!b || D.isPrivate(b.id) || !D.canWrite() || !G.reads(b) || (b.status || 'reading') === 'done') return false;
    const ws = G.wirds(b);
    return !!ws.length && ws[0].start <= U.addDays(U.today(), -7) && ws[ws.length - 1].due >= U.weekStart();
  };
  const VOTES = () => [
    [1, L('خفيف', 'Light', 'خفيف')],
    [2, L('مناسب', 'Just right', 'مناسب')],
    [3, L('تقيل', 'Heavy', 'ثقيل')], // B12-3: the heading asks; the answer is one word
  ];
  const tallies = new Map(); // book → {at, t} (the planner's last answer from pace_tally)
  Ak.paceRow = (b) => {
    if (!Ak.paceOn(b)) return '';
    const wk = U.weekStart();
    const v = myVote(b.id, wk);
    const plan = V.canPlan(b);
    return `<div class="pace" data-pace="${esc(b.id)}">
      <div class="pace-h"><b>${L('الورد تقيل؟', 'Is the portion heavy?', 'هل الورد ثقيل؟')}</b><small>${icon('lock')}${L('من غير اسمك', 'Nameless', 'دون اسمك')}</small></div>
      <div class="off-pick pace-v" role="group">${VOTES().map(([n, t]) => `<button type="button" class="off-d${v === n ? ' on' : ''}" data-pace-v="${n}" aria-pressed="${v === n}">${t}</button>`).join('')}</div>
      ${plan ? `<p class="pace-t" data-pace-t hidden></p>` : ''}
    </div>`;
  };
  const tallyText = (t) => {
    if (!t || !(t.n >= 2)) return '';
    const parts = [];
    // B12-3: the counts in the answers' own words («٢ تقيل · ١ مناسب»); this week needs no name, last week says so
    if (t.heavy) parts.push(L(`${L.num(t.heavy)} تقيل`, `${t.heavy} heavy`, `${L.num(t.heavy)} ثقيل`));
    if (t.ok) parts.push(L(`${L.num(t.ok)} مناسب`, `${t.ok} just right`, `${L.num(t.ok)} مناسب`));
    if (t.light) parts.push(L(`${L.num(t.light)} خفيف`, `${t.light} light`, `${L.num(t.light)} خفيف`));
    const when = t.wk === U.weekStart() ? '' : `<b>${L('الأسبوع اللي فات:', 'Last week:', 'الأسبوع الماضي:')}</b> `;
    return `${icon('chart')}<span>${when}${parts.join(' · ')}</span>`;
  };
  // the planner's tally line, filled when the server answers (hidden while fewer than 2 answered)
  Ak.paceTally = async (root, b) => {
    const el = root && root.querySelector('[data-pace-t]');
    const c = sb();
    if (!el || !c || !V.canPlan(b)) return;
    const show = (t) => {
      const h = tallyText(t);
      el.innerHTML = h;
      el.hidden = !h;
    };
    const old = tallies.get(b.id);
    if (old) show(old.t);
    try {
      const { data, error } = await c.rpc('pace_tally', { p_circle: cid(), p_book: b.id });
      if (error) return;
      tallies.set(b.id, { at: Date.now(), t: data });
      if (el.isConnected) show(data);
    } catch (e) {}
  };
  // my own answer as the server has it (another device may have answered)
  const paceMine = async (root, b) => {
    const c = sb();
    if (!c) return;
    const wk = U.weekStart();
    try {
      const { data, error } = await c.from('pace_votes').select('wk, v').eq('circle_id', cid()).eq('book', b.id).eq('uid', S.me).eq('wk', wk);
      if (error || !Array.isArray(data) || !data[0]) return;
      U.store.set(voteKey(b.id, wk), +data[0].v);
      paint(root, +data[0].v);
    } catch (e) {}
  };
  const paint = (root, v) =>
    root.querySelectorAll('[data-pace-v]').forEach((x) => {
      const on = +x.dataset.paceV === v;
      x.classList.toggle('on', on);
      x.setAttribute('aria-pressed', on);
    });
  Ak.paceMount = (root, b) => {
    const box = root && root.querySelector(`[data-pace="${CSS.escape(b.id)}"]`);
    if (!box) return;
    paceMine(box, b);
    Ak.paceTally(box, b);
    box.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-pace-v]');
      if (!btn) return;
      const v = +btn.dataset.paceV;
      const wk = U.weekStart();
      const prev = myVote(b.id, wk);
      paint(box, v);
      U.store.set(voteKey(b.id, wk), v);
      const c = sb();
      try {
        if (!c) throw new Error('offline');
        const { error } = await c.from('pace_votes').upsert({ circle_id: cid(), book: b.id, wk, uid: S.me, v, at: U.nowIso() }, { onConflict: 'circle_id,book,wk,uid' });
        if (error) throw error;
        U.toast(L('اتسجّل ✓', 'Counted ✓', 'سُجّل ✓'));
        Ak.paceTally(box, b);
      } catch (err) {
        paint(box, prev);
        U.store.set(voteKey(b.id, wk), prev);
        U.toast(L('ماتحفظش. اتأكد من النت وجرّب تاني', 'Not saved. Check your connection and try again', 'لم يتم الحفظ. تأكد من اتصالك بالإنترنت وحاول مجددًا'), 'warn');
      }
    });
  };

  /* ---------- the portion sheet (V.actions.wird, after offdays.js adds its own row) ----------
     Each request adds its own rows through Ak.wsRow (one block per change, so one can go without the others). */
  // the sheet just opened by a tap on a portion (its book, portion and the calendar day tapped), or null
  const wsOf = (a) => {
    const b = a && a.dataset && a.dataset.b ? S.books.get(a.dataset.b) : null;
    const w = b && G.wirds(b).find((x) => x.id === a.dataset.w);
    const api = V.sheets[V.sheets.length - 1];
    if (!w || !api || !api.body || !api.body.querySelector('.wsheet')) return null;
    return { b, w, d: a.dataset.d || '', body: api.body };
  };
  // a row of request buttons at the foot of the sheet (one row, whatever adds to it)
  Ak.wsRow = (x, html) => {
    if (!html) return;
    let box = x.body.querySelector('.ask-ws');
    if (!box) {
      box = document.createElement('div');
      box.className = 'ask-ws';
      x.body.appendChild(box);
    }
    let row = box.querySelector('.ask-row');
    if (!row) {
      row = document.createElement('div');
      row.className = 'ask-row';
      box.prepend(row);
    }
    row.insertAdjacentHTML('beforeend', html);
  };
  // a portion still to read in a book still read
  const liveW = (b, w) => {
    const st = G.wirdStatus(b, w);
    return st !== 'done' && st !== 'late-done' && (b.status || 'reading') !== 'done' && w.due >= U.today();
  };

  // B2-1: opened from a coming day of the calendar, a member asks for that day off
  const wirdOff = V.actions.wird;
  V.actions.wird = (a) => {
    wirdOff(a);
    const x = wsOf(a);
    if (!x || !x.d || x.d < U.today() || !Ak.canAskOff(x.b) || G.isOff(x.d, G.bookOffCfg(x.b))) return;
    Ak.wsRow(x, Ak.btn('off', { b: x.b.id, d: x.d }, `🌴 ${L(`اطلب ${esc(dayName(x.d))} إجازة`, `Ask for ${esc(dayName(x.d))} off`, `اطلب ${esc(dayName(x.d))} إجازة`)}`));
  };

  // B2-2: a reader who can't plan asks for a day more, or says the portion is heavy
  const wirdPlan = V.actions.wird;
  V.actions.wird = (a) => {
    wirdPlan(a);
    const x = wsOf(a);
    if (!x || !liveW(x.b, x.w) || !Ak.canAskPlan(x.b)) return;
    // B12-1: two short asks side by side (the sheet is the portion's already: no «للورد ده»); «ورد أقصر» says what is
    // asked and stays apart from «الورد تقيل؟», the nameless vote under it
    Ak.wsRow(x, Ak.btn('more', { b: x.b.id, w: x.w.id }, `${icon('calendar')}${L('اطلب يوم زيادة', 'Ask for a day more', 'اطلب يومًا إضافيًا')}`) +
      Ak.btn('heavy', { b: x.b.id, w: x.w.id }, `${icon('layers')}${L('اطلب ورد أقصر', 'Ask for a shorter one', 'اطلب وردًا أقصر')}`));
  };

  // B2-5: «الورد تقيل؟» (a book I read whose plan is a week old); its planners see the counts under it
  const wirdPace = V.actions.wird;
  V.actions.wird = (a) => {
    wirdPace(a);
    const x = wsOf(a);
    const pace = x && Ak.paceRow(x.b);
    if (!pace) return;
    let box = x.body.querySelector('.ask-ws');
    if (!box) {
      box = document.createElement('div');
      box.className = 'ask-ws';
      x.body.appendChild(box);
    }
    box.insertAdjacentHTML('beforeend', pace);
    Ak.paceMount(box, x.b);
  };
})();
