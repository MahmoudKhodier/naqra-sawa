/* A small Arabic book (6 pages, 120 × 180 mm) cut tight, as some scans and cheap prints are: the words run to 2.5 mm
   from the top and the foot and to 7 mm from the sides, every line justified out to both edges of the column. For the
   turn buttons (turn-btns.js): their corners have hardly any paper. make(browser, outPath) writes the PDF. */
'use strict';
const fs = require('fs');
const path = require('path');
const FONTS = path.join(__dirname, '..', '..', '..', 'site', 'fonts');

const TEXT =
  'كان العلماء في القرون الأولى يرحلون في طلب الحديث الواحد أيامًا وليالي، يقطعون البوادي ويركبون البحار، ثم يجلسون في حلقات المساجد يكتبون ما سمعوا ويقابلون نسخهم بنسخ شيوخهم حرفًا حرفًا. ' +
  'وكانت الحلقة تجمع الصغير والكبير، فيقرأ القارئ والناس يسمعون، ويقف الشيخ عند كل كلمة يشرحها ويذكر ما قيل فيها، حتى إذا فرغوا من الباب ختموه وكتبوا في آخره سماعهم وتاريخه. ' +
  'ومن هنا عرفنا أسماء من حضروا تلك المجالس، وعدد من سمع الكتاب في كل مدينة، وكيف انتقلت النسخ من بلد إلى بلد، وأي القراءات كانت أوثق عند أهلها. ';

const css = `
@font-face { font-family: Amiri; font-weight: 400; src: url("file://${FONTS}/amiri-arabic-400-normal.woff2") format("woff2"); }
@page { size: 120mm 180mm; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: #fff; }
.page { width: 120mm; height: 180mm; padding: 2.5mm 7mm 0; overflow: hidden; direction: rtl; font-family: Amiri, serif; color: #1d1a14; page-break-after: always; break-after: page; }
.col { height: 175mm; overflow: hidden; }
p { margin: 0; font-size: 12pt; line-height: 7mm; text-align: justify; text-align-last: justify; text-indent: 0; }
`;

const html = (n) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>${css}</style></head><body>${Array.from({ length: n }, () => `<div class="page"><div class="col"><p>${TEXT.repeat(6)}</p></div></div>`).join('')}</body></html>`;

async function make(browser, out, n = 6) {
  const ctx = await browser.newContext({ viewport: { width: 600, height: 900 } });
  const page = await ctx.newPage();
  const tmp = out.replace(/\.pdf$/, '.html');
  fs.writeFileSync(tmp, html(n));
  await page.goto('file://' + tmp);
  await page.emulateMedia({ media: 'print' });
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({ path: out, width: '120mm', height: '180mm', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  await ctx.close();
}

module.exports = { make };
