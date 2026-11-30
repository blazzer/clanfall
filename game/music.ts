/**
 * Procedural background music. No audio files: every episode gets its own key, mode, tempo and
 * chord loop from a hash of its id, and each screen picks a mood. Deterministic per episode.
 */
export type Mood = "calm" | "tense" | "battle" | "sad";


import { rng, themeFor, type Theme } from "./music-theme";
import { parseSoundPrefs, SOUND_STORE, VOLUME_STORE } from "./sound-prefs";

const MOOD: Record<Mood, { tempo: number; pad: number; arp: number; drums: number; bass: number; cutoff: number }> = {
  calm: { tempo: 1, pad: 0.08, arp: 0.05, drums: 0, bass: 0.04, cutoff: 1400 },
  tense: { tempo: 0.8, pad: 0.07, arp: 0.025, drums: 0.35, bass: 0.07, cutoff: 700 },
  battle: { tempo: 1.7, pad: 0.05, arp: 0.045, drums: 1, bass: 0.09, cutoff: 2200 },
  sad: { tempo: 0.65, pad: 0.09, arp: 0.03, drums: 0, bass: 0.03, cutoff: 900 },
};

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class Player {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer: number | null = null;
  private next = 0;
  private step = 0;
  private theme: Theme = themeFor("menu");
  private mood: Mood = "calm";
  enabled = false;
  volume = 0.8;
  wanted = false;

  private ensure(): AudioContext {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      const comp = this.ctx.createDynamicsCompressor();
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, len);
      const d = this.noise.getChannelData(0);
      const r = rng(7);
      for (let i = 0; i < len; i++) d[i] = r() * 2 - 1;
    }
    return this.ctx;
  }

  set(id: string, mood: Mood): void {
    const t = themeFor(id);
    if (t.seed !== this.theme.seed) this.step = 0;
    this.theme = t;
    this.mood = mood;
  }

  start(): void {
    const ctx = this.ensure();
    void ctx.resume();
    this.enabled = true;
    this.master!.gain.cancelScheduledValues(ctx.currentTime);
    this.master!.gain.linearRampToValueAtTime(this.volume * 0.9, ctx.currentTime + 1.5);
    if (this.timer === null) {
      this.next = ctx.currentTime + 0.1;
      this.timer = window.setInterval(() => this.tick(), 50);
    }
  }

  stop(): void {
    this.enabled = false;
    if (!this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.5);
    window.setTimeout(() => {
      if (!this.enabled && this.timer !== null) {
        window.clearInterval(this.timer);
        this.timer = null;
      }
    }, 700);
  }

  setVolume(v: number): void {
    this.volume = v;
    if (this.ctx && this.master && this.enabled) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setValueAtTime(this.volume * 0.9, now);
    }
  }

  private tick(): void {
    const ctx = this.ctx!;
    const m = MOOD[this.mood];
    const sixteenth = 60 / (this.theme.bpm * m.tempo) / 4;
    while (this.next < ctx.currentTime + 0.25) {
      this.play(this.step, this.next, sixteenth);
      this.next += sixteenth;
      this.step = (this.step + 1) % 256;
    }
  }

  private degree(deg: number, octave = 0): number {
    const { mode, root } = this.theme;
    const o = Math.floor(deg / 7);
    return root + mode[((deg % 7) + 7) % 7]! + 12 * (o + octave);
  }

  private tone(freq: number, t: number, dur: number, type: OscillatorType, gain: number, cutoff: number, attack = 0.01): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    o.type = type;
    o.frequency.value = freq;
    f.type = "lowpass";
    f.frequency.value = cutoff;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f).connect(g).connect(this.master!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private hit(t: number, kind: "kick" | "snare" | "hat", gain: number): void {
    const ctx = this.ctx!;
    if (kind === "kick") {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
      g.gain.setValueAtTime(gain, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g).connect(this.master!);
      o.start(t);
      o.stop(t + 0.3);
      return;
    }
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = kind === "hat" ? "highpass" : "bandpass";
    f.frequency.value = kind === "hat" ? 7000 : 1800;
    const g = ctx.createGain();
    const len = kind === "hat" ? 0.04 : 0.14;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    s.connect(f).connect(g).connect(this.master!);
    s.start(t);
    s.stop(t + len + 0.02);
  }

  private play(step: number, t: number, sx: number): void {
    const m = MOOD[this.mood];
    const { prog, arp } = this.theme;
    const bar = Math.floor(step / 16);
    const inBar = step % 16;
    const chord = prog[bar % prog.length]!;
    if (inBar === 0) {
      for (const d of [0, 2, 4]) this.tone(midiHz(this.degree(chord + d, 1)), t, sx * 16, "triangle", m.pad, m.cutoff, 0.6);
      if (this.mood === "sad" || this.mood === "tense") this.tone(midiHz(this.degree(0, -1)), t, sx * 16, "sine", m.bass * 1.5, 300, 0.8);
    }
    // bass: quarter notes (battle: eighths)
    const bassEvery = this.mood === "battle" ? 2 : 4;
    if (inBar % bassEvery === 0 && m.bass > 0) {
      const oct = this.mood === "battle" && inBar % 4 === 2 ? 1 : 0;
      this.tone(midiHz(this.degree(chord, -1 + oct)), t, sx * bassEvery * 0.9, "sawtooth", m.bass, 500);
    }
    // arpeggio: eighths in calm/battle, sparse in tense and sad
    const arpEvery = this.mood === "battle" ? 1 : 2;
    const sparse = this.mood === "tense" || this.mood === "sad";
    if (inBar % arpEvery === 0 && (!sparse || (inBar % 6 === 0))) {
      const i = (step / arpEvery) % arp.length;
      const deg = chord + arp[Math.floor(i)]!;
      const type: OscillatorType = this.mood === "battle" ? "square" : "triangle";
      this.tone(midiHz(this.degree(deg, 2)), t, sx * arpEvery * 1.8, type, m.arp, m.cutoff * 1.5);
    }
    // drums
    if (m.drums > 0) {
      if (this.mood === "tense") {
        if (inBar === 0 || inBar === 3) this.hit(t, "kick", 0.35 * m.drums); // heartbeat
      } else {
        if (inBar % 4 === 0) this.hit(t, "kick", 0.5);
        if (inBar % 8 === 4) this.hit(t, "snare", 0.25);
        if (inBar % 2 === 1) this.hit(t, "hat", 0.05);
        if (bar % 4 === 3 && inBar >= 12) this.hit(t, "snare", 0.18);
      }
    }
  }
}

const player = new Player();


function readPrefs() {
  try {
    return parseSoundPrefs(localStorage.getItem(SOUND_STORE), localStorage.getItem(VOLUME_STORE));
  } catch {
    return parseSoundPrefs(null, null);
  }
}

function writePrefs(): void {
  try {
    localStorage.setItem(SOUND_STORE, player.wanted ? "on" : "off");
    localStorage.setItem(VOLUME_STORE, String(player.volume));
  } catch {
    /* ignore */
  }
}

export function musicOn(): boolean {
  return readPrefs().on;
}

export function soundVolume(): number {
  return player.volume;
}

/** Set what should play: the episode (or "menu") and the mood of the screen. */
export function setMusic(id: string, mood: Mood): void {
  player.set(id, mood);
}

export function toggleMusic(): boolean {
  player.wanted = !player.wanted;
  writePrefs();
  if (player.wanted) player.start();
  else player.stop();
  return player.wanted;
}

export function setSoundVolume(volume: number): void {
  player.volume = Math.min(1, Math.max(0, volume));
  player.setVolume(player.volume);
  writePrefs();
}

/** Is sound on? Sound effects follow the same toggle as the music. */
export function soundOn(): boolean {
  return player.enabled || player.wanted;
}

/** Fixed corner dock. If music was left on, it starts at the first click (browsers need a gesture). */
export function installMusicToggle(): void {
  const prefs = readPrefs();
  player.wanted = prefs.on;
  player.volume = prefs.volume;

  const dock = document.createElement("div");
  dock.id = "sound-dock";

  const btn = document.createElement("button");
  btn.id = "music-toggle";
  btn.className = "secondary small";

  const vol = document.createElement("input");
  vol.id = "sound-volume";
  vol.type = "range";
  vol.min = "0";
  vol.max = "100";
  vol.step = "1";
  vol.setAttribute("aria-label", "Volume");

  const readout = document.createElement("span");
  readout.id = "sound-volume-readout";
  readout.setAttribute("aria-hidden", "true");

  const syncVolumeSlider = () => {
    const pct = String(Math.round(player.volume * 100));
    // Set the value after the slider is in the document so the thumb and
    // the accessible value match the stored volume (they used to read 0).
    vol.value = pct;
    vol.defaultValue = pct;
    vol.setAttribute("value", pct);
    vol.setAttribute("aria-valuenow", pct);
    vol.setAttribute("aria-valuetext", `${pct} percent`);
    readout.textContent = `${pct}%`;
  };

  const paint = () => {
    const on = player.wanted;
    btn.textContent = on ? "♪ Sound: on" : "♪ Sound: off";
    btn.setAttribute("aria-pressed", String(on));
    vol.disabled = !on;
    syncVolumeSlider();
  };
  btn.onclick = (e) => {
    e.stopPropagation();
    toggleMusic();
    paint();
  };
  vol.oninput = (e) => {
    e.stopPropagation();
    setSoundVolume(Number(vol.value) / 100);
    syncVolumeSlider();
  };
  dock.append(btn, vol, readout);
  document.body.appendChild(dock);
  paint();
  syncVolumeSlider();
  if (player.wanted) {
    const first = (e: Event) => {
      if (e.target === btn || e.target === vol) return;
      window.removeEventListener("pointerdown", first, true);
      window.removeEventListener("keydown", first, true);
      if (player.wanted && !player.enabled) {
        player.start();
        paint();
      }
    };
    window.addEventListener("pointerdown", first, true);
    window.addEventListener("keydown", first, true);
  }
}
