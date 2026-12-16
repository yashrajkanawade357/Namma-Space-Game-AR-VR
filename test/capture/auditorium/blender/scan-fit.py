# Blender script: the auditorium from its Scaniverse scans, placed on the room's grid and cut to clean, straight edges.
#
#   blender --background --python scan-fit.py -- <scans dir> <out.glb> [piece ...]
#
# Each scan is turned and moved onto the venue's grid (metres, x to the audience's right, y up, z towards the seats; the stage's
# front edge is z = 0 and the carpet in front of it y = 0), then:
#   - cut to its own part of the room with flat cuts (Blender's bisect), so no two scans overlap and every edge is straight;
#   - levelled: the scan's slow up-and-down warp is taken out of everything standing on a floor, and the floor itself made flat;
#   - straightened: wall and ceiling surfaces that lie close to the room's real planes are pulled onto them;
#   - cleaned: loose shreds smaller than a hand are dropped.
# The scans' own pictures stay on every surface; nothing here is drawn. The pieces are marked as for looking at only, so walking and
# routing use the plain shell that is merged in behind them afterwards (pipeline/assemble-lit.mjs --groups ... --push).
import bpy, bmesh, math, os, sys
import numpy as np
argv = sys.argv[sys.argv.index("--") + 1:]; SCANS, OUT = argv[0], argv[1]; ONLY = argv[2:]
HW, SW, ZB, YS, ZM = 5.15, 4.5, -5.7, 0.5, 2.2
SEAM = 1.5                                                         # where the middle scan hands over to the seating scan
PIECES = [
    # the stage, 15 Dec: everything behind the stage's front edge
    dict(name="scan-stage", file="164452.glb", yaw=90.0, move=(0.0, 0.0, -3.3), keep=dict(z1=0.0, x0=-HW, x1=HW, y0=-0.15),
         floor=dict(level=YS, band=0.35, skip=(-4.35, -2.8, -0.95, 0.1)), planes=[("z", ZB, 0.35), ("x", -SW, 0.3), ("x", SW, 0.3)], ceiling=(3.12, 0.3)),
    # the middle portion, 15 Dec: from the stage's front face to the front row
    dict(name="scan-middle", file="164908.glb", yaw=33.45, move=(-1.15, 0.0, 0.5), keep=dict(z0=0.0, z1=SEAM, x0=-HW, x1=HW),
         floor=dict(level=0.0, band=0.25), planes=[("z", 0.0, 0.4), ("x", -HW, 0.35)], ceiling=(3.0, 0.3)),
    # the seating, 16 Dec: from the front row back
    # Measured on the grid (seatprofile.mjs): its rows stand a metre apart, and the right-hand end of every row lay about 0.15 m nearer
    # the stage than its middle, so it is turned 2.9 degrees more than the first placing by eye. Where its risers stand cannot be read
    # to better than 0.3 m, because the seats hide them; its rows of seats fall within 0.3 m of the modelled ones as placed here.
    dict(name="scan-seats", file="172543.glb", yaw=167.4, move=(0.5, -0.9, 6.4), turn=(-2.87, 5.5), keep=dict(z0=SEAM, x0=-HW, x1=HW, y0=-0.12),
         steps=dict(first=ZM, tread=1.0, rise=0.125, count=8), planes=[("x", -HW, 0.4), ("x", HW, 0.4)], ceiling=None),
]
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
def venue(co): return np.stack([co[:, 0], co[:, 2], -co[:, 1]], axis=1)
def blender(v): return np.stack([v[:, 0], -v[:, 2], v[:, 1]], axis=1)
def get(me, what): a = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get(what, a); return a.reshape(-1, 3)
for p in PIECES:
    if ONLY and p["name"] not in ONLY: continue
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=os.path.join(SCANS, p["file"])); obs = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT"); [o.select_set(True) for o in obs]; bpy.context.view_layer.objects.active = obs[0]
    if len(obs) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM"); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True); ob.name = p["name"]; me = ob.data
    # onto the venue's grid
    v = venue(get(me, "co")); a = math.radians(p["yaw"]); c, s = math.cos(a), math.sin(a); tx, ty, tz = p["move"]
    v = np.stack([c * v[:, 0] + s * v[:, 2] + tx, v[:, 1] + ty, -s * v[:, 0] + c * v[:, 2] + tz], axis=1)
    if "turn" in p:                                                                       # a further small turn about a point on the hall's centre line
        b = math.radians(p["turn"][0]); zc = p["turn"][1]; cb, sb = math.cos(b), math.sin(b); v = np.stack([cb * v[:, 0] + sb * (v[:, 2] - zc), v[:, 1], -sb * v[:, 0] + cb * (v[:, 2] - zc) + zc], axis=1)
    me.vertices.foreach_set("co", blender(v).reshape(-1)); me.update()
    # flat cuts round this scan's part of the room
    bm = bmesh.new(); bm.from_mesh(me)
    def cut(co, no): bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], dist=1e-5, plane_co=co, plane_no=no, clear_outer=True)
    k = p["keep"]
    if "x0" in k: cut((k["x0"], 0, 0), (-1, 0, 0))
    if "x1" in k: cut((k["x1"], 0, 0), (1, 0, 0))
    if "z0" in k: cut((0, -k["z0"], 0), (0, 1, 0))
    if "z1" in k: cut((0, -k["z1"], 0), (0, -1, 0))
    if "y0" in k: cut((0, 0, k["y0"]), (0, 0, -1))
    if "y1" in k: cut((0, 0, k["y1"]), (0, 0, 1))
    # loose shreds: connected pieces under 0.08 m2
    seen = set(); doomed = []
    for f in bm.faces:
        if f.index in seen: continue
        island = [f]; seen.add(f.index); i = 0
        while i < len(island):
            for e in island[i].edges:
                for g in e.link_faces:
                    if g.index not in seen: seen.add(g.index); island.append(g)
            i += 1
        if sum(g.calc_area() for g in island) < 0.08: doomed += island
    bmesh.ops.delete(bm, geom=doomed, context="FACES"); bm.to_mesh(me); bm.free(); me.update()
    # level and straighten
    def warp(mask, offsets):
        """The scan's slow warp at every point: a gently curved sheet fitted through the surface points in `mask` (how far each is
        from where it should be). Points that do not belong to the surface, such as the riser's top or a light recess, are thrown
        out as the fit tightens, so they keep their own height above or below it."""
        A = lambda q: np.stack([np.ones(len(q)), q[:, 0], q[:, 2], q[:, 0] ** 2, q[:, 0] * q[:, 2], q[:, 2] ** 2], axis=1)
        q, d = v[mask], offsets[mask]; keep = np.ones(len(q), bool)
        for limit in (0.3, 0.18, 0.12, 0.08, 0.06):
            coef = np.linalg.lstsq(A(q[keep]), d[keep], rcond=None)[0]; keep = np.abs(A(q) @ coef - d) < limit
        return (A(v) @ coef).astype(np.float32)
    v = venue(get(me, "co")); n = venue(get(me, "normal"))
    if "steps" in p:
        # Stepped seating. Each tread is lifted or lowered as a whole to its true level, taking the seats on it along; then the
        # treads are made flat and the risers between them upright and straight.
        S = p["steps"]; Zr = np.array([S["first"] + S["tread"] * i for i in range(S["count"])]); k = np.searchsorted(Zr, v[:, 2]); d = np.zeros(S["count"] + 1, np.float32); edge = 0.18
        for i in range(S["count"] + 1):
            lo = -1e9 if i == 0 else Zr[i - 1] + edge; hi = 1e9 if i == S["count"] else Zr[i] - edge
            m = (n[:, 1] > 0.85) & (v[:, 2] > lo) & (v[:, 2] < hi) & (np.abs(v[:, 1] - S["rise"] * i) < 0.14)
            if m.sum() > 20: d[i] = S["rise"] * i - np.median(v[m, 1])
        lift = d[k]
        for i, zr in enumerate(Zr):
            m = np.abs(v[:, 2] - zr) < edge; t = (v[m, 2] - (zr - edge)) / (2 * edge); lift[m] = d[i] * (1 - t) + d[i + 1] * t
        v[:, 1] += lift; on_floor = np.zeros(len(v), bool)
        for i in range(S["count"] + 1):
            m = (n[:, 1] > 0.75) & (k == i) & (np.abs(v[:, 1] - S["rise"] * i) < 0.07); v[m, 1] = S["rise"] * i; on_floor |= m
        for i, zr in enumerate(Zr):
            m = (np.abs(n[:, 2]) > 0.75) & (np.abs(v[:, 2] - zr) < 0.22) & (v[:, 1] > S["rise"] * i - 0.04) & (v[:, 1] < S["rise"] * (i + 1) + 0.04); v[m, 2] = zr
        print("SCAN   treads moved by", " ".join(f"{x:+.2f}" for x in d), flush=True)
    else:
        F = p["floor"]; sk = F.get("skip"); flat = np.ones(len(v), bool) if not sk else ~((v[:, 0] > sk[0]) & (v[:, 0] < sk[1]) & (v[:, 2] > sk[2]) & (v[:, 2] < sk[3]))    # not where real steps are: the stage's own, cut into its front corner
        on_floor = flat & (n[:, 1] > 0.75) & (np.abs(v[:, 1] - F["level"]) < F["band"]); lift = warp(on_floor, F["level"] - v[:, 1])
        if p["ceiling"]:                                                                  # what stands on the floor rises with it, what hangs from the ceiling with the ceiling
            top, band = p["ceiling"]; on_ceiling = (n[:, 1] < -0.75) & (np.abs(v[:, 1] - top) < band); t = np.clip((v[:, 1] - F["level"]) / (top - F["level"]), 0, 1); lift = lift * (1 - t) + warp(on_ceiling, top - v[:, 1]) * t
        v[:, 1] += lift; on_floor = flat & (n[:, 1] > 0.7) & (np.abs(v[:, 1] - F["level"]) < 0.2)
        if p["ceiling"]: m = (n[:, 1] < -0.75) & (np.abs(v[:, 1] - top) < 0.05); v[m, 1] = top
        v[on_floor, 1] = F["level"]
    for axis, at, tol in p["planes"]:
        i = 0 if axis == "x" else 2; m = (np.abs(n[:, i]) > 0.6) & (np.abs(v[:, i] - at) < tol); v[m, i] = at
    me.vertices.foreach_set("co", blender(v).reshape(-1)); me.update()
    for m in me.materials: m.use_backface_culling = False
    ob["doorwayVisualOnly"] = True                    # for looking at only: the melted shapes of a scan are no good to walk among, so the shell behind it carries the walking
    print("SCAN", p["name"], len(me.polygons), "faces kept;", int(on_floor.sum()), "floor points levelled", flush=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_image_format="JPEG", export_yup=True, export_apply=True, export_extras=True)
print("SCAN done ->", OUT)
