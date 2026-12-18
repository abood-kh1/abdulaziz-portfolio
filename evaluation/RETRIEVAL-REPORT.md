# Retrieval engine improvement: hybrid retrieval, Arabic support, relevance gating and evaluation

Date: 2026-12-18. Scope: retrieval only. This work adds no answer generation, changes no UI, uses the same embedding model and keeps the same index file.

## 1. Executive summary

Retrieval used to be semantic only, with a fixed top 8. It is now a hybrid pipeline:

- deterministic Arabic and English query processing, plus a small bilingual terminology map;
- BM25, run in parallel with the query embedding;
- fusion with Reciprocal Rank Fusion (RRF), plus an entity list and a multi-project list;
- context selection that does not fill every slot;
- a relevance gate with reason codes.

Results on the **held-out test split** (37 queries, never used for tuning):

| | Recall@5 | MRR | Out-of-scope accepted | In-scope rejected |
|---|---|---|---|---|
| Baseline | 72.8% | 0.559 | 100% | 0% |
| Hybrid | **91.1%** | **0.828** | **25%** (1 of 4) | **3.3%** (1 of 30) |

Overall:
- The recall target (≥85%) is met on the dev split, the test split and the whole set.
- The in-scope false-rejection target (<10%) is met.
- The out-of-scope false-acceptance target (<10%) is **not** met on the held-out split: one of 4 queries (a general machine-learning question) is accepted. Over all 9 out-of-scope queries the rate is 11.1%.

The index is unchanged (same sha256), and so is the knowledge content.

**Decision: CONDITIONAL PASS** (see section 16).

## 2. Verified root causes

Each cause below was checked with probes against the real index (`text-embedding-3-small`).

1. **Vocabulary mismatch.** Neither "double booking" nor "مزدوج" appears anywhere in the corpus. The corpus says overlap, conflict, concurrency and "منع التعارض بالتزامن". Semantic retrieval alone could not bridge this.
2. **The owner's name dominated short query embeddings.** "عبد العزيز" / "Abdulaziz" appears in every document, so it adds no signal, yet it pulls the embedding towards profile and contact chunks.
   - Wesal booking chunk 06#04: rank #13 with the name, #1 without it.
   - The English "How did Abdulaziz handle the double booking problem?" put 06#04 at #76.
3. **Arabic coverage of the corpus is thin.** Each document has only a short Arabic summary, plus the bilingual FAQ. Arabic queries therefore matched FAQ and summary chunks rather than the detailed English sections. Formal forms such as "قاعدة البيانات" do not occur; the corpus has "قواعد البيانات".
4. **Multi-project questions.** For "which projects used AI", the evidence specific to each project sat at semantic ranks 37–129, below generic AI chunks. Wesal's AI evidence is a single sentence (06#05).
5. **Follow-ups.** The old engine pasted the previous question into the query text, which blurred the subject. For case E this put the Wesal DB chunk at #8; prefixing the subject in English and adding a "database" gloss puts it at #3.
6. **No relevance decision.** The old engine always returned 8 chunks, including for "ما هي عاصمة اليابان" (top cosine 0.112).
7. **Latency is the network, not the code.** The embedding API call takes 1–8 s. All local stages together take about 1 ms.

Hypotheses that were not verified are not counted as causes.

## 3. Original architecture

Phase 5A:

1. Concatenate the previous turn with the query.
2. One embedding call.
3. Rank all 139 chunks by cosine similarity.
4. Take the top 12 candidates.
5. Select the final 8, with at most 2 FAQ chunks and at most 3 per document, using FAQ → canonical expansion.

There was no lexical signal, no relevance decision and no caching. The context was always filled when candidates existed.

## 4. Updated architecture

`retrieveEvidence()` in `lib/assistant/pipeline.mjs` runs these steps:

1. **Understanding** (`understanding.mjs`, `text.mjs`, `terminology.mjs`):
   - normalization: diacritics, alef/ya/ta marbuta variants, digits, technical spellings;
   - light stemming and stopwords (MSA and colloquial);
   - entity and concept detection;
   - intent: project, multi_project, follow_up or general.
   - A follow-up inherits the previous project only when it names no project of its own and uses a reference word ("فيه", "it").
   - The embedding text is: optional carried subject + the query without the owner's name + an English gloss of the detected concepts.
2. **Parallel retrieval.** The embedding request starts first; BM25 (`lexical.mjs`) runs while it is in flight.
3. **Fusion** (`fusion.mjs`). RRF (k = 60) over four lists:
   - semantic;
   - BM25;
   - an entity list (chunks of named or carried projects);
   - for multi-project questions, a project list collapsed to one chunk per document.
4. **Selection** (`selection.mjs`):
   - a relevance floor: a chunk far below the top semantic score is dropped unless BM25 also matched it;
   - canonical chunks before FAQ chunks;
   - FAQ cap and duplicate removal;
   - a named project may use 4 sections;
   - multi-project questions are filled round-robin across documents;
   - FAQ → canonical expansion;
   - exclusions are reported with reasons.
5. **Gate** (`gate.mjs`). Signals:
   - top semantic score;
   - term coverage;
   - agreement between the semantic and lexical retrievers;
   - entity and concept matches;
   - owner reference.

   It outputs `sufficient`, `weak` or `insufficient`, plus `in_scope`, `out_of_scope` or `uncertain`, plus reason codes:
   NO_CANDIDATES, NO_CANONICAL_EVIDENCE, NO_DOMAIN_TERMS, LOW_TERM_COVERAGE, LOW_SEMANTIC_SIMILARITY, RETRIEVERS_DISAGREE, EMBEDDING_UNAVAILABLE, EMBEDDING_TIMEOUT.

   For `insufficient`, the evidence list is empty; candidates appear only as `withheld`.
6. **Resilience:**
   - one reused OpenAI client: timeout 8 s, 1 retry;
   - an in-memory LRU+TTL cache (500 entries, 10 minutes). Keys are sha256 hashes of model, dimensions and text, so no raw query text is stored. Failures are never cached, and identical in-flight requests share one call;
   - if the embedding call fails, retrieval falls back to BM25 (`lexical_fallback`, at most `weak`).

Modes `semantic`, `lexical` and `hybrid` are selectable (`config.mode`). All settings live in `config.mjs`.

## 5. Files

**New**
- `lib/assistant/`: `text.mjs`, `terminology.mjs`, `understanding.mjs`, `lexical.mjs`, `fusion.mjs`, `selection.mjs`, `gate.mjs`, `pipeline.mjs`, `embedding-cache.mjs`, `config.mjs`
- `scripts/evaluate.mjs`, `scripts/lib/eval-metrics.mjs`, `scripts/lib/eval-variants.mjs`
- `evaluation/retrieval-eval.jsonl`: 78 queries (dev 41, test 37)
- `evaluation/results/`: `baseline.json`, `test-final.json`, `all-final.json`
- `scripts/test/hybrid.test.mjs`: 36 tests

**Changed**
- `lib/assistant/server.ts`: new pipeline, reused client, cache.
- `lib/assistant/query-embedding.mjs`: timeout flag.
- `scripts/search.mjs`: `--mode`, `--debug`, `--repeat`; earlier flags and JSON fields are kept.
- `scripts/test/retrieval.test.mjs`: one expectation changed. The previous turn is no longer pasted into a query that names its own project.
- `package.json`: `kb:evaluate`.
- `.gitignore`: `evaluation/.cache/`.

**Unchanged**
- `knowledge/**`
- `lib/assistant/index.json`
- the legacy `ranking.mjs`, `retrieve.mjs` and `query.mjs` (kept as the baseline).

## 6. Decisions and trade-offs

- **BM25 in plain JavaScript** instead of a search library. With 139 chunks it takes under 1 ms, and it adds no dependency.
- **RRF** instead of combining scores. Cosine and BM25 scores are on different scales; RRF needs no calibration and gives deterministic tie-breaks.
- **A small terminology map** of about 26 concepts. Every expansion term is checked by a test to exist in the corpus. The map translates vocabulary; it does not encode answers.
  - Example: "work" expands to position/employment, not to the employer's name. An earlier version did include the name, and it was removed because it presupposed the answer.
- **Removing the owner's name before embedding** (ablation: MRR 0.812 → 0.802 when kept). The name stays in BM25 and in the gate's owner-reference signal.
- **Gate thresholds depend on context**, not one global cosine cut-off:
  - a query with domain terms passes;
  - a query without them needs semantic ≥ 0.30 and coverage ≥ 0.5, or an owner reference with semantic ≥ 0.22.
- **Not filling every slot.** The floor raised context precision from 61.5 to 64.8 on dev, at no cost to recall.
- **Tried and dropped** because they showed no measurable gain: projects-first ordering and a larger candidate pool for multi-project questions.
- **Two defects found and fixed while writing tests:**
  - the stemmer removed a final "ه", which after normalization is the same character as ta marbuta (برمجة → برمج);
  - the multi-project trim removed a document's only chunk before another document's second chunk.

## 7. Baseline vs improved

| Split | Variant | R@3 | R@5 | R@8 | P@5 | MRR | nDCG@8 | ctxCov | ctxPrec | ctx size | OOS-FA | inFR |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| dev (41) | baseline | 59.6 | 73.2 | 76.3 | 67.3 | 0.482 | 0.560 | 77.8 | 53.2 | 6.9 | 100 | 0 |
| dev (41) | hybrid | 91.9 | 93.9 | 95.5 | 84.8 | 0.812 | 0.759 | 96.0 | 64.8 | 7.5 | 0 | 0 |
| **test (37, held out)** | baseline | 65.6 | 72.8 | 82.2 | 71.3 | 0.559 | 0.593 | 82.2 | 60.4 | 6.7 | 100 | 0 |
| **test (37, held out)** | **hybrid** | **87.2** | **91.1** | **92.2** | **84.0** | **0.828** | **0.773** | **90.0** | 64.2 | 7.4 | **25.0** | **3.3** |
| all (78) | baseline | 62.4 | 73.0 | 79.1 | 69.2 | 0.519 | 0.576 | 79.9 | 56.6 | 6.8 | 100 | 0 |
| all (78) | hybrid | 89.7 | 92.6 | 93.9 | 84.4 | 0.819 | 0.766 | 93.1 | 64.5 | 7.5 | 11.1 | 1.6 |

Column definitions:
- **R@K**: share of the required evidence groups found in the top K.
- **ctxCov / ctxPrec**: the same measured on the selected context.
- **OOS-FA**: out-of-scope queries that still received usable context.
- **inFR**: answerable queries rejected as insufficient.

Multi-document coverage (all expected projects present in the context), on the whole set: baseline 50.0%, hybrid 58.3%.

## 8. Semantic vs lexical vs hybrid

The same pipeline was run with each mode. All 78 queries:

| Mode | R@5 | MRR | nDCG@8 | ctxPrec | multi-project R@5 |
|---|---|---|---|---|---|
| semantic | 82.5 | 0.614 | 0.648 | 70.4 | 41.7 |
| lexical | 86.2 | 0.682 | 0.646 | 56.7 | 52.8 |
| hybrid | 92.6 | 0.819 | 0.766 | 64.5 | 77.8 |

On the held-out split: semantic R@5 80.6, lexical 80.6, hybrid 91.1. Hybrid is best on every recall and ranking metric. Semantic-only has the highest context precision.

Ablations of hybrid on dev (R@5 / MRR):

| Ablation | R@5 | MRR |
|---|---|---|
| full hybrid | 93.9 | 0.812 |
| raw query (no preprocessing) | 90.9 | 0.715 |
| no gloss | 93.9 | 0.734 |
| keep owner name | 92.9 | 0.802 |
| no follow-up carry (inFR 3.0) | 90.9 | 0.799 |
| no intent list | 89.9 | 0.760 |
| no gate (OOS-FA 100) | 93.9 | 0.812 |

## 9. Arabic vs English (all 78 queries)

| Variant | Arabic R@5 / MRR | English R@5 / MRR | Mixed R@5 / MRR |
|---|---|---|---|
| baseline | 56.7 / 0.428 | 87.0 / 0.577 | 66.7 / 0.583 |
| hybrid | **88.0 / 0.760** | **97.9 / 0.875** | 83.3 / 0.771 |

The gap between Arabic and English recall narrowed from 30 points to 10. Arabic is still weaker, because the Arabic text in the corpus is mostly summaries.

## 10. The five reported queries, before and after

| Case | Query | Baseline | Hybrid |
|---|---|---|---|
| A (R01) | What is SiteAware? | R@5 1.0; top FAQ q33 | R@5 1.0; top semantic score unchanged at 0.639; top 2 are SiteAware canonical sections. No regression. |
| B (R03) | كيف تعامل عبد العزيز مع مشكلة الحجز المزدوج؟ | R@5 0; top: contact, FAQ | R@5 1.0; **#1 06-wesal#04 booking**, #2 06-wesal#06 contributions |
| C (R21) | ما المشاريع التي استخدم فيها عبد العزيز الذكاء الاصطناعي؟ | R@5 0; generic FAQ | R@5 0.33, context coverage 0.67: SiteAware, mobile apps and Doctor Solution evidence. **Wesal's single AI sentence is still missing.** |
| D (R70) | ما هي عاصمة اليابان | 8 chunks, "sufficient" | **insufficient / out_of_scope, 0 chunks**. Reasons: NO_DOMAIN_TERMS, LOW_TERM_COVERAGE, LOW_SEMANTIC_SIMILARITY |
| E (R51) | شو قاعدة البيانات المستخدمة فيه؟ (after "احكيلي عن مشروع وصال") | R@5 0 | R@5 1.0; 06-wesal#03 stack in the top 3; all top 3 are Wesal |

## 11. Latency (cold vs warm)

Measured with real calls on this machine's network.

| Measurement | Result |
|---|---|
| Embedding API, cold (dev 41 queries, `--live`) | median 2018 ms, p95 4933 ms |
| Embedding API, cold (test 68 calls) | median 1990 ms, p95 4047 ms |
| Embedding API, baseline run (78 calls) | median 982 ms, p95 5272 ms |
| New client per call vs reused client (8 calls each) | first call 7870 ms vs 937 ms; medians about 3.0 s for both |
| `kb:search --repeat 3`, SiteAware | cold 3753 ms → warm 2.5 ms, 1.2 ms (cache hit) |
| `kb:search --repeat 3`, case B | cold 2788 ms → warm 3.7 ms, 1.7 ms (cache hit) |
| Local stages (preprocess + BM25 + cosine + fusion + selection + gate) | median 1.1 ms, p95 2.5 ms |

Interpretation:
- Reusing the client saves the TLS/connection set-up on the first request (one sample; it varies). It does not change the API's own variance.
- The cache makes repeated questions take about 2 ms. Cold-query latency is set by the provider and cannot be reduced further in code; the 8 s timeout and the BM25 fallback cap the worst case.

## 12. Tests and build

| Check | Result |
|---|---|
| `npm run kb:test` | **83/83 pass**: 19 embedding, 28 legacy retrieval, 36 hybrid. Mocked or offline only; no API calls. |
| `npx tsc --noEmit -p .` | pass |
| `npm run build` | pass (/, /ar, /_not-found static) |
| `npm run kb:verify` | PASS (16 documents, manifest hashes, 60 FAQ, 32 holdout) |

## 13. Index hashes

| | sha256 of `lib/assistant/index.json` |
|---|---|
| Before | `25e28de2c8fdca834aa72262d0f309e9ef9519cf9d17ce1cebdcf2c87834ddb1` |
| After | `25e28de2c8fdca834aa72262d0f309e9ef9519cf9d17ce1cebdcf2c87834ddb1` (identical) |

`knowledge/` has no diff.

## 14. Limitations and failure cases (held-out and dev)

- **R77** "Explain how transformer models work in machine learning": accepted (semantic 0.33, coverage 0.6, AI concept). This general-knowledge question shares the portfolio's vocabulary. It is the only held-out out-of-scope query accepted. Answer generation must still refuse general tutorials.
- **Unsupported questions about the owner**: 3 of 6 are judged `sufficient`, because related evidence exists even though the asked-for fact does not:
  - R65 salary: the contact chunk says pay requires direct discussion;
  - R66 SiteAware active users;
  - R67 freelance client name.

  Retrieval cannot decide that an answer is absent. **The answer-generation phase must refuse when the evidence does not state the fact.** This matters for the no-invented-metrics and no-invented-client-names rule.
- **Multi-project (Case C/R21, R22, R23)**: Wesal's AI evidence is a single sentence inside the messaging section. It is still missed. Fully complete multi-project context: 58.3%.
- **R61** "احكيلي عنه" with no previous turn: rejected. Arguably correct, but it counts as a false rejection.
- **R63** "شو أهم مشاريعه؟": evidence is mainly FAQ/summary (R@5 0).
- **R32**: R@5 0 although its context coverage is 1.0. It is a ranking problem only.
- **Small evaluation set** (37 held-out queries; 4 out of scope and 3 unsupported). Rates on those subsets move in steps of 25–33 points.
- **Possible knowledge improvement** (needs approval; not done): fuller Arabic text per project section, and a clearer statement of Wesal's AI role. Either would help Arabic and multi-project recall more than further retrieval tuning.

## 15. Manual verification

```powershell
npm run kb:test
npm run kb:evaluate
npm run kb:evaluate -- --split test --variants baseline,semantic,lexical,hybrid --verbose
npm run kb:search -- "كيف تعامل عبد العزيز مع مشكلة الحجز المزدوج؟" --debug
npm run kb:search -- "شو قاعدة البيانات المستخدمة فيه؟" --previous "احكيلي عن مشروع وصال" --debug
npm run kb:search -- "ما هي عاصمة اليابان" --debug
npm run kb:search -- "What is SiteAware?" --mode semantic --repeat 3
npm run kb:search -- "Wesal booking" --mode lexical
npm run kb:verify
```

Notes:
- `kb:evaluate` uses cached embeddings in `evaluation/.cache/`. Add `--live` to time real requests, or `--offline` to forbid API calls.
- `kb:search` in semantic or hybrid mode makes one paid call per new query (about $0.0000003).

## 16. Readiness decision: **CONDITIONAL PASS**

Met:
- Tests, typecheck and build pass.
- Double booking: Wesal evidence at #1.
- SiteAware shows no regression.
- The follow-up DB question works.
- Japan's capital returns no context.
- Held-out R@5 is 91.1% (target ≥ 85).
- In-scope false rejection is 3.3% (target < 10).
- Hybrid beats the baseline on held-out data on every recall and ranking metric.
- The index and knowledge are unchanged.

Conditions:
1. Held-out out-of-scope false acceptance is 25% (1 of 4; 11.1% over all 9), above the 10% target.
2. 3 of 6 unsupported questions get `sufficient` evidence.
3. The Arabic AI-projects question gets specific evidence for 2 of 3 expected projects; Wesal's is missing.

Conditions 1 and 2 must be covered by an evidence-grounded refusal in the answer-generation phase. Condition 3 would most cheaply be fixed by an approved knowledge edit, not by retrieval rules.
