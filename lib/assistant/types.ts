// Response contract of the portfolio assistant. Only `AssistantPublicResponse` may be sent to a browser.

export type AnswerStatus =
  | "ANSWERED"
  | "PARTIALLY_ANSWERED"
  | "INSUFFICIENT_EVIDENCE"
  | "OUT_OF_SCOPE"
  | "CLARIFICATION_REQUIRED"
  | "GREETING"
  | "CONTACT_REQUEST"
  | "SERVICE_UNAVAILABLE";

export type AnswerLanguage = "ar" | "en";

/** A link the frontend may render as clickable. Every href is server-built from trusted configuration or evidence. */
export interface AssistantLink {
  /** "portfolio" is an in-page anchor to a project card (`#project-…`); the others are absolute URLs. */
  kind: "email" | "whatsapp" | "linkedin" | "github" | "website" | "portfolio";
  label: string;
  text: string;
  href: string;
}

export interface AssistantPublicResponse {
  /** Markdown. Links inside it use only hrefs listed in `links`; render other links as plain text. */
  answer: string;
  status: AnswerStatus;
  language: AnswerLanguage;
  links: AssistantLink[];
}

export interface AssistantEvidenceRef {
  label: string;
  chunkId: string;
  title: string;
  section: string;
  authority: "canonical" | "derived";
  cited: boolean;
}

/** Server-side diagnostics. Never send to a browser. */
export interface AssistantInternal {
  route: "deterministic" | "generated" | "fallback";
  reason: string | null;
  inputTruncated: boolean;
  retrieval: null | {
    status: "sufficient" | "weak" | "insufficient";
    scope: "in_scope" | "out_of_scope" | "uncertain";
    reasons: string[];
    mode: string;
    questionTarget: "portfolio" | "general" | "unclear";
    requestedDetail: string[];
    entities: string[];
    carriedEntities: string[];
    timingsMs: Record<string, number>;
  };
  evidence: AssistantEvidenceRef[];
  grounding: null | {
    repairAttempts: number;
    shapeProblems: string[];
    languageOk: boolean;
    violations: string[];
    unsupportedTerms: string[];
    unsupportedNumbers: string[];
    claimIssues: { claim: string; missing: string[] }[];
    claims: { text: string; evidence: string[] }[];
    unavailable: string[];
    modelStatus: string | null;
    removedFromAnswer: string[];
  };
  usage: {
    embeddingTokens: number;
    embeddingCached: boolean | null;
    inputTokens: number;
    cachedInputTokens: number;
    outputTokens: number;
    reasoningTokens: number;
    generationCalls: number;
    costUsd: number | null;
  };
  timingsMs: { retrieval: number; generation: number; validation: number; total: number };
  model: string | null;
  /** Context-aware rewrite of a follow-up; null when the message did not need one. */
  rewrite: null | { standalone: string | null; changed: boolean; needsClarification: boolean; rejected: string | null; ms: number };
  error: null | { stage: string; code: string };
}

export interface AssistantResult {
  public: AssistantPublicResponse;
  internal: AssistantInternal;
}

export interface ConversationTurn {
  role: "user" | "assistant";
  content: string;
}

export interface ChatRequest {
  message: string;
  locale?: "ar" | "en";
  history?: { role: "user" | "assistant"; content: string }[];
}
