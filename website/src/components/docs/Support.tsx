"use client";

import { useEffect, useRef, useState } from "react";
import { byKey, Track } from "@/components/docs/Track";
import { FACTS } from "@/components/facts";
import { Icon } from "@/components/Icon";

// Whoever sends this opens the window below
export const SUPPORT = "docs-support";

const KINDS = [
  {
    name: "Question",
    hint: "What would you like to know?",
  },
  {
    name: "Problem",
    hint: "What did you do, and what happened instead?",
  },
  {
    name: "Security",
    hint: "What could somebody do with it, and how?",
  },
  {
    name: "Idea",
    hint: "What would make Keni better for you?",
  },
];

// A few words, and they open as a mail in whatever app somebody uses for that. Nothing is sent from
// here, so there is no form that could get lost.
export function Support() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [on, setOn] = useState(0);
  const [text, setText] = useState("");
  const [copied, setCopied] = useState(false);
  const { name, hint } = KINDS[on];

  useEffect(() => {
    const open = () => {
      if (!dialog.current?.open) dialog.current?.showModal();
    };
    window.addEventListener(SUPPORT, open);
    return () => window.removeEventListener(SUPPORT, open);
  }, []);
  useEffect(() => {
    if (!copied) return;
    const over = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(over);
  }, [copied]);

  const close = () => dialog.current?.close();
  const mail = `mailto:${FACTS.email}?subject=${encodeURIComponent(`${name} about Keni`)}&body=${encodeURIComponent(text.trim())}`;

  return (
    <dialog
      ref={dialog}
      aria-labelledby="support-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) close();
      }}
      className="pop m-auto w-[min(29rem,calc(100vw-2rem))] max-w-none"
    >
      <div className="pop-sheet px-5 pt-4 pb-5 sm:px-6">
        <header className="flex items-center justify-between">
          <h2
            id="support-title"
            className="text-lg font-medium tracking-[-0.01em] text-black"
          >
            How can we help?
          </h2>
          <button
            type="button"
            aria-label="Close"
            onClick={close}
            className="-mr-2 grid size-9 cursor-pointer place-items-center rounded-xl text-[#7d8494] transition-colors duration-200 hover:bg-[#f1f3f7] hover:text-black focus-visible:outline-2 focus-visible:outline-brand"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 16 16"
              strokeLinecap="round"
              className="size-4 fill-none stroke-current stroke-[1.75]"
            >
              <path d="m4 4 8 8M12 4l-8 8" />
            </svg>
          </button>
        </header>
        <p className="mt-0.5 text-[0.9375rem] leading-6 text-pretty text-[#646b7a]">
          Write it here. It opens as a finished mail in your own mail app, and
          you only press send.
        </p>
        <Track
          role="radiogroup"
          aria-label="What it is about"
          onKeyDown={byKey}
          className="track-bar mt-4 flex! max-sm:[&>button]:px-1! max-sm:[&>button]:text-sm!"
        >
          {KINDS.map(({ name }, i) => (
            <button
              key={name}
              type="button"
              role="radio"
              aria-checked={i === on}
              tabIndex={i === on ? 0 : -1}
              onClick={() => setOn(i)}
              className="flex-1"
            >
              {name}
            </button>
          ))}
        </Track>
        <textarea
          autoFocus
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={hint}
          aria-label={hint}
          maxLength={1500}
          className="mt-3 block h-32 w-full resize-none rounded-2xl bg-[#f4f5f8] px-4 py-3 text-[0.9375rem] leading-6 text-black outline-none transition-colors duration-200 placeholder:text-[#9aa1b0] focus:bg-[#eff1f5]"
        />
        <div className="mt-4 flex justify-end">
          <a
            href={mail}
            onClick={close}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand px-4 text-[0.9375rem] font-medium text-white transition-[background-color,scale] duration-200 hover:bg-[color-mix(in_srgb,var(--color-brand),black_18%)] active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <Icon name="mail" className="size-4.5" />
            Go to my mail app
          </a>
        </div>
      </div>
      <div className="flex h-11 items-center px-5 text-sm text-[#646b7a] sm:px-6">
        No mail app? Write to
        <button
          type="button"
          onClick={() =>
            navigator.clipboard.writeText(FACTS.email).then(
              () => setCopied(true),
              () => {},
            )
          }
          className="ml-1.5 cursor-pointer rounded-sm font-medium text-black underline decoration-black/25 underline-offset-3 hover:decoration-black focus-visible:outline-2 focus-visible:outline-brand"
        >
          {FACTS.email}
        </button>
        <span
          role="status"
          className={`ml-auto transition-opacity duration-200 ${copied ? "" : "opacity-0"}`}
        >
          {copied && "Copied"}
        </span>
      </div>
    </dialog>
  );
}
