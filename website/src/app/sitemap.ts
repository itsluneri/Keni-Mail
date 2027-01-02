import type { MetadataRoute } from "next";
import { PAGES } from "@/components/docs/pages";
import { FACTS } from "@/components/facts";
import { POSTS } from "@/components/posts";

export const dynamic = "force-static";

// Every page somebody should find. Docs and posts add themselves, other new pages belong in here.
// There is no date of the last change, because search engines only trust one that is always right.
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    "",
    "/download",
    ...PAGES.map(({ href }) => href),
    "/blog",
    ...POSTS.flatMap(({ slug }) => (slug ? [`/blog/${slug}`] : [])),
    "/changelog",
    "/license",
    "/terms",
    "/privacy",
    "/refund",
  ].map((href) => ({ url: `https://${FACTS.site}${href}` }));
}
