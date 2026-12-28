import { SIGNATURE, blankDraft, bodyHtml, forwardDraft, replyDraft } from '../shared/draft.ts'
import { textToHtml } from '../shared/escape.ts'
import type { Draft, Message, Thread } from '../shared/types.ts'
import { engine } from './engine.ts'
import { long, when } from './format.ts'
import { forwardNote, replyNote, type ReplyNote } from '../shared/notes.ts'
import { cleanSimple, quotable } from './html.ts'
import { accountFor, fail, get, hideToast, refresh, set, toast } from './store.ts'

const mine = (accountId: number) => {
  const found = get().accounts.find((one) => one.id === accountId)
  return { id: accountId, email: found?.email ?? '', signature: found?.signature ?? '' }
}

const blank = (accountId: number, patch: Partial<Draft> = {}) => blankDraft(mine(accountId), patch)

function show(draft: Draft, note: ReplyNote | null = null) {
  const { route } = get()
  const back = route.name === 'compose' ? route.back : route
  set({ route: { name: 'compose', draft, back, ...(note ? { note } : {}) }, panel: null })
}

export function compose(patch: Partial<Draft> = {}) {
  const accountId = accountFor()
  if (accountId) show(blank(accountId, patch))
}

async function carry(message: Message) {
  const inline = /cid:/i.test(message.html) ? await engine.inline(message.id) : {}
  return { ...quotable(message, inline), date: long(message.date) }
}

export async function reply(thread: Thread, all: boolean, message = thread.messages.at(-1)) {
  if (!message) return
  show(
    replyDraft(mine(thread.accountId), thread, message, all, await carry(message)),
    message.verdict === 'danger' && message.why[0]
      ? { text: `Be careful. ${message.why[0]}`, other: '' }
      : replyNote(message),
  )
}

/** Opens a reply that already says something. Nothing is sent before you press Send. */
export async function replyWith(thread: Thread, text: string, all = true) {
  const message = thread.messages.at(-1)
  if (!message) return
  const me = mine(thread.accountId)
  show({
    ...replyDraft(me, thread, message, all, await carry(message)),
    html: bodyHtml(textToHtml(text), me.signature),
  })
}

export const remind = (thread: Thread) => replyWith(thread, thread.nudge)

export async function forward(
  thread: Thread,
  message: Message | undefined = thread.messages.at(-1),
) {
  if (!message) return
  const warning = forwardNote(message)
  show(
    forwardDraft(mine(thread.accountId), message, await carry(message)),
    warning ? { text: warning, other: '' } : null,
  )
}

export function mailto(url: string) {
  const [people = '', query = ''] = url.replace(/^mailto:/i, '').split('?')
  const fields = new URLSearchParams(query.replace(/\+/g, '%2B'))
  const read = (value: string | null) =>
    (value ?? '')
      .split(',')
      .map((one) => ({ name: '', address: one.trim() }))
      .filter((one) => one.address.includes('@'))
  const body = fields.get('body')
  compose({
    to: read(decodeURIComponent(people)),
    cc: read(fields.get('cc')),
    bcc: read(fields.get('bcc')),
    subject: fields.get('subject') ?? '',
    ...(body ? { html: textToHtml(body) } : {}),
  })
}

export async function openDraft(id: string) {
  const draft = (await engine.unsend(id)) ?? (await engine.draft(id))
  if (draft) show(draft)
}

export async function openServerDraft(threadId: string) {
  const accountId = accountFor(threadId)
  const thread = await engine.thread(accountId, threadId)
  const message = thread?.messages.findLast((one) => one.draft) ?? thread?.messages.at(-1)
  if (!message) return
  const refs = message.references.split(' ').filter(Boolean)
  show(
    blank(accountId, {
      to: message.to,
      cc: message.cc,
      subject: message.subject,
      html: message.html ? cleanSimple(message.html) : textToHtml(message.text),
      inReplyTo: refs.at(-1) ?? '',
      references: refs.join(' '),
      serverId: message.id,
    }),
  )
}

export function closeCompose() {
  const { route } = get()
  if (route.name !== 'compose') return
  set({ route: route.back })
  void refresh()
}

const plain = (html: string) => {
  const box = document.createElement('div')
  box.innerHTML = cleanSimple(html.replace(new RegExp(`<div class="${SIGNATURE}"[\\s\\S]*$`), ''))
  return (box.textContent ?? '').trim()
}

export const isEmpty = (draft: Draft) =>
  !draft.subject.replace(/^(re|fwd):.*/i, '').trim() &&
  !plain(draft.html) &&
  !draft.files.some((one) => !one.path.startsWith('attachment:')) &&
  (!!draft.threadId || !draft.to.length)

export async function send(draft: Draft, at = 0) {
  const seconds = get().settings?.undoSeconds ?? 6
  try {
    await engine.saveDraft(draft)
    await engine.send(draft.id, at || Date.now() + seconds * 1000)
    closeCompose()
    toast(
      at ? `Sends ${when(at)}` : 'Sending',
      {
        label: 'Undo',
        run: () => {
          hideToast()
          void openDraft(draft.id)
        },
      },
      at ? 6000 : seconds * 1000 + 4000,
      at ? 0 : seconds * 1000,
    )
    return true
  } catch (error) {
    fail(error)
    return false
  }
}

const FILES =
  /\b(attached|attachments?|enclosed|find (the )?file|im anhang|angehängt|anbei|beigefügt|im anhang)\b/i

export function doubts(draft: Draft) {
  if (!draft.files.length && FILES.test(plain(draft.html)) && !draft.html.includes('<img'))
    return 'You mention a file, but none is attached.'
  if (/_{3}/.test(plain(draft.html))) return 'There is still a gap ___ to fill in.'
  if (!draft.subject.trim()) return 'This has no subject yet.'
  return ''
}
