import type { GameState } from "../engine";

/** Buttons under a loss. Mid-game rewind is Easy-only, matching the difficulty description. */
export function endingRecoveryHtml(opts: {
  difficulty: GameState["difficulty"];
  collapsed: boolean;
  lost: boolean;
  dropTurn?: number;
  lastTurn?: number;
}): string {
  const parts: string[] = [];
  if (opts.difficulty === "easy" && opts.collapsed) {
    if (opts.dropTurn) {
      parts.push(
        `<button data-retry-drop="${opts.dropTurn}">Go back to before the big drop (turn ${opts.dropTurn})</button>`,
      );
    }
    if (opts.lastTurn && opts.lastTurn !== opts.dropTurn) {
      parts.push(
        `<button class="secondary" data-retry-turn="1">Retry turn ${opts.lastTurn}</button>`,
      );
    }
  }
  if (opts.collapsed) {
    parts.push(`<button class="secondary" data-retry-hints="1">Try again with hints</button>`);
  }
  if (opts.difficulty !== "easy" && opts.lost) {
    parts.push(`<button class="secondary" data-try-easy="1">Try this on Easy</button>`);
  }
  return parts.join("");
}
