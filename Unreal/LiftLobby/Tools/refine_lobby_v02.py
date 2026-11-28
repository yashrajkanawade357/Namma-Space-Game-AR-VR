import unreal, os, traceback
root=os.path.dirname(os.path.abspath(__file__))
out=os.path.join(root,"refine_v02_log.txt")
lines=[]
def p(x): lines.append(str(x)); print("[LOBBY REFINE] "+str(x))
def mat(path):
    m=unreal.EditorAssetLibrary.load_asset(path)
    if not m: raise RuntimeError("Material missing "+path)
    return m
def box(name, loc, dims, material):
    actor=unreal.EditorLevelLibrary.spawn_actor_from_class(unreal.StaticMeshActor,unreal.Vector(*loc),unreal.Rotator(0,0,0))
    comp=actor.get_component_by_class(unreal.StaticMeshComponent)
    comp.set_static_mesh(unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube"))
    actor.set_actor_scale3d(unreal.Vector(dims[0]/100.0,dims[1]/100.0,dims[2]/100.0))
    comp.set_material(0,material)
    actor.set_actor_label(name)
    return actor
try:
    actors=unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
    bylabel={a.get_actor_label():a for a in actors}
    # Relocate door assembly from the camera-right side to camera-left, matching the source photo.
    door_labels=["Door opening dark recess","Teak door frame left","Teak door frame right","Teak door frame head","Hostel corridor wooden door","Door inset upper panel","Door inset lower panel","Door handle plate","Door lever"]
    for label in door_labels:
        a=bylabel.get(label)
        if a:
            l=a.get_actor_location()
            a.set_actor_location(unreal.Vector(l.x+830,l.y,l.z),False,True)
    p("Moved rear wooden door assembly to the left of the elevator")
    # Move the square stone-clad pillar to the left foreground.
    for label in ["Lobby structural pillar core","Pillar stone lower cladding","Pillar lower edge skirting","Pillar stone cap transition","Pillar front panel seam","Pillar right panel seam"]:
        a=bylabel.get(label)
        if a:
            l=a.get_actor_location()
            a.set_actor_location(unreal.Vector(l.x+720,l.y,l.z),False,True)
    p("Moved pillar and its cladding seams to the left foreground")
    # Move window and switchboard to the opposite side wall for the chosen view.
    win_delta={"Window dark glass":1130,"Window frame top":1114,"Window frame bottom":1114,"Window frame front":1114,"Window frame back":1114,"Window vertical grille":1096,"Window centre horizontal grille":1096}
    for label,dx in win_delta.items():
        a=bylabel.get(label)
        if a:
            l=a.get_actor_location()
            a.set_actor_location(unreal.Vector(l.x+dx,l.y,l.z),False,True)
    for label,dx in [("Switchboard backplate",1130),("Switch rocker",1118)]:
        for a in actors:
            if a.get_actor_label()==label:
                l=a.get_actor_location()
                a.set_actor_location(unreal.Vector(l.x+dx,l.y,l.z),False,True)
    p("Moved window and switchboard to opposite corridor wall")
    # Bring dado panel joints onto the inward-facing side of the two side walls.
    for a in actors:
        label=a.get_actor_label()
        if label=="Left dado panel joint":
            l=a.get_actor_location(); a.set_actor_location(unreal.Vector(l.x+32,l.y,l.z),False,True)
        elif label=="Right dado panel joint":
            l=a.get_actor_location(); a.set_actor_location(unreal.Vector(l.x-32,l.y,l.z),False,True)
    p("Placed wall-cladding joints on interior wall faces")

    # Remove the existing solid right rear wall panels and its trim to create a true corridor doorway.
    for label in ["Rear right dado wall","Rear right plaster wall","Rear stone dado top trim right"]:
        a=bylabel.get(label)
        if a:
            a.destroy_actor()
            p("Removed solid rear panel "+label)
    cream=mat("/Game/LiftLobby/Materials/M_CreamMarble.M_CreamMarble")
    plaster=mat("/Game/LiftLobby/Materials/M_WallPlaster.M_WallPlaster")
    brown=mat("/Game/LiftLobby/Materials/M_BrownStone.M_BrownStone")
    # Existing right-hand rear wall spans x=320..600 cm. Cut a 116 cm doorway from x=357..473.
    # Left nib between the lift portal and doorway.
    box("Rear wall door left nib lower dado",(338.5,485,56),(37,30,112),cream)
    box("Rear wall door left nib plaster",(338.5,485,222),(37,30,216),plaster)
    box("Rear wall door right panel lower dado",(536.5,485,56),(127,30,112),cream)
    box("Rear wall door right panel plaster",(536.5,485,222),(127,30,216),plaster)
    box("Rear wall doorway header plaster",(415,485,277),(116,30,106),plaster)
    box("Rear wall door right dado top trim",(536.5,466,116),(127,7,5),brown)
    p("Rebuilt rear wall around a real doorway opening")

    # Neutralise the very amber lighting while preserving warm indoor character.
    for a in actors:
        if a.get_actor_label()=="Warm ceiling rect light":
            c=a.get_component_by_class(unreal.RectLightComponent)
            if c:
                c.set_editor_property("intensity",900.0)
                c.set_editor_property("use_temperature",True)
                c.set_editor_property("temperature",4100.0)
                c.set_editor_property("source_width",110.0)
                c.set_editor_property("source_height",34.0)
        elif a.get_actor_label()=="Elevator soft wash":
            c=a.get_component_by_class(unreal.RectLightComponent)
            if c:
                c.set_editor_property("intensity",450.0)
                c.set_editor_property("use_temperature",True)
                c.set_editor_property("temperature",4300.0)
        elif a.get_actor_label()=="Movable skylight fill":
            c=a.get_component_by_class(unreal.SkyLightComponent)
            if c: c.set_editor_property("intensity",0.55)
        elif a.get_actor_label()=="Soft daylight through window":
            c=a.get_component_by_class(unreal.DirectionalLightComponent)
            if c: c.set_editor_property("intensity",1.25)
    p("Retuned interior lighting to neutral warm-white")
    # Set view at human eye height, facing toward the lift and door.
    loc=unreal.Vector(0,-410,165)
    rot=unreal.Rotator(0,-2,90)
    unreal.EditorLevelLibrary.set_level_viewport_camera_info(loc,rot)
    try: unreal.get_editor_subsystem(unreal.LevelEditorSubsystem).editor_invalidate_viewports()
    except Exception as e: p("Viewport refresh note "+repr(e))
    p("Camera readback "+str(unreal.EditorLevelLibrary.get_level_viewport_camera_info()))
    saved=unreal.EditorLevelLibrary.save_current_level()
    p("save_current_level returned "+str(saved))
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True,True)
    p("V2 layout and lighting saved")
except Exception as e:
    p("ERROR "+repr(e)); p(traceback.format_exc())
with open(out,"w",encoding="utf-8") as f: f.write("\n".join(lines))
print("SAVED "+out)
