import { cpSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { approveEpisode } from "../pipeline/approve";

describe("approve --restamp", () => {
  it("re-stamps an approved episode's review metadata only, and still refuses bot names", () => {
    const root = mkdtempSync(join(tmpdir(), "clanfall-"));
    mkdirSync(join(root, "episodes/approved"), { recursive: true });
    cpSync("episodes/approved/caesar-4-ides.json", join(root, "episodes/approved/caesar-4-ides.json"));
    expect(approveEpisode("caesar-4-ides", "stan-delegated", root, { restamp: true }).ok).toBe(false);
    expect(approveEpisode("caesar-4-ides", "Stan Ostashewski", root).ok).toBe(false);
    const r = approveEpisode("caesar-4-ides", "Stan Ostashewski", root, { restamp: true });
    expect(r.ok, r.message).toBe(true);
    {
      const before = JSON.parse(readFileSync("episodes/approved/caesar-4-ides.json", "utf8"));
      const after = JSON.parse(readFileSync(join(root, "episodes/approved/caesar-4-ides.json"), "utf8"));
      expect(after.review.reviewer).toBe("Stan Ostashewski");
      expect({ ...after, review: 0 }).toEqual({ ...before, review: 0 });
    }
  });
});
