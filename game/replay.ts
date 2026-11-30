import type { Episode } from "../schema/episode";
import { choose, currentCard, newGame, type GameState } from "../engine";

/**
 * Rebuild the run from the same seed and replay choices until `targetTurn`,
 * leaving the player on that turn before they pick. Deterministic.
 */
export function replayToTurn(ep: Episode, from: GameState, targetTurn: number): GameState {
  const turn = Math.max(1, Math.min(targetTurn, from.turn));
  let s = newGame(ep, from.seed, {
    difficulty: from.difficulty,
    playerSpecies: from.playerSpecies,
  });
  for (const e of from.log) {
    if (e.kind !== "choice") continue;
    if (e.turn >= turn) break;
    const card = currentCard(ep, s);
    if (!card || s.over) break;
    const idx = card.choices.findIndex((c) => c.id === e.choiceId);
    if (idx < 0) break;
    s = choose(ep, s, idx);
  }
  return { ...s, rewindSnapshot: null };
}
