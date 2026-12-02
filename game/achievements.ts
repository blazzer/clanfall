import type { GameState } from "../engine";
import type { Condition, Episode, MeterKey } from "../schema/episode";
import { countedEndings } from "./endings-album";
import { goodEnding } from "./verdict";
import badgeStoriesData from "../episodes/badge-stories.json";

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

/**
 * Stories that can award each per-story badge (derived by simulation, episodes/badge-stories.json), and the ending that
 * matches history in each story.
 */
export const BADGE_STORIES = badgeStoriesData as {
  "leader-falls": string[];
  "kept-a-friend": string[];
  "friends-with-everyone": string[];
  historyEndings: Record<string, string[]>;
};
export const PER_STORY_BADGES = ["leader-falls", "kept-a-friend", "friends-with-everyone", "matched-history"] as const;
export type PerStoryBadge = (typeof PER_STORY_BADGES)[number];
export const isPerStory = (id: string): id is PerStoryBadge => (PER_STORY_BADGES as readonly string[]).includes(id);

export const GLOBAL_BADGES: BadgeDef[] = [
  { id: "every-way-to-fall", name: "Every Way to Fall", how: "Run out of Prey, Unity, Borders and Code, one in each of four runs.", icon: "☠", wave: null },
  { id: "leader-falls", name: "A Leader Falls", how: "Have your leader fall, whatever the cause, in a story where that can happen.", icon: "✕", wave: null },
  { id: "matched-history", name: "Matched History", how: "Finish a story with the same kind of ending history had.", icon: "⌛", wave: null },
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
  /** For the per-story badges: the stories (episode ids) where each was achieved. */
  perStory: Record<string, string[]>;
};

export const EMPTY_BADGES: BadgeState = { earned: {}, collapsedMeters: [], perStory: {} };

/** Stories that can award this badge. */
export const storiesFor = (id: PerStoryBadge): string[] =>
  id === "matched-history" ? Object.keys(BADGE_STORIES.historyEndings).filter((e) => BADGE_STORIES.historyEndings[e]!.length > 0) : BADGE_STORIES[id];

/** "n of m stories" for a per-story badge: only stories where it can be earned count. */
export function storyCount(state: BadgeState, id: PerStoryBadge): { have: number; total: number } {
  const can = new Set(storiesFor(id));
  const have = (state.perStory[id] ?? []).filter((e) => can.has(e)).length;
  // A badge earned before stories were recorded counts as at least one.
  return { have: Math.max(have, state.earned[id] ? 1 : 0), total: can.size };
}

/** Per-story badges achieved in one story (for its endings collection). */
export function badgesInStory(state: BadgeState, epId: string): PerStoryBadge[] {
  return PER_STORY_BADGES.filter((id) => (state.perStory[id] ?? []).includes(epId));
}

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
  const perStory: Record<string, string[]> = {};
  if (typeof o.perStory === "object" && o.perStory !== null) {
    for (const id of PER_STORY_BADGES) {
      const v = (o.perStory as Record<string, unknown>)[id];
      if (Array.isArray(v)) perStory[id] = [...new Set(v.filter((x): x is string => typeof x === "string" && /^[a-z0-9-]{1,60}$/.test(x)))].sort();
    }
  }
  return { earned, collapsedMeters, perStory };
}

export function mergeBadges(a: BadgeState, b: BadgeState): BadgeState {
  const earned = { ...b.earned };
  for (const [k, v] of Object.entries(a.earned)) earned[k] = earned[k] && earned[k]! < v ? earned[k]! : v;
  const perStory: Record<string, string[]> = {};
  for (const id of PER_STORY_BADGES) {
    const u = [...new Set([...(a.perStory[id] ?? []), ...(b.perStory[id] ?? [])])].sort();
    if (u.length) perStory[id] = u;
  }
  return { earned, collapsedMeters: METERS.filter((m) => a.collapsedMeters.includes(m) || b.collapsedMeters.includes(m)), perStory };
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
  const perStory: Record<string, Set<string>> = {};
  for (const id of PER_STORY_BADGES) perStory[id] = new Set(i.prev.perStory[id] ?? []);
  const inStory = (id: PerStoryBadge, epId: string) => {
    perStory[id]!.add(epId);
    award(id);
  };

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
    if (keptFriends(run.ep, run.state).length) inStory("kept-a-friend", run.ep.id);
    if (friendsWithEveryone(run.ep, run.state)) inStory("friends-with-everyone", run.ep.id);
    const end = run.ep.endings.find((e) => e.id === run.state.endingId);
    // A fall counts whatever the cause (a betrayal, an attack), as long as it was not a meter running out.
    if (end?.leaderFalls && !end.collapseMeter) inStory("leader-falls", run.ep.id);
    if (end && BADGE_STORIES.historyEndings[run.ep.id]?.includes(end.id)) inStory("matched-history", run.ep.id);
  }
  if (METERS.every((m) => meters.has(m))) award("every-way-to-fall");

  // From saved records (so existing profiles get these retroactively).
  for (const p of i.progress) {
    if (p.ep.endings.some((e) => e.leaderFalls && !e.collapseMeter && p.found.includes(e.id))) inStory("leader-falls", p.ep.id);
    if ((BADGE_STORIES.historyEndings[p.ep.id] ?? []).some((id) => p.found.includes(id))) inStory("matched-history", p.ep.id);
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
  const per: Record<string, string[]> = {};
  for (const id of PER_STORY_BADGES) if (perStory[id]!.size) per[id] = [...perStory[id]!].sort();
  return { state: { earned, collapsedMeters: METERS.filter((m) => meters.has(m)), perStory: per }, fresh };
}

export function badgeCount(waves: Wave[], state: BadgeState): { have: number; total: number } {
  return { have: Object.keys(state.earned).length, total: allBadges(waves).length };
}
