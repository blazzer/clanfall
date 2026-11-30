/** Check a brief by hand: `npx tsx scripts/brief-gate.mts <topicId>` prints topic-gate, brief-gate and citation issues. */
import { readFileSync } from "node:fs";
import { BriefSchema, briefGateIssues } from "../pipeline/brief.ts";
import { briefCitationIssues } from "../pipeline/guards/citations.ts";
import { loadGrounding } from "../pipeline/ground.ts";
import { topicGate } from "../pipeline/guards/topic-gate.ts";
const [topic] = process.argv.slice(2);
const topics = JSON.parse(readFileSync("pipeline/topics.json", "utf8"));
const t = topics.find((x: { id: string }) => x.id === topic);
const b = BriefSchema.parse(JSON.parse(readFileSync(`pipeline/briefs/${topic}.json`, "utf8")));
console.log(topicGate(t, JSON.parse(readFileSync("pipeline/sides-policy.json", "utf8")), 2026), briefGateIssues(b, t.playerSide), briefCitationIssues(b, loadGrounding(topic)!));
