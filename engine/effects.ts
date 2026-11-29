import type { Effects, Episode, Meters } from "../schema/episode";
import { scaleEasyMeterDelta } from "./easy";
import type { FallEvent, GameState } from "./types";

export function clampMeters(meters: Meters): Meters {
  return {
    food: clamp(meters.food),
    unity: clamp(meters.unity),
    strength: clamp(meters.strength),
    honor: clamp(meters.honor),
  };
}

function clamp(n: number): number {
  if (n < 0) return 0;
  if (n > 100) return 100;
  return n;
}

export function clampRelation(n: number): number {
  if (n < -100) return -100;
  if (n > 100) return 100;
  return n;
}

export function clampTrust(n: number): number {
  if (n < 0) return 0;
  if (n > 100) return 100;
  return n;
}

export function anyMeterAtZero(meters: Meters): boolean {
  return meters.food <= 0 || meters.unity <= 0 || meters.strength <= 0 || meters.honor <= 0;
}

/** Meters at zero, in food → unity → strength → honor order (SPEC §12.6 ties). */
export function metersAtZero(meters: Meters): Array<keyof Meters> {
  const order: Array<keyof Meters> = ["food", "unity", "strength", "honor"];
  return order.filter((k) => meters[k] <= 0);
}

/** Apply effects without delayed scheduling (used for delayed payloads and onDeath). */
export function applyImmediateEffects(
  state: GameState,
  effects: Omit<Effects, "delayed">,
  ep: Episode,
): GameState {
  let meters = { ...state.meters };
  let relations = { ...state.relations };
  let trust = { ...state.trust };
  let flags = [...state.flags];
  let deadCompanions = [...state.deadCompanions];
  let fallenMemorials = [...state.fallenMemorials];
  const events = [...state.events];
  const log = [...state.log];

  if (effects.meters) {
    const keys = Object.keys(effects.meters).sort() as (keyof Meters)[];
    for (const k of keys) {
      let d = effects.meters[k];
      if (d === undefined) continue;
      if (state.difficulty === "easy") d = scaleEasyMeterDelta(d);
      meters[k] = meters[k] + d;
    }
  }

  if (effects.relations) {
    const keys = Object.keys(effects.relations).sort();
    for (const k of keys) {
      const d = effects.relations[k];
      if (d !== undefined) {
        relations[k] = clampRelation((relations[k] ?? 0) + d);
      }
    }
  }

  if (effects.trust) {
    const keys = Object.keys(effects.trust).sort();
    for (const k of keys) {
      const d = effects.trust[k];
      if (d !== undefined) {
        trust[k] = clampTrust((trust[k] ?? 60) + d);
      }
    }
  }

  if (effects.setFlags) {
    for (const f of effects.setFlags) {
      if (!flags.includes(f)) flags.push(f);
    }
    flags = [...flags].sort();
  }

  if (effects.clearFlags) {
    flags = flags.filter((f) => !effects.clearFlags!.includes(f)).sort();
  }

  if (effects.kill && ep.companions) {
    for (const id of effects.kill) {
      if (deadCompanions.includes(id)) continue;
      const companion = ep.companions.find((c) => c.id === id);
      if (!companion) continue;
      deadCompanions = [...deadCompanions, id].sort();
      fallenMemorials = [
        ...fallenMemorials,
        { id: companion.id, name: companion.name, memorial: companion.memorial },
      ];
      const fallEvent: FallEvent = {
        kind: "fallen",
        companionId: companion.id,
        turn: state.turn,
        line: companion.memorial,
      };
      events.push(fallEvent);
      log.push({
        turn: state.turn,
        kind: "death",
        text: `${companion.name} has fallen.`,
      });
      // Apply onDeath after marking dead (avoid re-entry via kill)
      const death = applyImmediateEffects(
        {
          ...state,
          meters,
          relations,
          trust,
          flags,
          deadCompanions,
          fallenMemorials,
          events,
          log,
        },
        companion.onDeath,
        ep,
      );
      meters = death.meters;
      relations = death.relations;
      trust = death.trust;
      flags = death.flags;
      deadCompanions = death.deadCompanions;
      fallenMemorials = death.fallenMemorials;
      events.push(
        ...death.events.filter(
          (e) => !events.some((x) => "companionId" in x && "companionId" in e && x.companionId === e.companionId && x.kind === e.kind),
        ),
      );
      // log already includes death entry; merge any nested (shouldn't nest further)
    }
  }

  return {
    ...state,
    meters: clampMeters(meters),
    relations,
    trust,
    flags,
    deadCompanions,
    fallenMemorials,
    events,
    log,
  };
}

export function applyChoiceEffects(
  state: GameState,
  effects: Effects,
  ep: Episode,
): GameState {
  const { delayed, ...rest } = effects;
  const next = applyImmediateEffects(state, rest, ep);
  const pendingDelayed = [...next.pendingDelayed];
  if (delayed) {
    pendingDelayed.push({
      dueTurn: state.turn + delayed.inTurns,
      text: delayed.text,
      effects: delayed.effects,
    });
  }
  return { ...next, pendingDelayed };
}

export function landDueDelayed(state: GameState, ep: Episode): GameState {
  const due = state.pendingDelayed.filter((d) => d.dueTurn === state.turn);
  const remaining = state.pendingDelayed.filter((d) => d.dueTurn !== state.turn);
  if (due.length === 0) {
    return { ...state, pendingDelayed: remaining, lastDelayedMessages: [] };
  }

  // Stable order: sort by text then dueTurn (already same turn)
  const sorted = [...due].sort((a, b) => (a.text < b.text ? -1 : a.text > b.text ? 1 : 0));
  let next: GameState = {
    ...state,
    pendingDelayed: remaining,
    lastDelayedMessages: sorted.map((d) => d.text),
  };
  for (const d of sorted) {
    next = applyImmediateEffects(next, d.effects, ep);
    next = {
      ...next,
      log: [
        ...next.log,
        { turn: state.turn, kind: "delayed", text: d.text },
      ],
      lastDelayedMessages: sorted.map((x) => x.text),
    };
  }
  return next;
}
