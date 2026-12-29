/* Inviting someone: the link plus a picture card (the circle's name, the book we're reading, how many we are)
   that WhatsApp and the like show with the message. Replaces the plain invite sheet in auth.js. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, P } = A;
  const esc = U.esc;
  const icon = U.icon;

  const W = 1080, H = 1080;
  const css = (name, fb) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fb;
  const loadImg = (src) =>
    new Promise((res) => {
      if (!src) return res(null);
      const im = new Image();
      im.crossOrigin = 'anonymous';
      im.onload = () => res(im);
      im.onerror = () => res(null);
      im.src = src;
      setTimeout(() => res(null), 4000);
    });
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function star(ctx, cx, cy, r, fill) {
    ctx.beginPath();
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8 - Math.PI / 2;
      const rr = k % 2 ? r * 0.72 : r;
      ctx.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  /* Lines of at most maxW pixels (words kept whole), at most n lines, the last one with … if cut. */
  function wrap(ctx, text, maxW, n) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width <= maxW || !cur) cur = t;
      else {
        lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    // owner2-week: words go only while the «…» doesn't fit, never the line's only word (a name came out as a lone
    // «…»); a word too long by itself for its line loses letters; no dots, comma or open bracket left before the «…»
    const fits = (t) => ctx.measureText(t + '…').width <= maxW;
    const clip = (t) => {
      const ch = Array.from(t);
      while (ch.length > 1 && !fits(ch.join(''))) ch.pop();
      return ch.join('');
    };
    const ell = (t) => (t.replace(/[\s.…·,،:؛;\-–—(\[«“"']+$/, '') || t) + '…';
    if (lines.length > n) {
      lines.length = n;
      let last = lines[n - 1];
      do last = last.replace(/\s*\S+$/, '');
      while (/\s/.test(last) && !fits(last));
      lines[n - 1] = ell(last || clip(lines[n - 1]));
    }
    for (let i = 0; i < lines.length; i++) if (!/\s/.test(lines[i]) && ctx.measureText(lines[i]).width > maxW) lines[i] = ell(clip(lines[i]));
    return lines;
  }
  /* Shared with story.js (the quote as a story picture). */
  V.cardKit = { roundRect, star, wrap, loadImg };
  /* Share a picture (Android share sheet, or the browser's), else save it. True when it went somewhere. */
  V.sharePicture = async (blob, name, msg, title) => {
    // one picture or several (a long note over a few): all go out together
    const blobs = (Array.isArray(blob) ? blob : [blob]).filter(Boolean);
    // a JPEG (a picture from «المجلس», pics.js) keeps its own type and name; the app's cards stay PNG
    const ext = (/\.(png|jpe?g|webp)$/i.exec(name) || [, 'png'])[1];
    const nameOf = (i) => (blobs.length > 1 ? name.replace(/(\.(png|jpe?g|webp))?$/i, `-${i + 1}.${ext}`) : name);
    if (P.native) {
      const FS = P.plugin('Filesystem');
      const Share = P.plugin('Share');
      if (FS && Share) {
        const uris = [];
        for (let i = 0; i < blobs.length; i++) {
          const b64 = await new Promise((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(String(r.result).split(',')[1]);
            r.onerror = () => rej(r.error);
            r.readAsDataURL(blobs[i]);
          });
          const w = await FS.writeFile({ path: nameOf(i), data: b64, directory: 'CACHE' });
          uris.push(w.uri);
        }
        await Share.share({ title: title || L('نقرأ سوا', 'Read Together'), text: msg, files: uris, dialogTitle: title || L('شارك', 'Share') });
        return true;
      }
    }
    const files = blobs.map((b, i) => new File([b], nameOf(i), { type: b.type || 'image/png' }));
    if (navigator.canShare && navigator.canShare({ files })) {
      await navigator.share({ title: title || L('نقرأ سوا', 'Read Together'), text: msg, files });
      return true;
    }
    if (A.S.downloads) {
      for (let i = 0; i < blobs.length; i++) await A.S.downloads.save({ filename: nameOf(i), data: blobs[i] });
      U.toast(blobs.length > 1 ? L('الصور اتحفظت', 'Pictures saved', 'حُفظت الصور') : L('الصورة اتحفظت', 'Picture saved', 'حُفظت الصورة'));
      return true;
    }
    return false;
  };
  const currentBook = () => {
    const reading = [...S.books.values()].filter((b) => (b.status || 'reading') === 'reading').sort((a, b) => String(b.addedAt).localeCompare(String(a.addedAt)));
    return reading[0] || null;
  };

  /* The card as a PNG blob. With a book (an invite to that book): its cover and title under «تعالى اقراه معانا». */
  V.inviteCard = async (c, forBook) => {
    if (document.fonts && document.fonts.ready) await document.fonts.ready.catch(() => {});
    const book = forBook || currentBook();
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext('2d');
    const rtl = L.isAr();
    const ink = '#1d1a14', ink2 = '#6b6352', gold = '#d9a22b', lapis = '#2440a0', paper = '#f7f1e3';
    // paper with a soft frame
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W * 0.8, H * 0.1, 50, W * 0.8, H * 0.1, W);
    g.addColorStop(0, 'rgba(217,162,43,.28)');
    g.addColorStop(1, 'rgba(217,162,43,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(29,26,20,.12)';
    ctx.lineWidth = 3;
    roundRect(ctx, 36, 36, W - 72, H - 72, 48);
    ctx.stroke();
    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.textAlign = 'center';
    const disp = (px, w = 700) => `${w} ${px}px "Readex Pro", "Amiri", system-ui, sans-serif`;
    // the app's star and name
    // circle-r3-5: the heading block sits ~50px higher so the book's cover can be bigger (below)
    star(ctx, W / 2, 112, 46, gold);
    ctx.fillStyle = ink;
    ctx.font = disp(46);
    ctx.fillText(L('نقرأ سوا', 'Read Together'), W / 2, 206);
    // invitation
    ctx.font = disp(64);
    ctx.fillStyle = ink;
    ctx.fillText(L('تعالى نقرأ سوا!', 'Come read with us!', 'تعالَ نقرأ معًا!'), W / 2, 298);
    ctx.font = disp(52, 600);
    ctx.fillStyle = lapis;
    const nameLines = wrap(ctx, `«${c.name || L('حلقة القراءة', 'Reading Circle')}»`, W - 200, 2);
    nameLines.forEach((ln, i) => ctx.fillText(ln, W / 2, 370 + i * 62));
    // the book we're reading: its cover (or a drawn one), then «بنقرأ دلوقتي» and the title, all above the code pill
    // circle-r3-5: the cover as big as the room above the pill allows (260×370 with a one-line circle name, ~72px in
    // the sheet; it was 180×256, ~50px and nearly blank), with a thin edge
    const y0 = 370 + (nameLines.length - 1) * 62 + 44;
    const ch = Math.min(370, 870 - 90 - y0), cw = Math.round(ch * 0.703), cx = W / 2 - cw / 2;
    if (book) {
      const img = await loadImg(book.cover);
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,.22)';
      ctx.shadowBlur = 30;
      ctx.shadowOffsetY = 12;
      roundRect(ctx, cx, y0, cw, ch, 10);
      if (img) {
        ctx.clip();
        ctx.drawImage(img, cx, y0, cw, ch);
      } else {
        const [bg, fg] = U.spineOf(book.title + (book.author || ''));
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = fg;
        ctx.font = disp(24);
        wrap(ctx, book.title, cw - 28, 4).forEach((ln, i) => ctx.fillText(ln, W / 2, y0 + 60 + i * 32));
      }
      ctx.restore();
      ctx.strokeStyle = 'rgba(29,26,20,.18)';
      ctx.lineWidth = 3;
      roundRect(ctx, cx, y0, cw, ch, 10);
      ctx.stroke();
      ctx.fillStyle = ink2;
      ctx.font = disp(30, 500);
      ctx.fillText(forBook ? L('تعالى اقراه معانا', 'Read it with us', 'تعالَ اقرأه معنا') : L('بنقرأ دلوقتي', 'Reading now', 'نقرأ الآن'), W / 2, y0 + ch + 44);
      ctx.fillStyle = ink;
      ctx.font = disp(40);
      wrap(ctx, book.title, W - 240, 1).forEach((ln) => ctx.fillText(ln, W / 2, y0 + ch + 90));
    } else {
      ctx.fillStyle = ink2;
      ctx.font = disp(46, 500);
      wrap(ctx, L('كتاب واحد، ورد كل يوم، ونقاش على الصفحات', 'One book, a portion a day, and talk on the pages', 'كتاب واحد، وِرد كل يوم، ونقاش على الصفحات'), W - 240, 3).forEach((ln, i) => ctx.fillText(ln, W / 2, y0 + 110 + i * 66));
    }
    // how many we are, and the code
    const n = D.memberIds().length;
    ctx.fillStyle = gold;
    roundRect(ctx, W / 2 - 330, H - 170, 660, 96, 48);
    ctx.fill();
    ctx.fillStyle = '#2a1a00';
    ctx.font = disp(38);
    ctx.fillText(L(`إحنا ${L.count(n, 'member')} • الكود ${c.invite_code}`, `${n} of us • code ${c.invite_code}`, `نحن ${L.count(n, 'member', 'nom')} • الرمز ${c.invite_code}`), W / 2, H - 108);
    return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
  };

  async function shareCard(c, msg, book) {
    const blob = await V.inviteCard(c, book);
    const name = 'naqra-sawa-invite.png';
    if (P.native) {
      const FS = P.plugin('Filesystem');
      const Share = P.plugin('Share');
      if (FS && Share) {
        const b64 = await new Promise((res, rej) => {
          const r = new FileReader();
          r.onload = () => res(String(r.result).split(',')[1]);
          r.onerror = () => rej(r.error);
          r.readAsDataURL(blob);
        });
        const w = await FS.writeFile({ path: name, data: b64, directory: 'CACHE' });
        await Share.share({ title: L('نقرأ سوا', 'Read Together'), text: msg, files: [w.uri], dialogTitle: L('اعزم صحابك', 'Invite friends', 'ادعُ أصدقاءك') });
        return true;
      }
    }
    const file = new File([blob], name, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ title: L('نقرأ سوا', 'Read Together'), text: msg, files: [file] });
      return true;
    }
    return false;
  }

  /* The invite sheet: the circle's, or (from a book's ⋯ or Today's «إنت لوحدك» row) one book's: the card shows that
     book, the message names it, and the link carries it (P.inviteLink: …/?b=<id>#join-<code>) so the friend lands on
     its page after joining. A private or deleted book: the circle's sheet. */
  V.invite = (bid) => {
    if (A.Use) A.Use.hit('invite.open');
    const c = P.circle ? P.circle() : A.CIRCLE;
    const book = (bid && !D.isPrivate(bid) && S.books.get(bid)) || null;
    const link = P.inviteLink(c.invite_code, book && book.id);
    const canAdmin = ['owner', 'admin'].includes(P.role());
    const bt = book ? `«\u2068${book.title}\u2069»` : '';
    const msg = book
      ? L(`تعالى نقرأ ${bt} سوا في «${c.name}» 📚\n${link}`, `Come read “${book.title}” with us in “${c.name}” 📚\n${link}`, `تعال نقرأ ${bt} معًا في «${c.name}» 📚\n${link}`)
      : L(`تعالى نقرأ سوا في «${c.name}» 📚\n${link}`, `Come read with us in “${c.name}” 📚\n${link}`, `تعال نقرأ معًا في «${c.name}» 📚\n${link}`);
    let previewUrl = null;
    const api = V.sheet({
      title: book ? L('اعزم صاحب على الكتاب ده', 'Invite a friend to this book', 'ادعُ صديقًا إلى هذا الكتاب') : L('اعزم صحابك وعيلتك', 'Invite friends and family', 'ادعُ أصدقاءك وعائلتك'),
      cls: book ? 'inv-s inv-book' : 'inv-s',
      html: `<div class="inv-card" id="inv-card"><div class="inv-ph"></div></div>
        <p class="muted">${book
          ? L(`اللي يفتح اللينك يدخل الحلقة على ${esc(bt)} على طول.`, `Whoever opens the link joins and lands on “${esc(book.title)}”.`, `من يفتح الرابط يدخل الحلقة على ${esc(bt)} مباشرة.`)
          : L('اللي يفتح اللينك يدخل الحلقة على طول.', 'Whoever opens the link joins straight away.', 'من يفتح الرابط يدخل الحلقة مباشرة.')}</p>
        <div class="row-btns foot"><button class="btn" data-share-card>${icon('share')}${L('ابعت الكارت واللينك', 'Send card and link', 'أرسل البطاقة والرابط')}</button>${navigator.share ? `<button class="btn ghost" data-share>${L('اللينك بس', 'Link only', 'الرابط فقط')}</button>` : ''}<button class="btn ghost" data-copy>${icon('copy')}${L('انسخ اللينك', 'Copy link', 'انسخ الرابط')}</button></div>
        <div class="inv-alt">
          <p class="inv-code"><span>${L('أو قولهم الكود', 'Or tell them the code', 'أو أخبرهم بالرمز')}</span><b class="code" dir="ltr">${esc(c.invite_code)}</b></p>
          <code id="inv-url" dir="ltr" hidden>${esc(link)}</code>
          ${canAdmin ? `<button class="lnk sm" data-reset>${L('اعمل لينك جديد (القديم يبطل)', 'Make a new link (the old one stops working)', 'أنشئ رابطًا جديدًا (يتوقف القديم)')}</button>` : ''}
        </div>`,
      onMount: (body) => {
        V.inviteCard(c, book).then((blob) => {
          if (!blob || api.closed) return;
          previewUrl = URL.createObjectURL(blob);
          const box = body.querySelector('#inv-card');
          if (box) box.innerHTML = `<img src="${previewUrl}" alt="${esc(L('كارت العزومة', 'Invitation card', 'بطاقة الدعوة'))}">`;
        });
        body.addEventListener('click', async (e) => {
          if (e.target.closest('[data-share-card]')) {
            try {
              if (!(await shareCard(c, msg, book))) {
                // no sharing of pictures here (a desktop browser): save it, and copy the message
                const blob = await V.inviteCard(c, book);
                await A.S.downloads.save({ filename: 'naqra-sawa-invite.png', data: blob });
                const ok = await U.copy(msg);
                U.toast(ok ? L('الكارت اتحفظ والرسالة اتنسخت — ابعتهم', 'Card saved and message copied — send them', 'حُفظت البطاقة ونُسخت الرسالة — أرسلهما') : L('الكارت اتحفظ', 'Card saved', 'حُفظت البطاقة'));
              }
            } catch (er) {
              if (er && er.name !== 'AbortError') console.warn('share', er);
            }
          }
          if (e.target.closest('[data-share]')) {
            try {
              await navigator.share({ title: L('نقرأ سوا', 'Read Together'), text: msg });
            } catch (er) {}
          }
          if (e.target.closest('[data-copy]')) {
            const el = body.querySelector('#inv-url');
            const ok = await U.copy(link, el);
            // circle-fix-1: the raw link shows only when it couldn't be copied, selected to copy by hand
            if (!ok && el) {
              el.hidden = false;
              const r = document.createRange();
              r.selectNodeContents(el);
              getSelection().removeAllRanges();
              getSelection().addRange(r);
            }
            U.toast(ok ? L('اتنسخ اللينك', 'Link copied', 'تم نسخ الرابط') : L('اختار اللينك وانسخه', 'Select the link to copy', 'حدّد الرابط وانسخه'));
          }
          if (e.target.closest('[data-reset]')) {
            if (!(await V.confirm(L('اللينك القديم هيبطل. اللي في الحلقة هيفضلوا فيها.', 'The old link stops working. Current members stay.', 'سيتوقف الرابط القديم، ويبقى أعضاء الحلقة فيها.'), L('اعمل لينك جديد', 'New link', 'أنشئ رابطًا جديدًا')))) return;
            try {
              await P.resetInvite(c.id);
              await P.resync();
              api.close();
              V.invite(book && book.id);
            } catch (er) {
              U.toast(L('مقدرتش أغيّر اللينك', "Couldn't change the link", 'تعذّر تغيير الرابط'), 'warn');
            }
          }
        });
      },
    });
    api.onClose = () => previewUrl && URL.revokeObjectURL(previewUrl);
  };
  V.actions.invite = (a) => V.invite(a && a.dataset && a.dataset.b);
})();
