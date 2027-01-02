import Image from "next/image";
import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import cloudflare from "@/assets/mail/cloudflare.svg";
import fastmail from "@/assets/mail/fastmail.svg";
import gmail from "@/assets/mail/gmail.svg";
import gmx from "@/assets/mail/gmx.svg";
import icloud from "@/assets/mail/icloud.svg";
import ionos from "@/assets/mail/ionos.svg";
import outlook from "@/assets/mail/outlook.svg";
import proton from "@/assets/mail/proton.svg";
import { Arrow } from "@/components/Arrow";
import { Keys } from "@/components/docs/Keys";
import { Book } from "@/components/drawings/Docs";
import { FACTS } from "@/components/facts";
import { type Feature, FeatureIcon } from "@/components/FeatureIcon";
import { Rule } from "@/components/GuideLines";
import { pageMetadata } from "@/components/metadata";
import { PADDING } from "@/components/Section";

export const metadata = pageMetadata(
  {
    title: "Docs",
    description:
      "How to set up Keni, add your accounts and feel at home in it.",
  },
  {
    search: {
      title: "Docs and help for the Keni mail app",
      description:
        "How to install Keni, add Gmail, Outlook, iCloud and other accounts, and use search, snooze, newsletters, shortcuts and local AI.",
    },
  },
);

const LOGOS = [
  gmail,
  outlook,
  icloud,
  proton,
  gmx,
  ionos,
  fastmail,
  cloudflare,
];

const SHORT: { name: string; text: ReactNode }[] = [
  {
    name: "Runs on",
    text: "Mac, Windows and Linux. iPhone and Android soon.",
  },
  {
    name: "Works with",
    text: (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-2.5">
        <span
          role="img"
          aria-label="Gmail, Outlook, iCloud, Proton, GMX, IONOS, Fastmail, Cloudflare"
          className="flex gap-2"
        >
          {LOGOS.map((logo) => (
            <Image key={logo.src} src={logo} alt="" className="size-6.5" />
          ))}
        </span>
        and more
      </span>
    ),
  },
  {
    name: "Your mail",
    text: "Saved on your computer. We don’t keep a copy.",
  },
  {
    name: "AI",
    text: "Optional. With Ollama it stays on your computer.",
  },
  { name: "Price", text: `From ${FACTS.price}, once. No subscription.` },
];

const TOPICS: {
  icon: Feature;
  title: string;
  text: string;
  href: string;
}[] = [
  {
    icon: "install",
    title: "Install Keni",
    text: "On Mac, Windows or Linux.",
    href: "/docs/install",
  },
  {
    icon: "accounts",
    title: "Add your accounts",
    text: "All of them in one window, next to each other.",
    href: "/docs/accounts",
  },
  {
    icon: "draft",
    title: "Writing and sending",
    text: "Undo send, send later and drafts.",
    href: "/docs/writing",
  },
  {
    icon: "unsubscribe",
    title: "Newsletters",
    text: "Their own mailbox, and one click to leave.",
    href: "/docs/newsletters",
  },
  {
    icon: "domain",
    title: "Your own domain",
    text: "With Cloudflare, Fastmail and others.",
    href: "/docs/domain",
  },
  {
    icon: "ai",
    title: "Local AI",
    text: "Set up Ollama and keep everything at home.",
    href: "/docs/ai",
  },
];

const LINKS = [
  ["A quick tour", "/docs/tour"],
  ["All shortcuts", "/docs/shortcuts"],
  ["Fix a problem", "/docs/help"],
];

export default function Introduction() {
  return (
    <>
      <header
        className={`${PADDING} cell grid items-center gap-x-8 gap-y-12 py-14 md:grid-cols-[1fr_auto] xl:py-16`}
      >
        <div className="max-w-xl">
          <h1 className="text-[1.875rem] leading-9 font-[450] tracking-[-0.02em] text-[#7d8494] sm:text-[2.125rem] sm:leading-10 xl:text-[2.5rem] xl:leading-12 min-[87.5rem]:text-[2.75rem] min-[87.5rem]:leading-13">
            <span className="text-black">Welcome to Keni.</span>
            <br />
            Here’s how it works.
          </h1>
          <div className="mt-7 space-y-4 text-pretty leading-relaxed text-[#4d5464] xl:text-lg xl:leading-relaxed">
            <p>
              Keni is a private mail app. It puts all your accounts in one
              window and saves your mail on your own computer.
            </p>
            <p>
              These pages show you how to set it up, get used to it, and make
              the most of it. Looking for something? Press <Keys of="/" />.
            </p>
          </div>
        </div>
        <div className="relative flex justify-center max-md:*:w-72 md:max-xl:*:w-56 xl:max-[87.5rem]:*:w-80">
          <span aria-hidden="true" className="floor -inset-10! w-auto!" />
          <Book />
        </div>
      </header>

      <Rule inside />
      <section className="lg:grid lg:grid-cols-3">
        <Title className="pt-10 max-lg:pb-6">Keni in short</Title>
        <dl className="divide-y divide-sheet-line max-lg:border-t max-lg:border-sheet-line lg:col-span-2 lg:-ml-px lg:border-l lg:border-sheet-line">
          {SHORT.map(({ name, text }) => (
            <div
              key={name}
              className={`${PADDING} grid gap-x-6 gap-y-1 py-5 sm:grid-cols-[6.5rem_1fr] lg:max-[87.5rem]:px-9 `}
            >
              <dt className="font-medium text-black sm:self-center">{name}</dt>
              <dd className="text-pretty text-[#4d5464]">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Rule inside stops={[0, 1 / 3, 1]} />
      <section>
        <Title className="py-10">Good places to start</Title>
        <Rule inside columns={3} />
        <ul className="grid sm:grid-cols-2 lg:grid-cols-3">
          {TOPICS.map(({ icon, title, text, href }, i) => (
            <Fragment key={title}>
              {i === 3 && (
                <li aria-hidden="true" className="col-span-3 max-lg:hidden">
                  <Rule inside columns={3} />
                </li>
              )}
              <li
                className={`border-sheet-line max-lg:border-b sm:max-lg:odd:border-r ${i % 3 ? "lg:-ml-px lg:border-l" : ""}`}
              >
                <Link
                  href={href}
                  className={`${PADDING} group block h-full py-8 transition-colors duration-200 hover:bg-[#f7f8fb] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand lg:pt-9 lg:pb-10`}
                >
                  <span className="*:text-[#8d95a6] *:transition-colors *:duration-200 group-hover:*:text-brand">
                    <FeatureIcon name={icon} />
                  </span>
                  <h3 className="mt-5 font-medium text-black">{title}</h3>
                  <p className="mt-1 max-w-64 text-pretty text-[#646b7a]">
                    {text}
                  </p>
                </Link>
              </li>
            </Fragment>
          ))}
        </ul>
      </section>

      <div className="max-lg:hidden">
        <Rule inside columns={3} />
      </div>
      <section>
        <Title className="py-10">Or jump right in</Title>
        <Rule inside columns={3} />
        <ul className="grid divide-sheet-line max-lg:divide-y lg:grid-cols-3 lg:divide-x">
          {LINKS.map(([name, href]) => (
            <li key={name}>
              <Link
                href={href}
                className={`${PADDING} group flex h-20 items-center justify-between font-medium text-black transition-colors duration-200 hover:bg-[#f7f8fb] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand`}
              >
                {name}
                <Arrow className="text-[#a3a9b8] transition-colors duration-200 group-hover:text-brand" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

function Title({
  className,
  children,
}: {
  className: string;
  children: ReactNode;
}) {
  return (
    <h2
      className={`${PADDING} text-xl leading-7 font-[450] tracking-[-0.015em] text-black sm:text-2xl sm:leading-8 ${className}`}
    >
      {children}
    </h2>
  );
}
