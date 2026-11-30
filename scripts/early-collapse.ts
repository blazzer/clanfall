/**
 * Show runs that collapse before turn N with no warning card first (the balance.earlyCollapse guard),
 * with the cards and choices that led there:  npx tsx scripts/early-collapse.ts <episode.json> [max=5]
 */
import { readFileSync } from "node:fs";
import { choose, currentCard, isOver, mulberry32, newGame } from "../engine";
import { EpisodeSchema } from "../schema/episode";
import { findEarlyCollapses } from "../pipeline/simulate";

const ep = EpisodeSchema.parse(JSON.parse(readFileSync(process.argv[2]!, "utf8")));
const cfg = JSON.parse(readFileSync("pipeline/balance.config.json", "utf8"));
const max = Number(process.argv[3] ?? 5);
const early = findEarlyCollapses(ep, cfg.seeds, cfg.earlyCollapseBeforeTurn ?? 6);
console.log(`${early.length} early collapse(s)`);
for (const e of early.slice(0, max)) {
  // Replay: random policy, or history with one beat deviation.
  let s = newGame(ep, e.seed);
  const [dBeat, dChoice] = e.policy === "random" ? [undefined, undefined] : e.policy.split("=");
  const steps: string[] = [];
  while (!isOver(s)) {
    const card = currentCard(ep, s);
    if (!card) break;
    const isBeat = ep.beats.some((b) => b.id === card.id);
    let idx: number;
    if (e.policy === "random" || !isBeat) {
      const r = mulberry32(s.rng);
      s = { ...s, rng: r.next };
      idx = Math.floor(r.value * card.choices.length);
    } else if (card.id === dBeat) idx = card.choices.findIndex((c) => c.id === dChoice);
    else idx = Math.max(0, card.choices.findIndex((c) => c.historical));
    s = choose(ep, s, idx);
    steps.push(`${card.id}:${card.choices[idx]!.id} -> ${JSON.stringify(s.meters)}`);
  }
  console.log(`\n${e.policy} seed ${e.seed} turn ${e.turn} ${e.endingId}`);
  for (const st of steps) console.log("  " + st);
}
