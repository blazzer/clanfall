import type { GameState } from "../engine";

/** How many decisions the player has already made. */
export function choicesMade(state: Pick<GameState, "log">): number {
  return state.log.filter((e) => e.kind === "choice").length;
}

/**
 * Kid-facing turn number: one step per choice, including the card now on
 * screen. Engine turn can skip ahead when a beat is not scheduled and no
 * pool card is eligible; the visible counter must not jump as if a turn
 * was missed.
 */
export function displayTurn(state: Pick<GameState, "log" | "over">): number {
  const n = choicesMade(state);
  return state.over ? Math.max(n, 1) : n + 1;
}

export function playTurnLabel(state: Pick<GameState, "log" | "over">, episodeTurns: number): string {
  return `Turn ${displayTurn(state)}/${episodeTurns}`;
}

export function continueTurnLabel(state: Pick<GameState, "log" | "over">, episodeTurns: number): string {
  return `Continue (turn ${displayTurn(state)} of ${episodeTurns})`;
}
