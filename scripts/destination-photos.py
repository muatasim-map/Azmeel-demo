"""Optimise the destination photographs for the holiday cards.

Usage: python scripts/destination-photos.py <source-dir>
Reads <slug>.jpg from <source-dir> (originals downloaded from Unsplash, see docs/IMAGE-CREDITS.md)
and writes public/media/destinations/<slug>.webp:
  - cropped to the card's frame ratio (16:10 plus the 20% horizontal parallax overscan = 1.92:1),
    anchored at a per-image focal point so the subject sits where the card shows it
  - 1600 px wide, one shared light grade (gentle contrast, slightly warm, softened highlights)
    so the twelve read as one cinematic set
  - WebP quality 82, stepped down until the file is under 250 KB
"""
import sys
from pathlib import Path

from PIL import Image, ImageEnhance

SRC = Path(sys.argv[1])
OUT = Path(__file__).resolve().parent.parent / "public" / "media" / "destinations"
RATIO = 1.92
WIDTH = 1600
LIMIT = 250 * 1024

# Focal point (x, y as fractions of the original) the crop is anchored on.
FOCUS = {
    "maldives": (0.5, 0.5),
    "seychelles": (0.5, 0.55),
    "bali": (0.5, 0.5),
    "istanbul": (0.5, 0.55),
    "baku": (0.5, 0.45),
    "marrakech": (0.5, 0.42),
    "alps": (0.5, 0.4),
    "tbilisi": (0.5, 0.5),
    "sarajevo": (0.5, 0.5),
    "alula": (0.5, 0.55),
    "redsea": (0.5, 0.5),
    "abha": (0.5, 0.5),
}


def crop(im, fx, fy):
    w, h = im.size
    if w / h > RATIO:
        cw, ch = round(h * RATIO), h
    else:
        cw, ch = w, round(w / RATIO)
    left = min(max(0, round(fx * w - cw / 2)), w - cw)
    top = min(max(0, round(fy * h - ch / 2)), h - ch)
    return im.crop((left, top, left + cw, top + ch))


def grade(im):
    im = ImageEnhance.Contrast(im).enhance(1.05)
    im = ImageEnhance.Color(im).enhance(0.94)
    r, g, b = im.split()
    # Slightly warm, and highlights eased so skies never clip to white.
    r = r.point(lambda v: min(255, round(v * 1.02)))
    b = b.point(lambda v: round(v * 0.97))
    im = Image.merge("RGB", (r, g, b))
    return im.point(lambda v: round(v if v < 200 else 200 + (v - 200) * 0.85))


OUT.mkdir(parents=True, exist_ok=True)
for slug, (fx, fy) in FOCUS.items():
    src = SRC / f"{slug}.jpg"
    if not src.exists():
        print(f"missing {src}")
        continue
    im = Image.open(src).convert("RGB")
    im = grade(crop(im, fx, fy).resize((WIDTH, round(WIDTH / RATIO)), Image.LANCZOS))
    dst = OUT / f"{slug}.webp"
    for q in (82, 80, 76, 72):
        im.save(dst, "WEBP", quality=q, method=6)
        if dst.stat().st_size <= LIMIT:
            break
    print(f"{slug:11} q{q} {dst.stat().st_size // 1024} KB")
