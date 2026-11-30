/** Tuning aid: `npx tsx scripts/sim-trace.ts <episode.json> [history|random] [runs]` prints each run's path and meters. */
import { readFileSync } from "node:fs";
import { EpisodeSchema } from "../schema/episode";
import { choose, currentCard, isOver, mulberry32, newGame, result } from "../engine";
import { simulateEpisode } from "../pipeline/simulate";

const ep = EpisodeSchema.parse(JSON.parse(readFileSync(process.argv[2]!, "utf8")));
const policy = process.argv[3] ?? "history";
const runs = Number(process.argv[4] ?? 5);
for (let i = 0; i < runs; i++) {
  const seed = (i * 2654435761) >>> 0;
  let s = newGame(ep, seed);
  const path: string[] = [];
  while (!isOver(s)) {
    const c = currentCard(ep, s);
    if (!c) break;
    let idx = Math.max(0, c.choices.findIndex((x) => x.historical));
    if (policy === "random") {
      const r = mulberry32(s.rng);
      s = { ...s, rng: r.next };
      idx = Math.floor(r.value * c.choices.length);
    }
    path.push(`${s.turn}:${c.id}>${c.choices[idx]!.id}`);
    s = choose(ep, s, idx);
    const m = s.meters;
    path[path.length - 1] += ` [f${m.food} u${m.unity} s${m.strength} h${m.honor}]`;
  }
  const r = result(ep, s);
  console.log(`seed ${seed}: ${r.ending.id} score ${r.score} dead=${s.deadCompanions} turned=${s.turnedCompanions}`);
  console.log("  " + path.join("\n  "));
}
if (process.argv.includes("--stats")) {
  const { stats, historyScore } = simulateEpisode(ep, 200);
  console.log(JSON.stringify({ historyScore, ...stats }, null, 1));
}
