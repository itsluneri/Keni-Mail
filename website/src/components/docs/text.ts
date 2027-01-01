import { isValidElement, type ReactNode } from "react";

// Everything somebody can read in a piece of a page, for the search. It looks into every part of an
// element, so words in tabs and tables are found too.
const SKIPPED = new Set(["className", "href", "src", "logo", "label", "wide"]);

export function textOf(node: ReactNode | object): string {
  if (typeof node === "string" || typeof node === "number") return `${node}`;
  if (!node || typeof node !== "object") return "";
  if (Array.isArray(node)) return node.map(textOf).join(" ");
  const parts = isValidElement<object>(node) ? node.props : node;
  return Object.entries(parts)
    .filter(([name]) => !SKIPPED.has(name))
    .map(([, part]) => textOf(part as ReactNode))
    .join(" ");
}

export const wordsOf = (node: ReactNode) =>
  textOf(node)
    .replace(/\s+/g, " ")
    .replace(/ ([.,:?!])/g, "$1")
    .trim();
