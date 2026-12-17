import type { Instruction } from "./guidance";

/**
 * Spoken guidance for visitors who cannot see the screen. It uses the speech voices the device already has
 * (the Web Speech API): nothing is sent to a service, no key is needed, and it works offline. Of the voices
 * on offer it takes the most natural-sounding woman's voice: the neural ones in Edge and Chrome on a
 * computer, Samantha and her like on an iPad or iPhone, and only then the plain system voice.
 */
const STORE_KEY = "doorway.voice";
const PREFERRED: RegExp[] = [
  /Microsoft (Aria|Jenny|Sonia|Libby|Neerja|Ava|Emma|Michelle|Natasha|Clara|Molly)\b.*Natural/i,
  /Google UK English Female/i,
  /Google US English/i,
  /^(Samantha|Ava|Allison|Susan|Karen|Moira|Tessa|Veena|Serena|Kate|Fiona|Victoria)\b/i,
  /Microsoft (Zira|Hazel|Heera|Susan|Catherine)/i,
  /female/i,
];

export const voiceSupported = () => typeof window !== "undefined" && "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined";

/** The visitor's choice, kept between visits and shared with the AR guide. */
export function voiceWanted(): boolean {
  try {
    return localStorage.getItem(STORE_KEY) === "on";
  } catch {
    return false;
  }
}
export function rememberVoice(on: boolean) {
  try {
    localStorage.setItem(STORE_KEY, on ? "on" : "off");
  } catch {
    /* private browsing: the choice lasts for this visit only */
  }
}

export function pickVoice(voices: Pick<SpeechSynthesisVoice, "name" | "lang">[]): number {
  const english = voices.map((v, i) => ({ v, i })).filter(({ v }) => /^en/i.test(v.lang));
  for (const want of PREFERRED) {
    const hit = english.find(({ v }) => want.test(v.name));
    if (hit) return hit.i;
  }
  return english[0]?.i ?? -1;
}

/** Screen text into words to be read out: "3 m" is "3 metres", separators become pauses. */
export function spoken(text: string): string {
  return text
    .replace(/\b(\d+(?:\.\d+)?) m\b/g, (_, n: string) => `${n} ${n === "1" ? "metre" : "metres"}`)
    .replace(/\s*·\s*/g, ", ")
    .replace(/\bCtrl\b/g, "Control");
}

export function speak(text: string, interrupt = true) {
  if (!voiceSupported()) return;
  const synth = window.speechSynthesis;
  if (interrupt) synth.cancel();
  const u = new SpeechSynthesisUtterance(spoken(text));
  const voices = synth.getVoices();
  const voice = voices[pickVoice(voices)];
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? "en-GB";
  u.rate = 0.96;
  synth.speak(u);
}
export const hush = () => voiceSupported() && window.speechSynthesis.cancel();

const VERB: Record<string, string> = {
  "slight-left": "Bear left",
  left: "Turn left",
  "sharp-left": "Turn sharply left",
  "slight-right": "Bear right",
  right: "Turn right",
  "sharp-right": "Turn sharply right",
};

/**
 * What to say for an instruction, and a key that changes only when it is worth saying again. The text on
 * screen counts down every metre; read aloud that would never stop. Each turn is spoken three times at most:
 * when it first comes up, when it is a few steps away, and when it is time to make it.
 */
export function cue(i: Instruction): { key: string; text: string } {
  if (i.turn === "arrive") return { key: "arrive", text: "You have arrived" };
  if (i.turn === "straight") {
    const stage = i.distance <= 2.5 ? "now" : i.distance <= 8 ? "near" : "far";
    return { key: `straight-${stage}`, text: stage === "now" ? "Your destination is just ahead" : `Keep straight. Your destination is ${Math.round(i.distance)} m ahead` };
  }
  const stage = i.distance <= 1.5 ? "now" : i.distance <= 4 ? "near" : "far";
  return { key: `${i.turn}-${stage}`, text: stage === "now" ? `${VERB[i.turn]} now` : `${VERB[i.turn]} in ${Math.max(1, Math.round(i.distance))} m` };
}

/** Where something is, as a visitor would be told: ahead, to the left, behind. Angles in degrees clockwise from straight ahead. */
export function sideOf(relative: number): string {
  const a = ((relative % 360) + 540) % 360 - 180;
  const d = Math.abs(a);
  if (d < 25) return "ahead";
  if (d > 155) return "behind you";
  const side = a > 0 ? "right" : "left";
  return d < 65 ? `ahead to your ${side}` : d < 115 ? `to your ${side}` : `behind you to your ${side}`;
}
