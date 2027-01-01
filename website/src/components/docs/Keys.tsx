"use client";

import {
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { byKey, Track } from "@/components/docs/Track";
import { Icon } from "@/components/Icon";

export type System = "mac" | "windows" | "linux";
const NAMES: Record<System, string> = {
  mac: "Mac",
  windows: "Windows",
  linux: "Linux",
};

// Which computer somebody has. They can pick another one, and then all of the docs follow.
const KEY = "keni docs system";
let picked: System | undefined;
const all = new Set<() => void>();
function guess(): System {
  const { userAgent } = navigator;
  if (/Mac|iPhone|iPad/.test(userAgent)) return "mac";
  return /Linux|X11/.test(userAgent) && !/Android/.test(userAgent)
    ? "linux"
    : "windows";
}
function now(): System {
  if (!picked) {
    const kept = localStorage.getItem(KEY);
    picked = kept && kept in NAMES ? (kept as System) : guess();
  }
  return picked;
}
function pick(system: System) {
  picked = system;
  localStorage.setItem(KEY, system);
  for (const run of all) run();
}
const listen = (run: () => void) => {
  all.add(run);
  return () => void all.delete(run);
};
// The page is made before anybody reads it, so it starts with the most common one
export const useSystem = () =>
  useSyncExternalStore(listen, now, () => "windows" as System);

const SIGNS: Record<string, string> = {
  Ctrl: "⌘",
  Shift: "⇧",
  Alt: "⌥",
  Backspace: "⌫",
};

// Keys the way they look on the keyboard in front of somebody: "Ctrl K" is ⌘ K on a Mac.
export function Keys({ of }: { of: string }) {
  const mac = useSystem() === "mac";
  return (
    <span className="inline-flex gap-1 align-baseline whitespace-nowrap">
      {of.split(" ").map((key) => (
        <kbd
          key={key}
          className="inline-grid h-[1.45em] min-w-[1.45em] place-items-center rounded-[0.35em] bg-white px-[0.4em] font-sans text-[0.8125em] leading-none font-medium text-black shadow-[0_0_0_1px_#d8dfec,0_1.5px_0_#d8dfec]"
        >
          {(mac && SIGNS[key]) || key}
        </kbd>
      ))}
    </span>
  );
}

// What is picked, below the row to pick it from. It takes its new height in one movement, and what is
// in it comes in softly.
function Panels({ on, children }: { on: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const was = useRef<{ on: string; tall: number }>(undefined);
  useEffect(() => {
    const it = box.current!;
    const before = was.current;
    const tall = it.offsetHeight;
    was.current = { on, tall };
    if (!before || before.on === on) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const easing = "cubic-bezier(0.3, 0.3, 0, 1)";
    it.animate(
      {
        height: [`${before.tall}px`, `${tall}px`],
        overflowY: ["clip", "clip"],
      },
      { duration: 320, easing },
    );
    it.querySelector("[role=tabpanel]:not([hidden])")?.animate(
      { opacity: [0, 1], translate: ["0 6px", "0 0"] },
      { duration: 260, easing },
    );
  });
  return (
    <div ref={box} className="mt-5">
      {children}
    </div>
  );
}

// The same thing for every kind of computer. Only one of them can be seen.
export function Systems(props: Partial<Record<System, ReactNode>>) {
  const system = useSystem();
  const id = useId();
  const names = (Object.keys(NAMES) as System[]).filter((one) => props[one]);
  const on = names.includes(system) ? system : names[0];
  return (
    <div>
      <Track
        role="tablist"
        aria-label="Your computer"
        onKeyDown={byKey}
        className="track-bar"
      >
        {names.map((one) => (
          <button
            key={one}
            type="button"
            role="tab"
            id={`${id}-${one}`}
            aria-selected={one === on}
            aria-controls={`${id}-${one}-panel`}
            tabIndex={one === on ? 0 : -1}
            onClick={() => pick(one)}
          >
            {NAMES[one]}
          </button>
        ))}
      </Track>
      <Panels on={on}>
        {names.map((one) => (
          <div
            key={one}
            role="tabpanel"
            id={`${id}-${one}-panel`}
            aria-labelledby={`${id}-${one}`}
            hidden={one !== on}
            className="doc-panel"
          >
            {props[one]}
          </div>
        ))}
      </Panels>
    </div>
  );
}

// One of several, like the company somebody has their mail at. They look like where one adds an
// account in the app.
export function Tabs({
  label,
  of,
}: {
  label: string;
  of: { name: string; logo?: string; body: ReactNode }[];
}) {
  const [on, setOn] = useState(0);
  const id = useId();
  return (
    <div>
      <Track
        role="tablist"
        aria-label={label}
        onKeyDown={byKey}
        className="track-tiles"
      >
        {of.map(({ name, logo }, i) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`${id}-${i}`}
            aria-selected={i === on}
            aria-controls={`${id}-${i}-panel`}
            tabIndex={i === on ? 0 : -1}
            onClick={() => setOn(i)}
          >
            <span className="tile">
              {logo ? (
                // eslint-disable-next-line @next/next/no-img-element -- small drawings, there is nothing to make smaller
                <img src={logo} alt="" />
              ) : (
                <Icon name="mail" className="size-5 text-[#646b7a]" />
              )}
            </span>
            {name}
          </button>
        ))}
      </Track>
      <Panels on={`${on}`}>
        {of.map(({ name, body }, i) => (
          <div
            key={name}
            role="tabpanel"
            id={`${id}-${i}-panel`}
            aria-labelledby={`${id}-${i}`}
            hidden={i !== on}
            className="doc-panel"
          >
            {body}
          </div>
        ))}
      </Panels>
    </div>
  );
}
