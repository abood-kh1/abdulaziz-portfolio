# Abdulaziz Khazendar — Portfolio

Next.js App Router, TypeScript, Tailwind and Framer Motion. English at / and Arabic at /ar. The floating assistant loads the conversation panel on demand. The site uses the Node runtime for chat.

## Local development

Use Node 22 or newer and npm. Run these commands from the repository root in PowerShell.

```powershell
npm ci
Copy-Item .env.example .env.local -NoClobber
# Set OPENAI_API_KEY in .env.local for live generation
npm run dev
```

Open http://localhost:3000. A missing key still allows deterministic responses and lexical retrieval. Generated answers require provider access. Never prefix secrets with NEXT_PUBLIC_.

## How chat works

A native dialog keeps state in memory until reset or navigation. Only previous visitor questions provide context. The server handles introductions, contact, selected approved facts and obvious abuse directly. For other questions it normalizes Arabic and English, resolves project references, fuses BM25 with cosine-ranked OpenAI embeddings and selects diverse excerpts. Relevance and evidence availability guide generation. They cannot authorize a claim.

A structured draft cites evidence. Server checks cover format, language, numbers, technologies and links. A second structured OpenAI call checks factual entailment across the whole draft and individual citations. At most one repair and recheck are allowed. The visitor receives a validated reply or a safe fallback. No raw token streaming. See [validation](evaluation/FINAL-AI-VALIDATION.md) and [API limits and examples](evaluation/API-SECURITY-REPORT.md).

## Update content

Edit bilingual portfolio copy in data/content.ts. Maintain owner-approved canonical documents in knowledge/knowledge-base, update the derived FAQ, review date, version, manifest byte sizes and SHA-256 hashes. Keep trusted destinations in lib/assistant/contact.mjs aligned with the portfolio and knowledge. Review short approved responses in lib/assistant/answer.mjs when facts change.

```sh
npm run kb:verify
npm run kb:dry-run
npm run kb:embed -- --estimate
# Paid, only after reviewing changed inputs
npm run kb:embed
```

Commit the reviewed public professional index with its sources. Matching text hashes reuse vectors for the same model and dimensions. No index generation during build. Keep evaluation caches, raw runs and credentials local.

## Verification

```sh
npm run kb:test
npm run lint
npx tsc --noEmit
npm run build
npm start -- -H 127.0.0.1 -p 3188
# Second terminal
npx playwright install chromium
node scripts/browser.mjs
node scripts/blind.mjs
```

Biome covers the assistant, route, widget and listed integration scripts. Browser checks use mocked HTTP responses unless --live is passed. GROUPS_ONLY accepts comma-separated group numbers and SERIAL=1 runs them sequentially. Live tests can incur charges. See [UI verification](evaluation/UI-VERIFICATION-REPORT.md).

For individual queries use npm run kb:search -- "SiteAware" or npm run kb:ask -- "What is SiteAware?". Existing evaluations use npm run kb:evaluate and npm run kb:evaluate-answers. Review their flags and provider cost before running. For the frozen live sample use node --env-file=.env.local scripts/blind.mjs --live with the explicit model in .env.example. Resume by appending --resume and the previous JSONL path. Keep IDs unique. Run node --env-file=.env.local scripts/recheck.mjs --live only for separate diagnostics after creating output/playwright.

## Deployment

Use a Node-capable Next.js host with a 60-second route allowance, HTTPS, npm ci and npm run build. Do not use static export. Set OPENAI_API_KEY on the server. Optional OPENAI_CHAT_MODEL and OPENAI_CHAT_REASONING_EFFORT configure generation. OPENAI_EMBEDDING_MODEL and OPENAI_EMBEDDING_DIMENSIONS must agree with the index. The three OPENAI_CHAT_PRICE_* variables affect estimates only. CHAT_ORIGIN pins the exact public origin behind a proxy and CHAT_DAILY_LIMIT controls each process. Review [release checks](evaluation/FINAL-IMPLEMENTATION-REPORT.md) before enabling public traffic.

## Early answers

The widget requests application/x-ndjson. For recognized work, skills and project overviews the server sends a complete bilingual opening fact from lib/assistant/opening.mjs before retrieval finishes, then a final validated reply including the opening. Update these facts alongside the canonical documents. No raw model tokens leave the server. Other questions and cache hits return ordinary JSON. A late failure sends an error event and leaves the approved fact visible with Retry.

The five-minute, 48-entry per-process cache accepts only successful link-free public answers to recognized standalone questions. It skips conversation history and uses a digest of the exact question. Limits still apply. No additional environment variable or external service is required. To measure real browser timings on a fresh local production server at port 3188, run node scripts/stream-check.mjs --live (paid). Preview and production environments need their own server-side OPENAI_API_KEY. Leave CHAT_ORIGIN unset for dynamic preview domains unless proxy configuration requires a fixed origin.
