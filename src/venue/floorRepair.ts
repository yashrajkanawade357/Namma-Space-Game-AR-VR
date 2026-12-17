import { Float32BufferAttribute, type BufferGeometry } from "three";

// Rasterise near-flat floor triangles only. Patch isolated missing samples in
// the physical mesh, never grow the mask recursively or bridge a larger void.
export function repairFloor(geometry: BufferGeometry) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const step = 0.06;
  const width = Math.ceil((max.x-min.x)/step);
  const depth = Math.ceil((max.z-min.z)/step);
  if (width * depth > 3000000) return;
  const mask = new Uint8Array(width * depth);
  const pos = geometry.getAttribute("position");
  let budget = 20000000;
  for (let i = 0; i < pos.count; i += 3) {
    if (Math.max(Math.abs(pos.getY(i)),Math.abs(pos.getY(i+1)),Math.abs(pos.getY(i+2))) > 0.025) continue;
    const ax = (pos.getX(i)-min.x)/step, az = (pos.getZ(i)-min.z)/step;
    const bx = (pos.getX(i+1)-min.x)/step, bz = (pos.getZ(i+1)-min.z)/step;
    const cx = (pos.getX(i+2)-min.x)/step, cz = (pos.getZ(i+2)-min.z)/step;
    const det = (bx-ax)*(cz-az)-(bz-az)*(cx-ax);
    if (Math.abs(det) < 1e-8) continue;
    const x0 = Math.floor(Math.min(ax,bx,cx)), x1 = Math.ceil(Math.max(ax,bx,cx));
    const z0 = Math.floor(Math.min(az,bz,cz)), z1 = Math.ceil(Math.max(az,bz,cz));
    budget -= (x1-x0)*(z1-z0);
    if (budget < 0) return;
    for (let z = z0; z < z1; z++) for (let x = x0; x < x1; x++) {
      const dx = x + 0.5 - ax, dz = z + 0.5 - az;
      const u = (dx*(cz-az)-dz*(cx-ax))/det;
      const v = (dz*(bx-ax)-dx*(bz-az))/det;
      if (u >= -1e-6 && v >= -1e-6 && u+v <= 1.000001) mask[z*width+x] = 1;
    }
  }
  const patches: number[] = [];
  const neighbors = [-width-1,-width,-width+1,-1,1,width-1,width,width+1];
  for (let z = 1; z < depth-1; z++) for (let x = 1; x < width-1; x++) {
    const index = z*width+x;
    if (mask[index] || !neighbors.every(offset => mask[index+offset])) continue;
    const l = min.x+x*step, r = l+step, t = min.z+z*step, b = t+step;
    patches.push(l,0,t, l,0,b, r,0,t, r,0,t, l,0,b, r,0,b);
  }
  if (!patches.length) return;
  const data = new Float32Array(pos.count*3 + patches.length);
  data.set(pos.array);
  data.set(patches, pos.count*3);
  geometry.setAttribute("position", new Float32BufferAttribute(data,3));
  geometry.computeBoundingBox();
}
