import { escapeHtml } from './escape.ts'

export type Inline = { from: number; size: number; end: number; tag: string; href?: string }
export type Block = 'h1' | 'h2' | 'h3' | 'ul' | 'ol' | 'blockquote'

const DEPTH = 8
const REACH = 1000
const WORD = /[\p{L}\p{N}]/u
const LINK = /!?\[([^[\]\n]{1,500})\]\(([^()\s]{1,2000})\)/y
const ENDS_IN_LINK = /\[([^[\]\n]{1,300})\]\(([^()\s]{1,600})\)$/
const URL = /https?:\/\/[^\s<>"]+/y
const ITEM = /^([ \t]*)(?:[-*+]|(\d{1,9})[.)])[ \t]+(?=\S)/
const RULE = /^ {0,3}([-*_])(?: *\1){2,} *$/
const FENCE = /^ {0,3}(```|~~~)/
const HEADING = /^(#{1,6})[ \t]+(?=\S)/
const QUOTE = /^ {0,3}> ?/

export function web(address: string) {
  const typed = address.trim()
  if (/^(https?:\/\/|mailto:)/i.test(typed)) return typed
  if (/^[\w.+-]{1,64}@[\w.-]{1,250}$/.test(typed)) return `mailto:${typed}`
  if (/^[a-z\d][a-z\d-]{0,62}(\.[a-z\d-]{1,63}){1,8}([/?#:]|$)/i.test(typed))
    return `https://${typed}`
  return ''
}

const link = (href: string, inner: string) => `<a href="${escapeHtml(href)}">${inner}</a>`

function address(text: string, from: number) {
  URL.lastIndex = from
  const url = URL.exec(text)?.[0] ?? ''
  let end = url.length
  while (end > 0 && '.,;:!?)*_~'.includes(url[end - 1] ?? '')) end--
  return url.slice(0, end)
}

export function inline(text: string): string {
  const out: string[] = []
  const open: { mark: string; at: number }[] = []
  let done = 0
  const put = (html: string, from: number, to: number) => {
    out.push(escapeHtml(text.slice(done, from)), html)
    done = to
    TOKEN.lastIndex = to
  }
  const isOpen = (mark: string) => open.some((one) => one.mark === mark)
  const close = (mark: string) => {
    const at = open.findLastIndex((one) => one.mark === mark)
    const tag = mark === '~~' ? 's' : mark.length === 2 ? 'b' : 'i'
    out[open[at]?.at ?? 0] = `<${tag}>`
    open.length = at
    return `</${tag}>`
  }
  const marks = (from: number, to: number) => {
    const sign = text[from] ?? ''
    const pair = sign + sign
    const starts = !WORD.test(text[from - 1] ?? ' ') && /\S/.test(text[to] ?? ' ')
    const ends = !WORD.test(text[to] ?? ' ') && /\S/.test(text[from - 1] ?? ' ')
    let at = from
    while (at < to) {
      const left = to - at
      const inner = ends && open.at(-1)?.mark === sign && left % 2 === 1
      const wide = left > 1 && !inner && ((ends && isOpen(pair)) || !(ends && isOpen(sign)))
      const mark = sign === '~' || wide ? pair : sign
      if (ends && isOpen(mark)) put(close(mark), at, at + mark.length)
      else if (starts && !isOpen(mark)) {
        put(mark, at, at + mark.length)
        open.push({ mark, at: out.length - 1 })
      }
      at += mark.length
    }
  }
  const TOKEN = /\\[!-/:-@[-`{-~]|`+|!?\[|https?:\/\/|\*+|_+|~~/g
  for (let hit = TOKEN.exec(text); hit; hit = TOKEN.exec(text)) {
    const from = hit.index
    const to = from + hit[0].length
    const sign = hit[0][0] ?? ''
    if (sign === '\\') put(escapeHtml(text[from + 1] ?? ''), from, to)
    else if (sign === '`') {
      const end = to - from === 1 ? text.indexOf('`', to) : -1
      if (end > to) put(`<code>${escapeHtml(text.slice(to, end))}</code>`, from, end + 1)
    } else if (hit[0].endsWith('[')) {
      LINK.lastIndex = from
      const found = LINK.exec(text)
      const href = found && web(found[2] ?? '')
      if (href) put(link(href, inline(found[1] ?? '')), from, from + found[0].length)
    } else if (sign === 'h') {
      const url = address(text, from)
      if (url.length > to - from) put(link(url, escapeHtml(url)), from, from + url.length)
    } else if (to - from <= 3) marks(from, to)
  }
  out.push(escapeHtml(text.slice(done)))
  return out.join('')
}

function list(lines: string[], from: number) {
  const out: string[] = []
  const tags: string[] = []
  const steps: number[] = []
  let at = from
  for (; at < lines.length; at++) {
    const line = lines[at] ?? ''
    const item = ITEM.exec(line)
    if (!item) {
      const next = lines[at + 1] ?? ''
      if (!line.trim() && ITEM.test(next)) continue
      if (!line.trim() || !/^[ \t]{2}/.test(line)) break
      out.push(`<br>${inline(line.trim())}`)
      continue
    }
    const indent = (item[1] ?? '').replace(/\t/g, '    ').length
    while (steps.length > 1 && indent < (steps.at(-1) ?? 0)) steps.pop()
    if (!steps.length || (indent >= (steps.at(-1) ?? 0) + 2 && steps.length < DEPTH))
      steps.push(indent)
    const tag = item[2] ? 'ol' : 'ul'
    while (tags.length > steps.length) out.push(`</li></${tags.pop()}>`)
    if (tags.length < steps.length) {
      tags.push(tag)
      out.push(`<${tag}><li>`)
    } else if (tags.at(-1) !== tag) {
      out.push(`</li></${tags.pop()}><${tag}><li>`)
      tags.push(tag)
    } else out.push('</li><li>')
    const text = line
      .slice(item[0].length)
      .replace(/^\[ \] /, '☐ ')
      .replace(/^\[x\] /i, '☑ ')
    out.push(inline(text))
  }
  while (tags.length) out.push(`</li></${tags.pop()}>`)
  return { html: out.join(''), next: at }
}

const isRow = (line: string) => {
  const it = line.trim()
  return it.length > 2 && it.startsWith('|') && it.endsWith('|')
}

function blocks(lines: string[], depth: number): string {
  const out: string[] = []
  const many = (from: number, test: (line: string) => boolean) => {
    let to = from
    while (to < lines.length && test(lines[to] ?? '')) to++
    return to
  }
  let at = 0
  while (at < lines.length) {
    const line = lines[at] ?? ''
    const fence = FENCE.exec(line)?.[1]
    const heading = HEADING.exec(line)
    if (fence) {
      const end = many(at + 1, (one) => FENCE.exec(one)?.[1] !== fence)
      out.push(`<pre>${escapeHtml(lines.slice(at + 1, end).join('\n'))}</pre>`)
      at = end + 1
    } else if (heading) {
      const tag = `h${Math.min(heading[1]?.length ?? 1, 4)}`
      out.push(`<${tag}>${inline(line.slice(heading[0].length))}</${tag}>`)
      at++
      if (!lines[at]?.trim()) at++
    } else if (RULE.test(line)) {
      out.push('<hr>')
      at++
      if (!lines[at]?.trim()) at++
    } else if (depth < DEPTH && QUOTE.test(line)) {
      const end = many(at, (one) => QUOTE.test(one))
      const inside = lines.slice(at, end).map((one) => one.replace(QUOTE, ''))
      out.push(`<blockquote>${blocks(inside, depth + 1)}</blockquote>`)
      at = end
    } else if (ITEM.test(line)) {
      const { html, next } = list(lines, at)
      out.push(html)
      at = next
    } else if (isRow(line) && isRow(lines[at + 1] ?? '')) {
      const end = many(at, isRow)
      out.push(`<pre>${escapeHtml(lines.slice(at, end).join('\n'))}</pre>`)
      at = end
    } else if (line.trim()) {
      out.push(`<div>${inline(line)}</div>`)
      at++
    } else {
      at = many(at, (one) => !one.trim())
      if (at < lines.length && out.length) out.push('<div><br></div>')
    }
  }
  return out.join('')
}

export const markdownToHtml = (source: string) =>
  blocks(source.replace(/\r\n?/g, '\n').split('\n'), 0)

export function looksMarkdown(text: string) {
  if (
    /^(#{1,6}[ \t]+\S|```|> ?\S)/m.test(text) ||
    /\*\*[^\s*][^*\n]{0,500}\*\*/.test(text) ||
    /`[^`\n]{1,500}`/.test(text) ||
    /\[[^[\]\n]{1,500}\]\(https?:\/\/[^()\s]{1,2000}\)/.test(text)
  )
    return true
  let items = 0
  for (const line of text.split('\n')) if (ITEM.test(line) && ++items > 1) return true
  return false
}

export function lineStart(line: string): Block | '' {
  if (/^#{1,3}$/.test(line)) return `h${line.length}` as Block
  if (/^[-*+]$/.test(line)) return 'ul'
  if (/^1[.)]$/.test(line)) return 'ol'
  return line === '>' ? 'blockquote' : ''
}

export function closing(whole: string): Inline | null {
  const text = whole.slice(-REACH)
  const shift = whole.length - text.length
  const sign = text.at(-1) ?? ''
  if (sign === ')') {
    const found = ENDS_IN_LINK.exec(text)
    const href = found && web(found[2] ?? '')
    if (!href) return null
    const size = (found[1] ?? '').length
    return {
      from: shift + found.index,
      size: 1,
      end: text.length - found.index - 1 - size,
      tag: 'a',
      href,
    }
  }
  if (!'*_~`'.includes(sign) || !sign) return null
  const double = sign !== '`' && text.at(-2) === sign
  if (sign === '~' && !double) return null
  const mark = double ? sign + sign : sign
  const size = mark.length
  const last = text.length - size
  const from = text.lastIndexOf(mark, last - size - 1)
  if (from < 0) return null
  const inside = text.slice(from + size, last)
  const before = text[from - 1] ?? ' '
  if (!WORD.test(inside) || /^\s|\s$/.test(inside) || inside.at(-1) === sign) return null
  if (WORD.test(before) || (!double && before === sign)) return null
  const tag = sign === '`' ? 'code' : sign === '~' ? 's' : double ? 'b' : 'i'
  return { from: shift + from, size, end: size, tag }
}
