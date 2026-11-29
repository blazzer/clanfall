import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { UpcomingListSchema } from "../schema/upcoming";

const upcoming = UpcomingListSchema.parse(JSON.parse(readFileSync("episodes/upcoming.json", "utf8")));
const topics = JSON.parse(readFileSync("pipeline/topics.json", "utf8")) as {
  id: string;
  event: string;
  articles?: string[];
  suggestedSide?: string;
}[];
const lines = (f: string) =>
  readFileSync(f, "utf8")
    .split("\n")
    .map((l) => l.trim().toLowerCase())
    .filter((l) => l && !l.startsWith("#"));
const banned = [...lines("pipeline/banned.txt"), ...lines("pipeline/banned-anywhere.txt"), ...lines("pipeline/ip-names.txt")];
const played = new Set(readdirSync("episodes/approved").map((f) => f.replace(".json", "")));

describe("upcoming scenarios", () => {
  it("have unique ids that are not already playable", () => {
    const ids = upcoming.map((u) => u.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(played.has(id)).toBe(false);
  });
  it("point at a known topic, and nothing real leaks into the title or tagline", () => {
    for (const u of upcoming) {
      const t = topics.find((x) => x.id === u.topic);
      expect(t, `${u.id} topic`).toBeTruthy();
      const text = `${u.title} ${u.tagline}`.toLowerCase();
      const real = [t!.event, ...(t!.articles ?? []), t!.suggestedSide ?? ""]
        .join(" ")
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length >= 5 && !["clan", "crisis", "campaign", "battle", "crossing", "river"].includes(w));
      for (const w of real) expect(text.includes(w), `${u.id}: "${w}" leaks`).toBe(false);
      for (const b of banned) expect(new RegExp(`\\b${b.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text), `${u.id}: banned "${b}"`).toBe(false);
    }
  });
});
