"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Expand, Pause, Play } from "lucide-react";
import { projects, ui, type Locale } from "@/data/content";
import BrowserFrame from "./BrowserFrame";
import type { Shot } from "./Lightbox";
import Reveal from "./Reveal";

const AUTOPLAY_MS = 5000;

type GalleryShot = Shot & { project: string; w: number; h: number };

export default function WorkGallery({
  locale,
  onOpen,
}: {
  locale: Locale;
  onOpen: (shots: Shot[], index: number) => void;
}) {
  const withShots = projects.filter((p) => (p.gallery ?? []).length > 0);
  const all: GalleryShot[] = withShots.flatMap((p) =>
    (p.gallery ?? []).map((g) => ({
      src: g.src,
      w: g.w,
      h: g.h,
      caption: g.caption[locale],
      group: p.name[locale],
      project: p.id,
    })),
  );

  const [filter, setFilter] = useState<string>("all");
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [hovered, setHovered] = useState(false);
  const [inView, setInView] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const shots = filter === "all" ? all : all.filter((s) => s.project === filter);
  const current = shots[Math.min(index, shots.length - 1)];
  const count = shots.length;

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
    const el = rootRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.35 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const running = playing && !hovered && inView && count > 1;
  useEffect(() => {
    if (!running) return;
    const t = window.setTimeout(() => setIndex((i) => (i + 1) % count), AUTOPLAY_MS);
    return () => window.clearTimeout(t);
  }, [running, index, count]);

  const go = (d: number) => setIndex((i) => (i + d + count) % count);
  const pick = (id: string) => {
    setFilter(id);
    setIndex(0);
  };

  const tabs = [
    { id: "all", label: ui.allProjects[locale], n: all.length },
    ...withShots.map((p) => ({ id: p.id, label: p.name[locale], n: (p.gallery ?? []).length })),
  ];

  const navButton =
    "grid h-8 w-8 place-items-center sm:h-10 sm:w-10 rounded-full border border-white/15 bg-black/55 text-white backdrop-blur transition hover:border-primary hover:bg-primary hover:text-on-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";

  return (
    <div id="gallery" ref={rootRef} className="mt-24 scroll-mt-24">
      <Reveal>
        <p className="eyebrow">{ui.galleryEyebrow[locale]}</p>
        <h3 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">{ui.galleryTitle[locale]}</h3>
        <p className="mt-3 max-w-2xl leading-relaxed text-muted">{ui.gallerySub[locale]}</p>
      </Reveal>

      <div role="tablist" aria-label={ui.galleryTitle[locale]} className="mt-8 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={filter === t.id}
            onClick={() => pick(t.id)}
            className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm transition ${
              filter === t.id
                ? "border-primary bg-primary font-semibold text-on-primary"
                : "border-line bg-card text-muted hover:border-primary/50 hover:text-fg"
            }`}
          >
            {t.label}
            <span
              className={`rounded-full px-1.5 font-mono text-[10px] ${
                filter === t.id ? "bg-on-primary/15" : "bg-surface text-muted"
              }`}
            >
              {t.n}
            </span>
          </button>
        ))}
      </div>

      {current ? (
        <div
          className="group mt-6"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setHovered(true)}
          onBlur={() => setHovered(false)}
        >
          <BrowserFrame
            label={current.group ?? ""}
            meta={
              <span>
                {String(Math.min(index, count - 1) + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
              </span>
            }
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden bg-black sm:aspect-[2/1]">
              {/* blurred copy fills the letterbox so screens of any ratio sit inside the frame uncropped */}
              <Image
                key={`bg-${current.src}`}
                src={current.src}
                alt=""
                fill
                sizes="40px"
                className="scale-110 object-cover opacity-50 blur-2xl"
              />
              <button
                type="button"
                onClick={() => onOpen(shots, Math.min(index, count - 1))}
                aria-label={`${ui.openFull[locale]}: ${current.group} · ${current.caption}`}
                className="absolute inset-0 cursor-zoom-in"
              >
                <Image
                  key={current.src}
                  src={current.src}
                  alt={`${current.group} · ${current.caption}`}
                  fill
                  sizes="(max-width: 1280px) 100vw, 1200px"
                  className="fade-in object-contain"
                />
              </button>

              <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 pb-4 pt-16 sm:px-6">
                <p className="min-w-0 text-white">
                  <span className="block font-mono text-[11px] uppercase tracking-[0.2em] text-primary rtl:font-sans rtl:tracking-normal">
                    {current.group}
                  </span>
                  <span className="mt-1 block truncate font-display text-lg font-semibold sm:text-xl">{current.caption}</span>
                </p>
                <span className="hidden shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs text-white backdrop-blur sm:inline-flex">
                  <Expand className="h-3.5 w-3.5" />
                  {ui.openFull[locale]}
                </span>
              </div>

              {count > 1 ? (
                <div dir="ltr" className="absolute end-3 top-3 flex gap-2 sm:end-4 sm:top-4">
                  <button type="button" onClick={() => go(-1)} aria-label={ui.previous[locale]} className={navButton}>
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPlaying((p) => !p)}
                    aria-label={playing ? ui.pause[locale] : ui.play[locale]}
                    aria-pressed={!playing}
                    className={navButton}
                  >
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </button>
                  <button type="button" onClick={() => go(1)} aria-label={ui.next[locale]} className={navButton}>
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              ) : null}

              {count > 1 ? (
                <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 bg-white/10">
                  <span
                    key={`${filter}-${index}-${running}`}
                    className={`block h-full origin-left bg-primary rtl:origin-right ${running ? "gallery-progress" : "scale-x-0"}`}
                    style={{ animationDuration: `${AUTOPLAY_MS}ms` }}
                  />
                </span>
              ) : null}
            </div>
          </BrowserFrame>

          <ul className="mt-4 flex gap-2 overflow-x-auto pb-2 sm:grid sm:grid-cols-5 sm:overflow-visible sm:pb-0 lg:grid-cols-7">
            {shots.map((s, i) => {
              const active = i === Math.min(index, count - 1);
              return (
                <li key={s.src} className="w-28 shrink-0 sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setIndex(i)}
                    aria-label={`${s.group} · ${s.caption}`}
                    aria-current={active ? "true" : undefined}
                    className={`group/t relative block aspect-[2/1] w-full overflow-hidden rounded-lg border-2 transition ${
                      active ? "border-primary shadow-[0_0_0_4px_rgb(var(--primary)/0.15)]" : "border-line opacity-60 hover:opacity-100"
                    }`}
                  >
                    <Image
                      src={s.src}
                      alt=""
                      fill
                      sizes="180px"
                      className="object-cover object-top transition duration-500 group-hover/t:scale-105"
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
