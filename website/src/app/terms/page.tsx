import Link from "next/link";
import { FACTS } from "@/components/facts";
import { LegalPage, Mail, Seller } from "@/components/legal/LegalPage";
import { pageMetadata } from "@/components/metadata";

export const metadata = pageMetadata({
  title: "Terms of service",
  description:
    "The rules for visiting this site, and for buying and using Keni.",
});

export default function Terms() {
  return (
    <LegalPage
      title="Terms of service"
      intro={`By visiting ${FACTS.site} or buying Keni, you agree to these terms.`}
      topics={[
        {
          title: "Who we are",
          body: (
            <>
              <p>
                Keni is an independent product. “We” and “us” mean the person
                who makes and runs it.
              </p>
              <p>
                <Seller /> handles the sale for us as merchant of record. It
                takes your payment, adds the tax that applies and sends you the
                receipt. So you buy from {FACTS.seller}, and we give you the
                license to use the app.
              </p>
            </>
          ),
        },
        {
          title: "This website",
          body: (
            <p>
              You can look around, read everything and link to it. The texts,
              drawings and videos here are ours, so please ask before you use
              them somewhere else. We try to keep the site online and up to
              date, but we can’t promise that it always is.
            </p>
          ),
        },
        {
          title: "What you get",
          body: (
            <p>
              One purchase includes Keni for Mac, Windows and Linux and the
              number of licenses you chose. Each license is for one person, on
              the number of computers you chose, plus one phone. You pay once.
              There is no subscription.
            </p>
          ),
        },
        {
          title: "Trying it",
          body: (
            <p>
              Before you buy, you can use everything in the ready-made app for{" "}
              {FACTS.trialDays} days on each computer. It’s free, you don’t give
              us any payment details, and it ends by itself. After that, the
              ready-made app needs a license key. Your mail stays with your
              provider and on your computer either way.
            </p>
          ),
        },
        {
          title: "Your license",
          body: (
            <>
              <p>
                Once you have paid, you may use Keni for as long as you like,
                anywhere in the world, privately and at work. Your license key
                unlocks the ready-made app on as many of your own computers as
                you paid for, and on one phone.
              </p>
            </>
          ),
        },
        {
          title: "The code",
          body: (
            <>
              <p>
                Keni is open source. The code is under the{" "}
                <a href="https://www.gnu.org/licenses/gpl-3.0.html">
                  GNU General Public License, version 3
                </a>{" "}
                (GPLv3), with one additional term: every version that somebody
                passes on has to show the line “Based on Keni by Luneri” with a
                link to {FACTS.site}. You may use, change and share the code
                under that license, and nothing on this page limits the rights
                it gives you.
              </p>
              <p>
                The name Keni and the logo aren’t covered by it. They remain
                ours, so your own version needs its own name and logo.
              </p>
            </>
          ),
        },
        {
          title: "What isn’t allowed",
          body: (
            <ul>
              <li>Sharing, selling or publishing your license key</li>
              <li>Using the name Keni or its logo for your own version</li>
              <li>
                Taking out or hiding the line “Based on Keni by Luneri” in a
                version you pass on
              </li>
              <li>
                Passing on a version without making its code available under the
                GPLv3
              </li>
            </ul>
          ),
        },
        {
          title: "License keys",
          body: (
            <p>
              Keep your key to yourself. If a key is shared or misused, we may
              block it.
            </p>
          ),
        },
        {
          title: "Your mail and backups",
          body: (
            <>
              <p>
                Your mail is kept on your computer, and we have no copy. That
                also means we can’t restore it for you, so please back up your
                computer regularly.
              </p>
              <p>
                Keni works with the mail accounts you already have. For those,
                the rules of your mail provider apply. We have no influence on
                outages or changes on their side.
              </p>
            </>
          ),
        },
        {
          title: "Updates",
          body: (
            <p>
              Updates are part of your license for as long as we make them, and
              you never pay extra for them. We can’t promise particular
              features, or that every future version of your operating system
              will be supported.
            </p>
          ),
        },
        {
          title: "Payment and refunds",
          body: (
            <p>
              You see the full price before you pay. For the payment itself, the
              terms of {FACTS.seller} apply too. When you get your money back is
              explained in the <Link href="/refund">refund policy</Link>.
            </p>
          ),
        },
        {
          title: "No warranty",
          body: (
            <p>
              We build Keni with care, but as far as the law allows, we provide
              it as it is. We can’t promise that it’s free of errors or suits
              every purpose.
            </p>
          ),
        },
        {
          title: "Liability",
          body: (
            <>
              <p>
                As far as the law allows, we’re liable for no more than you paid
                for Keni, and not for indirect damage such as lost profits or
                lost data.
              </p>
              <p>
                These limits don’t apply to intent, gross negligence, injury to
                life, body or health, or wherever else the law doesn’t allow
                them.
              </p>
            </>
          ),
        },
        {
          title: "When your key ends",
          body: (
            <p>
              If you seriously break these terms, we can block your key, and
              there is no refund. The ready-made app then stays locked. Your key
              also ends when you get your money back. Your rights under the
              GPLv3 don’t depend on the key.
            </p>
          ),
        },
        {
          title: "Consumer rights",
          body: (
            <p>
              If you’re a consumer, you keep every protection that the law of
              your country gives you. If one part of these terms turns out to be
              invalid, the rest still applies.
            </p>
          ),
        },
        {
          title: "Contact",
          body: (
            <p>
              Questions about these terms go to <Mail />.
            </p>
          ),
        },
      ]}
    />
  );
}
