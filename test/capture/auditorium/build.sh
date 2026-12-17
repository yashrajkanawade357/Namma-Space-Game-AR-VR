#!/usr/bin/env bash
# Builds the auditorium venue: textures cut from the team's pictures, the model and its baked light in Blender, then one .glb.
#   bash build.sh <repo> <dir with the pictures IMG20261215*.jpg> <work dir> [draft|final] [groups to re-bake, comma separated, or all]
# A full bake takes about half an hour on a small graphics card. Give group names (they are listed when the model is built) to
# bake only those again after a change, keeping the others' light from the last run in the same work dir.
set -e
R="$1"; P="$2"; O="$3"; Q="${4:-final}"; ONLY="${5:-all}"; H="$R/test/capture/auditorium"
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
mkdir -p "$O/tex" "$O/bake"
python -I "$H/textures/mktex.py" "$P" "$O/tex" | tail -1
"$BLENDER" --background --python "$H/blender/auditorium.py" -- "$O/tex" "$O/bake" "$Q" "$ONLY" 2>&1 | grep -E "^AUD"
python -I "$H/light-pictures.py" "$O/bake"
node "$R/pipeline/assemble-lit.mjs" "$R" "$O/bake" "$O/tex" "$O/model.glb" 2>&1 | grep -v Deprecat
# the fire extinguishers are copies of the outer area's (build that venue first)
node "$H/tools/extinguishers.mjs" "$R" "$R/public/venues/outer-area/outer-area.glb" "$O/extinguishers.glb" 2>&1 | grep -v -E "Deprecat|prune"
node "$R/pipeline/merge-glb.mjs" "$O/model.glb" "$R/public/venues/auditorium/auditorium.glb" "$O/extinguishers.glb" 2>&1 | tail -1
node "$R/pipeline/check-venue.mjs" "$R/public/venues/auditorium" | tail -3
