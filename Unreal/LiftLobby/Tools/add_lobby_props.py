import unreal, os, traceback
root=os.path.dirname(os.path.abspath(__file__))
out=os.path.join(root,"props_log.txt")
lines=[]
def p(x): lines.append(str(x)); print("[LOBBY PROPS] "+str(x))
def make_material(name,color,roughness=0.5,metallic=0.0):
    folder="/Game/LiftLobby/Materials"; path=folder+"/"+name
    m=unreal.EditorAssetLibrary.load_asset(path)
    if not m:
        m=unreal.AssetToolsHelpers.get_asset_tools().create_asset(name,folder,unreal.Material,unreal.MaterialFactoryNew())
    lib=unreal.MaterialEditingLibrary
    lib.delete_all_material_expressions(m)
    c=lib.create_material_expression(m,unreal.MaterialExpressionConstant3Vector,-300,0)
    c.set_editor_property("constant",unreal.LinearColor(color[0],color[1],color[2],1.0))
    lib.connect_material_property(c,"",unreal.MaterialProperty.MP_BASE_COLOR)
    r=lib.create_material_expression(m,unreal.MaterialExpressionConstant,-50,120)
    r.set_editor_property("r",float(roughness))
    lib.connect_material_property(r,"",unreal.MaterialProperty.MP_ROUGHNESS)
    mm=lib.create_material_expression(m,unreal.MaterialExpressionConstant,-50,240)
    mm.set_editor_property("r",float(metallic))
    lib.connect_material_property(mm,"",unreal.MaterialProperty.MP_METALLIC)
    lib.recompile_material(m)
    unreal.EditorAssetLibrary.save_asset(path)
    return m
def spawn_mesh(name,mesh_path,loc,scale,material):
    actor=unreal.EditorLevelLibrary.spawn_actor_from_class(unreal.StaticMeshActor,unreal.Vector(*loc),unreal.Rotator(0,0,0))
    comp=actor.get_component_by_class(unreal.StaticMeshComponent)
    comp.set_static_mesh(unreal.EditorAssetLibrary.load_asset(mesh_path))
    actor.set_actor_scale3d(unreal.Vector(*scale))
    if material: comp.set_material(0,material)
    actor.set_actor_label(name)
    return actor
def spawn_box(name,loc,dims,material):
    return spawn_mesh(name,"/Engine/BasicShapes/Cube.Cube",loc,(dims[0]/100,dims[1]/100,dims[2]/100),material)
def spawn_cyl(name,loc,scale,material):
    return spawn_mesh(name,"/Engine/BasicShapes/Cylinder.Cylinder",loc,scale,material)
def spawn_sphere(name,loc,scale,material):
    return spawn_mesh(name,"/Engine/BasicShapes/Sphere.Sphere",loc,scale,material)
try:
    actors=unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
    remove_prefixes=["CCTV mounting plate","CCTV camera body","CCTV smoked lens","CCTV lens glass","Fire extinguisher body","Fire extinguisher neck","Lobby dustbin","Fire extinguisher cylinder"]
    for a in actors:
        if any(a.get_actor_label().startswith(q) for q in remove_prefixes):
            a.destroy_actor()
    red=make_material("M_SafetyRedPlastic",(0.72,0.018,0.012),0.38,0.0)
    white=make_material("M_CCTVWhitePolymer",(0.82,0.82,0.78),0.46,0.0)
    black=unreal.EditorAssetLibrary.load_asset("/Game/LiftLobby/Materials/M_BlackGranite.M_BlackGranite")
    steel=unreal.EditorAssetLibrary.load_asset("/Game/LiftLobby/Materials/M_BrushedStainless.M_BrushedStainless")
    ceiling=unreal.EditorAssetLibrary.load_asset("/Game/LiftLobby/Materials/M_Ceiling.M_Ceiling")
    # Red cylindrical lobby dustbin beside the foreground pillar.
    spawn_cyl("Lobby dustbin red body",(260,-205,38),(0.40,0.40,0.76),red)
    spawn_cyl("Lobby dustbin white swing lid",(260,-205,77),(0.42,0.42,0.09),white)
    spawn_cyl("Lobby dustbin dark lid aperture",(260,-205,82),(0.23,0.23,0.015),black)
    # Small side handles.
    spawn_box("Lobby dustbin left handle",(239,-205,52),(4,17,13),white)
    spawn_box("Lobby dustbin right handle",(281,-205,52),(4,17,13),white)
    p("Rebuilt lobby dustbin as a cylindrical red plastic prop")
    # Red extinguisher: cylinder body, neck, valve and black hose.
    spawn_cyl("Fire extinguisher cylinder body",(510,-120,38),(0.19,0.19,0.72),red)
    spawn_cyl("Fire extinguisher neck",(510,-120,76),(0.12,0.12,0.12),steel)
    spawn_box("Fire extinguisher valve",(510,-120,84),(17,10,8),steel)
    spawn_box("Fire extinguisher hose",(522,-120,60),(4,4,40),black)
    p("Rebuilt fire extinguisher prop")
    # Dome CCTV under a small ceiling mounting plate.
    spawn_box("CCTV mounting plate",(430,-260,323),(76,70,8),ceiling)
    spawn_cyl("CCTV short mount",(430,-260,313),(0.13,0.13,0.14),white)
    spawn_sphere("CCTV dome housing",(430,-260,299),(0.42,0.42,0.26),white)
    spawn_sphere("CCTV smoked dome lens",(430,-260,287),(0.25,0.25,0.12),black)
    spawn_sphere("CCTV lens inner glass",(430,-277,288),(0.08,0.08,0.055),steel)
    p("Rebuilt ceiling CCTV with dome housing and lens")
    unreal.EditorLevelLibrary.save_current_level()
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True,True)
    p("Saved architectural props")
except Exception as e:
    p("ERROR "+repr(e)); p(traceback.format_exc())
with open(out,"w",encoding="utf-8") as f: f.write("\n".join(lines))
print("SAVED "+out)
