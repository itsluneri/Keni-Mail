import { nameOf } from '../src/shared/domain.ts'
import { escapeHtml as escape } from '../src/shared/escape.ts'
import type { Address, Message, Thread } from '../src/shared/types.ts'
import { prepare, printBody } from '../src/web/html.ts'
import { sizeOf } from './files.tsx'
import { source } from './source.ts'

const date = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'short' })

/** Paper looks the same as in the app (src/web/print.ts). */
const STYLE = `
@page{margin:14mm 13mm}
body{margin:0;font:13.5px/1.55 Inter,"Segoe UI",Helvetica,Arial,sans-serif;color:#111;background:#fff;overflow-wrap:anywhere}
h1{margin:0 0 14px;font-size:21px;line-height:1.3;font-weight:650}
article{padding:14px 0 18px;border-top:1px solid #ddd}
header{margin-bottom:12px;break-inside:avoid;break-after:avoid;font-size:12.5px;line-height:1.5;color:#555}
header b{font-size:13.5px;color:#111}
header time{float:right}
pre{margin:0;font:inherit;white-space:pre-wrap}
img{max-width:100%}
blockquote{margin:0;padding-left:12px;border-left:2px solid #ccc}
.files{margin:12px 0 0;font-size:12.5px;color:#555}`

const people = (list: Address[]) =>
  escape(list.map((one) => (one.name ? `${one.name} <${one.address}>` : one.address)).join(', '))

async function sheetOf(message: Message, images: boolean) {
  const files = message.attachments.filter((one) => !one.inline)
  const ready = message.html.trim() ? prepare(message.html) : null
  const body = ready
    ? printBody(ready, {
        images,
        quote: true,
        inline: /cid:/i.test(message.html) ? await source.inline(message) : {},
      })
    : `<pre>${escape(message.text)}</pre>`
  return `<article><header><time>${escape(date.format(message.date))}</time><b>${escape(nameOf(message.from))}</b> ${escape(message.from.address)}<br>To: ${people(message.to)}${message.cc.length ? `<br>Cc: ${people(message.cc)}` : ''}</header>${body}${
    files.length
      ? `<p class="files">Files: ${escape(files.map((one) => `${one.name} (${sizeOf(one.size)})`).join(', '))}</p>`
      : ''
  }</article>`
}

/** Prints a conversation, or one mail of it. As a PDF it goes the same way, one picks that in the window that opens. */
export async function print(thread: Thread, only?: Message) {
  const all = only ? [only] : thread.messages
  // They share one page. If the pictures of one of them have to stay off, they do for all.
  const images = source.live && all.every((one) => one.mine || (one.verdict === 'ok' && one.images))
  const sheets = await Promise.all(all.map((one) => sheetOf(one, images)))
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(thread.subject)}</title><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:${images ? ' https:' : ''}; style-src 'unsafe-inline'"><style>${STYLE}</style></head><body><h1>${escape(thread.subject)}</h1>${sheets.join('')}</body></html>`
  if (source.print) return source.print(html, thread.subject)
  const frame = document.createElement('iframe')
  frame.style.cssText = 'position: fixed; width: 0; height: 0; border: 0; visibility: hidden'
  frame.srcdoc = html
  frame.onload = () => {
    const page = frame.contentWindow!
    page.addEventListener('afterprint', () => setTimeout(() => frame.remove()))
    page.focus()
    page.print()
  }
  document.body.append(frame)
}
