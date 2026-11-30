import type { Episode } from "../schema/episode";

/** The best non-collapse ending that does not end with the leader falling: the "win" picture for the episode list. */
export function winEndingId(ep: Episode): string | null {
  const good = ep.endings.filter((e) => !e.collapse && !e.collapseMeter && !e.leaderFalls);
  if (good.length === 0) return null;
  return good.reduce((a, b) => (b.bonus > a.bonus ? b : a)).id;
}

/** One line under the title: the authored tagline, else the first sentence of the premise. */
export function tagline(ep: Episode): string {
  if (ep.intro?.tagline) return ep.intro.tagline;
  const first = ep.intro?.premise.split(/(?<=[.!?])\s/)[0];
  return first ?? "";
}

/** Tutorial first, then the rest in their original order. */
export function sortForList(eps: Episode[]): Episode[] {
  return [...eps].sort((a, b) => Number(Boolean(b.tutorial)) - Number(Boolean(a.tutorial)));
}

/** The list has a fixed size of 25 episodes: one pinned (full row, outside the grid) plus 24 in the 3 x 8 grid. */
export const EPISODE_SLOTS = 25;

export type PickerProgress = {
  lastPlayedId: string | null;
  /** Episode ids with a mid-run save that is not finished. */
  inProgress: string[];
  /** Episode ids with any recorded finish or collapse. */
  started: string[];
};

/**
 * Next episode to play, without moving tiles: an in-progress save (prefer last played),
 * else the first unplayed episode in stable list order.
 */
export function recommendNext(eps: Episode[], progress: PickerProgress): Episode | null {
  const sorted = sortForList(eps);
  const lastInProgress = sorted.find(
    (e) => e.id === progress.lastPlayedId && progress.inProgress.includes(e.id),
  );
  if (lastInProgress) return lastInProgress;
  const anyInProgress = sorted.find((e) => progress.inProgress.includes(e.id));
  if (anyInProgress) return anyInProgress;
  return sorted.find((e) => !progress.started.includes(e.id)) ?? null;
}

/**
 * Picker layout. Order is stable: tutorial first, then the rest in list order.
 * A "Play next" badge is applied by the caller to `playNext`.
 */
export function layoutPicker(
  eps: Episode[],
  progress: PickerProgress,
): { playNext: Episode | null; rest: Episode[] } {
  const rest = sortForList(eps);
  return { playNext: recommendNext(rest, progress), rest };
}
