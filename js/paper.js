/* notes67 K: a paper book of my own («كتاب ورقي»; owner's pick «ب»). A member reading a printed book wants its pages
   to count like reading in the app (page XP, the day's pages, streak, «ورقات», characters, the weekly boss and the
   week sheet, the stats card) without suggesting it to the circle or picking a PDF.

   A paper book is a private book (`data/users/<me>/my/books/my-…`) with `paper: 1`, `pages` typed by hand and no
   file (`parts: []`, nothing kept on the phone). Wherever the app would open the reader for it (Today's card, the
   shelf row, its ⋯, «كمّل», a quest, a reminder, a note's page: every way in goes through A.R.open), one sheet asks
   «وصلت لصفحة كام؟». Saving puts the new pages (my place + 1 … N, those not counted yet) into `prog.seen`,
   `prog.last` = N, and today's count (`members/<me>.days`) through the reading outbox, exactly as the reader counts
   pages (D.outboxAdd + D.flushOutbox: offline, merged on the server, once per entry), so XP, streak, days and the
   week follow with no special case. N lower than my place moves the place back and takes nothing away.
   A guard: at most P.CAP pages a day said read across my paper books (`pdays[day]` on my profile plus what waits in the outbox), and never past the book's last page. N = the last page finishes the book as a
   private book finishes (V.finishBook). */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;
  const P = (A.Paper = {});
  P.CAP = 300; // pages a day, all paper books together
  P.MAX = 5000; // pages a paper book may have

  P.is = (b) => {
    const x = typeof b === 'string' ? D.book(b) : b;
    return !!(x && x.paper && D.isPrivate(x.id));
  };
  // The profile keeps the count after a book is removed. pp waits for progress, pq only for the profile.
  P.today = () => {
    const day = U.today(), m = S.members.get(S.me);
    let n = +(m?.pdays?.[day] || 0);
    for (const e of U.store.get(D.outboxKey(), []) || []) {
      if (e && (e.day || day) === day) n += (e.pp || 0) + (e.pq || 0);
    }
    return Math.max(0, n);
  };
  P.left = () => Math.max(0, P.CAP - P.today());
  // the page I'm on (0 = none yet): my place as the app has it, with what waits in the outbox
  P.at = (b) => U.clamp(G.myPlace(b) || 0, 0, +b.pages || 0);
  // pages of a..z not counted yet (here or waiting to be sent)
  const freshIn = (b, a, z) => {
    const prog = D.prog(b.id);
    const seen = (prog && prog.seen) || [];
    const wait = D.outboxSeen(b.id);
    const out = [];
    for (let p = Math.max(1, a); p <= z; p++) if (!U.rangesHas(seen, p) && !wait.has(p)) out.push(p);
    return out;
  };
  const pageOf = (b) => L(`ص ${L.num(P.at(b))} من ${L.num(+b.pages || 0)}`, `p. ${P.at(b)} of ${+b.pages || 0}`, `ص ${L.num(P.at(b))} من ${L.num(+b.pages || 0)}`);
  P.where = pageOf;
  P.btnText = () => L('وصلت لصفحة كام؟', 'Which page are you on?', 'إلى أي صفحة وصلت؟');
  P.tag = () => L('ورقي', 'Paper', 'ورقي');

  /* ---------- «وصلت لصفحة كام؟» ---------- */
  P.log = (id) => {
    const b = S.myBooks.get(id);
    if (!b) return;
    if (!D.canWrite()) return U.toast(L('مش متاح دلوقتي', 'Not available right now', 'غير متاح الآن'), 'warn');
    const N = Math.max(1, +b.pages || 1);
    const cur0 = P.at(b);
    let busy = false;
    const say = (body, html, kind = '') => {
      const el = body.querySelector('#pl-say');
      el.className = 'pl-say' + (kind ? ' ' + kind : '');
      el.innerHTML = html;
    };
    // what saving N would do: {fresh, max (the furthest page today's cap allows), back}
    const plan = (n) => {
      const cur = P.at(b);
      const fresh = n > cur ? freshIn(b, cur + 1, n) : [];
      const left = P.left();
      let max = n;
      if (fresh.length > left) max = left ? fresh[left - 1] : cur;
      return { cur, fresh, left, over: fresh.length > left, max, back: n < cur };
    };
    const read = (body) => {
      const raw = body.querySelector('#pl-n').value;
      const n = Math.floor(+raw);
      return raw !== '' && n >= 1 && n <= N ? n : 0;
    };
    const preview = (body) => {
      const n = read(body);
      const go = body.querySelector('[data-pl-go]');
      if (!n) {
        go.disabled = true;
        return say(body, body.querySelector('#pl-n').value === '' ? '' : L(`اكتب رقم من ١ لحد ${L.num(N)}`, `Type a number from 1 to ${N}`, `اكتب رقمًا من ١ إلى ${L.num(N)}`), 'warn');
      }
      const x = plan(n);
      go.disabled = n === x.cur && !(n === N && !(D.prog(id) || {}).finished);
      if (x.over)
        return say(body, x.left
          ? L(`النهارده تقدر تسجّل لحد ص ${L.num(x.max)} (${L.count(P.CAP, 'page')} في اليوم)`, `Today you can log up to p. ${x.max} (${P.CAP} pages a day)`, `يمكنك اليوم التسجيل حتى ص ${L.num(x.max)} (${L.count(P.CAP, 'page')} في اليوم)`)
          : L(`سجّلت ${L.count(P.CAP, 'page')} النهارده. كمّل بكرة 📖`, `You logged ${P.CAP} pages today. Go on tomorrow 📖`, `سجّلت ${L.count(P.CAP, 'page')} اليوم. تابِع غدًا 📖`), 'warn');
      if (x.fresh.length) return say(body, `+${L.count(x.fresh.length, 'page')} ${n === N ? '🎉' : '📖'}`, 'ok');
      if (x.back) return say(body, L('ترجع لورا، واللي اتحسب بيفضل', 'Back a little; what counted stays', 'ترجع للخلف، ويبقى ما حُسب'));
      say(body, '');
    };
    const api = V.sheet({
      title: P.btnText(),
      cls: 'pl-sheet',
      html: `<div class="pl">
        <div class="pl-head">${V.cover(b, 'xs')}<span class="pl-t"><b dir="auto">${esc(b.title)}</b><small>${icon('book')}${pageOf(b)}</small></span></div>
        ${V.bar(G.readPct(b, D.prog(id)), 'lapis')}
        <label class="vh" for="pl-n">${L('رقم الصفحة', 'Page number', 'رقم الصفحة')}</label>
        <div class="pl-step">
          <button type="button" class="ib round" data-pl="-1" aria-label="${L('صفحة أقل', 'One page less', 'صفحة أقل')}">−</button>
          <input id="pl-n" type="number" min="1" max="${N}" inputmode="numeric" enterkeyhint="done" value="${cur0 ? cur0 : ''}" placeholder="${L.num(Math.min(N, cur0 + 10))}" autocomplete="off">
          <button type="button" class="ib round" data-pl="1" aria-label="${L('صفحة أكتر', 'One page more', 'صفحة أكثر')}">+</button>
        </div>
        <p class="pl-say" id="pl-say" aria-live="polite"></p>
        <div class="row-btns end foot"><button type="button" class="btn big full" data-pl-go disabled>${icon('check')}${L('سجّل', 'Log it', 'سجّل')}</button></div>
      </div>`,
      onMount: (body) => {
        V.arFields(body);
        const inp = body.querySelector('#pl-n');
        body.addEventListener('input', (e) => e.target === inp && preview(body));
        inp.addEventListener('keydown', (e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          save(body);
        });
        body.addEventListener('click', (e) => {
          const st = e.target.closest('[data-pl]');
          if (st) {
            const v = read(body) || P.at(b) || 0;
            inp.value = String(U.clamp(v + +st.dataset.pl, 1, N));
            return preview(body);
          }
          if (e.target.closest('[data-pl-go]')) save(body);
        });
        preview(body);
      },
    });
    async function save(body) {
      if (busy) return;
      const n = read(body);
      if (!n) return preview(body);
      const x = plan(n);
      const fin = n === N && !(D.prog(id) || {}).finished;
      if (x.over) {
        if (x.max > x.cur) body.querySelector('#pl-n').value = String(x.max);
        return preview(body);
      }
      if (n === x.cur && !fin) return api.close();
      busy = true;
      if (n !== x.cur) {
        const entry = { b: id, seen: x.fresh, last: n, n: x.fresh.length };
        if (x.fresh.length) entry.pp = x.fresh.length;
        // a move back by hand: `last` goes to N; nothing counted is taken away. A page typed that adds no pages is a
        // move as it is too: joined to a move back still waiting, the furthest page would win (notes67 bug climb r3)
        if (x.back || !x.fresh.length) entry.mv = 1;
        D.outboxAdd(entry);
      }
      api.close();
      if (!fin) U.chime('ok');
      if (x.fresh.length) U.toast(`+${L.count(x.fresh.length, 'page')} 📖`);
      else if (x.back) U.toast(L(`رجعت لص ${L.num(n)}`, `Back to p. ${n}`, `عدت إلى ص ${L.num(n)}`));
      V.render();
      await D.flushOutbox();
      if (fin) {
        try {
          await V.finishBook(id);
        } catch (er) {
          console.warn('paper finish', er);
          U.toast(L('ماتحفظش. اتأكد من النت وجرّب تاني.', 'Not saved. Check your connection and try again.', 'لم يُحفظ. تأكد من اتصالك وحاول مرة أخرى.'), 'warn');
        }
      }
      V.render();
    }
    return api;
  };
  V.actions['paper-log'] = (a) => P.log(a.dataset.b);

  /* Every way into the reader for a paper book opens the sheet instead (Today, the shelf, quests, reminders, the
     notebook's «الصفحة», a picture's page…). */
  const open0 = A.R.open;
  A.R.open = (bookId, opts) => (P.is(bookId) ? P.log(bookId) : open0(bookId, opts));

  /* ---------- the add form (the private add sheet's second choice) ---------- */
  P.choice = () => `<button type="button" class="ab-paper" data-ab-paper>
      <span class="ab-paper-ic" aria-hidden="true">📖</span>
      <span class="ab-paper-t"><b>${L('كتاب ورقي', 'A paper book', 'كتاب ورقي')}</b><small>${L('من غير ملف', 'No file', 'دون ملف')}</small></span>${icon('fwd', 'flip-rtl')}</button>`;
  P.formHtml = () => `<form id="pb-form" class="form pb-form" novalidate>
      ${A.B ? A.B.box('pb-bs') : ''}
      <div class="sf-top"><div class="sf-names">
        <label for="pb-title">${L('اسم الكتاب', 'Title')}</label><input id="pb-title" required maxlength="140" dir="auto">
        <label for="pb-author">${L('المؤلف', 'Author')}</label><input id="pb-author" maxlength="100" dir="auto"></div>${A.B ? A.B.coverField('pb-cover', '', '', { chip: true }) : ''}</div>
      <label for="pb-pages">${L('عدد الصفحات', 'Pages')}</label><input id="pb-pages" type="number" min="1" max="${P.MAX}" required inputmode="numeric">
      <p class="my-note">${icon('lock')}<span>${L('ليك لوحدك، وصفحاته بتتحسب زي القراية في التطبيق.', 'Just for you; its pages count like reading in the app.', 'لك وحدك، وتُحسب صفحاته كالقراءة في التطبيق.')}</span></p>
      <p class="err-t" id="pb-err" hidden></p>
      <div class="row-btns end pin"><button class="btn big">${icon('lock')}${L('ضيفه ليا أنا بس', 'Add it just for me', 'أضفه لي وحدي')}</button></div>
    </form>`;
  P.bindForm = (api) => {
    const body = api.body;
    const f = body.querySelector('#pb-form');
    if (!f) return;
    V.arFields(body);
    const title = () => f.querySelector('#pb-title').value;
    if (A.B) {
      A.B.bindCover(body, 'pb-cover', title);
      f.querySelector('#pb-title').addEventListener('input', () => {
        if (!A.B.coverValue(body, 'pb-cover') && !A.B.coverBusy(body, 'pb-cover')) A.B.setCover(body, 'pb-cover', '', title());
      });
      A.B.bind(body, 'pb-bs', (x) => {
        f.querySelector('#pb-title').value = x.title || '';
        f.querySelector('#pb-author').value = x.author || '';
        if (x.pages) f.querySelector('#pb-pages').value = String(Math.min(P.MAX, x.pages));
        if (x.cover) A.B.setCover(body, 'pb-cover', x.cover, x.title);
        f.querySelector('#pb-pages').focus();
      });
    }
    const err = (t) => {
      const e = f.querySelector('#pb-err');
      e.textContent = t;
      e.hidden = !t;
    };
    let busy = false;
    f.addEventListener('input', () => err('')); // a word typed puts the last refusal away
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      const t = title().replace(/\s+/g, ' ').trim();
      const au = f.querySelector('#pb-author').value.replace(/\s+/g, ' ').trim();
      const n = Math.floor(+f.querySelector('#pb-pages').value);
      if (!t) return err(L('اكتب اسم الكتاب', 'Type the title', 'اكتب عنوان الكتاب')), f.querySelector('#pb-title').focus();
      if (!(n >= 1 && n <= P.MAX)) return err(L(`اكتب عدد الصفحات (من ١ لحد ${L.num(P.MAX)})`, `Type the number of pages (1 to ${P.MAX})`, `اكتب عدد الصفحات (من ١ إلى ${L.num(P.MAX)})`)), f.querySelector('#pb-pages').focus();
      if (A.B && A.B.coverBusy(body, 'pb-cover')) return err(A.B.coverWaitMsg());
      err('');
      busy = true;
      const btn = f.querySelector('.row-btns .btn');
      btn.disabled = true;
      const id = 'my-' + U.rid(10);
      const cover = A.B ? A.B.coverValue(body, 'pb-cover') : '';
      const doc = { title: t, author: au, lang: U.isArabic(t) || !/[a-z]/i.test(t) ? 'ar' : 'en', pages: n, paper: 1, parts: [], cover: cover || null, addedAt: U.nowIso() };
      try {
        await D.set(D.myBookPath(id), doc);
      } catch (x) {
        console.warn('paper add', x);
        busy = false;
        btn.disabled = false;
        return err(L('ماتحفظش. اتأكد من النت وجرّب تاني.', 'Not saved. Check your connection and try again.', 'لم يُحفظ. تأكد من اتصالك وحاول مرة أخرى.'));
      }
      api.close();
      U.chime('ok');
      U.toast(`📖 ${L('الكتاب اتضاف ليك لوحدك', 'Added — only you can see it', 'أُضيف الكتاب لك وحدك')}`);
      if (V.state.route !== 'shelf') V.go('shelf');
      setTimeout(() => P.log(id), 300);
    });
  };
})();
