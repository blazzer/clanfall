import { describe, expect, it } from "vitest";
import { clampVolume, DEFAULT_VOLUME, parseSoundPrefs } from "../game/sound-prefs";

describe("parseSoundPrefs", () => {
  it("reads the legacy on/off flag and a default volume", () => {
    expect(parseSoundPrefs(null, null)).toEqual({ on: false, volume: 0.8 });
    expect(parseSoundPrefs("on", null).on).toBe(true);
    expect(parseSoundPrefs("off", "0.4")).toEqual({ on: false, volume: 0.4 });
    expect(parseSoundPrefs("on", "50")).toEqual({ on: true, volume: 0.5 });
  });

  it("defaults a brand-new profile to 80% volume", () => {
    const fresh = parseSoundPrefs(null, null);
    expect(fresh.volume).toBe(DEFAULT_VOLUME);
    expect(Math.round(fresh.volume * 100)).toBe(80);
  });

  it("clamps volume to 0–1", () => {
    expect(clampVolume(-1)).toBe(0);
    expect(clampVolume(2)).toBe(1);
  });
});
