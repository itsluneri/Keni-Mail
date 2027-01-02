import type { Maker } from '../ui/Logo.tsx'
import type { Found, Server } from './types.ts'

export type Provider = {
  id: Maker
  name: string
  /** What an address there looks like. */
  hint: string
  /** What they call the thing someone signs in with. */
  secret: string
  help: string
  /** Where that can be made. */
  link?: { text: string; url: string }
  /** The name of who signs people in, for those that don’t take a password. */
  oauth?: string
  domains: string[]
  imap: string
  smtp: string
}

const OWN = 'you@your-domain.com'

/** The same ones as on the computer. Proton is missing, it needs an app that phones don’t have. */
export const PROVIDERS: Provider[] = [
  {
    id: 'gmail',
    name: 'Gmail',
    hint: 'you@gmail.com',
    secret: 'App password',
    help: 'Google uses an app password here, not your normal one. Turn on 2-Step Verification, then create one.',
    link: { text: 'Get an app password', url: 'https://myaccount.google.com/apppasswords' },
    domains: ['gmail.com', 'googlemail.com'],
    imap: 'imap.gmail.com',
    smtp: 'smtp.gmail.com:465',
  },
  {
    id: 'outlook',
    name: 'Outlook',
    hint: 'you@outlook.com',
    secret: '',
    help: 'Microsoft opens its own page to sign in. Keni Mail never sees your password.',
    oauth: 'Microsoft',
    domains: [
      'outlook.com',
      'outlook.de',
      'hotmail.com',
      'hotmail.de',
      'live.com',
      'live.de',
      'msn.com',
    ],
    imap: 'outlook.office365.com',
    smtp: 'smtp-mail.outlook.com:587',
  },
  {
    id: 'icloud',
    name: 'iCloud',
    hint: 'you@icloud.com',
    secret: 'App password',
    help: 'Apple uses an app password here, not your normal one. Create one under Sign-In and Security.',
    link: { text: 'Get an app password', url: 'https://account.apple.com/account/manage' },
    domains: ['icloud.com', 'me.com', 'mac.com'],
    imap: 'imap.mail.me.com',
    smtp: 'smtp.mail.me.com:587',
  },
  {
    id: 'yahoo',
    name: 'Yahoo',
    hint: 'you@yahoo.com',
    secret: 'App password',
    help: 'Yahoo uses an app password here, not your normal one.',
    link: { text: 'Get an app password', url: 'https://login.yahoo.com/account/security' },
    domains: ['yahoo.com', 'yahoo.de', 'ymail.com'],
    imap: 'imap.mail.yahoo.com',
    smtp: 'smtp.mail.yahoo.com:465',
  },
  {
    id: 'gmx',
    name: 'GMX',
    hint: 'you@gmx.net',
    secret: 'Password',
    help: 'Turn on POP3 and IMAP access in your GMX settings first.',
    domains: ['gmx.net', 'gmx.de', 'gmx.at', 'gmx.ch'],
    imap: 'imap.gmx.net',
    smtp: 'mail.gmx.net:465',
  },
  {
    id: 'webde',
    name: 'WEB.DE',
    hint: 'you@web.de',
    secret: 'Password',
    help: 'Turn on POP3 and IMAP access in your WEB.DE settings first.',
    domains: ['web.de'],
    imap: 'imap.web.de',
    smtp: 'smtp.web.de:587',
  },
  {
    id: 'fastmail',
    name: 'Fastmail',
    hint: 'you@fastmail.com',
    secret: 'App password',
    help: 'Fastmail uses an app password here, not your normal one.',
    domains: ['fastmail.com', 'fastmail.fm'],
    imap: 'imap.fastmail.com',
    smtp: 'smtp.fastmail.com:465',
  },
  {
    id: 'ionos',
    name: 'IONOS',
    hint: OWN,
    secret: 'Password',
    help: 'Use the password of this mailbox, not the one for your IONOS customer account.',
    domains: [],
    imap: 'imap.ionos.com',
    smtp: 'smtp.ionos.com:465',
  },
  {
    id: 'spacemail',
    name: 'Spacemail',
    hint: OWN,
    secret: 'Password',
    help: 'Use the mailbox password, not your Spaceship login.',
    domains: [],
    imap: 'mail.spacemail.com',
    smtp: 'mail.spacemail.com:465',
  },
  {
    id: 'migadu',
    name: 'Migadu',
    hint: OWN,
    secret: 'Password',
    help: 'Use the password of this mailbox.',
    domains: [],
    imap: 'imap.migadu.com',
    smtp: 'smtp.migadu.com:465',
  },
  {
    id: 'resend',
    name: 'Resend',
    hint: OWN,
    secret: 'API key',
    help: 'You need a Resend inbox and an API key with full access.',
    link: { text: 'Get an API key', url: 'https://resend.com/api-keys' },
    domains: [],
    imap: '',
    smtp: '',
  },
  {
    id: 'other',
    name: 'Other',
    hint: OWN,
    secret: 'Password',
    help: 'Use your mailbox password.',
    domains: [],
    imap: '',
    smtp: '',
  },
]

/** `host:port`. The port also says how the connection is encrypted. */
export function server(text: string, usual: number): Server {
  const [host = '', port] = text.split(':')
  const number = Number(port) || usual
  return { host, port: number, security: number === 587 || number === 143 ? 'starttls' : 'tls' }
}

/** Knows the big providers by the end of an address, and guesses the servers of all others. */
export function guess(email: string): Found {
  const domain = email.split('@')[1]?.toLowerCase() ?? ''
  const known = PROVIDERS.find((one) => one.domains.includes(domain))
  return {
    provider: known?.id ?? 'other',
    imap: server(known?.imap ?? `imap.${domain}`, 993),
    smtp: server(known?.smtp ?? `smtp.${domain}`, 465),
  }
}
