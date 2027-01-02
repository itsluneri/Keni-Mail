import { Fragment, type ReactNode } from "react";
import { DarkLines, DASHED_DOWN, Rule } from "@/components/GuideLines";
import { FACTS } from "@/components/facts";
import { COLUMN, Heading, PADDING } from "@/components/Section";

const QUESTIONS: { question: string; answer: ReactNode }[] = [
  {
    question: "Will my email work with it?",
    answer:
      "Almost certainly. Gmail, Outlook, iCloud, Proton, GMX and WEB.DE are ready to pick, and for most others you just type in your address.",
  },
  {
    question: "What does it run on?",
    answer:
      "Windows and Android right now. Mac and Linux come next, and iPhone after that. Every license covers two computers and one phone, and you can add more computers.",
  },
  {
    question: `Is it really just ${FACTS.price}?`,
    answer:
      "Yep, for one person with two computers and a phone. You pay once, and there’s no subscription.",
  },
  {
    question: "Can I try it first?",
    answer: `Yes. Download it, and everything works for ${FACTS.trialDays} days. You don’t need a card, and nothing is charged when they’re over.`,
  },
  {
    question: "Can you see my emails?",
    answer:
      "We can’t. They’re saved on your computer, and we never get a copy.",
  },
  {
    question: "I have three inboxes. Is that a problem?",
    answer:
      "Not at all, that’s what Keni is for. Every account gets its own tab, and there’s one list with everything in it.",
  },
  {
    question: "Can I bring my own domain?",
    answer:
      "Sure. If it’s at Cloudflare, it can pass your mail on to an account you already have, for free. Or you get a real mailbox for it at Spacemail, Fastmail, Migadu or Resend.",
  },
  {
    question: "How do I get rid of newsletters?",
    answer:
      "Click Unsubscribe, and you’re off the list. The ones you like get their own folder.",
  },
  {
    question: "I hit send too early. Now what?",
    answer:
      "Click Undo or press Z. You have a few seconds before the email really leaves.",
  },
  {
    question: "What if I don’t like it?",
    answer: (
      <>
        You get your money back within {FACTS.refundDays} days, as long as you
        haven’t used your license key. If you already have, write to{" "}
        <a
          href={`mailto:${FACTS.refundEmail}`}
          className="rounded-sm text-white underline decoration-white/30 underline-offset-3 transition-colors duration-200 hover:decoration-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {FACTS.refundEmail}
        </a>{" "}
        and we’ll see what we can do.
      </>
    ),
  },
];

// The guide lines hold the questions, one per row. Opening one closes the others.
export function Questions() {
  return (
    <section
      id="questions"
      data-bar="dark"
      className="on-dark relative -scroll-mt-12 py-20 sm:py-24"
    >
      <DarkLines />
      <Rule columns={2} dark />
      <div className={`${COLUMN} grid lg:grid-cols-2`}>
        <div className={`${PADDING} py-10 sm:py-12`}>
          <Heading lead="Still wondering">about something?</Heading>
        </div>
        <div className="-mx-5 sm:-mx-10 lg:hidden">
          <Rule dark />
        </div>
        {/* Its left edge is the upright line, like the outer lines are the edges of the page */}
        <div className="relative lg:-ml-px">
          <span
            aria-hidden="true"
            className="absolute inset-y-0 left-0 w-px max-lg:hidden"
            style={DASHED_DOWN}
          />
          {QUESTIONS.map(({ question, answer }, i) => (
            <Fragment key={question}>
              {i > 0 && <Rule dark inside />}
              <details
                name="questions"
                className="fold-out group relative pb-2 transition-colors duration-200 hover:bg-white/4 has-[summary:focus-visible]:outline-2 has-[summary:focus-visible]:-outline-offset-6 has-[summary:focus-visible]:outline-white"
              >
                {/* The answer moves up a little towards its question, so the row keeps those 8px
                    below the question. While closed, they open it too. */}
                <summary
                  className={`${PADDING} flex cursor-pointer list-none items-center justify-between gap-4 pt-5.5 pb-3.5 font-medium text-white outline-none after:absolute after:inset-0 group-open:after:hidden lg:px-8 [&::-webkit-details-marker]:hidden`}
                >
                  <h3 className="text-balance">{question}</h3>
                  <span
                    aria-hidden="true"
                    className="grid size-6 shrink-0 place-items-center rounded-md bg-white/8 text-[#c9cad1]"
                  >
                    <svg
                      viewBox="0 0 12 12"
                      className="size-3 stroke-current stroke-[1.25] transition-[rotate] duration-200 group-open:rotate-45"
                      strokeLinecap="round"
                    >
                      <path d="M6 1.5v9M1.5 6h9" />
                    </svg>
                  </span>
                </summary>
                <p
                  className={`${PADDING} pb-4 text-pretty text-[#a3a5af] sm:pr-22 lg:pr-18 lg:pl-8`}
                >
                  {answer}
                </p>
              </details>
            </Fragment>
          ))}
        </div>
      </div>
      <Rule columns={2} dark />
    </section>
  );
}
