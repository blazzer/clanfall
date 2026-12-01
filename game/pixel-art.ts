/**
 * Kid-made pixel art. A picture is a small RESOURCE the player owns; it can be assigned to a character (so it shows up
 * in the game in place of the generated art), unassigned (the picture stays in the studio), or deleted after an explicit
 * confirmation (which also unassigns it). Everything is local to the browser profile, nothing is sent anywhere, and the
 * whole store is part of the profile backup (key `art`).
 *
 * Pure logic only (no DOM). The editor is game/studio.ts.
 */

export const SIZE = 32;
export const MAX_PICTURES = 24;
export const MAX_NAME = 20;

/** Index chars 0-9a-e plus "." = transparent. Fixed palette on purpose: a clear frame, and nothing odd can be drawn. */
export const PALETTE: readonly string[] = [
  "#1b1b2f", "#5b3a29", "#8b5a2b", "#c68642", "#e8c99b", "#ffffff", "#9aa0a6", "#4a4e57",
  "#d64545", "#f28c28", "#f4d03f", "#3fa34d", "#1e6b3a", "#3b82c4", "#8e5bd1",
];
export const PALETTE_CHARS = "0123456789abcde";
export const TRANSPARENT = ".";

export type Picture = { id: string; name: string; rows: string[]; created: string };

export type ArtStore = {
  pictures: Picture[];
  /** "<episodeId>:you" | "<episodeId>:companion:<id>" | "<episodeId>:leader:<factionId>" ("*" = every story, for you) to picture id. */
  assign: Record<string, string>;
};

export const EMPTY_STORE: ArtStore = { pictures: [], assign: {} };

const ROW = new RegExp(`^[.${PALETTE_CHARS}]{${SIZE}}$`);
const ID = /^[a-z0-9]{6,12}$/;
const KEY = /^([a-z0-9-]{1,60}|\*):(you|(companion|leader):[A-Za-z0-9_-]{1,40})$/;

export const blankRows = (): string[] => Array.from({ length: SIZE }, () => TRANSPARENT.repeat(SIZE));

export function cleanName(raw: string): string {
  return raw.replace(/[<>&"'`]/g, "").replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
}

export function validPicture(raw: unknown): Picture | null {
  if (typeof raw !== "object" || raw === null) return null;
  const o = raw as Record<string, unknown>;
  if (typeof o.id !== "string" || !ID.test(o.id)) return null;
  if (!Array.isArray(o.rows) || o.rows.length !== SIZE || !o.rows.every((r) => typeof r === "string" && ROW.test(r))) return null;
  const name = cleanName(typeof o.name === "string" ? o.name : "");
  return {
    id: o.id,
    name: name || "Untitled",
    rows: o.rows as string[],
    created: typeof o.created === "string" ? o.created.slice(0, 40) : "",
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
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE || rows[y]![x] === ch) return rows;
  return rows.map((r, j) => (j === y ? r.slice(0, x) + ch + r.slice(x + 1) : r));
}

/** Bucket fill (4-way). */
export function floodFill(rows: string[], x: number, y: number, ch: string): string[] {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return rows;
  const target = rows[y]![x]!;
  if (target === ch) return rows;
  const g = rows.map((r) => r.split(""));
  const stack: [number, number][] = [[x, y]];
  while (stack.length) {
    const [cx, cy] = stack.pop()!;
    if (cx < 0 || cy < 0 || cx >= SIZE || cy >= SIZE || g[cy]![cx] !== target) continue;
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
