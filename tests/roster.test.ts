import { describe, expect, it } from "vitest";
import { companionToll } from "../game/roster";
import { miniEpisode } from "./fixtures/mini-episode";
import type { GameState } from "../engine";

function state(over: Partial<GameState> = {}): GameState {
  return {
    seed: 1,
    rng: 1,
    turn: 8,
    meters: { food: 50, unity: 50, strength: 50, honor: 50 },
    relations: {},
    trust: {},
    flags: [],
    usedPoolIds: [],
    pendingDelayed: [],
    deadCompanions: [],
    turnedCompanions: [],
    fallenMemorials: [],
    events: [],
    currentCardId: null,
    over: true,
    endingId: "ok",
    playerSpecies: "cat",
    factionSpecies: { player: "cat" },
    log: [],
    lastAfter: null,
    lastDelayedMessages: [],
    difficulty: "normal",
    rewindSnapshot: null,
    ...over,
  };
}

describe("companionToll", () => {
  it("is silent when everyone stayed", () => {
    expect(companionToll(miniEpisode, state())).toBe("");
  });

  it("names fallen and turned companions without changing the ending itself", () => {
    expect(companionToll(miniEpisode, state({ deadCompanions: ["moss"] }))).toBe("Moss-Paw fell.");
    expect(
      companionToll(miniEpisode, state({ deadCompanions: ["moss"], turnedCompanions: ["ash"] })),
    ).toBe("Moss-Paw fell, and Ash-Ear turned against you.");
  });
});
