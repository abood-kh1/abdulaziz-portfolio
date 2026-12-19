// Voice mode on top of the grounded text assistant: speech in → text → the same answerQuestion() → a short spoken
// summary out. The spoken text is derived from the already-checked answer without a model (no new facts), and the
// synthesised audio is only released when its own transcript matches that text.
//
// Speech synthesis uses the Realtime API purely as a voice (the Speech API models shut down on 2027-01-06): one
// response that reads a given text aloud. The connection is opened while the answer is being prepared.

import { normalizeForMatch } from "./text.mjs";
import { WATCHED_TECH } from "./grounding.mjs";
import { ENTITIES } from "./terminology.mjs";

export const VOICE_CONFIG = Object.freeze({
  transcribeModel: "gpt-transcribe",
  fallbackTranscribeModel: "gpt-4o-mini-transcribe",
  speechModel: "gpt-realtime-2.1-mini",
  voice: "cedar", // calm male voice
  sampleRate: 24000,
  maxAudioBytes: 1_500_000, // ~60 s of Opus; the browser stops at 30 s
  minAudioBytes: 1200,
  audioTypes: ["audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-wav", "audio/m4a", "audio/x-m4a", "audio/aac"],
  maxSpokenChars: 300, // about 15 s of speech: a call answers briefly, the details are on the screen
  speechTimeoutMs: 12000,
  transcribeTimeoutMs: 16000, // the first request; an identical one starts after `transcribeHedgeMs` if it is slow
  transcribeHedgeMs: 3500,
  fallbackTranscribeTimeoutMs: 9500, // the other model, started last
  speechHedgeMs: 4500, // a second voice starts when the first has not finished by then (or failed)
});

/** Names that are easy to mishear, given to the transcription model as keywords. */
export const TRANSCRIPTION_KEYWORDS = [
  ...new Set([
    "Abdulaziz", "Khazendar", "عبد العزيز", "الخزندار",
    "SiteAware", "Wesal", "وصال", "Mabrouk", "مبروك", "NRCP", "Agent Prompt Architect", "Doctor Solution",
    "BackendInterviewPass", "BIM Home", "BIMROBOTS", "Qibla", "Adhkar",
    // Arabic spellings that the knowledge base already knows for these names
    ...ENTITIES.flatMap((e) => e.aliases.filter((a) => /^[\u0600-\u06ff ]{4,}$/.test(a))),
    "ASP.NET Core", "C#", ".NET", "RAG", "LLM", "FastAPI", "PostgreSQL", "SignalR",
  ]),
].slice(0, 60);

const SPOKEN = {
  ar: { more: "التفاصيل والروابط على الشاشة.", rest: "وغيرها", and: " و", sep: "، ", items: "من أبرزها: " },
  en: { more: "The details and links are on your screen.", rest: "and more", and: " and ", sep: ", ", items: "These include " },
};

const stripMarkdown = (s) =>
  s
    .replace(/\[([^\]]+)\]\([^)\s]+\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** First sentences of a paragraph, up to `max` characters, cut at a sentence end. */
function sentences(text, max) {
  const parts = text.match(/[^.!?؟。]+[.!?؟。]?/g) ?? [text];
  let out = "";
  for (const p of parts) {
    if ((out + p).trim().length > max) break;
    out += p;
  }
  return (out || text.slice(0, max)).trim();
}

/**
 * A short text to read aloud, built from the checked answer only: its opening sentence(s) and, for a list, the bold
 * names of the items ("These include SiteAware, Wesal and NRCP."). Contact lists, links and labels are never read;
 * when something is left out, a pointer to the screen is added.
 */
export function spokenSummary(answer, language = "en") {
  const L = SPOKEN[language] ?? SPOKEN.en;
  const lines = String(answer).replace(/\r\n?/g, "\n").split("\n");
  const isItem = (l) => /^\s*(?:[-*•]|\d{1,2}[.)])\s+/.test(l);
  const isContact = (l) => /\]\((?:mailto:|tel:|https:\/\/(?:wa\.me|(?:www\.)?linkedin\.com|github\.com))/.test(l) || /^\s*[-*•]?\s*[^:]{1,30}:\s*\S+@\S+/.test(l);
  const LINK = "\u2063"; // a link or address inside a sentence, marked before sentences are split on "."
  const markLinks = (x) => x.replace(/\[[^\]]*\]\([^)\s]*\)|https?:\/\/\S+|[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, LINK);
  const kept = lines.filter((l) => l.trim());
  const prose = [];
  const names = [];
  let leftOut = false;
  kept.forEach((line, i) => {
    if (isContact(line)) {
      leftOut = true;
      return;
    }
    if (isItem(line)) {
      const bold = line.match(/\*\*([^*]+?)\*\*/)?.[1]?.replace(/[:：]\s*$/, "").trim();
      const plain = stripMarkdown(line.replace(/^\s*(?:[-*•]|\d{1,2}[.)])\s+/, "")).replace(/[.。]$/, "");
      const name = bold || (plain.length <= 40 && !markLinks(plain).includes(LINK) ? plain : "");
      if (name) names.push(name);
      leftOut = true;
      return;
    }
    let p = markLinks(line.trim());
    // A line that introduces what follows ("You can reach him through:") keeps only its complete sentences when contact
    // links follow, and becomes a sentence of its own before a list.
    if (/[:：]\s*$/.test(p)) {
      if (kept[i + 1] && isContact(kept[i + 1])) p = p.replace(/(^|[.!?؟]\s)[^.!?؟]*[:：]\s*$/, "$1").trim();
      else p = p.replace(/[:：]\s*$/, ".");
    }
    // Sentences that carry a link or an address are shown, not read.
    const parts = p.match(/[^.!?؟]+[.!?؟]?/g) ?? [];
    const readable = parts.filter((x) => !x.includes(LINK));
    if (readable.length < parts.length) leftOut = true;
    if (readable.length) prose.push(readable.join("").trim());
  });
  const text = stripMarkdown(prose.join(" "));
  const budget = names.length ? 200 : VOICE_CONFIG.maxSpokenChars - 40;
  let spoken;
  const labelled = prose.filter((p) => /^\*\*[^*]{1,60}\*\*/.test(p)).length;
  if (labelled >= 2) {
    // An answer to several questions: the opening sentence of each part, so that every part is heard.
    const firsts = prose.map((p) => sentences(stripMarkdown(p), 160));
    spoken = "";
    for (const f of firsts) {
      if ((spoken + " " + f).trim().length > budget) break;
      spoken = (spoken + " " + f).trim();
    }
    spoken ||= sentences(text, budget);
    if (firsts.join(" ").length < text.length || spoken.length < firsts.join(" ").length) leftOut = true;
  } else {
    spoken = sentences(text, budget);
    if (spoken.length < text.length) leftOut = true;
  }
  if (names.length) {
    const shown = names.slice(0, 3).map(stripMarkdown);
    const list = shown.length > 1 ? `${shown.slice(0, -1).join(L.sep)}${L.and}${shown.at(-1)}` : shown[0];
    spoken += `${spoken && !/[.!?؟]$/.test(spoken) ? "." : ""} ${L.items}${list}${names.length > 3 ? `${L.sep}${L.rest}` : ""}.`;
  }
  if (leftOut) spoken += ` ${L.more}`;
  return spoken.replace(/\s+/g, " ").replace(/:\s*\./g, ".").trim().slice(0, VOICE_CONFIG.maxSpokenChars);
}

const words = (s) => normalizeForMatch(s).split(" ").filter(Boolean);
const numbers = (s) => normalizeForMatch(s).match(/\d+/g) ?? [];
const tech = (s) => (normalizeForMatch(s).match(/[a-z][a-z0-9.+#-]*/g) ?? []).filter((w) => WATCHED_TECH.has(w));

/**
 * True when what the voice said (its transcript) is the text it was given: the same numbers, no technology names that
 * the text does not contain, and nearly all words present. Minor spelling differences ("عالشاشة"/"على الشاشة") pass.
 */
export function transcriptMatches(source, transcript) {
  if (!transcript?.trim()) return false;
  const src = words(source);
  const said = words(transcript);
  const sameNumbers = numbers(source).sort().join(",") === numbers(transcript).sort().join(",");
  const srcSet = new Set(src);
  const noNewTech = tech(transcript).every((t) => srcSet.has(t));
  const pool = new Set(said);
  const kept = src.filter((w) => pool.has(w)).length / Math.max(src.length, 1);
  const added = said.filter((w) => !srcSet.has(w)).length / Math.max(said.length, 1);
  return sameNumbers && noNewTech && kept >= 0.8 && added <= 0.25;
}

/** 16-bit mono PCM → WAV file bytes. */
export function wavFromPcm(pcm, rate = VOICE_CONFIG.sampleRate) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

const READER = `You are a text-to-speech voice for a professional portfolio. Read the user's text aloud exactly as written, word for word, in its own language (Arabic stays Arabic; English names are said in English). Use a warm, calm, friendly and professional tone at a natural pace. Do not add, remove, translate, answer or explain anything.`;

/**
 * Opens a speech connection right away and returns { speak(text) → Promise<{ wav, transcript }>, close() }.
 * `connect(url, headers)` returns a WebSocket-like object (global WebSocket by default).
 * @param {{ apiKey: string, model?: string, voice?: string, signal?: AbortSignal, connect?: (url: string, headers: Record<string, string>) => any, timeoutMs?: number }} options
 * @returns {{ speak(text: string, options?: { limitMs?: number }): Promise<{ wav: Buffer, transcript: string, usage: any }>, close(): void }}
 */
export function openSpeech({ apiKey, model = VOICE_CONFIG.speechModel, voice = VOICE_CONFIG.voice, signal, connect, timeoutMs = VOICE_CONFIG.speechTimeoutMs }) {
  const url = `wss://api.openai.com/v1/realtime?model=${encodeURIComponent(model)}`;
  const ws = connect ? connect(url, { Authorization: `Bearer ${apiKey}` }) : new WebSocket(url, { headers: { Authorization: `Bearer ${apiKey}` } });
  const opened = new Promise((resolve, reject) => {
    ws.addEventListener("open", () => resolve(), { once: true });
    ws.addEventListener("error", () => reject(new Error("speech connection failed")), { once: true });
  });
  opened.catch(() => {});
  const close = () => {
    try {
      ws.close();
    } catch {}
  };
  signal?.addEventListener("abort", close, { once: true });
  /** `limitMs` (optional): less time than the default, when the request has little left. */
  async function speak(text, { limitMs = timeoutMs } = {}) {
    const until = Date.now() + Math.min(timeoutMs, limitMs);
    const late = () => {
      close();
      return new Error("speech timed out");
    };
    // The connection opening counts against the same limit: one that never opens must not hold the request.
    let wait;
    const expired = new Promise((_, reject) => {
      wait = setTimeout(() => reject(late()), Math.max(0, until - Date.now()));
    });
    await Promise.race([opened, expired]).finally(() => clearTimeout(wait));
    return new Promise((resolve, reject) => {
      const chunks = [];
      let transcript = "";
      const timer = setTimeout(() => reject(late()), Math.max(0, until - Date.now()));
      const done = (fn) => {
        clearTimeout(timer);
        ws.removeEventListener("message", onMessage);
        fn();
      };
      function onMessage(e) {
        let ev;
        try {
          ev = JSON.parse(typeof e.data === "string" ? e.data : Buffer.from(e.data).toString());
        } catch {
          return;
        }
        if (ev.type === "response.output_audio.delta") chunks.push(Buffer.from(ev.delta, "base64"));
        else if (ev.type === "response.output_audio_transcript.done") transcript = ev.transcript ?? "";
        else if (ev.type === "error") done(() => reject(new Error("speech error")));
        else if (ev.type === "response.done")
          done(() =>
            ev.response?.status === "completed" && chunks.length
              ? resolve({ wav: wavFromPcm(Buffer.concat(chunks)), transcript, usage: ev.response.usage ?? null })
              : reject(new Error("speech incomplete")),
          );
      }
      ws.addEventListener("message", onMessage);
      ws.addEventListener("close", () => done(() => reject(new Error("speech connection closed"))), { once: true });
      ws.send(
        JSON.stringify({
          type: "response.create",
          response: {
            conversation: "none",
            output_modalities: ["audio"],
            instructions: READER,
            audio: { output: { voice, format: { type: "audio/pcm", rate: VOICE_CONFIG.sampleRate } } },
            input: [{ type: "message", role: "user", content: [{ type: "input_text", text }] }],
          },
        }),
      );
    });
  }
  return { speak, close };
}
