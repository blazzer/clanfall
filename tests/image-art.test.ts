import { describe, expect, it } from "vitest";
import {
  GIF_PREFIX,
  MAX_IMAGES,
  assignImage,
  clearWhiteBackground,
  cropRect,
  deleteImage,
  imageAssignmentsOf,
  imageFor,
  mergeImages,
  parseImages,
  saveImage,
  unassignImage,
  validImage,
  type ImageStore,
  type ImportedImage,
} from "../game/image-art";
import { encodeGif, quantize, toBase64 } from "../game/gif";
import { SIZE, SIZES, blankRows, validPicture, PALETTE, PALETTE_CHARS, quantizeRgba } from "../game/pixel-art";

const url = (n = 8) => GIF_PREFIX + "R0lGOD".padEnd(n, "A");
const img = (id: string, extra: Partial<ImportedImage> = {}): ImportedImage => ({ id, name: id, url: url(), w: 64, h: 64, colors: 16, created: "", ...extra });
const empty: ImageStore = { images: [], assign: {} };

describe("48x48 pixel grid", () => {
  it("new pictures are 48 and old 32x32 ones stay valid", () => {
    expect(SIZE).toBe(48);
    expect(validPicture({ id: "abcdef12", name: "n", rows: blankRows(), created: "" })).not.toBeNull();
    expect(validPicture({ id: "abcdef12", name: "n", rows: blankRows(32), created: "" })).not.toBeNull();
    expect(SIZES).toEqual([32, 48]);
  });
  it("rejects other sizes, ragged rows and unknown colours", () => {
    expect(validPicture({ id: "abcdef12", name: "n", rows: blankRows(40), created: "" })).toBeNull();
    const rows = blankRows();
    rows[3] = rows[3]!.slice(1);
    expect(validPicture({ id: "abcdef12", name: "n", rows, created: "" })).toBeNull();
    const bad = blankRows();
    bad[0] = "z" + bad[0]!.slice(1);
    expect(validPicture({ id: "abcdef12", name: "n", rows: bad, created: "" })).toBeNull();
  });
  it("palette keeps the first 15 colours and has one char per colour", () => {
    expect(PALETTE.length).toBe(PALETTE_CHARS.length);
    expect(PALETTE[0]).toBe("#1b1b2f");
    expect(PALETTE[14]).toBe("#8e5bd1");
  });
  it("quantizes at a given size", () => {
    const px = new Uint8ClampedArray(32 * 32 * 4).fill(255);
    expect(quantizeRgba(px, 32)).toHaveLength(32);
    expect(quantizeRgba(px, 32)[0]).toHaveLength(32);
  });
});

describe("imported images store", () => {
  it("validates and drops bad entries", () => {
    expect(validImage(img("abcdef12"))).not.toBeNull();
    expect(validImage(img("abcdef12", { url: "data:image/png;base64,AAAA" }))).toBeNull();
    expect(validImage(img("abcdef12", { url: GIF_PREFIX + "<script>" }))).toBeNull();
    expect(validImage(img("abcdef12", { w: 5000 }))).toBeNull();
    expect(validImage(img("X"))).toBeNull();
  });
  it("caps the count separately from pixel pictures", () => {
    let s = empty;
    for (let i = 0; i < MAX_IMAGES; i++) s = saveImage(s, img(`image${i}00`)).store;
    expect(s.images).toHaveLength(MAX_IMAGES);
    expect(saveImage(s, img("extra000")).ok).toBe(false);
    expect(saveImage(s, img("image000", { name: "renamed" })).ok).toBe(true);
  });
  it("assign, unassign (keeps image), delete (removes assignments)", () => {
    let s = saveImage(empty, img("abcdef12")).store;
    s = assignImage(s, "ep1:companion:c1", "abcdef12");
    s = assignImage(s, "*:you", "abcdef12");
    expect(imageFor(s, "ep1", "companion:c1")?.id).toBe("abcdef12");
    expect(imageFor(s, "other", "you")?.id).toBe("abcdef12");
    expect(imageAssignmentsOf(s, "abcdef12")).toHaveLength(2);
    s = unassignImage(s, "ep1:companion:c1");
    expect(s.images).toHaveLength(1);
    s = deleteImage(s, "abcdef12");
    expect(s).toEqual(empty);
  });
  it("parse drops assignments to missing images; merge is a union, live wins", () => {
    const p = parseImages({ images: [img("abcdef12")], assign: { "e:you": "abcdef12", "e:companion:x": "nope0000" } });
    expect(Object.keys(p.assign)).toEqual(["e:you"]);
    const live = saveImage(empty, img("abcdef12", { name: "live" })).store;
    const inc = assignImage(saveImage(saveImage(empty, img("abcdef12", { name: "inc" })).store, img("zzzzzz12")).store, "e:you", "zzzzzz12");
    const m = mergeImages(live, inc);
    expect(m.images.map((i) => i.name)).toEqual(["live", "zzzzzz12"]);
    expect(m.assign["e:you"]).toBe("zzzzzz12");
  });
});

describe("pixel helpers", () => {
  it("clears only border-connected white", () => {
    const w = 5;
    const h = 5;
    const d = new Uint8ClampedArray(w * h * 4).fill(255);
    // a black ring with a white centre
    for (let y = 1; y < 4; y++) for (let x = 1; x < 4; x++) if (x !== 2 || y !== 2) d.set([0, 0, 0, 255], (y * w + x) * 4);
    const n = clearWhiteBackground(d, w, h);
    expect(n).toBe(16);
    expect(d[3]).toBe(0);
    expect(d[(2 * w + 2) * 4 + 3]).toBe(255);
  });
  it("crop rect stays inside the image", () => {
    expect(cropRect(100, 200, 1, 0.5, 0.5)).toEqual({ x: 0, y: 50, side: 100 });
    const r = cropRect(100, 200, 4, 0, 1);
    expect(r.x).toBe(0);
    expect(r.y + r.side).toBeLessThanOrEqual(200);
    expect(r.side).toBe(25);
  });
});

describe("gif encoder", () => {
  it("writes a valid GIF header and trailer and limits the palette", () => {
    const w = 40;
    const h = 30;
    const d = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) d.set([(i * 7) % 256, (i * 13) % 256, (i * 29) % 256, i < 10 ? 0 : 255], i * 4);
    const q = quantize(d, w, h, 16);
    expect(q.colors).toBeLessThanOrEqual(16);
    expect(q.transparentIndex).toBeGreaterThanOrEqual(0);
    const gif = encodeGif(q, w, h);
    expect(String.fromCharCode(...gif.slice(0, 6))).toBe("GIF89a");
    expect(gif[gif.length - 1]).toBe(0x3b);
    expect(gif[6]! | (gif[7]! << 8)).toBe(w);
    expect(toBase64(gif).length).toBeGreaterThan(20);
    expect(validImage(img("abcdef12", { url: GIF_PREFIX + toBase64(gif) }))).not.toBeNull();
  });
});
