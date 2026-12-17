import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { playerView } from "../scene/playerView";
import { useApp } from "../store";
import { turnTo } from "../play/rules";
import { eyeLayout, useVr } from "./mode";

/** Metres between the two eyes' viewpoints in the scan. */
const EYES_APART = 0.064;
/** How long one real step carries the walker, milliseconds: about 0.7 m at walking pace. */
const STEP_MS = 560;

/**
 * VR glasses bend the picture outwards towards its edges, so each eye's picture is drawn bent inwards by the
 * same amount (r becomes r(1 + K1 r² + K2 r⁴), with r = 1 at the top edge) and the lens straightens it again.
 * The values suit the common cardboard viewers.
 */
const K1 = 0.22;
const K2 = 0.1;
const FIT = 1 + K1 + K2;
/** The view through the middle of a lens is this tall in degrees; the picture is drawn wider, for the bending to use. */
const CENTRE_FOV = 80;
const DRAWN_FOV = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(CENTRE_FOV / 2)) * FIT));
/** Each eye's picture is drawn with a few more pixels than it is shown at, so the bent picture stays sharp. */
const OVERSAMPLE = 1.25;

const BEND = /* glsl */ `
uniform sampler2D left;
uniform sampler2D right;
uniform vec2 res;
uniform float sep;
uniform float eyeH;
uniform vec3 bend;
void main() {
  vec2 p = gl_FragCoord.xy;
  float side = p.x < res.x * 0.5 ? -1.0 : 1.0;
  vec2 centre = vec2(res.x * 0.5 + side * sep * 0.5, res.y * 0.5);
  vec2 d = (p - centre) / (eyeH * 0.5);
  vec4 colour = vec4(0.0, 0.0, 0.0, 1.0);
  if (abs(p.x - centre.x) <= sep * 0.5 && abs(d.y) <= 1.0) {
    float r2 = dot(d, d);
    vec2 s = d * (1.0 + bend.x * r2 + bend.y * r2 * r2) / bend.z;
    vec2 uv = vec2(s.x * eyeH / sep, s.y) * 0.5 + 0.5;
    if (uv.x >= 0.0 && uv.x <= 1.0 && uv.y >= 0.0 && uv.y <= 1.0) colour = side < 0.0 ? texture2D(left, uv) : texture2D(right, uv);
  }
  gl_FragColor = colour;
  #include <colorspace_fragment>
}`;

/**
 * The VR walk: the device's sensors steer the walker (which way it points is where the visitor looks, and each
 * real step is a step in the scan), and the picture is drawn whole, or for VR glasses as one bent picture per eye.
 */
export default function VrRig() {
  const gl = useThree((s) => s.gl);
  const size = useThree((s) => s.size);
  const started = useVr((s) => s.started);
  const split = useVr((s) => s.split);
  const lecture = useVr((s) => s.lecture);

  const glasses = useMemo(() => {
    const target = () => new THREE.WebGLRenderTarget(16, 16, { samples: 4 });
    const left = target();
    const right = target();
    const uniforms = {
      left: { value: left.texture },
      right: { value: right.texture },
      res: { value: new THREE.Vector2() },
      sep: { value: 1 },
      eyeH: { value: 1 },
      bend: { value: new THREE.Vector3(K1, K2, FIT) },
    };
    const sheet = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({ uniforms, fragmentShader: BEND, vertexShader: "void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }", depthTest: false, depthWrite: false }),
    );
    sheet.frustumCulled = false;
    const page = new THREE.Scene();
    page.add(sheet);
    return { left, right, uniforms, page, flat: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), eye: new THREE.PerspectiveCamera(), across: new THREE.Vector3() };
  }, []);
  useEffect(
    () => () => {
      glasses.left.dispose();
      glasses.right.dispose();
    },
    [glasses],
  );

  // Name tags are drawn by the page, over one picture: they cannot follow two, so they rest in split view.
  // They also rest during the lecture, where they would sit across the slides.
  useEffect(() => {
    useApp.setState({ showLabels: !split && !lecture });
    return () => useApp.setState({ showLabels: true });
  }, [split, lecture]);

  // In glasses the head can tilt to the side, and the picture must stay level with the world.
  useEffect(() => {
    playerView.tilt = split;
    return () => {
      playerView.tilt = false;
    };
  }, [split]);

  useEffect(() => {
    if (!started) return;
    const rad = THREE.MathUtils.degToRad;
    const q = new THREE.Quaternion();
    const tmp = new THREE.Quaternion();
    const euler = new THREE.Euler();
    const out = new THREE.Vector3();
    const lookDown = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2); // the screen faces the visitor; they look out of its back
    const zAxis = new THREE.Vector3(0, 0, 1);
    /** Added to the device's heading to get the heading in the scan: set when the walk starts and after each pause. */
    let offset: number | null = null;
    let seen = false;

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (e.alpha === null || e.beta === null || e.gamma === null) return;
      const turned = rad(screen.orientation?.angle ?? Number((window as unknown as { orientation?: number }).orientation ?? 0));
      q.setFromEuler(euler.set(rad(e.beta), rad(e.alpha), -rad(e.gamma), "YXZ")).multiply(lookDown).multiply(tmp.setFromAxisAngle(zAxis, -turned));
      out.set(0, 0, -1).applyQuaternion(q);
      const heading = Math.atan2(-out.x, -out.z);
      const pitch = Math.asin(THREE.MathUtils.clamp(out.y, -1, 1));
      const roll = euler.setFromQuaternion(q, "YXZ").z;
      if (!seen) {
        seen = true;
        useVr.setState({ sensors: "on" });
      }
      const g = playerView.gaze;
      // Paused: the view stays put while the visitor turns round; it picks up from here when they carry on.
      if (useVr.getState().held && g) {
        offset = null;
        g.pitch += (pitch - g.pitch) * 0.45;
        g.roll += (roll - g.roll) * 0.45;
        return;
      }
      if (offset === null) {
        // Keep looking the way the walker already faces: the device's "north" is arbitrary.
        euler.setFromQuaternion(playerView.quaternion, "YXZ");
        offset = euler.y - heading;
      }
      const yaw = heading + offset;
      // A little smoothing takes the tremble of the hands out of the picture.
      if (!g) playerView.gaze = { yaw, pitch, roll };
      else {
        g.yaw += turnTo(g.yaw, yaw) * 0.45;
        g.pitch += (pitch - g.pitch) * 0.45;
        g.roll += (roll - g.roll) * 0.45;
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

    window.addEventListener("deviceorientation", onOrientation);
    window.addEventListener("devicemotion", onMotion);
    // No word from the sensors: a desktop, or permission refused. The mouse, touch and joystick still work.
    const giveUp = window.setTimeout(() => !seen && useVr.setState({ sensors: "off" }), 2500);
    return () => {
      window.clearTimeout(giveUp);
      window.removeEventListener("deviceorientation", onOrientation);
      window.removeEventListener("devicemotion", onMotion);
      playerView.gaze = null;
      playerView.stepUntil = 0;
    };
  }, [started]);

  // Drawing is done here (after everything has moved), so it can be one picture or two.
  useFrame(({ scene, camera }) => {
    const { split: two, eyesMm } = useVr.getState();
    if (!two) {
      gl.setRenderTarget(null);
      gl.setScissorTest(false);
      gl.setViewport(0, 0, size.width, size.height);
      gl.render(scene, camera);
      return;
    }
    const cam = camera as THREE.PerspectiveCamera;
    const ratio = gl.getPixelRatio();
    const lay = eyeLayout(size.width, size.height, eyesMm);
    const w = Math.max(16, Math.round(lay.sep * ratio * OVERSAMPLE));
    const h = Math.max(16, Math.round(lay.eyeH * ratio * OVERSAMPLE));
    if (glasses.left.width !== w || glasses.left.height !== h) {
      glasses.left.setSize(w, h);
      glasses.right.setSize(w, h);
    }
    const eye = glasses.eye;
    eye.near = cam.near;
    eye.far = cam.far;
    eye.fov = DRAWN_FOV;
    eye.aspect = w / h;
    eye.updateProjectionMatrix();
    eye.quaternion.copy(cam.quaternion);
    glasses.across.set(1, 0, 0).applyQuaternion(cam.quaternion);
    for (const [target, side] of [[glasses.left, -1], [glasses.right, 1]] as const) {
      eye.position.copy(cam.position).addScaledVector(glasses.across, (side * EYES_APART) / 2);
      eye.updateMatrixWorld();
      gl.setRenderTarget(target);
      gl.render(scene, eye);
    }
    gl.setRenderTarget(null);
    gl.setScissorTest(false);
    gl.setViewport(0, 0, size.width, size.height);
    glasses.uniforms.res.value.set(size.width * ratio, size.height * ratio);
    glasses.uniforms.sep.value = lay.sep * ratio;
    glasses.uniforms.eyeH.value = lay.eyeH * ratio;
    gl.render(glasses.page, glasses.flat);
  }, 1);

  return null;
}
