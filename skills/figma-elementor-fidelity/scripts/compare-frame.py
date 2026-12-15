#!/usr/bin/env python3
"""Put a Figma frame, the built page and a 50% overlay side by side.

Usage: compare-frame.py frame.png page.png out.png
The frame is scaled to the page width, so 2x exports work; the shorter image is
padded with gray. This is for human eyes only: Figma and browsers draw text
differently, so judge by the numbers from measure.mjs. Needs Pillow.
"""
import sys
from PIL import Image

GAP = 24
GRAY = (128, 128, 128)


def flatten(path):
    """Open as RGB on white: Figma exports frames without a fill as transparent."""
    image = Image.open(path).convert("RGBA")
    return Image.alpha_composite(Image.new("RGBA", image.size, "white"), image).convert("RGB")


def pad(image, height):
    padded = Image.new("RGB", (image.width, height), GRAY)
    padded.paste(image)
    return padded


if len(sys.argv) != 4:
    sys.exit(__doc__)
frame, page = flatten(sys.argv[1]), flatten(sys.argv[2])
note = f"frame {frame.width}x{frame.height}"
if frame.width != page.width:
    frame = frame.resize((page.width, round(frame.height * page.width / frame.width)), Image.Resampling.LANCZOS)
    note += f", scaled to {frame.width}x{frame.height}"
print(f"{note}; page {page.width}x{page.height}")

height = max(frame.height, page.height)
frame, page = pad(frame, height), pad(page, height)
out = Image.new("RGB", (page.width * 3 + GAP * 2, height), "white")
for index, image in enumerate((frame, page, Image.blend(frame, page, 0.5))):
    out.paste(image, (index * (page.width + GAP), 0))
out.save(sys.argv[3])
print(f"wrote {sys.argv[3]}")
