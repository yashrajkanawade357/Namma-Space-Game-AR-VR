import unreal, os, traceback
root=os.path.dirname(os.path.abspath(__file__))
out=os.path.join(root,"final_prop_positions_log.txt")
lines=[]
def p(x): lines.append(str(x)); print("[FINAL PROP POSITIONS] "+str(x))
try:
    actors=unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
    for a in actors:
        label=a.get_actor_label()
        l=a.get_actor_location()
        if label.startswith("Lobby dustbin"):
            # Move it away from the foreground pillar and further into the visible floor area.
            a.set_actor_location(unreal.Vector(120,-285,l.z),False,True)
        elif label.startswith("CCTV "):
            # Keep it under the ceiling at the entrance-side wall, with lens facing into lobby.
            dx=-470-l.x
            dy=-350-l.y
            a.set_actor_location(unreal.Vector(l.x+dx,l.y+dy,l.z),False,True)
        elif label=="Fire exit sign backing":
            a.set_actor_location(unreal.Vector(570,300,260),False,True)
        elif label=="Fire exit green panel":
            a.set_actor_location(unreal.Vector(564,300,260),False,True)
        elif label.startswith("Fire extinguisher"):
            a.set_actor_location(unreal.Vector(-510,-110,l.z),False,True)
    p("Separated fire-exit backing/panel; moved dustbin to open floor; moved CCTV toward entrance and extinguisher near side wall")
    unreal.EditorLevelLibrary.save_current_level()
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True,True)
    p("Saved final prop positions")
except Exception as e:
    p("ERROR "+repr(e));p(traceback.format_exc())
with open(out,"w",encoding="utf-8") as f:f.write("\n".join(lines))
print("SAVED "+out)
