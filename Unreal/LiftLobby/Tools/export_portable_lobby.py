import bpy, os, math
from mathutils import Vector

ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX=os.path.join(ROOT,"SourceTextures")
OUT=os.path.join(ROOT,"Exports")
os.makedirs(OUT,exist_ok=True)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for datablocks in (bpy.data.materials,bpy.data.meshes,bpy.data.curves,bpy.data.cameras,bpy.data.lights):
    for block in list(datablocks):
        if block.users==0: datablocks.remove(block)

def image(name, non_color=False):
    im=bpy.data.images.load(os.path.join(TEX,name),check_existing=True)
    if non_color: im.colorspace_settings.name="Non-Color"
    try: im.pack()
    except: pass
    return im

def pbr(name, texname=None, normalname=None, rough=.5, metal=0.0, tint=(1,1,1,1), uvscale=(1,1,1)):
    m=bpy.data.materials.new(name); m.diffuse_color=tint; m.use_nodes=True
    n=m.node_tree.nodes; n.clear(); l=m.node_tree.links
    out=n.new("ShaderNodeOutputMaterial"); bs=n.new("ShaderNodeBsdfPrincipled")
    bs.inputs["Roughness"].default_value=rough; bs.inputs["Metallic"].default_value=metal
    bs.inputs["Base Color"].default_value=tint
    l.new(bs.outputs["BSDF"],out.inputs["Surface"])
    if texname:
        uv=n.new("ShaderNodeTexCoord"); mp=n.new("ShaderNodeMapping")
        mp.inputs["Scale"].default_value=uvscale; l.new(uv.outputs["UV"],mp.inputs["Vector"])
        tx=n.new("ShaderNodeTexImage"); tx.image=image(texname); tx.extension="REPEAT"
        l.new(mp.outputs["Vector"],tx.inputs["Vector"]); l.new(tx.outputs["Color"],bs.inputs["Base Color"])
        if normalname:
            nm=n.new("ShaderNodeTexImage"); nm.image=image(normalname,True); nm.extension="REPEAT"
            l.new(mp.outputs["Vector"],nm.inputs["Vector"])
            nn=n.new("ShaderNodeNormalMap"); l.new(nm.outputs["Color"],nn.inputs["Color"])
            l.new(nn.outputs["Normal"],bs.inputs["Normal"])
    return m

M={}
M["plaster"]=pbr("M_WallPlaster","T_WallPlaster.png","T_WallPlaster_N.png",.88,0,(.88,.86,.81,1),(2,2,1))
M["cream"]=pbr("M_CreamMarble","T_CreamMarble.png","T_CreamMarble_N.png",.29,.03,(.76,.68,.56,1),(2,2,1))
M["brown"]=pbr("M_BrownStone","T_BrownStone.png","T_BrownStone_N.png",.34,.02,(.46,.34,.24,1),(2,2,1))
M["floor"]=pbr("M_PorcelainFloor","T_FloorTile.png","T_FloorTile_N.png",.25,.04,(.82,.78,.70,1),(1,1,1))
M["granite"]=pbr("M_BlackGranite","T_BlackGranite.png","T_BlackGranite_N.png",.22,.12,(.1,.1,.1,1),(2,2,1))
M["steel"]=pbr("M_BrushedStainless","T_BrushedSteel.png","T_BrushedSteel_N.png",.25,.88,(.66,.69,.71,1),(1,2,1))
M["wood"]=pbr("M_WalnutDoor","T_WalnutWood.png","T_WalnutWood_N.png",.4,0,(.34,.16,.08,1),(1,2,1))
M["ceiling"]=pbr("M_Ceiling","T_Ceiling.png","T_Ceiling_N.png",.92,0,(.9,.89,.85,1),(2,2,1))
M["dark"]=pbr("M_DarkMetal",None,None,.26,.55,(.025,.03,.035,1))
M["glass"]=pbr("M_WindowGlass",None,None,.2,.18,(.035,.055,.065,1))
M["grout"]=pbr("M_TileGrout",None,None,.92,0,(.27,.255,.23,1))
M["white"]=pbr("M_OffWhitePlastic",None,None,.48,0,(.82,.82,.78,1))
M["red"]=pbr("M_SafetyRedPlastic",None,None,.38,0,(.72,.018,.012,1))
M["green"]=pbr("M_ExitGreen",None,None,.4,0,(.015,.34,.12,1))
M["amber"]=pbr("M_AmberEmissive",None,None,.3,0,(1,.09,.008,1))
bs=M["amber"].node_tree.nodes.get("Principled BSDF")
bs.inputs["Emission Color"].default_value=(1,.08,.004,1); bs.inputs["Emission Strength"].default_value=3.0
M["led"]=pbr("M_WarmLED",None,None,.35,0,(1,.78,.54,1))
bs=M["led"].node_tree.nodes.get("Principled BSDF")
bs.inputs["Emission Color"].default_value=(1,.78,.54,1); bs.inputs["Emission Strength"].default_value=2.4

def cube(name, xyz_cm, size_cm, material, bevel_cm=0.0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=tuple(v/100 for v in xyz_cm))
    o=bpy.context.object; o.name=name; o.dimensions=tuple(v/100 for v in size_cm)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(M[material])
    if bevel_cm:
        b=o.modifiers.new("Small architectural edge bevel","BEVEL"); b.width=bevel_cm/100; b.segments=2
        o.modifiers.new("Weighted corner normals","WEIGHTED_NORMAL")
    bpy.context.view_layer.objects.active=o
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.uv.cube_project(cube_size=1.0)
    bpy.ops.object.mode_set(mode="OBJECT")
    return o

def cylinder(name, xyz_cm, radius_cm, depth_cm, material, vertices=48, bevel_cm=0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices,radius=radius_cm/100,depth=depth_cm/100,location=tuple(v/100 for v in xyz_cm))
    o=bpy.context.object; o.name=name; o.data.materials.append(M[material])
    for p in o.data.polygons:
        if len(p.vertices)==4: p.use_smooth=True
    if bevel_cm:
        b=o.modifiers.new("Soft prop edges","BEVEL"); b.width=bevel_cm/100; b.segments=3
        o.modifiers.new("Weighted normals","WEIGHTED_NORMAL")
    return o

def sphere(name, xyz_cm, scale_cm, material, segments=32, rings=20):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings,radius=1,location=tuple(v/100 for v in xyz_cm))
    o=bpy.context.object; o.name=name; o.scale=tuple(v/100 for v in scale_cm)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(M[material])
    for p in o.data.polygons:p.use_smooth=True
    return o

# Continuous floor with a 60 cm porcelain tile UV module.
cube("Lobby floor substrate",(0,0,-10),(1200,1000,20),"floor")
mesh=bpy.data.meshes.new("Tiled floor surface mesh")
mesh.from_pydata([(-6,-5,.001),(6,-5,.001),(6,5,.001),(-6,5,.001)],[],[(0,1,2,3)])
mesh.update(); uv=mesh.uv_layers.new(name="UVMap"); coords=[(0,0),(20,0),(20,16),(0,16)]
for poly in mesh.polygons:
    for li in poly.loop_indices: uv.data[li].uv=coords[mesh.loops[li].vertex_index]
floor=bpy.data.objects.new("Lobby porcelain tile surface - 60cm module",mesh)
bpy.context.collection.objects.link(floor); floor.data.materials.append(M["floor"])
for i in range(1,20):
    cube("Floor grout vertical %02d"%i,(-600+i*60,0,.25),(.8,1000,.5),"grout")
for i in range(1,16):
    cube("Floor grout horizontal %02d"%i,(0,-500+i*60,.25),(1200,.8,.5),"grout")

# Side walls and dado cladding.
for x,side in [(-585,"Left"),(585,"Right")]:
    cube(side+" lower cream-marble dado",(x,0,57),(30,1000,114),"cream",.4)
    cube(side+" upper painted plaster",(x,0,222),(30,1000,216),"plaster",.5)
    for y in range(-420,501,120):
        cube(side+" dado panel joint",(x+(-16 if x<0 else 16),y,57),(3,1.5,108),"brown")
    cube(side+" dado top trim",(x,0,116),(34,1000,5),"cream",.5)

# Rear wall split around the lift and corridor doorway.
cube("Rear left lower dado",(-300,485,56),(600,30,112),"cream",.4)
cube("Rear left plaster",(-300,485,222),(600,30,216),"plaster",.5)
cube("Rear lift-side nib lower dado",(338.5,485,56),(37,30,112),"cream",.4)
cube("Rear lift-side nib plaster",(338.5,485,222),(37,30,216),"plaster",.5)
cube("Rear right lower dado",(536.5,485,56),(127,30,112),"cream",.4)
cube("Rear right plaster",(536.5,485,222),(127,30,216),"plaster",.5)
cube("Rear corridor doorway header",(415,485,277),(116,30,106),"plaster",.5)
cube("Rear left dado top trim",(-300,466,116),(600,7,5),"brown")
cube("Rear right dado top trim",(536.5,466,116),(127,7,5),"brown")

# Black granite lift portal, brushed-steel doors and trim.
cube("Elevator graphite portal left jamb",(0,450,145),(28,46,290),"granite",1.2)
cube("Elevator graphite portal right jamb",(320,450,145),(28,46,290),"granite",1.2)
cube("Elevator graphite portal header",(160,450,282),(348,46,26),"granite",1.2)
cube("Elevator granite sill",(160,424,8),(320,52,16),"granite",1)
cube("Elevator inner stainless jamb left",(27,423,145),(12,14,250),"steel",.6)
cube("Elevator inner stainless jamb right",(293,423,145),(12,14,250),"steel",.6)
cube("Elevator stainless header trim",(160,423,267),(276,14,10),"steel",.5)
cube("Elevator sliding door left leaf",(91,418,137),(126,9,246),"steel",1.3)
cube("Elevator sliding door right leaf",(229,418,137),(126,9,246),"steel",1.3)
cube("Elevator centre split shadow",(160,412,137),(2.4,2,242),"granite")
cube("Elevator left edge reveal",(27,412,137),(2,2,242),"granite")
cube("Elevator right edge reveal",(293,412,137),(2,2,242),"granite")
cube("Elevator left lower kick plate",(91,411,20),(120,2,24),"granite")
cube("Elevator right lower kick plate",(229,411,20),(120,2,24),"granite")
cube("Lift call station dark inset",(-35,443,155),(22,9,76),"granite",1.2)
cube("Lift call station stainless trim",(-35,440,155),(27,5,84),"steel",1)
cube("Lift floor indicator display",(-35,437,177),(13,3,16),"amber")
for z in [143,126]:
    cube("Lift call button metal rim",(-35,436,z),(13,3,13),"steel",1.8)
    cube("Lift call button centre",(-35,434,z),(7,2,7),"amber" if z==143 else "white",1)
cube("Overdoor floor indicator housing",(160,451,310),(34,7,22),"granite",1)
cube("Overdoor floor indicator stainless reveal",(160,446.5,310),(29,1.2,17),"steel",.4)
cube("Overdoor floor indicator dark glass",(160,445.5,310),(26,.8,14),"dark")
for label,loc,dims in [
    ("top",(160,444.8,315),(6.5,.7,.9)),("upper left",(156.5,444.8,312),(.9,.7,5)),
    ("upper right",(163.5,444.8,312),(.9,.7,5)),("middle",(160,444.8,309),(6.5,.7,.9)),
    ("lower right",(163.5,444.8,306),(.9,.7,5)),("bottom",(160,444.8,303),(6.5,.7,.9))]:
    cube("Overdoor indicator digit 9 "+label,loc,dims,"amber")

# Corridor walnut door and frame.
cube("Door opening dark recess",(415,464,112),(116,12,224),"granite")
cube("Teak door frame left",(357,444,113),(12,28,226),"wood",1)
cube("Teak door frame right",(473,444,113),(12,28,226),"wood",1)
cube("Teak door frame head",(415,444,222),(128,28,14),"wood",1)
cube("Hostel corridor walnut door",(415,430,111),(104,10,210),"wood",1.2)
cube("Door inset upper panel",(415,423,155),(84,2,86),"wood",.7)
cube("Door inset lower panel",(415,423,53),(84,2,90),"wood",.7)
cube("Door handle plate",(452,421,111),(9,3,34),"steel",.7)
cube("Door lever",(457,418,111),(25,4,5),"steel",1.2)

# Structural pillar with brown stone lower cladding.
cube("Lobby structural pillar core",(360,-120,165),(132,132,330),"plaster",.7)
cube("Pillar stone lower cladding",(360,-120,58),(136,136,116),"brown",.7)
cube("Pillar lower edge skirting",(360,-120,8),(140,140,16),"cream",.7)
cube("Pillar stone cap transition",(360,-120,119),(140,140,7),"cream",.7)
cube("Pillar front panel seam",(360,-190,58),(2,2,110),"cream")
cube("Pillar right panel seam",(430,-120,58),(2,2,110),"cream")

# Window and grille on the right-hand wall.
cube("Window dark glazing",(565,180,225),(6,185,136),"glass")
cube("Window frame top",(557,180,299),(15,205,9),"steel",.5)
cube("Window frame bottom",(557,180,151),(15,205,9),"steel",.5)
cube("Window frame front",(557,82,225),(15,9,155),"steel",.5)
cube("Window frame back",(557,278,225),(15,9,155),"steel",.5)
for y in [125,180,235]:
    cube("Window vertical security grille",(548,y,225),(5,4,136),"steel",.5)
cube("Window centre horizontal grille",(548,180,225),(5,190,4),"steel",.5)

# Ceiling and emissive diffuser panels.
cube("Lobby ceiling",(0,0,342),(1200,1000,24),"ceiling")
for x in [-300,0,300]:
    for y in [-180,180]:
        cube("Warm recessed LED diffuser",(x,y,328),(105,28,3),"led",.8)

# CCTV dome, lens and ceiling mount.
cube("CCTV mounting plate",(-470,-350,323),(76,70,8),"ceiling",1)
cylinder("CCTV short mount",(-470,-350,313),6.5,14,"white",32,1)
sphere("CCTV dome housing",(-470,-350,299),(42,42,26),"white")
sphere("CCTV smoked dome lens",(-470,-350,287),(25,25,12),"dark")
sphere("CCTV lens inner glass",(-470,-350,288),(8,8,5),"steel")

# Lobby dustbin and fire extinguisher.
cylinder("Lobby dustbin red body",(120,-285,38),20,76,"red",48,2)
cylinder("Lobby dustbin white swing lid",(120,-285,77),21,9,"white",48,2)
cylinder("Lobby dustbin dark lid aperture",(120,-285,82),11.5,1.5,"dark",48)
cube("Lobby dustbin left handle",(99,-285,52),(4,17,13),"white",1)
cube("Lobby dustbin right handle",(141,-285,52),(4,17,13),"white",1)
cylinder("Fire extinguisher cylinder body",(-510,-110,38),9.5,72,"red",40,1.5)
cylinder("Fire extinguisher neck",(-510,-110,76),6,12,"steel",32,1)
cube("Fire extinguisher valve",(-510,-110,84),(17,10,8),"steel",1)
cube("Fire extinguisher hose",(-498,-110,60),(4,4,40),"dark",1)

# Fire-exit sign, switches and notice board.
cube("Fire exit sign backing",(560,300,260),(8,100,32),"dark",.8)
cube("Fire exit sign green panel",(554,300,260),(2,90,24),"green",.4)
cube("Fire exit arrow shaft",(553,300,260),(1,20,2),"white")
cube("Fire exit arrow head",(553,293,260),(1,6,6),"white")
cube("Switchboard backplate",(565,-220,125),(8,110,72),"white",2)
for y in [-255,-225,-195]:
    cube("Switch rocker",(559,y,130),(5,20,33),"ceiling",1.5)
cube("Notice board frame",(470,465,190),(125,12,90),"wood",1.5)
cube("Notice board surface",(470,456,190),(112,4,76),"plaster",.5)

# Apply modifiers and prepare clean unit scale.
for o in bpy.context.scene.objects:
    if o.type=="MESH":
        bpy.context.view_layer.objects.active=o
        for m in list(o.modifiers):
            try: bpy.ops.object.modifier_apply(modifier=m.name)
            except: pass
scene=bpy.context.scene
scene.unit_settings.system="METRIC"; scene.unit_settings.scale_length=1.0
scene.render.engine="BLENDER_EEVEE"; scene.render.resolution_x=1600; scene.render.resolution_y=900

# Save a working Blender source and export environment meshes only.
bpy.ops.object.select_all(action="DESELECT")
for o in scene.objects:
    if o.type=="MESH": o.select_set(True)
bpy.context.view_layer.objects.active=next(o for o in scene.objects if o.type=="MESH")
glb=os.path.join(OUT,"VIT_LiftLobby_Portable.glb")
fbx=os.path.join(OUT,"VIT_LiftLobby_Portable.fbx")
bpy.ops.export_scene.gltf(filepath=glb,export_format="GLB",use_selection=True,export_apply=True,export_materials="EXPORT",export_image_format="AUTO")
bpy.ops.export_scene.fbx(filepath=fbx,use_selection=True,apply_scale_options="FBX_SCALE_ALL",bake_space_transform=False,path_mode="COPY",embed_textures=True,add_leaf_bones=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT,"VIT_LiftLobby_Portable.blend"))
print("PORTABLE_EXPORT_COMPLETE")
print("GLB",glb,os.path.getsize(glb))
print("FBX",fbx,os.path.getsize(fbx))

