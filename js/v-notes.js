/* Notes: compose, thread view, likes, replies, cards. */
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

  V.clean = (o) => {
    const out = {};
    for (const [k, v] of Object.entries(o)) if (v !== undefined && k !== 'id') out[k] = v;
    return out;
  };

  const KINDS = ['hl', 'note', 'q', 'quote'];
  const KIND_IC = { hl: 'hl', note: 'note', q: 'question', quote: 'quote', take: 'sparkle' };
  V.kindIcon = (k) => KIND_IC[k] || 'note';

  /* notes71 C: a highlight's citation, as «اقتباس» writes it (n: {b, page, rect}; words '' = the reference line only):
       «الكلام المتظلل»
       — ⁨عنوان الكتاب⁩، ⁨المؤلف⁩، ص ١٢–١٣
     no author: the title only; title and author in FSI/PDI; the pages as the note says them (A.Selection.label) */
  V.cite = (n, words) => {
    const book = D.book(n.b);
    const src = [book && book.title, book && book.author].map((x) => String(x || '').trim()).filter(Boolean).map((x) => `⁨${x}⁩`);
    const pg = n.page ? `${L('ص', 'p.')} ${A.Selection.label(n)}` : '';
    const ref = '— ' + [...src, pg].filter(Boolean).join(L('، ', ', ', '، '));
    const w = String(words || '').replace(/\s+/g, ' ').trim();
    return w ? `${L('«', '“', '«')}${w}${L('»', '”', '»')}\n${ref}` : ref;
  };
  /* notes71 C: choosing «اقتباس» fills the box (ta) with the citation, editable. It fills only an empty box or one
     still holding what it filled; another kind takes back filled text nobody touched; what the member typed stays.
     words(): the highlight's words known now; pic(): a picture of it to read on this device when there are none (the
     OCR «انسخ النص» uses), else null; busy(on): a «reading» line; put(): after it writes. */
  function citer(ta, n, { words, pic, busy = () => {}, put = () => {} }) {
    let filled = '', run = 0;
    const fill = (t) => {
      ta.value = filled = t;
      put();
    };
    const c = {
      get filled() { return filled && ta.value === filled ? filled : ''; },
      adopt: (t) => (filled = t), // a draft's text that was filled
      kind(k) {
        run++;
        busy(false);
        if (k !== 'quote') {
          if (filled && ta.value === filled) fill('');
          filled = '';
          return;
        }
        if (ta.value.trim() && ta.value !== filled) return;
        const w = words();
        fill(V.cite(n, w));
        if (w || !pic) return;
        const mine = run;
        busy(true);
        Promise.resolve()
          .then(pic)
          .then((src) => (src ? V.ocrText(src, () => mine !== run || !ta.isConnected, null, V.ocrLang(n.b)) : ''))
          .catch(() => '')
          .then((t) => {
            if (mine !== run) return;
            busy(false);
            t = String(t || '').replace(/\s+/g, ' ').trim();
            if (t && ta.value === filled) fill(V.cite(n, t));
          });
      },
      // the ends moved (or the draft came back): the filled citation follows the highlight as it is now
      redo() {
        if (!filled || ta.value !== filled) return;
        filled = '';
        ta.value = '';
        c.kind('quote');
      },
    };
    return c;
  }
  const ocrLine = () => `<p class="nk-ocr muted" role="status" hidden><span class="ocr-spin" aria-hidden="true"></span><span>${L('بنقرا الكلام من الصورة…', 'Reading the words off the picture…', 'نقرأ النص من الصورة…')}</span></p>`;

  V.composeNote = (ctx, onClose) => {
    const hasRect = ctx.rect && ctx.rect.w > 0;
    let kind = ctx.resume?.kind || (hasRect ? 'hl' : 'note');
    let color = ctx.color || U.store.get('hlColor', A.R.COLORS[0]);
    // New circle highlights start shared. Refining the same draft keeps its audience.
    let priv = !!ctx.onlyMe || !!ctx.resume?.priv;
    const book = D.book(ctx.bookId);
    const pageTitle = L(`صفحة ${A.Selection.label(ctx)}`, `Page ${A.Selection.label(ctx)}`);
    // notes71 C: the highlight's words: read from the file (rect.quote), or off its picture on a scan (ctx.ocr)
    const words = (hasRect && ctx.rect.quote) || '';
    const scanPic = hasRect && !words && ctx.ocr ? () => ctx.previewSrc || ctx.crop : null;
    const excerpt = ctx.previewSrc
      ? `<button type="button" class="crop-prev" data-expand-crop>
          <img src="${esc(ctx.previewSrc)}" alt="">
          <span>${icon('search')}${L('شوف التحديد كله','View full selection','عرض التحديد كاملًا')}</span>
        </button>`
      : ctx.crop ? `<div class="crop-prev"><img src="${esc(ctx.crop)}" alt=""></div>` : `<div class="pin-prev">${icon('pin')}<span>${L('ملاحظة مثبّتة على الصفحة', 'A note pinned to the page')}</span></div>`;
    const api = V.sheet({
      cls: ctx.onRefine ? 'hl-compose' : '',
      title: pageTitle,
      html: `${excerpt}
        ${ctx.onRefine ? `<div class="hl-refine">
          <button type="button" class="btn ghost" data-refine="adjust">${icon('sliders')}${L('عدّل الحدود','Adjust ends','عدّل الحدود')}</button>
          <button type="button" class="btn ghost" data-refine="next" ${ctx.canContinue ? '' : 'hidden'}><span>${L('كمّل التظليل','Continue highlight','أكمل التظليل')}<br>${L('في الصفحة الجاية','on the next page','في الصفحة التالية')}</span>${icon('fwd','flip')}</button>
          ${words || scanPic ? `<button type="button" class="btn ghost" data-refine="copy" aria-label="${L('انسخ الكلام المتظلل', 'Copy the highlighted words', 'انسخ النص المظلّل')}">${icon('copy')}${L('انسخ', 'Copy', 'انسخ')}</button>` : ''}
        </div>` : ''}
        <div class="seg-pick" role="radiogroup" id="nk-kinds">${KINDS.map((k) => `<button type="button" class="sp${k === kind ? ' on' : ''}" data-kind="${k}" role="radio" aria-checked="${k === kind}">${icon(KIND_IC[k])}<span>${V.kindLabel(k)}</span></button>`).join('')}</div>
        <div class="colors" id="nk-colors" ${hasRect ? '' : 'hidden'}>${A.R.COLORS.map((c) => `<button type="button" class="cdot${c === color ? ' on' : ''}" data-color="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>
        <textarea id="nk-text" rows="3" dir="auto" maxlength="${U.MAX.note}" placeholder="${L('اكتب تعليقك… (اختياري للتظليل)', 'Write a comment… (optional for highlights)', 'اكتب تعليقك… (اختياري للتظليل)')}"></textarea>
        ${hasRect ? ocrLine() : ''}
        ${ctx.onlyMe ? `<p class="rd-onlyme">${icon('lock')}<span>${L('ليك لوحدك، زي الكتاب', 'Only yours, like the book', 'لك وحدك، مثل الكتاب')}</span></p>` : `<div class="vis" role="radiogroup">
          <button type="button" class="sp on" data-vis="all">${icon('users')}<span>${L('للحلقة كلها', 'Whole circle')}</span></button>
          <button type="button" class="sp" data-vis="me">${icon('lock')}<span>${L('ليا بس', 'Only me', 'لي فقط')}</span></button>
        </div>`}
        <div class="row-btns end"><button class="btn ghost" data-close>${L('إلغاء', 'Cancel')}</button><button class="btn" data-save>${icon('check')}${L('احفظ', 'Save')} <small class="xp-hint">${L.xp(G.XP.note)}</small></button></div>`,
      onMount: (body) => {
        // A long note is kept as a draft until it is saved, so a failed save or an accidental close loses nothing.
        // The draft keeps who sees it and the kind too ({t, priv, kind}; a plain string from before), so a note
        // meant for «ليا بس» never comes back set to the whole circle.
        const draftKey = ctx.resume?.draftKey || `draft:nk:${ctx.bookId}:${ctx.page}`;
        const ta = body.querySelector('#nk-text');
        const setKind = (k) => {
          kind = k;
          body.querySelectorAll('[data-kind]').forEach((b) => {
            b.classList.toggle('on', b.dataset.kind === k);
            b.setAttribute('aria-checked', b.dataset.kind === k);
          });
        };
        const setVis = (me) => {
          priv = me;
          body.querySelectorAll('[data-vis]').forEach((b) => b.classList.toggle('on', (b.dataset.vis === 'me') === me));
          body.querySelector('.xp-hint').hidden = priv;
        };
        setVis(priv);
        const draft = ctx.resume || U.store.get(draftKey, '');
        const dText = typeof draft === 'string' ? draft : (draft && draft.t) || '';
        if (dText) {
          ta.value = dText;
          if (draft && typeof draft === 'object') {
            if (KINDS.includes(draft.kind)) setKind(draft.kind);
            if (!ctx.onlyMe && draft.priv) setVis(true);
          }
        }
        // Keep the creation ID only for an unchanged submitted draft. Two intentional notes, even with
        // identical words, still have separate IDs after the first acknowledgement clears its draft.
        const submission = () => draft?.pending?.by === S.me && dText.trim() === ta.value.trim() &&
          draft.priv === priv && draft.kind === kind ? draft.pending : undefined;
        let saving = false;
        // fill: the text is the citation «اقتباس» wrote, untouched (it follows the ends when they move)
        const keepDraft = () => !saving && (ta.value.trim() ? U.store.set(draftKey, { t: ta.value, priv, kind, fill: !!cite.filled, pending: submission() }) : U.store.del(draftKey));
        const status = body.querySelector('.nk-ocr');
        const cite = citer(ta, { b: ctx.bookId, page: ctx.page, rect: ctx.rect }, {
          words: () => words,
          pic: scanPic,
          busy: (on) => status && (status.hidden = !on),
          put: () => keepDraft(),
        });
        if (hasRect && draft && typeof draft === 'object' && draft.fill && dText) {
          cite.adopt(dText);
          if (kind === 'quote') cite.redo();
        }
        ta.addEventListener('input', U.debounce(keepDraft, 400));
        setTimeout(() => !hasRect && body.querySelector('#nk-text').focus(), 80);
        body.addEventListener('click', async (e) => {
          if (api.closed) return;
          if (e.target.closest('[data-expand-crop]')) {
            V.sheet({ title:pageTitle, wide:true, html:`<img class="hl-whole" src="${esc(ctx.previewSrc)}" alt="${esc(pageTitle)}"><div class="row-btns foot"><button class="btn" data-close>${L('تمام', 'OK', 'حسنًا')}</button></div>` });
            return;
          }
          // notes71 C: the highlighted words copied in one tap (a scan: read off its picture and copied at once)
          if (e.target.closest('[data-refine="copy"]')) {
            if (!words) return scanPic && V.copyScan(scanPic(), V.ocrLang(ctx.bookId));
            const ok = await U.copy(words);
            return U.toast(ok ? L('اتنسخ ✓', 'Copied ✓', 'نُسخ ✓') : L('مقدرتش أنسخ', "Couldn't copy", 'تعذّر النسخ'), ok ? '' : 'warn');
          }
          const refine = e.target.closest('[data-refine]');
          if (refine && ctx.onRefine) {
            keepDraft();
            saving = true;
            api.onClose = null;
            api.close();
            ctx.onRefine(refine.dataset.refine, { t: ta.value, priv, kind, color, draftKey, fill: !!cite.filled });
            return;
          }
          const k = e.target.closest('[data-kind]');
          if (k) {
            setKind(k.dataset.kind);
            if (hasRect) cite.kind(kind); // «اقتباس» writes the words and their reference (notes71 C)
            keepDraft();
            if (kind !== 'hl') body.querySelector('#nk-text').focus();
            return;
          }
          const c = e.target.closest('[data-color]');
          if (c) {
            color = c.dataset.color;
            U.store.set('hlColor', color);
            body.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('on', b === c));
            return;
          }
          const v = e.target.closest('[data-vis]');
          if (v) {
            setVis(v.dataset.vis === 'me');
            keepDraft();
            return;
          }
          if (e.target.closest('[data-save]')) {
            const text = body.querySelector('#nk-text').value.trim();
            if (!text && (kind === 'note' || kind === 'q' || !hasRect)) {
              body.querySelector('#nk-text').focus();
              return U.toast(L('اكتب الملاحظة الأول', 'Write the note first', 'اكتب الملاحظة أولًا'), 'warn');
            }
            saving = true; // a late draft write must not bring this note back after it is saved
            const retry = submission();
            const pending = retry || { id: D.newId(), by: S.me, at: U.nowIso() };
            const { id, at } = pending;
            const ticket = D.newId();
            if (text) U.store.set(draftKey, { t: text, priv, kind, pending, ticket });
            // The previous tab can acknowledge an old save while a newer draft already occupies this page.
            const clear = () => { if (U.store.get(draftKey, null)?.ticket === ticket) U.store.del(draftKey); };
            api.close();
            const base = { b: ctx.bookId, page: ctx.page, rect: ctx.rect, kind, color, text, at };
            if (priv) base.rect = A.Selection.cacheCrop(ctx.rect, ctx.crop);
            if (A.Use) A.Use.hit('note.new');
            if (priv) {
              const path = `data/users/${S.me}/priv`;
              let exists = false;
              if (retry) {
                // A prior response may have been lost. Do not overwrite a later edit on the other device.
                try { exists = !!(await A.P.readIn(path, A.P.homeOf(ctx.bookId)))?.notes?.[id]; }
                catch (err) { return D.notSaved(err); }
              }
              try {
                await D.mutate(path, () => {
                  const cur = S.priv || {};
                  if (exists || cur.notes?.[id]) return null;
                  return Object.assign({}, cur, { notes: Object.assign({}, cur.notes || {}, { [id]: base }) });
                });
              } catch { return; } // the write queue showed the error, leave the draft for retry
              if (exists) A.P.resync();
              clear();
              U.toast(L('اتحفظت ليك لوحدك 🔒', 'Saved privately 🔒', 'تم الحفظ لك وحدك 🔒'));
            } else {
              const w = G.wirds(book).find((x) => ctx.page >= x.from && ctx.page <= x.to);
              try {
                await D.set(`notes/${id}`, Object.assign(base, { by: S.me, crop: ctx.crop || null, wid: w ? w.id : '', likes: {}, replies: {} }), { createOnly: true });
              } catch { return; } // the write queue showed the error, leave the draft for retry
              clear();
              U.chime('soft');
              U.xpPop(G.XP.note, V.kindLabel(kind));
            }
          }
        });
      },
    });
    api.onClose = onClose;
    return api;
  };

  /* A note of mine, by id: in the circle's notes or my private ones. */
  const myNote = (nid) => {
    const n = S.notes.get(nid);
    if (n) return n.by === S.me ? n : null;
    const p = S.priv && S.priv.notes && S.priv.notes[nid];
    return p ? Object.assign({ id: nid, by: S.me, priv: true }, p) : null;
  };
  // a note of my own store (brought in, or written on a book's card): its words
  const editMine = (n) =>
    V.editText({
      title: L('عدّل الكلام', 'Edit the text', 'عدّل النص'),
      value: n.text || '',
      max: U.MAX.note,
      // a picture kept by its edit time goes with the old time
      onSave: (text) => D.update(D.myNotePath(n.id), { text, edited: U.nowIso() }).then((r) => (n.rect && !n.rect.preview && A.Selection.dropPreview(n), r)),
    });
  const privWrite = (fn) =>
    D.mutate(`data/users/${S.me}/priv`, () => {
      const cur = S.priv || {};
      const notes = Object.assign({}, cur.notes);
      fn(notes);
      return Object.assign({}, cur, { notes });
    });
  /* Delete a note of mine (with its replies), after asking. */
  V.deleteNote = async (n) => {
    if (!n || n.by !== S.me) return false;
    if (!(await V.confirm(n.priv ? L('هتمسحها من دفترك.', 'Delete this from your notebook?', 'ستُحذف من دفترك.') : L('هتمسح الملاحظة دي وكل الردود عليها.', 'This deletes the note and its replies.', 'ستحذف هذه الملاحظة وكل الردود عليها.'), L('امسح', 'Delete', 'احذف'), true))) return false;
    if (n.priv) await privWrite((notes) => delete notes[n.id]);
    else await D.del(`notes/${n.id}`);
    if (n.priv) A.Selection.dropPreview(n); // its picture kept on this phone
    const loss = n.kind === 'take' ? G.XP.take : G.XP.note;
    U.toast(L('اتمسحت', 'Deleted', 'حُذفت') + (n.priv ? '' : ` (⁦−${L.num(loss)} XP⁩)`));
    return true;
  };

  /* Edit my note or highlight: its text, its kind, the colour of a highlight, who sees it (the whole circle or
     only me — the same id moves between the circle's notes and my private ones), and delete it. */
  V.editNote = (n) => {
    if (!n || n.by !== S.me) return;
    const hasRect = n.rect && n.rect.w > 0;
    let kind = n.kind || 'note';
    let color = n.color || A.R.COLORS[0];
    let priv = !!n.priv;
    const onlyMeBook = D.isPrivate(n.b); // a book only I can see: its notes stay only mine
    const lost = !n.priv && (V.likeCount(n) || V.noteReplies(n).length); // what going private would drop
    V.sheet({
      title: L('عدّل الملاحظة', 'Edit note'),
      html: `${n.crop ? `<div class="crop-prev"><img src="${esc(n.crop)}" alt=""></div>` : ''}
        <div class="seg-pick" role="radiogroup">${KINDS.map((k) => `<button type="button" class="sp${k === kind ? ' on' : ''}" data-kind="${k}" role="radio" aria-checked="${k === kind}">${icon(KIND_IC[k])}<span>${V.kindLabel(k)}</span></button>`).join('')}</div>
        <div class="colors" role="group" aria-label="${L('لون التظليل', 'Highlight colour', 'لون التظليل')}" ${hasRect ? '' : 'hidden'}>${A.R.COLORS.map((c) => `<button type="button" class="cdot${c === color ? ' on' : ''}" data-color="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}</div>
        <textarea id="en-text" rows="5" dir="auto" maxlength="${U.MAX.note}">${esc(n.text || '')}</textarea>
        ${hasRect ? ocrLine() : ''}
        ${onlyMeBook ? '' : `<div class="vis" role="radiogroup" aria-label="${L('مين يشوفها', 'Who sees it', 'من يراها')}">
          <button type="button" class="sp${priv ? '' : ' on'}" data-vis="all" role="radio" aria-checked="${!priv}">${icon('users')}<span>${L('للحلقة كلها', 'Whole circle')}</span></button>
          <button type="button" class="sp${priv ? ' on' : ''}" data-vis="me" role="radio" aria-checked="${priv}">${icon('lock')}<span>${L('ليا بس', 'Only me', 'لي فقط')}</span></button>
        </div>
        ${lost ? `<p class="warn-t" id="en-lost" hidden>${icon('info')}<span>${L('«ليا بس» هيشيل إعجاباتها وردودها', '“Only me” removes its likes and replies', '«لي فقط» يزيل إعجاباتها وردودها')}</span></p>` : ''}`}
        <p class="err-t" hidden></p>
        <div class="row-btns en-btns foot"><button type="button" class="btn ghost danger" data-del>${icon('trash')}${L('امسحها', 'Delete', 'احذفها')}</button><span class="sp-grow"></span><button class="btn ghost" data-close>${L('إلغاء', 'Cancel')}</button><button class="btn" data-save>${icon('check')}${L('احفظ', 'Save')}</button></div>`,
      onMount: (body, api) => {
        // notes71 C: «اقتباس» writes the highlight's words and their reference (read off its picture when the file had none)
        const status = body.querySelector('.nk-ocr');
        const cite = hasRect && citer(body.querySelector('#en-text'), n, {
          words: () => String((n.rect && n.rect.quote) || ''),
          pic: n.rect.quote ? null : () => n.crop || A.Selection.shareCrop(n),
          busy: (on) => status && (status.hidden = !on),
        });
        body.addEventListener('click', async (e) => {
          const k = e.target.closest('[data-kind]');
          if (k) {
            kind = k.dataset.kind;
            body.querySelectorAll('[data-kind]').forEach((b) => b.classList.toggle('on', b === k));
            if (cite) cite.kind(kind);
            return;
          }
          const c = e.target.closest('[data-color]');
          if (c) {
            color = c.dataset.color;
            body.querySelectorAll('[data-color]').forEach((b) => b.classList.toggle('on', b === c));
            return;
          }
          const v = e.target.closest('[data-vis]');
          if (v) {
            priv = v.dataset.vis === 'me';
            body.querySelectorAll('[data-vis]').forEach((b) => (b.classList.toggle('on', b === v), b.setAttribute('aria-checked', b === v)));
            const w = body.querySelector('#en-lost');
            if (w) w.hidden = !priv;
            return;
          }
          if (e.target.closest('[data-del]')) {
            if (await V.deleteNote(n)) api.close();
            return;
          }
          if (!e.target.closest('[data-save]')) return;
          const text = body.querySelector('#en-text').value.trim();
          if (!text && (kind === 'note' || kind === 'q' || !hasRect)) return body.querySelector('#en-text').focus();
          const btn = e.target.closest('[data-save]');
          btn.disabled = true;
          const patch = { text, kind, color, edited: U.nowIso() };
          let preparingCrop = false;
          try {
            if (priv === !!n.priv) {
              if (n.priv) {
                await privWrite((notes) => {
                  if (notes[n.id]) notes[n.id] = Object.assign({}, notes[n.id], patch);
                });
                // an older highlight's picture is kept by its edit time, which just changed
                if (n.rect && !n.rect.preview) A.Selection.dropPreview(n);
              } else await D.update(`notes/${n.id}`, patch);
            } else if (priv) {
              // the circle's note becomes only mine: the same id in my private notes, then gone from the circle
              const keep = { b: n.b, page: n.page, rect: A.Selection.cacheCrop(n.rect,n.crop) || null, at: n.at || U.nowIso() };
              await privWrite((notes) => (notes[n.id] = Object.assign(keep, patch)));
              await D.del(`notes/${n.id}`);
            } else {
              // mine only → the whole circle
              if (onlyMeBook) throw Error('private book');
              preparingCrop = hasRect;
              const crop = await A.Selection.shareCrop(n);
              if (api.closed) return;
              if (hasRect && !crop) throw Error('crop unavailable');
              preparingCrop = false;
              const current = S.priv?.notes?.[n.id];
              if (priv || !current || current.b !== n.b || current.page !== n.page ||
                  current.edited !== n.edited || JSON.stringify(current.rect) !== JSON.stringify(n.rect)) throw Error('stale note');
              const rect = n.rect ? {...n.rect} : null;
              if (rect) delete rect.preview;
              const book = D.book(n.b);
              const w = book && G.wirds(book).find((x) => n.page >= x.from && n.page <= x.to);
              await D.set(`notes/${n.id}`, Object.assign({ b: n.b, page: n.page, rect, at: n.at || U.nowIso(), by: S.me, crop, wid: w ? w.id : '', likes: {}, replies: {} }, patch));
              await privWrite((notes) => delete notes[n.id]);
              A.Selection.dropPreview(n); // the circle's note carries its own picture now
            }
            api.close();
            U.toast(priv !== !!n.priv ? (priv ? L('بقت ليك لوحدك 🔒', 'Now only yours 🔒', 'صارت لك وحدك 🔒') : L('بقت للحلقة كلها 👥', 'Now for the whole circle 👥', 'صارت للحلقة كلها 👥')) : L('اتعدّلت ✓', 'Updated ✓', 'تم التعديل ✓'));
          } catch (x) {
            btn.disabled = false;
            const er = body.querySelector('.err-t');
            er.textContent = preparingCrop
              ? L('مقدرناش نجهّز صورة التظليل. لسه ليك بس. افتح الكتاب وجرّب تاني.', 'Could not load the highlight image. It’s still private. Open the book and try again.', 'تعذّر تجهيز صورة التظليل. ما زال خاصًا بك. افتح الكتاب وحاول مجددًا.')
              : L('ماتحفظش. اتأكد من النت وجرّب تاني.', 'Not saved. Check your connection and try again.', 'لم يتم الحفظ. تأكد من اتصالك بالإنترنت وحاول مرة أخرى.');
            er.hidden = false;
          }
        });
      },
    });
  };
  V.like = async (nid) => {
    if (!D.canWrite()) return;
    const n = S.notes.get(nid);
    if (!n) return;
    const on = !!(n.likes && n.likes[S.me]);
    await D.update(`notes/${nid}`, { likes: { [S.me]: on ? false : U.nowIso() } });
    if (!on) U.chime('soft');
  };

  const likeCount = (n) => (n.likes ? Object.entries(n.likes).filter(([, v]) => v).length : 0);
  const replies = (n) =>
    Object.entries(n.replies || {})
      .filter(([, r]) => r && r.text)
      .map(([id, r]) => Object.assign({ id }, r))
      .sort((a, b) => String(a.at).localeCompare(String(b.at)));
  V.noteReplies = replies;
  V.likeCount = likeCount;

  /* Replies kept from a backup (only mine to see): in a note brought in (`arch`), or for a note of mine put back
     in the circle, in my own notes ({kind: 'arch', of: <note id>, arch}). arch = [{n: name, t: text, at}] */
  const archOf = (n) => {
    if (n.arch && n.arch.length) return n.arch;
    if (!S.myNotes) return [];
    for (const x of S.myNotes.values()) if (x.kind === 'arch' && x.of === n.id) return x.arch || [];
    return [];
  };
  // Read only the saved crop, on this device. Always review OCR before copying it.
  const scripts = {};
  const loadScript = (src) => scripts[src] || (scripts[src] = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = U.asset(src);
    script.onload = resolve;
    script.onerror = () => { delete scripts[src]; reject(Error('OCR unavailable')); };
    document.head.append(script);
  }));
  /* The words on a picture of a highlight, read on this device; '' when none could be read, after 45 s, or once gone()
     says nobody waits for them. «انسخ النص» (a scan) and «اقتباس»'s citation (notes71 C). notes73: read by js/ocr.js
     (the picture cleaned up first, the book's language only: lang 'ar' | 'en', Arabic when unknown, the other one
     tried when the first reads nothing sure); progress(0..1) as it goes. */
  V.ocrText = (src, gone = () => false, progress = null, lang = 'ar') => {
    let worker, done = false;
    const stop = () => { done = true; try { Promise.resolve(worker?.terminate()).catch(() => {}); } catch (e) {} worker = null; };
    const off = () => done || gone();
    const read = (async () => {
      await loadScript('vendor/ocr/tesseract.min.js');
      await loadScript('js/ocr.js');
      if (off()) return '';
      const r = await A.OCR.read(src, { lang: lang === 'en' ? 'en' : 'ar' }, { gone: off, progress, made: (w) => (worker = w) });
      return off() ? '' : String(r.text || '').trim();
    })().catch(() => '');
    let timer;
    return Promise.race([read, new Promise((r) => (timer = setTimeout(() => r(''), 45000)))]).finally(() => { clearTimeout(timer); stop(); });
  };
  V.ocrLang = (b) => ((D.book(b) || {}).lang === 'en' ? 'en' : 'ar'); // the language a book's scans are read in
  /* «انسخ النص» for words only on a picture: read them here and copy at once (a refused copy shows them with «انسخ»). */
  V.copyScan = (src, lang) => {
    if (!/^data:image\/(jpeg|png|webp);base64,/i.test(src||'')) {
      return U.toast(L('صورة التظليل مش متاحة على الجهاز ده','Highlight image unavailable on this device','صورة التظليل غير متاحة على هذا الجهاز'),'warn');
    }
    let closed=false;
    const api=V.sheet({
      title:L('انسخ النص','Copy text','نسخ النص'),
      // notes73 (owner: a disabled grey «انسخ» while reading looked broken): a loading pill where the button goes
      html:`<img class="sel-private" src="${esc(src)}" alt="">
        <p class="muted" data-ocr-msg hidden></p>
        <textarea dir="auto" rows="4" data-ocr hidden aria-label="${L('النص','Text')}"></textarea>
        <div class="row-btns end"><div class="ocr-busy" role="status" data-ocr-busy><span class="ocr-spin" aria-hidden="true"></span><span>${L('بنقرا الكلام…','Reading the words…','نقرأ النص…')}</span><i aria-hidden="true"></i></div><button class="btn" data-copy-scan hidden>${icon('copy')}${L('انسخ','Copy','نسخ')}</button></div>`,
      async onMount(body) {
        const status=body.querySelector('[data-ocr-msg]'), text=body.querySelector('[data-ocr]'), copy=body.querySelector('[data-copy-scan]'), busy=body.querySelector('[data-ocr-busy]');
        const fill=busy.querySelector('i');
        const words=await V.ocrText(src,()=>closed,(f)=>fill.style.setProperty('--ocr-p',Math.round(f*100)+'%'),lang);
        if (closed) return;
        busy.hidden=true;
        status.hidden=false;
        if (!words) {
          status.textContent=L('ما قدرناش نقرا الصورة دي. جرّب تحديد أوضح.','Could not read this image. Try a clearer selection.','تعذرت قراءة الصورة. جرّب تحديدًا أوضح.');
          copy.innerHTML=L('تمام','OK','حسنًا');
          copy.hidden=false;
          copy.onclick=()=>api.close();
          return;
        }
        // notes71 C3 (owner: «ينسخ على طول»): copy what was read at once; only when the phone refuses, show it with «انسخ»
        if (await U.copy(words)) { if (!closed) api.close(); return U.toast(L('اتنسخ ✓','Copied ✓','نُسخ ✓')); }
        if (closed) return;
        text.value=words;
        text.hidden=false;
        status.textContent=L('راجع الكلام قبل النسخ، ممكن حرف يتقري غلط.','Check the text for recognition errors before copying.','راجع النص قبل النسخ، فقد يخطئ التعرّف على الحروف.');
        copy.hidden=false;
        copy.onclick=async()=>{
          if (!text.value.trim()) return text.focus();
          if (await U.copy(text.value.trim())) { api.close(); U.toast(L('اتنسخ ✓','Copied ✓','نُسخ ✓')); }
          else { text.focus(); text.select(); }
        };
      }
    });
    api.onClose=()=>{ closed=true; };
  };
  const copyScan = (n,el) => V.copyScan(n.crop || el.querySelector('[data-preview] img')?.src, V.ocrLang(n.b));

  // A second submit can arrive while the first write is awaiting confirmation.
  // The first successful save in this group shows the bonus once, even after a retry.
  const replyPops = new Map();
  V.openNote = (nid, opts = {}) => {
    const inPriv = () => S.priv && S.priv.notes && S.priv.notes[nid];
    const isMy = opts.my || (!S.notes.has(nid) && !inPriv() && S.myNotes && S.myNotes.has(nid));
    const isPriv = !isMy && (opts.priv || (!S.notes.has(nid) && inPriv()));
    const get = () =>
      isMy
        ? S.myNotes.get(nid) ? Object.assign({ by: S.me }, S.myNotes.get(nid), { id: nid, priv: true, my: true }) : null
        : isPriv
          ? inPriv() ? Object.assign({ id: nid, by: S.me, priv: true }, S.priv.notes[nid]) : null
          : S.notes.get(nid);
    const n0 = get();
    if (!n0) return U.toast(L('الملاحظة دي اتمسحت', 'That note was deleted', 'تم حذف هذه الملاحظة'), 'warn');
    const book = D.book(n0.b);
    // how to move a pinned note is said in the book, by the mark itself (reader.js `moveTip`), not here (notes-o-1)
    const fade = (el) => {
      const l = el.querySelector('#nt-replies');
      if (!l) return;
      l.toggleAttribute('data-rt-fade', l.scrollTop > 2);
      // more replies below the list's foot: a soft bottom edge too (r3), so a cut card reads as "more". Only real
      // content counts: the list's own bottom room (its padding) left below no longer fades the last reply, which
      // showed whole but dissolved into the reply box's fade (notes-r6-7)
      const room = parseFloat(getComputedStyle(l).paddingBottom) || 0;
      l.toggleAttribute('data-rt-more', l.scrollTop + l.clientHeight < l.scrollHeight - room - 0.5);
    };
    const body = (n) => {
      if (!n) return V.empty(L('الملاحظة دي اتمسحت', 'This note was deleted', 'تم حذف هذه الملاحظة'), '');
      const mine = n.by === S.me && !n.from;
      const rs = replies(n);
      const arch = archOf(n);
      // the page is said once: by «افتح ص N» when that button shows (a book of the circle or mine), else here
      // notes67 reader r1: opened over its own book in the reader, the page shows under the name too (after the kind
      // pill), as the reader panel's cards have it; the button there says «ورّيني مكانها» without it
      const inReader = !!(book && A.R && A.R.isOpen && A.R.isOpen() && A.R.bookId() === n.b);
      const where = n.page && n.kind !== 'take' && (!book || inReader) ? `${L('ص', 'p.')} ${A.Selection.label(n)}` : n.loc ? `${L('مكان', 'Loc.', 'موضع')} ${esc(L.num(String(n.loc)))}` : '';
      const canCopy = n.rect?.quote || (n.rect?.w && (n.crop || (n.priv && n.rect.preview)));
      const more = `          ${V.toggleStar && D.canWrite() ? `<button class="nt-q nt-star${V.isStar(n.id) ? ' on' : ''}" data-star aria-pressed="${V.isStar(n.id)}">${icon('star')}<span>${V.isStar(n.id) ? L('في المفضلة', 'Favourite', 'في المفضلة') : L('المفضلة', 'Favourite', 'المفضلة')}</span></button>` : ''}
          ${(n.text || n.crop) && n.kind !== 'q' && V.storySheet ? `<button class="nt-q" data-story>${icon('share')}<span>${L('شارك كصورة', 'Share as picture', 'شارك كصورة')}</span></button>` : ''}
          ${mine && book && n.rect?.w && D.canWrite() ? `<button class="nt-q" data-adjust>${icon('hl')}<span>${L('عدّل التحديد','Adjust highlight','عدّل التحديد')}</span></button>` : ''}
          ${canCopy ? `<button class="nt-q" data-excerpt>${icon('copy')}<span>${L('انسخ النص','Copy text','نسخ النص')}</span></button>` : ''}
          ${n.text ? `<button class="nt-q" data-copy>${icon('copy')}<span>${canCopy ? L('انسخ التعليق','Copy comment','انسخ التعليق') : L('انسخ', 'Copy', 'انسخ')}</span></button>` : ''}
          ${A.Asks && A.Asks.canAskPin(n) && !V.pinOf(n.id) ? `<button class="nt-q" data-pinask>${icon('tack')}<span>${/* B12-2: an «اطلب …» like the other requests */ L('اطلب تثبيتها', 'Ask to pin it', 'اطلب تثبيتها')}</span></button>` : ''}
          ${!n.priv && V.canPin() ? `<button class="nt-q${V.pinOf(n.id) ? ' on' : ''}" data-pin>${icon('tack')}<span>${V.pinOf(n.id) ? L('متثبّتة', 'Pinned', 'مثبّتة') : L('ثبّت', 'Pin', 'ثبّت')}</span></button>` : ''}
          ${!n.priv && n.by !== S.me && D.canWrite() ? `<button class="nt-q" data-report>${icon('flag')}<span>${L('بلّغ', 'Report', 'أبلغ')}</span></button>` : ''}
          ${mine && !n.my && D.canWrite() ? `<button class="nt-q" data-editnote>${icon('edit')}<span>${n.rect?.w ? L('عدّل التعليق','Edit comment','عدّل التعليق') : L('عدّل', 'Edit')}</span></button>` : ''}
          ${mine && !n.my && D.canWrite() ? `<button class="nt-q danger" data-del>${icon('trash')}<span>${L('امسح', 'Delete', 'احذف')}</span></button>` : ''}
          ${n.my && D.canWrite() ? `<button class="nt-q" data-editmy>${icon('edit')}<span>${L('عدّل', 'Edit')}</span></button><button class="nt-q danger" data-delmy>${icon('trash')}<span>${L('امسح', 'Delete', 'احذف')}</span></button>` : ''}
          ${!mine && !n.my && n.rect && S.priv && S.priv.moved && S.priv.moved[n.id] ? `<button class="nt-q" data-unmove>${icon('refresh')}<span>${L('رجّعها مكانها', 'Put it back', 'أعدها إلى مكانها')}</span></button>` : ''}
          ${!mine && !n.my && n.rect && D.canWrite() ? `<button class="nt-q" data-hideme>${icon('eyeoff')}<span>${L('اخفيها عندي', 'Hide for me', 'أخفها عندي')}</span></button>` : ''}`;
      // notes67 sheets r4: the note is the sheet's one main card (head, picture, words), tinted with its kind
      return `<div class="nt">
        <div class="nt-card" data-k="${esc(n.kind || 'note')}"><div class="nt-head">${D.authorAvatar(n, 'md')}<div>${V.ncTop(`<b>${esc(D.authorName(n))}</b>`, n.at, V.editedTag(n))}<small><span class="kind k-${esc(n.kind)}">${V.kindLabel(n.kind)}</span>${where ? `<span class="nc-pg">${where}</span>` : ''}</small></div>${n.priv && !n.my ? `<span class="kind">${icon('lock')}${L('خاصة', 'Private')}</span>` : ''}${n.my ? `<span class="kind">${icon('lock')}${n.via === 'kindle' ? 'Kindle' : n.via === 'hand' ? L('خاصة', 'Private') : L('مستورَدة', 'Imported', 'مستورَدة')}</span>` : ''}</div>
        ${n.crop ? `<figure class="nt-crop" style="--c:${U.col(n.color)}"><img src="${esc(n.crop)}" alt=""></figure>` : A.Selection.preview(n,'sel-private')}
        ${n.text ? `<p class="nt-text${n.text.length <= 160 ? ' short' : ''}${n.crop ? '' : ' striped'}" data-k="${esc(n.kind || 'note')}" dir="auto">${esc(n.text)}</p>` : ''}</div>
        <div class="nt-acts">
          <div class="nt-main">
          ${!n.priv && V.rxPill ? V.rxPill('note', n.id) : ''}
          ${!n.priv && D.canWrite() ? `<button class="pill nt-reply" data-replyto aria-label="${rs.length ? L.count(rs.length, 'reply') : L('ردّ', 'Reply', 'ردّ')}">${icon('chat')}<span>${rs.length ? L.num(rs.length) : L('ردّ', 'Reply', 'ردّ')}</span></button>` : ''}
          ${book && n.page ? (() => {
            // the reader open on the note's own page: the button shows where the note is (its mark flashes); the pin,
            // as on the note card's page button (notes-r5-2)
            const inBook = A.R.isOpen() && A.R.bookId() === n.b, here = inBook && (A.R.current() || {}).page === n.page;
            return `<button class="pill nt-page${here ? ' here' : ''}" data-gopage>${icon('pin')}<span>${here ? L('ورّيني مكانها', 'Show me where', 'أرني مكانها') : inBook ? L(`روح لصفحة ${L.num(n.page)}`, `Go to p. ${n.page}`, `انتقل إلى ص ${L.num(n.page)}`) : L(`افتح ص ${A.Selection.label(n)}`, `Open p. ${A.Selection.label(n)}`, `افتح ص ${A.Selection.label(n)}`)}</span></button>`;
          })() : ''}
          </div>
          ${more.trim() ? `<div class="nt-more">${more}</div>` : ''}
        </div>
        ${arch.length ? `<div class="replies arch"><p class="arch-h">${icon('lock')}<span>${L('ردود اتحفظت معاها (ليك بس)', 'Replies kept with it (only you)', 'ردود حُفظت معها (لك وحدك)')}</span></p>${arch.map((r) => `<div class="rep">${D.authorAvatar({ from: r.n || '؟' }, 'sm')}<div class="rep-b"><b>${esc(r.n || '')}</b><small>${L.ago(r.at)}</small><p dir="auto">${esc(r.t || '')}</p></div></div>`).join('')}</div>` : ''}
        ${!n.priv ? `<div class="replies" id="nt-replies" data-keep-scroll="top">${rs.length ? rs.map((r) => `<div class="rep${opts.rep && r.id === opts.rep ? ' lit' : ''}" data-rid="${esc(r.id)}">${D.avatar(r.by, 'sm')}<div class="rep-b"><div class="rep-h"><b>${esc(D.name(r.by))}</b><small>${L.ago(r.at)} ${V.editedTag(r)}</small>${r.by === S.me ? `<span class="rep-acts"><button class="ib sm" data-editrep="${esc(r.id)}" aria-label="${L('عدّل', 'Edit')}">${icon('edit')}</button><button class="ib sm del" data-delrep="${esc(r.id)}" aria-label="${L('امسح', 'Delete', 'احذف')}">${icon('trash')}</button></span>` : ''}</div><p dir="auto">${esc(r.text)}</p>${V.rxPill ? V.rxPill('rep', `${n.id}|${r.id}`, { cls: 'sm' }) : ''}</div></div>`).join('') : `<p class="muted sm">${L('لسه مفيش ردود', 'No replies yet', 'لا ردود بعد')}</p>`}</div>
        ${D.canWrite() ? `<form class="composer" data-reply><textarea id="nt-reply-${esc(n.id)}" rows="1" dir="auto" maxlength="${U.MAX.reply}" placeholder="${L('اكتب ردك…', 'Write a reply…')}"></textarea><button class="btn icon-only" aria-label="${L('ابعت', 'Send', 'أرسل')}">${icon('send', 'flip-rtl')}</button></form>` : ''}` : ''}
      </div>`;
    };
    V.sheet({
      title: `${icon(book ? 'book' : V.kindIcon(n0.kind))} ${book ? esc(book.title) : n0.xt ? esc(n0.xt) : ''}`,
      html: body(n0),
      onData: (el) => {
        V.patch(el, body(get()));
        A.Selection.previews(el);
        fade(el);
      },
      onMount: (el, api) => {
        A.Selection.previews(el);
        // the replies open at their top (or at the reply the inbox row was about); a soft edge only once they scroll
        const list = el.querySelector('#nt-replies');
        if (list) {
          list.scrollTop = 0;
          list.addEventListener('scroll', () => fade(el), { passive: true });
          if (window.ResizeObserver) new ResizeObserver(() => fade(el)).observe(list);
          const r = opts.rep && list.querySelector(`.rep[data-rid="${CSS.escape(opts.rep)}"]`);
          if (r)
            requestAnimationFrame(() => {
              list.scrollTop = Math.max(0, r.offsetTop - list.offsetTop - 8);
              fade(el);
            });
          requestAnimationFrame(() => fade(el));
        }
        el.addEventListener('click', async (e) => {
          const n = get();
          if (!n) return;
          // Decide what was tapped before anything is saved: saving redraws this sheet, and the redraw can turn
          // the tapped button into a different one.
          const q = (sel) => e.target.closest(sel);
          if (q('[data-del]') && !n.my && !n.from && n.by===S.me && D.canWrite()) {
            if (await V.deleteNote(n)) api.close();
            return;
          }
          if (q('[data-excerpt]') && !n.rect?.quote) return copyScan(n,el);
          if (q('[data-report]')) return V.report('notes', nid);
          if (q('[data-story]')) return V.storySheet(n);
          if (q('[data-replyto]')) {
            const ta = el.querySelector('[data-reply] textarea');
            if (ta) {
              ta.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
              ta.focus({ preventScroll: true });
            }
            return;
          }
          if (q('[data-adjust]') && n.by === S.me && !n.from) {
            api.close();
            return A.R.selectText(n);
          }
          if (q('[data-copy]') || q('[data-excerpt]')) {
            const ok = await U.copy(q('[data-excerpt]') ? n.rect.quote : n.text || '');
            return U.toast(ok ? L('اتنسخ ✓', 'Copied ✓', 'نُسخ ✓') : L('مقدرتش أنسخ', "Couldn't copy", 'تعذّر النسخ'), ok ? '' : 'warn');
          }
          if (q('[data-pin]')) return V.pinMenu(n);
          if (q('[data-pinask]')) return A.Asks.sheet('pin', { nid: n.id }); // asks.js
          if (q('[data-star]')) return V.toggleStar(n.id);
          if (q('[data-editmy]')) return editMine(n);
          if (q('[data-delmy]')) {
            if (!(await V.confirm(L('هتمسح الملاحظة دي من دفترك.', 'This deletes the note from your notebook.', 'ستحذف هذه الملاحظة من دفترك.'), L('امسح', 'Delete', 'احذف'), true))) return;
            api.close();
            await D.del(D.myNotePath(n.id));
            A.Selection.dropPreview(n); // a picture of it kept on this phone
            return U.toast(L('اتمسحت', 'Deleted', 'حُذفت'));
          }
          const hit = { like: q('[data-like]'), gopage: q('[data-gopage]'), unmove: q('[data-unmove]'), hideme: q('[data-hideme]'), editnote: q('[data-editnote]'), editrep: q('[data-editrep]'), delrep: q('[data-delrep]') };
          if (hit.like) return V.like(n.id);
          if (hit.gopage) {
            api.close();
            opts.onPage?.();
            visitNote(n);
            return;
          }
          if (hit.unmove) {
            await D.privUpdate((cur) => {
              const m = Object.assign({}, cur.moved);
              delete m[n.id];
              return Object.assign(cur, { moved: m });
            });
            return U.toast(L('رجعت مكانها ✓', 'Back in place ✓', 'عادت إلى مكانها ✓'));
          }
          if (hit.hideme) {
            api.close();
            await D.privUpdate((cur) => Object.assign(cur, { hidden: Object.assign({}, cur.hidden, { [n.id]: U.nowIso() }) }));
            return U.toast(L('اتخبّت عندك بس. ترجّعها من ⋯ في القارئ.', 'Hidden on your screen only. Bring it back from ⋯ in the reader.', 'تم إخفاؤها عندك فقط. يمكنك إعادتها من ⋯ في القارئ.'));
          }
          if (hit.editnote) {
            api.close();
            return V.editNote(n);
          }
          if (hit.editrep) {
            const rid = hit.editrep.dataset.editrep;
            const r = (n.replies || {})[rid];
            if (r && r.by === S.me)
              V.editText({
                title: L('عدّل ردك', 'Edit your reply'),
                value: r.text,
                max: U.MAX.reply,
                onSave: (text) => D.update(`notes/${n.id}`, { replies: { [rid]: { by: S.me, text, at: r.at, edited: U.nowIso() } } }),
              });
            return;
          }
          if (hit.delrep) {
            const rid = hit.delrep.dataset.delrep;
            if (!(await V.confirm(L('هتمسح الرد ده.', 'This deletes your reply.', 'ستحذف هذا الرد.'), L('امسح', 'Delete', 'احذف'), true))) return;
            await D.update(`notes/${n.id}`, { replies: { [rid]: { by: S.me, text: '', at: U.nowIso() } } });
            U.toast(L('اتمسح', 'Deleted', 'حُذف'));
          }
        });
        let failedReply;
        el.addEventListener('submit', async (e) => {
          if (!e.target.closest('[data-reply]')) return;
          e.preventDefault();
          const n = get();
          const ta = e.target.querySelector('textarea');
          const text = ta.value.trim();
          if (!text || !n) return;
          ta.value = '';
          if (V.growTa) V.growTa(ta);
          ta.dataset.fresh = '1';
          setTimeout(() => delete ta.dataset.fresh, 400);
          const retry = failedReply?.text === text ? failedReply : null;
          failedReply = null;
          const rid = retry?.id || D.newId();
          const at = retry?.at || U.nowIso(), day = U.isoKey(at);
          const key = S.me + '|' + G.xcHere() + '|' + day;
          const group = n.by && n.by !== S.me && G.replyTrial(day) &&
            (replyPops.get(key) || (!G.hasReplyCredit(S.me, day) && { pending: 0, shown: false }));
          if (group) {
            group.pending++;
            replyPops.set(key, group);
          }
          try {
            // On a lost reply, the first send might already be there, possibly edited elsewhere.
            if (retry && (await A.P.readIn(`notes/${n.id}`, A.P.homeOf(n.b)))?.replies?.[rid]) {
              return A.P.resync();
            }
            await D.update(`notes/${n.id}`, { replies: { [rid]: { by: S.me, text, at } } });
          } catch (err) {
            failedReply = { id: rid, at, text };
            // not sent: the reply goes back in the box (the sheet may have drawn a new one meanwhile)
            return V.restoreText(el.querySelector('[data-reply] textarea') || ta, text);
          } finally {
            if (group && --group.pending === 0) replyPops.delete(key);
          }
          const first = group && !group.shown && G.of(S.me).here?.fr?.[day] === true;
          if (first) group.shown = true;
          if (A.Use) A.Use.hit('note.reply');
          U.xpPop(G.XP.reply + (first ? G.XP.firstReply : 0), first ? L('أول رد النهارده', 'First reply today', 'أول رد اليوم') : L('رد', 'Reply'));
        });
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.innerWidth > 700 && e.target.matches('[data-reply] textarea')) {
            e.preventDefault();
            e.target.form.requestSubmit();
          }
        });
      },
    });
  };

  /* A compact card for feeds and the notes tab. */
  /* «من غير حرق» (on unless turned off in Settings or the reader's eye): someone else's note on a page I haven't
     got to yet (a takeaway: of a portion I haven't started) stays closed until I get there. */
  V.noSpoil = () => U.store.get('noSpoil', true) !== false;
  V.isSpoiler = (n) => {
    if (!n || !V.noSpoil() || n.by === S.me || D.isPrivate(n.b)) return false;
    let page = n.page;
    if (n.kind === 'take' && n.wid) {
      const book = S.books.get(n.b);
      const w = book && G.wirds(book).find((x) => x.id === n.wid);
      page = w ? w.from : 0;
    }
    return !!page && page > D.reach(n.b);
  };
  /* The line under a note card's name: the kind's pill (an 8px gap after it), the book (where asked), then the page.
     Facts are kept apart by space, never «•»: it reads as an Arabic zero, so «ص ٤ • …» looked like «ص ٠٤» (climb 53
     N5). The time is not here: «ص ٤ من ٤ أيام» read as "page 4 of 4 days", so it sits on the name's line (c53-N10). */
  V.ncMeta = (n, book, where) => {
    const bk = book ? `<span dir="auto" class="nc-bk">${esc(book.title)}</span>` : '';
    return `<span class="nc-k gap">${V.kindLabel(n.kind)}</span>${bk}${bk && where ? ' ' : ''}${where ? `<span class="nc-pg">${where}</span>` : ''}`;
  };
  /* The name's line of every note head (a card, the news, a note's sheet): the name, then the time (and «معدّلة»)
     at the far end, small and muted (c53-N10) */
  V.ncTop = (name, at, edited) => `<span class="nc-top">${name}<small class="nc-ago">${L.ago(at)}${edited ? ` ${edited}` : ''}</small></span>`;
  V.lockedCard = (n, opts = {}) => {
    const book = D.book(n.b);
    // a takeaway has no page of its own: it opens at the start of its portion (as V.isSpoiler reads it)
    const w = !n.page && n.wid && S.books.get(n.b) ? G.wirds(S.books.get(n.b)).find((x) => x.id === n.wid) : null;
    const page = n.page || (w && w.from) || 0;
    const wait = page
      ? L(`مستنياك لما توصل ص ${L.num(page)} — من غير حرق 👀`, `Waiting for you at p. ${page} — no spoilers 👀`, `بانتظارك حين تصل ص ${L.num(page)} — بلا حرق 👀`)
      : L('مستنياك لما توصل للورد ده — من غير حرق 👀', 'Waiting for you to reach this portion — no spoilers 👀', 'بانتظارك حين تصل إلى هذا الورد — بلا حرق 👀');
    const where = page ? (w ? L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`) : `${L('ص', 'p.')} ${L.num(page)}`) : '';
    const head = opts.meta === 'news'
      ? V.newsHead({ by: n.by, line: `<span class="nc-k">${V.kindLabel(n.kind)}</span>${where ? ` <span>${where}</span>` : ''}`, at: n.at, book: opts.showBook && book })
      : `<header>${D.avatar(n.by, 'sm')}<div class="nc-who">${V.ncTop(`<b>${esc(D.name(n.by))}</b>`, n.at)}<small>${V.ncMeta(n, opts.showBook && book, page ? (w ? L(`الورد ${L.num(w.n)}`, `Portion ${w.n}`) : `${L('ص', 'p.')} ${L.num(page)}`) : '')}</small></div></header>`;
    return `<article class="ncard locked k-${esc(n.kind)}">
      ${head}
      <p class="nc-lock">${icon('lock')}<span>${wait}</span></p>
    </article>`;
  };
  /* Pinned on top of the circle's news by the owner or an admin, for a day, three, a week or until taken off:
     meta/circle.pins = [{ nid, until ('' = until taken off), by, at }], three at most. */
  V.canPin = () => !!((S.isOwner || S.canEdit) && D.canWrite());
  const pinsNow = () => {
    const now = U.nowIso();
    return ((S.circle && S.circle.pins) || []).filter((p) => p && p.nid && (!p.until || p.until > now) && S.notes.has(p.nid) && S.books.has(S.notes.get(p.nid).b));
  };
  V.pinOf = (nid) => pinsNow().find((p) => p.nid === nid) || null;
  V.pinnedIds = () => new Set(pinsNow().map((p) => p.nid));
  const savePins = async (fn) => {
    if (!(await D.whenFresh())) return D.notFreshToast(), false;
    const c = S.circle || {};
    const pins = fn(pinsNow()).slice(-3);
    await D.set('meta/circle', Object.assign({}, V.clean(c), { pins })).catch((e) => D.notSaved(e));
  };
  V.pinMenu = (n) => {
    if (!V.canPin()) return;
    const cur = V.pinOf(n.id);
    const pin = (days) => () =>
      savePins((ps) => [...ps.filter((p) => p.nid !== n.id), { nid: n.id, until: days ? new Date(Date.now() + days * 864e5).toISOString() : '', by: S.me, at: U.nowIso() }]).then((ok) => ok !== false && U.toast(`📌 ${L('اتثبّتت فوق الأخبار', 'Pinned on top of the news', 'ثُبّتت أعلى الأخبار')}`));
    const items = [
      { ic: 'tack', t: L('يوم', 'A day', 'يوم'), fn: pin(1) },
      { ic: 'tack', t: L('٣ أيام', '3 days', '٣ أيام'), fn: pin(3) },
      { ic: 'tack', t: L('أسبوع', 'A week', 'أسبوع'), fn: pin(7) },
      { ic: 'tack', t: L('لحد ما أشيلها', 'Until I take it off', 'حتى أزيلها'), fn: pin(0) },
    ];
    if (cur) items.push({ ic: 'close', t: L('شيل التثبيت', 'Unpin', 'ألغِ التثبيت'), danger: true, fn: () => savePins((ps) => ps.filter((p) => p.nid !== n.id)).then((ok) => ok !== false && U.toast(L('اتشال التثبيت', 'Unpinned', 'أُلغي التثبيت'))) });
    // the title asks one thing; while pinned it says till when (the durations below change it)
    V.menu(items, cur ? (cur.until ? L(`متثبّتة لحد ${L.day(cur.until.slice(0, 10))}`, `Pinned until ${L.day(cur.until.slice(0, 10))}`, `مثبّتة حتى ${L.day(cur.until.slice(0, 10))}`) : L('متثبّتة لحد ما تتشال', 'Pinned until taken off', 'مثبّتة حتى تُزال')) : L('ثبّتها فوق الأخبار قد إيه؟', 'Pin on top of the news for how long?', 'ثبّتها أعلى الأخبار لأي مدة؟'));
  };
  /* The pinned notes, on top of the news. */
  V.pinnedBlock = (visible) => {
    const ps = pinsNow().filter((p) => !visible || visible.has(p.nid));
    if (!ps.length) return '';
    // «متثبّت» sits in each card's top corner (V.noteCard opts.pinned), not on a row of its own (climb 52)
    return `<section class="pinned" aria-label="${L('متثبّت', 'Pinned', 'مثبّت')}">${ps
      .slice()
      .reverse()
      .map((p) => V.noteCard(S.notes.get(p.nid), { showBook: V.newsShowsBook(S.notes.get(p.nid).b), pinned: true, meta: 'news' }))
      .join('')}</section>`;
  };
  // the card's own buttons
  const noteOf = (nid) => S.notes.get(nid) || myNote(nid);
  function visitNote(n) {
    if (!n || !n.page) return;
    const page = A.Selection.first(n);
    if (A.R.isOpen() && A.R.bookId() === n.b) A.R.goTo(page, n.id);
    else A.R.open(n.b, { page, flash: n.id });
  }
  V.actions['note-page'] = (a) => visitNote(noteOf(a.dataset.nid));
  V.actions['note-share'] = (a) => {
    const n = noteOf(a.dataset.nid);
    if (n && V.storySheet) V.storySheet(n);
  };
  V.actions['note-edit'] = (a) => {
    const n = myNote(a.dataset.nid), m = !n && S.myNotes && S.myNotes.get(a.dataset.nid);
    return m ? editMine(m) : V.editNote(n);
  };
  /* One kind filter everywhere (book notes tab, notebook, news): the same names (V.kindLabel, singular), the same
     order, a dot of the kind's colour, a count on each; «الكل» counts the same list, and a kind with nothing in it
     is left out (unless it is the one chosen), so the counts always add up. o = { list, cur, act, attr, all,
     kindOf, extra: [[value, label, count]] (news-only rows after the kinds), cls, b }. */
  V.NOTE_KINDS = ['hl', 'quote', 'note', 'q', 'take'];
  V.kindOf = (n) => (n && V.NOTE_KINDS.includes(n.kind) ? n.kind : 'note');
  V.kindChips = (o) => {
    const kindOf = o.kindOf || V.kindOf;
    const kc = {};
    for (const n of o.list) {
      const k = kindOf(n);
      if (k) kc[k] = (kc[k] || 0) + 1;
    }
    const all = o.all == null ? '' : o.all;
    const b = o.b ? ` data-b="${esc(o.b)}"` : '';
    const chip = (v, t, n) => `<button type="button" class="chip kf${o.cur === v ? ' on' : ''}" data-act="${o.act}" ${o.attr}="${esc(v)}"${b} data-kf="${esc(v)}" aria-pressed="${o.cur === v}">${t}${n != null ? `<small>${L.num(n)}</small>` : ''}</button>`;
    const rows = V.NOTE_KINDS.filter((k) => kc[k] || o.cur === k).map((k) => chip(k, V.kindLabel(k), kc[k] || 0));
    const extra = (o.extra || []).filter(([v, , n]) => n || o.cur === v).map(([v, t, n]) => chip(v, t, n));
    if (rows.length + extra.length < 2 && o.cur === all) return '';
    const total = o.total != null ? o.total : o.list.length;
    return `<div class="chips scroll kfs ${o.cls || ''}" role="group" aria-label="${L('النوع', 'Kind')}">${chip(all, L('الكل', 'All'), total)}${rows.join('')}${extra.join('')}</div>`;
  };
  /* One filter look everywhere (owner, round 3: the book's notes tab is the model): a search box (and a button beside
     it, e.g. the pictures' «＋»), the kind chips with their counts (V.kindChips), then the choices that open a menu
     (V.pickPill: «كل الفصول», «بالصفحة», «كل الناس»). Each screen passes only what it has: the book's notes, the
     circle's news, the «الصور» tab. o = {cls, q: V.fbarQ(…), add, chips, pills: [html], subCls} */
  V.filterBar = (o) => {
    const pills = (o.pills || []).filter(Boolean);
    return `<div class="fbar ${o.cls || ''}">${o.q ? `<div class="fbar-top">${o.q}${o.add || ''}</div>` : ''}${o.chips || ''}${pills.length ? `<div class="fbar-sub ${o.subCls || ''}">${pills.join('')}</div>` : ''}</div>`;
  };
  // the bar's search box; typing redraws only the screen's list (each screen listens to its own input). o = {id, cls
  // (the input's own class), wrap (the label's classes), attrs, value, ph, aria}
  V.fbarQ = (o) =>
    `<label class="fbar-q${o.wrap ? ' ' + o.wrap : ''}">${icon('search')}<input${o.id ? ` id="${o.id}"` : ''} class="fbar-in ${o.cls || ''}" type="search" dir="auto" enterkeyhint="search" autocomplete="off"${o.attrs || ''} value="${esc(o.value || '')}" placeholder="${o.ph}" aria-label="${o.aria || o.ph}"></label>`;
  // News and the notebook share a leading search button and a sliding kind row.
  // The input replaces that row until dismissed. Keep the query on Enter or blur.
  V.searchRow = ({ id, value, ph, open, clear, chips, before = '', cls = '' }) => {
    const q = value.trim();
    const label = esc(q ? `${ph}: ${q}` : ph);
    const button = `<button type="button" class="nb-r nb-q${q ? ' on' : ''}" data-act="${id}-open" aria-controls="${id}" aria-label="${label}" title="${label}" aria-expanded="${open}">${icon('search')}${q ? '<i class="nb-dot" aria-hidden="true"></i>' : ''}</button>`;
    const active = q && !open ? `<button type="button" class="nb-term" data-act="${clear}" aria-label="${esc(L('امسح البحث', 'Clear search', 'امسح البحث') + ' ' + q)}"><bdi>${esc(q)}</bdi>${icon('close')}</button>` : '';
    const box = `<div class="nq-box" data-key="search-box"${open ? '' : ' hidden'}>${V.fbarQ({ id, value, ph })}<button type="button" class="nq-x" data-act="${clear}" aria-label="${L('امسح البحث واقفله', 'Clear and close the search', 'امسح البحث وأغلقه')}">${icon('close')}</button></div>`;
    return `<div class="fbar news-bar nb1 ${cls}${open ? ' q-open' : ''}">${button}${active}${before}${chips}${box}</div>`;
  };
  V.bindSearchRow = (id, toggle, clear) => {
    V.actions[id + '-open'] = () => {
      toggle(true);
      // iOS needs focus inside the tap gesture.
      const el = document.getElementById(id);
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    };
    document.addEventListener('keydown', (e) => {
      if (e.target.id !== id || e.isComposing) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        e.target.blur();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        clear();
      }
    });
    document.addEventListener('focusout', (e) => {
      if (e.target.id !== id && !e.target.closest?.('.nq-box')?.querySelector('#' + id)) return;
      setTimeout(() => {
        const box = document.getElementById(id)?.closest('.nq-box');
        if (box && !box.hidden && !box.contains(document.activeElement)) toggle(false);
      }, 0);
    });
  };
  document.addEventListener('pointerdown', (e) => {
    if (e.target.closest?.('.news-bar .nq-x')) e.preventDefault();
  });
  // a choice that opens a menu: the same neutral edged pill with a ⌄ (never the chips' blue «on»); `set` darkens it
  // while it narrows the list. o = {act, attrs, cls, ic (html), t (html), set}
  V.pickPill = (o) =>
    `<button type="button" class="pill ghost fbar-pick ${o.cls || ''}${o.set ? ' set' : ''}" data-act="${o.act}"${o.attrs || ''} aria-haspopup="menu">${o.ic || ''}<span dir="auto">${o.t}</span>${icon('down')}</button>`;
  // One sliding row for the notebook, book notes and news. Measure the actual chips:
  // touch padding can make a row scroll a few pixels even when no label is hidden.
  function syncKinds(row) {
    if (!row) return;
    const update = row._syncKinds || (() => {
      const r = row.getBoundingClientRect(), rtl = getComputedStyle(row).direction === 'rtl';
      const a = row.firstElementChild?.getBoundingClientRect(), b = row.lastElementChild?.getBoundingClientRect();
      row.classList.toggle('peek-s', !!a && (rtl ? a.right > r.right + 2 : a.left < r.left - 2));
      row.classList.toggle('peek-e', !!b && (rtl ? b.left < r.left - 2 : b.right > r.right + 2));
    });
    if (!row._syncKinds) {
      row._syncKinds = update;
      row.addEventListener('scroll', update, { passive: true });
      if (window.ResizeObserver) new ResizeObserver(update).observe(row);
    }
    const selected = row.querySelector('.on');
    if (selected && row._selectedKind !== selected.dataset.kf) {
      row._selectedKind = selected.dataset.kf;
      const r = row.getBoundingClientRect(), c = selected.getBoundingClientRect();
      if (c.left < r.left + 12 || c.right > r.right - 12) row.scrollLeft += (c.left + c.right - r.left - r.right) / 2;
    }
    update();
  }
  (V.after = V.after || []).push((scr) => scr?.querySelectorAll('.fbar > .kfs').forEach(syncKinds));
  // Replacing just the chips keeps the search box and keyboard in place.
  V.fbarChips = (bar, html) => {
    if (!bar) return;
    const old = bar.querySelector(':scope > .kfs');
    if (old) old.outerHTML = html;
    else if (html) {
      const top = bar.querySelector(':scope > .fbar-top');
      if (top) top.insertAdjacentHTML('afterend', html);
      else bar.querySelector(':scope > .nq-box').insertAdjacentHTML('beforebegin', html);
    }
    syncKinds(bar.querySelector(':scope > .kfs'));
  };
  /* The circle's news and recap only (climb 52; opts.meta === 'news'): the name with the time beside it, under it
     the kind's pill and the page, then the book's cover (16×22, its title for screen readers and on hover) only when
     the news holds more than one book (V.newsShowsBook). Elsewhere (the book's notes, the notebook) the card keeps
     its one meta line. */
  V.newsShowsBook = (bid) => {
    const b = bid && D.book(bid);
    if (!b) return false;
    const reading = [...S.books.values()].filter((x) => (x.status || 'reading') === 'reading').length;
    return reading > 1 || (b.status || 'reading') !== 'reading';
  };
  /* n68 أفكار ٢٩: a book's short title, for one line beside other facts: the part before a «:» / «؛» / « — » / « - »
     / «(» (a subtitle), when something is left before it; the line's CSS ellipsizes the rest */
  V.shortTitle = (t) => {
    const s = String(t || '').trim();
    const head = s.split(/\s*[:：؛—–]\s*|\s+-\s+|\s*[(（]/)[0].trim();
    return head.length >= 2 ? head : s;
  };
  // notes64 A3: `tap` = the cover opens the book's page (a card that isn't itself a book link; never inside a button).
  // n68 أفكار ٢٩: the cover carries the book's short title beside it (`.nc-bkt`, ellipsized), on the line it sits in, so
  // a member reading several books sees which one a card is from; the full title stays its label and tooltip
  V.newsCover = (book, tap) => {
    if (!book) return '';
    const inner = `${V.cover(book, 'xs')}<span class="nc-bkt" dir="auto" aria-hidden="true">${esc(V.shortTitle(book.title))}</span>`;
    return tap
      ? `<button type="button" class="nc-cv go nc-bkn" data-go="book-${esc(book.id)}" aria-label="${esc(book.title)}" title="${esc(book.title)}">${inner}</button>`
      : `<span class="nc-cv nc-bkn" role="img" aria-label="${esc(book.title)}" title="${esc(book.title)}">${inner}</span>`;
  };
  // with `tap`, the face opens the profile as the name does, and the cover the book
  V.newsHead = (o) => `<header>${o.tap ? D.avatar(o.by, 'sm').replace(/^<span /, `<span data-act="member" data-uid="${esc(o.by)}" `) : D.avatar(o.by, 'sm')}<div class="nc-who nw">${V.ncTop(`<b${o.tap ? ` data-act="member" data-uid="${esc(o.by)}"` : ''}>${o.name || esc(D.name(o.by))}</b>`, o.at, o.edited)}${o.line || o.book ? `<small class="nc-l2">${o.line || ''}${V.newsCover(o.book, o.tap)}</small>` : ''}</div>${o.pin ? `<span class="nc-pinl">${icon('tack')}${L('متثبّت', 'Pinned', 'مثبّت')}</span>` : ''}</header>`;
  /* My own book's page (notes73 r4): the same card with nobody else on it, so no name (unless a backup brought someone
     else's note), no reactions, no replies. A tap opens the page (`my-note`), so it has no pin. */
  // `lock`: the same card among the circle's notes (a circle book): my name on it, and «ليا بس»
  const aloneCard = (n, lock, book) => {
    const words = V.markedWords ? V.markedWords(n) : '';
    const text = String(n.text || '');
    const at = n.pic && n.pic.label ? `<bdi>${esc(String(n.pic.label))}</bdi>`
      : n.kind !== 'take' && (n.page || n.kpage) ? `${L('ص', 'p.')} ${n.page ? A.Selection.label(n) : L.num(n.kpage)}`
      : n.loc ? `${L('مكان', 'Loc.', 'موضع')} ${esc(L.num(String(n.loc)))}` : '';
    const meta = `<small>${V.ncMeta(n, null, at)}</small>`;
    const ago = `<small class="nc-ago">${n.at ? L.ago(n.at) : ''} ${V.editedTag(n)}</small>`;
    const only = lock ? `<span class="nc-only">${icon('lock')}${L('ليا بس', 'Only me', 'لي وحدي')}</span>` : '';
    const head = n.from || lock
      ? `<header>${D.authorAvatar(n, 'sm')}<div class="nc-who">${V.ncTop(`<b>${esc(D.authorName(n))}</b>`, n.at, V.editedTag(n))}<span class="nc-l2">${meta}${only}${book ? V.newsCover(book) : ''}</span></div></header>`
      : `<header><div class="nc-who"><span class="nc-top">${meta}${ago}</span></div></header>`;
    const hl = (t) => (n.kind === 'hl' ? `<span class="nc-hlw">${t}</span>` : t);
    const cut = (t) => esc(t.length > 420 ? t.slice(0, 400).replace(/\s+\S*$/, '') + '…' : t);
    const share = (text || n.crop) && n.kind !== 'q' && V.storySheet;
    const acts = `${share ? `<button class="pill ghost icon" data-act="qn-share" data-nid="${esc(n.id)}" aria-label="${L('شارك كصورة', 'Share as picture', 'شارك كصورة')}" title="${L('شارك كصورة', 'Share as picture', 'شارك كصورة')}">${icon('share')}</button>` : ''}${D.canWrite() ? `<button class="pill ghost icon" data-act="${n.src === 'm' && n.via !== 'hand' ? 'open-note' : 'note-edit'}" data-nid="${esc(n.id)}" aria-label="${L('عدّل', 'Edit')}" title="${L('عدّل', 'Edit')}">${icon('edit')}</button>` : ''}`;
    return `<article class="ncard alone k-${esc(V.kindOf(n))}" data-key="mn-${esc(n.id)}" data-act="my-note" data-nid="${esc(n.id)}" role="button" tabindex="0">
      ${head}
      ${n.crop ? `<span class="nc-crop" style="--c:${U.col(n.color)}"><img src="${esc(n.crop)}" alt="${esc(L('الجزء المظلّل', 'Highlighted passage'))}" loading="lazy"></span>` : ''}
      ${words && !n.crop ? `<p class="nc-text${n.kind === 'quote' ? ' quote' : ''}" dir="auto">${hl(cut(words))}</p>` : ''}
      ${text ? `<p class="nc-text${n.kind === 'quote' && !words ? ' quote' : ''}" dir="auto">${words ? cut(text) : hl(cut(text))}</p>${text.length > 420 ? `<button class="lnk nc-more" data-act="open-note" data-nid="${esc(n.id)}">${L('اقرا الباقي', 'Read more', 'اقرأ البقية')}</button>` : ''}` : ''}
      ${!words && !text && !n.crop ? A.Selection.preview(n, 'qn-crop') : ''}
      ${acts ? `<footer class="nc-acts"><span class="nc-gap"></span><span class="nc-end">${acts}</span></footer>` : ''}
    </article>`;
  };
  // the page in the book; the note's own sheet when there is no page to open here (a paper book, a file elsewhere)
  V.actions['my-note'] = (a) => {
    const n = V.noteById(a.dataset.nid);
    if (!n) return U.toast(L('الملاحظة دي اتمسحت', 'That note was deleted', 'تم حذف هذه الملاحظة'), 'warn');
    const b = D.book(n.b);
    if (!b || !n.page || n.kind === 'take' || b.paper || (V.myFileAway && V.myFileAway(b))) return V.openNote(n.id);
    visitNote(n);
  };
  V.noteCard = (n, opts = {}) => {
    if (opts.alone) return aloneCard(n, opts.lock, opts.showBook && D.book(n.b));
    if (V.isSpoiler(n)) return V.lockedCard(n, opts);
    const book = D.book(n.b);
    const rc = replies(n).length;
    const isTake = n.kind === 'take';
    const w = book && n.wid ? G.wirds(book).find((x) => x.id === n.wid) : null;
    /* The kind shows twice: a stripe of its colour down the card's side and its label at the start of the line under
       the name. Under the words one row: react and reply, then the page (a pin; its number is in the line under the name), share as picture and edit
       (mine) on the far side; the note's sheet (a tap on the words) has them too, with copy, pin and ⭐. */
    const where = n.page && !isTake ? `${L('ص', 'p.')} ${L.num(n.page)}` : isTake && w ? `${L('الورد', 'Portion')} ${L.num(w.n)}` : '';
    /* circle-r4-3: compact (the weekly recap's «الأحلى»): name, kind, the words and the reactions' count; the whole
       card opens the note's sheet, which holds the actions */
    if (opts.compact) {
      const cut = n.text && n.text.length > 220 ? n.text.slice(0, 200).replace(/\s+\S*$/, '') + '…' : n.text;
      const sum = V.rxSum ? V.rxSum('note', n.id) : '';
      return `<article class="ncard compact k-${esc(n.kind)}" data-act="open-note" data-nid="${esc(n.id)}" role="button" tabindex="0">
      ${V.newsHead({ by: n.by, line: `<span class="nc-k">${V.kindLabel(n.kind)}</span>${where ? ` <span>${where}</span>` : ''}`, at: n.at, book: opts.showBook && book })}
      ${n.crop && !n.text ? `<span class="nc-crop" style="--c:${U.col(n.color)}"><img src="${esc(n.crop)}" alt="${esc(L('الجزء المظلّل', 'Highlighted passage'))}" loading="lazy"></span>` : ''}
      ${cut ? `<p class="nc-text${n.kind === 'quote' ? ' quote' : ''}" dir="auto">${esc(cut)}</p>` : ''}
      ${sum ? `<footer class="nc-sum">${sum}</footer>` : ''}
    </article>`;
    }
    const head = opts.meta === 'news'
      ? V.newsHead({ by: n.by, tap: true, line: `<span class="nc-k">${V.kindLabel(n.kind)}</span>${where ? ` <span>${where}</span>` : ''}`, at: n.at, edited: V.editedTag(n), book: opts.showBook && book, pin: opts.pinned })
      : `<header>${D.avatar(n.by, 'sm')}<div class="nc-who">${V.ncTop(`<b data-act="member" data-uid="${esc(n.by)}">${esc(D.name(n.by))}</b>`, n.at, V.editedTag(n))}<small>${V.ncMeta(n, opts.showBook && book, n.page && !isTake ? `${L('ص', 'p.')} ${L.num(n.page)}` : isTake && w && !opts.noWird ? `${L('الورد', 'Portion')} ${L.num(w.n)}` : '')}</small></div></header>`;
    return `<article class="ncard k-${esc(n.kind)}${isTake ? ' take' : ''}${opts.pinned ? ' is-pinned' : ''}">
      ${head}
      ${n.crop ? `<button class="nc-crop" data-act="open-note" data-nid="${esc(n.id)}" style="--c:${U.col(n.color)}"><img src="${esc(n.crop)}" alt="${esc(L('الجزء المظلّل', 'Highlighted passage'))}" loading="lazy"></button>` : ''}
      ${n.text ? `<p class="nc-text${n.kind === 'quote' ? ' quote' : ''}" dir="auto" data-act="open-note" data-nid="${esc(n.id)}">${/* notes67 UI climb area 2 r4 #5: a highlight's words sit on a soft amber tint, as in the reader */ n.kind === 'hl' ? '<span class="nc-hlw">' : ''}${esc(n.text.length > 420 ? n.text.slice(0, 400).replace(/\s+\S*$/, '') + '…' : n.text)}${n.kind === 'hl' ? '</span>' : ''}</p>${n.text.length > 420 ? `<button class="lnk nc-more" data-act="open-note" data-nid="${esc(n.id)}">${L('اقرا الباقي', 'Read more', 'اقرأ البقية')}</button>` : ''}` : ''}
      <footer class="nc-acts">
        ${V.rxPill ? V.rxPill('note', n.id) : ''}
        <button class="pill nc-reply icon-n" data-act="open-note" data-nid="${esc(n.id)}" aria-label="${rc ? L.count(rc, 'reply') : L('ردّ', 'Reply', 'ردّ')}">${icon('chat')}${rc ? `<span>${L.num(rc)}</span>` : opts.replyWord ? `<span>${L('ردّ', 'Reply', 'ردّ')}</span>` : ''}</button>
        <span class="nc-gap"></span>
        <span class="nc-end">${n.page && book && !isTake ? `<button class="pill ghost icon nc-page" data-act="note-page" data-nid="${esc(n.id)}" aria-label="${L(`روح لمكانها في ص ${L.num(n.page)}`, `Go to it on p. ${n.page}`, `اذهب إلى مكانها في ص ${L.num(n.page)}`)}" title="${L(`مكانها في الكتاب • ص ${L.num(n.page)}`, `Where it is in the book • p. ${n.page}`, `مكانها في الكتاب • ص ${L.num(n.page)}`)}">${icon('pin')}</button>` : ''}${(n.text || n.crop) && n.kind !== 'q' && V.storySheet ? `<button class="pill ghost icon" data-act="note-share" data-nid="${esc(n.id)}" aria-label="${L('شارك كصورة', 'Share as picture', 'شارك كصورة')}" title="${L('شارك كصورة', 'Share as picture', 'شارك كصورة')}">${icon('share')}</button>` : ''}${n.by === S.me && D.canWrite() ? `<button class="pill ghost icon" data-act="note-edit" data-nid="${esc(n.id)}" aria-label="${L('عدّل', 'Edit')}" title="${L('عدّل', 'Edit')}">${icon('edit')}</button>` : ''}</span>
      </footer>
    </article>`;
  };
})();
