// Hybrid retrieval pipeline: understand → (embed ∥ BM25) → cosine rank → RRF → select → assess.
// Returns a structured outcome for a future answer layer. No answer generation happens here.

import { resolveConfig } from "./config.mjs";
import { reciprocalRankFusion } from "./fusion.mjs";
import { assessRelevance, relevanceSignals } from "./gate.mjs";
import { evidenceLimitations, requestedDetail } from "./answerability.mjs";
import { buildLexicalIndex, searchLexical, termCoverage } from "./lexical.mjs";
import { rankByCosine, RetrievalError } from "./ranking.mjs";
import { selectEvidence } from "./selection.mjs";
import { analyzeQuery } from "./understanding.mjs";

export { RetrievalError };

const lexicalIndexes = new WeakMap();
/** BM25 index for a prepared embedding index, built once and cached alongside it. */
export function lexicalIndexFor(index) {
  let lex = lexicalIndexes.get(index);
  if (!lex) {
    lex = buildLexicalIndex(index.entries);
    lexicalIndexes.set(index, lex);
  }
  return lex;
}

const PREVIEW_CHARS = 220;
function present(item) {
  const { chunk } = item;
  const body = chunk.text.slice(chunk.text.indexOf("\n\n") + 2 || 0).replace(/\s+/g, " ").trim();
  return {
    rank: item.rank,
    via: item.via,
    fused: item.fused,
    semanticRank: item.ranks?.semantic ?? null,
    semanticScore: item.semanticScore ?? null,
    lexicalRank: item.ranks?.lexical ?? null,
    lexicalScore: item.lexicalScore ?? null,
    matchedTerms: item.matched ?? [],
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
 * @param {{ query: string, previous?: {role: string, content: string}[], index: any,
 *           embed?: (text: string) => Promise<{vector: number[], tokens: number|null, model: string, cached?: boolean}>,
 *           config?: object, now?: () => number }} args
 * Throws RetrievalError only for invalid input (empty/too long query, bad config, dimension mismatch).
 * Embedding failures degrade to lexical retrieval with reason EMBEDDING_UNAVAILABLE.
 */
export async function retrieveEvidence({ query, previous = [], index, embed, config = {}, now = () => performance.now() }) {
  const cfg = resolveConfig(config);
  const t = { start: now() };
  const analysis = analyzeQuery(query, previous, cfg.query); // throws for empty/invalid queries before any API call
  t.preprocess = now();

  const lex = lexicalIndexFor(index);
  const wantSemantic = cfg.mode !== "lexical";
  const wantLexical = cfg.mode !== "semantic";

  // Start the embedding request first, then run BM25 while it is in flight.
  const embedding = wantSemantic && embed ? embed(analysis.embeddingText).then((r) => ({ ok: true, r }), (error) => ({ ok: false, error })) : null;
  const tLex0 = now();
  const lexicalAll = searchLexical(lex, analysis.lexicalTerms);
  const lexical = wantLexical ? lexicalAll : [];
  t.lexical = now() - tLex0;
  const coverage = termCoverage(lex, analysis.lexicalTerms);

  const reasons = [];
  let semantic = [];
  let usage = { embeddingTokens: null, cached: null };
  const tEmb0 = now();
  if (embedding) {
    const res = await embedding;
    t.embedding = now() - tEmb0;
    if (res.ok) {
      if (res.r.vector.length !== index.dimensions) {
        throw new RetrievalError("dimension_mismatch", `query has ${res.r.vector.length} dimensions, index has ${index.dimensions}`);
      }
      const tSem0 = now();
      semantic = rankByCosine(res.r.vector, index.entries);
      t.semantic = now() - tSem0;
      usage = { embeddingTokens: res.r.tokens ?? null, cached: res.r.cached ?? null };
    } else {
      reasons.push("EMBEDDING_UNAVAILABLE");
      if (res.error?.timedOut) reasons.push("EMBEDDING_TIMEOUT");
    }
  } else if (wantSemantic) {
    reasons.push("EMBEDDING_UNAVAILABLE");
  }
  const effectiveMode = cfg.mode === "hybrid" && !semantic.length ? "lexical_fallback" : cfg.mode === "semantic" && !semantic.length ? "unavailable" : cfg.mode;

  // Fusion. The entity list ranks the named project's chunks (in semantic, else lexical, order).
  const tFuse0 = now();
  const semScore = new Map(semantic.map((x) => [x.chunk.chunkId, x.score]));
  const lexScore = new Map(lexicalAll.map((x) => [x.chunk.chunkId, x]));
  const focusDocs = new Set(analysis.entities.flatMap((e) => e.docs));
  const base = semantic.length ? semantic : lexicalAll;
  const entityItems = focusDocs.size ? base.filter((x) => focusDocs.has(x.chunk.docId.slice(0, 2))).map((x, i) => ({ chunk: x.chunk, rank: i + 1 })) : [];
  // A question about several projects is answered by project documents, not by general skill summaries.
  let intentItems = [];
  if (analysis.multiProject && cfg.fusion.intentWeight > 0) {
    // Project chunks ordered by their combined semantic + lexical position; with intentCollapse, each project
    // document first contributes its single best chunk, so every relevant project gets a high position.
    const projectRank = reciprocalRankFusion([
      { name: "s", items: semantic.filter((x) => x.chunk.category === "project").map((x, i) => ({ chunk: x.chunk, rank: i + 1 })) },
      { name: "l", items: lexicalAll.filter((x) => x.chunk.category === "project").map((x, i) => ({ chunk: x.chunk, rank: i + 1 })) },
    ], cfg.fusion.k);
    let ordered = projectRank;
    if (cfg.fusion.intentCollapse) {
      const firstOfDoc = new Set();
      const heads = projectRank.filter((x) => (firstOfDoc.has(x.chunk.docId) ? false : firstOfDoc.add(x.chunk.docId)));
      ordered = [...heads, ...projectRank.filter((x) => !heads.includes(x))];
    }
    intentItems = ordered.map((x, i) => ({ chunk: x.chunk, rank: i + 1 }));
  }
  const depth = cfg.fusion.depth;
  let fused;
  if (effectiveMode === "semantic") fused = semantic.map((x) => ({ chunk: x.chunk, rank: x.rank, fused: x.score, ranks: { semantic: x.rank } }));
  else if (effectiveMode === "lexical" || effectiveMode === "lexical_fallback") fused = lexical.length ? lexical.map((x) => ({ chunk: x.chunk, rank: x.rank, fused: x.score, ranks: { lexical: x.rank } })) : [];
  else if (effectiveMode === "unavailable") fused = [];
  else {
    fused = reciprocalRankFusion(
      [
        { name: "semantic", items: semantic.slice(0, depth), weight: cfg.fusion.semanticWeight },
        { name: "lexical", items: lexical.slice(0, depth), weight: cfg.fusion.lexicalWeight },
        ...(entityItems.length ? [{ name: "entity", items: entityItems.slice(0, depth), weight: cfg.fusion.entityWeight }] : []),
        ...(intentItems.length ? [{ name: "intent", items: intentItems.slice(0, depth), weight: cfg.fusion.intentWeight }] : []),
      ],
      cfg.fusion.k,
    );
  }
  for (const f of fused) {
    if (semScore.has(f.chunk.chunkId)) f.semanticScore = semScore.get(f.chunk.chunkId);
    const l = lexScore.get(f.chunk.chunkId);
    f.lexicalScore = l?.score ?? 0;
    f.matched = l?.matched ?? [];
    f.ranks = { ...f.ranks, semantic: semantic.length ? (semantic.find((x) => x.chunk.chunkId === f.chunk.chunkId)?.rank ?? null) : null, lexical: l?.rank ?? null };
  }
  t.fusion = now() - tFuse0;

  const tSel0 = now();
  const { selected, excluded } = selectEvidence(fused, analysis, cfg.selection);
  t.selection = now() - tSel0;

  const tGate0 = now();
  const signals = relevanceSignals({ analysis, semantic, lexical: lexicalAll, coverage });
  const assessment = assessRelevance(signals, selected, cfg.gate);
  if (effectiveMode === "lexical_fallback" && assessment.status === "sufficient") assessment.status = "weak";
  t.gate = now() - tGate0;
  t.total = now() - t.start;

  const usable = assessment.status !== "insufficient";
  return {
    status: assessment.status,
    scope: assessment.scope,
    reasons: [...new Set([...reasons, ...assessment.reasons])],
    mode: effectiveMode,
    query: {
      original: analysis.original,
      normalized: analysis.normalized,
      language: analysis.language,
      intent: analysis.intent,
      entities: analysis.entities.map((e) => e.id),
      carriedEntities: analysis.carriedEntities.map((e) => e.id),
      concepts: analysis.concepts,
      isFollowUp: analysis.isFollowUp,
      topicChange: analysis.topicChange,
      embeddingText: analysis.embeddingText,
      lexicalTerms: analysis.lexicalTerms,
    },
    model: index.model,
    dimensions: index.dimensions,
    knowledgeVersion: index.knowledgeVersion,
    config: cfg,
    signals,
    usage,
    timingsMs: {
      preprocess: t.preprocess - t.start,
      embedding: t.embedding ?? 0,
      lexical: t.lexical,
      semantic: t.semantic ?? 0,
      fusion: t.fusion,
      selection: t.selection,
      gate: t.gate,
      total: t.total,
    },
    evidence: usable ? selected.map(present) : [],
    withheld: usable ? [] : selected.map(present),
    excluded: excluded.map(({ item, reason }) => ({ chunkId: item.chunk.chunkId, rank: item.rank, reason })),
    ranking: fused.slice(0, 20).map(present),
    // Hints for answer generation. `status` is topical sufficiency only: it does not mean the specific detail asked
    // for (an amount, a count, a name, a metric, a date) is stated in the evidence. See evaluation/KNOWLEDGE-ENHANCEMENT-REPORT.md.
    answerability: {
      questionTarget: signals.questionTarget,
      requestedDetail: requestedDetail(analysis.query),
      limitations: usable ? evidenceLimitations(selected) : [],
      detailVerified: false,
    },
  };
}
