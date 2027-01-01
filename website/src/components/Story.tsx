"use client";

import Image, { type StaticImageData } from "next/image";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import keni from "@/assets/app-icon.webp";
import duolingo from "@/assets/logos/duolingo.svg";
import gmail from "@/assets/logos/gmail.svg";
import icloud from "@/assets/logos/icloud.svg";
import linkedin from "@/assets/logos/linkedin.svg";
import outlook from "@/assets/logos/outlook.svg";
import pinterest from "@/assets/logos/pinterest.svg";
import { COLUMN, PADDING } from "@/components/Section";

// The logos are free to use: Outlook and Duolingo from selfh.st/icons (CC BY 4.0), Gmail and
// LinkedIn from SVG Logos (CC0), the others from Simple Icons (CC0). `height` is in em and differs, so that every
// logo looks equally big. `tilt` is in degrees.
type Logo = { src: StaticImageData; height: number; tilt: number };

const ACCOUNTS: Logo[] = [
  { src: gmail, height: 0.8, tilt: -5 },
  { src: outlook, height: 1.06, tilt: 5 },
  { src: icloud, height: 0.74, tilt: -4 },
];
const NEWSLETTERS: Logo[] = [
  { src: linkedin, height: 0.94, tilt: -6 },
  { src: duolingo, height: 1.02, tilt: 6 },
  { src: pinterest, height: 1.02, tilt: -5 },
];
const APP: Logo[] = [{ src: keni, height: 1.12, tilt: 6 }];

const LAST = 3;
// A thought lights up when it gets above this part of the screen
const READING = 0.6;
// How long the newsletters stay away before they come back
const EMPTY = 1800;

// Lights up one thought after the other while the page scrolls past. The marker on the guide line
// moves along.
export function Story() {
  const text = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  // Before the script runs, everything is lit
  const [step, setStep] = useState<number>();
  const [left, setLeft] = useState(NEWSLETTERS.length);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const thoughts = text.current?.querySelectorAll(".thought") ?? [];
      const passed = [...thoughts].filter(
        (thought) =>
          thought.getBoundingClientRect().top < innerHeight * READING,
      );
      setStep(Math.max(0, passed.length - 1));
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    schedule();
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
    };
  }, []);

  useEffect(() => {
    if (step === undefined) return;
    const place = () => {
      const thought =
        text.current?.querySelectorAll<HTMLElement>(".thought")[step];
      if (!thought || !marker.current) return;
      const line = parseFloat(getComputedStyle(thought).lineHeight);
      marker.current.style.translate = `0 ${thought.offsetTop + line / 2}px`;
    };
    place();
    addEventListener("resize", place);
    return () => removeEventListener("resize", place);
  }, [step]);

  useEffect(() => {
    if (left) return;
    const timer = setTimeout(() => setLeft(NEWSLETTERS.length), EMPTY);
    return () => clearTimeout(timer);
  }, [left]);

  const state = (own: number) =>
    step === undefined || step === own
      ? "now"
      : step < own
        ? "before"
        : "after";

  return (
    <section
      id="product"
      aria-label="Accounts and newsletters"

      className="relative pt-20 sm:pt-28"
    >
      <div ref={text} className={COLUMN}>
        <span
          ref={marker}
          aria-hidden="true"
          className="absolute top-0 -left-1 -mt-1 size-[9px] rounded-full bg-brand shadow-[0_0_0_4px_#fff] transition-[translate] duration-500 ease-glide"
        />
        <div
          className={`${PADDING} space-y-[1.05em] text-[clamp(1.5rem,7vw,1.75rem)] leading-[1.42] font-[450] tracking-[-0.022em] sm:text-4xl sm:leading-[1.42] `}
        >
          <Thought state={state(0)}>
            Most of us have more than one inbox. <Logos logos={ACCOUNTS} />
          </Thought>
          <Thought state={state(1)}>
            Half of what’s in there is newsletters we stopped reading ages ago.{" "}
            <Logos
              logos={NEWSLETTERS}
              left={left}
              lit={step === LAST || left < NEWSLETTERS.length}
            />
          </Thought>
          <Thought state={state(2)}>
            Keni keeps all your accounts in one window, and newsletters in a
            folder of their own. <Logos logos={APP} />
          </Thought>
          <Thought state={state(3)}>
            And if you’ve had enough of one, <br className="max-sm:hidden" />
            you just click{" "}
            <button
              type="button"
              onClick={() => {
                if (!left) return;
                setLeft(left - 1);
              }}
              className="inline-block cursor-pointer rounded-[0.3em] bg-[#e6edfe] px-[0.32em] leading-[1.26] text-brand select-none hover:bg-[#d6e1fd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              Unsubscribe
            </button>
          </Thought>
        </div>
      </div>
    </section>
  );
}

function Thought({ state, children }: { state: string; children: ReactNode }) {
  return (
    <p data-state={state} className="thought max-w-[62rem] text-balance">
      {children}
    </p>
  );
}

// Stays on one line together. `left` is how many of them are still there.
function Logos({
  logos,
  left = logos.length,
  lit,
}: {
  logos: Logo[];
  left?: number;
  lit?: boolean;
}) {
  return (
    <span
      data-lit={lit || undefined}
      className="logos ml-[0.1em] inline-flex items-center gap-[0.2em] align-[-0.16em] whitespace-nowrap"
    >
      {logos.map(({ src, height, tilt }, i) => (
        <span
          key={i}
          data-gone={i >= left || undefined}
          className="logo-place relative grid h-[1.06em] place-items-center"
          style={{ "--place": i, "--tilt": `${tilt}deg` } as CSSProperties}
        >
          <Image
            src={src}
            alt=""
            sizes="60px"
            className="logo w-auto"
            style={{ height: `${height}em` }}
          />
        </span>
      ))}
    </span>
  );
}
