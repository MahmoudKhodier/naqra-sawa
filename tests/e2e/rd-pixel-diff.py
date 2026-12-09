#!/usr/bin/env python3
"""Compare two folders of pictures pixel for pixel (cleanup step A0, .ui-climb/notes55).

    python3 tests/e2e/rd-pixel-diff.py <old> <new> [--out <folder>] < /dev/null
    (needs Pillow: the Windows Python here has it, WSL's has not)

Every *.png under <old> is compared with the file of the same relative path under <new>: same size and every
pixel equal (no tolerance). Prints one line per picture that differs (how many pixels, the box around them, the
largest channel difference) and exits 1 on any difference, a picture in one folder only, or a size change.
--out writes, for each picture that differs, old | new | the changed pixels in red, side by side.

Inputs used for the reader's CSS: polish-shots.js GROUPS=reader THEMES=light,dark, and the 740x360 and 568x320
frames rd-style-snap.js saves beside its JSON (PNG_SIZES there).
Masked: nothing. Two runs of the same tree give the same pixels (polish-shots freezes the calendar and the random
numbers; rd-style-snap also stops the reading clock and holds animations still; Playwright's screenshots hide the
caret).
"""
import os
import sys

from PIL import Image, ImageChops


def pngs(root):
    out = set()
    for d, _, files in os.walk(root):
        for f in files:
            if f.lower().endswith('.png'):
                out.add(os.path.relpath(os.path.join(d, f), root))
    return out


def main(argv):
    args = [a for a in argv if not a.startswith('--')]
    out = None
    if '--out' in argv:
        out = argv[argv.index('--out') + 1]
        args.remove(out)
    if len(args) != 2:
        print(__doc__)
        return 2
    a_root, b_root = args
    a, b = pngs(a_root), pngs(b_root)
    bad = 0
    for rel in sorted(a - b):
        print(f'{rel}  only in {a_root}')
        bad += 1
    for rel in sorted(b - a):
        print(f'{rel}  only in {b_root}')
        bad += 1
    same = 0
    for rel in sorted(a & b):
        ia = Image.open(os.path.join(a_root, rel)).convert('RGBA')
        ib = Image.open(os.path.join(b_root, rel)).convert('RGBA')
        if ia.size != ib.size:
            print(f'{rel}  size {ia.size[0]}x{ia.size[1]} -> {ib.size[0]}x{ib.size[1]}')
            bad += 1
            continue
        diff = ImageChops.difference(ia, ib)
        box = diff.getbbox()
        if not box:
            same += 1
            continue
        # changed pixels: any channel differs
        mask = diff.convert('RGB').point(lambda v: 255 if v else 0).convert('L')
        n = ia.size[0] * ia.size[1] - mask.histogram()[0]
        peak = max(hi for _, hi in diff.getextrema())
        print(f'{rel}  {n} px differ in box {box} (largest channel difference {peak})')
        bad += 1
        if out:
            w, h = ia.size
            red = Image.new('RGBA', ia.size, (255, 0, 0, 255))
            shade = Image.blend(ia, Image.new('RGBA', ia.size, (255, 255, 255, 255)), 0.7)
            marked = Image.composite(red, shade, mask)
            sheet = Image.new('RGBA', (w * 3, h), (255, 255, 255, 255))
            sheet.paste(ia, (0, 0))
            sheet.paste(ib, (w, 0))
            sheet.paste(marked, (w * 2, 0))
            dest = os.path.join(out, rel)
            os.makedirs(os.path.dirname(dest) or '.', exist_ok=True)
            sheet.convert('RGB').save(dest)
    print(f'{bad} picture(s) differ, {same} identical' if bad else f'no differences ({same} pictures)')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
