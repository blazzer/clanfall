import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { FacetsSchema } from "../schema/facets";
import { UpcomingListSchema } from "../schema/upcoming";
import { NO_FILTER, matches } from "../game/facets";

const facets = FacetsSchema.parse(JSON.parse(readFileSync("episodes/facets.json", "utf8")));
const upcoming = UpcomingListSchema.parse(JSON.parse(readFileSync("episodes/upcoming.json", "utf8")));
const played = readdirSync("episodes/approved").map((f) => f.replace(".json", ""));

describe("facets", () => {
  it("cover every playable and upcoming story", () => {
    for (const id of [...played, ...upcoming.map((u) => u.id)]) expect(facets[id], id).toBeTruthy();
  });
  it("filter by kind and strain", () => {
    expect(matches(facets, "cut-off-den", NO_FILTER)).toBe(true);
    expect(matches(facets, "cut-off-den", { kind: "siege", strain: null })).toBe(true);
    expect(matches(facets, "cut-off-den", { kind: "court", strain: null })).toBe(false);
    expect(matches(facets, "cut-off-den", { kind: "siege", strain: "unity" })).toBe(false);
  });
});
