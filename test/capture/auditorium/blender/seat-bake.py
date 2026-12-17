# Blender script: one auditorium chair, made light enough to stand 115 times in the scan venue.
#
#   blender --background --python seat-bake.py -- <Seat7.glb> <out dir> [measure]
#
# The chair as supplied is 178 thousand triangles with fourteen textured materials. Here it is turned to face the stage, sized so
# one chair is one seat of the row (0.56 m from standard to standard), thinned to a few thousand triangles and given one picture
# that holds its colours with soft hall light already in them, which is how the viewer shows a scan venue (unlit).
# Two meshes come out: "seat-body" (the chair with the standard on its +x side) and "seat-end" (the standard on its -x side, used
# once per row), so chairs standing side by side share a standard as real rows do.
import bpy, sys, math
import numpy as np
from mathutils import Matrix, Vector
argv = sys.argv[sys.argv.index("--") + 1:]; SRC, OUT = argv[0], argv[1]; MEASURE = len(argv) > 2 and argv[2] == "measure"
PITCH, SIZE = 0.56, 2048
STANDARD = ("Bolted shoe", "Floor fixing", "Pedestal", "Rolled oak arm", "Tapered aisle upholstery")      # what two neighbours share

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
sc = bpy.context.scene
hi = [o for o in sc.objects if o.type == "MESH"]
for o in sc.objects: o.select_set(o in hi)
bpy.context.view_layer.objects.active = hi[0]
bpy.ops.object.make_single_user(object=True, obdata=True)
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
def box(o):
    p = [o.matrix_world @ Vector(c) for c in o.bound_box]; return [min(v[i] for v in p) for i in range(3)], [max(v[i] for v in p) for i in range(3)]
def centre(o): a, b = box(o); return [(a[i] + b[i]) / 2 for i in range(3)]
# front to the stage: the chair comes facing glTF +z (Blender -y); the audience faces -z
turn = Matrix.Rotation(math.pi, 4, "Z")
for o in hi: o.matrix_world = turn @ o.matrix_world
bpy.context.view_layer.update()
sides = sorted(centre(o)[0] for o in hi if o.name.startswith("Tapered aisle upholstery"))
module = sides[-1] - sides[0]; s = PITCH / module
for o in hi: o.matrix_world = Matrix.Scale(s, 4) @ o.matrix_world
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.context.view_layer.update()
print(f"SEAT standards {module:.3f} m apart as supplied -> scale {s:.3f}")
standard = [o for o in hi if o.name.startswith(STANDARD)]; end = [o for o in standard if centre(o)[0] < 0]
for o in hi:
    a, b = box(o); print(f"SEAT {'end ' if o in end else 'body'} {o.name:32s} x {a[0]:.3f} {b[0]:.3f}  y {a[1]:.3f} {b[1]:.3f}  z {a[2]:.3f} {b[2]:.3f}  {sum(len(p.vertices) - 2 for p in o.data.polygons)} tris")
lo_all, hi_all = [min(box(o)[0][i] for o in hi) for i in range(3)], [max(box(o)[1][i] for o in hi) for i in range(3)]
print("SEAT whole chair (Blender x, y = -venue z, z = up):", [round(v, 3) for v in lo_all], [round(v, 3) for v in hi_all])
if MEASURE: sys.exit(0)

# ---- the armrests: the supplied oak is pale and bakes to a bright yellow; the hall's are a mid brown wood. Its grain is kept, its colour moved. ----
WOOD = (0.26, 0.125, 0.052)          # linear; about #8a6340 before light
def srgb2lin(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
for m in {s.material for o in hi if o.name.startswith("Rolled oak arm") for s in o.material_slots if s.material}:
    nt = m.node_tree; bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"); link = bsdf.inputs["Base Color"].links[0]; src = link.from_socket; im = link.from_node.image
    px = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(px); mean = px.reshape(-1, 4)[:, :3].mean(axis=0)          # Blender hands these over linear already
    mix = nt.nodes.new("ShaderNodeMixRGB"); mix.blend_type = "MULTIPLY"; mix.inputs[0].default_value = 1.0; mix.inputs[2].default_value = (*[WOOD[i] / max(mean[i], 1e-3) for i in range(3)], 1)
    nt.links.new(src, mix.inputs[1]); nt.links.new(mix.outputs[0], bsdf.inputs["Base Color"])
    print(f"SEAT wood {m.name}: mean {np.round(mean, 3)} -> {WOOD}")

# ---- the light copies --------------------------------------------------------------------------------------------------------------
img = bpy.data.images.new("seat-atlas", SIZE, SIZE, alpha=False, float_buffer=True)      # light kept unclipped; tools/atlas2jpg.py tones it afterwards
def atlas_material(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree.nodes.new("ShaderNodeTexImage"); n.image = img; m.node_tree.nodes.active = n; n.select = True; return m
def light_copy(group, name, tris):
    total = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in group)
    bpy.ops.object.select_all(action="DESELECT")
    for o in group: o.select_set(True)
    bpy.context.view_layer.objects.active = group[0]; bpy.ops.object.duplicate()
    c = bpy.context.selected_objects; bpy.context.view_layer.objects.active = c[0]; bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.remove_doubles(threshold=0.0002); bpy.ops.object.mode_set(mode="OBJECT")
    d = o.modifiers.new("thin", "DECIMATE"); d.ratio = min(1.0, tris / total); d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier="thin")
    while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
    o.data.materials.clear(); o.data.materials.append(atlas_material(name)); o.data.uv_layers.new(name="atlas")
    for p in o.data.polygons: p.use_smooth = True
    return o
body = light_copy([o for o in hi if o not in end], "seat-body", 6000); tail = light_copy(end, "seat-end", 800)
bpy.ops.object.select_all(action="DESELECT"); body.select_set(True); tail.select_set(True); bpy.context.view_layer.objects.active = body; bpy.ops.object.join()
lo = body; lo.name = "seat-lo"
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0, area_weight=0.0, scale_to_bounds=False)
bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=0.004, rotate=True)
bpy.ops.object.mode_set(mode="OBJECT")
print("SEAT light copy", sum(len(p.vertices) - 2 for p in lo.data.polygons), "tris")

# ---- the light of the hall: pale ceiling overhead, downlights, a carpet under it and a chair on either side --------------------------------
world = bpy.data.worlds.new("hall"); sc.world = world; world.use_nodes = True; bg = world.node_tree.nodes["Background"]; bg.inputs[0].default_value = (1.0, 0.96, 0.9, 1); bg.inputs[1].default_value = 0.75
def lamp(name, loc, size, watts, rot=(0, 0, 0)):
    d = bpy.data.lights.new(name, "AREA"); d.shape = "SQUARE"; d.size = size; d.energy = watts; d.color = (1.0, 0.95, 0.86); o = bpy.data.objects.new(name, d); o.location = loc; o.rotation_euler = rot; sc.collection.objects.link(o)
lamp("down", (0.3, 0.4, 2.6), 2.4, 150); lamp("front", (0, 3.2, 1.9), 2.5, 120, (math.radians(-62), 0, 0)); lamp("rear", (0, -2.6, 2.2), 2.5, 90, (math.radians(55), 0, 0))       # a broad, mild downlight: a hard one puts a satin shine on the fabric
bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0)); floor = bpy.context.view_layer.objects.active
fm = bpy.data.materials.new("carpet"); fm.use_nodes = True; fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.2, 0.2, 0.21, 1); fm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1; floor.data.materials.append(fm)
for dx in (-PITCH, PITCH):
    for o in hi:
        if o in standard or abs(centre(o)[0]) > 0.2: continue      # nor their brackets, which reach into this chair's standards and would leave their shape on a row end's outer face          # the neighbours' own bodies only: their standards are this chair's
        c = o.copy(); c.location.x += dx; sc.collection.objects.link(c)

sc.render.engine = "CYCLES"; sc.cycles.device = "CPU"; sc.cycles.samples = 128; sc.render.threads_mode = "AUTO"
sc.render.bake.use_selected_to_active = True; sc.render.bake.cage_extrusion = 0.006; sc.render.bake.max_ray_distance = 0.03; sc.render.bake.margin = 10; sc.render.bake.use_clear = True
sc.render.bake.use_pass_direct = True; sc.render.bake.use_pass_indirect = True; sc.render.bake.use_pass_color = True
bpy.ops.object.select_all(action="DESELECT")
for o in hi: o.select_set(True)
lo.select_set(True); bpy.context.view_layer.objects.active = lo
bpy.ops.object.bake(type="DIFFUSE")
buf = np.empty(SIZE * SIZE * 4, np.float32); img.pixels.foreach_get(buf); np.save(OUT + "/seat-atlas.npy", buf.reshape(SIZE, SIZE, 4)[::-1, :, :3].astype(np.float16))

# ---- out: two meshes, positions and picture coordinates only -----------------------------------------------------------------------------
bpy.ops.object.select_all(action="DESELECT"); lo.select_set(True); bpy.context.view_layer.objects.active = lo
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.mesh.separate(type="MATERIAL"); bpy.ops.object.mode_set(mode="OBJECT")
parts = sorted(bpy.context.selected_objects, key=lambda o: -len(o.data.polygons)); parts[0].name, parts[1].name = "seat-body", "seat-end"
for o in parts: print("SEAT out", o.name, len(o.data.polygons), "tris")
bpy.ops.export_scene.gltf(filepath=OUT + "/seat-mesh.glb", export_format="GLB", use_selection=True, export_normals=False, export_materials="PLACEHOLDER", export_apply=True, export_yup=True)
print("SEAT done")
