import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EpisodeSchema } from "../schema/episode";
import { showcaseHtml, showcaseRows } from "../game/showcase";
import { EMPTY_BADGES } from "../game/achievements";
import { allHistoryCards } from "../game/history-cards";
import { countedEndings } from "../game/endings-album";
import { PALETTE, SIZE, quantizeRgba, validPicture, blankRows } from "../game/pixel-art";
import { mergeBackup, type KV } from "../game/backup";
import wavesData from "../episodes/waves.json";

const dir = new URL("../episodes/approved/", import.meta.url).pathname;
const eps = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => EpisodeSchema.parse(JSON.parse(readFileSync(dir + f, "utf8"))));

describe("showcase", () => {
  const base = { episodes: eps, waves: wavesData.waves, badges: EMPTY_BADGES, collection: { historyCardIds: [] }, foundEndings: {} };
  it("totals are across all episodes", () => {
    const [b, h, e] = showcaseRows(base);
    expect(b).toMatchObject({ have: 0, total: 9 });
    expect(h!.total).toBe(allHistoryCards(eps).length);
    expect(e!.total).toBe(eps.reduce((n, x) => n + countedEndings(x.endings).length, 0));
    expect(showcaseHtml([b!, h!, e!])).toContain("Nothing yet");
  });
  it("shows the latest four, newest first, by collecting order", () => {
    const ids = allHistoryCards(eps).slice(0, 6).map((c) => c.id);
    const rows = showcaseRows({ ...base, collection: { historyCardIds: [...ids].sort(), recent: ids } });
    const h = rows[1]!;
    expect(h.have).toBe(6);
    expect(h.recent).toHaveLength(4);
    const titles = ids.slice(-4).reverse().map((id) => allHistoryCards(eps).find((c) => c.id === id)!.title);
    expect(h.recent.map((r) => r.text)).toEqual(titles);
  });
  it("endings: counts reached endings and orders by first reached", () => {
    const a = eps[0]!;
    const list = countedEndings(a.endings).slice(0, 3);
    const rows = showcaseRows({
      ...base,
      foundEndings: { [a.id]: list.map((x) => x.id) },
      collection: { historyCardIds: [], recentEndings: [list[2]!, list[0]!, list[1]!].map((x) => `${a.id}|${x.id}`) },
    });
    expect(rows[2]!.have).toBe(3);
    expect(rows[2]!.recent.map((r) => r.text)).toEqual([list[1]!, list[0]!, list[2]!].map((x) => x.title));
  });
  it("badges newest first by date", () => {
    const rows = showcaseRows({ ...base, badges: { earned: { "leader-falls": "2026-01-02", "kept-a-friend": "2026-03-01" }, collapsedMeters: [], perStory: {} } });
    expect(rows[0]!.recent.map((r) => r.text)).toEqual(["Kept a Friend", "A Leader Falls"]);
  });
});

describe("start from a built-in picture", () => {
  it("quantizes to palette and transparency", () => {
    const px = new Uint8ClampedArray(SIZE * SIZE * 4);
    const hex = (i: number) => [parseInt(PALETTE[i]!.slice(1, 3), 16), parseInt(PALETTE[i]!.slice(3, 5), 16), parseInt(PALETTE[i]!.slice(5, 7), 16)];
    px.set([...hex(8).map((v) => Math.min(255, v + 3)), 255], 0); // near red
    px.set([10, 10, 10, 20], 4); // mostly transparent
    const rows = quantizeRgba(px);
    expect(rows).toHaveLength(SIZE);
    expect(rows[0]![0]).toBe("8");
    expect(rows[0]![1]).toBe(".");
    expect(validPicture({ id: "abcdefgh", name: "x", rows, created: "" })).not.toBeNull();
  });
  it("remembers where a picture came from, and drops a bad origin", () => {
    const p = { id: "abcdefgh", name: "x", rows: blankRows(), created: "" };
    expect(validPicture({ ...p, from: { ep: "caesar-4-ides", key: "companion:briar" } })?.from).toEqual({ ep: "caesar-4-ides", key: "companion:briar" });
    expect(validPicture({ ...p, from: { ep: "*", key: "you" } })?.from).toBeUndefined();
    expect(validPicture({ ...p, from: { ep: "x", key: "evil" } })?.from).toBeUndefined();
  });
});

describe("collection order in backups", () => {
  it("keeps the live order then adds the incoming", () => {
    const store: Record<string, string> = { "clanfall:v2:p:ANNA:collection": JSON.stringify({ historyCardIds: ["a", "b"], recent: ["b", "a"], recentEndings: ["x|1"] }) };
    const kv: KV = { get length() { return Object.keys(store).length; }, key: (i) => Object.keys(store)[i] ?? null, getItem: (k) => store[k] ?? null, setItem: (k, v) => void (store[k] = v) };
    mergeBackup(kv, "ANNA", { app: "clanfall", format: 1, exportedAt: "", player: "ANNA", data: { collection: JSON.stringify({ historyCardIds: ["c"], recent: ["c"], recentEndings: ["y|2"] }) } }, () => {});
    expect(JSON.parse(store["clanfall:v2:p:ANNA:collection"]!)).toMatchObject({ historyCardIds: ["a", "b", "c"], recent: ["b", "a", "c"], recentEndings: ["x|1", "y|2"] });
  });
});
