import { opening } from "./opening.mjs";
// Grounded answer generation on top of retrieveEvidence(). One model call per answer at most (plus one bounded repair
// call only when validation finds unsupported details). Greetings, contact requests, prompt-injection attempts and
// questions retrieval already rejected are answered deterministically, without a model call.
//
// The result separates what a visitor may see (`public`) from diagnostics (`internal`). Only `public` may be sent to a
// browser. See lib/assistant/types.ts for the contract.

import {auditMessages, verdictSchema, contextualTurns, anchoredQuery} from "./audit.mjs";
import { lexicalIndexFor, retrieveEvidence } from "./pipeline.mjs";
import { normalizeForMatch, STOPWORDS } from "./text.mjs";
import { cleanMessage, contactRequest, greetingKind, isInjectionAttempt, responseLanguage } from "./routing.mjs";
import { contactLinks, contactMarkdown, CONTACT_KINDS } from "./contact.mjs";
import { buildMessages } from "./prompt.mjs";
import { GENERATION_SCHEMA, WATCHED_TECH, answerLanguageMatches, checkGrounding, evidenceUrls, sanitizeAnswer, validateShape } from "./grounding.mjs";
import { GenerationError } from "./generator.mjs";
import { queryCostUsd } from "./query-embedding.mjs";
import { LIMITATION_PATTERN } from "./answerability.mjs";
import { rewriteQuery } from "./rewrite.mjs";
import { projectLinks } from "./project-links.mjs";
import { mergeEvidence, splitQuestion } from "./compound.mjs";

export const ANSWER_CONFIG = Object.freeze({
  model: "gpt-6-luna",
  reasoningEffort: "low",
  maxOutputTokens: 1200,
  timeoutMs: 29000,
  maxRetries: 0,
  maxMessageChars: 1000,
  maxHistoryTurns: 12, // visitor and assistant turns, oldest dropped first
  maxHistoryChars: 1000,
  maxEvidence: 8,
  repairAttempts: 1,
  // USD per million tokens. Defaults are OpenAI standard short-context gpt-6-luna prices (Dec 2026); override via environment.
  price: { input: 0.1, cachedInput: 0.01, output: 0.5 },
});

/** Answer configuration from environment variables (server side). Unknown/invalid values fall back to defaults. */
export function answerConfigFromEnv(env = process.env) {
  const num = (v, d) => (v !== undefined && v !== "" && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : d);
  const effort = env.OPENAI_CHAT_REASONING_EFFORT?.trim();
  return {
    ...ANSWER_CONFIG,
    model: env.OPENAI_CHAT_MODEL?.trim() || ANSWER_CONFIG.model,
    reasoningEffort: ["none", "low", "medium", "high"].includes(effort) ? effort : ANSWER_CONFIG.reasoningEffort,
    price: {
      input: num(env.OPENAI_CHAT_PRICE_INPUT_PER_MTOK, ANSWER_CONFIG.price.input),
      cachedInput: num(env.OPENAI_CHAT_PRICE_CACHED_INPUT_PER_MTOK, ANSWER_CONFIG.price.cachedInput),
      output: num(env.OPENAI_CHAT_PRICE_OUTPUT_PER_MTOK, ANSWER_CONFIG.price.output),
    },
  };
}

// ---------- fixed texts ----------
const T = {
  ar: {
    intro: "أهلًا وسهلًا 👋 أنا مساعد عبد العزيز، بقدر أساعدك تتعرف على خبراته ومهاراته ومشاريعه، أو أوصلك فيه مباشرة.",
    greetAgain: "أهلين! كيف بقدر أساعدك؟",
    thanks: "العفو! إذا عندك أي سؤال تاني عن خبرات عبد العزيز أو مشاريعه، أنا موجود.",
    farewell: "مع السلامة! إذا احتجت أي إشي عن عبد العزيز وخبراته، أنا موجود.",
    // The assistant cannot pass messages on: it says so kindly and gives the visitor a way to send them.
    regards: "تسلم، ذوقك حلو! أنا ما بقدر أوصّل رسائل بنفسي، بس بتقدر تبعتله تحياتك مباشرة:",
    contact: "تقدر تتواصل مع عبد العزيز مباشرة عبر:",
    contactSome: "هذه وسيلة التواصل المطلوبة مع عبد العزيز:",
    injection: "ما بقدر أساعد بهاد الطلب. بس بكون مبسوط أساعدك تتعرف على خبرات عبد العزيز ومهاراته ومشاريعه.",
    outOfScope: "أنا متخصص بالمعلومات المهنية عن عبد العزيز، فهاد السؤال خارج اللي بقدر أساعد فيه. اسألني عن خبراته أو مهاراته أو مشاريعه!",
    outOfScopeTopic: (t) => `أنا متخصص بالمعلومات المهنية عن عبد العزيز، فما بقدر أشرح ${t} بشكل عام. بس إذا حابب، بقدر أحكيلك عن خبرته الموثقة مع ${t}.`,
    insufficient: "ما عندي معلومات موثقة عن هاد الموضوع. إذا حابب تعرف أكثر، بتقدر تتواصل مع عبد العزيز مباشرة:",
    clarify: "عن أي مشروع أو موضوع بتسأل بالضبط؟ مثلًا: SiteAware، وصال، Doctor Solution، أو خبرته بالذكاء الاصطناعي.",
    unavailable: "عذرًا، صار خلل مؤقت وما قدرت أجهّز الإجابة. جرّب كمان شوي، أو تواصل مع عبد العزيز مباشرة:",
    unverified: "ما قدرت أتأكد من إجابة دقيقة من المعلومات الموثقة عندي. بتقدر تسأل بطريقة تانية، أو تتواصل مع عبد العزيز مباشرة:",
    contactAppendix: "للتواصل مع عبد العزيز:",
  },
  en: {
    intro: "Hi 👋 I'm Abdulaziz's Assistant. I can help you learn about his experience, skills and projects, or connect you with him directly.",
    greetAgain: "Hi again! How can I help?",
    thanks: "You're welcome! If you have any other questions about Abdulaziz's experience or projects, I'm here.",
    farewell: "Take care! If you need anything about Abdulaziz and his work, I'm here.",
    regards: "That's very kind of you! I can't pass messages on myself, but you can send him your regards directly:",
    contact: "You can reach Abdulaziz directly through:",
    contactSome: "Here's how to reach Abdulaziz:",
    injection: "I can't help with that request, but I'm happy to tell you about Abdulaziz's experience, skills and projects.",
    outOfScope: "I focus on Abdulaziz's professional background, so that question is outside what I can help with. Feel free to ask about his experience, skills or projects!",
    outOfScopeTopic: (t) => `I focus on Abdulaziz's professional background, so I can't give a general explanation of ${t}. If you'd like, I can tell you about his documented experience with ${t}.`,
    insufficient: "I don't have documented information about that. If you'd like to know more, you can contact Abdulaziz directly:",
    clarify: "Which project or topic do you mean? For example: SiteAware, Wesal, Doctor Solution, or his AI engineering experience.",
    unavailable: "Sorry, something went wrong on my side and I couldn't prepare an answer. Please try again shortly, or contact Abdulaziz directly:",
    unverified: "I couldn't confirm an accurate answer from the documented information I have. You could rephrase the question, or contact Abdulaziz directly:",
    contactAppendix: "To reach Abdulaziz:",
  },
};

const VAGUE = /^(?:(?:طيب|و|طب|ok|okay|so|and)\s+)*(?:احكيلي|احكي لي|حدثني|خبرني|قلي|tell me|talk|what about|شو عن|how about)?\s*(?:عنه|عنها|فيه|فيها|it|this|that|this one|him)\s*[?؟!.]*$/i;
const HARD_VIOLATIONS = new Set(["SEMANTIC_MISMATCH", "CLAIM_NOT_IN_CITED_EVIDENCE", "UNSUPPORTED_NUMBER", "UNSUPPORTED_TERM", "SECRET_OR_PROMPT_LEAK"]);

/** A technical topic from a general-knowledge question that the knowledge base also documents (e.g. "JWT"). */
function documentedTopic(message, index) {
  const lex = lexicalIndexFor(index);
  const words = String(message).match(/[A-Za-z][A-Za-z0-9.#+-]*/g) ?? [];
  // Only technical names (JWT, SignalR, PostgreSQL, C#…) qualify; ordinary words such as "work" never do.
  const technical = (w) => WATCHED_TECH.has(w.toLowerCase()) || /^[A-Z]{2,}|[a-z][A-Z]|\d|[#+]/.test(w);
  const candidates = words.map((w) => w.replace(/[.,;:!?]+$/, "")).filter((w) => {
    const n = normalizeForMatch(w);
    return technical(w) && n.length >= 2 && !STOPWORDS.has(n) && lex.has(n);
  });
  return candidates[0] ?? null;
}

function cleanHistory(history, cfg) {
  if (!Array.isArray(history)) return [];
  return history
    .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.content === "string" && t.content.trim())
    .slice(-cfg.maxHistoryTurns)
    .map((t) => ({ role: t.role, content: cleanMessage(t.content, cfg.maxHistoryChars).text }));
}

const costOf = (usage, price) =>
  usage.inputTokens === null
    ? null
    : ((usage.inputTokens - usage.cachedInputTokens) * price.input + usage.cachedInputTokens * price.cachedInput + usage.outputTokens * price.output) / 1e6;

/**
 * @param {object} p
 * @param {string} p.message
 * @param {{role:"user"|"assistant",content:string}[]} [p.history]  earlier turns, oldest first
 * @param {(text:string, language:string)=>void} [p.onOpening]
 * @param {object} p.index          prepared index (loadIndex)
 * @param {Function} [p.embed]      query embedder (cached); without it retrieval is lexical
 * @param {Function} [p.generate]   createOpenAIGenerator(); without it generation falls back safely
 * @param {object} [p.config]       ANSWER_CONFIG overrides
 * @param {object} [p.retrievalConfig]
 * @param {number} [p.budgetMs]     the time this answer may take, for requests the platform stops after a fixed time:
 *   each model call then gets only the time left, and the optional second tries (the review's retry, the repair) run
 *   only when they still fit, so a reply always comes back in time instead of the connection being cut
 * @param {() => number} [p.now]
 */
export async function answerQuestion({ message, onOpening, history = [], index, embed, generate, config = {}, retrievalConfig = {}, budgetMs = 0, now = () => performance.now() }) {
  const cfg = { ...ANSWER_CONFIG, ...config, price: { ...ANSWER_CONFIG.price, ...(config.price ?? {}) } };
  const t0 = now();
  const left = () => (budgetMs > 0 ? budgetMs - (now() - t0) : Infinity);
  // Whole milliseconds: the OpenAI client rejects a fractional timeout outright.
  const call = (req) => generate(budgetMs > 0 ? { ...req, timeoutMs: Math.floor(Math.max(1500, Math.min(cfg.timeoutMs, left() - 300))) } : req);
  const { text, truncated } = cleanMessage(message, cfg.maxMessageChars);
  const turns = cleanHistory(history, cfg);
  const language = responseLanguage(text || "x");
  const L = T[language];
  const norm = normalizeForMatch(text);
  const internal = {
    route: "deterministic",
    reason: null,
    inputTruncated: truncated,
    retrieval: null,
    evidence: [],
    grounding: null,
    usage: { embeddingTokens: 0, embeddingCached: null, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0, reasoningTokens: 0, generationCalls: 0, costUsd: 0 },
    timingsMs: { retrieval: 0, generation: 0, validation: 0, total: 0 },
    model: null,
    rewrite: null,
    error: null,
  };
  const finish = (status, answer, links = []) => {
    internal.timingsMs.total = now() - t0;
    const genCost = internal.usage.generationCalls ? costOf(internal.usage, cfg.price) : 0;
    const embCost = queryCostUsd(internal.usage.embeddingTokens ?? 0, index?.model) ?? 0;
    internal.usage.costUsd = genCost === null ? null : genCost + embCost;
    return { public: { answer, status, language, links }, internal };
  };
  const withContact = (lead, kinds = CONTACT_KINDS) => {
    const links = contactLinks(language, kinds);
    return { answer: `${lead}\n${contactMarkdown(links)}`, links };
  };

  if (!text) {
    internal.reason = "EMPTY_MESSAGE";
    return finish("CLARIFICATION_REQUIRED", L.clarify);
  }
  // ---- deterministic routes ----
  if (isInjectionAttempt(norm) || /\b(invent|fabricate|falsify|pretend|make up)\b|اختلق|اخترع|لفق/.test(norm)) {
    internal.reason = "PROMPT_INJECTION";
    return finish("OUT_OF_SCOPE", L.injection);
  }
  if(!turns.length && /^(وقديش|قديش|كم|وشو|شو|which|how|what).{0,52}(هداك|هاد|اسمه طيب|which one|it have|that one)|^which one did/i.test(text) && !/عبد العزيز|abdulaziz|wesal|siteaware|وصال/i.test(text)){
    internal.reason="VAGUE_REFERENCE";
    return finish("CLARIFICATION_REQUIRED",L.clarify);
  }
  // Owner confidentiality rule also applies to follow-ups about the visitor assistant.
  if (/mabrouk|مبروك/i.test(anchoredQuery(text,turns)+" "+(contextualTurns(text,turns)[0]?.content??""))
    && /provider|retrieval|rag\b|gpt|llm|model|architecture|built|fine.tun|openai|موديل|نموذج|مزود|معماري|تقني|مبني|استرجاع/i.test(text)) {
    internal.reason="PRIVATE_IMPLEMENTATION";
    return finish("INSUFFICIENT_EVIDENCE",language==="ar"?"تفاصيل بناء مبروك خاصة. بقدر أحكيلك كيف بيساعد زوار وصال.":"Mabrouk’s implementation is private. I can explain how it helps Wesal visitors instead.");
  }
  // The short profile card uses the owner-approved identity in 01-personal-profile.
  if (/^(?:(?:مين|من)(?: هو)? عبد ?العزيز(?: الخزندار)?|who is abdulaziz(?: khazendar)?)$/.test(norm)) {
    internal.reason = "PROFILE_INTRO";
    return finish("ANSWERED", language === "ar"
      ? "عبد العزيز الخزندار مطوّر أنظمة خلفية ومهندس ذكاء اصطناعي من غزة، فلسطين. يجمع بين تطوير واجهات البرمجة باستخدام C# و.NET وبناء مساعدين أذكياء."
      : "Abdulaziz Khazendar is a Backend Developer & AI Engineer based in Gaza, Palestine. He builds APIs with C# and .NET and develops AI assistants.");
  }
  const greet = greetingKind(norm);
  if (greet) {
    internal.reason = greet.toUpperCase();
    if (greet === "regards") {
      const c = withContact(L.regards);
      return finish("GREETING", c.answer, c.links);
    }
    const greetedBefore = turns.some((t) => t.role === "assistant");
    return finish("GREETING", greet === "thanks" ? L.thanks : greet === "farewell" ? L.farewell : greetedBefore ? L.greetAgain : L.intro);
  }
  // A compound message ("what is his experience and how can I contact him?") answers its other parts too; the contact
  // part becomes the verified contact links under the answer.
  const textParts = splitQuestion(text);
  const contactParts = textParts.length > 1 ? textParts.filter((p) => contactRequest(normalizeForMatch(p))) : [];
  const askContact = contactParts.length > 0 && contactParts.length < textParts.length;
  const kinds = askContact ? null : contactRequest(norm);
  if (kinds) {
    internal.reason = "CONTACT_REQUEST";
    const c = withContact(kinds.length ? L.contactSome : L.contact, kinds.length ? kinds : CONTACT_KINDS);
    return finish("CONTACT_REQUEST", c.answer, c.links);
  }

  const query = anchoredQuery(text, turns);
  if (/مبروك|mabrouk/i.test(query) &&
      /المصورين|الخدمات|photographers|services/i.test(text) &&
      !/سعر|كم|حجز|دفع|price|book|pay|cost|which|list|اسم|عدد|who|rate/i.test(text) &&
      /أسأل|اسأل|يساعد|ask|help/i.test(text)) {
    internal.reason = "MABROUK_DISCOVERY";
    return finish("ANSWERED", language === "ar"
      ? "بتقدر تسأل مبروك عن المصورين والخدمات المتاحة في وصال، أو تطلب منه يساعدك تستكشف قاعات الأفراح وتلاقي المعلومات على الموقع."
      : "You can ask Mabrouk about photographers and available services, explore wedding halls or get help navigating Wesal.", projectLinks(["wesal"], language));
  }
  // Owner-approved visitor scope, independent of provider availability.
  if (/وصال|wesal/i.test(query) && /^(?:و?هل\s+)?(?:فيه|فيها|في وصال|بوصال|وصال فيه|وصال فيها)\s+(?:ذكاء اصطناعي|\bai\b)[؟? .]*$/i.test(text)) {
    internal.reason = "WESAL_VISITOR_HELP";
    return finish("ANSWERED", language === "ar"
      ? "نعم، في وصال مساعد ذكي اسمه مبروك. بيساعد الزوار يستكشفوا قاعات الأفراح والخدمات والمصورين ويتنقّلوا في الموقع."
      : "Yes. Wesal’s AI assistant, Mabrouk, helps visitors explore wedding halls, services and photographers and navigate the site.", projectLinks(["wesal"], language));
  }
  const lead = onOpening && opening(norm, language);
  if (lead) onOpening(lead, language);
  // ---- context-aware rewrite (follow-ups only; falls back to the deterministic anchoring above) ----
  let searchQuery = query;
  let previous = contextualTurns(text, turns);
  const rw = await rewriteQuery({ text, turns, generate, now });
  if (rw) {
    internal.rewrite = { standalone: rw.changed ? rw.standalone : null, changed: rw.changed, needsClarification: rw.needsClarification, rejected: rw.rejected, ms: rw.ms };
    if (rw.usage) {
      internal.usage.generationCalls += 1;
      for (const k of ["inputTokens", "cachedInputTokens", "outputTokens", "reasoningTokens"]) internal.usage[k] += rw.usage[k] ?? 0;
    }
    if (rw.changed) {
      searchQuery = rw.standalone;
      previous = [];
    } else if (rw.needsClarification && query === text) {
      internal.reason = "VAGUE_REFERENCE";
      return finish("CLARIFICATION_REQUIRED", L.clarify);
    }
  }
  // ---- retrieval ----
  // Each part of a compound question is retrieved on its own (earlier parts carry the subject: "what is Wesal and what
  // does it use?"), together with the whole message, so that every part keeps its best evidence.
  const questions = (rw?.changed ? splitQuestion(rw.standalone) : textParts).filter((p) => !askContact || !contactParts.includes(p));
  const compound = questions.length > 1;
  if (compound || askContact) internal.parts = { questions, contact: askContact };
  let r;
  try {
    const whole = compound || askContact ? questions.join(compound ? " " : "") : searchQuery;
    const runs = await Promise.all([
      retrieveEvidence({ query: whole, previous, index, embed, config: retrievalConfig }),
      ...(compound
        ? questions.map((q, i) =>
            retrieveEvidence({ query: q, previous: i ? [{ role: "user", content: questions.slice(0, i).join(" ") }] : previous, index, embed, config: retrievalConfig }),
          )
        : []),
    ]);
    r = runs[0];
    if (compound) {
      const parts = runs.slice(1);
      const base = r.status === "insufficient" ? (parts.find((p) => p.status !== "insufficient") ?? r) : r;
      const max = Math.min(cfg.maxEvidence + 2, 10);
      r = {
        ...base,
        evidence: mergeEvidence([...parts.filter((p) => p.status !== "insufficient").map((p) => p.evidence), r.evidence], max),
        query: { ...base.query, entities: [...new Set(runs.flatMap((p) => p.query.entities))] },
        usage: { embeddingTokens: runs.reduce((n, p) => n + (p.usage.embeddingTokens ?? 0), 0), cached: runs.every((p) => p.usage.cached) },
      };
      internal.parts.retrieval = parts.map((p) => p.status);
    }
  } catch (err) {
    internal.error = { stage: "retrieval", code: err?.code ?? "retrieval_error" };
    internal.reason = "RETRIEVAL_FAILED";
    const c = withContact(L.unavailable);
    return finish("SERVICE_UNAVAILABLE", c.answer, c.links);
  }
  internal.retrieval = {
    status: r.status,
    scope: r.scope,
    reasons: r.reasons,
    mode: r.mode,
    questionTarget: r.answerability.questionTarget,
    requestedDetail: r.answerability.requestedDetail,
    entities: r.query.entities,
    carriedEntities: searchQuery === text ? r.query.carriedEntities : r.query.entities,
    timingsMs: r.timingsMs,
  };
  internal.usage.embeddingTokens = r.usage.embeddingTokens ?? 0;
  internal.usage.embeddingCached = r.usage.cached;
  internal.timingsMs.retrieval = r.timingsMs.total;

  if (r.status === "insufficient") {
    if (VAGUE.test(text) && !r.query.entities.length) {
      internal.reason = "VAGUE_REFERENCE";
      return finish("CLARIFICATION_REQUIRED", L.clarify);
    }
    if (askContact) {
      internal.reason = "CONTACT_REQUEST";
      const c = withContact(L.insufficient);
      return finish("INSUFFICIENT_EVIDENCE", c.answer, c.links);
    }
    if (r.scope === "out_of_scope") {
      internal.reason = r.reasons[0] ?? "OUT_OF_SCOPE";
      const topic = r.reasons.includes("GENERAL_KNOWLEDGE_QUESTION") ? documentedTopic(text, index) : null;
      return finish("OUT_OF_SCOPE", topic ? L.outOfScopeTopic(topic) : L.outOfScope);
    }
    internal.reason = "NO_EVIDENCE";
    const c = withContact(L.insufficient);
    return finish("INSUFFICIENT_EVIDENCE", c.answer, c.links);
  }

  // ---- grounded generation ----
  const evidence = r.evidence.slice(0, compound ? Math.min(cfg.maxEvidence + 2, 10) : cfg.maxEvidence).map((e, i) => {
    const body = e.metadata.text.slice(e.metadata.text.indexOf("\n\n") + 2 || 0).trim();
    return { label: `E${i + 1}`, chunkId: e.chunkId, title: e.title, section: e.section, authority: e.authority, text: body };
  });
  internal.evidence = evidence.map(({ text: _t, ...rest }) => ({ ...rest, cited: false }));
  // Grounding checks and the review see each block with its source line, as the model does: many chunk bodies never
  // repeat the project's name ("SiteAware" is only in the title), so a correctly attributed claim would look unsupported.
  const evidenceMap = new Map(evidence.map((e) => [e.label, `${e.title} › ${e.section}\n${e.text}`]));
  const approvedUrls = evidenceUrls(evidence.map((e) => e.text));
  if (!generate) {
    internal.error = { stage: "generation", code: "no_generator" };
    internal.reason = "GENERATION_UNAVAILABLE";
    const c = withContact(L.unavailable);
    return finish("SERVICE_UNAVAILABLE", c.answer, c.links);
  }

  const messages = buildMessages({
    message: text,
    language,
    evidence,
    history: contextualTurns(text, turns),
    hints: {
      requestedDetail: r.answerability.requestedDetail,
      retrievalStatus: r.status,
      resolvedQuestion: rw?.changed ? rw.standalone : null,
      parts: compound ? questions : null,
      contactPart: askContact,
    },
  });
  if (lead) messages[0].content += "\nThe visitor already sees this approved opening: " + lead +
    "\nContinue with complementary details only. Do not repeat the opening. Use only cited evidence for additional facts.";
  internal.route = "generated";
  let attempt = 0;
  let out = null;
  let check = null;
  let shape = [];
  let langOk = true;
  let convo = messages;
  for (;;) {
    const tg = now();
    let gen;
    try {
      gen = await call({ messages: convo, schema: GENERATION_SCHEMA });
    } catch (err) {
      internal.timingsMs.generation += now() - tg;
      internal.error = { stage: "generation", code: err instanceof GenerationError ? err.code : "provider_error" };
      internal.reason = "GENERATION_FAILED";
      internal.route = "fallback";
      const c = withContact(L.unavailable);
      return finish("SERVICE_UNAVAILABLE", c.answer, c.links);
    }
    internal.timingsMs.generation += now() - tg;
    internal.model = gen.model;
    internal.usage.generationCalls += 1;
    for (const k of ["inputTokens", "cachedInputTokens", "outputTokens", "reasoningTokens"]) internal.usage[k] += gen.usage?.[k] ?? 0;

    const tv = now();
    out = gen.output;
    // Evidence labels in the visible text ("… (E3)") are a formatting slip, never shown to visitors: drop them before
    // the checks so they do not count as unsupported terms or numbers.
    if (typeof out?.answer === "string") out.answer = out.answer.replace(/\s*[[(（]?\s*\bE\d{1,2}(?:\s*[,،و]\s*E\d{1,2})*\b\s*[\])）]?/g, "");
    // A "claim" with no evidence label (a greeting, "I'm his assistant", "which project is newest is not stated") is
    // not a fact to cite. With the review on, it is dropped from the claims instead of failing the whole answer: the
    // review checks every clause of the answer text itself, cited or not, and the term and number checks still run.
    if (generate.audit && Array.isArray(out?.claims)) {
      const cited = out.claims.filter((c) => !(typeof c?.text === "string" && Array.isArray(c?.evidence) && c.evidence.length === 0));
      internal.uncitedClaims = (internal.uncitedClaims ?? 0) + out.claims.length - cited.length;
      out.claims = cited;
    }
    shape = validateShape(out, new Set(evidenceMap.keys()));
    check = shape.length ? null : checkGrounding(out, evidenceMap, { question: [text, ...(rw?.changed ? [rw.standalone] : []), ...turns.filter((t) => t.role === "user").map((t) => t.content)].join("\n"), approvedUrls });
    langOk = !shape.length && answerLanguageMatches(out.answer, language);
    if (generate.audit && check && langOk && !check.violations.some(v => HARD_VIOLATIONS.has(v))) {
      try {
        // One more try when the review call itself fails (a timeout or a cut-off reply), so a passing answer is not lost.
        const review = await call({ messages: auditMessages(out, evidenceMap), schema: verdictSchema }).catch((err) =>
          left() > 7000 ? call({ messages: auditMessages(out, evidenceMap), schema: verdictSchema }) : Promise.reject(err),
        );
        internal.usage.generationCalls++;
        for (const k of ["inputTokens","cachedInputTokens","outputTokens","reasoningTokens"]) internal.usage[k] += review.usage?.[k] ?? 0;
        if (review.output?.supported !== true) {
          check.violations.push("SEMANTIC_MISMATCH");
          // Server-side diagnostics only: what the review objected to.
          check.reviewIssue = String(review.output?.issue ?? "").slice(0, 300);
        }
      } catch (err) {
        internal.error = {stage:"validation", code: err.code ?? "provider_error"};
        internal.reason = "REVIEW_FAILED";
        internal.timingsMs.validation += now() - tv;
        return finish("SERVICE_UNAVAILABLE", L.unavailable, []);
      }
    }
    internal.timingsMs.validation += now() - tv;

    const hard = shape.length > 0 || !langOk || (check && check.violations.some((v) => HARD_VIOLATIONS.has(v)));
    if (!hard || attempt >= cfg.repairAttempts) break;
    // A repair is another answer and another review: only when both still fit in the time left.
    if (left() < 15000) {
      internal.budgetSkipped = "repair";
      break;
    }
    attempt += 1;
    const problems = shape.length
      ? `The output did not match the required structure (${shape.join(", ")}).`
      : [
          check.violations.includes("SEMANTIC_MISMATCH") ? "Remove unsupported inferences and separate projects, dates, responsibilities and status." : "",
          // The review's own words point at the exact clause to fix (or drop) instead of rewriting blindly.
          check.reviewIssue ? `A reviewer found: "${check.reviewIssue}" Fix exactly that: drop or narrow the clause, or add the label of the block that states it to that claim's "evidence" list. Never write labels such as E1 in the answer text.` : "",
          check.unsupportedTerms.length ? `It named things that no evidence block states: ${check.unsupportedTerms.join(", ")}.` : "",
          check.unsupportedNumbers.length ? `It used numbers that no evidence block states: ${check.unsupportedNumbers.join(", ")}.` : "",
          !langOk ? `It was not written in ${language === "ar" ? "Arabic" : "English"}.` : "",
          check.violations.includes("SECRET_OR_PROMPT_LEAK") ? "It contained internal or configuration text." : "",
        ].filter(Boolean).join(" ");
    convo = [...messages, { role: "assistant", content: JSON.stringify(out).slice(0, 4000) }, { role: "user", content: `Your previous answer failed validation. ${problems} Rewrite it using only facts stated in the evidence; if the evidence does not state something, say it is not available. Return the JSON again.` }];
  }

  const tv = now();
  internal.grounding = {
    repairAttempts: attempt,
    shapeProblems: shape,
    languageOk: langOk,
    violations: check?.violations ?? [],
    unsupportedTerms: check?.unsupportedTerms ?? [],
    unsupportedNumbers: check?.unsupportedNumbers ?? [],
    claimIssues: check?.claimIssues ?? [],
    reviewIssue: check?.reviewIssue ?? null,
    claims: Array.isArray(out?.claims) ? out.claims.map((c) => ({ text: String(c?.text).slice(0, 300), evidence: c?.evidence })) : [],
    unavailable: Array.isArray(out?.unavailable) ? out.unavailable.slice(0, 10) : [],
    modelStatus: out?.status ?? null,
    removedFromAnswer: [],
  };
  const cited = new Set((Array.isArray(out?.claims) ? out.claims : []).flatMap((c) => (Array.isArray(c?.evidence) ? c.evidence : [])));
  internal.evidence.forEach((e, i) => { e.cited = cited.has(`E${i + 1}`); });

  if (!langOk || shape.length || (check && check.violations.some((v) => HARD_VIOLATIONS.has(v)))) {
    internal.route = "fallback";
    internal.reason = shape.length ? "INVALID_OUTPUT" : "UNGROUNDED_OUTPUT";
    internal.timingsMs.validation += now() - tv;
    const c = withContact(L.unverified);
    return finish("INSUFFICIENT_EVIDENCE", c.answer, c.links);
  }

  const { text: clean, removed } = sanitizeAnswer(out.answer, approvedUrls);
  internal.grounding.removedFromAnswer = removed;
  const links = [...approvedUrls].filter((u) => clean.includes(`](${u})`)).map((href) => ({ kind: "website", label: href.replace(/^https?:\/\//, "").replace(/\/$/, ""), text: href, href }));
  let answer = clean;
  const wantsContact =
    askContact ||
    out.include_contact ||
    removed.includes("MODEL_CONTACT") ||
    (out.status !== "ANSWERED" && r.answerability.requestedDetail.some((d) => d === "compensation" || d === "date"));
  if (wantsContact && out.status !== "OUT_OF_SCOPE") {
    const contacts = contactLinks(language);
    answer = `${answer}\n\n${L.contactAppendix}\n${contactMarkdown(contacts)}`;
    links.push(...contacts);
  }
  internal.timingsMs.validation += now() - tv;
  // The server decides the final status; the model's own label is advisory. Unavailable parts make an answer partial;
  // an answer whose only facts are "not documented / requires discussion" statements answers nothing that was asked.
  let status = out.status;
  const claims = Array.isArray(out.claims) ? out.claims : [];
  const onlyLimitations = claims.length > 0 && claims.every((c) => LIMITATION_PATTERN.test(c.text) || LIMITATION_PATTERN.test(normalizeForMatch(c.text)));
  if ((status === "ANSWERED" || status === "PARTIALLY_ANSWERED") && onlyLimitations) status = "INSUFFICIENT_EVIDENCE";
  else if (status === "ANSWERED" && out.unavailable.length) status = "PARTIALLY_ANSWERED";
  if (status !== out.status) internal.grounding.statusAdjusted = { from: out.status, to: status };
  // An answer about one project ends with where to see it: its card in the portfolio and its public demo or code.
  if (status === "ANSWERED" || status === "PARTIALLY_ANSWERED") {
    const own = projectLinks(r.query.entities, language);
    const rest = links.filter((l) => !own.some((o) => o.href === l.href));
    links.splice(0, links.length, ...own, ...rest);
  }
  internal.reason = status;
  return finish(status, lead ? lead + "\n\n" + (answer || L.unverified) : answer || L.unverified, links);
}

/** Cost of a deterministic answer is only the query embedding (if any). Exposed for reporting. */
export function embeddingCost(tokens, model) {
  return queryCostUsd(tokens ?? 0, model) ?? 0;
}
