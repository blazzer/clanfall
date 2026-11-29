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
