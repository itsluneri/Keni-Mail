import { FACTS } from "@/components/facts";
import type { MenuIconName } from "@/components/MenuIcon";

export type MenuItem = {
  label: string;
  text: string;
  href: string;
  icon: MenuIconName;
};

export type MenuSection = { label: string; href: string; items?: MenuItem[] };

// Also a column in the footer
export const RESOURCES: MenuItem[] = [
  {
    label: "Download",
    text: "Mac, Windows and Linux",
    href: "/download",
    icon: "download",
  },
  {
    label: "Docs",
    text: "How Keni works",
    href: "/docs",
    icon: "docs",
  },
  {
    label: "Blog",
    text: "News and stories",
    href: "/blog",
    icon: "blog",
  },
  {
    label: "Changelog",
    text: "What’s new in Keni",
    href: "/changelog",
    icon: "changelog",
  },
  {
    label: "GitHub",
    text: "Read the code",
    href: FACTS.github,
    icon: "github",
  },
];

export const MENU: MenuSection[] = [
  { label: "Features", href: "/#compose" },
  { label: "Privacy", href: "/#security" },
  {
    label: "Resources",
    href: "/#resources",
    items: RESOURCES,
  },
];
