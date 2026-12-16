#!/usr/bin/env bash
# Joins the six outer-area scans into one model. Usage: build-outer.sh <repo> <dir with 16xxxx.glb> <out dir>
# Placements were found by landmarks (stairs, window wall, waste bins, fire extinguisher) and refined once;
# the values here are the refined ones, so the build is repeatable.
set -e
R="$1"; S="$2"; O="$3"; G="--fill-gaps 0.15"; mkdir -p "$O"; cd "$R"
st() { node pipeline/stitch-scans.mjs "$@" 2>&1 | grep -E "^(Gaps|Wrote)" | cut -c1-170; }
# the doors-wall scan gives the lobby's west wall (waste bins, exit sign, extinguisher, first door). West of the bins it is
# warped (a ghost copy of the bins, floor 0.45 m low), and its copies of the corridor mouth and the west stairs are skewed: drop those
node pipeline/clean-mesh.mjs "$S/162135.glb" "$O/p2.glb" --triangles 900000 --texture 4096 --debris 0 --cut "-8,-3,-3.7,6;1.2,-5,7,-1.7;2.2,-5,7,3" 2>&1 | tail -1 | cut -c1-170
# east stairs: the stairs-and-window scan gives the stairs' surroundings. A person sitting at the top of the stairs is cut out
# above the steps (the flight itself is rebuilt later).
node pipeline/clean-mesh.mjs "$S/162556.glb" "$O/p4.glb" --triangles 900000 --texture 4096 --debris 0 --cut "-2.95,-1.4,-2.05,-0.6,1.32,2.6" 2>&1 | tail -1 | cut -c1-170
# the close-up scan of the same stairs is used only for what it alone has: the part of the landing that opens to the west at the
# top of the stairs. Everything of it below landing height goes (its copy of the stairs), and so does the person sitting there.
node pipeline/clean-mesh.mjs "$S/162736.glb" "$O/p5.glb" --triangles 900000 --texture 4096 --debris 0 --cut "-9,-9,9,9,-5,0.75;0.55,-0.9,1.25,-0.1" 2>&1 | tail -1 | cut -c1-170
st "$O/p4.glb" "$O/p5.glb" "$O/b.glb" --anchor 1.0,0.5 --at -1.68,-0.22 --yaw 30.68 --floor-base -0.03 --floor-add -0.10 $G
# the lobby scan's southern half is tatters (floor 0.35 m low, shards hanging from the ceiling, reflections off the glass wall):
# drop all of it (the lift-wall scan and the solid floor cover that area), the smear behind the reception counter (three boxes), and,
# above the floor, its warped copy of the window corner beside the lift wall, which the lift-wall scan has cleanly (last two boxes)
node pipeline/clean-mesh.mjs "$S/163059.glb" "$O/p6.glb" --triangles 900000 --texture 4096 --debris 0 --cut "-6.5,1.3,-1.2,7;-1.2,2.6,2.0,4.2;-1.2,4.2,1.4,7;-1.9,1.0,-0.9,2.7;-0.9,1.6,0.1,2.7;0.1,2.1,1.1,2.7;4.3,-4,7,0.85;1.3,4.0,2.62,7,0.12,9;1.9,3.0,2.62,4.0,0.12,9" 2>&1 | tail -1 | cut -c1-170
# the east-stairs scans reach along the glass wall to the window corner beside the lift wall, where they end in a warped wall
# and a hanging sheet in front of the window: put them in place, drop that end, then join
node pipeline/place-scan.mjs "$O/b.glb" "$O/bp.glb" --anchor -0.9,-1.4 --at 5.13,1.03 --yaw -107.46 | cut -c1-120
node pipeline/clean-mesh.mjs "$O/bp.glb" "$O/bc.glb" --debris 0 --cut "-1,5.0,2.62,7.5" 2>&1 | tail -1 | cut -c1-170
st "$O/p6.glb" "$O/bc.glb" "$O/c.glb" --anchor 0,0 --at 0,0 --yaw 0 --floor-base 0.35 --floor-add 0 $G
# the long corridor: its fire extinguisher and first door are the ones on the lobby's west wall, so they are made to coincide
# (checked against the walkthrough video: from the bins you look straight down it, with the west stairs on its right)
# south of the west stairs the corridor scan is unreliable (its open side curls up into a false wall): keep it only from the
# corridor mouth inwards, and let the lobby scans cover the lobby's west wall
node pipeline/place-scan.mjs "$S/161920.glb" "$O/p1a.glb" --anchor 0.32,1.87 --at -5.59,-3.08 --yaw -54.27 | cut -c1-120
node pipeline/clean-mesh.mjs "$O/p1a.glb" "$O/p1.glb" --triangles 900000 --texture 4096 --debris 0 --cut "-14,-2.5,6,9" --cut-clip "-4.52,-10.72,-3.17,-9.72,0.25,2.75" 2>&1 | tail -1 | cut -c1-170
# (squared to the lobby from the evacuation plan: turned and shifted about the extinguisher so its wall lies on the plan's
# Tech room wall line; the cuts above are made first, in the placement they were worked out in)
st "$O/c.glb" "$O/p1.glb" "$O/d.glb" --anchor -5.59,-3.08 --at -6.00,-4.14 --yaw -15 --floor-base 0 --floor-add 0.15 $G
# around the waste bins the doors-wall scan and the bins scan both have the corner, 15-20 cm apart, which reads as a white shroud
# over the bins. The bins scan keeps the corner: from the doors-wall scan drop everything west of it, and its copy of the bins
# (it keeps the wall above them, with the exit sign). Its floor is 0.5 m high until the join lowers it, so the second box stops at 1.9 m = 1.4 m in the model
node pipeline/place-scan.mjs "$O/p2.glb" "$O/p2p.glb" --anchor 3.75,-0.1 --at -2.18,-2.69 --yaw 30.39 | cut -c1-120
node pipeline/clean-mesh.mjs "$O/p2p.glb" "$O/p2c.glb" --debris 0 --cut "-13,-1,-7.9,6;-7.9,0.6,-6.5,2.7,-9,1.9" 2>&1 | tail -1 | cut -c1-170
# (squared to the lobby from the evacuation plan: turned and shifted about the extinguisher so its wall lies on the plan's
# Tech room wall line; the cuts above are made first, in the placement they were worked out in)
st "$O/d.glb" "$O/p2c.glb" "$O/e0.glb" --anchor -5.59,-3.08 --at -6.00,-4.14 --yaw -10.4 --floor-base 0 --floor-add 0.5 $G
# the door-corner scan (waste bins, Gents door) flattened the far end of the toilet corridor into a fake wall: drop that edge
node pipeline/clean-mesh.mjs "$S/163717.glb" "$O/p7.glb" --triangles 900000 --texture 4096 --debris 0 --cut "-4,-4,-2.0,4" 2>&1 | tail -1 | cut -c1-170
# two lanes are cleared in it first, in the placement they were worked out in: through the mouth of the toilet corridor, and
# through what is left of the false end wall where the modelled part of that corridor begins. Beside the lifts it keeps the end
# of the toilets wall (floor sign, evacuation plan) but not the side of the lift recess round the corner (the box): the lift-wall
# scan has that side, and loses its own smeared copy of the toilets wall's end in return (see below)
node pipeline/place-scan.mjs "$O/p7.glb" "$O/p7p.glb" --anchor 1.75,-1.0 --at -7.31,1.55 --yaw 0.63 | cut -c1-120
node pipeline/clean-mesh.mjs "$O/p7p.glb" "$O/p7c.glb" --debris 0 --cut "-7.6,4.45,-6.8,6.3;-14,-2,-10.45,6" --cut-clip "-9.6,2.2,-6.2,3.25,0.19,2.27;-11.7,1.2,-10.2,3.3,0.17,2.72" 2>&1 | tail -1 | cut -c1-170
# (squared to the lobby from the evacuation plan: turned 18 degrees so the toilets wall runs square to the Tech room wall, and
# shifted so its toilets wall is flush with the lift-wall scan's copy of that wall's end)
st "$O/e0.glb" "$O/p7c.glb" "$O/f1.glb" --anchor -7.31,1.55 --at -8.74,0.45 --yaw -18 --floor-base 0 --floor-add 0.07 $G
# the lift wall (window with boxes, hose cabinets, staircase fire door, lifts) is the lobby's far wall, opposite the stairs;
# no other scan overlaps it, so its distance from the reception desk is taken from the video, not measured
# (placed from the third-floor evacuation plan on the wall by the lifts: 8.5 m from the lift wall to the foot of the stairs,
# hose cabinet 3.7 m and lifts 7.5-9.7 m from the glass wall. Before the plan it stood 2.9 m too close to the reception desk.)
# the far end of the toilet corridor has a scan of its own (Scaniverse, 15 Dec 12:05): the accessible and Ladies doors, the shaft
# doors and network racks opposite, the electrical panel, the L.V. shaft sign and the grilled window. Its lobby end is tatters
# from just before the Gents door (the box); the bins scan has the Gents door, and stops where this one starts (second box of
# its cut above). It is laid square to the lobby, its toilets wall flush with the bins scan's and its extinguisher on the spot
# where the bins scan had the same one.
node pipeline/clean-mesh.mjs "$S/120543.glb" "$O/p8.glb" --triangles 900000 --texture 4096 --debris 0 --cut "-9,2.05,9,9" 2>&1 | tail -1 | cut -c1-170
st "$O/f1.glb" "$O/p8.glb" "$O/f1b.glb" --anchor 0,0 --at -13.38,-1.04 --yaw 59 $G
node pipeline/place-scan.mjs "$S/162359.glb" "$O/p3p.glb" --anchor -1.8,-0.7 --at -2.76,6.72 --yaw 175 | cut -c1-120
# its far end wraps round the corner of the lift recess onto the toilets wall, smeared: drop that (the bins scan has it cleanly)
node pipeline/clean-mesh.mjs "$O/p3p.glb" "$O/p3c.glb" --debris 0 --cut "-10.4,2.3,-8.72,3.38" 2>&1 | tail -1 | cut -c1-170
st "$O/f1b.glb" "$O/p3c.glb" "$O/f.glb" --anchor 0,0 --at 0,0 --yaw 0 --floor-base 0 --floor-add 0.38 $G
# every scan drifted in height (no LiDAR): level each one's floor so they meet without steps
node pipeline/level-floor.mjs "$O/f.glb" "$O/fl.glb" 2>&1 | tail -1
# by the east stairs: a tall sliver standing on the end of the side counter, and what is left of the person on the steps (last three boxes);
# a person sitting on the reception desk was scanned as a smear: remove what stands above the counter there, and the patch of
# the desk front their legs were smeared onto (third box; the rebuilt desk's blue backing shows there instead);
# leftovers of the overlapping scans hang across the mouth of the toilet corridor (bumps and upright slivers): clear a walking lane through it, and through what is left of the false end wall where the modelled part of that corridor begins (second box);
# a sheet hangs across the mouth of the side passage near the corridor fire exit (second box), and slivers stand between the
# reception counter and the glass wall (the remaining boxes): both are open floor in the walkthrough video
# (last two boxes of --cut-clip: at the window corner the lift-wall scan's bay wall runs up past the false ceiling in torn pieces,
# and one sticks out past the corner)
# (the box before it: the toilet corridor's scanned ceiling begins raggedly; it is trimmed to a straight edge at x = -13.05,
# where the rebuilt tiled ceiling ends in a small step)
# (last two boxes of --cut: a second copy of a lift door, from another scan, stands 1.5 m behind the lift wall, outside the
# building; it showed in the overview as a second lift)
# (the three boxes before those: between the reception canopy and the east stairs, and over that flight and its landing, the scans have
# up high only dark upright shreds, which hang under the coffered ceiling; everything real that high there is rebuilt)
node pipeline/clean-mesh.mjs "$O/fl.glb" "$O/g.glb" --triangles 900000 --texture 2048 --debris 0.004 --max-edge 1.0 --cut-clip "2.85,0.45,3.45,2.5,0.12,2.6;2.3,3.1,3.3,3.8,0.12,2.7;2.2,3.8,2.95,4.5,0.12,2.7;-13.05,-3.4,-12.2,1.8,2.56,9;0.0,6.3,1.0,7.5,2.70,9;0.6,6.2,1.1,6.95,2.3,9" --cut "-1.9,-0.1,0.3,0.55,1.12,2.1;-1.9,0.55,0.9,2.7,1.12,2.1;-1.3,0.0,-0.75,0.55,0.04,1.0;3.15,-0.85,3.62,0.35,1.15,2.7;4.6,-1.05,5.45,-0.65,0.95,2.4;4.6,-0.65,5.45,-0.2,0.75,2.4;2.0,-2.6,4.45,1.6,2.45,9;4.3,-3.4,6.0,0.3,2.75,9;4.45,0.3,5.7,1.6,2.8,9;-7.9,7.55,-5.3,9.3;-7.9,7.1,-7.35,7.55" 2>&1 | grep -E "Debris|Output" | cut -c1-170
# filler in the hall's own finish: white walls top to bottom; the floor and ceiling filler carry pictures cut from the scans
# (scanned lobby floor tiles, the scanned coffered ceiling seen from below); the solid floor sits just under the scanned one
# every open edge of the scans is a row of spikes; trim them back to where the surface is solid
node pipeline/trim-edges.mjs "$O/g.glb" "$O/g2.glb" 2>&1 | tail -1 | cut -c1-120
node pipeline/fill-holes.mjs "$O/g2.glb" "$O/h0.glb" --flat-ceiling --plain-walls --tone 0.9,0.85,0.9,0.9 --shell-floor-depth 0.02 --flat-floor --min-piece 1.0 --floor-image test/capture/outer-area/textures/scan-floor-tiles.jpg --floor-tile 3.85,4.38 --floor-turn 31 --floor-origin 1.457,2.555 --ceiling-zone "-60,-60,60,60,4.1" --ceiling-image test/capture/outer-area/textures/soffit.jpg --ceiling-tile 1.925,2.19 --ceiling-turn 31 --ceiling-origin 1.457,2.555 --venue public/venues/outer-area/venue.json 2>&1 | tail -4 | cut -c1-200
# Rebuilt parts come after the repair step (which would take their separate panels for loose fragments), and are textured with
# pictures cut from the scans themselves (test/capture/outer-area/textures), so they carry the same light and grain as the scan.
# The reception desk's granite top scanned as torn shards with a person smeared across it: keep its blue front, rebuild the top
# from the side counter's scanned top, and panel the back and ends with a sound stretch of the scanned blue front.
# the scanned floor is a patchwork: seven scans, each with its own tone and glare, torn at every edge. It is replaced by the
# backdrop floor, one level sheet carrying scan-floor-tiles.jpg: tiles drawn from the scanned tile surface, with joints along
# the building and a light pool under each ceiling downlight (textures/make-floor.py makes it from scan-floor.jpg, a joint-free patch of
# scan-floor-raw.jpg with its glare evened out and its mottling softened). Up to 16 cm counts as floor, because the scans'
# floors still ride up that much in places; the stairs are rebuilt after this, so their first step is not at risk.
# Everything standing on the floor stays as scanned.
node pipeline/drop-floor.mjs "$O/h0.glb" "$O/h0f.glb" --above 0.16 --level 0.6 2>&1 | tail -1 | cut -c1-120
# along the foot of the lobby's west wall and at the corridor mouth the doors-wall scan's floor rides up as a wedge, up to 0.4 m
node pipeline/drop-floor.mjs "$O/h0f.glb" "$O/h0g.glb" --above 0.45 --level 0.5 --only "-10,-6,-4.4,3.2" 2>&1 | tail -1 | cut -c1-120
# the ceiling, like the floor: the scans have it in torn sheets at several heights, which showed through each other from below.
# Everywhere but the far end of the toilet corridor (the box; its scanned false ceiling is good) it is replaced by the backdrop ceiling, one
# sheet with downlights (soffit.jpg), set high at 4.1 m so that it only shows where nothing is modelled under it. The lobby's real
# ceilings hang below it, modelled in blender/toilet-corridor.py on the same grid: the coffered slab from 3.4 m up over the middle (in relief), and
# the false ceiling at 2.72 m along the walls and in the corridors, with a 0.7 m fascia where they meet (as in the video).
node pipeline/drop-floor.mjs "$O/h0g.glb" "$O/h0h.glb" --ceiling 2.35 --level 0.45 --keep "-17.8,-4.5,-13.05,1.4" 2>&1 | tail -1 | cut -c1-120
# taking the floor and ceiling out left new spikes along the foot and top of every wall: trim those too
# beside the canopy, over the foot of the east stairs, the east-stairs scan has slanting shreds of ceiling that the pass above
# took for walls: there, anything above 2.45 m that is not close to upright goes
node pipeline/drop-floor.mjs "$O/h0h.glb" "$O/h0i.glb" --ceiling 2.45 --level 0.25 --only "2.2,-2.4,4.6,1.6" 2>&1 | tail -1 | cut -c1-120
# over the east landing the close-up scan has slanting shreds of ceiling too
node pipeline/drop-floor.mjs "$O/h0i.glb" "$O/h0j.glb" --ceiling 2.95 --level 0.25 --only "2.6,-4.4,7.6,-0.9" 2>&1 | tail -1 | cut -c1-120
# along the glass wall and over the east stairs, dark shreds of ceiling hang from the east-stairs scan: there, anything above
# 2.6 m that is not close to upright goes
node pipeline/drop-floor.mjs "$O/h0j.glb" "$O/h0k.glb" --ceiling 2.6 --level 0.25 --only "2.0,-2.4,6.5,6.4" 2>&1 | tail -1 | cut -c1-120
node pipeline/trim-edges.mjs "$O/h0k.glb" "$O/h0t.glb" --passes 3 2>&1 | tail -1 | cut -c1-120
# the Tech room wall (behind the bins, the exit sign and the extinguisher) came out of two scans as torn sheets half a metre
# apart. On the evacuation plan it is one straight wall, so it is rebuilt clean on that line (blender/toilet-corridor.py); here
# the scans' sheets are cleared from it, as far as the first door of the long corridor, all but the exit sign and the extinguisher
# with its sign, which are set onto the line.
# (After the backdrop is laid, so that its outer wall still stands behind this one, and after the trimming, which would eat the
# small kept patches.)
node pipeline/plain-wall.mjs "$O/h0t.glb" "$O/h0w.glb" --from "-8.47,-0.03" --to "-4.93,-5.92" --room "-4,0" --reach "0.75,0.8" 2>&1 | tail -1 | cut -c1-120
# the corner behind the bins (the end of the Tech room wall at the mouth of the toilet corridor) is crumpled sheets in the bins
# scan. It is rebuilt as a plain corner (blender/toilet-corridor.py): clear the sheets behind the bins, and those hanging over them
node pipeline/plain-wall.mjs "$O/h0w.glb" "$O/h0x.glb" --from "-9.29,0.94" --to "-8.50,-0.39" --room "-6,1" --reach "0,1.4" 2>&1 | tail -1 | cut -c1-120
node pipeline/plain-wall.mjs "$O/h0x.glb" "$O/h0y.glb" --from "-9.29,0.94" --to "-8.50,-0.39" --room "-6,1" --reach "0.75,0" --keep "0,1.6,-1,1.04" --snap off 2>&1 | tail -1 | cut -c1-120
# reception: the blue canopy over the curved counter is torn along both edges in the lobby scan, and above the curved wall
# behind it there are only shreds. Both are rebuilt clean (blender/toilet-corridor.py), from circles fitted to the scan at the
# counter front, the wall and the canopy; here the scan is cleared above 2.33 m ...
# Above 2.95 m, around the glass wall and the east stairs, the scans have only dark shreds of upper wall, which hang in front
# of the coffered ceiling: cleared
node pipeline/clear-ring.mjs "$O/h0y.glb" "$O/h0yg.glb" --centre "3.8,2.0" --radius "0,4.6" --height "2.95,9" 2>&1 | tail -1 | cut -c1-120
# and one more hangs lower (from 2.1 m), over the open floor in front of the glass wall, where nothing real stands that high
node pipeline/clear-ring.mjs "$O/h0yg.glb" "$O/h0yh.glb" --centre "3.0,1.8" --radius "0,1.5" --height "1.9,9" 2>&1 | tail -1 | cut -c1-120
# The glass wall itself. The scans have it wavy (its frames and railing bend like cloth), holed, and dark along the top, and
# its upper panes stand 0.3 m inside its lower ones. It is straight in the building and runs along the building grid, so it is
# cleared here, with the scraps at its stairs end, and stands flat in its place carrying its own picture, pulled straight
# (textures/make-glass.py, blender/toilet-corridor.py)
node pipeline/plain-wall.mjs "$O/h0yh.glb" "$O/h0yi.glb" --from "2.62,5.56" --to "5.64,0.49" --room "0,2" --reach "0.6,1.0" 2>&1 | tail -1 | cut -c1-120
# The long corridor's wall on the stairs side, from its mouth to the end of the west stairs' pier. The corridor scan has it as a
# loose sheet, torn along the bottom and at its lobby end, standing 0.8 m clear of the rebuilt stairs, with scraps of it on the
# floor either side. Cleared (0.9 m each way from its line); the west stairs' pier is built out to this line below instead
node pipeline/plain-wall.mjs "$O/h0yi.glb" "$O/h0yj.glb" --from "-4.61,-3.07" --to "-2.52,-6.55" --room "-5,-5" --reach "0.9,0.9" 2>&1 | tail -1 | cut -c1-120
# The same wall further in, from the pier to the frame of the corridor's second door on that side (4.4 m). The scan has it torn
# along the top and bottom and around its first door, whose frame bulges and whose lower third is a smear. Cleared; a plain wall
# with that door straightened stands on its line instead (textures/make-corridor-door.py, blender/toilet-corridor.py)
node pipeline/plain-wall.mjs "$O/h0yj.glb" "$O/h0yk.glb" --from "-2.618,-6.310" --to "-0.352,-10.080" --room "-2.65,-8.08" --reach "0.6,0.5" 2>&1 | tail -1 | cut -c1-120
node pipeline/clear-ring.mjs "$O/h0yk.glb" "$O/h0z0.glb" --centre "1.8,-2.45" --radius "0,2.75" --height "2.33,9" --angles "18,215" 2>&1 | tail -1 | cut -c1-120
# ... and the curved wall itself between the counter top and there: it is plain, and its scanned sheet has a torn outline
node pipeline/clear-ring.mjs "$O/h0z0.glb" "$O/h0z.glb" --centre "1.56,-2.29" --radius "0,1.75" --height "1.15,2.4" --angles "18,215" 2>&1 | tail -1 | cut -c1-120
# (the blue of everything rebuilt, the desk's panels here and the canopy later, is the blue of the scanned side counter, 6,121,186:
# scan-slats.jpg is scan-slats-raw.jpg, the slats as first cut from the scan, brought to that tone)
node pipeline/add-counter.mjs "$O/h0z.glb" "$O/h0c.glb" --front "-1.72,-0.02;-1.3,0.12;-0.9,0.42;-0.4,0.72;0.1,0.98;0.6,1.3;1.0,1.52;1.4,1.6;1.75,1.82;2.05,2.12" --side right --depth 0.6 --height 1.03 --top-image test/capture/outer-area/textures/scan-countertop.jpg --back-image test/capture/outer-area/textures/scan-slats.jpg --back-tile 1.24 --front-colour 6,121,186 2>&1 | tail -1
# the east stairs scanned as a lumpy ramp between torn walls, with a person sitting on them: rebuild the flight (seven level
# steps up to the scanned landing and door, in granite cut from the scanned west stairs), a wall on the counter side
# and a pier on the glass side; the end of the glass wall that the lobby scan put across the foot of the stairs is cleared.
# (After the repair step, which would take the separate steps for loose fragments.)
# (the granite on the steps and the carpet on the landings are cut from a photo taken on site, textures/make-steps.py; treads lit,
# risers in shade and a stone skirting stepping up the walls, as a second photo of the flight shows. Each flight ends in a cream
# recess with a light-oak double door, torn in the scans: rebuilt from a frame of the video, textures/make-door.py)
# (east flight: at the top, straight on is the double door, and to the left a recess with a single door, which also runs back
# beside the top steps. The close-up scan has the recess, but torn, and a third of the door's leaf is holes; so it is built
# clean where the scan has its floor, 1.3 m deep, with the door put back together from the scan's own good parts
# (textures/make-side-door.py). To the right the scan has 0.2 m of floor and then a wall, torn: the flight's own right-hand wall
# runs on to the door wall there instead.)
node pipeline/add-stairs.mjs "$O/h0c.glb" "$O/h1.glb" --bottom "3.435,0.089;4.58,0.70" --run 2.1 --rise 0.87 --steps 7 --walls 3.5 --beyond 1.1 --beyond-left 0 --wall-left 0.1 --wall-right 0.45 --clear-left 0.15 --clear-right 0.6 --clear-front 1.2 --tread-image test/capture/outer-area/textures/photo-granite-tread.jpg --riser-image test/capture/outer-area/textures/photo-granite-riser.jpg --step-tile 0.6 --landing-image test/capture/outer-area/textures/photo-carpet.jpg --landing-tile 1.07 --skirting 0.1 --inner-image test/capture/outer-area/textures/wall-cream.jpg --door-image test/capture/outer-area/textures/video-stairs-door.jpg --door-width 1.56 --door-height 2.1 --door-wall 4.0 --side-door left --side-door-image test/capture/outer-area/textures/scan-side-door.jpg --side-reach 1.3 --side-back 0.75 --side-door-at 0 --wall-image test/capture/outer-area/textures/wall-tall.jpg --wall-tile 3.5 2>&1 | tail -1
# the west stairs the same way: seven granite steps up to the scanned landing and door, a thick pier between the stairs and the
# long corridor, and a wall on the side-counter side
# (west flight: the scans show landing floor carrying on to the right of its top, towards the projector room, the mirror of the
# east landing's side-door nook. So its right-hand wall stops at the top step too. The scans have that recess and its door only in shreds, so it is
# built clean, 0.85 m deep, with the door put back together from the east landing's scanned side door, textures/make-side-door.py.)
# (--wall-left 1.5: on the evacuation plan a column and a solid wall fill everything between this flight and the long corridor.
# The pier is that: its far face is the corridor's wall, where the corridor scan's torn copy of it was cleared above.)
node pipeline/add-stairs.mjs "$O/h1.glb" "$O/h2.glb" --bottom "-2.8,-2.95;-1.3,-2.15" --run 2.0 --rise 1.0 --steps 7 --walls 3.5 --beyond 1.1 --beyond-right 0 --wall-left 1.5 --wall-right 0.1 --clear-left 1.6 --clear-right 0.25 --clear-front 0.5 --tread-image test/capture/outer-area/textures/photo-granite-tread.jpg --riser-image test/capture/outer-area/textures/photo-granite-riser.jpg --step-tile 0.6 --landing-image test/capture/outer-area/textures/photo-carpet.jpg --landing-tile 1.07 --skirting 0.1 --inner-image test/capture/outer-area/textures/wall-cream.jpg --door-image test/capture/outer-area/textures/video-stairs-door.jpg --door-width 1.56 --door-height 2.1 --door-wall 3.6 --side-door right --side-door-image test/capture/outer-area/textures/scan-side-door.jpg --side-reach 0.85 --wall-image test/capture/outer-area/textures/wall-tall.jpg --wall-tile 3.5 2>&1 | tail -1
# the toilet corridor beyond the Gents door, which no scan reached: modelled in Blender from the walkthrough video (Ladies door,
# network racks, shaft doors and sign, electrical panel, end wall with its grilled window) and merged in as it stands
# the coffers are rebuilt in 3D: the shape of one, measured from the east-stairs scan where its photo (scan-coffer.jpg) was taken
node test/capture/outer-area/coffer-shape.mjs "$O/bp.glb" "$O/coffer-shape.json" 2>&1 | tail -1 | cut -c1-120
BLENDER="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
"$BLENDER" --background --python test/capture/outer-area/blender/toilet-corridor.py -- "$(pwd -W 2>/dev/null || pwd)/test/capture/outer-area/textures" "$(cygpath -m "$O" 2>/dev/null || echo "$O")/toilet-corridor.glb" "$(cygpath -m "$O" 2>/dev/null || echo "$O")/coffer-shape.json" 2>&1 | grep TOILET_CORRIDOR | cut -c1-60
node pipeline/merge-glb.mjs "$O/h2.glb" "$O/h.glb" "$O/toilet-corridor.glb" 2>&1 | tail -1 | cut -c1-80
cp "$O/h.glb" public/venues/outer-area/outer-area.glb
