import { splitQuote } from './quote.ts'

/** What a mail wants, found with plain rules. A shorter copy of the desktop app’s sense.ts. */

const LINKS = /\bhttps?:\/\/\S+|\bwww\.\S+/gi
const SIGNED = /\n(?:-- ?\n|sent from my |von meinem \w+ gesendet)[\s\S]*$/i

const spoken = (text: string) =>
  splitQuote(text).visible.replace(SIGNED, '').replace(LINKS, ' ').slice(0, 6000)

const REQUEST = new RegExp(
  [
    String.raw`\b(could|can|would|will) (you|we)\b`,
    String.raw`\b(let me|let us) know\b`,
    String.raw`\btell me\b`,
    String.raw`\b(please|pls) (?!do not|don['’]t|note|find|see|disregard|ignore)\w+`,
    String.raw`\bget back to me\b`,
    String.raw`\b(looking forward to|waiting for|await) (your|hearing)`,
    String.raw`\bwhat do you think\b`,
    String.raw`\b(kannst|könntest|würdest|magst|hast) du\b`,
    String.raw`\b(können|könnten|würden|haben) sie\b`,
    String.raw`\b(sag|sagt|gib|gebt|geben sie|sagen sie) (mir|uns)\b`,
    String.raw`\bmelde? dich\b|\bmelden sie sich\b`,
    String.raw`\bbitte (?!nicht|beachte|ignorier|entschuldig)\w+`,
    String.raw`\b(freue mich|warte) auf (deine|ihre)\b`,
  ].join('|'),
  'i',
)
const HURRY =
  /\b(urgent(ly)?|asap|as soon as possible|time.sensitive|deadline|by (today|tonight|tomorrow|eod|end of day)|before (noon|lunch|tonight)|today|dringend|eilig|sofort|so bald wie möglich|bis (heute|morgen)|heute noch|frist)\b/i

/** 0 means it wants nothing, 1 an answer, 2 an answer soon. */
export function wants(subject: string, text: string): 0 | 1 | 2 {
  const said = spoken(text)
  const asked = /[\p{L}\p{N})"”’'][ ]?\?(?=\s|$|["”’')])/u.test(`${said}\n${subject}`)
  if (!asked && !REQUEST.test(said)) return 0
  return HURRY.test(`${subject}\n${said}`) ? 2 : 1
}

/** The sentence that asks for something, short enough for a card. */
export function asked(text: string) {
  const parts = spoken(text)
    .split(/\n+|(?<=[.!?…])\s+/)
    .map((one) => one.replace(/\s+/g, ' ').trim())
    .filter((one) => one.length > 5)
  const found = parts.find((one) => one.endsWith('?')) ?? parts.find((one) => REQUEST.test(one))
  if (!found) return ''
  return found.length > 140 ? `${found.slice(0, 139).trimEnd()}…` : found
}

const CODE =
  /(?<!\b(?:promo|discount|coupon|voucher|gift|zip|postal|post|area|country|source|error|qr|dress|rabatt|gutschein|aktions)[ -]?)(?:\b(?:code|passcode|pin|otp)\b(?! of\b)|(?:bestätigungs|sicherheits|anmelde|einmal|zugangs|verifizierungs)(?:code|kennwort|passwort))/gi
const NUMBER =
  /(?<![\w#€$£.,/+-])(?:[A-Z]{1,3}-)?(\d{3}[ -]\d{3}|\d{4,8}|(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{5,8})(?![\w€%]|[.,]\d|[ -]\d|:\d| ?(?:€|EUR|USD))/g
/** So many letters may stand between the word and the number. */
const NEAR = 70

/** The code from a mail that is there to sign someone in, without spaces. */
export function codeIn(subject: string, text: string) {
  const all = `${subject}\n${spoken(text)}`
  const words = [...all.matchAll(CODE)].map(
    (one) => [one.index, one.index + one[0].length] as const,
  )
  let best = { code: '', far: NEAR }
  for (const found of all.matchAll(NUMBER)) {
    const code = found[1]!.replace(/[ -]/g, '')
    if (/^(19|20)\d\d$/.test(code)) continue
    const start = found.index
    const end = start + found[0].length
    for (const [from, to] of words) {
      const far = start >= to ? start - to : from - end
      if (far >= 0 && far < best.far) best = { code, far }
    }
  }
  return best.code
}

/** Six digits are easier to read as two times three. */
export const spaced = (code: string) =>
  /^\d{6}$/.test(code) ? `${code.slice(0, 3)} ${code.slice(3)}` : code
