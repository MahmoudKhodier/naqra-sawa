/* A first profile opens this once. Settings can play it again. */
(function () {
  'use strict';
  const A = window.A;
  const { V, L, S, U } = A;
  const { icon, esc } = U;

  function picture(i) {
    const art = [
      `<path fill="#3972c6" d="M26 37Q61 28 90 41Q118 28 154 37V102Q120 94 90 107Q60 94 26 102Z"/>
       <path fill="#fff8e7" d="M32 30Q63 23 90 36Q117 23 148 30V94Q117 87 90 100Q63 87 32 94Z"/>
       <path fill="none" d="M90 36V99M44 47Q63 44 78 51M44 59Q63 56 78 63M44 71Q63 68 71 73M102 50Q117 44 136 47M102 62Q117 56 136 59M102 74Q117 68 128 71"/>
       <path fill="#f6b849" d="M113 29L128 27V56L120 50L113 57Z"/>`,
      `<g transform="rotate(-8 85 64)"><rect x="50" y="18" width="75" height="93" rx="9" fill="#fff8e7"/>
       <path stroke="#ffce68" stroke-width="11" d="M65 56H107"/><path d="M65 40H110M65 56H107M65 72H95M65 88H82"/></g>
       <path fill="#f6b849" d="M98 83L137 29Q141 24 146 28L151 32Q155 35 151 41L112 94L92 104Z"/>
       <path fill="#fff8e7" d="M98 83L112 94L92 104Z"/><path fill="#e57969" d="M131 37L137 29Q141 24 146 28L151 32Q155 35 151 41L145 49Z"/>`,
      `<path fill="#fff8e7" d="M28 44Q28 30 42 30H100Q114 30 114 44V67Q114 81 100 81H66L46 96V81H42Q28 81 28 67Z"/>
       <path d="M45 48H94M45 62H79"/><path fill="#71cbb1" d="M85 68Q85 56 97 56H141Q153 56 153 68V87Q153 99 141 99V111L124 99H97Q85 99 85 87Z"/>
       <path fill="#fff8e7" d="M119 90C84 68 115 59 119 73C126 59 152 68 119 90Z"/>`,
    ];
    return `<svg viewBox="0 0 180 128" aria-hidden="true" width="180" height="128" stroke="#253d65" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="90" cy="64" r="63" fill="var(--lapis-s)" stroke="none"/>
      <path fill="#ffcb56" stroke="none" d="M28 5l4 11 11 4-11 4-4 11-4-11-11-4 11-4zM159 76l3 9 9 3-9 3-3 9-3-9-9-3 9-3z"/>
      ${art[i]}</svg>`;
  }

  V.welcomeCards = (replay = false, bookInvite = false) => {
    if (!replay && !V.takeAuto()) return;
    const cards = [
      [L('كل يوم ورد صغير', 'A little each day', 'ورد صغير كل يوم'), L('الحلقة بتقرا كتاب سوا، كل يوم كام صفحة اسمهم الورد.', 'Your circle reads together. Each day’s few pages are a portion.', 'تقرأ الحلقة كتابًا معًا، كل يوم بضع صفحات تُسمّى الورد.')],
      [L('اقرا وعلّم', 'Read and mark', 'اقرأ وعلّم'), L('افتح الكتاب من «اليوم»، ظلّل أو اكتب ملاحظة، وصحابك يشوفوها.', 'Open a book from Today. Highlight or write a note for friends to see.', 'افتح الكتاب من «اليوم»، وظلّل أو اكتب ملاحظة يراها أصدقاؤك.')],
      S.isOwner
        ? [L('ضيف كتاب', 'Add a book', 'أضف كتابًا'), L('قسّمه أوراد، واعزم صحابك.', 'Split it into portions and invite friends.', 'قسّمه إلى أوراد وادعُ أصدقاءك.')]
        : [L('إنت مش لوحدك', 'You’re not alone', 'لست وحدك'), L('في «الحلقة» أخبار صحابك والمجلس للكلام. النقط والمهام لعبة على جنب.', 'Circle has news and the Majlis for chat. Points and quests are optional.', 'في «الحلقة» أخبار أصدقائك والمجلس للحديث. النقاط والمهام لعبة اختيارية.')],
    ];
    let i = 0;
    const next = L('كمّل', 'Next', 'تابع');
    const finish = () => bookInvite && V.state.route.startsWith('book-') ? L('افتح الكتاب', 'Open the book', 'افتح الكتاب') : L('يلا نختار كتاب', 'Let’s pick a book', 'لنختر كتابًا');
    const card = () => `<div class="welcome-card">
      ${picture(i)}
      <div aria-live="polite"><h2>${cards[i][0]}</h2><p>${cards[i][1]}</p></div>
      <div class="welcome-dots" aria-hidden="true">${cards.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</div>
      <button class="btn full">${i === 2 ? finish() : next}</button>
      <button class="lnk" data-skip>${L('تخطّي', 'Skip', 'تخطَّ')}</button></div>`;
    const api = V.sheet({ title: L('أهلاً بيك', 'Welcome', 'مرحبًا بك'), cls: 'welcome', html: card() });
    api.body.addEventListener('click', (e) => {
      if (e.target.closest('[data-skip]')) {
        if (A.Use) A.Use.hit('onb.skip');
        return api.close();
      }
      if (!e.target.closest('.btn')) return;
      if (++i < 3) {
        api.body.innerHTML = card();
        api.body.querySelector('.btn').focus({ preventScroll: true });
        return;
      }
      api.close();
      if (!bookInvite) V.go(S.isOwner ? 'home' : 'books');
    });
  };
  V.actions['welcome-again'] = () => V.welcomeCards(true);

  V.guideTitle = () => L('إزاي أستخدم التطبيق', 'How to use the app', 'كيف أستخدم التطبيق');
  V.guide = () => {
    const rows = [
      ['read', 'book', 'lapis', L('أقرا ورد النهارده', 'Read today’s portion', 'أقرأ ورد اليوم'), L('ابدأ من «اليوم».', 'Start in Today.', 'ابدأ من «اليوم».')],
      ['mark', 'edit', 'gold', L('أظلّل وأكتب ملاحظة', 'Highlight and take notes', 'أظلّل وأكتب ملاحظة'), L('دوس ✎ جوّه الكتاب.', 'Tap ✎ in the book.', 'اضغط ✎ داخل الكتاب.')],
      ['friends', 'users', 'jade', L('أشوف صحابي وصلوا فين', 'Check group progress', 'أرى أين وصل أصدقائي'), L('شوف مين خلّص الورد.', 'See who finished.', 'اعرف من أنهى الورد.')],
      ['chat', 'chat', 'teal', L('أكلّم الحلقة', 'Talk to the circle', 'أتحدّث مع الحلقة'), L('ابعت رسالة في المجلس.', 'Send a message in the Majlis.', 'أرسل رسالة في المجلس.')],
      ['me', 'note', 'note', L('صفحتي ودفتري', 'My page and notebook', 'صفحتي ودفتري'), L('دوس على صورتك فوق.', 'Tap your picture at the top.', 'اضغط صورتك بالأعلى.')],
      ['score', 'flame', 'gold', L('النقط والسلسلة والورقات', 'Points, streak and sheets', 'النقاط والسلسلة والأوراق'), L('دوس على حصيلتك فوق.', 'Tap your progress at the top.', 'اضغط على حصيلتك بالأعلى.')],
    ];
    if (A.D.canWrite()) rows.push(['own', 'lock', 'jade', L('أقرا كتاب لوحدي', 'Read a book on my own', 'أقرأ كتابًا وحدي'), L('PDF أو ورقي، ومحدش غيرك يشوفه.', 'PDF or paper; only you see it.', 'PDF أو ورقي، ولا يراه أحد غيرك.')]);
    if (A.Exp && A.Exp.intro) rows.push(['scenes', 'sparkle', 'gold', esc(A.Exp.title()), L('شوفها واقفل اللي مش عايزه.', 'See them, turn any off.', 'شاهدها وأغلق ما لا تريده.')]);
    if (V.canAddBook()) rows.push(['add', 'upload', 'lapis', L('أضيف كتاب وخطة', 'Add a book and plan', 'أضيف كتابًا وخطة'), L('ارفع PDF وقسّمه أوراد.', 'Upload a PDF and split it up.', 'ارفع ملف PDF وقسّمه أورادًا.')]);
    const words = [
      [L('ورد', 'Portion', 'ورد'), L('صفحات بنقراها سوا.', 'Pages we read together.', 'صفحات نقرؤها معًا.')],
      [L('خلّصته', 'Done', 'أنهيته'), L('قريت الورد واللي قبله.', 'Read this portion and earlier ones.', 'قرأت الورد وما قبله.')],
      [L('المجلس', 'Majlis', 'المجلس'), L('مكان كلام الحلقة.', 'The circle’s chat.', 'مكان حديث الحلقة.')],
      [L('الملعب', 'Play', 'الملعب'), L('تحدّي الأسبوع واللعب مع صحابك.', 'Weekly challenge and games with friends.', 'تحدّي الأسبوع واللعب مع أصدقائك.')],
      [L('ورقات', 'Sheets', 'أوراق'), L('ورقة لكل صفحة تقراها هنا.', 'One per page read here.', 'ورقة لكل صفحة تقرؤها هنا.')],
      [L('حصيلتك', 'Your progress', 'حصيلتك'), L('سلسلتك وورقاتك ومستواك.', 'Streak, sheets and level.', 'سلسلتك وأوراقك ومستواك.')],
      [L('الفهرس', 'Contents', 'الفهرس'), L('عناوين الكتاب وصفحاتها.', 'Headings and page numbers.', 'عناوين الكتاب وصفحاتها.')],
      [L('من غير حرق', 'No spoilers', 'دون حرق'), L('بيخبّي اللي لسه مقريتوش.', 'Hides what’s ahead.', 'يخفي ما لم تقرأه بعد.')],
    ];
    const show = L('ورّيني', 'Show me', 'أرني');
    return `<header class="page-head set-sub-h"><button class="back" data-act="set-back">${icon('back', 'flip')}<span>${L('الإعدادات', 'Settings', 'الإعدادات')}</span></button><h1>${V.guideTitle()}</h1></header>
      <section class="card guide-list">${rows.map(([k, ic, tone, title, hint]) => `<div class="guide-row tn-${tone}">
        <i class="set-ti" aria-hidden="true">${icon(ic)}</i><span><b>${title}</b><small class="muted">${hint}</small></span>
        <button class="btn ghost sm" data-act="guide-go" data-to="${k}" aria-label="${show} · ${title}">${show}</button></div>`).join('')}</section>
      <section class="card sect guide-terms"><h2>${L('يعني إيه؟', 'What does it mean?', 'ماذا يعني؟')}</h2>
        <dl>${words.map(([w, d]) => `<dt>${w}</dt><dd>${d}</dd>`).join('')}</dl>
        <p class="guide-widget">${L('على أندرويد، دوس مطوّل على الشاشة الرئيسية واختار «وردك النهارده» من الويدجت.', 'On Android, hold the home screen and pick “Today’s reading” from Widgets.', 'على أندرويد، اضغط مطوّلًا على الشاشة الرئيسية واختر «وردك النهارده» من الأدوات.')}</p>
        <button class="btn ghost full" data-act="welcome-again">${L('شوف الترحيب تاني', 'See the welcome again', 'شاهد الترحيب مجددًا')}</button>
      </section>`;
  };
  V.actions['guide-go'] = (a) => {
    switch (a.dataset.to) {
      case 'read': return V.go('home');
      case 'mark': {
        const book = V.shownBook(V.homeBooks());
        if (!book) return V.go('books');
        if (A.D.isPrivate(book.id)) {
          V.go('home');
          return V.actions['my-read']({ dataset: { b: book.id } });
        }
        return A.R.open(book.id);
      }
      case 'friends': {
        const book = V.shownBook(V.homeBooks().filter((b) => S.books.has(b.id)));
        return book ? V.raceSheet(book.id) : V.go('books');
      }
      case 'chat': return V.openMajlis();
      case 'me': return V.go('me');
      case 'score': return V.hudSheet();
      case 'own': return V.addPrivateBook();
      case 'scenes': return A.Exp.intro();
      case 'add': if (V.canAddBook()) V.addBook();
    }
  };
})();
