#!/usr/bin/env node
// Manual testing of grounded answers. Makes up to one embedding call and up to two drafts and two reviews (paid) per
// question; greetings, contact requests and rejected questions use no generation call.
//
//   npm run kb:ask -- "مين عبد العزيز؟"
//   npm run kb:ask -- "شو قاعدة البيانات المستخدمة فيه؟" --previous "احكيلي عن وصال"
//   npm run kb:ask -- "وهل فيه ذكاء اصطناعي؟" --previous "احكيلي عن وصال" --previous "شو قاعدة البيانات المستخدمة فيه؟"
//   options: --previous <text> (repeatable; earlier visitor turns, oldest first)
//            --debug   evidence, grounding checks, timings, tokens and cost
//            --json    full { public, internal } result
//            --repeat <n>  ask n times in one process (cold vs warm retrieval)
//            --effort none|low|medium|high   override reasoning effort
//            --env-file <file>
// Never prints the API key, raw vectors or the system prompt.

import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "./lib/embeddings.mjs";
import { RETRIEVAL_CONFIG } from "../lib/assistant/config.mjs";
import { createEmbeddingCache, withEmbeddingCache } from "../lib/assistant/embedding-cache.mjs";
import { loadIndex } from "../lib/assistant/index-store.mjs";
import { createOpenAIEmbedder } from "../lib/assistant/query-embedding.mjs";
import { answerConfigFromEnv, answerQuestion } from "../lib/assistant/answer.mjs";
import { createOpenAIGenerator } from "../lib/assistant/generator.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const previous = [];
const opts = {};
const words = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === "--previous") previous.push(args[++i] ?? "");
  else if (["--repeat", "--effort", "--env-file"].includes(a)) opts[a] = args[++i];
  else if (["--debug", "--json"].includes(a)) opts[a] = true;
  else if (a.startsWith("--")) {
    console.error(`unknown option ${a}`);
    process.exit(2);
  } else words.push(a);
}
const message = words.join(" ");
if (!message.trim()) {
  console.error('Usage: npm run kb:ask -- "your question" [--previous "earlier question"]... [--debug] [--json]');
  process.exit(2);
}

loadEnvFile(opts["--env-file"] ? resolve(opts["--env-file"]) : join(ROOT, ".env.local"));
const key = process.env.OPENAI_API_KEY?.trim();
if (!key) {
  console.error("Error: OPENAI_API_KEY is not set (.env.local).");
  process.exit(1);
}
const { default: OpenAI } = await import("openai");
const index = loadIndex(join(ROOT, "lib", "assistant", "index.json"));
const cfg = answerConfigFromEnv(process.env);
if (opts["--effort"]) cfg.reasoningEffort = opts["--effort"];
const embedClient = new OpenAI({ apiKey: key, maxRetries: RETRIEVAL_CONFIG.embedding.maxRetries, timeout: RETRIEVAL_CONFIG.embedding.timeoutMs });
const genClient = new OpenAI({ apiKey: key, maxRetries: cfg.maxRetries, timeout: cfg.timeoutMs });
const cache = createEmbeddingCache({ maxEntries: 100, ttlMs: 600000 });
const embed = withEmbeddingCache(createOpenAIEmbedder(embedClient, { model: index.model, dimensions: index.dimensions }), cache, { model: index.model, dimensions: index.dimensions });
const generate = createOpenAIGenerator(genClient, cfg);

// Earlier visitor turns. Their answers are not replayed: assistant text is never evidence.
const history = previous.map((content) => ({ role: "user", content }));
const runs = [];
for (let i = 0; i < Number(opts["--repeat"] ?? 1); i++) runs.push(await answerQuestion({ message, history, index, embed, generate, config: cfg }));
const r = runs.at(-1);

if (opts["--json"]) {
  console.log(JSON.stringify({ ...r, runs: runs.map((x) => ({ timingsMs: x.internal.timingsMs, embeddingCached: x.internal.usage.embeddingCached })) }, null, 2));
  process.exit(0);
}
const p = r.public;
console.log(`[${p.status} · ${p.language}]`);
console.log(p.answer);
if (p.links.length) console.log(`\nLinks:\n${p.links.map((l) => `  ${l.kind.padEnd(8)} ${l.href}`).join("\n")}`);
if (opts["--debug"]) {
  const d = r.internal;
  const ms = (x) => `${Math.round(x)} ms`;
  console.log("\n--- debug (internal; never shown to visitors) ---");
  console.log(`Route: ${d.route}${d.reason ? ` (${d.reason})` : ""}${d.model ? `   model: ${d.model}, effort ${cfg.reasoningEffort}` : ""}`);
  if (d.retrieval) console.log(`Retrieval: ${d.retrieval.status}/${d.retrieval.scope} via ${d.retrieval.mode}; target ${d.retrieval.questionTarget}${d.retrieval.requestedDetail.length ? `; asks for ${d.retrieval.requestedDetail.join("/")}` : ""}${d.retrieval.carriedEntities.length ? `; carried ${d.retrieval.carriedEntities.join(",")}` : ""}${d.retrieval.reasons.length ? `; reasons ${d.retrieval.reasons.join(",")}` : ""}`);
  for (const e of d.evidence) console.log(`  ${e.cited ? "*" : " "} ${e.label.padEnd(3)} ${e.chunkId} [${e.authority}]`);
  if (d.grounding) {
    const g = d.grounding;
    console.log(`Grounding: model status ${g.modelStatus}; claims ${g.claims.length}; violations ${g.violations.join(",") || "none"}; repairs ${g.repairAttempts}; language ${g.languageOk ? "ok" : "MISMATCH"}${g.removedFromAnswer.length ? `; removed ${g.removedFromAnswer.join(",")}` : ""}`);
    if (g.unsupportedTerms.length || g.unsupportedNumbers.length) console.log(`  unsupported: ${[...g.unsupportedTerms, ...g.unsupportedNumbers].join(", ")}`);
    for (const c of g.claims) console.log(`  - ${c.text.slice(0, 110)}  [${c.evidence.join(",")}]`);
    if (g.unavailable.length) console.log(`  unavailable: ${g.unavailable.join(" | ")}`);
  }
  const u = d.usage;
  console.log(`Usage: embedding ${u.embeddingTokens} tok${u.embeddingCached ? " (cached)" : ""}; generation ${u.generationCalls} call(s), in ${u.inputTokens} (cached ${u.cachedInputTokens}), out ${u.outputTokens} (reasoning ${u.reasoningTokens}); est. cost ${u.costUsd === null ? "n/a" : `$${u.costUsd.toFixed(6)}`}`);
  console.log(`Timing: retrieval ${ms(d.timingsMs.retrieval)}, generation ${ms(d.timingsMs.generation)}, validation ${ms(d.timingsMs.validation)}, total ${ms(d.timingsMs.total)}`);
  if (runs.length > 1) console.log(`Runs: ${runs.map((x, i) => `#${i + 1} ${ms(x.internal.timingsMs.total)} (retrieval ${ms(x.internal.timingsMs.retrieval)}${x.internal.usage.embeddingCached ? ", cached" : ""})`).join("; ")}`);
  if (d.error) console.log(`Error: ${d.error.stage}/${d.error.code}`);
}
