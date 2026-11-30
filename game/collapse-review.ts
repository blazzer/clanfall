import type { Card, Episode, MeterKey } from "../schema/episode";
import type { GameState } from "../engine";
import { applyEasyStartMeters, scaleEasyMeterDelta } from "../engine/easy";
import { meterLabel } from "./labels";
import { METER_DANGER } from "./hints";

export type DrainEvent = {
  turn: number;
  label: string;
  delta: number;
  kind: "choice" | "delayed";
};

function findCard(ep: Episode, id: string | undefined): Card | undefined {
  if (!id) return undefined;
  return ep.beats.find((b) => b.id === id) ?? ep.pool.find((p) => p.id === id);
}

function scaledDelta(raw: number, difficulty: GameState["difficulty"]): number {
  return difficulty === "easy" ? scaleEasyMeterDelta(raw) : raw;
}

/** Choices and delayed effects that lowered the collapse meter, oldest first. */
export function drainLog(ep: Episode, state: GameState, meter: MeterKey): DrainEvent[] {
  const out: DrainEvent[] = [];
  for (const e of state.log) {
    if (e.kind === "choice") {
      const card = findCard(ep, e.cardId);
      const ch = card?.choices.find((c) => c.id === e.choiceId);
      const raw = ch?.effects.meters?.[meter];
      if (raw !== undefined && raw < 0) {
        out.push({
          turn: e.turn,
          label: e.text,
          delta: scaledDelta(raw, state.difficulty),
          kind: "choice",
        });
      }
      const delayed = ch?.effects.delayed;
      const dRaw = delayed?.effects.meters?.[meter];
      if (delayed && dRaw !== undefined && dRaw < 0) {
        out.push({
          turn: e.turn + delayed.inTurns,
          label: delayed.text,
          delta: scaledDelta(dRaw, state.difficulty),
          kind: "delayed",
        });
      }
    }
  }
  return out;
}

export type RecoveryPoint = {
  /** Turn to restore, before the damaging choice. */
  turn: number;
  reason: "drop" | "warning";
};

function startingValue(ep: Episode, state: GameState, meter: MeterKey): number {
  const start =
    state.difficulty === "easy" ? applyEasyStartMeters({ ...ep.startMeters }) : ep.startMeters;
  return start[meter];
}

function lastChoiceTurn(state: GameState): number | null {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i]!;
    if (e.kind === "choice") return e.turn;
  }
  return null;
}

/**
 * Turn to rewind to: the biggest single drain of the collapsed meter, or
 * the turn that first dropped it into the low-meter warning zone, when that
 * is earlier than the last (often hopeless) turn.
 */
export function suggestRecovery(ep: Episode, state: GameState, meter: MeterKey): RecoveryPoint | null {
  const events = drainLog(ep, state, meter);
  if (!events.length) return null;
  const last = lastChoiceTurn(state);

  let biggest: { turn: number; delta: number } | null = null;
  for (const e of events) {
    if (e.kind !== "choice") continue;
    if (!biggest || e.delta < biggest.delta) biggest = { turn: e.turn, delta: e.delta };
  }

  let value = startingValue(ep, state, meter);
  let firstWarning: number | null = null;
  const ordered = [...events].sort((a, b) => a.turn - b.turn || (a.kind === "choice" ? -1 : 1));
  for (const e of ordered) {
    value += e.delta;
    if (firstWarning == null && value <= METER_DANGER) {
      firstWarning = e.turn;
    }
  }

  if (biggest && last != null && biggest.turn < last) return { turn: biggest.turn, reason: "drop" };
  if (firstWarning != null && last != null && firstWarning < last) {
    return { turn: firstWarning, reason: "warning" };
  }
  if (biggest) return { turn: biggest.turn, reason: "drop" };
  if (firstWarning != null) return { turn: firstWarning, reason: "warning" };
  return null;
}

export function collapseSuggestion(meter: MeterKey, hintsWereOn = false): string {
  const name = meterLabel(meter);
  const base = `Next time, look for choices that protect ${name}.`;
  if (hintsWereOn) return base;
  return `${base} Hints will say which way a meter moves if you turn them on.`;
}

export function collapseReviewHtml(
  ep: Episode,
  state: GameState,
  meter: MeterKey,
  opts?: { hintsWereOn?: boolean },
): string {
  const name = meterLabel(meter);
  const events = drainLog(ep, state, meter);
  const rows = events.length
    ? `<ol class="drain-list">${events
        .map(
          (e) =>
            `<li><span class="st-turn">Turn ${e.turn}</span> ${e.kind === "delayed" ? "Later: " : "You chose: "}<strong>${e.label}</strong> <span class="mm down">${name} ${e.delta}</span></li>`,
        )
        .join("")}</ol>`
    : `<p>A meter hit zero this turn, but earlier choices may have worn it down.</p>`;
  return `<section class="collapse-review">
    <h3>What drained ${name}</h3>
    ${rows}
    <p class="collapse-tip">${collapseSuggestion(meter, opts?.hintsWereOn)}</p>
  </section>`;
}
