import type { FetchMessageObject, MessageStructureObject } from 'imapflow'
import addressparser from 'nodemailer/lib/addressparser'
import { HEADERS } from './parse.ts'
import { decodeText, decodeTransfer } from './text.ts'

/** Mail can be built to be endless, so this is where reading stops. */
const DEEPEST = 20
const MOST_PARTS = 1000
const MOST_HEAD = 512_000

/** What only a mail server of one's own may say. Here whoever wrote the mail could have put it in. */
const CLAIMS = ['received-spf', 'x-spam-flag', 'x-spam-status', 'x-ms-exchange-organization-scl']

type Head = [name: string, value: string][]
type Value = { value: string; params: Record<string, string> }
type Piece = { from: number; to: number }

/** Where the head of a part ends, and where what it holds begins. */
function split(raw: Buffer, from: number, to: number): [end: number, start: number] {
  if (raw[from] === 10) return [from, from + 1]
  if (raw[from] === 13 && raw[from + 1] === 10) return [from, from + 2]
  let at = raw.indexOf(10, from)
  while (at !== -1 && at < to) {
    if (raw[at + 1] === 10) return [at + 1, Math.min(at + 2, to)]
    if (raw[at + 1] === 13 && raw[at + 2] === 10) return [at + 1, Math.min(at + 3, to)]
    at = raw.indexOf(10, at + 1)
  }
  return [to, to]
}

const readHeadLines = (raw: Buffer, from: number, to: number): Head =>
  raw
    .toString('utf8', from, Math.min(to, from + MOST_HEAD))
    .replace(/\r?\n(?=[ \t])/g, '')
    .split(/\r?\n/)
    .flatMap((line) => {
      const colon = line.indexOf(':')
      return colon > 0
        ? [[line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim()]]
        : []
    })

const first = (head: Head, name: string) => head.find(([one]) => one === name)?.[1] ?? ''

/** Names and subjects with other letters than English ones are written in small coded pieces. */
export function decodeWords(text: string) {
  return text
    .replace(/(=\?[^?\s]+\?[bq]\?[^?]*\?=)\s+(?==\?[^?\s]+\?[bq]\?[^?]*\?=)/gi, '$1')
    .replace(/(?:=\?[^?\s]+\?[bq]\?[^?]*\?=)+/gi, (run) => {
      const all: { charset: string; bytes: Buffer }[] = []
      for (const [, charset = '', way = '', data = ''] of run.matchAll(
        /=\?([^?\s]+)\?([bq])\?([^?]*)\?=/gi,
      )) {
        const name = charset.split('*')[0]!.toLowerCase()
        const bytes =
          way.toLowerCase() === 'b'
            ? Buffer.from(data, 'base64')
            : Buffer.from(
                data
                  .replace(/_/g, ' ')
                  .replace(/=([0-9a-f]{2})/gi, (_, hex: string) =>
                    String.fromCharCode(parseInt(hex, 16)),
                  ),
                'latin1',
              )
        const last = all.at(-1)
        // One letter can be cut in half between two of them.
        if (last?.charset === name) last.bytes = Buffer.concat([last.bytes, bytes])
        else all.push({ charset: name, bytes })
      }
      return all.map((one) => decodeText(one.bytes, '', one.charset)).join('')
    })
}

const percent = (text: string) =>
  Buffer.from(
    text.replace(/%([0-9a-f]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16))),
    'latin1',
  )

/** `text/plain; charset=utf-8; name="a.txt"`, also with a name that is cut into pieces. */
function readValue(text: string): Value {
  const end = text.indexOf(';')
  const value = (end === -1 ? text : text.slice(0, end)).trim().toLowerCase()
  const params: Record<string, string> = {}
  const cut = new Map<string, { at: number; coded: boolean; text: string }[]>()
  if (end !== -1)
    for (const [, name = '', quoted, plain = ''] of text
      .slice(end)
      .matchAll(/;\s*([^\s=;]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^;]*))/g)) {
      const said = quoted === undefined ? plain.trim() : quoted.replace(/\\(.)/g, '$1')
      const [, key = '', at, coded] = /^([^*]+)(?:\*(\d+))?(\*)?$/.exec(name.toLowerCase()) ?? []
      if (!key) continue
      if (at === undefined && !coded) params[key] ??= decodeWords(said)
      else
        cut.set(key, [...(cut.get(key) ?? []), { at: Number(at ?? 0), coded: !!coded, text: said }])
    }
  for (const [key, pieces] of cut) {
    pieces.sort((a, b) => a.at - b.at)
    const [, charset = '', rest = ''] = /^([^']*)'[^']*'(.*)$/s.exec(pieces[0]!.text) ?? []
    if (pieces[0]!.coded && charset) pieces[0]!.text = rest
    params[key] = decodeText(
      Buffer.concat(
        pieces.map((one) => (one.coded ? percent(one.text) : Buffer.from(one.text, 'utf8'))),
      ),
      '',
      charset || 'utf-8',
    )
  }
  return { value, params }
}

/** The parts between the lines with the boundary. */
function pieces(raw: Buffer, from: number, to: number, boundary: string) {
  const line = Buffer.from(`--${boundary}`)
  const out: Piece[] = []
  let open = -1
  let at = raw.indexOf(line, from)
  while (at !== -1 && at < to && out.length < MOST_PARTS) {
    const starts = at === from || raw[at - 1] === 10
    const after = at + line.length
    const last = raw[after] === 45 && raw[after + 1] === 45
    const eol = raw.indexOf(10, after)
    const end = eol === -1 || eol > to ? to : eol
    const clean = raw.toString('latin1', after + (last ? 2 : 0), Math.min(end, after + 200))
    if (starts && !clean.trim()) {
      if (open !== -1) {
        const edge = raw[at - 2] === 13 ? at - 2 : at - 1
        out.push({ from: open, to: Math.max(open, edge) })
      }
      open = last ? -1 : Math.min(end + 1, to)
      if (last) break
    }
    at = raw.indexOf(line, after)
  }
  // It broke off in the middle, and what is there still counts.
  if (open !== -1 && open < to) out.push({ from: open, to })
  return out
}

/** Reads a whole mail, into the same form a mail server tells about one. */
export function readMime(raw: Buffer, uid: number, came: number, flags: string[] = []) {
  const spots = new Map<string, Piece & { coding: string }>()
  let count = 0
  const walk = (from: number, to: number, part: string, depth: number): MessageStructureObject => {
    count++
    const [end, start] = split(raw, from, to)
    const head = readHeadLines(raw, from, end)
    const kind = readValue(first(head, 'content-type') || 'text/plain')
    const place = readValue(first(head, 'content-disposition'))
    const id = first(head, 'content-id')
    const type = /^[^\s/]+\/[^\s/]+$/.test(kind.value) ? kind.value : 'text/plain'
    const node = {
      type,
      parameters: kind.params,
      size: to - start,
      encoding: first(head, 'content-transfer-encoding').split(/[\s;]/)[0]!.toLowerCase() || '7bit',
      ...(place.value && { disposition: place.value, dispositionParameters: place.params }),
      ...(id && { id }),
    } as MessageStructureObject
    const { boundary } = kind.params
    if (type.startsWith('multipart/') && boundary && depth < DEEPEST) {
      const inside = pieces(raw, start, to, boundary).slice(0, Math.max(0, MOST_PARTS - count))
      if (inside.length) {
        if (part) node.part = part
        node.childNodes = inside.map((one, at) =>
          walk(one.from, one.to, part ? `${part}.${at + 1}` : String(at + 1), depth + 1),
        )
        return node
      }
    }
    if (type.startsWith('multipart/')) node.type = 'text/plain'
    node.part = part || '1'
    spots.set(node.part, { from: start, to, coding: node.encoding ?? '' })
    return node
  }
  const structure = walk(0, raw.length, '', 0)
  const head = readHeadLines(raw, 0, split(raw, 0, raw.length)[0])
  const people = (name: string) =>
    head
      .filter(([one]) => one === name)
      .flatMap(([, value]) => addressparser(value, { flatten: true }))
      .map((one) => ({ name: decodeWords(one.name ?? ''), address: one.address ?? '' }))
  const sent = new Date(first(head, 'date').replace(/\s*\([^()]*\)\s*$/, ''))
  // Only the first result is from the server that took the mail in. Anything below came along with it.
  const results = head.find(([name]) => name === 'authentication-results')
  const kept = [
    ...(results ? [results] : []),
    ...head.filter(
      ([name]) =>
        HEADERS.includes(name) && name !== 'authentication-results' && !CLAIMS.includes(name),
    ),
  ]
  const message = {
    uid,
    seq: uid,
    flags: new Set(flags),
    internalDate: new Date(came),
    envelope: {
      subject: decodeWords(first(head, 'subject')),
      messageId: first(head, 'message-id'),
      inReplyTo: first(head, 'in-reply-to'),
      from: people('from'),
      to: people('to'),
      cc: people('cc'),
      replyTo: people('reply-to'),
      ...(Number.isNaN(sent.getTime()) ? {} : { date: sent }),
    },
    headers: Buffer.from(kept.map(([name, value]) => `${name}: ${value}`).join('\r\n')),
    bodyStructure: structure,
  } as FetchMessageObject
  return {
    message,
    /** What a part holds, still in the coding it came in. */
    part(name: string) {
      const spot = spots.get(name)
      return spot && raw.subarray(spot.from, spot.to)
    },
    /** The same, as the file it is. */
    file(name: string) {
      const spot = spots.get(name)
      return spot && decodeTransfer(raw.subarray(spot.from, spot.to), spot.coding)
    },
  }
}
