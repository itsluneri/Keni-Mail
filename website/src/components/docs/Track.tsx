"use client";

import { type HTMLAttributes, useEffect, useLayoutEffect, useRef } from "react";

const useLook = typeof window === "undefined" ? useEffect : useLayoutEffect;

// A few things next to each other, and a card behind the one that is on. The card glides over when
// another one is picked, like in the app. It looks the same there, see .track in globals.css.
export function Track({
  className = "",
  ...rest
}: HTMLAttributes<HTMLDivElement>) {
  const box = useRef<HTMLDivElement>(null);
  const look = () => {
    const it = box.current;
    const on = it?.querySelector<HTMLElement>(
      '[aria-selected="true"], [aria-checked="true"]',
    );
    if (!it || !on?.offsetWidth) return;
    // In a window that was closed it has no place yet, so it has to be there and not come from a corner
    const there = it.dataset.there;
    const fresh = there !== undefined && !it.style.getPropertyValue("--w");
    if (fresh) delete it.dataset.there;
    it.style.setProperty("--x", `${on.offsetLeft}px`);
    it.style.setProperty("--y", `${on.offsetTop}px`);
    it.style.setProperty("--w", `${on.offsetWidth}px`);
    it.style.setProperty("--h", `${on.offsetHeight}px`);
    if (!fresh) return;
    void getComputedStyle(it, "::before").width;
    it.dataset.there = "";
  };
  useLook(look);
  useEffect(() => {
    const it = box.current!;
    const watch = new ResizeObserver(look);
    watch.observe(it);
    // At first the card is just there. Only from then on it glides.
    const ready = window.setTimeout(() => (it.dataset.there = ""), 400);
    return () => {
      watch.disconnect();
      window.clearTimeout(ready);
    };
  }, []);
  return <div ref={box} className={`track ${className}`} {...rest} />;
}

/** Left and right go from one to the next, like one expects from tabs. */
export function byKey(event: React.KeyboardEvent<HTMLElement>) {
  const by = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
  if (!by) return;
  const all = [
    ...event.currentTarget.querySelectorAll<HTMLElement>(
      '[role="tab"], [role="radio"]',
    ),
  ];
  const at = all.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  event.preventDefault();
  const next = all[(at + by + all.length) % all.length];
  next.focus();
  next.click();
}
