/**
 * Keeping track of where a visitor is when the device cannot say (Safari on an iPad or iPhone gives only its turning,
 * and steps are counted): the pieces that take the guesswork out of it.
 */
export interface P2 {
  x: number;
  z: number;
}
export interface P3 extends P2 {
  y: number;
}

/**
 * One step along the route. A visitor following the guide walks the line it draws, so while they face roughly along it
 * (within `within` radians) the step is taken along the line itself, round its corners, and not along the device's own
 * heading, which drifts. Returns where the step ends and the line's direction there; null when they are facing away
 * from the route (looking round, or going their own way), and the heading should be believed.
 */
export function railStep(heading: P2, route: P3[], distance: number, within = 1.05): { point: P3; dir: P2 } | null {
  if (route.length < 2 || distance <= 0) return null;
  // the line's direction a little ahead, so a short first piece or a corner underfoot does not decide it
  const ahead = along(route, Math.max(distance, 1.2));
  const dx = ahead.x - route[0].x, dz = ahead.z - route[0].z, d = Math.hypot(dx, dz);
  if (d < 1e-3) return null;
  const dir = { x: dx / d, z: dz / d };
  const h = Math.hypot(heading.x, heading.z) || 1;
  if (Math.acos(Math.max(-1, Math.min(1, (dir.x * heading.x + dir.z * heading.z) / h))) > within) return null;
  return { point: along(route, distance), dir };
}

/** The point a distance along a line of points from its start (its end, if the line is shorter). */
export function along(route: P3[], distance: number): P3 {
  let left = distance;
  for (let i = 0; i + 1 < route.length; i++) {
    const a = route[i], b = route[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= len && len > 0) {
      const t = left / len;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
    }
    left -= len;
  }
  return { ...route[route.length - 1] };
}

/** What is left of a line of points after walking a distance along it: from the point reached to its end. */
export function rest(route: P3[], distance: number): P3[] {
  let left = distance;
  for (let i = 0; i + 1 < route.length; i++) {
    const a = route[i], b = route[i + 1], len = Math.hypot(b.x - a.x, b.z - a.z);
    if (left < len) return [along([a, b], left), ...route.slice(i + 1)];
    left -= len;
  }
  return [{ ...route[route.length - 1] }];
}

/** The smallest turn from angle a to angle b, radians, in (-pi, pi]. */
export function turnBetween(a: number, b: number): number {
  let d = (b - a) % (2 * Math.PI);
  if (d > Math.PI) d -= 2 * Math.PI;
  if (d <= -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * A compass reading that can be trusted: the mean of the last readings, in degrees, if there are enough of them and they
 * agree. Indoors a compass swings near steel and loudspeakers; a reading that is still swinging is not used.
 */
export function steadyHeading(readings: { h: number; t: number }[], now: number, span = 1500): number | null {
  const recent = readings.filter((r) => now - r.t <= span);
  if (recent.length < 5) return null;
  let sx = 0, sy = 0;
  for (const r of recent) {
    sx += Math.cos((r.h * Math.PI) / 180);
    sy += Math.sin((r.h * Math.PI) / 180);
  }
  if (Math.hypot(sx, sy) / recent.length < 0.985) return null; // spread of more than about ten degrees
  return ((Math.atan2(sy, sx) * 180) / Math.PI + 360) % 360;
}

/** The tagged place nearest a point. */
export function nearestPlace<T extends { position: [number, number, number] }>(places: T[], p: P2): T | null {
  let best: T | null = null, bestD = Infinity;
  for (const q of places) {
    const d = Math.hypot(q.position[0] - p.x, q.position[2] - p.z);
    if (d < bestD) [best, bestD] = [q, d];
  }
  return best;
}
