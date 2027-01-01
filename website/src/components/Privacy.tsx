import { Fragment } from "react";
import { CardReader, Laptop, Server } from "@/components/drawings/Privacy";
import { FACTS } from "@/components/facts";
import { Rule, StackedRule } from "@/components/GuideLines";
import { COLUMN, Heading, Intro, PADDING, Text } from "@/components/Section";

const POINTS = [
  {
    drawing: <Laptop />,
    title: "Saved on your computer",
    text: "Every message is kept on your own disk, not in a cloud.",
  },
  {
    drawing: <Server />,
    title: "Nothing on a server",
    text: "We don’t keep a copy, so there’s nothing to read, sell or lose.",
  },
  {
    drawing: <CardReader />,
    title: "Paid for once",
    text: `You pay for the app, from ${FACTS.price}. That’s how we make money, not with your data.`,
  },
];

export function Privacy() {
  return (
    <section id="security">
      <Intro text="What’s in your inbox is your business, so we built Keni to stay out of it.">
        <Heading lead="Private by default,">runs on your device.</Heading>
      </Intro>
      <Rule columns={3} />
      <ul
        className={`${COLUMN} grid divide-sheet-line lg:grid-cols-3 lg:divide-x`}
      >
        {POINTS.map(({ drawing, title, text }, i) => (
          <Fragment key={title}>
            {i > 0 && <StackedRule />}
            <li
              className={`cell ${PADDING} pt-12 pb-10 md:max-lg:grid md:max-lg:grid-cols-2 md:max-lg:items-center md:max-lg:gap-12 md:max-lg:py-12 lg:pt-10 lg:pb-14`}
            >
              <div className="relative mb-8 flex justify-center max-md:*:w-60 md:max-lg:mb-0 lg:mb-12 lg:h-68 lg:items-end xl:h-84">
                <span
                  aria-hidden="true"
                  className="floor -inset-x-5! -inset-y-8! w-auto! sm:-inset-x-12!"
                />
                {drawing}
              </div>
              <div>
                <h3 className="text-lg font-medium text-black">{title}</h3>
                <Text className="mt-1.5">{text}</Text>
              </div>
            </li>
          </Fragment>
        ))}
      </ul>
      <Rule columns={3} />
    </section>
  );
}
