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
      expect.arrayContaining(["caesar-4-ides", "costly-win", "council-splits", "cut-off-den", "great-flotilla", "high-crossing", "island-standoff", "long-frost", "marsh-withdrawal", "shared", "trapped-palace", "walls-within-walls"]),
    );
  });

  it("ships only manifests whose review.status is approved", () => {
    const shipped = all.filter((x) => usableManifest(x.raw, false)).map((x) => x.id).sort();
    const approved = all
      .filter((x) => (x.raw as { review?: { status?: string } }).review?.status === "approved")
      .map((x) => x.id)
      .sort();
    expect(shipped).toEqual(approved);
    expect(shipped).toEqual(["caesar-4-ides", "costly-win", "council-splits", "cut-off-den", "great-flotilla", "high-crossing", "island-standoff", "long-frost", "marsh-withdrawal", "shared", "trapped-palace", "walls-within-walls"]);
  });

  it("does not ship draft placeholder art", () => {
    const ok = { episodeId: "x", complete: true, assets: {}, review: { status: "approved" } };
    expect(usableManifest(ok, false)).not.toBeNull();
    for (const raw of [{ ...ok, review: { status: "draft" } }, { ...ok, review: undefined }]) {
      expect(usableManifest(raw, false)).toBeNull();
    }
    for (const x of all.filter((y) => (y.raw as { review?: { status?: string } }).review?.status === "draft")) {
      expect(usableManifest(x.raw, false), x.id).toBeNull();
    }
  });
});
