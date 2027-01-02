import Link from "next/link";
import keys from "@/assets/docs/keys.webp";
import needs from "@/assets/docs/needs.webp";
import news from "@/assets/docs/news.webp";
import reading from "@/assets/docs/reading.webp";
import search from "@/assets/docs/search.webp";
import snooze from "@/assets/docs/snooze.webp";
import warning from "@/assets/docs/warning.webp";
import write from "@/assets/docs/write.webp";
import { Keys } from "@/components/docs/Keys";
import { type Doc, Note, Rows, Steps } from "@/components/docs/parts";

export const EVERYDAY: Doc[] = [
  {
    slug: "inbox",
    title: "Your inbox",
    lead: "How Keni sorts your mail, and how to get through it quickly.",
    search: {
      title: "How Keni sorts your inbox",
      description:
        "Keni sorts your inbox into important mail, news and notifications. How to read, answer and archive it, with the mouse or the keyboard.",
    },
    sections: [
      {
        id: "sorted",
        title: "Sorted for you",
        body: (
          <>
            <p>
              The <strong>Inbox</strong> has everything. Next to it, the same
              mail is sorted by what it is:
            </p>
            <Rows
              of={[
                ["Important", "Mail from people"],
                ["News", "Newsletters and offers"],
                [
                  "Notifications",
                  "Orders, parcels, sign-in codes and other messages from machines",
                ],
                ["Other", "Whatever fits nowhere else"],
              ]}
            />
            <p>
              If Keni gets a sender wrong, open the mail, click their name and
              choose <strong>Sort their mail</strong>. All of their mail goes
              there from then on.
            </p>
          </>
        ),
      },
      {
        id: "reading",
        title: "Read and answer",
        shot: {
          src: reading,
          alt: "An open conversation with the buttons Reply and Forward at the bottom",
        },
        body: (
          <>
            <p>
              A conversation is one mail in your list. Open it and the newest
              message is at the bottom, with <strong>Reply</strong> always in
              reach below it.
            </p>
            <Rows
              of={[
                [<Keys key="r" of="R" />, "Reply"],
                [<Keys key="a" of="A" />, "Reply to everyone"],
                [<Keys key="f" of="F" />, "Forward"],
                [<Keys key="j" of="J" />, "The next mail"],
                [<Keys key="k" of="K" />, "The one before"],
                [<Keys key="b" of="B" />, "Show your list next to the mail"],
                [<Keys key="e" of="Esc" />, "Back to your list"],
              ]}
            />
          </>
        ),
      },
      {
        id: "put-away",
        title: "Put it away",
        body: (
          <>
            <p>
              Point at a mail and its buttons appear, or right-click it for
              everything you can do with it.
            </p>
            <Rows
              of={[
                [
                  <Keys key="e" of="E" />,
                  "Archive. It leaves the inbox, and you still find it in Archive",
                ],
                [<Keys key="t" of="#" />, "Trash"],
                [<Keys key="s" of="S" />, "Star it"],
                [<Keys key="u" of="U" />, "Mark it as read or unread"],
                [
                  <Keys key="m" of="M" />,
                  "Mute. New answers to it skip the inbox",
                ],
                [<Keys key="z" of="Z" />, "Undo whatever you just did"],
              ]}
            />
          </>
        ),
      },
      {
        id: "several",
        title: "Several at once",
        body: (
          <p>
            Click the dot in front of a mail to select it, then hold the button
            and move down to select all on the way. <Keys of="X" /> selects the
            one you’re on, and <Keys of="Ctrl A" /> all of them. Then archive,
            star or move them together.
          </p>
        ),
      },
      {
        id: "files",
        title: "Files and invitations",
        body: (
          <>
            <p>
              Pictures, PDFs and text files open right inside Keni.{" "}
              <strong>Save all</strong> puts every file of a mail into your
              downloads.
            </p>
            <p>
              An invitation shows its day and time, with <strong>Accept</strong>
              , <strong>Maybe</strong> and <strong>Decline</strong>. Your answer
              goes to the person who invited you, and{" "}
              <strong>Add to calendar</strong> opens it in your calendar app.
            </p>
            <p>
              To print a mail or save it as a PDF, press <Keys of="Ctrl P" />.
            </p>
          </>
        ),
      },
    ],
  },
  {
    slug: "writing",
    title: "Writing and sending",
    lead: "Write, send it later, or take it back when it’s already gone.",
    search: {
      title: "Undo send, send later and email templates",
      description:
        "How to write email in Keni: take back what you just sent, send it later, use templates, and format text while you type.",
    },
    sections: [
      {
        id: "write",
        title: "Write a mail",
        shot: {
          src: write,
          alt: "Writing a mail, with the send button, send later and the other tools below",
        },
        body: (
          <p>
            Press <Keys of="C" /> or click <strong>Write</strong>. Type a few
            letters of a name and Keni knows the address.{" "}
            <Keys of="Ctrl Enter" /> sends it. If you close it before that, it’s
            kept in <strong>Drafts</strong>.
          </p>
        ),
      },
      {
        id: "take-back",
        title: "Take it back",
        body: (
          <p>
            For a few seconds after sending you can change your mind: click{" "}
            <strong>Undo</strong> or press <Keys of="Z" />, and your mail is
            open again. Usually that’s 6 seconds. In{" "}
            <strong>Settings, Mail</strong> you can make it 15 or 30.
          </p>
        ),
      },
      {
        id: "later",
        title: "Send it later",
        body: (
          <>
            <p>
              The button next to <strong>Send</strong> lets you pick when: in an
              hour, this evening, tomorrow, next week, or any other day and
              time.
            </p>
            <Note>
              Keni sends it itself, so your computer has to be on and Keni
              running. If it wasn’t, the mail leaves as soon as you start Keni
              again.
            </Note>
          </>
        ),
      },
      {
        id: "formatting",
        title: "Make it look nice",
        body: (
          <>
            <p>
              Select some words and use the <strong>Text style</strong> button,
              or just type these signs. They turn into the real thing while you
              write, and the other person gets a normal mail.
            </p>
            <Rows
              of={[
                [<code key="b">**bold**</code>, <strong key="x">bold</strong>],
                [<code key="i">*italic*</code>, <em key="x">italic</em>],
                [<code key="s">~~gone~~</code>, <s key="x">gone</s>],
                [<code key="h"># </code>, "A heading"],
                [
                  <code key="l">- </code>,
                  <>
                    A list. With <code>1. </code> it has numbers
                  </>,
                ],
                [<code key="q">&gt; </code>, "A quote"],
                [<code key="c">`code`</code>, <code key="x">code</code>],
              ]}
            />
          </>
        ),
      },
      {
        id: "templates",
        title: "Templates",
        body: (
          <>
            <p>
              For mail you write again and again. Write it once, click the
              clipboard button and choose{" "}
              <strong>Save this as a template</strong>. Next time it’s one click
              away.
            </p>
            <p>
              <code>{"{name}"}</code> in a template becomes the first name of
              the person you write to. You change or delete templates in{" "}
              <strong>Settings, Mail, Templates</strong>.
            </p>
          </>
        ),
      },
      {
        id: "copies",
        title: "Cc and Bcc",
        body: (
          <p>
            <strong>Cc</strong> sends somebody a copy, and everyone can see
            that. <strong>Bcc</strong> sends a copy that nobody else knows
            about.
          </p>
        ),
      },
    ],
  },
  {
    slug: "search",
    title: "Search",
    lead: "Every mail is on your computer, so you find it right away, also without internet.",
    search: {
      title: "Search all your email, even offline",
      description:
        "Find any email by person, date, file or exact words. Your mail is on your computer, so the search also works without internet.",
    },
    sections: [
      {
        id: "find",
        title: "Find a mail",
        shot: {
          src: search,
          alt: "The search, with filters like Unread, With files and From someone",
        },
        body: (
          <p>
            Press <Keys of="/" /> and type any words that were in it. Keni looks
            through everything except Spam and Trash. Below the field you can
            narrow it down, for example to mail from one person, with files, or
            after a certain day. You can use several of these at once.
          </p>
        ),
      },
      {
        id: "exact",
        title: "Be exact",
        body: (
          <>
            <p>You can also type these yourself, and mix them with words:</p>
            <Rows
              wide
              of={[
                [<code key="1">from:ida</code>, "Mail from somebody"],
                [<code key="2">to:team</code>, "Mail to somebody"],
                [
                  <code key="3">subject:invoice</code>,
                  "With this word in the subject",
                ],
                [<code key="4">has:attachment</code>, "With files"],
                [
                  <code key="5">filename:pdf</code>,
                  "With a file that’s called like that",
                ],
                [
                  <code key="6">is:unread</code>,
                  <>
                    Unread. <code>is:starred</code> finds the starred ones
                  </>,
                ],
                [
                  <code key="7">after:2026-01-31</code>,
                  <>
                    After that day. <code>before:</code> works the same way
                  </>,
                ],
                [
                  <code key="8">after:7d</code>,
                  <>
                    From the last 7 days. Also <code>2w</code>, <code>3m</code>{" "}
                    or <code>1y</code>
                  </>,
                ],
                [
                  <code key="9">larger:5mb</code>,
                  <>
                    Big ones. <code>smaller:</code> finds the others
                  </>,
                ],
                [
                  <code key="10">&quot;exact words&quot;</code>,
                  "Exactly these words, in this order",
                ],
              ]}
            />
          </>
        ),
      },
      {
        id: "person",
        title: "Everything from one person",
        body: (
          <p>
            Open a mail, click the name of the sender and choose{" "}
            <strong>See all their mail</strong>. Below a mail you also see the
            last ones from the same person.
          </p>
        ),
      },
    ],
  },
  {
    slug: "snooze",
    title: "Snooze and reminders",
    lead: "Let mail come back when you need it, and never forget an answer.",
    search: {
      title: "Snooze email and get reminders",
      description:
        "Let an email come back when you need it, see who still waits for your answer, and get a reminder when nobody replies to you.",
    },
    sections: [
      {
        id: "snooze",
        title: "Snooze a mail",
        shot: {
          src: snooze,
          alt: "The snooze menu: in an hour, this evening, tomorrow, next week or any other day",
        },
        body: (
          <p>
            Press <Keys of="H" /> and pick when you want to see it again. Until
            then it leaves your inbox and waits in <strong>Snoozed</strong>.
            Then it comes back to the top, as if it were new.
          </p>
        ),
      },
      {
        id: "needs-you",
        title: "Needs you",
        shot: {
          src: needs,
          alt: "The mailbox Needs you, with every mail that waits for an answer",
        },
        body: (
          <>
            <p>
              This mailbox collects the mail that wants something from you, so
              nothing gets lost between all the other things. It’s in the{" "}
              <strong>•••</strong> menu. It has up to three parts:
            </p>
            <Rows
              wide
              of={[
                ["Waits for you", "Somebody asked you something"],
                [
                  "Nobody has answered",
                  "You asked something and heard nothing back",
                ],
                ["You’re waiting", "You want to know if an answer comes"],
              ]}
            />
            <p>
              Press <Keys of="D" /> when you’re done with one. It stays in your
              inbox, and comes back here if the person writes again. Keni works
              this out on your computer, without AI.
            </p>
          </>
        ),
      },
      {
        id: "nobody-answers",
        title: "When nobody answers",
        body: (
          <>
            <p>
              If you ask somebody something and hear nothing for 3 days, your
              mail comes back with a friendly reminder that’s ready to send. In{" "}
              <strong>Settings, Mail</strong> you can make it 2 or 7 days, or
              turn it off.
            </p>
            <p>
              For a single mail, press <Keys of="W" /> and pick a day yourself.
              Keni only looks at whether an answer came. It can’t see if
              somebody opened your mail, because that would mean tracking them.
            </p>
          </>
        ),
      },
      {
        id: "stars",
        title: "Stars",
        body: (
          <p>
            Press <Keys of="S" /> for mail you want to find again quickly. All
            of them are in <strong>Starred</strong>, and your other mail apps
            show the same stars.
          </p>
        ),
      },
    ],
  },
  {
    slug: "newsletters",
    title: "Newsletters",
    lead: "They have their own mailbox, and leaving takes one click.",
    search: {
      title: "Unsubscribe from newsletters in one click",
      description:
        "See everybody who sends you newsletters and unsubscribe with one click. The ones you like stay in a mailbox of their own.",
    },
    sections: [
      {
        id: "leave",
        title: "Leave one",
        body: (
          <p>
            Open a newsletter and click <strong>Unsubscribe</strong> next to the
            sender. Keni does the rest, you don’t have to fill in anything on
            their website. If a sender only allows that on their own page, Keni
            opens it for you.
          </p>
        ),
      },
      {
        id: "clean-up",
        title: "Clean up all of them",
        shot: {
          src: news,
          alt: "The mailbox News, with every sender of newsletters and a button to unsubscribe",
        },
        body: (
          <Steps>
            {[
              <>
                Open <strong>News</strong>.
              </>,
              <>
                Click <strong>Clean up</strong>. You see everybody who sends you
                newsletters, and how many.
              </>,
              <>
                Click <strong>Unsubscribe</strong> next to the ones you’re tired
                of.
              </>,
            ]}
          </Steps>
        ),
      },
      {
        id: "keep",
        title: "The ones you like",
        body: (
          <p>
            If you never want to miss one, click the name of its sender, then{" "}
            <strong>Sort their mail</strong> and{" "}
            <strong>Always in Important</strong>.
          </p>
        ),
      },
      {
        id: "block",
        title: "If they don’t stop",
        body: (
          <p>
            Click the name of the sender and choose <strong>Block</strong>. All
            their mail goes straight to Spam. You can take that back in{" "}
            <strong>Settings, Mail, Rules and blocked senders</strong>.
          </p>
        ),
      },
    ],
  },
  {
    slug: "spam",
    title: "Spam and scams",
    lead: "Keni looks at every mail before you do, and tells you when something’s wrong.",
    search: {
      title: "Spam, scam and phishing warnings",
      description:
        "Keni warns you about scam emails, like false names or links that lead somewhere else, and shows you why before you see the mail.",
    },
    sections: [
      {
        id: "warning",
        title: "When Keni warns you",
        shot: {
          src: warning,
          alt: "A warning: this isn’t the Marek Dvorak you know, the mail came from another address",
        },
        body: (
          <>
            <p>
              A red shield in the list means: be careful. Open the mail, and you
              see why before you see the mail itself. For example because
              somebody uses the name of a person you know, or a link leads
              somewhere else than it says.
            </p>
            <Rows
              wide
              of={[
                ["Move to Spam", "Away with it. Keni learns from that"],
                ["It’s fine", "You know better, and the warning goes away"],
                ["Show the mail", "Have a look first"],
              ]}
            />
          </>
        ),
      },
      {
        id: "spam-box",
        title: "Obvious spam",
        body: (
          <>
            <p>
              What is clearly spam goes to <strong>Spam</strong> right away.
              Mail from people you’ve written to is never moved there.
            </p>
            <p>
              Press <Keys of="!" /> to mark something as spam yourself. If a
              good mail landed there, move it back to the inbox. Keni remembers
              both.
            </p>
            <p>
              In <strong>Settings, Mail</strong> you decide whether obvious spam
              is moved, only gets a warning, or is left alone.
            </p>
          </>
        ),
      },
      {
        id: "pictures",
        title: "Pictures in mail",
        body: (
          <p>
            Keni shows them right away, except in mail that looks dangerous. But
            many newsletters load a tiny hidden picture to find out when and
            where you read them. If you don’t want that, turn off{" "}
            <strong>Load pictures</strong> in <strong>Settings, Mail</strong>.
            Then you show them with one click, or always for senders you trust.
          </p>
        ),
      },
      {
        id: "links",
        title: "Links and files",
        body: (
          <p>
            Point at a link and you see where it really goes. If the text names
            another website than the link, Keni asks before it opens. Files that
            could start a program are never opened from inside Keni.
          </p>
        ),
      },
    ],
  },
  {
    slug: "shortcuts",
    title: "Shortcuts",
    lead: "Every key on one page. You can change all of them.",
    search: {
      title: "Keyboard shortcuts for Mac, Windows and Linux",
      description:
        "Every keyboard shortcut in Keni on one page, for reading, writing, sorting and searching email. You can change all of them.",
    },
    sections: [
      {
        id: "everywhere",
        title: "Everywhere",
        body: (
          <Rows
            of={[
              [<Keys key="1" of="Ctrl K" />, "Do anything"],
              [<Keys key="2" of="C" />, "Write a mail"],
              [<Keys key="3" of="/" />, "Search"],
              [<Keys key="4" of="Ctrl J" />, "Ask AI"],
              [<Keys key="5" of="Z" />, "Undo, also a sent mail"],
              [<Keys key="6" of="Ctrl ," />, "Settings"],
              [<Keys key="7" of="?" />, "This list, inside the app"],
              [
                <span key="8">
                  <Keys of="1" /> to <Keys of="9" />
                </span>,
                "Go to a mailbox, in your order",
              ],
              [
                <span key="9">
                  <Keys of="Ctrl 1" /> to <Keys of="Ctrl 9" />
                </span>,
                "Go to an account",
              ],
            ]}
          />
        ),
      },
      {
        id: "list",
        title: "In the list",
        body: (
          <Rows
            of={[
              [
                <span key="1">
                  <Keys of="J" /> <Keys of="K" />
                </span>,
                "Next and previous mail. The arrows work too",
              ],
              [<Keys key="2" of="Enter" />, "Open"],
              [<Keys key="3" of="X" />, "Select"],
              [<Keys key="4" of="Ctrl A" />, "Select all"],
              [<Keys key="5" of="Shift U" />, "Mark all as read"],
              [<Keys key="6" of="Esc" />, "Let go of everything you selected"],
            ]}
          />
        ),
      },
      {
        id: "mail",
        title: "With a mail",
        body: (
          <Rows
            of={[
              [<Keys key="1" of="R" />, "Reply"],
              [<Keys key="2" of="A" />, "Reply all"],
              [<Keys key="3" of="F" />, "Forward"],
              [<Keys key="4" of="I" />, "Let the AI suggest a reply"],
              [<Keys key="5" of="E" />, "Archive, or bring it back"],
              [<Keys key="6" of="#" />, "Trash"],
              [<Keys key="7" of="!" />, "Spam"],
              [<Keys key="8" of="H" />, "Snooze"],
              [<Keys key="9" of="S" />, "Star"],
              [<Keys key="10" of="U" />, "Read or unread"],
              [<Keys key="11" of="V" />, "Move to a mailbox or folder"],
              [<Keys key="12" of="L" />, "Label"],
              [<Keys key="13" of="D" />, "Done, for “Needs you”"],
              [<Keys key="14" of="M" />, "Mute"],
              [<Keys key="15" of="W" />, "Wait for an answer"],
              [<Keys key="16" of="B" />, "Show the list next to the mail"],
              [<Keys key="17" of="Shift O" />, "Open in its own window"],
              [<Keys key="18" of="Ctrl P" />, "Print"],
            ]}
          />
        ),
      },
      {
        id: "writing",
        title: "While you write",
        body: (
          <Rows
            of={[
              [<Keys key="1" of="Ctrl Enter" />, "Send"],
              [<Keys key="2" of="Ctrl B" />, "Bold"],
              [<Keys key="3" of="Ctrl I" />, "Italic"],
              [<Keys key="4" of="Ctrl U" />, "Underline"],
              [<Keys key="5" of="Esc" />, "Close it and keep the draft"],
            ]}
          />
        ),
      },
      {
        id: "change",
        title: "Use other keys",
        shot: {
          src: keys,
          alt: "The page Shortcuts in the settings, where every key can be changed",
        },
        body: (
          <p>
            Open <strong>Settings, Shortcuts</strong>, click a key and press a
            new one. If something else has it already, you can swap the two.{" "}
            <Keys of="Backspace" /> takes a key away. Changing a lot? Everything
            goes back to normal with one button at the end of the page. More
            ways to get around are in the{" "}
            <Link href="/docs/tour">quick tour</Link>.
          </p>
        ),
      },
    ],
  },
];
