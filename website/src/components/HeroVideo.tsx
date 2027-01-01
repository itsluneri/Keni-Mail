"use client";

import { useEffect, useRef, useState } from "react";
import { FACTS } from "@/components/facts";
import { Rule } from "@/components/GuideLines";
import { Volume } from "@/components/Volume";

// Where each part of the video starts, in seconds.
const LENGTH = 30.9;
const CHAPTERS = [
  { start: 0, label: "Intro" },
  { start: 11.1, label: "Meet Keni" },
  { start: 14.9, label: "Privacy" },
  { start: 18.7, label: "Undo send" },
  { start: 24.3, label: "Sidebar" },
  { start: 26.4, label: "Price" },
];

const chapterAt = (time: number) =>
  CHAPTERS.findLastIndex((chapter) => time >= chapter.start);

// The video sits on a guide line in the dark half of the hero, and that line is its timeline.
// It waits on a still frame until someone presses play, and returns to it at the end. It has sound,
// because nobody hears it without pressing play.
export function HeroVideo() {
  const root = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [pointerActive, setPointerActive] = useState(false);
  const [level, setLevel] = useState(1);

  // Moves the dot. The position is written straight to the element, so only a new chapter
  // makes React render.
  function showTime() {
    const time = video.current?.currentTime ?? 0;
    root.current?.style.setProperty("--played", String(time / LENGTH));
    setCurrent(chapterAt(time));
  }

  useEffect(() => {
    const el = video.current;
    if (!el) return;

    // Stops when it is scrolled out of view, and does not start again by itself
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) el.pause();
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      clearTimeout(hideTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    let frame = requestAnimationFrame(function tick() {
      showTime();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  function play() {
    video.current?.play().catch(() => {});
  }

  function toggle() {
    if (video.current?.paused) play();
    else video.current?.pause();
  }

  function seek(time: number) {
    if (!video.current) return;
    video.current.currentTime = time;
    showTime();
  }

  function changeVolume(next: number) {
    if (!video.current) return;
    video.current.volume = next;
    video.current.muted = next === 0;
    setLevel(next);
  }

  function toggleSound() {
    const el = video.current;
    if (!el) return;
    // After dragging it down to zero there is nothing to go back to, so half of it
    if (el.volume === 0) el.volume = 0.5;
    el.muted = level > 0;
  }

  // Like any player: the button shows while the mouse moves over the video, then fades
  function showButton() {
    setPointerActive(true);
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setPointerActive(false), 1600);
  }

  // The buttons on the video fade while it plays and the mouse rests
  const shown = !playing || pointerActive;

  return (
    <div className="relative w-full px-5 sm:px-10">
      {/* Comes first, so the timeline lies on top of it. Not in vw: on Windows that includes the
        scrollbar, and the page gets too wide */}
      <div className="absolute inset-x-0 top-full">
        <Rule dark />
      </div>
      <div
        ref={root}
        className="relative mx-auto max-w-[81.25rem]"
        // Nothing is loaded before the pointer gets here, so it still starts right away
        onPointerEnter={() => {
          if (video.current) video.current.preload = "metadata";
        }}
      >
        <div
          className="hero-video relative overflow-hidden"
          onPointerMove={showButton}
          onPointerLeave={() => setPointerActive(false)}
        >
          <video
            ref={video}
            playsInline
            preload="none"
            poster="/video/keni-v4-still.webp"
            width={1920}
            height={1080}
            aria-label={`Keni in 30 seconds: private and local mail, undo send, a sidebar, and one payment of ${FACTS.price}`}
            className="block aspect-video h-auto w-full cursor-pointer bg-[#1f1f1f]"
            onClick={toggle}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onVolumeChange={({ currentTarget: el }) =>
              setLevel(el.muted ? 0 : el.volume)
            }
            onEnded={(event) => {
              // Loading again brings the still frame back
              event.currentTarget.load();
              showTime();
            }}
          >
            {/* Browsers keep these for a year, so a new video needs a new name. The first one runs
              smoothly everywhere, the second is for Linux browsers that can't play it */}
            <source src="/video/keni-v4.mp4" type="video/mp4" />
            <source src="/video/keni-v4.webm" type="video/webm" />
          </video>
          <button
            type="button"
            aria-label={playing ? "Pause" : "Play"}
            onClick={toggle}
            className={`video-glass absolute top-1/2 left-1/2 flex size-12 -translate-1/2 cursor-pointer items-center justify-center rounded-full text-white transition-[opacity,background-color] duration-200 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-white sm:size-18 ${shown ? "" : "pointer-events-none opacity-0"}`}
          >
            <PlayIcon playing={playing} className="size-6 sm:size-9" />
          </button>
          <Volume
            level={level}
            onLevel={changeVolume}
            onToggle={toggleSound}
            shown={shown}
          />
        </div>

        {/* Timeline, on top of the guide line */}
        <div className="absolute inset-x-0 top-full z-10 h-px">
          <div className="absolute inset-x-0 -top-px h-0.5 origin-left scale-x-(--played,0) bg-[#5b84ff]" />
          {/* Colours the marker where it starts, as soon as the dot has left it */}
          <span className="absolute -top-1 -left-1 size-[9px] rounded-[1.5px] bg-[#5b84ff] opacity-[calc(var(--played,0)*100)]" />
          <span className="absolute -top-[5px] left-[calc(var(--played,0)*(100%-1px))] -ml-[5px] size-[11px] rounded-full border-2 border-white bg-[#3a6df6] shadow-[0_0_0_1px_var(--dark)]" />
          {/* Drag to move through the video. The chapter buttons do the same for keyboards */}
          <input
            type="range"
            aria-hidden="true"
            tabIndex={-1}
            min={0}
            max={LENGTH - 0.1}
            step={0.05}
            defaultValue={0}
            onChange={(event) => seek(Number(event.target.value))}
            className="absolute inset-x-0 -top-3 h-6 w-full cursor-pointer opacity-0"
          />
        </div>

        <ul className="absolute inset-x-0 top-[calc(100%+1px)] text-[0.8125rem] leading-5">
          {CHAPTERS.map(({ start, label }, i) => (
            <li
              key={label}
              className={`absolute top-3 left-0 xl:left-(--start) ${i === current ? "" : "max-xl:hidden"}`}
              style={
                {
                  "--start": `${(start / LENGTH) * 100}%`,
                } as React.CSSProperties
              }
            >
              <button
                type="button"
                aria-current={i === current ? "true" : undefined}
                onClick={() => {
                  seek(start);
                  play();
                }}
                className={`relative cursor-pointer rounded-sm px-3 py-1 font-medium whitespace-nowrap transition-colors duration-200 after:absolute after:-inset-y-2 after:inset-x-0 hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white ${i === current ? "text-white" : "text-[#a3a5af]"}`}
              >
                {label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

// The middle of the triangle, not of its box, sits in the middle of the button
function PlayIcon({
  playing,
  className,
}: {
  playing: boolean;
  className: string;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className={`fill-current ${className}`}
    >
      <path
        d={
          playing
            ? "M7.75 5.75h1.5v12.5h-1.5zM14.75 5.75h1.5v12.5h-1.5z"
            : "M8 5.07v13.86L20 12z"
        }
        className="stroke-current stroke-[2.5]"
        strokeLinejoin="round"
      />
    </svg>
  );
}
