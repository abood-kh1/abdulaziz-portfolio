"use client";
import { useRef, useState, lazy, Suspense } from "react";
import { MessageCircle, Sparkles } from "lucide-react";
import "./assistant.css";

const Chat = lazy(() => import("./Chat"));
export default function Assistant({ locale }: { locale: "ar" | "en" }) {
  const button = useRef<HTMLButtonElement>(null);
  const [started, start] = useState(false);
  const [open, show] = useState(false);
  const ar = locale === "ar";
  return (
    <>
      <button
        type="button"
        ref={button}
        className="ak-launch"
        aria-label={ar ? "اسأل مساعد عبد العزيز" : "Ask Abdulaziz's assistant"}
        aria-haspopup="dialog"
        aria-expanded={open}
        hidden={open}
        onClick={() => {
          start(true);
          show(true);
        }}
      >
        <MessageCircle size={30} />
        <Sparkles size={18} />
      </button>
      {started && (
        <Suspense fallback={<output className="ak-launch">…</output>}>
          <Chat
            locale={locale}
            open={open}
            close={() => {
              show(false);
              requestAnimationFrame(() => button.current?.focus());
            }}
          />
        </Suspense>
      )}
    </>
  );
}
