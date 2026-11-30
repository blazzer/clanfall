import { describe, expect, it } from "vitest";
import { validateEpisode } from "../pipeline/validate";
import { isDominated } from "../pipeline/simulate";
import { fleschKincaidGrade, wordCount } from "../pipeline/fk";
import { miniEpisode } from "./fixtures/mini-episode";
import type { Episode } from "../schema/episode";

describe("fk", () => {
  it("counts words and returns a grade", () => {
    expect(wordCount("one two three")).toBe(3);
    expect(typeof fleschKincaidGrade("The cat sat on the mat near the warm fire.")).toBe(
      "number",
    );
  });
});

describe("isDominated", () => {
  it("detects dominated meter deltas", () => {
    expect(isDominated({ meters: { food: 1 } }, { meters: { food: 2 } })).toBe(true);
    expect(isDominated({ meters: { food: 2 } }, { meters: { food: 1 } })).toBe(false);
    expect(isDominated({ meters: { food: 1 } }, { meters: { food: 1 } })).toBe(false);
  });
});

describe("validateEpisode", () => {
  it("flags missing historical choice on a beat", () => {
    const ep: Episode = structuredClone(miniEpisode);
    ep.beats[0]!.choices.forEach((c) => {
      delete c.historical;
    });
    const issues = validateEpisode(ep, {
      skipBalance: true,
      topic: { id: "mini-test", playerSide: "Side A" },
    });
    expect(issues.some((i) => i.code === "beat.historical")).toBe(true);
  });

  it("flags flag read never set", () => {
    const ep: Episode = structuredClone(miniEpisode);
    ep.pool.push({
      id: "p-bad-flag",
      speaker: "elder",
      weight: 1,
      conditions: [{ flag: "never_set_flag_xyz" }],
      text: "A strange omen.",
      choices: [
        { id: "a", label: "Ignore it", effects: { meters: { honor: 1 } } },
        { id: "b", label: "Worry", effects: { meters: { unity: -1 } } },
      ],
    });
    const issues = validateEpisode(ep, {
      skipBalance: true,
      topic: { id: "mini-test", playerSide: "Side A" },
    });
    expect(issues.some((i) => i.code === "flag.unread")).toBe(true);
  });

  it("passes structural checks on mini episode with side set", () => {
    const issues = validateEpisode(miniEpisode, {
      skipBalance: true,
      topic: { id: "mini-test", playerSide: "Side A" },
    });
    // Structural checks pass; the only errors are the draft gates (judge reports, reveal citations), which a
    // hand-made fixture has no grounding or judges for.
    const errors = issues.filter((i) => i.level === "error" && !/^(judge\.|reveal\.cite\.)/.test(i.code));
    expect(errors).toEqual([]);
    expect(issues.filter((i) => i.level === "error").map((i) => i.code)).toEqual(
      expect.arrayContaining(["judge.missing", "judge.fidelity.missing", "judge.safety.missing"]),
    );
  });
});
