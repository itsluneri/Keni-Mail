import Link from "next/link";
import type { ReactNode } from "react";
import { Rule, SheetLines } from "@/components/GuideLines";
import { FACTS } from "@/components/facts";
import { Mail } from "@/components/legal/LegalPage";
import { pageMetadata } from "@/components/metadata";
import { COLUMN, Heading, PADDING } from "@/components/Section";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata = pageMetadata({
  title: "License",
  description:
    "One license is for one person, two computers and a phone. Here’s what you can do with it.",
});

// Both lists need the same number of entries, because they share their lines on wide screens
const CAN = [
  "Use it for private mail and for work",
  "Install it on the computers you paid for",
  "Add all your mail accounts",
  "Move it to a new computer",
  "Keep it for good, without a subscription",
];
const CANNOT = [
  "Share or publish your license key",
  "Sell or rent out your key",
  "Use one license for several people",
  "Use your key on more computers than you paid for",
  "Use the Keni name or logo for your own app",
];

// The other legal pages are plain text. This one is for reading at a glance, so it has the guide
// lines of the front page: first what is allowed, then the details, two next to each other.
export default function License() {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col">
        <div data-bar="light" className="relative flex-1">
          <SheetLines />
          <div className={`${COLUMN} ${PADDING} pt-28 pb-14 sm:pt-40 sm:pb-20`}>
            <Heading as="h1" lead="License" />
            <p className="mt-5 max-w-150 text-lg text-balance text-[#3d4352] sm:text-xl sm:leading-[1.5]">
              You pay for Keni once and can use it for as long as you like.
            </p>
          </div>
          <Row>
            <Half>
              <List title="You can" items={CAN} allowed />
            </Half>
            <Half second>
              <List title="You can’t" items={CANNOT} />
            </Half>
          </Row>
          <Row>
            <Half>
              <Topic title="Who it covers">
                One license is for one person. It comes with two computers and
                one phone, and more computers if you added them. If others in
                your family or company want to use the app too, each of them
                needs their own key.
              </Topic>
            </Half>
            <Half second>
              <Topic title="Your key">
                After you buy, you get an email with your receipt and your
                license key, which unlocks the app. You find both again on{" "}
                <a href="/api/portal">the page with your orders</a>. The key is
                only for you. If it gets passed around, we can switch it off.
              </Topic>
            </Half>
          </Row>
          <Row>
            <Half>
              <Topic title="Try it first">
                Without a key, everything works for {FACTS.trialDays} days on
                each computer. You don’t need a card for that, and nothing is
                charged when they’re over.{" "}
                <Link href="/download">Download it</Link>.
              </Topic>
            </Half>
            <Half second>
              <Topic title="Your mail">
                The license only covers the app. Your mail belongs to you. It’s
                saved on your computer, and we don’t have a copy of it.
              </Topic>
            </Half>
          </Row>
          <Row>
            <Half>
              <Topic title="If you change your mind">
                You get your money back within {FACTS.refundDays} days if you
                haven’t used your key yet. The{" "}
                <Link href="/refund">refund policy</Link> explains the rest.
              </Topic>
            </Half>
            <Half second>
              <Topic title="The fine print">
                This page is the short version. What counts legally are the{" "}
                <Link href="/terms">terms of service</Link>. If you’re not sure
                whether something is allowed, just ask us at <Mail />.
              </Topic>
            </Half>
          </Row>
          <Rule columns={2} />
          <div className={COLUMN}>
            <p className={`${PADDING} py-6 text-sm text-[#646b7a]`}>
              Last updated {FACTS.updated}
            </p>
          </div>
        </div>
        <SiteFooter />
      </main>
    </>
  );
}

function Row({ children }: { children: ReactNode }) {
  return (
    <>
      <Rule columns={2} />
      <div className={`${COLUMN} grid lg:grid-cols-2`}>{children}</div>
    </>
  );
}

// The second half brings the line in the middle, or the one above it where they are stacked
function Half({ second, children }: { second?: boolean; children: ReactNode }) {
  return (
    <div className={`relative ${second ? "lg:-ml-px" : ""}`}>
      {second && (
        <>
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-px bg-sheet-line max-lg:hidden"
          />
          <div className="-mx-5 sm:-mx-10 lg:hidden">
            <Rule />
          </div>
        </>
      )}
      {children}
    </div>
  );
}

function Topic({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${PADDING} py-9 lg:py-12`}>
      <h2 className="text-xl font-medium text-black">{title}</h2>
      <p className="legal mt-2.5 max-w-140 text-[1.0625rem] leading-7 text-pretty text-[#3d4352]">
        {children}
      </p>
    </section>
  );
}

function List({
  title,
  items,
  allowed,
}: {
  title: string;
  items: string[];
  allowed?: boolean;
}) {
  return (
    <section>
      <h2 className={`${PADDING} py-6 text-xl font-medium text-black`}>
        {title}
      </h2>
      <ul className="text-[1.0625rem] text-[#1f2430]">
        {items.map((item) => (
          <li key={item}>
            {/* On wide screens the first list draws the lines across both */}
            <div className={allowed ? "lg:w-[200%]" : "lg:invisible"}>
              <Rule columns={allowed ? 2 : 1} inside />
            </div>
            <div className={`${PADDING} flex min-h-16 items-center gap-4 py-3`}>
              <span
                aria-hidden="true"
                className={`grid size-6 shrink-0 place-items-center rounded-md ${allowed ? "bg-tint text-brand" : "bg-[#f1f3f8] text-[#7d8494]"}`}
              >
                <svg
                  viewBox="0 0 14 14"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-3.5 fill-none stroke-current stroke-[1.5]"
                >
                  <path
                    d={
                      allowed
                        ? "M3 7.5 5.75 10.25 11 4.25"
                        : "m4 4 6 6M10 4l-6 6"
                    }
                  />
                </svg>
              </span>
              <span className="text-balance">{item}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
