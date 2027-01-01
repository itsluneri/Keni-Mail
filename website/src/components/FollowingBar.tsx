"use client";

import { type ReactNode, useEffect, useState } from "react";
import {
  DASHED_DOWN,
  FRAME,
  HERO_TOP_LINE,
  Rule,
} from "@/components/GuideLines";

// "top" is the untouched start of the page, where the bar is see-through.
type Color = "top" | "light" | "dark" | "blue";

const MIDDLE = 24;
const DASHED = {
  backgroundImage: `${DASHED_DOWN.backgroundImage}, ${DASHED_DOWN.backgroundImage}`,
  backgroundPosition: "left, right",
  backgroundRepeat: "repeat-y",
  backgroundSize: "1px 100%",
};

// Follows the page and takes on the colour of whatever is behind it. Each part of the page says
// with data-bar which colour that is. A line closes it at the bottom, from one guide line to the
// other, and on dark parts across the page with the two squares.
export function FollowingBar({
  overHero,
  dark,
  children,
}: {
  overHero?: boolean;
  dark?: boolean;
  children: ReactNode;
}) {
  const [color, setColor] = useState<Color>(
    overHero ? "top" : dark ? "dark" : "light",
  );

  useEffect(() => {
    const parts = [...document.querySelectorAll<HTMLElement>("[data-bar]")];
    // Where two parts overlap, the earlier one lies on top
    const partAt = (y: number) =>
      parts.find((part) => {
        const { top, bottom } = part.getBoundingClientRect();
        return top <= y && bottom > y;
      })?.dataset.bar as Color | undefined;
    const page = document.documentElement.classList;
    let frame = 0;
    const update = () => {
      frame = 0;
      setColor(overHero && scrollY < 4 ? "top" : (partAt(MIDDLE) ?? "light"));
      // The scrollbar goes with most of the window, see globals.css
      page.toggle("dark-scrollbar", partAt(innerHeight / 2) === "dark");
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(update);
    };
    schedule();
    addEventListener("scroll", schedule, { passive: true });
    addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(frame);
      page.remove("dark-scrollbar");
      removeEventListener("scroll", schedule);
      removeEventListener("resize", schedule);
    };
  }, [overHero]);

  // One pixel taller than the bar, for its line. All of it, or the edge of the bar has a step where
  // the line ends.
  const layer = (name: Color) =>
    `absolute inset-x-0 top-0 -bottom-px transition-opacity duration-200 ${color === name ? "" : "opacity-0"}`;

  return (
    <header
      data-color={color}
      className="site-bar sticky top-0 z-50 -mb-12 h-12"
    >
      {/* Isolated, so the underlines of the links stay on top of the line */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 isolate"
      >
        <div className={layer("top")}>
          <div
            className="absolute inset-x-0 bottom-0 h-px"
            style={{ backgroundImage: HERO_TOP_LINE }}
          />
          <div className={`${FRAME} top-0 bottom-px`}>
            <span className="bar-dot -left-[3px]" />
            <span className="bar-dot -right-[3px]" />
          </div>
        </div>
        <div className={`${layer("light")} bg-background`}>
          <div
            className={`${FRAME} inset-y-0 border-x border-b border-sheet-line`}
          />
        </div>
        <div className={`${layer("dark")} bg-dark`}>
          <div className={`${FRAME} inset-y-0`} style={DASHED} />
          {/* Dashes never end neatly at a corner, so this is one of the lines of the dark sections */}
          <div className="absolute inset-x-0 bottom-0">
            <Rule dark />
          </div>
        </div>
        <div className={`${layer("blue")} bg-[#0f28b8]/85 backdrop-blur-lg`}>
          <div
            className={`${FRAME} inset-y-0 border-x border-b border-white/30`}
          />
        </div>
      </div>
      <div className={`${FRAME} inset-y-0 flex items-center px-5 sm:px-6`}>
        {children}
      </div>
    </header>
  );
}
