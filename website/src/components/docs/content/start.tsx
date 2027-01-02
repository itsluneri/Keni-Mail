import Link from "next/link";
import add from "@/assets/docs/add.webp";
import finder from "@/assets/docs/finder.webp";
import inbox from "@/assets/docs/inbox.webp";
import fastmail from "@/assets/mail/fastmail.svg";
import gmail from "@/assets/mail/gmail.svg";
import gmx from "@/assets/mail/gmx.svg";
import icloud from "@/assets/mail/icloud.svg";
import outlook from "@/assets/mail/outlook.svg";
import proton from "@/assets/mail/proton.svg";
import { Keys, Systems, Tabs } from "@/components/docs/Keys";
import { type Doc, Note, Rows, Steps } from "@/components/docs/parts";
import { FACTS } from "@/components/facts";

export const START: Doc[] = [
  {
    slug: "install",
    title: "Install Keni",
    lead: "Download it, open it, done. It takes about two minutes.",
    search: {
      title: "Install Keni on Mac, Windows and Linux",
      description:
        "Download Keni for Mac, Windows or Linux and install it in about two minutes. Also what to click if your computer warns you the first time.",
    },
    sections: [
      {
        id: "download",
        title: "Get the app",
        body: (
          <>
            <p>
              The newest version is always on the{" "}
              <Link href="/download">download page</Link>. If you don’t have a
              license yet, you can try everything for {FACTS.trialDays} days.
            </p>
            <Systems
              mac={
                <Steps>
                  {[
                    <>
                      Download Keni for your chip, Apple or Intel. If you’re not
                      sure, open the Apple menu and click{" "}
                      <strong>About This Mac</strong>.
                    </>,
                    <>Open it and drag Keni Mail into your Applications.</>,
                    <>Open Keni Mail from there.</>,
                  ]}
                </Steps>
              }
              windows={
                <Steps>
                  {[
                    <>Download Keni for Windows.</>,
                    <>Open it. Keni installs itself and starts.</>,
                  ]}
                </Steps>
              }
              linux={
                <Steps>
                  {[
                    <>Download Keni for Linux. It’s one file, an AppImage.</>,
                    <>
                      Allow it to run: right-click it, open its properties and
                      turn on that it’s a program.
                    </>,
                    <>Open it with a double click.</>,
                  ]}
                </Steps>
              }
            />
          </>
        ),
      },
      {
        id: "first-time",
        title: "If your computer warns you",
        body: (
          <>
            <p>
              Your computer may not know Keni yet and asks before it opens it
              for the first time. That’s only once.
            </p>
            <Systems
              mac={
                <Steps>
                  {[
                    <>Try to open Keni Mail and close the warning.</>,
                    <>
                      Open <strong>System Settings</strong>, then{" "}
                      <strong>Privacy & Security</strong>.
                    </>,
                    <>
                      Scroll down and click <strong>Open Anyway</strong> next to
                      Keni Mail.
                    </>,
                  ]}
                </Steps>
              }
              windows={
                <Steps>
                  {[
                    <>
                      Click <strong>More info</strong> in the blue window.
                    </>,
                    <>
                      Click <strong>Run anyway</strong>.
                    </>,
                  ]}
                </Steps>
              }
            />
            <p>
              On an <strong>Android phone</strong> there are a few warnings
              more, because Keni doesn’t come from Google Play:
            </p>
            <Steps>
              {[
                <>
                  If your browser says that the file could be harmful, tap{" "}
                  <strong>Download anyway</strong>.
                </>,
                <>
                  Open the file, allow your browser to install apps, and go
                  back.
                </>,
                <>
                  If Google Play Protect doesn’t know Keni, let it scan the app.
                  Then tap <strong>Install</strong>.
                </>,
                <>
                  If Auto Blocker stops it on a Samsung phone, turn that off in
                  the settings under <strong>Security and privacy</strong>.
                  Install Keni, and turn it on again.
                </>,
              ]}
            </Steps>
            <Note>
              Only do this with the file from our download page. If you got Keni
              from somewhere else, delete it.
            </Note>
          </>
        ),
      },
      {
        id: "updates",
        title: "Updates",
        body: (
          <p>
            Keni looks for a new version when it starts and every few hours
            after that, and tells you when there is one. On Windows you install
            it with one click, on a Mac it opens the download page. All updates
            are included in your license. What’s new is in the{" "}
            <Link href="/changelog">changelog</Link>, and in the app under{" "}
            <strong>What’s new</strong> in the <strong>•••</strong> menu.
          </p>
        ),
      },
    ],
  },
  {
    slug: "tour",
    title: "A quick tour",
    lead: "Where everything is, and the three keys that are worth knowing.",
    search: {
      title: "A quick tour of the Keni mail app",
      description:
        "Where everything is in Keni: accounts, mailboxes, search and the list of mails. And the three keyboard shortcuts that are worth knowing.",
    },
    sections: [
      {
        id: "window",
        title: "The window",
        shot: {
          src: inbox,
          alt: "The Keni window: accounts on top, mailboxes below them, and the list of mails",
        },
        body: (
          <>
            <p>Everything is in one window, from top to bottom:</p>
            <Rows
              of={[
                [
                  "Accounts",
                  <>
                    All your addresses. <strong>All</strong> shows their mail
                    together, and the plus adds another one.
                  </>,
                ],
                [
                  "Mailboxes",
                  <>
                    Inbox, News, Sent and the others. What doesn’t fit is in the{" "}
                    <strong>•••</strong> menu.
                  </>,
                ],
                [
                  "On the right",
                  <>
                    Search, what you see in the list, AI, and{" "}
                    <strong>Write</strong>.
                  </>,
                ],
                [
                  "The list",
                  <>
                    A blue dot is a new mail. Click anywhere on a line to open
                    it.
                  </>,
                ],
              ]}
            />
          </>
        ),
      },
      {
        id: "three-keys",
        title: "Three keys to remember",
        body: (
          <>
            <p>You can do everything with the mouse. These three are faster:</p>
            <Rows
              of={[
                [
                  <Keys key="k" of="Ctrl K" />,
                  "Do anything by typing it, like “archive” or “labels”",
                ],
                [<Keys key="c" of="C" />, "Write a mail"],
                [<Keys key="s" of="/" />, "Find any mail"],
              ]}
            />
            <p>
              All the others are in{" "}
              <Link href="/docs/shortcuts">Shortcuts</Link>.
            </p>
          </>
        ),
      },
      {
        id: "do-anything",
        title: "Do anything",
        shot: {
          src: finder,
          alt: "The field to do anything, with a list of things like Write a mail and Go to Inbox",
        },
        body: (
          <p>
            <Keys of="Ctrl K" /> opens a field that knows everything Keni can
            do. Type a few letters of what you want, a mailbox, a setting or the
            name of somebody you write with, and press <Keys of="Enter" />. If
            you forget where something is, start here.
          </p>
        ),
      },
      {
        id: "welcome-again",
        title: "See the welcome again",
        body: (
          <p>
            The first time you open Keni, it shows you around and helps you add
            an account. To see that again, press <Keys of="Ctrl K" /> and type
            “welcome”.
          </p>
        ),
      },
    ],
  },
  {
    slug: "accounts",
    title: "Add your accounts",
    lead: "Gmail, Outlook, iCloud or your own domain. As many as you like.",
    search: {
      title: "Add Gmail, Outlook, iCloud and other accounts",
      description:
        "How to add Gmail, Outlook, iCloud, Proton, GMX, Fastmail or any other IMAP account to Keni, with the steps to get an app password.",
    },
    sections: [
      {
        id: "add",
        title: "Add one",
        shot: {
          src: add,
          alt: "Adding a Gmail account, with the three steps to get an app password",
        },
        body: (
          <Steps>
            {[
              <>
                Click the plus next to your accounts, or open{" "}
                <strong>Settings, Accounts</strong>.
              </>,
              <>
                Pick who your mail is with, or just type your address. Keni
                finds the servers by itself.
              </>,
              <>
                Follow the steps Keni shows you. Every provider is a little
                different, so they are below too.
              </>,
            ]}
          </Steps>
        ),
      },
      {
        id: "providers",
        title: "What your provider wants",
        body: (
          <>
            <p>
              Many providers don’t let you use your normal password in a mail
              app. You make a separate one for Keni instead, an{" "}
              <strong>app password</strong>. If you ever lose your computer, you
              can switch off just that one.
            </p>
            <Tabs
              label="Your provider"
              of={[
                {
                  name: "Gmail",
                  logo: gmail.src,
                  body: (
                    <>
                      <Steps>
                        {[
                          <>
                            Turn on{" "}
                            <a href="https://myaccount.google.com/signinoptions/twosv">
                              2-Step Verification
                            </a>
                            , if you haven’t yet.
                          </>,
                          <>
                            Open{" "}
                            <a href="https://myaccount.google.com/apppasswords">
                              App passwords
                            </a>
                            , type “Keni Mail” as the name and press Create.
                          </>,
                          <>
                            Google shows 16 letters. Paste them into Keni, not
                            your normal password.
                          </>,
                        ]}
                      </Steps>
                      <p>
                        For an account from your work or school, choose{" "}
                        <strong>I use Google Workspace</strong>. Then you sign
                        in at Google in your browser.
                      </p>
                    </>
                  ),
                },
                {
                  name: "Outlook",
                  logo: outlook.src,
                  body: (
                    <>
                      <Steps>
                        {[
                          <>
                            Type your address and press{" "}
                            <strong>Sign in at Microsoft</strong>.
                          </>,
                          <>
                            Microsoft opens in your browser. Sign in there and
                            press Accept.
                          </>,
                          <>Come back to Keni, the rest happens by itself.</>,
                        ]}
                      </Steps>
                      <p>
                        If Keni asks for a client ID, it shows you how to make
                        one at Microsoft. It’s free, and you only do it once.
                        Hotmail, Live and Microsoft 365 work the same way.
                      </p>
                    </>
                  ),
                },
                {
                  name: "iCloud",
                  logo: icloud.src,
                  body: (
                    <Steps>
                      {[
                        <>
                          Sign in to your{" "}
                          <a href="https://account.apple.com/account/manage">
                            Apple Account
                          </a>
                          .
                        </>,
                        <>
                          Under <strong>Sign-In and Security</strong>, open{" "}
                          <strong>App-Specific Passwords</strong> and make one
                          called “Keni Mail”.
                        </>,
                        <>Copy the password with the dashes into Keni.</>,
                      ]}
                    </Steps>
                  ),
                },
                {
                  name: "Proton",
                  logo: proton.src,
                  body: (
                    <>
                      <Steps>
                        {[
                          <>
                            Install{" "}
                            <a href="https://proton.me/mail/bridge">
                              Proton Mail Bridge
                            </a>{" "}
                            and sign in there. It needs a paid Proton plan.
                          </>,
                          <>
                            In Bridge, open your account and its mailbox
                            details.
                          </>,
                          <>
                            Copy the password from there into Keni, not the one
                            of your Proton account.
                          </>,
                        ]}
                      </Steps>
                      <p>Bridge has to stay open while you use Keni.</p>
                    </>
                  ),
                },
                {
                  name: "GMX",
                  logo: gmx.src,
                  body: (
                    <Steps>
                      {[
                        <>
                          Open your mailbox at GMX or WEB.DE in the browser and
                          go to its settings.
                        </>,
                        <>
                          Under <strong>POP3 & IMAP</strong>, allow access and
                          save.
                        </>,
                        <>
                          Use your normal password in Keni. With two-factor
                          sign-in you need an app password from their settings.
                        </>,
                      ]}
                    </Steps>
                  ),
                },
                {
                  name: "Fastmail",
                  logo: fastmail.src,
                  body: (
                    <>
                      <Steps>
                        {[
                          <>
                            Open{" "}
                            <a href="https://app.fastmail.com/settings/security">
                              Settings, Privacy & Security
                            </a>
                            .
                          </>,
                          <>Make a new app password with access to Mail.</>,
                          <>Copy it into Keni.</>,
                        ]}
                      </Steps>
                      <p>The Basic plan doesn’t have app passwords.</p>
                    </>
                  ),
                },
                {
                  name: "Any other",
                  body: (
                    <>
                      <p>
                        Type your address and the password of the mailbox.
                        That’s enough for IONOS, STRATO, Spacemail, Migadu,
                        Posteo, mailbox.org and most others. Yahoo and AOL want
                        an app password.
                      </p>
                      <p>
                        If Keni can’t find the servers, it asks for them. They
                        are on the help pages of your provider, look for{" "}
                        <strong>IMAP</strong> and <strong>SMTP</strong>.
                      </p>
                      <p>
                        Tuta and HEY don’t let other mail apps in, so they don’t
                        work with Keni.
                      </p>
                    </>
                  ),
                },
              ]}
            />
          </>
        ),
      },
      {
        id: "several",
        title: "Several accounts",
        body: (
          <p>
            Click an address on top to see only its mail, or{" "}
            <strong>All</strong> to see everything together. Drag the addresses
            to change their order. <Keys of="Ctrl 1" /> to <Keys of="Ctrl 9" />{" "}
            switch between them.
          </p>
        ),
      },
      {
        id: "remove",
        title: "Remove an account",
        body: (
          <p>
            Open <strong>Settings, Accounts</strong>, click the account and
            choose <strong>Remove account</strong>. Your mail stays with your
            provider, only Keni forgets it.
          </p>
        ),
      },
    ],
  },
  {
    slug: "license",
    title: "Your license",
    lead: "One key, two computers, yours for good.",
    search: {
      title: "Your Keni license key and computers",
      description:
        "How to use your license key, move it to a new computer, add more computers, or buy Keni for several people.",
    },
    sections: [
      {
        id: "trial",
        title: "Try it first",
        body: (
          <p>
            Without a key, everything works for {FACTS.trialDays} days. You
            don’t need a card. On top of the window a timer shows how long that
            still goes, with <strong>Buy now</strong> next to it. When it’s
            over, your mail and your settings stay where they are and wait for
            your key.
          </p>
        ),
      },
      {
        id: "use",
        title: "Use your key",
        body: (
          <>
            <p>
              After buying you see your license key right away, and it’s in your
              email too.
            </p>
            <Steps>
              {[
                <>
                  <Link href="/docs/install">Install Keni</Link>, if you haven’t
                  yet.
                </>,
                <>
                  Click <strong>Open Keni Mail</strong> on the page with your
                  key. It brings the key along.
                </>,
                <>
                  If that doesn’t work, copy the key and paste it into Keni when
                  it asks.
                </>,
              ]}
            </Steps>
          </>
        ),
      },
      {
        id: "move",
        title: "Move it to a new computer",
        body: (
          <Steps>
            {[
              <>
                On the old computer, open{" "}
                <strong>Settings, General, License</strong> and choose{" "}
                <strong>Remove from here</strong>.
              </>,
              <>Use the same key on the new one.</>,
            ]}
          </Steps>
        ),
      },
      {
        id: "more",
        title: "More than two computers",
        body: (
          <p>
            In <strong>Settings, General, License</strong>, choose{" "}
            <strong>Add a computer</strong>. You pay for it in your browser, and
            your key works on one more right after that. You don’t get a new
            key.
          </p>
        ),
      },
      {
        id: "together",
        title: "Buying for several people",
        body: (
          <p>
            Every person needs their own license, and together they cost less.
            After buying, click <strong>Invite</strong> on the page with your
            key and enter their addresses. Each of them gets a key of their own.
          </p>
        ),
      },
      {
        id: "lost",
        title: "Lost your key, or want a refund?",
        body: (
          <p>
            Your receipts and keys are on{" "}
            <a href="/api/portal">the page with your orders</a>. You get your
            money back within {FACTS.refundDays} days if you haven’t used your
            key yet, the <Link href="/refund">refund policy</Link> explains the
            rest. What you can do with a license is on the{" "}
            <Link href="/license">license page</Link>.
          </p>
        ),
      },
    ],
  },
];
