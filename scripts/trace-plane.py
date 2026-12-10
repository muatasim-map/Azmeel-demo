"""Trace the Flyazmeel logo plane (negative space inside the mark's rounded box) into an SVG path.

Input: render from scripts/extract-plane.mjs (viewBox 140 116 265 180 at 10 px per unit, shapes black).
Output: path data in logo units, translated so the plane's bounding box starts at 0,0, plus its size.
"""
import sys
import cv2
import numpy as np

SCALE = 10.0
ORIGIN = (140.0, 116.0)
# Rounded box of the mark, in logo units (measured from the artwork).
BOX = dict(x0=150.4, y0=125.4, x1=394.6, y1=285.4, r=17.0)

img = cv2.imread(sys.argv[1], cv2.IMREAD_GRAYSCALE)
h, w = img.shape
ink = img < 128

box = np.zeros((h, w), np.uint8)
def px(x, y):
    return int(round((x - ORIGIN[0]) * SCALE)), int(round((y - ORIGIN[1]) * SCALE))
x0, y0 = px(BOX["x0"], BOX["y0"])
x1, y1 = px(BOX["x1"], BOX["y1"])
r = int(BOX["r"] * SCALE)
cv2.rectangle(box, (x0 + r, y0), (x1 - r, y1), 255, -1)
cv2.rectangle(box, (x0, y0 + r), (x1, y1 - r), 255, -1)
for cx, cy in [(x0 + r, y0 + r), (x1 - r, y0 + r), (x0 + r, y1 - r), (x1 - r, y1 - r)]:
    cv2.circle(box, (cx, cy), r, 255, -1)

plane = ((box > 0) & ~ink).astype(np.uint8) * 255
# Remove hairline anti-aliasing seams, keep the largest component (the plane).
plane = cv2.morphologyEx(plane, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
n, labels, stats, _ = cv2.connectedComponentsWithStats(plane)
biggest = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
plane = np.where(labels == biggest, 255, 0).astype(np.uint8)
plane = cv2.threshold(cv2.GaussianBlur(plane, (0, 0), 3), 127, 255, cv2.THRESH_BINARY)[1]
cv2.imwrite(sys.argv[2], plane)

contours, _ = cv2.findContours(plane, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
c = max(contours, key=cv2.contourArea)
c = cv2.approxPolyDP(c, 3.2, True)[:, 0, :].astype(float)
c = c / SCALE
minx, miny = c[:, 0].min(), c[:, 1].min()
c[:, 0] -= minx
c[:, 1] -= miny
W, H = c[:, 0].max(), c[:, 1].max()
d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in c) + " Z"
print(f"points={len(c)} width={W:.1f} height={H:.1f}")
print(d)
