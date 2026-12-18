// Loads, validates and caches the embedding index (lib/assistant/index.json) in memory.
// Read-only: this module never writes or regenerates the index.

import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { RetrievalError, toUnitVector } from "./ranking.mjs";

export const SUPPORTED_SCHEMA_VERSION = 1;
const REQUIRED_CHUNK_FIELDS = ["chunkId", "docId", "title", "authority", "sourcePath", "sectionPath", "lang", "text", "contentHash", "embedding"];

/**
 * Checks the structure of a parsed index and returns prepared entries ({ chunk, unit }).
 * `chunk` keeps every metadata field except the raw embedding; `unit` is the normalised Float32Array.
 * Throws RetrievalError("invalid_index") describing the first problem found.
 */
export function prepareIndex(data) {
  const fail = (msg) => {
    throw new RetrievalError("invalid_index", `Invalid index: ${msg}`);
  };
  if (!data || typeof data !== "object") fail("not an object");
  if (data.schemaVersion !== SUPPORTED_SCHEMA_VERSION) fail(`schema ${data.schemaVersion}, expected ${SUPPORTED_SCHEMA_VERSION}`);
  const { model, dimensions } = data.embedding ?? {};
  if (typeof model !== "string" || !model) fail("missing embedding model");
  if (!Number.isInteger(dimensions) || dimensions < 1) fail("missing embedding dimensions");
  if (!Array.isArray(data.chunks) || data.chunks.length === 0) fail("no chunks");

  const ids = new Set();
  const entries = data.chunks.map((c, i) => {
    for (const f of REQUIRED_CHUNK_FIELDS) if (c?.[f] === undefined) fail(`chunk ${i} has no ${f}`);
    if (ids.has(c.chunkId)) fail(`duplicate chunk id ${c.chunkId}`);
    ids.add(c.chunkId);
    if (!String(c.sourcePath).startsWith("knowledge/knowledge-base/")) fail(`${c.chunkId} comes from outside knowledge-base/`);
    if (!Array.isArray(c.embedding) || c.embedding.length !== dimensions) {
      fail(`${c.chunkId} has ${Array.isArray(c.embedding) ? c.embedding.length : "no"} dimensions, expected ${dimensions}`);
    }
    let unit;
    try {
      unit = toUnitVector(c.embedding, `${c.chunkId} embedding`);
    } catch (err) {
      fail(err.message);
    }
    const { embedding: _drop, ...chunk } = c;
    return { chunk: Object.freeze(chunk), unit };
  });

  return Object.freeze({
    model,
    dimensions,
    knowledgeVersion: data.knowledgeVersion,
    generatedAt: data.generatedAt,
    size: entries.length,
    entries,
  });
}

const cache = new Map();

/**
 * Loads and prepares the index at `path`, caching it in memory. The cache is reused while the file's
 * size and modification time are unchanged, so a regenerated index is picked up without a restart.
 */
export function loadIndex(path) {
  const abs = resolve(path);
  let stat;
  try {
    stat = statSync(abs);
  } catch {
    throw new RetrievalError("index_missing", `No index at ${abs}. Generate it with npm run kb:embed.`);
  }
  const hit = cache.get(abs);
  if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) return hit.index;

  let data;
  try {
    data = JSON.parse(readFileSync(abs, "utf8"));
  } catch (err) {
    throw new RetrievalError("invalid_index", `Invalid index: ${abs} is not valid JSON (${err.message})`);
  }
  const index = prepareIndex(data);
  cache.set(abs, { mtimeMs: stat.mtimeMs, size: stat.size, index });
  return index;
}

export function clearIndexCache() {
  cache.clear();
}
