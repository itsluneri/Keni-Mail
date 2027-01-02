import { FACTS } from "@/components/facts";
import { INCLUDED } from "@/components/prices";

// How both texts for AI apps start, /llms.txt and /llms-full.txt
export const ABOUT = [
  "# Keni",
  `> Keni (Keni Mail) is a private mail app for Mac, Windows and Linux. It puts all accounts in one window and saves mail on the computer of whoever uses it. There is no Keni server. It costs from ${FACTS.price}, once, without a subscription, and can be tried for ${FACTS.trialDays} days.`,
  [
    `- Website: https://${FACTS.site}`,
    `- Download: https://${FACTS.site}/download`,
    `- Docs: https://${FACTS.site}/docs`,
    `- Changelog: https://${FACTS.site}/changelog`,
    `- Support: ${FACTS.email}`,
    `- One license: one person, ${INCLUDED} computers, more can be added`,
    "- Apps for iPhone and Android: coming, not there yet",
  ].join("\n"),
];
