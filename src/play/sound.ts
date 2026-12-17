/**
 * The arena's sounds. The rifle shot is a real recording: one shot of an AK-47 cut from "The Free Firearm
 * Sound Library" (opengameart.org/content/the-free-firearm-sound-library, CC0). The rest are made in the browser.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;

/** Browsers only allow sound after a click or a key, so this is called when the player enters. */
export function wakeSound() {
  try {
    ctx ??= new AudioContext();
    if (!master) {
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    void ctx.resume();
    loadShot();
  } catch {
    ctx = null;
  }
}

let shotSample: AudioBuffer | null = null;
let shotLoading = false;
function loadShot() {
  if (!ctx || shotSample || shotLoading) return;
  shotLoading = true;
  const audio = ctx;
  fetch(`${import.meta.env.BASE_URL}play/shot.wav`)
    .then((r) => r.arrayBuffer())
    .then((bytes) => audio.decodeAudioData(bytes))
    .then((buffer) => void (shotSample = buffer))
    .catch(() => undefined)
    .finally(() => void (shotLoading = false));
}

function tone(type: OscillatorType, from: number, to: number, seconds: number, volume: number, delay = 0) {
  if (!ctx || !master || volume <= 0.002) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0008, t + seconds);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}

let hiss: AudioBuffer | null = null;

/** A burst of noise through a closing filter: the crack of a shot. */
function crack(volume: number) {
  if (!ctx || !master || volume <= 0.002) return;
  if (!hiss) {
    hiss = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate);
    const data = hiss.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = hiss;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(5200, t);
  filter.frequency.exponentialRampToValueAtTime(500, t + 0.12);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.14);
  src.connect(filter).connect(gain).connect(master);
  src.start(t);
  src.stop(t + 0.16);
}

export const sfx = {
  /** A rifle shot; quieter the farther away it was fired. */
  shot(volume = 1) {
    if (shotSample && ctx && master) {
      if (volume <= 0.01) return;
      const src = ctx.createBufferSource();
      src.buffer = shotSample;
      // No two shots quite alike; a far one loses its crack and keeps its thump.
      src.playbackRate.value = 0.95 + Math.random() * 0.1;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 900 + 17000 * volume * volume;
      const gain = ctx.createGain();
      gain.gain.value = 0.95 * volume;
      src.connect(filter).connect(gain).connect(master);
      src.start();
      return;
    }
    // Until the recording has loaded (or if it cannot): a made-up shot.
    crack(0.5 * volume);
    tone("sine", 170, 55, 0.09, 0.3 * volume);
  },
  /** My pulse landed; a head hit rings higher. */
  hit(head: boolean) {
    tone("triangle", head ? 1750 : 1150, head ? 2300 : 1250, 0.06, 0.2);
  },
  /** Back in the match. */
  revive() {
    tone("sine", 440, 880, 0.18, 0.2);
    tone("triangle", 880, 1320, 0.2, 0.14, 0.12);
  },
  /** The scope coming up to the eye. */
  scope() {
    tone("square", 900, 900, 0.015, 0.05);
  },
  hurt() {
    tone("sine", 190, 70, 0.16, 0.34);
  },
  knockOut() {
    tone("triangle", 620, 930, 0.09, 0.22);
    tone("triangle", 930, 1400, 0.14, 0.22, 0.09);
  },
  out() {
    tone("sawtooth", 320, 50, 0.5, 0.26);
  },
  reload() {
    tone("square", 300, 300, 0.03, 0.07);
    tone("square", 460, 460, 0.03, 0.07, 0.16);
  },
  empty() {
    tone("square", 150, 150, 0.03, 0.08);
  },
  win() {
    [523, 659, 784, 1046].forEach((f, i) => tone("triangle", f, f, 0.2, 0.2, i * 0.13));
  },
};
