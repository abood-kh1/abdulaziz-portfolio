// One structured-output chat completion. Errors are classified without echoing provider messages (which can quote
// request content). No retries beyond the SDK's configured maxRetries.

export class GenerationError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "GenerationError";
    this.code = code; // "timeout" | "provider_error" | "invalid_output" | "refused" | "truncated"
  }
}

/**
 * @param {import("openai").default} client
 * @param {{ model: string, reasoningEffort?: string, maxOutputTokens: number }} cfg
 * @returns {(req: { messages: object[], schema: object, timeoutMs?: number }) => Promise<{ output: object, usage: object, model: string }>}
 */
export function createOpenAIGenerator(client, cfg, signal) {
  // `timeoutMs` (optional) caps this one call below the client's own timeout, when the answer has little time left.
  const generate = async function generate({ messages, schema, timeoutMs }) {
    let res;
    try {
      res = await client.chat.completions.create({
        model: cfg.model,
        messages,
        response_format: { type: "json_schema", json_schema: { name: "assistant_answer", strict: true, schema } },
        max_completion_tokens: cfg.maxOutputTokens,
        ...(cfg.reasoningEffort ? { reasoning_effort: cfg.reasoningEffort } : {}),
      }, { signal, ...(timeoutMs ? { timeout: Math.max(1, Math.floor(timeoutMs)) } : {}) });
    } catch (err) {
      const timedOut = /timeout|timed out/i.test(`${err?.name} ${err?.constructor?.name}`);
      throw new GenerationError(timedOut ? "timeout" : "provider_error", timedOut ? "generation timed out" : `generation request failed${err?.status ? ` (${err.status})` : ""}`);
    }
    const choice = res?.choices?.[0];
    if (choice?.message?.refusal) throw new GenerationError("refused", "model refused");
    if (choice?.finish_reason === "length") throw new GenerationError("truncated", "output truncated");
    let output;
    try {
      output = JSON.parse(choice?.message?.content ?? "");
    } catch {
      throw new GenerationError("invalid_output", "model output is not valid JSON");
    }
    const u = res.usage ?? {};
    return {
      output,
      model: res.model ?? cfg.model,
      usage: {
        inputTokens: u.prompt_tokens ?? null,
        cachedInputTokens: u.prompt_tokens_details?.cached_tokens ?? 0,
        outputTokens: u.completion_tokens ?? null,
        reasoningTokens: u.completion_tokens_details?.reasoning_tokens ?? 0,
      },
    };
  };
  generate.audit = true;
  return generate;
}
