import Image from "next/image";
import Link from "next/link";
import sky from "@/assets/sky.webp";
import { FACTS } from "@/components/facts";
import { Rule, SheetLines } from "@/components/GuideLines";
import { COLUMN, PADDING } from "@/components/Section";

// Clouds of light in the brand blues. The guide lines run on through them,
// and the price and the button get the last row to themselves.
export function Closing() {
  return (
    <section
      data-bar="blue"
      className="relative isolate overflow-hidden rounded-[2rem] bg-[#0f28b8] text-white"
    >
      {/* Small and lossless on purpose: stretched it stays smooth, compressed it shows squares */}
      <Image
        src={sky}
        alt=""
        unoptimized
        className="absolute inset-0 -z-10 size-full scale-114 object-cover object-[50%_50%] sm:object-[12%_50%] lg:object-center"
      />
      <div aria-hidden="true" className="grain absolute inset-0 -z-10" />
      <SheetLines blue />
      <div
        className={`${COLUMN} ${PADDING} flex min-h-90 flex-col justify-end pt-24 pb-8 sm:min-h-105 sm:pb-9`}
      >
        <h2 className="text-[clamp(1.5rem,8.4vw,2.75rem)] leading-[1.08] font-medium tracking-[-0.035em] sm:text-6xl sm:leading-[1.05]">
          Ready for a
          <br />
          nicer inbox?
        </h2>
      </div>
      <Rule blue />
      <div
        className={`${COLUMN} ${PADDING} flex min-h-24 flex-wrap items-center justify-between gap-x-3 gap-y-3 py-6 text-[0.9375rem] sm:text-lg`}
      >
        <p className="text-balance">
          From {FACTS.price} once, for Mac, Windows and Linux
        </p>
        <div className="flex gap-2">
          <Link
            href="/download"
            className="flex h-11 items-center rounded-lg bg-white/18 px-5 text-base font-medium text-white backdrop-blur-md transition-colors duration-200 hover:bg-white/28 sm:px-6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Try it free
          </Link>
          <Link
            href="/#pricing"
            className="flex h-11 items-center rounded-lg bg-white px-5 text-base font-medium text-black transition-colors duration-200 hover:bg-[#dfe7ff] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-6"
          >
            Buy now
          </Link>
        </div>
      </div>
    </section>
  );
}
