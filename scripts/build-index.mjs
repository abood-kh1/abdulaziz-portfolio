#!/usr/bin/env node
// Builds retrieval chunks from the approved knowledge package (knowledge/knowledge-base/ only).
//
//   node scripts/build-index.mjs --dry-run              print a chunk summary
//   node scripts/build-index.mjs --dry-run --out <file> also write the chunks as JSON to <file>
//
// This stage is chunking only: it reads local files, makes no network or model calls and
// generates no embeddings. Running without --dry-run is refused until the embedding step exists.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const KNOWLEDGE = join(dirname(fileURLToPath(import.meta.url)), "..", "knowledge");
const INDEX_DIR = "knowledge-base";

/** Sections longer than this are split at paragraph boundaries. ~1,600 chars is roughly 400 English tokens. */
const MAX_CHARS = 1600;
/** Paragraphs repeated from the previous piece when a long section is split. */
const OVERLAP_PARAGRAPHS = 1;
/** Pieces shorter than this are reported for review (they may be too thin to retrieve well). */
const MIN_CHARS = 120;

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const outIdx = args.indexOf("--out");
const outFile = outIdx >= 0 ? args[outIdx + 1] : null;

if (!dryRun) {
  console.error("Refusing to run: only --dry-run (chunking) is implemented. Embedding generation is a later, approved phase.");
  process.exit(2);
}
if (outIdx >= 0 && !outFile) {
  console.error("--out needs a file path");
  process.exit(2);
}

// ---------- manifest + integrity ----------
const manifest = JSON.parse(readFileSync(join(KNOWLEDGE, "manifest.json"), "utf8"));
if (manifest.index_scope !== INDEX_DIR) {
  console.error(`manifest index_scope is "${manifest.index_scope}", expected "${INDEX_DIR}"`);
  process.exit(1);
}

function readDocument(doc) {
  if (!doc.path.startsWith(`${INDEX_DIR}/`) || doc.path.includes("..")) {
    throw new Error(`${doc.id}: path outside ${INDEX_DIR}/`);
  }
  const bytes = readFileSync(join(KNOWLEDGE, ...doc.path.split("/")));
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== doc.sha256 || bytes.length !== doc.bytes) {
    throw new Error(`${doc.id}: content does not match manifest (run npm run kb:verify)`);
  }
  return bytes.toString("utf8");
}

// ---------- parsing helpers ----------
function splitFrontMatter(text) {
  if (!text.startsWith("---\n")) return { meta: {}, body: text };
  const end = text.indexOf("\n---", 4);
  const meta = {};
  for (const line of text.slice(4, end).split("\n")) {
    const m = line.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (!m) continue;
    let value = m[2].trim();
    if (value.startsWith("[")) value = JSON.parse(value);
    else value = value.replace(/^"(.*)"$/, "$1");
    meta[m[1]] = value;
  }
  return { meta, body: text.slice(text.indexOf("\n", end + 1) + 1) };
}

/** Splits a Markdown body into { heading, text } by level-2 headings; text before the first one is "preamble". */
function splitSections(body) {
  const sections = [];
  let current = { heading: null, lines: [] };
  for (const line of body.split("\n")) {
    if (line.startsWith("# ")) continue; // document title, carried in metadata
    const h2 = line.match(/^## (.+)$/);
    if (h2) {
      sections.push(current);
      current = { heading: h2[1].trim(), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  sections.push(current);
  return sections
    .map((s) => ({ heading: s.heading, text: s.lines.join("\n").trim() }))
    .filter((s) => s.text.length > 0);
}

const ARABIC = /[؀-ۿ]/g;
const LETTERS = /[A-Za-z؀-ۿ]/g;
function detectLanguage(text) {
  const letters = (text.match(LETTERS) ?? []).length || 1;
  const arabic = (text.match(ARABIC) ?? []).length;
  const ratio = arabic / letters;
  if (ratio > 0.6) return "ar";
  if (ratio < 0.25) return "en";
  return "mixed";
}

/** Rough token estimate for reporting only: ~4 chars/token in English, ~2.5 in Arabic. */
function approxTokens(text) {
  const arabic = (text.match(ARABIC) ?? []).length;
  return Math.round(arabic / 2.5 + (text.length - arabic) / 4);
}

/** Splits long text at paragraph (line) boundaries, repeating OVERLAP_PARAGRAPHS between pieces. */
function splitLong(text) {
  if (text.length <= MAX_CHARS) return [text];
  const paragraphs = text.split(/\n+/).filter((p) => p.trim());
  const pieces = [];
  let buf = [];
  for (const p of paragraphs) {
    if (buf.length && [...buf, p].join("\n").length > MAX_CHARS) {
      pieces.push(buf.join("\n"));
      buf = buf.slice(-OVERLAP_PARAGRAPHS);
    }
    buf.push(p);
  }
  if (buf.length) pieces.push(buf.join("\n"));
  return pieces;
}

// ---------- chunking ----------
const chunks = [];
const notes = [];

for (const doc of manifest.documents) {
  const { meta, body } = splitFrontMatter(readDocument(doc));
  const h1 = (body.match(/^# (.+)$/m) ?? [])[1]?.trim() ?? doc.title;
  const base = {
    docId: doc.id,
    title: doc.title,
    category: doc.category,
    visibility: doc.visibility,
    authority: doc.source_authority,
    status: doc.status,
    reviewedAsOf: meta.reviewed_as_of ?? manifest.reviewed_as_of,
    sourcePath: `knowledge/${doc.path}`,
    docSha256: doc.sha256,
    knowledgeVersion: manifest.knowledge_version,
  };

  if (doc.category === "faq") {
    // One chunk per question, keeping the English Q/A, the Arabic Q/A and the canonical source IDs together.
    for (const s of splitSections(body)) {
      const q = s.heading?.match(/^(Q\d{2}):\s*(.+)$/);
      if (!q) {
        if (s.heading !== null) notes.push(`${doc.id}: skipped non-question section "${s.heading}"`);
        continue;
      }
      const sources = (s.text.match(/^Canonical source IDs: ([\d,\s]+)\./m) ?? [])[1];
      const text = `${h1} > ${q[1]}\n\nQ: ${q[2]}\n${s.text}`;
      chunks.push({
        chunkId: `${doc.id}#${q[1].toLowerCase()}`,
        ...base,
        sectionPath: [h1, `${q[1]}: ${q[2]}`],
        lang: "bilingual",
        faqId: q[1],
        canonicalSourceIds: sources ? sources.split(",").map((x) => x.trim()) : [],
        text,
      });
      if (!sources) notes.push(`${doc.id}#${q[1]}: no canonical source IDs line`);
    }
    continue;
  }

  splitSections(body).forEach((s, i) => {
    const heading = s.heading ?? "Overview";
    const pieces = splitLong(s.text);
    const slug = heading
      .toLowerCase()
      .replace(/[^a-z0-9؀-ۿ]+/g, "-")
      .replace(/^-|-$/g, "");
    pieces.forEach((piece, p) => {
      const text = `${h1} > ${heading}\n\n${piece}`;
      chunks.push({
        chunkId: `${doc.id}#${String(i + 1).padStart(2, "0")}-${slug}${pieces.length > 1 ? `-p${p + 1}` : ""}`,
        ...base,
        sectionPath: [h1, heading],
        // An Arabic heading (e.g. "الملخص العربي") marks an Arabic section even when it quotes English tech terms.
        lang: /[؀-ۿ]/.test(heading) ? "ar" : detectLanguage(piece),
        ...(pieces.length > 1 ? { part: p + 1, parts: pieces.length } : {}),
        text,
      });
    });
    if (pieces.length > 1) notes.push(`${doc.id} > ${heading}: ${s.text.length} chars split into ${pieces.length} parts`);
  });
}

for (const c of chunks) {
  c.charCount = c.text.length;
  c.approxTokens = approxTokens(c.text);
}

// ---------- report ----------
const ids = new Set(chunks.map((c) => c.chunkId));
if (ids.size !== chunks.length) notes.push(`DUPLICATE chunk IDs: ${chunks.length - ids.size}`);

const count = (key) =>
  Object.entries(chunks.reduce((acc, c) => ((acc[c[key]] = (acc[c[key]] ?? 0) + 1), acc), {}))
    .map(([k, v]) => `${k} ${v}`)
    .join(", ");
const sorted = [...chunks].sort((a, b) => b.charCount - a.charCount);
const median = sorted[Math.floor(sorted.length / 2)];
const short = chunks.filter((c) => c.charCount - c.sectionPath.join(" > ").length < MIN_CHARS);
const mixed = chunks.filter((c) => c.lang === "mixed");
const totalTokens = chunks.reduce((n, c) => n + c.approxTokens, 0);

console.log(`DRY RUN: chunking only (no network, no embeddings). Knowledge ${manifest.knowledge_version}, reviewed ${manifest.reviewed_as_of}.`);
console.log(`Chunks: ${chunks.length} from ${manifest.documents.length} documents (~${totalTokens} tokens total, estimate)`);
console.log(`  by authority: ${count("authority")}`);
console.log(`  by language:  ${count("lang")}`);
console.log(`  by category:  ${count("category")}`);
console.log(`Metadata fields: ${Object.keys(chunks[0]).filter((k) => k !== "text").join(", ")} (+ text; FAQ adds faqId, canonicalSourceIds; split sections add part, parts)`);
console.log(`Largest:  ${sorted[0].chunkId}  ${sorted[0].charCount} chars, ~${sorted[0].approxTokens} tokens`);
for (const c of sorted.slice(1, 5)) console.log(`          ${c.chunkId}  ${c.charCount} chars, ~${c.approxTokens} tokens`);
console.log(`Median:   ${median.charCount} chars;  smallest: ${sorted.at(-1).chunkId} ${sorted.at(-1).charCount} chars`);
console.log(`Review:`);
if (notes.length === 0 && short.length === 0 && mixed.length === 0) console.log("  nothing flagged");
for (const n of notes) console.log(`  - ${n}`);
for (const c of mixed) console.log(`  - mixed-language chunk: ${c.chunkId}`);
for (const c of short) console.log(`  - short chunk (<${MIN_CHARS} chars of content): ${c.chunkId} (${c.charCount} chars)`);

if (outFile) {
  const target = resolve(outFile);
  if (existsSync(target) && !args.includes("--force")) {
    console.error(`${target} exists; pass --force to overwrite`);
    process.exit(1);
  }
  writeFileSync(target, JSON.stringify({ knowledgeVersion: manifest.knowledge_version, maxChars: MAX_CHARS, chunks }, null, 2));
  console.log(`Wrote ${chunks.length} chunks to ${target}`);
}
