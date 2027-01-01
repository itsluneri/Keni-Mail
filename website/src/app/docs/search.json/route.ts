import { ALL } from "@/components/docs/content";
import { wordsOf } from "@/components/docs/text";

export const dynamic = "force-static";

// What the search of the docs looks through. It is only loaded once somebody searches.
export type Found = {
  page: string;
  title: string;
  href: string;
  text: string;
};

export function GET() {
  const all: Found[] = ALL.flatMap(({ slug, title, lead, sections }) => [
    { page: title, title, href: `/docs/${slug}`, text: lead },
    ...sections.map((section) => ({
      page: title,
      title: section.title,
      href: `/docs/${slug}#${section.id}`,
      text: wordsOf(section.body),
    })),
  ]);
  return Response.json(all);
}
