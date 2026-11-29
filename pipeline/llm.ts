/**
 * Pluggable LLM interface. v0 has no API provider — the Cursor agent
 * implements complete() by following pipeline/prompts/*.md offline.
 */
export type LlmComplete = (
  system: string,
  user: string,
  jsonSchema?: unknown,
) => Promise<string>;

export type LlmClient = {
  complete: LlmComplete;
};

/** Placeholder that refuses network LLM calls until an adapter is wired. */
export const noProviderLlm: LlmClient = {
  async complete() {
    throw new Error(
      "No LLM provider configured. Run brief/allegorize steps via the agent using pipeline/prompts/.",
    );
  },
};
