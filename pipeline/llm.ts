/**
 * LLM providers for the offline pipeline (SPEC §6, §17). Never imported by engine/ or game/.
 *
 * - AnthropicProvider / OpenAICompatibleProvider: real HTTP providers. Keys come from the environment
 *   (`.env` on the operator's machine, loaded by autopilot.ts); they are never logged or written to the ledger.
 * - FakeProvider: scripted answers for tests. No network.
 * - AgentProvider: "agent-as-LLM". Writes the exact prompt to a file and expects the answer in a sibling file.
 *   This is how episodes are produced when no API key is available: a coding agent (or a person) reads the
 *   prompt, writes the answer, and re-runs `autopilot --resume`. Every guard runs the same way.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

export type LlmRole = "writer" | "judge";
export type LlmRequest = { role: LlmRole; step: string; system: string; user: string; jsonSchema?: unknown };
export type LlmResponse = { text: string; model: string; tokensIn: number; tokensOut: number; usd: number; ms: number };

export interface LlmProvider {
  readonly name: string;
  complete(req: LlmRequest): Promise<LlmResponse>;
  /** Estimated cost of a request before it is sent (for --max-usd). */
  estimateUsd(req: LlmRequest): number;
}

/** Thrown by AgentProvider when the answer file does not exist yet: the autopilot stops and says where to write it. */
export class PendingAnswer extends Error {
  constructor(
    public promptFile: string,
    public answerFile: string,
  ) {
    super(`Waiting for an answer: read ${promptFile} and write the answer to ${answerFile}, then run again with --resume`);
  }
}

export type ModelSpec = { id: string; inPerM: number; outPerM: number; maxTokens: number };
export type ProviderSpec = {
  kind: "anthropic" | "openai-compatible";
  keyEnv: string;
  baseUrl: string;
  models: Record<LlmRole, ModelSpec>;
};
export type ModelsConfig = { default: string; providers: Record<string, ProviderSpec>; imageUsdPerCall: number };

export function loadModels(path = join(ROOT, "pipeline/models.json")): ModelsConfig {
  return JSON.parse(readFileSync(path, "utf8")) as ModelsConfig;
}

export const sha = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);
/** Rough token estimate (4 chars per token) used for budgeting only. */
export const estTokens = (s: string) => Math.ceil(s.length / 4);

function priceOf(m: ModelSpec, tin: number, tout: number) {
  return (tin * m.inPerM + tout * m.outPerM) / 1e6;
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{
  ok: boolean;
  status: number;
  text(): Promise<string>;
}>;

abstract class HttpProvider implements LlmProvider {
  constructor(
    public readonly name: string,
    protected spec: ProviderSpec,
    protected key: string,
    protected fetchFn: FetchLike = globalThis.fetch as unknown as FetchLike,
  ) {
    if (!key) throw new Error(`${spec.keyEnv} is not set (put it in .env; never commit it)`);
  }
  estimateUsd(req: LlmRequest): number {
    const m = this.spec.models[req.role];
    return priceOf(m, estTokens(req.system + req.user), m.maxTokens / 2);
  }
  protected async post(url: string, headers: Record<string, string>, body: unknown): Promise<unknown> {
    let last = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = await this.fetchFn(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
      const text = await r.text();
      if (r.ok) return JSON.parse(text);
      last = `${r.status}: ${text.slice(0, 300)}`;
      if (r.status !== 429 && r.status < 500) break; // only retry rate limits and server errors
      await new Promise((res) => setTimeout(res, 1000 * 2 ** attempt));
    }
    throw new Error(`${this.name} request failed ${last}`);
  }
  abstract complete(req: LlmRequest): Promise<LlmResponse>;
}

export class AnthropicProvider extends HttpProvider {
  async complete(req: LlmRequest): Promise<LlmResponse> {
    const m = this.spec.models[req.role];
    const t0 = Date.now();
    const data = (await this.post(
      `${this.spec.baseUrl}/v1/messages`,
      { "x-api-key": this.key, "anthropic-version": "2023-06-01" },
      { model: m.id, max_tokens: m.maxTokens, system: req.system, messages: [{ role: "user", content: req.user }] },
    )) as { content?: { type: string; text?: string }[]; usage?: { input_tokens: number; output_tokens: number } };
    const text = (data.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("");
    const tin = data.usage?.input_tokens ?? estTokens(req.system + req.user);
    const tout = data.usage?.output_tokens ?? estTokens(text);
    return { text, model: m.id, tokensIn: tin, tokensOut: tout, usd: priceOf(m, tin, tout), ms: Date.now() - t0 };
  }
}

export class OpenAICompatibleProvider extends HttpProvider {
  async complete(req: LlmRequest): Promise<LlmResponse> {
    const m = this.spec.models[req.role];
    const t0 = Date.now();
    const data = (await this.post(
      `${this.spec.baseUrl}/chat/completions`,
      { authorization: `Bearer ${this.key}` },
      {
        model: m.id,
        max_tokens: m.maxTokens,
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.user },
        ],
        ...(req.jsonSchema ? { response_format: { type: "json_object" } } : {}),
      },
    )) as { choices?: { message?: { content?: string } }[]; usage?: { prompt_tokens: number; completion_tokens: number } };
    const text = data.choices?.[0]?.message?.content ?? "";
    const tin = data.usage?.prompt_tokens ?? estTokens(req.system + req.user);
    const tout = data.usage?.completion_tokens ?? estTokens(text);
    return { text, model: m.id, tokensIn: tin, tokensOut: tout, usd: priceOf(m, tin, tout), ms: Date.now() - t0 };
  }
}

/** Scripted provider for tests: answers are matched by step name, in order. */
export class FakeProvider implements LlmProvider {
  readonly name = "fake";
  public calls: LlmRequest[] = [];
  constructor(private answers: Record<string, string[]>) {}
  estimateUsd(): number {
    return 0.01;
  }
  async complete(req: LlmRequest): Promise<LlmResponse> {
    this.calls.push(req);
    const q = this.answers[req.step];
    if (!q || q.length === 0) throw new Error(`FakeProvider has no answer for step ${req.step}`);
    const text = q.length > 1 ? q.shift()! : q[0]!;
    return { text, model: "fake-model", tokensIn: estTokens(req.system + req.user), tokensOut: estTokens(text), usd: 0.01, ms: 1 };
  }
}

/**
 * Agent-as-LLM. Prompt: <dir>/<step>.<hash>.prompt.md. Answer: <dir>/<step>.<hash>.answer.(json|md).
 * The hash ties an answer to the exact prompt, so a changed prompt never reuses a stale answer.
 */
export class AgentProvider implements LlmProvider {
  readonly name = "agent";
  constructor(private dir: string) {}
  estimateUsd(): number {
    return 0;
  }
  paths(req: LlmRequest) {
    const h = sha(req.system + "\n---\n" + req.user);
    const base = join(this.dir, `${req.step}.${h}`);
    return { prompt: `${base}.prompt.md`, answer: `${base}.answer.${req.jsonSchema ? "json" : "md"}` };
  }
  async complete(req: LlmRequest): Promise<LlmResponse> {
    const { prompt, answer } = this.paths(req);
    if (!existsSync(answer)) {
      mkdirSync(this.dir, { recursive: true });
      writeFileSync(prompt, `<!-- role: ${req.role}; step: ${req.step} -->\n# SYSTEM\n\n${req.system}\n\n# USER\n\n${req.user}\n`);
      throw new PendingAnswer(prompt, answer);
    }
    const text = readFileSync(answer, "utf8");
    return { text, model: "agent", tokensIn: estTokens(req.system + req.user), tokensOut: estTokens(text), usd: 0, ms: 0 };
  }
}

export function makeProvider(
  name: string,
  opts: { env?: Record<string, string | undefined>; models?: ModelsConfig; agentDir?: string; fetchFn?: FetchLike } = {},
): LlmProvider {
  if (name === "agent") return new AgentProvider(opts.agentDir ?? join(ROOT, "pipeline/runs/_agent"));
  const models = opts.models ?? loadModels();
  const spec = models.providers[name];
  if (!spec) throw new Error(`Unknown provider ${name}; see pipeline/models.json`);
  const key = (opts.env ?? process.env)[spec.keyEnv] ?? "";
  return spec.kind === "anthropic"
    ? new AnthropicProvider(name, spec, key, opts.fetchFn)
    : new OpenAICompatibleProvider(name, spec, key, opts.fetchFn);
}

/** Pull the first JSON object or array out of a model answer (tolerates ```json fences and prose around it). */
export function extractJson(text: string): unknown {
  const fence = /```(?:json)?\s*([\s\S]*?)```/.exec(text);
  const body = fence ? fence[1]! : text;
  const start = body.search(/[[{]/);
  if (start < 0) throw new Error("No JSON in answer");
  const open = body[start]!;
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inStr = false;
  for (let i = start; i < body.length; i++) {
    const c = body[i]!;
    if (inStr) {
      if (c === "\\") i++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return JSON.parse(body.slice(start, i + 1));
  }
  throw new Error("Unterminated JSON in answer");
}

/** @deprecated v0 interface kept for compatibility. */
export type LlmComplete = (system: string, user: string, jsonSchema?: unknown) => Promise<string>;
export type LlmClient = { complete: LlmComplete };
export const noProviderLlm: LlmClient = {
  async complete() {
    throw new Error("No LLM provider configured. Use makeProvider() or run the autopilot with --provider agent.");
  },
};
