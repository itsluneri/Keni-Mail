import { Blog } from "@/components/Blog";
import { Closing } from "@/components/Closing";
import { SheetLines } from "@/components/GuideLines";
import { pageMetadata } from "@/components/metadata";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export const metadata = pageMetadata({
  title: "Blog",
  description:
    "News and stories about Keni, straight from the person who makes it.",
});

export default function BlogPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col">
        <div data-bar="light" className="relative">
          <SheetLines />
          <Blog />
        </div>
        <Closing />
        <SiteFooter />
      </main>
    </>
  );
}
