"use client";

import { useState } from "react";
import { CheckCircle2, ChevronDown } from "lucide-react";

export default function PointList({
  points,
  initial,
  moreLabel,
  lessLabel,
}: {
  points: string[];
  initial: number;
  moreLabel: string;
  lessLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const shown = open ? points : points.slice(0, initial);
  const hidden = points.length - initial;

  return (
    <>
      <ul className="mt-3 space-y-2.5">
        {shown.map((p) => (
          <li key={p} className="flex gap-3 text-sm leading-relaxed text-fg/85">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary-text" />
            {p}
          </li>
        ))}
      </ul>
      {hidden > 0 ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-primary-text hover:underline"
        >
          {open ? lessLabel : `${moreLabel} (${hidden})`}
          <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
        </button>
      ) : null}
    </>
  );
}
