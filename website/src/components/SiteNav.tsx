"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { cardHeight, MenuCardContent } from "@/components/MenuCard";
import { MENU, type MenuSection } from "@/components/site-menu";

// The first section with a card
const FIRST = MENU.find((section) => section.items) ?? MENU[0];
// How far the underline leans towards the cursor inside a link, in pixels.
const LEAN = 8;
// Grace period before the card closes, so a slightly wide mouse path doesn't shut it.
const CLOSE_DELAY = 140;
// How long the card takes to fade out.
const CLOSE_TIME = 150;

// Wide enough for the longest text, with the same space on both sides of it. `left` is set to
// the middle of the open link, so the card always hangs centred below it.
const CARD = "absolute top-[calc(100%+0.625rem)] w-75";
// Switching menus: contents and card height share one timing, so it reads as a single movement.
const GLIDE = "360ms cubic-bezier(0.3, 0.3, 0, 1)";
// Distance between neighbouring menus, in percent of the card.
const PITCH = 100;

const TRIGGER =
  "relative flex h-full cursor-pointer items-center px-3 text-sm font-medium transition-colors duration-200 hover:text-(--bar) focus-visible:text-(--bar) focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-(--bar-accent)";

export function SiteNav() {
  // `section` stays set after closing, so the card keeps its shape while it fades out.
  // `morph` is on when a card that is already showing should slide over to another section.
  const [menu, setMenu] = useState<{
    open: boolean;
    section: MenuSection;
    morph: boolean;
    middle: number;
  }>({ open: false, section: FIRST, morph: false, middle: 0 });
  const closedAt = useRef(-CLOSE_TIME);
  const nav = useRef<HTMLElement>(null);
  const underline = useRef<HTMLSpanElement>(null);
  const underlineVisible = useRef(false);
  const closeTimer = useRef(0);
  const pointerType = useRef("");

  function moveUnderline(target: HTMLElement, cursorX?: number) {
    const el = underline.current;
    if (!el) return;

    let lean = 0;
    if (
      cursorX !== undefined &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      const box = target.getBoundingClientRect();
      lean = ((cursorX - box.left) / box.width - 0.5) * 2 * LEAN;
    }

    // On first hover, fade in on the spot instead of sliding over from the last link.
    if (!underlineVisible.current) el.style.transitionProperty = "opacity";
    el.style.width = `${target.offsetWidth}px`;
    el.style.translate = `${target.offsetLeft + lean}px`;
    if (!underlineVisible.current) {
      void el.offsetWidth;
      el.style.transitionProperty = "";
    }

    el.style.opacity = "1";
    underlineVisible.current = true;
  }

  const closeCard = useCallback(() => {
    closedAt.current = performance.now();
    setMenu((current) =>
      current.open ? { ...current, open: false } : current,
    );
  }, []);

  const openCard = useCallback((section: MenuSection, link: HTMLElement) => {
    const middle = link.offsetLeft + link.offsetWidth / 2;
    clearTimeout(closeTimer.current);
    const stillClosing = performance.now() - closedAt.current < CLOSE_TIME;
    setMenu((current) =>
      current.open && current.section === section
        ? current
        : { open: true, section, middle, morph: current.open || stillClosing },
    );
  }, []);

  const close = useCallback(() => {
    clearTimeout(closeTimer.current);
    closeCard();
    if (underline.current) underline.current.style.opacity = "0";
    underlineVisible.current = false;
  }, [closeCard]);

  useEffect(() => {
    if (!menu.open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!nav.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [menu.open, close]);

  const height = cardHeight(menu.section);
  const fade = menu.open ? "180ms ease-out" : `${CLOSE_TIME}ms ease-out`;
  const card = {
    height: `${height}rem`,
    left: menu.middle,
    translate: `-50% ${menu.open ? "0px" : "-4px"}`,
    transition: `opacity ${fade}, translate ${fade}, visibility ${fade}${
      menu.morph ? `, height ${GLIDE}, left ${GLIDE}` : ""
    }`,
  };
  const cardVisible = menu.open ? "visible" : "invisible opacity-0";

  return (
    <nav
      ref={nav}
      aria-label="Main"
      className="absolute inset-y-0 left-1/2 hidden -translate-x-1/2 md:block"
      onPointerEnter={() => clearTimeout(closeTimer.current)}
      onPointerMove={(event) => {
        if (event.pointerType === "touch") return;
        const trigger = (event.target as Element).closest<HTMLElement>(
          "[data-section]",
        );
        if (!trigger) return;
        moveUnderline(trigger, event.clientX);
        const section = MENU.find((s) => s.label === trigger.dataset.section);
        if (section?.items) openCard(section, trigger);
        else closeCard();
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === "touch") return;
        closeTimer.current = window.setTimeout(close, CLOSE_DELAY);
      }}
      onPointerDown={(event) => {
        pointerType.current = event.pointerType;
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !menu.open) return;
        nav.current
          ?.querySelector<HTMLElement>('[aria-expanded="true"]')
          ?.focus();
        closeCard();
      }}
      onFocus={(event) => {
        if (event.target.matches("[data-section]:focus-visible")) {
          moveUnderline(event.target);
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      {/* The floating card. The strip above it keeps it open while the mouse crosses the gap. */}
      <div
        aria-hidden="true"
        className={`${CARD} rounded-xl bg-(--bar-menu) shadow-[0_0_0_1px_#3a3b41] before:absolute before:inset-x-0 before:bottom-full before:h-2.5 ${cardVisible}`}
        style={card}
      />

      {/* Sits on the line below the bar */}
      <span
        ref={underline}
        aria-hidden="true"
        className="absolute -bottom-px left-0 z-10 px-3 opacity-0 transition-[translate,width,opacity] duration-300 ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-[opacity]"
      >
        <span className="block h-0.5 rounded-full bg-(--bar-accent) transition-colors duration-200" />
      </span>

      <ul className="flex h-full">
        {MENU.map((section, i) => {
          const { label, href, items } = section;
          const isOpen = menu.open && menu.section === section;
          // The other menus wait one step to the left or right, however far away their link is.
          const side = Math.sign(i - MENU.indexOf(menu.section));
          const color = isOpen ? "text-(--bar)" : "text-(--bar-soft)";
          const id = `menu-${label.toLowerCase()}`;

          return (
            <li key={label}>
              {items ? (
                <button
                  type="button"
                  data-section={label}
                  aria-expanded={isOpen}
                  aria-controls={id}
                  className={`${TRIGGER} ${color}`}
                  onClick={(event) => {
                    // A mouse has already opened the card by hovering, so a click keeps it open.
                    const mouse =
                      event.detail !== 0 && pointerType.current === "mouse";
                    moveUnderline(event.currentTarget);
                    if (mouse || !isOpen)
                      openCard(section, event.currentTarget);
                    else closeCard();
                  }}
                >
                  {label}
                </button>
              ) : (
                <Link
                  href={href}
                  data-section={label}
                  className={`${TRIGGER} ${color}`}
                >
                  {label}
                </Link>
              )}

              {items && (
                // A window the size of the card. The menus sit side by side behind it and slide past.
                <div
                  className={`${CARD} pointer-events-none overflow-clip rounded-xl ${cardVisible}`}
                  style={card}
                >
                  <div
                    id={id}
                    inert={!isOpen}
                    className="pointer-events-auto"
                    style={{
                      translate: `${side * PITCH}%`,
                      opacity: side === 0 ? 1 : 0,
                      transition: menu.morph
                        ? `translate ${GLIDE}, opacity ${GLIDE}`
                        : "none",
                    }}
                  >
                    <MenuCardContent section={section} onNavigate={close} />
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
