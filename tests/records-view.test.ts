import { describe, expect, it } from "vitest";
import { DEFAULT_RECORDS_VIEW, recordsCompareHtml, recordsShell, visibleEpisodes, type EpisodeSummary } from "../game/records";
import type { EpisodeRecord } from "../game/storage";
import { mergeBest } from "../game/backup";

const eps: EpisodeSummary[] = ["a", "b", "c", "d"].map((id) => ({ id, title: `Story ${id}`, endingCount: 4 }));
const recs: Record<string, EpisodeRecord> = {
  "ANNA:a": { bestScore: 50, beatHistory: false, bestStars: 2, lastPlayed: "2026-01-05T00:00:00Z" },
  "ANNA:c": { bestScore: 90, beatHistory: true, bestStars: 3, lastPlayed: "2026-01-02T00:00:00Z" },
  "ANNA:d": { bestScore: 0, beatHistory: false, bestStars: 0, collapsed: true },
  "BEN:b": { bestScore: 70, beatHistory: false, bestStars: 2 },
};
const load = (p: string, id: string) => recs[`${p}:${id}`] ?? null;
const ids = (v: Partial<typeof DEFAULT_RECORDS_VIEW>, players = ["ANNA"]) =>
  visibleEpisodes(eps, players, "ANNA", load, { ...DEFAULT_RECORDS_VIEW, ...v }).map((e) => e.id);

describe("Best runs view", () => {
  it("defaults to played only, in episode order", () => {
    expect(DEFAULT_RECORDS_VIEW).toEqual({ playedOnly: true, sort: "episode" });
    expect(ids({})).toEqual(["a", "c", "d"]);
  });
  it("all shows every episode; another player's runs count as played", () => {
    expect(ids({ playedOnly: false })).toEqual(["a", "b", "c", "d"]);
    expect(ids({}, ["ANNA", "BEN"])).toEqual(["a", "b", "c", "d"]);
  });
  it("sorts by score, unscored last", () => {
    expect(ids({ playedOnly: false, sort: "score-desc" })).toEqual(["c", "a", "b", "d"]);
    expect(ids({ playedOnly: false, sort: "score-asc" })).toEqual(["a", "c", "b", "d"]);
  });
  it("sorts by last played, undated last", () => {
    expect(ids({ playedOnly: false, sort: "recent" })).toEqual(["a", "c", "b", "d"]);
  });
  it("renders controls, cover, and an artwork button per row (no text on it)", () => {
    const html = recordsCompareHtml("ANNA", ["ANNA"], eps, load, { coverFor: (id) => `/art/${id}.png` });
    expect(html).toContain('id="rec-played" checked');
    expect(html).toContain('<option value="episode" selected>');
    expect(html).toContain('url(/art/a.png)');
    expect(html.match(/class="endings-art"/g)).toHaveLength(3);
    expect(html).toContain('data-story-open="a"');
    expect(html).not.toContain("Story b");
  });
  it("on a fresh profile, offers the tutorial in one click", () => {
    const html = recordsCompareHtml("ANNA", ["ANNA"], eps, () => null, { tutorialId: "a" });
    expect(html).toContain("Nothing yet - start playing!");
    expect(html).toContain('data-play-tutorial="a"');
    expect(recordsCompareHtml("ANNA", ["ANNA"], eps, () => null, { view: { playedOnly: false, sort: "episode" }, tutorialId: "a" })).not.toContain("start playing");
  });
  it("puts Badges above Best runs", () => {
    const html = recordsShell("ANNA", `<section id="records-badges"></section>`, `<section id="records-compare"></section>`);
    expect(html.indexOf("records-badges")).toBeLessThan(html.indexOf("records-compare"));
  });
  it("backup merge keeps the later play date", () => {
    expect(mergeBest({ bestScore: 1, lastPlayed: "2026-01-02" }, { bestScore: 2, lastPlayed: "2026-01-09" })!.lastPlayed).toBe("2026-01-09");
  });
});
