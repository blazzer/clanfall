import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EpisodeSchema } from "../schema/episode";
import { sortForList, tagline, winEndingId } from "../game/episodes";

const eps = readdirSync("episodes/approved")
  .filter((f) => f.endsWith(".json"))
  .map((f) => EpisodeSchema.parse(JSON.parse(readFileSync(`episodes/approved/${f}`, "utf8"))));

describe("episode list helpers", () => {
  it("win ending is a real non-collapse, leader-survives ending with the top bonus", () => {
    for (const ep of eps) {
      const id = winEndingId(ep)!;
      const e = ep.endings.find((x) => x.id === id)!;
      expect(e.collapseMeter ?? e.collapse ?? e.leaderFalls).toBeFalsy();
      for (const o of ep.endings.filter((x) => !x.collapseMeter && !x.collapse && !x.leaderFalls)) {
        expect(e.bonus).toBeGreaterThanOrEqual(o.bonus);
      }
    }
  });
  it("every episode has a one-line tagline; tutorial sorts first", () => {
    for (const ep of eps) expect(tagline(ep).length).toBeGreaterThan(10);
    expect(sortForList(eps)[0]!.tutorial).toBe(true);
  });
});
