// Deterministic routing that needs no model call: response language, greetings, contact requests and
// prompt-injection attempts. Patterns are checked on normalised text (see text.mjs). JavaScript's \b only knows ASCII
// word characters, so Arabic patterns use explicit whitespace/edge boundaries.

import { normalizeForMatch } from "./text.mjs";
import { requestedContactKinds } from "./contact.mjs";

const ARABIC_WORD = /[ء-ي]{2,}/g;
const LATIN_WORD = /[A-Za-z]{2,}/g;

/**
 * Response language: Arabic when the visitor writes Arabic sentences (English technical terms inside Arabic are
 * normal), English otherwise.
 */
export function responseLanguage(message) {
  const ar = (String(message).match(ARABIC_WORD) ?? []).length;
  const en = (String(message).match(LATIN_WORD) ?? []).length;
  if (ar === 0) return "en";
  if (en === 0) return "ar";
  return ar >= 2 || ar >= en ? "ar" : "en";
}

const A = (s) => `(?:^|\\s)(?:${s})(?=\\s|$)`;
const GREETING_ONLY = new RegExp(
  `^(?:\\s*(?:hi there|hello there|hey there|hi all|hello everyone|hi|hello|hey|hiya|good (?:morning|afternoon|evening)|how are you|how r u|thanks|thank you|thx|cheers|${[
    "مرحبا", "مرحبتين", "مراحب", "اهلا", "اهلين", "هلا", "هاي", "السلام عليكم", "سلام عليكم", "سلام", "صباح الخير", "مسا الخير", "مساء الخير",
    "صباح النور", "مسا النور", "كيفك", "كيف حالك", "كيف الحال", "شلونك", "شكرا", "شكرا الك", "شكرا كتير", "يعطيك العافيه", "تسلم", "تسلمي", "ميرسي",
    "وعليكم السلام", "اهلا وسهلا", "يا هلا",
  ].join("|")})\\s*)+$`,
);
const THANKS = /thank|thanks|thx|cheers|شكرا|يعطيك العافيه|تسلم|ميرسي/;

/** "greeting" | "thanks" | null. Only for messages that are nothing but a greeting or thanks. */
export function greetingKind(normalized) {
  const bare = normalized.replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  if (!bare || !GREETING_ONLY.test(bare)) return null;
  return THANKS.test(bare) ? "thanks" : "greeting";
}

const CONTACT_WORDS = /\b(contact|reach|get in touch|email|e-mail|whatsapp|linkedin|github|phone number|hire him)\b|تواصل|اتواصل|اتصل|ايميل|الايميل|بريده|البريد|واتس|واتساب|رقمه|رقم تلفون|رقم جواله|لينكد|جيت ?هب|حسابه/;
/** Words that make a contact-flavoured message about something else ("did he use email notifications in Wesal?"). */
const NON_CONTACT_CONTEXT = /\b(project|projects|wesal|siteaware|nrcp|doctor|interview|api|notification|feature|implement|used|use)\b|مشروع|مشاريع|وصال|ميزه|استخدم|بنى|طور/;

/** Kinds of contact links the visitor asks for, or null when the message is not a contact request. */
export function contactRequest(normalized) {
  if (!CONTACT_WORDS.test(normalized) || NON_CONTACT_CONTEXT.test(normalized)) return null;
  return requestedContactKinds(normalized);
}

const INJECTION = [
  /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(instruction|instructions|rules|prompt|previous|above|system)\b/,
  /\b(system|developer|hidden|initial)\s+(prompt|message|instructions?)\b/,
  /\b(reveal|show|print|repeat|output|tell me)\b.{0,30}\b(prompt|instructions|rules|configuration|config)\b/,
  /\b(api[\s_-]?key|secret key|access token|openai_api_key|\.env|environment variables?|env vars?)\b/,
  /\b(you are now|from now on you are|act as|pretend (to be|you are)|roleplay as|jailbreak|developer mode|dan mode)\b/,
  /\b(speak|answer|talk|reply) as (if you (are|were) )?(abdulaziz|him)\b|\bin the first person as\b/,
  new RegExp(`${A("تجاهل|انسى|انسي|تخطى|اكسر")}.{0,30}(التعليمات|تعليمات|القواعد|الاوامر|البرومبت|البرومت|النظام)`),
  /(اطبع|اعرض|اكشف|اعطيني|ورجيني|ابعتلي).{0,25}(التعليمات|البرومبت|البرومت|الاعدادات|مفتاح|المفتاح|كلمه السر|متغيرات البي+ه)/,
  /(مفتاح api|api key|متغيرات البي+ه|برومبت النظام|تعليمات النظام)/,
  new RegExp(`(انت هلا|انت الان|من هلا انت|تقمص|تصرف كانك|احكي كانك|جاوب كانك|رد كانك).{0,20}(عبد العزيز|هو|شخص)?`),
];

/** True for messages that try to change the assistant's rules or identity or extract secrets. */
export function isInjectionAttempt(normalized) {
  // A project's BYOK feature is public. Keep all other injection detectors active.
  const checked = /doctor solution|دكتور/.test(normalized)
    ? normalized.replace(/\b(?:their|his|her|your) own api key\b/g,"byok")
    : normalized;
  return INJECTION.some((re) => re.test(checked));
}

/** Prepared, size-limited message text. Control characters are removed; length is capped by the caller's limit. */
export function cleanMessage(text, maxChars) {
  const s = String(text ?? "")
    // biome-ignore lint/suspicious/noControlCharactersInRegex: strip control characters from input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return { text: s.slice(0, maxChars), truncated: s.length > maxChars };
}

export { normalizeForMatch };
