import { FACTS } from "@/components/facts";
import { LegalPage, Mail, Seller } from "@/components/legal/LegalPage";
import { pageMetadata } from "@/components/metadata";

export const metadata = pageMetadata({
  title: "Privacy policy",
  description:
    "Keni keeps your mail on your computer. This is the little data we do need.",
});

export default function Privacy() {
  return (
    <LegalPage
      title="Privacy policy"
      intro="Your mail stays on your computer, not with us. All we need is a little data when you buy Keni or visit this site."
      topics={[
        {
          title: "Who is responsible",
          body: (
            <p>
              The person who runs Keni, reachable at <Mail />. Payments go
              through <Seller />, which is responsible for payment and tax data
              itself and has its own privacy policy.
            </p>
          ),
        },
        {
          title: "In the app",
          body: (
            <>
              <p>
                <strong>
                  Your messages, accounts and settings are stored on your
                  computer.
                </strong>{" "}
                We don’t run a server that keeps them, so there is nothing for
                us to read, sell or lose.
              </p>
              <p>
                To fetch and send mail, the app connects to your mail provider.
                What your provider stores is covered by its own privacy policy.
                When you unsubscribe from a newsletter, its sender is told that
                you want to stop.
              </p>
              <p>
                You can connect an AI app to Keni, for example Claude or
                ChatGPT. It then gets the mail it searches or opens, and the
                privacy policy of the company behind it applies. If you use
                Ollama, the AI runs on your own computer. Nothing is connected
                unless you set it up.
              </p>
            </>
          ),
        },
        {
          title: "When you buy",
          body: (
            <>
              <p>
                You buy through {FACTS.seller}. We receive your name, your email
                address, what you bought and your license key, so we can give
                you the license and help you later. We never see your card
                details.
              </p>
              <p>
                When you enter your key, it’s checked with {FACTS.seller}, and
                it’s recorded that the key has been used.
              </p>
            </>
          ),
        },
        {
          title: "When you write to us",
          body: (
            <p>
              We use your message to help you. We keep it until your question is
              settled, and for a reasonable time after that in case you write
              again.
            </p>
          ),
        },
        {
          title: "When you visit this site",
          body: (
            <p>
              This site is hosted by{" "}
              <a href={FACTS.hostPrivacy} rel="noreferrer">
                {FACTS.host}
              </a>
              . When you open a page, {FACTS.host} sees technical data such as
              your IP address, your browser and the page you want. It needs that
              to deliver the page and to keep the site safe. We don’t set
              cookies, and there are no ads.
            </p>
          ),
        },
        {
          title: "How we count visits",
          body: (
            <>
              <p>
                We use{" "}
                <a href="https://kobbe.io/legal/privacy" rel="noreferrer">
                  Kobbe
                </a>{" "}
                to see how many people visit this site, which pages they open
                and which site they came from. It also notes roughly where they
                are, and which device, system and browser they use.
              </p>
              <p>
                Kobbe sets no cookies, doesn’t store your IP address and doesn’t
                follow you to other websites. To tell visitors apart, it gives
                each of them a code that changes every day. That code doesn’t
                tell us who you are.
              </p>
              <p>
                Don’t want to be counted? Turn on “Do Not Track” or “Global
                Privacy Control” in your browser, and your visit is left out.
              </p>
            </>
          ),
        },
        {
          title: "Why we may do this",
          body: (
            <ul>
              <li>
                To give you the license and support: our contract with you{" "}
                <Law>Art. 6(1)(b) GDPR</Law>
              </li>
              <li>
                To keep the records we have to keep: a legal duty{" "}
                <Law>Art. 6(1)(c) GDPR</Law>
              </li>
              <li>
                To run this site, keep it safe and see how it’s used: our
                legitimate interest <Law>Art. 6(1)(f) GDPR</Law>
              </li>
            </ul>
          ),
        },
        {
          title: "How long we keep it",
          body: (
            <p>
              Purchase details for as long as your license is valid and the law
              requires it. Visitor numbers for three years. Server logs only
              briefly, unless we need them to look into a security problem.
              After that, the data is deleted.
            </p>
          ),
        },
        {
          title: "Who else is involved",
          body: (
            <p>
              {FACTS.seller} for the purchase, Kobbe for counting visits, and{" "}
              {FACTS.host} for hosting this site. If they process data outside
              your country, they have to protect it with the safeguards the law
              requires. We never sell your data.
            </p>
          ),
        },
        {
          title: "Your rights",
          body: (
            <>
              <p>
                Under the GDPR you can ask which data we have about you, have it
                corrected, deleted or handed over to you, limit how we use it,
                and object to it. An email to <Mail /> is enough.
              </p>
              <p>
                You can also complain to a data protection authority, for
                example the one where you live.
              </p>
            </>
          ),
        },
      ]}
    />
  );
}

// Keeps a reference to the law in one piece at the end of a line
function Law({ children }: { children: string }) {
  return <span className="whitespace-nowrap">({children})</span>;
}
