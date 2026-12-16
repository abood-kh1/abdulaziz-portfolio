import { experience, ui, type Locale } from "@/data/content";
import PointList from "./PointList";
import Reveal from "./Reveal";
import { SectionHeading } from "./SectionHeading";

const pad = (n: number) => String(n).padStart(2, "0");

export default function Experience({ locale }: { locale: Locale }) {
  return (
    <section id="experience" className="relative border-t border-line/60 py-24">
      <div className="container-x">
        <SectionHeading eyebrow={experience.eyebrow[locale]} title={experience.heading[locale]} sub={experience.sub[locale]} />
        <ol className="relative space-y-6 border-s border-line ps-8 sm:ps-10">
          {experience.items.map((item, i) => (
            <li key={item.role.en} className="relative">
              <span
                aria-hidden
                className={`absolute -start-[39px] top-8 h-3.5 w-3.5 rounded-full border-2 sm:-start-[47px] ${
                  item.current ? "border-primary bg-primary shadow-[0_0_14px_rgb(var(--primary)/0.9)]" : "border-line bg-bg"
                }`}
              />
              <Reveal className="card p-5 sm:p-7">
                <div className="flex items-start gap-4">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary font-display text-sm font-bold text-on-primary">
                    {item.initials}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <h3 className="font-display text-xl font-bold">{item.role[locale]}</h3>
                      {item.current ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/50 bg-tint px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-primary-text rtl:tracking-normal">
                          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                          {ui.current[locale]}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm font-semibold text-primary-text">{item.org[locale]}</p>
                    <p className="mt-0.5 text-sm text-muted">{item.kind[locale]}</p>
                    {item.period ? (
                      <p className="mt-2 font-mono text-xs uppercase tracking-[0.18em] text-muted rtl:font-sans rtl:tracking-normal">
                        {item.period[locale]}
                      </p>
                    ) : null}
                  </div>
                  <span aria-hidden className="hidden font-mono text-xs text-muted sm:block">
                    {pad(i + 1)}
                  </span>
                </div>
                <p className="mt-5 leading-relaxed text-fg/85">{item.summary[locale]}</p>
                <p className="mt-6 font-mono text-[11px] uppercase tracking-[0.25em] text-muted rtl:font-sans rtl:text-xs rtl:tracking-normal">
                  {item.listLabel === "areas" ? ui.areasOfWork[locale] : ui.responsibilities[locale]}
                </p>
                <PointList
                  points={item.points.map((p) => p[locale])}
                  initial={4}
                  moreLabel={ui.showMore[locale]}
                  lessLabel={ui.showLess[locale]}
                />
                <ul dir="ltr" className="mt-5 flex flex-wrap gap-2 rtl:justify-end">
                  {item.tags.map((tag) => (
                    <li key={tag} className="chip">
                      {tag}
                    </li>
                  ))}
                </ul>
              </Reveal>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
