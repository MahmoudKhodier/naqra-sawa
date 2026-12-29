/* Google is opt-in at deployment time. The public web client ID is shared by
   GIS and Android Credential Manager. Only Supabase verifies and accepts ID tokens. */
(function () {
  'use strict';
  const A = window.A, { U, L, P, V } = A;
  const G = A.GoogleAccount = {};
  const client = () => P.cfg?.googleWebClientId || '';
  G.enabled = () => /^[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(client()) && !!window.crypto?.subtle;
  const linked = user => user?.identities?.some(x => x.provider === 'google');
  const mail = value => String(value || '').trim().toLowerCase();
  const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
  const fail = code => { throw Object.assign(new Error(code), { code }); };
  const unavailable = () => L('جوجل ما اشتغلش. جرّب كود الإيميل.', 'Google is unavailable. Use your email code.', 'تعذّر الدخول بجوجل. استخدم رمز البريد.');
  const different = () => L('اختار نفس إيميل حسابك في نقرأ سوا.', 'Choose the same email as your Read Together account.', 'اختر بريد حسابك نفسه في نقرأ سوا.');
  const google = () => window.google?.accounts?.id;
  let loading, busy = false;
  function loadGIS() {
    if (google()) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      const timer = setTimeout(() => s.onerror(), 12000);
      s.onload = () => { clearTimeout(timer); google() ? resolve() : reject(); };
      s.onerror = () => { clearTimeout(timer); s.remove(); reject(); };
      document.head.append(s);
    }).finally(() => { loading = null; });
    return loading;
  }
  // Load the identity provider only after the reader chooses Google.
  async function choose(nonce, email, button) {
    if (P.native) return (await P.plugin('GoogleAccount').choose({ clientId: client(), nonce })).credential;
    const loaded = await loadGIS().then(() => true, () => false);
    // The reader may have left Settings while the provider script was loading.
    if (!button.isConnected) fail('cancelled');
    if (!loaded) fail('unavailable');
    return new Promise((resolve, reject) => {
      let finished = false;
      const sheet = V.sheet({
        title: email ? L('اربط جوجل بنفس الإيميل', 'Link the same Google email', 'اربط جوجل بالبريد نفسه') : L('الدخول بجوجل', 'Sign in with Google'),
        html: (email ? '<p dir="ltr">' + U.esc(email) + '</p>' : '') + '<div class="google-picker"></div>'
      });
      sheet.onClose = () => {
        if (!finished) reject({ code: 'cancelled' });
        finished = true;
      };
      try {
        google().initialize({ client_id: client(), nonce, auto_select: false, ux_mode: 'popup',
          callback: response => {
            if (finished) return;
            finished = true;
            sheet.close();
            resolve(response.credential);
          }
        });
        google().renderButton(sheet.body.querySelector('.google-picker'), { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: L.isAr() ? 'ar' : 'en' });
      } catch (err) { finished = true; sheet.close(); reject(err); }
    });
  }
  // This local check only catches an accidental account choice before linking.
  // It does not establish identity or confer access.
  const claims = token => {
    const value = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value), c => c.charCodeAt(0))));
  };
  G.start = async (button, link) => {
    if (busy || !G.enabled()) return;
    const { Auth } = A;
    const uid = link ? Auth.uid : null;
    const expected = mail(link ? Auth.email : document.getElementById('auth-mail')?.value);
    if (link && (!uid || !expected || linked(Auth.session?.user))) return;
    const send = !link && document.querySelector('#auth-email button[type=submit]');
    if (send?.disabled) return;
    if (send) send.disabled = true;
    busy = button.disabled = true;
    let restoreFocus = false;
    try {
      const raw = hex(crypto.getRandomValues(new Uint8Array(32)));
      const digest = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw))));
      const token = await choose(digest, link ? expected : '', button);
      const data = claims(token);
      if (data.aud !== client() || data.nonce !== digest || data.email_verified !== true || !mail(data.email)) fail('invalid');
      if (expected && expected !== mail(data.email)) fail('different');
      const auth = P.sb().auth;
      const current = await auth.getSession();
      if (current.error || (current.data.session?.user?.id || null) !== uid) fail('changed');
      const params = { provider: 'google', token, nonce: raw };
      const result = link ? await auth.linkIdentity(params) : await auth.signInWithIdToken(params);
      if (result.error) throw result.error;
      const session = result.data?.session, user = session?.user;
      if (!user?.id || (link && user.id !== uid) || mail(user.email) !== mail(data.email)) {
        // Do not render another user's workspace under the old account.
        if (link) await P.signOut();
        else await auth.signOut({ scope: 'local' });
        fail('changed');
      }
      if (!link) return await Auth.enter(session);
      if (!linked(user)) fail('unconfirmed');
      Auth.session = session;
      U.toast(L('جوجل اتربط بحسابك', 'Google linked to your account', 'تم ربط جوجل بحسابك'));
      V.render(true);
    } catch (e) {
      if (e?.code === 'cancelled') restoreFocus = !P.native;
      else U.toast(e?.code === 'different' ? different() :
        e?.code === 'identity_already_exists' ? L('جوجل ده مربوط بحساب تاني. استخدم كود الإيميل.', 'Already linked elsewhere. Use your email code.', 'هذا الحساب مرتبط بحساب آخر. استخدم رمز البريد.') : unavailable(), 'warn');
    } finally {
      if (send) send.disabled = false;
      busy = false;
      button.disabled = false;
      // V.sheet could not save focus on the disabled opener.
      if (restoreFocus && button.isConnected) button.focus({ preventScroll: true });
    }
  };
  // Google's own «G» in its four colours, as its sign-in branding asks (white button, grey edge; dark: #131314)
  G.mark = () => '<svg class="g-mark" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  G.login = () => G.enabled() ? `<button type="button" class="g-btn full google-login" data-auth="google">${G.mark()}<span>${L('ادخل بحساب Google', 'Sign in with Google', 'تسجيل الدخول باستخدام Google')}</span></button>` : '';
  G.linked = () => linked(A.Auth.session?.user);
  G.settings = () => {
    if (!G.enabled() || !A.Auth.email) return '';
    const done = G.linked();
    return `<div class="set-row google-account"><span><span class="g-tile">${G.mark()}</span><span>Google<small dir="ltr" class="muted">${U.esc(A.Auth.email)}</small></span></span>
      ${done ? `<span>${U.icon('check')}${L('مربوط','Linked','مرتبط')}</span>` : `<button type="button" class="g-btn sm" data-auth="google-link">${G.mark()}<span>${L('اربط Google', 'Link Google', 'اربط Google')}</span></button>`}</div>`;
  };
  /* One hint on my own «أنا» for a member who signs in with the email code (owner, n75 review: «اعملها»): linking
     Google makes a new phone one tap. Gone once linked or closed with ✕ (kept per member on this phone). */
  const hintKey = () => 'gLinkHint:' + A.S.me;
  V.addSection('me', { order: 6, render: (ctx) => {
    if (!ctx || !ctx.mine || !G.enabled() || !A.Auth.email || G.linked() || U.store.get(hintKey())) return '';
    // the edged row with a ✕ beside it, as the cheers' row on Today (.hrow-w / .hrow-x)
    return `<div class="hrow-w g-hint"><button type="button" class="hrow" data-auth="google-link"><span class="g-tile">${G.mark()}</span>
      <span class="gh-t"><b>${L('اربط حساب Google بتاعك', 'Link your Google account', 'اربط حساب Google الخاص بك')}</b><small>${L('وتدخل بدوسة واحدة على أي موبايل', 'Then sign in with one tap on any phone', 'وادخل بلمسة واحدة على أي هاتف')}</small></span></button>
      <button type="button" class="hrow-x" data-act="g-hint-x" aria-label="${L('مش دلوقتي', 'Not now', 'ليس الآن')}">${U.icon('close')}</button></div>`;
  } });
  V.actions['g-hint-x'] = () => { U.store.set(hintKey(), 1); V.render(); };
})();
