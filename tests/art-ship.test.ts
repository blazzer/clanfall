import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { usableManifest } from "../game/art";

const ART_ROOT = join(__dirname, "../art");

function manifests(): { id: string; raw: unknown }[] {
  if (!existsSync(ART_ROOT)) return [];
  return readdirSync(ART_ROOT)
    .map((id) => ({ id, path: join(ART_ROOT, id, "out", "manifest.json") }))
    .filter((x) => existsSync(x.path))
    .map((x) => ({ id: x.id, raw: JSON.parse(readFileSync(x.path, "utf8")) }));
}

describe("production art shipping", () => {
  const all = manifests();

  it("finds processed art manifests", () => {
    expect(all.map((x) => x.id).sort()).toEqual(
      expect.arrayContaining(["caesar-4-ides", "costly-win", "island-standoff", "long-frost", "marsh-withdrawal", "shared", "trapped-palace"]),
    );
  });

  it("ships only manifests whose review.status is approved", () => {
    const shipped = all.filter((x) => usableManifest(x.raw, false)).map((x) => x.id).sort();
    const approved = all
      .filter((x) => (x.raw as { review?: { status?: string } }).review?.status === "approved")
      .map((x) => x.id)
      .sort();
    expect(shipped).toEqual(approved);
    expect(shipped).toEqual(["caesar-4-ides", "costly-win", "island-standoff", "long-frost", "marsh-withdrawal", "shared", "trapped-palace"]);
  });

  it("does not ship draft placeholder art", () => {
    const drafts = all.filter((x) => (x.raw as { review?: { status?: string } }).review?.status === "draft").map((x) => x.id);
    expect(drafts.length).toBeGreaterThan(0);
    for (const id of drafts) {
      const raw = all.find((x) => x.id === id)!.raw;
      expect(usableManifest(raw, false), id).toBeNull();
    }
  });
});
