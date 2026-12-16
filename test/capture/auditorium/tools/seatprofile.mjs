// Usage: node seatprofile.mjs <repo> <scan.glb> yawDeg tx,ty,tz  — the seating scan on the venue's grid: floor height along the hall, and where its risers stand
import { pathToFileURL } from "node:url"; import path from "node:path"; import { createRequire } from "node:module";
const [repo, file, yaw, move] = process.argv.slice(2); const req = createRequire(path.join(repo, "package.json")); const imp = (m) => import(pathToFileURL(req.resolve(m)).href);
const { NodeIO } = await imp("@gltf-transform/core"); const { ALL_EXTENSIONS } = await imp("@gltf-transform/extensions");
const doc = await new NodeIO().registerExtensions(ALL_EXTENSIONS).read(file); const a = Number(yaw) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), [tx, ty, tz] = move.split(",").map(Number);
const up = [], riser = [];
for (const node of doc.getRoot().listNodes()) { const mesh = node.getMesh(); if (!mesh) continue; const m = node.getWorldMatrix();
  for (const p of mesh.listPrimitives()) { const P = p.getAttribute("POSITION").getArray(), I = p.getIndices().getArray();
    const V = (i) => { const x = m[0]*P[i*3]+m[4]*P[i*3+1]+m[8]*P[i*3+2]+m[12], y = m[1]*P[i*3]+m[5]*P[i*3+1]+m[9]*P[i*3+2]+m[13], z = m[2]*P[i*3]+m[6]*P[i*3+1]+m[10]*P[i*3+2]+m[14]; return [c*x + s*z + tx, y + ty, -s*x + c*z + tz]; };
    for (let t = 0; t < I.length; t += 3) { const A = V(I[t]), B = V(I[t+1]), C = V(I[t+2]); const u = [B[0]-A[0], B[1]-A[1], B[2]-A[2]], w = [C[0]-A[0], C[1]-A[1], C[2]-A[2]];
      const n = [u[1]*w[2]-u[2]*w[1], u[2]*w[0]-u[0]*w[2], u[0]*w[1]-u[1]*w[0]], len = Math.hypot(...n); if (len < 1e-9) continue; const area = len / 2, ctr = [(A[0]+B[0]+C[0])/3, (A[1]+B[1]+C[1])/3, (A[2]+B[2]+C[2])/3];
      if (Math.abs(n[1]) / len > 0.9) up.push([...ctr, area]); else if (Math.abs(n[2]) / len > 0.85) riser.push([...ctr, area]); } } }
const pct = (arr, q) => { arr.sort((p, r) => p[0] - r[0]); const tot = arr.reduce((t, v) => t + v[1], 0); let acc = 0; for (const v of arr) { acc += v[1]; if (acc >= tot * q) return v[0]; } return NaN; };
for (const [name, x0, x1] of [["left third", -4.6, -1.5], ["middle", -1.5, 1.5], ["right third", 1.5, 4.6]]) {
  let line = "";
  for (let z = 1.0; z < 10.6; z += 0.2) { const f = up.filter((v) => v[0] > x0 && v[0] < x1 && v[2] >= z && v[2] < z + 0.2 && v[1] < 1.6).map((v) => [v[1], v[3]]); line += f.length > 4 ? pct(f, 0.2).toFixed(2).padStart(6) : "    --"; }
  console.log(name.padEnd(12), line);
}
let head = "            "; for (let z = 1.0; z < 10.6; z += 0.2) head += z.toFixed(1).padStart(6); console.log(head, " <- z");
// risers: upright faces looking along the hall, low down; where their area piles up along z
const hist = new Map(); for (const v of riser) { if (v[1] > 1.3 || Math.abs(v[0]) > 4.6) continue; const k = Math.round(v[2] / 0.1); hist.set(k, (hist.get(k) ?? 0) + v[3]); }
const L = [0, 0.16, 0.31, 0.37, 0.49, 0.59, 0.72, 0.82];
for (let k = 1; k < L.length; k++) { const h = new Map(); for (const v of riser) { if (Math.abs(v[0]) > 4.2 || v[1] < L[k - 1] + 0.015 || v[1] > L[k] - 0.015) continue; const b = Math.round(v[2] / 0.1); h.set(b, (h.get(b) ?? 0) + v[3]); }
  console.log(`riser ${k} (y ${L[k - 1]}..${L[k]}):`, [...h.entries()].sort((p, r) => r[1] - p[1]).slice(0, 5).map(([b, a]) => `${(b / 10).toFixed(1)}:${a.toFixed(2)}`).join("  ")); }
console.log("upright area by z (m2 per 0.1 m):", [...hist.entries()].sort((p, r) => p[0] - r[0]).filter((e) => e[1] > 0.12).map(([k, v]) => `${(k / 10).toFixed(1)}:${v.toFixed(2)}`).join("  "));
