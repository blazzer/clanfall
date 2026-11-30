/**
 * LLM judges (SPEC §17.2 layer 7, extended). Judges read an episode and report problems; their reports are
 * stored in pipeline/judgments/. Rule: judges can only ADD issues (block -> error, warn -> warning). Nothing a
 * judge says can remove or downgrade a deterministic issue, and the validator never asks a judge whether a
 * deterministic check may be skipped.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { EpisodeSchema, type Episode } from "../schema/episode";
import type { Issue } from "./validate";

export const KidJudgmentSchema = z.object({
  episodeId: z.string(),
  judgedAt: z.string(),
  judge: z.string().optional(),
  episodeHash: z.string().optional(),
  ratings: z.object({ violence: z.number().min(0).max(3), fear: z.number().min(0).max(3), fun: z.number().min(0).max(3) }).optional(),
  notes: z.string().optional(),
  items: z.array(z.object({ path: z.string(), verdict: z.enum(["clear", "unclear", "unfair"]), problem: z.string(), fix: z.string().optional() })),
});
export const FidelityJudgmentSchema = z.object({
  episodeId: z.string(),
  judgedAt: z.string(),
  judge: z.string().optional(),
  episodeHash: z.string().optional(),
  checked: z.number().int().min(0),
  items: z.array(
    z.object({
      path: z.string(),
      verdict: z.enum(["overclaim", "unsupported", "wrong"]),
      problem: z.string(),
      fix: z.string().optional(),
      passages: z.array(z.string()).optional(),
    }),
  ),
});
export const SafetyJudgmentSchema = z.object({
  episodeId: z.string(),
  judgedAt: z.string(),
  judge: z.string().optional(),
  episodeHash: z.string().optional(),
  items: z.array(
    z.object({
      path: z.string(),
      check: z.enum(["leak", "violence", "dehumanising", "politics", "content", "fear", "geography", "spoiler"]),
      severity: z.enum(["block", "warn"]),
      problem: z.string(),
      fix: z.string().optional(),
    }),
  ),
});
export type KidJudgment = z.infer<typeof KidJudgmentSchema>;
export type FidelityJudgment = z.infer<typeof FidelityJudgmentSchema>;
export type SafetyJudgment = z.infer<typeof SafetyJudgmentSchema>;

export const JUDGES = {
  kid: { file: (id: string) => `${id}.json`, schema: KidJudgmentSchema, prompt: "kid-judge.md" },
  fidelity: { file: (id: string) => `${id}.fidelity.json`, schema: FidelityJudgmentSchema, prompt: "fidelity-judge.md" },
  safety: { file: (id: string) => `${id}.safety.json`, schema: SafetyJudgmentSchema, prompt: "safety-judge.md" },
} as const;
export type JudgeName = keyof typeof JUDGES;

function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return Object.fromEntries(Object.keys(o).sort().map((k) => [k, stable(o[k])]));
  }
  return v;
}

/** Hash of the episode content a judge saw: everything except `computed` and `review`. */
export function episodeHash(ep: Episode | Record<string, unknown>): string {
  const rest = { ...(ep as Record<string, unknown>) };
  delete rest.computed;
  delete rest.review;
  return createHash("sha256").update(JSON.stringify(stable(rest))).digest("hex").slice(0, 16);
}

export const MAX_VIOLENCE = 2;
export const MAX_FEAR = 2;

/**
 * Issues from stored judgments. `strict` (new/draft episodes): the kid, fidelity and safety reports must all
 * exist and match the current episode hash. Legacy approved episodes: kid report missing is a warning (as before).
 */
export function judgmentIssues(ep: Episode, dir: string, strict: boolean): Issue[] {
  const issues: Issue[] = [];
  const hash = episodeHash(ep);
  const load = <T>(name: JudgeName): T | null | "invalid" => {
    const p = join(dir, JUDGES[name].file(ep.id));
    if (!existsSync(p)) return null;
    const r = JUDGES[name].schema.safeParse(JSON.parse(readFileSync(p, "utf8")));
    return r.success ? (r.data as T) : "invalid";
  };
  const missing = (name: JudgeName) =>
    issues.push({
      level: strict || name !== "kid" ? (strict ? "error" : "warning") : "warning",
      code: name === "kid" ? "judge.missing" : `judge.${name}.missing`,
      message: `No ${name} judgment at pipeline/judgments/${JUDGES[name].file(ep.id)}`,
    });
  const stale = (name: JudgeName, h?: string) => {
    if (strict && h !== hash)
      issues.push({
        level: "error",
        code: `judge.${name}.stale`,
        message: `The ${name} judgment is for a different version of this episode (hash ${h ?? "none"} != ${hash}); judge again`,
      });
  };

  const kid = load<KidJudgment>("kid");
  if (kid === null) missing("kid");
  else if (kid === "invalid") issues.push({ level: "error", code: "judge.invalid", message: "kid judgment does not match its schema" });
  else {
    stale("kid", kid.episodeHash);
    for (const it of kid.items) issues.push({ level: "error", code: `judge.${it.verdict}`, message: it.problem, path: it.path });
    if (kid.ratings && kid.ratings.violence > MAX_VIOLENCE)
      issues.push({ level: "error", code: "judge.violence", message: `kid judge rated violence ${kid.ratings.violence} (max ${MAX_VIOLENCE})` });
    if (kid.ratings && kid.ratings.fear > MAX_FEAR)
      issues.push({ level: "error", code: "judge.fear", message: `kid judge rated fear ${kid.ratings.fear} (max ${MAX_FEAR})` });
  }
  if (!strict) return issues; // legacy episodes: fidelity/safety judges are optional

  const fid = load<FidelityJudgment>("fidelity");
  if (fid === null) missing("fidelity");
  else if (fid === "invalid") issues.push({ level: "error", code: "judge.invalid", message: "fidelity judgment does not match its schema" });
  else {
    stale("fidelity", fid.episodeHash);
    if (fid.checked === 0) issues.push({ level: "error", code: "judge.fidelity.empty", message: "fidelity judge checked nothing" });
    for (const it of fid.items) issues.push({ level: "error", code: `fidelity.${it.verdict}`, message: it.problem, path: it.path });
  }
  const saf = load<SafetyJudgment>("safety");
  if (saf === null) missing("safety");
  else if (saf === "invalid") issues.push({ level: "error", code: "judge.invalid", message: "safety judgment does not match its schema" });
  else {
    stale("safety", saf.episodeHash);
    for (const it of saf.items)
      issues.push({ level: it.severity === "block" ? "error" : "warning", code: `safety.${it.check}`, message: it.problem, path: it.path });
  }
  return issues;
}

/**
 * Record a judge's answer: validate it against the schema, stamp the episode hash and date, write it to
 * pipeline/judgments/. Used by the autopilot and, in agent-as-LLM mode, by hand:
 *   npx tsx pipeline/judges.ts record <episode.json> <kid|fidelity|safety> <answer.json>
 */
export function recordJudgment(ep: Episode, name: JudgeName, answer: unknown, dir: string, today: string): string {
  const stamped = { ...(answer as Record<string, unknown>), episodeId: ep.id, episodeHash: episodeHash(ep), judgedAt: today };
  const parsed = JUDGES[name].schema.parse(stamped);
  const path = join(dir, JUDGES[name].file(ep.id));
  writeFileSync(path, JSON.stringify(parsed, null, 2) + "\n");
  return path;
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && join(process.argv[1]) === self && process.argv[2] === "record") {
  const [epPath, name, answerPath] = process.argv.slice(3);
  const ep = EpisodeSchema.parse(JSON.parse(readFileSync(epPath!, "utf8")));
  const dir = join(dirname(self), "judgments");
  mkdirSync(dir, { recursive: true });
  const out = recordJudgment(ep, name as JudgeName, JSON.parse(readFileSync(answerPath!, "utf8")), dir, new Date().toLocaleDateString("en-CA"));
  console.log(`recorded ${out} (hash ${episodeHash(ep)})`);
}
