// In-memory BM25 over the indexed chunks (Arabic, English and mixed). Built once per loaded index.

import { tokenize } from "./text.mjs";

export const BM25_DEFAULTS = Object.freeze({ k1: 1.2, b: 0.75 });

/**
 * Builds a BM25 index from prepared index entries ({ chunk }). Each chunk is indexed by its document title,
 * section heading and text (the text already starts with "title > section").
 */
export function buildLexicalIndex(entries, { k1, b } = BM25_DEFAULTS) {
  const docs = entries.map((e) => {
    const tf = new Map();
    const { content } = tokenize(`${e.chunk.title}\n${e.chunk.text}`);
    for (const t of content) tf.set(t, (tf.get(t) ?? 0) + 1);
    return { chunk: e.chunk, tf, length: content.length };
  });
  const df = new Map();
  for (const d of docs) for (const t of d.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const avgLength = docs.reduce((n, d) => n + d.length, 0) / (docs.length || 1);
  const N = docs.length;
  const idf = (t) => {
    const n = df.get(t) ?? 0;
    return n ? Math.log(1 + (N - n + 0.5) / (n + 0.5)) : 0;
  };
  return { docs, df, idf, avgLength, N, k1, b, has: (t) => df.has(t) };
}

/**
 * Scores chunks for weighted query terms ([{ term, weight }]). Returns matches only, best first, with 1-based
 * ranks and the matched terms. Ties keep index order.
 */
export function searchLexical(lex, terms) {
  const { docs, idf, avgLength, k1, b } = lex;
  const scored = [];
  docs.forEach((d, i) => {
    let score = 0;
    const matched = [];
    for (const { term, weight } of terms) {
      const f = d.tf.get(term);
      if (!f) continue;
      score += weight * idf(term) * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.length) / avgLength)));
      matched.push(term);
    }
    if (score > 0) scored.push({ chunk: d.chunk, score, matched, order: i });
  });
  scored.sort((x, y) => y.score - x.score || x.order - y.order);
  return scored.map((s, i) => ({ chunk: s.chunk, score: s.score, matched: s.matched, rank: i + 1 }));
}

/** Share of the query's content terms (weight 1) that occur anywhere in the corpus. */
export function termCoverage(lex, terms) {
  const own = terms.filter((t) => t.weight >= 1);
  if (!own.length) return 0;
  return own.filter((t) => lex.has(t.term)).length / own.length;
}
