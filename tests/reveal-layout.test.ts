import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EpisodeSchema, type Episode } from "../schema/episode";
import {
  dateInText,
  historyNameProfile,
  historyNameTerms,
  namePhrasesFrom,
  revealHistoryHtml,
  revealTimeline,
  shortParagraphs,
  splitSentences,
} from "../game/reveal-layout";
import { makeMatcher } from "../game/vocab";

const episodes: Episode[] = readdirSync("episodes/approved").map((f) =>
  EpisodeSchema.parse(JSON.parse(readFileSync(`episodes/approved/${f}`, "utf8"))),
);

describe("short paragraphs", () => {
  it("splits on sentence ends without breaking U.S. abbreviations", () => {
    const text = "In October 1962, U.S. planes found Soviet missiles in Cuba. Advisers wanted a strike or invasion.";
    expect(splitSentences(text)).toEqual([
      "In October 1962, U.S. planes found Soviet missiles in Cuba.",
      "Advisers wanted a strike or invasion.",
    ]);
  });

  it("round-trips every approved reveal paragraph", () => {
    for (const ep of episodes) {
      for (const field of ["whatHappened", "whatTheyCouldntKnow"] as const) {
        const src = ep.reveal[field].trim();
        const joined = shortParagraphs(src).join(" ");
        expect(joined, `${ep.id} ${field}`).toBe(src);
        expect(shortParagraphs(src).length).toBeGreaterThanOrEqual(1);
        if (src.length > 200) expect(shortParagraphs(src).length).toBeGreaterThan(1);
      }
    }
  });
});

describe("timeline", () => {
  it("lists beat notes in beat order and copies dates already in the note", () => {
    const marsh = episodes.find((e) => e.id === "marsh-withdrawal")!;
    const items = revealTimeline(marsh);
    expect(items.map((i) => i.id)).toEqual(marsh.beats.map((b) => b.id));
    const sky = items.find((i) => i.id === "b4-sky")!;
    expect(sky.when).toBe("27 October");
    expect(sky.text).toBe(marsh.reveal.beatNotes["b4-sky"]);
  });

  it("finds dates already written in the text", () => {
    expect(dateInText("On 15 March 44 BC, after warnings")).toBe("15 March 44 BC");
    expect(dateInText("In early 44 BC Caesar was made dictator")).toBe("early 44 BC");
    expect(dateInText("Earn Wren-Paw's trust so she can speak later.")).toBeNull();
  });
});

describe("history name tooltips", () => {
  it("extracts long names from map values, including parenthetical forms", () => {
    expect(namePhrasesFrom("United States (President John F. Kennedy)")).toEqual(
      expect.arrayContaining(["President John F. Kennedy", "John F. Kennedy", "United States"]),
    );
    expect(namePhrasesFrom("Marcus Junius Brutus")).toContain("Marcus Junius Brutus");
    expect(namePhrasesFrom("the witness who was afraid")).toEqual([]);
    expect(namePhrasesFrom("Roman senators / conspirators")).toEqual([]);
    expect(namePhrasesFrom("Oak Clan (tutorial)")).toEqual([]);
  });

  it("does not invent a bare Kennedy tooltip when two Kennedys are mapped", () => {
    const island = episodes.find((e) => e.id === "island-standoff")!;
    const texts = historyNameTerms(island).map((t) => t.text);
    expect(texts).toContain("John F. Kennedy");
    expect(texts).toContain("Robert F. Kennedy");
    expect(texts).toContain("Nikita Khrushchev");
    expect(texts).toContain("Khrushchev");
    expect(texts.filter((t) => t.toLowerCase() === "kennedy")).toEqual([]);
  });

  it("profiles use only the existing map wording", () => {
    const moon = episodes.find((e) => e.id === "caesar-4-ides")!;
    const p = historyNameProfile(moon, "history:companion:briar");
    expect(p?.name).toBe("Marcus Junius Brutus");
    expect(p?.lines[0]).toBe("Briar-Friend in this episode stands for Marcus Junius Brutus.");
    expect(historyNameProfile(moon, "history:faction:nope")).toBeNull();
  });

  it("links Brutus, Antony, and Decimus on the Caesar reveal without mixing them up", () => {
    const moon = episodes.find((e) => e.id === "caesar-4-ides")!;
    const terms = historyNameTerms(moon);
    const texts = terms.map((t) => t.text);
    expect(texts).toContain("Mark Antony");
    expect(texts).toContain("Antony");
    expect(texts).toContain("Brutus");
    expect(texts).toContain("Decimus Brutus");
    expect(texts).toContain("Julius Caesar");
    const match = makeMatcher(terms);
    const sample = "Mark Antony offered him a diadem. A plot grew among senators, including Brutus and Cassius. Decimus Brutus urged Caesar to a Senate meeting.";
    const segs = match(sample);
    expect(segs.map((s) => s.text).join("")).toBe(sample);
    expect(segs.some((s) => s.key === "history:companion:storm" && s.text.includes("Antony"))).toBe(true);
    expect(segs.some((s) => s.key === "history:companion:briar" && s.text === "Brutus")).toBe(true);
    const decimus = segs.find((s) => s.text.includes("Decimus"));
    expect(decimus?.key).toBe("history:quote:Decimus Brutus");
    expect(decimus?.text).toBe("Decimus Brutus");
    const profile = historyNameProfile(moon, "history:quote:Decimus Brutus");
    expect(profile?.lines[0]).toContain("Decimus Brutus urged Caesar");
  });

  it("links a long name in reveal text without changing the words", () => {
    const island = episodes.find((e) => e.id === "island-standoff")!;
    const match = makeMatcher(historyNameTerms(island));
    const text = "President John F. Kennedy chose a naval quarantine. Khrushchev sent two letters.";
    const segs = match(text);
    expect(segs.map((s) => s.text).join("")).toBe(text);
    expect(segs.some((s) => s.key === "history:faction:player" && s.text.includes("Kennedy"))).toBe(true);
    expect(segs.some((s) => s.key === "history:faction:rival" && s.text.includes("Khrushchev"))).toBe(true);
  });
});

describe("reveal HTML", () => {
  it("renders short paragraphs, a timeline, and the original wording", () => {
    const moon = episodes.find((e) => e.id === "caesar-4-ides")!;
    const html = revealHistoryHtml(moon);
    expect(html).toContain("A short timeline");
    expect(html).toContain("Assassination of Julius Caesar");
    expect(html).toContain("45–44 BC (to 15 March 44 BC)");
    expect(html).toContain("Rome");
    expect(html).toContain(moon.reveal.whatHappened.slice(0, 40));
    expect(html).toContain("They couldn't know");
    expect(html).not.toMatch(/<blockquote>/);
    const longFrost = episodes.find((e) => e.id === "long-frost")!;
    expect(revealHistoryHtml(longFrost)).toContain("How the story went");
    expect(revealHistoryHtml(longFrost)).toContain("What you couldn't know at first");
  });
});
