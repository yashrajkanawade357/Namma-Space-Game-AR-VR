#!/usr/bin/env bash
# Rebuilds the House (bedroom + passage + hall) or the House room (the bedroom alone) from the raw
# Scaniverse exports in this folder. Run from the repository root, after `npm install`:
#
#   bash test/capture/house/build.sh              # -> public/venues/house-test/
#   bash test/capture/house/build.sh house-room   # -> public/venues/house-room-test/
#
# Then open http://localhost:5173/experience/?venue=house-test (or house-room-test).
# Intermediate files go to captures/build/house/ (not committed). Takes a few minutes and about 250 MB.
#
# Coordinates in the options below are metres in the finished venue: +x east, +z south, floor at y = 0.
# To find new ones, open the venue with ?edit=1, or turn on Settings -> Show collision mesh.
set -euo pipefail
WHAT="${1:-house}"
RAW=test/capture/house
TMP=captures/build/house
mkdir -p "$TMP"
show() { grep -E "Fit|Refine|Cut|Clip|Gaps|Wrote|Stretch|Output|Holes filled|Flat holes|Backdrop|rror" || true; }

echo "== Bedroom: the better scan (a) whole, gaps filled from the second (b)"
node pipeline/stitch-scans.mjs "$RAW/bedroom-a.glb" "$RAW/bedroom-b.glb" "$TMP/bedroom.glb" --fill-gaps 0.1 2>&1 | show

if [ "$WHAT" = "house-room" ]; then
  OUT=public/venues/house-room-test
  mkdir -p "$OUT"
  cp public/venues/house-room/venue.json public/venues/house-room/pois.json "$OUT/"
  # --flat-holes: the glossy red wardrobe doors scanned as holes metres around.
  FILL=(--venue "$OUT/venue.json" --flat-holes 8 --flat-bend 0.2)
  echo "== Desktop model (8K texture)"
  node pipeline/clean-mesh.mjs "$TMP/bedroom.glb" "$TMP/room-8k.glb" --triangles 400000 --texture 8192 2>&1 | show
  node pipeline/fill-holes.mjs "$TMP/room-8k.glb" "$OUT/house-room-8k.glb" "${FILL[@]}" 2>&1 | show
  echo "== Phone model (4K texture)"
  node pipeline/clean-mesh.mjs "$TMP/bedroom.glb" "$TMP/room-4k.glb" --triangles 110000 --texture 4096 2>&1 | show
  node pipeline/fill-holes.mjs "$TMP/room-4k.glb" "$OUT/house-room.glb" "${FILL[@]}" 2>&1 | show
  npm run -s check:venue -- "$OUT"
  exit 0
fi

OUT=public/venues/house-test
mkdir -p "$OUT"
cp public/venues/house/venue.json public/venues/house/pois.json "$OUT/"

echo "== Hall scan b without its glimpse of the kitchen, the TV's mirror image and its ceiling (scan a's is kept)"
node pipeline/clean-mesh.mjs "$RAW/hall-b.glb" "$TMP/hall-b-cut.glb" --triangles 9999999 --texture 8192 --debris 0 \
  --cut "-0.55,-4.6,2.6,-1.8;-6.5,0.5,-3.25,3.2;-20,-20,20,20,2.3,9" 2>&1 | show

echo "== Hall: scan a whole, gaps filled from scan b"
node pipeline/stitch-scans.mjs "$RAW/hall-a.glb" "$TMP/hall-b-cut.glb" "$TMP/hall.glb" --fill-gaps 0.1 --gap-texture 4096 --refine 2>&1 | show

echo "== + passage (placed roughly by hand, snapped onto the shared surfaces by --refine)"
node pipeline/stitch-scans.mjs "$TMP/hall.glb" "$RAW/passage.glb" "$TMP/hall-passage.glb" \
  --anchor 0,0 --at 1.4,-0.95 --yaw 0 --refine --fill-gaps 0.1 --gap-texture 4096 2>&1 | show

echo "== Stretched skins out of the hall and passage"
node pipeline/clean-mesh.mjs "$TMP/hall-passage.glb" "$TMP/hall-passage-clean.glb" --triangles 9999999 --texture 8192 --debris 0 \
  --max-edge 0.2 --max-edge-ceiling 0.08,2.25 2>&1 | show

echo "== + bedroom, through its door (closed in the bedroom scan, open in the passage scan)"
node pipeline/clean-mesh.mjs "$TMP/bedroom.glb" "$TMP/bedroom-4k.glb" --triangles 9999999 --texture 4096 --debris 0 2>&1 | show
node pipeline/stitch-scans.mjs "$TMP/bedroom-4k.glb" "$TMP/hall-passage-clean.glb" "$TMP/house.glb" \
  --anchor 1.83,-3.67 --at 1.03,0.5 --yaw 90 --refine --cut "1.25,0.96,1.7,1.78,0.05,2.07" --fill-gaps 0.1 --gap-texture 8192 2>&1 | show

# Removed outright: the bedroom door leaf as the hall scan saw it (closed); stretched triangles across the
# kitchen doorway; a stray sheet from the hall scan standing inside the bedroom; the wall between the
# kitchen and the entrance, which the scan warped into a tilted sheet (two panels replace it below).
CUT="1.22,0.97,1.75,1.79,0.05,2.07;4.45,3.3,5.4,3.93,0.15,2.0;0.45,1.0,0.62,1.72,0.08,2.1;6.24,3.5,6.8,5.0,0.03,2.6"
# Cut exactly, edges trimmed: the bedroom doorway, and the torn door wall as the passage scan saw it.
DOORWAY="1.05,1.03,1.85,1.75,0.04,2.04;1.335,0.88,1.62,1.88,0.04,2.6"
# Removed where not upright: flaps hanging under the hall and passage ceilings (scanned in pieces),
# sheets lying on the floor by the dining chairs, and the humps of the passage floor.
FLAPS="3.3,-1.7,8.2,3.95,2.2,2.5;6.2,3.9,8.2,5.4,2.2,2.5;1.3,0.55,3.3,2.05,2.12,2.3;2.9,1.15,4.3,1.86,0.05,0.75;1.62,0.88,3.35,1.88,0.012,0.6"
# Kept inside those boxes: the two fans, the chandelier, the top of the crockery cabinet.
FIXTURES="5.85,-0.6,7.1,0.65,2.32,2.6;3.75,1.9,5.0,3.1,2.32,2.6;5.85,2.15,6.65,2.95,1.9,2.6;5.4,3.2,6.3,3.95,1.9,2.6"
# A level backdrop ceiling replaces the scanned one: 2.48 m in the hall (just above the fans), 2.28 m in the passage.
CEILING="3.3,-2.4,8.8,3.95,2.48;6.2,3.95,8.8,5.9,2.48;1.3,0.55,3.3,2.05,2.28"
# Flat filler panels: the wall by the entrance (in the colour it was scanned in), the door wall on the
# passage side (both sides of the opening, above it, inside it), the threshold, the passage floor.
PANELS="6.2,3.6,6.64,3.6,0,2.48,168,163,170;6.64,3.6,6.64,5.06,0,2.48,168,163,170;1.43,0.7,1.43,1.03,0,2.28;1.43,1.75,1.43,1.98,0,2.28;1.43,1.03,1.43,1.75,2.04,2.28;1.29,1.03,1.43,1.03,0,2.04;1.29,1.75,1.43,1.75,0,2.04;1.29,1.03,1.43,1.75,2.04,2.04;1.2,1.03,1.45,1.75,0.0,0.0;1.43,0.78,3.38,1.96,0.012,0.012"

CLEAN=(--cut "$CUT" --cut-flat "$FLAPS" --cut-clip "$DOORWAY" --keep "$FIXTURES")
# --flat-zone: big flat holes are closed only in the bedroom (its glossy wardrobe doors).
FILL=(--venue "$OUT/venue.json" --flat-ceiling --ceiling-zone "$CEILING" --local 0.5 --tone 0.7,0.6,0.6,0.75
  --shell-floor-depth 0.03 --shell-margin 0 --shell-smooth 0.05 --panel "$PANELS"
  --max-hole 0.5 --flat-holes 8 --flat-bend 0.2 --flat-zone -2,-2.1,1.24,2.1)

echo "== Phone model (4K textures)"
node pipeline/clean-mesh.mjs "$TMP/house.glb" "$TMP/house-4k.glb" --triangles 260000 --texture 4096 "${CLEAN[@]}" 2>&1 | show
node pipeline/fill-holes.mjs "$TMP/house-4k.glb" "$OUT/house.glb" "${FILL[@]}" 2>&1 | show
echo "== Desktop model (hall at 8K)"
node pipeline/clean-mesh.mjs "$TMP/house.glb" "$TMP/house-8k.glb" --triangles 420000 --texture 8192 "${CLEAN[@]}" 2>&1 | show
node pipeline/fill-holes.mjs "$TMP/house-8k.glb" "$OUT/house-8k.glb" "${FILL[@]}" 2>&1 | show
npm run -s check:venue -- "$OUT"
