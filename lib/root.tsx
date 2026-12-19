import Assistant from "@/components/Assistant";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { arabic, display } from "@/app/fonts";
import { profile, type Locale } from "@/data/content";

const themeScript = `(function(){var d=document.documentElement;try{if(localStorage.getItem('theme')!=='light'){d.classList.add('dark')}}catch(e){d.classList.add('dark')}try{if(sessionStorage.getItem('intro')){d.dataset.intro='done'}}catch(e){}})()`;

export function buildMetadata(locale: Locale): Metadata {
  const title = `${profile.name[locale]} | ${profile.title[locale]}`;
  const description = profile.tagline[locale];
  const image = {
    url: "/images/og.png",
    width: 1200,
    height: 630,
    alt: locale === "ar" ? "المساعد الذكي لعبدالعزيز الخزندار" : "Abdulaziz Al-Khazendar's AI assistant",
  };
  return {
    title,
    description,
    alternates: { languages: { en: "/", ar: "/ar" } },
    openGraph: {
      title,
      description,
      type: "website",
      locale: locale === "ar" ? "ar_AR" : "en_US",
      images: [image],
    },
    twitter: { card: "summary_large_image", title, description, images: [image] },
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
        <Assistant locale={locale}/>
      </body>
    </html>
  );
}
