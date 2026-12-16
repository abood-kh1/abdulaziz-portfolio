import type { Locale } from "@/data/content";
import Header from "./Header";
import InteractiveBackground from "./InteractiveBackground";
import Intro from "./Intro";
import Hero from "./Hero";
import About from "./About";
import Experience from "./Experience";
import Projects from "./Projects";
import Skills from "./Skills";
import Education from "./Education";
import Contact from "./Contact";
import Footer from "./Footer";

export default function Portfolio({ locale }: { locale: Locale }) {
  return (
    <>
      <Intro locale={locale} />
      <InteractiveBackground />
      <Header locale={locale} />
      <main className="relative overflow-x-clip">
        <Hero locale={locale} />
        <About locale={locale} />
        <Experience locale={locale} />
        <Projects locale={locale} />
        <Skills locale={locale} />
        <Education locale={locale} />
        <Contact locale={locale} />
      </main>
      <Footer locale={locale} />
    </>
  );
}
