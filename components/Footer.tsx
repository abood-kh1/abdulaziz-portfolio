import { ArrowUp, ArrowUpRight } from "lucide-react";
import { footer, profile, ui, type Locale } from "@/data/content";
import FacePhoto from "./FacePhoto";

const navIds = ["home", "about", "experience", "projects", "skills", "education", "contact"] as const;

export default function Footer({ locale }: { locale: Locale }) {
  const links = [
    { label: ui.email[locale], href: `mailto:${profile.email}`, external: false },
    { label: ui.linkedin[locale], href: profile.linkedin, external: true },
    { label: ui.github[locale], href: profile.github, external: true },
    { label: ui.whatsapp[locale], href: profile.whatsapp, external: true },
    { label: ui.downloadCv[locale], href: profile.cv, external: true },
  ];

  return (
    <footer className="relative overflow-hidden border-t border-line">
      <div className="container-x grid gap-12 py-16 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-3">
            <span className="relative h-11 w-11 overflow-hidden rounded-full border border-primary/60 bg-tint">
              <FacePhoto variant="avatar" alt="" sizes="120px" />
            </span>
            <div>
              <p className="font-display font-bold">{profile.name[locale]}</p>
              <p className="text-xs text-muted">{profile.title[locale]}</p>
            </div>
          </div>
          <p className="mt-6 max-w-xs font-display text-2xl font-bold leading-snug">
            {footer.taglineA[locale]} <span className="text-primary-text">{footer.taglineB[locale]}</span>
          </p>
        </div>

        <nav aria-label="Footer">
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-muted rtl:font-sans rtl:text-xs rtl:tracking-normal">
            {ui.navigate[locale]}
          </p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {navIds.map((id) => (
              <li key={id}>
                <a href={`#${id}`} className="text-fg/85 hover:text-primary-text">
                  {ui.nav[id][locale]}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-muted rtl:font-sans rtl:text-xs rtl:tracking-normal">
            {ui.connect[locale]}
          </p>
          <ul className="mt-4 space-y-2.5 text-sm">
            {links.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  {...(link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="inline-flex items-center gap-1.5 text-fg/85 hover:text-primary-text"
                >
                  {link.label}
                  <ArrowUpRight className="flip-rtl h-3.5 w-3.5 text-primary-text" />
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="container-x flex flex-wrap items-center justify-between gap-3 border-t border-line py-6 text-xs text-muted">
        <p>
          © {new Date().getFullYear()} {profile.name[locale]}. {ui.rights[locale]}
        </p>
        <p className="flex items-center gap-3">
          <a href="/" hrefLang="en" className={locale === "en" ? "font-semibold text-fg" : "hover:text-fg"}>
            English
          </a>
          <a href="/ar" hrefLang="ar" className={locale === "ar" ? "font-semibold text-fg" : "hover:text-fg"}>
            العربية
          </a>
        </p>
        <p>{ui.builtWith[locale]}</p>
      </div>

      <p
        aria-hidden
        className="pointer-events-none select-none whitespace-nowrap bg-gradient-to-b from-primary/35 to-transparent bg-clip-text text-center font-display text-[13vw] font-bold leading-[0.85] tracking-tight text-transparent"
      >
        {profile.name[locale]}
      </p>

      <a
        href="#home"
        aria-label={ui.backToTop[locale]}
        className="fixed bottom-5 end-5 z-40 grid h-11 w-11 place-items-center rounded-full border border-primary/50 bg-card text-fg shadow-lg transition hover:bg-primary hover:text-on-primary"
      >
        <ArrowUp className="h-4 w-4" />
      </a>
    </footer>
  );
}
