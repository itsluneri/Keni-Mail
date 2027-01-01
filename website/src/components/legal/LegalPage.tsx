import type { ReactNode } from "react";
import { SheetLines } from "@/components/GuideLines";
import { FACTS } from "@/components/facts";
import { COLUMN, Heading, PADDING } from "@/components/Section";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

// The shared frame of the terms, privacy and refund pages: plain text in one column that is
// comfortable to read. The license page has a layout of its own.
export function LegalPage({
  title,
  intro,
  topics,
}: {
  title: string;
  intro: ReactNode;
  topics: { title: string; body: ReactNode }[];
}) {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col">
        <div data-bar="light" className="relative flex-1 pt-28 pb-16 sm:pb-24">
          <SheetLines />
          <div className={`${COLUMN} ${PADDING}`}>
            <Heading as="h1" lead={title} />
            <p className="mt-2 text-sm text-[#646b7a]">
              Last updated {FACTS.updated}
            </p>
            <p className="mt-6 max-w-2xl text-pretty leading-relaxed text-[#4d5464]">
              {intro}
            </p>
          </div>
          <div className={`${COLUMN} ${PADDING}`}>
            {topics.map(({ title, body }) => (
              <section key={title} className="mt-11 max-w-2xl">
                <h2 className="text-lg font-medium text-black">{title}</h2>
                <div className="legal mt-2 text-pretty leading-relaxed text-[#4d5464]">
                  {body}
                </div>
              </section>
            ))}
          </div>
        </div>
        <SiteFooter />
      </main>
    </>
  );
}

export function Mail({ to = FACTS.email }: { to?: string }) {
  return <a href={`mailto:${to}`}>{to}</a>;
}

export function Seller() {
  return (
    <a href={`https://${FACTS.sellerSite}`} rel="noreferrer">
      {FACTS.seller}
    </a>
  );
}
