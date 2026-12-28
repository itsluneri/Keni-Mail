import { splitQuote } from '../shared/quote.ts'
import type { Address, Message, Thread } from '../shared/types.ts'
import { bridge, engine } from './engine.ts'
import { full, nameOf, size } from './format.ts'
import { escapeHtml as escape } from '../shared/escape.ts'
import { prepare, printBody } from './html.ts'
import { fail, get, toast } from './store.ts'

/** Mails whose pictures the user asked for while reading. Paper shows what the screen shows. */
export const unveiled = new Set<number>()

const STYLE = `
@page{margin:14mm 13mm}
body{margin:0;font:13.5px/1.55 "Inter Variable",-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;color:#111;background:#fff;overflow-wrap:anywhere}
h1{margin:0 0 14px;font-size:21px;line-height:1.3;font-weight:650}
article{padding:14px 0 18px;border-top:1px solid #ddd}
header{margin-bottom:12px;break-inside:avoid;break-after:avoid;font-size:12.5px;line-height:1.5;color:#555}
header b{font-size:13.5px;color:#111}
header time{float:right}
pre{margin:0;font:inherit;white-space:pre-wrap}
a{color:#2454e6}
img{max-width:100%}
blockquote{margin:0;padding-left:12px;border-left:2px solid #ccc}
.files{margin:12px 0 0;font-size:12.5px;color:#555}`

const people = (list: Address[]) =>
  escape(list.map((one) => (one.name ? `${one.name} <${one.address}>` : one.address)).join(', '))

async function bodyOf(message: Message, alone: boolean) {
  if (!message.html.trim()) {
    const { visible, quoted } = splitQuote(message.text.trim())
    return `<pre>${escape(alone && quoted ? `${visible}\n\n${quoted}` : visible)}</pre>`
  }
  const ready = prepare(message.html)
  const always = get().settings?.images === 'always'
  const wary = !message.mine && message.verdict !== 'ok'
  const inline = /cid:/i.test(message.html) ? await engine.inline(message.id) : {}
  return printBody(ready, {
    images: unveiled.has(message.id) || (!wary && (always || message.images)),
    quote: alone,
    inline,
  })
}

export async function sheetOf(thread: Thread, messages: Message[]) {
  const parts = await Promise.all(
    messages.map(async (one) => {
      const files = one.attachments.filter((file) => !file.inline)
      return `<article><header><time>${escape(full(one.date))}</time><b>${escape(nameOf(one.from))}</b> ${escape(one.from.address)}<br>To: ${people(one.to)}${one.cc.length ? `<br>Cc: ${people(one.cc)}` : ''}</header>${await bodyOf(one, messages.length === 1)}${
        files.length
          ? `<p class="files">Files: ${escape(files.map((file) => `${file.name} (${size(file.size)})`).join(', '))}</p>`
          : ''
      }</article>`
    }),
  )
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(thread.subject)}</title>
<meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: https:; style-src 'unsafe-inline'; font-src data:; upgrade-insecure-requests">
<style>${STYLE}</style></head><body><h1>${escape(thread.subject)}</h1>${parts.join('')}</body></html>`
}

/** Prints a conversation, or one mail of it. */
export async function printMail(what: 'print' | 'pdf', thread: Thread, only?: Message) {
  const messages = only ? [only] : thread.messages
  if (messages.some((one) => !one.loaded))
    return toast('This mail is still loading. Try again in a moment.')
  try {
    const path = await bridge.print(await sheetOf(thread, messages), thread.subject, what)
    if (path) toast('PDF saved', { label: 'Show', run: () => bridge.reveal(path) })
  } catch (error) {
    fail(error)
  }
}
