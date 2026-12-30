import DOMPurify from 'dompurify'
import { escapeHtml as escape, textToHtml } from '../shared/escape.ts'
import type { Message } from '../shared/types.ts'
import { settle } from './settle.ts'

const QUOTES =
  '.gmail_quote_container, .gmail_quote, .lm-quote, blockquote[type="cite"], .moz-cite-prefix, #divRplyFwdMsg, #appendonsend, .protonmail_quote, .yahoo_quoted, #mail-editor-reference-message-container'
const FORBID =
  'script style iframe frame object embed form input button select textarea meta link base title audio video svg math'.split(
    ' ',
  )
const SIMPLE =
  'p br div span a b strong i em u s strike del ul ol li blockquote pre code h1 h2 h3 h4 hr img'.split(
    ' ',
  )
const CLEAR = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'
const TRACKER =
  /\/(wf\/open|track\/open|open\.(aspx|php|gif)|pixel\.(gif|png)|beacon\.gif)\b|[?&](type|event)=open\b/i

export type Prepared = {
  kind: 'simple' | 'full'
  body: string
  css: string
  root: string
  quote: string
  remote: number
}

export function cleanSimple(html: string) {
  const clean = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: SIMPLE,
    ALLOWED_ATTR: ['href', 'src', 'alt'],
    ALLOWED_URI_REGEXP: /^(https?:|mailto:|tel:|data:image\/)/i,
    RETURN_DOM: true,
  }) as HTMLElement
  clean.querySelectorAll('img:not([src^="data:" i])').forEach((one) => one.remove())
  return clean.innerHTML
}

const HEIGHTS =
  /(^|[;{\s"'])((?:min-|max-)?height)\s*:[^;}"']{0,200}\d(?:[dsl]?vh|vmin|vmax)[^;}"']{0,200}/gi

export function cleanCss(text: string) {
  return text
    .replace(/<!--|-->|<!\[CDATA\[|\]\]>/g, ' ')
    .replace(/\/\*[\s\S]*?(?:\*\/|$)/g, ' ')
    .replace(/@import\s+(url\([^)]{0,2000}\)|"[^"]*"|'[^']*')[^;{}]*;?/gi, '')
    .replace(/@(charset|namespace)[^;{}]*;/gi, '')
    .replace(/@font-face\s*\{[^}]*(?:\}|$)/gi, '')
    .replace(HEIGHTS, '$1')
    .replace(/position\s*:\s*(fixed|sticky)/gi, 'position:static')
    .replace(/</g, '\\3c ')
}

function markQuotes(root: HTMLElement) {
  const first = root.querySelector(QUOTES)
  if (!first) return
  const before = root.ownerDocument.createRange()
  before.setStart(root, 0)
  before.setEndBefore(first)
  if (!before.toString().trim() && !before.cloneContents().querySelector('img')) return
  first.setAttribute('data-quote', '')
  let node: Element | null = first
  while (node && node !== root) {
    let next = node.nextElementSibling
    while (next) {
      if (next.matches(QUOTES) || first.matches('#divRplyFwdMsg, #appendonsend, .moz-cite-prefix'))
        next.setAttribute('data-quote', '')
      next = next.nextElementSibling
    }
    node = node.parentElement
  }
}

function pixels(image: Element, name: 'width' | 'height') {
  const style = new RegExp(`(?:^|;)\\s*${name}\\s*:\\s*([\\d.]+)px`, 'i').exec(
    image.getAttribute('style') ?? '',
  )
  const own = /^\s*([\d.]+)(px)?\s*$/.exec(image.getAttribute(name) ?? '')
  const found = style?.[1] ?? own?.[1]
  return found === undefined ? null : Number(found)
}

function settleImage(image: HTMLImageElement) {
  const source = image.getAttribute('src') ?? ''
  if (/^cid:/i.test(source)) {
    let cid = source.slice(4)
    try {
      cid = decodeURIComponent(cid)
    } catch {}
    image.removeAttribute('src')
    image.setAttribute('data-cid', cid)
    return
  }
  const width = pixels(image, 'width')
  const height = pixels(image, 'height')
  const web = /^https?:/i.test(source)
  if (web && ((width !== null && width <= 1) || (height !== null && height <= 1)))
    image.setAttribute('src', CLEAR)
  else if (web && (TRACKER.test(source) || /display\s*:\s*none/i.test(image.style.cssText)))
    image.setAttribute('src', CLEAR)
  if (width !== null && width > 640 && (height === null || height > 40)) {
    image.style.maxWidth = '100%'
    image.style.height = 'auto'
  }
  image.setAttribute('decoding', 'async')
}

const attributes = (from: Element, names: string[]) =>
  names
    .map((name) => {
      const value = from.getAttribute(name)
      return value ? ` ${name}="${escape(value)}"` : ''
    })
    .join('')

const isBlank = (node: ChildNode) =>
  node.nodeType === Node.COMMENT_NODE ||
  (!node.textContent?.trim() &&
    !/^(IMG|HR)$/.test(node.nodeName) &&
    !(node as Partial<Element>).querySelector?.('img, hr'))

function trimEnds(body: HTMLElement) {
  while (body.firstChild && isBlank(body.firstChild)) body.firstChild.remove()
  while (body.lastChild && isBlank(body.lastChild)) body.lastChild.remove()
}

function clean(html: string) {
  const source = new DOMParser().parseFromString(html, 'text/html')
  const css = [...source.querySelectorAll('style')]
    .map((one) => cleanCss(one.textContent ?? ''))
    .join('\n')
  source.querySelectorAll('style').forEach((one) => one.remove())
  const body = DOMPurify.sanitize(source.body, {
    RETURN_DOM: true,
    FORBID_TAGS: FORBID,
    FORBID_ATTR: ['srcset', 'ping', 'autofocus', 'contenteditable'],
  }) as unknown as HTMLElement
  return { css, body }
}

export function prepare(html: string): Prepared {
  const { css, body } = clean(html)

  body.querySelectorAll('img').forEach(settleImage)
  for (const link of body.querySelectorAll('a[href]')) link.setAttribute('target', '_blank')
  for (const image of body.querySelectorAll('img[src^="http"]'))
    image.setAttribute('crossorigin', 'anonymous')
  for (const one of body.querySelectorAll('[title]')) one.removeAttribute('title')
  for (const one of [body, ...body.querySelectorAll<HTMLElement>('[style*="v" i]')]) {
    const own = one.getAttribute('style')
    if (own && /\d([dsl]?vh|vmin|vmax)|fixed|sticky/i.test(own))
      one.setAttribute(
        'style',
        own.replace(HEIGHTS, '$1').replace(/position\s*:\s*(fixed|sticky)/gi, 'position:static'),
      )
  }

  const styled =
    `${css}${body.outerHTML}`.match(/url\(\s*(?:(?:&quot;|["'])\s*)?https?:/gi)?.length ?? 0
  const remote = body.querySelectorAll('img[src^="http" i], [background^="http" i]').length + styled
  const rich =
    remote > 0 ||
    !!css.trim() ||
    !!body.querySelector('table, font, center, [bgcolor], [background], [data-cid]') ||
    /background(-color)?\s*:|position\s*:|(max-)?width\s*:/i.test(body.innerHTML)

  markQuotes(body)
  if (rich)
    return {
      kind: 'full',
      body: body.innerHTML,
      css,
      root: attributes(body, ['style', 'class', 'id', 'bgcolor', 'background', 'text', 'dir']),
      quote: body.querySelector('[data-quote]') ? 'yes' : '',
      remote,
    }
  const quoted = [...body.querySelectorAll('[data-quote]')].filter(
    (one) => !one.parentElement?.closest('[data-quote]'),
  )
  const quote = quoted.map((one) => one.outerHTML).join('')
  quoted.forEach((one) => one.remove())
  trimEnds(body)
  return {
    kind: 'simple',
    body: cleanSimple(body.innerHTML),
    css: '',
    root: '',
    quote: cleanSimple(quote),
    remote: 0,
  }
}

function withoutImages(content: string) {
  const page = new DOMParser().parseFromString(content, 'text/html')
  for (const image of page.querySelectorAll('img:not([src^="data:" i]):not([data-cid])')) {
    const text = image.getAttribute('alt')?.trim()
    if (!text) {
      image.remove()
      continue
    }
    const note = page.createElement('span')
    note.className = 'lm-image'
    note.textContent = text
    image.replaceWith(note)
  }
  return page.body.innerHTML
}

const FAR = /https?:|\/\/|\\/i
const HARMLESS = /^(href|target|alt|title|class|id|dir|lang|cite|data-|aria-)/

/** Whether drawing it could load something from the web. Anything unclear counts as yes. */
export function reaches(it: Prepared) {
  if (it.kind === 'simple') return false
  if (FAR.test(it.css) || FAR.test(it.root)) return true
  const page = new DOMParser().parseFromString(it.body, 'text/html')
  return [...page.body.querySelectorAll('*')].some((one) =>
    [...one.attributes].some(({ name, value }) => !HARMLESS.test(name) && FAR.test(value)),
  )
}

/** The same mail for paper: always light, and closed off so its styles stay inside. */
export function printBody(
  it: Prepared,
  { images, quote, inline }: { images: boolean; quote: boolean; inline: Record<string, string> },
) {
  const page = new DOMParser().parseFromString(
    images || it.kind === 'simple' ? it.body : withoutImages(it.body),
    'text/html',
  )
  for (const image of page.querySelectorAll('img[data-cid]')) {
    const found = inline[image.getAttribute('data-cid') ?? '']
    if (found) image.setAttribute('src', found)
    else image.remove()
  }
  if (!quote) for (const one of page.querySelectorAll('[data-quote]')) one.remove()
  const body = page.body.innerHTML
  if (it.kind === 'simple') return `<div>${body}${quote ? it.quote : ''}</div>`
  const css = it.css
    .replace(/\(\s*prefers-color-scheme\s*:\s*dark\s*\)/gi, '(width<0px)')
    .replace(/\(\s*prefers-color-scheme\s*:\s*light\s*\)/gi, '(min-width:0)')
    // There is no page in here, only a box that stands for it.
    .replace(/(^|[\s,{}>])(?:html|body|:root)(?=[\s,{.:#>[])/gi, '$1.lm-page')
    .replace(/<\/style/gi, '')
  return `<div><template shadowrootmode="open"><style>img{max-width:100%}a{color:#2454e6}blockquote{margin:0;padding-left:12px;border-left:2px solid #ccc}table{font-size:inherit}</style><style>${css}</style><div class="lm-page"><div${it.root}>${body}</div></div></template></div>`
}

export type FrameOptions = { images: boolean; quote: boolean; dark: boolean }

export const hasDark = (it: Prepared) => /prefers-color-scheme\s*:\s*dark/i.test(it.css)

export function frameDocument(it: Prepared, { images, quote, dark }: FrameOptions) {
  const sources = images ? 'data: https:' : 'data:'
  const css = it.css
    .replace(/\(\s*prefers-color-scheme\s*:\s*dark\s*\)/gi, dark ? '(min-width:0)' : '(width<0px)')
    .replace(/\(\s*prefers-color-scheme\s*:\s*light\s*\)/gi, dark ? '(width<0px)' : '(min-width:0)')
  const shown = images ? it.body : withoutImages(it.body)
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${sources}; style-src 'unsafe-inline'; font-src data:; upgrade-insecure-requests">
<style>img[data-cid]:not([src]){visibility:hidden!important}
html{padding:0 20px 20px;color-scheme:${dark ? 'dark' : 'light'}}
body{font:15px/1.6 -apple-system,"Segoe UI",Helvetica,Arial,sans-serif;color:${dark ? '#dedee1' : '#1d1d20'};overflow-wrap:break-word;-webkit-font-smoothing:antialiased}
.lm-image{display:inline-block;padding:4px 10px;border-radius:6px;background:rgb(128 128 128 / 14%);color:inherit;opacity:.8;font:13px/20px -apple-system,sans-serif}
a{color:${dark ? '#8fb0ff' : '#2454e6'}}
blockquote{margin:0;padding-left:12px;border-left:2px solid rgb(128 128 128 / 35%)}
pre{white-space:pre-wrap}
table{font-size:inherit}
::selection{background:${dark ? 'rgb(91 135 255 / 38%)' : 'rgb(36 84 230 / 20%)'}}
</style>
<style>${css}</style>
<style>
html,body{height:auto!important;min-height:0!important;max-height:none!important;margin:0!important}
html{overflow:clip!important;color-scheme:${dark ? 'dark' : 'light'}!important}
html[data-bleed]{padding:0!important}
html[data-wide]{overflow-x:auto!important}
body{position:static!important;float:none!important;overflow:visible!important}
${quote ? '' : '[data-quote]{display:none!important}'}
</style></head><body${it.root}>${shown}</body></html>`
}

const CARRY = 6_000_000

export function quotable(message: Message, inline: Record<string, string>) {
  const left: string[] = []
  if (!message.html.trim()) return { html: textToHtml(message.text), left }
  const { css, body } = clean(message.html)
  settle(body, css)
  let room = CARRY
  for (const image of body.querySelectorAll('img[src^="cid:" i]')) {
    let cid = image.getAttribute('src')?.slice(4) ?? ''
    try {
      cid = decodeURIComponent(cid)
    } catch {}
    const data = inline[cid]
    if (data && data.length <= room) {
      room -= data.length
      image.setAttribute('src', data)
    } else {
      left.push(cid)
      image.remove()
    }
  }
  const all = [body, ...body.querySelectorAll<HTMLElement>('[id], [class]')]
  for (const one of all) {
    one.removeAttribute('id')
    one.removeAttribute('class')
  }
  for (const name of ['height', 'min-height', 'margin', 'width', 'min-width', 'position'])
    body.style.removeProperty(name)
  const ground = body.getAttribute('bgcolor')
  if (ground && !body.style.backgroundColor) body.style.backgroundColor = ground
  const style = body.getAttribute('style')
  return {
    html: style ? `<div style="${escape(style)}">${body.innerHTML}</div>` : body.innerHTML,
    left,
  }
}

export function mailIn(quote: string) {
  const page = new DOMParser().parseFromString(quote, 'text/html')
  return page.querySelector('.lm-mail')?.innerHTML ?? quote
}
