import { SheetLines } from "@/components/GuideLines";
import { pageMetadata } from "@/components/metadata";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { Thanks } from "@/components/Thanks";

export const metadata = {
  ...pageMetadata({
    title: "Thank you",
    description: "Your license key for Keni.",
  }),
  // Only for somebody who has just bought it
  robots: { index: false, follow: false },
  referrer: "no-referrer" as const,
};

export default function Page() {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col">
        <div data-bar="light" className="relative flex flex-1 flex-col">
          <SheetLines />
          <Thanks />
        </div>
        <SiteFooter />
      </main>
    </>
  );
}
