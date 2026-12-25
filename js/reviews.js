/* «آراء الحلقة» (notes63 B6-3): the circle's reviews of a circle book, on its page under the hero card.
   A review is a member's shelf item for the book (`together === book.id`, V.shelfItems in v-shelf.js) with stars
   (`rating > 0`) or words (`review`); the virtual 'tg-<book>' item of a member who finished without rating is not
   one. The shelf has no hidden or private items, so every review a member wrote shows. Never on a private book.
   One quiet outlined card (no shadow: the hero card is the page's raised one): the heading with the average stars
   and the count, the first two rows (mine first, then the newest), «كل الآراء (N)» for the rest in a sheet. A row
   opens that member's shelf item (V.shelfDetail, as their profile does). */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V } = A;
  const esc = U.esc;
  const icon = U.icon;
  const SHOW = 2;

  const stamp = (it) => String(it.updatedAt || it.at || '');
  /* Every member's review of the book: [{u, it}], mine first, then the newest. */
  V.bookReviews = (bid) => {
    if (!bid || D.isPrivate(bid) || !V.shelfItems) return [];
    const out = [];
    for (const u of D.memberIds()) {
      // notes63 B9-1: a read item only (an old «بقرأه» / «سبته» item of a book the circle reads now is no review of it)
      const it = V.shelfItems(u).find((x) => x.together === bid && !x.virtual && x.status === 'read' && (+x.rating > 0 || String(x.review || '').trim()));
      if (it) out.push({ u, it });
    }
    return out.sort((a, b) => (b.u === S.me) - (a.u === S.me) || stamp(b.it).localeCompare(stamp(a.it)));
  };
  /* notes63 B14-1: a review is about the whole book, so «من غير حرق» reads it as a mark on its last page: someone
     else's review of a circle book I haven't finished is past my reach (the export leaves it out, the news locks it).
     Only a book I read with the circle (G.reads): one I don't read (never joined, «مش دلوقتي», left) shows its
     reviews open (owner, 2026-12-12) */
  V.reviewSpoils = (u, bid) => {
    const b = S.books.get(bid);
    return !!b && !!V.isSpoiler && (!A.G || A.G.reads(b)) && V.isSpoiler({ by: u, b: bid, page: +b.pages || 1e9 });
  };
  /* notes63 B14-1: my own stars and words about a book (circle or not): my shelf item linked to it, else the one with
     the same title and author; null when I wrote nothing */
  V.myReviewOf = (info) => {
    if (!info || !V.shelfItems || !A.Imp) return null;
    const k = A.Imp.key(info.title || '', info.author || '');
    const all = V.shelfItems(S.me).filter((x) => !x.virtual && (+x.rating > 0 || String(x.review || '').trim()));
    return (info.id && all.find((x) => x.together === info.id)) || all.find((x) => A.Imp.key(x.title, x.author) === k) || null;
  };
  // «٣ آراء» / «3 reviews» / «٣ آراء»
  const nRev = (n) =>
    L(n === 1 ? 'رأي واحد' : n === 2 ? 'رأيين' : n <= 10 ? `${L.num(n)} آراء` : `${L.num(n)} رأي`,
      n === 1 ? '1 review' : `${n} reviews`,
      n === 1 ? 'رأي واحد' : n === 2 ? 'رأيان' : n <= 10 ? `${L.num(n)} آراء` : `${L.num(n)} رأيًا`);
  V.nRev = nRev; // B14-1: the export's counts
  // «★ ٤٫٥ · ٣ آراء» (no stars when nobody rated: the count alone)
  const summary = (list) => {
    const rs = list.map((x) => +x.it.rating || 0).filter((r) => r > 0);
    const avg = rs.length ? Math.round((rs.reduce((a, b) => a + b, 0) / rs.length) * 10) / 10 : 0;
    // notes67 UI climb area 2 r4 #8 took the ★ out of the score's words (it turned the digits around). n68 أفكار ٤: a
    // small gold star is back beside the number as its own flex item (`.bpr-star`, finished.css), outside the number's
    // run, so «★ ٤٫٧» reads right in Arabic (the star on the right) and «★ 4.7» in English
    return `${avg ? `<span class="bpr-star" aria-hidden="true">${icon('star')}</span><span class="bpr-avg">${L.num(avg, { maximumFractionDigits: 1 })}</span><span class="bpr-dot" aria-hidden="true">·</span>` : ''}<span>${nRev(list.length)}</span>`;
  };
  const row = (x) => {
    const name = x.u === S.me ? L('إنت', 'You', 'أنت') : D.name(x.u);
    const words = String(x.it.review || '').trim();
    if (x.u !== S.me && V.reviewSpoils(x.u, x.it.together)) return `<div class="bpr-row locked" data-u="${esc(x.u)}"><span class="bpr-open">${D.avatar(x.u, 'sm')}
        <span class="bpr-b"><span class="bpr-top"><b>${esc(name)}</b>${+x.it.rating > 0 ? V.stars(+x.it.rating) : ''}</span>${words ? `<span class="bpr-t">${icon('lock')} ${L('الرأي مستنيك لما تخلّص الكتاب — من غير حرق', 'This review waits until you finish — no spoilers', 'الرأي بانتظارك حين تنهي الكتاب — بلا حرق')}</span>` : ''}</span></span></div>`;
    return `<div class="bpr-row${x.u === S.me ? ' me' : ''}" data-u="${esc(x.u)}">
      <button type="button" class="bpr-open" data-act="rev-open" data-u="${esc(x.u)}" data-id="${esc(x.it.id)}">${D.avatar(x.u, 'sm')}
        <span class="bpr-b"><span class="bpr-top"><b>${esc(name)}</b>${+x.it.rating > 0 ? V.stars(+x.it.rating) : ''}</span>${words ? `<span class="bpr-t" dir="auto">${esc(words)}</span>` : ''}</span></button>
      ${/* B6-4: «عدّل» on my own row: the same sheet, filled, updating my item */ x.u === S.me && D.canWrite() && x.it.together ? `<button type="button" class="pill bpr-edit" data-act="rate-book" data-b="${esc(x.it.together)}" aria-label="${L('عدّل رأيك', 'Edit your review', 'عدّل رأيك')}" title="${L('عدّل رأيك', 'Edit your review', 'عدّل رأيك')}">${icon('edit')}</button>` : /* B12-5: the ✏️ alone, so my words keep the row's width */ ''}
    </div>`;
  };
  /* B6-4: I finished the book (`prog.finished`) but never rated or reviewed it: the card offers the rating sheet
     (V.rateTogether, v-core.js: no confetti, no chime, `prog.finished` left as it is), even with no review yet. */
  const rateAsk = (b) => D.canWrite() && !!(D.prog(b.id) || {}).finished && !V.bookReviews(b.id).some((x) => x.u === S.me);
  V.actions['rate-book'] = (a) => {
    if (A.Use) A.Use.hit('bk.rate');
    const sh = a.closest('.sheet');
    if (sh) V.sheets.forEach((s) => s.el === sh && s.close());
    V.rateTogether(a.dataset.b);
  };
  /* The card on the book page (v-books.js calls it between the hero and the tabs); '' when there is nothing to show. */
  V.reviewsCard = (b) => {
    if (!b || D.isPrivate(b.id) || !S.books.has(b.id)) return '';
    const list = V.bookReviews(b.id);
    const ask = rateAsk(b);
    if (!list.length && !ask) return '';
    // B12-6: «قيّم الكتاب» (the sheet it opens has the words box); with no review yet it is a pill on the heading's
    // row, so the card is one row
    const rate = (cls) => `<button type="button" class="${cls} bpr-rate" data-act="rate-book" data-b="${esc(b.id)}">${icon('star')}${L('قيّم الكتاب', 'Rate the book', 'قيّم الكتاب')}</button>`;
    return `<section class="card sect bp-revs${list.length ? '' : ' bpr-one'}" id="bp-revs" aria-labelledby="bpr-h">
      <header class="bpr-head"><h2 id="bpr-h">${/* notes67 r4 #8: a gold star, not «المجلس»'s speech bubble */ icon('star')}${L('آراء الحلقة', 'The circle’s reviews', 'آراء الحلقة')}</h2>${list.length ? `<small class="bpr-sum">${summary(list)}</small>` : ask ? rate('pill') : ''}</header>
      ${ask && list.length ? rate('btn ghost') : ''}
      ${list.length ? `<div class="bpr-list">${list.slice(0, SHOW).map(row).join('')}</div>` : ''}
      ${list.length > SHOW ? `<button type="button" class="pill bpr-all" data-act="rev-all" data-b="${esc(b.id)}">${/* B12-5: the count is in the heading */ L('كل الآراء', 'All reviews', 'كل الآراء')}</button>` : ''}
    </section>`;
  };
  // a row: that member's shelf item, the same sheet their profile opens
  V.actions['rev-open'] = (a) => {
    const u = a.dataset.u;
    const it = V.shelfItems(u).find((x) => x.id === a.dataset.id);
    if (!it) return;
    const sh = a.closest('.sheet');
    if (sh) V.sheets.forEach((s) => s.el === sh && s.close());
    V.shelfDetail(u, it);
  };
  // «كل الآراء (N)»: every review in a sheet, the same rows
  V.actions['rev-all'] = (a) => {
    const b = S.books.get(a.dataset.b);
    if (!b) return;
    const list = V.bookReviews(b.id);
    V.sheet({
      title: L('آراء الحلقة', 'The circle’s reviews', 'آراء الحلقة'),
      cls: 'bpr-sheet',
      html: `<p class="bpr-sub"><bdi dir="auto">${esc(b.title)}</bdi><small class="bpr-sum">${summary(list)}</small></p><div class="bpr-list">${list.map(row).join('')}</div>`,
    });
  };
})();
