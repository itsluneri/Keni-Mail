import { GROUPS } from "@/components/docs/content";

// The list beside the docs, with what is on each page
export type DocsLink = {
  title: string;
  href: string;
  sections: { id: string; title: string }[];
};

export const DOCS: { title: string; pages: DocsLink[] }[] = GROUPS.map(
  ({ title, docs }, i) => ({
    title,
    pages: [
      ...(i === 0
        ? [{ title: "Introduction", href: "/docs", sections: [] }]
        : []),
      ...docs.map(({ slug, title, sections }) => ({
        title,
        href: `/docs/${slug}`,
        sections: sections.map(({ id, title }) => ({ id, title })),
      })),
    ],
  }),
);

export const PAGES = DOCS.flatMap(({ pages }) => pages);
