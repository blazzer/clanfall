/**
 * Imported pictures: read-only images (drawn elsewhere, imported as GIF/PNG/JPG) that can be assigned to characters.
 * They are NOT editable in the pixel studio. Each is stored as a GIF data URL, already resized and re-palletted, so the
 * size is bounded. They live in their own store (key `artimg`) with their own, smaller cap, separate from the editable
 * pixel pictures (key `art`). Assignments for imported pictures are kept here too, so each store merges on its own.
 *
 * Pure logic only (no DOM). Decoding, cropping and encoding are in game/image-import.ts.
 */
import { MAX_NAME, cleanName, newId, validKey, type PictureOrigin } from "./pixel-art";

export const MAX_IMAGES = 8;
/** Longest allowed data URL of one imported picture (a 384px, 256-colour drawing is about 105,000 characters). */
export const MAX_IMAGE_CHARS = 180_000;
export const GIF_PREFIX = "data:image/gif;base64,";
export const IMAGE_SIDES = [256, 384] as const;
export const COLOR_CHOICES = [256, 128, 64, 32, 16] as const;

export type ImportedImage = {
  id: string;
  name: string;
  /** `data:image/gif;base64,...` */
  url: string;
  w: number;
  h: number;
  colors: number;
  created: string;
  from?: PictureOrigin;
};

export type ImageStore = { images: ImportedImage[]; assign: Record<string, string> };

export const EMPTY_IMAGES: ImageStore = { images: [], assign: {} };

const ID = /^[a-z0-9]{6,12}$/;
const B64 = /^[A-Za-z0-9+/]+={0,2}$/;

export function validImage(raw: unknown): ImportedImage | null {
  if (typeof raw !== "object" || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || !ID.test(o.id)) return null;
  if (typeof o.url !== "string" || !o.url.startsWith(GIF_PREFIX) || o.url.length > MAX_IMAGE_CHARS || !B64.test(o.url.slice(GIF_PREFIX.length))) return null;
  const w = Number(o.w);
  const h = Number(o.h);
  if (!Number.isInteger(w) || !Number.isInteger(h) || w < 8 || h < 8 || w > 512 || h > 512) return null;
  const colors = Number.isInteger(o.colors) ? Math.min(256, Math.max(2, o.colors as number)) : 256;
  const f = o.from as Record<string, unknown> | undefined;
  const from =
    f && typeof f.ep === "string" && typeof f.key === "string" && f.ep !== "*" && validKey(`${f.ep}:${f.key}`) ? { ep: f.ep, key: f.key } : undefined;
  return {
    id: o.id,
    name: cleanName(typeof o.name === "string" ? o.name : "") || "Imported",
    url: o.url,
    w,
    h,
    colors,
    created: typeof o.created === "string" ? o.created.slice(0, 40) : "",
    ...(from ? { from } : {}),
  };
}

export function parseImages(raw: unknown): ImageStore {
  const o = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const seen = new Set<string>();
  const images: ImportedImage[] = [];
  for (const p of Array.isArray(o.images) ? o.images : []) {
    const v = validImage(p);
    if (v && !seen.has(v.id) && images.length < MAX_IMAGES) {
      seen.add(v.id);
      images.push(v);
    }
  }
  const assign: Record<string, string> = {};
  if (typeof o.assign === "object" && o.assign !== null) {
    for (const [k, v] of Object.entries(o.assign as Record<string, unknown>)) {
      if (validKey(k) && typeof v === "string" && seen.has(v)) assign[k] = v;
    }
  }
  return { images, assign };
}

export const newImageId = (taken: (id: string) => boolean, rand: () => number = Math.random): string => {
  let id = newId(rand);
  while (taken(id)) id = newId(rand);
  return id;
};

/** Adds or replaces (same id). False when the limit is reached or the image is invalid. */
export function saveImage(store: ImageStore, img: ImportedImage): { store: ImageStore; ok: boolean } {
  const v = validImage(img);
  if (!v) return { store, ok: false };
  const i = store.images.findIndex((p) => p.id === v.id);
  if (i < 0 && store.images.length >= MAX_IMAGES) return { store, ok: false };
  const images = i < 0 ? [...store.images, v] : store.images.map((p, j) => (j === i ? v : p));
  return { store: { ...store, images }, ok: true };
}

export function renameImage(store: ImageStore, id: string, name: string): ImageStore {
  return { ...store, images: store.images.map((p) => (p.id === id ? { ...p, name: cleanName(name) || p.name } : p)) };
}

export function assignImage(store: ImageStore, key: string, id: string): ImageStore {
  if (!validKey(key) || !store.images.some((p) => p.id === id)) return store;
  return { ...store, assign: { ...store.assign, [key]: id } };
}

export function unassignImage(store: ImageStore, key: string): ImageStore {
  const assign = { ...store.assign };
  delete assign[key];
  return { ...store, assign };
}

/** Deletes the image and every assignment to it. Callers must have asked for explicit confirmation. */
export function deleteImage(store: ImageStore, id: string): ImageStore {
  return {
    images: store.images.filter((p) => p.id !== id),
    assign: Object.fromEntries(Object.entries(store.assign).filter(([, v]) => v !== id)),
  };
}

export const imageAssignmentsOf = (store: ImageStore, id: string): string[] =>
  Object.entries(store.assign)
    .filter(([, v]) => v === id)
    .map(([k]) => k)
    .sort();

/** The imported picture for a character: that story's own assignment first, then "every story" (for you). */
export function imageFor(store: ImageStore, episodeId: string, charKey: string): ImportedImage | null {
  const id = store.assign[`${episodeId}:${charKey}`] ?? (charKey === "you" ? store.assign["*:you"] : undefined);
  return (id && store.images.find((p) => p.id === id)) || null;
}

/** Restoring a backup: union (the live one wins on the same id, up to the limit); assignments added where free. */
export function mergeImages(live: ImageStore, incoming: ImageStore): ImageStore {
  let out = live;
  for (const p of incoming.images) {
    if (out.images.some((x) => x.id === p.id)) continue;
    out = saveImage(out, p).store;
  }
  for (const [k, v] of Object.entries(incoming.assign)) {
    if (!(k in out.assign) && out.images.some((p) => p.id === v)) out = assignImage(out, k, v);
  }
  return out;
}

/** Approximate stored size, for the studio's "space used" line. */
export const imagesChars = (store: ImageStore): number => store.images.reduce((n, p) => n + p.url.length, 0);

// ---- Pixel helpers (pure, on RGBA arrays) ----

/**
 * Makes the white background transparent: only near-white pixels connected to the picture's border are cleared, so white
 * fur or eyes inside the drawing stay. `tol` is how far from pure white still counts (0-255, per channel).
 */
export function clearWhiteBackground(rgba: Uint8ClampedArray, w: number, h: number, tol = 28): number {
  const min = 255 - tol;
  const isWhite = (i: number) => rgba[i + 3]! > 0 && rgba[i]! >= min && rgba[i + 1]! >= min && rgba[i + 2]! >= min;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (seen[p] || !isWhite(p * 4)) return;
    seen[p] = 1;
    stack.push(p);
  };
  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }
  let n = 0;
  while (stack.length) {
    const p = stack.pop()!;
    rgba[p * 4 + 3] = 0;
    n++;
    const x = p % w;
    const y = (p - x) / w;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  return n;
}

/** The square source rectangle for a crop: `zoom` 1 = the largest square that fits, `cx`/`cy` = centre (0-1 of the image). */
export function cropRect(w: number, h: number, zoom: number, cx: number, cy: number): { x: number; y: number; side: number } {
  const z = Math.min(8, Math.max(1, zoom));
  const side = Math.min(w, h) / z;
  const x = Math.min(w - side, Math.max(0, cx * w - side / 2));
  const y = Math.min(h - side, Math.max(0, cy * h - side / 2));
  return { x, y, side };
}

export { MAX_NAME };
