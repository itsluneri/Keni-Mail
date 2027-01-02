import Image, { type StaticImageData } from "next/image";
import type { ReactNode } from "react";
import type { InSearch } from "@/components/metadata";

// What the pages of the docs are made of. The search reads the same pieces (see text.ts), so
// everything somebody can read here can also be found.

export type Section = {
  id: string;
  title: string;
  body: ReactNode;
  // A picture of the app below it, as wide as the page
  shot?: { src: StaticImageData; alt: string };
};
export type Doc = {
  slug: string;
  title: string;
  // One sentence below the headline
  lead: string;
  search: InSearch;
  sections: Section[];
};

// Things to do, one after the other
export function Steps({ children }: { children: ReactNode[] }) {
  return (
    <ol className="doc-steps">
      {children.map((step, i) => (
        <li key={i}>
          <span
            aria-hidden="true"
            className="grid size-6 place-items-center rounded-md bg-tint text-[0.8125rem] font-medium text-brand"
          >
            {i + 1}
          </span>
          <div>{step}</div>
        </li>
      ))}
    </ol>
  );
}

// Something one should know before going on
export function Note({ children }: { children: ReactNode }) {
  return (
    <div className="doc-note flex gap-3 rounded-xl bg-[#f4f7fe] px-4 py-3.5 text-[0.9375rem] leading-6 text-[#3d4352]">
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="mt-1 size-4 shrink-0 fill-none stroke-brand stroke-[1.5]"
        strokeLinecap="round"
      >
        <circle cx="8" cy="8" r="6.75" />
        <path d="M8 7.25v3.5M8 5v.01" />
      </svg>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

// Two columns: what it is, and what it does
export function Rows({
  of,
  wide,
}: {
  of: [name: ReactNode, text: ReactNode][];
  // The first column needs more room
  wide?: boolean;
}) {
  return (
    <dl className="divide-y divide-sheet-line border-y border-sheet-line">
      {of.map(([name, text], i) => (
        <div
          key={i}
          className={`grid items-baseline gap-x-6 gap-y-1 py-3 ${wide ? "sm:grid-cols-[13rem_1fr]" : "sm:grid-cols-[9.5rem_1fr]"}`}
        >
          <dt className="font-medium text-black">{name}</dt>
          <dd className="text-pretty">{text}</dd>
        </div>
      ))}
    </dl>
  );
}

// A picture of the app, on the same quiet ground everywhere
export function Shot({ src, alt }: { src: StaticImageData; alt: string }) {
  return (
    <figure className="bg-[#f4f6fb] p-4 sm:p-8 xl:p-12">
      <Image
        src={src}
        alt={alt}
        className="h-auto w-full rounded-lg shadow-[0_0_0_1px_rgb(20_30_80/0.1)] sm:rounded-xl"
      />
    </figure>
  );
}
