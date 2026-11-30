import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EpisodeSchema } from "../schema/episode";
import { choose, currentCard, isOver, newGame } from "../engine";
import { layoutPicker, recommendNext, sortForList, tagline, winEndingId } from "../game/episodes";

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

  it("keeps picker order stable and recommends the next unplayed episode", () => {
    const sorted = sortForList(eps);
    const first = sorted[0]!;
    const second = sorted[1]!;
    expect(first.tutorial).toBe(true);
    const empty = layoutPicker(eps, { lastPlayedId: second.id, inProgress: [], started: [] });
    expect(empty.rest.map((e) => e.id)).toEqual(sorted.map((e) => e.id));
    expect(empty.playNext?.id).toBe(first.id);
    const afterFirst = recommendNext(eps, {
      lastPlayedId: first.id,
      inProgress: [],
      started: [first.id],
    });
    expect(afterFirst?.id).toBe(second.id);
    const midSave = recommendNext(eps, {
      lastPlayedId: second.id,
      inProgress: [second.id],
      started: [first.id, second.id],
    });
    expect(midSave?.id).toBe(second.id);
  });
});

describe("Moon-Stone early Code hits", () => {
  it("does not collapse on turn 2 after chasing the crowd or punishing the watch, then putting the crown on", () => {
    const ep = eps.find((e) => e.id === "caesar-4-ides")!;
    const playUntil = (s: ReturnType<typeof newGame>, label: string) => {
      for (let n = 0; n < 8 && !isOver(s); n++) {
        const c = currentCard(ep, s)!;
        const i = c.choices.findIndex((x) => x.label === label);
        if (i >= 0) return choose(ep, s, i);
        const safe = c.choices.findIndex(
          (x) => !(x.effects.kill ?? []).length && (x.effects.meters?.honor ?? 0) >= -5,
        );
        s = choose(ep, s, safe >= 0 ? safe : 0);
      }
      return s;
    };
    const path = (first: string, second: string) => {
      let s = playUntil(newGame(ep, 1), first);
      expect(isOver(s), first).toBe(false);
      s = playUntil(s, second);
      expect(isOver(s), `${first} then ${second}`).toBe(false);
      expect(s.meters.honor).toBeGreaterThan(0);
    };
    path("Chase the shouting crowd off", "Put the crown on");
    path("Punish the watch-cats", "Put the crown on");
  });
});

describe("Easy early grace in approved episodes", () => {
  const playLabels = (
    ep: (typeof eps)[number],
    seed: number,
    labels: string[],
    difficulty: "easy" | "normal",
  ) => {
    let s = newGame(ep, seed, { difficulty });
    for (const label of labels) {
      expect(isOver(s), `still running before ${label}`).toBe(false);
      let found = -1;
      for (let n = 0; n < 6 && !isOver(s); n++) {
        const c = currentCard(ep, s)!;
        found = c.choices.findIndex((x) => x.label === label);
        if (found >= 0) {
          s = choose(ep, s, found);
          break;
        }
        s = choose(ep, s, 0);
      }
      expect(found, `${label} never appeared`).toBeGreaterThanOrEqual(0);
    }
    return s;
  };

  it("is not currently reachable on Easy in Moon-Stone (turns 1-3) or Long Frost (turns 1-4)", () => {
    // Search (best-first over seeds and choices) found no Easy path that would hit 0
    // in the early-grace window. Closest draining sequences still stay safely above 0
    // because Easy starts +10 and scales negative hits. These are canaries, not tutorials.
    const moon = eps.find((e) => e.id === "caesar-4-ides")!;
    const frost = eps.find((e) => e.id === "long-frost")!;
    const moonEasy = playLabels(moon, 4, [
      "Chase the shouting crowd off",
      "Stay calm",
      "Put the crown on",
    ], "easy");
    expect(moonEasy.earlyGraceMeters).toBeFalsy();
    expect(Math.min(...Object.values(moonEasy.meters))).toBeGreaterThan(0);

    const frostEasy = playLabels(frost, 1, [
      "Send every hunter out",
      "Ask Wren-Paw what she saw",
      "Double the border watch",
      "Send Sootfang to help",
    ], "easy");
    expect(frostEasy.earlyGraceMeters).toBeFalsy();
    expect(Math.min(...Object.values(frostEasy.meters))).toBeGreaterThan(0);
  });
});
