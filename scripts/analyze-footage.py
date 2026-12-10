"""Measures the cinematic sequence so layout decisions are driven by the footage, not guesses.

Outputs src/hero/footage-map.json with, per desktop frame:
  - nose:  leftmost x (0-1 of source width) of the aircraft (hand-measured keys, interpolated)
  - tone:  hysteresis-smoothed light/dark classification per region
  - luma:  mean luminance (0-1) of the interface regions (nav left/right, bottom chrome, right edge)
Usage: python scripts/analyze-footage.py
"""
import json, numpy as np
from PIL import Image

N = 240
out = {"nose": [], "top": [], "bottom": [], "luma": {"navL": [], "navR": [], "bottom": [], "edge": []}}

def lum(a):
    return float((0.2126 * a[..., 0] + 0.7152 * a[..., 1] + 0.0722 * a[..., 2]).mean() / 255)

for f in range(N):
    im = np.asarray(Image.open(f"public/media/seq/desktop/{f:03d}.webp").convert("RGB"), dtype=np.int16)
    H, W, _ = im.shape
    out["luma"]["navL"].append(round(lum(im[: int(H * .09), : int(W * .2)]), 3))
    out["luma"]["navR"].append(round(lum(im[: int(H * .09), int(W * .45):]), 3))
    out["luma"]["bottom"].append(round(lum(im[int(H * .9):, int(W * .3): int(W * .7)]), 3))
    out["luma"]["edge"].append(round(lum(im[int(H * .35): int(H * .65), int(W * .93):]), 3))

# Aircraft nose (incl. winglet tip), 0-1 of source width. Measured by hand against a 10 % grid on
# frames 136-239 (automatic detection confused the white fuselage with bright sky and the tail).
# Vertical extent of the aircraft across the reveal: ~0.26-0.66 of frame height.
NOSE_KEYS = {136: .76, 144: .74, 152: .72, 160: .70, 168: .68, 176: .65, 184: .62, 192: .59,
             200: .55, 208: .51, 216: .48, 224: .44, 232: .41, 239: .375}
ks = sorted(NOSE_KEYS)
out["nose"] = [None if f < ks[0] else round(float(np.interp(f, ks, [NOSE_KEYS[k] for k in ks])), 4) for f in range(N)]
del out["top"], out["bottom"]

def tone(arr, hi=.58, lo=.50, win=9):
    """Smoothed, hysteresis-thresholded tone: 0 = dark footage (light chrome), 1 = bright (ink chrome)."""
    a = np.convolve(np.pad(arr, (win // 2, win // 2), mode="edge"), np.ones(win) / win, "valid")
    res, cur = [], 0
    for v in a:
        cur = 1 if (cur == 0 and v > hi) else 0 if (cur == 1 and v < lo) else cur
        res.append(cur)
    return res

out["tone"] = {k: tone(v) for k, v in out["luma"].items()}
json.dump(out, open("src/hero/footage-map.json", "w"))
print("navR luma 0,40,82,124,160,239:", [out["luma"]["navR"][i] for i in (0, 40, 82, 124, 160, 239)])
print("bottom luma:", [out["luma"]["bottom"][i] for i in (0, 40, 82, 124, 160, 239)])
