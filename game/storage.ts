import type { GameState } from "../engine";
import { parseBadges, type BadgeState } from "./achievements";
import { parseImages, type ImageStore } from "./image-art";
import { parseStore, type ArtStore } from "./pixel-art";
import { buildBackup, mergeBackup, type Backup, type MergeReport } from "./backup";

const PREFIX = "clanfall:v2:";
const PLAYERS_KEY = PREFIX + "players";
const SESSION_KEY = PREFIX + "session";

export type EpisodeRecord = {
  bestScore: number;
  beatHistory: boolean;
  lastEndingId?: string;
  collapsed?: boolean;
  /** Best star count from a finished run (0, 2, or 3). Optional for older saves. */
  bestStars?: 0 | 1 | 2 | 3;
  /** Ending ids this player has reached, including collapses. */
  foundEndingIds?: string[];
  /** ISO time of the latest finished run (for sorting the Records page). Absent for older saves. */
  lastPlayed?: string;
};

export type PlayerCollection = {
  historyCardIds: string[];
  /** History cards in the order they were collected (oldest first). Absent for older saves. */
  recent?: string[];
  /** "<episodeId>|<endingId>" in the order endings were first reached (oldest first). */
  recentEndings?: string[];
};

const RECENT_CAP = 60;

export type HintsPref = "auto" | "on" | "off";

export type PlayerPrefs = {
  difficulty: "easy" | "normal";
  hints: HintsPref;
};

export type SessionSnapshot = {
  player: string | null;
  screen?: unknown;
};

const DEFAULT_PREFS: PlayerPrefs = { difficulty: "normal", hints: "auto" };

function readPlayers(): string[] {
  try {
    const raw = localStorage.getItem(PLAYERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((n): n is string => typeof n === "string");
  } catch {
    return [];
  }
}

function writePlayers(names: string[]): void {
  try {
    localStorage.setItem(PLAYERS_KEY, JSON.stringify(names));
  } catch {
    /* ignore */
  }
}

function touchPlayer(name: string): void {
  const rest = readPlayers().filter((n) => n !== name);
  writePlayers([name, ...rest].slice(0, 8));
}

function playerKey(suffix: string): string {
  const name = getCurrentPlayer();
  if (!name) throw new Error("No current player");
  return `${PREFIX}p:${name}:${suffix}`;
}

/** 3–6 chars, A-Z0-9 only, uppercase. Blank trailing slots give a shorter name. */
export function normalizePlayerName(raw: string): string | null {
  const cleaned = raw.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z0-9]{3,6}$/.test(cleaned)) return null;
  return cleaned;
}

export function listPlayers(): string[] {
  return readPlayers();
}

export function getCurrentPlayer(): string | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SessionSnapshot;
    return typeof parsed.player === "string" ? parsed.player : null;
  } catch {
    return null;
  }
}

export function setCurrentPlayer(name: string | null): void {
  if (name !== null) {
    const normalized = normalizePlayerName(name);
    if (!normalized) throw new Error("Invalid player name");
    touchPlayer(normalized);
    try {
      const prev = loadSession();
      sessionStorage.setItem(
        SESSION_KEY,
        JSON.stringify({ ...prev, player: normalized }),
      );
    } catch {
      /* ignore */
    }
    return;
  }
  try {
    const prev = loadSession();
    sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ ...prev, player: null }),
    );
  } catch {
    /* ignore */
  }
}

export function loadSession(): SessionSnapshot {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return { player: null };
    return JSON.parse(raw) as SessionSnapshot;
  } catch {
    return { player: null };
  }
}

export function saveSession(snapshot: SessionSnapshot): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(snapshot));
  } catch {
    /* ignore */
  }
}

export function deletePlayer(name: string): void {
  const normalized = normalizePlayerName(name);
  if (!normalized) return;
  writePlayers(readPlayers().filter((n) => n !== normalized));
  const prefix = `${PREFIX}p:${normalized}:`;
  const toRemove: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && key.startsWith(prefix)) toRemove.push(key);
  }
  for (const key of toRemove) localStorage.removeItem(key);
  if (getCurrentPlayer() === normalized) {
    setCurrentPlayer(null);
  }
}

export function loadBest(episodeId: string): EpisodeRecord | null {
  try {
    const raw = localStorage.getItem(playerKey("best:" + episodeId));
    return raw ? normalizeRecord(JSON.parse(raw) as EpisodeRecord) : null;
  } catch {
    return null;
  }
}

function mergeFoundEndings(prev: EpisodeRecord | null, record: EpisodeRecord): string[] {
  const ids = new Set<string>([...(prev?.foundEndingIds ?? []), ...(record.foundEndingIds ?? [])]);
  if (prev?.lastEndingId) ids.add(prev.lastEndingId);
  if (record.lastEndingId) ids.add(record.lastEndingId);
  return [...ids].sort();
}

/** A 0-star record is a loss, even if an older bug also set beatHistory. */
function normalizeRecord(rec: EpisodeRecord): EpisodeRecord {
  if (rec.bestStars === 0) {
    return { ...rec, beatHistory: false, collapsed: true };
  }
  return rec;
}

function hadFinishedRun(rec: EpisodeRecord | null): boolean {
  if (!rec) return false;
  if (rec.bestStars === 0) return false;
  if (rec.beatHistory) return true;
  if ((rec.bestStars ?? 0) > 0) return true;
  return rec.collapsed !== true;
}

export function saveBest(episodeId: string, rawRecord: EpisodeRecord): void {
  const record: EpisodeRecord = { ...rawRecord, lastPlayed: new Date().toISOString() };
  try {
    const prev = loadBest(episodeId);
    const foundEndingIds = mergeFoundEndings(prev, record);
    const incomingStars = record.bestStars ?? (record.beatHistory ? 3 : record.collapsed ? 0 : 2);
    const prevFinished = hadFinishedRun(prev);
    const bestStars = Math.max(inferredStars(prev) ?? 0, record.collapsed ? 0 : incomingStars) as 0 | 1 | 2 | 3;
    // Full-length successful runs only update bestScore / beatHistory (SPEC §12.6).
    if (record.collapsed || record.bestStars === 0) {
      const finished = prevFinished;
      localStorage.setItem(
        playerKey("best:" + episodeId),
        JSON.stringify({
          ...(prev ?? { bestScore: record.bestScore, beatHistory: false }),
          lastEndingId: record.lastEndingId,
          collapsed: finished ? undefined : true,
          bestScore: finished && prev ? prev.bestScore : record.bestScore,
          beatHistory: Boolean(finished && prev?.beatHistory),
          bestStars: finished ? (inferredStars(prev) ?? 0) : 0,
          foundEndingIds,
          lastPlayed: record.lastPlayed,
        }),
      );
      return;
    }
    const bestScore = Math.max(prevFinished ? (prev?.bestScore ?? -Infinity) : -Infinity, record.bestScore);
    const beatHistory = Boolean((prevFinished && prev?.beatHistory) || record.beatHistory);
    localStorage.setItem(
      playerKey("best:" + episodeId),
      JSON.stringify({
        ...record,
        bestScore,
        beatHistory,
        collapsed: undefined,
        bestStars,
        foundEndingIds,
      }),
    );
  } catch {
    /* ignore */
  }
}

function storageKeyFor(player: string, suffix: string): string | null {
  const normalized = normalizePlayerName(player);
  if (!normalized) return null;
  return `${PREFIX}p:${normalized}:${suffix}`;
}

export function loadBestFor(player: string, episodeId: string): EpisodeRecord | null {
  const key = storageKeyFor(player, "best:" + episodeId);
  if (!key) return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? normalizeRecord(JSON.parse(raw) as EpisodeRecord) : null;
  } catch {
    return null;
  }
}

function readCollection(key: string): PlayerCollection {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { historyCardIds: [] };
    const parsed = JSON.parse(raw) as { historyCardIds?: unknown; recent?: unknown; recentEndings?: unknown };
    const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((id): id is string => typeof id === "string") : []);
    const ids = [...new Set(strs(parsed.historyCardIds))].sort();
    return {
      historyCardIds: ids,
      recent: [...new Set(strs(parsed.recent))].filter((id) => ids.includes(id)).slice(-RECENT_CAP),
      recentEndings: [...new Set(strs(parsed.recentEndings))].slice(-RECENT_CAP),
    };
  } catch {
    return { historyCardIds: [] };
  }
}

export function loadCollection(): PlayerCollection {
  try {
    return readCollection(playerKey("collection"));
  } catch {
    return { historyCardIds: [] };
  }
}

export function loadCollectionFor(player: string): PlayerCollection {
  const key = storageKeyFor(player, "collection");
  if (!key) return { historyCardIds: [] };
  return readCollection(key);
}

/** Add history-card ids for the current player. Returns the ids that were new. */
export function unlockHistoryCards(ids: string[]): string[] {
  if (!ids.length) return [];
  try {
    const prev = loadCollection();
    const have = new Set(prev.historyCardIds);
    const fresh = [...new Set(ids)].filter((id) => !have.has(id)).sort();
    if (!fresh.length) return [];
    const next: PlayerCollection = {
      ...prev,
      historyCardIds: [...prev.historyCardIds, ...fresh].sort(),
      recent: [...(prev.recent ?? []), ...fresh].slice(-RECENT_CAP),
    };
    localStorage.setItem(playerKey("collection"), JSON.stringify(next));
    return fresh;
  } catch {
    return [];
  }
}

/** Remember that an ending was reached for the first time (for the home screen's "latest endings"). */
export function noteNewEnding(episodeId: string, endingId: string): void {
  try {
    const prev = loadCollection();
    const tag = `${episodeId}|${endingId}`;
    if ((prev.recentEndings ?? []).includes(tag)) return;
    const next: PlayerCollection = { ...prev, recentEndings: [...(prev.recentEndings ?? []), tag].slice(-RECENT_CAP) };
    localStorage.setItem(playerKey("collection"), JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export function loadSave(episodeId: string): GameState | null {
  try {
    const raw = localStorage.getItem(playerKey("save:" + episodeId));
    return raw ? (JSON.parse(raw) as GameState) : null;
  } catch {
    return null;
  }
}

export function writeSave(episodeId: string, state: GameState): void {
  try {
    localStorage.setItem(playerKey("save:" + episodeId), JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function clearSave(episodeId: string): void {
  try {
    localStorage.removeItem(playerKey("save:" + episodeId));
  } catch {
    /* ignore */
  }
}


/** Old saves used a boolean; true becomes auto (fade after the first run). */
export function normalizeHints(raw: unknown): HintsPref {
  if (raw === false || raw === "off") return "off";
  if (raw === "on") return "on";
  return "auto";
}

export function loadAttempts(episodeId: string): number {
  try {
    const raw = localStorage.getItem(playerKey("attempts:" + episodeId));
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  } catch {
    return 0;
  }
}

/** Count a finished or collapsed run so later attempts can fade hints. */
export function recordAttempt(episodeId: string): void {
  try {
    localStorage.setItem(playerKey("attempts:" + episodeId), String(loadAttempts(episodeId) + 1));
  } catch {
    /* ignore */
  }
}

export function peekForceHints(): string | null {
  try {
    const raw = sessionStorage.getItem(PREFIX + "forceHints");
    return raw && raw.length ? raw : null;
  } catch {
    return null;
  }
}

/** Next start of this episode uses full hints once (loss-screen "try again with hints"). */
export function setForceHints(episodeId: string | null): void {
  try {
    if (episodeId) sessionStorage.setItem(PREFIX + "forceHints", episodeId);
    else sessionStorage.removeItem(PREFIX + "forceHints");
  } catch {
    /* ignore */
  }
}

export function loadPrefs(): PlayerPrefs {
  try {
    const raw = localStorage.getItem(playerKey("prefs"));
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<PlayerPrefs> & { hints?: unknown };
    return {
      difficulty: parsed.difficulty === "easy" ? "easy" : "normal",
      hints: normalizeHints(parsed.hints),
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(prefs: PlayerPrefs): void {
  try {
    localStorage.setItem(playerKey("prefs"), JSON.stringify(prefs));
  } catch {
    /* ignore */
  }
}

/** The episode this player last started or continued; the picker pins it. */
export function loadLastPlayed(): string | null {
  try {
    return localStorage.getItem(playerKey("last"));
  } catch {
    return null;
  }
}

export function saveLastPlayed(episodeId: string): void {
  try {
    if (localStorage.getItem(playerKey("last")) !== episodeId) localStorage.setItem(playerKey("last"), episodeId);
  } catch {
    /* ignore */
  }
}

/** Best stars from a finished run. Null if this player has not finished the episode yet. */
export function inferredStars(rec: EpisodeRecord | null): 2 | 3 | null {
  if (!rec || rec.bestStars === 0) return null;
  if (rec.beatHistory || rec.bestStars === 3) return 3;
  if (rec.bestStars === 2) return 2;
  if (hadFinishedRun(rec)) return 2;
  return null;
}

export function foundEndingIdsOf(rec: EpisodeRecord | null): string[] {
  if (!rec) return [];
  const ids = new Set<string>(rec.foundEndingIds ?? []);
  if (rec.lastEndingId) ids.add(rec.lastEndingId);
  // Collapse endings are not collected (see endings-album.ts), including ones saved by earlier builds.
  return [...ids].filter((id) => !id.startsWith("collapse-")).sort();
}

/** A restorable file of one profile's saved progress (see game/backup.ts). */
export function exportPlayerBackup(name: string): Backup | null {
  const player = normalizePlayerName(name);
  return player ? buildBackup(localStorage, player) : null;
}

/** Merges a backup into `target` (created if new). Progress can only go up. Switches nothing. */
export function importPlayerBackup(backup: Backup, target: string): MergeReport | null {
  const player = normalizePlayerName(target);
  if (!player) return null;
  try {
    return mergeBackup(localStorage, player, backup, touchPlayer);
  } catch {
    return null;
  }
}

/** Every ending id on record for an episode, collapses included (foundEndingIdsOf hides those). */
export function rawEndingIdsOf(rec: EpisodeRecord | null): string[] {
  if (!rec) return [];
  return [...new Set([...(rec.foundEndingIds ?? []), ...(rec.lastEndingId ? [rec.lastEndingId] : [])])];
}

/** Another profile's stored badges (read only). */
export function loadBadgesFor(player: string): BadgeState {
  try {
    const key = storageKeyFor(player, "badges");
    const raw = key ? localStorage.getItem(key) : null;
    return parseBadges(raw ? JSON.parse(raw) : {});
  } catch {
    return parseBadges({});
  }
}

export function loadBadges(): BadgeState {
  try {
    const raw = localStorage.getItem(playerKey("badges"));
    return parseBadges(raw ? JSON.parse(raw) : {});
  } catch {
    return parseBadges({});
  }
}

export function saveBadges(state: BadgeState): void {
  try {
    localStorage.setItem(playerKey("badges"), JSON.stringify(state));
  } catch {
    /* ignore */
  }
}

export function loadArtStore(): ArtStore {
  try {
    const raw = localStorage.getItem(playerKey("art"));
    return parseStore(raw ? JSON.parse(raw) : {});
  } catch {
    return parseStore({});
  }
}

export function saveArtStore(store: ArtStore): boolean {
  try {
    localStorage.setItem(playerKey("art"), JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

/** The store as it is stored right now, for cheap change detection by the renderer's cache. */
export function loadImageStore(): ImageStore {
  try {
    const raw = localStorage.getItem(playerKey("artimg"));
    return parseImages(raw ? JSON.parse(raw) : {});
  } catch {
    return parseImages({});
  }
}

export function saveImageStore(store: ImageStore): boolean {
  try {
    localStorage.setItem(playerKey("artimg"), JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

export function imageStoreRaw(): string | null {
  try {
    return localStorage.getItem(playerKey("artimg"));
  } catch {
    return null;
  }
}

export function artStoreRaw(): string | null {
  try {
    return localStorage.getItem(playerKey("art"));
  } catch {
    return null;
  }
}
