import iconv from 'iconv-lite'
import { splitQuote } from '../shared/quote.ts'

const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  copy: '©',
  reg: '®',
  trade: '™',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  bull: '•',
  middot: '·',
  euro: '€',
  pound: '£',
  laquo: '«',
  raquo: '»',
  zwnj: '',
  zwj: '',
  shy: '',
  auml: 'ä',
  ouml: 'ö',
  uuml: 'ü',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  szlig: 'ß',
  eacute: 'é',
  egrave: 'è',
  aacute: 'á',
  oacute: 'ó',
  ntilde: 'ñ',
  ccedil: 'ç',
}

export function decodeEntities(input: string) {
  return input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] === '#') {
      const code = body[1]?.toLowerCase() === 'x' ? parseInt(body.slice(2), 16) : +body.slice(1)
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ''
    }
    return NAMED[body] ?? whole
  })
}

function without(html: string, start: RegExp, end: RegExp, rest: boolean) {
  let out = ''
  let at = 0
  for (;;) {
    start.lastIndex = at
    const open = start.exec(html)
    if (!open) break
    end.lastIndex = open.index + open[0].length
    const close = end.exec(html)
    if (!close) {
      if (rest) return out + html.slice(at, open.index)
      break
    }
    out += html.slice(at, open.index)
    at = close.index + close[0].length
  }
  return out + html.slice(at)
}

export function htmlToText(html: string) {
  let text = without(html, /<!--/g, /-->/g, true)
  text = without(text, /<head\b/gi, /<\/head\b[^<>]*>/gi, false)
  text = without(text, /<style\b/gi, /<\/style\b[^<>]*>/gi, true)
  text = without(text, /<script\b/gi, /<\/script\b[^<>]*>/gi, true)
  text = without(text, /<title\b/gi, /<\/title\b[^<>]*>/gi, true)
  text = text
    .replace(/\s+/g, ' ')
    .replace(/<br\b[^<>]*>/gi, '\n')
    .replace(/<li\b[^<>]*>/gi, '\n- ')
    .replace(/<\/t[dh]\s*>/gi, ' ')
    .replace(/<\/(p|div|tr|h[1-6]|li|ul|ol|table|blockquote)\s*>/gi, '\n')
    .replace(/<[^<>]+>/g, '')
  return decodeEntities(text)
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

const JUNK = /https?:\/\/|&(\w+|#\d+);|\{[^}]*:[^}]*\}|^\s*\[(image|cid)/i
const VIEW =
  /^\W*(((can['’]t|cannot|having trouble|trouble|problems?) (read|view|see|display|viewing|reading)[^.?!|]{0,60}[.?!|]?\s*)?((view|read|open|see|click here to view)[^.|]{0,40}(browser|online|web version)|web ?version|(im|in)( ihrem| deinem)? browser (ansehen|anzeigen|öffnen|lesen)|online[- ]?(version|ansicht|ansehen|anzeigen)|webansicht|newsletter online lesen)\W*)/i

export function preview(html: string, text: string) {
  const own = text.trim()
  const start = splitQuote(own).visible.slice(0, 400)
  return snippetOf(html.trim() && (!start || JUNK.test(start)) ? htmlToText(html) : own)
}

export function snippetOf(text: string) {
  return decodeEntities(splitQuote(text).visible.slice(0, 6000))
    .replace(/<?https?:\/\/[^\s<>)\]]+>?/g, ' ')
    .replace(/\[(image|cid)[^\]]*\]/gi, ' ')
    .replace(/@?[\w.#*,\s>-]{0,80}\{[^{}]*:[^{}]*\}/g, ' ')
    .replace(/[([<]\s*[)\]>]/g, ' ')
    .replace(/[\u034f\u00ad\u200b-\u200f\u2060\ufeff]/g, '')
    .replace(/[-=_*]{4,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(VIEW, '')
    .replace(
      /\b(view|open|read) (this (e-?mail|message) )?(in|on) (your |the |a )?(web )?browser\b\W*/gi,
      '',
    )
    .replace(/^[|·•\s]+/, '')
    .slice(0, 240)
    .trim()
}

function decodeQuotedPrintable(input: Buffer) {
  const source = input
    .toString('latin1')
    .replace(/(?<![ \t])[ \t]+(\r?\n)/g, '$1')
    .replace(/=\r?\n/g, '')
  const bytes = source.replace(/=([0-9a-f]{2})/gi, (_, hex: string) =>
    String.fromCharCode(parseInt(hex, 16)),
  )
  return Buffer.from(bytes, 'latin1')
}

export function decodeTransfer(input: Buffer, encoding: string) {
  const kind = encoding.toLowerCase()
  if (kind === 'base64') return Buffer.from(input.toString('latin1'), 'base64')
  if (kind === 'quoted-printable') return decodeQuotedPrintable(input)
  return input
}

export function decodeText(input: Buffer, encoding: string, charset: string) {
  const bytes = decodeTransfer(input, encoding)
  const name = charset.toLowerCase().replace(/^x-/, '') || 'utf-8'
  if (name === 'us-ascii' || name === 'ascii') return bytes.toString('utf8')
  if (iconv.encodingExists(name)) return iconv.decode(bytes, name)
  try {
    return new TextDecoder(name).decode(bytes)
  } catch {
    return bytes.toString('utf8')
  }
}

export const plainHtml = (text: string) =>
  `<div>${text
    .trim()
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r?\n/g, '<br>')}</div>`

export function unflow(text: string, deleteSpace: boolean) {
  const out: string[] = []
  let open = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.startsWith(' ') ? raw.slice(1) : raw
    const soft = line.endsWith(' ') && line !== '-- '
    const piece = soft && deleteSpace ? line.slice(0, -1) : line
    if (open && !line.startsWith('>')) out[out.length - 1] += piece
    else out.push(piece)
    open = soft
  }
  return out.join('\n')
}

export function normalizeSubject(subject: string) {
  return subject.replace(/^\s*((re|fwd?|aw|wg|sv|antw)\s*(\[\d+\])?:\s*)+/i, '').trim()
}
