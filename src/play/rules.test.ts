import { describe, expect, it } from "vitest";
import { botHitChance, hostOf, hueOf, pickSpawn, rayFighter, roomCode, turnTo } from "./rules";

const feet = { x: 0, y: 0, z: -10 };
const aim = (o: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }) => {
  const d = { x: to.x - o.x, y: to.y - o.y, z: to.z - o.z };
  const n = Math.hypot(d.x, d.y, d.z);
  return { x: d.x / n, y: d.y / n, z: d.z / n };
};

describe("a pulse against a standing figure", () => {
  const eye = { x: 0, y: 1.6, z: 0 };
  it("lands on the head when aimed at the head", () => {
    const hit = rayFighter(eye, aim(eye, { x: 0, y: 1.6, z: -10 }), feet);
    expect(hit?.head).toBe(true);
    expect(hit!.t).toBeCloseTo(10 - 0.17, 1);
  });
  it("lands on the body when aimed at the chest", () => {
    const hit = rayFighter(eye, aim(eye, { x: 0.1, y: 1.0, z: -10 }), feet);
    expect(hit?.head).toBe(false);
    expect(hit!.t).toBeGreaterThan(9.5);
    expect(hit!.t).toBeLessThan(10);
  });
  it("misses beside, above and behind", () => {
    expect(rayFighter(eye, aim(eye, { x: 0.6, y: 1.0, z: -10 }), feet)).toBeNull();
    expect(rayFighter(eye, aim(eye, { x: 0, y: 2.1, z: -10 }), feet)).toBeNull();
    expect(rayFighter(eye, { x: 0, y: 0, z: 1 }, feet)).toBeNull();
  });
  it("works from a raised floor, looking down", () => {
    const high = { x: 3, y: 2.6, z: -2 };
    expect(rayFighter(high, aim(high, { x: 0, y: 0.9, z: -10 }), feet)?.head).toBe(false);
  });
});

describe("the room", () => {
  it("agrees on one host whatever order the ids come in", () => {
    expect(hostOf(["m", "c", "x"])).toBe("c");
    expect(hostOf(["x", "m", "c"])).toBe("c");
  });
  it("brings a player back far from the others", () => {
    const spawns = [{ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 30, y: 0, z: 0 }];
    expect(pickSpawn(spawns, [{ x: 1, y: 0, z: 0 }], () => 0.5)).toBe(spawns[2]);
    expect(spawns).toContain(pickSpawn(spawns, []));
  });
  it("makes four-letter codes without look-alike letters", () => {
    for (let i = 0; i < 50; i++) expect(roomCode()).toMatch(/^[A-HJ-NP-Z2-9]{4}$/);
  });
  it("gives a player one colour everywhere", () => {
    expect(hueOf("abc")).toBe(hueOf("abc"));
    expect(hueOf("abc")).toBeLessThan(360);
  });
  it("makes bots better up close than across the hall", () => {
    expect(botHitChance(2)).toBeGreaterThan(botHitChance(12));
    expect(botHitChance(40)).toBeGreaterThan(0);
  });
  it("turns the short way round", () => {
    expect(turnTo(3, -3)).toBeCloseTo(2 * Math.PI - 6, 5);
  });
});
