#!/usr/bin/env node
// Stitches a second scan (e.g. a corridor) onto a first one (e.g. a lobby) into one multi-room GLB.
//
//   node pipeline/stitch-scans.mjs <base.glb> <add.glb> <out.glb> [--hint x,z,yawDeg] [--radius 4]
//   node pipeline/stitch-scans.mjs <base.glb> <add.glb> <out.glb> --anchor ax,az --at x,z --yaw deg
//   node pipeline/stitch-scans.mjs <best.glb> <second.glb> <out.glb> --fill-gaps 0.1   (same room scanned twice)
// Extras: --refine snaps a placement (found or given) onto the surfaces both scans share;
//         --floor-base y / --floor-add y set a scan's floor height by hand (scans with stairs);
//         --cut x0,z0,x1,z1,y0,y1 removes that box from the base scan first (a door that was closed
//         in the base scan and open in the added one; several boxes separated by ";").
//
// Both scans come off the phone Y-up in metres, so only the floor height, a turn about the vertical
// and a shift along the floor are unknown. The script:
//   1. finds each scan's floor (the biggest upward-facing surface low in the scan) and puts it at y = 0;
//   2. samples wall points at body height (0.3-1.8 m) from both, the outline a floor plan would show;
//   3. tries every heading in 2° steps and every shift on a 25 cm grid, scoring how many of the second
//      scan's wall points land on the first scan's walls (they only need to overlap in part: a shared
//      doorway or a strip of the same room);
//   4. refines the best fit to 0.25° and 1 cm, then merges both into one GLB, floor at y = 0.
// --hint narrows the search to around a rough placement (metres and degrees in the base scan's frame),
// for scans that overlap too little to match on their own.
import { NodeIO } from "@gltf-transform/core";
import { clearNodeTransform, mergeDocuments, unpartition } from "@gltf-transform/functions";
import sharp from "sharp";
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i === -1 ? undefined : args[i + 1];
};
const [baseFile, addFile, outFile] = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
if (!baseFile || !addFile || !outFile) {
  console.error("Usage: node pipeline/stitch-scans.mjs <base.glb> <add.glb> <out.glb> [--hint x,z,yawDeg] [--radius 4]");
  process.exit(1);
}
const hint = opt("hint")?.split(",").map(Number);
const radius = Number(opt("radius") ?? 4);

const io = new NodeIO();

/** All triangles of a document in world space, as a flat Float32Array (9 numbers per triangle). */
function triangles(doc) {
  const out = [];
  const v = new THREE.Vector3();
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = new THREE.Matrix4().fromArray(node.getWorldMatrix());
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      const idx = prim.getIndices()?.getArray();
      const n = idx ? idx.length : pos.getCount();
      const e = [0, 0, 0];
      for (let i = 0; i < n; i++) {
        pos.getElement(idx ? idx[i] : i, e);
        v.fromArray(e).applyMatrix4(m);
        out.push(v.x, v.y, v.z);
      }
    }
  }
  return new Float32Array(out);
}

/** Floor height: the area-weighted peak of upward-facing triangles in the lower half of the scan. */
function floorHeight(T) {
  const bins = new Map();
  const ys = [];
  for (let i = 0; i < T.length; i += 9) ys.push((T[i + 1] + T[i + 4] + T[i + 7]) / 3);
  const sorted = [...ys].sort((a, b) => a - b);
  const mid = sorted[Math.floor(sorted.length / 2)];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < T.length; i += 9) {
    a.fromArray(T, i); b.fromArray(T, i + 3); c.fromArray(T, i + 6);
    n.crossVectors(b.clone().sub(a), c.clone().sub(a));
    const area = n.length() / 2;
    if (!area) continue;
    if (Math.abs(n.y / (2 * area)) < 0.9) continue; // only (nearly) horizontal surfaces
    const y = (a.y + b.y + c.y) / 3;
    if (y > mid) continue;
    const k = Math.round(y / 0.02);
    bins.set(k, (bins.get(k) ?? 0) + area);
  }
  let best = 0, bestArea = -1;
  for (const [k, area] of bins) if (area > bestArea) [best, bestArea] = [k, area];
  return best * 0.02;
}

/** Wall points at body height, sampled evenly by area (about one per `spacing` metres along walls). */
function wallPoints(T, floor, spacing = 0.02, max = 80000) {
  const pts = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
  let budget = 0;
  for (let i = 0; i < T.length; i += 9) {
    a.fromArray(T, i); b.fromArray(T, i + 3); c.fromArray(T, i + 6);
    n.crossVectors(b.clone().sub(a), c.clone().sub(a));
    const area = n.length() / 2;
    if (!area || Math.abs(n.y / (2 * area)) > 0.35) continue; // vertical-ish surfaces only
    const y = (a.y + b.y + c.y) / 3 - floor;
    if (y < 0.3 || y > 1.8) continue;
    budget += area / (spacing * 1.5); // wall height band is 1.5 m; one point per spacing of wall length
    while (budget >= 1) {
      budget -= 1;
      let u = Math.random(), w = Math.random();
      if (u + w > 1) [u, w] = [1 - u, 1 - w];
      pts.push(a.x + u * (b.x - a.x) + w * (c.x - a.x), a.z + u * (b.z - a.z) + w * (c.z - a.z));
    }
  }
  // Thin to the cap, keeping an even spread.
  if (pts.length / 2 > max) {
    const keep = [];
    const step = pts.length / 2 / max;
    for (let k = 0; k < max; k++) keep.push(pts[Math.floor(k * step) * 2], pts[Math.floor(k * step) * 2 + 1]);
    return new Float32Array(keep);
  }
  return new Float32Array(pts);
}

/** Distance (metres) from every cell of a 5 cm grid to the nearest base wall point (two-pass chamfer). */
function distanceField(P, cell = 0.05, margin = radius + 1) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < P.length; i += 2) {
    minX = Math.min(minX, P[i]); maxX = Math.max(maxX, P[i]);
    minZ = Math.min(minZ, P[i + 1]); maxZ = Math.max(maxZ, P[i + 1]);
  }
  minX -= margin; minZ -= margin; maxX += margin; maxZ += margin;
  const W = Math.ceil((maxX - minX) / cell), H = Math.ceil((maxZ - minZ) / cell);
  const D = new Float32Array(W * H).fill(1e9);
  for (let i = 0; i < P.length; i += 2) D[Math.floor((P[i + 1] - minZ) / cell) * W + Math.floor((P[i] - minX) / cell)] = 0;
  const d1 = cell, d2 = cell * Math.SQRT2;
  for (let z = 0; z < H; z++) for (let x = 0; x < W; x++) {
    const o = z * W + x;
    let v = D[o];
    if (x > 0) v = Math.min(v, D[o - 1] + d1);
    if (z > 0) {
      v = Math.min(v, D[o - W] + d1);
      if (x > 0) v = Math.min(v, D[o - W - 1] + d2);
      if (x < W - 1) v = Math.min(v, D[o - W + 1] + d2);
    }
    D[o] = v;
  }
  for (let z = H - 1; z >= 0; z--) for (let x = W - 1; x >= 0; x--) {
    const o = z * W + x;
    let v = D[o];
    if (x < W - 1) v = Math.min(v, D[o + 1] + d1);
    if (z < H - 1) {
      v = Math.min(v, D[o + W] + d1);
      if (x < W - 1) v = Math.min(v, D[o + W + 1] + d2);
      if (x > 0) v = Math.min(v, D[o + W - 1] + d2);
    }
    D[o] = v;
  }
  return {
    at(x, z) {
      const ix = Math.floor((x - minX) / cell), iz = Math.floor((z - minZ) / cell);
      return ix < 0 || iz < 0 || ix >= W || iz >= H ? 1e9 : D[iz * W + ix];
    },
    bounds: { minX: minX + margin, maxX: maxX - margin, minZ: minZ + margin, maxZ: maxZ - margin },
  };
}

/** Fraction of points (rotated by yaw about the origin, then shifted) lying within `tol` of a base wall. */
function score(field, P, yaw, tx, tz, tol, stride = 1) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  let hit = 0, n = 0;
  for (let i = 0; i < P.length; i += 2 * stride) {
    const x = P[i], z = P[i + 1];
    if (field.at(c * x + s * z + tx, -s * x + c * z + tz) < tol) hit++;
    n++;
  }
  return hit / n;
}

// --- 1. Read both scans and level them -------------------------------------------------------------
const base = await io.read(baseFile);
const add = await io.read(addFile);
let TB = triangles(base);
const TA = triangles(add);
// --floor-base / --floor-add give a floor height by hand, for scans with two levels (stairs) where the
// biggest flat surface is not the floor the scans share.
const floorB = opt("floor-base") !== undefined ? Number(opt("floor-base")) : floorHeight(TB);
const floorA = opt("floor-add") !== undefined ? Number(opt("floor-add")) : floorHeight(TA);
console.log(`Base  ${baseFile}: ${(TB.length / 9).toLocaleString()} triangles, floor at y = ${floorB.toFixed(2)}`);
console.log(`Add   ${addFile}: ${(TA.length / 9).toLocaleString()} triangles, floor at y = ${floorA.toFixed(2)}`);

// Manual placement for scans that don't overlap (a room behind a door): --anchor is a point in the
// added scan's own coordinates (e.g. its door), --at where it should land in the base scan, --yaw the turn.
const anchor = opt("anchor")?.split(",").map(Number);
const at = opt("at")?.split(",").map(Number);
let fit, cx, cz;
if (anchor && at && opt("yaw") !== undefined) {
  [cx, cz] = anchor;
  fit = { deg: Number(opt("yaw")), tx: at[0], tz: at[1], fine: NaN };
  console.log(`Place (${cx}, ${cz}) of the added scan at (${fit.tx}, ${fit.tz}), turned ${fit.deg}°`);
} else {
  // --- 2. Wall outlines ----------------------------------------------------------------------------------
  const PB = wallPoints(TB, floorB);
  let PA = wallPoints(TA, floorA, 0.03, 6000);
  // Centre the added scan's outline so a turn happens about its middle.
  cx = 0;
    cz = 0;
  for (let i = 0; i < PA.length; i += 2) { cx += PA[i]; cz += PA[i + 1]; }
  cx /= PA.length / 2; cz /= PA.length / 2;
  PA = PA.map((v, i) => (i % 2 ? v - cz : v - cx));
  const field = distanceField(PB);
  console.log(`Walls ${(PB.length / 2).toLocaleString()} base points, ${(PA.length / 2).toLocaleString()} added points`);

  // --- 3. Coarse search ------------------------------------------------------------------------------------
  const t0 = Date.now();
  const { minX, maxX, minZ, maxZ } = field.bounds;
  const candidates = [];
  const yawRange = hint ? [hint[2] - 30, hint[2] + 30] : [0, 358];
  for (let deg = yawRange[0]; deg <= yawRange[1]; deg += 2) {
    const yaw = THREE.MathUtils.degToRad(deg);
    let best = { s: -1 };
    const xs = hint ? [hint[0] - radius, hint[0] + radius] : [minX - radius, maxX + radius];
    const zs = hint ? [hint[1] - radius, hint[1] + radius] : [minZ - radius, maxZ + radius];
    for (let tx = xs[0]; tx <= xs[1]; tx += 0.25)
      for (let tz = zs[0]; tz <= zs[1]; tz += 0.25) {
        const s = score(field, PA, yaw, tx, tz, 0.2, 12);
        if (s > best.s) best = { s, deg, tx, tz };
      }
    candidates.push(best);
  }
  candidates.sort((a, b) => b.s - a.s);
  console.log(`Search ${((Date.now() - t0) / 1000).toFixed(1)} s; best headings:`, candidates.slice(0, 4).map((c) => `${c.deg}° ${(c.s * 100).toFixed(0)}%`).join(", "));

  // --- 4. Refine the best few, keep the winner -------------------------------------------------------------
  fit = null;
  for (const c0 of candidates.slice(0, 4)) {
    let c = { ...c0 };
    for (const [dDeg, dT, tol] of [[1, 0.1, 0.12], [0.25, 0.02, 0.06], [0.1, 0.01, 0.04]]) {
      let best = { ...c, s: score(field, PA, THREE.MathUtils.degToRad(c.deg), c.tx, c.tz, tol) };
      for (let deg = c.deg - 4 * dDeg; deg <= c.deg + 4 * dDeg + 1e-9; deg += dDeg)
        for (let tx = c.tx - 5 * dT; tx <= c.tx + 5 * dT + 1e-9; tx += dT)
          for (let tz = c.tz - 5 * dT; tz <= c.tz + 5 * dT + 1e-9; tz += dT) {
            const s = score(field, PA, THREE.MathUtils.degToRad(deg), tx, tz, tol, 2);
            if (s > best.s) best = { deg, tx, tz, s };
          }
      c = best;
    }
    c.fine = score(field, PA, THREE.MathUtils.degToRad(c.deg), c.tx, c.tz, 0.05);
    if (!fit || c.fine > fit.fine) fit = c;
  }
  const second = candidates.find((c) => Math.abs(((c.deg - fit.deg + 540) % 360) - 180) > 20);
  console.log(
    `Fit   heading ${fit.deg.toFixed(2)}°, shift (${fit.tx.toFixed(2)}, ${fit.tz.toFixed(2)}) m: ` +
      `${(fit.fine * 100).toFixed(0)}% of the added walls sit within 5 cm of the base walls` +
      (second ? ` (next-best heading ${second.deg}° only ${(second.s * 100).toFixed(0)}% at 20 cm)` : ""),
  );
  if (fit.fine < 0.15) console.warn("  ! Weak overlap: check the result in the viewer, or pass --hint x,z,yawDeg.");
}

// --refine: the placement so far is good to a few centimetres at best (a hand-given one, less). Snap it
// onto the surfaces the two scans share: pair points on the added scan's walls and furniture with the
// nearest base surface, solve the turn and shift that brings the pairs together, repeat with a tighter
// reach. Floors stay at y = 0, so only heading and position move.
const baseLevel = new THREE.Matrix4().makeTranslation(0, -floorB, 0);
const baseSurface = () => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(TB.slice(), 3));
  geometry.applyMatrix4(baseLevel);
  return new MeshBVH(geometry);
};
if (args.includes("--refine")) {
  const bvh = baseSurface();
  // Points on the added scan's upright surfaces (floors and ceilings say nothing about position).
  const pts = [];
  {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3();
    for (let i = 0; i < TA.length; i += 9) {
      a.fromArray(TA, i); b.fromArray(TA, i + 3); c.fromArray(TA, i + 6);
      n.crossVectors(b.clone().sub(a), c.clone().sub(a));
      const area = n.length() / 2;
      if (!area || Math.abs(n.y / (2 * area)) > 0.5) continue;
      const y = (a.y + b.y + c.y) / 3 - floorA;
      if (y < 0.1 || y > 2.3) continue;
      pts.push([(a.x + b.x + c.x) / 3, y, (a.z + b.z + c.z) / 3, n.x / (2 * area), n.z / (2 * area)]);
    }
  }
  const stride = Math.max(1, Math.floor(pts.length / 40000));
  const sample = pts.filter((_, i) => i % stride === 0);
  // Current placement as p' = R(yaw) (p - anchor) + at, with three's Y-rotation convention.
  let deg = fit.deg, tx = fit.tx, tz = fit.tz;
  const place = (p, out) => {
    const r = THREE.MathUtils.degToRad(deg), co = Math.cos(r), si = Math.sin(r), x = p[0] - cx, z = p[2] - cz;
    return out.set(x * co + z * si + tx, p[1], -x * si + z * co + tz);
  };
  const v = new THREE.Vector3(), hit = {};
  // The two faces of one wall are 10-20 cm apart and belong to different rooms: only pair surfaces
  // that face the same way.
  const basePos = bvh.geometry.attributes.position, baseIndex = bvh.geometry.index;
  const fa = new THREE.Vector3(), fb = new THREE.Vector3(), fc = new THREE.Vector3(), fn = new THREE.Vector3();
  const sameFacing = (p) => {
    const i = hit.faceIndex * 3;
    fa.fromBufferAttribute(basePos, baseIndex ? baseIndex.getX(i) : i);
    fb.fromBufferAttribute(basePos, baseIndex ? baseIndex.getX(i + 1) : i + 1);
    fc.fromBufferAttribute(basePos, baseIndex ? baseIndex.getX(i + 2) : i + 2);
    fn.crossVectors(fb.sub(fa), fc.sub(fa)).normalize();
    const r = THREE.MathUtils.degToRad(deg), co = Math.cos(r), si = Math.sin(r);
    return (p[3] * co + p[4] * si) * fn.x + (-p[3] * si + p[4] * co) * fn.z > 0.5;
  };
  let pairs = 0, rms = NaN;
  for (const reach of [0.4, 0.3, 0.25, 0.2, 0.15, 0.12, 0.1, 0.08, 0.08, 0.06, 0.06, 0.05, 0.05]) {
    let n = 0, px = 0, pz = 0, qx = 0, qz = 0;
    const P = [], Q = [];
    for (const p of sample) {
      place(p, v);
      if (!bvh.closestPointToPoint(v, hit, 0, reach) || !sameFacing(p)) continue;
      P.push(v.x, v.z); Q.push(hit.point.x, hit.point.z);
      px += v.x; pz += v.z; qx += hit.point.x; qz += hit.point.z; n++;
    }
    if (n < 200) break;
    px /= n; pz /= n; qx /= n; qz /= n;
    let sxx = 0, sxz = 0, err = 0;
    for (let i = 0; i < P.length; i += 2) {
      const ax = P[i] - px, az = P[i + 1] - pz, bx = Q[i] - qx, bz = Q[i + 1] - qz;
      sxx += ax * bx + az * bz; sxz += ax * bz - az * bx;
      err += (P[i] - Q[i]) ** 2 + (P[i + 1] - Q[i + 1]) ** 2;
    }
    // Counter-clockwise angle phi in the (x, z) plane is a turn of -phi about Y.
    const phi = Math.atan2(sxz, sxx), co = Math.cos(phi), si = Math.sin(phi);
    // New placement = D . old, with D(p) = Rccw(phi) (p - pm) + qm; apply it to the anchor's landing point.
    const ax = tx - px, az = tz - pz;
    tx = ax * co - az * si + qx;
    tz = ax * si + az * co + qz;
    deg -= THREE.MathUtils.radToDeg(phi);
    pairs = n; rms = Math.sqrt(err / n);
  }
  console.log(`Refine heading ${fit.deg.toFixed(2)}° -> ${deg.toFixed(2)}°, landing (${fit.tx.toFixed(2)}, ${fit.tz.toFixed(2)}) -> (${tx.toFixed(2)}, ${tz.toFixed(2)}); ${pairs.toLocaleString()} of ${sample.length.toLocaleString()} sampled points lie on shared surfaces, ${(rms * 100).toFixed(1)} cm apart on average`);
  if (pairs < 500) console.warn("  ! Very little shared surface: check the result in the viewer.");
  fit = { ...fit, deg, tx, tz };
}

// --cut: boxes of the base scan to remove before merging, in its levelled frame (floor at y = 0).
for (const box of (opt("cut") ?? "").split(";").filter(Boolean)) {
  const [x0, z0, x1, z1, y0 = -1, y1 = 5] = box.split(",").map(Number);
  const v = new THREE.Vector3(), e = [0, 0, 0];
  let cut = 0;
  for (const node of base.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = baseLevel.clone().multiply(new THREE.Matrix4().fromArray(node.getWorldMatrix()));
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION"), indices = prim.getIndices();
      if (!indices) continue;
      const idx = indices.getArray(), keep = [];
      for (let t = 0; t < idx.length; t += 3) {
        let x = 0, y = 0, z = 0;
        for (let k = 0; k < 3; k++) {
          v.fromArray(pos.getElement(idx[t + k], e)).applyMatrix4(m);
          x += v.x / 3; y += v.y / 3; z += v.z / 3;
        }
        if (x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && z >= Math.min(z0, z1) && z <= Math.max(z0, z1) && y >= y0 && y <= y1) cut++;
        else keep.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      indices.setArray(new Uint32Array(keep));
    }
  }
  console.log(`Cut   ${cut.toLocaleString()} triangles of the base scan inside (${x0}, ${z0})-(${x1}, ${z1}), y ${y0}-${y1}`);
  // The cut region must not count as base surface when deciding what the added scan brings.
  const kept = [];
  for (let i = 0; i < TB.length; i += 9) {
    const x = (TB[i] + TB[i + 3] + TB[i + 6]) / 3, y = (TB[i + 1] + TB[i + 4] + TB[i + 7]) / 3 - floorB, z = (TB[i + 2] + TB[i + 5] + TB[i + 8]) / 3;
    if (!(x >= Math.min(x0, x1) && x <= Math.max(x0, x1) && z >= Math.min(z0, z1) && z <= Math.max(z0, z1) && y >= y0 && y <= y1)) for (let k = 0; k < 9; k++) kept.push(TB[i + k]);
  }
  TB = new Float32Array(kept);
}

// --- 5. Merge: base floor to y = 0, added scan turned, shifted and floored onto it --------------------
const yaw = THREE.MathUtils.degToRad(fit.deg);
// add' = T(fit) · R(yaw) · T(-centre, -floorA)
const addMatrix = new THREE.Matrix4()
  .makeTranslation(fit.tx, 0, fit.tz)
  .multiply(new THREE.Matrix4().makeRotationY(yaw))
  .multiply(new THREE.Matrix4().makeTranslation(-cx, -floorA, -cz));
const baseMatrix = new THREE.Matrix4().makeTranslation(0, -floorB, 0);

function wrapScene(doc, scene, name, matrix) {
  const root = doc.createNode(name).setMatrix(matrix.toArray());
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    root.addChild(child);
  }
  scene.addChild(root);
  return root;
}
// --fill-gaps: two scans of the SAME space. Keep the base scan whole and take from the added scan only
// what the base is missing (triangles further than this from every base surface), so the same wall is
// never there twice, a few centimetres apart.
const fillGaps = opt("fill-gaps") === undefined ? null : Number(opt("fill-gaps")) || 0.1;
if (fillGaps) {
  const bvh = baseSurface();
  const v = new THREE.Vector3(), hit = {};
  let kept = 0, dropped = 0;
  for (const node of add.getRoot().listNodes()) {
    const mesh = node.getMesh();
    if (!mesh) continue;
    const m = addMatrix.clone().multiply(new THREE.Matrix4().fromArray(node.getWorldMatrix()));
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute("POSITION");
      const indices = prim.getIndices();
      if (!indices) continue;
      const far = new Uint8Array(pos.getCount()), e = [0, 0, 0];
      for (let i = 0; i < pos.getCount(); i++) {
        v.fromArray(pos.getElement(i, e)).applyMatrix4(m);
        far[i] = bvh.closestPointToPoint(v, hit, 0, fillGaps) ? 0 : 1;
      }
      const idx = indices.getArray(), keep = [];
      for (let t = 0; t < idx.length; t += 3) {
        // A triangle stays only if all of it is new: one corner on a base surface means it overlaps.
        if (far[idx[t]] && far[idx[t + 1]] && far[idx[t + 2]]) keep.push(idx[t], idx[t + 1], idx[t + 2]);
      }
      kept += keep.length / 3; dropped += (idx.length - keep.length) / 3;
      indices.setArray(new Uint32Array(keep));
    }
  }
  // The added scan now covers only a few patches, so its texture doesn't need its full size.
  const gapTexture = Number(opt("gap-texture") ?? 2048);
  for (const texture of add.getRoot().listTextures()) {
    const size = texture.getSize();
    if (!size || Math.max(...size) <= gapTexture) continue;
    texture.setImage(new Uint8Array(await sharp(texture.getImage()).resize(gapTexture, gapTexture, { fit: "inside" }).jpeg({ quality: 88 }).toBuffer())).setMimeType("image/jpeg");
  }
  console.log(`Gaps  kept ${kept.toLocaleString()} triangles of the added scan that the base lacks (over ${fillGaps * 100} cm from it), dropped ${dropped.toLocaleString()} it already has`);
}

const baseScene = base.getRoot().getDefaultScene() ?? base.getRoot().listScenes()[0];
wrapScene(base, baseScene, "base-scan", baseMatrix);
const addScene = add.getRoot().getDefaultScene() ?? add.getRoot().listScenes()[0];
wrapScene(add, addScene, "added-scan", addMatrix);
mergeDocuments(base, add);
// mergeDocuments brings the second file's scene along; move its contents into the first scene.
for (const scene of base.getRoot().listScenes()) {
  if (scene === baseScene) continue;
  for (const child of scene.listChildren()) {
    scene.removeChild(child);
    baseScene.addChild(child);
  }
  scene.dispose();
}
base.getRoot().setDefaultScene(baseScene);
// Bake every node's transform into its vertices, so later steps (clean-mesh, fill-holes) see one frame.
// clearNodeTransform pushes a node's transform down into its children and mesh, so go top-down.
const bake = (node) => {
  clearNodeTransform(node);
  node.listChildren().forEach(bake);
};
baseScene.listChildren().forEach(bake);
await base.transform(unpartition()); // a GLB holds a single binary buffer
await io.write(outFile, base);

const T = triangles(base);
let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
for (let i = 0; i < T.length; i += 3) {
  lo = [Math.min(lo[0], T[i]), Math.min(lo[1], T[i + 2])];
  hi = [Math.max(hi[0], T[i]), Math.max(hi[1], T[i + 2])];
}
console.log(`Wrote ${outFile}: ${(T.length / 9).toLocaleString()} triangles, ${(hi[0] - lo[0]).toFixed(1)} m × ${(hi[1] - lo[1]).toFixed(1)} m, floor at y = 0`);
console.log(`Added-scan transform (for the record): heading ${fit.deg.toFixed(2)}°, origin moved to (${fit.tx.toFixed(2)}, 0, ${fit.tz.toFixed(2)})`);
