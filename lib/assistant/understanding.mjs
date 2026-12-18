// Deterministic query understanding: entities, concepts, intent and follow-up resolution. No model calls.

import { normalizeForMatch, stem, tokenize, withoutOwnerName } from "./text.mjs";
import { CONCEPTS, ENTITIES, MULTI_PROJECT_MARKERS, REFERENCE_MARKERS } from "./terminology.mjs";
import { detectQueryLanguage, prepareQuery } from "./query.mjs";

/** Normalised and stemmed forms of a phrase, padded for whole-word matching. */
const forms = (phrase) => {
  const n = normalizeForMatch(phrase);
  return [` ${n} `, ` ${n.split(" ").map(stem).join(" ")} `];
};
const compile = (list, key) => list.map((x) => ({ ...x, _forms: x[key].flatMap(forms) }));
const ENTITY_FORMS = compile(ENTITIES, "aliases");
const CONCEPT_FORMS = compile(CONCEPTS, "terms");
const MULTI_FORMS = MULTI_PROJECT_MARKERS.flatMap(forms);
const REFERENCE_FORMS = REFERENCE_MARKERS.flatMap(forms);

/** Both the normalised and the stemmed form of a text, padded. */
function haystacks(text) {
  const n = normalizeForMatch(text);
  return [` ${n} `, ` ${n.split(" ").map(stem).join(" ")} `];
}
const contains = (hay, patterns) => patterns.some((p) => hay.some((h) => h.includes(p)));

export function findEntities(text) {
  const hay = haystacks(text);
  return ENTITY_FORMS.filter((e) => contains(hay, e._forms)).map(({ _forms, ...e }) => e);
}

export function findConcepts(text) {
  const hay = haystacks(text);
  return CONCEPT_FORMS.filter((c) => contains(hay, c._forms)).map(({ _forms, ...c }) => c);
}

/**
 * Analyses a query and optional previous turns.
 * - Entities named in the query are its subject. With none, and a word that points back ("it", "فيه"),
 *   the entities of the latest earlier user turn that named one are carried over (a follow-up).
 * - A query that names its own entity is a topic change: nothing is carried over.
 * - `embeddingText` is the readable text that gets embedded: the query without the owner's name (which every
 *   document shares), prefixed with a carried-over subject, and followed by an English gloss of matched concepts.
 * - `lexicalTerms` are weighted search terms for BM25.
 */
export function analyzeQuery(query, previous = [], { gloss = true, stripOwner = true, carryEntities = true } = {}) {
  const base = prepareQuery(query, []); // validation + NFC/whitespace normalisation (throws on empty/invalid)
  const text = base.query;
  const hay = haystacks(text);

  const ownEntities = findEntities(text);
  const concepts = findConcepts(text);
  const priorUserTurns = (Array.isArray(previous) ? previous : []).filter((t) => t?.role === "user" && typeof t.content === "string").reverse();

  let carried = [];
  const refersBack = contains(hay, REFERENCE_FORMS);
  if (carryEntities && !ownEntities.length && priorUserTurns.length && refersBack) {
    for (const t of priorUserTurns) {
      const e = findEntities(t.content);
      if (e.length) {
        carried = e;
        break;
      }
    }
  }
  const entities = ownEntities.length ? ownEntities : carried;
  const multiProject = contains(hay, MULTI_FORMS) || ownEntities.length > 1;

  let intent = "general";
  if (multiProject) intent = "multi_project";
  else if (carried.length) intent = "follow_up";
  else if (entities.length) intent = "project";

  const core = stripOwner ? withoutOwnerName(text) ?? text : text;
  const subject = carried.length ? `${carried.map((e) => e.name).join(", ")}: ` : "";
  const glossTerms = gloss ? [...new Set(concepts.flatMap((c) => c.expand).filter((t) => /^[a-z]/.test(t)))] : [];
  const embeddingText = `${subject}${core}${glossTerms.length ? ` (${glossTerms.join(", ")})` : ""}`;

  const { content } = tokenize(text);
  const weights = new Map();
  const put = (term, w) => weights.set(term, Math.max(weights.get(term) ?? 0, w));
  for (const t of content) put(t, 1);
  for (const c of concepts) for (const t of c.expand) for (const s of tokenize(t).content) put(s, 0.6);
  for (const e of carried) for (const a of [e.name, ...e.aliases]) for (const s of tokenize(a).content) put(s, 0.8);

  return {
    original: query,
    query: text,
    normalized: normalizeForMatch(text),
    language: detectQueryLanguage(text),
    contentTokens: content,
    entities,
    ownEntities,
    carriedEntities: carried,
    concepts: concepts.map((c) => c.id),
    intent,
    multiProject,
    isFollowUp: carried.length > 0,
    topicChange: ownEntities.length > 0 && priorUserTurns.some((t) => findEntities(t.content).some((e) => !ownEntities.find((o) => o.id === e.id))),
    embeddingText,
    lexicalTerms: [...weights].map(([term, weight]) => ({ term, weight })),
  };
}
