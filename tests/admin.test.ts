import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EpisodeSchema } from "../schema/episode";
import {
  adminEpisodeHtml,
  adminListHtml,
  approveMessage,
  artChip,
  attentionOf,
  changesMessage,
  conditionText,
  effectsText,
  type AdminEntry,
} from "../game/admin";

const load = (dir: string) =>
  (existsSync(`episodes/${dir}`) ? readdirSync(`episodes/${dir}`) : [])
    .filter((f) => f.endsWith(".json"))
    .map((f) => EpisodeSchema.parse(JSON.parse(readFileSync(`episodes/${dir}/${f}`, "utf8"))));
// No drafts may exist at any moment; make one by un-approving a copy so the draft path stays covered.
const asDraft = (e: ReturnType<typeof load>[number]) => ({ ...structuredClone(e), id: `${e.id}-copy`, review: { status: "draft" as const } });
const approvedEps = load("approved");
const entries: AdminEntry[] = [...approvedEps, ...load("draft"), asDraft(approvedEps[0]!)].map((episode) => ({
  episode,
  art: { episode: null, shared: null, base: "./" },
}));

describe("admin review screens", () => {
  it("lists approved and draft episodes alike", () => {
    const html = adminListHtml(entries, "all");
    for (const e of entries) expect(html).toContain(`data-adm-open="${e.episode.id}"`);
    expect(entries.some((e) => e.episode.review.status === "approved")).toBe(true);
    expect(entries.some((e) => e.episode.review.status === "draft")).toBe(true);
  });
  it("approved episodes stay reachable under the 'Fully approved' filter or 'All'", () => {
    const done = entries.map((e) => ({
      ...e,
      art: { ...e.art, episode: { episodeId: e.episode.id, complete: true, review: { status: "approved" } } },
    }));
    const approvedOnly = adminListHtml(done, "approved");
    for (const e of done.filter((x) => x.episode.review.status === "approved"))
      expect(approvedOnly).toContain(`data-adm-open="${e.episode.id}"`);
  });
  it("renders all text of an episode without playing, with decision explanations", () => {
    const e = entries.find((x) => x.episode.id === "caesar-4-ides")!;
    const html = adminEpisodeHtml(e, "");
    for (const b of e.episode.beats) expect(html).toContain(`id="adm-beat:${b.id}"`);
    for (const p of e.episode.pool) expect(html).toContain(`id="adm-pool:${p.id}"`);
    for (const end of e.episode.endings) expect(html).toContain(`id="adm-ending:${end.id}"`);
    expect(html).toContain(e.episode.reveal.whatHappened.slice(0, 40).replace(/&/g, "&amp;"));
  });
  it("escapes episode text", () => {
    const e = structuredClone(entries[0]!);
    e.episode.title = "<img src=x onerror=alert(1)>";
    expect(adminEpisodeHtml(e, "<script>")).not.toContain("<img src=x");
    expect(adminEpisodeHtml(e, "<script>")).not.toContain("<script>");
  });
  it("art chip and attention reflect missing or draft art", () => {
    expect(artChip({ episode: null, shared: null, base: "" }).tone).toBe("idle");
    const e = entries[0]!;
    expect(attentionOf(e)).toContain("no art manifest");
    expect(artChip({ ...e.art, episode: { complete: false, review: { status: "draft" } } }).tone).toBe("bad");
  });
  it("approval lines name the human reviewer and never run anything themselves", () => {
    const approved = entries.find((x) => x.episode.review.status === "approved")!;
    const msg = approveMessage(approved.episode, approved.art);
    expect(msg).toContain("--reviewer \"Stan Ostashewski\"");
    expect(msg).toContain("--restamp");
    expect(changesMessage(approved.episode, "fix the intro")).toContain("do not approve");
  });
  it("formats conditions and effects", () => {
    expect(conditionText({ all: [{ meter: "food", op: "<", value: 20 }, { flag: "x" }] })).toBe("(food < 20 AND flag x)");
    expect(effectsText({ meters: { food: -5 }, kill: ["a"] })).toBe("food -5; kills a");
  });
});
