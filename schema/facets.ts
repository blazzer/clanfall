import { z } from "zod";

export const KINDS = ["standoff", "siege", "invasion", "campaign", "retreat", "court"] as const;
export const STRAINS = ["food", "unity", "strength", "honor"] as const;

/** Spoiler-free ways to sort stories: what kind of problem it is, and which meter is most likely to break. */
export const FacetSchema = z.object({ kind: z.enum(KINDS), strain: z.enum(STRAINS) });
export const FacetsSchema = z.record(z.string(), FacetSchema);
export type Facet = z.infer<typeof FacetSchema>;
