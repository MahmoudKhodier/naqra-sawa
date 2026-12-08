/* Today (home), onboarding and the signed-out screen. */
(function () {
  'use strict';
  const A = window.A;
  const U = A.U;
  const L = A.L;
  const S = A.S;
  const D = A.D;
  const G = A.G;
  const V = A.V;
  const esc = U.esc;
  const icon = U.icon;

  const WISDOM = [
    ['وخيرُ جليسٍ في الزمانِ كتابُ', 'المتنبي', 'And the best companion in any age is a book', 'al-Mutanabbi'],
    ['اقرأ', 'سورة العلق', 'Read', 'Surat al-ʿAlaq'],
    ['القراءة تمنحني أكثر من حياة واحدة', 'عباس محمود العقاد', 'Reading gives me more than one life', 'Abbas al-Aqqad'],
    ['من لم يقرأ إلا كتابًا واحدًا فاحذره', 'مثل', 'Beware the reader of a single book', 'Proverb'],
    ['الكتاب وعاءٌ مُلئ علمًا', 'الجاحظ', 'A book is a vessel filled with knowledge', 'al-Jahiz'],
    ['العلم صيدٌ والكتابة قيده', 'الإمام الشافعي', 'Knowledge is the catch; writing is its tether', 'al-Shafiʿi'],
    ['بيتٌ بلا كتب كجسدٍ بلا روح', 'شيشرون', 'A room without books is like a body without a soul', 'Cicero'],
    ['الكتب حدائق العلماء', 'مثل عربي', 'Books are the gardens of the learned', 'Arabic proverb'],
    // round 43: about 40, so a member who opens the chest every day goes weeks before one comes back
    ['وقُل ربِّ زدني علمًا', 'سورة طه', 'And say: My Lord, increase me in knowledge', 'Surat Ta-Ha'],
    ['الكتابُ هو الجليسُ الذي لا يُطريك، والصديقُ الذي لا يُغريك', 'الجاحظ', 'A book is the companion who never flatters you and the friend who never leads you astray', 'al-Jahiz'],
    ['أنا من بدّل بالكُتْبِ الصِّحابا ... لم أجد لي وافيًا إلا الكتابا', 'أحمد شوقي', 'I traded my companions for books; I found none loyal but the book', 'Ahmad Shawqi'],
    ['قُمْ للمعلّمِ وفِّهِ التبجيلا ... كاد المعلّمُ أن يكون رسولا', 'أحمد شوقي', 'Stand for the teacher and honour him: the teacher is almost a messenger', 'Ahmad Shawqi'],
    ['العلمُ نورٌ والجهلُ ظلام', 'مثل عربي', 'Knowledge is light and ignorance is darkness', 'Arabic proverb'],
    ['العلمُ في الصغرِ كالنقشِ على الحجر', 'مثل عربي', 'Learning when young is like carving in stone', 'Arabic proverb'],
    ['من جدَّ وجد، ومن زرع حصد', 'مثل عربي', 'Who strives, finds; who sows, reaps', 'Arabic proverb'],
    ['العلمُ بلا عملٍ كالشجرِ بلا ثمر', 'مثل عربي', 'Knowledge without action is a tree without fruit', 'Arabic proverb'],
    ['خيرُ الكلامِ ما قلَّ ودلّ', 'مثل عربي', 'The best words are few and to the point', 'Arabic proverb'],
    ['الكتابُ بستانٌ تحمله في جيبك', 'مثل عربي', 'A book is a garden carried in the pocket', 'Arabic proverb'],
    ['لا تحكم على الكتاب من غلافه', 'مثل', "Don't judge a book by its cover", 'Proverb'],
    ['العلمُ لا يعطيك بعضَه حتى تعطيَه كلَّك', 'قول مأثور', 'Knowledge gives you part of itself only when you give it all of yourself', 'Old saying'],
    ['قيمةُ كلِّ امرئٍ ما يُحسنه', 'علي بن أبي طالب', 'Each person is worth what they do well', 'Ali ibn Abi Talib'],
    ['العلمُ يحرسك وأنت تحرس المال', 'علي بن أبي طالب', 'Knowledge guards you, while you must guard wealth', 'Ali ibn Abi Talib'],
    ['كلما أدّبني الدهرُ أراني نقصَ عقلي ... وإذا ما ازددتُ علمًا زادني علمًا بجهلي', 'الإمام الشافعي', 'The more I learn, the more I learn how little I know', 'al-Shafiʿi'],
    ['تعلّمْ فليس المرءُ يولدُ عالمًا ... وليس أخو علمٍ كمن هو جاهلُ', 'الإمام الشافعي', 'Learn: no one is born knowing, and the learned are not like the unlearned', 'al-Shafiʿi'],
    ['بقدرِ الكدِّ تُكتسَبُ المعالي ... ومن طلب العُلا سهر الليالي', 'الإمام الشافعي', 'Heights are won by toil: who seeks them stays up the nights', 'al-Shafiʿi'],
    ['المعرفة نفسها قوة', 'فرانسيس بيكون', 'Knowledge itself is power', 'Francis Bacon'],
    ['القراءة تصنع إنسانًا ممتلئًا، والحوار إنسانًا حاضرَ الذهن، والكتابة إنسانًا دقيقًا', 'فرانسيس بيكون', 'Reading maketh a full man; conference a ready man; and writing an exact man', 'Francis Bacon'],
    ['بعض الكتب تُتذوَّق، وبعضها يُبتلَع، وقليلٌ منها يُمضَغ ويُهضَم', 'فرانسيس بيكون', 'Some books are to be tasted, others to be swallowed, and some few to be chewed and digested', 'Francis Bacon'],
    ['القراءة للعقل كالرياضة للجسم', 'ريتشارد ستيل', 'Reading is to the mind what exercise is to the body', 'Richard Steele'],
    ['قراءة الكتب الجيدة كلها كحديثٍ مع أفضل الناس في القرون الماضية', 'ديكارت', 'The reading of all good books is like a conversation with the finest people of past centuries', 'René Descartes'],
    ['لم يمرّ بي حزنٌ لم تُذهبه ساعةٌ من القراءة', 'مونتسكيو', "I have never known any distress that an hour's reading did not relieve", 'Montesquieu'],
    ['أن تتعلّم القراءة يعني أن تُشعل نارًا', 'فيكتور هوغو', 'To learn to read is to light a fire', 'Victor Hugo'],
    ['اقرأ لكي تعيش', 'فلوبير', 'Read in order to live', 'Gustave Flaubert'],
    ['العقل ليس وعاءً يُملأ، بل نارٌ تُوقَد', 'بلوتارخ', 'The mind is not a vessel to be filled, but a fire to be kindled', 'Plutarch'],
    ['لا بدّ أن تكون مخترعًا لتقرأ جيدًا', 'رالف والدو إمرسون', 'One must be an inventor to read well', 'Ralph Waldo Emerson'],
    ['الكتب أهدأ الأصدقاء وأثبتهم', 'تشارلز إليوت', 'Books are the quietest and most constant of friends', 'Charles W. Eliot'],
    ['الكتاب يجب أن يكون الفأس التي تكسر البحر المتجمّد فينا', 'فرانتس كافكا', 'A book must be the axe for the frozen sea within us', 'Franz Kafka'],
    ['تخيّلتُ دائمًا أن الجنّة ستكون نوعًا من المكتبات', 'خورخي لويس بورخيس', 'I have always imagined that Paradise will be a kind of library', 'Jorge Luis Borges'],
    ['الكتب مرايا: لا ترى فيها إلا ما في داخلك', 'كارلوس زافون', 'Books are mirrors: you only see in them what you already have inside you', 'Carlos Ruiz Zafón'],
    ['القارئ يعيش ألف حياة قبل أن يموت، ومن لا يقرأ يعيش حياة واحدة', 'جورج ر. ر. مارتن', 'A reader lives a thousand lives before he dies. The man who never reads lives only one', 'George R. R. Martin'],
    ['إن قرأت ما يقرؤه الجميع فقط، فلن تفكّر إلا كما يفكّر الجميع', 'هاروكي موراكامي', 'If you only read the books that everyone else is reading, you can only think what everyone else is thinking', 'Haruki Murakami'],
    ['كلما قرأت أكثر عرفت أشياء أكثر، وكلما تعلّمت أكثر ذهبت إلى أماكن أكثر', 'دكتور سوس', 'The more that you read, the more things you will know. The more that you learn, the more places you’ll go', 'Dr. Seuss'],
    ['لن تجد كوب شاي كبيرًا بما يكفي، ولا كتابًا طويلًا بما يكفي ليرضيني', 'سي. إس. لويس', 'You can never get a cup of tea large enough or a book long enough to suit me', 'C. S. Lewis'],
    ['جامعتي كانت الكتب، ومكتبة جيدة', 'مالكوم إكس', 'My alma mater was books, a good library', 'Malcolm X'],
  ];
  /* The day's saying: each member walks the list a day at a time from their own place in it, so none comes back
     for about forty days. */
  const wisdomOf = (day) => WISDOM[(U.hash(S.me || '') + Math.floor(U.parseD(day) / 864e5)) % WISDOM.length];
  V.WISDOM = WISDOM;

  /* «اليوم»: one phone screen — today's portion, who is where in it, and a swipeable row of small cards.
     The circle's news, notes and leaderboard live in the «الحلقة» tab. */
  /* ---------- several books at once: «رف فوق الكارت» (round 35, the owner's pick) ----------
     The books I'm reading now: the circle's (status «reading»), the one whose portion of mine is due first in front
     (ties: the newest), then my private books in progress (most recently read first). A private book counts once I
     started it (`last` past page 1, or any page read) and until I mark it finished. */
  const myReading = (b) => {
    const p = D.prog(b.id);
    return !!p && !p.finished && ((p.last || 1) > 1 || !!(p.seen && p.seen.length));
  };
  /* «رتّب كتبك» (owner, 2026-12-01): my own order of the books I'm reading, kept in my private doc
     (`priv.bookOrder` = ids, this circle only; nobody else's order changes). Books in it come first in that order;
     the others (a book added later, one never ordered) follow in their usual order, so a new book goes at the end. */
  const bookOrder = () => (S.priv && Array.isArray(S.priv.bookOrder) ? S.priv.bookOrder : []);
  V.orderBooks = (list) => {
    const ord = bookOrder();
    if (!ord.length) return list;
    const at = new Map(ord.map((id, i) => [id, i]));
    return list
      .map((b, i) => ({ b, i, k: at.has(b.id) ? at.get(b.id) : ord.length + i }))
      .sort((x, y) => x.k - y.k || x.i - y.i)
      .map((x) => x.b);
  };
  /* «اقرا معاهم» (2026-12-01): only the circle books I read with the circle (G.reads); the others wait on «كتبنا». */
  const homeBooks = () => {
    const circle = [...S.books.values()]
      .filter((b) => (b.status || 'reading') === 'reading' && G.reads(b))
      .map((b) => ({ b, due: (G.myCurrent(b) || {}).due || '9999' }))
      .sort((x, y) => x.due.localeCompare(y.due) || String(y.b.addedAt).localeCompare(String(x.b.addedAt)))
      .map((x) => x.b);
    return V.orderBooks(circle.concat(V.myBooks ? V.myBooks().filter(myReading) : []));
  };
  V.homeBooks = homeBooks;
  /* The sheet: the books I'm reading (the circle's and my own private ones), each with ↑ / ↓; «تمام» saves the
     order, «رجّع الترتيب العادي» forgets it (the book due first leads again). */
  V.actions['book-order'] = () => {
    let ids = homeBooks().map((b) => b.id);
    if (ids.length < 2) return;
    const row = (b, i, n) => `<li class="bo-row" data-id="${esc(b.id)}">
        <b class="bo-n">${L.num(i + 1)}</b><span class="bo-cv">${V.cover(b, 'xs')}</span>
        <span class="bo-t" dir="auto">${esc(b.title)}${D.isPrivate(b.id) ? ` <i class="bo-lock" title="${L('لوحدي', 'Just me', 'وحدي')}">${icon('lock')}</i>` : ''}</span>
        <span class="bo-mv"><button type="button" class="bo-b" data-mv="-1" ${i ? '' : 'disabled'} aria-label="${L(`طلّع ⁨${esc(b.title)}⁩ فوق`, `Move ${esc(b.title)} up`, `ارفع ⁨${esc(b.title)}⁩`)}">${icon('up')}</button><button type="button" class="bo-b" data-mv="1" ${i < n - 1 ? '' : 'disabled'} aria-label="${L(`نزّل ⁨${esc(b.title)}⁩ تحت`, `Move ${esc(b.title)} down`, `أنزل ⁨${esc(b.title)}⁩`)}">${icon('down')}</button></span>
      </li>`;
    const list = () => {
      const bs = ids.map((id) => D.book(id)).filter(Boolean);
      return bs.map((b, i) => row(b, i, bs.length)).join('');
    };
    V.sheet({
      title: L('رتّب كتبك', 'Order your books', 'رتّب كتبك'),
      html: `<p class="muted sm bo-lead">${L('الأهم عندك فوق. الترتيب ده ليك إنت بس، و«اليوم» و«كتبنا» بيمشوا عليه.', 'Your priorities on top. This order is only yours; Today and «Our books» follow it.', 'الأهم عندك في الأعلى. هذا الترتيب لك وحدك، و«اليوم» و«كتبنا» يتبعانه.')}</p>
        <ol class="bo-list" id="bo-list">${list()}</ol>
        ${bookOrder().length ? `<button type="button" class="btn ghost sm bo-reset" data-bo-reset>${L('رجّع الترتيب العادي', 'Back to the usual order', 'أعد الترتيب المعتاد')}</button>` : ''}
        <div class="row-btns foot"><button class="btn big full" data-bo-save>${icon('check')}${L('تمام', 'Done', 'تم')}</button></div>`,
      onMount: (body, api) => {
        body.addEventListener('click', async (e) => {
          const mv = e.target.closest('[data-mv]');
          if (mv) {
            const id = mv.closest('.bo-row').dataset.id;
            const i = ids.indexOf(id);
            const j = i + +mv.dataset.mv;
            if (i < 0 || j < 0 || j >= ids.length) return;
            [ids[i], ids[j]] = [ids[j], ids[i]];
            const ol = body.querySelector('#bo-list');
            ol.innerHTML = list();
            const again = ol.querySelector(`.bo-row[data-id="${CSS.escape(id)}"] [data-mv="${mv.dataset.mv}"]:not([disabled])`) || ol.querySelector(`.bo-row[data-id="${CSS.escape(id)}"] .bo-b:not([disabled])`);
            if (again) again.focus();
            return;
          }
          const reset = e.target.closest('[data-bo-reset]');
          if (!reset && !e.target.closest('[data-bo-save]')) return;
          api.close();
          if (!D.canWrite()) return;
          try {
            // the books not shown now (finished, put off) keep their places after these
            const keep = bookOrder().filter((id) => !ids.includes(id));
            await D.privUpdate((cur) => Object.assign(cur, { bookOrder: reset ? [] : ids.concat(keep) }));
            U.toast(reset ? L('رجع الترتيب العادي', 'Back to the usual order', 'عاد الترتيب المعتاد') : L('اترتّبت كتبك', 'Your books are in order', 'رُتّبت كتبك'));
          } catch (err) {}
        });
      },
    });
  };
  /* The book on the card: the one picked on this phone (`homeBook:<circle>`) while it is still being read, else the
     first one (due first). */
  const hbKey = () => `homeBook:${(A.P && A.P.circle && A.P.circle() && A.P.circle().id) || ''}`;
  const shownBook = (list) => {
    const id = U.store.get(hbKey(), '');
    return list.find((b) => b.id === id) || list[0] || null;
  };
  // a tab and a swipe on the card both land here
  const pickBook = (id) => {
    U.store.set(hbKey(), id);
    raceOpen = false;
    V.render(); // in place: the page keeps its scroll, the strip its own (V.patch)
  };
  V.actions['home-book'] = (a) => pickBook(a.dataset.b);
  /* Where I am in a book, for its tab: late (how many), today's, ahead (today's done or not), all done, no plan,
     or a private book. */
  function bookState(b) {
    if (D.isPrivate(b.id)) return { k: 'my' };
    if (!G.wirds(b).length) return { k: 'none' };
    const w = G.myCurrent(b);
    if (!w) return { k: 'all' };
    const p = D.prog(b.id);
    const today = U.today();
    const doneToday = Object.values((p && p.done) || {}).some((t) => U.isoKey(t) === today);
    const bh = G.behind(b);
    if (bh.late.length) return { k: 'late', n: bh.late.length, doneToday };
    if (G.resting && G.resting(b)) return { k: 'rest', doneToday };
    const dd = U.diffDays(today, w.due);
    return { k: dd <= 0 ? 'today' : 'ahead', dd, doneToday };
  }
  const stateText = (s) =>
    s.k === 'my'
      ? L('بقراه لوحدي', 'Reading on my own', 'أقرؤه وحدي')
      : s.k === 'rest'
        ? L('الكتاب في استراحة', 'On a break', 'الكتاب في استراحة')
      : s.k === 'late'
        ? L(`متأخر ${L.count(s.n, 'wird')}`, `${s.n} behind`, `متأخر بـ${L.count(s.n, 'wird')}`)
        : s.k === 'today'
          ? L('ورد النهارده', "Today's portion", 'ورد اليوم')
          : s.k === 'ahead'
            ? s.doneToday
              ? L('خلّصت ورد النهارده', "Today's done", 'أنهيت ورد اليوم')
              : s.dd === 1
                ? L('ميعاده بكرة', 'Due tomorrow', 'موعده غدًا')
                : L(`قدامك ${L.count(s.dd, 'day')}`, `${L.count(s.dd, 'day')} to go`, `أمامك ${L.count(s.dd, 'day')}`)
            : s.k === 'all'
              ? L('خلّصت الأوراد', 'All portions done', 'أنهيت الأوراد')
              : L('لسه مفيش خطة', 'No plan yet', 'لا خطة بعد');
  // the mark on a tab's cover: a calm gold ⚡ when late (round 36: no red count; the tab's label still says how many
  // portions late), the gold star for today's, a green tick once today's is done (or all of them), a lock on a
  // private book; a book ahead has none
  const stateMark = (s) =>
    s.k === 'my' ? `<i class="hb-m my">${icon('lock')}</i>`
      : s.k === 'late' ? `<i class="hb-m pace" aria-hidden="true">${icon('bolt')}</i>`
      : s.k === 'rest' ? '<i class="hb-m rest" aria-hidden="true">⏸</i>'
        : s.k === 'today' && !s.doneToday ? '<i class="hb-m today"><span class="star8 xs"></span></i>'
          : s.doneToday || s.k === 'all' ? `<i class="hb-m ok">${icon('check')}</i>` : '';
  /* A tab per book above the card: a small cover with its mark, the title in two lines at most. The chosen one is
     lit like a chosen chip and a little wider. Up to three share the width; more slide sideways. */
  function bookTabs(list, cur) {
    return `<nav class="hb-tabs${list.length > 3 ? ' scroll' : ''}" role="tablist" aria-label="${L('الكتب اللي بقراها', 'Books I am reading', 'الكتب التي أقرؤها')}">
      ${list.map((b) => {
        const s = bookState(b);
        const on = b.id === cur.id;
        return `<button role="tab" aria-selected="${on}" class="hb-tab${on ? ' on' : ''} st-${s.k}" data-act="home-book" data-b="${esc(b.id)}" aria-label="${esc(b.title)} • ${stateText(s)}">
          <span class="hb-cv">${V.cover(b, 'xs')}${stateMark(s)}</span>
          <b class="hb-tt" dir="auto">${esc(b.title)}</b>
        </button>`;
      }).join('')}
    </nav>`;
  }
  // the strip keeps its sideways place when the page is drawn again (and the chosen tab comes into view)
  let tabsX = null;
  V.after = V.after || [];
  V.after.push((scr) => {
    const nav = scr.querySelector('.hb-tabs.scroll');
    if (!nav) return;
    if (!nav.hbWatch) {
      nav.hbWatch = true;
      nav.addEventListener('scroll', () => (tabsX = nav.scrollLeft), { passive: true });
    }
    if (tabsX != null && Math.abs(nav.scrollLeft - tabsX) > 1) nav.scrollLeft = tabsX;
    const on = nav.querySelector('.hb-tab.on');
    if (!on) return;
    const r = on.getBoundingClientRect();
    const c = nav.getBoundingClientRect();
    if (r.left < c.left - 1 || r.right > c.right + 1) {
      nav.scrollLeft += r.left < c.left ? r.left - c.left - 8 : r.right - c.right + 8;
      tabsX = nav.scrollLeft;
    }
  });
  /* A sideways pull on the card goes to the next / previous book in the strip (in Arabic a pull to the right brings
     the next one, as the race card's tabs; no wrap). The card follows the finger, springs back under the threshold,
     and the new book's card slides in from the side the old one went. The offset lives on #screen (`--hbx`), which
     V.patch never touches, so a live redraw mid-pull keeps it. Vertical scroll stays native (touch-action pan-y). */
  let hb = null; // the pull under way
  let hbSwiped = 0; // when a locked pull ended: the click it may leave behind is swallowed
  let hbSlide = 0; // the latest slide-in
  const hbCalm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const hbScr = () => document.getElementById('screen');
  const hbSet = (scr, x, o) => {
    scr.style.setProperty('--hbx', x + 'px');
    scr.style.setProperty('--hbo', o);
  };
  const hbOff = (scr) => {
    scr.classList.remove('hb-on', 'hb-ease');
    scr.style.removeProperty('--hbx');
    scr.style.removeProperty('--hbo');
  };
  const hbStep = (d, dx) => d.list[d.i + ((dx > 0) === d.rtl ? 1 : -1)];
  function hbBack() { // a short pull (or one taken away) springs back
    const d = hb;
    hb = null;
    if (!d || !d.on) return;
    hbSwiped = Date.now();
    const scr = hbScr();
    if (!scr || hbCalm()) return scr && hbOff(scr);
    scr.classList.add('hb-ease');
    hbSet(scr, 0, 1);
    setTimeout(() => { if (!(hb && hb.on)) hbOff(scr); }, 200);
  }
  document.addEventListener('touchstart', (e) => {
    if (hb && hb.on) return hbBack(); // a second finger
    hb = null;
    const t = e.touches[0];
    const card = e.target.closest && e.target.closest('#screen[data-route="home"] .hb-tabs ~ .hero');
    if (!card || e.touches.length !== 1 || e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (t.clientX < 24 || t.clientX > innerWidth - 24) return; // the phone's back gesture
    if ((V.sheets && V.sheets.length) || (A.R && A.R.isOpen && A.R.isOpen())) return;
    hb = { x: t.clientX, y: t.clientY, t0: Date.now(), dx: 0, on: false, w: card.offsetWidth || innerWidth };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!hb) return;
    if (e.touches.length !== 1) return hbBack();
    const dx = e.touches[0].clientX - hb.x;
    const dy = e.touches[0].clientY - hb.y;
    const scr = hbScr();
    if (!hb.on) {
      const ax = Math.abs(dx);
      const ay = Math.abs(dy);
      if (ax < 10 && ay < 10) return;
      if (ax <= ay * 1.4) return void (hb = null); // the page's scroll
      const list = homeBooks();
      if (list.length < 2 || !scr) return void (hb = null);
      hb.on = true;
      hb.list = list;
      hb.i = list.indexOf(shownBook(list));
      hb.rtl = document.documentElement.dir === 'rtl';
      scr.classList.remove('hb-ease', 'hb-in-l', 'hb-in-r');
      if (!hbCalm()) scr.classList.add('hb-on');
    }
    hb.dx = dx;
    if (hbCalm()) return;
    const x = hbStep(hb, dx) ? dx : Math.max(-32, Math.min(32, dx * 0.25)); // no book that way: it resists
    hbSet(scr, x, 1 - Math.min(Math.abs(x) / hb.w, 1) * 0.18);
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (!hb || !hb.on) return void (hb = null);
    if (e.cancelable) e.preventDefault(); // a pull that began on a button never presses it
    const d = hb;
    const dx = d.dx;
    const to = hbStep(d, dx);
    const ax = Math.abs(dx);
    const far = ax >= Math.min(96, d.w / 4) || (ax >= 40 && Date.now() - d.t0 < 260);
    const scr = hbScr();
    if (!to || !far || !scr || scr.dataset.route !== 'home' || (V.sheets && V.sheets.length)) return hbBack();
    hb = null;
    hbSwiped = Date.now();
    U.buzz('soft');
    hbOff(scr);
    pickBook(to.id);
    if (hbCalm()) return;
    // the new card comes in from the side the finger came from (drag right: from the left)
    const cls = dx > 0 ? 'hb-in-l' : 'hb-in-r';
    scr.classList.remove('hb-in-l', 'hb-in-r');
    void scr.offsetWidth;
    scr.classList.add(cls);
    const n = ++hbSlide;
    setTimeout(() => n === hbSlide && scr.classList.remove(cls), 260);
  }, { passive: false });
  document.addEventListener('touchcancel', () => hb && hbBack(), { passive: true });
  document.addEventListener('click', (e) => {
    if (Date.now() - hbSwiped > 400 || !e.target.closest || !e.target.closest('.hero')) return;
    hbSwiped = 0;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  V.screens.home = () => {
    // A circle with no book yet gets a short checklist; the game cards wait until there is something to read.
    const fresh = !S.books.size;
    const list = fresh ? [] : homeBooks();
    const cur = shownBook(list);
    const mine = !!cur && D.isPrivate(cur.id);
    const reading = list.filter((b) => !D.isPrivate(b.id));
    const primary = mine ? null : cur;
    // One order, one rhythm: the main card first (the read button is always the first thing to tap), then quiet
    // one-line rows (cheers, today's quests) that open in place or in a sheet, then who is where.
    // the page's title, like the other tabs: the greeting and the date (the top bar above is the same everywhere)
    // climb 52 r3: the Hijri date is a small pill beside the day, not a second fact joined with «•»
    const date = `<span>${esc(L.weekdayLong(U.today()))} ${esc(L.dayShort(U.today()))}</span>${V.showHijri && V.showHijri() && L.hijriShort ? `<span class="home-hj">${esc(L.hijriShort())}</span>` : ''}`;
    return `<div class="home simple">
      <header class="page-head home-hi"><h1 class="vh">${L('اليوم', 'Today')}</h1><p class="home-date">${date}${V.offBanner ? V.offBanner(primary) : ''}</p></header>
      <div class="home-main">
        ${A.Upd ? A.Upd.banner() : ''}
        ${V.sections('home', { primary, reading })}
        ${list.length > 1 ? bookTabs(list, cur) : ''}
        ${mine ? myCard(cur) : primary ? heroCard(primary) : fresh ? startList() : othersN() ? othersCard() : noBooks()}
        ${pokesBlock()}
        ${A.Sess && !fresh ? A.Sess.todayRow() : ''}
        ${D.canWrite() && !fresh ? questsRow(primary) : ''}
        ${primary && V.restStrip ? V.restStrip(primary) : ''}
        ${primary ? raceCard(primary, list.length > 1) : ''}
      </div>
    </div>`;
  };

  /* First steps of a new circle: add a book → make a plan → invite people, each ticked when done. The labels name
     the thing (their buttons say the verb); the plan waits for the book (dashed, a lock in its disc). The member's own
     character heads the card, the three stars around it. climb 52 r5: inviting can be done any time, so its disc
     holds the people icon, not a «٣» after the locked «٢». */
  function startList() {
    const canUp = D.canWrite();
    const people = D.memberIds().length;
    const steps = [
      // climb 52 r7: one line, «أول كتاب»; that it is a PDF is said on its button («ضيف PDF»), not on a line of its own
      { k: 'book', done: false, t: L('أول كتاب', 'First book', 'أول كتاب'), s: '', btn: canUp ? (c) => `<button class="btn sm ${c}" data-act="add-book">${icon('upload')}${L('ضيف PDF', 'Add a PDF', 'أضف PDF')}</button>` : null },
      { k: 'plan', done: false, wait: true, t: L('خطة الأوراد', 'Daily plan', 'خطة الأوراد'), s: '', btn: null }, // the lock says it waits for the book
      { k: 'invite', done: people > 1, t: L('صحاب الحلقة', 'Circle friends', 'أصدقاء الحلقة'), s: people > 1 ? L(`الحلقة فيها ${L.count(people, 'member')}`, `${people} members so far`, `في الحلقة ${L.count(people, 'member')}`) : '', btn: (c) => `<button class="btn sm ${c}" data-act="invite">${icon('share')}${people > 1 ? L('اعزم تاني', 'Invite more', 'ادعُ المزيد') : L('اعزم', 'Invite', 'ادعُ')}</button>` },
    ];
    const next = steps.find((x) => !x.done && !x.wait);
    const nDone = steps.filter((x) => x.done).length;
    const me = A.Play && A.Play.mascot ? A.Play.mascot(S.me, 'first-steps') : D.avatar(S.me, 'lg');
    return `<section class="card hero-empty first-steps">
      <div class="he-art fs-art" aria-hidden="true">${[0, 1, 2].map((i) => `<span class="star8 ${['gold', 'lapis', 'jade'][i]}"></span>`).join('')}<span class="fs-me">${me}</span></div>
      <h2>${L('يلا نبدأ الحلقة', "Let's get the circle going", 'لنبدأ الحلقة')}</h2>
      ${nDone ? `<p>${L(`${L.of(nDone, 3)} خلصت`, `${nDone} of 3 done`, `${L.of(nDone, 3)} تمّت`)}</p>` : ''}
      <ol class="sl-steps">${steps.map((x, i) => `<li class="sl-${x.k}${x.done ? ' done' : x.wait ? ' wait' : x === next ? ' now' : ' later'}">
          <span class="sl-n">${x.done ? icon('check') : L.num(i + 1)}</span>
          <span class="sl-t"><b>${x.t}</b>${x.s ? `<small>${x.s}</small>` : ''}</span>
          ${x.btn ? x.btn(x === next ? '' : 'ghost') : x.wait ? `<span class="sl-lock-t" aria-hidden="true"><i>${icon('lock')}</i></span>` : ''}</li>`).join('')}</ol>
    </section>
    <button type="button" class="hrow fs-shelf" data-act="bulk-shelf"><span class="fs-sh-ic">${icon('shelf')}</span><span class="fs-sh-t">${L('ضيف كتب قريتها', 'Add books I have read', 'أضف كتبًا قرأتها')}</span>${icon('fwd', 'flip-rtl fs-sh-go')}</button>`;
  }

  function noBooks() {
    const canUp = D.canWrite();
    return `<section class="card hero-empty">
      <div class="he-art" aria-hidden="true">${[0, 1, 2].map((i) => `<span class="star8 ${['gold', 'lapis', 'jade'][i]}"></span>`).join('')}</div>
      <h2>${S.books.size ? L('يلا نختار الكتاب الجاي', "Let's pick our next book", 'لنختر الكتاب التالي') : L('يلا نختار أول كتاب', "Let's pick our first book", 'لنختر أول كتاب')}</h2>
      <p>${L('ارفع كتاب PDF، قسّموه أوراد، وابدأوا تقرأوا سوا. ولحد ما الكتاب ييجي، ضيف الكتب اللي قريتها قبل كده لمكتبتك واكسب XP.', 'Upload a PDF, split it into daily portions and start reading together. Meanwhile, add books you have already read to your shelf and earn XP.', 'ارفع كتاب PDF، وقسّموه أورادًا، وابدؤوا القراءة معًا. وإلى أن يصل الكتاب، أضف الكتب التي قرأتها من قبل إلى مكتبتك واكسب XP.')}</p>
      <div class="row-btns center">${canUp ? `<button class="btn" data-act="add-book">${icon('upload')}${L('ضيف كتاب', 'Add a book', 'أضف كتابًا')}</button>` : ''}<button class="btn ghost" data-act="bulk-shelf">${icon('shelf')}${L('ضيف كتب قريتها', 'Add books I have read', 'أضف كتبًا قرأتها')}</button></div>
    </section>`;
  }

  /* The circle reads books but none of them with me (and no private book in progress), e.g. a friend who just
     joined. One book: the book itself (cover, title, where the circle is, who reads it) and «اقرا معاهم» as the
     card's one blue button. More: the count, then a row per book with its own «اقرا معاهم» (a lapis pill, as in the
     one-time sheet), and «شوف كتبنا» for the rest. */
  const othersOf = () => [...S.books.values()].filter((b) => (b.status || 'reading') === 'reading' && !G.reads(b));
  const othersN = () => othersOf().length;
  const OE_ROWS = 4;
  const whereLine = (b) => {
    const w = G.groupCurrent(b);
    if (!w) return b.pages ? L.count(b.pages, 'page') : '';
    return L(`الحلقة في الورد ${L.num(w.n)} • ص ${L.num(w.from)}–${L.num(w.to)}`, `The circle is on portion ${w.n} • p. ${w.from}–${w.to}`, `الحلقة في الورد ${L.num(w.n)} • ص ${L.num(w.from)}–${L.num(w.to)}`);
  };
  const joinLbl = (b) => L(`اقرا ⁨${esc(b.title)}⁩ معاهم`, `Read ${esc(b.title)} with them`, `اقرأ ⁨${esc(b.title)}⁩ معهم`);
  function othersCard() {
    const bs = othersOf();
    const n = bs.length;
    const can = D.canWrite();
    if (n === 1) {
      const b = bs[0];
      const where = whereLine(b);
      return `<section class="card hero-empty others-empty oe-one">
      <h2>${L('الحلقة بتقرا كتاب', 'The circle is reading a book', 'الحلقة تقرأ كتابًا')}</h2>
      <button class="oe-book" data-go="book-${esc(b.id)}">${V.cover(b, 'sm')}
        <span class="oe-t"><b class="t-title" dir="auto">${esc(b.title)}</b>${b.author ? `<small dir="auto">${esc(b.author)}</small>` : ''}${where ? `<small class="oe-w">${icon('calendar')}<span>${where}</span></small>` : ''}${V.readerFaces ? V.readerFaces(b) : ''}</span>
      </button>
      ${can ? `<button class="btn big full oe-join" data-act="book-join" data-b="${esc(b.id)}" aria-label="${joinLbl(b)}">${icon('users')}${L('اقرا معاهم', 'Read with them', 'اقرأ معهم')}</button>` : ''}
      <button class="${can ? 'lnk sm' : 'btn'} oe-see" data-go="book-${esc(b.id)}">${L('شوف الكتاب', 'See the book', 'اطّلع على الكتاب')}</button>
    </section>`;
    }
    const rows = bs.slice(0, OE_ROWS);
    return `<section class="card hero-empty others-empty">
      <h2>${L(`الحلقة بتقرا ${L.count(n, 'book')}`, `The circle is reading ${n} books`, `الحلقة تقرأ ${L.count(n, 'book')}`)}</h2>
      <p>${L('اختار اللي هتقراه معاهم', 'Pick the ones you will read with them', 'اختر ما ستقرؤه معهم')}</p>
      <ul class="bj-list oe-list">${rows
        .map((b) => `<li class="bj-row"><button class="oe-main" data-go="book-${esc(b.id)}">${V.cover(b, 'xs')}<span class="bj-t"><b dir="auto">${esc(b.title)}</b>${V.readerFaces ? V.readerFaces(b) : ''}</span></button>${can ? `<button type="button" class="pill bj-in" data-act="book-join" data-b="${esc(b.id)}" aria-label="${joinLbl(b)}">${L('اقرا معاهم', 'Read with them', 'اقرأ معهم')}</button>` : ''}</li>`)
        .join('')}</ul>
      <div class="row-btns center"><button class="btn ghost" data-go="books">${icon('books')}${n > rows.length ? L(`شوف كتبنا (${L.num(n - rows.length)} كمان)`, `See our books (${n - rows.length} more)`, `اطّلع على كتبنا (${L.num(n - rows.length)} أخرى)`) : L('شوف كتبنا', 'See our books', 'اطّلع على كتبنا')}</button></div>
    </section>`;
  }

  // a long title steps down in size on the card beside the cover (owner, 2026-12-06): «منهجية التعامل مع المخالفين»
  // took two big lines
  const heroT = (t) => {
    const n = Array.from(String(t || '')).length;
    return n > 34 ? ' ht-l' : n > 18 ? ' ht-m' : '';
  };

  /* A private book on the card: the same card with what fits a book without a plan — cover, title, «لوحدي» and ٪,
     one read button. No path, no late row, and no «مين وصل فين» under it (nobody else sees it). The button opens it
     like the shelf's (`my-read`): when its file is on another device, picking the file here comes first. */
  function myCard(b) {
    const p = D.prog(b.id);
    const last = (p && p.last) || 1;
    const pct = Math.round(G.readPct(b, p) * 100); // its own pages (round 37); read outside the app too (round 44)
    if (D.localBook(b.id) === undefined && !(b.parts || []).length) D.checkLocalBooks([b.id]).then((changed) => changed && V.render());
    const away = !!(V.myFileAway && V.myFileAway(b));
    return `<section class="card wcard hero my-hero">
      <div class="hero-top">
        <button class="hero-cover" data-act="my-read" data-b="${esc(b.id)}" aria-label="${esc(b.title)}">${V.cover(b, 'hero')}</button>
        <div class="hero-info">
          <span class="tag my">${icon('lock')}${L('لوحدي', 'On my own', 'وحدي')}${pct ? `<span class="tag-pct">${L.num(pct)}${L.isAr() ? '٪' : '%'}</span>` : ''}</span>
          <h2 class="book-t${heroT(b.title)}" dir="auto"><button data-act="my-read" data-b="${esc(b.id)}">${esc(b.title)}</button></h2>
          ${b.author ? `<p class="muted" dir="auto">${esc(b.author)}</p>` : ''}
          ${away ? `<p class="hi-sub my-away">${icon('info')}<span>${L('الملف على جهاز تاني', 'The file is on another device', 'الملف على جهاز آخر')}</span></p>` : ''}
        </div>
      </div>
      <div class="hero-acts">${away
        ? `<label class="btn big cta">${icon('upload')}${L('اختار الملف وكمّل', 'Pick the file and go on', 'اختر الملف وتابِع')}<input type="file" accept="application/pdf,.pdf" data-repick="${esc(b.id)}" hidden></label>`
        : `<button class="btn big cta" data-act="my-read" data-b="${esc(b.id)}">${last > 1 ? L(`كمّل من ص ${L.num(last)}`, `Continue from p. ${last}`, `تابِع من ص ${L.num(last)}`) : L('ابدأ القراية', 'Start reading', 'ابدأ القراءة')}${icon('play', 'flip-rtl')}</button>`}
      </div>
    </section>`;
  }

  /* The hero's forecast in one line: «هتخلّص الكتاب يوم ١٥ نوفمبر • قبل الخطة بيوم» (as on the book page). */
  function heroForecast(b) {
    const f = G.forecast(b);
    if (!f) return '';
    const cmp = G.forecastCompare(f);
    return `<p class="fcast hero-fc${f.diff != null && f.diff < 0 ? ' behind' : ''}">${icon('flag')}<span>${G.forecastShort(f)}${cmp ? `<span class="hi-dot"> • </span><small>${cmp}</small>` : ''}</span></p>`;
  }

  function heroCard(b) {
    const ws = G.wirds(b);
    const prog = D.prog(b.id);
    const w = G.myCurrent(b);
    const last = (prog && prog.last) || 1;
    const pct = Math.round(G.readPct(b, prog) * 100); // the book's own pages (round 37); as «الكتاب كله» (round 44)
    // round 36: the card with a plan has no «بنقراه سوا» tag (the ٪ is a quiet chip on the portion's line); the
    // no-plan card keeps it
    const head = (lines, tag) => `<div class="hero-top">
        <button class="hero-cover" data-go="book-${esc(b.id)}" aria-label="${L('صفحة الكتاب', 'Book page')}">${V.cover(b, 'hero')}</button>
        <div class="hero-info">
          ${tag ? `<span class="tag">${L('بنقراه سوا', 'Reading together', 'نقرؤه معًا')}${pct ? `<span class="tag-pct">${L.num(pct)}${L.isAr() ? '٪' : '%'}</span>` : ''}</span>` : ''}
          <h2 class="book-t${heroT(b.title)}" dir="auto"><button data-go="book-${esc(b.id)}">${esc(b.title)}</button></h2>
          ${lines}
        </div>
      </div>`;
    if (!ws.length) {
      return `<section class="card wcard hero">${head(`${b.author ? `<p class="muted" dir="auto">${esc(b.author)}</p>` : ''}<p class="hi-sub">${L('لسه مفيش خطة. قسّموه أوراد عشان كل واحد يعرف هيقرأ إيه وإمتى.', 'No plan yet. Split it into portions so everyone knows what to read and when.', 'لا توجد خطة بعد. قسّموه أورادًا ليعرف كل واحد ماذا سيقرأ ومتى.')}</p>`, true)}
        ${heroForecast(b)}
        <div class="hero-acts">${V.canPlan(b) ? `<button class="btn big" data-act="plan" data-b="${esc(b.id)}">${icon('calendar')}${L('اعمل خطة', 'Make a plan', 'ضع خطة')}</button>` : ''}<button class="btn big${V.canPlan(b) ? ' ghost' : ''}" data-act="read" data-b="${esc(b.id)}">${icon('play', 'flip-rtl')}${last > 1 ? L(`كمّل من ص ${L.num(last)}`, `Continue from p. ${last}`, `تابِع من ص ${L.num(last)}`) : L('ابدأ القراية', 'Start reading', 'ابدأ القراءة')}</button></div>
      </section>`;
    }
    if (!w) {
      const fin = prog && prog.finished;
      return `<section class="card wcard hero">${head(`<p class="hi-w">${L('خلّصت كل الأوراد!', 'All portions done!', 'أنهيت كل الأوراد!')}</p><p class="hi-sub">${fin ? L('وخلّصت الكتاب كمان. شجّع الباقيين 👏', 'And you finished the book. Cheer the others on 👏', 'وأنهيت الكتاب أيضًا. شجّع الآخرين 👏') : L('فاضل تعلّم إنك خلّصت الكتاب', 'Mark the book as finished', 'بقي أن تعلّم أنك أنهيت الكتاب')}</p>`)}
        <div class="hero-acts">${!fin && D.canWrite() ? `<button class="btn big" data-act="finish-book" data-b="${esc(b.id)}">${icon('trophy')}${L('خلّصت الكتاب', 'I finished the book', 'أنهيت الكتاب')}</button>` : ''}<button class="btn ghost big" data-go="book-${esc(b.id)}">${L('صفحة الكتاب', 'Book page')}</button></div>
        ${bookBar(b, ws, null, false)}
      </section>`;
    }
    const total = w.to - w.from + 1;
    const seen = U.rangesCountIn(G.seenOut(prog), w.from, w.to); // read here or outside the app (round 44)
    const left = Math.max(0, total - seen);
    // my place when I'm already past this portion (read elsewhere, then «وقفت هنا»): «كمّل من ص ٥٠», never back to its start
    // my place before this portion, put there after my last «خلّصته» (moved back by hand to read again, «كمّل من هنا»
    // on an earlier page, or reading the pages before my start with the circle): Today goes on from there, «كمّل من ص
    // ٤٠». A mark made after it wins: the portions it settled are behind me (owner, 2026-12-08: a mark means I read
    // what comes before it).
    const pl = S.priv && S.priv.place && S.priv.place[b.id];
    const here = G.myPlace(b);
    const lastMark = Object.values((prog && prog.done) || {}).filter(Boolean).sort().pop() || '';
    const since = [lastMark, (prog && prog.from && prog.from.at) || ''].sort().pop();
    // put there by hand («وقفت هنا», «كمّل من هنا»), or a page outside the portions I marked done (not the last page of
    // a portion I just marked); a line's own marks share its time
    const inDone = (q) => U.rangesHas((prog && prog.doneP) || [], q) || ws.some((x) => prog && prog.done && prog.done[x.id] && q >= x.from && q <= x.to);
    // a page only opened (nothing read on it or just before it) is not a place to go on from
    const readNear = (q) => U.rangesHas((prog && prog.seen) || [], q) || U.rangesHas((prog && prog.seen) || [], q - 1);
    const meant = pl && (pl.manual || pl.hand || (!inDone(here) && readNear(here)));
    const startAt = meant && pl.p === here && here > 0 && here < w.from && (pl.at || '') >= since ? here : G.resumeAt(b, w);
    const st = G.wirdStatus(b, w);
    const bh = G.behind(b);
    const behind = bh.late.length > 0;
    // ONE status line, about this portion only; how far behind lives in «خطة اللحاق». climb 52 r2: one fact, the
    // pages left («فاضل صفحتين»); how long it takes is in the portion's sheet (it clashed with «مستعجل؟ ٥ دقايق»)
    const sub = left
      ? L(`فاضل ${L.count(left, 'page')}`, `${left} page${left > 1 ? 's' : ''} left`, `بقي ${L.count(left, 'page', 'nom')}`)
      : L('قريت صفحاته كلها', 'You read every page', 'قرأت صفحاته كلها');
    // climb 52: two facts at most (how much, how long); when it is due lives in the portion's sheet and the plan
    // (late is never said on the card). A book on a break after «بداية جديدة» (round 36): the line says only when it
    // comes back.
    const rest = !behind && G.resting ? G.resting(b) : null;
    const dueTxt = rest ? L(`استراحة لحد ${L.day(rest.until)}`, `On a break until ${L.day(rest.until)}`, `استراحة حتى ${L.day(rest.until)}`) : '';
    const ready = bh.readyToMark;
    /* Behind (round 36, Neon's «خطوتك دلوقتي»): no «متأخر» and no red on the card. ONE calm lapis row under
       «خلّصته / مستعجل؟» says where the circle is («🚩 الحلقة في الورد ٢٧», or «الخطة في الورد ٢٧» when the whole
       circle is behind the plan) + «خطة اللحاق ›»; the whole row opens the sheet, which says how many portions and
       holds the rest. Portions already read elsewhere keep their green «علّم … خلصوا» in the row. */
    const cp = circlePlace(b, ws);
    const grp = bh.group;
    const planOver = !grp || grp.due < U.today(); // every portion's day has passed: no «where the circle is»
    const cuGo = `<span class="cu-go">${L('خطة اللحاق', 'Catch-up plan', 'خطة اللحاق')}${icon('fwd', 'flip-rtl')}</span>`;
    const where = planOver
      ? L('ماشي بخطوتك', 'Going at your pace', 'تمضي على مهلك')
      : cp && cp.late
        ? L(`الخطة في الورد ${L.num(grp.n)}`, `The plan is on portion ${grp.n}`, `الخطة في الورد ${L.num(grp.n)}`)
        : L(`الحلقة في الورد ${L.num(grp.n)}`, `The circle is on portion ${grp.n}`, `الحلقة في الورد ${L.num(grp.n)}`);
    const catchRow = behind && !G.bookOffToday(b) // no push to catch up on a day off (the circle's or this book's own)
      ? ready.length > 1
        ? `<div class="hrow cu-row ready">
            <button class="btn jade sm" data-act="mark-wirds" data-b="${esc(b.id)}" data-ws="${esc(ready.map((x) => x.id).join(','))}">${icon('check')}${L(`علّم الأوراد ${L.num(ready[0].n)}–${L.num(ready[ready.length - 1].n)} خلصوا`, `Mark portions ${ready[0].n}–${ready[ready.length - 1].n} done`, `علّم أنك أنهيت الأوراد ${L.num(ready[0].n)}–${L.num(ready[ready.length - 1].n)}`)}</button>
            <button class="cu-open" data-act="catch-up" data-b="${esc(b.id)}">${cuGo}</button></div>`
        : `<button class="hrow cu-row" data-act="catch-up" data-b="${esc(b.id)}">
            <span class="cu-ic">${icon(cp && cp.late && !planOver ? 'calendar' : 'flag')}</span><b class="cu-t">${where}</b>${cuGo}</button>`
      : '';
    /* E (round 44): my place («وقفت هنا» / where I read) is past whole portions not marked done and none is late
       (read on paper, say): the same green row, «علّم الأوراد ٣–٥ خلصوا». A tap does what «أيوه» does in the
       reader for the pages up to my place (V.markOutside: those portions done, the rest of the pages outside). */
    // only a place put on purpose («وقفت هنا» by hand, «كمّل من هنا»), never a page only opened (`prog.last`): a skim to
    // the end would offer the whole book (owner, 2026-12-08; council-faces)
    const pl0 = S.priv && S.priv.place && S.priv.place[b.id];
    const myPlace = pl0 && (pl0.manual || pl0.hand) ? +pl0.p || 0 : 0;
    const outPlan = !catchRow && !behind && D.canWrite() && V.outsidePlan && myPlace - 1 >= w.to ? V.outsidePlan(b, w.from, myPlace - 1, prog) : null;
    // only when one of them wasn't read in the app: a portion read here has its own «خلّصته» (owner, 2026-12-03)
    const outRow = outPlan && outPlan.whole.some((x) => !G.readHere(prog, x))
      ? `<div class="hrow cu-row ready out-row"><button class="btn jade sm" data-act="mark-out" data-b="${esc(b.id)}" data-x="${w.from}" data-y="${myPlace - 1}">${icon('check')}${V.markWordsLbl(outPlan.whole)}</button></div>`
      : '';
    // reading from the start at my own pace (or portions from before I joined): when two a day catch the circle up;
    // while the catch-up row shows, that line is in its sheet
    const s0 = G.startOf(b);
    const slowLine = !catchRow && (s0.k === 'slow' || st === 'pre' || st === 'skip') ? V.catchUpLine(b) : '';
    // Beside the cover three lines: the title; the portion, its pages and a quiet ٪ chip; ONE status line (how much,
    // how long). The chapter lives in the portion's sheet, the finish-date forecast on the book page. Then one
    // full-width read button and a quiet row of two text buttons: «خلّصته» and «مستعجل؟». climb 52 r5: the
    // whole-book bar and its line come last, a quiet tile at the card's foot, so the button follows the book at once.
    const extra = `${G.gapDay(b) ? `<p class="hi-gap">🔄 ${behind ? L('النهارده يوم تعويض: الحق اللي فاتك', 'Today is a catch-up day: catch up', 'اليوم يوم تعويض: الحق ما فاتك') : L('النهارده يوم تعويض: مفيش ورد جديد', 'Today is a catch-up day: no new portion', 'اليوم يوم تعويض: لا ورد جديد')}</p>` : ''}${slowLine ? `<p class="hi-slow">${icon('flag')}<span>${slowLine}</span></p>` : ''}`;
    return `<section class="card wcard hero${behind ? ' behind' : ''}">
      ${head(`<p class="hi-w"><span>${L(`الورد ${L.num(w.n)} • ص ${L.num(w.from)}–${L.num(w.to)}`, `Portion ${w.n} • p. ${w.from}–${w.to}`)}</span></p>
        <p class="hi-sub hi-st">${icon(dueTxt ? 'clock' : 'file')}<span>${dueTxt ? `<b class="due ${st}">${dueTxt}</b>` : sub}</span></p>`)}
      ${extra ? `<div class="hi-meta">${extra}</div>` : ''}
      <div class="hero-acts">
        <button class="btn big cta" data-act="read" data-b="${esc(b.id)}" data-p="${startAt}" data-wird="1">${startAt !== w.from ? L(`كمّل من ص ${L.num(startAt)}`, `Continue from p. ${startAt}`, `تابِع من ص ${L.num(startAt)}`) : L('يلا نقرأ', 'Start reading', 'لنقرأ')}${icon('play', 'flip-rtl')}</button>
      </div>
      <div class="hero-more">
        ${D.canWrite() ? `<button class="lnk sm hero-done" data-act="mark-wird" data-b="${esc(b.id)}" data-w="${esc(w.id)}">${icon('check')}<span>${L('خلّصته', 'Done', 'أنهيته')}</span></button>` : ''}
        <button class="lnk sm hero-quick" data-act="read-quick" data-b="${esc(b.id)}" data-p="${startAt}" data-wird="1">${icon('clock')}${L(`مستعجل؟ ${L.count(5, 'minute')}`, 'In a hurry? 5 minutes', `مستعجل؟ ${L.count(5, 'minute')}`)}</button>
      </div>
      ${catchRow}${outRow}
      ${bookBar(b, ws, w, behind, cp, pct)}
    </section>`;
  }

  /* Where the circle really is in a book: the portion the middle member (of those who started it) is on. `late`
     when that is 3+ portions behind the calendar and most of them are that far behind (Fable's note, notes36): then
     «الحلقة في الورد ٢٧» would be untrue, it is the plan that is there. */
  V.circlePlace = (b, ws = G.wirds(b)) => circlePlace(b, ws);
  function circlePlace(b, ws) {
    if (ws.length < 2) return null;
    const today = U.today();
    const past = ws.filter((w) => w.due < today).length; // portions the calendar says are over
    const ms = G.readers(b) // only who reads this book with the circle («اقرا معاهم»)
      .map((u) => {
        const p = D.prog(b.id, u);
        const done = (p && p.done) || {};
        const ci = ws.findIndex((w) => !done[w.id]);
        return { ci: ci < 0 ? ws.length : ci, started: !!(p && (Object.keys(done).length || (p.seen && p.seen.length))) };
      })
      .filter((x) => x.started);
    if (!ms.length) return null;
    const order = ms.map((x) => x.ci).sort((x, y) => x - y);
    const k = Math.min(order[Math.floor((order.length - 1) / 2)], ws.length - 1);
    const far = ms.filter((x) => past - x.ci >= 3).length;
    return { k, late: past - k >= 3 && far * 2 > ms.length };
  }

  /* The whole book in one bar (round 36, Fable's «المشوار»; it took the dots' place): green for the pages I read with
     my face at its end, everyone else's face where their pages read end (owner, 2026-12-08: the ٪ chip's measure), and
     «✓ مع الحلقة» under it when I'm with the circle. A tap opens the book page, as the dots did. */
  function bookBar(b, ws, w, behind, cp, pct) {
    if (ws.length < 2) return '';
    const doneN = ws.filter((x) => /done/.test(G.wirdStatus(b, x))).length;
    // owner, 2026-12-08: one ruler, the book's own pages (G.span), and one measure, the pages each one read (G.readPct,
    // the ٪ chip beside it): my green and every face end where that reaches, so the faces keep the ٪'s order. Where
    // someone started with the circle, or a page only opened, moves nobody.
    const rd = (u) => G.readPct(b, D.prog(b.id, u));
    const pos = (f) => Math.round(Math.min(1, Math.max(0, f)) * 1000) / 10;
    const meF = rd(S.me);
    const spanN = G.span(b).n;
    const grp = G.groupCurrent(b);
    const gi = grp ? ws.indexOf(grp) : -1;
    const planOver = !grp || grp.due < U.today();
    if (cp === undefined) cp = circlePlace(b, ws);
    // the circle's mark: where the plan is, or where the members really are when the whole circle is behind it
    const ci = cp && cp.late ? cp.k : planOver ? -1 : gi;
    const wi = w ? ws.indexOf(w) : ws.length;
    // with the circle: on time and at or past its portion, or (the whole circle behind the plan) where they really are
    const withCircle = !!w && ci >= 0 && wi >= ci && (cp && cp.late ? true : !behind);
    // everyone else reading it, each at the portion they are on (owner, 2026-12-01: in place of the one 👥 mark,
    // which left the circle a puzzle); three faces at most in one spot and «+N»
    const pts = [];
    const ahead = [], level = [], back = [];
    for (const u of G.readers(b)) {
      if (u === S.me) continue;
      const f = rd(u);
      const d = Math.round((f - meF) * spanN); // pages read more than me
      pts.push({ u, k: pos(f) });
      (d > 0 ? ahead : d < 0 ? back : level).push([u, d]);
    }
    /* climb 52 r2: faces closer than about 20px (7% of a phone's track) share one spot, fanned 13px apart, so no face
       hides under another; a spot that close to my mark sits beside it, on the side where they really are (or the
       side with room at the track's ends), my bigger face on top. */
    const NEAR = 7;
    const M = pos(meF);
    const spots = [];
    for (const p of pts.sort((x, y) => x.k - y.k)) {
      const g = spots[spots.length - 1];
      if (g && p.k - g.k0 < NEAR) (g.us.push(p.u), (g.k1 = p.k));
      else spots.push({ k0: p.k, k1: p.k, us: [p.u] });
    }
    const others = spots
      .map((g) => {
        const k = Math.round(((g.k0 + g.k1) / 2) * 10) / 10;
        const near = Math.abs(k - M) < NEAR;
        const side = !near ? '' : M < NEAR ? ' with-me ahead' : M > 100 - NEAR ? ' with-me' : k > M ? ' with-me ahead' : ' with-me';
        return `<b class="wb-o${side}" style="--x:${k}%${near ? `;--m:${M}%` : ''}">${g.us.slice(0, 3).map((u) => D.avatar(u, 'xs')).join('')}${g.us.length > 3 ? `<i>+${L.num(g.us.length - 3)}</i>` : ''}</b>`;
      })
      .join('');
    const who = whoLine(ahead, level, back);
    // climb 52: who is ahead of me / behind me is in the bar's label (read aloud) and in «مين وصل فين» right under the
    // card. today-o-2 (owner): no «N أوراد ورا ضهرك» under the bar in any state; the bar draws no mark for the circle
    // (the others' faces took the 👥 mark's place), so «✓ مع الحلقة» stays as the only thing under it, and nothing
    // (no empty row) when I'm not with the circle
    const circleT = ci >= 0 ? L(`الحلقة في الورد ${L.num(ci + 1)}`, `The circle is on portion ${ci + 1}`, `الحلقة في الورد ${L.num(ci + 1)}`) : '';
    const label = `${who ? `${who.replace(/<[^>]+>/g, '')} • ` : ''}${L(`الأوراد: ${L.num(doneN)} من ${L.num(ws.length)} خلصوا`, `Portions: ${doneN} of ${ws.length} done`, `الأوراد المنتهية: ${L.num(doneN)} من ${L.num(ws.length)}`)}${circleT ? ` • ${circleT}` : ''}`;
    return `<button class="wbar" data-go="book-${esc(b.id)}" aria-label="${label}">
      <span class="wb-row"><span class="wb-track" aria-hidden="true"><i class="wb-fill" style="width:${M}%"></i>${others}<b class="wb-me" style="--x:${M}%">${D.avatar(S.me, 'xs')}</b></span>${pct ? `<span class="pct-chip">${L.num(pct)}${L.isAr() ? '٪' : '%'}</span>` : ''}</span>
      ${withCircle ? `<span class="wb-cap" aria-hidden="true"><small>${icon('check')}${L('مع الحلقة', 'With the circle', 'مع الحلقة')}</small></span>` : ''}
    </button>`;
  }
  /* climb 52 r4: NEAR (7% of the track) is about 19px on a phone, so a face 20–26px from mine still hid part of it
     (عمر's lion under my owl). Once drawn, the track's real width decides: a spot whose centre is under 26px from mine
     moves beside my mark too, on the side where it really is (the side with room at the track's ends); mine stays on
     top. Every face stays on the bar (owner's pick). */
  V.after.push((scr) => {
    for (const tr of scr.querySelectorAll('.wbar .wb-track')) {
      const me = tr.querySelector('.wb-me');
      const tw = tr.clientWidth;
      if (!me || !tw) continue;
      const M = parseFloat(me.style.getPropertyValue('--x')) || 0;
      const at = (k) => Math.min(tw - 12, Math.max(12, (k / 100) * tw)); // the CSS keeps faces 12px inside the ends
      const m = at(M);
      // final-p-4: 26px still left عمر's lion under my owl at 26px. A spot moves beside my mark when its faces (with
      // their 2px rings) come within 3px of mine: my radius + its half width + the rings + 3px (31px for one face);
      // the CSS then draws it 21px from my centre, so both show whole, mine on top
      const rm = me.offsetWidth / 2 + 2;
      for (const o of tr.querySelectorAll('.wb-o:not(.with-me)')) {
        const k = parseFloat(o.style.getPropertyValue('--x')) || 0;
        const near = rm + o.offsetWidth / 2 + 2 + 3;
        if (Math.abs(at(k) - m) >= near) continue;
        const ahead = m < near ? true : m > tw - near ? false : k >= M;
        o.classList.add('with-me');
        o.classList.toggle('ahead', ahead);
        o.style.setProperty('--m', M + '%');
      }
    }
  });
  /* «⁨سارة⁩ قدامك بـ٣ صفحات • ٢ وراك»: who is ahead of me, with me and behind me in a book, by the page reached. */
  function whoLine(ahead, level, back) {
    if (!ahead.length && !level.length && !back.length) return '';
    const nm = (u) => `⁨${esc(D.name(u))}⁩`;
    const by = (d) => (d === 1 ? L('بصفحة', 'by a page', 'بصفحة') : L(`ب${d === 2 ? '' : 'ـ'}${L.count(d, 'page')}`, `by ${L.count(d, 'page')}`, `بـ${L.count(d, 'page')}`));
    const parts = [];
    if (!ahead.length) parts.push(`<b>${L('مفيش حد قدامك', 'No one is ahead of you', 'لا أحد أمامك')}</b>`);
    else if (ahead.length === 1) parts.push(`<b>${L(`${nm(ahead[0][0])} قدامك ${by(ahead[0][1])}`, `${nm(ahead[0][0])} is ahead ${by(ahead[0][1])}`, `${nm(ahead[0][0])} أمامك ${by(ahead[0][1])}`)}</b>`);
    else parts.push(`<b>${L(`${L.num(ahead.length)} قدامك`, `${ahead.length} ahead of you`, `${L.num(ahead.length)} أمامك`)}</b>`);
    if (level.length === 1) parts.push(L(`${nm(level[0][0])} معاك`, `${nm(level[0][0])} is with you`, `${nm(level[0][0])} معك`));
    else if (level.length) parts.push(L(`${L.num(level.length)} معاك`, `${level.length} with you`, `${L.num(level.length)} معك`));
    if (back.length === 1) parts.push(L(`${nm(back[0][0])} وراك`, `${nm(back[0][0])} is behind you`, `${nm(back[0][0])} خلفك`));
    else if (back.length) parts.push(L(`${L.num(back.length)} وراك`, `${back.length} behind you`, `${L.num(back.length)} خلفك`));
    return parts.join(' • ');
  }

  /* Where everyone is inside the current portion: a track from its first page to its last.
     o.sheet (climb 53 [R1]): the same card inside the book page's «مين وصل فين» sheet (the old «التقدّم» tab): every
     row shown, a nudge or cheer per member, its own tab (sheetTab), no header (the sheet has the title). */
  function raceCard(b, named, o = {}) {
    const sheet = !!o.sheet;
    const mine = G.reads(b) ? G.myCurrent(b) : null; // a book I don't read: the circle's portion
    const grp = G.groupCurrent(b);
    const iAmBehind = !!(mine && grp && mine.n < grp.n);
    const w = iAmBehind ? grp : mine || grp;
    const members = G.readers(b); // «اقرا معاهم»: the members reading this book, not the whole circle
    if (sheet && (!w || !members.length))
      return `<p class="muted rc-none">${!w ? L('لما تتعمل خطة هتشوفوا هنا مين خلّص أنهي ورد.', 'Once there is a plan you will see who finished which portion here.', 'عندما توضع خطة، سترون هنا من أنهى أي ورد.') : L('محدش بيقرا الكتاب ده لسه.', 'No one is reading this book yet.', 'لا أحد يقرأ هذا الكتاب بعد.')}</p>`;
    if (!w) return '';
    if (members.length < 2 && !sheet) {
      // a circle of one that fell behind gets the fresh start offer here too (round 36)
      const fresh = V.freshCard ? V.freshCard(b) : '';
      // others in the circle, none of them in this book (yet): they join from the book's page; or bring a friend to
      // this very book (an invite that lands on it, invite.js)
      if (D.memberIds().length > 1)
        return `<section class="card race solo">${icon('users')}<div><b>${L('إنت لوحدك في الكتاب ده لحد دلوقتي', "You're the only one reading this book so far", 'أنت وحدك في هذا الكتاب حتى الآن')}</b><p class="muted sm">${L('أول ما حد من الحلقة يدوس «اقرا معاهم» هتشوفوا هنا مين وصل فين.', 'Once someone in the circle taps «Read with them», you will see who is where here.', 'حين يضغط أحد من الحلقة «اقرأ معهم» سترون هنا أين وصل كل واحد.')}</p></div><button class="btn sm ghost rs-inv" data-act="invite" data-b="${esc(b.id)}">${icon('share')}${L('اعزم صاحب', 'Invite a friend', 'ادعُ صديقًا')}</button></section>${fresh}`;
      return `<section class="card race solo">${icon('users')}<div><b>${L('القراية أحلى مع حد', 'Reading is better together', 'القراءة أجمل مع الآخرين')}</b><p class="muted sm">${L('اعزم صحابك أو عيلتك، وشوفوا مين وصل فين في الورد.', 'Invite friends or family and see who is where in each portion.', 'ادعُ أصدقاءك أو عائلتك، وشاهدوا أين وصل كل واحد في الورد.')}</p></div><button class="btn sm rs-inv" data-act="invite" data-b="${esc(b.id)}">${icon('share')}${L('ادعُ', 'Invite')}</button></section>${fresh}`;
    }
    const total = w.to - w.from + 1;
    const live = new Map(D.readingNow(b.id).map((x) => [x.uid, x.p]));
    const rows = members.map((uid) => {
      const p = D.prog(b.id, uid);
      const done = !!(p && p.done && p.done[w.id]);
      // pages read inside the portion (owner, 2026-12-08; council-faces): never the page open now or `prog.last`, which
      // move without reading; «ص N» is the last page read in it. The open page only lights the dot and «اقرا مع».
      const rr = G.readRanges(b, p);
      const got = U.rangesCountIn(rr, w.from, w.to);
      const at = got ? Math.max(...rr.filter((x) => x[0] <= w.to && x[1] >= w.from).map((x) => Math.min(x[1], w.to))) : 0;
      const f = done ? 1 : U.clamp(got / total, 0, 0.94);
      const started = done || got > 0;
      return { uid, done, at, f, started, live: live.has(uid), liveAt: live.get(uid) || 0, t: done ? p.done[w.id] : '' };
    });
    const me = rows.find((r) => r.uid === S.me);
    const doneRows = rows.filter((r) => r.done).sort((a, b2) => String(a.t).localeCompare(String(b2.t)));
    const liveOther = rows.find((r) => r.live && r.uid !== S.me);
    // The pill goes to whoever needs it: someone who hasn't started a portion that is due gets «شجّع»; else the
    // latest to finish gets «بارك» (the same cheer doc with why: 'done'); never a name I already cheered today.
    const today = U.today();
    const cheered = new Set([...S.pokes.values()].filter((p) => p.from === S.me && p.kind === 'cheer' && U.isoKey(p.at) === today).map((p) => p.to));
    const others = rows.filter((r) => r.uid !== S.me && !cheered.has(r.uid));
    const idle = w.due <= today ? others.find((r) => !r.started) : null;
    const fresh = idle ? null : others.filter((r) => r.done).sort((a, b2) => String(b2.t).localeCompare(String(a.t)))[0];
    let action = '';
    if (D.canWrite() && idle)
      action = `<button class="pill lapis" data-act="poke" data-to="${esc(idle.uid)}" data-kind="cheer" data-b="${esc(b.id)}" data-w="${esc(w.id)}">${icon('cheer')}<span>${L(`شجّع <bdi>${esc(D.name(idle.uid))}</bdi>`, `Cheer <bdi>${esc(D.name(idle.uid))}</bdi> on`, `شجّع <bdi>${esc(D.name(idle.uid))}</bdi>`)}</span></button>`;
    else if (D.canWrite() && fresh)
      action = `<button class="pill lapis" data-act="poke" data-to="${esc(fresh.uid)}" data-kind="cheer" data-why="done" data-b="${esc(b.id)}" data-w="${esc(w.id)}">${icon('sparkle')}<span>${L(`بارك لـ<bdi>${esc(D.name(fresh.uid))}</bdi>`, `Congratulate <bdi>${esc(D.name(fresh.uid))}</bdi>`, `هنّئ <bdi>${esc(D.name(fresh.uid))}</bdi>`)}</span></button>`;
    else if (liveOther) action = `<button class="pill jade" data-act="read" data-b="${esc(b.id)}" ${liveOther.liveAt ? `data-p="${liveOther.liveAt}"` : ''}><span class="pulse"></span><span>${L(`اقرا مع <bdi>${esc(D.name(liveOther.uid))}</bdi>`, `Read with <bdi>${esc(D.name(liveOther.uid))}</bdi>`, `اقرأ مع <bdi>${esc(D.name(liveOther.uid))}</bdi>`)}</span></button>`;
    // One row per member: their place in the portion, never piled on top of each other.
    const order = rows.slice().sort((a, b2) => b2.f - a.f || (a.uid === S.me ? -1 : 1));
    // the three furthest along, plus me when I'm not among them; «اعرض الكل» opens the rest in place.
    // climb 52 r6: my own row is first in both states (folded it sat under the tab bar; r5 put it first folded only,
    // so it jumped to its rank when the list opened): the others follow by how far they are, and opening only adds rows
    const meTop = me && order.indexOf(me) < 3;
    const list = me ? [me, ...order.filter((r) => r !== me)] : order;
    const open = raceOpen || sheet; // the sheet shows everyone
    const shown = open ? list : list.slice(0, me && !meTop ? 4 : 3);
    // the sheet: the old table's nudge (✋, behind on a portion) or cheer (👏) beside each of the others
    // c53-T22: each says its word: «👏 شجّع» (the word of Today's «شجّع يوسف»), «✋ تذكير» for someone behind (owner's pick, was «فكّر», the word of
    // its old name «فكّر يوسف»); one sent today (V.poke's own check: me, them, this kind, this book, today) reads «✓ اتبعت»
    // on a filled tint with no lip, and a tap on it still says «اتبعت النهارده خلاص»
    const poke = (r) => {
      if (!sheet || r.uid === S.me || !D.canWrite()) return '';
      const behind = G.wirds(b).some((x) => G.wirdStatus(b, x, r.uid) === 'late');
      const kind = behind ? 'poke' : 'cheer';
      const nm = esc(D.name(r.uid));
      const sent = [...S.pokes.values()].some((p) => p.from === S.me && p.to === r.uid && p.kind === kind && U.isoKey(p.at) === today && (p.b || '') === b.id);
      const name = behind ? L(`ابعت تذكير لـ⁨${nm}⁩`, `Nudge ${nm}`, `ذكّر ⁨${nm}⁩`) : L(`شجّع ⁨${nm}⁩`, `Cheer ${nm} on`, `شجّع ⁨${nm}⁩`);
      const word = sent ? L('اتبعت', 'Sent', 'أُرسل') : behind ? L('تذكير', 'Nudge', 'ذكّر') : L('شجّع', 'Cheer', 'شجّع');
      return `<button class="rc-poke ${behind ? 'nudge' : 'cheer'}${sent ? ' sent' : ''}" data-act="poke" data-to="${esc(r.uid)}" data-kind="${kind}" data-b="${esc(b.id)}" aria-label="${sent ? `${name}: ${L('اتبعت النهارده', 'sent today', 'أُرسل اليوم')}` : name}">${icon(sent ? 'check' : behind ? 'hand' : 'cheer')}<span>${word}</span></button>`;
    };
    // c53-T14: a finished row says the key's own word beside the ✓ («خلّص», as «الأوراد كلها»'s key), in the sheet and on
    // Today's card
    const rowHtml = (r) => `<li><button class="rc-row${r.uid === S.me ? ' me' : ''}${r.done ? ' done' : ''}" data-act="who" data-uid="${esc(r.uid)}" data-b="${esc(b.id)}" data-w="${esc(w.id)}">
        <span class="rc-av-s">${D.avatar(r.uid, 'sm')}${r.live ? '<i class="on-dot"></i>' : ''}</span>
        <b dir="auto">${r.uid === S.me ? L('إنت', 'You', 'أنت') : esc(D.name(r.uid))}</b>
        <i class="rc-mini"><i style="width:${Math.round(r.f * 100)}%"></i></i>
        <small>${r.done ? L('✓ خلّص', '✓ Done', '✓ أنهى') : r.at ? `${L('ص', 'p.')} ${L.num(r.at)}` : L('لسه', 'Not yet', 'ليس بعد')}</small></button>${poke(r)}</li>`;
    const t0 = sheet ? sheetTab : raceTab;
    const tab = ['now', 'all', 'book'].includes(t0) ? t0 : 'now';
    // climb 52: the title is «مين وصل فين» on every tab; the first tab names the portion («الورد ٢٢»)
    const tabs = [['now', L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`, `الورد ${L.num(w.n)}`)], ['all', L('الأوراد كلها', 'All portions', 'كل الأوراد')], ['book', L('الكتاب كله', 'Whole book', 'الكتاب كله')]];
    let pane = '';
    if (tab === 'now')
      pane = `<ul class="rc-rows">${shown.map(rowHtml).join('')}</ul>
      <div class="rc-labels"><span>${raceOpen && !sheet ? '' : doneRows.length ? L(`${L.num(doneRows.length)} من ${L.num(members.length)} خلّصوا`, `${doneRows.length} of ${members.length} done`, `${L.num(doneRows.length)} من ${L.num(members.length)} أنهوا`) : L('لسه محدش خلّصه', 'Nobody has finished it yet', 'لم يُنهِه أحد بعد')}</span>${!sheet && (order.length > shown.length || raceOpen) ? `<button class="lnk sm rc-more" data-act="race-more" aria-expanded="${raceOpen}">${raceOpen ? L('اعرض أقل', 'Show fewer', 'اعرض أقل') : L(`اعرض الكل (${L.num(order.length)})`, `Show all (${order.length})`, `اعرض الكل (${L.num(order.length)})`)}</button>` : ''}</div>`;
    else if (tab === 'all') pane = raceAll(b, members, grp || w);
    else pane = raceBook(b, members);
    // c53-T6: in the book page's sheet the tabs are the page's own segmented pill (.segs: the chosen one raised white)
    const tabsHtml = `<div class="${sheet ? 'segs' : 'seg'} rc-tabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-act="race-tab" data-t="${k}">${t}</button>`).join('')}</div>`;
    if (sheet) return `<section class="race rc-sheet" data-b="${esc(b.id)}">${tabsHtml}<div class="rc-pane" data-tab="${tab}">${pane}</div></section>`;
    return `<section class="card race sect" data-b="${esc(b.id)}">
      <header><h3>${L('مين وصل فين', 'Group progress', 'أين وصل كل واحد')}${named ? `<small class="rc-book">${V.cover(b, 'xs')}<bdi dir="auto">${esc(b.title)}</bdi></small>` : ''}</h3>${tab === 'now' ? action : ''}</header>
      ${tabsHtml}
      <div class="rc-pane" data-tab="${tab}">${pane}</div>
    </section>`;
  }

  /* The race card's tab (kept per phone); a swipe on the card moves between them too. */
  let raceTab = U.store.get('raceTab', 'now');
  let raceOpen = false;
  // the book page's sheet starts on the current portion («الورد ٥»: each member's bar in it; c53-T13 undid T7's grid),
  // a finished book on «الأوراد كلها», its history; a tab picked in the sheet stays in the sheet, and Today's card
  // keeps its own remembered tab
  let sheetTab = 'now';
  // climb 52 r4: while the list is open its rows show who finished, so «١ من ٥ خلّصوا» is said on the folded card only
  V.actions['race-more'] = () => ((raceOpen = !raceOpen), V.render());
  V.actions['race-tab'] = (a) => {
    if (a.closest('.rc-sheet')) {
      sheetTab = a.dataset.t;
      return V.refreshSheets();
    }
    raceTab = a.dataset.t;
    U.store.set('raceTab', raceTab);
    V.render();
  };
  /* «مين وصل فين» for one book (climb 53 [R1]): the book page's bar opens it; it took the «التقدّم» tab's place. */
  V.raceSheet = (bid) => {
    const b = S.books.get(bid);
    if (!b) return;
    sheetTab = b.status === 'done' ? 'all' : 'now';
    const body = () => {
      const bk = S.books.get(bid);
      return bk ? raceCard(bk, false, { sheet: true }) : '';
    };
    V.sheet({
      title: L('مين وصل فين', 'Group progress', 'أين وصل كل واحد'),
      cls: 'race-sh',
      html: body(),
      onMount: (el) => mxInit(el),
      onData: (el) => {
        V.patch(el, body());
        mxInit(el);
      },
    });
  };
  const RACE_TABS = ['now', 'all', 'book'];
  let swipe0 = null;
  document.addEventListener('touchstart', (e) => {
    const pane = e.target.closest && e.target.closest('.race .rc-pane');
    swipe0 = pane && e.touches.length === 1 && !e.target.closest('.rc-mx-wrap') ? { x: e.touches[0].clientX, y: e.touches[0].clientY, sh: !!pane.closest('.rc-sheet') } : null;
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (!swipe0) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - swipe0.x;
    const dy = t.clientY - swipe0.y;
    const sh = swipe0.sh;
    swipe0 = null;
    if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx) * 0.6) return;
    const rtl = document.documentElement.dir === 'rtl';
    const step = (dx > 0) === rtl ? 1 : -1; // the next tab sits towards the reading direction
    const i = RACE_TABS.indexOf(sh ? sheetTab : raceTab) + step;
    if (i < 0 || i >= RACE_TABS.length) return;
    if (sh) {
      sheetTab = RACE_TABS[i];
      return V.refreshSheets();
    }
    raceTab = RACE_TABS[i];
    U.store.set('raceTab', raceTab);
    V.render();
  }, { passive: true });

  /* «الأوراد كلها»: a dot per portion and member (✓ done, half: started, red ring: late), the circle's
     current portion marked; it opens scrolled to it. One tap cheers everyone who missed a portion. */
  function raceAll(b, members, cur) {
    const ws = G.wirds(b);
    const today = U.today();
    const people = members.slice().sort((x, y) => (x === S.me ? -1 : y === S.me ? 1 : 0));
    const missed = [];
    const greys = new Set(); // «قبل ما تنضم» / «فوّتها» shown: they go in the key
    const marks = new Set(); // «بعد الميعاد» / «الأول» shown: they go in the key too
    const firsts = new Map(ws.map((w) => [w.id, G.firstFinisher(b.id, w.id)]));
    let head = '<span class="rc-mx-n"></span>';
    for (const w of ws) head += `<button class="rc-mx-h${w.id === cur.id ? ' cur' : ''}" data-act="wird" data-b="${esc(b.id)}" data-w="${esc(w.id)}" aria-label="${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`)}">${L.num(w.n)}</button>`;
    // climb 52 r2: my row keeps the light-blue «إنت» tint here too (as in the other two tabs): a band behind row 2
    let body = people[0] === S.me ? '<i class="rc-mx-me" aria-hidden="true"></i>' : '';
    for (const u of people) {
      const p = D.prog(b.id, u);
      const so = G.readRanges(b, p); // read in the app, outside it, or kept from a mark, as the ٪ counts them
      let late = 0;
      body += `<span class="rc-mx-n${u === S.me ? ' me' : ''}">${D.avatar(u, 'xs')}<b dir="auto">${u === S.me ? L('إنت', 'You', 'أنت') : esc(D.name(u))}</b></span>`;
      for (const w of ws) {
        const done = !!(p && p.done && p.done[w.id]);
        // climb 53 [R2], from the old «التقدّم» table: done after its day (a gold underside) and the first to finish it
        // (a small gold star on the dot's corner; the current portion keeps the gold ring)
        const ld = done && G.wirdStatus(b, w, u) === 'late-done';
        const fst = done && firsts.get(w.id) === u;
        if (ld) marks.add('ld');
        if (fst) marks.add('fst');
        const seen = !done && U.rangesCountIn(so, w.from, w.to);
        const f = seen ? Math.max(8, Math.round((seen / (w.to - w.from + 1)) * 100)) : 0; // how much of it, as a slice
        // due before they joined, or skipped by their choice: a grey dashed ring, never the red «فاته»
        const st = !done && w.due < today ? G.wirdStatus(b, w, u) : '';
        const isLate = st === 'late';
        const grey = !seen && (st === 'pre' || st === 'skip') ? st : '';
        if (grey) greys.add(grey);
        if (isLate) late++;
        const t = done ? `${L('خلّص', 'done', 'أنهى')}${ld ? L(' بعد الميعاد', ', late', ' بعد الموعد') : ''}${fst ? L('، الأول', ', first', '، الأول') : ''}` : isLate ? L('فاته', 'missed', 'فاته') : seen ? L('بدأ', 'started', 'بدأ') : grey ? G.preText(grey) : L('لسه', 'not yet', 'ليس بعد');
        body += `<i class="rc-mx-c${done ? ' d' : seen ? ' h' : ''}${ld ? ' ld' : ''}${fst ? ' fst' : ''}${isLate ? ' late' : ''}${grey ? ' ' + grey : ''}${w.id === cur.id ? ' cur' : ''}"${seen ? ` style="--f:${f}%"` : ''} title="${esc(D.name(u))} • ${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`)}: ${t}${seen ? ` (${L.of(seen, w.to - w.from + 1)})` : ''}"></i>`;
      }
      if (late && u !== S.me) missed.push({ u, late });
    }
    const names = missed.map((x) => `<bdi>${esc(D.name(x.u))}</bdi> (${L.num(x.late)})`).join(L('، ', ', '));
    // climb 52 r2: one member behind is named once, on the pill («شجّع يوسف»); the line beside it is the count only
    // (r4: with their 20px face before it, so the box says who)
    const oneN = missed.length === 1 && D.canWrite() ? missed[0].late : 0;
    const fewAr = (n) => new Intl.PluralRules('ar').select(n) === 'few';
    const oneT = !oneN ? '' : L(
      oneN === 1 ? 'ورد فايت' : oneN === 2 ? 'وردين فايتين' : `${L.count(oneN, 'wird')} ${fewAr(oneN) ? 'فايتة' : 'فايت'}`,
      `${oneN} missed`,
      oneN === 1 ? 'ورد فائت' : oneN === 2 ? 'وردان فائتان' : `${L.count(oneN, 'wird')} ${fewAr(oneN) ? 'فائتة' : 'فائتًا'}`);
    // the whole circle fell behind (round 36): a calm offer of a fresh start instead of a list of everyone
    const fresh = V.freshCard ? V.freshCard(b) : '';
    const foot = fresh || (missed.length
      ? `<div class="rc-missed"><small${oneT ? ' class="rc-m1"' : ''}>${oneT ? `${D.avatar(missed[0].u, 'xs')}<span>${oneT}</span>` : L(`فاتهم أوراد: ${names}`, `Behind: ${names}`, `فاتتهم أوراد: ${names}`)}</small>${D.canWrite() ? `<button class="pill lapis" data-act="cheer-missed" data-b="${esc(b.id)}" data-to="${esc(missed.map((x) => x.u).join(','))}">${icon('cheer')}${missed.length > 1 ? L('شجّعهم كلهم', 'Cheer them all', 'شجّعهم جميعًا') : L(`شجّع ${esc(D.name(missed[0].u))}`, `Cheer ${esc(D.name(missed[0].u))}`)}</button>` : ''}</div>`
      : `<small class="rc-ok">${L('الكل ماشي مع الخطة', 'Everyone is on track', 'الجميع ماضٍ مع الخطة')}</small>`);
    // c53-T16: the key's items are words in one balanced paragraph (the CSS balances its lines: «4 + 3», never one item
    // alone on the last line)
    const keyItems = [
      `<span><i class="rc-mx-c d"></i>${L('خلّص', 'Done', 'أنهى')}</span>`,
      marks.has('ld') ? `<span><i class="rc-mx-c d ld"></i>${L('بعد الميعاد', 'Late', 'بعد الموعد')}</span>` : '',
      marks.has('fst') ? `<span><i class="rc-mx-c d fst"></i>${L('الأول', 'First')}</span>` : '',
      `<span><i class="rc-mx-c h"></i>${L('بدأ', 'Started', 'بدأ')}</span>`,
      `<span><i class="rc-mx-c"></i>${L('لسه', 'Not yet', 'ليس بعد')}</span>`,
      `<span><i class="rc-mx-c late"></i>${L('فاته', 'Missed', 'فاته')}</span>`,
      ...['pre', 'skip'].filter((k) => greys.has(k)).map((k) => `<span><i class="rc-mx-c ${k}"></i>${G.preText(k)}</span>`),
    ].filter(Boolean);
    // c53-T15: no track under the grid (it read as a grey scrollbar): only whole columns show, and the edge where more
    // portions are fades, as the chip rows do (mxFit, mxEdge)
    return `<div class="rc-mx-wrap"><div class="rc-mx" style="--n:${ws.length}">${head}${body}</div></div>
      <p class="rc-key">${keyItems.join(' ')}</p>
      ${foot}`;
  }

  /* «الكتاب كله»: everyone on a line across the whole book (ticks at portions), how much of it they read. */
  function raceBook(b, members) {
    const ws = G.wirds(b);
    // the book's own pages (G.span, round 37): from its first page to its last, the cover and indexes left out
    const sp = b.pages ? G.span(b) : { from: 1, to: Math.max(1, ws.length ? ws[ws.length - 1].to : 1) };
    const F = sp.from, E = sp.to, N = E - F + 1;
    const people = members.map((u) => {
      const p = D.prog(b.id, u);
      // pages read in the app, outside it, and the pages of portions marked done: G.readPct, the same ٪ as Today's
      // chip, the book page and «كتبنا» (round 44)
      // owner, 2026-12-08: the face sits where the fill ends (pages read), never on a page only opened (`prog.last`,
      // the live page): «لسه» has no face out in the lane
      const done = ws.filter((w) => p && p.done && p.done[w.id]).length;
      return { u, f: b.pages ? G.readPct(b, p) : Math.min(1, U.rangesCountIn(G.readRanges(b, p), F, E) / N), done };
    }).sort((x, y) => y.f - x.f || (x.u === S.me ? -1 : 1));
    const pos = (pg) => Math.round(((U.clamp(pg, F, E) - F) / Math.max(1, N - 1)) * 1000) / 10;
    const ticks = ws.slice(1).map((w) => `<i style="inset-inline-start:${pos(w.from)}%"></i>`).join('');
    const avg = people.reduce((s, x) => s + x.f, 0) / people.length;
    return `<ul class="rc-lanes">${people.map((x) => `<li class="${x.u === S.me ? 'me' : ''}"><button class="rc-lane" data-act="who" data-uid="${esc(x.u)}" data-b="${esc(b.id)}">
        <b dir="auto">${x.u === S.me ? L('إنت', 'You', 'أنت') : esc(D.name(x.u))}</b>
        <span class="rc-tr"><span class="rc-tk">${ticks}</span><i class="rc-fill" style="width:${Math.round(x.f * 100)}%"></i>${x.f > 0 ? `<span class="rc-at" style="inset-inline-start:${Math.round(x.f * 1000) / 10}%">${D.avatar(x.u, 'xs')}</span>` : ''}</span>
        <small>${!x.f && !x.done ? L('لسه', 'Not yet', 'ليس بعد') : `${L.num(Math.round(x.f * 100))}${L.isAr() ? '٪' : '%'}`}</small></button></li>`).join('')}</ul>
      <p class="rc-labels"><span>${L(`الحلقة كلها: ${L.num(Math.round(avg * 100))}٪`, `The whole circle: ${Math.round(avg * 100)}%`, `الحلقة كلها: ${L.num(Math.round(avg * 100))}٪`)}</span><span>${L.count(N, 'page')}</span></p>`;
  }

  // «الأوراد كلها» opens with the circle's current portion near the far edge: the past, where the colours are, fills
  // the view, not the empty days to come. Every time the grid is drawn anew (a tab switch, new data) — it used to be
  // once per book and portion, so a re-draw left it on portion 1 (owner, 2026-12-01). Where the finger slid it to is
  // kept for that book and portion and put back, so it never fights the finger.
  const mxUser = new Map();
  // all the portions laid out sideways: the edge where more portions are fades, so no mark looks cut in half
  /* c53-T15: whole columns only. The columns step about 24px (20px + the 4px gap); when they don't all fit, the step
     grows a little so the ones in view fill the room after the names exactly, and the view ends between two columns
     (a slide stops on a column: the CSS snaps each number to the names' edge) */
  const MX_GAP = 4, MX_STEP = 24;
  const mxFit = (wrap) => {
    const mx = wrap.firstElementChild;
    const nm = mx && mx.querySelector('.rc-mx-n');
    if (!nm) return;
    const n = +mx.style.getPropertyValue('--n') || 0;
    const cs = getComputedStyle(wrap);
    const ps = parseFloat(cs.paddingInlineStart) || 0;
    const room = wrap.clientWidth - ps - (parseFloat(cs.paddingInlineEnd) || 0) - nm.getBoundingClientRect().width;
    let c = MX_STEP - MX_GAP;
    if (room > 0 && n * MX_STEP > room) c = Math.floor((room / Math.max(1, Math.floor(room / MX_STEP)) - MX_GAP) * 10) / 10;
    const cv = c + 'px', nv = Math.round(ps + nm.getBoundingClientRect().width + MX_GAP) + 'px';
    if (wrap.style.getPropertyValue('--mxc') !== cv) wrap.style.setProperty('--mxc', cv);
    if (wrap.style.getPropertyValue('--mxn') !== nv) wrap.style.setProperty('--mxn', nv);
  };
  const mxEdge = (wrap) => {
    mxFit(wrap);
    const max = wrap.scrollWidth - wrap.clientWidth;
    const x = Math.abs(wrap.scrollLeft);
    wrap.classList.toggle('more-end', max > 2 && x < max - 2);
    // climb 52 r3: the names' fade only once the dots have slid under them; my «إنت» band stays inset to the visible
    // content column (from where the grid is scrolled to, as wide as the column), not the whole grid
    wrap.classList.toggle('more-start', max > 2 && x > 2);
    const cs = getComputedStyle(wrap);
    wrap.style.setProperty('--mxs', x + 'px');
    wrap.style.setProperty('--mxw', Math.max(0, wrap.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) + 'px');
  };
  // Today's card (V.after) and the book page's sheet (V.raceSheet) alike
  function mxInit(scr) {
    const wrap = scr.querySelector('.rc-mx-wrap');
    if (!wrap || wrap.mxEdge) {
      if (wrap) requestAnimationFrame(() => mxEdge(wrap));
      return;
    }
    wrap.mxEdge = true;
    mxFit(wrap); // the columns' final width first, so the scroll to the current portion below lands where it should
    // a turned phone or a resized window: the columns fit again
    if (window.ResizeObserver) new ResizeObserver(() => mxEdge(wrap)).observe(wrap);
    const cur = wrap.querySelector('.rc-mx-h.cur');
    const key = cur ? cur.dataset.b + '|' + cur.dataset.w : '';
    let auto = false; // our own scroll is not the finger's
    wrap.addEventListener('scroll', () => {
      mxEdge(wrap);
      if (!auto && key) mxUser.set(key, wrap.scrollLeft);
    }, { passive: true });
    requestAnimationFrame(() => mxEdge(wrap));
    if (!cur) return;
    auto = true;
    setTimeout(() => (auto = false), 300);
    if (mxUser.has(key)) {
      wrap.scrollLeft = mxUser.get(key);
      mxEdge(wrap);
      return;
    }
    const r = cur.getBoundingClientRect();
    const c = wrap.getBoundingClientRect();
    // room past it for the next portion to peek through the faded edge
    const room = 2 * r.width + 8;
    if (getComputedStyle(wrap).direction === 'rtl') wrap.scrollLeft += r.left - (c.left + room);
    else wrap.scrollLeft += r.right - (c.right - room);
    mxEdge(wrap);
  }
  V.after.push(mxInit);

  V.actions['cheer-missed'] = async (a) => {
    const to = (a.dataset.to || '').split(',').filter(Boolean);
    a.disabled = true;
    let sent = 0;
    for (const u of to) if (await V.poke(u, 'cheer', { b: a.dataset.b, quiet: true })) sent++;
    U.toast(sent ? L(`التشجيع وصل لـ${L.count(sent, 'member')} 👏`, `Cheered ${sent} ${sent > 1 ? 'members' : 'member'} 👏`, `وصل التشجيع إلى ${L.count(sent, 'member')} 👏`) : L('اتبعت النهارده خلاص 🙂', 'Already sent today 🙂', 'أرسلته اليوم بالفعل 🙂'));
  };

  /* ---------- a kind landing for a late joiner or someone far behind (round 34) ----------
     One sheet, two edged tiles: start with the circle at its portion (the earlier ones «قبل ما تنضم», or «فوّتها»
     for a member who fell behind; grey, no XP) or read from the first one at my own pace (a personal line: when
     two portions a day catch the circle up). The choice is `prog.from` (G.startOf), so every phone paints it. */
  const joinKey = (bid) => `joinAsk:${(A.P && A.P.circle && A.P.circle() && A.P.circle().id) || ''}:${bid}:${S.me}`;
  V.catchUpLine = (b) => {
    const c = G.catchUpDay(b);
    if (!c) return '';
    const day = L.weekdayLong(c.d);
    const when = c.days <= 0 ? L('النهارده', 'today', 'اليوم') : c.days === 1 ? L('بكرة', 'tomorrow', 'غدًا') : c.days < 7 ? L(`يوم ${day}`, `on ${day}`, `يوم ${day}`) : L(`يوم ${L.dayShort(c.d)}`, `on ${L.dayShort(c.d)}`, `يوم ${L.dayShort(c.d)}`);
    return L(`لو قريت ${L.count(c.k, 'wird')} في اليوم هتلحقهم ${when}`, `Read ${c.k} portions a day and you'll catch up ${when}`, `لو قرأت ${L.count(c.k, 'wird')} في اليوم فستلحق بهم ${when}`);
  };
  /* The offer on Today's behind row: 3 or more portions late since my last choice. */
  const offerCatch = (b, bh) => {
    const s = G.startOf(b);
    const since = s.at ? U.isoKey(s.at) : '';
    return D.canWrite() && bh.late.filter((w) => !since || w.due >= since).length >= 3;
  };
  V.joinSheet = (bid, mode = 'join') => {
    const b = S.books.get(bid);
    const grp = b && G.groupCurrent(b);
    if (!grp || !D.canWrite()) return;
    U.store.set(joinKey(bid), U.today());
    const ws = G.wirds(b);
    const p = D.prog(bid);
    const done = (p && p.done) || {};
    const gi = ws.indexOf(grp);
    const grey = ws.slice(0, gi).filter((w) => !done[w.id]).length; // the ones that would turn grey
    const first = ws.find((w) => !done[w.id]) || ws[0];
    const mine = G.myCurrent(b);
    const isCatch = mode === 'catch';
    const isBook = mode === 'book'; // «اقرا معاهم» on a book under way: the same choice, and the answer `in` with it
    const k1 = isCatch ? 'catch' : 'join';
    const t = `⁨${esc(b.title)}⁩`;
    const lead = isBook
      ? L(`الحلقة وصلت للورد ${L.num(grp.n)}. تحب تبدأ منين؟`, `The circle has reached portion ${grp.n}. Where would you like to start?`, `وصلت الحلقة إلى الورد ${L.num(grp.n)}. من أين تحب أن تبدأ؟`)
      : isCatch
      ? L(`الحلقة في الورد ${L.num(grp.n)}${mine ? ` وإنت في الورد ${L.num(mine.n)}` : ''}. تحب تكمّل إزاي؟`, `The circle is on portion ${grp.n}${mine ? `, you're on ${mine.n}` : ''}. How would you like to go on?`, `الحلقة في الورد ${L.num(grp.n)}${mine ? ` وأنت في الورد ${L.num(mine.n)}` : ''}. كيف تحب أن تكمل؟`)
      : L(`الحلقة بتقرا «${t}» ووصلت للورد ${L.num(grp.n)}. تحب تبدأ منين؟`, `The circle is reading “${t}” and has reached portion ${grp.n}. Where would you like to start?`, `الحلقة تقرأ «${t}» ووصلت إلى الورد ${L.num(grp.n)}. من أين تحب أن تبدأ؟`);
    const sub1 = isCatch
      ? L(`${grey ? `الـ${L.count(grey, 'wird')} اللي فاتوك هيبانوا «فوّتها» بالرمادي، من غير XP` : 'من الورد ده وإنت ماشي مع الحلقة'}`, `${grey ? `The ${L.count(grey, 'wird')} you missed show as “Skipped” in grey, with no XP` : 'From this one on you are with the circle'}`, `${grey ? `ستظهر الأوراد التي فاتتك (${L.num(grey)}) «تجاوزها» بالرمادي، بلا XP` : 'من هذا الورد تمضي مع الحلقة'}`)
      : L(`${grey ? `الأوراد اللي قبله هتبان «قبل ما تنضم»، مش متأخرة عليك` : 'ومن هنا وإنت ماشي مع الحلقة'}`, `${grey ? 'The ones before it show as “Before joining”, never as late' : 'From here on you are with the circle'}`, `${grey ? 'تظهر الأوراد التي قبله «قبل الانضمام»، ولا تُحسب متأخرة' : 'ومن هنا تمضي مع الحلقة'}`);
    const line = V.catchUpLine(b) || L('اقرا على راحتك، والحلقة مستنياك', 'Read at your own pace; the circle is waiting for you', 'اقرأ على راحتك، والحلقة في انتظارك');
    const tile = (k, star, title, sub, on) => `<button type="button" class="js-o${on ? ' on' : ''}" role="radio" aria-checked="${on}" data-k="${k}">${star}<span class="js-t"><b>${title}</b><small>${sub}</small></span><i class="js-tick" aria-hidden="true">${icon('check')}</i></button>`;
    V.sheet({
      title: isBook ? L(`تقرا ${t} معاهم؟`, `Read “${t}” with them?`, `تقرأ ${t} معهم؟`) : isCatch ? L('نكمّل إزاي؟', 'How shall we go on?', 'كيف نكمل؟') : L('أهلًا بيك في الحلقة 👋', 'Welcome to the circle 👋', 'أهلًا بك في الحلقة 👋'),
      cls: 'jsheet-s',
      html: `<div class="jsheet">
        <p class="js-lead">${lead}</p>
        <div class="js-opts" role="radiogroup">
          ${tile(k1, V.star(L.num(grp.n), 'gold'), isCatch ? L('كمّل مع الحلقة من النهارده', 'Go on with the circle from today', 'أكمل مع الحلقة من اليوم') : L(`ابدأ مع الحلقة من الورد ${L.num(grp.n)}`, `Start with the circle at portion ${grp.n}`, `ابدأ مع الحلقة من الورد ${L.num(grp.n)}`), sub1, isCatch)}
          ${tile('slow', V.star(L.num(first.n), 'lapis'), isCatch ? L('الحق اللي فاتني على مهلي', 'Catch up at my own pace', 'ألحق ما فاتني على مهلي') : L('ابدأ من الأول على مهلي', 'Start from the beginning at my pace', 'ابدأ من الأول على مهلي'), line, !isCatch)}
        </div>
        <p class="err-t js-err" role="alert" hidden></p>
        <div class="row-btns end"><button class="btn big full js-go">${L('يلا بينا', "Let's go", 'هيا بنا')}</button></div>
      </div>`,
      onMount: (body, api) => {
        body.addEventListener('click', async (e) => {
          const o = e.target.closest('.js-o');
          if (o) {
            body.querySelectorAll('.js-o').forEach((x) => {
              x.classList.toggle('on', x === o);
              x.setAttribute('aria-checked', String(x === o));
            });
            return;
          }
          const go = e.target.closest('.js-go');
          if (!go || go.disabled) return;
          // joining: «من الأول على مهلي» is ticked (owner, 2026-12-08: nobody should start a book from its middle by default)
          const k = (body.querySelector('.js-o.on') || {}).dataset.k || (isCatch ? k1 : 'slow');
          const err = body.querySelector('.js-err');
          const at = U.nowIso();
          const data = { from: k === 'slow' ? { k, at } : { k, w: grp.id, n: grp.n, at } };
          if (isBook) data.in = at; // I joined the book now (G.reads, G.joinDay)
          // close only once it is saved (as «عدّل الكتاب» does): a failed save keeps the choice here with «جرّب تاني»
          go.disabled = true;
          err.hidden = true;
          try {
            await D.saveProg(bid, data);
          } catch (x) {
            go.disabled = false;
            err.textContent = L('ماتحفظش. اتأكد من النت وجرّب تاني.', 'Not saved. Check your connection and try again.', 'لم يُحفظ. تأكد من اتصالك وحاول مجددًا.');
            err.hidden = false;
            return;
          }
          api.close();
          U.toast(k === 'slow' ? L('تمام! من الأول على راحتك 📖', 'Done! From the start, at your pace 📖', 'تمّ! من البداية على راحتك 📖') : L(`تمام! إنت مع الحلقة من الورد ${L.num(grp.n)} 🎉`, `Done! You're with the circle from portion ${grp.n} 🎉`, `تمّ! أنت مع الحلقة من الورد ${L.num(grp.n)} 🎉`));
        });
      },
    });
  };
  V.actions['join-sheet'] = (a) => V.joinSheet(a.dataset.b, a.dataset.m);
  /* Shown by itself once (per phone and book) to a member who joined while the book was under way and hasn't chosen
     or finished a portion yet: on Today, never over another sheet or the open book. */
  const wantsJoinSheet = (b) => {
    if (!b || !D.canWrite() || !D.joined() || U.store.get(joinKey(b.id), '')) return false;
    // only a book I read; a book I joined by hand («اقرا معاهم», `in` = the time) was already chosen there
    if (!G.reads(b)) return false;
    const p = D.prog(b.id);
    if (p && typeof p.in === 'string') return false;
    const ws = G.wirds(b);
    const grp = G.groupCurrent(b);
    if (!grp || ws.indexOf(grp) < 1 || !G.joinDay(b)) return false;
    if (p && (p.from || (p.done && Object.keys(p.done).length) || p.finished)) return false;
    return G.joinDay(b) > ws[0].start; // joined after the plan began
  };
  let joinT = 0;
  V.after.push(() => {
    if (V.state.route !== 'home' || joinT) return;
    const b = [...S.books.values()].find((x) => (x.status || 'reading') === 'reading' && wantsJoinSheet(x));
    if (!b) return;
    joinT = setTimeout(() => {
      joinT = 0;
      if (V.state.route !== 'home' || V.sheets.length || (A.R && A.R.isOpen && A.R.isOpen()) || !wantsJoinSheet(b)) return;
      V.joinSheet(b.id, 'join');
    }, 1200);
  });


  /* Under the main card: today's quests as one quiet row («مهام النهارده ٢ من ٣», a step per quest towards the
     chest, lit from the start side like every bar: climb 52 r2); a tap opens the full card in a sheet, or the chest
     itself once the three are done. */
  function questsRow(primary) {
    const q = G.myQuests();
    if (!q.length) return '';
    const n = q.filter((x) => x.done).length;
    const all = n === q.length;
    const opened = !!(A.Q && A.Q.chestOpened());
    const ready = all && !opened;
    const t = ready ? L('افتح الصندوق!', 'Open the chest!', 'افتح الصندوق!') : L('مهام النهارده', "Today's quests", 'مهام اليوم');
    const end = opened ? L('✓ الصندوق اتفتح', '✓ Chest opened', '✓ فُتح الصندوق') : L.of(n, q.length);
    // round 43: a quest to do, on one line under the title (its words, so a new set shows on Today). climb 52: no
    // «الجاية:» label, and never the reading quest of the book on the card right above (said once on the screen)
    const onCard = (x) => !!primary && (x.id === 'wird' || x.id === 'catch') && x.act && x.act.read === primary.id;
    const next = all ? null : q.find((x) => !x.done && !onCard(x));
    const sub = next ? `<small class="qr-next"><span>${(next.words || G.questText(next))}</span></small>` : '';
    return `<button class="hrow qrow${ready ? ' ready' : ''}${opened ? ' opened' : ''}${sub ? ' has-next' : ''}" data-act="${ready ? 'chest' : 'quests'}">
      <span class="qr-ic">${icon(opened ? 'check' : 'chest')}</span>
      <span class="qr-tt"><b class="qr-t">${t}${G.offToday() ? ' 🌴' : ''}</b>${sub}</span>
      <span class="qr-steps" aria-hidden="true">${q.map((x, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>
      <small class="qr-n">${end}</small>${icon('fwd', 'flip-rtl qr-go')}
    </button>`;
  }
  V.actions['mark-wirds'] = (a) => V.markWirds(a.dataset.b, a.dataset.ws.split(',').filter(Boolean));
  V.actions['mark-out'] = (a) => V.markOutside(a.dataset.b, +a.dataset.x, +a.dataset.y).catch(() => U.toast(L('ماتحفظش، جرّب تاني', "Couldn't save, try again", 'لم يُحفظ، حاول مرة أخرى'), 'warn')); // round 44 (E)

  /* Catch-up plan: pages a day for a few choices of days, read the late portions in order, or mark the ones read elsewhere. */
  V.actions['catch-up'] = (a) => {
    const b = S.books.get(a.dataset.b);
    if (!b) return;
    const bh = G.behind(b);
    if (!bh.late.length) return;
    // Longer options only while they still lighten the load (stop once a day is already easy).
    const opts = [];
    for (const d of [2, 3, 5, 7, 14]) {
      const n = G.catchUpPerDay(b, d);
      opts.push({ d, n });
      if (n <= 12 && opts.length >= 2) break;
    }
    const first = bh.late[0];
    const prog = D.prog(b.id);
    const last = (prog && prog.last) || 0;
    const startAt = G.resumeAt(b, first, false);
    const past = startAt > first.to; // my place is already past it: go on from there
    // what left the Today card lives here: the whole catch-up (pages and time), when two a day catch up, the small
    // step for today with its button, and «كمّل مع الحلقة من النهارده»
    const t = G.timeText(G.minutesFor(bh.pages));
    const ten = Math.min(10, bh.pages);
    const line = V.catchUpLine(b);
    // the first sentence says what left the card: how many portions (pages, time) and to where (round 36: the
    // circle's portion, or the plan's when the whole circle is behind it; the plan's end when every day has passed)
    const n = bh.late.length;
    const grp = bh.group;
    const planOver = !grp || grp.due < U.today();
    const cp = circlePlace(b, G.wirds(b));
    const to = planOver
      ? L('عشان تخلّص الخطة', 'to finish the plan', 'لتنهي الخطة')
      : cp && cp.late
        ? L(`عشان تلحق الخطة في الورد ${L.num(grp.n)}`, `to catch up with the plan on portion ${grp.n}`, `لتلحق بالخطة في الورد ${L.num(grp.n)}`)
        : L(`عشان تلحق الحلقة في الورد ${L.num(grp.n)}`, `to catch up with the circle on portion ${grp.n}`, `لتلحق بالحلقة في الورد ${L.num(grp.n)}`);
    V.sheet({
      title: L('خطة اللحاق', 'Catch-up plan'),
      html: `<div class="cu">
        <p class="cu-lead">${L(`فاضلك ${L.count(n, 'wird')} (${L.count(bh.pages, 'page')} • حوالي ${t}) ${to}. اختار السرعة اللي تريحك:`, `${n} portion${n > 1 ? 's' : ''} (${bh.pages} pages • about ${t}) ${to}. Pick a pace that suits you:`, `بقي لك ${L.count(n, 'wird', 'nom')} (${L.count(bh.pages, 'page')} • نحو ${t}) ${to}. اختر السرعة التي تناسبك:`)}</p>
        ${line ? `<p class="cu-line">${icon('flag')}<span>${line}</span></p>` : ''}
        <ul class="cu-opts">${opts.map((o) => `<li><b>${o.d === 7 ? L('أسبوع', 'A week') : o.d === 14 ? L('أسبوعين', 'Two weeks') : L.count(o.d, 'day')}</b><span>${L(`~${L.count(o.n, 'page')} في اليوم`, `~${o.n} pages a day`)}</span></li>`).join('')}</ul>
        <p class="muted sm">${L('ده بيحسب الصفحات اللي فاتتك + الأوراد الجاية في نفس المدة. اقرأ الأوراد بالترتيب، وكل ما تخلّص واحد علّمه.', 'This counts the pages you missed plus the portions due in that time. Read the portions in order and mark each one done.', 'يحسب هذا الصفحات التي فاتتك + الأوراد القادمة في المدة نفسها. اقرأ الأوراد بالترتيب، وكلما أنهيت وردًا علّمه.')}</p>
        <div class="cu-step"><span>${icon('bolt')}${L(`اقرا ${L.count(ten, 'page')} بس النهارده وانت كده بتقرّب`, `Just ${ten} pages today and you're closer`, `اقرأ ${L.count(ten, 'page')} فقط اليوم وستقترب`)}</span><button class="btn ghost sm" data-act="read" data-b="${esc(b.id)}" data-p="${startAt}" data-wird="1" data-close>${icon('play', 'flip-rtl')}${L(`يلا ${L.count(ten, 'page')}`, `Go: ${ten} pages`, `هيا: ${L.count(ten, 'page')}`)}</button></div>
        <div class="cu-btns">
          ${offerCatch(b, bh) ? `<button class="btn ghost full cu-with" data-act="join-sheet" data-m="catch" data-b="${esc(b.id)}" data-close>${icon('users')}${L('كمّل مع الحلقة من النهارده', 'Go on with the circle from today', 'أكمل مع الحلقة من اليوم')}</button>` : ''}
          <button class="btn big full" data-act="read" data-b="${esc(b.id)}" data-p="${startAt}" data-wird="1" data-close>${icon('play', 'flip-rtl')}${past ? L(`كمّل من ص ${L.num(startAt)}`, `Continue from p. ${startAt}`, `تابِع من ص ${L.num(startAt)}`) : L(`ابدأ من الورد ${L.num(first.n)}`, `Start with portion ${first.n}`, `ابدأ من الورد ${L.num(first.n)}`)}</button>
        </div>
        <details class="cu-mark"><summary>${L('قريتهم برّه التطبيق؟ علّم إنهم خلصوا', 'Read them elsewhere? Mark them done', 'قرأتها خارج التطبيق؟ علّم أنها انتهت')}</summary>
          <form id="cu-form">${bh.late.map((w) => `<label class="check"><input type="checkbox" value="${esc(w.id)}" ${bh.readyToMark.includes(w) ? 'checked' : ''}><span>${L(`الورد ${L.num(w.n)} • ص ${L.num(w.from)}–${L.num(w.to)}`, `Portion ${w.n} • p. ${w.from}–${w.to}`)}</span></label>`).join('')}
          <button class="btn jade full">${icon('check')}${L('علّم اللي اخترته', 'Mark selected', 'علّم ما اخترته')}</button></form>
        </details></div>`,
      onMount: (body, api) =>
        body.addEventListener('submit', (e) => {
          e.preventDefault();
          const ids = [...body.querySelectorAll('#cu-form input:checked')].map((x) => x.value);
          if (!ids.length) return;
          api.close();
          V.markWirds(b.id, ids);
        }),
    });
  };

  // today-o-1 (owner): one top row in the sheet: the title with the «٢ من ٣» pill beside it, and on the other side the
  // quiet «بتتجدد بعد ١٤ ساعة» next to ✕; the card's own header row (which would hold only the pill) is not shown
  const questsHead = (api) => {
    const h = api.el.querySelector('.sh-head');
    const hd = api.body.querySelector('.card.quests > header');
    if (!h || !hd) return;
    h.querySelectorAll('.q-n, .q-reset').forEach((e) => e.remove());
    const n = hd.querySelector('.q-n');
    const r = hd.querySelector('.q-reset');
    if (n) h.querySelector('b').appendChild(n);
    if (r) h.insertBefore(r, h.querySelector('[data-close]'));
  };
  V.actions.quests = () => V.sheet({
    title: L('مهام النهارده', "Today's quests", 'مهام اليوم'),
    html: questsBlock(),
    onMount: (body, api) => questsHead(api),
    onData: (body, api) => {
      body.innerHTML = questsBlock();
      questsHead(api);
    },
  });

  V.actions.who = (a) => {
    const uid = a.dataset.uid;
    const items = [{ ic: 'user', t: L(`ملف ${esc(D.name(uid))}`, `${esc(D.name(uid))}'s profile`), fn: () => V.go('me', { uid }) }];
    if (uid !== S.me && D.canWrite()) {
      items.unshift({ ic: 'clap', t: L('ابعت تشجيع 👏', 'Send a cheer 👏', 'أرسل تشجيعًا 👏'), fn: () => V.poke(uid, 'cheer', { b: a.dataset.b, wid: a.dataset.w }) });
      const p = D.prog(a.dataset.b, uid);
      const bk = S.books.get(a.dataset.b);
      const ww = bk && G.wirds(bk).find((x) => x.id === a.dataset.w);
      const ws0 = ww ? G.wirdStatus(bk, ww, uid) : '';
      if (!(p && p.done && p.done[a.dataset.w]) && (ws0 === 'late' || ws0 === 'now')) items.splice(1, 0, { ic: 'hand', t: L('ابعت تذكير بالورد 👋', 'Send a reminder 👋', 'أرسل تذكيرًا بالورد 👋'), fn: () => V.poke(uid, 'poke', { b: a.dataset.b, wid: a.dataset.w }) });
    }
    V.menu(items);
  };
  V.actions['finish-book'] = (a) => V.finishBook(a.dataset.b);
  /* «مستعجل؟ ٥ دقايق بس»: the book with a 5-minute focus session (at the end it offers 5 more). */
  V.actions['read-quick'] = async (a) => {
    await A.R.open(a.dataset.b, a.dataset.p ? { page: +a.dataset.p, wird: !!a.dataset.wird } : {});
    if (A.R.focusQuick) setTimeout(() => A.R.focusQuick(5), 700);
  };

  function pokesBlock() {
    const all = V.myPokes();
    const ps = all.slice(0, 4);
    if (!ps.length) return '';
    // On «اليوم» they count as seen: the tab's number goes once they have been on screen a moment.
    setTimeout(() => V.state.route === 'home' && V.seePokes() && V.nav(), 1500);
    // climb 52 r5: opened from «٢ تشجيع 👏», a plain cheer's row is the sender's name alone (each row's «ردّ 👏» and the
    // gold card say it is a cheer); congratulations and reminders keep their words
    const row = (p, inGroup) => {
      const b = S.books.get(p.b);
      const w = b && p.wid ? G.wirds(b).find((x) => x.id === p.wid) : null;
      const txt = inGroup && p.kind === 'cheer' && p.why !== 'done'
        ? `<bdi>${esc(D.name(p.from))}</bdi>`
        : p.kind === 'cheer' && p.why === 'done'
          ? L(`تهنئة من ${esc(D.name(p.from))}${w ? ` على الورد ${L.num(w.n)}` : ''} 🎉`, `<bdi>${esc(D.name(p.from))}</bdi> congratulates you${w ? ` on portion ${w.n}` : ''} 🎉`, `تهنئة من ${esc(D.name(p.from))}${w ? ` على الورد ${L.num(w.n)}` : ''} 🎉`)
          : p.kind === 'cheer'
          ? L(`تشجيع من ${esc(D.name(p.from))}`, `${esc(D.name(p.from))} is cheering you on`, `تشجيع من ${esc(D.name(p.from))}`)
          : L(`تذكير من ${esc(D.name(p.from))} ${w ? `بالورد ${L.num(w.n)}` : 'بالقراية'} 👋`, `${esc(D.name(p.from))} nudged you${w ? ` about portion ${w.n}` : ''} 👋`, `تذكير من ${esc(D.name(p.from))} ${w ? `بالورد ${L.num(w.n)}` : 'بالقراءة'} 👋`);
      return `<div class="poke ${p.kind}">${D.avatar(p.from, 'sm')}<span class="pk-t"><b>${txt}</b><small>${L.ago(p.at)}</small></span>
          ${p.kind === 'poke' && b ? `<button class="pill lapis pk-back" data-act="read" data-b="${esc(b.id)}">${L('اقرأ', 'Read')}</button>` : D.canWrite() ? `<button class="pill lapis pk-back" data-act="poke" data-to="${esc(p.from)}" data-kind="cheer">${L('ردّ 👏', 'Cheer back', 'ردّ 👏')}</button>` : ''}
          <button class="ib sm" data-act="dismiss-poke" data-id="${esc(p.id)}" aria-label="${L('إخفاء', 'Dismiss')}">${icon('close')}</button></div>`;
    };
    if (ps.length === 1) return `<section class="pokes">${row(ps[0])}</section>`;
    // Several: one row that says who, with «ردّ على الكل» (one pill look for every answer, climb 52 r3); a tap on it shows each one.
    const from = [...new Set(ps.map((p) => p.from))];
    const back = [...new Set(ps.filter((p) => p.kind === 'cheer').map((p) => p.from))];
    const nm = from.map((u) => esc(D.name(u)));
    const names = nm.length > 3 ? L(`${nm.slice(0, 2).join('، ')} و${L.num(nm.length - 2)} كمان`, `${nm.slice(0, 2).join(', ')} and ${nm.length - 2} more`, `${nm.slice(0, 2).join('، ')} و${L.num(nm.length - 2)} غيرهم`) : nm.length > 1 ? nm.slice(0, -1).join(L('، ', ', ')) + L(' و', ' and ') + nm[nm.length - 1] : nm[0];
    const kinds = new Set(ps.map((p) => p.kind));
    const kind = kinds.size > 1 ? L('تشجيع وتذكير 👏', 'Cheers and nudges 👏', 'تشجيع وتذكير 👏') : kinds.has('cheer') ? L(`${L.num(ps.length)} تشجيع 👏`, `${ps.length} cheers 👏`, `${L.num(ps.length)} تشجيعات 👏`) : L('تذكير بالقراية 👋', 'Nudges to read 👋', 'تذكير بالقراءة 👋');
    // Open: the rows take the summary's place (nothing said twice), in one card, with a line to fold them back.
    // climb 52 r6: what they are is said once, in a head row that also folds them (its chevron, where «اطويهم» was
    // in the foot); the rows stay a face, a name and a time; the foot holds only «ردّ على الكل»
    const head = kinds.size > 1 ? L('تشجيع وتذكير', 'Cheers and nudges', 'تشجيع وتذكير') : kinds.has('cheer') ? L('تشجيع', 'Cheers', 'تشجيع') : L('تذكير بالقراية', 'Nudges to read', 'تذكير بالقراءة');
    // climb 52 r7: «ردّ على الكل» sits in that head row, before the chevron (it had a foot row of its own, ~56px with
    // nothing else in it); the head's words and its chevron both fold them (the chevron is one more tap area, hidden
    // from screen readers)
    if (pokesOpen)
      return `<section class="pokes many open"><div class="pk-head"><button class="pk-fold-h" data-act="pokes-open" aria-expanded="true" aria-label="${esc(head)} — ${L('اطويهم', 'Fold', 'اطوِها')}">${icon(kinds.has('cheer') ? 'cheer' : 'bell', 'pk-hic')}<b>${head}</b></button>${D.canWrite() && back.length > 1 ? `<button class="pill lapis pk-all" data-act="cheer-back" data-to="${esc(back.join(','))}">${L('ردّ على الكل', 'Cheer all back', 'ردّ على الجميع')}</button>` : ''}<button class="pk-chev-b" data-act="pokes-open" aria-hidden="true" tabindex="-1">${icon('fwd', 'pk-chev')}</button></div>
        <div class="pk-list">${ps.map((p) => row(p, true)).join('')}</div>
      </section>`;
    return `<section class="pokes many">
      <div class="poke sum ${kinds.has('cheer') ? 'cheer' : 'poke'}">
        <button class="pk-open" data-act="pokes-open" aria-expanded="${pokesOpen}"><span class="pk-avs">${from.slice(0, 3).map((u) => D.avatar(u, 'sm')).join('')}</span>
          <span class="pk-t"><b>${names}${icon('fwd', 'pk-chev')}</b><small>${kind}${all.length > ps.length ? ` • ${L(`و${L.num(all.length - ps.length)} أقدم`, `+${all.length - ps.length} older`, `و${L.num(all.length - ps.length)} أقدم`)}` : ''}</small></span></button>
        ${D.canWrite() && back.length ? `<button class="pill lapis pk-all" data-act="cheer-back" data-to="${esc(back.join(','))}">${back.length > 1 ? L('ردّ على الكل', 'Cheer all back', 'ردّ على الجميع') : L('ردّ 👏', 'Cheer back', 'ردّ 👏')}</button>` : ''}
        <button class="ib sm" data-act="dismiss-pokes" aria-label="${L('إخفاء الكل', 'Dismiss all', 'إخفاء الكل')}">${icon('close')}</button>
      </div>
    </section>`;
  }
  let pokesOpen = false;
  V.actions['pokes-open'] = () => ((pokesOpen = !pokesOpen), V.render());
  V.actions['dismiss-pokes'] = () => ((pokesOpen = false), V.dismissAllPokes(), V.render());
  /* «رد التشجيع» for everyone who cheered (once a day each, like any cheer). */
  V.actions['cheer-back'] = async (a) => {
    const to = (a.dataset.to || '').split(',').filter(Boolean);
    a.disabled = true;
    const done = [];
    for (const u of to) if (await V.poke(u, 'cheer', { quiet: true })) done.push(u);
    const sent = done.length;
    U.toast(sent ? (sent === 1 ? L(`التشجيع وصل لـ\u2068${esc(D.name(done[0]))}\u2069 👏`, `You cheered ${esc(D.name(done[0]))} 👏`, `وصل التشجيع إلى ${esc(D.name(done[0]))} 👏`) : L(`التشجيع وصل لـ${L.count(sent, 'member')} 👏`, `Cheered ${sent} members 👏`, `وصل التشجيع إلى ${L.count(sent, 'member')} 👏`)) : L('اتبعت النهارده خلاص 🙂', 'Already sent today 🙂', 'أرسلته اليوم بالفعل 🙂'));
  };

  /* Today's quests: each one takes you to it; one people/reflection quest can be swapped a day; the bonus is
     extra; the chest opens when the three are done; five full days in a week open the big chest. */
  function questsBlock() {
    const Q = A.Q;
    const q = G.myQuests();
    const bonus = Q ? Q.bonus() : null;
    const n = q.filter((x) => x.done).length;
    const all = n === q.length;
    const opened = !!(Q && Q.chestOpened());
    const now = new Date();
    const mid = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const hrs = Math.max(1, Math.ceil((mid - now) / 36e5));
    const canSwap = Q && Q.canSwap();
    // A row: icon, what to do (with a thin bar once it has started), and at the end its count, «تم ✓», or ›.
    // Done ones stay readable (no line through them). «بدّلها» is a small quiet button beside the row.
    const row = (x) => {
      const started = x.need > 1 && x.have > 0;
      // done: the row's icon turns into a green check, which says it (no «تم ✓» beside it)
      // a count carries its unit (climb 52 r2): «٢ من ٤ ص», «٥ من ١٥ د»
      const unit = x.unit === 'p' ? ` ${L('ص', 'p.', 'ص')}` : x.unit === 'min' ? ` ${L('د', 'min', 'د')}` : '';
      // climb 52 r3: the bonus is one line: its short name («ورد ونص»), its XP pill beside it, the count at the end
      // (from «٠ من ٦ ص»: the pages are said once, there); the dashed line above it says it is extra
      const bonusN = x.bonus && !x.done && x.need > 1 && unit;
      const end = x.done ? `<small class="q-done"><span class="sr">${L('تم', 'Done', 'تمّ')}</span></small>` : started || bonusN ? `<small>${L.of(Math.min(x.have, x.need), x.need)}${unit}</small>` : x.act ? `<small>${icon('fwd', 'flip-rtl')}</small>` : '<small></small>';
      const swap = canSwap && x.swappable && !x.done;
      const words = x.bonus && x.short ? x.short : G.questText(x);
      return `<li class="${x.done ? 'done' : ''}${x.bonus ? ' bonus' : ''}${swap ? ' swappable' : ''}">
        <button class="q-go" data-act="quest-go" data-i="${x.i}" data-close ${x.act && !x.done ? '' : 'disabled'}><span class="q-ic">${icon(x.done ? 'check' : x.ic)}</span><div><span>${x.bonus ? `<span class="vh">${L('مهمة إضافية:', 'Bonus quest:', 'مهمة إضافية:')} </span>` : ''}${words}${x.bonus ? ` <i class="chest-xp q-xp">${L.xp(G.XP.bonus)}</i>` : ''}</span>${started && !x.done ? V.bar(x.have / x.need, 'gold') : ''}</div>${end}</button>
        ${swap ? `<button class="q-swap" data-act="quest-swap" data-i="${x.i}" title="${L('بدّلها بمهمة تانية', 'Swap for another quest', 'بدّلها بمهمة أخرى')}" aria-label="${L('بدّلها', 'Swap', 'بدّلها')}">${icon('refresh')}<span>${L('بدّلها', 'Swap', 'بدّلها')}</span></button>` : ''}</li>`;
    };
    const s = G.of(S.me);
    const bigN = G.bigChestDays(); // five, or fewer in a week with days off
    const wk = Math.min(s.questWeek || 0, bigN);
    const dots = Array.from({ length: bigN }, (_, i) => `<i class="${i < wk ? 'on' : ''}"></i>`).join('');
    // climb 52 r4: the line is the prize, «الصندوق الكبير» with its XP pill; the squares say the days and are read aloud
    // as «١ من ٥ أيام» (r3 printed that in place of the prize's name). final-p-1: a quiet caption after the squares says
    // what they count («يومين من ٥»); the squares' label already reads it out, so the caption is hidden from it
    // climb 52 r6: two lines: «صندوق النهارده +٣٠ XP», then the squares and one pill «الكبير +١٠٠ XP» (the squares say
    // the days, read aloud as «١ من ٥ أيام»; no «يوم واحد من ٥» caption)
    const weekT = wk >= bigN
      ? L('✓ الصندوق الكبير اتفتح', '✓ Big chest opened', '✓ فُتح الصندوق الكبير')
      : `<i class="chest-xp q-big">${icon('gift')}${L(`الكبير ${L.xp(G.XP.bigChest)}`, `Big ${L.xp(G.XP.bigChest)}`, `الكبير ${L.xp(G.XP.bigChest)}`)}</i>`;
    return `<section class="card quests${all ? ' complete' : ''}">
      <header><h3>${L('مهام النهارده', "Today's quests", 'مهام اليوم')}</h3><span class="q-n">${L.of(n, q.length)}</span><span class="muted sm q-reset">${L(`بتتجدد بعد ${L.count(hrs, 'hour')}`, `Resets in ${L.count(hrs, 'hour')}`, `تتجدد بعد ${L.count(hrs, 'hour')}`)}</span></header>
      ${G.offToday() ? `<p class="q-off">🌴 ${L('النهارده إجازة — المهام على راحتك', "Day off today — quests if you like", 'اليوم إجازة — المهام اختيارية')}</p>` : ''}
      <ul class="qlist">${q.map(row).join('')}${bonus ? row(bonus) : ''}</ul>
      <button class="chest${all ? ' ready' : ''}${opened ? ' opened' : ''}" data-act="chest" ${all && !opened ? '' : 'disabled'} aria-label="${L('صندوق المكافأة', 'Reward chest')}">
        <span class="chest-ic">${icon('chest')}</span>
        <span class="chest-t"><span class="chest-h"><b>${opened ? L('الصندوق اتفتح النهارده', 'Chest opened today', 'فُتح الصندوق اليوم') : all ? L('افتح الصندوق!', 'Open the chest!') : L('صندوق النهارده', "Today's chest", 'صندوق اليوم')} <i class="chest-xp">${opened ? '✓ ' : ''}${L.xp(G.XP.quests)}</i></b></span>
          <small class="q-week"><span class="q-dots" role="img" aria-label="${L(`${L.of(wk, bigN)} أيام`, `${wk} of ${bigN} days`, `${L.of(wk, bigN)} أيام`)}">${dots}</span><span>${weekT}</span></small></span>
      </button>
    </section>`;
  }

  V.actions.chest = () => {
    const c = A.Q ? A.Q.chest() : { reward: 'wisdom' };
    if (A.Q) A.Q.openChest(); // opened on all my phones (priv), and on this one for older apps
    else U.store.set('chest:' + S.me, U.today());
    const w = wisdomOf(U.today());
    U.chime('big');
    if (c.big) U.confetti(1.2);
    const lines = [`<span>${L('المهام', 'Quests', 'المهام')} <b>${L.xp(G.XP.quests)}</b></span>`];
    if (c.bonus) lines.push(`<span>${L('المهمة الإضافية', 'Bonus quest', 'المهمة الإضافية')} <b>${L.xp(G.XP.bonus)}</b></span>`);
    // from G.CHEST_V2: a freeze while I already hold two (the cap) is +15 XP instead (game.js counts it)
    if (c.reward === 'xp' || (c.reward === 'fz' && c.fzXp)) lines.push(`<span>${L('مفاجأة الصندوق', 'Chest surprise', 'مفاجأة الصندوق')} <b>${L.xp(G.XP.chestXp)}</b></span>`);
    if (c.reward === 'fz' && c.fzXp) lines.push(`<small class="fz-xp">${icon('snow')}${L('معاك حمايتين، فبقت XP', 'You hold two freezes, so XP', 'لديك حمايتان، فصارت XP')}</small>`);
    else if (c.reward === 'fz') lines.push(`<span class="sky-t">${icon('snow')}${L('حماية للسلسلة', 'A streak freeze', 'حماية للسلسلة')}</span>`);
    // five full days, or fewer in a week with days off
    const bigN = G.bigChestDays();
    if (c.big) lines.push(`<span class="gold-t big">${L(`${L.count(bigN, 'day')} الأسبوع ده`, `${bigN} ${bigN === 1 ? 'day' : 'days'} this week`, `${L.count(bigN, 'day')} هذا الأسبوع`)} <b>${L.xp(G.XP.bigChest)}</b></span>`);
    // the celebrations' one layout: handle and ✕ in the header, the chest, its name as the one title, the prize
    const t = c.big ? L('الصندوق الكبير', 'The big chest', 'الصندوق الكبير') : L('صندوق النهارده', "Today's chest", 'صندوق اليوم');
    V.sheet({
      cls: 'celebrate moment',
      onMount: (body, api) => api.el.setAttribute('aria-label', t),
      html: `<div class="celeb"><div class="chest-open${c.big ? ' big' : ''}">${icon('chest')}</div>
        <h2>${t}</h2>
        <div class="xp-lines">${lines.join('')}</div>
        <blockquote class="wisdom"><p dir="auto">${esc(L(w[0], w[2]))}</p><cite>${esc(L(w[1], w[3]))}</cite></blockquote>
        <button class="btn gold" data-close autofocus>${L('حلو!', 'Nice!', 'رائع!')}</button></div>`,
    });
    V.render();
  };

  V.liveBlock = () => liveBlock();
  function liveBlock() {
    const live = D.readingNow();
    if (!live.length) return '';
    /* the circle's news (climb 52): a row per reader, no heading line: the face with the members list's live dot
       on its corner, the name, «في القراية» and the page, «اقرا سوا»; the book only when the circle reads more than
       one (its cover, as on the news cards) */
    const go = L('اقرا سوا', 'Read along', 'اقرأ معًا');
    return `<section class="card live" aria-label="${L('بيقرأوا دلوقتي', 'Reading right now', 'يقرؤون الآن')}">
      <div class="live-list">${live
        .map((x) => {
          const b = S.books.get(x.b);
          const cv = b && V.newsShowsBook && V.newsShowsBook(x.b) ? V.newsCover(b) : '';
          const where = x.p ? `${L('ص', 'p.')} ${L.num(x.p)}` : b ? `<bdi>${esc(b.title)}</bdi>` : '';
          return `<button class="live-it" data-act="read" data-b="${esc(x.b)}" ${x.p ? `data-p="${x.p}"` : ''} aria-label="${esc(`${go}: ${D.name(x.uid)}${b ? ` — ${b.title}` : ''}${x.p ? ` ${L('ص', 'p.')} ${x.p}` : ''}`)}"><span class="live-av">${D.avatar(x.uid, 'md')}<i class="on-dot"></i></span><span><b>${esc(D.name(x.uid))}</b><small class="live-w"><span class="live-t">${L('في القراية', 'Reading', 'في القراءة')}</span>${where ? `<span>${where}</span>` : ''}${x.p ? cv : ''}</small></span><span class="join">${go}</span></button>`;
        })
        .join('')}</div>
    </section>`;
  }

  /* ---------- onboarding ---------- */
  V.screens.onboard = () => {
    const pname = (S.meInfo && S.meInfo.name) || '';
    const canJoin = D.canWrite();
    const circle = S.circle && S.circle.name;
    const n = S.members.size;
    // drawn outside V.render's after-hooks: start the characters (their still emoji first) once it's on the page
    if (A.Lot) setTimeout(() => A.Lot.mount(document.querySelector('.onboard')), 0);
    return `<div class="onboard join">${A.Auth && A.Auth.topBtns ? A.Auth.topBtns() : ''}
      <div class="ob-art" aria-hidden="true"><span class="star8 gold big"></span><span class="star8 lapis"></span><span class="star8 jade sm"></span><span class="star8 rubric xs"></span></div>
      <div class="ob-card">
        ${n ? `<small class="eyebrow">${L.count(n, 'member')}</small>` : ''}
        <h1 class="ob-circle${circle && circle.length > 18 ? ' long' : ''}">${circle ? `<bdi>${esc(circle)}</bdi>` : L('حلقة قراءة', 'A reading circle', 'حلقة قراءة')}</h1>
        ${canJoin
          ? `<form id="join-form" class="ob-form">
          <label for="join-name">${L('اسمك', 'Your name', 'اسمك')}</label>
          <input id="join-name" maxlength="40" required autocomplete="nickname" dir="auto" value="${esc(pname)}" placeholder="${L('مثلا: محمود', 'e.g. Sam', 'مثلًا: محمود')}">
          <span class="lbl">${L('اختار شخصيتك', 'Pick your character', 'اختر شخصيتك')}</span>
          <div class="emo" role="radiogroup">${(V.firstMarks ? V.firstMarks() : V.EMOJI.slice(0, 16)).map((e) => `<button type="button" class="emo-b char${e === pickedEmoji ? ' on' : ''}" data-emo="${e}" role="radio" aria-checked="${e === pickedEmoji}" aria-label="${e}">${A.Lot ? `<i class="lot" data-lot="${A.Lot.code(e)}" data-key="ob-${A.Lot.code(e)}" data-fb="${e}"${A.Play && A.Play.stillOf(e) ? ` data-still="${A.Play.stillOf(e)}"` : ''}></i>` : e}</button>`).join('')}</div>
          <button class="btn big full${pname.trim() && pickedEmoji ? '' : ' wait'}" type="submit">${L('انضم للحلقة', 'Join the circle', 'انضم إلى الحلقة')}</button>
        </form>`
          : `<div class="ro-note">${icon('eye')}<p>${L('مش قادر تكتب في الحلقة دي دلوقتي. اطلب لينك دعوة جديد من صاحب الحلقة.', 'You cannot write in this circle right now. Ask the owner for a new invite link.', 'لا يمكنك الكتابة في هذه الحلقة الآن. اطلب رابط دعوة جديدًا من صاحب الحلقة.')}</p><button class="btn ghost" data-act="view-only">${L('اتفرّج بس', 'Just look around', 'تصفّح فقط')}</button></div>`}
        <ul class="ob-feats">
          <li class="f-lapis">${icon('books')}<span>${L('كتاب PDF', 'PDF book', 'كتاب PDF')}</span></li>
          <li class="f-rose">${icon('hl')}<span>${L('ظلّل وعلّق', 'Mark & note', 'ظلّل وعلّق')}</span></li>
          <li class="f-gold">${icon('flame')}<span>${L('سلسلة ومهام', 'Streaks & quests', 'سلسلة ومهام')}</span></li>
        </ul>
      </div>
    </div>`;
  };
  let pickedEmoji = '';
  /* The language or theme button on the join screen (auth.js, the same as on sign-in): drawn again at once in the
     new language or theme, keeping the name typed so far and the character picked. */
  V.redrawJoin = () => {
    const app = document.getElementById('app');
    const nm = document.getElementById('join-name');
    const typed = nm ? nm.value : null;
    app.innerHTML = V.screens.onboard();
    const nm2 = document.getElementById('join-name');
    if (nm2 && typed != null) nm2.value = typed;
    const form = document.getElementById('join-form');
    if (form) joinReady(form);
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button.emo-b');
    if (!b || b.getAttribute('aria-disabled') === 'true') return; // a locked character is not picked (play.js says when it opens)
    const form = b.closest('#join-form');
    if (!form) {
      // Settings: light the tapped mark at once; its own action (set-emoji) saves it
      (b.closest('.emo-all') || b.parentElement).querySelectorAll('.emo-b').forEach((x) => x.classList.toggle('on', x === b));
      return;
    }
    pickedEmoji = pickedEmoji === b.dataset.emo ? '' : b.dataset.emo;
    form.querySelectorAll('.emo-b').forEach((x) => {
      x.classList.toggle('on', x.dataset.emo === pickedEmoji);
      x.setAttribute('aria-checked', String(x.dataset.emo === pickedEmoji));
    });
    joinReady(form);
  });
  // climb 52 r6: «انضم للحلقة» rests at a quieter tint until a name and a character are both there (it still joins the
  // same way: a name is required, the character is not)
  const joinReady = (form) => {
    const btn = form.querySelector('button[type=submit]');
    const nm = form.querySelector('#join-name');
    if (btn && nm) btn.classList.toggle('wait', !(nm.value.trim() && pickedEmoji));
  };
  document.addEventListener('input', (e) => {
    const form = e.target.id === 'join-name' && e.target.closest('#join-form');
    if (form) joinReady(form);
  });
  document.addEventListener('submit', async (e) => {
    if (e.target.id !== 'join-form') return;
    e.preventDefault();
    const name = e.target.querySelector('#join-name').value.trim();
    if (!name) return;
    const btn = e.target.querySelector('button[type=submit]');
    btn.disabled = true;
    V.joiningNow = true;
    try {
      await D.join(name, pickedEmoji);
      U.confetti(1);
      U.chime('big');
      document.getElementById('app').innerHTML = '';
      V.go('home');
      // from an invite to one book: on to its page (bookjoin.js), with Today one step back
      V.joiningNow = false;
      if (V.joinLanding) V.joinLanding();
    } catch (err) {
      btn.disabled = false;
    }
    V.joiningNow = false;
  });
  V.actions['view-only'] = () => {
    V.viewOnly = true;
    document.getElementById('app').innerHTML = '';
    V.render(true);
  };

  V.screens.nodb = () => `<div class="onboard"><div class="ob-art" aria-hidden="true"><span class="star8 gold big"></span><span class="star8 lapis"></span></div>
    <div class="ob-card"><h1>${L('نقرأ سوا', 'Read Together')}</h1>
    <p class="lead">${L('التطبيق لسه مش متوصّل بالسيرفر. صاحب التطبيق محتاج يكمّل الإعداد (Supabase) في ملف config.js.', 'The app is not connected to its server yet. The owner needs to finish the Supabase setup in config.js.', 'التطبيق غير متصل بالخادم بعد. على صاحب التطبيق أن يكمل الإعداد (Supabase) في ملف config.js.')}</p></div></div>`;
})();
