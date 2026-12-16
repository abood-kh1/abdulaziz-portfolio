import { skills, ui, type Locale } from "@/data/content";
import Reveal from "./Reveal";
import { SectionHeading } from "./SectionHeading";

const pad = (n: number) => String(n).padStart(2, "0");
const total = new Set(skills.groups.flatMap((g) => g.items)).size;

function Marquee({ items, reverse }: { items: string[]; reverse?: boolean }) {
  const doubled = [...items, ...items];
  return (
    <div dir="ltr" className="overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]">
      <ul
        className="flex w-max animate-marquee gap-3 hover:[animation-play-state:paused]"
        style={reverse ? { animationDirection: "reverse" } : undefined}
      >
        {doubled.map((item, i) => (
          <li
            key={`${item}-${i}`}
            aria-hidden={i >= items.length}
            className="flex items-center gap-2 whitespace-nowrap rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-primary" />
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function Skills({ locale }: { locale: Locale }) {
  return (
    <section id="skills" className="relative border-t border-line/60 py-24">
      <div className="container-x">
        <SectionHeading
          eyebrow={skills.eyebrow[locale]}
          title={skills.heading[locale]}
          sub={skills.sub[locale]}
          aside={
            <div className="flex items-center gap-4">
              <p className="font-display text-5xl font-bold text-primary-text">{total}</p>
              <p className="max-w-[9rem] font-mono text-[11px] uppercase tracking-[0.22em] text-muted rtl:font-sans rtl:text-xs rtl:tracking-normal">
                {ui.techCount[locale]}
              </p>
            </div>
          }
        />
      </div>

      <div className="space-y-3">
        <Marquee items={skills.marquee[0]} />
        <Marquee items={skills.marquee[1]} reverse />
      </div>

      <div className="container-x mt-12">
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {skills.groups.map((g, i) => (
            <Reveal key={g.title.en} delay={(i % 3) * 0.06} className="card h-full p-6">
              <p className="font-mono text-xs text-muted">
                <span className="text-primary-text">{pad(i + 1)}</span> · {g.items.length}
              </p>
              <h3 className="mt-3 font-display text-lg font-bold">{g.title[locale]}</h3>
              <p className="mt-1 text-sm text-muted">{g.blurb[locale]}</p>
              <ul dir="ltr" className="mt-5 flex flex-wrap gap-2 rtl:justify-end">
                {g.items.map((item) => (
                  <li
                    key={item}
                    className={
                      g.core.includes(item)
                        ? "inline-flex items-center gap-1.5 rounded-full border border-primary/50 bg-tint px-3 py-1 text-xs font-semibold text-primary-text"
                        : "chip"
                    }
                  >
                    {g.core.includes(item) ? <span className="h-1.5 w-1.5 rounded-full bg-primary" /> : null}
                    {item}
                  </li>
                ))}
              </ul>
            </Reveal>
          ))}
        </div>
        <p className="mt-5 flex items-center gap-2 text-xs text-muted">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          {ui.coreStack[locale]}
        </p>

        <Reveal className="card mt-8 p-6">
          <h3 className="font-display text-lg font-bold">{skills.softTitle[locale]}</h3>
          <ul className="mt-4 flex flex-wrap gap-2">
            {skills.soft.map((s) => (
              <li key={s.en} className="chip">
                {s[locale]}
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}
