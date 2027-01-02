import type { Metadata } from "next";

// What every shared link has. Next replaces the whole openGraph of the layout as soon as a page has
// its own, so each page gets all of it.
export const SHARED = { siteName: "Keni", locale: "en_US", url: "./" };

// Next only uses an opengraph-image.jpg for the page in the same folder. Pages without one of their
// own say which one they borrow.
const picture = (folder: string, alt: string) => ({
  url: `${folder}/opengraph-image.jpg`,
  width: 2400,
  height: 1260,
  type: "image/jpeg",
  alt,
});
export const PICTURES = {
  home: picture("", "An email from Keni to your inbox. It only says: Shhh."),
  docs: picture(
    "/docs",
    "An email from Keni to anyone who’s stuck. It only says: Read me.",
  ),
};

// What search engines show instead, with the words somebody would search for
export type InSearch = { title?: string; description?: string };

// The browser tab says "Docs | Keni", but a shared link only says "Docs". Messages, Discord and
// others show the name of the site next to it themselves.
export function pageMetadata(
  { title, description }: { title: string; description: string },
  {
    day,
    picture,
    search,
  }: {
    // Only posts have one
    day?: string;
    picture?: (typeof PICTURES)[keyof typeof PICTURES];
    search?: InSearch;
  } = {},
): Metadata {
  const shared = {
    ...SHARED,
    title,
    description,
    ...(picture && { images: [picture] }),
  };
  return {
    title: search?.title ?? title,
    description: search?.description ?? description,
    openGraph: day
      ? { ...shared, type: "article", publishedTime: day }
      : { ...shared, type: "website" },
  };
}
