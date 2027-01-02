/*
 * HTML mail, made ready to be shown. Nothing in it can run or load anything: the page it stands in
 * forbids that (see POLICY), and what has no business in a mail is cut out before that as well.
 */

const DROP =
  /<(script|iframe|frame|object|embed|form|select|textarea|audio|video|svg|math|title|noscript)\b[\s\S]*?<\/\1\s*>/gi
const ALONE =
  /<\/?(script|iframe|frame|frameset|object|embed|form|input|button|select|textarea|meta|link|base|audio|video|svg|math|noscript|html|head|body)\b[^>]*>/gi
const HEIGHTS =
  /(^|[;{\s"'])((?:min-|max-)?height)\s*:[^;}"']{0,200}\d(?:[dsl]?vh|vmin|vmax)[^;}"']{0,200}/gi

const POLICY =
  "default-src 'none'; img-src data:; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"

const attribute = (tag: string, name: string) => {
  const found = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)
  return found?.[1] ?? found?.[2] ?? found?.[3] ?? ''
}
const escape = (text: string) =>
  text
    .replace(/&(?!\w+;|#\d+;)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/"/g, '&quot;')

/** Pictures that are only there to tell the sender that somebody looks. */
const spies = (tag: string) =>
  attribute(tag, 'width') === '1' ||
  attribute(tag, 'height') === '1' ||
  /\/(track|open|pixel|beacon)\b/i.test(attribute(tag, 'src'))

/** Pictures that came along are called by a name in the mail. */
function nameIn(from: string) {
  try {
    return decodeURIComponent(from.slice(4))
  } catch {
    return from.slice(4)
  }
}
export const hasInline = (html: string) => /<img\b[^>]*\bcid:/i.test(html)

export type Paper = {
  css: string
  body: string
  /** What the body was given, like the color behind everything. */
  root: string
  /** The addresses of its pictures. */
  pictures: string[]
}

export function prepare(html: string): Paper {
  const plain = html.replace(/<!--[\s\S]*?-->/g, '')
  const css = [...plain.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)]
    .map((one) => one[1] ?? '')
    .join('\n')
    .replace(/@import[^;]*;?/gi, '')
    .replace(/@font-face\s*\{[^}]*\}/gi, '')
    .replace(HEIGHTS, '$1')
    .replace(/position\s*:\s*(fixed|sticky)/gi, 'position:static')
    .replace(/</g, '\\3c ')
  const tag = /<body\b[^>]*>/i.exec(plain)?.[0] ?? ''
  const ground = attribute(tag, 'bgcolor')
  const style = attribute(tag, 'style')
  const inside = /<body\b[^>]*>([\s\S]*?)(?:<\/body>|$)/i.exec(plain)?.[1] ?? plain
  const body = inside
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(DROP, '')
    .replace(ALONE, '')
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/(href|src)\s*=\s*(["']?)\s*javascript:[^"'\s>]*/gi, '$1=$2#')
    .replace(HEIGHTS, '$1')
    .replace(/<img\b[^>]*>/gi, (one) => (spies(one) ? '' : one))
  const pictures = [...body.matchAll(/<img\b[^>]*>/gi)]
    .map((one) => attribute(one[0], 'src'))
    .filter((one) => /^https?:/i.test(one))
  return {
    css,
    body,
    root: `${ground ? ` bgcolor="${escape(ground)}"` : ''}${style ? ` style="${escape(style)}"` : ''}`,
    pictures: [...new Set(pictures)],
  }
}

/** The page a mail stands in. `found` are its pictures, the others only say what would be on them. */
export function pageOf({ css, body, root }: Paper, found: Record<string, string>) {
  const shown = body.replace(/<img\b[^>]*>/gi, (tag) => {
    const from = attribute(tag, 'src')
    if (/^cid:/i.test(from)) {
      const data = found[nameIn(from)]
      return data ? tag.replace(from, data) : ''
    }
    if (/^data:image\//i.test(from)) return tag
    const data = found[from]
    if (data) return tag.replace(from, data)
    const says = attribute(tag, 'alt')
    return says ? `<span class="keni-image">${says}</span>` : ''
  })
  return `<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no">
<style>html{color-scheme:light;-webkit-text-size-adjust:100%}
body{font:15px/1.6 -apple-system,Roboto,"Segoe UI",Helvetica,Arial,sans-serif;color:#171717;overflow-wrap:break-word;background:#fff}
.keni-image{display:inline-block;padding:4px 10px;border-radius:8px;background:rgb(128 128 128 / 14%);font:13px/20px -apple-system,Roboto,sans-serif}
img{max-width:100%}a{color:#1332d3}blockquote{margin:0;padding-left:12px;border-left:2px solid #e4e4e7}pre{white-space:pre-wrap}table{font-size:inherit}</style>
<style>${css}</style>
<style>html,body{height:auto!important;min-height:0!important;margin:0!important;overflow:hidden!important}</style>
</head><body${root}>${shown}</body></html>`
}

/** Makes what is too wide fit, and says how high it is then. */
export const FIT = `(function(){
var d=document,b=d.body,last=0;
function look(){
b.style.zoom='';
var room=d.documentElement.clientWidth,wide=Math.max(b.scrollWidth,d.documentElement.scrollWidth);
if(wide>room+2)b.style.zoom=String(room/wide);
var high=Math.ceil(b.getBoundingClientRect().height);
if(high&&Math.abs(high-last)>1){last=high;window.ReactNativeWebView&&window.ReactNativeWebView.postMessage(String(high))}
return high}
window.addEventListener('load',look);window.addEventListener('resize',look);
Array.prototype.forEach.call(d.images,function(one){one.addEventListener('load',look)});
look();setTimeout(look,300);
})();true;`

/** Letters without a look of their own are written in our own type instead. */
export const isLetter = (html: string) =>
  !!html && !/<(table|style|center|font|img)\b|bgcolor|background/i.test(html)

export type Run = { text: string; bold: boolean; href: string }

const NAMED: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"' }

/** What such a letter says, piece by piece. */
export function runsOf(html: string): Run[] {
  const out: Run[] = []
  let bold = 0
  let href = ''
  const say = (text: string) => {
    if (!text) return
    const last = out.at(-1)
    if (last && last.bold === bold > 0 && last.href === href) last.text += text
    else out.push({ text, bold: bold > 0, href })
  }
  // An empty line is written as a div with nothing but a break in it.
  const text = html.replace(/<br\s*\/?>\s*(?=<\/(div|p)>)/gi, '')
  for (const [part] of text.matchAll(/<[^>]*>|[^<]+/g)) {
    if (!part.startsWith('<')) {
      say(
        part
          .replace(/\s+/g, ' ')
          .replace(/&(\w+);/g, (all, name: string) => NAMED[name] ?? all)
          .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code))),
      )
      continue
    }
    const [, end = '', name = ''] = /^<(\/?)\s*(\w+)/.exec(part) ?? []
    const tag = name.toLowerCase()
    if (tag === 'b' || tag === 'strong') bold += end ? -1 : 1
    else if (tag === 'a') href = end ? '' : attribute(part, 'href')
    else if (tag === 'br') say('\n')
    else if (end && (tag === 'div' || tag === 'p')) say(tag === 'p' ? '\n\n' : '\n')
  }
  const last = out.at(-1)
  if (last) last.text = last.text.trimEnd()
  return out
}
