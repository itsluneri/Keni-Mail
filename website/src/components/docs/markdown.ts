import Link from "next/link";
import { Fragment, isValidElement, type ReactNode } from "react";
import { Keys, Systems, Tabs } from "@/components/docs/Keys";
import { type Doc, Note, Rows, Steps } from "@/components/docs/parts";
import { FACTS } from "@/components/facts";

// The docs as plain Markdown, for AI apps that want to read all of it at once: /llms-full.txt
type Props = Record<string, unknown> & { children?: ReactNode };

const whole = (href: string) =>
  /^[a-z]+:/.test(href) ? href : `https://${FACTS.site}${href}`;
const NAMES = { mac: "Mac", windows: "Windows", linux: "Linux" };

/** Words in one line. */
function line(node: ReactNode): string {
  return raw(node).replace(/\s+/g, " ").trim();
}

function raw(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return `${node}`;
  if (Array.isArray(node)) return node.map(raw).join("");
  if (!isValidElement<Props>(node)) return "";
  const { type, props } = node;
  const text = raw(props.children);
  if (type === Keys) return `\`${props.of}\``;
  if (type === Link || type === "a")
    return `[${text}](${whole(props.href as string)})`;
  if (type === "strong") return `**${text}**`;
  if (type === "em") return `*${text}*`;
  if (type === "s") return `~~${text}~~`;
  if (type === "code")
    return text.includes("`") ? `\`\` ${text} \`\`` : `\`${text}\``;
  return text;
}

/** Everything that stands below each other, with an empty line in between. */
function blocks(node: ReactNode): string[] {
  if (Array.isArray(node)) return node.flatMap(blocks);
  if (!isValidElement<Props>(node)) return line(node) ? [line(node)] : [];
  const { type, props } = node;
  if (type === Fragment || type === "div") return blocks(props.children);
  if (type === Steps)
    return [
      (props.children as ReactNode[])
        .map((step, i) => `${i + 1}. ${line(step)}`)
        .join("\n"),
    ];
  if (type === Note) return [`> ${line(props.children)}`];
  if (type === Rows)
    return [
      (props.of as [ReactNode, ReactNode][])
        .map(([name, text]) => `- ${line(name)}: ${line(text)}`)
        .join("\n"),
    ];
  if (type === Systems)
    return Object.entries(NAMES).flatMap(([system, name]) =>
      props[system]
        ? [`#### ${name}`, ...blocks(props[system] as ReactNode)]
        : [],
    );
  if (type === Tabs)
    return (props.of as { name: string; body: ReactNode }[]).flatMap(
      ({ name, body }) => [`#### ${name}`, ...blocks(body)],
    );
  return line(node) ? [line(node)] : [];
}

export const markdown = ({ slug, title, lead, sections }: Doc) =>
  [
    `## ${title}`,
    `Source: https://${FACTS.site}/docs/${slug}`,
    lead,
    ...sections.flatMap(({ title, body, shot }) => [
      `### ${title}`,
      ...blocks(body),
      ...(shot ? [`Picture: ${shot.alt}.`] : []),
    ]),
  ].join("\n\n");
