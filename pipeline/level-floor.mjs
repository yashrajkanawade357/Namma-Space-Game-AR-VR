#!/usr/bin/env node
// Levels the floor of a scan, or of several scans joined by stitch-scans.mjs.
//
//   node pipeline/level-floor.mjs <in.glb> <out.glb> [--cell 0.5] [--band 0.5] [--max 0.5]
//
// A phone without LiDAR drifts in height as it moves: over a long corridor the floor comes out up to
// 40 cm higher at one end than the other, and two scans of neighbouring spaces meet at a step that
// was never there. This measures, for every part of the model separately (one part per original scan),
// how high its floor sits in each --cell (0.5 m) square, smooths that into a height map, and moves
// every point of the part straight down or up by the height of the floor under it. Walls, doors and
// furniture move with the floor they stand on, so nothing is torn; stairs keep their rise because the
// floor at their foot ends at y = 0 and the landing moves by the same amount.
// Only near-level surfaces within --band (0.5 m) of y = 0 count as floor; no point moves more than --max.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import * as THREE from "three";

const args = process.argv.slice(2);
const flag = (name, fallback) => (args.includes(`--${name}`) ? Number(args[args.indexOf(`--${name}`) + 1]) : fallback);
const [input, output] = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!input || !output) {
  console.error("Usage: node pipeline/level-floor.mjs <in.glb> <out.glb> [--cell 0.5] [--band 0.5] [--max 0.5]");
  process.exit(1);
}
const CELL = flag("cell", 0.5), BAND = flag("band", 0.5), MAX = flag("max", 0.5);

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);
const done = new Set();
let parts = 0, worst = 0, moved = 0;
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  if (!mesh) continue;
  const world = new THREE.Matrix4().fromArray(node.getWorldMatrix());
  for (const prim of mesh.listPrimitives()) {
    const pos = prim.getAttribute("POSITION");
    if (!pos || done.has(pos)) continue;
    done.add(pos);
    const n = pos.getCount(), idx = prim.getIndices()?.getArray(), tris = (idx ? idx.length : n) / 3;
    const P = new Float32Array(n * 3), v = new THREE.Vector3(), e = [0, 0, 0];
    for (let i = 0; i < n; i++) { v.fromArray(pos.getElement(i, e)).applyMatrix4(world); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
    // Floor samples: centre and height of every near-level triangle close to y = 0, weighted by area.
    const cells = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), nrm = new THREE.Vector3();
    for (let t = 0; t < tris; t++) {
      const [i, j, k] = idx ? [idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]] : [t * 3, t * 3 + 1, t * 3 + 2];
      a.fromArray(P, i * 3); b.fromArray(P, j * 3); c.fromArray(P, k * 3);
      nrm.crossVectors(b.clone().sub(a), c.clone().sub(a));
      const area = nrm.length() / 2;
      if (area < 1e-6 || Math.abs(nrm.y) / (2 * area) < 0.96) continue;
      const y = (a.y + b.y + c.y) / 3;
      if (Math.abs(y) > BAND) continue;
      const key = `${Math.floor((a.x + b.x + c.x) / 3 / CELL)},${Math.floor((a.z + b.z + c.z) / 3 / CELL)}`;
      const cell = cells.get(key) ?? cells.set(key, []).get(key);
      cell.push([y, area]);
    }
    if (!cells.size) continue; // a part with no floor (a ceiling, a patch): leave it
    // Height of the floor per cell: the area-weighted median, so a table top or a step doesn't pull it.
    const height = new Map();
    for (const [key, list] of cells) {
      list.sort((p, q) => p[0] - q[0]);
      let half = list.reduce((s, p) => s + p[1], 0) / 2, y = list[0][0];
      for (const [h, w] of list) { y = h; if ((half -= w) <= 0) break; }
      height.set(key, y);
    }
    // Smooth over the neighbouring cells; a cell with no floor takes the nearest cells' value.
    const known = [...height].map(([key, y]) => [...key.split(",").map(Number), y]);
    const at = (cx, cz) => {
      let sum = 0, w = 0;
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
        const y = height.get(`${cx + dx},${cz + dz}`);
        if (y !== undefined) { const k = dx || dz ? 1 : 2; sum += y * k; w += k; }
      }
      if (w) return sum / w;
      let best = Infinity, y = 0;
      for (const [kx, kz, ky] of known) { const d = (kx - cx) ** 2 + (kz - cz) ** 2; if (d < best) [best, y] = [d, ky]; }
      return y;
    };
    const cache = new Map();
    const cellHeight = (cx, cz) => { const key = `${cx},${cz}`; let y = cache.get(key); if (y === undefined) cache.set(key, (y = at(cx, cz))); return y; };
    for (let i = 0; i < n; i++) {
      // Bilinear between cell centres, so the correction has no steps of its own.
      const fx = P[i * 3] / CELL - 0.5, fz = P[i * 3 + 2] / CELL - 0.5, x0 = Math.floor(fx), z0 = Math.floor(fz), tx = fx - x0, tz = fz - z0;
      const h = cellHeight(x0, z0) * (1 - tx) * (1 - tz) + cellHeight(x0 + 1, z0) * tx * (1 - tz) + cellHeight(x0, z0 + 1) * (1 - tx) * tz + cellHeight(x0 + 1, z0 + 1) * tx * tz;
      const shift = THREE.MathUtils.clamp(h, -MAX, MAX);
      worst = Math.max(worst, Math.abs(shift));
      if (Math.abs(shift) > 0.02) moved++;
      pos.getElement(i, e);
      e[1] -= shift; // node transforms from stitch-scans only turn about the vertical, so world up is local up
      pos.setElement(i, e);
    }
    parts++;
  }
}
await io.write(output, doc);
console.log(`Level  ${parts} part(s): floor drift up to ${(worst * 100).toFixed(0)} cm removed, ${moved.toLocaleString()} points moved more than 2 cm`);
