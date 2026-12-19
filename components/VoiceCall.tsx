"use client";
// Call mode for the chat: the visitor speaks, the same grounded assistant answers, and a short summary is read aloud.
// One question at a time: listen → (silence) → send → "let me check" → play the answer → listen again.
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Square } from "lucide-react";
import Buddy from "./Buddy";
import type { AssistantPublicResponse, ChatRequest } from "@/lib/assistant/types";

type Phase = "starting" | "listening" | "hearing" | "thinking" | "speaking" | "muted" | "failed";
type Clip = "retry" | "busy" | "unheard";
const clipFor = (status: number): Clip => (status === 429 ? "busy" : status === 422 ? "unheard" : "retry");
export type VoiceTurn = { reply?: AssistantPublicResponse; error?: string; heard?: string };

const MIME = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];
const SILENCE_MS = 1100; // a pause this long ends the question
const MIN_SPEECH_MS = 350;
const MAX_QUESTION_MS = 30000;
const IDLE_RESTART_MS = 20000; // no speech for this long: start a fresh recording so nothing old is sent
const VOICE_WAIT_MS = 9000; // longest wait for the server's recording once the answer is on screen

// The call speaks with a man's voice. The server's recordings use one; when the browser's own voice has to read, a male
// voice is chosen by its name (the platforms do not report a voice's gender).
const MALE = /\b(majed|maged|tarik|naayf|hamed|shakir|omar|bassel|daniel|aaron|arthur|alex|fred|tom|evan|nathan|gordon|reed|rishi|oliver|david|mark|guy|ryan|andrew|brian|christopher|eric|roger|steffan|william|thomas|james|male)\b/i;
const FEMALE = /\b(samantha|karen|moira|tessa|victoria|allison|ava|susan|zira|hazel|laila|mariam|salma|zariyah|amina|hoda|aria|jenny|michelle|sonia|libby|emma|serena|fiona|kate|nicky|female)\b/i;
function maleVoice(lang: string) {
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
  const score = (v: SpeechSynthesisVoice) => (MALE.test(v.name) ? 4 : 0) - (FEMALE.test(v.name) ? 4 : 0) + (v.localService ? 1 : 0);
  return voices.sort((a, b) => score(b) - score(a))[0];
}

/** The first lines of a written answer, as plain speech (for a reply that came without a spoken summary). */
function opening(answer: string, lang: string) {
  // Lines with a link, an address or a number (the contact list) are shown, never read out.
  const lines = answer
    .split("\n")
    .filter((l) => !/\]\(|https?:|@|\+?\d[\d\s-]{6,}/.test(l))
    .map((l) => l.replace(/[*_`#>|]/g, "").replace(/^\s*(?:[-•]|\d+[.)])\s*/, "").replace(/[:：]\s*$/, ".").trim())
    .filter(Boolean);
  let out = "";
  for (const l of lines) {
    if (out && out.length + l.length > 260) break;
    out += (out ? " " : "") + l;
  }
  return `${out.slice(0, 320)} ${lang === "ar" ? "التفاصيل على الشاشة." : "The details are on your screen."}`;
}

export default function VoiceCall({
  locale,
  audio: player,
  history,
  session,
  begin,
  finish,
  end,
}: {
  locale: "ar" | "en";
  /** Created and unlocked inside the click that opened the call (iOS plays later audio only then). */
  audio: HTMLAudioElement;
  history: () => ChatRequest["history"];
  session: () => string;
  /** A new question was sent; returns the row id that `finish` updates. */
  begin: () => string;
  finish: (id: string, turn: VoiceTurn) => void;
  end: () => void;
}) {
  const ar = locale === "ar";
  const label = (a: string, b: string) => (ar ? a : b);
  const [phase, setPhase] = useState<Phase>("starting");
  const [note, setNote] = useState("");
  const [level, setLevel] = useState(0);
  const live = useRef({ phase: "starting" as Phase, since: 0 });
  const parts = useRef<{
    stream?: MediaStream;
    ctx?: AudioContext;
    analyser?: AnalyserNode;
    recorder?: MediaRecorder;
    chunks: Blob[];
    audio?: HTMLAudioElement;
    request?: AbortController;
    timer?: ReturnType<typeof setInterval>;
    /** Ends a recording or the browser's voice that never reports finishing. */
    guard?: ReturnType<typeof setTimeout>;
    url?: string;
    /** Stops the answer being spoken and listens again (the visitor's "stop" button). */
    interrupt?: () => void;
  }>({ chunks: [] });
  // The callbacks change on every render of the chat; the loop reads the latest ones.
  const props = useRef({ history, session, begin, finish });
  props.current = { history, session, begin, finish };

  const go = (p: Phase) => {
    if (live.current.phase !== p) live.current.since = performance.now();
    live.current.phase = p;
    setPhase(p);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: one call per mount; the loop reads state through refs
  useEffect(() => {
    const P = parts.current;
    // Each mount has its own "closed" flag: a remount (or React's development double mount) must not revive the loop of
    // the previous one when its microphone request resolves late.
    const run = { closed: false };
    const state = {
      get closed() {
        return run.closed;
      },
      get phase() {
        return live.current.phase;
      },
    };
    let floor = 0.01;
    let speechSince = 0;
    let lastVoice = 0;
    let recordingSince = 0;
    // The mic is not listened to while the answer plays (laptop speakers would be heard as a new question), and for a
    // moment after it ends, while the echo dies away.
    let deafUntil = 0;
    let resumedAt = 0;

    const mime = () => (typeof MediaRecorder !== "undefined" ? MIME.find((m) => MediaRecorder.isTypeSupported(m)) : undefined);

    function discard() {
      const r = P.recorder;
      P.recorder = undefined;
      try {
        if (r && r.state !== "inactive") {
          r.ondataavailable = null;
          r.onstop = null;
          r.stop();
        }
      } catch {}
    }
    function record() {
      discard();
      if (state.closed || !P.stream) return;
      const type = mime();
      const recorder = new MediaRecorder(P.stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      P.chunks = [];
      recorder.ondataavailable = (e) => e.data.size && P.chunks.push(e.data);
      recorder.start(250);
      P.recorder = recorder;
      recordingSince = performance.now();
      speechSince = 0;
      lastVoice = 0;
    }
    function stopRecorder(): Promise<Blob | null> {
      const r = P.recorder;
      P.recorder = undefined;
      if (!r || r.state === "inactive") return Promise.resolve(null);
      return new Promise((resolve) => {
        r.onstop = () => resolve(new Blob(P.chunks, { type: r.mimeType.split(";")[0] || "audio/webm" }));
        r.stop();
      });
    }
    function listen() {
      if (state.closed) return;
      go("listening");
      setNote("");
      deafUntil = performance.now() + 350;
      record();
    }
    function stopAudio() {
      clearTimeout(P.guard);
      if (P.audio) {
        P.audio.pause();
        P.audio.onended = null;
        P.audio.onerror = null;
        P.audio.onloadedmetadata = null;
      }
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
      if (P.url) URL.revokeObjectURL(P.url);
      P.url = undefined;
    }
    /** Plays a recording, then `after` once: when it ends, fails, or (a stalled player) its time has clearly passed. */
    function play(src: string, after?: () => void) {
      const a = P.audio;
      if (!a) return after?.();
      stopAudio();
      let done = false;
      const once = () => {
        if (done) return;
        done = true;
        clearTimeout(P.guard);
        after?.();
      };
      a.src = src;
      a.onended = once;
      a.onerror = once;
      a.onloadedmetadata = () => {
        clearTimeout(P.guard);
        if (Number.isFinite(a.duration)) P.guard = setTimeout(once, a.duration * 1000 + 4000);
      };
      P.guard = setTimeout(once, 45000);
      a.play().catch(once);
    }
    /**
     * The browser's own voice reads the text when the server sent no recording. Sentence by sentence (some browsers cut
     * one long utterance short), in the reply's language even without a matching voice, and with a time limit: on
     * iPhones the voice can stay silent without ever reporting that it finished, and the call must not wait forever.
     */
    function sayAloud(text: string, lang: string, after: () => void) {
      if (typeof speechSynthesis === "undefined" || !text.trim()) return after();
      stopAudio();
      const voice = maleVoice(lang);
      // No voice known to be a man's on this device: the one there is reads a little lower.
      const pitch = voice && MALE.test(voice.name) ? 1 : 0.8;
      const parts = text.match(/[^.!?؟\n]+[.!?؟]*/g)?.map((t) => t.trim()).filter(Boolean) ?? [text];
      let done = false;
      const once = () => {
        if (done) return;
        done = true;
        clearTimeout(P.guard);
        after();
      };
      parts.forEach((part, i) => {
        const u = new SpeechSynthesisUtterance(part);
        if (voice) u.voice = voice;
        u.lang = voice?.lang ?? (lang === "ar" ? "ar-SA" : "en-US");
        u.pitch = pitch;
        if (i === parts.length - 1) u.onend = once;
        u.onerror = once;
        speechSynthesis.speak(u);
      });
      P.guard = setTimeout(once, 4000 + text.length * 110);
    }

    /**
     * The question as text, through the chat: used when the voice request was cut off after the words were heard.
     * Returns the reply, or the server's own error message; throws only when the connection fails again.
     */
    async function askByText(text: string, signal: AbortSignal): Promise<[VoiceTurn, Clip]> {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-Chat-Session": props.current.session() },
        body: JSON.stringify({ message: text, history: props.current.history(), locale } satisfies ChatRequest),
        signal,
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && typeof body?.answer === "string" && Array.isArray(body.links)) return [{ heard: text, reply: body }, "retry"];
      return [{ heard: text, error: typeof body?.error === "string" ? body.error : label("تعذّر الرد الآن.", "Couldn’t respond right now.") }, clipFor(res.status)];
    }

    async function ask(blob: Blob) {
      go("thinking");
      const id = props.current.begin();
      play(`/audio/thinking-${locale}.wav`);
      const request = new AbortController();
      P.request = request;
      // The server always answers within a minute; this only covers a connection that hangs without closing.
      const timer = setTimeout(() => request.abort(), 75000);
      const form = new FormData();
      form.append("audio", blob, "question");
      form.append("history", JSON.stringify(props.current.history()));
      form.append("locale", locale);
      let turn: VoiceTurn = {};
      let audio: string | null = null;
      let spoken = "";
      // Errors are said by recordings in the same voice as the answers: "couldn't hear you", "too many", "try again".
      let clip: Clip = "retry";
      try {
        try {
          const res = await fetch("/api/voice", { method: "POST", body: form, headers: { "X-Chat-Session": props.current.session() }, signal: request.signal });
          if (!res.ok || !res.body) {
            const body = await res.json().catch(() => ({}));
            turn.error = typeof body.error === "string" ? body.error : label("تعذّر الرد الآن.", "Couldn’t respond right now.");
            clip = clipFor(res.status);
          } else {
            const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
            let voiceWait: ReturnType<typeof setTimeout> | undefined;
            let buffer = "";
            for (;;) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += value;
              let end = buffer.indexOf("\n");
              while (end >= 0) {
                const event = JSON.parse(buffer.slice(0, end));
                buffer = buffer.slice(end + 1);
                if (event.type === "heard" && typeof event.text === "string") {
                  turn.heard = event.text;
                  props.current.finish(id, { heard: event.text });
                } else if ((event.type === "reply" || event.type === "final") && typeof event.reply?.answer === "string" && Array.isArray(event.reply.links)) {
                  // The answer is shown as soon as it exists; its voice follows.
                  turn = { ...turn, reply: event.reply, error: undefined };
                  spoken = typeof event.spoken === "string" ? event.spoken : "";
                  if (typeof event.audio === "string") audio = event.audio;
                  if (!state.closed) props.current.finish(id, turn);
                  // The recording usually follows within seconds; when it is late, the browser's voice reads instead
                  // of keeping the visitor waiting in silence.
                  if (!audio) voiceWait = setTimeout(() => void reader.cancel().catch(() => {}), VOICE_WAIT_MS);
                } else if (event.type === "audio" && typeof event.audio === "string") {
                  audio = event.audio;
                  clearTimeout(voiceWait);
                }
                else if (event.type === "error") {
                  turn.error = String(event.error ?? "");
                  clip = clipFor(Number(event.status));
                }
                end = buffer.indexOf("\n");
              }
            }
            clearTimeout(voiceWait);
            if (!turn.reply && !turn.error) throw Error("cut off");
          }
        } catch {
          if (state.closed) return;
          if (P.request !== request) {
            // The visitor pressed stop before the answer came.
            if (!turn.reply) props.current.finish(id, { ...turn, error: label("توقّف هذا السؤال.", "This question was stopped.") });
            return;
          }
          // Cut off after the answer arrived: only its recording is missing, and the browser's voice reads it instead.
          // Cut off before, with the words already heard: the same question is asked once more, as text.
          if (!turn.reply && turn.heard) {
            setNote(label("لحظة، بكمّل…", "One moment…"));
            try {
              [turn, clip] = await askByText(turn.heard, request.signal);
            } catch {
              if (state.closed) return;
              if (P.request !== request) return props.current.finish(id, { ...turn, error: label("توقّف هذا السؤال.", "This question was stopped.") });
              turn = { ...turn, error: label("تعذّر الاتصال بالمساعد.", "The assistant couldn’t connect.") };
            }
          } else if (!turn.reply) turn = { ...turn, error: label("تعذّر الاتصال بالمساعد.", "The assistant couldn’t connect.") };
        }
      } finally {
        clearTimeout(timer);
        if (P.request === request) P.request = undefined;
      }
      if (state.closed) return;
      props.current.finish(id, turn);
      if (state.phase === "muted") return stopAudio();
      if (state.phase !== "thinking") return; // the visitor pressed stop meanwhile
      const after = () => {
        if (state.phase === "speaking") setTimeout(() => state.phase === "speaking" && listen(), 400);
      };
      go("speaking");
      setNote("");
      if (audio) {
        const bytes = Uint8Array.from(atob(audio), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
        play(url, after);
        P.url = url;
        return;
      }
      if (!turn.reply) return play(`/audio/${clip}-${locale}.wav`, after);
      // No recording from the server: the browser's own voice reads the same summary, so the call always answers
      // aloud. A reply without a summary (the text chat's) is read from its opening lines.
      const lang = turn.reply.language ?? locale;
      sayAloud(spoken || opening(turn.reply.answer, lang), lang, after);
    }
    P.interrupt = () => {
      if (state.phase !== "speaking" && state.phase !== "thinking") return;
      const request = P.request;
      P.request = undefined;
      request?.abort();
      stopAudio();
      listen();
    };

    function tick() {
      if (state.closed) return;
      const an = P.analyser;
      if (!an) return;
      const data = new Float32Array(an.fftSize);
      an.getFloatTimeDomainData(data);
      let sum = 0;
      for (const v of data) sum += v * v;
      const rms = Math.sqrt(sum / data.length);
      const now = performance.now();
      setLevel(Math.min(1, rms / Math.max(floor * 6, 0.05)));
      const phase = state.phase;
      // A phone can suspend the audio input (a notification, another app's sound); it is resumed, or nothing is heard.
      if (P.ctx && P.ctx.state !== "running" && now - resumedAt > 2000) {
        resumedAt = now;
        void P.ctx.resume().catch(() => {});
      }
      // Last resort: no phase may hold the call for good, whatever the network or the browser's voice does.
      const held = now - live.current.since;
      if ((phase === "thinking" && held > 90000) || (phase === "speaking" && held > 60000) || (phase === "hearing" && held > MAX_QUESTION_MS + 5000)) {
        const request = P.request;
        P.request = undefined;
        request?.abort();
        stopAudio();
        listen();
        return;
      }
      if ((phase === "listening" || phase === "hearing") && now >= deafUntil) {
        const loud = rms > Math.max(floor * 3, 0.012);
        if (!loud && !speechSince) floor = floor * 0.98 + rms * 0.02;
        if (loud) {
          lastVoice = now;
          speechSince ||= now;
          if (phase === "listening" && now - speechSince > 120) go("hearing");
        } else if (speechSince && now - lastVoice > 400 && now - speechSince < MIN_SPEECH_MS) speechSince = 0; // a click or a cough
        const spoke = speechSince && lastVoice - speechSince >= MIN_SPEECH_MS;
        if ((spoke && now - lastVoice > SILENCE_MS) || (speechSince && now - speechSince > MAX_QUESTION_MS)) {
          speechSince = 0;
          stopRecorder().then((blob) => {
            if (state.closed) return;
            if (blob && blob.size > 1200) ask(blob);
            else listen();
          });
          go("thinking");
        } else if (!speechSince && now - recordingSince > IDLE_RESTART_MS) {
          stopRecorder().then(() => state.phase === "listening" && record());
        }
      }
    }

    (async () => {
      P.audio = player;
      // Chrome lists its voices only after a first call; the fallback voice must be ready when an answer arrives.
      if (typeof speechSynthesis !== "undefined") speechSynthesis.getVoices();
      try {
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") throw Error("unsupported");
        P.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        if (state.closed) {
          for (const t of P.stream.getTracks()) t.stop();
          return;
        }
        P.ctx = new AudioContext();
        await P.ctx.resume().catch(() => {});
        P.analyser = P.ctx.createAnalyser();
        P.analyser.fftSize = 1024;
        P.ctx.createMediaStreamSource(P.stream).connect(P.analyser);
        listen();
        // A timer, not animation frames: those stop when the tab is in the background, and the call goes on there.
        P.timer = setInterval(tick, 50);
      } catch (e) {
        console.warn("[call] could not start:", e);
        go("failed");
        setNote(
          (e as Error)?.message === "unsupported"
            ? label("متصفحك ما بيدعم المكالمات الصوتية.", "Your browser doesn’t support voice calls.")
            : label("ما قدرت أوصل للمايكروفون. اسمح بالوصول إليه وجرّب مرة ثانية.", "I couldn’t access the microphone. Allow access and try again."),
        );
      }
    })();

    return () => {
      run.closed = true;
      clearInterval(P.timer);
      P.request?.abort();
      discard();
      stopAudio();
      if (P.audio) P.audio.src = "";
      for (const t of P.stream?.getTracks() ?? []) t.stop();
      void P.ctx?.close().catch(() => {});
      parts.current = { chunks: [] };
    };
  }, [locale, player]);

  function toggleMute() {
    const P = parts.current;
    const muted = live.current.phase === "muted";
    for (const t of P.stream?.getAudioTracks() ?? []) t.enabled = muted;
    if (!muted) {
      P.audio?.pause();
      if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
      try {
        if (P.recorder && P.recorder.state !== "inactive") {
          P.recorder.onstop = null;
          P.recorder.stop();
        }
      } catch {}
      P.recorder = undefined;
      go("muted");
      setNote("");
    } else if (P.stream) {
      go("listening");
      const type = MIME.find((m) => MediaRecorder.isTypeSupported(m));
      const recorder = new MediaRecorder(P.stream, type ? { mimeType: type, audioBitsPerSecond: 32000 } : undefined);
      P.chunks = [];
      recorder.ondataavailable = (e) => e.data.size && P.chunks.push(e.data);
      recorder.start(250);
      P.recorder = recorder;
    }
  }

  const status: Record<Phase, string> = {
    starting: label("بجهّز المكالمة…", "Starting the call…"),
    listening: label("بسمعك… احكي سؤالك", "Listening… ask your question"),
    hearing: label("بسمعك…", "Listening…"),
    thinking: label("خليني أشوف…", "Let me check…"),
    speaking: label("بحكي… اضغط ⏹ لتقاطعني", "Speaking… tap ⏹ to interrupt"),
    muted: label("المايك مكتوم", "Microphone muted"),
    failed: label("المكالمة ما اشتغلت", "The call couldn’t start"),
  };
  return (
    <div className="ak-call" data-phase={phase} style={{ "--level": level } as React.CSSProperties}>
      <span className="ak-call-face ak-face" data-busy={phase === "thinking" || undefined}>
        <Buddy />
      </span>
      <div className="ak-call-status" aria-live="polite">
        <strong>{status[phase]}</strong>
        {note && <small>{note}</small>}
      </div>
      <div className="ak-call-actions">
        {(phase === "speaking" || phase === "thinking") && (
          <button
            type="button"
            className="ak-call-stop"
            aria-label={label("أوقف وخليني أحكي", "Stop and let me talk")}
            title={label("أوقف وخليني أحكي", "Stop and let me talk")}
            onClick={() => parts.current.interrupt?.()}
          >
            <Square size={18} />
          </button>
        )}
        {phase !== "failed" && (
          <button
            type="button"
            className="ak-call-mute"
            aria-pressed={phase === "muted"}
            aria-label={phase === "muted" ? label("شغّل المايك", "Unmute") : label("اكتم المايك", "Mute")}
            title={phase === "muted" ? label("شغّل المايك", "Unmute") : label("اكتم المايك", "Mute")}
            disabled={phase === "starting"}
            onClick={toggleMute}
          >
            {phase === "muted" ? <MicOff size={20} /> : <Mic size={20} />}
          </button>
        )}
        <button type="button" className="ak-call-end" aria-label={label("إنهاء المكالمة", "End call")} title={label("إنهاء المكالمة", "End call")} onClick={end}>
          <PhoneOff size={20} />
        </button>
      </div>
    </div>
  );
}
