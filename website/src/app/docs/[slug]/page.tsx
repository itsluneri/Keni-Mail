import Link from "next/link";
import { Arrow } from "@/components/Arrow";
import { ALL, GROUPS } from "@/components/docs/content";
import { PAGES } from "@/components/docs/pages";
import { Shot } from "@/components/docs/parts";
import { FACTS } from "@/components/facts";
import { Rule } from "@/components/GuideLines";
import { DocJsonLd } from "@/components/JsonLd";
import { pageMetadata, PICTURES } from "@/components/metadata";
import { PADDING } from "@/components/Section";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;
export const generateStaticParams = () => ALL.map(({ slug }) => ({ slug }));

const find = async ({ params }: Props) => {
  const { slug } = await params;
  return ALL.find((doc) => doc.slug === slug)!;
};

export async function generateMetadata(props: Props) {
  const { title, lead, search } = await find(props);
  return pageMetadata(
    { title, description: lead },
    { search, picture: PICTURES.docs },
  );
}

// One page of the docs: the headline of each part on the left, what it says next to that, and its
// picture below both.
export default async function Page(props: Props) {
  const { slug, title, lead, sections } = await find(props);
  const href = `/docs/${slug}`;
  const nth = PAGES.findIndex((page) => page.href === href);
  const [before, after] = [PAGES[nth - 1], PAGES[nth + 1]];
  const group = GROUPS.find(({ docs }) =>
    docs.some((doc) => doc.slug === slug),
  );

  return (
    <>
      <DocJsonLd title={title} href={href} />
      <header className={`${PADDING} py-12 sm:py-14 xl:py-16`}>
        <p className="text-sm font-medium text-brand">{group?.title}</p>
        <h1 className="mt-3 text-[1.875rem] leading-9 font-[450] tracking-[-0.02em] text-black sm:text-[2.125rem] sm:leading-10 xl:text-[2.5rem] xl:leading-12">
          {title}
        </h1>
        <p className="mt-4 max-w-xl text-lg leading-relaxed text-pretty text-[#4d5464]">
          {lead}
        </p>
      </header>
      {sections.map(({ id, title, body, shot }) => (
        <section key={id} id={id} className="scroll-mt-24 lg:scroll-mt-12">
          <Rule inside />
          <div
            className={`${PADDING} gap-x-8 py-10 xl:grid xl:grid-cols-[13rem_minmax(0,1fr)] xl:py-12`}
          >
            <h2 className="group text-xl leading-7 font-[450] tracking-[-0.015em] text-balance text-black">
              <a
                href={`#${id}`}
                className="rounded-sm outline-offset-4 focus-visible:outline-2 focus-visible:outline-brand"
              >
                {title}
                <span
                  aria-hidden="true"
                  className="ml-2 text-[#a3a9b8] opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                >
                  #
                </span>
              </a>
            </h2>
            <div className="doc mt-4 max-w-2xl min-w-0 xl:mt-0.5">{body}</div>
          </div>
          {shot && <Shot {...shot} />}
        </section>
      ))}
      <Rule inside />
      <p className={`${PADDING} py-7 text-[0.9375rem] text-[#646b7a]`}>
        Something missing or wrong here?{" "}
        <a
          href={`mailto:${FACTS.email}?subject=${encodeURIComponent(`Docs: ${title}`)}`}
          className="font-medium text-brand hover:underline"
        >
          Tell us
        </a>
        , we’ll fix it.
      </p>
      <Rule inside stops={after ? [0, 1 / 2, 1] : [0, 1]} />
      <nav
        aria-label="More pages"
        className={`grid divide-sheet-line max-sm:divide-y ${after ? "sm:grid-cols-2 sm:divide-x" : ""}`}
      >
        {before && <Turn way="Back" {...before} />}
        {after && <Turn way="Next" {...after} />}
      </nav>
    </>
  );
}

function Turn({
  way,
  title,
  href,
}: {
  way: "Back" | "Next";
  title: string;
  href: string;
}) {
  const next = way === "Next";
  return (
    <Link
      href={href}
      className={`${PADDING} group flex h-24 items-center gap-4 transition-colors duration-200 hover:bg-[#f7f8fb] focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-brand ${next ? "justify-between" : "flex-row-reverse justify-end"}`}
    >
      <span>
        <span className="block text-sm text-[#7d8494]">{way}</span>
        <span className="mt-0.5 block font-medium text-black">{title}</span>
      </span>
      <Arrow
        className={`text-[#a3a9b8] transition-colors duration-200 group-hover:text-brand ${next ? "" : "rotate-180"}`}
      />
    </Link>
  );
}
