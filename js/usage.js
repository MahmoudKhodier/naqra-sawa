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
    'help.open': ['دليل التطبيق', 'How to use the app', 'دليل التطبيق'],
    'onb.skip': ['تخطّي الترحيب', 'Skip welcome', 'تخطّي الترحيب'],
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
    'nb.open': ['«دفتر ملاحظاتي»', '«My notebook»', '«دفتر ملاحظاتي»'],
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
    // round 59: every sub-tab and view, the boss, pictures, the reader's tools, views and colours, the app's theme.
    // At most 120 keys a member, circle and day (the server's cap, and the phone's per day). Up to round 59 this list
    // stayed within it; notes73 takes it to 146, so a day using more than 120 different keys would drop the rest of
    // that day's new keys (no member comes near it: a busy day is ~40). Raising both caps is a later change.
    'ci.news': ['«الحلقة»: الأخبار', '«Circle»: News', '«الحلقة»: الأخبار'],
    'ci.chat': ['«الحلقة»: المجلس', '«Circle»: Majlis', '«الحلقة»: المجلس'],
    'ci.board': ['«الحلقة»: الملعب', '«Circle»: Play', '«الحلقة»: الملعب'],
    'ci.members': ['«الحلقة»: الأعضاء', '«Circle»: Members', '«الحلقة»: الأعضاء'],
    'bk.plan': ['صفحة الكتاب: الأوراد', 'Book page: Portions', 'صفحة الكتاب: الأوراد'],
    'bk.notes': ['صفحة الكتاب: الملاحظات', 'Book page: Notes', 'صفحة الكتاب: الملاحظات'],
    'bk.pics': ['صفحة الكتاب: الصور', 'Book page: Pictures', 'صفحة الكتاب: الصور'],
    'pv.cal': ['الأوراد: التقويم', 'Portions: Calendar', 'الأوراد: التقويم'],
    'pv.ch': ['الأوراد: الفصول', 'Portions: Chapters', 'الأوراد: الفصول'],
    'set.reading': ['الإعدادات: القراية', 'Settings: Reading', 'الإعدادات: القراءة'],
    'set.reader': ['الإعدادات: صفحة الكتاب', 'Settings: Book page', 'الإعدادات: صفحة الكتاب'],
    'set.circle': ['الإعدادات: الحلقة', 'Settings: The circle', 'الإعدادات: الحلقة'],
    'set.notifications': ['الإعدادات: التنبيهات والأصوات', 'Settings: Reminders & sounds', 'الإعدادات: التنبيهات والأصوات'],
    'set.notes': ['الإعدادات: نسخ واستيراد', 'Settings: Backup & import', 'الإعدادات: نسخ واستيراد'],
    'set.app': ['الإعدادات: عن التطبيق', 'Settings: About the app', 'الإعدادات: عن التطبيق'],
    'inbox.open': ['«الجديد ليك»', '«For you»', '«الجديد لك»'],
    'nb.books': ['الدفتر: حسب الكتاب', 'Notebook: By book', 'الدفتر: حسب الكتاب'],
    'nb.all': ['الدفتر: الكل', 'Notebook: All', 'الدفتر: الكل'],
    'nb.stars': ['الدفتر: المفضلة', 'Notebook: Favourites', 'الدفتر: المفضلة'],
    'sh.read': ['المكتبة: قريته', 'Shelf: Read', 'المكتبة: قرأته'],
    'sh.reading': ['المكتبة: بقرأه', 'Shelf: Reading', 'المكتبة: أقرؤه'],
    'sh.want': ['المكتبة: عايز أقرأه', 'Shelf: Want to read', 'المكتبة: أريد قراءته'],
    'sh.dnf': ['المكتبة: سبته', 'Shelf: Didn’t finish', 'المكتبة: لم أكمله'],
    'sh.friend': ['مكتبة واحد صاحبك', "A friend's shelf", 'مكتبة صديق'],
    'boss.end': ['الزعيم: الإعادة لآخرها', 'Boss: replay watched to the end', 'الزعيم: الإعادة حتى آخرها'],
    'boss.skip': ['الزعيم: تخطي الإعادة', 'Boss: replay skipped', 'الزعيم: تخطي الإعادة'],
    'boss.tap': ['الزعيم: دوسة على الكارت', 'Boss: a tap on the card', 'الزعيم: لمسة على البطاقة'],
    'pic.add': ['إضافة صورة لـ«الصور»', 'Adding a picture to «Pictures»', 'إضافة صورة إلى «الصور»'],
    'pic.save': ['حفظ صورة في الموبايل', 'Saving a picture to the phone', 'حفظ صورة في الهاتف'],
    'pic.move': ['تغيير مكان صورة', "Changing a picture's place", 'تغيير مكان صورة'],
    'pic.pin': ['تثبيت صورة', 'Pinning a picture', 'تثبيت صورة'],
    'pic.news': ['فتح صورة من الأخبار', 'Opening a picture from the news', 'فتح صورة من الأخبار'],
    'pic.mark': ['📷 على الصفحة', '📷 on the page', '📷 على الصفحة'],
    'rd.hl': ['القارئ: ظلّل', 'Reader: Highlight', 'القارئ: ظلّل'],
    'rd.note': ['القارئ: ملاحظة', 'Reader: Note', 'القارئ: ملاحظة'],
    'rd.head': ['القارئ: عنوان للفهرس', 'Reader: A contents heading', 'القارئ: عنوان للفهرس'],
    'ink.hl': ['القلم: الفسفوري', 'Pen: Highlighter', 'القلم: الفسفوري'],
    'ink.pen': ['القلم: القلم', 'Pen: Pen', 'القلم: القلم'],
    'ink.er': ['القلم: الأستيكة', 'Pen: Eraser', 'القلم: الممحاة'],
    'ink.las': ['القلم: التحديد', 'Pen: Lasso', 'القلم: التحديد'],
    'ink.tx': ['القلم: كتابة', 'Pen: Text', 'القلم: كتابة'],
    'ink.sh': ['القلم: أشكال', 'Pen: Shapes', 'القلم: أشكال'],
    'ink.undo': ['القلم: رجّع أو عيد', 'Pen: Undo or redo', 'القلم: تراجع أو إعادة'],
    'rd.eye': ['القارئ: العين', 'Reader: The eye', 'القارئ: العين'],
    'eye.all': ['العين: الكل', 'Eye: Everyone', 'العين: الكل'],
    'eye.mine': ['العين: بتاعتي', 'Eye: Mine', 'العين: إضافاتي'],
    'eye.none': ['العين: ولا حاجة', 'Eye: None', 'العين: لا شيء'],
    'pn.open': ['القارئ: لوحة الفهرس والملاحظات', 'Reader: Contents & notes panel', 'القارئ: لوحة الفهرس والملاحظات'],
    'pn.toc': ['اللوحة: الفهرس', 'Panel: Contents', 'اللوحة: الفهرس'],
    'pn.bm': ['اللوحة: علاماتي', 'Panel: Bookmarks', 'اللوحة: علاماتي'],
    'pn.notes': ['اللوحة: الملاحظات', 'Panel: Notes', 'اللوحة: الملاحظات'],
    'pn.pics': ['اللوحة: الصور', 'Panel: Pictures', 'اللوحة: الصور'],
    'rd.bm': ['القارئ: علامة صفحة', 'Reader: Bookmark', 'القارئ: علامة صفحة'],
    'rd.jump': ['القارئ: روح لصفحة', 'Reader: Go to a page', 'القارئ: انتقل إلى صفحة'],
    'rd.look': ['القارئ: «حجم الكلام»', 'Reader: «Text size»', 'القارئ: «حجم النص»'],
    'rd.zoom': ['القارئ: تكبير أو مقاس', 'Reader: Zoom or fit', 'القارئ: تكبير أو مقاس'],
    'rd.turn': ['القارئ: زراير التقليب', 'Reader: Turn buttons', 'القارئ: أزرار التقليب'],
    'rd.keys': ['القارئ: اختصارات الكيبورد', 'Reader: Keyboard shortcuts', 'القارئ: اختصارات لوحة المفاتيح'],
    'rd.menu': ['القارئ: ⋯', 'Reader: ⋯', 'القارئ: ⋯'],
    'rd.here': ['القارئ: «وقفت هنا» بإيدك', 'Reader: «Stopped here» by hand', 'القارئ: «توقفت هنا» يدويًا'],
    'rd.rxbar': ['القارئ: شريط التفاعل على سطر', 'Reader: Reaction bar on a line', 'القارئ: شريط التفاعل على سطر'],
    'rd.majlis': ['القارئ: «مجلس الكتاب»', "Reader: «The book's Majlis»", 'القارئ: «مجلس الكتاب»'],
    'way.scroll': ['غيّر القراية لـ«تمرير»', 'Switched to «Scroll»', 'التحويل إلى «تمرير»'],
    'way.paged': ['غيّر القراية لـ«صفحة صفحة»', 'Switched to «Page by page»', 'التحويل إلى «صفحة صفحة»'],
    'way.spread': ['غيّر القراية لـ«صفحتين»', 'Switched to «Two pages»', 'التحويل إلى «صفحتان»'],
    'pg.day': ['لون الصفحة: نهار', 'Page colour: Day', 'لون الصفحة: نهار'],
    'pg.sepia': ['لون الصفحة: سيبيا', 'Page colour: Sepia', 'لون الصفحة: سيبيا'],
    'pg.night': ['لون الصفحة: ليل', 'Page colour: Night', 'لون الصفحة: ليل'],
    'th.light': ['شكل التطبيق: فاتح', 'App look: Light', 'مظهر التطبيق: فاتح'],
    'th.dark': ['شكل التطبيق: غامق', 'App look: Dark', 'مظهر التطبيق: داكن'],
    'th.system': ['شكل التطبيق: زي الموبايل', 'App look: System', 'مظهر التطبيق: حسب الهاتف'],
    // notes73 ws-streak: freezes, losses and the last-chance warning (the dashboard's «السلاسل»)
    'streak.fz': ['السلسلة: الحماية اتصرفت', 'Streak: a freeze used', 'السلسلة: استُخدمت حماية'],
    'streak.lost': ['السلسلة: اتقطعت', 'Streak: lost', 'السلسلة: انقطعت'],
    'streak.warn': ['السلسلة: ظهر «آخر فرصة»', 'Streak: last chance shown', 'السلسلة: ظهر «آخر فرصة»'],
    'streak.saved': ['السلسلة: اتنقذت في آخر فرصة', 'Streak: saved on the last chance', 'السلسلة: أُنقذت في آخر فرصة'],
    'streak.warn.tap': ['السلسلة: دوسة على «آخر فرصة»', 'Streak: last chance tapped', 'السلسلة: لمسة على «آخر فرصة»'],
    // notes73 «مشاهد ومكافآت»: each one on (once a day per phone while on), and their main taps
    'scn.album': ['مشاهد: ألبوم الشخصيات شغّال', 'Scenes: character album on', 'مشاهد: ألبوم الشخصيات مفعّل'],
    'scn.boat': ['مشاهد: رحلة الورد شغّالة', 'Scenes: portion journey on', 'مشاهد: رحلة الورد مفعّلة'],
    'scn.quote': ['مشاهد: بطاقة من الكتاب شغّالة', 'Scenes: book card on', 'مشاهد: بطاقة من الكتاب مفعّلة'],
    'scn.stage': ['مشاهد: مسرح الختام شغّال', 'Scenes: closing stage on', 'مشاهد: مسرح الختام مفعّل'],
    'scn.garden': ['مشاهد: الملعب شغّال', 'Scenes: playground on', 'مشاهد: الملعب مفعّل'],
    'scn.try': ['مشاهد: «جرّب» في الإعدادات', 'Scenes: «Try» in Settings', 'مشاهد: «جرّب» في الإعدادات'],
    'album.open': ['فتح ألبوم الشخصيات', 'Opened the character album', 'فتح ألبوم الشخصيات'],
    'quote.open': ['فتح بطاقة من الكتاب', 'Opened a book card', 'فتح بطاقة من الكتاب'],
    'quote.share': ['شارك بطاقة من الكتاب', 'Shared a book card', 'مشاركة بطاقة من الكتاب'],
    // notes73 ws-dash: actions that had no key yet (tracking audit, .ui-climb/notes73/dash/report.md)
    'wird.done': ['«خلّصته» بإيدك', '«Done» by hand', '«أنهيته» يدويًا'],
    'bk.join': ['«اقرا معاهم»', '«Read with them»', '«اقرأ معهم»'],
    'bk.leave': ['«مش هكمّل دلوقتي»', '«Not now» on a book', '«لن أكمل الآن»'],
    'bk.add': ['«ضيف كتاب» أو اقتراح', '«Add a book» or suggest one', '«أضف كتابًا» أو اقتراح'],
    'my.add': ['كتاب لوحدي جديد', 'A new private book', 'كتاب خاص جديد'],
    'paper.log': ['«كتاب ورقي»: صفحات', '«Paper book»: pages', '«كتاب ورقي»: صفحات'],
    'home.quick': ['«مستعجل؟ ٥ دقايق»', '«In a hurry? 5 minutes»', '«مستعجل؟ ٥ دقائق»'],
    'home.book': ['«اليوم»: تبديل الكتاب', '«Today»: switching books', '«اليوم»: تبديل الكتاب'],
    'quest.swap': ['تبديل مهمة', 'Swapping a quest', 'تبديل مهمة'],
    'cu.open': ['«خطة اللحاق»', '«Catch-up plan»', '«خطة اللحاق»'],
    'year.open': ['«سنتي في القراية»: فتح الحكاية', '«My year in books»: story opened', '«سنتي في القراءة»: فتح الحكاية'],
    'recap.pic': ['ملخص الأسبوع: «ابعتها صورة»', 'Week recap: «Send as a picture»', 'ملخص الأسبوع: «أرسلها صورة»'],
    'bk.rate': ['تقييم كتاب', 'Rating a book', 'تقييم كتاب'],
    'sh.add': ['إضافة كتاب لمكتبتي', 'Adding a book to my shelf', 'إضافة كتاب إلى مكتبتي'],
    'ci.switch': ['تبديل الحلقة', 'Switching circles', 'تبديل الحلقة'],
    'app.update': ['تحديث التطبيق', 'Updating the app', 'تحديث التطبيق'],
    'dm.send': ['رسالة «خاص»', 'A private message', 'رسالة «خاص»'],
    'note.reply': ['رد على ملاحظة', 'A reply to a note', 'رد على ملاحظة'],
    'ask.new': ['طلب للمشرفين', 'A request to the admins', 'طلب للمشرفين'],
    'bk.call': ['«نادي حد من الحلقة»', '«Call a friend»', '«نادِ أحدًا من الحلقة»'],
    'bk.vote': ['صوت لكتاب مقترح', 'A vote for a suggested book', 'تصويت لكتاب مقترح'],
    'take.new': ['خلاصة ورد جديدة', 'A new portion takeaway', 'خلاصة ورد جديدة'],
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
    if (A.Err) A.Err.clear(); // errors and opening times waiting to go (errlog.js) go too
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
    // the app's look (light / dark / system), once a day per look on this phone
    const th = U.store.get('theme', 'light');
    if (['light', 'dark', 'system'].includes(th) && U.store.get('useTh', '') !== U.today() + th && Use.on() && !window.NAQRA_NO_USAGE) {
      U.store.set('useTh', U.today() + th);
      Use.hit('th.' + th);
    }
    // each of «مشاهد ومكافآت» that is on, once a day on this phone
    if (A.Exp && U.store.get('useScn', '') !== U.today() && Use.on() && !window.NAQRA_NO_USAGE) {
      U.store.set('useScn', U.today());
      try {
        for (const d of A.Exp.list()) if (!d.scopeFor && A.Exp.on(d.switchId || d.id)) Use.hit('scn.' + d.id);
      } catch (e) {}
    }
    setTimeout(() => Use.flush(), 4000);
  });
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && Use.flush());
  window.addEventListener('online', () => setTimeout(() => Use.flush(), 1500));
})();
