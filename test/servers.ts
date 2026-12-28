import { createRequire } from 'node:module'
import type { AddressInfo } from 'node:net'
import { SMTPServer } from 'smtp-server'
import MailComposer from 'nodemailer/lib/mail-composer'

const hoodiecrow = createRequire(import.meta.url)('hoodiecrow-imap') as (
  options: Record<string, unknown>,
) => ImapServer

type Folder = { messages: { raw: string; flags: string[]; internaldate: string }[] }

export type ImapServer = {
  listen(port: number, done: () => void): void
  close(done: () => void): void
  address(): AddressInfo
  getMailbox(path: string): Folder
  getUser(name: string): object
  appendMessage(mailbox: Folder, flags: string[], date: string, raw: string): void
  getCommandHandler(name: string): Command
  setCommandHandler(name: string, run: Command): void
}

type Command = (
  connection: { send(answer: object, ...about: unknown[]): void },
  parsed: { tag: string },
  data: unknown,
  done: () => void,
) => void

export type Seed = {
  from: [string, string]
  to?: string
  subject: string
  text: string
  html?: string
  at: Date
  id?: string
  parents?: string[]
  headers?: Record<string, string>
  flags?: string[]
  files?: { filename: string; content: Buffer | string; contentType?: string; cid?: string }[]
}

const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')
const two = (n: number) => String(n).padStart(2, '0')

export const imapDate = (at: Date) =>
  `${two(at.getUTCDate())}-${MONTHS[at.getUTCMonth()]}-${at.getUTCFullYear()} ${two(at.getUTCHours())}:${two(at.getUTCMinutes())}:${two(at.getUTCSeconds())} +0000`

export async function rawMessage(seed: Seed, me: string) {
  const raw = await new MailComposer({
    from: { name: seed.from[0], address: seed.from[1] },
    to: seed.to ?? me,
    subject: seed.subject,
    text: seed.text,
    ...(seed.html ? { html: seed.html } : {}),
    date: seed.at,
    messageId: seed.id ?? `<${Math.random().toString(36).slice(2)}@example.com>`,
    ...(seed.parents?.length
      ? { references: seed.parents, inReplyTo: seed.parents.at(-1) ?? '' }
      : {}),
    headers: seed.headers ?? {},
    attachments: seed.files ?? [],
  })
    .compile()
    .build()
  return raw.toString('latin1')
}

export type Boxes = Partial<
  Record<'INBOX' | 'Sent' | 'Drafts' | 'Archive' | 'Spam' | 'Trash', Seed[]>
>

const SPECIAL: Record<string, string> = {
  Sent: '\\Sent',
  Drafts: '\\Drafts',
  Archive: '\\Archive',
  Spam: '\\Junk',
  Trash: '\\Trash',
}

export async function startImap(
  me: string,
  password: string,
  boxes: Boxes,
  options: {
    plugins?: string[]
    port?: number
    folders?: string[]
    token?: string
    own?: Record<string, Seed[]>
    gmail?: boolean
  } = {},
) {
  const fill = async (seeds: Seed[] = []) =>
    Promise.all(
      [...seeds]
        .sort((a, b) => +a.at - +b.at)
        .map(async (seed) => ({
          raw: await rawMessage(seed, me),
          flags: seed.flags ?? [],
          internaldate: imapDate(seed.at),
        })),
    )
  const folders: Record<string, unknown> = {}
  for (const name of options.folders ?? Object.keys(SPECIAL))
    folders[name] = {
      'special-use': SPECIAL[name],
      messages: await fill(boxes[name as keyof Boxes]),
    }
  for (const [name, seeds] of Object.entries(options.own ?? {}))
    folders[name] = { messages: await fill(seeds) }
  if (options.gmail)
    folders['[Gmail]'] = {
      flags: ['\\Noselect'],
      folders: {
        Markiert: { 'special-use': '\\Flagged', messages: await fill(boxes.INBOX) },
        Wichtig: { flags: ['\\Important'], messages: await fill(boxes.INBOX) },
        Belege: {},
      },
    }
  const user = { password, ...(options.token ? { xoauth2: { accessToken: options.token } } : {}) }
  const server = hoodiecrow({
    plugins: options.plugins ?? [
      'ID',
      'IDLE',
      'MOVE',
      'UIDPLUS',
      'ENABLE',
      'CONDSTORE',
      'SPECIAL-USE',
      'NAMESPACE',
      'UNSELECT',
      'LITERALPLUS',
      ...(options.token ? ['SASL-IR', 'XOAUTH2'] : []),
    ],
    users: { [me]: user },
    storage: {
      INBOX: { messages: await fill(boxes.INBOX) },
      '': { separator: '/', folders },
    },
  })
  let full = false
  for (const name of ['MOVE', 'UID MOVE']) {
    const run = server.getCommandHandler(name)
    if (run)
      server.setCommandHandler(name, (connection, parsed, data, done) => {
        if (!full) return run(connection, parsed, data, done)
        const attributes = [{ type: 'TEXT', value: 'Over quota' }]
        connection.send({ tag: parsed.tag, command: 'NO', attributes }, 'FULL', parsed, data)
        done()
      })
  }
  await new Promise<void>((resolve) => server.listen(options.port ?? 0, resolve))
  return {
    server,
    refuseMoves: (value: boolean) => (full = value),
    port: server.address().port,
    setToken: (accessToken: string) => {
      Object.assign(server.getUser(me), { xoauth2: { accessToken } })
    },
    count: (path: string) => server.getMailbox(path).messages.length,
    has: (path: string) => !!server.getMailbox(path),
    flags: (path: string) => server.getMailbox(path).messages.map((one) => [...one.flags].sort()),
    raws: (path: string) => server.getMailbox(path).messages.map((one) => one.raw),
    async deliver(seed: Seed, path = 'INBOX') {
      const raw = await rawMessage(seed, me)
      server.appendMessage(server.getMailbox(path), seed.flags ?? [], imapDate(seed.at), raw)
    },
    stop: () =>
      Promise.race([
        new Promise<void>((resolve) => server.close(resolve)),
        new Promise<void>((resolve) => setTimeout(resolve, 500).unref()),
      ]),
  }
}

export async function startSmtp(me: string, password: string, port = 0) {
  const received: { from: string; to: string[]; raw: string }[] = []
  let refuse = false
  const server = new SMTPServer({
    authOptional: false,
    allowInsecureAuth: true,
    disabledCommands: ['STARTTLS'],
    onAuth(auth, _session, done) {
      if (auth.username === me && auth.password === password) done(null, { user: me })
      else done(new Error('Invalid login'))
    },
    onRcptTo({ address }, _session, done) {
      if (address.startsWith('gone@'))
        done(Object.assign(new Error('No such user'), { responseCode: 550 }))
      else done()
    },
    onData(stream, session, done) {
      const chunks: Buffer[] = []
      stream.on('data', (chunk: Buffer) => chunks.push(chunk))
      stream.on('end', () => {
        if (refuse) return done(new Error('Mailbox is full'))
        const { mailFrom, rcptTo } = session.envelope
        received.push({
          from: mailFrom ? mailFrom.address : '',
          to: rcptTo.map((one) => one.address),
          raw: Buffer.concat(chunks).toString(),
        })
        done()
      })
    },
  })
  server.on('error', () => {})
  await new Promise<void>((resolve) => server.listen(port, '127.0.0.1', resolve))
  return {
    received,
    port: (server.server.address() as AddressInfo).port,
    refuse: (value: boolean) => (refuse = value),
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  }
}
