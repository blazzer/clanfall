/**
 * Record an agent-as-LLM run (done by hand, outside the autopilot) in the same ledger format:
 *   npx tsx scripts/agent-ledger.ts <spec.json>
 * spec: { topic, episodeId, startedAt, finishedAt, steps: StepRecord[], judges? }
 */
import { readFileSync } from "node:fs";
import { LedgerWriter, type StepRecord } from "../pipeline/ledger";

const spec = JSON.parse(readFileSync(process.argv[2]!, "utf8"));
const w = new LedgerWriter({
  topic: spec.topic,
  episodeId: spec.episodeId,
  startedAt: spec.startedAt,
  provider: "agent (agent-as-LLM, by hand following pipeline/prompts)",
  judgeProvider: "agent (separate read per judge)",
  maxUsd: 0,
  spentUsd: 0,
  steps: [],
  humanGates: { episode: "pending", art: "not-run", side: "operator-set" },
});
for (const s of spec.steps as StepRecord[]) w.add({ errors: [], warnings: [], ...s });
w.data.outcome = "needs-human-review";
w.data.finishedAt = spec.finishedAt;
w.data.judges = spec.judges;
w.flush();
console.log(w.path);
