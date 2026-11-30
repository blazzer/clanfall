import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REFERENCE_YEAR, eventYear, yearsAgoPhrase } from "../pipeline/years-ago";

// Pinned: the stored episode text says "about N years ago" as of 2026. Never derive this from the clock.
const NOW = 2026;

describe("years-ago rule", () => {
  it("rounds ancient events to 100, the 20th century to 10, recent events to 5", () => {
    expect(yearsAgoPhrase(-44, NOW)).toBe("about 2,100 years ago"); // 2070
    expect(yearsAgoPhrase(-275, NOW)).toBe("about 2,300 years ago");
    expect(yearsAgoPhrase(1787, NOW)).toBe("about 200 years ago");
    expect(yearsAgoPhrase(1948, NOW)).toBe("about 80 years ago");
    expect(yearsAgoPhrase(1962, NOW)).toBe("about 60 years ago");
    expect(yearsAgoPhrase(2001, NOW)).toBe("about 25 years ago");
  });
  it("the module reference year is the pinned test year", () => {
    expect(REFERENCE_YEAR).toBe(NOW);
  });
  it("reads the first year of a reveal.when", () => {
    expect(eventYear("281\u2013275 BC")).toBe(-281);
    expect(eventYear("May to July 1787")).toBe(1787);
    expect(eventYear("a long frost")).toBeNull();
  });
  it("every approved episode follows it", () => {
    for (const f of readdirSync("episodes/approved").filter((f) => f.endsWith(".json"))) {
      const ep = JSON.parse(readFileSync(`episodes/approved/${f}`, "utf8"));
      const y = eventYear(ep.reveal.when);
      if (y === null || !ep.intro) continue;
      expect(ep.intro.trueStoryFrom, f).toBe(yearsAgoPhrase(y, NOW));
    }
  });
});
