// Chunking of the approved knowledge package (knowledge/knowledge-base/ only).
// Moved unchanged from scripts/build-index.mjs so the embedding step and tests can reuse it.
// Local file reads only: no network or model calls.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const DEFAULT_KNOWLEDGE_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "knowledge");
export const INDEX_DIR = "knowledge-base";

/** Sections longer than this are split at paragraph boundaries. ~1,600 chars is roughly 400 English tokens. */
export const MAX_CHARS = 1600;
/** Paragraphs repeated from the previous piece when a long section is split. */
export const OVERLAP_PARAGRAPHS = 1;
/** Pieces shorter than this are reported for review (they may be too thin to retrieve well). */
export const MIN_CHARS = 120;

export function loadManifest(knowledgeDir = DEFAULT_KNOWLEDGE_DIR) {
  const manifest = JSON.parse(readFileSync(join(knowledgeDir, "manifest.json"), "utf8"));
  if (manifest.index_scope !== INDEX_DIR) {
    throw new Error(`manifest index_scope is "${manifest.index_scope}", expected "${INDEX_DIR}"`);
  }
  return manifest;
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

/**
 * Reads every manifest document (verifying its SHA-256 and size) and returns the retrieval chunks.
 * Throws if any document is outside knowledge-base/ or does not match the manifest.
 */
export function buildChunks(knowledgeDir = DEFAULT_KNOWLEDGE_DIR) {
  const manifest = loadManifest(knowledgeDir);

  function readDocument(doc) {
    if (!doc.path.startsWith(`${INDEX_DIR}/`) || doc.path.includes("..")) {
      throw new Error(`${doc.id}: path outside ${INDEX_DIR}/`);
    }
    const bytes = readFileSync(join(knowledgeDir, ...doc.path.split("/")));
    const sha = createHash("sha256").update(bytes).digest("hex");
    if (sha !== doc.sha256 || bytes.length !== doc.bytes) {
      throw new Error(`${doc.id}: content does not match manifest (run npm run kb:verify)`);
    }
    return bytes.toString("utf8");
  }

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

  return { manifest, chunks, notes };
}
