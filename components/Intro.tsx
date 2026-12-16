"use client";

import { useEffect, useState } from "react";
import { profile, type Locale } from "@/data/content";
import FacePhoto from "./FacePhoto";

const DURATION = 2300;

/** Opening curtain, shown once per browser session. */
export default function Intro({ locale }: { locale: Locale }) {
  const [gone, setGone] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.intro === "done") {
      setGone(true);
      return;
    }
    const timer = setTimeout(() => {
      root.dataset.intro = "done";
      try {
        sessionStorage.setItem("intro", "1");
      } catch {}
      setGone(true);
    }, DURATION);
    return () => clearTimeout(timer);
  }, []);

  if (gone) return null;

  const words = profile.name[locale].split(" ");

  return (
    <div className="intro" aria-hidden>
      <div className="intro-veil" />
      <div className="intro-stage">
        <div className="intro-aura" />
        <div className="intro-id">
          <div className="intro-mark">
            <svg viewBox="0 0 100 100">
              <circle cx="50" cy="50" r="48" pathLength={100} />
            </svg>
            <div className="intro-avatar">
              <FacePhoto variant="avatar" alt="" sizes="200px" priority />
            </div>
          </div>
          <p className="intro-name font-display text-3xl font-bold tracking-tight sm:text-5xl">
            {words.map((word, i) => (
              <span key={`${word}-${i}`} className="intro-word" style={{ animationDelay: `${0.4 + i * 0.1}s` }}>
                {i === words.length - 1 ? <span className="text-primary-text">{word}</span> : word}
              </span>
            ))}
          </p>
          <div className="intro-rule" />
          <p className="intro-role font-mono text-[11px] uppercase tracking-[0.28em] text-muted rtl:font-sans rtl:text-sm rtl:tracking-normal">
            {profile.title[locale]}
          </p>
        </div>
      </div>
    </div>
  );
}
