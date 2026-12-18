#!/usr/bin/env node
// Retrieval evaluation. Retrieval only: no answer generation.
//   --dataset original     evaluation/retrieval-eval.jsonl (78 queries, splits dev/test) — default
//   --dataset independent  evaluation/independent-eval.jsonl (101 queries, splits dev/heldout; frozen before Phase 5B)
//
//   npm run kb:evaluate                         dev split, all variants
//   npm run kb:evaluate -- --split test         held-out split (do not tune on it)
//   npm run kb:evaluate -- --variants baseline,hybrid --verbose
//   options: --dataset original|independent  --split dev|test|heldout|all  --variants a,b  --verbose  --json <file>
//            --offline  --live  --index <file> (evaluate against another index, e.g. a pre-change snapshot)
//
// Evidence groups name chunk IDs. When knowledge edits move content into a new chunk, evaluation/chunk-successors.json
// maps the old ID to its successors, and a successor present in the index satisfies the group. Datasets are not edited.
//
// Query embeddings are real OpenAI embeddings (text-embedding-3-small, the index's model and dimensions).
// They are cached in evaluation/.cache/ (git-ignored) keyed by model, dimensions and the exact embedded text,
// so re-runs are free and deterministic. --offline fails instead of calling the API on a cache miss.
// --live ignores the cache to measure real embedding latency (paid; about 80 tiny requests).

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "./lib/embeddings.mjs";
import { summarize } from "./lib/eval-metrics.mjs";
import { VARIANTS } from "./lib/eval-variants.mjs";
import { loadIndex } from "../lib/assistant/index-store.mjs";
import { createOpenAIEmbedder } from "../lib/assistant/query-embedding.mjs";
import { normalizeForMatch } from "../lib/assistant/text.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATASETS = {
  original: join(ROOT, "evaluation", "retrieval-eval.jsonl"),
  independent: join(ROOT, "evaluation", "independent-eval.jsonl"),
};
const SUCCESSORS = join(ROOT, "evaluation", "chunk-successors.json");
const SUPPLEMENTS = join(ROOT, "evaluation", "evidence-supplements.json");
const SUPERSEDED = join(ROOT, "evaluation", "superseded-expectations.json");
const CACHE = join(ROOT, "evaluation", ".cache", "query-embeddings.json");

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const datasetName = opt("--dataset", "original");
if (!DATASETS[datasetName]) throw new Error("--dataset must be original or independent");
const split = opt("--split", "dev");
const variantNames = opt("--variants", Object.keys(VARIANTS).join(",")).split(",");
const verbose = args.includes("--verbose");
// --evidence: complementary evidence-based view. Groups also accept declared supplements (new sections that restate a
// group's source chunks), and cases superseded by owner-confirmed facts are dropped. Strict metrics are the default.
const evidenceView = args.includes("--evidence");
const offline = args.includes("--offline");
const live = args.includes("--live");
for (const v of variantNames) if (!VARIANTS[v]) throw new Error(`unknown variant ${v}; have ${Object.keys(VARIANTS).join(", ")}`);
if (!["dev", "test", "heldout", "all"].includes(split)) throw new Error("--split must be dev, test, heldout or all");

const index = loadIndex(opt("--index") ? resolve(opt("--index")) : join(ROOT, "lib", "assistant", "index.json"));
const corpus = index.entries.map((e) => e.chunk);
const inIndex = new Set(corpus.map((c) => c.chunkId));
const successors = existsSync(SUCCESSORS) ? JSON.parse(readFileSync(SUCCESSORS, "utf8")) : {};
const withSuccessors = (group) => {
  const expanded = [...new Set(group.flatMap((id) => [id, ...(successors[id] ?? [])]))];
  const present = expanded.filter((id) => inIndex.has(id));
  return present.length ? present : expanded;
};
const supplements = evidenceView && existsSync(SUPPLEMENTS) ? JSON.parse(readFileSync(SUPPLEMENTS, "utf8")).supplements : {};
const superseded = evidenceView && existsSync(SUPERSEDED) ? JSON.parse(readFileSync(SUPERSEDED, "utf8")).cases : {};
const withSupplements = (group) => [...group, ...Object.entries(supplements).filter(([id, s]) => inIndex.has(id) && s.restates.some((src) => group.includes(src))).map(([id]) => id)];
const cases = readFileSync(DATASETS[datasetName], "utf8")
  .split("\n")
  .filter(Boolean)
  .map((l) => JSON.parse(l))
  .filter((c) => split === "all" || c.split === split)
  .filter((c) => !superseded[c.id])
  .map((c) => ({
    ...c,
    previous: typeof c.previous === "string" ? [{ role: "user", content: c.previous }] : c.previous,
    evidence_groups: c.evidence_groups.map(withSuccessors).map(withSupplements),
    required_facts: c.required_facts ?? [],
  }));
const missingIds = [...new Set(cases.flatMap((c) => c.evidence_groups.flat()))].filter((id) => !inIndex.has(id));
if (missingIds.length) console.warn(`Warning: ${missingIds.length} evidence chunk ID(s) not in this index and without successors: ${missingIds.slice(0, 5).join(", ")}`);

// ---------- query embeddings with a local evaluation cache ----------
// --live skips cache reads (to time real requests) but still merges what it fetched into the cache file.
const cache = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : {};
let client = null;
let embedder = null;
const stats = { cacheHits: 0, apiCalls: 0, apiMs: [], tokens: 0 };
const keyOf = (text) => createHash("sha256").update(`${index.model}|${index.dimensions}|${text}`).digest("hex");

async function embedText(text) {
  const key = keyOf(text);
  if (cache[key] && !live) {
    stats.cacheHits++;
    return { vector: cache[key].vector, tokens: cache[key].tokens, model: index.model, cached: true, ms: 0 };
  }
  if (offline) throw new Error(`--offline: no cached embedding for a query (${key.slice(0, 8)})`);
  if (!embedder) {
    loadEnvFile(join(ROOT, ".env.local"));
    if (!process.env.OPENAI_API_KEY?.trim()) throw new Error("OPENAI_API_KEY is not set (.env.local)");
    const { default: OpenAI } = await import("openai");
    client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY.trim(), maxRetries: 2, timeout: 20_000 });
    embedder = createOpenAIEmbedder(client, { model: index.model, dimensions: index.dimensions });
  }
  const t = performance.now();
  const r = await embedder(text);
  const ms = performance.now() - t;
  stats.apiCalls++;
  stats.apiMs.push(ms);
  stats.tokens += r.tokens ?? 0;
  cache[key] = { vector: r.vector, tokens: r.tokens };
  return { ...r, cached: false, ms };
}

// ---------- run ----------
const results = {};
for (const name of variantNames) {
  const run = VARIANTS[name];
  const outputs = [];
  for (const c of cases) outputs.push(await run(c, { index, embedText }));
  results[name] = summarize(cases, outputs, corpus, { normalize: normalizeForMatch });
}
if (stats.apiCalls) {
  mkdirSync(dirname(CACHE), { recursive: true });
  writeFileSync(CACHE, JSON.stringify(cache));
}

// ---------- report ----------
const pct = (x) => (x === null || x === undefined ? "  -  " : `${(x * 100).toFixed(1).padStart(5)}`);
const num = (x) => (x === null || x === undefined ? "  -  " : x.toFixed(3));
console.log(`Dataset: ${datasetName}${evidenceView ? " (evidence-based view: supplements on, superseded cases excluded)" : " (strict)"}  Index: ${index.model}, ${corpus.length} chunks\nSplit: ${split} (${cases.length} queries: ${cases.filter((c) => c.expected_behavior === "answer").length} answerable, ${cases.filter((c) => c.expected_behavior === "unsupported").length} unsupported, ${cases.filter((c) => c.expected_behavior === "out_of_scope").length} out of scope)`);
console.log(`Embeddings: ${stats.cacheHits} cached, ${stats.apiCalls} API calls${stats.apiCalls ? `, ${stats.tokens} tokens, median ${median(stats.apiMs).toFixed(0)} ms, p95 ${pct95(stats.apiMs).toFixed(0)} ms` : ""}`);
console.log("");
const header = "variant".padEnd(22) + "R@3    R@5    R@8    fullR@5 P@5    MRR    nDCG@8 ctxCov ctxPrec ctxN  multi  facts  OOS-FA inFR";
console.log(header);
for (const [name, r] of Object.entries(results)) {
  const o = r.overall;
  console.log(
    name.padEnd(22) +
      [o.recall3, o.recall5, o.recall8, o.fullRecall5, o.precision5].map(pct).join("  ") +
      "  " + num(o.mrr) + "  " + num(o.ndcg8) + " " + pct(o.contextCoverage) + "  " + pct(o.contextPrecision) + "  " + (o.avgContextSize ?? 0).toFixed(1).padStart(4) + " " + pct(o.multiDocComplete) + "  " + pct(o.factCoverage) + "  " + pct(o.oosFalseAcceptance) + "  " + pct(o.inScopeFalseRejection),
  );
}
console.log("\nBy language (R@5 / MRR / ctxCov / inFR):");
for (const [name, r] of Object.entries(results)) {
  console.log(`  ${name.padEnd(20)} ` + Object.entries(r.byLanguage).map(([l, o]) => `${l}: ${pct(o.recall5)} / ${num(o.mrr)} / ${pct(o.contextCoverage)} / ${pct(o.inScopeFalseRejection)}`).join("   "));
}
console.log("\nBy category (R@5):");
for (const [name, r] of Object.entries(results)) {
  console.log(`  ${name.padEnd(20)} ` + Object.entries(r.byCategory).filter(([, o]) => o.answerable).map(([k, o]) => `${k} ${pct(o.recall5).trim()}`).join(", "));
}
console.log("\nUnsupported-question decisions (sufficient/weak/insufficient):");
for (const [name, r] of Object.entries(results)) {
  const u = r.overall.unsupportedDecisions;
  console.log(`  ${name.padEnd(20)} ${u.sufficient}/${u.weak}/${u.insufficient}${r.overall.unsupportedWithLimitation === null ? "" : `   (context states the limitation: ${pct(r.overall.unsupportedWithLimitation).trim()}%)`}`);
}

if (verbose) {
  for (const [name, r] of Object.entries(results)) {
    console.log(`\n--- ${name}: per query ---`);
    for (const q of r.perQuery) {
      const bad = q.answerable ? q.r5 < 1 || !q.usable : q.usable;
      console.log(`${bad ? "✗" : "✓"} ${q.id} ${q.language.padEnd(5)} ${q.category.padEnd(13)} R@5 ${q.r5 === null ? " - " : q.r5.toFixed(2)} cov ${q.contextCoverage === null ? " - " : q.contextCoverage.toFixed(2)} ctx ${String(q.contextSize).padStart(2)} ${q.decision.padEnd(12)} ${q.semanticTop === null ? "" : `sem ${q.semanticTop.toFixed(3)} cov ${q.termCoverage.toFixed(2)} `}${q.reasons.join(",")}  top: ${q.top.slice(0, 3).join(" | ")}`);
    }
  }
}
const jsonOut = opt("--json");
if (jsonOut) {
  writeFileSync(resolve(jsonOut), JSON.stringify({ dataset: datasetName, split, indexChunks: corpus.length, generatedAt: new Date().toISOString(), embeddingStats: { ...stats, apiMs: undefined, medianMs: median(stats.apiMs) }, results }, null, 2));
  console.log(`\nWrote ${resolve(jsonOut)}`);
}

function median(xs) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}
function pct95(xs) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(s.length * 0.95))];
}
