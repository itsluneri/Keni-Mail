import { FACTS } from "@/components/facts";
import { LegalPage, Mail, Seller } from "@/components/legal/LegalPage";
import { pageMetadata } from "@/components/metadata";

export const metadata = pageMetadata({
  title: "Refund policy",
  description: `Changed your mind? Here’s how you get your money back within ${FACTS.refundDays} days.`,
});

export default function Refund() {
  return (
    <LegalPage
      title="Refund policy"
      intro={`Changed your mind? You get your money back within ${FACTS.refundDays} days, as long as you haven’t used your license key.`}
      topics={[
        {
          title: "You haven’t used your key",
          body: (
            <p>
              You get everything back within {FACTS.refundDays} days of buying.
              You don’t have to give a reason.
            </p>
          ),
        },
        {
          title: "You have used your key",
          body: (
            <>
              <p>
                Write to us within {FACTS.refundDays} days of buying and tell us
                what’s wrong.
              </p>
              <ul>
                <li>
                  Something is broken, or you were charged twice: we fix it, or
                  you get your money back.
                </li>
                <li>
                  You just don’t like the app: we try to help first. A refund is
                  possible then, but we can’t promise it.
                </li>
              </ul>
              <p>
                A key counts as used as soon as it has unlocked the app on one
                of your computers.
              </p>
            </>
          ),
        },
        {
          title: "How to ask",
          body: (
            <p>
              Send an email to <Mail to={FACTS.refundEmail} /> from the address
              you bought with, or tell us which one it was. <Seller /> sends the
              money back the way you paid. How long that takes depends on them
              and on your bank.
            </p>
          ),
        },
        {
          title: "After a refund",
          body: (
            <p>
              Your key stops working and you delete the app. If you want to keep
              mail that is only on your computer, save it first.
            </p>
          ),
        },
        {
          title: "What the law says",
          body: (
            <p>
              You may have a legal right to withdraw from an online purchase
              within 14 days. For digital products it can end once you start
              using them, if you agreed to that when you bought. Nothing on this
              page limits the rights the law gives you.
            </p>
          ),
        },
      ]}
    />
  );
}
