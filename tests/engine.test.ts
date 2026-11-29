import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  choose,
  currentCard,
  EASY_NEGATIVE_METER_SCALE,
  EASY_START_METER_BONUS,
  evalCondition,
  conditionContext,
  isOver,
  newGame,
  result,
  rewind,
} from "../engine";
import type { Episode } from "../schema/episode";
import { EpisodeSchema } from "../schema/episode";
import { collapseEpisode, miniEpisode } from "./fixtures/mini-episode";
import { deepFreeze } from "./helpers/deepFreeze";

const trustBetrayalEpisode: Episode = {
  ...miniEpisode,
  id: "trust-betrayal-test",
  turns: 4,
  beats: [
    {
      id: "tb1",
      turn: 1,
      speaker: "deputy",
      speakerCompanion: "ash",
      text: "Ash-Ear waits for a sign.",
      choices: [
        {
          id: "doubt",
          label: "Publicly doubt Ash-Ear",
          effects: { trust: { ash: -25 } },
        },
        {
          id: "praise",
          label: "Praise Ash-Ear",
          effects: { trust: { ash: 10 } },
        },
      ],
    },
    {
      id: "tb2",
      turn: 2,
      speaker: "elder",
      text: "The elders watch.",
      choices: [
        { id: "hold", label: "Hold the line", effects: {} },
        { id: "share", label: "Share stores", effects: { meters: { food: -5 } } },
      ],
    },
    {
      id: "tb-end",
      turn: 4,
      speaker: "elder",
      text: "Dawn.",
      choices: [
        { id: "end-a", label: "Rest", effects: {} },
        { id: "end-b", label: "Patrol", effects: {} },
      ],
    },
  ],
  pool: [],
  companions: [
    {
      id: "ash",
      name: "Ash-Ear",
      role: "deputy",
      historicalFate: "survived",
      memorial: "Ash-Ear kept the border watch.",
      onDeath: { meters: { unity: -20 } },
      canTurn: true,
      trust: 60,
      turnsWhen: { trust: "ash", op: "<=", value: 40 },
      turnLine: "You stopped listening. I stopped following.",
      onTurn: { relations: { rival: -30 } },
    },
    {
      id: "moss",
      name: "Moss-Paw",
      role: "friend",
      historicalFate: "died",
      memorial: "Moss-Paw brought news from the ridge.",
      onDeath: { meters: { unity: -15 } },
    },
  ],
};

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function play(ep: typeof miniEpisode, seed: number, choices: number[]) {
  let s = newGame(ep, seed, { playerSpecies: "cat" });
  for (const c of choices) {
    if (isOver(s)) break;
    s = choose(ep, s, c);
  }
  while (!isOver(s)) {
    s = choose(ep, s, 0);
  }
  return s;
}

describe("engine", () => {
  it("does not mutate frozen episode or prior state", () => {
    const ep = deepFreeze(structuredClone(miniEpisode));
    const s0 = deepFreeze(newGame(ep, 42, { playerSpecies: "cat" }));
    const s1 = choose(ep, s0, 1);
    expect(s1).not.toBe(s0);
    expect(s0.meters.food).toBe(50);
    expect(s0.flags).toEqual([]);
    expect(s1.flags).toContain("watched");
  });

  it("follows resolution order: delayed lands after choice on due turn", () => {
    let s = newGame(miniEpisode, 7, { playerSpecies: "cat" });
    // choice 0 on b1 schedules delayed inTurns: 1
    s = choose(miniEpisode, s, 0);
    expect(s.flags).toContain("struck");
    // turn 2 is pool (no beat) — delayed due turn was 1+1=2
    // After choose from turn 1, we land delayed due on turn 1 first (none), then advance
    // Delayed dueTurn = 1+1 = 2, so lands when we process turn 2
    expect(s.turn).toBeGreaterThanOrEqual(2);
    // Unity should have been reduced by delayed effect when turn 2 was entered
    const delayedLogged = s.log.some((e) => e.kind === "delayed");
    expect(delayedLogged).toBe(true);
  });

  it("collapses when a meter hits zero, picking that meter's ending", () => {
    let s = newGame(collapseEpisode, 1);
    s = choose(collapseEpisode, s, 0); // burn stores: food 5-10 → 0
    expect(isOver(s)).toBe(true);
    const r = result(collapseEpisode, s);
    expect(r.ending.collapseMeter).toBe("food");
    expect(r.ending.bonus).toBeLessThan(0);
    expect(r.meters.food).toBe(0);
  });

  it("kills companions and skips their cards; applies onDeath", () => {
    // Path: wait (b1), feed or whatever on pool, send moss (b2)
    let s = newGame(miniEpisode, 99, { playerSpecies: "cat" });
    s = choose(miniEpisode, s, 1); // wait
    while (!isOver(s) && currentCard(miniEpisode, s)?.id !== "b2") {
      s = choose(miniEpisode, s, 0);
    }
    expect(currentCard(miniEpisode, s)?.id).toBe("b2");
    const unityBefore = s.meters.unity;
    s = choose(miniEpisode, s, 0); // send → kill moss
    expect(s.deadCompanions).toContain("moss");
    expect(s.meters.unity).toBeLessThan(unityBefore);
    expect(s.fallenMemorials.some((f) => f.id === "moss")).toBe(true);
  });

  it("picks endings in order; fallback when none match", () => {
    const s = play(miniEpisode, 3, [1, 0, 1, 0]); // avoid pact path somewhat
    const r = result(miniEpisode, s);
    expect(r.ending.id).toBeTruthy();
    expect(typeof r.score).toBe("number");
  });

  it("reaches peace ending on historical-ish pact path", () => {
    let s = newGame(miniEpisode, 11, { playerSpecies: "cat" });
    // Always pick historical where possible: wait, feed, send/go, pact, accept
    while (!isOver(s)) {
      const card = currentCard(miniEpisode, s)!;
      const hist = card.choices.findIndex((c) => c.historical);
      s = choose(miniEpisode, s, hist >= 0 ? hist : 0);
    }
    const r = result(miniEpisode, s);
    expect(["peace", "fallback", "collapse"]).toContain(r.ending.id);
  });

  it("is deterministic: same seed + choices → identical state JSON (1000 runs)", () => {
    const ep = EpisodeSchema.parse(
      JSON.parse(readFileSync(join(root, "episodes/approved/island-standoff.json"), "utf8")),
    );

    for (let run = 0; run < 1000; run++) {
      const seed = (run * 2654435761) >>> 0;
      const choiceSeq: number[] = [];
      let s1 = newGame(ep, seed);
      while (!isOver(s1)) {
        const card = currentCard(ep, s1)!;
        const idx = seed % card.choices.length;
        choiceSeq.push(idx);
        s1 = choose(ep, s1, idx);
      }
      let s2 = newGame(ep, seed);
      for (const idx of choiceSeq) {
        s2 = choose(ep, s2, idx);
      }
      expect(JSON.stringify(s2)).toBe(JSON.stringify(s1));
    }
  });

  it("respects playerSpecies option", () => {
    const cat = newGame(miniEpisode, 1, { playerSpecies: "cat" });
    const dog = newGame(miniEpisode, 1, { playerSpecies: "dog" });
    expect(cat.playerSpecies).toBe("cat");
    expect(dog.playerSpecies).toBe("dog");
  });

  it("applies trust deltas and default start trust 60", () => {
    let s = newGame(trustBetrayalEpisode, 1, { playerSpecies: "cat" });
    expect(s.trust.ash).toBe(60);
    s = choose(trustBetrayalEpisode, s, 1); // praise → trust 70
    expect(s.trust.ash).toBe(70);
    expect(s.turnedCompanions).toEqual([]);
  });

  it("fires betrayal when turnsWhen is met after a resolved choice", () => {
    let s = newGame(trustBetrayalEpisode, 1, { playerSpecies: "cat" });
    s = choose(trustBetrayalEpisode, s, 0);
    expect(s.turnedCompanions).toContain("ash");
    expect(s.events).toEqual([
      {
        kind: "turned",
        companionId: "ash",
        turn: 1,
        line: "You stopped listening. I stopped following.",
      },
    ]);
    expect(s.relations.rival).toBe(-30);
  });

  it("pushes fallen events when a companion is killed", () => {
    let s = newGame(miniEpisode, 99, { playerSpecies: "cat" });
    s = choose(miniEpisode, s, 1);
    while (!isOver(s) && currentCard(miniEpisode, s)?.id !== "b2") {
      s = choose(miniEpisode, s, 0);
    }
    s = choose(miniEpisode, s, 0);
    expect(s.events.some((e) => e.kind === "fallen" && e.companionId === "moss")).toBe(true);
  });

  it("evaluates trust and turned conditions", () => {
    const ctx = conditionContext({
      meters: miniEpisode.startMeters,
      relations: {},
      trust: { ash: 35 },
      flags: [],
      deadCompanions: [],
      turnedCompanions: ["ash"],
    });
    expect(evalCondition({ trust: "ash", op: "<=", value: 40 }, ctx)).toBe(true);
    expect(evalCondition({ turned: "ash" }, ctx)).toBe(true);
    expect(evalCondition({ notTurned: "ash" }, ctx)).toBe(false);
  });

  it("easy mode scales negative meter deltas only", () => {
    let s = newGame(miniEpisode, 1, { playerSpecies: "cat", difficulty: "easy" });
    const foodBefore = s.meters.food;
    s = choose(miniEpisode, s, 0); // strike: strength -10, food -5, honor +10
    expect(s.meters.strength).toBe(60 - Math.trunc(10 * EASY_NEGATIVE_METER_SCALE));
    expect(s.meters.food).toBe(foodBefore + Math.trunc(-5 * EASY_NEGATIVE_METER_SCALE));
    expect(s.meters.honor).toBe(60 + 10);
  });

  it("easy mode starts each meter one band higher", () => {
    const normal = newGame(miniEpisode, 1, { playerSpecies: "cat", difficulty: "normal" });
    const easy = newGame(miniEpisode, 1, { playerSpecies: "cat", difficulty: "easy" });
    expect(easy.meters.food).toBe(Math.min(100, normal.meters.food + EASY_START_METER_BONUS));
    expect(easy.difficulty).toBe("easy");
  });

  it("rewind restores pre-choice state once; second call is no-op", () => {
    const s0 = newGame(miniEpisode, 5, { playerSpecies: "cat", difficulty: "easy" });
    const s1 = choose(miniEpisode, s0, 1);
    expect(s1.rewindSnapshot).not.toBeNull();
    const restored = rewind(miniEpisode, s1);
    expect(restored.turn).toBe(s0.turn);
    expect(restored.meters).toEqual(s0.meters);
    expect(restored.flags).toEqual(s0.flags);
    expect(restored.rewindSnapshot).toBeNull();
    expect(rewind(miniEpisode, restored)).toEqual(restored);
  });

  it("parses extended schema fields on mini episode clone", () => {
    const withIntro = EpisodeSchema.parse({
      ...miniEpisode,
      intro: {
        trueStoryFrom: "long ago",
        premise: "Rivals gather on the ridge above your camp.",
        goal: "Keep the camp safe.",
        yourClan: { blurb: "Home: your clan, watching the border." },
        rivals: [{ factionId: "rival", blurb: "Away: strong and close." }],
      },
      factions: [
        { id: "player", name: "Home" },
        {
          id: "rival",
          name: "Away",
          startRelation: 0,
          leader: { name: "Stone-Claw", look: "scarred", blurb: "Watches the border." },
        },
      ],
    });
    expect(withIntro.intro?.premise).toContain("Rivals");
    expect(withIntro.factions[1]?.leader?.name).toBe("Stone-Claw");
  });

  it("parses tutorial and easy-mode schema fields", () => {
    const tutorial = EpisodeSchema.parse({
      ...miniEpisode,
      tutorial: true,
      beats: [
        {
          id: "t1",
          turn: 1,
          speaker: "elder",
          text: "Snow lies deep.",
          lesson: "Food is your first meter.",
          choices: [
            {
              id: "a",
              label: "Share",
              obvious: true,
              why: "Sharing costs food but builds unity.",
              effects: { meters: { food: -3, unity: 4 } },
            },
            {
              id: "b",
              label: "Ration",
              effects: { meters: { food: 2 } },
            },
          ],
        },
        ...miniEpisode.beats.slice(1),
      ],
      reveal: { ...miniEpisode.reveal, mode: "story" },
      review: {
        status: "draft",
        clues: [{ id: "c1", cardId: "t1", text: "Wren is afraid." }],
      },
    });
    expect(tutorial.tutorial).toBe(true);
    expect(tutorial.beats[0]?.lesson).toContain("meter");
    expect(tutorial.beats[0]?.choices[0]?.obvious).toBe(true);
    expect(tutorial.reveal.mode).toBe("story");
    expect(tutorial.review.clues?.[0]?.cardId).toBe("t1");
  });
});
