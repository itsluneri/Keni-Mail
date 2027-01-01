import { Download } from "@/components/Download";
import { SheetLines } from "@/components/GuideLines";
import { pageMetadata } from "@/components/metadata";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata = pageMetadata({
  title: "Download",
  description:
    "The newest version of Keni, for Mac, Windows and Linux. Updates are included.",
});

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
