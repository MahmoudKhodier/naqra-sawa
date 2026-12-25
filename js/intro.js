/* «مشاهد ومكافآت»: how people meet it (notes73 r5; styles in intro.css, test tests/e2e/intro.js).
   - Someone who used the app before these came on (their profile is older than SINCE): one sheet, once per member and
     phone (`expIntro:<me>`), at a calm moment on «اليوم». It is built from the registry (exp.js), so a new entry or
     scene shows by itself: the same cards as in Settings, their pictures moving, each with its switch.
   - Someone new never gets that sheet by itself. They meet each thing where it first happens: one small tip
     (`expTip:<id>:<me>`), one an opening at most, gone with a tap or by itself.
   - Settings › «إزاي أستخدم التطبيق» opens the sheet by hand for anyone. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, Exp } = A;
  if (!Exp) return;
  const { esc, icon } = U;
  // the day these came on by default. A profile made from then on is a new member's, on every phone they use
  const SINCE = '2026-12-25';
  const off = () => !!window.NAQRA_NO_INTRO; // the older test suites (harness.js)
  const isNew = () => {
    const at = (S.members.get(S.me) || {}).joinedAt;
    return !!at && U.isoKey(at) >= SINCE;
  };
  const ready = () => !off() && !!S.me && D.joined() && S.members.has(S.me);

  /* ---------- the sheet ---------- */
  const seenKey = () => 'expIntro:' + S.me;
  const html = () => `<div class="exp-list">${Exp.settingsRows(true)}</div>
    <p class="ei-where">${icon('gear')}${L('تلاقيها بعدين في الإعدادات', 'Later: in Settings', 'تجدها لاحقًا في الإعدادات')}</p>
    <div class="row-btns foot"><button type="button" class="btn" data-close autofocus>${L('تمام', 'OK', 'حسنًا')}</button></div>`;
  Exp.intro = (news = false) => {
    if (!Exp.settingsRows(true)) return null;
    U.store.set(seenKey(), U.today());
    return V.sheet({
      cls: 'exp-intro',
      title: esc(Exp.title()) + (news ? `<span class="exp-tag">${L('جديد', 'New', 'جديد')}</span>` : ''),
      html: html(),
      onMount: (body) => Exp.paintArt(body),
      // a switch flipped (its card's edge), a scene changed on another phone
      onData: (body) => {
        V.patch(body, html());
        Exp.paintArt(body);
      },
    });
  };

  // Everything else that comes up by itself has its turn first: four quiet seconds on «اليوم» with nothing on screen,
  // nothing automatic shown since the app opened (V.takeAuto(true)) and no update waiting to be offered.
  const due = () => ready() && !isNew() && !U.store.get(seenKey(), '') && Exp.list().length > 0;
  const calm = () =>
    V.state.route === 'home' && !V.sheets.length && !A.R.isOpen() && !document.hidden && !V.joiningNow
    && (D.fresh() || navigator.onLine === false) && !A.Play?.busy?.() && !A.Upd?.nag?.()
    && !document.querySelector('.sheet-wrap, .pl-scene, .me-hint, .confetti');
  let timer = 0, since = 0;
  const look = () => {
    timer = 0;
    if (!due()) return;
    if (!calm()) since = 0;
    else if (!since) since = Date.now();
    else if (Date.now() - since >= 4000) {
      since = 0;
      if (V.takeAuto(true)) Exp.intro(true);
      return; // refused: a later render (another opening, or tomorrow) looks again
    }
    if (V.state.route === 'home') timer = setTimeout(look, 1000);
  };
  (V.after = V.after || []).push(() => {
    if (!timer && V.state.route === 'home' && due()) timer = setTimeout(look, 1000);
  });

  /* ---------- the tips ---------- */
  const TIPS = {
    boat: () => L('رحلة الورد بتتقدّم مع كل صفحة', 'The portion journey moves on with every page', 'تتقدّم رحلة الورد مع كل صفحة'),
    stage: () => L('مشهد لكل قعدة قراية', 'A scene for each sitting', 'مشهد لكل جلسة قراءة'),
    album: () => L('كل ما تقرا تفتح شخصيات', 'Read more, open more characters', 'كلما قرأت فُتحت شخصيات'),
    garden: () => L('صفحات الحلقة كلها بتتحسب هنا', 'Everyone’s pages count here', 'صفحات الحلقة كلها تُحتسب هنا'),
  };
  const tipKey = (id) => `expTip:${id}:${S.me}`;
  // someone who opened the sheet by hand has met them all
  const wants = (id) => ready() && isNew() && !tipped && !U.store.get(tipKey(id), 0) && !U.store.get(seenKey(), '');
  let tipped = false, bye = null;
  /* over the anchor's top edge, its point down at it; `below`: under it. Never on a page's words. */
  function tip(id, anchor, below) {
    const r = anchor.getBoundingClientRect();
    if (!wants(id) || bye || !r.height || document.hidden || document.querySelector('.me-hint')) return false;
    tipped = true;
    const el = document.createElement('div');
    el.className = 'exp-tip' + (below ? ' below' : '');
    el.dataset.tip = id;
    el.setAttribute('role', 'status');
    el.innerHTML = `<b>${esc(TIPS[id]())}</b><small>${icon('gear')}${id === 'garden' ? L('ظبّطه من الإعدادات', 'Change it in Settings', 'اضبطه من الإعدادات') : L('تقفله من الإعدادات', 'Turn it off in Settings', 'أغلقه من الإعدادات')}</small>`;
    document.body.appendChild(el);
    const h = el.offsetHeight;
    el.style.top = Math.round(below ? Math.min(r.bottom + 10, innerHeight - h - 8) : Math.max(2, r.top - h - 7)) + 'px';
    requestAnimationFrame(() => el.classList.add('in'));
    const seen = setTimeout(() => U.store.set(tipKey(id), 1), 400);
    const gone = setTimeout(() => bye?.(), 7000);
    // what it points at went (the sheet closed, the bars hid, another screen)
    const watch = setInterval(() => {
      const n = anchor.isConnected && anchor.getBoundingClientRect();
      if (!n || Math.abs(n.top - r.top) > 24 || anchor.closest('.ui-off') || document.hidden) bye?.();
    }, 200);
    const end = () => bye?.();
    bye = () => {
      bye = null;
      clearTimeout(seen);
      clearTimeout(gone);
      clearInterval(watch);
      for (const ev of ['pointerdown', 'keydown']) removeEventListener(ev, end, true);
      removeEventListener('resize', end);
      el.classList.remove('in');
      setTimeout(() => el.remove(), 220);
    };
    for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, end, { capture: true, passive: true });
    addEventListener('resize', end);
    return true;
  }

  // the closing stage and the album call this as their sheet opens: the tip comes once their own motion is over
  Exp.firstTime = (id, api) => {
    if (!wants(id)) return;
    setTimeout(() => {
      if (!api.closed && V.sheets.at(-1) === api) tip(id, api.el);
    }, Exp.reduced() ? 500 : 2800);
  };

  // the boat: a book held upright, its bars showing, the reader's own first tip seen in an earlier opening of a book
  const open0 = A.R.open;
  let boatT = 0;
  A.R.open = function () {
    const r = open0.apply(this, arguments);
    clearInterval(boatT);
    if (wants('boat') && U.store.get('tip:reader:' + S.me, false)) boatT = setInterval(() => {
      if (!A.R.isOpen() || !wants('boat')) return clearInterval(boatT);
      const rd = document.querySelector('#reader .rd.boating:not(.land, .ui-off)');
      const boat = rd && rd.querySelector('.pg canvas') && !V.sheets.length && !rd.querySelector('.rd-panel:not([hidden])') && rd.querySelector('.boat-scene');
      if (boat && tip('boat', boat)) clearInterval(boatT);
    }, 900);
    return r;
  };

  // «الملعب»: once the week's replay is over
  let playT = 0;
  const board = () => V.state.route === 'circle' && V.state.opts?.seg === 'board';
  V.after.push(() => {
    if (playT || !board() || !wants('garden')) return;
    playT = setInterval(() => {
      if (!board() || !wants('garden')) {
        clearInterval(playT);
        playT = 0;
        return;
      }
      const card = document.querySelector('#screen :is(.arena, .garden)')?.closest('.card');
      if (card && !V.sheets.length && !A.R.isOpen() && !A.Play.busy()) tip('garden', card, true);
    }, 900);
  });
  Exp._intro = { isNew, due, wants };
})();
