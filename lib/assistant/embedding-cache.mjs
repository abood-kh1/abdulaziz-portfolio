// In-memory LRU cache for query embeddings. Keys are SHA-256 hashes of model, dimensions and the exact embedded
// text (which includes any carried-over conversation subject), so plaintext queries are not kept as keys and a
// change of model, dimensions or query representation can never return a stale vector. Only successful
// embeddings are stored; nothing is written to disk.

import { createHash } from "node:crypto";

export function createEmbeddingCache({ maxEntries = 500, ttlMs = 10 * 60 * 1000, now = () => Date.now() } = {}) {
  const map = new Map(); // insertion order = recency
  const stats = { hits: 0, misses: 0 };
  return {
    key(model, dimensions, text) {
      return createHash("sha256").update(`${model}\u0000${dimensions}\u0000${text}`).digest("hex");
    },
    get(key) {
      const e = map.get(key);
      if (!e || now() - e.at > ttlMs) {
        if (e) map.delete(key);
        stats.misses++;
        return undefined;
      }
      map.delete(key);
      map.set(key, e);
      stats.hits++;
      return e.value;
    },
    set(key, value) {
      map.delete(key);
      map.set(key, { value, at: now() });
      while (map.size > maxEntries) map.delete(map.keys().next().value);
    },
    get size() {
      return map.size;
    },
    stats,
    clear() {
      map.clear();
    },
  };
}

/**
 * Wraps an embedder (`text → { vector, tokens, model }`) with the cache. Results gain `cached: true|false`.
 * Concurrent requests for the same text share one in-flight call; failures are never cached.
 */
export function withEmbeddingCache(embed, cache, { model, dimensions }) {
  const inflight = new Map();
  return async function cachedEmbed(text) {
    const key = cache.key(model, dimensions, text);
    const hit = cache.get(key);
    if (hit) return { ...hit, cached: true };
    if (inflight.has(key)) return { ...(await inflight.get(key)), cached: false };
    const p = embed(text);
    inflight.set(key, p);
    try {
      const value = await p;
      cache.set(key, value);
      return { ...value, cached: false };
    } finally {
      inflight.delete(key);
    }
  };
}
