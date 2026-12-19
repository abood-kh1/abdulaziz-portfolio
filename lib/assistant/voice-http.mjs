// POST /api/voice: one spoken question in a call. The browser sends the recorded audio (multipart: audio, history,
// locale) and reads NDJSON events back:
//   { type: "heard", text }                              what the visitor said, as text
//   { type: "final", reply, spoken, audio | null }       the checked answer, the text read aloud, base64 WAV
//   { type: "error", status, error }                     no answer for this question
// The answer comes from the same grounded assistant as the chat; the voice only reads a summary of it.

import { crossOrigin, createLimiter, message, publicPayload, validHistory } from "./http.mjs";
import { VOICE_CONFIG, spokenSummary, transcriptMatches } from "./voice.mjs";

const AUDIO_TYPE = /^(audio\/[a-z0-9.+-]+)/i;

async function readBody(req, max) {
  if (!/^multipart\/form-data\s*;\s*boundary=/i.test(req.headers.get("content-type") ?? "")) throw 415;
  if (Number(req.headers.get("content-length")) > max) throw 413;
  const reader = req.body?.getReader();
  if (!reader) throw 400;
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      void reader.cancel().catch(() => {});
      throw 413;
    }
    parts.push(value);
  }
  const form = await new Response(new Blob(parts), { headers: { "content-type": req.headers.get("content-type") } }).formData();
  const audio = form.get("audio");
  const type = typeof audio === "object" && audio ? AUDIO_TYPE.exec(audio.type ?? "")?.[1]?.toLowerCase() : null;
  if (!type || !VOICE_CONFIG.audioTypes.includes(type) || audio.size < VOICE_CONFIG.minAudioBytes || audio.size > VOICE_CONFIG.maxAudioBytes) throw 400;
  const locale = form.get("locale") ?? undefined;
  if (locale !== undefined && !["ar", "en"].includes(locale)) throw 400;
  let history = [];
  const raw = form.get("history");
  if (raw !== null) {
    if (typeof raw !== "string" || raw.length > 16384) throw 400;
    history = JSON.parse(raw);
  }
  if (!validHistory(history)) throw 400;
  if ([...form.keys()].some((k) => !["audio", "history", "locale"].includes(k))) throw 400;
  return { audio, type, history, locale };
}

const TEXT = {
  ar: {
    429: "انتظر قليلاً ثم أعد المحاولة.",
    heard: "ما قدرت أسمعك منيح. ممكن تعيد السؤال؟",
    fail: "تعذّر الرد الآن. حاول مجدداً.",
    bad: "تعذّر قراءة التسجيل.",
  },
  en: {
    429: "Please wait before retrying.",
    heard: "I couldn’t hear that clearly. Could you say it again?",
    fail: "Unable to respond right now. Please retry.",
    bad: "The recording couldn’t be read.",
  },
};

/**
 * @param {object} deps
 * @param {(message: string, history: any[], signal: AbortSignal) => Promise<any>} deps.ask  grounded answer
 * @param {(audio: Blob, type: string, signal: AbortSignal) => Promise<string>} deps.transcribe
 * @param {(signal: AbortSignal) => { speak(text: string): Promise<{ wav: Buffer, transcript: string }>, close(): void } | null} deps.speech
 * @param {{ timeout?: number, daily?: number, now?: () => number, log?: (entry: Record<string, any>) => void }} [options]
 */
export function voiceHandler({ ask, transcribe, speech }, { timeout = 58000, daily = 150, now = Date.now, log = () => {} } = {}) {
  // Stricter than typing: each question costs a transcription and synthesised speech on top of the answer.
  const admit = createLimiter({ daily, maxActive: 4, perMinute: 8, burst: 2, maxClients: 1000 });
  const maxBody = VOICE_CONFIG.maxAudioBytes + 32768;
  return async function post(req) {
    const url = new URL(req.url);
    const headers = new Headers({ "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
    let lang = req.headers.get("accept-language")?.startsWith("ar") ? "ar" : "en";
    const error = (status) =>
      Response.json({ error: status === 429 ? TEXT[lang][429] : status >= 500 ? TEXT[lang].fail : TEXT[lang].bad }, { status, headers });
    if (crossOrigin(req, url)) return error(403);
    let data;
    try {
      data = await readBody(req, maxBody);
    } catch (e) {
      return error([413, 415].includes(e) ? e : 400);
    }
    if (data.locale) lang = data.locale;
    const gate = admit(req, url, headers, now());
    if (!gate.release) {
      if (gate.retryAfter) headers.set("Retry-After", gate.retryAfter);
      return error(gate.status);
    }
    const abort = new AbortController();
    const signal = AbortSignal.any([req.signal, abort.signal, AbortSignal.timeout(timeout)]);
    headers.set("Content-Type", "application/x-ndjson; charset=utf-8");
    const encoder = new TextEncoder();
    const body = new ReadableStream({
      async start(ctrl) {
        const send = (event) => {
          try {
            ctrl.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          } catch {}
        };
        const fail = (status, text) => send({ type: "error", status, error: text ?? (status === 422 ? TEXT[lang].heard : TEXT[lang].fail) });
        const t0 = now();
        let voice = null;
        try {
          let text;
          try {
            text = (await transcribe(data.audio, data.type, signal))?.replace(/\s+/g, " ").trim();
          } catch (e) {
            log({ stage: "transcribe", type: data.type, bytes: data.audio.size, error: String(e?.status ?? "") + " " + String(e?.message ?? e).slice(0, 300) });
            return fail(signal.aborted ? 504 : 503);
          }
          if (!text || !message(text) || text.length < 2) return fail(422);
          send({ type: "heard", text });
          const tHeard = now();
          // The speech connection opens while the answer is prepared.
          try {
            voice = speech(signal);
          } catch {
            voice = null;
          }
          const result = await ask(text, data.history, signal);
          const checked = publicPayload(result, signal.aborted);
          if (checked.error) return fail(checked.error);
          const reply = checked.payload;
          const spoken = spokenSummary(reply.answer, reply.language);
          const tAnswer = now();
          let audio = null;
          let voiced = "none";
          // The synthesised audio is released only when what it says is the text it was given; one more try otherwise.
          for (let attempt = 0; voice && attempt < 2 && !audio && !signal.aborted; attempt++) {
            try {
              const out = await voice.speak(spoken);
              if (transcriptMatches(spoken, out.transcript)) {
                audio = out.wav.toString("base64");
                voiced = attempt ? "retry" : "ok";
              } else voiced = "mismatch";
            } catch {
              voiced = "error";
              break;
            }
          }
          send({ type: "final", reply, spoken, audio });
          log({ heardMs: tHeard - t0, answerMs: tAnswer - tHeard, speechMs: now() - tAnswer, status: reply.status, voiced, internal: result.internal });
        } catch {
          fail(signal.aborted ? 504 : 503);
        } finally {
          voice?.close();
          gate.release();
          try {
            ctrl.close();
          } catch {}
        }
      },
      cancel() {
        abort.abort();
      },
    });
    return new Response(body, { headers });
  };
}
