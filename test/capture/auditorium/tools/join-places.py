# The joined venue's places and settings: the outer area's as they are, the hall's turned and moved with it.
#   python -I join-places.py <repo> <joined.json from join-hall.mjs> <new venue id> <hall venue id>
import sys, json, math, os
repo, tf, vid, hall = sys.argv[1:5]; t = json.load(open(tf)); c, s = math.cos(t["yaw"]), math.sin(t["yaw"]); mv = t["move"]
load = lambda p: json.load(open(os.path.join(repo, "public/venues", p), encoding="utf-8"))
def dump(p, d): open(os.path.join(repo, "public/venues", p), "w", encoding="utf-8", newline="\n").write(json.dumps(d, indent=2, ensure_ascii=False) + "\n")
r = lambda v: round(v, 2)
xz = lambda x, z: (c * x + s * z + mv[0], -s * x + c * z + mv[2])
outer, inner = load("outer-area/pois.json"), load(hall + "/pois.json")
wrap = isinstance(outer, dict); a = outer["pois"] if wrap else outer; b = inner["pois"] if isinstance(inner, dict) else inner
taken = {p["id"] for p in a}; places = [dict(p) for p in a]
# On the joined venue's turned grid the top of the stage riser comes out as its own island of walkable floor, and a place over it
# would be routed onto that island. The two places that sat over it stand at its edge here instead.
BESIDE_RISER = {"riser": [1.7, 0.9, -4.6], "back-panel": [1.75, 1.9, -5.6]}
for p in b:
    p = {**p, "position": BESIDE_RISER.get(p["id"], p["position"])}; q = dict(p); x, z = xz(p["position"][0], p["position"][2]); q["position"] = [r(x), r(p["position"][1] + mv[1]), r(z)]
    if "zone" in p: q["zone"] = [[r(v) for v in xz(px, pz)] for px, pz in p["zone"]]
    q["floor"] = r(p.get("floor", 0) + mv[1])
    if q["id"] in taken: q["id"] = "hall-" + q["id"]
    places.append(q)
os.makedirs(os.path.join(repo, "public/venues", vid), exist_ok=True)
dump(vid + "/pois.json", {**outer, "pois": places} if wrap else places)
ov, hv = load("outer-area/venue.json"), load(hall + "/venue.json")
v = dict(ov); v["id"] = vid; v["name"] = "Auditorium and outer area"; n = len(places)
v["subtitle"] = f"The lobby, lifts, stairs and corridors, and through the two rear doors the auditorium · {n} tagged places"
v["collider"] = {**ov["collider"], "url": vid + ".glb", "hiResUrl": vid + ".glb", "enclosed": True, "floorGloss": hv["collider"]["floorGloss"], "glossMesh": hv["collider"]["glossMesh"], "arUrl": vid + "-ar.glb"}
v["credits"] = ["The outer area and the auditorium, each built on its own, joined at the two rear doors of the hall: the lobby's two flights of stairs climb to them (third-floor evacuation plan). The doors are shown but not solid: you walk through them", *[x for x in ov.get("credits", [])], *[x for x in hv.get("credits", [])]]
dump(vid + "/venue.json", v)
i = load("index.json"); L = i["venues"] if isinstance(i, dict) else i; L[:] = [e for e in L if e["id"] != vid]; k = next(j for j, e in enumerate(L) if e["id"] == "outer-area")
L.insert(k, {"id": vid, "name": v["name"], "subtitle": v["subtitle"]}); dump("index.json", i)
print(vid, n, "places")
