export type Vec3 = [number, number, number];

export interface FloorPatch {
  /** Center of the floor patch in venue coordinates (its top sits 5 cm above this point). */
  position: Vec3;
  /** Width and depth in metres. */
  size: [number, number];
}

/** All floor patches of a venue as a list. */
export const floorPatches = (v: { walkableFloor?: FloorPatch | FloorPatch[] }): FloorPatch[] =>
  v.walkableFloor ? ([] as FloorPatch[]).concat(v.walkableFloor) : [];

export interface Barrier {
  /** Ends of the railing on the floor plan, [x, z] in venue metres. */
  from: [number, number];
  to: [number, number];
  /** Height above the floor, metres. Defaults to 1.1. */
  height?: number;
}

export interface CleanupZone {
  /** Floor outline as [x, z] corners, venue coordinates. */
  zone: [number, number][];
  /** Triangles entirely below this height (metres) inside the outline are dropped. */
  below: number;
}

/**
 * One captured space. Everything about a venue lives in data, so mapping a new
 * building means producing a new venues/<id>/ folder, not changing code.
 * Units are metres, +Y is up, the floor sits at y = 0.
 */
export interface VenueConfig {
  local?: { up: string; scale: number };
  id: string;
  name: string;
  /** Short line shown under the name, e.g. "Ground floor, 2BHK". */
  subtitle?: string;
  /** Photoreal layer. Optional so a venue can be walked with only a mesh while the splat is training. */
  splat?: {
    url: string;
    position?: Vec3;
    /** Euler angles in degrees, applied XYZ. Most phone splats need [180, 0, 0]. */
    rotation?: Vec3;
    scale?: number;
  };
  /**
   * Coloured point cloud as the visible layer (x y z + red green blue .ply), e.g. from
   * pipeline/points-to-venue.mjs. Used when a scan has no mesh or splat export.
   */
  points?: {
    url: string;
    /** Dot diameter in metres. Defaults to 0.022. */
    size?: number;
    position?: Vec3;
    rotation?: Vec3;
    scale?: number;
  };
  /**
   * Hidden mesh used for collision, floor detection and the minimap.
   * "demo" builds the procedural demo layout instead of loading a file.
   */
  collider: {
    url: string | "demo";
    /** Same mesh with a sharper texture, loaded on desktops instead of `url`. */
    hiResUrl?: string;
    /** A light copy holding only the shapes a visitor walks on and around (pipeline/nav-only.mjs), loaded by the AR guide instead of `url`. */
    arUrl?: string;
    /**
     * For the AR guide's compass: the sum of a compass heading and the venue bearing faced at that moment, in degrees, by quarter
     * turn of the screen ("0", "90", "-90", "180"). One device learns it by a line-up and shows it; written here, no device
     * needs to line up by hand.
     */
    north?: Record<string, number>;
    /**
     * "baked" (default for scans) shows the texture as captured, since the real lighting is
     * already in it; "lit" shades the mesh with scene lights.
     */
    shading?: "baked" | "lit";
    /**
     * Polished floor: how mirror-like the scan's rebuilt floor is at a glancing angle, 0 to 1 (polished
     * tile is about 0.5). Needs the `backdrop-floor` mesh that pipeline/fill-holes.mjs lays; off when unset.
     */
    floorGloss?: number;
    /** Name of the flat mesh `floorGloss` polishes, for models that are not scans (default `backdrop-floor`). */
    glossMesh?: string;
    /**
     * A closed room, modelled whole with its walls and ceiling: no distance haze, which is there to
     * soften the ragged far edges of a scan.
     */
    enclosed?: boolean;
    position?: Vec3;
    rotation?: Vec3;
    scale?: number;
  };
  /** Optional hidden floor patches for scans whose mesh has gaps underfoot (one, or a list). */
  walkableFloor?: FloorPatch | FloorPatch[];
  /**
   * Scan artifacts to ignore for walking and routing, e.g. a hump in a shiny floor or a bag left
   * in an aisle. The visible scan is unchanged. Pair with walkableFloor if the artifact was the floor.
   */
  cleanup?: CleanupZone[];
  /**
   * Invisible railings for walking and routing, e.g. across the top of stairs that lead to an
   * unscanned floor, or along a balcony edge.
   */
  barriers?: Barrier[];
  spawn: {
    position: Vec3;
    /** Facing direction in degrees, 0 = looking towards -Z. */
    yaw?: number;
  };
  /** Camera height above the floor while walking. Defaults to 1.6 m. */
  eyeHeight?: number;
  /** Credits for the capture tools used, shown in the info panel. */
  credits?: string[];
}
