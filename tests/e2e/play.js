#!/usr/bin/env node
/*
 * Play: animated characters opened by pages read in the app, «ورقات», throwing things at a friend (who sees it
 * once as a scene), the weekly boss card with its replay, the animated reaction bar in the reader.
 *
 *   node tests/e2e/play.js
 */
'use strict';
const path = require('path');
const { execSync } = require('child_process');
const H = require('./harness');

function loadPlaywright() {
  try {
    return require('playwright');
  } catch (e) {
    return require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
  }
}
const { chromium } = loadPlaywright();
const PDF = path.join(H.FIXTURES, 'arabic-40.pdf');
const T = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
async function step(name, fn) {
  const t0 = Date.now();
  try {
    const d = await fn();
    results.push('PASS');
    console.log(`PASS  ${name}  (${Date.now() - t0} ms)${d ? '  — ' + d : ''}`);
  } catch (e) {
    results.push('FAIL');
    console.log(`FAIL  ${name}\n      ${String((e && e.message) || e).split('\n').slice(0, 5).join('\n      ')}`);
  }
}
const assert = (c, m) => {
  if (!c) throw new Error(m);
};
async function until(p, what, fn, arg, timeout = 10000) {
  try {
    await p.waitForFunction(fn, arg, { timeout, polling: 100 });
  } catch (e) {
    throw new Error('timed out waiting for: ' + what);
  }
}
const closeAll = async (p) => {
  await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
  await T(300);
};

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  let a, b, bookId, aUid, bUid;
  try {
    await step('Two members with animated characters', async () => {
      const A = await H.newUser(browser, env, 'pa@test.local', { viewport: { width: 390, height: 844 } });
      a = A.page;
      await a.fill('#cn-name', 'حلقة اللعب');
      await a.click('#circle-new button');
      await a.waitForSelector('#join-name', { timeout: 20000 });
      await a.fill('#join-name', 'خالو');
      await a.click('#join-form button[type=submit]');
      await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await a.locator('[data-act="add-book"]:visible').first().click();
      await a.setInputFiles('#ab-file', PDF);
      await a.waitForSelector('#ab-form', { timeout: 30000 });
      await a.click('#ab-form button.btn.big');
      await a.waitForSelector('#pl-form', { timeout: 30000 });
      await a.click('#pl-form .row-btns.end > .btn:last-child');
      await a.waitForFunction(() => [...window.A.S.books.values()].some((x) => (x.wirds || []).length));
      bookId = await a.evaluate(() => [...window.A.S.books.keys()][0]);
      const cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const B = await H.newUser(browser, env, 'pb@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 } });
      b = B.page;
      await b.waitForSelector('#join-name', { timeout: 20000 });
      await b.fill('#join-name', 'سارة');
      await b.click('#join-form button[type=submit]');
      await b.waitForSelector('.shell #screen .home', { timeout: 15000 });
      await until(a, 'two members', () => window.A.S.members.size === 2);
      aUid = await a.evaluate(() => window.A.S.me);
      bUid = await b.evaluate(() => window.A.S.me);
      for (const [pg, e] of [[a, '🦁'], [b, '🐢']]) {
        await pg.evaluate((x) => { window.A.Goals && (window.A.Goals.off = true); return window.A.D.updateMe(() => ({ emoji: x })); }, e);
      }
      await until(a, 'marks', () => [...window.A.S.members.values()].every((m) => m.emoji));
    });

    await step('«ورقات»: one per page read in the app; the friend\'s character is animated', async () => {
      await a.evaluate(() => window.A.D.addPagesToday(10));
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle', { seg: 'members' }));
      await a.waitForSelector('.playc');
      await until(a, '10 sheets', () => /١٠/.test(document.querySelector('.playc .coins').textContent));
      await until(a, 'animated friend', (u) => !!document.querySelector(`.playc .tf[data-to="${u}"] .lot svg`), bUid, 15000);
    });

    await step('My «ورقات» in «حصيلتك» (the top bar pill); «العب بيها» goes to the members', async () => {
      await a.evaluate(() => window.A.V.go('home'));
      await a.waitForSelector('#hud [data-act="hud-sheet"]');
      await a.click('#hud [data-act="hud-sheet"]');
      await a.waitForSelector('.hud-sheet .hs-tile.hs-coins .coins-h');
      assert(/١٠/.test(await a.textContent('.hud-sheet .hs-tile.hs-coins')), 'not 10 in «حصيلتك»');
      await a.click('.hud-sheet .coins-h');
      await a.waitForSelector('.playc');
      await a.waitForFunction(() => !document.querySelector('.hud-sheet'));
      // the bar keeps one height, and my name stays clear of the pill — on a phone with bigger text (Android's font
      // size), a long name and a three-digit streak
      const h0 = await a.$eval('#hud', (e) => e.getBoundingClientRect().height);
      await a.evaluate(() => { document.documentElement.style.fontSize = '125%'; document.querySelector('#hud .hud-t').textContent = 'عبد الرحمن الشرقاوي الكبير'; const b = document.querySelector('#hud .hchip.flame b'); if (b) b.textContent = '٢٨٤'; });
      const clash = await a.evaluate(() => {
        const nm = document.querySelector('#hud .hud-t').getBoundingClientRect();
        return [...document.querySelectorAll('#hud .hud-stats, #hud .hud-bell')].some((c) => { const r = c.getBoundingClientRect(); return r.left < nm.right - 1 && r.right > nm.left + 1; });
      });
      const h1 = await a.$eval('#hud', (e) => e.getBoundingClientRect().height);
      await a.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
      await H.shot(a, 'play-hud-big');
      if (clash) console.log(await a.evaluate(() => [...document.querySelectorAll('#hud .hud-t, #hud .hud-stats, #hud .hud-bell')].map((e) => e.className + ' ' + Math.round(e.getBoundingClientRect().left) + '-' + Math.round(e.getBoundingClientRect().right)).join(' | ')));
      await a.evaluate(() => { document.documentElement.style.fontSize = ''; document.getElementById('hud').dataset.rtH = ''; window.A.V.render(); });
      assert(!clash, 'my name runs under the pill');
      assert(Math.abs(h1 - h0) < 1, `the bar changed height: ${h0} → ${h1}`);
      await a.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
      await H.shot(a, 'play-hud');
    });

    await step('Throwing a tomato at Sara costs 2 sheets; Sara sees it once as a scene, sad', async () => {
      await b.evaluate(() => {
        window.__caps = [];
        window.__splat = false;
        new MutationObserver(() => {
          const c = document.querySelector('.pl-sc-cap');
          if (c && c.textContent && window.__caps[window.__caps.length - 1] !== c.textContent) window.__caps.push(c.textContent);
          if (document.querySelector('.pl-stage.pl-squish .pl-splat, .pl-stage.pl-sad .pl-splat')) window.__splat = true;
        }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });
      });
      await a.click('.playc [data-act="throw-pick"][data-it="tomato"]');
      await a.click(`.playc .tf[data-to="${bUid}"]`);
      await until(a, 'saved', () => [...window.A.S.throws.values()].some((t) => t.it === 'tomato'));
      // the list re-draws once the throw is saved: the splat stays on Sara's character, the one underneath hidden
      await T(400);
      assert(await a.$('.pl-stage.pl-squish .pl-splat, .pl-stage.pl-sad .pl-splat'), 'no splat on the character after the save');
      assert(await a.$eval(`.playc .tf[data-to="${bUid}"] .tf-st`, (e) => e.style.visibility === 'hidden'), 'the character under the effect is not hidden');
      await H.shot(a, 'play-splat');
      await until(a, 'effect over', () => !document.querySelector('.pl-stage'), null, 6000);
      await until(a, '8 sheets', () => window.A.Play.coins() === 8);
      await until(b, 'arrived', () => window.A.S.throws.size === 1);
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('home'));
      await b.evaluate(() => window.A.V.celebrate());
      await b.waitForSelector('.pl-scene', { timeout: 8000 });
      await until(b, 'caption', () => window.__caps.some((c) => /طماطماية/.test(c)), null, 8000);
      await until(b, 'sad', () => window.__splat, null, 6000);
      await H.shot(b, 'play-scene');
      await b.waitForSelector('.pl-sc-acts:not([hidden]) [data-back]', { timeout: 8000 });
      await b.click('.pl-sc-acts [data-ok]');
      // once: not again
      await b.evaluate(() => window.A.V.celebrate());
      await T(1200);
      assert(!(await b.$('.pl-scene')), 'the scene came again');
      const inbox = await b.evaluate(() => window.A.V.inboxItems().some((x) => x.kind === 'throw'));
      assert(inbox, 'not in «الجديد ليك»');
    });

    await step('The throw sheet: 25 things, the friendly ones then the pranks under two headings, five a row; ⚡ ☕ drawn in colour (U+FE0F)', async () => {
      await closeAll(a);
      await a.evaluate((u) => window.A.Play.throwSheet(u), bUid);
      await a.waitForSelector('.ts .throw-items .ti');
      const r = await a.evaluate(() => {
        const tiles = [...document.querySelectorAll('.ts .throw-items .ti')];
        // circle-r2-7: two groups (friendly first, then pranks), each in rows of five with a shorter last row
        const groups = [...document.querySelectorAll('.ts .ts-g')].map((gr) => {
          const ts = [...gr.querySelectorAll('.ti')];
          const rows = new Map();
          for (const t of ts) { const y = Math.round(t.getBoundingClientRect().top); rows.set(y, (rows.get(y) || 0) + 1); }
          return { head: (gr.querySelector('.ts-h') || {}).textContent || '', moods: ts.map((t) => window.A.Play.item(t.dataset.it)[4]), rows: [...rows.values()] };
        });
        const g = (id) => document.querySelector(`.ts [data-it="${id}"] .ti-e`).textContent;
        return { n: tiles.length, groups, zap: g('zap') === '⚡️', coffee: g('coffee') === '☕️', egg: g('egg') === '🥚', names: tiles.every((t) => t.querySelector('.ti-n').textContent.trim()) };
      });
      assert(r.n === 25, 'things: ' + r.n);
      assert(r.groups.length === 2 && /حاجات حلوة/.test(r.groups[0].head) && /مقالب/.test(r.groups[1].head), 'groups: ' + JSON.stringify(r.groups.map((x) => x.head)));
      assert(r.groups[0].moods.every((m) => m === 'happy') && r.groups[1].moods.every((m) => m === 'sad'), 'friendly first, pranks after');
      for (const gr of r.groups) assert(gr.rows.slice(0, -1).every((x) => x === 5) && gr.rows[gr.rows.length - 1] <= 5, 'rows: ' + gr.rows.join(','));
      assert(r.zap && r.coffee && r.egg, 'glyphs ' + JSON.stringify(r));
      assert(r.names, 'a thing without its name');
      // the members' strip slides and fades at its edge
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('circle', { seg: 'members' }));
      await a.waitForSelector('.playc .throw-items');
      const s = await a.$eval('.playc .throw-items', (e) => ({ slides: e.scrollWidth > e.clientWidth + 40, mask: getComputedStyle(e).maskImage || getComputedStyle(e).webkitMaskImage }));
      assert(s.slides && /gradient/.test(s.mask), 'strip ' + JSON.stringify(s));
      await H.shot(a, 'play-strip');
    });

    await step('The egg, the crown and the UFO from the sheet: their effects on the copy, the count and the unaffordable ones follow, all end cleanly', async () => {
      const eggReqs = [];
      a.on('request', (q) => { if (/anim\/1f95a/.test(q.url())) eggReqs.push(q.url()); });
      // Sara has a sheet open meanwhile, so her scene waits and shows all three together (the next step)
      await b.evaluate(() => window.A.V.sheet({ title: 'x', html: '<p>x</p>' }));
      await closeAll(a);
      await a.evaluate((u) => window.A.Play.throwSheet(u), bUid);
      await a.waitForSelector('.ts .ts-n');
      assert(/٨/.test(await a.textContent('.ts .ts-n')), 'not 8 sheets at the start: ' + (await a.textContent('.ts .ts-n')));
      await a.click('.ts [data-it="egg"]');
      await until(a, 'the egg on the character', () => !!document.querySelector('.pl-stage.pl-squish .pl-egg, .pl-stage.pl-sad .pl-egg'), null, 4000);
      await until(a, 'the count follows the throw (6)', () => /٦/.test(document.querySelector('.ts .ts-n').textContent), null, 6000);
      await T(900);
      await H.shot(a, 'play-egg');
      await a.click('.ts [data-it="crown"]');
      await until(a, 'the crown on the head', () => !!document.querySelector('.pl-stage .pl-crown'), null, 4000);
      // one copy at a time: the egg's went when the crown came
      assert((await a.$$('.pl-stage')).length === 1, 'two copies of the character');
      await until(a, '3 left, the UFO (3) still payable', () => /٣/.test(document.querySelector('.ts .ts-n').textContent) && !document.querySelector('.ts [data-it="ufo"]').classList.contains('poor'), null, 6000);
      await a.click('.ts [data-it="ufo"]');
      await until(a, 'the beam lifts it', () => !!document.querySelector('.pl-stage.pl-abduct .pl-beam'), null, 4000);
      await until(a, 'none left: every thing greyed', () => /٠/.test(document.querySelector('.ts .ts-n').textContent) && [...document.querySelectorAll('.ts .ti')].every((b) => b.classList.contains('poor')), null, 6000);
      await until(a, 'the effects end cleanly', () => !document.querySelector('.pl-stage, .pl-ov, .pl-float') && document.querySelector('.ts-to .pl-st').style.visibility !== 'hidden', null, 7000);
      const saved = await a.evaluate(() => [...window.A.S.throws.values()].filter((t) => t.by === window.A.S.me).map((t) => `${t.it}:${t.e}:${t.p}:${t.m}`).sort());
      assert(['crown:👑:3:happy', 'egg:🥚:2:sad', 'ufo:🛸:3:sad'].every((x) => saved.includes(x)), 'saved ' + saved.join(' '));
      assert(!eggReqs.length, 'the egg asked for an animation Noto does not have');
      // a thing from a newer app: drawn and counted from what the throw says, a name-less line, a plain effect
      const u = await a.evaluate(() => {
        const P = window.A.Play;
        const el = document.querySelector('.ts-to .pl-st');
        P.effect(el, 'rocket', null, null, { e: '🚀', p: 3, m: 'sad' });
        return { full: P.item('rocket', { e: '🚀', p: 9, m: 'sad' }).join(','), bare: P.item('rocket').join(','), name: P.itemName('rocket') };
      });
      assert(u.full === 'rocket,🚀,3,gen,sad' && u.bare === 'rocket,🎁,1,gen,happy' && u.name === '', 'unknown ' + JSON.stringify(u));
      await until(a, 'its effect ends', () => !document.querySelector('.pl-stage'), null, 6000);
    });

    await step('Sara sees the egg, the crown and the UFO as a scene, with their names; «ردّ» opens the sheet; «الجديد ليك» lists them', async () => {
      await until(b, 'arrived', () => window.A.S.throws.size === 4);
      await b.evaluate(() => {
        window.__caps = [];
        window.__fx = {};
        new MutationObserver(() => {
          for (const k of ['pl-egg', 'pl-crown', 'pl-beam']) if (document.querySelector('.pl-stage .' + k)) window.__fx[k] = true;
        }).observe(document.body, { childList: true, subtree: true });
      });
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('home'));
      await b.evaluate(() => window.A.V.celebrate());
      await b.waitForSelector('.pl-scene', { timeout: 8000 });
      await b.waitForSelector('.pl-sc-acts:not([hidden]) [data-back]', { timeout: 20000 });
      const fx = await b.evaluate(() => window.__fx);
      assert(fx['pl-egg'] && fx['pl-crown'] && fx['pl-beam'], 'effects in the scene: ' + JSON.stringify(fx) + ' ' + (await b.evaluate(() => window.__caps.join(' | '))) + ' / ' + (b.__errors || []).join(';'));
      const caps = await b.evaluate(() => window.__caps.join(' | '));
      assert(/بيضة في الوش/.test(caps) && /طبق طاير/.test(caps), 'captions: ' + caps);
      await b.click('.pl-sc-acts [data-back]');
      await b.waitForSelector('.sheet .ts .throw-items');
      assert((await b.$$('.sheet .ts .ti')).length === 25, 'the sheet from «ردّ»');
      await closeAll(b);
      const lines = await b.evaluate(() => window.A.V.inboxItems().filter((x) => x.kind === 'throw').length);
      assert(lines === 4, 'inbox lines ' + lines);
    });

    await step('Throwing back is free of the opt-out; turning it off stops it', async () => {
      await b.evaluate(() => window.A.D.updateMe(() => ({ noThrows: true })));
      await until(a, 'flag', (u) => !!(window.A.S.members.get(u) || {}).noThrows, bUid);
      assert(!(await a.evaluate((u) => window.A.Play.canThrowAt(u), bUid)), 'still throwable');
      await b.evaluate(() => window.A.D.updateMe(() => ({ noThrows: false })));
    });

    await step('A character opens at 30 pages read in the app', async () => {
      assert(!(await a.evaluate(() => window.A.Play.unlocked('🐝'))), '🐝 open at 10 pages');
      await a.evaluate(() => { window.A.U.store.set('charsSeen:' + window.A.S.me, []); window.A.Goals.off = false; });
      await a.evaluate(() => window.A.D.addPagesToday(25));
      await until(a, 'open', () => window.A.Play.unlocked('🐝'));
      await closeAll(a);
      await a.evaluate(() => window.A.V.celebrate());
      await a.waitForSelector('.sheet .unlock-big', { timeout: 6000 });
      await closeAll(a);
      await a.evaluate(() => (window.A.Goals.off = true));
      // Goodreads or paper pages don't count: only members/<uid>.days
      const pages = await a.evaluate(() => window.A.Play.appPages());
      assert(pages === 35, 'pages ' + pages);
    });

    await step('A tap on a locked character in Settings only says when it opens: my own stays lit', async () => {
      await closeAll(a);
      const mine = await a.evaluate(() => (window.A.S.members.get(window.A.S.me) || {}).emoji);
      await a.evaluate(() => window.A.V.go('settings'));
      await a.waitForSelector('details.emo-pick');
      await a.evaluate(() => (document.querySelector('details.emo-pick').open = true));
      const locked = await a.evaluate(() => { const x = document.querySelector('.emo-chars .emo-b.locked'); return x && x.dataset.emo; });
      assert(locked, 'no locked character to tap');
      // the tap and a look right after it (a re-draw of Settings would hide what the tap did)
      const st = await a.evaluate((e) => {
        document.querySelector(`.emo-chars .emo-b.locked[data-emo="${e}"]`).click();
        return { lockedOn: document.querySelector(`.emo-chars .emo-b[data-emo="${e}"]`).classList.contains('on'), on: [...document.querySelectorAll('.emo-chars .emo-b.on')].map((x) => x.dataset.emo) };
      }, locked);
      await until(a, 'the lock toast', () => [...document.querySelectorAll('.toast')].some((t) => /بيتفتح/.test(t.textContent)), null, 4000);
      assert(!st.lockedOn && st.on.length === 1 && st.on[0] === mine, 'after the tap: ' + JSON.stringify(st) + ' mine ' + mine);
      assert((await a.evaluate(() => (window.A.S.members.get(window.A.S.me) || {}).emoji)) === mine, 'my mark changed');
    });

    await step('The weekly boss: opening it replays the week — full health, then everyone hits once, smallest hit first', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('home'));
      await b.evaluate(() => window.A.D.addPagesToday(20));
      await until(a, 'pages arrived', (u) => window.A.G.weekPagesOf(u).pages === 20, bUid);
      const hp = await a.evaluate(() => window.A.Play.boss().hp);
      assert(hp === 300 - 55, 'hp ' + hp);
      await a.evaluate(() => {
        window.__dmg = [];
        window.__hp0 = null;
        new MutationObserver((ms) => {
          for (const m of ms) for (const n of m.addedNodes) {
            if (n.classList && n.classList.contains('ar-dmg')) window.__dmg.push(n.textContent);
            if (n.classList && n.classList.contains('ar-replay') && window.__hp0 == null) window.__hp0 = document.querySelector('.cweek.boss .ar-hp b').textContent;
          }
        }).observe(document.body, { childList: true, subtree: true });
      });
      await a.evaluate(() => window.A.V.go('circle', { seg: 'board' }));
      await a.waitForSelector('.cweek.boss .arena');
      await a.waitForSelector('.ar-replay', { timeout: 8000 });
      await until(a, 'monster', () => !!document.querySelector('.cweek.boss .ar-mon .lot svg'), null, 15000);
      await T(900);
      await H.shot(a, 'play-boss');
      await until(a, 'replay done', () => !window.A.Play._replaying(), null, 10000);
      const r = await a.evaluate(() => ({ dmg: window.__dmg, hp0: window.__hp0 }));
      assert(/٣٠٠ من ٣٠٠/.test(r.hp0), 'did not start at full health: ' + r.hp0);
      assert(r.dmg.length === 2 && /٢٠/.test(r.dmg[0]) && /٣٥/.test(r.dmg[1]), 'order: ' + JSON.stringify(r.dmg));
      const t = await a.textContent('.cweek.boss .ar-hp b');
      assert(/٢٤٥/.test(t), 'health after: ' + t);
      // leaving for another tab mid-replay stops it: nothing of the arena on «الأعضاء», nothing flying
      await a.evaluate(() => window.A.V.go('home'));
      await a.evaluate(() => window.A.V.go('circle', { seg: 'board' }));
      await a.waitForSelector('.ar-replay', { timeout: 8000 });
      await T(500);
      await a.evaluate(() => window.A.V.go('circle', { seg: 'members' }));
      await T(400);
      const left = await a.evaluate(() => ({ arena: !!document.querySelector('#screen .arena'), fx: document.querySelectorAll('.boss-fx').length, replaying: window.A.Play._replaying() }));
      await T(1200);
      const later = await a.evaluate(() => document.querySelectorAll('.boss-fx, .pl-fly').length);
      assert(!left.arena && !left.replaying && !later, 'the replay went on on another tab: ' + JSON.stringify(left) + ' flying ' + later);
      await a.evaluate(() => window.A.V.go('circle', { seg: 'board' }));
      await a.waitForSelector('.ar-replay', { timeout: 8000 });
      await until(a, 'replay done', () => !window.A.Play._replaying() && !document.querySelector('.ar-replay'), null, 10000);
      // data coming in re-draws the screen: no second replay
      await b.evaluate(() => window.A.D.addPagesToday(1));
      await until(a, 'arrived', (u) => window.A.G.weekPagesOf(u).pages === 21, bUid);
      await T(600);
      assert(!(await a.$('.ar-replay')), 'replayed on a re-draw');
      // a milestone («أول مرة!») waits for the replay to end, then shows: close it first
      await T(800);
      await closeAll(a);
      // the ranking's «كل الوقت» / «الأسبوع ده»: switched in place — no replay, the page stays where it was
      await a.$eval('.board', (e) => e.scrollIntoView({ block: 'center' }));
      await T(300);
      const y0 = await a.evaluate(() => (document.getElementById('screen') || document.scrollingElement).scrollTop || window.scrollY);
      await a.click('.board [data-act="board"][data-m="all"]');
      await a.waitForSelector('.board [data-m="all"].on');
      await T(500);
      const y1 = await a.evaluate(() => (document.getElementById('screen') || document.scrollingElement).scrollTop || window.scrollY);
      assert(!(await a.$('.ar-replay')) && !(await a.evaluate(() => window.A.Play._replaying())), 'the boss replayed on switching the ranking');
      assert(Math.abs(y1 - y0) < 5 && y0 > 50, `the page moved: ${y0} → ${y1}`);
      await a.click('.board [data-act="board"][data-m="week"]');
      await a.waitForSelector('.board [data-m="week"].on');
      assert(!(await a.$('.ar-replay')), 'replayed on switching back');
      return r.dmg.join(' → ');
    });

    await step('A «first time» or level-up sheet waits for the boss replay and its «beaten» moment', async () => {
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('home'));
      await a.evaluate(() => (window.A.Goals.off = false));
      await until(a, 'firsts initialised', () => !!(window.A.S.priv && window.A.S.priv.firsts && window.A.S.priv.firsts._since), null, 15000);
      await T(1500);
      await closeAll(a);
      const goal0 = await a.evaluate(async () => {
        const { D, S, V, Play } = window.A;
        const g = (S.circle || {}).weeklyGoal || 300;
        await D.set('meta/circle', Object.assign({}, V.clean(S.circle), { weeklyGoal: Math.max(10, Play.boss().total - 5) }));
        return g;
      });
      await until(a, 'boss beaten', () => window.A.Play.boss().dead);
      await T(1500);
      await closeAll(a); // a level-up from the boss's XP, shown here on «اليوم»
      await a.evaluate(() => window.A.V.go('circle', { seg: 'board' }));
      await a.waitForSelector('.ar-replay', { timeout: 8000 });
      // my first cheer, in the middle of the replay: its «أول مرة!» sheet waits
      await a.evaluate((u) => window.A.V.poke(u, 'cheer', { quiet: true }), bUid);
      const seen = await a.evaluate(async () => {
        const out = { overBoss: 0, busyMs: 0 };
        const t0 = Date.now();
        while (Date.now() - t0 < 15000) {
          const busy = window.A.Play.busy();
          if (busy) out.busyMs = Date.now() - t0;
          if (busy && document.querySelector('.sheet.celebrate')) out.overBoss++;
          if (!busy && Date.now() - t0 > 1500) break;
          await new Promise((r) => setTimeout(r, 100));
        }
        return out;
      });
      assert(!seen.overBoss, 'a celebration sheet popped over the boss: ' + JSON.stringify(seen));
      assert(seen.busyMs > 3000, 'the «beaten» moment did not hold: ' + JSON.stringify(seen));
      await until(a, 'the first shows after', () => !!document.querySelector('.sheet .first-celeb[data-first="cheer"]'), null, 12000);
      await closeAll(a);
      await a.evaluate(async (g) => {
        const { D, S, V } = window.A;
        window.A.Goals.off = true;
        await D.set('meta/circle', Object.assign({}, V.clean(S.circle), { weeklyGoal: g }));
      }, goal0);
      await until(a, 'boss back', () => !window.A.Play.boss().dead);
      await T(800);
      await closeAll(a);
      return JSON.stringify(seen);
    });

    await step('The newer badges: boss slayer, a good friend\'s gifts and pranks, reactions, characters', async () => {
      const r = await a.evaluate(() => {
        const s = window.A.G.of(window.A.S.me);
        const has = (id) => s.badges.find((x) => x.b.id === id);
        return { boss: s.bossWins, pranks: s.pranks, chars: s.chars, groups: ['gold', 'boss', 'bigchest', 'gifts', 'pranks', 'reacts', 'chars', 'offread'].every((g) => window.A.G.BADGE_GROUPS.some((x) => x.g === g)), chars1: !!(has('chars15') && has('chars15').got), chars2: !!(has('chars20') && has('chars20').got) };
      });
      assert(r.groups, 'a group is missing');
      assert(r.pranks === 3, 'pranks ' + r.pranks); // the tomato, the egg, the UFO (the crown is a gift)
      // 16 open from the start + 🤓 10, 🐤 15, 🍉 20, 🐝 30, 🐞 35 at 35 pages: the first level (20), not the second (28)
      assert(r.chars === 21 && r.chars1 && !r.chars2, 'characters ' + JSON.stringify(r));
      return JSON.stringify(r);
    });

    await step('The reaction bar in the reader: animated emoji', async () => {
      await closeAll(b);
      await b.evaluate((id) => window.A.R.open(id, { page: 2 }), bookId);
      await until(b, 'reader', () => window.A.R.isOpen() && document.querySelector('.pg canvas'), null, 20000);
      await T(500);
      const box = await b.$eval('.pg[data-p="2"]', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.max(r.top, 120) + 80 }; });
      await b.mouse.move(box.x, box.y);
      await b.mouse.down();
      await T(650);
      await b.waitForSelector('#rx-bar .rx-i .lot svg', { timeout: 8000 });
      // all ten animate, the three newer ones (😭 🤔 🤲) from their own files in anim/
      await until(b, 'ten animated', () => document.querySelectorAll('#rx-bar .rx-i .lot svg').length === 10, null, 8000);
      // slide to 🔥 and let go
      const f = await b.$eval('#rx-bar .rx-i[data-e="🔥"]', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await b.mouse.move(f.x, f.y, { steps: 6 });
      await T(150);
      await b.mouse.up();
      await until(b, 'saved', () => [...window.A.S.reacts.values()].some((r) => r.e === '🔥'));
      await b.evaluate(() => window.A.R.close(true));
    });

    await step('Animated emoji: a failed fetch is tried again on the next draw; coming back to the app plays only the ones on screen', async () => {
      await closeAll(a);
      const code = '1f42c'; // 🐬: shown nowhere else in this suite
      let blocked = 0;
      const handler = (route) => (blocked++, route.abort());
      await a.route('**/anim/' + code + '.json', handler);
      const put = (key, top) =>
        a.evaluate(([code, key, top]) => {
          let box = document.getElementById('lot-t-' + key);
          if (box) box.remove();
          box = document.createElement('div');
          box.id = 'lot-t-' + key;
          box.style.cssText = `position:fixed;top:${top}px;left:10px;width:60px;height:60px;z-index:99`;
          box.innerHTML = `<i class="lot" style="display:block;width:60px;height:60px" data-lot="${code}" data-fb="🐬" data-key="${key}"></i>`;
          document.body.appendChild(box);
          window.A.Lot.mount(box);
        }, [code, key, top]);
      await put('t1', 100);
      await until(a, 'the still emoji (offline)', () => { const e = document.querySelector('#lot-t-t1 .lot'); return e && e.textContent === '🐬' && !e.classList.contains('lot-wait'); });
      assert(blocked >= 1, 'the fetch was not tried');
      await a.unroute('**/anim/' + code + '.json', handler);
      await put('t1', 100); // the next draw of the same screen
      await until(a, 'animated once back online', () => !!document.querySelector('#lot-t-t1 .lot svg'), null, 8000);
      // one on screen, one far below it
      await put('t2', 4000);
      await until(a, 'the one below drawn', () => !!document.querySelector('#lot-t-t2 .lot svg'), null, 8000);
      await until(a, 'the one below paused', () => { const r = document.querySelector('#lot-t-t2 .lot')._lot; return r && r.anim && r.anim.isPaused; });
      const after = await a.evaluate(async () => {
        const flip = (h) => {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
          document.dispatchEvent(new Event('visibilitychange'));
        };
        flip(true);
        await new Promise((r) => setTimeout(r, 100));
        flip(false);
        await new Promise((r) => setTimeout(r, 300));
        delete document.hidden;
        const st = (k) => document.querySelector('#lot-t-' + k + ' .lot')._lot.anim.isPaused;
        return { on: st('t1'), off: st('t2') };
      });
      assert(after.on === false, 'the one on screen did not play again: ' + JSON.stringify(after));
      assert(after.off === true, 'the one off screen plays after coming back: ' + JSON.stringify(after));
      await a.evaluate(() => document.querySelectorAll('[id^="lot-t-"]').forEach((e) => e.remove()));
      return JSON.stringify(after);
    });

    await step('62 characters, each with its animation; the join screen offers the 16 open ones; ladder ones play', async () => {
      const r = await a.evaluate(async () => {
        const P = window.A.Play;
        const codes = P.CHARS.map(([e]) => window.A.Lot.code(e));
        const bad = [];
        for (const c of codes) {
          const res = await fetch('anim/' + c + '.json');
          const j = res.ok ? await res.json() : null;
          if (!j || !(j.layers || []).length) bad.push(c);
        }
        return { n: P.CHARS.length, free: window.A.V.firstMarks().length, bad, sorted: P.CHARS.every((c, i, l) => !i || l[i - 1][1] <= c[1]), phoenix: window.A.Lot.code('🐦‍🔥'), still: P.stillOf('🍩') };
      });
      assert(r.n === 62 && r.free === 16 && r.sorted, JSON.stringify(r));
      assert(!r.bad.length, 'no animation for ' + r.bad.join(', '));
      assert(r.phoenix === '1f426_200d_1f525' && r.still > 0, JSON.stringify(r));
      // in Settings: 🤓 (10 pages) and 🐞 (35) are open and drawn by the player; the locked 🐦‍🔥 is a still frame
      await closeAll(a);
      await a.evaluate(() => window.A.V.go('settings'));
      await a.waitForSelector('details.emo-pick');
      for (const e of ['🤓', '🐞', '🐦‍🔥']) {
        await a.evaluate((e) => { const d = document.querySelector('details.emo-pick'); d.open = true; document.querySelector(`.emo-chars .emo-b[data-emo="${e}"]`).scrollIntoView({ block: 'center' }); }, e);
        await until(a, e + ' animated', (e) => !!document.querySelector(`.emo-chars .emo-b[data-emo="${e}"] .lot svg`), e, 10000);
      }
      const st = await a.evaluate(() => ({ nerd: !document.querySelector('.emo-chars .emo-b[data-emo="🤓"]').classList.contains('locked'), bird: document.querySelector('.emo-chars .emo-b[data-emo="🐦‍🔥"]').classList.contains('locked') }));
      assert(st.nerd && st.bird, JSON.stringify(st));
      // five tiles a row on a phone, each 44px or more
      const row = await a.evaluate(() => {
        const ts = [...document.querySelectorAll('.emo-chars:not(.emo-locked) .emo-b')].slice(0, 6).map((t) => t.getBoundingClientRect());
        return { perRow: ts.filter((t) => Math.abs(t.top - ts[0].top) < 2).length, w: Math.min(...ts.map((t) => t.width)), h: Math.min(...ts.map((t) => t.height)) };
      });
      assert(row.perRow === 5 && row.w >= 44 && row.h >= 44, 'tiles ' + JSON.stringify(row));
    });

    let cUid;
    await step('The chick for members with no character: no mark at all, or an old plain mark (☕); never written for them', async () => {
      await closeAll(a);
      // Sara's old plain mark, from before characters
      await b.evaluate(() => window.A.D.updateMe(() => ({ emoji: '☕' })));
      await until(a, 'Sara ☕', (u) => (window.A.S.members.get(u) || {}).emoji === '☕', bUid);
      // Mona joins, and her mark is cleared behind her (an old app's member with a letter)
      const cid = await a.evaluate(() => window.A.P.circle().id);
      const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      const C = await H.newUser(browser, env, 'pc@test.local', { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 390, height: 844 } });
      await C.page.waitForSelector('#join-name', { timeout: 20000 });
      await C.page.fill('#join-name', 'منى');
      await C.page.click('#join-form .emo-b[data-emo="🐢"]');
      await C.page.click('#join-form button[type=submit]');
      await C.page.waitForSelector('.shell #screen .home', { timeout: 15000 });
      cUid = await C.page.evaluate(() => window.A.S.me);
      await C.context.close();
      await env.fake.sql(`update public.profiles set data = data - 'emoji', updated_at = now() where user_id = $1`, [cUid]);
      for (const p of [a, b]) {
        await p.reload({ waitUntil: 'load' });
        await p.waitForSelector('.shell #screen', { timeout: 20000 });
        await p.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
      }
      await until(a, 'Mona with no mark', (u) => window.A.S.members.has(u) && !window.A.S.members.get(u).emoji, cUid, 15000);
      await closeAll(a);
      // the members list: the chick for both, my own lion stays
      await a.evaluate(() => window.A.V.go('circle', { seg: 'members' }));
      await a.waitForSelector('section.card.members');
      const marks = await a.evaluate((uids) => uids.map((u) => { const e = document.querySelector(`section.card.members [data-uid="${u}"] .av`); return e ? e.textContent.trim() : null; }), [aUid, bUid, cUid]);
      assert(marks[0] === '🦁' && marks[1] === '🐣' && marks[2] === '🐣', 'members list ' + JSON.stringify(marks));
      // «ارمي حاجة»: the friends' characters are the animated chick
      await until(a, 'animated chicks', (uids) => uids.every((u) => !!document.querySelector(`.playc .tf[data-to="${u}"] .lot[data-lot="1f423"]`)), [bUid, cUid], 10000);
      // Sara's own top bar and her picker: the chick, chosen, and no «old mark» line; her ☕ stays in the data
      await closeAll(b);
      await b.evaluate(() => window.A.V.go('home'));
      await b.waitForSelector('#hud .hud-me .av');
      assert((await b.textContent('#hud .hud-me .av')).trim() === '🐣', 'top bar ' + (await b.textContent('#hud .hud-me .av')));
      await b.evaluate(() => window.A.V.go('settings'));
      await b.waitForSelector('details.emo-pick');
      const pk = await b.evaluate(() => ({ on: [...document.querySelectorAll('.emo-chars .emo-b.on')].map((x) => x.dataset.emo), old: !!document.querySelector('.emo-old') }));
      assert(pk.on.length === 1 && pk.on[0] === '🐣' && !pk.old, 'picker ' + JSON.stringify(pk));
      // a tap on the chick that already shows changes nothing in the data
      await b.evaluate(() => { document.querySelector('details.emo-pick').open = true; document.querySelector('.emo-chars .emo-b[data-emo="🐣"]').click(); });
      await T(1500);
      const rows = await env.fake.sql(`select user_id::text as u, data->>'emoji' as e from public.profiles where user_id = any($1::uuid[])`, [[bUid, cUid]]);
      const em = Object.fromEntries(rows.map((x) => [x.u, x.e]));
      assert(em[bUid] === '☕' && em[cUid] == null, 'marks written for others: ' + JSON.stringify(em));
    });

    await step('Mona\'s own phone saves the chick once, as her mark was empty', async () => {
      const C = await H.newUser(browser, env, 'pc@test.local', { viewport: { width: 390, height: 844 } });
      await C.page.waitForSelector('.shell #screen', { timeout: 20000 });
      await C.page.waitForSelector('#hud .hud-me .av', { timeout: 15000 });
      const top = (await C.page.textContent('#hud .hud-me .av')).trim();
      assert(top === '🐣', 'Mona\'s top bar ' + top);
      let e = null;
      for (let i = 0; i < 40 && e !== '🐣'; i++) {
        await T(250);
        e = ((await env.fake.sql(`select data->>'emoji' as e from public.profiles where user_id = $1`, [cUid]))[0] || {}).e;
      }
      await C.context.close();
      assert(e === '🐣', 'Mona\'s mark ' + e);
      const sara = ((await env.fake.sql(`select data->>'emoji' as e from public.profiles where user_id = $1`, [bUid]))[0] || {}).e;
      assert(sara === '☕', 'Sara\'s old mark ' + sara);
    });

    await step('No console errors', async () => {
      const errs = [...(a.__errors || []), ...(b.__errors || [])].filter((e) => !/favicon|fonts|404|1f42c/.test(e)); // 1f42c: blocked on purpose (offline emoji)
      assert(!errs.length, errs.slice(0, 4).join('\n'));
    });
  } finally {
    await browser.close();
    await env.stop();
    const fail = results.filter((r) => r === 'FAIL').length;
    console.log(`\n==== ${results.length - fail} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
  }
})();
