// Compound questions: one message that asks several things ("tell me about Abdulaziz and tell me about his AI work",
// "what is his experience and how can I contact him?"). Each part is retrieved on its own so every part has evidence,
// and the model is told to answer every part. Splitting is deterministic and conservative: only a clear second question
// or request starts a new part; "his education and his skills" stays one question.

import { normalizeForMatch } from "./text.mjs";

const MAX_PARTS = 3;

// A new part starts at "و/and" followed by a question word or a request verb, or after a question mark.
const AR_STARTERS = [
  "احكيلي", "احكي لي", "حدثني", "خبرني", "قلي", "قللي", "قولي", "اعطيني", "عطيني", "بدي", "ابغى", "اريد", "ممكن", "فرجيني", "ورجيني", "اشرحلي", "عرفني",
  "شو", "ايش", "اش", "وش", "كيف", "كيفاش", "وين", "فين", "اين", "متى", "امتى", "ايمتى", "ليش", "ليه", "لماذا", "كم", "قديش", "مين", "من هو", "هل", "ما هي", "ما هو", "ماذا", "اي", "أي",
];
const EN_STARTERS = [
  "what", "which", "who", "whom", "where", "when", "why", "how", "is", "are", "does", "did", "do", "can", "could", "has", "have", "was", "were", "will", "would",
  "tell me", "show me", "give me", "explain", "describe", "list", "i want", "i'd like", "i would like", "please",
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const AR_SPLIT = new RegExp(`\\s+و(?:كمان\\s+|ايضا\\s+|أيضا\\s+|ايضاً\\s+)?(?=(?:${AR_STARTERS.map(esc).join("|")})(?:\\s|$))`, "g");
const EN_SPLIT = new RegExp(`\\s*(?:,\\s*)?\\b(?:and|also|plus)\\s+(?:also\\s+)?(?=(?:${EN_STARTERS.map(esc).join("|")})\\b)`, "gi");

const words = (s) => (s.match(/[\p{L}\p{N}#+.]+/gu) ?? []).length;

/**
 * The separate questions in a message, in order, or a single-item array when it asks one thing.
 * Parts keep the visitor's wording; a part too short to stand alone ("and?") is merged back.
 */
export function splitQuestion(text) {
  const t = String(text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return [];
  let parts = t
    .split(/(?<=[?؟])\s+/)
    .flatMap((p) => p.split(AR_SPLIT))
    .flatMap((p) => p.split(EN_SPLIT))
    .map((p) => p.replace(/^[\s,،.;:]+|[\s,،;:]+$/g, "").replace(/^و(?=(?:شو|كيف|وين|متى|ليش|كم|قديش|مين|هل|ايش|احكيلي|بدي)(?:\s|$))/, "").trim())
    .filter(Boolean);
  // Too short to be a question on its own: keep it with the part before.
  const merged = [];
  for (const p of parts) {
    if (merged.length && words(p) < 2) merged[merged.length - 1] += ` ${p}`;
    else merged.push(p);
  }
  parts = merged;
  if (parts.length <= 1) return [t];
  // Identical parts ("what is wesal? what is wesal?") count once.
  const seen = new Set();
  parts = parts.filter((p) => {
    const k = normalizeForMatch(p);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return parts.length > MAX_PARTS ? [...parts.slice(0, MAX_PARTS - 1), parts.slice(MAX_PARTS - 1).join(" ")] : parts;
}

/**
 * Merges the evidence retrieved for each part (and for the whole message) so that every part keeps its best blocks:
 * round-robin over the lists, without duplicates, up to `max` blocks.
 */
export function mergeEvidence(lists, max) {
  const out = [];
  const seen = new Set();
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest && out.length < max; i++) {
    for (const list of lists) {
      const e = list[i];
      if (!e || seen.has(e.chunkId)) continue;
      seen.add(e.chunkId);
      out.push(e);
      if (out.length >= max) break;
    }
  }
  return out;
}
