// Mocked tests for the knowledge index pipeline. No test reads .env.local or reaches api.openai.com:
// unit tests inject a fake client, and CLI tests point the real SDK at a local HTTP server with a fake key.

import assert from "node:assert/strict";
import { spawnSync, spawn } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { buildChunks } from "../lib/knowledge.mjs";
import * as E from "../lib/embeddings.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = join(ROOT, "scripts", "build-index.mjs");
const FAKE_KEY = "sk-test-FAKEKEY0000000000000000000000";
const tmp = mkdtempSync(join(tmpdir(), "kb-test-"));
after(() => rmSync(tmp, { recursive: true, force: true }));

const { manifest, chunks } = buildChunks();
const noSleep = { sleep: async () => {}, baseDelayMs: 1 };

/** Deterministic fake vectors; counts calls and inputs. */
function mockClient({ dimensions = 8, failures = [] } = {}) {
  const calls = [];
  return {
    calls,
    embeddings: {
      async create(params) {
        calls.push(params);
        const f = failures.shift();
        if (f) throw f;
        return {
          model: params.model,
          data: params.input.map((text, index) => ({ index, embedding: Array.from({ length: params.dimensions }, (_, d) => ((text.length + d) % 7) / 7) })),
          usage: { prompt_tokens: params.input.reduce((n, t) => n + Math.ceil(t.length / 4), 0), total_tokens: 0 },
        };
      },
    },
  };
}
const apiError = (status, extra = {}) => Object.assign(new Error(`status ${status}`), { status, ...extra });

describe("chunks", () => {
  test("all 139 chunks are produced, with unique ids, from knowledge-base/ only", () => {
    assert.equal(chunks.length, 139);
    assert.equal(new Set(chunks.map((c) => c.chunkId)).size, 139);
    assert.equal(chunks.filter((c) => c.authority === "derived").length, 60);
    for (const c of chunks) {
      assert.ok(c.sourcePath.startsWith("knowledge/knowledge-base/"), c.sourcePath);
      assert.doesNotMatch(c.sourcePath, /policy|evaluation|AUDIT|README/);
    }
  });

  test("a document that does not match the manifest hash is rejected", () => {
    const copy = join(tmp, "kb-copy");
    const src = join(ROOT, "knowledge");
    spawnSync(process.execPath, ["-e", `require("fs").cpSync(${JSON.stringify(src)}, ${JSON.stringify(copy)}, { recursive: true })`]);
    const doc = join(copy, ...manifest.documents[0].path.split("/"));
    writeFileSync(doc, readFileSync(doc, "utf8") + "\nInvented claim.\n");
    assert.throws(() => buildChunks(copy), /does not match manifest/);
  });
});

describe("environment", () => {
  test("loadEnvFile sets missing values, keeps existing ones, and reports only names", () => {
    const file = join(tmp, "env.test");
    writeFileSync(file, "OPENAI_API_KEY=from-file\nOPENAI_EMBEDDING_DIMENSIONS=1536\nOPENAI_EMBEDDING_MODEL=text-embedding-3-small\n");
    const env = { OPENAI_EMBEDDING_MODEL: "already-set", OPENAI_API_KEY: "" };
    const set = E.loadEnvFile(file, env);
    assert.deepEqual(set.sort(), ["OPENAI_API_KEY", "OPENAI_EMBEDDING_DIMENSIONS"]);
    assert.equal(env.OPENAI_API_KEY, "from-file");
    assert.equal(env.OPENAI_EMBEDDING_MODEL, "already-set");
    assert.deepEqual(E.loadEnvFile(join(tmp, "missing.env"), {}), []);
  });

  test("a missing key gives a clear error that says where to put it", () => {
    assert.throws(() => E.readEmbeddingConfig({}), (e) => e instanceof E.ConfigError && /OPENAI_API_KEY is not set.*\.env\.local/.test(e.message));
    assert.throws(() => E.readEmbeddingConfig({ OPENAI_API_KEY: "   " }), E.ConfigError);
  });

  test("dimensions are validated against the model", () => {
    const base = { OPENAI_API_KEY: FAKE_KEY, OPENAI_EMBEDDING_MODEL: "text-embedding-3-small" };
    assert.deepEqual(E.readEmbeddingConfig({ ...base, OPENAI_EMBEDDING_DIMENSIONS: "1536" }), { apiKey: FAKE_KEY, model: "text-embedding-3-small", dimensions: 1536 });
    assert.throws(() => E.readEmbeddingConfig({ ...base, OPENAI_EMBEDDING_DIMENSIONS: "3072" }), /at most 1536/);
    assert.throws(() => E.readEmbeddingConfig({ ...base, OPENAI_EMBEDDING_DIMENSIONS: "abc" }), /positive integer/);
  });

  test("redact removes the key and sk- shaped secrets", () => {
    const out = E.redact(`bad key ${FAKE_KEY} and sk-proj-abcdefghijklmnop`, FAKE_KEY);
    assert.doesNotMatch(out, /FAKEKEY|abcdefghijklmnop/);
  });
});

describe("embedding index", () => {
  test("batches all chunks, validates, and records metadata, hashes, usage and cost", async () => {
    const client = mockClient();
    const index = await E.buildEmbeddingIndex({ chunks, manifest, client, model: "text-embedding-3-small", dimensions: 8, batchSize: 64, now: () => new Date("2026-12-18T00:00:00Z") });
    assert.equal(client.calls.length, 3); // 64 + 64 + 11
    assert.deepEqual(client.calls.map((c) => c.input.length), [64, 64, 11]);
    assert.ok(client.calls.every((c) => c.dimensions === 8 && c.encoding_format === "float"));
    assert.equal(index.chunks.length, 139);
    assert.deepEqual(index.embedding, { provider: "openai", model: "text-embedding-3-small", dimensions: 8, encodingFormat: "float" });
    assert.equal(index.knowledgeVersion, manifest.knowledge_version);
    assert.equal(index.generatedAt, "2026-12-18T00:00:00.000Z");
    const original = chunks[0];
    const stored = index.chunks[0];
    for (const key of Object.keys(original)) assert.deepEqual(stored[key], original[key], key);
    assert.equal(stored.contentHash, E.contentHash(original.text));
    assert.equal(stored.embedding.length, 8);
    assert.equal(index.stats.embedded, 139);
    assert.ok(index.stats.promptTokens > 0);
    assert.equal(index.stats.estimatedCostUsd, (index.stats.promptTokens / 1e6) * 0.02);
  });

  test("unchanged chunks are reused; a changed chunk alone is re-embedded", async () => {
    const first = await E.buildEmbeddingIndex({ chunks, manifest, client: mockClient(), model: "text-embedding-3-small", dimensions: 8 });
    const again = mockClient();
    const second = await E.buildEmbeddingIndex({ chunks, manifest, client: again, model: "text-embedding-3-small", dimensions: 8, existing: first });
    assert.equal(again.calls.length, 0);
    assert.equal(second.stats.reused, 139);

    const edited = chunks.map((c, i) => (i === 5 ? { ...c, text: c.text + " (edited)" } : c));
    const third = mockClient();
    const out = await E.buildEmbeddingIndex({ chunks: edited, manifest, client: third, model: "text-embedding-3-small", dimensions: 8, existing: first });
    assert.equal(third.calls.length, 1);
    assert.deepEqual(third.calls[0].input, [edited[5].text]);
    assert.equal(out.stats.embedded, 1);
  });

  test("an index built with another model or dimension count is refused unless --rebuild", async () => {
    const first = await E.buildEmbeddingIndex({ chunks, manifest, client: mockClient(), model: "text-embedding-3-small", dimensions: 8 });
    await assert.rejects(E.buildEmbeddingIndex({ chunks, manifest, client: mockClient(), model: "text-embedding-3-small", dimensions: 16, existing: first }), E.IndexCompatibilityError);
    await assert.rejects(E.buildEmbeddingIndex({ chunks, manifest, client: mockClient(), model: "text-embedding-3-large", dimensions: 8, existing: first }), E.IndexCompatibilityError);
    const rebuilt = await E.buildEmbeddingIndex({ chunks, manifest, client: mockClient(), model: "text-embedding-3-small", dimensions: 16, existing: first, rebuild: true });
    assert.equal(rebuilt.stats.embedded, 139);
  });

  test("chunks outside knowledge-base/ or not public are refused", async () => {
    const bad = [{ ...chunks[0], chunkId: "x", sourcePath: "knowledge/policy/assistant-policy.md" }];
    await assert.rejects(E.buildEmbeddingIndex({ chunks: bad, manifest, client: mockClient(), model: "m", dimensions: 8 }), /outside knowledge-base/);
    const priv = [{ ...chunks[0], visibility: "private" }];
    await assert.rejects(E.buildEmbeddingIndex({ chunks: priv, manifest, client: mockClient(), model: "m", dimensions: 8 }), /not indexable/);
  });
});

describe("responses and retries", () => {
  const ok = { data: [{ index: 0, embedding: [0.1, 0.2] }], usage: { prompt_tokens: 3 } };
  test("valid responses pass; malformed ones are rejected", () => {
    assert.equal(E.validateEmbeddingResponse(ok, { expected: 1, dimensions: 2 }).tokens, 3);
    const bad = [
      [{ data: [] }, /expected 1/],
      [{ data: [{ index: 0, embedding: [0.1] }], usage: { prompt_tokens: 1 } }, /length 1, expected 2/],
      [{ data: [{ index: 0, embedding: [0.1, NaN] }], usage: { prompt_tokens: 1 } }, /non-numeric/],
      [{ data: [{ index: 3, embedding: [0.1, 0.2] }], usage: { prompt_tokens: 1 } }, /bad or duplicate/],
      [{ data: [{ index: 0, embedding: [0.1, 0.2] }] }, /no token usage/],
      [null, /no data/],
    ];
    for (const [res, re] of bad) assert.throws(() => E.validateEmbeddingResponse(res, { expected: 1, dimensions: 2 }), re);
  });

  test("429 honours retry-after, then succeeds", async () => {
    const waits = [];
    const client = mockClient({ failures: [apiError(429, { headers: { "retry-after-ms": "1500" } })] });
    const index = await E.buildEmbeddingIndex({ chunks: chunks.slice(0, 3), manifest, client, model: "text-embedding-3-small", dimensions: 4, retry: { ...noSleep, sleep: async (ms) => waits.push(ms) } });
    assert.equal(client.calls.length, 2);
    assert.deepEqual(waits, [1500]);
    assert.equal(index.stats.requests, 2);
  });

  test("server errors are retried a bounded number of times", async () => {
    const client = mockClient({ failures: Array.from({ length: 10 }, () => apiError(500)) });
    await assert.rejects(
      E.buildEmbeddingIndex({ chunks: chunks.slice(0, 2), manifest, client, model: "m", dimensions: 4, retry: { ...noSleep, maxAttempts: 3 } }),
      /server error \(500\) after 3 attempt/,
    );
    assert.equal(client.calls.length, 3);
  });

  test("auth failures and exhausted quota are not retried", async () => {
    for (const [err, re] of [[apiError(401), /API key rejected/], [apiError(429, { code: "insufficient_quota" }), /quota exhausted/], [apiError(400), /request failed \(400\)/]]) {
      const client = mockClient({ failures: [err] });
      await assert.rejects(E.buildEmbeddingIndex({ chunks: chunks.slice(0, 1), manifest, client, model: "m", dimensions: 4, retry: noSleep }), re);
      assert.equal(client.calls.length, 1);
    }
  });
});

describe("atomic write", () => {
  test("replaces the target and leaves no temporary files", () => {
    const dir = join(tmp, "atomic");
    const file = join(dir, "index.json");
    E.writeJsonAtomic(file, { v: 1 });
    E.writeJsonAtomic(file, { v: 2 });
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), { v: 2 });
    assert.deepEqual(readdirSync(dir), ["index.json"]);
  });
});

describe("CLI (local mock server, fake key)", () => {
  const emptyEnvFile = join(tmp, "empty.env");
  writeFileSync(emptyEnvFile, "");
  const cleanEnv = (extra) => {
    const env = { ...process.env };
    for (const k of Object.keys(env)) if (k.startsWith("OPENAI_")) delete env[k];
    return { ...env, ...extra };
  };
  const run = (args, env) =>
    new Promise((resolve) => {
      const p = spawn(process.execPath, [SCRIPT, ...args], { env, cwd: ROOT });
      let out = "";
      p.stdout.on("data", (d) => (out += d));
      p.stderr.on("data", (d) => (out += d));
      p.on("close", (code) => resolve({ code, out }));
    });

  test("--embed without a key fails clearly and writes nothing", async () => {
    const target = join(tmp, "nokey.json");
    const { code, out } = await run(["--embed", "--env-file", emptyEnvFile, "--out", target], cleanEnv({ OPENAI_BASE_URL: "http://127.0.0.1:9/v1" }));
    assert.equal(code, 1);
    assert.match(out, /OPENAI_API_KEY is not set/);
    assert.equal(existsSync(target), false);
  });

  test("--embed --estimate makes no request and writes nothing", async () => {
    const target = join(tmp, "estimate.json");
    const { code, out } = await run(["--embed", "--estimate", "--env-file", emptyEnvFile, "--out", target], cleanEnv({ OPENAI_BASE_URL: "http://127.0.0.1:9/v1" }));
    assert.equal(code, 0, out);
    assert.match(out, /to embed: 139/);
    assert.match(out, /no API call was made/);
    assert.equal(existsSync(target), false);
  });

  test("--embed with the real SDK against a local server writes the index; a second run reuses it", async () => {
    let requests = 0;
    let sawKey = false;
    const server = createServer((req, res) => {
      let body = "";
      req.on("data", (d) => (body += d));
      req.on("end", () => {
        requests++;
        sawKey ||= req.headers.authorization === `Bearer ${FAKE_KEY}`;
        const { input, dimensions, model } = JSON.parse(body);
        res.setHeader("content-type", "application/json");
        if (requests === 1) {
          res.statusCode = 429; // first call is rate limited
          res.setHeader("retry-after-ms", "10");
          return res.end(JSON.stringify({ error: { message: "slow down", type: "rate_limit" } }));
        }
        res.end(JSON.stringify({
          object: "list",
          model,
          data: input.map((_, index) => ({ object: "embedding", index, embedding: Array.from({ length: dimensions }, () => 0.5) })),
          usage: { prompt_tokens: input.length * 100, total_tokens: input.length * 100 },
        }));
      });
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const base = `http://127.0.0.1:${server.address().port}/v1`;
    const env = cleanEnv({ OPENAI_BASE_URL: base, OPENAI_API_KEY: FAKE_KEY, OPENAI_EMBEDDING_DIMENSIONS: "1536" });
    const target = join(tmp, "out", "index.json");
    try {
      const first = await run(["--embed", "--env-file", emptyEnvFile, "--out", target], env);
      assert.equal(first.code, 0, first.out);
      assert.ok(sawKey, "the SDK sent the key to the local server");
      assert.equal(requests, 4); // one 429 + three batches
      assert.match(first.out, /rate limited \(429\); retrying/);
      assert.match(first.out, /embedded 139, reused 0, 4 request/);
      assert.match(first.out, /13900 tokens; estimated cost \$0\.000278/);
      assert.doesNotMatch(first.out, /FAKEKEY/);

      const raw = readFileSync(target, "utf8");
      assert.doesNotMatch(raw, /FAKEKEY|OPENAI_API_KEY/);
      const index = JSON.parse(raw);
      assert.equal(index.chunks.length, 139);
      assert.equal(index.embedding.model, "text-embedding-3-small");
      assert.equal(index.embedding.dimensions, 1536);
      assert.ok(index.chunks.every((c) => c.embedding.length === 1536 && c.contentHash && c.text && c.chunkId));
      assert.ok(index.generatedAt);

      const second = await run(["--embed", "--env-file", emptyEnvFile, "--out", target], env);
      assert.equal(second.code, 0, second.out);
      assert.equal(requests, 4, "no new requests");
      assert.match(second.out, /embedded 0, reused 139, 0 request/);

      const mismatch = await run(["--embed", "--env-file", emptyEnvFile, "--out", target], { ...env, OPENAI_EMBEDDING_DIMENSIONS: "512" });
      assert.equal(mismatch.code, 1);
      assert.match(mismatch.out, /Refusing to mix embeddings/);
      assert.equal(requests, 4);
    } finally {
      server.close();
    }
  });

  test("a failed run leaves the existing index unchanged and hides the key", async () => {
    const server = createServer((req, res) => {
      req.resume();
      req.on("end", () => {
        res.statusCode = 401;
        res.setHeader("content-type", "application/json");
        res.end(JSON.stringify({ error: { message: `Incorrect API key provided: ${FAKE_KEY}`, type: "invalid_request_error" } }));
      });
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const target = join(tmp, "keep.json");
    writeFileSync(target, "{\"keep\":true}");
    try {
      const env = cleanEnv({ OPENAI_BASE_URL: `http://127.0.0.1:${server.address().port}/v1`, OPENAI_API_KEY: FAKE_KEY });
      const { code, out } = await run(["--embed", "--rebuild", "--env-file", emptyEnvFile, "--out", target], env);
      assert.equal(code, 1);
      assert.match(out, /API key rejected \(401\)/);
      assert.doesNotMatch(out, /FAKEKEY/);
      assert.equal(readFileSync(target, "utf8"), "{\"keep\":true}");
    } finally {
      server.close();
    }
  });
});
