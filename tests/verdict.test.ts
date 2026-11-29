import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { choose, currentCard, isOver, newGame } from "../engine";
import type { GameState } from "../engine";
import { EpisodeSchema } from "../schema/episode";
import { verdictFor } from "../game/verdict";

const ep = EpisodeSchema.parse(JSON.parse(readFileSync("episodes/approved/caesar-4-ides.json", "utf8")));
function play(seed: number, pick: (s: GameState) => number): GameState {
  let s = newGame(ep, seed);
  let guard = 0;
  while (!isOver(s) && guard++ < 60) s = choose(ep, s, pick(s) % (currentCard(ep, s)?.choices.length ?? 1));
  return s;
}
describe("verdict", () => {
  it("every finished run maps to exactly one tier with a headline and a reason", () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      const v = verdictFor(ep, play(seed, (s) => s.turn + seed));
      seen.add(v.tier);
      expect(v.why.length).toBeGreaterThan(10);
      if (v.tier === "lose") expect(v.headline).toBe("Uh-oh, you lose.");
      if (v.tier === "win") expect(v.headline).toBe("Congratulations, you've made it!");
      if (v.tier === "master") expect(v.headline).toBe("Master strategist!");
    }
    expect(seen.has("lose") || seen.has("win")).toBe(true);
  });
  it("a collapse names the meter that ran out", () => {
    for (let seed = 1; seed <= 200; seed++) {
      const s = play(seed, () => 0);
      const v = verdictFor(ep, s);
      if (v.tier === "lose" && Object.values(s.meters).some((x) => x <= 0)) {
        expect(v.why).toMatch(/hit zero/);
        return;
      }
    }
  });
});
