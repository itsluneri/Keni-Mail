import { EVERYDAY } from "@/components/docs/content/everyday";
import { FURTHER, YOURS } from "@/components/docs/content/further";
import { START } from "@/components/docs/content/start";
import type { Doc } from "@/components/docs/parts";

// All pages of the docs besides the introduction, in the order somebody reads them. To add one,
// write it into one of these files. The list on the left, the search and the links at the end of
// each page follow by themselves.
export const GROUPS: { title: string; docs: Doc[] }[] = [
  { title: "Start here", docs: START },
  { title: "Every day", docs: EVERYDAY },
  { title: "Make it yours", docs: YOURS },
  { title: "Going further", docs: FURTHER },
];

export const ALL = GROUPS.flatMap(({ docs }) => docs);
