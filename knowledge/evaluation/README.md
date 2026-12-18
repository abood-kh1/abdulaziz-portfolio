# Holdout evaluation (proposed)

The JSONL cases are new phrasing and cross-document scenarios designed from approved facts. Never add them to the vector index or runtime prompt. They are draft acceptance checks, not executed tests or a claim of accuracy.

Each case specifies a query, expected language, response mode, required facts or behavior, forbidden claims, and candidate canonical source IDs. Evaluate retrieval separately from generation; inspect whether the retrieved evidence includes the expected IDs when relevant, then check factual grounding, answer completeness, language, refusals and unauthorized disclosures. For cases with multiple relevant documents, candidate IDs are not necessarily an exhaustive gold set.

Suggested metrics: retrieval hit rate and recall@K on evidence cases, response correctness/faithfulness, unsupported claim rate, out-of-scope refusal correctness, Arabic/English language compliance, latency and cost. Reserve separate development queries for parameter tuning; keep these as holdout cases until final evaluation.
