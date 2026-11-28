import unreal, os, traceback
root=os.path.dirname(os.path.abspath(__file__))
out=os.path.join(root,"position_props_log.txt")
lines=[]
def p(x): lines.append(str(x)); print("[PROP POSITION] "+str(x))
try:
    actors=unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
    for a in actors:
        label=a.get_actor_label()
        l=a.get_actor_location()
        if label.startswith("Lobby dustbin"):
            a.set_actor_location(unreal.Vector(l.x,l.y-70,l.z),False,True)
        elif label.startswith("CCTV "):
            a.set_actor_location(unreal.Vector(-430,l.y,l.z),False,True)
        elif label.startswith("Fire extinguisher"):
            a.set_actor_location(unreal.Vector(-500,-140,l.z),False,True)
        elif label in ["Fire exit sign backing","Fire exit green panel"]:
            a.set_actor_location(unreal.Vector(-570,l.y,l.z),False,True)
    p("Moved dustbin forward of pillar; moved CCTV and extinguisher into right-hand sightline")
    unreal.EditorLevelLibrary.save_current_level()
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True,True)
    p("Saved prop placements")
except Exception as e:
    p("ERROR "+repr(e));p(traceback.format_exc())
with open(out,"w",encoding="utf-8") as f:f.write("\n".join(lines))
print("SAVED "+out)
