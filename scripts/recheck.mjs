// Explicit opt-in follow-up. Never pool this diagnostic run with the frozen sample.
import { readFileSync, writeFileSync } from "node:fs";
import OpenAI from "openai";
import { loadIndex } from "../lib/assistant/index-store.mjs";
import { createOpenAIEmbedder } from "../lib/assistant/query-embedding.mjs";
import { createOpenAIGenerator } from "../lib/assistant/generator.mjs";
import { createEmbeddingCache, withEmbeddingCache } from "../lib/assistant/embedding-cache.mjs";
import { answerQuestion, answerConfigFromEnv } from "../lib/assistant/answer.mjs";
if (!process.argv.includes("--live")) throw Error("Requires --live");
const client = new OpenAI({ timeout: 20000, maxRetries: 0 });
const index = loadIndex("lib/assistant/index.json"),
  config = answerConfigFromEnv(process.env);
if (config.model !== "gpt-6-luna") throw Error("Check pricing");
const embed = withEmbeddingCache(
  createOpenAIEmbedder(client, index),
  createEmbeddingCache({ maxEntries: 20, ttlMs: 600000 }),
  index,
);
const generate = createOpenAIGenerator(client, config);
const rows = readFileSync("evaluation/blind.txt", "utf8").trim().split(/\r?\n/);
const cases = readFileSync("evaluation/answer-eval.jsonl", "utf8")
  .trim()
  .split("\n")
  .map((l) => JSON.parse(l))
  .filter((o) => ["A003", "A017", "A046", "A049"].includes(o.id));
for (const id of [23, 25, 41, 94, 95, 99, 94]) {
  const turns = rows[id].split("|")[1].split(" > ");
  cases.push({ id, message: turns.pop(), history: turns.map((content) => ({ role: "user", content })) });
}
const results = [];
for (const { id, message, history } of cases) {
  const result = await answerQuestion({ message, history, index, config, embed, generate });
  results.push({ id, ...result });
  writeFileSync("output/playwright/checks.json", JSON.stringify(results));
  console.log(id, result.public.status);
}
