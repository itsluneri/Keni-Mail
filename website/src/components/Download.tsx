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

type Id = "mac-apple" | "mac-intel" | "windows" | "linux";
type Found = {
  version: string;
  day: string;
  files: { id: Id; size: number }[];
};
type Here = "mac" | "windows" | "linux" | "phone";

const BUTTON =
  "inline-flex h-11 cursor-pointer items-center justify-center gap-2.5 rounded-lg px-4.5 text-base font-medium whitespace-nowrap transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const BLUE = `${BUTTON} bg-brand text-white hover:bg-[color-mix(in_srgb,var(--color-brand),black_18%)]`;
const PLAIN = `${BUTTON} bg-[#f1f3f8] text-black hover:bg-[#e6e9f1]`;

const SYSTEMS: {
  id: Exclude<Here, "phone">;
  icon: IconName;
  name: string;
  text: string;
  files: { id: Id; label: string }[];
}[] = [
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
    id: "windows",
    icon: "windows",
    name: "Windows",
    text: "Open the file, and Keni installs itself and starts.",
    files: [{ id: "windows", label: "Download" }],
  },
  {
    id: "linux",
    icon: "linux",
    name: "Linux",
    text: "One file that runs on most of them, an AppImage.",
    files: [{ id: "linux", label: "Download" }],
  },
];

function look(): Here {
  const { userAgent, maxTouchPoints } = navigator;
  if (/iPhone|iPad|Android/.test(userAgent)) return "phone";
  // An iPad says that it is a Mac
  if (/Mac/.test(userAgent)) return maxTouchPoints > 1 ? "phone" : "mac";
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
            For Mac, Windows and Linux.
          </Heading>
          <p className="mt-6 max-w-110 text-lg leading-[1.6] text-pretty text-[#3d4352]">
            This is always the newest version. All updates are included.
          </p>
          <div className="mt-8 flex min-h-11 flex-wrap items-center gap-x-5 gap-y-3">
            {best ? (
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
                Keni is for your computer. Open{" "}
                <span className="font-medium text-black">
                  {FACTS.site}/download
                </span>{" "}
                there.
              </p>
            )}
            {about && (
              <p className="text-[0.9375rem] text-[#646b7a] tabular-nums">
                Version {found!.version}, {size(about.size)}
                <span className="max-sm:hidden">, {date(found!.day)}</span>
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

      <Rule columns={3} />
      <ul
        className={`${COLUMN} grid divide-sheet-line max-lg:divide-y min-[86.25rem]:w-full lg:grid-cols-3 lg:divide-x`}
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
              {text}
            </p>
            <div className="mt-auto flex flex-wrap gap-2">
              {files.map(({ id, label }) => (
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

      <Rule columns={3} />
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
