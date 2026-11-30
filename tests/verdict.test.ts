import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { choose, currentCard, isOver, newGame } from "../engine";
import type { GameState } from "../engine";
import { EpisodeSchema } from "../schema/episode";
import { verdictFor, winHeadlineFor, winShakiness } from "../game/verdict";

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
      if (v.tier === "win") {
        expect([
          "Congratulations, you've made it!",
          "You made it... just barely",
          "You survived, but at a cost",
          "You held on by a whisker",
        ]).toContain(v.headline);
        expect(v.stars).toBe(2);
      }
      if (v.tier === "master") {
        expect(v.headline).toBe("Master strategist!");
        expect(v.stars).toBe(3);
      }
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
  it("scales the win banner for shaky runs without changing stars", () => {
    expect(winHeadlineFor(null)).toBe("Congratulations, you've made it!");
    expect(winHeadlineFor("barely")).toBe("You made it... just barely");
    expect(winHeadlineFor("cost")).toBe("You survived, but at a cost");
    expect(winHeadlineFor("whisker")).toBe("You held on by a whisker");
    for (let seed = 1; seed <= 80; seed++) {
      const s = play(seed, (st) => st.turn + seed);
      const v = verdictFor(ep, s);
      if (v.tier !== "win" && v.tier !== "master") continue;
      const stars = v.stars;
      const cost = verdictFor(ep, { ...s, turnedCompanions: ["someone"] });
      expect(cost.stars).toBe(stars);
      if (v.tier === "win") {
        expect(cost.headline).toBe("You survived, but at a cost");
        const barely = winShakiness({
          ...s,
          deadCompanions: [],
          turnedCompanions: [],
          meters: { ...s.meters, strength: 2 },
        });
        expect(barely).toBe("barely");
      }
      if (v.tier === "master") expect(cost.headline).toBe("Master strategist!");
      return;
    }
  });
});
