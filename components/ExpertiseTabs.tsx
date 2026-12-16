"use client";

import { useState } from "react";
import { expertise, type Locale } from "@/data/content";

export default function ExpertiseTabs({ locale }: { locale: Locale }) {
  const [active, setActive] = useState(0);
  const area = expertise.areas[active];

  return (
    <div className="card p-5 sm:p-7">
      <div role="tablist" aria-label={expertise.heading[locale]} className="flex flex-wrap gap-2">
        {expertise.areas.map((a, i) => (
          <button
            key={a.name.en}
            type="button"
            role="tab"
            id={`exp-tab-${i}`}
            aria-selected={active === i}
            aria-controls="exp-panel"
            onClick={() => setActive(i)}
            className={`rounded-full border px-4 py-2 text-sm transition ${
              active === i
                ? "border-primary bg-primary font-semibold text-on-primary"
                : "border-line bg-surface text-muted hover:border-primary/50 hover:text-fg"
            }`}
          >
            {a.name[locale]}
          </button>
        ))}
      </div>
      <div id="exp-panel" role="tabpanel" aria-labelledby={`exp-tab-${active}`} className="mt-6">
        <p className="max-w-2xl leading-relaxed text-muted">{area.text[locale]}</p>
        <ul dir="ltr" className="mt-5 flex flex-wrap gap-2 rtl:justify-end">
          {area.tools.map((tool) => (
            <li key={tool} className="chip">
              {tool}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
