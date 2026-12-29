/* Standalone app: sign-in by email code, circles (create / join by invite / switch), members, settings extras. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, P } = A;
  const esc = U.esc;
  const icon = U.icon;
  const Auth = (A.Auth = {});
  const app = () => document.getElementById('app');
  /* What waits on this phone to reach the server, in every circle (sign-out empties them all): reading pages
     (outbox:<circle>), inked pages (inkOut:<circle>:<me> and the old inkOut:<me>, which moves into the open circle)
     and queued reactions (rxQueue:<circle>:<me> and the old rxQueue:<me>). What waits in a circle other than the open
     one only goes out from there: `in[<circle>] = {pages, ink, rx}` (`away` = those pages, as before). */
  Auth.waiting = () => {
    // the circles screen at start (a remembered circle that removed me) has no S.me yet: the signed-in user's id
    // (notes67 bug climb)
    const me = S.me || Auth.uid || '';
    const cur = ((P.circle && P.circle()) || A.CIRCLE || {}).id || '';
    let ink = 0, rx = 0, pages = 0, away = 0, cuts = 0, box = 0;
    const inC = {};
    const add = (cid, k, n) => {
      if (!n || !cid || cid === cur) return;
      const o = inC[cid] || (inC[cid] = { pages: 0, ink: 0, rx: 0, cuts: 0 });
      o[k] += n;
    };
    // `<kind>:<circle>:<me>` → the circle; the old `<kind>:<me>` → the open one
    const cidOf = (key, kind) => (key === kind + ':' + me ? cur : key.slice(kind.length + 1, -(me.length + 1)));
    try {
      for (const k of Object.keys(localStorage)) {
        if (!me || !k.startsWith('qs:')) continue;
        const key = k.slice(3);
        if (key === 'rxQueue:' + me || (key.startsWith('rxQueue:') && key.endsWith(':' + me))) {
          const n = (U.store.get(key, []) || []).length;
          rx += n;
          add(cidOf(key, 'rxQueue'), 'rx', n);
        } else if (key === 'inkOut:' + me || (key.startsWith('inkOut:') && key.endsWith(':' + me))) {
          const n = Object.keys(U.store.get(key, null) || {}).length;
          ink += n;
          add(cidOf(key, 'inkOut'), 'ink', n);
        } else if (key.startsWith('outbox:') && D.outboxCount) {
          const n = D.outboxCount(key);
          // a deduction («شيل من المقروء», {b, n: -k, day}) has no pages: counted on its own (notes67 bug climb r7)
          const x = D.outboxCuts ? D.outboxCuts(key) : 0;
          pages += n;
          cuts += x;
          const cid = key.slice(7);
          if (cid !== cur) {
            away += n;
            add(cid || '?', 'pages', n);
            add(cid || '?', 'cuts', x);
          } else box = (U.store.get(key, []) || []).length; // any entry in the open circle's box: sign-out tries to send it
        }
      }
    } catch (e) {}
    return { pages, away, ink, rx, cuts, box, in: inC };
  };

  // o.chars: three of the app's characters sit on the card's top edge (sign-in, circles); no words
  const CHARS = ['🦊', '🦉', '🐢'];
  const seat = () => `<div class="ob-chars" aria-hidden="true">${CHARS.map((e) => (A.Lot ? `<i class="lot" data-lot="${A.Lot.code(e)}" data-key="obc-${A.Lot.code(e)}" data-fb="${e}"></i>` : `<span>${e}</span>`)).join('')}</div>`;
  // o.top: the theme and language buttons, in the page's top corner (not on the card)
  const shell = (inner, o = {}) => `<div class="onboard${o.chars ? ' has-chars' : ''}">${o.top ? topBtns() : ''}<div class="ob-art" aria-hidden="true"><span class="star8 gold big"></span><span class="star8 lapis"></span><span class="star8 jade sm"></span><span class="star8 rubric xs"></span></div>
    <div class="ob-card">${o.chars ? seat() : ''}${inner}</div>${o.after ? `<div class="ob-after">${o.after}</div>` : ''}</div>`;
  const paint = (html) => {
    app().innerHTML = html;
    if (A.Lot) A.Lot.mount(app());
  };
  const topBtns = () => `<div class="ob-top">${A.V.themeBtn('data-auth="theme"')}<button class="ib lang" data-auth="lang" aria-label="${L('English', 'العربية')}">${L('EN', 'ع')}</button></div>`;
  // the join screen (v-home.js, V.screens.onboard) has the same two buttons in the same corner (first-o-1)
  Auth.topBtns = topBtns;

  /* Invite links look like …/#join-abc123def456; an invite to one book: …/?b=<book id>#join-abc123def456 (the book
     before the hash, so older apps still read the code). The book waits in pendingJoinBook with the code. */
  const bookOf = (s) => {
    const m = String(s || '').match(/[?&]b=([A-Za-z0-9_-]{1,64})(?:[&#]|$)/);
    return m ? m[1] : null;
  };
  const noBook = () => location.pathname + location.search.replace(/([?&])b=[^&#]*&?/, '$1').replace(/[?&]$/, '');
  const inviteCode = (hash) => (hash || '').match(/^#join-([a-z0-9]{6,32})$/i);
  const openInApp = (code, book) => {
    if (!code || P.native || !/Android/i.test(navigator.userAgent)) return '';
    const url = `naqrasawa://invite/${book ? '?b=' + encodeURIComponent(book) : ''}#join-${code}`;
    return `<a class="btn ghost full" href="${esc(url)}">${L('افتح في التطبيق', 'Open in app', 'افتح في التطبيق')}</a>`;
  };
  Auth.readInvite = (link = location) => {
    const m = inviteCode(link.hash);
    if (m) {
      U.store.set('pendingJoin', m[1].toLowerCase());
      U.store.set('pendingJoinBook', bookOf(link.search));
      if (link === location) history.replaceState(null, '', noBook());
    }
    return U.store.get('pendingJoin', null);
  };

  /* ---------- sign in ---------- */
  // Resume only a recently requested code. The digits themselves never leave the input.
  let authState = {};
  const pendingCode = () => {
    const s = U.store.get('pendingCode', null);
    if (s && s.sent && s.email && Date.now() - s.at < 15 * 60000) return s;
    U.store.del('pendingCode');
    return {};
  };
  Auth.signIn = (state = pendingCode()) => {
    authState = state;
    const invited = U.store.get('pendingJoin', null);
    paint(shell(`
      <h1>${L('نقرأ سوا', 'Read Together')}</h1>
      ${/* notes67 UI climb area 9 r4 #3: on the code step the line under the name says the task (the tagline stays on
        the email step; an invite's line stays on both, the task under it) */ ''}${invited || !state.sent ? `<small class="eyebrow">${invited ? L('عندك دعوة لحلقة قراية 🎉', 'You have an invitation to a reading circle 🎉', 'لديك دعوة إلى حلقة قراءة 🎉') : L('حلقة قراية لصحابك وعيلتك', 'A reading circle for friends and family', 'حلقة قراءة لأصدقائك وعائلتك')}</small>` : ''}
      ${state.sent ? `<p class="ob-task">${L('اكتب الكود اللي وصلك', 'Enter the code we sent', 'اكتب الرمز الذي وصلك')}</p>` : ''}
      ${openInApp(invited, U.store.get('pendingJoinBook', null))}
      ${state.sent
        ? `<p class="lead">${L('بعتنا الكود على', 'Code sent to', 'أرسلنا الرمز إلى')} <b class="ob-mail" dir="ltr">${esc(state.email)}</b></p>
          <form id="auth-code" class="ob-form">
            <label for="auth-otp" class="vh">${L('اكتب الكود', 'Type the code', 'اكتب الرمز')}</label>
            <div class="otp-box">
              <input id="auth-otp" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required dir="ltr" class="otp" spellcheck="false" aria-describedby="auth-otp-help">
              <div class="otp-cells" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
            </div>
            ${/* notes67 UI climb area 9 r2 #5: «ادخل» right under the boxes it sends, then the help, then the two pills */ ''}
            <button class="btn big full wait" type="submit">${L('ادخل', 'Sign in')}</button>
            <p class="muted sm ob-help" id="auth-otp-help">${P.native
              // the email's link can't sign in the Android app (it opens the browser, which never asked for it): the code only
              ? L('مش لاقيه؟ بص في الرسايل المزعجة.', "Can't find it? Check spam.", 'لم تجده؟ ابحث في الرسائل المزعجة.')
              : L('مش لاقيه؟ بص في الرسايل المزعجة، أو دوس اللينك اللي فيه.', "Can't find it? Check spam, or tap the link in it.", 'لم تجده؟ ابحث في الرسائل المزعجة، أو اضغط الرابط الذي فيه.')}</p>
            <div class="row-btns ob-pair"><button type="button" class="btn ghost sm" data-auth="back">${L('غيّر الإيميل', 'Change email', 'غيّر البريد الإلكتروني')}</button><button type="button" class="btn ghost sm" data-auth="resend" id="auth-resend">${L('ابعت تاني', 'Resend', 'أعد الإرسال')}</button></div>
          </form>`
        : `<form id="auth-email" class="ob-form">
            <label for="auth-mail">${L('إيميلك', 'Your email', 'بريدك الإلكتروني')}</label>
            <input id="auth-mail" type="email" inputmode="email" autocomplete="email" required dir="ltr" value="${esc(state.email || '')}" placeholder="name@example.com">
            <button class="btn big full${state.email ? '' : ' wait'}" type="submit">${L('ابعتلي الكود', 'Send me a code', 'أرسل لي الرمز')}</button>
          </form>`}
      ${!state.sent ? A.GoogleAccount?.login() || '' : ''}
      <p class="err-t" id="auth-err" hidden></p>`, { chars: true, top: true }));
    const f = app().querySelector('form');
    otpDraw();
    setTimeout(() => f.querySelector('input').focus(), 50);
  };
  /* The code is one input (so paste and the phone's code suggestion work) drawn as six boxes, one digit each. */
  const otpDraw = () => {
    const inp = document.getElementById('auth-otp');
    const cells = inp && inp.parentNode.querySelector('.otp-cells');
    if (!cells) return;
    const v = inp.value;
    const n = Math.max(6, v.length);
    if (cells.children.length !== n) cells.innerHTML = '<i></i>'.repeat(n);
    const focused = document.activeElement === inp;
    [...cells.children].forEach((c, i) => {
      c.textContent = v[i] || '';
      c.classList.toggle('on', focused && i === Math.min(v.length, n - 1));
      c.classList.toggle('full', !!v[i]);
    });
  };
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'auth-otp') return;
    // Arabic-Indic digits typed on an Arabic keyboard count as digits; anything else (spaces, dashes) goes
    const v = e.target.value.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').slice(0, 10);
    if (v !== e.target.value) e.target.value = v;
    otpDraw();
  });
  /* climb 52 r7: a form's button rests in the quiet «not yet» look (.wait: a soft surface, grey words, a shallow lip)
     while its box is empty, and turns into the blue button once it holds something to send: an email, six digits of
     the code, an invite, a circle's name. It still works the same when tapped (the form asks for what is missing). */
  const READY = { 'auth-mail': (i) => /\S+@\S+\.\S+/.test(i.value), 'auth-otp': (i) => i.value.length >= 6, 'cj-code': (i) => !!i.value.trim(), 'cn-name': (i) => !!i.value.trim() };
  document.addEventListener('input', (e) => {
    const ok = READY[e.target.id];
    const btn = ok && e.target.form && e.target.form.querySelector('button:not([type=button])');
    if (btn) btn.classList.toggle('wait', !ok(e.target));
  });
  // the invite box: the page's direction while empty (its placeholder on the page's side), left-to-right once a link
  // or code is in it
  document.addEventListener('input', (e) => {
    if (e.target.id !== 'cj-code') return;
    if (e.target.value) e.target.dir = 'ltr';
    else e.target.removeAttribute('dir');
  });
  document.addEventListener('focusin', (e) => e.target.id === 'auth-otp' && otpDraw());
  document.addEventListener('focusout', (e) => e.target.id === 'auth-otp' && setTimeout(otpDraw));
  const authErr = (msg) => {
    const el = document.getElementById('auth-err');
    if (el) {
      el.textContent = msg;
      el.hidden = false;
    }
  };
  const changeEmail = () => {
    U.store.del('pendingCode');
    Auth.signIn({ email: authState.email });
  };
  document.addEventListener('submit', async (e) => {
    if (e.target.id === 'auth-email') {
      e.preventDefault();
      if (e.target.querySelector('button').disabled) return;
      const email = e.target.querySelector('#auth-mail').value.trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return authErr(L('اكتب إيميل صحيح', 'Enter a valid email', 'اكتب بريدًا إلكترونيًا صحيحًا'));
      const btn = e.target.querySelector('button');
      btn.disabled = true;
      try {
        await P.sendCode(email);
        authState = { email, sent: true, at: Date.now() };
        U.store.set('pendingCode', authState);
        Auth.signIn(authState);
      } catch (er) {
        btn.disabled = false;
        authErr(/rate|seconds|too many/i.test(er.message || '') ? L('استنى دقيقة قبل ما تطلب كود تاني', 'Wait a minute before asking for another code', 'انتظر دقيقة قبل أن تطلب رمزًا آخر') : L('مقدرتش أبعت الكود. اتأكد من النت وجرّب تاني.', "Couldn't send the code. Check your connection and try again.", 'تعذّر إرسال الرمز. تأكد من اتصالك وحاول مجددًا.'));
      }
    }
    if (e.target.id === 'auth-code') {
      e.preventDefault();
      const code = e.target.querySelector('#auth-otp').value.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
      if (code.length < 6) return authErr(L('الكود ناقص', 'That code is too short', 'الرمز ناقص'));
      const btn = e.target.querySelector('button[type=submit]');
      btn.disabled = true;
      try {
        const session = await P.verifyCode(authState.email, code);
        Auth.enter(session);
      } catch (er) {
        btn.disabled = false;
        authErr(L('الكود غلط أو خلص وقته. اطلب كود جديد.', 'Wrong or expired code. Ask for a new one.', 'الرمز خاطئ أو انتهت صلاحيته. اطلب رمزًا جديدًا.'));
      }
    }
    if (e.target.id === 'circle-new') {
      e.preventDefault();
      const name = e.target.querySelector('#cn-name').value.trim();
      const btn = e.target.querySelector('button');
      btn.disabled = true;
      try {
        const c = await P.createCircle(name);
        U.store.set('circle', c.id);
        location.reload();
      } catch (er) {
        btn.disabled = false;
        U.toast(L('مقدرتش أعمل الحلقة. جرّب تاني.', "Couldn't create the circle. Try again.", 'تعذّر إنشاء الحلقة. حاول مجددًا.'), 'warn');
      }
    }
    if (e.target.id === 'circle-join') {
      e.preventDefault();
      const raw = e.target.querySelector('#cj-code').value.trim();
      const m = raw.match(/join-([a-z0-9]{6,32})/i) || raw.match(/^([a-z0-9]{6,32})$/i);
      if (!m) return U.toast(L('الكود أو اللينك مش صح', "That code or link doesn't look right", 'الرمز أو الرابط غير صحيح'), 'warn');
      if ((await Auth.join(m[1].toLowerCase(), bookOf(raw))) === 'net') Auth.netToast();
    }
  });
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-auth]');
    if (!b) return;
    const a = b.dataset.auth;
    if (a === 'lang' || a === 'theme') {
      if (a === 'lang') L.toggle();
      else A.V.toggleTheme();
      if (document.getElementById('auth-email') || document.getElementById('auth-code')) Auth.signIn(authState);
      else if (document.querySelector('.circles-pick')) Auth.circlesScreen(Auth._circles || []);
      else if (document.querySelector('.onboard.join') && V.redrawJoin) V.redrawJoin();
    } else if (a === 'google' || a === 'google-link') {
      await A.GoogleAccount.start(e.target.closest('[data-auth]'), a === 'google-link');
    } else if (a === 'back') {
      changeEmail();
    } else if (a === 'resend') {
      if (Date.now() - (authState.at || 0) < 60000) return U.toast(L('استنى دقيقة قبل ما تطلب تاني', 'Wait a minute before resending', 'انتظر دقيقة قبل أن تطلب مجددًا'));
      try {
        await P.sendCode(authState.email);
        authState.at = Date.now();
        if (authState.sent) U.store.set('pendingCode', authState);
        U.toast(L('بعتنا كود جديد', 'New code sent', 'أرسلنا رمزًا جديدًا'));
      } catch (er) {
        U.toast(L('مقدرتش أبعت', "Couldn't send", 'تعذّر الإرسال'), 'warn');
      }
    } else if (a === 'delete-account') {
      V.actions['delete-account']();
    } else if (a === 'signout') {
      // What waits only on this phone (no connection) would be lost — signing out empties it: reading (the
      // outbox, any circle), ink (inkOut:<circle>:<me>, any circle) and reactions (rxQueue:<circle>:<me>). Try once
      // more, then ask. It also deletes the files of private books kept only on this phone (D.localOnlyCount).
      let w = Auth.waiting();
      const files = D.localOnlyCount ? await D.localOnlyCount() : 0;
      // the open circle's box is tried whenever it holds anything: a deduction alone ({b, n: -1, day}) has no pages
      // (notes67 bug climb r7)
      if (w.pages || w.box || w.cuts || w.ink || w.rx || files) {
        await Promise.all([D.flushOutbox && (w.pages || w.box) ? D.flushOutbox() : 0, A.Ink && A.Ink.sendNow && w.ink ? A.Ink.sendNow() : 0, V.rxFlush && w.rx ? V.rxFlush() : 0].map((x) => Promise.resolve(x).catch(() => {})));
        w = Auth.waiting();
        const rxN = (n) => L(`${L.num(n)} ${n === 1 || n > 10 ? 'تفاعل' : n === 2 ? 'تفاعلين' : 'تفاعلات'}`, `${n} reaction${n === 1 ? '' : 's'}`, `${L.num(n)} ${n === 1 || n > 10 ? 'تفاعل' : n === 2 ? 'تفاعلان' : 'تفاعلات'}`);
        const list = (o) => [
          o.pages ? L(`قراية ${L.count(o.pages, 'page')}`, `reading (${o.pages} pages)`, `قراءة ${L.count(o.pages, 'page')}`) : '',
          o.ink ? L(`خط إيدك على ${L.count(o.ink, 'page')}`, `your handwriting on ${o.ink} page${o.ink === 1 ? '' : 's'}`, `خط يدك على ${L.count(o.ink, 'page')}`) : '',
          o.rx ? rxN(o.rx) : '',
          o.cuts ? L('تعديل في عدد صفحات النهارده لسه ماتبعتش', 'a change to today’s page count not sent yet', 'تعديل في عدد صفحات اليوم لم يُرسل بعد') : '',
        ].filter(Boolean).join(L('، ', ', ', '، '));
        // what waits in another circle is named with its circle: it only goes out from there
        const other = Object.entries(w.in || {});
        const tot = other.reduce((t, [, o]) => ({ pages: t.pages + o.pages, ink: t.ink + o.ink, rx: t.rx + o.rx, cuts: t.cuts + (o.cuts || 0) }), { pages: 0, ink: 0, rx: 0, cuts: 0 });
        const here = list({ pages: w.pages - tot.pages, ink: w.ink - tot.ink, rx: w.rx - tot.rx, cuts: (w.cuts || 0) - tot.cuts });
        const cName = (cid) => {
          const c = (A.CIRCLES || []).find((x) => x.id === cid);
          return c && c.name ? `\u2068${esc(c.name)}\u2069` : L('حلقة تانية', 'another circle', 'حلقة أخرى');
        };
        const there = other.map(([cid, o]) => L(`في ${cName(cid)}: ${list(o)}`, `in ${cName(cid)}: ${list(o)}`, `في ${cName(cid)}: ${list(o)}`));
        const what = [here, ...there].filter(Boolean).join(L('؛ ', '; ', '؛ '));
        const open = other.length
          ? other.length === 1
            ? L(`اللي في ${cName(other[0][0])} بيتبعت لما تفتحها والنت شغال.`, `What waits in ${cName(other[0][0])} goes out when you open it online.`, `ما في ${cName(other[0][0])} يُرسل حين تفتحها والاتصال متاح.`)
            : L('اللي في كل حلقة بيتبعت لما تفتحها والنت شغال.', 'What waits in each circle goes out when you open it online.', 'ما في كل حلقة يُرسل حين تفتحها والاتصال متاح.')
          : '';
        const msg = [
          what ? L(`لسه ما اتحفظتش: ${what}.`, `Not saved yet: ${what}.`, `لم تُحفظ بعد: ${what}.`) : '',
          open,
          what ? L('لو خرجت دلوقتي هتضيع.', 'Signing out now loses them.', 'الخروج الآن يُضيّعها.') : '',
          files ? L(`ملفات كتبك لوحدك (${L.count(files, 'book')}) هتتمسح من الموبايل ده وهتختار الملف تاني. ملاحظاتك وتقدّمك محفوظين.`, `Your private books' files (${files}) leave this phone; you'll pick the file again. Notes and progress stay.`, `ستُحذف ملفات كتبك الخاصة (${L.count(files, 'book')}) من هذا الجهاز وستختار الملف مجددًا. ملاحظاتك وتقدّمك محفوظة.`) : '',
          L('تخرج برضه؟', 'Sign out anyway?', 'أتخرج على أي حال؟'),
        ].filter(Boolean).join(' ');
        if ((what || files) && !(await V.confirm(msg, L('اخرج برضه', 'Sign out anyway', 'اخرج على أي حال'), true))) return;
      }
      // Android app: stop the cheer/reply notifications, forget this phone on the server, empty the widget; the web:
      // this browser's push subscription goes (server and browser).
      if (A.Remind && A.Remind.beforeSignOut) await A.Remind.beforeSignOut();
      P.signOut();
    }
    else if (a === 'join-retry') {
      const code = U.store.get('pendingJoin', null);
      if (!code || b.disabled) return;
      b.disabled = true;
      const ok = await Auth.join(code, U.store.get('pendingJoinBook', null));
      b.disabled = false;
      if (ok === 'net') Auth.netToast();
      else if (ok === false && document.querySelector('.join-retry')) Auth.enter(Auth.session, true);
    } else if (a === 'join-later') {
      Auth.enter(Auth.session, true);
    }
    else if (a === 'pick') {
      U.store.set('circle', b.dataset.id);
      location.reload();
    }
  });

  /* Joins by the code (and, from an invite to one book, remembers the book to open: joinBook, see v-home.js).
     Only the server saying the code is wrong ('invite code not found', P0002) forgets it: false. No connection or
     any other failure keeps it (pendingJoin) for «جرّب تاني» and the next open: 'net'. */
  Auth.join = async (code, book) => {
    try {
      const c = await P.joinCircle(code);
      U.store.set('pendingJoin', null);
      U.store.set('pendingJoinBook', null);
      U.store.set('joinBook', book ? { c: c.id, b: book } : null);
      U.store.set('circle', c.id);
      U.store.set('justJoined', c.name);
      location.reload();
    } catch (er) {
      if (er && er.code === 'P0002') {
        U.store.set('pendingJoin', null);
        U.store.set('pendingJoinBook', null);
        U.toast(L('كود الدعوة ده مش شغال. اطلب لينك جديد من صاحب الحلقة.', "That invite code doesn't work. Ask the circle owner for a new link.", 'رمز الدعوة هذا لا يعمل. اطلب رابطًا جديدًا من صاحب الحلقة.'), 'warn');
        return false;
      }
      console.warn('join', er);
      U.store.set('pendingJoin', code);
      U.store.set('pendingJoinBook', book || null);
      return 'net';
    }
  };
  /* An invite to another circle while I'm already in one asks first (walks-a #14): «تنضم لـ⁨حلقة ج⁩؟» with «انضم» /
     «مش دلوقتي» (a link tapped by mistake made you a member). Resolves 'join' | 'no' | 'member' (I'm in it already:
     open it as before, no question) | false (a wrong code: forgotten, as Auth.join does). A first sign-up through a
     link and an invite to a circle I'm in are unchanged. `screen`: the app isn't drawn yet (on opening), so the
     question takes the whole screen; else a sheet. */
  Auth.askJoin = async (code, screen, unknown = false) => {
    let info = null;
    try {
      info = await P.inviteCircle(code);
    } catch (er) {
      U.store.set('pendingJoin', null);
      U.store.set('pendingJoinBook', null);
      U.toast(L('كود الدعوة ده مش شغال. اطلب لينك جديد من صاحب الحلقة.', "That invite code doesn't work. Ask the circle owner for a new link.", 'رمز الدعوة هذا لا يعمل. اطلب رابطًا جديدًا من صاحب الحلقة.'), 'warn');
      return false;
    }
    if (info && info.member) return 'member';
    /* n68 ٥٣: the faces of the circle I'm asked into (invite_circle's `faces`: character + first letter only, up to 5,
       and `count`). A database without them (older migration) shows no row. */
    const faces = (() => {
      const fs = info && Array.isArray(info.faces) ? info.faces.slice(0, 5) : [];
      const n = info && +info.count > 0 ? +info.count : fs.length;
      if (!fs.length) return '';
      const isChar = (e) => A.Play && A.Play.isChar ? A.Play.isChar(e) : !!e;
      const def = (A.Play && A.Play.DEFAULT) || '🐣';
      const av = fs
        .map((f, i) => {
          const col = (U.SPINES[i % U.SPINES.length] || ['#23408f'])[0];
          const e = f && typeof f.e === 'string' && isChar(f.e) ? f.e : '';
          const l = f && typeof f.l === 'string' ? f.l : '';
          const inner = e || !l ? `<span class="av-emo">${esc(e || def)}</span>` : `<span class="av-ch">${esc(l)}</span>`;
          return `<span class="av av-md" style="--c:${esc(col)}" aria-hidden="true">${inner}</span>`;
        })
        .join('');
      const more = n > fs.length ? `<span class="ob-more" dir="ltr" aria-hidden="true">+${L.num(n - fs.length)}</span>` : '';
      return `<div class="ob-faces"><span class="ob-fs">${av}${more}</span><small>${L.count(n, 'member')}</small></div>`;
    })();
    const cn =info && info.name ? `\u2068${esc(info.name)}\u2069` : '';
    const q = cn ? L(`تنضم لـ${cn}؟`, `Join ${cn}?`, `أتنضم إلى ${cn}؟`) : L('تنضم للحلقة دي؟', 'Join this circle?', 'أتنضم إلى هذه الحلقة؟');
    const help = L('دي حلقة تانية غير حلقتك. لو انضميت هتفتحها، وحلقتك بتفضل زي ما هي.', 'This is another circle. Joining opens it; your circle stays as it is.', 'هذه حلقة أخرى غير حلقتك. إن انضممت فستفتحها، وتبقى حلقتك كما هي.');
    const btns = `<div class="row-btns end"><button type="button" class="btn ghost" data-jq="no">${L('مش دلوقتي', 'Not now', 'ليس الآن')}</button><button type="button" class="btn" data-jq="join" autofocus>${L('انضم', 'Join', 'انضم')}</button></div>` + openInApp(code, U.store.get('pendingJoinBook', null));
    return new Promise((res) => {
      if (screen) {
        app().innerHTML = shell(`<div class="join-ask"><small class="eyebrow">${L('عندك دعوة لحلقة قراية 🎉', 'You have an invitation to a reading circle 🎉', 'لديك دعوة إلى حلقة قراءة 🎉')}</small><h1>${q}</h1>${faces}${unknown ? '' : `<p class="lead">${help}</p>`}${btns}</div>`, { top: true });
        app().querySelector('.join-ask').addEventListener('click', (e) => {
          const b = e.target.closest('[data-jq]');
          if (b) res(b.dataset.jq);
        });
        return;
      }
      let done = false;
      const api = V.sheet({
        title: L('دعوة لحلقة قراية 🎉', 'An invitation to a reading circle 🎉', 'دعوة إلى حلقة قراءة 🎉'),
        cls: 'join-ask-s',
        html: `<p class="lead join-q">${q}</p>${faces}<p class="muted">${help}</p>${btns}`,
        onMount: (body, a) =>
          body.addEventListener('click', (e) => {
            const b = e.target.closest('[data-jq]');
            if (!b) return;
            done = true;
            res(b.dataset.jq);
            a.close();
          }),
      });
      api.onClose = () => !done && res('no');
    });
  };
  // «مش دلوقتي»: the invite is forgotten (the link can be opened again)
  const dropInvite = () => {
    U.store.set('pendingJoin', null);
    U.store.set('pendingJoinBook', null);
  };
  const netLine = () => L('مقدرناش نوصل للحلقة دلوقتي. الدعوة لسه محفوظة.', "Couldn't reach the circle just now. Your invite is kept.", 'تعذّر الوصول إلى الحلقة الآن. دعوتك محفوظة.');
  const retryBtn = (cls) => `<button type="button" class="${cls}" data-auth="join-retry">${L('جرّب تاني', 'Try again', 'حاول مجددًا')}</button>`;
  Auth.netToast = () => U.toast(`<span>${netLine()}</span>${retryBtn('lnk undo')}`, 'undo');
  /* Opening the app with an invite and no connection: the invite stays, «جرّب تاني» here; with circles on this
     phone already, «بعدين» opens them (the invite is tried again on the next open). */
  Auth.joinRetry = () => {
    const mine = (U.store.get('circles:' + Auth.uid, null) || []).length;
    app().innerHTML = shell(`<div class="join-retry">
      <small class="eyebrow">${L('عندك دعوة لحلقة قراية 🎉', 'You have an invitation to a reading circle 🎉', 'لديك دعوة إلى حلقة قراءة 🎉')}</small>
      <h1>${L('مفيش نت', 'No connection', 'لا يوجد اتصال')}</h1>
      <p class="lead">${L('الدعوة لسه محفوظة.', 'Your invite is kept.', 'دعوتك محفوظة.')}</p>
      <div class="row-btns end">${mine ? `<button type="button" class="btn ghost" data-auth="join-later">${L('بعدين', 'Later', 'لاحقًا')}</button>` : ''}${retryBtn('btn')}</div>
    </div>`, { top: true });
  };

  /* An invite opened in a running tab or delivered by Android, including a cold launch. */
  async function openInvite(link) {
    if (!inviteCode(link.hash)) return;
    const code = Auth.readInvite(link);
    if (!Auth.uid) {
      const mail = document.getElementById('auth-mail');
      if (mail) Auth.signIn({ email: mail.value });
      return;
    }
    // A launch event can arrive while the first list of circles is still loading.
    if (!A.CIRCLES) return location.reload();
    const book = U.store.get('pendingJoinBook', null);
    const ans = A.CIRCLE ? await Auth.askJoin(code) : 'join';
    if (ans === false) return;
    if (ans === 'no') return dropInvite();
    if ((await Auth.join(code, book)) === 'net') Auth.netToast();
  }
  window.addEventListener('hashchange', () => openInvite(location));

  /* ---------- circles ---------- */
  // an envelope (the invite's tile on the circles screen; U.icon has none), drawn like U.icon's 24px strokes
  const MAIL = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m4 7.5 8 5.6 8-5.6"/></svg>';
  Auth.circlesScreen = (circles) => {
    Auth._circles = circles;
    paint(shell(`
      <div class="circles-pick">
      <h1>${L('الحلقات', 'Circles')}</h1>
      ${circles.length ? `<div class="clist">${circles.map((c) => `<button class="citem" data-auth="pick" data-id="${esc(c.id)}"><span class="star8 sm ${c.role === 'owner' ? 'gold' : 'lapis'}"></span><b dir="auto">${esc(c.name)}</b><small>${{ owner: L('صاحب الحلقة', 'Owner'), admin: L('مشرف', 'Admin'), member: L('عضو', 'Member') }[c.role] || ''}</small></button>`).join('')}</div>` : ''}
      ${/* notes67 UI climb area 9 r1 #3: each way in is its own edged panel led by a coloured icon tile (gold envelope:
        the invite, lapis ＋: a new circle), «أو» on the gap between them */ ''}
      <form id="circle-join" class="ob-form ob-opt opt-inv">
        <div class="opt-h"><i class="opt-ic" aria-hidden="true">${MAIL}</i><label for="cj-code">${L('عندك دعوة؟', 'Have an invite?', 'لديك دعوة؟')}</label></div>
        <div class="row"><input id="cj-code" autocomplete="off" placeholder="${L('الصق اللينك أو الكود', 'Paste the link or code', 'الصق الرابط أو الرمز')}"><button class="btn wait">${L('ادخل', 'Join', 'انضم')}</button></div>
      </form>
      <div class="ob-or" aria-hidden="true"><span>${L('أو', 'or', 'أو')}</span></div>
      <form id="circle-new" class="ob-form ob-opt opt-new">
        <div class="opt-h"><i class="opt-ic" aria-hidden="true">${icon('plus')}</i><label for="cn-name">${/* notes67 UI climb area 9 r2 #7: «أو» is the pill above it */ L('حلقة جديدة', 'New circle', 'حلقة جديدة')}</label></div>
        <div class="row"><input id="cn-name" dir="auto" maxlength="60" placeholder="${L('مثلا: حلقة العيلة', 'e.g. Family circle', 'مثلًا: حلقة العائلة')}" required><button class="btn wait">${L('اعمل', 'Create', 'أنشئ')}</button></div>
      </form>
      </div>`, { chars: true, top: true, after: `<button class="btn ghost sm ob-out" data-auth="signout">${icon('logout', 'flip-rtl')}${L('خروج', 'Sign out')}</button> <button class="lnk sm ob-del" data-auth="delete-account">${L('امسح حسابي', 'Delete my account', 'احذف حسابي')}</button>` }));
  };

  /* notes73 r7: out of a circle, my books and reading are in a circle of my own (settings.solo = me). Makes it the one
     to open next, and remembers the circle I left, for what still waits on this phone. */
  const myOwn = async (uid, left) => {
    const list = await P.myCircles(uid).catch(() => null);
    if (!list) return null;
    U.store.set('circles:' + uid, list);
    const map = await P.keptPlaces();
    const c = list.find((x) => x.id !== left && x.id === map[left]) || null; // where the server says it went, never a guess
    if (!c) return null;
    // another circle of mine is where I go on; my own place when there is none
    const next = list.find((x) => x.id !== left && x.id !== c.id) || c;
    U.store.set('circle', next.id);
    return Object.assign({ next }, c);
  };
  const keptLine = (name) => L(`كتبك وقراءتك وسلسلتك معاك في \u2068${esc(name)}\u2069.`, `Your books, reading and streak are with you in \u2068${esc(name)}\u2069.`, `كتبك وقراءتك وسلسلتك معك في \u2068${esc(name)}\u2069.`);
  /* Reading and ink that waited here for a circle I am out of go to my own place (same books, same ids there), where the
     server says that circle's things went (any phone can ask). Kept here until the new box holds them. */
  const takeWaiting = async (uid, list) => {
    const mine = new Set(list.map((c) => c.id)), box = [];
    for (const k of Object.keys(localStorage)) {
      const m = /^qs:(outbox:|inkOut:)([0-9a-f-]{36})(:.*)?$/.exec(k);
      if (m && !mine.has(m[2]) && (m[1] === 'outbox:' || m[3] === ':' + uid)) box.push([k.slice(3), m[1], m[2], m[3] || '']);
    }
    if (!box.length) return;
    const map = await P.keptPlaces();
    for (const [k, kind, from, tail] of box) {
      const was = U.store.get(k, null), to = map[from];
      if (!was || !to || !mine.has(to)) continue; // not known yet: it stays
      const t = kind + to + tail, had = U.store.get(t, null);
      const ids = new Set((Array.isArray(had) ? had : []).map((e) => e && e.id));
      const both = Array.isArray(was) ? (had || []).concat(was.filter((e) => !e.id || !ids.has(e.id))) : Object.assign({}, was, had || {});
      U.store.set(t, both);
      if (JSON.stringify(U.store.get(t, null)) === JSON.stringify(both)) U.store.del(k);
    }
    if (D.flushOutbox && D.canWrite && D.canWrite()) D.flushOutbox();
  };

  /* After sign-in: join pending invite, pick a circle, open it, start the app. */
  Auth.enter = async (session, later) => {
    U.store.del('pendingCode');
    const uid = session.user.id;
    Auth.uid = uid;
    Auth.email = session.user.email;
    Auth.session = session;
    const pending = Auth.readInvite();
    if (pending && !later) {
      // already in a circle: «تنضم لـ⁨…⁩؟» first (a first sign-up joins at once, as before)
      let known = U.store.get('circles:' + uid, null);
      if (!known) known = await P.myCircles(uid).catch(() => null);
      if (!known || known.length) {
        const ans = await Auth.askJoin(pending, true, !known);
        if (ans === 'no') dropInvite();
        if (ans === 'no' || ans === false) return Auth.enter(session, true);
      }
      const ok = await Auth.join(pending, U.store.get('pendingJoinBook', null));
      if (ok === 'net') return Auth.joinRetry();
      if (ok !== false) return;
    }
    // Use the remembered circle list right away; refresh it in the background.
    let circles = U.store.get('circles:' + uid, null);
    const fresh = P.myCircles(uid).then((list) => {
      U.store.set('circles:' + uid, list);
      return list;
    });
    // a circle just made or joined isn't in the remembered list yet: wait for the fresh one
    const want = U.store.get('circle', null);
    if (!circles || !circles.length || (want && !circles.some((c) => c.id === want))) {
      try {
        circles = await fresh;
      } catch (e) {
        circles = circles || [];
      }
    } else
      fresh
        .then((list) => {
          A.CIRCLES = list;
          const cur = A.CIRCLE && list.find((c) => c.id === A.CIRCLE.id);
          if (A.CIRCLE && !cur && P.onKicked) P.onKicked();
        })
        .catch(() => {});
    A.CIRCLES = circles;
    if (!circles.length) return Auth.circlesScreen([]);
    const cur = circles.find((c) => c.id === U.store.get('circle', null)) || circles[0];
    U.store.set('circle', cur.id);
    A.CIRCLE = cur;
    // My role as the server says (each fetch of members, the live channel). Only a change while the app knows my
    // role says something: «بقيت مشرف في ⁨الحلقة⁩» / «مابقتش مشرف»; what my old role opened closes or redraws
    // (V.roleCheck), and a tap on a tool I lost says why (V.noRole).
    P.onRoleChange = (role) => {
      const was = S.meInfo ? (S.isOwner ? 'owner' : S.canEdit ? 'admin' : 'member') : '';
      S.isOwner = role === 'owner';
      S.canEdit = role === 'owner' || role === 'admin';
      if (was && was !== role) {
        const cn = `\u2068${esc((P.circle && P.circle().name) || cur.name || '')}\u2069`;
        if (role === 'admin' && was === 'member') {
          S.lostRole = false;
          U.toast(L(`بقيت مشرف في ${cn}`, `You're now an admin in ${cn}`, `صرت مشرفًا في ${cn}`), 'gold');
        } else if (role === 'member') {
          S.lostRole = true;
          U.toast(L('مابقتش مشرف', "You're no longer an admin", 'لم تعد مشرفًا'), 'warn');
        }
        if (V.roleCheck) V.roleCheck();
      }
      D.bump();
    };
    let kicked = false;
    P.onKicked = async () => {
      if (Auth.deleting || Auth.leaving || kicked) return; // account removal also deletes this membership and signs out
      kicked = true;
      const out = L('اتشلت من الحلقة دي', 'You were removed from this circle', 'لم تعد عضوًا في هذه الحلقة');
      if (A.Sess && A.Sess.clearCircle) A.Sess.clearCircle(cur.id).catch(() => {}); // notes67 bug climb r3
      U.store.set('circle', null);
      // the remembered list too: the next start would open this circle from it and say it all again
      U.store.set('circles:' + uid, (U.store.get('circles:' + uid, null) || []).filter((c) => c.id !== cur.id));
      // notes73 r7: all I read is in a circle of my own now: say so, then open it
      const solo = await myOwn(uid, cur.id);
      if (solo) {
        if (A.R.isOpen()) A.R.close(true);
        while (V.sheets.length) V.sheets[V.sheets.length - 1].close();
        V.sheet({
          title: out,
          cls: 'kicked',
          html: `<p class="lead">${keptLine(solo.name)}</p><div class="row-btns foot"><button class="btn big full" data-close>${L(`افتح \u2068${esc(solo.next.name)}\u2069`, `Open \u2068${esc(solo.next.name)}\u2069`, `افتح \u2068${esc(solo.next.name)}\u2069`)}</button></div>`,
        }).onClose = () => location.reload();
        return;
      }
      // a database without it (notes73 r6): my own books lock with it. Say so, with the backup beside it (as leaving by myself does), while
      // this phone still holds my notes; the app restarts once the sheet is closed.
      const tell = () => {
        if (!S.myBooks.size) return false;
        if (A.R.isOpen()) A.R.close(true);
        while (V.sheets.length) V.sheets[V.sheets.length - 1].close();
        V.sheet({
          title: out,
          cls: 'kicked',
          html: `<p class="lead">${L('ترجع بلينك دعوة، وتلاقي كتبك زي ما هي.', 'An invite link brings you back, with your books as you left them.', 'تعود برابط دعوة، وتجد كتبك كما هي.')}${leaveWarning(true)}</p><div class="row-btns foot"><button class="btn big full" data-close>${L('تمام', 'OK', 'حسنًا')}</button></div>`,
        }).onClose = () => location.reload();
        return true;
      };
      if (tell()) return;
      U.toast(out, 'warn');
      // found out while the app was opening: my books may still be on their way from this phone's copy
      setTimeout(() => tell() || location.reload(), 1800);
    };
    app().innerHTML = U.skeleton(`${cur.name || ''} • ${L('بنجهّز الحلقة…', 'Getting the circle ready…', 'نجهّز الحلقة…')}`);
    try {
      await P.open(cur, uid);
    } catch (e) {
      console.warn(e);
      if (e && (e.code === 'revoked' || e.code === 'invalid_argument')) {
        if (e.code === 'revoked' && A.Sess && A.Sess.clearCircle) A.Sess.clearCircle(cur.id).catch(() => {}); // notes67 bug climb r3
        const solo = e.code === 'revoked' ? await myOwn(uid, cur.id) : null;
        if (solo) {
          U.store.set('outOf', { n: cur.name || '', own: solo.name });
          return location.reload();
        }
        U.store.set('circle', null);
        return Auth.circlesScreen(circles.filter((c) => c.id !== cur.id));
      }
      // the one that was open before is on this phone: a way back to it, and the next start opens it by itself
      const ok = U.store.get('circleOk', null);
      const back = ok && ok !== cur.id ? circles.find((c) => c.id === ok) : null;
      if (back) U.store.set('circle', back.id);
      Auth.retryCircle = () => {
        U.store.set('circle', cur.id);
        location.reload();
      };
      app().innerHTML = shell(`<h1>${L('مفيش نت', 'No connection', 'لا يوجد اتصال')}</h1><p class="lead">${L('محتاجين نت أول مرة تفتح فيها الحلقة على الجهاز ده.', 'You need a connection the first time you open this circle on this device.', 'تحتاج إلى اتصال بالإنترنت أول مرة تفتح فيها الحلقة على هذا الجهاز.')}</p><div class="row-btns">${back ? `<button class="btn" onclick="location.reload()">${L(`ارجع لـ\u2068${esc(back.name)}\u2069`, `Back to \u2068${esc(back.name)}\u2069`, `عُد إلى \u2068${esc(back.name)}\u2069`)}</button>` : ''}<button class="btn${back ? ' ghost' : ''}" onclick="A.Auth.retryCircle()">${L('جرّب تاني', 'Try again', 'حاول مجددًا')}</button></div>`);
      return;
    }
    U.store.set('circleOk', cur.id);
    fresh.then((list) => takeWaiting(uid, list)).catch(() => {});
    const from = U.store.get('outOf', null); // removed while the app was closed (notes73 r7)
    if (from != null) {
      U.store.set('outOf', null);
      const w = from.left ? L('خرجت من', 'You left', 'غادرت') : from.gone ? L('اتمسحت', 'Deleted', 'حُذفت') : L('اتشلت من', 'You were removed from', 'لم تعد عضوًا في');
      setTimeout(() => U.toast(`${w} \u2068${esc(from.n)}\u2069.${from.own ? ' ' + keptLine(from.own) : ''}`, from.left || from.gone ? '' : 'warn'), 1200);
    }
    const jj = U.store.get('justJoined', null);
    if (jj) {
      U.store.set('justJoined', null);
      setTimeout(() => U.toast(L(`انضميت للحلقة «\u2068${esc(jj)}\u2069» 🎉`, `You joined “${esc(jj)}” 🎉`, `انضممت إلى «\u2068${esc(jj)}\u2069» 🎉`), 'gold'), 1200);
    }
    await D.init();
  };

  /* ---------- circle switcher, invites and members ---------- */
  // open another of my circles, as «بدّل» does
  V.switchCircle = async (id) => {
    if (!id || id === (A.CIRCLE || {}).id || A.going) return;
    A.going = true;
    // what I just read goes out first, with this circle's part of my XP; two seconds at most (offline: it waits here)
    try {
      if (A.R && A.R.isOpen()) A.R.close(true);
      const out = navigator.onLine === false ? [] : [D.flushOutbox && D.flushOutbox(), A.Ink && A.Ink.sendNow && A.Ink.sendNow(), A.Circles && A.Circles.save(true)];
      await Promise.race([Promise.allSettled(out.map((x) => Promise.resolve(x))), new Promise((r) => setTimeout(r, 2000))]);
    } catch (e) {}
    U.store.set('circle', id);
    location.reload();
  };
  V.actions['circle-go'] = (a) => (A.Use && A.Use.hit('ci.switch'), V.switchCircle(a.dataset.c));
  V.circleMenu = async () => {
    // someone may have taken me out of one, or I joined one on another phone: the list as it is now, if it comes at once
    const now = navigator.onLine === false ? null : await Promise.race([P.myCircles(S.me).catch(() => null), new Promise((r) => setTimeout(() => r(null), 700))]);
    if (now && now.some((c) => c.id === (A.CIRCLE || {}).id)) {
      A.CIRCLES = now;
      U.store.set('circles:' + S.me, now);
    }
    const circles = A.CIRCLES || [];
    const items = circles.map((c) => ({ ic: c.id === (A.CIRCLE || {}).id ? 'check' : 'users', t: esc(c.name), fn: () => V.switchCircle(c.id) }));
    items.push({ ic: 'plus', t: L('حلقة جديدة أو كود دعوة', 'New circle or invite code', 'حلقة جديدة أو رمز دعوة'), fn: () => Auth.circlesScreen(circles) });
    V.menu(items);
  };
  V.actions['circle-menu'] = () => V.circleMenu();

  // The invite sheet (with its picture card) lives in invite.js.

  V.memberMenu = (uid) => {
    const myRole = P.role();
    const theirRole = P.role(uid);
    // Show the current book and page under «ملف …».
    const rd = D.readingNow ? D.readingNow().find((x) => x.uid === uid) : null;
    const rdb = rd && S.books.get(rd.b);
    const rdLine = rdb ? `<small class="mi-sub">${L('في القراية:', 'Reading:', 'في القراءة:')} <bdi>${esc(rdb.title)}</bdi>${rd.p ? ` ${L(`ص ${L.num(rd.p)}`, `p. ${rd.p}`, `ص ${L.num(rd.p)}`)}` : ''}</small>` : '';
    // a member's menu names the member, each name in FSI/PDI (a Latin nickname inside Arabic, an Arabic one inside English)
    const nm = `\u2068${esc(D.name(uid))}\u2069`;
    const lines = rdLine + (V.awayLine ? V.awayLine(uid) : '');
    const profile = L(`ملف ${nm}`, `${nm}'s profile`, `ملف ${nm}`) + lines + V.memberDetails(uid);
    const items = [{ ic: 'user', t: profile, fn: () => V.go('me', { uid }) }];
    if (uid !== S.me && myRole === 'owner' && theirRole !== 'owner')
      items.push(theirRole === 'admin'
        ? { ic: 'user', t: L('شيل الإشراف', 'Remove admin role', 'ألغِ الإشراف'), fn: async () => { await P.setRole(A.CIRCLE.id, uid, 'member').catch(() => U.toast(L('ماتعملش', 'Failed', 'تعذّر ذلك'), 'warn')); P.resync(); } }
        : { ic: 'bolt', t: L('إدّي الإشراف', 'Make admin', 'امنح الإشراف'), fn: async () => { await P.setRole(A.CIRCLE.id, uid, 'admin').catch(() => U.toast(L('ماتعملش', 'Failed', 'تعذّر ذلك'), 'warn')); P.resync(); } });
    if (uid !== S.me && (myRole === 'owner' || (myRole === 'admin' && theirRole === 'member')))
      items.push({ ic: 'trash', danger: true, t: L(`شيل ${nm} من الحلقة`, `Remove ${nm} from the circle`, `أزل ${nm} من الحلقة`), fn: async () => {
        const keeps = await P.keepsReading();
        if (!(await V.confirm(keeps ? L(`هتشيل ${nm} من الحلقة. الكتب والقراية والسلسلة مش هيضيع منهم حاجة.`, `Remove ${nm} from the circle? They keep all their books, reading and streak.`, `ستزيل ${nm} من الحلقة. ولن يضيع شيء من الكتب والقراءة والسلسلة.`) : L(`هتشيل ${nm} من الحلقة. أي كتب شخصية هنا هتتقفل لحد الرجوع بدعوة.`, `Remove ${nm} from the circle? Any private books here lock until they rejoin with an invite.`, `ستزيل ${nm} من الحلقة. أي كتب خاصة هنا ستُقفل حتى العودة بدعوة.`), L('شيل', 'Remove', 'أزل'), true))) return;
        await P.removeMember(A.CIRCLE.id, uid).catch(() => U.toast(L('ماتعملش', 'Failed', 'تعذّر ذلك'), 'warn'));
        P.resync();
      } });
    for (const fn of memberHooks) {
      const it = fn(uid);
      if (it) items.splice(1, 0, it);
    }
    V.menu(items, null, 'mem-menu-grid');
  };
  /* Other parts of the app add to a member's menu (play.js: throw something at them). */
  const memberHooks = [];
  V.addMemberMenu = (fn) => memberHooks.push(fn);

  V.actions['delete-account'] = async () => {
    const title = L('امسح حسابي', 'Delete my account', 'احذف حسابي');
    const warning = L(
      'هنمسح حسابك وملفاتك ومشاركاتك من كل الحلقات والخاص من الطرفين. لو إنت صاحب الحلقة، هتتنقل لعضو تاني أو تتمسح لو لوحدك. احفظ نسخة من اللي محتاجه الأول.',
      'This permanently deletes your account, files and posts in all circles and private chats for both people. Your circles pass to another member or close if empty. Export what you need first.',
      'سيُحذف حسابك وملفاتك ومشاركاتك في كل الحلقات والمحادثات الخاصة للطرفين. تنتقل ملكية حلقاتك إلى عضو آخر أو تُحذف إن كنت وحدك. احفظ نسخة مما تحتاجه أولًا.'
    );
    if (!(await V.confirm(warning, L('كمّل', 'Continue', 'تابع'), true))) return;
    const word = L('امسح', 'DELETE', 'احذف');
    V.sheet({
      title,
      html: `<form class="form" id="delete-account"><label for="delete-word">${L('اكتب «امسح» للتأكيد', 'Type DELETE to confirm', 'اكتب «احذف» للتأكيد')}</label>
        <input id="delete-word" required autocomplete="off" autofocus><p class="err-t" hidden></p>
        <div class="row-btns end"><button class="btn ghost" type="button" data-close>${L('إلغاء', 'Cancel', 'إلغاء')}</button><button class="btn rubric" type="submit" disabled>${title}</button></div></form>`,
      onMount: body => {
        const input = body.querySelector('#delete-word'), btn = body.querySelector('[type=submit]');
        let busy = false;
        input.oninput = () => btn.disabled = busy || input.value.trim() !== word;
        body.querySelector('form').onsubmit = async e => {
          e.preventDefault();
          if (busy || input.value.trim() !== word) return;
          Auth.deleting = busy = btn.disabled = true;
          try {
            const { data, error } = await P.sb().functions.invoke('delete-account', { body: { confirm: true } });
            if (error || !data || !data.deleted) throw error;
          } catch (err) {
            const msg = body.querySelector('.err-t');
            msg.textContent = L('المسح ماكملش. جرّب تاني.', 'Deletion did not finish. Try again.', 'لم يكتمل الحذف. حاول مجددًا.');
            msg.hidden = false;
            Auth.deleting = busy = false;
            input.oninput();
            return;
          }
          if (A.Remind) await A.Remind.beforeSignOut().catch(() => {});
          P.signOut();
        };
      },
    });
  };

  /* Extra settings shown on the Settings tab. */
  V.extraSettings = () => {
    const c = A.CIRCLE || {};
    const role = P.role ? P.role() : '';
    const installable = !!Auth.installPrompt;
    const apk = P.cfg.apkUrl;
    // the circle's name is the row's label (the page is «الحلقة» already) with «بدّل» beside it; leaving is a
    // row of its own under it (a red-tinted door tile and its words; the whole row is the button)
    return `<div class="set-row set-circ"><span>${icon('users')}<b dir="auto">${esc((P.circle && P.circle().name) || c.name || '')}</b></span><button class="btn ghost sm" data-act="circle-menu">${L('بدّل', 'Switch', 'تبديل')}</button></div>
      ${role ? `<div class="set-row set-circ-out"><button type="button" class="set-leave-b" data-act="leave-circle"><i class="set-ti" aria-hidden="true">${icon('logout', 'flip')}</i><span>${L('اخرج من الحلقة', 'Leave the circle', 'غادر الحلقة')}</span></button></div>` : ''}
      ${V.reminderSettings ? V.reminderSettings() : ''}
      ${V.exportSheet && D.canWrite() ? `<div class="set-row"><span>${icon('note')}<span>${L('ملاحظاتي', 'My notes', 'ملاحظاتي')}<small class="muted">${L('احفظ نسخة من دفترك، أو استورد من نسخة أو Kindle', 'Back up your notebook or import a backup or Kindle notes', 'احفظ نسخة من دفترك أو استورد من نسخة أو Kindle')}</small></span></span><div class="row-btns" style="margin:0"><button class="btn ghost sm" data-act="set-backup">${L('نسخة احتياطية', 'Backup', 'نسخة احتياطية')}</button><button class="btn ghost sm" data-act="qn-import">${L('استورد', 'Import', 'استورد')}</button></div></div>` : ''}
      ${A.GoogleAccount?.settings() || ''}
      ${A.Upd ? A.Upd.settingsRow() : ''}
      ${installable ? `<div class="set-row"><span>${icon('download')}${L('ثبّت التطبيق على موبايلك', 'Install the app on this device', 'ثبّت التطبيق على جهازك')}</span><button class="btn sm" data-act="install">${L('ثبّت', 'Install')}</button></div>` : ''}
      ${apk && !P.native ? `<div class="set-row"><span>${icon('download')}${L('تطبيق أندرويد', 'Android app', 'تطبيق أندرويد')}</span><a class="btn ghost sm" href="${esc(apk)}" target="_blank" rel="noopener">${L('نزّل', 'Download', 'تنزيل')}</a></div>` : ''}
      <div class="set-row"><span>${icon('user')}<span dir="ltr">${esc(Auth.email || '')}</span></span><button class="btn ghost sm" data-auth="signout">${L('خروج', 'Sign out')}</button></div>`;
  };
  const atMost = (ms, p) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise((r) => setTimeout(r, ms))]);
  /* What waits on this phone for this circle goes out before I leave or delete it: after that it never could (notes67
     bug climb). Then this circle's part of my XP, worked out with it: the copy in «قراءتي» counts as paid already
     (book.kept). 8 s in all at most, the last of them for that part. False: it isn't saved, so nobody leaves yet. */
  const sendAll = async () => {
    const end = Date.now() + 8000, left = (keep) => Math.max(0, end - Date.now() - keep);
    // a paper book's log waits for a catch-up newer than itself (data.js): that one is asked for and waited on
    // first, else the log would stay behind for ever (notes67 bug climb r4)
    const paper = navigator.onLine !== false && P.resync && D.outboxKey && U.store.get(D.outboxKey(), []).some((e) => e && e.pp && !e.ck);
    const reading = D.flushOutbox && (paper ? Promise.resolve(P.resync()).catch(() => {}).then(() => D.flushOutbox()).then(() => D.flushOutbox()) : D.flushOutbox());
    const out = [reading, A.Ink && A.Ink.sendNow && A.Ink.sendNow(), V.rxFlush && V.rxFlush()].filter(Boolean).map((x) => Promise.resolve(x).catch(() => {}));
    await atMost(left(4000), Promise.allSettled(out));
    // worked out only from an up-to-date copy (circles.js)
    if (navigator.onLine !== false && !D.fresh() && P.resync) await atMost(left(2000), P.resync());
    return !A.Circles || /^(saved|same)$/.test(await atMost(left(0), A.Circles.save(true))); // no answer in time: not saved
  };
  const leave = async (heir) => {
    try {
      Auth.leaving = true; // the live channel says my place here is gone before this is done: that is me, not a removal
      if (!(await sendAll())) {
        Auth.leaving = false;
        return U.toast(D.lostText(), 'warn');
      }
      if (heir) await P.transferOwnership(A.CIRCLE.id, heir);
      await P.leaveCircle(A.CIRCLE.id);
      // its session reminders go too: they would ring for a circle I left (notes67 bug climb r3)
      if (A.Sess && A.Sess.clearCircle) await A.Sess.clearCircle(A.CIRCLE.id).catch(() => {});
      await land(A.CIRCLE, { left: 1 });
    } catch (e) {
      Auth.leaving = false;
      U.toast(L('ماتعملش', 'Failed', 'تعذّر ذلك'), 'warn');
      P.resync && P.resync();
    }
  };
  // out of a circle by my own hand: the next one opens and says so
  const land = async (c, how) => {
    const own = await myOwn(S.me, c.id);
    if (!own) {
      const list = (await P.myCircles(S.me).catch(() => A.CIRCLES || [])).filter((x) => x.id !== c.id);
      U.store.set('circles:' + S.me, list);
      U.store.set('circle', list.length ? list[0].id : null);
    }
    U.store.set('outOf', Object.assign({ n: (P.circle && P.circle().name) || c.name || '', own: own ? own.name : '' }, how));
    location.reload();
  };
  /* Alone in a circle (one made to try, say): there is nobody to hand it to, so it is deleted; what I read in it goes to
     my own place first (delete_circle in 20261225120000_council_keep.sql). «قراءتي» itself is that place: it stays. */
  const isMyPlace = () => ((P.circle && P.circle().settings) || A.CIRCLE.settings || {}).solo === S.me;
  const deleteMine = async () => {
    const c = Object.assign({}, A.CIRCLE, P.circle ? P.circle() : {});
    if (isMyPlace()) return U.toast(L('دي قراءتك إنت، بتفضل معاك', 'This is your own reading: it stays with you', 'هذه قراءتك أنت، وتبقى معك'), 'warn');
    const keeps = await P.keepsReading();
    const mine = [...S.myBooks.values()].some((b) => !b.cid || b.cid === c.id) || [...S.prog.values()].some((p) => p.u === S.me && ((p.seen || []).length || Object.keys(p.done || {}).length || (p.outP || []).length || p.finished || p.in)); // as keep_reading's v_books
    // a database without the copy: never a circle that holds reading of mine
    if (mine && !keeps) return U.toast(L('فيها كتب وقراية ليك، ومسحها هيضيّعهم', 'It holds books and reading of yours: deleting it would lose them', 'فيها كتب وقراءة لك، وحذفها سيضيّعها'), 'warn');
    if (!(await V.confirm(L(`إنت لوحدك في \u2068${esc(c.name)}\u2069، فهتتمسح خالص.`, `You are alone in \u2068${esc(c.name)}\u2069, so it will be deleted for good.`, `أنت وحدك في \u2068${esc(c.name)}\u2069، لذا ستُحذف نهائيًا.`) + (mine ? leaveWarning(false, true) : ''), L('امسحها', 'Delete it', 'احذفها'), true))) return;
    try {
      Auth.leaving = true;
      if (!(await sendAll()) || navigator.onLine === false) {
        Auth.leaving = false;
        return U.toast(D.lostText(), 'warn');
      }
      // reading or ink still here is about a circle that will be gone. Some never goes (its book was removed, say): said, then up to me
      if (U.store.get('outbox:' + c.id, []).length || Object.keys(U.store.get(`inkOut:${c.id}:${S.me}`, null) || {}).length) {
        Auth.leaving = false;
        if (!(await V.confirm(L('في قراية أو خط إيدك لسه ما اتبعتش، وهيضيع لو الحلقة اتمسحت.', 'Some reading or handwriting hasn’t been sent yet. Deleting the circle loses it.', 'بعض قراءتك أو خط يدك لم يُرسل بعد، وسيضيع إن حُذفت الحلقة.'), L('امسحها برضه', 'Delete it anyway', 'احذفها على أي حال'), true))) return;
        Auth.leaving = true;
      }
      await P.deleteCircle(c.id);
      // what was left waiting for it goes with it (said above): never carried into «قراءتي» (takeWaiting), where it would block the rest
      U.store.del('outbox:' + c.id);
      U.store.del(`inkOut:${c.id}:${S.me}`);
      // only now, and only what the server says nobody kept
      if (S.assets) await atMost(8000, P.goneFiles().then((l) => Promise.allSettled(l.map((f) => S.assets.delete(f)))));
      if (A.Sess && A.Sess.clearCircle) await A.Sess.clearCircle(c.id).catch(() => {});
      await land(c, { gone: 1 });
    } catch (e) {
      Auth.leaving = false;
      U.toast(L('ماتعملش', 'Failed', 'تعذّر ذلك'), 'warn');
      if ((await P.memberCount(c.id)) > 1) pickHeir(); // someone joined meanwhile: the server refused
    }
  };
  // files a delete named but couldn't remove (an older app, a lost connection): once a session, quietly, when caught up
  let goneSwept = false;
  window.addEventListener('naqra:fresh', () => {
    if (goneSwept || navigator.onLine === false || !S.assets || !P.goneFiles) return;
    goneSwept = true;
    P.goneFiles().then((l) => Promise.allSettled(l.map((f) => S.assets.delete(f)))).catch(() => {});
  });
  const leaveWarning = (locked, keeps) => {
    if (keeps) return ' ' + L('كتبك وقراءتك وسلسلتك هتفضل معاك.', 'Your books, reading and streak stay with you.', 'وتبقى كتبك وقراءتك وسلسلتك معك.');
    const n = S.myBooks.size;
    if (!n) return '';
    // notes65 D3 (owner: fewer words, fewer lines): one edged row: 🔒 the count, and the backup beside it
    return `<span class="lv-priv">${icon('lock')}<span>${locked ? L(`كتبك لوحدك (${L.num(n)}) اتقفلت`, `Your private books (${n}) are locked`, `كتبك الخاصة (${L.num(n)}) أُقفلت`) : L(`كتبك لوحدك (${L.num(n)}) هتتقفل لحد ما ترجع`, `Your private books (${n}) lock until you rejoin`, `كتبك الخاصة (${L.num(n)}) ستُقفل حتى تعود`)}</span><button type="button" class="btn ghost sm" data-act="set-backup">${icon('download')}${L('احفظ ملاحظاتك', 'Save your notes', 'احفظ ملاحظاتك')}</button></span>`;
  };
  /* The owner leaves by handing the circle to someone first (the server never lets a circle go without an owner).
     The one the server itself would pick comes first: the longest-standing admin, else the longest-standing member. */
  const pickHeir = async () => {
    const rank = (r) => (r === 'admin' ? 0 : 1);
    const heirs = () => (P.memberRoles ? P.memberRoles() : [])
      .filter(([uid]) => uid !== S.me)
      .sort((a, b) => rank(a[1]) - rank(b[1]) || String(P.joinedAt(a[0]) || '~').localeCompare(String(P.joinedAt(b[0]) || '~')));
    let others = heirs();
    if (!others.length) {
      // alone by this phone's list, which may be old: the server says it before a delete is offered
      const n = navigator.onLine === false ? 0 : await P.memberCount(A.CIRCLE.id);
      if (n === 1 || (!n && isMyPlace())) return deleteMine();
      if (!n) return U.toast(L('محتاج إنترنت', 'Needs the internet', 'يحتاج إلى الإنترنت'), 'warn');
      await P.resync();
      others = heirs();
      if (!others.length) return U.toast(L('ماتعملش', 'Failed', 'تعذّر ذلك'), 'warn');
    }
    V.menu(
      others.map(([uid, r], i) => ({
        ic: 'user',
        cls: 'heir',
        v: uid,
        t: `${esc(D.name(uid))}${r === 'admin' ? ` <small class="muted">${L('مشرف', 'Admin')}</small>` : ''}${i === 0 ? ` <small class="muted">· ${L('مقترح', 'Suggested', 'مقترح')}</small>` : ''}`,
        fn: async () => {
          if (!(await V.confirm(L(`هتسلّم الحلقة لـ⁨${esc(D.name(uid))}⁩ وتخرج. ترجع بلينك دعوة.`, `Hand the circle to ⁨${esc(D.name(uid))}⁩ and leave? Come back with an invite link.`, `ستسلّم الحلقة إلى ⁨${esc(D.name(uid))}⁩ وتغادر. تعود برابط دعوة.`) + leaveWarning(false, await P.keepsReading()), L('سلّمها واخرج', 'Hand over and leave', 'سلّمها وغادر'), true))) return;
          leave(uid);
        },
      })),
      L('مين يمسك الحلقة بعدك؟', 'Who takes the circle after you?', 'من يتولّى الحلقة بعدك؟'),
    );
  };
  V.actions['leave-circle'] = async () => {
    if (P.role() === 'owner') return pickHeir();
    if (!(await V.confirm(L('هتخرج من الحلقة، وترجع بلينك دعوة.', 'You will leave this circle; an invite link brings you back.', 'ستغادر الحلقة، وتعود برابط دعوة.') + leaveWarning(false, await P.keepsReading()), L('اخرج', 'Leave', 'غادر'), true))) return;
    leave(null);
  };

  /* PWA install prompt (Android Chrome / desktop). */
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    Auth.installPrompt = e;
  });
  V.actions.install = async () => {
    const p = Auth.installPrompt;
    if (!p) return;
    p.prompt();
    try {
      await p.userChoice;
    } catch (e) {}
    Auth.installPrompt = null;
    V.render();
  };

  /* Android hardware back button. */
  Auth.nativeBack = () => {
    const App = P.plugin('App');
    if (!App || !App.addListener) return;
    // BridgeActivity also forwards the initial VIEW intent. Capacitor retains it until this listener attaches.
    App.addListener('appUrlOpen', ({ url }) => {
      if (/^naqrasawa:\/\/invite\//.test(url)) openInvite(new URL(url));
    });
    let armed = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) armed = 0;
    });
    App.addListener('backButton', () => {
      const previous = armed;
      armed = 0; // dismissing a sheet or navigating back breaks the double press
      if (document.getElementById('auth-code')) return changeEmail();
      if (V.back()) return;
      if (previous && Date.now() - previous < 2000) return App.exitApp && App.exitApp();
      armed = Date.now();
      U.toast(L('دوس رجوع تاني عشان تخرج', 'Press back again to leave', 'اضغط رجوع مرة أخرى للخروج'));
    });
  };
})();
