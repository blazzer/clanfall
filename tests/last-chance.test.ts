import { describe, expect, it } from "vitest";
import { choose, isOver, newGame, result } from "../engine";
import type { Episode } from "../schema/episode";
import { lastChanceBanner, playStatusHtml } from "../game/last-chance";
import { verdictFor } from "../game/verdict";
import { miniEpisode } from "./fixtures/mini-episode";

const lastChanceEpisode: Episode = {
  ...miniEpisode,
  id: "last-chance-banner",
  turns: 6,
  startMeters: { food: 5, unity: 50, strength: 50, honor: 50 },
  beats: [
    {
      id: "lc1",
      turn: 1,
      speaker: "elder",
      text: "The stores are almost gone.",
      choices: [
        { id: "spend", label: "Burn the last of it", effects: { meters: { food: -25 } } },
        { id: "save", label: "Ration", historical: true, effects: { meters: { food: -1 } } },
      ],
    },
    {
      id: "lc2",
      turn: 2,
      speaker: "elder",
      text: "The stores are almost gone.",
      choices: [
        { id: "spend2", label: "Burn the last of it", effects: { meters: { food: -25 } } },
        { id: "save2", label: "Ration", historical: true, effects: { meters: { food: -1 } } },
      ],
    },
    {
      id: "lc3",
      turn: 3,
      speaker: "elder",
      text: "Spring.",
      choices: [
        { id: "ok", label: "Carry on", historical: true, effects: {} },
        { id: "party", label: "Feast", effects: { meters: { food: -1 } } },
      ],
    },
    {
      id: "lc4",
      turn: 4,
      speaker: "elder",
      text: "The stores are almost gone again.",
      choices: [
        { id: "spend4", label: "Burn the last of it", effects: { meters: { food: -80 } } },
        { id: "save4", label: "Ration", historical: true, effects: { meters: { food: -1 } } },
      ],
    },
    {
      id: "lc5",
      turn: 5,
      speaker: "elder",
      text: "A hard night.",
      choices: [
        { id: "save5", label: "Ration", historical: true, effects: { meters: { food: -1 } } },
        { id: "spend5", label: "Burn the last of it", effects: { meters: { food: -80 } } },
      ],
    },
    {
      id: "lc6",
      turn: 6,
      speaker: "elder",
      text: "Dawn.",
      choices: [
        { id: "ok6", label: "Carry on", historical: true, effects: {} },
        { id: "party6", label: "Feast", effects: { meters: { food: -1 } } },
      ],
    },
  ],
  pool: [],
};

const finalTurnEpisode: Episode = {
  ...miniEpisode,
  id: "last-chance-final",
  tutorial: true,
  turns: 2,
  startMeters: { food: 5, unity: 50, strength: 50, honor: 50 },
  beats: [
    {
      id: "f1",
      turn: 1,
      speaker: "elder",
      text: "A quiet day.",
      choices: [
        { id: "wait", label: "Wait", historical: true, effects: { meters: { food: -1 } } },
        { id: "hunt", label: "Hunt", effects: { meters: { food: 1 } } },
      ],
    },
    {
      id: "f2",
      turn: 2,
      speaker: "elder",
      text: "The last of the stores.",
      choices: [
        { id: "burn", label: "Burn the last of it", effects: { meters: { food: -25 } } },
        { id: "save", label: "Ration", historical: true, effects: { meters: { food: -1 } } },
      ],
    },
  ],
  pool: [],
};

describe("last chance banner", () => {
  it("triggers in Easy mid-episode, and the play-screen status HTML shows the banner", () => {
    let easy = newGame(lastChanceEpisode, 1, { difficulty: "easy" });
    expect(lastChanceBanner(easy)).toBe("");
    expect(playStatusHtml(lastChanceEpisode, easy)).not.toMatch(/last-chance/);
    // Turns 1-3 are in the early-grace window; ration those, then burn on turn 4.
    easy = choose(lastChanceEpisode, easy, 1);
    easy = choose(lastChanceEpisode, easy, 1);
    easy = choose(lastChanceEpisode, easy, 0);
    expect(easy.turn).toBe(4);
    easy = choose(lastChanceEpisode, easy, 0);
    expect(isOver(easy)).toBe(false);
    expect(easy.lastChanceUsed).toBe(true);
    expect(easy.lastChanceOnFinalTurn).toBeFalsy();
    expect(easy.meters.food).toBe(1);
    expect(easy.lastChanceMeters).toEqual(["food"]);
    const line = lastChanceBanner(easy);
    expect(line).toBe("Last chance! Prey almost fell. One more turn to fix it.");
    const html = playStatusHtml(lastChanceEpisode, easy);
    expect(html).toContain('class="advisor-warn last-chance"');
    expect(html).toContain(line);
    expect(html).toContain('role="status"');
    // After the extra turn is spent, the moment goes away.
    easy = choose(lastChanceEpisode, easy, 0);
    expect(lastChanceBanner(easy)).toBe("");
    expect(playStatusHtml(lastChanceEpisode, easy)).not.toMatch(/last-chance/);
  });

  it("on the final turn, saves the run at 1 and does not promise another turn", () => {
    let easy = newGame(finalTurnEpisode, 1, { difficulty: "easy" });
    easy = choose(finalTurnEpisode, easy, 0); // survive turn 1
    expect(isOver(easy)).toBe(false);
    easy = choose(finalTurnEpisode, easy, 0); // would zero Prey on turn 2 of 2
    expect(isOver(easy)).toBe(true);
    expect(easy.lastChanceUsed).toBe(true);
    expect(easy.lastChanceOnFinalTurn).toBe(true);
    expect(easy.meters.food).toBe(1);
    expect(result(finalTurnEpisode, easy).ending.collapseMeter).toBeFalsy();
    const warning = easy.log.find((e) => e.kind === "warning" && e.text.startsWith("Last chance"));
    expect(warning?.text).toMatch(/whisker/);
    expect(warning?.text).not.toMatch(/one more turn/);
    expect(lastChanceBanner(easy)).toBe("");
    expect(playStatusHtml(finalTurnEpisode, easy)).not.toMatch(/last-chance/);
    const v = verdictFor(finalTurnEpisode, easy);
    expect(v.tier).toBe("win");
    expect(v.stars).toBe(2);
    expect(v.headline).toBe("You held on by a whisker");
    expect(v.why).toMatch(/held on/);
  });

  it("does not trigger in Normal", () => {
    let normal = newGame(lastChanceEpisode, 1, { difficulty: "normal" });
    normal = choose(lastChanceEpisode, normal, 0);
    expect(isOver(normal)).toBe(true);
    expect(lastChanceBanner(normal)).toBe("");
  });
});

describe("early grace", () => {
  it("on Easy, a meter that would hit 0 before turn 4 holds at 1 without using last chance", () => {
    let easy = newGame(lastChanceEpisode, 1, { difficulty: "easy" });
    easy = choose(lastChanceEpisode, easy, 0); // would zero Prey on turn 1
    expect(isOver(easy)).toBe(false);
    expect(easy.lastChanceUsed).toBeFalsy();
    expect(easy.meters.food).toBe(1);
    expect(easy.earlyGraceMeters).toEqual(["food"]);
    const html = playStatusHtml(lastChanceEpisode, easy);
    expect(html).toContain("early-grace");
    expect(html).toContain("Too soon to fall");
    expect(html).not.toMatch(/last-chance/);
  });

  it("on a tutorial, early grace lasts through turn 4", () => {
    const ep = { ...lastChanceEpisode, tutorial: true };
    let easy = newGame(ep, 1, { difficulty: "easy" });
    easy = choose(ep, easy, 1);
    easy = choose(ep, easy, 1);
    easy = choose(ep, easy, 0);
    expect(easy.turn).toBe(4);
    easy = choose(ep, easy, 0);
    expect(isOver(easy)).toBe(false);
    expect(easy.lastChanceUsed).toBeFalsy();
    expect(easy.meters.food).toBe(1);
    expect(playStatusHtml(ep, easy)).toContain("Too soon to fall");
  });

  it("does not apply early grace on Normal", () => {
    let normal = newGame(lastChanceEpisode, 1, { difficulty: "normal" });
    normal = choose(lastChanceEpisode, normal, 0);
    expect(isOver(normal)).toBe(true);
    expect(normal.earlyGraceMeters).toBeFalsy();
  });
});
