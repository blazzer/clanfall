import type { Effects, Ending, Meters } from "../schema/episode";

export type Species = "cat" | "dog";

export type Difficulty = "easy" | "normal";

export interface PendingDelayed {
  dueTurn: number;
  text: string;
  effects: Omit<Effects, "delayed">;
}

export interface LogEntry {
  turn: number;
  kind: "choice" | "delayed" | "death" | "turned" | "collapse" | "end";
  text: string;
  cardId?: string;
  choiceId?: string;
}

export interface FallEvent {
  kind: "fallen" | "turned";
  companionId: string;
  turn: number;
  line: string;
}

export interface GameState {
  seed: number;
  rng: number;
  turn: number;
  meters: Meters;
  relations: Record<string, number>;
  trust: Record<string, number>;
  flags: string[];
  usedPoolIds: string[];
  pendingDelayed: PendingDelayed[];
  deadCompanions: string[];
  turnedCompanions: string[];
  fallenMemorials: { id: string; name: string; memorial: string }[];
  events: FallEvent[];
  currentCardId: string | null;
  over: boolean;
  endingId: string | null;
  playerSpecies: Species;
  factionSpecies: Record<string, Species>;
  log: LogEntry[];
  lastAfter: string | null;
  lastDelayedMessages: string[];
  difficulty: Difficulty;
  /** How relations and trust moved on the last turn (for the up/down arrows). Optional for old saves. */
  trend?: { relations: Record<string, number>; trust: Record<string, number> };
  /** Pre-choice snapshot for one-step rewind (easy only). */
  rewindSnapshot: Omit<GameState, "rewindSnapshot"> | null;
}

export interface GameResult {
  ending: Ending;
  score: number;
  meters: Meters;
  log: LogEntry[];
  fallenMemorials: GameState["fallenMemorials"];
}
