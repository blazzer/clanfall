import type { Facet } from "../schema/facets";
import { KINDS, STRAINS } from "../schema/facets";

export type Filter = { kind: string | null; strain: string | null };
export const NO_FILTER: Filter = { kind: null, strain: null };

export const KIND_LABEL: Record<(typeof KINDS)[number], string> = {
  standoff: "Standoff",
  siege: "Holding out",
  invasion: "Facing invaders",
  campaign: "Bold campaign",
  retreat: "Falling back",
  court: "Council and rivals",
};
export const KIND_HINT: Record<(typeof KINDS)[number], string> = {
  standoff: "Two sides, nobody wants to blink",
  siege: "Cut off, supplies running low",
  invasion: "A stronger force is coming",
  campaign: "You take the fight to them",
  retreat: "Bring the clan home in one piece",
  court: "Words, promises and betrayals",
};
export { KINDS, STRAINS };

export function matches(facets: Record<string, Facet>, id: string, f: Filter): boolean {
  const x = facets[id];
  if (!f.kind && !f.strain) return true;
  if (!x) return false;
  return (!f.kind || x.kind === f.kind) && (!f.strain || x.strain === f.strain);
}
