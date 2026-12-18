"use client";

import { motion, useMotionValueEvent, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { useRef, useState } from "react";
import { journey, type Locale } from "@/data/content";
import Reveal from "./Reveal";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The journey list with a line that fills as the visitor scrolls: the green fill and its
 * glowing head follow the reading position, and each stage's dot lights up once the fill reaches it.
 */
export default function JourneyTimeline({ locale }: { locale: Locale }) {
  const listRef = useRef<HTMLOListElement>(null);
  const reduce = useReducedMotion();
  const [reached, setReached] = useState(-1);

  // 0 when the list's top reaches 60% of the viewport, 1 when its bottom does.
  const { scrollYProgress } = useScroll({ target: listRef, offset: ["start 60%", "end 60%"] });
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 26, mass: 0.4 });
  const fill = reduce ? scrollYProgress : progress;
  const headTop = useTransform(fill, (v) => `${Math.min(Math.max(v, 0), 1) * 100}%`);
  const headOpacity = useTransform(fill, [0, 0.02, 0.98, 1], [0, 1, 1, 0.9]);

  useMotionValueEvent(scrollYProgress, "change", (v) => {
    const list = listRef.current;
    if (!list) return;
    const height = list.offsetHeight || 1;
    const dots = Array.from(list.querySelectorAll<HTMLElement>("[data-node]"));
    let last = -1;
    dots.forEach((dot, i) => {
      const center = (dot.offsetParent as HTMLElement).offsetTop + dot.offsetTop + dot.offsetHeight / 2;
      if (v * height >= center - 2) last = i;
    });
    setReached(last);
  });

  return (
    <ol ref={listRef} className="relative space-y-5 ps-8">
      {/* track */}
      <span aria-hidden className="absolute bottom-0 start-0 top-0 w-px bg-line" />
      {/* fill */}
      <motion.span
        aria-hidden
        style={{ scaleY: fill }}
        className="absolute bottom-0 start-[-1px] top-0 w-[3px] origin-top rounded-full bg-gradient-to-b from-primary/30 via-primary to-primary shadow-[0_0_12px_rgb(var(--primary)/0.7)]"
      />
      {/* glowing head that rides the tip of the fill */}
      <motion.span
        aria-hidden
        style={{ top: headTop, opacity: headOpacity }}
        className="absolute start-0 z-10 h-0 w-0"
      >
        <span className="absolute -start-[7px] -top-[7px] h-3.5 w-3.5 rounded-full bg-primary shadow-[0_0_0_4px_rgb(var(--primary)/0.2),0_0_22px_rgb(var(--primary)/0.95)]" />
      </motion.span>

      {journey.stages.map((s, i) => {
        const lit = i <= reached;
        const current = i === reached;
        return (
          <li key={s.title.en} className="relative">
            <span
              aria-hidden
              data-node
              className={`absolute -start-[39px] top-7 h-3.5 w-3.5 rounded-full border-2 transition-all duration-500 ${
                lit
                  ? "scale-110 border-primary bg-primary shadow-[0_0_14px_rgb(var(--primary)/0.9)]"
                  : "border-line bg-bg"
              }`}
            />
            <Reveal
              className={`card p-5 transition-[border-color,box-shadow] duration-500 sm:p-6 ${
                current ? "!border-primary/50 shadow-[0_0_0_1px_rgb(var(--primary)/0.15),0_18px_50px_-30px_rgb(var(--primary)/0.6)]" : ""
              }`}
            >
              <p className="flex items-center gap-3 font-mono text-[11px] text-muted">
                <span className={lit ? "text-primary-text" : ""}>{pad(i + 1)}</span>
                <span
                  className={`rounded-full px-2.5 py-0.5 font-sans text-xs transition-colors duration-500 ${
                    lit ? "bg-primary font-semibold text-on-primary" : "bg-surface text-fg/80"
                  }`}
                >
                  {s.tag[locale]}
                </span>
              </p>
              <h4 className="mt-3 font-display text-lg font-bold">{s.title[locale]}</h4>
              {s.org ? <p className="mt-1 text-sm font-semibold text-primary-text">{s.org[locale]}</p> : null}
              <p className="mt-3 text-sm leading-relaxed text-muted">{s.text[locale]}</p>
            </Reveal>
          </li>
        );
      })}
    </ol>
  );
}
