"use client";

import Image, { type StaticImageData } from "next/image";
import { type ReactNode, useEffect, useRef, useState } from "react";
import icon from "@/assets/app-icon.webp";
// iPhone 18 Pro by James Jingyi (github.com/jamesjingyi/mockup-device-frames), Galaxy S21 from
// Meta's device frames (github.com/fastlane/frameit-frames)
import appDark from "@/assets/phones/app-dark.webp";
import appLight from "@/assets/phones/app-light.webp";
import galaxy from "@/assets/phones/galaxy.webp";
import iphone from "@/assets/phones/iphone.webp";
import { Rule } from "@/components/GuideLines";
import { COLUMN, Heading, Intro, PADDING } from "@/components/Section";

type News = { from: string; subject: string; text: string };
const IPHONE: News[] = [
  {
    from: "Emma Roth",
    subject: "Tonight",
    text: "Are you still coming? We start at eight.",
  },
  {
    from: "Paul Winter",
    subject: "Train tickets",
    text: "Got us two seats by the window.",
  },
];
const ANDROID: News[] = [
  {
    from: "Lena Vogt",
    subject: "Keys",
    text: "I left them with Tom next door.",
  },
  {
    from: "Mum",
    subject: "Sunday",
    text: "Bring the big pot if you can, please.",
  },
];

// How long each notification stays before it is the other phone's turn
const STAY = 3600;

export function Phones() {
  const stage = useRef<HTMLDivElement>(null);
  // null: both notifications stand still. Otherwise the phones take turns, starting at 0
  const [turn, setTurn] = useState<number | null>(null);

  useEffect(() => {
    const el = stage.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    const next = () => setTurn((t) => (t ?? -1) + 1);
    const observer = new IntersectionObserver(
      ([{ intersectionRatio }]) => {
        clearInterval(timer);
        if (intersectionRatio < 0.35) return setTurn((t) => t ?? -1);
        next();
        timer = setInterval(next, STAY);
      },
      { threshold: [0, 0.35] },
    );
    observer.observe(el);
    return () => {
      clearInterval(timer);
      observer.disconnect();
    };
  }, []);

  const news = (list: News[], offset: number) => {
    const t = turn === null ? 0 : turn - offset;
    return {
      ...list[Math.max(0, Math.floor(t / 2)) % list.length],
      shown: turn === null || (t >= 0 && t % 2 === 0),
    };
  };

  return (
    <section id="phone" className="pb-24 sm:pb-32">
      <Intro text="The phone app is on its way. Every license will cover one phone, iPhone or Android.">
        <Heading lead="And one">for your phone.</Heading>
      </Intro>
      <Rule columns={2} />
      <div ref={stage} className={`${COLUMN} grid lg:grid-cols-2`}>
        <Cell name="iPhone" logo={APPLE}>
          <IPhone {...news(IPHONE, 0)} />
        </Cell>
        <div aria-hidden="true" className="-mx-5 sm:-mx-10 lg:hidden">
          <Rule />
        </div>
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-[calc(50%-1px)] z-10 w-px bg-sheet-line max-lg:hidden"
        />
        <Cell name="Android" logo={ROBOT}>
          <AndroidPhone {...news(ANDROID, 1)} />
        </Cell>
      </div>
      <Rule columns={2} />
    </section>
  );
}

// Without a notification of its own it shows the first one
export function IPhone({ shown = true, ...news }: Partial<Shown>) {
  return (
    <Frame picture={iphone} className="iphone bg-[#0a0a0a] text-white">
      {/* The real app, a little lower, because the camera needs more room here */}
      <Image
        src={appDark}
        alt=""
        sizes="320px"
        className="mt-[5cqw] h-auto w-full"
      />
      <p className="absolute top-0 left-0 flex h-12 items-center px-7 pt-1 text-sm font-medium">
        11:42
      </p>
      <AppleNews {...IPHONE[0]} {...news} shown={shown} />
    </Frame>
  );
}

// Without a notification of its own it shows the first one
export function AndroidPhone({ shown = true, ...news }: Partial<Shown>) {
  return (
    <Frame picture={galaxy} className="galaxy bg-[#f0f0f0] text-black">
      {/* The real app. Its picture leaves room at the top for the time and the camera. */}
      <Image src={appLight} alt="" sizes="320px" className="h-auto w-full" />
      <p className="absolute top-[1.15%] left-[7%] text-[0.8125rem] leading-none font-medium">
        11:42
      </p>
      <AndroidNews {...ANDROID[0]} {...news} shown={shown} />
    </Frame>
  );
}

// A photo-like frame with an empty screen, laid over the app. The camera is part of the picture.
function Frame({
  picture,
  className,
  children,
}: {
  picture: StaticImageData;
  className: string;
  children: ReactNode;
}) {
  return (
    <div
      className="phone"
      style={{ aspectRatio: `${picture.width} / ${picture.height}` }}
    >
      <div className={`phone-screen ${className}`}>{children}</div>
      <Image
        src={picture}
        alt=""
        className="pointer-events-none absolute inset-0 z-30 size-full"
      />
    </div>
  );
}

function Cell({
  name,
  logo,
  children,
}: {
  name: string;
  logo: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="phone-cell relative flex h-130 flex-col items-center overflow-hidden xl:h-125 xl:items-end">
      <div
        className={`${PADDING} flex w-full items-center gap-3.5 py-7 xl:absolute xl:inset-x-0 xl:top-0 xl:flex-col xl:items-start xl:py-12`}
      >
        <h3 className="flex items-center gap-2.5 text-xl font-medium">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="size-6 fill-current"
          >
            {logo}
          </svg>
          {name}
        </h3>
        <span className="rounded-md bg-white px-2 py-0.5 text-sm font-medium text-[#646b7a] shadow-[0_0_0_1px_var(--sheet-line)]">
          Coming soon
        </span>
      </div>
      <div
        aria-hidden="true"
        className="flex w-full justify-center px-4 select-none xl:justify-end xl:pt-14 xl:pr-14"
      >
        {children}
      </div>
    </div>
  );
}

type Shown = News & { shown: boolean };

// The way iOS shows them: app icon, sender, subject and the first words
function AppleNews({ from, subject, text, shown }: Shown) {
  return (
    <div
      data-shown={shown}
      className="banner absolute inset-x-2 top-11 z-10 flex items-center gap-2.5 rounded-[1.375rem] bg-[#38383c] py-3 pr-3.5 pl-3 text-[0.8125rem] leading-[1.3]"
    >
      <Image src={icon} alt="" sizes="40px" className="size-9.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="flex justify-between font-semibold">
          {from}
          <span className="font-normal text-white/55">now</span>
        </p>
        <p className="truncate font-medium">{subject}</p>
        <p className="truncate text-white/85">{text}</p>
      </div>
    </div>
  );
}

// The way Android shows them: small round icon, app name and time, and actions below. It brings a
// strip of the background, so the round buttons of the app don't peek out above it.
function AndroidNews({ from, subject, text, shown }: Shown) {
  return (
    <div
      data-shown={shown}
      className="banner absolute inset-x-0 top-7 z-10 bg-[linear-gradient(#f0f0f0_3rem,transparent_3rem)] px-2 pt-3"
    >
      <div className="flex gap-3 rounded-[1.625rem] bg-[#e9edf8] p-3.5 text-[0.8125rem] leading-[1.35]">
        <span className="size-7 shrink-0 overflow-hidden rounded-full">
          <Image
            src={icon}
            alt=""
            sizes="48px"
            className="size-full scale-125"
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-xs leading-4 text-[#5a6070]">Keni • now</p>
          <p className="mt-0.5 text-sm font-medium">{from}</p>
          <p className="truncate text-[#434957]">
            {subject}: {text}
          </p>
          <p className="mt-2.5 flex gap-6 font-medium text-brand">
            <span>Reply</span>
            <span>Mark as read</span>
          </p>
        </div>
      </div>
    </div>
  );
}

// brand-apple and brand-android from Lunicons
const APPLE = (
  <path d="M12.25 7.8C12.55 7.8 12.95 7.65 13.41 7.46H13.41C14.14 7.17 15.07 6.8 16.09 6.89C16.74 6.93 18.56 7.12 19.75 8.86L19.74 8.87C19.54 8.99 17.57 10.2 17.59 12.66C17.62 15.7 20.24 16.7 20.27 16.71C20.25 16.79 19.85 18.15 18.89 19.55C18.05 20.78 17.19 21.99 15.83 22.01C15.17 22.03 14.73 21.84 14.27 21.64C13.8 21.44 13.3 21.22 12.53 21.22C10.99 21.22 10.51 21.99 9.25 22.05C7.93 22.09 6.93 20.72 6.09 19.51C4.36 17.02 3.05 12.5 4.82 9.44C5.7 7.91 7.25 6.95 8.95 6.93C9.66 6.91 10.34 7.17 10.94 7.41C10.96 7.42 10.99 7.43 11.02 7.44C11.5 7.63 11.91 7.8 12.25 7.8ZM15.07 5.24C14.36 6.08 13.22 6.75 12.1 6.65C11.95 5.51 12.51 4.31 13.16 3.56C13.89 2.72 15.1 2.09 16.1 2.05C16.24 3.21 15.77 4.4 15.07 5.24Z" />
);
const ROBOT = (
  <path d="M17.37 6.81C17.46 6.62 17.81 6.31 18.24 6.35C18.53 6.37 18.8 6.54 18.95 6.8C19.12 7.07 19.13 7.42 18.96 7.73C18.41 8.67 17.87 9.62 17.32 10.55C17.96 10.95 18.56 11.42 19.09 11.96C19.84 12.7 20.76 13.85 21.38 15.44C21.69 16.25 21.9 17.07 22 18H2C2.38 14.48 4.42 12.32 5.54 11.37C6.05 10.95 6.41 10.72 6.58 10.62C6.67 10.57 6.71 10.54 6.7 10.53C6.32 9.87 6.11 9.5 5.99 9.3C5.88 9.1 5.86 9.07 5.86 9.07C5.86 9.07 5.78 8.94 5.08 7.73C4.81 7.26 5 6.72 5.4 6.48C5.79 6.24 6.28 6.35 6.55 6.65C6.59 6.7 6.63 6.75 6.67 6.81C6.89 7.2 8.28 9.59 8.35 9.72C9.11 9.42 10.36 9.05 11.9 9.03C12.68 9.02 14.07 9.11 15.58 9.68C15.62 9.7 15.65 9.71 15.68 9.72C16.24 8.75 16.8 7.78 17.37 6.81ZM8.01 13.45C7.61 13.18 7.02 13.36 6.68 13.86C6.36 14.35 6.42 14.97 6.82 15.23C7.22 15.5 7.81 15.32 8.13 14.82C8.47 14.33 8.41 13.72 8.01 13.45ZM17.33 13.86C17 13.36 16.41 13.18 16.02 13.45C15.62 13.72 15.56 14.32 15.88 14.82C16.22 15.32 16.8 15.5 17.2 15.23C17.6 14.97 17.66 14.35 17.33 13.86Z" />
);
