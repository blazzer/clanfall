import { describe, expect, it } from "vitest";
import { computeBadgeStories, loadApproved } from "../pipeline/badge-stories";
import { BADGE_STORIES, EMPTY_BADGES, storiesFor, evaluateBadges, badgesInStory, storyCount, parseBadges, type Wave } from "../game/achievements";
import { badgesHtml } from "../game/badges-view";
import { endingsAlbumHtml } from "../game/endings-album";
import { choose, isOver, newGame, currentCard } from "../engine";
import wavesData from "../episodes/waves.json";

const eps = loadApproved();
const waves: Wave[] = wavesData.waves;
const NOW = "2026-12-01T10:00:00.000Z";

describe("episodes/badge-stories.json", () => {
  it("is up to date with the approved episodes (run: npx tsx pipeline/badge-stories.ts --write)", () => {
    expect(computeBadgeStories(eps)).toEqual(BADGE_STORIES);
  });
  it("only names real stories, and every story has a history ending that is not a collapse", () => {
    const ids = eps.map((e) => e.id);
    for (const k of ["leader-falls", "kept-a-friend", "friends-with-everyone", "matched-history"] as const) for (const id of storiesFor(k)) expect(ids).toContain(id);
    expect(BADGE_STORIES).not.toHaveProperty("matched-history");
    expect(storiesFor("matched-history")).toEqual(Object.keys(BADGE_STORIES.historyEndings).sort());
    for (const ep of eps) {
      const h = BADGE_STORIES.historyEndings[ep.id] ?? [];
      expect(h.length).toBeGreaterThan(0);
      for (const id of h) expect(ep.endings.find((e) => e.id === id)?.collapseMeter).toBeUndefined();
    }
  });
});

describe("per-story badges", () => {
  const caesar = eps.find((e) => e.id === "caesar-4-ides")!;
  const flotilla = eps.find((e) => e.id === "great-flotilla")!;
  const progress = (found: Record<string, string[]>) => eps.map((ep) => ({ ep, found: found[ep.id] ?? [] }));

  it("a leader fall of any cause counts in that story, retroactively from records", () => {
    for (const ending of caesar.endings.filter((e) => e.leaderFalls && !e.collapseMeter)) {
      const r = evaluateBadges({ waves, progress: progress({ [caesar.id]: [ending.id] }), prev: EMPTY_BADGES, now: NOW });
      expect(r.state.perStory["leader-falls"]).toEqual([caesar.id]);
      expect(r.fresh).toContain("leader-falls");
    }
  });
  it("matched history is the story's historical ending only", () => {
    const hist = BADGE_STORIES.historyEndings[flotilla.id]![0]!;
    const other = flotilla.endings.find((e) => !e.collapseMeter && e.id !== hist)!.id;
    expect(evaluateBadges({ waves, progress: progress({ [flotilla.id]: [other] }), prev: EMPTY_BADGES, now: NOW }).state.perStory["matched-history"]).toBeUndefined();
    const r = evaluateBadges({ waves, progress: progress({ [flotilla.id]: [hist] }), prev: EMPTY_BADGES, now: NOW });
    expect(r.state.perStory["matched-history"]).toEqual([flotilla.id]);
    expect(r.fresh).toContain("matched-history");
  });
  it("a finished run records the story and the counters only count qualifying stories", () => {
    let s = newGame(flotilla, 1);
    // Follow the historical choices so the run ends on the historical ending.
    while (!isOver(s)) {
      const c = currentCard(flotilla, s)!;
      const i = c.choices.findIndex((x) => x.historical);
      s = choose(flotilla, s, i < 0 ? 0 : i);
    }
    const r = evaluateBadges({ waves, progress: progress({}), prev: EMPTY_BADGES, run: { ep: flotilla, state: s }, now: NOW });
    const hist = BADGE_STORIES.historyEndings[flotilla.id]!;
    expect(Boolean(r.state.perStory["matched-history"]?.includes(flotilla.id))).toBe(hist.includes(s.endingId!));
    const polluted = { ...EMPTY_BADGES, perStory: { "leader-falls": ["great-flotilla", "caesar-4-ides"] } };
    expect(storyCount(polluted, "leader-falls")).toEqual({ have: 1, total: BADGE_STORIES["leader-falls"].length });
    expect(badgesInStory(polluted, "caesar-4-ides")).toEqual(["leader-falls"]);
  });
  it("parses and renders the counter", () => {
    const st = parseBadges({ earned: { "matched-history": NOW }, perStory: { "matched-history": ["caesar-4-ides", "bad id!"] } });
    expect(st.perStory["matched-history"]).toEqual(["caesar-4-ides"]);
    const html = badgesHtml(waves, st);
    expect(html).toContain(`1 of ${storiesFor("matched-history").length} stories`);
    expect(html).toMatch(/0 of 1 story/);
  });
});

describe("endings collection extras", () => {
  it("lists reached collapse endings (not counted), history cards and the story's badges", () => {
    const ep = eps[0]!;
    const collapse = ep.endings.find((e) => e.collapseMeter)!;
    const html = endingsAlbumHtml([ep], () => [], {
      rawFoundFor: () => [collapse.id],
      cardsFor: () => [{ id: `event:${ep.id}`, title: "The event", kicker: "What happened" }],
      badgesFor: () => [{ icon: "✕", name: "A Leader Falls" }],
    });
    expect(html).toContain("Other endings you have reached");
    expect(html).toContain(`data-ending-open="${ep.id}|${collapse.id}"`);
    expect(html).toContain("Endings found: 0 of");
    expect(html).toContain("History cards from this story");
    expect(html).toContain(`data-history-card="event:${ep.id}"`);
    expect(html).toContain("A Leader Falls");
  });
  it("shows nothing extra when there is nothing to show", () => {
    const html = endingsAlbumHtml([eps[0]!], () => [], { rawFoundFor: () => [], cardsFor: () => [], badgesFor: () => [] });
    expect(html).not.toContain("Other endings");
    expect(html).not.toContain("History cards from this story");
    expect(html).not.toContain("story-badges");
  });
});
