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
export async function askAssistant(
  message: string,
  history: Turn[] = [],
  signal?: AbortSignal,
  onOpening?: (text: string, language: string) => void,
  /** Time this answer may take (ms); the request is stopped by the platform after a fixed time. */
  budgetMs = 0,
): Promise<AssistantResult> {
  const index = loadCheckedIndex();
  const cfg = answerConfigFromEnv(process.env);
  const key = apiKey();
  if (key) generationClient ??= new OpenAI({ apiKey: key, maxRetries: cfg.maxRetries, timeout: cfg.timeoutMs });
  const generate = generationClient ? createOpenAIGenerator(generationClient, cfg, signal) : undefined;
  return answerQuestion({ message, history, index, onOpening, embed: getEmbedder(index, signal), generate, config: cfg, budgetMs }) as Promise<AssistantResult>;
}

// ── Voice calls ──────────────────────────────────────────────────────────────────────────────────────────────────
import { toFile } from "openai";
import { openSpeech, TRANSCRIPTION_KEYWORDS, VOICE_CONFIG } from "./voice.mjs";

let transcriptionClient: OpenAI | null = null;

/**
 * Speech → text with the portfolio's names as keywords. Audio is sent to OpenAI only and never stored here.
 * The service's speed varies a lot (4 to 12 s for the same recording), so a slow request is hedged: an identical one
 * starts after a few seconds and the first text back wins; a second model is the last resort. All of it ends within
 * about 13 s, which leaves the answer its time inside the request's limit.
 */
export async function transcribeAudio(audio: Blob, type: string, signal?: AbortSignal): Promise<string> {
  const key = apiKey();
  if (!key) throw new Error("no api key");
  transcriptionClient ??= new OpenAI({ apiKey: key, maxRetries: 0 });
  const client = transcriptionClient;
  const ext = type.split("/")[1]?.replace(/^x-/, "").replace("mpeg", "mp3").replace("mp4", "m4a") || "webm";
  const bytes = Buffer.from(await audio.arrayBuffer());
  const stop = new AbortController();
  const both = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
  const attempt = async (startAfter: number, timeout: number, params: Record<string, unknown>) => {
    if (startAfter) await new Promise((resolve) => setTimeout(resolve, startAfter));
    if (both.aborted) throw new Error("not needed");
    const file = await toFile(bytes, `question.${ext}`, { type });
    try {
      const out = await client.audio.transcriptions.create({ file, response_format: "json", ...params } as Parameters<typeof client.audio.transcriptions.create>[0], {
        signal: both,
        timeout,
      });
      return (out as { text?: string }).text ?? "";
    } catch (e) {
      if (!both.aborted) console.warn("[voice] transcription failed:", String(params.model), (e as { status?: number })?.status ?? "", String((e as Error)?.message ?? e).slice(0, 200));
      throw e;
    }
  };
  const main = { model: VOICE_CONFIG.transcribeModel, languages: ["ar", "en"], keywords: TRANSCRIPTION_KEYWORDS };
  try {
    return await Promise.any([
      attempt(0, VOICE_CONFIG.transcribeTimeoutMs, main),
      attempt(VOICE_CONFIG.transcribeHedgeMs, VOICE_CONFIG.transcribeTimeoutMs - VOICE_CONFIG.transcribeHedgeMs + 500, main),
      attempt(VOICE_CONFIG.transcribeHedgeMs * 2, VOICE_CONFIG.fallbackTranscribeTimeoutMs, {
        model: VOICE_CONFIG.fallbackTranscribeModel,
        prompt: `Names: ${TRANSCRIPTION_KEYWORDS.slice(0, 20).join(", ")}.`,
      }),
    ]);
  } catch (e) {
    throw (e as AggregateError).errors?.[0] ?? e;
  } finally {
    stop.abort(); // the slower requests are cancelled
  }
}

/** A speech connection that reads given text aloud, or null without an API key. */
export function openSpeechSession(signal?: AbortSignal) {
  const key = apiKey();
  return key ? openSpeech({ apiKey: key, signal }) : null;
}
