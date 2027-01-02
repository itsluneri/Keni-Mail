import Image from "next/image";
import type { ReactNode } from "react";
import app from "@/assets/docs/inbox.webp";
import sky from "@/assets/sky.webp";
import { Closing } from "@/components/Closing";
import { FACTS } from "@/components/facts";
import { Rule, SheetLines } from "@/components/GuideLines";
import { PostJsonLd } from "@/components/JsonLd";
import { pageMetadata } from "@/components/metadata";
import { WordBand } from "@/components/post/WordBand";
import { longDay, WHY } from "@/components/posts";
import { COLUMN, PADDING } from "@/components/Section";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata = pageMetadata(
  { title: WHY.title, description: WHY.text },
  {
    day: WHY.day,
    search: {
      description:
        "Other email clients were slow, ugly, too expensive or did far too much. So I made Keni, a private mail app for Mac, Windows and Linux.",
    },
  },
);

const PROBLEMS = [
  [
    "They were slow.",
    "An email is mostly text. It should be there the moment you click it.",
  ],
  [
    "They were ugly.",
    "You see your inbox every single day. It may as well look good.",
  ],
  [
    "They were annoying to use.",
    "What you need should be right there, and what you never touch shouldn’t be in the way.",
  ],
  [
    "They did far too much.",
    "I don’t need a control room to read three messages.",
  ],
  [
    "They felt like AI slop.",
    "Keni can use AI if you want, but it never writes for you without asking.",
  ],
  [
    "They were too expensive.",
    `It’s your own mail. You shouldn’t have to rent it. Keni costs ${FACTS.price}, once.`,
  ],
  [
    "They weren’t safe.",
    "Keni saves your mail on your computer, and it stays there unless you turn on AI. I don’t have a copy, so I couldn’t read it even if I wanted to.",
  ],
];

export default function Why() {
  return (
    <>
      <PostJsonLd {...WHY} />
      <SiteHeader back={{ name: "Blog", href: "/blog" }} />
      <main className="flex flex-1 flex-col">
        <article>
          <header data-bar="light" className="relative z-10">
            <SheetLines />
            <div
              className={`${COLUMN} ${PADDING} pt-28 pb-14 text-center sm:pt-34 sm:pb-18`}
            >
              <h1 className="text-[clamp(2.375rem,5vw,4.5rem)] leading-[1.04] font-[450] tracking-[-0.045em] text-balance text-black">
                {WHY.title}
              </h1>
              <p className="mt-5 text-[#646b7a] sm:mt-7 sm:text-lg">
                <time dateTime={WHY.day}>{longDay(WHY.day)}</time> by{" "}
                <a
                  href="https://x.com/itsluneri"
                  className="rounded-sm text-black transition-colors duration-200 hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
                >
                  @itsluneri
                </a>
              </p>
            </div>
            <Rule />
          </header>
          <WordBand />
          <div data-bar="light" className="relative z-10 pb-24 sm:pb-36">
            <SheetLines />
            <Rule />
            <div className={`${COLUMN} ${PADDING}`}>
              <div className="story mx-auto max-w-[42.5rem] pt-14 text-[#23262d] sm:pt-20">
                <p className="text-2xl leading-[1.35] font-[450] tracking-[-0.028em] text-[#7b8294] sm:text-[1.75rem]">
                  There are more mail apps than anyone could ever try.{" "}
                  <span className="text-black">
                    I&nbsp;didn’t like any of them, so here’s&nbsp;mine.
                  </span>
                </p>

                <h2>I just wanted to read my mail</h2>
                <p>
                  Mail isn’t complicated. Somebody writes to you, you read it,
                  and sometimes you write back. That’s most of it.
                </p>
                <p>
                  But almost every app I opened wanted to be much more than
                  that. They were full of random extra features, and my mail was
                  somewhere in the middle.
                </p>

                <h2>What was wrong with them</h2>
                <ul>
                  {PROBLEMS.map(([what, why]) => (
                    <li key={what}>
                      <strong>{what}</strong> {why}
                    </li>
                  ))}
                </ul>

                <h2>So I made my own</h2>
                <p>
                  It’s called Keni, and it’s the app I was looking for. All your
                  accounts are in one window, the important mail is on top, and
                  newsletters get a folder of their own. If you’ve had enough of
                  one, you get rid of it with a single click.
                </p>
                <div className="relative isolate my-9 overflow-clip rounded-2xl bg-[#0f28b8] pt-6 pl-6 select-none sm:my-11 sm:rounded-3xl sm:px-10 sm:pt-10 lg:-mx-26 lg:px-16 lg:pt-16">
                  <Image
                    src={sky}
                    alt=""
                    unoptimized
                    className="absolute inset-0 -z-10 size-full scale-114 object-cover object-[30%_50%]"
                  />
                  <div
                    aria-hidden="true"
                    className="grain absolute inset-0 -z-10"
                  />
                  {/* On phones it is bigger and runs out on the right, so one can still read it */}
                  <div className="aspect-[16/9.2] overflow-clip rounded-tl-xl sm:rounded-t-xl">
                    <Image
                      src={app}
                      alt="Keni with three accounts on top, and the newest mails of all of them in one list"
                      className="h-auto w-full max-sm:w-[170%] max-sm:max-w-none"
                    />
                  </div>
                </div>
                <p>
                  It runs on Mac, Windows and Linux, and the phone app is coming
                  soon.
                </p>

                <h2>“We” is mostly me</h2>
                <p>
                  There is no big team behind Keni. I design it and I build it,
                  and if something is broken, it’s my fault.
                </p>
                <p>
                  But Keni is open source. You can read the code, and if you
                  want to fix or add something, you can send a pull request.
                  That’s where the “we” comes from.
                </p>

                <h2>Where your money goes</h2>
                <p>
                  I’m also building a browser with two others. It’s called{" "}
                  <TextLink href="https://cirenic.com">Cirenic</TextLink>, it’s
                  private and open source, and it’s free. A free browser doesn’t
                  pay for itself, so most of what Keni earns goes into it.
                </p>

                <h2>Keni is out today</h2>
                <p>
                  This is the very first version. It won’t be perfect, and I’ll
                  keep working on it. If something annoys you,{" "}
                  <TextLink href="https://x.com/itsluneri">
                    tell me on X
                  </TextLink>
                  . That’s how all of this started.
                </p>
              </div>
            </div>
          </div>
        </article>
        <Closing />
        <SiteFooter />
      </main>
    </>
  );
}

function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      className="rounded-sm text-brand underline decoration-brand/30 underline-offset-4 transition-colors duration-200 hover:decoration-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      {children}
    </a>
  );
}
