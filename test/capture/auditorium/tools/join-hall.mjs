#!/usr/bin/env node
// Joins the auditorium to the outer area, as one venue you can walk through.
//
//   node join-hall.mjs <repo> <outer-area.glb> <auditorium.glb> <out.glb> [--report]
//
// The lobby's two flights of stairs climb to the hall's two rear doors (third-floor evacuation plan). The outer area's model
// ends each flight in a wall with a closed door on it; the hall's model has a doorway in each rear corner. This script
//  · finds the two doors in the outer area (the "stairs-door" surfaces) and turns and moves the hall so that the middle of its
//    rear wall stands a wall's thickness behind the middle of the line between them, its two doorways on the two doors;
//  · cuts each outer door's opening out of the wall it was on and keeps the door itself for looking at only, so a visitor
//    walks through it (give the hall with its own rear doors marked the same way: assemble-lit.mjs --visual-only=rear-doors);
//  · takes away what the outer area's captures hold inside the hall's own space (stray shreds beyond those walls);
//  · writes the hall's turn and move to <out>.json, for the places (tools/join-places.py).
import fs from "node:fs"; import path from "node:path"; import { pathToFileURL } from "node:url"; import { createRequire } from "node:module";
const [repo, baseFile, hallFile, out, flag] = process.argv.slice(2);
const req = createRequire(path.join(repo, "package.json")); const imp = (m) => import(pathToFileURL(req.resolve(m)).href);
const { NodeIO } = await imp("@gltf-transform/core"); const { ALL_EXTENSIONS } = await imp("@gltf-transform/extensions"); const { mergeDocuments, unpartition, prune } = await imp("@gltf-transform/functions");
const HALL = { doors: 3.37, rear: 10.3, landing: 1.0, wall: 0.25, half: 5.15, back: -5.7, top: 3.45 };          // the hall's own measures (blender/auditorium.py)
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS); const doc = await io.read(baseFile); const root = doc.getRoot(); const scene = root.getDefaultScene() ?? root.listScenes()[0];
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b) => a.map((v, i) => v + b[i]), mul = (a, k) => a.map((v) => v * k), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0), len = (a) => Math.hypot(...a);
const corners = (prim) => { const P = prim.getAttribute("POSITION"); return [...Array(P.getCount())].map((_, i) => P.getElement(i, [0, 0, 0])); };

// ---- the two doors -------------------------------------------------------------------------------------------------------------------------
const doors = [];
for (const node of root.listNodes()) for (const prim of node.getMesh()?.listPrimitives() ?? []) if (prim.getMaterial()?.getName() === "stairs-door") {
  const c = corners(prim); const lo = Math.min(...c.map((p) => p[1])), hi = Math.max(...c.map((p) => p[1])); const foot = c.filter((p) => p[1] < lo + 0.01);
  doors.push({ node, prim, a: foot[0], b: foot[1], mid: mul(add(foot[0], foot[1]), 0.5), lo, hi });
}
if (doors.length !== 2) throw new Error(`expected two "stairs-door" surfaces in ${baseFile}, found ${doors.length}`);
// the hall's x runs to the audience's right, its z from the stage to the rear wall. Which door is on which side: the long corridor
// runs along the hall's left wall, so the hall lies to the right of the line from the east door to the west one... decided by the stairs:
// they climb towards the hall, and the wall the door is on faces down them.
const [d0, d1] = doors; const line = sub(d1.mid, d0.mid); line[1] = 0; const across = mul(line, 1 / len(line));
const up = (d) => { const n = [-(d.b[2] - d.a[2]), 0, d.b[0] - d.a[0]]; const k = 1 / len(n); const stairs = d.node.getMesh().listPrimitives().find((p) => p.getMaterial()?.getName() === "stairs-tread"); const t = corners(stairs); const c = mul(t.reduce(add), 1 / t.length); return dot(sub(d.mid, c), n) > 0 ? mul(n, k) : mul(n, -k); };
const climb = mul(add(up(d0), up(d1)), 0.5);                       // up the stairs = into the hall = towards the stage
let toStage = [-across[2], 0, across[0]]; if (dot(toStage, climb) < 0) toStage = mul(toStage, -1);
const right = [-toStage[2], 0, toStage[0]];                        // audience's right, facing the stage (x east, z south: right is the heading turned clockwise)
const yaw = Math.atan2(-right[2], right[0]);                       // a turn about y takes x to (cos, 0, -sin)
const mid = mul(add(d0.mid, d1.mid), 0.5); const rearMid = add(mid, mul(toStage, HALL.wall));
const y = (d0.lo + d1.lo) / 2 - HALL.landing; const c = Math.cos(yaw), s = Math.sin(yaw);
const turn = (p) => [c * p[0] + s * p[2], p[1], -s * p[0] + c * p[2]];
const move = sub([rearMid[0], y, rearMid[2]], turn([0, 0, HALL.rear]));
const toHall = (p) => { const q = sub(p, move); return [c * q[0] - s * q[2], q[1], s * q[0] + c * q[2]]; };
console.log(`doors ${len(line).toFixed(2)} m apart (the hall's are ${(2 * HALL.doors).toFixed(2)}); the hall is turned ${(yaw * 180 / Math.PI).toFixed(1)}° and moved ${move.map((v) => v.toFixed(2)).join(", ")}; landings ${d0.lo.toFixed(2)} and ${d1.lo.toFixed(2)} m, the hall's at ${(y + HALL.landing).toFixed(2)}`);

// ---- what of the outer area lies inside the hall ------------------------------------------------------------------------------------------
const inside = (p) => { const h = toHall(p); return Math.abs(h[0]) < HALL.half - 0.05 && h[2] > HALL.back + 0.05 && h[2] < HALL.rear - 0.05 && h[1] > -0.5 && h[1] < HALL.top; };
const deep = (p) => { const h = toHall(p); return Math.abs(h[0]) < HALL.half - 0.06 && h[2] > HALL.back + 0.2 && h[2] < HALL.rear - 0.2 && h[1] > -0.3 && h[1] < HALL.top - 0.1; };
let cleared = 0;
for (const node of root.listNodes()) {
  const mesh = node.getMesh(); if (!mesh) continue; const M = node.getWorldMatrix(); const world = (v) => [M[0] * v[0] + M[4] * v[1] + M[8] * v[2] + M[12], M[1] * v[0] + M[5] * v[1] + M[9] * v[2] + M[13], M[2] * v[0] + M[6] * v[1] + M[10] * v[2] + M[14]];
  for (const prim of mesh.listPrimitives()) {
    const P = prim.getAttribute("POSITION"), I = prim.getIndices(); if (!P || !I || prim.getMode() !== 4) continue; const idx = I.getArray(); const keep = []; let gone = 0;
    for (let t = 0; t < idx.length; t += 3) { const tri = [0, 1, 2].map((k) => world(P.getElement(idx[t + k], [0, 0, 0]))); const cen = mul(tri.reduce(add), 1 / 3);
      const probes = [cen, ...tri, ...[0, 1, 2].map((k) => mul(add(tri[k], tri[(k + 1) % 3]), 0.5)), ...tri.map((v) => mul(add(v, cen), 0.5))];          // a long shard can reach in with its middle outside
      if (probes.some(deep)) gone++; else keep.push(idx[t], idx[t + 1], idx[t + 2]); }
    if (gone) { cleared += gone; if (flag === "--report") console.log(`  inside the hall: ${gone} of ${idx.length / 3} triangles of ${node.getName()} / ${prim.getMaterial()?.getName()}`); prim.setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(keep)).setBuffer(root.listBuffers()[0])); }
  }
}
console.log(`${cleared} triangles of the outer area lay inside the hall and are taken away`);

// ---- open the two doors -----------------------------------------------------------------------------------------------------------------------
for (const d of doors) {
  const mesh = d.node.getMesh(); const wall = mesh.listPrimitives().find((p) => p.getMaterial()?.getName() === "stairs-inner");
  const n = [-(d.b[2] - d.a[2]), 0, d.b[0] - d.a[0]]; const nk = mul(n, 1 / len(n)); const onWall = (p) => Math.abs(dot(sub(p, d.mid), nk)) < 0.03;
  const P = wall.getAttribute("POSITION"), U = wall.getAttribute("TEXCOORD_0"), N = wall.getAttribute("NORMAL"), idx = [...wall.getIndices().getArray()];
  const pos = [...Array(P.getCount())].map((_, i) => P.getElement(i, [0, 0, 0])), uv = [...Array(P.getCount())].map((_, i) => U.getElement(i, [0, 0])), nor = N ? [...Array(P.getCount())].map((_, i) => N.getElement(i, [0, 0, 0])) : null;
  const keep = [], endWall = new Set();
  for (let t = 0; t < idx.length; t += 3) { const tri = idx.slice(t, t + 3); if (tri.every((i) => onWall(pos[i]))) tri.forEach((i) => endWall.add(i)); else keep.push(...tri); }
  if (endWall.size !== 4) throw new Error(`the door's wall should be one rectangle; found ${endWall.size} corners`);
  const w = [...endWall]; const u = mul(sub(d.b, d.a), 1 / len(sub(d.b, d.a))); const along = (p) => dot(sub(p, d.a), u);
  const a0 = Math.min(...w.map((i) => along(pos[i]))), a1 = Math.max(...w.map((i) => along(pos[i]))), y0 = Math.min(...w.map((i) => pos[i][1])), y1 = Math.max(...w.map((i) => pos[i][1]));
  const corner = (ax, yy) => w.find((i) => Math.abs(along(pos[i]) - ax) < 0.01 && Math.abs(pos[i][1] - yy) < 0.01); const c00 = corner(a0, y0), c10 = corner(a1, y0), c01 = corner(a0, y1);
  const at = (ax, yy) => { const fa = (ax - a0) / (a1 - a0), fy = (yy - y0) / (y1 - y0); return { p: add(add(pos[c00], mul(sub(pos[c10], pos[c00]), fa)), mul(sub(pos[c01], pos[c00]), fy)), t: add(add(uv[c00], mul(sub(uv[c10], uv[c00]), fa)), mul(sub(uv[c01], uv[c00]), fy)) }; };
  const dw = len(sub(d.b, d.a));
  for (const [ax0, ax1, yy0, yy1] of [[a0, 0, y0, y1], [dw, a1, y0, y1], [0, dw, d.hi, y1]]) {          // beside the opening on each side, and above it
    if (ax1 - ax0 < 0.01 || yy1 - yy0 < 0.01) continue; const q = [at(ax0, yy0), at(ax1, yy0), at(ax1, yy1), at(ax0, yy1)]; const base = pos.length;
    for (const v of q) { pos.push(v.p); uv.push(v.t); nor?.push(nor[c00]); } keep.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  const buffer = root.listBuffers()[0]; const acc = (type, rows) => doc.createAccessor().setType(type).setArray(new Float32Array(rows.flat())).setBuffer(buffer);
  wall.setAttribute("POSITION", acc("VEC3", pos)).setAttribute("TEXCOORD_0", acc("VEC2", uv)).setIndices(doc.createAccessor().setType("SCALAR").setArray(new Uint32Array(keep)).setBuffer(buffer)); if (nor) wall.setAttribute("NORMAL", acc("VEC3", nor));
  mesh.removePrimitive(d.prim);          // the door itself stays to be seen, but is no longer in the way: a visitor walks through it
  scene.addChild(doc.createNode("stairs-door").setMesh(doc.createMesh("stairs-door").addPrimitive(d.prim)).setExtras({ doorwayVisualOnly: true }));
}
console.log("both doors kept for looking at only, and their openings cut out of the walls behind them");

// ---- the hall ------------------------------------------------------------------------------------------------------------------------------
const before = new Set(root.listNodes()); mergeDocuments(doc, await io.read(hallFile));
const hall = doc.createNode("auditorium").setTranslation(move).setRotation([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]); scene.addChild(hall);
for (const other of root.listScenes()) { if (other === scene) continue; for (const node of other.listChildren()) hall.addChild(node); other.dispose(); }
await doc.transform(prune(), unpartition()); await io.write(out, doc);
fs.writeFileSync(out.replace(/\.glb$/, ".json"), JSON.stringify({ yaw, move }));
console.log(`-> ${out}`);
