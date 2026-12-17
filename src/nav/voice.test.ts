import { describe, expect, it } from "vitest";
import { cue, pickVoice, sideOf, spoken } from "./voice";

describe("voice guide", () => {
  it("takes the most natural woman's voice the device has", () => {
    const v = (name: string, lang = "en-US") => ({ name, lang });
    expect(pickVoice([v("Microsoft David - English (United States)"), v("Microsoft Zira - English (United States)")])).toBe(1);
    expect(pickVoice([v("Microsoft Zira - English (United States)"), v("Microsoft Aria Online (Natural) - English (United States)")])).toBe(1);
    expect(pickVoice([v("Daniel", "en-GB"), v("Samantha"), v("Amélie", "fr-CA")])).toBe(1);
    expect(pickVoice([v("Google हिन्दी", "hi-IN"), v("Google US English")])).toBe(1);
    expect(pickVoice([v("Amélie", "fr-CA")])).toBe(-1);
  });

  it("reads distances as words", () => {
    expect(spoken("Turn left in 3 m")).toBe("Turn left in 3 metres");
    expect(spoken("Stage · 1 m")).toBe("Stage, 1 metre");
  });

  it("speaks a turn when it comes up, when it is near and when it is time, not every metre", () => {
    const at = (distance: number) => cue({ turn: "left", distance, text: "" });
    expect(at(9).key).toBe(at(6).key);
    expect(at(6).key).not.toBe(at(3).key);
    expect(at(3).key).not.toBe(at(1).key);
    expect(at(1).text).toBe("Turn left now");
    expect(cue({ turn: "straight", distance: 2, text: "" }).text).toBe("Your destination is just ahead");
  });

  it("says which side a place is on", () => {
    expect(sideOf(0)).toBe("ahead");
    expect(sideOf(90)).toBe("to your right");
    expect(sideOf(-90)).toBe("to your left");
    expect(sideOf(180)).toBe("behind you");
    expect(sideOf(370)).toBe("ahead");
  });
});
