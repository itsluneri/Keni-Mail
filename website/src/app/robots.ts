import type { MetadataRoute } from "next";
import { FACTS } from "@/components/facts";

export const dynamic = "force-static";

// Cloudflare puts a few lines of its own above these. Pages nobody should find, like /thanks, say so
// themselves. They can't be forbidden here, because then nobody could read that they say it.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `https://${FACTS.site}/sitemap.xml`,
  };
}
