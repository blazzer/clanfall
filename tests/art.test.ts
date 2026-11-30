import { describe, expect, it } from "vitest";
import {
  EMPTY_ART,
  companionUrl,
  denUrl,
  endingUrl,
  resolveEndingUrl,
  keyArtUrl,
  leaderUrl,
  playSceneUrl,
  playerLookUrl,
  roleUrl,
  usableManifest,
  type Art,
} from "../game/art";

const raw = (status: string) => ({
  episodeId: "e1",
  review: { status },
  assets: {
    keyArt: "key-art.png",
    den: "den.png",
    endings: { good: "ending-good.png" },
    portraits: { wren: { alive: "w.png", fallen: "w.f.png" } },
    leaders: { marsh: "l.png" },
  },
});
const shared = {
  episodeId: "shared",
  review: { status: "approved" },
  assets: { roles: { scout: "role-scout.png" }, collapse: { food: "c-food.png" }, leaderLooks: { "1": "a.png", "2": "b.png" } },
};

describe("art manifests", () => {
  it("accepts approved, accepts draft only in dev, rejects junk", () => {
    expect(usableManifest(raw("approved"), false)).not.toBeNull();
    expect(usableManifest(raw("draft"), false)).toBeNull();
    expect(usableManifest(raw("draft"), true)).not.toBeNull();
    expect(usableManifest({ nope: 1 }, true)).toBeNull();
    expect(usableManifest(null, true)).toBeNull();
  });

  it("resolves urls, with per-asset fallback to null", () => {
    const art: Art = {
      episode: usableManifest(raw("approved"), false),
      shared: usableManifest(shared, false),
      base: "./",
    };
    expect(keyArtUrl(art)).toBe("./art/e1/key-art.png");
    expect(denUrl(art)).toBe("./art/e1/den.png");
    expect(endingUrl(art, "good")).toBe("./art/e1/ending-good.png");
    expect(endingUrl(art, "missing", "food")).toBe("./art/shared/c-food.png");
    expect(endingUrl(art, "missing")).toBeNull();
    expect(resolveEndingUrl(art, { id: "good" })).toBe("./art/e1/ending-good.png");
    expect(resolveEndingUrl(art, { id: "walk-home", leaderFalls: true }, [
      { id: "walk-home", leaderFalls: true },
      { id: "good", leaderFalls: true },
    ])).toBe("./art/e1/ending-good.png");
    expect(companionUrl(art, "wren", "fallen")).toBe("./art/e1/w.f.png");
    expect(companionUrl(art, "wren", "turned")).toBe("./art/e1/w.png"); // falls back to alive
    expect(companionUrl(art, "nobody")).toBeNull();
    expect(leaderUrl(art, "marsh")).toBe("./art/e1/l.png");
    expect(roleUrl(art, "scout")).toBe("./art/shared/role-scout.png");
    expect(roleUrl(art, "healer")).toBeNull();
    expect(playerLookUrl(art, "ABC:e1")).toBe(playerLookUrl(art, "ABC:e1"));
    expect(playerLookUrl(art, "ABC:e1")).toMatch(/shared\/[ab]\.png$/);
    expect(playSceneUrl(art, "deputy")).toBe("./art/e1/den.png");
    expect(playSceneUrl(art, "scout")).toBe("./art/e1/key-art.png");
    expect(playSceneUrl(art, "envoy")).toBe("./art/e1/key-art.png");
  });

  it("runs with zero art", () => {
    for (const f of [keyArtUrl, denUrl]) expect(f(EMPTY_ART)).toBeNull();
    expect(companionUrl(EMPTY_ART, "x")).toBeNull();
    expect(leaderUrl(EMPTY_ART, "x")).toBeNull();
    expect(roleUrl(EMPTY_ART, "scout")).toBeNull();
    expect(playerLookUrl(EMPTY_ART, "s")).toBeNull();
    expect(endingUrl(EMPTY_ART, "x", "food")).toBeNull();
    expect(playSceneUrl(EMPTY_ART, "scout")).toBeNull();
  });
});
