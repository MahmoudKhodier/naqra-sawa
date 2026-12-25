/* «بطاقة من الكتاب» — a private keepsake in the existing finish sheet. The public shelf never holds a card. */
(function () {
  'use strict';
  const A = window.A;
  const { S, D, U, G, V, Exp, L } = A;
  const { esc, icon } = U;
  const Q = (A.ExpQuote = {});
  const on = () => Exp.on('quote');
  const title = () => L('بطاقة من الكتاب', 'A card from the book', 'بطاقة من الكتاب');
  const mine = (n, b) => n && n.b === b && n.by === S.me && !n.from && !n.pic && n.kind !== 'arch';
  // A selection may have the author's words and my own comment. Keep the selected passage on the card.
  const words = (n) => String(n.rect && n.rect.quote || '').trim() || String(n.text || '').trim();
  const page = (n) => n && (A.Selection.first(n) || n.kpage);
  const line = (n) => {
    const t = words(n).replace(/\s+/g, ' ');
    return t.length > 100 ? t.slice(0, 99).replace(/[\uD800-\uDBFF]$/, '').trimEnd() + '…' : t;
  };
  const date = (at) => {
    const d = U.isoKey(at);
    return L.dayShort(d) + ' ' + L.num(+d.slice(0, 4), { useGrouping: false });
  };
  const choices = (b) => {
    const stars = S.priv && S.priv.stars || {};
    const quote = (n) => n.kind === 'hl' || n.kind === 'quote' || !!(n.rect && n.rect.quote);
    // V.myQuotes is newest first. A favourite stores the time it was starred, not a vote count.
    return V.myQuotes().filter((n) => mine(n, b) && words(n)).sort((a, z) => {
      if (stars[a.id] || stars[z.id]) return String(stars[z.id] || '').localeCompare(String(stars[a.id] || ''));
      return Number(quote(z)) - Number(quote(a));
    });
  };
  const kept = (id) => {
    const mark = S.priv && S.priv.bookCard && S.priv.bookCard[id];
    const prog = mark && D.prog(id);
    // A backup may map to a different copy. It must never mark that copy finished.
    return mark && (prog && prog.finished || '') === (mark.bound ?? mark.at) ? mark : null;
  };
  const resolve = (id, mark) => {
    const n = mark && V.noteById(mark.nid);
    return mine(n, id) && words(n) ? n : null;
  };
  // Only include the line if this export actually contains its note (people, kinds, ⭐, private opt-in).
  // `keep`: the backup, which has my choice whatever the switch says.
  Q.forExport = (g, keep) => {
    if (!keep && !on()) return null;
    const mark = kept(g.info.key);
    const n = mark && g.notes.find((x) => x.id === mark.nid && x.mine);
    return n && words(n) ? { nid: n.id, at: mark.at, line: line(n), page: page(n) || 0 } : null;
  };
  Q.caption = (c) => [title(), date(c.at), c.page ? L('ص', 'p.') + ' ' + L.num(c.page) : ''].filter(Boolean).join(' · ');

  /* A little harbour cut from coloured paper: the cover of the sample book in «جرّبها» (a card itself is drawn from its
     own book's cover). No document-wide SVG ids (two sheets can be crossing). */
  const coast = () => `<div class="eq-sea" aria-hidden="true">
    <svg viewBox="0 0 300 90" preserveAspectRatio="xMidYMid slice">
      <circle class="eq-sun" cx="46" cy="32" r="26" fill="#fff1b2"/>
      <path class="eq-moon" fill="#fff2c5" d="M58 5a26 26 0 1 1-37 33A24 24 0 0 0 58 5"/>
      <path class="eq-moon" fill="#ffe7ad" d="M89 6l1.4 4.6L95 12l-4.6 1.4L89 18l-1.4-4.6L83 12l4.6-1.4zM18 7l1 3 3 1-3 1-1 3-1-3-3-1 3-1zm183 8 1 3 3 1-3 1-1 3-1-3-3-1 3-1zM260 6l1 3 3 1-3 1-1 3-1-3-3-1 3-1z"/>
      <g fill="none" stroke-linecap="round">
        <path d="M0 22h26m-9 4h18m23-10h23m126 9h46m-21-4h30" stroke="#fff8" stroke-width="2"/>
        <path d="M74 25q5-1 8 3 2-5 7-5m-1 8q4-1 6 2 1-4 5-4" stroke="#583942" stroke-width="1.4"/>
      </g>
      <path fill="#916678" opacity=".54" d="M0 41l18-8 20 6 27-5 34 10 49-13 31 10 27-5 22 3 40-9 32 6v21H0Z"/>
      <path class="eq-water" d="M0 44h300v46H0z"/>
      <path d="M0 66Q45 51 82 62t97 1q55-8 121-5v32H0Z" fill="#103b5c" opacity=".19"/>
      <path d="M2 49h16M9 67h13M5 84h7m49-9h24m-5 9h45m10-5h29m8-11h40m-27 11h13m22-5h22m2 9h31m-11-15h15m3 9h17M71 51h27m102 6h24" stroke="#c7fff9" opacity=".5" stroke-linecap="round"/>
      <path d="M30 46h32m-27 4h22m-30 4h29m-18 4h25m-32 4h22m-16 4h17m-13 4h14m-19 5h12" stroke="#ffe6b0" stroke-width="1.7" stroke-linecap="round"/>
      <path d="M72 70q19-10 24-26l67-13 33 22 13 16-64 4z" fill="#19475b"/>
      <path d="M79 62q11-7 17-18l64-13 37 27-52-2-20 10z" class="eq-hill"/>
      <path d="M113 48c27 0 24 18-6 13" fill="none" stroke="#ffce91" stroke-width="3" stroke-linecap="round"/>
      <path d="M109 15h36v29h-36z" fill="#ffebb9"/><path d="M145 15h18v29h-18z" fill="#df865d"/>
      <path fill="#f7764b" d="M104 16l23-15 21 15z"/><path d="M127 1h16l24 15h-19z" fill="#ac4439"/>
      <path fill="#21506a" d="M119 44V32a4 4 0 0 1 8 0v12zm15-16v-5a3 3 0 0 1 6 0v5z"/>
      <path fill="#ffd58e" d="M91 34h23v16H91z"/><path fill="#c5543c" d="M86 35l16-12 16 12z"/>
      <path fill="#284761" d="M100 50v-7a3 3 0 0 1 6 0v7z"/>
      <g fill="#104f4a"><ellipse cx="151" cy="33" rx="4.8" ry="21"/><ellipse cx="161" cy="38" rx="5.5" ry="17"/><ellipse cx="173" cy="43" rx="6.7" ry="12"/></g>
      ${Array.from({ length: 5 }, (_, i) => `<g transform="translate(${197 + 21 * i} ${45 - i * 5})">
        <path fill="#ffdaa0" d="M0 0h23v21H0z"/><path fill="#d65f49" d="M-3 1l13-10L25 1z"/><path fill="#235774" d="M7 7h5v7H7z"/></g>`).join('')}
      <g class="eq-boat"><path fill="#943f38" d="M35 80h23l-4 4H40z"/><path fill="#fff9e7" d="M46 59v19H35z"/><path fill="#ffd394" d="M49 64v14h9z"/></g>
    </svg></div>`;

  const tint = (root, b) => {
    if (!b.cover) root.style.setProperty('--eq-dye', U.spineOf(b.title)[0]);
    else V.coverColour(b.cover).then((rgb) => {
      if (rgb && root.isConnected) root.style.setProperty('--eq-dye', `rgb(${rgb.map(Math.round).join(',')})`);
    });
  };
  const ink = (n) => {
    const t = line(n);
    const q = /^[«“"].*[»”"]$/.test(t) ? t : /[؀-ۿ]/.test(t) ? `«${t}»` : `“${t}”`;
    return `<div class="eq-words${t.length > 32 ? ' eq-long' : ''}"><bdi dir="auto">${esc(q)}</bdi></div>
      <div class="eq-meta">${page(n) ? `<span class="eq-pin">${icon('pin')} ${L('ص', 'p.')} ${L.num(page(n))}</span>` : ''}</div>`;
  };
  const sample = (b) => `<div class="eq-sample"><b>${esc(b.title)}</b>${coast()}<small>${esc(b.author)}</small></div>`;
  // the book itself on one side (its title is on it), its line on the other
  const card = (b, at, n, demo) => `<div class="eq-card${n ? '' : ' eq-solo'}">
    ${n ? `<div class="eq-cv" role="img" aria-label="${esc(b.title)}">${demo ? sample(b) : V.cover(b, 'lg')}</div>
      <div class="eq-ink" aria-live="polite" aria-atomic="true">${ink(n)}</div><time>${date(at)}</time>`
      : `${V.cover(b, 'lg')}<time>${date(at)}</time>`}
  </div>`;
  // the cloth behind it: the cover, out of focus; a book with no picture keeps the dyed cloth
  const cloth = (b) => (/^(data:image|https?:|blob:)/.test(b.cover || '') ? `<img class="eq-cloth" src="${esc(b.cover)}" alt="">` : '');
  const stage = (m) => `<div class="eq-scene">${cloth(m.book)}
    ${m.notes.length ? `<div class="eq-binding" aria-hidden="true">${m.demo ? sample(m.book) : V.cover(m.book, 'lg')}</div>` : ''}
    ${card(m.book, m.at, m.notes[0], m.demo)}
    <div class="eq-flecks" aria-hidden="true">${'<i></i>'.repeat(6)}</div>
  </div>`;
  const swapText = (n) => (n ? L('غيّر الاقتباس', 'Change quote', 'غيّر الاقتباس') : L('حط اقتباس', 'Add a quote', 'أضف اقتباسًا'));
  const titleHtml = (b, n) => `${n ? L('اقتباس من', 'From', 'اقتباس من') + ' ' : ''}⁨${esc(b.title)}⁩`;

  /* Which line goes on the card (owner, 2026-12-24): any of mine on this book, or one I write here. A written one is a
     private quote of mine (data/users/<me>/my/notes, as the ones brought in), so it is in the notebook and the book's
     notes too, «ليا بس». `pick(note)` gets the choice. */
  function choose(b, nid, pick) {
    const list = choices(b.id);
    let writing = !list.length, busy = false;
    const html = () => `<div class="eq-pick">
      ${writing ? `<form class="eq-new"><textarea id="eq-text" rows="3" dir="auto" maxlength="300" placeholder="${L('اكتب الاقتباس', 'Write the quote', 'اكتب الاقتباس')}"></textarea>
        <label>${L('ص', 'Page', 'ص')}<input id="eq-page" type="text" inputmode="numeric" maxlength="5" placeholder="${L('لو عايز', 'optional', 'اختياري')}"></label></form>`
        : `<button type="button" class="eq-line eq-add" data-new>${icon('edit')}<span>${L('اكتب اقتباس', 'Write a quote', 'اكتب اقتباسًا')}</span></button>`}
      ${writing ? '' : list.map((n) => `<button type="button" class="eq-line${n.id === nid ? ' on' : ''}" data-nid="${esc(n.id)}" aria-pressed="${n.id === nid}">${icon(n.id === nid ? 'check' : 'quote')}<span dir="auto">${esc(words(n))}</span>${page(n) ? `<small>${L('ص', 'p.')} ${L.num(page(n))}</small>` : ''}</button>`).join('')}
      </div><div class="row-btns foot pin"><button type="button" class="btn" ${writing ? 'data-put disabled' : 'data-close'}>${writing ? L('حطه على البطاقة', 'Put it on the card', 'ضعه على البطاقة') : L('تمام', 'OK', 'حسنًا')}</button></div>`;
    V.sheet({
      title: swapText(nid), cls: 'eq-choose', html: html(),
      onMount(body, api) {
        body.addEventListener('input', (e) => {
          if (e.target.id === 'eq-text') body.querySelector('[data-put]').disabled = !e.target.value.trim();
        });
        body.addEventListener('submit', (e) => e.preventDefault());
        body.addEventListener('click', async (e) => {
          if (e.target.closest('[data-new]')) {
            writing = true;
            body.innerHTML = html();
            return body.querySelector('#eq-text').focus();
          }
          const line = e.target.closest('[data-nid]');
          if (line) {
            const n = list.find((x) => x.id === line.dataset.nid);
            api.close();
            return n && n.id !== nid ? pick(n) : null;
          }
          const put = e.target.closest('[data-put]');
          const text = put && body.querySelector('#eq-text').value.trim();
          if (!text || busy) return;
          busy = put.disabled = true;
          const p = Math.floor(+String(body.querySelector('#eq-page').value).replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 1632));
          const n = { b: b.id, kind: 'quote', text, at: U.nowIso(), via: 'hand', ...(p > 0 && p <= (b.pages || 0) ? { page: p } : {}) };
          const id = D.newId();
          try {
            await D.set(`data/users/${S.me}/my/notes/${id}`, n);
          } catch (er) {
            busy = put.disabled = false;
            return U.toast(L('ماتحفظش. اتأكد من النت وجرّب تاني', "Couldn't save. Check your connection and try again", 'لم يُحفظ. تأكد من الاتصال وحاول مجددًا'), 'warn');
          }
          api.close();
          pick(V.noteById(id) || { id, by: S.me, priv: true, ...n });
        });
      },
    });
  }

  const finishHtml = (m, rating, review) => {
    const pre = m.priv ? 'mf' : 'fin';
    return `<div class="eq-moment">
      ${stage(m)}
      <div class="eq-credit">
        <span>${icon('bookOpen')}${L.count(m.book.pages, 'page')}</span>
        ${m.priv ? '' : `<span>${icon('star')}${L.xp(G.XP.book)}</span>`}
      </div>
      <h2>${titleHtml(m.book, m.notes[0])}</h2>
      <div class="eq-rate">
        <div class="eq-rating"><b>${L('تقييمي', 'My rating')}</b>${V.stars(rating, true, pre + '-stars')}</div>
        <button class="eq-cycle" type="button">${icon(m.notes.length ? 'swap' : 'edit')}<span>${swapText(m.notes[0])}</span></button>
        ${m.demo ? '' : `<textarea rows="2" dir="auto" id="${pre}-review" maxlength="${U.MAX.review}" placeholder="${L('رأيك في سطرين (اختياري)', 'Your review (optional)', 'رأيك في سطرين (اختياري)')}">${esc(review || '')}</textarea>`}
      </div>
      ${m.priv ? `<div class="eq-privacy">${icon('lock')}${L('اسم الكتاب ورأيك للحلقة، والبطاقة ليك', 'Your circle sees the book and your review. The card stays private.', 'ترى الحلقة الكتاب ورأيك، وتبقى البطاقة لك')}</div>
        <button type="button" class="eq-keep" data-close>${L('لأ، خليه ليا', 'Keep it private', 'أبقِه لي')}</button>` : ''}
      ${m.demo ? '' : `<div class="row-btns foot"><button class="btn" data-save>${L('احفظ في مكتبتي', 'Save to my shelf', 'احفظ في مكتبتي')}</button></div>`}
    </div>`;
  };

  function play(root, m, change) {
    let index = 0;
    const moment = root.querySelector('.eq-moment');
    const scene = moment.querySelector('.eq-scene');
    tint(scene, m.book);
    const peak = () => {
      if (!m.demo && on() && !document.hidden && root.closest('.sheet-wrap.in')) U.chime('soft'); // includes U.buzz('soft')
    };
    const settle = () => moment.classList.remove('eq-run');
    if (Exp.reduced()) {
      moment.classList.add('eq-still');
      if (!m.demo) U.chime('soft');
    } else {
      moment.classList.add('eq-run');
      scene.querySelector('time').addEventListener('animationstart', peak, { once: true });
      moment.addEventListener('animationend', (e) => {
        if (e.animationName === 'eq-last') settle();
      });
      moment.addEventListener('click', settle, { capture: true, once: true });
    }
    const cycle = moment.querySelector('.eq-cycle');
    let shown = m.notes[0];
    // the sample in «جرّبها» just goes round its three lines; a real card lets me choose
    cycle.onclick = () => (m.demo ? show(m.notes[(index = (index + 1) % m.notes.length)]) : choose(m.book, shown?.id, show));
    function show(n) {
      const old = moment.querySelector('.eq-card');
      if (!shown) old.outerHTML = card(m.book, m.at, n, m.demo); // the cover alone becomes a card with a line
      shown = n;
      moment.querySelector('h2').innerHTML = titleHtml(m.book, n);
      cycle.querySelector('span').textContent = swapText(n);
      const field = moment.querySelector('.eq-ink');
      field.innerHTML = ink(n);
      if (!Exp.reduced()) {
        field.animate([{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }],
          { duration: 340, easing: 'cubic-bezier(.2,.8,.2,1)' });
        cycle.querySelector('.ic').animate([{ transform: 'rotate(180deg)' }, { transform: 'none' }], { duration: 310, easing: 'ease-out' });
        U.buzz('soft');
      }
      if (change) change(n);
    }
  }

  Q.finish = (book, at) => {
    if (!on()) return null;
    const id = book.id;
    const m = { book, at, notes: choices(id), priv: D.isPrivate(id) };
    const key = Exp.key('quote');
    return {
      html: (rating, review) => finishHtml(m, rating, review),
      mount(body, api) {
        // A private write redraws the book behind the sheet. Save after the lift or the last quick swap.
        // Closing the sheet or leaving the app flushes the choice even if the rating was dismissed.
        let timer, mark;
        const flush = () => {
          clearTimeout(timer);
          if (!mark || !on() || key !== Exp.key('quote')) return;
          const chosen = mark;
          mark = null;
          D.privUpdate((cur) => Object.assign(cur, { bookCard: { ...cur.bookCard, [id]: chosen } })).catch(() => {});
        };
        const keep = (n, delay = 350) => {
          clearTimeout(timer);
          mark = { nid: n ? n.id : '', at };
          if (Exp.reduced() || document.hidden) flush();
          else timer = setTimeout(flush, delay);
        };
        document.addEventListener('visibilitychange', flush);
        api.onClose = () => {
          document.removeEventListener('visibilitychange', flush);
          flush();
        };
        Exp.holdFinish(api);
        api.el.querySelector('.sh-head b').insertAdjacentHTML('afterbegin', icon('check'));
        play(body, m, keep);
        keep(m.notes[0], 2250);
      },
    };
  };

  // The private copy has no book id on the public shelf. Match it locally by title + author as V.shelvePrivate does.
  Q.shelf = () => {
    if (!on() || !S.priv || !S.priv.bookCard) return null;
    const privateBooks = new Map();
    for (const b of S.myBooks.values()) {
      const c = kept(b.id);
      if (!c) continue;
      const k = A.Imp.key(b.title, b.author);
      if (!privateBooks.has(k) || privateBooks.get(k).at < c.at) privateBooks.set(k, { id: b.id, at: c.at });
    }
    return (it) => {
      const b = it.pv && privateBooks.get(A.Imp.key(it.title, it.author));
      const id = b ? b.id : it.together;
      return id && kept(id) && D.prog(id)?.finished ? `<button type="button" class="eq-peek" data-act="eq-open" data-b="${esc(id)}" aria-label="${esc(title() + ' ⁨' + it.title + '⁩')}"><span>${icon('quote')}</span></button>` : '';
    };
  };
  Q.notebook = (id) => {
    const mark = on() && kept(id);
    const n = resolve(id, mark);
    return n ? `<button type="button" class="eq-entry" data-act="eq-open" data-b="${esc(id)}">${icon('quote')}<bdi dir="auto">${esc(line(n))}</bdi>${icon('fwd', 'flip-rtl')}</button>` : '';
  };
  V.actions['eq-open'] = (a) => {
    const id = a.dataset.b;
    const b = D.book(id);
    const saved = on() && kept(id);
    if (!b || !saved || V.sheets.length) return;
    if (A.Use) A.Use.hit('quote.open');
    const mark = { ...saved };
    const view = () => {
      const n = resolve(id, mark);
      const opens = n && !b.paper && n.page > 0 && n.page <= b.pages;
      return `<div class="eq-view">${card(b, mark.at, n)}</div>
        <div class="eq-tools"><button type="button" class="eq-share" data-swap>${icon(n ? 'swap' : 'edit')}${swapText(n)}</button>${n ? `<button type="button" class="eq-share" data-share>${icon('share')}${L('شاركها', 'Share', 'شاركها')}</button>` : ''}</div>
        <div class="row-btns foot"><button class="btn" ${opens ? 'data-page' : 'data-close'}>${opens ? icon('bookOpen') + L('افتح الصفحة', 'Open the page', 'افتح الصفحة') : L('تمام', 'OK', 'حسنًا')}</button></div>`;
    };
    V.sheet({
      cls: 'eq-big',
      title: title(),
      html: view(),
      onMount(body, api) {
        tint(body, b);
        body.addEventListener('click', (e) => {
          if (e.target.closest('[data-swap]')) return choose(b, resolve(id, mark)?.id, async (n) => {
            const was = { ...mark };
            mark.nid = n.id;
            body.innerHTML = view();
            tint(body, b);
            try {
              await D.privUpdate((cur) => Object.assign(cur, { bookCard: { ...cur.bookCard, [id]: { ...was, nid: n.id } } }));
            } catch (er) {
              Object.assign(mark, was);
              if (!api.closed) body.innerHTML = view();
              D.notSaved ? D.notSaved(er) : U.toast(L('ماتحفظش', "Couldn't save", 'لم يُحفظ'), 'warn');
            }
          });
          const share = e.target.closest('[data-share]');
          if (!share && !e.target.closest('[data-page]')) return;
          const current = resolve(id, mark);
          api.close();
          if (!current || !on()) return;
          if (share) {
            if (A.Use) A.Use.hit('quote.share');
            V.storySheet({ ...current, text: words(current) });
          }
          else A.R.open(id, { page: page(current), flash: current.id });
        });
      },
    });
  };

  Exp.register({
    id: 'quote', card: 'close', order: 20, kind: 'switch', icon: 'quote', title,
    def: true,
    line: () => L('اقتباس من كل كتاب', 'A quote to keep', 'اقتباس من كل كتاب'),
    sub: () => L('لما تخلّص كتاب', 'Finish a book', 'عند إتمام كتاب'),
    thumb: (fx) => `<div class="exp-postcard" style="--eq-dye:${fx.book.cover.bg}"><div><i>${coast()}</i><span>${icon('quote')}<u></u><u></u><u></u></span></div></div>`,
    help: () => L('بطاقتك ليك لوحدك، وتلاقيها في «مكتبتي».', 'Only you see this card. Find it in My shelf.', 'بطاقتك لك وحدك، وتجدها في «مكتبتي».'),
    demo: {
      render(fx, v, el) {
        const m = {
          demo: true, book: { title: L('بيت عالبحر', 'A House by the Sea', 'بيت على البحر'), author: L('هالة منصور', 'Hala Mansour'), pages: 160 },
          at: '2026-12-19T12:00:00Z',
          notes: [
            { text: L('للبحر أكثر من صوت', 'The sea has many voices'), page: 50 },
            { text: L('كان أبي يعرف مواعيد الموج', 'Father knew the rhythm of the waves'), page: 82 },
            { text: L('تركنا للشمس مقعدًا عند النافذة', 'We saved the sun a seat by the window'), page: 117 },
          ],
        };
        el.innerHTML = finishHtml(m, 4, '');
        V.bindStars(el.firstElementChild);
        play(el, m);
      },
    },
  });
})();
