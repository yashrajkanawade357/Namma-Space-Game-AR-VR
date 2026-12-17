import { create } from "zustand";

/**
 * ?vr turns the viewer into a VR walk for a phone or tablet: the device is a window into the scan. Turning it
 * looks around, real steps walk, and the picture can be split in two for a pair of VR glasses.
 */
export const vr = new URLSearchParams(window.location.search).has("vr");

interface VrState {
  /** Past the start panel: sensors asked for, the walk under way. */
  started: boolean;
  /** Two pictures side by side, one for each eye. */
  split: boolean;
  /** Whether the device reports which way it points: not yet known, yes, or no (a desktop). */
  sensors: "unknown" | "on" | "off";
  steps: number;
  /** What the lecturer is saying, shown as a caption. */
  caption: string | null;
  /** The lecturer is on stage and talking: name tags step aside so the board can be read. */
  lecture: boolean;
  /** Bumped to line the view up afresh with the way the device now points. */
  recentre: number;
}

export const useVr = create<VrState>(() => ({ started: false, split: false, sensors: "unknown", steps: 0, caption: null, lecture: false, recentre: 0 }));
