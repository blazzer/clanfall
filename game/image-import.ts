/**
 * Browser side of imported pictures: decode a file (GIF/PNG/JPG/WebP, first frame only), crop it to a square, resize it,
 * re-palette it and encode it as a small GIF. Also downloads. Nothing leaves the browser.
 */
import { clearWhiteBackground, cropRect, GIF_PREFIX } from "./image-art";
import { encodeGif, quantize, toBase64 } from "./gif";

/** Biggest file we will even try to decode. */
export const MAX_FILE_BYTES = 40_000_000;

export type Decoded = { canvas: HTMLCanvasElement; w: number; h: number; name: string };

export async function decodeFile(file: File): Promise<Decoded> {
  if (!/^image\/(gif|png|jpeg|webp)$/.test(file.type)) throw new Error("Pick a GIF, PNG, JPG or WebP picture.");
  if (file.size > MAX_FILE_BYTES) throw new Error("That file is too big (the limit is 40 MB).");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("That picture could not be read."));
      i.src = url;
    });
    // First frame only: drawing an animated GIF to a canvas takes the first frame.
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    c.getContext("2d")!.drawImage(img, 0, 0);
    return { canvas: c, w: c.width, h: c.height, name: file.name.replace(/\.[^.]+$/, "") };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export type ImportOptions = {
  side: number;
  colors: number;
  zoom: number;
  cx: number;
  cy: number;
  clearWhite: boolean;
};

/** Renders the crop at the target size (smooth, high quality, a downscale in steps for big sources). */
export function renderCrop(src: Decoded, o: ImportOptions): HTMLCanvasElement {
  const r = cropRect(src.w, src.h, o.zoom, o.cx, o.cy);
  let cur: HTMLCanvasElement = document.createElement("canvas");
  cur.width = cur.height = Math.max(1, Math.round(r.side));
  cur.getContext("2d")!.drawImage(src.canvas, r.x, r.y, r.side, r.side, 0, 0, cur.width, cur.height);
  while (cur.width / 2 > o.side) {
    const n = document.createElement("canvas");
    n.width = n.height = Math.ceil(cur.width / 2);
    const g = n.getContext("2d")!;
    g.imageSmoothingQuality = "high";
    g.drawImage(cur, 0, 0, n.width, n.height);
    cur = n;
  }
  const out = document.createElement("canvas");
  out.width = out.height = o.side;
  const g = out.getContext("2d")!;
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(cur, 0, 0, o.side, o.side);
  return out;
}

export type Encoded = { url: string; w: number; h: number; colors: number; bytes: number };

export function encodeCanvas(c: HTMLCanvasElement, o: Pick<ImportOptions, "colors" | "clearWhite">): Encoded {
  const g = c.getContext("2d")!;
  const data = g.getImageData(0, 0, c.width, c.height);
  if (o.clearWhite) clearWhiteBackground(data.data, c.width, c.height);
  const q = quantize(data.data, c.width, c.height, o.colors);
  const gif = encodeGif(q, c.width, c.height);
  return { url: GIF_PREFIX + toBase64(gif), w: c.width, h: c.height, colors: q.colors, bytes: gif.length };
}

export function downloadBlob(blob: Blob, name: string): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const dataUrlToBlob = (url: string): Blob => {
  const i = url.indexOf(",");
  const bin = atob(url.slice(i + 1));
  const b = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) b[k] = bin.charCodeAt(k);
  return new Blob([b], { type: url.slice(5, url.indexOf(";")) });
};

/** Converts a stored GIF data URL to PNG (lossless copy of what the game shows). */
export function gifToPngBlob(url: string): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => {
      const c = document.createElement("canvas");
      c.width = i.naturalWidth;
      c.height = i.naturalHeight;
      c.getContext("2d")!.drawImage(i, 0, 0);
      c.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG failed"))), "image/png");
    };
    i.onerror = () => reject(new Error("image failed to load"));
    i.src = url;
  });
}
