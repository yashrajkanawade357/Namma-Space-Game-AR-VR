# Capture-to-venue pipeline

Turns a phone capture into a folder the web viewer can load. A venue is only data,
so mapping a new building never needs code changes.

```
captures/<venue>/          raw phone exports (not committed)
  scan.ply                 Gaussian splat from Scaniverse / Polycam / Postshot
  mesh.glb                 mesh from the same scan
        │
        ▼  steps below
public/venues/<venue>/     what gets deployed
  venue.json               names, transforms, spawn point
  scene.spz                compressed splat (what visitors see)
  collider.glb             decimated mesh (what visitors bump into)
```

## Steps

1. **Capture** by the SOP in [`docs/SOP.md`](../docs/SOP.md). Export the splat as `.ply` and the mesh as `.glb`
   from the same scan, so both share one coordinate frame.
2. **Clean the mesh**: weld, simplify and shrink textures into one `.glb`:

   ```bash
   node pipeline/clean-mesh.mjs captures/home/model.glb public/venues/home/room.glb --triangles 120000 --texture 4096
   ```

   On the first RealityScan room this took 388k triangles / 25 MB (8K textures) down to 120k / 9 MB in about a second.
   It also drops small floating pieces of mesh (`--debris 0.005` = under 0.5% of all triangles; `0` keeps everything).
3. **Align and scale** with the alignment tool at `/align.html?venue=home`: Auto-level (or Flip) until the
   floor is down, click two points of a known length (a door is about 2.0–2.1 m) and set the scale, then
   copy the printed transform into `venue.json`. Phone scans (ARCore/ARKit) are usually already in metres.
4. **Compress the splat**: crop floaters in [SuperSplat](https://superspl.at/editor), then

   ```bash
   pipeline/compress-splat.sh captures/home/scan.ply public/venues/home/scene.spz
   ```

5. **Write `venue.json`** (copy [`test/venues/sample/venue.json`](../test/venues/sample/venue.json)). Most phone
   splats need `"rotation": [180, 0, 0]`; tweak until the splat sits on the collider (turn on
   *Settings → Show collision mesh* to compare).
6. **Validate**:

   ```bash
   npm run check:venue -- public/venues/home
   ```

7. **Open** `http://localhost:5173/experience/?venue=home`.

For deployment, large files can live on Cloudflare R2 instead of the repo: upload the folder and set
`VITE_VENUE_BASE` to the bucket's public URL.

## Point-cloud scans

If a scan was only exported as a coloured point cloud (Scaniverse `.ply` with x y z + red green blue), build a
venue from it directly:

```bash
node pipeline/points-to-venue.mjs "captures/hostel/scan.ply" public/venues/hostel --name "Hostel room" --z-up
```

It levels and centres the cloud, generates the collision model from it (a floor plus a column for every
10 cm cell where points sit at body height, so walls, beds and tables block you), and picks a start point
facing across the room. A mesh or splat export of the same scan still looks better; use this when that is
all there is.

## Stitch two scans into one venue

A phone scan covers one area well. For a multi-room venue, scan the spaces separately, each overlapping the
next a little (a shared doorway or a strip of the same room), then stitch them:

```bash
node pipeline/stitch-scans.mjs captures/lobby.glb captures/corridor.glb captures/floor.glb
node pipeline/clean-mesh.mjs captures/floor.glb public/venues/floor/floor.glb --triangles 300000 --texture 4096
```

It works from the scans alone, Scaniverse or Polycam GLB (both Y-up, metres): it finds each floor and puts it
at y = 0, then turns and shifts the second scan until its walls at body height line up with the first scan's,
searching every heading and refining to 0.1° and 1 cm. Split one real scan into two overlapping pieces, turn one
by 37° and lift it 40 cm, and it puts it back within 2.4 cm. If two scans barely overlap, give it a rough
placement to search around: `--hint x,z,headingDeg` (in the first scan's coordinates).

Scans that don't overlap at all, like a room scanned from inside its closed door, are placed by hand: a point
in the second scan (its door) goes to a point in the first (the matching door, one wall thickness away),
turned by a heading:

```bash
node pipeline/stitch-scans.mjs floor.glb public/venues/hostel/hostel.glb floor-and-room.glb --anchor -0.82,-1.394 --at 2.05,-2.35 --yaw 137
```

Then open the doorway for walking with a small `cleanup` zone over both door leaves and a floor patch across
the threshold in `venue.json`. Every output has its transforms baked into the
vertices and its floor at y = 0.

**The same room scanned twice** fills each scan's blind spots from the other. Put the better scan first
and add `--fill-gaps`:

```bash
node pipeline/stitch-scans.mjs room-b.glb room-a.glb room.glb --fill-gaps 0.1
```

The first scan stays whole; from the second only the triangles further than 10 cm from every surface of
the first are kept (its texture shrunk to `--gap-texture 2048`), so no wall is there twice. The house room
is built this way: 5,372 triangles of the second scan filled gaps in the first's 257,267.

**Snap, open a door, drop the junk.** Three more options for joining rooms:

- `--refine` snaps a placement (found, or given with `--anchor/--at/--yaw`) onto the surfaces both scans
  share, pairing only surfaces that face the same way, so the two faces of one wall are never confused.
  It reports how far apart the shared surfaces end up (about 3 cm on the house).
- `--cut x0,z0,x1,z1,y0,y1` removes that box from the first scan before merging: a door that was closed in
  one scan and open in the other.
- `clean-mesh.mjs --cut "boxes"` removes boxes from a finished mesh (the mirror image of a room scanned
  "behind" a TV, a glimpse of a room that was never scanned inside), and `--max-edge 0.2` drops skins
  stretched between things at different depths (`--max-edge-ceiling 0.08,2.25` is stricter near the
  ceiling). Walls, floors and ceilings are kept whatever their triangle size.

The house (bedroom, passage and hall) is five scans joined this way:

```bash
# hall: two scans of it, the second only filling gaps
node pipeline/stitch-scans.mjs hall-a.glb hall-b.glb hall.glb --fill-gaps 0.1 --refine
# + passage: a rough placement by hand, snapped by --refine
node pipeline/stitch-scans.mjs hall.glb passage.glb hall-passage.glb --anchor 0,0 --at 1.4,-0.95 --yaw 0 --refine --fill-gaps 0.1
node pipeline/clean-mesh.mjs hall-passage.glb hall-passage.glb --triangles 9999999 --texture 8192 --debris 0 --max-edge 0.2 --max-edge-ceiling 0.08,2.25
# + bedroom, through its door (closed in the bedroom scan, open in the passage scan)
node pipeline/stitch-scans.mjs bedroom.glb hall-passage.glb house.glb --anchor 1.83,-3.67 --at 1.03,0.5 --yaw 90 --refine --cut 1.25,0.96,1.7,1.78,0.05,2.07 --fill-gaps 0.1
```

## Fill holes and gaps

Phone scans leave gaps where the camera never pointed: most of a ceiling, a strip of wall above a door, a
patch of shiny floor. In the viewer those show the background. After `clean-mesh.mjs`:

```bash
node pipeline/fill-holes.mjs public/venues/home/home.glb public/venues/home/home.glb --venue public/venues/home/venue.json
```

- **Loose fragments** under 0.25 m² (floating slivers) are removed.
- **Small holes** (flat, perimeter up to 1.5 m) are closed, coloured from the scan's texture around their edge.
- **Big flat holes**, only with `--flat-holes <perimeter m>`: shiny flat surfaces (a glossy wardrobe door, a
  mirror, a screen) scan as holes metres around. This closes holes up to that perimeter whose edge is flat
  within `--flat-bend` (8 cm), in the colours around them. Leave it off where a doorway or window should
  stay open. The house room uses `--flat-holes 8 --flat-bend 0.2` for its red wardrobe doors.
  In a multi-room venue, name the doorways to leave open with `--flat-skip "x0,z0,x1,z1;..."`, and loosen
  the flatness for one room only with `--flat-bend-in bend,x0,z0,x1,z1`. These patches get one colour
  each and are for looks only: they never block a walker. Level holes in mid-air (the gap around a
  table or a seat) are never patched.
- **A ceiling the phone barely caught** hangs in flaps. `--ceiling-zone "x0,z0,x1,z1,height"` puts a level
  backdrop ceiling at that height inside the rectangle, below the scanned one, which it replaces; choose a
  height just above the fans and lamps so they stay. Clear what still hangs under it with
  `clean-mesh.mjs --cut-flat "x0,z0,x1,z1,y0,y1"` (removes only what is not upright, so walls and
  curtains stay) and protect fixtures with `--keep "boxes"`. The house's hall and passage use this.
- **A clean doorway**: `clean-mesh.mjs --cut-clip "x0,z0,x1,z1,y0,y1"` removes exactly what is inside the
  box and trims the triangles that cross its faces, so the wall around the opening keeps a straight edge
  (the other cuts take or leave whole triangles, and a flat wall is made of big ones).
- **Replace what the scan got wrong**: a wall the phone warped into a tilted sheet, a floor scanned in
  humps. Cut it out with `clean-mesh.mjs --cut`, then put a flat panel in its place with
  `fill-holes.mjs --panel "x0,z0,x1,z1,y0,y1[,r,g,b]"`: a wall from (x0, z0) to (x1, z1) between two
  heights, or a level rectangle when y0 = y1, coloured like the scan around it (or r,g,b). Panels are for
  looks only, so give a replaced wall a `barriers` entry in `venue.json` to keep it solid. The house uses
  this for the wall beside its entrance, its bedroom door surround and its passage floor.
- **Backdrop close behind the walls**: `--shell-margin 0 --shell-smooth 0.05` for rooms whose walls run
  along the grid, so a gap at the foot of a wall shows wall, not a strip of floor running under it;
  `--local 0.5` samples the scan's colours in half-metre squares, which follows the shading along a wall.
- **Backdrop options**: `--flat-ceiling` (one level ceiling instead of steps over stray points),
  `--plain-walls` (walls with one finish from floor to ceiling) and `--tone floor,low,high,ceiling`
  (which brightness of each surface to match; raise it for glossy tiles and white walls).
- **A backdrop shell** covers the big gaps from behind: a floor just under the lowest scanned point of each
  20 cm cell, a ceiling just above the highest, and walls just outside everything scanned, in the scan's
  own floor, tile, paint and ceiling colours. Real surfaces always stay in front, so it only shows through
  gaps. Its floor and walls are solid, so you can't fall through a gap in the scanned floor or walk out
  through a gap in a wall (the floor sits at most 25 cm under the real one, except in a stairwell); its
  ceiling is visual-only. `--venue` makes it follow the venue's floor patches, so a patched passage gets a
  floor instead of a wall.

On the hostel floor scan this closed 48 small holes and replaced the white voids in the ceiling and walls
with matching surfaces, with no change to what you can walk through. `--no-shell` skips the shell.

## Places (pois.json)

Each venue can have `public/venues/<venue>/pois.json`. Tag it with the editor
(`/experience/?venue=<venue>&edit=1`, then **V**, **+ Add place**, click, name, **Download pois.json**) or by hand:

```json
{
  "version": 1,
  "pois": [
    {
      "id": "meeting-room-4",
      "name": "Meeting Room 4",
      "category": "room",
      "aliases": ["mr4", "conference room"],
      "description": "Seats 8, screen on the north wall",
      "position": [3.2, 0, -1.5],
      "zone": [[1, -4], [5, -4], [5, -0.2], [1, -0.2]]
    }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `id` | Lowercase slug; used in links (`?poi=meeting-room-4`) |
| `name` | What visitors see and search for |
| `category` | `room`, `seating`, `desk`, `facility`, `storage`, `exit`, `info` or `item` (sets the colour) |
| `aliases` | Other words people search with; fuzzy search also forgives typos |
| `position` | Where the label sits, in venue metres (+Y up, floor at 0). Routes end on the floor beside it |
| `zone` | Optional floor outline, `[x, z]` corners. Clicking anywhere inside reveals the place; it lights up when selected |

`npm run check:venue` validates the file; the viewer refuses a broken one with a readable error.

## Make it routable

Routes are computed on a navigation mesh built from the venue's collision mesh when it loads (about 0.1 s for
a 200k-triangle room). Turn on *Settings → Show walkable area* to see it. Phone scans sometimes break the floor
into pieces: a shiny floor scanned as a hump, or a strip of floor the phone never saw behind a desk. Two
`venue.json` fields repair that for walking and routing without touching what visitors see:

```json
"walkableFloor": [
  { "position": [-1.1, -0.05, 0.53], "size": [7.0, 1.05] }
],
"cleanup": [
  { "zone": [[-4.6, 0.0], [2.4, 0.0], [2.4, 1.05], [-4.6, 1.05]], "below": 0.95 }
]
```

- `walkableFloor`: invisible floor slabs (one or a list); the top sits 5 cm above `position`.
- `cleanup`: inside each outline, scan triangles entirely below `below` metres are ignored (floor humps,
  stretched triangles across an aisle, a bag left on the floor). Use it with a floor patch when the
  artifact *was* the floor.
- `barriers`: invisible railings, `{ "from": [x, z], "to": [x, z], "height": 1.1 }`, e.g. across the top of
  stairs that lead down to a floor that wasn't scanned.

The classroom venue uses both. `npm test` then proves every tagged place is reachable from the start point
(`src/nav/scans.test.ts`); add your venue's id to the list there.

## Time each step

The finale (Dec 16) is a timed on-site capture. Log how long every step takes on each practice run in
[`docs/SOP.md`](../docs/SOP.md) so we know where the minutes go.

## Final living room delivery asset

Run `node pipeline/optimize-living-room.mjs` to rebuild
`public/venues/friend-living-room/friend-living-room-web.glb` from the original
`friend-living-room-sofa-rescan.glb`. This retains the triangle geometry and UVs,
removes unused lighting attributes from baked surfaces, shares identical vertices,
and caps textures at 4K. The current download is 19.8 MB instead of 84.2 MB.
Both desktop and mobile use this asset; the original remains available for editing.

The venue's `pois.json` contains 24 tags. Bedroom tags are transformed from the
House room coordinates with `x' = 2.22 - z`, `z' = x - 4.65` to match the attached
scan. Living-room tags were placed using textured model renders. Run
`npm test` to verify search, spatial picking, every destination's reachability,
all 552 directed routes between tags, and the bedroom doorway crossing.
