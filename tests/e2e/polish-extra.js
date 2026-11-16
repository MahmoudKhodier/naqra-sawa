'use strict';
// New frames start at 200. The legacy sequence (including its lettered inserts) stays untouched.
const orientations = ['upright', 'sideways'];
const readerKinds = ['tools', 'highlight-made', 'note', 'contents', 'notes', 'eye', 'menu', 'heading', 'book', 'zoom'];
const READER = orientations.flatMap((o) => readerKinds.map((k) => `reader-use-${o}-${k}`));
const EXTRA_READER = [...orientations.map((o) => `reader-use-${o}-highlight-tool`), 'reader-use-sideways-typing-reply', 'reader-use-sideways-typing-note'];
// Typing sideways with the Android keyboard up: the window is the strip above the keyboard (844×160)
const KEYBOARD_UP = { width: 844, height: 160 };
const STRESS = ['stress-book-title', 'stress-race-15', 'stress-board-15', 'stress-members-15', 'stress-progress-15', 'stress-plan-calendar', 'stress-plan-list', 'stress-news-long', 'stress-news-reply', 'stress-reader-long', 'stress-reader-reply', 'stress-notebook-many'];
const STATES = ['state-reader-preparing', 'state-reader-no-file', 'state-offline-reaction', 'state-upload-failed', 'state-signin-error', 'state-invite-invalid'];
const catalog = { reader: [...READER, ...EXTRA_READER], stress: STRESS, states: STATES };
const numbers = Object.fromEntries([...READER, ...STRESS, ...STATES, ...EXTRA_READER].map((n, i) => [n, 200 + i]));

async function readerOpen(C, p, id, orientation = 'upright', page = 17) {
  await C.closeAll(p);
  await p.setViewportSize(orientation === 'sideways' ? { width: 844, height: 390 } : { width: 390, height: 844 });
  await p.evaluate(([id, page]) => {
    const { U, R } = window.A;
    U.store.del('zoom:' + id);
    U.store.del('rdLandBook');
    U.store.set('hdOn', true);
    U.store.del('rdThemeSet');
    U.store.set('rdMarks', 'all');
    U.store.set('readerPrefs', { ...U.store.get('readerPrefs', {}), paged: false, zoom: 1 });
    return R.open(id, { page });
  }, [id, page]);
  await p.waitForSelector(`.pg[data-p="${page}"] canvas`, { timeout: 30000 });
  await C.T(650);
  await p.evaluate(() => window.A.R._dock(true));
  await p.mouse.move(15, 15);
}

async function addHighlight(C, p) {
  const before = await p.evaluate(() => [...window.A.S.notes.keys()]);
  const line = await p.evaluate(async () => {
    const { R } = window.A;
    const ls = await R._lines(17);
    const line = ls.find((l) => l.t > 0.27 && l.b < 0.34);
    if (!line) throw new Error('Fixture has no candidate text line');
    R.goToY(17, Math.max(0, line.t - 0.09));
    return line;
  });
  await C.T(300);
  await C.click(p, '#reader [data-tool="hl"]');
  await C.T(350); // the instruction changes the dock geometry, especially in English
  const box = await p.locator('.pg-ov[data-p="17"]').boundingBox();
  const right = box.x + box.width * (line.x1 - 0.03), left = box.x + box.width * (line.x0 + 0.03);
  const points = [[right, box.y + box.height * line.t], [left, box.y + box.height * line.t]];
  const hits = await p.evaluate((points) => points.map(([x, y]) => document.elementFromPoint(x, y)?.outerHTML.slice(0, 240)), points);
  const available = await p.evaluate((points) => points.map(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.pg-ov[data-p="17"]')), points);
  if (!available.some(Boolean)) throw new Error('Tool UI covers both ends of the text line: ' + JSON.stringify({ points, hits }));
  // The hint can cover one end (notably in English landscape). Start on exposed words; pointer capture
  // then keeps the same real drag on the PDF. Never dispatch synthetic drawing events through an overlay.
  const start = available[0] ? right : left, end = available[0] ? left : right;
  await p.mouse.move(start, box.y + box.height * line.t);
  await p.mouse.down();
  await p.mouse.move(end, box.y + box.height * line.b, { steps: 8 });
  await p.mouse.up();
  try { await p.waitForSelector('#nk-text', { timeout: 8000 }); }
  catch (e) {
    const state = await p.evaluate(() => ({ viewport: [innerWidth, innerHeight], mode: document.querySelector('#reader .rd')?.dataset.mode,
      page: document.querySelector('.pg-ov[data-p="17"]')?.getBoundingClientRect().toJSON(), sheet: document.querySelector('.sheet')?.textContent.slice(0, 100) }));
    throw new Error('Highlight drag did not open its composer: ' + JSON.stringify({ line, box, hits, state }));
  }
  await p.fill('#nk-text', 'سطر ظلّلته دلوقتي — A freshly highlighted line');
  await p.click('.sheet-wrap.in [data-save]');
  await p.waitForFunction((ids) => [...window.A.S.notes.keys()].some((id) => !ids.includes(id)), before);
  const id = await p.evaluate((ids) => [...window.A.S.notes.keys()].find((id) => !ids.includes(id)), before);
  try { await p.waitForSelector(`.pg[data-p="17"] .hlb[data-nid="${id}"]`, { timeout: 8000 }); }
  catch (e) {
    const state = await p.evaluate((id) => ({ note: window.A.S.notes.get(id), marks: window.A.U.store.get('rdMarks'),
      highlights: [...document.querySelectorAll('.pg[data-p="17"] .hlb')].map((n) => n.dataset.nid) }), id);
    throw new Error('Saved highlight was not rendered: ' + JSON.stringify(state));
  }
  return id;
}

async function reader(C, p, S) {
  for (const o of orientations) for (const k of [...readerKinds, 'highlight-tool']) {
    const name = `reader-use-${o}-${k}`;
    if (!C.selected(name)) continue;
    let highlight;
    await C.view(p, name, async () => {
      await readerOpen(C, p, S.B1, o);
      if (k === 'highlight-made') highlight = await addHighlight(C, p);
      if (k === 'highlight-tool') await C.click(p, '#reader [data-tool="hl"]');
      if (k === 'note') {
        await p.evaluate(() => window.A.V.openNote('pn13'));
        await C.sheetUp(p);
      }
      if (k === 'contents' || k === 'notes') {
        await C.click(p, '#reader [data-act="panel"]');
        await p.waitForSelector('#rd-panel:not([hidden])');
        await C.click(p, `#rd-panel [data-act="ptab"][data-tab="${k === 'contents' ? 'toc' : 'notes'}"]`);
      }
      if (k === 'eye') { await C.click(p, '#rd-eye'); await p.waitForSelector('#rd-mk:not([hidden])'); }
      if (k === 'menu') { await C.click(p, '#reader .rd-top [data-act="more"]'); await C.sheetUp(p); }
      if (k === 'heading') {
        await p.evaluate((bookId) => {
          window.A.U.store.set('hdOn', true);
          window.A.R.goToY(17, 0.27);
          window.A.Hd.edit({ bookId, page: 17, y: 0.355, text: 'بيت الحكمة والترجمة' });
        }, S.B1);
        await C.sheetUp(p, o === 'sideways' ? '.sheet-wrap.side .hd-lv' : '.sheet-wrap.in .hd-lv');
      }
      if (k === 'book') await p.evaluate(() => window.A.R._paged(true));
      if (k === 'zoom') await p.evaluate(() => window.A.R._zoom(window.A.R._zoomNow() * 1.5));
      await C.T(400);
    }, { number: numbers[name], group: 'reader', reader: true, keep: true });
    if (highlight) await p.evaluate((id) => window.A.D.del('notes/' + id), highlight);
  }
  for (const k of ['typing-reply', 'typing-note']) {
    const name = `reader-use-sideways-${k}`;
    if (!C.selected(name)) continue;
    await C.view(p, name, async () => {
      await readerOpen(C, p, S.B1, 'sideways');
      if (k === 'typing-reply') {
        await p.evaluate(() => window.A.V.openNote('pn13'));
        await C.sheetUp(p);
        await p.click('.nt .composer textarea');
        await p.keyboard.type('أنا رأيي حاشية ابن عابدين، وكمان');
      } else {
        await p.evaluate((bookId) => window.A.U.store.del(`draft:nk:${bookId}:17`), S.B1); // a draft from the last language's shot
        await p.evaluate((bookId) => window.A.V.composeNote({ bookId, page: 17, rect: { x: 0.2, y: 0.3, w: 0.5, h: 0.03 }, crop: null }), S.B1);
        await C.sheetUp(p);
        await p.click('[data-kind="note"]');
        await p.click('#nk-text');
        await p.keyboard.type('الفكرة دي حلوة، محتاجين نرجع لها');
      }
      await p.setViewportSize(KEYBOARD_UP);
      await C.T(500);
    }, { number: numbers[name], group: 'reader', reader: true, keep: true });
    await p.setViewportSize({ width: 844, height: 390 });
  }
  await C.closeAll(p);
  await p.setViewportSize({ width: 390, height: 844 });
}

async function seedStress(C, browser, env, S) {
  const p = S.p;
  const cid = await p.evaluate(() => window.A.P.circle().id);
  // Fixture-only SQL keeps ten more authenticated phones from running timers/realtime during a review.
  // These are real members/profiles, not DOM-only names. Their progress is read through the normal sync.
  for (let i = 0; i < 10; i++) {
    const uid = `00000000-0000-4000-8000-${String(i + 101).padStart(12, '0')}`;
    await env.fake.sql('insert into auth.users (id, email) values ($1, $2)', [uid, `stress-${i}@polish.local`]);
    await env.fake.sql('insert into public.circle_members (circle_id, user_id) values ($1, $2)', [cid, uid]);
    const data = { nick: `القارئ عبد الرحمن محمد محمود صاحب الاسم الطويل ${i + 1} — Alexandria Reading Circle`, emoji: '🦉', days: { '2026-11-15': i + 1 } };
    await env.fake.sql('insert into public.profiles (user_id, data) values ($1, $2) on conflict (user_id) do update set data = excluded.data', [uid, JSON.stringify(data)]);
    await env.fake.sql('insert into public.docs (circle_id, col, id, data) values ($1, $2, $3, $4)', [cid, 'prog', `${S.B1}~${uid}`, JSON.stringify({ b: S.B1, u: uid, last: i + 1, seen: [[1, i + 1]], done: {} })]);
  }
  await p.evaluate(async () => {
    await window.A.D.updateMe(() => ({ nick: 'محمود عبد الرحمن محمد صاحب الاسم الطويل جدًا — A very long member name' }));
    await window.A.P.resync();
  });
  await p.waitForFunction(() => window.A.S.members.size === 15, null, { timeout: 20000 });
  await p.evaluate(async ({ LONG, B1 }) => {
    const { D, S, U, V } = window.A;
    const wirds = Array.from({ length: 90 }, (_, i) => ({ id: 'sw' + i, n: i + 1, from: i * 4 + 1, to: i * 4 + 4, start: U.addDays(U.today(), i - 35), due: U.addDays(U.today(), i - 35) }));
    // The 360-page book is metadata-only: its plan needs no PDF and the no-file state is real.
    await D.set('books/polishstress', { title: 'رحلة طويلة جدًا في تاريخ القراءة والكتب والمكتبات والهوامش والحوار بين الأصدقاء — TheUnexpectedlyLongUnbrokenBookTitleThatMustFitOnASmallPhoneWithoutLosingItsMeaning', author: 'الأستاذ الدكتور عبد الرحمن محمد محمود عبد الله صاحب المؤلفات الكثيرة — Professor Alexandra Montgomery-Wellington', pages: 360, lang: 'ar', parts: [], wirds, status: 'reading', addedBy: S.me, addedAt: U.nowIso() });
    await D.set('notes/polish-long', { b: B1, page: 12, by: S.me, kind: 'note', text: LONG + '\n\n' + LONG + '\nhttps://example.test/VeryLongUnbrokenReadingCircleReferenceWithoutConvenientSpaces123456789', rect: { x: 0.4, y: 0.4, w: 0, h: 0 }, at: U.nowIso(), likes: {}, replies: { long: { by: S.me, text: LONG + '\n\n' + LONG, at: U.nowIso() } } });
    for (let i = 0; i < 70; i++) await D.set('notes/polish-nb-' + i, { b: 'polishstress', by: S.me, page: i * 4 + 1, kind: i % 2 ? 'quote' : 'note', text: `ملاحظة دفتر ${i + 1}: ` + LONG.slice(0, 180), at: new Date(Date.now() - (i + 1) * 36e5).toISOString(), rect: null, likes: {}, replies: {} });
    V.render();
  }, { LONG: C.LONG, B1: S.B1 });
}

async function stress(C, p, S) {
  const tabs = () => p.evaluate(() => window.__ps.toTop(document.querySelector('.bookpage .tabs')));
  const at = (selector) => p.locator(selector).first().evaluate((e) => e.scrollIntoView({ block: 'start' }));
  for (const name of STRESS) {
    if (!C.matchesGroup(name)) continue;
    await C.view(p, name, async () => {
      switch (name) {
        case 'stress-book-title':
          await p.evaluate(() => window.A.U.store.set('planView', 'list'));
          await C.go(p, 'book-polishstress', { tab: 'plan' }); break;
        case 'stress-race-15':
          await C.go(p, 'home');
          await C.click(p, '[data-act="race-tab"][data-t="all"]');
          if (await p.$('[data-act="race-more"]')) await C.click(p, '[data-act="race-more"]');
          await at('.race'); break;
        case 'stress-board-15': await C.go(p, 'circle', { seg: 'board' }); await at('.cweek'); break;
        case 'stress-members-15': await C.go(p, 'circle', { seg: 'members' }); break;
        case 'stress-progress-15': await C.go(p, 'book-' + S.B1, { tab: 'people' }); await tabs(); break;
        case 'stress-plan-calendar':
          await p.evaluate(() => window.A.U.store.set('planView', 'cal'));
          await C.go(p, 'book-polishstress', { tab: 'plan' }); await tabs(); break;
        case 'stress-plan-list':
          await p.evaluate(() => window.A.U.store.set('planView', 'list'));
          await C.go(p, 'book-polishstress', { tab: 'plan' }); await tabs();
          if (await p.$('[data-act="plan-all"]')) await C.click(p, '[data-act="plan-all"]');
          break;
        case 'stress-news-long': await C.go(p, 'circle'); await at('.ncard [data-nid="polish-long"]'); break;
        case 'stress-news-reply': await C.go(p, 'circle'); await p.evaluate(() => window.A.V.openNote('polish-long')); await C.sheetUp(p); await at('.sheet .replies'); break;
        case 'stress-reader-long': case 'stress-reader-reply':
          await readerOpen(C, p, S.B1, 'upright', 12);
          await p.evaluate(() => window.A.V.openNote('polish-long')); await C.sheetUp(p);
          if (name.endsWith('reply')) await at('.sheet .replies');
          break;
        case 'stress-notebook-many': await C.go(p, 'quotes', { v: 'all', q: 'ملاحظة دفتر' }); break;
      }
      await C.T(400);
    }, { number: numbers[name], group: 'stress', pages: /race|board|members|progress|calendar|plan-list|notebook/.test(name), max: 3 });
  }
}

async function states(C, browser, env, S, lang) {
  const p = S.p;
  for (const name of STATES) {
    if (!C.selected(name)) continue;
    let q = p, context, route, release;
    const cleanup = async () => {
      if (release) {
        await q.evaluate(() => { window.__reviewRelease(); window.A.R.openPdf = window.__reviewPdf; });
        await q.waitForSelector('.pg[data-p="17"] canvas', { timeout: 30000 });
        release = false;
      }
      if (route) { await q.unroute(route); route = null; }
      if (q.__polishOffline) {
        await q.evaluate(() => { window.A.U.store.del('rxQueue:' + window.A.S.me); });
        await q.context().setOffline(false);
        q.__polishOffline = false;
      }
      q.__polishExpected = [];
    };
    try {
      if (name === 'state-signin-error' || name === 'state-invite-invalid') {
        context = await C.H.newContext(browser, C.VP);
        await context.addInitScript(C.INIT);
        q = await context.newPage();
        await q.goto(env.siteUrl);
        await q.waitForSelector('#auth-mail');
        await q.evaluate((lang) => window.A.L.set(lang), lang);
        await q.reload();
        await q.waitForSelector('#auth-mail');
      }
      await C.view(q, name, async () => {}, {
        number: numbers[name], group: 'states', keep: true, transient: true, wait: 100,
        // Trigger separately for each theme: toasts and error screens must not expire between frames.
        each: async () => {
          await C.closeAll(q);
          if (name === 'state-reader-preparing') {
            await q.evaluate((id) => {
              const R = window.A.R;
              window.__reviewPdf = R.openPdf;
              const gate = new Promise((r) => { window.__reviewRelease = r; });
              R.openPdf = async (...args) => { await gate; return window.__reviewPdf(...args); };
              void R.open(id, { page: 17 });
            }, S.B1);
            await q.waitForSelector('#rd-load:not([hidden])');
            release = true;
          } else if (name === 'state-reader-no-file') {
            await q.evaluate((id) => { void window.A.R.open(id); }, S.B3);
            await q.waitForSelector('#rd-load .err');
          } else if (name === 'state-offline-reaction') {
            await C.go(q, 'book-' + S.B1, { tab: 'notes' });
            await q.locator('.rxp[data-rx-id="pn13"]').scrollIntoViewIfNeeded();
            q.__polishOffline = true;
            await q.context().setOffline(true);
            await q.locator('.rxp[data-rx-id="pn13"]').click();
            await q.waitForSelector('#toasts .toast.in');
            await q.waitForFunction(() => (window.A.U.store.get('rxQueue:' + window.A.S.me, []) || []).length > 0);
          } else if (name === 'state-upload-failed') {
            await C.go(q, 'books');
            await C.click(q, '[data-act="add-book"]');
            await q.setInputFiles('#ab-file', C.PDF);
            await q.waitForSelector('#ab-form');
            route = '**/storage/v1/object/books/**';
            q.__polishExpected.push('/storage/v1/object/books/');
            await q.route(route, (r) => r.request().method() === 'POST' ? r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: 'Review fixture: upload unavailable', statusCode: '503' }) }) : r.fallback());
            await q.click('#ab-form button.btn.big');
            await q.waitForSelector('.sheet .err-t');
          } else if (name === 'state-signin-error') {
            if (await q.$('[data-auth="back"]')) await C.click(q, '[data-auth="back"]');
            await q.fill('#auth-mail', `state-${lang}@polish.local`);
            await q.click('#auth-email button[type=submit]');
            await q.waitForSelector('#auth-otp');
            q.__polishExpected.push('/auth/v1/verify');
            await q.fill('#auth-otp', '000000');
            await q.click('#auth-code button[type=submit]');
            await q.waitForSelector('#auth-err:not([hidden])');
          } else if (name === 'state-invite-invalid') {
            if (await q.$('#auth-mail')) {
              await q.fill('#auth-mail', `invalid-${lang}@polish.local`);
              await q.click('#auth-email button[type=submit]');
              await q.waitForSelector('#auth-otp');
              await q.fill('#auth-otp', '123456');
              await q.click('#auth-code button[type=submit]');
              await q.waitForSelector('#cn-name');
            }
            q.__polishExpected.push('/rest/v1/rpc/join_circle');
            await q.evaluate(() => { location.hash = 'join-deadbeef0000'; });
            await q.waitForSelector('#toasts .toast.in');
          }
        },
        after: cleanup,
      });
    } finally {
      await cleanup();
      if (context) await context.close();
      else await C.closeAll(q);
    }
  }
}
module.exports = { catalog, numbers, reader, stress, states, seedStress };
