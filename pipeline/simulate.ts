import { choiceOrder } from "../engine/choice-order";
import {
  choose,
  currentCard,
  isOver,
  mulberry32,
  newGame,
  result,
  type GameState,
} from "../engine";
import type { Episode, SimStats } from "../schema/episode";

export type Policy = "random" | "history" | "fixed" | "keeper" | "first" | "firstShown";

export interface SimRun {
  seed: number;
  survived: boolean;
  score: number;
  turnsPlayed: number;
  endingId: string;
  deadCompanions: string[];
  turnedCompanions: string[];
  beatChoices: Record<string, string>;
  leaderFell: boolean;
  warned: boolean;
  /** Turn (cards played) when a meter collapse ended the run, if it did. */
  collapseTurn?: number;
  /** Had a low-meter warning card or an attack warning been shown before the run ended? */
  sawWarningCard: boolean;
}

type AnyCond = Record<string, unknown>;
function hasLowMeterCond(conds: unknown): boolean {
  if (!Array.isArray(conds)) return false;
  return conds.some((c: AnyCond) => {
    if (typeof c !== "object" || c === null) return false;
    if ("meter" in c && (c.op === "<" || c.op === "<=")) return true;
    if ("all" in c) return hasLowMeterCond(c.all);
    if ("any" in c) return hasLowMeterCond(c.any);
    return false;
  });
}

/** Ids of cards that only show when a meter is low: the game's warning cards. */
export function warningCardIds(ep: Episode): Set<string> {
  const ids = new Set<string>();
  for (const c of [...ep.beats, ...ep.pool] as { id: string; conditions?: unknown }[]) {
    if (hasLowMeterCond(c.conditions)) ids.add(c.id);
  }
  return ids;
}

function historicalIndex(card: { choices: { historical?: boolean }[] }): number {
  const i = card.choices.findIndex((c) => c.historical);
  return i >= 0 ? i : 0;
}

/** The choice that does the most for how other clans feel about you (ties: the first). */
function keeperIndex(card: { choices: { effects: { relations?: Record<string, number> } }[] }): number {
  let best = 0;
  let bv = -Infinity;
  card.choices.forEach((c, i) => {
    const v = Object.values(c.effects.relations ?? {}).reduce((a, x) => a + x, 0);
    if (v > bv) {
      bv = v;
      best = i;
    }
  });
  return best;
}

function pickRandom(state: GameState, n: number): { idx: number; next: GameState } {
  const r = mulberry32(state.rng);
  return { idx: Math.floor(r.value * n), next: { ...state, rng: r.next } };
}

export function runPolicy(
  ep: Episode,
  seed: number,
  policy: Policy,
  fixedBeatChoices?: Record<string, number>,
): SimRun {
  let s = newGame(ep, seed);
  const beatChoices: Record<string, string> = {};
  let turnsPlayed = 0;
  const isBeat = (id: string) => ep.beats.some((b) => b.id === id);
  let warned = false;
  let sawWarningCard = false;
  const warnIds = warningCardIds(ep);

  while (!isOver(s)) {
    const card = currentCard(ep, s);
    if (!card) break;
    turnsPlayed += 1;
    if (warnIds.has(card.id)) sawWarningCard = true;
    let idx = 0;
    if (policy === "history") {
      idx = historicalIndex(card);
    } else if (policy === "first") {
      idx = 0; // always the first choice in the episode file
    } else if (policy === "firstShown") {
      idx = choiceOrder(s.seed, card.id, card.choices.length)[0]!; // always the top button as the game shows it
    } else if (policy === "keeper") {
      idx = keeperIndex(card);
    } else if (policy === "fixed" && fixedBeatChoices && isBeat(card.id)) {
      idx = fixedBeatChoices[card.id] ?? historicalIndex(card);
    } else {
      const picked = pickRandom(s, card.choices.length);
      s = picked.next;
      idx = picked.idx;
    }
    if (isBeat(card.id)) {
      beatChoices[card.id] = card.choices[idx]!.id;
    }
    s = choose(ep, s, idx);
    if (s.events.some((e) => e.kind === "warning")) warned = true;
  }

  const r = result(ep, s);
  const collapsed = Boolean(r.ending.collapse || r.ending.collapseMeter);
  return {
    seed,
    survived: !(r.ending.collapse || r.ending.collapseMeter),
    score: r.score,
    turnsPlayed,
    endingId: r.ending.id,
    deadCompanions: [...s.deadCompanions],
    turnedCompanions: [...s.turnedCompanions],
    beatChoices,
    leaderFell: Boolean(r.ending.leaderFalls),
    warned,
    sawWarningCard: sawWarningCard || warned,
    ...(collapsed ? { collapseTurn: turnsPlayed } : {}),
  };
}

function median(nums: number[]): number {
  const a = [...nums].sort((x, y) => x - y);
  const mid = Math.floor(a.length / 2);
  return a.length % 2 === 0 ? (a[mid - 1]! + a[mid]!) / 2 : a[mid]!;
}

/** Beam-ish search: try all beat-choice combinations (capped) with MC pool rollouts. */
export function findBestPolicy(
  ep: Episode,
  seeds: number[],
): { meanScore: number; beatChoices: Record<string, number>; differsFromHistory: boolean } {
  const beats = [...ep.beats].sort((a, b) => a.turn - b.turn);
  // Enumerate combinations up to a cap
  const combos: Record<string, number>[] = [];

  function rec(i: number, cur: Record<string, number>) {
    if (i >= beats.length) {
      combos.push({ ...cur });
      return;
    }
    const beat = beats[i]!;
    for (let c = 0; c < beat.choices.length; c++) {
      cur[beat.id] = c;
      rec(i + 1, cur);
    }
  }
  rec(0, {});

  // Cap at 243 (3^5) — if more, sample
  let use = combos;
  if (combos.length > 243) {
    use = [];
    for (let i = 0; i < 243; i++) {
      use.push(combos[Math.floor((i * 9973) % combos.length)]!);
    }
  }

  let bestMean = -Infinity;
  let bestCombo: Record<string, number> = {};
  const sampleSeeds = seeds.slice(0, Math.min(40, seeds.length));

  for (const combo of use) {
    let sum = 0;
    for (const seed of sampleSeeds) {
      sum += runPolicy(ep, seed, "fixed", combo).score;
    }
    const mean = sum / sampleSeeds.length;
    if (mean > bestMean) {
      bestMean = mean;
      bestCombo = combo;
    }
  }

  const histCombo: Record<string, number> = {};
  for (const b of beats) {
    histCombo[b.id] = historicalIndex(b);
  }
  let differs = false;
  for (const id of Object.keys(bestCombo).sort()) {
    if (bestCombo[id] !== histCombo[id]) {
      differs = true;
      break;
    }
  }

  // Re-score best on full seed set
  let full = 0;
  for (const seed of seeds) {
    full += runPolicy(ep, seed, "fixed", bestCombo).score;
  }

  return {
    meanScore: full / seeds.length,
    beatChoices: bestCombo,
    differsFromHistory: differs,
  };
}

export function simulateEpisode(
  ep: Episode,
  seedCount: number,
): { stats: SimStats; historyScore: number } {
  const seeds = Array.from({ length: seedCount }, (_, i) => (i * 2654435761) >>> 0);

  const randomRuns = seeds.map((s) => runPolicy(ep, s, "random"));
  const historyRuns = seeds.map((s) => runPolicy(ep, s, "history"));

  const randomSurvivalRate = randomRuns.filter((r) => r.survived).length / seeds.length;
  const historySurvivalRate = historyRuns.filter((r) => r.survived).length / seeds.length;
  const historyScore = historyRuns.reduce((a, r) => a + r.score, 0) / seeds.length;

  const best = findBestPolicy(ep, seeds);

  const endingReachCounts: Record<string, number> = {};
  for (const e of ep.endings) endingReachCounts[e.id] = 0;
  for (const r of [...randomRuns, ...historyRuns]) {
    endingReachCounts[r.endingId] = (endingReachCounts[r.endingId] ?? 0) + 1;
  }
  // Also probe fixed combos lightly for ending coverage
  for (const b of ep.beats) {
    for (let c = 0; c < b.choices.length; c++) {
      const combo: Record<string, number> = {};
      for (const beat of ep.beats) {
        combo[beat.id] = beat.id === b.id ? c : historicalIndex(beat);
      }
      const run = runPolicy(ep, seeds[0]!, "fixed", combo);
      endingReachCounts[run.endingId] = (endingReachCounts[run.endingId] ?? 0) + 1;
    }
  }

  const lengths = [...randomRuns, ...historyRuns].map((r) => r.turnsPlayed);
  const medianLength = median(lengths);

  const companionDeathReachable: Record<string, boolean> = {};
  const historicalCompanionDeathRates: Record<string, number> = {};
  if (ep.companions) {
    for (const c of ep.companions) {
      companionDeathReachable[c.id] = false;
      historicalCompanionDeathRates[c.id] = 0;
    }
    for (const r of randomRuns) {
      for (const id of r.deadCompanions) {
        if (id in companionDeathReachable) companionDeathReachable[id] = true;
      }
    }
    // Probe kill paths via fixed
    for (const beat of ep.beats) {
      for (let ci = 0; ci < beat.choices.length; ci++) {
        const ch = beat.choices[ci]!;
        if (!ch.effects.kill?.length) continue;
        const combo: Record<string, number> = {};
        for (const b of ep.beats) combo[b.id] = b.id === beat.id ? ci : historicalIndex(b);
        for (const seed of seeds.slice(0, 20)) {
          const run = runPolicy(ep, seed, "fixed", combo);
          for (const id of run.deadCompanions) {
            if (id in companionDeathReachable) companionDeathReachable[id] = true;
          }
        }
      }
    }
    for (const c of ep.companions) {
      if (c.historicalFate !== "died") continue;
      const deaths = historyRuns.filter((r) => r.deadCompanions.includes(c.id)).length;
      historicalCompanionDeathRates[c.id] = deaths / seeds.length;
    }
  }

  // Can every companion come through alive and loyal on some full-length run? Can anyone turn?
  const companionSurvivalReachable: Record<string, boolean> = {};
  const companionTurnReachable: Record<string, boolean> = {};
  const all = [...randomRuns, ...historyRuns];
  for (const c of ep.companions ?? []) {
    companionSurvivalReachable[c.id] = all.some(
      (r) => r.survived && !r.deadCompanions.includes(c.id) && !r.turnedCompanions.includes(c.id),
    );
    companionTurnReachable[c.id] = all.some((r) => r.turnedCompanions.includes(c.id));
  }
  const historicalTurnRates: Record<string, number> = {};
  for (const c of ep.companions ?? []) {
    historicalTurnRates[c.id] = historyRuns.filter((r) => r.turnedCompanions.includes(c.id)).length / seeds.length;
  }

  let attackStats: SimStats["attackStats"];
  if (ep.attacks?.length) {
    const attackOnly = new Set(ep.attacks.map((a) => a.leaderEnding));
    const without = { ...ep, attacks: undefined, endings: ep.endings.filter((e) => !attackOnly.has(e.id)) };
    const rate = (e: Episode, p: Policy) => seeds.map((sd) => runPolicy(e, sd, p)).filter((r) => r.leaderFell).length / seeds.length;
    attackStats = {
      historyLeaderFall: historyRuns.filter((r) => r.leaderFell).length / seeds.length,
      historyLeaderFallWithout: rate(without, "history"),
      keeperLeaderFall: rate(ep, "keeper"),
      randomLeaderFall: randomRuns.filter((r) => r.leaderFell).length / seeds.length,
      randomWarned: randomRuns.filter((r) => r.warned).length / seeds.length,
    };
  }

  const stats: SimStats = {
    randomSurvivalRate,
    historySurvivalRate,
    historyScore,
    bestScore: best.meanScore,
    bestBeatsHistoryBy:
      historyScore === 0 ? 0 : (best.meanScore - historyScore) / Math.abs(historyScore),
    bestDiffersFromHistory: best.differsFromHistory,
    medianLength,
    endingReachCounts,
    companionDeathReachable,
    historicalCompanionDeathRates,
    companionSurvivalReachable,
    companionTurnReachable,
    historicalTurnRates,
    ...(attackStats ? { attackStats } : {}),
  };

  return { stats, historyScore };
}

export interface EarlyCollapse {
  policy: string;
  seed: number;
  turn: number;
  endingId: string;
}

/**
 * Guardrail: no run may collapse before `beforeTurn` unless a warning card was shown first.
 * Probes random play plus every single beat deviation from the historical path
 * (pool choices random), so a silent early doom on any one choice is caught.
 */
export function findEarlyCollapses(ep: Episode, seedCount: number, beforeTurn: number): EarlyCollapse[] {
  const seeds = Array.from({ length: seedCount }, (_, i) => (i * 2654435761) >>> 0);
  const out: EarlyCollapse[] = [];
  const check = (run: SimRun, policy: string) => {
    if (run.collapseTurn !== undefined && run.collapseTurn < beforeTurn && !run.sawWarningCard) {
      out.push({ policy, seed: run.seed, turn: run.collapseTurn, endingId: run.endingId });
    }
  };
  for (const sd of seeds) check(runPolicy(ep, sd, "random"), "random");
  for (const beat of ep.beats) {
    for (let ci = 0; ci < beat.choices.length; ci++) {
      const combo: Record<string, number> = {};
      for (const b of ep.beats) combo[b.id] = b.id === beat.id ? ci : historicalIndex(b);
      for (const sd of seeds) check(runPolicy(ep, sd, "fixed", combo), `${beat.id}=${beat.choices[ci]!.id}`);
    }
  }
  return out;
}

export function isDominated(
  a: { meters?: Record<string, number>; relations?: Record<string, number> },
  b: { meters?: Record<string, number>; relations?: Record<string, number> },
): boolean {
  // b dominates a if b >= a on every meter/relation and > on at least one
  const meterKeys = new Set([
    ...Object.keys(a.meters ?? {}),
    ...Object.keys(b.meters ?? {}),
  ]);
  const relKeys = new Set([
    ...Object.keys(a.relations ?? {}),
    ...Object.keys(b.relations ?? {}),
  ]);
  let strict = false;
  for (const k of [...meterKeys].sort()) {
    const av = a.meters?.[k] ?? 0;
    const bv = b.meters?.[k] ?? 0;
    if (bv < av) return false;
    if (bv > av) strict = true;
  }
  for (const k of [...relKeys].sort()) {
    const av = a.relations?.[k] ?? 0;
    const bv = b.relations?.[k] ?? 0;
    if (bv < av) return false;
    if (bv > av) strict = true;
  }
  return strict;
}
