/* A copy of a fixture PDF whose details carry NUL characters, like «الفكر المنهجي عند المحدثين» (owner,
   2026-12-10): an outline entry's title padded with NULs, and NULs in the file's Title and Author. Postgres refuses a
   NUL in a saved book (jsonb), which the app showed as «ماتحفظش. اتأكد من النت». make(src, out) writes the PDF. */
'use strict';
const fs = require('fs');
const path = require('path');
const PDFLib = require(path.join(__dirname, '..', '..', '..', 'site', 'vendor', 'pdf-lib.min.js'));

async function make(src, out) {
  const { PDFDocument, PDFName, PDFHexString, PDFNull, PDFArray } = PDFLib;
  const doc = await PDFDocument.load(fs.readFileSync(src), { updateMetadata: false });
  doc.setTitle('كتاب\u0000\u0000 المحدثين');
  doc.setAuthor('همام\u0000 سعيد');
  const ctx = doc.context;
  const pages = doc.getPages();
  const root = ctx.nextRef();
  const refs = [ctx.nextRef(), ctx.nextRef()];
  const titles = ['مقدمة المؤلف', 'مفهوم السنة والحديث' + '\u0000'.repeat(26)];
  const at = [0, Math.min(2, pages.length - 1)];
  refs.forEach((ref, i) => {
    const dest = PDFArray.withContext(ctx);
    dest.push(pages[at[i]].ref);
    dest.push(PDFName.of('XYZ'));
    dest.push(PDFNull);
    dest.push(PDFNull);
    dest.push(PDFNull);
    const o = { Title: PDFHexString.fromText(titles[i]), Parent: root, Dest: dest };
    if (i > 0) o.Prev = refs[i - 1];
    if (i < refs.length - 1) o.Next = refs[i + 1];
    ctx.assign(ref, ctx.obj(o));
  });
  ctx.assign(root, ctx.obj({ Type: 'Outlines', First: refs[0], Last: refs[refs.length - 1], Count: refs.length }));
  doc.catalog.set(PDFName.of('Outlines'), root);
  fs.writeFileSync(out, await doc.save());
  return out;
}

module.exports = { make };
