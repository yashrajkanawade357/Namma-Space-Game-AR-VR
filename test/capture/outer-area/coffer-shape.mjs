#!/usr/bin/env node
// Measures the shape of one ceiling coffer from the east-stairs scan, so the lobby's coffered slab can be rebuilt in 3D
// instead of as a flat picture.
//
//   node test/capture/outer-area/coffer-shape.mjs <placed east-stairs scan .glb> <out.json>
//
// textures/scan-coffer.jpg is a photo of one coffer taken from the scan looking straight up. This samples the same patch of
// the scan on a grid, from below, and records how far each point rises above the underside of the beams around it. The
// modelled-parts script (blender/toilet-corridor.py) turns that into a relief carrying the photo, and repeats it.
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { writeFileSync } from "node:fs";

const [input, output] = process.argv.slice(2);
if (!input || !output) { console.error("Usage: node test/capture/outer-area/coffer-shape.mjs <placed scan.glb> <out.json>"); process.exit(1); }
// Where the photo was taken: its centre line and size on the floor (see build.sh for how the photo was cut).
const ORIGIN = [1.523, 2.445], TURN = (31 * Math.PI) / 180, R0 = -1.056, F1 = 1.156, WIDTH = 1.925, DEPTH = 2.194;
const F = [Math.cos(TURN), Math.sin(TURN)], RT = [Math.sin(TURN), -Math.cos(TURN)];
const NU = 28, NV = 32;

const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(input);
const parts = [];
for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue;
  const m = new THREE.Matrix4().fromArray(node.getWorldMatrix());
  for (const prim of mesh.listPrimitives()) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(prim.getAttribute("POSITION").getArray().slice(), 3));
    g.setIndex(new THREE.BufferAttribute(prim.getIndices().getArray().slice(), 1));
    g.applyMatrix4(m);
    parts.push(new MeshBVH(g));
  }
}
const up = new THREE.Vector3(0, 1, 0), hit = [];
for (let v = 0; v < NV; v++) {
  hit.push([]);
  for (let u = 0; u < NU; u++) {
    const r = R0 + (u / (NU - 1)) * WIDTH, f = F1 - (v / (NV - 1)) * DEPTH;
    const ray = new THREE.Ray(new THREE.Vector3(ORIGIN[0] + r * RT[0] + f * F[0], 2.0, ORIGIN[1] + r * RT[1] + f * F[1]), up);
    let y = NaN;
    for (const bvh of parts) { const h = bvh.raycastFirst(ray, THREE.DoubleSide); if (h && !(h.point.y > y)) y = h.point.y; }
    hit[v].push(y);
  }
}
// Beam level: the edge of the patch runs along the beams. Holes take their neighbours' height.
const edge = []; for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) if ((v === 0 || u === 0 || v === NV - 1 || u === NU - 1) && Number.isFinite(hit[v][u])) edge.push(hit[v][u]);
edge.sort((a, b) => a - b); const beam = edge[Math.floor(edge.length / 2)];
let rise = hit.map((row) => row.map((y) => (Number.isFinite(y) ? Math.min(0.75, Math.max(0, y - beam)) : NaN)));
for (let pass = 0; pass < 6; pass++) rise = rise.map((row, v) => row.map((h, u) => {
  if (Number.isFinite(h)) return h;
  const n = [rise[v - 1]?.[u], rise[v + 1]?.[u], row[u - 1], row[u + 1]].filter(Number.isFinite);
  return n.length ? n.reduce((a, b) => a + b) / n.length : NaN;
}));
// The repeats must meet: the edge is the beams' underside all round.
rise = rise.map((row, v) => row.map((h, u) => (v === 0 || u === 0 || v === NV - 1 || u === NU - 1 || !Number.isFinite(h) ? 0 : h)));
// One light smoothing pass takes out the scan's ripples without rounding the coffer's edges away.
rise = rise.map((row, v) => row.map((h, u) => (v === 0 || u === 0 || v === NV - 1 || u === NU - 1 ? 0 : (4 * h + rise[v - 1][u] + rise[v + 1][u] + row[u - 1] + row[u + 1]) / 8)));
const deepest = Math.max(...rise.flat());
writeFileSync(output, JSON.stringify({ across: NU, down: NV, width: WIDTH, depth: DEPTH, rise: rise.map((row) => row.map((h) => +h.toFixed(3))) }));
console.log(`Coffer shape: ${NU} x ${NV} samples, beams' underside at ${beam.toFixed(2)} m in the scan, recess ${deepest.toFixed(2)} m deep`);
