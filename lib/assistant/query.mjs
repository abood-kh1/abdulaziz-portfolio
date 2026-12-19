// Query preparation: validation, normalisation, language detection and follow-up context.
// No API calls; the text produced here is what gets embedded.

import { RetrievalError } from "./ranking.mjs";

export const MAX_QUERY_CHARS = 1000;
/** How much of the previous user turn is added to a follow-up question. */
export const MAX_CONTEXT_CHARS = 500;

const ARABIC_LETTER = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
const ANY_LETTER = /[A-Za-z؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;

/** NFC, removes control and invisible formatting characters, collapses whitespace. */
export function normalizeText(text) {
  return String(text)
    .normalize("NFC")
    // biome-ignore lint/suspicious/noControlCharactersInRegex: strip control characters from input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩﻿]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * "ar", "en", "mixed" or "unknown"; for reporting only, never used to filter results.
 * Counts words, not letters, so an Arabic sentence that names English products ("ما هو SiteAware؟") is "ar".
 */
export function detectQueryLanguage(text) {
  const words = text.split(/\s+/).filter((w) => ANY_LETTER.test(w));
  if (!words.length) return "unknown";
  const ratio = words.filter((w) => ARABIC_LETTER.test(w)).length / words.length;
  if (ratio >= 0.6) return "ar";
  if (ratio <= 0.2) return "en";
  return "mixed";
}

/**
 * Validates a query and builds the text to embed.
 * `previous` is an optional array of earlier turns ({ role, content }); only the latest user turn is used,
 * prepended so a follow-up such as "what database did it use?" carries its subject. No LLM call is made.
 */
export function prepareQuery(query, previous = []) {
  if (typeof query !== "string") throw new RetrievalError("invalid_query", "query must be a string");
  const text = normalizeText(query);
  if (!text) throw new RetrievalError("empty_query", "query is empty");
  if (text.length > MAX_QUERY_CHARS) throw new RetrievalError("query_too_long", `query is longer than ${MAX_QUERY_CHARS} characters`);
  if (!/[\p{L}\p{N}]/u.test(text)) throw new RetrievalError("empty_query", "query has no letters or digits");

  if (!Array.isArray(previous)) throw new RetrievalError("invalid_query", "previous turns must be an array");
  const lastUser = [...previous].reverse().find((t) => t && t.role === "user" && typeof t.content === "string" && normalizeText(t.content));
  const context = lastUser ? normalizeText(lastUser.content).slice(0, MAX_CONTEXT_CHARS) : "";

  return {
    query: text,
    context,
    embeddingText: context ? `${context}\n${text}` : text,
    language: detectQueryLanguage(text),
  };
}
