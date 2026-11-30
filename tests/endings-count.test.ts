import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EpisodeSchema } from "../schema/episode";
import { albumFor, countedEndings } from "../game/endings-album";
import { foundEndingIdsOf } from "../game/storage";

const ep = EpisodeSchema.parse(JSON.parse(readFileSync("episodes/approved/caesar-4-ides.json", "utf8")));

describe("collapse endings are not counted", () => {
  it("the album and totals leave out the four collapse endings but keep the story endings", () => {
    const collapse = ep.endings.filter((e) => e.collapseMeter).length;
    expect(collapse).toBe(4);
    const counted = countedEndings(ep.endings);
    expect(counted.length).toBe(ep.endings.length - collapse);
    const album = albumFor(ep.endings, []);
    expect(album.total).toBe(counted.length);
    expect(album.items.some((i) => i.id.startsWith("collapse-"))).toBe(false);
  });
  it("collapse ids saved by earlier builds are not reported as found", () => {
    const rec = { foundEndingIds: ["warned", "collapse-food"], lastEndingId: "collapse-unity" } as never;
    expect(foundEndingIdsOf(rec)).toEqual(["warned"]);
  });
});

describe("found ending tiles open a detail view", () => {
  it("found tiles carry the episode and ending id, unfound tiles do not", async () => {
    const { endingsAlbumHtml } = await import("../game/endings-album");
    const endings = [
      { id: "a", title: "A", text: "t", bonus: 10 },
      { id: "b", title: "B", text: "t", bonus: 0 },
    ];
    const html = endingsAlbumHtml([{ id: "ep", title: "Ep", endings }], () => ["a"]);
    expect(html).toContain('data-ending-open="ep|a"');
    expect(html).not.toContain('data-ending-open="ep|b"');
  });
});
