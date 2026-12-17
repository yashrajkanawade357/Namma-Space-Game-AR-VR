import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { StereoEffect } from "three/examples/jsm/effects/StereoEffect.js";
import { playerView } from "../scene/playerView";
import { useApp } from "../store";
import { turnTo } from "../play/rules";
import { useVr } from "./mode";

/** Metres between the two eyes' pictures in split view. */
const EYES_APART = 0.064;
/** How long one real step carries the walker, milliseconds: about 0.7 m at walking pace. */
const STEP_MS = 560;

/**
 * The VR walk: the device's sensors steer the walker (which way it points is where the visitor looks, and each
 * real step is a step in the scan), and the picture is drawn whole or split in two for the eyes.
 */
export default function VrRig() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const started = useVr((s) => s.started);
  const split = useVr((s) => s.split);
  const recentre = useVr((s) => s.recentre);
  const lecture = useVr((s) => s.lecture);
  const effect = useMemo(() => {
    const e = new StereoEffect(gl);
    e.setEyeSeparation(EYES_APART);
    return e;
  }, [gl]);

  // Name tags are drawn by the page, over one picture: they cannot follow two, so they rest in split view.
  // They also rest during the lecture, where they would sit across the slides.
  useEffect(() => {
    useApp.setState({ showLabels: !split && !lecture });
    return () => useApp.setState({ showLabels: true });
  }, [split, lecture]);

  useEffect(() => {
    if (!started) return;
    const rad = THREE.MathUtils.degToRad;
    const q = new THREE.Quaternion();
    const tmp = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const out = new THREE.Vector3();
    const lookDown = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); // the screen faces the visitor; they look out of its back
    const zAxis = new THREE.Vector3(0, 0, 1);
    /** Added to the device's heading to get the heading in the scan: set when the walk starts and on "Recentre". */
    let offset: number | null = null;
    let seen = false;

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      const turned = rad(screen.orientation?.angle ?? Number((window as unknown as { orientation?: number }).orientation ?? 0));
      q.setFromEuler(euler.set(rad(e.beta), rad(e.alpha), -rad(e.gamma), "YXZ")).multiply(lookDown).multiply(tmp.setFromAxisAngle(zAxis, -turned));
      out.set(0, 0, -1).applyQuaternion(q);
      const heading = Math.atan2(-out.x, -out.z);
      const pitch = Math.asin(THREE.MathUtils.clamp(out.y, -1, 1));
      if (offset === null) {
        // Keep looking the way the walker already faces: the device's "north" is arbitrary.
        euler.setFromQuaternion(playerView.quaternion, "YXZ");
        offset = euler.y - heading;
      }
      const yaw = heading + offset;
      const g = playerView.gaze;
      // A little smoothing takes the tremble of the hands out of the picture.
      if (!g) playerView.gaze = { yaw, pitch };
      else {
        g.yaw += turnTo(g.yaw, yaw) * 0.45;
        g.pitch += (pitch - g.pitch) * 0.45;
      }
      if (!seen) {
        seen = true;
        useVr.setState({ sensors: "on" });
      }
    };

    // One step each time the device's bounce rises clear of its resting level (the AR guide's counter).
    let gravity = 9.81, bounce = 0, above = false, lastStep = 0, swing = 0.9;
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x === null || a.y === null || a.z === null) return;
      const m = Math.hypot(a.x, a.y, a.z);
      gravity += (m - gravity) * 0.02;
      bounce += (m - gravity - bounce) * 0.35;
      swing = Math.max(swing * 0.997, Math.abs(bounce));
      const bar = THREE.MathUtils.clamp(swing * 0.5, 0.35, 1.0);
      const now = performance.now();
      if (!above && bounce > bar && now - lastStep > 300) {
        above = true;
        lastStep = now;
        playerView.stepUntil = now + STEP_MS;
        useVr.setState((s) => ({ steps: s.steps + 1 }));
      } else if (above && bounce < bar * 0.3) above = false;
    };

    const again = useVr.subscribe((s, prev) => {
      if (s.recentre !== prev.recentre) offset = null;
    });
    window.addEventListener("deviceorientation", onOrientation);
    window.addEventListener("devicemotion", onMotion);
    // No word from the sensors: a desktop, or permission refused. The mouse, touch and joystick still work.
    const giveUp = window.setTimeout(() => !seen && useVr.setState({ sensors: "off" }), 2500);
    return () => {
      again();
      window.clearTimeout(giveUp);
      window.removeEventListener("deviceorientation", onOrientation);
      window.removeEventListener("devicemotion", onMotion);
      playerView.gaze = null;
      playerView.stepUntil = 0;
    };
  }, [started, recentre]);

  useEffect(() => {
    effect.setSize(size.width, size.height);
  }, [effect, size, split]);

  // Drawing is done here (after everything has moved), so it can be one picture or two.
  useFrame(({ scene, camera }) => {
    if (useVr.getState().split) effect.render(scene, camera);
    else {
      gl.setScissorTest(false);
      gl.setViewport(0, 0, size.width, size.height);
      gl.render(scene, camera);
    }
  }, 1);

  return null;
}
