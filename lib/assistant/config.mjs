// Central retrieval configuration. Every tunable lives here; values were chosen on the dev split of
// evaluation/retrieval-eval.jsonl and checked on its held-out test split (see evaluation/README.md).

export const RETRIEVAL_CONFIG = Object.freeze({
  /** "hybrid" (semantic + BM25 via RRF), "semantic" or "lexical". */
  mode: "hybrid",
  query: Object.freeze({
    stripOwner: true, // the owner's name is in every document and only adds noise to the query
    gloss: true, // append corpus terms for recognised concepts (bridges Arabic questions to English text)
    carryEntities: true, // follow-ups ("it", "فيه") inherit the project named in the previous user turn
  }),
  fusion: Object.freeze({
    k: 60, // standard RRF constant
    depth: 30, // how many items of each ranking enter fusion
    semanticWeight: 1,
    lexicalWeight: 1,
    entityWeight: 1, // extra list: chunks of the named project's document, in semantic order
    intentWeight: 1, // extra list for multi-project questions: project-document chunks (semantic + lexical order)
    intentCollapse: true, // ... with each project document's best chunk first (dev: Arabic AI-projects coverage 0.33 → 0.67)
  }),
  selection: Object.freeze({
    candidateK: 12,
    finalK: 8,
    maxFaq: 2,
    maxPerDocument: 3,
    maxPerDocumentFocused: 4, // a question about one named project may use more of that project's sections
    maxPerDocumentMulti: 3, // multi-project questions: diversity comes from round-robin selection, not a lower cap
    expansionRankLimit: 24,
    semanticFloor: 0.12, // drop candidates this far below the best cosine unless BM25 also matched them
  }),
  gate: Object.freeze({
    // Calibrated on the dev split; see lib/assistant/gate.mjs for how each is used.
    minSemanticNoDomain: 0.3,
    minSemanticWeak: 0.22,
    minCoverageNoDomain: 0.5,
  }),
  embedding: Object.freeze({
    timeoutMs: 8000,
    maxRetries: 1,
    cacheSize: 500,
    cacheTtlMs: 10 * 60 * 1000,
  }),
});

/** Deep-merges overrides into the defaults (one level per section). */
export function resolveConfig(overrides = {}) {
  const out = { ...RETRIEVAL_CONFIG };
  for (const [k, v] of Object.entries(overrides ?? {})) {
    if (v && typeof v === "object" && !Array.isArray(v) && typeof RETRIEVAL_CONFIG[k] === "object") out[k] = { ...RETRIEVAL_CONFIG[k], ...v };
    else if (v !== undefined) out[k] = v;
  }
  if (!["hybrid", "semantic", "lexical"].includes(out.mode)) throw new Error(`unknown retrieval mode "${out.mode}"`);
  return out;
}
