import fs from "node:fs";
import { createHash } from "node:crypto";
import OpenAI from "openai";
import { loadIndex } from "../lib/assistant/index-store.mjs";
import { createOpenAIEmbedder } from "../lib/assistant/query-embedding.mjs";
import { createOpenAIGenerator } from "../lib/assistant/generator.mjs";
import { answerQuestion, answerConfigFromEnv } from "../lib/assistant/answer.mjs";
const data = fs.readFileSync("evaluation/blind.txt", "utf8").replaceAll("\r", "");
if (
  createHash("sha256").update(data).digest("hex") !==
  fs.readFileSync("evaluation/blind.sha256", "utf8").trim()
)
  throw Error("freeze mismatch");
const rows = data.trim().split("\n").slice(1);
const old = fs
  .readdirSync("evaluation")
  .filter((f) => f.endsWith(".jsonl"))
  .flatMap((f) =>
    fs
      .readFileSync("evaluation/" + f, "utf8")
      .trim()
      .split("\n")
      .map((l) => JSON.parse(l)),
  )
  .map((o) => o.query ?? o.message);
const questions = rows.map((l) => l.split("|")[1]);
console.log(
  rows.length,
  new Set(questions).size,
  questions.filter((q) => old.includes(q)),
);
if (!process.argv.includes("--live")) process.exit();
if (rows.length > 115 || process.env.OPENAI_CHAT_MODEL !== "gpt-6-luna") throw Error("budget");
const client = new OpenAI({ timeout: 20000, maxRetries: 0 });
const index = loadIndex("lib/assistant/index.json"),
  config = answerConfigFromEnv(process.env);
const embed = createOpenAIEmbedder(client, index),
  generate = createOpenAIGenerator(client, config);
const path = "evaluation/results/blind-" + Date.now() + ".jsonl";
console.log(path);
const done = new Set(
  process.argv.includes("--resume")
    ? fs
        .readFileSync(process.argv.at(-1), "utf8")
        .trim()
        .split("\n")
        .map((l) => JSON.parse(l).id)
    : [],
);
let next = 0,
  cost = 0,
  errors = 0;
async function worker() {
  while (next < rows.length && cost < 0.5 && errors < 6) {
    const i = next++,
      turns = questions[i].split(" > "),
      message = turns.pop();
    if (done.has(i + 1)) continue;
    const r = await answerQuestion({
      message,
      history: turns.map((content) => ({ role: "user", content })),
      index,
      config,
      embed,
      generate,
    });
    cost += r.internal.usage.costUsd ?? 0.01;
    if (r.public.status === "SERVICE_UNAVAILABLE") errors++;
    fs.appendFileSync(path, JSON.stringify({ id: i + 1, ...r }) + "\n");
  }
}
await Promise.all(Array.from({ length: 3 }, worker));
console.log({ next, cost, errors });
