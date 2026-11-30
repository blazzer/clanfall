/**
 * Guardrail layer 1 (SPEC §10, §17.2): the topic gate. Deterministic. The autopilot never picks a side.
 */
import type { Issue, Topic } from "../validate";

export type SidesPolicy = {
  banned: { actor: string; period: string[] }[];
  discouraged: { actor: string; period: string[] }[];
  operators?: string[];
};
export type GateTopic = Topic & { articles?: string[]; excluded?: boolean; event?: string };

/** "280 BC" -> -280, "1962-10-14" -> 1962, "48 BC (October, ...)" -> -48. Returns null when no year is found. */
export function yearOf(s: string): number | null {
  const bc = /(\d{1,4})\s*BC/i.exec(s);
  if (bc) return -Number(bc[1]);
  const ad = /\b(\d{3,4})\b/.exec(s);
  return ad ? Number(ad[1]) : null;
}

const EXCLUDED_BY_DECISION = [/berlin.*1945/i];

export function topicGate(topic: GateTopic | undefined, sides: SidesPolicy, currentYear: number): Issue[] {
  const issues: Issue[] = [];
  const err = (code: string, message: string) => issues.push({ level: "error", code: `gate.${code}`, message });
  if (!topic) {
    err("unknown", "Topic is not in pipeline/topics.json");
    return issues;
  }
  if (!topic.articles?.length) err("articles", "Topic lists no grounding articles");
  if (!topic.window) err("window", "Topic has no window (SPEC §10)");
  else {
    const end = yearOf(topic.window.end);
    if (end === null) err("window", `Cannot read the window end "${topic.window.end}"`);
    else if (currentYear - end < 25) err("recent", `Window ends ${topic.window.end}: events must be at least 25 years old`);
  }
  if (EXCLUDED_BY_DECISION.some((re) => re.test(`${topic.id} ${topic.event ?? ""}`))) err("excluded", "Excluded by decision (SPEC §10)");
  if (topic.excluded) err("excluded", "Topic is marked excluded");
  if (!topic.playerSide) err("side.missing", "playerSide is not set; the operator must choose it (the autopilot never does)");
  else {
    const side = topic.playerSide.toLowerCase();
    for (const b of sides.banned) {
      if (side.includes(b.actor.toLowerCase().split(" ").pop()!)) err("side.banned", `Player side is banned: ${b.actor}`);
    }
    for (const d of sides.discouraged) {
      if (side.includes(d.actor.toLowerCase().split(" ").pop()!) && !topic.sideOverride) {
        err("side.discouraged", `Discouraged side ${d.actor} needs a sideOverride signed by an operator`);
      }
    }
    if (topic.sideOverride && !(sides.operators ?? []).includes(topic.sideOverride.approvedBy)) {
      err("side.override", `sideOverride.approvedBy "${topic.sideOverride.approvedBy}" is not an operator`);
    }
  }
  return issues;
}
