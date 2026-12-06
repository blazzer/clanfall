/**
 * Backup and restore of one player's saved progress as a file, so a profile can survive being deleted or
 * overwritten (siblings!). Pure logic over a key/value store so it is unit-testable; game/storage.ts and
 * game/main.ts wire it to localStorage and the UI.
 *
 * Restoring MERGES: it can only add or improve progress (higher scores, more endings, more cards), never lower it,
 * so uploading an old file into a live profile cannot destroy newer progress.
 */

import { mergeBadges, parseBadges } from "./achievements";
import { mergeImages, parseImages } from "./image-art";
import { mergeStores, parseStore } from "./pixel-art";

export const BACKUP_APP = "clanfall";
export const BACKUP_FORMAT = 1;
/** Imported pictures (`artimg`) are the only big values: up to 8 images of about 100,000 characters each. */
const MAX_FILE_CHARS = 2_000_000;
const MAX_VALUE_CHARS = 100_000;
const MAX_IMAGES_VALUE_CHARS = 1_600_000;

/** The slice of localStorage the backup needs. */
export type KV = {
  readonly length: number;
  key(i: number): string | null;
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
};

export type Backup = {
  app: typeof BACKUP_APP;
  format: typeof BACKUP_FORMAT;
  exportedAt: string;
  player: string;
  /** Storage suffix (after "clanfall:v2:p:NAME:") to its raw stored string. */
  data: Record<string, string>;
};

export type MergeReport = { added: number; improved: number; kept: number; skipped: number };

const PREFIX = "clanfall:v2:";

/** Only these per-player keys are ever read from a file. Anything else is ignored. */
const ALLOWED = /^(best:[a-z0-9-]{1,60}|save:[a-z0-9-]{1,60}|attempts:[a-z0-9-]{1,60}|collection|prefs|last|badges|art|artimg)$/;

const playerPrefix = (player: string) => `${PREFIX}p:${player}:`;

export function buildBackup(kv: KV, player: string, now = new Date()): Backup {
  const prefix = playerPrefix(player);
  const data: Record<string, string> = {};
  for (let i = 0; i < kv.length; i++) {
    const key = kv.key(i);
    if (!key || !key.startsWith(prefix)) continue;
    const suffix = key.slice(prefix.length);
    const value = kv.getItem(key);
    if (ALLOWED.test(suffix) && value !== null) data[suffix] = value;
  }
  return { app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt: now.toISOString(), player, data };
}

/** Player names registered on this device (same key the game uses). */
export function readPlayerNames(kv: KV): string[] {
  try {
    const raw = kv.getItem(PREFIX + "players");
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((n): n is string => typeof n === "string");
  } catch {
    return [];
  }
}

/** One backup per registered player that still has allowed keys (or an empty data bag). */
export function buildAllBackups(kv: KV, now = new Date()): Backup[] {
  return readPlayerNames(kv).map((name) => buildBackup(kv, name, now));
}

export function backupFileName(b: Backup): string {
  return `clanfall-${b.player}-${b.exportedAt.slice(0, 10)}.json`;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Validates a file's text. Never throws; unknown keys are dropped, bad values are skipped later at merge time. */
export function parseBackup(text: string, normalizeName: (raw: string) => string | null): { ok: true; backup: Backup; dropped: number } | { ok: false; error: string } {
  if (text.length > MAX_FILE_CHARS) return { ok: false, error: "That file is too big to be a Clanfall backup." };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file is not a Clanfall backup (it is not readable)." };
  }
  if (!isObj(raw) || raw.app !== BACKUP_APP) return { ok: false, error: "That file is not a Clanfall backup." };
  if (raw.format !== BACKUP_FORMAT) return { ok: false, error: "That backup is from a different version of the game." };
  const player = typeof raw.player === "string" ? normalizeName(raw.player) : null;
  if (!player) return { ok: false, error: "The backup has no valid player name." };
  if (!isObj(raw.data)) return { ok: false, error: "The backup has no saved progress in it." };
  const data: Record<string, string> = {};
  let dropped = 0;
  for (const [suffix, value] of Object.entries(raw.data)) {
    if (ALLOWED.test(suffix) && typeof value === "string" && value.length <= (suffix === "artimg" ? MAX_IMAGES_VALUE_CHARS : MAX_VALUE_CHARS)) data[suffix] = value;
    else dropped++;
  }
  const exportedAt = typeof raw.exportedAt === "string" ? raw.exportedAt : "";
  return { ok: true, backup: { app: BACKUP_APP, format: BACKUP_FORMAT, exportedAt, player, data }, dropped };
}

function parseJson(s: string | null | undefined): unknown {
  if (s == null) return undefined;
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** Better of two best-records: higher score wins, history-beating and endings are unioned, stars take the max. */
export function mergeBest(a: unknown, b: unknown): Record<string, unknown> | null {
  const ra = isObj(a) ? a : null;
  const rb = isObj(b) ? b : null;
  if (!ra && !rb) return null;
  if (!ra || !rb) return { ...(ra ?? rb)! };
  const top = num(rb.bestScore) > num(ra.bestScore) ? rb : ra;
  const out: Record<string, unknown> = { ...top };
  out.bestScore = Math.max(num(ra.bestScore), num(rb.bestScore));
  out.beatHistory = Boolean(ra.beatHistory) || Boolean(rb.beatHistory);
  const stars = Math.max(num(ra.bestStars, -1), num(rb.bestStars, -1));
  if (stars >= 0) out.bestStars = stars;
  const found = [...new Set([...strs(ra.foundEndingIds), ...strs(rb.foundEndingIds)])].sort();
  if (found.length) out.foundEndingIds = found;
  const played = [ra.lastPlayed, rb.lastPlayed].filter((x): x is string => typeof x === "string").sort();
  if (played.length) out.lastPlayed = played[played.length - 1];
  return out;
}

/**
 * Writes `backup` into `target`'s keys (merge, never lowering). Returns what happened.
 * `addPlayer` registers the profile name if it is new.
 */
export function mergeBackup(kv: KV, target: string, backup: Backup, addPlayer: (name: string) => void): MergeReport {
  const prefix = playerPrefix(target);
  const report: MergeReport = { added: 0, improved: 0, kept: 0, skipped: 0 };
  addPlayer(target);
  for (const [suffix, incoming] of Object.entries(backup.data)) {
    if (!ALLOWED.test(suffix)) {
      report.skipped++;
      continue;
    }
    const key = prefix + suffix;
    const existing = kv.getItem(key);
    const parsedIn = parseJson(incoming);
    if (parsedIn === undefined) {
      report.skipped++;
      continue;
    }
    if (existing === null) {
      kv.setItem(key, incoming);
      report.added++;
      continue;
    }
    const parsedEx = parseJson(existing);
    let merged: unknown = parsedEx;
    if (suffix.startsWith("best:")) merged = mergeBest(parsedEx, parsedIn);
    else if (suffix === "collection") {
      const ids = [...new Set([...strs(isObj(parsedEx) ? parsedEx.historyCardIds : []), ...strs(isObj(parsedIn) ? parsedIn.historyCardIds : [])])].sort();
      const order = (k: string) => [...new Set([...strs(isObj(parsedEx) ? parsedEx[k] : []), ...strs(isObj(parsedIn) ? parsedIn[k] : [])])].slice(-60);
      merged = { ...(isObj(parsedEx) ? parsedEx : {}), historyCardIds: ids, recent: order("recent").filter((id) => ids.includes(id)), recentEndings: order("recentEndings") };
    } else if (suffix === "art") {
      merged = mergeStores(parseStore(parsedEx), parseStore(parsedIn));
    } else if (suffix === "artimg") {
      merged = mergeImages(parseImages(parsedEx), parseImages(parsedIn));
    } else if (suffix === "badges") {
      merged = mergeBadges(parseBadges(parsedEx), parseBadges(parsedIn));
    } else if (suffix.startsWith("attempts:")) merged = Math.max(num(parsedEx), num(parsedIn));
    // save:*, prefs, last: the live profile's own value wins.
    const next = typeof merged === "number" ? String(merged) : JSON.stringify(merged);
    if (next !== existing && merged !== undefined && merged !== null) {
      kv.setItem(key, next);
      report.improved++;
    } else report.kept++;
  }
  return report;
}

export function reportText(r: MergeReport): string {
  const bits = [`${r.added} added`, `${r.improved} improved`, `${r.kept} already as good`];
  if (r.skipped) bits.push(`${r.skipped} skipped`);
  return bits.join(", ");
}
