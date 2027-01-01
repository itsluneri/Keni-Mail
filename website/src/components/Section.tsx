import type { ReactNode } from "react";

// As wide as the space between the two upright guide lines
export const COLUMN =
  "relative mx-5 max-w-[81.25rem] sm:mx-10 min-[86.25rem]:mx-auto";

// The side padding that lines text up across all sections
export const PADDING = "px-5 sm:px-12";

// Section heading: the point first, then the rest of the sentence, if there is one, on a line of
// its own in a quieter colour
export function Heading({
  as: Tag = "h2",
  lead,
  children,
}: {
  as?: "h1" | "h2";
  lead: string;
  children?: ReactNode;
}) {
  return (
    <Tag className="text-[clamp(1.5rem,7.4vw,1.75rem)] leading-[calc(40/36)] font-[450] text-[#7d8494] sm:text-4xl sm:leading-10 [.on-dark_&]:text-[#8d8f99]">
      <span className="text-black [.on-dark_&]:text-white">{lead}</span>
      {children && <br />}
      {children}
    </Tag>
  );
}

// The heading of a section that has a grid below it. The sentence on the far side lines up with
// the last of three columns.
export function Intro({
  text,
  children,
}: {
  text: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`${COLUMN} pt-24 pb-14 sm:pt-32 sm:pb-20`}>
      <div
        className={`${PADDING} flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between`}
      >
        <div>{children}</div>
        <Text className="lg:w-[calc(100%/3-4rem)]">{text}</Text>
      </div>
    </div>
  );
}

export function Text({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={`max-w-80 text-pretty text-[#646b7a] [.on-dark_&]:text-[#a3a5af] ${className}`}
    >
      {children}
    </p>
  );
}
