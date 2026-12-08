#!/usr/bin/env node
/*
 * Pictures of the character picker (Settings «غيّر علامتك» and the join screen) at 360 and 412px, light and dark,
 * and the members list with the chick for members with no character (no mark, or an old plain mark ☕).
 *
 *   OUT=/tmp/chars node tests/e2e/chars-shots.js        (default tests/e2e/shots/chars)
 */
'use strict';
const fs = require('fs');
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
const OUT = process.env.OUT || path.join(H.SHOTS, 'chars');
const T = (ms) => new Promise((r) => setTimeout(r, ms));
const WIDTHS = [360, 412];
const THEMES = ['light', 'dark'];

async function setTheme(p, t) {
  await p.evaluate((t) => {
    const A = window.A;
    A.U.store.set('theme', t);
    A.V.applyTheme();
    if (document.querySelector('.shell')) A.V.render();
  }, t);
  await T(250);
}
// wait for the animations in view to be drawn (or their still emoji)
async function drawn(p) {
  await p.waitForFunction(() => [...document.querySelectorAll('.lot')].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).every((e) => e.querySelector('svg') || e.textContent), null, { timeout: 15000 }).catch(() => {});
  await T(700);
}
async function snap(p, name, sel) {
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, name + '.png');
  if (sel) await p.locator(sel).first().screenshot({ path: file });
  else await p.screenshot({ path: file });
  console.log('shot', file);
}
async function each(p, name, prep, sel) {
  for (const w of WIDTHS) {
    await p.setViewportSize({ width: w, height: sel ? 1800 : 800 }); // a whole element: tall enough that the tab bar stays under it
    for (const t of THEMES) {
      await setTheme(p, t);
      if (prep) await prep();
      await p.evaluate(() => document.querySelectorAll('.toast').forEach((t) => t.remove()));
      await drawn(p);
      await snap(p, `${name}-${w}-${t}`, sel);
    }
  }
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  try {
    const A = await H.newUser(browser, env, 'ca@test.local', { viewport: { width: 360, height: 800 } });
    const a = A.page;
    await a.fill('#cn-name', 'حلقة الشخصيات');
    await a.click('#circle-new button');
    await a.waitForSelector('#join-name', { timeout: 20000 });
    await a.fill('#join-name', 'خالو');
    await each(a, 'join', async () => {
      await a.evaluate(() => document.querySelector('#join-form .emo').scrollIntoView({ block: 'center' }));
    });
    await a.click('#join-form .emo-b[data-emo="🦁"]');
    await each(a, 'join-picked', async () => {
      await a.evaluate(() => document.querySelector('#join-form .emo').scrollIntoView({ block: 'center' }));
    });
    await a.click('#join-form button[type=submit]');
    await a.waitForSelector('.shell #screen .home', { timeout: 15000 });
    await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));

    const picker = async () => {
      await a.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
      await a.evaluate(() => window.A.V.go('settings'));
      await a.waitForSelector('details.emo-pick');
      await a.evaluate(() => {
        const d = document.querySelector('details.emo-pick');
        d.open = true;
        d.scrollIntoView({ block: 'start' });
      });
    };
    await each(a, 'settings-0', picker, 'details.emo-pick');
    await a.evaluate(() => window.A.D.addPagesToday(320));
    await a.waitForFunction(() => window.A.Play.appPages() >= 320);
    await T(2500); // the level-up and «شخصية جديدة» sheets come by themselves: let them, then close them
    await a.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
    await T(1500);
    await a.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
    await each(a, 'settings-320', picker, 'details.emo-pick');
    await each(a, 'settings-320-view', picker);

    // two more members: one with an old plain mark (☕), one with none at all
    const cid = await a.evaluate(() => window.A.P.circle().id);
    const code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
    const join = async (email, name, mark) => {
      const U = await H.newUser(browser, env, email, { url: env.siteUrl.replace(/\/?$/, '/') + '#join-' + code, viewport: { width: 360, height: 800 } });
      const p = U.page;
      await p.waitForSelector('#join-name', { timeout: 20000 });
      await p.fill('#join-name', name);
      await p.click('#join-form .emo-b[data-emo="🐢"]');
      await p.click('#join-form button[type=submit]');
      await p.waitForSelector('.shell #screen .home', { timeout: 15000 });
      const uid = await p.evaluate(() => window.A.S.me);
      await U.context.close();
      await env.fake.sql(mark ? `update public.profiles set data = jsonb_set(data, '{emoji}', to_jsonb($2::text)), updated_at = now() where user_id = $1` : `update public.profiles set data = data - 'emoji', updated_at = now() where user_id = $1`, mark ? [uid, mark] : [uid]);
      return uid;
    };
    await join('cb@test.local', 'سارة', '☕');
    await join('cc@test.local', 'منى', '');
    await a.reload({ waitUntil: 'load' });
    await a.waitForSelector('.shell #screen', { timeout: 20000 });
    await a.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
    await T(2500);
    await a.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
    await each(a, 'members', async () => {
      await a.evaluate(() => window.A.V.go('circle', { seg: 'members' }));
      await a.waitForSelector('.playc');
      await a.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
      await a.evaluate(() => window.scrollTo(0, 0));
    });
    await each(a, 'members-list', async () => {
      await a.evaluate(() => window.A.V.go('circle', { seg: 'members' }));
      await a.waitForSelector('.playc');
      await a.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
      await a.evaluate(() => document.querySelector('section.card.members').scrollIntoView({ block: 'center' }));
    });
  } finally {
    await browser.close();
    await env.stop();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
