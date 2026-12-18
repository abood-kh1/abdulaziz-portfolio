# Phase 5B — Knowledge base enhancement and retrieval readiness

Date: 2026-12-18. Branch: `feat/knowledge-base-enhancement`, from commit `3416055`. Nothing is committed or pushed.

Scope: knowledge content, chunk organisation, incremental embeddings, a new independent evaluation set, the evidence-sufficiency boundary and one verified gate defect. No answer generation and no UI change. The embedding model is unchanged.

**Status: CONDITIONAL PASS** (section 12).

## 1. Knowledge audit findings

All 15 canonical documents and the 60-question FAQ were reviewed.

| Area | Finding | Action |
|---|---|---|
| **Buried evidence** | Wesal's double-booking and concurrency evidence (transactions, locking, atomic operations, PostgreSQL row locks) sat inside the broad "Booking and hall management" chunk, together with hall data, external bookings and availability. | Moved into a dedicated section, plus an Arabic counterpart. |
| **Buried evidence** | Wesal's only AI fact was one sentence inside "Messaging, assistant and access control". | Given a dedicated bilingual section. The sentence is kept in place. |
| **Project-specific AI evidence** | AI facts were spread over documents 03, 05, 06, 09, 11 and 13. Nothing stated which projects have *no* documented AI. | New "AI work by project" section (EN + AR) in document 13. It states the absence of AI for the Interview System, NRCP, the Android apps and freelance work. |
| **Insufficient AI evidence (cannot fix)** | Wesal's assistant has a single approved fact: "developed or integrated". Its capabilities, provider and use of RAG are undocumented. | Not expanded. Questions for the owner are in section 4. |
| **Missing Arabic terminology** | Arabic summaries lacked: Wesal's databases and double-booking/overlap terms; SiteAware's Gemini/RAG/stack; Doctor Solution's stack and document types; the skills document's database, concurrency and security terms; the profile's specialization. | Added, as translations of the English text in the same document. |
| **Arabic/English inconsistency** | The Interview System English text says no AI integration is documented; the Arabic summary did not say so. | Arabic now states it. No factual contradiction was found anywhere. |
| **Duplication / generic content** | The FAQ duplicates canonical facts by design. Documents 01 §2, 04 §1 and 13 §1 overlap in their listings of specializations. | Left unchanged: removing approved wording has no measurable benefit. |
| **Unsupported or vague claims** | Nothing contradicts the approved record. One vague claim remains: "assistants … in other websites whose specifics are not publicly documented" (13). | Kept with its hedge; flagged for the owner. |
| **Public disclosure** | Contact data (personal Gmail, WhatsApp number) is marked approved in document 15. No unapproved private data was found. | Confirmation requested that the assistant may give these out (section 4). |

## 2. Files and sections modified

**Knowledge** (version 1.0.0 → **1.1.0**; `manifest.json` hashes, sizes and per-document `revision_note` updated; `revision_1_1_0.owner_review: "pending"`):

| Document | Change |
|---|---|
| `06-wesal.md` | "Booking and hall management": the concurrency paragraph is replaced by a cross-reference. "Messaging, assistant and access control": cross-reference added. Arabic summary expanded. **New:** "Reservation conflicts and double-booking prevention", "منع الحجز المزدوج والتزامن في وصال", "AI assistant". |
| `13-ai-engineering.md` | **New:** "AI work by project", "الذكاء الاصطناعي حسب المشروع". |
| `01`, `04`, `05`, `07`, `11` | Arabic summary only. |
| `16-faq.md` | Q37 (EN + AR) mentions double-booking prevention. |

**Code** (the retrieval engine is otherwise unchanged):
- `lib/assistant/answerability.mjs` (new): question target, requested-detail hints, limitation extraction.
- `gate.mjs`: question-target signal and the `GENERAL_KNOWLEDGE_QUESTION` rule (`gate.rejectGeneral`, default on).
- `pipeline.mjs`: `answerability` output field.
- `scripts/search.mjs`: `--debug` prints the answerability hints.

**Evaluation:**
- `scripts/evaluate.mjs`: `--dataset`, `--index`, `heldout` split, successor mapping, fact coverage, limitation-in-context.
- `eval-metrics.mjs`, `eval-variants.mjs`: new `hybrid:no-target` ablation.
- New files: `independent-eval.jsonl`, `independent-eval.freeze.json`, `chunk-successors.json`, `results/*`.

**Tests:**
- `scripts/test/knowledge.test.mjs` (new, 19 tests).
- Corpus counts updated in `embeddings.test.mjs` and `retrieval.test.mjs` (139 → 144).

## 3. Verified facts added or clarified

No new fact was introduced. Every added sentence restates or translates text that was already approved:

- **Double booking.** Defined as two reservations for overlapping time on the same hall. Its prevention is mapped to the documented measures: server-side validation of windows, whole hours, start/end times and consecutive slots; overlap checks against reservations, reserved slots and external bookings; transactions, locking and atomic reservation; PostgreSQL row locks; availability is not a guarantee until commit; tests covering conflicts. Sources: 06 §§ booking, contributions, testing.
- **Wesal AI assistant.** It is the only documented AI component of Wesal. Its capabilities, provider and RAG use are explicitly *not documented*. Source: 06 §§ messaging, contributions; 13 § AI assistants.
- **AI by project.** Consolidated from 03, 05, 06, 09 and 11. Absence of AI is stated where the sources say so (07: "No AI integration … documented"; 08: "No AI functionality is claimed"). For the Android apps and freelance work it is stated as "not documented".
- **Arabic translations** of existing English stack, database and security terms, as listed in section 1.

## 4. Information requiring owner confirmation

Nothing below was added. Each item needs your answer before it can be published:

1. **Wesal assistant.** What can it do? Which model or provider does it use? Does it use retrieval (RAG)? Did you *develop* it or *integrate* an existing one?
2. **SiteAware storage.** Which database and vector store does it use? Currently "not confirmed".
3. **Doctor Solution.** When did your involvement start, and what kind of engagement is it? Dates are currently undocumented.
4. **UAE engineering company.** How does it relate to BIM Home? It must stay unnamed unless you approve a name.
5. **Freelance.** Is there any AI work you can publish?
6. **"Assistants for other websites"** (13). Can anything specific be published, or should the claim be removed?
7. **Interview System.** Have the "technical assessments" been implemented?
8. **Contact data.** May the assistant hand out the personal Gmail and WhatsApp number, or only link to LinkedIn and GitHub?
9. **Revision 1.1.0.** Please review these editorial changes. Document status still says "owner-approved"; the manifest marks the revision as pending your review.
10. **Name spelling.** Not part of this phase, observed in passing: the site's hero and header show "Abdulaziaz", while the knowledge base uses "Abdulaziz". Which is correct?

## 5. Chunk changes

Strategy unchanged (level-2 sections, 1,600-character limit). 139 → **144 chunks**. Chunk IDs are stable for all unchanged content, because new sections were appended after the existing ones.

| Type | Count | Chunks |
|---|---|---|
| Added | 5 | `06-wesal#08-reservation-conflicts-and-double-booking-prevention`, `06-wesal#09-منع-الحجز-المزدوج-والتزامن-في-وصال`, `06-wesal#10-ai-assistant` (bilingual), `13-ai-engineering#10-ai-work-by-project`, `13-ai-engineering#11-الذكاء-الاصطناعي-حسب-المشروع` |
| Modified (same ID) | 9 | `06#04`, `06#05`, `06#07`, `01#03`, `04#05`, `05#08`, `07#05`, `11#07`, `16-faq#q37` |
| Removed | 0 | — |
| Unchanged | 130 | — |

Reference updates:
- `evaluation/chunk-successors.json` maps `06-wesal#04` → `06#08` and `06#09`, because its conflict content moved there. The evaluator credits successors; **datasets were not edited**.
- The "AI work by project" section was shortened once (1,677 → 1,544 characters) so it stays a single chunk rather than splitting with overlap.

## 6. Embedding reuse and regeneration

| | |
|---|---|
| Method | Existing `kb:embed` reuse by content hash (already incremental; no new code needed) |
| Reused | **130** vectors, verified bit-identical to the previous index |
| Embedded | **14** (5 new + 9 modified) in **1 request** |
| Removed | 0 obsolete chunks (the writer keeps only current chunks; tested with removal) |
| API usage | **4,503 tokens**, estimated **$0.00009** (list price) |
| Model / dimensions | text-embedding-3-small / 1536 (unchanged) |
| Vector norms | 0.99945 – 1.00046 |
| Index sha256 before | `25e28de2c8fdca834aa72262d0f309e9ef9519cf9d17ce1cebdcf2c87834ddb1` |
| Index sha256 after | `a5bed9919341cf410362167e9cb0c8d850f3b93dcef9adb8b336dcf957de73b4` |

Query embeddings for the evaluation: 156 + 49 new calls (about 4,000 tokens, < $0.0001), cached in `evaluation/.cache/`.

## 7. Before-and-after retrieval metrics

**How to read the metrics:**
- **Strict** metrics (R@K, MRR, context coverage) count only the chunk IDs frozen in the datasets. When the enhancement puts the best evidence into a *new* chunk, strict metrics do not credit it.
- **facts** is chunk-independent. It is the share of each question's frozen required facts that appear in the selected context, and every fact already existed before the change.

### Original dataset (78 queries, all splits; already inspected in the last phase, so not a blind test)

| Hybrid | R@5 | MRR | ctxCov | multi-doc | OOS-FA | inFR | Arabic R@5 / MRR |
|---|---|---|---|---|---|---|---|
| Phase 5A final (index 1.0.0) | 92.6 | 0.819 | 93.1 | 58.3 | 11.1 | 1.6 | 88.0 / 0.760 |
| Phase 5B (index 1.1.0 + target rule) | 92.6 | 0.790 | 93.1 | 58.3 | **0.0** | 1.6 | 88.0 / 0.707 |

- Recall and context coverage are unchanged.
- The MRR drop comes from R10, R23, R24 and R53. In each, a modified or new chunk containing the evidence (Wesal "AI assistant"; the Doctor Solution Arabic summary, which now holds its stack and Gemini) outranks the frozen group chunks.

### Independent dataset: effect of the knowledge change alone (same final code; pre- vs post-enhancement index)

| Hybrid | Split | R@5 | MRR | ctxCov | **facts** | OOS-FA | inFR | Arabic R@5 |
|---|---|---|---|---|---|---|---|---|
| before index | all (101) | 94.0 | 0.763 | 90.2 | 90.7 | 0.0 | 4.3 | 94.3 |
| **after index** | all (101) | 88.0 | 0.724 | 88.6 | **95.3** | 0.0 | 4.3 | 83.0 |
| before index | **held-out (49)** | 94.3 | 0.741 | 89.8 | 90.0 | 0.0 | 9.1 | 88.6 |
| **after index** | **held-out (49)** | 87.5 | 0.699 | 88.6 | 90.0 | 0.0 | 9.1 | 75.0 |

Held-out strict recall fell because of exactly two queries. Both now rank new dedicated sections first:
- **I035** "هل في ذكاء اصطناعي بمشروع وصال؟" (Is there AI in Wesal?): #1 is the new `06-wesal#10-ai-assistant`. Facts 1/1, strict R@5 0.
- **I031** "شو مساهماته بالذكاء الاصطناعي بكل مشروع؟" (his AI contributions in each project): #3 and #4 are the new Arabic and English "AI by project" sections, which cover every project. Strict R@5 0.75 → 0.25.

There are only 11 Arabic answerable held-out queries, so one query moves the Arabic rate by about 9 points. In both cases the retrieved chunk is the better evidence for an answer. Still, by the frozen strict measure **this is a regression, and it is reported as one.** Dev-split diffs showed the same mechanism (I026, I030, I034, I040).

Gains on the targeted cases:
- **Original double-booking question (R03):** #1 is the new Arabic conflict section, #3 the English one (previously #1 was the broad booking chunk).
- **R04–R06** (concurrency, EN/AR): the new sections rank #1.
- **R21** (Arabic AI projects): Wesal's AI evidence was previously missing from the top 8; it is now #2.

## 8. Independent evaluation results

`evaluation/independent-eval.jsonl` has **101 queries**:

| | Count |
|---|---|
| Answerable | 46 |
| In-scope unsupported | 23 |
| Out-of-scope | 32 (22 domain-general: transformers, neural networks, programming, databases, JWT, SignalR…; 10 unrelated) |
| Languages | ar 32, en 57, mixed 12; 19 Palestinian dialect |
| Splits | dev 52 / held-out 49 |

How it was built and protected:
- Written and frozen (sha256 `df500fb7…`, in `independent-eval.freeze.json`, enforced by a test) **before** any knowledge edit.
- No overlap with earlier datasets.
- The held-out split was run **once**, after all changes, with no tuning afterwards.

**Verified gate defect.** Before this phase, the gate accepted **40.6%** of out-of-scope questions (all splits), mainly domain-general questions sharing the portfolio's vocabulary (AI, databases, JWT). The fix adds a deterministic **question-target** signal:
- A question is *general* when nothing ties it to the portfolio (owner name or pronoun, project entity, follow-up, portfolio vocabulary) **and** it has a general-request form ("explain", "how do I", "what is a…", "اشرح", "شو الفرق", "كيف بعمل"…).
- General questions get `insufficient / out_of_scope / GENERAL_KNOWLEDGE_QUESTION`.
- It was designed on the dev splits only.

Final hybrid results on the independent set:

| | dev | **held-out** | all |
|---|---|---|---|
| OOS-FA without the target rule (`hybrid:no-target`) | 43.8 | 37.5 | 40.6 |
| **OOS-FA with the target rule** | **0.0** | **0.0** | **0.0** |
| In-scope false rejection | 0.0 | 9.1 | 4.3 |
| Recall@5 (strict) | 88.5 | 87.5 | 88.0 |
| Fact coverage | 100.0 | 90.0 | 95.3 |
| Unsupported: sufficient / weak / insufficient | 12/0/0 | 9/1/1 | 21/1/1 |
| Unsupported with a limitation statement in context | 91.7 | 81.8 | 87.0 |

Mode comparison (independent, all, after): semantic R@5 75.0, lexical 73.4, hybrid 88.0. Hybrid stays clearly best.

Two implementation defects were found by the new tests and fixed before the held-out run:
1. JavaScript `\b` never matches next to Arabic letters, so every Arabic pattern using it was silently dead. They now use explicit whitespace boundaries.
2. The multi-project marker "بين" (between) anchored general questions such as "شو الفرق بين X و Y" to the portfolio.

## 9. Remaining failure cases

1. **Unsupported details pass retrieval as "sufficient"** (21 of 23 independent; 3 of 6 original). This is expected: retrieval measures topical relevance. Section 11 defines how answer generation must handle it.
2. **I013** "وين بشتغل هلأ عبد العزيز؟" (where does he work now?): rejected (NO_DOMAIN_TERMS, LOW_TERM_COVERAGE). The dialect verb "بشتغل" has no lexical match and the topic has no concept. Same before and after.
3. **I043** "طيب وفي اله رابط؟" (does it have a link?): the dialect pronoun "اله" is not a follow-up reference marker, so Wesal is not carried over. Same before and after.
4. **Multi-project AI questions:** strict R@5 65%. The consolidated chunks are retrieved, but per-project detail chunks are sometimes crowded out.
5. **Strict-metric undercount** for new dedicated chunks (section 7). A future dataset revision should add new chunk IDs as *versioned* expectations, decided independently of results.
6. **Small samples:** 4 held-out out-of-scope queries in the original set, 16 in the independent held-out set, 11 Arabic answerable held-out queries. Rates move in large steps.

## 10. Test and build results

| Check | Result |
|---|---|
| `npm run kb:test` | **102/102 pass**: 19 embeddings, 28 legacy retrieval, 36 hybrid, 19 new knowledge tests. Mock or offline only; no paid calls. |
| New test coverage | Index↔knowledge hash consistency; vector model, dimensions and norms; FAQ source integrity; canonical↔FAQ double-booking consistency; per-project AI statements; chunk-reference integrity of both datasets plus successors; freeze hash; incremental update (3 re-embedded, 17 reused, obsolete chunks removed, unchanged vectors identical); question target (EN/AR/mixed); gate rule and its switch; requested-detail hints; limitation extraction; pipeline answerability output; double-booking and Wesal-AI retrieval on the real index (lexical). |
| `npx tsc --noEmit -p .` | pass |
| `npm run build` | pass |
| `npm run kb:verify` | PASS (16 documents, knowledge 1.1.0, 60 FAQ, 32 holdout untouched) |

## 11. Readiness for grounded answer generation

Retrieval distinguishes four separate properties. Only the first two can be decided at retrieval time.

| Property | Question | Decided by | Output |
|---|---|---|---|
| **Topical relevance** | Is the question about the owner and portfolio, and does the corpus discuss that subject? | Gate: question target, entities, concepts, term coverage, semantic and lexical agreement | `status`, `scope`, `reasons`, `answerability.questionTarget` |
| **Evidence availability** | Is there canonical evidence on that subject? | Selection | `evidence[]` (empty when insufficient) |
| **Evidence sufficiency** | Does the evidence *state* the specific detail asked for (amount, count, name, metric, date, credential)? | **The generator.** Retrieval only flags it: `requestedDetail`, `detailVerified: false` | — |
| **Answerability** | Can a faithful answer be given, fully, partly, or only as "not documented"? | **The generator**, using the above plus `limitations` | — |

Required behaviour for the answer-generation layer:
1. **`status: insufficient`:** do not answer from the knowledge base. For `GENERAL_KNOWLEDGE_QUESTION`, say the assistant covers Abdulaziz's work; optionally offer related portfolio topics. Never use withheld chunks.
2. **`requestedDetail` non-empty:** answer the detail only if a sentence in `evidence` states it. Related evidence is **not proof**:
   - an employment or contact chunk does not establish a salary;
   - a SiteAware chunk does not establish a user count;
   - a freelance chunk does not establish a client's identity.
3. **`limitations` present:** prefer quoting them, e.g. "Compensation … requires direct discussion" or "client identities … are not documented", and point to the contact channel where relevant. Do not guess, estimate or extrapolate from other projects. The Wesal assistant section says this explicitly.
4. **`status: weak`:** answer cautiously and say what is not established.
5. **Every claim** should cite the chunk it comes from. Canonical evidence takes precedence over FAQ.

The contract is backed by data: in 87% of unsupported independent questions the selected context already contains an explicit limitation sentence the generator can use.

## 12. Final status: **CONDITIONAL PASS**

**Met:**
- No invented knowledge; every addition traces to approved text.
- Integrity: `kb:verify`, hash-consistent index, stable IDs.
- Valid incremental index: 130 vectors reused, 14 embedded, 0 obsolete.
- Original double-booking question answered by dedicated bilingual sections.
- Wesal's AI evidence now retrieved for AI-project questions.
- Arabic technical coverage improved: fact coverage 90.7 → 95.3 on all independent queries.
- Technically related out-of-scope questions meaningfully evaluated and fixed: 40.6% → 0% acceptance, including on the held-out split.
- 102/102 tests, typecheck and build pass.
- Answerability limits documented and exposed in the output.

**Conditions:**
1. **Strict chunk-level metrics regressed** on held-out data: R@5 94.3 → 87.5; Arabic 88.6 → 75.0; original-set MRR 0.819 → 0.790. The per-query analysis attributes this to new dedicated chunks outranking frozen evidence IDs, while fact coverage held or rose. A versioned expectation update, decided without looking at results, is needed to confirm it on a blind set.
2. Unsupported-detail questions remain topically "sufficient" by design. Correct handling depends on the generator honouring `requestedDetail` and `limitations`.
3. **Owner review** of revision 1.1.0 and answers to the questions in section 4 are pending.
4. Two known dialect gaps (I013, I043).
