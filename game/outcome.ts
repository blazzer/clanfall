import type { GameState } from "../engine";
import type { Choice, Episode, MeterKey } from "../schema/episode";
import { meterLabel } from "./labels";
import { SMALL_SHIFT } from "./hints";

export type OutcomeChip = { text: string; dir: "up" | "down" };

export type Outcome = {
  /** What the player just chose (its label, as shown on the button). */
  chosen: string;
  /** The in-story line shown after the choice, if the choice has one. */
  after: string | null;
  /** What actually moved, as the game applied it. Direction and rough size only, never exact numbers. */
  chips: OutcomeChip[];
};

const METERS: MeterKey[] = ["food", "unity", "strength", "honor"];

const size = (d: number) => (Math.abs(d) > SMALL_SHIFT ? "a lot" : "a little");
const arrow = (d: number) => (d > 0 ? "▲" : "▼");

/**
 * Explains a finished turn by comparing the state before and after it. It reads the real result (including
 * delayed payoffs and attacks that landed), so it cannot disagree with what the game did. Shown only after the choice.
 */
export function outcomeOf(ep: Episode, prev: GameState, next: GameState, chosen: Choice): Outcome {
  const chips: OutcomeChip[] = [];
  for (const k of METERS) {
    const d = next.meters[k] - prev.meters[k];
    if (d) chips.push({ dir: d > 0 ? "up" : "down", text: `${meterLabel(k)} ${arrow(d)} ${size(d)}` });
  }
  const ids = (a: Record<string, number>, b: Record<string, number>) => [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
  for (const id of ids(prev.trust, next.trust)) {
    const d = (next.trust[id] ?? 0) - (prev.trust[id] ?? 0);
    if (!d) continue;
    const name = ep.companions?.find((c) => c.id === id)?.name ?? id;
    chips.push({ dir: d > 0 ? "up" : "down", text: `${name} trusts you ${d > 0 ? "more" : "less"}` });
  }
  for (const id of ids(prev.relations, next.relations)) {
    const d = (next.relations[id] ?? 0) - (prev.relations[id] ?? 0);
    if (!d) continue;
    const name = ep.factions.find((f) => f.id === id)?.name ?? id;
    chips.push({ dir: d > 0 ? "up" : "down", text: `${name} ${d > 0 ? "warmer" : "colder"} toward you` });
  }
  return { chosen: chosen.label, after: next.lastAfter ?? chosen.after ?? null, chips };
}

export function outcomeHtml(o: Outcome): string {
  const chips = o.chips.length
    ? o.chips.map((c) => `<span class="hint-chip out-${c.dir}">${c.text}</span>`).join("")
    : `<span class="hint-chip">Nothing important changed</span>`;
  return `<div class="outcome" aria-live="polite">
    <div class="outcome-head">You chose: <strong>${o.chosen}</strong></div>
    ${o.after ? `<div class="outcome-after">${o.after}</div>` : ""}
    <div class="outcome-chips"><span class="outcome-label">What changed:</span>${chips}</div>
  </div>`;
}
