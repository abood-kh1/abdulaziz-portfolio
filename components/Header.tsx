"use client";

import { useEffect, useState } from "react";
import { Menu, Moon, Sun, X } from "lucide-react";
import { profile, ui, type Locale } from "@/data/content";
import FacePhoto from "./FacePhoto";

const sections = ["home", "about", "experience", "projects", "skills", "education", "contact"] as const;

export default function Header({ locale }: { locale: Locale }) {
  const [active, setActive] = useState<string>("home");
  const [progress, setProgress] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(true);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0);
      setScrolled(window.scrollY > 12);
      let current: string = sections[0];
      for (const id of sections) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 140) current = id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("theme", next ? "dark" : "light");
    } catch {}
  };

  const otherHref = locale === "en" ? "/ar" : "/";

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 border-b transition-colors ${
        scrolled || open ? "border-line bg-bg/85 backdrop-blur-md" : "border-transparent"
      }`}
    >
      <div className="container-x flex h-[72px] items-center justify-between gap-4">
        <a href="#home" className="flex items-center gap-3">
          <span className="relative h-10 w-10 overflow-hidden rounded-full border border-primary/60 bg-tint">
            <FacePhoto variant="avatar" alt="" sizes="120px" />
          </span>
          <span className="font-display text-base font-bold tracking-tight sm:text-lg">{profile.name[locale]}</span>
        </a>

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {sections.map((id) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={active === id ? "true" : undefined}
              className={`rounded-full px-3.5 py-1.5 text-sm transition ${
                active === id
                  ? "bg-primary font-semibold text-on-primary shadow-[0_0_20px_-6px_rgb(var(--primary)/0.8)]"
                  : "text-muted hover:text-fg"
              }`}
            >
              {ui.nav[id][locale]}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={dark ? ui.toLight[locale] : ui.toDark[locale]}
            className="grid h-9 w-9 place-items-center rounded-full text-muted transition hover:bg-card hover:text-fg"
          >
            {dark ? <Moon className="h-[18px] w-[18px]" /> : <Sun className="h-[18px] w-[18px]" />}
          </button>
          <div className="flex items-center rounded-full border border-line bg-card p-0.5 text-xs font-semibold">
            <a
              href="/"
              hrefLang="en"
              aria-current={locale === "en" ? "true" : undefined}
              className={`rounded-full px-2.5 py-1.5 ${locale === "en" ? "bg-primary text-on-primary" : "text-muted hover:text-fg"}`}
            >
              EN
            </a>
            <a
              href="/ar"
              hrefLang="ar"
              aria-current={locale === "ar" ? "true" : undefined}
              className={`rounded-full px-2.5 py-1.5 ${locale === "ar" ? "bg-primary text-on-primary" : "text-muted hover:text-fg"}`}
            >
              ع
            </a>
          </div>
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            aria-label={open ? ui.closeMenu[locale] : ui.openMenu[locale]}
            aria-expanded={open}
            className="grid h-9 w-9 place-items-center rounded-full border border-line bg-card lg:hidden"
          >
            {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {open ? (
        <nav aria-label="Mobile" className="container-x grid gap-1 pb-5 lg:hidden">
          {sections.map((id) => (
            <a
              key={id}
              href={`#${id}`}
              onClick={() => setOpen(false)}
              className={`rounded-xl px-4 py-3 text-sm ${
                active === id ? "bg-tint font-semibold text-primary-text" : "text-muted hover:bg-card hover:text-fg"
              }`}
            >
              {ui.nav[id][locale]}
            </a>
          ))}
          <a href={otherHref} className="rounded-xl px-4 py-3 text-sm text-muted hover:bg-card hover:text-fg">
            {locale === "en" ? "العربية" : "English"}
          </a>
        </nav>
      ) : null}

      <div
        aria-hidden
        className="absolute bottom-0 start-0 h-0.5 bg-primary"
        style={{ width: `${progress * 100}%` }}
      />
    </header>
  );
}
