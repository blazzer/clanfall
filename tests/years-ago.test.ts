import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { eventYear, yearsAgoPhrase } from "../pipeline/years-ago";

describe("years-ago rule", () => {
  it("rounds ancient events to 100, the 20th century to 10, recent events to 5", () => {
    expect(yearsAgoPhrase(-44)).toBe("about 2,100 years ago"); // 2070
    expect(yearsAgoPhrase(-275)).toBe("about 2,300 years ago");
    expect(yearsAgoPhrase(1787)).toBe("about 200 years ago");
    expect(yearsAgoPhrase(1948)).toBe("about 80 years ago");
    expect(yearsAgoPhrase(1962)).toBe("about 60 years ago");
    expect(yearsAgoPhrase(2001)).toBe("about 25 years ago");
  });
  it("reads the first year of a reveal.when", () => {
    expect(eventYear("281\u2013275 BC")).toBe(-281);
    expect(eventYear("May to July 1787")).toBe(1787);
    expect(eventYear("a long frost")).toBeNull();
  });
  it("every approved episode follows it", () => {
    for (const f of readdirSync("episodes/approved")) {
      const ep = JSON.parse(readFileSync(`episodes/approved/${f}`, "utf8"));
      const y = eventYear(ep.reveal.when);
      if (y === null || !ep.intro) continue;
      expect(ep.intro.trueStoryFrom, f).toBe(yearsAgoPhrase(y));
    }
  });
});
