/* The usage counter (A.Use; spec .ui-climb/notes56/dashboard/spec.md Part A1, first form .ui-climb/notes55/usage).
   - Use.hit(key): one use of a feature, counted on this phone per circle and day. Only keys in Use.KEYS count (a call
     can never send a book, a title or any text). Never throws, never waits.
   - The phone sends what waited at most every 6 hours, in one call: usage_add(circle, {day: {key: n}}). The server
     keeps it per member (linked to the account), circle, day and key; only the developer reads it, on their PC.
   - Settings › «عن التطبيق» › «ساعدنا نحسّن التطبيق» turns it off on this phone (and clears what waited).
   - A database without the migration answers "no such function": the phone goes quiet for a day at a time. */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const S = A.S;
  const V = A.V;
  const Use = (A.Use = {});

  /* Every key the phone may send, with its name (the developer's dashboard reads these names from this file: keep
     one key per line, `'key': ['مصري', 'English', 'فصحى'],`). Fixed words only (the server also takes only
     ^[a-z][a-z0-9.]{1,23}$). */
  const KEYS = {
    'app.open': ['فتح التطبيق', 'Opening the app', 'فتح التطبيق'],
    'go.home': ['شاشة «اليوم»', 'The «Today» screen', 'شاشة «اليوم»'],
    'go.books': ['شاشة «كتبنا»', 'The «Our books» screen', 'شاشة «كتبنا»'],
    'go.circle': ['شاشة «الحلقة»', 'The «Circle» screen', 'شاشة «الحلقة»'],
    'go.me': ['شاشة «أنا»', 'The «Me» screen', 'شاشة «أنا»'],
    'go.shelf': ['شاشة «مكتبتي»', 'The «My shelf» screen', 'شاشة «مكتبتي»'],
    'go.settings': ['شاشة «إعدادات»', 'The «Settings» screen', 'شاشة «الإعدادات»'],
    'rd.open': ['فتح كتاب للقراية', 'Opening a book to read', 'فتح كتاب للقراءة'],
    'rd.scroll': ['القراية «تمرير»', 'Reading: «Scroll»', 'القراءة «تمرير»'],
    'rd.paged': ['القراية «صفحة صفحة»', 'Reading: «Page by page»', 'القراءة «صفحة صفحة»'],
    'rd.spread': ['القراية «صفحتين»', 'Reading: «Two pages»', 'القراءة «صفحتان»'],
    'toc.open': ['«الفهرس»', '«Contents»', '«الفهرس»'],
    'hd.add': ['عنوان في «الفهرس»', 'A heading in «Contents»', 'عنوان في «الفهرس»'],
    'note.new': ['ملاحظة جديدة', 'A new note', 'ملاحظة جديدة'],
    'ink.on': ['القلم', 'The pen', 'القلم'],
    'focus.start': ['قعدة تركيز', 'Focus session', 'جلسة تركيز'],
    'ai.page': ['اسأل Claude عن الصفحة', 'Ask Claude about the page', 'اسأل Claude عن الصفحة'],
    'ai.book': ['أسئلة نقاش من Claude', 'Questions from Claude', 'أسئلة نقاش من Claude'],
    rx: ['تفاعل', 'Reactions', 'تفاعل'],
    'rx.line': ['تفاعل على سطر في الصفحة', 'Reactions on a line of the page', 'تفاعل على سطر في الصفحة'],
    'mj.open': ['«المجلس»', '«Majlis»', '«المجلس»'],
    'mj.send': ['رسالة في «المجلس»', 'A message in «Majlis»', 'رسالة في «المجلس»'],
    'pic.send': ['بعت صور', 'Sending pictures', 'إرسال صور'],
    'pic.view': ['فتح صورة', 'Opening a picture', 'فتح صورة'],
    'voice.send': ['بعت رسالة صوتية', 'Sending a voice message', 'إرسال رسالة صوتية'],
    'voice.play': ['تشغيل رسالة صوتية', 'Playing a voice message', 'تشغيل رسالة صوتية'],
    'sess.new': ['«جلسة الكتاب» جديدة', 'A new «Book session»', '«جلسة الكتاب» جديدة'],
    'sess.going': ['«جاي» لجلسة', '«Going» to a session', '«قادم» لجلسة'],
    poke: ['تشجيع أو تذكير', 'A cheer or reminder', 'تشجيع أو تذكير'],
    throw: ['رمي حاجة على صاحب', 'Throwing something at a friend', 'رمي شيء على صديق'],
    'boss.open': ['زعيم الأسبوع', 'Boss of the week', 'زعيم الأسبوع'],
    'quests.open': ['مهام النهارده', "Today's quests", 'مهام اليوم'],
    'chest.open': ['صندوق اليوم', "The day's chest", 'صندوق اليوم'],
    'char.pick': ['اختيار علامة', 'Picking a mark', 'اختيار علامة'],
    'nb.open': ['«دفتر اقتباساتي»', '«My quotes notebook»', '«دفتر اقتباساتي»'],
    'exp.run': ['تصدير الملاحظات', 'Exporting notes', 'تصدير الملاحظات'],
    'exp.memory': ['«ذكرى الكتاب»', '«A keepsake of the book»', '«ذكرى الكتاب»'],
    'imp.notes': ['استيراد ملاحظات', 'Importing notes', 'استيراد الملاحظات'],
    'story.open': ['«شارك كصورة»', '«Share as a picture»', '«شارك كصورة»'],
    'invite.open': ['كارت العزومة', 'The invite card', 'بطاقة الدعوة'],
    'off.set': ['أيام الإجازة', 'Days off', 'أيام الإجازة'],
    'plan.shift': ['«بداية جديدة»', '«Fresh start»', '«بداية جديدة»'],
    'plan.range': ['«صفحات الكتاب»', "«The book's pages»", '«صفحات الكتاب»'],
    'plan.pages': ['تغيير صفحات ورد', "Changing a portion's pages", 'تغيير صفحات ورد'],
    'plan.extend': ['تمديد ورد', 'Extending a portion', 'تمديد ورد'],
    'plan.gap': ['يوم تعويض', 'A catch-up day', 'يوم تعويض'],
    'plan.replan': ['تقسيم الأوراد من جديد', 'Splitting the portions again', 'تقسيم الأوراد من جديد'],
  };
  Use.KEYS = KEYS;
  Use.name = (k) => (KEYS[k] ? L(...KEYS[k]) : k);

  const DAY_MAX = 500; // uses of one key on one day, per phone
  const DAY_KEYS = 120; // keys per day (the server's cap too)
  const KEEP_DAYS = 8; // the server takes today −8 … +1
  const GAP = 6 * 3600e3; // between two sends
  const WAIT = 24 * 3600e3; // after "no such function"

  const cid = () => (A.P && A.P.circle && A.P.circle() && A.P.circle().id) || '';
  const qKey = (c) => `useQ:${c}:${S.me}`;
  const atKey = (c) => `useAt:${c}:${S.me}`;
  const off = () => !!window.NAQRA_NO_USAGE || !Use.on();

  Use.on = () => U.store.get('useOn', true) !== false;
  /* Off: nothing more is counted or sent, and every box of counts on this phone is emptied (any circle; also the
     first-use boxes `useMo:*` an earlier build kept). */
  Use.setOn = (v) => {
    U.store.set('useOn', !!v);
    if (v) return;
    try {
      const gone = [];
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        if (k.startsWith('qs:useQ:') || k.startsWith('qs:useMo:')) gone.push(k);
      }
      gone.forEach((k) => localStorage.removeItem(k));
    } catch (e) {}
  };

  /* The waiting counts, older days dropped (the server would skip them). */
  const readQ = (c) => {
    const q = U.store.get(qKey(c), null);
    if (!q || typeof q !== 'object') return {};
    const from = U.addDays(U.today(), -KEEP_DAYS);
    for (const d of Object.keys(q)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < from || !q[d] || typeof q[d] !== 'object') {
        delete q[d];
        continue;
      }
      // an earlier build kept [n, first]: n is what counts
      for (const [k, v] of Object.entries(q[d])) {
        const n = Array.isArray(v) ? +v[0] : +v;
        if (n > 0) q[d][k] = n;
        else delete q[d][k];
      }
    }
    return q;
  };

  Use.hit = (key) => {
    try {
      if (off() || !Object.prototype.hasOwnProperty.call(KEYS, key) || !S.me) return;
      const c = cid();
      if (!c) return;
      const day = U.today();
      const q = readQ(c);
      const d = q[day] || (q[day] = {});
      if (!d[key] && Object.keys(d).length >= DAY_KEYS) return;
      if ((d[key] || 0) >= DAY_MAX) return;
      d[key] = (d[key] || 0) + 1;
      U.store.set(qKey(c), q);
    } catch (e) {}
  };

  /* What was sent comes off the box; uses made meanwhile stay. */
  const subtract = (c, sent) => {
    const q = readQ(c);
    for (const [day, keys] of Object.entries(sent)) {
      const d = q[day];
      if (!d) continue;
      for (const [k, n] of Object.entries(keys)) {
        if (!d[k]) continue;
        d[k] -= n;
        if (d[k] <= 0) delete d[k];
      }
      if (!Object.keys(d).length) delete q[day];
    }
    if (Object.keys(q).length) U.store.set(qKey(c), q);
    else U.store.del(qKey(c));
  };

  /* Send what waited: at most every 6 hours (force: now), online, never while another send runs. */
  let sending = false;
  Use.flush = async (force) => {
    if (sending) return;
    try {
      if (off() || !S.me || !navigator.onLine) return;
      const c = cid();
      const sb = c && A.P && A.P.sb ? A.P.sb() : null;
      if (!sb) return;
      const now = Date.now();
      if (now < (+U.store.get('useWait', 0) || 0)) return;
      if (!force && now - (+U.store.get(atKey(c), 0) || 0) < GAP) return;
      const q = readQ(c);
      const batch = {};
      for (const [day, keys] of Object.entries(q)) {
        const ks = Object.entries(keys).filter(([, n]) => n > 0);
        if (ks.length) batch[day] = Object.fromEntries(ks);
      }
      if (!Object.keys(batch).length) return;
      sending = true;
      U.store.set(atKey(c), now);
      const { error } = await sb.rpc('usage_add', { p_circle: c, p_days: batch });
      if (!error) return subtract(c, batch);
      const code = String(error.code || '');
      if (code === 'PGRST202' || code === '42883') U.store.set('useWait', Date.now() + WAIT); // no such function: quiet for a day
      else if (code === '42501') U.store.del(qKey(c)); // not a member any more
      else if (code === '22023') subtract(c, batch); // a batch the server won't take: never sent again
      // anything else (offline, a timeout): kept for next time
    } catch (e) {
    } finally {
      sending = false;
    }
  };

  /* When it is checked: the app started (with a circle open and the first refresh in), coming back to the app, and
     the connection coming back. Never on leaving (a request then is often cut off). */
  let started = false;
  V.after = V.after || [];
  V.after.push(() => {
    if (started || !S.me || !cid() || !A.D.fresh()) return;
    started = true;
    Use.hit('app.open');
    setTimeout(() => Use.flush(), 4000);
  });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && Use.flush());
  window.addEventListener('online', () => setTimeout(() => Use.flush(), 1500));
})();
