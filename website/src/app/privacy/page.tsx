import type { Metadata } from 'next'
import { Contact, Legal } from '../parts'

export const metadata: Metadata = { title: 'Privacy – Mono Mail' }

export default function Privacy() {
  return (
    <Legal title="Privacy">
      <h2>Your mail</h2>
      <p>
        There is no Mono server. Your mail goes straight between your computer and your mail
        provider, and we never see it. Mail is stored on your computer. Passwords are encrypted, and
        the key is in your system’s keychain.
      </p>

      <h2>What the app connects to</h2>
      <ul>
        <li>Your mail provider, to get and send your mail.</li>
        <li>
          Polar, our shop, to check your license. It gets your license key and whether you use Mac,
          Windows or Linux.
        </li>
        <li>
          The websites of senders, to show their logos. You can turn this off. Pictures inside a
          mail only load when you ask for them.
        </li>
        <li>
          When you add an account at a provider Mono doesn’t know, it looks up the mail servers for
          that domain, also in a public list from Mozilla. Your address is not sent.
        </li>
        <li>
          If you turn on AI access, the mail your AI app reads goes to the company behind that app.
          It is off until you turn it on.
        </li>
      </ul>

      <h2>When you buy</h2>
      <p>
        Polar (polar.sh) sells Mono for us and handles payment, tax and invoices. We get your name,
        your email address and your license key, but never your card details. We need them to give
        you your license, to help you and to keep the records the law asks for.
      </p>

      <h2>This website</h2>
      <p>
        There are no tracking cookies and no analytics here. The company that hosts the site sees
        your IP address and browser in its logs, which it needs to deliver and protect the site.
      </p>

      <h2>Your rights</h2>
      <p>
        Mono is an independent project run from Germany. You can ask what we know about you, have it
        corrected or deleted, get a copy, or object to how we use it. Write to <Contact />. You can
        also complain to a data protection authority.
      </p>
    </Legal>
  )
}
