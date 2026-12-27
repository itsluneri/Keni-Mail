import type { Metadata } from 'next'
import { Contact, Legal } from '../parts'

export const metadata: Metadata = { title: 'Refunds – Mono Mail' }

export default function Refunds() {
  return (
    <Legal title="Refunds">
      <h2>14 days, no questions asked</h2>
      <p>
        You can get your money back within 14 days of buying Mono Mail, even if you have already
        used your license key.
      </p>

      <h2>How it works</h2>
      <p>
        Write to <Contact /> with the email address you used to buy. The refund goes through Polar,
        back to the way you paid. How long it takes depends on Polar and your bank.
      </p>

      <h2>After that</h2>
      <p>
        Your license key stops working. Your mail is not affected, because it stays with your
        provider. If the law gives you stronger rights, those still apply.
      </p>
    </Legal>
  )
}
