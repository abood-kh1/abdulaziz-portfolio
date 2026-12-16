import type { CSSProperties } from "react";
import { ArrowRight, Download } from "lucide-react";
import { profile, ui, type Locale } from "@/data/content";
import FacePhoto from "./FacePhoto";
import Reveal from "./Reveal";
import Typewriter from "./Typewriter";

const chipDots = ["#22C55E", "#2DD4BF", "#A3E635", "#34D399", "#FACC15"];

export default function Hero({ locale }: { locale: Locale }) {
  const chips = profile.heroChips;

  return (
    <section id="home" className="relative overflow-hidden pt-[72px]">
      <div aria-hidden className="hero-aurora" />
      <div className="container-x relative grid items-center gap-20 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14 lg:py-24">
        <div className="text-center lg:text-start">
          <Reveal>
            <p className="eyebrow justify-center lg:justify-start">{profile.title[locale]}</p>
          </Reveal>
          <Reveal delay={0.08}>
            <h1 className="mt-5 font-display text-4xl font-bold tracking-tight sm:text-6xl">
              {profile.firstName[locale]}{" "}
              <span className="whitespace-nowrap text-primary-text">{profile.lastName[locale]}</span>
            </h1>
          </Reveal>
          <Reveal delay={0.16}>
            <p className="mt-5 min-h-[2em] font-display text-xl font-medium sm:text-2xl">
              {profile.buildPrefix[locale]} <Typewriter phrases={profile.buildPhrases.map((p) => p[locale])} />
            </p>
          </Reveal>
          <Reveal delay={0.24}>
            <div className="mx-auto mt-6 max-w-xl space-y-4 text-base leading-relaxed text-muted sm:text-lg lg:mx-0">
              {profile.heroIntro.map((p) => (
                <p key={p.en}>{p[locale]}</p>
              ))}
            </div>
          </Reveal>
          <Reveal delay={0.32}>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-4 lg:justify-start">
              <a href="#projects" className="btn-primary">
                {ui.viewWork[locale]}
                <ArrowRight className="flip-rtl h-4 w-4" />
              </a>
              <a
                href={profile.cv}
                download
                className="cv-btn outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <span className="inline-flex items-center gap-3 rounded-full bg-bg py-[0.45rem] pe-5 ps-[0.45rem] text-start">
                  <span className="relative grid h-9 w-9 place-items-center overflow-hidden rounded-full bg-primary text-on-primary">
                    <Download className="cv-arrow h-4 w-4" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold leading-tight">{ui.downloadCv[locale]}</span>
                    <span className="block font-mono text-[10px] uppercase tracking-[0.2em] text-muted rtl:font-sans rtl:tracking-normal">
                      {ui.cvMeta[locale]}
                    </span>
                  </span>
                </span>
              </a>
            </div>
          </Reveal>
        </div>

        <Reveal delay={0.2} className="mx-auto">
          <div dir="ltr" className="hero-stage">
            <div aria-hidden className="hero-orbit" />
            <div aria-hidden className="hero-glow" />
            <div aria-hidden className="hero-outline" />
            <div className="hero-blob">
              <FacePhoto variant="portrait" alt={profile.name[locale]} sizes="(max-width: 1024px) 110vw, 680px" priority />
              <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
            </div>

            <div className="hero-orbit pointer-events-none !border-0">
              {chips.map((chip, i) => (
                <div
                  key={chip}
                  className="hero-orbit-slot"
                  style={{ "--angle": `${(360 / chips.length) * i - 50}deg` } as CSSProperties}
                >
                  <div className="hero-chip-spin">
                    <span className="hero-chip">
                      <span className="hero-chip-dot" style={{ "--dot": chipDots[i % chipDots.length] } as CSSProperties} />
                      {chip}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            <div dir={locale === "ar" ? "rtl" : "ltr"} className="hero-focus font-mono text-xs">
              <p className="uppercase tracking-[0.25em] text-muted rtl:font-sans rtl:tracking-normal">
                {profile.focusLabel[locale]}
              </p>
              <ul dir="ltr" className="mt-2 space-y-1">
                {profile.focus.map((f) => (
                  <li key={f} className="flex gap-2">
                    <span className="text-primary-text">›</span>
                    {f}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
