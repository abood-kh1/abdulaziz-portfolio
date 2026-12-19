// Trusted project links. When an answer is about one project, the assistant adds two links that never come from the
// model: the project's card in the portfolio (an in-page anchor) and, where the owner published one, its live demo or
// source code. Anchors are the card ids in components/Projects.tsx (`project-<id from data/content.ts>`); public URLs
// are the ones shown on the cards or in the knowledge base. `npm run kb:test` checks both.

/** Keyed by entity id from terminology.mjs. */
export const PROJECT_LINKS = Object.freeze({
  siteaware: { anchor: "project-siteaware", name: "SiteAware" },
  wesal: { anchor: "project-wesal", name: { en: "Wesal", ar: "وصال" }, demo: "https://wesal-platform-alpha.vercel.app/" },
  mabrouk: { anchor: "project-wesal", name: { en: "Wesal", ar: "وصال" }, demo: "https://wesal-platform-alpha.vercel.app/" },
  "doctor-solution": { anchor: "project-dr-solution", name: "Dr. Solution", demo: "https://dr-solution.onrender.com/" },
  "prompt-architect": { anchor: "project-agent-prompt-architect", name: "Agent Prompt Architect", source: "https://github.com/abood-kh1/Agent-Prompt-Architect" },
  interview: { anchor: "project-backend-interview-pass", name: "BackendInterviewPass" },
  nrcp: { anchor: "project-nrcp", name: "NRCP", source: "https://github.com/abood-kh1/NRCP" },
  // The Android apps are small cards under "More projects"; the anchor opens that list.
  mobile: { anchor: "more-projects", name: { en: "Android apps", ar: "تطبيقات أندرويد" } },
});

const LABELS = {
  en: { portfolio: "In the portfolio", demo: "Live demo", source: "Source code" },
  ar: { portfolio: "بالبورتفوليو", demo: "تجربة مباشرة", source: "الكود المصدري" },
};

const ANCHOR = /^#(?:project-[a-z0-9-]+|more-projects)$/;
const PUBLIC_URLS = new Set(Object.values(PROJECT_LINKS).flatMap((p) => [p.demo, p.source].filter(Boolean)));

/** True for a link this module builds (safe to send and to cache). */
export const isProjectLink = (link) =>
  (link?.kind === "portfolio" && ANCHOR.test(link.href)) || ((link?.kind === "website" || link?.kind === "github") && PUBLIC_URLS.has(link.href));

/**
 * Links for an answer about exactly one project; [] for none or several (a comparison has no single place to go).
 * @param {string[]} entityIds  entities of the (resolved) question
 */
export function projectLinks(entityIds, language = "en") {
  const ids = [...new Set((entityIds ?? []).filter((id) => PROJECT_LINKS[id]).map((id) => PROJECT_LINKS[id].anchor))];
  if (ids.length !== 1) return [];
  const p = Object.values(PROJECT_LINKS).find((x) => x.anchor === ids[0]);
  const L = LABELS[language] ?? LABELS.en;
  const name = typeof p.name === "string" ? p.name : (p.name[language] ?? p.name.en);
  const links = [{ kind: "portfolio", label: L.portfolio, text: name, href: `#${p.anchor}` }];
  if (p.demo) links.push({ kind: "website", label: L.demo, text: p.demo.replace(/^https:\/\//, "").replace(/\/$/, ""), href: p.demo });
  if (p.source) links.push({ kind: "github", label: L.source, text: p.source.replace(/^https:\/\//, ""), href: p.source });
  return links;
}
