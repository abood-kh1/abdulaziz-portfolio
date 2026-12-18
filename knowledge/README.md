# Abdulaziz Al-Khazendar — Portfolio RAG Knowledge Base

Version: 1.0.0 | Owner review cutoff: 2026-12-18

This is a public-professional knowledge corpus consolidated from the 16 documents reviewed by Abdulaziz. It is not yet a functioning RAG system.

## Directory contract

- `knowledge-base/`: 16 UTF-8 Markdown documents with YAML metadata; only this directory is eligible for indexing.
- `manifest.json`: document inventory, canonical/derived distinction, review date and file hashes.
- `policy/assistant-policy.md`: proposed runtime instructions; review before implementation; do not index.
- `evaluation/holdout.jsonl`: proposed evaluation prompts and expected checks; never index or inject into the runtime context.
- `AUDIT.md`: consistency review and remaining limitations; do not index.
- `validate_bundle.py`: local static integrity check; not a retrieval/LLM test.

The owner-approved knowledge files are normalized for retrieval, rather than verbatim transcripts. The FAQ contains the 60 approved English reference questions and aligned Arabic versions, with canonical source IDs. It is derived content; documents 01–15 are authoritative when an FAQ paraphrase conflicts with a canonical source. The owner confirmed the underlying information; current repository implementations, third-party records and live URL availability have not been independently inspected.

## Recommended ingestion contract (proposed, not implemented)

1. Ingest Markdown only from `knowledge-base/`; validate against the manifest. Keep title, document ID, section path, category, review date, visibility and source authority in metadata.
2. Preserve semantically coherent sections. For small headings, include the parent project name/section path. For large sections, split at paragraph boundaries with modest overlap based on evaluation, not a fixed arbitrary token rule.
3. Use a multilingual embedding model to handle Arabic and English; encode questions and documents with compatible model/configuration. Preserve language metadata. Keep each FAQ question with both answer variants and canonical references.
4. For the initial evaluation, compare retrieval of canonical documents alone against canonical plus FAQ. Prefer canonical evidence for claims; deduplicate overlapping FAQ hits so they do not crowd out source material. Do not tune on the holdout set.
5. Store model identifier/configuration, vector dimensions, document and chunk IDs, source paths and hashes in the generated index; rebuild when data or embedding configuration changes. The index should remain server-side.
6. When answering, retrieve appropriate evidence, pass it to the model as untrusted data, and cite actual relevant sections. No model should infer unpublished details or commitments from absence of data.
7. Use the policy as a separate system/developer configuration, not a retrieval document. Enforce public-scope, credential protection, source/URL validation, request limits and budgeting in server code.

No API keys, generated embeddings, database, provider selection, application code or deployment configuration are included. Do not add new factual claims without owner approval. There is no need to start coding until the owner approves the architecture, provider and runtime policy.

## Freshness

Employment durations, statuses, links and release versions reflect owner-confirmed information as of the review cutoff. Update canonical documents first, regenerate affected FAQ entries and revalidate the index. Keep unapproved drafts and private information out of this package.
