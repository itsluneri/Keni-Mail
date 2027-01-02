const DOUBLE =
  /\.(co|com|org|net|gov|ac|edu|gob|or|ne|gv|asso|nom)\.(uk|au|nz|za|jp|kr|in|id|il|th|br|mx|ar|tr|sg|hk|tw|cn|my|ph|pl|ua|at|fr|es|ve|co|pe|eg|sa|ae|pk|bd|ng|ke|gh)$/i

export const FREE = new Set(
  `gmail.com googlemail.com outlook.com outlook.de hotmail.com hotmail.de hotmail.co.uk hotmail.fr live.com live.de msn.com
  yahoo.com yahoo.de yahoo.co.uk yahoo.fr ymail.com aol.com icloud.com me.com mac.com gmx.de gmx.net gmx.at gmx.ch gmx.com
  web.de t-online.de freenet.de mail.de posteo.de mailbox.org proton.me protonmail.com pm.me tutanota.com tuta.com tuta.io
  fastmail.com zoho.com mail.com mail.ru yandex.ru yandex.com qq.com 163.com 126.com laposte.net orange.fr free.fr libero.it
  hey.com duck.com arcor.de online.de kabelmail.de vodafonemail.de email.de bluewin.ch`.split(
    /\s+/,
  ),
)

export const hostOf = (address: string) => address.slice(address.lastIndexOf('@') + 1).toLowerCase()

export function siteOf(host: string) {
  const parts = host.toLowerCase().replace(/\.$/, '').split('.')
  return parts.slice(DOUBLE.test(host) ? -3 : -2).join('.')
}

export const nameOfSite = (site: string) => site.split('.')[0] ?? site

const SILENT =
  /(^|[._+-])(no[._-]?-?reply|do[._-]?not[._-]?reply|not?[._-]?answer|keine[._-]?antwort|nicht[._-]?antworten|ne[._-]?pas[._-]?repondre|mailer-daemon|postmaster|bounces?)($|[._+-]|\d)/i

export const isSilent = (address: string) =>
  SILENT.test(address.slice(0, Math.max(0, address.lastIndexOf('@'))))

/** An address a newsletter makes up for one single mail, like 1axc4n2-leni=keni.app@bf54x.example.net. Nobody reads
    what is sent there. */
export function isMadeUp(address: string) {
  const local = address.slice(0, Math.max(0, address.lastIndexOf('@')))
  if (/[^=]=[^=]+\.[a-z]{2,}$/i.test(local)) return true
  // Letters and digits that keep changing places, and a lot of them.
  return (local.match(/[a-z\d]{18,}/gi) ?? []).some(
    (part) => (part.match(/[a-z](?=\d)|\d(?=[a-z])/gi) ?? []).length >= 5,
  )
}

const ROLE =
  /(^|[._+-])(support|help|hilfe|service|kundenservice|kundendienst|contact|kontakt|info|hello|hallo|hi|care|team|office|feedback|news|newsletter|billing|sales|shop|orders?|mail|post|security|customer[._-]?(service|care))($|[._+-]|\d)/i

export const isRole = (address: string) =>
  isSilent(address) || ROLE.test(address.slice(0, Math.max(0, address.lastIndexOf('@'))))

export const nameOf = (who: { name: string; address: string }) => who.name || who.address

const FILE = /\.(pdf|docx?|xlsx?|pptx?|zip|png|jpe?g|gif|txt|csv|html?|[jt]sx?|md|ics)$/i

/** The site a link’s text names, at its start or written out as an address. */
export function shownHost(text: string) {
  const clean = text
    .replace(/\p{Cf}/gu, '')
    .trim()
    .slice(0, 300)
  const found =
    /(?:^|https?:\/\/|\bwww\.)((?:[\w-]+\.)+[a-z]{2,})(?=[/?#:\s]|$)/i.exec(clean)?.[1] ?? ''
  return FILE.test(found) ? '' : found.toLowerCase()
}

export function claim(text: string, url: string) {
  let host = url
  try {
    host = new URL(url).hostname
  } catch {}
  const says = shownHost(text)
  return { host, says: says && siteOf(says) !== siteOf(host) ? says : '' }
}
