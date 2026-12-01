import type { GameState } from "../engine";
import type { Condition, Episode, MeterKey } from "../schema/episode";
import { countedEndings } from "./endings-album";
import { goodEnding } from "./verdict";

/**
 * Badges. Earned badges are kept forever (they are stored, not recomputed), so shipping a new wave of episodes never
 * takes an old badge away. Most can be derived from a player's saved records, so existing profiles get them
 * retroactively; two (keeping a friend, being on good terms with everyone) need the finished run's state.
 */

export type Wave = { n: number; name: string; episodes: string[] };

export type BadgeDef = { id: string; name: string; how: string; icon: string; wave: number | null };

/** A friendly faction mood is "warm" or better (see roster.ts relationMood: warm starts at 15). */
export const GOOD_RELATION = 15;
/** "Friends with everyone" needs at least this many other factions, so it is never trivial. */
export const MIN_OTHER_FACTIONS = 2;

export const GLOBAL_BADGES: BadgeDef[] = [
  { id: "every-way-to-fall", name: "Every Way to Fall", how: "Run out of Prey, Unity, Borders and Code, one in each of four runs.", icon: "☠", wave: null },
  { id: "leader-falls", name: "A Leader Falls", how: "Have your leader fall at the end of a story.", icon: "✕", wave: null },
  { id: "kept-a-friend", name: "Kept a Friend", how: "Finish a story with a friend who was heading for a betrayal still loyal and by your side.", icon: "♥", wave: null },
  { id: "friends-with-everyone", name: "Friends with Everyone", how: "Finish a story with every other clan warm toward you (a story with at least two other clans).", icon: "⚑", wave: null },
];

export function waveBadges(w: Wave): BadgeDef[] {
  return [
    { id: `w${w.n}-played`, name: "Every Story", how: `Play every story in ${w.name} to an ending.`, icon: "▣", wave: w.n },
    { id: `w${w.n}-good-each`, name: "A Good Ending, Every Story", how: `Reach at least one good ending in every ${w.name} story.`, icon: "★", wave: w.n },
    { id: `w${w.n}-all-good`, name: "All the Good Endings", how: `Reach every good ending in every ${w.name} story.`, icon: "✦", wave: w.n },
    { id: `w${w.n}-all-endings`, name: "Every Ending", how: `Reach every ending (collapses aside) in every ${w.name} story.`, icon: "✺", wave: w.n },
  ];
}

export function allBadges(waves: Wave[]): BadgeDef[] {
  return [...GLOBAL_BADGES, ...waves.flatMap(waveBadges)];
}

export type BadgeState = {
  /** Badge id to the ISO date it was earned. */
  earned: Record<string, string>;
  /** Which meters have ended a run, across all stories. */
  collapsedMeters: MeterKey[];
};

export const EMPTY_BADGES: BadgeState = { earned: {}, collapsedMeters: [] };

const METERS: MeterKey[] = ["food", "unity", "strength", "honor"];

/** Parses stored badge state defensively. */
export function parseBadges(raw: unknown): BadgeState {
  const o = typeof raw === "object" && raw !== null ? (raw as Record<string, unknown>) : {};
  const earned: Record<string, string> = {};
  if (typeof o.earned === "object" && o.earned !== null) {
    for (const [k, v] of Object.entries(o.earned as Record<string, unknown>)) {
      if (/^[a-z0-9-]{1,40}$/.test(k) && typeof v === "string") earned[k] = v.slice(0, 40);
    }
  }
  const collapsedMeters = Array.isArray(o.collapsedMeters)
    ? METERS.filter((m) => (o.collapsedMeters as unknown[]).includes(m))
    : [];
  return { earned, collapsedMeters };
}

export function mergeBadges(a: BadgeState, b: BadgeState): BadgeState {
  const earned = { ...b.earned };
  for (const [k, v] of Object.entries(a.earned)) earned[k] = earned[k] && earned[k]! < v ? earned[k]! : v;
  return { earned, collapsedMeters: METERS.filter((m) => a.collapsedMeters.includes(m) || b.collapsedMeters.includes(m)) };
}

/** Flag requirements inside a companion's turn condition: the "road to betrayal" the player has taken. */
function flagsOf(c: Condition | undefined): string[] {
  if (!c) return [];
  if ("flag" in c) return [c.flag];
  if ("all" in c) return c.all.flatMap(flagsOf);
  return [];
}

/**
 * Friends who were heading for a betrayal in this run (the story's turn flag was set, i.e. the player took the road
 * that turns them in history) and are still loyal and alive at the end of a story that did not collapse.
 */
export function keptFriends(ep: Episode, state: GameState): string[] {
  if (collapseMeterOf(ep, state)) return [];
  return (ep.companions ?? [])
    .filter((c) => c.canTurn && c.historicallyTurned)
    .filter((c) => {
      const flags = flagsOf(c.turnsWhen);
      return flags.length > 0 && flags.every((f) => state.flags.includes(f));
    })
    .filter((c) => !state.turnedCompanions.includes(c.id) && !state.deadCompanions.includes(c.id))
    .map((c) => c.id);
}

export function friendsWithEveryone(ep: Episode, state: GameState): boolean {
  if (collapseMeterOf(ep, state)) return false;
  const others = ep.factions.filter((f) => f.id !== "player");
  if (others.length < MIN_OTHER_FACTIONS) return false;
  return others.every((f) => (state.relations[f.id] ?? f.startRelation ?? 0) >= GOOD_RELATION);
}

/** The meter that ended this run, if a meter did. */
export function collapseMeterOf(ep: Episode, state: GameState): MeterKey | null {
  if (!state.endingId) return null;
  return ep.endings.find((e) => e.id === state.endingId)?.collapseMeter ?? null;
}

/** `found`: counted endings reached. `foundRaw`: every ending id on record, collapses included. */
export type EpisodeProgress = { ep: Episode; found: string[]; foundRaw?: string[] };

export type EvalInput = {
  waves: Wave[];
  progress: EpisodeProgress[];
  prev: BadgeState;
  /** The run that just finished, if any. */
  run?: { ep: Episode; state: GameState };
  now: string;
};

/** Returns the new badge state and the ids earned by this call (newest). Pure. */
export function evaluateBadges(i: EvalInput): { state: BadgeState; fresh: string[] } {
  const earned = { ...i.prev.earned };
  const meters = new Set<MeterKey>(i.prev.collapsedMeters);
  const award = (id: string) => {
    if (!earned[id]) earned[id] = i.now;
  };
  const byId = new Map(i.progress.map((p) => [p.ep.id, p]));

  // Derived from saved records (so existing profiles get these retroactively).
  for (const p of i.progress) {
    for (const e of p.ep.endings) {
      if (e.collapseMeter && (p.foundRaw ?? p.found).includes(e.id)) meters.add(e.collapseMeter);
    }
  }
  const run = i.run;
  if (run) {
    const m = collapseMeterOf(run.ep, run.state);
    if (m) meters.add(m);
    if (keptFriends(run.ep, run.state).length) award("kept-a-friend");
    if (friendsWithEveryone(run.ep, run.state)) award("friends-with-everyone");
    const end = run.ep.endings.find((e) => e.id === run.state.endingId);
    if (end?.leaderFalls) award("leader-falls");
  }
  if (METERS.every((m) => meters.has(m))) award("every-way-to-fall");

  for (const p of i.progress) {
    if (p.ep.endings.some((e) => e.leaderFalls && !e.collapseMeter && p.found.includes(e.id))) award("leader-falls");
  }

  for (const w of i.waves) {
    const eps = w.episodes.map((id) => byId.get(id)).filter((p): p is EpisodeProgress => Boolean(p));
    if (eps.length !== w.episodes.length || eps.length === 0) continue;
    const counted = (p: EpisodeProgress) => countedEndings(p.ep.endings);
    if (eps.every((p) => p.found.length > 0)) award(`w${w.n}-played`);
    if (eps.every((p) => counted(p).some((e) => goodEnding(e) && p.found.includes(e.id)))) award(`w${w.n}-good-each`);
    if (eps.every((p) => counted(p).filter(goodEnding).every((e) => p.found.includes(e.id)))) award(`w${w.n}-all-good`);
    if (eps.every((p) => counted(p).every((e) => p.found.includes(e.id)))) award(`w${w.n}-all-endings`);
  }

  const fresh = Object.keys(earned).filter((id) => !i.prev.earned[id]);
  return { state: { earned, collapsedMeters: METERS.filter((m) => meters.has(m)) }, fresh };
}

export function badgeCount(waves: Wave[], state: BadgeState): { have: number; total: number } {
  return { have: Object.keys(state.earned).length, total: allBadges(waves).length };
}
