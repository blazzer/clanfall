import { describe, expect, it } from "vitest";
import { albumFor, endingTease, nextEndingHint, nextEndingToTry } from "../game/endings-album";
import { cardsForEpisode, firstSentence, historyCardBodyHtml } from "../game/history-cards";
import { compareCell, recordFromRun, recordStatus, recordsExportPayload, starText } from "../game/records";
import type { Ending } from "../schema/episode";
import type { EpisodeRecord } from "../game/storage";
import { newGame, type GameState } from "../engine";
import { miniEpisode } from "./fixtures/mini-episode";

const endings: Ending[] = [
  { id: "quiet-peace", title: "A Quiet Peace", text: "The river stills.", bonus: 25 },
  { id: "collapse-food", title: "The Stores Failed", text: "The clan went hungry.", bonus: 0, collapseMeter: "food" },
  { id: "leader-falls", title: "The Leader Falls", text: "You did not make it.", bonus: -10, leaderFalls: true },
];

describe("endings album", () => {
  it("counts found endings and hides titles until found", () => {
    const album = albumFor(endings, ["quiet-peace"]);
    expect(album.found).toBe(1);
    expect(album.total).toBe(3);
    expect(album.items[0]).toMatchObject({ id: "quiet-peace", found: true, title: "A Quiet Peace" });
    expect(album.items[1]).toMatchObject({ id: "collapse-food", found: false, title: null });
    expect(album.items[1]?.tease).toContain("something the clan needs runs out");
    expect(album.items[1]?.tease).not.toContain("stores");
    expect(album.items[1]?.tease).not.toContain("Stores Failed");
    expect(album.items[1]?.tease).not.toContain("hungry");
  });

  it("uses spoiler-free teases by ending type", () => {
    expect(endingTease(endings[2]!)).toContain("if things go very wrong");
    expect(endingTease(endings[2]!)).not.toContain("The Leader Falls");
    expect(endingTease(endings[0]!)).toContain("hopeful way");
  });

  it("hints the next unfound reachable ending without spoiling its title", () => {
    const next = nextEndingToTry(endings, ["quiet-peace"], { "quiet-peace": 10, "collapse-food": 4, "leader-falls": 2 });
    expect(next?.id).toBe("collapse-food");
    expect(nextEndingHint(next!)).toContain("gentle next try");
    expect(nextEndingHint(next!)).not.toContain("Stores Failed");
    expect(nextEndingToTry(endings, ["quiet-peace"], { "quiet-peace": 10, "collapse-food": 0, "leader-falls": 0 })).toBeNull();
  });
});

describe("history cards", () => {
  const ep = {
    id: "moon-stone",
    title: "The Moon-Stone Crown",
    factions: [
      { id: "player", name: "Moon-Stone" },
      { id: "senate", name: "Stone Circle" },
    ],
    companions: [{ id: "wren", name: "Wren-Paw" }],
    reveal: {
      realEvent: "The Ides of March",
      when: "44 BCE",
      where: "Rome",
      factionMap: { player: "Julius Caesar", senate: "The Roman Senate" },
      companionMap: { wren: "A trusted friend" },
      whatHappened: "Caesar was stabbed at a meeting. The plotters hoped to save the republic.",
    },
  };

  it("builds cards only from reveal and map fields", () => {
    const cards = cardsForEpisode(ep);
    expect(cards.map((c) => c.id)).toEqual([
      "event:moon-stone",
      "faction:moon-stone:player",
      "faction:moon-stone:senate",
      "companion:moon-stone:wren",
    ]);
    const event = cards[0]!;
    expect(event.title).toBe("The Ides of March");
    expect(event.body).toContain("44 BCE");
    expect(event.body).toContain("Rome");
    expect(event.body).toContain("Caesar was stabbed at a meeting.");
    expect(event.body).not.toContain("The plotters hoped");
    expect(cards[1]!.title).toBe("Julius Caesar");
    expect(cards[1]!.body).toBe("Moon-Stone stands for Julius Caesar.");
    expect(historyCardBodyHtml(event)).toContain("44 BCE");
    expect(historyCardBodyHtml(event)).toContain("Caesar was stabbed at a meeting.");
  });

  it("labels tutorial cards as story cards", () => {
    const cards = cardsForEpisode({ ...ep, tutorial: true, reveal: { ...ep.reveal, mode: "story" } });
    expect(cards[0]?.story).toBe(true);
    expect(cards[0]?.kicker).toBe("Story card");
  });

  it("takes only the first sentence of what happened", () => {
    expect(firstSentence("One fact. A second fact.")).toBe("One fact.");
    expect(firstSentence("No stop")).toBe("No stop");
  });
});

describe("records compare wording", () => {
  it("uses gentle status lines and no stars until a finish", () => {
    expect(recordStatus(null)).toBe("Not played yet");
    expect(recordStatus({ bestScore: 12, beatHistory: false, collapsed: true })).toBe(
      "Still finding a way through",
    );
    expect(recordStatus({ bestScore: 140, beatHistory: false, bestStars: 2 })).toBe("Made it through");
    expect(recordStatus({ bestScore: 200, beatHistory: true, bestStars: 3 })).toBe("Beat history!");
    expect(starText(null)).toBe("—");
    expect(starText(2)).toBe("★★");
    expect(compareCell({ bestScore: 12, beatHistory: false, collapsed: true } satisfies EpisodeRecord, 8).stars).toBeNull();
  });

  it("exports a local-only payload with a stay-on-device note", () => {
    const recs: Record<string, EpisodeRecord> = {
      "ADA:moon-stone": { bestScore: 200, beatHistory: true, lastEndingId: "quiet-peace", bestStars: 3 },
    };
    const payload = recordsExportPayload(
      ["ADA"],
      [{ id: "moon-stone", title: "The Moon-Stone Crown", endingCount: 3 }],
      (player, id) => recs[`${player}:${id}`] ?? null,
      (player) => (player === "ADA" ? ["event:moon-stone"] : []),
      "2026-11-29T00:00:00.000Z",
    );
    expect(payload.note).toMatch(/does not send/i);
    expect(payload.players[0]?.episodes["moon-stone"]?.beatHistory).toBe(true);
    expect(payload.players[0]?.historyCardIds).toEqual(["event:moon-stone"]);
  });

  it("does not show stars, a best score, or Beat history for a last-turn loss", () => {
    const stale: EpisodeRecord = {
      bestScore: 132,
      beatHistory: true,
      lastEndingId: "attacked-senate",
      bestStars: 0,
    };
    expect(recordStatus(stale)).toBe("Still finding a way through");
    const cell = compareCell(stale, 13);
    expect(cell.stars).toBeNull();
    expect(cell.beatHistory).toBe(false);
    expect(cell.finished).toBe(false);
    expect(cell.bestScore).toBeNull();
  });
});

describe("recordFromRun", () => {
  it("records a last-turn leader-falls ending as a loss, not Beat history", () => {
    const ep = {
      ...miniEpisode,
      endings: [
        ...miniEpisode.endings,
        {
          id: "attacked-senate",
          title: "The Long Walk Home",
          text: "You fell.",
          bonus: 0,
          leaderFalls: true,
        },
      ],
    };
    const lost = {
      ...newGame(ep, 1),
      over: true,
      turn: ep.turns,
      endingId: "attacked-senate",
      meters: { food: 40, unity: 40, strength: 40, honor: 20 },
    } as GameState;
    const rec = recordFromRun(ep, lost);
    expect(rec.bestScore).toBe(140);
    expect(rec.bestScore).toBeGreaterThan(0);
    expect(rec.collapsed).toBe(true);
    expect(rec.beatHistory).toBe(false);
    expect(rec.bestStars).toBe(0);
    expect(rec.lastEndingId).toBe("attacked-senate");
  });

});
