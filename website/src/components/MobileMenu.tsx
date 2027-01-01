"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { DOT } from "@/components/GuideLines";
import { MenuRows } from "@/components/MenuCard";
import { MENU, type MenuSection } from "@/components/site-menu";

// The bar has no room for it on phones
const BUY: MenuSection = { label: "Buy now", href: "/#pricing" };

const ROW =
  "flex h-14 w-full items-center justify-between px-5 text-base font-medium sm:px-6 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand";

// Dots at both ends of a row's top edge, where it meets the vertical guide lines.
function RowDots() {
  return (
    <>
      <span className={`${DOT} -top-1 -left-1`} />
      <span className={`${DOT} -top-1 -right-1`} />
    </>
  );
}

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const close = () => menu.current?.hidePopover();

  // Two lines that fold into an arrow pointing up, back to where the menu came from
  const stroke =
    "absolute h-0.5 rounded-full bg-current transition-[width,translate,rotate] duration-300 ease-glide motion-reduce:transition-none";

  return (
    <div className="ml-auto md:hidden">
      <button
        type="button"
        popoverTarget="site-menu"
        aria-label="Menu"
        className="relative -mr-3 grid size-11 place-items-center rounded-md text-(--bar) transition-colors duration-200 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-(--bar-accent)"
      >
        <span
          className={`${stroke} ${open ? "w-3 -translate-x-[3.5px] -rotate-42" : "w-5 -translate-y-1"}`}
        />
        <span
          className={`${stroke} ${open ? "w-3 translate-x-[3.5px] rotate-42" : "w-5 translate-y-1"}`}
        />
      </button>

      {/* Fills the space between the vertical guide lines and hangs from the top one */}
      <div
        ref={menu}
        id="site-menu"
        popover="auto"
        onToggle={(event) => setOpen(event.newState === "open")}
        className={`fixed inset-x-5 top-[calc(3rem+1px)] bottom-auto mx-auto my-0 w-auto max-w-[81.25rem] overflow-visible sm:inset-x-10 border-x border-b border-brand/20 bg-background p-0 text-foreground shadow-[0_24px_40px_-20px_rgb(19_50_211/0.35)] opacity-0 transition-[opacity,translate,display,overlay] transition-discrete duration-150 ease-out -translate-y-1.5 open:translate-y-0 open:opacity-100 open:duration-200 md:hidden starting:open:-translate-y-1.5 starting:open:opacity-0`}
      >
        {/* Scrolls inside when a small screen cannot fit it. The extra width keeps the dots whole */}
        <nav
          aria-label="Main"
          className="-mx-2 max-h-[calc(100dvh-4.5rem)] overflow-y-auto overscroll-contain px-2 pt-1 -mt-1"
        >
          <ul>
            {[...MENU, BUY].map((section, i) => {
              const { label, href, items } = section;
              return (
                <li
                  key={label}
                  className={`relative ${i > 0 ? "border-t border-brand/15" : ""}`}
                >
                  <RowDots />
                  {items ? (
                    <details
                      name="site-menu-section"
                      className="fold-out group"
                    >
                      <summary
                        className={`${ROW} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}
                      >
                        {label}
                        <span
                          aria-hidden="true"
                          className="relative size-3.5 text-brand transition-[rotate] duration-200 group-open:rotate-45"
                        >
                          <span className="absolute top-1.5 h-0.5 w-full rounded-full bg-current" />
                          <span className="absolute top-1.5 h-0.5 w-full rotate-90 rounded-full bg-current" />
                        </span>
                      </summary>
                      <MenuRows section={section} onNavigate={close} />
                    </details>
                  ) : (
                    <Link href={href} onClick={close} className={ROW}>
                      {label}
                    </Link>
                  )}
                </li>
              );
            })}
          </ul>
        </nav>

        {/* The bottom line runs on to both edges of the screen, like the hero's own lines */}
        <span className="absolute right-full -bottom-px h-px w-5 bg-brand/25 sm:w-10" />
        <span className="absolute -bottom-px left-full h-px w-5 bg-brand/25 sm:w-10" />
        <span className={`${DOT} -bottom-1 -left-1`} />
        <span className={`${DOT} -right-1 -bottom-1`} />
      </div>
    </div>
  );
}
