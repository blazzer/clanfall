import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { EpisodeSchema, type Episode } from "../schema/episode";
import { runPolicy } from "./simulate";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export type RandomVsHistoryStats = {
  episodeId: string;
  runs: number;
  historyScore: number;
  lost: number;
  atPar: number;
  better: number;
  collapsed: number;
  meanScore: number;
  lostPct: number;
  atParPct: number;
  betterPct: number;
  collapsedPct: number;
};

/** 1000 random-choice runs vs history baseline: lost / at par / better. */
export function randomVsHistory(
  ep: Episode,
  runs = 1000,
  historyScore?: number,
): RandomVsHistoryStats {
  const seeds = Array.from({ length: runs }, (_, i) => (i * 2654435761) >>> 0);

  let baseline = historyScore ?? ep.computed?.historyScore;
  if (baseline === undefined) {
    let sum = 0;
    for (const seed of seeds) {
      sum += runPolicy(ep, seed, "history").score;
    }
    baseline = sum / seeds.length;
  }

  let lost = 0;
  let atPar = 0;
  let better = 0;
  let collapsed = 0;
  let scoreSum = 0;

  for (const seed of seeds) {
    const run = runPolicy(ep, seed, "random");
    scoreSum += run.score;
    if (!run.survived) collapsed += 1;
    // Compare to rounded history mean when baseline is fractional
    const hist = Math.round(baseline);
    if (run.score < hist) lost += 1;
    else if (run.score > hist) better += 1;
    else atPar += 1;
  }

  return {
    episodeId: ep.id,
    runs,
    historyScore: baseline,
    lost,
    atPar,
    better,
    collapsed,
    meanScore: scoreSum / runs,
    lostPct: lost / runs,
    atParPct: atPar / runs,
    betterPct: better / runs,
    collapsedPct: collapsed / runs,
  };
}

function loadApproved(): Episode[] {
  const dir = join(ROOT, "episodes/approved");
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => EpisodeSchema.parse(JSON.parse(readFileSync(join(dir, f), "utf8"))));
}

function format(s: RandomVsHistoryStats): string {
  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
  return [
    `${s.episodeId}  (n=${s.runs}, historyScore=${s.historyScore.toFixed(1)}, meanRandom=${s.meanScore.toFixed(1)})`,
    `  lost     ${String(s.lost).padStart(4)}  ${pct(s.lostPct)}   (score < history)`,
    `  at par   ${String(s.atPar).padStart(4)}  ${pct(s.atParPct)}   (score = history)`,
    `  better   ${String(s.better).padStart(4)}  ${pct(s.betterPct)}   (score > history)`,
    `  collapsed${String(s.collapsed).padStart(4)}  ${pct(s.collapsedPct)}   (meter hit 0 / collapse ending)`,
  ].join("\n");
}

const thisFile = fileURLToPath(import.meta.url);
const invoked = process.argv[1] ? join(process.argv[1]) : "";
if (invoked && (invoked === thisFile || basename(invoked).startsWith("random-stats"))) {
  const runs = Number(process.argv[2] ?? 1000);
  const episodes = loadApproved();
  console.log(`Random-click vs history — ${runs} runs per episode\n`);
  for (const ep of episodes) {
    const stats = randomVsHistory(ep, runs);
    console.log(format(stats));
    console.log("");
  }
}
