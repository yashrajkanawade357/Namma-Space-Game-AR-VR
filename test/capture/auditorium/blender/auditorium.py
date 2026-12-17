# Blender script: the auditorium (stage, the middle portion in front of it, and the seating), modelled clean and lit.
#
#   blender --background --python auditorium.py -- <textures dir> <out dir> [draft|final|nobake|skin] [groups|all] [placed scans.glb, for skin]
#
# The Scaniverse scans of this room (15 and 16 Dec 2026) are too melted to show: the pivoting side panels, the speakers and the
# curtains came out as blobs and the stage front is a hole. So the scans and the third-floor evacuation plan give the sizes and
# where things stand, the team's 66 pictures give how everything looks, and every surface here is drawn afresh on those lines.
# Each surface carries a repeating picture cut from the photographs (textures/mktex.py); the room's light is worked out by
# Cycles and written to one "light picture" per group of surfaces, which the viewer multiplies over the texture.
#
# Coordinates are the venue's own: metres, x to the audience's right, y up, z towards the seats. The stage's front edge is z = 0,
# the carpet of the middle portion is y = 0.
import bpy, bmesh, json, math, os, random, sys
import numpy as np
from mathutils import Matrix, Vector

argv = sys.argv[sys.argv.index("--") + 1:]
TEX, OUT = argv[0], argv[1]; QUALITY = argv[2] if len(argv) > 2 else "draft"
FILL = [100.0, 32.0, 150.0]                                # the three rising glows, in watts
ONLY = argv[3].split(",") if len(argv) > 3 and argv[3] != "all" else None          # bake just these groups, keeping the others' light from the last run
META = json.load(open(os.path.join(TEX, "textures.json"))); random.seed(3)

# ---- the room's lines -------------------------------------------------------------------------------------------------------
HW, SW = 5.15, 4.5             # half width of the hall (plan: 10.3 m inside); of the stage behind the curtain line (scan: 8.9 m)
ZP, ZB = -1.0, -5.7            # curtain line, 1 m behind the stage's front edge; back wall (scan 5.65 m, plan 5.9 m)
YS = 0.5                       # stage floor above the carpet (four risers of 125 mm on the plan; 0.5 m in the scans)
YH, YC, YR = 3.0, 3.12, 3.42   # hall ceiling over the middle portion; stage ceiling; top of its two light recesses
ZM, ZREAR = 2.2, 10.3          # first seating step; rear wall
RECESS = ((-3.3, 3.3, -2.8, -2.0), (-3.3, 3.3, -4.6, -3.8))
PANEL_X = (-3.9, 3.9)                                # line each side's three pivoting panels hang on
PANEL_Z = (-2.1, -3.3, -4.5)

def srgb(h): return tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (1, 3, 5))
MATS = {
    "planks": dict(tex="planks.jpg"), "planks_dark": dict(tex="planks.jpg", gain=0.7, rot=True), "walnut": dict(tex="planks-front.jpg"),
    "carpet": dict(tex="carpet.jpg"), "lowwall": dict(tex="fabric-lowwall.jpg"), "charcoal": dict(tex="fabric-charcoal.jpg"),
    "panel": dict(tex="fabric-panel.jpg"), "fab_dark": dict(tex="fabric-dark.jpg"), "fab_light": dict(tex="fabric-light.jpg"),
    "fab_blue": dict(tex="fabric-blue.jpg"), "navy": dict(tex="fabric-navy.jpg"), "velvet": dict(tex="velvet.jpg"),
    "plywood": dict(tex="plywood.jpg"), "perf": dict(tex="ceiling-perf.jpg"), "grille": dict(tex="grille.jpg"),
    "door": dict(tex="door.jpg", fit=True), "riser_end": dict(tex="riser-end.jpg", fit=True), "socket": dict(tex="socket.jpg", fit=True),
    "fire_sign": dict(tex="fire-sign.jpg", fit=True),
    "exit": dict(tex="exit.jpg", fit=True, glow=True), "parface": dict(tex="par-face.jpg", fit=True),
    "cream": dict(col="#d8d1c2"), "recess": dict(col="#232325"), "black": dict(col="#1e1e20"), "blackmetal": dict(col="#242426"),
    "steel": dict(col="#8e9094"), "white": dict(col="#e6e4de"), "grey": dict(col="#77797c"), "red": dict(col="#a81712"),
    "bluemat": dict(col="#5b9fd6"), "screen": dict(col="#0b0b0d"), "lens": dict(col="#a9a8a2"), "puck": dict(col="#5d5f63"),
    "lamp": dict(col="#fff1d6", glow=True), "window": dict(tex="control-room.jpg", fit=True, glow=True), "vent": dict(tex="vent.jpg", fit=True, glow=True),
    "det_red": dict(col="#c22a22", glow=True), "ceil_white": dict(col="#ecebe6", glow=True), "badge": dict(col="#e2581a", glow=True), "lens_warm": dict(col="#d39a5e", glow=True),
    "seat_blue": dict(tex="fabric-blue.jpg", gain=0.8), "seat_grey": dict(tex="fabric-dark.jpg", gain=1.15), "shell": dict(col="#36373b"), "armwood": dict(col="#b07a40"),
    
}

# ---- building surfaces ------------------------------------------------------------------------------------------------------------
GROUPS = {}
class Group:
    """One baked object: surfaces that share a light picture."""
    def __init__(s, name, light=1024, smooth=False):
        s.name, s.light, s.smooth = name, light, smooth; s.v, s.f, s.uv, s.mi, s.mats, s.stack = [], [], [], [], [], [Matrix.Identity(4)]; GROUPS[name] = s
    def push(s, m): s.stack.append(s.stack[-1] @ m)
    def pop(s): s.stack.pop()
    def poly(s, mat, pts, uvs=None, toward=None, fit=None):
        M = s.stack[-1]; P = [M @ Vector(p) for p in pts]; n = (P[1] - P[0]).cross(P[-1] - P[0])
        if n.length < 1e-10: return
        n.normalize(); spec = MATS[mat]
        if uvs is None:
            uvs = [(0, 0), (1, 0), (1, 1), (0, 1)] if (spec.get("fit") if fit is None else fit) and len(P) == 4 else [auto_uv(spec, p, n) for p in P]
        if toward is not None and n.dot(M @ Vector(toward) - P[0]) < 0: P, uvs = P[::-1], uvs[::-1]
        if mat not in s.mats: s.mats.append(mat)
        i = len(s.v); s.v += [(p.x, -p.z, p.y) for p in P]; s.f.append(tuple(range(i, i + len(P)))); s.uv.append(list(uvs)); s.mi.append(s.mats.index(mat))
def auto_uv(spec, p, n):
    if "tex" not in spec: return (0.0, 0.0)
    tw, th = META[spec["tex"]]["metres"]
    if abs(n.y) > 0.7: return (p.z / tw, p.x / th) if spec.get("rot") else (p.x / tw, -p.z / th)
    if abs(n.x) > abs(n.z): return (p.z / tw, p.y / th)
    return (p.x / tw, p.y / th)

# Flat pieces. Each is listed bottom-left, bottom-right, top-right, top-left as you look at its face, so a picture fits upright.
def wall_s(g, mat, z, x0, x1, y0, y1, **k): g.poly(mat, [(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], **k)      # faces the seats (+z)
def wall_n(g, mat, z, x0, x1, y0, y1, **k): g.poly(mat, [(x1, y0, z), (x0, y0, z), (x0, y1, z), (x1, y1, z)], **k)      # faces the back wall
def wall_e(g, mat, x, z0, z1, y0, y1, **k): g.poly(mat, [(x, y0, z1), (x, y0, z0), (x, y1, z0), (x, y1, z1)], **k)      # faces +x
def wall_w(g, mat, x, z0, z1, y0, y1, **k): g.poly(mat, [(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)], **k)      # faces -x
def flr(g, mat, y, x0, x1, z0, z1, **k): g.poly(mat, [(x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)], **k)        # faces up
def ceil(g, mat, y, x0, x1, z0, z1, **k): g.poly(mat, [(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], **k)       # faces down
def box(g, mat, x0, x1, y0, y1, z0, z1, skip="", mats=None):
    m = lambda f: (mats or {}).get(f, mat)
    if "s" not in skip: wall_s(g, m("s"), z1, x0, x1, y0, y1)
    if "n" not in skip: wall_n(g, m("n"), z0, x0, x1, y0, y1)
    if "e" not in skip: wall_e(g, m("e"), x1, z0, z1, y0, y1)
    if "w" not in skip: wall_w(g, m("w"), x0, z0, z1, y0, y1)
    if "t" not in skip: flr(g, m("t"), y1, x0, x1, z0, z1)
    if "b" not in skip: ceil(g, m("b"), y0, x0, x1, z0, z1)
def rects_minus(a0, a1, b0, b1, holes, step=None):
    """The rectangle cut into pieces along the holes' edges (and every `step` metres), the holes left out."""
    def cuts(lo, hi, extra):
        c = sorted({lo, hi, *[e for e in extra if lo < e < hi]})
        if step: c = sorted({*c, *[lo + step * i for i in range(1, int((hi - lo) / step - 1e-6) + 1)]})
        return c
    A = cuts(a0, a1, [h[0] for h in holes] + [h[1] for h in holes]); B = cuts(b0, b1, [h[2] for h in holes] + [h[3] for h in holes])
    return [(A[i], A[i + 1], B[j], B[j + 1]) for i in range(len(A) - 1) for j in range(len(B) - 1)
            if not any(h[0] <= (A[i] + A[i + 1]) / 2 <= h[1] and h[2] <= (B[j] + B[j + 1]) / 2 <= h[3] for h in holes)]
def T(x, y, z): return Matrix.Translation((x, y, z))
def R(axis, deg): return Matrix.Rotation(math.radians(deg), 4, axis)
def cyl(g, mat, base, r, h, seg=18, r2=None, caps="tb", capmat=None, wrap=False):
    """Upright cylinder (or cone to radius r2) standing on `base`. wrap: the material's picture goes once round."""
    bx, by, bz = base; r2 = r if r2 is None else r2
    ring = lambda rad, y: [(bx + rad * math.cos(2 * math.pi * i / seg), y, bz + rad * math.sin(2 * math.pi * i / seg)) for i in range(seg)]
    lo, hi = ring(r, by), ring(r2, by + h)
    for i in range(seg):
        j = (i + 1) % seg; uv = [(1 - i / seg, 0), (1 - (i + 1) / seg, 0), (1 - (i + 1) / seg, 1), (1 - i / seg, 1)] if wrap else None
        g.poly(mat, [lo[i], lo[j], hi[j], hi[i]], uvs=uv, toward=(bx + 9 * (lo[i][0] - bx + lo[j][0] - bx), by + h / 2, bz + 9 * (lo[i][2] - bz + lo[j][2] - bz)))
    disc = [(0.5 + 0.5 * math.cos(2 * math.pi * i / seg), 0.5 + 0.5 * math.sin(2 * math.pi * i / seg)) for i in range(seg)] if MATS[capmat or mat].get("fit") else [(0, 0)] * seg
    if "t" in caps and r2 > 1e-6: g.poly(capmat or mat, hi[::-1], uvs=disc[::-1], toward=(bx, by + h + 1, bz))
    if "b" in caps: g.poly(capmat or mat, lo, uvs=disc, toward=(bx, by - 1, bz))
def tube(g, mat, p0, p1, r, seg=8, caps=""):
    d = Vector(p1) - Vector(p0); g.push(T(*p0) @ Vector((0, 1, 0)).rotation_difference(d.normalized()).to_matrix().to_4x4()); cyl(g, mat, (0, 0, 0), r, d.length, seg, caps=caps); g.pop()
def path(g, mat, pts, r, seg=6):
    for a, b in zip(pts, pts[1:]): tube(g, mat, a, b, r, seg)
def prism(g, mat, prof, x0, x1, facemats=None):
    """A shape drawn in side view (z, y points, convex) pulled from x0 to x1."""
    cz, cy = sum(p[0] for p in prof) / len(prof), sum(p[1] for p in prof) / len(prof)
    for i, (a, b) in enumerate(zip(prof, prof[1:] + prof[:1])):
        mz, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        g.poly((facemats or {}).get(i, mat), [(x0, a[1], a[0]), (x1, a[1], a[0]), (x1, b[1], b[0]), (x0, b[1], b[0])], toward=((x0 + x1) / 2, my + 9 * (my - cy), mz + 9 * (mz - cz)))
    g.poly(mat, [(x0, p[1], p[0]) for p in prof], toward=(x0 - 1, cy, cz)); g.poly(mat, [(x1, p[1], p[0]) for p in prof], toward=(x1 + 1, cy, cz))
def soft_prism(g, mat, prof, x0, x1, round=(0.03, 0.015), facemats=None, frame=False):
    """A prism whose two ends are rounded off: over the last round[0] of its length the outline draws in by round[1].
    frame: the face materials apply to the middle only, so a grille or cushion is framed by the body at each end."""
    n = len(prof); cz, cy = sum(p[0] for p in prof) / n, sum(p[1] for p in prof) / n; L, d = round
    def inset(p): r = math.hypot(p[0] - cz, p[1] - cy); k = max(0.0, 1 - d / r); return (cz + (p[0] - cz) * k, cy + (p[1] - cy) * k)
    small = [inset(p) for p in prof]; rings = [(x0, small), (x0 + L, prof), (x1 - L, prof), (x1, small)]
    for r, ((xa, pa), (xb, pb)) in enumerate(zip(rings, rings[1:])):
        for i in range(n):
            j = (i + 1) % n; mz, my = (pa[i][0] + pa[j][0]) / 2, (pa[i][1] + pa[j][1]) / 2; m = (facemats or {}).get(i, mat) if (r == 1 or not frame) else mat
            g.poly(m, [(xa, pa[i][1], pa[i][0]), (xb, pb[i][1], pb[i][0]), (xb, pb[j][1], pb[j][0]), (xa, pa[j][1], pa[j][0])], toward=((xa + xb) / 2, my + 9 * (my - cy), mz + 9 * (mz - cz)))
    g.poly(mat, [(x0, p[1], p[0]) for p in small], toward=(x0 - 1, cy, cz)); g.poly(mat, [(x1, p[1], p[0]) for p in small], toward=(x1 + 1, cy, cz))
def ribbon(g, mat, pts, y0, y1, thick=0.02):
    """Hanging cloth: a line drawn on the floor plan (x, z points) pulled up from y0 to y1, with a back to it."""
    tw, th = META[MATS[mat]["tex"]]["metres"]; run = 0.0
    for (ax, az), (bx, bz) in zip(pts, pts[1:]):
        L = math.hypot(bx - ax, bz - az); nx, nz = -(bz - az) / L, (bx - ax) / L; uv = [(run / tw, y0 / th), ((run + L) / tw, y0 / th), ((run + L) / tw, y1 / th), (run / tw, y1 / th)]; run += L
        g.poly(mat, [(ax, y0, az), (bx, y0, bz), (bx, y1, bz), (ax, y1, az)], uvs=uv, toward=(ax + nx, y0, az + nz))
        g.poly(mat, [(ax - nx * thick, y0, az - nz * thick), (bx - nx * thick, y0, bz - nz * thick), (bx - nx * thick, y1, bz - nz * thick), (ax - nx * thick, y1, az - nz * thick)], uvs=uv, toward=(ax - nx, y0, az - nz))

SF = Group("stage-floor", 2048); SB = Group("stage-base", 1024); SS = Group("stage-walls", 1024); SC = Group("stage-ceiling", 1024); SP = Group("stage-things", 1024, smooth=True)   # stage-floor: only the polished top, one flat sheet
SQ = Group("stage-fittings", 1024, smooth=True)                         # the things on stage that the scans caught as well: the scan venue shows the scans' own in their place
LT = Group("lights", 512, smooth=True); MF = Group("middle-floor", 1024); HA = Group("hall", 1024); MP = Group("middle-things", 1024, smooth=True)
SE = Group("seats", 1024, smooth=True)
GL = Group("glow", 0)
LAMPS = []

# ---- stage: floor, front, the steps up to it ----------------------------------------------------------------------------------------------
for r in rects_minus(-SW, SW, ZB, ZP, [], step=4.5): flr(SF, "planks", YS, *r)
# The steps up to the stage, as the stage scan of 15 Dec shows them (no picture does): walnut, 1.2 m wide, cut into the stage's front
# at its left corner, three treads of 0.25 m climbing towards the back. Left of them the hall's carpet runs on at floor level to
# the curtain line. (A first reading from the plan alone had carpeted steps in that gap; the scan showed it was wrong.)
SX0, SX1, SD = -4.15, -2.95, 0.25
for r in rects_minus(SX0, HW, ZP, 0, [(SX0, SX1, -3 * SD, 0)], step=4.8): flr(SF, "planks", YS, *r)
for (x0, x1, _, _) in rects_minus(SX1, HW, 0, 1, [], step=2.4):
    wall_s(SB, "walnut", 0, x0, x1, 0, YS - 0.035); box(SB, "walnut", x0, x1, YS - 0.035, YS, 0, 0.03, skip="n" + ("" if x0 == SX1 else "w") + ("" if x1 == HW else "e"))
for k in range(1, 4):
    flr(SB, "planks", 0.125 * k, SX0, SX1, -SD * k, -SD * (k - 1)); wall_s(SB, "walnut", -SD * (k - 1), SX0, SX1, 0.125 * (k - 1), 0.125 * k); wall_w(SB, "walnut", SX0, -SD * k, -SD * (k - 1), 0, 0.125 * k)
wall_s(SB, "walnut", -3 * SD, SX0, SX1, 0.375, YS); wall_w(SB, "walnut", SX1, -3 * SD, 0, 0.125, YS); wall_w(SB, "walnut", SX0, ZP, -3 * SD, 0, YS)
flr(SB, "carpet", 0.0, -HW, SX0, ZP, 0); wall_s(SB, "fab_dark", ZP, -HW, SX0, 0, YS)                                   # the carpet beside the steps, and the wall behind it
for (x0, x1) in ((-2.3, -1.4), (1.3, 2.2)):                                                     # flush floor hatches near the front edge
    flr(SB, "planks_dark", YS + 0.004, x0, x1, -0.68, -0.22)

# ---- stage: walls ---------------------------------------------------------------------------------------------------------------------
wall_s(SS, "charcoal", ZB, -SW, SW, YS, YC)                                                     # back wall
box(SS, "panel", -2.95, 1.25, 0.85, 2.98, ZB, ZB + 0.07, skip="n")                               # its big raised panel, off-centre to the left
box(SS, "fab_dark", -2.95, 1.25, YS, 0.85, ZB, ZB + 0.025, skip="nb")                            # dark kick strip under the panel
wall_e(SS, "charcoal", -SW, ZB, ZP, YS, YC); wall_w(SS, "charcoal", SW, ZB, ZP, YS, YC)          # side walls
wall_s(SS, "fab_dark", ZP, -HW, -SW, YS, YH); wall_s(SS, "fab_dark", ZP, SW, HW, YS, YH)         # the piers the curtains hang against
wall_e(SS, "fab_dark", -HW, ZP, 0, 0, YH); wall_w(SS, "fab_dark", HW, ZP, 0, YS, YH)            # hall walls beside the apron
box(SS, "walnut", -SW, SW, YS, YS + 0.08, ZB, ZB + 0.015, skip="nb")                             # skirting
box(SS, "walnut", SW - 0.015, SW, YS, YS + 0.08, ZB, ZP, skip="eb")
for (za, zb) in ((ZB, -2.75), (-1.85, ZP)): box(SS, "walnut", -SW, -SW + 0.015, YS, YS + 0.08, za, zb, skip="wb")
box(SS, "door", -SW, -SW + 0.02, YS, YS + 2.1, -2.75, -1.85, skip="w", mats={"n": "walnut", "s": "walnut", "t": "walnut"})   # stage door
box(SP, "walnut", -SW + 0.015, -SW + 0.32, YS, YS + 0.13, -3.8, -3.3, skip="wb")                    # a low wooden step left by the wall
for (z, y) in ((-1.7, 1.75), (-4.0, 0.92), (-4.95, 0.92)): wall_e(SS, "white", -SW + 0.006, z - 0.045, z + 0.045, y - 0.045, y + 0.045)   # switch and socket plates
wall_w(SS, "white", SW - 0.006, -3.0 - 0.045, -3.0 + 0.045, 0.92 - 0.045, 0.92 + 0.045)

# ---- stage: ceiling -------------------------------------------------------------------------------------------------------------------
for r in rects_minus(-SW, SW, ZB + 0.45, ZP - 0.25, RECESS, step=3.3): ceil(SC, "cream", YC, *r)
box(SC, "cream", -SW, SW, 2.9, YC, ZB, ZB + 0.45, skip="tn")                                     # lowered band along the back wall
for (x0, x1, z0, z1) in RECESS:                                                                 # the two dark recesses the stage lights hang in
    ceil(SC, "recess", YR, x0, x1, z0, z1); wall_s(SC, "recess", z0, x0, x1, YC, YR); wall_n(SC, "recess", z1, x0, x1, YC, YR)
    wall_e(SC, "recess", x0, z0, z1, YC, YR); wall_w(SC, "recess", x1, z0, z1, YC, YR)
box(SC, "cream", -SW, SW, 2.8, YC, ZP - 0.25, ZP, skip="t")                                      # the beam over the curtain line

# ---- stage: the things on it ------------------------------------------------------------------------------------------------------------
# Riser: two plywood boxes end to end against the back wall, 2.4 m by 1.2 m and 0.31 m high together; the maker's print is on the ends.
RX0, RX1, RZ0, RZ1, RH = -1.6, 0.8, -5.4, -4.2, 0.31
for (x0, x1, ends) in ((RX0, -0.4, {"w": "riser_end"}), (-0.4, RX1, {"e": "riser_end"})): box(SQ, "plywood", x0, x1, YS, YS + RH, RZ0, RZ1, skip="b", mats=ends)
def side_panel(x, z, deg):
    """A navy fabric flat hung from a ceiling track on a pivot, standing just clear of the floor."""
    SP.push(T(x, 0, z) @ R("Y", deg)); w, y0, y1 = 0.59, YS + 0.045, YC - 0.07
    box(SP, "navy", -w, w, y0, y1, -0.022, 0.022); box(SP, "steel", w, w + 0.018, y0, y1, -0.026, 0.026)        # the flat and its hinge strip
    tube(SP, "blackmetal", (0, y1, 0), (0, YC - 0.03, 0), 0.012); cyl(SP, "steel", (-w + 0.08, YS, 0), 0.012, 0.05, 8); cyl(SP, "steel", (w - 0.08, YS, 0), 0.012, 0.05, 8); SP.pop()
for x, deg in ((PANEL_X[0], 38), (PANEL_X[1], -38)):          # each flat is turned to face the audience and the middle of the stage
    for z in PANEL_Z: side_panel(x, z, deg)
    box(SP, "blackmetal", x - 0.025, x + 0.025, YC - 0.035, YC, -5.2, -1.5, skip="t")                           # the track
def folds(x0, x1, z, depth, pitch, n=10):
    k = max(2, int(abs(x1 - x0) / pitch * n)); return [(x0 + (x1 - x0) * i / k, z + depth * math.sin(2 * math.pi * (x0 + (x1 - x0) * i / k) / pitch) + 0.3 * depth * math.sin(7.1 * (x0 + (x1 - x0) * i / k))) for i in range(k + 1)]
ribbon(SQ, "velvet", folds(-SW + 0.02, -3.82, ZP - 0.13, 0.065, 0.17), YS + 0.01, 2.8); ribbon(SQ, "velvet", folds(3.82, SW - 0.02, ZP - 0.13, 0.065, 0.17), YS + 0.01, 2.8)   # curtains, drawn back
ribbon(SP, "velvet", folds(-SW, SW, ZP + 0.05, 0.028, 0.21, 8), 2.55, 2.82)                                     # the pelmet across the opening
def monitor(x, z, deg=0):
    """Floor monitor speaker: a black wedge, its sloped grille facing the performers."""
    SQ.push(T(x, YS, z) @ R("Y", deg)); prof = [(0.23, 0.0), (-0.21, 0.0), (-0.235, 0.03), (-0.235, 0.09), (0.03, 0.365), (0.19, 0.365), (0.23, 0.32)]
    soft_prism(SQ, "black", prof, -0.34, 0.34, (0.06, 0.035), {3: "grille"}, frame=True)                                                          # the cabinet: its cheeks draw in at each end, framing the grille
    box(SQ, "grille", -0.2, 0.2, 0.265, 0.295, 0.231, 0.235, skip="n"); box(SQ, "blackmetal", -0.13, 0.13, 0.03, 0.10, 0.231, 0.236, skip="n")      # rear vent strip and socket panel
    for sx in (-0.2, 0.2): box(SQ, "blackmetal", sx - 0.012, sx + 0.012, 0.11, 0.24, 0.231, 0.24, skip="n")                                         # the two ribbed grips
    for sx in (-0.26, 0.26): cyl(SQ, "blackmetal", (sx, -0.002, 0.15), 0.02, 0.012, 8); cyl(SQ, "blackmetal", (sx, -0.002, -0.15), 0.02, 0.012, 8)   # rubber feet
    box(SQ, "red", -0.085, -0.07, 0.07, 0.08, 0.236, 0.238, skip="n")
    SQ.poly("steel", [(-0.035, 0.2164, -0.1168), (0.035, 0.2164, -0.1168), (0.035, 0.2452, -0.089), (-0.035, 0.2452, -0.089)], toward=(0, 2, -2)); SQ.pop()   # the maker's badge on the grille
MONITORS = (-2.6, -1.2, 1.2, 2.8)
for x in MONITORS: monitor(x, -0.5)
# The fire extinguishers themselves are not modelled here: the venue takes the outer area's, which wears the scan's own picture of the
# real label, and stands copies of it at the places listed in tools/extinguishers.mjs. Only their wall signs are drawn.
wall_s(SP, "fire_sign", ZB + 0.004, 3.1, 3.3, 2.0, 2.2)
wall_e(SP, "fire_sign", -SW + 0.004, -5.3, -5.1, 2.1, 2.3)
box(SQ, "white", 1.55, 2.15, 0.97, 1.23, ZB, ZB + 0.10, skip="n"); wall_s(SQ, "grey", ZB + 0.101, 1.58, 2.12, 1.0, 1.2)     # the open distribution board
box(SQ, "white", 2.15, 2.165, 0.97, 1.23, ZB + 0.08, ZB + 0.34); box(SQ, "white", 1.25, 1.55, 1.17, 1.21, ZB, ZB + 0.05, skip="n")
# small kit left on the stage's front edge
box(SQ, "blackmetal", -2.15, -1.67, YS, YS + 0.045, -0.36, -0.10, skip="b"); box(SQ, "blackmetal", 0.35, 0.79, YS, YS + 0.044, -0.34, -0.12, skip="b")
box(SQ, "white", -0.62, -0.50, YS, YS + 0.06, -0.20, -0.12, skip="b"); cyl(SQ, "puck", (-0.95, YS, -0.17), 0.09, 0.022, 20, r2=0.07)
for pts in ([(-1.2, -0.27), (-1.05, -0.16), (-0.8, -0.10), (-0.56, -0.12)], [(-2.6, -0.27), (-2.45, -0.14), (-2.2, -0.09), (-1.9, -0.10)],
            [(1.2, -0.27), (1.0, -0.14), (0.8, -0.16), (0.79, -0.22)], [(2.8, -0.27), (2.6, -0.12), (1.9, -0.08), (1.5, -0.2)]):
    path(SQ, "black", [(x, YS + 0.007, z) for x, z in pts], 0.006)
def line_array(x, deg):
    """The house speakers: two black cabinets hung one under the other at each corner of the stage opening."""
    SP.push(T(x, 0, -0.45) @ R("Y", deg))
    for k, (y, tilt) in enumerate(((2.58, 6), (2.22, 14))):
        SP.push(T(0, y, 0) @ R("X", tilt)); soft_prism(SP, "black", [(-0.22, 0), (0.2, 0), (0.2, 0.34), (-0.16, 0.34), (-0.22, 0.28)], -0.33, 0.33, (0.05, 0.03), {1: "grille"}, frame=True); SP.pop()
    tube(SP, "blackmetal", (0, 2.92, 0), (0, YH, 0), 0.02); SP.pop()
    for (y, tilt) in ((2.58, 6), (2.22, 14)):                                                    # the maker's orange badge low on each grille
        GL.push(T(x, 0, -0.45) @ R("Y", deg) @ T(0, y, 0) @ R("X", tilt)); GL.poly("badge", [(-0.05, 0.035, 0.204), (0.05, 0.035, 0.204), (0.05, 0.065, 0.204), (-0.05, 0.065, 0.204)], toward=(0, 0.05, 3)); GL.pop()
line_array(-4.45, 28); line_array(4.45, -28)

# ---- lights ---------------------------------------------------------------------------------------------------------------------------
def par(x, y, z, tilt):
    LT.push(T(x, y, z)); tube(LT, "blackmetal", (0, 0.02, 0), (0, 0.16, 0), 0.012); LT.push(R("X", tilt))
    cyl(LT, "black", (0, -0.21, 0), 0.105, 0.2, 16, caps="b", capmat="parface"); box(LT, "blackmetal", -0.125, -0.112, -0.12, 0.02, -0.015, 0.015); box(LT, "blackmetal", 0.112, 0.125, -0.12, 0.02, -0.015, 0.015)
    box(LT, "blackmetal", -0.125, 0.125, 0.0, 0.02, -0.015, 0.015); LT.pop(); LT.pop()
def blinder(x, y, z, tilt):
    LT.push(T(x, y, z)); tube(LT, "blackmetal", (0, 0.0, 0), (0, 0.16, 0), 0.012); LT.push(R("X", tilt)); box(LT, "black", -0.18, 0.18, -0.16, 0.0, -0.085, 0.085)
    for sx in (-0.085, 0.085): cyl(LT, "lens", (sx, -0.164, 0), 0.066, 0.004, 16)
    LT.pop(); LT.pop()
def spot(x, y, z, tilt, size=1.0):
    LT.push(T(x, y, z)); tube(LT, "blackmetal", (0, 0.0, 0), (0, 0.16, 0), 0.012 * size); LT.push(R("X", tilt) @ Matrix.Scale(size, 4)); box(LT, "black", -0.075, 0.075, -0.19, 0.0, -0.075, 0.075)
    cyl(LT, "lens", (0, -0.194, 0), 0.055, 0.004, 14)
    for (a, b) in (((-0.075, -0.19, -0.075), (0.075, -0.19, -0.075)), ((0.075, -0.19, 0.075), (-0.075, -0.19, 0.075)), ((0.075, -0.19, -0.075), (0.075, -0.19, 0.075)), ((-0.075, -0.19, 0.075), (-0.075, -0.19, -0.075))):   # four barn-door flaps
        ax, ay, az = a; bx, by, bz = b; ox, oz = (ax + bx) * 0.45, (az + bz) * 0.45
        for off in (0.0, 0.004): LT.poly("blackmetal", [(ax, ay - off, az), (bx, by - off, bz), (bx + ox, by - 0.085 - off, bz + oz), (ax + ox, ay - 0.085 - off, az + oz)], toward=(0, -1 if off else 1, 0))
    LT.pop(); LT.pop()
for (x0, x1, z0, z1), row in zip(RECESS, (((-2.8, spot), (-2.0, par), (-1.2, blinder), (-0.4, par), (0.4, par), (1.2, blinder), (2.0, par), (2.8, spot)),
                                           ((-2.5, spot), (-1.5, par), (-0.5, par), (0.5, par), (1.5, par), (2.5, spot)))):
    zc, yp = (z0 + z1) / 2, YC + 0.14
    tube(LT, "blackmetal", (x0 + 0.15, yp, zc), (x1 - 0.15, yp, zc), 0.024, 10, caps="tb")                       # the pipe bar
    for hx in (x0 + 0.6, 0.0, x1 - 0.6): tube(LT, "blackmetal", (hx, yp, zc), (hx, YR, zc), 0.01)
    for x, kind in row: kind(x, yp - 0.03, zc, 18)
def fresnel(x, y, z, tilt):
    """One of the hall's four big stage lights, as the picture from the stage shows them: a round black can with a warm lens and four
    barn doors, tilted in a yoke that hangs by a short stem from a dark band across the ceiling."""
    LT.push(T(x, y, z))
    for sx in (-0.175, 0.175): box(LT, "blackmetal", sx - 0.008, sx + 0.008, -0.02, 0.24, -0.02, 0.02)                    # the yoke's arms
    box(LT, "blackmetal", -0.183, 0.183, 0.224, 0.24, -0.02, 0.02); tube(LT, "blackmetal", (0, 0.24, 0), (0, YH - y, 0), 0.016, 8)   # its top, and the stem to the ceiling
    LT.push(R("X", tilt)); GL.push(T(x, y, z) @ R("X", tilt))
    cyl(LT, "black", (0, -0.17, 0), 0.15, 0.30, 20, caps=""); cyl(LT, "black", (0, 0.13, 0), 0.15, 0.06, 20, r2=0.10, caps="t")          # the can, drawn in at the back
    cyl(LT, "blackmetal", (0, -0.19, 0), 0.158, 0.03, 20, caps=""); cyl(GL, "lens_warm", (0, -0.176, 0), 0.142, 0.004, 20, caps="b")   # front ring and the lit lens
    q = 0.16
    for (a, b) in (((-q, -0.19, -q), (q, -0.19, -q)), ((q, -0.19, q), (-q, -0.19, q)), ((q, -0.19, -q), (q, -0.19, q)), ((-q, -0.19, q), (-q, -0.19, -q))):   # four barn doors
        ax, ay, az = a; bx, by, bz = b; ox, oz = (ax + bx) * 0.4, (az + bz) * 0.4
        for off in (0.0, 0.004): LT.poly("blackmetal", [(ax, ay - off, az), (bx, by - off, bz), (bx + ox, by - 0.15 - off, bz + oz), (ax + ox, ay - 0.15 - off, az + oz)], toward=(0, -1 if off else 1, 0))
    GL.pop(); LT.pop(); LT.pop()
ceil(LT, "puck", YH - 0.004, -HW + 0.07, HW - 0.07, 2.25, 2.75)                                                   # the dark band they hang from
for x in (-2.4, -0.8, 0.8, 2.4): fresnel(x, 2.6, 2.5, 32)
def downlight(x, y, z, watts=1.0):
    cyl(GL, "lamp", (x, y - 0.006, z), 0.052, 0.004, 16, caps="b"); cyl(LT, "white", (x, y - 0.004, z), 0.075, 0.003, 16, caps="b"); LAMPS.append((x, y - 0.03, z, watts))
for z, xs in ((-1.6, (-3.0, -1.0, 1.0, 3.0)), (-3.3, (-2.6, 0.0, 2.6)), (-5.47, (-3.0, 0.0, 3.0))):
    for x in xs: downlight(x, YC if z > -5.2 else 2.9, z)
for x in (-4.05, 4.05):
    for z in (-2.7, -3.9, -4.95): downlight(x, YC, z, 0.7)
for z in (-0.5, 1.1, 3.4, 5.0, 6.6, 8.2, 9.6):
    for x in (-3.9, -1.3, 1.3, 3.9): downlight(x, YH, z)
for (x, z) in ((-0.2, -1.6), (-3.6, -5.47), (1.6, -3.3)): cyl(LT, "white", (x, (YC if z > -5.2 else 2.9) - 0.035, z), 0.105, 0.035, 20, caps="b")    # wireless access points
cyl(LT, "red", (2.2, YC - 0.03, -1.6), 0.05, 0.03, 14, caps="b")                                                                                 # smoke detector
for (x, z) in ((-3.9, -1.55), (3.9, -1.55)): ceil(LT, "grey", YC - 0.003, x - 0.3, x + 0.3, z - 0.07, z + 0.07)
for (x, z) in ((-2.6, 0.3), (2.6, 0.3), (-2.6, 4.2), (2.6, 4.2), (0.0, 7.4)): ceil(LT, "grey", YH - 0.003, x - 0.6, x + 0.6, z - 0.06, z + 0.06)   # the hall's slot diffusers                                    # air grilles

# ---- middle portion ---------------------------------------------------------------------------------------------------------------------
for r in rects_minus(-HW, HW, 0, ZM, [], step=2.575): flr(MF, "carpet", 0.0, *r)
def trolley_screen(x, z):
    """The big screen facing the stage, leaning back on a black steel trolley with castors, on a blue mat."""
    flr(MP, "bluemat", 0.004, x - 0.55, x + 0.55, z - 0.1, z + 0.85)
    for (cx, cz) in ((x - 0.3, z + 0.15), (x + 0.3, z + 0.15), (x - 0.3, z + 0.6), (x + 0.3, z + 0.6)):
        MP.push(T(cx, 0.045, cz) @ R("Z", 90)); cyl(MP, "black", (0, -0.02, 0), 0.045, 0.04, 12); MP.pop(); box(MP, "blackmetal", cx - 0.02, cx + 0.02, 0.09, 0.47, cz - 0.02, cz + 0.02)
    for y in (0.09, 0.45):
        for (a, b) in (((x - 0.32, z + 0.15), (x + 0.32, z + 0.15)), ((x - 0.32, z + 0.6), (x + 0.32, z + 0.6))): box(MP, "blackmetal", a[0], b[0], y, y + 0.04, a[1] - 0.02, a[1] + 0.02)
        for cx in (x - 0.3, x + 0.3): box(MP, "blackmetal", cx - 0.02, cx + 0.02, y, y + 0.04, z + 0.15, z + 0.6)
    MP.push(T(x, 0.50, z + 0.10) @ R("X", 55)); box(MP, "black", -0.73, 0.73, 0, 0.84, -0.03, 0.03, mats={"n": "screen"})        # the screen: its face looks up towards the stage
    for sx in (-0.3, 0.0, 0.3): box(MP, "blackmetal", sx - 0.025, sx + 0.025, 0.08, 0.6, 0.03, 0.07, skip="n")
    box(MP, "blackmetal", -0.25, 0.25, 0.1, 0.36, 0.07, 0.11, skip="n"); MP.pop()
trolley_screen(1.95, 0.16)
soft_prism(MP, "black", [(0.06, 0.012), (0.61, 0.012), (0.61, 0.5), (0.06, 0.5)], -2.92, -2.37, (0.03, 0.02), {1: "grille"}, frame=True)                               # the box speaker on the carpet by the side door
wall_s(MP, "socket", 0.002, -0.95, -0.80, 0.25, 0.34); wall_s(MP, "socket", 0.002, 2.6, 2.75, 0.25, 0.34)        # sockets on the stage front

# ---- the hall round the middle portion and, plain for now, the seating behind it ----------------------------------------------------------------
for k in range(1, 8):                                                                                           # seven steps of 1 m, 125 mm each (plan)
    z0 = ZM + k - 1; y = 0.125 * k
    for r in rects_minus(-HW, HW, z0, z0 + 1, [], step=5.15): flr(HA, "carpet", y, *r)
    wall_n(HA, "carpet", z0, -HW, HW, y - 0.125, y)
for r in rects_minus(-HW, HW, ZM + 7, ZREAR, [], step=5.15): flr(HA, "carpet", 1.0, *r)
wall_n(HA, "carpet", ZM + 7, -HW, HW, 0.875, 1.0)
for r in rects_minus(-HW, HW, ZP, ZREAR, [], step=2.9): ceil(HA, "perf", YH, *r)
wall_n(HA, "fab_dark", ZREAR, -HW, HW, 0, 1.0)
REAR_DOORS = ((-4.12, -2.62), (2.62, 4.12))          # the two doorways in the rear corners, from the top step to the ceiling; the lobby's stairs come up to them
for x0, x1 in ((-HW, -4.12), (-2.62, 2.62), (4.12, HW)): wall_n(HA, "fab_dark", ZREAR, x0, x1, 1.0, YH)
for x0, x1 in REAR_DOORS:                             # each doorway's depth through the wall: threshold, jambs and head
    flr(HA, "carpet", 1.0, x0, x1, ZREAR, ZREAR + 0.3); ceil(HA, "fab_dark", YH, x0, x1, ZREAR, ZREAR + 0.3); wall_e(HA, "fab_dark", x0, ZREAR, ZREAR + 0.3, 1.0, YH); wall_w(HA, "fab_dark", x1, ZREAR, ZREAR + 0.3, 1.0, YH)
DADO_Z = 1.86                                                                                                   # the carpet-clad low wall starts at the side door's frame
for side in (-1, 1):
    x = side * HW
    edge = lambda j, y: min(ZREAR, 2.75 + 0.95 * j + (0.5 if j % 2 else -0.5) * (y / YH - 0.5))               # where band j starts, at height y: the joins lean one way then the other
    HA.poly("fab_dark", [(x, 0, 0), (x, 0, edge(0, 0)), (x, YH, edge(0, YH)), (x, YH, 0)], toward=(0, 1, 1))   # plain dark fabric round the side door
    for j in range(8):                                                                                       # then leaning bands of blue, light grey and charcoal fabric
        HA.poly(("fab_blue", "fab_light", "fab_dark")[j % 3], [(x, 0, edge(j, 0)), (x, 0, edge(j + 1, 0)), (x, YH, edge(j + 1, YH)), (x, YH, edge(j, YH))], toward=(0, 1, 5))
    xin = x - side * 0.06                                                                                        # low wall: 1.15 m high, its top rising with the steps
    top = lambda z: 1.15 + max(0.0, min(z - ZM, 7.0)) * 0.125
    prof = [(DADO_Z, 0.0)] + [(DADO_Z + 0.34 * (1 - math.cos(a)), 0.81 + 0.34 * math.sin(a)) for a in np.linspace(0, math.pi / 2, 7)] + [(z, top(z)) for z in (ZM, ZM + 7, ZREAR)] + [(ZREAR, 0.0)]
    for (za, ya), (zb, yb) in zip(prof[1:-1], prof[2:-1]):
        HA.poly("lowwall", [(xin, 0, za), (xin, 0, zb), (xin, yb, zb), (xin, ya, za)], toward=(0, 0.5, za)); HA.poly("steel", [(xin, ya, za), (xin, yb, zb), (x, yb, zb), (x, ya, za)], toward=(xin, 9, za))
    HA.poly("lowwall", [(xin, 0, DADO_Z), (x, 0, DADO_Z), (x, 0.81, DADO_Z), (xin, 0.81, DADO_Z)], toward=(xin, 0.4, 0))
    (wall_e if side < 0 else wall_w)(HA, "white", xin - side * 0.004, DADO_Z + 0.22, DADO_Z + 0.31, 0.92, 1.06)   # switch plate on it
    for k in range(1, 8):                                                                                      # a small light in the low wall at each aisle step
        (wall_e if side < 0 else wall_w)(GL, "lamp", xin - side * 0.004, ZM + k - 1 + 0.10, ZM + k - 1 + 0.22, 0.125 * k + 0.2, 0.125 * k + 0.25)
    if side < 0: box(MP, "door", x, x + 0.02, 0, 2.1, 0.82, 1.82, skip="w", mats={"n": "walnut", "s": "walnut", "t": "walnut"})
    else: box(MP, "door", x - 0.02, x, 0, 2.1, 0.82, 1.82, skip="e", mats={"n": "walnut", "s": "walnut", "t": "walnut"})
    (wall_e if side < 0 else wall_w)(GL, "exit", x - side * 0.012, 1.14, 1.46, 2.2, 2.36)

# ---- seats ------------------------------------------------------------------------------------------------------------------------------
# Tip-up theatre seats, drawn from the close-up pictures: a padded back in a charcoal plastic shell, the cushion folded up in front of
# it (its plastic underside is what faces the stage), wooden armrests on black steel standards, and a fabric shield on each row's
# ends. Blue and dark grey alternate. The plan gives 115 seats on steps 1 m apart; the seating scan shows rows about 8.4 m long,
# and its armrests stand 0.56 m apart.
PITCH = 0.56
def seat_row(y, z, count, r):
    x0 = -PITCH * count / 2
    blue = lambda i: (count - 1 - i + r) % 2 == 1          # charcoal and navy alternate like a chessboard; the front row's house-right end seat is charcoal
    for i in range(count):
        SE.push(T(x0 + PITCH * (i + 0.5), y, z)); cloth = "seat_blue" if blue(i) else "seat_grey"
        back = [(0.02, 0.42), (0.11, 0.40), (0.257, 0.950), (0.253, 0.994), (0.217, 1.019), (0.175, 1.008), (0.157, 0.977), (0.077, 0.70)]                # side view: padded front, rounded top
        soft_prism(SE, "shell", back, -0.245, 0.245, (0.04, 0.02), {4: cloth, 5: cloth, 6: cloth, 7: cloth})
        soft_prism(SE, "shell", [(-0.10, 0.40), (0.01, 0.385), (0.105, 0.815), (0.085, 0.845), (0.02, 0.855), (-0.012, 0.83)], -0.23, 0.23, (0.04, 0.02), {1: cloth, 2: cloth, 3: cloth})   # the cushion, folded up
        rear = lambda t, off: (0.11 + 0.147 * t + 0.966 * off, 0.40 + 0.55 * t - 0.258 * off)                                                            # a point up the back's sloping rear face
        for (xa, xb, t0, t1, off, mat) in ((-0.17, 0.17, 0.28, 0.86, 0.004, "black"), (-0.02, 0.02, 0.74, 0.81, 0.007, "white")):                           # the shell's inset panel and number badge
            (za, ya), (zb, yb) = rear(t0, off), rear(t1, off); SE.poly(mat, [(xb, ya, za), (xa, ya, za), (xa, yb, zb), (xb, yb, zb)], toward=(0, 0.7, 3))
        SE.pop()
    for i in range(count + 1):
        SE.push(T(x0 + PITCH * i, y, z)); end = i in (0, count)
        prism(SE, "blackmetal", [(0.0, 0.0), (0.10, 0.0), (0.15, 0.60), (-0.08, 0.60)], -0.016, 0.016); box(SE, "blackmetal", -0.035, 0.035, 0, 0.012, -0.10, 0.20, skip="b")       # standard and foot
        soft_prism(SE, "armwood", [(-0.17, 0.612), (-0.155, 0.602), (0.17, 0.602), (0.17, 0.642), (-0.155, 0.642), (-0.17, 0.632)], -0.036, 0.036, (0.01, 0.007))   # armrest
        if end:
            cloth = "seat_blue" if blue(0 if i == 0 else count - 1) else "seat_grey"; sx = -0.03 if i == 0 else 0.03
            prism(SE, cloth, [(-0.15, 0.60), (0.17, 0.60), (0.12, 0.07), (-0.02, 0.07)], sx - 0.012, sx + 0.012)
        SE.pop()
# Counted on the picture from the stage and on the seating capture's armrests: nine rows, twelve seats in each of the first seven
# and nine in the last two, whose ends give way to the landings inside the two rear doors. 102 seats.
seat_row(0.0, 1.72, 12, 0)
for r, count in enumerate((12, 12, 12, 12, 12, 12, 9, 9), start=1): seat_row(0.125 * r, ZM + (r - 1) + 0.52, count, r)
# the rear wall, as the pictures from the stage show it: two full-height oak door blocks and the lit window of the control room
# The door leaves are a group of their own: a venue that joins the hall to the lobby outside leaves them out, and the doorways stand open.
RD = Group("rear-doors", 256)
for x0, x1 in REAR_DOORS:
    x = (x0 + x1) / 2
    wall_n(RD, "door", ZREAR - 0.012, x0, x, 1.0, YH, uvs=[(1, 0.05), (0, 0.05), (0, 1), (1, 1)]); wall_n(RD, "door", ZREAR - 0.012, x, x1, 1.0, YH, uvs=[(0, 0.05), (1, 0.05), (1, 1), (0, 1)])
for x in (-4.62, 4.62): wall_n(GL, "exit", ZREAR - 0.012, x - 0.16, x + 0.16, 2.55, 2.71)
wall_n(GL, "window", ZREAR - 0.012, -0.675, 0.675, 2.08, 2.77);          # the team's own picture through the control room window
box(HA, "fab_dark", -0.73, 0.73, 2.07, 2.78, ZREAR - 0.06, ZREAR - 0.011, skip="sn")

# small things on the ceilings that the pictures of the stage show: red fire detectors, round white ceiling speakers, air grilles
def disc(mat, x, y, z, r): cyl(GL, mat, (x, y - 0.014, z), r, 0.014, 18, caps="b")
for sx in (-1, 1):
    disc("det_red", sx * 3.9, YC, -2.4, 0.055); disc("ceil_white", sx * 3.9, YC, -3.3, 0.11); ceil(GL, "vent", YC - 0.005, sx * 3.9 - 0.15, sx * 3.9 + 0.15, -4.35, -4.1)
    disc("ceil_white", sx * 1.6, YC, -3.3, 0.11); disc("det_red", sx * 1.6, YH, 6.0, 0.055)
disc("det_red", 0, YC, -3.3, 0.055); disc("ceil_white", 0, YH, 3.6, 0.11); disc("ceil_white", 0, YH, 8.4, 0.11)
# air grilles in the hall ceiling, where the picture from the stage shows them
for x in (-3.4, 3.4):
    for z in (4.5, 7.5): ceil(GL, "vent", YH - 0.005, x - 0.4, x + 0.4, z - 0.1, z + 0.1)

# ---- into Blender ---------------------------------------------------------------------------------------------------------------------------
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene
def material(name):
    spec = MATS[name]; m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; bsdf = nt.nodes["Principled BSDF"]; bsdf.inputs["Roughness"].default_value = 1.0
    for key in ("Specular IOR Level", "Metallic"):
        if key in bsdf.inputs: bsdf.inputs[key].default_value = 0.0
    if "tex" in spec:
        uv = nt.nodes.new("ShaderNodeUVMap"); uv.uv_map = "UVMap"; tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = bpy.data.images.load(os.path.join(TEX, spec["tex"])); nt.links.new(uv.outputs["UV"], tex.inputs["Vector"])
        if spec.get("gain"):
            mix = nt.nodes.new("ShaderNodeVectorMath"); mix.operation = "SCALE"; mix.inputs["Scale"].default_value = spec["gain"]; nt.links.new(tex.outputs["Color"], mix.inputs[0]); nt.links.new(mix.outputs["Vector"], bsdf.inputs["Base Color"])
        else: nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else: bsdf.inputs["Base Color"].default_value = (*srgb(spec["col"]), 1)
    if spec.get("glow"):
        bsdf.inputs["Emission Color"].default_value = (*srgb(spec.get("col", "#ffffff")), 1); bsdf.inputs["Emission Strength"].default_value = 6.0 if name == "lamp" else 0.6
    bake = nt.nodes.new("ShaderNodeTexImage"); bake.name = "BAKE"; return m
materials = {n: material(n) for n in MATS}; objects = {}
for g in GROUPS.values():
    me = bpy.data.meshes.new(g.name); me.from_pydata(g.v, [], g.f); me.update(); layer = me.uv_layers.new(name="UVMap")
    for poly, uvs in zip(me.polygons, g.uv):
        for li, uv in zip(poly.loop_indices, uvs): layer.data[li].uv = uv
    for n in g.mats: me.materials.append(materials[n])
    me.polygons.foreach_set("material_index", g.mi)
    if g.smooth:                                    # round things: weld the facets and soften edges shallower than 40 degrees
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        for f in bm.faces: f.smooth = True
        for e in bm.edges: e.smooth = len(e.link_faces) == 2 and e.calc_face_angle(0) < math.radians(40)
        bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(g.name, me); scene.collection.objects.link(ob); objects[g.name] = ob
print("AUD built:", {n: len(g.f) for n, g in GROUPS.items()})

def unwrap(ob):
    me = ob.data; me.uv_layers.new(name="bake"); me.uv_layers.active = me.uv_layers["bake"]
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.pack_islands(rotate=True, margin=0.004); bpy.ops.object.mode_set(mode="OBJECT")   # packing only moves what is selected
os.makedirs(OUT, exist_ok=True)
LAST = json.load(open(os.path.join(OUT, "manifest.json"))) if os.path.exists(os.path.join(OUT, "manifest.json")) else {"groups": []}
def reuse_layout(ob, name):
    """Lay the object's light picture out as the last run did (read back from its .bin), since unwrapping afresh does not always
    give the same layout and the light already baked for it would then land on the wrong surfaces. False if its shape has changed."""
    g = next((g for g in LAST["groups"] if g["name"] == name), None); me = ob.data
    if not g or g["vertices"] != len(me.loops) or not os.path.exists(os.path.join(OUT, f"lm-{name}.npy")): return False
    raw = np.fromfile(os.path.join(OUT, name + ".bin"), dtype=np.float32, count=g["vertices"] * 10).reshape(-1, 10)
    uv = me.uv_layers.new(name="bake"); uv.data.foreach_set("uv", np.stack([raw[:, 8], 1 - raw[:, 9]], axis=1).reshape(-1).astype(np.float32)); me.uv_layers.active = uv; return True
# ---- "skin" mode: the scans' own pictures laid onto these clean shapes -------------------------------------------------------------------------
# The scans are real but melted; this model is clean but drawn. Here every surface of the model looks along its own facing direction
# for the scan surface lying on it (within a hand's breadth or two), and takes that scan's picture wherever one is found. Where the scans
# have a hole, the surface keeps its own texture and baked light, toned to the scan's colours so the patch does not stand out. The result
# is one flat picture per group (skin-<group>.jpg), shown as it is. Needs a finished bake of the same shapes in <out dir>, and the
# scans already placed on the venue's grid (blender/scan-fit.py) as the fifth argument.
# Only the big flat surfaces the scans caught well take their pictures: the stage floor, the carpet in front of it and the stage's walls.
# Tried on the seats, speakers, panels and ceilings too, the scans' melted shapes left smears on the clean ones, so those keep the
# model's own look (for the stage's steps and front face, the same wood as its floor, hand the assembler paler plank textures).
SKIN = {"stage-floor": (4096, 0.18, 0.4), "middle-floor": (2048, 0.15, 0.35), "stage-walls": (4096, 0.12, 0.3)}   # picture size; how far in front of the surface to look from, and how far to look
if QUALITY == "skin":
    for f in os.listdir(OUT):
        if f.startswith("skin-"): os.remove(os.path.join(OUT, f))
    before = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=argv[4]); scans = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    scene.render.engine = "CYCLES"; scene.cycles.device = "CPU"; scene.cycles.samples = 1; scene.cycles.use_denoising = False
    bk = scene.render.bake; bk.use_pass_direct = False; bk.use_pass_indirect = False; bk.use_pass_color = True; bk.margin = 6; bk.use_clear = True
    def colour(ob, size, sources=None, reach=None):
        img = bpy.data.images.new("skin", size, size, alpha=True, float_buffer=True)
        for m in ob.data.materials: m.node_tree.nodes["BAKE"].image = img; m.node_tree.nodes.active = m.node_tree.nodes["BAKE"]
        bpy.ops.object.select_all(action="DESELECT"); bk.use_selected_to_active = bool(sources)
        if sources:
            for o in sources: o.select_set(True)
            bk.use_cage = False; bk.cage_extrusion, bk.max_ray_distance = reach
        ob.select_set(True); bpy.context.view_layer.objects.active = ob; bpy.ops.object.bake(type="DIFFUSE")
        px = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(px); bpy.data.images.remove(img); return px.reshape(size, size, 4)
    box = lambda a, r: sum(np.roll(np.roll(a, i, 0), j, 1) for i in range(-r, r + 1) for j in range(-r, r + 1))
    def spread(val, mask, size, cells=128):
        """A slowly changing value known only where `mask` is set, carried smoothly over the whole picture."""
        b = size // cells; v = (val * mask[..., None]).reshape(cells, b, cells, b, 3).sum(axis=(1, 3)); w = mask.reshape(cells, b, cells, b).sum(axis=(1, 3)).astype(np.float32)
        for _ in range(48): v, w = box(v, 1), box(w, 1); top = max(float(w.max()), 1e-9); v, w = v / top, w / top
        return np.kron(v / np.maximum(w[..., None], 1e-9), np.ones((b, b, 1), np.float32))
    for name, ob in objects.items():                                               # every other group keeps its layout, so its baked light still fits
        if name not in SKIN and GROUPS[name].light: reuse_layout(ob, name)
    tone = {}
    for name in SKIN:
        ob = objects[name]
        if not reuse_layout(ob, name): print("AUD skin: no finished bake for", name); continue
        size, lift, reach = SKIN[name]; own = colour(ob, size)[..., :3]
        light = np.load(os.path.join(OUT, f"lm-{name}.npy")).astype(np.float32)[::-1]; f = size // light.shape[0]
        light = np.kron(light, np.ones((f, f, 1), np.float32)) if f > 1 else light[::light.shape[0] // size, ::light.shape[0] // size]
        # Where a hidden model object stood against this surface (the power board, a sign), its baked light is a black patch: in
        # the scan venue that object is not drawn, so those patches take the light around them.
        lum = light.mean(axis=2); lit = (own.sum(axis=2) > 0) & (lum > 0.02); around = spread(light, lit, size); shaded = (own.sum(axis=2) > 0) & (lum < 0.5 * around.mean(axis=2))
        light = np.where(shaded[..., None], around, light)
        out = own * light * 1.37; found = 0.0
        if lift:
            scan = colour(ob, size, scans, (lift, reach)); hit = scan[..., 3] > 0.5
            if name == "stage-walls": hit &= own.mean(axis=2) < 0.12                  # on the walls, the dark fabric only: the scans' melted doors and plates would smear the clean ones
            found = float(hit.sum()) / max(1.0, float((own.sum(axis=2) > 0).sum()))
            ratio = np.log(np.clip(scan[..., :3] / np.maximum(out, 1e-3), 0.2, 5.0)); tone[name] = np.exp(np.median(ratio[hit], axis=0))
            out = out * np.exp(spread(ratio, hit, size))                               # the model's own surface, brought to the scan's tone around each hole
            w = np.clip((box(hit.astype(np.float32), 6) / 169.0 - 0.5) * 2, 0, 1)[..., None]; out = scan[..., :3] * w + out * (1 - w)   # and the two faded into each other at the scan's ragged edge
        enc = np.clip(np.where(out <= 0.0031308, out * 12.92, 1.055 * np.power(np.clip(out, 1e-9, None), 1 / 2.4) - 0.055), 0, 1)
        img = bpy.data.images.new("out", size, size, alpha=False); img.pixels.foreach_set(np.concatenate([enc, np.ones((size, size, 1), np.float32)], axis=2).reshape(-1))
        img.filepath_raw = os.path.join(OUT, f"skin-{name}.jpg"); img.file_format = "JPEG"; img.save(); bpy.data.images.remove(img)
        print(f"AUD skin {name}: the scans cover {found * 100:.0f}% of it", flush=True)
if QUALITY not in ("nobake", "skin"):
    for (x, y, z, w) in LAMPS:                      # each downlight: a wide spot, and a small glow that lights the ceiling round it
        for kind, watts, drop in (("SPOT", 36.0, 0.0), ("POINT", 4.0, 0.2)):
            L = bpy.data.lights.new("lamp", kind); L.energy = watts * w; L.color = (1.0, 0.93, 0.85); L.shadow_soft_size = 0.07
            if kind == "SPOT": L.spot_size = math.radians(150); L.spot_blend = 0.55
            o = bpy.data.objects.new("lamp", L); o.location = (x, -z, y - drop); scene.collection.objects.link(o)
    # The pictures show the ceilings about as bright as the floors: light thrown back up by the polished stage floor and the
    # pale carpet, more than a matt bounce gives. A wide, soft glow rising from each floor stands in for that.
    for (x, y, z, sx, sz, watts) in ((0, YS + 0.05, -3.3, 8.4, 4.4, FILL[0]), (0, 0.05, 0.8, 9.6, 1.6, FILL[1]), (0, 2.1, 6.25, 9.6, 8.0, FILL[2])):   # over the seats it starts above their backs
        L = bpy.data.lights.new("fill", "AREA"); L.shape = "RECTANGLE"; L.size, L.size_y = sx, sz; L.energy = watts; L.color = (1.0, 0.95, 0.9)
        o = bpy.data.objects.new("fill", L); o.location = (x, -z, y); o.rotation_euler = (math.pi, 0, 0); scene.collection.objects.link(o)
    scene.render.engine = "CYCLES"; prefs = bpy.context.preferences.addons["cycles"].preferences; prefs.compute_device_type = "CUDA"; prefs.get_devices()
    for d in prefs.devices: d.use = d.type != "CPU"
    scene.cycles.device = "GPU"; scene.cycles.samples = 40 if QUALITY == "draft" else 64; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 6; scene.cycles.diffuse_bounces = 5
    bk = scene.render.bake; bk.use_pass_direct = True; bk.use_pass_indirect = True; bk.use_pass_color = False; bk.margin = 6; bk.use_clear = True
    for name, ob in objects.items():
        size = GROUPS[name].light
        if not size: continue
        if ONLY and name not in ONLY and reuse_layout(ob, name): continue          # unchanged since the last run: keep its light and its layout
        if QUALITY == "draft": size //= 2
        unwrap(ob); img = bpy.data.images.new("lm-" + name, size, size, alpha=False, float_buffer=True)
        for m in ob.data.materials: m.node_tree.nodes["BAKE"].image = img; m.node_tree.nodes.active = m.node_tree.nodes["BAKE"]
        bpy.ops.object.bake(type="DIFFUSE")
        px = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(px); np.save(os.path.join(OUT, f"lm-{name}.npy"), px.reshape(size, size, 4)[::-1, :, :3].astype(np.float16))
        print("AUD baked", name, size, flush=True)

# ---- hand the surfaces over (pipeline/assemble-lit.mjs makes the .glb) -------------------------------------------------------------------------------
manifest = {"groups": [], "materials": {n: {"texture": s.get("tex"), "color": [round(c * s.get("gain", 1.0), 5) for c in (srgb(s["col"]) if "col" in s else (1, 1, 1))], "glow": bool(s.get("glow"))} for n, s in MATS.items()}}
for name, ob in objects.items():
    me = ob.data; me.calc_loop_triangles(); n = len(me.loops)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    vi = np.empty(n, np.int32); me.loops.foreach_get("vertex_index", vi); nor = np.empty(n * 3, np.float32); me.corner_normals.foreach_get("vector", nor); nor = nor.reshape(-1, 3)
    uv0 = np.empty(n * 2, np.float32); me.uv_layers["UVMap"].data.foreach_get("uv", uv0); uv0 = uv0.reshape(-1, 2); lit = "bake" in me.uv_layers
    uv1 = np.zeros((n, 2), np.float32)
    if lit: t = np.empty(n * 2, np.float32); me.uv_layers["bake"].data.foreach_get("uv", t); uv1 = t.reshape(-1, 2)
    pos = co[vi]; pos = np.stack([pos[:, 0], pos[:, 2], -pos[:, 1]], axis=1); nor = np.stack([nor[:, 0], nor[:, 2], -nor[:, 1]], axis=1)
    uv0 = np.stack([uv0[:, 0], 1 - uv0[:, 1]], axis=1); uv1 = np.stack([uv1[:, 0], 1 - uv1[:, 1]], axis=1)
    tri = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get("loops", tri); tri = tri.reshape(-1, 3)
    tm = np.empty(len(me.loop_triangles), np.int32); me.loop_triangles.foreach_get("material_index", tm)
    blob = np.concatenate([pos, nor, uv0, uv1], axis=1).astype(np.float32); prims = []; idx = []
    for k, mat in enumerate(me.materials):
        sel = tri[tm == k].reshape(-1)
        if len(sel): prims.append({"material": mat.name, "start": sum(len(i) for i in idx), "count": int(len(sel))}); idx.append(sel.astype(np.uint32))
    with open(os.path.join(OUT, name + ".bin"), "wb") as f: f.write(blob.tobytes()); f.write(np.concatenate(idx).tobytes())
    manifest["groups"].append({"name": name, "vertices": int(n), "lit": bool(lit and GROUPS[name].light), "prims": prims})
json.dump(manifest, open(os.path.join(OUT, "manifest.json"), "w"), indent=1)
print("AUD done:", sum(g["vertices"] for g in manifest["groups"]), "corners in", len(manifest["groups"]), "groups ->", OUT)
