import bpy, os, struct, json
root=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
outdir=os.path.join(root,"Exports")
glb=os.path.join(outdir,"VIT_LiftLobby_Portable.glb")
fbx=os.path.join(outdir,"VIT_LiftLobby_Portable.fbx")
def glb_summary(path):
    data=open(path,"rb").read()
    magic,version,total=struct.unpack_from("<4sII",data,0)
    jl,jt=struct.unpack_from("<II",data,12)
    obj=json.loads(data[20:20+jl].decode("utf-8").rstrip(" \t\r\n\0"))
    print("GLB_HEADER",magic.decode(),version,total,len(data))
    print("GLB_COUNTS meshes=%d nodes=%d materials=%d images=%d textures=%d"%(len(obj.get("meshes",[])),len(obj.get("nodes",[])),len(obj.get("materials",[])),len(obj.get("images",[])),len(obj.get("textures",[]))))
    print("GLB_IMAGE_MIME",[x.get("mimeType") for x in obj.get("images",[])])
    assert magic==b"glTF" and version==2 and len(obj.get("meshes",[]))>50
    assert len(obj.get("images",[]))>=8 and len(obj.get("materials",[]))>=8
def import_summary(path,kind):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if kind=="GLB": bpy.ops.import_scene.gltf(filepath=path)
    else: bpy.ops.import_scene.fbx(filepath=path, use_image_search=True, use_custom_normals=True)
    meshes=[o for o in bpy.context.scene.objects if o.type=="MESH"]
    mats={m.name for o in meshes for m in o.data.materials if m}
    print(kind+"_IMPORT meshes=%d materials=%d"%(len(meshes),len(mats)))
    assert len(meshes)>50 and len(mats)>=8
glb_summary(glb)
import_summary(glb,"GLB")
import_summary(fbx,"FBX")
print("PORTABLE_EXPORTS_VERIFIED")
