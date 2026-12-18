// The only module here that calls OpenAI: turns query text into a vector.
// Kept apart from ranking so retrieval can be tested with a mocked embedder.

import { RetrievalError } from "./ranking.mjs";

/** USD per 1M input tokens (OpenAI pricing, checked 2026-12-18). */
const PRICE_PER_MTOK = { "text-embedding-3-small": 0.02, "text-embedding-3-large": 0.13 };

export function queryCostUsd(tokens, model) {
  const p = PRICE_PER_MTOK[model];
  return p === undefined ? null : (tokens / 1e6) * p;
}

/**
 * Returns `embed(text) → { vector, tokens, model }` using an OpenAI client (anything with embeddings.create).
 * Model and dimensions must be those of the stored index, so query and chunk vectors share one space.
 */
export function createOpenAIEmbedder(client, { model, dimensions }, signal = undefined) {
  return async function embed(text) {
    let res;
    try {
      res = await client.embeddings.create({ model, input: text, dimensions, encoding_format: "float" }, {signal});
    } catch (err) {
      const status = err?.status ? ` (${err.status})` : "";
      const timedOut = /timeout|timed out/i.test(`${err?.name} ${err?.constructor?.name}`);
      // The SDK's message can quote request details; keep only a generic reason.
      const e = new RetrievalError("embedding_failed", timedOut ? "query embedding request timed out" : `query embedding request failed${status}`);
      e.timedOut = timedOut;
      throw e;
    }
    const vector = res?.data?.[0]?.embedding;
    if (!Array.isArray(vector) || vector.length !== dimensions) {
      throw new RetrievalError("embedding_failed", `query embedding has ${Array.isArray(vector) ? vector.length : "no"} dimensions, expected ${dimensions}`);
    }
    if (!vector.every(Number.isFinite)) throw new RetrievalError("embedding_failed", "query embedding contains non-numeric values");
    const tokens = res.usage?.prompt_tokens ?? res.usage?.total_tokens ?? null;
    return { vector, tokens, model: res.model ?? model };
  };
}
