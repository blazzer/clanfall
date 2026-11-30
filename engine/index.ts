import type { AttackRule, Card, Episode, Ending, PoolCard } from "../schema/episode";
import { conditionContext, evalCondition } from "./conditions";
import {
  anyMeterAtZero,
  applyChoiceEffects,
  applyImmediateEffects,
  clampMeters,
  landDueDelayed,
  metersAtZero,
} from "./effects";
import { nextInt, mulberry32 } from "./prng";
import { applyEasyStartMeters } from "./easy";
import type { Difficulty, GameResult, GameState, Species } from "./types";

export {
  EASY_NEGATIVE_METER_SCALE,
  EASY_START_METER_BONUS,
} from "./easy";
export type {
  AttackEvent,
  Difficulty,
  FallEvent,
  GameEvent,
  GameResult,
  GameState,
  LogEntry,
  Species,
  WarningEvent,
} from "./types";
export { conditionContext, evalCondition } from "./conditions";
export type { ConditionContext } from "./conditions";
export { mulberry32 } from "./prng";

function assignSpecies(
  ep: Episode,
  seed: number,
  playerSpecies?: Species,
): { playerSpecies: Species; factionSpecies: Record<string, Species>; rng: number } {
  let rng = seed >>> 0;
  let player: Species;
  if (playerSpecies) {
    player = playerSpecies;
  } else {
    const r = nextInt(rng, 2);
    rng = r.next;
    player = r.value === 0 ? "cat" : "dog";
  }
  const factionSpecies: Record<string, Species> = { player };
  const others = ep.factions
    .map((f) => f.id)
    .filter((id) => id !== "player")
    .sort();
  for (const id of others) {
    const r = nextInt(rng, 2);
    rng = r.next;
    factionSpecies[id] = r.value === 0 ? "cat" : "dog";
  }
  return { playerSpecies: player, factionSpecies, rng };
}

function findCard(ep: Episode, id: string): Card | undefined {
  return ep.beats.find((b) => b.id === id) ?? ep.pool.find((p) => p.id === id);
}

function cardAllowsTurnedSpeaker(card: Card | PoolCard, companionId: string): boolean {
  const conditions = "conditions" in card ? card.conditions : undefined;
  if (!conditions || conditions.length === 0) return false;
  return conditions.some((c) => "turned" in c && c.turned === companionId);
}

function isCompanionSpeakerBlocked(ep: Episode, state: GameState, card: Card | PoolCard): boolean {
  if (!card.speakerCompanion) return false;
  const id = card.speakerCompanion;
  if (state.deadCompanions.includes(id)) return true;
  if (state.turnedCompanions.includes(id) && !cardAllowsTurnedSpeaker(card, id)) return true;
  return false;
}

function initialTrust(ep: Episode): Record<string, number> {
  if (!ep.companions) return {};
  const trust: Record<string, number> = {};
  const sorted = [...ep.companions].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const c of sorted) {
    trust[c.id] = c.trust ?? 60;
  }
  return trust;
}

function resolveCompanionBetrayals(ep: Episode, state: GameState): GameState {
  if (!ep.companions) return state;
  let next = state;
  const ctx = () => conditionContext(next);
  const sorted = [...ep.companions].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  for (const c of sorted) {
    if (!c.canTurn || !c.turnsWhen) continue;
    if (next.deadCompanions.includes(c.id)) continue;
    if (next.turnedCompanions.includes(c.id)) continue;
    if (!evalCondition(c.turnsWhen, ctx())) continue;

    const turnedCompanions = [...next.turnedCompanions, c.id].sort();
    const events = [
      ...next.events,
      {
        kind: "turned" as const,
        companionId: c.id,
        turn: next.turn,
        line: c.turnLine ?? `${c.name} has turned against you.`,
      },
    ];
    const log = [
      ...next.log,
      { turn: next.turn, kind: "turned" as const, text: `${c.name} turned against you.` },
    ];
    next = { ...next, turnedCompanions, events, log };
    if (c.onTurn) {
      next = applyImmediateEffects(next, c.onTurn, ep);
    }
  }
  return next;
}


/** The protector stands between the leader and this faction only while alive, loyal and trusted. */
export function protectorHolds(state: GameState, rule: AttackRule): boolean {
  const id = rule.protector;
  if (!id) return false;
  return (
    !state.deadCompanions.includes(id) &&
    !state.turnedCompanions.includes(id) &&
    (state.trust[id] ?? 60) >= rule.minTrust
  );
}

/** A roll that depends only on the seed, the turn and the rule, so attack odds never change which cards come up. */
function attackRoll(state: GameState, rule: AttackRule, which: 1 | 2): number {
  let h = 2166136261;
  for (const ch of `${rule.id}:${which}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const seed = (state.seed ^ Math.imul(state.turn + 1, 0x9e3779b1) ^ h) >>> 0;
  return mulberry32(seed).value;
}

function attackChance(rule: AttackRule, relation: number, held: boolean): number {
  const hostile = rule.hostileAt !== undefined && relation <= rule.hostileAt;
  if (hostile) return (held ? rule.pHostileProtected : rule.pHostileUnprotected) ?? 0;
  return held ? rule.pProtected : rule.pUnprotected;
}

/**
 * Faction attacks (opt-in per episode). Runs once per resolved choice, after betrayals.
 * 1. A faction at or below `strainedAt` is armed: a warning is shown once and nothing else happens.
 * 2. Once `grace` turns have passed (and `fromTurn` has come, and `unless` does not hold), each turn it rolls to attack. Odds are lower if the protector holds, higher if hostile.
 * 3. Unprotected: the leader falls. Protected: a second roll gives both fall / only the protector falls / the attack fails.
 * A faction that warms back above `strainedAt` is disarmed, and warns again if it ever turns cold again.
 */
function resolveAttacks(ep: Episode, state: GameState): GameState {
  if (!ep.attacks || ep.attacks.length === 0) return state;
  let next = state;
  const armed = { ...(state.armed ?? {}) };
  for (const rule of ep.attacks) {
    const relation = next.relations[rule.faction] ?? 0;
    if (relation > rule.strainedAt) {
      delete armed[rule.id];
      continue;
    }
    if (armed[rule.id] === undefined) {
      armed[rule.id] = next.turn;
      next = {
        ...next,
        events: [...next.events, { kind: "warning", ruleId: rule.id, factionId: rule.faction, turn: next.turn, line: rule.text.warning }],
        log: [...next.log, { turn: next.turn, kind: "warning", text: rule.text.warning }],
      };
      continue;
    }
    if (next.turn - armed[rule.id]! < rule.grace) continue;
    if (rule.fromTurn !== undefined && next.turn < rule.fromTurn) continue;
    if (rule.unless && evalCondition(rule.unless, conditionContext(next))) continue;

    const held = protectorHolds(next, rule);
    if (attackRoll(next, rule, 1) >= attackChance(rule, relation, held)) continue;

    let outcome: "leader" | "both" | "companion" | "repelled" = "leader";
    if (held) {
      const second = attackRoll(next, rule, 2);
      if (second < rule.split.both) outcome = "both";
      else if (second < rule.split.both + rule.split.companion) outcome = "companion";
      else outcome = "repelled";
    }
    const line =
      outcome === "both" ? (rule.text.both ?? rule.text.leader) : outcome === "companion" ? (rule.text.companion ?? rule.text.repelled) : outcome === "leader" ? rule.text.leader : rule.text.repelled;
    const protectorFalls = held && (outcome === "both" || outcome === "companion");
    if (protectorFalls) {
      // The attack screen shows this death, so drop the separate "fallen" notice the kill would add.
      const before = next.events.length;
      next = applyImmediateEffects(next, { kill: [rule.protector!] }, ep);
      next = { ...next, events: next.events.slice(0, before) };
    }
    next = {
      ...next,
      events: [
        ...next.events,
        { kind: "attack", ruleId: rule.id, factionId: rule.faction, turn: next.turn, protectorId: rule.protector, protectorHeld: held, outcome, line },
      ],
      log: [...next.log, { turn: next.turn, kind: "attack", text: line }],
    };
    delete armed[rule.id];
    if (outcome === "leader" || outcome === "both") {
      const ending = ep.endings.find((e) => e.id === rule.leaderEnding) ?? ep.endings[ep.endings.length - 1]!;
      return {
        ...next,
        armed,
        over: true,
        endingId: ending.id,
        currentCardId: null,
        log: [...next.log, { turn: next.turn, kind: "end", text: ending.title }],
      };
    }
  }
  return { ...next, armed };
}

function pickPoolCard(ep: Episode, state: GameState): { card: Card | null; rng: number } {
  const eligible = ep.pool.filter((p) => {
    const once = p.once !== false;
    if (once && state.usedPoolIds.includes(p.id)) return false;
    if (isCompanionSpeakerBlocked(ep, state, p)) return false;
    if (p.conditions && p.conditions.length > 0) {
      return p.conditions.every((c) => evalCondition(c, conditionContext(state)));
    }
    return true;
  });

  if (eligible.length === 0) return { card: null, rng: state.rng };

  const sorted = [...eligible].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const total = sorted.reduce((s, c) => s + c.weight, 0);
  const r = mulberry32(state.rng);
  let pick = r.value * total;
  for (const card of sorted) {
    pick -= card.weight;
    if (pick < 0) return { card, rng: r.next };
  }
  return { card: sorted[sorted.length - 1]!, rng: r.next };
}

/** Find the next playable card starting at `fromTurn`. May skip empty turns. */
function selectNextCard(
  ep: Episode,
  state: GameState,
  fromTurn: number,
): { cardId: string | null; turn: number; rng: number; usedPoolIds: string[] } {
  let rng = state.rng;
  let usedPoolIds = state.usedPoolIds;
  let turn = fromTurn;

  while (turn <= ep.turns) {
    const forTurn = ep.beats.filter((b) => b.turn === turn);
    if (forTurn.length > 0) {
      const beat = forTurn.find(
        (b) =>
          !isCompanionSpeakerBlocked(ep, state, b) &&
          (b.conditions ?? []).every((c) => evalCondition(c, conditionContext(state))),
      );
      if (beat) {
        return { cardId: beat.id, turn, rng, usedPoolIds };
      }
      turn += 1;
      continue;
    }

    const picked = pickPoolCard(ep, { ...state, rng, usedPoolIds });
    rng = picked.rng;
    if (picked.card) {
      const once = (ep.pool.find((p) => p.id === picked.card!.id)?.once ?? true) !== false;
      if (once) {
        usedPoolIds = [...usedPoolIds, picked.card.id].sort();
      }
      return { cardId: picked.card.id, turn, rng, usedPoolIds };
    }
    turn += 1;
  }

  return { cardId: null, turn: ep.turns, rng, usedPoolIds };
}

function endingMatches(ep: Episode, state: GameState, ending: Ending): boolean {
  if (!ending.conditions || ending.conditions.length === 0) return true;
  return ending.conditions.every((c) => evalCondition(c, conditionContext(state)));
}

function isCollapseEnding(ending: Ending): boolean {
  return Boolean(ending.collapseMeter || ending.collapse);
}

function resolveEnding(ep: Episode, state: GameState, preferCollapse: boolean): Ending {
  if (preferCollapse) {
    const zeros = metersAtZero(state.meters);
    for (const meter of zeros) {
      const byMeter = ep.endings.find((e) => e.collapseMeter === meter);
      if (byMeter) return byMeter;
    }
    for (const ending of ep.endings) {
      if (isCollapseEnding(ending) && endingMatches(ep, state, ending)) return ending;
    }
    const anyCollapse = ep.endings.find(isCollapseEnding);
    if (anyCollapse) return anyCollapse;
  }
  // Endings that only an attack can produce are never picked by ordinary resolution.
  const attackOnly = new Set((ep.attacks ?? []).map((a) => a.leaderEnding));
  for (let i = 0; i < ep.endings.length; i++) {
    const ending = ep.endings[i]!;
    if (isCollapseEnding(ending) || attackOnly.has(ending.id)) continue;
    const isLast = i === ep.endings.length - 1;
    if (isLast) return ending;
    if (endingMatches(ep, state, ending)) return ending;
  }
  return ep.endings[ep.endings.length - 1]!;
}

function finish(ep: Episode, state: GameState, reason: "collapse" | "end"): GameState {
  const ending = resolveEnding(ep, state, reason === "collapse");
  return {
    ...state,
    over: true,
    endingId: ending.id,
    currentCardId: null,
    log: [
      ...state.log,
      {
        turn: state.turn,
        kind: reason === "collapse" ? "collapse" : "end",
        text: ending.title,
      },
    ],
  };
}

/** First turn on which a collapse is allowed on Easy (tutorial waits one turn longer). */
export function earlyGraceLimit(ep: Episode): number {
  return ep.tutorial ? 5 : 4;
}

function applyEarlyGrace(ep: Episode, state: GameState): GameState {
  if (state.difficulty !== "easy") return state;
  if (state.turn >= earlyGraceLimit(ep) || state.turn >= ep.turns) return state;
  const zeros = metersAtZero(state.meters);
  if (zeros.length === 0) return state;
  const meters = { ...state.meters };
  for (const k of zeros) meters[k] = 1;
  return {
    ...state,
    meters,
    earlyGraceMeters: zeros,
    log: [
      ...state.log,
      {
        turn: state.turn,
        kind: "warning",
        text: "Too soon to fall: a meter was about to run out. It holds at 1.",
      },
    ],
  };
}

function applyLastChance(state: GameState, episodeTurns: number): GameState {
  if (state.difficulty !== "easy" || state.lastChanceUsed) return state;
  const zeros = metersAtZero(state.meters);
  if (zeros.length === 0) return state;
  const meters = { ...state.meters };
  for (const k of zeros) meters[k] = 1;
  const onFinalTurn = state.turn >= episodeTurns;
  return {
    ...state,
    meters,
    lastChanceUsed: true,
    lastChanceMeters: zeros,
    lastChanceOnFinalTurn: onFinalTurn,
    log: [
      ...state.log,
      {
        turn: state.turn,
        kind: "warning",
        text: onFinalTurn
          ? "Last chance: a meter was about to run out. You held on by a whisker."
          : "Last chance: a meter was about to run out. You have one more turn.",
      },
    ],
  };
}

function landSkippedTurns(
  ep: Episode,
  state: GameState,
  fromTurnExclusive: number,
  toTurnInclusive: number,
): GameState {
  let next = state;
  for (let t = fromTurnExclusive + 1; t <= toTurnInclusive; t++) {
    next = landDueDelayed({ ...next, turn: t }, ep);
    next = { ...next, meters: clampMeters(next.meters), turn: t };
    next = applyEarlyGrace(ep, next);
    next = applyLastChance(next, ep.turns);
    if (anyMeterAtZero(next.meters)) {
      return finish(ep, next, "collapse");
    }
  }
  return next;
}

function snapshotForRewind(s: GameState): Omit<GameState, "rewindSnapshot"> {
  const { rewindSnapshot: _omit, ...rest } = s;
  return structuredClone(rest);
}

function attachRewindSnapshot(
  s: GameState,
  preChoice: Omit<GameState, "rewindSnapshot"> | null,
): GameState {
  if (s.difficulty === "easy") return { ...s, rewindSnapshot: preChoice };
  // Normal play has no mid-game rewind, but a collapse keeps the pre-choice
  // snapshot so the loss screen can offer "retry this turn".
  if (s.over && preChoice && s.log.some((e) => e.kind === "collapse")) {
    return { ...s, rewindSnapshot: preChoice };
  }
  return { ...s, rewindSnapshot: null };
}

function diffTrend(
  before: GameState,
  after: GameState,
): { relations: Record<string, number>; trust: Record<string, number> } {
  const d = (a: Record<string, number>, b: Record<string, number>) => {
    const out: Record<string, number> = {};
    for (const k of Object.keys(b).sort()) {
      const v = (b[k] ?? 0) - (a[k] ?? 0);
      if (v !== 0) out[k] = v;
    }
    return out;
  };
  return { relations: d(before.relations, after.relations), trust: d(before.trust, after.trust) };
}

export function rewind(_ep: Episode, s: GameState): GameState {
  if (!s.rewindSnapshot) return s;
  return { ...s.rewindSnapshot, rewindSnapshot: null };
}

export function newGame(
  ep: Episode,
  seed: number,
  opts?: { playerSpecies?: Species; difficulty?: Difficulty },
): GameState {
  const difficulty = opts?.difficulty ?? "normal";
  // Player clan is always cats (SPEC §12.1); other factions stay seeded.
  const { playerSpecies, factionSpecies, rng } = assignSpecies(
    ep,
    seed,
    opts?.playerSpecies ?? "cat",
  );

  const relations: Record<string, number> = {};
  for (const id of ep.factions.map((f) => f.id).sort()) {
    if (id === "player") continue;
    const f = ep.factions.find((x) => x.id === id)!;
    relations[id] = f.startRelation ?? 0;
  }

  const startMeters =
    difficulty === "easy"
      ? applyEasyStartMeters({ ...ep.startMeters })
      : clampMeters({ ...ep.startMeters });

  const base: GameState = {
    seed,
    rng,
    turn: 1,
    meters: startMeters,
    relations,
    trust: initialTrust(ep),
    flags: [],
    usedPoolIds: [],
    pendingDelayed: [],
    deadCompanions: [],
    turnedCompanions: [],
    fallenMemorials: [],
    events: [],
    currentCardId: null,
    over: false,
    endingId: null,
    playerSpecies,
    factionSpecies,
    log: [],
    lastAfter: null,
    lastDelayedMessages: [],
    difficulty,
    rewindSnapshot: null,
    lastChanceUsed: false,
    lastChanceOnFinalTurn: false,
  };

  const sel = selectNextCard(ep, base, 1);
  if (!sel.cardId) {
    return finish(ep, { ...base, rng: sel.rng, turn: ep.turns }, "end");
  }

  let state: GameState = {
    ...base,
    rng: sel.rng,
    usedPoolIds: sel.usedPoolIds,
    turn: sel.turn,
    currentCardId: sel.cardId,
  };
  if (sel.turn > 1) {
    state = landSkippedTurns(ep, state, 0, sel.turn);
    if (state.over) return state;
  }
  return state;
}

export function currentCard(ep: Episode, s: GameState): Card | null {
  if (s.over || !s.currentCardId) return null;
  return findCard(ep, s.currentCardId) ?? null;
}

export function isOver(s: GameState): boolean {
  return s.over;
}

export function result(ep: Episode, s: GameState): GameResult {
  if (!s.over || !s.endingId) {
    throw new Error("result() called before game is over");
  }
  const ending = ep.endings.find((e) => e.id === s.endingId)!;
  const score =
    s.meters.food + s.meters.unity + s.meters.strength + s.meters.honor + ending.bonus;
  return {
    ending,
    score,
    meters: { ...s.meters },
    log: [...s.log],
    fallenMemorials: [...s.fallenMemorials],
  };
}

/**
 * Turn resolution order (SPEC §4):
 * apply choice effects → clamp → land delayed due this turn → clamp →
 * collapse check → advance turn → select next card
 */
export function choose(ep: Episode, s: GameState, choiceIndex: number): GameState {
  if (s.over) return s;
  const card = currentCard(ep, s);
  if (!card) return finish(ep, s, "end");

  const choice = card.choices[choiceIndex];
  if (!choice) throw new Error(`Invalid choice index ${choiceIndex}`);

  const preChoiceSnapshot = snapshotForRewind(s);

  let next = applyChoiceEffects({ ...s, events: [] }, choice.effects, ep);
  next = {
    ...next,
    lastAfter: choice.after ?? null,
    log: [
      ...next.log,
      {
        turn: s.turn,
        kind: "choice",
        text: choice.label,
        cardId: card.id,
        choiceId: choice.id,
      },
    ],
  };

  next = landDueDelayed({ ...next, turn: s.turn }, ep);
  next = { ...next, meters: clampMeters(next.meters) };
  next = resolveCompanionBetrayals(ep, next);
  next = { ...next, trend: diffTrend(s, next) };
  next = applyEarlyGrace(ep, next);
  next = applyLastChance(next, ep.turns);

  if (anyMeterAtZero(next.meters)) {
    return attachRewindSnapshot(finish(ep, next, "collapse"), preChoiceSnapshot);
  }

  next = resolveAttacks(ep, next);
  if (next.over) {
    return attachRewindSnapshot({ ...next, trend: diffTrend(s, next) }, preChoiceSnapshot);
  }

  const nextTurn = s.turn + 1;
  if (nextTurn > ep.turns) {
    return attachRewindSnapshot(finish(ep, { ...next, turn: s.turn }, "end"), preChoiceSnapshot);
  }

  const sel = selectNextCard(ep, { ...next, turn: nextTurn }, nextTurn);
  if (!sel.cardId) {
    return attachRewindSnapshot(
      finish(ep, { ...next, rng: sel.rng, usedPoolIds: sel.usedPoolIds, turn: s.turn }, "end"),
      preChoiceSnapshot,
    );
  }

  let advanced: GameState = {
    ...next,
    rng: sel.rng,
    usedPoolIds: sel.usedPoolIds,
    turn: sel.turn,
    currentCardId: sel.cardId,
  };

  if (sel.turn > s.turn) {
    advanced = landSkippedTurns(ep, advanced, s.turn, sel.turn);
    if (advanced.over) {
      return attachRewindSnapshot(advanced, preChoiceSnapshot);
    }
  }

  return attachRewindSnapshot(advanced, preChoiceSnapshot);
}
