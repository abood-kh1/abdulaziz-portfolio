"use client";
// Call mode for the chat: the visitor speaks, the same grounded assistant answers, and a short summary is read aloud.
// One question at a time: listen → (silence) → send → "let me check" → play the answer → listen again.
import { useEffect, useRef, useState } from "react";
import { Mic, MicOff, PhoneOff, Square } from "lucide-react";
import Buddy from "./Buddy";
import type { AssistantPublicResponse, ChatRequest } from "@/lib/assistant/types";

type Phase = "starting" | "listening" | "hearing" | "thinking" | "speaking" | "muted" | "failed";
export type VoiceTurn = { reply?: AssistantPublicResponse; error?: string; heard?: string };

const MIME = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus", "audio/webm"];
const SILENCE_MS = 1100; // a pause this long ends the question
const MIN_SPEECH_MS = 350;
const MAX_QUESTION_MS = 30000;
const IDLE_RESTART_MS = 20000; // no speech for this long: start a fresh recording so nothing old is sent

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
  const live = useRef({ phase: "starting" as Phase });
  const parts = useRef<{
    stream?: MediaStream;
    ctx?: AudioContext;
    analyser?: AnalyserNode;
    recorder?: MediaRecorder;
    chunks: Blob[];
    audio?: HTMLAudioElement;
    request?: AbortController;
    timer?: ReturnType<typeof setInterval>;
    url?: string;
    /** Stops the answer being spoken and listens again (the visitor's "stop" button). */
    interrupt?: () => void;
  }>({ chunks: [] });
  // The callbacks change on every render of the chat; the loop reads the latest ones.
  const props = useRef({ history, session, begin, finish });
  props.current = { history, session, begin, finish };

  const go = (p: Phase) => {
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
      if (P.audio) {
        P.audio.pause();
        P.audio.onended = null;
      }
      if (typeof speechSynthesis !== "undefined" && speechSynthesis.speaking) speechSynthesis.cancel();
      if (P.url) URL.revokeObjectURL(P.url);
      P.url = undefined;
    }
    function play(src: string, after?: () => void) {
      const a = P.audio;
      if (!a) return after?.();
      stopAudio();
      a.src = src;
      a.onended = () => after?.();
      a.play().catch(() => after?.());
    }

    async function ask(blob: Blob) {
      go("thinking");
      const id = props.current.begin();
      play(`/audio/thinking-${locale}.wav`);
      const request = new AbortController();
      P.request = request;
      const timer = setTimeout(() => request.abort(), 62000);
      const form = new FormData();
      form.append("audio", blob, "question");
      form.append("history", JSON.stringify(props.current.history()));
      form.append("locale", locale);
      let turn: VoiceTurn = {};
      let audio: string | null = null;
      let spoken = "";
      try {
        const res = await fetch("/api/voice", { method: "POST", body: form, headers: { "X-Chat-Session": props.current.session() }, signal: request.signal });
        if (!res.ok || !res.body) {
          const body = await res.json().catch(() => ({}));
          turn.error = typeof body.error === "string" ? body.error : label("تعذّر الرد الآن.", "Couldn’t respond right now.");
        } else {
          const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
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
              } else if (event.type === "final" && typeof event.reply?.answer === "string" && Array.isArray(event.reply.links)) {
                turn.reply = event.reply;
                audio = typeof event.audio === "string" ? event.audio : null;
                spoken = typeof event.spoken === "string" ? event.spoken : "";
              } else if (event.type === "error") turn.error = String(event.error ?? "");
              end = buffer.indexOf("\n");
            }
          }
          if (!turn.reply && !turn.error) turn.error = label("تعذّر الرد الآن.", "Couldn’t respond right now.");
        }
      } catch {
        if (state.closed) return;
        turn = { ...turn, error: label("تعذّر الاتصال بالمساعد.", "The assistant couldn’t connect.") };
      } finally {
        clearTimeout(timer);
        if (P.request === request) P.request = undefined;
      }
      if (state.closed) return;
      props.current.finish(id, turn);
      if (state.phase === "muted") return stopAudio();
      const after = () => {
        if (state.phase === "speaking") setTimeout(() => state.phase === "speaking" && listen(), 400);
      };
      if (audio) {
        const bytes = Uint8Array.from(atob(audio), (c) => c.charCodeAt(0));
        const url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
        go("speaking");
        setNote("");
        play(url, after);
        P.url = url;
        return;
      }
      // No recorded voice from the server: the browser's own voice reads the same summary, so the call still answers aloud.
      const lang = turn.reply?.language ?? locale;
      const voice = typeof speechSynthesis !== "undefined" ? speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(lang)) : undefined;
      const say = spoken || (turn.reply ? "" : (turn.error ?? ""));
      if (say && voice) {
        stopAudio();
        const u = new SpeechSynthesisUtterance(say);
        u.voice = voice;
        u.lang = voice.lang;
        u.onend = after;
        u.onerror = after;
        go("speaking");
        setNote("");
        speechSynthesis.speak(u);
        return;
      }
      stopAudio();
      setNote(turn.reply ? label("الجواب مكتوب بالشات.", "The answer is in the chat.") : (turn.error ?? ""));
      listen();
    }
    P.interrupt = () => {
      if (state.phase !== "speaking" && state.phase !== "thinking") return;
      P.request?.abort();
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
