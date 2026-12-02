import { describe, expect, it } from "vitest";
import {
  EMPTY_STORE,
  MAX_PICTURES,
  assignPicture,
  assignmentsOf,
  blankRows,
  cleanName,
  deletePicture,
  floodFill,
  mergeStores,
  parseStore,
  pictureFor,
  savePicture,
  setPixel,
  unassign,
  validPicture,
  type ArtStore,
  type Picture,
} from "../game/pixel-art";
import { mergeBackup, type KV } from "../game/backup";

const pic = (id: string, name = "Cat", rows = setPixel(blankRows(), 3, 3, "0")): Picture => ({ id, name, rows, created: "2026-12-01" });
const withPic = (...ids: string[]): ArtStore => ids.reduce((s, id) => savePicture(s, pic(id)).store, EMPTY_STORE);

describe("pictures", () => {
  it("accepts only 32x32 or 48x48 palette pictures with safe ids", () => {
    expect(validPicture(pic("abcdefgh"))).not.toBeNull();
    expect(validPicture({ ...pic("abcdefgh"), id: "BAD ID" })).toBeNull();
    expect(validPicture({ ...pic("abcdefgh"), rows: blankRows().slice(1) })).toBeNull();
    expect(validPicture({ ...pic("abcdefgh"), rows: blankRows().map((r) => r.replace(/^./, "z")) })).toBeNull();
  });
  it("cleans names", () => {
    expect(cleanName('  <b>Fluffy</b>   "Tom"  ')).toBe("bFluffy/b Tom");
    expect(cleanName("x".repeat(50))).toHaveLength(20);
  });
  it("painting and filling", () => {
    const r = setPixel(blankRows(), 5, 6, "a");
    expect(r[6]![5]).toBe("a");
    expect(setPixel(r, 99, 0, "a")).toBe(r);
    const filled = floodFill(blankRows(), 0, 0, "3");
    expect(filled.every((row) => row === "3".repeat(48))).toBe(true);
    const walled = floodFill(floodFill(blankRows(), 0, 0, "1").map((row, y) => (y === 10 ? "2".repeat(48) : row)), 0, 0, "4");
    expect(walled[0]![0]).toBe("4");
    expect(walled[20]![0]).toBe("1");
  });
});

describe("store operations", () => {
  it("limits the number of pictures", () => {
    let s = EMPTY_STORE;
    for (let i = 0; i < MAX_PICTURES; i++) s = savePicture(s, pic(`pic${String(i).padStart(5, "0")}`)).store;
    const r = savePicture(s, pic("onemore01"));
    expect(r.ok).toBe(false);
    expect(r.store.pictures).toHaveLength(MAX_PICTURES);
    expect(savePicture(s, pic("pic00000", "Renamed")).ok).toBe(true);
  });
  it("assigns, unassigns without losing the picture, and prefers a story's own assignment", () => {
    let s = withPic("aaaaaa", "bbbbbb");
    s = assignPicture(s, "*:you", "aaaaaa");
    s = assignPicture(s, "caesar-4-ides:you", "bbbbbb");
    expect(pictureFor(s, "caesar-4-ides", "you")?.id).toBe("bbbbbb");
    expect(pictureFor(s, "long-frost", "you")?.id).toBe("aaaaaa");
    expect(pictureFor(s, "long-frost", "companion:soot")).toBeNull();
    s = unassign(s, "caesar-4-ides:you");
    expect(pictureFor(s, "caesar-4-ides", "you")?.id).toBe("aaaaaa");
    expect(s.pictures.map((p) => p.id)).toEqual(["aaaaaa", "bbbbbb"]);
  });
  it("rejects bad keys and unknown pictures", () => {
    const s = withPic("aaaaaa");
    expect(assignPicture(s, "nonsense", "aaaaaa")).toBe(s);
    expect(assignPicture(s, "x:companion:soot", "zzzzzz")).toBe(s);
    expect(assignPicture(s, "x:leader:Big_River-2", "aaaaaa").assign["x:leader:Big_River-2"]).toBe("aaaaaa");
  });
  it("deleting removes the picture and every assignment to it, and only that", () => {
    let s = withPic("aaaaaa", "bbbbbb");
    s = assignPicture(assignPicture(assignPicture(s, "a:you", "aaaaaa"), "b:companion:x", "aaaaaa"), "c:you", "bbbbbb");
    expect(assignmentsOf(s, "aaaaaa")).toEqual(["a:you", "b:companion:x"]);
    const d = deletePicture(s, "aaaaaa");
    expect(d.pictures.map((p) => p.id)).toEqual(["bbbbbb"]);
    expect(d.assign).toEqual({ "c:you": "bbbbbb" });
  });
  it("parseStore drops junk and dangling assignments", () => {
    const raw = { pictures: [pic("aaaaaa"), { id: "x" }, pic("aaaaaa")], assign: { "a:you": "aaaaaa", "b:you": "nope", "bad key": "aaaaaa" } };
    const s = parseStore(raw);
    expect(s.pictures).toHaveLength(1);
    expect(s.assign).toEqual({ "a:you": "aaaaaa" });
    expect(parseStore("junk")).toEqual(EMPTY_STORE);
  });
});

describe("backup", () => {
  it("merges pictures and assignments, live wins on conflicts", () => {
    const live = assignPicture(withPic("aaaaaa"), "a:you", "aaaaaa");
    const incoming = assignPicture(assignPicture(withPic("aaaaaa", "bbbbbb"), "a:you", "bbbbbb"), "c:you", "bbbbbb");
    const m = mergeStores(live, incoming);
    expect(m.pictures.map((p) => p.id).sort()).toEqual(["aaaaaa", "bbbbbb"]);
    expect(m.assign).toEqual({ "a:you": "aaaaaa", "c:you": "bbbbbb" });
  });
  it("restores art through mergeBackup", () => {
    const store: Record<string, string> = {};
    const kv: KV = { get length() { return Object.keys(store).length; }, key: (i) => Object.keys(store)[i] ?? null, getItem: (k) => store[k] ?? null, setItem: (k, v) => void (store[k] = v) };
    const incoming = JSON.stringify(assignPicture(withPic("aaaaaa"), "a:you", "aaaaaa"));
    mergeBackup(kv, "ANNA", { app: "clanfall", format: 1, exportedAt: "", player: "ANNA", data: { art: incoming } }, () => {});
    expect(parseStore(JSON.parse(store["clanfall:v2:p:ANNA:art"]!)).assign).toEqual({ "a:you": "aaaaaa" });
    mergeBackup(kv, "ANNA", { app: "clanfall", format: 1, exportedAt: "", player: "ANNA", data: { art: JSON.stringify(withPic("bbbbbb")) } }, () => {});
    expect(parseStore(JSON.parse(store["clanfall:v2:p:ANNA:art"]!)).pictures).toHaveLength(2);
  });
});
