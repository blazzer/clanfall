import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { fixText, matchCase, voiceHits, voiceIssues, loadGlossary, playerTexts, type Glossary } from "../pipeline/guards/voice";

const g = loadGlossary();
const ep = (over: Record<string, unknown> = {}) => ({
  id: "t", title: "The Boy-King", review: { status: "draft" },
  intro: { premise: "The boy-king and his army wait in the city.", trueStoryFrom: "about 2,070 years ago, 48 BC" },
  reveal: { whatHappened: "King Ptolemy XIII led an army." },
  beats: [{ id: "b1-king", speaker: "king", text: "People bow to the King.", choices: [{ id: "c", label: "Hand over the shell-money", effects: { prey: 1 } }] }],
  ...over,
});

describe("stay-in-character proofread", () => {
  it("finds real-world words in player text but never in reveal, ids or trueStoryFrom", () => {
    const hits = voiceHits(ep(), g).map((h) => `${h.path}:${h.match}`);
    expect(hits).toContain("title:Boy-King");
    expect(hits).toContain("intro.premise:boy-king");
    expect(hits).toContain("intro.premise:army");
    expect(hits).toContain("intro.premise:city");
    expect(hits).toContain("beats[b1-king].text:People");
    expect(hits).toContain("beats[b1-king].text:King");
    expect(hits.some((h) => h.startsWith("reveal") || h.includes("trueStoryFrom"))).toBe(false);
    expect(hits.some((h) => h.endsWith(":money"))).toBe(false); // shell-money is one hyphenated word
    expect(hits.filter((h) => h === "intro.premise:king")).toEqual([]); // boy-king is not also a "king"
  });
  it("fixes whole words, case-preserving, and keeps allowed proper names", () => {
    expect(fixText("The boy-king's army left the city.", g)).toBe("The kit-leader's war-band left the big den.");
    expect(fixText("Boy-King of the Sunlit City", g)).toBe("Kit-Leader of the Sunlit City");
    expect(fixText("Peace Without a Queen", g, true)).toBe("Peace Without a Leader");
    expect(fixText("Two Rulers, One City", g, true)).toBe("Two Rulers, One Big Den");
    expect(fixText("Kingfisher and shell-money stay.", g)).toBe("Kingfisher and shell-money stay.");
    expect(fixText("an empire of gods", g)).toBe("an empire of gods"); // fix=false words need a person
    expect(matchCase("ARMY", "war-band")).toBe("WAR-BAND");
  });
  it("is a warning on drafts and an error on approved episodes unless a person recorded an exception", () => {
    const tiny: Glossary = { terms: [{ real: "king", cat: "clan-leader", fix: true }] };
    const e = ep({ title: "x y", intro: {}, beats: [{ id: "b", text: "The king sits.", choices: [] }] });
    expect(voiceIssues(e, tiny, []).map((i) => i.level)).toEqual(["warning"]);
    const a = { ...e, review: { status: "approved" } };
    expect(voiceIssues(a, tiny, []).map((i) => i.level)).toEqual(["error"]);
    const ex = { kind: "voice" as const, episodeId: "t", term: "king", decidedBy: "Stan Ostashewski", date: "2026-11-30", reason: "test" };
    expect(voiceIssues(a, tiny, [ex])).toEqual([]);
  });
  it("every shipped episode (approved and draft) is clean", () => {
    for (const d of ["approved", "draft"]) for (const f of readdirSync(`episodes/${d}`).filter((x) => x.endsWith(".json"))) {
      const raw = JSON.parse(readFileSync(`episodes/${d}/${f}`, "utf8"));
      expect(voiceIssues(raw, g).map((i) => `${f} ${i.path} ${i.message}`)).toEqual([]);
      expect(playerTexts(raw).length).toBeGreaterThan(20);
    }
  });
  it("coming-soon cards, facets and the vocabulary are clean too", () => {
    for (const f of ["episodes/upcoming.json", "episodes/facets.json", "episodes/vocabulary.json"]) {
      expect(voiceHits({ x: JSON.parse(readFileSync(f, "utf8")) }, g).map((h) => `${f} ${h.path} ${h.match}`)).toEqual([]);
    }
  });
  it("glossary covers the words Stan asked for and every entry has an in-world word", () => {
    const reals = g.terms.map((t) => t.real);
    for (const w of ["boy-king", "king", "queen", "army", "soldiers", "city", "empire", "senate", "ships", "money", "gods", "human", "people", "person", "BC", "AD"]) expect(reals).toContain(w);
    expect(g.terms.find((t) => t.real === "boy-king")?.cat).toBe("kit-leader");
    for (const t of g.terms) expect(t.cat.length).toBeGreaterThan(0);
  });
});
