import { nameOfSite, siteOf } from '../shared/domain.ts'

/** Names scams like to use, and the sites that belong to them besides the one with the same name. */
const BRANDS: Record<string, string[]> = {
  paypal: [],
  amazon: ['amazonses.com', 'aws.com'],
  apple: ['icloud.com', 'itunes.com'],
  google: ['youtube.com', 'gmail.com', 'withgoogle.com'],
  microsoft: ['outlook.com', 'live.com', 'office.com', 'microsoftonline.com', 'office365.com'],
  netflix: [],
  spotify: [],
  dhl: ['deutschepost.de', 'dpdhl.com'],
  fedex: [],
  ebay: [],
  klarna: [],
  coinbase: [],
  binance: [],
  metamask: ['consensys.net', 'consensys.io'],
  facebook: ['facebookmail.com', 'meta.com', 'metamail.com', 'fb.com'],
  instagram: ['facebookmail.com', 'meta.com', 'metamail.com'],
  whatsapp: ['meta.com', 'facebookmail.com'],
  linkedin: [],
  ionos: ['1und1.de', 'united-internet.de'],
  strato: [],
  github: [],
  docusign: ['docusign.net'],
  dropbox: ['dropboxmail.com'],
  adobe: ['adobesign.com', 'echosign.com'],
  telekom: ['t-online.de', 'magenta.de', 'telekom-dienste.de'],
  vodafone: [],
  commerzbank: [],
  'deutsche bank': ['db.com', 'deutsche-bank.de'],
  postbank: [],
  revolut: [],
  wise: ['transferwise.com'],
  steam: ['steampowered.com', 'valvesoftware.com', 'steamcommunity.com'],
  elster: [],
  x: ['twitter.com'],
  twitter: ['x.com'],
  meta: ['metamail.com', 'facebook.com', 'facebookmail.com', 'instagram.com', 'whatsapp.com'],
  threads: ['facebookmail.com', 'instagram.com', 'meta.com', 'metamail.com'],
  youtube: ['google.com'],
  tiktok: ['bytedance.com'],
  twitch: [],
  discord: ['discordapp.com'],
  telegram: [],
  snapchat: ['snap.com'],
  reddit: ['redditmail.com'],
  pinterest: [],
  patreon: [],
  onlyfans: [],
  roblox: [],
  'epic games': ['epicgames.com'],
  shopify: ['shopifyemail.com', 'myshopify.com'],
  stripe: [],
  cloudflare: [],
  godaddy: ['secureserver.net'],
  openai: ['chatgpt.com'],
  chatgpt: ['openai.com'],
  zoom: ['zoom.us'],
  slack: ['slackhq.com'],
  notion: ['notion.so', 'makenotion.com'],
  airbnb: [],
  'booking com': ['booking.com'],
  kraken: [],
  ledger: [],
  'trust wallet': ['trustwallet.com'],
  chase: ['jpmorgan.com'],
  'wells fargo': ['wellsfargo.com'],
  'bank of america': ['bofa.com'],
  'american express': ['aexp.com'],
  usps: [],
  dpd: [],
  norton: ['gendigital.com', 'nortonlifelock.com'],
  mcafee: [],
}

/** Also ordinary words or names. They only count when somebody is called just that, or “… Support”. */
const WORDS = new Set(
  'x meta threads twitch stripe zoom slack notion kraken ledger chase norton telegram'.split(' '),
)
/** Ordinary words as well, which a real firm can have in its address next to another word. */
const COMMON = new Set([...WORDS, 'steam', 'wise', 'apple'])
/** A letter more or less can be another firm here, like patron and patreon. */
const EXACT = new Set(Object.keys(BRANDS).slice(Object.keys(BRANDS).indexOf('x')))

/** Something people also have in their own name. */
export const isCommon = (brand: string) => EXACT.has(brand)

/** What fake addresses are put together from, to sound like an office. */
const HOT =
  'account accounts appeal appeals case cases compliance copyright copyrights dmca guidelines infringement legal login moderation notice notices policy policies recovery safety secure security signin strike strikes suspension trademark verification verified verify violation violations'.split(
    ' ',
  )
const OFFICE = [
  ...HOT,
  ...'alert alerts billing business center centre claim claims community confirm contact department help helpcenter helpdesk mail media notification notifications notify online page pages portal report reports resolution review rights service services standards status support team ticket update'.split(
    ' ',
  ),
].sort((a, b) => b.length - a.length)
const hot = new Set(HOT)
const office = new Set(OFFICE)
/** What else can stand in the name of somebody who says they are that brand. */
const AROUND = new Set([
  ...OFFICE,
  ...'ads agent automated bot corp corporation creator creators customer da de do for from global gmbh inc info legal llc ltd no noreply of official platform platforms pro reply sicherheit staff system the trust und and us via kundenservice kundendienst'.split(
    ' ',
  ),
])

const HOME =
  /\.(com|de|net|org|eu|at|ch|fr|es|it|nl|be|pl|io|ca|us|co\.uk|com\.au|co\.jp|com\.br|se|dk|no|fi|ie|pt)$/

const key = (brand: string) => brand.replace(/\s/g, '')

/** How they write themselves, where that isn’t one capital letter per word. */
const WRITTEN: Record<string, string> = Object.fromEntries(
  'PayPal FedEx eBay DHL MetaMask WhatsApp LinkedIn IONOS GitHub DocuSign YouTube TikTok OnlyFans GoDaddy OpenAI ChatGPT Booking.com USPS DPD McAfee ELSTER STRATO'
    .split(' ')
    .map((one) => [one.toLowerCase().replace('.', ' '), one]),
)

export const titled = (brand: string) =>
  WRITTEN[brand] ?? brand.replace(/(^|\s)(?!of\b)\S/g, (one) => one.toUpperCase())

export function owns(brand: string, site: string) {
  return (nameOfSite(site) === key(brand) && HOME.test(site)) || !!BRANDS[brand]?.includes(site)
}

export const isBrand = (site: string) => Object.keys(BRANDS).some((brand) => owns(brand, site))

const TWINS: Record<string, string> = Object.fromEntries(
  Array.from('аaеeоoрpсcуyхxіiјjѕsкkмmтtвbнhԁdɡgɑaıiαaοoρpνvχxιiκkτtυu')
    .map((one, n, all) => [one, all[n + 1] ?? ''] as const)
    .filter((_, n) => n % 2 === 0),
)

/** How it looks, whatever alphabet or font it’s made of. */
export const plainly = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[\p{M}\p{Cf}]/gu, '')
    .toLowerCase()
    .replace(/[^ -~]/g, (one) => TWINS[one] ?? one)

const wordsOf = (name: string) =>
  plainly(name)
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()

/** The brand, if a name says nothing but that: “X”, “Meta Support”, “Instagram Copyright Center”. */
export function poses(name: string) {
  const words = ` ${wordsOf(name)} `
  return (
    Object.keys(BRANDS).find((brand) => {
      if (!words.includes(` ${brand} `)) return false
      const rest = words.replace(` ${brand} `, ' ').trim()
      return !rest || rest.split(' ').every((one) => AROUND.has(one) || /^\d+$/.test(one))
    }) ?? ''
  )
}

/** A brand in the name of somebody who writes from another site. */
export function borrows(name: string, site: string) {
  const words = ` ${wordsOf(name)} `
  const loose = Object.keys(BRANDS).find(
    (one) => !WORDS.has(one) && words.includes(` ${one} `) && !owns(one, site),
  )
  if (loose) return loose
  const posed = poses(name)
  return posed && !owns(posed, site) ? posed : ''
}

const skeleton = (word: string) =>
  word
    .toLowerCase()
    .replace(/rn/g, 'm')
    .replace(/vv/g, 'w')
    .replace(/0/g, 'o')
    .replace(/[1!|]/g, 'l')
    .replace(/i/g, 'l')
    .replace(/3/g, 'e')
    .replace(/5/g, 's')
    .replace(/-/g, '')

function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a === b) return a === b
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  let j = 0
  while (j < a.length - i && j < b.length - i && a.at(-1 - j) === b.at(-1 - j)) j++
  const left = Math.max(a.length, b.length) - i - j
  if (left <= 1) return true
  return a.length === b.length && left === 2 && a[i] === b[i + 1] && a[i + 1] === b[i]
}

/** The words an address is put together from, if it’s nothing but those. */
function taken(label: string, brand = '') {
  const all = brand ? [brand, ...OFFICE] : OFFICE
  const dead = new Set<number>()
  const from = (at: number): string[] | null => {
    if (at >= label.length) return []
    if (/[-\d]/.test(label[at]!)) return from(at + 1)
    if (dead.has(at)) return null
    for (const word of all) {
      const rest = label.startsWith(word, at) && from(at + word.length)
      if (rest) return [word, ...rest]
    }
    dead.add(at)
    return null
  }
  return from(0)
}

/** “policyviolation.com” or “copyright-appeal-center.net”: no firm, only the sound of one. */
export function sounds(host: string) {
  const words = taken(nameOfSite(siteOf(host))) ?? []
  return words.length > 1 && words.some((one) => hot.has(one))
}

/** The brand with such words around it: “instagramhelpcenter.com” or “policyviolation-x.com”. */
function dressed(label: string, brand: string) {
  const name = key(brand)
  const words = label.includes(name) ? taken(label, name) : null
  if (!words?.includes(name)) return false
  const around = words.filter((one) => one !== name)
  if (name.length > 1) return around.some((one) => (COMMON.has(brand) ? hot : office).has(one))
  // One letter is soon somewhere, so it has to stand alone or between more of them.
  return around.some((one) => hot.has(one)) && (label.split('-').includes(name) || !!around[1])
}

/** Microsoft puts this behind the addresses of others to check them. */
const PROXIES = new Set(['mcas.ms', 'mcas-gov.us'])

export function imitates(host: string) {
  const site = siteOf(host)
  const label = nameOfSite(site)
  const all = Object.keys(BRANDS)
  if (all.some((brand) => owns(brand, site))) return ''
  const before = host.toLowerCase().slice(0, -site.length)
  const below = before.split(/[.-]/)
  const parts = label.split('-')
  const official = before && sounds(site)
  for (const brand of all) {
    const name = key(brand)
    if (dressed(label, brand)) return brand
    if (!PROXIES.has(site) && `.${before}`.includes(`.${name}.com.`)) return brand
    if (below.includes(name) && (official || label.startsWith('com-'))) return brand
    if (name.length < 5) {
      if (label !== name && skeleton(label) === skeleton(name)) return brand
      continue
    }
    if (skeleton(label) === skeleton(name) && label !== name) return brand
    if (EXACT.has(brand)) continue
    if (name.length >= 6 && label !== name && near(label, name)) return brand
    if (parts.length > 1 && parts.some((one) => skeleton(one) === skeleton(name))) return brand
    if (below.includes(name) && parts.length > 1) return brand
  }
  return ''
}

/** Who a mail says it’s from at its end or its top: “© 2026 X Corp”, “The Instagram Team”. */
export function signs(text: string) {
  const low = plainly(text).replace(/\s+/g, ' ')
  return (
    Object.keys(BRANDS).find((brand) => {
      if (!low.includes(brand)) return false
      const it = `${brand}(?: corp| inc| platforms| llc)?`
      return new RegExp(
        `(?:©|\\(c\\)|copyright) ?(?:\\d{4})?[ ,-]*${it}\\b|\\b(?:the|your) ${it} (?:\\w+ )?(?:team|support|center|centre)\\b|\\b(?:delivered|sent) (?:to|by|from) (?:your )?${it}(?: account)?\\b|\\b(?:dein|ihr) ${it}[- ]team\\b`,
      ).test(low)
    }) ?? ''
  )
}
