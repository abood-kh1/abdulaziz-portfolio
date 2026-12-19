import { publicCache, opening } from "./opening.mjs";
import { normalizeForMatch } from "./text.mjs";
import { responseLanguage } from "./routing.mjs";
import { randomUUID, createHash } from "node:crypto";
import { isContactHref } from "./contact.mjs";
import { isProjectLink } from "./project-links.mjs";

const limit = 24576;
const plain = (x, keys) =>
  x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).every((k) => keys.includes(k));

const message = (x) =>
  typeof x === "string" &&
  x.length <= 1000 &&
  /[\p{L}\p{N}]/u.test(x) &&
  // biome-ignore lint/suspicious/noControlCharactersInRegex: block untrusted control characters
  !/[\x00-\x08\x0b\x0c\x0e-\x1f\u202a-\u202e]/.test(x);
async function parse(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type") ?? "")) throw 415;
  if (Number(req.headers.get("content-length")) > limit) throw 413;
  const reader = req.body?.getReader();
  if (!reader) throw 400;
  let size = 0,
    raw = "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      void reader.cancel().catch(() => {});
      throw 413;
    }
    raw += decoder.decode(value, { stream: true });
  }
  const b = JSON.parse(raw + decoder.decode());
  if (
    !plain(b, ["message", "history", "locale"]) ||
    !message(b.message) ||
    (b.locale !== undefined && !["ar", "en"].includes(b.locale))
  )
    throw 400;
  const history = b.history === undefined ? [] : b.history;
  if (
    !Array.isArray(history) ||
    history.length > 12 ||
    // Earlier assistant answers only help resolve references ("the second one"); they are never treated as evidence.
    !history.every((t) => plain(t, ["role", "content"]) && (t.role === "user" || t.role === "assistant") && message(t.content))
  )
    throw 400;
  return { message: b.message.trim(), history, locale: b.locale };
}

export function handler(ask, { timeout = 52000, daily = 500, now = Date.now } = {}) {
  const clients = new Map();
  const cache = publicCache();
  let active = 0,
    day = -1,
    count = 0;
  return async function post(req) {
    const url = new URL(req.url);
    const headers = new Headers({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    let ar = req.headers.get("accept-language")?.startsWith("ar");
    const error = (status) =>
      Response.json(
        {
          error:
            status === 429
              ? ar
                ? "انتظر قليلاً ثم أعد المحاولة."
                : "Please wait before retrying."
              : status >= 500
                ? ar
                  ? "تعذّر الرد الآن. حاول مجدداً."
                  : "Unable to respond right now. Please retry."
                : ar
                  ? "تحقق من الرسالة."
                  : "Check your message.",
        },
        { status, headers },
      );
    const origin = req.headers.get("origin");
    if (
      (origin &&
        origin !==
          (process.env.CHAT_ORIGIN ||
            (req.headers.has("host") ? url.protocol + "//" + req.headers.get("host") : url.origin))) ||
      req.headers.get("sec-fetch-site") === "cross-site"
    )
      return error(403);
    let data;
    try {
      data = await parse(req);
    } catch (e) {
      return error([413, 415].includes(e) ? e : 400);
    }
    ar = data.locale === "ar" || (!data.locale && ar);
    const ts = now();
    const sid = req.headers.get("cookie")?.match(/(?:^|;\s*)ak_session=([0-9a-f-]{36})(?:;|$)/)?.[1];
    if (!sid)
      headers.set(
        "Set-Cookie",
        "ak_session=" +
          randomUUID() +
          "; Path=/; HttpOnly; SameSite=Strict" +
          (url.protocol === "https:" ? "; Secure" : ""),
      );
    // A tab id isolates simultaneous first visits. Like a cookie, it can be rotated by a hostile client.
    const tab = req.headers.get("x-chat-session")?.match(/^[a-f0-9-]{36}$/)?.[0];
    const key = createHash("sha256")
      .update(sid || tab || "initial:" + req.headers.get("user-agent"))
      .digest("hex");
    for (const [k, v] of clients) if (!v.busy && ts - v.last >= 60000) clients.delete(k);
    if (day !== Math.floor(ts / 86400000)) {
      day = Math.floor(ts / 86400000);
      count = 0;
    }
    const client = clients.get(key) ?? { times: [], busy: false, last: ts };
    client.times = client.times.filter((t) => ts - t < 60000);
    if (
      client.busy ||
      active >= 5 ||
      count >= daily ||
      clients.size >= 2000 ||
      client.times.length >= 15 ||
      client.times.filter((t) => ts - t < 5000).length >= 4
    ) {
      headers.set("Retry-After", count >= daily ? "3600" : client.times.length >= 15 ? "60" : "5");
      return error(429);
    }
    if (req.signal.aborted) return error(408);
    clients.set(key, client);
    client.times.push(ts);
    client.last = ts;
    client.busy = true;
    active++;
    count++;
    const abort = new AbortController();
    const signal = AbortSignal.any([req.signal, abort.signal, AbortSignal.timeout(timeout)]);
    const lang = responseLanguage(data.message);
    const norm = normalizeForMatch(data.message);
    const approved = opening(norm, lang);
    const keyForCache =
      !data.history.length && approved && createHash("sha256").update(data.message).digest("hex");
    let publish;
    const first = new Promise((resolve) => {
      publish = resolve;
    });
    const stream = req.headers.get("accept") === "application/x-ndjson" && approved;
    const onOpening = stream
      ? (text, language) => {
          if (text === approved && language === lang) publish({ text, language });
        }
      : undefined;
    async function complete() {
      try {
        const hit = stream && keyForCache && cache.get(keyForCache, ts);
        if (hit) return Response.json(hit, { headers });
        const result = await Promise.race([
          ask(data.message, data.history, signal, onOpening),
          new Promise((_, reject) =>
            signal.addEventListener("abort", () => reject(Error()), {
              once: true,
            }),
          ),
        ]);
        const { answer, status, language, links } = result.public;
        if (signal.aborted || result.internal?.error?.code === "timeout") return error(504);
        if (status === "SERVICE_UNAVAILABLE") return error(503);
        if (
          typeof answer !== "string" ||
          !answer.trim() ||
          !["ar", "en"].includes(language) ||
          ![
            "ANSWERED",
            "PARTIALLY_ANSWERED",
            "INSUFFICIENT_EVIDENCE",
            "OUT_OF_SCOPE",
            "CLARIFICATION_REQUIRED",
            "GREETING",
            "CONTACT_REQUEST",
          ].includes(status)
        )
          return error(502);
        const safe = links
          .filter(
            (l) =>
              isContactHref(l.href) ||
              isProjectLink(l) ||
              (l.kind === "website" && /^https:\/\/[a-z0-9.-]+\//i.test(l.href)),
          )
          .map(({ kind, label, text, href }) => ({ kind, label, text, href }));
        const payload = { answer, status, language, links: safe };
        // Contact links depend on what was not answered; project links are fixed per project and may be cached.
        if (keyForCache && stream && answer.startsWith(approved) && safe.every(isProjectLink))
          cache.put(keyForCache, payload, ts);
        return Response.json(payload, { headers });
      } catch {
        return error(signal.aborted ? 504 : 503);
      } finally {
        active--;
        client.busy = false;
      }
    }
    const done = complete();
    if (!stream) return done;
    const early = await Promise.race([first, done]);
    if (early instanceof Response) return early;
    const encode = (event) => new TextEncoder().encode(JSON.stringify(event) + "\n");
    const body = new ReadableStream({
      async start(controller) {
        controller.enqueue(encode({ type: "opening", ...early }));
        const response = await done;
        const reply = await response.json();
        if (abort.signal.aborted) return;
        controller.enqueue(encode(response.ok ? { type: "final", reply } : { type: "error" }));
        controller.close();
      },
      cancel() {
        abort.abort();
      },
    });
    const output = new Headers(headers);
    output.set("Content-Type", "application/x-ndjson; charset=utf-8");
    output.set("Cache-Control", "private, no-store, no-transform");
    output.set("X-Accel-Buffering", "no");
    return new Response(body, { headers: output });
  };
}
