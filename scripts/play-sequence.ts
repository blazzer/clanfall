/**
 * Replay a play-test style: preferred choice per card id (beats and pool), random elsewhere.
 *   npx tsx scripts/play-sequence.ts <episode.json> '<json {cardId: choiceId}>' [seeds]
 * Prints ending counts, mean score vs the history policy, and for each collapse whether its meter's warning card was seen first.
 */
import { readFileSync } from "node:fs";
import { EpisodeSchema } from "../schema/episode";
import { choose, currentCard, isOver, newGame, result } from "../engine";
import { runPolicy, warningCardIds } from "../pipeline/simulate";
import { mulberry32 } from "../engine";

const ep = EpisodeSchema.parse(JSON.parse(readFileSync(process.argv[2]!, "utf8")));
const prefs: Record<string, string> = JSON.parse(process.argv[3] ?? "{}");
const n = Number(process.argv[4] ?? 200);
const warn = warningCardIds(ep);
const meterOfWarning = (id: string) => {
  const c = ep.pool.find((p) => p.id === id);
  const m = (c?.conditions ?? []).find((x) => "meter" in x) as { meter?: string } | undefined;
  return m?.meter;
};
const endings: Record<string, number> = {};
let sum = 0;
let hist = 0;
const collapses: Record<string, { n: number; warned: number }> = {};
for (let i = 0; i < n; i++) {
  const seed = (i * 2654435761) >>> 0;
  let s = newGame(ep, seed);
  let rng = seed ^ 0x9e3779b9;
  const seenWarn = new Set<string>();
  while (!isOver(s)) {
    const card = currentCard(ep, s);
    if (!card) break;
    if (warn.has(card.id)) { const m = meterOfWarning(card.id); if (m) seenWarn.add(m); }
    let idx = card.choices.findIndex((c) => c.id === prefs[card.id]);
    if (idx < 0) { const r = mulberry32(rng); rng = r.next; idx = Math.floor(r.value * card.choices.length); }
    s = choose(ep, s, idx);
  }
  const r = result(ep, s);
  endings[r.ending.id] = (endings[r.ending.id] ?? 0) + 1;
  sum += r.score;
  hist += runPolicy(ep, seed, "history").score;
  const m = r.ending.collapseMeter;
  if (m) { collapses[m] ??= { n: 0, warned: 0 }; collapses[m].n++; if (seenWarn.has(m)) collapses[m].warned++; }
}
console.log(JSON.stringify({ meanScore: +(sum / n).toFixed(1), historyMean: +(hist / n).toFixed(1), endings, collapsesWarnedFirst: collapses }));
