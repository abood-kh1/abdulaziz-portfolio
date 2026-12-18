#!/usr/bin/env node
// Manual retrieval over lib/assistant/index.json. Semantic and hybrid modes make ONE paid embeddings call per query.
//
//   npm run kb:search -- "What is SiteAware?"
//   npm run kb:search -- "شو قاعدة البيانات المستخدمة فيه؟" --previous "احكيلي عن مشروع وصال"
//   npm run kb:search -- "query" --mode semantic|lexical|hybrid   (default hybrid)
//   npm run kb:search -- "query" --debug                          (ranks, scores, exclusions, signals, stage timings)
//   options: --k <candidates> --final <n> --max-faq <n> --max-per-doc <n> --candidates --json
//            --repeat <n> (re-run the same query n times in this process: shows cold vs warm-cache latency)
//            --index <file> --env-file <file>
//
// Never prints vectors or the API key.

import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "./lib/embeddings.mjs";
import { RETRIEVAL_CONFIG } from "../lib/assistant/config.mjs";
import { createEmbeddingCache, withEmbeddingCache } from "../lib/assistant/embedding-cache.mjs";
import { loadIndex } from "../lib/assistant/index-store.mjs";
import { retrieveEvidence, RetrievalError } from "../lib/assistant/pipeline.mjs";
import { createOpenAIEmbedder, queryCostUsd } from "../lib/assistant/query-embedding.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const VALUE_FLAGS = new Set(["--k", "--final", "--max-faq", "--max-per-doc", "--previous", "--index", "--env-file", "--mode", "--repeat"]);
const BOOL_FLAGS = new Set(["--json", "--candidates", "--debug"]);
const opts = {};
const words = [];
for (let i = 0; i < args.length; i++) {
  if (VALUE_FLAGS.has(args[i])) {
    if (args[i + 1] === undefined) usage(`${args[i]} needs a value`);
    opts[args[i]] = args[++i];
  } else if (BOOL_FLAGS.has(args[i])) opts[args[i]] = true;
  else if (args[i].startsWith("--")) usage(`unknown option ${args[i]}`);
  else words.push(args[i]);
}
const query = words.join(" ");

function usage(msg) {
  console.error(`${msg}\nUsage: npm run kb:search -- "your question" [--mode hybrid|semantic|lexical] [--previous "earlier question"] [--debug] [--k 12] [--final 8] [--max-faq 2] [--max-per-doc 3] [--candidates] [--json] [--repeat n]`);
  process.exit(2);
}
const int = (flag, min = 0) => {
  if (opts[flag] === undefined) return undefined;
  const n = Number(opts[flag]);
  if (!Number.isInteger(n) || n < min) usage(`${flag} must be an integer ≥ ${min}`);
  return n;
};
const mode = opts["--mode"] ?? RETRIEVAL_CONFIG.mode;
if (!["hybrid", "semantic", "lexical"].includes(mode)) usage(`--mode must be hybrid, semantic or lexical`);
const selection = Object.fromEntries(
  Object.entries({ candidateK: int("--k"), finalK: int("--final"), maxFaq: int("--max-faq"), maxPerDocument: int("--max-per-doc") }).filter(([, v]) => v !== undefined),
);
const config = { mode, selection };
const previous = opts["--previous"] ? [{ role: "user", content: opts["--previous"] }] : [];
const repeat = int("--repeat", 1) ?? 1;

try {
  const index = loadIndex(opts["--index"] ? resolve(opts["--index"]) : join(ROOT, "lib", "assistant", "index.json"));
  // Validate before loading settings, so empty input never needs a key or makes a request.
  if (!query.trim()) throw new RetrievalError("empty_query", "query is empty");

  let embed;
  if (mode !== "lexical") {
    loadEnvFile(opts["--env-file"] ? resolve(opts["--env-file"]) : join(ROOT, ".env.local"));
    const apiKey = process.env.OPENAI_API_KEY?.trim();
    if (!apiKey) throw new RetrievalError("missing_api_key", "OPENAI_API_KEY is not set. Put it in .env.local at the project root, or use --mode lexical.");
    const configured = process.env.OPENAI_EMBEDDING_MODEL?.trim();
    if (configured && configured !== index.model) {
      throw new RetrievalError("model_mismatch", `OPENAI_EMBEDDING_MODEL is ${configured} but the index was built with ${index.model}`);
    }
    const { default: OpenAI } = await import("openai");
    const client = new OpenAI({ apiKey, maxRetries: RETRIEVAL_CONFIG.embedding.maxRetries, timeout: RETRIEVAL_CONFIG.embedding.timeoutMs });
    const cache = createEmbeddingCache({ maxEntries: RETRIEVAL_CONFIG.embedding.cacheSize, ttlMs: RETRIEVAL_CONFIG.embedding.cacheTtlMs });
    embed = withEmbeddingCache(createOpenAIEmbedder(client, { model: index.model, dimensions: index.dimensions }), cache, { model: index.model, dimensions: index.dimensions });
  }

  const runs = [];
  for (let i = 0; i < repeat; i++) runs.push(await retrieveEvidence({ query, previous, index, embed, config }));
  const r = runs.at(-1);

  if (opts["--json"]) {
    const strip = ({ metadata, ...rest }) => rest;
    console.log(
      JSON.stringify(
        {
          ...r,
          config: { mode: r.config.mode, ...r.config.selection }, // flat view, as in earlier versions
          retrievalConfig: r.config,
          results: r.evidence.map(strip), // earlier name for the selected evidence
          evidence: r.evidence.map(strip),
          withheld: r.withheld.map(strip),
          ranking: r.ranking.map(strip),
          runs: runs.map((x) => ({ cached: x.usage.cached, timingsMs: x.timingsMs })),
        },
        null,
        2,
      ),
    );
  } else {
    print(r, runs);
  }
} catch (err) {
  const code = err instanceof RetrievalError ? `${err.code}: ` : "";
  console.error(`Error: ${code}${err.message}`);
  process.exit(1);
}

function print(r, runs) {
  const s = r.config.selection;
  const tok = r.usage.embeddingTokens;
  const cost = tok == null ? "n/a" : `$${queryCostUsd(tok, r.model)?.toFixed(7) ?? "n/a"}`;
  const ms = (x) => `${x.toFixed(x < 10 ? 1 : 0)} ms`;
  const q = r.query;
  console.log(`Query:      ${q.original}  [${q.language}]${previous.length ? (q.isFollowUp ? "  (+ previous turn: subject carried over)" : "  (+ previous turn: not needed)") : ""}`);
  console.log(`Mode:       ${r.mode}   intent ${q.intent}${q.entities.length ? `   entities ${q.entities.join(", ")}` : ""}${q.concepts.length ? `   concepts ${q.concepts.join(", ")}` : ""}`);
  console.log(`Model:      ${r.model}, ${r.dimensions} dimensions, knowledge ${r.knowledgeVersion}`);
  console.log(`Latency:    ${ms(r.timingsMs.total)} (embedding ${ms(r.timingsMs.embedding)}${r.usage.cached === null ? "" : r.usage.cached ? ", cache hit" : ", cache miss"})`);
  if (runs.length > 1) console.log(`Runs:       ${runs.map((x, i) => `#${i + 1} ${ms(x.timingsMs.total)}${x.usage.cached ? " (cached)" : ""}`).join(", ")}`);
  console.log(`Usage:      ${tok ?? "n/a"} query tokens, ~${cost}`);
  console.log(`Decision:   ${r.status.toUpperCase()} (${r.scope})${r.reasons.length ? `  reasons: ${r.reasons.join(", ")}` : ""}`);
  console.log(`Selection:  top ${s.candidateK} candidates → ${r.evidence.length}/${s.finalK} evidence chunks; max FAQ ${s.maxFaq}, max ${s.maxPerDocument} per document`);
  console.log("");
  const list = r.evidence.length ? r.evidence : r.withheld;
  if (!r.evidence.length) console.log(r.withheld.length ? "No usable evidence. Best candidates (withheld):" : "No candidates.");
  list.forEach((x, i) => {
    const via = x.via && x.via !== "candidate" ? `  ← ${x.via}` : "";
    const score = x.semanticScore === null ? "   -  " : x.semanticScore.toFixed(4);
    console.log(`${String(i + 1).padStart(2)}. ${score}  #${x.rank}  ${x.chunkId}  [${x.authority}, ${x.lang}]${via}`);
    if (opts["--debug"]) console.log(`    semantic #${x.semanticRank ?? "-"}  lexical #${x.lexicalRank ?? "-"} ${x.lexicalScore ? x.lexicalScore.toFixed(2) : ""}${x.matchedTerms.length ? ` [${x.matchedTerms.join(" ")}]` : ""}  fused ${x.fused.toFixed(4)}`);
    console.log(`    ${x.title} › ${x.section}`);
    console.log(`    ${x.preview}`);
  });
  if (opts["--debug"]) {
    console.log(`\nNormalized: ${q.normalized}`);
    console.log(`Embedded:   ${q.embeddingText}`);
    console.log(`BM25 terms: ${q.lexicalTerms.map((t) => (t.weight === 1 ? t.term : `${t.term}×${t.weight}`)).join(" ")}`);
    const sg = r.signals;
    console.log(`Signals:    semanticTop ${sg.semanticTop?.toFixed(3) ?? "-"}, termCoverage ${sg.termCoverage.toFixed(2)}, agreement ${sg.agreement ?? "-"}, entity ${sg.entityMatch}, concept ${sg.conceptMatch}, ownerReference ${sg.ownerReference}`);
    const an = r.answerability;
    console.log(`Answerability: target ${an.questionTarget}${an.requestedDetail.length ? `, asks for ${an.requestedDetail.join("/")} (not verified by retrieval)` : ""}${an.limitations.length ? `, ${an.limitations.length} limitation statement(s) in evidence` : ""}`);
    for (const l of an.limitations.slice(0, 3)) console.log(`    - ${l.chunkId}: ${l.text.slice(0, 140)}`);
    const t = r.timingsMs;
    console.log(`Stages:     preprocess ${ms(t.preprocess)}, embedding ${ms(t.embedding)}, lexical ${ms(t.lexical)} (parallel), semantic ${ms(t.semantic)}, fusion ${ms(t.fusion)}, selection ${ms(t.selection)}, gate ${ms(t.gate)}, total ${ms(t.total)}`);
  }
  if (r.excluded.length) console.log(`\nExcluded: ${r.excluded.map((e) => `${e.chunkId} #${e.rank} (${e.reason})`).join(", ")}`);
  if (opts["--candidates"]) {
    console.log(`\nTop ${r.ranking.length} fused ranking:`);
    for (const x of r.ranking) console.log(`  #${String(x.rank).padStart(2)} sem ${x.semanticScore === null ? "  -  " : x.semanticScore.toFixed(4)} (#${x.semanticRank ?? "-"})  lex #${x.lexicalRank ?? "-"}  ${x.chunkId}  [${x.authority}]`);
  }
}
