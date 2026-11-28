import unreal, os, traceback
root=os.path.dirname(os.path.abspath(__file__))
out=os.path.join(root,"view_fix_log.txt")
lines=[]
def p(x): lines.append(str(x)); print("[LOBBY VIEW FIX] "+str(x))
try:
    actors=unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
    fixed=0
    for a in actors:
        label=a.get_actor_label()
        if label=="Player Start - Lobby Entrance":
            a.set_actor_rotation(unreal.Rotator(0,0,90),False)
            p("PlayerStart rotation fixed to yaw 90")
            fixed+=1
        elif label=="Elevator soft wash":
            a.set_actor_rotation(unreal.Rotator(0,-40,90),False)
            p("Elevator soft wash aimed down onto elevator")
            fixed+=1
        elif label=="Soft daylight through window":
            a.set_actor_rotation(unreal.Rotator(0,-30,35),False)
            p("Directional daylight rotation fixed")
            fixed+=1
        elif label=="Warm ceiling rect light":
            a.set_actor_rotation(unreal.Rotator(0,-90,0),False)
            p("Ceiling light aimed down")
            fixed+=1
    loc=unreal.Vector(0,-410,165)
    rot=unreal.Rotator(0,-2,90)
    unreal.EditorLevelLibrary.set_level_viewport_camera_info(loc,rot)
    try:
        le=unreal.get_editor_subsystem(unreal.LevelEditorSubsystem)
        le.editor_invalidate_viewports()
    except Exception as e: p("Viewport invalidation note "+repr(e))
    info=unreal.EditorLevelLibrary.get_level_viewport_camera_info()
    p("Readback camera info "+str(info))
    p("Fixed actor rotations: "+str(fixed))
    saved=unreal.EditorLevelLibrary.save_current_level()
    p("Save current level returned "+str(saved))
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True,True)
    p("Saved corrected level")
except Exception as e:
    p("ERROR "+repr(e)); p(traceback.format_exc())
with open(out,"w",encoding="utf-8") as f: f.write("\n".join(lines))
print("SAVED "+out)
