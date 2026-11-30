/** Stay-in-character proofread. Usage: npm run proofread -- <episode-id|path|--all> [--fix] */
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fixEpisode, loadGlossary, loadVoiceExceptions, voiceIssues } from "../pipeline/guards/voice";

const args = process.argv.slice(2);
const fix = args.includes("--fix");
const target = args.find((a) => !a.startsWith("--"));
const all = args.includes("--all");
const files: string[] = [];
for (const d of ["approved", "draft"]) for (const f of readdirSync(join("episodes", d))) if (f.endsWith(".json")) files.push(join("episodes", d, f));
const picked = all ? files : target ? (existsSync(target) ? [target] : files.filter((f) => f.endsWith(`/${target}.json`))) : [];
if (!picked.length) {
  console.error("Usage: npm run proofread -- <episode-id|path|--all> [--fix]");
  process.exit(2);
}
const g = loadGlossary();
const ex = loadVoiceExceptions();
let left = 0;
for (const file of picked) {
  const raw = JSON.parse(readFileSync(file, "utf8"));
  if (fix) {
    const changes = fixEpisode(raw, g);
    for (const c of changes) console.log(`${file} ${c.path}\n  - ${c.before}\n  + ${c.after}`);
    if (changes.length) writeFileSync(file, JSON.stringify(raw, null, 2) + "\n");
    console.log(`${file}: ${changes.length} string(s) fixed${changes.length ? " (re-run npm run validate on it)" : ""}`);
  }
  const issues = voiceIssues(raw, g, ex);
  for (const i of issues) console.log(`${i.level.toUpperCase()} ${file} ${i.path}: ${i.message}`);
  left += issues.length;
}
console.log(`\n${left} stay-in-character issue(s) left${left ? " (fix=false words need a person's wording; see pipeline/glossary.json)" : ""}`);
process.exit(left && !fix ? 1 : 0);
