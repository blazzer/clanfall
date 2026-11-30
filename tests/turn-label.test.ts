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

  it("never jumps on The Great Flotilla, even if an engine turn is skipped", () => {
    // The draft's content may or may not leave empty turns; the invariant is that
    // the visible turn always equals choices made + 1 and never runs ahead of the engine.
    const ep = EpisodeSchema.parse(
      JSON.parse(readFileSync("episodes/approved/great-flotilla.json", "utf8")),
    );
    for (const seed of [1, 2, 3, 4, 5]) {
      let s = newGame(ep, seed, { difficulty: "normal" });
      let choices = 0;
      while (!isOver(s) && choices < 20) {
        expect(displayTurn(s)).toBe(choices + 1);
        expect(displayTurn(s)).toBeLessThanOrEqual(s.turn);
        expect(playTurnLabel(s, ep.turns)).toBe(`Turn ${choices + 1}/${ep.turns}`);
        if (!currentCard(ep, s)) break;
        s = choose(ep, s, 0);
        choices += 1;
      }
      if (choices > 1) {
        const story = storySoFar(ep, s);
        expect(story).not.toContain(`Turn ${choices + 1}`);
      }
    }
  });
});
