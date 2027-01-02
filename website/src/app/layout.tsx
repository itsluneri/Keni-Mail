import type { Metadata } from "next";
import { Inter } from "next/font/google";
import Script from "next/script";
import { FACTS } from "@/components/facts";
import { SHARED } from "@/components/metadata";
import { SmoothLinks } from "@/components/SmoothLinks";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// What search engines and shared links show. Search results say what Keni is in the words people
// search for, and shared links say it nicer. Every page has its own title and description, and the
// rest comes from here. The picture is opengraph-image.jpg; the blog has one of its own.
export const metadata: Metadata = {
  metadataBase: new URL(`https://${FACTS.site}`),
  title: {
    default: "Keni: Private email app for Mac, Windows and Linux",
    template: "%s | Keni",
  },
  description: `Keni is a private email client for Mac, Windows and Linux. All your accounts in one window, your mail stays on your computer, and it’s ${FACTS.price} once.`,
  applicationName: "Keni",
  alternates: { canonical: "./" },
  openGraph: {
    ...SHARED,
    type: "website",
    title: "The private mail app that quiets your inbox",
    description: `All your accounts in one window, and your mail stays on your computer. No subscription, just ${FACTS.price} once. For Mac, Windows and Linux.`,
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        {children}
        <SmoothLinks />
        {/* Counts visits, without cookies. Kobbe counts localhost too, so it stays off there */}
        {process.env.NODE_ENV === "production" && (
          <Script
            id="kobbe-tracker"
            src="https://app.kobbe.io/tracker.js"
            data-token="5a08fac1.DrZBkP-dih-mC2l63VovH2UHs8aI4-sc"
          />
        )}
      </body>
    </html>
  );
}
