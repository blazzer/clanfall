import { describe, expect, it } from "vitest";
import { outcomeHtml, outcomeOf } from "../game/outcome";
import { chipsHtml } from "../game/hints";
import { miniEpisode } from "./fixtures/mini-episode";
import type { GameState } from "../engine";

const base = (over: Partial<GameState>): GameState =>
  ({ meters: { food: 50, unity: 50, strength: 50, honor: 50 }, relations: {}, trust: {}, lastAfter: null, ...over }) as GameState;

describe("outcomeOf", () => {
  const choice = { label: "Share the prey", after: "They eat.", effects: {} } as never;
  it("reports moved meters with direction and rough size only", () => {
    const o = outcomeOf(miniEpisode, base({}), base({ meters: { food: 30, unity: 55, strength: 50, honor: 50 } }), choice);
    expect(o.chips.map((c) => c.dir)).toEqual(["down", "up"]);
    expect(o.chips[0]!.text).toMatch(/a lot/);
    expect(o.chips[1]!.text).toMatch(/a little/);
    expect(JSON.stringify(o)).not.toMatch(/\b(20|5)\b/);
  });
  it("says so when nothing moved", () => {
    expect(outcomeHtml(outcomeOf(miniEpisode, base({}), base({}), choice))).toContain("Nothing important changed");
  });
  it("tracks trust changes", () => {
    const id = miniEpisode.companions?.[0]?.id;
    if (!id) return;
    const o = outcomeOf(miniEpisode, base({}), base({ trust: { [id]: 10 } }), choice);
    expect(o.chips[0]!.text).toMatch(/trusts you more/);
  });
});

describe("chipsHtml", () => {
  it("makes one framed chip per part", () => {
    expect(chipsHtml(["a", "b"]).match(/class="hint-chip"/g)).toHaveLength(2);
  });
});
