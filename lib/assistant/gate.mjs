// Relevance assessment: decides whether retrieved evidence is usable before any answer is generated.
// It combines several signals instead of one universal cosine threshold.

import { OWNER_NAME_TOKENS, STOPWORDS, normalizeForMatch } from "./text.mjs";
import { questionTarget } from "./answerability.mjs";

const OWNER_REFERENCE = /\b(he|his|him|abdulaziz|abdulaziaz|khazendar|alkhazendar|portfolio|you|your)\b/;

/**
 * Arabic refers to the owner with an attached pronoun ("راتبه" his salary, "شغله" his work). Checked on the original
 * text, where the pronoun "ه" is still distinct from ta marbuta "ة" (which normalisation merges with it).
 */
function arabicThirdPersonReference(original) {
  return String(original)
    .split(/[^\u0621-\u064A]+/)
    .some((w) => w.length >= 4 && w.endsWith("ه") && !STOPWORDS.has(normalizeForMatch(w)));
}

/** Signals describing how well the corpus supports the query. */
export function relevanceSignals({ analysis, semantic, lexical, coverage }) {
  const semTop = semantic.length ? semantic[0].score : null;
  const docsOf = (list) => new Set(list.slice(0, 5).map((x) => x.chunk.docId));
  const semDocs = docsOf(semantic);
  const lexDocs = docsOf(lexical);
  const agreement = semantic.length && lexical.length ? [...semDocs].filter((d) => lexDocs.has(d)).length : null;
  const norm = normalizeForMatch(analysis.query);
  const ownerReference = OWNER_REFERENCE.test(norm) || norm.split(" ").some((t) => OWNER_NAME_TOKENS.has(t)) || arabicThirdPersonReference(analysis.query);
  return {
    semanticTop: semTop,
    lexicalTop: lexical.length ? lexical[0].score : 0,
    lexicalMatches: lexical.length,
    termCoverage: coverage,
    agreement,
    entityMatch: analysis.entities.length > 0,
    conceptMatch: analysis.concepts.length > 0,
    ownerReference,
    domainSignal: analysis.entities.length > 0 || analysis.concepts.length > 0,
    // Who the question is about. Sharing vocabulary with the portfolio (AI, databases, JWT…) is topical relevance,
    // not a question about the owner: "How do JWT tokens work?" is general knowledge.
    questionTarget: questionTarget(analysis, ownerReference),
    // "Who is Abdulaziz?" / "مين عبد العزيز؟": nothing but the owner and question words. Lexical signals are empty by
    // construction (the name is in every document), so the profile question must not be judged by them.
    ownerOnly: ownerReference && Array.isArray(analysis.contentTokens) && analysis.contentTokens.filter((t) => !OWNER_NAME_TOKENS.has(t)).length === 0 && (analysis.entities?.length ?? 0) === 0,
  };
}

/**
 * Decision:
 *   sufficient   — in-domain query with supporting evidence
 *   weak         — some evidence, but the signals are thin or conflicting; a future answer layer should hedge
 *   insufficient — no usable evidence; the context is withheld
 * `scope` separates questions about something else entirely ("out_of_scope") from questions about the owner that
 * the knowledge base may not answer ("in_scope").
 */
export function assessRelevance(signals, selected, cfg) {
  const reasons = [];
  const s = signals;
  const hasCanonical = selected.some((x) => x.chunk.authority === "canonical");
  const sem = s.semanticTop;

  if (!selected.length) reasons.push("NO_CANDIDATES");
  if (!hasCanonical && selected.length) reasons.push("NO_CANONICAL_EVIDENCE");
  if (!s.domainSignal) reasons.push("NO_DOMAIN_TERMS");
  if (s.termCoverage < cfg.minCoverageNoDomain) reasons.push("LOW_TERM_COVERAGE");
  if (sem !== null && sem < cfg.minSemanticNoDomain) reasons.push("LOW_SEMANTIC_SIMILARITY");
  if (s.agreement === 0) reasons.push("RETRIEVERS_DISAGREE");
  const general = s.questionTarget === "general" && cfg.rejectGeneral !== false;
  if (general) reasons.unshift("GENERAL_KNOWLEDGE_QUESTION");

  let status;
  if (cfg.disabled) status = selected.length ? "sufficient" : "insufficient";
  else if (!selected.length || general) status = "insufficient";
  else if (s.domainSignal) status = sem === null || sem >= cfg.minSemanticWeak ? "sufficient" : "weak";
  else if (s.ownerOnly) status = sem === null || sem >= cfg.minSemanticWeak ? "sufficient" : "weak";
  else if (s.termCoverage >= cfg.minCoverageNoDomain && (sem === null || sem >= cfg.minSemanticNoDomain)) status = s.agreement === 0 ? "weak" : "sufficient";
  else if (s.ownerReference && s.termCoverage > 0) status = "weak";
  else status = "insufficient";

  const scope = general ? "out_of_scope" : s.domainSignal || s.ownerReference ? "in_scope" : status === "insufficient" ? "out_of_scope" : "uncertain";
  return { status, scope, reasons: status === "sufficient" ? [] : reasons };
}
