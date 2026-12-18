#!/usr/bin/env node
// Builds the assistant's retrieval index from the approved knowledge package (knowledge/knowledge-base/ only).
//
//   node scripts/build-index.mjs --dry-run                 print a chunk summary (local only)
//   node scripts/build-index.mjs --dry-run --out <file>    also write the chunks as JSON to <file> (--force to overwrite)
//   node scripts/build-index.mjs --embed --estimate        show what would be embedded and its estimated cost (no API call)
//   node scripts/build-index.mjs --embed                   PAID: call the OpenAI embeddings API and write lib/assistant/index.json
//       --rebuild           re-embed every chunk instead of reusing unchanged ones
//       --out <file>        write the index somewhere else
//       --env-file <file>   read settings from this file instead of .env.local
//
// Paid API calls happen only with --embed (npm run kb:embed). Nothing here runs during `next build`.

import { existsSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildChunks, MAX_CHARS, MIN_CHARS } from "./lib/knowledge.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_INDEX = join(ROOT, "lib", "assistant", "index.json");

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return null;
  const value = args[i + 1];
  if (!value || value.startsWith("--")) {
    console.error(`${name} needs a value`);
    process.exit(2);
  }
  return value;
};

const dryRun = flag("--dry-run");
const embed = flag("--embed");
const outFile = option("--out");

if (dryRun === embed) {
  console.error("Choose one mode: --dry-run (local chunking report) or --embed (paid OpenAI embeddings; add --estimate for a free preview).");
  process.exit(2);
}

// ---------- chunking (verifies every document against the manifest; throws on any mismatch) ----------
let manifest, chunks, notes;
try {
  ({ manifest, chunks, notes } = buildChunks());
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

if (dryRun) {
  report();
  if (outFile) {
    const target = resolve(outFile);
    if (existsSync(target) && !flag("--force")) {
      console.error(`${target} exists; pass --force to overwrite`);
      process.exit(1);
    }
    writeFileSync(target, JSON.stringify({ knowledgeVersion: manifest.knowledge_version, maxChars: MAX_CHARS, chunks }, null, 2));
    console.log(`Wrote ${chunks.length} chunks to ${target}`);
  }
} else {
  await runEmbed();
}

// ---------- dry-run report ----------
function report() {
  const ids = new Set(chunks.map((c) => c.chunkId));
  if (ids.size !== chunks.length) notes.push(`DUPLICATE chunk IDs: ${chunks.length - ids.size}`);

  const count = (key) =>
    Object.entries(chunks.reduce((acc, c) => ((acc[c[key]] = (acc[c[key]] ?? 0) + 1), acc), {}))
      .map(([k, v]) => `${k} ${v}`)
      .join(", ");
  const sorted = [...chunks].sort((a, b) => b.charCount - a.charCount);
  const median = sorted[Math.floor(sorted.length / 2)];
  const short = chunks.filter((c) => c.charCount - c.sectionPath.join(" > ").length < MIN_CHARS);
  const mixed = chunks.filter((c) => c.lang === "mixed");
  const totalTokens = chunks.reduce((n, c) => n + c.approxTokens, 0);

  console.log(`DRY RUN: chunking only (no network, no embeddings). Knowledge ${manifest.knowledge_version}, reviewed ${manifest.reviewed_as_of}.`);
  console.log(`Chunks: ${chunks.length} from ${manifest.documents.length} documents (~${totalTokens} tokens total, estimate)`);
  console.log(`  by authority: ${count("authority")}`);
  console.log(`  by language:  ${count("lang")}`);
  console.log(`  by category:  ${count("category")}`);
  console.log(`Metadata fields: ${Object.keys(chunks[0]).filter((k) => k !== "text").join(", ")} (+ text; FAQ adds faqId, canonicalSourceIds; split sections add part, parts)`);
  console.log(`Largest:  ${sorted[0].chunkId}  ${sorted[0].charCount} chars, ~${sorted[0].approxTokens} tokens`);
  for (const c of sorted.slice(1, 5)) console.log(`          ${c.chunkId}  ${c.charCount} chars, ~${c.approxTokens} tokens`);
  console.log(`Median:   ${median.charCount} chars;  smallest: ${sorted.at(-1).chunkId} ${sorted.at(-1).charCount} chars`);
  console.log(`Review:`);
  if (notes.length === 0 && short.length === 0 && mixed.length === 0) console.log("  nothing flagged");
  for (const n of notes) console.log(`  - ${n}`);
  for (const c of mixed) console.log(`  - mixed-language chunk: ${c.chunkId}`);
  for (const c of short) console.log(`  - short chunk (<${MIN_CHARS} chars of content): ${c.chunkId} (${c.charCount} chars)`);
}

// ---------- embedding ----------
async function runEmbed() {
  const E = await import("./lib/embeddings.mjs");
  const target = outFile ? resolve(outFile) : DEFAULT_INDEX;
  const envFile = option("--env-file") ? resolve(option("--env-file")) : join(ROOT, ".env.local");
  const rebuild = flag("--rebuild");
  const rel = (p) => relative(ROOT, p) || p;

  const loaded = E.loadEnvFile(envFile);
  console.log(`Settings: ${existsSync(envFile) ? `${rel(envFile)} (${loaded.length ? loaded.join(", ") : "nothing new"})` : `${rel(envFile)} not found; using the process environment`}`);

  let config;
  try {
    config = E.readEmbeddingConfig();
  } catch (err) {
    if (!(err instanceof E.ConfigError) || !flag("--estimate")) {
      console.error(`Error: ${err.message}`);
      process.exit(1);
    }
    // The free preview works without a key.
    config = { apiKey: "", model: process.env.OPENAI_EMBEDDING_MODEL || "text-embedding-3-small", dimensions: Number(process.env.OPENAI_EMBEDDING_DIMENSIONS || 1536) };
  }
  const { model, dimensions } = config;

  let existing = null;
  let reuse = new Map();
  try {
    existing = E.readIndex(target);
    if (!rebuild) reuse = E.reusableEmbeddings(existing, { model, dimensions });
  } catch (err) {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  }

  const pending = chunks.filter((c) => !reuse.has(E.contentHash(c.text)));
  const approx = pending.reduce((n, c) => n + c.approxTokens, 0);
  console.log(`Model: ${model}, ${dimensions} dimensions. Knowledge ${manifest.knowledge_version}. Index: ${rel(target)}${existing ? " (exists)" : " (new)"}`);
  console.log(`Chunks: ${chunks.length}; reusable: ${chunks.length - pending.length}; to embed: ${pending.length} (~${approx} tokens, estimated ${E.formatUsd(E.estimateCostUsd(approx, model))})`);

  if (flag("--estimate")) {
    console.log("Estimate only: no API call was made and nothing was written.");
    return;
  }

  const { default: OpenAI } = await import("openai");
  // Retries are handled (and reported) by withRetries, so the SDK's own retries are off.
  const client = new OpenAI({ apiKey: config.apiKey, maxRetries: 0, timeout: 60_000 });

  try {
    const index = await E.buildEmbeddingIndex({ chunks, manifest, client, model, dimensions, existing, rebuild, log: console.log });
    E.writeJsonAtomic(target, index);
    const s = index.stats;
    console.log(`Wrote ${s.chunks} chunks to ${rel(target)}: embedded ${s.embedded}, reused ${s.reused}, ${s.requests} request(s).`);
    console.log(`Usage: ${s.promptTokens} tokens; estimated cost ${E.formatUsd(s.estimatedCostUsd)} (list price; check the OpenAI usage dashboard for billing).`);
  } catch (err) {
    console.error(`Error: ${E.redact(err.message, config.apiKey)}`);
    console.error("Nothing was written; any existing index is unchanged.");
    process.exit(1);
  }
}
