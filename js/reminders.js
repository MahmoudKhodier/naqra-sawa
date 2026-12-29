/* Daily reading reminders.
   Android app: scheduled on the phone itself (no server needed).
   Installed web app: Web Push, sent by the `notify` Supabase function (needs vapidPublicKey in config.js). */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, V, P } = A;
  const icon = U.icon;
  const R = (A.Remind = {});
  const NOTIF_ID = 4242;

  const pref = () => U.store.get('remind', { on: false, hour: 20 });
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  R.webPushReady = () => !!(P.cfg.vapidPublicKey && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window);
  R.available = () => (P.native ? !!P.plugin('LocalNotifications') : R.webPushReady());

  /* Behind on a book: one encouraging line, a different one each day (owner, 2026-12-29: «فاضلك ١٥ ورد (١٤٨ صفحة)»
     every evening was depressing). Never how much is owed; one small step (≤ 10 pages). `day` picks the line. */
  const CHEER = [
    (n) => ({
      title: L('خطوة صغيرة النهارده 🌱', 'One small step today 🌱', 'خطوة صغيرة اليوم 🌱'),
      body: L(`${L.count(n, 'page')} بس وتبقى أقرب للحلقة. يلا نكمّل من مكانك.`, `Just ${n} page${n === 1 ? '' : 's'} bring${n === 1 ? 's' : ''} you closer to the circle. Pick up where you left off.`, `${L.count(n, 'page', 'nom')} فقط وتقترب من الحلقة. أكمل من حيث توقفت.`),
    }),
    () => ({
      title: L('الحلقة مستنياك 🤝', 'The circle is waiting for you 🤝', 'الحلقة بانتظارك 🤝'),
      body: L('كل صفحة بتقرّبك منهم. ١٠ دقايق النهارده تفرق.', 'Every page brings you closer. Ten minutes today make a difference.', 'كل صفحة تقرّبك منهم. عشر دقائق اليوم تصنع فرقًا.'),
    }),
    () => ({
      title: L('كتابك مستنيك 📖', 'Your book is waiting 📖', 'كتابك بانتظارك 📖'),
      body: L('افتحه من مكانك وكمّل على مهلك، مفيش استعجال.', 'Open it where you stopped and go at your own pace.', 'افتحه من حيث توقفت وأكمل على مهلك.'),
    }),
    () => ({
      title: L('إنت أقرب مما فاكر 💪', "You're closer than you think 💪", 'أنت أقرب مما تظن 💪'),
      body: L('شوية النهارده وشوية بكره، وهتلاقي نفسك معاهم.', "A little today, a little tomorrow, and you'll be right there with them.", 'قليل اليوم وقليل غدًا، وستجد نفسك معهم.'),
    }),
  ];
  const text = (day) => {
    let late = 0, pages = 0;
    try {
      for (const b of A.S.books.values()) {
        if ((b.status || 'reading') !== 'reading' || !A.G.reads(b)) continue; // a book I don't read never nags
        if (A.V && A.V.finishedBefore && A.V.finishedBefore(b)) continue; // notes63 B6-2: nor one I finished (gone from Today)
        const bh = A.G.behind(b);
        late += bh.late.length;
        pages += bh.pages;
      }
    } catch (e) {}
    if (late) {
      const i = Math.floor(U.parseD(day || U.today()).getTime() / 864e5);
      return CHEER[((i % CHEER.length) + CHEER.length) % CHEER.length](Math.max(1, Math.min(10, pages || 10)));
    }
    return {
      title: L('وردك مستنيك 📖', 'Your reading is waiting 📖', 'وردك بانتظارك 📖'),
      body: L('صفحات قليلة النهارده بتحافظ على سلسلتك 🔥 وبتقرّب الحلقة من هدفها.', 'A few pages today keep your streak alive 🔥 and move the circle closer to its goal.', 'صفحات قليلة اليوم تحافظ على سلسلتك 🔥 وتقرّب الحلقة من هدفها.'),
    };
  };

  /* Today's reading is done: some portion of mine is due today or was marked done today, and no book I read has a
     portion waiting that started by today (late or under way). Then today's reminder is left out (tomorrow's stays). */
  const doneForToday = () => {
    const G = A.G, t = U.today();
    let any = false;
    try {
      for (const b of [...A.S.books.values(), ...A.MyPlan.books()]) {
        if ((b.status || 'reading') !== 'reading' || !G.reads(b)) continue;
        if (A.V && A.V.finishedBefore && A.V.finishedBefore(b)) continue; // notes63 B6-2: finished, off Today
        const ws = G.wirds(b);
        if (!ws.length) continue;
        const w = G.myCurrent(b);
        const p = A.D.prog(b.id);
        if (A.D.isPrivate(b.id) && p && p.finished) { any = true; continue; }
        if (w && w.start <= t) return false;
        if (ws.some((x) => x.due === t) || Object.values((p && p.done) || {}).some((d) => U.isoKey(d) === t)) any = true;
      }
    } catch (e) {
      return false;
    }
    return any;
  };
  R.doneForToday = doneForToday;
  R._text = text; // tests

  // A circle holiday is still a reading day for an unfinished private plan. Personal breaks
  // pause both. Keep only dates here, never a private title or id in a notification.
  const privateStarts = () => A.MyPlan.books().flatMap((b) => {
    const w = A.G.myCurrent(b);
    return w && !(A.D.prog(b.id) || {}).finished ? [w.start] : [];
  }).sort()[0] || '';

  async function scheduleNative(hour) {
    const LN = P.plugin('LocalNotifications');
    const perm = await LN.requestPermissions();
    if (perm.display !== 'granted') throw new Error('denied');
    await LN.cancel({ notifications: allIds() }).catch(() => {});
    const G = A.G;
    // no reminder on the circle's days off, nor on a day every book I read is off (round 48: a book's own days off)
    const cfg = G && G.memberOffCfg ? G.memberOffCfg() : G && G.offCfg ? G.offCfg() : { none: true };
    const skip = doneForToday();
    const start = privateStarts();
    const breaks = start && G.breakCfg();
    // Repeats lose allowWhileIdle after the first alarm. One alarm per reading day for the next three weeks,
    // none on the days off nor today (scheduled again every time the app starts, when the days off or the plan
    // change, and when today's reading is done or undone).
    const now = Date.now();
    const list = [];
    for (let i = 0; i < AHEAD; i++) {
      const day = U.addDays(U.today(), i);
      if ((i === 0 && skip) || G.isOff(day, start && day >= start ? breaks : cfg)) continue;
      const at = U.parseD(day);
      at.setHours(hour, 0, 0, 0);
      if (at.getTime() <= now) continue;
      // inexact: a reminder a few minutes late is fine, and Android 12+ then never opens the
      // «Alarms & reminders» settings screen (the plugin does when an exact alarm isn't allowed)
      const t = text(day);
      list.push({ id: NOTIF_ID + 1 + i, channelId: 'default', title: t.title, body: t.body, isExactNotification: false, schedule: { at, allowWhileIdle: true } });
    }
    if (list.length) await LN.schedule({ notifications: list });
  }
  const AHEAD = 21;
  const allIds = () => [{ id: NOTIF_ID }, ...Array.from({ length: AHEAD }, (_, i) => ({ id: NOTIF_ID + 1 + i }))];
  async function cancelNative() {
    const LN = P.plugin('LocalNotifications');
    if (LN) await LN.cancel({ notifications: allIds() }).catch(() => {});
  }

  const b64ToBytes = (b64) => {
    const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(s, (c) => c.charCodeAt(0));
  };
  // A subscription made before the separate switch already receives friends' alerts.
  const friendsOn = () => U.store.get('pushFriends', !!pref().on);
  async function subscribeWeb(hour, friends) {
    if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') throw new Error('denied');
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(P.cfg.vapidPublicKey) });
    const j = sub.toJSON();
    const { error } = await P.sb().rpc('save_push_subscription', { p_endpoint: j.endpoint, p_keys: j.keys, p_remind_hour: hour, p_friends: friends, p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo', p_lang: L.lang() });
    if (error) throw error;
  }
  async function unsubscribeWeb() {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (!sub) return;
    await P.sb().from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe().catch(() => {});
  }

  /* ui-text r2 (settings-r2-4): an hour as a phone's clock says it, «٨:٠٠ م» / "8:00 PM" (was «٢٠:٠٠») */
  R.hourText = (h) => {
    const t = `${L.num(h % 12 || 12)}:${L.num(0, { minimumIntegerDigits: 2 })}`;
    return h < 12 ? L(`${t} ص`, `${t} AM`) : L(`${t} م`, `${t} PM`);
  };
  R.set = async (on, hour, friends) => {
    const changeFriends = friends !== undefined;
    try {
      if (P.native) on ? await scheduleNative(hour) : await cancelNative();
      else {
        if (!changeFriends) friends = friendsOn();
        if (on || friends) await subscribeWeb(on ? hour : null, friends);
        else await unsubscribeWeb();
        U.store.set('pushFriends', friends);
      }
      U.store.set('remind', { on, hour });
      if (on && !changeFriends) U.toast(L(`هنفكّرك كل يوم الساعة ${R.hourText(hour)}`, `We'll remind you every day at ${R.hourText(hour)}`, `سنذكّرك كل يوم في الساعة ${R.hourText(hour)}`));
    } catch (e) {
      console.warn(e);
      checkNotifications();
      U.toast(e && e.message === 'denied' ? L('لازم توافق على الإشعارات من إعدادات الموبايل', 'Allow notifications in your phone settings first', 'اسمح بالإشعارات من إعدادات الهاتف أولًا') : L('مقدرتش أغيّر الإشعارات', "Couldn't change notifications", 'تعذّر تغيير الإشعارات'), 'warn');
    }
    V.render();
    const daily = document.getElementById('set-remind'), social = document.getElementById('set-inbox-web');
    if (daily) daily.checked = pref().on;
    if (social) social.checked = friendsOn();
  };

  /* Re-schedule on start so a changed language or reinstall keeps the reminder alive. */
  R.boot = () => {
    const p = pref();
    if (p.on && P.native && P.plugin('LocalNotifications')) scheduleNative(p.hour).catch(() => {});
  };
  R.reschedule = R.boot; // the circle's days off changed
  // «خلّصته» (or undoing it), a new day, or a changed text: schedule again, so a reminder never rings for a portion
  // already read today and always says what is true when it rings
  let seenDay = null;
  V.after = V.after || [];
  V.after.push(() => {
    if (!A.S.loaded || !A.S.loaded.books || !pref().on || !P.native) return;
    const k = U.today() + (doneForToday() ? ':done:' : ':') + privateStarts() + text().body;
    if (seenDay !== null && k !== seenDay) R.reschedule();
    seenDay = k;
  });

  const dailySettings = () => {
    if (!R.available()) {
      if (!P.native && isIOS && !standalone() && P.cfg.vapidPublicKey)
        return `<div class="set-row rem-ios"><span>${icon('clock')}${L('التذكير على آيفون: Safari ← مشاركة ← «إضافة إلى الشاشة الرئيسية».', 'Reminders on iPhone: Safari → Share → “Add to Home Screen”.', 'التذكير على آيفون: Safari ← مشاركة ← «إضافة إلى الشاشة الرئيسية».')}</span></div>`;
      return '';
    }
    const p = pref();
    const hours = Array.from({ length: 24 }, (_, h) => `<option value="${h}" ${p.hour === h ? 'selected' : ''}>${R.hourText(h)}</option>`).join('');
    // ui-text r3 (settings-r3-2): a reminder at an hour is the clock again (the book read as «كتبنا»; «اقترح قعدة تركيز»
    // is on another page); its hour box is capped so the label keeps one line
    return `<div class="set-row set-rem-row"><span>${icon('alarm')}${L('تذكير يومي بالورد', 'Daily reading reminder')}</span>
      <span class="rm-ctl"><select id="set-remind-hour" aria-label="${L('الساعة', 'Time')}" ${p.on ? '' : 'disabled'}>${hours}</select><label class="switch"><input type="checkbox" id="set-remind" ${p.on ? 'checked' : ''}><i></i></label></span></div>`;
  };
  const friendsSettings = () => P.native || !R.webPushReady() ? '' :
    `<div class="set-row" id="set-friends-row"><span>${icon('usersbell')}${L('إشعارات صحابي', 'Notifications from friends', 'إشعارات أصدقائي')}</span><label class="switch"><input type="checkbox" id="set-inbox-web" ${friendsOn() ? 'checked' : ''}><i></i></label></div>`;
  let blocked = false;
  async function checkNotifications() {
    const p = inboxPlug();
    const st = p && p.status ? await p.status({ lang: L.lang() }).catch(() => null) : null;
    const off = P.native ? st && (st.display === 'denied' || (st.canPost === false && (pref().on || !!(ipref() || {}).on)))
      : R.webPushReady() && Notification.permission === 'denied';
    if (off == null || off === blocked) return;
    blocked = off;
    if (V.state.route === 'settings') V.render();
  }
  document.addEventListener('visibilitychange', () => !document.hidden && checkNotifications());
  V.actions['notif-perm'] = () => inboxPlug().openSettings();
  function blockedSettings() {
    if (!blocked) return '';
    const label = P.native ? L('الإشعارات مقفولة', 'Notifications are off', 'الإشعارات مغلقة')
      : L('الإشعارات مقفولة من المتصفح', 'Notifications are blocked in browser settings', 'الإشعارات محظورة في إعدادات المتصفح');
    // notes67 settings r1-2: a notice, a bell struck through; in the browser a small pill opens two lines on how to
    // allow them (Settings' «؟» sheet, `notifoff`). r2-3: right above the rows it blocks (written first among them),
    // under sounds and vibration
    return `<div class="set-row set-notice" id="notif-blocked"><span id="rem-blocked">${icon('belloff')}${label}</span>
      ${P.native ? (inboxPlug().openSettings ? `<button class="btn ghost sm" data-act="notif-perm">${L('إعدادات الموبايل', 'Phone settings', 'إعدادات الهاتف')}</button>` : '')
        : `<button type="button" class="set-howto" data-act="set-help" data-h="notifoff">${L('إزاي أفتحها؟', 'How to turn on', 'كيف أفعّلها؟')}</button>`}</div>`;
  }
  // notes73 ws-streak: «إنذار السلسلة» last (it also turns Today's row off, so it needs no permission to mean something)
  V.reminderSettings = () => blockedSettings() + dailySettings() + friendsSettings() + inboxSettings() + (V.streakWarnSetting ? V.streakWarnSetting() : '');

  /* ---------- notes73 ws-streak: the streak's last chance at 9 pm (Android only) ----------
     One local notification at 21:00 on a last-chance day (G.lastChance: a daily streak of 3+, no freeze, today not read,
     not a day off), with Today's row's words. A day whose reading keeps the streak with no freeze left also schedules
     tomorrow's (it is cancelled the moment tomorrow is read here). Scheduled again whenever that state changes; cancelled
     when today is read, on a day off, when «إنذار السلسلة» is off, and on sign-out. It never asks for the permission
     (the daily reminder and the cheers ask): only when Android already allows it. The web would need the server's push:
     not built. */
  const STREAK_ID = NOTIF_ID + 90; // outside the daily reminder's ids (allIds), so neither cancels the other
  const streakWords = (n) => ({
    title: L('آخر فرصة للسلسلة 🔥', 'Last chance for your streak 🔥', 'الفرصة الأخيرة للسلسلة 🔥'),
    body: L(`سلسلتك ${L.count(n, 'day')} — اقرا صفحة واحدة عشان متقطعش`, `Your streak is ${L.count(n, 'day')} — read one page to keep it`, `سلسلتك ${L.count(n, 'day')} — اقرأ صفحة واحدة كي لا تنقطع`),
  });
  /* The day (today or tomorrow) the reminder is for, or null. */
  R.streakPlan = () => {
    const G = A.G;
    if (!G || !G.lastChance || !A.Streak || !A.Streak.warnOn()) return null;
    const sv = G.streakView();
    if (sv.weekly) return null;
    const now = new Date();
    const at = (day) => {
      const d = U.parseD(day);
      d.setHours(21, 0, 0, 0);
      return d.getTime() > now.getTime() ? d : null;
    };
    const today = U.today();
    if (G.lastChance()) {
      const t = at(today);
      return t ? { day: today, at: t, n: sv.n } : null;
    }
    // today read (or covered by nothing): with no freeze held, tomorrow is the last chance unless it is a day off
    const s = G.of(A.S.me);
    const tomorrow = U.addDays(today, 1);
    const cfg = G.memberOffCfg ? G.memberOffCfg() : null;
    if (sv.n >= 3 && !sv.fz && s.active && s.active.has(today) && !(cfg && G.isOff(tomorrow, cfg))) return { day: tomorrow, at: at(tomorrow), n: sv.n };
    return null;
  };
  let streakKey = null;
  R.streakSync = async (force) => {
    const LN = P.native ? P.plugin('LocalNotifications') : null;
    if (!LN) return;
    const plan = R.streakPlan();
    const w = plan ? streakWords(plan.n) : null;
    const key = plan ? `${plan.day}|${w.body}` : 'none';
    if (!force && key === streakKey) return;
    streakKey = key;
    await Promise.resolve(LN.cancel({ notifications: [{ id: STREAK_ID }] })).catch(() => {});
    if (!plan) return;
    let ok = false;
    try {
      ok = LN.checkPermissions ? (await LN.checkPermissions()).display === 'granted' : !!pref().on;
    } catch (e) {}
    if (!ok) return;
    await Promise.resolve(LN.schedule({ notifications: [{ id: STREAK_ID, channelId: 'default', title: w.title, body: w.body, isExactNotification: false, schedule: { at: plan.at, allowWhileIdle: true } }] })).catch(() => {});
  };
  V.after.push(() => {
    const S = A.S;
    if (!P.native || !S.me || !A.D.joined() || !A.D.fresh() || !['members', 'books', 'prog', 'notes', 'msgs', 'myProg'].every((k) => S.loaded[k])) return;
    R.streakSync().catch(() => {});
  });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'set-remind') R.set(e.target.checked, +document.getElementById('set-remind-hour').value);
    if (e.target.id === 'set-remind-hour' && pref().on) R.set(true, +e.target.value);
    if (e.target.id === 'set-inbox-web') R.set(pref().on, pref().hour, e.target.checked);
    if (e.target.id === 'set-inbox') e.target.checked ? IN.enable(true) : IN.disable();
    if (e.target.id === 'set-inbox-msg') IN.setMsg(e.target.checked);
  });

  /* ---------- Android app: cheers, nudges and replies as notifications, even with the app closed ----------
     No push service: the app's InboxPlugin asks the database about every 15 minutes (RPC device_inbox) with a
     random token of this phone, registered for my account with register_device. Asked once in a small sheet;
     after that it lives in Settings. Signing out turns it off and forgets the phone (A.Remind.beforeSignOut). */
  const IN = (R.inbox = {});
  const inboxPlug = () => (P.native ? P.plugin('Inbox') : null);
  IN.available = () => {
    const p = inboxPlug();
    return !!(p && p.enable && P.configured && P.sb && P.sb());
  };
  const ipref = () => U.store.get('inboxNotif', null); // {on, token, lang} | {on: false, asked: true} | null (never asked)
  const newToken = () => {
    const b = new Uint8Array(32);
    crypto.getRandomValues(b);
    return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  };
  async function register(token) {
    const { error } = await P.sb().rpc('register_device', { p_token: token, p_lang: L.lang() });
    if (error) throw error;
    const st = await inboxPlug().enable({ url: P.cfg.supabaseUrl, anonKey: P.cfg.supabaseAnonKey, token, lang: L.lang() });
    keepCaps(st);
    U.store.set('inboxNotif', { on: true, token, lang: L.lang() });
    // «المجلس» was turned off on this phone: a new row starts on, so say it again (quietly; Settings shows the truth)
    if (msgPref() === false) P.sb().rpc('device_msgnew', { p_token: token, p_on: false }).then(() => {}, () => {});
  }
  /* What this APK's background check can show beyond cheers and replies (`caps` from the plugin; older APKs have none). */
  const keepCaps = (st) => {
    const caps = st && Array.isArray(st.caps) ? st.caps : [];
    U.store.set('inboxCaps', caps);
  };
  IN.can = (cap) => (U.store.get('inboxCaps', []) || []).includes(cap);
  /* «إشعار برسايل المجلس»: a switch per phone, kept on the server (device_msgnew); on unless turned off. */
  const msgPref = () => U.store.get('msgNotif', true);
  let msgBusy = false;
  IN.setMsg = async (on) => {
    const p = ipref() || {};
    if (msgBusy || !p.on || !p.token) return;
    msgBusy = true;
    try {
      const { data, error } = await P.sb().rpc('device_msgnew', { p_token: p.token, p_on: !!on });
      if (error || data === false) throw error || new Error('not this phone');
      U.store.set('msgNotif', !!on);
      // on again: start from now, so the messages of the muted days don't all arrive at once
      if (on) IN.seenMsgs(new Date().toISOString());
    } catch (e) {
      console.warn('majlis notifications', e);
      U.toast(L('مقدرتش أغيّرها دلوقتي — جرّب تاني بعد شوية', "Couldn't change it right now — try again in a bit", 'تعذّر تغييرها الآن — حاول مجددًا بعد قليل'), 'warn');
    } finally {
      msgBusy = false;
      const el = document.getElementById('set-inbox-msg');
      if (el) el.checked = msgPref() !== false;
    }
  };
  /* «المجلس» read up to `at` in the app: the phone's next look leaves those messages out. */
  IN.seenMsgs = (at) => {
    const p = inboxPlug();
    if (!at || !p || !p.seenMsgs || !IN.can('msgnew') || !(ipref() || {}).on) return;
    Promise.resolve(p.seenMsgs({ at })).catch(() => {});
  };
  let busy = false;
  IN.enable = async (loud) => {
    if (!IN.available() || busy) return false;
    busy = true;
    try {
      const perm = await inboxPlug().requestPermission().catch(() => ({ display: 'granted' }));
      if (!perm || perm.display !== 'granted') {
        U.store.set('inboxNotif', { on: false, asked: true });
        U.toast(L('لازم توافق على الإشعارات من إعدادات الموبايل', 'Allow notifications in your phone settings first', 'اسمح بالإشعارات من إعدادات الهاتف أولًا'), 'warn');
        return false;
      }
      await register((ipref() || {}).token || newToken());
      if (loud) U.toast(`${icon('bell')}<span>${L('تمام! هيوصلك التشجيع والردود حتى والتطبيق مقفول', "Done! Cheers and replies will reach you even when the app is closed", 'تم! سيصلك التشجيع والردود حتى والتطبيق مغلق')}</span>`);
      return true;
    } catch (e) {
      console.warn('inbox notifications', e);
      // Wanted, but not done yet (offline, or the server isn't updated yet): kept, and tried again by itself.
      const prev = ipref() || {};
      U.store.set('inboxNotif', { on: false, asked: true, wanted: true, token: prev.token || newToken() });
      const serverOld = e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function|404/i.test(String(e.message || '')));
      if (loud !== false)
        U.toast(
          serverOld
            ? L('الإشعارات لسه مش جاهزة على السيرفر — هفعّلها لوحدي أول ما تجهز', "Notifications aren't ready on the server yet — they'll switch on by themselves once it is", 'الإشعارات ليست جاهزة على الخادم بعد — سأفعّلها تلقائيًا فور جاهزيتها')
            : L('مقدرتش أفعّل الإشعارات دلوقتي — هجرّب تاني لوحدي بعد شوية', "Couldn't turn on notifications right now — I'll try again by myself soon", 'تعذّر تفعيل الإشعارات الآن — سأحاول مجددًا تلقائيًا بعد قليل'),
          'warn',
        );
      return false;
    } finally {
      busy = false;
      checkNotifications();
      V.render();
      syncSwitch();
    }
  };
  // the screen patch keeps a clicked checkbox's state: put the switch back to what is really stored
  const syncSwitch = () => {
    const el = document.getElementById('set-inbox');
    if (el) el.checked = !!(ipref() || {}).on;
  };
  /* forget: also tell the server to drop this phone (signed in only) */
  IN.disable = async () => {
    const p = ipref() || {};
    U.store.set('inboxNotif', { on: false, asked: true });
    const plug = inboxPlug();
    if (plug && plug.disable) await plug.disable().catch(() => {});
    if (p.token && P.sb && P.sb()) {
      try {
        await P.sb().rpc('unregister_device', { p_token: p.token }); // a thenable, not a Promise
      } catch (e) {}
    }
    V.render();
    syncSwitch();
  };
  /* On start: keep the phone's check scheduled, and re-register when the app language changed. */
  IN.boot = async () => {
    const p = ipref();
    if (!p || !p.on || !p.token || !IN.available() || busy) return;
    try {
      if (p.lang !== L.lang()) await register(p.token);
      else keepCaps(await inboxPlug().enable({ url: P.cfg.supabaseUrl, anonKey: P.cfg.supabaseAnonKey, token: p.token, lang: p.lang }));
    } catch (e) {
      console.warn('inbox notifications', e);
    }
  };
  const setLang = L.set;
  L.set = function () {
    const r = setLang.apply(this, arguments);
    checkNotifications();
    setTimeout(IN.boot, 0);
    return r;
  };

  function inboxSettings() {
    if (!IN.available()) return '';
    const on = !!(ipref() || {}).on;
    // «المجلس»: only on an APK whose background check shows it, and only while these notifications are on
    const msg = on && IN.can('msgnew')
      ? `<div class="set-row" id="set-inbox-msg-row"><span>${icon('chat')}${V.setName(L('إشعار برسايل المجلس', 'Majlis message notifications', 'إشعار برسائل المجلس'), 'msg')}</span><label class="switch"><input type="checkbox" id="set-inbox-msg" ${msgPref() !== false ? 'checked' : ''}><i></i></label></div>`
      : '';
    return `<div class="set-row" id="set-inbox-row"><span>${icon('bell')}${V.setName(L('إشعارات التشجيع والردود', 'Cheer and reply notifications', 'إشعارات التشجيع والردود'), 'inbox')}</span><label class="switch"><input type="checkbox" id="set-inbox" ${on ? 'checked' : ''}><i></i></label></div>${msg}`;
  }

  /* Asked once, gently: a few seconds after the app is ready, when nothing else is on screen. */
  let askTries = 0;
  IN.maybeAsk = () => {
    const pr = ipref();
    // said yes but it didn't go through last time: quietly try again on the next open
    if (pr && pr.wanted && !pr.on && IN.available()) {
      if (A.S.phase === 'ready' && A.D.joined()) IN.enable(false);
      else if (++askTries < 120) setTimeout(IN.maybeAsk, 5000);
      return;
    }
    if (pr || !IN.available()) return;
    // not in a circle yet (just signed up), reading, or another sheet open: try again a bit later
    const later = !A.D.joined() || (A.R && A.R.isOpen()) || (V.sheets && V.sheets.length) || A.S.phase !== 'ready';
    if (later) return ++askTries < 120 && setTimeout(IN.maybeAsk, 5000);
    if (!A.D.canWrite() || !V.takeAuto()) return;
    let answered = false;
    const api = V.sheet({
      title: `${icon('bell')} ${L('يوصلك التشجيع والردود؟', 'Get cheers and replies?', 'هل يصلك التشجيع والردود؟')}`,
      html: `<div class="inbox-ask">
        <p>${L('تشجيع أو تذكير أو رد من الحلقة يوصلك حتى لو التطبيق مقفول.', 'A cheer, nudge or reply from your circle reaches you even when the app is closed.', 'يصلك التشجيع أو التذكير أو الرد من الحلقة حتى لو كان التطبيق مغلقًا.')}</p>
        <p class="muted sm">${L('تقدر تقفلها من الإعدادات.', 'You can turn it off in Settings.', 'يمكنك إيقافها من الإعدادات.')}</p>
        <div class="row-btns end"><button class="btn ghost" data-inbox-ask="no">${L('مش دلوقتي', 'Not now', 'ليس الآن')}</button><button class="btn" data-inbox-ask="yes">${icon('bell')}${L('أيوه، فعّلها', 'Yes, turn on', 'نعم، فعّلها')}</button></div>
      </div>`,
      onMount(body) {
        body.addEventListener('click', (e) => {
          const b = e.target.closest('[data-inbox-ask]');
          if (!b) return;
          const yes = b.dataset.inboxAsk === 'yes';
          answered = true;
          api.close();
          if (yes) IN.enable(true);
          else U.store.set('inboxNotif', { on: false, asked: true });
        });
      },
    });
    api.onClose = () => {
      // closed without an answer counts as «not now»: it stays in Settings, never asked again
      if (!answered && !ipref()) U.store.set('inboxNotif', { on: false, asked: true });
    };
  };

  /* n68 «أخطاء ١»: the circle a tapped notification is about. Its id first (the APK's `circleId` from device_inbox's
     `cid`; the web push's `?c=`): a circle I'm no longer in is none. Without an id (an older APK or database) its name,
     as before, when only one of my circles has it and it isn't the open one's. null = stay in the open circle. */
  IN.circleFor = (r, cur) => {
    const list = A.CIRCLES || [];
    if (r.circleId) return list.find((c) => c.id === r.circleId) || null;
    if (!r.circle) return null;
    const curName = (P.circle && P.circle() && P.circle().name) || cur.name;
    const same = list.filter((c) => c.name === r.circle);
    return curName !== r.circle && same.length === 1 ? same[0] : null;
  };
  /* A web push's tap (notify: `./?c=<circle>&open=inbox`, opened or navigated to by the service worker): taken once
     here and handled as the APK's launch is; the address loses it so a reload never repeats it. */
  let webAsk = null;
  const readWebAsk = (href) => {
    try {
      const u = new URL(href, location.href);
      if (u.searchParams.get('open') !== 'inbox' || u.searchParams.get('mj') || u.searchParams.get('dm')) return null;
      const c = u.searchParams.get('c') || '';
      return { open: 'inbox', circleId: /^[0-9a-f-]{36}$/i.test(c) ? c : '' };
    } catch (e) {
      return null;
    }
  };
  if (!P.native) {
    webAsk = readWebAsk(location.href);
    if (webAsk) {
      try {
        const u = new URL(location.href);
        u.searchParams.delete('open');
        u.searchParams.delete('c');
        history.replaceState(history.state, '', u.pathname + u.search + u.hash);
      } catch (e) {}
    }
    // a window the worker couldn't take to the address (not under its control) gets the address as a message
    if ('serviceWorker' in navigator)
      navigator.serviceWorker.addEventListener('message', (e) => {
        const d = e.data || {};
        if (d.type !== 'NAVIGATE' || !d.url) return;
        const ask = readWebAsk(d.url);
        if (!ask) return location.assign(d.url);
        webAsk = ask;
        IN.launch();
      });
  }

  /* A tapped notification or widget: open «الجديد ليك», «اليوم», or the book. A notification from another of my
     circles (its id, else its name, comes with it: IN.circleFor) opens that circle first: the app restarts in it, as
     «بدّل» does, and its «الجديد ليك» opens after the restart (`launchInbox`). */
  IN.launch = async () => {
    const p = inboxPlug();
    let r = null;
    if (p && p.takeLaunch) {
      try {
        r = await p.takeLaunch();
      } catch (e) {}
    }
    if ((!r || !r.open) && webAsk) {
      r = webAsk;
      webAsk = null;
    }
    const after = U.store.get('launchInbox', null);
    if ((!r || !r.open) && after) {
      U.store.set('launchInbox', null);
      if (after.c === U.store.get('circle', null) && Date.now() - after.at < 120000)
        r = after.open === 'majlis' ? { open: 'majlis', book: after.book || '', msg: after.msg || '' } : { open: 'inbox' };
    }
    if (!r || !r.open) return;
    for (let i = 0; i < 60 && !(A.S.phase === 'ready' && A.S.loaded.books && A.D.joined()); i++) await new Promise((ok) => setTimeout(ok, 250));
    if (!A.D.joined()) return;
    if ((r.open === 'inbox' || r.open === 'majlis') && (r.circleId || r.circle) && A.CIRCLE) {
      const cur = A.CIRCLE;
      const to = IN.circleFor(r, cur);
      if (to && to.id !== cur.id) {
        U.store.set('launchInbox', Object.assign({ c: to.id, at: Date.now() }, r.open === 'majlis' ? { open: 'majlis', book: r.book || '', msg: r.msg || '' } : {}));
        U.store.set('circle', to.id);
        return location.reload();
      }
    }
    // «رسالة خاصة من ⁨سارة⁩» (dm.js): that thread, whichever circle is open (threads belong to two people)
    if (r.open === 'dm' && r.thread && A.DM) return A.DM.launch(r.thread);
    // «رسايل جديدة عن ⁨الكتاب⁩»: «المجلس» on that book's messages (the circle's whole stream when it has none)
    if (r.open === 'majlis' && V.openMajlis) {
      if (A.R.isOpen()) A.R.close();
      while (V.sheets && V.sheets.length) V.sheets[V.sheets.length - 1].close();
      // a mention: the cached messages may not hold it yet; wait for it or for fresh data (as majlis.js's ?mj= does).
      // Back from the background (warm) the first refresh is long done: a catch-up is asked now and waited for (one
      // that started after the tap, P.syncedAt), never the old «fresh» (fix2 #12)
      const has = () => A.S.msgs.some((m) => m.id === r.msg);
      const warm = !!(A.D.fresh && A.D.fresh());
      const t0 = Date.now();
      if (r.msg && warm && !has() && A.P && A.P.resync) A.P.resync();
      const fresh = () => A.S.loaded.msgs && (navigator.onLine === false || (warm ? ((A.P && A.P.syncedAt) || 0) >= t0 : A.D.fresh && A.D.fresh()));
      for (let i = 0; i < 60 && r.msg && !has() && !fresh(); i++) await new Promise((ok) => setTimeout(ok, 250));
      if (r.msg && A.S.msgs.some((m) => m.id === r.msg)) return V.openMajlis(null, null, r.msg); // a mention (notes64 M)
      return V.openMajlis(r.book && A.S.books.get(r.book) ? r.book : null);
    }
    // my own book (the widget may show one, notes73 r6): it comes after the circle's
    for (let i = 0; i < 20 && r.open === 'book' && A.D.isPrivate(r.book || '') && !A.S.loaded.myBooks; i++) await new Promise((ok) => setTimeout(ok, 250));
    if (r.open === 'book' && r.book && A.D.book(r.book)) {
      if (A.R.isOpen() && A.R.current && A.R.current().bookId === r.book) return;
      if (A.R.isOpen()) A.R.close();
      // the page is worked out now, as Today's button does (G.openFor), never the one baked into the widget's data
      // when it was last pushed (round 59: a stale page in the circle's portion opened there). Wait a little for my
      // progress and my place to be there and fresh; past that (offline, slow), the baked page
      for (let i = 0; i < 12 && !(A.S.loaded.prog && A.S.loaded.priv && (A.D.fresh() || navigator.onLine === false)); i++) await new Promise((ok) => setTimeout(ok, 250));
      const b = A.D.book(r.book);
      const live = A.S.loaded.prog && A.S.loaded.priv && b ? A.G.openFor(b, { w: A.G.myCurrent(b) }).p : 0;
      const page = live || +r.page || 0;
      if (A.R.isOpen() && A.R.current && A.R.current().bookId === r.book) return; // the same book opened meanwhile (Today's button): left as it is
      if (A.R.isOpen()) A.R.close(); // another one opened meanwhile
      return A.R.open(r.book, page ? { page } : {});
    }
    if (A.R.isOpen()) A.R.close();
    while (V.sheets && V.sheets.length) V.sheets[V.sheets.length - 1].close();
    V.go('home');
    if (r.open === 'inbox' && V.openInbox) V.openInbox();
  };
  let launchHooked = false;
  const hookLaunch = () => {
    const p = inboxPlug();
    if (launchHooked || !p) return;
    launchHooked = true;
    if (p.addListener) Promise.resolve(p.addListener('launch', () => IN.launch())).catch(() => {});
    document.addEventListener('visibilitychange', () => !document.hidden && IN.launch());
  };

  /* Called from main.js after sign-in (twice: right away and once the circle has synced). */
  let booted = false;
  const remindBoot = R.boot;
  R.boot = () => {
    checkNotifications();
    remindBoot();
    hookLaunch();
    IN.launch();
    IN.boot();
    if (!booted) {
      booted = true;
      setTimeout(IN.maybeAsk, 4000);
    }
  };

  /* notes64 fix4: sign-out takes this browser's web push with it (a shared phone): the server's row first, while still
     signed in (≤ 2.5 s, best effort), then the browser's own subscription even when that failed, so the next account
     here never gets the last one's reminders, «خاص» or mentions; it makes a fresh one when it turns reminders on. */
  async function dropWebPush() {
    if (P.native || !('serviceWorker' in navigator) || !('PushManager' in window)) return;
    const reg = await navigator.serviceWorker.getRegistration().catch(() => null);
    const sub = reg && reg.pushManager ? await reg.pushManager.getSubscription().catch(() => null) : null;
    if (!sub) return;
    const del = Promise.resolve()
      .then(() => P.sb().from('push_subscriptions').delete().eq('endpoint', sub.endpoint))
      .catch(() => {});
    await Promise.race([del, new Promise((ok) => setTimeout(ok, 2500))]);
    await sub.unsubscribe().catch(() => {});
  }

  /* Sign-out (auth.js): stop the phone's checks, forget it on the server, empty the widget. Never waits > 4 s. */
  R.beforeSignOut = () => {
    if (P.native) U.store.del('remind'); // a render during sign-out must not schedule them again
    return Promise.race([
      // the streak's 9 pm reminder (notes73) first, then the daily reminder's ids
      Promise.all([P.native && P.plugin('LocalNotifications') && Promise.resolve(P.plugin('LocalNotifications').cancel({ notifications: [{ id: STREAK_ID }] })).catch(() => {}), P.native && cancelNative(), IN.disable().catch(() => {}), dropWebPush().catch(() => {}), A.Widget && A.Widget.clear ? A.Widget.clear() : null]),
      new Promise((ok) => setTimeout(ok, 4000)),
    ]);
  };
})();
