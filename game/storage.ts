import type { GameState } from "../engine";

const PREFIX = "clanfall:v2:";
const PLAYERS_KEY = PREFIX + "players";
const SESSION_KEY = PREFIX + "session";

export type EpisodeRecord = {
  bestScore: number;
  beatHistory: boolean;
  lastEndingId?: string;
  collapsed?: boolean;
};

export type PlayerPrefs = {
  difficulty: "easy" | "normal";
  hints: boolean;
};

export type SessionSnapshot = {
  player: string | null;
  screen?: unknown;
};

const DEFAULT_PREFS: PlayerPrefs = { difficulty: "normal", hints: true };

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
    return raw ? (JSON.parse(raw) as EpisodeRecord) : null;
  } catch {
    return null;
  }
}

export function saveBest(episodeId: string, record: EpisodeRecord): void {
  try {
    const prev = loadBest(episodeId);
    // Full-length runs only update bestScore / beatHistory (SPEC §12.6).
    if (record.collapsed) {
      localStorage.setItem(
        playerKey("best:" + episodeId),
        JSON.stringify({
          ...(prev ?? { bestScore: record.bestScore, beatHistory: false }),
          lastEndingId: record.lastEndingId,
          collapsed: true,
          bestScore: prev?.bestScore ?? record.bestScore,
          beatHistory: Boolean(prev?.beatHistory),
        }),
      );
      return;
    }
    const bestScore = Math.max(prev?.bestScore ?? -Infinity, record.bestScore);
    const beatHistory = Boolean(prev?.beatHistory || record.beatHistory);
    localStorage.setItem(
      playerKey("best:" + episodeId),
      JSON.stringify({
        ...record,
        bestScore,
        beatHistory,
        collapsed: undefined,
      }),
    );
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

export function loadPrefs(): PlayerPrefs {
  try {
    const raw = localStorage.getItem(playerKey("prefs"));
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw) as Partial<PlayerPrefs>;
    return {
      difficulty: parsed.difficulty === "easy" ? "easy" : "normal",
      hints: parsed.hints !== false,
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
