// Tests for the hybrid retrieval engine. Synthetic vectors, mocked embedders and the real index in lexical mode
// only: nothing here calls the OpenAI API or reads .env.local.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { normalizeForMatch, tokenize, withoutOwnerName, arabicLightStem, englishLightStem } from "../../lib/assistant/text.mjs";
import { CONCEPTS, ENTITIES } from "../../lib/assistant/terminology.mjs";
import { analyzeQuery, findConcepts, findEntities } from "../../lib/assistant/understanding.mjs";
import { buildLexicalIndex, searchLexical, termCoverage } from "../../lib/assistant/lexical.mjs";
import { reciprocalRankFusion } from "../../lib/assistant/fusion.mjs";
import { selectEvidence } from "../../lib/assistant/selection.mjs";
import { assessRelevance, relevanceSignals } from "../../lib/assistant/gate.mjs";
import { createEmbeddingCache, withEmbeddingCache } from "../../lib/assistant/embedding-cache.mjs";
import { retrieveEvidence, lexicalIndexFor } from "../../lib/assistant/pipeline.mjs";
import { RETRIEVAL_CONFIG, resolveConfig } from "../../lib/assistant/config.mjs";
import { prepareIndex, loadIndex } from "../../lib/assistant/index-store.mjs";
import { RetrievalError } from "../../lib/assistant/ranking.mjs";
import { gradeFor, groupRecallAt, ndcgAt, precisionAt, reciprocalRank } from "../lib/eval-metrics.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const INDEX_PATH = join(ROOT, "lib", "assistant", "index.json");
const INDEX_SHA = createHash("sha256").update(readFileSync(INDEX_PATH)).digest("hex");

// ---------- synthetic fixtures ----------
function chunk(id, text, vector, extra = {}) {
  const docId = extra.docId ?? id.split("#")[0];
  const full = `${extra.title ?? `Title ${docId}`} > ${extra.section ?? "Section"}\n\n${text}`;
  return {
    chunkId: id,
    docId,
    title: extra.title ?? `Title ${docId}`,
    category: extra.category ?? (docId.startsWith("16") ? "faq" : "project"),
    authority: docId.startsWith("16") ? "derived" : "canonical",
    sourcePath: `knowledge/knowledge-base/${docId}.md`,
    sectionPath: [extra.title ?? `Title ${docId}`, extra.section ?? "Section"],
    lang: extra.lang ?? "en",
    text: full,
    contentHash: createHash("sha256").update(full).digest("hex"),
    embedding: vector,
    ...(extra.canonicalSourceIds ? { canonicalSourceIds: extra.canonicalSourceIds } : {}),
  };
}
const unit = (i, dims = 6) => Array.from({ length: dims }, (_, d) => (d === i ? 1 : 0.05));
const synthetic = () =>
  prepareIndex({
    schemaVersion: 1,
    knowledgeVersion: "test",
    embedding: { model: "text-embedding-3-small", dimensions: 6 },
    chunks: [
      chunk("06-wesal#04", "Hourly booking with overlap detection, conflict prevention, concurrency, transactions and locking.", unit(0), { title: "Wesal" }),
      chunk("06-wesal#03", "Stack: C#, ASP.NET Core, EF Core, SQL Server and PostgreSQL database.", unit(1), { title: "Wesal" }),
      chunk("05-siteaware#01", "SiteAware graduation project with Gemini, RAG and an AI assistant.", unit(2), { title: "SiteAware" }),
      chunk("11-doctor#03", "Doctor Solution uses the Gemini API, LLM integration and an AI assistant.", unit(3), { title: "Doctor Solution" }),
      chunk("15-contact#01", "Email and LinkedIn contact channels in Gaza.", unit(4), { title: "Contact", category: "contact" }),
      chunk("16-faq#q36", "Q: What is Wesal? A wedding hall booking platform. Canonical source IDs: 06.", unit(5), { canonicalSourceIds: ["06"], lang: "bilingual" }),
    ],
  });
const fixedEmbed = (vector) => {
  const calls = [];
  const embed = async (text) => {
    calls.push(text);
    return { vector, tokens: 5, model: "text-embedding-3-small" };
  };
  embed.calls = calls;
  return embed;
};

describe("Arabic and English normalisation", () => {
  test("removes diacritics and tatweel and unifies alef, ya, ta marbuta and digits", () => {
    assert.equal(normalizeForMatch("الذَّكَاءُ"), "الذكاء");
    assert.equal(normalizeForMatch("مـــشروع"), "مشروع");
    assert.equal(normalizeForMatch("أإآٱا"), "ااااا");
    assert.equal(normalizeForMatch("مستشفى قاعدة"), "مستشفي قاعده");
    assert.equal(normalizeForMatch("٢٠٢٦ ۲۰۲۶"), "2026 2026");
  });
  test("keeps technical spellings and lower-cases English", () => {
    assert.equal(normalizeForMatch("C# and ASP.NET Core on .NET"), "csharp and aspnet core on dotnet");
    assert.equal(normalizeForMatch("Real-Time E-mail Dr. Solution"), "realtime email dr solution");
  });
  test("light stemming strips articles and pronoun suffixes but not meaningful initial letters", () => {
    assert.equal(arabicLightStem("والحجوزات"), "حجوزات");
    assert.equal(arabicLightStem("بالذكاء"), "ذكاء");
    assert.equal(arabicLightStem("وصال"), "وصال", "initial و of a name is kept");
    assert.equal(arabicLightStem("برمجه"), "برمجه", "initial ب is kept");
    assert.equal(arabicLightStem("مشاريعهم"), "مشاريع");
    assert.equal(arabicLightStem("مشاريعه"), "مشاريعه", "single ه is ambiguous with ta marbuta and is kept");
    assert.equal(englishLightStem("bookings"), "booking");
    assert.equal(englishLightStem("technologies"), "technology");
    assert.equal(englishLightStem("access"), "access");
  });
  test("mixed-language tokenisation drops stopwords and the owner's name", () => {
    const { content } = tokenize("شو الـ stack تبع مشروع NRCP اللي عمله عبد العزيز؟");
    assert.deepEqual(content, ["stack", "تبع", "مشروع", "nrcp", "عمله"]);
    assert.deepEqual(tokenize("Which projects did Abdulaziz Alkhazendar build?").content, ["project", "build"]);
  });
  test("the owner's name is removed for embedding unless nothing else remains", () => {
    assert.equal(withoutOwnerName("كيف تعامل عبد العزيز مع مشكلة الحجز المزدوج؟"), "كيف تعامل مع مشكلة الحجز المزدوج؟");
    assert.equal(withoutOwnerName("How did Abdulaziz handle double booking?"), "How did handle double booking?");
    assert.equal(withoutOwnerName("Who is Abdulaziz?"), null);
  });
});

describe("terminology", () => {
  test("bilingual concepts are recognised with Arabic prefixes and dialect", () => {
    const ids = (t) => findConcepts(t).map((c) => c.id);
    assert.ok(ids("كيف تعامل مع مشكلة الحجز المزدوج؟").includes("booking-conflict"));
    assert.ok(ids("How did he prevent double bookings?").includes("booking-conflict"));
    assert.ok(ids("بأي مشاريع استخدم الذكاء الاصطناعي").includes("ai"));
    assert.ok(ids("شو قاعدة البيانات المستخدمة؟").includes("database"));
    assert.ok(ids("خبرته بالتزامن").includes("concurrency"));
    assert.deepEqual(ids("What is the capital of Japan?"), []);
  });
  test("project names and aliases are recognised in both scripts", () => {
    const ids = (t) => findEntities(t).map((e) => e.id);
    assert.deepEqual(ids("احكيلي عن مشروع وصال"), ["wesal"]);
    assert.deepEqual(ids("What is Dr. Solution?"), ["doctor-solution"]);
    assert.deepEqual(ids("شو هو سايت أوير؟"), ["siteaware"]);
    assert.deepEqual(ids("Compare Wesal and NRCP"), ["wesal", "nrcp"]);
  });
  test("every expansion term and entity document exists in the indexed knowledge (no invented vocabulary)", () => {
    const ix = loadIndex(INDEX_PATH);
    const lex = lexicalIndexFor(ix);
    for (const c of CONCEPTS) for (const term of c.expand) for (const t of tokenize(term).content) assert.ok(lex.has(t), `${c.id}: "${term}" not in corpus`);
    const docs = new Set(ix.entries.map((e) => e.chunk.docId.slice(0, 2)));
    for (const e of ENTITIES) for (const d of e.docs) assert.ok(docs.has(d), `${e.id}: doc ${d}`);
  });
});

describe("query understanding", () => {
  test("a follow-up that refers back inherits the previous project", () => {
    const a = analyzeQuery("شو قاعدة البيانات المستخدمة فيه؟", [{ role: "user", content: "احكيلي عن مشروع وصال" }]);
    assert.equal(a.isFollowUp, true);
    assert.deepEqual(a.carriedEntities.map((e) => e.id), ["wesal"]);
    assert.equal(a.intent, "follow_up");
    assert.match(a.embeddingText, /^Wesal wedding hall booking platform: شو قاعدة البيانات المستخدمة فيه؟ \(database/);
    assert.ok(a.lexicalTerms.some((t) => t.term === "wesal"));
    const en = analyzeQuery("And which database did it run on?", [{ role: "user", content: "What is NRCP?" }]);
    assert.deepEqual(en.carriedEntities.map((e) => e.id), ["nrcp"]);
  });
  test("an explicit topic change does not carry the old project", () => {
    const a = analyzeQuery("طيب وشو هو مشروع NRCP؟", [{ role: "user", content: "احكيلي عن مشروع وصال" }]);
    assert.deepEqual(a.entities.map((e) => e.id), ["nrcp"]);
    assert.equal(a.isFollowUp, false);
    assert.equal(a.topicChange, true);
    assert.doesNotMatch(a.embeddingText, /Wesal/);
  });
  test("a question about the owner after a project question is not treated as a follow-up", () => {
    const a = analyzeQuery("What is his email?", [{ role: "user", content: "Tell me about the Wesal booking system." }]);
    assert.equal(a.isFollowUp, false);
    assert.deepEqual(a.entities, []);
  });
  test("multi-project intent and owner-name removal", () => {
    const a = analyzeQuery("ما المشاريع التي استخدم فيها عبد العزيز الذكاء الاصطناعي؟");
    assert.equal(a.intent, "multi_project");
    assert.doesNotMatch(a.embeddingText, /عبد العزيز/);
    assert.match(a.embeddingText, /\(ai, llm, gemini, assistant, rag\)$/);
    assert.equal(analyzeQuery("Compare his roles in Wesal and Doctor Solution.").intent, "multi_project");
    assert.equal(analyzeQuery("What is SiteAware?").intent, "project");
  });
  test("original text is preserved next to the normalised form", () => {
    const a = analyzeQuery("  الذَّكَاءُ   الاصطناعي ");
    assert.equal(a.original, "  الذَّكَاءُ   الاصطناعي ");
    assert.equal(a.query, "الذَّكَاءُ الاصطناعي");
    assert.equal(a.normalized, "الذكاء الاصطناعي");
  });
});

describe("BM25 and rank fusion", () => {
  test("BM25 ranks by term importance, supports Arabic and is deterministic", () => {
    const ix = synthetic();
    const lex = buildLexicalIndex(ix.entries);
    const r = searchLexical(lex, [{ term: "overlap", weight: 1 }, { term: "booking", weight: 1 }]);
    assert.equal(r[0].chunk.chunkId, "06-wesal#04");
    assert.deepEqual(r[0].matched, ["overlap", "booking"]);
    assert.deepEqual(searchLexical(lex, [{ term: "gemini", weight: 1 }]).map((x) => x.chunk.chunkId), ["05-siteaware#01", "11-doctor#03"]);
    assert.deepEqual(searchLexical(lex, [{ term: "nothing", weight: 1 }]), []);
    const ar = buildLexicalIndex(prepareIndex({ schemaVersion: 1, embedding: { model: "m", dimensions: 6 }, chunks: [chunk("06-wesal#07", "منع التعارض بالتزامن والمعاملات", unit(0), { lang: "ar" }), chunk("01-p#01", "ملف شخصي", unit(1))] }).entries);
    assert.equal(searchLexical(ar, tokenize("التزامن").content.map((term) => ({ term, weight: 1 })))[0].chunk.chunkId, "06-wesal#07");
    assert.equal(termCoverage(lex, [{ term: "booking", weight: 1 }, { term: "japan", weight: 1 }]), 0.5);
  });
  test("RRF sums reciprocal ranks and breaks ties deterministically", () => {
    const c = (id) => ({ chunkId: id });
    const fused = reciprocalRankFusion(
      [
        { name: "a", items: [{ chunk: c("x"), rank: 1 }, { chunk: c("y"), rank: 2 }] },
        { name: "b", items: [{ chunk: c("y"), rank: 1 }, { chunk: c("z"), rank: 2 }] },
      ],
      60,
    );
    assert.equal(fused[0].chunk.chunkId, "y");
    assert.ok(Math.abs(fused[0].fused - (1 / 62 + 1 / 61)) < 1e-12);
    assert.deepEqual(fused[0].ranks, { a: 2, b: 1 });
    const tie = reciprocalRankFusion([{ name: "a", items: [{ chunk: c("q"), rank: 1 }] }, { name: "b", items: [{ chunk: c("p"), rank: 1 }] }]);
    assert.deepEqual(tie.map((x) => x.chunk.chunkId), ["p", "q"]);
  });
});

describe("evidence selection", () => {
  const cfg = RETRIEVAL_CONFIG.selection;
  const item = (id, rank, extra = {}) => ({ chunk: { chunkId: id, docId: id.split("#")[0], authority: id.startsWith("16") ? "derived" : "canonical", category: extra.category ?? "project", contentHash: extra.hash ?? id, canonicalSourceIds: extra.sources }, rank, semanticScore: extra.sem ?? 0.6 - rank / 100, lexicalScore: extra.lex ?? 0 });
  const plain = { entities: [], multiProject: false };

  test("canonical evidence comes before FAQ, FAQ is capped and duplicates are dropped", () => {
    const fused = [item("16-faq#q1", 1), item("16-faq#q2", 2), item("16-faq#q3", 3), item("06-w#1", 4), item("06-w#2", 5, { hash: "06-w#1" })];
    const { selected, excluded } = selectEvidence(fused, plain, cfg);
    assert.deepEqual(selected.map((x) => x.chunk.chunkId), ["06-w#1", "16-faq#q1", "16-faq#q2"]);
    assert.deepEqual(excluded.map((x) => [x.item.chunk.chunkId, x.reason]).sort(), [["06-w#2", "duplicate"], ["16-faq#q3", "faq_cap"]]);
  });
  test("weak candidates are not used to fill slots unless BM25 also matched them", () => {
    const fused = [item("06-w#1", 1, { sem: 0.6 }), item("05-s#1", 2, { sem: 0.3 }), item("11-d#1", 3, { sem: 0.3, lex: 2 })];
    const { selected, excluded } = selectEvidence(fused, plain, cfg);
    assert.deepEqual(selected.map((x) => x.chunk.chunkId), ["06-w#1", "11-d#1"]);
    assert.deepEqual(excluded.map((x) => x.reason), ["below_relevance_floor"]);
  });
  test("a named project may use more of its own sections; other documents keep the normal limit", () => {
    const fused = [1, 2, 3, 4, 5].map((n) => item(`06-w#${n}`, n));
    const focused = selectEvidence(fused, { entities: [{ docs: ["06"] }], multiProject: false }, cfg);
    assert.equal(focused.selected.length, cfg.maxPerDocumentFocused);
    assert.equal(selectEvidence(fused, plain, cfg).selected.length, cfg.maxPerDocument);
  });
  test("multi-project questions take one chunk per document before a second from any", () => {
    const fused = [item("05-s#1", 1), item("05-s#2", 2), item("05-s#3", 3), item("11-d#1", 4), item("06-w#1", 5)];
    const { selected } = selectEvidence(fused, { entities: [], multiProject: true }, { ...cfg, finalK: 3 });
    assert.deepEqual(selected.map((x) => x.chunk.chunkId).sort(), ["05-s#1", "06-w#1", "11-d#1"]);
  });
});

describe("relevance gate", () => {
  const gate = RETRIEVAL_CONFIG.gate;
  const sel = [{ chunk: { authority: "canonical" } }];
  const analysis = (q, extra = {}) => ({ query: q, entities: [], concepts: [], ...extra });
  const sig = (q, semTop, coverage, extra = {}) =>
    relevanceSignals({ analysis: analysis(q, extra), semantic: [{ score: semTop, chunk: { docId: "a" } }], lexical: coverage ? [{ score: 1, chunk: { docId: "a" } }] : [], coverage });

  test("out-of-scope: no domain terms, no corpus terms, low similarity → insufficient", () => {
    const a = assessRelevance(sig("What is the capital of Japan?", 0.1, 0), sel, gate);
    assert.equal(a.status, "insufficient");
    assert.equal(a.scope, "out_of_scope");
    assert.ok(a.reasons.includes("NO_DOMAIN_TERMS") && a.reasons.includes("LOW_SEMANTIC_SIMILARITY"));
  });
  test("in-scope but unsupported: about the owner, partly covered → weak and in scope", () => {
    const a = assessRelevance(sig("Does he hold any Microsoft certifications?", 0.44, 0.33), sel, gate);
    assert.equal(a.status, "weak");
    assert.equal(a.scope, "in_scope");
    const ar = relevanceSignals({ analysis: analysis("كم كان راتبه؟"), semantic: [], lexical: [], coverage: 0 });
    assert.equal(ar.ownerReference, true, "Arabic attached pronoun refers to the owner");
    assert.equal(relevanceSignals({ analysis: analysis("اعطيني وصفة كبسة"), semantic: [], lexical: [], coverage: 0 }).ownerReference, false);
  });
  test("domain terms with reasonable similarity → sufficient; with very low similarity → weak", () => {
    const withEntity = { entities: [{ id: "wesal" }] };
    assert.equal(assessRelevance(sig("Wesal booking", 0.5, 1, withEntity), sel, gate).status, "sufficient");
    assert.equal(assessRelevance(sig("Wesal booking", 0.15, 1, withEntity), sel, gate).status, "weak");
    assert.equal(assessRelevance(sig("Wesal booking", 0.5, 1, withEntity), [], gate).status, "insufficient");
  });
});

describe("embedding cache", () => {
  test("hits, misses, TTL expiry, LRU eviction and key separation", async () => {
    let clock = 0;
    const cache = createEmbeddingCache({ maxEntries: 2, ttlMs: 100, now: () => clock });
    const inner = fixedEmbed([1, 0]);
    const embed = withEmbeddingCache(inner, cache, { model: "m", dimensions: 2 });
    assert.equal((await embed("a")).cached, false);
    assert.equal((await embed("a")).cached, true);
    await embed("b");
    await embed("c"); // evicts the least recently used ("a")
    assert.equal((await embed("a")).cached, false);
    clock = 1000; // past TTL
    assert.equal((await embed("c")).cached, false);
    assert.notEqual(cache.key("m", 2, "x"), cache.key("m", 3, "x"));
    assert.notEqual(cache.key("m", 2, "x"), cache.key("other", 2, "x"));
    assert.doesNotMatch(cache.key("m", 2, "secret question"), /secret/);
  });
  test("failures are not cached and concurrent identical requests share one call", async () => {
    const cache = createEmbeddingCache();
    let calls = 0;
    let fail = true;
    const embed = withEmbeddingCache(async () => {
      calls++;
      if (fail) throw new Error("boom");
      return { vector: [1], tokens: 1, model: "m" };
    }, cache, { model: "m", dimensions: 1 });
    await assert.rejects(embed("q"), /boom/);
    assert.equal(cache.size, 0);
    fail = false;
    const [a, b] = await Promise.all([embed("q"), embed("q")]);
    assert.equal(calls, 2, "one failed call + one shared call");
    assert.deepEqual([a.cached, b.cached], [false, false]);
    assert.equal((await embed("q")).cached, true);
  });
});

describe("retrieval pipeline (mocked embeddings)", () => {
  test("hybrid fuses semantic and lexical evidence and reports stages", async () => {
    const ix = synthetic();
    const embed = fixedEmbed(unit(0));
    const r = await retrieveEvidence({ query: "كيف تعامل عبد العزيز مع مشكلة الحجز المزدوج؟", index: ix, embed });
    assert.equal(r.mode, "hybrid");
    assert.equal(r.evidence[0].chunkId, "06-wesal#04");
    assert.equal(r.status, "sufficient");
    assert.deepEqual(embed.calls, ["كيف تعامل مع مشكلة الحجز المزدوج؟ (booking, overlap, conflict, reservation, concurrency)"]);
    for (const k of ["preprocess", "embedding", "lexical", "semantic", "fusion", "selection", "gate", "total"]) assert.equal(typeof r.timingsMs[k], "number", k);
    assert.doesNotMatch(JSON.stringify(r), /"embedding":\s*\[/);
  });
  test("the embedding request starts before BM25 runs (parallel stages)", async () => {
    const ix = synthetic();
    let release;
    const order = [];
    const embed = (text) => {
      order.push("embed-start");
      return new Promise((res) => (release = () => res({ vector: unit(0), tokens: 1, model: "m" })));
    };
    const p = retrieveEvidence({ query: "Wesal booking", index: ix, embed });
    await new Promise((r) => setImmediate(r));
    order.push("lexical-done-before-release");
    release();
    await p;
    assert.deepEqual(order, ["embed-start", "lexical-done-before-release"]);
  });
  test("provider failure and timeout degrade to BM25 with reason codes", async () => {
    const ix = synthetic();
    const failing = async () => {
      throw new RetrievalError("embedding_failed", "query embedding request failed (500)");
    };
    const r = await retrieveEvidence({ query: "Wesal booking overlap", index: ix, embed: failing });
    assert.equal(r.mode, "lexical_fallback");
    assert.ok(r.reasons.includes("EMBEDDING_UNAVAILABLE"));
    assert.equal(r.status, "weak", "fallback evidence is never reported as fully sufficient");
    assert.equal(r.evidence[0].chunkId, "06-wesal#04");
    const timeout = async () => {
      throw Object.assign(new RetrievalError("embedding_failed", "query embedding request timed out"), { timedOut: true });
    };
    const t = await retrieveEvidence({ query: "Wesal booking overlap", index: ix, embed: timeout });
    assert.ok(t.reasons.includes("EMBEDDING_TIMEOUT"));
    const sem = await retrieveEvidence({ query: "Wesal booking", index: ix, embed: failing, config: { mode: "semantic" } });
    assert.equal(sem.mode, "unavailable");
    assert.equal(sem.status, "insufficient");
  });
  test("empty queries fail before any API call; dimension mismatch is refused", async () => {
    const ix = synthetic();
    const embed = fixedEmbed(unit(0));
    for (const q of ["", "   ", "؟؟"]) await assert.rejects(retrieveEvidence({ query: q, index: ix, embed }), (e) => e.code === "empty_query");
    assert.equal(embed.calls.length, 0);
    await assert.rejects(retrieveEvidence({ query: "Wesal", index: ix, embed: fixedEmbed([1, 0]) }), (e) => e.code === "dimension_mismatch");
  });
  test("ranking is deterministic and modes are selectable", async () => {
    const ix = synthetic();
    const a = await retrieveEvidence({ query: "Gemini AI assistant projects", index: ix, embed: fixedEmbed(unit(2)) });
    const b = await retrieveEvidence({ query: "Gemini AI assistant projects", index: ix, embed: fixedEmbed(unit(2)) });
    assert.deepEqual(a.ranking.map((x) => x.chunkId), b.ranking.map((x) => x.chunkId));
    const lex = await retrieveEvidence({ query: "Gemini", index: ix, config: { mode: "lexical" } });
    assert.equal(lex.mode, "lexical");
    assert.ok(lex.ranking.every((x) => x.semanticRank === null));
    assert.throws(() => resolveConfig({ mode: "vector-db" }), /unknown retrieval mode/);
  });
  test("an out-of-scope query withholds its context", async () => {
    const ix = synthetic();
    const r = await retrieveEvidence({ query: "ما هي عاصمة اليابان", index: ix, embed: fixedEmbed([0.1, 0.1, 0.1, 0.1, 0.1, 0.1].map((v, i) => (i === 4 ? 0.15 : -v))) });
    assert.equal(r.status, "insufficient");
    assert.deepEqual(r.evidence, []);
  });
});

describe("real index, lexical mode (no API calls)", () => {
  const ix = loadIndex(INDEX_PATH);
  const run = (query, previous = []) => retrieveEvidence({ query, previous, index: ix, config: { mode: "lexical" } });
  const top = (r, n) => r.evidence.slice(0, n).map((x) => x.chunkId);

  test("double booking (Arabic) finds Wesal booking evidence in the top five", async () => {
    assert.ok(top(await run("كيف تعامل عبد العزيز مع مشكلة الحجز المزدوج؟"), 5).includes("06-wesal#04-booking-and-hall-management"));
  });
  test("conversational database follow-up stays on Wesal; topic change moves to NRCP", async () => {
    const r = await run("شو قاعدة البيانات المستخدمة فيه؟", [{ role: "user", content: "احكيلي عن مشروع وصال" }]);
    assert.ok(top(r, 3).includes("06-wesal#03-stack-and-architecture"));
    const t = await run("طيب وشو هو مشروع NRCP؟", [{ role: "user", content: "احكيلي عن مشروع وصال" }]);
    assert.ok(t.evidence.slice(0, 3).every((x) => x.docId.startsWith("08") || x.docId.startsWith("16")));
  });
  test("Japan's capital yields no usable evidence", async () => {
    const r = await run("ما هي عاصمة اليابان");
    assert.equal(r.status, "insufficient");
    assert.deepEqual(r.evidence, []);
  });
  test("the index file is unchanged", () => {
    assert.equal(createHash("sha256").update(readFileSync(INDEX_PATH)).digest("hex"), INDEX_SHA);
  });
});

describe("evaluation dataset and metrics", () => {
  const cases = readFileSync(join(ROOT, "evaluation", "retrieval-eval.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  test("dataset is well-formed, references real chunks, and is separate from the knowledge holdout", () => {
    const ids = new Set(loadIndex(INDEX_PATH).entries.map((e) => e.chunk.chunkId));
    assert.ok(cases.length >= 60);
    assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
    for (const c of cases) {
      assert.ok(["dev", "test"].includes(c.split), c.id);
      assert.ok(["en", "ar", "mixed"].includes(c.language), c.id);
      assert.ok(["answer", "unsupported", "out_of_scope"].includes(c.expected_behavior), c.id);
      assert.equal(c.sufficient_evidence, c.expected_behavior === "answer", c.id);
      if (c.expected_behavior === "answer") assert.ok(c.evidence_groups.length > 0, c.id);
      for (const g of c.evidence_groups) for (const id of g) assert.ok(ids.has(id), `${c.id}: ${id}`);
    }
    const holdout = readFileSync(join(ROOT, "knowledge", "evaluation", "holdout.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => normalizeForMatch(JSON.parse(l).query));
    for (const c of cases) assert.ok(!holdout.includes(normalizeForMatch(c.query)), `${c.id} duplicates a holdout query`);
    assert.ok(cases.filter((c) => c.split === "test").length >= 30);
  });
  test("metrics: recall, precision, MRR and nDCG on a hand-checked example", () => {
    const c = { evidence_groups: [["a"], ["b"]], expected_canonical_docs: ["06"] };
    const ch = (id, docId = "99-x", authority = "canonical") => ({ chunkId: id, docId, authority });
    const ranked = [ch("x"), ch("a", "06-w"), ch("y", "06-w"), ch("b", "06-w")];
    assert.equal(gradeFor(c, ranked[1]), 2);
    assert.equal(gradeFor(c, ranked[2]), 1);
    assert.equal(groupRecallAt(c, ranked, 2), 0.5);
    assert.equal(groupRecallAt(c, ranked, 4), 1);
    assert.equal(precisionAt(c, ranked, 4), 0.75);
    assert.equal(reciprocalRank(c, ranked), 0.5);
    const ideal = [ch("a", "06-w"), ch("b", "06-w"), ch("y", "06-w")];
    assert.equal(ndcgAt(c, ideal, 3, ideal), 1);
    assert.ok(ndcgAt(c, ranked, 3, ideal) < 1);
  });
});

describe("skills questions in Arabic", () => {
  test("\"احكيلي عن مهاراته\" is a portfolio question that reaches the technical skills document", async () => {
    for (const q of ["احكيلي عن مهاراته", "شو مهارات عبد العزيز؟", "What is he good at?"]) {
      assert.ok(analyzeQuery(q).concepts.includes("skills"), q);
    }
    const r = await retrieveEvidence({ query: "احكيلي عن مهاراته", index: loadIndex(INDEX_PATH), config: { mode: "lexical" } });
    assert.notEqual(r.status, "insufficient");
    assert.ok(r.evidence.some((e) => e.docId.startsWith("04")), "Technical Skills is among the evidence");
  });
});

describe("graduate or student", () => {
  test("\"هل عبد العزيز خريج ام طالب؟\" reaches the education document, in both languages", async () => {
    for (const q of ["هل عبد العزيز خريج ام طالب؟", "هل هو خريج؟", "لسا طالب؟", "متى اتخرج؟", "Is he a graduate or still a student?"]) {
      assert.ok(analyzeQuery(q).concepts.includes("education"), q);
    }
    for (const q of ["هل عبد العزيز خريج ام طالب؟", "Is Abdulaziz a graduate or a student?"]) {
      const r = await retrieveEvidence({ query: q, index: loadIndex(INDEX_PATH), config: { mode: "lexical" } });
      assert.notEqual(r.status, "insufficient", q);
      assert.ok(r.evidence.some((e) => e.docId.startsWith("02")), `${q}: Education is among the evidence`);
    }
  });
});
