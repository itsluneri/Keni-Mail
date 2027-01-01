import { Fragment } from "react";
import { type Feature, FeatureIcon } from "@/components/FeatureIcon";
import {
  DarkLines,
  DASHED_DOWN,
  Rule,
  StackedRule,
} from "@/components/GuideLines";
import { COLUMN, Heading, Intro, PADDING, Text } from "@/components/Section";

const FEATURES: { icon: Feature; title: string; text: string }[] = [
  {
    icon: "accounts",
    title: "One window",
    text: "All your accounts side by side, each in its own tab.",
  },
  {
    icon: "unsubscribe",
    title: "Unsubscribe",
    text: "One click, and that newsletter is history.",
  },
  {
    icon: "domain",
    title: "Your own domain",
    text: "Works with Cloudflare, Fastmail and others.",
  },
  {
    icon: "ai",
    title: "Local AI",
    text: "Use Ollama, and the AI runs on your own computer.",
  },
  {
    icon: "undo",
    title: "Undo send",
    text: "Take a message back before it leaves.",
  },
  {
    icon: "later",
    title: "Send later",
    text: "Write at night, send in the morning.",
  },
  {
    icon: "search",
    title: "Search",
    text: "Find any mail by a name or a word.",
  },
  {
    icon: "snooze",
    title: "Snooze",
    text: "Hide an email until you have time for it.",
  },
  { icon: "star", title: "Stars", text: "Mark the ones you’ll need again." },
  { icon: "draft", title: "Drafts", text: "Stop halfway and finish later." },
  {
    icon: "file",
    title: "Attachments",
    text: "See right away which emails have files.",
  },
  {
    icon: "layout",
    title: "Tabs or sidebar",
    text: "Put your folders on top or on the side.",
  },
];

export function Features() {
  return (
    <section
      id="compose"
      data-bar="dark"
      className="on-dark relative pb-24 sm:pb-32"
    >
      <DarkLines />
      <Intro text="All of it is included. There’s no bigger plan to upgrade to.">
        <Heading lead="What you get">with Keni.</Heading>
      </Intro>
      <Rule columns={4} dark />
      {[FEATURES.slice(0, 4), FEATURES.slice(4, 8), FEATURES.slice(8)].map(
        (row) => (
          <div key={row[0].title}>
            <ul className={`${COLUMN} grid sm:grid-cols-2 lg:grid-cols-4`}>
              {row.map(({ icon, title, text }, i) => (
                <Fragment key={title}>
                  {i > 0 && (
                    <StackedRule
                      dark
                      className={i === 2 ? "sm:col-span-2" : "sm:hidden"}
                    />
                  )}
                  <li
                    id={icon === "search" ? "search" : undefined}
                    className={`${PADDING} flex gap-5 py-7 sm:block sm:py-10`}
                  >
                    <FeatureIcon name={icon} />
                    <div className="sm:mt-5">
                      <h3 className="font-medium text-white">{title}</h3>
                      <Text className="mt-1">{text}</Text>
                    </div>
                  </li>
                </Fragment>
              ))}
              {[1, 2, 3].map((i) => (
                <li
                  key={i}
                  aria-hidden="true"
                  className={`absolute inset-y-0 hidden w-px ${i === 2 ? "sm:block" : "lg:block"}`}
                  style={{ ...DASHED_DOWN, left: `${i * 25}%` }}
                />
              ))}
            </ul>
            <Rule columns={4} dark />
          </div>
        ),
      )}
      <p
        className={`${COLUMN} ${PADDING} py-6 text-center font-medium text-white`}
      >
        And much more
      </p>
      <Rule dark />
    </section>
  );
}
