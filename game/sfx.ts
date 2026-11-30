import { soundOn, soundVolume } from "./music";

/** Tiny procedural sound effects. Silent unless the sound toggle is on. */
export type Sfx = "alarm" | "charge" | "clash" | "fall" | "retreat" | "tick";

let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  if (!soundOn()) return null;
  try {
    if (!ctx) {
      const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new C();
    }
    void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(c: AudioContext, type: OscillatorType, from: number, to: number, start: number, dur: number, vol: number): void {
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(from, start);
  o.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + dur);
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  o.connect(g).connect(c.destination);
  o.start(start);
  o.stop(start + dur + 0.05);
}

function noise(c: AudioContext, start: number, dur: number, vol: number, f0: number, f1: number): void {
  const len = Math.floor(c.sampleRate * dur);
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.setValueAtTime(f0, start);
  f.frequency.exponentialRampToValueAtTime(f1, start + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(f).connect(g).connect(c.destination);
  src.start(start);
}

export function playSfx(kind: Sfx): void {
  const c = ac();
  if (!c) return;
  const t = c.currentTime;
  const v = soundVolume();
  if (kind === "alarm") {
    tone(c, "square", 330, 320, t, 0.28, 0.08 * v);
    tone(c, "square", 247, 240, t + 0.32, 0.4, 0.08 * v);
  } else if (kind === "charge") {
    noise(c, t, 1.4, 0.12 * v, 300, 2400);
  } else if (kind === "clash") {
    noise(c, t, 0.35, 0.3 * v, 1800, 300);
    tone(c, "sine", 140, 45, t, 0.4, 0.35 * v);
  } else if (kind === "fall") {
    tone(c, "triangle", 520, 90, t, 0.5, 0.2 * v);
  } else if (kind === "tick") {
    tone(c, "sine", 440, 520, t, 0.09, 0.06 * v);
  } else {
    tone(c, "triangle", 320, 200, t, 0.7, 0.08 * v);
  }
}
