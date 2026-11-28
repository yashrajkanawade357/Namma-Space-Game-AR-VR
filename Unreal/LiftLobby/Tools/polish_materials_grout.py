import unreal, os, traceback
root=os.path.dirname(os.path.abspath(__file__))
texdir=os.path.join(root,"SourceTextures")
out=os.path.join(root,"polish_log.txt")
lines=[]
def p(x): lines.append(str(x)); print("[LOBBY POLISH] "+str(x))
def import_replace(file_path):
    name=os.path.splitext(os.path.basename(file_path))[0]
    task=unreal.AssetImportTask()
    task.set_editor_property("filename",file_path)
    task.set_editor_property("destination_path","/Game/LiftLobby/Textures")
    task.set_editor_property("automated",True)
    task.set_editor_property("save",True)
    task.set_editor_property("replace_existing",True)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    a=unreal.EditorAssetLibrary.load_asset("/Game/LiftLobby/Textures/"+name)
    if not a: raise RuntimeError("texture reimport failed "+name)
    return a
def box(name,loc,dims,material):
    actor=unreal.EditorLevelLibrary.spawn_actor_from_class(unreal.StaticMeshActor,unreal.Vector(*loc),unreal.Rotator(0,0,0))
    comp=actor.get_component_by_class(unreal.StaticMeshComponent)
    comp.set_static_mesh(unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube"))
    actor.set_actor_scale3d(unreal.Vector(dims[0]/100.0,dims[1]/100.0,dims[2]/100.0))
    comp.set_material(0,material)
    actor.set_actor_label(name)
    return actor
try:
    # Reimport the hand-balanced color maps; normal maps remain exactly as generated.
    for name in ["T_WallPlaster.png","T_CreamMarble.png","T_BrownStone.png","T_FloorTile.png","T_Ceiling.png"]:
        a=import_replace(os.path.join(texdir,name))
        try: a.set_editor_property("srgb",True)
        except: pass
        unreal.EditorAssetLibrary.save_asset(a.get_path_name())
        p("Reimported "+name)
    # Create a dedicated matte grout material.
    matpath="/Game/LiftLobby/Materials/M_TileGrout"
    grout=unreal.EditorAssetLibrary.load_asset(matpath)
    if not grout:
        grout=unreal.AssetToolsHelpers.get_asset_tools().create_asset("M_TileGrout","/Game/LiftLobby/Materials",unreal.Material,unreal.MaterialFactoryNew())
    lib=unreal.MaterialEditingLibrary
    lib.delete_all_material_expressions(grout)
    color=lib.create_material_expression(grout,unreal.MaterialExpressionConstant3Vector,-300,0)
    color.set_editor_property("constant",unreal.LinearColor(0.27,0.255,0.23,1.0))
    lib.connect_material_property(color,"",unreal.MaterialProperty.MP_BASE_COLOR)
    rough=lib.create_material_expression(grout,unreal.MaterialExpressionConstant,-40,160)
    rough.set_editor_property("r",0.92)
    lib.connect_material_property(rough,"",unreal.MaterialProperty.MP_ROUGHNESS)
    metal=lib.create_material_expression(grout,unreal.MaterialExpressionConstant,-40,280)
    metal.set_editor_property("r",0.0)
    lib.connect_material_property(metal,"",unreal.MaterialProperty.MP_METALLIC)
    lib.recompile_material(grout)
    unreal.EditorAssetLibrary.save_asset(matpath)
    p("Created matte warm-grey tile grout")
    # A 60 cm tile grid over the 12m x 10m floor. Lines sit just above the floor surface.
    actors=unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
    existing=[a for a in actors if a.get_actor_label().startswith("Floor grout ")]
    for a in existing: a.destroy_actor()
    for i in range(1,20):
        x=-600+i*60
        box("Floor grout X %02d"%i,(x,0,0.28),(0.9,1000,0.55),grout)
    for i in range(1,16):
        y=-500+i*60
        box("Floor grout Y %02d"%i,(0,y,0.28),(1200,0.9,0.55),grout)
    p("Added 34 recessed-look floor grout runs at 60 cm spacing")
    # Neutral-warm dynamic lighting, avoiding the strong amber cast.
    actors=unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
    for a in actors:
        label=a.get_actor_label()
        if label=="Warm ceiling rect light":
            c=a.get_component_by_class(unreal.RectLightComponent)
            c.set_editor_property("intensity",620.0)
            c.set_editor_property("use_temperature",True)
            c.set_editor_property("temperature",5000.0)
            c.set_editor_property("source_width",120.0)
            c.set_editor_property("source_height",38.0)
        elif label=="Elevator soft wash":
            c=a.get_component_by_class(unreal.RectLightComponent)
            c.set_editor_property("intensity",330.0)
            c.set_editor_property("use_temperature",True)
            c.set_editor_property("temperature",5000.0)
        elif label=="Movable skylight fill":
            c=a.get_component_by_class(unreal.SkyLightComponent)
            c.set_editor_property("intensity",0.65)
        elif label=="Soft daylight through window":
            c=a.get_component_by_class(unreal.DirectionalLightComponent)
            c.set_editor_property("intensity",0.9)
    p("Retuned movable lights to 5000K neutral-warm illumination")
    unreal.EditorLevelLibrary.save_current_level()
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True,True)
    p("Saved floor, material and lighting polish")
except Exception as e:
    p("ERROR "+repr(e)); p(traceback.format_exc())
with open(out,"w",encoding="utf-8") as f: f.write("\n".join(lines))
print("SAVED "+out)
