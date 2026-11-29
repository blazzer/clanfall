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

/** The list has a fixed size: one pinned row plus this many cards in the scrolling grid. */
export const EPISODE_SLOTS = 25;

/**
 * Picker layout. Pinned = the episode the player played last, else the tutorial, else the first episode.
 * The rest of the playable episodes follow in list order (so the tutorial is first once it is no longer pinned).
 */
export function layoutPicker(eps: Episode[], lastPlayedId: string | null): { pinned: Episode | null; rest: Episode[] } {
  const sorted = sortForList(eps);
  const pinned = sorted.find((e) => e.id === lastPlayedId) ?? sorted.find((e) => e.tutorial) ?? sorted[0] ?? null;
  return { pinned, rest: sorted.filter((e) => e !== pinned) };
}
