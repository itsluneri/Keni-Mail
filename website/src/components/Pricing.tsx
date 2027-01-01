"use client";

import Link from "next/link";
import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { FACTS } from "@/components/facts";
import { type Feature, FeatureIcon } from "@/components/FeatureIcon";
import { DarkLines, DASHED_DOWN, Rule } from "@/components/GuideLines";
import {
  computersPrice,
  dollars,
  INCLUDED,
  licensesPrice,
  MAX,
  MOST_OFF,
  saved,
  savedPercent,
  total,
} from "@/components/prices";
import { COLUMN, Heading, PADDING } from "@/components/Section";
import { askShop } from "@/components/shop";

const INSIDE: [Feature, string][] = [
  ["updates", "Lifetime updates"],
  ["accounts", "One window"],
  ["unsubscribe", "Unsubscribe"],
  ["domain", "Own domain"],
  ["ai", "Local AI"],
  ["undo", "Undo send"],
  ["later", "Send later"],
  ["search", "Search"],
  ["snooze", "Snooze"],
  ["star", "Stars"],
  ["draft", "Drafts"],
  ["file", "Attachments"],
  ["layout", "Tabs or sidebar"],
];

// Every buy button on the site leads here. What you get is on the left, and on the right a
// receipt that adds itself up, held by the guide lines.
export function Pricing() {
  const [people, setPeople] = useState(1);
  const [computers, setComputers] = useState(INCLUDED);
  const [buying, setBuying] = useState(false);
  const [answer, setAnswer] = useState("");
  // Stays while the savings fade out
  const [lastGroup, setLastGroup] = useState(2);
  const discount = saved(people);
  const group = people > 1;
  const extra = people * computersPrice(computers);

  // The shop works the price out again, so nobody can pick their own
  const buy = async () => {
    setBuying(true);
    setAnswer("");
    const { status, data } = await askShop<{ url?: string }>("checkout", {
      people,
      computers,
    });
    if (data?.url) return window.location.assign(data.url);
    setBuying(false);
    setAnswer(
      // 404 is a site without its shop, like while it is being worked on
      status === 503 || status === 404
        ? "Keni isn’t for sale yet. Please come back someday :)"
        : status === 429
          ? "That was a lot at once. Try it again in a minute."
          : "The checkout didn’t open. Please try it again.",
    );
  };

  return (
    <section data-bar="dark" className="on-dark relative pt-20 sm:pt-24">
      <DarkLines />
      <Rule columns={2} dark />
      <div className={`${COLUMN} grid lg:grid-cols-2`}>
        <div
          className={`${PADDING} flex min-w-0 flex-col justify-between gap-12 py-10`}
        >
          <Heading lead="Pay once,">keep it for good.</Heading>
          {/* On phones the first and the last one are too long for half a row */}
          <ul className="grid grid-cols-[auto_auto] gap-x-2 gap-y-3.5 sm:grid-cols-2 sm:gap-x-4 text-[0.9375rem] font-medium text-white max-sm:*:first:col-span-full max-sm:*:last:col-span-full">
            {INSIDE.map(([icon, name]) => (
              <li key={name} className="flex items-center gap-2.5 sm:gap-3">
                <FeatureIcon name={icon} />
                {name}
              </li>
            ))}
            <li className="flex items-center gap-2.5 text-[#a3a5af] sm:gap-3">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="size-6 shrink-0"
              >
                <path d="M13 5V10.7Q13 10.76 13.02 10.81Q13.05 10.87 13.09 10.91Q13.13 10.95 13.19 10.98Q13.24 11 13.3 11H19Q19.1 11 19.2 11.02Q19.29 11.04 19.38 11.08Q19.47 11.11 19.56 11.17Q19.64 11.22 19.71 11.29Q19.78 11.36 19.83 11.44Q19.89 11.53 19.92 11.62Q19.96 11.71 19.98 11.8Q20 11.9 20 12Q20 12.1 19.98 12.2Q19.96 12.29 19.92 12.38Q19.89 12.47 19.83 12.56Q19.78 12.64 19.71 12.71Q19.64 12.78 19.56 12.83Q19.47 12.89 19.38 12.92Q19.29 12.96 19.2 12.98Q19.1 13 19 13H13.3Q13.24 13 13.19 13.02Q13.13 13.05 13.09 13.09Q13.05 13.13 13.02 13.19Q13 13.24 13 13.3V19Q13 19.1 12.98 19.2Q12.96 19.29 12.92 19.38Q12.89 19.47 12.83 19.56Q12.78 19.64 12.71 19.71Q12.64 19.78 12.56 19.83Q12.47 19.89 12.38 19.92Q12.29 19.96 12.2 19.98Q12.1 20 12 20Q11.9 20 11.8 19.98Q11.71 19.96 11.62 19.92Q11.53 19.89 11.44 19.83Q11.36 19.78 11.29 19.71Q11.22 19.64 11.17 19.56Q11.11 19.47 11.08 19.38Q11.04 19.29 11.02 19.2Q11 19.1 11 19V13.3Q11 13.24 10.98 13.19Q10.95 13.13 10.91 13.09Q10.87 13.05 10.81 13.02Q10.76 13 10.7 13H5Q4.9 13 4.8 12.98Q4.71 12.96 4.62 12.92Q4.53 12.89 4.44 12.83Q4.36 12.78 4.29 12.71Q4.22 12.64 4.17 12.56Q4.11 12.47 4.08 12.38Q4.04 12.29 4.02 12.2Q4 12.1 4 12Q4 11.9 4.02 11.8Q4.04 11.71 4.08 11.62Q4.11 11.53 4.17 11.44Q4.22 11.36 4.29 11.29Q4.36 11.22 4.44 11.17Q4.53 11.11 4.62 11.08Q4.71 11.04 4.8 11.02Q4.9 11 5 11H10.7Q10.76 11 10.81 10.98Q10.87 10.95 10.91 10.91Q10.95 10.87 10.98 10.81Q11 10.76 11 10.7V5Q11 4.9 11.02 4.8Q11.04 4.71 11.08 4.62Q11.11 4.53 11.17 4.44Q11.22 4.36 11.29 4.29Q11.36 4.22 11.44 4.17Q11.53 4.11 11.62 4.08Q11.71 4.04 11.8 4.02Q11.9 4 12 4Q12.1 4 12.2 4.02Q12.29 4.04 12.38 4.08Q12.47 4.11 12.56 4.17Q12.64 4.22 12.71 4.29Q12.78 4.36 12.83 4.44Q12.89 4.53 12.92 4.62Q12.96 4.71 12.98 4.8Q13 4.9 13 5Z" />
              </svg>
              And much more
            </li>
          </ul>
        </div>

        <div className="relative min-w-0 lg:-ml-px">
          {/* Every link to the pricing leads here, to the middle of the price list, and that ends up in
              the middle of the screen below the bar. If the screen is too low, the list starts right
              below the bar instead. */}
          <span
            id="pricing"
            className="absolute top-1/2 scroll-mt-[max(50dvh-1.5rem,15rem)]"
          />
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-px max-lg:hidden"
            style={DASHED_DOWN}
          />
          <div className="-mx-5 sm:-mx-10 lg:hidden">
            <Rule dark />
          </div>
          <Line
            title="People"
            text="One license each"
            price={dollars(licensesPrice(people))}
          >
            <Stepper
              what="people"
              min={1}
              count={people}
              onChange={(count) => {
                setPeople(count);
                if (saved(count) > 0) setLastGroup(count);
              }}
            />
          </Line>
          <Rule inside dark />
          <Line
            title="Computers"
            text="Two are included"
            groupText="For each person"
            group={group}
            price={extra ? `+${dollars(extra)}` : undefined}
          >
            <Stepper
              what="computers"
              min={INCLUDED}
              count={computers}
              onChange={setComputers}
            />
          </Line>
          <Rule inside dark />
          <Line
            title="Phone"
            text="Coming soon"
            groupText="Coming soon, one for each person"
            group={group}
          />
          <Rule inside dark />
          <div className={`${PADDING} pt-8 pb-6 sm:pt-10 sm:pb-7`}>
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
              <div
                data-saved={discount || undefined}
                className="pb-1 leading-none font-medium tabular-nums"
              >
                <p className="sr-only">
                  {discount > 0
                    ? `You save ${dollars(discount)} (${savedPercent(people)}%)`
                    : `Up to ${MOST_OFF}% off for groups`}
                </p>
                <Swap
                  second={group}
                  first={
                    <span className="font-normal text-[#a3a5af]">
                      Up to {MOST_OFF}% off
                      <span className="max-sm:hidden"> for groups</span>
                    </span>
                  }
                >
                  <span className="flex items-center gap-[0.28em] text-white">
                    You save
                    <Rolling text={dollars(saved(lastGroup))} />
                    <span className="flex font-normal max-xl:hidden">
                      (<Rolling text={`${savedPercent(lastGroup)}%`} />)
                    </span>
                  </span>
                </Swap>
              </div>
              <p className="sr-only" aria-live="polite">
                Total {dollars(total(people, computers))}
              </p>
              <Rolling
                text={dollars(total(people, computers))}
                className={`-mr-[0.06em] ml-auto font-medium tracking-[-0.045em] text-white transition-[font-size] duration-400 ease-glide ${dollars(total(people, computers)).length > 9 ? "text-3xl sm:text-4xl" : "text-[2.5rem] sm:text-5xl"}`}
              />
            </div>
            <button
              type="button"
              onClick={buy}
              disabled={!FACTS.selling}
              aria-disabled={buying}
              className="mt-6 h-11 w-full cursor-pointer rounded-lg bg-brand text-[0.9375rem] font-medium text-white transition-colors duration-200 hover:bg-[color-mix(in_srgb,var(--color-brand),black_18%)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-default disabled:bg-white/8 disabled:text-[#a3a5af]"
            >
              {!FACTS.selling
                ? "Coming soon"
                : buying
                  ? "Opening the checkout"
                  : "Buy now"}
            </button>
            <p
              role="status"
              className="mt-3 h-5 text-center text-sm text-[#a3a5af]"
            >
              {answer || (
                <>
                  No subscription.{" "}
                  <Link
                    href="/download"
                    className="rounded-sm transition-colors duration-200 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    You can try it {FACTS.trialDays} days for free.
                  </Link>
                </>
              )}
            </p>
          </div>
        </div>
      </div>
      <Rule columns={2} dark />
    </section>
  );
}

// Two texts in the same place. One leaves upwards while the other one comes in from below.
function Swap({
  first,
  second,
  children,
  end,
}: {
  first: ReactNode;
  second: boolean;
  children: ReactNode;
  end?: boolean;
}) {
  const part =
    "[grid-area:1/1] transition-[opacity,translate,filter] duration-350 ease-glide";
  return (
    <span
      aria-hidden="true"
      className={`grid items-center ${end ? "justify-items-end" : "justify-items-start"}`}
    >
      <span
        className={`${part} ${second ? "-translate-y-[60%] opacity-0 blur-[2px]" : ""}`}
      >
        {first}
      </span>
      <span
        className={`${part} ${second ? "" : "translate-y-[60%] opacity-0 blur-[2px]"}`}
      >
        {children}
      </span>
    </span>
  );
}

// One line of the receipt. Without a price it is included.
function Line({
  title,
  text,
  groupText,
  group = false,
  price,
  children,
}: {
  title: string;
  text: string;
  groupText?: string;
  group?: boolean;
  price?: string;
  children?: ReactNode;
}) {
  // Stays while it fades out
  const [lastPrice, setLastPrice] = useState(price ?? "+$4.99");
  if (price && price !== lastPrice) setLastPrice(price);

  return (
    <div
      className={`${PADDING} flex h-17 items-center gap-3 max-[23rem]:gap-2 sm:h-20 sm:gap-5`}
    >
      <div className="mr-auto space-y-0.5 leading-snug whitespace-nowrap">
        <p className="font-medium text-white">{title}</p>
        <div
          className={`text-sm text-[#a3a5af] ${children ? "max-sm:hidden" : ""}`}
        >
          <span className="sr-only">
            {group && groupText ? groupText : text}
          </span>
          <Swap first={text} second={group && !!groupText}>
            {groupText}
          </Swap>
        </div>
      </div>
      {children}
      <div
        className={`flex min-w-17 justify-end text-[0.9375rem] text-[#c9cad1] max-[23rem]:min-w-0 max-[23rem]:text-sm sm:min-w-24 sm:text-base ${price && price.length > 9 ? "max-sm:hidden" : ""}`}
      >
        <span className="sr-only">{price ?? "Included"}</span>
        <Swap end first="Included" second={!!price}>
          <Rolling text={lastPrice} />
        </Swap>
      </div>
    </div>
  );
}

// The price follows while someone types. Too small a number goes back to the last good one.
function Stepper({
  what,
  min,
  count,
  onChange,
}: {
  what: string;
  min: number;
  count: number;
  onChange: (count: number) => void;
}) {
  const [typed, setTyped] = useState<string>();
  const button =
    "grid size-7 cursor-pointer place-items-center rounded-md text-white transition-colors duration-150 enabled:hover:bg-white/12 disabled:cursor-default disabled:text-[#6d707c] focus-visible:outline-2 focus-visible:outline-white";
  const less = Math.max(min, count - 1);
  const more = Math.min(MAX, count + 1);

  return (
    <div className="flex items-center rounded-lg bg-white/8 p-0.5">
      <button
        type="button"
        aria-label={`Fewer ${what}`}
        disabled={less === count}
        onClick={() => onChange(less)}
        className={button}
      >
        <Sign />
      </button>
      <span className="relative">
        {/* The number rolls, so the real one in the field only shows while someone types */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 grid place-items-center text-base font-medium text-white ${typed === undefined ? "" : "opacity-0"}`}
        >
          <Rolling text={String(count)} />
        </span>
        <input
          type="text"
          inputMode="numeric"
          aria-label={`Number of ${what}`}
          value={typed ?? count}
          onFocus={(event) => event.target.select()}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, 3);
            setTyped(digits);
            if (Number(digits) >= min) onChange(Number(digits));
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            const next = { ArrowUp: more, ArrowDown: less }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            setTyped(undefined);
            onChange(next);
          }}
          onBlur={() => setTyped(undefined)}
          className={`relative h-7 w-8 bg-transparent text-center text-base font-medium tabular-nums caret-white outline-none selection:bg-white/20 max-[23rem]:w-7 ${typed === undefined ? "text-transparent" : "text-white"}`}
        />
      </span>
      <button
        type="button"
        aria-label={`More ${what}`}
        disabled={more === count}
        onClick={() => onChange(more)}
        className={button}
      >
        <Sign plus />
      </button>
    </div>
  );
}

function Sign({ plus }: { plus?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      strokeLinecap="round"
      className="size-4 fill-none stroke-current stroke-[1.75]"
    >
      <path d={plus ? "M8 3.5v9M3.5 8h9" : "M3.5 8h9"} />
    </svg>
  );
}

// Takes the width of its content, and moves to a new width instead of jumping there
function Grow({ children }: { children: ReactNode }) {
  const inner = useRef<HTMLSpanElement>(null);
  const [width, setWidth] = useState<number>();
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    // Rounded up, or the last letter could wrap
    const measure = () => setWidth(Math.ceil(el.offsetWidth));
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <span
      className="inline-flex justify-end overflow-x-clip align-top transition-[width] duration-400 ease-glide"
      style={{ width }}
    >
      <span ref={inner} className="shrink-0 whitespace-nowrap">
        {children}
      </span>
    </span>
  );
}

// Each digit of the price rolls to its new value, like the address wheel
function Rolling({
  text,
  className = "",
}: {
  text: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`block leading-none tabular-nums ${className}`}
    >
      <Grow>
        <span className="flex px-[0.05em]">
          {[...text].map((sign, i) => {
            // Counted from the end, so the cents stay the cents when a digit comes in front
            const place = text.length - i;
            if (!/\d/.test(sign))
              return <span key={`${place}${sign}`}>{sign}</span>;
            return (
              <span key={place} className="rolling">
                <span style={{ translate: `0 ${Number(sign) * -10}%` }}>
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => (
                    <span key={digit}>{digit}</span>
                  ))}
                </span>
              </span>
            );
          })}
        </span>
      </Grow>
    </span>
  );
}
