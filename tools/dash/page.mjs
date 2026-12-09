// Draws the dashboard page from the data report.mjs gathered: one self-contained HTML file (inline CSS, JS, SVG and
// the app's font as data URIs), Arabic RTL, no CDN, works offline. A control-panel layout: a side menu (a top menu on
// phones) with each section's alarm count, a top bar with the refresh time and the alarms, KPI tiles with the change
// since last week and a trend line, dial gauges with their thresholds, and dense tables (sticky headers, sort by any
// column, a filter box each, zebra rows). Light and dark follow the system; a button in the top bar can pin either.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addDays, agoAr, bytesAr, cairoDay, dateAr, dateShortAr, dateTimeAr, dayDiff, esc, hoursAgoAr, monthAr, num, pctAr, weekStart } from './lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');

// [id, title, what it holds, icon (inner SVG, 24×24, stroked)]
export const SECTIONS = [
  ['summary', 'ملخص', 'الأرقام الكبيرة، وكل رقم جنبه الفرق عن الأسبوع اللي فات.', '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>'],
  ['alarms', 'تنبيهات', 'اللي محتاج منك تبص عليه دلوقتي: أحمر = مهم، أصفر = خلي بالك.', '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9M10 20a2 2 0 0 0 4 0"/>'],
  ['limits', 'حدود الخطة المجانية', 'قد إيه استهلكنا من حدود Supabase المجانية وحدود الإيميلات.', '<path d="M3.5 17a8.5 8.5 0 1 1 17 0M12 17l4-5"/>'],
  ['activity', 'النشاط', 'آخر ١٨٠ يوم: مين بيفتح التطبيق، الصفحات اللي اتقرت، والأعضاء الجداد. الأحدث على الشمال.', '<path d="M3 20h18M4 16l5-6 4 3 7-8"/>'],
  ['features', 'المزايا', 'كل ميزة في التطبيق: كام واحد استخدمها وكام مرة في آخر ٣٠ يوم (من عدّاد الاستخدام).', '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4l-5.3 3 1.2-6-4.5-4.1 6-.7z"/>'],
  ['members', 'الأعضاء', 'كل حساب: نشاطه، قراءته، المزايا اللي بيستخدمها وخطته. دوس على أي صف تشوف تفاصيله.', '<path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2.5 21a6.5 6.5 0 0 1 13 0M16 3.5a4 4 0 0 1 0 7.5M21.5 21a6.5 6.5 0 0 0-4-6"/>'],
  ['circles', 'الحلقات', 'كل حلقة: أعضاؤها، نشاطها، كتبها والمساحة اللي واخداها.', '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="8" r="1.6"/><circle cx="8.4" cy="14" r="1.6"/><circle cx="15.6" cy="14" r="1.6"/>'],
  ['money', 'الاشتراكات والمشتريات', 'مين مشترك وفلوس الشهر ده وكل الفلوس.', '<path d="M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H3zM3 7l11-4v4M16.5 13.5h.01"/>'],
  ['deploy', 'النشر', 'آخر تشغيل لكل workflow على جيت هب، آخر APK، وملفات قاعدة البيانات.', '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>'],
  ['release', 'قبل النشر على جوجل بلاي', 'الحاجات اللي لازم تخلص قبل ما التطبيق ينزل على جوجل بلاي.', '<path d="M10 6h10M10 12h10M10 18h10M3.5 6l1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/>'],
];
// Which section an alarm belongs to, by its area (computeAlarms in report.mjs). Every alarm counts in «تنبيهات» too.
const AREA_SEC = { deploy: 'deploy', signing: 'deploy', migrations: 'deploy', pause: 'limits', 'db-size': 'limits', storage: 'limits', emails: 'limits', mau: 'limits' };

const LV = { red: ['مهم', '✕'], amber: ['خلي بالك', '!'], ok: ['تمام', '✓'] };
const ROLE = { owner: 'صاحب الحلقة', admin: 'مشرف', member: 'عضو' };
const RUN = { success: ['نجح', 'ok'], failure: ['فشل', 'red'], timed_out: ['وقف من طول الوقت', 'red'], startup_failure: ['ماشتغلش', 'red'], cancelled: ['اتلغى', 'amber'], skipped: ['اتخطّى', 'mute'], neutral: ['خلص', 'mute'] };
const bdi = (s) => `<bdi>${esc(s)}</bdi>`;
const ltr = (s) => `<span dir="ltr" class="ltr">${esc(s)}</span>`;
const jattr = (v) => esc(JSON.stringify(v));
const icon = (inner, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
const pill = (lv, text) => `<span class="pill ${lv}">${text}</span>`;

function fontFaces() {
  const files = [['arabic', 400], ['arabic', 700], ['latin', 400], ['latin', 700]];
  const range = { arabic: 'U+0600-06FF,U+0750-077F,U+0870-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FEFC', latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2212,U+FEFF,U+FFFD' };
  try {
    return files.map(([sub, w]) => {
      const b64 = readFileSync(join(REPO, `site/fonts/readex-pro-${sub}-${w}-normal.woff2`)).toString('base64');
      return `@font-face{font-family:"Readex Pro";font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${b64}) format("woff2");unicode-range:${range[sub]}}`;
    }).join('\n');
  } catch {
    return ''; // no font files: the system Arabic font stack below takes over
  }
}

// Colours. The side menu is navy in light and near-black in dark; panels are flat with 1px edges.
const LIGHT = `--bg:#eef0f4;--panel:#fff;--panel2:#f7f8fa;--head:#f1f3f7;--zebra:#f8f9fb;--hover:#eaf0ff;--ink:#141a26;--ink2:#465065;--ink3:#5f6779;--line:#dde1e9;--line2:#e9ecf1;
--side:#121a33;--side2:#1a2443;--side-ink:#c3cbe0;--side-ink2:#8792b2;--side-hi:#ffffff;--side-line:#26315a;
--acc:#2441a3;--acc-s:#e6ebfa;--acc-t:#1d3690;--ok:#1a9a58;--ok-s:#ddf3e6;--ok-t:#11683b;--warn:#d99a17;--warn-s:#fff1cf;--warn-t:#7a4f00;--bad:#c8361d;--bad-s:#fde3dc;--bad-t:#a12b15;--mute-s:#eceef2;
--chart:#2441a3;--chart-a:rgb(36 65 163 / .12);--grid:#e3e6ed;--shadow:0 1px 2px rgb(20 26 38 / .05),0 4px 14px rgb(20 26 38 / .05);color-scheme:light`;
const DARK = `--bg:#0c0f15;--panel:#151a23;--panel2:#1a2029;--head:#1c222d;--zebra:#181d26;--hover:#1d2640;--ink:#e9ecf2;--ink2:#b8bfcd;--ink3:#959dae;--line:#2b3240;--line2:#232935;
--side:#080b10;--side2:#121722;--side-ink:#b9c1d4;--side-ink2:#7d879c;--side-hi:#ffffff;--side-line:#1d2330;
--acc:#90a6ff;--acc-s:#1c2442;--acc-t:#a9b9ff;--ok:#3fbf7a;--ok-s:#11291d;--ok-t:#57d08f;--warn:#f0b35a;--warn-s:#2c2312;--warn-t:#f3c072;--bad:#ff7d66;--bad-s:#331712;--bad-t:#ff9682;--mute-s:#232935;
--chart:#90a6ff;--chart-a:rgb(144 166 255 / .14);--grid:#252b37;--shadow:0 1px 2px rgb(0 0 0 / .35),0 4px 16px rgb(0 0 0 / .25);color-scheme:dark`;

const CSS = `
:root{${LIGHT};--r:10px;--r-sm:7px;--side-w:248px;--top-h:60px;
--f-ui:"Readex Pro",system-ui,-apple-system,"Segoe UI","Noto Sans Arabic",Tahoma,sans-serif}
@media (prefers-color-scheme:dark){:root:not([data-theme=light]){${DARK}}}
:root[data-theme=dark]{${DARK}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;scroll-padding-top:calc(var(--top-h) + 12px)}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.55 var(--f-ui);-webkit-font-smoothing:antialiased}
h1,h2,h3{margin:0;line-height:1.3;font-weight:700}
h1{font-size:1.05rem}h2{font-size:1rem}h3{font-size:.9rem}
p{margin:0}
a{color:var(--acc)}
code{font:.85em ui-monospace,Consolas,monospace;background:var(--panel2);border:1px solid var(--line);border-radius:5px;padding:.05em .35em;direction:ltr;unicode-bidi:isolate;white-space:nowrap}
.ltr{direction:ltr;unicode-bidi:isolate}
.mono{font-family:ui-monospace,Consolas,monospace;font-size:.82em}
.key{text-align:right}
.muted{color:var(--ink3)}
.sm{font-size:.82rem}
.ic{width:18px;height:18px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
/* the frame: side menu on the right, the main column beside it */
.app{display:grid;grid-template-columns:var(--side-w) minmax(0,1fr);min-height:100vh;background:linear-gradient(to left,var(--side) var(--side-w),transparent 0)}
[dir=ltr] .app{background:linear-gradient(to right,var(--side) var(--side-w),transparent 0)}
.side{position:sticky;top:0;height:100vh;overflow-y:auto;background:var(--side);color:var(--side-ink);display:flex;flex-direction:column;border-inline-end:1px solid var(--side-line);z-index:20}
.brand{display:flex;align-items:center;gap:10px;padding:14px 16px;min-height:var(--top-h);border-bottom:1px solid var(--side-line)}
.brand .logo{flex:none;width:32px;height:32px;border-radius:8px;background:linear-gradient(135deg,#2f53c9,#1a2f7a);display:grid;place-items:center;color:#fff;font-weight:700;font-size:.95rem}
.brand b{color:var(--side-hi);font-size:.95rem;display:block;line-height:1.2}
.brand small{color:var(--side-ink2);font-size:.72rem}
.menu-btn{display:none}
nav.nav{padding:10px 8px;display:grid;gap:2px}
.nav .grp{font-size:.68rem;font-weight:600;letter-spacing:.02em;color:var(--side-ink2);padding:10px 10px 4px}
.nav a{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:8px;color:var(--side-ink);text-decoration:none;font-size:.86rem;min-height:38px;position:relative}
.nav a:hover{background:var(--side2);color:var(--side-hi)}
.nav a[aria-current=true]{background:var(--side2);color:var(--side-hi)}
.nav a[aria-current=true]::before{content:"";position:absolute;inset-inline-start:-8px;top:8px;bottom:8px;width:3px;border-radius:3px;background:#5b7cff}
.nav a span.t{flex:1;min-width:0}
.nb{font-size:.7rem;font-weight:700;min-width:22px;height:20px;padding:0 6px;border-radius:99px;display:inline-grid;place-items:center;font-variant-numeric:tabular-nums}
.nb.red{background:#e5484d;color:#fff}.nb.amber{background:#f0b35a;color:#2a1d00}
.side-foot{margin-top:auto;padding:12px 16px 16px;font-size:.72rem;color:var(--side-ink2);border-top:1px solid var(--side-line)}
.side-foot code{background:transparent;border-color:var(--side-line);color:var(--side-ink)}
/* the top bar */
.main{min-width:0;display:flex;flex-direction:column}
.top{position:sticky;top:0;z-index:10;min-height:var(--top-h);display:flex;align-items:center;gap:10px 16px;flex-wrap:wrap;padding:10px 24px;background:color-mix(in srgb,var(--panel) 92%,transparent);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.top .ttl{display:flex;align-items:center;gap:10px;min-width:0;flex:1}
.top .crumb{font-size:.78rem;color:var(--ink3)}
.tag{display:inline-block;font-size:.7rem;font-weight:600;padding:2px 9px;border-radius:99px;border:1px solid currentColor;vertical-align:middle;margin-inline-start:8px}
.tag.sample{color:var(--warn-t);background:var(--warn-s)}
.when{display:flex;align-items:center;gap:8px;font-size:.8rem;color:var(--ink2);white-space:nowrap}
.when .ic{width:16px;height:16px;color:var(--ink3)}
#age{color:var(--ink3)}
.alc{display:flex;gap:6px}
.alc a{text-decoration:none}
.tbtn{font:inherit;font-size:.8rem;color:var(--ink2);background:var(--panel2);border:1px solid var(--line);border-radius:8px;height:34px;padding:0 10px;display:inline-flex;align-items:center;gap:6px;cursor:pointer}
.tbtn:hover{color:var(--ink);border-color:var(--acc)}
.tbtn .ic{width:16px;height:16px}
/* status pills */
.pill{display:inline-flex;align-items:center;gap:5px;font-size:.74rem;font-weight:600;padding:2px 9px;border-radius:99px;white-space:nowrap;line-height:1.5;border:1px solid transparent}
.pill::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor;flex:none}
.pill.ok{color:var(--ok-t);background:var(--ok-s);border-color:color-mix(in srgb,var(--ok) 30%,transparent)}
.pill.amber{color:var(--warn-t);background:var(--warn-s);border-color:color-mix(in srgb,var(--warn) 40%,transparent)}
.pill.red{color:var(--bad-t);background:var(--bad-s);border-color:color-mix(in srgb,var(--bad) 35%,transparent)}
.pill.mute{color:var(--ink2);background:var(--mute-s);border-color:var(--line)}
.pill.acc{color:var(--acc-t);background:var(--acc-s);border-color:color-mix(in srgb,var(--acc) 30%,transparent)}
.pill.big{font-size:.8rem;padding:4px 11px}
/* the content grid */
.content{padding:16px 24px 32px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;align-items:start}
.content>*{grid-column:1/-1}
.info{display:flex;gap:10px;align-items:flex-start;font-size:.8rem;color:var(--ink2);background:var(--acc-s);border:1px solid color-mix(in srgb,var(--acc) 22%,transparent);border-radius:var(--r);padding:8px 12px}
.info .ic{color:var(--acc);margin-top:1px}
.info p+p{margin-top:2px}
section.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);min-width:0;box-shadow:var(--shadow)}
section.card>.head{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid var(--line2)}
section.card>.head .hi{flex:none;width:30px;height:30px;border-radius:8px;display:grid;place-items:center;background:var(--acc-s);color:var(--acc)}
section.card>.head .hi .ic{width:17px;height:17px}
section.card>.head .ht{min-width:0;flex:1}
section.card>.head p{color:var(--ink3);font-size:.78rem;margin-top:1px}
section.card>.body{padding:14px 16px 16px}
#summary{background:transparent;border:0;box-shadow:none}
#summary>.head{padding:0 2px 10px;border:0}
#summary>.body{padding:0}
.empty{color:var(--ink3);font-size:.86rem;padding:8px 0}
.na{color:var(--ink3);font-size:.86rem;border:1px dashed var(--line);border-radius:var(--r-sm);padding:10px 14px}
/* alarms */
.alarms{display:grid;border:1px solid var(--line);border-radius:var(--r-sm);overflow:hidden}
.al{display:flex;gap:10px;align-items:flex-start;padding:9px 12px;border-bottom:1px solid var(--line2);border-inline-start:3px solid transparent;background:var(--panel)}
.al:last-child{border-bottom:0}
.al .ico{flex:none;width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:.72rem;color:#fff;margin-top:1px}
.al .lvl{font-weight:700;margin-inline-end:6px}
.al.red{border-inline-start-color:var(--bad);background:color-mix(in srgb,var(--bad-s) 55%,var(--panel))}.al.red .ico{background:var(--bad)}.al.red .lvl{color:var(--bad-t)}
.al.amber{border-inline-start-color:var(--warn);background:color-mix(in srgb,var(--warn-s) 55%,var(--panel))}.al.amber .ico{background:var(--warn);color:#2a1d00}.al.amber .lvl{color:var(--warn-t)}
.al.ok{border-inline-start-color:var(--ok)}.al.ok .ico{background:var(--ok)}.al.ok .lvl{color:var(--ok-t)}
.al .txt{min-width:0;overflow-wrap:anywhere;flex:1;font-size:.88rem}
.al .where{flex:none;font-size:.7rem;color:var(--ink3);border:1px solid var(--line);border-radius:6px;padding:0 6px;margin-top:2px;text-decoration:none}
.al .where:hover{color:var(--acc);border-color:var(--acc)}
.alsum{display:flex;flex-wrap:wrap;gap:6px}
details.fold{margin-top:10px}
details.fold>summary{cursor:pointer;color:var(--ink2);font-size:.84rem;padding:4px 0;list-style-position:inside}
details.fold[open]>summary{margin-bottom:8px}
/* KPI tiles */
.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.tile{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:12px 14px 10px;min-width:0;box-shadow:var(--shadow);display:grid;grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"lb lb" "v sp" "dl dl";gap:2px 10px;align-items:end;position:relative;overflow:hidden}
.tile::before{content:"";position:absolute;inset-block:0;inset-inline-start:0;width:3px;background:var(--acc);opacity:.75}
.tile .lb{grid-area:lb;font-size:.78rem;color:var(--ink2);font-weight:600}
.tile .v{grid-area:v;font-size:1.65rem;font-weight:700;line-height:1.15;margin-top:4px;font-variant-numeric:tabular-nums;white-space:nowrap}
.tile .v small{font-size:.78rem;font-weight:500;color:var(--ink3)}
.tile .sp{grid-area:sp;align-self:center}
.tile .dl{grid-area:dl;font-size:.74rem;color:var(--ink3);margin-top:6px;padding-top:6px;border-top:1px solid var(--line2);display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.chg{display:inline-flex;align-items:center;gap:3px;font-weight:700;font-size:.72rem;padding:1px 7px;border-radius:6px;font-variant-numeric:tabular-nums}
.chg.up{color:var(--ok-t);background:var(--ok-s)}.chg.down{color:var(--bad-t);background:var(--bad-s)}.chg.eq{color:var(--ink2);background:var(--mute-s)}
/* gauges */
.gauges{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));grid-auto-flow:dense;gap:12px}
.gc{border:1px solid var(--line);border-radius:var(--r-sm);padding:10px 12px 12px;background:var(--panel2);min-width:0;display:flex;flex-direction:column;gap:2px}
.gc .gl{font-size:.82rem;font-weight:600;min-height:2.5em}
.dial{position:relative;width:100%;max-width:170px;margin:2px auto 0}
.dial svg{display:block;width:100%;height:auto;overflow:visible}
.dial .trk{fill:none;stroke:var(--line2);stroke-width:12}
.dial .val{fill:none;stroke-width:12;stroke-linecap:butt}
.dial .val.ok{stroke:var(--ok)}.dial .val.amber{stroke:var(--warn)}.dial .val.red{stroke:var(--bad)}
.dial .z{fill:none;stroke-width:3}
.dial .z.ok{stroke:color-mix(in srgb,var(--ok) 55%,transparent)}.dial .z.amber{stroke:var(--warn)}.dial .z.red{stroke:var(--bad)}
.dial .tk{stroke:var(--ink3);stroke-width:1.2}
.dial .pc{position:absolute;inset-inline:0;bottom:0;text-align:center;font-size:1.2rem;font-weight:700;line-height:1;font-variant-numeric:tabular-nums}
.gc .of{text-align:center;font-size:.78rem;color:var(--ink2);margin-top:4px;font-variant-numeric:tabular-nums}
.gc .st{display:flex;justify-content:center;flex-wrap:wrap;gap:4px 6px;align-items:center;font-size:.72rem;color:var(--ink3);margin-top:4px;text-align:center}
.gc.wide{grid-column:span 2}
@media (max-width:520px){.gc.wide{grid-column:auto}}
.gc.wide .gin{display:grid;grid-template-columns:minmax(120px,170px) minmax(0,1fr);gap:8px 16px;align-items:center}
@media (max-width:520px){.gc.wide .gin{grid-template-columns:minmax(0,1fr)}}
.subs{display:grid;gap:8px}
.sb .row{display:flex;flex-wrap:wrap;justify-content:space-between;gap:0 8px;font-size:.78rem;align-items:baseline}
.sb .row span{color:var(--ink2);white-space:nowrap;font-variant-numeric:tabular-nums}
.bar{position:relative;height:8px;border-radius:99px;background:var(--line2);margin:4px 0 0;overflow:visible}
.bar>i{display:block;height:100%;border-radius:99px;background:var(--ok)}
.bar.amber>i{background:var(--warn)}.bar.red>i{background:var(--bad)}
.bar .th{position:absolute;top:-3px;bottom:-3px;width:2px;border-radius:2px;background:var(--warn)}
.bar .th.c{background:var(--bad)}
.gkey{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:.74rem;color:var(--ink3);margin-top:12px;align-items:center}
.gkey i{display:inline-block;width:14px;height:3px;border-radius:2px;vertical-align:middle;margin-inline-end:5px}
.lw{margin-top:10px;font-size:.8rem;color:var(--ink2);display:flex;gap:8px;align-items:center;flex-wrap:wrap}
/* charts */
.charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,440px),1fr));gap:12px}
.chart{min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:var(--r-sm);padding:10px 12px 8px}
.chart h3{display:flex;justify-content:space-between;gap:8px;align-items:baseline;flex-wrap:wrap;font-size:.84rem}
.chart h3 span{font-size:.74rem;font-weight:600;color:var(--acc-t);background:var(--acc-s);border-radius:6px;padding:1px 8px}
.cv{display:grid;grid-template-columns:auto 1fr;gap:0 8px;margin-top:10px}
.yax{position:relative;width:2.6em;height:140px;font-size:.7rem;color:var(--ink3)}
.yax span{position:absolute;inset-inline-start:0;transform:translateY(50%);line-height:1}
.plot{position:relative;height:140px;min-width:0}
.plot svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;display:block}
.plot .gl{stroke:var(--grid);stroke-width:1}
.plot .ln{fill:none;stroke:var(--chart);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.plot .ar{fill:var(--chart-a)}
.xax{position:relative;height:1.4em;font-size:.7rem;color:var(--ink3);grid-column:2}
.xax span{position:absolute;top:2px;transform:translateX(50%);white-space:nowrap}
.xax span.r0{transform:none}.xax span.l0{transform:none;right:auto!important;left:0}
.xh{position:absolute;top:0;bottom:0;width:0;border-inline-start:1px dashed var(--ink3);pointer-events:none;display:none}
.dot{position:absolute;width:10px;height:10px;margin:0 -5px -5px 0;border-radius:50%;background:var(--chart);box-shadow:0 0 0 2px var(--panel);pointer-events:none;display:none}
.hov.on .xh,.hov.on .dot{display:block}
.bars{display:flex;align-items:flex-end;gap:2px;height:140px;position:relative}
.bars .c{flex:1 1 0;height:100%;display:flex;align-items:flex-end;min-width:0;cursor:default}
.bars .c i{display:block;width:100%;background:var(--chart);border-radius:3px 3px 0 0;min-height:0}
.bars .c.z i{height:2px!important;background:var(--grid);border-radius:2px}
.bars .c.hl i{background:color-mix(in srgb,var(--chart) 70%,var(--ink))}
#tip{position:fixed;z-index:50;pointer-events:none;background:var(--ink);color:var(--panel);font-size:.78rem;padding:4px 10px;border-radius:7px;white-space:nowrap;display:none;box-shadow:var(--shadow)}
.spark{width:104px;height:28px;position:relative;display:inline-block;vertical-align:middle}
.tile .spark{width:96px;height:34px}
.spark svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.spark .ln{fill:none;stroke:var(--chart);stroke-width:1.8;stroke-linejoin:round}
.spark .ar{fill:var(--chart-a)}
.spark .dot{width:7px;height:7px;margin:0 -3.5px -3.5px 0}
.spark .xh{display:none!important}
/* tables */
.tt{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-bottom:8px}
.tq{position:relative;flex:0 1 320px;min-width:0}
.tq .ic{position:absolute;inset-inline-start:10px;top:50%;transform:translateY(-50%);width:16px;height:16px;color:var(--ink3);pointer-events:none}
.tq input{font:inherit;font-size:.84rem;color:inherit;background:var(--panel2);border:1px solid var(--line);border-radius:8px;padding:6px 34px 6px 10px;padding-inline-start:34px;min-height:36px;width:100%}
.tq input:focus{outline:none;border-color:var(--acc);box-shadow:0 0 0 3px var(--acc-s);background:var(--panel)}
.tt .cnt{font-size:.78rem;color:var(--ink3);font-variant-numeric:tabular-nums}
.tw{overflow:auto;max-height:min(70vh,620px);border:1px solid var(--line);border-radius:var(--r-sm);background:var(--panel)}
.tw.short{max-height:none}
table{border-collapse:separate;border-spacing:0;width:100%;font-size:.84rem}
th,td{padding:6px 10px;text-align:start;border-bottom:1px solid var(--line2);white-space:nowrap;vertical-align:middle}
tbody tr:last-child td{border-bottom:0}
th{font-weight:600;color:var(--ink2);background:var(--head);font-size:.74rem;position:sticky;top:0;z-index:1;border-bottom:1px solid var(--line)}
th[data-sort]{cursor:pointer;user-select:none}
th[data-sort]:hover{color:var(--ink)}
th[data-sort]::after{content:"↕";opacity:.35;margin-inline-start:4px;font-size:.75em}
th[aria-sort=ascending]::after{content:"▲";opacity:1;color:var(--acc)}th[aria-sort=descending]::after{content:"▼";opacity:1;color:var(--acc)}
th:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}
th.n,td.n{text-align:end;font-variant-numeric:tabular-nums}
td.c,th.c{text-align:center}
tbody tr.alt td{background:var(--zebra)}
tbody tr:hover td{background:var(--hover)}
tr.click{cursor:pointer}
tr.click:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}
.wrap-cell{white-space:normal;min-width:10em;max-width:22em}
.chip{display:inline-block;font-size:.74rem;padding:0 7px;border-radius:6px;border:1px solid var(--line);background:var(--panel2);margin:1px 0 1px 4px}
.sub-h{margin:16px 0 8px;font-size:.88rem}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:12px}
.box{background:var(--panel2);border:1px solid var(--line);border-radius:var(--r-sm);padding:10px 12px;min-width:0}
.box h3{margin-bottom:8px;font-size:.84rem;color:var(--ink2)}
.kv{display:grid;grid-template-columns:max-content 1fr;gap:4px 14px;font-size:.86rem;margin:0}
.kv dt{color:var(--ink3)}.kv dd{margin:0;min-width:0;overflow-wrap:anywhere}
ul.plain{list-style:none;margin:0;padding:0}
ul.plain li{padding:5px 0;border-bottom:1px solid var(--line2);display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;font-size:.86rem}
ul.plain li:last-child{border-bottom:0}
.prog{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.prog .bar{flex:1;height:10px;margin:0;overflow:hidden}
.prog .bar>i{background:var(--acc)}
.cl{list-style:none;margin:0 0 6px;padding:0;border:1px solid var(--line);border-radius:var(--r-sm);overflow:hidden}
.cl li{display:flex;gap:10px;align-items:flex-start;padding:7px 12px;border-bottom:1px solid var(--line2);font-size:.86rem;background:var(--panel)}
.cl li:nth-child(even){background:var(--zebra)}
.cl li:last-child{border-bottom:0}
.cl li .bx{flex:none;width:18px;height:18px;border-radius:5px;border:2px solid var(--ink3);display:grid;place-items:center;font-size:.7rem;margin-top:2px}
.cl li.done .bx{background:var(--ok);border-color:var(--ok);color:#fff}
.cl li.done .t{color:var(--ink3)}
.calm{display:flex;gap:10px;align-items:center;color:var(--ink2);background:var(--panel2);border:1px dashed var(--line);border-radius:var(--r-sm);padding:12px 14px;font-size:.88rem}
/* member panel */
dialog.panel{margin:0;margin-inline-start:auto;height:100%;max-height:100%;width:min(560px,100%);max-width:100%;border:0;border-inline-start:1px solid var(--line);padding:0;background:var(--bg);color:var(--ink);box-shadow:var(--shadow)}
dialog.panel::backdrop{background:rgb(8 11 16 / .45)}
.ph{position:sticky;top:0;background:var(--panel);display:flex;gap:10px;align-items:center;justify-content:space-between;padding:12px 16px;border-bottom:1px solid var(--line);z-index:1}
.ph h2{min-width:0;overflow-wrap:anywhere;font-size:1.05rem;display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.ph button{flex:none;font:inherit;width:40px;height:40px;border-radius:8px;border:1px solid var(--line);background:var(--panel2);color:var(--ink);cursor:pointer;font-size:1.2rem}
.pb{padding:14px 16px 28px;display:grid;gap:10px}
.fbar{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;font-size:.84rem;padding:6px 0;border-bottom:1px solid var(--line2)}
.fbar:last-child{border-bottom:0}
.fbar .bar{grid-column:1/-1;height:6px;margin:2px 0 0;overflow:hidden}
.fbar .bar>i{background:var(--acc)}
.fbar .m{color:var(--ink3);font-size:.74rem;grid-column:1/-1}
footer{color:var(--ink3);font-size:.76rem;text-align:center;padding:4px 24px 24px}
/* tablets: two tiles less */
@media (max-width:1180px){.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}}
/* phones and narrow windows: the side menu folds into a top menu */
@media (max-width:900px){
  html{scroll-padding-top:70px}
  .app{display:block;background:none}
  .side{position:sticky;top:0;height:auto;max-height:100vh;overflow:visible;border-inline-end:0;border-bottom:1px solid var(--side-line);z-index:30}
  .brand{min-height:56px;padding:8px 12px;border:0}
  .brand .bt{flex:1;min-width:0}
  .menu-btn{display:inline-flex;align-items:center;gap:6px;font:inherit;font-size:.84rem;color:var(--side-hi);background:var(--side2);border:1px solid var(--side-line);border-radius:8px;min-height:40px;padding:0 12px;cursor:pointer}
  .menu-btn .nb{margin-inline-start:2px}
  nav.nav{display:none;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;padding:4px 10px 12px;max-height:calc(100vh - 56px);overflow-y:auto}
  .side.open nav.nav{display:grid}
  .nav .grp{grid-column:1/-1}
  .nav a{min-height:44px;background:var(--side2)}
  .nav a[aria-current=true]::before{display:none}
  .nav a[aria-current=true]{outline:1px solid #5b7cff}
  .side-foot{display:none}
  .top{position:static;padding:10px 16px;backdrop-filter:none;background:var(--panel)}
  .top .ttl{flex-basis:100%}
  .when{white-space:normal;align-items:flex-start;flex:1 1 100%}
  .content{padding:12px 16px 24px;gap:12px}
  footer{padding:4px 16px 24px}
}
@media (max-width:600px){.xax span.alt{display:none}.tile .v{font-size:1.35rem}.tile{padding:10px 12px 8px;grid-template-columns:minmax(0,1fr);grid-template-areas:"lb" "v" "sp" "dl";grid-template-rows:auto auto auto 1fr;align-items:start}.tile .sp{align-self:stretch;margin-top:4px}.tile .spark{display:block;width:100%;height:26px}.tile .dl{align-self:end}.yax{height:120px}.plot,.bars{height:120px}.gauges{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.gc{padding:8px}.gc .gl{font-size:.76rem}}
@media (max-width:380px){.tiles{grid-template-columns:minmax(0,1fr)}}
@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth}}
`;

const JS = `
(function(){
  var nf=new Intl.NumberFormat('ar-EG'), root=document.documentElement;
  // light / dark: the system's unless pinned here (kept on this PC only)
  var tb=document.getElementById('theme'), MODES=['auto','light','dark'], NAMES={auto:'زي الجهاز',light:'فاتح',dark:'غامق'};
  function setTheme(m){ if(m==='auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme',m); if(tb){tb.dataset.m=m; tb.querySelector('.tl').textContent=NAMES[m];} }
  var saved='auto'; try{ saved=localStorage.getItem('dashTheme')||'auto'; }catch(e){}
  setTheme(MODES.indexOf(saved)>=0?saved:'auto');
  if(tb) tb.addEventListener('click',function(){ var m=MODES[(MODES.indexOf(tb.dataset.m)+1)%3]; setTheme(m); try{localStorage.setItem('dashTheme',m);}catch(e){} });
  // how old the page is, at the moment it is looked at
  var g=document.getElementById('age'); if(g){var t=Date.parse(g.dataset.t),h=Math.floor((Date.now()-t)/3600000);
    g.textContent=h<1?'(من أقل من ساعة)':h<24?'(من '+nf.format(h)+' ساعة)':'(من '+nf.format(Math.floor(h/24))+' يوم — حدّثها)';}
  // the menu: folds on phones; lights the section in view
  var side=document.getElementById('side'), mb=document.getElementById('menu-btn');
  if(mb) mb.addEventListener('click',function(){ var o=side.classList.toggle('open'); mb.setAttribute('aria-expanded',o?'true':'false'); });
  var links=[].slice.call(document.querySelectorAll('nav.nav a'));
  links.forEach(function(a){ a.addEventListener('click',function(){ side.classList.remove('open'); if(mb) mb.setAttribute('aria-expanded','false'); }); });
  function spy(){ var cur=null, y=window.innerHeight*0.3; document.querySelectorAll('section.card').forEach(function(s){ if(s.getBoundingClientRect().top<=y) cur=s.id; });
    if(!cur){ var f=document.querySelector('section.card'); cur=f&&f.id; }
    if(window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-2){ var all=document.querySelectorAll('section.card'); cur=all[all.length-1].id; }
    links.forEach(function(a){ if(a.getAttribute('href')==='#'+cur) a.setAttribute('aria-current','true'); else a.removeAttribute('aria-current'); }); }
  var sp=0; window.addEventListener('scroll',function(){ if(!sp){ sp=requestAnimationFrame(function(){sp=0;spy();}); } },{passive:true}); spy();
  // zebra rows over the rows shown
  function stripe(tb){ var k=0; [].forEach.call(tb.tBodies[0].rows,function(r){ if(r.hidden) return; r.classList.toggle('alt',k++%2===1); }); }
  // sortable tables (every column with data-sort)
  document.querySelectorAll('table.sortable').forEach(function(tb){
    var ths=tb.querySelectorAll('thead th');
    ths.forEach(function(th,ci){ if(!th.hasAttribute('data-sort')) return;
      th.tabIndex=0;
      var go=function(){ var cur=th.getAttribute('aria-sort'); var dir=cur==='descending'?1:-1;
        ths.forEach(function(x){x.removeAttribute('aria-sort')}); th.setAttribute('aria-sort',dir<0?'descending':'ascending');
        var body=tb.tBodies[0]; var rows=[].slice.call(body.rows);
        rows.sort(function(a,b){ var x=a.cells[ci].dataset.v, y=b.cells[ci].dataset.v; var nx=parseFloat(x), ny=parseFloat(y);
          if(x===''||x==null) return 1; if(y===''||y==null) return -1;
          var r=(!isNaN(nx)&&!isNaN(ny))?nx-ny:String(x).localeCompare(String(y),'ar'); return r*dir; });
        rows.forEach(function(r){body.appendChild(r)}); stripe(tb); };
      th.addEventListener('click',go); th.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();go();}});
    });
  });
  document.querySelectorAll('table').forEach(function(tb){ if(tb.tBodies[0]) stripe(tb); });
  // a filter box per table: data-q on a row, else its words
  document.querySelectorAll('.tq input').forEach(function(q){
    var tb=document.getElementById(q.dataset.t), cnt=document.getElementById(q.dataset.c); if(!tb) return;
    q.addEventListener('input',function(){ var s=q.value.trim().toLowerCase(), k=0;
      [].forEach.call(tb.tBodies[0].rows,function(r){ var hay=(r.dataset.q||r.textContent).toLowerCase(); var on=!s||hay.indexOf(s)>=0; r.hidden=!on; if(on)k++; });
      if(cnt) cnt.textContent=nf.format(k); stripe(tb); }); });
  // member panel
  var dlg=document.getElementById('panel');
  function openM(i){ var tp=document.getElementById('m-'+i); if(!tp||!dlg) return; var pb=dlg.querySelector('.pin'); pb.innerHTML=''; pb.appendChild(tp.content.cloneNode(true)); dlg.showModal(); dlg.querySelector('.ph button').focus(); }
  document.querySelectorAll('#mt tbody tr').forEach(function(r){ r.addEventListener('click',function(){openM(r.dataset.m)}); r.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();openM(r.dataset.m);}}); });
  if(dlg){ dlg.addEventListener('click',function(e){ if(e.target===dlg||e.target.closest('[data-close]')) dlg.close(); }); }
  // hover values on charts: data-pts=[[label,value],...]; oldest first, drawn right to left
  var tip=document.getElementById('tip');
  document.querySelectorAll('.hov').forEach(function(h){
    var pts=JSON.parse(h.dataset.pts||'[]'), max=+h.dataset.max||1, unit=h.dataset.unit||''; if(!pts.length) return;
    var area=h.querySelector('.plot,.bars,.spark')||h, xh=h.querySelector('.xh'), dot=h.querySelector('.dot'), bars=h.querySelectorAll('.bars .c');
    function show(e){ var r=area.getBoundingClientRect(); var n=pts.length, i;
      if(bars.length){ i=Math.floor((r.right-e.clientX)/r.width*n); } else { i=Math.round((r.right-e.clientX)/r.width*(n-1)); }
      i=Math.max(0,Math.min(n-1,i)); var p=pts[i];
      h.classList.add('on'); var right=bars.length?(i+.5)/n*100:(n>1?i/(n-1)*100:50);
      if(xh) xh.style.right=right+'%'; if(dot){dot.style.right=right+'%'; dot.style.bottom=(Math.min(1,(+p[1]||0)/max)*100)+'%';}
      bars.forEach(function(b,j){b.classList.toggle('hl',j===i)});
      tip.textContent=p[0]+' — '+nf.format(+p[1]||0)+(unit?' '+unit:''); tip.style.display='block';
      var tw=tip.offsetWidth, x=Math.min(window.innerWidth-tw-8,Math.max(8,e.clientX-tw/2)); tip.style.left=x+'px'; tip.style.top=(e.clientY-44)+'px'; }
    function hide(){ h.classList.remove('on'); tip.style.display='none'; bars.forEach(function(b){b.classList.remove('hl')}); }
    area.addEventListener('pointermove',show); area.addEventListener('pointerdown',show); area.addEventListener('pointerleave',hide);
  });
})();
`;

/* ---------- small pieces ---------- */
function niceMax(v) {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (v <= m * p) return m * p;
  return 10 * p;
}
const eq = (what) => `<span class="chg eq">=</span> ${what.replace('عن ', 'زي ')}`;
const delta = (a, b, unit = 'abs', what = 'عن الأسبوع اللي فات') => {
  if (a == null || b == null) return `<span class="muted">—</span>`;
  if (unit === 'pct') {
    if (b == null || !isFinite(b)) return `<span class="muted">—</span>`;
    const f = b; // already a relative change
    if (Math.abs(f) <= 0.005) return eq(what);
    return `<span class="chg ${f > 0 ? 'up' : 'down'}">${f > 0 ? '▲' : '▼'} ${pctAr(Math.abs(f))}</span> ${what}`;
  }
  const d = a - b;
  if (!d) return eq(what);
  return `<span class="chg ${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲ ' + num(d) : '▼ ' + num(-d)}</span> ${what}`;
};
const tile = (label, value, dl, sub = '', sp = '') => `<div class="tile"><div class="lb">${label}</div><div class="v">${value}${sub ? ` <small>${sub}</small>` : ''}</div>${sp ? `<div class="sp">${sp}</div>` : ''}<div class="dl">${dl}</div></div>`;
const lvlOf = (f, L) => (f >= L.CRIT ? 'red' : f >= L.WARN ? 'amber' : 'ok');
const head = (id, extra = '') => { const s = SECTIONS.find((x) => x[0] === id); return `<div class="head"><span class="hi">${icon(s[3])}</span><div class="ht"><h2 id="h-${id}">${s[1]}</h2><p>${s[2]}</p></div>${extra}</div>`; };
const section = (id, body, extra = '') => `<section class="card" id="${id}" aria-labelledby="h-${id}">${head(id, extra)}<div class="body">${body}</div></section>`;
const naLine = (what) => `<div class="na">${what}: مش متاح دلوقتي.</div>`;
const SEARCH = '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>';
// A filter box over a table (`id`); counts the rows shown.
const filterBox = (id, total, placeholder, inputId = '', cntId = '') => {
  const c = cntId || `${id}-n`;
  return `<div class="tt"><label class="tq">${icon(SEARCH)}<input type="search" ${inputId ? `id="${inputId}" ` : ''}data-t="${id}" data-c="${c}" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}"></label><span class="cnt">بيظهر <b id="${c}">${num(total)}</b> من ${num(total)}</span></div>`;
};

// A line chart, oldest on the right (RTL time), with an HTML y axis and month labels, hover by data-pts.
function lineChart(title, rows, field, unit, stat) {
  if (!rows.length) return `<div class="chart"><h3>${title}</h3><div class="empty">مفيش بيانات لسه.</div></div>`;
  const vals = rows.map((r) => +r[field] || 0);
  const max = niceMax(Math.max(...vals));
  const n = vals.length;
  const X = (i) => (n > 1 ? 1000 - (i * 1000) / (n - 1) : 500);
  const Y = (v) => 100 - (v / max) * 100;
  const line = vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(2)}`).join('');
  const area = `${line}L${X(n - 1).toFixed(1)},100L${X(0).toFixed(1)},100Z`;
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line class="gl" x1="0" x2="1000" y1="${100 - f * 100}" y2="${100 - f * 100}" vector-effect="non-scaling-stroke"/>`).join('');
  const yl = [0, 0.5, 1].map((f) => `<span style="bottom:${f * 100}%">${num(max * f)}</span>`).join('');
  let xl = '';
  let last = -99;
  let k = 0;
  rows.forEach((r, i) => {
    if (r.day.endsWith('-01') && i - last > 12 && i > 3 && i < n - 4) { xl += `<span${(k++ % 2) ? ' class="alt"' : ''} style="right:${((i / (n - 1)) * 100).toFixed(2)}%">${monthAr(r.day)}</span>`; last = i; }
  });
  const pts = rows.map((r) => [dateShortAr(r.day), +r[field] || 0]);
  return `<div class="chart hov" data-pts="${jattr(pts)}" data-max="${max}" data-unit="${esc(unit)}"><h3>${title}<span>${stat}</span></h3>
<div class="cv"><div class="yax">${yl}</div><div class="plot" role="img" aria-label="${esc(title)}"><svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">${grid}<path class="ar" d="${area}"/><path class="ln" d="${line}" vector-effect="non-scaling-stroke"/></svg><div class="xh"></div><div class="dot"></div></div><div class="xax">${xl}</div></div></div>`;
}

function barChart(title, items, unit, stat) {
  if (!items.length) return `<div class="chart"><h3>${title}</h3><div class="empty">مفيش بيانات لسه.</div></div>`;
  const max = niceMax(Math.max(...items.map((x) => x[1])));
  const cols = items.map(([, v], i) => `<div class="c${v ? '' : ' z'}" data-i="${i}"><i style="height:${((v / max) * 100).toFixed(1)}%"></i></div>`).join('');
  const yl = [0, 0.5, 1].map((f) => `<span style="bottom:${f * 100}%">${num(max * f)}</span>`).join('');
  const n = items.length;
  let xl = '';
  [0, Math.floor(n / 2), n - 1].forEach((i, j) => { xl += `<span class="${j === 0 ? 'r0' : j === 2 ? 'l0' : ''}" style="right:${j === 0 ? 0 : (((i + 0.5) / n) * 100).toFixed(2)}%">${esc(items[i][0])}</span>`; });
  return `<div class="chart hov" data-pts="${jattr(items)}" data-max="${max}" data-unit="${esc(unit)}"><h3>${title}<span>${stat}</span></h3>
<div class="cv"><div class="yax">${yl}</div><div class="bars" role="img" aria-label="${esc(title)}">${cols}</div><div class="xax">${xl}</div></div></div>`;
}

// A small trend line: pts = [[label, value], …], oldest first (drawn right to left), hover shows each point.
function sparkLine(pts, unit, label) {
  if (!pts || pts.length < 2) return '';
  const vals = pts.map((x) => +x[1] || 0);
  const max = niceMax(Math.max(...vals, 1));
  const n = vals.length;
  const X = (i) => 100 - (i * 100) / (n - 1);
  const Y = (v) => 24 - (v / max) * 22;
  const line = vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
  return `<span class="spark hov" data-pts="${jattr(pts)}" data-max="${max}" data-unit="${esc(unit)}" role="img" aria-label="${esc(label)}"><svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path class="ar" d="${line}L${X(n - 1)},24L${X(0)},24Z"/><path class="ln" d="${line}" vector-effect="non-scaling-stroke"/></svg><span class="dot"></span></span>`;
}
function spark(weekly) {
  const w = Array.isArray(weekly) ? weekly : [];
  if (!w.length) return '<span class="muted">—</span>';
  if (w.length === 1) return `<span class="muted">${num(w[0].uses)}</span>`;
  return sparkLine(w.map((x) => [`أسبوع ${dateShortAr(x.week)} · ${num(x.users)} مستخدم`, +x.uses || 0]), 'مرة', 'آخر ١٢ أسبوع');
}

// A dial: half a circle from the right (empty) over the top to the left (full), the thresholds as a thin outer band.
const P = (t, r) => { const a = Math.PI * Math.min(1, Math.max(0, t)); return [(60 + r * Math.cos(a)).toFixed(2), (62 - r * Math.sin(a)).toFixed(2)]; };
const arc = (t0, t1, r) => { const [x0, y0] = P(t0, r); const [x1, y1] = P(t1, r); return `M${x0},${y0}A${r},${r} 0 0 0 ${x1},${y1}`; };
function dial(f, lv, L) {
  const zones = `<path class="z ok" d="${arc(0, L.WARN - 0.005, 56)}"/><path class="z amber" d="${arc(L.WARN + 0.005, L.CRIT - 0.005, 56)}"/><path class="z red" d="${arc(L.CRIT + 0.005, 1, 56)}"/>`;
  const ticks = [L.WARN, L.CRIT].map((t) => { const [a, b] = P(t, 38); const [c, e] = P(t, 58); return `<line class="tk" x1="${a}" y1="${b}" x2="${c}" y2="${e}"/>`; }).join('');
  const val = f == null || f <= 0 ? '' : `<path class="val ${lv}" d="${arc(0, Math.max(0.012, Math.min(1, f)), 46)}"/>`;
  return `<svg viewBox="0 0 120 66" aria-hidden="true"><path class="trk" d="${arc(0, 1, 46)}"/>${val}${zones}${ticks}</svg>`;
}
const pctText = (f) => (f > 0 && f < 0.005 ? 'أقل من ١٪' : pctAr(f));
// A limit as a dial card (`sub` = bucket bars under it).
function gauge(label, used, limit, L, fmt, note = '', subs = '') {
  const wide = subs ? ' wide' : '';
  if (used == null) return `<div class="gc${wide}"><div class="gl">${label}</div><div class="dial">${dial(null, 'ok', L)}<div class="pc muted">—</div></div><div class="of">—</div><div class="st">${pill('mute', 'مش متاح')}</div></div>`;
  const f = limit > 0 ? used / limit : 0;
  const lv = lvlOf(f, L);
  const card = `<div class="dial" role="meter" aria-valuemin="0" aria-valuemax="${limit}" aria-valuenow="${used}" aria-label="${esc(label.replace(/<[^>]+>/g, ''))}">${dial(f, lv, L)}<div class="pc">${pctText(f)}</div></div><div class="of">${fmt(used)} من ${fmt(limit)}</div><div class="st">${pill(lv, `${LV[lv][1]} ${LV[lv][0]}`)}${note ? `<span>${note}</span>` : ''}</div>`;
  return `<div class="gc${wide}"><div class="gl">${label}</div>${subs ? `<div class="gin"><div>${card}</div><div class="subs">${subs}</div></div>` : card}</div>`;
}
// A thin bar with the two thresholds marked (a storage bucket).
function subBar(label, used, limit, L, fmt) {
  const f = limit > 0 ? used / limit : 0;
  const lv = lvlOf(f, L);
  return `<div class="sb"><div class="row"><b>${label}</b><span>${fmt(used)} من ${fmt(limit)} · ${pctText(f)}</span></div><div class="bar ${lv}" role="meter" aria-valuemin="0" aria-valuemax="${limit}" aria-valuenow="${used}" aria-label="${esc(label.replace(/<[^>]+>/g, ''))}"><i style="width:${Math.min(100, f * 100).toFixed(1)}%"></i><span class="th" style="inset-inline-start:${L.WARN * 100}%"></span><span class="th c" style="inset-inline-start:${L.CRIT * 100}%"></span></div></div>`;
}

/* ---------- alarms by section ---------- */
function alarmCounts(d) {
  const c = {};
  const bump = (sec, lv) => { c[sec] = c[sec] || { red: 0, amber: 0 }; c[sec][lv]++; };
  for (const a of d.alarms) {
    if (a.level === 'ok') continue;
    bump('alarms', a.level);
    if (AREA_SEC[a.area]) bump(AREA_SEC[a.area], a.level);
  }
  return c;
}
const countBadge = (c) => (!c ? '' : `<span class="nb ${c.red ? 'red' : 'amber'}" title="${c.red ? `${num(c.red)} مهم` : ''}${c.red && c.amber ? ' · ' : ''}${c.amber ? `${num(c.amber)} خلي بالك` : ''}">${num(c.red + c.amber)}</span>`);

/* ---------- sections ---------- */
function alarmsSec(d) {
  const bad = d.alarms.filter((a) => a.level !== 'ok');
  const ok = d.alarms.filter((a) => a.level === 'ok');
  const where = (a) => { const s = AREA_SEC[a.area] && SECTIONS.find((x) => x[0] === AREA_SEC[a.area]); return s ? `<a class="where" href="#${s[0]}">${s[1]}</a>` : ''; };
  const row = (a) => `<div class="al ${a.level}"><span class="ico" aria-hidden="true">${LV[a.level][1]}</span><div class="txt"><span class="lvl">${LV[a.level][0]}:</span>${esc(a.text)}</div>${where(a)}</div>`;
  const red = bad.filter((a) => a.level === 'red').length;
  const amber = bad.length - red;
  let body;
  if (!bad.length) {
    body = `<div class="alarms"><div class="al ok"><span class="ico" aria-hidden="true">✓</span><div class="txt"><span class="lvl">كله تمام.</span>مفيش حاجة محتاجاك دلوقتي.</div></div></div>`;
    if (ok.length) body += `<details class="fold"><summary>اللي اتشاف (${num(ok.length)})</summary><div class="alarms">${ok.map(row).join('')}</div></details>`;
  } else {
    body = `<div class="alarms">${bad.map(row).join('')}</div>`;
    if (ok.length) body += `<details class="fold"><summary>${num(ok.length)} حاجات تانية تمام</summary><div class="alarms">${ok.map(row).join('')}</div></details>`;
  }
  const extra = `<div class="alsum">${red ? pill('red', `${num(red)} مهم`) : ''}${amber ? pill('amber', `${num(amber)} خلي بالك`) : ''}${!bad.length ? pill('ok', 'تمام') : ''}</div>`;
  return section('alarms', body, extra);
}

// Trend series for the KPI tiles, oldest first.
function trends(d) {
  const today = d.summary.today;
  const daily = [...(d.db.views.daily || [])].sort((a, b) => (a.day < b.day ? -1 : 1));
  const days = (field, n, unit) => daily.filter((r) => r.day > addDays(today, -n)).map((r) => [dateShortAr(r.day), +r[field] || 0]);
  const weeks = (field, n) => {
    const wk = new Map();
    for (let w = weekStart(addDays(today, -7 * (n - 1))); w <= today; w = addDays(w, 7)) wk.set(w, 0);
    for (const r of daily) { const w = weekStart(r.day); if (wk.has(w)) wk.set(w, wk.get(w) + (+r[field] || 0)); }
    return [...wk.entries()].map(([w, v]) => [`أسبوع ${dateShortAr(w)}`, v]);
  };
  const upTo = (list, field, n) => {
    const ds = list.map((x) => cairoDay(x[field])).filter(Boolean);
    const out = [];
    for (let i = n - 1; i >= 0; i--) { const day = addDays(today, -i); out.push([dateShortAr(day), ds.filter((x) => x <= day).length]); }
    return out;
  };
  return {
    members: d.db.views.members ? upTo(d.db.views.members, 'signed_up', 30) : null,
    activeDay: daily.length ? days('active_users', 30) : null,
    activeWeek: daily.length ? weeks('active_users', 12) : null,
    activeMonth: daily.length ? weeks('active_users', 26) : null,
    circles: d.db.views.circles ? upTo(d.db.views.circles, 'created', 30) : null,
    pages: daily.length ? days('pages', 30) : null,
    newMembers: daily.length ? weeks('new_users', 12) : null,
  };
}

function summarySec(d) {
  const s = d.summary;
  if (!d.db.views.members && !d.db.views.daily) return section('summary', naLine('الملخص'));
  const T = trends(d);
  const sp = (pts, unit, label) => sparkLine(pts, unit, label);
  const t = [
    tile('الأعضاء', num(s.members), delta(s.members, s.members - s.new_7d), '', sp(T.members, 'عضو', 'الأعضاء آخر ٣٠ يوم')),
    tile('نشطين النهارده', num(s.active_today), s.active_today_prev == null ? '<span class="muted">—</span>' : delta(s.active_today, s.active_today_prev, 'abs', 'عن نفس اليوم الأسبوع اللي فات'), '', sp(T.activeDay, 'مستخدم', 'النشطين كل يوم آخر ٣٠ يوم')),
    tile('نشطين الأسبوع ده', num(s.active_7d), s.activity_change_7d == null ? '<span class="muted">جديد الأسبوع ده</span>' : delta(0, s.activity_change_7d, 'pct', 'نشاط عن الأسبوع اللي فات'), s.members ? `من ${num(s.members)}` : '', sp(T.activeWeek, 'يوم نشاط', 'النشاط كل أسبوع آخر ١٢ أسبوع')),
    tile('نشطين الشهر ده', num(s.active_30d), s.activity_change_30d == null ? '<span class="muted">جديد الشهر ده</span>' : delta(0, s.activity_change_30d, 'pct', 'نشاط عن الشهر اللي فات'), s.members ? `من ${num(s.members)}` : '', sp(T.activeMonth, 'يوم نشاط', 'النشاط كل أسبوع آخر ٢٦ أسبوع')),
    tile('الحلقات', num(s.circles), delta(s.circles, s.circles - s.circles_new_7d), '', sp(T.circles, 'حلقة', 'الحلقات آخر ٣٠ يوم')),
    tile('حلقات نشطة', num(s.circles_active_7d), '<span class="muted">فيها نشاط آخر ٧ أيام</span>', s.circles ? `من ${num(s.circles)}` : ''),
    tile('صفحات الأسبوع ده', num(s.pages_7d), delta(s.pages_7d, s.pages_prev_7d), '', sp(T.pages, 'صفحة', 'الصفحات كل يوم آخر ٣٠ يوم')),
    tile('أعضاء جداد الأسبوع ده', num(s.new_7d), delta(s.new_7d, s.new_prev_7d), '', sp(T.newMembers, 'عضو', 'الأعضاء الجداد كل أسبوع آخر ١٢ أسبوع')),
  ];
  return section('summary', `<div class="tiles">${t.join('')}</div>`);
}

function limitsSec(d) {
  const L = d.limits;
  const lim = d.db.views.limits?.[0];
  if (!lim) return section('limits', naLine('الحدود'));
  const st = lim.storage && typeof lim.storage === 'object' ? lim.storage : null;
  const tot = st ? Object.values(st).reduce((a, b) => a + (+b || 0), 0) : null;
  const buckets = st ? Object.entries(st).sort((a, b) => b[1] - a[1]).map(([k, v]) => subBar(`ملفات ${ltr(k)}`, +v, L.STORAGE_BYTES, L, bytesAr)).join('') : '';
  const g = [
    gauge('حجم قاعدة البيانات', lim.db_bytes == null ? null : +lim.db_bytes, L.DB_BYTES, L, bytesAr),
    gauge('كل الملفات', tot, L.STORAGE_BYTES, L, bytesAr, '', buckets),
    gauge('الحسابات', lim.auth_users == null ? null : +lim.auth_users, L.MAU, L, num, 'مقارنة بحد المستخدمين الشهري'),
    gauge('نشطين في الشهر (MAU)', lim.mau == null ? null : +lim.mau, L.MAU, L, num),
    gauge('إيميلات آخر ساعة', lim.emails_1h == null ? null : +lim.emails_1h, L.AUTH_EMAILS_PER_HOUR, L, num, 'حد Supabase للإيميلات في الساعة (تقريبي)'),
    gauge('إيميلات آخر ٢٤ ساعة', lim.emails_24h == null ? null : +lim.emails_24h, L.EMAILS_PER_DAY, L, num, 'حد جيميل في اليوم (تقريبي)'),
  ];
  const key = `<div class="gkey"><span><i style="background:var(--ok)"></i>تمام لحد ${pctAr(L.WARN)}</span><span><i style="background:var(--warn)"></i>خلي بالك من ${pctAr(L.WARN)}</span><span><i style="background:var(--bad)"></i>مهم من ${pctAr(L.CRIT)}</span></div>`;
  let lw = '';
  if (lim.last_write) {
    const days = (Date.parse(d.now) - Date.parse(lim.last_write)) / 86400000;
    const lv = days > 6 ? 'red' : days > 5 ? 'amber' : 'ok';
    lw = `<p class="lw">${pill(lv, `آخر كتابة ${hoursAgoAr(Date.parse(d.now) - Date.parse(lim.last_write))}`)}<span>آخر كتابة في القاعدة: ${dateTimeAr(lim.last_write)} (${hoursAgoAr(Date.parse(d.now) - Date.parse(lim.last_write))}). الخطة المجانية بتوقف المشروع بعد ٧ أيام من غير نشاط.</span></p>`;
  }
  return section('limits', `<div class="gauges">${g.join('')}</div>${key}${lw}`);
}

function activitySec(d) {
  const today = d.summary.today;
  const daily = [...(d.db.views.daily || [])].sort((a, b) => (a.day < b.day ? -1 : 1));
  if (!d.db.views.daily) return section('activity', naLine('النشاط'));
  const last = daily.length ? daily[daily.length - 1] : null;
  const sum30 = (f) => daily.filter((r) => r.day > addDays(today, -30)).reduce((s, r) => s + (+r[f] || 0), 0);
  // new members per week (Saturday weeks), the last 26
  const wk = new Map();
  const first = weekStart(addDays(today, -7 * 25));
  for (let w = first; w <= today; w = addDays(w, 7)) wk.set(w, 0);
  for (const r of daily) { const w = weekStart(r.day); if (wk.has(w)) wk.set(w, wk.get(w) + (+r.new_users || 0)); }
  const weeks = [...wk.entries()].map(([w, v]) => [dateShortAr(w), v]);
  const charts = [
    lineChart('المستخدمين النشطين كل يوم', daily, 'active_users', 'مستخدم', last ? `النهارده ${num(last.active_users)}` : ''),
    lineChart('الصفحات المقروءة كل يوم', daily, 'pages', 'صفحة', `آخر ٣٠ يوم ${num(sum30('pages'))}`),
    barChart('أعضاء جداد كل أسبوع', daily.length ? weeks : [], 'عضو', `آخر ٢٦ أسبوع ${num(weeks.reduce((s, x) => s + x[1], 0))}`),
    lineChart('مرات فتح التطبيق كل يوم', daily, 'app_opens', 'مرة', `آخر ٣٠ يوم ${num(sum30('app_opens'))}`),
  ];
  const ret = d.db.views.retention;
  let rt;
  if (!ret) rt = naLine('جدول الرجوع');
  else if (!ret.length) rt = '<div class="empty">مفيش أعضاء اشتركوا لسه.</div>';
  else {
    const cell = (v, base) => {
      if (v == null) return '<td class="c muted" data-v="">—</td>';
      const f = base ? v / base : 0;
      return `<td class="c n" data-v="${v}" style="background:color-mix(in srgb,var(--chart) ${Math.round(f * 45)}%,transparent)">${num(v)} <span class="muted sm">(${pctAr(f)})</span></td>`;
    };
    const rows = [...ret].sort((a, b) => (a.cohort_week < b.cohort_week ? 1 : -1)).map((r) => `<tr><td data-v="${esc(r.cohort_week)}">أسبوع ${dateShortAr(r.cohort_week)}</td><td class="n" data-v="${+r.signed_up || 0}">${num(r.signed_up)}</td>${cell(r.active_w1, +r.signed_up)}${cell(r.active_w2, +r.signed_up)}${cell(r.active_w4, +r.signed_up)}</tr>`).join('');
    rt = `${filterBox('rt', ret.length, 'فلتر الأسابيع')}<div class="tw"><table id="rt" class="ret sortable"><thead><tr><th data-sort>الأسبوع اللي اشتركوا فيه</th><th data-sort class="n">اشتركوا</th><th data-sort class="c">رجعوا بعد أسبوع</th><th data-sort class="c">بعد أسبوعين</th><th data-sort class="c">بعد ٤ أسابيع</th></tr></thead><tbody>${rows}</tbody></table></div><p class="muted sm" style="margin-top:6px">«—» = لسه الوقت ما جاش.</p>`;
  }
  return section('activity', `<div class="charts">${charts.join('')}</div><h3 class="sub-h">الرجوع: مين من الجداد فضل يستخدم التطبيق</h3>${rt}`);
}

function featuresSec(d) {
  const F = d.db.views.features;
  if (!F) return section('features', naLine('المزايا'));
  const names = d.keys.names || {};
  const name = (k) => names[k] || k;
  const today = d.summary.today;
  const used = F.filter((f) => +f.uses_30d > 0).sort((a, b) => b.uses_30d - a.uses_30d || b.users_30d - a.users_30d);
  const usedKeys = new Set(used.map((f) => f.key));
  const byKey = Object.fromEntries(F.map((f) => [f.key, f]));
  const idle = [...new Set([...(d.keys.order || []), ...F.map((f) => f.key)])].filter((k) => !usedKeys.has(k));
  const wsum = (f) => (Array.isArray(f.weekly) ? f.weekly.reduce((s, x) => s + (+x.uses || 0), 0) : '');
  const row = (f) => `<tr data-q="${esc((name(f.key) + ' ' + f.key).toLowerCase())}"><td data-v="${esc(name(f.key))}"><div>${esc(name(f.key))}</div><div class="muted mono key" dir="ltr">${esc(f.key)}</div></td><td class="n" data-v="${+f.users_30d || 0}">${num(f.users_30d)}</td><td class="n" data-v="${+f.uses_30d || 0}">${num(f.uses_30d)}</td><td class="n" data-v="${+f.circles_30d || 0}">${num(f.circles_30d)}</td><td data-v="${wsum(f)}">${spark(f.weekly)}</td><td data-v="${f.last_day ? -dayDiff(today, f.last_day) : ''}">${f.last_day ? agoAr(dayDiff(today, f.last_day)) : '—'}</td></tr>`;
  const table = used.length
    ? `${filterBox('ft', used.length, 'فلتر المزايا بالاسم أو المفتاح')}<div class="tw"><table id="ft" class="sortable"><thead><tr><th data-sort>الميزة</th><th data-sort class="n">مستخدمين</th><th data-sort class="n" aria-sort="descending">مرات</th><th data-sort class="n">حلقات</th><th data-sort>آخر ١٢ أسبوع</th><th data-sort>آخر استخدام</th></tr></thead><tbody>${used.map(row).join('')}</tbody></table></div>`
    : '<div class="empty">ماحدش استخدم أي ميزة آخر ٣٠ يوم (أو العدّاد لسه ما بعتش حاجة).</div>';
  const idleHtml = idle.length
    ? `<details class="fold"><summary>مزايا ماحدش استخدمها آخر ٣٠ يوم (${num(idle.length)})</summary><ul class="plain">${idle.map((k) => `<li><span>${esc(name(k))} <span class="muted mono ltr">${esc(k)}</span></span><span class="muted sm">${byKey[k]?.last_day ? 'آخر مرة ' + agoAr(dayDiff(today, byKey[k].last_day)) : 'عمرها ما اتستخدمت'}</span></li>`).join('')}</ul></details>`
    : '';
  const keyNote = d.keys.ok ? '' : '<p class="muted sm" style="margin-top:8px">مقدرتش أقرا أسماء المزايا من site/js/usage.js، فبيظهر اسم المفتاح.</p>';
  return section('features', `<p class="muted sm" style="margin:-4px 0 10px">«مستخدمين» = أعضاء مختلفين، «مرات» = كل الاستخدامات، «حلقات» = حلقات مختلفة. الخط الصغير = المرات كل أسبوع (الأحدث على الشمال).</p>${table}${idleHtml}${keyNote}`);
}

const planPill = (paid) => pill(paid ? 'ok' : 'mute', paid ? 'مشترك' : 'مجاني');
function memberPanel(m, mf, d, i) {
  const names = d.keys.names || {};
  const today = d.summary.today;
  const paid = m.plan && m.plan !== 'free';
  const rows = mf.filter((r) => r.uid === m.uid).sort((a, b) => b.n_30d - a.n_30d || b.n_all - a.n_all);
  const max = Math.max(1, ...rows.map((r) => +r.n_30d || 0));
  const feats = rows.length
    ? rows.map((r) => `<div class="fbar"><span>${esc(names[r.key] || r.key)}</span><b class="n">${num(r.n_30d)}</b><div class="bar"><i style="width:${(((+r.n_30d || 0) / max) * 100).toFixed(1)}%"></i></div><span class="m">آخر ٣٠ يوم ${num(r.n_30d)} · كله ${num(r.n_all)} · آخر مرة ${r.last_day ? agoAr(dayDiff(today, r.last_day)) : '—'}</span></div>`).join('')
    : '<div class="empty">مفيش استخدام متسجّل (ممكن يكون قافل عدّاد الاستخدام من الإعدادات).</div>';
  const circles = Array.isArray(m.circles) && m.circles.length
    ? `<ul class="plain">${m.circles.map((c) => `<li><span>${bdi(c.name || '—')}</span><span class="muted sm">${ROLE[c.role] || esc(c.role || '')}${c.joined ? ' · من ' + dateAr(c.joined) : ''}</span></li>`).join('')}</ul>`
    : '<div class="empty">مش في أي حلقة.</div>';
  const purchases = Array.isArray(m.purchases) && m.purchases.length
    ? `<ul class="plain">${m.purchases.map((p) => { const x = normP(p); return `<li><span>${esc(x.item || 'شراء')}</span><span class="muted sm">${num(x.amount)} ${esc(x.currency)} · ${dateAr(x.at)}</span></li>`; }).join('')}</ul>`
    : '<div class="empty">لسه مفيش مشتريات.</div>';
  const la = m.last_active ? dayDiff(today, cairoDay(m.last_active)) : null;
  return `<template id="m-${i}"><div class="ph"><h2>${bdi(m.nick || 'من غير اسم')} ${planPill(paid)}</h2><button type="button" data-close aria-label="اقفل">×</button></div>
<div class="pb"><div class="ltr" style="text-align:end;color:var(--ink2)">${esc(m.email || '—')}</div>
<div class="box"><h3>الحساب</h3><dl class="kv"><dt>اشترك</dt><dd>${dateAr(m.signed_up)}</dd><dt>آخر دخول</dt><dd>${m.last_sign_in ? dateAr(m.last_sign_in) : '—'}</dd><dt>آخر نشاط</dt><dd>${la == null ? 'لسه' : agoAr(la) + ' · ' + dateAr(m.last_active)}</dd></dl></div>
<div class="box"><h3>الحلقات</h3>${circles}</div>
<div class="box"><h3>القراية</h3><dl class="kv"><dt>صفحات آخر ٣٠ يوم</dt><dd>${num(m.pages_30d)}</dd><dt>كل الصفحات</dt><dd>${num(m.pages_total)}</dd><dt>أيام قرا فيها (٣٠ يوم)</dt><dd>${num(m.days_read_30d)}</dd></dl></div>
<div class="box"><h3>اللي كتبه</h3><dl class="kv"><dt>ملاحظات</dt><dd>${num(m.notes)}</dd><dt>رسايل</dt><dd>${num(m.msgs)}</dd><dt>صور</dt><dd>${num(m.pics)}</dd><dt>رسايل صوتية</dt><dd>${num(m.voice)}</dd><dt>كتب ضافها</dt><dd>${num(m.books_added)}</dd></dl></div>
<div class="box"><h3>المزايا</h3>${feats}</div>
<div class="box"><h3>الخطة والمشتريات</h3><dl class="kv" style="margin-bottom:8px"><dt>الخطة</dt><dd>${planPill(paid)}${paid ? ' ' + esc(m.plan) : ''}</dd><dt>صرف</dt><dd>${num(m.spent)}</dd></dl>${purchases}</div>
<div class="muted mono ltr" style="text-align:end">${esc(m.uid)}</div></div></template>`;
}
const normP = (p) => (p && typeof p === 'object' ? { at: p.at || p.date || p.created_at || p.purchased_at || null, amount: +(p.amount ?? p.price ?? p.total ?? 0) || 0, currency: p.currency || '', item: p.item || p.product || p.sku || p.name || p.plan || '' } : { at: null, amount: 0, currency: '', item: String(p ?? '') });
// How recent a member's last activity is, as a status pill.
const agoPill = (la) => (la == null ? pill('mute', 'لسه') : pill(la <= 7 ? 'ok' : la <= 30 ? 'amber' : 'mute', agoAr(la)));

function membersSec(d) {
  const M = d.db.views.members;
  if (!M) return section('members', naLine('الأعضاء'));
  if (!M.length) return section('members', '<div class="empty">مفيش أعضاء لسه.</div>');
  const mf = d.db.views.member_features || [];
  const today = d.summary.today;
  const list = [...M].sort((a, b) => String(b.last_active || '').localeCompare(String(a.last_active || '')));
  const rows = list.map((m, i) => {
    const paid = m.plan && m.plan !== 'free';
    const cs = Array.isArray(m.circles) ? m.circles : [];
    const la = m.last_active ? dayDiff(today, cairoDay(m.last_active)) : null;
    const nf = m.features_30d && typeof m.features_30d === 'object' ? Object.keys(m.features_30d).length : 0;
    const q = [m.nick, m.email, ...cs.map((c) => c.name)].filter(Boolean).join(' ').toLowerCase();
    return `<tr class="click" tabindex="0" data-m="${i}" data-q="${esc(q)}"><td data-v="${esc(m.nick || '')}">${m.nick ? bdi(m.nick) : '<span class="muted">من غير اسم</span>'}</td><td data-v="${esc(m.email || '')}"><span class="ltr">${esc(m.email || '—')}</span></td><td class="wrap-cell" data-v="${cs.length}">${cs.length ? cs.map((c) => `<span class="chip">${bdi(c.name || '—')}</span>`).join('') : '<span class="muted">مفيش</span>'}</td><td data-v="${Date.parse(m.signed_up) || ''}">${dateShortAr(m.signed_up)}</td><td data-v="${la == null ? '' : -la}">${agoPill(la)}</td><td class="n" data-v="${+m.pages_30d || 0}">${num(m.pages_30d)}</td><td class="n" data-v="${+m.pages_total || 0}">${num(m.pages_total)}</td><td class="n" data-v="${+m.notes || 0}">${num(m.notes)}</td><td class="n" data-v="${+m.msgs || 0}">${num(m.msgs)}</td><td class="n" data-v="${nf}">${num(nf)}</td><td data-v="${paid ? 1 : 0}">${planPill(paid)}</td><td class="n" data-v="${+m.spent || 0}">${num(m.spent)}</td></tr>`;
  }).join('');
  const panels = list.map((m, i) => memberPanel(m, mf, d, i)).join('');
  return section('members', `${filterBox('mt', list.length, 'دوّر بالاسم أو الإيميل أو الحلقة', 'mq', 'mcount')}
<div class="tw"><table id="mt" class="sortable"><thead><tr><th data-sort>الاسم</th><th data-sort>الإيميل</th><th data-sort>الحلقات</th><th data-sort>اشترك</th><th data-sort aria-sort="descending">آخر نشاط</th><th data-sort class="n">صفحات ٣٠ يوم</th><th data-sort class="n">كل الصفحات</th><th data-sort class="n">ملاحظات</th><th data-sort class="n">رسايل</th><th data-sort class="n">مزايا</th><th data-sort>الخطة</th><th data-sort class="n">صرف</th></tr></thead><tbody>${rows}</tbody></table></div>${panels}`);
}

function circlesSec(d) {
  const C = d.db.views.circles;
  if (!C) return section('circles', naLine('الحلقات'));
  if (!C.length) return section('circles', '<div class="empty">مفيش حلقات لسه.</div>');
  const rows = [...C].sort((a, b) => (+b.docs_30d || 0) - (+a.docs_30d || 0)).map((c) => `<tr><td data-v="${esc(c.name || '')}">${bdi(c.name || '—')}<div class="muted sm">من ${dateAr(c.created)}</div></td><td data-v="${esc(c.owner_email || '')}"><span class="ltr">${esc(c.owner_email || '—')}</span></td><td class="n" data-v="${+c.members || 0}">${num(c.members)}</td><td class="n" data-v="${+c.active_7d || 0}">${num(c.active_7d)}</td><td class="n" data-v="${+c.books || 0}">${num(c.books)}</td><td class="n" data-v="${+c.docs_30d || 0}">${num(c.docs_30d)}</td><td class="n" data-v="${+c.storage_bytes || 0}">${bytesAr(c.storage_bytes)}</td></tr>`).join('');
  return section('circles', `${filterBox('ct', C.length, 'فلتر بالاسم أو الإيميل')}<div class="tw"><table id="ct" class="sortable"><thead><tr><th data-sort>الحلقة</th><th data-sort>صاحبها</th><th data-sort class="n">الأعضاء</th><th data-sort class="n">نشطين الأسبوع ده</th><th data-sort class="n">الكتب</th><th data-sort class="n" aria-sort="descending">نشاط ٣٠ يوم</th><th data-sort class="n">التخزين</th></tr></thead><tbody>${rows}</tbody></table></div><p class="muted sm" style="margin-top:6px">«نشاط ٣٠ يوم» = ملاحظات ورسايل وتقدّم واتكتبت أو اتعدّلت آخر ٣٠ يوم. «التخزين» = ملفات الكتب والصور.</p>`);
}

function moneySec(d) {
  const s = d.summary;
  if (!d.db.views.members) return section('money', naLine('المشتريات'));
  if (!s.paying && !s.purchases.length) {
    return section('money', `<div class="calm"><span aria-hidden="true">🌱</span><span>لسه مفيش مدفوعات — كل الأعضاء على الخطة المجانية. القسم ده هيتملا لوحده أول ما يبقى فيه اشتراكات أو مشتريات.</span></div>`);
  }
  const tiles = [tile('أعضاء مشتركين', num(s.paying), `<span class="muted">من ${num(s.members)}</span>`), tile('فلوس الشهر ده', num(s.revenue_month), ''), tile('كل الفلوس', num(s.revenue_all), '')];
  const P10 = s.purchases.slice(0, 10);
  const latest = P10.map((p) => `<tr><td data-v="${esc(p.nick || '')}">${bdi(p.nick || '')}</td><td data-v="${esc(p.email || '')}"><span class="ltr muted sm">${esc(p.email || '')}</span></td><td data-v="${esc(p.item || 'شراء')}">${esc(p.item || 'شراء')}</td><td class="n" data-v="${p.amount}">${num(p.amount)} ${esc(p.currency)}</td><td data-v="${Date.parse(p.at) || ''}">${dateAr(p.at)}</td></tr>`).join('');
  const table = latest ? `${filterBox('pt', P10.length, 'فلتر المشتريات')}<div class="tw"><table id="pt" class="sortable"><thead><tr><th data-sort>العضو</th><th data-sort>الإيميل</th><th data-sort>اشترى</th><th data-sort class="n">المبلغ</th><th data-sort aria-sort="descending">إمتى</th></tr></thead><tbody>${latest}</tbody></table></div>` : '<div class="empty">لسه مفيش مشتريات.</div>';
  return section('money', `<div class="tiles" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">${tiles.join('')}</div><h3 class="sub-h">آخر المشتريات</h3>${table}`);
}

function deploySec(d) {
  const gh = d.github;
  const now = Date.parse(d.now);
  let runs;
  if (!gh || !gh.ok) runs = '<div class="na">مش متاح — مقدرتش أوصل لجيت هب (لا gh.exe ولا الـ API العام).</div>';
  else {
    const R = Object.entries(gh.runs || {});
    const rows = R.map(([name, r]) => {
      if (!r) return `<tr><td data-v="${esc(name)}"><span class="ltr">${esc(name)}</span></td><td data-v="">${pill('mute', 'مش متاح')}</td><td data-v=""></td><td></td></tr>`;
      const [w, cls] = r.status !== 'completed' ? ['شغال دلوقتي', 'acc'] : RUN[r.conclusion] || [r.conclusion || '—', 'mute'];
      return `<tr><td data-v="${esc(name)}"><span class="ltr">${esc(name)}</span></td><td data-v="${esc(w)}">${pill(cls, w)}</td><td data-v="${Date.parse(r.at) || ''}">${hoursAgoAr(now - Date.parse(r.at))}<div class="muted sm">${dateTimeAr(r.at)}</div></td><td>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">افتح</a>` : ''}</td></tr>`;
    }).join('');
    const sig = gh.signing_last_success ? `<p class="muted sm" style="margin-top:6px">آخر تشغيل ناجح لـ <span class="ltr">keep-signing-key</span>: ${hoursAgoAr(now - Date.parse(gh.signing_last_success))}.</p>` : '';
    runs = `${filterBox('rn', R.length, 'فلتر الـ workflows')}<div class="tw short"><table id="rn" class="sortable"><thead><tr><th data-sort>الـ workflow</th><th data-sort>آخر تشغيل</th><th data-sort>إمتى</th><th><span class="sr">الرابط</span></th></tr></thead><tbody>${rows}</tbody></table></div>${sig}`;
  }
  const rel = gh?.release;
  const apk = rel
    ? `<dl class="kv"><dt>الإصدار</dt><dd><span class="ltr">${esc(rel.tag)}</span></dd><dt>اتنشر</dt><dd>${dateTimeAr(rel.at)} (${hoursAgoAr(now - Date.parse(rel.at))})</dd><dt>حجم الـ APK</dt><dd>${bytesAr(rel.apk_bytes)}</dd>${rel.url ? `<dt></dt><dd><a href="${esc(rel.url)}" target="_blank" rel="noopener">صفحة الإصدار</a></dd>` : ''}</dl>`
    : '<div class="na">مش متاح.</div>';
  const files = gh?.migration_files || null;
  const applied = d.db.views.migrations;
  let mig;
  if (!files && !applied) mig = '<div class="na">مش متاح.</div>';
  else {
    const done = new Set((applied || []).map((m) => String(m.name).replace(/\.sql$/, '')));
    const missing = files && applied ? files.filter((f) => !done.has(f.replace(/\.sql$/, ''))) : [];
    const src = gh?.migration_source === 'local' ? ' (من النسخة اللي على الجهاز، مش main)' : gh?.migration_source === 'main' ? ' على main' : '';
    const recent = (applied || []).slice().sort((a, b) => String(b.applied_at).localeCompare(String(a.applied_at))).slice(0, 5);
    mig = `<p>${files ? `${num(files.length)} ملف${src}` : 'الملفات مش متاحة'} · ${applied ? `${num(applied.length)} متطبق` : 'المتطبق مش متاح'}${applied && !applied.length ? ' <span class="muted sm">(القاعدة مفيهاش naqra_meta.applied)</span>' : ''}</p>
${missing.length ? `<div class="alarms" style="margin-top:8px"><div class="al red"><span class="ico" aria-hidden="true">✕</span><div class="txt"><span class="lvl">لسه ما اتطبقش:</span>${missing.map((f) => `<div class="ltr mono">${esc(f)}</div>`).join('')}</div></div></div>` : files && applied ? `<p style="margin-top:6px">${pill('ok', 'كلهم متطبقين')}</p>` : ''}
${recent.length ? `<h3 class="sub-h" style="font-size:.82rem">آخر اللي اتطبق</h3><ul class="plain">${recent.map((m) => `<li><span class="ltr mono">${esc(m.name)}</span><span class="muted sm">${dateAr(m.applied_at)}</span></li>`).join('')}</ul>` : ''}`;
  }
  return section('deploy', `${runs}<div class="two" style="margin-top:12px"><div class="box"><h3>آخر APK</h3>${apk}</div><div class="box"><h3>ملفات قاعدة البيانات</h3>${mig}</div></div>`);
}

function releaseSec(d) {
  const c = d.checklist;
  if (!c.ok) return section('release', '<div class="na">مقدرتش أقرا docs/RELEASE-CHECKLIST.md.</div>');
  if (!c.items.length) return section('release', '<div class="empty">القايمة فاضية.</div>');
  const done = c.items.filter((x) => x.done).length;
  const md = (s) => esc(s).replace(/`([^`]+)`/g, '<code dir="ltr">$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  const groups = [];
  for (const it of c.items) { const g = groups.find((x) => x.name === it.group); if (g) g.items.push(it); else groups.push({ name: it.group, items: [it] }); }
  const lists = groups.map((g) => { const gd = g.items.filter((x) => x.done).length; return `${g.name ? `<h3 class="sub-h">${esc(g.name)} <span class="muted sm">${num(gd)} من ${num(g.items.length)}</span></h3>` : ''}<ul class="cl">${g.items.map((it) => `<li class="${it.done ? 'done' : ''}"><span class="bx" aria-hidden="true">${it.done ? '✓' : ''}</span><span class="t">${md(it.text)}</span><span class="sr">${it.done ? 'خلصت' : 'لسه'}</span></li>`).join('')}</ul>`; }).join('');
  const extra = pill(done === c.items.length ? 'ok' : 'amber', `${num(done)} من ${num(c.items.length)}`);
  return section('release', `<div class="prog"><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${c.items.length}" aria-valuenow="${done}"><i style="width:${((done / c.items.length) * 100).toFixed(1)}%"></i></div><b>${num(done)} من ${num(c.items.length)} خلصوا</b></div>${lists}<p class="muted sm" style="margin-top:8px">القايمة جاية من <code dir="ltr">docs/RELEASE-CHECKLIST.md</code>. علشان تعلّم حاجة خلصت غيّر <code dir="ltr">[ ]</code> لـ <code dir="ltr">[x]</code> قدامها وحدّث الصفحة.</p>`, extra);
}

const SEC_FN = { summary: summarySec, alarms: alarmsSec, limits: limitsSec, activity: activitySec, features: featuresSec, members: membersSec, circles: circlesSec, money: moneySec, deploy: deploySec, release: releaseSec };
// Side menu groups: [title, first section of the group]
const GROUPS = { summary: 'نظرة عامة', features: 'الاستخدام', money: 'التشغيل' };

export function renderPage(d) {
  const sample = d.mode === 'sample';
  const body = SECTIONS.map(([id]) => SEC_FN[id](d)).join('\n');
  const counts = alarmCounts(d);
  const nav = SECTIONS.map(([id, t, , ic]) => `${GROUPS[id] ? `<div class="grp">${GROUPS[id]}</div>` : ''}<a href="#${id}">${icon(ic)}<span class="t">${t}</span>${countBadge(counts[id])}</a>`).join('');
  const all = counts.alarms;
  const red = all?.red || 0;
  const amber = all?.amber || 0;
  const alc = red || amber
    ? `${red ? `<a href="#alarms" class="pill red big">${num(red)} مهم</a>` : ''}${amber ? `<a href="#alarms" class="pill amber big">${num(amber)} خلي بالك</a>` : ''}`
    : `<a href="#alarms" class="pill ok big">كله تمام</a>`;
  const CLOCK = '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>';
  const THEME = '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor"/>';
  const INFO = '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>';
  return `<!doctype html>
<html lang="ar-EG" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta name="color-scheme" content="light dark">
<title>لوحة نقرأ سوا</title>
<style>${fontFaces()}
${CSS}</style>
</head>
<body>
<div class="app">
<aside class="side" id="side">
<div class="brand"><span class="logo" aria-hidden="true">ن</span><div class="bt"><b>لوحة نقرأ سوا</b><small>لوحة المطوّر · قراية بس</small></div><button type="button" class="menu-btn" id="menu-btn" aria-expanded="false" aria-controls="nav">☰ الأقسام${countBadge(all)}</button></div>
<nav class="nav" id="nav" aria-label="الأقسام">${nav}</nav>
<div class="side-foot">اتعملت بـ <code dir="ltr">tools/dash/report.mjs</code></div>
</aside>
<div class="main">
<header class="top">
<div class="ttl"><div><div class="crumb">لوحة المطوّر</div><h1>لوحة نقرأ سوا${sample ? '<span class="tag sample">بيانات تجريبية</span>' : ''}</h1></div></div>
<div class="when">${icon(CLOCK)}<span>آخر تحديث: ${dateTimeAr(d.generated_at)} <span id="age" data-t="${esc(d.generated_at)}"></span></span></div>
<div class="alc" aria-label="التنبيهات">${alc}</div>
<button type="button" class="tbtn" id="theme" data-m="auto" title="فاتح / غامق">${icon(THEME)}<span class="tl">زي الجهاز</span></button>
</header>
<main class="content">
<div class="info">${icon(INFO)}<div><p>الصفحة دي صورة من وقت ما اتعملت، مش بتتحدّث لوحدها. علشان تحدّثها افتح «لوحة نقرأ سوا» من سطح المكتب.</p><p>أو شغّل <code dir="ltr">tools\\dash\\dash.cmd</code> — أو في WSL: <code dir="ltr">node tools/dash/report.mjs</code></p></div></div>
${body}
</main>
<footer>اتعملت بـ <code dir="ltr">tools/dash/report.mjs</code> · قرايه بس، مفيش حاجة هنا بتغيّر البيانات · الصفحة فيها إيميلات: متبعتهاش لحد ومتحطهاش في الريبو.</footer>
</div>
</div>
<dialog id="panel" class="panel" aria-label="تفاصيل العضو"><div class="pin"></div></dialog>
<div id="tip" aria-hidden="true"></div>
<script>${JS}</script>
</body>
</html>
`;
}
