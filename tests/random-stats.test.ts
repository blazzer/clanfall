import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EpisodeSchema } from "../schema/episode";
import { randomVsHistory } from "../pipeline/random-stats";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const approved = readdirSync(join(root, "episodes/approved"))
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) =>
    EpisodeSchema.parse(JSON.parse(readFileSync(join(root, "episodes/approved", f), "utf8"))),
  );

/**
 * Known balance gap, approved by Stan on 2026-11-30 despite it: random play beats history in 54% of 1000 runs on
 * great-flotilla (guard wants under 50%). `it.fails` keeps CI green while recording the gap and starts failing as soon
 * as the episode is rebalanced, which is the cue to delete this entry.
 */
const KNOWN_TOO_EASY = new Set(["great-flotilla"]);

describe("random clicks vs history (1000 runs)", () => {
  for (const ep of approved) {
    (KNOWN_TOO_EASY.has(ep.id) ? it.fails : it)(`${ep.id}: most random runs score worse than history`, () => {
      const stats = randomVsHistory(ep, 1000);
      // Spec intent: random play should not routinely beat history
      expect(stats.lost).toBeGreaterThan(stats.better);
      expect(stats.lostPct).toBeGreaterThan(0.5);
    }, 60_000);
  }
});
