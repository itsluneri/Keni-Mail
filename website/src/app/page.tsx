import Link from "next/link";
import { Addresses } from "@/components/Addresses";
import { Chevron } from "@/components/Chevron";
import { Closing } from "@/components/Closing";
import { FACTS } from "@/components/facts";
import { Features } from "@/components/Features";
import { DarkLines, HeroGuideLines, SheetLines } from "@/components/GuideLines";
import { HeroGradient } from "@/components/HeroGradient";
import { HeroVideo } from "@/components/HeroVideo";
import { AppJsonLd } from "@/components/JsonLd";
import { Phones } from "@/components/Phones";
import { Pricing } from "@/components/Pricing";
import { Privacy } from "@/components/Privacy";
import { Questions } from "@/components/Questions";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Story } from "@/components/Story";

export default function Home() {
  return (
    <>
      <AppJsonLd />
      <SiteHeader overHero />
      <main className="flex flex-1 flex-col bg-dark">
        {/* At least 3rem short of the screen. The bottom padding puts the video on the guide line */}
        <section className="relative z-10 flex min-h-[calc(100svh-3rem)] flex-col pb-[calc(6rem+1px)]">
          {/* The light part ends halfway down the video, so the dark app leads into the dark page.
            Only this background is cut off at the bottom, so menus can hang past it */}
          <div
            data-bar="light"
            className="hero-light absolute inset-x-0 top-0 -z-10 overflow-hidden"
          >
            <HeroGradient />
            <HeroGuideLines />
          </div>
          <div
            data-bar="dark"
            className="hero-dark absolute inset-x-0 bottom-0 -z-10"
          >
            <DarkLines />
          </div>
          <div className="flex flex-1 flex-col items-center justify-center pt-24 pb-10 sm:pt-28 sm:pb-14">
            <Link
              href="/blog/why-another-email-client"
              className="relative flex h-6 w-fit items-center gap-1.5 rounded-full border border-[#5b7398]/40 bg-white/25 bg-clip-padding pr-2 pl-2.5 text-xs font-medium text-[#44526d] transition-colors duration-200 after:absolute after:-inset-2 hover:bg-black/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Why we built another mail app
              <Chevron />
            </Link>
            {/* 36px on a 40px line. Phones are smaller and wrap on their own, into even lines */}
            <h1 className="mt-5 max-w-[21rem] px-2 text-center text-[clamp(1.5rem,7.4vw,1.75rem)] leading-[calc(40/36)] font-[450] text-balance text-black sm:max-w-none sm:text-4xl sm:leading-10">
              The private mail app that quiets <br className="max-sm:hidden" />
              the inbox other apps made loud.
            </h1>
            <div className="mt-7 flex gap-2">
              <Link
                href="#pricing"
                className="relative flex h-9 w-fit items-center rounded-lg bg-brand px-4 text-sm font-medium text-white transition-colors duration-200 after:absolute after:-inset-1 hover:bg-[color-mix(in_srgb,var(--color-brand),black_18%)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Buy now for {FACTS.price}
              </Link>
              <Link
                href="/download"
                className="relative flex h-9 w-fit items-center rounded-lg bg-white/60 px-4 text-sm font-medium text-black backdrop-blur-md transition-colors duration-200 after:absolute after:-inset-1 hover:bg-white/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Try it free
              </Link>
            </div>
          </div>
          <HeroVideo />
        </section>

        {/* White sheets with the same corners as the hero, and the dark page around them */}
        <div
          data-bar="light"
          className="relative rounded-[2rem] bg-background pb-24"
        >
          <SheetLines />
          <Addresses />
          <Privacy />
        </div>
        <Features />
        <div data-bar="light" className="relative rounded-[2rem] bg-background">
          <SheetLines />
          <Story />
          <Phones />
        </div>
        <Pricing />
        <Questions />
        {/* Dark behind its upper corners, white like the footer behind the lower ones */}
        <div className="bg-linear-to-b from-dark from-50% to-background to-50%">
          <Closing />
        </div>
        <SiteFooter />
      </main>
    </>
  );
}
