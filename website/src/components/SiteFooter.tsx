import Image from "next/image";
import Link from "next/link";
import { Fragment } from "react";
import mark from "@/assets/mark.webp";
import { DOT, Rule, SheetLines } from "@/components/GuideLines";
import { COLUMN, PADDING } from "@/components/Section";
import { FACTS } from "@/components/facts";
import { RESOURCES } from "@/components/site-menu";

const LINKS = [
  {
    title: "Resources",
    items: [
      ...RESOURCES.map(({ label, href }) => [label, href]),
      ["GitHub", FACTS.github],
    ],
  },
  {
    title: "Legal",
    items: [
      ["License", "/license"],
      ["Terms of service", "/terms"],
      ["Privacy policy", "/privacy"],
      ["Refund policy", "/refund"],
    ],
  },
];

export function SiteFooter() {
  return (
    <footer
      data-bar="light"
      className="relative bg-background pt-10 pb-8 text-sm text-[#646b7a] sm:pt-14 sm:pb-10"
    >
      <SheetLines />
      <Rule stops={[0, 0.5, 0.75, 1]} />
      <div
        className={`${COLUMN} grid grid-cols-2 sm:max-lg:pb-8 lg:grid-cols-[2fr_1fr_1fr]`}
      >
        <div
          className={`${PADDING} flex justify-between gap-8 pt-8 max-sm:pb-8 max-lg:col-span-full max-lg:items-end lg:flex-col lg:py-9`}
        >
          <div>
            <p className="flex items-center gap-2 text-base font-medium text-black">
              <Image src={mark} alt="" sizes="20px" className="size-5" />
              Keni
            </p>
            <p className="mt-2.5 max-w-50 text-pretty">
              The private mail app for Mac, Windows and Linux.
            </p>
          </div>
          <span className="shrink-0 max-sm:hidden">© 2027 Keni</span>
        </div>
        {/* Phones: both groups next to each other below the logo */}
        {LINKS.map(({ title, items }, i) => (
          <Fragment key={title}>
            {i === 0 && (
              <div
                aria-hidden="true"
                className="relative col-span-full -mx-5 sm:hidden"
              >
                <Rule />
                <span
                  className={`${DOT} -top-[3px] left-[calc(50%-4px)] z-10`}
                />
              </div>
            )}
            <nav
              aria-label={title}
              className={`${PADDING} relative py-8 sm:pb-0 lg:py-9 `}
            >
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 -left-px w-px bg-sheet-line sm:max-lg:hidden ${i === 1 ? "" : "max-sm:hidden"}`}
              />
              <h2 className="font-medium text-black">{title}</h2>
              <ul className={`mt-2.5 max-sm:grid max-sm:gap-y-3 sm:space-y-2`}>
                {items.map(([label, href]) => (
                  <li key={href}>
                    <Link
                      href={href}
                      className="relative rounded-sm transition-colors duration-200 after:absolute after:-inset-1 hover:text-black focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
                    >
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          </Fragment>
        ))}
      </div>
      <Rule stops={[0, 0.5, 0.75, 1]} />
      <p className={`${COLUMN} ${PADDING} pt-6 sm:hidden`}>© 2027 Keni</p>
    </footer>
  );
}
