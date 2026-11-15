'use strict';
const fs = require('fs');
const path = require('path');

// Freeze the calendar instant. Date.now keeps monotonic elapsed time: freezing it deadlocks the
// reader's post-long-press click guard (lpAt), idle timers and zoom/retrim guards.
// No existing suite installs a clock in the harness. Use one shared reference day here.
const CLOCK = process.env.CLOCK || '2026-11-15T10:00:00+02:00';
const SEED = +(process.env.SEED || 90415);
async function captureViewport(p, file, legacy = false) {
  if (legacy || !await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)) return p.screenshot({ path: file });
  // With RTL overflow Chromium's visualViewport.pageX can be 0 while layoutViewport.pageX is 541.
  // Supply the equivalent document clip explicitly, retaining the viewport-sized frame and @2x scale.
  // Do not attach/detach an extra CDP session: that can reset Chromium's device scale on this version.
  const clip = await p.evaluate(() => ({
    x: Math.max(0, scrollX + (getComputedStyle(document.documentElement).direction === 'rtl' ? document.documentElement.scrollWidth - document.documentElement.clientWidth : 0)),
    y: scrollY, width: innerWidth, height: innerHeight,
  }));
  return p.screenshot({ path: file, fullPage: true, clip });
}
function makeHarness(H) {
  const pages = [], allowed = [], errors = [];
  let contextNumber = 0;
  const attach = (p) => {
    pages.push(p);
    p.__polishExpected = [];
    p.on('pageerror', (e) => errors.push({ type: 'pageerror', message: e.stack || e.message, url: p.url(), screen: p.__polishScreen }));
    p.on('console', (m) => {
      if (m.type() !== 'error') return;
      const url = m.location().url || '';
      const message = m.text();
      const item = { type: 'console', message, url, screen: p.__polishScreen };
      // Harness intentionally returns 404 for external hosts. Ignore ONLY Chromium's resource
      // diagnostic for those hosts and the optional favicon; never ignore arbitrary 404 messages,
      // app exceptions, font parser errors or unhandled rejections.
      const external = /^https?:/.test(url) && !/^(127\.0\.0\.1|localhost|\[::1\])$/.test(new URL(url).hostname);
      const resource = /^Failed to load resource:/.test(message);
      const expected = resource && p.__polishExpected.some((x) => url.includes(x));
      // Offline is deliberate only inside state-offline-reaction; page exceptions still fail.
      const offline = resource && p.__polishOffline && /net::ERR_INTERNET_DISCONNECTED/.test(message);
      if (resource && ((external && /404/.test(message)) || /\/favicon\.ico$/.test(url) || expected || offline)) allowed.push(item);
      else errors.push(item);
    });
  };
  const newContext = async (browser, opts) => {
    const ctx = await H.newContext(browser, opts);
    await ctx.addInitScript(({ clock, seed }) => {
      const RealDate = Date, fixed = new RealDate(clock).valueOf(), start = performance.now();
      class ReviewDate extends RealDate {
        constructor(...args) { super(...(args.length ? args : [fixed])); }
        static now() { return fixed + Math.floor(performance.now() - start); }
      }
      window.Date = ReviewDate;
      let randomState = seed;
      Math.random = () => {
        randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
        return randomState / 4294967296;
      };
      document.addEventListener('DOMContentLoaded', () => {
        // IDs persist across reloads; leave browser crypto intact. The fake's auth IDs are seeded in run().
        if (!window.A?.U) return;
        window.A.U.rid = (n = 14) => {
          let count = +(localStorage.getItem('__polishId') || 0) + 1;
          localStorage.setItem('__polishId', String(count));
          let state = (seed ^ Math.imul(count, 2654435761)) >>> 0;
          let out = '';
          const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
          while (out.length < n) {
            state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
            out += alphabet[(state >>> 16) % alphabet.length];
          }
          return out;
        };
      });
    }, { clock: CLOCK, seed: SEED + ++contextNumber * 1009 });
    ctx.on('page', attach);
    return ctx;
  };
  return {
    ...H, newContext, pages, allowed, errors,
    async newUser(browser, env, email, opts = {}) {
      const context = opts.context || await newContext(browser, opts);
      return H.newUser(browser, env, email, { ...opts, context });
    },
  };
}

class CaptureAudit {
  constructor({ out, langs, themes, names, selected, measurement = false }) {
    Object.assign(this, { out, langs, themes, measurement });
    this.primary = langs.flatMap((lang) => themes.flatMap((theme) => names.filter(selected).map((name) => ({ lang, theme, name }))));
    this.expected = [];
    this.completed = [];
  }
  expect(entry) { this.expected.push(entry); }
  complete(entry) { this.completed.push(entry); }
  finish(extra = {}) {
    const key = (x) => [x.lang, x.theme, x.name].join('/');
    const done = new Set(this.completed.map(key));
    const files = new Set(this.completed.map((x) => x.file));
    const missing = [
      ...this.primary.filter((x) => !done.has(key(x))).map(key),
      ...this.expected.filter((x) => !files.has(x.file) || (!this.measurement && !fs.existsSync(path.join(this.out, x.file)))).map((x) => x.file),
    ];
    const report = { mode: this.measurement ? 'measurements' : 'captures', clock: CLOCK, seed: SEED, ...extra, primary: this.primary, expected: this.expected, completed: this.completed, missing: [...new Set(missing)] };
    fs.writeFileSync(path.join(this.out, this.measurement ? 'checks-manifest.json' : 'capture-manifest.json'), JSON.stringify(report, null, 2) + '\n');
    return report;
  }
}
module.exports = { makeHarness, CaptureAudit, captureViewport, CLOCK };
