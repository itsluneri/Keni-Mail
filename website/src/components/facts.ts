import { dollars, INCLUDED, total } from "@/components/prices";

// What several pages need to know. Change it here and all of them follow.
export const FACTS = {
  // The lowest price: one license with what is included
  price: dollars(total(1, INCLUDED)),
  // The changelog and the blog post that announces Keni both have this day
  launch: "2027-01-04",
  site: "keni.app",
  email: "support@keni.app",
  // The code
  github: "https://github.com/itsluneri/Keni-Mail",
  refundEmail: "refund@keni.app",
  // Polar has to accept us first. Until then the buy button says "Coming soon", and the shop on the
  // server is closed anyway as long as it doesn't have its secrets.
  selling: false,
  // Who takes the payments, sends the receipts and hands out the license keys.
  seller: "Polar",
  sellerSite: "polar.sh",
  // Where this site is hosted
  host: "Cloudflare",
  hostPrivacy: "https://www.cloudflare.com/privacypolicy/",
  refundDays: 14,
  // How long the app works without a license. The same number is in the app, in src/shared/shop.ts
  trialDays: 3,
  updated: "1 January 2027",
};
