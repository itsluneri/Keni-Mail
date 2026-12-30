import {
  SIGNATURE,
  blankDraft,
  bodyHtml,
  forwardDraft,
  replyDraft,
  signatureOf,
} from '../shared/draft.ts'
import { textToHtml } from '../shared/escape.ts'
import type { Draft, Message, Thread } from '../shared/types.ts'
import { engine } from './engine.ts'
import { long, when } from './format.ts'
import { forwardNote, replyNote, type ReplyNote } from '../shared/notes.ts'
import { quotable } from './html.ts'
import {
  accountFor,
  fail,
  get,
  hideToast,
  nothingToUndo,
  onceBegun,
  refresh,
  set,
  toast,
} from './store.ts'

const mine = (accountId: number) => {
  const found = get().accounts.find((one) => one.id === accountId)
  return {
    id: accountId,
    email: found?.email ?? '',
    signature: found?.signature ?? '',
    aliases: found?.aliases ?? [],
  }
}

const blank = (accountId: number, patch: Partial<Draft> = {}) => blankDraft(mine(accountId), patch)

function show(draft: Draft, note: ReplyNote | null = null, template = '') {
  const { route } = get()
  const back = route.name === 'compose' ? route.back : route
  set({
    route: {
      name: 'compose',
      draft,
      back,
      ...(note ? { note } : {}),
      ...(template ? { template } : {}),
    },
    panel: null,
  })
}

export function compose({ template, ...patch }: Partial<Draft> & { template?: string } = {}) {
  const accountId = accountFor()
  if (!accountId) return
  // In the inbox of another address you also write from there, if it can send.
  const me = mine(accountId)
  const from = me.aliases.find((one) => one.address === get().only && one.by !== 'nobody')
  const html = patch.html && template ? bodyHtml(patch.html, signatureOf(me, from?.address)) : ''
  show(
    blank(accountId, {
      ...(from ? { from: { name: from.name, address: from.address } } : {}),
      ...patch,
      ...(html ? { html } : {}),
    }),
    null,
    template,
  )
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
  const draft = replyDraft(me, thread, message, all, await carry(message))
  show({ ...draft, html: bodyHtml(textToHtml(text), signatureOf(me, draft.from?.address)) })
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

const decoded = (text: string) => {
  try {
    return decodeURIComponent(text)
  } catch {
    return text
  }
}

export const mailto = (url: string) => onceBegun(() => fromLink(url))

function fromLink(url: string) {
  const [people = '', query = ''] = url.replace(/^mailto:/i, '').split('?')
  const fields = new URLSearchParams(query.replace(/\+/g, '%2B'))
  const read = (value: string | null) =>
    (value ?? '')
      .split(',')
      .map((one) => ({ name: '', address: one.trim() }))
      .filter((one) => one.address.includes('@'))
  const body = fields.get('body')
  compose({
    to: read(decoded(people)),
    cc: read(fields.get('cc')),
    bcc: read(fields.get('bcc')),
    subject: fields.get('subject') ?? '',
    ...(body ? { html: textToHtml(body) } : {}),
  })
}

export const isPlanned = (draft: Draft) => draft.state === 'scheduled'

/** Opens a draft. `look` leaves a planned mail planned until you change something in it. */
export async function openDraft(id: string, look = false) {
  const now = await engine.draft(id)
  if (!now) return toast('Too late, it’s already sent.')
  if (look && isPlanned(now) && now.sendAt > Date.now() + 60_000) return show(now)
  const draft = isPlanned(now) ? await engine.unsend(id) : now
  if (!draft || draft.state === 'sending') return toast('Too late, it’s already being sent.')
  show(draft)
}

export async function openServerDraft(threadId: string) {
  const accountId = accountFor(threadId)
  try {
    const found = await engine.serverDraft(accountId, threadId)
    if (!found) return
    const { message, bcc } = found
    const { html, left } = await carry(message)
    const refs = message.references.split(' ').filter(Boolean)
    show(
      blank(accountId, {
        to: message.to,
        cc: message.cc,
        bcc: bcc ?? [],
        subject: message.subject,
        html,
        files: message.attachments
          .filter((one) => !one.inline || left.includes(one.cid))
          .map((one) => ({ name: one.name, path: `attachment:${one.id}`, size: one.size })),
        inReplyTo: refs.at(-1) ?? '',
        references: refs.join(' '),
        serverId: message.id,
      }),
      bcc ? null : { text: 'If this draft had people in Bcc, add them again.', other: '' },
    )
  } catch (error) {
    fail(error)
  }
}

export function closeCompose() {
  const { route } = get()
  if (route.name !== 'compose') return
  set({ route: route.back })
  void refresh()
}

const dense = (text: string | null) => (text ?? '').replace(/\s+/g, '')

/** What you wrote, without a signature that nobody touched. */
function written(draft: Draft) {
  const lines = draft.html.replace(/<(br|\/div|\/p|\/li)\b/gi, '\n$&')
  const { body } = new DOMParser().parseFromString(lines, 'text/html')
  const own = dense(signatureOf(mine(draft.accountId), draft.from?.address))
  for (const one of body.querySelectorAll(`.${SIGNATURE}`))
    if (dense(one.textContent) === own) one.remove()
  return body
}

const plain = (draft: Draft) => (written(draft).textContent ?? '').trim()

export const isEmpty = (draft: Draft) =>
  !draft.subject.replace(/^(re|fwd):.*/i, '').trim() &&
  !plain(draft) &&
  !written(draft).querySelector('img') &&
  !draft.files.some((one) => !one.path.startsWith('attachment:')) &&
  (!!draft.threadId || !draft.to.length)

export async function send(draft: Draft, at = 0) {
  const seconds = get().settings?.undoSeconds ?? 6
  try {
    await engine.saveDraft(draft)
    await engine.send(draft.id, at || Date.now() + seconds * 1000)
    const { route } = get()
    if (route.name === 'compose' && route.draft.id === draft.id) closeCompose()
    nothingToUndo()
    if (!at && !seconds) toast('Sending')
    else
      toast(
        at ? `Sends ${when(at)}` : 'Sending',
        {
          label: 'Undo',
          run: () => {
            hideToast()
            void openDraft(draft.id)
          },
        },
        at ? 6000 : seconds * 1000,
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
  const text = plain(draft)
  if (!draft.files.length && FILES.test(text) && !draft.html.includes('<img'))
    return 'You mention a file, but none is attached.'
  if (/_{3}/.test(text)) return 'There is still a gap ___ to fill in.'
  if (!draft.subject.trim()) return 'This has no subject yet.'
  return ''
}
