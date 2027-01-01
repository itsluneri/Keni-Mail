import type { StaticImageData } from "next/image";
import why from "@/assets/blog/why.webp";
import { FACTS } from "@/components/facts";

export type Post = {
  // The name of its folder in app/blog. A post without one has no page yet, so it isn't a link
  slug?: string;
  title: string;
  text: string;
  // Like 2026-12-29
  day: string;
  banner: StaticImageData;
};

export const WHY: Post = {
  slug: "why-another-email-client",
  title: "Why did we make another email client?",
  text: "Because I didn’t like any of the others.",
  day: FACTS.launch,
  banner: why,
};

// Newest first
export const POSTS: Post[] = [WHY];

export const longDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    dateStyle: "long",
    timeZone: "UTC",
  });
