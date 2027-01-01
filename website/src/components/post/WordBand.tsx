import Image from "next/image";
import { Fragment } from "react";
import sky from "@/assets/sky.webp";

const WORDS = [
  "slow",
  "ugly",
  "annoying",
  "AI slop",
  "too expensive",
  "not safe",
  "too much",
];

// What was wrong with all the other mail apps, in two big rows on the painting. The text below says
// the same, so nobody has to hear it twice.
export function WordBand() {
  return (
    <div
      aria-hidden="true"
      data-bar="blue"
      className="word-band relative isolate overflow-hidden bg-[#0f28b8] text-white select-none"
    >
      {/* Small and lossless on purpose: stretched it stays smooth. The lower part is dark enough for
          white words. */}
      <Image
        src={sky}
        alt=""
        unoptimized
        loading="eager"
        fetchPriority="high"
        className="absolute inset-0 -z-10 size-full object-cover object-bottom"
      />
      <div className="grain absolute inset-0 -z-10" />
      <Row words={WORDS} />
      <Row words={[...WORDS.slice(5), ...WORDS.slice(0, 5)]} pale />
    </div>
  );
}

// Long enough for the widest screens
function Row({ words, pale }: { words: string[]; pale?: boolean }) {
  return (
    <p
      className={`word-row leading-[1.014] font-medium tracking-[-0.06em] ${pale ? "text-white/50" : ""}`}
    >
      {[...words, ...words].map((word, i) => (
        <Fragment key={i}>
          {word}
          {/* Drawn, because the one in the font sits too high. Middle means the middle of the small
              letters, and the wider side makes up for the tight letters. */}
          <span className="mr-[0.3em] ml-[0.36em] inline-block size-[0.12em] rounded-full bg-current align-middle" />
        </Fragment>
      ))}
    </p>
  );
}
