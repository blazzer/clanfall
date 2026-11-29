import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EpisodeSchema } from "../schema/episode";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("EpisodeSchema", () => {
  it("parses episodes/approved/island-standoff.json", () => {
    const raw = JSON.parse(
      readFileSync(join(root, "episodes/approved/island-standoff.json"), "utf8"),
    );
    const parsed = EpisodeSchema.safeParse(raw);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.id).toBe("island-standoff");
      expect(parsed.data.schemaVersion).toBe(1);
      expect(parsed.data.beats.length).toBeGreaterThan(0);
    }
  });
});
