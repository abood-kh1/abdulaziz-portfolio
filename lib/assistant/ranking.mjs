// Pure ranking and context selection for the portfolio assistant.
// No I/O and no API calls: everything here works on vectors and chunk metadata, so it is unit-testable.

/** @typedef {{ candidateK: number, finalK: number, maxFaq: number, maxPerDocument: number, expansionRankLimit: number }} SelectionConfig */

/** Hypotheses from the Phase 3 review; not tuned yet. No similarity threshold is applied. */
export const DEFAULT_SELECTION = Object.freeze({
  candidateK: 12, // nearest chunks considered
  finalK: 8, // chunks passed on as context
  maxFaq: 2, // derived FAQ chunks allowed in the context
  maxPerDocument: 3, // chunks from any one canonical document
  expansionRankLimit: 24, // a canonical chunk pulled in through an FAQ's canonicalSourceIds must rank at least this high overall
});

export class RetrievalError extends Error {
  /** @param {string} code @param {string} message */
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function norm(v) {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i] * v[i];
  return Math.sqrt(s);
}

/** Cosine similarity in [-1, 1]. A zero vector has no direction, so its similarity is 0 (never NaN). */
export function cosineSimilarity(a, b) {
  if (a.length !== b.length) throw new RetrievalError("dimension_mismatch", `vectors have ${a.length} and ${b.length} dimensions`);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / Math.sqrt(na * nb);
}

/** Returns a unit-length Float32Array copy; throws on non-finite values or a zero vector. */
export function toUnitVector(v, label = "vector") {
  const n = norm(v);
  if (!Number.isFinite(n)) throw new RetrievalError("invalid_vector", `${label} contains non-finite values`);
  if (n === 0) throw new RetrievalError("zero_vector", `${label} is a zero vector`);
  const out = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) out[i] = v[i] / n;
  return out;
}

/**
 * Scores every entry against the query and returns all of them, best first.
 * `entries` carry a precomputed unit vector in `unit`; ties keep index order (stable sort).
 */
export function rankByCosine(queryVector, entries) {
  if (!entries.length) return [];
  const dims = entries[0].unit.length;
  if (queryVector.length !== dims) {
    throw new RetrievalError("dimension_mismatch", `query has ${queryVector.length} dimensions, index has ${dims}`);
  }
  const q = toUnitVector(queryVector, "query embedding");
  const scored = entries.map((entry, i) => {
    const u = entry.unit;
    let dot = 0;
    for (let d = 0; d < dims; d++) dot += q[d] * u[d];
    return { entry, score: dot, order: i };
  });
  scored.sort((a, b) => b.score - a.score || a.order - b.order);
  return scored.map((s, i) => ({ chunk: s.entry.chunk, score: s.score, rank: i + 1 }));
}

const isFaq = (chunk) => chunk.authority !== "canonical";
const dupKey = (chunk) => chunk.contentHash ?? chunk.text;

/**
 * Chooses the context from a full ranking (best first).
 *  1. Take the top `candidateK`, skipping duplicates (same id or same content).
 *  2. Accept canonical chunks up to `maxPerDocument` per document, and FAQ chunks up to `maxFaq`.
 *  3. For each accepted FAQ chunk, add the best canonical chunk from its canonicalSourceIds that is not already
 *     included, if it ranks within `expansionRankLimit` overall (so irrelevant evidence is never forced in).
 *  4. Keep at most `finalK`: canonical evidence first (by score), then FAQ; overflow drops the lowest FAQ first.
 * Returns the selected items (with `via` explaining why each is there) and what was skipped.
 * @param {{chunk: any, score: number, rank: number}[]} ranked
 * @param {Partial<SelectionConfig>} [options]
 */
export function selectContext(ranked, options = {}) {
  const cfg = { ...DEFAULT_SELECTION, ...options };
  for (const [k, v] of Object.entries(cfg)) {
    if (!Number.isInteger(v) || v < 0) throw new RetrievalError("invalid_config", `${k} must be a non-negative integer`);
  }
  if (cfg.finalK < 1 || cfg.candidateK < 1) throw new RetrievalError("invalid_config", "candidateK and finalK must be at least 1");

  const seen = new Set();
  const perDoc = new Map();
  const canonical = [];
  const faq = [];
  const skipped = [];
  const docOf = (chunk) => chunk.docId.slice(0, 2);

  const tryAccept = (item, via) => {
    const { chunk } = item;
    if (seen.has(chunk.chunkId) || seen.has(dupKey(chunk))) return { ok: false, reason: "duplicate" };
    if (isFaq(chunk)) {
      if (faq.length >= cfg.maxFaq) return { ok: false, reason: "faq_cap" };
    } else if ((perDoc.get(chunk.docId) ?? 0) >= cfg.maxPerDocument) {
      return { ok: false, reason: "document_cap" };
    }
    seen.add(chunk.chunkId);
    seen.add(dupKey(chunk));
    if (isFaq(chunk)) faq.push({ ...item, via });
    else {
      perDoc.set(chunk.docId, (perDoc.get(chunk.docId) ?? 0) + 1);
      canonical.push({ ...item, via });
    }
    return { ok: true };
  };

  for (const item of ranked.slice(0, cfg.candidateK)) {
    const r = tryAccept(item, "candidate");
    if (!r.ok) skipped.push({ chunkId: item.chunk.chunkId, rank: item.rank, score: item.score, reason: r.reason });
  }

  // Canonical evidence for accepted FAQ chunks.
  for (const f of [...faq]) {
    const sources = new Set(f.chunk.canonicalSourceIds ?? []);
    if (!sources.size) continue;
    const best = ranked.find(
      (x) => !isFaq(x.chunk) && sources.has(docOf(x.chunk)) && !seen.has(x.chunk.chunkId) && !seen.has(dupKey(x.chunk)) && (perDoc.get(x.chunk.docId) ?? 0) < cfg.maxPerDocument,
    );
    if (best && best.rank <= cfg.expansionRankLimit) tryAccept(best, `canonical-for:${f.chunk.chunkId}`);
  }

  const byScore = (a, b) => b.score - a.score || a.rank - b.rank;
  canonical.sort(byScore);
  faq.sort(byScore);
  const faqKept = faq.slice(0, Math.max(0, cfg.finalK - Math.min(canonical.length, cfg.finalK)));
  const canonicalKept = canonical.slice(0, cfg.finalK - faqKept.length);
  for (const x of [...canonical.slice(canonicalKept.length), ...faq.slice(faqKept.length)]) {
    skipped.push({ chunkId: x.chunk.chunkId, rank: x.rank, score: x.score, reason: "final_limit" });
  }
  return { selected: [...canonicalKept, ...faqKept], skipped };
}
