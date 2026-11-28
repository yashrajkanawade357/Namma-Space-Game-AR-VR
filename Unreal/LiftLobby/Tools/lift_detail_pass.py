import unreal, os, traceback
root=os.path.dirname(os.path.abspath(__file__))
out=os.path.join(root,"lift_detail_log.txt")
lines=[]
def p(x): lines.append(str(x)); print("[LIFT DETAIL] "+str(x))
def getmat(path):
    a=unreal.EditorAssetLibrary.load_asset(path)
    if not a: raise RuntimeError("missing material "+path)
    return a
def box(name,loc,dims,material):
    actor=unreal.EditorLevelLibrary.spawn_actor_from_class(unreal.StaticMeshActor,unreal.Vector(*loc),unreal.Rotator(0,0,0))
    comp=actor.get_component_by_class(unreal.StaticMeshComponent)
    comp.set_static_mesh(unreal.EditorAssetLibrary.load_asset("/Engine/BasicShapes/Cube.Cube"))
    actor.set_actor_scale3d(unreal.Vector(dims[0]/100.0,dims[1]/100.0,dims[2]/100.0))
    comp.set_material(0,material); actor.set_actor_label(name)
    return actor
try:
    actors=unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors()
    call_labels=["Lift call panel black inset","Lift floor indicator display","Lift call button ring upper","Lift call button upper","Lift call button ring lower","Lift call button lower"]
    for a in actors:
        if a.get_actor_label() in call_labels:
            l=a.get_actor_location()
            a.set_actor_location(unreal.Vector(l.x-400,l.y,l.z),False,True)
    p("Moved call station from door side to open elevator jamb")
    # Idempotently remove any earlier version of the overhead indicator.
    for a in unreal.get_editor_subsystem(unreal.EditorActorSubsystem).get_all_level_actors():
        if a.get_actor_label().startswith("Overdoor floor indicator"):
            a.destroy_actor()
    black=getmat("/Game/LiftLobby/Materials/M_BlackGranite.M_BlackGranite")
    amber=getmat("/Game/LiftLobby/Materials/M_AmberIndicator.M_AmberIndicator")
    steel=getmat("/Game/LiftLobby/Materials/M_BrushedStainless.M_BrushedStainless")
    # Compact black housing, stainless reveal and emissive amber 7-segment 9.
    box("Overdoor floor indicator housing",(160,451,310),(34,7,22),black)
    box("Overdoor floor indicator steel reveal",(160,446.5,310),(29,1.2,17),steel)
    box("Overdoor floor indicator dark glass",(160,445.5,310),(26,0.8,14),black)
    # Seven-segment digit 9. All segments face the lobby along -Y.
    y=444.8
    segments=[
        ("top",(160,y,315.0),(6.5,0.7,0.9)),
        ("upper left",(156.5,y,312.0),(0.9,0.7,5.0)),
        ("upper right",(163.5,y,312.0),(0.9,0.7,5.0)),
        ("middle",(160,y,309.0),(6.5,0.7,0.9)),
        ("lower right",(163.5,y,306.0),(0.9,0.7,5.0)),
        ("bottom",(160,y,303.0),(6.5,0.7,0.9)),
    ]
    for label,loc,dims in segments:
        box("Overdoor floor indicator 9 "+label,loc,dims,amber)
    # Slightly more substantial trim around the relocated call plate.
    box("Call station stainless trim",(-35,440,155),(27,5,84),steel)
    p("Added overhead illuminated floor 9 display and detailed call-station trim")
    unreal.EditorLevelLibrary.save_current_level()
    unreal.EditorLoadingAndSavingUtils.save_dirty_packages(True,True)
    p("Saved lift detail pass")
except Exception as e:
    p("ERROR "+repr(e)); p(traceback.format_exc())
with open(out,"w",encoding="utf-8") as f: f.write("\n".join(lines))
print("SAVED "+out)
