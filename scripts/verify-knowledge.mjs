#!/usr/bin/env node
// Verifies the approved portfolio knowledge package in knowledge/ against its manifest.
// Static checks only: reads local files, makes no network or model calls, changes nothing.
// Exits non-zero if any check fails.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, posix, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "knowledge");
const INDEX_DIR = "knowledge-base";
const EXPECTED_FAQ_QUESTIONS = 60;
const EXPECTED_HOLDOUT_CASES = 32;

const failures = [];
const fail = (msg) => failures.push(msg);
// Paths are compared in POSIX form so the check behaves the same on Windows and Linux.
const toPosix = (p) => p.split(sep).join(posix.sep);

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

if (!existsSync(ROOT)) {
  console.error(`FAIL: knowledge directory not found at ${ROOT}`);
  process.exit(1);
}

// 1. Manifest
let manifest;
try {
  manifest = JSON.parse(readFileSync(join(ROOT, "manifest.json"), "utf8"));
} catch (err) {
  console.error(`FAIL: cannot read knowledge/manifest.json (${err.message})`);
  process.exit(1);
}
const docs = Array.isArray(manifest.documents) ? manifest.documents : [];
if (docs.length === 0) fail("manifest lists no documents");
if (manifest.index_scope !== INDEX_DIR) fail(`manifest index_scope is "${manifest.index_scope}", expected "${INDEX_DIR}"`);

const ids = new Set();
for (const doc of docs) {
  if (ids.has(doc.id)) fail(`duplicate document id ${doc.id}`);
  ids.add(doc.id);
}

// 2. Every manifest entry: inside the index scope, present, hash and size match, front matter
const texts = new Map();
for (const doc of docs) {
  const path = String(doc.path ?? "");
  if (!path.startsWith(`${INDEX_DIR}/`) || path.includes("..")) {
    fail(`${doc.id}: path "${path}" is outside ${INDEX_DIR}/`);
    continue;
  }
  const full = join(ROOT, ...path.split("/"));
  if (!existsSync(full)) {
    fail(`${doc.id}: missing file ${path}`);
    continue;
  }
  const bytes = readFileSync(full);
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== doc.sha256) fail(`${doc.id}: sha256 mismatch (got ${sha})`);
  if (bytes.length !== doc.bytes) fail(`${doc.id}: size ${bytes.length} bytes, manifest says ${doc.bytes}`);

  const text = bytes.toString("utf8");
  texts.set(doc.id, text);
  const frontMatter = text.startsWith("---\n") ? text.slice(4, text.indexOf("\n---", 4)) : null;
  if (frontMatter === null) fail(`${doc.id}: no YAML front matter`);
  else if (!/^visibility:\s*"public-professional"\s*$/m.test(frontMatter)) {
    fail(`${doc.id}: front matter visibility is not "public-professional"`);
  }
  if (doc.visibility !== "public-professional") fail(`${doc.id}: manifest visibility is "${doc.visibility}"`);
}

// 3. No unlisted files inside the indexable directory
const listed = new Set(docs.map((d) => d.path));
for (const full of listFiles(join(ROOT, INDEX_DIR))) {
  const rel = toPosix(relative(ROOT, full));
  if (!listed.has(rel)) fail(`unlisted file in ${INDEX_DIR}/: ${rel}`);
}

// 4. FAQ: question and Arabic answer counts
const faqDoc = docs.find((d) => d.category === "faq");
const faq = faqDoc ? texts.get(faqDoc.id) : undefined;
if (!faq) {
  fail("FAQ document not found in manifest or not readable");
} else {
  const questions = (faq.match(/^## Q\d{2}:/gm) ?? []).length;
  const arabic = faq.split("**العربية — ").length - 1;
  if (questions !== EXPECTED_FAQ_QUESTIONS) fail(`FAQ has ${questions} questions, expected ${EXPECTED_FAQ_QUESTIONS}`);
  if (arabic !== EXPECTED_FAQ_QUESTIONS) fail(`FAQ has ${arabic} Arabic answers, expected ${EXPECTED_FAQ_QUESTIONS}`);
}

// 5. Holdout: case count and unique ids (read only to count; never indexed)
const holdoutPath = join(ROOT, "evaluation", "holdout.jsonl");
if (!existsSync(holdoutPath)) {
  fail("evaluation/holdout.jsonl is missing");
} else {
  const lines = readFileSync(holdoutPath, "utf8").split("\n").filter((l) => l.trim());
  const caseIds = new Set();
  lines.forEach((line, i) => {
    try {
      caseIds.add(JSON.parse(line).id);
    } catch {
      fail(`holdout line ${i + 1} is not valid JSON`);
    }
  });
  if (lines.length !== EXPECTED_HOLDOUT_CASES) fail(`holdout has ${lines.length} cases, expected ${EXPECTED_HOLDOUT_CASES}`);
  if (caseIds.size !== lines.length) fail(`holdout has ${lines.length - caseIds.size} duplicate ids`);
}

if (failures.length > 0) {
  console.error(`FAIL: ${failures.length} problem(s) in the knowledge package`);
  for (const f of failures) console.error(`  - ${f}`);
  process.exit(1);
}
console.log(
  `PASS: ${docs.length} documents match manifest hashes and sizes; no unlisted files in ${INDEX_DIR}/; ` +
    `all public-professional; FAQ ${EXPECTED_FAQ_QUESTIONS} questions / ${EXPECTED_FAQ_QUESTIONS} Arabic answers; ` +
    `${EXPECTED_HOLDOUT_CASES} unique holdout cases (knowledge ${manifest.knowledge_version}, reviewed ${manifest.reviewed_as_of}).`,
);
