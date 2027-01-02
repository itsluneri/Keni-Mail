import { FREE, hostOf, shownHost, siteOf } from '../shared/domain.ts'
import type { Address, Verdict } from '../shared/types.ts'
import { isPage, runs } from '../shared/files.ts'
import {
  borrows,
  imitates,
  isBrand,
  isCommon,
  owns,
  plainly,
  poses,
  signs,
  sounds,
  titled,
} from './brands.ts'
import type { FilePart } from './parse.ts'

export { borrows, imitates, isBrand }

export type Head = {
  spf: string
  dkim: string
  dmarc: string
  signed: string[]
  flagged: number
  bulk: boolean
  auto: boolean
  relayed?: boolean
  sensitive: string
  /** The site itself says that mail isn’t fake just because the check failed. */
  lax?: boolean
}

/** What stands between the semicolons, with the notes in brackets kept apart. */
function pieces(line: string) {
  let last = { text: '', note: '' }
  const out = [last]
  let depth = 0
  let quoted = false
  for (let at = 0; at < line.length; at++) {
    const one = line[at]
    if (one === '\\') at++
    else if (one === '"') quoted = !quoted
    else if (quoted) continue
    else if (one === '(') depth++
    else if (one === ')') depth = Math.max(0, depth - 1)
    else if (depth) last.note += one
    else if (one === ';') out.push((last = { text: '', note: '' }))
    else last.text += one
  }
  return out
}

type Result = { method: string; result: string; site: string; lax: boolean }
type Results = { server: string; found: Result[] }

/** Gmail and most others write "(p=NONE sp=NONE)" behind it, Outlook writes "action=none". */
const isLax = ({ text, note }: { text: string; note: string }) =>
  /\baction\s*=\s*none\b/i.test(text) ||
  (/\bp\s*=\s*none\b/i.test(note) && !/\b(sp|dis)\s*=\s*(quarantine|reject)\b/i.test(note))

function readResults(headers: Record<string, string>): Results[] {
  return (headers['authentication-results'] ?? '')
    .split('\n')
    .filter(Boolean)
    .slice(0, 12)
    .map((line) => {
      const parts = pieces(line.slice(0, 8000))
      const first = parts[0]?.text.trim().split(/\s/)[0]?.toLowerCase() ?? ''
      const found = parts.flatMap((part) => {
        const hit = /^\s*(spf|dkim|dmarc)\s*=\s*([a-z]+)/i.exec(part.text)
        if (!hit) return []
        const by = /\bheader\.(?:i|d)\s*=\s*@?([\w.-]+)/i.exec(part.text)?.[1] ?? ''
        return {
          method: (hit[1] ?? '').toLowerCase(),
          result: (hit[2] ?? '').toLowerCase(),
          site: by ? siteOf(by) : '',
          lax: isLax(part),
        }
      })
      return { server: first.includes('=') ? '' : siteOf(first), found }
    })
}

const GATES: Record<string, string> = {
  'gmail.com': 'google.com',
  'googlemail.com': 'google.com',
  'office365.com': '',
  'outlook.com': '',
  'icloud.com': 'icloud.com',
  'me.com': 'icloud.com',
  'yahoo.com': 'yahoo.com',
  'fastmail.com': 'messagingengine.com',
  'cloudflare.com': 'cloudflare.net',
}

export const gateOf = (host: string) => GATES[siteOf(host)]

export const gateIn = (headers: Record<string, string>) => readResults(headers)[0]?.server ?? null

export function readHead(headers: Record<string, string>, gate: string | null): Head {
  const all = readResults(headers)
  const ours =
    gate === null ? [] : gate ? all.filter((one) => one.server === gate) : all.slice(0, 1)
  const sure = ours.length > 0 && ours[0]?.server === gate
  const found = (sure ? ours : all.slice(0, 1)).flatMap((one) => one.found)
  const result = (method: string) => {
    const list = found.filter((one) => one.method === method).map((one) => one.result)
    if (method === 'dkim') return list.includes('pass') ? (sure ? 'pass' : '') : (list[0] ?? '')
    const worst = list.find((one) => one !== 'pass') ?? list[0] ?? ''
    return worst === 'pass' && !sure ? '' : worst
  }
  const signed = sure
    ? found
        .filter((one) => one.method === 'dkim' && one.result === 'pass' && one.site)
        .map((one) => one.site)
    : []
  const refused = found.filter((one) => one.method === 'dmarc' && one.result !== 'pass')
  const received = /^\s*(pass|fail|softfail|neutral|none)/i.exec(headers['received-spf'] ?? '')
  const level = Number(headers['x-ms-exchange-organization-scl'] ?? NaN)
  const status = headers['x-spam-status'] ?? ''
  const yes = /^\s*(yes|true)/i.test(headers['x-spam-flag'] ?? '') || /^\s*yes/i.test(status)
  const no = /^\s*no/i.test(status) || /^\s*no/i.test(headers['x-spam-flag'] ?? '')
  const mood = headers['sensitivity']?.trim().toLowerCase() ?? ''
  return {
    spf: result('spf') || (received?.[1]?.toLowerCase() ?? ''),
    dkim: signed.length ? 'pass' : result('dkim'),
    dmarc: result('dmarc'),
    signed,
    flagged: yes || level >= 5 ? 1 : no || level < 1 ? -1 : 0,
    bulk:
      !!headers['list-unsubscribe'] ||
      !!headers['list-id'] ||
      /^(bulk|list)$/i.test(headers.precedence ?? ''),
    auto: /^auto-/i.test(headers['auto-submitted'] ?? ''),
    relayed: !!headers['feedback-id'],
    sensitive: mood === 'personal' ? 'personal' : /private|confidential/.test(mood) ? mood : '',
    lax: sure && refused.length > 0 && refused.every((one) => one.lax),
  }
}

/** The checks say it came from somewhere else. */
export const forged = (head: Head | null) =>
  !!head && (head.dmarc === 'fail' || (/^(soft)?fail$/.test(head.spf) && head.dkim !== 'pass'))

export function verified(head: Head | null, from: string) {
  if (!head) return false
  if (head.dmarc) return head.dmarc === 'pass'
  return head.signed.includes(siteOf(hostOf(from)))
}

const MIXED =
  /\p{Script=Latin}[\p{Script=Cyrillic}\p{Script=Greek}]|[\p{Script=Cyrillic}\p{Script=Greek}]\p{Script=Latin}/u

const SCAMS: [RegExp, number][] = [
  [
    /(recorded you|i (have )?(hacked|infected) your|compromising video|dich (heimlich )?(gefilmt|aufgenommen)|deine kamera)/i,
    3.2,
  ],
  [
    /\b(next of kin|unclaimed (funds?|inheritance|estate)|beneficiary of|nicht beanspruchte|erbschaft von)\b/i,
    2.6,
  ],
  [
    /\b\d+([.,]\d+)?\s*(million|mio\.?)\s*(us\s*)?(dollars?|usd|euros?|eur|pounds)\b.{0,160}\b(transfer|donat|claim|fund|spende|überweis)/is,
    2.2,
  ],
  [
    /\b(seed phrase|recovery phrase|wallet (address|phrase)|send (the )?(btc|bitcoin|usdt)|bitcoin[- ]?(adresse|address))\b/i,
    2.4,
  ],
  [
    /\b(viagra|cialis|online casino|casino bonus|free spins|hot singles|adult dating|payday loan|sofortkredit ohne schufa|penis)\b/i,
    2.6,
  ],
  [
    /\b(you('ve| have) (been selected|won)|claim your (prize|reward|gift)|lottery winner|sie haben gewonnen|ihr gewinn)\b/i,
    1.6,
  ],
  [
    /\b(account|mailbox|card|konto|postfach|karte|zugang|profil)\b.{0,60}\b(suspended|locked|limited|restricted|deactivated|will expire|gesperrt|eingeschränkt|deaktiviert|läuft ab)\b/is,
    1.3,
  ],
  [
    /\b(verify|confirm|validate|bestätigen|verifizieren)\b.{0,40}\b(identity|password|account details|billing|identität|passwort|kontodaten|zahlungsdaten)\b/is,
    0.9,
  ],
  [/\b(within|innerhalb( von)?|in den nächsten)\s*(12|24|48|72)\s*(hours?|stunden|std)\b/i, 0.8],
  [
    /\b(parcel|package|shipment|paket|sendung)\b.{0,90}\b(customs|unpaid fee|outstanding fee|zollgebühr|zustellgebühr|nachzahlung|zoll)\b/is,
    1.3,
  ],
  [
    /\b(gift ?cards?|geschenkkarten?|gutscheinkarten?)\b.{0,120}\b(scratch|codes?|purchase|buy|kaufen|besorgen)\b/is,
    1.6,
  ],
  [
    /\b(guest post(ing)?|backlinks?|first page of google|seo (services|audit)|website redesign offer)\b/i,
    1.6,
  ],
  [/\b(password|passwort)\b.{0,40}\b(expires?|expired|läuft ab|abgelaufen)\b/is, 1.1],
  [
    /\b(mailbox|storage|quota|postfach|speicher)\b.{0,60}\b(full|exceeded|voll|überschritten)\b/is,
    1,
  ],
  [
    /\b(pending|undelivered|quarantined|withheld|zurückgehaltene) (messages?|e-?mails?|nachrichten)\b/i,
    1.1,
  ],
  [
    /\b(unpaid|outstanding|overdue|unbezahlte|offene) (toll|fine|parking|ticket|maut|bußgeld|strafzettel)/i,
    1.4,
  ],
  [/\b(tax refund|steuer(rück)?erstattung|remboursement d.imp[oô]ts?)\b/i, 1.2],
  [/\b(blue|verified|verification) (badge|check ?mark|tick)\b/i, 1.1],
  // “You were charged, call us if that wasn’t you.”
  [
    /\b(charged|renew(ed|al)|invoice|subscription|order)\b.{0,400}\b(cancel|refund|dispute|not authori[sz]e|wasn.t you)\b.{0,160}\(?\b8(00|33|44|55|66|77|88)\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/is,
    2,
  ],
]

const YOURS =
  /\b(your|deine?[mnrs]?|ihre?[mnrs]?|votre|vos|ton|tu|tus|su|sus|tuo|tua|suo|sua|seu|uw|je|jouw) (?:[\p{L}\d-]+ ){0,3}?(posts?|tweets?|videos?|vidéos?|reels?|stor(?:y|ies)|page|channel|accounts?|profile?|content|web ?site|ads?|listing|images?|photos?|uploads?|beitr(?:ag|äge)|seite|kanal|konto|kontos|inhalte?|anzeigen?|publications?|compte|contenu|publicaci(?:ón|ones)|cuenta|página|contenido|profilo|contenut[oi]|pagina|conta|publicaç(?:ão|ões)|conteúdo|bericht|kanaal)(?![\p{L}])/iu
const BREAKS =
  /(?<![\p{L}])(violat(?:e[sd]?|ing|ions?)|infring\p{L}*|breach\p{L}*|(?:does|do|did) not (?:align|comply|meet|follow)|(?:doesn|don|didn).t (?:align|comply|meet|follow)|goes against|went against|dmca|copyright|trademark|intellectual property|verst(?:öß|oß|oss|oess)\p{L}*|verletz\p{L}*|urheberrecht\p{L}*|markenrecht\p{L}*|enfrei\p{L}*|droits? d.auteur|infracci\p{L}*|infringe\p{L}*|derechos de autor|viola(?:zion[ei]|to|ção|ções|ción)|diritt[oi] d.autore|direitos autorais|schend\p{L}*|auteursrecht\p{L}*)(?![\p{L}])/iu
const RULES =
  /(?<![\p{L}])(standards?|guidelines|polic(?:y|ies)|terms|rules|copyright|dmca|trademark|intellectual property|richtlinien|gemeinschaftsstandards|nutzungsbedingungen|urheberrecht\p{L}*|markenrecht\p{L}*|règles|conditions|droits? d.auteur|normas|políticas?|derechos de autor|norme|regole|diritt[oi] d.autore|diretrizes|termos|direitos autorais|regels|richtlijnen|auteursrecht\p{L}*)(?![\p{L}])/iu
const CASE =
  /\b(dmca|copyright|trademark|violation|infringement|policy|case|urheberrecht\p{L}*|verstoß|verletzung)\b[\s:–-]{0,3}(?:(?:notice|claim|case|report|complaint|strike|meldung|fall)[\s:–-]{0,3})?(?:#|no\.?|nr\.?|id)?\s{0,2}#?\d{4,}/iu
const ANSWER =
  /(?<![\p{L}])(appeal|counter.?notice|explanation|dispute|review the (?:case|details|report|violation)|case details|(?:submit|file) an? (?:appeal|objection|request)|einspruch|widerspruch|stellungnahme|faire appel|contester|apel(?:ar|ación)|recurso|ricorso|contest(?:ar|azione)|bezwaar)(?![\p{L}])/iu
const SHUT = SCAMS[6]![0]

/** “Your post breaks our rules”: how much it sounds like that, in the same few lines. */
function accuses(text: string) {
  let best = 0
  for (const found of text.slice(0, 6000).matchAll(new RegExp(YOURS, 'giu'))) {
    const near = text.slice(Math.max(0, found.index - 160), found.index + 260)
    if (BREAKS.test(near) && RULES.test(near)) best = 1.6
    if (best) break
  }
  const numbered = CASE.test(text.slice(0, 1500))
  if (!best && !numbered) return 0
  return best + (numbered ? 1 : 0) + (ANSWER.test(text) ? 0.6 : 0)
}

/** Pages anybody can make in a minute, and links that hide where they go. */
const QUICK =
  /(^|\.)(vercel\.app|netlify\.app|pages\.dev|workers\.dev|r2\.dev|web\.app|firebaseapp\.com|herokuapp\.com|onrender\.com|glitch\.me|github\.io|gitlab\.io|blogspot\.com|weebly\.com|weeblysite\.com|wixsite\.com|wixstudio\.com|webflow\.io|framer\.app|framer\.website|carrd\.co|godaddysites\.com|square\.site|notion\.site|my\.canva\.site|typeform\.com|jotform\.com|forms\.gle|sites\.google\.com|docs\.google\.com|forms\.office\.com|t\.me|wa\.me|bit\.ly|tinyurl\.com|cutt\.ly|rebrand\.ly|is\.gd|rb\.gy|shorturl\.at|ow\.ly|lnkd\.in|qrco\.de)$/

export type Link = { shown: string; host: string; raw: string }

export function linksOf(html: string): Link[] {
  const out: Link[] = []
  const tag = /(?:[^>"']|"[^"]*"|'[^']*')*/y
  let looked = 0
  for (const found of html.matchAll(/<a\s/gi)) {
    if (++looked > 1500 || out.length > 300) break
    tag.lastIndex = 0
    const inside = tag.exec(html.slice(found.index + 2, found.index + 6000))?.[0] ?? ''
    const from = found.index + 3 + inside.length
    const href = /(?:^|\s)href\s{0,20}=\s{0,20}("[^"]*"|'[^']*'|[^\s"'>]+)/i.exec(inside)
    const raw = (href?.[1] ?? '')
      .replace(/^["']|["']$/g, '')
      .replace(/&amp;/g, '&')
      .trim()
    if (!/^https?:/i.test(raw)) continue
    let host = ''
    try {
      host = new URL(raw).hostname
    } catch {
      continue
    }
    const after = html.slice(from, from + 2000)
    const end = after.search(/<\/a\b/i)
    const text = (end < 0 ? after : after.slice(0, end))
      .replace(/<[^<>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .trim()
    out.push({ shown: shownHost(text), host, raw })
  }
  return out
}

export type Case = {
  me: string
  myName: string
  from: Address
  replyTo: Address[]
  subject: string
  text: string
  html: string
  files: Pick<FilePart, 'name'>[]
  head: Head | null
  known: boolean
  answersMe: boolean
  received: number
  trust: number
  twin: string
  learned: number | null
}

export type Judgement = { verdict: Verdict; score: number; why: string[] }

export function judge(it: Case): Judgement {
  const why: { text: string; weight: number }[] = []
  let score = 0
  let danger = false
  /** The reason with the highest rank is said first, normally that’s how much it weighs. */
  const add = (weight: number, text = '', rank = weight) => {
    score += weight
    if (text) why.push({ text, weight: rank })
  }
  const host = hostOf(it.from.address)
  const site = siteOf(host)
  const sure = verified(it.head, it.from.address)
  const failed =
    it.head?.dmarc === 'fail' ||
    (!!it.head && !it.head.dmarc && it.head.spf === 'fail' && it.head.dkim !== 'pass')
  const list = !!it.head?.bulk
  const name = it.from.name.trim()
  // Some sites sign part of their mail badly and say so. A famous name or somebody you know still
  // gets the full warning, and so does everything that looks wrong in another way too.
  const careless = !!it.head?.lax && it.head.spf === 'pass' && !it.known && !isBrand(site)

  if (it.trust > 0 && !failed) return { verdict: 'ok', score: 0, why: [] }
  if (it.trust < 0) return { verdict: 'spam', score: 10, why: ['You marked this sender as spam.'] }

  if (it.from.address === it.me && failed) {
    danger = true
    add(5, 'It uses your own address, but it didn’t come from you.')
  } else if (failed && !list) {
    danger = true
    add(careless ? 1.6 : 3.2, `It says it’s from ${host}, but that couldn’t be confirmed.`)
  } else if (sure) add(-1)
  else if (it.head?.dmarc === 'none' || it.head?.spf === 'softfail') add(0.4)

  if (it.head?.flagged === 1) add(3.6, 'Your mail provider thinks it’s spam.')
  if (it.head?.flagged === -1) add(-0.5)

  const copied = imitates(host)
  if (copied && !it.known) {
    danger = true
    add(4.2, `${host} looks like ${titled(copied)}, but it’s a different address.`)
  }
  const brand = borrows(name, site)
  if (brand && !copied && !it.known) {
    // Many people have “YouTube” in their name because that’s what they do.
    if (FREE.has(host) && (!isCommon(brand) || poses(name) === brand)) {
      danger = true
      add(4, `It’s signed “${name}”, but it comes from a private ${host} address.`)
    } else if (!sure || !list) {
      add(1.8, `It’s signed “${name}”, but it comes from ${host}.`)
      danger ||= !sure
    }
  }
  const inName = /(?<![\w.+-])[\w.+-]{1,64}@([\w-]+(?:\.[\w-]+)+)/.exec(name)
  if (inName?.[1] && siteOf(inName[1]) !== site) {
    danger = true
    add(3, `The name shows ${inName[0]}, but it comes from ${it.from.address}.`)
  }
  if (it.twin && !it.known) {
    danger = true
    add(2.4, `You know ${name} as ${it.twin}. This is another address.`)
  } else if (!it.known && name.includes(' ') && name.toLowerCase() === it.myName.toLowerCase())
    add(2.2, 'It uses your name.')
  if (
    MIXED.test(name) ||
    MIXED.test(it.subject) ||
    host.split('.').some((one) => one.startsWith('xn--'))
  )
    add(2.4, 'It mixes alphabets to look like something else.')
  const back = it.replyTo[0]
  if (back && !it.known && !FREE.has(host) && FREE.has(hostOf(back.address)))
    // Small shops often do this, and their mail often fails the check too. That alone isn’t spam.
    add(failed ? 1.5 : 2, `Replies would go to a private address, ${back.address}.`)

  const text = `${it.subject}\n${it.text.slice(0, 12_000)}`
    .normalize('NFKC')
    .replace(/[\p{Cf}\u034f]/gu, '')
  // Somebody says that your post breaks the rules, or that your account is locked.
  const accused = accuses(text)
  const threat = accused >= 1.6 || SHUT.test(text)
  const posed = poses(name)
  // Whose name that is. Newsletters write about such things too, so there it has to be the whole name.
  const said = list ? posed : brand || posed || (threat && !isBrand(site) ? signs(text) : '')
  const poser = threat && !!said && !owns(said, site) && !it.known
  if (poser) {
    danger = true
    add(
      2.8,
      `It warns you in the name of ${titled(said)}, but ${titled(said)} doesn’t write from ${host}.`,
      4.1,
    )
  }
  if (!copied && !it.known && sounds(host)) {
    danger ||= threat
    add(threat ? 2.4 : 1.4, `${host} is only made to sound official.`)
  }
  if (
    posed &&
    plainly(name) !== name.toLowerCase().normalize('NFC') &&
    !/^[\p{Script=Latin}\P{L}]*$/u.test(name)
  ) {
    danger = true
    if (!MIXED.test(name)) add(2.4, 'It mixes alphabets to look like something else.')
  }

  const links = linksOf(it.html)
  let opened = 0
  let quick = ''
  const seen = new Map<string, boolean>()
  const fake = (host: string) => {
    const known = seen.get(host) ?? !!imitates(host)
    seen.set(host, known)
    return known
  }
  for (const one of links) {
    if (!quick && QUICK.test(one.host.toLowerCase())) quick = one.host
    if (/^\d{1,3}(\.\d{1,3}){3}$/.test(one.host)) opened = Math.max(opened, 3)
    else if (/^https?:\/\/[^/?#]*@/i.test(one.raw)) opened = Math.max(opened, 4)
    else if (fake(one.host)) opened = Math.max(opened, 3.6)
    else if (one.shown && siteOf(one.shown) !== siteOf(one.host) && !sure) {
      opened = Math.max(opened, isBrand(siteOf(one.shown)) ? 3 : 1.4)
    }
  }
  if (quick && threat && !it.known && !isBrand(site)) {
    danger = true
    add(1.8, `Its link goes to ${quick}, where anybody can make a page.`)
  }
  if (opened) {
    danger ||= opened >= 3
    add(opened, 'Some links don’t go where they say.')
  }

  const program = it.files.find((one) => runs(one.name))
  const page = it.files.find((one) => isPage(one.name))
  if (program && !it.known) {
    danger = true
    add(4, `“${program.name}” can run on your computer.`)
  } else if (page && !it.known) {
    danger = true
    add(2.6, `“${page.name}” opens as a web page. Such files are often fake sign-ins.`)
  }

  // A real forum or host writes this as well, and then the mail is really from there.
  let scam = sure && !poser ? accused / 2 : accused
  for (const [pattern, weight] of SCAMS) if (pattern.test(text)) scam += weight
  if (scam)
    add(
      Math.min(sure && list && !poser ? 1.2 : 5.5, FREE.has(host) && scam >= 2 ? scam + 0.8 : scam),
      scam >= 1.5 ? 'It’s worded like a known scam.' : '',
    )
  const letters = it.subject.replace(/[^\p{L}]/gu, '')
  if (letters.length > 11 && letters === letters.toUpperCase()) add(0.6)
  if (/!{2,}|\${2,}|€{2,}/.test(it.subject)) add(0.5)
  if (!it.from.address) add(2, 'It has no sender.')

  if (it.learned !== null) {
    if (it.learned >= 0.99) add(3.6, 'It’s like mail you marked as spam.')
    else if (it.learned >= 0.94) add(2, 'It’s like mail you marked as spam.')
    else if (it.learned <= 0.12) add(-1.8)
  }
  if (it.received >= 3 && !failed) add(-1.4)

  if (it.answersMe && !failed && !program) return { verdict: 'ok', score, why: [] }
  if (it.known && !failed && !program) return { verdict: 'ok', score, why: [] }

  const reasons = why
    .filter((one) => one.weight >= 1.3)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3)
    .map((one) => one.text)
  const verdict: Verdict =
    score >= 5 && !it.known && !it.answersMe
      ? 'spam'
      : score < 2.8 || !reasons.length
        ? 'ok'
        : danger
          ? 'danger'
          : 'maybe'
  return { verdict, score, why: verdict === 'ok' ? [] : reasons }
}

export function tokensOf(it: {
  from: string
  name: string
  subject: string
  text: string
  html: string
}) {
  const out = new Set<string>()
  const words = (text: string, mark: string, limit: number) => {
    let n = 0
    for (const found of text.toLowerCase().matchAll(/[\p{L}\p{N}€$][\p{L}\p{N}'’€$-]{2,23}/gu)) {
      if (/^\d+$/.test(found[0])) continue
      out.add(mark + found[0])
      if (++n >= limit) break
    }
  }
  const host = hostOf(it.from)
  out.add(`from:${it.from}`)
  out.add(`site:${siteOf(host)}`)
  out.add(`end:${host.slice(host.lastIndexOf('.') + 1)}`)
  words(it.name, 'name:', 6)
  words(it.subject, 'subject:', 20)
  words(it.text, '', 260)
  for (const one of linksOf(it.html).slice(0, 40)) out.add(`link:${siteOf(one.host)}`)
  return [...out].slice(0, 320)
}

export type Count = { spam: number; ham: number }

export function likeness(tokens: string[], seen: Map<string, Count>, total: Count) {
  if (total.spam < 8 || total.ham < 30) return null
  const odds: number[] = []
  for (const token of tokens) {
    const one = seen.get(token)
    if (!one) continue
    const n = one.spam + one.ham
    if (n < 2) continue
    const bad = one.spam / total.spam
    const good = one.ham / total.ham
    const p = (0.5 * 0.45 + n * (bad / (bad + good))) / (0.45 + n)
    if (Math.abs(p - 0.5) > 0.12) odds.push(Math.min(0.995, Math.max(0.005, p)))
  }
  const best = odds.sort((a, b) => Math.abs(b - 0.5) - Math.abs(a - 0.5)).slice(0, 60)
  if (best.length < 6) return null
  const chi = (value: number, half: number) => {
    let term = Math.exp(-value)
    let sum = term
    for (let i = 1; i < half; i++) sum += term *= value / i
    return Math.min(1, sum)
  }
  const spam = 1 - chi(-best.reduce((sum, p) => sum + Math.log(1 - p), 0), best.length)
  const ham = 1 - chi(-best.reduce((sum, p) => sum + Math.log(p), 0), best.length)
  return (1 + spam - ham) / 2
}
