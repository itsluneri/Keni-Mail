import Link from "next/link";
import apps from "@/assets/docs/apps.webp";
import mail from "@/assets/docs/mail.webp";
import side from "@/assets/docs/side.webp";
import view from "@/assets/docs/view.webp";
import { Keys, Systems } from "@/components/docs/Keys";
import { type Doc, Note, Rows, Steps } from "@/components/docs/parts";
import { FACTS } from "@/components/facts";

export const YOURS: Doc[] = [
  {
    slug: "look",
    title: "How it looks",
    lead: "Show what you need, hide the rest.",
    search: {
      title: "Change how your inbox looks",
      description:
        "Put your mailboxes on top or on the side, choose what the list shows, and bring accounts and mailboxes into your own order.",
    },
    sections: [
      {
        id: "side",
        title: "Mailboxes on top or on the side",
        shot: {
          src: side,
          alt: "Keni with all mailboxes and folders on the left side",
        },
        body: (
          <p>
            On top there’s more room for your mail, on the side you see all your
            mailboxes and folders at once. You switch in{" "}
            <strong>Settings, View</strong>, or press <Keys of="Ctrl K" /> and
            type “mailboxes”.
          </p>
        ),
      },
      {
        id: "list",
        title: "What you see in the list",
        shot: {
          src: view,
          alt: "The page View in the settings, with a few mails that show every change",
        },
        body: (
          <p>
            In <strong>Settings, View</strong> you can turn off headings like
            “Today”, logos, the names of files and the preview of the text. The
            three mails on top of that page show you right away what changes.
            The most important ones are also behind the button with the sliders,
            next to the search. There you sort your list too: by date, unread,
            starred, files or sender.
          </p>
        ),
      },
      {
        id: "order",
        title: "Your order",
        body: (
          <p>
            Drag mailboxes and accounts to where you want them. Right-click a
            mailbox to hide it, then it’s in the <strong>•••</strong> menu. You
            can also drag a mailbox out of that menu into the row.
          </p>
        ),
      },
      {
        id: "numbers",
        title: "Numbers",
        body: (
          <p>
            The small numbers say how much is waiting. In{" "}
            <strong>Settings, View</strong> you can show them only where it
            matters, everywhere, or not at all.
          </p>
        ),
      },
    ],
  },
  {
    slug: "organize",
    title: "Folders, labels and rules",
    lead: "Let your mail put itself away.",
    search: {
      title: "Email folders, labels and rules",
      description:
        "Sort your email with folders, labels and rules. Keni can move, label, star or mark new mail as read by itself.",
    },
    sections: [
      {
        id: "folders",
        title: "Folders",
        body: (
          <p>
            Press <Keys of="V" /> on a mail to move it, and choose{" "}
            <strong>New folder</strong> if you need one. They are real folders
            at your provider, so your phone and your other mail apps show them
            too. You rename, color or delete them in{" "}
            <strong>Settings, Mail, Folders</strong>. The mail in a deleted
            folder isn’t lost, it moves to Archive.
          </p>
        ),
      },
      {
        id: "labels",
        title: "Labels",
        body: (
          <>
            <p>
              A label says what a mail is about, without moving it. Delivery,
              Order, Bill, Travel, Meeting and Sign-in are set by themselves.
            </p>
            <p>
              Press <Keys of="L" /> to change one. Mail from the same sender
              gets it from then on. You make your own in{" "}
              <strong>Settings, Mail, Labels</strong>. Click the dot in front of
              one to give it another color or an icon.
            </p>
          </>
        ),
      },
      {
        id: "rules",
        title: "Rules",
        shot: {
          src: mail,
          alt: "The page Mail in the settings, with labels, folders and rules",
        },
        body: (
          <>
            <p>
              A rule does something with every new mail that fits, like putting
              all invoices into one folder.
            </p>
            <Steps>
              {[
                <>
                  Open{" "}
                  <strong>Settings, Mail, Rules and blocked senders</strong> and
                  choose <strong>New rule</strong>.
                </>,
                <>
                  Say which mail you mean: who it’s from, or words in the
                  subject. A comma means “or”, and <code>@shop.com</code> is
                  everybody there.
                </>,
                <>
                  Choose what happens: move it, label it, star it or mark it as
                  read.
                </>,
              ]}
            </Steps>
            <p>
              It’s even quicker from a mail: click the name of the sender and
              choose <strong>Make a rule</strong>.
            </p>
            <Note>
              Rules run on your computer, so they work while Keni runs.
            </Note>
          </>
        ),
      },
    ],
  },
  {
    slug: "addresses",
    title: "Names and signatures",
    lead: "What people see when you write to them, and what they get while you’re away.",
    search: {
      title: "Signatures, aliases and out of office replies",
      description:
        "Set a name and signature for every account, write from more than one address, and turn on an out of office reply.",
    },
    sections: [
      {
        id: "name",
        title: "Your name and signature",
        body: (
          <p>
            Open <strong>Settings, Accounts</strong> and click an account. Your
            name is shown on all mail you send from it, and the signature is
            added below. Every account has its own.
          </p>
        ),
      },
      {
        id: "others",
        title: "More than one address",
        body: (
          <>
            <p>
              If mail to <code>info@</code> and <code>hello@</code> lands in the
              same account, add them there under{" "}
              <strong>Other addresses</strong>. Then you can pick one next to{" "}
              <strong>From</strong> when you write, and answers go out from the
              address somebody wrote to.
            </p>
            <Note>
              Your provider has to allow that. In Gmail, add the address in its
              own settings under “Send mail as” first.
            </Note>
          </>
        ),
      },
      {
        id: "away",
        title: "Out of office",
        body: (
          <>
            <p>
              Also in the settings of an account. Write what people should know,
              pick your last day, and turn it on. Everybody who writes to you
              gets your answer once. Newsletters and machines don’t.
            </p>
            <Note>
              Keni sends these answers itself, so leave your computer and Keni
              running while you’re away.
            </Note>
          </>
        ),
      },
    ],
  },
  {
    slug: "notifications",
    title: "Notifications",
    lead: "Only hear about what matters, also when the window is closed.",
    search: {
      title: "Choose your email notifications",
      description:
        "Choose which email Keni tells you about and which makes a sound, and keep it running after you close the window.",
    },
    sections: [
      {
        id: "which",
        title: "What you hear about",
        body: (
          <p>
            In <strong>Settings, General</strong> you choose whether Keni tells
            you about important mail, all mail or nothing. Newsletters never
            interrupt you, whatever you choose. With <strong>Try it</strong> you
            see one right away.
          </p>
        ),
      },
      {
        id: "sound",
        title: "Which mail makes a sound",
        body: (
          <p>
            Next to <strong>With a sound</strong>, pick{" "}
            <strong>Only some</strong> and enter who you want to hear, or{" "}
            <strong>All but some</strong> and enter who should stay silent. That
            can be an address, a whole domain like <code>@shop.com</code>, or
            one of your own addresses.
          </p>
        ),
      },
      {
        id: "background",
        title: "Keep it running",
        body: (
          <>
            <p>
              Keni can still get your mail after you close its window. Snoozed
              mail comes back on time, and mail you planned goes out.
            </p>
            <Systems
              windows={
                <p>
                  Turn on <strong>Keep running when closed</strong> in{" "}
                  <strong>Settings, General</strong>. You find Keni next to the
                  clock then. Right-click its icon to quit it.
                </p>
              }
              mac={
                <p>
                  A Mac does that by itself, and you find Keni in the Dock.
                  Press <Keys of="Ctrl Q" /> to quit it.
                </p>
              }
            />
          </>
        ),
      },
      {
        id: "start",
        title: "Start with your computer",
        body: (
          <p>
            Turn on <strong>Start with the computer</strong>, and your mail is
            there before you are.{" "}
            <strong>Open email links with Keni Mail</strong> makes Keni the app
            for every email address you click on a website.
          </p>
        ),
      },
      {
        id: "nothing",
        title: "If nothing shows up",
        body: (
          <p>
            Your computer can hold notifications back. Check that Keni Mail is
            allowed in the notification settings of your system, and that
            nothing like “Do not disturb” is on.
          </p>
        ),
      },
    ],
  },
];

export const FURTHER: Doc[] = [
  {
    slug: "domain",
    title: "Your own domain",
    lead: "An address like hello@your-name.com, with or without a mailbox.",
    search: {
      title: "Use your own domain for email",
      description:
        "Use an email address at your own domain in Keni, make a new one with Cloudflare, or get a real mailbox for it.",
    },
    sections: [
      {
        id: "have",
        title: "You have an address already",
        body: (
          <p>
            Then it’s an{" "}
            <Link href="/docs/accounts">account like any other</Link>. Type the
            address and the password of its mailbox, and Keni finds the servers.
          </p>
        ),
      },
      {
        id: "cloudflare",
        title: "Make one with Cloudflare",
        body: (
          <>
            <p>
              If your domain is at Cloudflare, Keni can make new addresses for
              you. Their mail lands in an account you already have.
            </p>
            <Steps>
              {[
                <>
                  Click the plus next to your accounts and choose{" "}
                  <strong>Make a new address</strong>.
                </>,
                <>
                  Type the address you want and pick Cloudflare. If you have
                  their paid plan, pick <strong>Get and write mail</strong>.
                  With several accounts, choose which one keeps its mail.
                </>,
                <>
                  Press <strong>Connect Cloudflare</strong> and sign in there.
                  If Keni asks for a key instead, it shows you how to get one.
                </>,
                <>
                  The first time, Cloudflare sends that account a mail with a
                  link. Click it, and your address works. It gets its own tab on
                  top, and you can pick it as <strong>From</strong>.
                </>,
              ]}
            </Steps>
            <Note>
              Getting mail is free. To write to others from the new address,
              Cloudflare wants its paid plan, $5 a month. To try your address,
              write to it from another account, because Gmail hides mail you
              send to yourself. With a new domain the first mails often end up
              in Spam. Keni tells you on top of the tab, and{" "}
              <strong>Not spam</strong> helps your provider to learn.
            </Note>
          </>
        ),
      },
      {
        id: "mailbox",
        title: "Get a real mailbox",
        body: (
          <>
            <p>
              For an address with its own mailbox you need a mail provider.
              These all work well with Keni:
            </p>
            <Rows
              of={[
                [
                  <a key="1" href="https://www.fastmail.com">
                    Fastmail
                  </a>,
                  "Complete and reliable, with a calendar",
                ],
                [
                  <a key="2" href="https://migadu.com">
                    Migadu
                  </a>,
                  "As many addresses as you like for one price",
                ],
                [
                  <a key="3" href="https://www.spacemail.com">
                    Spacemail
                  </a>,
                  "Simple mailboxes for your domain",
                ],
                [
                  <a key="4" href="https://resend.com">
                    Resend
                  </a>,
                  "Made for developers. Keni uses an API key for it",
                ],
              ]}
            />
            <p>Set it up there first, then add it in Keni.</p>
          </>
        ),
      },
    ],
  },
  {
    slug: "ai",
    title: "AI in Keni",
    lead: "It can sum up, answer and sort. On your own computer, and only if you want it.",
    search: {
      title: "Local AI for your email with Ollama",
      description:
        "An AI on your own computer can sum up, answer and sort your email with Ollama. Or use Claude or ChatGPT. All of it is optional.",
    },
    sections: [
      {
        id: "local",
        title: "Keep it on your computer",
        body: (
          <>
            <p>
              With <a href="https://ollama.com/download">Ollama</a>, a free app,
              the AI runs on your own computer. Your mail never leaves it.
            </p>
            <Steps>
              {[
                <>
                  Turn on <strong>Use AI</strong> in{" "}
                  <strong>Settings, AI</strong>.
                </>,
                <>Install Ollama and open it once.</>,
                <>
                  Go back to Keni and press <strong>Download</strong>. Keni
                  picks the model that fits your computer.
                </>,
              ]}
            </Steps>
            <Rows
              of={[
                ["Small", "1.6 GB. Runs on almost any computer"],
                ["Medium", "3.2 GB. For computers with 16 GB of memory"],
                ["Large", "8.3 GB. For computers with 32 GB of memory"],
              ]}
            />
          </>
        ),
      },
      {
        id: "key",
        title: "Or use Claude or ChatGPT",
        body: (
          <>
            <p>
              They’re smarter than a model on your computer, but what you ask
              about is sent to them. In <strong>Settings, AI</strong>, choose
              who answers and paste a key. Keni shows you where to get one.
            </p>
            <Note>
              Anthropic and OpenAI charge for every question, and that isn’t
              part of a normal subscription. If you already pay for Claude, you
              can also <Link href="/docs/claude">connect the Claude app</Link>{" "}
              without a key.
            </Note>
          </>
        ),
      },
      {
        id: "what",
        title: "What it can do",
        body: (
          <Rows
            of={[
              [
                <Keys key="1" of="I" />,
                "Writes a first answer. Where only you know something, it leaves a gap",
              ],
              [
                <Keys key="2" of="Ctrl J" />,
                "Opens a panel where you ask about your mail, like “What came in from Ida this week?”",
              ],
              [
                "In an open mail",
                "Sums it up, or tells you what you have to do",
              ],
              [
                "While you write",
                "Fixes your spelling, or makes a text shorter, friendlier or more formal",
              ],
              [
                "For new mail",
                "Gives it a priority and a label. You can turn that off",
              ],
            ]}
          />
        ),
      },
      {
        id: "limits",
        title: "You stay in charge",
        body: (
          <p>
            Under <strong>What it may do</strong> you decide whether it can
            read, sort, write, send and delete, each with <strong>Off</strong>,{" "}
            <strong>Ask</strong> or <strong>Allow</strong>. At first it always
            asks before it sends or deletes anything. If you don’t want any AI,
            leave <strong>Use AI</strong> off, and there’s none anywhere in the
            app.
          </p>
        ),
      },
      {
        id: "tools",
        title: "Let it use more than your mail",
        body: (
          <p>
            Under <strong>Other tools it can use</strong> you connect Notion,
            Linear, GitHub or anything else that speaks MCP. Then the AI can
            look up your notes while it answers a mail. It asks you every time
            before it changes something there.
          </p>
        ),
      },
    ],
  },
  {
    slug: "claude",
    title: "Claude and other AI apps",
    lead: "Ask Claude about your mail, with the plan you already have.",
    search: {
      title: "Connect Claude to your email with MCP",
      description:
        "Ask Claude, Claude Code, Codex, Cursor or Gemini about your email with MCP. You decide what they may read, sort, write and send.",
    },
    sections: [
      {
        id: "connect",
        title: "Connect it",
        shot: {
          src: apps,
          alt: "The page AI in the settings, with a button to connect Claude and other apps",
        },
        body: (
          <>
            <Steps>
              {[
                <>
                  Open <strong>Settings, AI</strong> and turn on{" "}
                  <strong>Use AI</strong>.
                </>,
                <>
                  Press <strong>Connect</strong> next to Claude. Codex, Cursor,
                  VS Code and Gemini are there too, if you have them.
                </>,
                <>Quit that app completely and open it again.</>,
                <>
                  Ask it something, like “Who still waits for an answer from
                  me?”
                </>,
                <>
                  Keni asks whether it may use your mail. Pick the accounts and
                  press <strong>Allow</strong>.
                </>,
              ]}
            </Steps>
            <p>
              Keni has to be open while another app uses your mail, because they
              talk to each other on your computer.
            </p>
          </>
        ),
      },
      {
        id: "terminal",
        title: "Claude Code and others",
        body: (
          <p>
            For Claude Code, press <strong>Copy command</strong> and paste it
            into your terminal. Any other app that speaks MCP works with{" "}
            <strong>Copy setup</strong>, which you paste into its settings.
          </p>
        ),
      },
      {
        id: "may",
        title: "What it may do",
        body: (
          <>
            <Rows
              wide
              of={[
                ["Read and search", "Allowed at first"],
                ["Sort and snooze", "Allowed at first"],
                ["Write drafts", "Allowed at first"],
                ["Send mail", "Asks you every time"],
                ["Delete mail", "Asks you every time"],
              ]}
            />
            <p>
              When it asks, Keni shows you exactly what would happen. You change
              all of this under <strong>What it may do</strong>. Passwords can’t
              be seen by any AI app.
            </p>
            <Note>
              What an AI app reads goes to the company behind it. And because
              anybody can send you a mail, somebody may try to trick an AI with
              one. Leave sending on <strong>Ask</strong>.
            </Note>
          </>
        ),
      },
      {
        id: "stop",
        title: "Stop it again",
        body: (
          <p>
            In <strong>Settings, AI</strong>, the list says which app uses your
            mail right now. Press <strong>Disconnect</strong> and it’s over.
          </p>
        ),
      },
    ],
  },
  {
    slug: "privacy",
    title: "Where your mail is saved",
    lead: "On your computer, and with your provider. Not with us.",
    search: {
      title: "Where Keni saves your email",
      description:
        "Your email goes straight from your provider to your computer. Where Keni saves it, how passwords are kept, and what does go out.",
    },
    sections: [
      {
        id: "no-server",
        title: "There’s no Keni server",
        body: (
          <p>
            Your mail goes straight from your provider to your computer and
            back. We can’t read it, and we don’t know who you write with. There
            is no tracking in the app.
          </p>
        ),
      },
      {
        id: "where",
        title: "The folder on your computer",
        body: (
          <>
            <Systems
              windows={
                <p>
                  <code>%APPDATA%\Keni Mail</code>
                </p>
              }
              mac={
                <p>
                  <code>~/Library/Application Support/Keni Mail</code>
                </p>
              }
              linux={
                <p>
                  <code>~/.config/Keni Mail</code>
                </p>
              }
            />
            <p>
              Your mail is also still with your provider. If you delete this
              folder or get a new computer, add your accounts again and it comes
              back.
            </p>
          </>
        ),
      },
      {
        id: "passwords",
        title: "Passwords and keys",
        body: (
          <p>
            They’re encrypted, and what unlocks them is kept by your system,
            like your other passwords. Keni only connects to servers over a safe
            connection.
          </p>
        ),
      },
      {
        id: "goes-out",
        title: "What does go out",
        body: (
          <>
            <p>Only these things, and never your mail:</p>
            <Rows
              wide
              of={[
                [
                  "Your license",
                  "Your key and the kind of computer go to Polar, to check it",
                ],
                [
                  "Updates and news",
                  "Keni looks for a new version, and reads the changelog of this site",
                ],
                [
                  "Logos of senders",
                  "They come from the website of the sender. You can turn them off",
                ],
                [
                  "Finding servers",
                  "For a domain Keni doesn’t know, it looks up only the part after the @",
                ],
              ]}
            />
            <p>
              If you choose Claude or ChatGPT, what you ask about goes to them.
              The whole story is in our{" "}
              <Link href="/privacy">privacy policy</Link>.
            </p>
          </>
        ),
      },
    ],
  },
  {
    slug: "help",
    title: "Fix a problem",
    lead: "The things that go wrong most often, and how to get help.",
    search: {
      title: "Fix sign-in and other email problems",
      description:
        "What to do when your password is refused, an account can’t be reached, an email is missing or your license key doesn’t work.",
    },
    sections: [
      {
        id: "password",
        title: "“Wrong password”, but it’s right",
        body: (
          <p>
            Most providers want an{" "}
            <Link href="/docs/accounts#providers">app password</Link> instead of
            your normal one. At GMX and WEB.DE you also have to allow other mail
            apps in the settings of your mailbox first.
          </p>
        ),
      },
      {
        id: "again",
        title: "Keni wants you to sign in again",
        body: (
          <p>
            That happens when you’ve changed your password, or your provider has
            switched off the app password. Click <strong>Sign in</strong> in the
            message above your list and enter the new one. Nothing is lost.
          </p>
        ),
      },
      {
        id: "offline",
        title: "An account can’t be reached",
        body: (
          <p>
            Check your internet first. If other websites work, your provider may
            have a problem, and Keni keeps trying by itself. A VPN or virus
            scanner can also get in the way, so turn it off for a moment to see
            if that’s it.
          </p>
        ),
      },
      {
        id: "missing",
        title: "A mail is missing",
        body: (
          <Steps>
            {[
              <>
                Search for it with <Keys of="/" />. That looks everywhere, also
                in Archive and your folders, but not in Spam and Trash. Open
                those two from the <strong>•••</strong> menu.
              </>,
              <>
                Check if you’re in the right account. Click <strong>All</strong>{" "}
                to see every one.
              </>,
              <>
                Have a look in <strong>News</strong>,{" "}
                <strong>Notifications</strong> and <strong>Snoozed</strong>.
              </>,
            ]}
          </Steps>
        ),
      },
      {
        id: "key",
        title: "Your license key doesn’t work",
        body: (
          <p>
            If Keni says it’s used on too many computers, remove it from one you
            don’t use anymore. Keys and receipts are on{" "}
            <a href="/api/portal">the page with your orders</a>. More about that
            is in <Link href="/docs/license">Your license</Link>.
          </p>
        ),
      },
      {
        id: "us",
        title: "Write to us",
        body: (
          <p>
            In the app, open the <strong>•••</strong> menu and choose{" "}
            <strong>Support</strong>. Or write to{" "}
            <a href={`mailto:${FACTS.email}`}>{FACTS.email}</a>. Tell us what
            you did, what happened, and if you’re on Mac, Windows or Linux.
            Ideas are welcome too.
          </p>
        ),
      },
    ],
  },
];
