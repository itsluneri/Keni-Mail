import { ABOUT } from "@/components/docs/about";
import { GROUPS } from "@/components/docs/content";
import { FACTS } from "@/components/facts";

export const dynamic = "force-static";

// The short version of /llms-full.txt: what Keni is, and where AI apps find the rest
export function GET() {
  const site = `https://${FACTS.site}`;
  const text = [
    ...ABOUT,
    `All of the docs in one file: [llms-full.txt](${site}/llms-full.txt)`,
    ...GROUPS.flatMap(({ title, docs }) => [
      `## ${title}`,
      docs
        .map(
          ({ slug, title, lead }) =>
            `- [${title}](${site}/docs/${slug}): ${lead}`,
        )
        .join("\n"),
    ]),
  ].join("\n\n");
  return new Response(`${text}\n`, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
