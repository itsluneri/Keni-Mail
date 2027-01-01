"use client";

import { useRouter } from "next/navigation";
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Found } from "@/app/docs/search.json/route";
import { Keys } from "@/components/docs/Keys";
import { SUPPORT } from "@/components/docs/Support";
import { Icon } from "@/components/Icon";

const useLook = typeof window === "undefined" ? useEffect : useLayoutEffect;
const OPEN = "docs-search";
const MOST = 12;

// The first row of the list, as wide as the space between the lines. It opens the real field.
export function SearchButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new Event(OPEN))}
      className="doc-field group flex h-14 w-full cursor-pointer items-center gap-2.5 px-5 text-[0.9375rem] sm:px-12 lg:max-xl:px-7 text-[#646b7a] transition-colors duration-200 hover:bg-[#f7f8fb] hover:text-black focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand"
    >
      <Icon
        name="search"
        className="size-4.5 text-[#8d95a6] transition-colors duration-200 group-hover:text-brand"
      />
      Search
      <span className="ml-auto text-sm max-lg:hidden">
        <Keys of="/" />
      </span>
    </button>
  );
}

const safe = (word: string) => word.replace(/[^\p{L}\p{N}]/gu, "\\$&");

/** The sooner and the closer to the start of a word, the better. Nothing if a word is missing. */
function score({ title, page, text }: Found, words: string[]) {
  let sum = 0;
  for (const word of words) {
    const fits = new RegExp(`[^\\p{L}\\p{N}]${safe(word)}`, "u");
    const at = (where: string, points: number) => {
      const i = ` ${where.toLowerCase()}`.search(fits);
      return i < 0 ? 0 : points - Math.min(points / 3, i / 200);
    };
    const best = Math.max(at(title, 12), at(page, 6), at(text, 3));
    if (!best) return 0;
    sum += best;
  }
  return sum;
}

/** The words around the first one that fits. */
function around(text: string, words: string[]) {
  const low = ` ${text.toLowerCase()}`;
  const first =
    words.map((word) => low.indexOf(` ${word}`)).find((i) => i >= 0) ?? 0;
  const from = first < 50 ? 0 : text.indexOf(" ", first - 40) + 1;
  return `${from ? "…" : ""}${text.slice(from, from + 150)}`;
}

/** Marks what somebody has typed. */
function marked(text: string, words: string[]): ReactNode {
  if (!words.length) return text;
  const fits = new RegExp(
    `(?<![\\p{L}\\p{N}])(${words.map(safe).join("|")})`,
    "giu",
  );
  return text.split(fits).map((part, i) =>
    i % 2 ? (
      <mark key={i} className="bg-transparent font-medium text-brand">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

// The search of the docs. "/" and Ctrl K open it from everywhere in them. Its card grows and shrinks
// with what it finds, and the gray behind a line glides to the next one.
export function Search() {
  const dialog = useRef<HTMLDialogElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const room = useRef<HTMLDivElement>(null);
  const inside = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const glow = useRef<HTMLLIElement>(null);
  const router = useRouter();
  const [all, setAll] = useState<Found[]>();
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);

  useEffect(() => {
    let asked = false;
    const load = () => {
      if (asked) return;
      asked = true;
      fetch("/docs/search.json")
        .then((answer) => answer.json())
        .then(setAll, () => (asked = false));
    };
    // It is there before somebody opens the search, so nothing in it has to move any more
    const early = window.setTimeout(load, 1200);
    const open = () => {
      if (dialog.current?.open) return;
      load();
      dialog.current?.showModal();
      field.current?.select();
    };
    const key = (event: globalThis.KeyboardEvent) => {
      const typing = (event.target as Element).closest?.(
        "input, textarea, [contenteditable]",
      );
      const wants =
        (event.key === "/" && !typing) ||
        (event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey));
      if (!wants || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      open();
    };
    window.addEventListener(OPEN, open);
    window.addEventListener("keydown", key);
    return () => {
      window.clearTimeout(early);
      window.removeEventListener(OPEN, open);
      window.removeEventListener("keydown", key);
    };
  }, []);

  const words = useMemo(
    () => text.toLowerCase().split(/\s+/).filter(Boolean),
    [text],
  );
  const found = useMemo(() => {
    if (!all) return [];
    // Before somebody types, the pages themselves
    if (!words.length) return all.filter(({ href }) => !href.includes("#"));
    return all
      .map((one) => ({ one, points: score(one, words) }))
      .filter(({ points }) => points > 0)
      .sort((a, b) => b.points - a.points)
      .slice(0, MOST)
      .map(({ one }) => one);
  }, [all, words]);

  const shine = () => {
    const on = list.current?.querySelector<HTMLElement>("[data-on]");
    if (!on?.offsetHeight || !glow.current) return;
    glow.current.style.translate = `0 ${on.offsetTop}px`;
    glow.current.style.height = `${on.offsetHeight}px`;
  };
  useLook(shine);
  useEffect(() => {
    const watch = new ResizeObserver(([entry]) => {
      const { clientHeight } = entry.target;
      const it = room.current!;
      // Closed it has no height. When it opens, everything is in its place at once, and only after that
      // it grows and shrinks.
      if (!clientHeight) return void delete it.dataset.there;
      it.style.height = `${clientHeight}px`;
      shine();
      requestAnimationFrame(() => (it.dataset.there = ""));
    });
    watch.observe(inside.current!);
    return () => watch.disconnect();
  }, []);
  const go = (href: string) => {
    dialog.current?.close();
    router.push(href);
  };
  const move = (event: KeyboardEvent) => {
    if (event.key === "Enter" && found[at]) {
      if (event.target !== field.current) return;
      event.preventDefault();
      return go(found[at].href);
    }
    const by = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!by || !found.length) return;
    event.preventDefault();
    const next = (at + by + found.length) % found.length;
    setAt(next);
    list.current
      ?.querySelectorAll("[data-row]")
      [next]?.scrollIntoView({ block: "nearest" });
  };

  return (
    <dialog
      ref={dialog}
      aria-label="Search the docs"
      onKeyDown={move}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="pop mx-auto mt-[13vh] mb-auto w-[min(36rem,calc(100vw-2rem))] max-w-none"
    >
      <div className="pop-sheet">
        <label className="flex h-15 items-center gap-3 px-5">
          <Icon name="search" className="size-5 text-[#8d95a6]" />
          <input
            ref={field}
            type="text"
            value={text}
            placeholder="What are you looking for?"
            aria-label="Search the docs"
            autoComplete="off"
            spellCheck={false}
            onChange={(event) => {
              setText(event.target.value);
              setAt(0);
              room.current?.scrollTo(0, 0);
            }}
            className="h-full min-w-0 flex-1 bg-transparent text-[1.0625rem] outline-none placeholder:text-[#9aa1b0]"
          />
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            aria-label="Close"
            className="cursor-pointer rounded-md text-sm focus-visible:outline-2 focus-visible:outline-brand"
          >
            <Keys of="Esc" />
          </button>
        </label>
        <div
          ref={room}
          className="doc-room max-h-[min(24rem,52vh)] overflow-y-auto overscroll-contain border-t border-[#eef0f5]"
        >
          <div ref={inside}>
            {found.length > 0 ? (
              <ul ref={list} className="relative isolate p-2">
                <li
                  ref={glow}
                  aria-hidden="true"
                  className="doc-glow absolute inset-x-2 top-0 -z-10 rounded-2xl bg-[#f1f3f8]"
                />
                {found.map(({ href, page, title, text }, i) => (
                  <li
                    key={href}
                    data-row=""
                    data-on={i === at || undefined}
                    className="group"
                  >
                    <a
                      href={href}
                      onPointerMove={() => setAt(i)}
                      onClick={(event) => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey)
                          return;
                        event.preventDefault();
                        go(href);
                      }}
                      className="flex items-center gap-3.5 px-3 py-2.5 outline-none"
                    >
                      <Icon
                        name={href.includes("#") ? "part" : "text"}
                        className="size-4.5 text-[#a3a9b8] transition-colors duration-200 group-data-on:text-brand"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2 text-[0.9375rem] font-medium text-black">
                          <span>{marked(title, words)}</span>
                          {title !== page && (
                            <span className="truncate text-[0.8125rem] font-normal text-[#7d8494]">
                              {page}
                            </span>
                          )}
                        </span>
                        <span className="line-clamp-1 text-sm text-[#646b7a]">
                          {marked(around(text, words), words)}
                        </span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p
                role="status"
                className="px-5 py-9 text-center text-[0.9375rem] text-[#646b7a]"
              >
                {all
                  ? `There’s nothing about “${text.trim()}” in here.`
                  : "One moment"}
              </p>
            )}
          </div>
        </div>
      </div>
      <div className="flex h-11 items-center gap-5 px-5 text-[0.8125rem] text-[#646b7a]">
        Not in here?
        <button
          type="button"
          onClick={() => {
            dialog.current?.close();
            window.dispatchEvent(new Event(SUPPORT));
          }}
          className="ml-auto flex cursor-pointer items-center gap-1.5 rounded-md font-medium text-black transition-colors duration-200 hover:text-brand focus-visible:outline-2 focus-visible:outline-brand"
        >
          <Icon name="support" className="size-4" />
          Ask us
        </button>
      </div>
    </dialog>
  );
}
