import type { Metadata } from "next";

// What every shared link has. Next replaces the whole openGraph of the layout as soon as a page has
// its own, so each page gets all of it.
export const SHARED = { siteName: "Keni", locale: "en_US", url: "./" };

// The browser tab says "Docs | Keni", but a shared link only says "Docs". Messages, Discord and
// others show the name of the site next to it themselves.
export function pageMetadata(
  { title, description }: { title: string; description: string },
  post?: { day: string },
): Metadata {
  return {
    title,
    description,
    openGraph: post
      ? { ...SHARED, title, type: "article", publishedTime: post.day }
      : { ...SHARED, title, type: "website" },
  };
}
