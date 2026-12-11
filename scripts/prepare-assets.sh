#!/usr/bin/env bash
# Rebuilds every derived media asset from the untouched originals in the project root.
# Requires ffmpeg. Originals are never modified.
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="clean_azmeel opening_2K_upscaled.mp4"
OUT=public/media
mkdir -p "$OUT/seq/desktop" "$OUT/seq/mobile" "$OUT/stills" assets-src/video

# 1. Cleanup pass (lossless intermediate is avoided: filters are chained per output).
#    - delogo #1: generator sparkle mark, bottom-right, visible until the cloud→aircraft dissolve.
#    - delogo #2: secondary small sparkle mark further into the corner (frames ~12–132).
#    - delogo #3: faint ghost-aircraft mark in the lower-left cloud bank of the reveal shot.
CLEAN="delogo=x=2250:y=1135:w=140:h=135:enable='lte(n,152)',delogo=x=2408:y=1292:w=80:h=78:enable='lte(n,152)',delogo=x=545:y=1195:w=135:h=165:enable='gte(n,126)'"

# 2. Desktop sequence: full 16:9 frame, 1920x1080, every source frame (240).
ffmpeg -v error -y -i "$SRC" -an -vf "$CLEAN,scale=1920:1080:flags=lanczos" \
  -c:v libwebp -quality 74 -compression_level 6 -preset photo -start_number 0 "$OUT/seq/desktop/%03d.webp"

# 3. Mobile sequence: art-directed 3:4 portrait crop (1080x1440 source window → 810x1080).
#    The crop window sits on the passenger window (centre) through the cabin and cloud acts,
#    glides right during the dissolve to catch the aircraft entering, then follows its nose.
#    xl(n): left edge of the crop window, source pixels.
XL="if(lt(n,124),740, if(lt(n,150), 740+740*(0.5-0.5*cos(PI*(n-124)/26)), 1480-660*((n-150)/89)))"
ffmpeg -v error -y -i "$SRC" -an -vf "$CLEAN,crop=1080:1440:'$XL':0,scale=810:1080:flags=lanczos" \
  -c:v libwebp -quality 70 -compression_level 6 -preset photo -start_number 0 "$OUT/seq/mobile/%03d.webp"

# 4. Stills for poster / reduced-motion / no-JS fallback.
for n in 0 239; do
  ffmpeg -v error -y -i "$SRC" -vf "$CLEAN,select=eq(n\,$n),scale=1920:1080:flags=lanczos" -frames:v 1 -q:v 3 "$OUT/stills/frame-$n.jpg"
  ffmpeg -v error -y -i "$SRC" -vf "$CLEAN,select=eq(n\,$n),crop=1080:1440:'$XL':0,scale=810:1080:flags=lanczos" -frames:v 1 -q:v 3 "$OUT/stills/frame-$n-portrait.jpg"
done

if [ "${WITH_VIDEO:-0}" = "1" ]; then
# 5. Comparison candidates for the video-element approach (benchmarks only). Written outside public/ so they never ship.
ffmpeg -v error -y -i "$SRC" -an -vf "$CLEAN,scale=1920:1080" -c:v libx264 -preset slow -crf 22 -pix_fmt yuv420p \
  -g 6 -keyint_min 6 -sc_threshold 0 -bf 0 -movflags +faststart assets-src/video/hero-1080-g6.mp4
ffmpeg -v error -y -i "$SRC" -an -vf "$CLEAN,scale=1920:1080" -c:v libx264 -preset slow -crf 22 -pix_fmt yuv420p \
  -g 1 -movflags +faststart assets-src/video/hero-1080-intra.mp4
fi
echo "assets ready"
