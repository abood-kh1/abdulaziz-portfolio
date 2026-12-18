// Retrieval evaluation metrics. Pure functions over chunk ID lists; no I/O.
import { LIMITATION_PATTERN } from "../../lib/assistant/answerability.mjs";

//
// Relevance grades for a query:
//   2  chunk is a member of one of the query's evidence groups (verified supporting evidence)
//   1  other canonical chunk from an expected document, or an FAQ chunk whose canonicalSourceIds include one
//   0  anything else

export function gradeFor(testCase, chunk) {
  if (testCase.evidence_groups.some((g) => g.includes(chunk.chunkId))) return 2;
  const docs = new Set(testCase.expected_canonical_docs);
  if (chunk.authority === "canonical") return docs.has(chunk.docId.slice(0, 2)) ? 1 : 0;
  return (chunk.canonicalSourceIds ?? []).some((d) => docs.has(d)) ? 1 : 0;
}

/** Fraction of evidence groups with at least one member among the first k chunks. */
export function groupRecallAt(testCase, chunks, k) {
  const groups = testCase.evidence_groups;
  if (!groups.length) return null;
  const top = new Set(chunks.slice(0, k).map((c) => c.chunkId));
  return groups.filter((g) => g.some((id) => top.has(id))).length / groups.length;
}

/** Fraction of the first k positions holding a relevant (grade ≥ 1) chunk. Missing positions count as non-relevant. */
export function precisionAt(testCase, chunks, k) {
  return chunks.slice(0, k).filter((c) => gradeFor(testCase, c) > 0).length / k;
}

/** 1 / rank of the first grade-2 chunk, or 0 if none is ranked. */
export function reciprocalRank(testCase, chunks) {
  const i = chunks.findIndex((c) => gradeFor(testCase, c) === 2);
  return i < 0 ? 0 : 1 / (i + 1);
}

/** nDCG@k with graded relevance; the ideal ranking uses every graded chunk in the corpus. */
export function ndcgAt(testCase, chunks, k, corpus) {
  const dcg = (grades) => grades.slice(0, k).reduce((s, g, i) => s + (2 ** g - 1) / Math.log2(i + 2), 0);
  const ideal = dcg(corpus.map((c) => gradeFor(testCase, c)).sort((a, b) => b - a));
  return ideal === 0 ? null : dcg(chunks.map((c) => gradeFor(testCase, c))) / ideal;
}

/**
 * Fraction of required facts present in the selected context. Each fact is "alt1|alt2|…" and is satisfied when any
 * alternative occurs in the normalised context text. Facts are chunk-ID independent, so they compare indexes fairly.
 */
export function factCoverage(testCase, context, normalize) {
  const facts = testCase.required_facts ?? [];
  if (!facts.length) return null;
  const text = normalize(context.map((c) => c.text ?? "").join("\n"));
  return facts.filter((f) => f.split("|").some((alt) => text.includes(normalize(alt)))).length / facts.length;
}

const mean = (xs) => {
  const v = xs.filter((x) => x !== null && x !== undefined && !Number.isNaN(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/**
 * Scores one variant's outputs.
 * `outputs[i]` = { ranking: chunk[], context: chunk[], decision: "sufficient"|"weak"|"insufficient", timings }
 */
export function summarize(cases, outputs, corpus, { normalize = (s) => s.toLowerCase() } = {}) {
  const per = cases.map((c, i) => {
    const o = outputs[i];
    const answerable = c.expected_behavior === "answer";
    const usable = o.decision !== "insufficient" && o.context.length > 0;
    return {
      id: c.id,
      language: c.language,
      category: c.category,
      behavior: c.expected_behavior,
      split: c.split,
      answerable,
      usable,
      decision: o.decision,
      reasons: o.reasons ?? [],
      r3: answerable ? groupRecallAt(c, o.ranking, 3) : null,
      r5: answerable ? groupRecallAt(c, o.ranking, 5) : null,
      r8: answerable ? groupRecallAt(c, o.ranking, 8) : null,
      p5: answerable ? precisionAt(c, o.ranking, 5) : null,
      mrr: answerable ? reciprocalRank(c, o.ranking) : null,
      ndcg8: answerable ? ndcgAt(c, o.ranking, 8, corpus) : null,
      contextCoverage: answerable ? groupRecallAt(c, o.context, o.context.length || 1) * (o.context.length ? 1 : 0) : null,
      contextPrecision: answerable && o.context.length ? o.context.filter((x) => gradeFor(c, x) > 0).length / o.context.length : null,
      contextSize: o.context.length,
      multiComplete: answerable && c.evidence_groups.length > 1 ? (groupRecallAt(c, o.context, o.context.length || 1) === 1 && o.context.length > 0 ? 1 : 0) : null,
      facts: answerable ? factCoverage(c, o.context, normalize) : null,
      limitationInContext: c.expected_behavior === "unsupported" ? o.context.some((x) => LIMITATION_PATTERN.test(x.text ?? "")) : null,
      top: o.ranking.slice(0, 5).map((x) => x.chunkId),
      semanticTop: o.signals?.semanticTop ?? null,
      termCoverage: o.signals?.termCoverage ?? null,
      timings: o.timings ?? {},
    };
  });

  const agg = (rows) => {
    const ans = rows.filter((r) => r.answerable);
    const oos = rows.filter((r) => r.behavior === "out_of_scope");
    const uns = rows.filter((r) => r.behavior === "unsupported");
    return {
      n: rows.length,
      answerable: ans.length,
      recall3: mean(ans.map((r) => r.r3)),
      recall5: mean(ans.map((r) => r.r5)),
      recall8: mean(ans.map((r) => r.r8)),
      fullRecall5: ans.length ? ans.filter((r) => r.r5 === 1).length / ans.length : null,
      precision5: mean(ans.map((r) => r.p5)),
      mrr: mean(ans.map((r) => r.mrr)),
      ndcg8: mean(ans.map((r) => r.ndcg8)),
      contextCoverage: mean(ans.map((r) => r.contextCoverage)),
      contextPrecision: mean(ans.map((r) => r.contextPrecision)),
      avgContextSize: mean(ans.map((r) => r.contextSize)),
      multiDocComplete: mean(ans.map((r) => r.multiComplete)),
      factCoverage: mean(ans.map((r) => r.facts)),
      unsupportedWithLimitation: uns.length ? uns.filter((r) => r.limitationInContext).length / uns.length : null,
      oosFalseAcceptance: oos.length ? oos.filter((r) => r.usable).length / oos.length : null,
      oosCount: oos.length,
      inScopeFalseRejection: ans.length ? ans.filter((r) => !r.usable).length / ans.length : null,
      unsupportedDecisions: Object.fromEntries(["sufficient", "weak", "insufficient"].map((d) => [d, uns.filter((r) => r.decision === d).length])),
    };
  };

  const groupBy = (key) => Object.fromEntries([...new Set(per.map((r) => r[key]))].sort().map((v) => [v, agg(per.filter((r) => r[key] === v))]));
  return { overall: agg(per), byLanguage: groupBy("language"), byCategory: groupBy("category"), perQuery: per };
}
