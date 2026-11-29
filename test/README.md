# Test data

Sample data for rebuilding a venue from a real capture, plus a small synthetic room for checking the
viewer. Run every command from the repository root after `npm install`, with `npm run dev` running for
the browser steps.

| Folder | What it is |
| --- | --- |
| [`capture/`](capture) | **Every raw capture** behind the live venues, exactly as it came off the phone, with a script that rebuilds each multi-scan venue |
| [`venues/sample/`](venues/sample) | Synthetic L-shaped test room (`pipeline/make-sample.mjs`) for checking loading and collision |

## The raw captures

All Scaniverse exports, untouched: the textured mesh (`.glb`, Y-up, metres, 8192 × 8192 texture) and the
coloured point cloud of the same scan (`*points.ply`, Z-up). Anyone can clean them differently, or try
their own pipeline on them.

| Venue | Folder | Files | Triangles | Rebuild |
| --- | --- | --- | --- | --- |
| Hostel room | [`capture/hostel/`](capture/hostel) | `scan.glb`, `points.ply` | 196,646 | steps below |
| Classroom | [`capture/classroom/`](capture/classroom) | `scan.glb`, `points.ply`, `splat.ply` (the same room as a Gaussian splat, 343,010 splats, 85 MB) | 144,171 | one command below |
| Hostel floor | [`capture/hostel-floor/`](capture/hostel-floor) | `floor.glb`, `floor-points.ply`, plus the hostel room above | 208,828 | `bash test/capture/hostel-floor/build.sh` |
| House | [`capture/house/`](capture/house) | `bedroom-a`, `bedroom-b` (the same bedroom twice), `hall-a`, `hall-b` (the same hall twice), `passage`: each a `.glb` and a `-points.ply` | 213k to 407k each; passage 77k | `bash test/capture/house/build.sh` |
| House room | the two bedroom scans in `capture/house/` | | | `bash test/capture/house/build.sh house-room` |

The build scripts write to `public/venues/<venue>-test/` (never committed or deployed) and keep their
intermediate files in `captures/build/`. Each one is the exact list of pipeline commands, with a comment
on every cut and every setting, so it doubles as a worked example of a multi-scan venue. Rebuilding the
hostel floor reproduces the live model's size to the byte; the house comes out within 0.05% (the alignment
step samples the scans at random, so no two runs are bit-identical).

```bash
bash test/capture/hostel-floor/build.sh     # about 30 s  -> ?venue=hostel-floor-test
bash test/capture/house/build.sh            # about 4 min -> ?venue=house-test
bash test/capture/house/build.sh house-room # about 1 min -> ?venue=house-room-test
```

The classroom is a single scan, so one command rebuilds it (143,921 triangles, as on the live site):

```bash
node pipeline/clean-mesh.mjs test/capture/classroom/scan.glb public/venues/classroom-test/classroom.glb --triangles 150000 --texture 4096
cp public/venues/classroom/venue.json public/venues/classroom/pois.json public/venues/classroom-test/
```

What the scans do not contain, for anyone cleaning them further: the hall and passage ceilings of the house
(scanned in loose pieces), most of the kitchen (seen only through its doorway), and the glossy red
wardrobe doors in the bedroom. `capture/house/build.sh` shows how the live venue works around each.

## Rebuild the hostel room from the raw capture

`capture/hostel/` holds what came off the phone, untouched:

| File | Export | Size |
| --- | --- | --- |
| `scan.glb` | Scaniverse textured mesh: 196,646 triangles, 8192 × 8192 texture, Y-up, metres | 12.5 MB |
| `points.ply` | Scaniverse coloured point cloud: 261,418 points (x y z + red green blue), Z-up | 3.9 MB |
| `venue.json` | The venue settings we use for this room (alignment transform and start point) | — |
| `pois.json` | The tagged places (beds, desks, the room itself) used for search and navigation | — |

**1. Clean the mesh** (welds vertices, removes floating debris, sizes the texture for the web):

```bash
node pipeline/clean-mesh.mjs test/capture/hostel/scan.glb public/venues/hostel-test/hostel.glb --triangles 200000 --texture 4096
```

Expected: `Debris removed 150 floating triangles`, output 196,496 triangles, 5.9 MB.

**2. Add the venue settings and its places:**

```bash
cp test/capture/hostel/venue.json test/capture/hostel/pois.json public/venues/hostel-test/
```

The transform in it came from the alignment tool. To redo it yourself, open
`http://localhost:5173/experience/align.html?venue=hostel-test`: the floor is already level (Scaniverse exports
Y-up in metres), so it only centres the room.

**3. Validate:**

```bash
npm run check:venue -- public/venues/hostel-test
```

**4. Walk it:** open `http://localhost:5173/experience/?venue=hostel-test`. Press **Ctrl K**, type `desk 2`,
press Enter: the route is drawn on the floor; press **G** to be walked there.

**5. Run the automated checks** (pathfinding on the demo flat and on the real scans, search, POI validation):

```bash
npm test
```

### Alternative: build it from the point cloud only

```bash
node pipeline/points-to-venue.mjs test/capture/hostel/points.ply public/venues/hostel-points-test --name "Hostel room (points)" --z-up
```

This levels the cloud, generates the collision model from the points themselves and picks a start point,
then `http://localhost:5173/experience/?venue=hostel-points-test` shows it as coloured dots.

## Synthetic test room

```bash
node pipeline/make-sample.mjs              # regenerate the sample mesh
npm run check:venue -- test/venues/sample  # validate it
```

In development, `http://localhost:5173/experience/?venue=sample` opens it (every folder in `test/venues/` is
served at `/experience/venues/<id>/`).
