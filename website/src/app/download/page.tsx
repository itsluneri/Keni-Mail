import { Download } from "@/components/Download";
import { FACTS } from "@/components/facts";
import { SheetLines } from "@/components/GuideLines";
import { pageMetadata, PICTURES } from "@/components/metadata";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata = pageMetadata(
  {
    title: "Download",
    description:
      "The newest version of Keni, for Mac, Windows and Linux. Updates are included.",
  },
  {
    picture: PICTURES.home,
    search: {
      title: "Download for Mac, Windows and Linux",
      description: `Download the newest version of Keni, the private email client for Mac, Windows and Linux. Try everything for ${FACTS.trialDays} days, without a card.`,
    },
  },
);

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main data-bar="light" className="relative flex flex-1 flex-col">
        <SheetLines />
        <Download />
      </main>
      <SiteFooter />
    </>
  );
}
