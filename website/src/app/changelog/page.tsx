import { Closing } from "@/components/Closing";
import { SheetLines } from "@/components/GuideLines";
import { pageMetadata } from "@/components/metadata";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Updates } from "@/components/Updates";

export const metadata = pageMetadata({
  title: "Changelog",
  description: "Everything that’s new in Keni, update by update.",
});

export default function Changelog() {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col">
        <div data-bar="light" className="relative">
          <SheetLines />
          <Updates />
        </div>
        <Closing />
        <SiteFooter />
      </main>
    </>
  );
}
