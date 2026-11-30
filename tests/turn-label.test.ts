import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { choose, currentCard, isOver, newGame } from "../engine";
import { EpisodeSchema } from "../schema/episode";
import { continueTurnLabel, displayTurn, playTurnLabel } from "../game/turn-label";
import { storySoFar } from "../game/explain";
import { miniEpisode } from "./fixtures/mini-episode";

describe("display turn counts choices, not skipped engine turns", () => {
  it("stays in step with engine turn when every turn has a card", () => {
    let s = newGame(miniEpisode, 1);
    expect(playTurnLabel(s, miniEpisode.turns)).toBe(`Turn 1/${miniEpisode.turns}`);
    expect(displayTurn(s)).toBe(s.turn);
    s = choose(miniEpisode, s, 0);
    expect(displayTurn(s)).toBe(s.turn);
    expect(continueTurnLabel(s, miniEpisode.turns)).toBe(`Continue (turn ${s.turn} of ${miniEpisode.turns})`);
  });

  it("does not jump on The Great Flotilla when an empty even turn is skipped", () => {
    const ep = EpisodeSchema.parse(
      JSON.parse(readFileSync("episodes/draft/great-flotilla.json", "utf8")),
    );
    let s = newGame(ep, 2, { difficulty: "normal" });
    const rows: { choices: number; engine: number; display: number }[] = [];
    let choices = 0;
    while (!isOver(s) && choices < 20) {
      rows.push({ choices, engine: s.turn, display: displayTurn(s) });
      const c = currentCard(ep, s);
      if (!c) break;
      s = choose(ep, s, 0);
      choices += 1;
    }
    const after5 = rows.find((r) => r.choices === 5)!;
    const after9 = rows.find((r) => r.choices === 9)!;
    expect(after5.engine).toBe(6);
    expect(after5.display).toBe(6);
    expect(after9.engine).toBe(11);
    expect(after9.display).toBe(10);
    expect(rows.every((r) => r.display === r.choices + 1)).toBe(true);
    expect(rows.some((r) => r.engine > r.display)).toBe(true);

    // Replay to the 10th card (9 choices done) and check the story log does not say Turn 11.
    let mid = newGame(ep, 2, { difficulty: "normal" });
    for (let i = 0; i < 9; i++) mid = choose(ep, mid, 0);
    expect(mid.turn).toBe(11);
    expect(displayTurn(mid)).toBe(10);
    expect(playTurnLabel(mid, ep.turns)).toBe("Turn 10/13");
    const story = storySoFar(ep, mid);
    expect(story).toContain("Turn 9");
    expect(story).not.toContain("Turn 11");
  });
});
