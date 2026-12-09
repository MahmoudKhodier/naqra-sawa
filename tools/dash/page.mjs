// Draws the dashboard page from the data report.mjs gathered: one self-contained HTML file (inline CSS, JS, SVG and
// the app's font as data URIs), Arabic RTL, light/dark from the system, no CDN, works offline.
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { addDays, agoAr, bytesAr, cairoDay, dateAr, dateShortAr, dateTimeAr, dayDiff, esc, hoursAgoAr, monthAr, num, pctAr, weekStart } from './lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..', '..');

export const SECTIONS = [
  ['alarms', 'تنبيهات', 'اللي محتاج منك تبص عليه دلوقتي: أحمر = مهم، أصفر = خلي بالك.'],
  ['summary', 'ملخص', 'الأرقام الكبيرة، وكل رقم جنبه الفرق عن الأسبوع اللي فات.'],
  ['limits', 'حدود الخطة المجانية', 'قد إيه استهلكنا من حدود Supabase المجانية وحدود الإيميلات.'],
  ['activity', 'النشاط', 'آخر ١٨٠ يوم: مين بيفتح التطبيق، الصفحات اللي اتقرت، والأعضاء الجداد. الأحدث على الشمال.'],
  ['features', 'المزايا', 'كل ميزة في التطبيق: كام واحد استخدمها وكام مرة في آخر ٣٠ يوم (من عدّاد الاستخدام).'],
  ['members', 'الأعضاء', 'كل حساب: نشاطه، قراءته، المزايا اللي بيستخدمها وخطته. دوس على أي صف تشوف تفاصيله.'],
  ['circles', 'الحلقات', 'كل حلقة: أعضاؤها، نشاطها، كتبها والمساحة اللي واخداها.'],
  ['money', 'الاشتراكات والمشتريات', 'مين مشترك وفلوس الشهر ده وكل الفلوس.'],
  ['deploy', 'النشر', 'آخر تشغيل لكل workflow على جيت هب، آخر APK، وملفات قاعدة البيانات.'],
  ['release', 'قبل النشر على جوجل بلاي', 'الحاجات اللي لازم تخلص قبل ما التطبيق ينزل على جوجل بلاي.'],
];

const LV = { red: ['مهم', '✕'], amber: ['خلي بالك', '!'], ok: ['تمام', '✓'] };
const ROLE = { owner: 'صاحب الحلقة', admin: 'مشرف', member: 'عضو' };
const RUN = { success: ['نجح', 'ok'], failure: ['فشل', 'red'], timed_out: ['وقف من طول الوقت', 'red'], startup_failure: ['ماشتغلش', 'red'], cancelled: ['اتلغى', 'amber'], skipped: ['اتخطّى', 'mute'], neutral: ['خلص', 'mute'] };
const bdi = (s) => `<bdi>${esc(s)}</bdi>`;
const ltr = (s) => `<span dir="ltr" class="ltr">${esc(s)}</span>`;
const jattr = (v) => esc(JSON.stringify(v));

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

const CSS = `
:root{--bg:#f6f4ef;--bg2:#ece7dd;--card:#fff;--card2:#f3f0e8;--ink:#1b1f2a;--ink2:#4f5465;--ink3:#585c66;--line:#e7e2d8;
--lapis:#2441a3;--lapis-s:#e8ecfa;--gold:#e0a526;--gold-s:#fff4d6;--gold-t:#7f5200;--jade:#1a9a58;--jade-s:#def3e7;--jade-t:#12703f;
--rubric:#c2421f;--rubric-s:#fde6dd;--rubric-t:#a8361a;--chart:#2441a3;--chart-a:rgb(36 65 163 / .12);--grid:#e7e2d8;
--shadow:0 1px 2px rgb(27 31 42 / .04),0 6px 18px rgb(27 31 42 / .05);--r:22px;--r-md:16px;--r-sm:14px;
--f-ui:"Readex Pro",system-ui,-apple-system,"Segoe UI","Noto Sans Arabic",Tahoma,sans-serif;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#0f1115;--bg2:#1d2028;--card:#181b22;--card2:#20242d;--ink:#f1ece2;--ink2:#c6c0b4;--ink3:#aba69a;--line:#343946;
--lapis:#92a8ff;--lapis-s:#1c2340;--gold:#f0b35a;--gold-s:#2a2214;--gold-t:#f0b35a;--jade:#3fbf7a;--jade-s:#10291c;--jade-t:#3fbf7a;
--rubric:#ff8a6b;--rubric-s:#2e1712;--rubric-t:#ff8a6b;--chart:#92a8ff;--chart-a:rgb(146 168 255 / .14);--grid:#2a2f3a;
--shadow:0 1px 2px rgb(0 0 0 / .3),0 6px 20px rgb(0 0 0 / .22);color-scheme:dark}}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.6 var(--f-ui);-webkit-font-smoothing:antialiased}
h1,h2,h3{margin:0;line-height:1.25;font-weight:700}
h1{font-size:1.6rem}h2{font-size:1.25rem}h3{font-size:1rem}
p{margin:0}
a{color:var(--lapis)}
code{font:.85em ui-monospace,Consolas,monospace;background:var(--card2);border:1px solid var(--line);border-radius:6px;padding:.05em .35em;direction:ltr;unicode-bidi:isolate;white-space:nowrap}
.ltr{direction:ltr;unicode-bidi:isolate}
.mono{font-family:ui-monospace,Consolas,monospace;font-size:.82em}
.key{text-align:right}
.muted{color:var(--ink3)}
.sm{font-size:.875rem}
.wrap{max-width:1320px;margin:0 auto;padding:20px 16px 48px}
header.top{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:flex-end;justify-content:space-between;margin-bottom:12px}
header.top .when{font-size:.9rem;color:var(--ink2)}
.hint{font-size:.85rem;color:var(--ink3);margin-top:4px;max-width:70ch}
.tag{display:inline-block;font-size:.75rem;font-weight:600;padding:2px 10px;border-radius:99px;border:1px solid currentColor;vertical-align:middle;margin-inline-start:8px}
.tag.sample{color:var(--gold-t);background:var(--gold-s)}
nav.toc{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 18px}
nav.toc a{font-size:.85rem;text-decoration:none;color:var(--ink2);background:var(--card);border:1px solid var(--line);border-radius:99px;padding:4px 12px}
nav.toc a:hover{border-color:var(--lapis);color:var(--lapis)}
section.card{background:var(--card);border:1px solid var(--line);border-radius:var(--r);padding:18px 18px 20px;margin-bottom:16px;min-width:0}
section.card>.head{margin-bottom:14px}
section.card>.head p{color:var(--ink3);font-size:.9rem;margin-top:3px}
.empty{color:var(--ink3);font-size:.9rem;padding:10px 0}
.na{color:var(--ink3);font-size:.9rem;border:1px dashed var(--line);border-radius:var(--r-sm);padding:10px 14px}
/* alarms */
.alarms{display:grid;gap:8px}
.al{display:flex;gap:10px;align-items:flex-start;border-radius:var(--r-md);padding:10px 14px;border:1px solid}
.al .ico{flex:none;width:24px;height:24px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:.8rem;color:#fff;margin-top:1px}
.al .lvl{font-weight:700;margin-inline-end:6px}
.al.red{background:var(--rubric-s);border-color:color-mix(in srgb,var(--rubric) 40%,transparent)}.al.red .ico{background:var(--rubric)}.al.red .lvl{color:var(--rubric-t)}
.al.amber{background:var(--gold-s);border-color:color-mix(in srgb,var(--gold) 45%,transparent)}.al.amber .ico{background:var(--gold);color:#3a2600}.al.amber .lvl{color:var(--gold-t)}
.al.ok{background:var(--jade-s);border-color:color-mix(in srgb,var(--jade) 35%,transparent)}.al.ok .ico{background:var(--jade)}.al.ok .lvl{color:var(--jade-t)}
@media (prefers-color-scheme:dark){.al .ico{color:#0f1115}}
.al .txt{min-width:0;overflow-wrap:anywhere}
details.fold{margin-top:8px}
details.fold>summary{cursor:pointer;color:var(--ink2);font-size:.9rem;padding:4px 0;list-style-position:inside}
details.fold[open]>summary{margin-bottom:8px}
/* tiles */
.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
@media (max-width:1000px){.tiles{grid-template-columns:repeat(3,minmax(0,1fr))}}
.tile{background:var(--card2);border:1px solid var(--line);border-radius:var(--r-md);padding:12px 14px;min-width:0}
.tile .lb{font-size:.85rem;color:var(--ink2)}
.tile .v{font-size:1.9rem;font-weight:700;line-height:1.2;margin:4px 0 2px}
.tile .v small{font-size:.9rem;font-weight:500;color:var(--ink3)}
.tile .dl{font-size:.8rem;color:var(--ink3)}
.dl .up{color:var(--jade-t);font-weight:600}.dl .down{color:var(--rubric-t);font-weight:600}
/* gauges */
.gauges{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:12px 24px}
.g{min-width:0}
.g .row{display:flex;justify-content:space-between;gap:8px;font-size:.9rem;align-items:baseline}
.g .row b{font-weight:600}
.g .row span{color:var(--ink2);font-size:.85rem;white-space:nowrap}
.bar{height:10px;border-radius:99px;background:var(--bg2);border:1px solid var(--line);overflow:hidden;margin:6px 0 3px}
.bar>i{display:block;height:100%;border-radius:99px;background:var(--jade)}
.bar.amber>i{background:var(--gold)}.bar.red>i{background:var(--rubric)}
.g .st{font-size:.78rem;color:var(--ink3)}
.g .st b{font-weight:600}.g .st b.red{color:var(--rubric-t)}.g .st b.amber{color:var(--gold-t)}.g .st b.ok{color:var(--jade-t)}
.g.sub{padding-inline-start:14px;border-inline-start:2px solid var(--line)}
/* charts */
.charts{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,520px),1fr));gap:16px}
.chart{min-width:0;background:var(--card2);border:1px solid var(--line);border-radius:var(--r-md);padding:12px 14px 10px}
.chart h3{display:flex;justify-content:space-between;gap:8px;align-items:baseline;flex-wrap:wrap}
.chart h3 span{font-size:.8rem;font-weight:500;color:var(--ink3)}
.cv{display:grid;grid-template-columns:auto 1fr;gap:0 8px;margin-top:10px}
.yax{position:relative;width:2.6em;height:150px;font-size:.72rem;color:var(--ink3)}
.yax span{position:absolute;inset-inline-start:0;transform:translateY(50%);line-height:1}
.plot{position:relative;height:150px;min-width:0}
.plot svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;display:block}
.plot .gl{stroke:var(--grid);stroke-width:1}
.plot .ln{fill:none;stroke:var(--chart);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
.plot .ar{fill:var(--chart-a)}
.xax{position:relative;height:1.4em;font-size:.72rem;color:var(--ink3);grid-column:2}
.xax span{position:absolute;top:2px;transform:translateX(50%);white-space:nowrap}
.xax span.r0{transform:none}.xax span.l0{transform:none;right:auto!important;left:0}
.xh{position:absolute;top:0;bottom:0;width:0;border-inline-start:1px dashed var(--ink3);pointer-events:none;display:none}
.dot{position:absolute;width:10px;height:10px;margin:0 -5px -5px 0;border-radius:50%;background:var(--chart);box-shadow:0 0 0 2px var(--card2);pointer-events:none;display:none}
.hov.on .xh,.hov.on .dot{display:block}
.bars{display:flex;align-items:flex-end;gap:2px;height:150px;position:relative}
.bars .c{flex:1 1 0;height:100%;display:flex;align-items:flex-end;min-width:0;cursor:default}
.bars .c i{display:block;width:100%;background:var(--chart);border-radius:4px 4px 0 0;min-height:0}
.bars .c.z i{height:2px!important;background:var(--grid);border-radius:2px}
.bars .c.hl i{background:color-mix(in srgb,var(--chart) 70%,var(--ink))}
#tip{position:fixed;z-index:50;pointer-events:none;background:var(--ink);color:var(--bg);font-size:.8rem;padding:5px 10px;border-radius:10px;white-space:nowrap;display:none;box-shadow:var(--shadow)}
.spark{width:110px;height:26px;position:relative;display:inline-block;vertical-align:middle}
.spark svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.spark .ln{fill:none;stroke:var(--chart);stroke-width:2;stroke-linejoin:round}
.spark .ar{fill:var(--chart-a)}
.spark .dot{width:7px;height:7px;margin:0 -3.5px -3.5px 0}
.spark .xh{display:none!important}
/* tables */
.tw{overflow-x:auto;border:1px solid var(--line);border-radius:var(--r-md);background:var(--card)}
table{border-collapse:collapse;width:100%;font-size:.88rem}
th,td{padding:8px 10px;text-align:start;border-bottom:1px solid var(--line);white-space:nowrap;vertical-align:middle}
tbody tr:last-child td{border-bottom:0}
th{font-weight:600;color:var(--ink2);background:var(--card2);font-size:.8rem;position:sticky;top:0}
th[data-sort]{cursor:pointer;user-select:none}
th[data-sort]::after{content:"↕";opacity:.35;margin-inline-start:4px;font-size:.75em}
th[aria-sort=ascending]::after{content:"↑";opacity:1}th[aria-sort=descending]::after{content:"↓";opacity:1}
td.n{font-variant-numeric:tabular-nums}
tr.click{cursor:pointer}
tr.click:hover td{background:var(--lapis-s)}
tr.click:focus-visible{outline:2px solid var(--lapis);outline-offset:-2px}
.wrap-cell{white-space:normal;min-width:10em;max-width:22em}
.badge{display:inline-block;font-size:.75rem;font-weight:600;padding:1px 9px;border-radius:99px;border:1px solid}
.badge.free{color:var(--ink2);border-color:var(--line);background:var(--card2)}
.badge.paid{color:var(--jade-t);border-color:color-mix(in srgb,var(--jade) 45%,transparent);background:var(--jade-s)}
.chip{display:inline-block;font-size:.78rem;padding:1px 8px;border-radius:99px;border:1px solid var(--line);background:var(--card2);margin:1px 0 1px 4px}
.run{font-weight:600}.run.ok{color:var(--jade-t)}.run.red{color:var(--rubric-t)}.run.amber{color:var(--gold-t)}.run.mute{color:var(--ink3)}
.tools{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:center;margin-bottom:10px}
.tools input{font:inherit;color:inherit;background:var(--card2);border:2px solid var(--line);border-radius:var(--r-sm);padding:7px 12px;min-height:42px;width:min(100%,360px)}
.tools input:focus{outline:none;border-color:var(--lapis);background:var(--card)}
.ret td.c{text-align:center}
.sub-h{margin:18px 0 8px;font-size:1rem}
.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,420px),1fr));gap:16px}
.box{background:var(--card2);border:1px solid var(--line);border-radius:var(--r-md);padding:12px 14px;min-width:0}
.box h3{margin-bottom:8px}
.kv{display:grid;grid-template-columns:max-content 1fr;gap:4px 14px;font-size:.9rem}
.kv dt{color:var(--ink3)}.kv dd{margin:0;min-width:0;overflow-wrap:anywhere}
ul.plain{list-style:none;margin:0;padding:0}
ul.plain li{padding:5px 0;border-bottom:1px solid var(--line);display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap}
ul.plain li:last-child{border-bottom:0}
.prog{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.prog .bar{flex:1;height:12px;margin:0}
.prog .bar>i{background:var(--lapis)}
.cl{list-style:none;margin:0 0 6px;padding:0;display:grid;gap:6px}
.cl li{display:flex;gap:10px;align-items:flex-start;background:var(--card2);border:1px solid var(--line);border-radius:var(--r-sm);padding:8px 12px}
.cl li .bx{flex:none;width:20px;height:20px;border-radius:6px;border:2px solid var(--ink3);display:grid;place-items:center;font-size:.75rem;margin-top:2px}
.cl li.done .bx{background:var(--jade);border-color:var(--jade);color:#fff}
.cl li.done .t{color:var(--ink3)}
.calm{display:flex;gap:10px;align-items:center;color:var(--ink2);background:var(--card2);border:1px solid var(--line);border-radius:var(--r-md);padding:12px 14px}
/* member panel */
dialog.panel{margin:0;margin-inline-start:auto;height:100%;max-height:100%;width:min(560px,100%);max-width:100%;border:0;border-inline-start:1px solid var(--line);padding:0;background:var(--bg);color:var(--ink);box-shadow:var(--shadow)}
dialog.panel::backdrop{background:rgb(0 0 0 / .35)}
.ph{position:sticky;top:0;background:var(--bg);display:flex;gap:10px;align-items:center;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--line);z-index:1}
.ph h2{min-width:0;overflow-wrap:anywhere}
.ph button{flex:none;font:inherit;width:44px;height:44px;border-radius:50%;border:1px solid var(--line);background:var(--card);color:var(--ink);cursor:pointer;font-size:1.2rem}
.pb{padding:14px 16px 28px;display:grid;gap:12px}
.fbar{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;font-size:.88rem;padding:6px 0;border-bottom:1px solid var(--line)}
.fbar:last-child{border-bottom:0}
.fbar .bar{grid-column:1/-1;height:8px;margin:2px 0 0}
.fbar .bar>i{background:var(--lapis)}
.fbar .m{color:var(--ink3);font-size:.78rem;grid-column:1/-1}
footer{color:var(--ink3);font-size:.8rem;text-align:center;margin-top:24px}
@media (max-width:600px){.xax span.alt{display:none}.wrap{padding:14px 16px 40px}h1{font-size:1.3rem}section.card{padding:14px 12px 16px;border-radius:var(--r-md)}.tile .v{font-size:1.5rem}.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.gauges{grid-template-columns:minmax(0,1fr)}.yax{height:120px}.plot,.bars{height:120px}}
`;

const JS = `
(function(){
  var nf=new Intl.NumberFormat('ar-EG');
  // how old the page is, at the moment it is looked at
  var g=document.getElementById('age'); if(g){var t=Date.parse(g.dataset.t),h=Math.floor((Date.now()-t)/3600000);
    g.textContent=h<1?'(من أقل من ساعة)':h<24?'(من '+nf.format(h)+' ساعة)':'(من '+nf.format(Math.floor(h/24))+' يوم — حدّثها)';}
  // sortable tables
  document.querySelectorAll('table.sortable').forEach(function(tb){
    var ths=tb.querySelectorAll('th');
    ths.forEach(function(th,ci){ if(!th.hasAttribute('data-sort')) return;
      th.tabIndex=0;
      var go=function(){ var cur=th.getAttribute('aria-sort'); var dir=cur==='descending'?1:-1;
        ths.forEach(function(x){x.removeAttribute('aria-sort')}); th.setAttribute('aria-sort',dir<0?'descending':'ascending');
        var body=tb.tBodies[0]; var rows=[].slice.call(body.rows);
        rows.sort(function(a,b){ var x=a.cells[ci].dataset.v, y=b.cells[ci].dataset.v; var nx=parseFloat(x), ny=parseFloat(y);
          if(x===''||x==null) return 1; if(y===''||y==null) return -1;
          var r=(!isNaN(nx)&&!isNaN(ny))?nx-ny:String(x).localeCompare(String(y),'ar'); return r*dir; });
        rows.forEach(function(r){body.appendChild(r)}); };
      th.addEventListener('click',go); th.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();go();}});
    });
  });
  // member search
  var q=document.getElementById('mq'), cnt=document.getElementById('mcount');
  if(q){ q.addEventListener('input',function(){ var s=q.value.trim().toLowerCase(), k=0;
    document.querySelectorAll('#mt tbody tr').forEach(function(r){ var on=!s||r.dataset.q.indexOf(s)>=0; r.hidden=!on; if(on)k++; });
    if(cnt) cnt.textContent=nf.format(k); }); }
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
const delta = (a, b, unit = 'abs', what = 'عن الأسبوع اللي فات') => {
  if (a == null || b == null) return `<span class="muted">—</span>`;
  if (unit === 'pct') {
    if (b == null || !isFinite(b)) return `<span class="muted">—</span>`;
    const f = b; // already a relative change
    if (Math.abs(f) <= 0.005) return `= ${what.replace('عن ', 'زي ')}`;
    return `<span class="${f > 0 ? 'up' : 'down'}">${f > 0 ? '↑' : '↓'} ${pctAr(Math.abs(f))}</span> ${what}`;
  }
  const d = a - b;
  if (!d) return `= ${what.replace('عن ', 'زي ')}`;
  return `<span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '↑ ' + num(d) : '↓ ' + num(-d)}</span> ${what}`;
};
const tile = (label, value, dl, sub = '') => `<div class="tile"><div class="lb">${label}</div><div class="v">${value}${sub ? ` <small>${sub}</small>` : ''}</div><div class="dl">${dl}</div></div>`;
const lvlOf = (f, L) => (f >= L.CRIT ? 'red' : f >= L.WARN ? 'amber' : 'ok');
const head = (id) => { const s = SECTIONS.find((x) => x[0] === id); return `<div class="head"><h2>${s[1]}</h2><p>${s[2]}</p></div>`; };
const section = (id, body) => `<section class="card" id="${id}" aria-labelledby="h-${id}">${head(id).replace('<h2>', `<h2 id="h-${id}">`)}${body}</section>`;
const naLine = (what) => `<div class="na">${what}: مش متاح دلوقتي.</div>`;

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
  const grid = [0, 0.5, 1].map((f) => `<line class="gl" x1="0" x2="1000" y1="${100 - f * 100}" y2="${100 - f * 100}" vector-effect="non-scaling-stroke"/>`).join('');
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

function spark(weekly) {
  const w = Array.isArray(weekly) ? weekly : [];
  if (!w.length) return '<span class="muted">—</span>';
  const vals = w.map((x) => +x.uses || 0);
  const max = niceMax(Math.max(...vals, 1));
  const n = vals.length;
  const X = (i) => (n > 1 ? 100 - (i * 100) / (n - 1) : 50);
  const Y = (v) => 24 - (v / max) * 22;
  const line = vals.map((v, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join('');
  const pts = w.map((x) => [`أسبوع ${dateShortAr(x.week)} · ${num(x.users)} مستخدم`, +x.uses || 0]);
  return `<span class="spark hov" data-pts="${jattr(pts)}" data-max="${max}" data-unit="مرة" role="img" aria-label="آخر ١٢ أسبوع"><svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><path class="ar" d="${line}L${X(n - 1)},24L${X(0)},24Z"/><path class="ln" d="${line}" vector-effect="non-scaling-stroke"/></svg><span class="dot"></span></span>`;
}

function gauge(label, used, limit, L, fmt, sub = false, note = '') {
  if (used == null) return `<div class="g${sub ? ' sub' : ''}"><div class="row"><b>${label}</b><span>—</span></div><div class="bar"><i style="width:0"></i></div><div class="st">مش متاح</div></div>`;
  const f = limit > 0 ? used / limit : 0;
  const lv = lvlOf(f, L);
  return `<div class="g${sub ? ' sub' : ''}"><div class="row"><b>${label}</b><span>${fmt(used)} من ${fmt(limit)}</span></div><div class="bar ${lv}" role="meter" aria-valuemin="0" aria-valuemax="${limit}" aria-valuenow="${used}" aria-label="${esc(label)}"><i style="width:${Math.min(100, f * 100).toFixed(1)}%"></i></div><div class="st"><b class="${lv}">${LV[lv][1]} ${f > 0 && f < 0.005 ? 'أقل من ١٪' : pctAr(f)}</b>${note ? ` · ${note}` : ''}</div></div>`;
}

/* ---------- sections ---------- */
function alarmsSec(d) {
  const bad = d.alarms.filter((a) => a.level !== 'ok');
  const ok = d.alarms.filter((a) => a.level === 'ok');
  const row = (a) => `<div class="al ${a.level}"><span class="ico" aria-hidden="true">${LV[a.level][1]}</span><div class="txt"><span class="lvl">${LV[a.level][0]}:</span>${esc(a.text)}</div></div>`;
  let body;
  if (!bad.length) {
    body = `<div class="alarms"><div class="al ok"><span class="ico" aria-hidden="true">✓</span><div class="txt"><span class="lvl">كله تمام.</span>مفيش حاجة محتاجاك دلوقتي.</div></div></div>`;
    if (ok.length) body += `<details class="fold"><summary>اللي اتشاف (${num(ok.length)})</summary><div class="alarms">${ok.map(row).join('')}</div></details>`;
  } else {
    body = `<div class="alarms">${bad.map(row).join('')}</div>`;
    if (ok.length) body += `<details class="fold"><summary>${num(ok.length)} حاجات تانية تمام</summary><div class="alarms">${ok.map(row).join('')}</div></details>`;
  }
  return section('alarms', body);
}

function summarySec(d) {
  const s = d.summary;
  if (!d.db.views.members && !d.db.views.daily) return section('summary', naLine('الملخص'));
  const t = [
    tile('الأعضاء', num(s.members), delta(s.members, s.members - s.new_7d)),
    tile('نشطين النهارده', num(s.active_today), s.active_today_prev == null ? '<span class="muted">—</span>' : delta(s.active_today, s.active_today_prev, 'abs', 'عن نفس اليوم الأسبوع اللي فات')),
    tile('نشطين الأسبوع ده', num(s.active_7d), s.activity_change_7d == null ? '<span class="muted">جديد الأسبوع ده</span>' : delta(0, s.activity_change_7d, 'pct', 'نشاط عن الأسبوع اللي فات'), s.members ? `من ${num(s.members)}` : ''),
    tile('نشطين الشهر ده', num(s.active_30d), s.activity_change_30d == null ? '<span class="muted">جديد الشهر ده</span>' : delta(0, s.activity_change_30d, 'pct', 'نشاط عن الشهر اللي فات'), s.members ? `من ${num(s.members)}` : ''),
    tile('الحلقات', num(s.circles), delta(s.circles, s.circles - s.circles_new_7d)),
    tile('حلقات نشطة', num(s.circles_active_7d), '<span class="muted">فيها نشاط آخر ٧ أيام</span>', s.circles ? `من ${num(s.circles)}` : ''),
    tile('صفحات الأسبوع ده', num(s.pages_7d), delta(s.pages_7d, s.pages_prev_7d)),
    tile('أعضاء جداد الأسبوع ده', num(s.new_7d), delta(s.new_7d, s.new_prev_7d)),
  ];
  return section('summary', `<div class="tiles">${t.join('')}</div>`);
}

function limitsSec(d) {
  const L = d.limits;
  const lim = d.db.views.limits?.[0];
  if (!lim) return section('limits', naLine('الحدود'));
  const st = lim.storage && typeof lim.storage === 'object' ? lim.storage : null;
  const tot = st ? Object.values(st).reduce((a, b) => a + (+b || 0), 0) : null;
  const buckets = st ? Object.entries(st).sort((a, b) => b[1] - a[1]).map(([k, v]) => gauge(`ملفات ${ltr(k)}`, +v, L.STORAGE_BYTES, L, bytesAr, true)).join('') : '';
  const g = [
    gauge('حجم قاعدة البيانات', lim.db_bytes == null ? null : +lim.db_bytes, L.DB_BYTES, L, bytesAr),
    `<div class="g" style="display:grid;gap:10px">${gauge('كل الملفات', tot, L.STORAGE_BYTES, L, bytesAr)}${buckets}</div>`,
    gauge('الحسابات', lim.auth_users == null ? null : +lim.auth_users, L.MAU, L, num, false, 'مقارنة بحد المستخدمين الشهري'),
    gauge('نشطين في الشهر (MAU)', lim.mau == null ? null : +lim.mau, L.MAU, L, num),
    gauge('إيميلات آخر ساعة', lim.emails_1h == null ? null : +lim.emails_1h, L.AUTH_EMAILS_PER_HOUR, L, num, false, 'حد Supabase للإيميلات في الساعة (تقريبي)'),
    gauge('إيميلات آخر ٢٤ ساعة', lim.emails_24h == null ? null : +lim.emails_24h, L.EMAILS_PER_DAY, L, num, false, 'حد جيميل في اليوم (تقريبي)'),
  ];
  const lw = lim.last_write ? `<p class="muted sm" style="margin-top:12px">آخر كتابة في القاعدة: ${dateTimeAr(lim.last_write)} (${hoursAgoAr(Date.parse(d.now) - Date.parse(lim.last_write))}). الخطة المجانية بتوقف المشروع بعد ٧ أيام من غير نشاط.</p>` : '';
  return section('limits', `<div class="gauges">${g.join('')}</div>${lw}`);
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
    const rows = [...ret].sort((a, b) => (a.cohort_week < b.cohort_week ? 1 : -1)).map((r) => `<tr><td data-v="${esc(r.cohort_week)}">أسبوع ${dateShortAr(r.cohort_week)}</td><td class="c n" data-v="${+r.signed_up || 0}">${num(r.signed_up)}</td>${cell(r.active_w1, +r.signed_up)}${cell(r.active_w2, +r.signed_up)}${cell(r.active_w4, +r.signed_up)}</tr>`).join('');
    rt = `<div class="tw"><table class="ret sortable"><thead><tr><th data-sort>الأسبوع اللي اشتركوا فيه</th><th data-sort>اشتركوا</th><th data-sort>رجعوا بعد أسبوع</th><th data-sort>بعد أسبوعين</th><th data-sort>بعد ٤ أسابيع</th></tr></thead><tbody>${rows}</tbody></table></div><p class="muted sm" style="margin-top:6px">«—» = لسه الوقت ما جاش.</p>`;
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
  const row = (f) => `<tr><td data-v="${esc(name(f.key))}"><div>${esc(name(f.key))}</div><div class="muted mono key" dir="ltr">${esc(f.key)}</div></td><td class="n" data-v="${+f.users_30d || 0}">${num(f.users_30d)}</td><td class="n" data-v="${+f.uses_30d || 0}">${num(f.uses_30d)}</td><td class="n" data-v="${+f.circles_30d || 0}">${num(f.circles_30d)}</td><td>${spark(f.weekly)}</td><td data-v="${f.last_day ? -dayDiff(today, f.last_day) : ''}">${f.last_day ? agoAr(dayDiff(today, f.last_day)) : '—'}</td></tr>`;
  const table = used.length
    ? `<div class="tw"><table class="sortable"><thead><tr><th data-sort>الميزة</th><th data-sort>مستخدمين</th><th data-sort aria-sort="descending">مرات</th><th data-sort>حلقات</th><th>آخر ١٢ أسبوع</th><th data-sort>آخر استخدام</th></tr></thead><tbody>${used.map(row).join('')}</tbody></table></div>`
    : '<div class="empty">ماحدش استخدم أي ميزة آخر ٣٠ يوم (أو العدّاد لسه ما بعتش حاجة).</div>';
  const idleHtml = idle.length
    ? `<details class="fold"><summary>مزايا ماحدش استخدمها آخر ٣٠ يوم (${num(idle.length)})</summary><ul class="plain">${idle.map((k) => `<li><span>${esc(name(k))} <span class="muted mono ltr">${esc(k)}</span></span><span class="muted sm">${byKey[k]?.last_day ? 'آخر مرة ' + agoAr(dayDiff(today, byKey[k].last_day)) : 'عمرها ما اتستخدمت'}</span></li>`).join('')}</ul></details>`
    : '';
  const keyNote = d.keys.ok ? '' : '<p class="muted sm" style="margin-top:8px">مقدرتش أقرا أسماء المزايا من site/js/usage.js، فبيظهر اسم المفتاح.</p>';
  return section('features', `<p class="muted sm" style="margin:-6px 0 10px">«مستخدمين» = أعضاء مختلفين، «مرات» = كل الاستخدامات، «حلقات» = حلقات مختلفة. الخط الصغير = المرات كل أسبوع (الأحدث على الشمال).</p>${table}${idleHtml}${keyNote}`);
}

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
  return `<template id="m-${i}"><div class="ph"><h2>${bdi(m.nick || 'من غير اسم')} <span class="badge ${paid ? 'paid' : 'free'}">${paid ? 'مشترك' : 'مجاني'}</span></h2><button type="button" data-close aria-label="اقفل">×</button></div>
<div class="pb"><div class="ltr" style="text-align:end;color:var(--ink2)">${esc(m.email || '—')}</div>
<div class="box"><h3>الحساب</h3><dl class="kv"><dt>اشترك</dt><dd>${dateAr(m.signed_up)}</dd><dt>آخر دخول</dt><dd>${m.last_sign_in ? dateAr(m.last_sign_in) : '—'}</dd><dt>آخر نشاط</dt><dd>${la == null ? 'لسه' : agoAr(la) + ' · ' + dateAr(m.last_active)}</dd></dl></div>
<div class="box"><h3>الحلقات</h3>${circles}</div>
<div class="box"><h3>القراية</h3><dl class="kv"><dt>صفحات آخر ٣٠ يوم</dt><dd>${num(m.pages_30d)}</dd><dt>كل الصفحات</dt><dd>${num(m.pages_total)}</dd><dt>أيام قرا فيها (٣٠ يوم)</dt><dd>${num(m.days_read_30d)}</dd></dl></div>
<div class="box"><h3>اللي كتبه</h3><dl class="kv"><dt>ملاحظات</dt><dd>${num(m.notes)}</dd><dt>رسايل</dt><dd>${num(m.msgs)}</dd><dt>صور</dt><dd>${num(m.pics)}</dd><dt>رسايل صوتية</dt><dd>${num(m.voice)}</dd><dt>كتب ضافها</dt><dd>${num(m.books_added)}</dd></dl></div>
<div class="box"><h3>المزايا</h3>${feats}</div>
<div class="box"><h3>الخطة والمشتريات</h3><dl class="kv" style="margin-bottom:8px"><dt>الخطة</dt><dd><span class="badge ${paid ? 'paid' : 'free'}">${paid ? 'مشترك' : 'مجاني'}</span>${paid ? ' ' + esc(m.plan) : ''}</dd><dt>صرف</dt><dd>${num(m.spent)}</dd></dl>${purchases}</div>
<div class="muted mono ltr" style="text-align:end">${esc(m.uid)}</div></div></template>`;
}
const normP = (p) => (p && typeof p === 'object' ? { at: p.at || p.date || p.created_at || p.purchased_at || null, amount: +(p.amount ?? p.price ?? p.total ?? 0) || 0, currency: p.currency || '', item: p.item || p.product || p.sku || p.name || p.plan || '' } : { at: null, amount: 0, currency: '', item: String(p ?? '') });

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
    return `<tr class="click" tabindex="0" data-m="${i}" data-q="${esc(q)}"><td data-v="${esc(m.nick || '')}">${m.nick ? bdi(m.nick) : '<span class="muted">من غير اسم</span>'}</td><td data-v="${esc(m.email || '')}"><span class="ltr">${esc(m.email || '—')}</span></td><td class="wrap-cell" data-v="${cs.length}">${cs.length ? cs.map((c) => `<span class="chip">${bdi(c.name || '—')}</span>`).join('') : '<span class="muted">مفيش</span>'}</td><td data-v="${Date.parse(m.signed_up) || ''}">${dateShortAr(m.signed_up)}</td><td data-v="${la == null ? '' : -la}">${la == null ? '<span class="muted">لسه</span>' : agoAr(la)}</td><td class="n" data-v="${+m.pages_30d || 0}">${num(m.pages_30d)}</td><td class="n" data-v="${+m.pages_total || 0}">${num(m.pages_total)}</td><td class="n" data-v="${+m.notes || 0}">${num(m.notes)}</td><td class="n" data-v="${+m.msgs || 0}">${num(m.msgs)}</td><td class="n" data-v="${nf}">${num(nf)}</td><td data-v="${paid ? 1 : 0}"><span class="badge ${paid ? 'paid' : 'free'}">${paid ? 'مشترك' : 'مجاني'}</span></td><td class="n" data-v="${+m.spent || 0}">${num(m.spent)}</td></tr>`;
  }).join('');
  const panels = list.map((m, i) => memberPanel(m, mf, d, i)).join('');
  return section('members', `<div class="tools"><input id="mq" type="search" placeholder="دوّر بالاسم أو الإيميل أو الحلقة" aria-label="دوّر في الأعضاء"><span class="muted sm">بيظهر <b id="mcount">${num(list.length)}</b> من ${num(list.length)}</span></div>
<div class="tw"><table id="mt" class="sortable"><thead><tr><th data-sort>الاسم</th><th data-sort>الإيميل</th><th data-sort>الحلقات</th><th data-sort>اشترك</th><th data-sort aria-sort="descending">آخر نشاط</th><th data-sort>صفحات ٣٠ يوم</th><th data-sort>كل الصفحات</th><th data-sort>ملاحظات</th><th data-sort>رسايل</th><th data-sort>مزايا</th><th data-sort>الخطة</th><th data-sort>صرف</th></tr></thead><tbody>${rows}</tbody></table></div>${panels}`);
}

function circlesSec(d) {
  const C = d.db.views.circles;
  if (!C) return section('circles', naLine('الحلقات'));
  if (!C.length) return section('circles', '<div class="empty">مفيش حلقات لسه.</div>');
  const rows = [...C].sort((a, b) => (+b.docs_30d || 0) - (+a.docs_30d || 0)).map((c) => `<tr><td data-v="${esc(c.name || '')}">${bdi(c.name || '—')}<div class="muted sm">من ${dateAr(c.created)}</div></td><td data-v="${esc(c.owner_email || '')}"><span class="ltr">${esc(c.owner_email || '—')}</span></td><td class="n" data-v="${+c.members || 0}">${num(c.members)}</td><td class="n" data-v="${+c.active_7d || 0}">${num(c.active_7d)}</td><td class="n" data-v="${+c.books || 0}">${num(c.books)}</td><td class="n" data-v="${+c.docs_30d || 0}">${num(c.docs_30d)}</td><td class="n" data-v="${+c.storage_bytes || 0}">${bytesAr(c.storage_bytes)}</td></tr>`).join('');
  return section('circles', `<div class="tw"><table class="sortable"><thead><tr><th data-sort>الحلقة</th><th data-sort>صاحبها</th><th data-sort>الأعضاء</th><th data-sort>نشطين الأسبوع ده</th><th data-sort>الكتب</th><th data-sort aria-sort="descending">نشاط ٣٠ يوم</th><th data-sort>التخزين</th></tr></thead><tbody>${rows}</tbody></table></div><p class="muted sm" style="margin-top:6px">«نشاط ٣٠ يوم» = ملاحظات ورسايل وتقدّم واتكتبت أو اتعدّلت آخر ٣٠ يوم. «التخزين» = ملفات الكتب والصور.</p>`);
}

function moneySec(d) {
  const s = d.summary;
  if (!d.db.views.members) return section('money', naLine('المشتريات'));
  if (!s.paying && !s.purchases.length) {
    return section('money', `<div class="calm"><span aria-hidden="true">🌱</span><span>لسه مفيش مدفوعات — كل الأعضاء على الخطة المجانية. القسم ده هيتملا لوحده أول ما يبقى فيه اشتراكات أو مشتريات.</span></div>`);
  }
  const tiles = [tile('أعضاء مشتركين', num(s.paying), `<span class="muted">من ${num(s.members)}</span>`), tile('فلوس الشهر ده', num(s.revenue_month), ''), tile('كل الفلوس', num(s.revenue_all), '')];
  const latest = s.purchases.slice(0, 10).map((p) => `<li><span>${bdi(p.nick || '')} <span class="ltr muted sm">${esc(p.email || '')}</span> · ${esc(p.item || 'شراء')}</span><span class="muted sm">${num(p.amount)} ${esc(p.currency)} · ${dateAr(p.at)}</span></li>`).join('');
  return section('money', `<div class="tiles">${tiles.join('')}</div><h3 class="sub-h">آخر المشتريات</h3>${latest ? `<ul class="plain">${latest}</ul>` : '<div class="empty">لسه مفيش مشتريات.</div>'}`);
}

function deploySec(d) {
  const gh = d.github;
  const now = Date.parse(d.now);
  let runs;
  if (!gh || !gh.ok) runs = '<div class="na">مش متاح — مقدرتش أوصل لجيت هب (لا gh.exe ولا الـ API العام).</div>';
  else {
    const rows = Object.entries(gh.runs || {}).map(([name, r]) => {
      if (!r) return `<tr><td><span class="ltr">${esc(name)}</span></td><td colspan="3" class="muted">مش متاح</td></tr>`;
      const [w, cls] = r.status !== 'completed' ? ['شغال دلوقتي', 'mute'] : RUN[r.conclusion] || [r.conclusion || '—', 'mute'];
      return `<tr><td><span class="ltr">${esc(name)}</span></td><td><span class="run ${cls}">${w}</span></td><td>${hoursAgoAr(now - Date.parse(r.at))}<div class="muted sm">${dateTimeAr(r.at)}</div></td><td>${r.url ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">افتح</a>` : ''}</td></tr>`;
    }).join('');
    const sig = gh.signing_last_success ? `<p class="muted sm" style="margin-top:6px">آخر تشغيل ناجح لـ <span class="ltr">keep-signing-key</span>: ${hoursAgoAr(now - Date.parse(gh.signing_last_success))}.</p>` : '';
    runs = `<div class="tw"><table><thead><tr><th>الـ workflow</th><th>آخر تشغيل</th><th>إمتى</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>${sig}`;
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
${missing.length ? `<div class="al red" style="margin-top:8px"><span class="ico" aria-hidden="true">✕</span><div class="txt"><span class="lvl">لسه ما اتطبقش:</span>${missing.map((f) => `<div class="ltr mono">${esc(f)}</div>`).join('')}</div></div>` : files && applied ? '<p class="muted sm" style="margin-top:4px">✓ كلهم متطبقين.</p>' : ''}
${recent.length ? `<h3 class="sub-h" style="font-size:.9rem">آخر اللي اتطبق</h3><ul class="plain">${recent.map((m) => `<li><span class="ltr mono">${esc(m.name)}</span><span class="muted sm">${dateAr(m.applied_at)}</span></li>`).join('')}</ul>` : ''}`;
  }
  return section('deploy', `${runs}<div class="two" style="margin-top:16px"><div class="box"><h3>آخر APK</h3>${apk}</div><div class="box"><h3>ملفات قاعدة البيانات</h3>${mig}</div></div>`);
}

function releaseSec(d) {
  const c = d.checklist;
  if (!c.ok) return section('release', '<div class="na">مقدرتش أقرا docs/RELEASE-CHECKLIST.md.</div>');
  if (!c.items.length) return section('release', '<div class="empty">القايمة فاضية.</div>');
  const done = c.items.filter((x) => x.done).length;
  const md = (s) => esc(s).replace(/`([^`]+)`/g, '<code dir="ltr">$1</code>').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>');
  const groups = [];
  for (const it of c.items) { const g = groups.find((x) => x.name === it.group); if (g) g.items.push(it); else groups.push({ name: it.group, items: [it] }); }
  const lists = groups.map((g) => `${g.name ? `<h3 class="sub-h">${esc(g.name)}</h3>` : ''}<ul class="cl">${g.items.map((it) => `<li class="${it.done ? 'done' : ''}"><span class="bx" aria-hidden="true">${it.done ? '✓' : ''}</span><span class="t">${md(it.text)}</span><span class="sr" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">${it.done ? 'خلصت' : 'لسه'}</span></li>`).join('')}</ul>`).join('');
  return section('release', `<div class="prog"><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${c.items.length}" aria-valuenow="${done}"><i style="width:${((done / c.items.length) * 100).toFixed(1)}%"></i></div><b>${num(done)} من ${num(c.items.length)} خلصوا</b></div>${lists}<p class="muted sm" style="margin-top:8px">القايمة جاية من <code dir="ltr">docs/RELEASE-CHECKLIST.md</code>. علشان تعلّم حاجة خلصت غيّر <code dir="ltr">[ ]</code> لـ <code dir="ltr">[x]</code> قدامها وحدّث الصفحة.</p>`);
}

export function renderPage(d) {
  const sample = d.mode === 'sample';
  const body = [alarmsSec, summarySec, limitsSec, activitySec, featuresSec, membersSec, circlesSec, moneySec, deploySec, releaseSec].map((f) => f(d)).join('\n');
  const toc = SECTIONS.map(([id, t]) => `<a href="#${id}">${t}</a>`).join('');
  return `<!doctype html>
<html lang="ar-EG" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>لوحة نقرأ سوا</title>
<style>${fontFaces()}
${CSS}</style>
</head>
<body>
<div class="wrap">
<header class="top"><div><h1>لوحة نقرأ سوا${sample ? '<span class="tag sample">بيانات تجريبية</span>' : ''}</h1>
<p class="hint">الصفحة دي صورة من وقت ما اتعملت، مش بتتحدّث لوحدها. علشان تحدّثها افتح «لوحة نقرأ سوا» من سطح المكتب.</p><p class="hint">أو شغّل <code dir="ltr">tools\\dash\\dash.cmd</code> — أو في WSL: <code dir="ltr">node tools/dash/report.mjs</code></p></div>
<div class="when">آخر تحديث: ${dateTimeAr(d.generated_at)} <span id="age" data-t="${esc(d.generated_at)}"></span></div></header>
<nav class="toc" aria-label="الأقسام">${toc}</nav>
${body}
<footer>اتعملت بـ <code dir="ltr">tools/dash/report.mjs</code> · قرايه بس، مفيش حاجة هنا بتغيّر البيانات · الصفحة فيها إيميلات: متبعتهاش لحد ومتحطهاش في الريبو.</footer>
</div>
<dialog id="panel" class="panel" aria-label="تفاصيل العضو"><div class="pin"></div></dialog>
<div id="tip" aria-hidden="true"></div>
<script>${JS}</script>
</body>
</html>
`;
}
