"use client";

import Image from "next/image";
import Link from "next/link";
import {
  type ReactNode,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import inbox from "@/assets/docs/inbox.webp";
import { FACTS } from "@/components/facts";
import { Rule } from "@/components/GuideLines";
import { Icon, type IconName } from "@/components/Icon";
import { COLUMN, Heading, PADDING } from "@/components/Section";
import { askShop } from "@/components/shop";

type Id = "mac-apple" | "mac-intel" | "windows" | "linux" | "android";
type Found = {
  version: string;
  day: string;
  files: { id: Id; size: number; version?: string }[];
};
type Here = "mac" | "windows" | "linux" | "android" | "iphone";

const BUTTON =
  "inline-flex h-11 cursor-pointer items-center justify-center gap-2.5 rounded-lg px-4.5 text-base font-medium whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const BLUE = `${BUTTON} bg-brand text-white hover:bg-[color-mix(in_srgb,var(--color-brand),black_18%)]`;
const PLAIN = `${BUTTON} bg-[#f1f3f8] text-black hover:bg-[#e6e9f1]`;

const SYSTEMS: {
  id: Exclude<Here, "iphone">;
  icon: IconName;
  name: string;
  text: string;
  files: { id: Id; label: string }[];
}[] = [
  {
    id: "windows",
    icon: "windows",
    name: "Windows",
    text: "Open the file, and Keni installs itself and starts.",
    files: [{ id: "windows", label: "Download" }],
  },
  {
    id: "android",
    icon: "android",
    name: "Android",
    text: "It’s free, and it can take over your accounts from your computer. Your phone will warn you, see below.",
    files: [{ id: "android", label: "Download" }],
  },
  {
    id: "mac",
    icon: "mac",
    name: "Mac",
    text: "Not sure which chip you have? Open the Apple menu and click About This Mac.",
    files: [
      { id: "mac-apple", label: "Apple chip" },
      { id: "mac-intel", label: "Intel chip" },
    ],
  },
  {
    id: "linux",
    icon: "linux",
    name: "Linux",
    text: "One file that runs on most of them, an AppImage.",
    files: [{ id: "linux", label: "Download" }],
  },
];

// What people see the first time, because Keni is new and doesn't come from a store
const WARNINGS: { title: string; lead: string; steps: ReactNode[] }[] = [
  {
    title: "Your Android phone will warn you",
    lead: "Android does that with every app that doesn’t come from Google Play. This is what you’ll see:",
    steps: [
      <>
        Your browser may say that the file could be harmful. Tap{" "}
        <strong>Download anyway</strong>.
      </>,
      <>
        Open the file. Android asks if your browser may install apps. Turn that
        on and go back.
      </>,
      <>
        Google Play Protect may not know Keni yet. Let it scan the app, then tap{" "}
        <strong>Install</strong>.
      </>,
      <>
        On some Samsung phones, Auto Blocker stops it. It’s in the settings
        under <strong>Security and privacy</strong>. Turn it off, install Keni,
        and turn it on again.
      </>,
    ],
  },
  {
    title: "Windows may warn you too",
    lead: "Only the first time, because it doesn’t know Keni yet:",
    steps: [
      <>
        Click <strong>More info</strong> in the blue window.
      </>,
      <>
        Click <strong>Run anyway</strong>.
      </>,
    ],
  },
];

function look(): Here {
  const { userAgent, maxTouchPoints } = navigator;
  if (/Android/.test(userAgent)) return "android";
  if (/iPhone|iPad/.test(userAgent)) return "iphone";
  // An iPad says that it is a Mac
  if (/Mac/.test(userAgent)) return maxTouchPoints > 1 ? "iphone" : "mac";
  return /Linux|X11/.test(userAgent) ? "linux" : "windows";
}
const never = () => () => {};

const size = (bytes: number) => `${Math.round(bytes / 1_000_000)} MB`;
const date = (day: string) =>
  new Date(day).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

// Where everybody gets Keni, with a license or without. The big button is for the computer somebody
// has right now, and below it is everything there is.
export function Download() {
  const here = useSyncExternalStore(never, look, () => "windows" as Here);
  const [found, setFound] = useState<Found>();
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let live = true;
    void askShop<Found>("downloads").then(({ ok, data }) => {
      if (live && ok && data?.files) setFound(data);
    });
    return () => {
      live = false;
    };
  }, []);

  const file = (id: Id) => found?.files.find((one) => one.id === id);
  const mine = SYSTEMS.find(({ id }) => id === here);
  const best = mine && (mine.files.find(({ id }) => file(id)) ?? mine.files[0]);
  const about = best && file(best.id);
  // Nothing is out for this one yet
  const later = !!found && !!mine && !mine.files.some(({ id }) => file(id));
  // Until the answer is there, only what is surely out has a button
  const out = (files: { id: Id }[]) =>
    files.some(({ id }) =>
      found ? file(id) : id === "windows" || id === "android",
    );
  // If a file isn't there, nobody should end up on an empty page
  const take = (id: Id) => (event: React.MouseEvent) => {
    const gone = !!found && !file(id);
    if (gone) event.preventDefault();
    setMissing(gone);
  };

  return (
    <>
      <div
        className={`${COLUMN} overflow-hidden min-[86.25rem]:w-full lg:grid lg:grid-cols-2`}
      >
        <div className={`${PADDING} pt-28 pb-14 sm:pt-36 sm:pb-20`}>
          <Heading as="h1" lead="Download Keni.">
            For Windows and Android.
          </Heading>
          <p className="mt-6 max-w-110 text-lg leading-[1.6] text-pretty text-[#3d4352]">
            This is always the newest version. All updates are included. Mac and
            Linux come next.
          </p>
          <div className="mt-8 flex min-h-11 flex-wrap items-center gap-x-5 gap-y-3">
            {later ? (
              <p className="text-[#646b7a]">
                Keni for {mine!.name} isn’t out yet. It comes next.
              </p>
            ) : best ? (
              <a
                href={`/api/download/${best.id}`}
                onClick={take(best.id)}
                className={BLUE}
              >
                <Icon name={mine!.icon} />
                Download for {mine!.name}
              </a>
            ) : (
              <p className="text-[#646b7a]">
                There is no Keni for iPhone yet. Open{" "}
                <span className="font-medium text-black">
                  {FACTS.site}/download
                </span>{" "}
                on your computer.
              </p>
            )}
            {about && (
              <p className="text-[0.9375rem] text-[#646b7a] tabular-nums">
                Version {about.version ?? found!.version}, {size(about.size)}
                {!about.version && (
                  <span className="max-sm:hidden">, {date(found!.day)}</span>
                )}
              </p>
            )}
          </div>
          <p
            role="status"
            className={`max-w-110 text-[0.9375rem] text-[#646b7a] ${missing ? "mt-4" : ""}`}
          >
            {missing && (
              <>
                This file isn’t here right now. Try it again in a bit, or{" "}
                <a
                  href={`mailto:${FACTS.email}`}
                  className="font-medium text-brand hover:underline"
                >
                  write to us
                </a>
                .
              </>
            )}
          </p>
        </div>
        {/* The app looks in from the corner, as big as it really is */}
        <div className="relative max-lg:hidden">
          <Image
            src={inbox}
            alt="Keni with all accounts on top and the newest mails below them"
            loading="eager"
            className="absolute top-28 left-4 h-auto w-[60rem] max-w-none rounded-tl-xl shadow-[0_0_0_1px_rgb(20_30_80/0.1),0_24px_60px_rgb(10_20_80/0.12)] sm:top-36"
          />
        </div>
      </div>

      <Rule columns={4} />
      <ul
        className={`${COLUMN} grid divide-sheet-line max-lg:divide-y min-[86.25rem]:w-full lg:grid-cols-4 lg:divide-x`}
      >
        {SYSTEMS.map(({ id, icon, name, text, files }) => (
          <li
            key={id}
            className={`${PADDING} flex flex-col items-start py-9 lg:py-12`}
          >
            <Icon
              name={icon}
              className={`size-7 ${id === here ? "text-brand" : "text-[#8d95a6]"}`}
            />
            <h2 className="mt-5 text-xl font-medium text-black">{name}</h2>
            <p className="mt-1.5 mb-7 max-w-80 text-pretty text-[#646b7a]">
              {out(files) ? text : "Not out yet. It comes next."}
            </p>
            <div className="mt-auto flex flex-wrap gap-2">
              {files
                .filter(() => out(files))
                .map(({ id, label }) => (
                  <a
                    key={id}
                    href={`/api/download/${id}`}
                    onClick={take(id)}
                    aria-label={`Download for ${name}${files.length > 1 ? `, ${label}` : ""}`}
                    className={PLAIN}
                  >
                    {label}
                    {file(id) && (
                      <span className="text-sm font-normal text-[#7d8494] max-xl:hidden">
                        {size(file(id)!.size)}
                      </span>
                    )}
                  </a>
                ))}
            </div>
          </li>
        ))}
      </ul>

      <Rule columns={2} />
      <div
        className={`${COLUMN} grid divide-sheet-line max-lg:divide-y min-[86.25rem]:w-full lg:grid-cols-2 lg:divide-x`}
      >
        {WARNINGS.map(({ title, lead, steps }) => (
          <section key={title} className={`${PADDING} py-9 lg:py-12`}>
            <h2 className="text-xl font-medium text-black">{title}</h2>
            <p className="mt-2 max-w-110 text-pretty text-[#4d5464]">{lead}</p>
            <ol className="mt-5 grid max-w-110 gap-3 text-pretty text-[#4d5464] [&_strong]:font-medium [&_strong]:text-black">
              {steps.map((step, n) => (
                <li key={n} className="flex gap-3">
                  <span className="w-4 shrink-0 text-[#8d95a6] tabular-nums">
                    {n + 1}.
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>

      <Rule columns={3} stops={[0, 1 / 3, 1 / 2, 2 / 3, 1]} />
      <div
        className={`${COLUMN} grid divide-sheet-line max-lg:divide-y min-[86.25rem]:w-full lg:grid-cols-3 lg:divide-x`}
      >
        <Topic title="Installing it">
          It takes about two minutes. If your computer warns you the first time,{" "}
          <Link href="/docs/install">this page</Link> shows you what to click.
        </Topic>
        <Topic title="You have a license">
          Open Keni and enter your key. It’s in the email you got, and on{" "}
          <a href="/api/portal">the page with your orders</a>.
        </Topic>
        <Topic title="You don’t have one yet">
          Everything works for {FACTS.trialDays} days, without a card. After
          that you can <Link href="/#pricing">buy a license</Link>, once.
        </Topic>
      </div>
    </>
  );
}

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${PADDING} py-9 lg:py-12`}>
      <h2 className="text-xl font-medium text-black">{title}</h2>
      <p className="legal mt-2 max-w-100 text-pretty text-[#4d5464]">
        {children}
      </p>
    </section>
  );
}
