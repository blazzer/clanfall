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
  kind: "choice" | "delayed" | "death" | "turned" | "warning" | "attack" | "collapse" | "end";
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

/** A faction became dangerous. Shown once, as a warning only. */
export interface WarningEvent {
  kind: "warning";
  ruleId: string;
  factionId: string;
  turn: number;
  line: string;
}

/** A faction attacked the leader. `outcome` says who fell; "repelled" means the attackers withdrew. */
export interface AttackEvent {
  kind: "attack";
  ruleId: string;
  factionId: string;
  turn: number;
  protectorId?: string;
  /** The protector was alive, loyal and trusted when the attack came. */
  protectorHeld: boolean;
  outcome: "leader" | "both" | "companion" | "repelled";
  line: string;
}

export type GameEvent = FallEvent | WarningEvent | AttackEvent;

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
  events: GameEvent[];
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
  /** Attack rules currently armed: rule id to the turn the warning was shown. Optional for old saves. */
  armed?: Record<string, number>;
  /** Pre-choice snapshot for one-step rewind (easy only). */
  rewindSnapshot: Omit<GameState, "rewindSnapshot"> | null;
  /**
   * Easy mode only: a meter already got one last-chance lift off zero.
   * Optional so older saves still parse.
   */
  lastChanceUsed?: boolean;
  /** Which meters were lifted on the last-chance turn. */
  lastChanceMeters?: Array<"food" | "unity" | "strength" | "honor">;
  /** True when last chance fired on the episode’s final turn (no extra turn left). */
  lastChanceOnFinalTurn?: boolean;
  /** Easy early-grace: meters lifted off zero before collapse is allowed. */
  earlyGraceMeters?: Array<"food" | "unity" | "strength" | "honor">;
}

export interface GameResult {
  ending: Ending;
  score: number;
  meters: Meters;
  log: LogEntry[];
  fallenMemorials: GameState["fallenMemorials"];
}
