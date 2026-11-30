import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EpisodeSchema, type Episode } from "../schema/episode";
import { choose, currentCard, newGame } from "../engine";
import { explainCard, iconLines, storyItems } from "../game/explain";
import { relationChangeLine, relationMood, renderFates } from "../game/roster";
import { themeFor } from "../game/music-theme";
import { clarityIssues } from "../pipeline/validate";

const load = (id: string): Episode =>
  EpisodeSchema.parse(JSON.parse(readFileSync(`episodes/approved/${id}.json`, "utf8")));
const all = readdirSync("episodes/approved").map((f) => load(f.replace(".json", "")));

describe("player feedback fixes", () => {
  it("tutorial friend can be saved, and the death comes from a choice", () => {
    const ep = load("long-frost");
    const beat = ep.beats.find((b) => b.turn === 4)!;
    expect(beat.choices.filter((c) => c.effects.kill?.includes("lark")).length).toBe(1);
    expect(beat.choices.length).toBeGreaterThan(1);
  });

  it("no approved episode fails the clarity checks", () => {
    for (const ep of all) {
      const errs = clarityIssues(ep, 5.5).filter((i) => i.level === "error");
      expect(errs, ep.id).toEqual([]);
    }
  });

  it("clarity checks catch unavoidable and foretold deaths", () => {
    const ep = structuredClone(load("long-frost"));
    const b = ep.beats[0]!;
    b.text = "Lark-Eye does not come home.";
    for (const c of b.choices) c.effects = { ...c.effects, kill: ["lark"] };
    const codes = clarityIssues(ep, 5.5).map((i) => i.code);
    expect(codes).toContain("death.unavoidable");
    expect(codes).toContain("death.foretold");
  });

  it("every card has a plain line, and Caesar explains the crown", () => {
    for (const ep of all) for (const c of [...ep.beats, ...ep.pool]) expect(c.plain, `${ep.id}/${c.id}`).toBeTruthy();
    const cz = load("caesar-4-ides");
    expect(cz.intro?.glossary?.some((g) => g.term.toLowerCase() === "crown")).toBe(true);
  });

  it("explain names what a choice touches but never the direction", () => {
    const lines = iconLines({ meters: { food: -10, honor: 5 }, relations: { marsh: -20 }, kill: ["lark"] }, load("long-frost"));
    const text = lines.join(" ").toLowerCase();
    expect(text).toContain("prey");
    expect(text).toContain("marsh clan");
    expect(text).not.toMatch(/\b(up|down|more|less|better|worse|lose|gain)\b/);
  });

  it("explain panel shows the plain line", () => {
    const ep = load("caesar-4-ides");
    const card = ep.beats[0]!;
    expect(explainCard(ep, card, "full")).toContain(card.plain!);
  });

  it("the story so far lists choices and falls in order", () => {
    const ep = load("long-frost");
    let s = newGame(ep, 3, { difficulty: "normal" });
    for (let i = 0; i < 4 && !s.over; i++) {
      const c = currentCard(ep, s)!;
      const killIdx = c.choices.findIndex((x) => x.effects.kill?.length);
      s = choose(ep, s, killIdx >= 0 ? killIdx : 0);
    }
    const items = storyItems(ep, s);
    expect(items.filter((i) => i.kind === "choice").length).toBeGreaterThanOrEqual(3);
    expect(items.some((i) => i.kind === "death")).toBe(true);
  });

  it("relation moods move with moderate changes, and trends are recorded", () => {
    expect(relationMood(10)).toBe("wary");
    expect(relationMood(20)).toBe("warm");
    expect(relationMood(-20)).toBe("cold");
    const ep = load("caesar-4-ides");
    const s = choose(ep, newGame(ep, 1), 0);
    expect(Object.keys(s.trend?.relations ?? {}).length).toBeGreaterThan(0);
  });

  it("ending roll call shows the leader's fate", () => {
    const ep = load("caesar-4-ides");
    const s = newGame(ep, 1);
    expect(renderFates(ep, s, true)).toContain("you fell");
    expect(renderFates(ep, s, true)).toContain("How it ended");
    expect(renderFates(ep, s, false)).toContain("you made it through");
    const lost = renderFates(ep, s, false, { collapsed: true });
    expect(lost).toContain("the clan fell");
    expect(lost).not.toContain("you survived");
    expect(lost).toContain("How it ended");
    expect(lost).toContain('data-status="lost"');
    expect(lost).not.toMatch(/✓\s*the clan fell/);
    expect(lost).toMatch(/•\s*the clan fell/);
    expect(relationChangeLine("High Circle", 10, -50)).toBe("High Circle now distrusts you.");
    expect(relationChangeLine("River Crowd", 0, 20)).toBe("River Crowd trusts you more now.");
  });

  it("music theme is stable per episode and differs between episodes", () => {
    expect(themeFor("caesar-4-ides")).toEqual(themeFor("caesar-4-ides"));
    expect(themeFor("caesar-4-ides").seed).not.toBe(themeFor("long-frost").seed);
  });
});

describe("Caesar: Briar at the meeting", () => {
  const ep = load("caesar-4-ides");
  const play = (pick: (cardId: string, labels: string[]) => number) => {
    let s = newGame(ep, 5);
    while (!s.over) {
      const c = currentCard(ep, s)!;
      s = choose(ep, s, pick(c.id, c.choices.map((x) => x.label)));
    }
    return s;
  };
  const hist = (id: string) => {
    const c = [...ep.beats, ...ep.pool].find((x) => x.id === id)!;
    return Math.max(0, c.choices.findIndex((x) => x.historical));
  };
  it("the historical path: Briar walks in with you and turns", () => {
    const s = play((id) => hist(id));
    expect(s.turnedCompanions).toContain("briar");
    expect(s.endingId).toBe("betrayed");
  });
  it("a trusted Briar warns you instead", () => {
    const s = play((id, labels) => {
      const want = ["Laugh it off and let them go", "Tear the crown apart", "Share the rule with the High Circle", "Say you trust them", "Go in with Briar-Friend"];
      const i = labels.findIndex((l) => want.includes(l));
      return i >= 0 ? i : hist(id);
    });
    expect(s.turnedCompanions).not.toContain("briar");
    expect(s.endingId).toBe("warned");
  });
  it("with Briar dead, the meeting still happens (fallback beat)", () => {
    let s = newGame(ep, 5);
    let prev = s;
    let idx = 0;
    while (!s.over && currentCard(ep, s)!.id !== "b5-ides-briar") {
      prev = s;
      idx = hist(currentCard(ep, s)!.id);
      s = choose(ep, s, idx);
    }
    expect(currentCard(ep, s)!.id).toBe("b5-ides-briar");
    const withoutBriar = choose(ep, { ...prev, deadCompanions: ["briar"] }, idx);
    expect(currentCard(ep, withoutBriar)!.id).toBe("b5-ides");
  });
});

describe("turncoat rules", () => {
  it("flags missing motive, unreadable trust, and more than one invented turncoat", () => {
    const ep = structuredClone(load("caesar-4-ides"));
    const storm = ep.companions!.find((c) => c.id === "storm")!;
    // Storm-Paw's trust now moves (he protects against the crowd); strip it to test the unreadable-trust rule.
    for (const b of [...ep.beats, ...ep.pool]) for (const c of b.choices) if (c.effects.trust) delete c.effects.trust.storm;
    Object.assign(storm, { canTurn: true, turnsWhen: { flag: "x" } });
    const briar = ep.companions!.find((c) => c.id === "briar")!;
    briar.historicallyTurned = false;
    const codes = clarityIssues(ep, 5.5).map((i) => i.code);
    expect(codes).toEqual(expect.arrayContaining(["turn.motive", "turn.trust", "turn.readable", "turn.invented"]));
  });
  it("a historical turncoat must be able to turn", () => {
    const ep = structuredClone(load("caesar-4-ides"));
    ep.companions!.find((c) => c.id === "briar")!.canTurn = false;
    expect(clarityIssues(ep, 5.5).map((i) => i.code)).toContain("turn.historicalMissing");
  });
});
