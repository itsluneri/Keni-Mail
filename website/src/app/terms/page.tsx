import type { Metadata } from 'next'
import Link from 'next/link'
import { Contact, Legal } from '../parts'

export const metadata: Metadata = { title: 'Terms – Mono Mail' }

export default function Terms() {
  return (
    <Legal title="Terms">
      <h2>Who we are</h2>
      <p>
        Mono Mail is an independent project run from Germany. You buy it from Polar (polar.sh),
        which handles payment, tax, invoices and license keys. The license to use the app comes from
        us.
      </p>

      <h2>Your license</h2>
      <p>
        You pay once and may keep using Mono, for private and for work mail. The license is for one
        person. Please don’t share, resell or publish your key. We can turn off a key that is
        misused.
      </p>

      <h2>Updates</h2>
      <p>
        We may improve or change the app, but we don’t promise particular updates or features. Mail
        providers can change their rules too, and that is out of our hands.
      </p>

      <h2>No warranty</h2>
      <p>
        Mono is provided as it is, as far as the law allows. The spam and scam warnings help, but
        they can’t catch everything.
      </p>

      <h2>Liability</h2>
      <p>
        As far as the law allows, our liability is limited to what you paid for Mono, and we are not
        liable for lost profits or lost data. This does not limit liability for intent, gross
        negligence, injury to life, body or health, or anything else the law does not let us limit.
      </p>

      <h2>Refunds</h2>
      <p>
        You can get your money back within 14 days. See <Link href="/refunds">Refunds</Link>.
      </p>

      <h2>Law</h2>
      <p>
        German law applies. As a consumer you keep the protection of the country you live in.
        Questions? Write to <Contact />.
      </p>
    </Legal>
  )
}
