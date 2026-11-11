/* A printed-style Arabic book (A5, 8 pages, 12 pt body) whose margins mirror like a real paperback: the spine
   side is wide, the outer side narrow, so the words sit further left on odd (left-hand) pages and further right on
   even ones. Made into a PDF with Chromium, for the reader's «على قد الكلام» pictures. make(browser, outPath). */
'use strict';
const fs = require('fs');
const path = require('path');
const FONTS = path.join(__dirname, '..', '..', '..', 'site', 'fonts');

const PARAS = [
  'كانت المكتبة في البيت القديم غرفة صغيرة في آخر الممر، رفوفها من خشب داكن، وعلى كل رف صف من الكتب التي جمعها الجد على مدى أربعين سنة. لم يكن أحد يدخلها إلا قليلًا، لكن رائحة الورق كانت تملأ البيت كله.',
  'وفي الصيف الذي بلغتُ فيه الثانية عشرة، أعطاني الجد مفتاحها وقال: اقرأ ما شئت، لكن لا تترك كتابًا قبل أن تكتب في آخره سطرًا واحدًا عمّا وجدته فيه. لم أفهم يومها لماذا يطلب ذلك، ثم فهمت بعد سنين.',
  'كانت السطور التي كتبها من قبلي في آخر الكتب أجمل ما في المكتبة. هذا سطر بخط أبي وهو شاب، وذاك بخط عمتي، وثالث بخط لا أعرفه. صار كل كتاب حوارًا بين قرّاء لم يلتقوا قط.',
  'ومن يومها أحببت أن أقرأ مع غيري. لا يهمني أن نقرأ في الوقت نفسه، بل أن يترك كل واحد أثرًا يجده من يأتي بعده: سؤالًا، أو جملة أعجبته، أو اعتراضًا على الكاتب.',
  'والقراءة في جماعة تحفظ المرء من الملل ومن الكسل معًا؛ فإذا فترت همته وجد صاحبه قد سبقه بصفحات فاستحى أن يتأخر، وإذا أعجبه فصل وجد من يفرح معه به.',
];

const PAGES = 8;
const css = `
@font-face { font-family: Amiri; font-weight: 400; src: url("file://${FONTS}/amiri-arabic-400-normal.woff2") format("woff2"); }
@font-face { font-family: Amiri; font-weight: 700; src: url("file://${FONTS}/amiri-arabic-700-normal.woff2") format("woff2"); }
@page { size: 148mm 210mm; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
.page { position: relative; width: 148mm; height: 210mm; padding-top: 17mm; padding-bottom: 16mm; overflow: hidden; direction: rtl; font-family: Amiri, serif; color: #1a1712; page-break-after: always; break-after: page; }
.page.odd { padding-right: 22mm; padding-left: 11mm; }
.page.even { padding-left: 22mm; padding-right: 11mm; }
.rh { font-size: 9pt; color: #777; text-align: center; border-bottom: .6pt solid #aaa; padding-bottom: 1.5mm; margin-bottom: 6mm; }
.no { position: absolute; bottom: 8mm; font-size: 10pt; }
.odd .no { left: 11mm; }
.even .no { right: 11mm; }
h1 { font-size: 17pt; text-align: center; margin: 4mm 0 5mm; font-weight: 700; color: #6b2e12; }
p { font-size: 12pt; line-height: 1.85; margin: 0 0 2mm; text-align: justify; text-indent: 5mm; }
`;

const digits = (n) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[d]);
const html = () => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>${css}</style></head><body>${Array.from({ length: PAGES }, (_, i) => {
  const n = i + 1;
  const body = (n === 1 ? '<h1>الفصل الأول: مفتاح المكتبة</h1>' : '') + [0, 1, 2, 3, 4].map((k) => `<p>${PARAS[(k + i) % PARAS.length]}</p>`).join('');
  return `<div class="page ${n % 2 ? 'odd' : 'even'}"><div class="rh">مفتاح المكتبة — الفصل الأول</div>${body}<div class="no">${digits(n)}</div></div>`;
}).join('')}</body></html>`;

async function make(browser, out) {
  const ctx = await browser.newContext({ viewport: { width: 600, height: 900 } });
  const page = await ctx.newPage();
  const tmp = out.replace(/\.pdf$/, '.html');
  fs.writeFileSync(tmp, html());
  await page.goto('file://' + tmp);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: out, width: '148mm', height: '210mm', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  await ctx.close();
}

module.exports = { make, PAGES };
