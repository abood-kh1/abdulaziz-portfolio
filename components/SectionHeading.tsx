import type { ReactNode } from "react";
import Reveal from "./Reveal";

export function SectionHeading({
  eyebrow,
  title,
  sub,
  aside,
}: {
  eyebrow: string;
  title: ReactNode;
  sub?: string;
  aside?: ReactNode;
}) {
  return (
    <Reveal className="mb-12 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
      <div className="max-w-2xl">
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="mt-4 font-display text-4xl font-bold tracking-tight sm:text-5xl">{title}</h2>
        {sub ? <p className="mt-4 text-base leading-relaxed text-muted sm:text-lg">{sub}</p> : null}
      </div>
      {aside}
    </Reveal>
  );
}

export function SubHeading({ index, eyebrow, title, sub }: { index: string; eyebrow: string; title: string; sub?: string }) {
  return (
    <Reveal className="mb-8">
      <p className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.28em] text-muted rtl:font-sans rtl:text-xs rtl:tracking-normal">
        <span className="text-primary-text">{index}</span>
        {eyebrow}
      </p>
      <h3 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h3>
      {sub ? <p className="mt-3 max-w-xl leading-relaxed text-muted">{sub}</p> : null}
    </Reveal>
  );
}
