/* Inline highlights span two reader pages without advancing progress or the spoiler frontier.
   The public page and fallback rectangle are on the LAST page: earlier clients
   can still show a single mark and will gate the entire crop on that page. */
(function () {
  'use strict';
  const A = window.A, { U, L, D, S, R, G } = A;
  let current;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const valid = r => r && [r.x,r.y,r.w,r.h].every(Number.isFinite) && r.x >= 0 && r.y >= 0 &&
    r.w > 0 && r.h > 0 && r.x + r.w <= 1.001 && r.y + r.h <= 1.001;
  const stripes = (n,p) => Array.isArray(n.rect?.bands) ? n.rect.bands.filter(r => valid(r) && r.p === p) : [];
  const first = n => n.page > 1 && stripes(n, n.page - 1).length ? n.page - 1 : n.page;
  const label = n => first(n) === n.page ? L.num(n.page) : L.num(first(n)) + '–' + L.num(n.page);
  // One rule for the live selection and a preview drawn again off the reader (notes71): the book's language,
  // and an Arabic title on a page with no words in the file (an Arabic scan whose only words are an English
  // footer) reads right to left. lines = the first page's words (R.textLines).
  const rtlOf = (book,lines) => book?.lang !== 'en' || (!lines.some(l=>l.ws?.length) && U.isArabic(book?.title));
  // Private notes share a size-limited document. Cache their optional JPEG
  // separately, keeping only the geometry and text in the synced note.
  // the circle in the key only keeps old ones readable: ids are never the same in two circles, and a note on a book of
  // my own shows in every circle (notes73 r8), so a picture made in another one is looked for there too
  const cacheKeys = key => (A.P.circleIds ? A.P.circleIds() : [A.CIRCLE?.id]).map(c => 'hl:'+S.me+':'+c+':'+key);
  const cacheKey = key => cacheKeys(key)[0];
  function cacheCrop(rect,url) {
    if (!rect?.w || !url) return rect;
    const preview = D.newId();
    U.cache.put(cacheKey(preview), new TextEncoder().encode(url).buffer);
    return {...rect,preview};
  }
  // Older private highlights have bounds but no preview ID. A change to the
  // selection invalidates the local image without writing to the private doc.
  const previewId = n => n.rect.preview || 'rect:' + [n.id,n.b,n.page,n.edited,n.rect.x,n.rect.y,n.rect.w,n.rect.h].join(':');
  // notes71: the picture kept on this phone for a highlight as it was. Call once the highlight is saved edited
  // (a new picture id), deleted, or shared (the circle's note carries its own picture).
  const dropPreview = n => n?.id && n.rect?.w ? Promise.all(cacheKeys(previewId(n)).map(k => U.cache.del(k))) : null;
  function preview(n,cls) {
    if (!n.priv || !n.rect?.w || !n.page || !n.id) return '';
    const key = U.esc(previewId(n));
    return `<span data-key="hl-${key}" data-preview="${key}" data-note="${U.esc(n.id)}"><img class="${cls}" hidden alt=""><span dir="auto">${U.esc(n.rect.quote || L('افتح الصفحة عشان تشوف التظليل','Open page to see highlight','افتح الصفحة لعرض التظليل'))}</span></span>`;
  }
  async function cachedCrop(key) {
    let buf;
    for (const k of cacheKeys(key)) if ((buf = await U.cache.get(k))) break;
    if (!buf) return null;
    const src = new TextDecoder().decode(buf);
    return src.startsWith('data:image/jpeg;base64,') ? src : null;
  }
  // Don't download an entire shelf of PDFs when the notebook opens. Only
  // rebuild visible crops and render at most one missing preview at a time.
  let previewQueue = Promise.resolve();
  const observing = new WeakMap(), loading = new WeakSet();
  function loadPreview(item) {
    if (loading.has(item) || !item.isConnected) return;
    const key = item.dataset.preview;
    const img = item.querySelector('img');
    const live = () => item.isConnected && item.dataset.preview === key && item.contains(img);
    const show = src => {
      if (!src || !live()) return;
      img.src = src;
      img.hidden = false;
      item.querySelector('span').hidden = true;
      item.setAttribute('data-rt-skip',''); // keep it through redraws of this keyed preview
    };
    loading.add(item);
    cachedCrop(key).then(src => {
      if (src) return show(src);
      previewQueue = previewQueue.then(async () => {
        if (!live()) return;
        const n = A.V.noteById(item.dataset.note);
        if (!n?.priv || !n.rect?.w || previewId(n) !== key) return;
        show(await shareCrop(n));
      }).catch(() => {}); // keep the text when the book isn't available
      return previewQueue;
    }).finally(() => loading.delete(item));
  }
  function previews(el) {
    observing.get(el)?.disconnect();
    let io;
    for (const item of el.querySelectorAll('[data-preview]')) {
      const img = item.querySelector('img');
      if (!img?.hidden) continue;
      if (!img.matches('.qn-crop,.rp-crop') || typeof IntersectionObserver === 'undefined') {
        loadPreview(item);
        continue;
      }
      if (!io) {
        io = new IntersectionObserver(entries => {
          for (const e of entries) if (e.isIntersecting) {
            io.unobserve(e.target);
            loadPreview(e.target);
          }
        });
        observing.set(el,io);
      }
      io.observe(item);
    }
  }
  /* The words a highlight covers, everywhere they show (notebook, year story, book card, exports, inbox): `said(n)`.
     `rect.quote` is what was read off the file when it was made. An «اقتباس» also writes them into the note's text, where
     the member may correct them: then theirs count, not the file's (owner, 2026-12-29: a corrected quote kept its
     mistakes in the notebook and in «سنتي في القراية»). `held(n)`: the text already says them. */
  const letters = (s) => String(s || '').replace(/[^\p{L}\p{N}]+/gu, '');
  const plain = (s) => letters(String(s || '').normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640]/g, ''));
  // Files read before the worker's fix gave joined letters backwards. These are never Arabic as they stand, so they are
  // put right wherever they show; the ones that could be a word («ألن») wait for the page itself (heal).
  const mend = (s) => String(s || '').replace(/[\u200e\u200f\u202a-\u202e]/g, '').replace(/اهلل/g, 'الله').replace(/ا([أإآ])ل/g, 'ال$1').replace(/الله(?=تعالى)/g, 'الله ').trim();
  // the «…» at the start of a citation (V.cite), however it was edited
  const cited = (t) => ((/^\s*[«“"]([\s\S]+)[»”"]/.exec(String(t || '').replace(/[\u200e\u200f\u202a-\u202e]/g, '')) || [])[1] || '').trim();
  // the same passage with some letters corrected: four fifths of the letters are the same ones
  const alike = (a, b) => {
    a = plain(a), b = plain(b);
    if (!a || !b) return false;
    const n = new Map();
    for (const c of a) n.set(c, (n.get(c) || 0) + 1);
    let same = 0;
    for (const c of b) if (n.get(c) > 0) n.set(c, n.get(c) - 1), same++;
    return same >= Math.max(a.length, b.length) * .8;
  };
  const own = (n, q) => {
    const c = cited(n.text);
    if (c && (!q || alike(q, c))) return mend(c);
    const t = String(n.text || '').replace(/\n\s*—[^\n]*$/, '');
    return q && alike(q, t) ? mend(t) : '';
  };
  const said = (n) => {
    const q = mend(n?.rect?.quote);
    return n ? own(n, q) || q : '';
  };
  const held = (n) => {
    const q = mend(n?.rect?.quote);
    return !!q && (plain(mend(n.text)).includes(plain(q)) || !!own(n, q));
  };
  /* Old quotes read again: a word that is not on the page, but whose very letters make one that is, takes the page's
     order («ألبي» → «لأبي»). `lines`: textLines of the highlight's pages. Anything else stays as it is. */
  const pageWords = (lines) => {
    const all = new Set(), by = new Map();
    for (const l of lines) {
      const ws = (l.ws || []).slice().sort((a, b) => b[0] - a[0]).map((w) => w[2] || '');
      for (let i = 0; i < ws.length; i++) for (let j = i, s = ''; j < Math.min(ws.length, i + 4); j++) {
        const w = plain((s += ws[j]));
        if (w.length < 2 || all.has(w)) continue;
        all.add(w);
        const k = [...w].sort().join('');
        by.set(k, by.has(k) ? '' : w); // two words of the same letters: neither
      }
    }
    return { all, by };
  };
  const heal = (text, { all, by }) => {
    // the letters of a word with its marks: they stay after the letter they were on when it did not move
    const one = (w) => {
      const p = plain(w);
      if (p.length < 2 || !/^[\u0620-\u064a]+$/.test(p) || all.has(p)) return w;
      const to = by.get([...p].sort().join(''));
      if (!to) return w;
      const marks = [];
      for (const c of w) /[\u064B-\u065F\u0670]/.test(c) ? marks.length && (marks[marks.length - 1][1] += c) : marks.push([c, '']);
      return [...to].map((c, i) => c + (marks[i]?.[0] === c ? marks[i][1] : (marks.find((m) => m[0] === c && m[1]) || [])[1] || '')).join('');
    };
    return mend(text).replace(/[\u0620-\u065f\u0670\u0671]+/g, one).replace(/([\u0600-\u06ff]) [A-Za-z](?= [\u0600-\u06ff]|$)/g, '$1').replace(/الله(?=تعالى)/g, 'الله ');
  };
  A.Selection = { said, held, mend, cited, pageWords, heal, open, first, stripes, label, cacheCrop, dropPreview, shareCrop, preview, previews, scan, active: () => !!current, close: () => current?.close(), back: () => current?.back() };

  // A projection of the ink on a scan. Ignore the binding and bridge diacritic
  // gaps before dividing each band at the wider blank spaces between words.
  // A zoomed reader canvas can be much larger than a phone screen.
  // Limit the working bitmap and only analyse it once per rendered page.
  const scans = new WeakMap();
  function scan(canvas) {
    if (!canvas?.width || !canvas.height) return [];
    if (scans.has(canvas)) return scans.get(canvas);
    let source = canvas;
    const scale = Math.min(1,1280/canvas.width,2000/canvas.height);
    if (scale < 1) {
      source = document.createElement('canvas');
      source.width = Math.round(canvas.width*scale);
      source.height = Math.round(canvas.height*scale);
      source.getContext('2d').drawImage(canvas,0,0,source.width,source.height);
    }
    const lines = scanRows(source);
    scans.set(canvas,lines);
    return lines;
  }
  function scanRows(canvas) {
    const w = canvas.width, h = canvas.height;
    const data = canvas.getContext('2d').getImageData(0,0,w,h).data;
    const ink = i => data[i*4] + data[i*4+1] + data[i*4+2] < 540;
    const left = Math.ceil(w * .035), right = w-left, gap = Math.max(2,Math.round(h*.002));
    const rows = [];
    for (let y=0; y<h; y++) {
      let count = 0;
      for (let x=left; x<right; x++) if (ink(y*w+x)) count++;
      if (count < w*.005 || count > w*.79) continue;
      const row = rows.at(-1);
      if (row && y-row.end <= gap) row.end = y;
      else rows.push({ start:y, end:y });
    }
    return rows.filter(r => r.end-r.start > h*.005 && r.end-r.start < h*.065).map(({start,end}) => {
      const runs = [];
      for (let x=left; x<right; x++) {
        let y=start;
        while (y<=end && !ink(y*w+x)) y++;
        if (y>end) continue;
        const prev = runs.at(-1);
        if (prev && x===prev[1]) prev[1] = x+1;
        else runs.push([x,x+1]);
      }
      // notes71 C: a letter that never joins the next (ا د ذ ر ز و) leaves a gap inside a word that can pass the
      // fixed limit («القصيرة» read as «ا» + «لقصيرة», so a highlight began after its alef). The first clear jump in
      // this line's own gaps above the limit is where its word spaces begin: the limit only ever rises to it.
      let space = Math.max(w*.0045, (end-start)*.125);
      const gaps = runs.slice(1).map((r,i) => r[0]-runs[i][1]).filter(g => g>1).sort((a,b) => a-b);
      for (let i=0; i+1<gaps.length; i++) {
        const lo=gaps[i], hi=gaps[i+1];
        if (hi>space && hi-lo>=3 && hi>=lo*1.4) { space = Math.min(Math.max(space,(lo+hi)/2), (end-start)*.35); break; }
      }
      const ws = [];
      for (const r of runs) {
        const prev = ws.at(-1);
        if (prev && r[0]-prev[1] <= space) prev[1] = r[1];
        else ws.push(r.slice());
      }
      const spans = ws.filter(([a,b])=>b-a>1).map(([a,b]) => [a/w,b/w]);
      // Folios and isolated footer stamps must never join a two-page quote.
      if (!spans.length || (start > h*.95 && spans.at(-1)[1]-spans[0][0] < .56)) return null;
      const pad = Math.max(1,Math.round(h*.001));
      return { t:clamp((start-pad)/h), b:clamp((end+1+pad)/h), x0:spans[0][0], x1:spans.at(-1)[1], ws:spans };
    }).filter(Boolean);
  }

  // PDF.js can split an Arabic word into several runs, including runs
  // separated by a nominal gap. Check the printed line for a real space
  // before treating that gap as a word boundary (for handles and copy).
  function arabicWords(canvas, parts, t, b) {
    if (parts.length<2 || !parts.some(w=>/[\u0600-\u06ff]/.test(w[2]))) return parts;
    const width=canvas.width, top=Math.floor(t*canvas.height), h=Math.ceil(b*canvas.height)-top;
    let pixels;
    const space = (left,right) => {
      pixels ||= canvas.getContext('2d').getImageData(0,top,width,h).data;
      const reach = Math.round(h*.16);
      let blank=0;
      for (let x=Math.max(0,Math.floor(left)-reach); x<Math.min(width,right+reach); x++) {
        let y=0;
        for (;y<h;y++) {
          const i=4*(y*width+x);
          if (pixels[i]+pixels[i+1]+pixels[i+2]<540) break;
        }
        blank = y===h ? blank+1 : 0;
        if (blank>=h*.16) return true;
      }
      return false;
    };
    const out=[];
    for (const [x,end,str] of parts) {
      const text=str?.replace(/\x00/g,'');
      if (!text) continue;
      const prev=out.at(-1);
      const gap=prev && (prev[0]-end)*width;
      if (prev && gap<h*.16 && (gap<=0 || !space(end*width,prev[0]*width))) {
        prev[0]=Math.min(x,prev[0]);
        prev[1]=Math.max(end,prev[1]);
        prev[2]+=text;
      } else out.push([x,end,text]);
    }
    return out;
  }

  function tokens(canvas, lines, p, rtl) {
    const result = [];
    for (const l of lines) {
      const t = clamp(l.t), b = clamp(l.b);
      if (!(b>t) || !l.ws?.length) continue;
      const words = l.ws.slice().sort((a,b) => rtl ? b[0]-a[0] : a[0]-b[0]);
      const folio = (t<.09 || b>.91) && (l.s ? /^[\s\d٠-٩ـ–-]+$/.test(l.s) : Math.max(...words.map(w=>w[1]))-Math.min(...words.map(w=>w[0]))<.09);
      const width = Math.max(...words.map(w=>w[1]))-Math.min(...words.map(w=>w[0]));
      const runningHead = l===lines[0] && b<.08 && (lines[1]?.t-b>.035 || (lines[1]?.t-b>.012 && width<.48));
      if ((folio || runningHead) && lines.length>2) continue;
      const parts = rtl ? arabicWords(canvas,words,t,b) : words;
      for (const [a,z,text] of parts) {
        const x = clamp(a), w = clamp(z)-x;
        if (w>0) result.push({p,x,y:t,w,h:b-t,text,line:l});
      }
    }
    return result;
  }

  function ribbon(words) {
    let last;
    const bands = [];
    for (const {p,x,y,w,h,line} of words) {
      const band = bands.at(-1);
      if (last !== line) bands.push({p,x,y,w,h});
      else {
        const end = Math.max(band.x+band.w, x+w);
        band.x = Math.min(x,band.x);
        band.w = end-band.x;
      }
      last = line;
    }
    return bands;
  }

  // Draw only selected pixels. Whitespace at either end of a partial line
  // stays blank even when the crop is viewed or shared outside the reader.
  function crop(pages, bands, rtl, preview) {
    const out = document.createElement('canvas'), ctx = out.getContext('2d');
    const groups = pages.map(({canvas,p}) => {
      const rows = bands.filter(r => r.p===p);
      if (!rows.length) return null;
      const x = Math.min(...rows.map(r=>r.x)), y = Math.min(...rows.map(r=>r.y));
      const w = Math.max(...rows.map(r=>r.x+r.w))-x, h = Math.max(...rows.map(r=>r.y+r.h))-y;
      return {canvas,rows,x,y,w:w*canvas.width,h:h*canvas.height};
    }).filter(Boolean);
    const width = Math.max(...groups.map(g=>g.w)), height = groups.reduce((v,g)=>v+g.h,0);
    for (let scale = Math.min(1,1200/width,1800/height); scale>.055; scale*=.77) {
      out.width = Math.ceil(width*scale)+16;
      out.height = Math.ceil(height*scale)+16*groups.length;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#fff'; ctx.fillRect(0,0,out.width,out.height);
      let top = 8;
      for (const g of groups) {
        const c = g.canvas;
        if (top>8) { ctx.fillStyle='#ded9d0'; ctx.fillRect(5,top-8,out.width-10,1); }
        for (const r of g.rows) {
          const w = r.w*c.width, h = r.h*c.height;
          ctx.drawImage(c,r.x*c.width,r.y*c.height,w,h,(rtl ? out.width-8-g.w*scale : 8)+(r.x-g.x)*c.width*scale,top+(r.y-g.y)*c.height*scale,w*scale,h*scale);
        }
        top += g.h*scale+16;
      }
      const url = out.toDataURL('image/jpeg',.91);
      // Keep the first render for local review, before applying the synced image size limit.
      if (preview && !preview.src) preview.src=url;
      if (url.length<79000) return url;
    }
    return null;
  }

  // A different device may only have the synced bounds. Render those bands
  // off screen, without opening the reader or moving its reading position.
  async function shareCrop(n) {
    if (n.crop) return n.crop;
    if (!n.rect?.w) return null;
    const key = previewId(n);
    const src = await cachedCrop(key);
    if (src) return src;
    const book = D.book(n.b);
    const bands = n.rect.bands
      ? [...stripes(n,n.page-1), ...stripes(n,n.page)]
      : valid(n.rect) ? [{...n.rect,p:n.page}] : [];
    if (!book || !bands.length || (n.rect.bands && bands.length !== n.rect.bands.length)) return null;
    const local = await U.cache.get('lb:' + n.b);
    const parts = local ? [{from:1,to:n.page}] : book.parts || [];
    const pages = [];
    let source, pdf, rtl = book.lang !== 'en';
    try {
      for (const p of new Set(bands.map(r => r.p))) {
        const part = parts.find(x => p >= x.from && p <= x.to);
        if (!part) return null;
        if (source !== part) {
          if (pdf) { await pdf.destroy(); pdf = null; }
          const bytes = local || await R.partBytes(part);
          pdf = await R.openPdf(new Uint8Array(bytes.slice(0)));
          source = part;
        }
        const page = await pdf.getPage(p - part.from + 1);
        const canvas = document.createElement('canvas');
        await R.renderSelectionPage(page, canvas);
        if (!pages.length && !rtl && U.isArabic(book.title)) rtl = rtlOf(book, await R.textLines(page));
        pages.push({p,canvas});
      }
      const url = crop(pages,bands,rtl);
      if (url && n.priv) await U.cache.put(cacheKey(key), new TextEncoder().encode(url).buffer);
      return url;
    } finally {
      if (pdf) await pdf.destroy();
    }
  }

  async function revise(n, patch) {
    if (!D.canWrite() || n.by !== S.me || n.from) throw Error('owner');
    if (n.my) return D.update(D.myNotePath(n.id), patch);
    if (!n.priv) {
      if (S.notes.get(n.id)?.by !== S.me) throw Error('owner');
      patch.wid = G.wirds(D.book(n.b)).find(w => patch.page>=w.from && patch.page<=w.to)?.id || '';
      return D.update('notes/'+n.id,patch);
    }
    patch.rect = cacheCrop(patch.rect,patch.crop);
    patch.crop = null;
    const out = await D.privUpdate(cur => {
      const old = cur.notes?.[n.id];
      if (!old || old.b !== n.b) throw Error('missing');
      return {...cur,notes:{...cur.notes,[n.id]:{...old,...patch}}};
    });
    await dropPreview(n); // the old picture (the new one has its own id)
    return out;
  }

  function open({ p, last, book, note, rtl, onlyMe, reader, view, deck, pageEl, render, snapRect, done }) {
    const root = document.createElement('section');
    root.className = 'selection';
    root.setAttribute('role','toolbar');
    root.setAttribute('aria-label',L('تحديد دقيق','Precise selection'));
    const colors = R.COLORS;
    let color = note?.color || U.store.get('hlColor',colors[0]);
    if (!colors.includes(color)) color = colors[0];
    const btn = (key,text,style='') => `<button type="button" data-sel="${key}" class="${style}">${text}</button>`;
    const next = L('كمّل ص '+L.num(p+1),'To p. '+(p+1),'أكمل ص '+L.num(p+1));
    const empty = L('اسحب أو دوس أول وآخر كلمة','Drag or tap the first and last words','اسحب أو اضغط أول وآخر كلمة');
    const saveLabel = note ? L('احفظ التعديل','Save edit','حفظ التعديل') : L('تمام','Done','تم');
    root.innerHTML = `
      <canvas class="sel-lens" width="348" height="124" aria-hidden="true" hidden></canvas>
      <div class="sel-message" role="status" dir="auto"></div>
      <div class="sel-ends" hidden>
        ${btn('less',U.icon(rtl?'fwd':'back'))}${btn('more',U.icon(rtl?'back':'fwd'))}
      </div>
      <div class="sel-main">
        ${btn('save',U.icon('check')+'<span>'+(note ? L('احفظ','Save','حفظ') : saveLabel)+'</span>','sel-ok')}
        ${btn('next',U.icon('fwd','flip')+'<span>'+L('كمّل','Next','أكمل')+'</span>')}
        ${btn('color','<i></i>'+U.icon('more'),'sel-dot')}
        ${btn('close',U.icon('close'))}
      </div>
      <div class="sel-main sel-foot"></div>
      <div class="sel-options">
        <div class="sel-colors" hidden>${colors.map(c=>btn(c,`<i style="background:${c}"></i>`,'sel-dot')).join('')}</div>
        <div class="sel-actions">
          ${btn('move',U.icon('hand')+'<span>'+L('تحريك','Pan')+'</span>')}
          ${btn('undo',U.icon('undo','flip-rtl')+'<span>'+L('تراجع','Undo')+'</span>')}
          ${btn('copy',U.icon('copy')+'<span>'+L('نسخ','Copy')+'</span>')}
        </div>
      </div>`;
    const $ = s => root.querySelector(s);
    const controls = new Map([...root.querySelectorAll('[data-sel]')].map(el=>[el.dataset.sel,el]));
    const control = k => controls.get(k);
    const msg = $('.sel-message');
    const labels = {
      next, save:saveLabel,
      undo:L('تراجع','Undo'), color:L('اللون وأدوات التظليل','Colour and highlight tools'), move:L('تحريك','Pan'),
      close:L('إلغاء','Cancel'), less:L('كلمة قبل','Previous word','الكلمة السابقة'),
      more:L('كلمة بعد','Next word','الكلمة التالية'), copy:L('انسخ النص','Copy text','انسخ النص')
    };
    for (const [key,title] of Object.entries(labels)) control(key).setAttribute('aria-label',control(key).title=title);
    colors.forEach((c,i)=>control(c).setAttribute('aria-label',L('لون ','Colour ')+L.num(i+1)));
    const events = new AbortController();
    const listen = (type,fn) => view.addEventListener(type,e=>{
      e.stopImmediatePropagation();
      fn(e);
    },{capture:true,signal:events.signal});
    const boundsOf = () => {
      const v=view.getBoundingClientRect(), bar=reader.querySelector('.rd-bot').getBoundingClientRect();
      const head=reader.querySelector('.rd-top').getBoundingClientRect();
      const land=reader.classList.contains('land');
      const top=land?v.top:Math.max(v.top,head.bottom), bottom=land?v.bottom:Math.min(v.bottom,bar.top);
      const left=land?Math.max(v.left,Math.min(head.right,bar.right)):v.left;
      const right=land?Math.min(v.right,Math.max(head.left,bar.left)):v.right;
      return {left,right,top,bottom,width:right-left,height:bottom-top};
    };
    const lens = $('.sel-lens'), palette = $('.sel-colors'), options = $('.sel-options');
    let choosing = false, nudging = null;
    const arrows = $('.sel-ends');
    const pages = [], words = [], history = [];
    const modeKey = 'hlMode:'+book;
    let area = note ? !!note.rect.area : U.store.get(modeKey,'text')==='area';
    const modes = document.createElement('div');
    modes.className='sel-modes';
    modes.setAttribute('role','group');
    modes.setAttribute('aria-label',L('طريقة التظليل','Highlight mode'));
    modes.innerHTML=`
      <button type="button" class="tool" data-pick="text">${U.icon('hl')}<span>${L('نص','Text')}</span></button>
      <button type="button" class="tool" data-pick="area"><svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 3"/></svg><span>${L('منطقة','Area')}</span></button>`;
    function showMode() {
      for (const button of modes.querySelectorAll('[data-pick]')) {
        const active=(button.dataset.pick==='area')===area;
        button.classList.toggle('on',active);
        button.setAttribute('aria-pressed',active);
      }
    }
    let a = null, b = null, side = 'b', boxes = [], free = false, pending = false;
    let bands = [], quote = '', pan = false, busy = false, ready = false, drag, frame;
    const snapshot = () => ({a,b,boxes:boxes.slice(),free,pending,side,
      top:view.scrollTop/Math.max(1,deck.getBoundingClientRect().height), left:view.scrollLeft/Math.max(1,deck.getBoundingClientRect().width)});
    const restore = s => ({a,b,boxes,free,pending,side}=s);
    const remember = s => { history.push(s); if(history.length>40) history.shift(); };
    const live = () => current?.root === root;
    let composer, draft, checkpoint;
    const canContinue = () => p<last && pages[1]?.loaded && bands.at(-1)?.p===p;
    // notes71 C: every line marked is on a page with no words in the file (a scan): its words can only be read off the picture
    const ocrable = () => !quote && bands.length>0 && bands.every(r => pages.find(o=>o.p===r.p)?.scanned);
    function back() {
      if (!checkpoint || composer) return close();
      // Cancel only this round of adjustments, keeping the comment and original span.
      restore(checkpoint);
      color=draft.color;
      view.scrollTop=checkpoint.top*deck.getBoundingClientRect().height;
      view.scrollLeft=checkpoint.left*deck.getBoundingClientRect().width;
      paint();
      // The browser's back handler restores the reader history entry first.
      queueMicrotask(() => { if (live()) finish(); });
    }
    function close(keepTools=false) {
      if (!live()) return;
      cancelAnimationFrame(frame);
      events.abort();
      for (const page of pages) {
        page.layer.remove();
        page.el.classList.remove('sel-page');
      }
      current = null;
      composer?.close();
      lens.remove();
      reader.classList.remove('sel-new','sel-picking','sel-no-page');
      observer.disconnect();
      modes.remove();
      root.remove();
      done(keepTools===true);
    }
    current = {root,close,back};
    reader.querySelector('.rd-botrow').append(root);
    reader.append(lens);
    reader.classList.toggle('sel-new',!note);
    reader.classList.toggle('sel-picking',!note);
    const rail=reader.querySelector('.rd-botrow'), pageField=rail.querySelector('.rd-pg');
    const main=$('.sel-main'), foot=$('.sel-foot'), actions=[...main.children];
    const tools=rail.querySelector('.rd-tools');
    // Let the same tap activate another tool, including quick pens on wider screens.
    reader.addEventListener('click',e=>{
      const target=e.target.closest('.rd-botrow [data-act], .rd-acts [data-act], .rd-qt button');
      if (!target) return;
      if (note || checkpoint || composer || busy || drag) return e.stopPropagation();
      close(target.dataset.act==='tool');
      if (target.dataset.act==='dock' || target.dataset.tool==='hl') e.stopPropagation();
    },{capture:true,signal:events.signal});
    if (!note) {
      tools.querySelector('[data-tool=hl]').before(modes);
      showMode();
      modes.addEventListener('click',e=>{
        e.stopPropagation();
        const key=e.target.closest('[data-pick]')?.dataset.pick;
        if (!key || composer || drag || busy) return;
        if (area===(key==='area')) return close(true);
        if (key==='text' && ready && !words.some(w=>w.p===p)) {
          return U.toast(L('مش لاقي سطور هنا، اسحب على المنطقة','No lines found here. Drag over an area','لم أجد سطورًا هنا، اسحب على المنطقة'));
        }
        area=free=key==='area';
        U.store.set(modeKey,key);
        a=b=null; boxes=[]; pending=false; history.length=0;
        showMode();
        paint();
      });
    }
    function scrollCue() {
      root.classList.toggle('can-scroll',main.scrollHeight>main.clientHeight+1);
      root.classList.toggle('at-end',main.scrollTop+main.clientHeight>=main.scrollHeight-1);
    }
    main.addEventListener('scroll',scrollCue,{passive:true});
    // Use the reader's own button size and spacing. The page field stays
    // fixed even on short screens, where the upper group can scroll.
    function layout() {
      const land=reader.classList.contains('land');
      if (reader.classList.contains('sel-picking')) {
        // On a short rail make room for the extra tool without shrinking any tap target.
        reader.classList.toggle('sel-no-page',land &&
          tools.scrollHeight+parseFloat(getComputedStyle(rail).rowGap)+pageField.offsetHeight>rail.clientHeight);
        return;
      }
      let below=0;
      if (land) {
        const box=rail.getBoundingClientRect(), pg=pageField.getBoundingClientRect();
        const size=tools.querySelector('[data-tool=hl]').offsetHeight;
        const gap=parseFloat(getComputedStyle(tools).rowGap);
        const before=pg.top-box.top, after=box.bottom-pg.bottom;
        const slots=Math.floor(before/(size+gap));
        // The rail has 8px inner padding. Allow the last button to use
        // up to 5px of it and keep at least 4px below the page field.
        const capacity=Math.max(0,Math.floor((after+5+gap-4)/(size+gap)));
        below=Math.min(capacity,Math.max(0,actions.length-slots));
        root.style.setProperty('--slot-size',size+'px');
        root.style.setProperty('--slot-gap',gap+'px');
        const limit=Math.max(1,slots)*(size+gap)-gap+2;
        main.style.maxHeight=limit+'px';
        root.style.setProperty('--cue-y',(limit+before)/2+'px');
        const offset=clamp(after-below*(size+gap)+gap,4,gap);
        foot.style.top=pg.bottom-box.top+offset+'px';
      } else main.style.maxHeight='';
      const split=actions.length-below;
      if (main.childElementCount!==split) {
        main.replaceChildren(...actions.slice(0,split));
        foot.replaceChildren(...actions.slice(split));
      }
      if (land) scrollCue();
      options.hidden=land && !choosing;
      positionTools();
    }
    const observer=new ResizeObserver(layout);
    observer.observe(rail);
    observer.observe(tools);
    observer.observe(pageField);
    function positionTools() {
      if (!choosing && arrows.hidden) return;
      const v=boundsOf();
      const bar=root.getBoundingClientRect();
      const place=(el,x,y)=>{
        el.style.left=clamp(x,v.left+4,v.right-el.offsetWidth-4)+'px';
        el.style.top=clamp(y,v.top+4,v.bottom-el.offsetHeight-4)+'px';
      };
      if (choosing) {
        const panel=reader.classList.contains('land')?options:palette;
        place(panel,bar.left,reader.classList.contains('land')?bar.top:bar.top-panel.offsetHeight-10);
      }
      if (!arrows.hidden) {
        const end=deck.querySelector(`.sel-layer [data-end="${nudging}"]`);
        if (!end) return;
        // the stem's box, with the knob's 44px area above it (start) or under it (end)
        const s=end.getBoundingClientRect();
        const r={left:s.left,width:s.width,top:nudging==='a'?s.top-44:s.top,bottom:nudging==='b'?s.bottom+44:s.bottom};
        const above=nudging==='a'?r.top-v.top>=60:v.bottom-r.bottom<60;
        place(arrows,r.left+r.width/2-arrows.offsetWidth/2,above?r.top-arrows.offsetHeight-2:r.bottom+2);
      }
    }
    view.addEventListener('scroll',positionTools,{signal:events.signal});
    window.addEventListener('resize',positionTools,{signal:events.signal});
    document.addEventListener('keydown',e=>{
      if (e.key==='Escape' && !composer) { e.stopPropagation(); back(); }
    },{capture:true,signal:events.signal});
    const nearest = (p,x,y,strict=false) => {
      let best = -1, dist = Infinity;
      words.forEach((w,i)=>{
        if (w.p!==p) return;
        const dy = Math.abs(y-w.y-w.h/2), dx = Math.max(w.x-x,x-w.x-w.w,0);
        if (strict && (dy>Math.max(.022,w.h) || dx>.028)) return;
        const d = dy*8 + dx;
        if (d<dist) { best=i; dist=d; }
      });
      return best;
    };
    const visible = (r,edge='nearest') => {
      const page = pages.find(o=>o.p===r.p);
      const rect = page.el.getBoundingClientRect(), v = boundsOf();
      const y=rect.top+r.y*rect.height, bottom=y+(r.h||0)*rect.height;
      if (edge==='top') view.scrollTop += y-v.top-Math.min(124,v.height*.25);
      else if (y<v.top+26) view.scrollTop += y-v.top-26;
      else if (bottom>v.bottom-26) view.scrollTop += bottom-v.bottom+26;
      if (r.x!=null) {
        const x=rect.left+(r.x+r.w/2)*rect.width;
        if (x<v.left+22 || x>v.right-22) view.scrollLeft += x-v.left-v.width/2;
      }
    };
    function paint() {
      const slice = area ? words.filter(w=>boxes.some(r=>r.p===w.p &&
        w.x+w.w/2>=r.x && w.x+w.w/2<=r.x+r.w && w.y+w.h/2>=r.y && w.y+w.h/2<=r.y+r.h))
        : a===null ? [] : words.slice(a,b+1);
      bands = free ? boxes : ribbon(slice);
      const stray = (w,i) => rtl && /^[A-Za-z]$/.test(w.text||'') && [slice[i-1],slice[i+1]].every(o=>!o || /[\u0600-\u06ff]/.test(o.text||''));
      const complete = area ? boxes.every(r=>slice.some(w=>w.p===r.p)) : !free;
      quote = complete && slice.every(w=>w.text) ? slice.filter((w,i)=>!stray(w,i)).map((w,i,slice) => {
        const prev = slice[i-1];
        const gap = prev && (rtl ? prev.x-w.x-w.w : w.x-prev.x-prev.w);
        const together = prev && prev.line===w.line && gap<.004 && !(rtl && /[\u0600-\u06ff]/.test(prev.text+w.text));
        return (i && !together ? ' ' : '') + w.text;
      }).join('').replace(/\x00/g,'').replace(/الله(?=تعالى)/g,'الله ').trim() : '';
      root.style.setProperty('--marker', color);
      for (const page of pages) {
        page.layer.style.setProperty('--marker',color);
        const marks = bands.filter(r=>r.p===page.p);
        page.layer.innerHTML = marks.map(r=>`<i style="left:${100*r.x}%;top:${100*r.y}%;width:${100*r.w}%;height:${100*r.h}%"></i>`).join('');
        if (!free && !pending && marks.length) for (const key of ['a','b']) {
          const w = words[key==='a'?a:b];
          if (w.p!==page.p) continue;
          // notes71 D: a stem down the end word's edge, the knob on its top (start) or its foot (end), so the knob
          // reads as part of the tint's end and not as a mark on the line above or below it
          const x = w.x+((key==='a')===rtl?w.w:0);
          page.layer.insertAdjacentHTML('beforeend',`<b class="${nudging===key?'active':''}" data-end="${key}" style="left:${100*x}%;top:${100*w.y}%;height:${100*w.h}%"></b>`);
        }
      }
      // A moving footer changes the hit point and starts an unwanted edge scroll.
      if (drag) return;
      const selected = bands.length>0;
      control('move').hidden=!free;
      control('move').disabled=!ready;
      const firstMark=selected && !root.classList.contains('marked');
      root.classList.toggle('marked',selected);
      control('move').classList.toggle('on',pan);
      control('move').setAttribute('aria-pressed',pan);
      palette.hidden = !choosing;
      control('color').setAttribute('aria-expanded',choosing);
      control('undo').hidden = !selected;
      control('undo').disabled = !history.length;
      control('save').hidden = !selected;
      control('save').disabled = !ready || !bands.length || busy;
      // a scan's words are read off the picture (OCR) when «نسخ» is tapped (notes71 C)
      control('copy').hidden = !quote && !ocrable();
      control('next').hidden = !note || !canContinue();
      if (composer) composer.body.querySelector('[data-refine=next]').hidden=!canContinue();
      arrows.hidden = !nudging || free || a===null || pending || choosing;
      layout();
      if (firstMark) { main.scrollTop=0; scrollCue(); }
      control('less').disabled = side==='a' ? a===0 : b===a;
      control('more').disabled = side==='a' ? a===b : b===words.length-1;
      for (const c of colors) {
        control(c).classList.toggle('on',color===c);
        control(c).setAttribute('aria-pressed',color===c);
      }
      msg.textContent = !ready ? L('بنجهّز الصفحة…','Loading…','جارٍ تجهيز الصفحة…') :
        pan ? L('حرّك الصفحة واضغط «تحريك» تاني عشان تحدّد','Pan, then tap Pan again to select','حرّك الصفحة واضغط «تحريك» مجددًا للتحديد') :
        area ? L('اسحب على المنطقة','Drag over an area','اسحب على المنطقة') :
        free ? L('اسحب مستطيل لكل جزء','Drag a box around each part','اسحب مستطيلًا لكل جزء') :
        pending ? L('دوس على آخر كلمة','Tap the last word','اضغط على آخر كلمة') :
        quote || (bands.length ? L('ظبّط الطرفين بالسحب','Drag either end to adjust','اسحب الطرفين للضبط') : empty);
    }

    // Draw from the original bitmap. Keep the moving boundary in the middle
    // of the lens even when the finger is over the grip rather than the text.
    function magnify() {
      const w = words[side==='a'?a:b];
      const {canvas,el} = pages.find(o=>o.p===w.p);
      const bounds = boundsOf(), rect = el.getBoundingClientRect();
      const x = w.x+((side==='a')===rtl?w.w:0), y = w.y+w.h/2;
      const h = Math.min(4*rect.height,86/w.h);
      const k = h*rect.width/rect.height;
      const ctx = lens.getContext('2d');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,lens.width,lens.height);
      ctx.drawImage(canvas,174-x*k,62-y*h,k,h);
      ctx.fillStyle=color;
      ctx.globalCompositeOperation='multiply';
      ctx.globalAlpha=.6;
      for (const r of bands) if (r.p===w.p) ctx.fillRect(174+(r.x-x)*k,62+(r.y-y)*h,r.w*k,r.h*h);
      ctx.globalAlpha=1;
      ctx.globalCompositeOperation='source-over';
      ctx.fillStyle=getComputedStyle(root).getPropertyValue('--lapis');
      ctx.fillRect(172,10,4,104);
      const cy = drag.y-drag.offset;
      lens.hidden=false;
      lens.style.left=clamp(drag.x-87,bounds.left+4,bounds.right-178)+'px';
      lens.style.top=clamp(cy-bounds.top>128?cy-124:cy+52,bounds.top+4,bounds.bottom-66)+'px';
    }
    function point(x,y) {
      for (const {el,p,loaded} of pages) {
        if (!loaded) continue;
        const r = el.getBoundingClientRect();
        if (x<r.left || x>r.right || y<r.top || y>r.bottom) continue;
        const fy=(y-r.top)/r.height;
        if (el.classList.contains('trim') && (fy<parseFloat(el.style.getPropertyValue('--cy0'))/100 ||
            fy>1-parseFloat(el.style.getPropertyValue('--cy1'))/100)) continue;
        return {p,x:(x-r.left)/r.width,y:fy};
      }
    }
    // Use the original rectangular snapper, but leave room for diagrams and
    // blank margins when the detected text doesn't follow the drawn bounds.
    function region(r) {
      const page=pages.find(o=>o.p===r.p);
      const lines=page.lines.filter(l=>l.x1>r.x && l.x0<r.x+r.w);
      const s=snapRect(r.p,r,lines);
      if (!s.snap || Math.abs(s.y-r.y)>.04 || Math.abs(s.y+s.h-r.y-r.h)>.04) return r;
      // A very wide run (e.g. a diagram or an unbroken line) shouldn't
      // expand the rectangle across columns or prevent vertical snapping.
      const x=clamp(Math.abs(s.x-r.x)>.1 ? r.x : s.x);
      const right=clamp(Math.abs(s.x+s.w-r.x-r.w)>.1 ? r.x+r.w : s.x+s.w);
      const y=clamp(s.y);
      return {p:r.p,x,y,w:right-x,h:clamp(s.y+s.h)-y};
    }
    function update() {
      const bounds = boundsOf();
      const pt = point(drag.x,clamp(drag.y,bounds.top+2,bounds.bottom-2));
      if (!pt) return;
      if (free) {
        if (pt.p!==drag.start.p) return;
        const o = drag.start;
        const r = {p:o.p,x:Math.min(o.x,pt.x),y:Math.min(o.y,pt.y),w:Math.abs(o.x-pt.x),h:Math.abs(o.y-pt.y)};
        if (area) {
          const box=r.w>=.02 ? region(r) : r;
          boxes=valid(box) && box.w>=.02 && box.h>=.008
            ? [...drag.before.boxes.filter(old=>old.p!==box.p),box].sort((a,b)=>a.p-b.p)
            : drag.before.boxes;
        } else boxes = valid(r) ? [...drag.before.boxes,r] : drag.before.boxes;
      } else {
        const i = nearest(pt.p,pt.x,pt.y);
        if (i<0) return;
        a = Math.min(i,drag.anchor);
        b = Math.max(i,drag.anchor);
        side = i<drag.anchor ? 'a' : 'b';
        pending = false;
      }
      paint();
      if (!free) magnify();
    }
    function scroll() {
      if (!drag || !drag.moved) return;
      const r = boundsOf();
      const delta = Math.min(13,Math.max(0,drag.y-r.bottom+38)) - Math.min(13,Math.max(0,r.top+38-drag.y));
      const old = view.scrollTop, left=view.scrollLeft;
      if (delta) shift(0,delta);
      if (view.scrollWidth>view.clientWidth) shift(Math.min(9,Math.max(0,drag.x-r.right+22))-Math.min(9,Math.max(0,r.left+22-drag.x)),0);
      if (old!==view.scrollTop || left!==view.scrollLeft) update();
      frame = requestAnimationFrame(scroll);
    }
    function shift(x,y) {
      const v=boundsOf(), boxes=pages.map(o=>o.el.getBoundingClientRect());
      const start=Math.min(...boxes.map(r=>r.top)), end=Math.max(...boxes.map(r=>r.bottom));
      view.scrollTop += clamp(y,Math.min(0,start-v.top-16),Math.max(0,end-v.bottom+16));
      view.scrollLeft += x;
    }
    listen('wheel', e=>{ e.preventDefault(); shift(e.deltaX,e.deltaY); });
    // The last word may now be under a newly opened composer button. Suppress
    // the compatibility click generated by that same touch on Android.
    listen('touchend',e=>{ if (e.cancelable) e.preventDefault(); });
    const fingers = new Map();
    const forget = e => {
      fingers.delete(e.pointerId);
      if (drag?.pair && fingers.size<2) drag=null;
    };
    listen('pointerdown', e => {
      if (!ready || busy || e.button!==0) return;
      // A native mouse drag would cancel the captured stroke on the first move.
      if (e.pointerType==='mouse') e.preventDefault();
      const x=e.clientX, y=e.clientY, handle=e.target.dataset.end;
      view.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId,{x,y});
      if (fingers.size>1) {
        if (drag?.before) restore(drag.before);
        cancelAnimationFrame(frame);
        lens.hidden=true;
        drag=null; nudging=null; choosing=false;
        paint();
        drag={pair:true};
        return;
      }
      if (choosing) { choosing=false; paint(); return; }
      if (!handle && nudging) { nudging=null; paint(); return; }
      let start = point(x,y);
      const bound = handle && words[handle==='a'?a:b];
      if (bound) start = bound;
      const index = free || bound || !start ? -1 : nearest(start.p,start.x,start.y,true);
      if (pan || !start || (!free && !bound && index<0)) {
        drag={id:e.pointerId,pan:true,x,y,before:snapshot()};
        return;
      }
      const anchor = handle ? (handle==='a'?b:a) : pending ? a : index;
      if (!free && anchor<0) return;
      drag = {id:e.pointerId,x,y,x0:x,y0:y,anchor,start,handle,index,before:snapshot(),offset:bound ? (bound.y+bound.h/2)*e.target.parentElement.getBoundingClientRect().height + e.target.parentElement.getBoundingClientRect().top-y : 0};
    });
    listen('pointermove', e => {
      const prev=fingers.get(e.pointerId);
      if (prev) fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if (drag?.pair && prev) {
        shift((prev.x-e.clientX)/fingers.size,(prev.y-e.clientY)/fingers.size);
        return;
      }
      if (drag?.id!==e.pointerId) return;
      if (drag.pan) {
        shift(drag.x-e.clientX,drag.y-e.clientY);
        drag.x=e.clientX; drag.y=e.clientY;
        return;
      }
      if (!drag.moved && Math.hypot(e.clientX-drag.x0,e.clientY-drag.y0)<4) return;
      if (!drag.moved) { nudging=null; arrows.hidden=true; drag.moved=true; frame=requestAnimationFrame(scroll); }
      drag.x=e.clientX; drag.y=e.clientY+drag.offset;
      update();
    });
    listen('pointerup', e => {
      forget(e);
      if (drag?.id!==e.pointerId) return;
      cancelAnimationFrame(frame);
      if (drag.pan) { drag=null; return; }
      if (!drag.moved && !free && drag.handle) {
        side=drag.handle;
        nudging=nudging===side?null:side;
      }
      else if (drag.moved || !free) {
        remember(drag.before);
        if (!drag.moved) {
          const end = drag.index;
          if (end>=0) {
            a=Math.min(end,drag.anchor); b=Math.max(end,drag.anchor);
            pending=!drag.before.pending; side='b';
          }
        }
      }
      lens.hidden=true;
      drag=null;
      paint();
      if (!free && !pending && a!==null) visible(words[side==='a'?a:b]);
      if (!note && !checkpoint && !pending && bands.length) finish();
    });
    listen('pointercancel',forget);
    listen('lostpointercapture',e=>{
      forget(e);
      if (drag?.id===e.pointerId) { cancelAnimationFrame(frame); restore(drag.before); lens.hidden=true; drag=null; paint(); }
    });

    reader.querySelector('.rd-top [data-act=close]').addEventListener('click',e=>{
      e.stopPropagation();
      back();
    },{signal:events.signal});
    root.addEventListener('click',act);
    async function act(e) {
      e.stopPropagation();
      const key=e.target.closest('[data-sel]')?.dataset.sel;
      if (!key || busy) return;
      if (key==='close') return back();
      if (!ready || drag) return;
      choosing = key==='color' && !choosing;
      if (key!=='less' && key!=='more') nudging=null;
      if (key==='move') pan=!pan;
      if (key==='undo' && history.length) {
        const prev = history.pop();
        restore(prev);
        paint();
        view.scrollTop = prev.top*deck.getBoundingClientRect().height;
        view.scrollLeft = prev.left*deck.getBoundingClientRect().width;
        return;
      }
      if (key==='next') extend();
      if (key==='less' || key==='more') {
        pan=false;
        remember(snapshot());
        const step = key==='more'?1:-1;
        if (side==='a') a=clamp(a+step,0,b);
        else b=clamp(b+step,a,words.length-1);
        pending=false;
        visible(words[side==='a'?a:b]);
      }
      if (colors.includes(key)) color=key;
      if (key==='copy' && quote) {
        paint();
        const ok=await U.copy(quote);
        U.toast(ok?L('اتنسخ ✓','Copied ✓','نُسخ ✓'):L('تعذّر النسخ','Copy failed'));
        return;
      }
      if (key==='copy' && ocrable()) {
        paint();
        const pic={};
        const url=crop(pages,bands.slice().sort((a,b)=>a.p-b.p || a.y-b.y),rtl,pic);
        return A.V.copyScan(pic.src || url);
      }
      if (key==='save' && bands.length) return finish();
      paint();
    }
    function extend() {
      pan=false;
      if (!free) {
        const i = words.findIndex(w=>w.p===p+1);
        remember(snapshot());
        if (i<0) {
          // Keep the current selection and accept a box on an image-only page.
          boxes=bands.slice(); free=true; pending=false;
        } else {
          b=i; pending=true; side='b';
        }
      }
      visible(free ? {p:p+1,y:0,x:.5,w:0} : words[b],'top');
    }
    function refine(action, fields) {
      composer=null;
      draft=fields;
      color=draft.color;
      checkpoint=snapshot();
      history.length=0;
      reader.classList.remove('sel-picking');
      reader.querySelector('.rd-acts').inert=true;
      if (action==='next') extend();
      paint();
    }
    async function finish() {
      if (busy || composer) return;
      choosing=pan=pending=false;
      nudging=null;
      busy=true; paint();
      try {
        const sorted=bands.slice().sort((a,b)=>a.p-b.p || a.y-b.y);
        const page=sorted.at(-1).p;
        const {x,y,w,h}=sorted.find(r=>r.p===page);
        const rect={x,y,w,h,bands:sorted,manual:free,quote};
        if (area) rect.area=true;
        const preview = !note && (sorted.length>2 || (area && (sorted.length>1 || h>.09))) ? {} : null;
        const patch={rect,page,color,crop:crop(pages,sorted,rtl,preview)};
        if (!patch.crop) throw Error('crop');
        if (note) {
          await revise(note,{...patch,edited:U.nowIso()});
          if (live()) { close(); U.toast(L('اتعدّل التظليل ✓','Highlight updated ✓','عُدّل التظليل ✓')); }
        } else {
          reader.classList.add('sel-picking');
          composer=A.V.composeNote({...patch,bookId:book,onlyMe,resume:draft,previewSrc:preview?.src,ocr:ocrable(),
            onRefine:refine,canContinue:canContinue()},close);
          busy=false;
        }
      } catch (err) {
        if (!live()) return;
        reader.classList.remove('sel-picking');
        busy=false; paint();
        U.toast(L('التظليل ماتحفظش، جرّب تاني','Could not save, try again','تعذّر الحفظ، حاول مجددًا'));
      }
    }

    async function load() {
      paint();
      for (let i=p; i<=Math.min(last,p+1); i++) {
        const el=pageEl(i);
        const canvas=document.createElement('canvas'), layer=document.createElement('div');
        layer.className='sel-layer';
        try {
          const lines=await render(i,canvas);
          if (!live()) return;
          // An English footer can be the only searchable text in an Arabic
          // scan. Infer the selection direction only, never change the book.
          if (i===p && !rtl && rtlOf(D.book(book),lines)) {
            rtl=true;
            control('less').innerHTML=U.icon('fwd');
            control('more').innerHTML=U.icon('back');
          }
          const detected=lines.some(l=>l.ws?.length) ? lines : scan(canvas);
          words.push(...tokens(canvas,detected,i,rtl));
          el.classList.add('sel-page');
          el.append(layer);
          pages.push({el,p:i,canvas,layer,loaded:true,lines:detected,scanned:detected!==lines});
          // The next page can be in another, uncached part. Let the reader
          // start marking this page while that part is downloading.
          if (!note && i===p) {
            // A page without detectable words uses a box for this page only.
            if (!words.length) { area=true; showMode(); }
            free=area;
            if (!free && !U.store.get('selectionTip148',false)) {
              U.store.set('selectionTip148',true);
              U.toast(L('اسحب على الكلام · حرّك الصفحة بصباعين','Drag to highlight · Scroll with two fingers','اسحب للتظليل · حرّك الصفحة بإصبعين'));
            }
            ready=true;
            paint();
          }
        } catch {
          if (!live()) return;
          if (!pages.length || (note && note.page===i)) {
            U.toast(L('الصفحة مش متاحة، افتحها في الكتاب وجرب تاني','Page unavailable. Open it in the reader and try again.','الصفحة غير متاحة، افتحها في الكتاب وحاول مجددًا'));
            return close();
          }
        }
      }
      if (!live()) return;
      if (!note) return paint();
      const rows=pages.flatMap(o=>stripes(note,o.p));
      if (!rows.length) rows.push({...note.rect,p});
      const start=rows[0], end=rows.at(-1);
      const match=(r,leading)=>nearest(r.p,r.x+((leading===rtl) ? .99 : .01)*r.w,r.y+r.h/2);
      const i=match(start,true), j=match(end,false);
      if (note.rect.manual || i<0 || j<i) {
        free=true;
        for (const r of rows) { remember(snapshot()); boxes.push(r); }
      }
      else {a=i; b=j;}
      ready=true;
      paint();
      if (bands.length) visible(bands[0]);
    }
    load();
  }
})();
