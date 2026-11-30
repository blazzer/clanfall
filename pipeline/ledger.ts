/**
 * Run ledger (SPEC §17.3): pipeline/runs/<topicId>/<ISO-time>.json. Public data for the article: per step
 * {step, model, promptHash, inputHash, outputHash, tokensIn, tokensOut, usd, ms, result, errors[], warnings[]}.
 * No keys and no raw API responses are ever written here.
 */
import { mkdirSync, readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const RUNS_DIR = join(ROOT, "pipeline/runs");

export type StepResult = "ok" | "fail" | "stop" | "cached" | "pending" | "skipped";
export type StepRecord = {
  step: string;
  round?: number;
  model?: string;
  promptHash?: string;
  inputHash?: string;
  outputHash?: string;
  tokensIn?: number;
  tokensOut?: number;
  usd?: number;
  ms?: number;
  result: StepResult;
  errors: string[];
  warnings: string[];
  note?: string;
};
export type Ledger = {
  topic: string;
  episodeId?: string;
  startedAt: string;
  finishedAt?: string;
  provider: string;
  judgeProvider: string;
  maxUsd: number;
  spentUsd: number;
  outcome?: "needs-human-review" | "stopped" | "pending-agent-answer" | "budget" | "failed";
  steps: StepRecord[];
  judges?: Record<string, { items: number; ratings?: unknown; hash?: string }>;
  humanGates: { episode: "pending" | "approved" | "rejected"; art: "pending" | "approved" | "not-run"; side: "operator-set" | "missing" };
};

/** Strip anything that looks like a credential before writing (defence in depth). */
export function redact(s: string): string {
  return s.replace(/sk-[A-Za-z0-9_-]{10,}/g, "sk-***").replace(/(api[_-]?key["'\s:=]+)[^\s"',]+/gi, "$1***");
}

export class LedgerWriter {
  readonly path: string;
  constructor(
    public data: Ledger,
    dir = RUNS_DIR,
  ) {
    const d = join(dir, data.topic);
    mkdirSync(d, { recursive: true });
    this.path = join(d, `${data.startedAt.replace(/[:.]/g, "-")}.json`);
  }
  add(r: StepRecord) {
    this.data.steps.push({ ...r, errors: r.errors.map(redact), warnings: r.warnings.map(redact) });
    if (r.usd) this.data.spentUsd = Math.round((this.data.spentUsd + r.usd) * 10000) / 10000;
    this.flush();
  }
  flush() {
    writeFileSync(this.path, JSON.stringify(this.data, null, 2) + "\n");
  }
}

export function readLedgers(dir = RUNS_DIR): Ledger[] {
  if (!existsSync(dir)) return [];
  const out: Ledger[] = [];
  for (const t of readdirSync(dir, { withFileTypes: true })) {
    if (!t.isDirectory() || t.name.startsWith("_")) continue;
    for (const f of readdirSync(join(dir, t.name))) {
      if (!f.endsWith(".json")) continue;
      try {
        const d = JSON.parse(readFileSync(join(dir, t.name, f), "utf8")) as Ledger;
        if (d.steps && d.topic) out.push(d);
      } catch {
        /* not a ledger */
      }
    }
  }
  return out;
}

/** Markdown summary across runs (`npm run ledger:stats`). */
export function ledgerStats(ledgers: Ledger[]): string {
  const steps = new Map<string, { n: number; ok: number; usd: number; ms: number }>();
  const reasons = new Map<string, number>();
  for (const l of ledgers) {
    for (const s of l.steps) {
      if (s.result === "cached" || s.result === "skipped") continue;
      const e = steps.get(s.step) ?? { n: 0, ok: 0, usd: 0, ms: 0 };
      e.n += 1;
      if (s.result === "ok") e.ok += 1;
      e.usd += s.usd ?? 0;
      e.ms += s.ms ?? 0;
      steps.set(s.step, e);
      for (const err of s.errors) {
        const code = /^\[?([a-zA-Z.]+)\]?/.exec(err)?.[1] ?? err.slice(0, 40);
        reasons.set(code, (reasons.get(code) ?? 0) + 1);
      }
    }
  }
  const lines = ["| step | runs | pass rate | total USD | mean ms |", "|---|---|---|---|---|"];
  for (const [k, v] of [...steps.entries()].sort()) {
    lines.push(`| ${k} | ${v.n} | ${((v.ok / v.n) * 100).toFixed(0)}% | ${v.usd.toFixed(3)} | ${Math.round(v.ms / v.n)} |`);
  }
  const repairs = ledgers.map((l) => l.steps.filter((s) => s.step === "repair").length);
  const mean = repairs.length ? repairs.reduce((a, b) => a + b, 0) / repairs.length : 0;
  lines.push("", `Runs: ${ledgers.length}. Mean repair rounds: ${mean.toFixed(2)}. Total cost: $${ledgers.reduce((a, l) => a + l.spentUsd, 0).toFixed(3)}.`);
  lines.push(
    `Outcomes: ${[...new Set(ledgers.map((l) => l.outcome ?? "running"))].map((o) => `${o} ${ledgers.filter((l) => (l.outcome ?? "running") === o).length}`).join(", ")}.`,
  );
  const top = [...reasons.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10);
  if (top.length) {
    lines.push("", "| top rejection reason | count |", "|---|---|", ...top.map(([k, v]) => `| ${k} | ${v} |`));
  }
  return lines.join("\n");
}

const self = fileURLToPath(import.meta.url);
if (process.argv[1] && join(process.argv[1]) === self) console.log(ledgerStats(readLedgers()));
