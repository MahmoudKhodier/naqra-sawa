/* «اقرا معاهم» (owner's pick «ب», 2026-12-01): each member picks the circle books they read with the circle.
   The choice is `prog.in` on my own progress doc (game.js G.reads): an ISO time = I joined the book then, 0 = «مش
   دلوقتي» / left, missing = no choice yet (the adder is in; a new book has nobody else; an older one keeps whoever
   already read in it). Here: the faces of who reads a book (V.readerFaces), joining (V.joinBook: before the plan's
   second portion in with the circle, later from the first portion at my own pace), leaving with «رجّعها»
   (V.leaveBook), «مش دلوقتي» (V.skipBook), whether I answered (V.bookAsked), and the one-time step for the books
   that were there before (V.bookJoinStep): an old book I never opened is out, said once in a calm moment. Progress,
   notes and XP never change with any of it. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;

  const cid = () => (A.P && A.P.circle && A.P.circle() && A.P.circle().id) || '';
  const title = (b) => `⁨${esc((b && b.title) || '')}⁩`;
  const circleBook = (bid) => (bid && !D.isPrivate(bid) && S.books && S.books.get(bid)) || null;

  /** Up to `max` small faces of who reads the book with the circle, and how many: «٣ بيقروه». */
  V.readerFaces = (b, max = 4) => {
    const rs = b ? G.readers(b) : [];
    const n = rs.length;
    const shown = rs.slice(0, max);
    const more = n - shown.length;
    const line = !n
      ? L('لسه محدش بيقراه', 'Nobody is reading it yet', 'لم يبدأه أحد بعد')
      : n === 1
        ? L('واحد بيقراه', '1 reading it', 'واحد يقرؤه')
        : L(`${L.num(n)} بيقروه`, `${n} reading it`, `${L.num(n)} يقرؤونه`);
    const avs = shown.length ? `<span class="rf-avs">${shown.map((u) => D.avatar(u, 'xs')).join('')}${more > 0 ? `<i>+${L.num(more)}</i>` : ''}</span>` : '';
    return `<span class="rf${n ? '' : ' none'}">${avs}<small>${line}</small></span>`;
  };

  /** True once I answered about the book (an `in` that is not null) or I added it. */
  V.bookAsked = (b) => {
    if (!b) return false;
    if (D.isPrivate(b.id) || (b.addedBy && b.addedBy === S.me)) return true;
    const p = D.prog(b.id);
    return !!p && p.in !== undefined && p.in !== null;
  };

  /** «اقرا معاهم»: on the plan's first portion (or no plan) in at once with a toast. Past it the welcome sheet
      (V.welcomeSheet, owner's pick «ج», 2026-12-10): the start is «من الأول على مهلي» (`from.k` 'slow'), saved with
      `in` by its «يلا نبدأ»; «مش دلوقتي» or closing it joins nothing. A failed save says so and leaves nothing
      half-saved. */
  V.joinBook = async (bid) => {
    const b = circleBook(bid);
    if (!b || !D.canWrite()) return;
    const grp = G.groupCurrent(b);
    // back after leaving, with pages read or marks: no first-time welcome, «رجعت تاني!» (walks 60, C2)
    if (backAgain(b)) return rejoin(b, grp);
    if (grp && G.wirds(b).indexOf(grp) >= 1) return V.welcomeSheet(b, { join: true });
    try {
      await D.saveProg(bid, { in: U.nowIso() });
    } catch (e) {
      return U.toast(L('ماتحفظش، جرّب تاني', "Couldn't save, try again", 'لم يُحفظ، حاول مرة أخرى'), 'warn');
    }
    U.chime && U.chime('ok');
    U.toast(L(`✓ إنت بتقرا ${title(b)} مع الحلقة`, `✓ You're reading ${title(b)} with the circle`, `✓ أنت تقرأ ${title(b)} مع الحلقة`));
  };

  /* Coming back to a book I left («مش هكمّل معاهم دلوقتي» / «مش دلوقتي»), with something read or marked in it: it was
     never a first start, so no welcome sheet (owner, 2026-12-11: «ماشي كمّل من»). In at once (`in` = now: the days I was
     out stay judged as they were, G.memberOffCfg), my `from` as it was; past the first portion with none, «على مهلي»
     as a late start always is. Then one toast «رجعت تاني! كمّل من ص N» (where every button goes on, G.openFor) with
     «يلا» to open the reader there. A first join is unchanged. */
  const backAgain = (b) => {
    const p = D.prog(b.id);
    if (!p || G.reads(b) || !G.leftOf(p).length) return false;
    return G.readOf(b, p, 'all').length > 0 || Object.keys(p.done || {}).length > 0;
  };
  const rejoin = async (b, grp) => {
    const p = D.prog(b.id);
    const at = U.nowIso();
    const patch = { in: at };
    if (grp && G.wirds(b).indexOf(grp) >= 1 && !(p && p.from)) patch.from = { k: 'slow', at };
    try {
      await D.saveProg(b.id, patch);
    } catch (e) {
      return U.toast(L('ماتحفظش، جرّب تاني', "Couldn't save, try again", 'لم يُحفظ، حاول مرة أخرى'), 'warn');
    }
    undoLeave = null; // the leave's «رجّعها» has nothing left to undo
    U.chime && U.chime('ok');
    const o = G.openFor(b, { w: G.myCurrent(b) });
    const n = o.p || 1;
    U.toast(
      `${icon('book')}<span>${L(`رجعت تاني! كمّل من ص ${L.num(n)}`, `You're back! Continue from p. ${n}`, `عدت مجددًا! تابِع من ص ${L.num(n)}`)}</span><button type="button" class="lnk undo rj-go" data-act="read" data-b="${esc(b.id)}" data-p="${n}">${L('يلا', 'Go', 'هيا')}</button>`,
      'undo',
    );
  };

  /* The welcome for a late start (owner's pick «ج», 2026-12-10; mock-ups .ui-climb/notes59/welcome/): one sheet about
     one book, no choice: where the circle is, that I start from the first portion at my pace and nothing is ever late
     for me, the catch-up line, one button. join: «يلا نبدأ» saves `{in, from: slow}` and closes only once saved
     (else the error line and the button again), «مش دلوقتي» joins nothing. Without join (the start was saved by
     itself for a late joiner of the circle, v-home.js) the button only closes it. */
  V.welcomeSheet = (b, o = {}) => {
    if (!b) return;
    const grp = G.groupCurrent(b);
    const line = (V.catchUpLine && V.catchUpLine(b)) || L('اقرا على راحتك، والحلقة مستنياك', 'Read at your own pace; the circle is waiting for you', 'اقرأ على راحتك، والحلقة في انتظارك');
    V.sheet({
      title: L(`أهلًا بيك في ${title(b)}!`, `Welcome to “${title(b)}”!`, `أهلًا بك في ${title(b)}!`),
      cls: 'wsheet-s',
      html: `<div class="wsheet">
        <div class="ws-wave" aria-hidden="true">👋</div>
        <p class="js-lead">${grp ? L(`الحلقة وصلت للورد ${L.num(grp.n)}.`, `The circle has reached portion ${grp.n}.`, `وصلت الحلقة إلى الورد ${L.num(grp.n)}.`) + '<br>' : ''}${L('هتبدأ من الأول على مهلك، ومفيش أي ورد هيتحسب عليك متأخر.', "You'll start from the beginning at your own pace, and no portion will ever count as late for you.", 'ستبدأ من البداية على مهلك، ولن يُحسب عليك أي ورد متأخرًا.')}</p>
        <p class="ws-tip">${icon('flag')}<span>${line}</span></p>
        <p class="err-t ws-err" role="alert" hidden></p>
        <div class="row-btns foot"><button class="btn big full ws-go"${o.join ? '' : ' data-close'}>${L('يلا نبدأ 📖', "Let's start 📖", 'هيا نبدأ 📖')}</button></div>
        ${o.join ? `<button type="button" class="lnk ws-not" data-close>${L('مش دلوقتي', 'Not now', 'ليس الآن')}</button>` : ''}
      </div>`,
      onMount: (body, api) => {
        if (!o.join) return;
        body.addEventListener('click', async (e) => {
          const go = e.target.closest('.ws-go');
          if (!go || go.disabled) return;
          const err = body.querySelector('.ws-err');
          const at = U.nowIso();
          go.disabled = true;
          err.hidden = true;
          try {
            await D.saveProg(b.id, { in: at, from: { k: 'slow', at } });
          } catch (x) {
            go.disabled = false;
            err.textContent = L('ماتحفظش. اتأكد من النت وجرّب تاني.', 'Not saved. Check your connection and try again.', 'لم يُحفظ. تأكد من اتصالك وحاول مجددًا.');
            err.hidden = false;
            return;
          }
          U.chime && U.chime('ok');
          api.close();
          U.toast(L('تمام! من الأول على راحتك 📖', 'Done! From the start, at your pace 📖', 'تمّ! من البداية على راحتك 📖'));
        });
      },
    });
  };

  /** «خلّصته» on a circle book I don't read (round 41): the mark joins me then, as «اقرا معاهم» would — on the plan's
      first portion `in` alone; past it «من الأول على مهلي» (`from.k` 'slow') saved with the mark (owner, 2026-12-10:
      the only late start); a `from` I had stays. The fields to save with the mark, or null when I read it already.
      Reading pages never joins anyone. */
  V.joinOnMark = (b, at) => {
    if (!b || !circleBook(b.id) || G.reads(b)) return null;
    const grp = G.groupCurrent(b);
    const p = D.prog(b.id);
    const out = { in: at };
    if (grp && G.wirds(b).indexOf(grp) >= 1 && !(p && p.from)) out.from = { k: 'slow', at };
    return out;
  };
  // the toast says how I read it now: «على مهلك من الأول», or «مع الحلقة». books-r2-6: a ✓ in front, no 👏 at the end
  // (as «✓ إنت بتقرا … مع الحلقة», books-r1-3)
  V.joinedToast = (b, k = '') =>
    U.toast(
      k === 'slow'
        ? L(`✓ وبقيت بتقرا ${title(b)} على مهلك من الأول`, `✓ And you're now reading ${title(b)} at your own pace from the start`, `✓ وصرت تقرأ ${title(b)} على مهلك من البداية`)
        : L(`✓ وبقيت بتقرا ${title(b)} مع الحلقة`, `✓ And you're now reading ${title(b)} with the circle`, `✓ وصرت تقرأ ${title(b)} مع الحلقة`),
    );
  /* After the mark that joined me: its toast («على مهلك من الأول» past the first portion; no sheet since 2026-12-10). */
  V.joinedAfterMark = (b, join) => V.joinedToast(b, join && join.from ? 'slow' : '');

  /* «مش هكمّل دلوقتي»: out of the book (never on Today, never late); «رجّعها» puts back the `in` it had. */
  let undoLeave = null;
  /* What leaving writes: `in: 0`, and, when I was reading it, one more {at, in} added to `left` (every time I read it
     with the circle is kept, so a day gone by stays judged as it was: G.memberOffCfg; an older single record is the
     first of the list). */
  const leavePatch = (b, p) => {
    const prev = p && p.in !== undefined ? p.in : null;
    return Object.assign({ in: 0 }, G.reads(b) ? { left: G.leftOf(p).concat([{ at: U.nowIso(), in: prev }]) } : {});
  };
  V.leaveBook = async (bid) => {
    const b = circleBook(bid);
    if (!b || !D.canWrite()) return;
    const p = D.prog(bid);
    const prev = p && p.in !== undefined ? p.in : null;
    const prevLeft = p && p.left !== undefined ? p.left : null;
    try {
      await D.saveProg(bid, leavePatch(b, p));
    } catch (e) {
      return;
    }
    undoLeave = { bid, prev, prevLeft, at: Date.now() };
    U.toast(
      `${icon('book')}<span>${L(
        'اتشال من «اليوم». ترجعله من «كتبنا»',
        'Off Today. It’s in “Our books”',
        'أُزيل من «اليوم». تعود إليه من «كتبنا»',
      )}</span><button type="button" class="lnk undo" data-act="book-leave-undo">${L('رجّعها', 'Undo', 'تراجع')}</button>`,
      'undo',
    );
  };
  V.actions['book-leave-undo'] = async () => {
    const u = undoLeave;
    undoLeave = null;
    if (!u || Date.now() - u.at > 60000) return;
    try {
      // `left` back as it was too (the leave never happened)
      await D.saveProg(u.bid, { in: u.prev, left: u.prevLeft });
    } catch (e) {
      undoLeave = u; // still within its minute: «رجّعها» can be tapped again
      return U.toast(
        `${icon('book')}<span>${L('ماترجعش. اتأكد من النت وجرّب تاني', 'Not undone. Check your connection and try again', 'لم يُتراجع عنه. تأكد من اتصالك وحاول مجددًا')}</span><button type="button" class="lnk undo" data-act="book-leave-undo">${L('جرّب تاني', 'Try again', 'حاول مجددًا')}</button>`,
        'undo',
      );
    }
    U.toast(L('رجع زي ما كان ↩️', 'Back as it was ↩️', 'عاد كما كان ↩️'));
  };

  /** «مش دلوقتي» on a book I never answered about: out, and it folds away in «كتبنا». */
  V.skipBook = async (bid) => {
    const b = circleBook(bid);
    if (!b || !D.canWrite()) return;
    const p = D.prog(bid);
    try {
      await D.saveProg(bid, leavePatch(b, p));
    } catch (e) {
      return;
    }
    U.toast(L('تمام، هتلاقيه في «كتبنا»', "OK, it's in “Our books”", 'حسنًا، ستجده في «كتبنا»'));
  };

  V.actions['book-join'] = (a) => (A.Use && A.Use.hit('bk.join'), V.joinBook(a.dataset.b));
  V.actions['book-leave'] = (a) => (A.Use && A.Use.hit('bk.leave'), V.leaveBook(a.dataset.b));
  V.actions['book-skip'] = (a) => V.skipBook(a.dataset.b);

  /* ---------- the one-time step for the books that were there before «اقرا معاهم» ----------
     Once per phone, circle and member, after books, progress and members have loaded: every circle book being read,
     added before G.JOIN_V (or with no date), not added by me, with no answer of mine and nothing read in it gets
     `in: 0` (written, so every phone counts the same readers). The books moved wait in bookJoinAsk:<circle>:<me>
     until one sheet tells me, at the next calm moment («اليوم» or «كتبنا», no sheet, the book closed); then gone.
     It waits for the first refresh from the server (D.fresh: a phone opening on its cached copy would not see what
     I read on another device, and saveProg writes the whole progress doc), and it is done only once every write
     went through: a failed one is tried again a minute later or when the connection is back. */
  const MIG = () => (cid() && S.me ? `bookJoinMig:${cid()}:${S.me}` : '');
  const ASK = () => (cid() && S.me ? `bookJoinAsk:${cid()}:${S.me}` : '');
  const loaded = () => S.loaded && ['books', 'prog', 'members'].every((k) => S.loaded[k]);
  let running = false;
  let retryAt = 0;
  V.bookJoinStep = () => {
    const k = MIG();
    if (!k || running || U.store.get(k, null)) return null;
    if (window.NAQRA_ALL_READ || !loaded() || !D.fresh() || !D.joined() || !D.canWrite() || navigator.onLine === false || Date.now() < retryAt) return null;
    const ids = [];
    for (const b of S.books.values()) {
      if (!b || D.isPrivate(b.id) || (b.status || 'reading') !== 'reading') continue;
      if (b.addedBy && b.addedBy === S.me) continue;
      if (b.addedAt && (U.isoKey(b.addedAt) || '') >= G.JOIN_V) continue;
      const p = D.prog(b.id);
      if (p && p.in !== undefined && p.in !== null) continue;
      if (G.hasRead(p)) continue;
      ids.push(b.id);
    }
    if (!ids.length) {
      U.store.set(k, U.nowIso());
      return ids;
    }
    running = true;
    const ak = ASK();
    Promise.allSettled(ids.map((id) => D.saveProg(id, { in: 0 }))).then((rs) => {
      running = false;
      const ok = ids.filter((id, i) => rs[i].status === 'fulfilled');
      if (ok.length) {
        U.store.set(ak, [...new Set([...(U.store.get(ak, null) || []), ...ok])]);
        askSoon();
      }
      if (ok.length === ids.length) U.store.set(k, U.nowIso());
      else retryAt = Date.now() + 60000;
    });
    return ids;
  };

  const calm = () => {
    if ((V.sheets && V.sheets.length) || (A.R && A.R.isOpen && A.R.isOpen()) || document.hidden) return false;
    if (A.Play && A.Play.busy && A.Play.busy()) return false;
    return !!V.state && (V.state.route === 'home' || V.state.route === 'books') && !!document.querySelector('.shell #screen');
  };
  let asking = null;
  let askT = 0;
  /* In «كتب لسه ما بدأتهاش»: each book I read by now gets «✓ انضمّيت» in place of its button. */
  const marks = (body) =>
    body.querySelectorAll('button[data-bj]').forEach((j) => {
      if (G.reads(circleBook(j.dataset.bj))) j.outerHTML = `<span class="pill jade bj-ok">${icon('check')}${L('انضمّيت', 'Joined', 'انضممت')}</span>`;
    });
  /** The sheet, once: the books the step moved that I still don't read (a book joined meanwhile is left out). Not
      a calm moment yet: looks again a little later while it waits (closing a sheet re-draws nothing). */
  const ask = () => {
    const key = ASK();
    if (!key || asking) return false;
    const ids = U.store.get(key, null);
    if (!ids) return false;
    if (!calm()) {
      clearTimeout(askT);
      askT = setTimeout(ask, 2500);
      return false;
    }
    const bs = ids.map((id) => circleBook(id)).filter((b) => b && !G.reads(b));
    if (bs.length && !V.takeAuto()) return false;
    U.store.del(key);
    if (!bs.length) return false;
    asking = V.sheet({
      title: L('كتب لسه ما بدأتهاش', "Books you haven't started", 'كتب لم تبدأها بعد'),
      cls: 'bj-s',
      html: `<p class="js-lead">${L(
        'مش هتظهر في «اليوم» ومش هتتحسب عليك.',
        "They stay off Today and never count as late.",
        'لن تظهر في «اليوم» ولن تُحسب عليك.',
      )}</p>
        <ul class="bj-list">${bs
          .map(
            (b) => `<li class="bj-row">${V.cover(b, 'xs')}<span class="bj-t"><b dir="auto">${esc(b.title)}</b>${V.readerFaces(b)}</span><button type="button" class="pill bj-in" data-bj="${esc(b.id)}">${L('اقرا معاهم', 'Read along', 'اقرأ معهم')}</button></li>`,
          )
          .join('')}</ul>
        <div class="row-btns foot"><button type="button" class="btn" data-close>${L('تمام', 'OK', 'حسنًا')}</button></div>`,
      // the sheet stays open with the rest of the list: a book I joined shows «✓ انضمّيت»
      onMount: (body) => {
        body.addEventListener('click', async (e) => {
          const j = e.target.closest('[data-bj]');
          if (!j || j.disabled) return;
          j.disabled = true;
          await V.joinBook(j.dataset.bj);
          marks(body);
          if (!G.reads(circleBook(j.dataset.bj))) j.disabled = false; // not saved
        });
      },
      onData: (body) => marks(body),
    });
    asking.onClose = () => (asking = null);
    return true;
  };
  const askSoon = () => {
    clearTimeout(askT);
    askT = setTimeout(ask, 700);
  };
  V.after.push(() => {
    if (ASK() && U.store.get(ASK(), null)) askSoon();
  });

  /* ---------- landing from an invite to one book (round 41) ----------
     Auth.join keeps {c: circle, b: book} in `joinBook` when the link carried a book (…/?b=<id>#join-<code>). Once
     this circle is open, I'm in it and its books have come: the book's page (where «اقرا معاهم» is the main
     button), or «كتبنا» when the book is gone (it gets a few seconds to arrive first). Once, then forgotten. The
     join form calls it itself after «انضم للحلقة» (V.joiningNow keeps the change hook out of its way). */
  let landT = 0;
  let landWait = 0;
  V.joinLanding = () => {
    const j = U.store.get('joinBook', null);
    if (!j) return false;
    if (!cid() || j.c !== cid()) {
      if (cid()) U.store.set('joinBook', null);
      return false;
    }
    if (!D.joined() || !(S.loaded && S.loaded.books) || !document.querySelector('.shell #screen')) return false;
    const b = circleBook(j.b);
    if (!b) {
      landWait = landWait || Date.now();
      if (Date.now() - landWait < 4000) {
        clearTimeout(landT);
        landT = setTimeout(() => !V.joiningNow && V.joinLanding(), 600);
        return false;
      }
    }
    U.store.set('joinBook', null);
    clearTimeout(landT);
    // back-where: a landing has nowhere known to go back to, so the book's pill says «كتبنا» (the phone's back still
    // ends on «اليوم», V.back's last step)
    V.trail.length = 0;
    V.state = { route: '', opts: {} };
    V.go(b ? 'book-' + b.id : 'books');
    return true;
  };
  D.onChange(() => {
    if (V.joiningNow || !U.store.get('joinBook', null)) return;
    clearTimeout(landT);
    landT = setTimeout(() => !V.joiningNow && V.joinLanding(), 300);
  });

  let stepT = 0;
  let stepDone = ''; // the step's key once it is known to be done (no store read on every change after that)
  D.onChange(() => {
    const k = MIG();
    if (!k || k === stepDone) return;
    if (U.store.get(k, null)) return void (stepDone = k);
    clearTimeout(stepT);
    stepT = setTimeout(() => V.bookJoinStep(), 800);
  });
  window.addEventListener('online', () => {
    retryAt = 0;
    setTimeout(() => V.bookJoinStep(), 1500);
  });
  setInterval(() => retryAt && Date.now() >= retryAt && V.bookJoinStep(), 15000); // after a failed write
})();
