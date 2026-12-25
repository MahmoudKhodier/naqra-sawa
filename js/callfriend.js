/* «نادي حد من الحلقة» (notes63 B5-3): call a circle friend to read a circle book I read with me.

   - Where: Today's «إنت لوحدك في الكتاب ده» row (v-home.js) and the book's ⋯ (v-books.js), for a book I read that
     some members don't read. The sheet (V.callSheet) lists those members; a tap sends the friend an invite.
   - The invite is a cheer poke with `why: 'join'` and the book: {to, from: me, kind: 'cheer', why: 'join', b, at}.
     Once per friend per book (a row already sent says «✓ اتبعتت»). The pokes guard takes it as any cheer in my own
     name; older apps show it as a plain cheer («تشجيع من سارة 👏»), Android's notification too.
   - The friend sees «⁨سارة⁩: تعالى نقرا «الكتاب» سوا 📖» in «الجديد ليك» (a tap → the book page) and in Today's cheers
     row with «اقرا معاهم» (V.joinBook); the row goes once they read the book (V.myPokes). The words quote the friend
     («نقرا»), so no gendered verb is said about anyone. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;

  const isCall = (p) => !!p && p.kind === 'cheer' && p.why === 'join';
  V.isJoinCall = isCall;
  // the members who don't read this circle book (the ones to call)
  V.callable = (b) => (b && !D.isPrivate(b.id) && (b.status || 'reading') !== 'done' ? D.memberIds().filter((u) => u !== S.me && !G.reads(b, u)) : []);
  V.canCall = (b) => !!b && D.canWrite() && G.reads(b) && V.callable(b).length > 0;
  const sentTo = (bid, u) => [...S.pokes.values()].some((p) => isCall(p) && p.from === S.me && p.to === u && p.b === bid);

  // the friend's line (inbox, Today): whoHtml is the sender's name, ready to print
  V.joinLine = (whoHtml, bid) => {
    const b = S.books.get(bid);
    const t = b ? `<bdi>«${esc(b.title)}»</bdi>` : L('كتاب', 'a book', 'كتابًا');
    return L(`${whoHtml}: تعالى نقرا ${t} سوا 📖`, `${whoHtml}: come read ${t} with me 📖`, `${whoHtml}: تعالَ نقرأ ${t} معًا 📖`);
  };

  V.callFriend = async (bid, to) => {
    if (!D.canWrite() || !S.books.has(bid) || sentTo(bid, to)) return false;
    try {
      await D.set(`pokes/${D.newId()}`, { to, from: S.me, kind: 'cheer', why: 'join', b: bid, wid: '', at: U.nowIso() });
    } catch (e) {
      return false;
    }
    U.chime('soft');
    U.toast(L(`العزومة وصلت لـ⁨${esc(D.name(to))}⁩ 📖`, `Invite sent to ⁨${esc(D.name(to))}⁩ 📖`, `وصلت الدعوة إلى ⁨${esc(D.name(to))}⁩ 📖`));
    return true;
  };

  V.callSheet = (bid) => {
    const b = S.books.get(bid);
    if (!b) return;
    const body = () => {
      const us = V.callable(b);
      if (!us.length) return V.empty(L('كل اللي في الحلقة بيقروه', 'Everyone in the circle reads it', 'كل أعضاء الحلقة يقرؤونه'), '');
      const row = (u) => {
        const sent = sentTo(b.id, u);
        return `<li><button type="button" class="cf-row${sent ? ' sent' : ''}" data-cf="${esc(u)}"${sent ? ' disabled' : ''}>${D.avatar(u, 'md')}<b dir="auto">${esc(D.name(u))}</b><span class="cf-st">${sent ? `${icon('check')}${L('اتبعتت', 'Sent', 'أُرسلت')}` : `${icon('userAdd')}${L('نادي', 'Call', 'نادِ')}`}</span></button></li>`;
      };
      // notes63 B12-12a: the message itself, no gendered «هيوصله» and no «ويبدأ معاك بضغطة» (the friend's row says it)
      return `<p class="cf-help muted">${L(`الرسالة: «تعالى نقرا ⁨${esc(b.title)}⁩ سوا 📖»`, `The message: «Come read ⁨${esc(b.title)}⁩ with me 📖»`, `الرسالة: «تعالَ نقرأ ⁨${esc(b.title)}⁩ معًا 📖»`)}</p><ul class="cf-list">${us.map(row).join('')}</ul>`;
    };
    V.sheet({
      title: `${icon('users')} ${L('نادي حد من الحلقة', 'Call someone from the circle', 'نادِ أحدًا من الحلقة')}`,
      cls: 'cf-sheet',
      html: body(),
      onData: (el) => V.patch(el, body()),
      onMount: (el) =>
        el.addEventListener('click', async (e) => {
          const r = e.target.closest('[data-cf]');
          if (!r || r.disabled) return;
          r.disabled = true;
          await V.callFriend(b.id, r.dataset.cf);
          V.patch(el, body());
        }),
    });
  };
  V.actions['book-call'] = (a) => (A.Use && A.Use.hit('bk.call'), V.callSheet(a.dataset.b));
})();
