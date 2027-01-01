import Image from "next/image";
import Link from "next/link";
import mark from "@/assets/mark.webp";
import { Chevron } from "@/components/Chevron";
import { FollowingBar } from "@/components/FollowingBar";
import { MobileMenu } from "@/components/MobileMenu";
import { SiteNav } from "@/components/SiteNav";

// `overHero` keeps the bar see-through at the very top, for the front page
// and `dark` is for pages that start dark. `back` puts the part of the site that a
// page belongs to behind the logo, like a path.
export function SiteHeader({
  overHero,
  dark,
  back,
}: {
  overHero?: boolean;
  dark?: boolean;
  back?: { name: string; href: string };
}) {
  return (
    <FollowingBar overHero={overHero} dark={dark}>
      <Link
        href="/"
        className="relative rounded-sm outline-offset-4 after:absolute after:-inset-3 focus-visible:outline-2 focus-visible:outline-(--bar-accent)"
      >
        <Image
          src={mark}
          alt="Keni"
          loading="eager"
          sizes="18px"
          className="bar-mark size-4.5"
        />
      </Link>
      {back && (
        <>
          <span
            aria-hidden="true"
            className="mx-3 h-4 w-px rotate-[20deg] bg-(--bar) opacity-25"
          />
          <Link
            href={back.href}
            className="relative flex h-full items-center text-sm font-medium text-(--bar) transition-colors duration-200 after:absolute after:inset-y-0 after:-inset-x-2.5 hover:text-(--bar-accent) focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-(--bar-accent)"
          >
            {back.name}
          </Link>
        </>
      )}
      <SiteNav />
      {/* Phones have the menu button here, and the hero button right below */}
      <Link
        href="/#pricing"
        className="group relative ml-auto hidden h-full items-center gap-1.5 text-sm font-medium text-(--bar) transition-colors duration-200 after:absolute after:inset-y-0 after:-inset-x-3 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-(--bar-accent) md:flex"
      >
        {/* Same underline as the menu links: under the words only, on the guide line */}
        <span className="relative flex h-full items-center">
          Buy now
          <span
            aria-hidden="true"
            className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-(--bar-accent) opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100"
          />
        </span>
        <Chevron />
      </Link>
      <MobileMenu />
    </FollowingBar>
  );
}
