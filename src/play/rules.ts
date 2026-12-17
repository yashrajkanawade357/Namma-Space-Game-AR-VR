/** The match's rules, kept apart from drawing and networking so they can be tested alone. */

export interface P3 {
  x: number;
  y: number;
  z: number;
}

export const BLASTER = {
  /** Health taken by a body hit; a head hit takes twice that. */
  damage: 14,
  headFactor: 2,
  /** Seconds between pulses. */
  interval: 0.11,
  magazine: 30,
  reload: 1.5,
  range: 60,
};

export const FULL_HEALTH = 100;
/** The first to this many knock-outs wins the round. */
export const FRAG_LIMIT = 10;
/** Seconds out of play after a knock-out. */
export const RESPAWN = 3;
/** Seconds the winner's banner stays up before the next round. */
export const ROUND_BREAK = 6;

/** A standing figure as the blaster sees it: a head ball over a body capsule, from the feet up. */
const HEAD = { height: 1.6, radius: 0.17 };
const BODY = { low: 0.3, high: 1.32, radius: 0.28 };

/**
 * Where a pulse from `o` along the unit direction `d` meets a figure standing at `feet`:
 * the distance along the pulse and whether it was the head. Null for a miss.
 */
export function rayFighter(o: P3, d: P3, feet: P3): { t: number; head: boolean } | null {
  let best: { t: number; head: boolean } | null = null;

  // Head: a ball.
  const hx = feet.x - o.x, hy = feet.y + HEAD.height - o.y, hz = feet.z - o.z;
  const along = hx * d.x + hy * d.y + hz * d.z;
  if (along > 0) {
    const off2 = hx * hx + hy * hy + hz * hz - along * along;
    if (off2 < HEAD.radius * HEAD.radius) best = { t: Math.max(0, along - Math.sqrt(HEAD.radius * HEAD.radius - off2)), head: true };
  }

  // Body: the closest approach of the pulse to the upright line from hips to shoulders.
  const span = BODY.high - BODY.low;
  const wx = o.x - feet.x, wy = o.y - (feet.y + BODY.low), wz = o.z - feet.z;
  const b = d.y * span, c = span * span, dd = d.x * wx + d.y * wy + d.z * wz, e = span * wy;
  const denom = c - b * b;
  let seg = denom > 1e-9 ? Math.min(1, Math.max(0, (e - b * dd) / denom)) : 0;
  let ray = seg * b - dd;
  if (ray < 0) {
    ray = 0;
    seg = Math.min(1, Math.max(0, e / c));
  }
  const gx = wx + ray * d.x, gy = wy + ray * d.y - seg * span, gz = wz + ray * d.z;
  const gap2 = gx * gx + gy * gy + gz * gz;
  if (gap2 < BODY.radius * BODY.radius) {
    const t = Math.max(0, ray - Math.sqrt(BODY.radius * BODY.radius - gap2));
    if (!best || t < best.t - 0.3) best = { t, head: false };
  }
  return best;
}

/** One peer runs the bots and calls the round: the one whose id sorts first. Everyone agrees without asking. */
export const hostOf = (ids: string[]) => ids.reduce((a, b) => (b < a ? b : a));

/** The spawn point farthest from every opponent, so nobody comes back in front of a blaster. */
export function pickSpawn<T extends P3>(spawns: T[], opponents: P3[], random = Math.random): T {
  if (!opponents.length) return spawns[Math.floor(random() * spawns.length)];
  let best = spawns[0];
  let bestGap = -1;
  for (const s of spawns) {
    let gap = Infinity;
    for (const o of opponents) gap = Math.min(gap, Math.hypot(s.x - o.x, s.z - o.z));
    // A little chance in it, so two players knocked out together do not land on one spot.
    gap *= 0.8 + random() * 0.4;
    if (gap > bestGap) {
      bestGap = gap;
      best = s;
    }
  }
  return best;
}

/** How often a bot's pulse lands, by distance in metres: dangerous up close, wild across the hall. */
export const botHitChance = (distance: number) => Math.min(0.5, Math.max(0.1, 0.56 - distance * 0.035));

/** Room codes leave out letters and digits that read alike (O and 0, I and 1). */
const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function roomCode(random = Math.random): string {
  let s = "";
  for (let i = 0; i < 4; i++) s += CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)];
  return s;
}

/** A steady colour for a player, from their id: the same on every screen. */
export function hueOf(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return h % 360;
}

/** The shorter way round from one heading to another, radians. */
export const turnTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
