import { useEffect, useRef } from "react";
import { useApp } from "../store";
import { cue, hush, rememberVoice, sideOf, speak, voiceSupported } from "../nav/voice";
import { etaLabel } from "../nav/guidance";

export function setVoiceGuide(on: boolean) {
  rememberVoice(on);
  useApp.setState({ voiceGuide: on });
  if (on) speak("Voice guide on. Press Control K to search for a place, then Enter for a route. Press N to hear what is near you, G to be walked along the route, and M to turn this voice off.");
  else {
    hush();
    speak("Voice guide off.");
  }
}

/** Says where the visitor is: the nearest tagged places, how far, and on which side. */
export function sayNearby() {
  const { pois, pose } = useApp.getState();
  const heading = (-pose.yaw * 180) / Math.PI; // degrees clockwise from -z, as the route's turns are measured
  const near = pois
    .map((p) => ({ p, d: Math.hypot(p.position[0] - pose.x, p.position[2] - pose.z), bearing: (Math.atan2(p.position[0] - pose.x, -(p.position[2] - pose.z)) * 180) / Math.PI }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 3);
  if (!near.length) return speak("No tagged places here.");
  speak(near.map(({ p, d, bearing }, k) => `${k ? "" : "Nearest: "}${p.name}, ${d < 1.5 ? "right here" : `${Math.round(d)} m ${sideOf(bearing - heading)}`}`).join(". ") + ".");
}

/**
 * The spoken guide: a route when it starts, each turn as it comes up, the arrival, and the place the visitor
 * has picked. Mounted once; silent until the visitor turns it on (M, or the speaker button).
 */
export function VoiceGuide({ venueName }: { venueName: string }) {
  const on = useApp((s) => s.voiceGuide);
  const nav = useApp((s) => s.nav);
  const loading = useApp((s) => s.loading);
  const selected = useApp((s) => s.pois.find((p) => p.id === s.selectedPoiId) ?? null);
  const last = useRef({ poi: "", key: "", arrived: false, selected: "", greeted: !on }); // turned on by hand, the guide has just introduced itself

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.code === "KeyM") setVoiceGuide(!useApp.getState().voiceGuide);
      if (e.code === "KeyN" && useApp.getState().voiceGuide) sayNearby();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // A visitor who had the voice on last time is greeted once the place has loaded.
  useEffect(() => {
    if (!on || loading || last.current.greeted) return;
    last.current.greeted = true;
    speak(`You are in ${venueName}. Press Control K to search for a place, or N to hear what is near you.`, false);
  }, [on, loading, venueName]);

  useEffect(() => {
    const l = last.current;
    if (!on) return;
    if (!nav) {
      if (l.poi) speak("Route ended.");
      l.poi = l.key = "";
      l.arrived = false;
      return;
    }
    const name = useApp.getState().pois.find((p) => p.id === nav.poiId)?.name ?? "your destination";
    if (nav.arrived) {
      if (!l.arrived) speak(nav.reachable ? `You have arrived at ${name}.` : `This is as close as you can walk to ${name}.`);
      l.arrived = true;
      l.poi = nav.poiId;
      return;
    }
    const c = cue(nav.instruction);
    if (l.poi !== nav.poiId) {
      speak(`Route to ${name}. ${Math.round(nav.remaining)} m, about ${etaLabel(nav.remaining).replace(" s", " seconds").replace(" min", " minutes")}. ${c.text}.`);
      l.poi = nav.poiId;
      l.key = c.key;
      l.arrived = false;
    } else if (c.key !== l.key) {
      speak(c.text + ".");
      l.key = c.key;
    }
  }, [on, nav]);

  useEffect(() => {
    const l = last.current;
    if (!on || !selected) return void (l.selected = "");
    if (l.selected === selected.id || nav?.poiId === selected.id) return;
    l.selected = selected.id;
    speak(`${selected.name}. ${selected.description ?? ""} Press Enter for a route.`);
  }, [on, selected, nav]);

  return null;
}

export const voiceGuideAvailable = voiceSupported;
