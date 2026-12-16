# Blender script: the parts of the outer area that no scan has, as flat surfaces carrying pictures cut from the scans.
#
#   blender --background --python toilet-corridor.py -- <textures dir> <out.glb> <coffer-shape.json>
#
# (The name is from its first job, the far end of the toilet corridor, modelled from the walkthrough video until that end's
# own scan turned up; the scan is in the build now and that part is gone from here.) What is left: the lobby's two ceilings,
# a plain wall behind the gaps in the Tech room wall, the plain walls that close two corners by the lift wall, the reception's
# curved wall and canopy, and the glass wall with its railing.
# Everything is in the venue's own coordinates (metres, x east, y up, z south).
import bpy, json, math, sys

textures, out, coffer_shape = sys.argv[sys.argv.index("--") + 1:][:3]

parts = {}  # picture file -> (vertices, faces, uvs)
def quad(picture, a, b, c, d, u0=0.0, u1=1.0, v0=0.0, v1=1.0):
    """a, b along the bottom (left to right as you look at it), c, d along the top (right to left)."""
    verts, faces, uvs = parts.setdefault(picture, ([], [], []))
    i = len(verts)
    verts += [a, b, c, d]; faces.append((i, i + 1, i + 2, i + 3)); uvs += [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]

# Lobby ceiling. The video (IMG_2689.MOV 4:53, 6:39-6:46) shows two ceilings: the exposed coffered slab over the reception
# area and towards the glass wall, and a lower, flat white false ceiling with round downlights along the lift wall and the
# Tech room wall, with a plain fascia where the two meet. The coffers are the backdrop ceiling (build.sh); the flat band is here,
# hung under it. It is laid out on the coffer grid: G(r, f, y) is r metres to the right and f metres ahead of the centre of
# one coffer, for someone under it facing along the lift wall towards the glass wall (31 degrees), so the band's edges run
# along beams. Both edges sit on a beam line; the band's depth (about 3 m from each wall) is read from the lift-wall scan's own
# flat ceiling and from the video, not measured.
GRID_O, GRID_T = (1.457, 2.555), math.radians(31)
GF, GR = (math.cos(GRID_T), math.sin(GRID_T)), (math.sin(GRID_T), -math.cos(GRID_T))
COFFER_W, COFFER_D = 1.925, 2.19
SOFFIT_Y, SLAB_Y = 2.72, 3.40                           # false ceiling; underside of the coffered slab's beams
def V(x, z, y): return (x, -z, y)
def G(r, f, y): return (GRID_O[0] + GR[0] * r + GF[0] * f, -(GRID_O[1] + GR[1] * r + GF[1] * f), y)
def soffit(r0, r1, f0, f1):
    quad("soffit.jpg", G(r0, f0, SOFFIT_Y), G(r1, f0, SOFFIT_Y), G(r1, f1, SOFFIT_Y), G(r0, f1, SOFFIT_Y),
         r0 / COFFER_W + 0.5, r1 / COFFER_W + 0.5, f0 / COFFER_D + 0.5, f1 / COFFER_D + 0.5)
EDGE_R, EDGE_F = -1.5 * COFFER_W, -2.5 * COFFER_D        # beam lines: the flat band is everything left of one and behind the other
# Coffered slab, in relief. coffer-shape.json (from coffer-shape.mjs) is how far each point of one scanned coffer rises above
# the underside of its beams, sampled where the photo scan-coffer.jpg was taken. Each repeat is that relief carrying that
# photo, on the grid the photo was cut from, so the recesses have real depth and move against the beams as you walk.
SHAPE = json.load(open(coffer_shape))
NU, NV = SHAPE["across"], SHAPE["down"]
def coffer(i, j):
    verts, faces, uvs = parts.setdefault("scan-coffer.jpg", ([], [], []))
    base = len(verts)
    for l in range(NV):
        for k in range(NU):
            u, vd = k / (NU - 1), l / (NV - 1)
            verts.append(G((i - 0.5 + u) * COFFER_W, (j + 0.5 - vd) * COFFER_D, SLAB_Y + SHAPE["rise"][l][k])); uvs.append((u, 1 - vd))
    for l in range(NV - 1):
        for k in range(NU - 1):
            a = base + l * NU + k; faces.append((a, a + 1, a + 1 + NU, a + NU))
for i in range(-1, 4):            # from the beam line at the edge of the flat band to past the stairs wall
    for j in range(-2, 2):        # from the other beam line to past the glass wall
        coffer(i, j)
soffit(-9.0, EDGE_R, EDGE_F, 2.65)                       # along the lift wall, up to the glass wall
soffit(-9.0, 3.3, -10.2, EDGE_F)                          # along the Tech room wall (bins, extinguisher), across to the west stairs
soffit(-9.5, -2.6, -12.8, -10.2)                         # over the mouth of the toilet corridor
# ... and on to where that corridor's own scanned ceiling begins, which is on a slant across it (build.sh keeps the scanned
# ceiling west of x = -12.5)
verts, faces, uvs = parts.setdefault("soffit.jpg", ([], [], []))
i = len(verts); corners = [(-5.9, -12.8), (-2.6, -12.8), (-2.6, -14.55)]
verts += [G(r, f, SOFFIT_Y) for r, f in corners] + [G(-5.9, -12.8, SOFFIT_Y)]; uvs += [(r / COFFER_W + 0.5, f / COFFER_D + 0.5) for r, f in corners + [corners[0]]]
faces.append((i, i + 1, i + 2, i + 3))
soffit(2.3, 13.5, -10.05, -7.6)                          # along the long corridor
#                        # over the mouth of the toilet corridor
quad("scan-wall.jpg", G(EDGE_R, EDGE_F, SOFFIT_Y), G(EDGE_R, 2.65, SOFFIT_Y), G(EDGE_R, 2.65, SLAB_Y), G(EDGE_R, EDGE_F, SLAB_Y), 0, 2, 0.9, 1)   # fascias
quad("scan-wall.jpg", G(EDGE_R, EDGE_F, SOFFIT_Y), G(3.3, EDGE_F, SOFFIT_Y), G(3.3, EDGE_F, SLAB_Y), G(EDGE_R, EDGE_F, SLAB_Y), 0, 1.2, 0.9, 1)
# Tech room wall (the lobby wall with the bins, the exit sign and the extinguisher). On the plan it is one straight wall; the
# two scans that have it left it as torn sheets half a metre apart. build.sh clears those sheets and sets the exit sign and the
# extinguisher onto the plan's line; this is the wall itself, on that line, from the corner of the toilet corridor (so that
# mouth stays open) to where the long corridor begins. wall-plain.jpg is the scanned wall's tone with the falloff into the
# floor and ceiling corners and a skirting (textures/make-wall.py). Short lengths behind it at each end close the joins.
def wall(r0, r1, f):
    quad("wall-plain.jpg", G(r0, f, 0), G(r1, f, 0), G(r1, f, SOFFIT_Y), G(r0, f, SOFFIT_Y), r0 / 2.0, r1 / 2.0)
wall(-2.9, 3.98, -9.84); wall(3.98, 4.3, -10.05)          # to the frame of the long corridor's first door
# Its west end, the corner at the mouth of the toilet corridor, behind the bins: crumpled sheets in the scan, a plain corner
# here. It steps back 0.2 m behind the bins, turns into the corridor, and meets the scanned corridor wall 0.9 m in.
def side(r0, f0, r1, f1):
    quad("wall-plain.jpg", G(r0, f0, 0), G(r1, f1, 0), G(r1, f1, SOFFIT_Y), G(r0, f0, SOFFIT_Y), 0, math.hypot(r1 - r0, f1 - f0) / 2.0)
side(-2.9, -9.84, -2.9, -10.05); wall(-4.05, -2.9, -10.05); side(-4.05, -10.95, -4.05, -10.05); wall(-4.05, -3.1, -10.95); side(-3.1, -11.6, -3.1, -10.95)

# Lobby, window corner beside the lift wall. On the plan the glass wall ends at a corner column and the bay with the tall window
# stands 0.75 m further in. The lift-wall scan has the window, the boxes and the hose cabinets cleanly, but the plain stretch of
# bay wall beside the window is torn at its edge, and no scan has the corner column: the glass-wall scan stops 2 m short of it.
# So three plain walls here: the bay wall beside the window, the return out to the glass line, and the glass line up to where
# the scanned glass begins (in the building that last stretch is the column and one more bay of glass).
BAY_A, BAY_B, CORNER, GLASS = (0.53, 6.66), (-0.22, 7.82), (1.61, 7.31), (2.62, 5.56)
for a, c in ((BAY_A, BAY_B), (CORNER, BAY_A), (GLASS, CORNER)):
    quad("wall-plain.jpg", V(*a, 0), V(*c, 0), V(*c, SOFFIT_Y), V(*a, SOFFIT_Y), 0, math.dist(a, c) / 2.0)

# Toilets wall, just before the lift recess. The bins scan has this wall up to its evacuation plan; the lift-wall scan has the
# last 0.9 m, up to the recess corner, only as a smear. Most of the smear is cut away (build.sh), and a plain strip of wall stands
# in front of what is left, from the end of the bins scan's wall to the corner, where the lift-wall scan's floor sign is.
quad("wall-plain.jpg", G(-5.97, -8.0, 0), G(-5.97, -8.97, 0), G(-5.97, -8.97, SOFFIT_Y), G(-5.97, -8.0, SOFFIT_Y), 0, 0.97 / 2.0)

# Reception. The curved wall behind the side counter (the projector room's wall on the plan) and the blue canopy over the
# counter. The lobby scan has the wall as a sheet with a torn outline and the canopy with torn edges, so the scan is cleared
# above the counter (build.sh) and both are drawn here from circles fitted to the scan: the wall at 1.46 m about (1.56, -2.29), the canopy at
# 2.34 m about (1.82, -2.47), which is also where the counter's front stands. The canopy carries the blue slats cut from the
# scanned counter; the wall is plain, as it is in the scan, and runs up to the slab. The counter itself stays as scanned.
def arc(picture, c, radius, a0, a1, y0, y1, tile):
    n = max(2, int(abs(a1 - a0) / 5)); run = 0.0
    for k in range(n):
        b0, b1 = math.radians(a0 + (a1 - a0) * k / n), math.radians(a0 + (a1 - a0) * (k + 1) / n)
        p0 = (c[0] + radius * math.cos(b0), c[1] + radius * math.sin(b0)); p1 = (c[0] + radius * math.cos(b1), c[1] + radius * math.sin(b1))
        step = math.dist(p0, p1)
        quad(picture, V(*p0, y0), V(*p1, y0), V(*p1, y1), V(*p0, y1), run / tile, (run + step) / tile); run += step
def ring(picture, c, r0, r1, a0, a1, y):
    n = max(2, int(abs(a1 - a0) / 5))
    for k in range(n):
        b0, b1 = math.radians(a0 + (a1 - a0) * k / n), math.radians(a0 + (a1 - a0) * (k + 1) / n)
        at = lambda r, b: V(c[0] + r * math.cos(b), c[1] + r * math.sin(b), y)
        quad(picture, at(r0, b0), at(r1, b0), at(r1, b1), at(r0, b1), 0.45, 0.55, 0.45, 0.55)
WALL_C, CANOPY_C, CANOPY_R, CANOPY_Y = (1.56, -2.29), (1.82, -2.47), 2.34, 2.45
arc("scan-wall.jpg", WALL_C, 1.46, 25, 211, 0, SLAB_Y, 3.5)                    # the wall, where the scan has it
arc("scan-slats.jpg", CANOPY_C, CANOPY_R, 60, 205, CANOPY_Y, SLAB_Y, 1.24)     # the canopy's face
ring("scan-slats.jpg", CANOPY_C, 1.1, CANOPY_R, 60, 205, CANOPY_Y)             # its underside
for a in (60, 205):                                                            # and its two ends
    b = math.radians(a); p0 = (CANOPY_C[0] + 1.1 * math.cos(b), CANOPY_C[1] + 1.1 * math.sin(b)); p1 = (CANOPY_C[0] + CANOPY_R * math.cos(b), CANOPY_C[1] + CANOPY_R * math.sin(b))
    quad("scan-slats.jpg", V(*p0, CANOPY_Y), V(*p1, CANOPY_Y), V(*p1, SLAB_Y), V(*p0, SLAB_Y), 0, 1.24 / 1.24)

# Glass wall. The scans have it wavy, holed and dark along the top, so build.sh clears it and it is rebuilt here, straight,
# on the building grid: the glass (textures/make-glass.py: the scanned view outside with straight frames drawn over it) from
# the window corner to the east stairs' wall, on a low granite kerb; a plain header above it up to the coffered slab, as in the
# walkthrough video; a short return wall to the stairs' wall; and the railing in front as solid bars (a top rail, five bars
# under it, five posts), which the scan had only as a picture on the glass. Heights are the scan's, less the 0.23 m by which
# that scan stood high here; pane and bar spacing are the scan's, made even.
GLASS_F, GLASS_R0, GLASS_R1 = 2.55, -1.98, 3.22         # the glass line; its window-corner end; the stairs' wall
KERB_H, KERB_D, RAIL_F, RAIL_Y = 0.22, 0.28, 2.55 - 0.15, 1.06
GLASS_L = GLASS_R1 - GLASS_R0
quad("scan-glass.jpg", G(GLASS_R1, GLASS_F, KERB_H), G(GLASS_R0, GLASS_F, KERB_H), G(GLASS_R0, GLASS_F, SOFFIT_Y), G(GLASS_R1, GLASS_F, SOFFIT_Y))
quad("scan-wall.jpg", G(GLASS_R1, GLASS_F, SOFFIT_Y), G(GLASS_R0, GLASS_F, SOFFIT_Y), G(GLASS_R0, GLASS_F, SLAB_Y), G(GLASS_R1, GLASS_F, SLAB_Y), 0, GLASS_L / 3.5, 0.8, 1)
quad("scan-wall.jpg", G(GLASS_R1, GLASS_F - 0.42, 0), G(GLASS_R1, GLASS_F, 0), G(GLASS_R1, GLASS_F, SLAB_Y), G(GLASS_R1, GLASS_F - 0.42, SLAB_Y), 0, 0.42 / 3.5, 0, SLAB_Y / 3.5)
quad("photo-granite-tread.jpg", G(GLASS_R1, GLASS_F - KERB_D, KERB_H), G(GLASS_R0, GLASS_F - KERB_D, KERB_H), G(GLASS_R0, GLASS_F, KERB_H), G(GLASS_R1, GLASS_F, KERB_H), 0, GLASS_L / 1.2, 0, KERB_D / 0.6)
quad("photo-granite-riser.jpg", G(GLASS_R1, GLASS_F - KERB_D, 0), G(GLASS_R0, GLASS_F - KERB_D, 0), G(GLASS_R0, GLASS_F - KERB_D, KERB_H), G(GLASS_R1, GLASS_F - KERB_D, KERB_H), 0, GLASS_L / 1.2, 0, KERB_H / 0.3)
quad("photo-granite-riser.jpg", G(GLASS_R0, GLASS_F, 0), G(GLASS_R0, GLASS_F - KERB_D, 0), G(GLASS_R0, GLASS_F - KERB_D, KERB_H), G(GLASS_R0, GLASS_F, KERB_H), 0, KERB_D / 1.2, 0, KERB_H / 0.3)
def bar(r0, r1, f0, f1, y0, y1):
    """A painted steel bar as a box; rail-paint.jpg holds its four tones side by side (facing the room, top, underside, ends)."""
    def face(a, b, c, d, tone): quad("rail-paint.jpg", a, b, c, d, (tone + 0.5) / 4, (tone + 0.5) / 4, 0.5, 0.5)
    face(G(r1, f0, y0), G(r0, f0, y0), G(r0, f0, y1), G(r1, f0, y1), 0); face(G(r0, f1, y0), G(r1, f1, y0), G(r1, f1, y1), G(r0, f1, y1), 3)
    face(G(r1, f0, y1), G(r0, f0, y1), G(r0, f1, y1), G(r1, f1, y1), 1); face(G(r1, f0, y0), G(r0, f0, y0), G(r0, f1, y0), G(r1, f1, y0), 2)
    face(G(r0, f1, y0), G(r0, f0, y0), G(r0, f0, y1), G(r0, f1, y1), 3); face(G(r1, f0, y0), G(r1, f1, y0), G(r1, f1, y1), G(r1, f0, y1), 3)
bar(GLASS_R0 + 0.02, GLASS_R1, RAIL_F - 0.025, RAIL_F + 0.025, RAIL_Y - 0.05, RAIL_Y)                       # top rail
for y in (0.36, 0.49, 0.62, 0.75, 0.88): bar(GLASS_R0 + 0.02, GLASS_R1, RAIL_F - 0.012, RAIL_F + 0.012, y - 0.012, y + 0.012)
for k in range(5):
    r = GLASS_R0 + 0.04 + k * (GLASS_L - 0.08) / 4; bar(r - 0.02, r + 0.02, RAIL_F - 0.02, RAIL_F + 0.02, KERB_H, RAIL_Y - 0.05)

# Long corridor, the wall on the west stairs' side, from the stairs' pier to its second door. build.sh clears the scan's torn
# copy; here is the wall on the same line (0.08 m back from the pier's face, so the pier reads as the column the plan shows
# there) and its first door, straightened from the scan (textures/make-corridor-door.py), where the scan has it.
PASSAGE_F = -8.06
wall(5.5, 9.9, PASSAGE_F)
quad("scan-corridor-door.jpg", G(7.80, PASSAGE_F - 0.008, 0), G(6.50, PASSAGE_F - 0.008, 0), G(6.50, PASSAGE_F - 0.008, 2.28), G(7.80, PASSAGE_F - 0.008, 2.28))

bpy.ops.wm.read_factory_settings(use_empty=True)
for picture, (verts, faces, uvs) in parts.items():
    name = picture.rsplit(".", 1)[0]
    mesh = bpy.data.meshes.new(name); mesh.from_pydata(verts, [], faces); mesh.update()
    layer = mesh.uv_layers.new(name="UVMap")
    for poly in mesh.polygons:
        for loop in poly.loop_indices: layer.data[loop].uv = uvs[mesh.loops[loop].vertex_index]
    mat = bpy.data.materials.new(name); mat.use_nodes = True; mat.use_backface_culling = False
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage"); tex.image = bpy.data.images.load(f"{textures}/{picture}")
    mat.node_tree.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 1.0; bsdf.inputs["Metallic"].default_value = 0.0
    mesh.materials.append(mat)
    obj = bpy.data.objects.new("toilet-corridor-" + name, mesh); bpy.context.scene.collection.objects.link(obj)
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_image_format="JPEG", export_yup=True, export_apply=True)
print("TOILET_CORRIDOR", len(parts), "pictures,", sum(len(p[1]) for p in parts.values()), "surfaces ->", out)
