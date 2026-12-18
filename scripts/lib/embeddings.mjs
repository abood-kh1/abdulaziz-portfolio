// Embedding step of the knowledge index: batching, validation, retries, cost, reuse and atomic writes.
// The OpenAI client is injected, so tests run with a mock and never touch the network.

import { createHash } from "node:crypto";
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, writeSync } from "node:fs";
import { dirname } from "node:path";
import { parseEnv } from "node:util";

export const INDEX_SCHEMA_VERSION = 1;

/**
 * USD per 1M input tokens, from OpenAI's pricing page (checked 2026-12-18).
 * Re-check before paid runs; an unknown model reports cost as unavailable rather than guessing.
 */
export const EMBEDDING_PRICE_PER_MTOK = {
  "text-embedding-3-small": 0.02,
  "text-embedding-3-large": 0.13,
};

/** Native output sizes; `dimensions` may shorten the vector but never exceed these. */
export const MAX_DIMENSIONS = {
  "text-embedding-3-small": 1536,
  "text-embedding-3-large": 3072,
};

export const DEFAULTS = {
  batchSize: 64,
  maxAttempts: 5,
  baseDelayMs: 1000,
  maxDelayMs: 30000,
};

// ---------------------------------------------------------------------------- environment

/**
 * Loads KEY=VALUE pairs from an env file into `env` (default process.env).
 * Values already present and non-empty in the environment win over the file.
 * Returns the names that were set from the file (never their values).
 */
export function loadEnvFile(path, env = process.env) {
  if (!existsSync(path)) return [];
  const parsed = parseEnv(readFileSync(path, "utf8"));
  const set = [];
  for (const [key, value] of Object.entries(parsed)) {
    if (env[key] === undefined || env[key] === "") {
      env[key] = value;
      set.push(key);
    }
  }
  return set;
}

/** Reads and validates the embedding configuration. Throws with a clear message; never echoes the key. */
export function readEmbeddingConfig(env = process.env) {
  const apiKey = (env.OPENAI_API_KEY ?? "").trim();
  if (!apiKey) {
    throw new ConfigError(
      "OPENAI_API_KEY is not set. Put your key in .env.local at the project root (OPENAI_API_KEY=...) and run again.",
    );
  }
  const model = (env.OPENAI_EMBEDDING_MODEL ?? "text-embedding-3-small").trim();
  const dimensions = Number(env.OPENAI_EMBEDDING_DIMENSIONS ?? 1536);
  if (!model) throw new ConfigError("OPENAI_EMBEDDING_MODEL is empty.");
  if (!Number.isInteger(dimensions) || dimensions < 1) {
    throw new ConfigError(`OPENAI_EMBEDDING_DIMENSIONS must be a positive integer (got "${env.OPENAI_EMBEDDING_DIMENSIONS}").`);
  }
  const max = MAX_DIMENSIONS[model];
  if (max && dimensions > max) throw new ConfigError(`${model} supports at most ${max} dimensions (got ${dimensions}).`);
  return { apiKey, model, dimensions };
}

export class ConfigError extends Error {}
export class IndexCompatibilityError extends Error {}
export class EmbeddingResponseError extends Error {}

/** Removes the API key and anything shaped like an OpenAI secret from text before it is printed. */
export function redact(text, apiKey) {
  let out = String(text);
  if (apiKey) out = out.split(apiKey).join("[REDACTED]");
  return out.replace(/sk-[A-Za-z0-9_-]{8,}/g, "sk-[REDACTED]");
}

// ---------------------------------------------------------------------------- hashing and cost

/** Hash of exactly what is embedded. Reuse requires the same text, model and dimensions. */
export const contentHash = (text) => createHash("sha256").update(text, "utf8").digest("hex");

export function estimateCostUsd(tokens, model) {
  const price = EMBEDDING_PRICE_PER_MTOK[model];
  return price === undefined ? null : (tokens / 1_000_000) * price;
}

export const formatUsd = (usd) => (usd === null ? "n/a (unknown model price)" : `$${usd.toFixed(6)}`);

// ---------------------------------------------------------------------------- existing index

/** Reads an existing index, or returns null if there is none. Throws if the file is unreadable. */
export function readIndex(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (err) {
    throw new IndexCompatibilityError(`Existing index at ${path} is not valid JSON (${err.message}). Use --rebuild to replace it.`);
  }
}

/**
 * Returns a Map of contentHash → embedding that can be reused, or throws if the existing index
 * was built with a different schema, model or dimensions (so vectors from different spaces never mix).
 */
export function reusableEmbeddings(existing, { model, dimensions }) {
  const reuse = new Map();
  if (!existing) return reuse;
  const e = existing.embedding ?? {};
  if (existing.schemaVersion !== INDEX_SCHEMA_VERSION || e.model !== model || e.dimensions !== dimensions) {
    throw new IndexCompatibilityError(
      `Existing index was built with schema ${existing.schemaVersion}, model "${e.model}", ${e.dimensions} dimensions; ` +
        `current settings are schema ${INDEX_SCHEMA_VERSION}, model "${model}", ${dimensions} dimensions. ` +
        "Refusing to mix embeddings. Run with --rebuild to re-embed every chunk.",
    );
  }
  for (const c of existing.chunks ?? []) {
    if (
      typeof c.contentHash === "string" &&
      Array.isArray(c.embedding) &&
      c.embedding.length === dimensions &&
      c.embedding.every(Number.isFinite) &&
      contentHash(c.text ?? "") === c.contentHash
    ) {
      reuse.set(c.contentHash, c.embedding);
    }
  }
  return reuse;
}

// ---------------------------------------------------------------------------- API calls

const sleepDefault = (ms) => new Promise((r) => setTimeout(r, ms));

function header(err, name) {
  const h = err?.headers;
  if (!h) return undefined;
  return typeof h.get === "function" ? h.get(name) ?? undefined : h[name];
}

/** Classifies an SDK error: whether to retry, and how long the server asked us to wait. */
export function classifyError(err) {
  const status = err?.status;
  const code = err?.code ?? err?.error?.code;
  if (code === "insufficient_quota") return { retry: false, reason: "quota exhausted (insufficient_quota)" };
  if (status === 429) {
    const ms = Number(header(err, "retry-after-ms"));
    const s = Number(header(err, "retry-after"));
    return { retry: true, reason: "rate limited (429)", waitMs: Number.isFinite(ms) && ms > 0 ? ms : Number.isFinite(s) && s > 0 ? s * 1000 : undefined };
  }
  if (status === 408 || status === 409 || (status >= 500 && status < 600)) return { retry: true, reason: `server error (${status})` };
  if (status === undefined && /connection|timeout|ECONNRESET|ETIMEDOUT|fetch failed/i.test(`${err?.name} ${err?.message}`)) {
    return { retry: true, reason: "connection error" };
  }
  if (status === 401) return { retry: false, reason: "API key rejected (401)" };
  if (status === 403) return { retry: false, reason: "access denied (403)" };
  return { retry: false, reason: status ? `request failed (${status})` : "request failed" };
}

/** Calls `fn` with bounded exponential backoff (plus jitter) for retryable failures. */
export async function withRetries(fn, { maxAttempts = DEFAULTS.maxAttempts, baseDelayMs = DEFAULTS.baseDelayMs, maxDelayMs = DEFAULTS.maxDelayMs, sleep = sleepDefault, log = () => {}, random = Math.random } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (err) {
      const info = classifyError(err);
      if (!info.retry || attempt >= maxAttempts) {
        const wrapped = new Error(`${info.reason} after ${attempt} attempt(s): ${err?.message ?? err}`);
        wrapped.cause = err;
        wrapped.status = err?.status;
        throw wrapped;
      }
      const backoff = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1));
      const wait = Math.min(maxDelayMs, info.waitMs ?? Math.round(backoff * (0.5 + random() / 2)));
      log(`  ${info.reason}; retrying in ${wait} ms (attempt ${attempt + 1}/${maxAttempts})`);
      await sleep(wait);
    }
  }
}

/** Checks an embeddings response against the request; returns vectors in input order. */
export function validateEmbeddingResponse(res, { expected, dimensions }) {
  if (!res || !Array.isArray(res.data)) throw new EmbeddingResponseError("response has no data array");
  if (res.data.length !== expected) throw new EmbeddingResponseError(`expected ${expected} embeddings, got ${res.data.length}`);
  const vectors = new Array(expected);
  for (const item of res.data) {
    const i = item?.index;
    if (!Number.isInteger(i) || i < 0 || i >= expected || vectors[i]) throw new EmbeddingResponseError(`bad or duplicate embedding index ${i}`);
    const v = item.embedding;
    if (!Array.isArray(v) || v.length !== dimensions) {
      throw new EmbeddingResponseError(`embedding ${i} has length ${Array.isArray(v) ? v.length : typeof v}, expected ${dimensions}`);
    }
    if (!v.every(Number.isFinite)) throw new EmbeddingResponseError(`embedding ${i} contains non-numeric values`);
    vectors[i] = v;
  }
  const tokens = res.usage?.prompt_tokens ?? res.usage?.total_tokens;
  if (!Number.isInteger(tokens) || tokens < 0) throw new EmbeddingResponseError("response has no token usage");
  return { vectors, tokens, model: res.model };
}

/**
 * Embeds the chunks that are not reusable and returns the complete index object.
 * `client` needs only `embeddings.create(params)`.
 */
export async function buildEmbeddingIndex({
  chunks,
  manifest,
  client,
  model,
  dimensions,
  existing = null,
  rebuild = false,
  batchSize = DEFAULTS.batchSize,
  retry = {},
  log = () => {},
  now = () => new Date(),
}) {
  const ids = new Set();
  for (const c of chunks) {
    if (ids.has(c.chunkId)) throw new Error(`duplicate chunk id ${c.chunkId}`);
    ids.add(c.chunkId);
    if (!c.sourcePath?.startsWith("knowledge/knowledge-base/")) throw new Error(`${c.chunkId}: source outside knowledge-base/ (${c.sourcePath})`);
    if (c.visibility !== "public-professional") throw new Error(`${c.chunkId}: visibility "${c.visibility}" is not indexable`);
  }

  const reuse = rebuild ? new Map() : reusableEmbeddings(existing, { model, dimensions });
  const withHash = chunks.map((c) => ({ ...c, contentHash: contentHash(c.text) }));
  const todo = withHash.filter((c) => !reuse.has(c.contentHash));
  log(`Chunks: ${chunks.length}; reusing ${chunks.length - todo.length}; embedding ${todo.length} in ${Math.ceil(todo.length / batchSize)} batch(es) of up to ${batchSize}.`);

  const fresh = new Map();
  let tokens = 0;
  let requests = 0;
  for (let start = 0; start < todo.length; start += batchSize) {
    const batch = todo.slice(start, start + batchSize);
    const res = await withRetries(
      () => {
        requests++;
        return client.embeddings.create({ model, input: batch.map((c) => c.text), dimensions, encoding_format: "float" });
      },
      { ...retry, log },
    );
    const { vectors, tokens: used } = validateEmbeddingResponse(res, { expected: batch.length, dimensions });
    batch.forEach((c, i) => fresh.set(c.contentHash, vectors[i]));
    tokens += used;
    log(`  batch ${start / batchSize + 1}: ${batch.length} chunks, ${used} tokens`);
  }

  const cost = estimateCostUsd(tokens, model);
  return {
    schemaVersion: INDEX_SCHEMA_VERSION,
    generatedAt: now().toISOString(),
    knowledgeVersion: manifest.knowledge_version,
    reviewedAsOf: manifest.reviewed_as_of,
    embedding: { provider: "openai", model, dimensions, encodingFormat: "float" },
    documents: manifest.documents.map((d) => ({ id: d.id, path: d.path, sha256: d.sha256, authority: d.source_authority })),
    stats: {
      chunks: withHash.length,
      embedded: todo.length,
      reused: withHash.length - todo.length,
      requests,
      promptTokens: tokens,
      estimatedCostUsd: cost,
    },
    chunks: withHash.map((c) => ({ ...c, embedding: fresh.get(c.contentHash) ?? reuse.get(c.contentHash) })),
  };
}

// ---------------------------------------------------------------------------- output

/** Writes JSON to a temporary file in the same directory, flushes it, then renames it over the target. */
export function writeJsonAtomic(path, data) {
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}-${Date.now()}`;
  const fd = openSync(tmp, "w");
  try {
    writeSync(fd, JSON.stringify(data));
    fsyncSync(fd);
  } catch (err) {
    closeSync(fd);
    rmSync(tmp, { force: true });
    throw err;
  }
  closeSync(fd);
  try {
    renameSync(tmp, path);
  } catch (err) {
    rmSync(tmp, { force: true });
    throw err;
  }
}
