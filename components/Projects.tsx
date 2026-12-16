"use client";

import Image from "next/image";
import { useState } from "react";
import { ChevronDown, Images, Plus, Users } from "lucide-react";
import {
  moreProjects,
  projectFilters,
  projects,
  projectsSection,
  ui,
  type Locale,
  type Project,
} from "@/data/content";
import { GitHubIcon } from "./icons";
import Lightbox, { type Shot } from "./Lightbox";
import Reveal from "./Reveal";
import { SectionHeading } from "./SectionHeading";

const pad = (n: number) => String(n).padStart(2, "0");

function Visual({ project, locale, onOpen }: { project: Project; locale: Locale; onOpen: (i: number) => void }) {
  if (project.image) {
    const gallery = project.gallery ?? [];
    return (
      <div>
        <button
          type="button"
          onClick={() => onOpen(0)}
          aria-label={`${ui.viewGallery[locale]}: ${project.name[locale]}`}
          className="shot aspect-[16/10] w-full"
        >
          <Image
            src={project.image}
            alt={project.imageAlt ? project.imageAlt[locale] : project.name[locale]}
            fill
            sizes="(max-width: 1024px) 100vw, 520px"
            className="object-cover object-top"
          />
          {gallery.length > 1 ? (
            <span className="absolute end-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur">
              <Images className="h-3.5 w-3.5" />
              {gallery.length} {ui.photos[locale]}
            </span>
          ) : null}
        </button>
        {gallery.length > 1 ? (
          <div className="mt-3 grid grid-cols-4 gap-2">
            {gallery.slice(0, 4).map((shot, i) => (
              <button
                key={shot.src}
                type="button"
                onClick={() => onOpen(i)}
                aria-label={shot.caption[locale]}
                className="shot aspect-[16/10]"
              >
                <Image src={shot.src} alt="" fill sizes="130px" className="object-cover object-top" />
                {i === 3 && gallery.length > 4 ? (
                  <span className="absolute inset-0 grid place-items-center bg-black/65 text-sm font-bold text-white">
                    +{gallery.length - 4}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    );
  }
  const steps = project.panel ?? [];
  return (
    <div
      dir="ltr"
      className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-line bg-surface font-mono text-xs sm:text-sm"
    >
      <div aria-hidden className="absolute -end-16 -top-16 h-48 w-48 rounded-full bg-primary/25 blur-3xl" />
      <div className="relative flex items-center gap-1.5 border-b border-line bg-card/70 px-4 py-2.5">
        <span className="h-2.5 w-2.5 rounded-full bg-primary/80" />
        <span className="h-2.5 w-2.5 rounded-full bg-primary/45" />
        <span className="h-2.5 w-2.5 rounded-full bg-primary/20" />
        <span className="ms-3 truncate text-[11px] text-muted">{project.name.en}</span>
      </div>
      <ol className="relative flex h-[calc(100%-2.6rem)] flex-col justify-center gap-2.5 p-5 sm:p-7">
        {steps.map((line, i) => (
          <li
            key={line}
            className="flex items-center gap-3 rounded-lg border border-line bg-card/60 px-3 py-2 transition duration-300 hover:translate-x-1 hover:border-primary/60 hover:bg-tint"
          >
            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-primary text-[10px] font-bold text-on-primary">
              {i + 1}
            </span>
            <span className="text-fg/90">{line}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function shotsOf(project: Project, locale: Locale): Shot[] {
  return (project.gallery ?? []).map((g) => ({ src: g.src, caption: g.caption[locale], group: project.name[locale] }));
}

function DetailList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-primary-text rtl:font-sans rtl:text-xs rtl:tracking-normal">{title}</p>
      <ul className="mt-3 space-y-2 text-sm leading-relaxed text-fg/85">
        {items.map((it) => (
          <li key={it} className="flex gap-2.5">
            <span aria-hidden className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
            {it}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ProjectCard({
  project,
  index,
  locale,
  onOpen,
}: {
  project: Project;
  index: number;
  locale: Locale;
  onOpen: (shots: Shot[], i: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const hasDetails = Boolean(project.problem || project.features || project.contributions || project.architecture);
  const flip = index % 2 === 1;

  return (
    <article className="card group overflow-hidden p-4 sm:p-6">
      <div className="grid items-center gap-6 lg:grid-cols-2 lg:gap-10">
        <div className={flip ? "lg:order-2" : ""}>
          <Visual project={project} locale={locale} onOpen={(i) => onOpen(shotsOf(project, locale), i)} />
        </div>
        <div>
          <p className="flex flex-wrap items-center gap-3 font-mono text-[11px] uppercase tracking-[0.22em] text-primary-text rtl:font-sans rtl:text-xs rtl:tracking-normal">
            <span className="text-muted">{pad(index + 1)}</span>
            {project.kicker[locale]}
            {project.featured ? (
              <span className="rounded-full bg-primary px-2.5 py-0.5 font-sans text-[10px] font-bold tracking-wider text-on-primary rtl:tracking-normal">
                {ui.featured[locale]}
              </span>
            ) : null}
          </p>
          <h3 className="mt-3 font-display text-3xl font-bold tracking-tight">{project.name[locale]}</h3>
          <p className="mt-1 text-muted">{project.subtitle[locale]}</p>
          {project.role ? (
            <p className="mt-4 inline-flex items-center gap-2 rounded-full border border-primary/30 bg-tint px-3 py-1 text-xs font-semibold text-primary-text">
              <Users className="h-3.5 w-3.5" />
              {project.role[locale]}
            </p>
          ) : null}
          <p className="mt-4 text-sm leading-relaxed text-fg/85 sm:text-base">{project.description[locale]}</p>
          <ul dir="ltr" className="mt-5 flex flex-wrap gap-2 rtl:justify-end">
            {project.tags.map((tag) => (
              <li key={tag} className="chip">
                {tag}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            {project.github ? (
              <a href={project.github} target="_blank" rel="noopener noreferrer" className="btn-primary">
                <GitHubIcon className="h-4 w-4" />
                {ui.github[locale]}
              </a>
            ) : null}
            {hasDetails ? (
              <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="btn-ghost">
                {open ? <ChevronDown className="h-4 w-4 rotate-180" /> : <Plus className="h-4 w-4" />}
                {open ? ui.hideDetails[locale] : ui.details[locale]}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {open ? (
        <div className="mt-6 grid gap-8 border-t border-line pt-6 md:grid-cols-2">
          {project.problem ? (
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-primary-text rtl:font-sans rtl:text-xs rtl:tracking-normal">
                {ui.problem[locale]}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-fg/85">{project.problem[locale]}</p>
            </div>
          ) : null}
          {project.solution ? (
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-primary-text rtl:font-sans rtl:text-xs rtl:tracking-normal">
                {ui.solution[locale]}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-fg/85">{project.solution[locale]}</p>
            </div>
          ) : null}
          {project.features ? (
            <DetailList title={ui.keyFeatures[locale]} items={project.features.map((f) => f[locale])} />
          ) : null}
          {project.contributions ? (
            <DetailList title={ui.contributions[locale]} items={project.contributions.map((f) => f[locale])} />
          ) : null}
          {project.architecture ? (
            <div className="md:col-span-2">
              <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-primary-text rtl:font-sans rtl:text-xs rtl:tracking-normal">
                {ui.architecture[locale]}
              </p>
              <ol dir="ltr" className="mt-3 flex flex-wrap items-center gap-2 font-mono text-xs rtl:justify-end">
                {project.architecture.map((layer, i) => (
                  <li key={layer} className="flex items-center gap-2">
                    <span className="rounded-md border border-line bg-surface px-2.5 py-1.5">{layer}</span>
                    {i < project.architecture!.length - 1 ? <span className="text-primary-text">→</span> : null}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

export default function Projects({ locale }: { locale: Locale }) {
  const [filter, setFilter] = useState<(typeof projectFilters)[number]["id"]>("all");
  const [showMore, setShowMore] = useState(false);
  const [viewer, setViewer] = useState<{ shots: Shot[]; index: number } | null>(null);
  const allShots = projects.flatMap((p) => shotsOf(p, locale));

  const match = (p: Project) => filter === "all" || p.categories.includes(filter);
  const main = projects.filter(match);
  const extra = moreProjects.filter(match);
  const extraVisible = showMore || main.length === 0;

  return (
    <section id="projects" className="relative border-t border-line/60 py-24">
      <div className="container-x">
        <SectionHeading
          eyebrow={projectsSection.eyebrow[locale]}
          title={projectsSection.heading[locale]}
          sub={projectsSection.sub[locale]}
        />

        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div role="group" aria-label={projectsSection.heading[locale]} className="flex flex-wrap gap-2">
            {projectFilters.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  filter === f.id
                    ? "border-primary bg-primary font-semibold text-on-primary"
                    : "border-line bg-card text-muted hover:border-primary/50 hover:text-fg"
                }`}
              >
                {f.label[locale]}
              </button>
            ))}
          </div>
          <p aria-live="polite" className="font-mono text-xs text-muted">
            {main.length + (extraVisible ? extra.length : 0)} {ui.projectsShown[locale]}
          </p>
        </div>

        <div className="space-y-6">
          {main.map((p, i) => (
            <Reveal key={p.id}>
              <ProjectCard project={p} index={i} locale={locale} onOpen={(shots, index) => setViewer({ shots, index })} />
            </Reveal>
          ))}
        </div>

        {extra.length > 0 ? (
          <div className="mt-8">
            {main.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowMore((s) => !s)}
                aria-expanded={showMore}
                className="btn-ghost mx-auto flex"
              >
                {ui.moreProjects[locale]} ({extra.length})
                <ChevronDown className={`h-4 w-4 transition ${showMore ? "rotate-180" : ""}`} />
              </button>
            ) : null}
            {extraVisible ? (
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                {extra.map((p) => (
                  <article key={p.id} className="card h-full p-5">
                    <p className="font-mono text-[11px] uppercase tracking-[0.22em] text-primary-text rtl:font-sans rtl:text-xs rtl:tracking-normal">
                      {p.kicker[locale]}
                    </p>
                    <h3 className="mt-3 font-display text-lg font-bold">{p.name[locale]}</h3>
                    <p className="text-sm text-muted">{p.subtitle[locale]}</p>
                    <p className="mt-3 text-sm leading-relaxed text-fg/85">{p.description[locale]}</p>
                    <ul dir="ltr" className="mt-4 flex flex-wrap gap-2 rtl:justify-end">
                      {p.tags.map((tag) => (
                        <li key={tag} className="chip">
                          {tag}
                        </li>
                      ))}
                    </ul>
                  </article>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div id="gallery" className="mt-20">
          <Reveal>
            <p className="eyebrow">{ui.galleryEyebrow[locale]}</p>
            <h3 className="mt-4 font-display text-3xl font-bold tracking-tight sm:text-4xl">{ui.galleryTitle[locale]}</h3>
            <p className="mt-3 max-w-xl leading-relaxed text-muted">{ui.gallerySub[locale]}</p>
          </Reveal>
          <div className="mt-8 grid grid-flow-dense grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {allShots.map((shot, i) => (
              <Reveal key={shot.src} delay={(i % 4) * 0.05} className={i % 5 === 0 ? "col-span-2" : ""}>
                <button
                  type="button"
                  onClick={() => setViewer({ shots: allShots, index: i })}
                  aria-label={`${shot.group}: ${shot.caption}`}
                  className={`shot w-full ${i % 5 === 0 ? "aspect-[2/1]" : "aspect-[4/3]"}`}
                >
                  <Image
                    src={shot.src}
                    alt=""
                    fill
                    sizes="(max-width: 768px) 100vw, 560px"
                    className="object-cover object-top"
                  />
                  <span className="shot-caption text-start">
                    <span className="block text-primary-text">{shot.group}</span>
                    {shot.caption}
                  </span>
                </button>
              </Reveal>
            ))}
          </div>
        </div>
      </div>

      {viewer ? (
        <Lightbox
          shots={viewer.shots}
          index={viewer.index}
          onIndex={(index) => setViewer((v) => (v ? { ...v, index } : v))}
          onClose={() => setViewer(null)}
          labels={{ close: ui.close[locale], next: ui.next[locale], prev: ui.previous[locale] }}
        />
      ) : null}
    </section>
  );
}
