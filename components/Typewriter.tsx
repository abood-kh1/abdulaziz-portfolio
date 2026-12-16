"use client";

import { useEffect, useState } from "react";

export default function Typewriter({ phrases }: { phrases: string[] }) {
  const [index, setIndex] = useState(0);
  const [length, setLength] = useState(phrases[0].length);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const phrase = phrases[index];
    let delay = deleting ? 35 : 70;
    if (!deleting && length === phrase.length) delay = 1800;
    if (deleting && length === 0) delay = 250;

    const timer = setTimeout(() => {
      if (!deleting && length === phrase.length) setDeleting(true);
      else if (deleting && length === 0) {
        setDeleting(false);
        setIndex((i) => (i + 1) % phrases.length);
      } else setLength((n) => n + (deleting ? -1 : 1));
    }, delay);
    return () => clearTimeout(timer);
  }, [index, length, deleting, phrases]);

  return (
    <span className="text-primary-text">
      <span aria-hidden>{Array.from(phrases[index]).slice(0, length).join("")}</span>
      <span className="sr-only">{phrases.join(", ")}</span>
      <span aria-hidden className="ms-0.5 inline-block h-[1em] w-0.5 translate-y-[0.15em] animate-blink bg-primary" />
    </span>
  );
}
