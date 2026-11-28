import * as THREE from "three";
import { floorPatches, type VenueConfig } from "../venue/types";
import { KEEP } from "./collider";

/**
 * Invisible collision a venue adds on top of its scan, in venue coordinates: floor patches over
 * gaps in the scanned floor, and railings (barriers) across drops such as the top of a staircase.
 * Both are flagged so cleanup zones never remove them.
 */
export function venueExtras(venue: VenueConfig): THREE.Mesh[] {
  const hidden = new THREE.MeshBasicMaterial({ visible: false });
  const out: THREE.Mesh[] = [];
  for (const patch of floorPatches(venue)) {
    const [width, depth] = patch.size;
    const floor = new THREE.Mesh(new THREE.BoxGeometry(width, 0.1, depth), hidden);
    floor.name = "walkable-floor-collision";
    floor.position.set(...patch.position);
    floor.userData[KEEP] = true;
    out.push(floor);
  }
  for (const b of venue.barriers ?? []) {
    const [x1, z1] = b.from;
    const [x2, z2] = b.to;
    const height = b.height ?? 1.1;
    const length = Math.hypot(x2 - x1, z2 - z1);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(length, height, 0.06), hidden);
    rail.name = "barrier-collision";
    rail.position.set((x1 + x2) / 2, height / 2, (z1 + z2) / 2);
    rail.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    rail.userData[KEEP] = true;
    out.push(rail);
  }
  return out;
}
