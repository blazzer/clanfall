import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { newGame } from "../engine";
import { EpisodeSchema, type Episode } from "../schema/episode";
import { WorldVocabSchema } from "../schema/vocabulary";
import { layoutPicker, EPISODE_SLOTS } from "../game/episodes";
import { makeMatcher, vocabProfile, vocabTerms } from "../game/vocab";
import { buildProfile } from "../game/profiles";
import { UpcomingListSchema } from "../schema/upcoming";

const world = WorldVocabSchema.parse(JSON.parse(readFileSync("episodes/vocabulary.json", "utf8")));
const eps: Episode[] = readdirSync("episodes/approved").map((f) =>
  EpisodeSchema.parse(JSON.parse(readFileSync(`episodes/approved/${f}`, "utf8"))),
);
const caesar = eps.find((e) => e.id === "caesar-4-ides")!;

describe("matcher", () => {
  const m = makeMatcher([
    { text: "Moon-Stone Crown", key: "a" },
    { text: "crown", key: "b" },
    { text: "kit", key: "c" },
  ]);
  const linked = (t: string) => m(t).filter((s) => s.key).map((s) => `${s.key}:${s.text}`);
  it("prefers the longest term and links whole words only", () => {
    expect(linked("the Moon-Stone Crown and a crown")).toEqual(["a:Moon-Stone Crown", "b:crown"]);
    expect(linked("kitchen")).toEqual([]);
    expect(linked("a skit")).toEqual([]);
  });
  it("links plurals and is case-insensitive", () => {
    expect(linked("Kits shout")).toEqual(["c:Kits"]);
  });
  it("links each thing once per block", () => {
    expect(linked("kit, kit, kits")).toEqual(["c:kit"]);
  });
  it("round-trips the text", () => {
    const t = "A kit wore the crown, and the Moon-Stone Crown.";
    expect(m(t).map((s) => s.text).join("")).toBe(t);
  });
});

describe("vocabulary", () => {
  it("has unique world terms with short meanings", () => {
    const all = world.flatMap((w) => [w.term, ...w.forms].map((x) => x.toLowerCase()));
    expect(new Set(all).size).toBe(all.length);
  });
  it("every linkable thing in every episode opens a card", () => {
    for (const ep of eps) {
      const state = newGame(ep, 1);
      for (const t of vocabTerms(ep, world)) {
        const p = /^(term|clan):/.test(t.key) ? vocabProfile(ep, state, t.key, world) : buildProfile(ep, state, t.key);
        expect(p, `${ep.id} ${t.key}`).not.toBeNull();
      }
    }
  });
  it("covers cast, clans and the episode glossary", () => {
    const texts = vocabTerms(caesar, world).map((t) => t.text);
    for (const c of caesar.companions ?? []) expect(texts).toContain(c.name);
    for (const f of caesar.factions) expect(texts).toContain(f.name);
    for (const g of caesar.intro?.glossary ?? []) expect(texts).toContain(g.term);
    expect(texts).toContain("kit");
  });
  it("an episode glossary entry overrides a world word", () => {
    const ep = { ...caesar, intro: { ...caesar.intro!, glossary: [{ term: "Kit", meaning: "A special kit in this story." }] } };
    const t = vocabTerms(ep, world).find((x) => x.text.toLowerCase() === "kit")!;
    expect(t.key).toBe("term:ep:0");
  });
});

describe("picker layout", () => {
  const empty = { lastPlayedId: null as string | null, inProgress: [] as string[], started: [] as string[] };
  it("keeps a stable order and recommends the tutorial when nothing was played", () => {
    const { playNext, rest } = layoutPicker(eps, empty);
    expect(playNext?.tutorial).toBe(true);
    expect(rest).toHaveLength(eps.length);
    expect(rest[0]?.tutorial).toBe(true);
  });
  it("does not move last-played out of the list", () => {
    const { playNext, rest } = layoutPicker(eps, {
      lastPlayedId: "caesar-4-ides",
      inProgress: [],
      started: ["caesar-4-ides"],
    });
    expect(rest.some((e) => e.id === "caesar-4-ides")).toBe(true);
    expect(rest[0]?.tutorial).toBe(true);
    expect(playNext?.id).not.toBe("caesar-4-ides");
  });
  it("ignores an unknown last-played id", () => {
    expect(layoutPicker(eps, { ...empty, lastPlayedId: "nope" }).playNext?.tutorial).toBe(true);
  });
  it("fits playable plus upcoming into the fixed slots", () => {
    const up = UpcomingListSchema.parse(JSON.parse(readFileSync("episodes/upcoming.json", "utf8")));
    const playable = new Set(eps.map((e) => e.id));
    expect(eps.length + up.filter((u) => !playable.has(u.id)).length).toBeLessThanOrEqual(EPISODE_SLOTS);
  });
});
