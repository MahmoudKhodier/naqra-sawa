#!/usr/bin/env node
/*
 * The circle's owner leaves (owner's ask, 2026-12-03): Settings › الحلقة shows «اخرج منها» to the owner too; it asks
 * «مين يمسك الحلقة بعدك؟» (admins first, then who joined first; the first one «مقترح»), a confirm names who takes
 * it, then the server hands it over (transfer_ownership) and the owner leaves (leave_circle). Alone in the circle,
 * there is no one to hand it to: a message, nothing changes. A member still leaves as before.
 *
 *   node tests/e2e/leave-owner.js          (pictures in tests/e2e/shots/leave-owner, or SHOTS_DIR)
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
const OUT = process.env.SHOTS_DIR ? path.resolve(process.env.SHOTS_DIR) : path.join(H.SHOTS, 'leave-owner');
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
async function pic(p, name) {
  fs.mkdirSync(OUT, { recursive: true });
  await T(400);
  await p.screenshot({ path: path.join(OUT, name + '.png') });
}

(async () => {
  const env = await H.start();
  const browser = await chromium.launch();
  const VP = { allRead: false, viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 };
  const SITE = env.siteUrl.replace(/\/?$/, '/');
  const signIn = async (mail, url) => {
    const ctx = await H.newContext(browser, VP);
    const p = H.attachErrors(await ctx.newPage());
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForSelector('#auth-mail', { timeout: 15000 });
    await p.fill('#auth-mail', mail);
    await p.click('#auth-email button[type=submit]');
    await p.waitForSelector('#auth-otp', { timeout: 15000 });
    await p.fill('#auth-otp', '123456');
    await p.click('#auth-code button[type=submit]');
    return p;
  };
  const joinForm = async (q, name) => {
    await q.waitForSelector('#join-name', { timeout: 20000 });
    await q.fill('#join-name', name);
    await q.click('#join-form button[type=submit]');
    await q.waitForSelector('.shell #screen', { timeout: 15000 });
    await q.evaluate(() => window.A.Goals && (window.A.Goals.off = true));
  };
  const circleSettings = async (p) => {
    await p.evaluate(() => window.A.V.sheets.slice().forEach((s) => s.close()));
    await T(300);
    await p.evaluate(() => window.A.V.go('settings', { g: 'circle' }));
    await p.waitForSelector('#screen [data-act="leave-circle"]', { timeout: 10000 });
  };
  const ids = {};
  const rolesById = async (cid) => {
    const rows = await env.fake.sql('select user_id, role from public.circle_members where circle_id = $1', [cid]);
    const out = {};
    for (const [n, id] of Object.entries(ids)) out[n] = (rows.find((r) => r.user_id === id) || {}).role || null;
    return out;
  };
  const until = async (fn, what, ms = 12000) => {
    const t0 = Date.now();
    let v;
    while (Date.now() - t0 < ms) {
      v = await fn();
      if (v.ok) return v;
      await T(250);
    }
    throw new Error('timed out: ' + what + ' ' + JSON.stringify(v));
  };
  let a, b, c, cid, code;
  try {
    await step('1. The owner sees «اخرج منها»; it asks who takes the circle (the admin first, «مقترح»)', async () => {
      const A0 = await H.newUser(browser, env, 'lo-owner@test.local', VP);
      a = A0.page;
      await a.fill('#cn-name', 'حلقة الخروج');
      await a.click('#circle-new button');
      await joinForm(a, 'منى');
      cid = await a.evaluate(() => window.A.P.circle().id);
      code = (await env.fake.sql('select invite_code from public.circles where id = $1', [cid]))[0].invite_code;
      b = await signIn('lo-sara@test.local', `${SITE}#join-${code}`);
      await joinForm(b, 'سارة');
      c = await signIn('lo-hoda@test.local', `${SITE}#join-${code}`);
      await joinForm(c, 'هدى');
      ids['منى'] = await a.evaluate(() => window.A.S.me);
      ids['سارة'] = await b.evaluate(() => window.A.S.me);
      ids['هدى'] = await c.evaluate(() => window.A.S.me);
      // هدى joined after سارة but is an admin: she comes first
      await a.evaluate(async (uid) => {
        await window.A.P.setRole(window.A.P.circle().id, uid, 'admin');
        await window.A.P.resync();
      }, ids['هدى']);
      await a.waitForFunction(() => window.A.P.memberRoles().length === 3 && window.A.P.memberRoles().some(([, r]) => r === 'admin'), null, { timeout: 10000 });
      await circleSettings(a);
      await a.click('#screen [data-act="leave-circle"]');
      await a.waitForSelector('.menu-sheet .mi.heir', { timeout: 5000 });
      const rows = await a.$$eval('.menu-sheet .mi.heir', (els) => els.map((e) => e.textContent.replace(/\s+/g, ' ').trim()));
      const all = await a.evaluate(() => document.body.textContent);
      assert(/مين يمسك الحلقة بعدك/.test(all), 'no title');
      assert(rows.length === 2, 'rows: ' + rows.join(' | '));
      assert(/هدى/.test(rows[0]) && /مشرف/.test(rows[0]) && /مقترح/.test(rows[0]), 'first: ' + rows[0]);
      assert(/سارة/.test(rows[1]) && !/مقترح/.test(rows[1]), 'second: ' + rows[1]);
      await pic(a, '1-who-takes-it');
      return rows.join(' | ');
    });

    await step('2. Picking سارة (not the suggested one): a confirm names her, then she owns it and منى is out', async () => {
      await a.click('.menu-sheet .mi.heir:has-text("سارة")');
      await a.waitForSelector('[data-yes]', { timeout: 5000 });
      const lead = await a.$eval('[data-yes]', (e) => e.parentElement.parentElement.textContent);
      assert(/سارة/.test(lead) && /هتتسلّم/.test(lead), 'confirm: ' + lead.slice(0, 160));
      await pic(a, '2-confirm');
      await a.click('[data-yes]');
      const r = await until(async () => {
        const r = await rolesById(cid);
        return { ok: !r['منى'] && r['سارة'] === 'owner', r };
      }, 'سارة owner, منى out');
      assert(r.r['هدى'] === 'admin', JSON.stringify(r.r));
      const owners = (await env.fake.sql("select count(*)::int n from public.circle_members where circle_id = $1 and role = 'owner'", [cid]))[0].n;
      assert(owners === 1, 'owners: ' + owners);
      // the new owner's app follows
      await b.waitForFunction(() => window.A.P.role() === 'owner', null, { timeout: 15000 });
      return JSON.stringify(r.r);
    });

    await step('3. A member still leaves with one confirm (no picker)', async () => {
      await circleSettings(c);
      await c.click('#screen [data-act="leave-circle"]');
      await c.waitForSelector('[data-yes]', { timeout: 5000 });
      assert(!(await c.$('.menu-sheet .mi.heir')), 'a member got the picker');
      await c.click('[data-yes]');
      await until(async () => {
        const r = await rolesById(cid);
        return { ok: !r['هدى'] && r['سارة'] === 'owner', r };
      }, 'هدى out');
    });

    await step('4. Alone in the circle: a message, the owner stays', async () => {
      await b.waitForFunction(() => window.A.P.memberRoles().length === 1, null, { timeout: 15000 });
      await circleSettings(b);
      await b.click('#screen [data-act="leave-circle"]');
      await b.waitForSelector('#toasts .toast:has-text("لوحدك")', { timeout: 5000 });
      assert(!(await b.$('.menu-sheet .mi.heir')), 'a picker opened');
      assert(!(await b.$('[data-yes]')), 'a confirm opened');
      await T(600);
      const r = await rolesById(cid);
      assert(r['سارة'] === 'owner', JSON.stringify(r));
    });

    await step('5. No console errors', async () => {
      const errs = [...(a.__errors || []), ...(b.__errors || []), ...(c.__errors || [])].filter((e) => !/favicon|fonts|404/.test(e));
      assert(!errs.length, errs.slice(0, 4).join(' | '));
    });
  } finally {
    await browser.close();
    await env.stop();
  }
  const f = results.filter((x) => x === 'FAIL').length;
  console.log(`\n==== leave-owner: ${results.length - f}/${results.length} passed`);
  process.exit(f ? 1 : 0);
})();
