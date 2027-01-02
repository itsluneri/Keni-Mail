import { FACTS } from "@/components/facts";
import { INCLUDED, total } from "@/components/prices";

const SITE = `https://${FACTS.site}`;

// What a page is about, in a form search engines understand (schema.org). Nobody sees it. It may
// only say what is also true on the page, so no ratings as long as there are none.
function JsonLd({ graph }: { graph: object[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify({
          "@context": "https://schema.org",
          "@graph": graph,
        }).replace(/</g, "\\u003c"),
      }}
    />
  );
}

const MAKER = {
  "@type": "Organization",
  "@id": `${SITE}/#organization`,
  name: "Keni",
  url: SITE,
  logo: `${SITE}/icon.png`,
  email: FACTS.email,
  sameAs: [FACTS.github],
};

/** For the home page: the site, who makes it, and the app with its price. */
export function AppJsonLd() {
  return (
    <JsonLd
      graph={[
        {
          "@type": "WebSite",
          "@id": `${SITE}/#website`,
          name: "Keni",
          alternateName: ["Keni Mail", FACTS.site],
          url: SITE,
          publisher: { "@id": MAKER["@id"] },
        },
        MAKER,
        {
          "@type": "SoftwareApplication",
          "@id": `${SITE}/#app`,
          name: "Keni",
          alternateName: "Keni Mail",
          description:
            "A private email client that puts all your accounts in one window and keeps your mail on your computer.",
          url: SITE,
          image: `${SITE}/opengraph-image.jpg`,
          applicationCategory: "CommunicationApplication",
          operatingSystem: "macOS, Windows, Linux",
          downloadUrl: `${SITE}/download`,
          publisher: { "@id": MAKER["@id"] },
          offers: {
            "@type": "Offer",
            price: (total(1, INCLUDED) / 100).toFixed(2),
            priceCurrency: "USD",
            url: `${SITE}/#pricing`,
            // Says nothing about it as long as the buy button says "Coming soon"
            ...(FACTS.selling && {
              availability: "https://schema.org/InStock",
            }),
          },
        },
      ]}
    />
  );
}

// Where a page is on the site, so results can say "keni.app › Docs" instead of its address
const path = (pages: [name: string, href: string][]) => ({
  "@type": "BreadcrumbList",
  itemListElement: pages.map(([name, href], i) => ({
    "@type": "ListItem",
    position: i + 1,
    name,
    item: `${SITE}${href}`,
  })),
});

export function DocJsonLd({ title, href }: { title: string; href: string }) {
  return (
    <JsonLd
      graph={[
        path([
          ["Docs", "/docs"],
          [title, href],
        ]),
      ]}
    />
  );
}

export function PostJsonLd({
  title,
  text,
  day,
  slug,
}: {
  title: string;
  text: string;
  day: string;
  slug?: string;
}) {
  const href = `/blog/${slug}`;
  return (
    <JsonLd
      graph={[
        {
          "@type": "BlogPosting",
          headline: title,
          description: text,
          image: `${SITE}${href}/opengraph-image.jpg`,
          datePublished: day,
          mainEntityOfPage: `${SITE}${href}`,
          author: {
            "@type": "Person",
            name: "itsluneri",
            url: "https://x.com/itsluneri",
          },
          publisher: MAKER,
        },
        path([
          ["Blog", "/blog"],
          [title, href],
        ]),
      ]}
    />
  );
}
