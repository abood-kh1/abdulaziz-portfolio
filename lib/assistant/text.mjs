// Deterministic text normalisation and tokenisation for Arabic, English and mixed text.
// Used for lexical matching only: the original query is always kept alongside, and embeddings see readable text.

/** Arabic diacritics (harakat, tanween, shadda, sukun, superscript alef, Quranic marks). */
const DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g;
const TATWEEL = /ـ/g;
const ARABIC_LETTER = /[ء-ي]/;

/** Technical spellings whose punctuation carries meaning; rewritten before punctuation is dropped. */
const TECH_FORMS = [
  [/\bc#/g, " csharp "],
  [/\basp\.net\b/g, " aspnet "],
  [/(^|[^a-z])\.net\b/g, "$1 dotnet "],
  [/\bnext\.js\b/g, " nextjs "],
  [/\bnode\.js\b/g, " nodejs "],
  [/\bdr\./g, " dr "],
  [/\breal[- ]time\b/g, " realtime "],
  [/\be-?mail\b/g, " email "],
];

/**
 * Normalises for matching: NFKC, lower case, Arabic diacritics and tatweel removed, alef/hamza/ya/ta-marbuta
 * variants unified, Arabic-Indic digits to ASCII, punctuation to spaces.
 */
export function normalizeForMatch(text) {
  let s = String(text).normalize("NFKC").toLowerCase();
  s = s.replace(DIACRITICS, "").replace(TATWEEL, "");
  s = s.replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه").replace(/ؤ/g, "و").replace(/ئ/g, "ي");
  s = s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  for (const [re, to] of TECH_FORMS) s = s.replace(re, to);
  return s.replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
}

/** Definite-article prefixes (with an optional attached conjunction or preposition), longest first. */
const AR_ARTICLE = /^(وبال|وال|بال|كال|فال|لل|ال)(?=[ء-ي]{2,})/;
/**
 * Multi-letter attached pronoun suffixes (their/her/your/our). The single-letter "ه" (his) is NOT stripped:
 * after normalisation it is indistinguishable from ta marbuta (برمجة → برمجه), and stripping it changes meaning.
 */
const AR_PRONOUN = /(هما|هم|ها|كم|نا)$/;

/**
 * Light Arabic stem: removes a definite article (and a conjunction/preposition attached to it) and one pronoun suffix.
 * Deliberately does not strip a bare و/ب/ل prefix, because many words begin with those letters (وصال, برمجه).
 */
export function arabicLightStem(token) {
  let t = token.replace(AR_ARTICLE, "");
  if (t.length >= 5 && AR_PRONOUN.test(t)) t = t.replace(AR_PRONOUN, "");
  return t;
}

/** Light English stem: plural -s/-es/-ies only. */
export function englishLightStem(token) {
  if (token.length > 4 && token.endsWith("ies")) return `${token.slice(0, -3)}y`;
  if (token.length > 4 && /(ches|shes|sses|xes)$/.test(token)) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith("s") && !/(ss|us|is)$/.test(token)) return token.slice(0, -1);
  return token;
}

export const stem = (token) => (ARABIC_LETTER.test(token) ? arabicLightStem(token) : englishLightStem(token));

/** English and Arabic (Modern Standard and Palestinian colloquial) function words, in normalised form. */
const STOPWORDS_RAW = `
a an the and or but of in on at to for from by with about as into than then so if is are was were be been being am
do does did done has have had having can could will would should may might must shall what which who whom whose
when where why how this that these those it its it's there here i me my we our you your they them their he him his
she her hers any some all each every more most other such no not only own same too very just also tell show give
please list explain describe know want need like get got used use using does did now
ما ماذا من مين متي امتي ايمتي اين وين فين كيف كيفاش ليش لماذا هل شو ايش اش قديش كم اي ايه
في على عن الى الي مع من حتي بين عند عشان علشان لان لانه ل ب ك و ف او ام ثم بس كمان كذلك ايضا
هو هي هم هن انت انتم انا نحن احنا هاد هاي هدول هذا هذه هذي ذلك تلك هؤلاء اللي الذي التي الذين
فيه فيها فيهم له لها لهم عنه عنها منه منها معه معها كان كانت يكون تكون كانو كانوا صار
طيب يعني بدي بدك قول احكيلي احكي خبرني اعطيني اعرف ممكن لو سمحت حدا اشي شي ال
`;
export const STOPWORDS = new Set(STOPWORDS_RAW.split(/\s+/).filter(Boolean).map((w) => normalizeForMatch(w)));

/** Every document is about the portfolio owner, so his name has no retrieval value and is not a search term. */
export const OWNER_NAME_TOKENS = new Set(["abdulaziz", "abdulaziaz", "alkhazendar", "khazendar", "al", "abood", "عبد", "عبدالعزيز", "العزيز", "عزيز", "الخزندار", "خزندار"].map((w) => normalizeForMatch(w)));

/**
 * Tokenises normalised text. Returns { all, content }: `all` keeps every stemmed token; `content` drops stopwords
 * and the owner's name and is what lexical scoring uses.
 */
export function tokenize(text) {
  const all = [];
  const content = [];
  for (const raw of normalizeForMatch(text).split(" ")) {
    if (!raw) continue;
    const t = stem(raw);
    all.push(t);
    if (!STOPWORDS.has(raw) && !STOPWORDS.has(t) && !OWNER_NAME_TOKENS.has(raw) && !OWNER_NAME_TOKENS.has(t) && t.length > 1) content.push(t);
  }
  return { all, content };
}

/** Readable form of a query with the owner's name removed, for embedding. Returns null if nothing meaningful remains. */
export function withoutOwnerName(text) {
  const stripped = String(text)
    .replace(/\b(abdulaziz|abdulaziaz|abdul[- ]aziz)\s*(al[- ]?khazendar|khazendar)?('s)?\b/gi, " ")
    .replace(/(عبد\s*العزيز|عبدالعزيز)(\s*ال?خزندار)?/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return tokenize(stripped).content.length ? stripped : null;
}
