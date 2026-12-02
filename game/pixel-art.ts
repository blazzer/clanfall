/**
 * Kid-made pixel art. A picture is a small RESOURCE the player owns; it can be assigned to a character (so it shows up
 * in the game in place of the generated art), unassigned (the picture stays in the studio), or deleted after an explicit
 * confirmation (which also unassigns it). Everything is local to the browser profile, nothing is sent anywhere, and the
 * whole store is part of the profile backup (key `art`).
 *
 * Pure logic only (no DOM). The editor is game/studio.ts.
 */

/** New pictures are SIZE x SIZE. Pictures made earlier at 32x32 stay valid and open at their own size. */
export const SIZE = 48;
export const SIZES: readonly number[] = [32, 48];
export const MAX_PICTURES = 24;
export const MAX_NAME = 20;

/** Index chars 0-9a-e plus "." = transparent. Fixed palette on purpose: a clear frame, and nothing odd can be drawn. */
export const PALETTE: readonly string[] = [
  "#1b1b2f", "#5b3a29", "#8b5a2b", "#c68642", "#e8c99b", "#ffffff", "#9aa0a6", "#4a4e57",
  "#d64545", "#f28c28", "#f4d03f", "#3fa34d", "#1e6b3a", "#3b82c4", "#8e5bd1",
  // 15-31: added with the 48x48 grid (fur shades, pinks, teals), so the first 15 keep their meaning for older pictures.
  "#2a2f4a", "#6b4a35", "#a97142", "#d9a066", "#f3e3c3", "#c9ced3", "#2f3138", "#f2a7a7",
  "#a02c2c", "#f7b955", "#f9e79f", "#7fcf7a", "#2f8f6b", "#7fb6e6", "#2a4f8f", "#c7a3ee", "#5a3d7a",
];
export const PALETTE_CHARS = "0123456789abcdefghijklmnopqrstuv";
export const TRANSPARENT = ".";

/** Where a picture started from: a built-in character of a story. Assigning it defaults to replacing that character. */
export type PictureOrigin = { ep: string; key: string };

export type Picture = { id: string; name: string; rows: string[]; created: string; from?: PictureOrigin };

export type ArtStore = {
  pictures: Picture[];
  /** "<episodeId>:you" | "<episodeId>:companion:<id>" | "<episodeId>:leader:<factionId>" ("*" = every story, for you) to picture id. */
  assign: Record<string, string>;
};

export const EMPTY_STORE: ArtStore = { pictures: [], assign: {} };

const CELL = new RegExp(`^[.${PALETTE_CHARS}]+$`);
const ID = /^[a-z0-9]{6,12}$/;
const KEY = /^([a-z0-9-]{1,60}|\*):(you|(companion|leader):[A-Za-z0-9_-]{1,40})$/;

export const blankRows = (size = SIZE): string[] => Array.from({ length: size }, () => TRANSPARENT.repeat(size));

/** Grid side of a picture (its row count). */
export const sizeOf = (rows: readonly string[]): number => rows.length;

export function cleanName(raw: string): string {
  return raw.replace(/[<>&"'`]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
}

export function validPicture(raw: unknown): Picture | null {
  if (typeof raw !== "object" || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || !ID.test(o.id)) return null;
  if (!Array.isArray(o.rows) || !SIZES.includes(o.rows.length) || !o.rows.every((r) => typeof r === "string" && r.length === (o.rows as string[]).length && CELL.test(r))) return null;
  const name = cleanName(typeof o.name === "string" ? o.name : "");
  const f = o.from as Record<string, unknown> | undefined;
  const from =
    f && typeof f.ep === "string" && typeof f.key === "string" && f.ep !== "*" && validKey(`${f.ep}:${f.key}`)
      ? { ep: f.ep, key: f.key }
      : undefined;
  return {
    id: o.id,
    name: name || "Untitled",
    rows: o.rows as string[],
    created: typeof o.created === "string" ? o.created.slice(0, 40) : "",
    ...(from ? { from } : {}),
  };
}

export const validKey = (k: string): boolean => KEY.test(k);

/** Parses a stored store defensively: bad pictures are dropped, assignments to missing pictures are dropped. */
export function parseStore(raw: unknown): ArtStore {
  const o = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const seen = new Set<string>();
  const pictures: Picture[] = [];
  for (const p of Array.isArray(o.pictures) ? o.pictures : []) {
    const v = validPicture(p);
    if (v && !seen.has(v.id) && pictures.length < MAX_PICTURES) {
      seen.add(v.id);
      pictures.push(v);
    }
  }
  const assign: Record<string, string> = {};
  if (typeof o.assign === "object" && o.assign !== null) {
    for (const [k, v] of Object.entries(o.assign as Record<string, unknown>)) {
      if (validKey(k) && typeof v === "string" && seen.has(v)) assign[k] = v;
    }
  }
  return { pictures, assign };
}

export function newId(rand: () => number = Math.random): string {
  let s = "";
  for (let i = 0; i < 8; i++) s += "abcdefghijklmnopqrstuvwxyz0123456789"[Math.floor(rand() * 36)];
  return s;
}

/** Adds or replaces (same id) a picture. False when the limit is reached or the picture is invalid. */
export function savePicture(store: ArtStore, pic: Picture): { store: ArtStore; ok: boolean } {
  const v = validPicture(pic);
  if (!v) return { store, ok: false };
  const i = store.pictures.findIndex((p) => p.id === v.id);
  if (i < 0 && store.pictures.length >= MAX_PICTURES) return { store, ok: false };
  const pictures = i < 0 ? [...store.pictures, v] : store.pictures.map((p, j) => (j === i ? v : p));
  return { store: { ...store, pictures }, ok: true };
}

export function assignPicture(store: ArtStore, key: string, pictureId: string): ArtStore {
  if (!validKey(key) || !store.pictures.some((p) => p.id === pictureId)) return store;
  return { ...store, assign: { ...store.assign, [key]: pictureId } };
}

/** Removes the assignment only. The picture is kept. */
export function unassign(store: ArtStore, key: string): ArtStore {
  const assign = { ...store.assign };
  delete assign[key];
  return { ...store, assign };
}

/** Deletes the picture and every assignment to it. Callers must have asked for explicit confirmation. */
export function deletePicture(store: ArtStore, pictureId: string): ArtStore {
  return {
    pictures: store.pictures.filter((p) => p.id !== pictureId),
    assign: Object.fromEntries(Object.entries(store.assign).filter(([, v]) => v !== pictureId)),
  };
}

export const assignmentsOf = (store: ArtStore, pictureId: string): string[] =>
  Object.entries(store.assign)
    .filter(([, v]) => v === pictureId)
    .map(([k]) => k)
    .sort();

/** The picture for a character in a story: that story's own assignment first, then "every story" (for you). */
export function pictureFor(store: ArtStore, episodeId: string, charKey: string): Picture | null {
  const id = store.assign[`${episodeId}:${charKey}`] ?? (charKey === "you" ? store.assign["*:you"] : undefined);
  return (id && store.pictures.find((p) => p.id === id)) || null;
}

/** Restoring a backup: union of pictures (the live one wins on the same id, up to the limit), assignments added where free. */
export function mergeStores(live: ArtStore, incoming: ArtStore): ArtStore {
  let out = live;
  for (const p of incoming.pictures) {
    if (out.pictures.some((x) => x.id === p.id)) continue;
    out = savePicture(out, p).store;
  }
  for (const [k, v] of Object.entries(incoming.assign)) {
    if (!(k in out.assign) && out.pictures.some((p) => p.id === v)) out = assignPicture(out, k, v);
  }
  return out;
}

export function setPixel(rows: string[], x: number, y: number, ch: string): string[] {
  const n = rows.length;
  if (x < 0 || y < 0 || x >= n || y >= n || rows[y]![x] === ch) return rows;
  return rows.map((r, j) => (j === y ? r.slice(0, x) + ch + r.slice(x + 1) : r));
}

/** Bucket fill (4-way). */
export function floodFill(rows: string[], x: number, y: number, ch: string): string[] {
  const n = rows.length;
  if (x < 0 || y < 0 || x >= n || y >= n) return rows;
  const target = rows[y]![x]!;
  if (target === ch) return rows;
  const g = rows.map((r) => r.split(""));
  const stack: [number, number][] = [[x, y]];
  while (stack.length) {
    const [cx, cy] = stack.pop()!;
    if (cx < 0 || cy < 0 || cx >= n || cy >= n || g[cy]![cx] !== target) continue;
    g[cy]![cx] = ch;
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
  return g.map((r) => r.join(""));
}

export const isBlank = (rows: string[]): boolean => rows.every((r) => /^\.+$/.test(r));

/** Colour at a cell as #rrggbb, or null when transparent. */
export function colorAt(rows: string[], x: number, y: number): string | null {
  const i = PALETTE_CHARS.indexOf(rows[y]?.[x] ?? TRANSPARENT);
  return i < 0 ? null : PALETTE[i]!;
}

/** A readable description of an assignment key, for the studio's lists. */
export function describeKey(key: string, titleOf: (epId: string) => string, nameOf: (epId: string, charKey: string) => string): string {
  const i = key.indexOf(":");
  const ep = key.slice(0, i);
  const ch = key.slice(i + 1);
  return ep === "*" ? "You, in every story" : `${nameOf(ep, ch)} in ${titleOf(ep)}`;
}

/**
 * Turns RGBA pixels (already scaled to size x size) into picture rows: mostly transparent pixels stay transparent,
 * every other pixel becomes the closest palette colour. This is how a built-in portrait becomes a starting point.
 */
export function quantizeRgba(data: ArrayLike<number>, size = SIZE): string[] {
  const pal = PALETTE.map((h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)] as const);
  const rows: string[] = [];
  for (let y = 0; y < size; y++) {
    let row = "";
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      if ((data[i + 3] ?? 0) < 128) {
        row += TRANSPARENT;
        continue;
      }
      let best = 0;
      let bd = Infinity;
      pal.forEach((c, k) => {
        const d = (c[0] - data[i]!) ** 2 + (c[1] - data[i + 1]!) ** 2 + (c[2] - data[i + 2]!) ** 2;
        if (d < bd) {
          bd = d;
          best = k;
        }
      });
      row += PALETTE_CHARS[best]!;
    }
    rows.push(row);
  }
  return rows;
}
