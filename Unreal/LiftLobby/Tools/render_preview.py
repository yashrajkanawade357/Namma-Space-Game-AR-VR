import bpy, os
from mathutils import Vector
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out=os.path.join(root,"Exports")
blend=os.path.join(out,"VIT_LiftLobby_Portable.blend")
bpy.ops.wm.open_mainfile(filepath=blend)
scene=bpy.context.scene
# Neutral, soft architectural visualization lighting.
world=scene.world or bpy.data.worlds.new("Lobby world")
scene.world=world; world.use_nodes=True
bg=world.node_tree.nodes.get("Background")
bg.inputs["Color"].default_value=(0.42,0.45,0.50,1)
bg.inputs["Strength"].default_value=0.28

def area(name,loc,target,power,size,color=(1,1,1)):
    data=bpy.data.lights.new(name,"AREA"); data.energy=power; data.shape="DISK"; data.size=size
    data.color=color
    o=bpy.data.objects.new(name,data); scene.collection.objects.link(o); o.location=loc
    o.rotation_euler=(Vector(target)-o.location).to_track_quat("-Z","Y").to_euler()
    return o

area("Large soft ceiling key",(0,-1,3.15),(1.5,3.4,1.2),650,4.0,(1.0,.95,.88))
area("Lift face fill",(1.8,2.5,2.9),(1.6,4.3,1.5),450,3.0,(.88,.94,1.0))
area("Pillar bounce",(4.5,-1.5,2.8),(3.3,-1.2,1.4),320,2.5,(1.0,.95,.88))
area("Corridor door soft fill",(4.0,2.2,2.8),(4.1,4.3,1.4),260,2.0,(1.0,.91,.80))
# Camera from the lobby entrance, looking toward the lift and corridor door.
cam_data=bpy.data.cameras.new("Lobby entrance camera"); cam_data.lens=32
cam=bpy.data.objects.new("Lobby entrance camera",cam_data); scene.collection.objects.link(cam)
cam.location=(0,-9.4,1.68)
target=Vector((1.55,4.05,1.52))
cam.rotation_euler=(target-cam.location).to_track_quat("-Z","Y").to_euler()
scene.camera=cam
scene.render.engine="BLENDER_EEVEE"
scene.eevee.taa_render_samples=32
scene.render.resolution_x=1440; scene.render.resolution_y=900; scene.render.resolution_percentage=100
scene.render.image_settings.file_format="PNG"
scene.view_settings.view_transform="AgX"
scene.render.filepath=os.path.join(out,"VIT_LiftLobby_Preview.png")
# Set a reasonable viewport view when the .blend is opened.
for screen in bpy.data.screens:
    for area_ui in screen.areas:
        if area_ui.type=="VIEW_3D":
            area_ui.spaces.active.region_3d.view_perspective="CAMERA"
bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=blend)
print("PREVIEW_COMPLETE",scene.render.filepath,os.path.getsize(scene.render.filepath))
