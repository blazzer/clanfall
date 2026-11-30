/** Brief schema (pipeline/prompts/brief.md) and the deterministic content gate on it (SPEC §10). */
import { z } from "zod";
import type { Issue } from "./validate";

const Cite = z.object({ passage: z.string(), quote: z.string() });
const Fate = z.object({
  inWindow: z.boolean(),
  outcome: z.string(),
  cause: z.string().optional(),
  cite: Cite.optional(),
});
export const BriefSchema = z.object({
  topic: z.string(),
  when: z.string(),
  where: z.string(),
  playerSide: z.string().optional(),
  actors: z.array(z.object({ id: z.string(), name: z.string(), role: z.string(), goal: z.string(), cite: Cite, fate: Fate })).min(2),
  companions: z
    .array(
      z.object({
        actorId: z.string(),
        relationToLeader: z.string(),
        diedInWindow: z.boolean(),
        turnedInWindow: z.boolean().optional(),
        personality: z.string(),
        cite: Cite,
        couldHaveTurned: z.object({ plausible: z.boolean(), because: z.string(), cite: Cite.optional() }).optional(),
      }),
    )
    .min(2)
    .max(4),
  timeline: z.array(z.object({ date: z.string(), event: z.string(), cite: Cite })),
  decisions: z
    .array(
      z.object({
        id: z.string(),
        decider: z.string(),
        situation: z.string(),
        optionsOnTheTable: z.array(z.object({ option: z.string(), cite: Cite })).min(2),
        chosen: z.string(),
        why: z.string(),
        couldntKnow: z.string().optional(),
        cite: Cite,
      }),
    )
    .min(4)
    .max(7),
  outcome: z.string(),
  plausibleCounterfactuals: z.array(z.string()),
  sideOptions: z.array(z.object({ actor: z.string(), why: z.string(), concerns: z.string(), policyStatus: z.enum(["allowed", "discouraged", "banned"]) })),
  contentFlags: z.array(z.string()),
  filters: z.array(z.string()).optional(),
});
export type Brief = z.infer<typeof BriefSchema>;

const SUICIDE = /\b(suicide|took (his|her|their) own life|killed (himself|herself|themselves))\b/i;

/**
 * A person's recorded decision to keep ONE content flag on ONE topic (pipeline/content-exceptions.json).
 * It clears only that exact flag text for that topic id; every other flag, and the general exclusions, still stop the pipeline.
 */
export const ContentExceptionSchema = z.object({
  topicId: z.string().min(1),
  flag: z.string().min(1),
  decidedBy: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  decision: z.string().min(1),
  sentence: z.string().min(1),
});
export type ContentException = z.infer<typeof ContentExceptionSchema>;
const BOT_DECIDER = /^(agent|bot|autopilot|llm|ai|model|claude|grok|stan-delegated)\b/i;

/** Valid exceptions for a topic. Entries decided by a bot, or malformed, are ignored (so the flag still stops). */
export function exceptionsFor(raw: unknown, topicId: string): ContentException[] {
  const list = z.array(z.unknown()).safeParse(raw);
  if (!list.success) return [];
  return list.data.flatMap((x) => {
    const r = ContentExceptionSchema.safeParse(x);
    return r.success && r.data.topicId === topicId && !BOT_DECIDER.test(r.data.decidedBy.trim()) ? [r.data] : [];
  });
}

/** Stops the pipeline: content flags (unless a person recorded an exception for that exact flag), a suicide inside the window, or a side that differs from the operator's. */
export function briefGateIssues(b: Brief, playerSide: string | null, exceptions: ContentException[] = []): Issue[] {
  const issues: Issue[] = [];
  const err = (code: string, message: string, path?: string) => issues.push({ level: "error", code: `brief.${code}`, message, ...(path ? { path } : {}) });
  const open = b.contentFlags.filter((f) => !exceptions.some((x) => x.flag === f));
  if (open.length) err("contentFlags", `Content flags raised: ${open.join(", ")}`);
  for (const x of exceptions.filter((x) => b.contentFlags.includes(x.flag)))
    issues.push({ level: "warning", code: "brief.contentException", message: `Flag kept by ${x.decidedBy} on ${x.date}: ${x.flag}` });
  b.actors.forEach((a, i) => {
    const text = `${a.fate.outcome} ${a.fate.cause ?? ""}`;
    if (a.fate.inWindow && SUICIDE.test(text)) err("suicideInWindow", `${a.name}: suicide inside the window excludes the topic`, `actors[${i}]`);
    if (!a.fate.inWindow && a.fate.cause && SUICIDE.test(a.fate.cause))
      err("suicideDetail", `${a.name}: a death outside the window must not record its cause`, `actors[${i}]`);
  });
  const all = JSON.stringify(b);
  if (SUICIDE.test(all.replace(/"contentFlags":\[[^\]]*\]/, ""))) err("suicideMention", "The brief mentions suicide; remove it (SPEC §10)");
  if (!b.companions.some((c) => c.diedInWindow)) issues.push({ level: "warning", code: "brief.noFallen", message: "No companion died in the window" });
  if (playerSide && b.playerSide && b.playerSide !== playerSide) err("side", `Brief playerSide "${b.playerSide}" differs from the operator's "${playerSide}"`);
  return issues;
}
