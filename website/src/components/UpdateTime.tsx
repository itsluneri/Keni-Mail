"use client";

import { useEffect, useState } from "react";

const DAY = 86_400_000;

// How long ago a day was, in the words people use. Nothing for a day that is still to come.
function ago(day: Date) {
  const today = new Date().setHours(0, 0, 0, 0);
  const days = Math.round((today - day.getTime()) / DAY);
  if (days < 0) return;
  if (days < 2) return days ? "Yesterday" : "Today";
  const [count, unit] =
    days < 14
      ? [days, "days"]
      : days < 60
        ? [Math.floor(days / 7), "weeks"]
        : days < 730
          ? [Math.floor(days / 30.4), "months"]
          : [Math.floor(days / 365), "years"];
  return `${count} ${unit} ago`;
}

// The day of an update, on the line that leads to it. `day` is written like 2027-01-04.
export function UpdateTime({ day }: { day: string }) {
  const [year, month, date] = day.split("-").map(Number);
  // Depends on the visitor's clock, so it is filled in once the page runs
  const [passed, setPassed] = useState<string>();

  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      setPassed(ago(new Date(year, month - 1, date))),
    );
    return () => cancelAnimationFrame(frame);
  }, [year, month, date]);

  return (
    <time
      dateTime={day}
      className="flex items-center gap-2 bg-background px-3 text-sm font-medium sm:gap-2.5 sm:px-5 sm:text-base whitespace-nowrap text-black"
    >
      {new Date(Date.UTC(year, month - 1, date)).toLocaleDateString("en-US", {
        dateStyle: "long",
        timeZone: "UTC",
      })}
      {passed && <span className="font-normal text-[#646b7a]"> {passed}</span>}
    </time>
  );
}
