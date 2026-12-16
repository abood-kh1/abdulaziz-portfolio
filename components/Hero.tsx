import { ArrowRight, Download } from "lucide-react";
import { profile, ui, type Locale } from "@/data/content";
import FacePhoto from "./FacePhoto";
import Typewriter from "./Typewriter";

const chipPositions = [
  "top-[2%] start-[4%]",
  "top-[6%] end-[0%]",
  "top-[52%] -start-[6%]",
  "bottom-[2%] end-[10%]",
  "top-[40%] -end-[6%]",
];

export default function Hero({ locale }: { locale: Locale }) {
  return (
    <section id="home" className="relative pt-[72px]">
      <div aria-hidden className="bg-dots absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_85%)]" />
      <div
        aria-hidden
        className="absolute -top-40 end-[-10%] h-[620px] w-[620px] rounded-full bg-primary/20 blur-[140px]"
      />
      <div className="container-x relative grid items-center gap-14 py-16 lg:grid-cols-[1.1fr_0.9fr] lg:py-24">
        <div className="text-center lg:text-start">
          <p className="eyebrow justify-center lg:justify-start">{profile.title[locale]}</p>
          <h1 className="mt-5 font-display text-4xl font-bold tracking-tight sm:text-6xl">
            {profile.firstName[locale]} <span className="whitespace-nowrap text-primary-text">{profile.lastName[locale]}</span>
          </h1>
          <p className="mt-5 min-h-[2em] font-display text-xl font-medium sm:text-2xl">
            {profile.buildPrefix[locale]} <Typewriter phrases={profile.buildPhrases.map((p) => p[locale])} />
          </p>
          <div className="mx-auto mt-6 max-w-xl space-y-4 text-base leading-relaxed text-muted sm:text-lg lg:mx-0">
            {profile.heroIntro.map((p) => (
              <p key={p.en}>{p[locale]}</p>
            ))}
          </div>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
            <a href="#projects" className="btn-primary">
              {ui.viewWork[locale]}
              <ArrowRight className="flip-rtl h-4 w-4" />
            </a>
            <a
              href={profile.cv}
              download
              className="inline-flex items-center gap-3 rounded-full border border-line bg-card py-1.5 pe-5 ps-1.5 text-start transition hover:border-primary/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-on-primary">
                <Download className="h-4 w-4" />
              </span>
              <span>
                <span className="block text-sm font-semibold leading-tight">{ui.downloadCv[locale]}</span>
                <span className="block font-mono text-[10px] uppercase tracking-[0.2em] text-muted rtl:font-sans rtl:tracking-normal">
                  {ui.cvMeta[locale]}
                </span>
              </span>
            </a>
          </div>
        </div>

        <div className="relative mx-auto w-full max-w-[420px]">
          <div aria-hidden className="absolute inset-[-7%] rounded-full border border-primary/20" />
          <div aria-hidden className="absolute inset-[-14%] rounded-full border border-primary/10" />
          <div className="relative aspect-square overflow-hidden rounded-full border-2 border-primary/50 bg-tint shadow-[0_0_90px_-20px_rgb(var(--primary)/0.75)]">
            <FacePhoto variant="portrait" alt={profile.name[locale]} sizes="(max-width: 1024px) 130vw, 680px" priority />
            <div aria-hidden className="absolute inset-0 bg-gradient-to-t from-bg/55 via-transparent to-transparent" />
          </div>

          <div dir="ltr" className="pointer-events-none absolute inset-0 hidden sm:block">
            {profile.heroChips.map((chip, i) => (
              <span
                key={chip}
                className={`absolute ${chipPositions[i]} flex animate-float items-center gap-2 rounded-full border border-line bg-card/90 px-3 py-1.5 text-xs font-semibold shadow-lg backdrop-blur`}
                style={{ animationDelay: `${i * 0.9}s` }}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                {chip}
              </span>
            ))}
          </div>

          <div className="absolute -bottom-6 start-0 hidden rounded-xl border border-line bg-card/95 px-4 py-3 font-mono text-xs shadow-xl backdrop-blur sm:block">
            <p className="uppercase tracking-[0.25em] text-muted rtl:tracking-normal">{profile.focusLabel[locale]}</p>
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
      </div>
    </section>
  );
}
