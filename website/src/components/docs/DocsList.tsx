"use client";

import Link from "next/link";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { DocsLink } from "@/components/docs/pages";
import { SUPPORT } from "@/components/docs/Support";
import { Icon, type IconName } from "@/components/Icon";

const useLook = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** The part of the page somebody reads right now: the last one whose headline has passed the top. */
function useReading(ids: string) {
  const [on, setOn] = useState("");
  useEffect(() => {
    let frame = 0;
    const look = () => {
      frame = 0;
      const parts = ids
        .split(" ")
        .map((id) => document.getElementById(id))
        .filter((one) => one !== null);
      const end =
        window.scrollY > 0 &&
        window.innerHeight + window.scrollY >=
          document.documentElement.scrollHeight - 4;
      const passed = parts.filter(
        (one) => one.getBoundingClientRect().top < 160,
      );
      setOn((end ? parts.at(-1) : passed.at(-1))?.id ?? "");
    };
    const soon = () => {
      frame ||= requestAnimationFrame(look);
    };
    soon();
    window.addEventListener("scroll", soon, { passive: true });
    window.addEventListener("resize", soon);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", soon);
      window.removeEventListener("resize", soon);
    };
  }, [ids]);
  return on;
}

const SIDE = "px-5 sm:px-12 lg:max-xl:px-7";

// All pages, and below the one somebody is on what stands in it. The blue line glides from one page to
// the next, and a thin one from part to part.
export function DocsList({
  docs,
  href,
  follows,
}: {
  docs: { title: string; pages: DocsLink[] }[];
  href: string;
  // It keeps the page somebody is on in view
  follows?: boolean;
}) {
  const here = docs
    .flatMap(({ pages }) => pages)
    .find((page) => page.href === href);
  const reading = useReading(
    here?.sections.map(({ id }) => id).join(" ") ?? "",
  );
  const nav = useRef<HTMLElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  const first = useRef(true);

  useLook(() => {
    const place = (glides: boolean) => {
      const on = nav.current!.querySelector<HTMLElement>(
        '[aria-current="page"]',
      );
      const it = line.current!;
      it.style.opacity = on ? "1" : "0";
      if (!on?.offsetHeight) return;
      // What is folding above it still takes its room, but not for long. It folds in the same time in
      // which the line moves, so the line goes right to where the page ends up.
      let folds = 0;
      for (const list of nav.current!.querySelectorAll<HTMLElement>(
        ".doc-parts:not([data-open])",
      ))
        if (on.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_PRECEDING)
          folds += list.offsetHeight;
      const top = on.offsetTop - folds;
      it.style.transitionDuration = glides ? "" : "0s";
      it.style.translate = `0 ${top + 6}px`;
      if (!follows) return;
      const room = nav.current!.parentElement!;
      const [from, to] = [top - 60, top + 220];
      if (from < room.scrollTop || to > room.scrollTop + room.clientHeight)
        room.scrollTo({
          top: from < room.scrollTop ? from : to - room.clientHeight,
          behavior: glides ? "smooth" : "instant",
        });
    };
    place(!first.current);
    first.current = false;
    const again = () => place(false);
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
  }, [href, follows]);

  return (
    <nav ref={nav} aria-label="Docs" className="relative text-[0.9375rem]">
      <span
        ref={line}
        aria-hidden="true"
        className="doc-line absolute top-0 left-0 z-10 h-6 w-0.5 rounded-full bg-brand opacity-0"
      />
      {docs.map(({ title, pages }) => (
        <div key={title} className="pt-6">
          <h2 className={`text-sm font-medium text-black ${SIDE}`}>{title}</h2>
          <ul className="mt-2">
            {pages.map((page) => (
              <li key={page.href}>
                <Link
                  href={page.href}
                  aria-current={page.href === href ? "page" : undefined}
                  className={`flex h-9 items-center text-[#4d5464] transition-colors duration-200 hover:text-black focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand aria-[current]:text-brand ${SIDE}`}
                >
                  {page.title}
                </Link>
                {page.sections.length > 1 && (
                  <Parts
                    page={page}
                    open={page.href === href}
                    reading={page.href === href ? reading : ""}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

// What stands in one page. It opens and folds with the page.
function Parts({
  page: { href, sections },
  open,
  reading,
}: {
  page: DocsLink;
  open: boolean;
  reading: string;
}) {
  const list = useRef<HTMLUListElement>(null);
  const line = useRef<HTMLSpanElement>(null);
  useLook(() => {
    const on = list.current!.querySelector<HTMLElement>("[aria-current]");
    const it = line.current!;
    // It comes in where it is needed, and only glides once it is there
    if (on && it.style.opacity !== "1") it.style.transitionDuration = "0s, 0s";
    else it.style.transitionDuration = "";
    if (on) {
      it.style.translate = `0 ${on.offsetTop}px`;
      it.style.height = `${on.offsetHeight}px`;
    }
    it.style.opacity = on ? "1" : "0";
  }, [reading, open]);
  return (
    <div className="doc-parts" data-open={open || undefined} inert={!open}>
      <div className="min-h-0 overflow-hidden">
        <div className={`pb-2 ${SIDE}`}>
          <ul
            ref={list}
            className="relative before:absolute before:inset-y-0 before:left-0 before:w-px before:bg-sheet-line"
          >
            <span
              ref={line}
              aria-hidden="true"
              className="doc-line absolute top-0 left-0 w-px bg-brand opacity-0"
            />
            {sections.map(({ id, title }) => (
              <li key={id}>
                <a
                  href={`${href}#${id}`}
                  aria-current={id === reading ? "true" : undefined}
                  tabIndex={open ? undefined : -1}
                  className="block py-1 pl-3.5 text-sm leading-5 text-[#7d8494] transition-colors duration-200 hover:text-black focus-visible:outline-2 focus-visible:outline-brand aria-[current]:text-black"
                >
                  {title}
                </a>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

// Always there at the end of the list, however far it is scrolled
export function DocsFoot() {
  const look = `group flex h-9 w-full cursor-pointer items-center gap-2.5 text-[0.9375rem] text-[#4d5464] transition-colors duration-200 hover:text-black focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand ${SIDE}`;
  const inside = (icon: IconName, name: ReactNode) => (
    <>
      <Icon
        name={icon}
        className="size-4.5 text-[#8d95a6] transition-colors duration-200 group-hover:text-brand"
      />
      {name}
    </>
  );
  return (
    <ul>
      <li>
        <Link href="/download" className={look}>
          {inside("download", "Download")}
        </Link>
      </li>
      <li>
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(SUPPORT))}
          className={look}
        >
          {inside("support", "Support")}
        </button>
      </li>
      <li>
        <a href="/llms-full.txt" className={look}>
          {inside("text", "llms-full.txt")}
        </a>
      </li>
    </ul>
  );
}
