# Chat API security review

POST /api/chat uses the Next.js Node runtime. Example JSON request matching ChatRequest in lib/assistant/types.ts

```json
{"message":"Which database does it use?","locale":"en","history":[{"role":"user","content":"Tell me about SiteAware"}]}
```

A 200 response exposes only answer (string), status, language (ar or en) and links (kind, label, text, href). Status values include ANSWERED, PARTIALLY_ANSWERED, GREETING, CONTACT_REQUEST, CLARIFICATION_REQUIRED, INSUFFICIENT_EVIDENCE and OUT_OF_SCOPE. The optional locale helps localize errors. The message determines the reply language. Error bodies have a single localized error string. Use Retry-After on 429.

| Boundary | Control |
| --- | --- |
| Request | application/json, strict UTF-8, 16 KiB streamed body cap, 1–1000 UTF-16 units per message with a letter or number, at most eight user turns. Unknown keys, system or assistant history, control characters and invalid locales rejected. 400, 413 or 415 before provider work. |
| Origin | Reject mismatched Origin or cross-site fetch metadata with 403. No cross-origin opt-in. Set CHAT_ORIGIN explicitly behind a TLS proxy. Requests without Origin can reach the API. This is a public service. |
| Budget | One in-flight per session key, four per five seconds, fifteen per minute, five concurrent globally per process, 2000 client entries, 500 accepted requests per UTC day by default. CHAT_DAILY_LIMIT=0 stops new requests. |
| Provider | 1200 completion tokens per call, zero SDK retries, 29 s chat timeout, one repair with revalidation, 52 s request deadline, client abort propagation. Invalid upstream shape, failure and timeout use 502/503/504 without provider messages. |
| Output | Private no-store and nosniff. No vectors, system messages, scores or diagnostics. Model URLs must match evidence before generation output is accepted. Contact destinations come from contact.mjs. React escapes text. Link components restrict schemes and isolate new tabs. |

The HttpOnly SameSite=Strict cookie uses Secure on HTTPS. First visits use a random tab ID or user-agent fallback until the cookie returns. Switching keys can reset limits. No trust in forwarding headers. Limits and embedding cache are process-local, reset on restart and multiply across replicas. Use provider budget alerts and host-level controls for public traffic. The app keeps no conversation database. Messages and selected context reach OpenAI. Review provider retention and hosting logs before launch. Cancellation cannot reverse work already billed.

Tests cover malformed payloads, excessive sizes, unsupported roles, origin, link filtering, secret-free errors, duplicate requests, spoofed IP headers, concurrent sessions, burst and day caps, timeouts, prompt manipulation, and negative semantic review. Browser tests inject inert markup and exercise retry. The production route trace includes the index. Scanning 22 static JS assets found no configured API key, SDK endpoint, model identifiers, semantic audit instruction or sampled chunk marker. This is a targeted check, not a penetration test.
