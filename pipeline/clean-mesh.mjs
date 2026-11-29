#!/usr/bin/env node
// Shrinks a raw scan mesh (RealityScan, Polycam, Scaniverse .glb) for the web viewer:
// welds duplicate vertices, simplifies to a target triangle count, resizes textures,
// and writes one self-contained .glb.
//
// Usage: node pipeline/clean-mesh.mjs <input.glb> <output.glb> [--triangles 120000] [--texture 2048] [--debris 0.005] [--cut boxes]
// --debris: drop disconnected pieces smaller than this share of all triangles (0 keeps everything).
// --cut:    remove everything inside boxes "x0,z0,x1,z1[,y0,y1]" (metres, several separated by ";"):
//           a mirror world scanned behind a TV or mirror, a door leaf that should stand open, a
//           stretched sheet across a doorway. Leave y0 above the floor to keep the floor.
// --cut-flat: the same boxes, but only what is not upright goes (flaps hanging under a ceiling); walls,
//           curtains and door frames in the box stay.
// --cut-touch: the same boxes, but a triangle goes if any of its corners is inside. A flat door or panel
//           is a few big triangles whose centres can lie outside the box; this clears an opening fully.
// --cut-clip: the same boxes, cut exactly: triangles crossing a face are trimmed there (a clean doorway).
// --keep:   boxes that the cuts leave alone (a fan or a lamp inside a box being cleared).
// --max-edge: drop slanted triangles with an edge longer than this (metres; off by default). A phone
//           scan's triangles are a few centimetres across; long ones are either a flat wall, floor or
//           ceiling (kept: they are upright or level) or a skin stretched between things at different
//           depths, which hangs at a slant (a slab in a doorway, flaps under a ceiling).
// --max-edge-ceiling "limit,height": a tighter limit for triangles above that height, where a scan is
//           sparsest and flaps hang from the ceiling (lamps and fans are made of small triangles
//           and stay).
import { mkdirSync, statSync } from "node:fs";
import { dirname } from "node:path";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { compactPrimitive, dedup, prune, simplify, textureCompress, weld } from "@gltf-transform/functions";
import { MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

const args = process.argv.slice(2);
const flag = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? fallback : Number(args[i + 1]);
};
const [input, output] = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
// (a --cut value starts with a digit or a minus sign, and follows its flag, so it is never taken for a file)
if (!input || !output) {
  console.error("Usage: node pipeline/clean-mesh.mjs <input.glb> <output.glb> [--triangles 120000] [--texture 2048]");
  process.exit(1);
}
const boxesOf = (name) =>
  (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : "")
    .split(";")
    .filter(Boolean)
    .map((box) => box.split(",").map(Number))
    .map(([x0, z0, x1, z1, y0 = -Infinity, y1 = Infinity]) => ({ x: [Math.min(x0, x1), Math.max(x0, x1)], z: [Math.min(z0, z1), Math.max(z0, z1)], y: [y0, y1] }));
const cutBoxes = [...boxesOf("cut"), ...boxesOf("cut-flat").map((box) => ({ ...box, flatOnly: true })), ...boxesOf("cut-touch").map((box) => ({ ...box, touch: true }))];
const keepBoxes = boxesOf("keep");

/** Removes the triangles whose centre lies in one of the --cut boxes (world coordinates). */
function cut(boxes) {
  return (doc) => {
    let removed = 0;
    for (const node of doc.getRoot().listNodes()) {
      const mesh = node.getMesh();
      if (!mesh) continue;
      const m = node.getWorldMatrix();
      for (const prim of mesh.listPrimitives()) {
        const indices = prim.getIndices();
        if (!indices) continue;
        const pos = prim.getAttribute("POSITION"), idx = indices.getArray(), keep = [], e = [0, 0, 0];
        const P = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
        for (let t = 0; t < idx.length; t += 3) {
          let x = 0, y = 0, z = 0;
          for (let k = 0; k < 3; k++) {
            pos.getElement(idx[t + k], e);
            P[k][0] = m[0] * e[0] + m[4] * e[1] + m[8] * e[2] + m[12];
            P[k][1] = m[1] * e[0] + m[5] * e[1] + m[9] * e[2] + m[13];
            P[k][2] = m[2] * e[0] + m[6] * e[1] + m[10] * e[2] + m[14];
            x += P[k][0] / 3; y += P[k][1] / 3; z += P[k][2] / 3;
          }
          const inside = (b) => x >= b.x[0] && x <= b.x[1] && z >= b.z[0] && z <= b.z[1] && y >= b.y[0] && y <= b.y[1];
          const upright = () => {
            const u = [P[1][0] - P[0][0], P[1][1] - P[0][1], P[1][2] - P[0][2]], v = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
            const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            return Math.abs(n[1]) / (Math.hypot(n[0], n[1], n[2]) || 1) < 0.25;
          };
          const touches = (b) => P.some((q) => q[0] >= b.x[0] && q[0] <= b.x[1] && q[2] >= b.z[0] && q[2] <= b.z[1] && q[1] >= b.y[0] && q[1] <= b.y[1]);
          if (!keepBoxes.some(inside) && boxes.some((b) => (b.touch ? touches(b) : inside(b) && !(b.flatOnly && upright())))) removed++;
          else keep.push(idx[t], idx[t + 1], idx[t + 2]);
        }
        indices.setArray(new Uint32Array(keep));
      }
    }
    console.log(`Cut     removed ${removed.toLocaleString()} triangles inside ${boxes.length} box${boxes.length === 1 ? "" : "es"}`);
  };
}

/**
 * --cut-clip: removes exactly what is inside each box, splitting the triangles that cross its faces
 * (the other cuts take or leave whole triangles, which leaves a ragged edge, or a torn wall where the
 * triangles are big). For a clean rectangular opening: a doorway, a window.
 */
const clipBoxes = boxesOf("cut-clip");
function clip(boxes) {
  return (doc) => {
    let split = 0, removed = 0;
    for (const mesh of doc.getRoot().listMeshes())
      for (const prim of mesh.listPrimitives()) {
        const indices = prim.getIndices();
        if (!indices) continue;
        const semantics = prim.listSemantics();
        const accessors = semantics.map((name) => prim.getAttribute(name));
        const sizes = accessors.map((a) => a.getElementSize());
        const pos = prim.getAttribute("POSITION");
        const n0 = pos.getCount();
        const extra = accessors.map(() => []); // attribute values of the vertices added by splitting
        const tmp = [0, 0, 0, 0];
        const P = (i) => (i < n0 ? pos.getElement(i, [0, 0, 0]) : extra[semantics.indexOf("POSITION")].slice((i - n0) * 3, (i - n0) * 3 + 3));
        let count = n0;
        const made = new Map(); // one new vertex per (edge, plane), shared by the triangles either side
        const between = (a, b, t, key) => {
          const k = `${Math.min(a, b)}_${Math.max(a, b)}_${key}`;
          if (made.has(k)) return made.get(k);
          accessors.forEach((acc, s) => {
            const read = (i) => (i < n0 ? [...acc.getElement(i, tmp)].slice(0, sizes[s]) : extra[s].slice((i - n0) * sizes[s], (i - n0 + 1) * sizes[s]));
            const va = read(a), vb = read(b);
            for (let c = 0; c < sizes[s]; c++) extra[s].push(va[c] + (vb[c] - va[c]) * t);
          });
          made.set(k, count);
          return count++;
        };
        /** Splits a convex polygon (vertex indices) by axis-aligned plane p[axis] = value. */
        const splitBy = (poly, axis, value, key) => {
          const below = [], above = [];
          for (let i = 0; i < poly.length; i++) {
            const a = poly[i], b = poly[(i + 1) % poly.length];
            const da = P(a)[axis] - value, db = P(b)[axis] - value;
            (da < 0 ? below : above).push(a);
            if ((da < 0) !== (db < 0)) {
              const v = between(a, b, da / (da - db), key);
              below.push(v); above.push(v);
            }
          }
          return [below, above];
        };
        let idx = indices.getArray();
        boxes.forEach((box, bi) => {
          const out = [];
          const lo = [box.x[0], box.y[0], box.z[0]], hi = [box.x[1], box.y[1], box.z[1]];
          for (let t = 0; t < idx.length; t += 3) {
            const tri = [idx[t], idx[t + 1], idx[t + 2]], pts = tri.map(P);
            // Entirely on one side of the box: untouched.
            if ([0, 1, 2].some((ax) => pts.every((q) => q[ax] <= lo[ax]) || pts.every((q) => q[ax] >= hi[ax]))) {
              out.push(...tri);
              continue;
            }
            let inside = tri, pieces = [];
            for (let ax = 0; ax < 3 && inside.length >= 3; ax++) {
              let part;
              [part, inside] = splitBy(inside, ax, lo[ax], `${bi}l${ax}`); // below the low face: outside
              if (part.length >= 3) pieces.push(part);
              if (inside.length < 3) break;
              [inside, part] = splitBy(inside, ax, hi[ax], `${bi}h${ax}`); // above the high face: outside
              if (part.length >= 3) pieces.push(part);
            }
            if (pieces.length) split++;
            else removed++;
            for (const poly of pieces) for (let k = 1; k + 1 < poly.length; k++) out.push(poly[0], poly[k], poly[k + 1]);
          }
          idx = out;
        });
        if (count > n0)
          accessors.forEach((acc, s) => {
            const all = new Float32Array(count * sizes[s]);
            for (let i = 0; i < n0; i++) {
              acc.getElement(i, tmp);
              for (let c = 0; c < sizes[s]; c++) all[i * sizes[s] + c] = tmp[c];
            }
            all.set(extra[s], n0 * sizes[s]);
            acc.setNormalized(false).setArray(all);
          });
        indices.setArray(new Uint32Array(idx));
      }
    console.log(`Clip    ${boxes.length} box${boxes.length === 1 ? "" : "es"}: ${removed.toLocaleString()} triangles removed, ${split.toLocaleString()} trimmed at the faces`);
  };
}

const maxEdge = flag("max-edge", 0);
const [ceilingEdge, ceilingFrom] = args.includes("--max-edge-ceiling") ? args[args.indexOf("--max-edge-ceiling") + 1].split(",").map(Number) : [0, Infinity];

/**
 * Removes stretched skins: triangles with an edge longer than `limit` metres that are neither upright
 * (a wall) nor level (a floor, ceiling or table top). Run before simplifying.
 */
function dropStretched(limit, highLimit = 0, highFrom = Infinity) {
  return (doc) => {
    let removed = 0;
    for (const mesh of doc.getRoot().listMeshes())
      for (const prim of mesh.listPrimitives()) {
        const indices = prim.getIndices();
        if (!indices) continue;
        const pos = prim.getAttribute("POSITION"), idx = indices.getArray(), keep = [];
        const a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
        let reach = limit;
        const far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > reach;
        for (let t = 0; t < idx.length; t += 3) {
          pos.getElement(idx[t], a); pos.getElement(idx[t + 1], b); pos.getElement(idx[t + 2], c);
          reach = highLimit > 0 && (a[1] + b[1] + c[1]) / 3 > highFrom ? highLimit : limit || Infinity;
          let stretched = false;
          if (far(a, b) || far(b, c) || far(c, a)) {
            const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
            const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
            const up = Math.abs(n[1]) / (Math.hypot(n[0], n[1], n[2]) || 1); // 0 = upright, 1 = level
            stretched = up > 0.25 && up < 0.85;
          }
          if (stretched) removed++;
          else keep.push(idx[t], idx[t + 1], idx[t + 2]);
        }
        indices.setArray(new Uint32Array(keep));
      }
    console.log(`Stretch removed ${removed.toLocaleString()} slanted triangles with an edge over ${limit} m${highLimit > 0 ? ` (${highLimit} m above ${highFrom} m)` : ""}`);
  };
}

const targetTriangles = flag("triangles", 120000);
const textureSize = flag("texture", 2048);

const countTriangles = (doc) => {
  let n = 0;
  for (const mesh of doc.getRoot().listMeshes())
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      n += (idx ? idx.getCount() : prim.getAttribute("POSITION").getCount()) / 3;
    }
  return n;
};
const mb = (path) => (statSync(path).size / 1024 / 1024).toFixed(1);

/**
 * Drops floating debris: pieces of mesh not connected to anything else and smaller than
 * `minShare` of all triangles. Vertices are joined by position, not index, because UV
 * seams split one surface into several index islands.
 */
function removeDebris(minShare) {
  return (doc) => {
    let removed = 0;
    for (const mesh of doc.getRoot().listMeshes())
      for (const prim of mesh.listPrimitives()) {
        const indices = prim.getIndices();
        if (!indices) continue;
        const idx = indices.getArray();
        const pos = prim.getAttribute("POSITION");
        const n = pos.getCount();
        const parent = new Int32Array(n).map((_, i) => i);
        const find = (i) => {
          while (parent[i] !== i) i = parent[i] = parent[parent[i]];
          return i;
        };
        const union = (a, b) => {
          a = find(a);
          b = find(b);
          if (a !== b) parent[a] = b;
        };
        const byPos = new Map();
        const v = [0, 0, 0];
        for (let i = 0; i < n; i++) {
          pos.getElement(i, v);
          const key = `${Math.round(v[0] * 1e4)},${Math.round(v[1] * 1e4)},${Math.round(v[2] * 1e4)}`;
          const seen = byPos.get(key);
          if (seen === undefined) byPos.set(key, i);
          else union(i, seen);
        }
        for (let t = 0; t < idx.length; t += 3) {
          union(idx[t], idx[t + 1]);
          union(idx[t], idx[t + 2]);
        }
        const size = new Map();
        for (let t = 0; t < idx.length; t += 3) {
          const r = find(idx[t]);
          size.set(r, (size.get(r) ?? 0) + 1);
        }
        const min = Math.max(20, (idx.length / 3) * minShare);
        const kept = [];
        for (let t = 0; t < idx.length; t += 3) {
          if (size.get(find(idx[t])) >= min) kept.push(idx[t], idx[t + 1], idx[t + 2]);
          else removed++;
        }
        indices.setArray(n > 65535 ? new Uint32Array(kept) : new Uint16Array(kept));
        compactPrimitive(prim);
      }
    console.log(`Debris  removed ${removed.toLocaleString()} floating triangles`);
  };
}

await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(input);

const before = countTriangles(doc);
const ratio = Math.min(1, targetTriangles / before);
console.log(`Input  ${input}: ${before.toLocaleString()} triangles (${mb(input)} MB)`);

await doc.transform(
  ...(cutBoxes.length ? [cut(cutBoxes)] : []),
  ...(clipBoxes.length ? [clip(clipBoxes)] : []),
  ...(maxEdge > 0 || ceilingEdge > 0 ? [dropStretched(maxEdge, ceilingEdge, ceilingFrom)] : []),
  weld(),
  removeDebris(flag("debris", 0.005)),
  // error is a fraction of the mesh's size; 1% lets the simplifier reach the target on noisy scans.
  simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01 }),
  textureCompress({ encoder: sharp, resize: [textureSize, textureSize], quality: 85 }),
  dedup(),
  prune(),
);

mkdirSync(dirname(output), { recursive: true });
await io.write(output, doc);
console.log(`Output ${output}: ${countTriangles(doc).toLocaleString()} triangles (${mb(output)} MB)`);
