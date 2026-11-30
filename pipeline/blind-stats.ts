/**
 * Blind-run stats (Stan, 30 Nov 2026: "a blind run by clicking everything should rarely if ever lead to victory?").
 * For each episode: random clicking and always-tap-the-first-choice, over N seeds. Reports survival, how often the
 * run reaches the BEST ending (highest bonus), a lesser winning ending, or a collapse. Usage: npm run blind-stats -- [runs]
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { EpisodeSchema, type Episode } from "../schema/episode";
import { runPolicy, type Policy } from "./simulate";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

/** Blind play (random, or always the top button as shown) should reach the best ending at most this often. */
export const BLIND_BEST_MAX = 0.15;

export type BlindStats = { survival: number; best: number; lesser: number; collapsed: number };

/** The best ending: the non-collapse ending with the highest bonus. */
export function bestEndingId(ep: Episode): string {
  const wins = ep.endings.filter((e) => !e.collapse && !e.collapseMeter);
  return [...wins].sort((a, b) => b.bonus - a.bonus)[0]!.id;
}

export function blindStats(ep: Episode, policy: Policy, runs = 1000): BlindStats {
  const best = bestEndingId(ep);
  let survived = 0, hitBest = 0;
  for (let i = 0; i < runs; i++) {
    const r = runPolicy(ep, (i * 2654435761) >>> 0, policy);
    if (r.survived) survived++;
    if (r.endingId === best) hitBest++;
  }
  return { survival: survived / runs, best: hitBest / runs, lesser: (survived - hitBest) / runs, collapsed: 1 - survived / runs };
}

export function loadEpisodes(): { status: string; ep: Episode }[] {
  const out: { status: string; ep: Episode }[] = [];
  for (const d of ["approved", "draft"]) {
    for (const f of readdirSync(join(ROOT, "episodes", d)).filter((x) => x.endsWith(".json")).sort()) {
      out.push({ status: d, ep: EpisodeSchema.parse(JSON.parse(readFileSync(join(ROOT, "episodes", d, f), "utf8"))) });
    }
  }
  return out;
}

const thisFile = fileURLToPath(import.meta.url);
const invoked = process.argv[1] ? join(process.argv[1]) : "";
if (invoked && (invoked === thisFile || basename(invoked).startsWith("blind-stats"))) {
  const runs = Number(process.argv[2] ?? 1000);
  const pc = (n: number) => `${(n * 100).toFixed(1)}%`;
  console.log(`| episode | status | best ending | random: survive / best / lesser | file-first: survive / best / lesser | top-button (as shown): survive / best / lesser | history: best |`);
  console.log(`|---|---|---|---|---|---|---|`);
  for (const { status, ep } of loadEpisodes()) {
    const r = blindStats(ep, "random", runs);
    const f = blindStats(ep, "first", runs);
    const t = blindStats(ep, "firstShown", runs);
    const h = blindStats(ep, "history", Math.min(runs, 200));
    console.log(`| ${ep.id} | ${status} | ${bestEndingId(ep)} | ${pc(r.survival)} / ${pc(r.best)} / ${pc(r.lesser)} | ${pc(f.survival)} / ${pc(f.best)} / ${pc(f.lesser)} | ${pc(t.survival)} / ${pc(t.best)} / ${pc(t.lesser)} | ${pc(h.best)} |`);
  }
}
