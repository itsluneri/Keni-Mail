"use client";

import Image from "next/image";
import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useRef,
} from "react";
import cloudflare from "@/assets/mail/cloudflare.svg";
import fastmail from "@/assets/mail/fastmail.svg";
import gmail from "@/assets/mail/gmail.svg";
import gmx from "@/assets/mail/gmx.svg";
import icloud from "@/assets/mail/icloud.svg";
import ionos from "@/assets/mail/ionos.svg";
import migadu from "@/assets/mail/migadu.svg";
import outlook from "@/assets/mail/outlook.svg";
import proton from "@/assets/mail/proton.svg";
import resend from "@/assets/mail/resend.svg";
import spacemail from "@/assets/mail/spacemail.svg";
import webDe from "@/assets/mail/web-de.svg";

// What people can pick in the app. The invented domains stand for a domain of one's own, with the
// service that carries its mail. The logos are free to use: Gmail and Cloudflare from SVG Logos
// (CC0), Outlook from Material Design Icons (Apache 2.0), Fastmail drawn for this page, the others
// from Simple Icons (CC0)
const ADDRESSES = [
  { domain: "gmail.com", icon: gmail },
  { domain: "yourname.com", icon: cloudflare },
  { domain: "outlook.com", icon: outlook },
  { domain: "icloud.com", icon: icloud },
  { domain: "proton.me", icon: proton },
  { domain: "yourshop.com", icon: spacemail },
  { domain: "gmx.com", icon: gmx },
  { domain: "fastmail.com", icon: fastmail },
  { domain: "yourapp.com", icon: resend },
  { domain: "web.de", icon: webDe },
  { domain: "yourteam.com", icon: migadu },
  { domain: "yourfirm.com", icon: ionos },
];

// The place of an address on the wheel, in rows of 20 degrees: always the one closest to the row
// that is in the middle. So it moves to the other end while it is at the back, out of sight. That
// works with ten addresses or more.
const placeOf = (i: number, middle: number) =>
  i + ADDRESSES.length * Math.round((middle - i) / ADDRESSES.length);

const ROW = 54;
// So many rows can be scrolled in each direction. After that the page itself moves on.
const MIDDLE = 7;
const ROWS = Array.from({ length: MIDDLE * 2 + 1 }, (_, i) => i);
// How long one turn takes, how often there is one, and how long it waits after someone scrolled
const TURN = 420;
const EVERY = 800;
const REST = 2600;
const POINTER = ["pointermove", "pointerdown", "pointerup", "pointercancel"];

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

// Addresses on a wheel, like the hours in an alarm clock: the one in the middle is straight, the
// others curve away. It turns by itself while it can be seen and nobody touches it. An invisible
// list on top does the scrolling, so it feels native with a mouse, a trackpad or a finger. On
// touch screens it is off: there a finger should always scroll the page.
export function AddressWheel() {
  const box = useRef<HTMLDivElement>(null);
  const drum = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; top: number; speed: number; at: number }>(
    null,
  );

  useEffect(() => {
    const wheel = box.current;
    const face = drum.current;
    const pad = list.current;
    if (!wheel || !face || !pad) return;
    let turned = 0;
    let frame = 0;
    let timer = 0;
    let touched = 0;
    let held = false;

    // What the wheel did by itself plus what was scrolled
    const scrolled = () => pad.scrollTop / ROW - MIDDLE;
    const places = ADDRESSES.map((_, i) => placeOf(i, 0));
    const show = () => {
      const middle = turned + scrolled();
      face.style.setProperty("--turns", `${middle}`);
      for (const [i, item] of [...face.children].entries()) {
        const place = placeOf(i, middle);
        if (place === places[i]) continue;
        places[i] = place;
        (item as HTMLElement).style.setProperty("--place", `${place}`);
      }
    };
    const turn = () => {
      if (held || performance.now() - touched < REST) return;
      // Put the invisible list back to its middle. The wheel does not move.
      turned = Math.round(turned + scrolled());
      pad.scrollTop = MIDDLE * ROW;
      const from = turned;
      const began = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - began) / TURN);
        turned = from + ease(t);
        show();
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    };
    const onScroll = () => {
      if (Math.abs(scrolled()) > 0.01) touched = performance.now();
      show();
    };
    // Rests while someone points, holds or has just let go, but not for a mouse that lies still
    const busy = (event: Event) => {
      if (event.type === "pointerdown") held = true;
      if (event.type === "pointerup" || event.type === "pointercancel") {
        held = false;
      }
      touched = performance.now();
    };

    pad.scrollTop = MIDDLE * ROW;
    pad.addEventListener("scroll", onScroll, { passive: true });
    for (const type of POINTER) pad.addEventListener(type, busy);
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const visible = new IntersectionObserver(
      ([entry]) => {
        clearInterval(timer);
        if (entry.isIntersecting && !still) {
          timer = window.setInterval(turn, EVERY);
        }
      },
      { threshold: 0.4 },
    );
    visible.observe(wheel);
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(frame);
      visible.disconnect();
      pad.removeEventListener("scroll", onScroll);
      for (const type of POINTER) pad.removeEventListener(type, busy);
    };
  }, []);

  // Fingers and trackpads scroll on their own. A mouse can also grab the wheel.
  const grab = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    const pad = event.currentTarget;
    pad.setPointerCapture(event.pointerId);
    pad.style.scrollSnapType = "none";
    drag.current = {
      y: event.clientY,
      top: pad.scrollTop,
      speed: 0,
      at: event.timeStamp,
    };
  };
  const pull = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held) return;
    const pad = event.currentTarget;
    const before = pad.scrollTop;
    pad.scrollTop = held.top + held.y - event.clientY;
    const time = Math.max(1, event.timeStamp - held.at);
    held.speed = held.speed * 0.6 + ((pad.scrollTop - before) / time) * 0.4;
    held.at = event.timeStamp;
  };
  const release = (event: PointerEvent<HTMLDivElement>) => {
    const held = drag.current;
    if (!held) return;
    drag.current = null;
    const pad = event.currentTarget;
    // Runs on for a moment and stops at an address
    const thrown = event.timeStamp - held.at < 80 ? held.speed * 220 : 0;
    const goal = Math.round((pad.scrollTop + thrown) / ROW) * ROW;
    pad.scrollTo({ top: goal, behavior: "smooth" });
    // Snapping stays off until it has arrived, or it would jump there
    const settle = () => {
      if (!drag.current) pad.style.scrollSnapType = "";
    };
    pad.addEventListener("scrollend", settle, { once: true });
    window.setTimeout(settle, 900);
  };

  return (
    <div
      ref={box}
      aria-hidden="true"
      className="wheel absolute inset-x-0 top-1/2 h-68 -translate-y-1/2"
      style={{ "--row": `${ROW}px` } as CSSProperties}
    >
      <div ref={drum} className="wheel-drum absolute inset-0">
        {ADDRESSES.map(({ domain, icon }, i) => (
          <div
            key={domain}
            className="wheel-item absolute inset-x-0 flex items-center gap-4 px-5 text-xl font-[450] whitespace-nowrap sm:px-12 sm:text-[1.375rem]"
            style={{ "--place": placeOf(i, 0) } as CSSProperties}
          >
            <Image src={icon} alt="" className="size-9" />
            <span className="text-black">
              <span className="text-[#7d8494]">you@</span>
              {domain}
            </span>
          </div>
        ))}
      </div>
      <div
        ref={list}
        tabIndex={-1}
        className="wheel-list absolute inset-y-0 left-0 w-4/5 max-w-100 cursor-grab pointer-coarse:pointer-events-none touch-pan-y overflow-y-auto outline-none select-none active:cursor-grabbing"
        onPointerDown={grab}
        onPointerMove={pull}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <div className="wheel-rows">
          {ROWS.map((i) => (
            <div key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
