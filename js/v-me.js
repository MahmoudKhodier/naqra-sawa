/* «أنا»: reading stats (bars for the last 30 days, 12 weeks or this year, plus a few numbers) on every member's
   profile, and «دفتر اقتباساتي»: everything I wrote in the books (shared and private), searchable, in one place. */
(function () {
  'use strict';
  const A = window.A;
  const { U, L, S, D, V, G } = A;
  const esc = U.esc;
  const icon = U.icon;

  /* n68 أفكار ٣٧: the badge a member is closest to earning, and what is left to it in its own unit («فاضل ١٠ أيام»).
     Only a level with a count to reach (not the one-off ones) and some way along it; the streak counts from the streak
     I'm in now (the badge is earned the day it reaches the number), hours from the seconds read. null when nothing
     has started. */
  const NEAR_UNIT = { pages: 'page', streak: 'day', days: 'day', marathon: 'page', hours: 'hour', wirds: 'wird', ontime: 'wird', pioneer: 'time', books: 'book', notes: 'note', quotes: 'quote', questions: 'question', takes: 'takeaway', talk: 'reply', loved: 'like', generous: 'like', cheer: 'cheer', voter: 'vote', shelf: 'book', critic: 'book', quests: 'time', level: 'level', boss: 'time', bigchest: 'time', gifts: 'time', pranks: 'time', reacts: 'time', chars: 'character', offread: 'day', heads: 'heading', together: 'day' };
  V.badgeNear = (uid = S.me) => {
    const s = G.of(uid);
    let best = null;
    for (const g of G.badgeGroups(s)) {
      const nx = g.next;
      const noun = NEAR_UNIT[g.g];
      if (!nx || !noun || !(nx.b.n > 1)) continue;
      const v = g.g === 'streak' ? s.streak || 0 : g.g === 'hours' ? (s.secs || 0) / 3600 : +nx.v || 0;
      const left = Math.ceil(nx.b.n - v);
      if (!(v > 0) || left < 1) continue;
      const r = v / nx.b.n;
      if (!best || r > best.r || (r === best.r && left < best.left)) best = { g, b: nx.b, r, left, noun };
    }
    if (!best) return null;
    const n = L.count(best.left, best.noun);
    best.text = L(`فاضل ${n}`, `${n} to go`, `بقي ${L.count(best.left, best.noun, 'nom')}`);
    return best;
  };

  /* n68 أفكار ٤٣: my character on «أنا» says one short line in a speech bubble, from my own reading: the streak (or
     that one page today keeps it), pages today or this week, the closest badge; a plain cheer only when there is none.
     A new line each time «أنا» is opened (the same one while it stays open and redraws). Settings › «حسابي وعلامتي»
     «شخصيتي بتتكلم» turns it off (`meSay` per phone, on by default). */
  V.meSayOn = () => U.store.get('meSay', true) !== false;
  let sayState = null, sayVisit = 0;
  V.meSayLines = (uid = S.me) => {
    const s = G.of(uid);
    const sv = G.streakView ? G.streakView(uid) : { n: s.streak || 0, risk: s.atRisk };
    if (sv.n && sv.risk) return [L('صفحة واحدة النهارده وسلسلتك تكمل 🔥', 'One page today keeps your streak going 🔥', 'صفحة واحدة اليوم وتستمر سلسلتك 🔥')];
    const out = [];
    if (sv.n >= 2) out.push(L(`كمّل كده! ${L.streak(sv)} ورا بعض 🔥`, `Keep it up! ${L.streak(sv)} in a row 🔥`, `واصل! ${L.streak(sv)} على التوالي 🔥`));
    const pt = s.pagesToday || 0, pw = s.pagesWeek || 0;
    if (pt) out.push(L(`قريت ${L.count(pt, 'page')} النهارده 👏`, `${L.count(pt, 'page')} read today 👏`, `قرأت ${L.count(pt, 'page')} اليوم 👏`));
    if (pw > pt) out.push(L(`${L.count(pw, 'page')} الأسبوع ده، برافو 📖`, `${L.count(pw, 'page')} this week, well done 📖`, `${L.count(pw, 'page')} هذا الأسبوع، أحسنت 📖`));
    const near = V.badgeNear(uid);
    if (near) {
      const nm = `«${esc(L(...near.b.t))}»`;
      out.push(L(`${near.text} على ${nm} 🏅`, `${near.text} to ${nm} 🏅`, `${near.text} على ${nm} 🏅`));
    }
    if (out.length) return out;
    return [L('يلا نقرا سوا 📚', "Let's read together 📚", 'هيا نقرأ معًا 📚'), L('كل صفحة بتفرق 🌱', 'Every page counts 🌱', 'كل صفحة تصنع فرقًا 🌱'), L('كتابك مستنيك 📖', 'Your book is waiting 📖', 'كتابك ينتظرك 📖')];
  };
  const meSay = (root) => {
    if (!V.meSayOn()) return;
    const av = root.querySelector('.pf-hero.pf-mine .pf-t');
    if (!av) return;
    if (V.state !== sayState) (sayState = V.state), sayVisit++;
    const lines = V.meSayLines(S.me);
    const line = lines[U.hash(U.today() + '|' + sayVisit) % lines.length];
    const t = document.createElement('template');
    // the words are built from my own numbers and fixed text; a badge's name is escaped above
    t.innerHTML = `<p class="me-say"><span dir="auto">${line}</span></p>`;
    av.prepend(t.content.firstElementChild);
    av.closest('.pf-hero').classList.add('has-say');
  };

  /* Keep the shared profile shell; this module owns how its badge collection is presented. */
  const profileScreen = V.screens.me;
  V.screens.me = (opts = {}) => {
    const page = document.createElement('template');
    page.innerHTML = profileScreen(opts);
    const uid = opts.uid && S.members.has(opts.uid) ? opts.uid : S.me;
    if (uid === S.me) meSay(page.content);
    const groups = G.badgeGroups(G.of(uid));
    const near = V.badgeNear(uid);
    const earned = groups.filter((g) => g.top);
    const locked = groups.filter((g) => !g.top && !(near && g.g === near.g.g)).sort((a, b) => (b.next ? b.next.v / b.next.b.n : 0) - (a.next ? a.next.v / a.next.b.n : 0));
    // the closest badge takes one of «الجاية»'s three places, so the strip shows as many tiles as before
    const nL = near ? 2 : 3;
    const rest = [...earned.slice(6), ...locked.slice(nL)];
    // the strip's first tile: the next level of the closest badge, «فاضل …» under it (a dashed gold edge, n68-ie.css)
    const nearTile = near ? `<div class="bdg-grp"><div class="badges bdg-first"><button class="bdg bdg-next" data-act="badge" data-g="${esc(near.g.g)}" data-uid="${esc(uid)}" aria-label="${esc(`${L(...near.b.t)}: ${near.text}`)}">
        ${V.badgeIcon(near.b, false)}<b>${esc(L(...near.b.t))}</b><small>${esc(near.text)}</small></button></div></div>` : '';
    const card = (g) => {
      const show = g.top || g.tiers[0];
      return `<button class="bdg${g.top ? ' got' : ''}" data-act="badge" data-g="${esc(g.g)}" data-uid="${esc(uid)}">
        ${V.badgeIcon(show.b, !!g.top)}<b>${esc(L(...show.b.t))}</b>
        <small>${g.top ? esc(V.tierName(show.b.tier || 1)) : g.next ? L.of(g.next.v || 0, g.next.b.n) : ''}</small></button>`;
    };
    const grid = page.content.querySelector('.badges');
    if (grid) {
      grid.closest('.card').classList.add('badge-collection');
      /* notes67 UI climb area 7 r3 #2 (the section sits under the stats card since n68): its grid became one sliding row of
         the same tiles: «اتفتحت» and its tiles, «الجاية» and its tiles, then «اعرض الباقي ١٢» at the row's end, which
         brings the rest into the same row (it opened them under the grid) */
      /* r4 #2: a compact strip: «اتفتحت» is read out but not drawn (the head row holds the count), «الجاية» is a small
         label inside the row, between the earned tiles and the next ones (n67-me.css) */
      grid.outerHTML = `<div class="bdg-slide">${nearTile}${earned.length ? `<div class="bdg-grp"><h3 class="bdg-label vh">${L('اتفتحت', 'Earned', 'المفتوحة')}</h3><div class="badges">${earned.slice(0, 6).map(card).join('')}</div></div>` : ''}
        ${locked.length ? `<div class="bdg-grp"><h3 class="bdg-label">${L('الجاية', 'Up next', 'التالية')}</h3><div class="badges bdg-near">${locked.slice(0, nL).map(card).join('')}</div></div>` : ''}
        ${rest.length ? `<button type="button" class="bdg-more" data-act="bdg-more" aria-expanded="false">${L('اعرض الباقي', 'Show the rest', 'اعرض الباقي')} <span class="cnt">${L.num(rest.length)}</span>${icon('fwd', 'flip-rtl')}</button><div class="badges bdg-rest" hidden>${rest.map(card).join('')}</div>` : ''}</div>`;
    }
    return page.innerHTML;
  };
  /* notes67 UI climb area 7 r4 #1: my level's title takes up to two lines beside the rank pill (n67-me.css); only when
     even two lines can't hold it does the pill move down to the XP line («146 XP to level 8 🏆 Rank 1»): measured after
     each draw, on a resize and once the fonts are in */
  const fitRank = () => {
    const h = document.querySelector('#screen .pf-hero.pf-mine');
    const t = h && h.querySelector('.pf-title > b');
    if (!t || !h.querySelector('.pf-title > .pf-rank')) return;
    h.classList.remove('rk-down');
    if (t.scrollHeight > t.clientHeight + 1) h.classList.add('rk-down');
  };
  (V.after = V.after || []).push(fitRank);
  let fitQ = 0;
  addEventListener('resize', () => { cancelAnimationFrame(fitQ); fitQ = requestAnimationFrame(fitRank); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitRank);

  // «اعرض الباقي»: the rest of the medals join the row where the button was; the first of them comes into view
  V.actions['bdg-more'] = (a) => {
    const rest = a.parentElement && a.parentElement.querySelector('.bdg-rest');
    if (!rest) return;
    rest.hidden = false;
    a.hidden = true;
    a.setAttribute('aria-expanded', 'true');
    const first = rest.querySelector('.bdg');
    if (first) {
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
  };

  /* ================= reading stats ================= */

  const PERIODS = ['d30', 'w12', 'yr'];
  // pages first everywhere, the year too (owner, 2026-12-06)
  const METRICS = { d30: ['pages', 'time'], w12: ['pages', 'time'], yr: ['pages', 'books'] };
  // the card opens on 30 days and pages each time the app starts (owner, 2026-12-06: it kept the year and books); a
  // choice holds while the app is open
  let period = 'd30';
  let metric = 'pages';
  let sel = -1; // the bar tapped (its readout shows instead of the total)
  let selUid = null;

  const lf = {};
  const dfmt = (opts) => {
    const k = L.lang() + L.digits() + JSON.stringify(opts);
    lf[k] = lf[k] || new Intl.DateTimeFormat(L.lang() === 'en' ? 'en-GB' : L.digits() === 'latn' ? 'ar-EG-u-nu-latn' : 'ar-EG', opts);
    return lf[k];
  };
  const monthShort = (ym) => dfmt({ month: 'short' }).format(U.parseD(ym + '-01'));
  const weekdayLong = (wd) => dfmt({ weekday: 'long' }).format(new Date(2026, 0, 4 + wd)); // 4 Jan 2026 is a Sunday
  const clampPages = (n) => Math.max(0, Math.min(2000, +n || 0));
  const clampSecs = (n) => Math.max(0, Math.min(86400, +n || 0));

  /* Finishes in a year by month (re-reads count too); 'YYYY' finishes have no month. */
  function booksByMonth(uid, year) {
    const months = new Array(12).fill(0);
    let noMonth = 0;
    const add = (f) => {
      f = String(f || '');
      if (!f.startsWith(year)) return;
      const m = +f.slice(5, 7);
      if (m >= 1 && m <= 12) months[m - 1]++;
      else noMonth++;
    };
    // notes63 B8-11: the same finishes as the year's challenge (V.finishList)
    if (V.finishList) for (const f of V.finishList(uid, year + '-01-01', year + '-12-31')) add(f);
    else for (const it of V.shelfItems(uid)) {
      if (it.status !== 'read') continue;
      add(it.finished);
      if (Array.isArray(it.reads)) for (const r of it.reads) r && add(r.finished);
    }
    return { months, noMonth };
  }

  /* All the numbers for one member (pure: also used by the tests). */
  V.readingStats = (uid) => {
    const m = S.members.get(uid) || {};
    const days = {}, secs = {};
    for (const [k, n] of Object.entries(m.days || {})) if (clampPages(n)) days[k] = clampPages(n);
    for (const [k, n] of Object.entries(m.secs || {})) if (clampSecs(n)) secs[k] = clampSecs(n);
    const s = G.of(uid);
    const today = U.today();
    const keys = Object.keys(days);
    const pages = keys.reduce((t, k) => t + days[k], 0);
    /* The numbers under the chart, over some of the days (ks). */
    const numsOf = (ks) => {
      const p = ks.reduce((t, k) => t + days[k], 0);
      // speed: only days with both pages and time recorded, and at least half an hour of them
      let tp = 0, ts = 0;
      // pages logged in a paper book have no time: out of the speed (notes67 bug climb)
      for (const k of ks) if (secs[k]) (tp += Math.max(0, days[k] - Math.max(0, +(m.pdays || {})[k] || 0))), (ts += secs[k]);
      let bestDay = null;
      for (const k of ks) if (!bestDay || days[k] > bestDay.n || (days[k] === bestDay.n && k > bestDay.k)) bestDay = { k, n: days[k] };
      const wd = new Array(7).fill(0);
      for (const k of ks) wd[U.parseD(k).getDay()] += days[k];
      const top = Math.max(...wd);
      return { avg: ks.length ? Math.round(p / ks.length) : 0, speed: ts >= 1800 && tp ? Math.round(tp / (ts / 3600)) : 0, bestDay, busiest: top ? wd.indexOf(top) : -1 };
    };
    const all = numsOf(keys);
    const { speed, bestDay, busiest } = all;
    const d30 = [];
    for (let i = 29; i >= 0; i--) {
      const k = U.addDays(today, -i);
      d30.push({ k, pages: days[k] || 0, secs: secs[k] || 0 });
    }
    const w12 = [];
    const wk = U.weekStart(today);
    for (let i = 11; i >= 0; i--) {
      const k = U.addDays(wk, -7 * i);
      let p = 0, t = 0;
      for (let d = 0; d < 7; d++) {
        const dk = U.addDays(k, d);
        p += days[dk] || 0;
        t += secs[dk] || 0;
      }
      w12.push({ k, pages: p, secs: t });
    }
    const year = today.slice(0, 4);
    const bm = booksByMonth(uid, year);
    const yr = [];
    for (let i = 0; i < 12; i++) {
      const k = year + '-' + String(i + 1).padStart(2, '0');
      let p = 0;
      for (const d of keys) if (d.startsWith(k)) p += days[d];
      yr.push({ k, pages: p, books: bm.months[i], future: k > today.slice(0, 7) });
    }
    // the same numbers for each period of the chart, so the tiles match the switch above them
    const per = {
      d30: numsOf(keys.filter((k) => k >= d30[0].k && k <= today)),
      w12: numsOf(keys.filter((k) => k >= w12[0].k && k <= today)),
      yr: numsOf(keys.filter((k) => k.startsWith(year) && k <= today)),
    };
    return {
      pages, daysRead: keys.length, avg: all.avg, speed, bestDay, per,
      streakBest: s.best || 0, busiest, d30, w12, yr, year, noMonth: bm.noMonth, booksYear: bm.months.reduce((a, b) => a + b, 0) + bm.noMonth,
    };
  };

  const valOf = (row, met) => (met === 'time' ? Math.round(row.secs / 60) : met === 'books' ? row.books : row.pages);
  const fmtVal = (row, met) => (met === 'time' ? L.duration(row.secs) : met === 'books' ? L.count(row.books, 'book') : L.count(row.pages, 'page'));
  const rowLabel = (row, per) =>
    per === 'd30' ? (row.k === U.today() ? L('النهارده', 'Today', 'اليوم') + ' • ' + L.dayShort(row.k) : L.day(row.k))
      : per === 'w12' ? (row.k === U.weekStart() ? L('الأسبوع ده', 'This week', 'هذا الأسبوع') : L(`أسبوع ${L.dayShort(row.k)}`, `Week of ${L.dayShort(row.k)}`, `أسبوع ${L.dayShort(row.k)}`))
        : L.monthYear(row.k);

  /* climb52 me-r5-3: the card's one main fact: the total's number large, its unit and words a step down (Duolingo's
     big number, small unit) */
  /* climb52 me-r7-4: in Readex Pro's heavy weights two Arabic digits touch («٢٦٦» read as one block), and Chromium
     ignores letter-spacing on Arabic-script text, digits included: a number of 2+ digits is drawn one box per digit
     with a small gap (kept left to right); the text itself is unchanged (copying it gives «٢٦٦») */
  V.digits = (s) => String(s).replace(/[\d٠-٩۰-۹][\d٠-٩۰-۹٬,.]+/g, (n) => `<span class="dg-i">${[...n].map((c) => `<i>${c}</i>`).join('')}</span>`);
  const big = (s) => String(s).replace(/[\d٠-٩۰-۹][\d٠-٩۰-۹٬,.]*/g, (n) => `<span class="n">${V.digits(n)}</span>`);
  function totalLine(st, per, met) {
    const rows = st[per];
    if (met === 'books') {
      return `<b class="mst-tot">${big(L.count(st.booksYear, 'book'))}</b>` +
        (st.noMonth ? ` <small class="mst-days">${L(`${L.num(st.noMonth)} من غير شهر`, `${st.noMonth} without a month`, `${L.num(st.noMonth)} دون شهر`)}</small>` : '');
    }
    if (met === 'time') {
      const t = rows.reduce((a, r) => a + r.secs, 0);
      return `<b class="mst-tot">${big(esc(L.duration(t)))}</b>`;
    }
    const p = rows.reduce((a, r) => a + r.pages, 0);
    let extra = '';
    if (per === 'd30') {
      const n = rows.filter((r) => r.pages).length;
      // the reading days as a quiet second fact: «٢١٥ صفحة» and «٢٤ يوم قراية» ("in 24 days" under a lit «٣٠ يوم» read as a mismatch)
      if (n) extra = ` <small class="mst-days">${L(n === 1 ? 'يوم قراية واحد' : `${L.count(n, 'day')} قراية`, `${n} reading ${n === 1 ? 'day' : 'days'}`, `${L.count(n, 'day')} من القراءة`)}</small>`;
    }
    // climb52 me-r4-4: the total is the card's headline (28px), the reading days quiet beside it
    // notes67: with a ‹, it opens what the pages are made of (pagesbreak.js)
    /* notes67 UI climb area 7 r2 #3: «٢٤ يوم قراية ›» is a small edged pill with the lip on its own line under the total
       (it read as plain text); the whole button still opens the same sheet */
    if (p && V.pagesSheet) return `<button type="button" class="pb-open" data-act="pb-stats" data-per="${per}"><b class="mst-tot">${big(L.count(p, 'page'))}</b>${extra ? `<span class="mst-dpill">${extra.trim()}${V.pbGo()}</span>` : V.pbGo()}</button>`;
    return `<b class="mst-tot">${big(L.count(p, 'page'))}</b>${extra}`;
  }

  /* notes67 «ز»: a pages bar in its books' colours (G.dayBooks: the pages first counted that day, by book); what has no
     split (days before it, books I can't see) stays the bar's grey under them. A bar with pages opens its day (or its
     week, its month) in the same sheet (data-from/to). */
  const rowRange = (r, per) => (per === 'd30' ? [r.k, r.k] : per === 'w12' ? [r.k, U.addDays(r.k, 6)] : [r.k + '-01', r.k + '-31']);
  const segsOf = (uid, from, to, v) => {
    const by = new Map();
    for (const [d, list] of G.dayBooks(uid)) if (d >= from && d <= to) for (const x of list) by.set(x.b, (by.get(x.b) || 0) + x.n);
    let left = v;
    const out = [];
    for (const [b, n] of [...by].sort((x, y) => y[1] - x[1])) {
      const m = Math.min(n, left);
      left -= m;
      if (m > 0) out.push({ b, n: m });
    }
    return out;
  };
  function chart(st, per, met, uid) {
    const rows = st[per];
    const byBook = met === 'pages' && !!(G.dayBooks && V.pagesSheet);
    const vals = rows.map((r) => valOf(r, met));
    const max = Math.max(0, ...vals);
    const color = met === 'time' ? 'jade' : met === 'books' ? 'gold' : 'lapis';
    const now = per === 'd30' ? U.today() : per === 'w12' ? U.weekStart() : U.today().slice(0, 7);
    // 30 days of pages: every bar of the top value is gold (a tie is a tie, climb52 me-p-1). climb52 me-r5-4: no number
    // over a gold bar (the gold «أحسن يوم» tile below says it); the top line's value is the chart's scale, with its unit
    const gold = per === 'd30' && met === 'pages' && max > 0 && !!st.per.d30.bestDay;
    const bars = rows
      .map((r, i) => {
        const v = vals[i];
        const h = max ? Math.max(v ? 4 : 0, Math.round((v / max) * 100)) : 0;
        const tip = `${rowLabel(r, per)}: ${fmtVal(r, met)}`;
        const rg = byBook && v ? rowRange(r, per) : null;
        const stk = rg ? segsOf(uid, rg[0], rg[1], v).map((x) => `<s style="height:${(x.n / v) * 100}%;background:${G.bookCol(x.b)}"></s>`).join('') : '';
        const bar = rg ? `<i class="pb-stk" style="height:${h}%">${stk}</i>` : `<i style="height:${h}%"></i>`;
        return `<button type="button" class="mst-bar${v ? '' : ' zero'}${r.future ? ' future' : ''}${r.k === now ? ' now' : ''}${gold && v === max ? ' best' : ''}${i === sel ? ' on' : ''}" data-act="mst-bar" data-i="${i}"${per === 'd30' ? ` data-k="${r.k}"` : ''}${rg ? ` data-from="${rg[0]}" data-to="${rg[1]}" data-lb="${esc(rowLabel(r, per))}"` : ''} data-v="${v}" data-tip="${esc(tip)}" aria-label="${esc(tip)}" ${r.future ? 'disabled' : ''}>${bar}${met === 'books' && v ? `<small>${L.num(v)}</small>` : ''}</button>`;
      })
      .join('');
    let axis;
    if (per === 'd30') axis = [L.dayShort(rows[0].k), L.dayShort(rows[15].k), L('النهارده', 'Today', 'اليوم')];
    else if (per === 'w12') axis = [L.dayShort(rows[0].k), L.dayShort(rows[6].k), L('الأسبوع ده', 'This week', 'هذا الأسبوع')];
    else axis = rows.map((r, i) => (i % 3 === 0 ? monthShort(r.k) : ''));
    const total = totalLine(st, per, met);
    const read = sel >= 0 && rows[sel] && !rows[sel].future ? esc(`${rowLabel(rows[sel], per)}: ${fmtVal(rows[sel], met)}`) : total;
    const maxLabel = max ? (met === 'time' ? L.duration(max * 60) : met === 'books' ? L.count(max, 'book') : L.count(max, 'page')) : '';
    return `<p class="mst-read" id="mst-read" aria-live="polite" data-total="${esc(total)}">${read}</p>
      <div class="mst-chart ${color}${per === 'yr' ? ' yr' : ''}" data-per="${per}">
        ${max ? `<span class="mst-max">${esc(maxLabel)}</span>` : `<span class="mst-none">${L('مفيش حاجة في الفترة دي', 'Nothing in this period', 'لا شيء في هذه الفترة')}</span>`}
        <div class="mst-bars" role="group" aria-label="${L('الأعمدة', 'Bars')}">${bars}</div>
      </div>
      <div class="mst-axis${per === 'yr' ? ' yr' : ''}">${axis.map((t) => `<span>${esc(t)}</span>`).join('')}</div>`;
  }

  function statsCard(ctx) {
    const uid = ctx.uid;
    if (uid !== selUid) (selUid = uid), (sel = -1);
    const st = V.readingStats(uid);
    const mets = METRICS[period];
    const met = mets.includes(metric) ? metric : mets[0];
    const metName = { pages: L('صفحات', 'Pages'), time: L('وقت', 'Time'), books: L('كتب', 'Books') };
    const perName = { d30: L('٣٠ يوم', '30 days', '٣٠ يومًا'), w12: L('١٢ أسبوع', '12 weeks', '١٢ أسبوعًا'), yr: L('السنة دي', 'This year', 'هذا العام') };
    const seg = (act, cur, opts, label, cls = '') => `<div class="seg sm ${cls}" role="group" aria-label="${label}">${opts.map(([k, t]) => `<button type="button" class="${cur === k ? 'on' : ''}" data-act="${act}" data-v="${k}" aria-pressed="${cur === k}">${t}</button>`).join('')}</div>`;
    /* One label of two words at most on every tile, all one width, three to a row (climb52 me-r3-1). The best day's
       date is a tap away: on the tile (and on its gold bar), in the line over the chart. */
    const nums = [];
    const pn = st.per[period] || st.per.d30; // the period chosen above: 30 days, 12 weeks or this year
    // the average is over the days read, not every day (the line over the chart says «٢٤ يوم قراية»)
    // climb52 me-r5-5: four tiles, two by two: the pages an hour is a time fact, so it takes the average's place under «وقت»
    if (met === 'time' && pn.speed) nums.push(['speed', L.num(pn.speed), L('في الساعة', 'Per hour', 'في الساعة'), L('صفحة في الساعة', 'Pages an hour', 'صفحة في الساعة')]);
    // climb52 me-r6-6: the label says what it averages over: the days read (٢١٥ ÷ ٢٤ = ٩), not every day of the period
    else nums.push(['avg', L.num(pn.avg), L('لكل يوم قراية', 'Per reading day', 'لكل يوم قراءة'), L('متوسط يوم القراية', 'Per reading day', 'متوسط يوم القراءة')]);
    if (pn.bestDay) nums.push(['best', L.num(pn.bestDay.n), L('أحسن يوم', 'Best day', 'أفضل يوم'), `${L.day(pn.bestDay.k)}: ${L.count(pn.bestDay.n, 'page')}`]);
    // the best streak lives here only (the streak tile above shows the current one); weeks when the streak is weekly
    const wk = G.streakPref && G.streakPref(uid).mode === 'week';
    const streakN = wk ? G.of(uid).bestWeekStreak || 0 : st.streakBest;
    nums.push(['streak', L.num(streakN), L('أطول سلسلة', 'Best streak', 'أطول سلسلة')]);
    // English weekday names are long («Wednesday»): the short one fits the tile
    if (pn.busiest >= 0) nums.push(['wday', esc(L.isAr() ? weekdayLong(pn.busiest) : dfmt({ weekday: 'short' }).format(new Date(2026, 0, 4 + pn.busiest))), L('أنشط يوم', 'Busiest day', 'أنشط يوم')]);
    /* ui-text r2 (me-r2-1): a page count says «صفحات» beside its number («٩ صفحات / لكل يوم قراية»: the bare «٩» left
       the unit to guess); the number itself stays alone in its <b> */
    /* ui-text r3 (me-r3-2): every count says its unit, the streak too («٢٠ يوم»; «٢٠ يومًا» in فصحى, weeks when the
       streak is weekly): the unit word of L.count, without its number (1 and 2 take the plural-free form, «١ يوم») */
    const unitOf = (n, noun) => {
      const m = n >= 3 ? n : L.isAr() ? 100 : n === 1 ? 1 : 2;
      return L.count(m, noun).replace(L.num(m), '').trim();
    };
    const unit = { avg: [pn.avg, 'page'], best: [pn.bestDay && pn.bestDay.n, 'page'], speed: [pn.speed, 'page'], streak: [streakN, wk ? 'week' : 'day'] };
    const val = (k, n) => (k in unit ? `<span class="mst-v"><b>${n}</b><i>${unitOf(unit[k][0] || 0, unit[k][1])}</i></span>` : `<b>${n}</b>`);
    const tile = ([k, n, t, full]) =>
      k === 'avg' && met === 'pages' && pn.avg && V.pagesSheet
        ? `<button type="button" class="mst-n pb-open" data-k="${k}" data-act="pb-stats" data-per="${period}" aria-label="${esc(`${t}: ${n}`)}">${val(k, n)}<small>${t}</small>${icon('fwd', 'flip-rtl mst-go')}</button>`
        : k === 'best'
        ? `<button type="button" class="mst-n best" data-k="${k}" data-act="mst-best" data-day="${esc(pn.bestDay.k)}" data-tip="${esc(full)}" aria-label="${esc(`${t}: ${full}`)}">${val(k, n)}<small>${t}</small>${icon('fwd', 'flip-rtl mst-go')}</button>`
        : `<div class="mst-n" data-k="${k}"${full ? ` title="${esc(full)}"` : ''}>${val(k, n)}<small>${t}</small></div>`;
    /* notes67 UI climb area 7 r1 #5: the measure «صفحات | وقت» is a compact segment at the end of the title row, the
       period has its own full row under it (one layout in every language; in English the two stacked into two rows) */
    return `<section class="card mst" id="me-stats" data-uid="${esc(uid)}">
      <header class="sec-h"><h2>${icon('chart')}${L('إحصائيات القراية', 'Reading stats', 'إحصاءات القراءة')}</h2>${mets.length > 1 ? seg('mst-metric', met, mets.map((k) => [k, metName[k]]), L('المقياس', 'Measure', 'المقياس'), 'mst-met') : ''}</header>
      <div class="mst-sub">${seg('mst-period', period, PERIODS.map((k) => [k, perName[k]]), L('الفترة', 'Period'), 'mst-per')}</div>
      ${chart(st, period, met, uid)}
      <div class="mst-nums">${nums.map(tile).join('')}</div>
    </section>`;
  }

  // For every member (owner, n75 review: «الكل في النسخة دي»), and kept for good («خليها على طول»): near the top
  // until the end of January, then further down, only for a reader who has a year to look back on. The trial keeps
  // its empty state within reach. Which year it plays: Wrap26Data.main.
  const trialYear = () => A.Exp?.trial();
  const yearTicket = (year, sub, act, slot) => {
    const mark = D.mark(S.me) || '🐣';
    return `<button type="button" class="hrow year-story" data-act="${act}" data-year="${year}">
      <span class="ys-ic" aria-hidden="true" style="${A.Wrap26.dawn(year)}">${A.Play ? A.Play.mascot(S.me, slot, '', mark) : esc(mark)}</span>
      <span class="ys-t"><b>${L('سنتي في القراية', 'My year in books', 'سنتي في القراءة')} ${L.num(year, { useGrouping: false })}</b><small>${sub}</small></span>
      <span class="ys-go" aria-hidden="true">${icon('play')}</span></button>`;
  };
  /* The same ticket on top of Today round the new year (owner, 2026-12-29: «مش باين ومحدش عرف إن فيه سنتي في القراية»;
     «أنا» opens from the picture, so few pass by it): from 26 December («لحد النهارده») and once more when the year is
     whole, until 15 January. Only for a year I read in. It goes once I watched it (from «أنا» too) or with its ✕, each
     for its own part of the season: `yearSeen:<me>` / V.doneRow = «2026-so» then «2026-full». */
  const yearSeason = () => {
    const t = U.today(), y = +t.slice(0, 4), d = t.slice(5);
    if (d >= '12-26') return { year: y, key: y + '-so' };
    return d <= '01-15' ? { year: y - 1, key: y - 1 + '-full' } : null;
  };
  const yearSeen = () => 'yearSeen:' + S.me;
  V.addSection('home', { order: 1, render: () => {
    const s = S.me && A.Wrap26 && A.Wrap26Data && yearSeason();
    if (!s || U.store.get(yearSeen(), '') === s.key) return '';
    const { pages } = A.Wrap26Data.get(s.year);
    if (!pages) return '';
    const n = L.count(pages, 'page', 'nom');
    const sub = s.key.endsWith('full') ? L(`السنة كملت 🎉 ${n}`, `The whole year 🎉 ${n}`, `اكتملت السنة 🎉 ${n}`) : L(`شوف حكايتك: ${n}`, `See your story: ${n}`, `شاهد حكايتك: ${n}`);
    return V.doneRow('year', s.key, yearTicket(s.year, sub, 'wrap26-home', 'year-home'));
  } });
  // An edged row with the lip, as the album's entry under it. It is a small ticket of the story itself: my character in
  // the first scene's sunrise, the year's numbers, and a gold «play» (a story starts, not another page).
  const yearStory = ({ mine }) => {
    if (!mine || !A.Wrap26 || !A.Wrap26Data) return '';
    const year = A.Wrap26Data.main(), many = A.Wrap26Data.years().length > 1;
    const { pages = 0, days = 0 } = A.Wrap26Data.get(year);
    if (!(trialYear() || U.today() < '2027-01-01' || pages)) return '';
    const sub = pages
      ? L(`${L.count(pages, 'page', 'nom')} في ${L.count(days, 'day')}`, `${L.count(pages, 'page')} on ${L.count(days, 'day')}`, `${L.count(pages, 'page', 'nom')} في ${L.count(days, 'day')}`)
      : L('حكايتك مع القراية السنة دي', 'Your reading story this year', 'حكايتك مع القراءة هذا العام');
    const row = yearTicket(year, sub, 'wrap26', 'year');
    return many ? `<div class="year-row">${row}<button type="button" class="pill lapis year-all" data-act="my-years">${L('سنواتك كلها', 'All your years', 'كل سنواتك')}${icon('fwd', 'flip-rtl')}</button></div>` : row;
  };
  /* «سنواتي في القراية»: every year I read in and this one so far, newest first, each in its own look; a tap plays it */
  const yearTiles = () => `<div class="yr-list">${A.Wrap26Data.years().map((year) => {
    const W = A.Wrap26Data, { pages, days } = W.get(year), name = L.num(year, { useGrouping: false });
    const main = pages ? L.count(pages, 'page', 'nom') : L('لسه هتبدأ', 'About to start', 'على وشك البداية');
    const more = [pages ? L(`في ${L.count(days, 'day')}`, `on ${L.count(days, 'day')}`, `في ${L.count(days, 'day')}`) : '', W.soFar(year) ? L('لحد النهارده', 'so far', 'حتى اليوم') : ''].filter(Boolean);
    return `<button type="button" class="yr-tile" data-act="wrap26" data-year="${year}" style="--sky:${W.look(year).hours.dawn.sky}" aria-label="${esc([name, main, ...more].join(' · '))}">
      ${A.Wrap26.cover(year)}<span class="yr-t"><span><b>${main}</b>${more.map((t) => `<small>${t}</small>`).join('')}</span><i class="ys-go" aria-hidden="true">${icon('play')}</i></span></button>`;
  }).join('')}</div>`;
  V.actions['my-years'] = () => {
    let drawn = yearTiles();
    V.sheet({
      title: L('سنواتي في القراية', 'My years in books', 'سنواتي في القراءة'), cls: 'years-sheet', html: drawn,
      onData: (body) => { // only when a number changed: a redraw starts the characters again
        const now = yearTiles();
        if (now !== drawn) body.innerHTML = drawn = now;
      },
    });
  };
  const yearTop = () => trialYear() || U.today() < '2027-02-01';
  V.addSection('me', { order: 1, render: ctx => yearTop() ? yearStory(ctx) : '' });
  V.addSection('me', { order: 99, render: ctx => yearTop() ? '' : yearStory(ctx) });
  V.actions.wrap26 = (el, home) => {
    const year = +el?.dataset?.year || undefined, s = yearSeason();
    return A.Wrap26.open(year).then((story) => {
      if (!story) return story;
      if (A.Use) A.Use.hit('year.open');
      if (!s || (year || A.Wrap26Data.main()) !== s.year) return story;
      U.store.set(yearSeen(), s.key);
      story.onClose = () => {
        if (home !== true) return;
        V.render(); // the ticket goes; where the story lives from now on
        U.toast(`${icon('check')}<span>${L('هتلاقيها دايمًا في صفحتك، من صورتك فوق', 'It stays on your page: tap your picture at the top', 'ستجدها دائمًا في صفحتك، من صورتك في الأعلى')}</span>`);
      };
      return story;
    });
  };
  V.actions['wrap26-home'] = (el) => V.actions.wrap26(el, true);
  V.addSection('me', { order: 20, render: statsCard });

  V.actions['mst-period'] = (a) => {
    if (period === a.dataset.v) return;
    period = a.dataset.v;
    metric = METRICS[period][0]; // a new period starts on pages
    sel = -1;
    V.render();
  };
  V.actions['mst-metric'] = (a) => {
    metric = a.dataset.v;
    sel = -1;
    V.render();
  };
  function showBar(b) {
    const card = b && b.closest('.mst');
    if (!card || b.disabled) return;
    const i = +b.dataset.i;
    const again = i === sel && b.classList.contains('on');
    sel = again ? -1 : i;
    card.querySelectorAll('.mst-bar.on').forEach((x) => x.classList.remove('on'));
    if (!again) b.classList.add('on');
    const r = card.querySelector('#mst-read');
    if (r) again ? (r.innerHTML = r.dataset.total) : (r.textContent = b.dataset.tip);
  }
  // notes67 «هـ»: a bar with pages opens its day (week, month) by book; the line over the chart says it too
  const barSheet = (b) => {
    const card = b && b.closest('.mst');
    if (!card || !b.dataset.from || !V.pagesSheet) return;
    const uid = card.dataset.uid;
    const k = b.dataset.from;
    const per = (card.querySelector('.mst-chart') || {}).dataset ? card.querySelector('.mst-chart').dataset.per : 'd30';
    const title = per === 'd30' ? `${L.weekdayLong(k)} ${L.dayShort(k)}` : b.dataset.lb || '';
    V.pagesSheet({ who: uid, from: b.dataset.from, to: b.dataset.to, oneDay: per === 'd30', title, face: uid === S.me ? '' : D.avatar(uid, 'sm') });
  };
  V.actions['mst-bar'] = (b) => {
    const again = b.classList.contains('on'); // a second tap goes back to the total, as before
    showBar(b);
    if (!again) barSheet(b);
  };
  /* the total and «لكل يوم قراية»: the period chosen, by book */
  V.actions['pb-stats'] = (a) => {
    const card = a.closest('.mst');
    if (!card) return;
    const uid = card.dataset.uid;
    const today = U.today();
    const per = a.dataset.per;
    const wk = U.weekStart(today);
    const [from, to] = per === 'w12' ? [U.addDays(wk, -77), U.addDays(wk, 6)] : per === 'yr' ? [today.slice(0, 4) + '-01-01', today.slice(0, 4) + '-12-31'] : [U.addDays(today, -29), today];
    const pn = { d30: L('٣٠ يوم', '30 days', '٣٠ يومًا'), w12: L('١٢ أسبوع', '12 weeks', '١٢ أسبوعًا'), yr: L('السنة دي', 'this year', 'هذا العام') }[per] || '';
    const title = uid === S.me ? L(`صفحاتك في ${pn}`, `Your pages in ${pn}`, `صفحاتك في ${pn}`) : L(`صفحات <bdi>${esc(D.name(uid))}</bdi> في ${pn}`, `<bdi>${esc(D.name(uid))}</bdi>'s pages in ${pn}`, `صفحات <bdi>${esc(D.name(uid))}</bdi> في ${pn}`);
    V.pagesSheet({ who: uid, from, to, title, face: uid === S.me ? '' : D.avatar(uid, 'sm') });
  };
  /* The «أحسن يوم» tile: its day in the line over the chart (and its bar lit, when the chart shows that day); again = the total. */
  V.actions['mst-best'] = (t) => {
    const card = t.closest('.mst');
    const bar = card && card.querySelector(`.mst-bar[data-k="${t.dataset.day}"]`);
    if (bar && bar.dataset.from) return V.actions['mst-bar'](bar); // notes67: its day by book
    if (bar) return showBar(bar);
    if (V.pagesSheet && metric !== 'time') {
      const uid = card.dataset.uid, k = t.dataset.day;
      return V.pagesSheet({ who: uid, from: k, to: k, oneDay: true, title: `${L.weekdayLong(k)} ${L.dayShort(k)}`, face: uid === S.me ? '' : D.avatar(uid, 'sm') });
    }
    const r = card && card.querySelector('#mst-read');
    if (!r) return;
    sel = -1;
    card.querySelectorAll('.mst-bar.on').forEach((x) => x.classList.remove('on'));
    if (r.textContent === t.dataset.tip) r.innerHTML = r.dataset.total;
    else r.textContent = t.dataset.tip;
  };
  // a mouse hovering, or a finger sliding along the bars, shows each value in passing (a tap keeps it)
  const peek = (b) => {
    const r = b && !b.disabled && b.closest('.mst') && b.closest('.mst').querySelector('#mst-read');
    if (r) r.textContent = b.dataset.tip;
  };
  const unpeek = (card) => {
    const r = card && card.querySelector('#mst-read');
    const on = card && card.querySelector('.mst-bar.on');
    if (r) on ? (r.textContent = on.dataset.tip) : (r.innerHTML = r.dataset.total); // the total carries a <small>
  };
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || !e.target.closest) return;
    const b = e.target.closest('.mst-bar');
    if (b) peek(b);
    else if (e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.mst-bar')) unpeek(e.relatedTarget.closest('.mst'));
  });
  let scrub = null;
  document.addEventListener('pointerdown', (e) => (scrub = e.pointerType !== 'mouse' && e.target.closest ? e.target.closest('.mst') : null));
  const endScrub = () => {
    if (scrub) unpeek(scrub);
    scrub = null;
  };
  document.addEventListener('pointerup', endScrub);
  document.addEventListener('pointercancel', endScrub);
  document.addEventListener('pointermove', (e) => {
    if (!scrub) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const b = el && el.closest('.mst-bar');
    if (b && scrub.contains(b)) peek(b);
  });

  /* «دفتر اقتباساتي» lives in notebook.js. */
})();
