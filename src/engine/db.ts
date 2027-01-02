import { DatabaseSync, type SQLInputValue, type StatementSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import type {
  AccountPatch,
  Action,
  Address,
  Alias,
  Attachment,
  Category,
  Color,
  Counts,
  Draft,
  Folder,
  Group,
  Label,
  ListTarget,
  Message,
  ProviderId,
  Role,
  Server,
  Settings,
  Shelves,
  Sort,
  Sorted,
  Subscription,
  Task,
  Template,
  Thread,
  Part,
  ThreadPage,
  ThreadRow,
  Undo,
  Verdict,
  View,
} from '../shared/types.ts'
import { FREE, hostOf, isMadeUp, isRole, isSilent, siteOf } from '../shared/domain.ts'
import { honest } from '../shared/files.ts'
import type { Answer, Invite } from '../shared/invite.ts'
import { isAway, readAway, type Away } from '../shared/away.ts'
import { blankRule, type Rule, type RuleMail } from '../shared/rules.ts'
import { readQuery } from '../shared/search.ts'
import { wantsSomething, type Wanted } from '../shared/custom.ts'
import { wordsOf } from '../shared/rules.ts'
import { folderKey, isIcon } from '../shared/folders.ts'
import { answers, asked, kindOf, matches, nudge, wants, type Parcel } from '../shared/sense.ts'
import { sortMail, type Structure } from './parse.ts'
import { borrows, forged, isBrand, verified, type Case, type Count, type Head } from './spam.ts'
import { aliasFor } from '../shared/draft.ts'
import { senderOf } from './send.ts'
import { normalizeSubject, preview } from './text.ts'

const BULK_LIST = `m.draft = 0 AND m.from_addr <> '' AND m.verdict <> 'spam'
  AND COALESCE(f.role, '') NOT IN ('junk', 'sent', 'drafts', 'trash')
  AND COALESCE(NULLIF(m.sorted, ''), m.category) <> 'notifications'`

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY, email TEXT NOT NULL, name TEXT NOT NULL, provider TEXT NOT NULL,
  auth TEXT NOT NULL, username TEXT NOT NULL, secret TEXT NOT NULL, imap TEXT NOT NULL,
  smtp TEXT NOT NULL, signature TEXT NOT NULL DEFAULT '', position INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS folders (
  id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  path TEXT NOT NULL, name TEXT NOT NULL, role TEXT, uidvalidity TEXT, modseq TEXT,
  low_uid INTEGER, complete INTEGER NOT NULL DEFAULT 0, UNIQUE (account_id, path)
);
CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  folder_id INTEGER REFERENCES folders(id) ON DELETE CASCADE,
  srv_folder_id INTEGER REFERENCES folders(id) ON DELETE CASCADE, srv_uid INTEGER,
  message_id TEXT NOT NULL, thread_id TEXT NOT NULL, subject TEXT NOT NULL,
  from_name TEXT NOT NULL, from_addr TEXT NOT NULL, to_json TEXT NOT NULL, cc_json TEXT NOT NULL,
  reply_json TEXT NOT NULL, refs TEXT NOT NULL, date INTEGER NOT NULL,
  seen INTEGER NOT NULL, srv_seen INTEGER NOT NULL,
  starred INTEGER NOT NULL, srv_starred INTEGER NOT NULL,
  answered INTEGER NOT NULL DEFAULT 0, srv_answered INTEGER NOT NULL DEFAULT 0,
  draft INTEGER NOT NULL DEFAULT 0, files INTEGER NOT NULL DEFAULT 0,
  snippet TEXT NOT NULL DEFAULT '', category TEXT NOT NULL, mine INTEGER NOT NULL DEFAULT 0,
  unsubscribe TEXT NOT NULL DEFAULT '', loaded INTEGER NOT NULL DEFAULT 0, structure TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS messages_server ON messages (srv_folder_id, srv_uid);
DROP INDEX IF EXISTS messages_from;
CREATE INDEX IF NOT EXISTS messages_who ON messages (account_id, from_addr, date);
DROP INDEX IF EXISTS messages_folder;
CREATE INDEX IF NOT EXISTS messages_list ON messages
  (folder_id, thread_id, date DESC, id DESC, seen, starred, files, category);
CREATE INDEX IF NOT EXISTS messages_unread ON messages (folder_id, thread_id, category) WHERE seen = 0;
CREATE INDEX IF NOT EXISTS messages_starred ON messages (account_id, folder_id) WHERE starred = 1;
CREATE INDEX IF NOT EXISTS messages_thread ON messages (thread_id);
CREATE INDEX IF NOT EXISTS messages_mid ON messages (account_id, message_id);
CREATE TABLE IF NOT EXISTS bodies (
  message_id INTEGER PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,
  html TEXT NOT NULL, text TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS attachments (
  id INTEGER PRIMARY KEY, message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  part TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, size INTEGER NOT NULL,
  cid TEXT NOT NULL, inline INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS attachments_message ON attachments (message_id);
CREATE TABLE IF NOT EXISTS thread_refs (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  ref TEXT NOT NULL, thread_id TEXT NOT NULL, PRIMARY KEY (account_id, ref)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS thread_refs_thread ON thread_refs (thread_id);
CREATE TABLE IF NOT EXISTS changes (
  n INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, at INTEGER NOT NULL, app TEXT NOT NULL, action TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS changed (
  n INTEGER NOT NULL REFERENCES changes(n) ON DELETE CASCADE, thread_id TEXT NOT NULL,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, state TEXT NOT NULL,
  PRIMARY KEY (n, thread_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS changed_thread ON changed (thread_id);
CREATE TABLE IF NOT EXISTS contacts (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  address TEXT NOT NULL, name TEXT NOT NULL, sent INTEGER NOT NULL DEFAULT 0,
  received INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, address)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS senders (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  address TEXT NOT NULL, category TEXT, images INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (account_id, address)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS drafts (
  id TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  data TEXT NOT NULL, state TEXT NOT NULL, send_at INTEGER NOT NULL, updated INTEGER NOT NULL,
  error TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS snoozes (
  thread_id TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  until INTEGER NOT NULL, since INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS tokens (
  token TEXT PRIMARY KEY, spam INTEGER NOT NULL, ham INTEGER NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS logos (
  site TEXT PRIMARY KEY, data TEXT NOT NULL, until INTEGER NOT NULL
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS gates (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  site TEXT NOT NULL, server TEXT NOT NULL, PRIMARY KEY (account_id, site)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS own (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS remote (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  key TEXT NOT NULL, parent TEXT NOT NULL DEFAULT '', sig TEXT NOT NULL DEFAULT '',
  UNIQUE (account_id, key)
);
CREATE TABLE IF NOT EXISTS labels (
  id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL DEFAULT '', name TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT '', about TEXT NOT NULL DEFAULT '', used INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS learned (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  address TEXT NOT NULL, was INTEGER NOT NULL, label INTEGER NOT NULL,
  PRIMARY KEY (account_id, address, was)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS todo (
  thread_id TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  done INTEGER NOT NULL DEFAULT 0, wait INTEGER NOT NULL DEFAULT 0, wait_from INTEGER NOT NULL DEFAULT 0,
  judged INTEGER NOT NULL DEFAULT 0, level INTEGER NOT NULL DEFAULT 0, why TEXT NOT NULL DEFAULT '',
  nudged INTEGER NOT NULL DEFAULT 0, nudge TEXT NOT NULL DEFAULT ''
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS parcels (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  key TEXT NOT NULL, message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  state TEXT NOT NULL, day INTEGER NOT NULL, PRIMARY KEY (account_id, key, message_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS messages_recent ON messages (account_id, date);
CREATE TABLE IF NOT EXISTS unfiled (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE, raw BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id INTEGER REFERENCES accounts(id) ON DELETE CASCADE, data TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS templates (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, subject TEXT NOT NULL, html TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS away_told (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  address TEXT NOT NULL, PRIMARY KEY (account_id, address)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS muted (
  thread_id TEXT PRIMARY KEY, account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS invites (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  uid TEXT NOT NULL, only INTEGER NOT NULL, version INTEGER NOT NULL, answer TEXT NOT NULL,
  PRIMARY KEY (account_id, uid, only)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS spent (kind TEXT PRIMARY KEY, id INTEGER NOT NULL) WITHOUT ROWID;
CREATE TRIGGER IF NOT EXISTS messages_spent AFTER DELETE ON messages BEGIN
  INSERT INTO spent VALUES ('messages', OLD.id)
  ON CONFLICT (kind) DO UPDATE SET id = MAX(id, excluded.id);
END;
CREATE TRIGGER IF NOT EXISTS attachments_spent AFTER DELETE ON attachments BEGIN
  INSERT INTO spent VALUES ('attachments', OLD.id)
  ON CONFLICT (kind) DO UPDATE SET id = MAX(id, excluded.id);
END;
CREATE TRIGGER IF NOT EXISTS folders_spent AFTER DELETE ON folders BEGIN
  INSERT INTO spent VALUES ('folders', OLD.id)
  ON CONFLICT (kind) DO UPDATE SET id = MAX(id, excluded.id);
END;
CREATE VIRTUAL TABLE IF NOT EXISTS search USING fts5 (
  subject, sender, recipients, body, tokenize = 'unicode61 remove_diacritics 2'
);
`

const COLUMNS = [
  ['messages', 'head', `TEXT NOT NULL DEFAULT ''`],
  ['messages', 'verdict', `TEXT NOT NULL DEFAULT ''`],
  ['messages', 'score', 'REAL NOT NULL DEFAULT 0'],
  ['messages', 'why', `TEXT NOT NULL DEFAULT '[]'`],
  ['messages', 'learned', 'INTEGER NOT NULL DEFAULT 0'],
  ['messages', 'tries', 'INTEGER NOT NULL DEFAULT 0'],
  ['messages', 'sorted', `TEXT NOT NULL DEFAULT ''`],
  ['messages', 'asks', 'INTEGER NOT NULL DEFAULT 0'],
  ['messages', 'label', 'INTEGER NOT NULL DEFAULT 0'],
  ['messages', 'labeled', 'INTEGER NOT NULL DEFAULT 0'],
  ['messages', 'ruled', 'INTEGER NOT NULL DEFAULT 0'],
  ['senders', 'trust', 'INTEGER NOT NULL DEFAULT 0'],
  ['senders', 'left_at', 'INTEGER NOT NULL DEFAULT 0'],
  ['senders', 'blocked', 'INTEGER NOT NULL DEFAULT 0'],
  ['folders', 'color', `TEXT NOT NULL DEFAULT ''`],
  ['folders', 'icon', `TEXT NOT NULL DEFAULT ''`],
  ['accounts', 'aliases', `TEXT NOT NULL DEFAULT '[]'`],
  ['accounts', 'away', `TEXT NOT NULL DEFAULT ''`],
  ['todo', 'done_at', 'INTEGER NOT NULL DEFAULT 0'],
  ['labels', 'icon', `TEXT NOT NULL DEFAULT ''`],
] as const

const LABELS: [string, string, Color][] = [
  ['delivery', 'Delivery', 'orange'],
  ['order', 'Order', 'yellow'],
  ['bill', 'Bill', 'green'],
  ['travel', 'Travel', 'blue'],
  ['meeting', 'Meeting', 'purple'],
  ['sign-in', 'Sign-in', 'teal'],
]

const DAY = 86_400_000
/** How far back open conversations are looked for. */
const REACH = 30 * DAY
/** How long finished conversations stay in the sidebar, and how many. */
const DONE_FOR = 7 * DAY
const SHELF = 50
const BY_RULE = 1
const BY_HAND = 2
const BY_AI = 3

type Open = Task & { id: number; threadId: string; accountId: number }
/** Lists that only the sidebar has. */
type Shelf = { kind: 'waits' } | { kind: 'done' }

/** What has become of a conversation that an AI app has moved. */
export type Changed = {
  id: string
  accountId: number
  state: 'confirmed' | 'waiting' | 'refused' | 'there' | 'unknown' | 'elsewhere'
}

const NOW = `CAST(unixepoch('subsec') * 1000 AS INTEGER)`

const NAME = `(SELECT CASE WHEN o.mine THEN COALESCE(NULLIF(json_extract(o.to_json, '$[0].name'), ''),
    json_extract(o.to_json, '$[0].address'), '') ELSE COALESCE(NULLIF(o.from_name, ''), o.from_addr) END
  FROM messages o WHERE o.id = t.id) COLLATE NOCASE`

const ORDERS: Record<Sort, string> = {
  newest: 'sort DESC, t.id DESC',
  oldest: 'sort, t.id',
  unread: 't.seen, sort DESC, t.id DESC',
  starred: 't.starred > 0 DESC, sort DESC, t.id DESC',
  files: 't.files > 0 DESC, sort DESC, t.id DESC',
  sender: `${NAME}, sort DESC, t.id DESC`,
  subject: `(SELECT o.subject FROM messages o WHERE o.id = t.id) COLLATE NOCASE, sort DESC, t.id DESC`,
}

/** The parts of a mail that a rule can change. */
type Kept = {
  id: number
  account_id: number
  folder_id: number | null
  seen: number
  starred: number
  category: Category
  /** A rule chose the category, so sorting leaves it alone. */
  ruled: number
  label: number
  labeled: number
}

export type AccountRow = {
  id: number
  email: string
  name: string
  provider: ProviderId
  auth: 'password' | 'oauth'
  username: string
  secret: string
  imap: Server
  smtp: Server
  signature: string
  aliases: Alias[]
  away: Away
}

/** Every address that is you, the main one first. */
export const ownAddresses = (account: Pick<AccountRow, 'email' | 'aliases'>) => [
  account.email.toLowerCase(),
  ...account.aliases.map((one) => one.address.toLowerCase()),
]

/** The address of yours that a mail went to, or nothing. */
export const meIn = (account: Pick<AccountRow, 'email' | 'aliases'>, to: string[]) => {
  const domains = account.aliases.flatMap((one) =>
    one.all ? [one.address.slice(one.address.indexOf('@'))] : [],
  )
  return (
    ownAddresses(account).find((one) => to.includes(one)) ??
    to.find((one) => domains.some((domain) => one.endsWith(domain))) ??
    ''
  )
}

export type FolderRow = {
  id: number
  account_id: number
  path: string
  name: string
  role: Role | null
  uidvalidity: string | null
  modseq: string | null
  low_uid: number | null
  complete: number
  color: Color
  icon: string
}

export type Incoming = {
  uid: number
  messageId: string
  refs: string[]
  threadKey: string
  subject: string
  from: Address
  to: Address[]
  cc: Address[]
  replyTo: Address[]
  date: number
  seen: boolean
  starred: boolean
  answered: boolean
  draft: boolean
  category: Category
  sorted: Sorted
  mine: boolean
  sent: boolean
  unsubscribe: string
  structure: Structure
  head: Head
}

export type Dirty = {
  id: number
  folder_id: number | null
  srv_folder_id: number
  srv_uid: number
  seen: number
  srv_seen: number
  starred: number
  srv_starred: number
  answered: number
  srv_answered: number
}

const DEFAULTS: Settings = {
  theme: 'system',
  images: 'always',
  notify: 'important',
  notifyFor: [],
  spam: 'move',
  logos: true,
  layout: 'side',
  needsSide: true,
  foldersOpen: false,
  beside: 'hover',
  account: -1,
  sort: 'newest',
  preview: 'long',
  headings: true,
  numbers: 'few',
  tabs: 'names',
  icons: {},
  banners: 'system',
  cards: true,
  sound: true,
  soundFor: { how: 'all', who: [] },
  boxes: [],
  hidden: [],
  senders: 'name',
  undoSeconds: 6,
  googleClientId: '',
  googleClientSecret: '',
  microsoftClientId: '',
  followDays: 3,
  parcels: true,
  ai: false,
  aiMay: {
    read: 'on',
    sort: 'on',
    write: 'on',
    send: 'ask',
    delete: 'ask',
    files: 'ask',
    setup: 'ask',
  },
  aiHidden: [],
  aiApps: {},
  aiFrom: 'local',
  aiModel: '',
  aiCloud: { claude: 'claude-opus-5-6', openai: 'gpt-6.2-sol' },
  aiAhead: true,
  aiAheadCloud: false,
  aiSide: true,
  aiServers: [],
  look: {},
}

type Row = Record<string, string | number | null>

export class Store {
  #db: DatabaseSync
  #cache = new Map<string, StatementSync>()

  constructor(path: string) {
    this.#db = new DatabaseSync(path)
    this.#db.exec(SCHEMA)
    for (const [table, column, type] of COLUMNS) {
      const there = this.#db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
      if (!there.some((one) => one.name === column))
        this.#db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
    }
    this.#db.exec('CREATE INDEX IF NOT EXISTS messages_label ON messages (label) WHERE label > 0')
    for (const [kind, name, color] of LABELS)
      this.#run(
        `INSERT INTO labels (kind, name, color) SELECT ?, ?, ?
         WHERE NOT EXISTS (SELECT 1 FROM labels WHERE kind = ?)`,
        kind,
        name,
        color,
        kind,
      )
  }

  close() {
    this.#cache.clear()
    this.#db.exec('PRAGMA analysis_limit = 400; PRAGMA optimize')
    this.#db.close()
  }

  #sql(text: string) {
    let found = this.#cache.get(text)
    if (!found) {
      found = this.#db.prepare(text)
      this.#cache.set(text, found)
    }
    return found
  }

  #all<T = Row>(text: string, ...args: SQLInputValue[]) {
    return this.#sql(text).all(...args) as T[]
  }

  #get<T = Row>(text: string, ...args: SQLInputValue[]) {
    return this.#sql(text).get(...args) as T | undefined
  }

  #run(text: string, ...args: SQLInputValue[]) {
    return this.#sql(text).run(...args)
  }

  transaction<T>(work: () => T): T {
    this.#db.exec('BEGIN')
    try {
      const out = work()
      this.#db.exec('COMMIT')
      return out
    } catch (error) {
      this.#db.exec('ROLLBACK')
      throw error
    }
  }

  settings(): Settings {
    const out: Record<string, unknown> = { ...DEFAULTS }
    for (const row of this.#all<{ key: string; value: string }>('SELECT * FROM settings'))
      if (row.key in DEFAULTS) out[row.key] = JSON.parse(row.value)
    const found = out as Settings
    const aiMay = { ...DEFAULTS.aiMay, ...found.aiMay }
    return {
      ...found,
      // Nobody can be asked about every single look, so there is only yes or no.
      aiMay: aiMay.read === 'ask' ? { ...aiMay, read: 'off' } : aiMay,
      aiCloud: { ...DEFAULTS.aiCloud, ...found.aiCloud },
    }
  }

  note(key: string) {
    return (
      this.#get<{ value: string }>('SELECT value FROM settings WHERE key = ?', key)?.value ?? ''
    )
  }

  /** All of them that start with the same word, without that word. */
  notes(start: string) {
    return this.#all<{ key: string; value: string }>(
      'SELECT key, value FROM settings WHERE SUBSTR(key, 1, ?) = ?',
      start.length,
      start,
    ).map((one) => ({ key: one.key.slice(start.length), value: one.value }))
  }

  setNote(key: string, value: string) {
    this.#run('INSERT OR REPLACE INTO settings VALUES (?, ?)', key, value)
  }

  /** Leaves nothing of the old value behind in the file. */
  #wipe(write: () => void) {
    this.#db.exec('PRAGMA secure_delete = ON')
    write()
    this.#db.exec('PRAGMA wal_checkpoint(TRUNCATE); PRAGMA secure_delete = OFF')
  }

  sealClientSecret(value: string) {
    this.#wipe(() => this.setSettings({ googleClientSecret: value }))
  }

  /** Already encrypted. An empty value takes it away. */
  setSecret(key: string, value: string) {
    this.#wipe(() => {
      if (value) this.setNote(key, value)
      else this.#run('DELETE FROM settings WHERE key = ?', key)
    })
  }

  setSettings(given: Partial<Settings>) {
    const { aiFrom } = given
    // Sending every new mail to one company says nothing about the other one.
    const other = aiFrom && aiFrom !== 'local' && aiFrom !== this.settings().aiFrom
    const patch = other ? { aiAheadCloud: false, ...given } : given
    for (const [key, value] of Object.entries(patch))
      if (key in DEFAULTS)
        this.#run('INSERT OR REPLACE INTO settings VALUES (?, ?)', key, JSON.stringify(value))
    return this.settings()
  }

  accounts(): AccountRow[] {
    return this.#all('SELECT * FROM accounts ORDER BY position, id').map((row) => ({
      ...(row as unknown as AccountRow),
      imap: JSON.parse(row.imap as string) as Server,
      smtp: JSON.parse(row.smtp as string) as Server,
      aliases: JSON.parse(row.aliases as string) as Alias[],
      away: readAway(row.away as string),
    }))
  }

  account(id: number) {
    return this.accounts().find((one) => one.id === id)
  }

  addAccount(input: Omit<AccountRow, 'id' | 'signature' | 'aliases' | 'away'>) {
    const next = this.#get<{ n: number }>(
      'SELECT COALESCE(MAX(position), 0) + 1 AS n FROM accounts',
    )
    const done = this.#run(
      `INSERT INTO accounts (email, name, provider, auth, username, secret, imap, smtp, position)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      input.email,
      input.name,
      input.provider,
      input.auth,
      input.username,
      input.secret,
      JSON.stringify(input.imap),
      JSON.stringify(input.smtp),
      next?.n ?? 1,
    )
    return Number(done.lastInsertRowid)
  }

  updateAccount(id: number, patch: AccountPatch & { secret?: string }) {
    if (patch.aliases) {
      this.#run('UPDATE accounts SET aliases = ? WHERE id = ?', JSON.stringify(patch.aliases), id)
      // Mail you already sent from there is yours too.
      for (const { address } of patch.aliases)
        this.#run(
          `UPDATE messages SET mine = 1, sorted = 'important', category = 'important'
           WHERE account_id = ? AND from_addr = ? AND mine = 0 AND folder_id IN
             (SELECT id FROM folders WHERE account_id = ? AND role IN ('sent', 'drafts'))`,
          id,
          address,
          id,
        )
    }
    if (patch.away) {
      const was = this.account(id)?.away
      const over = !was?.on || (was.until > 0 && was.until <= Date.now())
      if (!patch.away.on || over || was.from !== patch.away.from)
        this.#run('DELETE FROM away_told WHERE account_id = ?', id)
      this.#run('UPDATE accounts SET away = ? WHERE id = ?', JSON.stringify(patch.away), id)
    }
    for (const key of ['name', 'signature', 'secret'] as const) {
      const value = patch[key]
      if (value !== undefined) this.#run(`UPDATE accounts SET ${key} = ? WHERE id = ?`, value, id)
    }
  }

  moveAccount(id: number, to: number) {
    const ids = this.accounts().map((one) => one.id)
    const from = ids.indexOf(id)
    if (from < 0) return
    ids.splice(from, 1)
    ids.splice(Math.max(0, Math.min(to, ids.length)), 0, id)
    this.transaction(() =>
      ids.forEach((one, index) =>
        this.#run('UPDATE accounts SET position = ? WHERE id = ?', index, one),
      ),
    )
  }

  removeAccount(id: number) {
    this.transaction(() => {
      this.#run(
        'DELETE FROM search WHERE rowid IN (SELECT id FROM messages WHERE account_id = ?)',
        id,
      )
      this.#run('DELETE FROM accounts WHERE id = ?', id)
    })
  }

  folders(accountId: number) {
    return this.#all<FolderRow>(
      'SELECT * FROM folders WHERE account_id = ? ORDER BY name COLLATE NOCASE, path',
      accountId,
    )
  }

  folder(id: number) {
    return this.#get<FolderRow>('SELECT * FROM folders WHERE id = ?', id)
  }

  role(accountId: number, role: Role) {
    return this.#get<FolderRow>(
      'SELECT * FROM folders WHERE account_id = ? AND role = ?',
      accountId,
      role,
    )
  }

  publicFolders(accountId: number): Folder[] {
    return this.folders(accountId).map(({ id, name, path, role, color, icon }) => ({
      id,
      name,
      path,
      role,
      color,
      icon: isIcon(icon) ? icon : 'folder',
    }))
  }

  setFolders(accountId: number, list: { path: string; name: string; role: Role | null }[]) {
    this.transaction(() => {
      const keep = new Set(list.map((one) => one.path))
      for (const old of this.folders(accountId)) if (!keep.has(old.path)) this.#dropFolder(old.id)
      for (const one of list)
        this.#run(
          `INSERT INTO folders (id, account_id, path, name, role) VALUES (?, ?, ?, ?, ?)
           ON CONFLICT (account_id, path) DO UPDATE SET name = excluded.name, role = excluded.role`,
          this.#nextId('folders'),
          accountId,
          one.path,
          one.name,
          one.role,
        )
    })
  }

  #dropFolder(id: number) {
    this.resetFolder(id)
    this.#run('DELETE FROM folders WHERE id = ?', id)
  }

  dropFolder(id: number) {
    this.transaction(() => this.#dropFolder(id))
  }

  colorFolder(id: number, color: Color) {
    this.#run('UPDATE folders SET color = ? WHERE id = ?', color, id)
  }

  iconFolder(id: number, icon: string) {
    this.#run('UPDATE folders SET icon = ? WHERE id = ?', icon, id)
  }

  movePaths(accountId: number, moved: { from: string; to: string }[]) {
    this.transaction(() => {
      for (const { from, to } of moved)
        this.#run(
          'UPDATE OR IGNORE folders SET path = ? WHERE account_id = ? AND path = ?',
          to,
          accountId,
          from,
        )
    })
  }

  resetFolder(id: number) {
    for (const row of this.#all<{ id: number }>(
      'SELECT id FROM messages WHERE srv_folder_id = ? OR folder_id = ?',
      id,
      id,
    ))
      this.#dropMessage(row.id)
    this.#run('UPDATE folders SET low_uid = NULL, modseq = NULL, complete = 0 WHERE id = ?', id)
  }

  saveFolder(
    id: number,
    patch: { uidvalidity?: string; modseq?: string | null; low_uid?: number; complete?: number },
  ) {
    for (const key of ['uidvalidity', 'modseq', 'low_uid', 'complete'] as const) {
      const value = patch[key]
      if (value !== undefined) this.#run(`UPDATE folders SET ${key} = ? WHERE id = ?`, value, id)
    }
  }

  #dropMessage(id: number) {
    this.#run('DELETE FROM search WHERE rowid = ?', id)
    this.#run('DELETE FROM messages WHERE id = ?', id)
  }

  uids(folderId: number) {
    return this.#all<{ srv_uid: number }>(
      'SELECT srv_uid FROM messages WHERE srv_folder_id = ? AND srv_uid IS NOT NULL ORDER BY srv_uid',
      folderId,
    ).map((row) => row.srv_uid)
  }

  vanish(folderId: number, uids: number[]) {
    this.transaction(() => {
      for (const uid of uids) {
        const row = this.#get<{ id: number }>(
          'SELECT id FROM messages WHERE srv_folder_id = ? AND srv_uid = ?',
          folderId,
          uid,
        )
        if (row) this.#dropMessage(row.id)
      }
    })
  }

  dropUnplaced(folderId: number) {
    for (const row of this.#all<{ id: number }>(
      'SELECT id FROM messages WHERE srv_folder_id = ? AND srv_uid IS NULL',
      folderId,
    ))
      this.#dropMessage(row.id)
  }

  setServerFlags(folderId: number, uid: number, seen: number, starred: number) {
    const row = this.#get<{ id: number; srv_seen: number; srv_starred: number }>(
      'SELECT id, srv_seen, srv_starred FROM messages WHERE srv_folder_id = ? AND srv_uid = ?',
      folderId,
      uid,
    )
    if (!row || (row.srv_seen === seen && row.srv_starred === starred)) return false
    this.#run(
      `UPDATE messages SET
        seen = CASE WHEN seen = srv_seen THEN ? ELSE seen END, srv_seen = ?,
        starred = CASE WHEN starred = srv_starred THEN ? ELSE starred END, srv_starred = ?
       WHERE id = ?`,
      seen,
      seen,
      starred,
      starred,
      row.id,
    )
    return true
  }

  /** Rules, undo and open windows remember ids, so one that is gone never comes back. */
  #nextId(kind: 'messages' | 'attachments' | 'folders') {
    const row = this.#get<{ top: number }>(
      `SELECT MAX(COALESCE((SELECT MAX(id) FROM ${kind}), 0),
         COALESCE((SELECT id FROM spent WHERE kind = ?), 0)) AS top`,
      kind,
    )
    return Number(row?.top ?? 0) + 1
  }

  sawGate(accountId: number, server: string, site: string) {
    this.#run('INSERT OR REPLACE INTO gates VALUES (?, ?, ?)', accountId, site, server)
  }

  gate(accountId: number) {
    const row = this.#get<{ server: string; n: number; total: number }>(
      `SELECT server, COUNT(*) AS n, SUM(COUNT(*)) OVER () AS total FROM gates
       WHERE account_id = ? GROUP BY server ORDER BY n DESC LIMIT 1`,
      accountId,
    )
    return row?.server && row.n >= 5 && row.n / row.total >= 0.6 ? row.server : null
  }

  trying(ids: number[]) {
    this.transaction(() => {
      for (const id of ids) this.#run('UPDATE messages SET tries = tries + 1 WHERE id = ?', id)
    })
  }

  settled(ids: number[]) {
    this.transaction(() => {
      for (const id of ids) this.#run('UPDATE messages SET tries = 0 WHERE id = ?', id)
    })
  }

  forgetHeads() {
    this.#run(
      `UPDATE messages SET head = '' WHERE srv_uid IS NOT NULL
       AND srv_folder_id IN (SELECT id FROM folders WHERE role IN ('inbox', 'archive', 'junk'))`,
    )
  }

  /** Mail that failed the check gets looked at again, because some sites don’t mind that. */
  forgetFailed() {
    this.#run(
      `UPDATE messages SET head = '' WHERE srv_uid IS NOT NULL AND head LIKE '%"dmarc":"fail"%'
       AND srv_folder_id IN (SELECT id FROM folders WHERE role IN ('inbox', 'archive', 'junk'))`,
    )
  }

  forgetMissingLogos() {
    this.#run(`DELETE FROM logos WHERE data = ''`)
  }

  #threadFor(accountId: number, keys: string[]) {
    const found = new Set<string>()
    for (const key of keys) {
      const row = this.#get<{ thread_id: string }>(
        'SELECT thread_id FROM thread_refs WHERE account_id = ? AND ref = ?',
        accountId,
        key,
      )
      if (row) found.add(row.thread_id)
    }
    const [first = randomUUID(), ...rest] = found
    for (const other of rest) {
      this.#run('UPDATE messages SET thread_id = ? WHERE thread_id = ?', first, other)
      this.#run('UPDATE thread_refs SET thread_id = ? WHERE thread_id = ?', first, other)
      this.#run('UPDATE OR REPLACE snoozes SET thread_id = ? WHERE thread_id = ?', first, other)
      this.#run('UPDATE OR REPLACE todo SET thread_id = ? WHERE thread_id = ?', first, other)
      this.#run('UPDATE OR REPLACE muted SET thread_id = ? WHERE thread_id = ?', first, other)
      this.#run('UPDATE OR REPLACE changed SET thread_id = ? WHERE thread_id = ?', first, other)
    }
    for (const key of keys)
      this.#run('INSERT OR IGNORE INTO thread_refs VALUES (?, ?, ?)', accountId, key, first)
    return first
  }

  insert(accountId: number, folderId: number, input: Incoming) {
    const seen = +input.seen
    const starred = +input.starred
    const answered = +input.answered
    const there = this.#get<{ id: number }>(
      'SELECT id FROM messages WHERE srv_folder_id = ? AND srv_uid = ?',
      folderId,
      input.uid,
    )
    if (there) {
      this.setServerFlags(folderId, input.uid, seen, starred)
      return { id: there.id, fresh: false, threadId: '' }
    }
    const waiting = input.messageId
      ? this.#get<{ id: number }>(
          `SELECT id FROM messages WHERE srv_folder_id = ? AND srv_uid IS NULL AND message_id = ?`,
          folderId,
          input.messageId,
        )
      : undefined
    if (waiting) {
      this.#run('UPDATE messages SET srv_uid = ? WHERE id = ?', input.uid, waiting.id)
      this.setServerFlags(folderId, input.uid, seen, starred)
      return { id: waiting.id, fresh: false, threadId: '' }
    }
    const keys = [input.messageId, input.threadKey, ...input.refs].filter(Boolean)
    const threadId = this.#threadFor(accountId, [...new Set(keys)])
    const files = input.structure.files.filter((one) => !one.inline)
    const done = this.#run(
      `INSERT INTO messages (id, account_id, folder_id, srv_folder_id, srv_uid, message_id, thread_id,
        subject, from_name, from_addr, to_json, cc_json, reply_json, refs, date, seen, srv_seen,
        starred, srv_starred, answered, srv_answered, draft, files, category, sorted, mine,
        unsubscribe, structure, head)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      this.#nextId('messages'),
      accountId,
      folderId,
      folderId,
      input.uid,
      input.messageId,
      threadId,
      input.subject,
      input.from.name,
      input.from.address,
      JSON.stringify(input.to),
      JSON.stringify(input.cc),
      JSON.stringify(input.replyTo),
      input.refs.join(' '),
      input.date,
      seen,
      seen,
      starred,
      starred,
      answered,
      answered,
      +input.draft,
      files.length,
      input.category,
      input.sorted,
      +input.mine,
      input.unsubscribe,
      JSON.stringify(input.structure),
      JSON.stringify(input.head),
    )
    const id = Number(done.lastInsertRowid)
    for (const file of input.structure.files)
      this.#run(
        `INSERT INTO attachments (id, message_id, part, name, type, size, cid, inline)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        this.#nextId('attachments'),
        id,
        file.part,
        file.name,
        file.type,
        file.size,
        file.cid,
        +file.inline,
      )
    this.#run(
      'INSERT INTO search (rowid, subject, sender, recipients, body) VALUES (?, ?, ?, ?, ?)',
      id,
      input.subject,
      `${input.from.name} ${input.from.address}`,
      [...input.to, ...input.cc].map((one) => `${one.name} ${one.address}`).join(' '),
      '',
    )
    if (input.sent && input.mine) {
      // An automatic answer or a goodbye to a newsletter doesn’t make someone a contact.
      for (const one of [...input.to, ...input.cc])
        if (!input.head.auto && !this.#justLeft(accountId, one.address, input.date))
          this.#meet(accountId, one, input.date, 1, 0)
    } else if (!input.mine) this.#meet(accountId, input.from, input.date, 0, 1)
    return { id, fresh: true, threadId }
  }

  #justLeft(accountId: number, address: string, date: number) {
    return !!this.#get(
      `SELECT 1 FROM senders WHERE account_id = ? AND address = ? AND left_at > 0
       AND ABS(left_at - ?) < 900000`,
      accountId,
      address,
      date,
    )
  }

  #meet(accountId: number, who: Address, date: number, sent: number, received: number) {
    if (!who.address) return
    this.#run(
      `INSERT INTO contacts VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (account_id, address) DO UPDATE SET
         name = CASE WHEN excluded.name <> '' THEN excluded.name ELSE name END,
         sent = sent + excluded.sent, received = received + excluded.received,
         last = MAX(last, excluded.last)`,
      accountId,
      who.address,
      who.name,
      sent,
      received,
      date,
    )
  }

  contacts(accountId: number, query: string, everyone = false): Address[] {
    const like = `%${query.toLowerCase().replace(/[%_\\]/g, '\\$&')}%`
    return this.#all<Address & { sent: number }>(
      `SELECT name, address, MAX(sent) AS sent FROM contacts
       WHERE (? = 0 OR account_id = ?) AND (LOWER(name) LIKE ? ESCAPE '\\' OR address LIKE ? ESCAPE '\\')
         AND (sent > 0 OR ((? OR address NOT LIKE '%reply%') AND EXISTS (
           SELECT 1 FROM messages m WHERE m.account_id = contacts.account_id
             AND m.from_addr = contacts.address AND m.verdict IN ('', 'ok')
             AND (? <> '%%' OR m.category IN ('important', 'other')))))
       GROUP BY address ORDER BY MAX(sent) DESC, MAX(received) DESC, MAX(last) DESC LIMIT 200`,
      accountId,
      accountId,
      like,
      like,
      everyone ? 1 : 0,
      like,
    )
      .filter((one) => one.sent > 0 || !isMadeUp(one.address))
      .slice(0, 6)
      .map(({ name, address }) => ({ name, address }))
  }

  knows(accountId: number, address: string) {
    return !!this.#get(
      'SELECT 1 FROM contacts WHERE account_id = ? AND address = ? AND sent > 0',
      accountId,
      address,
    )
  }

  wroteAny(accountId: number, ids: string[]) {
    return ids.some(
      (id) =>
        !!this.#get(
          'SELECT 1 FROM messages WHERE account_id = ? AND message_id = ? AND mine = 1',
          accountId,
          id,
        ),
    )
  }

  senderCategory(accountId: number, address: string) {
    return this.#get<{ category: Category | null }>(
      'SELECT category FROM senders WHERE account_id = ? AND address = ?',
      accountId,
      address,
    )?.category
  }

  subscriptions(accountId: number): Subscription[] {
    return this.#all<Record<string, string | number | null>>(
      `SELECT m.account_id, m.from_addr, m.from_name, m.head, m.verdict, 0 AS mine,
        MAX(m.date) AS last, COUNT(*) AS total, SUM(m.date > ?) AS recent,
        COALESCE(s.left_at, 0) AS left_at
       FROM messages m JOIN folders f ON f.id = m.folder_id
       LEFT JOIN senders s ON s.account_id = m.account_id AND s.address = m.from_addr
       WHERE (? = 0 OR m.account_id = ?) AND m.mine = 0 AND m.unsubscribe <> ''
         AND m.verdict <> 'spam' AND COALESCE(f.role, '') NOT IN ('junk', 'sent', 'drafts')
       GROUP BY m.account_id, m.from_addr
       HAVING SUM(COALESCE(NULLIF(m.sorted, ''), m.category) <> 'notifications') > 0
       ORDER BY recent DESC, last DESC`,
      Date.now() - 90 * 86_400_000,
      accountId,
      accountId,
    ).map((row) => ({
      accountId: Number(row.account_id),
      address: String(row.from_addr),
      name: String(row.from_name || row.from_addr),
      logo: logoOf(row),
      recent: Number(row.recent),
      total: Number(row.total),
      last: Number(row.last),
      left: Number(row.left_at),
    }))
  }

  selectedLists(threadIds: string[]) {
    return this.#all<ListTarget & { unsubscribe: string; date: number; left: number }>(
      `SELECT m.account_id AS accountId, m.from_addr AS address, m.id AS messageId,
        m.unsubscribe, m.date, COALESCE(s.left_at, 0) AS "left"
       FROM messages m JOIN folders f ON f.id = m.folder_id
       LEFT JOIN senders s ON s.account_id = m.account_id AND s.address = m.from_addr
       WHERE m.thread_id IN (SELECT value FROM json_each(?))
         AND m.mine = 0 AND m.unsubscribe <> '' AND ${BULK_LIST}
       ORDER BY m.date DESC, m.id DESC`,
      JSON.stringify(threadIds),
    )
  }

  listMail(accountId: number, address: string, id = 0) {
    return this.#get<{
      unsubscribe: string
      verdict: string
      notice: number
      date: number
      left: number
      eligible: number
      srv_uid: number | null
      srv_folder_id: number | null
    }>(
      `SELECT m.unsubscribe, m.verdict, m.srv_uid, m.srv_folder_id, m.date,
        COALESCE(s.left_at, 0) AS "left",
        (${BULK_LIST}) AS eligible,
        COALESCE(NULLIF(m.sorted, ''), m.category) = 'notifications' AS notice
       FROM messages m JOIN folders f ON f.id = m.folder_id
       LEFT JOIN senders s ON s.account_id = m.account_id AND s.address = m.from_addr
       WHERE m.account_id = ? AND m.from_addr = ? AND m.mine = 0 AND m.unsubscribe <> ''
         AND (? = 0 OR m.id = ?) AND COALESCE(f.role, '') <> 'junk'
       ORDER BY notice, m.date DESC LIMIT 1`,
      accountId,
      address,
      id,
      id,
    )
  }

  leave(accountId: number, address: string, at: number) {
    this.#run(
      `INSERT INTO senders (account_id, address, left_at) VALUES (?, ?, ?)
       ON CONFLICT (account_id, address) DO UPDATE SET left_at = excluded.left_at`,
      accountId,
      address,
      at,
    )
  }

  resort(after: number, limit: number) {
    const ids = this.#all<{ id: number }>(
      `SELECT id FROM messages WHERE id > ? AND mine = 0 AND head NOT IN ('', 'null')
       ORDER BY id LIMIT ?`,
      after,
      limit,
    ).map((one) => one.id)
    this.transaction(() => ids.forEach((id) => this.#resort(id)))
    return ids.at(-1) ?? 0
  }

  #resort(id: number) {
    const row = this.#get<Record<string, string | number | null>>(
      `SELECT m.account_id, m.from_addr, m.to_json, m.cc_json, m.subject, m.refs, m.head,
        m.sorted, m.category, a.email, a.aliases FROM messages m JOIN accounts a ON a.id = m.account_id
       WHERE m.id = ? AND m.mine = 0`,
      id,
    )
    const head = readStoredHead(row?.head)
    if (!row || !head) return
    const accountId = Number(row.account_id)
    const from = String(row.from_addr)
    const everyone = [row.to_json, row.cc_json].flatMap(
      (one) => JSON.parse(String(one)) as Address[],
    )
    const before = String(row.sorted)
    const next = sortMail({
      from,
      to: everyone.map((one) => one.address),
      me:
        meIn(
          {
            email: String(row.email),
            aliases: JSON.parse(String(row.aliases)) as Alias[],
          },
          everyone.map((one) => one.address.toLowerCase()),
        ) || String(row.email).toLowerCase(),
      subject: String(row.subject),
      bulk: head.bulk,
      auto: head.auto,
      relayed: head.relayed ?? (before || row.category) === 'notifications',
      known: this.knows(accountId, from),
      replyToMe: this.wroteAny(accountId, String(row.refs).split(' ').filter(Boolean)),
    })
    if (next === before) return
    this.#run(
      'UPDATE messages SET sorted = ?, category = IIF(ruled, category, ?) WHERE id = ?',
      next,
      this.senderCategory(accountId, from) || next,
      id,
    )
  }

  categorize(accountId: number, address: string, category: Category | null) {
    if (category?.startsWith('own:') && !this.ownIn(accountId, Number(category.slice(4)))) return
    this.#run(
      `UPDATE messages SET sorted = category
       WHERE account_id = ? AND from_addr = ? AND sorted = '' AND category NOT LIKE 'own:%'`,
      accountId,
      address,
    )
    this.#run(
      `INSERT INTO senders (account_id, address, category) VALUES (?, ?, ?)
       ON CONFLICT (account_id, address) DO UPDATE SET category = excluded.category`,
      accountId,
      address,
      category,
    )
    this.#run(
      `UPDATE messages SET category = COALESCE(?, NULLIF(sorted, ''), 'other'), ruled = 0
       WHERE account_id = ? AND from_addr = ? AND mine = 0`,
      category,
      accountId,
      address,
    )
    if (!category) this.promoteKnown(accountId)
  }

  ownIn(accountId: number, id: number) {
    return !!this.#get('SELECT 1 FROM own WHERE id = ? AND account_id = ?', id, accountId)
  }

  groups(accountId: number): Group[] {
    const senders = this.#all<{ category: string; name: string | null; address: string }>(
      `SELECT s.category, s.address, c.name FROM senders s
       LEFT JOIN contacts c ON c.account_id = s.account_id AND c.address = s.address
       WHERE s.account_id = ? AND s.category LIKE 'own:%' ORDER BY s.address`,
      accountId,
    )
    return this.#all<{ id: number; name: string }>(
      'SELECT id, name FROM own WHERE account_id = ? ORDER BY id',
      accountId,
    ).map((one) => ({
      id: one.id,
      name: one.name,
      senders: senders
        .filter((who) => who.category === `own:${one.id}`)
        .map(({ name, address }) => ({ name: name ?? '', address })),
    }))
  }

  addGroup(accountId: number, name: string, addresses: string[]) {
    return this.transaction(() => {
      const done = this.#run('INSERT INTO own (account_id, name) VALUES (?, ?)', accountId, name)
      const id = Number(done.lastInsertRowid)
      for (const one of addresses) this.categorize(accountId, one.toLowerCase(), `own:${id}`)
      return id
    })
  }

  renameGroup(id: number, name: string) {
    this.#run('UPDATE own SET name = ? WHERE id = ?', name, id)
    return this.#groupOwner(id)
  }

  removeGroup(id: number) {
    const accountId = this.#groupOwner(id)
    if (accountId === undefined) return
    this.transaction(() => {
      const mine = this.groups(accountId).find((one) => one.id === id)
      for (const one of mine?.senders ?? []) this.categorize(accountId, one.address, null)
      this.#run('DELETE FROM own WHERE id = ?', id)
    })
    return accountId
  }

  #groupOwner(id: number) {
    return this.#get<{ account_id: number }>('SELECT account_id FROM own WHERE id = ?', id)
      ?.account_id
  }

  tries(id: number) {
    return this.#get<{ tries: number }>('SELECT tries FROM messages WHERE id = ?', id)?.tries ?? 0
  }

  promoteKnown(accountId: number) {
    this.#run(
      `UPDATE messages SET category = 'important'
       WHERE account_id = ? AND category <> 'important' AND ruled = 0 AND from_addr IN
         (SELECT address FROM contacts WHERE account_id = ? AND sent > 0)
         AND from_addr NOT IN
         (SELECT address FROM senders WHERE account_id = ? AND category IS NOT NULL)`,
      accountId,
      accountId,
      accountId,
    )
  }

  trustImages(accountId: number, address: string) {
    this.#run(
      `INSERT INTO senders (account_id, address, images) VALUES (?, ?, 1)
       ON CONFLICT (account_id, address) DO UPDATE SET images = 1`,
      accountId,
      address,
    )
  }

  missingBodies(folderId: number, limit: number) {
    return this.#all<{ id: number; srv_uid: number; structure: string; tries: number }>(
      `SELECT id, srv_uid, structure, tries FROM messages
       WHERE srv_folder_id = ? AND srv_uid IS NOT NULL AND loaded = 0 ORDER BY date DESC LIMIT ?`,
      folderId,
      limit,
    )
  }

  setBody(id: number, html: string, text: string) {
    this.#run('INSERT OR REPLACE INTO bodies VALUES (?, ?, ?)', id, html, text)
    this.#run('UPDATE messages SET loaded = 1, snippet = ? WHERE id = ?', preview(html, text), id)
    this.#run('UPDATE search SET body = ? WHERE rowid = ?', text.slice(0, 200_000), id)
  }

  staleSnippets(after: number, limit: number) {
    return this.#all<{ id: number; html: string; text: string; snippet: string }>(
      `SELECT m.id, m.snippet, b.html, b.text FROM messages m JOIN bodies b ON b.message_id = m.id
       WHERE m.id > ? ORDER BY m.id LIMIT ?`,
      after,
      limit,
    )
  }

  renewSnippets(rows: { id: number; html: string; text: string; snippet: string }[]) {
    this.transaction(() => {
      for (const row of rows) {
        const next = preview(row.html, row.text)
        if (next !== row.snippet)
          this.#run('UPDATE messages SET snippet = ? WHERE id = ?', next, row.id)
      }
    })
  }

  peek(threadId: string) {
    const row = this.#get<Row>(
      `SELECT m.snippet, m.from_addr, m.head, m.verdict, m.mine, m.from_name, c.sent AS known,
        c.received
       FROM messages m LEFT JOIN contacts c
         ON c.account_id = m.account_id AND c.address = m.from_addr
       WHERE m.thread_id = ? ORDER BY m.date DESC LIMIT 1`,
      threadId,
    )
    return { snippet: String(row?.['snippet'] ?? ''), logo: row ? logoOf(row) : '' }
  }

  remote(accountId: number, key: string, parent = '') {
    const found = this.#get<{ id: number; sig: string; parent: string }>(
      'SELECT id, sig, parent FROM remote WHERE account_id = ? AND key = ?',
      accountId,
      key,
    )
    if (found) return found
    const done = this.#run(
      'INSERT INTO remote (account_id, key, parent) VALUES (?, ?, ?)',
      accountId,
      key,
      parent,
    )
    return { id: Number(done.lastInsertRowid), sig: '', parent }
  }

  remoteById(id: number) {
    return this.#get<{ key: string; parent: string }>(
      'SELECT key, parent FROM remote WHERE id = ?',
      id,
    )
  }

  remoteSigned(id: number, sig: string) {
    this.#run('UPDATE remote SET sig = ? WHERE id = ?', sig, id)
  }

  remoteThreads(accountId: number) {
    return this.#all<{ id: number; key: string }>(
      `SELECT id, key FROM remote WHERE account_id = ? AND parent = ''`,
      accountId,
    )
  }

  remoteIn(accountId: number, parent: string) {
    return this.#all<{ id: number; key: string }>(
      'SELECT id, key FROM remote WHERE account_id = ? AND parent = ?',
      accountId,
      parent,
    )
  }

  dropRemote(id: number) {
    this.#run('DELETE FROM remote WHERE id = ?', id)
  }

  byUid(accountId: number, uid: number) {
    return this.#get<{
      id: number
      folder_id: number | null
      srv_folder_id: number
      seen: number
      srv_seen: number
    }>(
      `SELECT id, folder_id, srv_folder_id, seen, srv_seen FROM messages
       WHERE account_id = ? AND srv_uid = ?`,
      accountId,
      uid,
    )
  }

  serverMoved(id: number, folderId: number) {
    this.#run(
      `UPDATE messages SET folder_id = CASE WHEN folder_id IS srv_folder_id THEN ? ELSE folder_id END,
        srv_folder_id = ? WHERE id = ?`,
      folderId,
      folderId,
      id,
    )
  }

  uidOf(accountId: number, messageId: string) {
    return this.#get<{ uid: number }>(
      'SELECT srv_uid AS uid FROM messages WHERE account_id = ? AND message_id = ? AND srv_uid IS NOT NULL',
      accountId,
      messageId,
    )?.uid
  }

  version(next?: number) {
    if (next !== undefined) this.#db.exec(`PRAGMA user_version = ${Math.trunc(next)}`)
    return Number(
      (this.#db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version,
    )
  }

  missingHeads(folderId: number, limit: number) {
    return this.#all<{ id: number; srv_uid: number }>(
      `SELECT id, srv_uid FROM messages
       WHERE srv_folder_id = ? AND srv_uid IS NOT NULL AND head = '' ORDER BY date DESC LIMIT ?`,
      folderId,
      limit,
    )
  }

  setHead(id: number, head: Head | null) {
    this.#run('UPDATE messages SET head = ? WHERE id = ?', JSON.stringify(head), id)
    if (head) this.#resort(id)
  }

  evidence(id: number) {
    const row = this.#get<Record<string, string | number | null>>(
      `SELECT m.account_id, m.from_name, m.from_addr, m.reply_json, m.subject, m.refs, m.head, m.mine,
        m.loaded, m.learned, m.structure, f.role, b.html, b.text, a.email, a.name AS own,
        COALESCE(c.sent, 0) AS sent, COALESCE(c.received, 0) AS received,
        COALESCE(s.trust, 0) AS trust
       FROM messages m JOIN accounts a ON a.id = m.account_id
       LEFT JOIN folders f ON f.id = m.folder_id
       LEFT JOIN bodies b ON b.message_id = m.id
       LEFT JOIN contacts c ON c.account_id = m.account_id AND c.address = m.from_addr
       LEFT JOIN senders s ON s.account_id = m.account_id AND s.address = m.from_addr
       WHERE m.id = ?`,
      id,
    )
    if (!row) return null
    const accountId = Number(row.account_id)
    const from = { name: String(row.from_name), address: String(row.from_addr) }
    const twin = from.name.includes(' ')
      ? this.#get<{ address: string }>(
          `SELECT address FROM contacts WHERE account_id = ? AND sent > 0 AND address <> ?
           AND LOWER(name) = ? LIMIT 1`,
          accountId,
          from.address,
          from.name.toLowerCase(),
        )?.address
      : ''
    const it: Omit<Case, 'learned'> = {
      me: String(row.email).toLowerCase(),
      myName: String(row.own),
      from,
      replyTo: JSON.parse(String(row.reply_json)) as Address[],
      subject: String(row.subject),
      text: String(row.text ?? ''),
      html: String(row.html ?? ''),
      files: (JSON.parse(String(row.structure)) as Structure).files,
      head: readStoredHead(row.head),
      known: Number(row.sent) > 0,
      answersMe: this.wroteAny(accountId, String(row.refs).split(' ').filter(Boolean)),
      received: Number(row.received),
      trust: Number(row.trust),
      twin: twin ?? '',
    }
    return {
      ...it,
      accountId,
      role: row.role as Role | null,
      mine: !!row.mine,
      loaded: !!row.loaded,
      learned: Number(row.learned) as -1 | 0 | 1,
    }
  }

  recentIncoming(accountId: number, limit: number) {
    return this.#all<{ id: number }>(
      `SELECT m.id FROM messages m LEFT JOIN folders f ON f.id = m.folder_id
       WHERE m.account_id = ? AND m.mine = 0 AND m.loaded = 1 AND m.tries = 0
       AND COALESCE(f.role, '') NOT IN ('junk', 'trash')
       ORDER BY m.date DESC LIMIT ?`,
      accountId,
      limit,
    ).map((row) => row.id)
  }

  setVerdict(id: number, verdict: Verdict, score: number, why: string[]) {
    this.#run(
      'UPDATE messages SET verdict = ?, score = ?, why = ? WHERE id = ?',
      verdict,
      score,
      JSON.stringify(why),
      id,
    )
  }

  verdict(id: number) {
    return this.#get<{ verdict: Verdict | '' }>('SELECT verdict FROM messages WHERE id = ?', id)
      ?.verdict
  }

  setLearned(id: number, kind: -1 | 0 | 1) {
    this.#run('UPDATE messages SET learned = ? WHERE id = ?', kind, id)
  }

  trust(accountId: number, address: string, trust: -1 | 0 | 1) {
    this.#run(
      `INSERT INTO senders (account_id, address, trust) VALUES (?, ?, ?)
       ON CONFLICT (account_id, address) DO UPDATE SET trust = excluded.trust`,
      accountId,
      address,
      trust,
    )
  }

  count(tokens: string[], kind: -1 | 1, by: 1 | -1) {
    const spam = kind < 0 ? by : 0
    const ham = kind > 0 ? by : 0
    for (const token of ['', ...tokens])
      this.#run(
        `INSERT INTO tokens VALUES (?, MAX(0, ?), MAX(0, ?)) ON CONFLICT (token) DO UPDATE SET
          spam = MAX(0, spam + ?), ham = MAX(0, ham + ?)`,
        token,
        spam,
        ham,
        spam,
        ham,
      )
  }

  seenTokens(tokens: string[]) {
    const out = new Map<string, Count>()
    for (const token of tokens) {
      const row = this.#get<Count>('SELECT spam, ham FROM tokens WHERE token = ?', token)
      if (row) out.set(token, row)
    }
    return out
  }

  taught(): Count {
    return this.#get<Count>(`SELECT spam, ham FROM tokens WHERE token = ''`) ?? { spam: 0, ham: 0 }
  }

  place(ids: number[], role: Role) {
    const threads = new Set<string>()
    for (const id of ids) {
      const row = this.#get<{ account_id: number; thread_id: string }>(
        'SELECT account_id, thread_id FROM messages WHERE id = ?',
        id,
      )
      const to = row && this.role(row.account_id, role)
      if (!row || !to) continue
      this.#run('UPDATE messages SET folder_id = ? WHERE id = ?', to.id, id)
      threads.add(row.thread_id)
    }
    return threads.size
  }

  placeOf(id: number) {
    return (
      this.#get<{ folder_id: number | null }>('SELECT folder_id FROM messages WHERE id = ?', id)
        ?.folder_id ?? null
    )
  }

  incomingIn(threadId: string) {
    return this.#all<{ id: number }>(
      'SELECT id FROM messages WHERE thread_id = ? AND mine = 0',
      threadId,
    ).map((row) => row.id)
  }

  logo(site: string) {
    return this.#get<{ data: string; until: number }>(
      'SELECT data, until FROM logos WHERE site = ?',
      site,
    )
  }

  keepLogo(site: string, data: string, until: number) {
    this.#run('INSERT OR REPLACE INTO logos VALUES (?, ?, ?)', site, data, until)
  }

  dirty(accountId: number) {
    return this.#all<Dirty>(
      `SELECT id, folder_id, srv_folder_id, srv_uid, seen, srv_seen, starred, srv_starred,
        answered, srv_answered
       FROM messages WHERE account_id = ? AND srv_uid IS NOT NULL AND
        (folder_id IS NOT srv_folder_id OR seen <> srv_seen OR starred <> srv_starred
         OR answered <> srv_answered)`,
      accountId,
    )
  }

  pushedFlags(ids: number[], column: 'seen' | 'starred' | 'answered', value: number) {
    for (const id of ids) this.#run(`UPDATE messages SET srv_${column} = ? WHERE id = ?`, value, id)
  }

  pushedMove(id: number, folderId: number, uid: number | null) {
    if (uid !== null) {
      const taken = this.#get<{ id: number }>(
        'SELECT id FROM messages WHERE srv_folder_id = ? AND srv_uid = ?',
        folderId,
        uid,
      )
      if (taken && taken.id !== id) this.#dropMessage(taken.id)
    }
    this.#run('UPDATE messages SET srv_folder_id = ?, srv_uid = ? WHERE id = ?', folderId, uid, id)
  }

  /** Forgets a move the server didn’t take. */
  putBack(ids: number[]) {
    this.transaction(() => {
      for (const id of ids) {
        this.#refused(id, this.placeOf(id))
        this.#run('UPDATE messages SET folder_id = srv_folder_id WHERE id = ?', id)
      }
    })
  }

  /** Writes it down if an AI app wanted that move, so it can hear about it. */
  #refused(id: number, to: number | null) {
    const last = this.#get<{ n: number; action: string; account_id: number; thread_id: string }>(
      `SELECT c.n, c.action, d.account_id, d.thread_id FROM messages m
       JOIN changed d ON d.thread_id = m.thread_id JOIN changes c ON c.n = d.n
       WHERE m.id = ? ORDER BY c.n DESC LIMIT 1`,
      id,
    )
    if (!last || this.#goal(last.account_id, last.action) !== to) return
    this.#run(
      `UPDATE changed SET state = 'refused' WHERE n = ? AND thread_id = ?`,
      last.n,
      last.thread_id,
    )
  }

  /** The same for a star or a read mark. */
  refusedFlags(ids: number[], actions: string[]) {
    for (const id of ids)
      this.#run(
        `UPDATE changed SET state = 'refused' WHERE thread_id = (SELECT thread_id FROM messages WHERE id = ?)
         AND n = (SELECT MAX(d.n) FROM changed d JOIN changes c ON c.n = d.n
           WHERE d.thread_id = changed.thread_id AND c.action IN (SELECT value FROM json_each(?)))`,
        id,
        JSON.stringify(actions),
      )
  }

  /** Where mail is after something was done with it. Undefined if it stays where it is. */
  #goal(accountId: number, action: string) {
    if (action === 'delete') return null
    if (action.startsWith('folder:')) return Number(action.slice(7))
    if (!['archive', 'junk', 'trash', 'inbox'].includes(action)) return undefined
    return this.role(accountId, action as Role)?.id ?? -1
  }

  /** Keeps what an AI app did with which conversations. Only ids, nothing of what is in them. */
  keepChange(
    app: string,
    action: string,
    items: { id: string; accountId: number; did: boolean }[],
  ) {
    const id = randomUUID()
    this.transaction(() => {
      this.#run('DELETE FROM changes WHERE at < ?', Date.now() - 30 * 86_400_000)
      this.#run(
        'INSERT INTO changes (id, at, app, action) VALUES (?, ?, ?, ?)',
        id,
        Date.now(),
        app,
        action,
      )
      const { n } = this.#get<{ n: number }>('SELECT n FROM changes WHERE id = ?', id)!
      for (const one of items)
        this.#run(
          'INSERT OR IGNORE INTO changed VALUES (?, ?, ?, ?)',
          n,
          one.id,
          one.accountId,
          one.did ? 'done' : 'there',
        )
    })
    return id
  }

  /** What has become of it. Only what the server has taken counts as confirmed. */
  change(id: string) {
    const found = this.#get<{ n: number; at: number; app: string; action: string }>(
      'SELECT n, at, app, action FROM changes WHERE id = ?',
      id,
    )
    if (!found) return undefined
    const { at, app, action } = found
    const items = this.#all<{ thread_id: string; account_id: number; state: string }>(
      'SELECT thread_id, account_id, state FROM changed WHERE n = ?',
      found.n,
    ).map(({ thread_id, account_id, state }): Changed => {
      const one = (now: Changed['state']) => ({ id: thread_id, accountId: account_id, state: now })
      if (state !== 'done') return one(state as 'there' | 'refused')
      const goal = this.#goal(account_id, action)
      const rows = this.#all<{ folder_id: number | null; off: number; flags: number }>(
        `SELECT folder_id, folder_id IS NOT srv_folder_id AS off,
          seen <> srv_seen OR starred <> srv_starred AS flags FROM messages WHERE thread_id = ?`,
        thread_id,
      )
      if (rows.some((row) => (goal === undefined ? row.flags : row.off))) return one('waiting')
      if (goal === null) return one('confirmed')
      if (!rows.length) return one('unknown')
      return one(
        goal === undefined || rows.some((row) => row.folder_id === goal)
          ? 'confirmed'
          : 'elsewhere',
      )
    })
    return { at, app, action, items }
  }

  /** Its rows are gone for the moment, because the server is just moving it. It comes back with the same id. */
  onTheWay(threadId: string) {
    return this.#get<{ account_id: number }>(
      `SELECT d.account_id FROM changed d JOIN changes c ON c.n = d.n
       WHERE d.thread_id = ? AND c.at > ? AND c.action <> 'delete' AND d.state <> 'refused' AND NOT EXISTS
         (SELECT 1 FROM messages m WHERE m.thread_id = d.thread_id) LIMIT 1`,
      threadId,
      Date.now() - 10 * 60_000,
    )?.account_id
  }

  threadsOf(ids: number[]) {
    return new Set(
      this.#all<{ thread_id: string }>(
        'SELECT DISTINCT thread_id FROM messages WHERE id IN (SELECT value FROM json_each(?))',
        JSON.stringify(ids),
      ).map((row) => row.thread_id),
    )
  }

  /** What many conversations have in common, for the question before something happens to all of them. */
  gist(threadIds: string[]) {
    return this.#all<{
      name: string
      address: string
      subject: string
      n: number
      starred: number
      files: number
      mine: number
      important: number
    }>(
      `WITH t AS (
        SELECT m.thread_id, MAX(CASE WHEN m.mine THEN 0 ELSE m.date END) AS last, MAX(m.starred) AS starred,
          MAX(m.files > 0) AS files, MAX(m.mine) AS mine
        FROM messages m WHERE m.thread_id IN (SELECT value FROM json_each(?)) GROUP BY m.thread_id
      )
      SELECT COALESCE(NULLIF(m.from_name, ''), m.from_addr) AS name, m.from_addr AS address, m.subject,
        COUNT(DISTINCT t.thread_id) AS n, COUNT(DISTINCT CASE WHEN t.starred THEN t.thread_id END) AS starred,
        COUNT(DISTINCT CASE WHEN t.files THEN t.thread_id END) AS files,
        COUNT(DISTINCT CASE WHEN t.mine THEN t.thread_id END) AS mine,
        COUNT(DISTINCT CASE WHEN m.category = 'important' THEN t.thread_id END) AS important, MAX(m.date)
      FROM t JOIN messages m ON m.thread_id = t.thread_id AND (m.date = t.last OR t.last = 0)
      GROUP BY m.from_addr ORDER BY n DESC, name`,
      JSON.stringify(threadIds),
    )
  }

  /** The newest mails in the inbox with their numbers on the server. Two accounts with the same ones are one mailbox. */
  #face(accountId: number) {
    return this.#all<{ it: string }>(
      `SELECT m.message_id || ' ' || m.srv_uid AS it FROM messages m JOIN folders f ON f.id = m.srv_folder_id
       WHERE m.account_id = ? AND f.role = 'inbox' AND m.srv_uid IS NOT NULL AND m.message_id <> ''
       ORDER BY m.srv_uid DESC LIMIT 40`,
      accountId,
    ).map((row) => row.it)
  }

  sameMailbox(one: number, other: number) {
    const [a, b] = [this.#face(one), new Set(this.#face(other))]
    return a.length >= 5 && a.filter((it) => b.has(it)).length >= 0.8 * Math.max(a.length, b.size)
  }

  /** Mail that went out, but isn’t in Sent on the server yet. */
  unfiled(accountId: number) {
    return this.#all<{ id: number; raw: Uint8Array }>(
      'SELECT id, raw FROM unfiled WHERE account_id = ? ORDER BY id',
      accountId,
    )
  }

  keepSent(accountId: number, raw: Uint8Array) {
    this.#run('INSERT INTO unfiled (account_id, raw) VALUES (?, ?)', accountId, raw)
  }

  filed(id: number) {
    this.#run('DELETE FROM unfiled WHERE id = ?', id)
  }

  spotOf(id: number) {
    return this.#get<{ srv_folder_id: number; srv_uid: number | null }>(
      'SELECT srv_folder_id, srv_uid FROM messages WHERE id = ?',
      id,
    )
  }

  /** The same mail in Spam on the server, if there is one. */
  twinInJunk(id: number) {
    return (
      this.#get<{ id: number }>(
        `SELECT o.id FROM messages m
         JOIN messages o ON o.account_id = m.account_id AND o.message_id = m.message_id AND o.id <> m.id
         JOIN folders f ON f.id = o.srv_folder_id
         WHERE m.id = ? AND m.message_id <> '' AND f.role = 'junk' LIMIT 1`,
        id,
      )?.id ?? 0
    )
  }

  /** A file that got a new number because its mail moved. */
  sameFile(threadId: string, name: string, size: number) {
    return (
      this.#get<{ id: number }>(
        `SELECT a.id FROM attachments a JOIN messages m ON m.id = a.message_id
         WHERE m.thread_id = ? AND a.name = ? AND a.size = ? AND m.srv_uid IS NOT NULL LIMIT 1`,
        threadId,
        name,
        size,
      )?.id ?? 0
    )
  }

  pushedDelete(ids: number[]) {
    this.transaction(() => ids.forEach((id) => this.#dropMessage(id)))
  }

  #places(accountId: number, role: Role) {
    return this.#all<{ id: number }>(
      'SELECT id FROM folders WHERE role = ? AND (? = 0 OR account_id = ?)',
      role,
      accountId,
      accountId,
    ).map((one) => one.id)
  }

  #scope(
    accountId: number,
    view: View | Shelf,
    tasks?: Open[],
  ): { where: string; args: SQLInputValue[] } | null {
    const awake = `m.thread_id NOT IN (SELECT thread_id FROM snoozes WHERE until > ${NOW})`
    const mine = accountId ? 'm.account_id = ?' : '? = 0'
    const inside = (role: Role) => {
      const args = this.#places(accountId, role)
      return args.length
        ? { where: `m.folder_id IN (${args.map(() => '?').join(', ')})`, args }
        : null
    }
    switch (view.kind) {
      case 'category': {
        const at = inside('inbox')
        return at && { ...at, where: `${at.where} AND ${awake}` }
      }
      case 'role': {
        const at = inside(view.role)
        if (at && view.role === 'inbox') return { ...at, where: `${at.where} AND ${awake}` }
        // The copy you are writing on here is in the list already.
        if (at && view.role === 'drafts')
          return {
            ...at,
            where: `${at.where} AND m.id NOT IN
              (SELECT COALESCE(json_extract(data, '$.serverId'), 0) FROM drafts)`,
          }
        return at
      }
      case 'folder':
        return { where: 'm.folder_id = ?', args: [view.id] }
      case 'starred':
        return {
          where: `${mine} AND m.starred = 1 AND m.folder_id IS NOT NULL AND m.folder_id NOT IN
            (SELECT id FROM folders WHERE role IN ('trash', 'junk'))`,
          args: [accountId],
        }
      case 'snoozed':
        return {
          where: `${mine} AND m.thread_id IN (SELECT thread_id FROM snoozes WHERE until > ${NOW})
            AND m.folder_id IN (SELECT id FROM folders WHERE role = 'inbox')`,
          args: [accountId],
        }
      case 'lists':
        return null
      case 'done':
        return {
          where: `${mine} AND ${awake} AND m.folder_id IS NOT NULL AND m.folder_id NOT IN
              (SELECT id FROM folders WHERE role IN ('trash', 'junk', 'drafts'))
            AND m.thread_id IN (
              SELECT d.thread_id FROM todo d WHERE d.done > 0 AND d.done_at > ? AND NOT EXISTS (
                SELECT 1 FROM messages x WHERE x.thread_id = d.thread_id AND x.date > d.done
                  AND x.draft = 0 AND x.folder_id IS NOT NULL
              )
            )`,
          args: [accountId, Date.now() - DONE_FOR],
        }
      case 'waits':
      case 'needs': {
        const waits = view.kind === 'waits'
        const ids = (tasks ?? this.open(accountId)).flatMap((one) =>
          (one.kind === 'wait') === waits ? [one.id] : [],
        )
        return ids.length
          ? { where: 'm.id IN (SELECT value FROM json_each(?))', args: [JSON.stringify(ids)] }
          : null
      }
      case 'label':
        return {
          where: `${mine} AND m.label = ? AND m.folder_id IS NOT NULL AND m.folder_id NOT IN
            (SELECT id FROM folders WHERE role IN ('trash', 'junk'))`,
          args: [accountId, view.id],
        }
      case 'search':
        return this.#searchScope(accountId, view.query)
      case 'custom': {
        const at = view.want.where === 'inbox' ? inside('inbox') : { where: '1', args: [] }
        const fits = at && this.#customScope(view.want)
        if (!at || !fits) return null
        return {
          where: `${mine} AND ${at.where} AND ${awake} AND ${fits.where}`,
          args: [accountId, ...at.args, ...fits.args],
        }
      }
    }
  }

  /** What a mailbox wants that somebody has made, see fitsWanted in custom.ts. */
  #customScope(want: Wanted) {
    if (!wantsSomething(want)) return null
    type Part = { where: string; args: SQLInputValue[] }
    const some = (words: string[], one: (word: string) => Part): Part => {
      const all = words.map(one)
      return {
        where: `(${all.map((part) => part.where).join(' OR ')})`,
        args: all.flatMap((part) => part.args),
      }
    }
    const who = (word: string): Part =>
      word.startsWith('@')
        ? { where: 'SUBSTR(LOWER(m.from_addr), -LENGTH(?)) = ?', args: [word, word] }
        : word.includes('@')
          ? { where: 'LOWER(m.from_addr) = ?', args: [word] }
          : { where: `INSTR(LOWER(m.from_name || ' ' || m.from_addr), ?) > 0`, args: [word] }
    const subject = (word: string): Part => ({
      where: 'INSTR(LOWER(m.subject), ?) > 0',
      args: [word],
    })
    const parts: Part[] = []
    const from = wordsOf(want.from)
    if (from.length) parts.push(some(from, who))
    const to = wordsOf(want.to)
    if (to.length)
      parts.push(
        some(to, (word) => ({
          where: '(INSTR(LOWER(m.to_json), ?) > 0 OR INSTR(LOWER(m.cc_json), ?) > 0)',
          args: [word, word],
        })),
      )
    const words = wordsOf(want.words).filter((word) => /[\p{L}\p{N}]/u.test(word))
    if (words.length)
      parts.push({
        where: 'm.id IN (SELECT rowid FROM search WHERE search MATCH ?)',
        args: [
          `{subject body} : (${words.map((word) => `"${word.replace(/"/g, '""')}"*`).join(' OR ')})`,
        ],
      })
    if (want.kinds.length)
      parts.push({
        where: `m.category IN (${want.kinds.map(() => '?').join(', ')})`,
        args: [...want.kinds],
      })
    if (want.label)
      parts.push({
        where: 'm.thread_id IN (SELECT thread_id FROM messages WHERE label = ?)',
        args: [want.label],
      })
    if (want.unread) parts.push({ where: 'm.seen = 0', args: [] })
    if (want.starred) parts.push({ where: 'm.starred = 1', args: [] })
    if (want.files) parts.push({ where: 'm.files > 0', args: [] })
    if (!parts.length) return null
    const where = [
      // Only what one gets, and nothing that was thrown away.
      `m.mine = 0 AND m.folder_id IS NOT NULL AND m.folder_id NOT IN
        (SELECT id FROM folders WHERE role IN ('trash', 'junk', 'drafts', 'sent'))`,
      `(${parts.map((part) => part.where).join(want.all ? ' AND ' : ' OR ')})`,
    ]
    const args = parts.flatMap((part) => part.args)
    const never = wordsOf(want.never)
    if (never.length) {
      const no = some(never, who)
      const named = some(never, subject)
      where.push(`NOT ${no.where}`, `NOT ${named.where}`)
      args.push(...no.args, ...named.args)
    }
    if (want.days) {
      where.push('m.date >= ?')
      args.push(Date.now() - want.days * 86_400_000)
    }
    return { where: where.join(' AND '), args }
  }

  unreadIn(accountId: number, view: View, only = '') {
    const scope = this.#scope(accountId, view)
    if (!scope) return 0
    return (
      this.#get<{ n: number }>(
        `SELECT COUNT(DISTINCT m.thread_id) AS n FROM messages m WHERE ${scope.where} AND m.seen = 0
         ${only ? 'AND m.thread_id IN (SELECT value FROM json_each(?))' : ''}`,
        ...scope.args,
        ...(only ? [this.#around(accountId, only)] : []),
      )?.n ?? 0
    )
  }

  #searchScope(accountId: number, query: string) {
    const where = [
      accountId ? 'm.account_id = ?' : '? = 0',
      `m.folder_id IS NOT NULL AND m.folder_id NOT IN (SELECT id FROM folders WHERE role IN ('trash', 'junk'))`,
    ]
    const args: SQLInputValue[] = [accountId]
    const quote = (word: string) => `"${word.replace(/"/g, '""')}"*`
    const it = readQuery(query)
    const terms = [
      ...it.from.map((one) => `sender : ${quote(one)}`),
      ...it.to.map((one) => `recipients : ${quote(one)}`),
      ...it.subject.map((one) => `subject : ${quote(one)}`),
      ...it.words.map(quote),
    ]
    if (it.files) where.push('m.files > 0')
    if (it.unread) where.push('m.seen = 0')
    if (it.starred) where.push('m.starred = 1')
    if (it.after) {
      where.push('m.date >= ?')
      args.push(it.after)
    }
    if (it.before) {
      where.push('m.date < ?')
      args.push(it.before)
    }
    const weight = 'COALESCE((SELECT SUM(a.size) FROM attachments a WHERE a.message_id = m.id), 0)'
    if (it.larger) {
      where.push(`${weight} >= ?`)
      args.push(it.larger)
    }
    if (it.smaller) {
      where.push(`${weight} < ?`)
      args.push(it.smaller)
    }
    for (const name of it.names) {
      where.push(
        `EXISTS (SELECT 1 FROM attachments a WHERE a.message_id = m.id AND NOT a.inline
          AND a.name LIKE ? ESCAPE '\\')`,
      )
      args.push(`%${name.replace(/[\\%_]/g, '\\$&')}%`)
    }
    if (terms.length) {
      where.push('m.id IN (SELECT rowid FROM search WHERE search MATCH ?)')
      args.push(terms.join(' AND '))
    } else if (where.length === 2) return null
    return { where: where.join(' AND '), args }
  }

  #near = { changes: -1, lists: new Map<string, string>() }

  /** The conversations that went to one address of an account or came from there, as a list. */
  #around(accountId: number, address: string) {
    // The numbers, the lists and the accounts all ask for this right after each other.
    const changes = this.#get<{ n: number }>('SELECT total_changes() AS n')?.n ?? 0
    if (this.#near.changes !== changes) this.#near = { changes, lists: new Map() }
    const key = `${accountId} ${address}`
    const found = this.#near.lists.get(key) ?? this.#findAround(accountId, address)
    this.#near.lists.set(key, found)
    return found
  }

  #findAround(accountId: number, address: string) {
    const aliases = this.account(accountId)?.aliases ?? []
    const all = !!aliases.find((one) => one.address === address)?.all
    const domain = address.slice(address.indexOf('@'))
    const mark = all ? `${domain}"` : `"address":"${address}"`
    const rows = this.#all<{ id: string; from: string; to_json: string; cc_json: string }>(
      `SELECT thread_id AS id, from_addr AS "from", to_json, cc_json FROM messages
       WHERE account_id = ? AND (from_addr = ? OR INSTR(LOWER(to_json), ?)
         OR INSTR(LOWER(cc_json), ?))`,
      accountId,
      address,
      mark,
      mark,
    )
    // With the rest of a domain in there, an address that has its own place doesn’t count.
    const here = (one: string) =>
      one === address ||
      (all && one.endsWith(domain) && !aliases.some((other) => other.address === one))
    const those = rows.filter(
      (row) =>
        !all ||
        row.from === address ||
        [row.to_json, row.cc_json].some((list) =>
          (JSON.parse(list) as Address[]).some((one) => here(one.address.toLowerCase())),
        ),
    )
    return JSON.stringify([...new Set(those.map((row) => row.id))])
  }

  /** All of it at once, because looking for what is open takes the longest. */
  shelves(accountId: number, only = ''): Shelves {
    const open = this.open(accountId)
    const rows = (view: View | Shelf) =>
      this.threads(accountId, view, SHELF, 'newest', open, only).rows
    return {
      needs: rows({ kind: 'needs' }),
      waits: rows({ kind: 'waits' }).sort((a, b) => (a.task?.until ?? 0) - (b.task?.until ?? 0)),
      snoozed: rows({ kind: 'snoozed' }).sort((a, b) => a.snoozed - b.snoozed),
      done: rows({ kind: 'done' }),
    }
  }

  threads(
    accountId: number,
    view: View | Shelf,
    limit: number,
    sort: Sort = 'newest',
    open?: Open[],
    only = '',
    part?: Part,
  ): ThreadPage {
    const checked = new Map<string, boolean>()
    const seen = (site: string) => {
      if (!site) return ''
      if (!checked.has(site)) {
        const kept = this.logo(site)
        checked.set(site, !kept || kept.until < Date.now() || !!kept.data)
      }
      return checked.get(site) ? site : ''
    }
    const scope = this.#scope(accountId, view, open)
    if (!scope) return { rows: [], total: 0, more: false }
    if (only) {
      scope.where += ' AND m.thread_id IN (SELECT value FROM json_each(?))'
      scope.args = [...scope.args, this.#around(accountId, only)]
    }
    const category = view.kind === 'category' ? view.category : ''
    // Going through a list part by part needs an order in which no two conversations stand in the same place.
    const order = part ? 'sort DESC, t.thread_id' : (ORDERS[sort] ?? ORDERS.newest)
    const after = part?.after
    const rows = this.#all<Record<string, string | number | null>>(
      `WITH t AS (
        SELECT m.thread_id, MAX(m.date) AS date, m.id, m.category,
          SUM(m.seen) = COUNT(*) AS seen, SUM(m.starred) AS starred, SUM(m.files) AS files
        FROM messages m WHERE ${scope.where} GROUP BY m.thread_id
      ), ${part ? 'whole' : 'p'} AS (
        SELECT t.*, COALESCE(z.until, 0) AS until,
          CASE WHEN z.until <= ${NOW} THEN MAX(z.until, t.date) ELSE t.date END AS sort,
          COUNT(*) OVER () AS total
        FROM t LEFT JOIN snoozes z ON z.thread_id = t.thread_id
        WHERE (? = '' OR category = ?) ${part?.unread ? 'AND t.seen = 0' : ''}
        ${part ? '' : `ORDER BY ${order} LIMIT ?`}
      )${
        part
          ? `, p AS (
        SELECT t.* FROM whole t WHERE ? = 0 OR t.sort < ? OR (t.sort = ? AND t.thread_id > ?)
        ORDER BY ${order} LIMIT ?
      )`
          : ''
      }
      SELECT p.thread_id, m.account_id, p.seen, p.starred, p.files, p.category, p.until, p.sort, p.total,
        COALESCE((SELECT f.id FROM messages x JOIN folders f ON f.id = x.folder_id
         WHERE x.thread_id = p.thread_id AND f.role IS NULL LIMIT 1), 0) AS folder,
        m.from_name, m.from_addr, m.to_json, m.subject, m.snippet, m.mine, m.head, m.verdict,
        m.unsubscribe <> '' AS list,
        (SELECT f.role FROM folders f WHERE f.id = m.folder_id) AS role,
        CASE WHEN p.files > 0 THEN (SELECT json_group_array(name) FROM (
          SELECT a.name FROM messages x JOIN attachments a ON a.message_id = x.id AND a.inline = 0
          WHERE x.thread_id = p.thread_id AND x.files > 0 ORDER BY x.date DESC, a.id LIMIT 20))
          ELSE '[]' END AS names,
        c.sent AS known, c.received,
        COALESCE((SELECT x.label FROM messages x WHERE x.thread_id = p.thread_id AND x.label > 0
         ORDER BY x.date DESC LIMIT 1), 0) AS label,
        (SELECT COUNT(DISTINCT CASE WHEN x.message_id = '' THEN x.id ELSE x.message_id END)
         FROM messages x LEFT JOIN folders f ON f.id = x.folder_id
         WHERE x.thread_id = p.thread_id AND x.folder_id IS NOT NULL
           AND COALESCE(f.role, '') NOT IN ('trash', 'junk', 'drafts')) AS count
      FROM p JOIN messages m ON m.id = p.id
        LEFT JOIN contacts c ON c.account_id = m.account_id AND c.address = m.from_addr
      ORDER BY ${order.replace(/\bt\./g, 'p.')}`,
      ...scope.args,
      category,
      category,
      ...(part ? [+!!after, after?.at ?? 0, after?.at ?? 0, after?.id ?? ''] : []),
      limit,
    )
    const total =
      rows.length || !after
        ? Number(rows[0]?.total ?? 0)
        : this.threads(accountId, view, 1, sort, open, only, { ...part, after: undefined }).total
    const now = Date.now()
    const labels = new Set(this.labels().flatMap((one) => (one.on ? [one.id] : [])))
    const tasks = new Map(
      view.kind === 'needs' || view.kind === 'waits'
        ? (open ?? this.open(accountId)).map((one) => [one.threadId, one])
        : [],
    )
    const page = {
      total,
      more: total > rows.length,
      rows: rows.map((row): ThreadRow => {
        const task = tasks.get(String(row.thread_id))
        const to = row.mine ? (JSON.parse(String(row.to_json)) as Address[]) : []
        const names = to.map((one) => one.name || one.address).join(', ')
        return {
          id: String(row.thread_id),
          accountId: Number(row.account_id),
          sender: row.mine ? `To ${names || 'nobody'}` : String(row.from_name || row.from_addr),
          address: String(row.from_addr),
          subject: String(row.subject) || 'No subject',
          snippet: String(row.snippet),
          date: Number(row.sort),
          unread: !row.seen,
          starred: !!row.starred,
          attachments: Number(row.files) > 0,
          files: JSON.parse(String(row.names)) as string[],
          to: to[0]?.address ?? '',
          role: (row.role ?? null) as Role | null,
          count: Number(row.count),
          category: row.category as Category,
          folder: Number(row.folder),
          snoozed: Number(row.until) > now ? Number(row.until) : 0,
          logo: seen(logoOf(row)),
          verdict: (row.verdict || 'ok') as Verdict,
          mine: !!row.mine,
          list: !!row.list && !row.mine,
          label: labels.has(Number(row.label)) ? Number(row.label) : 0,
          task: task ? this.#told(task) : null,
        }
      }),
    }
    if (view.kind === 'needs')
      page.rows.sort(
        (a, b) =>
          Number(b.task?.high) - Number(a.task?.high) ||
          (b.task?.until || b.date) - (a.task?.until || a.date),
      )
    return page
  }

  counts(accountId: number, only = ''): Counts {
    if (!accountId) {
      const all = this.accounts().map((one) => this.counts(one.id))
      const add = (pick: (one: Counts) => number | undefined) =>
        all.reduce((sum, one) => sum + (pick(one) ?? 0), 0)
      const keys = new Set(all.flatMap((one) => Object.keys(one.unread)))
      return {
        important: add((one) => one.important),
        news: add((one) => one.news),
        notifications: add((one) => one.notifications),
        other: add((one) => one.other),
        inbox: add((one) => one.inbox),
        spam: add((one) => one.spam),
        unread: Object.fromEntries([...keys].map((key) => [key, add((one) => one.unread[key])])),
      }
    }
    const out: Counts = {
      important: 0,
      news: 0,
      notifications: 0,
      other: 0,
      inbox: 0,
      spam: 0,
      unread: {},
    }
    const ids = only ? this.#around(accountId, only) : ''
    const here = only ? 'AND thread_id IN (SELECT value FROM json_each(?))' : ''
    const those = only ? [ids] : []
    const number = (text: string, ...args: SQLInputValue[]) =>
      this.#get<{ n: number }>(`${text} ${here}`, ...args, ...those)?.n ?? 0
    const [junk = 0] = this.#places(accountId, 'junk')
    out.spam = number(
      'SELECT COUNT(DISTINCT thread_id) AS n FROM messages WHERE folder_id = ? AND seen = 0',
      junk,
    )
    out.unread['junk'] = out.spam
    out.unread['starred'] = number(
      `SELECT COUNT(DISTINCT thread_id) AS n FROM messages WHERE account_id = ? AND starred = 1
         AND folder_id NOT IN (SELECT id FROM folders WHERE role IN ('trash', 'junk'))`,
      accountId,
    )
    out.unread['snoozed'] = number(
      'SELECT COUNT(*) AS n FROM snoozes WHERE account_id = ? AND until > ?',
      accountId,
      Date.now(),
    )
    for (const row of this.#all<{ path: string; n: number }>(
      `SELECT f.path, COUNT(DISTINCT m.thread_id) AS n FROM folders f
       JOIN messages m ON m.folder_id = f.id AND m.seen = 0
       WHERE f.account_id = ? AND f.role IS NULL ${here} GROUP BY f.id`,
      accountId,
      ...those,
    ))
      out.unread[folderKey(accountId, row.path)] = row.n
    const mine = only ? new Set(JSON.parse(ids) as string[]) : null
    out.unread['needs'] = this.open(accountId).filter(
      (one) => one.kind !== 'wait' && (!mine || mine.has(one.threadId)),
    ).length
    const inbox = this.role(accountId, 'inbox')
    if (!inbox) return out
    for (const row of this.#all<{ category: Category; n: number; fresh: number }>(
      `SELECT category, COUNT(*) AS n, SUM(fresh) AS fresh FROM (
        SELECT category, MAX(date), SUM(seen) < COUNT(*) AS fresh FROM messages WHERE folder_id = ?
          AND thread_id NOT IN (SELECT thread_id FROM snoozes WHERE until > ?) ${here}
        GROUP BY thread_id
      ) GROUP BY category`,
      inbox.id,
      Date.now(),
      ...those,
    )) {
      out[row.category] = row.n
      out.inbox += row.n
      out.unread[row.category] = row.fresh
      out.unread['inbox'] = (out.unread['inbox'] ?? 0) + row.fresh
    }
    return out
  }

  unread(accountId: number, category = '', only = '') {
    const inbox = this.role(accountId, 'inbox')
    if (!inbox) return 0
    return (
      this.#get<{ n: number }>(
        `SELECT COUNT(DISTINCT thread_id) AS n FROM messages
         WHERE folder_id = ? AND seen = 0 AND (? = '' OR category = ?)
           AND thread_id NOT IN (SELECT thread_id FROM snoozes WHERE until > ?)
           ${only ? 'AND thread_id IN (SELECT value FROM json_each(?))' : ''}`,
        inbox.id,
        category,
        category,
        Date.now(),
        ...(only ? [this.#around(accountId, only)] : []),
      )?.n ?? 0
    )
  }

  unloaded(threadId: string) {
    return this.#all<{
      id: number
      srv_uid: number
      srv_folder_id: number
      structure: string
      tries: number
    }>(
      `SELECT id, srv_uid, srv_folder_id, structure, tries FROM messages
       WHERE thread_id = ? AND loaded = 0 AND srv_uid IS NOT NULL`,
      threadId,
    )
  }

  thread(from: number, threadId: string): Thread | null {
    const accountId = from || (this.threadAccount(threadId) ?? 0)
    const rows = this.#all<Record<string, string | number | null>>(
      `SELECT m.*, f.role, b.html, b.text, COALESCE(s.images, 0) AS images, c.sent AS known,
        c.received, COALESCE(s.left_at, 0) AS left_at
       FROM messages m JOIN folders f ON f.id = m.folder_id
       LEFT JOIN bodies b ON b.message_id = m.id
       LEFT JOIN senders s ON s.account_id = m.account_id AND s.address = m.from_addr
       LEFT JOIN contacts c ON c.account_id = m.account_id AND c.address = m.from_addr
       WHERE m.account_id = ? AND m.thread_id = ? ORDER BY m.date, m.id`,
      accountId,
      threadId,
    )
    const gone = (role: unknown) => role === 'trash' || role === 'junk'
    const live = rows.some((row) => !gone(row.role)) ? rows.filter((row) => !gone(row.role)) : rows
    const picked = new Map<string, (typeof rows)[number]>()
    // Some devices give every mail the same ID, so the subject and the time have to fit too.
    const bare = (row: (typeof rows)[number]) =>
      normalizeSubject(String(row.subject).replace(/\[[^\]]*\]/g, '')).toLowerCase()
    const same = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
      bare(a) === bare(b) && Math.abs(Number(a.date) - Number(b.date)) < 600_000
    for (const row of live) {
      const id = String(row.message_id)
      let key = id || `#${row.id}`
      const before = picked.get(key)
      if (before && !same(before, row)) key = `${id}#${row.id}`
      if (!picked.has(key) || row.role === 'inbox') picked.set(key, row)
    }
    const list = [...picked.values()]
    const last = list.at(-1)
    if (!last) return null
    const inbox = list.filter((row) => row.role === 'inbox')
    const files = this.#all<Record<string, string | number>>(
      `SELECT a.* FROM attachments a JOIN messages m ON m.id = a.message_id WHERE m.thread_id = ?`,
      threadId,
    )
    const until = this.#get<{ until: number }>(
      'SELECT until FROM snoozes WHERE thread_id = ? AND until > ?',
      threadId,
      Date.now(),
    )
    return {
      id: threadId,
      accountId,
      subject: String(last.subject) || 'No subject',
      starred: list.some((row) => !!row.starred),
      role: (inbox.length ? 'inbox' : (last.role as Role | null)) ?? null,
      folder: Number(live.findLast((row) => !row.role)?.folder_id ?? 0),
      snoozed: until?.until ?? 0,
      category: (inbox.at(-1) ?? last).category as Category,
      label: this.#labelOf(list),
      muted: this.isMuted(threadId),
      ...this.#taskIn(accountId, threadId, list),
      messages: list.map((row): Message => ({
        id: Number(row.id),
        messageId: String(row.message_id),
        references: String(row.refs),
        subject: String(row.subject),
        from: { name: String(row.from_name), address: String(row.from_addr) },
        to: JSON.parse(String(row.to_json)) as Address[],
        cc: JSON.parse(String(row.cc_json)) as Address[],
        replyTo: JSON.parse(String(row.reply_json)) as Address[],
        date: Number(row.date),
        mine: !!row.mine,
        known: !!row.mine || this.knows(accountId, String(row.from_addr)),
        unread: !row.seen,
        starred: !!row.starred,
        loaded: !!row.loaded,
        html: String(row.html ?? ''),
        text: String(row.text ?? ''),
        snippet: String(row.snippet),
        unsubscribe: String(row.unsubscribe),
        left: Number(row.left_at),
        images: !!row.images && row.verdict !== 'danger' && !forged(readStoredHead(row.head)),
        draft: !!row.draft,
        logo: logoOf(row),
        verdict: (row.verdict || 'ok') as Verdict,
        why: JSON.parse(String(row.why)) as string[],
        sensitive: readStoredHead(row.head)?.sensitive ?? '',
        attachments: files
          .filter((file) => file.message_id === row.id)
          .map((file): Attachment => ({
            id: Number(file.id),
            name: honest(String(file.name)),
            type: String(file.type),
            size: Number(file.size),
            cid: String(file.cid),
            inline: !!file.inline,
          })),
      })),
    }
  }

  attachment(id: number) {
    return this.#get<{
      id: number
      message_id: number
      part: string
      size: number
      header: string
      date: number
      name: string
      type: string
      account_id: number
      srv_folder_id: number
      srv_uid: number | null
    }>(
      `SELECT a.id, a.message_id, a.part, a.name, a.type, a.size, m.message_id AS header, m.date,
         m.account_id, m.srv_folder_id, m.srv_uid
       FROM attachments a JOIN messages m ON m.id = a.message_id WHERE a.id = ?`,
      id,
    )
  }

  templates() {
    return this.#all<Template>(
      'SELECT id, name, subject, html FROM templates ORDER BY name COLLATE NOCASE, id',
    ).map((row) => ({ ...row }))
  }

  saveTemplate({ id = 0, name, subject, html }: Omit<Template, 'id'> & { id?: number }) {
    const twin = this.#get<{ id: number }>(
      'SELECT id FROM templates WHERE name = ? COLLATE NOCASE AND id <> ?',
      name,
      id,
    )
    const over = id || twin?.id
    if (id && twin) throw new Error('Another template has that name.')
    if (over) {
      this.#run(
        'UPDATE templates SET name = ?, subject = ?, html = ? WHERE id = ?',
        name,
        subject,
        html,
        over,
      )
      return over
    }
    const done = this.#run(
      'INSERT INTO templates (name, subject, html) VALUES (?, ?, ?)',
      name,
      subject,
      html,
    )
    return Number(done.lastInsertRowid)
  }

  removeTemplate(id: number) {
    this.#run('DELETE FROM templates WHERE id = ?', id)
  }

  /** A new mail that may get the answer you left, or null when it shouldn’t. */
  awayMail(id: number) {
    const row = this.#get<Record<string, string | number | null>>(
      `SELECT m.account_id, m.from_name, m.from_addr, m.to_json, m.cc_json, m.head, m.mine, m.date,
        m.message_id, m.refs, m.subject, m.verdict, m.unsubscribe
       FROM messages m WHERE m.id = ?`,
      id,
    )
    const account = row && this.account(Number(row.account_id))
    const head = readStoredHead(row?.head)
    if (!row || !account || row.mine || !isAway(account.away)) return null
    // Lists and other machines never get an answer, or two of them could go on forever.
    if (!head || head.bulk || head.auto || head.relayed || row.unsubscribe) return null
    const from = String(row.from_addr)
    if (!from || isSilent(from) || ownAddresses(account).includes(from)) return null
    if ((row.verdict && row.verdict !== 'ok') || Number(row.date) < account.away.from) return null
    const to = [row.to_json, row.cc_json]
      .flatMap((one) => JSON.parse(String(one)) as Address[])
      .map((one) => one.address.toLowerCase())
    const me = meIn(account, to)
    if (!me) return null
    const told = this.#get(
      'SELECT 1 FROM away_told WHERE account_id = ? AND address = ?',
      account.id,
      from,
    )
    if (told) return null
    return {
      account,
      me: senderOf(account, aliasFor(account.aliases, [me])?.address)?.address ?? account.email,
      from: { name: String(row.from_name), address: from },
      subject: String(row.subject),
      messageId: String(row.message_id),
      references: String(row.refs),
    }
  }

  toldAway(accountId: number, address: string, told: boolean) {
    this.#run(
      told
        ? 'INSERT OR IGNORE INTO away_told (account_id, address) VALUES (?, ?)'
        : 'DELETE FROM away_told WHERE account_id = ? AND address = ?',
      accountId,
      address,
    )
  }

  /** Mail that waits to leave a folder on the server. */
  leaving(folderId: number) {
    return this.#all<{ srv_uid: number }>(
      `SELECT srv_uid FROM messages
       WHERE srv_folder_id = ? AND srv_uid IS NOT NULL AND folder_id IS NOT NULL AND folder_id <> ?`,
      folderId,
      folderId,
    ).map((one) => one.srv_uid)
  }

  /** Takes everything out of a folder for good. */
  emptyFolder(folderId: number) {
    const ids = this.#all<{ id: number }>('SELECT id FROM messages WHERE folder_id = ?', folderId)
    this.#run('UPDATE messages SET folder_id = NULL WHERE folder_id = ?', folderId)
    return ids.length
  }

  rules(): Rule[] {
    return this.#all<{ id: number; account_id: number | null; data: string }>(
      'SELECT id, account_id, data FROM rules ORDER BY id',
    ).map((row) => ({
      ...blankRule(JSON.parse(row.data) as Partial<Rule>),
      id: row.id,
      accountId: row.account_id ?? 0,
    }))
  }

  saveRule(rule: Rule) {
    const data = JSON.stringify(rule)
    if (rule.id) {
      this.#run(
        'UPDATE rules SET account_id = ?, data = ? WHERE id = ?',
        rule.accountId || null,
        data,
        rule.id,
      )
      return rule.id
    }
    const done = this.#run(
      'INSERT INTO rules (account_id, data) VALUES (?, ?)',
      rule.accountId || null,
      data,
    )
    return Number(done.lastInsertRowid)
  }

  removeRule(id: number) {
    this.#run('DELETE FROM rules WHERE id = ?', id)
  }

  /** What a rule looks at. */
  facts(id: number): (RuleMail & { mine: boolean }) | null {
    const row = this.#get<Record<string, string | number>>(
      `SELECT account_id, from_name, from_addr, to_json, cc_json, subject, files, mine
       FROM messages WHERE id = ?`,
      id,
    )
    return row
      ? {
          accountId: Number(row.account_id),
          from: { name: String(row.from_name), address: String(row.from_addr) },
          to: [
            ...(JSON.parse(String(row.to_json)) as Address[]),
            ...(JSON.parse(String(row.cc_json)) as Address[]),
          ],
          subject: String(row.subject),
          files: Number(row.files) > 0,
          mine: !!row.mine,
        }
      : null
  }

  inInbox(accountId: number) {
    return this.#all<{ id: number }>(
      `SELECT m.id FROM messages m JOIN folders f ON f.id = m.folder_id
       WHERE f.role = 'inbox' AND m.mine = 0 AND (? = 0 OR m.account_id = ?)`,
      accountId,
      accountId,
    ).map((one) => one.id)
  }

  /** Does what the rules say. When two of them disagree, the first one wins. */
  obey(id: number, rules: Rule[]): { before: Kept; after: Kept } | null {
    const before = this.#get<Kept>(
      `SELECT id, account_id, folder_id, seen, starred, category, ruled, label, labeled
       FROM messages WHERE id = ?`,
      id,
    )
    if (!before) return null
    const place = rules
      .filter((one) => one.move)
      .map(({ move }) =>
        move.startsWith('folder:')
          ? this.folder(Number(move.slice(7)))
          : this.role(before.account_id, move as Role),
      )
      .find((one) => one?.account_id === before.account_id)
    const category = rules.find(
      ({ category: to }) =>
        to && (!to.startsWith('own:') || this.ownIn(before.account_id, Number(to.slice(4)))),
    )?.category
    const known = new Set(this.labels().map((one) => one.id))
    const label = rules.find((one) => known.has(one.label))?.label
    const after: Kept = {
      ...before,
      folder_id: place?.id ?? before.folder_id,
      category: category || before.category,
      ruled: category ? 1 : before.ruled,
      label: label ?? before.label,
      labeled: label ? BY_HAND : before.labeled,
      seen: rules.some((one) => one.read) ? 1 : before.seen,
      starred: rules.some((one) => one.star) ? 1 : before.starred,
    }
    this.setAs(after)
    return { before, after }
  }

  setAs(it: Kept) {
    this.#run(
      `UPDATE messages SET folder_id = ?, seen = ?, starred = ?, category = ?, ruled = ?, label = ?,
       labeled = ? WHERE id = ?`,
      it.folder_id,
      it.seen,
      it.starred,
      it.category,
      it.ruled,
      it.label,
      it.labeled,
      it.id,
    )
  }

  block(accountId: number, address: string, on: boolean) {
    this.#run(
      `INSERT INTO senders (account_id, address, blocked) VALUES (?, ?, ?)
       ON CONFLICT (account_id, address) DO UPDATE SET blocked = excluded.blocked`,
      accountId,
      address,
      +on,
    )
  }

  isBlocked(accountId: number, address: string) {
    return !!this.#get<{ blocked: number }>(
      'SELECT blocked FROM senders WHERE account_id = ? AND address = ?',
      accountId,
      address,
    )?.blocked
  }

  blocked(accountId: number): Address[] {
    return this.#all<{ address: string; name: string | null }>(
      `SELECT s.address, c.name FROM senders s
       LEFT JOIN contacts c ON c.account_id = s.account_id AND c.address = s.address
       WHERE s.account_id = ? AND s.blocked = 1 ORDER BY s.address`,
      accountId,
    ).map((one) => ({ name: one.name ?? '', address: one.address }))
  }

  /** Everything from a sender that’s in the inbox. */
  inboxFrom(accountId: number, address: string) {
    return this.#all<{ id: number; folder: number; seen: number; starred: number }>(
      `SELECT m.id, m.folder_id AS folder, m.seen, m.starred
       FROM messages m JOIN folders f ON f.id = m.folder_id
       WHERE m.account_id = ? AND m.from_addr = ? AND m.mine = 0 AND f.role = 'inbox'`,
      accountId,
      address,
    )
  }

  mute(threadId: string, on: boolean) {
    if (!on) return void this.#run('DELETE FROM muted WHERE thread_id = ?', threadId)
    const accountId = this.threadAccount(threadId)
    if (accountId !== undefined)
      this.#run('INSERT OR IGNORE INTO muted VALUES (?, ?)', threadId, accountId)
  }

  isMuted(threadId: string) {
    return !!this.#get('SELECT 1 FROM muted WHERE thread_id = ?', threadId)
  }

  /** What the user said to an invitation. A newer version of it needs a new answer. */
  answerTo(accountId: number, { uid, only, version }: Invite) {
    const found = this.#get<{ version: number; answer: Answer }>(
      'SELECT version, answer FROM invites WHERE account_id = ? AND uid = ? AND only = ?',
      accountId,
      uid,
      only,
    )
    return found && found.version >= version ? found.answer : ''
  }

  setAnswer(accountId: number, { uid, only, version }: Invite, answer: Answer) {
    this.#run(
      `INSERT INTO invites VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (account_id, uid, only) DO UPDATE SET version = excluded.version, answer = excluded.answer`,
      accountId,
      uid,
      only,
      version,
      answer,
    )
  }

  calendarFile(messageId: number) {
    return this.#get<{ id: number; account_id: number; thread_id: string }>(
      `SELECT a.id, m.account_id, m.thread_id FROM attachments a JOIN messages m ON m.id = a.message_id
       WHERE a.message_id = ? AND a.size < 1000000
         AND (a.type IN ('text/calendar', 'application/ics') OR a.name LIKE '%.ics')
       ORDER BY a.type <> 'text/calendar', a.id`,
      messageId,
    )
  }

  inlineFiles(messageId: number) {
    return this.#all<{ id: number; cid: string; type: string; size: number }>(
      `SELECT id, cid, type, size FROM attachments WHERE message_id = ? AND cid <> '' AND type LIKE 'image/%'`,
      messageId,
    )
  }

  act(threadIds: string[], action: Action): { undo: Undo; accounts: Set<number> } {
    const undo: Undo = []
    const accounts = new Set<number>()
    this.transaction(() => {
      for (const threadId of threadIds) {
        const rows = this.#all<{
          id: number
          account_id: number
          folder_id: number | null
          seen: number
          starred: number
          mine: number
          message_id: string
          role: Role | null
        }>(
          `SELECT m.id, m.account_id, m.folder_id, m.seen, m.starred, m.mine, m.message_id, f.role
           FROM messages m LEFT JOIN folders f ON f.id = m.folder_id
           WHERE m.thread_id = ? AND m.folder_id IS NOT NULL ORDER BY m.date DESC, m.id DESC`,
          threadId,
        )
        const accountId = rows[0]?.account_id
        if (accountId === undefined) continue
        accounts.add(accountId)
        const remember = (row: (typeof rows)[number]) =>
          undo.push({
            id: row.id,
            folder: row.folder_id,
            seen: row.seen,
            starred: row.starred,
            mail: row.message_id,
            account: row.account_id,
          })
        const move = (list: typeof rows, where: Role | number) => {
          const to = typeof where === 'number' ? this.folder(where) : this.role(accountId, where)
          if (!to || to.account_id !== accountId)
            throw new Error(
              typeof where === 'number'
                ? 'This folder is gone.'
                : `This account has no ${where} folder`,
            )
          for (const row of list) {
            if (row.folder_id === to.id) continue
            remember(row)
            this.#run('UPDATE messages SET folder_id = ? WHERE id = ?', to.id, row.id)
          }
        }
        if (action.startsWith('folder:')) {
          const live = rows.filter((row) => row.role !== 'trash' && row.role !== 'junk')
          const pool = (live.length ? live : rows).filter((row) => row.role !== 'drafts')
          const got = pool.filter((row) => row.role !== 'sent')
          const kept = new Set(
            got.filter((row) => row.role !== 'archive').map((row) => row.message_id),
          )
          move(
            got.length
              ? got.filter(
                  (row) => row.role !== 'archive' || !row.message_id || !kept.has(row.message_id),
                )
              : pool,
            Number(action.slice(7)),
          )
          this.#run('DELETE FROM snoozes WHERE thread_id = ?', threadId)
          continue
        }
        switch (action) {
          case 'archive':
            move(
              rows.filter(
                (row) => row.role === (rows.some((one) => one.role === 'inbox') ? 'inbox' : null),
              ),
              'archive',
            )
            this.#run('DELETE FROM snoozes WHERE thread_id = ?', threadId)
            break
          case 'junk':
            move(
              rows.filter((row) => !row.mine && row.role !== 'junk'),
              'junk',
            )
            break
          case 'trash':
            move(
              rows.filter((row) => row.role !== 'sent' || rows.every((one) => one.role === 'sent')),
              'trash',
            )
            break
          case 'inbox':
            move(
              rows.filter((row) => !row.mine && row.role !== 'sent'),
              'inbox',
            )
            break
          case 'read':
            for (const row of rows.filter((one) => !one.seen)) {
              remember(row)
              this.#run('UPDATE messages SET seen = 1 WHERE id = ?', row.id)
            }
            break
          case 'unread': {
            const row = rows.find((one) => !one.mine && one.role === 'inbox') ?? rows[0]
            if (row) {
              remember(row)
              this.#run('UPDATE messages SET seen = 0 WHERE id = ?', row.id)
            }
            break
          }
          case 'star': {
            const row = rows.find((one) => !one.mine) ?? rows[0]
            if (row) {
              remember(row)
              this.#run('UPDATE messages SET starred = 1 WHERE id = ?', row.id)
            }
            break
          }
          case 'unstar':
            for (const row of rows.filter((one) => one.starred)) {
              remember(row)
              this.#run('UPDATE messages SET starred = 0 WHERE id = ?', row.id)
            }
            break
          case 'delete':
            for (const row of rows.filter((one) => one.role === 'trash' || one.role === 'junk'))
              this.#run('UPDATE messages SET folder_id = NULL WHERE id = ?', row.id)
            break
        }
      }
    })
    return { undo, accounts }
  }

  undo(token: Undo) {
    const accounts = new Set<number>()
    let missed = 0
    this.transaction(() => {
      for (const one of token) {
        const here = this.#get<{ id: number; account_id: number; thread_id: string }>(
          'SELECT id, account_id, thread_id FROM messages WHERE id = ?',
          one.id,
        )
        // On the server it may have become another row on its way.
        const row =
          here ??
          (one.mail
            ? this.#get<{ id: number; account_id: number; thread_id: string }>(
                `SELECT id, account_id, thread_id FROM messages
                 WHERE account_id = ? AND message_id = ? AND folder_id IS NOT ? ORDER BY id DESC LIMIT 1`,
                one.account ?? 0,
                one.mail,
                one.folder,
              )
            : undefined)
        if (!row) {
          missed++
          continue
        }
        accounts.add(row.account_id)
        if (one.done !== undefined) {
          this.#run('UPDATE todo SET done = ? WHERE thread_id = ?', one.done, row.thread_id)
          continue
        }
        this.#run(
          'UPDATE messages SET folder_id = ?, seen = ?, starred = ? WHERE id = ?',
          one.folder,
          one.seen,
          one.starred,
          row.id,
        )
      }
    })
    return { accounts, missed }
  }

  trashMessage(id: number) {
    const row = this.#get<{ account_id: number }>(
      'SELECT account_id FROM messages WHERE id = ?',
      id,
    )
    const trash = row && this.role(row.account_id, 'trash')
    if (trash) this.#run('UPDATE messages SET folder_id = ? WHERE id = ?', trash.id, id)
    return row?.account_id
  }

  answered(accountId: number, messageId: string) {
    this.#run(
      'UPDATE messages SET answered = 1 WHERE account_id = ? AND message_id = ?',
      accountId,
      messageId,
    )
  }

  threadAccount(threadId: string) {
    return this.#get<{ account_id: number }>(
      'SELECT account_id FROM messages WHERE thread_id = ? LIMIT 1',
      threadId,
    )?.account_id
  }

  snooze(threadId: string, until: number) {
    const accountId = this.threadAccount(threadId)
    if (accountId === undefined) return undefined
    if (until <= 0) this.#run('DELETE FROM snoozes WHERE thread_id = ?', threadId)
    else
      this.#run(
        'INSERT OR REPLACE INTO snoozes VALUES (?, ?, ?, ?)',
        threadId,
        accountId,
        until,
        Date.now(),
      )
    return accountId
  }

  snoozedUntil(threadId: string) {
    return (
      this.#get<{ until: number }>(
        'SELECT until FROM snoozes WHERE thread_id = ? AND until > ?',
        threadId,
        Date.now(),
      )?.until ?? 0
    )
  }

  /** New mail came in, which tells you already. Ending it at its start keeps it from telling twice. */
  wake(threadId: string) {
    const now = Date.now()
    this.#run(
      'UPDATE snoozes SET until = ?, since = ? WHERE thread_id = ? AND until > ?',
      now,
      now,
      threadId,
      now,
    )
  }

  /** Finds what a mail wants and what it is about. */
  sense(id: number, again = false) {
    const row = this.#get<Record<string, string | number | null>>(
      `SELECT m.account_id, m.subject, m.from_addr, m.from_name, m.mine, m.sorted, m.category,
        m.unsubscribe, m.asks, m.label, m.labeled, m.loaded, b.text,
        (SELECT json_group_array(a.name) FROM attachments a WHERE a.message_id = m.id) AS files
       FROM messages m LEFT JOIN bodies b ON b.message_id = m.id WHERE m.id = ?`,
      id,
    )
    if (!row?.loaded || (row.asks && !again)) return
    const from = String(row.from_addr)
    const sorted = String(row.sorted || row.category)
    const machine =
      !row.mine &&
      (!!row.unsubscribe || sorted === 'news' || sorted === 'notifications' || isSilent(from))
    const text = String(row.text ?? '')
    const subject = String(row.subject)
    const asks = machine ? 0 : wants(subject, text)
    if (row.mine || row.labeled === BY_HAND || (row.labeled === BY_AI && again)) {
      this.#run('UPDATE messages SET asks = ? WHERE id = ?', asks || -1, id)
      return
    }
    const facts = {
      subject,
      text,
      from: `${row.from_name} ${from}`,
      files: JSON.parse(String(row.files)) as string[],
      machine: machine || isRole(from),
    }
    const labels = this.labels()
    const own = labels.find((one) => !one.kind && one.on && matches(one.about, facts))
    const kind = own ? null : kindOf(facts)
    const found = own ?? labels.find((one) => kind && one.kind === kind)
    const was = found?.id ?? 0
    const taught = this.#get<{ label: number }>(
      'SELECT label FROM learned WHERE account_id = ? AND address = ? AND was = ?',
      Number(row.account_id),
      from,
      was,
    )
    const label = taught ? taught.label : was
    this.#run(
      'UPDATE messages SET asks = ?, label = ?, labeled = ? WHERE id = ?',
      asks || -1,
      label,
      label > 0 ? BY_RULE : 0,
      id,
    )
  }

  senseMore(after: number, limit: number, again: boolean) {
    const ids = this.#all<{ id: number }>(
      `SELECT id FROM messages WHERE id > ? AND loaded = 1 ${again ? '' : 'AND asks = 0'}
       ORDER BY id LIMIT ?`,
      after,
      limit,
    ).map((one) => one.id)
    this.transaction(() => ids.forEach((id) => this.sense(id, again)))
    return ids.at(-1) ?? 0
  }

  labels(): Label[] {
    return this.#all<Record<string, string | number>>(
      `SELECT * FROM labels ORDER BY kind = '', id`,
    ).map((row) => ({
      id: Number(row.id),
      kind: String(row.kind),
      name: String(row.name),
      color: row.color as Color,
      icon: String(row.icon),
      about: String(row.about),
      on: !!row.used,
    }))
  }

  saveLabel(label: Omit<Label, 'id' | 'kind'> & { id?: number }) {
    const { id = 0, name, color, icon = '', about, on } = label
    if (id) {
      this.#run(
        'UPDATE labels SET name = ?, color = ?, icon = ?, about = ?, used = ? WHERE id = ?',
        name,
        color,
        icon,
        about,
        +on,
        id,
      )
      return id
    }
    return Number(
      this.#run(
        'INSERT INTO labels (name, color, icon, about) VALUES (?, ?, ?, ?)',
        name,
        color,
        icon,
        about,
      ).lastInsertRowid,
    )
  }

  removeLabel(id: number) {
    this.transaction(() => {
      this.#run(`DELETE FROM labels WHERE id = ? AND kind = ''`, id)
      this.#run('DELETE FROM learned WHERE was = ? OR label = ?', id, id)
      this.#run('UPDATE messages SET label = 0, labeled = 0 WHERE label = ?', id)
    })
  }

  /** Labels one conversation by hand and remembers it for that sender's similar mail. */
  setLabel(threadId: string, label: number) {
    const rows = this.#all<{
      id: number
      account_id: number
      from_addr: string
      label: number
      sorted: string
      unsubscribe: string
    }>(
      `SELECT id, account_id, from_addr, label, COALESCE(NULLIF(sorted, ''), category) AS sorted,
        unsubscribe FROM messages WHERE thread_id = ? AND mine = 0 ORDER BY date DESC`,
      threadId,
    )
    const [last] = rows
    if (!last) return this.threadAccount(threadId)
    const was = Math.max(0, last.label)
    const next = label > 0 ? label : -1
    const machine = !!last.unsubscribe || last.sorted === 'news' || last.sorted === 'notifications'
    this.transaction(() => {
      for (const row of rows)
        this.#run('UPDATE messages SET label = ?, labeled = ? WHERE id = ?', next, BY_HAND, row.id)
      if (was === next || !(machine || was)) return
      const taught = this.#get<{ was: number }>(
        'SELECT was FROM learned WHERE account_id = ? AND address = ? AND label = ?',
        last.account_id,
        last.from_addr,
        was,
      )
      if (taught)
        this.#run(
          'DELETE FROM learned WHERE account_id = ? AND address = ? AND label = ?',
          last.account_id,
          last.from_addr,
          was,
        )
      const from = taught?.was ?? was
      if (from !== Math.max(0, next))
        this.#run(
          'INSERT OR REPLACE INTO learned VALUES (?, ?, ?, ?)',
          last.account_id,
          last.from_addr,
          from,
          next,
        )
      this.#run(
        `UPDATE messages SET label = ?, labeled = ? WHERE account_id = ? AND from_addr = ?
         AND label = ? AND labeled <> ? AND mine = 0`,
        next,
        next > 0 ? BY_RULE : 0,
        last.account_id,
        last.from_addr,
        was,
        BY_HAND,
      )
    })
    return last.account_id
  }

  #labelOf(list: Record<string, string | number | null>[]) {
    const id = Number(list.findLast((row) => Number(row.label) > 0)?.label ?? 0)
    return this.labels().some((one) => one.id === id && one.on) ? id : 0
  }

  #opened = { changes: -1, at: 0, lists: new Map<number, Open[]>() }

  /** Every conversation that waits for you, or that you wait for. */
  open(accountId: number, threadId = ''): Open[] {
    if (threadId) return this.#findOpen(accountId, threadId)
    // The numbers, the list and the sidebar all ask for this right after each other.
    const changes = this.#get<{ n: number }>('SELECT total_changes() AS n')?.n ?? 0
    if (this.#opened.changes !== changes || Math.abs(Date.now() - this.#opened.at) > 1000)
      this.#opened = { changes, at: Date.now(), lists: new Map() }
    const { lists } = this.#opened
    const found = lists.get(accountId) ?? this.#findOpen(accountId)
    lists.set(accountId, found)
    return found
  }

  #findOpen(accountId: number, threadId = ''): Open[] {
    const now = Date.now()
    const { followDays } = this.settings()
    const me = new Map(this.accounts().map((one) => [one.id, one.email.toLowerCase()]))
    const rows = this.#all<Record<string, string | number | null>>(
      `SELECT m.id, m.account_id, m.thread_id, MAX(m.date) AS date, m.mine, m.asks, m.category,
        m.verdict, m.answered, m.to_json, m.from_addr, SUM(COALESCE(f.role, '') = 'inbox') AS inbox,
        d.done, d.wait, d.wait_from, d.judged, d.level, d.why
       FROM messages m JOIN folders f ON f.id = m.folder_id
       LEFT JOIN todo d ON d.thread_id = m.thread_id
       WHERE ${
         threadId
           ? 'm.thread_id = ?1'
           : `m.id IN (
               SELECT r.id FROM json_each(?1) j JOIN messages r ON r.account_id = j.value AND r.date > ?2
               UNION
               SELECT r.id FROM todo w JOIN messages r ON r.thread_id = w.thread_id
               WHERE w.wait > 0 AND w.account_id IN (SELECT value FROM json_each(?1))
             )`
       }
         AND (m.date > ?2 OR COALESCE(d.wait, 0) > 0)
         AND m.draft = 0 AND COALESCE(f.role, '') NOT IN ('trash', 'junk', 'drafts')
         AND NOT (m.mine AND COALESCE(json_extract(NULLIF(m.head, ''), '$.auto'), 0))
         AND m.thread_id NOT IN (SELECT thread_id FROM snoozes WHERE until > ${NOW})
       GROUP BY m.thread_id`,
      threadId || JSON.stringify(accountId ? [accountId] : [...me.keys()]),
      now - REACH,
    )
    const out: Open[] = []
    for (const row of rows) {
      const since = Number(row.date)
      if (since <= Number(row.done ?? 0)) continue
      const base = {
        id: Number(row.id),
        threadId: String(row.thread_id),
        accountId: Number(row.account_id),
        since,
        until: 0,
      }
      const asks = Number(row.asks)
      const judged = Number(row.judged) === base.id
      const why = judged ? String(row.why) : ''
      if (!row.mine) {
        const level = judged ? Number(row.level) : asks
        if (level < 1 || !row.inbox || row.answered || row.category !== 'important') continue
        if ((row.verdict && row.verdict !== 'ok') || isSilent(String(row.from_addr))) continue
        out.push({ ...base, kind: 'answer', high: level > 1, why })
        continue
      }
      const wait = Number(row.wait_from) === since ? Number(row.wait) : 0
      const who = answers(
        JSON.parse(String(row.to_json)) as Address[],
        me.get(base.accountId) ?? '',
      )
      if (wait < 0 || !who || (!wait && (!followDays || asks < 1))) continue
      if (!wait && this.#wroteSince(base.accountId, who.address, since)) continue
      const until = wait || since + followDays * DAY
      const due = until <= now
      out.push({ ...base, kind: due ? 'follow' : 'wait', high: due, until, why })
    }
    return out
  }

  /** Adds the sentence that asks for something, unless the AI already gave a reason. */
  #told(one: Open): Task {
    if (one.why || one.kind !== 'answer') return taskOf(one)
    const text = this.#get<{ text: string }>(
      'SELECT text FROM bodies WHERE message_id = ?',
      one.id,
    )?.text
    return { ...taskOf(one), why: asked(text ?? '') }
  }

  #wroteSince(accountId: number, address: string, since: number) {
    return !!this.#get(
      'SELECT 1 FROM messages WHERE account_id = ? AND from_addr = ? AND date > ? LIMIT 1',
      accountId,
      address,
      since,
    )
  }

  #taskIn(
    accountId: number,
    threadId: string,
    list: Record<string, string | number | null>[],
  ): { task: Task | null; nudge: string } {
    const [found] = this.open(accountId, threadId)
    if (!found) return { task: null, nudge: '' }
    const last = list.at(-1)
    const kept =
      found.kind === 'follow'
        ? this.#get<{ nudge: string }>(
            'SELECT nudge FROM todo WHERE thread_id = ? AND nudged = ?',
            threadId,
            found.id,
          )?.nudge
        : ''
    return {
      task: this.#told(found),
      nudge:
        found.kind === 'follow'
          ? kept ||
            nudge(String(last?.text ?? ''), (JSON.parse(String(last?.to_json)) as Address[])[0])
          : '',
    }
  }

  #todo(threadId: string, patch: Record<string, string | number>) {
    const accountId = this.threadAccount(threadId)
    if (accountId === undefined) return
    this.#run(
      'INSERT OR IGNORE INTO todo (thread_id, account_id) VALUES (?, ?)',
      threadId,
      accountId,
    )
    for (const [key, value] of Object.entries(patch))
      this.#run(`UPDATE todo SET ${key} = ? WHERE thread_id = ?`, value, threadId)
    return accountId
  }

  /** Marks what is open in these conversations as done. */
  finish(threadIds: string[]): Undo {
    const undo: Undo = []
    this.transaction(() => {
      for (const threadId of threadIds)
        for (const one of this.open(0, threadId)) {
          if (one.kind === 'wait') continue
          const done = this.#get<{ done: number }>(
            'SELECT done FROM todo WHERE thread_id = ?',
            threadId,
          )?.done
          this.#todo(threadId, { done: one.since, done_at: Date.now() })
          undo.push({ id: one.id, folder: null, seen: 0, starred: 0, done: done ?? 0 })
        }
    })
    return undo
  }

  reopen(threadId: string) {
    return this.#todo(threadId, { done: 0 })
  }

  /** Waits for an answer until a day, never (-1), or as the settings say (0). */
  expect(threadId: string, until: number) {
    const last = this.#get<{ date: number | null }>(
      'SELECT MAX(date) AS date FROM messages WHERE thread_id = ? AND draft = 0',
      threadId,
    )?.date
    return last ? this.#todo(threadId, { wait: until, wait_from: last, done: 0 }) : undefined
  }

  /** What the AI thinks of the last mail in a conversation: 0 nothing to do, 1 answer, 2 soon. */
  judge(threadId: string, id: number, level: 0 | 1 | 2, why: string) {
    return this.#todo(threadId, { judged: id, level, why })
  }

  keepNudge(threadId: string, id: number, text: string) {
    return this.#todo(threadId, { nudged: id, nudge: text })
  }

  isNudged(threadId: string, id: number) {
    return !!this.#get('SELECT 1 FROM todo WHERE thread_id = ? AND nudged = ?', threadId, id)
  }

  /** The last mails of conversations in the inbox that the AI hasn't looked at yet. */
  unjudged(since: number, limit: number) {
    return this.#all<Record<string, string | number | null>>(
      `SELECT m.id, m.thread_id, m.account_id, m.subject, m.from_name, m.from_addr, m.label,
        COALESCE(NULLIF(m.sorted, ''), m.category) AS sorted, b.text
       FROM messages m JOIN folders f ON f.id = m.folder_id
       JOIN bodies b ON b.message_id = m.id
       LEFT JOIN todo d ON d.thread_id = m.thread_id
       WHERE m.date > ? AND f.role = 'inbox' AND m.mine = 0 AND m.draft = 0 AND m.loaded = 1
         AND m.verdict IN ('', 'ok') AND COALESCE(d.judged, 0) <> m.id
         AND NOT EXISTS (
           SELECT 1 FROM messages n WHERE n.thread_id = m.thread_id AND n.date > m.date AND n.draft = 0
         )
       ORDER BY m.date DESC LIMIT ?`,
      since,
      limit,
    )
      .filter((row) => row.sorted !== 'news')
      .map((row) => ({
        id: Number(row.id),
        threadId: String(row.thread_id),
        accountId: Number(row.account_id),
        subject: String(row.subject),
        name: String(row.from_name),
        from: String(row.from_addr),
        label: Number(row.label),
        category: String(row.sorted),
        text: String(row.text ?? ''),
      }))
  }

  labelByAi(id: number, label: number) {
    this.#run(
      'UPDATE messages SET label = ?, labeled = ? WHERE id = ? AND labeled <> ?',
      label,
      BY_AI,
      id,
      BY_HAND,
    )
  }

  dueFollows(since: number) {
    const now = Date.now()
    return this.open(0).filter(
      (one) => one.kind === 'follow' && one.until > since && one.until <= now,
    )
  }

  nextFollow() {
    const waits = this.open(0).flatMap((one) => (one.kind === 'wait' ? [one.until] : []))
    return waits.length ? Math.min(...waits) : 0
  }

  /** A mail as the parcel reader needs it, or nothing if it isn't from a shop or a carrier. */
  shipped(id: number) {
    const row = this.#get<Record<string, string | number | null>>(
      `SELECT m.account_id, m.thread_id, m.subject, m.date, m.from_addr, m.mine, m.verdict,
        m.unsubscribe, COALESCE(NULLIF(m.sorted, ''), m.category) AS sorted, f.role, b.text,
        m.category, m.asks
       FROM messages m JOIN folders f ON f.id = m.folder_id
       JOIN bodies b ON b.message_id = m.id WHERE m.id = ?`,
      id,
    )
    if (!row || row.mine || (row.verdict && row.verdict !== 'ok') || row.role !== 'inbox') return
    const from = String(row.from_addr)
    const machine =
      !!row.unsubscribe || row.sorted === 'news' || row.sorted === 'notifications' || isRole(from)
    if (!machine) return
    return {
      accountId: Number(row.account_id),
      threadId: String(row.thread_id),
      subject: String(row.subject),
      text: String(row.text ?? ''),
      date: Number(row.date),
      site: siteOf(hostOf(from)),
      /** Mail you should see right away never hides. */
      calm: row.category !== 'important' && Number(row.asks) < 1,
    }
  }

  /** Remembers a delivery mail and finds the earlier ones about the same parcel. */
  parcel(id: number, { key, state, day }: Parcel) {
    const mail = this.shipped(id)
    if (!mail) return []
    this.#run(
      'INSERT OR REPLACE INTO parcels VALUES (?, ?, ?, ?, ?)',
      mail.accountId,
      key,
      id,
      state,
      day,
    )
    const rows = this.#all<{ thread_id: string; from_addr: string }>(
      `SELECT DISTINCT m.thread_id, m.from_addr FROM parcels p
       JOIN messages m ON m.id = p.message_id JOIN folders f ON f.id = m.folder_id
       WHERE p.account_id = ? AND p.key = ? AND f.role = 'inbox' AND m.thread_id <> ?
         AND p.state <> 'there' AND m.date <= ?`,
      mail.accountId,
      key,
      mail.threadId,
      mail.date,
    )
    const strong = key.length > 9
    return [
      ...new Set(
        rows
          .filter((row) => strong || siteOf(hostOf(row.from_addr)) === mail.site)
          .map((row) => row.thread_id),
      ),
    ]
  }

  isLoaded(id: number) {
    return !!this.#get('SELECT 1 FROM messages WHERE id = ? AND loaded = 1', id)
  }

  dueSnoozes(since: number) {
    return this.#all<{ thread_id: string; account_id: number }>(
      'SELECT thread_id, account_id FROM snoozes WHERE until <= ? AND until > ? AND since < until',
      Date.now(),
      since,
    )
  }

  nextSnooze() {
    return (
      this.#get<{ at: number | null }>(
        'SELECT MIN(until) AS at FROM snoozes WHERE until > ?',
        Date.now(),
      )?.at ?? 0
    )
  }

  drafts(accountId: number): Draft[] {
    return this.#all<Record<string, string | number>>(
      'SELECT * FROM drafts WHERE ? = 0 OR account_id = ? ORDER BY updated DESC',
      accountId,
      accountId,
    ).map(readDraft)
  }

  draft(id: string) {
    const row = this.#get<Record<string, string | number>>('SELECT * FROM drafts WHERE id = ?', id)
    return row ? readDraft(row) : null
  }

  saveDraft(draft: Draft) {
    this.#run(
      `INSERT OR REPLACE INTO drafts (id, account_id, data, state, send_at, updated, error)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      draft.id,
      draft.accountId,
      JSON.stringify(draft),
      draft.state,
      draft.sendAt,
      Date.now(),
      draft.error,
    )
  }

  setDraftState(id: string, state: Draft['state'], sendAt: number, error = '') {
    this.#run(
      'UPDATE drafts SET state = ?, send_at = ?, error = ? WHERE id = ?',
      state,
      sendAt,
      error,
      id,
    )
  }

  deleteDraft(id: string) {
    this.#run('DELETE FROM drafts WHERE id = ?', id)
  }

  dueDrafts(now: number) {
    return this.#all<Record<string, string | number>>(
      `SELECT * FROM drafts WHERE state = 'scheduled' AND send_at <= ?`,
      now,
    ).map(readDraft)
  }

  nextDraft() {
    return (
      this.#get<{ at: number | null }>(
        `SELECT MIN(send_at) AS at FROM drafts WHERE state = 'scheduled'`,
      )?.at ?? 0
    )
  }

  recoverDrafts() {
    this.#run(
      `UPDATE drafts SET state = 'failed', error = 'Keni Mail closed while this was being sent. Check Sent before you send it again.'
       WHERE state = 'sending'`,
    )
  }
}

const taskOf = ({ kind, high, since, until, why }: Open): Task => ({
  kind,
  high,
  since,
  until,
  why,
})

function readStoredHead(text: string | number | null | undefined) {
  return text ? (JSON.parse(String(text)) as Head | null) : null
}

function logoOf(row: Record<string, string | number | null>) {
  const from = String(row.from_addr)
  const host = hostOf(from)
  if (row.mine || !host.includes('.') || FREE.has(host)) return ''
  if (row.verdict && row.verdict !== 'ok') return ''
  const head = readStoredHead(row.head)
  const site = siteOf(host)
  if (borrows(String(row.from_name), site)) return ''
  // Looking for a logo tells that site you’re there, so a stranger has to write a few times first.
  if (!isBrand(site) && !(Number(row.known) > 0) && Number(row.received ?? row.total ?? 0) < 3)
    return ''
  if (verified(head, from)) return site
  if (head?.dmarc === 'fail' || (head?.spf === 'fail' && head.dkim !== 'pass')) return ''
  return !isBrand(site) || Number(row.received) >= 3 ? site : ''
}

function readDraft(row: Record<string, string | number>): Draft {
  return {
    ...(JSON.parse(String(row.data)) as Draft),
    state: row.state as Draft['state'],
    sendAt: Number(row.send_at),
    updated: Number(row.updated),
    error: String(row.error),
  }
}
