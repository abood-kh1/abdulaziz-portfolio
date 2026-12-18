#!/usr/bin/env node
// Static checks for the development evaluation set (evaluation/dev.jsonl).
// Local only: no network or model calls. The holdout file is read solely to prove separation;
// its contents are never printed, scored or used for tuning.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DEV = join(ROOT, "evaluation", "dev.jsonl");
const HOLDOUT = join(ROOT, "knowledge", "evaluation", "holdout.jsonl");
const MANIFEST = join(ROOT, "knowledge", "manifest.json");

const LANGUAGES = new Set(["ar", "en", "both"]);
const MODES = new Set(["answer", "unknown", "out_of_scope"]);
const FIELDS = ["id", "language", "expected_mode", "query", "required", "forbidden", "expected_canonical_source_ids"];

const failures = [];
const warnings = [];
const fail = (m) => failures.push(m);

const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
const canonical = new Map(
  manifest.documents
    .filter((d) => d.source_authority === "canonical")
    .map((d) => [d.id.slice(0, 2), readFileSync(join(ROOT, "knowledge", ...d.path.split("/")), "utf8").toLowerCase()]),
);

const parse = (file) =>
  readFileSync(file, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((line, i) => {
      try {
        return JSON.parse(line);
      } catch {
        fail(`${file.endsWith("dev.jsonl") ? "dev" : "holdout"} line ${i + 1} is not valid JSON`);
        return null;
      }
    })
    .filter(Boolean);

const dev = parse(DEV);
const holdout = parse(HOLDOUT);

const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
const tokens = (s) => new Set(norm(s).split(" ").filter((t) => t.length > 2));
const jaccard = (a, b) => {
  const inter = [...a].filter((t) => b.has(t)).length;
  return inter / (a.size + b.size - inter || 1);
};

const ids = new Set();
const holdoutIds = new Set(holdout.map((h) => h.id));
const holdoutQueries = holdout.map((h) => ({ id: h.id, norm: norm(h.query), tokens: tokens(h.query) }));
let maxSimilarity = 0;

for (const c of dev) {
  const where = c.id ?? "(no id)";
  for (const f of FIELDS) if (!(f in c)) fail(`${where}: missing field "${f}"`);
  if (!/^D\d{2}$/.test(c.id ?? "")) fail(`${where}: id must look like D01`);
  if (ids.has(c.id)) fail(`${where}: duplicate id`);
  ids.add(c.id);
  if (holdoutIds.has(c.id)) fail(`${where}: id collides with a holdout id`);
  if (!LANGUAGES.has(c.language)) fail(`${where}: language "${c.language}" not allowed`);
  if (!MODES.has(c.expected_mode)) fail(`${where}: expected_mode "${c.expected_mode}" not allowed`);
  if (typeof c.query !== "string" || !c.query.trim()) fail(`${where}: empty query`);
  if (!Array.isArray(c.required) || c.required.length === 0) fail(`${where}: required must be a non-empty array`);
  if (!Array.isArray(c.forbidden)) fail(`${where}: forbidden must be an array`);
  if (c.context !== undefined && !Array.isArray(c.context)) fail(`${where}: context must be an array of turns`);

  const sources = c.expected_canonical_source_ids ?? [];
  for (const s of sources) if (!canonical.has(s)) fail(`${where}: source "${s}" is not a canonical document id`);
  if (c.expected_mode === "answer" && sources.length === 0) fail(`${where}: answer case needs at least one source`);
  if (c.expected_mode === "out_of_scope" && sources.length > 0) fail(`${where}: out_of_scope case should have no sources`);

  // Every factual required string (not a "behavior:" check) must appear verbatim in one of the expected documents.
  if (c.expected_mode === "answer") {
    for (const fact of c.required.filter((r) => !r.startsWith("behavior:"))) {
      const found = sources.some((s) => canonical.get(s)?.includes(fact.toLowerCase()));
      if (!found) fail(`${where}: required fact "${fact}" not found in sources ${sources.join(",")}`);
    }
  }

  // Separation from holdout: no identical query, flag close paraphrases.
  const n = norm(c.query ?? "");
  const t = tokens(c.query ?? "");
  for (const h of holdoutQueries) {
    if (h.norm === n) fail(`${where}: query is identical to a holdout query`);
    const sim = jaccard(t, h.tokens);
    maxSimilarity = Math.max(maxSimilarity, sim);
    if (sim >= 0.5) warnings.push(`${where}: query overlaps a holdout query (token Jaccard ${sim.toFixed(2)})`);
  }
}

const by = (key) =>
  Object.entries(dev.reduce((a, c) => ((a[c[key]] = (a[c[key]] ?? 0) + 1), a), {}))
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");

if (failures.length) {
  console.error(`FAIL: ${failures.length} problem(s) in evaluation/dev.jsonl`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(`PASS: ${dev.length} dev cases; unique ids; languages: ${by("language")}; modes: ${by("expected_mode")}.`);
console.log(`  Sources are canonical ids; answer-case facts found verbatim in their sources.`);
console.log(`  Separate from holdout: no shared ids or identical queries; highest token overlap ${maxSimilarity.toFixed(2)}.`);
for (const w of warnings) console.log(`  warning: ${w}`);
