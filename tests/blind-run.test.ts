import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { choiceOrder } from "../engine/choice-order";
import { EpisodeSchema } from "../schema/episode";
import { blindStats, bestEndingId, BLIND_BEST_MAX } from "../pipeline/blind-stats";

describe("shown choice order (blind-run fix)", () => {
  it("is a permutation, stable for a seed and card, and varies across runs", () => {
    for (const n of [1, 2, 3, 4]) {
      const o = choiceOrder(42, "b1-x", n);
      expect([...o].sort()).toEqual(Array.from({ length: n }, (_, i) => i));
      expect(choiceOrder(42, "b1-x", n)).toEqual(o);
    }
    const firsts = new Set(Array.from({ length: 50 }, (_, s) => choiceOrder(s, "b1-x", 3)[0]));
    expect(firsts.size).toBe(3);
  });
  it("roughly uniform: each choice is on top about a third of the time", () => {
    const counts = [0, 0, 0];
    for (let s = 0; s < 3000; s++) counts[choiceOrder(s, "card", 3)[0]!]++;
    for (const c of counts) expect(c).toBeGreaterThan(800);
  });
  it("always tapping the top button no longer wins every run (caesar-4-ides used to survive 100%)", () => {
    const ep = EpisodeSchema.parse(JSON.parse(readFileSync("episodes/approved/caesar-4-ides.json", "utf8")));
    expect(blindStats(ep, "first", 200).survival).toBe(1); // the file order alone would
    const shown = blindStats(ep, "firstShown", 400);
    expect(shown.survival).toBeLessThan(0.7);
    expect(shown.best).toBeLessThanOrEqual(BLIND_BEST_MAX);
    expect(bestEndingId(ep)).toBe("quiet-dawn");
  });
});
