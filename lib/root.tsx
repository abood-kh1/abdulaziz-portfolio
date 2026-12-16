import type { Metadata } from "next";
import type { ReactNode } from "react";
import { arabic, display } from "@/app/fonts";
import { profile, type Locale } from "@/data/content";

const themeScript = `(function(){try{var t=localStorage.getItem('theme');if(t!=='light'){document.documentElement.classList.add('dark')}}catch(e){document.documentElement.classList.add('dark')}})()`;

export function buildMetadata(locale: Locale): Metadata {
  const title = `${profile.name[locale]} | ${profile.title[locale]}`;
  const description = profile.tagline[locale];
  return {
    title,
    description,
    alternates: { languages: { en: "/", ar: "/ar" } },
    openGraph: {
      title,
      description,
      type: "website",
      locale: locale === "ar" ? "ar_AR" : "en_US",
    },
  };
}

export function RootShell({ locale, children }: { locale: Locale; children: ReactNode }) {
  const isAr = locale === "ar";
  const fontVars = isAr
    ? ({ "--font-body": "var(--font-arabic)", "--font-display": "var(--font-arabic)" } as React.CSSProperties)
    : ({ "--font-body": "var(--font-latin)", "--font-display": "var(--font-latin)" } as React.CSSProperties);
  return (
    <html
      lang={locale}
      dir={isAr ? "rtl" : "ltr"}
      className={`${display.variable} ${arabic.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen font-sans" style={fontVars}>
        {children}
      </body>
    </html>
  );
}
