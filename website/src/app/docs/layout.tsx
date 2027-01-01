import type { ReactNode } from "react";
import { DocsFrame } from "@/components/docs/DocsFrame";
import { DOCS } from "@/components/docs/pages";
import { Search } from "@/components/docs/Search";
import { Support } from "@/components/docs/Support";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <Search />
      <Support />
      <DocsFrame docs={DOCS}>{children}</DocsFrame>
      <SiteFooter />
    </>
  );
}
