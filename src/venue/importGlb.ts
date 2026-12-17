import * as THREE from "three";
import { findRoute, navMeshGeometryData, type NavWorld, type Point } from "../nav/navmesh";
import type { Poi } from "../poi/types";
import type { Vec3, VenueConfig } from "./types";

export interface ImportOptions { up: string; scale: number }

export async function localVenue(file: File, options: ImportOptions): Promise<VenueConfig> {
  if (!/\.glb$/i.test(file.name) || file.size < 20 || file.size > 150 * 1024 ** 2)
    throw new Error("Choose a binary GLB file up to 150 MB.");
  const header = new DataView(await file.slice(0, 20).arrayBuffer());
  if (header.getUint32(0, true) !== 0x46546c67 || header.getUint32(4, true) !== 2 ||
      header.getUint32(8, true) !== file.size || header.getUint32(16, true) !== 0x4e4f534a)
    throw new Error("Invalid or incomplete GLB. Export a binary glTF 2.0 file.");
  const json = JSON.parse(await file.slice(20, 20 + header.getUint32(12, true)).text());
  for (const item of [...(json.images ?? []), ...(json.buffers ?? [])]) {
    if (item.uri != null && !/^data:/i.test(item.uri)) throw new Error("Embed all textures and buffers in the GLB before importing.");
  }
  if (!json.meshes?.length) throw new Error("This file has no mesh. Choose a room with a floor.");
  return {
    id: "local-" + file.size + "-" + file.lastModified,
    name: file.name.slice(0, -4), subtitle: "Local import · Search for Waypoint",
    local: options, collider: { url: URL.createObjectURL(file), shading: "lit" },
    spawn: { position: [0, 0, 0] },
  };
}

// Weight surfaces by area so a highly tessellated chair cannot outvote a simple floor.
export function alignRoom(root: THREE.Object3D, options: ImportOptions) {
  const up = new THREE.Vector3(0, 1, 0);
  const axis = options.up.replace("-", "");
  const vertical = new THREE.Vector3().setComponent("XYZ".indexOf(axis), options.up.startsWith("-") ? -1 : 1);
  root.quaternion.setFromUnitVectors(vertical, up);
  root.scale.setScalar(options.scale);
  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root, true);
  const size = bounds.getSize(new THREE.Vector3());
  if (bounds.isEmpty() || !Number.isFinite(size.length()) || size.x * size.z > 10000 || size.length() > 200)
    throw new Error("Check the model scale. Import a single room or floor up to 10,000 m² and 200 m across.");
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone(), n = a.clone(), centroid = a.clone();
  const bands = new Map<number, { area: number; height: number; center: THREE.Vector3; normal: THREE.Vector3 }>();
  let triangles = 0;
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) || obj.userData.doorwayVisualOnly) return;
    if (obj instanceof THREE.InstancedMesh || obj instanceof THREE.SkinnedMesh)
      throw new Error("Export a static mesh with instances expanded before importing.");
    const g = obj.geometry, pos = g.attributes.position;
    const count = g.index?.count ?? pos.count;
    triangles += count / 3;
    if (triangles > 1500000) throw new Error("Simplify the model to under 1.5 million triangles.");
    const read = (v: THREE.Vector3, i: number) => v.fromBufferAttribute(pos, g.index ? g.index.getX(i) : i).applyMatrix4(obj.matrixWorld);
    for (let i = 0; i < count; i += 3) {
      read(a, i); read(b, i + 1); read(c, i + 2);
      const y = centroid.copy(a).add(b).add(c).divideScalar(3).y;
      n.crossVectors(b.sub(a), c.sub(a));
      const area = n.length() / 2;
      if (!area || Math.abs(n.y) < 1.88 * area) continue;
      const key = Math.round(y / 0.08);
      const band = bands.get(key) ?? { area: 0, height: 0, center: new THREE.Vector3(), normal: new THREE.Vector3() };
      band.area += area;
      band.height += area * y;
      band.center.addScaledVector(centroid, area);
      band.normal.addScaledVector(n, Math.sign(n.y));
      bands.set(key, band);
    }
  });
  const planes = [...bands.values()].sort((a, b) => a.height / a.area - b.height / b.area);
  const candidates = planes.filter(p => size.y < 1.5 || bounds.max.y - p.height / p.area >= 1.5);
  const largest = Math.max(...candidates.map(p => p.area));
  const floor = candidates.find(p => p.area >= Math.max(0.8, largest * 0.3));
  if (!floor) throw new Error("No broad floor found. Check the up axis and units, or try a more complete scan.");
  const center = bounds.getCenter(new THREE.Vector3());
  center.y = floor.height / floor.area;
  const correction = new THREE.Quaternion().setFromUnitVectors(floor.normal.normalize(), up);
  root.quaternion.premultiply(correction);
  center.applyQuaternion(correction);
  center.y = floor.center.divideScalar(floor.area).applyQuaternion(correction).y;
  root.position.copy(center).negate();
  root.updateMatrixWorld(true);
}

// Sample the navigable surface by area, then measure connectedness using actual routes.
export function planWalk(world: NavWorld): { spawn: VenueConfig["spawn"]; pois: Poi[] } {
  const { positions, indices } = navMeshGeometryData(world);
  const points: Point[] = [];
  const a = new THREE.Vector3(), b = a.clone(), c = a.clone();
  let area = 0;
  const faces: { i: number; end: number }[] = [];
  function read(i: number) {
    a.fromArray(positions, indices[i] * 3);
    b.fromArray(positions, indices[i + 1] * 3);
    c.fromArray(positions, indices[i + 2] * 3);
  }
  for (let i = 0; i < indices.length; i += 3) {
    read(i);
    if (Math.abs((a.y + b.y + c.y) / 3) > 0.25) continue;
    area += Math.abs((b.x-a.x)*(c.z-a.z) - (c.x-a.x)*(b.z-a.z)) / 2;
    faces.push({ i, end: area });
  }
  if (area < 0.5) throw new Error("Too little walkable floor. Check the units and up axis.");
  let f = 0;
  for (let k = 1; k <= 48; k++) {
    while (faces[f].end < area * (k - 0.5) / 48) f++;
    read(faces[f].i);
    const u = Math.sqrt((k * 0.618034) % 1), v = (k * 0.414214) % 1;
    points.push(a.clone().multiplyScalar(1-u).addScaledVector(b, u*(1-v)).addScaledVector(c, u*v));
  }
  let best = -Infinity;
  let result: { spawn: VenueConfig["spawn"]; pois: Poi[] } | undefined;
  const tuple = (p: Point): Vec3 => [p.x, p.y, p.z];
  for (let i = 0; i < points.length; i += 4) {
    const start = points[i];
    const routes = points.map(p => findRoute(world, start, p)).filter(r => r?.complete);
    const longest = routes.sort((a,b) => b!.length - a!.length)[0];
    if (!longest || longest.length < 0.6) continue;
    const score = routes.length - routes.reduce((sum,r) => sum + r!.length, 0) / (routes.length * 100);
    if (score <= best) continue;
    best = score;
    const end = longest.points.at(-1)!;
    const next = longest.points[1] ?? end;
    result = {
      spawn: { position: tuple(start), yaw: THREE.MathUtils.radToDeg(Math.atan2(start.x-next.x, start.z-next.z)) },
      pois: [
        { id: "start", name: "Starting point", category: "info", position: tuple(start), floor: start.y },
        { id: "waypoint", name: "Waypoint", category: "info", position: tuple(end), floor: end.y },
      ],
    };
  }
  if (!result) throw new Error("Could not verify a walking route. Check the model scale and floor continuity.");
  return result;
}
