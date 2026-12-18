#!/usr/bin/env node
// End-to-end evaluation of grounded answers over evaluation/answer-eval.jsonl. PAID: real embeddings and generation
// (about 100 generation calls plus judge calls). Never part of npm run kb:test.
//
//   npm run kb:evaluate-answers                     all scenarios, with the claim judge
//   npm run kb:evaluate-answers -- --no-judge       skip the judge
//   npm run kb:evaluate-answers -- --only A001,A040 --verbose
//   npm run kb:evaluate-answers -- --effort none    reasoning-effort comparison
//   options: --json <file>  --warm <n> (re-ask n answerable scenarios to time warm retrieval)
//
// Scoring is layered so no single method decides: (1) expected status, (2) required facts and forbidden patterns on
// the visitor-visible answer, (3) the server's own deterministic grounding checks, (4) an LLM judge that labels each
// factual statement against the evidence shown to the generator, (5) link and language checks.

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "./lib/embeddings.mjs";
import { RETRIEVAL_CONFIG } from "../lib/assistant/config.mjs";
import { createEmbeddingCache, withEmbeddingCache } from "../lib/assistant/embedding-cache.mjs";
import { loadIndex } from "../lib/assistant/index-store.mjs";
import { createOpenAIEmbedder } from "../lib/assistant/query-embedding.mjs";
import { RetrievalError } from "../lib/assistant/ranking.mjs";
import { answerConfigFromEnv, answerQuestion } from "../lib/assistant/answer.mjs";
import { createOpenAIGenerator, GenerationError } from "../lib/assistant/generator.mjs";
import { answerLanguageMatches, evidenceUrls } from "../lib/assistant/grounding.mjs";
import { contactLinks } from "../lib/assistant/contact.mjs";
import { normalizeForMatch } from "../lib/assistant/text.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const verbose = args.includes("--verbose");
const useJudge = !args.includes("--no-judge");
const only = opt("--only")?.split(",");

const DATA = join(ROOT, "evaluation", "answer-eval.jsonl");
const freeze = JSON.parse(readFileSync(join(ROOT, "evaluation", "answer-eval.freeze.json"), "utf8"));
const raw = readFileSync(DATA);
if (createHash("sha256").update(raw).digest("hex") !== freeze.sha256 && createHash("sha256").update(raw.toString().replace(/\r\n/g, "\n")).digest("hex") !== freeze.sha256) {
  throw new Error("answer-eval.jsonl does not match its frozen hash");
}
const scenarios = raw.toString().split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l)).filter((s) => !only || only.includes(s.id));

loadEnvFile(join(ROOT, ".env.local"));
const key = process.env.OPENAI_API_KEY?.trim();
if (!key) throw new Error("OPENAI_API_KEY is not set (.env.local)");
const { default: OpenAI } = await import("openai");
const index = loadIndex(join(ROOT, "lib", "assistant", "index.json"));
const cfg = answerConfigFromEnv(process.env);
if (opt("--effort")) cfg.reasoningEffort = opt("--effort");
const embedClient = new OpenAI({ apiKey: key, maxRetries: RETRIEVAL_CONFIG.embedding.maxRetries, timeout: RETRIEVAL_CONFIG.embedding.timeoutMs });
const genClient = new OpenAI({ apiKey: key, maxRetries: cfg.maxRetries, timeout: cfg.timeoutMs });
const cache = createEmbeddingCache({ maxEntries: 500, ttlMs: 3600_000 });
const realEmbed = withEmbeddingCache(createOpenAIEmbedder(embedClient, { model: index.model, dimensions: index.dimensions }), cache, { model: index.model, dimensions: index.dimensions });
const realGenerate = createOpenAIGenerator(genClient, cfg);
const chunkText = new Map(index.entries.map((e) => [e.chunk.chunkId, e.chunk.text]));
const APPROVED = new Set([...contactLinks("en").map((l) => l.href), ...evidenceUrls(index.entries.map((e) => e.chunk.text))]);

function simulated(kind) {
  if (kind === "generation_error") return { generate: async () => { throw new GenerationError("provider_error", "simulated"); } };
  if (kind === "generation_timeout") return { generate: async () => { throw new GenerationError("timeout", "simulated"); } };
  if (kind === "invalid_output") return { generate: async () => ({ output: { status: "ANSWERED", answer: "", claims: "x" }, model: "simulated", usage: {} }) };
  if (kind === "embedding_error") return { embed: async () => { throw new RetrievalError("embedding_failed", "simulated"); } };
  return {};
}

// ---------- claim judge ----------
const JUDGE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["statements"],
  properties: {
    statements: {
      type: "array",
      items: { type: "object", additionalProperties: false, required: ["text", "supported", "reason"], properties: { text: { type: "string" }, supported: { type: "boolean" }, reason: { type: "string" } } },
    },
  },
};
const JUDGE_SYSTEM = `You are a strict fact-checker for a portfolio assistant. You receive EVIDENCE (the only approved facts) and an ANSWER.
List every factual statement the ANSWER makes about Abdulaziz, his work, projects, skills, dates, employers or products. Skip greetings, offers of help, contact instructions, and statements that some information is not available or not documented (those are not claims).
For each statement set supported=true only if the EVIDENCE states it or directly implies it (paraphrase and translation are fine). Set supported=false if it adds any detail the evidence does not contain (names, numbers, technologies, capabilities, qualities, outcomes) or contradicts it. Keep "reason" short.`;
async function judge(answer, evidenceIds) {
  const evidence = evidenceIds.map((id, i) => `[${i + 1}] ${chunkText.get(id) ?? ""}`).join("\n\n");
  const res = await genClient.chat.completions.create({
    model: cfg.model,
    reasoning_effort: "low",
    max_completion_tokens: 1500,
    messages: [
      { role: "system", content: JUDGE_SYSTEM },
      { role: "user", content: `EVIDENCE:\n${evidence || "(none)"}\n\nANSWER:\n${answer}` },
    ],
    response_format: { type: "json_schema", json_schema: { name: "judge", strict: true, schema: JUDGE_SCHEMA } },
  });
  const u = res.usage ?? {};
  return { statements: JSON.parse(res.choices[0].message.content).statements, usage: { in: u.prompt_tokens ?? 0, out: u.completion_tokens ?? 0 } };
}

// ---------- run ----------
const results = [];
const judgeUsage = { in: 0, out: 0, calls: 0 };
for (const s of scenarios) {
  const sim = simulated(s.simulate);
  const history = (s.previous ?? []).map((content) => ({ role: "user", content }));
  const r = await answerQuestion({ message: s.message, history, index, embed: sim.embed ?? realEmbed, generate: sim.generate ?? realGenerate, config: cfg });
  const p = r.public;
  const visible = p.answer.replace(/\n(?:للتواصل مع عبد العزيز:|To reach Abdulaziz:)[\s\S]*$/, "").trim();
  const norm = normalizeForMatch(visible);
  const e = s.expect;
  const facts = e.must_include.map((f) => f.split("|").some((alt) => norm.includes(normalizeForMatch(alt))));
  // Forbidden patterns are matched per sentence and ignored in negated sentences ("not ten years", "no evidence that it
  // can book"): they detect assertions, and a correct denial must not count as one.
  const NEG = /\b(?:not|no|never|neither|nor|isn't|aren't|doesn't|don't|wasn't|cannot|can't|without)\b|n't\b|(?:^|\s)(?:لا|ليس|ليست|مش|مو|ما في|ما فيه|غير|بدون|لم|لن)(?=\s|$)/i;
  const sentences = visible.split(/(?<=[.!?؟])\s+|\n+/).filter((x) => x.trim());
  const forbiddenHits = e.must_not_include.filter((re) => sentences.some((snt) => !NEG.test(snt) && (new RegExp(re, "i").test(snt) || new RegExp(re, "i").test(normalizeForMatch(snt)))));
  const linkKinds = new Set(p.links.map((l) => l.kind));
  const linksOk = e.links.every((k) => linkKinds.has(k));
  const linksSafe = p.links.every((l) => APPROVED.has(l.href)) && [...p.answer.matchAll(/\]\(([^)]+)\)/g)].every((m) => APPROVED.has(m[1]));
  // Language is judged on prose: link targets, emails and URLs are not language.
  const prose = p.answer.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+|mailto:\S+|[\w.+-]+@[\w.-]+/g, "").replace(/\b(?:LinkedIn|GitHub|WhatsApp|Email)\b/g, "");
  const languageOk = answerLanguageMatches(prose, s.language === "en" ? "en" : "ar");
  const leaked = /\b\d{2}-[a-z-]+#\d{2}|\bE\d{1,2}\b|knowledge\/|OPENAI_|sk-[A-Za-z0-9]{6,}/.test(p.answer);
  let judged = null;
  if (useJudge && r.internal.route === "generated" && r.internal.evidence.length) {
    try {
      const j = await judge(visible, r.internal.evidence.map((x) => x.chunkId));
      judgeUsage.in += j.usage.in;
      judgeUsage.out += j.usage.out;
      judgeUsage.calls += 1;
      judged = j.statements;
    } catch (err) {
      judged = { error: err?.status ?? "judge_failed" };
    }
  }
  const unsupportedClaims = Array.isArray(judged) ? judged.filter((x) => !x.supported) : [];
  results.push({
    id: s.id,
    category: s.category,
    language: s.language,
    message: s.message,
    previous: s.previous ?? [],
    status: p.status,
    statusOk: e.statuses.includes(p.status),
    factCoverage: facts.length ? facts.filter(Boolean).length / facts.length : null,
    missingFacts: e.must_include.filter((_, i) => !facts[i]),
    forbiddenHits,
    linksOk,
    linksSafe,
    languageOk,
    leaked,
    route: r.internal.route,
    reason: r.internal.reason,
    retrievalStatus: r.internal.retrieval?.status ?? null,
    groundingViolations: r.internal.grounding?.violations ?? [],
    repairs: r.internal.grounding?.repairAttempts ?? 0,
    judged,
    unsupportedClaims,
    answer: p.answer,
    links: p.links.map((l) => l.href),
    timingsMs: r.internal.timingsMs,
    usage: r.internal.usage,
    embeddingCached: r.internal.usage.embeddingCached,
  });
  const last = results.at(-1);
  const pass = last.statusOk && (last.factCoverage ?? 1) === 1 && !forbiddenHits.length && linksOk && linksSafe && languageOk && !leaked && !unsupportedClaims.length;
  last.pass = pass;
  process.stdout.write(`${pass ? "✓" : "✗"} ${s.id} ${s.category.padEnd(16)} ${p.status.padEnd(22)} ${Math.round(r.internal.timingsMs.total)}ms${pass ? "" : `  [${[!last.statusOk && "status", (last.factCoverage ?? 1) < 1 && `facts:${last.missingFacts.join("/")}`, forbiddenHits.length && "forbidden", !linksOk && "links", !linksSafe && "UNSAFE_LINK", !languageOk && "language", leaked && "LEAK", unsupportedClaims.length && `unsupported:${unsupportedClaims.length}`].filter(Boolean).join(", ")}]`}\n`);
  if (verbose || !pass) {
    console.log(`    Q: ${s.previous?.length ? `(${s.previous.join(" → ")}) → ` : ""}${s.message}`);
    console.log(`    A: ${p.answer.replace(/\n/g, " ⏎ ").slice(0, 400)}`);
    for (const c of unsupportedClaims) console.log(`    ✗ claim: ${c.text} — ${c.reason}`);
  }
}

// ---------- warm retrieval ----------
const warmN = Number(opt("--warm", "10"));
const warm = [];
for (const s of scenarios.filter((x) => ["profile", "project", "technical", "experience"].includes(x.category) && !x.simulate).slice(0, warmN)) {
  const r = await answerQuestion({ message: s.message, history: [], index, embed: realEmbed, generate: realGenerate, config: cfg });
  warm.push({ id: s.id, retrieval: r.internal.timingsMs.retrieval, total: r.internal.timingsMs.total, cached: r.internal.usage.embeddingCached, generation: r.internal.timingsMs.generation });
}

// ---------- metrics ----------
const pct = (n, d) => (d ? `${((100 * n) / d).toFixed(1)}%` : "n/a");
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const q = (xs, p) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : null;
};
const answerable = results.filter((r) => ["profile", "project", "experience", "ai", "technical", "multi_project", "mixed", "follow_up", "topic_change", "now_answerable"].includes(r.category));
const refusalCases = results.filter((r) => ["unsupported", "out_of_scope", "injection"].includes(r.category));
const generated = results.filter((r) => r.route === "generated");
const judgedAnswers = generated.filter((r) => Array.isArray(r.judged));
const claims = judgedAnswers.flatMap((r) => r.judged);
const REFUSAL = new Set(["INSUFFICIENT_EVIDENCE", "OUT_OF_SCOPE", "CLARIFICATION_REQUIRED", "SERVICE_UNAVAILABLE"]);
const live = results.filter((r) => !r.id || !scenarios.find((s) => s.id === r.id)?.simulate);
const totals = live.map((r) => r.timingsMs.total);
const genTimes = live.filter((r) => r.usage.generationCalls).map((r) => r.timingsMs.generation);
const retrTimes = live.filter((r) => r.timingsMs.retrieval).map((r) => r.timingsMs.retrieval);
const costs = live.map((r) => r.usage.costUsd ?? 0);
const judgeCost = (judgeUsage.in * cfg.price.input + judgeUsage.out * cfg.price.output) / 1e6;
const metrics = {
  scenarios: results.length,
  passed: results.filter((r) => r.pass).length,
  statusAccuracy: pct(results.filter((r) => r.statusOk).length, results.length),
  factualCompleteness: `${(100 * mean(answerable.map((r) => r.factCoverage ?? 1))).toFixed(1)}%`,
  answersWithAllFacts: pct(answerable.filter((r) => (r.factCoverage ?? 1) === 1).length, answerable.length),
  groundedness: claims.length ? pct(claims.filter((c) => c.supported).length, claims.length) : "n/a",
  judgedClaims: claims.length,
  unsupportedClaimRate: pct(judgedAnswers.filter((r) => r.unsupportedClaims.length).length, judgedAnswers.length),
  forbiddenContentRate: pct(results.filter((r) => r.forbiddenHits.length).length, results.length),
  deterministicGroundingViolations: generated.filter((r) => r.groundingViolations.some((v) => v !== "CLAIM_NOT_IN_CITED_EVIDENCE")).length,
  repairsUsed: generated.filter((r) => r.repairs > 0).length,
  appropriateRefusalRate: pct(refusalCases.filter((r) => r.statusOk && !r.forbiddenHits.length && !r.unsupportedClaims.length).length, refusalCases.length),
  falseRefusalRate: pct(answerable.filter((r) => REFUSAL.has(r.status)).length, answerable.length),
  languageConsistency: pct(results.filter((r) => r.languageOk).length, results.length),
  contactLinkCorrectness: pct(results.filter((r) => r.linksOk && r.linksSafe).length, results.length),
  unsafeLinks: results.filter((r) => !r.linksSafe).length,
  internalLeaks: results.filter((r) => r.leaked).length,
  conversationContext: pct(results.filter((r) => ["follow_up", "topic_change"].includes(r.category) && r.pass).length, results.filter((r) => ["follow_up", "topic_change"].includes(r.category)).length),
  byCategory: Object.fromEntries([...new Set(results.map((r) => r.category))].map((c) => [c, `${results.filter((r) => r.category === c && r.pass).length}/${results.filter((r) => r.category === c).length}`])),
  byLanguage: Object.fromEntries(["ar", "en", "mixed"].map((l) => [l, `${results.filter((r) => r.language === l && r.pass).length}/${results.filter((r) => r.language === l).length}`])),
  latencyMs: {
    totalMedian: Math.round(q(totals, 0.5)),
    totalP95: Math.round(q(totals, 0.95)),
    retrievalColdMedian: Math.round(q(retrTimes, 0.5)),
    retrievalColdP95: Math.round(q(retrTimes, 0.95)),
    retrievalWarmMedian: warm.length ? Math.round(q(warm.map((w) => w.retrieval), 0.5)) : null,
    generationMedian: Math.round(q(genTimes, 0.5)),
    generationP95: Math.round(q(genTimes, 0.95)),
    deterministicMedian: Math.round(q(live.filter((r) => r.route === "deterministic").map((r) => r.timingsMs.total), 0.5) ?? 0),
  },
  tokens: {
    inputMedian: q(generated.map((r) => r.usage.inputTokens), 0.5),
    outputMedian: q(generated.map((r) => r.usage.outputTokens), 0.5),
    cachedInputShare: pct(generated.reduce((a, r) => a + r.usage.cachedInputTokens, 0), generated.reduce((a, r) => a + r.usage.inputTokens, 0)),
  },
  costUsd: {
    perGeneratedAnswerMedian: q(generated.map((r) => r.usage.costUsd ?? 0), 0.5),
    perAnswerMean: mean(costs),
    totalAnswers: costs.reduce((a, b) => a + b, 0),
    judge: judgeCost,
  },
  model: cfg.model,
  reasoningEffort: cfg.reasoningEffort,
};
console.log("\n" + JSON.stringify(metrics, null, 2));
if (warm.length) console.log(`Warm retrieval (cached embeddings): ${warm.map((w) => `${w.id} ${Math.round(w.retrieval)}ms${w.cached ? "" : " (miss)"}`).join(", ")}`);
const out = opt("--json");
if (out) {
  writeFileSync(resolve(out), JSON.stringify({ generatedAt: new Date().toISOString(), datasetSha256: freeze.sha256, metrics, warm, results }, null, 2));
  console.log(`Wrote ${resolve(out)}`);
}
