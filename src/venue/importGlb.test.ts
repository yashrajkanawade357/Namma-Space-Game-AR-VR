import { expect, it } from "vitest";
import * as THREE from "three";
import { alignRoom, localVenue } from "./importGlb";
import { repairFloor } from "./floorRepair";

it("centres an elevated Z-up floor exported in centimetres", () => {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 500));
  floor.position.set(120, 20, 800);
  const group = new THREE.Group().add(floor);
  alignRoom(group, { up: "Z", scale: 0.01 });
  const box = new THREE.Box3().setFromObject(group);
  expect(box.getCenter(new THREE.Vector3()).length()).toBeLessThan(1e-5);
  expect(box.max.x).toBeCloseTo(2);
  expect(box.max.z).toBeCloseTo(2.5);
});

it("rejects a wall without a floor", () => {
  expect(() => alignRoom(new THREE.Mesh(new THREE.PlaneGeometry(4, 4)), { up: "Y", scale: 1 })).toThrow(/floor/);
});

it("rejects an invalid GLB before loading the scene", async () => {
  await expect(localVenue(new File(["x".repeat(30)], "bad.glb"), { up: "Y", scale: 1 })).rejects.toThrow(/Invalid/);
});

it("patches an isolated missing sample while leaving a larger opening alone", () => {
  const p: number[] = [];
  for (let x = 0; x < 10; x++) for (let z = 0; z < 10; z++) {
    if ((x === 2 && z === 2) || (x >= 5 && x <= 7 && z >= 5 && z <= 7)) continue;
    p.push(x,0,z, x,0,z+1, x+1,0,z, x+1,0,z, x,0,z+1, x+1,0,z+1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p.map(v => v*0.06), 3));
  repairFloor(g);
  expect(g.attributes.position.count).toBe(p.length/3 + 6);
  expect(g.attributes.position.getX(p.length/3)).toBeCloseTo(0.12);
});
