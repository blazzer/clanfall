import type { Episode } from "../schema/episode";
import type { GameState } from "../engine";
import { advisorWarning } from "./hints";
import { meterLabel } from "./labels";

/**
 * Kid-facing line shown on the extra turn after Easy last chance fires mid-episode.
 * Empty when it has not fired, when the run is already over, or when it fired on
 * the final turn (the ending speaks instead).
 */
export function lastChanceBanner(state: GameState): string {
  if (state.over || state.lastChanceOnFinalTurn) return "";
  if (!state.lastChanceUsed || !state.lastChanceMeters?.length) return "";
  const warning = state.log.find((e) => e.kind === "warning" && e.text.startsWith("Last chance"));
  if (!warning) return "";
  // The warning is logged on the turn the meter almost fell; the extra turn is the next one.
  if (state.turn > warning.turn + 1) return "";
  if (state.turn < warning.turn) return "";
  const names = state.lastChanceMeters.map((k) => meterLabel(k));
  const who =
    names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `Last chance! ${who} almost fell. One more turn to fix it.`;
}

/** Kid-facing line after Easy early grace holds a meter at 1. */
export function earlyGraceBanner(state: GameState): string {
  if (state.over) return "";
  if (!state.earlyGraceMeters?.length) return "";
  const warning = [...state.log].reverse().find((e) => e.kind === "warning" && e.text.startsWith("Too soon to fall"));
  if (!warning) return "";
  if (state.turn > warning.turn + 1) return "";
  const names = state.earlyGraceMeters.map((k) => meterLabel(k));
  const who =
    names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `Too soon to fall. ${who} almost ran out, so it holds at 1. You still have time.`;
}

/** HTML inserted at the top of the play card for last chance, early grace, or a low-meter warning. */
export function playStatusHtml(ep: Episode, state: GameState): string {
  const grace = earlyGraceBanner(state);
  if (grace) return `<div class="advisor-warn early-grace" role="status">${grace}</div>`;
  const last = lastChanceBanner(state);
  if (last) return `<div class="advisor-warn last-chance" role="status">${last}</div>`;
  const warn = advisorWarning(ep, state);
  return warn ? `<div class="advisor-warn" role="status">${warn}</div>` : "";
}
