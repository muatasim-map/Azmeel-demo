# Flyazmeel — cinematic hero (V2)

Scroll-scrubbed hero for the Flyazmeel landing page: **cabin → window → clouds → aircraft**, "From Saudi Arabia to the World."
Static, no backend. Vite + TypeScript + GSAP ScrollTrigger; the film is a WebP frame sequence drawn to a canvas.

```
npm install
npm run dev            # http://localhost:5173
npm run build && npm run preview   # http://localhost:4173
node tests/hero.test.mjs           # Playwright QA (BASE=http://localhost:4173 for the production build)
bash scripts/prepare-assets.sh     # rebuild media from the untouched source MP4
python scripts/analyze-footage.py  # rebuild src/hero/footage-map.json from the frames
```

## How it is built

| Area | File | Notes |
|---|---|---|
| Markup | `index.html` | Hero + a temporary "prototype boundary" section that only proves the pin releases. |
| Film engine | `src/hero/sequence.ts` | Coarse-to-fine frame loading, nearest-decoded-frame fallback (never blank), cover-fit canvas with a per-frame focal point. |
| Scroll map | `src/hero/choreography.ts` | One GSAP timeline; progress 0→1 = scroll 0→5 viewport heights. Documented beats: anticipation, departure, immersion, dissolve, arrival, **hold**. |
| Layout | `src/main.ts` + `hero.css` | Column widths are computed from measured footage geometry (below), not guessed. |
| Footage data | `src/hero/footage-map.json` | Per-frame header/bottom luminance, hysteresis tone, and the measured aircraft-nose position. |
| Media | `public/media/seq/{desktop,mobile}` | 240 WebP frames each (9.2 MB / 4.7 MB); mobile is an art-directed 3:4 crop. |

## Decisions that matter

- **Rendering: canvas + WebP sequence, chosen over `<video>` scrubbing.** Every frame is an independent image, so forward, reverse and rapid direction changes cost the same and there is no keyframe seek latency. Measured: ~10 MB JS heap with all 240 frames loaded; the timeline is scrubbable after ~0.6–1.6 s on localhost (first 17 frames).
- **Source MP4 is untouched.** Derived assets come only from `scripts/prepare-assets.sh`. The only edits to the footage are two small corner watermark marks softened with `delogo` (the source carries a generator sparkle mark in the bottom-right and a ghost mark in the cloud bank). Colour, timing and frame count are unchanged; no frames were dropped.
- **Header legibility is data-driven.** Mean luminance behind the header was measured for all 240 frames; a cream wash fades in only where the footage is dark, so ink type always sits on a light field (nav contrast ≥ 4.5:1 verified from real pixels at every sampled point).
- **Copy never crosses a subject.** Act 01 is limited to the wall left of the window surround; Act 02 to the wall left of the widening glass; Act 04 to the space left of the measured aircraft nose (0.76 → 0.375 of frame width over the reveal). When a side column would get too narrow (4:3 tablets, portrait) the layout switches to a **stacked** composition with copy above and below the aircraft.
- **Flight-path indicator** (Jubail → The world) lands exactly when the film reaches its last frame; its colour follows the footage behind it. No invented coordinates or live data.
- **Prototype controls are honest.** Nav items and CTAs are disabled controls (`aria-disabled`, no `href`); clicking says destinations arrive in the next iteration.
- **No Lenis.** Native scroll plus `scrub: 0.65` felt right and avoids accessibility/scroll-restoration risks.
- **Static mode** (reduced motion, Save-Data, 2G, low device memory, no canvas, `?static`): no pin, no scrub, no frame requests; two composed stills with the same copy.

## Content requiring client confirmation before launch

Marked in the HTML with `data-confirm`:

1. **700+ airlines · 160 countries** (`data-confirm="stats"`) — profile p.6; these describe *booking-system access* via partners, not owned assets. 15,000 destinations was left out deliberately.
2. **"IATA accredited agency · Lufthansa City Center member"** (`data-confirm="credentials"`) — profile p.1–2; confirm current status and logo/usage rights.
3. **"Est. 2012"** — profile says established February 2012 (and "last 12 years", which is now out of date).
4. **Arabic line "من السعودية إلى العالم"** is a direct translation of the approved headline and needs native/client review.

## QA actually run (Playwright, Chromium, production build)

99/99 checks passed across desktop 1600×900, wide 1920×880, laptop 1280×720 (2×), tablet 1024×768, mobile 390×844 (3×, touch) and reduced-motion 1440×900:

- Screenshots at 0, 10 … 100 % progress for every viewport (`tests/screenshots/`).
- No copy overlapping the window, aircraft nose or (stacked) aircraft zone at any sampled point.
- Nav contrast ≥ 4.5:1 measured from screenshots; no black frames; forward vs reverse scrub reaches identical DOM and canvas state at 5 points.
- Slow / fast / reverse wheel and rapid direction changes; all 240 frames load; heap ≈ 10 MB; CLS 0.003–0.007.
- Pin release into following content; no horizontal overflow; keyboard focus on the final CTA scrolls the film to Act 04; no console errors; reduced motion requests zero frames.

## Known limitations

- Performance was measured in headless Chromium on a desktop GPU-less profile; worst single frame during fast wheel ≈ 50–130 ms there. Real mobile hardware (especially low-end Android) and Safari/Firefox have **not** been tested.
- The aircraft nose track is hand-measured on 14 frames and interpolated (automatic detection was unreliable); it is accurate to a few percent of frame width.
- The mobile crop is a fixed art-directed window; it was reviewed visually, not on devices.
- Scroll restoration mid-film is handled but only lightly tested.
- Fonts: Instrument Serif, Manrope, IBM Plex Sans Arabic (self-hosted via Fontsource, all OFL). Confirm the brand wants these.
- The logo is the supplied SVG, only re-framed (whitespace trimmed); PNG/favicons are derived from it.
