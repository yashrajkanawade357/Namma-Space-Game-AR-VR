import unreal, os, math, traceback

ROOT = os.path.dirname(os.path.abspath(__file__))
TEX_DIR = os.path.join(ROOT, "SourceTextures")
LOG_PATH = os.path.join(ROOT, "build_lobby_log.txt")
LOG = []
def log(s):
    s = str(s); LOG.append(s); print("[VIT LIFT] " + s)
def save_log():
    with open(LOG_PATH, "w", encoding="utf-8") as f: f.write("\n".join(LOG))

def ensure_folder(path):
    if not unreal.EditorAssetLibrary.does_directory_exist(path):
        unreal.EditorAssetLibrary.make_directory(path)

def import_texture(file_path, dest="/Game/LiftLobby/Textures"):
    name = os.path.splitext(os.path.basename(file_path))[0]
    task = unreal.AssetImportTask()
    task.set_editor_property("filename", file_path)
    task.set_editor_property("destination_path", dest)
    task.set_editor_property("automated", True)
    task.set_editor_property("save", True)
    task.set_editor_property("replace_existing", True)
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([task])
    asset = unreal.EditorAssetLibrary.load_asset(dest + "/" + name)
    if not asset:
        raise RuntimeError("Texture import failed: " + file_path)
    if name.endswith("_N"):
        try:
            asset.set_editor_property("srgb", False)
            asset.set_editor_property("compression_settings", unreal.TextureCompressionSettings.TC_NORMALMAP)
            unreal.EditorAssetLibrary.save_asset(dest + "/" + name)
        except Exception as e: log("Normal texture settings warning " + name + ": " + str(e))
    return asset

def make_material(name, color_tex, normal_tex, roughness, metallic=0.0, tiling=(1.0,1.0)):
    folder="/Game/LiftLobby/Materials"
    path=folder+"/"+name
    mat=unreal.EditorAssetLibrary.load_asset(path)
    if not mat:
        mat=unreal.AssetToolsHelpers.get_asset_tools().create_asset(name, folder, unreal.Material, unreal.MaterialFactoryNew())
    if not mat: raise RuntimeError("Could not create material " + name)
    lib=unreal.MaterialEditingLibrary
    lib.delete_all_material_expressions(mat)
    tc=lib.create_material_expression(mat, unreal.MaterialExpressionTextureCoordinate, -600, 0)
    try:
        tc.set_editor_property("u_tiling", float(tiling[0]))
        tc.set_editor_property("v_tiling", float(tiling[1]))
    except Exception: pass
    base=lib.create_material_expression(mat, unreal.MaterialExpressionTextureSampleParameter2D, -300, -100)
    base.set_editor_property("texture", color_tex)
    base.set_editor_property("parameter_name", "BaseColorTexture")
    lib.connect_material_expressions(tc, "", base, "Coordinates")
    lib.connect_material_property(base, "", unreal.MaterialProperty.MP_BASE_COLOR)
    if normal_tex:
        n=lib.create_material_expression(mat, unreal.MaterialExpressionTextureSampleParameter2D, -300, 180)
        n.set_editor_property("texture", normal_tex)
        n.set_editor_property("parameter_name", "NormalTexture")
        try: n.set_editor_property("sampler_type", unreal.MaterialSamplerType.SAMPLERTYPE_NORMAL)
        except Exception: pass
        lib.connect_material_expressions(tc, "", n, "Coordinates")
        lib.connect_material_property(n, "", unreal.MaterialProperty.MP_NORMAL)
    r=lib.create_material_expression(mat, unreal.MaterialExpressionConstant, -40, 320)
    r.set_editor_property("r", float(roughness))
    lib.connect_material_property(r, "", unreal.MaterialProperty.MP_ROUGHNESS)
    m=lib.create_material_expression(mat, unreal.MaterialExpressionConstant, -40, 440)
    m.set_editor_property("r", float(metallic))
    lib.connect_material_property(m, "", unreal.MaterialProperty.MP_METALLIC)
    lib.recompile_material(mat)
    unreal.EditorAssetLibrary.save_asset(path)
    return mat

def make_emissive(name, rgb, strength=2.0):
    folder="/Game/LiftLobby/Materials"; path=folder+"/"+name
    mat=unreal.EditorAssetLibrary.load_asset(path)
    if not mat: mat=unreal.AssetToolsHelpers.get_asset_tools().create_asset(name,folder,unreal.Material,unreal.MaterialFactoryNew())
    lib=unreal.MaterialEditingLibrary; lib.delete_all_material_expressions(mat)
    c=lib.create_material_expression(mat,unreal.MaterialExpressionConstant3Vector,-300,0)
    c.set_editor_property("constant",unreal.LinearColor(rgb[0],rgb[1],rgb[2],1.0))
    scale=lib.create_material_expression(mat,unreal.MaterialExpressionConstant,-100,100)
    scale.set_editor_property("r",float(strength))
    mul=lib.create_material_expression(mat,unreal.MaterialExpressionMultiply,100,0)
    lib.connect_material_expressions(c,"",mul,"A")
    lib.connect_material_expressions(scale,"",mul,"B")
    lib.connect_material_property(mul,"",unreal.MaterialProperty.MP_EMISSIVE_COLOR)
    lib.recompile_material(mat); unreal.EditorAssetLibrary.save_asset(path)
    return mat

def cube_mesh():
    mesh=unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube")
    if not mesh: raise RuntimeError("Engine cube mesh missing")
    return mesh
CUBE=cube_mesh()
def box(name, loc, dims, material, bevel=False):
    actor=unreal.EditorLevelLibrary.spawn_actor_from_class(unreal.StaticMeshActor, unreal.Vector(*loc), unreal.Rotator(0,0,0))
    comp=actor.get_component_by_class(unreal.StaticMeshComponent)
    comp.set_static_mesh(CUBE)
    actor.set_actor_scale3d(unreal.Vector(dims[0]/100.0,dims[1]/100.0,dims[2]/100.0))
    if material: comp.set_material(0,material)
    actor.set_actor_label(name)
    return actor
def light_rect(name, loc, rotation, intensity, width, height, temperature=3500):
    actor=unreal.EditorLevelLibrary.spawn_actor_from_class(unreal.RectLight,unreal.Vector(*loc),unreal.Rotator(*rotation))
    c=actor.get_component_by_class(unreal.RectLightComponent)
    c.set_editor_property("intensity",float(intensity))
    c.set_editor_property("source_width",float(width))
    c.set_editor_property("source_height",float(height))
    try:
        c.set_editor_property("use_temperature",True)
        c.set_editor_property("temperature",float(temperature))
    except Exception: pass
    c.set_editor_property("cast_shadows",True)
    actor.set_actor_label(name)
    return actor

try:
    log("Starting lift lobby build in existing Unreal Editor session.")
    ensure_folder("/Game/LiftLobby"); ensure_folder("/Game/LiftLobby/Textures"); ensure_folder("/Game/LiftLobby/Materials")
    level_sub=unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
    if not level_sub.new_level("/Game/LiftLobby/LVL_LiftLobby"):
        raise RuntimeError("Could not create separate LVL_LiftLobby map")
    log("Created separate map /Game/LiftLobby/LVL_LiftLobby")

    imported={}
    for base in ["T_WallPlaster","T_CreamMarble","T_BrownStone","T_FloorTile","T_BlackGranite","T_BrushedSteel","T_WalnutWood","T_Ceiling"]:
        imported[base]=import_texture(os.path.join(TEX_DIR,base+".png"))
        imported[base+"_N"]=import_texture(os.path.join(TEX_DIR,base+"_N.png"))
        log("Imported "+base+" color + normal maps")

    mats={}
    mats["plaster"]=make_material("M_WallPlaster",imported["T_WallPlaster"],imported["T_WallPlaster_N"],0.88,0.0,(3,2))
    mats["cream"]=make_material("M_CreamMarble",imported["T_CreamMarble"],imported["T_CreamMarble_N"],0.28,0.04,(2,2))
    mats["brown"]=make_material("M_BrownStone",imported["T_BrownStone"],imported["T_BrownStone_N"],0.32,0.03,(2,2))
    mats["floor"]=make_material("M_PorcelainFloor",imported["T_FloorTile"],imported["T_FloorTile_N"],0.24,0.06,(12,10))
    mats["granite"]=make_material("M_BlackGranite",imported["T_BlackGranite"],imported["T_BlackGranite_N"],0.22,0.12,(2,2))
    mats["steel"]=make_material("M_BrushedStainless",imported["T_BrushedSteel"],imported["T_BrushedSteel_N"],0.24,0.92,(1,2))
    mats["wood"]=make_material("M_WalnutDoor",imported["T_WalnutWood"],imported["T_WalnutWood_N"],0.38,0.0,(1,2))
    mats["ceiling"]=make_material("M_Ceiling",imported["T_Ceiling"],imported["T_Ceiling_N"],0.92,0.0,(3,2))
    mats["led"]=make_emissive("M_WarmLED",(1.0,0.78,0.52),3.5)
    mats["indicator"]=make_emissive("M_AmberIndicator",(1.0,0.08,0.008),5.0)
    mats["screen"]=make_emissive("M_DigitalDisplay",(0.08,0.65,0.38),2.2)
    log("Created eight custom PBR materials and emissive light materials.")

    # Main room: 12m wide x 10m deep, human-scale ceiling at 3.3m.
    box("Lobby floor slab",(0,0,-12),(1200,1000,24),mats["floor"])
    # Warm stone wall lower section and plaster upper section.
    # Side walls.
    for sx,side in [(-585,"Left"),(585,"Right")]:
        box(side+" lower marble dado",(sx,0,57),(30,1000,114),mats["cream"])
        box(side+" upper painted wall",(sx,0,222),(30,1000,216),mats["plaster"])
        # fine panel seams in the lower cladding
        for y in range(-420,501,120):
            box(side+" dado panel joint",(sx+(-16 if sx<0 else 16),y,57),(3,1.5,108),mats["brown"])
        box(side+" dado top trim",(sx,0,116),(34,1000,5),mats["cream"])

    # Rear wall is broken around the elevator opening: portal opening x=0..320, z=0..270.
    box("Rear left dado wall",(-300,485,56),(600,30,112),mats["cream"])
    box("Rear left plaster wall",(-300,485,222),(600,30,216),mats["plaster"])
    box("Rear right dado wall",(460,485,56),(280,30,112),mats["cream"])
    box("Rear right plaster wall",(460,485,222),(280,30,216),mats["plaster"])
    box("Rear elevator lintel",(160,485,300),(320,30,60),mats["plaster"])
    box("Rear stone dado top trim",(-300,466,116),(600,7,5),mats["brown"])
    box("Rear stone dado top trim right",(460,466,116),(280,7,5),mats["brown"])

    # Main elevator portal: dark granite surround with stainless double doors.
    box("Elevator graphite portal left jamb",(0,450,145),(28,46,290),mats["granite"])
    box("Elevator graphite portal right jamb",(320,450,145),(28,46,290),mats["granite"])
    box("Elevator graphite portal header",(160,450,282),(348,46,26),mats["granite"])
    box("Elevator granite sill",(160,424,8),(320,52,16),mats["granite"])
    box("Elevator inner brushed jamb left",(27,423,145),(12,14,250),mats["steel"])
    box("Elevator inner brushed jamb right",(293,423,145),(12,14,250),mats["steel"])
    box("Elevator stainless header trim",(160,423,267),(276,14,10),mats["steel"])
    # two leaves with narrow inset seams and lower kick plates
    box("Elevator sliding door left leaf",(91,418,137),(126,9,246),mats["steel"])
    box("Elevator sliding door right leaf",(229,418,137),(126,9,246),mats["steel"])
    box("Elevator centre split shadow",(160,412,137),(2.4,2,242),mats["granite"])
    box("Elevator left edge reveal",(27,412,137),(2,2,242),mats["granite"])
    box("Elevator right edge reveal",(293,412,137),(2,2,242),mats["granite"])
    box("Elevator left lower kick plate",(91,411,20),(120,2,24),mats["granite"])
    box("Elevator right lower kick plate",(229,411,20),(120,2,24),mats["granite"])
    # Call panel on the right wall of the lift surround.
    box("Lift call panel black inset",(365,443,155),(22,9,76),mats["granite"])
    box("Lift floor indicator display",(365,437,177),(13,3,16),mats["indicator"])
    box("Lift call button ring upper",(365,436,143),(13,3,13),mats["steel"])
    box("Lift call button upper",(365,434,143),(7,2,7),mats["screen"])
    box("Lift call button ring lower",(365,436,126),(13,3,13),mats["steel"])
    box("Lift call button lower",(365,434,126),(7,2,7),mats["steel"])

    # A secondary wooden corridor door on the rear-left section.
    box("Door opening dark recess",(-415,464,112),(116,12,224),mats["granite"])
    box("Teak door frame left",(-473,444,113),(12,28,226),mats["wood"])
    box("Teak door frame right",(-357,444,113),(12,28,226),mats["wood"])
    box("Teak door frame head",(-415,444,222),(128,28,14),mats["wood"])
    box("Hostel corridor wooden door",(-415,430,111),(104,10,210),mats["wood"])
    box("Door inset upper panel",(-415,423,155),(84,2,86),mats["wood"])
    box("Door inset lower panel",(-415,423,53),(84,2,90),mats["wood"])
    box("Door handle plate",(-378,421,111),(9,3,34),mats["steel"])
    box("Door lever",(-373,418,111),(25,4,5),mats["steel"])

    # Signature square pillar, matching the reference: painted top, stone-clad base.
    box("Lobby structural pillar core",(-360,-120,165),(132,132,330),mats["plaster"])
    box("Pillar stone lower cladding",(-360,-120,58),(136,136,116),mats["brown"])
    box("Pillar lower edge skirting",(-360,-120,8),(140,140,16),mats["cream"])
    box("Pillar stone cap transition",(-360,-120,119),(140,140,7),mats["cream"])
    # marble panel seams on pillar's visible faces
    box("Pillar front panel seam",(-360,-190,58),(2,2,110),mats["cream"])
    box("Pillar right panel seam",(-290,-120,58),(2,2,110),mats["cream"])

    # Window opening on left wall, with dark glazing, metal frame, and security grille.
    # Left wall is built around a window aperture at y=170, z=225.
    # Add separate window panel as an inset on the wall.
    box("Window dark glass",(-565,180,225),(6,185,136),mats["granite"])
    box("Window frame top",(-557,180,299),(15,205,9),mats["steel"])
    box("Window frame bottom",(-557,180,151),(15,205,9),mats["steel"])
    box("Window frame front",(-557,82,225),(15,9,155),mats["steel"])
    box("Window frame back",(-557,278,225),(15,9,155),mats["steel"])
    for y in [125,180,235]:
        box("Window vertical grille",(-548,y,225),(5,4,136),mats["steel"])
    box("Window centre horizontal grille",(-548,180,225),(5,190,4),mats["steel"])

    # Ceiling shell and warm recessed linear luminaires.
    box("Lobby ceiling",(0,0,342),(1200,1000,24),mats["ceiling"])
    for x in [-300,0,300]:
        for y in [-180,180]:
            box("LED diffuser",(x,y,328),(105,28,3),mats["led"])
            light_rect("Warm ceiling rect light",(x,y,316),(-90,0,0),1450,100,30,3500)
    # soft wall wash for lift and stone
    light_rect("Elevator soft wash",(160,300,280),(-45,0,0),650,260,80,3800)

    # CCTV camera and mounting plate on the ceiling near entrance.
    box("CCTV mounting plate",(430,-260,323),(78,70,10),mats["ceiling"])
    box("CCTV camera body",(430,-260,302),(56,52,34),mats["plaster"])
    # dark lens as compact glossy housing
    box("CCTV smoked lens",(430,-260,283),(30,30,12),mats["granite"])
    box("CCTV lens glass",(430,-276,283),(12,3,12),mats["steel"])

    # Wall switch board and notice board by the pillar.
    box("Switchboard backplate",(-565,-220,125),(8,110,72),mats["ceiling"])
    for y in [-255,-225,-195]:
        box("Switch rocker",(-559,y,130),(5,20,33),mats["plaster"])
    box("Notice board frame",(470,465,190),(125,12,90),mats["wood"])
    box("Notice board surface",(470,456,190),(112,4,76),mats["plaster"])

    # Fire exit sign at right wall and small red fire extinguisher prop.
    box("Fire exit sign backing",(570,300,260),(8,100,32),mats["granite"])
    box("Fire exit green panel",(564,300,260),(3,90,24),mats["screen"])
    box("Fire extinguisher body",(510,-120,45),(36,36,90),mats["indicator"])
    box("Fire extinguisher neck",(510,-120,95),(17,17,16),mats["granite"])

    # Basic dynamic skylight and daylight from the window side.
    try:
        sky=unreal.EditorLevelLibrary.spawn_actor_from_class(unreal.SkyLight,unreal.Vector(0,0,320),unreal.Rotator(0,0,0))
        sc=sky.get_component_by_class(unreal.SkyLightComponent)
        sc.set_editor_property("mobility",unreal.ComponentMobility.MOVABLE)
        sc.set_editor_property("intensity",0.35)
        sky.set_actor_label("Movable skylight fill")
    except Exception as e: log("Skylight note: "+str(e))
    try:
        sun=unreal.EditorLevelLibrary.spawn_actor_from_class(unreal.DirectionalLight,unreal.Vector(-500,-400,500),unreal.Rotator(-35,35,0))
        dc=sun.get_component_by_class(unreal.DirectionalLightComponent)
        dc.set_editor_property("mobility",unreal.ComponentMobility.MOVABLE)
        dc.set_editor_property("intensity",2.0)
        sun.set_actor_label("Soft daylight through window")
    except Exception as e: log("Directional light note: "+str(e))

    # First-person spawn facing the elevator; template's default game mode remains available.
    spawn=unreal.EditorLevelLibrary.spawn_actor_from_class(unreal.PlayerStart,unreal.Vector(0,-360,100),unreal.Rotator(0,90,0))
    spawn.set_actor_label("Player Start - Lobby Entrance")

    # World settings for a clean preview.
    try:
        world=unreal.EditorLevelLibrary.get_editor_world()
        world_settings=world.get_world_settings()
        world_settings.set_editor_property("world_to_meters",100.0)
    except Exception: pass
    try:
        unreal.EditorLevelLibrary.set_level_viewport_camera_info(unreal.Vector(1320,-1500,1050),unreal.Rotator(-25,128,0))
    except Exception: pass

    if not level_sub.save_current_level():
        log("WARNING: Level save_current_level returned false")
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True, True)
    log("Saved map and assets. Lobby actors created.")
    log("Map: /Game/LiftLobby/LVL_LiftLobby")
    log("PBR materials: plaster, cream marble, brown stone, porcelain floor, black granite, brushed steel, walnut, ceiling.")
    save_log()
except Exception as exc:
    log("FATAL BUILD ERROR: " + repr(exc))
    log(traceback.format_exc())
    save_log()
    raise
