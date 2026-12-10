#!/usr/bin/env node
/*
 * Clean pictures of a lived-in circle for a design review (not a pass/fail test; screens.js stays as it is).
 *
 *   node tests/e2e/polish-shots.js                       # phone 390×844 @2x, مصري, light + dark
 *   OUT=../polish/shots-dev node tests/e2e/polish-shots.js
 *   LANGS=eg,ar,en THEMES=light node tests/e2e/polish-shots.js
 *   ONLY='^reader|moment' node tests/e2e/polish-shots.js   # only the shots whose name matches (numbers stay the same)
 *
 * The circle: محمود (the viewer, owns it) + سارة (ahead), عمر (on today's portion, reading right now), يوسف (two
 * portions behind), هدى (just joined, nothing read). A book mid-plan (today is portion 5 of 10, the viewer is
 * half-way through it), a finished book and one just added with no plan; notes of every kind with replies and
 * reactions (one long, one pinned, two waiting ahead «من غير حرق»), messages in the book and the circle chat,
 * cheers, thrown things, headings, a streak, quests partly done, badges, a shelf, a daily goal. Everything is
 * written through the app's own data layer by the member it belongs to.
 *
 * Pictures: <OUT>/<lang>-<theme>-NN-<name>.png (default tests/e2e/shots/polish). Every shot is taken in each
 * theme before moving on, so both themes show the very same state. Before each one the script waits for toasts,
 * confetti and flying things to end and closes any celebration that came by itself (and says so in the log). The
 * one-time celebrations are consumed once after seeding (the app is opened again, as on the next day); the ones
 * worth reviewing are shot on purpose at the end as …-moment-<name>.png.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const BaseH = require('./harness');
const { makeHarness, CaptureAudit, captureViewport } = require('./polish-audit');
const H = makeHarness(BaseH);

function loadPlaywright() {
  try {
    return require('playwright');
  } catch (e) {
    return require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
  }
}
const { chromium } = loadPlaywright();
const PDF = path.join(H.FIXTURES, 'arabic-40.pdf');
const OUT = process.env.OUT ? path.resolve(process.env.OUT) : path.join(H.SHOTS, 'polish');
const LANGS = (process.env.LANGS || 'eg').split(',');
const THEMES = (process.env.THEMES || 'light,dark').split(',');
const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null;
const GROUPS = (process.env.GROUPS || 'core,reader,stress,states').split(',');
const knownGroups = ['core', 'reader', 'stress', 'states'];
if (GROUPS.some((g) => !knownGroups.includes(g))) throw new Error('Unknown GROUPS: ' + GROUPS.join(','));
if (LANGS.some((l) => !['eg', 'ar', 'en'].includes(l))) throw new Error('Unknown LANGS');
if (THEMES.some((t) => !['light', 'dark'].includes(t))) throw new Error('Unknown THEMES');
const selected = (name) => !ONLY || ONLY.test(name);
// Continuation names are discovered from layout; allow ONLY=...-2 without executing other groups.
const matchesGroup = (name) => selected(name) || [2, 3, 4, 5, 6].some((i) => selected(`${name}-${i}`));
let observer = null, audit;
const VP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 };
const T = (ms) => new Promise((r) => setTimeout(r, ms));
const t00 = Date.now();
const log = (...a) => console.log(`[${String(Math.round((Date.now() - t00) / 1000)).padStart(3)}s]`, ...a);

/* ------------------------------------------------------------------ the people and what they wrote */
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
// pages read per day, as {daysAgo: pages}
const daysOf = (span, fn) => Object.fromEntries(range(0, span).map((i) => [i, fn(i)]).filter(([, n]) => n > 0));
const VIEWER = { key: 'me', name: 'محمود', emoji: '🦉', mail: 'mahmoud', upto: 4, last: 18, fin2: 10,
  days: daysOf(40, (i) => (i === 0 ? 2 : i <= 8 ? 4 + ((i * 5) % 7) : i === 9 || i % 4 === 0 ? 0 : 5 + ((i * 7) % 13))) };
const OTHERS = [
  { key: 'sara', name: 'سارة', emoji: '🦊', mail: 'sara', upto: 7, last: 28, fin2: 10, days: daysOf(34, (i) => (i === 0 ? 8 : i % 9 === 8 ? 0 : 6 + ((i * 5) % 9))) },
  { key: 'omar', name: 'عمر', emoji: '🦁', mail: 'omar', upto: 4, last: 19, fin2: 10, days: daysOf(30, (i) => (i === 0 ? 3 : i % 5 === 4 ? 0 : 3 + ((i * 3) % 7))) },
  { key: 'youssef', name: 'يوسف', emoji: '🐢', mail: 'youssef', upto: 2, last: 9, fin2: 8, days: daysOf(28, (i) => (i < 2 ? 0 : i % 3 === 0 ? 0 : 2 + ((i * 3) % 6))) },
  { key: 'hoda', name: 'هدى', emoji: '🐱', mail: 'hoda', upto: 0, last: 0, fin2: 0, days: {} },
];
const LONG = 'الجزء ده من أحلى ما قريت في الكتاب لحد دلوقتي. الكاتب بيقول إن نادي القراءة مش مكان نستعرض فيه إحنا قرينا قد إيه، لكنه مكان نسمع فيه إزاي غيرنا شاف نفس السطور بعين تانية. وأنا فعلًا حسيت بده معاكم: الملاحظة اللي عمر كتبها على الفصل الأول خلتني أرجع أقرا الصفحة من الأول، وسؤال يوسف خلاني آخد بالي إني كنت بعدّي على الكلام من غير ما أقف عنده. اقتراحي إننا في آخر كل فصل كل واحد يكتب سطرين: إيه اللي اتغير في دماغه؟ مش لازم يكون كلام كبير. ساعات جملة واحدة صادقة بتفتح نقاش أحسن من صفحة كاملة. ولو حد شايف إن الورد طويل عليه يقول، نقسّمه من غير أي حرج — المهم نفضل ماشيين سوا ومحدش يحس إنه بيجري ورا الباقيين.';
// h = hours ago; rect in fractions of the page (w = 0: a pinned note); col = index in the reader's colours
// (page 17's rects are its real lines, from `pdftotext -bbox-layout`: the shots show highlights on the words)
const NOTES = [
  { id: 'pn01', by: 'sara', page: 4, kind: 'quote', h: 96, text: 'القراءة لا تمنحنا أجوبةً جاهزة، لكنها تعلّمنا كيف نسأل.', rect: { x: 0.08, y: 0.31, w: 0.84, h: 0.026 }, col: 0 },
  { id: 'pn02', by: 'omar', page: 5, kind: 'hl', h: 90, text: 'جملة تستاهل تتعلّق على الحيطة 👌', rect: { x: 0.08, y: 0.42, w: 0.84, h: 0.053 }, col: 1 },
  { id: 'pn03', by: 'me', page: 6, kind: 'note', h: 80, text: 'الفكرة دي فكرتني بكلام العقاد: القراءة بتدّيك أكتر من حياة واحدة.', rect: { x: 0.3, y: 0.36, w: 0, h: 0 }, col: 0 },
  { id: 'pn04', by: 'youssef', page: 7, kind: 'q', h: 70, text: 'هو الكاتب قصده إن القراءة السريعة مالهاش لازمة خالص؟ ولا أنا فهمت غلط؟', rect: { x: 0.4, y: 0.5, w: 0, h: 0 }, col: 0 },
  { id: 'pn05', by: 'youssef', page: 9, kind: 'quote', h: 50, text: 'من لا يقرأ يعيش حياةً واحدة، ومن يقرأ يعيش ألف حياة.', rect: { x: 0.08, y: 0.27, w: 0.84, h: 0.026 }, col: 2 },
  { id: 'pn06', by: 'me', page: 11, kind: 'quote', h: 46, text: 'نادي القراءة ليس درسًا، بل مائدةٌ يجلس حولها أصدقاء.', rect: { x: 0.08, y: 0.35, w: 0.84, h: 0.026 }, col: 0 },
  { id: 'pn07', by: 'sara', page: 12, kind: 'note', h: 40, text: LONG, rect: { x: 0.25, y: 0.4, w: 0, h: 0 }, col: 0 },
  { id: 'pn08', by: 'omar', page: 14, kind: 'q', h: 30, text: 'إنتو بتفضّلوا النقاش بعد كل ورد، ولا مرة واحدة في آخر الأسبوع؟', rect: { x: 0.5, y: 0.3, w: 0, h: 0 }, col: 0 },
  { id: 'pn09', by: 'me', page: 15, kind: 'hl', h: 26, text: 'الحوار الجيد يبدأ بسؤالٍ صادق.', rect: { x: 0.08, y: 0.46, w: 0.84, h: 0.026 }, col: 3 },
  { id: 'pn10', by: 'sara', page: 17, kind: 'quote', h: 20, text: 'فالعادة تُبنى بالتكرار لا بالاندفاع.', rect: { x: 0.099, y: 0.2449, w: 0.802, h: 0.0369 }, col: 0 },
  { id: 'pn11', by: 'omar', page: 17, kind: 'hl', h: 6, text: 'بيت الحكمة ده لوحده محتاج كتاب 😍', rect: { x: 0.099, y: 0.3369, w: 0.802, h: 0.0748 }, col: 1 },
  { id: 'pn12', by: 'me', page: 17, kind: 'hl', h: 3, text: 'حواشي أشهر من المتون نفسها! 👀', rect: { x: 0.099, y: 0.4668, w: 0.802, h: 0.076 }, col: 2 },
  { id: 'pn13', by: 'sara', page: 17, kind: 'q', h: 5, text: 'إيه أشهر حاشية سمعتوا عنها؟', rect: { x: 0.45, y: 0.563, w: 0, h: 0 }, col: 0 },
  { id: 'pn14', by: 'omar', page: 18, kind: 'note', h: 2, text: 'الجزء ده محتاج قراية تانية على رواقة.', rect: { x: 0.3, y: 0.62, w: 0, h: 0 }, col: 0 },
  { id: 'pn15', by: 'sara', page: 22, kind: 'quote', h: 18, text: 'الهامش حوارٌ صامت بين قارئٍ وكاتب.', rect: { x: 0.08, y: 0.3, w: 0.84, h: 0.026 }, col: 0 },
  { id: 'pn16', by: 'sara', page: 26, kind: 'note', h: 10, text: 'الفصل ده غيّر رأيي في المكتبات العامة خالص.', rect: { x: 0.3, y: 0.3, w: 0, h: 0 }, col: 0 },
  { id: 'pt01', by: 'sara', kind: 'take', wn: 1, h: 94, text: 'القراءة مش رفاهية؛ الكاتب شايفها تمرين يومي للعقل زي الرياضة للجسم.' },
  { id: 'pt02', by: 'me', kind: 'take', wn: 2, h: 75, text: 'أكتر حاجة علّمت معايا: السؤال الحلو أهم من الإجابة الجاهزة.' },
  { id: 'pt03', by: 'omar', kind: 'take', wn: 3, h: 44, text: 'نادي القراءة بينجح لما كل واحد يحس إن رأيه مسموع، مش لما نخلّص كتب كتير.' },
  { id: 'pt04', by: 'sara', kind: 'take', wn: 4, h: 22, text: 'الحوار مش مناظرة: الهدف نفهم بعض، مش نكسب بعض.' },
  { id: 'pt05', by: 'me', kind: 'take', wn: 4, h: 21, text: 'اتعلمت أسمع للآخر قبل ما أرد — في القراءة وفي الكلام.' },
];
const REPLIES = [
  { n: 'pn04', id: 'pr1', by: 'sara', h: 66, text: 'لأ، هو بيفرّق بين القراءة للمتعة والقراءة للفهم. بص على آخر فقرة في ص ٨.' },
  { n: 'pn04', id: 'pr2', by: 'me', h: 60, text: 'أنا فهمتها زيك في الأول 😅 بس كلام سارة مظبوط.' },
  { n: 'pn04', id: 'pr3', by: 'youssef', h: 58, text: 'تمام، وضحت. شكرًا يا جماعة 🙏' },
  { n: 'pn07', id: 'pr4', by: 'omar', h: 38, text: 'موافق على اقتراح السطرين 👍' },
  { n: 'pn07', id: 'pr5', by: 'me', h: 36, text: 'حلو أوي. نبدأ من الفصل التالت؟' },
  { n: 'pn08', id: 'pr6', by: 'sara', h: 28, text: 'أنا مع بعد كل ورد، وإحنا لسه فاكرين.' },
  { n: 'pn13', id: 'pr7', by: 'omar', h: 4, text: 'حاشية ابن عابدين طبعًا 😄' },
  { n: 'pn01', id: 'pr8', by: 'me', h: 92, text: 'بداية قوية 👏' },
];
const RX = [
  ['pn01', 'omar', '❤️'], ['pn01', 'me', '👍'], ['pn01', 'youssef', '🔥'], ['pn02', 'sara', '😂'], ['pn03', 'sara', '❤️'], ['pn03', 'omar', '👍'],
  ['pn05', 'sara', '❤️'], ['pn05', 'me', '❤️'], ['pn06', 'sara', '🔥'], ['pn06', 'omar', '❤️'], ['pn06', 'youssef', '👍'], ['pn07', 'omar', '🤯'], ['pn07', 'me', '❤️'],
  ['pn09', 'sara', '👍'], ['pn10', 'omar', '🔥'], ['pn10', 'me', '❤️'], ['pn11', 'sara', '😮'], ['pn12', 'sara', '❤️'], ['pn12', 'omar', '😂'],
  ['pt01', 'me', '👍'], ['pt01', 'omar', '❤️'], ['pt02', 'sara', '🔥'], ['pt04', 'omar', '👍'],
];
const RRX = [['pn04', 'pr1', 'youssef', '❤️'], ['pn04', 'pr1', 'me', '👍'], ['pn13', 'pr7', 'sara', '😂']];
// b: 1 = the book, 0 = the circle chat; ch: 'gen' or a portion's number
const MSGS = [
  { id: 'pm01', by: 'omar', b: 1, ch: 'gen', h: 100, text: 'يا جماعة الكتاب طلع أخف مما توقعت 😄' },
  { id: 'pm02', by: 'sara', b: 1, ch: 'gen', h: 99, text: 'استنى بس لما توصل الفصل التالت 👀' },
  { id: 'pm03', by: 'me', b: 1, ch: 'gen', h: 98, text: 'من غير حرق يا سارة 😂', re: 'pm02' },
  { id: 'pm04', by: 'youssef', b: 1, ch: 'gen', h: 30, text: 'أنا متأخر شوية، هلحقكم في الويك إند إن شاء الله' },
  { id: 'pm05', by: 'sara', b: 1, ch: 'gen', h: 29, text: 'ولا يهمك، المهم تكمّل 💪' },
  { id: 'pm06', by: 'omar', b: 1, ch: 5, h: 5, text: 'بداية الفصل التالت حلوة أوي، موضوع الحواشي ده جديد عليا' },
  { id: 'pm07', by: 'sara', b: 1, ch: 5, h: 4.5, text: 'وأنا كمان! أول مرة أعرف إن فيه حواشي أشهر من الكتب نفسها' },
  { id: 'pm08', by: 'me', b: 1, ch: 5, h: 2, text: 'أنا لسه في نصه، هخلّصه وأقول رأيي' },
  { id: 'pc00', by: 'me', b: 0, ch: 'gen', h: 290, text: 'مبروك علينا، خلّصنا «الأيام» 🎉' },
  { id: 'pc01', by: 'sara', b: 0, ch: 'gen', h: 7, text: 'صباح الخير يا حلقة ☀️ مين قرا ورده النهارده؟' },
  { id: 'pc02', by: 'omar', b: 0, ch: 'gen', h: 6.5, text: 'أنا خلّصت امبارح بالليل 😎' },
  { id: 'pc03', by: 'me', b: 0, ch: 'gen', h: 6, text: 'أنا في نص الورد، هخلّصه بعد الشغل' },
  { id: 'pc04', by: 'hoda', b: 0, ch: 'gen', h: 5, text: 'أنا لسه منضمة 🙈 أبدأ منين؟' },
  { id: 'pc05', by: 'sara', b: 0, ch: 'gen', h: 4.8, text: 'أهلًا يا هدى 🌸 ابدئي من الورد الأول براحتك، وإحنا معاكي', re: 'pc04' },
  { id: 'pc06', by: 'youssef', b: 0, ch: 'gen', h: 3, text: 'اقتراح: الكتاب الجاي يبقى رواية؟' },
  { id: 'pc07', by: 'omar', b: 0, ch: 'gen', h: 2.5, text: 'موافق جدًا 📚' },
];
const MRX = [['pm03', 'sara', '😂'], ['pm03', 'omar', '😂'], ['pm04', 'sara', '❤️'], ['pm04', 'me', '👍'], ['pm06', 'me', '🔥'], ['pc00', 'sara', '❤️'], ['pc00', 'omar', '🔥'], ['pc02', 'me', '🔥'], ['pc04', 'sara', '❤️'], ['pc06', 'omar', '👍'], ['pc06', 'sara', '👍'], ['pc06', 'me', '❤️']];
const POKES = [{ id: 'pk1', from: 'omar', to: 'me', kind: 'cheer', h: 8 }, { id: 'pk2', from: 'sara', to: 'me', kind: 'cheer', h: 1.5 }, { id: 'pk3', from: 'me', to: 'youssef', kind: 'poke', h: 20, wn: 3 }, { id: 'pk4', from: 'sara', to: 'youssef', kind: 'cheer', h: 19 }];
const THROWS = [{ id: 'pw1', by: 'omar', to: 'me', it: 'tomato', h: 60 }, { id: 'pw2', by: 'me', to: 'sara', it: 'balloon', h: 55 }, { id: 'pw3', by: 'sara', to: 'omar', it: 'flowers', h: 50 }];
const HEADS = [{ id: 'ph1', by: 'omar', page: 5, y: 0.2, l: 2, t: 'متعة القراءة' }, { id: 'ph2', by: 'me', page: 12, y: 0.3, l: 2, t: 'آداب الحوار في النادي' }, { id: 'ph3', by: 'sara', page: 17, y: 0.355, l: 2, t: 'بيت الحكمة والترجمة' }];
const CHAPTERS = [[3, 'الفصل الأول: لماذا نقرأ؟'], [10, 'الفصل الثاني: نوادي القراءة والحوار'], [17, 'الفصل الثالث: هوامش القرّاء'], [24, 'الفصل الرابع: المكتبات والمخطوطات'], [31, 'الفصل الخامس: عادة القراءة اليومية']];
const LINE_RX = [{ by: 'sara', page: 17, k: 10, e: '🔥' }, { by: 'omar', page: 17, k: 16, e: '❤️' }, { by: 'sara', page: 17, k: 20, e: '😮' }];
const SHELF = [
  ['ثلاثية غرناطة', 'رضوى عاشور', 'read', 5, 'من أجمل ما قرأت. رواية تخليك تعيش في غرناطة وتحزن على أهلها.'], ['الأيام', 'طه حسين', 'read', 5, 'قريناه سوا في الحلقة. لغة طه حسين متعة لوحدها.'], ['عبقرية عمر', 'عباس محمود العقاد', 'read', 4, ''],
  ['موسم الهجرة إلى الشمال', 'الطيب صالح', 'read', 5, ''], ['رجال في الشمس', 'غسان كنفاني', 'read', 4, 'قصيرة وموجعة.'], ['الإنسان يبحث عن المعنى', 'فيكتور فرانكل', 'read', 5, ''],
  ['أولاد حارتنا', 'نجيب محفوظ', 'read', 4, ''], ['يوتوبيا', 'أحمد خالد توفيق', 'read', 3, ''], ['العادات الذرية', 'جيمس كلير', 'read', 4, ''], ['قواعد العشق الأربعون', 'إليف شافاق', 'read', 3, ''],
  ['الحرافيش', 'نجيب محفوظ', 'reading', 0, ''], ['ساق البامبو', 'سعود السنعوسي', 'want', 0, ''], ['عزازيل', 'يوسف زيدان', 'want', 0, ''],
];

/* ------------------------------------------------------------------ helpers */
const warnings = [];
const warn = (m) => {
  if (!warnings.includes(m)) warnings.push(m);
  log('  ! ' + m);
};
/* In every page: where the screen scrolls, and how far one screenful is (what the top bar and the tab bar cover
   doesn't count). */
const INIT = () => {
  window.__ps = {
    sc() {
      const s = document.getElementById('screen');
      if (s && s.scrollHeight > s.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(s).overflowY)) return s;
      return document.scrollingElement || document.documentElement;
    },
    covered() {
      let top = 0, bot = 0;
      const hud = document.getElementById('hud'), nav = document.getElementById('nav');
      if (hud && /sticky|fixed/.test(getComputedStyle(hud).position)) top = Math.max(0, hud.getBoundingClientRect().bottom);
      if (nav && /sticky|fixed/.test(getComputedStyle(nav).position)) {
        const r = nav.getBoundingClientRect();
        if (r.top > innerHeight / 2) bot = Math.max(0, innerHeight - r.top);
      }
      return { top, bot };
    },
    next() {
      const sc = this.sc();
      const c = this.covered();
      const max = sc.scrollHeight - sc.clientHeight;
      if (sc.scrollTop >= max - 6) return false;
      sc.scrollTop = Math.min(max, sc.scrollTop + sc.clientHeight - c.top - c.bot - 28);
      return true;
    },
    // put an element just under the top bar
    toTop(el, gap = 8) {
      if (!el) return;
      const sc = this.sc();
      sc.scrollTop += el.getBoundingClientRect().top - this.covered().top - gap;
    },
  };
};

async function setTheme(p, theme) {
  await p.evaluate((t) => {
    const A = window.A;
    if (A.U.store.get('theme', 'light') === t && document.documentElement.getAttribute('data-theme') === t) return;
    A.U.store.set('theme', t);
    A.V.applyTheme();
    if (document.querySelector('.shell')) A.V.render();
  }, theme);
}

/* Nothing transient on the screen: toasts gone, confetti and flying things over, animated characters and pictures
   in view drawn, no celebration that came by itself. `moment`: the sheet/scene on screen is the subject. */
async function settle(p, o = {}) {
  const end = Date.now() + (o.maxWait || 12000);
  let stable = 0;
  for (;;) {
    const s = await p.evaluate((moment) => {
      const A = window.A;
      const vis = (el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth;
      };
      const out = { closed: [], wait: [] };
      if (!moment && A && A.V && A.V.sheets) {
        for (const sh of A.V.sheets.slice()) {
          if (sh.el.classList.contains('celebrate')) {
            out.closed.push('celebration «' + (sh.el.getAttribute('aria-label') || '') + '»');
            sh.close();
          }
        }
        const scene = document.querySelector('.pl-scene');
        if (scene) {
          out.closed.push('thrown-things scene');
          const b = scene.querySelector('[data-ok]') || scene.querySelector('.pl-sc-skip');
          if (b) b.click();
        }
      }
      if (!moment) for (const t of document.querySelectorAll('#toasts .toast')) out.wait.push('toast «' + t.textContent.trim().slice(0, 50) + '»');
      if (!moment && document.querySelector('canvas.confetti')) out.wait.push('confetti');
      if (document.querySelector('.rx-fly, .rx-dot, .pl-fly, .pl-boom, .boss-fx, .ar-dmg, .ar-replay')) out.wait.push('flying things');
      if (A && A.Play && A.Play._replaying && A.Play._replaying()) out.wait.push('boss replay');
      if ([...document.querySelectorAll('.sheet-wrap')].some((w) => !w.classList.contains('in'))) out.wait.push('sheet moving');
      const lots = [...document.querySelectorAll('.lot')].filter((el) => vis(el) && !el.querySelector('svg, canvas') && (!el.textContent.trim() || el.classList.contains('lot-wait'))).length;
      if (lots) out.wait.push('animated characters loading (' + lots + ')');
      if ([...document.querySelectorAll('img')].some((im) => vis(im) && !im.complete)) out.wait.push('pictures loading');
      if (document.querySelector('.skel')) out.wait.push('skeleton');
      const cheer = document.querySelector('#rd-cheer');
      if (!moment && cheer && !cheer.hidden && vis(cheer)) out.wait.push('reader cheer');
      return out;
    }, !!o.moment);
    for (const c of s.closed) warn(`closed a ${c} that came by itself`);
    const waits = s.wait.filter((w) => !(o.allow || []).some((a) => w.startsWith(a)));
    for (const w of waits) if (/^toast/.test(w) && !o.quietToasts) log('    waiting for ' + w);
    if (!waits.length && !s.closed.length) {
      if (++stable >= 2) return;
    } else stable = 0;
    if (Date.now() > end) {
      warn(`still on screen after ${Math.round((o.maxWait || 12000) / 1000)}s: ${waits.join(', ')}`);
      return;
    }
    await T(waits.some((w) => /^toast/.test(w)) ? 400 : 160);
  }
}

let seq = 0;
let LANG = 'eg';
const made = [];
const failed = [];
const failureDetails = [];
/* One picture, in every theme. o.each(theme): after the theme is set (re-open what a re-draw closes);
   o.burst: the confetti that goes with a moment, fired again for each theme. */
async function shot(p, name, o = {}) {
  if (!o.sub) seq++; // o.sub: an extra picture of the screen before it («59b-…»), so later numbers stay the same
  if (!selected(name)) return;
  fs.mkdirSync(OUT, { recursive: true });
  // a phone has no pointer resting on the screen: park the mouse off the page, so nothing shows its hover look
  // (a drag or a tap just before left it over a highlight or a close button)
  await p.mouse.move(-1, -1).catch(() => {});
  for (const theme of THEMES) {
    if (!o.skipTheme) await setTheme(p, theme);
    if (o.each) await o.each(theme);
    if (!o.transient) await settle(p, o);
    await T(o.wait == null ? 280 : o.wait);
    if (o.burst) {
      await p.evaluate((n) => window.A.U.confetti(n), o.burst);
      await T(560);
    }
    const file = `${LANG}-${theme}-${String(o.number == null ? seq : o.number).padStart(2, '0')}${o.sub || ''}-${name}.png`;
    audit.expect({ lang: LANG, theme, name, file });
    try {
      if (observer) await observer(p, { lang: LANG, theme, name, file, group: o.group || 'core' });
      else await captureViewport(p, path.join(OUT, file), !o.group);
      made.push(file);
      audit.complete({ lang: LANG, theme, name, file });
    } finally {
      if (o.after) await o.after(theme);
    }
  }
}
/* The top of a screen and the screenfuls after it, until its end. */
async function pageShots(p, name, o = {}) {
  await shot(p, name, o);
  for (let i = 2; i <= (o.max || 6); i++) {
    if (!(await p.evaluate(() => window.__ps.next()))) break;
    await T(200);
    await shot(p, `${name}-${i}`, o);
  }
}
async function closeAll(p, keepReader) {
  await p.evaluate((keep) => {
    const A = window.A;
    if (!A || !A.V) return;
    (A.V.sheets || []).slice().forEach((s) => s.close());
    if (A.V.rxClose) A.V.rxClose();
    if (!keep && A.R && A.R.isOpen()) A.R.close(true);
  }, !!keepReader);
  await T(300);
}
/* A view: everything closed, then open(), then the picture(s). A view that fails is reported, the rest go on. */
async function view(p, name, open, o = {}) {
  p.__polishScreen = name;
  try {
    if (!o.keep) await closeAll(p, o.reader);
    await open();
    if (o.pages) await pageShots(p, name, o);
    else await shot(p, name, o);
  } catch (e) {
    seq += 0;
    failed.push(name);
    failureDetails.push({ name, message: String(e.stack || e) });
    log(`  ✗ could not show ${name}: ${String((e && e.message) || e).split('\n')[0]}`);
  }
}
const go = (p, route, opts) => p.evaluate(([r, o]) => window.A.V.go(r, o || {}), [route, opts]);
const click = (p, sel) => p.evaluate((s) => {
  const el = document.querySelector(s);
  if (!el) throw new Error('not on screen: ' + s);
  el.click();
}, sel);
const sheetUp = async (p, sel = '.sheet-wrap.in .sheet') => {
  await p.waitForSelector(sel, { timeout: 8000 });
  await T(350);
};

/* ------------------------------------------------------------------ seeding */
async function joinCircle(browser, env, m, code, vp) {
  const U2 = await H.newUser(browser, env, `${m.mail}@polish.local`, Object.assign({ url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code }, vp || { viewport: { width: 390, height: 844 } }));
  const q = U2.page;
  await q.waitForSelector('#join-name', { timeout: 20000 });
  await q.fill('#join-name', m.name);
  await q.click('#join-form button[type=submit]');
  await q.waitForSelector('.shell #screen .home', { timeout: 15000 });
  await q.evaluate(() => window.A.Goals && (window.A.Goals.off = true)); // their phones: no parties while we write for them
  m.uid = await q.evaluate(() => window.A.S.me);
  m.page = q;
  m.ctx = U2.context;
  return q;
}

/* A member's own things: mark, pages read, progress in the two books. */
const seedBase = (q, m, B1, B2) => q.evaluate(async ({ m, B1, B2 }) => {
  const { D, S, U, G } = window.A;
  const today = U.today();
  const day = (ago) => U.addDays(today, -ago);
  const at = (ago, hm = '19:30') => new Date(day(ago) + 'T' + hm + ':00').toISOString();
  const days = {}, secs = {};
  for (const [ago, n] of Object.entries(m.days)) {
    days[day(+ago)] = n;
    secs[day(+ago)] = n * (80 + ((+ago * 7) % 40));
  }
  const last = Object.keys(days).sort().pop() || '';
  await D.updateMe((cur) => Object.assign({ emoji: m.emoji, days, secs }, last ? { lastActive: last } : {}, m.extra || {}));
  const b1 = S.books.get(B1), b2 = S.books.get(B2);
  if (m.upto || m.last) {
    const ws = G.wirds(b1);
    const done = {}, doneR = {};
    ws.slice(0, m.upto).forEach((w, i) => {
      // on its day; the one ahead finished the later ones early
      const ago = Math.max(U.diffDays(w.due, today), m.key === 'sara' ? 1 : 0);
      done[w.id] = at(ago + (m.key === 'youssef' ? -1 : 0), ['20:10', '21:40', '18:05', '22:15'][(i + m.name.length) % 4]);
      doneR[w.id] = [w.from, w.to];
    });
    const upTo = m.upto ? ws[m.upto - 1].to : 0;
    await D.saveProg(B1, () => ({ done, doneR, doneP: upTo ? [[1, upTo]] : [], seen: m.last ? [[1, m.last]] : [], last: m.last || 1 }));
  }
  if (m.fin2) {
    const ws = G.wirds(b2);
    const done = {}, doneR = {};
    ws.slice(0, m.fin2).forEach((w) => {
      done[w.id] = new Date(w.due + 'T20:30:00').toISOString();
      doneR[w.id] = [w.from, w.to];
    });
    const upTo = ws[m.fin2 - 1].to;
    const fin = m.fin2 >= ws.length;
    await D.saveProg(B2, () => Object.assign({ done, doneR, doneP: [[1, upTo]], seen: [[1, upTo]], last: upTo }, fin ? { finished: new Date(ws[ws.length - 1].due + 'T21:00:00').toISOString() } : {}));
  }
  if (m.shelf) {
    const items = {};
    m.shelf.forEach(([title, author, status, rating, review], i) => (items['s' + i] = Object.assign({ title, author, status, rating, review: review || '', finished: status === 'read' ? `2026-${String(1 + ((i * 3) % 10)).padStart(2, '0')}` : '', pages: 180 + ((i * 47) % 260), at: at(40 - i * 2) }, title === 'الأيام' ? { together: B2, finished: day(21).slice(0, 7) } : {})));
    await D.mutate(`shelf/${S.me}`, () => ({ items }));
  }
}, { m: { key: m.key, name: m.name, emoji: m.emoji, days: m.days, upto: m.upto, last: m.last, fin2: m.fin2, shelf: m.shelf, extra: m.extra }, B1, B2 });

/* What a member wrote: notes, takeaways, messages, cheers, thrown things, headings, reactions on lines. */
const seedWrites = (q, key, ctx) => q.evaluate(async ({ key, ctx }) => {
  const { D, S, U, G, R } = window.A;
  const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();
  const b = S.books.get(ctx.B1);
  const ws = G.wirds(b);
  for (const n of ctx.NOTES.filter((x) => x.by === key)) {
    const w = n.kind === 'take' ? ws[n.wn - 1] : ws.find((x) => n.page >= x.from && n.page <= x.to);
    await D.set(`notes/${n.id}`, { b: ctx.B1, page: n.kind === 'take' ? w.to : n.page, kind: n.kind, text: n.text, rect: n.kind === 'take' ? null : n.rect, color: R.COLORS[n.col || 0], by: S.me, at: ago(n.h), wid: w ? w.id : '', likes: {}, replies: {}, crop: null });
  }
  for (const m of ctx.MSGS.filter((x) => x.by === key)) await D.set(`msgs/${m.id}`, { b: m.b ? ctx.B1 : '_c', ch: m.ch === 'gen' ? 'gen' : ws[m.ch - 1].id, by: S.me, text: m.text, at: ago(m.h), re: m.re || '', react: {} });
  for (const p of ctx.POKES.filter((x) => x.from === key)) await D.set(`pokes/${p.id}`, { to: ctx.uids[p.to], from: S.me, kind: p.kind, at: ago(p.h), b: ctx.B1, wid: p.wn ? ws[p.wn - 1].id : '' });
  for (const t of ctx.THROWS.filter((x) => x.by === key)) await D.set(`throws/${t.id}`, { by: S.me, to: ctx.uids[t.to], it: t.it, at: ago(t.h) });
  for (const h of ctx.HEADS.filter((x) => x.by === key)) await D.set(`heads/${h.id}`, { b: ctx.B1, page: h.page, y: h.y, l: h.l, t: h.t, by: S.me, at: ago(60) });
  for (const r of ctx.LINE_RX.filter((x) => x.by === key)) await D.set(`reacts/${U.hash(ctx.B1 + '|' + S.me).toString(36)}-${r.page}-${r.k}`, { b: ctx.B1, page: r.page, y: Math.round((r.k / 40) * 10000) / 10000, e: r.e, by: S.me, at: ago(3) });
}, { key, ctx });

/* Replies and reactions to what the others wrote (once it has arrived on this member's phone). */
const seedReacts = async (q, key, ctx) => {
  await q.waitForFunction((c) => c.NOTES.every((n) => window.A.S.notes.has(n.id)) && c.MSGS.every((m) => window.A.S.msgs.some((x) => x.id === m.id)), ctx, { timeout: 20000 });
  await q.evaluate(async ({ key, ctx }) => {
    const { D, S } = window.A;
    const ago = (h) => new Date(Date.now() - h * 36e5).toISOString();
    for (const r of ctx.REPLIES.filter((x) => x.by === key)) await D.update(`notes/${r.n}`, { replies: { [r.id]: { by: S.me, text: r.text, at: ago(r.h) } } });
    for (const [nid, by, e] of ctx.RX) if (by === key) await D.update(`notes/${nid}`, { likes: { [S.me]: ago(ctx.NOTES.find((n) => n.id === nid).h - 1) }, rx: { [S.me]: e } });
    for (const [mid, by, e] of ctx.MRX) if (by === key) await D.update(`msgs/${mid}`, { react: { [e]: { [S.me]: true } } });
  }, { key, ctx });
};
const seedReplyRx = (q, key, ctx) => q.evaluate(async ({ key, ctx }) => {
  const { D, S } = window.A;
  for (const [nid, rid, by, e] of ctx.RRX) if (by === key) await D.update(`notes/${nid}`, { rrx: { [rid]: { [S.me]: e } } });
}, { key, ctx });

/* Pictures for the «الصور» tab, added the way a member does (Pics.addSheet: gallery files, a caption, «ضيف»):
   the whole book, chapter 1, portion 2, chapters 2–3, and a page further on. Resolves the new pictures' ids. */
async function addShotPics(p, B1) {
  const pngs = await p.evaluate(async () => {
    const out = [];
    for (let i = 0; i < 8; i++) {
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 600;
      const x = c.getContext('2d');
      x.fillStyle = `hsl(${(i * 47 + 20) % 360} 45% ${i % 2 ? 62 : 48}%)`;
      x.fillRect(0, 0, 480, 600);
      x.fillStyle = 'rgba(255,255,255,.85)';
      for (let r = 0; r < 7; r++) x.fillRect(40, 70 + r * 70, 400 - ((r * 53) % 160), 26);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      const buf = new Uint8Array(await blob.arrayBuffer());
      let s = '';
      for (let j = 0; j < buf.length; j += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(j, j + 0x8000));
      out.push(btoa(s));
    }
    return out;
  });
  const files = pngs.map((b, i) => ({ name: `pic-${i + 1}.png`, mimeType: 'image/png', buffer: Buffer.from(b, 'base64') }));
  const places = await p.evaluate((b) => {
    const { D, G, V } = window.A;
    const book = D.book(b);
    const ws = G.wirds(book);
    const chs = V.chaptersOf(book);
    const ch = (a, z) => ({ k: 'r', from: chs[a].from, to: Math.max(chs[a].from, chs[z].to), of: { ch: [chs[a].c.id, chs[z].c.id] } });
    return [null, ch(0, 0), { k: 'w', wid: ws[1].id, from: ws[1].from, to: ws[1].to }, ch(1, 2), { k: 'p', from: 30, to: 30 }];
  }, B1);
  const plan = [[0, [0], ['خريطة الكتاب']], [1, [1, 2], ['ليه بنقرا؟ في سطرين']], [2, [3, 4, 5], ['الحوار في الحلقة', '']], [3, [6], ['ملخص الفصلين']], [4, [7], ['جدول المخطوطات']]];
  const ids = [];
  for (const [pi, fi, caps] of plan) {
    const before = await p.evaluate((b) => window.A.Pics.of(b).length, B1);
    await p.evaluate(([b, pl]) => window.A.Pics.addSheet(b, pl || undefined), [B1, places[pi]]);
    await p.waitForSelector('.lib-sheet input[data-pic-in]:not([capture])', { state: 'attached', timeout: 10000 });
    await p.setInputFiles('.lib-sheet input[data-pic-in]:not([capture])', fi.map((i) => files[i]));
    await p.waitForFunction((n) => { const t = document.querySelector('.lib-sheet .pic-tray'); return t && t.querySelectorAll('.pt-it').length === n && !t.querySelector('.pt-it.prep'); }, fi.length, { timeout: 40000 });
    for (let i = 0; i < caps.length; i++) {
      if (!caps[i]) continue;
      await p.click(`.lib-sheet span.pt-it:nth-of-type(${i + 1}) [data-act="pic-cap"]`);
      await p.waitForSelector('#pcf-t');
      await p.fill('#pcf-t', caps[i]);
      await p.click('.pic-capf .btn');
      await T(350);
    }
    await p.click('.lib-sheet [data-act="pic-lib-send"]');
    await p.waitForFunction(([b, n]) => window.A.Pics.of(b).length >= n && !document.querySelector('.lib-sheet'), [B1, before + fi.length], { timeout: 40000 });
  }
  ids.push(...(await p.evaluate((b) => window.A.Pics.of(b).filter((x) => x.by === window.A.S.me).map((x) => x.id), B1)));
  await T(400);
  return ids;
}

async function seed(browser, env) {
  // ---- محمود makes the circle, adds the book (the real form) and a plan of 4 pages a day
  const A = await H.newUser(browser, env, `${VIEWER.mail}@polish.local`, VP);
  const p = A.page;
  await A.context.addInitScript(INIT);
  await p.waitForSelector('#cn-name');
  await p.fill('#cn-name', 'حلقة الأصحاب');
  await p.click('#circle-new button');
  await p.waitForSelector('#join-name', { timeout: 20000 });
  await p.fill('#join-name', VIEWER.name);
  await p.click('#join-form button[type=submit]');
  await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
  await p.evaluate(() => (window.A.Goals.off = true)); // while seeding only: the app is opened again afterwards
  await p.locator('[data-act="add-book"]:visible').first().click();
  await p.setInputFiles('#ab-file', PDF);
  await p.waitForSelector('#ab-form', { timeout: 30000 });
  await p.fill('#ab-author', 'د. يحيى المنصوري');
  await p.click('#ab-form button.btn.big');
  await p.waitForSelector('#pl-form', { timeout: 30000 });
  await p.fill('#pl-per', '4');
  await p.click('#pl-form .row-btns.end > .btn:last-child');
  await p.waitForFunction(() => [...window.A.S.books.values()].some((b) => (b.wirds || []).length), null, { timeout: 20000 });
  VIEWER.uid = await p.evaluate(() => window.A.S.me);
  VIEWER.page = p;
  const B1 = await p.evaluate(() => [...window.A.S.books.keys()][0]);
  // the plan started four days ago (today is portion 5); a finished book from last month; one just added
  const ids = await p.evaluate(async ({ B1, CHAPTERS }) => {
    const { D, S, U, V, Hd } = window.A;
    const today = U.today();
    const b = S.books.get(B1);
    const wirds = b.wirds.map((w, i) => Object.assign({}, w, { start: U.addDays(today, i - 4), due: U.addDays(today, i - 4) }));
    await D.set(`books/${B1}`, Object.assign({}, V.clean(b), { wirds, addedAt: new Date(Date.now() - 6 * 864e5).toISOString() }));
    const B2 = D.newId(), B3 = D.newId();
    const w2 = Array.from({ length: 10 }, (_, i) => ({ id: 'w' + (i + 1), n: i + 1, from: i * 12 + 1, to: (i + 1) * 12, start: U.addDays(today, i - 31), due: U.addDays(today, i - 31) }));
    await D.set(`books/${B2}`, { title: 'الأيام', author: 'طه حسين', lang: 'ar', pages: 120, parts: [], cover: null, addedBy: S.me, addedAt: new Date(Date.now() - 34 * 864e5).toISOString(), status: 'done', doneAt: new Date(Date.now() - 21 * 864e5).toISOString(), wirds: w2 });
    await D.set(`books/${B3}`, { title: 'في صحبة الكتب', author: 'علي حسين', lang: 'ar', pages: 240, parts: [], cover: null, addedBy: S.me, addedAt: new Date(Date.now() - 3 * 36e5).toISOString(), status: 'planned', wirds: [] });
    // the chapters, if the file's own contents didn't give them
    if (!Hd.list(B1).some((h) => h.l === 1)) for (const [page, t] of CHAPTERS) await D.set(`heads/pch${page}`, { b: B1, page, y: 0.147, l: 1, t, by: S.me, at: new Date(Date.now() - 5 * 864e5).toISOString() });
    return { B2, B3 };
  }, { B1, CHAPTERS });
  const { B2, B3 } = ids;
  const cid = await p.evaluate(() => window.A.P.circle().id);
  const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
  log('circle and books made');

  // ---- the four others join (their own phones), each with their mark, reading and writing
  for (const m of OTHERS) await joinCircle(browser, env, m, code);
  await p.waitForFunction(() => window.A.S.members.size === 5, null, { timeout: 20000 });
  // everyone but هدى has been in the circle since before the book came; she joined today, so its first four
  // portions are «قبل ما تنضم» for her (grey), never «فاته» (round 34)
  await env.fake.sql(`update public.circle_members set joined_at = now() - interval '40 days' where circle_id = $1 and user_id <> $2`, [cid, OTHERS[3].uid]);
  log('five members');
  const all = [VIEWER, ...OTHERS];
  const uids = Object.fromEntries(all.map((m) => [m.key, m.uid]));
  const ctx = { B1, B2, uids, NOTES, MSGS, POKES, THROWS, HEADS, LINE_RX, REPLIES, RX, MRX, RRX };
  VIEWER.shelf = SHELF;
  OTHERS[0].shelf = [['ثلاثية غرناطة', 'رضوى عاشور', 'read', 5, ''], ['الأيام', 'طه حسين', 'read', 4, ''], ['موسم الهجرة إلى الشمال', 'الطيب صالح', 'read', 4, ''], ['أرض زيكولا', 'عمرو عبد الحميد', 'read', 3, ''], ['ساق البامبو', 'سعود السنعوسي', 'read', 5, '']];
  OTHERS[1].shelf = [['الأيام', 'طه حسين', 'read', 5, ''], ['يوتوبيا', 'أحمد خالد توفيق', 'read', 5, ''], ['العادات الذرية', 'جيمس كلير', 'read', 4, '']];
  await Promise.all(all.map((m) => m.page.waitForFunction(([a, b]) => window.A.S.books.has(a) && window.A.S.books.has(b) && window.A.S.books.get(a).wirds[4].due === window.A.U.today(), [B1, B2], { timeout: 20000 })));
  await Promise.all(all.map((m) => seedBase(m.page, m, B1, B2)));
  await Promise.all(all.map((m) => seedWrites(m.page, m.key, ctx)));
  await Promise.all(all.map((m) => seedReacts(m.page, m.key, ctx)));
  await Promise.all(all.map((m) => m.page.waitForFunction((c) => c.REPLIES.every((r) => ((window.A.S.notes.get(r.n) || {}).replies || {})[r.id]), ctx, { timeout: 20000 })));
  await Promise.all(all.map((m) => seedReplyRx(m.page, m.key, ctx)));
  log('notes, messages, reactions written');

  // ---- the viewer's own extras: quest days, a golden page, a goal, a bookmark, favourites, the pinned quote
  await p.evaluate(async ({ B1 }) => {
    const { D, S, U, V } = window.A;
    const today = U.today();
    const questDays = {};
    [1, 2, 4, 5, 6, 8, 11].forEach((ago, i) => (questDays[U.addDays(today, -ago)] = { b: i % 3 === 0 ? 1 : 0 }));
    const gd = U.addDays(today, -12);
    await D.updateMe(() => ({ questDays, gold: { [B1 + '|w2']: U.addDays(today, -3), [B1 + '|w4']: U.addDays(today, -1) }, goalDaily: { auto: true, pages: 6, at: gd, hist: [{ d: U.addDays(today, -30), p: 5 }, { d: gd, p: 6 }] } }));
    await D.privUpdate((c) => Object.assign(c, { marks: { [B1]: { 12: { at: U.nowIso(), t: 'اقتراح سارة عن السطرين' }, 8: U.nowIso() } }, stars: { pn05: U.nowIso(), pn10: U.nowIso(), pn01: U.nowIso() } }));
    await D.set('meta/circle', Object.assign({}, V.clean(S.circle), { motto: 'كل يوم ورد، وكل شهر كتاب', pins: [{ nid: 'pn10', until: new Date(Date.now() + 6 * 864e5).toISOString(), by: S.me, at: U.nowIso() }] }));
  }, { B1 });
  // عمر is in the book right now; يوسف and هدى have put their phones down
  await OTHERS[1].page.evaluate((b) => window.A.D.presence({ b, p: 19 }), B1);
  for (const m of [OTHERS[2], OTHERS[3]]) {
    await m.page.waitForFunction(() => !window.A.D.outboxCount || !window.A.D.outboxCount(), null, { timeout: 5000 }).catch(() => {});
    await T(300);
    await m.ctx.close().catch(() => {});
    m.page = null;
  }
  return { p, B1, B2, B3, code, ctx };
}

/* The app opened again after all that (as on the next day): what celebrates itself once does it now, and is
   closed; the reader's once-a-day suggestions too; today's quests are picked from the circle as it is. */
async function consume(p, B1) {
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('.shell #screen > *', { timeout: 30000 }); // (it comes back on the screen it was on)
  await p.waitForFunction(() => ['members', 'books', 'prog', 'notes', 'shelf', 'pokes', 'priv', 'throws', 'heads', 'msgs'].every((k) => window.A.S.loaded[k]), null, { timeout: 20000 });
  await p.evaluate(async () => {
    const A = window.A;
    A.Goals.off = false;
    await A.Q._reset();
    A.V.go('home');
  });
  // let whatever wants to pop up do so (firsts wait 1.5 s, a new character 0.9 s, a scene 0.7 s, toasts)
  for (let i = 0; i < 3; i++) {
    await T(1800);
    await p.evaluate(() => window.A.V.celebrate());
    await settle(p, { maxWait: 15000 });
  }
  // the reader's own: «جرّب قعدة تركيز» and «اقلب الموبايل» come once a day; the size hint once (a tap puts it away)
  await p.evaluate((b) => window.A.R.open(b, { page: 17 }), B1);
  await p.waitForFunction(() => window.A.R.isOpen() && document.querySelector('.pg[data-p="17"] canvas'), null, { timeout: 30000 });
  for (let i = 0; i < 20; i++) {
    await T(500);
    const did = await p.evaluate(() => {
      const out = [];
      if (document.querySelector('#rd-szhint.in')) {
        document.querySelector('#rd-pages').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
        out.push('rd-szhint');
      }
      for (const [id, act] of [['rd-foffer', 'foffer-x'], ['rd-orient', 'orient-x']]) {
        const el = document.getElementById(id);
        const b = el && !el.hidden && el.querySelector(`[data-act="${act}"]`);
        if (b) {
          b.click();
          out.push(id);
        }
      }
      return out;
    });
    if (did.length) log('  reader: dismissed ' + did.join(', '));
  }
  await p.evaluate(() => window.A.R.close(true));
  await settle(p, { maxWait: 15000 });
  // one of today's three quests done (the people one), the reading one half-way
  const q = await p.evaluate(async () => {
    const { Q, V, D, S, U } = window.A;
    const x = Q.list()[1];
    if (x && !x.done && x.act) {
      if (x.act.cheer) await V.poke(x.act.cheer, 'cheer', { quiet: true });
      else if (x.act.note) {
        const n = S.notes.get(x.act.note);
        if (n.kind === 'q') await D.update(`notes/${n.id}`, { replies: { pq1: { by: S.me, text: 'بعد كل ورد أحسن، وإحنا لسه فاكرين التفاصيل.', at: U.nowIso() } } });
        else await D.update(`notes/${n.id}`, { likes: { [S.me]: U.nowIso() }, rx: { [S.me]: '❤️' } });
      }
    }
    await new Promise((r) => setTimeout(r, 800));
    return Q.list().map((y) => `${y.id}${y.done ? '✓' : ` ${y.have}/${y.need}`}`).join(', ');
  });
  log('quests: ' + q);
  await T(1500);
  await settle(p, { maxWait: 15000 });
}

/* «وقفت هنا» back before the reader pictures: setLang takes the saved place away so Today starts from the viewer's
   real page (today-r2-1), and the reader then showed no place line. Put it back the way it came before that change:
   the reader opened on page 17 and left (as consume does), so the line sits where it did in the older pictures. */
async function placeBack(p, B1) {
  await closeAll(p);
  await p.evaluate((b) => window.A.R.open(b, { page: 17 }), B1);
  await p.waitForFunction(() => window.A.R.isOpen() && document.querySelector('.pg[data-p="17"] canvas'), null, { timeout: 30000 });
  await T(1200);
  await p.evaluate(() => window.A.R.close(true));
  await settle(p, { maxWait: 15000 });
}

/* ------------------------------------------------------------------ first run (a new person, another circle) */
async function firstRun(browser, env, code) {
  const ctx = await H.newContext(browser, VP);
  await ctx.addInitScript(INIT);
  const p = H.attachErrors(await ctx.newPage());
  await p.goto(env.siteUrl, { waitUntil: 'load' });
  await p.waitForSelector('#auth-mail', { timeout: 15000 });
  await p.evaluate((l) => window.A.L.set(l), LANG);
  await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('#auth-mail', { timeout: 15000 });
  await view(p, 'first-signin', async () => {}, { keep: true });
  await p.fill('#auth-mail', `nour-${LANG}@polish.local`);
  await p.click('#auth-email button[type=submit]');
  await p.waitForSelector('#auth-otp', { timeout: 15000 });
  await view(p, 'first-code', async () => {}, { keep: true });
  await p.fill('#auth-otp', '123456');
  await p.click('#auth-code button[type=submit]');
  await H.settled(p);
  await p.waitForSelector('#cn-name');
  await view(p, 'first-circles', async () => {}, { keep: true });
  await p.fill('#cn-name', 'حلقة العيلة');
  await p.click('#circle-new button');
  await p.waitForSelector('#join-name', { timeout: 20000 });
  await view(p, 'first-join', async () => {}, { keep: true, pages: true, max: 2 });
  await p.evaluate(() => window.__ps.sc().scrollTo(0, 0));
  await p.fill('#join-name', 'نور');
  await p.click('.emo .emo-b[data-emo="🐧"]');
  await view(p, 'first-join-filled', () => p.evaluate(() => window.__ps.toTop(document.querySelector('#join-form'), 16)), { keep: true });
  await p.click('#join-form button[type=submit]');
  await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
  await T(1500);
  await view(p, 'first-today-empty', async () => {}, { keep: true, pages: true, max: 3 });
  for (const [name, route] of [['first-books-empty', 'books'], ['first-circle-empty', 'circle'], ['first-shelf-empty', 'shelf']]) await view(p, name, () => go(p, route));
  await ctx.close();
  // someone with an invite link to the lived-in circle
  const c2 = await H.newContext(browser, VP);
  await c2.addInitScript(INIT);
  const g = H.attachErrors(await c2.newPage());
  const url = env.siteUrl.replace(/\/?$/, '/') + '#join-' + code;
  await g.goto(url, { waitUntil: 'load' });
  await g.waitForSelector('#auth-mail', { timeout: 15000 });
  await g.evaluate((l) => window.A.L.set(l), LANG);
  await view(g, 'first-invite-signin', async () => {
    await g.goto(env.siteUrl, { waitUntil: 'load' });
    await g.goto(url, { waitUntil: 'load' });
    await g.reload({ waitUntil: 'load' });
    await g.waitForSelector('#auth-mail', { timeout: 15000 });
  }, { keep: true });
  await g.fill('#auth-mail', `guest-${LANG}@polish.local`);
  await g.click('#auth-email button[type=submit]');
  await g.waitForSelector('#auth-otp', { timeout: 15000 });
  await g.fill('#auth-otp', '123456');
  await g.click('#auth-code button[type=submit]');
  await g.waitForSelector('#join-name', { timeout: 20000 });
  await view(g, 'first-invite-join', async () => {}, { keep: true });
  await c2.close();
}

/* ------------------------------------------------------------------ the pictures */
async function shoot(p, S0) {
  const { B1, B2, B3 } = S0;
  const sara = OTHERS[0].uid;
  const book = (tab, extra) => go(p, 'book-' + B1, Object.assign({ tab }, extra || {}));
  const tabsUp = () => p.evaluate(() => window.__ps.toTop(document.querySelector('.bookpage .tabs')));

  // ---- اليوم
  log('today');
  await p.evaluate(() => window.A.U.store.set('raceTab', 'now'));
  await view(p, 'today-cheers', () => go(p, 'home'));
  await view(p, 'today-cheers-open', async () => {
    await go(p, 'home');
    if (await p.$('[data-act="pokes-open"]')) await click(p, '[data-act="pokes-open"]');
  });
  if (await p.$('.pokes.open')) await click(p, '[data-act="pokes-open"]');
  await p.evaluate(() => window.A.V.dismissAllPokes());
  await T(600);
  await view(p, 'today', () => go(p, 'home'), { pages: true, max: 5 });
  // a day off today, on this phone's screen only (G.isOff answers yes for today; nothing is written), at 390 and 360 wide
  const offOn = () => p.evaluate(() => {
    const G = window.A.G, t = window.A.U.today();
    if (!G.__isOff0) { G.__isOff0 = G.isOff; G.isOff = (d, ...r) => d === t || G.__isOff0(d, ...r); }
  });
  const offBack = () => p.evaluate(() => { const G = window.A.G; if (G.__isOff0) { G.isOff = G.__isOff0; delete G.__isOff0; } });
  await view(p, 'today-off', async () => { await offOn(); await go(p, 'home'); }, { sub: 'o' });
  await view(p, 'today-off-360', async () => {
    await offOn();
    await p.setViewportSize({ width: 360, height: 780 });
    await go(p, 'home');
    await T(500);
  }, { sub: 'p' });
  await offBack();
  await p.setViewportSize({ width: 390, height: 844 });
  await go(p, 'home');
  await T(400);
  await view(p, 'today-race-all', async () => {
    await go(p, 'home');
    await click(p, '[data-act="race-tab"][data-t="all"]');
    await p.evaluate(() => document.querySelector('.race').scrollIntoView({ block: 'center' }));
  });
  await view(p, 'today-race-all-open', async () => {
    if (await p.$('.race [data-act="race-mx-all"]')) await click(p, '.race [data-act="race-mx-all"]');
    await p.evaluate(() => document.querySelector('.race').scrollIntoView({ block: 'center' }));
  }, { keep: true, sub: 'b' });
  // the dots scrolled under the names: nothing of them may peek out beside the avatars
  await view(p, 'today-race-all-scrolled', async () => {
    await p.evaluate(() => { const w = document.querySelector('.race .rc-mx-wrap'); if (w) w.scrollLeft = (document.dir === 'rtl' ? -1 : 1) * 90; });
    await T(300);
  }, { keep: true, sub: 'b2' });
  if (await p.$('.race [data-act="race-mx-all"][aria-expanded="true"]')) await click(p, '.race [data-act="race-mx-all"]');
  await view(p, 'today-race-book', async () => {
    await click(p, '[data-act="race-tab"][data-t="book"]');
    await p.evaluate(() => document.querySelector('.race').scrollIntoView({ block: 'center' }));
  }, { keep: true });
  await p.evaluate(() => window.A.U.store.set('raceTab', 'now'));
  await view(p, 'today-race-more', async () => {
    await go(p, 'home');
    await click(p, '[data-act="race-tab"][data-t="now"]');
    await click(p, '.race [data-act="race-more"]');
    await p.evaluate(() => document.querySelector('.race').scrollIntoView({ block: 'center' }));
  });
  if (await p.$('.race [data-act="race-more"][aria-expanded="true"]')) await click(p, '.race [data-act="race-more"]');
  await view(p, 'quests', async () => {
    await go(p, 'home');
    await p.evaluate(() => window.A.V.actions.quests());
    await sheetUp(p);
  });
  await view(p, 'today-progress-sheet', async () => {
    await go(p, 'home');
    await click(p, '#hud [data-act="hud-sheet"]');
    await sheetUp(p);
  }, { sub: 'b' });
  await view(p, 'inbox', async () => {
    await click(p, '#hud [data-act="inbox"]');
    await sheetUp(p);
  });

  // ---- كتبنا and the book
  log('books');
  await view(p, 'books', () => go(p, 'books'), { pages: true, max: 3 });
  // the top row of «كتبنا» at other sizes, and a search typed in
  for (const [name, w, h, sub] of [['books-360', 360, 780, 'p'], ['books-412', 412, 915, 'q'], ['books-sideways', 844, 390, 'r'], ['books-wide', 1280, 800, 's']])
    await view(p, name, async () => {
      await p.setViewportSize({ width: w, height: h });
      await go(p, 'books');
      await T(500);
    }, { sub });
  await p.setViewportSize({ width: 390, height: 844 });
  await view(p, 'books-search', async () => {
    await go(p, 'books');
    await p.fill('#lib-q', 'ال');
    await T(500);
  }, { sub: 't' });
  await go(p, 'books', {});
  // book-r6-12: the book's pictures are there for every book screen (from «book» to «book-menu»), as in the app, where
  // the tab says «الصور ٨» on every tab: with them only around «book-pics» the tab row changed between the pictures.
  // Added through «＋ ضيف صورة» (sub-pictures: the numbers after stay) and taken away after «book-menu», so the news,
  // the reader and the rest look as before
  const BOOK_SCREENS = ['book', 'book-plan-calendar', 'book-plan-list', 'book-plan-chapters', 'book-portion-sheet', 'book-portion-sheet-2', 'book-talk', 'book-notes', 'book-progress', 'book-progress-done', 'book-pics', 'pics-place', 'book-menu'];
  const picIds = BOOK_SCREENS.some(selected) ? await addShotPics(p, B1).catch((e) => (log('  ✗ pictures not added: ' + String(e.message || e).split('\n')[0]), [])) : null;
  await view(p, 'book', () => book('plan'));
  await p.evaluate(() => window.A.U.store.set('planView', 'cal'));
  await view(p, 'book-plan-calendar', async () => {
    await book('plan');
    await tabsUp();
  }, { pages: true, max: 2 });
  await view(p, 'book-plan-list', async () => {
    // the list view is gone (owner, 2026-12-08): this shows the calendar's last weeks
    await p.waitForSelector('.wcal');
    await p.evaluate(() => window.__ps.toTop(document.querySelector('.wc-key') || document.querySelector('.wcal')));
  }, { keep: true, pages: true, max: 2 });
  await view(p, 'book-plan-chapters', async () => {
    await click(p, '.plan-views [data-v="ch"]');
    await p.waitForSelector('.wchs, .wch-empty');
    await p.evaluate(() => window.__ps.toTop(document.querySelector('.plan-views')));
  }, { keep: true, pages: true, max: 2 });
  await p.evaluate(() => window.A.U.store.set('planView', 'cal'));
  await view(p, 'book-portion-sheet', async () => {
    await book('plan');
    await click(p, '.wcal .wc-c.cur');
    await sheetUp(p);
  });
  await view(p, 'book-portion-sheet-2', () => p.evaluate(() => {
    const s = document.querySelector('.sheet-wrap.in .sheet');
    s.scrollTop = s.scrollHeight;
  }), { keep: true });
  await view(p, 'book-talk', async () => {
    await book('talk', { ch: 'gen' });
    await tabsUp();
  });
  await view(p, 'book-talk-portion', async () => {
    await book('talk', { ch: 'w4' });
    await tabsUp();
  }, { pages: true, max: 2 });
  await view(p, 'book-talk-menu', async () => {
    await book('talk', { ch: 'gen' });
    await tabsUp();
    await click(p, '.msg[data-mid="pm04"] [data-act="msg-menu"]');
    await sheetUp(p);
  });
  await view(p, 'book-notes', async () => {
    await book('notes');
    await tabsUp();
  }, { pages: true, max: 3 });
  // climb 53 R1: «التقدّم» is the «مين وصل فين» sheet the top card's bar opens; an old `tab: 'people'` opens it
  await view(p, 'book-progress', async () => {
    await book('plan');
    await click(p, '.bp-bar [data-act="book-who"]');
    await sheetUp(p);
  });
  // a finished book's sheet opens on «الأوراد كلها», its history
  await view(p, 'book-progress-done', async () => {
    await go(p, 'book-' + B2, { tab: 'people' });
    await sheetUp(p);
  });
  // the «الصور» tab with pictures across the chapters, and «الصورة دي عن إيه؟» open on one (the pictures: above «book»)
  if (['book-pics', 'pics-place'].some(selected)) {
    await view(p, 'book-pics', async () => {
      await book('pics');
      await tabsUp();
    }, { sub: 'b', pages: true, max: 2 });
    await view(p, 'pics-place', async () => {
      await book('pics');
      await p.evaluate((b) => {
        const P = window.A.Pics;
        const pic = P.of(b).find((x) => x.pl && x.pl.of && x.pl.of.ch) || P.of(b)[0];
        if (!pic) throw new Error('no picture');
        P.move(pic);
      }, B1);
      await sheetUp(p);
    }, { sub: 'c' });
  }
  await view(p, 'book-menu', async () => {
    await book('plan');
    await click(p, '.bp-actions [data-act="book-menu"]');
    await sheetUp(p);
  });
  if (picIds) {
    await closeAll(p);
    await p.evaluate((ids) => window.A.Pics.remove(ids.map((id) => window.A.Pics.get(id))), picIds).catch(() => {});
    await T(500);
  }
  await view(p, 'book-send-copy', async () => {
    await book('plan');
    await click(p, '.bp-actions [data-act="send-copy"]');
    await sheetUp(p);
  });
  await view(p, 'book-contents', async () => {
    await p.evaluate((b) => window.A.Hd.sheet(b), B1);
    await sheetUp(p);
  });
  await view(p, 'book-plan-form', async () => {
    await p.evaluate((b) => window.A.V.planWizard(b), B1);
    await p.waitForSelector('#pl-form', { timeout: 10000 });
    await sheetUp(p);
  }, { pages: false });
  await view(p, 'book-plan-form-2', () => p.evaluate(() => {
    const s = document.querySelector('.sheet-wrap.in .sheet');
    s.scrollTop = s.scrollHeight;
  }), { keep: true });
  await view(p, 'book-add', async () => {
    await go(p, 'books');
    await click(p, '[data-act="add-book"]');
    await sheetUp(p);
  });
  await view(p, 'book-add-form', async () => {
    await p.setInputFiles('#ab-file', PDF);
    await p.waitForSelector('#ab-form', { timeout: 30000 });
    await T(500);
  }, { keep: true });
  await view(p, 'book-edit', async () => {
    await p.evaluate((b) => window.A.V.editBook(b), B1);
    await sheetUp(p);
  });
  await view(p, 'book-finished', () => go(p, 'book-' + B2, { tab: 'plan' }), { pages: true, max: 2 });
  await view(p, 'book-no-plan', () => go(p, 'book-' + B3, { tab: 'plan' }), { pages: true, max: 2 });

  // ---- notes
  log('notes');
  const noteCard = (nid) => p.evaluate((id) => {
    const el = document.querySelector(`.ncard [data-act="open-note"][data-nid="${id}"]`);
    if (!el) throw new Error('note card not on screen: ' + id);
    el.closest('.ncard').scrollIntoView({ block: 'center' });
  }, nid);
  await view(p, 'note-sheet', async () => {
    await book('notes');
    await p.evaluate(() => window.A.V.openNote('pn04'));
    await sheetUp(p);
  });
  await view(p, 'note-sheet-long', async () => {
    await p.evaluate(() => window.A.V.openNote('pn07'));
    await sheetUp(p);
  }, { pages: false });
  await view(p, 'note-sheet-long-2', () => p.evaluate(() => {
    const s = document.querySelector('.sheet-wrap.in .sheet');
    s.scrollTop = s.scrollHeight;
  }), { keep: true });
  await view(p, 'note-edit', async () => {
    await p.evaluate(() => window.A.V.editNote(Object.assign({}, window.A.S.notes.get('pn12'))));
    await sheetUp(p);
  });
  await view(p, 'note-reactions', async () => {
    await book('notes');
    await tabsUp();
    await noteCard('pn11');
    await T(300);
    await p.evaluate(() => window.A.V.rxOpen(document.querySelector('.ncard .rxp[data-rx-id="pn11"]'), 'note', 'pn11'));
    await p.waitForSelector('#rx-gbar .rx-i .lot svg', { timeout: 8000 });
    await T(600);
  }, {
    each: async () => {
      // a re-draw doesn't close the bar; make sure it is still there
      if (!(await p.$('#rx-gbar'))) await p.evaluate(() => window.A.V.rxOpen(document.querySelector('.ncard .rxp[data-rx-id="pn11"]'), 'note', 'pn11'));
      await T(500);
    },
  });
  await view(p, 'note-who-reacted', async () => {
    await noteCard('pn12');
    await T(300);
    await p.evaluate(() => window.A.V.rxOpen(document.querySelector('.ncard .rxp[data-rx-id="pn12"]'), 'note', 'pn12'));
    await T(600);
  });
  await view(p, 'note-share-picture', async () => {
    await p.evaluate(() => window.A.V.storySheet(window.A.S.notes.get('pn10')));
    await sheetUp(p);
    await T(1500);
  });
  await view(p, 'note-share-picture-2', () => p.evaluate(() => {
    const s = document.querySelector('.sheet-wrap.in .sheet');
    const d = s.querySelector('details');
    if (d) d.open = true;
    s.scrollTop = s.scrollHeight;
  }), { keep: true });
  await view(p, 'note-pin-menu', async () => {
    await p.evaluate(() => window.A.V.pinMenu(window.A.S.notes.get('pn10')));
    await sheetUp(p);
  });
  await view(p, 'takeaway-write', async () => {
    await p.evaluate((b) => window.A.V.writeTake(b, 'w3'), B1);
    await sheetUp(p);
  });

  // ---- the reader
  log('reader');
  const rd = { reader: true, keep: true };
  const openReader = async (page) => {
    await p.evaluate(([b, pg]) => window.A.R.open(b, { page: pg }), [B1, page]);
    await p.waitForFunction((pg) => window.A.R.isOpen() && document.querySelector(`.pg[data-p="${pg}"] canvas`), page, { timeout: 30000 });
    await p.mouse.move(195, 24); // the mouse rests on the top bar: no mark lit up by a pointer left over it
    await T(1200);
  };
  // the body text's letter size on screen (CSS px), logged with each reader mode
  const textPx = (label) => p.evaluate(async () => {
    const R = window.A.R;
    const px = await R._textPx();
    const c = R.current();
    const el = c && document.querySelector(`.pg[data-p="${c.page}"]`);
    const tbx = R._tbx();
    return { px, w: el ? Math.round(el.getBoundingClientRect().width) : 0, z: Math.round(R._zoomNow() * 100), crop: R._crop(), em: tbx && tbx.em };
  }).then((m) => log(`  text, ${label}: ${m.px} px letters (page ${m.w} px wide, zoom ${m.z}%${m.crop ? ', page by page cut to the words' : ''}; letters ${m.em} of the page width)`));
  // how much of the screen the bars take (shown), and the blank between the top bar and the first line of words
  const barsShare = (label) => p.evaluate(async () => {
    const R = window.A.R;
    const H = window.innerHeight;
    const h = (sel) => { const e = document.querySelector(sel); const r = e && e.getBoundingClientRect(); return r && r.width && r.height ? r : null; };
    const top = h('#reader .rd-top'), bot = h('#reader .rd-bot');
    const land = document.querySelector('#reader .rd').classList.contains('land');
    const share = land ? 0 : ((top ? top.bottom : 0) + (bot ? H - bot.top : 0)) / H;
    // the first line of words below the top bar
    let gap = null;
    const below = top ? top.bottom : 0;
    for (const el of [...document.querySelectorAll('#reader .pg')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)) {
      const r = el.getBoundingClientRect();
      const lines = await R._lines(+el.dataset.p);
      const band = R._band(+el.dataset.p) || [0, 1]; // lines in the trimmed-off part don't show
      const l = (lines || []).filter((x) => x.t >= band[0] && x.b <= band[1]).map((x) => r.top + x.t * r.height).find((y) => y >= below);
      if (l != null) { gap = Math.round(l - below); break; }
    }
    return { top: top ? Math.round(top.height) : 0, bot: bot ? Math.round(bot.height) : 0, share: Math.round(share * 1000) / 10, gap, land };
  }).then((m) => log(`  bars, ${label}: top ${m.top} px + dock ${m.bot} px = ${m.share}% of the height${m.land ? ' (side rails)' : ''}; blank above the first line ${m.gap} px`));
  await placeBack(p, B1); // «وقفت هنا» on the reader pictures again (setLang took it away for Today)
  await closeAll(p);
  await view(p, 'reader', async () => {
    await p.evaluate(() => window.A.U.store.set('rdMoveTip', true)); // the move tip has its own pictures (reader-move-tip)
    await openReader(17);
    await textPx('scrolling');
    await barsShare('scrolling');
  }, rd);
  // the first time a book opens on a phone: one line pointing at «أأ», gone with any tap
  await view(p, 'reader-size-hint', async () => {
    await p.evaluate(() => window.A.R._sizeHint());
    await p.waitForSelector('#rd-szhint.in', { timeout: 8000 });
    await T(400);
  }, Object.assign({ sub: 'k' }, rd));
  await p.evaluate(() => document.querySelector('#rd-pages').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
  await T(400);
  // the first time a note's pin that can be moved stays in view (once per phone): a small tip beside it (notes-o-2)
  const moveTipShot = (name, sub) => view(p, name, async () => {
    await p.evaluate(() => {
      // a pin in view (sideways the one on page 17 is below the fold)
      const pin = document.querySelector('#reader .pg[data-p="17"] .pinb');
      const r = pin && pin.getBoundingClientRect();
      if (r && (r.top < 80 || r.bottom > innerHeight - 80)) pin.scrollIntoView({ block: 'center' });
    });
    await T(600);
    await p.evaluate(() => window.A.R._moveTip());
    await p.waitForSelector('#rd-mvtip.in', { timeout: 8000 });
    await T(400);
  }, Object.assign({ sub }, rd));
  const moveTipOff = async () => {
    await p.evaluate(() => document.querySelector('#rd-pages').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })));
    await T(400);
  };
  await moveTipShot('reader-move-tip', 'k2');
  await moveTipOff();
  // the dock's button: the marking tools and «حجم الكلام» as a second row
  await view(p, 'reader-dock-open', async () => {
    await click(p, '#reader .rd-dockb');
    await T(300);
    await barsShare('dock open');
  }, Object.assign({ sub: 'h' }, rd));
  await p.evaluate(() => window.A.R._dock(false));
  // upright, people's marks sit where they were made (no folded bubble to fan out); only held sideways do the marks
  // on one line fold into one bubble
  // a highlight while the finger drags: it sits on the line's words, not where the finger is
  await view(p, 'reader-hl-drag', async () => {
    await click(p, '#reader [data-tool="hl"]');
    await T(300);
    const r = await p.$eval('.pg[data-p="17"]', (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; });
    await p.mouse.move(r.l + r.w * 0.86, r.t + r.h * 0.296);
    await p.mouse.down();
    for (let i = 1; i <= 6; i++) await p.mouse.move(r.l + r.w * (0.86 - i * 0.07), r.t + r.h * (0.296 + i * 0.002));
    await T(200);
  }, Object.assign({ sub: 'c' }, rd));
  await p.mouse.up();
  await T(400);
  await closeAll(p, true);
  await p.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (/draft:nk:/.test(k)) localStorage.removeItem(k);
    const on = document.querySelector('#reader .tool.on');
    if (on) on.click();
  });
  // «صفحة نضيفة» from the eye: just the words
  await view(p, 'reader-clean-page', async () => {
    await p.evaluate(() => window.A.R.setMarks('none', true));
    await T(300);
  }, Object.assign({ sub: 'd' }, rd));
  await p.evaluate(() => window.A.R.setMarks('all', true));
  // «قلم» (ink.js): the pen on, with a highlighter band, an underline, a margin note in the nib and a pencil mark on
  // the page; then on night paper and sideways. The ink is taken off again after.
  const inkPen = (want) => p.evaluate((w) => {
    const rd2 = document.querySelector('#reader .rd');
    if (!rd2 || (rd2.dataset.mode === 'ink') === w) return;
    const b = document.createElement('button');
    b.dataset.act = 'tool';
    b.dataset.tool = 'ink';
    rd2.appendChild(b);
    b.click();
    b.remove();
  }, want);
  const inkPaper = (v) => p.evaluate((t) => {
    const b = document.createElement('button');
    b.dataset.act = 'theme';
    b.dataset.v = t;
    document.querySelector('#reader .rd').appendChild(b);
    b.click();
    b.remove();
  }, v);
  if (await p.evaluate(() => !!window.A.Ink)) {
    await p.evaluate(async () => {
      const { Ink, R } = window.A;
      const b = R.bookId();
      const ls = ((await R._lines(17)) || []).filter((l) => l.b - l.t > 0.008);
      const d = Ink._doc(17);
      if (d && d.s.length) Ink.apply(b, 17, { rm: d.s.map((it) => it.i), label: 'polish' });
      const ar = 1414;
      const add = [];
      const L1 = ls[Math.min(3, ls.length - 1)], L2 = ls[Math.min(6, ls.length - 1)];
      if (L1) add.push({ t: 'hl', c: 0, sn: 1, w: Math.round((L1.b - L1.t) * 10 * ar), p: [Math.round(L1.x0 * 1e4 + 1500), Math.round(((L1.t + L1.b) / 2) * 1e4), Math.round(L1.x1 * 1e4), Math.round(((L1.t + L1.b) / 2) * 1e4)] });
      if (L2) add.push({ t: 'pen', c: 'r', w: 28, sn: 1, p: [Math.round(L2.x0 * 1e4 + 3000), Math.round((L2.b + (L2.b - L2.t) * 0.12) * 1e4), Math.round(L2.x1 * 1e4 - 400), Math.round((L2.b + (L2.b - L2.t) * 0.12) * 1e4)] });
      const wave = [];
      for (let i = 0; i <= 16; i++) wave.push(1200 + i * 140, Math.round(5600 + Math.sin(i / 2) * 90));
      add.push({ t: 'pen', c: 'b', w: 64, tip: 'n', p: wave });
      const loop = [];
      for (let i = 0; i <= 20; i++) loop.push(Math.round(8200 + Math.cos((i / 20) * 6.3) * 700), Math.round(6400 + Math.sin((i / 20) * 6.3) * 300));
      add.push({ t: 'pen', c: 'y', w: 28, tip: 'c', p: loop });
      Ink.apply(b, 17, { add, label: 'polish' });
    });
    await view(p, 'reader-pen', async () => {
      await inkPen(true);
      await T(500);
    }, Object.assign({ sub: 'ink1' }, rd));
    await view(p, 'reader-pen-night', async () => {
      await inkPaper('night');
      await T(500);
    }, Object.assign({ sub: 'ink2' }, rd));
    await inkPaper('sepia');
    await view(p, 'reader-pen-sepia', async () => {
      await T(400);
    }, Object.assign({ sub: 'ink3' }, rd));
    await inkPaper('day');
    await view(p, 'reader-pen-done', async () => {
      await inkPen(false);
      await T(900);
    }, Object.assign({ sub: 'ink4' }, rd));
    // looking around («بتتصفّح»), then the pen on with its first tip: the bar folds while the pen is on (notes32)
    const front0 = await p.evaluate(() => window.A.R._state().front);
    await view(p, 'reader-pen-browsing', async () => {
      await p.evaluate((f) => window.A.R.goTo(f > 7 ? f - 6 : f + 6), front0);
      await p.waitForFunction(() => window.A.R._state().browsing, null, { timeout: 8000 }).catch(() => {});
      await T(600);
      await inkPen(true);
      await T(400);
      await p.evaluate(() => window.A.InkUI && window.A.InkUI.tip('fingers', true));
      await T(400);
    }, Object.assign({ sub: 'ink6' }, rd));
    await inkPen(false);
    await p.evaluate((f) => window.A.R.goTo(f), front0);
    await T(800);
    await view(p, 'reader-pen-sideways', async () => {
      await p.setViewportSize({ width: 844, height: 390 });
      await T(1500);
      await p.evaluate(() => window.A.R.goToY(17, 0.3));
      await inkPen(true);
      await T(600);
    }, Object.assign({ sub: 'ink5' }, rd));
    await inkPen(false);
    await p.setViewportSize({ width: 390, height: 844 });
    await T(800);
    await p.evaluate(() => {
      const { Ink, R } = window.A;
      const d = Ink._doc(17);
      if (d && d.s.length) Ink.apply(R.bookId(), 17, { rm: d.s.map((it) => it.i), label: 'polish' });
      Ink.flush();
    });
    await T(400);
  }
  await view(p, 'reader-tool-highlight', async () => {
    await click(p, '#reader [data-tool="hl"]');
    await T(400);
  }, rd);
  await view(p, 'reader-tool-note', async () => {
    await click(p, '#reader [data-tool="pin"]');
    await T(400);
  }, rd);
  await view(p, 'reader-compose', async () => {
    const box = await p.$eval('.pg[data-p="17"]', (e) => {
      const r = e.getBoundingClientRect();
      return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.42 }; // inside the part of the page that shows
    });
    await p.mouse.click(box.x, box.y);
    await p.waitForSelector('#nk-text', { timeout: 8000 });
    await sheetUp(p);
    await p.fill('#nk-text', 'الفقرة دي لازم نتكلم عنها في النقاش');
    await p.evaluate(() => document.activeElement && document.activeElement.blur());
  }, rd);
  await closeAll(p, true);
  await p.evaluate(() => {
    for (const k of Object.keys(localStorage)) if (/draft:nk:/.test(k)) localStorage.removeItem(k);
    const on = document.querySelector('#reader .tool.on');
    if (on) on.click();
  });
  await view(p, 'reader-line-reaction', async () => {
    const box = await p.$eval('.pg[data-p="17"]', (e) => {
      const r = e.getBoundingClientRect();
      return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.335 }; // a line with no highlight on it
    });
    await p.mouse.move(box.x, box.y);
    await p.mouse.down();
    await T(750);
    await p.mouse.up();
    await p.waitForSelector('#rx-bar .rx-i .lot svg', { timeout: 8000 });
    await T(700);
  }, rd);
  await p.evaluate(() => window.A.R._rxClose && window.A.R._rxClose());
  await view(p, 'reader-note-open', async () => {
    await p.evaluate(() => window.A.V.openNote('pn13'));
    await sheetUp(p);
  }, rd);
  await closeAll(p, true);
  await view(p, 'reader-panel-notes', async () => {
    await click(p, '#reader [data-act="panel"]');
    await p.waitForSelector('#rd-panel:not([hidden])');
    await click(p, '#rd-panel [data-act="ptab"][data-tab="notes"]');
    await T(400);
  }, rd);
  await view(p, 'reader-panel-contents', async () => {
    await click(p, '#rd-panel [data-act="ptab"][data-tab="toc"]');
    await T(500);
  }, rd);
  await view(p, 'reader-panel-bookmarks', async () => {
    await click(p, '#rd-panel [data-act="ptab"][data-tab="bm"]');
    await T(400);
  }, rd);
  await p.evaluate(() => {
    document.querySelector('#rd-panel [data-act="ptab"][data-tab="notes"]').click();
    document.querySelector('#rd-panel [data-act="panel"]').click();
  });
  await view(p, 'reader-menu', async () => {
    await click(p, '#reader .rd-top [data-act="more"]');
    await sheetUp(p);
  }, rd);
  await closeAll(p, true);
  await view(p, 'reader-show-on-pages', async () => {
    await click(p, '#rd-eye');
    await p.waitForSelector('#rd-mk:not([hidden])');
    await T(400);
  }, rd);
  await p.evaluate(() => {
    const x = document.querySelector('#rd-mk [data-act="mk-close"]');
    if (x) x.click();
    else document.querySelector('#rd-eye').click();
  });
  await view(p, 'reader-sepia', async () => {
    await p.evaluate(() => window.A.R._theme('sepia'));
    await T(500);
  }, rd);
  await view(p, 'reader-night', async () => {
    await p.evaluate(() => window.A.R._theme('night'));
    await T(500);
  }, rd);
  await p.evaluate(() => { window.A.R._theme('day'); window.A.U.store.del('rdThemeSet'); });
  await view(p, 'reader-focus-sheet', async () => {
    await p.evaluate(() => window.A.R.focusOpen());
    await sheetUp(p);
  }, rd);
  await closeAll(p, true);
  await view(p, 'reader-bars-hidden', async () => {
    const box = await p.$eval('#rd-scroll', (e) => {
      const r = e.getBoundingClientRect();
      return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.86 };
    });
    await p.mouse.click(box.x, box.y);
    await T(700);
  }, rd);
  await closeAll(p);
  // page by page, with the book look (a setting of this phone), then back to scrolling
  await view(p, 'reader-page-by-page', async () => {
    await p.evaluate((b) => {
      const U = window.A.U;
      U.store.del('zoom:' + b); // the zoom kept for the book would reopen it in free scrolling
      U.store.set('readerPrefs', Object.assign({ zoom: 1, theme: 'day' }, U.store.get('readerPrefs', {}), { paged: true, zoom: 0.3 })); // the whole page (a zoom past it reopens in free scrolling)
    }, B1);
    await openReader(17);
    await textPx('page by page');
  }, rd);
  // «حجم الكلام» in the dock: the page's look in one tap
  await view(p, 'reader-look-sheet', async () => {
    await click(p, '#reader [data-act="look"]');
    await sheetUp(p);
  }, Object.assign({ sub: 'b' }, rd));
  await closeAll(p, true);
  // sideways (page by page upright): scrolling with the words at the screen's width, bigger than upright
  await view(p, 'reader-sideways', async () => {
    await p.setViewportSize({ width: 844, height: 390 });
    await T(1500);
    await textPx('sideways');
    await barsShare('sideways');
  }, Object.assign({ sub: 'c' }, rd));
  await moveTipShot('reader-sideways-move-tip', 'c2');
  await moveTipOff();
  // sideways the size button is in the top rail: «حجم الكلام», with «تمرير / صفحة صفحة / صفحتين» as everywhere
  await view(p, 'reader-sideways-size', async () => {
    await click(p, '#reader .rd-lookt');
    await sheetUp(p);
  }, Object.assign({ sub: 'j' }, rd));
  await closeAll(p, true);
  // page by page sideways (⋯ or «حجم الكلام»: «صفحة صفحة»)
  await view(p, 'reader-sideways-book', async () => {
    await p.evaluate(() => window.A.R._paged(true));
    await T(1500);
    await textPx('sideways, book look');
  }, Object.assign({ sub: 'i' }, rd));
  await p.evaluate(() => { window.A.R._paged(false); window.A.U.store.del('rdLandBook'); });
  // laptop and tablet sizes, for the wide-screen review (the reader as it is there today)
  for (const [name, w, h, sub] of [['reader-laptop', 1440, 900, 'w1'], ['reader-laptop-small', 1280, 720, 'w2'], ['reader-tablet', 820, 1180, 'w3'], ['reader-tablet-sideways', 1180, 820, 'w4']]) {
    await view(p, name, async () => {
      await p.setViewportSize({ width: w, height: h });
      await T(1500);
      await textPx(name);
      await barsShare(name);
    }, Object.assign({ sub }, rd));
  }
  // the same sizes scrolling: «كبّر الكلام» (letters about a phone's), then «الصفحة كلها» and the «حجم الكلام» sheet
  const wasPaged = await p.evaluate(() => !!window.A.U.store.get('readerPrefs', {}).paged);
  await p.evaluate(() => window.A.R._paged(false));
  for (const [name, w, h, sub] of [['reader-laptop-scroll', 1440, 900, 'w1s'], ['reader-laptop-small-scroll', 1280, 720, 'w2s'], ['reader-tablet-scroll', 820, 1180, 'w3s'], ['reader-tablet-sideways-scroll', 1180, 820, 'w4s']]) {
    await view(p, name, async () => {
      await p.setViewportSize({ width: w, height: h });
      await T(1500);
      if (await p.$('#rd-wfit:not([hidden]) [data-v="text"]:not(.on)')) await click(p, '#rd-wfit [data-v="text"]');
      await T(600);
      await textPx(name);
    }, Object.assign({ sub }, rd));
  }
  await view(p, 'reader-laptop-small-wholepage', async () => {
    await p.setViewportSize({ width: 1280, height: 720 });
    await T(1200);
    await click(p, '#rd-wfit [data-v="page"]');
    await T(900);
    await textPx('laptop small, whole page');
  }, Object.assign({ sub: 'w2p' }, rd));
  await view(p, 'reader-laptop-small-size', async () => {
    await p.evaluate(() => [...document.querySelectorAll('#reader .rd-lookb, #reader .rd-lookt')].find((b) => b.offsetWidth).click());
    await sheetUp(p);
  }, Object.assign({ sub: 'w2z' }, rd));
  await closeAll(p, true);
  await p.evaluate(() => document.querySelector('#rd-wfit [data-v="text"]') && document.querySelector('#rd-wfit [data-v="text"]').click());
  await T(600);
  if (wasPaged) await p.evaluate(() => window.A.R._paged(true));
  await view(p, 'reader-laptop-book', async () => {
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.evaluate(() => window.A.R._paged(true));
    await T(1500);
    await textPx('laptop, page by page');
  }, Object.assign({ sub: 'w5' }, rd));
  // with a mouse: the arrows beside the page (above), a right-click on a line, the keyboard's card («?»)
  await view(p, 'reader-laptop-rightclick', async () => {
    const at = await p.evaluate(async () => {
      const pg = window.A.R.current().page;
      const lines = (await window.A.R._lines(pg)) || [];
      const r = document.querySelector(`.pg[data-p="${pg}"]`).getBoundingClientRect();
      const l = lines[Math.floor(lines.length * 0.35)];
      return l ? [r.left + ((l.x0 + l.x1) / 2) * r.width, r.top + ((l.t + l.b) / 2) * r.height] : [r.left + r.width / 2, r.top + r.height * 0.4];
    });
    await p.mouse.click(at[0], at[1], { button: 'right' });
    await p.waitForSelector('#rx-bar.ctx', { timeout: 5000 });
    await T(900);
  }, Object.assign({ sub: 'wk1' }, rd));
  await p.keyboard.press('Escape');
  await T(300);
  await view(p, 'reader-laptop-keys', async () => {
    await p.keyboard.press('Shift+Slash');
    await p.waitForSelector('.sheet.rd-keys', { timeout: 5000 });
    await T(700);
  }, Object.assign({ sub: 'wk2' }, rd));
  await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
  await T(300);
  await view(p, 'reader-laptop-dock', async () => {
    if (await p.isVisible('#reader .rd-dockb')) await click(p, '#reader .rd-dockb'); // (wide: the tools are in the top bar)
    await T(600);
  }, Object.assign({ sub: 'w6' }, rd));
  await p.evaluate(() => window.A.R._dock(false));
  // the pen on from a quick highlighter in the top bar: the strip's dot, «كمان» and «تم» beside the quick tools
  await view(p, 'reader-laptop-pen', async () => {
    if (await p.isVisible('#rd-qt .qt-p[data-qk="hl"].cur')) await click(p, '#rd-qt .qt-p[data-qk="hl"].cur');
    else await p.evaluate(() => window.A.R._dock(true)), await click(p, '#reader .rd-tools [data-tool="ink"]');
    await p.waitForSelector('#rd-ink:not([hidden])');
    await T(900);
  }, Object.assign({ sub: 'w6p' }, rd));
  if (await p.isVisible('#rd-ink [data-ink="done"]')) await click(p, '#rd-ink [data-ink="done"]');
  await p.evaluate(() => window.A.R._dock(false));
  await view(p, 'reader-laptop-notes', async () => {
    await p.evaluate(() => window.A.R._paged(false));
    await T(800);
    await click(p, '#reader [data-act="panel"]');
    await p.waitForSelector('#rd-panel:not([hidden])');
    await click(p, '#rd-panel [data-act="ptab"][data-tab="notes"]');
    await T(500);
  }, Object.assign({ sub: 'w7' }, rd));
  // the panel beside the page on a tablet held sideways (1100–1280: it stays open) and at 1024 (beside, not kept)
  for (const [name, w, h, sub] of [['reader-tablet-sideways-notes', 1180, 820, 'w8'], ['reader-laptop-mid-notes', 1024, 768, 'w9']]) {
    await view(p, name, async () => {
      await p.setViewportSize({ width: w, height: h });
      await T(800);
      if (await p.$('#rd-panel[hidden]')) await click(p, '#reader [data-act="panel"]');
      await p.waitForSelector('#rd-panel:not([hidden])');
      await click(p, '#rd-panel [data-act="ptab"][data-tab="notes"]');
      await T(800);
    }, Object.assign({ sub }, rd));
  }
  await p.evaluate(() => { window.A.R._paged(false); window.A.U.store.del('rdPanelPin'); });
  await T(300);
  // the bars on tablets and laptops, the pen off and on (round 32 «wide-bars»: «تم» and the page box always on the
  // screen, the ٪ pill with its menu, 3+3 quick pens at 1280/1440, the dock grouped in the middle, no slider upright)
  for (const [w, h] of [[1024, 768], [1180, 820], [820, 1180], [768, 1024], [1280, 800], [1440, 900]]) {
    const name = `reader-wide-${w}x${h}`;
    if (ONLY && !selected(name) && !selected(name + '-pen') && !selected(name + '-zoom')) continue;
    await view(p, name, async () => {
      const pn = await p.$('#rd-panel:not([hidden])');
      if (pn) await click(p, '#reader .rd-top [data-act="panel"]');
      await p.setViewportSize({ width: w, height: h });
      await T(1200);
    }, Object.assign({ sub: `wb${w}` }, rd));
    await view(p, name + '-pen', async () => {
      if (await p.isVisible('#rd-qt .qt-p[data-qk="hl"].cur')) await click(p, '#rd-qt .qt-p[data-qk="hl"].cur');
      else await p.evaluate(() => window.A.R._dock(true)), await click(p, '#reader .rd-tools [data-tool="ink"]');
      await p.waitForSelector('#rd-ink:not([hidden])');
      await T(900);
    }, Object.assign({ sub: `wb${w}p` }, rd));
    if (await p.isVisible('#rd-ink [data-ink="done"]')) await click(p, '#rd-ink [data-ink="done"]');
    await p.evaluate(() => window.A.R._dock(false));
    if ([1440, 820].includes(w)) {
      await view(p, name + '-zoom', async () => {
        await click(p, '#reader #rd-zoom');
        await p.waitForSelector('#rd-zm:not([hidden])', { timeout: 5000 });
        await T(400);
      }, Object.assign({ sub: `wb${w}z` }, rd));
      await p.keyboard.press('Escape');
      await T(300);
    }
  }
  // «صفحتين»: both pages whole (laptops, a tablet and a phone sideways), the cover alone, night paper, the panel
  // beside it, the «حجم الكلام» tiles, an English book; the clock stops so none of these pages count
  if (!ONLY || ['laptop', 'laptop-small', 'tablet-sideways', 'sideways', 'cover', 'night', 'panel', 'look', 'sideways-look', 'english', 'english-sideways', 'upright', 'upright-both', 'upright-look', 'laptop-zoomed', 'english-upright', 'pill', 'wtext', 'panel-both', 'flipped', 'english-pill', 'english-wtext'].some((x) => selected('reader-spread-' + x))) {
    await p.evaluate(() => window.A.R._focusSpeed(0.0005));
    const panelOff = () => p.evaluate(() => {
      const pn = document.querySelector('#rd-panel');
      if (pn && !pn.hidden) document.querySelector('#reader .rd-top [data-act="panel"]').click();
      window.A.U.store.del('rdPanelPin');
    });
    const spread = async (w, h, pg) => {
      await p.setViewportSize({ width: w, height: h });
      await T(700);
      await panelOff();
      if (pg) await p.evaluate((x) => window.A.R.goTo(x), pg);
      await p.evaluate(() => window.A.R._way('spread'));
      await p.mouse.move(w / 2, 20);
      await T(1500);
    };
    for (const [name, w, h, sub] of [['reader-spread-laptop', 1440, 900, 'sp1'], ['reader-spread-laptop-small', 1280, 720, 'sp2'], ['reader-spread-tablet-sideways', 1180, 820, 'sp3'], ['reader-spread-sideways', 844, 390, 'sp4']]) {
      await view(p, name, async () => {
        await spread(w, h, 16);
        await textPx(name);
      }, Object.assign({ sub }, rd));
    }
    await view(p, 'reader-spread-cover', async () => {
      await spread(1440, 900, 1);
    }, Object.assign({ sub: 'sp5' }, rd));
    await view(p, 'reader-spread-night', async () => {
      await spread(1440, 900, 16);
      await p.evaluate(() => window.A.R._theme('night'));
      await T(600);
    }, Object.assign({ sub: 'sp6' }, rd));
    await p.evaluate(() => window.A.R._theme('day'));
    await view(p, 'reader-spread-panel', async () => {
      await spread(1440, 900, 16);
      await click(p, '#reader .rd-top [data-act="panel"]');
      await p.waitForSelector('#rd-panel:not([hidden])');
      await click(p, '#rd-panel [data-act="ptab"][data-tab="notes"]');
      await T(900);
    }, Object.assign({ sub: 'sp7' }, rd));
    await panelOff();
    await view(p, 'reader-spread-look', async () => {
      await spread(1440, 900);
      await p.evaluate(() => [...document.querySelectorAll('#reader .rd-lookb, #reader .rd-lookt')].find((b) => b.offsetWidth).click());
      await sheetUp(p);
    }, Object.assign({ sub: 'sp8' }, rd));
    await closeAll(p, true);
    await view(p, 'reader-spread-sideways-look', async () => {
      await spread(844, 390);
      await p.evaluate(() => [...document.querySelectorAll('#reader .rd-lookb, #reader .rd-lookt')].find((b) => b.offsetWidth).click());
      await sheetUp(p);
    }, Object.assign({ sub: 'sp9' }, rd));
    await closeAll(p, true);
    // package 2: a phone held upright (home: one page's words across, the map in the dock; then both pages whole),
    // its «حجم الكلام» sheet, and a laptop zoomed in (rows)
    await view(p, 'reader-spread-upright', async () => {
      await p.evaluate(() => window.A.U.store.set('rdSpTip', true));
      await spread(390, 844, 16);
      await p.evaluate(() => window.A.R.goTo(16));
      await T(1200);
    }, Object.assign({ sub: 'spc' }, rd));
    await view(p, 'reader-spread-upright-both', async () => {
      await spread(390, 844, 16);
      await p.evaluate(() => document.querySelector('#reader .rd-map') && document.querySelector('#reader .rd-map').click());
      await T(1200);
    }, Object.assign({ sub: 'spd' }, rd));
    await view(p, 'reader-spread-upright-look', async () => {
      await spread(390, 844, 16);
      await p.evaluate(() => [...document.querySelectorAll('#reader .rd-lookb, #reader .rd-lookt')].find((b) => b.offsetWidth).click());
      await sheetUp(p);
    }, Object.assign({ sub: 'spe' }, rd));
    await closeAll(p, true);
    await view(p, 'reader-spread-laptop-zoomed', async () => {
      await spread(1440, 900, 16);
      await p.evaluate(() => window.A.R._zoom(window.A.R._fitZ() * 2.2));
      await p.evaluate(() => window.A.R.goTo(16));
      await p.mouse.move(720, 20);
      await T(1500);
    }, Object.assign({ sub: 'spf' }, rd));
    await p.evaluate(() => window.A.R._zoom(window.A.R._fitZ()));
    // package 3: the facing-page pill upright, «كبّر الكلام» on a laptop (the top bar's segment), the panel listing
    // both pages (the facing one being read), the pairing shifted from ⋯
    const facePill = async (pg) => {
      await p.evaluate(() => { window.A.U.store.set('rdSpTip', true); window.A.U.store.set('rdSpPull', true); });
      await spread(390, 844, pg);
      await p.evaluate((x) => { window.A.R._uncount(x + 1); window.A.R.goTo(x); }, pg);
      await T(1200);
      await p.evaluate(() => window.A.R._tick(6)); // a page that fits the screen: the pill after a few seconds on it
      await T(500);
    };
    await view(p, 'reader-spread-pill', () => facePill(36), Object.assign({ sub: 'sph' }, rd));
    const wtext = async () => {
      await spread(1440, 900, 16);
      await p.evaluate(() => window.A.R._zoom(window.A.R._fitZ()));
      await T(500);
      await p.waitForSelector('#rd-wfit:not([hidden]) [data-v="text"]', { timeout: 8000 });
      await click(p, '#rd-wfit [data-v="text"]');
      await p.mouse.move(720, 20);
      await T(1500);
    };
    await view(p, 'reader-spread-wtext', wtext, Object.assign({ sub: 'spi' }, rd));
    await p.evaluate(() => document.querySelector('#rd-wfit [data-v="page"]') && document.querySelector('#rd-wfit [data-v="page"]').click());
    await T(500);
    await view(p, 'reader-spread-panel-both', async () => {
      await spread(1440, 900, 16);
      await p.evaluate(() => window.A.R._zoom(window.A.R._fitZ()));
      await click(p, '#reader .rd-top [data-act="panel"]');
      await p.waitForSelector('#rd-panel:not([hidden])');
      await click(p, '#rd-panel [data-act="ptab"][data-tab="notes"]');
      await p.evaluate(() => window.A.R.goTo(17));
      await p.mouse.move(720, 20);
      await T(1200);
    }, Object.assign({ sub: 'spj' }, rd));
    await panelOff();
    const flipPairs = async () => {
      await p.evaluate(() => document.querySelector('#reader .rd-top [data-act="more"]').click());
      await sheetUp(p);
      await p.evaluate(() => [...document.querySelectorAll('.sheet .mi')].find((b) => /بدّل|Shift/.test(b.textContent)).click());
      await T(900);
    };
    await view(p, 'reader-spread-flipped', async () => {
      await spread(1440, 900, 16);
      await p.evaluate(() => window.A.R._zoom(window.A.R._fitZ()));
      await flipPairs();
      await p.evaluate(() => window.A.R.goTo(3));
      await p.mouse.move(720, 20);
      await T(1500);
    }, Object.assign({ sub: 'spk' }, rd));
    if (await p.evaluate(() => window.A.R._spread() && window.A.R._spread().shift)) await flipPairs();
    await closeAll(p, true);
    // an English book (left to right): opened on this phone only, nothing in the circle changes
    await p.evaluate(async (b64) => {
      const { S, U } = window.A;
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      await U.cache.put('lb:my-english', bin.buffer);
      await U.cache.put('a:english', bin.buffer); // page by page paints before the local copy is looked up (it asks the part)
      S.myBooks.set('my-english', { id: 'my-english', title: 'A Small English Book', author: 'Test', lang: 'en', pages: 12, parts: [{ id: 'english', from: 1, to: 12 }] });
    }, fs.readFileSync(path.join(H.FIXTURES, 'english-12.pdf')).toString('base64'));
    await view(p, 'reader-spread-english', async () => {
      await p.setViewportSize({ width: 1440, height: 900 });
      await p.evaluate(() => window.A.R.open('my-english', { page: 4 }));
      await p.waitForFunction(() => window.A.R.isOpen() && document.querySelector('.pg[data-p="4"] canvas'), null, { timeout: 30000 });
      await p.evaluate(() => window.A.R._way('spread'));
      await p.mouse.move(720, 20);
      await T(1500);
    }, Object.assign({ sub: 'spa' }, rd));
    await view(p, 'reader-spread-english-sideways', async () => {
      await p.setViewportSize({ width: 844, height: 390 });
      await T(700);
      await p.evaluate(() => window.A.R._way('spread'));
      await T(1500);
    }, Object.assign({ sub: 'spb' }, rd));
    await view(p, 'reader-spread-english-upright', async () => {
      await p.setViewportSize({ width: 390, height: 844 });
      await T(700);
      await p.evaluate(() => window.A.R._way('spread'));
      await T(1200);
      await p.evaluate(() => window.A.R.goTo(4));
      await T(1200);
    }, Object.assign({ sub: 'spg' }, rd));
    await view(p, 'reader-spread-english-pill', async () => {
      await p.evaluate(() => { window.A.U.store.set('rdSpTip', true); window.A.U.store.set('rdSpPull', true); window.A.R._uncount(5); window.A.R.goTo(4); });
      await T(1200);
      await p.evaluate(() => window.A.R._tick(6));
      await T(500);
    }, Object.assign({ sub: 'spl' }, rd));
    await view(p, 'reader-spread-english-wtext', async () => {
      await p.setViewportSize({ width: 1440, height: 900 });
      await T(900);
      await p.evaluate(() => window.A.R._zoom(window.A.R._fitZ()));
      await T(500);
      await p.waitForSelector('#rd-wfit:not([hidden]) [data-v="text"]', { timeout: 8000 });
      await click(p, '#rd-wfit [data-v="text"]');
      await p.mouse.move(720, 20);
      await T(1500);
    }, Object.assign({ sub: 'spm' }, rd));
    await p.evaluate(() => document.querySelector('#rd-wfit [data-v="page"]') && document.querySelector('#rd-wfit [data-v="page"]').click());
    await T(400);
    await closeAll(p);
    await p.evaluate(() => {
      const { S, U, R } = window.A;
      S.myBooks.delete('my-english');
      U.store.del('rdWay');
      U.store.set('rdLandBook', false);
      R._focusSpeed(1);
    });
    await p.setViewportSize({ width: 1440, height: 900 });
    await openReader(17);
    await p.evaluate(() => window.A.R._paged(false));
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await T(800);
  await closeAll(p);
  await p.evaluate((b) => {
    const U = window.A.U;
    U.store.set('readerPrefs', Object.assign({}, U.store.get('readerPrefs', {}), { paged: false, zoom: 1, theme: 'day' }));
    U.store.del('zoom:' + b);
    U.store.del('rdThemeSet');
  }, B1);
  // for comparison: a third bigger than «على قد الكلام» (أ+ twice), the line's start in view — the line no longer fits
  await view(p, 'reader-bigger-pan', async () => {
    await openReader(17);
    await p.evaluate(() => {
      const R = window.A.R;
      R._zoom(R._zoomNow() * 1.32);
      const sc = document.querySelector('#rd-scroll');
      sc.scrollLeft = sc.scrollWidth; // the start of an Arabic line: its right end
    });
    await T(1200);
    await textPx('a third bigger, panning');
  }, Object.assign({ sub: 'g' }, rd));
  await closeAll(p);
  await p.evaluate((b) => window.A.U.store.del('zoom:' + b), B1);
  // a printed-style book whose margins mirror (wide on the spine side): odd and even pages have their words in
  // different places. Opened as a book on this phone only (no upload, nothing in the circle changes).
  if (!ONLY || ['reader-mirror', 'reader-mirror-paged-odd', 'reader-mirror-paged-even'].some(selected)) {
    const mpdf = path.join(require('os').tmpdir(), 'naqra-mirror-book.pdf');
    await require('./mocks/mirror-book').make(p.context().browser(), mpdf);
    await p.evaluate(async (b64) => {
      const { S, U } = window.A;
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      await U.cache.put('lb:my-mirror', bin.buffer);
      S.myBooks.set('my-mirror', { id: 'my-mirror', title: 'مفتاح المكتبة', author: 'كتاب تجربة', lang: 'ar', pages: 8, size: [419.53, 595.28], parts: [{ id: 'mirror', from: 1, to: 8 }] });
    }, fs.readFileSync(mpdf).toString('base64'));
    const openMirror = async (pg, paged) => {
      await p.evaluate(([pg, paged]) => {
        const { U, R } = window.A;
        U.store.del('zoom:my-mirror');
        U.store.del('tb2:my-mirror');
        U.store.set('readerPrefs', Object.assign({}, U.store.get('readerPrefs', {}), { paged, zoom: 1 }));
        return R.open('my-mirror', { page: pg });
      }, [pg, paged]);
      await p.waitForFunction((pg) => window.A.R.isOpen() && document.querySelector(`.pg[data-p="${pg}"] canvas`), pg, { timeout: 30000 });
      await T(1200);
    };
    // the mirrored book counts no pages (the screens after this stay the same)
    const forget = () => p.evaluate(() => { for (let i = 1; i <= 8; i++) window.A.R._uncount(i); });
    // scrolling, the foot of an odd page over the top of an even one: the words stay one under the other
    await view(p, 'reader-mirror', async () => {
      await openMirror(3, false);
      await textPx('mirrored book, scrolling');
      await p.evaluate(() => {
        const R = window.A.R;
        R.goTo(4, false);
        document.querySelector('#rd-scroll').scrollTop -= 330;
      });
      await T(1200);
    }, Object.assign({ sub: 'd' }, rd));
    await forget();
    await closeAll(p);
    await view(p, 'reader-mirror-paged-odd', async () => {
      await openMirror(3, true);
      await textPx('mirrored book, page by page');
    }, Object.assign({ sub: 'e' }, rd));
    await view(p, 'reader-mirror-paged-even', async () => {
      await p.evaluate(() => window.A.R.goTo(4, false));
      await T(1200);
    }, Object.assign({ sub: 'f' }, rd));
    await forget();
    await closeAll(p);
    await p.evaluate(() => {
      const { S, U } = window.A;
      S.myBooks.delete('my-mirror');
      U.store.set('readerPrefs', Object.assign({}, U.store.get('readerPrefs', {}), { paged: false, zoom: 1, theme: 'day' }));
    });
  }
  // a second test book (the contents test's, 120 pages), opened for the first time: the size it starts at
  if (!ONLY || ONLY.test('reader-outline')) {
    await p.evaluate(async (b64) => {
      const { S, U } = window.A;
      const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      await U.cache.put('lb:my-outline', bin.buffer);
      S.myBooks.set('my-outline', { id: 'my-outline', title: 'كتاب بفهرس', author: 'كتاب تجربة', lang: 'ar', pages: 120, size: [419.528, 595.276], parts: [{ id: 'outline', from: 1, to: 120 }] });
      U.store.del('zoom:my-outline');
      U.store.del('tb2:my-outline');
      U.store.set('readerPrefs', Object.assign({}, U.store.get('readerPrefs', {}), { paged: false, zoom: 1 }));
      return window.A.R.open('my-outline', { page: 5 });
    }, fs.readFileSync(path.join(H.FIXTURES, 'outline-120.pdf')).toString('base64'));
    await p.waitForFunction(() => window.A.R.isOpen() && document.querySelector('.pg[data-p="5"] canvas'), null, { timeout: 30000 });
    await T(1200);
    await view(p, 'reader-outline', () => textPx('outline-120, scrolling'), Object.assign({ sub: 'l' }, rd));
    await p.evaluate(() => { for (let i = 1; i <= 120; i++) window.A.R._uncount(i); });
    await closeAll(p);
    await p.evaluate(() => window.A.S.myBooks.delete('my-outline'));
  }

  // ---- الحلقة
  log('circle');
  await view(p, 'circle-news', () => go(p, 'circle'), { pages: true, max: 4 });
  // the news' filter bar (circle-r3-o1: always open; the kind filter shared with the book's notes and the notebook),
  // with «كل الناس ⌄» open
  await view(p, 'circle-news-filter', async () => {
    await go(p, 'circle');
    await p.evaluate(() => document.querySelector('.feed').scrollIntoView({ block: 'start' }));
    await T(300);
    await click(p, '.feed [data-act="news-who"]');
    await T(300);
  }, { sub: 'f' });
  await view(p, 'circle-chat', () => go(p, 'circle', { seg: 'chat' }));
  await view(p, 'circle-arena', async () => {
    await go(p, 'circle', { seg: 'board' });
    await p.waitForSelector('.cweek.boss .arena');
    await T(600);
  }, { pages: true, max: 3, maxWait: 20000 });
  await view(p, 'circle-members', () => go(p, 'circle', { seg: 'members' }), { pages: true, max: 2 });
  await view(p, 'circle-member-menu', async () => {
    await go(p, 'circle', { seg: 'members' });
    await click(p, `.members [data-uid="${sara}"]`);
    await sheetUp(p);
  });
  await view(p, 'circle-throw-sheet', async () => {
    await p.evaluate((u) => window.A.Play.throwSheet(u), sara);
    await sheetUp(p);
  });
  // the egg on the friend's character in that sheet, mid-way: the white running down, the yolk sliding (the effect
  // alone: nothing is thrown, so the circle stays as seeded)
  await view(p, 'circle-throw-egg', async () => {
    await p.evaluate((u) => window.A.Play.throwSheet(u), sara);
    await sheetUp(p);
    await T(800);
  }, { sub: 'b', transient: true, wait: 1300, each: () => p.evaluate(() => window.A.Play.effect(document.querySelector('.ts-to .pl-st'), 'egg')) });
  await view(p, 'circle-menu', async () => {
    await go(p, 'circle');
    await click(p, '[data-act="circle-more"]');
    await sheetUp(p);
  });
  await view(p, 'circle-details', async () => {
    await click(p, '[data-act="edit-circle"]');
    await sheetUp(p);
  });
  await view(p, 'circle-days-off', async () => {
    await p.evaluate(() => window.A.V.offSheet());
    await sheetUp(p);
  });
  await view(p, 'circle-xp-help', async () => {
    await p.evaluate(() => window.A.V.actions['xp-help']());
    await sheetUp(p);
  });
  await view(p, 'circle-invite', async () => {
    await click(p, '.circle-head [data-act="invite"]');
    await p.waitForSelector('#inv-card img', { timeout: 10000 });
    await sheetUp(p);
  });
  // the recap is a «celebrate» sheet: settle() closes those unless the view says the sheet is its subject (moment)
  await view(p, 'circle-recap', async () => {
    await p.evaluate(() => window.A.V.circleRecap(window.A.U.weekStart()));
    await sheetUp(p, '.sheet-wrap.in .sheet .circle-recap');
  }, { moment: true });
  // the rest of the recap: the sheet scrolled to its end (the notes and its buttons)
  await view(p, 'circle-recap-end', async () => {
    await p.evaluate(() => {
      const sh = document.querySelector('.sheet-wrap.in .sheet');
      if (!sh || !sh.querySelector('.circle-recap')) throw new Error('no recap sheet');
      for (const el of [sh, sh.querySelector('.sh-body')]) if (el.scrollHeight > el.clientHeight + 2) el.scrollTop = el.scrollHeight;
    });
    await T(300);
  }, { moment: true, keep: true, sub: 'b' });

  // ---- أنا, the notebook, the shelf
  log('me');
  await view(p, 'me', () => go(p, 'me'), { pages: true, max: 6 });
  await view(p, 'me-badge', async () => {
    await go(p, 'me');
    await p.evaluate(() => {
      const b = document.querySelector('.badges .bdg.got[data-g="streak"]') || document.querySelector('.badges .bdg.got');
      b.scrollIntoView({ block: 'center' });
      b.click();
    });
    await sheetUp(p);
  });
  await view(p, 'me-badge-locked', async () => {
    await p.evaluate(() => document.querySelector('.badges .bdg:not(.got)').click());
    await sheetUp(p);
  });
  await view(p, 'member-profile', () => go(p, 'me', { uid: sara }), { pages: true, max: 2 });
  await view(p, 'notebook', () => go(p, 'quotes'), { pages: true, max: 2 });
  await view(p, 'notebook-book', async () => {
    await go(p, 'quotes');
    await click(p, '[data-act="qn-book"]');
    await T(400);
  }, { pages: true, max: 3 });
  await view(p, 'notebook-all', async () => {
    await go(p, 'quotes');
    await p.evaluate(() => {
      const b = [...document.querySelectorAll('[data-act="qn-view"]')][1];
      if (!b) throw new Error('no second notebook view');
      b.click();
    });
    await T(400);
  });
  await view(p, 'notebook-favourites', async () => {
    await p.evaluate(() => {
      const b = [...document.querySelectorAll('[data-act="qn-view"]')][2];
      if (!b) throw new Error('no third notebook view');
      b.click();
    });
    await T(400);
  }, { keep: true });
  await view(p, 'notebook-menu', async () => {
    await p.evaluate(() => [...document.querySelectorAll('[data-act="qn-view"]')][0].click());
    await T(300);
    await click(p, '[data-act="qn-menu"]');
    await sheetUp(p);
  }, { keep: true });
  await view(p, 'shelf', () => go(p, 'shelf'), { pages: true, max: 4 });
  await view(p, 'shelf-book', async () => {
    await go(p, 'shelf');
    await click(p, '[data-act="shelf-item"]');
    await sheetUp(p);
  });
  await view(p, 'shelf-add', async () => {
    await go(p, 'shelf');
    await click(p, '[data-act="shelf-add"]');
    await sheetUp(p);
  });
  await view(p, 'shelf-menu', async () => {
    await go(p, 'shelf');
    await click(p, '[data-act="shelf-more"]');
    await sheetUp(p);
  });

  // ---- الإعدادات
  log('settings');
  await view(p, 'settings', () => go(p, 'settings'), { pages: true, max: 6 });
  const openMarks = () => p.evaluate(() => {
    const d = document.querySelector('.emo-pick');
    d.open = true;
    window.__ps.toTop(d);
  });
  await view(p, 'settings-characters', async () => {
    await go(p, 'settings');
    await openMarks();
  }, { each: openMarks, pages: false });
  // each group's own page (from its row on the main page)
  for (const g of ['reading', 'reader', 'circle', 'notifications', 'notes', 'app']) {
    await view(p, 'settings-' + g, async () => {
      await go(p, 'settings');
      await click(p, `[data-act="set-g"][data-g="${g}"]`);
      await T(300);
    }, { pages: true, max: 2 });
  }
  await view(p, 'settings-goal-menu', async () => {
    await go(p, 'settings', { g: 'reading' });
    await click(p, '#set-goal-row [data-act="pick-open"]');
    await sheetUp(p);
  });
  await view(p, 'settings-help', async () => {
    await go(p, 'settings', { g: 'reading' });
    await click(p, '[data-act="set-help"][data-h="hdon"]');
    await sheetUp(p);
  });
}

/* ------------------------------------------------------------------ the moments, on purpose, one at a time */
async function moments(p, S0) {
  const { B1 } = S0;
  const mo = (extra) => Object.assign({ moment: true, keep: true }, extra || {});
  log('moments');
  await closeAll(p);
  await go(p, 'home');
  await settle(p);

  // a new character opened: the last one the pages read have opened, as if it had just happened
  await view(p, 'moment-new-character', async () => {
    const had = await p.evaluate(() => {
      const { U, S, V } = window.A;
      const key = 'charsSeen:' + S.me;
      const seen = U.store.get(key, []) || [];
      if (!seen.length) return false;
      U.store.set(key, seen.slice(0, -1));
      V.celebrate();
      return true;
    });
    if (!had) throw new Error('no character opened by reading');
    await p.waitForSelector('.sheet .unlock-big svg', { timeout: 10000 });
    await sheetUp(p);
    await T(2300); // its own confetti is over; each theme gets a fresh burst
  }, mo({ burst: 0.8 }));
  await closeAll(p);

  // a new badge: the toast as the app writes it (V.celebrate), for the highest badge the viewer has
  const badge = () => p.evaluate(() => {
    const { G, S, V, U, L } = window.A;
    const got = G.of(S.me).badges.filter((x) => x.got);
    const b = (got.find((x) => x.b.id === 'streak7') || got[got.length - 1]).b;
    U.toast(`${V.badgeIcon(b, true, 'xs')}<span class="no-lines"><b>${L('وسام جديد!', 'New badge!')}</b> ${U.esc(L(...b.t))}</span>`, 'badge');
  });
  await view(p, 'moment-badge-toast', async () => {}, mo({
    each: async () => {
      await settle(p); // the one from the theme before has gone
      await badge();
      await p.waitForSelector('#toasts .toast.in', { timeout: 5000 });
      await T(450);
    },
    wait: 0,
  }));
  await settle(p);

  // portion finished: the «خلّصته» button on Today
  await view(p, 'moment-portion-done', async () => {
    await go(p, 'home');
    await click(p, '.hero [data-act="mark-wird"]');
    await p.waitForSelector('.sheet.celebrate', { timeout: 10000 });
    await sheetUp(p);
    await T(2300);
  }, mo({ burst: 1.3 }));
  await closeAll(p);
  await T(2500);
  await settle(p, { maxWait: 20000 }); // what finishing it set off by itself (XP, badges, a level)

  // level up: the app's own sheet, for the level I am on now. The app opens it (V.celebrate) only once the level is
  // reached, after the top bar was drawn with it, so both say the same level; climb 52 r6: the picture asked for the
  // level after this one, and the bar behind the sheet said «مستوى ٧» under a ٨ (a capture artefact, not the app)
  await view(p, 'moment-level-up', async () => {
    await p.evaluate(() => window.A.V.levelUp(window.A.G.of(window.A.S.me).lv));
    await sheetUp(p);
    await T(2300);
  }, mo({ burst: 1.2 }));
  await closeAll(p);

  // the chest of today's quests, opened
  await view(p, 'moment-chest', async () => {
    await p.evaluate(() => window.A.V.actions.chest());
    await sheetUp(p);
  }, mo());
  await closeAll(p);
  await p.evaluate(async () => {
    window.A.U.store.set('chest:' + window.A.S.me, '');
    // round 43: opening is also kept in the private doc (all my phones)
    await window.A.D.privUpdate((c) => Object.assign(c, { chestSeen: null })).catch(() => {});
    window.A.V.render();
  });

  // the weekly boss beaten: its health set just under what the circle has read this week, then put back
  const goal0 = await p.evaluate(() => (window.A.S.circle || {}).weeklyGoal || 300);
  await view(p, 'moment-boss-beaten', async () => {
    await p.evaluate(async () => {
      const { D, S, V, Play } = window.A;
      const t = Play.boss().total;
      await D.set('meta/circle', Object.assign({}, V.clean(S.circle), { weeklyGoal: Math.max(10, t - 5) }));
    });
    await p.waitForFunction(() => window.A.Play.boss().dead, null, { timeout: 10000 });
    await go(p, 'home');
    await go(p, 'circle', { seg: 'board' });
    await p.waitForSelector('.cweek.boss .ar-win', { timeout: 15000 });
    await p.waitForFunction(() => !window.A.Play._replaying(), null, { timeout: 30000 });
    await T(1200);
  }, mo({ maxWait: 30000 }));
  await p.evaluate(async (g) => {
    const { D, S, V } = window.A;
    await D.set('meta/circle', Object.assign({}, V.clean(S.circle), { weeklyGoal: g }));
  }, goal0);
  await p.waitForFunction(() => !window.A.Play.boss().dead, null, { timeout: 10000 });
  await T(2500);
  await settle(p, { maxWait: 20000 });

  // what was thrown at me while I was away: سارة throws flowers and a snowball now
  if (OTHERS[0].page) {
    await view(p, 'moment-thrown-at-me', async () => {
      await go(p, 'home');
      await OTHERS[0].page.evaluate(async (to) => {
        const { D, S } = window.A;
        await D.set(`throws/${D.newId()}`, { by: S.me, to, it: 'flowers', at: new Date(Date.now()).toISOString() });
        await D.set(`throws/${D.newId()}`, { by: S.me, to, it: 'snow', at: new Date(Date.now() + 5).toISOString() });
      }, VIEWER.uid);
      await p.waitForFunction(() => window.A.Play.received().length >= 2, null, { timeout: 10000 });
      await p.evaluate(() => window.A.V.celebrate());
      await p.waitForSelector('.pl-scene', { timeout: 10000 });
      await p.waitForSelector('.pl-sc-acts:not([hidden]) [data-ok]', { timeout: 20000 });
      await T(1500);
    }, mo({ maxWait: 20000 }));
    await p.evaluate(() => {
      const b = document.querySelector('.pl-scene [data-ok]');
      if (b) b.click();
    });
  }

  // back to how it was, so another language starts from the same circle: portion 5 not finished
  await p.evaluate(async (b) => {
    const { D, U, G, S } = window.A;
    const w = G.wirds(S.books.get(b))[4];
    await D.saveProg(b, (c) => {
      const done = Object.assign({}, c.done), doneR = Object.assign({}, c.doneR);
      delete done[w.id];
      delete doneR[w.id];
      return { done, doneR, doneP: U.rangesRemove(c.doneP || [], w.from, w.to) };
    });
  }, B1);
  await T(2500);
  await settle(p, { maxWait: 20000 });
}


async function run(options = {}) {
  observer = options.observe || null;
  const extra = require('./polish-extra');
  const core = require('./polish-core.json');
  const inventory = GROUPS.flatMap((g) => g === 'core' ? core : extra.catalog[g]);
  if (!inventory.some(matchesGroup)) throw new Error('ONLY matches no screens in the selected GROUPS');
  fs.mkdirSync(OUT, { recursive: true });
  audit = new CaptureAudit({ out: OUT, langs: LANGS, themes: THEMES, names: inventory, selected, measurement: !!observer });
  const env = await H.start();
  let browser, fatal;
  try {
    browser = await chromium.launch();
    // Stable identities matter: quests and avatar colours hash the member's UUID.
    for (const [i, member] of [VIEWER, ...OTHERS].entries()) {
      await env.fake.sql('insert into auth.users (id, email) values ($1, $2)', [
        `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, `${member.mail}@polish.local`,
      ]);
    }
    for (const [l, lang] of ['eg', 'ar', 'en'].entries()) for (const [k, kind] of ['nour', 'guest', 'state', 'invalid'].entries()) {
      await env.fake.sql('insert into auth.users (id, email) values ($1, $2)', [
        `00000000-0000-4000-8000-${String(1000 + l * 10 + k).padStart(12, '0')}`, `${kind}-${lang}@polish.local`,
      ]);
    }
    const S0 = await seed(browser, env);
    await consume(S0.p, S0.B1);
    const setLang = async (lang) => {
      LANG = lang;
      seq = 0;
      await closeAll(S0.p);
      /* Every language starts from the viewer's real place: leaving the reader (consume's suggestions, the reader
         shots of the language before) saves a place by itself on whatever page it showed, so Today's «كمّل من ص N»
         said ص ١٧ in Egyptian and p. 20 in English while the race row and «فاضل صفحتين» said page 18. */
      await S0.p.evaluate(async ([b, last]) => {
        const { D, U } = window.A;
        await D.privUpdate((cur) => {
          const place = Object.assign({}, cur.place);
          delete place[b];
          return Object.assign(cur, { place });
        });
        await D.saveProg(b, (cur) => Object.assign({}, cur, { last }));
        U.store.set('last:' + b, last);
      }, [S0.B1, VIEWER.last]);
      await S0.p.evaluate((l) => {
        window.A.L.set(l);
        document.getElementById('app').innerHTML = '';
        window.A.V.render(true);
      }, lang);
    };
    // Finish every legacy language before the stress fixture changes any shared data.
    if (GROUPS.includes('core') && core.some(matchesGroup)) for (const lang of LANGS) {
      await setLang(lang);
      log(`core — ${lang}`);
      await firstRun(browser, env, S0.code);
      await shoot(S0.p, S0);
      await moments(S0.p, S0);
    }
    const C = module.exports;
    for (const group of ['reader', 'stress', 'states']) {
      if (!GROUPS.includes(group) || !extra.catalog[group].some(matchesGroup)) continue;
      if (group === 'stress') await extra.seedStress(C, browser, env, S0);
      for (const lang of LANGS) {
        await setLang(lang);
        log(`${group} — ${lang}`);
        if (group === 'states') await extra.states(C, browser, env, S0, lang);
        else {
          if (group === 'reader') await placeBack(S0.p, S0.B1); // «وقفت هنا» as in the core reader pictures
          await extra[group](C, S0.p, S0);
        }
      }
    }
  } catch (e) {
    fatal = String(e.stack || e);
    console.error(e);
  } finally {
    if (browser) await browser.close();
    await env.stop();
  }
  const result = audit.finish({
    groups: GROUPS, langs: LANGS, themes: THEMES, only: process.env.ONLY || null,
    elapsedSeconds: Math.round((Date.now() - t00) / 1000), failed, failureDetails, warnings, fatal,
    errors: H.errors, allowedConsoleErrors: H.allowed,
    unavailableStates: [
      'Separate slow-first-paint skeleton: the reader preparing overlay covers this phase; the PDF decoder is held for state-reader-preparing.',
      'Expired invite distinct from invalid invite: the app has one shared failure toast and the fake has no expiry fixture.',
      'Generic failed-save screen: failures are action-specific; upload failure and offline queued reactions are captured instead.',
    ],
  });
  if (result.missing.length) console.error('Missing captures:\n  ' + result.missing.join('\n  '));
  if (H.errors.length) console.error('Unexpected browser errors:\n  ' + H.errors.map((e) => e.message).join('\n  '));
  log(`${made.length} ${observer ? 'measurements' : 'pictures'} in ${OUT}`);
  if (!made.length) console.error('No captures produced for ONLY=' + (process.env.ONLY || ''));
  return { ...result, toolingFailed: !!(fatal || failed.length || result.missing.length || H.errors.length || !made.length) };
}
module.exports = { run, H, chromium, OUT, LANGS, THEMES, ONLY, GROUPS, selected, matchesGroup, VP, T, log, seed, consume, placeBack, firstRun, shoot, moments, view, shot, closeAll, go, click, sheetUp, settle, setTheme, VIEWER, OTHERS, LONG, PDF, INIT };
