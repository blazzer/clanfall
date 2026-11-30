/**
 * Human gate (SPEC §17.4). Moves a draft to episodes/approved/ and stamps review.status "approved".
 * OPERATOR ONLY: agents and the autopilot must never run this. It refuses unless the draft validates with
 * 0 errors, all three judge reports are fresh for the current text, and --reviewer names a person.
 *
 *   npm run approve -- <episodeId> --reviewer <name> [--restamp]   (--restamp: re-review an already approved episode)
 */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { validateFile } from "./validate";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BOT_REVIEWERS = /^(agent|bot|autopilot|llm|ai|model|stan-delegated)/i;

export function approveEpisode(
  id: string,
  reviewer: string | undefined,
  root = ROOT,
  opts: { restamp?: boolean } = {},
): { ok: boolean; message: string } {
  if (!reviewer || BOT_REVIEWERS.test(reviewer)) return { ok: false, message: "approve needs --reviewer <human name>; agents cannot approve episodes" };
  if (process.env.CLANFALL_AGENT) return { ok: false, message: "refusing: CLANFALL_AGENT is set (automated session)" };
  const approvedPath = join(root, "episodes/approved", `${id}.json`);
  const draft = join(root, "episodes/draft", `${id}.json`);
  if (opts.restamp && !existsSync(draft) && existsSync(approvedPath)) {
    // Re-review of an already approved episode: same checks, only review metadata changes (reviewer, date).
    const errs = validateFile(approvedPath, true).filter((i) => i.level === "error");
    if (errs.length) return { ok: false, message: `validator errors:\n${errs.map((e) => `[${e.code}] ${e.message}`).join("\n")}` };
    const ep = JSON.parse(readFileSync(approvedPath, "utf8"));
    ep.review = { ...(ep.review ?? {}), status: "approved", reviewer, date: new Date().toISOString().slice(0, 10) };
    writeFileSync(approvedPath, JSON.stringify(ep, null, 2) + "\n");
    return { ok: true, message: `re-stamped ${approvedPath} (reviewer ${reviewer})` };
  }
  if (!existsSync(draft)) return { ok: false, message: `no draft ${draft}` };
  const issues = validateFile(draft, true);
  const errs = issues.filter((i) => i.level === "error");
  if (errs.length) return { ok: false, message: `validator errors:\n${errs.map((e) => `[${e.code}] ${e.message}`).join("\n")}` };
  const ep = JSON.parse(readFileSync(draft, "utf8"));
  ep.review = { ...(ep.review ?? {}), status: "approved", reviewer, date: new Date().toISOString().slice(0, 10) };
  const out = join(root, "episodes/approved", `${id}.json`);
  writeFileSync(draft, JSON.stringify(ep, null, 2) + "\n");
  renameSync(draft, out);
  return { ok: true, message: `approved -> ${out}` };
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && join(process.argv[1]) === self) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--reviewer");
  const r = approveEpisode(args[0] ?? "", i >= 0 ? args[i + 1] : undefined, ROOT, { restamp: args.includes("--restamp") });
  console.log(r.message);
  process.exit(r.ok ? 0 : 1);
}
