// Server-only entry point for retrieval. Importing this from a Client Component fails the build, so the index,
// the OpenAI client and the API key never reach the browser.
import "server-only";

import path from "node:path";
import OpenAI from "openai";
import { RETRIEVAL_CONFIG } from "./config.mjs";
import { createEmbeddingCache, withEmbeddingCache } from "./embedding-cache.mjs";
import { loadIndex } from "./index-store.mjs";
import { retrieveEvidence, RetrievalError } from "./pipeline.mjs";
import { createOpenAIEmbedder } from "./query-embedding.mjs";

export { RetrievalError };
export type Turn = { role: "user" | "assistant"; content: string };
export type RetrievalOverrides = Parameters<typeof retrieveEvidence>[0]["config"];

const INDEX_PATH = path.join(process.cwd(), "lib", "assistant", "index.json");

// One client per server process: its HTTP agent keeps connections to the API alive between requests.
let client: OpenAI | null = null;
const cache = createEmbeddingCache({ maxEntries: RETRIEVAL_CONFIG.embedding.cacheSize, ttlMs: RETRIEVAL_CONFIG.embedding.cacheTtlMs });

function getClient(): OpenAI | null {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;
  client ??= new OpenAI({ apiKey, maxRetries: RETRIEVAL_CONFIG.embedding.maxRetries, timeout: RETRIEVAL_CONFIG.embedding.timeoutMs });
  return client;
}

/**
 * Retrieves and assesses evidence for a visitor question. Uses the index's own embedding model and dimensions.
 * Without an API key, or if the embedding request fails, retrieval degrades to BM25 with reason
 * EMBEDDING_UNAVAILABLE instead of failing.
 */
export async function retrieveContext(query: string, previous: Turn[] = [], config: RetrievalOverrides = {}) {
  const index = loadIndex(INDEX_PATH);
  const configuredModel = process.env.OPENAI_EMBEDDING_MODEL?.trim();
  if (configuredModel && configuredModel !== index.model) {
    throw new RetrievalError("model_mismatch", `OPENAI_EMBEDDING_MODEL is ${configuredModel} but the index was built with ${index.model}`);
  }
  const c = getClient();
  const embed = c
    ? withEmbeddingCache(createOpenAIEmbedder(c, { model: index.model, dimensions: index.dimensions }), cache, { model: index.model, dimensions: index.dimensions })
    : undefined;
  return retrieveEvidence({ query, previous, index, embed, config });
}
