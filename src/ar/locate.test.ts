import { describe, expect, it } from "vitest";
import { along, nearestPlace, railStep, rest, steadyHeading, turnBetween } from "./locate";

const route = [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -4 }, { x: 3, y: 0.5, z: -4 }];

describe("AR guide: keeping track of the visitor", () => {
  it("takes a step along the route while the visitor faces roughly along it, whatever the drifted heading says", () => {
    const drifted = { x: Math.sin(0.5), z: -Math.cos(0.5) }; // 29 degrees off the line
    const s = railStep(drifted, route, 0.62)!;
    expect(s.point.x).toBeCloseTo(0);
    expect(s.point.z).toBeCloseTo(-0.62);
    expect(s.dir.z).toBeCloseTo(-1);
  });
  it("believes the heading when the visitor faces away from the route", () => {
    expect(railStep({ x: 1, z: 0.3 }, route, 0.62)).toBeNull();
    expect(railStep({ x: 0, z: 1 }, route, 0.62)).toBeNull();
  });
  it("follows the route round a corner and up a step", () => {
    const p = along(route, 5.5);
    expect(p.x).toBeCloseTo(1.5);
    expect(p.z).toBeCloseTo(-4);
    expect(p.y).toBeCloseTo(0.25);
    expect(along(route, 99)).toEqual(route[2]);
  });
  it("keeps what is left of the route after a step", () => {
    const left = rest(route, 4.5);
    expect(left.length).toBe(2);
    expect(left[0].x).toBeCloseTo(0.5);
    expect(left[1]).toEqual(route[2]);
    expect(rest(route, 99)).toEqual([route[2]]);
  });
  it("measures turns the short way round", () => {
    expect(turnBetween(0.1, -0.1)).toBeCloseTo(-0.2);
    expect(turnBetween(3.1, -3.1)).toBeCloseTo(2 * Math.PI - 6.2);
  });
  it("uses the compass only when it has settled", () => {
    const at = (hs: number[]) => hs.map((h, i) => ({ h, t: 1000 + i * 50 }));
    expect(steadyHeading(at([358, 359, 0, 1, 2, 1]), 1300)).toBeCloseTo(0.17, 0);
    expect(steadyHeading(at([10, 60, 120, 40, 90, 15]), 1300)).toBeNull();
    expect(steadyHeading(at([10, 11]), 1300)).toBeNull();
    expect(steadyHeading(at([10, 11, 10, 11, 10, 11]), 9000)).toBeNull();
  });
  it("finds the nearest tagged place", () => {
    const places = [{ id: "a", position: [0, 0, 0] as [number, number, number] }, { id: "b", position: [5, 1, 5] as [number, number, number] }];
    expect(nearestPlace(places, { x: 4, z: 4 })?.id).toBe("b");
  });
});
