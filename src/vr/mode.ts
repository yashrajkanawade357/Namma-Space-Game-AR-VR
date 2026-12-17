import { create } from "zustand";

/**
 * ?vr turns the viewer into a VR walk for a phone or tablet: the device is a window into the scan. Turning it
 * looks around, real steps walk, and the picture can be split in two for a pair of VR glasses.
 */
export const vr = new URLSearchParams(window.location.search).has("vr");

interface VrState {
  /** Past the start panel: sensors asked for, the walk under way. */
  started: boolean;
  /** For VR glasses: one lens-corrected picture for each eye, and nothing else on the screen. */
  split: boolean;
  /** Whether the device reports which way it points: not yet known, yes, or no (a desktop). */
  sensors: "unknown" | "on" | "off";
  steps: number;
  /** What the lecturer is saying, shown as a caption. */
  caption: string | null;
  /** The lecturer is on stage and talking: name tags step aside so the board can be read. */
  lecture: boolean;
  /**
   * Turning is paused: the view keeps facing the way it was while the visitor turns their body. It is how a
   * long corridor is walked on a short terrace: reach the edge, pause, turn round, carry on.
   */
  held: boolean;
  /** Millimetres between the centres of the two pictures: the distance between the wearer's eyes. */
  eyesMm: number;
}

const savedEyes = () => {
  try {
    const v = Number(localStorage.getItem("doorway:vr-eyes"));
    return v >= 54 && v <= 74 ? v : 64;
  } catch {
    return 64;
  }
};

export const useVr = create<VrState>(() => ({ started: false, split: false, sensors: "unknown", steps: 0, caption: null, lecture: false, held: false, eyesMm: savedEyes() }));

export function setEyes(mm: number) {
  const eyesMm = Math.min(74, Math.max(54, mm));
  useVr.setState({ eyesMm });
  try {
    localStorage.setItem("doorway:vr-eyes", String(eyesMm));
  } catch {
    /* private browsing: back to the usual distance next time */
  }
}

/**
 * Where the two pictures go on the screen, in CSS pixels: `sep` between their centres (and the width of each),
 * `eyeH` their height. A browser does not say how big its screen is, so the size of a pixel is taken from the
 * kind of device: phones show about 0.175 mm to the pixel, tablets about 0.21.
 */
export function eyeLayout(width: number, height: number, eyesMm: number) {
  const mmPerPx = Math.max(width, height) < 1000 ? 0.175 : 0.21;
  const sep = Math.min(width / 2, eyesMm / mmPerPx);
  return { sep, eyeH: Math.min(height, sep * 1.1) };
}
