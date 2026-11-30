import { describe, expect, it } from "vitest";
import { choose, newGame } from "../engine";
import { collapseSuggestion, drainLog, suggestRecovery } from "../game/collapse-review";
import { replayToTurn } from "../game/replay";
import { collapseEpisode, miniEpisode } from "./fixtures/mini-episode";
import type { Episode } from "../schema/episode";

const drainPathEpisode: Episode = {
  ...miniEpisode,
  id: "drain-path",
  turns: 4,
  startMeters: { food: 40, unity: 50, strength: 50, honor: 50 },
  beats: [
    {
      id: "d1",
      turn: 1,
      speaker: "elder",
      text: "A nibble.",
      choices: [
        { id: "nibble", label: "Share a little", effects: { meters: { food: -5 } } },
        { id: "wait1", label: "Wait", historical: true, effects: {} },
      ],
    },
    {
      id: "d2",
      turn: 2,
      speaker: "elder",
      text: "A hard winter share.",
      choices: [
        { id: "big", label: "Open the last stores", effects: { meters: { food: -25 } } },
        { id: "wait2", label: "Wait", historical: true, effects: {} },
      ],
    },
    {
      id: "d3",
      turn: 3,
      speaker: "elder",
      text: "Still hungry.",
      choices: [
        { id: "more", label: "Share again", effects: { meters: { food: -5 } } },
        { id: "wait3", label: "Wait", historical: true, effects: {} },
      ],
    },
    {
      id: "d4",
      turn: 4,
      speaker: "elder",
      text: "The store is empty.",
      choices: [
        { id: "last", label: "Empty the corners", effects: { meters: { food: -20 } } },
        { id: "wait4", label: "Wait", historical: true, effects: {} },
      ],
    },
  ],
  pool: [],
};

describe("collapse review", () => {
  it("lists the choice that drained the meter that hit zero", () => {
    let s = newGame(collapseEpisode, 1);
    s = choose(collapseEpisode, s, 0); // Burn the stores, food -10
    expect(s.over).toBe(true);
    const events = drainLog(collapseEpisode, s, "food");
    expect(events.length).toBeGreaterThan(0);
    expect(events[0]!.label).toMatch(/Burn/);
    expect(events[0]!.delta).toBe(-10);
    expect(collapseSuggestion("food")).toMatch(/Prey/);
  });

  it("omits the hints tip when hints were already on", () => {
    expect(collapseSuggestion("food", false)).toMatch(/Hints will say/);
    expect(collapseSuggestion("food", true)).not.toMatch(/Hints will say/);
    expect(collapseSuggestion("food", true)).toMatch(/protect Prey/);
  });

  it("points back to the turn with the biggest drain, not the last hopeless turn", () => {
    let s = newGame(drainPathEpisode, 1);
    s = choose(drainPathEpisode, s, 0); // -5
    s = choose(drainPathEpisode, s, 0); // -25, the big drop
    s = choose(drainPathEpisode, s, 0); // -5
    s = choose(drainPathEpisode, s, 0); // collapse
    expect(s.over).toBe(true);
    const rec = suggestRecovery(drainPathEpisode, s, "food");
    expect(rec).toEqual({ turn: 2, reason: "drop" });
    const back = replayToTurn(drainPathEpisode, s, rec!.turn);
    expect(back.over).toBe(false);
    expect(back.turn).toBe(2);
    expect(back.meters.food).toBeGreaterThan(20);
  });
});
