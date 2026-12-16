#!/usr/bin/env bash
# Builds the scan version of the auditorium (public/venues/auditorium-scan): the modelled room's clean floors, walls and ceilings,
# wearing the Scaniverse captures' own pictures, with the real objects cut out of the captures standing in it.
#   bash build-scan.sh <repo> <dir with the scans 164452.glb, 164908.glb, 172543.glb> <work dir of build.sh>
# Run build.sh first with the same work dir. This script then:
#   1. places the three captures on the room's grid, cuts them straight, levels and straightens them, and cuts the real objects out
#      of them: the riser, both curtains, the back wall's fittings, the floor speakers and the rows of seats (blender/scan-fit.py);
#   2. lays the captures' pictures onto the model's stage floor, carpet and stage walls (blender/auditorium.py in "skin" mode);
#   3. assembles the venue: the modelled seats and stage fittings are kept for walking only, and the cut-outs are shown in their place.
set -e
R="$1"; S="$2"; O="$3"; H="$R/test/capture/auditorium"; BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
mkdir -p "$O/scan" "$O/tex-scan"; cp "$O/tex/"* "$O/tex-scan/"
python -I - "$O/tex-scan" <<'PY'
import sys, numpy as np
from PIL import Image
d = sys.argv[1]
for name, rgb in (("planks.jpg", (176, 140, 104)), ("planks-front.jpg", (150, 112, 80))):      # the model's wood, toned to the scans' paler picture of the same floor
    a = np.asarray(Image.open(f"{d}/{name}")).astype(np.float32); m = a.reshape(-1, 3).mean(axis=0); a = (a - m) * 0.8 * (np.array(rgb) / m) + np.array(rgb); Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(f"{d}/{name}", quality=90)
PY
rm -rf "$O/bake-scan"; cp -r "$O/bake" "$O/bake-scan"
"$BLENDER" --background --python "$H/blender/scan-fit.py" -- "$S" "$O/scan/scans.glb" 2>&1 | grep -E "^SCAN"
"$BLENDER" --background --python "$H/blender/auditorium.py" -- "$O/tex" "$O/bake-scan" skin all "$O/scan/scans.glb" 2>&1 | grep -E "^AUD skin"
node "$R/pipeline/assemble-lit.mjs" "$R" "$O/bake-scan" "$O/tex-scan" "$O/scan/shell.glb" --skins --collider-only=seats,stage-fittings --without=planks_dark 2>&1 | grep -v Deprecat
node "$R/pipeline/merge-glb.mjs" "$O/scan/shell.glb" "$R/public/venues/auditorium-scan/auditorium-scan.glb" "$O/scan/scans-parts.glb" 2>&1 | tail -1
node "$R/pipeline/check-venue.mjs" "$R/public/venues/auditorium-scan" | tail -3
