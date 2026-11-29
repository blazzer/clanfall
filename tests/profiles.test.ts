import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { newGame } from "../engine";
import { EpisodeSchema } from "../schema/episode";
import { buildProfile } from "../game/profiles";

const ep = EpisodeSchema.parse(JSON.parse(readFileSync("episodes/approved/long-frost.json", "utf8")));

describe("profiles", () => {
  const state = newGame(ep, 1);
  it("player profile has who/where/goal", () => {
    const p = buildProfile(ep, state, "you")!;
    expect(p.name).toBe("You");
    expect(p.subtitle).toContain("Oak Clan");
    expect(p.lines.join(" ")).toContain("Goal:");
  });
  it("every companion and leader has a background", () => {
    for (const c of ep.companions ?? []) {
      expect(c.background, c.id).toBeTruthy();
      expect(buildProfile(ep, state, `companion:${c.id}`)!.lines[0]).toBe(c.background);
    }
    for (const f of ep.factions.filter((x) => x.leader)) {
      expect(buildProfile(ep, state, `leader:${f.id}`)!.lines[0]).toBe(f.leader!.background);
    }
  });
  it("fallen companion shows memorial; unknown keys are null", () => {
    const fallen = { ...state, deadCompanions: ["lark"] };
    const p = buildProfile(ep, fallen, "companion:lark")!;
    expect(p.status).toBe("fallen");
    expect(p.lines).toContain(ep.companions!.find((c) => c.id === "lark")!.memorial);
    expect(buildProfile(ep, state, "companion:nope")).toBeNull();
    expect(buildProfile(ep, state, "bogus")).toBeNull();
  });
});
