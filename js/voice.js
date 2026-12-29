/* Voice notes in «المجلس» (round 50, owner change 7 of .ui-climb/notes48/spec-v2.md; the server's side:
   supabase/migrations/20261204120000_voice.sql).

   Data
     A voice note is the ordinary msgs doc with aud: {p, sec, kb} and the stand-in text «🎙 رسالة صوتية» (pt: 1),
     which older apps print and new ones hide. Its one file is '<circle>/<book>/<me>/<message id>.webm' (.m4a from
     Safari's MP4/AAC, .ogg), or '<circle>/_c/<me>/<message id>.webm' for a message with no book (b: '_c'), in the
     pictures' private bucket 'pics': the same readers, deleters and caps (one of the 30 a day, bytes in the circle's
     200 MB "pictures and voice"). The bytes go through pics.js's IndexedDB cache (Pics.blob). In «المجلس» a voice
     note carries the box's tag (ref, b, ch from V.mjWhere) like words do; never on private books.

   In the box (Voice.tile, beside 📷): hold 🎙 to record, let go to send, slide away to cancel; a tap starts a
   recording with «إلغاء» and send buttons. 3 minutes at most: a hold is sent then; a tap-started one stops and waits for
   send or «إلغاء». The app hidden or the hold taken by the browser (pointercancel) stops the recording too: what was
   recorded waits for send or «إلغاء» (never sent by itself). The mic is asked for on the first use;
   refused (or no MediaRecorder, or an APK from before RECORD_AUDIO) → a short line saying what to do.
   In the bubble (Voice.bubble): play/pause, a seek bar, the length; one plays at a time (one <audio> for the app). */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, P } = A;
  const esc = U.esc;
  const icon = U.icon;
  const Voice = (A.Voice = {});

  let CAP = 180e3; // 3 minutes (the tests shorten it: Voice._cap)
  const TAP = 350; // a press shorter than this is a tap (the recording then waits for a button)
  const AWAY = 72; // px: a hold let go this far from where it started is cancelled
  const HARD = 2 * 1024 * 1024 - 8192; // the bucket's limit (~32 kbit/s: 3 minutes is under 1 MB)
  const EXT = { webm: 'audio/webm', ogg: 'audio/ogg', m4a: 'audio/mp4' };
  const SVG = {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0"/><path d="M12 17.5V21"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
  };
  const ic = (n) => (SVG[n] ? `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${SVG[n]}</svg>` : icon(n));

  /* ---------- reading a message ---------- */
  const extOf = (p) => (/\.(webm|ogg|m4a)$/.exec(p || '') || [])[1] || '';
  // a voice note this app plays: its file is the sender's own, in the folder of the message's book (the server checks
  // the same when it is sent)
  Voice.ok = (m, dm = false) => {
    const a = m && m.aud;
    if (!a || typeof a !== 'object' || typeof a.p !== 'string' || a.p.includes('..') || !extOf(a.p) || !(+a.sec > 0)) return false;
    if (dm) return a.p.endsWith(`/_dm/${m.sender}/${m.id}/voice.${extOf(a.p)}`);
    const C = P.pics ? P.pics.circle() : '';
    return !!C && a.p.startsWith(`${C}/${m.b}/${m.by}/`);
  };
  // «٠:٤٢», «٢:٠٥» (Arabic digits through L.num); timeHtml wraps «:» so CSS adds crisp visual spacing without changing textContent
  Voice.time = (s) => {
    s = Math.max(0, Math.round(+s || 0));
    return `${L.num(Math.floor(s / 60))}:${L.num(s % 60, { minimumIntegerDigits: 2 })}`;
  };
  Voice.timeHtml = (s) => {
    s = Math.max(0, Math.round(+s || 0));
    return `<span>${L.num(Math.floor(s / 60))}</span><i class="vn-sep">:</i><span>${L.num(s % 60, { minimumIntegerDigits: 2 })}</span>`;
  };
  Voice.standIn = () => L('🎙 رسالة صوتية', '🎙 Voice message', '🎙 رسالة صوتية');
  Voice.hideText = (m) => !!(m && m.aud && m.pt);
  // in a quote, a reply's line, the inbox: «🎙 رسالة صوتية ٠:٤٢» ('' when it isn't one)
  Voice.quote = (m) => (m && m.aud ? `${Voice.standIn()}${Voice.ok(m) ? ' ' + Voice.time(m.aud.sec) : ''}` : '');
  // a circle book (as pictures), or no book at all ('_c': the circle's «عام» of «المجلس»; its files in '<circle>/_c/')
  Voice.can = (b) => !!(A.Pics && (b === '_c' ? P.pics && D.canWrite() : A.Pics.can(b)));

  /* ---------- words ---------- */
  const howTo = () =>
    P.native
      ? L('المايك مقفول للتطبيق. افتح إعدادات الموبايل ← التطبيقات ← «نقرأ سوا» ← الأذونات، واسمح بالميكروفون.', 'The app may not use the mic. Open the phone’s Settings → Apps → Read Together → Permissions, and allow the microphone.', 'الميكروفون مغلق للتطبيق. افتح إعدادات الهاتف ← التطبيقات ← «نقرأ سوا» ← الأذونات، واسمح بالميكروفون.')
      : L('المتصفح مش سامح بالمايك. دوس على علامة القفل جنب عنوان الصفحة، واسمح بالميكروفون، وجرّب تاني.', 'The browser blocks the mic. Tap the lock beside the address, allow the microphone, and try again.', 'المتصفح يمنع الميكروفون. اضغط علامة القفل بجانب العنوان، واسمح بالميكروفون، وحاول مجددًا.');
  const noRec = () => L('الجهاز ده مش بيعرف يسجّل صوت هنا. جرّب كروم أو سفاري جديد.', "This device can't record sound here. Try a recent Chrome or Safari.", 'لا يستطيع هذا الجهاز تسجيل الصوت هنا. جرّب كروم أو سفاري حديثًا.');
  const noMic = () => L('مش لاقي مايك شغّال على الجهاز ده.', "Couldn't find a working mic on this device.", 'لم أجد ميكروفونًا يعمل على هذا الجهاز.');
  const oldApk = () => L('حدّث التطبيق عشان تسجّل', 'Update the app to record', 'حدّث التطبيق لتسجّل');
  const offMsg = () => L('محتاج إنترنت عشان الرسالة الصوتية تتبعت. هتفضل مستنية هنا.', 'Voice messages need the internet to send. It will wait here.', 'تحتاج الرسالة الصوتية إلى الإنترنت لتُرسَل. ستبقى هنا بانتظارك.');
  const goneMsg = () => L('الرسايل الصوتية مش متاحة دلوقتي. جرّب بعدين.', "Voice messages aren't available right now. Try later.", 'الرسائل الصوتية غير متاحة الآن. حاول لاحقًا.');
  const dayMsg = () => L('خلّصت النهارده: ٣٠ صورة ورسالة صوتية في اليوم. جرّب بكرة.', "You've used today's 30 pictures and voice messages. Try tomorrow.", 'استهلكت حدّ اليوم: ٣٠ صورة ورسالة صوتية في اليوم. حاول غدًا.');
  const fullMsg = () => L('مساحة الصور والصوت في الحلقة خلصت (٢٠٠ ميجا). اطلب من صاحب الحلقة أو المشرف يمسح حاجات قديمة.', "The circle's space for pictures and voice is full (200 MB). Ask the owner or an admin to delete some old ones.", 'امتلأت مساحة الصور والصوت في الحلقة (٢٠٠ ميغابايت). اطلب من صاحب الحلقة أو المشرف حذف بعض القديم.');
  let dayFree = false; // the circle's owner and admins have no day cap (pics_usage says dayFree)
  const sendErr = (e) =>
    e && e.code === 'unavailable'
      ? goneMsg()
      : e && e.code === 'denied' && dayFree
        ? L('السيرفر رفض الرسالة الصوتية: يمكن المساحة خلصت.', 'The server refused the voice message: maybe no space left.', 'رفض الخادم الرسالة الصوتية: ربما امتلأت المساحة.')
      : e && e.code === 'denied'
        ? L('السيرفر رفض الرسالة الصوتية: يمكن عدّيت ٣٠ صورة ورسالة صوتية النهارده، أو المساحة خلصت.', 'The server refused the voice message: maybe 30 pictures and voice messages today already, or no space left.', 'رفض الخادم الرسالة الصوتية: ربما تجاوزت ٣٠ صورة ورسالة صوتية اليوم، أو امتلأت المساحة.')
        : L('الرسالة الصوتية مااتبعتتش. اتأكد من النت وجرّب تاني.', "The voice message wasn't sent. Check your connection and try again.", 'لم تُرسل الرسالة الصوتية. تأكد من اتصالك وحاول مجددًا.');

  /* ---------- the mic ---------- */
  // an APK from before RECORD_AUDIO can't record (its WebView is refused the mic): it says to update
  let declared = null;
  const apkOk = async () => {
    if (!P.native || P.cfg.playBuild) return true; // Play always declares the mic and has no AppUpdate plugin
    if (declared != null) return declared;
    const pl = P.plugin && P.plugin('AppUpdate');
    try {
      const r = pl && typeof pl.declares === 'function' ? await pl.declares({ name: 'android.permission.RECORD_AUDIO' }) : null;
      declared = !!(r && r.yes);
    } catch (e) {
      declared = false;
    }
    return declared;
  };
  // Opus/WebM where MediaRecorder has it, else MP4/AAC (Safari), else Ogg
  const pickFormat = () => {
    const MR = window.MediaRecorder;
    if (!MR) return null;
    const can = (t) => {
      try {
        return !MR.isTypeSupported || MR.isTypeSupported(t);
      } catch (e) {
        return false;
      }
    };
    for (const [mime, ext] of [['audio/webm;codecs=opus', 'webm'], ['audio/mp4', 'm4a'], ['audio/ogg;codecs=opus', 'ogg'], ['audio/webm', 'webm']]) if (can(mime)) return { mime, ext };
    return null;
  };
  const extFor = (mime, fallback) => (/mp4|aac/i.test(mime || '') ? 'm4a' : /ogg/i.test(mime || '') ? 'ogg' : /webm/i.test(mime || '') ? 'webm' : fallback);

  /* ---------- recording (state, not DOM: redraws keep it) ----------
     REC = {key, b, ch, mode: 'hold' | 'tap' | 'ready' (stopped, waiting for a button: after a failed send) | 'busy',
            downAt, x, y, pid, away, stream, rec, chunks, ext, t0, t1, blob, sec} */
  let REC = null;
  let tickT = 0;
  const elapsed = (st) => (st.t0 ? ((st.t1 || performance.now()) - st.t0) / 1000 : 0);
  const stopTracks = (st) => {
    if (st.stream) for (const t of st.stream.getTracks()) t.stop();
    st.stream = null;
  };
  const drop = (st) => {
    clearInterval(tickT);
    stopTracks(st);
    if (st.rec && st.rec.state !== 'inactive') {
      try {
        st.rec.stop();
      } catch (e) {}
    }
    if (REC === st) REC = null;
    V.render();
  };
  const fail = (st, msg) => {
    drop(st);
    U.toast(msg, 'warn');
  };
  const start = async (st) => {
    if (!(await apkOk())) return fail(st, oldApk());
    const fmt = pickFormat();
    if (!fmt || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return fail(st, noRec());
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      return fail(st, e && /NotAllowed|Security|Permission/i.test(e.name || '') ? howTo() : noMic());
    }
    st.stream = stream;
    if (REC !== st) return stopTracks(st); // cancelled while the mic was being asked for
    if (document.hidden) return drop(st); // the app went away while the mic was being asked for: nothing recorded
    let rec;
    try {
      rec = new MediaRecorder(stream, { mimeType: fmt.mime, audioBitsPerSecond: 32000 });
    } catch (e) {
      try {
        rec = new MediaRecorder(stream);
      } catch (e2) {
        return fail(st, noRec());
      }
    }
    st.ext = extFor(rec.mimeType, fmt.ext);
    st.chunks = [];
    rec.ondataavailable = (e) => e.data && e.data.size && st.chunks.push(e.data);
    st.rec = rec;
    rec.start(1000);
    st.t0 = performance.now();
    U.buzz('soft');
    clearInterval(tickT);
    tickT = setInterval(tick, 200);
    V.render();
  };
  // the timer, in place (no redraw); at the cap a hold is sent, any other recording stops and waits for a button
  const tick = () => {
    const st = REC;
    if (!st || !st.t0 || st.t1) return clearInterval(tickT);
    const s = elapsed(st);
    for (const el of document.querySelectorAll(`.vrec[data-k="${CSS.escape(st.key)}"]`)) {
      const t = el.querySelector('.vrec-t');
      const sec = Math.floor(s);
      const txt = Voice.time(sec);
      if (t && t.dataset.t !== txt) {
        t.dataset.t = txt;
        t.innerHTML = Voice.timeHtml(sec);
      }
      el.style.setProperty('--vp', Math.min(100, (s * 1000 * 100) / CAP).toFixed(1) + '%');
    }
    if (s * 1000 >= CAP) {
      if (st.mode === 'hold') {
        U.toast(L('٣ دقايق بالكتير — اتبعتت.', '3 minutes at most — sent.', '٣ دقائق على الأكثر — أُرسلت.'));
        finish(st, true);
      } else {
        U.toast(L('٣ دقايق بالكتير — ابعتها أو الغيها.', '3 minutes at most — send it or cancel.', '٣ دقائق على الأكثر — أرسلها أو ألغِها.'));
        keep(st);
      }
    }
  };
  const halt = (st) =>
    new Promise((res) => {
      const r = st.rec;
      const done = () => {
        stopTracks(st);
        res();
      };
      if (!r || r.state === 'inactive') return done();
      r.onstop = done;
      try {
        r.stop();
      } catch (e) {
        done();
      }
    });
  // stop the mic and keep what was recorded (st.blob, st.sec)
  const capture = async (st) => {
    clearInterval(tickT);
    if (!st.rec || st.blob) return;
    st.t1 = performance.now();
    st.mode = 'busy';
    await halt(st);
    st.blob = new Blob(st.chunks, { type: EXT[st.ext] });
    st.sec = Math.min(CAP / 1000, elapsed(st));
  };
  /* Stop it and wait for a button ('ready': send or «إلغاء»): the app hidden, the hold taken by the browser, the cap
     of a tap-started recording. Never sends. */
  const keep = async (st) => {
    if (!st || st.mode === 'busy' || st.mode === 'ready') return;
    await capture(st);
    if (REC !== st) return;
    st.mode = 'ready';
    V.render();
  };
  /* Stop and send it (or drop it). A failed send keeps it ('ready': send again or cancel). */
  const finish = async (st, send) => {
    if (!st || st.mode === 'busy') return;
    await capture(st);
    if (!send || !st.blob || REC !== st) return drop(st);
    if (st.sec < 1) {
      drop(st);
      return U.toast(L('التسجيل قصير قوي. دوس على 🎙 وسيبه بعد ما تخلّص كلامك.', 'Too short. Hold 🎙 and let go when you finish speaking.', 'التسجيل قصير جدًا. اضغط 🎙 مطولًا واتركه حين تنتهي من كلامك.'), 'warn');
    }
    if (st.blob.size > HARD) return fail(st, L('التسجيل كبير قوي. سجّل رسالة أقصر.', 'That recording is too big. Record a shorter one.', 'التسجيل كبير جدًا. سجّل رسالة أقصر.'));
    st.mode = 'busy';
    V.render();
    const ok = await Voice.send(st);
    if (REC !== st) return;
    if (ok) {
      drop(st);
      const box = document.getElementById('msgs-' + st.key);
      if (box) box.scrollTop = box.scrollHeight;
    } else {
      st.mode = 'ready';
      V.render();
    }
  };

  /* Upload the file, then the message (as pictures: anything failing takes back what went, unless the message may
     have gone in with its answer lost — then the server is asked). */
  Voice.send = async (st) => {
    if (navigator.onLine === false) return U.toast(offMsg(), 'warn'), false;
    let u;
    try {
      u = await A.Pics.usage();
    } catch (e) {
      U.toast(e && e.code === 'unavailable' ? goneMsg() : offMsg(), 'warn');
      return false;
    }
    dayFree = !!(u && u.dayFree);
    if (u && !dayFree && u.today + 1 > u.dayMax) return U.toast(dayMsg(), 'warn'), false;
    // «خاص» is on my own space (dmMax, n68 xq); a server from before it still counts the open circle's
    const dm = st.key.startsWith('dm-');
    if (u && dm && u.dmMax != null) {
      if (u.dm + st.blob.size > u.dmMax) return U.toast(A.Pics.dmFull(), 'warn'), false;
    } else if (u && u.bytes + st.blob.size > u.max) return U.toast(fullMsg(), 'warn'), false;
    if (dm) return A.DM.sendVoice(st, EXT[st.ext]).then((ok) => (ok && A.Pics.dmRefresh(), ok));
    // «المجلس»: the box's tag as it is now (majlis.js: b and ch for older apps, ref for the tag), as a text message
    const to = st.mj && V.mjWhere ? V.mjWhere(st.key) : { b: st.b, ch: st.ch, ref: null };
    if (!Voice.can(to.b)) return U.toast(goneMsg(), 'warn'), false;
    const mid = D.newId();
    const path = `${P.pics.circle()}/${to.b}/${S.me}/${mid}.${st.ext}`;
    const re = V.replyTo && V.replyTo.key === st.key ? V.replyTo.mid : '';
    let up = false, tried = false;
    try {
      await P.pics.upload(path, st.blob, EXT[st.ext]);
      up = true;
      tried = true;
      await D.set(`msgs/${mid}`, Object.assign({ b: to.b, ch: to.ch, by: S.me, text: Voice.standIn(), pt: 1, at: U.nowIso(), re, react: {}, aud: { p: path, sec: Math.max(1, Math.round(st.sec)), kb: Math.max(1, Math.round(st.blob.size / 1024)) } }, to.ref ? { ref: to.ref } : {}));
      if (A.Use) A.Use.hit('voice.send');
    } catch (e) {
      console.warn('send voice', e);
      let there = false;
      if (tried) there = await P.pics.msgThere(mid).catch(() => null);
      if (there !== true) {
        if (there === null) {
          U.toast(L('مش متأكد إن الرسالة الصوتية اتبعتت. بص على المجلس لما النت يرجع قبل ما تبعتها تاني.', "Not sure the voice message went. Check the Majlis once you're back online before sending it again.", 'لست متأكدًا من إرسال الرسالة الصوتية. تحقّق من المجلس حين يعود الاتصال قبل إرسالها مرة أخرى.'), 'warn');
          return false;
        }
        if (up) P.pics.remove([path]).catch(() => {});
        U.toast(sendErr(e), 'warn');
        return false;
      }
    }
    LOCAL.set(path, st.blob); // what I sent plays from these bytes (no download)
    if (re) V.replyTo = null;
    if (to.ref && V.mjSent) V.mjSent(st.key); // the box goes back to the filter's tag, as after words
    return true;
  };

  /* ---------- the box: the 🎙 tile, and the recording bar in place of the words while it records ---------- */
  Voice.tile = (b, ch, key) => {
    if (!Voice.can(b)) return '';
    const st = REC && REC.key === key ? REC : null;
    return `<button type="button" class="ib vn-mic${st ? ' on' : ''}" data-vk="${esc(key)}" data-b="${esc(b)}" data-ch="${esc(ch)}" aria-label="${L('رسالة صوتية: دوس واستمر وسيب عشان تبعت، أو دوسة واحدة', 'Voice message: hold and let go to send, or tap once', 'رسالة صوتية: اضغط مطولًا واترك لترسل، أو اضغط مرة')}">${ic('mic')}</button>${st ? bar(st) : ''}`;
  };
  const bar = (st) => {
    const k = esc(st.key);
    const s = elapsed(st);
    const p = `--vp:${Math.min(100, (s * 1000 * 100) / CAP).toFixed(1)}%`;
    const time = st.t0 ? `<span class="vrec-dot" aria-hidden="true"></span><b class="vrec-t" dir="ltr" data-t="${esc(Voice.time(Math.floor(s)))}">${Voice.timeHtml(Math.floor(s))}</b>` : `<span class="vrec-wait">${L('بنستنى المايك…', 'Waiting for the mic…', 'بانتظار الميكروفون…')}</span>`;
    if (st.mode === 'hold')
      return `<div class="vrec hold${st.away ? ' away' : ''}" data-k="${k}" style="${p}" role="status">${time}<span class="vrec-h">${st.away ? L('سيب عشان تلغي', 'Let go to cancel', 'اترك للإلغاء') : L('سيب تبعت • اسحب تلغي', 'Let go: send • Slide: cancel', 'اترك للإرسال • اسحب للإلغاء')}</span></div>`;
    if (st.mode === 'busy') return `<div class="vrec busy" data-k="${k}" style="${p}" role="status">${time}<span class="vrec-h">${L('بتتبعت…', 'Sending…', 'يجري الإرسال…')}</span></div>`;
    return `<div class="vrec tap${st.mode === 'ready' ? ' ready' : ''}" data-k="${k}" style="${p}" role="status">${time}<span class="vrec-sp"></span>
      <button type="button" class="vrec-x" data-act="vrec-x" aria-label="${L('إلغاء التسجيل', 'Cancel the recording', 'إلغاء التسجيل')}">${icon('close')}<span>${L('إلغاء', 'Cancel', 'إلغاء')}</span></button>
      <button type="button" class="btn icon-only vrec-go" data-act="vrec-send" aria-label="${L('ابعت الرسالة الصوتية', 'Send the voice message', 'أرسل الرسالة الصوتية')}">${icon('send', 'flip-rtl')}</button></div>`;
  };
  V.actions['vrec-x'] = () => REC && REC.mode !== 'busy' && drop(REC);
  V.actions['vrec-send'] = () => REC && finish(REC, true);
  const begin = (t, e) => {
    const f = t.closest('form[data-send]');
    const st = { key: t.dataset.vk, b: t.dataset.b, ch: t.dataset.ch || 'gen', mj: !!(f && f.dataset.stream), mode: e ? 'hold' : 'tap', downAt: performance.now(), x: e ? e.clientX : 0, y: e ? e.clientY : 0, pid: e ? e.pointerId : null, away: false };
    REC = st;
    leave(); // nothing plays while recording
    V.render();
    start(st);
  };
  document.addEventListener('pointerdown', (e) => {
    const t = e.target.closest && e.target.closest('.vn-mic');
    if (!t || e.button > 0) return;
    e.preventDefault();
    if (REC) {
      // a tap-started (or kept) recording: the tile sends it too
      if (REC.key === t.dataset.vk && (REC.mode === 'tap' || REC.mode === 'ready')) finish(REC, true);
      return;
    }
    begin(t, e);
  });
  document.addEventListener('pointermove', (e) => {
    const st = REC;
    if (!st || st.mode !== 'hold' || e.pointerId !== st.pid) return;
    const away = Math.hypot(e.clientX - st.x, e.clientY - st.y) > AWAY;
    if (away === st.away) return;
    st.away = away;
    V.render();
  });
  const up = (e) => {
    const st = REC;
    if (!st || st.mode !== 'hold' || e.pointerId !== st.pid) return;
    if (st.away && (e.type === 'pointercancel' || !st.rec || performance.now() - st.downAt < TAP)) return drop(st);
    // the browser took the gesture (a scroll…) while recording: it stops and waits for send or «إلغاء»
    if (e.type === 'pointercancel' && st.rec) return keep(st);
    // a quick tap, or let go (or taken) before the mic was ready: it goes on, with buttons
    if (e.type === 'pointercancel' || !st.rec || performance.now() - st.downAt < TAP) {
      st.mode = 'tap';
      return V.render();
    }
    if (st.away) {
      drop(st);
      return U.toast(L('اتلغى التسجيل', 'Recording cancelled', 'أُلغي التسجيل'));
    }
    finish(st, true);
  };
  document.addEventListener('pointerup', up);
  document.addEventListener('pointercancel', up);
  document.addEventListener('contextmenu', (e) => e.target.closest && e.target.closest('.vn-mic') && e.preventDefault());
  // the keyboard (Enter / Space on the tile): a tap
  document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('.vn-mic');
    if (!t || e.detail !== 0) return;
    if (!REC) begin(t, null);
    else if (REC.key === t.dataset.vk && (REC.mode === 'tap' || REC.mode === 'ready')) finish(REC, true);
  });
  // the app hidden while recording (a hold: no let-go will come): the mic stops and what was recorded waits for a button
  document.addEventListener('visibilitychange', () => {
    const st = REC;
    if (!document.hidden || !st || (st.mode !== 'hold' && st.mode !== 'tap')) return;
    if (st.rec) return keep(st);
    st.mode = 'tap'; // the mic not ready yet: start() drops it if the app is still hidden then
    V.render();
  });

  /* ---------- playing: one <audio> for the app, so only one plays at a time ---------- */
  const LOCAL = new Map(); // path → the bytes I just recorded
  const POS = new Map(); // message id → where it was left (paused, or another started)
  const PL = { mid: '', url: '', playing: false, loading: false, pos: 0 };
  let AU = null;
  let held = ''; // a seek bar under a finger: the time doesn't move it
  const mine = () => !!(AU && PL.url && AU.src === PL.url);
  const au = () => {
    if (AU) return AU;
    AU = new Audio();
    AU.preload = 'auto';
    AU.addEventListener('timeupdate', () => {
      if (!mine() || PL.loading) return;
      PL.pos = AU.currentTime;
      paint(PL.mid);
    });
    AU.addEventListener('play', () => {
      if (!mine()) return;
      PL.playing = true;
      paint(PL.mid);
    });
    AU.addEventListener('pause', () => {
      if (!mine() || PL.loading) return;
      PL.playing = false;
      paint(PL.mid);
    });
    AU.addEventListener('ended', () => {
      if (!mine() || PL.loading) return;
      PL.playing = false;
      PL.pos = 0;
      AU.currentTime = 0;
      paint(PL.mid);
    });
    return AU;
  };
  // the one playing (or loaded) stops and keeps its place; clear = forget the place too
  const leave = (clear) => {
    if (!PL.mid) return;
    const old = PL.mid;
    if (AU && mine()) POS.set(old, AU.currentTime || PL.pos);
    if (AU) {
      AU.pause();
      AU.removeAttribute('src');
      AU.load();
    }
    if (PL.url) URL.revokeObjectURL(PL.url);
    Object.assign(PL, { mid: '', url: '', playing: false, loading: false, pos: 0 });
    if (clear) POS.delete(old);
    paint(old);
  };
  /* A recorded WebM has no length in its header (duration Infinity): run to the end once, so the seek bar works. */
  const ready = (a) =>
    new Promise((res) => {
      let t = 0;
      const done = () => {
        clearTimeout(t);
        a.removeEventListener('durationchange', fix);
        res();
      };
      const fix = () => {
        if (!Number.isFinite(a.duration)) return;
        a.currentTime = 0;
        done();
      };
      const meta = () => {
        if (Number.isFinite(a.duration)) return done();
        a.addEventListener('durationchange', fix);
        a.currentTime = 1e7;
      };
      t = setTimeout(done, 4000);
      if (a.readyState >= 1) meta();
      else a.addEventListener('loadedmetadata', meta, { once: true });
    });
  const cantPlay = () => L('الموبايل ده مش بيشغّل النوع ده من الصوت. جرّب من موبايل تاني أو كمبيوتر.', "This phone can't play this kind of audio. Try another phone or a computer.", 'لا يشغّل هذا الهاتف هذا النوع من الصوت. جرّب هاتفًا آخر أو حاسوبًا.');
  V.actions['vn-play'] = async (a) => {
    const dm = !!a.closest('.dm-chat');
    const m = dm ? A.DM.audio(a.dataset.mid) : S.msgs.find((x) => x.id === a.dataset.mid);
    if (!m || !Voice.ok(m, dm) || REC) return;
    const el = au();
    if (PL.mid === m.id) {
      if (PL.loading) return;
      if (el.paused) el.play().catch(() => {});
      else el.pause();
      return;
    }
    leave();
    Object.assign(PL, { mid: m.id, dm, url: '', playing: false, loading: true, pos: POS.get(m.id) || 0 });
    paint(m.id);
    const type = EXT[extOf(m.aud.p)];
    if (el.canPlayType && !el.canPlayType(type)) {
      leave();
      return U.toast(cantPlay(), 'warn');
    }
    let blob;
    try {
      blob = LOCAL.get(m.aud.p) || (await A.Pics.blob(m.aud.p));
    } catch (e) {
      if (PL.mid === m.id) leave();
      return U.toast(L('مقدرتش أجيب الرسالة الصوتية. اتأكد من النت وجرّب تاني.', "Couldn't fetch the voice message. Check your connection and try again.", 'تعذّر جلب الرسالة الصوتية. تأكد من اتصالك وحاول مجددًا.'), 'warn');
    }
    if (PL.mid !== m.id) return; // another one was tapped meanwhile
    PL.url = URL.createObjectURL(blob.type === type ? blob : new Blob([blob], { type }));
    el.src = PL.url;
    await ready(el);
    if (PL.mid !== m.id || !mine()) return;
    el.currentTime = Math.min(PL.pos, +m.aud.sec || PL.pos);
    PL.loading = false;
    try {
      await el.play();
      if (A.Use) A.Use.hit('voice.play');
    } catch (e) {
      if (PL.mid === m.id) {
        leave();
        U.toast(cantPlay(), 'warn');
      }
    }
  };
  document.addEventListener('input', (e) => {
    const r = e.target.closest && e.target.closest('input[data-vn-seek]');
    if (!r) return;
    const mid = r.dataset.vnSeek, v = +r.value || 0;
    if (PL.mid === mid && mine() && !PL.loading) {
      AU.currentTime = v;
      PL.pos = v;
    } else if (PL.mid === mid) PL.pos = v;
    else POS.set(mid, v);
    paint(mid);
  });
  document.addEventListener('pointerdown', (e) => {
    const r = e.target.closest && e.target.closest('input[data-vn-seek]');
    if (r) held = r.dataset.vnSeek;
  });
  document.addEventListener('pointerup', () => (held = ''));
  document.addEventListener('change', (e) => e.target.matches && e.target.matches('input[data-vn-seek]') && (held = ''));

  /* ---------- the bubble ---------- */
  const posOf = (mid) => (PL.mid === mid ? PL.pos : POS.get(mid) || 0);
  Voice.bubble = (m, dm = false) => {
    if (!m || !m.aud) return '';
    if (!Voice.ok(m, dm)) return `<p class="vn-bad">${ic('mic')}<span>${Voice.standIn()}</span></p>`;
    const sec = +m.aud.sec;
    const on = PL.mid === m.id;
    const pos = Math.min(sec, posOf(m.id));
    return `<div class="vn${on && PL.playing ? ' on' : ''}${on && PL.loading ? ' wait' : ''}" data-vn="${esc(m.id)}" style="--vp:${((pos / sec) * 100).toFixed(1)}%">
      <button type="button" class="vn-pp" data-act="vn-play" data-mid="${esc(m.id)}" data-ic="${on && PL.playing ? 'pause' : 'play'}" aria-label="${on && PL.playing ? L('وقّف', 'Pause', 'أوقف') : L('شغّل', 'Play', 'شغّل')}">${ic(on && PL.playing ? 'pause' : 'play')}</button>
      <input type="range" class="vn-seek" data-vn-seek="${esc(m.id)}" min="0" max="${sec}" step="0.1" value="${pos.toFixed(1)}" aria-label="${L('مكان التشغيل', 'Position', 'موضع التشغيل')}">
      <span class="vn-t" dir="ltr" data-t="${esc(Voice.time(pos > 0 ? pos : sec))}">${Voice.timeHtml(pos > 0 ? pos : sec)}</span></div>`;
  };
  // the bubbles on screen follow the player, in place
  const paint = (only) => {
    for (const el of document.querySelectorAll(only ? `.vn[data-vn="${CSS.escape(only)}"]` : '.vn[data-vn]')) {
      const mid = el.dataset.vn;
      const on = PL.mid === mid;
      const r = el.querySelector('.vn-seek');
      const sec = r ? +r.max || 1 : 1;
      const pos = Math.min(sec, posOf(mid));
      el.classList.toggle('on', on && PL.playing);
      el.classList.toggle('wait', on && PL.loading);
      el.style.setProperty('--vp', ((pos / sec) * 100).toFixed(1) + '%');
      const b = el.querySelector('.vn-pp');
      const want = on && PL.playing ? 'pause' : 'play';
      if (b && b.dataset.ic !== want) {
        b.dataset.ic = want;
        b.innerHTML = ic(want);
        b.setAttribute('aria-label', want === 'pause' ? L('وقّف', 'Pause', 'أوقف') : L('شغّل', 'Play', 'شغّل'));
      }
      if (r && held !== mid && Math.abs(+r.value - pos) > 0.05) r.value = pos.toFixed(1);
      const t = el.querySelector('.vn-t');
      const v = pos > 0 ? pos : sec;
      const txt = Voice.time(v);
      if (t && t.dataset.t !== txt) {
        t.dataset.t = txt;
        t.innerHTML = Voice.timeHtml(v);
      }
    }
  };
  V.after = V.after || [];
  V.after.push(() => {
    paint();
    // the message playing was deleted: it stops
    if (PL.mid && (PL.dm ? !A.DM.audio(PL.mid) : S.loaded.msgs && !S.msgs.some((x) => x.id === PL.mid))) leave(true);
    // the box recording left the screen (another screen or portion): the recording is dropped
    if (REC && !document.querySelector(`.vn-mic[data-vk="${CSS.escape(REC.key)}"]`)) drop(REC);
  });

  /* ---------- the message's ⋯: delete as for pictures (the author, the owner, admins) ---------- */
  Voice.canDel = (m) => !!m && D.canWrite() && (m.by === S.me || !!S.isOwner || !!S.canEdit);
  Voice.menu = (m, items) => {
    if (Voice.canDel(m))
      items.push({
        ic: 'trash',
        danger: true,
        t: L('امسح الرسالة الصوتية', 'Delete the voice message', 'احذف الرسالة الصوتية'),
        fn: async () => {
          if (!(await V.confirm(L('هتمسح الرسالة الصوتية دي من عند الكل.', 'Delete this voice message for everyone?', 'ستُحذف هذه الرسالة الصوتية عند الجميع.'), L('امسحها', 'Delete', 'احذفها'), true))) return;
          Voice.del(m);
        },
      });
    return items;
  };
  /* The file, then the message (an older app deletes the message only: the owner's sweep takes the file then). */
  Voice.del = async (m) => {
    try {
      if (PL.mid === m.id) leave(true);
      const p = Voice.ok(m) ? m.aud.p : '';
      if (p) await P.pics.remove([p]);
      await D.del(`msgs/${m.id}`);
      if (p) {
        LOCAL.delete(p);
        if (A.Pics) A.Pics.forget([p]).catch(() => {});
      }
      return true;
    } catch (e) {
      console.warn('delete voice', e);
      U.toast(L('مقدرتش أمسح دلوقتي. اتأكد من النت وجرّب تاني.', "Couldn't delete right now. Check your connection and try again.", 'تعذّر الحذف الآن. تأكد من اتصالك وحاول مرة أخرى.'), 'warn');
      return false;
    }
  };

  /* ---------- export (export.js): a voice note is a line, never the audio ---------- */
  const dayOf = (at) => {
    const k = U.isoKey(at);
    return !k ? '' : k.slice(0, 4) === U.today().slice(0, 4) ? L.dayShort(k) : `${L.dayShort(k)} ${L.num(+k.slice(0, 4), { useGrouping: false })}`;
  };
  const whereOf = (m) => {
    const ch = m.ch || 'gen';
    if (ch === 'gen') return L('عام', 'General', 'عام');
    const book = S.books.get(m.b);
    const w = book && A.G.wirds(book).find((x) => x.id === ch);
    return w ? L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`, `الورد ${L.num(w.n)}`) : '';
  };
  // the circle books' voice notes (or one book's) by the people chosen, oldest first; a whole-circle export also takes
  // the untagged ones (b '_c', «المجلس» with no book; export.js gives them the «المجلس» heading)
  const inExport = (m, o) => (m.b === '_c' ? !o.b : (!o.b || m.b === o.b) && !D.isPrivate(m.b) && !!D.book(m.b));
  Voice.forExport = (o, whoOk) =>
    (S.msgs || []).filter((m) => m && m.aud && Voice.ok(m) && inExport(m, o) && whoOk(m.by)).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  Voice.record = (m) => ({ id: m.id, key: m.b, sec: Math.round(+m.aud.sec), where: whereOf(m), by: m.by, name: D.name(m.by), at: m.at || '', mine: m.by === S.me });
  // «🎙 رسالة صوتية ٠:٤٢ — الورد ٣ — سارة — ٤ ديسمبر»
  Voice.line = (x) => [`${Voice.standIn()} ${Voice.time(x.sec)}`, x.where, x.name, dayOf(x.at)].filter(Boolean).join(' — ');

  // for the tests
  Voice._cap = (ms) => (CAP = ms || 180e3);
  Voice._state = () => (REC ? { mode: REC.mode, key: REC.key, away: REC.away, rec: !!REC.rec, ext: REC.ext || '', live: !!(REC.rec && REC.rec.state === 'recording'), sec: REC.sec || 0 } : null);
  Voice._player = () => ({ mid: PL.mid, playing: PL.playing, loading: PL.loading, pos: AU && mine() ? AU.currentTime : PL.pos, duration: AU ? AU.duration : 0, paused: AU ? AU.paused : true });
})();
