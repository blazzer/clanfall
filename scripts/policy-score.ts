/** Tuning aid: mean score/ending of named beat-choice paths. `npx tsx scripts/policy-score.ts <episode.json> beatId=choiceId,...` (others historical). */
import { readFileSync } from "node:fs";
import { EpisodeSchema } from "../schema/episode";
import { runPolicy } from "../pipeline/simulate";

const ep = EpisodeSchema.parse(JSON.parse(readFileSync(process.argv[2]!, "utf8")));
for (const spec of process.argv.slice(3)) {
  const combo: Record<string, number> = {};
  for (const b of ep.beats) combo[b.id] = Math.max(0, b.choices.findIndex((c) => c.historical));
  for (const kv of spec.split(",").filter(Boolean)) {
    const [bid, cid] = kv.split("=");
    const b = ep.beats.find((x) => x.id === bid);
    if (!b) throw new Error(`no beat ${bid}`);
    combo[bid!] = b.choices.findIndex((c) => c.id === cid);
  }
  const endings: Record<string, number> = {};
  let sum = 0;
  const n = 200;
  for (let i = 0; i < n; i++) {
    const r = runPolicy(ep, (i * 2654435761) >>> 0, "fixed", combo);
    sum += r.score;
    endings[r.endingId] = (endings[r.endingId] ?? 0) + 1;
  }
  console.log(`${(sum / n).toFixed(1)}  ${JSON.stringify(endings)}  ${spec || "(history)"}`);
}
