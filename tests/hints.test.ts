import { describe, expect, it } from "vitest";
import {
  advisorWarning,
  consequenceIcons,
  consequencePreview,
  generosityKind,
  hintLevel,
  hintMarkup,
  meterAlarms,
} from "../game/hints";
import { readFileSync } from "node:fs";
import { EpisodeSchema } from "../schema/episode";
import { miniEpisode } from "./fixtures/mini-episode";
import type { GameState } from "../engine";

function state(over: Partial<GameState> = {}): GameState {
  return {
    seed: 1,
    rng: 1,
    turn: 1,
    meters: { food: 50, unity: 50, strength: 50, honor: 50 },
    relations: { rival: 0 },
    trust: {},
    flags: [],
    usedPoolIds: [],
    pendingDelayed: [],
    deadCompanions: [],
    turnedCompanions: [],
    fallenMemorials: [],
    events: [],
    currentCardId: "c1",
    over: false,
    endingId: null,
    playerSpecies: "cat",
    factionSpecies: { player: "cat" },
    log: [],
    lastAfter: null,
    lastDelayedMessages: [],
    difficulty: "normal",
    rewindSnapshot: null,
    ...over,
  };
}

describe("hintLevel", () => {
  it("auto fades: full, then icons, then off", () => {
    expect(hintLevel("auto", 0)).toBe("full");
    expect(hintLevel("auto", 1)).toBe("icons");
    expect(hintLevel("auto", 2)).toBe("off");
    expect(hintLevel("auto", 9)).toBe("off");
  });

  it("on/off/force override the fading schedule", () => {
    expect(hintLevel("on", 9)).toBe("full");
    expect(hintLevel("off", 0)).toBe("off");
    expect(hintLevel("off", 0, true)).toBe("full");
    expect(hintLevel("auto", 5, true)).toBe("full");
  });
});

describe("consequencePreview", () => {
  it("names direction in kid words, without magnitude words", () => {
    const line = consequencePreview(
      { meters: { food: 8, unity: -6, strength: -20 }, relations: { rival: -10 } },
      miniEpisode,
    );
    expect(line).toContain("Prey up");
    expect(line).toContain("Borders down");
    expect(line).not.toMatch(/much|frostier|drops|may dip|rises/);
    // Smaller Unity dip is dropped so the preview stays short.
    expect(line.split(", ")).toHaveLength(3);
    expect(line).toContain("someone will be upset");
  });

  it("caps at the 2-3 biggest effects and collapses relations and trust", () => {
    const line = consequencePreview(
      {
        meters: { food: 5, unity: 10, strength: 10, honor: -15 },
        relations: { rival: -20 },
        trust: { ash: -10, moss: -5 },
      },
      miniEpisode,
    );
    const parts = line.split(", ");
    expect(parts.length).toBeLessThanOrEqual(3);
    expect(line).toContain("someone will be upset");
    expect(line).not.toMatch(/Ash-Ear|Moss-Paw|Away|trusts you/);
    expect(line).not.toMatch(/much/);
  });

  it("always keeps the danger flag even when there are already 3 effects", () => {
    const line = consequencePreview(
      {
        meters: { food: -15, unity: -10, honor: -20 },
        relations: { rival: -25 },
        kill: ["ash"],
      },
      miniEpisode,
    );
    expect(line).toContain("a cat could fall");
    const withoutDanger = line.split(", ").filter((p) => p !== "a cat could fall");
    expect(withoutDanger.length).toBeLessThanOrEqual(3);
  });

  it("shows the upside on a generous Prey drain so it is not just a bad hit", () => {
    const line = consequencePreview({ meters: { food: -15, unity: 5 } }, miniEpisode);
    expect(line).toMatch(/Prey down now, friends remember/);
    expect(line).not.toMatch(/Prey down(?! now)/);
  });

  it("does not tag a punitive Unity bump as 'friends remember'", () => {
    const punish = consequencePreview(
      {
        meters: { honor: -15, unity: 10, strength: 10, food: -5 },
        relations: { rival: -20, other: -10 },
        trust: { ash: -10, moss: -5 },
      },
      miniEpisode,
    );
    expect(punish).not.toMatch(/friends remember/);
    expect(punish).toContain("someone will be upset");
    expect(generosityKind({
      meters: { honor: -15, unity: 10, strength: 10, food: -5 },
      relations: { rival: -20, other: -10 },
      trust: { ash: -10, moss: -5 },
    })).toBeNull();
  });

  it("does not tag punitive choices in the four approved episodes", () => {
    const files = [
      "episodes/approved/caesar-4-ides.json",
      "episodes/approved/island-standoff.json",
      "episodes/approved/long-frost.json",
      "episodes/approved/marsh-withdrawal.json",
    ];
    const punitive = [
      "Punish the watch-cats",
      "Chase the shouting crowd off",
      "Put the crown on",
      "Make Storm-Paw your night guard",
      "Push the new Code harder",
      "Blame Marsh Clan aloud",
      "Demand all prey returned",
      "Refuse to talk",
      "Call for lasting feud",
      "Raid Marsh Clan tonight",
      "Raid the ridge tonight",
      "Strike the flyer down",
    ];
    const fires: string[] = [];
    for (const file of files) {
      const ep = EpisodeSchema.parse(JSON.parse(readFileSync(file, "utf8")));
      for (const card of [...ep.beats, ...ep.pool]) {
        for (const ch of card.choices) {
          const kind = generosityKind(ch.effects);
          if (kind) fires.push(`${ep.id}: ${ch.label}`);
          if (punitive.includes(ch.label)) {
            expect(kind, `${ch.label} should not be tagged generous`).toBeNull();
            expect(consequencePreview(ch.effects, ep)).not.toMatch(/friends remember/);
          }
        }
      }
    }
    expect(fires).toEqual([
      "caesar-4-ides: Tear the crown apart",
      "caesar-4-ides: Keep your friends close",
      "caesar-4-ides: Stay home today",
      "caesar-4-ides: Stay home today",
      "caesar-4-ides: Share your own catch",
      "caesar-4-ides: Promise a bigger hunt",
      "caesar-4-ides: Give them more fishing spots",
      "caesar-4-ides: Gather the dens together",
      "island-standoff: Call Cliff-Eye home first",
      "island-standoff: Send fish to Far-Marsh to say sorry",
      "long-frost: Hear Wren-Paw in private",
      "long-frost: Offer a fair winter share",
      "long-frost: Share dry moss",
      "long-frost: Open the last stores",
      "marsh-withdrawal: Wait for fog",
      "marsh-withdrawal: Send fish home",
      "marsh-withdrawal: Promise to stand by them",
      "marsh-withdrawal: Explain the long game",
      "marsh-withdrawal: Say we must work",
    ]);
  });

  it("names a delayed payoff when the episode data has one", () => {
    const later = consequencePreview(
      {
        meters: { food: -10 },
        delayed: { inTurns: 2, text: "They remember your gift.", effects: { trust: { ash: 8 } } },
      },
      miniEpisode,
    );
    expect(later).toMatch(/Prey down now, this may pay off later/);

    const onlyLater = consequencePreview(
      {
        meters: { honor: 5 },
        delayed: { inTurns: 1, text: "The clan slept easier.", effects: { meters: { unity: 5 } } },
      },
      miniEpisode,
    );
    expect(onlyLater).toContain("This may pay off later");
    expect(onlyLater).toContain("Code up");
  });

  it("does not call a delayed penalty a payoff", () => {
    const line = consequencePreview(
      {
        meters: { food: -15, strength: 10 },
        delayed: { inTurns: 2, text: "Scouts may have seen the work.", effects: { meters: { unity: -5 } } },
      },
      miniEpisode,
    );
    expect(line).not.toMatch(/pay off later/);
  });

  it("icon form can hide or show direction", () => {
    const plain = consequenceIcons({ meters: { food: -8, unity: 4 } }, miniEpisode);
    expect(plain).toContain("◆Prey");
    expect(plain).toContain("◆Unity");
    expect(plain).not.toMatch(/▲|▼/);
    const arrows = consequenceIcons({ meters: { food: -8, unity: 4 } }, miniEpisode, { arrows: true });
    expect(arrows).toContain("◆Prey▼");
    expect(arrows).toContain("◆Unity▲");
  });

  it("in normal mode with hints off, only small shifts keep a direction mark", () => {
    const html = hintMarkup({ meters: { food: -10, strength: -20 } }, miniEpisode, "off", {
      difficulty: "normal",
    });
    expect(html).toContain("◆Prey▼");
    expect(html).not.toContain("Borders");
  });
});

describe("meterAlarms", () => {
  it("warns at 20 or below and critically at 2 or below", () => {
    expect(meterAlarms({ food: 50, unity: 21, strength: 50, honor: 50 })).toEqual([]);
    expect(meterAlarms({ food: 20, unity: 50, strength: 50, honor: 50 })).toEqual([
      { key: "food", level: "danger" },
    ]);
    expect(meterAlarms({ food: 2, unity: 15, strength: 50, honor: 50 })).toEqual([
      { key: "food", level: "critical" },
      { key: "unity", level: "danger" },
    ]);
    expect(meterAlarms({ food: 0, unity: 50, strength: 50, honor: 50 })).toEqual([]);
  });

  it("advisor names a living companion and the low meter", () => {
    const line = advisorWarning(
      miniEpisode,
      state({ meters: { food: 12, unity: 50, strength: 50, honor: 50 } }),
    );
    expect(line).toMatch(/Prey is running low/);
    expect(line.length).toBeGreaterThan(10);
  });
});
