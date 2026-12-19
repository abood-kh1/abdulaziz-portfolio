import { publicCache, opening } from "./opening.mjs";
import { normalizeForMatch } from "./text.mjs";
import { responseLanguage } from "./routing.mjs";
import { randomUUID, createHash } from "node:crypto";
import { isContactHref } from "./contact.mjs";
import { isProjectLink } from "./project-links.mjs";

const limit = 24576;
const plain = (x, keys) =>
  x && typeof x === "object" && !Array.isArray(x) && Object.keys(x).every((k) => keys.includes(k));

export const message = (x) =>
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
  if (!validHistory(history)) throw 400;
  return { message: b.message.trim(), history, locale: b.locale };
}

/** Earlier turns sent by the browser. Assistant answers only help resolve references ("the second one"); never evidence. */
export const validHistory = (history) =>
  Array.isArray(history) &&
  history.length <= 12 &&
  history.every((t) => plain(t, ["role", "content"]) && (t.role === "user" || t.role === "assistant") && message(t.content));

/** True for a request from another site (CSRF and hot-linking guard). */
export function crossOrigin(req, url = new URL(req.url)) {
  const origin = req.headers.get("origin");
  return Boolean(
    (origin &&
      origin !==
        (process.env.CHAT_ORIGIN || (req.headers.has("host") ? url.protocol + "//" + req.headers.get("host") : url.origin))) ||
      req.headers.get("sec-fetch-site") === "cross-site",
  );
}

/**
 * Per-visitor and global request limits. `admit` returns { status: 429|408, retryAfter? } to refuse, or
 * { release } once the request may run (call release when it ends). Sets the session cookie on `headers` if missing.
 */
export function createLimiter({ daily = 500, maxActive = 5, perMinute = 15, burst = 4, maxClients = 2000 } = {}) {
  const clients = new Map();
  let active = 0,
    day = -1,
    count = 0;
  return function admit(req, url, headers, ts) {
    const sid = req.headers.get("cookie")?.match(/(?:^|;\s*)ak_session=([0-9a-f-]{36})(?:;|$)/)?.[1];
    if (!sid)
      headers.set(
        "Set-Cookie",
        "ak_session=" + randomUUID() + "; Path=/; HttpOnly; SameSite=Strict" + (url.protocol === "https:" ? "; Secure" : ""),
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
      active >= maxActive ||
      count >= daily ||
      clients.size >= maxClients ||
      client.times.length >= perMinute ||
      client.times.filter((t) => ts - t < 5000).length >= burst
    )
      return { status: 429, retryAfter: count >= daily ? "3600" : client.times.length >= perMinute ? "60" : "5" };
    if (req.signal.aborted) return { status: 408 };
    clients.set(key, client);
    client.times.push(ts);
    client.last = ts;
    client.busy = true;
    active++;
    count++;
    return {
      release() {
        active--;
        client.busy = false;
      },
    };
  };
}

const STATUSES = ["ANSWERED", "PARTIALLY_ANSWERED", "INSUFFICIENT_EVIDENCE", "OUT_OF_SCOPE", "CLARIFICATION_REQUIRED", "GREETING", "CONTACT_REQUEST"];
/** The browser-safe reply for an assistant result, or { error: status } when it must not be sent. */
export function publicPayload(result, aborted = false) {
  const { answer, status, language, links } = result.public;
  if (aborted || result.internal?.error?.code === "timeout") return { error: 504 };
  if (status === "SERVICE_UNAVAILABLE") return { error: 503 };
  if (typeof answer !== "string" || !answer.trim() || !["ar", "en"].includes(language) || !STATUSES.includes(status))
    return { error: 502 };
  const safe = links
    .filter((l) => isContactHref(l.href) || isProjectLink(l) || (l.kind === "website" && /^https:\/\/[a-z0-9.-]+\//i.test(l.href)))
    .map(({ kind, label, text, href }) => ({ kind, label, text, href }));
  return { payload: { answer, status, language, links: safe } };
}

export function handler(ask, { timeout = 52000, daily = 500, now = Date.now } = {}) {
  const admit = createLimiter({ daily });
  const cache = publicCache();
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
    if (crossOrigin(req, url)) return error(403);
    let data;
    try {
      data = await parse(req);
    } catch (e) {
      return error([413, 415].includes(e) ? e : 400);
    }
    ar = data.locale === "ar" || (!data.locale && ar);
    const ts = now();
    const gate = admit(req, url, headers, ts);
    if (!gate.release) {
      if (gate.retryAfter) headers.set("Retry-After", gate.retryAfter);
      return error(gate.status);
    }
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
          // The answer's own budget ends a few seconds before this request's timeout, so a reply (even "couldn't verify")
          // is sent instead of the connection being cut.
          ask(data.message, data.history, signal, onOpening, Math.max(5000, timeout - 5000 - (now() - ts))),
          new Promise((_, reject) =>
            signal.addEventListener("abort", () => reject(Error()), {
              once: true,
            }),
          ),
        ]);
        const checked = publicPayload(result, signal.aborted);
        if (checked.error) return error(checked.error);
        const { payload } = checked;
        const { answer } = payload;
        const safe = payload.links;
        // Contact links depend on what was not answered; project links are fixed per project and may be cached.
        if (keyForCache && stream && answer.startsWith(approved) && safe.every(isProjectLink))
          cache.put(keyForCache, payload, ts);
        return Response.json(payload, { headers });
      } catch {
        return error(signal.aborted ? 504 : 503);
      } finally {
        gate.release();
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
