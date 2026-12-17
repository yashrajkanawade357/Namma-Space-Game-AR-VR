import * as THREE from "three";

/**
 * The walker's current eye pose. The player writes it every frame it is in control, and
 * the camera director flies back to it when the intro or the overview hands control over.
 */
export const playerView = {
  position: new THREE.Vector3(),
  quaternion: new THREE.Quaternion(),
  /** True while the director is flying the camera; the walker leaves it alone until then. */
  flying: false,
  /** Eye height above the floor for this venue, so the feet are at position.y - eye. */
  eye: 1.6,
  /** A heading (radians) the walker should turn to, e.g. along a new route while the camera is away. */
  pendingYaw: null as number | null,
  /** Arena (src/play): put the walker's feet here at once, facing this way (coming back into play). */
  warp: null as { x: number; y: number; z: number; yaw: number } | null,
  /** Arena: the walker stands still (knocked out, waiting to come back). */
  frozen: false,
  /** Arena: radians the view jumps up by on the next frame (the blaster's kick). */
  kick: 0,
  /** Arena: how fast the view turns, as a fraction of normal (slower while looking through the scope). */
  lookScale: 1,
  /** VR (src/vr): where the device is pointing; while set, the view follows it instead of the mouse. */
  gaze: null as { yaw: number; pitch: number; roll: number } | null,
  /** VR glasses: the view also leans as the head does (off for a device held in the hands, which stays level). */
  tilt: false,
  /** VR: the walker steps forward until this time (performance.now()), set at each real step taken. */
  stepUntil: 0,
};
