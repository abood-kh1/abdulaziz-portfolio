// Evidence selection from a fused ranking. Unlike the Phase 5A selectContext (kept in ranking.mjs as the
// baseline), it does not fill every slot, adapts per-document limits to the question, and spreads
// multi-project questions across documents.

const isFaq = (chunk) => chunk.authority !== "canonical";
const dupKey = (chunk) => chunk.contentHash ?? chunk.text;
const docOf = (chunk) => chunk.docId.slice(0, 2);

/**
 * @param fused  items best first: { chunk, rank, semanticScore?, lexicalScore?, ranks }
 * @param analysis  from analyzeQuery (intent, entities, multiProject)
 * @param cfg  RETRIEVAL_CONFIG.selection
 * @returns { selected, excluded } — selected items carry `via`; excluded items carry `reason`.
 */
export function selectEvidence(fused, analysis, cfg) {
  const perDocLimit = analysis.multiProject ? cfg.maxPerDocumentMulti : analysis.entities.length === 1 ? cfg.maxPerDocumentFocused : cfg.maxPerDocument;
  const focusDocs = new Set(analysis.entities.flatMap((e) => e.docs));
  const semTop = Math.max(...fused.map((x) => x.semanticScore ?? -Infinity));

  const excluded = [];
  const seen = new Set();
  const perDoc = new Map();
  const canonical = [];
  const faq = [];
  const limitFor = (chunk) => (focusDocs.has(docOf(chunk)) ? Math.max(perDocLimit, cfg.maxPerDocumentFocused) : perDocLimit);

  const accept = (item, via) => {
    const { chunk } = item;
    if (seen.has(chunk.chunkId) || seen.has(dupKey(chunk))) return "duplicate";
    if (isFaq(chunk)) {
      if (faq.length >= cfg.maxFaq) return "faq_cap";
    } else if ((perDoc.get(chunk.docId) ?? 0) >= limitFor(chunk)) return "document_cap";
    seen.add(chunk.chunkId);
    seen.add(dupKey(chunk));
    const accepted = { ...item, via, order: canonical.length + faq.length };
    if (isFaq(chunk)) faq.push(accepted);
    else {
      perDoc.set(chunk.docId, (perDoc.get(chunk.docId) ?? 0) + 1);
      canonical.push(accepted);
    }
    return null;
  };

  // Relevance floor relative to the best semantic match; BM25 support keeps an item regardless.
  const pool = [];
  for (const item of fused.slice(0, cfg.candidateK)) {
    const weakSemantic = item.semanticScore !== undefined && Number.isFinite(semTop) && item.semanticScore < semTop - cfg.semanticFloor;
    if (weakSemantic && !(item.lexicalScore > 0)) excluded.push({ item, reason: "below_relevance_floor" });
    else pool.push(item);
  }

  if (analysis.multiProject) {
    // Round 1: the best item of each document; round 2: the rest, within limits.
    const firstOfDoc = new Set();
    const round1 = pool.filter((x) => (firstOfDoc.has(x.chunk.docId) ? false : firstOfDoc.add(x.chunk.docId)));
    const round2 = pool.filter((x) => !round1.includes(x));
    for (const item of [...round1, ...round2]) {
      const r = accept(item, "candidate");
      if (r) excluded.push({ item, reason: r });
    }
  } else {
    for (const item of pool) {
      const r = accept(item, "candidate");
      if (r) excluded.push({ item, reason: r });
    }
  }

  // Canonical evidence behind each accepted FAQ chunk, if it ranks well enough on its own.
  for (const f of [...faq]) {
    const sources = new Set(f.chunk.canonicalSourceIds ?? []);
    const best = fused.find((x) => !isFaq(x.chunk) && sources.has(docOf(x.chunk)) && !seen.has(x.chunk.chunkId) && !seen.has(dupKey(x.chunk)));
    if (best && best.rank <= cfg.expansionRankLimit) accept(best, `canonical-for:${f.chunk.chunkId}`);
  }

  // Trim in acceptance order (which, for multi-project questions, is round-robin across documents), so the limit
  // removes second chunks of a document before the only chunk of another; then present by rank.
  const byRank = (a, b) => a.rank - b.rank;
  const byOrder = (a, b) => a.order - b.order;
  canonical.sort(analysis.multiProject ? byOrder : byRank);
  faq.sort(byRank);
  const faqKept = faq.slice(0, Math.max(0, cfg.finalK - Math.min(canonical.length, cfg.finalK)));
  const canonicalKept = canonical.slice(0, cfg.finalK - faqKept.length);
  for (const item of [...canonical.slice(canonicalKept.length), ...faq.slice(faqKept.length)]) excluded.push({ item, reason: "final_limit" });
  return { selected: [...canonicalKept.sort(byRank), ...faqKept].map(({ order, ...x }) => x), excluded };
}
