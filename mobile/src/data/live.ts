import type { Core, Phone, T } from './core.ts'
import { guess } from './providers.ts'
import { asked, codeIn } from './sense.ts'
import { prepare } from './html.ts'
import { long } from './format.ts'
import { nameOf } from './people.ts'
import type { Arrival, Handover, MailSource } from './source.ts'
import type { Custom } from './custom.ts'
import type {
  Account,
  Action,
  Attachment,
  Draft,
  Label,
  Lister,
  Message,
  Note,
  Role,
  Shelves,
  Sort,
  Thread,
  ThreadRow,
  Undo,
  Verdict,
  View,
} from './types.ts'

const DAY = 86_400_000
const LOCAL = 'file:'
type Api = T.EngineApi

/** The parts of a draft that only the engine understands. */
type Base = Pick<T.Draft, 'inReplyTo' | 'references' | 'quote' | 'original' | 'serverId' | 'from'>

const sorted = (category: T.Category) => category as ThreadRow['category']
const verdictOf = (verdict: T.Verdict): Verdict =>
  verdict === 'danger' || verdict === 'spam' ? verdict : 'ok'
const TINTS: Partial<Record<T.Color, Label['tint']>> = { pink: 'red', '': 'gray' }
const labelFrom = ({ name, color }: T.Label): Label => ({
  name,
  tint: TINTS[color] ?? (color as Label['tint']),
})

const viewOf = (view: View, sort: Sort = 'all', customs: Custom[] = []): T.View => {
  if (view.startsWith('want:')) {
    const own = customs.find((one) => view === `want:${one.id}`)
    return own ? { kind: 'custom', want: own.want } : { kind: 'role', role: 'inbox' }
  }
  if (view === 'starred' || view === 'snoozed') return { kind: view }
  if (view.startsWith('box:')) return { kind: 'folder', id: Number(view.slice(4)) }
  if (view === 'inbox' && sort !== 'all') return { kind: 'category', category: sort }
  return { kind: 'role', role: view as Role }
}

const STEPS: Partial<Record<Action, T.Action>> = {
  archive: 'archive',
  trash: 'trash',
  junk: 'junk',
  inbox: 'inbox',
  read: 'read',
  unread: 'unread',
  star: 'star',
  unstar: 'unstar',
}

/** The mail of the phone’s owner: the engine of the desktop app, which runs right here. */
export function liveSource(begin: () => Promise<Phone>): MailSource {
  const watchers = new Set<() => void>()
  const listeners = new Set<(came: Arrival) => void>()
  const sayers = new Set<(note: Note) => void>()
  let customs: Custom[] = []
  const say = (note: Note) => sayers.forEach((one) => one(note))
  let soon: ReturnType<typeof setTimeout> | undefined
  /** Much changes at once while mail comes in. The lists follow a few times a second at most. */
  const tell = () => {
    soon ??= setTimeout(() => {
      soon = undefined
      watchers.forEach((one) => one())
    }, 220)
  }

  let phone!: Phone
  let core!: Core
  let engine!: Awaited<ReturnType<Core['start']>>
  let api!: Api
  let came = 0

  function heard(event: T.EngineEvent) {
    if (event.type === 'notify') {
      came++
      const row = event.threadId ? rowOf(event.threadId) : null
      const news: Arrival = row ?? { title: event.title, body: event.body }
      return listeners.forEach((one) => one(news))
    }
    if (event.type === 'did') {
      const { text, undo } = event
      return say({ text, ...(undo ? { undo: () => api.undoAi(undo) } : {}) })
    }
    if (event.type === 'sent') {
      if (!event.ok)
        say({
          text: event.later
            ? 'No connection. It goes out as soon as there is one'
            : `Not sent. ${event.error}`,
        })
      else if (event.note) say({ text: event.note })
      return tell()
    }
    if (['changed', 'accounts', 'labels', 'templates', 'settings'].includes(event.type)) tell()
  }

  const given = () => ({
    ...phone.given,
    openExternal: phone.openUrl,
    emit: heard,
  })
  async function open() {
    engine = await core.start(given())
    api = engine.api
    // Who hears about what is decided by the app, so the engine tells everything.
    api.setSettings({ notify: 'all', banners: 'own' })
  }
  let ready = (async () => {
    phone = await begin()
    core = phone.core
    await open()
  })()
  // Whoever asks first hears about it.
  ready.catch(() => {})

  const from = (row: T.ThreadRow): ThreadRow => {
    const { task } = row
    const today = Date.now() - row.date < DAY
    return {
      id: row.id,
      accountId: row.accountId,
      sender: row.mine ? row.sender.replace(/^To /, '') : row.sender,
      mine: row.mine,
      address: row.mine ? row.to : row.address,
      subject: row.subject,
      snippet: row.snippet,
      date: row.date,
      unread: row.unread,
      starred: row.starred,
      files: row.attachments,
      count: row.count,
      category: sorted(row.category),
      role: row.role ?? 'archive',
      snoozed: row.snoozed,
      task: task && {
        kind: task.kind,
        high: task.high,
        since: task.since,
        until: task.until,
        asks: task.why || asksIn(row.snippet),
      },
      code:
        !row.mine && today && verdictOf(row.verdict) === 'ok'
          ? codeIn(row.subject, row.snippet)
          : '',
      site: row.logo,
      verdict: verdictOf(row.verdict),
      leaves: 0,
    }
  }
  const asksIn = (text: string) => (text.includes('?') ? asked(text) : '')

  /** The row of one conversation, wherever it is. */
  function rowOf(threadId: string): ThreadRow | null {
    const thread = api.thread(0, threadId)
    const last = thread?.messages.at(-1)
    if (!thread || !last) return null
    const view: T.View = thread.folder
      ? { kind: 'folder', id: thread.folder }
      : { kind: 'role', role: thread.role ?? 'inbox' }
    const row = api.threads(thread.accountId, view, 40).rows.find((one) => one.id === threadId)
    return row ? from(row) : null
  }

  const plain = (html: string) => core.htmlToText(html)
  const site = (message: T.Message) => (verdictOf(message.verdict) === 'ok' ? message.logo : '')

  const messageFrom = (one: T.Message): Message => ({
    id: String(one.id),
    from: one.from,
    to: one.to,
    cc: one.cc,
    date: one.date,
    mine: one.mine,
    unread: one.unread,
    text: one.text,
    html: one.html,
    verdict: verdictOf(one.verdict),
    why: one.why,
    loaded: one.loaded,
    attachments: one.attachments
      .filter((file) => !file.inline)
      .map(({ id, name, type, size }) => ({ id: String(id), name, type, size })),
  })

  /* Drafts: here they are plain text, there they are HTML with the signature in it. */

  const split = (html: string) => {
    const at = html.indexOf(`<div class="${core.SIGNATURE}"`)
    return {
      text: plain(at < 0 ? html : html.slice(0, at)).replace(/\s+$/, ''),
      signature: at < 0 ? '' : plain(html.slice(at)),
    }
  }
  function draftFrom(draft: T.Draft): Draft {
    const { id, accountId, to, cc, bcc, subject, threadId, updated, files } = draft
    const { inReplyTo, references, quote, original, serverId, from: place } = draft
    const base: Base = {
      inReplyTo,
      references,
      quote,
      serverId,
      from: place,
      ...(original ? { original } : {}),
    }
    return {
      id,
      accountId,
      to,
      cc,
      bcc,
      subject,
      ...split(draft.html),
      quote: quote
        ? {
            from: original?.from ?? { name: '', address: '' },
            date: original?.date ?? 0,
            text: plain(quote.slice(quote.indexOf('lm-mail') + 9)).slice(0, 20_000),
          }
        : null,
      files: files.map(({ name, path, size }) => ({
        name,
        size,
        type: /\.(jpe?g|png|webp|gif|heic)$/i.test(name) ? 'image/*' : '',
        uri: path.startsWith('attachment:') ? path : phone.uri(path),
      })),
      threadId,
      updated,
      leaves: draft.state === 'scheduled' ? draft.sendAt : 0,
      base,
      ...(place ? { place: place.address } : {}),
    }
  }
  async function draftTo(draft: Draft): Promise<T.Draft> {
    const base = (draft.base ?? {}) as Partial<Base>
    const account = api.accounts().find((one) => one.id === draft.accountId)
    const alias = account?.aliases.find((one) => one.address === draft.place)
    const own = phone.folder('out')
    const files = await Promise.all(
      draft.files.map(async (file, n) => {
        const { name, size, uri } = file
        if (uri.startsWith('attachment:')) return { name, path: uri, size }
        const path = decodeURIComponent(uri.replace(/^file:\/\//, ''))
        if (uri.startsWith(LOCAL) && path.startsWith(own)) return { name, path, size }
        // What was picked may be gone by the time the mail leaves, so a copy goes along.
        return { name, ...(await phone.carry(uri, `${draft.id}-${n}-${size}`, name)) }
      }),
    )
    return {
      id: draft.id,
      accountId: draft.accountId,
      ...(alias ? { from: { name: alias.name, address: alias.address } } : {}),
      to: draft.to,
      cc: draft.cc,
      bcc: draft.bcc,
      subject: draft.subject,
      html: core.bodyHtml(core.textToHtml(draft.text), draft.signature),
      quote: draft.quote ? (base.quote ?? '') : '',
      ...(base.original ? { original: base.original } : {}),
      files,
      inReplyTo: base.inReplyTo ?? '',
      references: base.references ?? '',
      threadId: draft.threadId,
      serverId: base.serverId ?? 0,
      state: 'draft',
      sendAt: 0,
      updated: Date.now(),
      error: '',
    }
  }
  const draftRow = (draft: T.Draft): ThreadRow => {
    const { text } = split(draft.html)
    return {
      id: draft.id,
      accountId: draft.accountId,
      sender: draft.to.map(nameOf).join(', ') || 'Nobody yet',
      mine: true,
      address: draft.to[0]?.address ?? '',
      subject: draft.subject || 'No subject',
      snippet: draft.error || text.replace(/\s+/g, ' '),
      date: draft.updated,
      unread: false,
      starred: false,
      files: draft.files.length > 0,
      count: 1,
      category: 'important',
      role: 'drafts',
      snoozed: 0,
      task: null,
      code: '',
      site: '',
      verdict: 'ok',
      leaves: draft.state === 'scheduled' ? draft.sendAt : 0,
    }
  }

  const undoing =
    (token: T.Undo, more?: () => void): Undo =>
    async () => {
      api.undo(token)
      more?.()
    }
  const openWay = async (accountId: number, address: string, messageId?: number) => {
    const { how, url } = await api.leaveList(accountId, address, messageId)
    if (how === 'page' || how === 'write') api.markLeft(accountId, address)
    return how === 'page' || how === 'write' ? url : ''
  }

  const pictures = new Map<string, Promise<string>>()
  const all: MailSource = {
    async accounts() {
      await ready
      return api.accounts().map((one): Account => ({
        id: one.id,
        email: one.email,
        name: one.name,
        signature: one.signature,
        unread: one.unread,
        state: one.state,
        error: one.error,
        oauth: one.auth === 'oauth',
        places: one.aliases.filter((each) => each.by !== 'nobody').map((each) => each.address),
        boxes: one.folders
          .filter((each) => !each.role)
          .map(({ id, name }) => ({ id, name, accountId: one.id })),
        kinds: one.groups.map(({ id, name }) => ({ id: `own:${id}` as const, name })),
        blocked: one.blocked.map((each) => each.address),
      }))
    },

    async discover(email) {
      await ready
      const found = await api.discover(email)
      if (found.source === 'none') return guess(email)
      const { provider, imap, smtp } = found
      return { provider, imap, smtp } as never
    },

    async addAccount({ provider, email, name, password, imap, smtp }) {
      await ready
      if (provider === 'outlook') return api.addOAuth({ email, name, provider })
      const known = [
        'gmail',
        'icloud',
        'yahoo',
        'fastmail',
        'gmx',
        'webde',
        'ionos',
        'resend',
        'zoho',
      ]
      const at = (known.includes(provider) ? provider : 'custom') as T.ProviderId
      if (provider === 'resend') {
        const found = await api.discover(email, 'resend')
        return api.addAccount({ ...found, provider: 'resend', email, name, password })
      }
      // App passwords are shown in groups of four, and get copied with the gaps.
      const clean = /^([a-z]{4} ){3}[a-z]{4}$/i.test(password.trim())
        ? password.replace(/ /g, '')
        : password
      return api.addAccount({
        provider: at,
        email,
        name,
        username: email,
        password: clean,
        imap,
        smtp,
      })
    },

    async editAccount(id, patch) {
      await ready
      api.updateAccount(id, patch)
    },
    async removeAccount(id) {
      await ready
      await api.removeAccount(id)
    },
    async renew(id, password) {
      await ready
      await api.updatePassword(id, password)
    },
    reconnect: (id) => void ready.then(() => api.reconnect(id)),

    async adopt({ accounts, settings }: Handover) {
      await ready
      // The engine has to rest while its accounts are changed from outside.
      let fresh = 0
      let failed: unknown
      ready = (async () => {
        await engine.close()
        try {
          fresh = await core.adopt(given(), accounts, settings)
        } catch (error) {
          failed = error
        }
        await open()
      })()
      await ready
      if (failed) throw failed
      tell()
      return fresh
    },

    wants(all) {
      customs = all
    },
    async peek(want) {
      await ready
      const { rows, total } = api.threads(0, { kind: 'custom', want }, 3)
      return { total, rows: rows.map(from) }
    },
    async labels() {
      await ready
      return api
        .labels()
        .filter((one) => one.on)
        .map(({ id, name }) => ({ id, name }))
    },
    async list(scope, view, sort, limit) {
      await ready
      const { rows, more } = api.threads(scope, viewOf(view, sort, customs), limit)
      const out = rows.map(from)
      if (view !== 'drafts') return { rows: out, more }
      const own = api.drafts(scope)
      // The ones written here have a copy at the provider, which doesn’t count twice.
      const copies = new Set(own.map((one) => one.serverId).filter(Boolean))
      const far = out
        .filter(({ id, accountId }) => {
          if (!copies.size) return true
          const thread = api.thread(accountId, id)
          return !thread?.messages.some((one) => copies.has(one.id))
        })
        .map((one): ThreadRow => ({ ...one, role: 'drafts' }))
      return { rows: [...own.map(draftRow), ...far].sort((a, b) => b.date - a.date), more }
    },
    async older(scope, view) {
      await ready
      return api.older(scope, viewOf(view, 'all', customs)).catch(() => false)
    },
    async further(scope, query) {
      await ready
      return api.searchServer(scope, query)
    },

    async shelves(scope) {
      await ready
      const found = api.shelves(scope)
      const out = {} as Shelves
      for (const key of ['needs', 'waits', 'snoozed', 'done'] as const)
        out[key] = found[key].map(from)
      return out
    },
    async counts(scope) {
      await ready
      const found = api.counts(scope)
      return {
        unread: api
          .accounts()
          .filter((one) => !scope || one.id === scope)
          .reduce((sum, one) => sum + one.unread, 0),
        needs: api.shelves(scope).needs.length,
        drafts: api.drafts(scope).length,
        junk: found.spam,
      }
    },
    async search(scope, query) {
      await ready
      return api.threads(scope, { kind: 'search', query }, 60).rows.map(from)
    },

    async thread(id) {
      await ready
      const thread = api.thread(0, id)
      if (!thread) return null
      const messages = thread.messages.filter((one) => !one.draft || thread.messages.length === 1)
      const last = messages.at(-1)
      const list = messages.findLast((one) => !one.mine && one.unsubscribe)
      const label = api.labels().find((one) => one.on && one.id === thread.label)
      const them = messages.findLast((one) => !one.mine)
      return {
        id,
        accountId: thread.accountId,
        subject: thread.subject || 'No subject',
        starred: thread.starred,
        role: thread.role ?? 'archive',
        snoozed: thread.snoozed,
        category: sorted(thread.category),
        label: label ? labelFrom(label) : null,
        site: them ? site(them) : '',
        task: thread.task && {
          ...thread.task,
          asks: thread.task.why || asksIn(last?.text ?? ''),
        },
        muted: thread.muted,
        list: !list ? '' : core.hasLeft(list.left, list.date) ? 'left' : 'on',
        messages: messages.map(messageFrom),
      } satisfies Thread
    },

    async picture(address) {
      await ready
      const known = pictures.get(address)
      if (known) return known
      const job = phone.fetchPicture(address)
      if (pictures.size > 120) pictures.delete(pictures.keys().next().value!)
      pictures.set(address, job)
      return job
    },
    async inline(messageId) {
      await ready
      return api.inline(Number(messageId)).catch(() => ({}))
    },
    async logo(name) {
      await ready
      return api.logo(name).catch(() => '')
    },
    async file({ id, name }) {
      await ready
      const folder = phone.folder(`seen/${id}`)
      const { files } = phone.given.platform as {
        files: { folder(path: string): void; list(path: string): string[] }
      }
      files.folder(folder)
      const [there] = files.list(folder)
      if (there) return phone.uri(`${folder}/${there}`)
      return phone.uri(
        await api.saveAttachment(Number(id), folder).catch((error: Error) => {
          throw new Error(`${name} couldn’t be loaded. ${error.message}`)
        }),
      )
    },
    async open({ id }) {
      await ready
      await api.openAttachment(Number(id))
    },
    async keep(files: Attachment[]) {
      const ready = await Promise.all(
        files.map(async (one) => ({
          name: one.name,
          type: one.type,
          path: decodeURIComponent((await all.file(one)).replace(/^file:\/\//, '')),
        })),
      )
      return phone.keep(ready)
    },

    async invitation(messageId) {
      await ready
      const found = await api.invite(Number(messageId)).catch(() => null)
      if (!found || found.kind === 'answer') return null
      const { title, place, link, start, end, allDay, repeats, answer, organizer, kind } = found
      return {
        title,
        place,
        link,
        start,
        end,
        allDay,
        repeats,
        answer,
        gone: kind === 'cancelled',
        asks: kind === 'invite' && !!organizer,
      }
    },
    async reply(messageId, answer) {
      await ready
      await api.answerInvite(Number(messageId), answer)
    },

    async people(typed) {
      await ready
      return api.contacts(0, typed.trim(), !!typed.trim()).slice(0, 4)
    },

    async act(ids, action) {
      await ready
      const drafts = ids.flatMap((id) => api.draft(id) ?? [])
      if (drafts.length) {
        drafts.forEach((one) => api.deleteDraft(one.id))
        return async () => drafts.forEach((one) => api.saveDraft(one))
      }
      if (action === 'done') {
        const token = api.finish(ids)
        return undoing(token, () => api.reopen(ids))
      }
      if (action === 'undone') {
        api.reopen(ids)
        return async () => void api.finish(ids)
      }
      if (action === 'trust') {
        for (const id of ids) {
          const thread = api.thread(0, id)
          if (thread) api.trustSender(thread.accountId, id)
        }
        return async () => {}
      }
      return undoing(api.act(ids, STEPS[action]!))
    },
    async move(ids, box) {
      await ready
      return undoing(api.act(ids, `folder:${box}`))
    },
    async addBox(accountId, name) {
      await ready
      return api.addFolder(accountId, name)
    },
    async renameBox(id, name) {
      await ready
      await api.changeFolder(id, { name })
    },
    async removeBox(id) {
      await ready
      await api.removeFolder(id)
    },
    async sortAs(accountId, address, kind) {
      await ready
      api.categorize(accountId, address, kind === 'all' ? null : kind)
    },
    async block(accountId, address, on) {
      await ready
      api.block(accountId, address, on)
    },
    async mute(id, on) {
      await ready
      api.mute([id], on)
    },
    async empty(scope, view) {
      await ready
      await api.empty(scope, view)
    },
    async readAll(scope, view, sort) {
      await ready
      api.readAll(scope, viewOf(view, sort, customs))
    },
    async snooze(ids, until) {
      await ready
      const before = ids.map((id) => api.thread(0, id)?.snoozed ?? 0)
      const token = api.snooze(ids, until)
      return undoing(token, () => ids.forEach((id, n) => api.snooze([id], before[n] ?? 0)))
    },

    async leave(id) {
      await ready
      const [list] = api.listsToLeave([id])
      if (!list) throw new Error('This sender didn’t add a way to unsubscribe.')
      return openWay(list.accountId, list.address, list.messageId)
    },
    async lists(scope) {
      await ready
      return api.subscriptions(scope).map((one): Lister => ({
        accountId: one.accountId,
        address: one.address,
        name: one.name || one.address,
        site: one.logo,
        recent: one.recent,
        last: one.last,
        left: core.hasLeft(one.left, one.last),
      }))
    },
    async leaveList({ accountId, address }) {
      await ready
      return openWay(accountId, address)
    },
    async templates() {
      await ready
      return api.templates().map(({ id, name, subject, html }) => ({
        id,
        name,
        subject,
        text: plain(html),
      }))
    },
    async habits() {
      await ready
      const { spam, followDays, parcels } = api.settings()
      return { spam, followDays, parcels }
    },
    async tuneHabits(patch) {
      await ready
      api.setSettings(patch)
    },

    async answer({ id, messages }, how) {
      await ready
      const thread = api.thread(0, id)
      const wanted = messages.at(-1)?.id
      const mail = thread?.messages.find((one) => String(one.id) === wanted)
      const account = api.accounts().find((one) => one.id === thread?.accountId)
      if (!thread || !mail || !account) throw new Error('This mail is gone.')
      const html = mail.html.trim()
        ? // Pictures inside of it would need the mail they came in.
          prepare(mail.html).body.replace(/<img\b[^>]*\bcid:[^>]*>/gi, '')
        : core.textToHtml(mail.text)
      const carried = { html, left: [], date: long(mail.date) }
      const draft =
        how === 'forward'
          ? core.forwardDraft(account, mail, carried)
          : core.replyDraft(account, thread, mail, how === 'all', carried)
      const { text, ...rest } = draftFrom(draft)
      return { ...rest, text: how === 'nudge' ? thread.nudge : text }
    },

    async draft(id) {
      await ready
      const own = api.draft(id)
      if (own) {
        // It doesn’t leave while somebody writes on it.
        if (own.state === 'scheduled') api.unsend(id)
        return draftFrom(own)
      }
      const far = await api.serverDraft(0, id)
      if (!far) return null
      const { message, bcc } = far
      const thread = api.thread(0, id)
      return {
        ...draftFrom({
          id: engine.newId(),
          accountId: thread?.accountId ?? 0,
          to: message.to,
          cc: message.cc,
          bcc: bcc ?? [],
          subject: message.subject,
          html: message.html || core.textToHtml(message.text),
          quote: '',
          files: message.attachments.map((one) => ({
            name: one.name,
            path: `attachment:${one.id}`,
            size: one.size,
          })),
          inReplyTo: '',
          references: message.references,
          threadId: (thread?.messages.length ?? 0) > 1 ? id : '',
          serverId: message.id,
          state: 'draft',
          sendAt: 0,
          updated: message.date,
          error: '',
        }),
      }
    },
    async save(draft) {
      await ready
      api.saveDraft(await draftTo(draft))
      if (draft.leaves) api.send(draft.id, draft.leaves)
    },
    async drop(id) {
      await ready
      api.deleteDraft(id)
    },
    async send(draft, at = Date.now()) {
      await ready
      api.saveDraft(await draftTo(draft))
      api.send(draft.id, at)
    },
    async unsend(id) {
      await ready
      api.unsend(id)
    },

    async sync(scope) {
      await ready
      const before = came
      const mine = () => api.accounts().filter((one) => !scope || one.id === scope)
      api.sync(scope)
      const end = Date.now() + 20_000
      do await new Promise((done) => setTimeout(done, 250))
      while (
        Date.now() < end &&
        mine().some((one) => one.state === 'syncing' || one.state === 'connecting')
      )
      return came - before
    },
    notes(one) {
      sayers.add(one)
      return () => sayers.delete(one)
    },
    arrivals(one) {
      listeners.add(one)
      return () => listeners.delete(one)
    },
    watch(changed) {
      watchers.add(changed)
      return () => watchers.delete(changed)
    },
  }
  return all
}
