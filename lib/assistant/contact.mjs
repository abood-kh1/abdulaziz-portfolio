// Trusted contact configuration. The only source of contact links the assistant may show: the language model never
// writes contact URLs. Values are the verified ones in knowledge/knowledge-base/15-contact.md (a test checks they match).
// The owner explicitly authorised sharing the email address and WhatsApp number.

export const CONTACT = Object.freeze({
  email: "aboodkh1313@gmail.com",
  whatsappNumber: "970567581412",
  linkedin: "https://www.linkedin.com/in/abdulaziz-khazendar-526285375",
  github: "https://github.com/abood-kh1",
});

const LABELS = {
  ar: { email: "البريد الإلكتروني", whatsapp: "واتساب", linkedin: "LinkedIn", github: "GitHub" },
  en: { email: "Email", whatsapp: "WhatsApp", linkedin: "LinkedIn", github: "GitHub" },
};

export const CONTACT_KINDS = ["email", "whatsapp", "linkedin", "github"];

/** Approved contact links, in a fixed order. `kinds` limits them (e.g. only email). */
export function contactLinks(language = "en", kinds = CONTACT_KINDS) {
  const l = LABELS[language] ?? LABELS.en;
  const all = {
    email: { kind: "email", label: l.email, text: CONTACT.email, href: `mailto:${CONTACT.email}` },
    whatsapp: { kind: "whatsapp", label: l.whatsapp, text: `+${CONTACT.whatsappNumber}`, href: `https://wa.me/${CONTACT.whatsappNumber}` },
    linkedin: { kind: "linkedin", label: l.linkedin, text: "Abdulaziz Khazendar", href: CONTACT.linkedin },
    github: { kind: "github", label: l.github, text: "github.com/abood-kh1", href: CONTACT.github },
  };
  return CONTACT_KINDS.filter((k) => kinds.includes(k)).map((k) => ({ ...all[k] }));
}

/** Markdown list of contact links (rendered by the frontend; hrefs are also returned structurally). */
export function contactMarkdown(links) {
  return links.map((x) => `- ${x.label}: [${x.text}](${x.href})`).join("\n");
}

const CONTACT_HREFS = new Set(contactLinks("en").map((x) => x.href));
export const isContactHref = (href) => CONTACT_HREFS.has(href);

/** Contact kinds a message asks for specifically; empty when it asks generally ("how can I contact him"). */
export function requestedContactKinds(normalized) {
  const kinds = [];
  if (/\b(e-?mail|mail)\b|ايميل|الايميل|بريد|البريد|ميل/.test(normalized)) kinds.push("email");
  if (/\b(whats ?app|phone|number|call)\b|واتس|واتساب|رقم|رقمه|تلفون|جوال|موبايل|اتصل/.test(normalized)) kinds.push("whatsapp");
  if (/\blinked ?in\b|لينكد|لينكدان|لينكدإن/.test(normalized)) kinds.push("linkedin");
  if (/\bgit ?hub\b|جيت ?هب|جيتهاب|غيت ?هب/.test(normalized)) kinds.push("github");
  return kinds;
}
