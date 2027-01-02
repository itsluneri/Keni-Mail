import './logo.css'
import type { CSSProperties } from 'react'
import aol from './brands/aol.svg'
import cloudflare from './brands/cloudflare.svg'
import fastmail from './brands/fastmail.svg'
import gmail from './brands/gmail.svg'
import gmx from './brands/gmx.svg'
import icloud from './brands/icloud.png'
import ionos from './brands/ionos.svg'
import mailcom from './brands/mail-com.svg'
import migadu from './brands/migadu.svg'
import outlook from './brands/outlook.svg'
import proton from './brands/proton.svg'
import resend from './brands/resend.svg'
import spacemail from './brands/spacemail.svg'
import tonline from './brands/t-online.svg'
import webde from './brands/web-de.svg'
import yahoo from './brands/yahoo.svg'
import yandex from './brands/yandex.svg'
import zoho from './brands/zoho.png'
import { settings } from './settings.ts'
import { source } from './source.ts'
import { store } from './store.ts'

/** Goes up when more logos have come in. */
export const logos = store({ here: 0 })

export const hasLogo = (site: string | undefined): site is string =>
  !!site && settings.get().logos && !!source.logo(site)

/** The logo of a brand, drawn like in the app. */
export function Logo(props: {
  site: string
  size?: number
  /** How it looks, for whoever knows that already. */
  look?: { src: string; tone: string }
  /** It has come in after what it stands on. */
  late?: boolean
}) {
  const { site, size = 20 } = props
  const logo = props.look ?? source.logo(site)
  if (!logo) return null
  return (
    <span
      className="logo"
      data-late={props.late || undefined}
      data-tone={logo.tone}
      style={{ '--size': `${size}px` } as CSSProperties}
      aria-hidden
    >
      <img src={logo.src} alt="" decoding="sync" draggable={false} />
    </span>
  )
}

/** Whom one can have a mailbox at, with the logo each of them has today. Some are only a sign, others a whole card. */
const MAKERS = {
  Gmail: [gmail, 'sign'],
  Outlook: [outlook, 'sign'],
  iCloud: [icloud, 'whole'],
  Yahoo: [yahoo, 'whole'],
  Proton: [proton, 'sign'],
  GMX: [gmx, 'whole'],
  'WEB.DE': [webde, 'whole'],
  AOL: [aol, 'whole'],
  Zoho: [zoho, 'sign'],
  Yandex: [yandex, 'sign'],
  'mail.com': [mailcom, 'sign'],
  'T-Online': [tonline, 'whole'],
  IONOS: [ionos, 'whole'],
  Fastmail: [fastmail, 'sign'],
  Cloudflare: [cloudflare, 'sign'],
  Spacemail: [spacemail, 'sign'],
  Migadu: [migadu, 'whole'],
  Resend: [resend, 'sign'],
} as const satisfies Record<string, readonly [string, 'sign' | 'whole']>
export type Maker = keyof typeof MAKERS

// Unpacked as soon as there is time, so none of them comes in later than the page it stands on.
setTimeout(() => {
  for (const [src] of Object.values(MAKERS)) {
    const image = new Image()
    image.src = src
    void image.decode().catch(() => {})
  }
}, 1500)

/** Small it is just the sign, bigger it stands on a white card like the icon of an app. */
export function MakerLogo(props: { of: Maker; size?: number; card?: boolean }) {
  const { size = 20 } = props
  const [src, tone] = MAKERS[props.of]
  return (
    <span
      className="maker"
      data-tone={tone}
      data-card={props.card || undefined}
      style={{ '--size': `${size}px` } as CSSProperties}
      aria-hidden
    >
      <img src={src} alt="" decoding="sync" draggable={false} />
    </span>
  )
}

const ENDS: [ends: RegExp, maker: Maker][] = [
  [/@(gmail|googlemail)\./, 'Gmail'],
  [/@(outlook|hotmail|live|msn)\./, 'Outlook'],
  [/@(icloud|me|mac)\.com$/, 'iCloud'],
  [/@(yahoo\.[a-z.]+|ymail\.com|rocketmail\.com)$/, 'Yahoo'],
  [/@(aol\.[a-z.]+|aim\.com)$/, 'AOL'],
  [/@(zoho|zohomail)\.(com|eu)$/, 'Zoho'],
  [/@(yandex\.[a-z.]+|ya\.ru)$/, 'Yandex'],
  [/@(mail|email|usa|post|consultant|engineer|myself)\.com$/, 'mail.com'],
  [/@(t-online|magenta)\.de$/, 'T-Online'],
  [/@(proton(mail)?|pm)\.me$/, 'Proton'],
  [/@gmx\./, 'GMX'],
  [/@web\.de$/, 'WEB.DE'],
  [/@fastmail\./, 'Fastmail'],
]
/** Who an address belongs to, as far as one can see that. */
export const makerOf = (address: string) =>
  ENDS.find(([ends]) => ends.test(address.toLowerCase()))?.[1]
