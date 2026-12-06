import { describe, expect, it } from "vitest";
import { backupFileName, buildAllBackups, buildBackup, mergeBackup, mergeBest, parseBackup, readPlayerNames, type KV } from "../game/backup";
import { normalizePlayerName } from "../game/storage";

function memKV(init: Record<string, string> = {}): KV & { map: Map<string, string> } {
  const map = new Map(Object.entries(init));
  return {
    map,
    get length() {
      return map.size;
    },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
  };
}
const P = "clanfall:v2:p:ANNA:";
const rec = (o: object) => JSON.stringify(o);
const NOW = new Date("2026-12-01T10:00:00Z");

describe("backup export", () => {
  it("includes only this player's allowed keys", () => {
    const kv = memKV({
      [P + "best:caesar-4-ides"]: rec({ bestScore: 50 }),
      [P + "prefs"]: rec({ difficulty: "easy", hints: "on" }),
      [P + "weird:thing"]: "x",
      "clanfall:v2:p:BOB:best:x": rec({ bestScore: 1 }),
      "clanfall:v2:session": "{}",
    });
    const b = buildBackup(kv, "ANNA", NOW);
    expect(Object.keys(b.data).sort()).toEqual(["best:caesar-4-ides", "prefs"]);
    expect(backupFileName(b)).toBe("clanfall-ANNA-2026-12-01.json");
  });

  it("lists registered players and builds one backup each", () => {
    const kv = memKV({
      "clanfall:v2:players": JSON.stringify(["ANNA", "BOB"]),
      [P + "best:a"]: rec({ bestScore: 1 }),
      "clanfall:v2:p:BOB:best:b": rec({ bestScore: 2 }),
    });
    expect(readPlayerNames(kv)).toEqual(["ANNA", "BOB"]);
    const all = buildAllBackups(kv, NOW);
    expect(all.map((b) => b.player)).toEqual(["ANNA", "BOB"]);
    expect(all[0]!.data["best:a"]).toBeTruthy();
  });
});

describe("backup parsing", () => {
  const ok = { app: "clanfall", format: 1, exportedAt: "x", player: "anna", data: { "best:a": "{}", "evil:key": "x", prefs: 5 } };
  it("accepts a good file, normalises the name, drops unknown or non-string entries", () => {
    const r = parseBackup(JSON.stringify(ok), normalizePlayerName);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.backup.player).toBe("ANNA");
      expect(Object.keys(r.backup.data)).toEqual(["best:a"]);
      expect(r.dropped).toBe(2);
    }
  });
  it.each([
    ["not json", "{{"],
    ["wrong app", JSON.stringify({ ...ok, app: "other" })],
    ["wrong format", JSON.stringify({ ...ok, format: 9 })],
    ["bad name", JSON.stringify({ ...ok, player: "a b!" })],
    ["no data", JSON.stringify({ ...ok, data: [] })],
  ])("rejects %s with a readable message", (_n, text) => {
    const r = parseBackup(text, normalizePlayerName);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.length).toBeGreaterThan(10);
  });
});

describe("restore merges and never lowers progress", () => {
  const added: string[] = [];
  const addPlayer = (n: string) => void added.push(n);
  it("fills in a wiped profile exactly", () => {
    const src = memKV({ [P + "best:a"]: rec({ bestScore: 80, beatHistory: true, foundEndingIds: ["x"] }), [P + "collection"]: rec({ historyCardIds: ["c1"] }) });
    const b = buildBackup(src, "ANNA", NOW);
    const fresh = memKV();
    const r = mergeBackup(fresh, "ANNA", b, addPlayer);
    expect(r).toMatchObject({ added: 2, improved: 0, skipped: 0 });
    expect(fresh.getItem(P + "best:a")).toBe(src.getItem(P + "best:a"));
    expect(added).toContain("ANNA");
  });
  it("an older file cannot lower a newer profile; a better file raises it", () => {
    const live = memKV({ [P + "best:a"]: rec({ bestScore: 90, beatHistory: false, foundEndingIds: ["x", "y"], bestStars: 2 }) });
    const old = { app: "clanfall" as const, format: 1 as const, exportedAt: "", player: "ANNA", data: { "best:a": rec({ bestScore: 40, beatHistory: true, foundEndingIds: ["z"], bestStars: 3 }) } };
    mergeBackup(live, "ANNA", old, addPlayer);
    const merged = JSON.parse(live.getItem(P + "best:a")!);
    expect(merged.bestScore).toBe(90);
    expect(merged.beatHistory).toBe(true);
    expect(merged.foundEndingIds).toEqual(["x", "y", "z"]);
    expect(merged.bestStars).toBe(3);
  });
  it("keeps the live save, prefs and last-played; takes the larger attempts; unions history cards", () => {
    const live = memKV({
      [P + "save:a"]: rec({ turn: 5 }),
      [P + "prefs"]: rec({ hints: "off" }),
      [P + "attempts:a"]: "3",
      [P + "collection"]: rec({ historyCardIds: ["b"] }),
    });
    const file = { app: "clanfall" as const, format: 1 as const, exportedAt: "", player: "ANNA", data: {
      "save:a": rec({ turn: 1 }), prefs: rec({ hints: "on" }), "attempts:a": "7", collection: rec({ historyCardIds: ["a"] }) } };
    mergeBackup(live, "ANNA", file, addPlayer);
    expect(JSON.parse(live.getItem(P + "save:a")!).turn).toBe(5);
    expect(JSON.parse(live.getItem(P + "prefs")!).hints).toBe("off");
    expect(live.getItem(P + "attempts:a")).toBe("7");
    expect(JSON.parse(live.getItem(P + "collection")!).historyCardIds).toEqual(["a", "b"]);
  });
  it("can restore a file into a different profile", () => {
    const live = memKV();
    const file = { app: "clanfall" as const, format: 1 as const, exportedAt: "", player: "ANNA", data: { "best:a": rec({ bestScore: 5 }) } };
    mergeBackup(live, "BOB", file, addPlayer);
    expect(live.getItem("clanfall:v2:p:BOB:best:a")).not.toBeNull();
    expect(live.getItem(P + "best:a")).toBeNull();
  });
  it("skips values that are not valid json", () => {
    const live = memKV();
    const file = { app: "clanfall" as const, format: 1 as const, exportedAt: "", player: "ANNA", data: { "best:a": "{oops" } };
    expect(mergeBackup(live, "ANNA", file, addPlayer).skipped).toBe(1);
  });
  it("mergeBest handles missing sides", () => {
    expect(mergeBest(undefined, undefined)).toBeNull();
    expect(mergeBest({ bestScore: 3 }, undefined)).toEqual({ bestScore: 3 });
  });
});
