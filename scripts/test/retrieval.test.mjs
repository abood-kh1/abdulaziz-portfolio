// Mocked tests for semantic retrieval. Synthetic vectors and a local mock server only:
// nothing here reads .env.local or calls api.openai.com, and the real index is only read.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { cosineSimilarity, rankByCosine, selectContext, toUnitVector, RetrievalError, DEFAULT_SELECTION } from "../../lib/assistant/ranking.mjs";
import { prepareIndex, loadIndex, clearIndexCache } from "../../lib/assistant/index-store.mjs";
import { prepareQuery, detectQueryLanguage, MAX_QUERY_CHARS } from "../../lib/assistant/query.mjs";
import { createOpenAIEmbedder } from "../../lib/assistant/query-embedding.mjs";
import { retrieve } from "../../lib/assistant/retrieve.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const INDEX = join(ROOT, "lib", "assistant", "index.json");
const tmp = mkdtempSync(join(tmpdir(), "kb-retrieval-"));
after(() => rmSync(tmp, { recursive: true, force: true }));
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const INDEX_SHA_BEFORE = sha(INDEX);

const code = (c) => (err) => err instanceof RetrievalError && err.code === c;

// ---------- synthetic fixtures ----------
/** A chunk with a hand-made vector. */
function chunk(id, vector, extra = {}) {
  const docId = extra.docId ?? id.split("#")[0];
  const text = extra.text ?? `${id} > Section\n\nText of ${id}`;
  return {
    chunkId: id,
    docId,
    title: `Title ${docId}`,
    authority: docId.startsWith("16") ? "derived" : "canonical",
    sourcePath: `knowledge/knowledge-base/${docId}.md`,
    sectionPath: [`Title ${docId}`, "Section"],
    lang: extra.lang ?? "en",
    text,
    contentHash: extra.contentHash ?? createHash("sha256").update(text).digest("hex"),
    embedding: vector,
    ...extra,
  };
}
const syntheticIndex = (chunks, dims = chunks[0].embedding.length) => ({
  schemaVersion: 1,
  knowledgeVersion: "test",
  generatedAt: "2026-12-18T00:00:00Z",
  embedding: { provider: "openai", model: "text-embedding-3-small", dimensions: dims },
  chunks,
});
/** Unit vector at angle θ in the first two dimensions; cos(θ) is its similarity to [1, 0, 0]. */
const at = (deg, dims = 3) => {
  const v = new Array(dims).fill(0);
  v[0] = Math.cos((deg * Math.PI) / 180);
  v[1] = Math.sin((deg * Math.PI) / 180);
  return v;
};
const Q = [1, 0, 0];
const fixedEmbedder = (vector, tokens = 7) => {
  const calls = [];
  const embed = async (text) => {
    calls.push(text);
    return { vector, tokens, model: "text-embedding-3-small" };
  };
  embed.calls = calls;
  return embed;
};

describe("cosine similarity", () => {
  test("matches known values", () => {
    assert.equal(cosineSimilarity([1, 0], [1, 0]), 1);
    assert.equal(cosineSimilarity([1, 0], [0, 1]), 0);
    assert.equal(cosineSimilarity([1, 0], [-1, 0]), -1);
    assert.ok(Math.abs(cosineSimilarity([1, 2, 3], [2, 4, 6]) - 1) < 1e-12, "scale invariant");
    assert.ok(Math.abs(cosineSimilarity([1, 1], [1, 0]) - Math.SQRT1_2) < 1e-12);
  });
  test("zero vectors give 0, never NaN, and cannot be normalised", () => {
    assert.equal(cosineSimilarity([0, 0], [1, 0]), 0);
    assert.throws(() => toUnitVector([0, 0, 0]), code("zero_vector"));
    assert.throws(() => toUnitVector([1, NaN]), code("invalid_vector"));
  });
  test("dimension mismatch throws", () => {
    assert.throws(() => cosineSimilarity([1, 0], [1, 0, 0]), code("dimension_mismatch"));
  });
});

describe("ranking", () => {
  const ix = prepareIndex(syntheticIndex([chunk("01-a#01", at(60)), chunk("02-b#01", at(10)), chunk("03-c#01", at(30)), chunk("04-d#01", at(170))]));
  test("orders by descending cosine with 1-based ranks", () => {
    const r = rankByCosine(Q, ix.entries);
    assert.deepEqual(r.map((x) => x.chunk.chunkId), ["02-b#01", "03-c#01", "01-a#01", "04-d#01"]);
    assert.deepEqual(r.map((x) => x.rank), [1, 2, 3, 4]);
    assert.ok(Math.abs(r[0].score - Math.cos(Math.PI / 18)) < 1e-6);
    assert.ok(r[3].score < 0);
  });
  test("ties keep index order", () => {
    const t = prepareIndex(syntheticIndex([chunk("01-a#01", at(20)), chunk("02-b#01", at(-20))]));
    assert.deepEqual(rankByCosine(Q, t.entries).map((x) => x.chunk.chunkId), ["01-a#01", "02-b#01"]);
  });
  test("query of the wrong size or a zero query is refused", () => {
    assert.throws(() => rankByCosine([1, 0], ix.entries), code("dimension_mismatch"));
    assert.throws(() => rankByCosine([0, 0, 0], ix.entries), code("zero_vector"));
  });
  test("the stored vector does not leak into ranked chunks", () => {
    assert.equal("embedding" in rankByCosine(Q, ix.entries)[0].chunk, false);
  });
});

describe("context selection", () => {
  const rankFrom = (chunks) => rankByCosine(Q, prepareIndex(syntheticIndex(chunks)).entries);

  test("duplicates (same content) are removed, keeping the best-ranked copy", () => {
    const dup = "same text";
    const r = rankFrom([chunk("01-a#01", at(5), { text: dup }), chunk("02-b#01", at(10), { text: dup }), chunk("03-c#01", at(20))]);
    const { selected, skipped } = selectContext(r);
    assert.deepEqual(selected.map((x) => x.chunk.chunkId), ["01-a#01", "03-c#01"]);
    assert.deepEqual(skipped.map((s) => [s.chunkId, s.reason]), [["02-b#01", "duplicate"]]);
  });

  test("FAQ chunks are capped", () => {
    const faqs = [1, 2, 3, 4].map((n) => chunk(`16-faq#q0${n}`, at(n), { canonicalSourceIds: [] }));
    const { selected, skipped } = selectContext(rankFrom([...faqs, chunk("05-x#01", at(40))]), { maxFaq: 2 });
    assert.equal(selected.filter((x) => x.chunk.authority === "derived").length, 2);
    assert.deepEqual(skipped.filter((s) => s.reason === "faq_cap").map((s) => s.chunkId), ["16-faq#q03", "16-faq#q04"]);
  });

  test("each canonical document is limited", () => {
    const many = [1, 2, 3, 4, 5].map((n) => chunk(`05-siteaware#0${n}`, at(n), { docId: "05-siteaware" }));
    const { selected, skipped } = selectContext(rankFrom([...many, chunk("06-wesal#01", at(30))]), { maxPerDocument: 3 });
    assert.equal(selected.filter((x) => x.chunk.docId === "05-siteaware").length, 3);
    assert.ok(selected.some((x) => x.chunk.docId === "06-wesal"));
    assert.equal(skipped.filter((s) => s.reason === "document_cap").length, 2);
  });

  test("an FAQ hit brings in the best canonical chunk of its source document when it ranks high enough", () => {
    const chunks = [
      chunk("16-faq#q10", at(2), { canonicalSourceIds: ["11"] }),
      chunk("05-siteaware#01", at(5)),
      chunk("11-doctor#02", at(50), { docId: "11-doctor" }), // outside candidateK=2 but within expansion limit
      chunk("11-doctor#03", at(70), { docId: "11-doctor" }),
    ];
    const { selected } = selectContext(rankFrom(chunks), { candidateK: 2, expansionRankLimit: 4 });
    const added = selected.find((x) => x.chunk.chunkId === "11-doctor#02");
    assert.ok(added, "best canonical chunk of doc 11 added");
    assert.equal(added.via, "canonical-for:16-faq#q10");
    assert.ok(!selected.some((x) => x.chunk.chunkId === "11-doctor#03"), "only the best one");
  });

  test("irrelevant canonical evidence is not forced in", () => {
    const chunks = [chunk("16-faq#q10", at(2), { canonicalSourceIds: ["11"] }), chunk("05-a#01", at(5)), chunk("06-b#01", at(8)), chunk("11-doctor#02", at(150), { docId: "11-doctor" })];
    const { selected } = selectContext(rankFrom(chunks), { candidateK: 3, expansionRankLimit: 3 });
    assert.ok(!selected.some((x) => x.chunk.docId === "11-doctor"));
  });

  test("final context keeps canonical evidence first and drops the lowest FAQ on overflow", () => {
    const chunks = [
      chunk("16-faq#q01", at(1), { canonicalSourceIds: [] }),
      chunk("16-faq#q02", at(2), { canonicalSourceIds: [] }),
      ...[3, 4, 5].map((n) => chunk(`0${n}-doc#01`, at(n * 3))),
    ];
    const { selected, skipped } = selectContext(rankFrom(chunks), { finalK: 4 });
    assert.deepEqual(selected.map((x) => x.chunk.chunkId), ["03-doc#01", "04-doc#01", "05-doc#01", "16-faq#q01"]);
    assert.deepEqual(skipped.map((s) => [s.chunkId, s.reason]), [["16-faq#q02", "final_limit"]]);
  });

  test("invalid configuration is refused", () => {
    assert.throws(() => selectContext([], { finalK: 0 }), code("invalid_config"));
    assert.throws(() => selectContext([], { maxFaq: -1 }), code("invalid_config"));
    assert.throws(() => selectContext([], { candidateK: 1.5 }), code("invalid_config"));
  });

  test("defaults are the Phase 5A hypotheses", () => {
    assert.deepEqual({ ...DEFAULT_SELECTION }, { candidateK: 12, finalK: 8, maxFaq: 2, maxPerDocument: 3, expansionRankLimit: 24 });
  });
});

describe("queries (Arabic and English)", () => {
  test("empty, blank, symbol-only and over-long queries are refused before any API call", async () => {
    const embed = fixedEmbedder(Q);
    const ix = prepareIndex(syntheticIndex([chunk("01-a#01", at(0))]));
    for (const q of ["", "   ", "​‏", "?!…", 42]) {
      await assert.rejects(retrieve({ query: q, index: ix, embed }), (e) => e instanceof RetrievalError && /empty_query|invalid_query/.test(e.code));
    }
    await assert.rejects(retrieve({ query: "a".repeat(MAX_QUERY_CHARS + 1), index: ix, embed }), code("query_too_long"));
    assert.equal(embed.calls.length, 0);
  });

  test("Arabic and English queries are normalised and detected without filtering", () => {
    assert.equal(prepareQuery("  What   is\nSiteAware? ").query, "What is SiteAware?");
    assert.equal(prepareQuery("ما هو مشروع SiteAware؟").language, "ar");
    assert.equal(prepareQuery("What is SiteAware?").language, "en");
    assert.equal(detectQueryLanguage("Wesal وصال booking حجز"), "mixed");
    assert.equal(prepareQuery("ﻻ").query.length, 1); // presentation-form letter is kept
    assert.equal(prepareQuery("أَهلاً").query, "أَهلاً".normalize("NFC"));
  });

  test("a follow-up carries only the latest user turn into the embedded text", () => {
    const p = prepareQuery("وشو كانت قاعدة البيانات فيه؟", [
      { role: "user", content: "Tell me about NRCP." },
      { role: "assistant", content: "NRCP is ..." },
      { role: "user", content: "Tell me about the Wesal project." },
    ]);
    assert.equal(p.embeddingText, "Tell me about the Wesal project.\nوشو كانت قاعدة البيانات فيه؟");
    assert.equal(p.query, "وشو كانت قاعدة البيانات فيه؟");
    assert.equal(p.language, "ar");
    assert.equal(prepareQuery("hi", [{ role: "assistant", content: "x" }]).embeddingText, "hi");
  });

  test("results across languages are returned with their original language", async () => {
    const ix = prepareIndex(syntheticIndex([chunk("05-siteaware#08", at(5), { lang: "ar" }), chunk("05-siteaware#01", at(10)), chunk("16-faq#q20", at(15), { lang: "bilingual", canonicalSourceIds: ["05"] })]));
    const r = await retrieve({ query: "ما هو SiteAware؟", index: ix, embed: fixedEmbedder(Q) });
    assert.equal(r.queryLanguage, "ar");
    assert.deepEqual(r.results.map((x) => [x.chunkId, x.lang]), [["05-siteaware#08", "ar"], ["05-siteaware#01", "en"], ["16-faq#q20", "bilingual"]]);
  });
});

describe("retrieve()", () => {
  test("returns ranked results with metadata, scores, usage and timings, but no vectors", async () => {
    const ix = prepareIndex(syntheticIndex([chunk("01-a#01", at(40)), chunk("02-b#01", at(10), { category: "project" })]));
    let t = 0;
    const r = await retrieve({ query: "test", index: ix, embed: fixedEmbedder(Q, 3), now: () => (t += 5) });
    assert.deepEqual(r.results.map((x) => x.chunkId), ["02-b#01", "01-a#01"]);
    assert.equal(r.results[0].metadata.category, "project");
    assert.equal(r.usage.embeddingTokens, 3);
    assert.deepEqual(r.timingsMs, { embedding: 5, ranking: 5, total: 10 });
    assert.doesNotMatch(JSON.stringify(r), /"embedding":\[/);
  });

  test("an embedder returning the wrong size is refused", async () => {
    const ix = prepareIndex(syntheticIndex([chunk("01-a#01", at(0))]));
    await assert.rejects(retrieve({ query: "x", index: ix, embed: fixedEmbedder([1, 0]) }), code("dimension_mismatch"));
  });

  test("OpenAI embedder validates the response and hides SDK error details", async () => {
    const ok = createOpenAIEmbedder({ embeddings: { create: async (p) => ({ data: [{ embedding: [0.1, 0.2] }], usage: { prompt_tokens: 4 }, model: p.model }) } }, { model: "text-embedding-3-small", dimensions: 2 });
    assert.deepEqual(await ok("q"), { vector: [0.1, 0.2], tokens: 4, model: "text-embedding-3-small" });
    const wrong = createOpenAIEmbedder({ embeddings: { create: async () => ({ data: [{ embedding: [0.1] }] }) } }, { model: "m", dimensions: 2 });
    await assert.rejects(wrong("q"), code("embedding_failed"));
    const failing = createOpenAIEmbedder({ embeddings: { create: async () => { throw Object.assign(new Error("Incorrect API key provided: sk-secret123456789"), { status: 401 }); } } }, { model: "m", dimensions: 2 });
    await assert.rejects(failing("q"), (e) => e.code === "embedding_failed" && /\(401\)/.test(e.message) && !/sk-secret/.test(e.message));
  });
});

describe("index loading", () => {
  test("invalid indexes are refused with a reason", () => {
    const good = () => syntheticIndex([chunk("01-a#01", at(0)), chunk("02-b#01", at(10))]);
    const cases = [
      [null, /not an object/],
      [{ ...good(), schemaVersion: 2 }, /schema 2/],
      [{ ...good(), chunks: [] }, /no chunks/],
      [{ ...good(), embedding: { model: "m" } }, /dimensions/],
      [{ ...good(), chunks: [chunk("01-a#01", at(0)), chunk("01-a#01", at(5))] }, /duplicate chunk id/],
      [{ ...good(), chunks: [chunk("01-a#01", [1, 0])] }, /2 dimensions, expected 3/],
      [{ ...good(), chunks: [chunk("01-a#01", [0, 0, 0])] }, /zero vector/],
      [{ ...good(), chunks: [chunk("01-a#01", [1, Infinity, 0])] }, /non-finite/],
      [{ ...good(), chunks: [chunk("01-a#01", at(0), { sourcePath: "knowledge/policy/assistant-policy.md" })] }, /outside knowledge-base/],
      [{ ...good(), chunks: [{ ...chunk("01-a#01", at(0)), contentHash: undefined }] }, /no contentHash/],
    ];
    for (const [data, re] of cases) assert.throws(() => prepareIndex(data), (e) => e.code === "invalid_index" && re.test(e.message), String(re));
  });

  test("files: missing, malformed, cached, and reloaded after a change", () => {
    clearIndexCache();
    assert.throws(() => loadIndex(join(tmp, "none.json")), code("index_missing"));
    const bad = join(tmp, "bad.json");
    writeFileSync(bad, "{not json");
    assert.throws(() => loadIndex(bad), code("invalid_index"));

    const file = join(tmp, "small.json");
    writeFileSync(file, JSON.stringify(syntheticIndex([chunk("01-a#01", at(0))])));
    const a = loadIndex(file);
    assert.equal(loadIndex(file), a, "second load is served from the cache");
    writeFileSync(file, JSON.stringify(syntheticIndex([chunk("01-a#01", at(0)), chunk("02-b#01", at(9))])));
    const later = new Date(statSync(file).mtimeMs + 5000);
    utimesSync(file, later, later);
    assert.equal(loadIndex(file).size, 2, "changed file is reloaded");
  });

  test("the real index loads read-only: 144 chunks, 1536 dimensions, and a chunk's own vector ranks it first", () => {
    clearIndexCache();
    const ix = loadIndex(INDEX);
    assert.equal(ix.size, 144);
    assert.equal(ix.dimensions, 1536);
    assert.equal(ix.model, "text-embedding-3-small");
    const raw = JSON.parse(readFileSync(INDEX, "utf8"));
    for (const id of ["05-siteaware#01-project-identity", "16-faq#q04", "01-profile#03-الملخص-العربي"]) {
      const v = raw.chunks.find((c) => c.chunkId === id)?.embedding;
      if (!v) continue;
      const top = rankByCosine(v, ix.entries)[0];
      assert.equal(top.chunk.chunkId, id);
      assert.ok(top.score > 0.9999);
    }
  });
});

describe("kb:search CLI (local mock server, fake key)", () => {
  const FAKE_KEY = "sk-test-FAKEKEY0000000000000000000000";
  const emptyEnv = join(tmp, "empty.env");
  writeFileSync(emptyEnv, "");
  const env = (extra) => {
    const e = { ...process.env };
    for (const k of Object.keys(e)) if (k.startsWith("OPENAI_")) delete e[k];
    return { ...e, ...extra };
  };
  const run = (args, e) =>
    new Promise((res) => {
      const p = spawn(process.execPath, [join(ROOT, "scripts", "search.mjs"), "--env-file", emptyEnv, ...args], { env: e, cwd: ROOT });
      let out = "";
      p.stdout.on("data", (d) => (out += d));
      p.stderr.on("data", (d) => (out += d));
      p.on("close", (c) => res({ code: c, out }));
    });

  test("empty query and missing key fail clearly without a request", async () => {
    const offline = env({ OPENAI_BASE_URL: "http://127.0.0.1:9/v1" });
    const empty = await run(["   "], { ...offline, OPENAI_API_KEY: FAKE_KEY });
    assert.equal(empty.code, 1);
    assert.match(empty.out, /empty_query/);
    const nokey = await run(["What is SiteAware?"], offline);
    assert.equal(nokey.code, 1);
    assert.match(nokey.out, /missing_api_key/);
  });

  test("prints ranked results, scores, usage and latency; never vectors or the key", async () => {
    const raw = JSON.parse(readFileSync(INDEX, "utf8"));
    const target = raw.chunks.find((c) => c.chunkId === "05-siteaware#01-project-identity").embedding;
    const bodies = [];
    const server = createServer((req, res) => {
      let b = "";
      req.on("data", (d) => (b += d));
      req.on("end", () => {
        bodies.push(JSON.parse(b));
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ object: "list", model: "text-embedding-3-small", data: [{ object: "embedding", index: 0, embedding: target }], usage: { prompt_tokens: 9, total_tokens: 9 } }));
      });
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    try {
      const e = env({ OPENAI_BASE_URL: `http://127.0.0.1:${server.address().port}/v1`, OPENAI_API_KEY: FAKE_KEY });
      const r = await run(["ما", "هو", "SiteAware؟", "--previous", "Tell me about his graduation project", "--candidates"], e);
      assert.equal(r.code, 0, r.out);
      assert.equal(bodies.length, 1);
      assert.equal(bodies[0].model, "text-embedding-3-small");
      assert.equal(bodies[0].dimensions, 1536);
      // Since the hybrid pipeline, a previous turn is not pasted into the query: this query names its own
      // project, so only the query itself is embedded. (Follow-ups that refer back are covered in hybrid.test.mjs.)
      assert.equal(bodies[0].input, "ما هو SiteAware؟");
      assert.match(r.out, /Query: +ما هو SiteAware؟ +\[ar\] +\(\+ previous turn: not needed\)/);
      assert.match(r.out, /Model: +text-embedding-3-small, 1536 dimensions/);
      assert.match(r.out, /Latency: +\d+ ms/);
      assert.match(r.out, /Usage: +9 query tokens/);
      assert.match(r.out, / 1\. 1\.0000 +#1 +05-siteaware#01-project-identity +\[canonical, en\]/);
      assert.match(r.out, /SiteAware › Project identity|› Project identity/);
      assert.doesNotMatch(r.out, /FAKEKEY/);
      assert.doesNotMatch(r.out, /-?0\.0\d{5,}, -?0\.0\d{5,}/, "no vector dump");

      const j = await run(["What is SiteAware?", "--json", "--final", "4", "--max-faq", "1"], e);
      const parsed = JSON.parse(j.out);
      assert.equal(parsed.results.length, 4);
      assert.equal(parsed.config.maxFaq, 1);
      assert.ok(parsed.results.filter((x) => x.authority === "derived").length <= 1);
      assert.doesNotMatch(j.out, /"embedding":\s*\[|FAKEKEY/);
    } finally {
      server.close();
    }
  });
});

test("the real index file was not modified by these tests", () => {
  assert.equal(sha(INDEX), INDEX_SHA_BEFORE);
});
