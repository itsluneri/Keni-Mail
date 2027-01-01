"use client";

import Image from "next/image";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import appIcon from "@/assets/app-icon.webp";
import mark from "@/assets/mark.webp";
import sky from "@/assets/sky.webp";
import { FACTS } from "@/components/facts";
import { Rule } from "@/components/GuideLines";
import { Icon } from "@/components/Icon";
import { COLUMN, Heading, PADDING } from "@/components/Section";
import { askShop } from "@/components/shop";

type Order =
  | { state: "looking" | "waiting" | "late" | "old" | "failed" | "none" }
  | { state: "added"; computers: number }
  | {
      state: "ready";
      key: string;
      computers: number;
      people: number;
      invite?: string;
    };

// Making the key takes Polar a few seconds
const EVERY = 1500;
const PATIENCE = 30_000;

const BUTTON =
  "inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-4.5 text-base font-medium whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-disabled:pointer-events-none aria-disabled:opacity-45";
const BLUE = `${BUTTON} bg-brand text-white hover:bg-[color-mix(in_srgb,var(--color-brand),black_18%)]`;
const PLAIN = `${BUTTON} bg-white text-black shadow-[inset_0_0_0_1px_#d8dfec] hover:bg-[#f4f6fb]`;

// Where Polar sends somebody after paying. It waits for the key and then says what to do with it.
export function Thanks() {
  const [order, setOrder] = useState<Order>({ state: "looking" });

  useEffect(() => {
    let live = true;
    let next = 0;
    const id = new URLSearchParams(window.location.search).get("order");
    const start = Date.now();
    const look = async () => {
      const { ok, data } = id
        ? await askShop<Order>(`order?id=${encodeURIComponent(id)}`)
        : { ok: true, data: { state: "none" } as Order };
      if (!live) return;
      const done = ok && data && data.state !== "waiting";
      if (done) return setOrder(data);
      const late = Date.now() - start > PATIENCE;
      setOrder({ state: late ? "late" : "waiting" });
      if (!late) next = window.setTimeout(look, EVERY);
    };
    void look();
    return () => {
      live = false;
      window.clearTimeout(next);
    };
  }, []);

  if (
    order.state === "ready" ||
    order.state === "looking" ||
    order.state === "waiting"
  )
    return <Bought order={order.state === "ready" ? order : undefined} />;
  if (order.state === "added")
    return (
      <Words lead="Thank you!" rest="Your key can do more now.">
        You can use it on {order.computers} computers. Keni Mail knows that the
        next time you open the license in its settings.
      </Words>
    );
  if (order.state === "failed")
    return (
      <Words lead="That didn’t work." rest="Nothing was paid.">
        The payment didn’t go through.{" "}
        <Link href="/#pricing">Try it again</Link>, or write to us at{" "}
        <Support />.
      </Words>
    );
  if (order.state === "none")
    return (
      <Words lead="Nothing here." rest="This page is for after buying.">
        Your license key is in the email you got. You find it on{" "}
        <a href="/api/portal">the page with your orders</a> too.
      </Words>
    );
  return (
    <Words lead="Thank you!" rest="Your key comes by email.">
      It’s also on <a href="/api/portal">the page with your orders</a>. If it
      isn’t there in a few minutes, write to us at <Support />.
    </Words>
  );
}

const Support = () => <a href={`mailto:${FACTS.email}`}>{FACTS.email}</a>;

function Words({
  lead,
  rest,
  children,
}: {
  lead: string;
  rest: string;
  children: ReactNode;
}) {
  return (
    <div
      className={`${COLUMN} ${PADDING} pt-28 pb-20 min-[86.25rem]:w-full sm:pt-40 sm:pb-28`}
    >
      <Heading as="h1" lead={lead}>
        {rest}
      </Heading>
      <p className="legal mt-6 max-w-140 text-lg leading-[1.6] text-pretty text-[#3d4352]">
        {children}
      </p>
    </div>
  );
}

const system = () => {
  const { userAgent } = navigator;
  return /Windows/.test(userAgent)
    ? "Windows"
    : /Mac OS/.test(userAgent)
      ? "Mac"
      : /Linux/.test(userAgent) && !/Android/.test(userAgent)
        ? "Linux"
        : "";
};

// The license as a card, and below it what to do now. While the key is still being made the page
// looks the same already, so nothing moves when it comes.
function Bought({ order }: { order?: Extract<Order, { state: "ready" }> }) {
  const group = !!order && order.people > 1 && !!order.invite;
  const on = order && system();
  return (
    <>
      <div
        className={`${COLUMN} ${PADDING} grid min-[86.25rem]:w-full gap-10 pt-28 pb-14 sm:pt-36 sm:pb-20 lg:grid-cols-2 lg:gap-24`}
      >
        <div className="flex flex-col justify-between">
          <Heading as="h1" lead="Thank you!">
            {/* An H and a Y have more or less room on their left than the T above them */}
            <span
              className={`inline-block ${order ? "-ml-[0.038em]" : "ml-[0.02em]"}`}
            >
              {order ? "Here’s your license key." : "Your key is being made."}
            </span>
          </Heading>
          <p className="mt-6 max-w-110 text-lg leading-[1.6] text-pretty text-[#3d4352]">
            {order
              ? "Keni is yours for good now. We don’t want you to lose this, so your key is in your email too."
              : "This only takes a few seconds."}
          </p>
        </div>
        <Card order={order} />
      </div>
      <Rule columns={group ? 3 : 2} />
      <ol
        className={`${COLUMN} grid flex-1 min-[86.25rem]:w-full ${group ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}
      >
        <Step n={1} title="Get Keni Mail" text="For Mac, Windows and Linux.">
          <Link href="/download" className={BLUE}>
            <Icon name="download" />
            {on ? `Download for ${on}` : "Download"}
          </Link>
        </Step>
        <Step
          n={2}
          title="Open it with your key"
          text="This button brings the key along, so you don’t have to type it."
        >
          <a
            href={
              order && `keni-mail://license/${encodeURIComponent(order.key)}`
            }
            aria-disabled={!order}
            className={PLAIN}
          >
            <Image src={appIcon} alt="" className="-ml-1 size-6" />
            Open Keni Mail
          </a>
        </Step>
        {group && (
          <Step
            n={3}
            title={
              order.people === 2
                ? "Invite the other person"
                : `Invite the other ${order.people - 1} people`
            }
            text={
              order.people === 2
                ? "They get a key of their own by email."
                : "Each of them gets a key of their own by email."
            }
          >
            <a href={order.invite} className={PLAIN} rel="noreferrer">
              <Icon name="user-plus" />
              Invite
            </a>
          </Step>
        )}
      </ol>
    </>
  );
}

function Card({ order }: { order?: Extract<Order, { state: "ready" }> }) {
  return (
    <div className="@container relative isolate flex min-h-68 flex-col overflow-hidden rounded-3xl bg-[#0f28b8] text-white sm:min-h-76">
      <Image
        src={sky}
        alt=""
        unoptimized
        className="absolute inset-0 -z-10 size-full scale-114 object-cover object-[30%_50%]"
      />
      <div aria-hidden="true" className="grain absolute inset-0 -z-10" />
      <div className="flex flex-1 flex-col justify-between gap-10 p-6 sm:p-7">
        <div className="flex items-center gap-2.5 text-lg font-medium">
          <Image src={mark} alt="" className="size-6 brightness-0 invert" />
          Keni
        </div>
        <p className="text-2xl leading-tight font-medium tracking-[-0.02em] sm:text-[1.75rem]">
          Lifetime license
          <span className="mt-0.5 block text-base font-normal tracking-normal text-white/80">
            {order ? `For ${order.computers} computers` : "One moment"}
          </span>
        </p>
      </div>
      <Key of={order?.key} />
    </div>
  );
}

// The last row of the card: the key, and behind a line of its own the button to copy it.
function Key({ of }: { of?: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const over = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(over);
  }, [copied]);
  const copy = () =>
    of &&
    navigator.clipboard.writeText(of).then(
      () => setCopied(true),
      () => {},
    );
  const parts = of?.split("-") ?? [];
  return (
    <div className="flex min-h-16 items-stretch border-t border-white/25">
      <div className="flex min-w-0 flex-1 items-center py-4 pr-3 pl-6 sm:pl-7">
        {of ? (
          // Whoever marks it by hand gets all of it. It is as big as fits on one line, and on a phone it
          // breaks in the middle.
          <span className="text-[min(0.9375rem,2.84cqw)] leading-6 font-medium tabular-nums select-all @max-md:text-[min(0.9375rem,4.5cqw)]">
            {[parts.slice(0, 3), parts.slice(3)].map((half, h) => (
              <span key={h} className="inline-block whitespace-nowrap">
                {half.map((part, i) => (
                  <span key={i}>
                    {part}
                    {h * 3 + i < parts.length - 1 && (
                      <span className="px-[0.1em] text-white/50">-</span>
                    )}
                  </span>
                ))}
              </span>
            ))}
          </span>
        ) : (
          <span
            role="status"
            aria-label="Your key is being made"
            className="h-2.5 w-full max-w-72 animate-pulse rounded-full bg-white/30"
          />
        )}
      </div>
      <button
        type="button"
        onClick={copy}
        disabled={!of}
        aria-label={copied ? "Copied" : "Copy your license key"}
        title={copied ? "Copied" : "Copy"}
        className="grid w-16 shrink-0 cursor-pointer place-items-center border-l border-white/25 transition-colors duration-200 hover:bg-white/12 focus-visible:bg-white/12 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
      >
        {([false, true] as const).map((done) => (
          <span
            key={String(done)}
            aria-hidden="true"
            className={`transition-[opacity,scale] duration-200 ease-glide [grid-area:1/1] ${done === copied ? "" : "scale-75 opacity-0"}`}
          >
            <Icon name={done ? "check" : "copy"} />
          </span>
        ))}
      </button>
    </div>
  );
}

function Step({
  n,
  title,
  text,
  children,
}: {
  n: number;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <li
      className={`relative ${n > 1 ? "border-sheet-line max-lg:border-t" : ""}`}
    >
      {/* The line runs on through the space above the footer, down to its first line */}
      {n > 1 && (
        <span
          aria-hidden="true"
          className="absolute top-0 -bottom-14 left-0 z-10 w-px bg-sheet-line max-lg:hidden"
        />
      )}
      <div
        className={`${PADDING} flex h-full flex-col items-start py-9 lg:py-12`}
      >
        <span
          aria-hidden="true"
          className="mb-5 grid size-7 place-items-center rounded-lg bg-tint text-sm font-medium text-brand"
        >
          {n}
        </span>
        <h2 className="text-xl font-medium text-black">{title}</h2>
        <p className="mt-1.5 mb-7 max-w-80 text-pretty text-[#646b7a]">
          {text}
        </p>
        <div className="mt-auto">{children}</div>
      </div>
    </li>
  );
}
