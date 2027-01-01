import Link from "next/link";
import { DASHED_ACROSS, DASHED_DOWN, DOT } from "@/components/GuideLines";
import { MenuIcon } from "@/components/MenuIcon";
import type { MenuItem, MenuSection } from "@/components/site-menu";

type Props = { section: MenuSection; onNavigate: () => void };

// Height in rem: 4 per row
export const cardHeight = (section: MenuSection) =>
  (section.items?.length ?? 0) * 4;

// The menu on the desktop: a small piece of the dark grid from the rest of the page
export function MenuCardContent({ section, onNavigate }: Props) {
  const items = section.items ?? [];
  return (
    <ul>
      {items.map((item, i) => (
        <li key={item.href} className="relative">
          <Link
            href={item.href}
            onClick={onNavigate}
            className="group/item flex h-16 items-center transition-colors duration-150 hover:bg-white/6 focus-visible:rounded-xl focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[#86a8ff]"
          >
            <span className="grid w-16 shrink-0 place-items-center">
              <MenuIcon
                name={item.icon}
                className="text-[#a3a5af] group-hover/item:text-[#86a8ff] group-focus-visible/item:text-[#86a8ff]"
              />
            </span>
            <Words item={item} className="pl-5 text-white" />
          </Link>
          <Lines first={i === 0} last={i === items.length - 1} />
        </li>
      ))}
    </ul>
  );
}

// The dashed lines around an entry: above it, and between its icon and its words. They start with
// a whole dash on both sides of the square markers and run out at the edge of the card.
function Lines({ first, last }: { first: boolean; last: boolean }) {
  const upright = first
    ? "top-0 bottom-[9px] rotate-180"
    : last
      ? "top-[9px] bottom-0"
      : "inset-y-[9px]";
  return (
    <span aria-hidden="true" className="pointer-events-none">
      <span
        className={`absolute left-16 w-px ${upright}`}
        style={DASHED_DOWN}
      />
      {!first && (
        <>
          <span
            className="absolute top-0 left-0 h-px w-[calc(4rem-9px)] rotate-180"
            style={DASHED_ACROSS}
          />
          <span
            className="absolute top-0 right-0 left-[calc(4rem+10px)] h-px"
            style={DASHED_ACROSS}
          />
          <span className="absolute -top-[3px] left-[calc(4rem-3px)] size-[7px] rounded-[1.5px] bg-[#6d707c]" />
        </>
      )}
    </span>
  );
}

// The same entries on phones, where the menu is white and has solid lines with round markers
export function MenuRows({ section, onNavigate }: Props) {
  return (
    <ul className="relative border-t border-brand/15">
      {section.items?.map((item, i) => (
        <li
          key={item.href}
          className={`relative ${i > 0 ? "border-t border-brand/15" : ""}`}
        >
          <Link
            href={item.href}
            onClick={onNavigate}
            className="group/item flex h-16 items-center transition-colors duration-150 active:bg-[#f3f5f9] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand"
          >
            <span className="grid w-14 shrink-0 place-items-center">
              <MenuIcon
                name={item.icon}
                className="text-[#8d95a6] group-active/item:text-brand"
              />
            </span>
            <Words item={item} className="pl-4 text-black" />
          </Link>
          {i > 0 && (
            <span
              aria-hidden="true"
              className={`${DOT} -top-1 left-[calc(3.5rem-3px)] z-10`}
            />
          )}
        </li>
      ))}
      <li
        aria-hidden="true"
        className="absolute inset-y-0 left-14 w-px bg-brand/15"
      />
    </ul>
  );
}

function Words({
  item: { label, text },
  className,
}: {
  item: MenuItem;
  className: string;
}) {
  return (
    <span className={`min-w-0 ${className}`}>
      <span className="block text-[0.9375rem] leading-5 font-medium md:text-sm md:leading-5">
        {label}
      </span>
      <span className="block text-sm leading-5 text-[#646b7a] md:text-[0.8125rem] md:leading-4.5 md:text-[#a3a5af]">
        {text}
      </span>
    </span>
  );
}
