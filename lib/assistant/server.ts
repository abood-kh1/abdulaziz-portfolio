// Server-only entry point for retrieval and grounded answers. Importing this from a Client Component fails the build,
// so the index, the OpenAI clients and the API key never reach the browser.
import "server-only";

import path from "node:path";
import OpenAI from "openai";
import { RETRIEVAL_CONFIG } from "./config.mjs";
import { createEmbeddingCache, withEmbeddingCache } from "./embedding-cache.mjs";
import { loadIndex } from "./index-store.mjs";
import { retrieveEvidence, RetrievalError } from "./pipeline.mjs";
import { createOpenAIEmbedder } from "./query-embedding.mjs";
import { answerConfigFromEnv, answerQuestion } from "./answer.mjs";
import { createOpenAIGenerator } from "./generator.mjs";
import type { AssistantPublicResponse, AssistantResult, ConversationTurn } from "./types";

export { RetrievalError };
export type Turn = ConversationTurn;
export type RetrievalOverrides = Parameters<typeof retrieveEvidence>[0]["config"];
export type { AssistantPublicResponse, AssistantResult };

const INDEX_PATH = path.join(process.cwd(), "lib", "assistant", "index.json");

// One client per purpose and server process: their HTTP agents keep connections alive between requests.
let embeddingClient: OpenAI | null = null;
let generationClient: OpenAI | null = null;
const cache = createEmbeddingCache({ maxEntries: RETRIEVAL_CONFIG.embedding.cacheSize, ttlMs: RETRIEVAL_CONFIG.embedding.cacheTtlMs });

const apiKey = () => process.env.OPENAI_API_KEY?.trim() || null;

function getEmbedder(index: ReturnType<typeof loadIndex>, signal?: AbortSignal) {
  const key = apiKey();
  if (!key) return undefined;
  embeddingClient ??= new OpenAI({ apiKey: key, maxRetries: 0, timeout: RETRIEVAL_CONFIG.embedding.timeoutMs });
  return withEmbeddingCache(createOpenAIEmbedder(embeddingClient, { model: index.model, dimensions: index.dimensions }, signal), cache, { model: index.model, dimensions: index.dimensions });
}

function loadCheckedIndex() {
  const index = loadIndex(INDEX_PATH);
  const configuredModel = process.env.OPENAI_EMBEDDING_MODEL?.trim();
  if (configuredModel && configuredModel !== index.model) {
    throw new RetrievalError("model_mismatch", `OPENAI_EMBEDDING_MODEL is ${configuredModel} but the index was built with ${index.model}`);
  }
  return index;
}

/**
 * Retrieves and assesses evidence for a visitor question. Uses the index's own embedding model and dimensions.
 * Without an API key, or if the embedding request fails, retrieval degrades to BM25 with reason
 * EMBEDDING_UNAVAILABLE instead of failing.
 */
export async function retrieveContext(query: string, previous: Turn[] = [], config: RetrievalOverrides = {}) {
  const index = loadCheckedIndex();
  return retrieveEvidence({ query, previous, index, embed: getEmbedder(index), config });
}

/**
 * Grounded answer for a visitor message. Returns `{ public, internal }`: send only `public` to the browser and keep
 * `internal` (evidence IDs, grounding diagnostics, timings, usage) on the server. Conversation history is supplied by
 * the caller and is not stored.
 */
export async function askAssistant(message: string, history: Turn[] = [], signal?: AbortSignal, onOpening?: (text: string, language: string) => void): Promise<AssistantResult> {
  const index = loadCheckedIndex();
  const cfg = answerConfigFromEnv(process.env);
  const key = apiKey();
  if (key) generationClient ??= new OpenAI({ apiKey: key, maxRetries: cfg.maxRetries, timeout: cfg.timeoutMs });
  const generate = generationClient ? createOpenAIGenerator(generationClient, cfg, signal) : undefined;
  return answerQuestion({ message, history, index, onOpening, embed: getEmbedder(index, signal), generate, config: cfg }) as Promise<AssistantResult>;
}
