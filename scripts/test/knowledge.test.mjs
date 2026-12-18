// Phase 5B tests: knowledge integrity after the enhancement, chunk-reference integrity of both evaluation sets,
// incremental embedding updates, the question-target gate and answerability hints.
// No API calls: synthetic vectors, a mock embedding client, and the real index read-only (lexical mode only).

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { buildChunks } from "../lib/knowledge.mjs";
import { buildEmbeddingIndex, contentHash } from "../lib/embeddings.mjs";
import { evidenceLimitations, questionTarget, requestedDetail } from "../../lib/assistant/answerability.mjs";
import { analyzeQuery } from "../../lib/assistant/understanding.mjs";
import { assessRelevance, relevanceSignals } from "../../lib/assistant/gate.mjs";
import { RETRIEVAL_CONFIG } from "../../lib/assistant/config.mjs";
import { loadIndex, prepareIndex } from "../../lib/assistant/index-store.mjs";
import { retrieveEvidence } from "../../lib/assistant/pipeline.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const INDEX_PATH = join(ROOT, "lib", "assistant", "index.json");
const readJsonl = (p) => readFileSync(join(ROOT, p), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const { manifest, chunks } = buildChunks();
const index = loadIndex(INDEX_PATH);
const rawIndex = JSON.parse(readFileSync(INDEX_PATH, "utf8"));

describe("knowledge and index consistency", () => {
  test("the index holds exactly the chunks the knowledge base produces, with matching content hashes", () => {
    const byId = new Map(rawIndex.chunks.map((c) => [c.chunkId, c]));
    assert.equal(rawIndex.chunks.length, chunks.length);
    for (const c of chunks) {
      const ix = byId.get(c.chunkId);
      assert.ok(ix, `${c.chunkId} missing from index (run npm run kb:embed)`);
      assert.equal(ix.contentHash, contentHash(c.text), `${c.chunkId} is stale`);
    }
    assert.equal(rawIndex.knowledgeVersion, manifest.knowledge_version);
  });
  test("vectors keep the model and dimensions and are (near) unit length", () => {
    assert.equal(index.model, "text-embedding-3-small");
    assert.equal(index.dimensions, 1536);
    for (const c of rawIndex.chunks) {
      assert.equal(c.embedding.length, 1536);
      const norm = Math.hypot(...c.embedding);
      assert.ok(Math.abs(norm - 1) < 0.01, `${c.chunkId} norm ${norm}`);
    }
  });
  test("FAQ sources point at existing canonical documents, and FAQ stays derived", () => {
    const docNums = new Set(manifest.documents.filter((d) => d.source_authority === "canonical").map((d) => d.id.slice(0, 2)));
    for (const c of chunks.filter((x) => x.docId === "16-faq")) {
      assert.ok(c.canonicalSourceIds.length > 0, c.chunkId);
      for (const s of c.canonicalSourceIds) assert.ok(docNums.has(s), `${c.chunkId} → ${s}`);
      assert.equal(c.authority, "derived");
    }
  });
  test("canonical and FAQ agree on Wesal's double-booking prevention (Q37 ↔ 06)", () => {
    const q37 = chunks.find((c) => c.chunkId === "16-faq#q37").text;
    const wesal = chunks.filter((c) => c.docId === "06-wesal").map((c) => c.text).join("\n");
    for (const term of ["double-booking", "الحجز المزدوج"]) {
      assert.ok(q37.includes(term), `Q37 lacks ${term}`);
      assert.ok(wesal.toLowerCase().includes(term.toLowerCase().replace("-", " ")) || wesal.includes(term), `06 lacks ${term}`);
    }
  });
  test("each project with a dedicated AI statement in document 13 also documents it in its own document", () => {
    const docText = (prefix) => chunks.filter((c) => c.docId.startsWith(prefix)).map((c) => c.text).join("\n");
    assert.match(docText("05"), /Gemini/);
    assert.match(docText("11"), /Gemini/);
    assert.match(docText("06"), /AI assistant/);
    assert.match(docText("09"), /Claude Code/);
    assert.match(docText("07"), /No AI integration/);
    assert.match(docText("08"), /No AI functionality/);
  });
  test("no chunk exceeds the section size that forces a split, except where the dry run reports it", () => {
    assert.ok(chunks.every((c) => !c.parts || c.parts <= 2));
  });
});

describe("evaluation reference integrity", () => {
  const ids = new Set(rawIndex.chunks.map((c) => c.chunkId));
  const successors = JSON.parse(readFileSync(join(ROOT, "evaluation", "chunk-successors.json"), "utf8"));
  test("successor mappings point from known IDs to chunks that exist", () => {
    for (const [from, to] of Object.entries(successors)) {
      assert.ok(ids.has(from) || to.length, from);
      for (const t of to) assert.ok(ids.has(t), `${from} → ${t} missing`);
    }
  });
  for (const file of ["evaluation/retrieval-eval.jsonl", "evaluation/independent-eval.jsonl"]) {
    test(`${file}: every evidence chunk exists in the index or has a successor that does`, () => {
      for (const c of readJsonl(file)) {
        for (const id of c.evidence_groups.flat()) assert.ok(ids.has(id) || (successors[id] ?? []).some((s) => ids.has(s)), `${c.id}: ${id}`);
      }
    });
  }
  test("the independent set matches its frozen hash and minimum composition", () => {
    const freeze = JSON.parse(readFileSync(join(ROOT, "evaluation", "independent-eval.freeze.json"), "utf8"));
    const bytes = readFileSync(join(ROOT, freeze.file));
    assert.equal(createHash("sha256").update(bytes).digest("hex"), freeze.sha256, "independent-eval.jsonl changed after freezing");
    const rows = readJsonl(freeze.file);
    assert.ok(rows.filter((r) => r.expected_behavior === "out_of_scope").length >= 30);
    assert.ok(rows.filter((r) => r.expected_behavior === "unsupported").length >= 20);
    assert.ok(rows.some((r) => r.split === "heldout"));
  });
});

describe("incremental embedding update", () => {
  function mockClient() {
    const calls = [];
    return {
      calls,
      embeddings: {
        async create(params) {
          calls.push(params);
          return {
            model: params.model,
            data: params.input.map((text, i) => ({ index: i, embedding: Array.from({ length: params.dimensions }, (_, d) => ((text.length + d) % 5) + 1) })),
            usage: { prompt_tokens: params.input.length * 10, total_tokens: 0 },
          };
        },
      },
    };
  }
  const base = { manifest, model: "text-embedding-3-small", dimensions: 4, retry: { sleep: async () => {}, baseDelayMs: 1 } };

  test("only new and changed chunks are embedded; unchanged vectors are kept and removed chunks disappear", async () => {
    const first = await buildEmbeddingIndex({ ...base, chunks: chunks.slice(0, 20), client: mockClient() });
    const changed = { ...chunks[3], text: `${chunks[3].text} (edited)` };
    const next = [...chunks.slice(0, 3), changed, ...chunks.slice(4, 18), chunks[30], chunks[31]]; // 18,19 removed; 30,31 added
    const client = mockClient();
    const second = await buildEmbeddingIndex({ ...base, chunks: next, client, existing: first });
    assert.equal(second.stats.embedded, 3);
    assert.equal(second.stats.reused, 17);
    assert.deepEqual(client.calls.flatMap((c) => c.input).sort(), [changed.text, chunks[30].text, chunks[31].text].sort());
    const ids = second.chunks.map((c) => c.chunkId);
    assert.ok(!ids.includes(chunks[18].chunkId) && !ids.includes(chunks[19].chunkId), "obsolete chunks removed");
    const before = new Map(first.chunks.map((c) => [c.chunkId, c.embedding]));
    for (const c of second.chunks) if (c.chunkId !== changed.chunkId && before.has(c.chunkId)) assert.deepEqual(c.embedding, before.get(c.chunkId));
  });
});

describe("question target and answerability", () => {
  const target = (q, previous) => {
    const a = analyzeQuery(q, previous);
    return questionTarget(a, relevanceSignals({ analysis: a, semantic: [], lexical: [], coverage: 0 }).ownerReference);
  };
  test("general-knowledge requests are recognised in English, Arabic and mixed text", () => {
    for (const q of ["Explain how gradient descent works.", "What is a hash table?", "How do I configure CORS in ASP.NET Core?", "What's the difference between REST and GraphQL?", "اشرحلي شو هي الـ embeddings", "شو الفرق بين PostgreSQL و MySQL؟", "كيف بعمل migration بـ EF Core؟"]) {
      assert.equal(target(q), "general", q);
    }
  });
  test("questions tied to the owner or the portfolio are never general", () => {
    for (const q of ["What is his experience with embeddings?", "How does SiteAware discover pages?", "What is Wesal?", "Which projects used PostgreSQL?", "شو الفرق بين دوره بوصال ودوره بـ NRCP؟", "اشرحلي مشروع تخرجه", "كيف بيتواصل معه الواحد؟"]) {
      assert.equal(target(q), "portfolio", q);
    }
    assert.equal(target("What is the license?", [{ role: "user", content: "Tell me about Agent Prompt Architect" }]), "general", "no reference marker → no carry");
    assert.equal(target("How does it handle bookings?", [{ role: "user", content: "Tell me about Wesal" }]), "portfolio");
  });
  test("the gate withholds evidence for general questions, unless the rule is switched off", () => {
    const a = analyzeQuery("How do JWT refresh tokens work?");
    const s = relevanceSignals({ analysis: a, semantic: [{ score: 0.45, chunk: { docId: "x" } }], lexical: [{ score: 2, chunk: { docId: "x" } }], coverage: 0.8 });
    const sel = [{ chunk: { authority: "canonical" } }];
    const r = assessRelevance(s, sel, RETRIEVAL_CONFIG.gate);
    assert.equal(r.status, "insufficient");
    assert.equal(r.scope, "out_of_scope");
    assert.equal(r.reasons[0], "GENERAL_KNOWLEDGE_QUESTION");
    assert.equal(assessRelevance(s, sel, { ...RETRIEVAL_CONFIG.gate, rejectGeneral: false }).status, "sufficient");
  });
  test("requested detail kinds are detected without deciding answerability", () => {
    assert.deepEqual(requestedDetail("What is his expected salary?"), ["compensation"]);
    assert.ok(requestedDetail("How many users does SiteAware have?").includes("quantity"));
    assert.ok(requestedDetail("Who were his freelance clients?").includes("identity"));
    assert.ok(requestedDetail("كم عدد مستخدمي المنصة؟").includes("quantity"));
    assert.deepEqual(requestedDetail("What is Wesal?"), []);
  });
  test("limitation sentences are extracted as evidence of absence", () => {
    const ev = [{ metadata: { chunkId: "03#03", text: "T > S\n\nHe did freelance work. Specific client identities, counts, compensation and private project details are not documented." } }];
    assert.deepEqual(evidenceLimitations(ev), [{ chunkId: "03#03", text: "Specific client identities, counts, compensation and private project details are not documented." }]);
    assert.deepEqual(evidenceLimitations([{ metadata: { chunkId: "x", text: "T > S\n\nPython and FastAPI." } }]), []);
  });
  test("pipeline output carries answerability hints and never marks the detail as verified", async () => {
    const ix = prepareIndex({
      schemaVersion: 1,
      embedding: { model: "m", dimensions: 3 },
      chunks: [
        { chunkId: "03-w#03", docId: "03-w", title: "Work", sectionPath: ["Work", "Freelance"], sourcePath: "knowledge/knowledge-base/03-w.md", lang: "en", authority: "canonical", category: "experience", text: "Work > Freelance\n\nFreelance software development since June 2026. Compensation is not documented.", embedding: [1, 0, 0], contentHash: "a" },
        { chunkId: "05-s#01", docId: "05-s", title: "SiteAware", sectionPath: ["SiteAware", "Identity"], sourcePath: "knowledge/knowledge-base/05-s.md", lang: "en", authority: "canonical", category: "project", text: "SiteAware > Identity\n\nGraduation project.", embedding: [0, 1, 0], contentHash: "b" },
      ],
    });
    const r = await retrieveEvidence({ query: "How much does he charge for freelance work?", index: ix, embed: async () => ({ vector: [1, 0, 0], tokens: 1 }) });
    assert.equal(r.answerability.questionTarget, "portfolio");
    assert.ok(r.answerability.requestedDetail.includes("compensation"));
    assert.equal(r.answerability.detailVerified, false);
    assert.ok(r.answerability.limitations.some((l) => l.chunkId === "03-w#03"));
  });
});

describe("enhanced knowledge on the real index (lexical mode, no API calls)", () => {
  const run = (query, previous = []) => retrieveEvidence({ query, previous, index, config: { mode: "lexical" } });
  test("the original double-booking question reaches the dedicated conflict sections", async () => {
    const top = (await run("كيف تعامل عبد العزيز مع مشكلة الحجز المزدوج؟")).evidence.slice(0, 5).map((x) => x.chunkId);
    assert.ok(top.some((id) => id.startsWith("06-wesal#08") || id.startsWith("06-wesal#09")), top.join(", "));
  });
  test("Wesal's AI assistant section is found from Arabic and English", async () => {
    for (const q of ["هل في مساعد ذكي بمنصة وصال؟", "Does Wesal have an AI assistant?"]) {
      const top = (await run(q)).evidence.slice(0, 3).map((x) => x.chunkId);
      assert.ok(top.includes("06-wesal#10-ai-assistant"), `${q}: ${top.join(", ")}`);
    }
  });
});

describe("owner-confirmed knowledge (1.2.0)", () => {
  const all = chunks.map((c) => c.text).join("\n");
  const doc = (p) => chunks.filter((c) => c.docId.startsWith(p)).map((c) => c.text).join("\n");
  test("owner name is spelled consistently", () => {
    assert.doesNotMatch(all, /Alkhazendar|Abdulaziaz/);
    assert.match(doc("01"), /Abdulaziz Khazendar \(عبد العزيز الخزندار\)/);
  });
  test("Mabrouk: user-facing capabilities only, no provider/model, no claimed actions", () => {
    const sec = chunks.find((c) => c.chunkId === "06-wesal#10-ai-assistant").text;
    for (const t of ["Mabrouk", "مبروك", "wedding halls", "photographers", "navigate"]) assert.ok(sec.includes(t), t);
    assert.doesNotMatch(sec, /Gemini|OpenAI|GPT|Claude|pgvector/);
    assert.match(sec, /not documented to execute bookings, payments/);
  });
  test("SiteAware database is PostgreSQL with pgvector; the old 'not confirmed' wording is gone", () => {
    assert.match(doc("05"), /PostgreSQL with the pgvector extension/);
    assert.doesNotMatch(doc("05"), /database technologies were not confirmed/);
  });
  test("BIM Home is the UAE employer and BIMROBOTS its product, never a separate employer", () => {
    assert.match(doc("03"), /Employer: BIM Home, a UAE-based company\. Product: BIMROBOTS/);
    assert.match(doc("03"), /BIMROBOTS is a product, not a separate employer/);
    assert.doesNotMatch(all, /relationship between (this engagement|the two engagements) and BIM Home|relationship to BIM Home is unspecified/);
  });
  test("Doctor Solution: about July–December 2026, completed; no exact dates invented", () => {
    assert.match(doc("11"), /approximately July 2026 and was completed in December 2026, about five months; status: Completed/);
    assert.doesNotMatch(doc("11"), /Active Development|قيد التطوير/);
    assert.doesNotMatch(doc("11"), /July \d{1,2},|\d{1,2} July/);
  });
});

describe("Palestinian dialect regressions (lexical mode, no API calls)", () => {
  const run = (query, previous = []) => retrieveEvidence({ query, previous, index, config: { mode: "lexical" } });
  for (const q of ["وين بشتغل هلأ عبد العزيز؟", "وين شغال هلأ؟", "وين بيشتغل حالياً؟", "شو شغله هلا؟"]) {
    test(`current-work question is answered with BIM Home evidence: ${q}`, async () => {
      const r = await run(q);
      assert.notEqual(r.status, "insufficient", r.reasons.join(","));
      assert.ok(r.evidence.slice(0, 5).some((x) => x.chunkId.startsWith("03-work-experience#01") || x.chunkId === "16-faq#q09"), r.evidence.map((x) => x.chunkId).join(", "));
    });
  }
  const wesal = [{ role: "user", content: "شو هو مشروع وصال؟" }];
  for (const q of ["طيب وفي اله رابط؟", "في الو رابط؟", "طيب والها رابط تجريبي؟"]) {
    test(`dialect back-reference keeps the Wesal subject: ${q}`, async () => {
      const a = analyzeQuery(q, wesal);
      assert.deepEqual(a.carriedEntities.map((e) => e.id), ["wesal"]);
      const r = await run(q, wesal);
      assert.ok(r.evidence.length > 0, r.reasons.join(","));
      assert.ok(r.evidence.slice(0, 3).every((x) => x.docId === "06-wesal" || x.chunkId.startsWith("16-faq#q3")), r.evidence.map((x) => x.chunkId).join(", "));
    });
  }
  test("a dialect pronoun without an earlier project carries nothing", () => {
    assert.deepEqual(analyzeQuery("في الو رابط؟").carriedEntities, []);
    assert.deepEqual(analyzeQuery("طيب وفي اله رابط؟", [{ role: "user", content: "مين عبد العزيز؟" }]).carriedEntities, []);
  });
});
