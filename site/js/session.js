/* «جلسة الكتاب» (R4 of round 48's spec, round 51): a book's meeting at a set time, with a link to open.
   - col `sessions`, one doc each: {b, start (ISO), url (https), w?, note?, by, at, status: 'on' | 'cancelled',
     changedAt, cby?, going: {uid: 1 | 0}}. A cleared portion or note is ''. Guard
     `20261205000000_sessions_guard.sql`: a planner (V.canPlan: owner, admins, the book's adder) makes, edits, cancels;
     each member writes only their own `going` key (D.update merges it on the server, so two answers both stay).
     notes63 B3: `alt: {uid: ISO}` + `altAt: {uid: ISO}`, a member's own suggested time («اقترح ميعاد تاني», below).
   - Made from the book's ⋯ «جلسة الكتاب» and the circle's ⋯ «جلسة جديدة» (planners only); one sheet makes, edits
     and cancels: the day and time (the phone's own time, stored ISO), the link (the circle's voice room by default),
     a portion and a note, both optional.
   - Shown: cards pinned at the top of «المجلس» under the voice room row (only today's and upcoming ones; with the
     book filter on, only that book's); a small line under the book page's «💬 المجلس» on its day and the day before;
     a row on Today on its day.
   - A local reminder 15 minutes before on every phone that answered «جاي» (LocalNotifications, as reminders.js):
     scheduled again when the session moves, taken off on cancel, «مش هقدر», a removed book or sign-out.
   - News and «الجديد ليك»: a line for a new session and one for a cancelled one (an answer makes none).
   - Export: the text and the backup list them (no link). Private books never have one. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G, P } = A;
  const esc = U.esc;
  const icon = U.icon;
  const Ss = (A.Sess = {});

  /* ---------- reading the docs ---------- */
  const live = (s) => !!s && !!s.b && !!s.start && S.books.has(s.b) && !D.isPrivate(s.b) && !isNaN(new Date(s.start));
  Ss.all = () => [...((S.sessions && S.sessions.values()) || [])].filter(live);
  Ss.on = (s) => s.status !== 'cancelled';
  const dayOf = (s) => U.dkey(new Date(s.start));
  // today's and the coming ones (a cancelled one too, until its day has passed), soonest first
  Ss.upcoming = (b) =>
    Ss.all()
      .filter((s) => (!b || s.b === b) && dayOf(s) >= U.today())
      .sort((x, y) => String(x.start).localeCompare(String(y.start)));
  Ss.going = (s) => Object.entries((s && s.going) || {}).filter(([u, v]) => v === 1 && S.members.has(u)).map(([u]) => u);
  Ss.mine = (s) => ((s && s.going) || {})[S.me];
  const urlOk = (u) => typeof u === 'string' && (V.voiceOk ? V.voiceOk(u) : /^https:\/\/[^\s"'<>\\]+$/.test(u));
  const canPlan = (b) => !!V.canPlan && V.canPlan(S.books.get(b));
  // a book that can take a new session: a circle book I plan, not finished (as the book's ⋯)
  const canNew = (b) => {
    const bk = S.books.get(b);
    return !!bk && !D.isPrivate(b) && canPlan(b) && (bk.status || 'reading') !== 'done';
  };
  const wirdOf = (s) => {
    const book = S.books.get(s.b);
    return book && s.w ? G.wirds(book).find((w) => w.id === s.w) || null : null;
  };

  /* ---------- the time, in the phone's own time ---------- */
  const loc = () => (L.lang() === 'en' ? 'en-US' : L.digits() === 'latn' ? 'ar-EG-u-nu-latn' : 'ar-EG');
  Ss.clock = (iso) => new Intl.DateTimeFormat(loc(), { hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  Ss.dayWords = (iso) => {
    const k = U.isoKey(iso);
    const d = U.diffDays(U.today(), k);
    if (d === 0) return L('النهارده', 'Today', 'اليوم');
    if (d === 1) return L('بكرة', 'Tomorrow', 'غدًا');
    if (d === -1) return L('امبارح', 'Yesterday', 'أمس');
    return L.day(k);
  };
  Ss.when = (iso) => `${Ss.dayWords(iso)} • ${Ss.clock(iso)}`;
  // the same, in a full sentence's place («الخميس ١٠ ديسمبر الساعة ٨:٠٠ م»)
  Ss.whenLong = (iso) => L(`${L.day(U.isoKey(iso))} الساعة ${Ss.clock(iso)}`, `${L.day(U.isoKey(iso))} at ${Ss.clock(iso)}`, `${L.day(U.isoKey(iso))} الساعة ${Ss.clock(iso)}`);
  const wordW = (w) => L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`, `الورد ${L.num(w.n)}`);
  const isToday = (s) => dayOf(s) === U.today();

  /* ---------- the card in «المجلس» ---------- */
  const faces = (s) => {
    const us = Ss.going(s);
    if (!us.length) return `<small class="muted ss-none">${L('لسه محدش قال جاي', 'Nobody has said yes yet', 'لم يؤكد أحد حضوره بعد')}</small>`;
    return `<span class="ss-avs">${us.slice(0, 6).map((u) => D.avatar(u, 'sm')).join('')}${us.length > 6 ? `<i class="ss-more">+${L.num(us.length - 6)}</i>` : ''}</span><small class="ss-n">${L(`جايين: ${L.num(us.length)}`, `Coming: ${us.length}`, `الحاضرون: ${L.num(us.length)}`)}</small>`;
  };
  Ss.card = (s, withBook) => {
    const book = S.books.get(s.b);
    const w = wirdOf(s);
    const mine = Ss.mine(s);
    const edit = canPlan(s.b) && D.canWrite() ? `<button type="button" class="ib sm ss-edit" data-act="sess-edit" data-id="${esc(s.id)}" aria-label="${L('عدّل الجلسة', 'Edit the session', 'عدّل الجلسة')}">${icon('edit')}</button>` : '';
    const head = `<header class="ss-head"><span class="ss-ic" aria-hidden="true">🎧</span><span class="ss-tt"><b>${L('جلسة الكتاب', 'Book session', 'جلسة الكتاب')}</b>${withBook && book ? `<small dir="auto" class="ss-bk">${esc(book.title)}</small>` : ''}</span>${edit}</header>`;
    if (!Ss.on(s))
      return `<section class="card sect ss-card off" data-sid="${esc(s.id)}">${head}<p class="ss-when"><s>${esc(Ss.when(s.start))}</s> <span class="ss-cx">${L('اتلغت', 'Cancelled', 'أُلغيت')}</span></p></section>`;
    const today = isToday(s);
    const open = urlOk(s.url) ? `<a class="btn${today ? '' : ' ghost'} ss-open" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${icon('fwd', 'flip-rtl')}${L('افتح الجلسة', 'Open the session', 'افتح الجلسة')}</a>` : '';
    const rsvp = D.canWrite()
      ? `<div class="seg ss-rsvp" role="group" aria-label="${L('هتيجي؟', 'Coming?', 'هل ستحضر؟')}"><button type="button" class="${mine === 1 ? 'on' : ''}" aria-pressed="${mine === 1}" data-act="sess-go" data-id="${esc(s.id)}" data-v="1">${mine === 1 ? '✓ ' : ''}${L('جاي', "I'm coming", 'سأحضر')}</button><button type="button" class="${mine === 0 ? 'on' : ''}" aria-pressed="${mine === 0}" data-act="sess-go" data-id="${esc(s.id)}" data-v="0">${L('مش هقدر', "Can't make it", 'لن أستطيع')}</button></div>`
      : '';
    return `<section class="card sect ss-card${today ? ' today' : ''}" data-sid="${esc(s.id)}">
      ${head}
      <p class="ss-when"><b>${esc(Ss.when(s.start))}</b>${w ? `<span class="ss-w">${wordW(w)}</span>` : ''}</p>
      ${s.note ? `<p class="ss-note" dir="auto">${esc(s.note)}</p>` : ''}
      <div class="ss-who">${faces(s)}</div>
      ${Ss.altGroups ? Ss.altGroups(s) : ''}
      <div class="ss-acts">${rsvp}${open}</div>
      ${Ss.altMine ? Ss.altMine(s) : ''}
    </section>`;
  };
  // the top of «المجلس»: the cards (only this book's with the filter on)
  Ss.block = (f) => {
    const list = Ss.upcoming(f && f.b);
    if (!list.length) return '';
    return `<div class="ss-block">${list.slice(0, 3).map((s) => Ss.card(s, !f)).join('')}</div>`;
  };
  // «جلسة جديدة» in the circle's ⋯ (climb 52; it was a lone «＋ جلسة» row above the chat): planners, while a book can
  // take one (none when every book I plan is finished); under a book's filter, that book's
  Ss.canAdd = (b) => D.canWrite() && (b ? canNew(b) : [...S.books.keys()].some(canNew));

  /* ---------- the book page's line and Today's row ---------- */
  // on its day and the day before, under «💬 المجلس»
  Ss.bookLine = (b) => {
    const s = Ss.upcoming(b).find((x) => Ss.on(x) && U.diffDays(U.today(), dayOf(x)) <= 1);
    if (!s) return '';
    return `<button type="button" class="ss-line" data-act="majlis" data-b="${esc(b)}"><span aria-hidden="true">🎧</span>${L(`جلسة ${Ss.dayWords(s.start)} الساعة ${Ss.clock(s.start)}`, `Session ${isToday(s) ? 'today' : 'tomorrow'} at ${Ss.clock(s.start)}`, `جلسة ${Ss.dayWords(s.start)} الساعة ${Ss.clock(s.start)}`)}${Ss.mine(s) === 1 ? ' ✓' : ''}</button>`;
  };
  // on Today: its day only, books I read (or one I said «جاي» to)
  Ss.todayRow = () => {
    const list = Ss.upcoming().filter((s) => Ss.on(s) && isToday(s) && (G.reads(S.books.get(s.b)) || Ss.mine(s) === 1));
    return list
      .slice(0, 2)
      .map((s) => {
        const book = S.books.get(s.b);
        const open = urlOk(s.url) ? `<a class="ss-go" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${L('افتح', 'Open', 'افتح')}${icon('fwd', 'flip-rtl')}</a>` : '';
        return `<div class="hrow ss-row"><button type="button" class="ss-rb" data-act="majlis" data-b="${esc(s.b)}"><span class="ss-ic" aria-hidden="true">🎧</span><span class="ss-tt"><b>${L(`جلسة النهارده الساعة ${Ss.clock(s.start)}`, `Session today at ${Ss.clock(s.start)}`, `جلسة اليوم الساعة ${Ss.clock(s.start)}`)}</b><small dir="auto">${esc(book.title)}${Ss.mine(s) === 1 ? ` • ${L('جاي ✓', 'Coming ✓', 'سأحضر ✓')}` : ''}</small></span></button>${open}</div>`;
      })
      .join('');
  };

  /* ---------- answering ---------- */
  V.actions['sess-go'] = (a) => {
    const s = S.sessions.get(a.dataset.id);
    if (!s || !D.canWrite()) return;
    const v = +a.dataset.v === 1 ? 1 : 0;
    if (Ss.mine(s) === v) return;
    D.update('sessions/' + s.id, { going: { [S.me]: v } }).catch(() => {});
    if (v === 1 && A.Use) A.Use.hit('sess.going');
    if (v === 1) U.toast(L('تمام! هنفكّرك قبلها بربع ساعة', "Great! We'll remind you 15 minutes before", 'حسنًا! سنذكّرك قبلها بربع ساعة'));
  };

  /* ---------- the sheet: make, edit, cancel ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const timeOf = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  // `pre` (an edit only): a time a member suggested («اقترح ميعاد تاني»), filled in for the planner to save
  Ss.sheet = (b, id, pre) => {
    const old = id ? S.sessions.get(id) : null;
    if (old) b = old.b;
    const plans = [...S.books.values()].filter((x) => canNew(x.id));
    if (b && !canPlan(b)) return V.noRole();
    if (!b && !plans.length) return;
    const book0 = S.books.get(b) || plans[0];
    const d0 = old && pre && !isNaN(new Date(pre)) ? new Date(pre) : old ? new Date(old.start) : (() => {
      const d = new Date(Date.now() + 864e5);
      d.setHours(20, 0, 0, 0);
      return d;
    })();
    const v = V.voice ? V.voice() : null;
    const url0 = old ? old.url : v ? v.url : '';
    const wOpts = (bk) => `<option value="">${L('من غير', 'None', 'بلا')}</option>${G.wirds(bk).map((w) => `<option value="${esc(w.id)}"${old && old.w === w.id ? ' selected' : ''}>${wordW(w)} • ${L('ص', 'p.')} ${L.num(w.from)}–${L.num(w.to)}</option>`).join('')}`;
    const api = V.sheet({
      title: `🎧 ${old ? L('عدّل الجلسة', 'Edit the session', 'عدّل الجلسة') : L('جلسة الكتاب', 'Book session', 'جلسة الكتاب')}`,
      needs: () => (b ? canPlan(b) : [...S.books.values()].some((x) => canNew(x.id))),
      cls: 'ss-sheet',
      html: `<form id="ss-form" class="form">
        ${!old && !b && plans.length > 1 ? `<label for="ss-b">${L('الكتاب', 'Book', 'الكتاب')}</label><select id="ss-b">${plans.map((x) => `<option value="${esc(x.id)}"${x.id === book0.id ? ' selected' : ''}>${esc(x.title)}</option>`).join('')}</select>` : `<p class="ss-sbk">${V.cover(book0, 'xs')}<b dir="auto">${esc(book0.title)}</b></p>`}
        <div class="ss-dt"><span><label for="ss-day">${L('اليوم', 'Day', 'اليوم')}</label><input id="ss-day" type="date" required min="${U.today()}" value="${U.dkey(d0)}"></span><span><label for="ss-time">${L('الساعة', 'Time', 'الساعة')}</label><input id="ss-time" type="time" required value="${timeOf(d0)}"></span></div>
        <small class="muted">${L('بتوقيت موبايلك', "In your phone's time", 'بتوقيت هاتفك')}</small>
        ${old && pre && +new Date(pre) !== +new Date(old.start) ? `<p class="ss-alt-pre">${L(`ده الميعاد اللي اتقترح بدل ⁨${esc(Ss.when(old.start))}⁩. احفظ والجلسة تتنقل له، واللي قالوا «جاي» يفضلوا جايين.`, `This is the suggested time, instead of ⁨${esc(Ss.when(old.start))}⁩. Save to move the session; everyone coming stays coming.`, `هذا هو الموعد المقترح بدل ⁨${esc(Ss.when(old.start))}⁩. احفظ لتنتقل الجلسة إليه، ويبقى الحاضرون حاضرين.`)}</p>` : ''}
        <label for="ss-url">${L('اللينك', 'Link', 'الرابط')}</label><input id="ss-url" type="text" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr" maxlength="300" required value="${esc(url0)}" placeholder="https://discord.gg/…">
        <small class="ss-err" id="ss-err" role="alert" hidden>${L('اللينك لازم يبدأ كده: <bdi>https://</bdi>', 'The link must start with <bdi>https://</bdi>', 'يجب أن يبدأ الرابط هكذا: <bdi>https://</bdi>')}</small>
        <label for="ss-w">${L('الورد', 'Portion', 'الورد')} <small class="muted">${L('(لو حابب)', '(optional)', '(اختياري)')}</small></label><select id="ss-w">${wOpts(book0)}</select>
        <label for="ss-note">${L('كلمة للحلقة', 'A note for the circle', 'كلمة للحلقة')} <small class="muted">${L('(لو حابب)', '(optional)', '(اختياري)')}</small></label><textarea id="ss-note" rows="2" maxlength="300" dir="auto" placeholder="${L('مثلًا: هنتكلم عن الفصل التاني', 'e.g. We’ll talk about chapter two', 'مثلًا: سنتحدث عن الفصل الثاني')}">${esc((old && old.note) || '')}</textarea>
        <small class="ss-err" id="ss-ferr" role="alert" hidden>${L('الجلسة ماتحفظتش. اتأكد من النت وجرّب تاني.', "The session wasn't saved. Check your connection and try again.", 'لم تُحفظ الجلسة. تأكد من اتصالك وحاول مجددًا.')}</small>
        <div class="row-btns foot">${old && Ss.on(old) ? `<button type="button" class="btn ghost danger" data-cx>${icon('close')}${L('الغي الجلسة', 'Cancel the session', 'ألغِ الجلسة')}</button>` : ''}<button class="btn" data-save>${icon('check')}${old ? L('احفظ', 'Save', 'احفظ') : L('اعمل الجلسة', 'Make the session', 'أنشئ الجلسة')}</button></div>
      </form>`,
      onMount: (body, api) => {
        const err = body.querySelector('#ss-err');
        const sel = body.querySelector('#ss-b');
        if (sel) sel.addEventListener('change', () => (body.querySelector('#ss-w').innerHTML = wOpts(S.books.get(sel.value))));
        body.querySelector('#ss-url').addEventListener('input', () => (err.hidden = true));
        const cx = body.querySelector('[data-cx]');
        if (cx)
          cx.addEventListener('click', async () => {
            api.close();
            if (!(await V.confirm(L('تلغي الجلسة؟ الحلقة هتعرف إنها اتلغت.', 'Cancel the session? The circle will see it was cancelled.', 'هل تلغي الجلسة؟ ستعرف الحلقة أنها أُلغيت.'), L('أيوه، الغيها', 'Yes, cancel it', 'نعم، ألغِها'), true))) return;
            D.update('sessions/' + old.id, { status: 'cancelled', changedAt: U.nowIso(), cby: S.me }).catch(() => {});
          });
        const ferr = body.querySelector('#ss-ferr');
        const save = body.querySelector('[data-save]');
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (save.disabled) return; // saving
          ferr.hidden = true;
          let url = body.querySelector('#ss-url').value.trim();
          if (url && !/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'https://' + url;
          if (!urlOk(url)) {
            err.hidden = false;
            return body.querySelector('#ss-url').focus();
          }
          url = new URL(url).href;
          const day = body.querySelector('#ss-day').value, time = body.querySelector('#ss-time').value;
          const at = new Date(`${day}T${time || '20:00'}`);
          if (!day || isNaN(at)) return body.querySelector('#ss-day').focus();
          const fields = { start: at.toISOString(), url, w: body.querySelector('#ss-w').value || '', note: body.querySelector('#ss-note').value.trim().slice(0, 300), changedAt: U.nowIso() };
          // the sheet closes and says so once the write is in; a failed one keeps the sheet with what was typed
          save.disabled = true;
          try {
            // the answers stay (only the planner's fields go); a move clears every suggested time («اقترح ميعاد تاني»)
            const moved = old && new Date(old.start).getTime() !== at.getTime();
            if (old) await D.update('sessions/' + old.id, Object.assign(fields, Ss.on(old) ? {} : { status: 'on' }, moved && (old.alt || old.altAt) ? { alt: null, altAt: null } : {}));
            else await D.set('sessions/' + U.rid(), Object.assign({ b: sel ? sel.value : book0.id, by: S.me, at: U.nowIso(), status: 'on', going: { [S.me]: 1 } }, fields));
          } catch (err) {
            save.disabled = false;
            ferr.hidden = false;
            return;
          }
          api.close();
          if (!old && A.Use) A.Use.hit('sess.new');
          U.toast(old ? L('اتعدّلت ✓', 'Updated ✓', 'عُدّلت ✓') : L('الجلسة اتعملت ✓', 'Session made ✓', 'أُنشئت الجلسة ✓'));
        });
      },
    });
    return api;
  };
  V.actions['sess-new'] = (a) => Ss.sheet(a.dataset.b || '');
  V.actions['sess-edit'] = (a) => Ss.sheet('', a.dataset.id);

  /* ---------- «اقترح ميعاد تاني» (notes63 B3): a member suggests another time, a planner picks one ----------
     Two own keys on the session doc, written as `going` is (D.update → doc_merge): alt {uid: ISO} (one each, a new
     one replaces it) and altAt {uid: ISO} (when). Guard 20261212020000_session_alt.sql: own keys only, a new `alt`
     in the future; a planner may only take them off (a move clears them all, in the sheet's save above). */
  const tOk = (iso) => typeof iso === 'string' && !isNaN(new Date(iso));
  // the ones still open: a member's, a time to come, not the session's own time
  Ss.alts = (s) => Object.entries((s && s.alt) || {}).filter(([u, iso]) => tOk(iso) && S.members.has(u) && new Date(iso).getTime() > Date.now() && new Date(iso).getTime() !== new Date(s.start).getTime());
  Ss.myAlt = (s) => {
    const x = ((s && s.alt) || {})[S.me];
    return tOk(x) && new Date(x).getTime() > Date.now() ? x : null;
  };
  // by the minute: the most suggested first, then the soonest
  Ss.altGroupsOf = (s) => {
    const g = new Map();
    for (const [u, iso] of Ss.alts(s)) {
      const k = Math.floor(new Date(iso).getTime() / 60e3);
      if (!g.has(k)) g.set(k, { at: new Date(k * 60e3).toISOString(), us: [] });
      g.get(k).us.push(u);
    }
    return [...g.values()].sort((x, y) => y.us.length - x.us.length || x.at.localeCompare(y.at));
  };
  // the planner's card: each suggested time, counted, with faces; a tap opens the edit sheet with it filled in
  Ss.altGroups = (s) => {
    if (!Ss.on(s) || !canPlan(s.b) || !D.canWrite()) return '';
    const gs = Ss.altGroupsOf(s);
    if (!gs.length) return '';
    const row = (g) => {
      const n = g.us.length;
      const when = esc(Ss.when(g.at));
      const t = n > 1 ? L(`${L.num(n)} اقترحوا ⁨${when}⁩`, `${n} suggested ⁨${when}⁩`, `${L.num(n)} اقترحوا ⁨${when}⁩`) : L(`اقتراح ⁨${esc(D.name(g.us[0]))}⁩: ⁨${when}⁩`, `⁨${esc(D.name(g.us[0]))}⁩ suggested ⁨${when}⁩`, `اقتراح ⁨${esc(D.name(g.us[0]))}⁩: ⁨${when}⁩`);
      return `<button type="button" class="ss-alt-g" data-act="sess-alt-pick" data-id="${esc(s.id)}" data-at="${esc(g.at)}"><span class="ss-avs" aria-hidden="true">${g.us.slice(0, 3).map((u) => D.avatar(u, 'sm')).join('')}</span><span class="ss-alt-t">${t}</span>${icon('fwd', 'flip-rtl')}</button>`;
    };
    return `<div class="ss-alts"><small class="ss-alts-h">${L('مواعيد تانية اتقترحت — دوس على واحد تنقل له الجلسة', 'Other times suggested — tap one to move the session', 'مواعيد أخرى مقترحة — اضغط على واحد لتنقل الجلسة إليه')}</small>${gs.slice(0, 3).map(row).join('')}</div>`;
  };
  // a member's card: a pill after «مش هقدر», else a quiet link under the segment; my suggestion once I sent one
  Ss.altMine = (s) => {
    if (!Ss.on(s) || !D.canWrite() || canPlan(s.b)) return '';
    const mine = Ss.myAlt(s);
    const a = `data-act="sess-alt" data-id="${esc(s.id)}"`;
    if (mine) return `<button type="button" class="ss-alt-link mine" ${a}>${icon('clock')}<span>${L(`اقتراحك: ⁨${esc(Ss.when(mine))}⁩`, `Your suggestion: ⁨${esc(Ss.when(mine))}⁩`, `اقتراحك: ⁨${esc(Ss.when(mine))}⁩`)}</span><u>${L('غيّره', 'Change', 'غيّره')}</u></button>`;
    if (Ss.mine(s) === 0) return `<button type="button" class="btn ghost ss-alt-btn" ${a}>${icon('clock')}${L('اقترح ميعاد تاني', 'Suggest another time', 'اقترح موعدًا آخر')}</button>`;
    return `<button type="button" class="ss-alt-link" ${a}>${L('الميعاد مش مناسبك؟ اقترح ميعاد تاني', "Time doesn't suit you? Suggest another", 'الموعد لا يناسبك؟ اقترح موعدًا آخر')}</button>`;
  };
  // the picker: a day and a time in the phone's own time, stored ISO
  Ss.altSheet = (id) => {
    const s = S.sessions.get(id);
    if (!s || !live(s) || !Ss.on(s) || !D.canWrite()) return;
    const book = S.books.get(s.b);
    const mine = Ss.myAlt(s);
    const d0 = mine ? new Date(mine) : (() => {
      const d = new Date(s.start);
      d.setDate(d.getDate() + 1);
      return d;
    })();
    return V.sheet({
      title: `🕘 ${L('اقترح ميعاد تاني', 'Suggest another time', 'اقترح موعدًا آخر')}`,
      cls: 'ss-sheet ss-alt-sheet',
      html: `<form id="sa-form" class="form">
        <p class="ss-sbk">${V.cover(book, 'xs')}<b dir="auto">${esc(book.title)}</b></p>
        <p class="ss-alt-now">${L(`الجلسة دلوقتي: ⁨${esc(Ss.when(s.start))}⁩`, `The session now: ⁨${esc(Ss.when(s.start))}⁩`, `الجلسة الآن: ⁨${esc(Ss.when(s.start))}⁩`)}</p>
        <div class="ss-dt"><span><label for="sa-day">${L('اليوم', 'Day', 'اليوم')}</label><input id="sa-day" type="date" required min="${U.today()}" value="${U.dkey(d0)}"></span><span><label for="sa-time">${L('الساعة', 'Time', 'الساعة')}</label><input id="sa-time" type="time" required value="${timeOf(d0)}"></span></div>
        <small class="muted">${L('بتوقيت موبايلك. اللي بيخطط للكتاب هيشوف اقتراحك ويقدر ينقل الجلسة له.', "In your phone's time. Whoever plans the book will see it and can move the session.", 'بتوقيت هاتفك. سيرى مخطط الكتاب اقتراحك ويستطيع نقل الجلسة إليه.')}</small>
        <small class="ss-err" id="sa-past" role="alert" hidden>${L('اختار ميعاد لسه جاي', 'Pick a time still to come', 'اختر موعدًا قادمًا')}</small>
        <small class="ss-err" id="sa-ferr" role="alert" hidden>${L('الاقتراح ماتبعتش. اتأكد من النت وجرّب تاني.', "The suggestion wasn't sent. Check your connection and try again.", 'لم يُرسل الاقتراح. تأكد من اتصالك وحاول مجددًا.')}</small>
        <div class="row-btns foot"><button class="btn" data-save>${icon('check')}${L('ابعت الاقتراح', 'Send the suggestion', 'أرسل الاقتراح')}</button></div>
      </form>`,
      onMount: (body, api) => {
        const past = body.querySelector('#sa-past'), ferr = body.querySelector('#sa-ferr'), save = body.querySelector('[data-save]');
        body.addEventListener('input', () => (past.hidden = true));
        body.addEventListener('submit', async (e) => {
          e.preventDefault();
          if (save.disabled) return;
          ferr.hidden = true;
          const day = body.querySelector('#sa-day').value, time = body.querySelector('#sa-time').value;
          const at = new Date(`${day}T${time || '20:00'}`);
          if (!day || isNaN(at)) return body.querySelector('#sa-day').focus();
          if (at.getTime() <= Date.now() + 60e3) return void (past.hidden = false);
          save.disabled = true;
          try {
            await D.update('sessions/' + s.id, { alt: { [S.me]: at.toISOString() }, altAt: { [S.me]: U.nowIso() } });
          } catch (err) {
            save.disabled = false;
            ferr.hidden = false;
            return;
          }
          api.close();
          U.toast(L('اقتراحك اتبعت ✓', 'Suggestion sent ✓', 'أُرسل اقتراحك ✓'));
        });
      },
    });
  };
  V.actions['sess-alt'] = (a) => Ss.altSheet(a.dataset.id);
  V.actions['sess-alt-pick'] = (a) => {
    const s = S.sessions.get(a.dataset.id);
    if (!s) return;
    if (!canPlan(s.b)) return V.noRole();
    Ss.sheet('', s.id, a.dataset.at);
  };
  // «الجديد ليك», for the book's planners: one line per member's open suggestion (nouns, no gendered verb)
  Ss.altItems = () => {
    const out = [];
    for (const s of Ss.upcoming()) {
      if (!Ss.on(s) || !canPlan(s.b)) continue;
      const when = (s && s.altAt) || {};
      for (const [u, iso] of Ss.alts(s)) if (u !== S.me) out.push({ t: tOk(when[u]) ? when[u] : s.changedAt || s.at, kind: 'sessalt', who: u, b: s.b, book: S.books.get(s.b), x: { s, at: iso } });
    }
    return out;
  };
  Ss.altLine = (x, who, title) => L(`اقتراح ميعاد تاني لجلسة ${title} من ${who}: ${Ss.whenLong(x.at)} 🕘`, `${who} suggested another time for the ${title} session: ${Ss.whenLong(x.at)} 🕘`, `اقتراح موعد آخر لجلسة ${title} من ${who}: ${Ss.whenLong(x.at)} 🕘`);

  /* ---------- news and «الجديد ليك» ---------- */
  // a new one (when it was made) and a cancelled one (when it was cancelled); an answer makes no line
  Ss.events = () => {
    const out = [];
    for (const s of Ss.all()) {
      if (s.at) out.push({ t: s.at, kind: 'sess', u: s.by, s, cx: false });
      if (!Ss.on(s) && s.changedAt) out.push({ t: s.changedAt, kind: 'sess', u: s.cby || s.by, s, cx: true });
    }
    return out;
  };
  Ss.newsWhat = (x) => (x.cx ? L(`• الجلسة اللي كانت ${Ss.whenLong(x.s.start)} اتلغت`, `cancelled the session on ${Ss.whenLong(x.s.start)}`, `• أُلغيت الجلسة التي كانت ${Ss.whenLong(x.s.start)}`) : L(`• جلسة جديدة ${Ss.whenLong(x.s.start)} 🎧`, `set a session for ${Ss.whenLong(x.s.start)} 🎧`, `• جلسة جديدة ${Ss.whenLong(x.s.start)} 🎧`));
  // nouns, no gendered verb about a member («إلغاء … من سارة»)
  Ss.inboxLine = (x, who, title) => (x.cx ? L(`إلغاء جلسة ${title} (${Ss.whenLong(x.s.start)}) من ${who}`, `${who} cancelled the ${title} session (${Ss.whenLong(x.s.start)})`, `إلغاء جلسة ${title} (${Ss.whenLong(x.s.start)}) من ${who}`) : L(`جلسة جديدة في ${title} من ${who}: ${Ss.whenLong(x.s.start)} 🎧`, `${who} set a session for ${title}: ${Ss.whenLong(x.s.start)} 🎧`, `جلسة جديدة في ${title} من ${who}: ${Ss.whenLong(x.s.start)} 🎧`));

  /* ---------- export: lines (no link) ---------- */
  Ss.record = (s) => {
    const w = wirdOf(s);
    return { id: s.id, key: s.b, start: s.start, w: w ? w.n : 0, note: s.note || '', by: s.by, name: D.name(s.by), status: Ss.on(s) ? 'on' : 'cancelled', going: Ss.going(s).length, me: Ss.mine(s) === 1 ? 1 : Ss.mine(s) === 0 ? 0 : null };
  };
  Ss.line = (x) => [`🎧 ${Ss.whenLong(x.start)}`, x.w ? wordW({ n: x.w }) : '', x.note ? `«${x.note}»` : '', L(`من ${x.name}`, `by ${x.name}`, `من ${x.name}`), x.status === 'cancelled' ? L('اتلغت', 'cancelled', 'أُلغيت') : L(`جايين: ${L.num(x.going)}`, `coming: ${x.going}`, `الحاضرون: ${L.num(x.going)}`)].filter(Boolean).join(' — ');
  Ss.forBook = (b) => Ss.all().filter((s) => s.b === b).sort((x, y) => String(x.start).localeCompare(String(y.start)));

  /* ---------- the reminder: 15 minutes before, on phones that said «جاي» ---------- */
  // one Android id per circle and session, far from the daily reminders' 4242…4263; what this phone scheduled is
  // kept in `sessRem` ({'<circle>|<session>': {id, at}}) so a change, a cancel or «مش هقدر» takes it off
  const BEFORE = 15 * 60e3;
  const circleId = () => (P.circle && P.circle() && P.circle().id) || '';
  const nid = (k) => 50000 + (U.hash(k) % 1000000);
  const LN = () => (P.native ? P.plugin('LocalNotifications') : null);
  // lastKey: the reminders wanted, all scheduled (nothing to do while it stays); waitKey: the same, refused permission
  // (tried again, without asking, once the permission is given: checked at most every 3 s and on coming back to the app)
  let syncing = false, again = false, lastKey = '', waitKey = '', waitAt = 0;
  Ss.sync = async () => {
    const ln = LN();
    if (!ln || !S.loaded || !S.loaded.sessions || !S.loaded.books || (D.fresh && !D.fresh())) return;
    if (syncing) return void (again = true);
    const c = circleId();
    if (!c) return;
    const want = new Map();
    const now = Date.now();
    for (const s of Ss.all()) {
      const at = new Date(s.start).getTime() - BEFORE;
      if (Ss.on(s) && Ss.mine(s) === 1 && at > now) want.set(`${c}|${s.id}`, { s, at });
    }
    const had = U.store.get('sessRem', {}) || {};
    const key = JSON.stringify([...want].map(([k, x]) => [k, x.at, x.s.b])) + L.lang();
    if (key === lastKey) return;
    if (key === waitKey && (Date.now() - waitAt < 3000 || !ln.checkPermissions)) return;
    syncing = true;
    try {
      if (key === waitKey) {
        waitAt = Date.now();
        const p = await ln.checkPermissions().catch(() => null);
        if (!p || p.display !== 'granted') return;
      }
      const drop = [], add = [];
      const next = {};
      for (const [k, x] of Object.entries(had)) {
        if (!k.startsWith(c + '|')) next[k] = x; // another circle's: left alone
        else if (!want.has(k) || want.get(k).at !== x.at) drop.push({ id: x.id });
      }
      for (const [k, x] of want) {
        const id = nid(k);
        next[k] = { id, at: x.at };
        if (!had[k] || had[k].at !== x.at || drop.some((d) => d.id === id)) {
          const book = S.books.get(x.s.b);
          add.push({
            id,
            title: L(`جلسة ⁨${book.title}⁩ بعد ربع ساعة 🎧`, `⁨${book.title}⁩ session in 15 minutes 🎧`, `جلسة ⁨${book.title}⁩ بعد ربع ساعة 🎧`),
            body: L(`الساعة ${Ss.clock(x.s.start)} — افتح المجلس وادخل الجلسة`, `At ${Ss.clock(x.s.start)} — open the Majlis to join`, `الساعة ${Ss.clock(x.s.start)} — افتح المجلس وادخل الجلسة`),
            isExactNotification: false,
            schedule: { at: new Date(x.at), allowWhileIdle: true },
          });
        }
      }
      if (drop.length) await ln.cancel({ notifications: drop }).catch(() => {});
      let all = true;
      if (add.length) {
        const perm = ln.requestPermissions ? await ln.requestPermissions().catch(() => ({ display: 'granted' })) : { display: 'granted' };
        if (perm && perm.display === 'granted') await ln.schedule({ notifications: add });
        else {
          all = false;
          for (const n of add) delete next[Object.keys(next).find((k) => next[k].id === n.id)];
        }
      }
      U.store.set('sessRem', next);
      // kept only when every reminder wanted is scheduled; refused, it is tried again once the permission is given
      if (all) (lastKey = key), (waitKey = '');
      else (waitKey = key), (waitAt = Date.now());
    } catch (e) {
      console.warn('session reminder', e);
    } finally {
      syncing = false;
      if (again) (again = false), setTimeout(Ss.sync, 0);
    }
  };
  // every reminder this phone scheduled for a session (sign-out)
  Ss.clearAll = async () => {
    const had = U.store.get('sessRem', {}) || {};
    const ids = Object.values(had).map((x) => ({ id: x.id }));
    U.store.set('sessRem', {});
    lastKey = waitKey = '';
    const ln = LN();
    if (ln && ids.length) await ln.cancel({ notifications: ids }).catch(() => {});
  };
  V.after = V.after || [];
  V.after.push(() => Ss.sync());
  D.onChange && D.onChange(() => Ss.sync());
  document.addEventListener('visibilitychange', () => !document.hidden && Ss.sync()); // back from the phone's Settings
  const R = A.Remind;
  if (R && R.beforeSignOut) {
    const before = R.beforeSignOut;
    R.beforeSignOut = () => Promise.all([before(), Ss.clearAll().catch(() => {})]);
  }
})();
