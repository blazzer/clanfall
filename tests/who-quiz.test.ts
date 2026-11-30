import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EpisodeSchema } from "../schema/episode";
import { buildQuiz, gradeQuiz } from "../game/who-quiz";
import { meterChanges } from "../game/meter-delta";
import { goodEnding, verdictFor } from "../game/verdict";
import { choose, currentCard, isOver, newGame, result } from "../engine";

const load = (id: string) => EpisodeSchema.parse(JSON.parse(readFileSync(`episodes/approved/${id}.json`, "utf8")));

describe("who-was-who quiz", () => {
  it("is built for history episodes, not the tutorial", () => {
    expect(buildQuiz(load("long-frost"), 1)).toBeNull();
    for (const id of ["caesar-4-ides", "island-standoff", "marsh-withdrawal"]) {
      const q = buildQuiz(load(id), 7);
      expect(q, id).not.toBeNull();
      expect(q!.options.slice().sort()).toEqual(q!.items.map((i) => i.answer).sort());
    }
  });
  it("shuffles the same way for the same seed and differently for others", () => {
    const ep = load("caesar-4-ides");
    expect(buildQuiz(ep, 3)!.options).toEqual(buildQuiz(ep, 3)!.options);
    const orders = new Set(Array.from({ length: 12 }, (_, s) => buildQuiz(ep, s)!.options.join("|")));
    expect(orders.size).toBeGreaterThan(1);
  });
  it("grades picks; a missing pick is wrong", () => {
    const q = buildQuiz(load("caesar-4-ides"), 1)!;
    const all = Object.fromEntries(q.items.map((i) => [i.key, i.answer]));
    expect(gradeQuiz(q, all)).toMatchObject({ score: q.items.length, total: q.items.length, wrong: [] });
    const first = q.items[0]!;
    const partial = { ...all, [first.key]: "nobody" };
    expect(gradeQuiz(q, partial).wrong).toEqual([first.key]);
    expect(gradeQuiz(q, {}).score).toBe(0);
  });
});

describe("meter changes", () => {
  const a = { food: 50, unity: 50, strength: 50, honor: 50 };
  it("reports direction and size, and nothing before the first choice", () => {
    expect(meterChanges(null, a)).toEqual([]);
    expect(meterChanges(a, { ...a, food: 40, honor: 55 })).toEqual([
      { key: "food", dir: "down", amount: 10 },
      { key: "honor", dir: "up", amount: 5 },
    ]);
    expect(meterChanges(a, a)).toEqual([]);
  });
});

describe("beat history needs a good ending", () => {
  it("goodEnding rejects zero or negative bonus, collapse and a fallen leader", () => {
    expect(goodEnding({ bonus: 35 })).toBe(true);
    expect(goodEnding({ bonus: 0 })).toBe(false);
    expect(goodEnding({ bonus: -40 })).toBe(false);
    expect(goodEnding({ bonus: 30, leaderFalls: true })).toBe(false);
    expect(goodEnding({ bonus: 30, collapseMeter: "food" })).toBe(false);
  });
  it("no run is Master strategist with a non-good ending", () => {
    for (const id of ["caesar-4-ides", "island-standoff", "marsh-withdrawal"]) {
      const ep = load(id);
      for (let seed = 1; seed <= 120; seed++) {
        let s = newGame(ep, seed);
        let g = 0;
        while (!isOver(s) && g++ < 60) s = choose(ep, s, (s.turn * 7 + seed) % (currentCard(ep, s)?.choices.length ?? 1));
        const v = verdictFor(ep, s);
        if (v.tier === "master") {
          expect(v.beatHistory).toBe(true);
          expect(goodEnding(result(ep, s).ending)).toBe(true);
        }
        if (v.tier === "win" && v.score > v.history && !ep.tutorial) {
          expect(goodEnding(result(ep, s).ending)).toBe(false);
          expect(v.beatHistory).toBe(false);
        }
      }
    }
  });
});
