// Retrieval variants compared by scripts/evaluate.mjs. Each returns
// { ranking: chunk[] (top 20), context: chunk[], decision, reasons, timings }.

import { DEFAULT_SELECTION, rankByCosine, selectContext } from "../../lib/assistant/ranking.mjs";
import { prepareQuery } from "../../lib/assistant/query.mjs";
import { retrieveEvidence } from "../../lib/assistant/pipeline.mjs";

const TOP = 20;

/** Phase 5A behaviour, frozen: previous user turn concatenated, semantic ranking, Phase 5A selection, no gate. */
async function baseline(testCase, { index, embedText }) {
  const p = prepareQuery(testCase.query, testCase.previous ?? []);
  const e = await embedText(p.embeddingText);
  const ranked = rankByCosine(e.vector, index.entries);
  const { selected } = selectContext(ranked, DEFAULT_SELECTION);
  return {
    ranking: ranked.slice(0, TOP).map((x) => x.chunk),
    context: selected.map((x) => x.chunk),
    decision: "sufficient",
    reasons: [],
  };
}

/** Variant over the new pipeline with config overrides. */
const pipeline = (config) =>
  async function run(testCase, { index, embedText }) {
    const r = await retrieveEvidence({ query: testCase.query, previous: testCase.previous ?? [], index, embed: embedText, config });
    // An evaluation must never silently degrade: a failed or missing embedding would turn hybrid into lexical.
    if (r.reasons.includes("EMBEDDING_UNAVAILABLE")) throw new Error(`${testCase.id}: query embedding unavailable (cache miss with --offline, or API failure)`);
    return {
      ranking: r.ranking.map((x) => x.metadata),
      context: r.evidence.map((x) => x.metadata),
      decision: r.status,
      reasons: r.reasons,
      signals: r.signals,
      timings: r.timingsMs,
    };
  };

const RAW_QUERY = { stripOwner: false, gloss: false, carryEntities: false };

export const VARIANTS = {
  baseline,
  semantic: pipeline({ mode: "semantic" }),
  lexical: pipeline({ mode: "lexical" }),
  hybrid: pipeline({ mode: "hybrid" }),
  // Ablations: what each query-processing step contributes to hybrid retrieval.
  "hybrid:raw-query": pipeline({ mode: "hybrid", query: RAW_QUERY }),
  "hybrid:no-gloss": pipeline({ mode: "hybrid", query: { gloss: false } }),
  "hybrid:keep-owner": pipeline({ mode: "hybrid", query: { stripOwner: false } }),
  "hybrid:no-carry": pipeline({ mode: "hybrid", query: { carryEntities: false } }),
  "semantic:raw-query": pipeline({ mode: "semantic", query: RAW_QUERY }),
  "hybrid:no-intent": pipeline({ mode: "hybrid", fusion: { intentWeight: 0 } }),
  "hybrid:no-collapse": pipeline({ mode: "hybrid", fusion: { intentCollapse: false } }),
  "hybrid:fill-all": pipeline({ mode: "hybrid", selection: { semanticFloor: 10 } }),
  "hybrid:no-target": pipeline({ mode: "hybrid", gate: { rejectGeneral: false } }),
  "hybrid:no-gate": pipeline({ mode: "hybrid", gate: { disabled: true } }),
};
