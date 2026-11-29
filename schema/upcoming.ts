import { z } from "zod";

/** A declared but not yet playable scenario: only a title and one line. Shown as "Coming soon". */
export const UpcomingSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  title: z.string().min(1).max(40),
  tagline: z.string().min(1).max(100),
  /** Id in pipeline/topics.json this will be built from. Must never leak into title or tagline. */
  topic: z.string().min(1).optional(),
});
export const UpcomingListSchema = z.array(UpcomingSchema);
export type Upcoming = z.infer<typeof UpcomingSchema>;
