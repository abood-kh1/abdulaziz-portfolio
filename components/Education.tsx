import { GraduationCap, HeartHandshake, Target } from "lucide-react";
import { education, type Locale } from "@/data/content";
import Reveal from "./Reveal";
import { SectionHeading } from "./SectionHeading";

export default function Education({ locale }: { locale: Locale }) {
  return (
    <section id="education" className="relative border-t border-line/60 py-24">
      <div className="container-x">
        <SectionHeading eyebrow={education.eyebrow[locale]} title={education.heading[locale]} sub={education.sub[locale]} />

        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <Reveal className="card p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary text-on-primary">
                <GraduationCap className="h-6 w-6" />
              </span>
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-primary-text rtl:font-sans rtl:text-xs rtl:tracking-normal">
                  {education.degreeLabel[locale]}
                </p>
                <h3 className="mt-2 font-display text-2xl font-bold">{education.university[locale]}</h3>
                <p className="mt-1 text-muted">{education.faculty[locale]}</p>
              </div>
            </div>

            <dl className="mt-6 grid grid-cols-2 gap-3">
              {education.facts.map((f) => (
                <div key={f.k.en} className="rounded-xl border border-line bg-surface p-4">
                  <dt className="text-xs text-muted">{f.k[locale]}</dt>
                  <dd className="mt-1 font-display text-xl font-bold text-primary-text">{f.v[locale]}</dd>
                </div>
              ))}
            </dl>

            <div className="mt-4 rounded-xl border border-primary/30 bg-tint/60 p-4">
              <p className="text-xs text-muted">{education.gradProjectLabel[locale]}</p>
              <p className="mt-1 font-semibold">{education.gradProject[locale]}</p>
            </div>

            <p className="mt-7 font-mono text-[11px] uppercase tracking-[0.25em] text-muted rtl:font-sans rtl:text-xs rtl:tracking-normal">
              {education.areasLabel[locale]}
            </p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {education.areas.map((a) => (
                <li key={a.en} className="chip">
                  {a[locale]}
                </li>
              ))}
            </ul>
          </Reveal>

          <div className="grid gap-6">
            <Reveal delay={0.08} className="card p-6">
              <HeartHandshake className="h-6 w-6 text-primary-text" />
              <h3 className="mt-4 font-display text-lg font-bold">{education.trainingTitle[locale]}</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-fg/85">
                {education.training.map((item) => (
                  <li key={item.en} className="flex gap-2.5">
                    <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
                    {item[locale]}
                  </li>
                ))}
              </ul>
              <p className="mt-5 border-t border-line pt-4 text-sm leading-relaxed text-muted">{education.trainingNote[locale]}</p>
            </Reveal>

            <Reveal delay={0.14} className="card p-6">
              <Target className="h-6 w-6 text-primary-text" />
              <h3 className="mt-4 font-display text-lg font-bold">{education.objectiveTitle[locale]}</h3>
              <p className="mt-3 text-sm leading-relaxed text-muted">{education.objective[locale]}</p>
            </Reveal>
          </div>
        </div>
      </div>
    </section>
  );
}
