// Retrieval pipeline: prepare query → embed (injected) → rank by cosine → select context.
// Shared by the server entry point (lib/assistant/server.ts) and the kb:search CLI.

import { DEFAULT_SELECTION, rankByCosine, RetrievalError, selectContext } from "./ranking.mjs";
import { prepareQuery } from "./query.mjs";

export { DEFAULT_SELECTION, RetrievalError };

const PREVIEW_CHARS = 220;

/** Plain-object view of a chunk for callers: all metadata and text, never the vector. */
function present(item) {
  const { chunk, score, rank, via } = item;
  const body = chunk.text.slice(chunk.text.indexOf("\n\n") + 2 || 0).replace(/\s+/g, " ").trim();
  return {
    rank,
    score,
    via,
    chunkId: chunk.chunkId,
    docId: chunk.docId,
    title: chunk.title,
    authority: chunk.authority,
    section: chunk.sectionPath.at(-1),
    lang: chunk.lang,
    preview: body.length > PREVIEW_CHARS ? `${body.slice(0, PREVIEW_CHARS)}…` : body,
    metadata: chunk,
  };
}

/**
 * @param {{
 *   query: string,
 *   previous?: { role: string, content: string }[],
 *   index: ReturnType<typeof import("./index-store.mjs").prepareIndex>,
 *   embed: (text: string) => Promise<{ vector: number[], tokens: number | null, model: string }>,
 *   options?: Partial<typeof DEFAULT_SELECTION>,
 *   now?: () => number,
 * }} args
 * Throws RetrievalError for invalid queries, configuration or index problems, and embedding failures.
 */
export async function retrieve({ query, previous = [], index, embed, options = {}, now = () => performance.now() }) {
  const prepared = prepareQuery(query, previous); // throws before any API call for empty/invalid input
  const config = { ...DEFAULT_SELECTION, ...options };
  if (!index?.entries?.length) throw new RetrievalError("invalid_index", "index is empty");

  const t0 = now();
  const emb = await embed(prepared.embeddingText);
  const t1 = now();
  if (emb.vector.length !== index.dimensions) {
    throw new RetrievalError("dimension_mismatch", `query has ${emb.vector.length} dimensions, index has ${index.dimensions}`);
  }
  const ranked = rankByCosine(emb.vector, index.entries);
  const { selected, skipped } = selectContext(ranked, config);
  const t2 = now();

  return {
    query: prepared.query,
    queryLanguage: prepared.language,
    usedContext: Boolean(prepared.context),
    model: index.model,
    dimensions: index.dimensions,
    knowledgeVersion: index.knowledgeVersion,
    config,
    usage: { embeddingTokens: emb.tokens },
    timingsMs: { embedding: t1 - t0, ranking: t2 - t1, total: t2 - t0 },
    candidates: ranked.slice(0, config.candidateK).map(present),
    results: selected.map(present),
    skipped,
  };
}
