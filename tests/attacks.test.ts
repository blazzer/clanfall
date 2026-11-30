import { describe, expect, it } from "vitest";
import { choose, currentCard, isOver, newGame, protectorHolds, result, type GameState } from "../engine";
import type { AttackRule, Episode } from "../schema/episode";
import { miniEpisode } from "./fixtures/mini-episode";
import { deepFreeze } from "./helpers/deepFreeze";

const rule = (over: Partial<AttackRule> = {}): AttackRule => ({
  id: "rival-attack",
  faction: "rival",
  protector: "ash",
  strainedAt: -15,
  grace: 1,
  minTrust: 50,
  pUnprotected: 1,
  pProtected: 1,
  split: { both: 0, companion: 0 },
  leaderEnding: "fell",
  text: {
    warning: "The Away cats are angry with you.",
    leader: "The Away cats rush you. You fell.",
    both: "You and Ash-Ear fell.",
    companion: "Ash-Ear fell holding them off.",
    repelled: "The Away cats gave up and went home.",
  },
  ...over,
});

/** Eight turns of three choices: 0 = anger the rival (-30), 1 = calm them (+30), 2 = do nothing. */
function episode(attacks: AttackRule[]): Episode {
  const beats = Array.from({ length: 8 }, (_, i) => ({
    id: `t${i + 1}`,
    turn: i + 1,
    speaker: "scout" as const,
    text: `Turn ${i + 1}.`,
    choices: [
      { id: "anger", label: "Anger them", effects: { relations: { rival: -30 } } },
      { id: "calm", label: "Calm them", effects: { relations: { rival: 30 } } },
      { id: "pass", label: "Do nothing", effects: {} },
    ],
  }));
  return {
    ...miniEpisode,
    startMeters: { food: 80, unity: 80, strength: 80, honor: 80 },
    beats,
    pool: [],
    endings: [
      ...miniEpisode.endings.filter((e) => e.collapseMeter),
      { id: "fell", title: "The Ambush", text: "You fell to the Away cats.", bonus: -30, leaderFalls: true },
      { id: "calm", title: "A Calm Winter", text: "Nothing happened.", bonus: 20 },
    ],
    attacks,
    computed: undefined,
  };
}

const step = (ep: Episode, s: GameState, i: number) => choose(ep, s, i);

describe("faction attacks", () => {
  it("warns first, and only warns", () => {
    const ep = episode([rule()]);
    const s = step(ep, newGame(ep, 1), 0);
    expect(s.events).toEqual([expect.objectContaining({ kind: "warning", factionId: "rival" })]);
    expect(s.over).toBe(false);
    expect(s.armed).toEqual({ "rival-attack": 1 });
  });

  it("never attacks before the grace period has passed", () => {
    const ep = episode([rule({ grace: 3 })]);
    let s = step(ep, newGame(ep, 1), 0);
    s = step(ep, s, 2);
    expect(s.events.some((e) => e.kind === "attack")).toBe(false);
    s = step(ep, s, 2);
    expect(s.events.some((e) => e.kind === "attack")).toBe(false);
    s = step(ep, s, 2);
    expect(s.events.some((e) => e.kind === "attack")).toBe(true);
  });

  it("an unprotected leader falls and the episode ends with the rule's ending", () => {
    const ep = episode([rule({ protector: undefined })]);
    let s = step(ep, newGame(ep, 1), 0);
    s = step(ep, s, 2);
    expect(isOver(s)).toBe(true);
    expect(result(ep, s).ending.id).toBe("fell");
    expect(s.events.at(-1)).toMatchObject({ kind: "attack", outcome: "leader", protectorHeld: false });
  });

  it("a protector in good standing still lets the attack come, then a second roll decides", () => {
    const both = episode([rule({ split: { both: 1, companion: 0 } })]);
    let s = step(both, step(both, newGame(both, 1), 0), 2);
    expect(s.events.at(-1)).toMatchObject({ outcome: "both", protectorHeld: true });
    expect(s.over).toBe(true);
    expect(s.deadCompanions).toContain("ash");

    const companion = episode([rule({ split: { both: 0, companion: 1 } })]);
    s = step(companion, step(companion, newGame(companion, 1), 0), 2);
    expect(s.events.at(-1)).toMatchObject({ outcome: "companion", protectorHeld: true });
    expect(s.over).toBe(false);
    expect(s.deadCompanions).toContain("ash");
    // the death is told by the attack screen, not by a separate "fallen" notice
    expect(s.events.some((e) => e.kind === "fallen")).toBe(false);
    expect(s.fallenMemorials.map((m) => m.id)).toContain("ash");

    const repelled = episode([rule()]);
    s = step(repelled, step(repelled, newGame(repelled, 1), 0), 2);
    expect(s.events.at(-1)).toMatchObject({ outcome: "repelled", protectorHeld: true });
    expect(s.over).toBe(false);
    expect(s.deadCompanions).toEqual([]);
  });

  it("a dead, turned or distrusted protector does not protect", () => {
    const ep = episode([rule()]);
    const base = newGame(ep, 1);
    const r = ep.attacks![0]!;
    expect(protectorHolds(base, r)).toBe(true);
    expect(protectorHolds({ ...base, deadCompanions: ["ash"] }, r)).toBe(false);
    expect(protectorHolds({ ...base, turnedCompanions: ["ash"] }, r)).toBe(false);
    expect(protectorHolds({ ...base, trust: { ...base.trust, ash: 49 } }, r)).toBe(false);
  });

  it("calming the faction before the grace runs out disarms it, and it warns again later", () => {
    const ep = episode([rule({ grace: 2 })]);
    let s = step(ep, newGame(ep, 1), 0);
    s = step(ep, s, 1); // calm: relation back to 0
    expect(s.armed).toEqual({});
    expect(s.events.some((e) => e.kind === "attack")).toBe(false);
    s = step(ep, s, 0);
    expect(s.events).toEqual([expect.objectContaining({ kind: "warning" })]);
  });

  it("hostile odds are harsher than strained odds", () => {
    const ep = episode([rule({ pUnprotected: 0, pProtected: 0, hostileAt: -40, pHostileUnprotected: 1, pHostileProtected: 1 })]);
    // relation -30: strained but not hostile, so no attack however long we wait
    let s = step(ep, newGame(ep, 1), 0);
    for (let i = 0; i < 4; i++) s = step(ep, s, 2);
    expect(s.events.some((e) => e.kind === "attack")).toBe(false);
    // push to -60: hostile
    s = step(ep, s, 0);
    expect(s.events.some((e) => e.kind === "attack")).toBe(true);
  });

  it("an attack with zero odds never happens, and episodes without rules are untouched", () => {
    const quiet = episode([rule({ pUnprotected: 0, pProtected: 0 })]);
    let s = step(quiet, newGame(quiet, 1), 0);
    for (let i = 0; i < 6; i++) s = step(quiet, s, 2);
    expect(s.events.some((e) => e.kind === "attack")).toBe(false);
    const none = episode([]);
    const t = step(none, newGame(none, 1), 0);
    expect(t.events).toEqual([]);
    expect(t.armed).toBeUndefined();
  });

  it("is deterministic and does not mutate its inputs", () => {
    const ep = deepFreeze(episode([rule({ pUnprotected: 0.5, pProtected: 0.5, split: { both: 0.3, companion: 0.4 } })]));
    const run = (seed: number) => {
      let s = newGame(ep, seed);
      const out: string[] = [];
      while (!isOver(s)) {
        s = choose(ep, deepFreeze(s), currentCard(ep, s)!.id === "t1" ? 0 : 2);
        out.push(...s.events.map((e) => e.kind + (e.kind === "attack" ? e.outcome : "")));
      }
      return out.join(",");
    };
    expect(run(7)).toBe(run(7));
  });

  it("a collapse on the same turn wins over an attack", () => {
    const ep = episode([rule({ protector: undefined })]);
    ep.beats[1]!.choices[2]!.effects = { meters: { food: -90 } };
    let s = step(ep, newGame(ep, 1), 0);
    s = step(ep, s, 2);
    expect(result(ep, s).ending.collapseMeter).toBe("food");
  });
});

describe("attack timing", () => {
  it("fromTurn holds the attack back, and unless suppresses it", () => {
    const late = episode([rule({ fromTurn: 4, protector: undefined })]);
    let s = step(late, newGame(late, 1), 0);
    for (let i = 0; i < 2; i++) {
      s = step(late, s, 2);
      expect(s.events.some((e) => e.kind === "attack")).toBe(false);
    }
    s = step(late, s, 2); // resolves turn 4
    expect(s.events.some((e) => e.kind === "attack")).toBe(true);

    const covered = episode([rule({ protector: undefined, unless: { flag: "met" } })]);
    covered.beats[1]!.choices[2]!.effects = { setFlags: ["met"] };
    s = step(covered, newGame(covered, 1), 0);
    s = step(covered, s, 2);
    expect(s.events.some((e) => e.kind === "attack")).toBe(false);
  });
});
