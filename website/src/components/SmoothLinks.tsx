"use client";

import { useEffect } from "react";

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

// Links to a part of the page someone is already on glide there. Links from another page are left
// alone, so they open right at their target.
export function SmoothLinks() {
  useEffect(() => {
    let frame = 0;
    const stop = () => cancelAnimationFrame(frame);

    const glide = (target: Element) => {
      stop();
      const from = scrollY;
      const style = getComputedStyle(target);
      const root = getComputedStyle(document.documentElement);
      const offset =
        parseFloat(style.scrollMarginTop) + parseFloat(root.scrollPaddingTop);
      const wanted = target.getBoundingClientRect().top + from - (offset || 0);
      const to = Math.max(
        0,
        Math.min(wanted, document.documentElement.scrollHeight - innerHeight),
      );
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
        scrollTo(0, to);
        return;
      }
      const time = Math.min(1200, 550 + Math.abs(to - from) * 0.14);
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, now - start) / time);
        scrollTo(0, from + (to - from) * ease(t));
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };

    const onClick = (event: MouseEvent) => {
      if (event.button || event.metaKey || event.ctrlKey || event.shiftKey)
        return;
      const link = (event.target as Element).closest?.("a");
      if (!link || link.target || link.pathname !== location.pathname) return;
      if (link.origin !== location.origin) return;
      const id = decodeURIComponent(link.hash.slice(1));
      const target = id
        ? document.getElementById(id)
        : link.search === location.search && document.body;
      if (!target) return;
      event.preventDefault();
      history.pushState(null, "", link.href);
      glide(target);
    };

    // Before React, so the router doesn't jump there first
    document.addEventListener("click", onClick, true);
    addEventListener("wheel", stop, { passive: true });
    addEventListener("touchstart", stop, { passive: true });
    return () => {
      stop();
      document.removeEventListener("click", onClick, true);
      removeEventListener("wheel", stop);
      removeEventListener("touchstart", stop);
    };
  }, []);

  return null;
}
