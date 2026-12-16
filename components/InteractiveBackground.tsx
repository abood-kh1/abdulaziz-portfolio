"use client";

import { useEffect, useRef } from "react";

/**
 * Fixed page backdrop: a dot grid, a soft glow that follows the cursor, and
 * a ring of brighter dots under it. The same pointer listener feeds the
 * cursor position to whichever `.card` is hovered, for its spotlight.
 */
export default function InteractiveBackground() {
  const glow = useRef<HTMLDivElement>(null);
  const lit = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(hover: hover)").matches) return;

    let frame = 0;
    let x = -1000;
    let y = -1000;
    let card: HTMLElement | null = null;

    const paint = () => {
      frame = 0;
      if (glow.current) {
        glow.current.style.background = `radial-gradient(560px circle at ${x}px ${y}px, rgb(var(--primary) / 0.1), transparent 65%)`;
      }
      if (lit.current) {
        const mask = `radial-gradient(220px circle at ${x}px ${y}px, #000 0%, transparent 100%)`;
        lit.current.style.maskImage = mask;
        lit.current.style.setProperty("-webkit-mask-image", mask);
      }
      if (card) {
        const rect = card.getBoundingClientRect();
        card.style.setProperty("--mx", `${x - rect.left}px`);
        card.style.setProperty("--my", `${y - rect.top}px`);
      }
    };

    const onMove = (e: PointerEvent) => {
      x = e.clientX;
      y = e.clientY;
      card = e.target instanceof Element ? e.target.closest<HTMLElement>(".card") : null;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    const onLeave = () => {
      x = -1000;
      y = -1000;
      card = null;
      if (!frame) frame = requestAnimationFrame(paint);
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  const hidden = "radial-gradient(220px circle at -1000px -1000px, #000 0%, transparent 100%)";

  return (
    <div className="fx-root" aria-hidden>
      <div ref={glow} className="fx-glow" />
      <div className="fx-dots" />
      <div ref={lit} className="fx-dots-lit" style={{ maskImage: hidden, WebkitMaskImage: hidden }} />
    </div>
  );
}
