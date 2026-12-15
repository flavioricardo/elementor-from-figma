#!/usr/bin/env python3
"""Prove "zero visual impact": pixel-diff two screenshots.

Usage: pixel-diff.py before.png after.png [diff.png]
Exit 0 and "identical" when no pixel changed; exit 1 with the changed bbox and
pixel count otherwise (diff.png, if given, marks changes in red). Needs Pillow.
"""
import sys
from PIL import Image, ImageChops

if len(sys.argv) < 3:
    sys.exit(__doc__)
a = Image.open(sys.argv[1]).convert("RGB")
b = Image.open(sys.argv[2]).convert("RGB")
if a.size != b.size:
    print(f"size differs: {a.size} vs {b.size}")
    sys.exit(1)
diff = ImageChops.difference(a, b)
box = diff.getbbox()
if box is None:
    print("identical")
    sys.exit(0)
mask = diff.convert("L").point(lambda v: 255 if v else 0)
changed = mask.histogram()[255]
print(f"changed bbox={box} pixels={changed}")
if len(sys.argv) > 3:
    out = a.copy()
    out.paste((255, 0, 0), mask=mask)
    out.save(sys.argv[3])
    print(f"wrote {sys.argv[3]}")
sys.exit(1)
