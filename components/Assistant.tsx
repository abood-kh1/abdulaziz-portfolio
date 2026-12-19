"use client";
import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { X } from "lucide-react";
import Buddy from "./Buddy";
import "./assistant.css";

const Chat = lazy(() => import("./Chat"));

type Line = { text: string; ask: string };
type Section = "home" | "about" | "experience" | "projects" | "skills" | "education" | "contact" | "idle";
const lines: Record<"ar" | "en", Record<Section, Line>> = {
  ar: {
    home: { text: "يا هلا فيك! 👋 أنا النسخة الذكية من عبد العزيز، اسألني أي شي عنه.", ask: "مين عبد العزيز؟" },
    about: { text: "حابب تعرف عني أكتر؟ تعال احكيلك بنفسي 😄", ask: "احكيلي عن عبد العزيز" },
    experience: { text: "فضولي تعرف وين اشتغلت؟ عندي قصص من كل شغلة 💼", ask: "شو خبراته العملية؟" },
    projects: { text: "عاجبك هالمشروع؟ 🚀 بحكيلك كيف انبنى من الصفر", ask: "احكيلي عن مشاريعه" },
    skills: { text: "عندك سؤال تقني؟ جرّبني، ما بقصّر 🤓", ask: "شو مهاراته التقنية؟" },
    education: { text: "بتحب تعرف شو درست ووين؟ 🎓", ask: "شو دراسته؟" },
    contact: { text: "بدك تحكي معي؟ بوصلك فيه بأسرع طريق ✉️", ask: "كيف ممكن أتواصل معه؟" },
    idle: { text: "لسّا هون؟ 👀 أنا جاهز إذا خطر عبالك سؤال!", ask: "شو أبرز مشاريعه؟" },
  },
  en: {
    home: { text: "Hey there! 👋 I’m Abdulaziz’s digital twin. Ask me anything about him.", ask: "Who is Abdulaziz?" },
    about: { text: "Want to know me better? Let me tell you myself 😄", ask: "Tell me about Abdulaziz" },
    experience: { text: "Curious where I’ve worked? I’ve got a story for each role 💼", ask: "What’s his work experience?" },
    projects: { text: "Like this project? 🚀 I can tell you how it was built", ask: "Explore his AI projects" },
    skills: { text: "Got a technical question? Try me 🤓", ask: "What are his technical skills?" },
    education: { text: "Wondering what I studied? 🎓", ask: "What did he study?" },
    contact: { text: "Want to reach me? I’ll get you there fastest ✉️", ask: "How can I contact him?" },
    idle: { text: "Still around? 👀 I’m here whenever a question pops up!", ask: "What are his top projects?" },
  },
};
const sections = Object.keys(lines.en).filter((s) => s !== "idle") as Section[];
const QUIET = "ak-quiet";

export default function Assistant({ locale }: { locale: "ar" | "en" }) {
  const button = useRef<HTMLButtonElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const [started, start] = useState(false);
  const [open, show] = useState(false);
  const [ask, setAsk] = useState<{ text: string; n: number }>();
  const [line, say] = useState<Line>();
  const [waving, wave] = useState(false);
  const ar = locale === "ar";

  // What the buddy says and when: a greeting, then one line per section the
  // visitor reaches, then a nudge after a quiet spell. Never while the chat
  // is open, and never again once dismissed or used this session.
  const state = useRef({ seen: new Set<Section>(), last: 0, quiet: false, open: false });
  useEffect(() => {
    const s = state.current;
    s.quiet = sessionStorage.getItem(QUIET) === "1";
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const later = (fn: () => void, ms: number) => {
      const t = setTimeout(() => {
        timers.delete(t);
        fn();
      }, ms);
      timers.add(t);
    };
    let hide: ReturnType<typeof setTimeout> | undefined;
    const speak = (key: Section, force = false) => {
      if (s.quiet || s.open || s.seen.has(key)) return;
      if (!force && Date.now() - s.last < 12000) return;
      s.seen.add(key);
      s.last = Date.now();
      say(lines[locale][key]);
      wave(true);
      later(() => wave(false), 1800);
      clearTimeout(hide);
      hide = setTimeout(() => say(undefined), 9000);
    };
    later(() => speak("home", true), 2500);

    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries)
          if (e.isIntersecting && s.seen.has("home")) speak(e.target.id as Section);
      },
      { threshold: 0.35 },
    );
    for (const id of sections) {
      const el = document.getElementById(id);
      if (el && id !== "home") io.observe(el);
    }

    let idle: ReturnType<typeof setTimeout> | undefined;
    const poke = () => {
      clearTimeout(idle);
      idle = setTimeout(() => speak("idle", true), 40000);
    };
    poke();

    // Eyes follow the pointer.
    let frame = 0;
    const look = (e: PointerEvent) => {
      poke();
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const el = dock.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        const k = Math.min(1, d / 260);
        el.style.setProperty("--ex", ((dx / d) * k).toFixed(2));
        el.style.setProperty("--ey", ((dy / d) * k).toFixed(2));
      });
    };
    addEventListener("pointermove", look, { passive: true });
    addEventListener("scroll", poke, { passive: true });
    return () => {
      timers.forEach(clearTimeout);
      clearTimeout(hide);
      clearTimeout(idle);
      cancelAnimationFrame(frame);
      io.disconnect();
      removeEventListener("pointermove", look);
      removeEventListener("scroll", poke);
    };
  }, [locale]);

  function quiet() {
    state.current.quiet = true;
    sessionStorage.setItem(QUIET, "1");
    say(undefined);
  }
  function openChat(question?: string) {
    quiet();
    state.current.open = true;
    if (question) setAsk({ text: question, n: Date.now() });
    start(true);
    show(true);
  }

  return (
    <>
      <div
        ref={dock}
        className="ak-dock"
        hidden={open}
        onPointerEnter={() => {
          wave(true);
          setTimeout(() => wave(false), 1400);
        }}
      >
        {line && (
          <div className="ak-bubble" lang={locale} dir={ar ? "rtl" : "ltr"} key={line.text}>
            <button type="button" className="ak-bubble-text" onClick={() => openChat()}>
              {line.text}
            </button>
            <button type="button" className="ak-chip" onClick={() => openChat(line.ask)}>
              {line.ask}
            </button>
            <button
              type="button"
              className="ak-bubble-close"
              aria-label={ar ? "إخفاء الرسائل" : "Hide messages"}
              onClick={quiet}
            >
              <X size={14} />
            </button>
          </div>
        )}
        <button
          type="button"
          ref={button}
          className="ak-launch"
          aria-label={ar ? "اسأل مساعد عبد العزيز" : "Ask Abdulaziz's assistant"}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => openChat()}
        >
          <Buddy waving={waving} />
          <span className="ak-online" />
        </button>
      </div>
      {started && (
        <Suspense fallback={<output className="ak-launch ak-loading">…</output>}>
          <Chat
            locale={locale}
            open={open}
            ask={ask}
            close={() => {
              show(false);
              state.current.open = false;
              requestAnimationFrame(() => button.current?.focus());
            }}
          />
        </Suspense>
      )}
    </>
  );
}
