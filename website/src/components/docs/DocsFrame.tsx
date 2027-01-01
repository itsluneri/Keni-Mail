"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Chevron } from "@/components/Chevron";
import { DocsFoot, DocsList } from "@/components/docs/DocsList";
import type { DocsLink } from "@/components/docs/pages";
import { SearchButton } from "@/components/docs/Search";
import { FRAME, Rule, SheetLines } from "@/components/GuideLines";
import { COLUMN } from "@/components/Section";

// The frame of every page in the docs: the list of pages in the first of the four columns, the page
// itself in the other three. It stays while somebody goes from one page to the next, so the list keeps
// its place, and only the page changes.
export function DocsFrame({
  docs,
  children,
}: {
  docs: { title: string; pages: DocsLink[] }[];
  children: ReactNode;
}) {
  const href = usePathname().replace(/\/$|\.html$/, "");
  const pages = docs.flatMap(({ pages }) => pages);
  const nth = pages.findIndex((page) => page.href === href);
  const bar = useRef<HTMLDetailsElement>(null);

  // The first page is just there. After that each one comes from the side it is on in the list.
  const [turn, setTurn] = useState({ nth, way: "" });
  if (turn.nth !== nth) setTurn({ nth, way: nth > turn.nth ? "down" : "up" });
  useEffect(() => bar.current?.removeAttribute("open"), [href]);

  // The upright lines that end at the last line of this page
  const stops =
    nth === 0
      ? [0, 1 / 4, 1 / 2, 3 / 4, 1]
      : nth < pages.length - 1
        ? [0, 1 / 4, 5 / 8, 1]
        : [0, 1 / 4, 1];

  return (
    <main data-bar="light" className="relative flex flex-1 flex-col pt-12">
      <SheetLines />
      {/* Small screens: a slim bar that opens the same list */}
      <details
        ref={bar}
        className="group sticky top-12 z-20 border-b border-sheet-line bg-background lg:hidden"
      >
        <summary className="mx-5 flex h-12 cursor-pointer list-none items-center gap-2 px-5 text-sm font-medium text-black focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand sm:mx-10 sm:px-12 [&::-webkit-details-marker]:hidden">
          {/* The guide lines run on through this bar */}
          <span
            aria-hidden="true"
            className={`${FRAME} pointer-events-none inset-y-0 border-x border-sheet-line`}
          />
          <span className="text-[#646b7a]">Docs</span>
          <span className="text-[#a3a9b8]">/</span>
          {pages[nth]?.title}
          <span className="ml-auto rotate-90 text-[#646b7a] transition-[rotate] duration-200 group-open:-rotate-90">
            <Chevron />
          </span>
        </summary>
        <div
          onClick={(event) => {
            if ((event.target as Element).closest("a"))
              bar.current?.removeAttribute("open");
          }}
          className="doc-drop absolute inset-x-0 top-full max-h-[calc(100svh-6rem)] overflow-y-auto overscroll-contain border-b border-sheet-line bg-background px-5 pb-5 shadow-[0_24px_40px_-24px_rgb(20_40_120/0.3)] sm:px-10"
        >
          <div className="-mx-5 border-b border-sheet-line sm:-mx-10 sm:px-0">
            <div className="px-5 sm:px-10">
              <SearchButton />
            </div>
          </div>
          <DocsList docs={docs} href={href} />
          <div className="mt-5 border-t border-sheet-line pt-3">
            <DocsFoot />
          </div>
        </div>
      </details>

      <div
        className={`${COLUMN} w-[calc(100%-2.5rem)] flex-1 sm:w-[calc(100%-5rem)] lg:grid lg:grid-cols-4`}
      >
        <div className="max-lg:hidden">
          {/* The search on top and the links below always stay, only what is between them scrolls */}
          <div className="sticky top-12 flex h-[calc(100svh-3rem)] flex-col">
            <SearchButton />
            <Rule inside />
            <div className="doc-side min-h-0 flex-1 overflow-y-auto overscroll-contain pb-8">
              <DocsList docs={docs} href={href} follows />
            </div>
            <Rule inside />
            <div className="py-3">
              <DocsFoot />
            </div>
          </div>
        </div>
        <article className="min-w-0 lg:col-span-3 lg:-ml-px lg:border-l lg:border-sheet-line">
          <div key={href} className="doc-turn" data-way={turn.way}>
            {children}
          </div>
        </article>
      </div>
      <Rule stops={stops} />
    </main>
  );
}
