#!/usr/bin/env bash
# Rebuilds the Hostel floor (lift lobby, passage, stairs, north wing + the hostel room behind the passage
# door) from the raw Scaniverse exports. Run from the repository root, after `npm install`:
#
#   bash test/capture/hostel-floor/build.sh       # -> public/venues/hostel-floor-test/
#
# Then open http://localhost:5173/experience/?venue=hostel-floor-test.
# Intermediate files go to captures/build/hostel-floor/ (not committed).
set -euo pipefail
RAW=test/capture
TMP=captures/build/hostel-floor
OUT=public/venues/hostel-floor-test
mkdir -p "$TMP" "$OUT"
cp public/venues/hostel-floor/venue.json public/venues/hostel-floor/pois.json "$OUT/"
show() { grep -E "Place|Wrote|Debris|Output|Loose|Holes filled|Left open|Backdrop|rror" || true; }

echo "== Clean the two scans"
node pipeline/clean-mesh.mjs "$RAW/hostel-floor/floor.glb" "$TMP/floor.glb" --triangles 200000 --texture 4096 2>&1 | show
node pipeline/clean-mesh.mjs "$RAW/hostel/scan.glb" "$TMP/room.glb" --triangles 200000 --texture 4096 2>&1 | show

# The room was scanned from inside with its door closed, so the scans share no surface: its door
# (-0.82, -1.394 in the room scan) goes to the passage door (2.05, -2.35 on the floor), turned 137 degrees.
echo "== Room onto the floor, behind the passage door"
node pipeline/stitch-scans.mjs "$TMP/floor.glb" "$TMP/room.glb" "$TMP/floor-room.glb" \
  --anchor -0.82,-1.394 --at 2.05,-2.35 --yaw 137 2>&1 | show

# venue.json opens the doorway for walking (a cleanup zone over both door leaves, a floor patch across the
# threshold) and puts a railing at the top of the stairs.
echo "== Fragments, small holes, backdrop"
node pipeline/fill-holes.mjs "$TMP/floor-room.glb" "$OUT/hostel-floor.glb" --venue "$OUT/venue.json" 2>&1 | show
npm run -s check:venue -- "$OUT"
