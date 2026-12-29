/* Language: مصري (default) and العربية (فصحى), both RTL, and English (LTR).
   Strings live inline as L('مصري', 'English', 'فصحى'); without the third, فصحى falls back to the first. */
(function () {
  'use strict';
  const A = (window.A = window.A || {});
  const U = A.U;

  const LANGS = ['eg', 'ar', 'en'];
  /* Until there were two Arabics, 'lang' held 'ar' for the Egyptian text: keep those people on مصري. */
  let lang = U.store.get('uiLang', null) || (U.store.get('lang', null) === 'en' ? 'en' : 'eg');
  if (!LANGS.includes(lang)) lang = 'eg';

  /* Digits in Arabic: ١٢٣ (default) or 123 (Settings → الأرقام). Typed digits in the texts follow too. */
  let digits = U.store.get('digits', 'arab') === 'latn' ? 'latn' : 'arab';
  const toLatn = (t) => (typeof t === 'string' ? t.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)) : t);
  const L = (eg, en, ar) => {
    if (lang === 'en') return en;
    const t = lang === 'ar' && ar != null ? ar : eg;
    return digits === 'latn' ? toLatn(t) : t;
  };
  A.L = L;
  L.langs = LANGS;
  L.names = { eg: 'مصري', ar: 'العربية', en: 'English' };
  L.lang = () => lang;
  L.isAr = () => lang !== 'en';
  L.digits = () => digits;
  L.setDigits = (d) => {
    digits = d === 'latn' ? 'latn' : 'arab';
    U.store.set('digits', digits);
    for (const k of Object.keys(nf)) delete nf[k];
    for (const k of Object.keys(dtf)) delete dtf[k];
  };
  const arLoc = () => (digits === 'latn' ? 'ar-EG-u-nu-latn' : 'ar-EG');
  L.apply = () => {
    const h = document.documentElement;
    h.lang = lang === 'eg' ? 'ar-EG' : lang;
    h.dir = lang === 'en' ? 'ltr' : 'rtl';
  };
  L.set = (l) => {
    if (!LANGS.includes(l)) return;
    lang = l;
    U.store.set('uiLang', l);
    if (l !== 'en') U.store.set('uiLangAr', l);
    L.apply();
  };
  /* The quick ع / EN button: English, or back to whichever Arabic was last used. */
  L.toggle = () => L.set(lang === 'en' ? U.store.get('uiLangAr', 'eg') : 'en');

  const nf = {};
  L.num = (n, opts) => {
    const key = lang + JSON.stringify(opts || {});
    nf[key] = nf[key] || new Intl.NumberFormat(lang === 'en' ? 'en-US' : arLoc(), opts);
    return nf[key].format(n || 0);
  };

  /* «x of y» one way everywhere: «٢ من ٤» / «2 of 4» (a slash reads backwards in a right-to-left line) */
  L.of = (a, b) => (lang === 'en' ? `${L.num(a)} of ${L.num(b)}` : `${L.num(a)} من ${L.num(b)}`);

  const pr = { ar: new Intl.PluralRules('ar'), en: new Intl.PluralRules('en') };
  /* forms: {one, two, two_nom, few (3–10), many (11–99), other} with {n} placeholder. فصحى duals are genitive/accusative
     («منذ يومين», «قرأت صفحتين») unless L.count(n, noun, 'nom') asks for the subject form («بقي يومان»). */
  const NOUNS = {
    page: {
      eg: { one: 'صفحة واحدة', two: 'صفحتين', few: '{n} صفحات', other: '{n} صفحة' },
      ar: { one: 'صفحة واحدة', two: 'صفحتين', two_nom: 'صفحتان', few: '{n} صفحات', other: '{n} صفحة' },
      en: { one: '1 page', other: '{n} pages' },
    },
    day: {
      eg: { one: 'يوم واحد', two: 'يومين', few: '{n} أيام', other: '{n} يوم' },
      ar: { one: 'يوم واحد', two: 'يومين', two_nom: 'يومان', few: '{n} أيام', many: '{n} يومًا', other: '{n} يوم' },
      en: { one: '1 day', other: '{n} days' },
    },
    book: {
      eg: { one: 'كتاب واحد', two: 'كتابين', few: '{n} كتب', other: '{n} كتاب' },
      ar: { one: 'كتاب واحد', two: 'كتابين', two_nom: 'كتابان', few: '{n} كتب', many: '{n} كتابًا', other: '{n} كتاب' },
      en: { one: '1 book', other: '{n} books' },
    },
    wird: {
      eg: { one: 'ورد واحد', two: 'وردين', few: '{n} أوراد', other: '{n} ورد' },
      ar: { one: 'ورد واحد', two: 'وردين', two_nom: 'وردان', few: '{n} أوراد', many: '{n} وردًا', other: '{n} ورد' },
      en: { one: '1 portion', other: '{n} portions' },
    },
    chapter: {
      eg: { one: 'فصل واحد', two: 'فصلين', few: '{n} فصول', other: '{n} فصل' },
      ar: { one: 'فصل واحد', two: 'فصلين', two_nom: 'فصلان', few: '{n} فصول', many: '{n} فصلًا', other: '{n} فصل' },
      en: { one: '1 chapter', other: '{n} chapters' },
    },
    heading: {
      eg: { one: 'عنوان واحد', two: 'عنوانين', few: '{n} عناوين', other: '{n} عنوان' },
      ar: { one: 'عنوان واحد', two: 'عنوانين', two_nom: 'عنوانان', few: '{n} عناوين', many: '{n} عنوانًا', other: '{n} عنوان' },
      en: { one: '1 heading', other: '{n} headings' },
    },
    note: {
      eg: { one: 'ملاحظة واحدة', two: 'ملاحظتين', few: '{n} ملاحظات', other: '{n} ملاحظة' },
      ar: { one: 'ملاحظة واحدة', two: 'ملاحظتين', two_nom: 'ملاحظتان', few: '{n} ملاحظات', other: '{n} ملاحظة' },
      en: { one: '1 note', other: '{n} notes' },
    },
    // everything left on a book's pages: highlights, quotes, notes… («سنتي في القراية»)
    mark: {
      eg: { one: 'علامة واحدة', two: 'علامتين', few: '{n} علامات', other: '{n} علامة' },
      ar: { one: 'علامة واحدة', two: 'علامتين', two_nom: 'علامتان', few: '{n} علامات', other: '{n} علامة' },
      en: { one: '1 mark', other: '{n} marks' },
    },
    highlight: {
      eg: { one: 'تظليل واحد', two: 'تظليلين', few: '{n} تظليلات', other: '{n} تظليل' },
      ar: { one: 'تظليل واحد', two: 'تظليلين', two_nom: 'تظليلان', few: '{n} تظليلات', many: '{n} تظليلًا', other: '{n} تظليل' },
      en: { one: '1 highlight', other: '{n} highlights' },
    },
    picture: {
      eg: { one: 'صورة واحدة', two: 'صورتين', few: '{n} صور', other: '{n} صورة' },
      ar: { one: 'صورة واحدة', two: 'صورتين', two_nom: 'صورتان', few: '{n} صور', many: '{n} صورة', other: '{n} صورة' },
      en: { one: '1 picture', other: '{n} pictures' },
    },
    voice: {
      eg: { one: 'رسالة صوتية واحدة', two: 'رسالتين صوتيتين', few: '{n} رسايل صوتية', other: '{n} رسالة صوتية' },
      ar: { one: 'رسالة صوتية واحدة', two: 'رسالتين صوتيتين', two_nom: 'رسالتان صوتيتان', few: '{n} رسائل صوتية', other: '{n} رسالة صوتية' },
      en: { one: '1 voice message', other: '{n} voice messages' },
    },
    file: {
      eg: { one: 'ملف واحد', two: 'ملفين', few: '{n} ملفات', other: '{n} ملف' },
      ar: { one: 'ملف واحد', two: 'ملفين', two_nom: 'ملفان', few: '{n} ملفات', many: '{n} ملفًا', other: '{n} ملف' },
      en: { one: '1 file', other: '{n} files' },
    },
    member: {
      eg: { one: 'عضو واحد', two: 'عضوين', few: '{n} أعضاء', other: '{n} عضو' },
      ar: { one: 'عضو واحد', two: 'عضوين', two_nom: 'عضوان', few: '{n} أعضاء', many: '{n} عضوًا', other: '{n} عضو' },
      en: { one: '1 member', other: '{n} members' },
    },
    cheer: {
      eg: { one: 'تشجيع واحد', two: 'تشجيعين', few: '{n} تشجيعات', other: '{n} تشجيع' },
      ar: { one: 'تشجيع واحد', two: 'تشجيعين', two_nom: 'تشجيعان', few: '{n} تشجيعات', many: '{n} تشجيعًا', other: '{n} تشجيع' },
      en: { one: '1 cheer', other: '{n} cheers' },
    },
    like: {
      eg: { one: 'إعجاب واحد', two: 'إعجابين', few: '{n} إعجابات', other: '{n} إعجاب' },
      ar: { one: 'إعجاب واحد', two: 'إعجابين', two_nom: 'إعجابان', few: '{n} إعجابات', many: '{n} إعجابًا', other: '{n} إعجاب' },
      en: { one: '1 like', other: '{n} likes' },
    },
    reply: {
      eg: { one: 'رد واحد', two: 'ردّين', few: '{n} ردود', other: '{n} رد' },
      ar: { one: 'رد واحد', two: 'ردّين', two_nom: 'ردّان', few: '{n} ردود', many: '{n} ردًّا', other: '{n} ردّ' },
      en: { one: '1 reply', other: '{n} replies' },
    },
    // messages («المجلس»: under the filter pill)
    message: {
      eg: { one: 'رسالة واحدة', two: 'رسالتين', few: '{n} رسايل', other: '{n} رسالة' },
      ar: { one: 'رسالة واحدة', two: 'رسالتين', two_nom: 'رسالتان', few: '{n} رسائل', many: '{n} رسالة', other: '{n} رسالة' },
      en: { one: '1 message', other: '{n} messages' },
    },
    // unread messages («المجلس»: the book page's button, read out)
    msg: {
      eg: { one: 'رسالة جديدة', two: 'رسالتين جداد', few: '{n} رسايل جديدة', other: '{n} رسالة جديدة' },
      ar: { one: 'رسالة جديدة', two: 'رسالتين جديدتين', two_nom: 'رسالتان جديدتان', few: '{n} رسائل جديدة', many: '{n} رسالة جديدة', other: '{n} رسالة جديدة' },
      en: { one: '1 new message', other: '{n} new messages' },
    },
    vote: {
      eg: { one: 'صوت واحد', two: 'صوتين', few: '{n} أصوات', other: '{n} صوت' },
      ar: { one: 'صوت واحد', two: 'صوتين', two_nom: 'صوتان', few: '{n} أصوات', many: '{n} صوتًا', other: '{n} صوت' },
      en: { one: '1 vote', other: '{n} votes' },
    },
    hour: {
      eg: { one: 'ساعة', two: 'ساعتين', few: '{n} ساعات', other: '{n} ساعة' },
      ar: { one: 'ساعة', two: 'ساعتين', two_nom: 'ساعتان', few: '{n} ساعات', other: '{n} ساعة' },
      en: { one: '1 hour', other: '{n} hours' },
    },
    badge: {
      eg: { one: 'وسام واحد', two: 'وسامين', few: '{n} أوسمة', other: '{n} وسام' },
      ar: { one: 'وسام واحد', two: 'وسامين', two_nom: 'وسامان', few: '{n} أوسمة', many: '{n} وسامًا', other: '{n} وسام' },
      en: { one: '1 badge', other: '{n} badges' },
    },
    minute: {
      eg: { one: 'دقيقة', two: 'دقيقتين', few: '{n} دقايق', other: '{n} دقيقة' },
      ar: { one: 'دقيقة', two: 'دقيقتين', two_nom: 'دقيقتان', few: '{n} دقائق', other: '{n} دقيقة' },
      en: { one: '1 minute', other: '{n} minutes' },
    },
    week: {
      eg: { one: 'أسبوع', two: 'أسبوعين', few: '{n} أسابيع', other: '{n} أسبوع' },
      ar: { one: 'أسبوع', two: 'أسبوعين', two_nom: 'أسبوعان', few: '{n} أسابيع', many: '{n} أسبوعًا', other: '{n} أسبوع' },
      en: { one: '1 week', other: '{n} weeks' },
    },
    month: {
      eg: { one: 'شهر', two: 'شهرين', few: '{n} شهور', other: '{n} شهر' },
      ar: { one: 'شهر', two: 'شهرين', two_nom: 'شهران', few: '{n} أشهر', many: '{n} شهرًا', other: '{n} شهر' },
      en: { one: '1 month', other: '{n} months' },
    },
    year: {
      eg: { one: 'سنة', two: 'سنتين', few: '{n} سنين', other: '{n} سنة' },
      ar: { one: 'سنة', two: 'سنتين', two_nom: 'سنتان', few: '{n} سنوات', many: '{n} سنةً', other: '{n} سنة' },
      en: { one: '1 year', other: '{n} years' },
    },
    // n68 أفكار ٣٧: what is left to a badge («فاضل ٣ مرات», «فاضل اقتباسين»…)
    time: {
      eg: { one: 'مرة واحدة', two: 'مرتين', few: '{n} مرات', other: '{n} مرة' },
      ar: { one: 'مرة واحدة', two: 'مرتين', two_nom: 'مرتان', few: '{n} مرات', other: '{n} مرة' },
      en: { one: '1 time', other: '{n} times' },
    },
    quote: {
      eg: { one: 'اقتباس واحد', two: 'اقتباسين', few: '{n} اقتباسات', other: '{n} اقتباس' },
      ar: { one: 'اقتباس واحد', two: 'اقتباسين', two_nom: 'اقتباسان', few: '{n} اقتباسات', many: '{n} اقتباسًا', other: '{n} اقتباس' },
      en: { one: '1 quote', other: '{n} quotes' },
    },
    question: {
      eg: { one: 'سؤال واحد', two: 'سؤالين', few: '{n} أسئلة', other: '{n} سؤال' },
      ar: { one: 'سؤال واحد', two: 'سؤالين', two_nom: 'سؤالان', few: '{n} أسئلة', many: '{n} سؤالًا', other: '{n} سؤال' },
      en: { one: '1 question', other: '{n} questions' },
    },
    takeaway: {
      eg: { one: 'خلاصة واحدة', two: 'خلاصتين', few: '{n} خلاصات', other: '{n} خلاصة' },
      ar: { one: 'خلاصة واحدة', two: 'خلاصتين', two_nom: 'خلاصتان', few: '{n} خلاصات', other: '{n} خلاصة' },
      en: { one: '1 takeaway', other: '{n} takeaways' },
    },
    character: {
      eg: { one: 'شخصية واحدة', two: 'شخصيتين', few: '{n} شخصيات', other: '{n} شخصية' },
      ar: { one: 'شخصية واحدة', two: 'شخصيتين', two_nom: 'شخصيتان', few: '{n} شخصيات', other: '{n} شخصية' },
      en: { one: '1 character', other: '{n} characters' },
    },
    level: {
      eg: { one: 'مستوى واحد', two: 'مستويين', few: '{n} مستويات', other: '{n} مستوى' },
      ar: { one: 'مستوى واحد', two: 'مستويين', two_nom: 'مستويان', few: '{n} مستويات', other: '{n} مستوى' },
      en: { one: '1 level', other: '{n} levels' },
    },
  };
  L.count = (n, noun, kase) => {
    const forms = NOUNS[noun][lang];
    let cat = pr[lang === 'en' ? 'en' : 'ar'].select(n);
    if (lang !== 'en' && n === 0) cat = 'other';
    if (cat === 'two' && kase === 'nom' && forms.two_nom) cat = 'two_nom';
    const f = forms[cat] || forms.other;
    return f.replace('{n}', L.num(n));
  };

  // The recap tiles and the shared picture put the number above a separate caption.
  L.recapLabel = (noun, n) => {
    if (noun === 'page') return L('صفحات القراية', n === 1 ? 'page together' : 'pages together', 'صفحات القراءة');
    if (noun === 'wird') return L('الأوراد اللي خلصت', n === 1 ? 'portion done' : 'portions done', 'الأوراد المنجزة');
    return L('أيام قرينا كلنا', n === 1 ? 'day we all read' : 'days we all read', 'أيام قرأ فيها الجميع');
  };

  // On a streak chip the number has its own weight, except when the Arabic dual stands alone.
  L.streak = (sv) => L.isAr() && sv.n === 2 ? L.count(2, sv.weekly ? 'week' : 'day', 'nom') : `${L.num(sv.n)} ${sv.unit}`;

  const dtf = {};
  const fmt = (opts) => {
    const key = lang + JSON.stringify(opts);
    dtf[key] = dtf[key] || new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : arLoc(), opts);
    return dtf[key];
  };
  L.day = (k) => (k ? fmt({ weekday: 'short', day: 'numeric', month: 'short' }).format(U.parseD(k)) : '');
  L.dayShort = (k) => (k ? fmt({ day: 'numeric', month: 'short' }).format(U.parseD(k)) : '');
  L.monthYear = (k) => (k ? fmt({ month: 'long', year: 'numeric' }).format(U.parseD(k.length === 7 ? k + '-01' : k)) : '');
  /* «نوفمبر», never the year (a row under its year's heading). */
  L.monthName = (k) => (k ? fmt({ month: 'long' }).format(U.parseD(k.length === 7 ? k + '-01' : k)) : '');
  /* «نوفمبر», with the year only when it isn't this year's. */
  L.month = (k) => (!k ? '' : k.slice(0, 4) === U.today().slice(0, 4) ? fmt({ month: 'long' }).format(U.parseD(k.length === 7 ? k + '-01' : k)) : L.monthYear(k));
  L.weekday = (k) => fmt({ weekday: 'narrow' }).format(U.parseD(k));
  L.weekdayLong = (k) => fmt({ weekday: 'long' }).format(U.parseD(k)); // «الخميس»

  /* Due date relative to today. */
  L.due = (k) => {
    const d = U.diffDays(U.today(), k);
    if (d === 0) return L('آخر يوم النهارده', 'Due today', 'آخر موعد اليوم');
    if (d === 1) return L('آخر يوم بكرة', 'Due tomorrow', 'آخر موعد غدًا');
    if (d > 1) return L(`فاضل ${L.count(d, 'day')}`, `${L.count(d, 'day')} left`, `بقي ${L.count(d, 'day', 'nom')}`);
    return L(`متأخر ${L.count(-d, 'day')}`, `${L.count(-d, 'day')} late`, `متأخر ${L.count(-d, 'day')}`);
  };

  L.ago = (iso) => {
    if (!iso) return '';
    const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return L('دلوقتي', 'just now', 'الآن');
    if (s < 3600) return L(`من ${L.count(Math.floor(s / 60), 'minute')}`, `${L.count(Math.floor(s / 60), 'minute')} ago`, `منذ ${L.count(Math.floor(s / 60), 'minute')}`);
    if (s < 86400) return L(`من ${L.count(Math.floor(s / 3600), 'hour')}`, `${L.count(Math.floor(s / 3600), 'hour')} ago`, `منذ ${L.count(Math.floor(s / 3600), 'hour')}`);
    const k = U.isoKey(iso);
    const d = U.diffDays(k, U.today());
    if (d === 1) return L('امبارح', 'yesterday', 'أمس');
    if (d < 7) return L(`من ${L.count(d, 'day')}`, `${L.count(d, 'day')} ago`, `منذ ${L.count(d, 'day')}`);
    return L.dayShort(k);
  };
  /* «من ٣ شهور»: how long ago, in weeks, months or years past a week. */
  L.agoLong = (iso) => {
    if (!iso) return '';
    const d = U.diffDays(U.isoKey(iso), U.today());
    if (d < 7) return L.ago(iso);
    const [n, u] = d < 30 ? [Math.floor(d / 7), 'week'] : d < 365 ? [Math.max(1, Math.floor(d / 30.4)), 'month'] : [Math.floor(d / 365), 'year'];
    return L(`من ${L.count(n, u)}`, `${L.count(n, u)} ago`, `منذ ${L.count(n, u)}`);
  };

  L.apply();
})();
