"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  ArrowUpRight,
  AtSign,
  Code2,
  CornerDownRight,
  ExternalLink,
  LayoutGrid,
  Mail,
  MessageCircle,
  Mic,
  Minus,
  Phone,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  UserRound,
} from "lucide-react";
import Buddy from "./Buddy";
import VoiceCall, { type VoiceTurn } from "./VoiceCall";
import AnswerText, { linkHrefs } from "./AnswerText";
import type { AssistantPublicResponse, AssistantLink, ChatRequest } from "@/lib/assistant/types";

type Lead = { text: string; language: "ar" | "en" };
async function readReply(res: Response, show: (lead: Lead) => void) {
  if (!res.headers.get("content-type")?.includes("application/x-ndjson")) return res.json();
  if (!res.body) throw Error();
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) throw Error("Incomplete response");
      buffer += value;
      let end = buffer.indexOf("\n");
      while (end >= 0) {
        const event = JSON.parse(buffer.slice(0, end));
        buffer = buffer.slice(end + 1);
        if (event.type === "final") return event.reply;
        if (event.type !== "opening" || typeof event.text !== "string") throw Error();
        show(event);
        end = buffer.indexOf("\n");
      }
    }
  } finally {
    reader.releaseLock();
  }
}
type Row = {
  q: string;
  voice?: boolean;
  lead?: Lead;
  reply?: AssistantPublicResponse;
  error?: string;
};
const icons = {
  email: Mail,
  linkedin: UserRound,
  github: Code2,
  whatsapp: MessageCircle,
  website: ExternalLink,
  portfolio: LayoutGrid,
};
function Card({ link, leave }: { link: AssistantLink; leave: () => void }) {
  const Icon = icons[link.kind] ?? AtSign;
  // A project's place in this portfolio: close the chat and let the Projects section scroll to the card.
  if (link.kind === "portfolio") {
    if (!/^#(?:project-[a-z0-9-]+|more-projects)$/.test(link.href)) return null;
    return (
      <a
        className="ak-link"
        href={link.href}
        onClick={(e) => {
          e.preventDefault();
          leave();
          if (location.hash !== link.href) history.pushState(null, "", link.href);
          dispatchEvent(new HashChangeEvent("hashchange"));
        }}
      >
        <Icon size={18} />
        <span>
          {link.label}
          <bdi>{link.text}</bdi>
        </span>
        <CornerDownRight size={15} />
      </a>
    );
  }
  if (!/^(https:\/\/|mailto:)/i.test(link.href)) return null;
  // A website card labelled with its own address shows it once.
  const bare = (s: string) => s.replace(/^https?:\/\//, "").replace(/\/$/, "");
  const sameAsLabel = bare(link.text) === bare(link.label);
  return (
    <a className="ak-link" href={link.href} target="_blank" rel="noopener noreferrer nofollow">
      <Icon size={18} />
      <span>
        {sameAsLabel ? <bdi dir="ltr" className="ak-only">{link.label}</bdi> : link.label}
        {!sameAsLabel && <bdi dir="ltr">{link.text}</bdi>}
      </span>
      <ArrowUpRight size={15} />
    </a>
  );
}
function Reply({ reply: r, leave }: { reply: AssistantPublicResponse; leave: () => void }) {
  // Contact lines ("- Email: [..](mailto:..)") are shown as the link cards below, not twice.
  const text = r.answer.replace(/^- .*?: \[[^\]]*\]\([^\n]*\)$/gm, "").trim();
  // Approved website links already clickable inside the text are not repeated as cards.
  const inText = linkHrefs(text);
  const cards = r.links.filter((l) => !(l.kind === "website" && inText.has(l.href)));
  return (
    <div className="ak-answer" lang={r.language} dir={r.language === "ar" ? "rtl" : "ltr"}>
      <AnswerText text={text} allowed={new Set(r.links.map((l) => l.href))} />
      {cards.length > 0 && (
        <div className="ak-links">
          {cards.map((link) => (
            <Card key={link.href} link={link} leave={leave} />
          ))}
        </div>
      )}
    </div>
  );
}

// The last exchanges, with the assistant's answers shortened: they let the server resolve "it" or "the second one".
function historyOf(rows: Row[]): ChatRequest["history"] {
  return rows
    .filter((x) => x.reply && x.q)
    .slice(-6)
    .flatMap((x) => {
      // biome-ignore lint/suspicious/noControlCharactersInRegex: the server rejects control characters
      const said = (x.reply?.answer ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e]/g, "").replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim().slice(0, 600);
      return [
        { role: "user" as const, content: x.q.slice(0, 1000) },
        ...(/[\p{L}\p{N}]/u.test(said) ? [{ role: "assistant" as const, content: said }] : []),
      ];
    });
}
// A short silent WAV: playing it inside the call button's click unlocks the audio element on iOS.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

export default function Chat({
  locale,
  open,
  close,
  ask,
}: {
  locale: "ar" | "en";
  open: boolean;
  close: () => void;
  ask?: { text: string; n: number };
}) {
  const ar = locale === "ar";
  const label = (a: string, b: string) => (ar ? a : b);
  const session = useRef("");
  const modal = useRef<HTMLDialogElement>(null),
    input = useRef<HTMLTextAreaElement>(null),
    log = useRef<HTMLDivElement>(null);
  const task = useRef<AbortController | null>(null);
  const [rows, set] = useState<(Row & { id: string })[]>([]),
    [draft, write] = useState(""),
    [pending, busy] = useState(false),
    [call, setCall] = useState<HTMLAudioElement | null>(null);
  const rowsNow = useRef(rows);
  rowsNow.current = rows;
  function startCall() {
    stop();
    const audio = new Audio();
    audio.preload = "auto";
    audio.src = SILENCE;
    void audio.play().catch(() => {});
    // iPhones also let the page's own voice speak later only if it first spoke inside a tap: a silent word, now.
    if (typeof speechSynthesis !== "undefined") {
      const hush = new SpeechSynthesisUtterance(" ");
      hush.volume = 0;
      speechSynthesis.speak(hush);
    }
    setCall(audio);
  }
  function endCall() {
    call?.pause();
    setCall(null);
    // Spoken questions that never got an answer are not left hanging.
    set((rs) => rs.filter((r) => r.q || r.reply || r.error));
  }
  const title = label("مساعد عبد العزيز", "Abdulaziz’s Assistant");
  useEffect(() => {
    const d = modal.current;
    if (!d) return;
    if (!open) {
      d.close();
      return;
    }
    d.showModal();
    const vv = window.visualViewport;
    const fit = () => {
      d.style.setProperty("--vh", (vv?.height ?? innerHeight) + "px");
      d.style.setProperty("--offset", (vv?.offsetTop ?? 0) + "px");
    };
    fit();
    vv?.addEventListener("resize", fit);
    vv?.addEventListener("scroll", fit);
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (matchMedia("(pointer:fine)").matches) input.current?.focus();
    return () => {
      document.body.style.overflow = old;
      vv?.removeEventListener("resize", fit);
      vv?.removeEventListener("scroll", fit);
      d.close();
    };
  }, [open]);
  useEffect(() => () => task.current?.abort(), []);
  // Closing the chat hangs up.
  useEffect(() => {
    if (!open && call) endCall();
  });
  // A question picked from the launcher's speech bubble is sent on arrival.
  const asked = useRef(0);
  useEffect(() => {
    if (!open || !ask || asked.current === ask.n) return;
    asked.current = ask.n;
    send(ask.text);
  });
  useEffect(() => {
    const box = input.current;
    if (!box || !open) return;
    box.value = draft;
    box.style.height = "auto";
    box.style.height = Math.min(box.scrollHeight, 110) + "px";
  }, [draft, open]);
  useEffect(() => {
    if (open && log.current && (rows.length || pending)) log.current.scrollTop = log.current.scrollHeight;
  }, [rows, open, pending]);
  function stop() {
    task.current?.abort();
    task.current = null;
    busy(false);
  }
  function reset() {
    if (call) endCall();
    stop();
    set([]);
    write("");
    input.current?.focus();
  }
  async function send(value: string, retry = false) {
    const q = value.trim();
    if (!q || task.current || q.length > 1000) return;
    const controller = new AbortController();
    task.current = controller;
    const base = retry ? rows.slice(0, -1) : rows;
    const history = historyOf(base);
    const id = crypto.randomUUID();
    const update = (row: Row) => set([...base, { ...row, id }]);
    update({ q });
    busy(true);
    if (!retry) write("");
    let lead: Lead | undefined;
    const timer = setTimeout(() => controller.abort(), 56000);
    try {
      session.current ||= crypto.randomUUID();
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          Accept: "application/x-ndjson",
          "Content-Type": "application/json",
          "X-Chat-Session": session.current,
        },
        body: JSON.stringify({
          message: q,
          history,
          locale,
        } satisfies ChatRequest),
        signal: controller.signal,
      });
      const reply = await readReply(res, (part) => {
        if (task.current !== controller) return;
        lead = part;
        update({ q, lead });
      });
      if (task.current !== controller) return;
      if (!res.ok) {
        update({
          q,
          error:
            res.status === 429
              ? label("طلبات كثيرة. انتظر قليلاً.", "Too many messages. Please wait a moment.")
              : res.status === 400
                ? label("تحقق من سؤالك.", "Check your question.")
                : label("تعذّر الرد الآن.", "Couldn’t respond right now."),
        });
        return;
      }
      if (typeof reply.answer !== "string" || !Array.isArray(reply.links)) throw Error();
      update({
        q,
        reply,
        lead: lead && !reply.answer.startsWith(lead.text) ? lead : undefined,
      });
    } catch {
      if (task.current === controller)
        update({
          q,
          lead,
          error: label("تعذّر الاتصال بالمساعد.", "The assistant couldn’t connect."),
        });
    } finally {
      clearTimeout(timer);
      if (task.current === controller) {
        task.current = null;
        busy(false);
      }
    }
  }
  const suggestions = ar
    ? ["مين عبد العزيز؟", "شو خبراته العملية؟", "احكيلي عن مشاريعه", "كيف ممكن أتواصل معه؟"]
    : [
        "Who is Abdulaziz?",
        "What’s his work experience?",
        "Explore his AI projects",
        "How can I contact him?",
      ];
  return (
    <dialog
      className="ak-chat"
      ref={modal}
      aria-labelledby="ak-title"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="ak-inner">
        <header>
          <span className="ak-mark ak-face" data-busy={pending || undefined}>
            <Buddy />
          </span>
          <div>
            <strong id="ak-title">{title}</strong>
            <small>{label("مساعد الذكاء الاصطناعي", "AI portfolio assistant")}</small>
          </div>
          {!call && (
            <button
              type="button"
              className="ak-call-start"
              aria-label={label("مكالمة صوتية", "Voice call")}
              title={label("مكالمة صوتية", "Voice call")}
              onClick={startCall}
            >
              <Phone />
            </button>
          )}
          <button
            type="button"
            aria-label={label("محادثة جديدة", "New conversation")}
            title={label("محادثة جديدة", "New conversation")}
            onClick={reset}
          >
            <Plus />
          </button>
          <button type="button" aria-label={label("تصغير", "Minimize")} onClick={close}>
            <Minus />
          </button>
        </header>
        <div className="ak-log" ref={log} role="log" aria-live="polite">
          {!rows.length && (
            <div className="ak-start">
              <h2>{label("أهلًا وسهلًا!", "Hi, welcome!")}</h2>
              <p>
                {label(
                  "أنا مساعد عبد العزيز. بقدر أعرّفك على خبراته ومهاراته ومشاريعه، أو أوصلك فيه مباشرة.",
                  "I’m Abdulaziz’s AI assistant. Explore his work, skills and projects, or get in touch with him directly.",
                )}
              </p>
              {suggestions.map((s) => (
                <button type="button" key={s} onClick={() => send(s)}>
                  {s}
                  <CornerDownRight size={16} />
                </button>
              ))}
            </div>
          )}
          {rows.map(({ q, voice, lead, reply, error, id }, i) => (
            <div key={id} className="ak-turn">
              <div className="ak-q" dir="auto" data-voice={voice || undefined}>
                {voice && <Mic size={14} aria-label={label("سؤال صوتي", "Spoken question")} />}
                {q || (
                  <span className="ak-hearing">
                    {reply || error ? label("سؤال صوتي", "Spoken question") : label("بحوّل كلامك لنص…", "Transcribing…")}
                  </span>
                )}
              </div>
              {lead && (
                <div
                  className="ak-answer ak-opening"
                  lang={lead.language}
                  dir={lead.language === "ar" ? "rtl" : "ltr"}
                >
                  <AnswerText text={lead.text} />
                </div>
              )}
              {reply && <Reply reply={reply} leave={close} />}
              {error && (
                <div role="alert">
                  {error}{" "}
                  {i === rows.length - 1 && !voice && (
                    <button type="button" className="ak-retry" onClick={() => send(q, true)}>
                      <RotateCcw size={15} />
                      {label("حاول مجدداً", "Retry")}
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          {pending && (
            <div className="ak-thinking">
              <Sparkles size={16} />
              {label("براجع المعلومات…", "Checking the details…")}
            </div>
          )}
        </div>
        <footer>
          {call ? (
            <VoiceCall
              locale={locale}
              audio={call}
              session={() => {
                if (!session.current) session.current = crypto.randomUUID();
                return session.current;
              }}
              history={() => historyOf(rowsNow.current)}
              begin={() => {
                const id = crypto.randomUUID();
                set((rs) => [...rs, { q: "", voice: true, id }]);
                return id;
              }}
              finish={(id: string, t: VoiceTurn) =>
                set((rs) =>
                  rs.map((r) =>
                    r.id !== id ? r : { ...r, q: t.heard ?? r.q, reply: t.reply ?? r.reply, error: t.reply ? undefined : (t.error ?? r.error) },
                  ),
                )
              }
              end={endCall}
            />
          ) : (
          <div className="ak-compose">
            <textarea
              rows={1}
              ref={input}
              value={draft}
              maxLength={1000}
              dir="auto"
              aria-label={label("سؤالك", "Your question")}
              placeholder={label("اكتب سؤالك…", "Ask a question…")}
              onChange={(e) => write(e.target.value)}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  matchMedia("(pointer:fine)").matches
                ) {
                  e.preventDefault();
                  send(draft);
                }
              }}
            />
            {pending ? (
              <button
                type="button"
                aria-label={label("إيقاف", "Stop")}
                onClick={() => {
                  stop();
                  set(rows.slice(0, -1));
                  write(rows.at(-1)?.q ?? "");
                }}
              >
                <Square size={16} />
              </button>
            ) : (
              <button
                type="button"
                disabled={!draft.trim()}
                aria-label={label("إرسال", "Send")}
                onClick={() => send(draft)}
              >
                <ArrowUp />
              </button>
            )}
          </div>
          )}
          <small>
            {draft.length > 850
              ? draft.length + "/1000"
              : label(
                  "قد يخطئ المساعد. تأكد من التفاصيل المهمة.",
                  "AI can make mistakes. Verify important details.",
                )}
          </small>
        </footer>
      </div>
    </dialog>
  );
}
