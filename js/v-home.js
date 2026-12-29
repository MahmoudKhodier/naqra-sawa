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
     gave it a plan or started it (G.openFor: a page read or «وقفت هنا» by hand, never a page only flipped to)
     and until I mark it finished. */
  const myReading = (b) => {
    const p = D.prog(b.id);
    return !(p && p.finished) && (G.wirds(b).length > 0 || (!!p && G.openFor(b).cont));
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
  // the circle's books in the order they are listed: the one whose portion is due first in front (ties: the newest)
  const byDue = (list) => list
    .map((b) => ({ b, due: (G.myCurrent(b) || {}).due || '9999' }))
    .sort((x, y) => x.due.localeCompare(y.due) || String(y.b.addedAt).localeCompare(String(x.b.addedAt)))
    .map((x) => x.b);
  /* notes63 B6-2: a circle book I finished («خلّصت الكتاب», `prog.finished`) stays on Today only the day I finished it
     (the hero says «خلّصت الكتاب وكل أوراده!»); from the next day it leaves the strip, the card, the
     widget, «رتّب كتبك» and the reading quest, as a finished private book does (myReading). */
  const finishedBefore = (b) => {
    const f = (D.prog(b.id) || {}).finished;
    return !!f && U.isoKey(f) < U.today();
  };
  V.finishedBefore = finishedBefore;
  const homeBooks = () => {
    const circle = byDue([...S.books.values()].filter((b) => (b.status || 'reading') === 'reading' && G.reads(b) && !finishedBefore(b)));
    return V.orderBooks(circle.concat(V.myBooks ? V.myBooks().filter(myReading) : []));
  };
  V.homeBooks = homeBooks;
  /* The circle's books being read that I don't read, in one order for Today's «الحلقة بتقرا …» rows and «كتبنا»'s
     «كتب تانية في الحلقة» (books-looks, 2026-12-11: the two screens listed them differently): the same rule as
     V.homeBooks (due first, then the newest), then «رتّب كتبك» if the order names them. */
  V.othersBooks = () => V.orderBooks(byDue([...S.books.values()].filter((b) => (b.status || 'reading') === 'reading' && !G.reads(b))));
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
      html: `<p class="muted sm bo-lead">${L('الترتيب ليك بس', 'Only you see this order', 'الترتيب لك وحدك')}</p>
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
  V.shownBook = shownBook;
  /* Straight to my page in the book on the card, as its button does (the arena's «اقرا واضرب»). No book → «كتبنا». */
  V.readMine = () => {
    const b = shownBook(homeBooks());
    if (!b) return V.go('books');
    if (V.myFileAway && V.myFileAway(b)) return V.go('book-' + b.id); // its file is on another device: its page asks for it
    const w = G.myCurrent(b);
    A.R.open(b.id, D.isPrivate(b.id) ? {} : { page: G.openFor(b, { w }).p, wird: !!w });
  };
  // a tab and a swipe on the card both land here
  const pickBook = (id) => {
    if (A.Use) A.Use.hit('home.book'); // usage.js: a tab or a swipe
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
  /* A tab per book above the card (owner, round 3 of «ui-text»: covers only, so switching is easier): the cover with
     its mark, lit like a chosen chip when it is the card's book. The title stays the button's name (aria-label). Tabs
     keep their size; more than fit slide sideways. */
  function bookTabs(list, cur) {
    return `<nav class="hb-tabs scroll" role="tablist" aria-label="${L('الكتب اللي بقراها', 'Books I am reading', 'الكتب التي أقرؤها')}">
      ${list.map((b) => {
        const s = bookState(b);
        const on = b.id === cur.id;
        return `<button role="tab" aria-selected="${on}" class="hb-tab${on ? ' on' : ''} st-${s.k}" data-act="home-book" data-b="${esc(b.id)}" aria-label="${esc(b.title)} • ${stateText(s)}">
          <span class="hb-cv">${V.cover(b, 'xs')}${stateMark(s)}</span>
        </button>`;
      }).join('')}
    </nav>`;
  }
  /* A sliver of the next book's card peeks in at the card's far side (in Arabic the left, where a pull to the right
     brings it from), so it shows the card swipes (owner, round 3 of «ui-text»; it replaces round 54's «no hint»).
     On the last book the one before peeks in on the other side. It only shows; the tabs and the pull switch. */
  function bookPeek(list, cur) {
    const i = list.indexOf(cur);
    const nx = list[i + 1];
    const b = nx || list[i - 1];
    if (!b) return '';
    return `<div class="hb-peek ${nx ? 'pk-nx' : 'pk-pv'}" aria-hidden="true">${V.cover(b, 'xs')}</div>`;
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
    const card = e.target.closest && e.target.closest('#screen[data-route="home"] .hb-deck > .hero');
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
    // My own book in progress leads all the same (notes73 r6), with the checklist under it.
    const fresh = !S.books.size;
    const list = homeBooks();
    const cur = shownBook(list);
    const mine = !!cur && D.isPrivate(cur.id);
    const reading = list.filter((b) => !D.isPrivate(b.id));
    const primary = mine ? null : cur;
    // One order, one rhythm: the main card first (the read button is always the first thing to tap), then quiet
    // one-line rows (cheers, today's quests) that open in place or in a sheet, then who is where.
    // the page's title, like the other tabs: the greeting and the date (the top bar above is the same everywhere)
    // climb 52 r3: the Hijri date is a small pill beside the day, not a second fact joined with «•»
    // walks-a #12 (owner's «ماشي»): a member in 2+ circles sees which one is open, a pill like the Hijri date's
    const cn = (A.CIRCLES || []).length > 1 ? ((A.P && A.P.circle && A.P.circle()) || A.CIRCLE || {}).name || '' : '';
    const date = `<span>${esc(L.weekdayLong(U.today()))} ${esc(L.dayShort(U.today()))}</span>${V.showHijri && V.showHijri() && L.hijriShort ? `<span class="home-hj">${esc(L.hijriShort())}</span>` : ''}${cn ? `<button type="button" class="home-hj home-circ" data-act="circle-menu" aria-haspopup="menu"><span class="vh">${L('الحلقة:', 'Circle:', 'الحلقة:')} </span><bdi>${esc(cn)}</bdi>${icon('down')}</button>` : ''}`;
    return `<div class="home simple">
      <header class="page-head home-hi"><h1 class="vh">${L('اليوم', 'Today')}</h1><p class="home-date">${date}${V.offBanner && !(mine && G.wirds(cur).length) ? V.offBanner(primary) : ''}</p></header>
      <div class="home-main">
        ${A.Upd ? A.Upd.banner() : ''}
        ${V.sections('home', { primary, reading })}
        ${list.length > 1 ? bookTabs(list, cur) : ''}
        ${list.length > 1 ? `<div class="hb-deck">${bookPeek(list, cur)}${mine ? myCard(cur) : heroCard(primary)}</div>`
          : mine ? myCard(cur) : primary ? heroCard(primary) : fresh ? startList() : othersN() ? othersCard() : noBooks()}
        ${/* notes73 ws-streak: «آخر فرصة» (streak.js) */ list.length && V.streakWarnRow ? V.streakWarnRow() : ''}
        ${V.pageUpdates(true)}
        ${pokesBlock()}
        ${A.Sess && !fresh ? A.Sess.todayRow() : ''}
        ${D.canWrite() && list.length ? questsRow(primary) : ''}
        ${A.ExpGarden && !fresh ? A.ExpGarden.miniHtml() : ''}
        ${primary && V.restStrip ? V.restStrip(primary) : ''}
        ${primary ? raceCard(primary, list.length > 1) : ''}
        ${fresh && list.length ? startList(true) : ''}
      </div>
    </div>`;
  };

  function voteButton() {
    const n = V.propWaiting && V.propWaiting(true);
    return n ? `<button class="btn sm" data-act="open-props">${icon('vote')}${L('صوّت على الكتاب الجاي', 'Vote on the next book', 'صوّت للكتاب التالي')} (${L.num(n)})</button>` : '';
  }

  /* First steps of a new circle: add a book → make a plan → invite people, each ticked when done. The labels name
     the thing (their buttons say the verb); the plan waits for the book (dashed, a lock in its disc). The member's own
     character heads the card, the three stars around it. climb 52 r5: inviting can be done any time, so its disc
     holds the people icon, not a «٣» after the locked «٢». */
  // under: below my own book's card, without the picture and the pills
  function startList(under) {
    const canUp = D.canWrite();
    const people = D.memberIds().length;
    const steps = [
      // climb 52 r7: one line, «أول كتاب»; that it is a PDF is said on its button («ضيف PDF»), not on a line of its own
      // notes63 B1-7: a plain member suggests it (the admins add it)
      { k: 'book', done: false, t: L('أول كتاب', 'First book', 'أول كتاب'), s: '', btn: canUp ? (c) => (V.canAddBook && !V.canAddBook() ? `<button class="btn sm ${c}" data-act="add-book">${icon('vote')}${L('اقترح كتاب', 'Suggest a book', 'اقترح كتابًا')}</button>` : `<button class="btn sm ${c}" data-act="add-book">${icon('upload')}${L('ضيف PDF', 'Add a PDF', 'أضف PDF')}</button>`) : null },
      { k: 'plan', done: false, wait: true, t: L('خطة الأوراد', 'Daily plan', 'خطة الأوراد'), s: '', btn: null }, // the lock says it waits for the book
      { k: 'invite', done: people > 1, t: L('صحاب الحلقة', 'Circle friends', 'أصدقاء الحلقة'), s: people > 1 ? L(`الحلقة فيها ${L.count(people, 'member')}`, `${people} members so far`, `في الحلقة ${L.count(people, 'member')}`) : '', btn: (c) => `<button class="btn sm ${c}" data-act="invite">${icon('share')}${people > 1 ? L('اعزم تاني', 'Invite more', 'ادعُ المزيد') : L('اعزم', 'Invite', 'ادعُ')}</button>` },
    ];
    const next = steps.find((x) => !x.done && !x.wait);
    const nDone = steps.filter((x) => x.done).length;
    const me = A.Play && A.Play.mascot ? A.Play.mascot(S.me, 'first-steps') : D.avatar(S.me, 'lg');
    return `<section class="card hero-empty first-steps${under ? ' fs-under' : ''}">
      ${under ? '' : `<div class="he-art fs-art" aria-hidden="true">${[0, 1, 2].map((i) => `<span class="star8 ${['gold', 'lapis', 'jade'][i]}"></span>`).join('')}<span class="fs-me">${me}</span></div>`}
      <h2>${L('يلا نبدأ الحلقة', "Let's get the circle going", 'لنبدأ الحلقة')}</h2>
      ${nDone ? `<p>${L(`${L.of(nDone, 3)} خلصت`, `${nDone} of 3 done`, `${L.of(nDone, 3)} تمّت`)}</p>` : ''}
      ${voteButton()}
      <ol class="sl-steps">${steps.map((x, i) => `<li class="sl-${x.k}${x.done ? ' done' : x.wait ? ' wait' : x === next ? ' now' : ' later'}">
          <span class="sl-n">${x.done ? icon('check') : L.num(i + 1)}</span>
          <span class="sl-t"><b>${x.t}</b>${x.s ? `<small>${x.s}</small>` : ''}</span>
          ${x.btn ? x.btn(x === next ? '' : 'ghost') : x.wait ? `<span class="sl-lock-t"><i><span class="sl-lock-ic" aria-hidden="true">${icon('lock')}</span><small>${L('بعد أول كتاب', 'After the first book', 'بعد أول كتاب')}</small></i></span>` : ''}</li>`).join('')}</ol>
    </section>${under ? '' : `<div class="fs-more">
    ${canUp ? `<button type="button" class="hrow fs-shelf fs-mine" data-act="add-mine"><span class="fs-sh-ic">${icon('lock')}</span><span class="fs-sh-t">${L('كتاب ليا لوحدي', 'A book just for me', 'كتاب لي وحدي')}</span>${icon('fwd', 'flip-rtl fs-sh-go')}</button>` : ''}
    <button type="button" class="hrow fs-shelf" data-act="bulk-shelf"><span class="fs-sh-ic">${icon('shelf')}</span><span class="fs-sh-t">${L('ضيف كتب قريتها', 'Add books I have read', 'أضف كتبًا قرأتها')}</span>${icon('fwd', 'flip-rtl fs-sh-go')}</button></div>`}`;
  }

  function noBooks() {
    const canUp = D.canWrite();
    const vote = voteButton();
    return `<section class="card hero-empty">
      <div class="he-art" aria-hidden="true">${[0, 1, 2].map((i) => `<span class="star8 ${['gold', 'lapis', 'jade'][i]}"></span>`).join('')}</div>
      <h2>${S.books.size ? L('يلا نختار الكتاب الجاي', "Let's pick our next book", 'لنختر الكتاب التالي') : L('يلا نختار أول كتاب', "Let's pick our first book", 'لنختر أول كتاب')}</h2>
      ${vote}
      <div class="row-btns center">${canUp ? (V.canAddBook && !V.canAddBook() ? `<button class="btn${vote ? ' ghost sm' : ''}" data-act="add-book">${icon('vote')}${L('اقترح كتاب', 'Suggest a book', 'اقترح كتابًا')}</button>` : `<button class="btn${vote ? ' ghost sm' : ''}" data-act="add-book">${icon('upload')}${L('ضيف كتاب', 'Add a book', 'أضف كتابًا')}</button>`) : ''}<button class="btn ghost${vote ? ' sm' : ''}" data-act="bulk-shelf">${icon('shelf')}${L('ضيف كتب قريتها', 'Add books I have read', 'أضف كتبًا قرأتها')}</button>${canUp ? `<button class="btn ghost${vote ? ' sm' : ''}" data-act="add-mine">${icon('lock')}${L('كتاب ليا لوحدي', 'A book just for me', 'كتاب لي وحدي')}</button>` : ''}</div>
    </section>`;
  }

  /* The circle reads books but none of them with me (and no private book in progress), e.g. a friend who just
     joined. One book: the book itself (cover, title, where the circle is, who reads it) and «اقرا معاهم» as the
     card's one blue button. More: the count, then a row per book with its own «اقرا معاهم» (a lapis pill, as in the
     one-time sheet), and «شوف كتبنا» for the rest. */
  const othersOf = () => V.othersBooks();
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
     one read button. No path, no late row, and no «مين وصل فين» under it (nobody else sees it). The cover and title
     open its page, as a circle book's do (notes73 r4). The button opens the book like the shelf's (`my-read`): when
     its file is on another device, picking the file here comes first. */
  function myCard(b) {
    const p = D.prog(b.id);
    const plan = A.MyPlan.card(b, p);
    const at = G.openFor(b, { w: G.myCurrent(b) }); // my place, else the first page of my portion
    const pct = Math.round(V.myPct(b) * 100); // its own pages (round 37); read outside the app too (round 44)
    // notes67 K: a paper book (no file): «📖 ورقي • ص ٤٠ من ٣٢٠» and one button «وصلت لصفحة كام؟» (paper.js)
    const paper = !!(b.paper && A.Paper);
    if (!paper && D.localBook(b.id) === undefined && !(b.parts || []).length) D.checkLocalBooks([b.id]).then((changed) => changed && V.render());
    const away = !paper && !!(V.myFileAway && V.myFileAway(b));
    if (paper)
      return `<section class="card wcard hero my-hero my-paper-hero">
      <div class="hero-top">
        <button class="hero-cover" data-go="book-${esc(b.id)}" aria-label="${L('صفحة الكتاب', 'Book page')}">${V.cover(b, 'hero')}</button>
        <div class="hero-info">
          <span class="tag my">${icon('lock')}${L('لوحدي', 'On my own', 'وحدي')}${pct ? `<span class="tag-pct">${L.num(pct)}${L.isAr() ? '٪' : '%'}</span>` : ''}</span>
          <h2 class="book-t${heroT(b.title)}" dir="auto"><button data-go="book-${esc(b.id)}">${esc(b.title)}</button></h2>
          ${b.author ? `<p class="muted" dir="auto">${esc(b.author)}</p>` : ''}
          <p class="hi-sub my-pp">📖 ${A.Paper.tag()} • ${A.Paper.where(b)}</p>
          ${plan.line}
        </div>
      </div>
      <div class="hero-acts"><button class="btn big cta" data-act="paper-log" data-b="${esc(b.id)}">${icon('book')}${A.Paper.btnText()}</button></div>
      ${plan.actions}
    </section>`;
    return `<section class="card wcard hero my-hero">
      <div class="hero-top">
        <button class="hero-cover" data-go="book-${esc(b.id)}" aria-label="${L('صفحة الكتاب', 'Book page')}">${V.cover(b, 'hero')}</button>
        <div class="hero-info">
          <span class="tag my">${icon('lock')}${L('لوحدي', 'On my own', 'وحدي')}${pct ? `<span class="tag-pct">${L.num(pct)}${L.isAr() ? '٪' : '%'}</span>` : ''}</span>
          <h2 class="book-t${heroT(b.title)}" dir="auto"><button data-go="book-${esc(b.id)}">${esc(b.title)}</button></h2>
          ${b.author ? `<p class="muted" dir="auto">${esc(b.author)}</p>` : ''}
          ${away ? `<p class="hi-sub my-away">${icon('info')}<span>${L('الملف على جهاز تاني', 'The file is on another device', 'الملف على جهاز آخر')}</span></p>` : ''}
          ${plan.line}
        </div>
      </div>
      <div class="hero-acts">${away
        ? `<label class="btn big cta">${icon('upload')}${L('اختار الملف وكمّل', 'Pick the file and go on', 'اختر الملف وتابِع')}<input type="file" accept="application/pdf,.pdf" data-repick="${esc(b.id)}" hidden></label>`
        : `<button class="btn big cta" data-act="my-read" data-b="${esc(b.id)}">${at.cont ? L(`كمّل من ص ${L.num(at.p)}`, `Continue from p. ${at.p}`, `تابِع من ص ${L.num(at.p)}`) : L('ابدأ القراية', 'Start reading', 'ابدأ القراءة')}${icon('play', 'flip-rtl')}</button>`}
      </div>
      ${plan.actions}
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
      const at = G.openFor(b); // where the reader opens it (my place)
      return `<section class="card wcard hero">${head(`${b.author ? `<p class="muted" dir="auto">${esc(b.author)}</p>` : ''}<p class="hi-sub">${L('لسه مفيش خطة', 'No plan yet', 'لا خطة بعد')}</p>`, true)}
        ${heroForecast(b)}
        <div class="hero-acts">${V.canPlan(b) ? `<button class="btn big" data-act="plan" data-b="${esc(b.id)}">${icon('calendar')}${L('اعمل خطة', 'Make a plan', 'ضع خطة')}</button>` : ''}<button class="btn big${V.canPlan(b) ? ' ghost' : ''}" data-act="read" data-b="${esc(b.id)}">${icon('play', 'flip-rtl')}${at.cont ? L(`كمّل من ص ${L.num(at.p)}`, `Continue from p. ${at.p}`, `تابِع من ص ${L.num(at.p)}`) : L('ابدأ القراية', 'Start reading', 'ابدأ القراءة')}</button></div>
      </section>`;
    }
    if (!w) {
      const fin = prog && prog.finished;
      return `<section class="card wcard hero">${head(`<p class="hi-w">${fin ? L('خلّصت الكتاب وكل أوراده!', 'You finished the book and all its portions!', 'أنهيت الكتاب وكل أوراده!') : L('خلّصت كل الأوراد!', 'All portions done!', 'أنهيت كل الأوراد!')}</p>`)}
        <div class="hero-acts">${!fin && D.canWrite() ? `<button class="btn big" data-act="finish-book" data-b="${esc(b.id)}">${icon('trophy')}${L('خلّصت الكتاب', 'I finished the book', 'أنهيت الكتاب')}</button>` : ''}<button class="btn ghost big" data-go="book-${esc(b.id)}">${L('صفحة الكتاب', 'Book page')}</button></div>
        ${bookBar(b, ws, null, false)}
      </section>`;
    }
    // the portion the card names: mine, or the one holding my place when I started with the circle and read before
    // its portion (round 59: «الورد ٣» over «كمّل من ص ٢٠», never «الورد ١٠»)
    const cw = G.cardWird(b, w);
    const total = cw.to - cw.from + 1;
    const seen = G.readIn(b, prog, cw.from, cw.to, 'said'); // read here or outside the app (round 44)
    const left = Math.max(0, total - seen);
    // where I am, as inside the book (owner, 2026-12-08): behind, ahead or reading earlier pages, the button goes on
    // from my page and says «كمّل من ص N»; «يلا نقرأ» only for a book I haven't started (G.openFor)
    const at = G.openFor(b, { w });
    const startAt = at.p;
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
    /* Behind (round 36, Neon's «خطوتك دلوقتي»): no «متأخر» and no red on the card. ONE calm lapis row at the card's
       foot (under the bar since owner2-cards) says where the circle is («🚩 الحلقة في الورد ٢٧», or «الخطة في الورد ٢٧» when the whole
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
    const pl0 = G.place(b.id, true);
    const myPlace = pl0 && pl0.by === 'hand' ? +pl0.p || 0 : 0;
    const outPlan = !catchRow && !behind && D.canWrite() && V.outsidePlan && myPlace - 1 >= cw.to ? V.outsidePlan(b, cw.from, myPlace - 1, prog) : null;
    // only when one of them wasn't read in the app: a portion read here has its own «خلّصته» (owner, 2026-12-03)
    const outRow = outPlan && outPlan.whole.some((x) => !G.readHere(prog, x))
      ? `<div class="hrow cu-row ready out-row"><button class="btn jade sm" data-act="mark-out" data-b="${esc(b.id)}" data-x="${cw.from}" data-y="${myPlace - 1}">${icon('check')}${V.markWordsLbl(outPlan.whole)}</button></div>`
      : '';
    // reading from the start at my own pace (or portions from before I joined): when two a day catch the circle up;
    // while the catch-up row shows, that line is in its sheet
    const s0 = G.startOf(b);
    const slowLine = !catchRow && (s0.k === 'slow' || st === 'pre' || st === 'skip') ? V.catchUpLine(b) : '';
    // Beside the cover three lines: the title; the portion, its pages and a quiet ٪ chip; ONE status line (how much,
    // how long). The chapter lives in the portion's sheet, the finish-date forecast on the book page. Then one
    // full-width read button and a quiet row of two text buttons: «خلّصته» and «مستعجل؟». climb 52 r5: the
    // whole-book bar and its line come last, a quiet tile at the card's foot, so the button follows the book at once.
    // owner2-cards (owner, 2026-12-11: «ممكن تبقي تحت عشان متبقاش في كروت و كروت لأ»): every book's card has the same
    // skeleton (cover block, button, «خلّصته / مستعجل؟», bar), so nothing jumps when the books are swiped. What only
    // some books have (the 🔄 line, «لو قريت وردين…», the catch-up row, «علّم … خلصوا») goes in ONE slot at the foot,
    // under the bar, as calm lapis rows of one look (`.hero-note`; the tappable ones keep their lip).
    const extra = `${G.gapDay(b) ? `<p class="hrow hero-note hi-gap"><span class="cu-ic">🔄</span><span>${behind ? L('يوم تعويض: الحق اللي فاتك', 'Catch-up day: catch up', 'يوم تعويض: الحق ما فاتك') : L('يوم تعويض، مفيش ورد جديد', 'Catch-up day, no new portion', 'يوم تعويض، لا ورد جديد')}</span></p>` : ''}${slowLine ? `<p class="hrow hero-note hi-slow"><span class="cu-ic">${icon('flag')}</span><span>${slowLine}</span></p>` : ''}`;
    return `<section class="card wcard hero${behind ? ' behind' : ''}">
      ${head(`<p class="hi-w"><span>${L(`الورد ${L.num(cw.n)} • ص ${L.num(cw.from)}–${L.num(cw.to)}`, `Portion ${cw.n} • p. ${cw.from}–${cw.to}`)}</span></p>
        <p class="hi-sub hi-st">${icon(dueTxt ? 'clock' : 'file')}<span>${dueTxt ? `<b class="due ${st}">${dueTxt}</b>` : sub}</span></p>`)}
      <div class="hero-acts">
        <button class="btn big cta" data-act="read" data-b="${esc(b.id)}" data-p="${startAt}" data-wird="1">${at.cont ? L(`كمّل من ص ${L.num(startAt)}`, `Continue from p. ${startAt}`, `تابِع من ص ${L.num(startAt)}`) : L('يلا نقرأ', 'Start reading', 'لنقرأ')}${icon('play', 'flip-rtl')}</button>
      </div>
      <div class="hero-more">
        ${D.canWrite() ? `<button class="lnk sm hero-done" data-act="mark-wird" data-b="${esc(b.id)}" data-w="${esc(cw.id)}">${icon('check')}<span>${L('خلّصته', 'Mark done', 'أنهيته')}</span></button>` : ''}
        <button class="lnk sm hero-quick" data-act="read-quick" data-b="${esc(b.id)}" data-p="${startAt}" data-wird="1">${icon('clock')}${L(`مستعجل؟ ${L.count(5, 'minute')}`, 'In a hurry? 5 minutes', `مستعجل؟ ${L.count(5, 'minute')}`)}</button>
      </div>
      ${bookBar(b, ws, w, behind, cp, pct)}
      ${extra}${catchRow}${outRow}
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
        // the portion they are on (G.myCurrent): a start with the circle passes over the portions before it
        const cur = G.myCurrent(b, u);
        const ci = cur ? ws.findIndex((w) => w.id === cur.id) : ws.length;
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
        return `<b class="wb-o${side}" data-count="${g.us.length}" style="--x:${k}%${near ? `;--m:${M}%` : ''}">${g.us.slice(0, 3).map((u) => D.avatar(u, 'xs')).join('')}${g.us.length > 3 ? `<i>+${L.num(g.us.length - 3)}</i>` : ''}</b>`;
      })
      .join('');
    const who = whoLine(ahead, level, back);
    // climb 52: who is ahead of me / behind me is in the bar's label (read aloud) and in «مين وصل فين» right under the
    // card. today-o-2 (owner): no «N أوراد ورا ضهرك» under the bar in any state; the bar draws no mark for the circle
    // (the others' faces took the 👥 mark's place), so «✓ مع الحلقة» stays as the only thing under it, and nothing
    // (no empty row) when I'm not with the circle
    const circleT = ci >= 0 ? L(`الحلقة في الورد ${L.num(ci + 1)}`, `The circle is on portion ${ci + 1}`, `الحلقة في الورد ${L.num(ci + 1)}`) : '';
    const label = `${who ? `${who.replace(/<[^>]+>/g, '')} • ` : ''}${L(`الأوراد: ${L.num(doneN)} من ${L.num(ws.length)} خلصوا`, `Portions: ${doneN} of ${ws.length} done`, `الأوراد المنتهية: ${L.num(doneN)} من ${L.num(ws.length)}`)}${circleT ? ` • ${circleT}` : ''}`;
    // today-r3-2: lapis while reading, jade once the book is read whole (as «الكتاب كله», today-r2-4)
    const full = meF >= 1 || !!(D.prog(b.id) || {}).finished;
    // notes67 UI climb area 3 r1 #1: the track runs the box's whole width; under it one caption row: «✓ مع الحلقة» at
    // the start, the ٪ chip at the end, saying what it counts («٤٥٪ من الكتاب»: the card above is about the portion)
    const pctT = pct ? L(`${L.num(pct)}٪ من الكتاب`, `${pct}% of the book`, `${L.num(pct)}٪ من الكتاب`) : '';
    return `<button class="wbar${full ? ' full' : ''}" data-go="book-${esc(b.id)}" aria-label="${label}">
      <span class="wb-row"><span class="wb-track" aria-hidden="true"><i class="wb-fill" style="width:${M}%"></i>${others}<b class="wb-me" style="--x:${M}%">${D.avatar(S.me, 'xs')}</b></span></span>
      ${withCircle || pct ? `<span class="wb-foot">${withCircle ? `<span class="wb-cap" aria-hidden="true"><small>${icon('check')}${L('مع الحلقة', 'With the circle', 'مع الحلقة')}</small></span>` : ''}${pct ? `<span class="pct-chip">${pctT}</span>` : ''}</span>` : ''}
    </button>`;
  }
  /* climb 52 r4: NEAR (7% of the track) is about 19px on a phone, so the render's guess is checked once the track is
     drawn. today-r4-4 (opus): a face near mine no longer moves a full face away (عمر at 48% was drawn at 55%, so he
     looked further ahead than he was): every face stays at its own place and may slip under mine by up to 40% of a
     face. A tied group can take the side with room. A group ahead or behind stays on its own side. */
  V.after.push((scr) => {
    for (const tr of scr.querySelectorAll('.wbar .wb-track')) {
      const me = tr.querySelector('.wb-me');
      const tw = tr.clientWidth;
      if (!me || !tw) continue;
      const M = parseFloat(me.style.getPropertyValue('--x')) || 0;
      // Keep my centre 12px inside the ends and the full group inside the track.
      const at = (k, e) => Math.min(tw - e, Math.max(e, (k / 100) * tw));
      const m = at(M, 12);
      const rm = me.offsetWidth / 2 + 2; // my face and its ring
      for (const o of tr.querySelectorAll('.wb-o')) {
        const k = parseFloat(o.style.getPropertyValue('--x')) || 0;
        const fw = (o.querySelector('.av') || o).offsetWidth;
        // notes67 UI climb area 3 r1 #2, r3 #1: at most a fifth of a face (+ my ring) under mine, on the track's centre
        // line (r2's 40% and second lane read as a misplaced sprite)
        const g = Math.max(0, Math.round(rm - 0.2 * fw)); // the nearest its edge may come to my centre
        const room = k < M ? m : tw - m;
        // A crowded group stays on its own side. Show one face and the remaining count.
        if (k !== M && +o.dataset.count > 2 && room < g + o.offsetWidth) {
          const more = document.createElement('i');
          more.textContent = '+' + L.num(+o.dataset.count - 1);
          o.replaceChildren(more, o.querySelector('.av'));
        }
        const ow = o.offsetWidth;
        o.style.setProperty('--half', ow / 2 + 'px');
        const edge = Math.abs(at(k, ow / 2) - m) - ow / 2;
        if (k !== M && (edge >= g || room < g + ow)) {
          o.classList.remove('with-me', 'ahead');
          o.style.removeProperty('--m');
          o.style.removeProperty('--g');
          continue;
        }
        // r3 #1: a face at my very place sits just behind my mark, on the start side (ahead only when the start has no room)
        const ahead = k === M ? m - g - ow < 0 : k > M;
        o.classList.add('with-me');
        o.classList.toggle('ahead', ahead);
        o.style.setProperty('--m', M + '%');
        o.style.setProperty('--g', g + 'px');
      }
      unpile(tr, me);
    }
  });
  /* notes67 UI climb area 3 r1 #2, r3 #1: once every face is in place, at least ~70% of each face shows (mine over a
     friend's, or two friends'). Every face stays on the track's centre line (r2's second lane 9px up read as a
     misplaced sprite). Going out from my mark on each side, in order: a face more than a fifth hidden (by area: a
     hidden crescent at a face's edge reads as about 30%) moves out along the track by the fewest px that free it (its
     order kept); where the track's end leaves no room, it takes the least hidden place. A face just behind mine stays
     under it in stacking (`.wb-me` is on top). Sizes stay. */
  const lens = (r1, r2, d) => {
    if (d >= r1 + r2) return 0;
    if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2;
    const a = r1 * r1 * Math.acos(Math.min(1, Math.max(-1, (d * d + r1 * r1 - r2 * r2) / (2 * d * r1))));
    const b = r2 * r2 * Math.acos(Math.min(1, Math.max(-1, (d * d + r2 * r2 - r1 * r1) / (2 * d * r2))));
    const c = 0.5 * Math.sqrt(Math.max(0, (-d + r1 + r2) * (d + r1 - r2) * (d - r1 + r2) * (d + r1 + r2)));
    return a + b - c;
  };
  function unpile(tr, me) {
    const faces = [...tr.querySelectorAll('.wb-o')];
    for (const o of faces) o.style.removeProperty('margin-inline-start');
    if (!faces.length) return;
    const rtl = getComputedStyle(tr).direction === 'rtl';
    const t = tr.getBoundingClientRect();
    const len = t.width;
    // a disc as its centre along the track from its start (the reading direction, so both directions are one sum)
    // and its radius
    const disc = (el) => {
      const r = el.getBoundingClientRect();
      return { x: rtl ? t.right - (r.left + r.right) / 2 : (r.left + r.right) / 2 - t.left, r: r.width / 2 };
    };
    const RING = 2; // the card-coloured ring round every face covers too
    const meAv = me.querySelector('.av') || me;
    const md = disc(meAv);
    const placed = [md]; // what a face may sit under
    const items = faces.map((o) => {
      const ds = [...o.querySelectorAll('.av')].map(disc);
      const box = o.getBoundingClientRect();
      const s = rtl ? t.right - box.right : box.left - t.left;
      return { o, ds: ds.length ? ds : [disc(o)], s, e: s + box.width };
    });
    // the largest share of any of its faces hidden at a shift (by every disc placed, and each placed friend by it);
    // all on one line, so only the distance along the track counts
    const hid = (x, dx) => {
      let worst = 0;
      for (const d of x.ds) {
        const cx = d.x + dx;
        let h = 0;
        for (const p of placed) {
          const dd = Math.abs(cx - p.x);
          h += lens(d.r, p.r + RING, dd) / (Math.PI * d.r * d.r);
          if (p !== md) worst = Math.max(worst, lens(p.r, d.r + RING, dd) / (Math.PI * p.r * p.r));
        }
        worst = Math.max(worst, h);
      }
      return worst;
    };
    const MAX = 0.2;
    const side = (list, dir) => {
      for (const x of list) {
        let dx = 0;
        if (hid(x, 0) > MAX) {
          // how far it may go out before its box leaves the track
          const room = Math.max(0, Math.floor(dir > 0 ? len - x.e : x.s));
          let k = 0;
          while (k < room && hid(x, dir * k) > MAX) k++;
          // no room to free it: the least hidden of its own place and as far out as it goes
          dx = hid(x, dir * k) <= MAX || hid(x, dir * k) < hid(x, 0) ? dir * k : 0;
        }
        if (dx) x.o.style.setProperty('margin-inline-start', `${Math.round(dx)}px`);
        for (const d of x.ds) placed.push({ x: d.x + dx, r: d.r });
      }
    };
    const mid = (x) => (x.s + x.e) / 2;
    side(items.filter((y) => mid(y) > md.x).sort((a, b2) => a.s - b2.s), 1); // ahead: from my mark towards the end
    side(items.filter((y) => mid(y) <= md.x).sort((a, b2) => b2.e - a.e), -1); // behind: towards the start
  }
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
    const w = (o.wid && G.wirds(b).find((x) => x.id === o.wid)) || (iAmBehind ? grp : mine || grp);
    const members = G.readers(b); // «اقرا معاهم»: the members reading this book, not the whole circle
    if (sheet && (!w || !members.length))
      return `<p class="muted rc-none">${!w ? L('لسه مفيش خطة.', 'No plan yet.', 'لا خطة بعد.') : L('محدش بيقرا الكتاب ده لسه.', 'No one is reading this book yet.', 'لا أحد يقرأ هذا الكتاب بعد.')}</p>`;
    if (!w) return '';
    if (members.length < 2 && !sheet) {
      // a circle of one that fell behind gets the fresh start offer here too (round 36)
      const fresh = V.freshCard ? V.freshCard(b) : '';
      // others in the circle, none of them in this book (yet): they join from the book's page; or bring a friend to
      // this very book (an invite that lands on it, invite.js)
      // notes63 B5-3: or call someone from the circle to it («نادي حد من الحلقة», callfriend.js)
      const call = V.canCall && V.canCall(b) ? `<button class="btn sm ghost rs-call" data-act="book-call" data-b="${esc(b.id)}">${icon('users')}${L('نادي حد من الحلقة', 'Call someone from the circle', 'نادِ أحدًا من الحلقة')}</button>` : '';
      if (D.memberIds().length > 1)
        return `<section class="card race solo${call ? ' has-call' : ''}">${icon('users')}<div><b>${L('إنت لوحدك في الكتاب ده', "You're the only one reading this book", 'أنت وحدك في هذا الكتاب')}</b></div>${call}<button class="btn sm ghost rs-inv" data-act="invite" data-b="${esc(b.id)}">${icon('share')}${L('اعزم صاحب', 'Invite a friend', 'ادعُ صديقًا')}</button></section>${fresh}`;
      return `<section class="card race solo">${icon('users')}<div><b>${L('القراية أحلى مع حد', 'Reading is better together', 'القراءة أجمل مع الآخرين')}</b></div><button class="btn sm rs-inv" data-act="invite" data-b="${esc(b.id)}">${icon('share')}${L('اعزم', 'Invite', 'ادعُ')}</button></section>${fresh}`;
    }
    const total = w.to - w.from + 1;
    const live = new Map(D.readingNow(b.id).map((x) => [x.uid, x.p]));
    const rows = members.map((uid) => {
      const p = D.prog(b.id, uid);
      const done = !!(p && p.done && p.done[w.id]);
      // pages read inside the portion (owner, 2026-12-08; council-faces): never the page open now or `prog.last`, which
      // move without reading; «ص N» is the last page read in it. The open page only lights the dot and «اقرا مع».
      const rr = G.readOf(b, p, 'all');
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
    // n68 أفكار ١١ (owner: «and it goes away after the tap»): just cheered, the pill keeps its place a moment with a ✓
    // that pops, fades and folds away (`.rc-ok`, the «ردّ» pills' `.pk-ok` moment), then the next one (or none) comes;
    // `cheered` never offers that person again today
    const ok = !sheet && raceOk.get(b.id);
    const cheerW = (u) => L(`شجّع <bdi>${esc(D.name(u))}</bdi>`, `Cheer <bdi>${esc(D.name(u))}</bdi>`, `شجّع <bdi>${esc(D.name(u))}</bdi>`);
    const blessT = (u) => L(`بارك لـ<bdi>${esc(D.name(u))}</bdi>`, `Congratulate <bdi>${esc(D.name(u))}</bdi>`, `هنّئ <bdi>${esc(D.name(u))}</bdi>`);
    if (ok)
      action = `<button class="pill lapis rc-act rca-ok" disabled aria-label="${L('اتبعت', 'Sent', 'أُرسل')}">${icon('check')}<span>${ok.why === 'done' ? blessT(ok.u) : cheerW(ok.u)}</span></button>`;
    else if (D.canWrite() && idle)
      action = `<button class="pill lapis rc-act" data-act="race-cheer" data-to="${esc(idle.uid)}" data-b="${esc(b.id)}" data-w="${esc(w.id)}">${icon('cheer')}<span>${cheerW(idle.uid)}</span></button>`;
    else if (D.canWrite() && fresh)
      action = `<button class="pill lapis rc-act" data-act="race-cheer" data-to="${esc(fresh.uid)}" data-why="done" data-b="${esc(b.id)}" data-w="${esc(w.id)}">${icon('sparkle')}<span>${blessT(fresh.uid)}</span></button>`;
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
    // notes67 UI climb area 2 r1 #10c: someone who finished this portion gets «بارك 🎉», Today's rule for a finisher
    // (the same cheer doc, why: 'done'); «تذكير» stays for whoever is late on a portion (G.wirdStatus 'late'), «شجّع»
    // for the rest
    // reminders off for them (a break, «بلاش تذكير»: notes63 B4): a cheer instead, which still reaches them
    const nudgeFor = (r) => sheet && r.uid !== S.me && D.canWrite() && !r.done && G.wirds(b).some((x) => G.wirdStatus(b, x, r.uid) === 'late') && !(V.nudgeOff && V.nudgeOff(r.uid));
    const poke = (r) => {
      if (!sheet || r.uid === S.me || !D.canWrite()) return '';
      const behind = nudgeFor(r);
      const kind = behind ? 'poke' : 'cheer';
      const nm = esc(D.name(r.uid));
      const sent = V.sentToday(r.uid, kind, b.id);
      const name = r.done ? L(`بارك لـ⁨${nm}⁩`, `Congratulate ${nm}`, `هنّئ ⁨${nm}⁩`) : behind ? L(`ابعت تذكير لـ⁨${nm}⁩`, `Nudge ${nm}`, `ذكّر ⁨${nm}⁩`) : L(`شجّع ⁨${nm}⁩`, `Cheer ⁨${nm}⁩`,`شجّع ⁨${nm}⁩`);
      const word = sent ? L('اتبعت', 'Sent', 'أُرسل') : r.done ? L('بارك 🎉', 'Congrats 🎉', 'هنّئ 🎉') : behind ? L('تذكير', 'Nudge', 'ذكّر') : L('شجّع', 'Cheer', 'شجّع');
      return `<button class="rc-poke ${behind ? 'nudge' : 'cheer'}${r.done ? ' done' : ''}${sent ? ' sent' : ''}" data-act="poke" data-to="${esc(r.uid)}" data-kind="${kind}" data-b="${esc(b.id)}"${r.done ? ` data-why="done" data-w="${esc(w.id)}"` : ''} aria-label="${sent ? `${name}: ${L('اتبعت النهارده', 'sent today', 'أُرسل اليوم')}` : name}">${sent || r.done ? '' : icon(behind ? 'hand' : 'cheer')}${sent ? icon('check') : ''}<span>${word}</span></button>`;
    };
    // c53-T14: a finished row says the key's own word beside the ✓ («خلّص», as «الأوراد كلها»'s key), in the sheet and on
    // Today's card
    // notes67 UI climb area 2 r2 #1: in the sheet, someone who gets «تذكير» (late on a portion of this book) reads
    // «متأخر» in the status column instead of «لسه», so the button follows a state the row shows
    const rowHtml = (r) => {
      const late = !r.done && !r.at && nudgeFor(r);
      return `<li><button class="rc-row${r.uid === S.me ? ' me' : ''}${r.done ? ' done' : ''}${late ? ' late' : ''}" data-act="who" data-uid="${esc(r.uid)}" data-b="${esc(b.id)}" data-w="${esc(w.id)}">
        <span class="rc-av-s">${D.avatar(r.uid, 'sm')}${r.live ? '<i class="on-dot"></i>' : ''}${V.awayTag ? V.awayTag(r.uid) : ''}</span>
        <b dir="auto">${r.uid === S.me ? L('إنت', 'You', 'أنت') : esc(D.name(r.uid))}</b>
        <i class="rc-mini"><i style="width:${Math.round(r.f * 100)}%"></i></i>
        <small>${r.done ? L('✓ خلّص', '✓ Done', '✓ أنهى') : r.at ? `${L('ص', 'p.')} ${L.num(r.at)}` : late ? L('متأخر', 'Behind', 'متأخر') : L('لسه', 'Not yet', 'ليس بعد')}</small></button>${poke(r)}</li>`;
    };
    const t0 = sheet ? sheetTab : raceTab;
    const tab = ['now', 'all', 'book'].includes(t0) ? t0 : 'now';
    // climb 52: the title is «مين وصل فين» on every tab; the first tab names the portion («الورد ٢٢»)
    const tabs = [['now', L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`, `الورد ${L.num(w.n)}`)], ['all', L('الأوراد كلها', 'All portions', 'كل الأوراد')], ['book', L('الكتاب كله', 'Whole book', 'الكتاب كله')]];
    let pane = '';
    // notes67 UI climb area 2 r1 #10a/b: in the sheet the portion's pages and who finished it are the line over the rows
    // (it was a grey line at the foot; n68-rb, owner: not glued together — «ص ١٧–٢٠» at the start, «خلّص ١ من ٥» at
    // the end), and the sheet ends in one full-width main button:
    // «شجّع اللي ماخلّصوش (N)» (notes67 UI climb area 2 r3 #7: was «… اللي لسه», while some rows say «متأخر»; cheer-missed, the action of «شجّعهم كلهم») for the others not done and not cheered today about
    // this book, else «تمام», which closes it
    const pagesT = w.from === w.to ? `${L('ص', 'p.')} ${L.num(w.from)}` : `${L('ص', 'pp.', 'ص')} ${L.num(w.from)}–${L.num(w.to)}`;
    const doneT = doneRows.length ? L(`خلّص ${L.of(doneRows.length, members.length)}`, `${L.of(doneRows.length, members.length)} done`, `أتمّه ${L.of(doneRows.length, members.length)}`) : L('لسه محدش خلّصه', 'Nobody has finished it yet', 'لم يُنهِه أحد بعد');
    // n68-rb (owner: «it does it but doesn't go away or become disabled»): while the cheers go out the button stays
    // disabled with the count it was tapped with (redraws as each lands used to wake it with a smaller count); once
    // everyone not done was cheered today about this book (here or from their rows) it is the rows' sent look,
    // «✓ اتبعت التشجيع», disabled; «تمام» only when nobody else is left to finish
    const notDone = sheet && D.canWrite() ? rows.filter((r) => r.uid !== S.me && !r.done) : [];
    const left = notDone.filter((r) => !V.sentToday(r.uid, 'cheer', b.id));
    const busyN = cheerBusy.get(b.id);
    const cheerT = (n) => L(`شجّع اللي ماخلّصوش (${L.num(n)})`, `Cheer the ones who haven't finished (${n})`, `شجّع من لم يُنهِ (${L.num(n)})`);
    const sheetFoot = !sheet ? '' : busyN
      ? `<div class="row-btns foot rc-foot"><button class="btn" disabled aria-busy="true">${icon('cheer')}${cheerT(busyN)}</button></div>`
      : left.length
        ? `<div class="row-btns foot rc-foot"><button class="btn" data-act="cheer-missed" data-b="${esc(b.id)}" data-to="${esc(left.map((r) => r.uid).join(','))}">${icon('cheer')}${cheerT(left.length)}</button></div>`
        : notDone.length
          ? `<div class="row-btns foot rc-foot"><button class="btn rc-cheered" disabled>${icon('check')}${L('اتبعت التشجيع', 'Cheers sent', 'أُرسل التشجيع')}</button></div>`
          : `<div class="row-btns foot rc-foot"><button class="btn" data-close>${L('تمام', 'Done', 'حسنًا')}</button></div>`;
    // notes67 UI climb area 3 r1 #9b: folded, the names not shown yet size the name column too (a row of no height,
    // hidden), so «اعرض الكل» adds rows without moving the tracks' start
    const sizer = !open && shown.length < list.length ? `<li class="rc-sizer" aria-hidden="true">${list.filter((r) => !shown.includes(r)).map((r) => `<b dir="auto">${esc(D.name(r.uid))}</b>`).join('')}</li>` : '';
    if (tab === 'now' && sheet)
      pane = `<p class="rc-sub"><span>${pagesT}</span><span>${doneT}</span></p><ul class="rc-rows">${shown.map(rowHtml).join('')}</ul>`;
    else if (tab === 'now')
      pane = `<ul class="rc-rows">${shown.map(rowHtml).join('')}${sizer}</ul>
      <div class="rc-labels"><span>${raceOpen && !sheet ? '' : doneRows.length ? L(`الورد خلص عند ${L.of(doneRows.length, members.length)}`, `${L.of(doneRows.length, members.length)} done`, `أتمّ الورد ${L.of(doneRows.length, members.length)}`) : L('لسه محدش خلّصه', 'Nobody has finished it yet', 'لم يُنهِه أحد بعد')}</span>${!sheet && (order.length > shown.length || raceOpen) ? `<button class="lnk sm rc-more" data-act="race-more" aria-expanded="${raceOpen}">${raceOpen ? L('اعرض أقل', 'Show fewer', 'اعرض أقل') : L(`اعرض الكل (${L.num(order.length)})`, `Show all (${order.length})`, `اعرض الكل (${L.num(order.length)})`)}</button>` : ''}</div>`;
    else if (tab === 'all') pane = raceAll(b, members, grp || w, !sheet && V.raceCheerAll() ? new Set([...cheered, ...(idle ? [idle.uid] : fresh ? [fresh.uid] : [])]) : null);
    else pane = raceBook(b, members);
    // c53-T6: in the book page's sheet the tabs are the page's own segmented pill (.segs: the chosen one raised white)
    const tabsHtml = `<div class="${sheet ? 'segs' : 'seg'} rc-tabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" aria-selected="${k === tab}" class="${k === tab ? 'on' : ''}" data-act="race-tab" data-t="${k}">${t}</button>`).join('')}</div>`;
    if (sheet) return `<section class="race rc-sheet" data-b="${esc(b.id)}">${tabsHtml}<div class="rc-pane" data-tab="${tab}">${pane}</div>${tab === 'now' ? sheetFoot : `<div class="row-btns foot rc-foot"><button class="btn" data-close>${L('تمام', 'Done', 'حسنًا')}</button></div>`}</section>`;
    return `<section class="card race sect" data-b="${esc(b.id)}">
      <header><h3>${L('مين وصل فين', 'Group progress', 'أين وصل كل واحد')}${named ? `<small class="rc-book">${V.cover(b, 'xs')}<bdi dir="auto">${esc(b.title)}</bdi></small>` : ''}</h3>${tab === 'now' || V.raceCheerAll() ? action : ''}</header>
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
  V.raceSheet = (bid, wid) => {
    const b = S.books.get(bid);
    if (!b) return;
    sheetTab = !wid && b.status === 'done' ? 'all' : 'now';
    const body = () => {
      const bk = S.books.get(bid);
      return bk ? raceCard(bk, false, { sheet: true, wid }) : '';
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
  /* skip (n68 أفكار ١١): Today's card shows its «شجّع» pill on this tab too; the foot's button then leaves out who
     was cheered today and who that pill offers, so nobody is offered twice (null: the sheet, or the switch off) */
  function raceAll(b, members, cur, skip = null) {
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
      const so = G.readOf(b, p, 'all'); // read in the app, outside it, or kept from a mark, as the ٪ counts them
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
        // due before they joined, or skipped by their choice: a grey dashed ring, never the red «فايت»
        const st = !done && w.due < today ? G.wirdStatus(b, w, u) : '';
        const isLate = st === 'late';
        const grey = !seen && (st === 'pre' || st === 'skip') ? st : '';
        if (grey) greys.add(grey);
        if (isLate) late++;
        if (isLate && seen) marks.add('hl'); // today-r3-5: started and missed: its own sample in the key
        const t = done ? `${L('خلّص', 'done', 'أنهى')}${ld ? L(' بعد الميعاد', ', late', ' بعد الموعد') : ''}${fst ? L('، الأول', ', first', '، الأول') : ''}` : isLate ? L('فايت', 'missed', 'فائت') : seen ? L('اتبدأ', 'started', 'بُدِئ') : grey ? G.preText(grey) : L('لسه', 'not yet', 'ليس بعد');
        body += `<i class="rc-mx-c${done ? ' d' : seen ? ' h' : ''}${ld ? ' ld' : ''}${fst ? ' fst' : ''}${isLate ? ' late' : ''}${grey ? ' ' + grey : ''}${w.id === cur.id ? ' cur' : ''}"${seen ? ` style="--f:${f}%"` : ''} title="${esc(D.name(u))} • ${L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`)}: ${t}${seen ? ` (${L.of(seen, w.to - w.from + 1)})` : ''}"></i>`;
      }
      if (late && u !== S.me) missed.push({ u, late });
    }
    const names = missed.map((x) => `<bdi>${esc(D.name(x.u))}</bdi> (${L.num(x.late)})`).join(L('، ', ', '));
    // climb 52 r2: one member behind is named once, on the pill («شجّع يوسف»); the line beside it is the count only
    // (r4: with their 20px face before it, so the box says who)
    // n68: only when the pill below names them; someone left out of it (cheered today / on the top pill) keeps the name here
    const toCheer = missed.filter(({ u }) => !(skip && skip.has(u)) && !V.sentToday(u, 'cheer', b.id));
    const oneN = missed.length === 1 && D.canWrite() && toCheer.length ? missed[0].late : 0;
    const fewAr = (n) => new Intl.PluralRules('ar').select(n) === 'few';
    const oneT = !oneN ? '' : L(
      oneN === 1 ? 'ورد فايت' : oneN === 2 ? 'وردين فايتين' : `${L.count(oneN, 'wird')} ${fewAr(oneN) ? 'فايتة' : 'فايت'}`,
      `${oneN} missed`,
      oneN === 1 ? 'ورد فائت' : oneN === 2 ? 'وردان فائتان' : `${L.count(oneN, 'wird')} ${fewAr(oneN) ? 'فائتة' : 'فائتًا'}`);
    // the whole circle fell behind (round 36): a calm offer of a fresh start instead of a list of everyone
    const fresh = V.freshCard ? V.freshCard(b) : '';
    const foot = fresh || (missed.length
      ? `<div class="rc-missed"><small${oneT ? ' class="rc-m1"' : ''}>${oneT ? `${D.avatar(missed[0].u, 'xs')}<span>${oneT}</span>` : L(`فاتهم أوراد: ${names}`, `Behind: ${names}`, `فاتتهم أوراد: ${names}`)}</small>${D.canWrite() && toCheer.length ? `<button class="pill lapis" data-act="cheer-missed" data-b="${esc(b.id)}" data-to="${esc(toCheer.map((x) => x.u).join(','))}">${icon('cheer')}${toCheer.length > 1 ? L('شجّعهم كلهم', 'Cheer them all', 'شجّعهم جميعًا') : L(`شجّع <bdi>${esc(D.name(toCheer[0].u))}</bdi>`, `Cheer <bdi>${esc(D.name(toCheer[0].u))}</bdi>`)}</button>` : ''}</div>`
      : `<small class="rc-ok">${icon('check')}${L('الكل ماشي مع الخطة', 'Everyone is on track', 'الجميع ماضٍ مع الخطة')}</small>`); // area 3 r1 #8b: a jade ✓ pill, as «مع الحلقة»
    // grid-words (owner's call): «اتبدأ / فايت» say what the portion is, so they fit every reader (were «بدأ / فاته»)
    // c53-T16: the key's items are words in one balanced paragraph (the CSS balances its lines: «4 + 3», never one item
    // alone on the last line)
    const keyItems = [
      `<span><i class="rc-mx-c d"></i>${L('خلّص', 'Done', 'أنهى')}</span>`,
      marks.has('ld') ? `<span><i class="rc-mx-c d ld"></i>${L('بعد الميعاد', 'Late', 'بعد الموعد')}</span>` : '',
      marks.has('fst') ? `<span><i class="rc-mx-c d fst"></i>${L('الأول', 'First')}</span>` : '',
      `<span><i class="rc-mx-c h"></i>${L('اتبدأ', 'Started', 'بُدِئ')}</span>`,
      `<span><i class="rc-mx-c"></i>${L('لسه', 'Not yet', 'ليس بعد')}</span>`,
      `<span><i class="rc-mx-c late"></i>${L('فايت', 'Missed', 'فائت')}</span>`,
      marks.has('hl') ? `<span><i class="rc-mx-c h late" style="--f:50%"></i>${L('اتبدأ وفايت', 'Started, missed', 'بُدِئ وفائت')}</span>` : '',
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
      return { u, f: b.pages ? G.readPct(b, p) : Math.min(1, G.readIn(b, p, F, E, 'all') / N), done };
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
  const MX_GAP = 4, MX_STEP = 24, MX_MIN = 23;
  const mxFit = (wrap) => {
    const mx = wrap.firstElementChild;
    const nm = mx && mx.querySelector('.rc-mx-n');
    if (!nm) return;
    const n = +mx.style.getPropertyValue('--n') || 0;
    const cs = getComputedStyle(wrap);
    const ps = parseFloat(cs.paddingInlineStart) || 0;
    // notes67 UI climb area 3 r2 #4b: the names' column may keep a margin before the first dot column (8px in all)
    const nw = nm.getBoundingClientRect().width + (parseFloat(getComputedStyle(nm).getPropertyValue('margin-inline-end')) || 0);
    const room = wrap.clientWidth - ps - (parseFloat(cs.paddingInlineEnd) || 0) - nw;
    let c = MX_STEP - MX_GAP;
    // notes67 UI climb area 3 r3 #3: when every column fits at a slightly smaller step (down to 23px: the 16px marks
    // and the current one's 22px ring keep clear of each other), they all show (at 390px ten did not: ٩ under the fade,
    // ١٠ off the screen)
    if (room > 0 && n * MX_STEP > room && n * MX_MIN <= room) c = Math.floor((room / n - MX_GAP) * 10) / 10;
    else if (room > 0 && n * MX_STEP > room) c = Math.floor((room / Math.max(1, Math.floor(room / MX_STEP)) - MX_GAP) * 10) / 10;
    const cv = c + 'px', nv = Math.round(ps + nw + MX_GAP) + 'px';
    if (wrap.style.getPropertyValue('--mxc') !== cv) wrap.style.setProperty('--mxc', cv);
    if (wrap.style.getPropertyValue('--mxn') !== nv) wrap.style.setProperty('--mxn', nv);
  };
  /* r3 #3: whether a column really goes past the grid's end edge (the last number's far side beyond its room), not a
     star or a ring poking a few px past the last column: only then does the end fade */
  const mxPast = (wrap) => {
    const hs = wrap.querySelectorAll('.rc-mx-h');
    const last = hs[hs.length - 1];
    if (!last) return wrap.scrollWidth - wrap.clientWidth > 2;
    const cs = getComputedStyle(wrap);
    const wr = wrap.getBoundingClientRect(), lr = last.getBoundingClientRect();
    return cs.direction === 'rtl' ? lr.left < wr.left + (parseFloat(cs.paddingLeft) || 0) - 1 : lr.right > wr.right - (parseFloat(cs.paddingRight) || 0) + 1;
  };
  const mxEdge = (wrap) => {
    mxFit(wrap);
    const max = wrap.scrollWidth - wrap.clientWidth;
    const x = Math.abs(wrap.scrollLeft);
    wrap.classList.toggle('more-end', max > 2 && x < max - 2 && mxPast(wrap));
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
    if (!cur || (!mxUser.has(key) && !mxPast(wrap) && !Math.abs(wrap.scrollLeft))) return; // r3 #3: all in view: no scroll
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

  /* n68 أفكار ١١: Today's «شجّع X» / «بارك لـX» pill over «مين وصل فين» shows on all three tabs (Settings › الحلقة,
     «"شجّع" في كل التابات», `raceCheerAll` per phone, on by default; off = the first tab only, as before). Once the cheer
     landed the pill shows a ✓ that pops, fades and folds away (book id → {u, why} in `raceOk`, 950ms; reduced motion: a
     still ✓ for 700ms), then the next person (or nothing): someone cheered today is never offered again that day. */
  V.raceCheerAll = () => U.store.get('raceCheerAll', true) !== false;
  const raceOk = new Map();
  let raceBusy = false;
  V.actions['race-cheer'] = async (a) => {
    if (raceBusy) return;
    const { to, b, w, why } = a.dataset;
    a.disabled = true;
    raceBusy = true;
    let ok = false;
    try {
      ok = await V.poke(to, 'cheer', why === 'done' ? { b, wid: w, why } : { b, wid: w });
    } catch (e) {
      D.notSaved(e);
    } finally {
      raceBusy = false;
    }
    if (ok) {
      raceOk.set(b, { u: to, why: why || '' });
      setTimeout(() => {
        if ((raceOk.get(b) || {}).u === to) raceOk.delete(b);
        V.render();
      }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 700 : 950);
    }
    V.render();
  };

  // n68-rb: books whose «شجّعهم» is on its way (book id → how many it was tapped for): a second tap, or the redraws
  // as each cheer lands, never send or offer it again meanwhile
  const cheerBusy = new Map();
  V.actions['cheer-missed'] = async (a) => {
    const bid = a.dataset.b || '';
    if (cheerBusy.has(bid)) return;
    const to = [...new Set((a.dataset.to || '').split(',').filter(Boolean))];
    // a disabled button drops the focus out of its sheet, where Esc no longer reaches it: the sheet's × takes it
    const wrap = a.closest('.sheet-wrap');
    const keepFocus = () => {
      if (wrap && wrap.isConnected && !wrap.contains(document.activeElement)) {
        const x = wrap.querySelector('.sh-head [data-close]');
        if (x) x.focus({ preventScroll: true });
      }
    };
    a.disabled = true;
    keepFocus();
    cheerBusy.set(bid, to.length);
    let sent = 0;
    try {
      // the book read once: the redraws as each cheer lands may change this very button
      for (const u of to) if (await V.poke(u, 'cheer', { b: bid, quiet: true })) sent++;
    } catch (e) {
      D.notSaved(e); // the ones not cheered yet stay on the button
      return;
    } finally {
      cheerBusy.delete(bid);
      V.render();
      V.refreshSheets();
      keepFocus();
    }
    U.toast(sent ? L(`التشجيع وصل لـ${L.count(sent, 'member')} 👏`, `Cheered ${sent} ${sent > 1 ? 'members' : 'member'} 👏`, `وصل التشجيع إلى ${L.count(sent, 'member')} 👏`) : L('اتبعت النهارده خلاص 🙂', 'Already sent today 🙂', 'أرسلته اليوم بالفعل 🙂'));
  };

  /* ---------- a late joiner starts from the first portion at their own pace (round 34; owner, 2026-12-10) ----------
     Nobody starts a book from its middle: there is no choice to make any more. A late start is «على مهلي»
     (`prog.from = {k: 'slow', at}`, G.startOf): the earlier portions stay «قبل ما تنضم» until read, and a personal
     line says when two portions a day catch the circle up. 'join' / 'catch' (start, or go on, with the circle at its
     portion) are no longer written since 2026-12-10; members who chose them keep them. */
  const joinKey = (bid) => `joinAsk:${(A.P && A.P.circle && A.P.circle() && A.P.circle().id) || ''}:${bid}:${S.me}`;
  V.catchUpLine = (b) => {
    const c = G.catchUpDay(b);
    if (!c) return '';
    const day = L.weekdayLong(c.d);
    const when = c.days <= 0 ? L('النهارده', 'today', 'اليوم') : c.days === 1 ? L('بكرة', 'tomorrow', 'غدًا') : c.days < 7 ? L(`يوم ${day}`, `on ${day}`, `يوم ${day}`) : L(`يوم ${L.dayShort(c.d)}`, `on ${L.dayShort(c.d)}`, `يوم ${L.dayShort(c.d)}`);
    return L(`لو قريت ${L.count(c.k, 'wird')} في اليوم هتلحقهم ${when}`, `Read ${c.k} portions a day and you'll catch up ${when}`, `لو قرأت ${L.count(c.k, 'wird')} في اليوم فستلحق بهم ${when}`);
  };
  /* Saved by itself, once (per phone and book), for a member who joined while the book was under way and hasn't
     chosen or finished a portion yet: on Today, never while a sheet or the book is open (where the join sheet used to
     come), and only on a fresh copy online (saveProg writes the whole progress doc). Done only once it is saved; a
     failed save is tried again on a later render or when the connection is back. Once saved, the welcome sheet
     (V.welcomeSheet, bookjoin.js) says so, its button only closing it. */
  const wantsSlowStart = (b) => {
    if (!b || !D.canWrite() || !D.joined()) return false;
    const saved = U.store.get(joinKey(b.id), '');
    if (saved) return saved === 'pending' && G.reads(b);
    // only a book I read; a book I joined by hand («اقرا معاهم», `in` = the time) got its start there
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
  let joinSaving = false;
  const slowStartSoon = () => {
    if (V.state.route !== 'home' || joinT || joinSaving) return;
    const b = [...S.books.values()].find((x) => (x.status || 'reading') === 'reading' && wantsSlowStart(x));
    if (!b) return;
    joinT = setTimeout(async () => {
      joinT = 0;
      if (V.state.route !== 'home' || V.sheets.length || (A.R && A.R.isOpen && A.R.isOpen()) || !wantsSlowStart(b)) return;
      if (!D.fresh() || navigator.onLine === false || joinSaving) return;
      joinSaving = true;
      try {
        if (U.store.get(joinKey(b.id), '') !== 'pending') {
          await D.saveProg(b.id, { from: { k: 'slow', at: U.nowIso() } });
          U.store.set(joinKey(b.id), 'pending');
        }
        // then the welcome (owner's pick «ج», 2026-12-10): saved already, so its button only closes it
        if (V.welcomeSheet && V.state.route === 'home' && !V.sheets.length && !(A.R && A.R.isOpen && A.R.isOpen()) && V.takeAuto()) {
          U.store.set(joinKey(b.id), U.today());
          V.welcomeSheet(b);
        }
      } catch (e) {
        // not saved: a later render, or the connection back, tries again
      } finally {
        joinSaving = false;
      }
    }, 1200);
  };
  V.after.push(slowStartSoon);
  window.addEventListener('online', () => setTimeout(slowStartSoon, 1500));


  /* Under the main card: today's quests as one quiet row («مهام النهارده ٢ من ٣», a step per quest towards the
     chest, lit from the start side like every bar: climb 52 r2); a tap opens the full card in a sheet, or the chest
     itself once the three are done. */
  /* A row on Today whose thing is finished can go (owner, 2026-12-24): the ✕ in its arrow's place, or a swipe. It comes
     back by itself with the next one: `key` = the day of the quests, the week of «الملعب». Kept per phone and circle. */
  const rowKey = (id) => V.circleKey('rowOff:' + id);
  V.doneRow = (id, key, html) => (U.store.get(rowKey(id), '') === key ? '' : `<div class="hrow-w" data-row="${esc(id)}" data-k="${esc(key)}">${html}
    <button type="button" class="hrow-x" data-act="row-off" aria-label="${L('شيله من «اليوم»', 'Remove from Today', 'أزله من «اليوم»')}">${icon('close')}</button></div>`);
  function rowOff(w, dir = 0) {
    if (!w || w.dataset.gone) return;
    w.dataset.gone = 1;
    const { row, k } = w.dataset;
    const done = () => {
      U.store.set(rowKey(row), k);
      w.remove(); // the drawing comes a moment later
      V.render();
      rowRoom(false);
      U.toast(`${icon('check')}<span>${L('اتشال من «اليوم»', 'Removed from Today', 'أُزيل من «اليوم»')}</span><button type="button" class="lnk undo" data-act="row-back" data-row="${esc(row)}">${L('رجّعه', 'Undo', 'أعده')}</button>`, 'undo');
    };
    if (Goff() || !w.animate) return done();
    rowRoom(true);
    const x = (dir || (document.documentElement.dir === 'rtl' ? -1 : 1)) * innerWidth;
    w.animate([{}, { transform: `translateX(${x}px)`, opacity: 0 }], { duration: 220, easing: 'ease-in', fill: 'forwards' });
    w.animate([{ height: w.offsetHeight + 'px', marginBottom: 0 }, { height: 0, marginBottom: -(parseFloat(getComputedStyle(w.parentElement).rowGap) || 0) + 'px' }], { duration: 160, delay: 200, easing: 'ease-out', fill: 'both' }).onfinish = done;
  }
  /* While a row moves sideways the page keeps its width: past the screen's edge the row is cut off, it never makes the
     page wider (in Arabic the phone then scrolled to the empty side: a white page for a moment; owner, 2026-12-24) */
  const rowRoom = (on) => document.getElementById('screen').classList.toggle('row-on', on);
  const Goff = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  V.actions['row-off'] = (a) => rowOff(a.closest('.hrow-w'));
  V.actions['row-back'] = (a) => {
    U.store.del(rowKey(a.dataset.row));
    U.toastDrop((html) => html.includes('data-act="row-back"'));
    V.render();
  };
  // the swipe, as on the cheers: it follows the finger, past a third or a flick it goes, else it springs back
  let rs = null;
  addEventListener('pointerdown', (e) => {
    const w = e.isPrimary && !(e.pointerType === 'mouse' && e.button) && e.target.closest?.('#screen[data-route="home"] .hrow-w');
    rs = w && !V.sheets.length ? { w, id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, dx: 0, on: false } : null;
  }, true);
  addEventListener('pointermove', (e) => {
    if (!rs || e.pointerId !== rs.id) return;
    const dx = e.clientX - rs.x, dy = e.clientY - rs.y;
    if (!rs.on) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) <= Math.abs(dy)) return void (rs = null);
      rs.on = true;
      rowRoom(true);
      try { rs.w.setPointerCapture(e.pointerId); } catch (er) { /* gone */ }
    }
    if (e.cancelable) e.preventDefault();
    rs.dx = dx;
    rs.w.style.transform = `translateX(${dx}px)`;
  }, { capture: true, passive: false });
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, (e) => {
    const r = rs;
    if (!r || e.pointerId !== r.id) return;
    rs = null;
    if (!r.on) return;
    pkSwallow(); // the row under the finger isn't opened
    const fast = Math.abs(r.dx) > 30 && Math.abs(r.dx) / Math.max(1, e.timeStamp - r.t) > 0.5;
    if (ev === 'pointerup' && (Math.abs(r.dx) > r.w.offsetWidth * 0.35 || fast)) {
      U.buzz('soft');
      return rowOff(r.w, Math.sign(r.dx));
    }
    const from = r.w.style.transform;
    r.w.style.transform = '';
    if (!Goff() && r.w.animate) r.w.animate([{ transform: from }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,1.3,.4,1)' }).onfinish = () => rowRoom(false);
    else rowRoom(false);
  }, true);

  function questsRow(primary) {
    const q = G.myQuests();
    if (!q.length) return '';
    const n = q.filter((x) => x.done).length;
    const away = A.Q && A.Q.elsewhere ? A.Q.elsewhere() : null; // done in another circle of mine (notes73 r8)
    const all = !!away || n === q.length;
    const opened = !!(A.Q && A.Q.chestOpened());
    const ready = all && !opened;
    const t = ready ? L('افتح الصندوق!', 'Open the chest!', 'افتح الصندوق!') : L('مهام النهارده', "Today's quests", 'مهام اليوم');
    const end = opened ? L('✓ الصندوق اتفتح', '✓ Chest opened', '✓ فُتح الصندوق') : L.of(away ? q.length : n, q.length);
    // round 43: a quest to do, on one line under the title (its words, so a new set shows on Today). climb 52: no
    // «الجاية:» label, and never the reading quest of the book on the card right above (said once on the screen)
    const onCard = (x) => !!primary && (x.id === 'wird' || x.id === 'catch') && x.act && x.act.read === primary.id;
    const next = all ? null : q.find((x) => !x.done && !onCard(x));
    // A page count under way says what is left («فاضلك ٤ صفحات»), not the whole count again (owner, n76: for everyone).
    const left = next && next.id === 'read' && next.unit === 'p' && next.have > 0 ? next.need - next.have : 0;
    const words = left > 0
      ? L(`فاضلك ${L.count(left, 'page')}`, `${left} ${left === 1 ? 'page' : 'pages'} to go`, `تبقّى لك ${L.count(left, 'page')}`)
      : next && (next.words || G.questText(next));
    const sub = next ? `<small class="qr-next"><span>${words}</span></small>` : '';
    const row = `<button class="hrow qrow${ready ? ' ready' : ''}${opened ? ' opened' : ''}${sub ? ' has-next' : ''}" data-act="${ready ? 'chest' : 'quests'}">
      <span class="qr-ic">${icon(opened ? 'check' : 'chest')}</span>
      <span class="qr-tt"><b class="qr-t">${t}${G.offToday() ? ' 🌴' : ''}</b>${sub}</span>
      <span class="qr-steps" aria-hidden="true">${q.map((x, i) => `<i class="${away || i < n ? 'on' : ''}"></i>`).join('')}</span>
      <small class="qr-n">${end}</small>${icon('fwd', 'flip-rtl qr-go')}
    </button>`;
    return opened ? V.doneRow('quests', U.today(), row) : row;
  }
  V.actions['mark-wirds'] = (a) => V.markWirds(a.dataset.b, a.dataset.ws.split(',').filter(Boolean));
  V.actions['mark-out'] = (a) => V.markOutside(a.dataset.b, +a.dataset.x, +a.dataset.y).catch(() => U.toast(L('ماتحفظش، جرّب تاني', "Couldn't save, try again", 'لم يُحفظ، حاول مرة أخرى'), 'warn')); // round 44 (E)

  /* Catch-up plan: pages a day for a few choices of days, read the late portions in order, or mark the ones read elsewhere. */
  V.actions['catch-up'] = (a) => {
    if (A.Use) A.Use.hit('cu.open');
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
    const startAt = G.openFor(b, { w: first, mode: 'portion' }).p;
    // my place is already past it, or well before it in a book I started (round 59): go on from there
    const past = startAt > first.to || startAt < first.from;
    // what left the Today card lives here: the whole catch-up (pages and time), when two a day catch up, the small
    // step for today with its button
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
        <p class="cu-lead">${L(`فاضلك ${L.count(n, 'wird')} (${L.count(bh.pages, 'page')} • ${t}) ${to}`, `${n} portion${n > 1 ? 's' : ''} (${bh.pages} pages • ${t}) ${to}`, `بقي لك ${L.count(n, 'wird', 'nom')} (${L.count(bh.pages, 'page')} • ${t}) ${to}`)}</p>
        ${line ? `<p class="cu-line">${icon('flag')}<span>${line}</span></p>` : ''}
        <ul class="cu-opts">${opts.map((o) => `<li><b>${o.d === 7 ? L('أسبوع', 'A week') : o.d === 14 ? L('أسبوعين', 'Two weeks') : L.count(o.d, 'day')}</b><span>${L(`~${L.count(o.n, 'page')} في اليوم`, `~${o.n} pages a day`)}</span></li>`).join('')}</ul>
        <div class="cu-step"><span>${icon('bolt')}${L(`اقرا ${L.count(ten, 'page')} بس النهارده`, `Just ${ten} pages today`, `اقرأ ${L.count(ten, 'page')} فقط اليوم`)}</span><button class="btn ghost sm" data-act="read" data-b="${esc(b.id)}" data-p="${startAt}" data-wird="1" data-close>${icon('play', 'flip-rtl')}${L('يلا', 'Go', 'هيا')}</button></div>
        <div class="cu-btns">
          <button class="btn big full" data-act="read" data-b="${esc(b.id)}" data-p="${startAt}" data-wird="1" data-close>${icon('play', 'flip-rtl')}${past ? L(`كمّل من ص ${L.num(startAt)}`, `Continue from p. ${startAt}`, `تابِع من ص ${L.num(startAt)}`) : L(`ابدأ من الورد ${L.num(first.n)}`, `Start with portion ${first.n}`, `ابدأ من الورد ${L.num(first.n)}`)}</button>
        </div>
        <details class="cu-mark"><summary>${L('قريتهم برّه التطبيق؟', 'Read them elsewhere?', 'قرأتها خارج التطبيق؟')}</summary>
          <form id="cu-form">${bh.late.map((w) => `<label class="check"><input type="checkbox" value="${esc(w.id)}" ${bh.readyToMark.includes(w) ? 'checked' : ''}><span>${L(`الورد ${L.num(w.n)} • ص ${L.num(w.from)}–${L.num(w.to)}`, `Portion ${w.n} • p. ${w.from}–${w.to}`)}</span></label>`).join('')}
          <small class="muted">${L('الأوراد اللي قبل اختيارك هتتعلّم كمان.', 'Earlier portions will be marked too.', 'ستُعلَّم الأوراد السابقة لاختيارك أيضًا.')}</small>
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
  V.actions.quests = () => (A.Use && A.Use.hit('quests.open'), V.sheet({
    title: L('مهام النهارده', "Today's quests", 'مهام اليوم') + V.setHelp('quests'),
    html: questsBlock(),
    onMount: (body, api) => questsHead(api),
    onData: (body, api) => {
      body.innerHTML = questsBlock();
      questsHead(api);
    },
  }));

  V.actions.who = (a) => {
    const uid = a.dataset.uid;
    const items = [{ ic: 'user', t: L(`ملف \u2068${esc(D.name(uid))}\u2069`, `${esc(D.name(uid))}'s profile`) + (V.awayLine ? V.awayLine(uid) : ''), fn: () => V.go('me', { uid }) }];
    if (uid !== S.me && D.canWrite()) {
      if (!V.sentToday(uid, 'cheer', a.dataset.b)) items.unshift({ ic: 'clap', t: L('ابعت تشجيع', 'Send a cheer', 'أرسل تشجيعًا'), fn: () => V.poke(uid, 'cheer', { b: a.dataset.b, wid: a.dataset.w }) });
      const p = D.prog(a.dataset.b, uid);
      const bk = S.books.get(a.dataset.b);
      const ww = bk && G.wirds(bk).find((x) => x.id === a.dataset.w);
      const ws0 = ww ? G.wirdStatus(bk, ww, uid) : '';
      if (!V.sentToday(uid, 'poke', a.dataset.b) && !(p && p.done && p.done[a.dataset.w]) && (ws0 === 'late' || ws0 === 'now') && !(V.nudgeOff && V.nudgeOff(uid))) items.splice(1, 0, { ic: 'hand', t: L('ابعت تذكير بالورد', 'Send a reminder', 'أرسل تذكيرًا بالورد'), fn: () => V.poke(uid, 'poke', { b: a.dataset.b, wid: a.dataset.w }) });
    }
    V.menu(items);
  };
  V.actions['finish-book'] = (a) => V.finishBook(a.dataset.b);
  /* «مستعجل؟ ٥ دقايق بس»: the book with a 5-minute focus session (at the end it offers 5 more). */
  V.actions['read-quick'] = async (a) => {
    if (A.Use) A.Use.hit('home.quick');
    await A.R.open(a.dataset.b, a.dataset.p ? { page: +a.dataset.p, wird: !!a.dataset.wird } : {});
    if (A.R.focusQuick) setTimeout(() => A.R.focusQuick(5), 700);
  };

  /* n68 أفكار ٩: why a cheer came, one short quiet line under it on Today («خلّصت الورد ٤ • من ساعة»), only when the
     cheer doc says it: a reaction to my finished portion or book (`why: 'rx'`, rx.js), or a cheer about a portion or a
     book (`wid` / `b`: «شجّع X» on the race card, «شجّعهم كلهم»). A congratulation already names its portion in its
     own words, a cheer with no book (a «ردّ», a quest's cheer, a member's menu) has no reason known: no line. The
     book's title is added when I read more than one book. Settings › الحلقة «سبب التشجيع» (`pokeWhy` per phone, on). */
  V.pokeWhyOn = () => U.store.get('pokeWhy', true) !== false;
  function pokeWhy(p, b, w) {
    if (p.why === 'done' || p.why === 'join' || !b) return '';
    const t = `<bdi>${esc(b.title || '')}</bdi>`;
    const many = (V.homeBooks ? V.homeBooks() : []).filter((x) => S.books.has(x.id)).length > 1;
    const inB = many && b.title ? L(` في ${t}`, ` in ${t}`, ` في ${t}`) : '';
    if (p.why === 'rx') {
      if (w) return L(`خلّصت الورد ${L.num(w.n)}${inB}`, `You finished portion ${w.n}${inB}`, `أتممت الورد ${L.num(w.n)}${inB}`);
      return p.wid ? '' : L(`خلّصت ${t}`, `You finished ${t}`, `أتممت ${t}`);
    }
    if (w) return L(`عشان الورد ${L.num(w.n)}${inB}`, `For portion ${w.n}${inB}`, `من أجل الورد ${L.num(w.n)}${inB}`);
    // a cheer about a book alone («شجّعهم كلهم») says which book only when I read more than one: with one book it
    // would say nothing the card doesn't
    return p.wid || !b.title || !many ? '' : L(`عشان ${t}`, `For ${t}`, `من أجل ${t}`);
  }

  /* notes70 (رجوع: اليوم ٩; the owner: «the whole cheer goes … a dismissal animation, like it moves right or left as if
     it is walking away, and the × is removed»). A cheer row (one cheer, the folded «٣ تشجيع» row, or each line opened
     in place) leaves the same way whatever sends it: it slides sideways off while fading (280ms, ease-in), then the
     room it took closes (200ms), then it is dismissed as × did (V.dismissPokeIds: `dismissed:<me>` + `priv.pokeX`, the
     same data; gone on every phone and doesn't come back). Reduced motion: it fades, then closes.
     - after «ردّ» / «ردّ على الكل»: the ✓ a moment (500ms), then the rows of the cheers answered go (pkAfterReply);
     - a swipe either way: the row follows the finger (pointer events: touch, mouse, pen; `touch-action: pan-y` keeps
       the page's scroll; the direction locks after 10px); past 35% of its width or a quick flick it flies off that way,
       else it springs back. The folded row is the whole group (all of them, as its × was); an opened line is that one,
       and when the last line goes the card closes;
     - no × to the eye: a visually hidden «إخفاء» button per row (`.pk-x`) for screen readers and the keyboard (it
       shows while focused from the keyboard).
     What is leaving lives here (`pkOut`), and the rows are drawn from it, so a redraw mid-way keeps them going. */
  const pkOut = { rows: new Map(), shut: null }; // pid ('sum' = the folded row) → {dir, x0, phase, h}; shut: the card
  let pkDrag = null; // the swipe under way: {pid, id (pointer), x, y, dx, on, s: [[t, dx]…]}
  const pkCalm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const pkScr = () => document.getElementById('screen');
  const pkRowCls = (pid) => {
    const st = pkOut.rows.get(pid);
    return (st ? ` pk-fly${st.phase === 'shut' ? ' pk-shut' : ''}` : '') + (pkDrag && pkDrag.on && pkDrag.pid === pid ? ' pk-drag' : '');
  };
  const pkRowStyle = (pid) => {
    const st = pkOut.rows.get(pid);
    return st ? ` style="--pk-x0:${st.x0}px;--pk-dir:${st.dir};--pk-h:${st.h}px"` : '';
  };
  const pkSec = (cls) => {
    const sh = pkOut.shut;
    return `class="${cls}${sh ? ' pk-shut' : ''}"${sh ? ` style="--pk-h:${sh.h}px;--pk-mt:${sh.mt}px;--pk-mb:${sh.mb}px"` : ''}`;
  };
  const pkX = (pid, t) => `<button class="pk-x" data-act="pk-x" data-pid="${esc(pid)}" aria-label="${t}">${icon('close')}</button>`;
  // the cheers a row stands for: the folded row = every one of mine (as its × was), else the row's own
  const pkIds = (pid) => (pid === 'sum' ? V.myPokes().map((p) => p.id) : [pid]);
  const pkRow = (pid) => {
    const s = pkScr();
    return s && s.querySelector(`.pokes [data-pid="${CSS.escape(pid)}"]`);
  };
  /* pids: the rows that walk away; ids: the cheers dismissed once they are gone; dir: −1 / 1 (0: the inline end);
     x0: where the finger left it; then: run before the redraw that drops them */
  function pkLeave(pids, ids, dir, x0, then) {
    const calm = pkCalm();
    const d = calm ? 0 : dir || (document.documentElement.dir === 'rtl' ? -1 : 1);
    for (const pid of pids) pkOut.rows.set(pid, { dir: d, x0: calm ? 0 : Math.round(x0 || 0), phase: 'fly', h: 0 });
    if (pkDrag && pids.includes(pkDrag.pid)) pkDrag = null;
    const s0 = pkScr();
    if (s0) s0.style.removeProperty('--pkx');
    V.render();
    setTimeout(() => {
      const scr = pkScr();
      const sec = scr && scr.querySelector('.home .pokes');
      // the whole card closes when nothing would be left in it (a single or folded row; every opened line leaving)
      const whole = !!sec && (!sec.classList.contains('open') || [...sec.querySelectorAll('.pk-list > .poke')].every((r) => pkOut.rows.has(r.dataset.pid)));
      if (whole) {
        const g = parseFloat(getComputedStyle(sec.parentElement).rowGap) || 0;
        const last = !sec.nextElementSibling;
        pkOut.shut = { h: sec.offsetHeight, mt: last ? -g : 0, mb: last ? 0 : -g };
      } else {
        for (const pid of pids) {
          const st = pkOut.rows.get(pid);
          const r = pkRow(pid);
          if (st) Object.assign(st, { phase: 'shut', h: r ? r.offsetHeight : 0 });
        }
      }
      V.render();
      setTimeout(() => {
        for (const pid of pids) pkOut.rows.delete(pid);
        if (whole) {
          pkOut.shut = null;
          pokesOpen = false;
        }
        if (then) then();
        V.dismissPokeIds(ids);
      }, 200);
    }, 280);
  }
  // after «ردّ»: the cheers of the people just answered go, with the rows that show them
  function pkAfterReply(done) {
    const clear = () => done.forEach((u) => backOk.delete(u));
    const pokes = V.myPokes();
    const ids = pokes.filter((p) => done.includes(p.from) && p.kind === 'cheer' && !(V.isJoinCall && V.isJoinCall(p))).map((p) => p.id);
    const scr = pkScr();
    const sec = scr && scr.dataset.route === 'home' && scr.querySelector('.home .pokes');
    if (!ids.length) return clear(), V.render();
    if (sec && !pkOut.shut) {
      if (sec.classList.contains('open')) {
        const pids = ids.filter((id) => sec.querySelector(`.pk-list > [data-pid="${CSS.escape(id)}"]`) && !pkOut.rows.has(id));
        if (pids.length) return pkLeave(pids, ids, 0, 0, clear);
      } else if (ids.length === pokes.length && sec.querySelector('[data-pid="sum"]') && !pkOut.rows.has('sum')) return pkLeave(['sum'], ids, 0, 0, clear);
      else if (sec.querySelector(`[data-pid="${CSS.escape(ids[0])}"]`) && !pkOut.rows.has(ids[0])) return pkLeave([ids[0]], ids, 0, 0, clear);
    }
    clear();
    V.dismissPokeIds(ids);
  }
  V.actions['pk-x'] = (a) => {
    const pid = a.dataset.pid;
    if (pkOut.rows.has(pid) || pkOut.shut) return;
    pkLeave([pid], pkIds(pid), 0, 0);
  };
  // the swipe
  const pkSwallow = () => {
    const f = (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    addEventListener('click', f, true);
    setTimeout(() => removeEventListener('click', f, true), 350);
  };
  addEventListener('pointerdown', (e) => {
    if (pkDrag || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const row = e.target.closest && e.target.closest('#screen[data-route="home"] .pokes .poke[data-pid]');
    if (!row || pkOut.shut || pkOut.rows.has(row.dataset.pid) || (V.sheets && V.sheets.length)) return;
    pkDrag = { pid: row.dataset.pid, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, on: false, s: [[e.timeStamp, 0]] };
  }, true);
  addEventListener('pointermove', (e) => {
    const d = pkDrag;
    if (!d || e.pointerId !== d.id) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dx) <= Math.abs(dy)) return void (pkDrag = null); // the page's scroll
      const row = pkRow(d.pid);
      if (!row) return void (pkDrag = null);
      d.on = true;
      try {
        row.setPointerCapture(e.pointerId);
      } catch (er) { /* the pointer is gone */ }
      row.classList.remove('pk-back');
      row.classList.add('pk-drag');
    }
    if (e.cancelable) e.preventDefault();
    d.dx = dx;
    d.s.push([e.timeStamp, dx]);
    if (d.s.length > 10) d.s.shift();
    const scr = pkScr();
    if (scr) scr.style.setProperty('--pkx', dx + 'px');
  }, { capture: true, passive: false });
  const pkUp = (e) => {
    const d = pkDrag;
    if (!d || e.pointerId !== d.id) return;
    pkDrag = null;
    if (!d.on) return;
    pkSwallow(); // a swipe that began on a button never presses it
    const row = pkRow(d.pid);
    const w = (row && row.offsetWidth) || innerWidth;
    const old = d.s.find(([t]) => e.timeStamp - t <= 100) || d.s[0];
    const v = (d.dx - old[1]) / Math.max(1, e.timeStamp - old[0]);
    const flick = Math.abs(v) > 0.5 && Math.abs(d.dx) > 30 && Math.sign(v) === Math.sign(d.dx);
    if (e.type === 'pointerup' && (Math.abs(d.dx) > w * 0.35 || flick)) {
      if (U.buzz) U.buzz('soft');
      return pkLeave([d.pid], pkIds(d.pid), Math.sign(d.dx), d.dx);
    }
    // back to its place
    const scr = pkScr();
    if (row) {
      row.classList.add('pk-back');
      row.classList.remove('pk-drag');
      setTimeout(() => row.classList.remove('pk-back'), 220);
    }
    if (scr) scr.style.removeProperty('--pkx');
  };
  addEventListener('pointerup', pkUp, true);
  addEventListener('pointercancel', pkUp, true);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pkDrag && pkDrag.on) pkUp({ type: 'pointercancel', pointerId: pkDrag.id, timeStamp: e.timeStamp });
  });

  function pokesBlock() {
    const all = V.myPokes();
    const ps = all.slice(0, 4);
    if (!ps.length) return '';
    // On «اليوم» they count as seen: the tab's number goes once they have been on screen a moment.
    setTimeout(() => V.state.route === 'home' && V.seePokes() && V.nav(), 1500);
    // n68-rb (owner: «when I tap it there should be an animation, and it should go away»): a «ردّ» answered today is
    // gone (a cheer back to them today, `V.poke`'s own once-a-day rule); just answered, it shows a ✓ that pops
    // (`.pk-ok`). notes70 (رجوع: اليوم ٩, owner: «the whole cheer goes»): then the whole row walks away (pkAfterReply)
    const backBtn = (u) => backOk.has(u)
      ? `<button class="pill lapis pk-back pk-ok" disabled aria-label="${L('اتبعت', 'Sent', 'أُرسل')}">${icon('check')}<span>${L('ردّ', 'Cheer back', 'ردّ')}</span></button>`
      : backed(u) ? '' : `<button class="pill lapis pk-back" data-act="cheer-back" data-to="${esc(u)}">${icon('cheer')}${L('ردّ', 'Cheer back', 'ردّ')}</button>`;
    // climb 52 r5: opened from «٢ تشجيع 👏», a plain cheer's row is the sender's name alone (each row's «ردّ 👏» and the
    // gold card say it is a cheer); congratulations and reminders keep their words
    const row = (p, inGroup) => {
      const b = S.books.get(p.b);
      const w = b && p.wid ? G.wirds(b).find((x) => x.id === p.wid) : null;
      const call = V.isJoinCall && V.isJoinCall(p); // «تعالى نقرا … سوا» (notes63 B5-3)
      const txt = call
        ? V.joinLine(`<bdi>${esc(D.name(p.from))}</bdi>`, p.b)
        : inGroup && p.kind === 'cheer' && p.why !== 'done'
        ? `<bdi>${esc(D.name(p.from))}</bdi>`
        : p.kind === 'cheer' && p.why === 'done'
          ? L(`تهنئة من \u2068${esc(D.name(p.from))}\u2069${w ? ` على الورد ${L.num(w.n)}` : ''} 🎉`, `<bdi>${esc(D.name(p.from))}</bdi> congratulates you${w ? ` on portion ${w.n}` : ''} 🎉`, `تهنئة من \u2068${esc(D.name(p.from))}\u2069${w ? ` على الورد ${L.num(w.n)}` : ''} 🎉`)
          : p.kind === 'cheer'
          ? L(`تشجيع من \u2068${esc(D.name(p.from))}\u2069`, `${esc(D.name(p.from))} is cheering you on`, `تشجيع من \u2068${esc(D.name(p.from))}\u2069`)
          : L(`تذكير من \u2068${esc(D.name(p.from))}\u2069 ${w ? `بالورد ${L.num(w.n)}` : 'بالقراية'} 👋`, `${esc(D.name(p.from))} nudged you${w ? ` about portion ${w.n}` : ''} 👋`, `تذكير من \u2068${esc(D.name(p.from))}\u2069 ${w ? `بالورد ${L.num(w.n)}` : 'بالقراءة'} 👋`);
      const why = call || p.kind !== 'cheer' || !V.pokeWhyOn() ? '' : pokeWhy(p, b, w);
      return `<div class="poke ${p.kind}${call ? ' join' : ''}${pkRowCls(p.id)}" data-pid="${esc(p.id)}"${pkRowStyle(p.id)}>${D.avatar(p.from, 'sm')}<span class="pk-t"><b>${txt}</b><small${why ? '' : ` data-ago="${esc(p.at || '')}"`}>${why ? `<span class="pk-why">${why}</span><span class="pk-at"> • <span data-ago="${esc(p.at || '')}">${L.ago(p.at)}</span></span>` : L.ago(p.at)}</small></span>
          ${call ? (b && D.canWrite() ? `<button class="pill lapis pk-back pk-join" data-act="book-join" data-b="${esc(b.id)}">${L('اقرا معاهم', 'Read with them', 'اقرأ معهم')}</button>` : '') : p.kind === 'poke' && b ? `<button class="pill lapis pk-back" data-act="read" data-b="${esc(b.id)}">${L('اقرا', 'Read', 'اقرأ')}</button>` : D.canWrite() ? backBtn(p.from) : ''}
          ${pkX(p.id, L('إخفاء', 'Dismiss', 'إخفاء'))}</div>`;
    };
    if (ps.length === 1) return `<section ${pkSec('pokes')}>${row(ps[0])}</section>`;
    // Several: one row that says who, with «ردّ على الكل» (one pill look for every answer, climb 52 r3); a tap on it shows each one.
    const from = [...new Set(ps.map((p) => p.from))];
    const back0 = [...new Set(ps.filter((p) => p.kind === 'cheer' && !(V.isJoinCall && V.isJoinCall(p))).map((p) => p.from))];
    const back = back0.filter((u) => !backed(u));
    // n68-rb: «ردّ / ردّ على الكل» once everyone is answered: its ✓ moment while one of them was just answered, then none
    const allOk = !back.length && back0.some((u) => backOk.has(u)) ? `<button class="pill lapis pk-all pk-ok" disabled aria-label="${L('اتبعت', 'Sent', 'أُرسل')}">${icon('check')}<span>${back0.length > 1 ? L('ردّ على الكل', 'Cheer all back', 'ردّ على الجميع') : L('ردّ', 'Cheer back', 'ردّ')}</span></button>` : '';
    const nm = from.map((u) => esc(D.name(u)));
    const names = nm.length > 3 ? L(`${nm.slice(0, 2).join('، ')} و${L.num(nm.length - 2)} كمان`, `${nm.slice(0, 2).join(', ')} and ${nm.length - 2} more`, `${nm.slice(0, 2).join('، ')} و${L.num(nm.length - 2)} غيرهم`) : nm.length > 1 ? nm.slice(0, -1).join(L('، ', ', ')) + L(' و', ' and ') + nm[nm.length - 1] : nm[0];
    const kinds = new Set(ps.map((p) => p.kind));
    const kind = kinds.size > 1 ? L('تشجيع وتذكير 👏', 'Cheers and nudges 👏', 'تشجيع وتذكير 👏') : kinds.has('cheer') ? `${L.count(ps.length, 'cheer', 'nom')} 👏` : L('تذكير بالقراية 👋', 'Nudges to read 👋', 'تذكير بالقراءة 👋');
    // Open: the rows take the summary's place (nothing said twice), in one card, with a line to fold them back.
    // climb 52 r6: what they are is said once, in a head row that also folds them (its chevron, where «اطويهم» was
    // in the foot); the rows stay a face, a name and a time; the foot holds only «ردّ على الكل»
    const head = kinds.size > 1 ? L('تشجيع وتذكير', 'Cheers and nudges', 'تشجيع وتذكير') : kinds.has('cheer') ? L('تشجيع', 'Cheers', 'تشجيع') : L('تذكير بالقراية', 'Nudges to read', 'تذكير بالقراءة');
    // climb 52 r7: «ردّ على الكل» sits in that head row, before the chevron (it had a foot row of its own, ~56px with
    // nothing else in it); the head's words and its chevron both fold them (the chevron is one more tap area, hidden
    // from screen readers)
    if (pokesOpen)
      return `<section ${pkSec('pokes many open')}><div class="pk-head"><button class="pk-fold-h" data-act="pokes-open" aria-expanded="true" aria-label="${esc(head)} — ${L('اطويهم', 'Fold', 'اطوِها')}">${icon(kinds.has('cheer') ? 'cheer' : 'bell', 'pk-hic')}<b>${head}</b></button>${D.canWrite() && back.length > 1 ? `<button class="pill lapis pk-all" data-act="cheer-back" data-to="${esc(back.join(','))}">${icon('cheer')}${L('ردّ على الكل', 'Cheer all back', 'ردّ على الجميع')}</button>` : D.canWrite() && back0.length > 1 ? allOk : ''}<button class="pk-chev-b" data-act="pokes-open" aria-hidden="true" tabindex="-1">${icon('fwd', 'pk-chev')}</button></div>
        <div class="pk-list">${ps.map((p) => row(p, true)).join('')}</div>
      </section>`;
    return `<section ${pkSec('pokes many')}>
      <div class="poke sum ${kinds.has('cheer') ? 'cheer' : 'poke'}${pkRowCls('sum')}" data-pid="sum"${pkRowStyle('sum')}>
        <button class="pk-open" data-act="pokes-open" aria-expanded="${pokesOpen}"><span class="pk-avs">${from.slice(0, 3).map((u) => D.avatar(u, 'sm')).join('')}</span>
          <span class="pk-t"><b>${names}${icon('fwd', 'pk-chev')}</b><small>${kind}${all.length > ps.length ? ` • ${L(`و${L.num(all.length - ps.length)} أقدم`, `+${all.length - ps.length} older`, `و${L.num(all.length - ps.length)} أقدم`)}` : ''}</small></span></button>
        ${D.canWrite() && back.length ? `<button class="pill lapis pk-all" data-act="cheer-back" data-to="${esc(back.join(','))}">${icon('cheer')}${back.length > 1 ? L('ردّ على الكل', 'Cheer all back', 'ردّ على الجميع') : L('ردّ', 'Cheer back', 'ردّ')}</button>` : D.canWrite() ? allOk : ''}
        ${pkX('sum', L('إخفاء الكل', 'Dismiss all', 'إخفاء الكل'))}
      </div>
    </section>`;
  }
  let pokesOpen = false;
  V.actions['pokes-open'] = () => ((pokesOpen = !pokesOpen), V.render());
  V.actions['dismiss-pokes'] = () => ((pokesOpen = false), V.dismissAllPokes(), V.render());
  /* «رد التشجيع» for everyone who cheered (once a day each, like any cheer). */
  // n68-rb: answered today (a cheer to them today with no book: what «ردّ» sends, and what V.poke counts once a day)
  const backed = (u) => {
    const t = U.today();
    return [...S.pokes.values()].some((p) => p.from === S.me && p.to === u && p.kind === 'cheer' && U.isoKey(p.at) === t && !p.b);
  };
  // the ones just answered, shown with a ✓ while it pops and folds away (900ms; reduced motion: a still ✓ a moment)
  const backOk = new Set();
  let backBusy = false;
  V.actions['cheer-back'] = async (a) => {
    if (backBusy) return;
    const to = (a.dataset.to || '').split(',').filter(Boolean);
    a.disabled = true;
    backBusy = true;
    const done = [];
    try {
      for (const u of to) if (await V.poke(u, 'cheer', { quiet: true })) done.push(u);
    } catch (e) {
      D.notSaved(e);
    } finally {
      backBusy = false;
    }
    if (done.length) {
      done.forEach((u) => backOk.add(u));
      // notes70: the ✓ shows a moment (~500ms), then the whole cheer walks away (pkAfterReply)
      setTimeout(() => pkAfterReply(done), 500);
    }
    V.render();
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
    const away = Q && Q.elsewhere ? Q.elsewhere() : null;
    const all = !!away || n === q.length;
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
    // notes73 r5: from G.FREEZE_V3 the big chest holds a freeze too: a snowflake in the pill, said to a screen reader
    const bigFz = U.today() >= G.FREEZE_V3 ? `${icon('snow')}<span class="vh">${L('وحماية', 'and a freeze', 'وحماية')}</span>` : '';
    let weekT = `<i class="chest-xp q-big">${icon('gift')}${L(`الكبير ${L.xp(G.XP.bigChest)}`, `Big ${L.xp(G.XP.bigChest)}`, `الكبير ${L.xp(G.XP.bigChest)}`)}${bigFz}</i>`;
    if (wk >= bigN) {
      const bigToday = s.events.some((e) => e.kind === 'bigchest' && e.day === U.today());
      weekT = !bigToday ? L('✓ كسبت الصندوق الكبير', '✓ Big chest earned', '✓ ربحت الصندوق الكبير')
        : opened ? L('✓ الصندوق الكبير اتفتح', '✓ Big chest opened', '✓ فُتح الصندوق الكبير')
        : L('الصندوق الكبير جاهز', 'Big chest ready', 'الصندوق الكبير جاهز');
    }
    return `<section class="card quests${all ? ' complete' : ''}">
      <header><h3>${L('مهام النهارده', "Today's quests", 'مهام اليوم')}</h3><span class="q-n">${L.of(away ? q.length : n, q.length)}</span><span class="muted sm q-reset">${L(`بتتجدد بعد ${L.count(hrs, 'hour')}`, `Resets in ${L.count(hrs, 'hour')}`, `تتجدد بعد ${L.count(hrs, 'hour')}`)}</span></header>
      ${G.offToday() ? `<p class="q-off">🌴 ${L('النهارده إجازة — المهام على راحتك', "Day off today — quests if you like", 'اليوم إجازة — المهام اختيارية')}</p>` : ''}
      ${away ? `<p class="q-off">✓ ${away.name ? L(`خلصت في \u2068${esc(away.name)}\u2069`, `Done in \u2068${esc(away.name)}\u2069`, `أُنجزت في \u2068${esc(away.name)}\u2069`) : L('خلصت في حلقة تانية', 'Done in another circle', 'أُنجزت في حلقة أخرى')}</p>` : `<ul class="qlist">${q.map(row).join('')}${bonus ? row(bonus) : ''}</ul>`}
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
    // notes73 r5: the big chest's own freeze (c.bigFz) goes the same way, in one line with the day's
    const got = (c.reward === 'fz' && !c.fzXp ? 1 : 0) + (c.bigFz && !c.bigFzXp ? 1 : 0);
    const conv = (c.reward === 'fz' && c.fzXp ? 1 : 0) + (c.bigFz && c.bigFzXp ? 1 : 0);
    const extra = (c.reward === 'xp' ? 1 : 0) + conv;
    if (extra) lines.push(`<span>${L('مفاجأة الصندوق', 'Chest surprise', 'مفاجأة الصندوق')} <b>${L.xp(G.XP.chestXp * extra)}</b></span>`);
    if (conv) lines.push(`<small class="fz-xp">${icon('snow')}${L('معاك حمايتين، فبقت XP', 'You hold two freezes, so XP', 'لديك حمايتان، فصارت XP')}</small>`);
    if (got) lines.push(`<span class="sky-t">${icon('snow')}${got > 1 ? L('حمايتين للسلسلة', 'Two streak freezes', 'حمايتان للسلسلة') : L('حماية للسلسلة', 'A streak freeze', 'حماية للسلسلة')}</span>`);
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
        <blockquote class="wisdom"><small class="wz-h">${L('حكمة النهارده', "Today's wisdom", 'حكمة اليوم')}</small><p dir="auto">${esc(L(w[0], w[2]))}</p><cite>${esc(L(w[1], w[3]))}</cite></blockquote>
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
          // notes64 A3: «من غير حرق» on and the friend past my reach: open at my own place (their page would spoil it)
          const pAt = x.p && !(V.noSpoil && V.noSpoil() && x.p > D.reach(x.b)) ? x.p : 0;
          return `<button class="live-it" data-act="read" data-b="${esc(x.b)}" ${pAt ? `data-p="${pAt}"` : ''} aria-label="${esc(`${go}: ${D.name(x.uid)}${b ? ` — ${b.title}` : ''}${x.p ? ` ${L('ص', 'p.')} ${x.p}` : ''}`)}"><span class="live-av">${D.avatar(x.uid, 'md')}<i class="on-dot"></i></span><span><b>${esc(D.name(x.uid))}</b><small class="live-w"><span class="live-t">${L('في القراية', 'Reading', 'في القراءة')}</span>${where ? `<span>${where}</span>` : ''}${x.p ? cv : ''}</small></span><span class="join">${go}</span></button>`;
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
        ${/* n68 أفكار ٥٣: the faces of who is already in the circle (up to 5, not me) under «٥ أعضاء» */ ''}
        ${(() => {
          const others = [...S.members.keys()].filter((u) => u !== S.me);
          if (!others.length) return '';
          const more = others.length > 5 ? `<span class="ob-more" dir="ltr" aria-hidden="true">+${L.num(others.length - 5)}</span>` : '';
          return `<div class="ob-faces" aria-hidden="true"><span class="ob-fs">${others.slice(0, 5).map((u) => D.avatar(u, 'md')).join('')}${more}</span></div>`;
        })()}
        <h1 class="ob-circle${circle && circle.length > 18 ? ' long' : ''}">${circle ? `<bdi>${esc(circle)}</bdi>` : L('حلقة قراءة', 'A reading circle', 'حلقة قراءة')}</h1>
        ${canJoin
          ? `<form id="join-form" class="ob-form">
          <label for="join-name">${L('اسمك', 'Your name', 'اسمك')}</label>
          <input id="join-name" maxlength="40" required autocomplete="nickname" dir="auto" value="${esc(pname)}" placeholder="${L('مثلا: محمود', 'e.g. Sam', 'مثلًا: محمود')}">
          <span class="lbl">${L('اختار شخصيتك', 'Pick your character', 'اختر شخصيتك')}</span>
          <div class="emo" role="radiogroup">${(V.firstMarks ? V.firstMarks() : V.EMOJI.slice(0, 16)).map((e) => `<button type="button" class="emo-b char${e === pickedEmoji ? ' on' : ''}" data-emo="${e}" role="radio" aria-checked="${e === pickedEmoji}" aria-label="${e}">${A.Lot ? `<i class="lot" data-lot="${A.Lot.code(e)}" data-key="ob-${A.Lot.code(e)}" data-fb="${e}"${A.Play && A.Play.stillOf(e) ? ` data-still="${A.Play.stillOf(e)}"` : ''}></i>` : e}</button>`).join('')}</div>
          ${/* n68 أفكار ٥٧ (owner, after notes67 area 9 r2 #1 had put «احفظ وكمّل» on both paths): through an invite (not
            the circle's owner, who just made it) the button says «انضم للحلقة», though the join itself is done by then
            and the button saves the name and the character; the owner's path keeps «احفظ وكمّل» */ ''}
          <button class="btn big full${pname.trim() && pickedEmoji ? '' : ' wait'}" type="submit">${S.isOwner ? L('احفظ وكمّل', 'Save and continue', 'احفظ وتابع') : L('انضم للحلقة', 'Join the circle', 'انضمّ إلى الحلقة')}</button>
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
  // climb 52 r6: «احفظ وكمّل» rests at a quieter tint until a name and a character are both there (it still joins the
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
      const bookInvite = !!U.store.get('joinBook', null);
      if (V.joinLanding) V.joinLanding();
      V.welcomeCards(false, bookInvite);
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
