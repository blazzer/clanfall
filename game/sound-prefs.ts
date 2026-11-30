/** Legacy key: "on" | "off". Kept so existing player settings still apply. */
export const SOUND_STORE = "clanfall:music";
export const VOLUME_STORE = "clanfall:volume";

export type SoundPrefs = { on: boolean; volume: number };

export const DEFAULT_VOLUME = 0.8;

export function clampVolume(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_VOLUME;
  return Math.min(1, Math.max(0, n));
}

/** Pure parse of stored strings (legacy "on"/"off" plus a 0–1 or 0–100 volume). */
export function parseSoundPrefs(musicRaw: string | null, volumeRaw: string | null): SoundPrefs {
  let on = false;
  let volume = DEFAULT_VOLUME;
  if (musicRaw === "on") on = true;
  else if (musicRaw === "off") on = false;
  else if (musicRaw) {
    try {
      const p = JSON.parse(musicRaw) as { on?: unknown; volume?: unknown };
      if (p && typeof p.on === "boolean") on = p.on;
      if (typeof p.volume === "number") volume = p.volume;
    } catch {
      /* ignore */
    }
  }
  if (volumeRaw != null && volumeRaw !== "") {
    const v = Number(volumeRaw);
    if (Number.isFinite(v)) volume = v > 1 ? v / 100 : v;
  }
  return { on, volume: clampVolume(volume) };
}
