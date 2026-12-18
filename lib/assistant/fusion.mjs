// Reciprocal Rank Fusion: combines rankings by position, so cosine and BM25 scores never need calibrating
// against each other.

export const RRF_K = 60;

/**
 * @param {{ name: string, items: { chunk: { chunkId: string }, rank: number }[], weight?: number }[]} lists
 * @returns fused items, best first: { chunk, fused, rank, ranks: { [listName]: rank } }
 * Ties are broken by the best individual rank, then chunk id, so the order is deterministic.
 */
export function reciprocalRankFusion(lists, k = RRF_K) {
  const byId = new Map();
  for (const { name, items, weight = 1 } of lists) {
    for (const item of items) {
      const id = item.chunk.chunkId;
      const entry = byId.get(id) ?? { chunk: item.chunk, fused: 0, ranks: {} };
      entry.fused += weight / (k + item.rank);
      entry.ranks[name] = item.rank;
      byId.set(id, entry);
    }
  }
  const best = (e) => Math.min(...Object.values(e.ranks));
  return [...byId.values()]
    .sort((a, b) => b.fused - a.fused || best(a) - best(b) || (a.chunk.chunkId < b.chunk.chunkId ? -1 : 1))
    .map((e, i) => ({ ...e, rank: i + 1 }));
}
