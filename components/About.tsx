import { ArrowRight, Award, Quote } from "lucide-react";
import { about, achievements, expertise, journey, philosophy, ui, type Locale } from "@/data/content";
import ExpertiseTabs from "./ExpertiseTabs";
import Reveal from "./Reveal";
import { SubHeading } from "./SectionHeading";

const pad = (n: number) => String(n).padStart(2, "0");

export default function About({ locale }: { locale: Locale }) {
  return (
    <section id="about" className="relative border-t border-line/60 py-24">
      <div className="container-x">
        {/* Intro */}
        <div className="grid gap-10 lg:grid-cols-[1.25fr_0.75fr] lg:items-end">
          <Reveal>
            <p className="eyebrow">{about.eyebrow[locale]}</p>
            <h2 className="mt-4 font-display text-4xl font-bold leading-[1.1] tracking-tight sm:text-6xl">
              {about.headingA[locale]}
              <br />
              <span className="text-primary-text">{about.headingB[locale]}</span>
            </h2>
            <div className="mt-7 max-w-2xl space-y-4 text-base leading-relaxed text-muted sm:text-lg">
              {about.paragraphs.map((p) => (
                <p key={p.en}>{p[locale]}</p>
              ))}
            </div>
          </Reveal>
          <Reveal delay={0.1} className="card p-6">
            <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.28em] text-muted rtl:font-sans rtl:text-xs rtl:tracking-normal">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-60" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
              </span>
              {ui.currently[locale]}
            </p>
            <p className="mt-4 font-display text-xl font-bold">{about.currentRole[locale]}</p>
            <p className="mt-1 font-semibold text-primary-text">@ {about.currentOrg}</p>
            <p className="mt-4 text-sm leading-relaxed text-muted">{about.currentNote[locale]}</p>
          </Reveal>
        </div>

        {/* Journey */}
        <div className="mt-24 grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
          <div className="lg:sticky lg:top-28 lg:self-start">
            <SubHeading index="01" eyebrow={journey.eyebrow[locale]} title={journey.heading[locale]} sub={journey.sub[locale]} />
          </div>
          <ol className="relative space-y-5 border-s border-line ps-8">
            {journey.stages.map((s, i) => {
              const last = i === journey.stages.length - 1;
              return (
                <li key={s.title.en} className="relative">
                  <span
                    aria-hidden
                    className={`absolute -start-[39px] top-7 h-3.5 w-3.5 rounded-full border-2 ${
                      last ? "border-primary bg-primary shadow-[0_0_14px_rgb(var(--primary)/0.9)]" : "border-line bg-bg"
                    }`}
                  />
                  <Reveal className="card p-5 sm:p-6">
                    <p className="flex items-center gap-3 font-mono text-[11px] text-muted">
                      <span>{pad(i + 1)}</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-sans text-xs ${
                          last ? "bg-primary font-semibold text-on-primary" : "bg-surface text-fg/80"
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
        </div>

        {/* Expertise */}
        <div className="mt-24">
          <SubHeading index="02" eyebrow={expertise.eyebrow[locale]} title={expertise.heading[locale]} sub={expertise.sub[locale]} />
          <Reveal>
            <ExpertiseTabs locale={locale} />
          </Reveal>
        </div>

        {/* Achievements */}
        <div className="mt-24">
          <SubHeading index="03" eyebrow={achievements.eyebrow[locale]} title={achievements.heading[locale]} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {achievements.items.map((a, i) => (
              <Reveal key={a.title.en} delay={(i % 3) * 0.06} className="card h-full p-5">
                <Award className="h-5 w-5 text-primary-text" />
                <h4 className="mt-4 font-display font-bold">{a.title[locale]}</h4>
                <p className="mt-2 text-sm leading-relaxed text-muted">{a.text[locale]}</p>
              </Reveal>
            ))}
          </div>
        </div>

        {/* Philosophy */}
        <div className="mt-24">
          <SubHeading index="04" eyebrow={philosophy.eyebrow[locale]} title={philosophy.heading[locale]} />
          <Reveal className="relative overflow-hidden rounded-2xl border border-primary/30 bg-tint/60 p-7 sm:p-10">
            <Quote aria-hidden className="h-7 w-7 text-primary-text" />
            <blockquote className="mt-4 max-w-3xl font-display text-2xl font-semibold leading-snug sm:text-3xl">
              {philosophy.quote[locale]}
            </blockquote>
          </Reveal>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {philosophy.items.map((p, i) => (
              <Reveal key={p.title.en} delay={(i % 3) * 0.06} className="card h-full p-5">
                <p className="font-mono text-xs text-primary-text">{pad(i + 1)}</p>
                <h4 className="mt-3 font-display font-bold">{p.title[locale]}</h4>
                <p className="mt-2 text-sm leading-relaxed text-muted">{p.text[locale]}</p>
              </Reveal>
            ))}
          </div>
          <Reveal className="mt-8 flex flex-wrap items-center gap-4">
            <p className="font-display text-lg font-semibold">{philosophy.cta[locale]}</p>
            <a href="#projects" className="btn-primary">
              {ui.viewWork[locale]}
              <ArrowRight className="flip-rtl h-4 w-4" />
            </a>
            <a href="#contact" className="btn-ghost">
              {ui.contactMe[locale]}
            </a>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
