import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EpisodeSchema, type Episode, type MeterKey } from "../schema/episode";
import { choose, currentCard, isOver, newGame, type GameState } from "../engine";
import {
  EMPTY_BADGES,
  allBadges,
  evaluateBadges,
  friendsWithEveryone,
  keptFriends,
  mergeBadges,
  parseBadges,
  type EpisodeProgress,
  type Wave,
} from "../game/achievements";
import { countedEndings } from "../game/endings-album";
import { goodEnding } from "../game/verdict";
import { mergeBackup, type KV } from "../game/backup";
import wavesData from "../episodes/waves.json";

const dir = new URL("../episodes/approved/", import.meta.url).pathname;
const eps: Episode[] = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .map((f) => EpisodeSchema.parse(JSON.parse(readFileSync(dir + f, "utf8"))))
  .filter((e) => e.review.status === "approved");
const waves: Wave[] = wavesData.waves;
const NOW = "2026-12-01T10:00:00.000Z";

function playLcg(ep: Episode, seed: number): GameState {
  let s = newGame(ep, seed * 7919);
  let r = (seed * 2654435761) >>> 0;
  while (!isOver(s)) {
    const c = currentCard(ep, s);
    if (!c) break;
    r = (r * 1664525 + 1013904223) >>> 0;
    let idx = r % c.choices.length;
    if (((r >>> 8) % 10) < 6) {
      let best = -1e9;
      c.choices.forEach((ch, i) => {
        const sc =
          Object.values(ch.effects.relations ?? {}).reduce((a, b) => a + b, 0) +
          Object.values(ch.effects.trust ?? {}).reduce((a, b) => a + b, 0) * 0.5;
        if (sc > best) {
          best = sc;
          idx = i;
        }
      });
    }
    s = choose(ep, s, idx);
  }
  return s;
}

describe("waves", () => {
  it("lists every approved episode in exactly one wave", () => {
    const listed = waves.flatMap((w) => w.episodes);
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual(eps.map((e) => e.id).sort());
  });
});

describe("badges can actually be earned", () => {
  it("every meter can end a story somewhere, and a leader can fall", () => {
    const meters = new Set<MeterKey>();
    for (const e of eps) for (const end of e.endings) if (end.collapseMeter) meters.add(end.collapseMeter);
    expect([...meters].sort()).toEqual(["food", "honor", "strength", "unity"]);
    expect(eps.some((e) => e.endings.some((x) => x.leaderFalls))).toBe(true);
  });
  it("friends with everyone is reachable (simulation)", () => {
    const hit = eps.some((ep) => {
      for (let seed = 1; seed <= 600; seed++) if (friendsWithEveryone(ep, playLcg(ep, seed))) return true;
      return false;
    });
    expect(hit).toBe(true);
  });
  it("keeping a friend who was heading for betrayal is reachable (simulation)", () => {
    const hit = eps.some((ep) => {
      if (!ep.companions?.some((c) => c.historicallyTurned)) return false;
      for (let seed = 1; seed <= 1500; seed++) if (keptFriends(ep, playLcg(ep, seed)).length) return true;
      return false;
    });
    expect(hit).toBe(true);
  });
});

const progressFor = (done: (ep: Episode) => string[]): EpisodeProgress[] => eps.map((ep) => ({ ep, found: done(ep) }));

describe("evaluateBadges", () => {
  const all = (ep: Episode) => countedEndings(ep.endings).map((e) => e.id);
  const good = (ep: Episode) => countedEndings(ep.endings).filter(goodEnding).map((e) => e.id);

  it("awards nothing for an empty profile", () => {
    const r = evaluateBadges({ waves, progress: progressFor(() => []), prev: EMPTY_BADGES, now: NOW });
    expect(r.fresh).toEqual([]);
  });
  it("wave badges come from saved records, one by one", () => {
    const played = evaluateBadges({ waves, progress: progressFor((ep) => [all(ep)[0]!]), prev: EMPTY_BADGES, now: NOW });
    expect(played.fresh).toContain("w1-played");
    expect(played.fresh).not.toContain("w1-all-endings");
    const goods = evaluateBadges({ waves, progress: progressFor((ep) => [good(ep)[0]!]), prev: EMPTY_BADGES, now: NOW });
    expect(goods.fresh).toEqual(expect.arrayContaining(["w1-played", "w1-good-each"]));
    const allGood = evaluateBadges({ waves, progress: progressFor(good), prev: EMPTY_BADGES, now: NOW });
    expect(allGood.fresh).toContain("w1-all-good");
    const every = evaluateBadges({ waves, progress: progressFor(all), prev: EMPTY_BADGES, now: NOW });
    expect(every.fresh).toEqual(expect.arrayContaining(["w1-played", "w1-good-each", "w1-all-good", "w1-all-endings"]));
  });
  it("one missing story blocks the wave badge", () => {
    const p = progressFor(all);
    p[0] = { ...p[0]!, found: [] };
    expect(evaluateBadges({ waves, progress: p, prev: EMPTY_BADGES, now: NOW }).fresh).not.toContain("w1-played");
  });
  it("a new wave never removes earned badges, and its own badges start locked", () => {
    const first = evaluateBadges({ waves, progress: progressFor(all), prev: EMPTY_BADGES, now: NOW });
    const wave2: Wave = { n: 2, name: "Wave 2", episodes: ["future-story"] };
    const second = evaluateBadges({ waves: [...waves, wave2], progress: progressFor(all), prev: first.state, now: "2027-01-01T00:00:00.000Z" });
    expect(second.state.earned["w1-all-endings"]).toBe(NOW);
    expect(second.fresh).toEqual([]);
    expect(allBadges([...waves, wave2]).filter((b) => b.wave === 2)).toHaveLength(4);
    expect(second.state.earned["w2-played"]).toBeUndefined();
  });
  it("earned badges are kept even if the records later shrink", () => {
    const first = evaluateBadges({ waves, progress: progressFor(all), prev: EMPTY_BADGES, now: NOW });
    const later = evaluateBadges({ waves, progress: progressFor(() => []), prev: first.state, now: "2027-01-01T00:00:00.000Z" });
    expect(Object.keys(later.state.earned).sort()).toEqual(Object.keys(first.state.earned).sort());
  });
  it("a leader falling and each meter running out are tracked from runs", () => {
    let meters = EMPTY_BADGES;
    for (const meter of ["food", "unity", "strength", "honor"] as MeterKey[]) {
      const ep = eps.find((e) => e.endings.some((x) => x.collapseMeter === meter))!;
      const ending = ep.endings.find((x) => x.collapseMeter === meter)!;
      const state = { ...newGame(ep, 1), over: true, endingId: ending.id } as GameState;
      const r = evaluateBadges({ waves, progress: progressFor(() => []), prev: meters, run: { ep, state }, now: NOW });
      meters = r.state;
      if (meter !== "honor") expect(r.state.earned["every-way-to-fall"]).toBeUndefined();
      else expect(r.state.earned["every-way-to-fall"]).toBe(NOW);
    }
    const ep = eps.find((e) => e.endings.some((x) => x.leaderFalls && !x.collapseMeter))!;
    const ending = ep.endings.find((x) => x.leaderFalls && !x.collapseMeter)!;
    const r = evaluateBadges({ waves, progress: progressFor(() => []), prev: EMPTY_BADGES, run: { ep, state: { ...newGame(ep, 1), over: true, endingId: ending.id } as GameState }, now: NOW });
    expect(r.fresh).toContain("leader-falls");
  });
  it("collapses already on record count toward Every Way to Fall", () => {
    const raw: Record<string, string[]> = {};
    for (const m of ["food", "unity", "strength", "honor"] as MeterKey[]) {
      const ep = eps.find((e) => e.endings.some((x) => x.collapseMeter === m))!;
      (raw[ep.id] ??= []).push(ep.endings.find((x) => x.collapseMeter === m)!.id);
    }
    const progress = eps.map((ep) => ({ ep, found: [], foundRaw: raw[ep.id] ?? [] }));
    expect(evaluateBadges({ waves, progress, prev: EMPTY_BADGES, now: NOW }).fresh).toContain("every-way-to-fall");
  });
});

describe("badge storage", () => {
  it("parses defensively", () => {
    expect(parseBadges(null)).toEqual(EMPTY_BADGES);
    expect(parseBadges({ earned: { "Bad Id!": "x", ok: "2026-01-01" }, collapsedMeters: ["food", "nope"] })).toEqual({ earned: { ok: "2026-01-01" }, collapsedMeters: ["food"], perStory: {} });
  });
  it("merging keeps the union and the earliest date", () => {
    const m = mergeBadges(
      { earned: { a: "2026-02-01" }, collapsedMeters: ["food"], perStory: { "kept-a-friend": ["x"] } },
      { earned: { a: "2026-01-01", b: "2026-03-01" }, collapsedMeters: ["unity"], perStory: { "kept-a-friend": ["y", "x"] } },
    );
    expect(m).toEqual({ earned: { a: "2026-01-01", b: "2026-03-01" }, collapsedMeters: ["food", "unity"], perStory: { "kept-a-friend": ["x", "y"] } });
  });
  it("restoring a backup merges badges into the live profile", () => {
    const store: Record<string, string> = { "clanfall:v2:p:ANNA:badges": JSON.stringify({ earned: { a: "2026-02-01" }, collapsedMeters: [] }) };
    const kv: KV = { get length() { return Object.keys(store).length; }, key: (i) => Object.keys(store)[i] ?? null, getItem: (k) => store[k] ?? null, setItem: (k, v) => void (store[k] = v) };
    mergeBackup(kv, "ANNA", { app: "clanfall", format: 1, exportedAt: "", player: "ANNA", data: { badges: JSON.stringify({ earned: { b: "2026-03-01" }, collapsedMeters: ["honor"] }) } }, () => {});
    expect(JSON.parse(store["clanfall:v2:p:ANNA:badges"]!)).toEqual({ earned: { a: "2026-02-01", b: "2026-03-01" }, collapsedMeters: ["honor"], perStory: {} });
  });
});
