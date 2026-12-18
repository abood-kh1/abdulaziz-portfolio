// Answerability hints for the (future) answer-generation layer. Retrieval decides TOPICAL relevance; it cannot decide
// whether the specific detail a visitor asks for is stated in the evidence. These hints make that boundary explicit:
//
//   questionTarget  — is the question about the portfolio owner/projects, or a general-knowledge request?
//   requestedDetail — kinds of specific detail the question asks for (amount, count, identity, metric, date, ...).
//                     Evidence about the same topic does not establish these; the generator must find them stated.
//   limitations     — sentences in the selected evidence that say something is NOT documented/approved/confirmed.
//                     These are evidence of absence and should be quoted rather than filled in.
//
// Deterministic and local: no model calls. Note: JavaScript's \b only knows ASCII word characters, so Arabic
// patterns use explicit whitespace boundaries instead.

import { normalizeForMatch } from "./text.mjs";

/** Portfolio vocabulary that makes a question about the owner even without a pronoun or project name. */
const PORTFOLIO_MARKERS =
  /\b(projects?|portfolio|experience|career|cv|resume|skills?|education|graduat\w*|hire|hiring|contact|role|contributions?|freelance|employer)\b|مشاريع|مشروع|خبر[تة]|مهارات|سيرته|دراسته|تخرج|توظيف|للتواصل|تواصل|دوره|مساهمات|فريلانس|العمل الحر/;

/** General-knowledge request forms (checked only when nothing ties the question to the portfolio). */
const GENERAL_FORMS = [
  /^(please )?(explain|describe|define|teach|write|translate|recommend|suggest|tell me a|give me an? (example|joke|recipe))\b/,
  /^(what|whats|what's) (is|are) (a|an|the)\b/,
  /^(what|whats|what's) (is|are) \w+( \w+)?$/,
  /^(what|whats|what's) (is )?the (best|difference|capital|time complexity|weather)\b/,
  /^how (do|does|can|should|to|would) (i|you|we|one)?\b/,
  /^how (do|does) .+ work\b/,
  /^(why|when) (is|are|do|does|did)\b/,
  /^(who|which team) (is|was|won|wins|are)\b/,
  /\b(difference between|vs\.?|versus)\b/,
  /^(اشرح|اشرحلي|عرف|عرفلي|اكتب|اكتبلي|ترجم|ترجملي|اقترح|احكيلي نكته)/,
  /^(ما|شو) (هو|هي|هى|يعني|المقصود|الفرق)(?=\s|$)/,
  /^ما (الفرق|المقصود)(?=\s|$)/,
  /^كيف (اعمل|بعمل|بشتغل|بيشتغل|يشتغل|يعمل|تعمل|اكتب|ابني|اسوي)(?=\s|$)/,
  /^(مين|من) (فاز|هو|هي|اخترع)(?=\s|$)/,
  /(الفرق بين)/,
];

/** True when the question is tied to the owner or the portfolio by name, pronoun, project, follow-up or vocabulary. */
export function portfolioAnchored(analysis, ownerReference) {
  if (ownerReference) return true;
  // multiProject alone is not an anchor: its markers include generic words such as "بين" (between) and "compare".
  if ((analysis.entities?.length ?? 0) > 0 || analysis.isFollowUp) return true;
  return PORTFOLIO_MARKERS.test(normalizeForMatch(analysis.query));
}

/** "portfolio" | "general" | "unclear". General = a general-knowledge request with nothing tying it to the portfolio. */
export function questionTarget(analysis, ownerReference) {
  if (portfolioAnchored(analysis, ownerReference)) return "portfolio";
  const q = normalizeForMatch(analysis.query).replace(/[?؟!.]+$/u, "").trim();
  return GENERAL_FORMS.some((re) => re.test(q)) ? "general" : "unclear";
}

const DETAIL_PATTERNS = {
  compensation: /\b(salary|salaries|wage|rate|rates|charge|charges|price|pricing|cost|fee|fees|paid|pay)\b|راتب|سعر|اسعار|بياخد|ياخذ|اجر|تكلفه|تكلفة/,
  quantity: /\b(how many|how much|number of|count)\b|(?:^|\s)كم(?=\s|$)|قديش|عدد/,
  identity: /\b(who were|who was|which (company|client|customer|university|universities|hospital)|client|clients|customer names?|name of|named)\b|اسم|مين (هم|هو|العميل|الشركه)|العملاء|عميل/,
  metric: /\b(accuracy|performance|faster|latency|benchmark|revenue|downloads?|stars|results?|users?|uptime|metrics?|score|grade)\b|دقه|اداء|ارباح|ايرادات|نتائج|تحميل|مستخدمين|المستخدمين|مستخدمي /,
  date: /\b(when|since|what year|which year|date|age|born|birth)\b|ايمتى|امتى|متى|تاريخ|عمره|انولد/,
  credential: /\b(certificat\w*|certified|license|licence|diploma)\b|شهاد/,
};

/** Kinds of specific detail requested. A hint for the generator: topical evidence does not establish these. */
export function requestedDetail(query) {
  const q = normalizeForMatch(query);
  return Object.entries(DETAIL_PATTERNS)
    .filter(([, re]) => re.test(q))
    .map(([k]) => k);
}

/** Phrases by which the knowledge base states that something is not documented or not approved. */
export const LIMITATION_PATTERN =
  /\b(not (?:yet )?(?:documented|confirmed|approved|established|specified|claimed|included|independently)|no (?:approved|numerical|public|sole|specific|ai)|require[s]? direct discussion|unquantified|unconfirmed|should not be inferred)\b|غير (?:موثق|مؤكد)|لا توجد|لم تُ?وثق|دون (?:ادعاء|توثيق)|تُناقش معه مباشرة|تناقش معه مباشره|غير موثق|غير منشور|غير متاح|غير معلن|غير مؤكد|يمكن مناقشته معه|مناقشه مباشره|not (?:publicly )?(?:available|published|disclosed)|discussed directly/i;

/** Sentences in the evidence that state a limitation, with their chunk IDs (at most `max`). */
export function evidenceLimitations(evidence, max = 8) {
  const out = [];
  for (const item of evidence) {
    const chunk = item.metadata ?? item.chunk ?? item;
    const body = String(chunk.text ?? "").replace(/^[^\n]*\n\n/, ""); // drop the "Title > Section" header line
    for (const sentence of body.split(/(?<=[.!?؟])\s+|\n+/)) {
      if (LIMITATION_PATTERN.test(sentence)) out.push({ chunkId: chunk.chunkId, text: sentence.trim() });
      if (out.length >= max) return out;
    }
  }
  return out;
}
