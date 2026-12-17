import { alignRoom, planWalk } from "../venue/importGlb";
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { NodeIO } from "@gltf-transform/core";
import type { MeshBVH } from "three-mesh-bvh";
import { parsePoiFile } from "../poi/loadPois";
import { createSearch } from "../poi/search";
import { PoiIndex } from "../poi/spatial";
import type { Vec3, VenueConfig } from "../venue/types";
import { buildCollider } from "../scene/collider";
import { venueExtras } from "../scene/venueExtras";
import { buildNavWorldFromCollider, findRoute, navMeshGeometryData, snapToFloor } from "./navmesh";

/**
 * The venue's collision mesh exactly as the viewer builds it: the scan placed by venue.json,
 * plus floor patches and railings, minus the cleanup zones.
 */
async function venueCollider(id: string, raw = false): Promise<{ venue: VenueConfig; collider: THREE.Mesh }> {
  const dir = `public/venues/${id}/`;
  const venue = JSON.parse(readFileSync(dir + "venue.json", "utf8")) as VenueConfig;
  const doc = await new NodeIO().read(dir + venue.collider.url);
  const source = new THREE.Group();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    // The viewer leaves visual-only parts (the backdrop ceiling from fill-holes.mjs) out of collision; so does this.
    if ((node.getExtras() as { doorwayVisualOnly?: boolean }).doorwayVisualOnly) continue;
    for (const prim of mesh.listPrimitives()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(prim.getAttribute("POSITION")!.getArray() as Float32Array, 3));
      const idx = prim.getIndices()?.getArray();
      if (idx) g.setIndex(new THREE.BufferAttribute(idx as Uint32Array, 1));
      const m = new THREE.Mesh(g);
      m.userData = { ...(node.getExtras() as object) }; // as GLTFLoader does
      m.applyMatrix4(new THREE.Matrix4().fromArray(node.getWorldMatrix()));
      source.add(m);
    }
  }
  if (raw) {
    alignRoom(source, { up: "Y", scale: 1 });
    return { venue, collider: buildCollider(source, undefined, true) };
  }
  const t = venue.collider;
  if (t.position) source.position.set(...t.position);
  source.rotation.set(...((t.rotation ?? [0, 0, 0]).map(THREE.MathUtils.degToRad) as Vec3));
  if (t.scale) source.scale.setScalar(t.scale);
  const physics = new THREE.Group().add(source, ...venueExtras(venue));
  return { venue, collider: buildCollider(physics, venue.cleanup) };
}

function floorArea(positions: Float32Array, indices: Uint32Array) {
  let area = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  for (let i = 0; i < indices.length; i += 3) {
    a.fromArray(positions, indices[i] * 3);
    b.fromArray(positions, indices[i + 1] * 3);
    c.fromArray(positions, indices[i + 2] * 3);
    if (Math.max(a.y, b.y, c.y) > 0.3) continue;
    area += new THREE.Triangle(a, b, c).getArea();
  }
  return area;
}

for (const id of ["hostel", "classroom", "friend-living-room", "outer-area", "auditorium", "auditorium-scan", "third-floor"]) {
  describe.runIf(existsSync(`public/venues/${id}/venue.json`))(`navmesh on the ${id} scan`, () => {
    it("imports the raw GLB without authored floor patches, transforms or spawn", async () => {
      const { collider } = await venueCollider(id, true);
      const world = await buildNavWorldFromCollider(collider);
      try {
        const { spawn, pois } = planWalk(world);
        const [x,y,z] = spawn.position;
        const [tx,ty,tz] = pois[1].position;
        const route = findRoute(world, { x,y,z }, { x: tx, y: ty, z: tz });
        expect(route?.complete).toBe(true);
        expect(route?.length).toBeGreaterThan(0.5);
        console.log(id, "import route (m)", route?.length.toFixed(1));
      } finally {
        world.query.destroy();
        world.navMesh.destroy();
        collider.geometry.dispose();
      }
    }, 60000);

    it("builds a walkable floor, and every tagged place can be reached from the entrance", async () => {
      const { venue, collider } = await venueCollider(id);
      const world = await buildNavWorldFromCollider(collider);
      const { positions, indices } = navMeshGeometryData(world);
      const area = floorArea(positions, indices);
      const tris = collider.geometry.attributes.position.count / 3;
      console.log(`${id}: ${tris.toLocaleString()} triangles -> ${area.toFixed(1)} m² walkable floor in ${world.buildMs.toFixed(0)} ms`);
      expect(area).toBeGreaterThan(1.5); // the hostel room is mostly beds and desks
      if (process.env.NAV_DUMP && id === process.env.NAV_DUMP_ID) (await import("node:fs")).writeFileSync(process.env.NAV_DUMP, JSON.stringify({ positions: Array.from(positions), indices: Array.from(indices) }));

      const [x, , z] = venue.spawn.position;
      const spawn = { x, y: 0, z };
      expect(snapToFloor(world, spawn)).not.toBeNull();

      const poisPath = `public/venues/${id}/pois.json`;
      expect(existsSync(poisPath)).toBe(true);
      const pois = parsePoiFile(JSON.parse(readFileSync(poisPath, "utf8")));
      expect(pois.length).toBeGreaterThan(0);
      const unreachable = pois.filter((p) => !findRoute(world, spawn, { x: p.position[0], y: p.floor ?? 0, z: p.position[2] })?.complete).map((p) => p.id);
      expect(unreachable).toEqual([]);
      if (id === "friend-living-room") {
        const index = new PoiIndex(pois);
        const search = createSearch(pois);
        for (const [query, target] of [["couch", "sofa"], ["television", "tv"], ["bed", "bedroom-bed"], ["study desk", "bedroom-study-desk"], ["clock", "wall-clock"]]) {
          expect(search(query)[0]?.poi.id).toBe(target);
        }
        for (const poi of pois) expect(index.at(poi.position[0], poi.position[2])?.id).toBe(poi.id);
        // The attached bedroom must be reached through the repaired doorway, not through its wall.
        const bed = pois.find(p => p.id === "bedroom-bed")!;
        const bedroomRoute = findRoute(world, spawn, { x: bed.position[0], y: 0, z: bed.position[2] })!;
        const crossing = bedroomRoute.points.findIndex((p, i, ps) => i > 0 && ps[i - 1].z > -3.2 && p.z <= -3.2);
        expect(crossing).toBeGreaterThan(0);
        const a = bedroomRoute.points[crossing - 1], b = bedroomRoute.points[crossing];
        const doorX = a.x + ((-3.2 - a.z) / (b.z - a.z)) * (b.x - a.x);
        expect(doorX).toBeGreaterThan(0.55);
        expect(doorX).toBeLessThan(1.2);
        for (const poi of pois) {
          const floor = snapToFloor(world, { x: poi.position[0], y: 0, z: poi.position[2] })!;
          // Furniture/window labels can sit behind furniture, but must lead to a nearby floor approach.
          expect(Math.hypot(floor.x - poi.position[0], floor.z - poi.position[2])).toBeLessThan(2.5);
          expect(Math.abs(floor.y)).toBeLessThan(0.25);
        }
        const bvh = (collider.geometry as THREE.BufferGeometry & { boundsTree: MeshBVH }).boundsTree;
        const failures: string[] = [];
        for (const from of pois) for (const to of pois) {
          if (from === to) continue;
          const route = findRoute(world, { x: from.position[0], y: 0, z: from.position[2] }, { x: to.position[0], y: 0, z: to.position[2] });
          if (!route?.complete) { failures.push(`${from.id} -> ${to.id}: no complete route`); continue; }
          for (let i = 1; i < route.points.length; i++) {
            const a = route.points[i - 1], b = route.points[i];
            const start = new THREE.Vector3(a.x, 0.6, a.z);
            const direction = new THREE.Vector3(b.x - a.x, 0, b.z - a.z);
            const length = direction.length();
            if (length < 0.001) continue;
            const hit = bvh.raycastFirst(new THREE.Ray(start, direction.normalize()), THREE.DoubleSide);
            if (hit && hit.distance < length - 0.01) failures.push(`${from.id} -> ${to.id}: obstacle on segment ${i}`);
          }
        }
        expect(failures).toEqual([]);
      }
      world.query.destroy();
      world.navMesh.destroy();
      collider.geometry.dispose();
    }, 60_000);
  });
}
