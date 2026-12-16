"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ArrowUpRight, Check, Copy, Mail, MapPin, Send } from "lucide-react";
import { contact, profile, ui, type Locale } from "@/data/content";
import { GitHubIcon, LinkedInIcon, WhatsAppIcon } from "./icons";
import Reveal from "./Reveal";

const MAX = 2000;

function LocalTime({ locale }: { locale: Locale }) {
  const [time, setTime] = useState("");
  useEffect(() => {
    const format = () =>
      new Intl.DateTimeFormat(locale === "ar" ? "ar-EG" : "en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/Gaza",
      }).format(new Date());
    setTime(format());
    const id = setInterval(() => setTime(format()), 30_000);
    return () => clearInterval(id);
  }, [locale]);
  return <span className="font-mono">{time || "--:--"}</span>;
}

function Channel({
  href,
  icon,
  label,
  value,
  external,
  children,
}: {
  href: string;
  icon: ReactNode;
  label: string;
  value: string;
  external?: boolean;
  children?: ReactNode;
}) {
  return (
    <li className="flex items-center gap-2 border-b border-line last:border-0">
      <a
        href={href}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        className="channel group flex min-w-0 flex-1 items-center gap-4 py-4"
      >
        <span className="channel-tile grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-primary/30 bg-tint text-primary-text">
          {icon}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[10px] uppercase tracking-[0.25em] text-muted rtl:font-sans rtl:text-xs rtl:tracking-normal">
            {label}
          </span>
          <span dir="ltr" className="block truncate font-semibold group-hover:text-primary-text rtl:text-right">
            {value}
          </span>
        </span>
        <ArrowUpRight className="channel-arrow flip-rtl h-4 w-4 shrink-0 text-muted" />
      </a>
      {children}
    </li>
  );
}

export default function Contact({ locale }: { locale: Locale }) {
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState("");

  const copyEmail = async () => {
    try {
      await navigator.clipboard.writeText(profile.email);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const name = String(data.get("name") ?? "");
    const email = String(data.get("email") ?? "");
    const body = `${message}\n\n— ${name}\n${email}`;
    window.location.href = `mailto:${profile.email}?subject=${encodeURIComponent(
      contact.subject[locale],
    )}&body=${encodeURIComponent(body)}`;
  };

  const field =
    "w-full rounded-xl border border-line bg-surface px-4 py-3 text-sm outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/30";

  return (
    <section id="contact" className="relative border-t border-line/60 py-24">
      <div aria-hidden className="absolute bottom-0 start-[-10%] h-[420px] w-[420px] rounded-full bg-primary/10 blur-[130px]" />
      <div className="container-x relative grid gap-10 lg:grid-cols-2">
        <Reveal>
          <p className="eyebrow">{contact.eyebrow[locale]}</p>
          <h2 className="mt-4 font-display text-4xl font-bold leading-[1.1] tracking-tight sm:text-6xl">
            {contact.headingA[locale]}
            <br />
            <span className="text-primary-text">{contact.headingB[locale]}</span>
          </h2>
          <p className="mt-6 max-w-md leading-relaxed text-muted">{contact.sub[locale]}</p>

          <ul className="mt-8">
            <Channel href={`mailto:${profile.email}`} icon={<Mail className="h-5 w-5" />} label={ui.email[locale]} value={profile.email}>
              <button
                type="button"
                onClick={copyEmail}
                aria-label={copied ? ui.copied[locale] : ui.copy[locale]}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-line text-muted transition hover:border-primary/60 hover:text-primary-text"
              >
                {copied ? <Check className="h-4 w-4 text-primary-text" /> : <Copy className="h-4 w-4" />}
              </button>
            </Channel>
            <Channel
              href={profile.linkedin}
              external
              icon={<LinkedInIcon className="h-5 w-5" />}
              label={ui.linkedin[locale]}
              value={profile.linkedinHandle}
            />
            <Channel
              href={profile.github}
              external
              icon={<GitHubIcon className="h-5 w-5" />}
              label={ui.github[locale]}
              value={profile.githubHandle}
            />
            <Channel
              href={profile.whatsapp}
              external
              icon={<WhatsAppIcon className="h-5 w-5" />}
              label={ui.whatsapp[locale]}
              value={profile.whatsappDisplay}
            />
          </ul>

          <p className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted">
            <span className="inline-flex items-center gap-2">
              <MapPin className="h-4 w-4 text-primary-text" />
              {profile.location[locale]}
            </span>
            <span>
              {ui.localTime[locale]} · <LocalTime locale={locale} />
            </span>
          </p>
        </Reveal>

        <Reveal delay={0.1}>
          <form onSubmit={onSubmit} className="card p-6 sm:p-8">
            <h3 className="font-display text-xl font-bold">{contact.formTitle[locale]}</h3>
            <p className="mt-1 text-sm text-muted">{contact.formNote[locale]}</p>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="sr-only">{contact.name[locale]}</span>
                <input name="name" required autoComplete="name" placeholder={contact.name[locale]} className={field} />
              </label>
              <label className="block">
                <span className="sr-only">{contact.emailField[locale]}</span>
                <input
                  name="email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder={contact.emailField[locale]}
                  className={field}
                />
              </label>
            </div>
            <label className="mt-4 block">
              <span className="sr-only">{contact.message[locale]}</span>
              <textarea
                name="message"
                required
                rows={8}
                maxLength={MAX}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={contact.message[locale]}
                className={`${field} resize-y`}
              />
            </label>
            <div className="mt-4 flex items-center justify-between gap-4">
              <span className="font-mono text-xs text-muted">
                {message.length} / {MAX}
              </span>
              <button type="submit" className="btn-primary">
                <Send className="flip-rtl h-4 w-4" />
                {contact.send[locale]}
              </button>
            </div>
          </form>
        </Reveal>
      </div>
    </section>
  );
}
