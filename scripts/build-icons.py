"""Builds the Flyazmeel icon sprite and swaps the page's ad-hoc SVGs for it.

- i-plane / i-plane-r: the plane from the logo (traced negative space, scripts/trace-plane.py), solid.
- Line icons: 24 px grid, 1.5 stroke, round caps/joins, one accent in brand orange (--icon-accent).
Run: python scripts/build-icons.py <plane-path-file>
"""
import re
import sys

PLANE_D = open(sys.argv[1], encoding="utf-8").read().strip()
PW, PH = 178.5, 159.8
HEADING = 27  # degrees the logo plane's nose sits above horizontal; i-plane-r rotates it to point right
cx, cy = PW / 2, PH / 2
R = 122

LINE = 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"'
ACC = 'style="stroke: var(--icon-accent, #f58a27)"'
ACC_FILL = 'style="fill: var(--icon-accent, #f58a27)" stroke="none"'

symbols = {
    "i-plane": f'<symbol id="i-plane" viewBox="0 0 {PW} {PH}"><path fill="currentColor" d="{PLANE_D}" /></symbol>',
    "i-plane-r": (
        f'<symbol id="i-plane-r" viewBox="{cx - R:.1f} {cy - R:.1f} {2 * R} {2 * R}">'
        f'<path fill="currentColor" transform="rotate({HEADING} {cx:.1f} {cy:.1f})" d="{PLANE_D}" /></symbol>'
    ),
    # Passport: cover, globe, title line; orange entry stamp overlapping the corner.
    "i-passport": (
        f'<symbol id="i-passport" viewBox="0 0 24 24" {LINE}>'
        '<rect x="4.5" y="2.75" width="13" height="18.5" rx="2" />'
        '<circle cx="11" cy="9.5" r="3.25" /><path d="M7.75 9.5h6.5M11 6.25c-1.3 1.8-1.3 4.7 0 6.5M11 6.25c1.3 1.8 1.3 4.7 0 6.5" />'
        '<path d="M8 16h6" />'
        f'<circle cx="17.75" cy="17.75" r="3.5" {ACC} /><path d="M16 17.75h3.5" {ACC} />'
        "</symbol>"
    ),
    # Bed: frame, mattress; orange pillow.
    "i-bed": (
        f'<symbol id="i-bed" viewBox="0 0 24 24" {LINE}>'
        '<path d="M3 5.5v14M3 15.5h18v4M21 15.5v-3a3 3 0 0 0-3-3h-7v6" />'
        f'<rect x="5" y="10.25" width="4.25" height="3.25" rx="1.6" {ACC} />'
        "</symbol>"
    ),
    # Shield with an orange tick.
    "i-shield": (
        f'<symbol id="i-shield" viewBox="0 0 24 24" {LINE}>'
        '<path d="M12 2.75 4.75 5.6v5.3c0 4.6 3 8.6 7.25 10.35 4.25-1.75 7.25-5.75 7.25-10.35V5.6z" />'
        f'<path d="m8.75 12.1 2.3 2.3 4.2-4.6" {ACC} />'
        "</symbol>"
    ),
    "i-arrow": f'<symbol id="i-arrow" viewBox="0 0 24 24" {LINE}><path d="M4.5 12h14.5M13.5 6.5 19 12l-5.5 5.5" /></symbol>',
    "i-plus": f'<symbol id="i-plus" viewBox="0 0 24 24" {LINE}><path d="M12 5.5v13M5.5 12h13" /></symbol>',
    # WhatsApp-style chat bubble with an orange handset.
    "i-whatsapp": (
        f'<symbol id="i-whatsapp" viewBox="0 0 24 24" {LINE}>'
        '<path d="M12 3.25a8.75 8.75 0 0 0-7.5 13.25L3.25 20.75l4.4-1.15A8.75 8.75 0 1 0 12 3.25z" />'
        f'<path {ACC_FILL} d="M9.1 7.9c.35-.45.85-.45 1.15 0l.85 1.35c.2.35.15.75-.1 1.05l-.45.5c.55 1.1 1.4 1.95 2.5 2.5l.5-.45c.3-.25.7-.3 1.05-.1l1.35.85c.45.3.45.8 0 1.15l-.65.65c-.65.65-1.7.8-2.55.35a9.4 9.4 0 0 1-4.5-4.5c-.45-.85-.3-1.9.35-2.55z" />'
        "</symbol>"
    ),
    # Padlock with an orange keyhole.
    "i-lock": (
        f'<symbol id="i-lock" viewBox="0 0 24 24" {LINE}>'
        '<rect x="4.75" y="10.25" width="14.5" height="10.5" rx="2.25" /><path d="M8 10.25V7.5a4 4 0 0 1 8 0v2.75" />'
        f'<path d="M12 14.5v2.25" {ACC} stroke-width="2" />'
        "</symbol>"
    ),
    # Success: ring with an orange tick.
    "i-tick": (
        f'<symbol id="i-tick" viewBox="0 0 24 24" {LINE}>'
        '<circle cx="12" cy="12" r="8.75" />'
        f'<path d="m8.25 12.3 2.6 2.6 5-5.4" {ACC} stroke-width="1.75" />'
        "</symbol>"
    ),
    "i-battery": (
        f'<symbol id="i-battery" viewBox="0 0 24 24" {LINE}>'
        '<rect x="2.75" y="7.75" width="16.5" height="8.5" rx="2.25" /><path d="M21.25 10.75v2.5" />'
        '<rect x="4.75" y="9.75" width="10" height="4.5" rx="1" fill="currentColor" stroke="none" />'
        "</symbol>"
    ),
}

SPRITE = (
    '<svg class="icon-sprite" width="0" height="0" aria-hidden="true" focusable="false"><defs>'
    + "".join(symbols.values())
    + "</defs></svg>"
)

p = "index.html"
s = open(p, encoding="utf-8").read()

# Sprite right after <body> (replace a previous build if present).
s = re.sub(r'<svg class="icon-sprite".*?</svg>\n', "", s, flags=re.S)
s = s.replace("<body>\n", "<body>\n    " + SPRITE + "\n", 1)

use = lambda i: f'<use href="#{i}" />'
# Button arrows.
s = s.replace('<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h13m-5-6 6 6-6 6" /></svg>', f'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">{use("i-arrow")}</svg>')
# Wayfinding sign icons (in order: before you fly, the journey, when you land, peace of mind).
plates = re.findall(r'<h3 class="sign__plate"><svg.*?</svg>', s, flags=re.S)
for old, icon in zip(plates, ["i-passport", "i-plane-r", "i-bed", "i-shield"]):
    s = s.replace(old, f'<h3 class="sign__plate"><svg class="icon{" icon--plane" if "plane" in icon else ""}" aria-hidden="true">{use(icon)}</svg>', 1)
# WhatsApp.
s = re.sub(r'(<button type="button" class="contact__wa[^>]*>)<svg.*?</svg>', lambda m: m.group(1) + f'<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">{use("i-whatsapp")}</svg>', s, flags=re.S)
# Hero flight-path marker: the logo plane.
s = re.sub(r'<svg class="flightpath__craft".*?</svg>', f'<svg class="flightpath__craft" aria-hidden="true">{use("i-plane-r")}</svg>', s, flags=re.S)
# Laptop UI: padlock, success tick; phone battery.
s = s.replace('<span class="pay__lock"></span>', f'<svg class="pay__icon" viewBox="0 0 24 24" aria-hidden="true">{use("i-lock")}</svg>')
s = s.replace('<div class="toast-ui"><span class="tick"></span>', f'<div class="toast-ui"><svg class="toast-ui__icon" viewBox="0 0 24 24" aria-hidden="true">{use("i-tick")}</svg>')
s = s.replace('<div class="phone__status"><span>3:12</span><i></i></div>', f'<div class="phone__status"><span>3:12</span><svg viewBox="0 0 24 24" aria-hidden="true">{use("i-battery")}</svg></div>')
# Step 2 checklist rows: small ticks instead of dots.
s = s.replace("<span><i></i>Flights · 3 options</span><span><i></i>Hotel</span><span><i></i>Transfers</span>",
              "".join(f'<span><svg viewBox="0 0 24 24" aria-hidden="true">{use("i-tick")}</svg>{t}</span>' for t in ["Flights · 3 options", "Hotel", "Transfers"]))
open(p, "w", encoding="utf-8").write(s)

# Standalone right-pointing plane for CSS masks (departures board label).
open("public/brand/plane.svg", "w", encoding="utf-8").write(
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{cx - R:.1f} {cy - R:.1f} {2 * R} {2 * R}">'
    f'<path transform="rotate({HEADING} {cx:.1f} {cy:.1f})" d="{PLANE_D}" /></svg>'
)
print("sprite", len(SPRITE), "bytes; plates", len(plates))
