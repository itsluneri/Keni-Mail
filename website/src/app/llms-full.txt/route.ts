import { ABOUT } from "@/components/docs/about";
import { GROUPS } from "@/components/docs/content";
import { markdown } from "@/components/docs/markdown";

export const dynamic = "force-static";

// Everything there is to know about Keni in one text, for AI apps
export function GET() {
  const text = [
    ...ABOUT,
    "Shortcuts are written for Windows and Linux. On a Mac, Ctrl is ⌘.",
    ...GROUPS.flatMap(({ docs }) => docs.map(markdown)),
  ].join("\n\n");
  return new Response(`${text}\n`, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
