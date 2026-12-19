// Deterministic validation of a generated answer against the evidence it was given. This is the server's own check; it
// does not trust the model's self-reported status. It verifies:
//   - structure (enums, lengths, citations that exist);
//   - numbers, technology names and links in the answer occur in the evidence (or the visitor's own question);
//   - each claim's technology names occur in the evidence it cites;
//   - no internal identifiers, paths, secrets or prompt text leak;
//   - the answer is in the expected language.
// Unapproved links and contact details are removed (contact links are added by the server, never by the model).

import { normalizeForMatch } from "./text.mjs";
import { isContactHref } from "./contact.mjs";

export const ANSWER_STATUSES = ["ANSWERED", "PARTIALLY_ANSWERED", "INSUFFICIENT_EVIDENCE", "OUT_OF_SCOPE", "CLARIFICATION_REQUIRED"];

/** JSON schema for the model's structured output (strict mode: every property required, no extras). */
export const GENERATION_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["status", "answer", "claims", "unavailable", "include_contact"],
  properties: {
    status: { type: "string", enum: ANSWER_STATUSES },
    answer: { type: "string", description: "The reply to the visitor, in the required language. Markdown allowed (bold, short lists). No evidence labels, no contact details." },
    claims: {
      type: "array",
      description: "Every factual statement about Abdulaziz made in the answer, each with the evidence labels that state it.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["text", "evidence"],
        properties: { text: { type: "string" }, evidence: { type: "array", items: { type: "string" } } },
      },
    },
    unavailable: { type: "array", items: { type: "string" }, description: "Requested details that the evidence does not state." },
    include_contact: { type: "boolean", description: "True when the visitor should be pointed to Abdulaziz's contact channels." },
  },
};

/**
 * Technology and vendor names the verifier watches for. Any of these (or any CamelCase / ALL-CAPS / digit-bearing
 * token) in an answer must occur in the evidence or the visitor's question. The list is deliberately broad: it names
 * things the model might invent (providers, models, databases, clouds), not the corpus.
 */
export const WATCHED_TECH = new Set(
  `openai gpt chatgpt claude anthropic gemini google llama meta mistral cohere deepseek qwen grok copilot codex
  azure aws gcp firebase supabase heroku vercel render neon netlify docker kubernetes k8s terraform
  postgresql postgres mysql mariadb sqlite mongodb redis cassandra dynamodb elasticsearch opensearch pinecone weaviate qdrant milvus chromadb chroma pgvector faiss
  langchain llamaindex haystack semantic-kernel autogen crewai
  react next.js nextjs angular vue svelte flutter swift kotlin java javascript typescript python fastapi django flask spring laravel php ruby rails go golang rust c# csharp dotnet .net asp.net blazor signalr
  tensorflow pytorch keras scikit-learn huggingface transformers bert
  stripe paypal twilio kafka rabbitmq graphql grpc websocket websockets jwt oauth rbac
  android ios expo revit autocad bim ocr`.split(/\s+/).filter(Boolean),
);
// Generic words written in capitals ("demo URL") are not names the model could invent.
const ALWAYS_ALLOWED = new Set(["ai", "api", "apis", "abdulaziz", "khazendar", "mabrouk", "it", "ui", "ux", "faq", "ok", "en", "ar", "url", "urls"]);
const NUMBER_WORDS = { 1: ["one", "واحد", "سنه"], 2: ["two", "سنتين", "سنتان", "اثنين", "اثنان"], 3: ["three", "ثلاث", "ثلاثه"], 4: ["four", "اربع", "اربعه"], 5: ["five", "خمس", "خمسه"], 6: ["six", "ست", "سته"], 7: ["seven", "سبع"], 8: ["eight", "ثمان"], 9: ["nine", "تسع"], 10: ["ten", "عشر"] };

const URL_RE = /\bhttps?:\/\/[^\s)\]}>"'،]+/gi;
const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE_RE = /(?:\+|00)?\d[\d\s-]{7,}\d/g;
const LEAKS = [
  { re: /\b\d{2}-[a-z0-9-]+#\d{2}[^\s,.;)]*/gi, code: "CHUNK_ID" },
  { re: /\[?\(?\bE\d{1,2}\b\)?\]?/g, code: "EVIDENCE_LABEL" },
  { re: /knowledge\/[\w/.-]+|\.md\b/gi, code: "FILE_PATH" },
];
const SECRET_LEAKS = /sk-[A-Za-z0-9_-]{8,}|OPENAI_[A-Z_]+|<\/?(?:evidence|system|instructions)>|BEGIN (?:SYSTEM|PROMPT)/;

/** Structural validation of the parsed model output. Returns a list of problems (empty = valid). */
export function validateShape(out, evidenceLabels) {
  const p = [];
  if (!out || typeof out !== "object") return ["NOT_AN_OBJECT"];
  if (!ANSWER_STATUSES.includes(out.status)) p.push("BAD_STATUS");
  if (typeof out.answer !== "string" || !out.answer.trim()) p.push("EMPTY_ANSWER");
  else if (out.answer.length > 3000) p.push("ANSWER_TOO_LONG");
  if (!Array.isArray(out.claims)) p.push("BAD_CLAIMS");
  if (!Array.isArray(out.unavailable)) p.push("BAD_UNAVAILABLE");
  if (typeof out.include_contact !== "boolean") p.push("BAD_INCLUDE_CONTACT");
  if (Array.isArray(out.claims)) {
    if ((out.status === "ANSWERED" || out.status === "PARTIALLY_ANSWERED") && out.claims.length === 0) p.push("NO_CLAIMS");
    for (const c of out.claims) {
      if (typeof c?.text !== "string" || !Array.isArray(c?.evidence)) p.push("BAD_CLAIM");
      else if (!c.evidence.length || c.evidence.some((e) => !evidenceLabels.has(e))) p.push("UNKNOWN_CITATION");
    }
  }
  return [...new Set(p)];
}

const watchedTerms = (text) => {
  const out = new Set();
  for (const raw of String(text).match(/[A-Za-z][A-Za-z0-9.+#-]*[A-Za-z0-9+#]|[A-Za-z]{2,}/g) ?? []) {
    const t = raw.toLowerCase().replace(/\.$/, "");
    if (ALWAYS_ALLOWED.has(t)) continue;
    const technical = WATCHED_TECH.has(t) || /[a-z][A-Z]|[A-Z]{2,}|\d/.test(raw.slice(1)) || /^[A-Z]{2,}/.test(raw);
    if (technical) out.add(t);
  }
  return out;
};
const numbersIn = (text) => (normalizeForMatch(text).match(/\d+(?:[.,]\d+)*%?/g) ?? []).map((n) => n.replace(/,/g, ""));

function numberSupported(n, haystack) {
  if (haystack.includes(n)) return true;
  const bare = n.replace(/%$/, "");
  if (haystack.includes(bare)) return true;
  return (NUMBER_WORDS[bare] ?? []).some((w) => haystack.includes(w));
}

/** True when the text names the term, allowing an English plural ("LLMs" for "LLM", "APIs" for "API"). */
function mentions(text, term) {
  const t = normalizeForMatch(term);
  return text.includes(t) || (/[a-z]{2,}s$/.test(t) && text.includes(t.slice(0, -1)));
}

/**
 * Checks answer text against evidence. `evidence` is a Map label → text; `question` is the visitor's message (terms the
 * visitor used may be repeated back). Returns { violations, unsupportedTerms, unsupportedNumbers }.
 */
export function checkGrounding(out, evidence, { question = "", approvedUrls = new Set() } = {}) {
  const allEvidence = normalizeForMatch([...evidence.values()].join("\n"));
  const q = normalizeForMatch(question);
  const hay = `${allEvidence}\n${q}`;
  const violations = [];
  const answer = String(out.answer ?? "");

  const unsupportedNumbers = numbersIn(answer.replace(URL_RE, " ")).filter((n) => !numberSupported(n, hay));
  if (unsupportedNumbers.length) violations.push("UNSUPPORTED_NUMBER");

  const unsupportedTerms = [...watchedTerms(answer.replace(URL_RE, " ").replace(EMAIL_RE, " "))].filter((t) => !mentions(hay, t));
  if (unsupportedTerms.length) violations.push("UNSUPPORTED_TERM");

  // Claim level: a claim's technical terms must occur in the evidence it cites.
  const claimIssues = [];
  for (const c of Array.isArray(out.claims) ? out.claims : []) {
    const cited = normalizeForMatch((c.evidence ?? []).map((l) => evidence.get(l) ?? "").join("\n"));
    const missing = [...watchedTerms(c.text)].filter((t) => !mentions(cited, t) && !mentions(q, t));
    const nums = numbersIn(c.text).filter((n) => !numberSupported(n, cited));
    if (missing.length || nums.length) claimIssues.push({ claim: c.text.slice(0, 160), missing: [...missing, ...nums] });
  }
  if (claimIssues.length) violations.push("CLAIM_NOT_IN_CITED_EVIDENCE");

  for (const url of answer.match(URL_RE) ?? []) {
    const u = url.replace(/[.,;:!?]+$/, "");
    if (!approvedUrls.has(u) && !isContactHref(u)) violations.push("UNAPPROVED_URL");
  }
  if (SECRET_LEAKS.test(answer)) violations.push("SECRET_OR_PROMPT_LEAK");
  return { violations: [...new Set(violations)], unsupportedTerms, unsupportedNumbers, claimIssues };
}

/**
 * Removes what must never reach a visitor: evidence labels, chunk IDs, file paths, unapproved links and any contact
 * details written by the model (the server adds approved contact links itself). Approved URLs become Markdown links.
 */
export function sanitizeAnswer(text, approvedUrls) {
  const removed = [];
  let s = String(text);
  for (const { re, code } of LEAKS) {
    s = s.replace(re, (m) => {
      removed.push(code);
      return "";
    });
  }
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)/g, (m, label, href) => (approvedUrls.has(href) && !isContactHref(href) ? `${label} (${href})` : (removed.push("MODEL_LINK"), label)));
  s = s.replace(EMAIL_RE, () => (removed.push("MODEL_CONTACT"), ""));
  s = s.replace(URL_RE, (u) => {
    const url = u.replace(/[.,;:!?]+$/, "");
    const tail = u.slice(url.length);
    if (approvedUrls.has(url) && !isContactHref(url)) return `[${url.replace(/^https?:\/\//, "").replace(/\/$/, "")}](${url})${tail}`;
    removed.push(isContactHref(url) ? "MODEL_CONTACT" : "UNAPPROVED_URL");
    return tail;
  });
  s = s.replace(PHONE_RE, (m) => (/\d{4}[-–]\d{4}/.test(m) || m.replace(/\D/g, "").length < 9 ? m : (removed.push("MODEL_CONTACT"), "")));
  s = s.replace(/\(\s*\)|\[\s*\]/g, "").replace(/[ \t]{2,}/g, " ").replace(/ +([.,،؛:!?؟])/g, "$1").replace(/\n{3,}/g, "\n\n").trim();
  return { text: s, removed: [...new Set(removed)] };
}

/** Language check: the share of Arabic letters among letters. Technical English terms inside Arabic are normal. */
export function answerLanguageMatches(text, expected) {
  const ar = (String(text).match(/[ء-ي]/g) ?? []).length;
  const en = (String(text).match(/[A-Za-z]/g) ?? []).length;
  if (ar + en === 0) return true;
  const share = ar / (ar + en);
  return expected === "ar" ? share >= 0.45 : share <= 0.1;
}

/** URLs that occur verbatim in the evidence (project demos, repositories). The only non-contact links allowed. */
export function evidenceUrls(evidenceTexts) {
  const set = new Set();
  for (const t of evidenceTexts) for (const u of t.match(URL_RE) ?? []) set.add(u.replace(/[.,;:!?]+$/, ""));
  return set;
}
