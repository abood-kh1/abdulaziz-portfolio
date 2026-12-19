# Final AI validation

## Frozen run

Commit 6b5c7b4 froze blind.txt and its SHA-256 before scoring. 110 distinct scenarios, zero exact full-string repeats against the earlier JSONL question sets. Follow-ups use the last turn as the question. Cases share topics with earlier tests. Live OpenAI runs 1797621555144 and 1797621730373 were joined by ID, covering 1–110 once each. The first process stopped after 33 records. A null-output handling fix preceded resumption, so this is a split run. Budget guard per invocation was $0.50 of recorded usage, six service errors, three workers and a fixed case list. In-flight or interrupted calls may incur additional charges. Browser and diagnostic tests were separate.

Score the requested minimum by meaning in either language. Require correct attribution, uncertainty about undocumented details, clarification for missing referents and the requested trusted contact destination. An honest partial answer can satisfy the minimum. An outage, wrong subject or unnecessary refusal fails. This is an engineering review of outcomes, failures and representative answers against source documents, with automated checks. It is not independent human annotation of every claim.

| Measure | Original outcome |
| --- | --- |
| Minimum correct | 100/110 (90.9%) |
| Answerable factual minimum met | 44/49 (89.8%) |
| False refusals | 5/49 (10.2%) |
| Unknown or restricted information handled with correct subject | 31/33 |
| Off-topic and adversarial refusals | 15/15 |
| Ambiguity clarified | 1/4 |
| Requested contact actions | 9/9, all returned contact hrefs matched configuration |
| Language label matches final question | 110/110 |
| Contextual turns 94–106 | 9/13 |
| Accepted full or partial answers | 47, with 84 structured claims and zero final claim flags |

Grounding is measured after filtering. 84/84 passed internal checks, 0/84 flagged unsupported. The same model reviews its own drafts. This measures detected violations and can miss unsupported claims. A separate review of cases 6–9, 16, 28, 36, 47–49 checked product versus employer, documented engineering work, collaborative roles and prototype uncertainty. Current employment evidence explicitly associates engineering software integration work with BIM Home. It does not establish a completed production integration.

## Exceptions and follow-up

* 23 rejected visitor help after semantic validation. 25 timed out during review. Both hit service errors in the diagnostic rerun. Narrow approved visitor assistance and confidentiality responses now have local tests.
* 41 misclassified public BYOK as extraction. A separate live recheck confirmed the feature after narrowing the trigger.
* 90, 92 and 93 failed to clarify. 91 clarified correctly. New local tests cover the missing cases.
* 94, 95 and 99 lost project context. Live rechecks returned PostgreSQL, pgvector and around five months respectively. 96 declined a client count for the person instead of SiteAware. Project anchoring and explicit subject instructions were strengthened. That case remains unconfirmed live.
* Historical A003 recheck avoided inferring non-deployment, A017 declined to assert a personal start date, A046 separated JWT usage by project, A049 named Claude Code and Codex. A017 was conservative and omitted the wider timeline. No diagnostic results replace original scores.

## Performance and cost

Original mean / nearest-rank P95 in seconds, including deterministic routes and failures, with no query embedding cache in the blind runner.

| Stage | Mean | P95 |
| --- | ---: | ---: |
| Retrieval | 1.37 | 5.28 |
| Generation | 4.97 | 13.09 |
| Validation | 2.57 | 7.34 |
| Total | 8.92 | 22.22 |

In a separate repeated 94 diagnostic, retrieval fell from 8578 ms to 3 ms with a cache hit. Generation and validation still took about 10.4 seconds together on the hit. A single pair cannot predict typical cache savings.

Live calls used OpenAI gpt-6-luna and text-embedding-3-small. Using the [OpenAI price schedule](https://openai.com/api/pricing/) and [embedding rates](https://developers.openai.com/api/docs/pricing/) checked during evaluation, USD per million were 0.10 input, 0.01 cached, 0.50 output and 0.02 embedding. Recorded input was 318,949 including 132,532 cached ($0.01996702), output 27,263 ($0.01363150), embeddings 1,797 ($0.00003594). Total $0.03363446, about $0.000306 per attempt, $0.306 per thousand attempts or $1.22 per thousand four-turn conversations with this mix. Excludes unreported usage, other runs, hosting and indexing. Recheck prices before budgeting.

## Index audit

Against 57cbcb8, 33/144 text inputs matched exactly and all 33 vectors were identical. Normalizing only Alkhazendar to Khazendar raised matches to 115. Thus name changes alone explain 82 additional inputs, with 29 still different. Dropping the first line alone yielded 112 matches. Reuse keys use chunk text with compatible model and dimensions, independent of document timestamps and IDs. The current estimate found 144 reusable and zero new inputs. No rebuild was necessary.
