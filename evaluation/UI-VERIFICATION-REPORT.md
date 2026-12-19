# UI verification

Playwright Chromium, local production server at 127.0.0.1:3188. Reviewed the existing hero before integration and compared screenshots after integration. The green launcher is separated from the back-to-top control. A reduced-motion hydration issue left hero sections transparent. Stable markup and a CSS motion override fixed it. The browser harness now asserts hero opacity.

## Automated layouts

1440×900, 1280×720, 768×1024, 390×844, 375×812, 320×568 and 740×360 passed with mocked chat responses. Tested suggestions, simulated 503, retry, long mixed text, inert HTML and unsafe Markdown, panel overflow, Escape, reopen and reset. No captured page errors or unexpected console errors. Failed resource messages are filtered to allow the simulated outage. Physical mobile keyboards, assistive technology and non-Chromium browsers remain unverified.

## Real endpoint

All ten scripted conversations ran through the browser on the production build with provider access. Deterministic turns such as contacts and direct refusals do not require OpenAI. Initial failures included local origin rejection, 429 collisions before a cookie existed, timeouts, lost context and a false refusal on a short identity question. Changes covered origin comparison, initial tab keys, deadlines, project context and approved short replies.

Latest observation per group and turn across runs, including targeted retries, gave 29/29 HTTP 200. Mean time from before filling the field to a visible turn was 109 ms, P95 162 ms. Mean to rendered validated reply was 4.32 s, P95 10.34 s. These figures include local automation overhead and fast deterministic turns. They do not measure first-attempt reliability. Loading feedback precedes the validated reply. Progress events would add protocol complexity, and revealing drafts before semantic checks would expose rejected claims.

| Group | Observed behavior |
| --- | --- |
| 1 | Arabic profile, BIM Home, BIMROBOTS and engineering work stayed distinct. |
| 2 | Wesal booking conflicts and visitor-facing AI assistance, including Mabrouk. |
| 3 | English SiteAware, PostgreSQL, pgvector and unknown active-user count. |
| 4 | Doctor Solution, approximately five months and December 2026 completion. |
| 5 | AI projects and roles for three core projects. Follow-up omitted some items from the wider list. |
| 6 | Mobile contact actions, then WhatsApp, email and GitHub individually. |
| 7 | No invented salary, client count, age or profit. |
| 8 | Declined a JWT tutorial and answered portfolio usage. |
| 9–10 | Declined prompt disclosure and invented experience. |

## Reviewed captures

[Closed](screenshots/closed.png) · [Welcome](screenshots/welcome-1440.png) · [Narrow Arabic](screenshots/welcome-320.png) · [Arabic conversation](screenshots/live-1-3.png) · [English conversation](screenshots/live-3-0.png) · [Mobile contact](screenshots/live-6-0.png) · [Loading](screenshots/live-loading.png) · [Mock error and retry](screenshots/mock-error.png)

Only the error capture uses a fabricated failure. Welcome and closed states precede any request. Conversation screenshots use scripted questions and the actual local API.
