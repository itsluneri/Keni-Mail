import { useLayoutEffect, useRef, useState } from 'react'
import { cleanFolder, COLORS } from '../shared/folders.ts'
import { tellAbout, tells } from '../shared/notify.ts'
import type { Account, Address, Category, Color, Folder, Group, Own } from '../shared/types.ts'
import { AboutPane } from './About.tsx'
import { MoreList } from './Boxes.tsx'
import { ClientId, Field } from './AddAccount.tsx'
import { DIVIDER, move, orderOf, setIcon, show, useBoxes, type Box } from './boxes.ts'
import { ADDRESS } from '../shared/draft.ts'
import { People } from './ComposeView.tsx'
import { ComputerLines } from './ComputerPane.tsx'
import { bridge, engine } from './engine.ts'
import { IconPick } from './IconPick.tsx'
import { nameOf } from './format.ts'
import { allGroups, dropGroup, keyOf, titleOf } from './groups.ts'
import { Icon } from './icons.tsx'
import { LabelPane, LabelsPane } from './Labels.tsx'
import { LicensePane } from './License.tsx'
import { Fold, Grow, Shift, Slides, Unfold } from './motion.tsx'
import { AiAccounts, AiAppPane, AiApps, AiMay, AiModels, AiPane } from './AiPane.tsx'
import { alone, done, Head, Line, More, open, Way } from './Panel.tsx'
import { AliasesPane, AwayPane, awayNote } from './Away.tsx'
import { RulePane, RulesPane } from './Rules.tsx'
import { TemplatePane, TemplatesPane } from './Templates.tsx'
import { useSort } from './sort.ts'
import {
  CATEGORIES,
  extras,
  fail,
  saveSettings,
  set,
  toast,
  toggleNeeds,
  useApp,
  type get,
  type Panel,
} from './store.ts'
import { AddressPane, isTroubled } from './AddressPane.tsx'
import { Choice, IconButton, Popover, Switch } from './ui.tsx'

const STATES = {
  connecting: 'Connecting',
  syncing: 'Syncing',
  ready: 'Up to date',
  offline: 'Offline',
  auth: 'Needs your password',
}

function AccountsPane() {
  const accounts = useApp((s) => s.accounts)
  return (
    <>
      <div className="panel-part">
        {accounts.map((account) => (
          <button
            key={account.id}
            type="button"
            className="setting link-row"
            onClick={() => open(account.id)}
          >
            <span>{account.email}</span>
            <small data-bad={account.state === 'auth' || account.state === 'offline' || undefined}>
              {account.state === 'ready' ? '' : STATES[account.state]}
            </small>
            <Icon name="chevron-right" size={14} />
          </button>
        ))}
        {accounts.flatMap((account) => [
          ...extras(account).map((one) => (
            <Way
              key={one.address}
              to={`address:${one.address}`}
              label={one.address}
              note={isTroubled(one) ? 'Needs a look' : 'At Cloudflare'}
              bad={isTroubled(one)}
            />
          )),
          ...account.waiting.map((one) => (
            <Way key={one} to={`aliases:${account.id}`} label={one} note="Waits for your click" />
          )),
        ])}
        <button
          type="button"
          className="setting link-row"
          onClick={() => set({ route: { name: 'add' }, panel: null })}
        >
          <Icon name="plus" size={16} />
          <span>Add account</span>
        </button>
      </div>
      <More>
        <Way to="ids" label="Sign-in IDs" note="For Outlook and Google" />
      </More>
    </>
  )
}

function General() {
  const settings = useApp((s) => s.settings)
  if (!settings) return null
  return (
    <>
      <div className="panel-part">
        <Line label="Appearance">
          <Choice
            label="Appearance"
            value={settings.theme}
            options={[
              ['system', 'System'],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ]}
            onChange={(theme) => void saveSettings({ theme })}
          />
        </Line>
        <Line label="Mailboxes">
          <Choice
            label="Mailboxes"
            value={settings.layout}
            options={[
              ['side', 'On the left'],
              ['top', 'On top'],
            ]}
            onChange={(layout) => void saveSettings({ layout })}
          />
        </Line>
      </div>
      <div className="panel-part">
        <ComputerLines />
      </div>
      <div className="panel-part">
        <Way to="keys" label="Keyboard shortcuts" />
      </div>
    </>
  )
}

function MailPane() {
  const settings = useApp((s) => s.settings)
  if (!settings) return null
  return (
    <>
      <div className="panel-part">
        <Line label="Load pictures" note="Senders can tell when you do">
          <Switch
            label="Load pictures"
            on={settings.images === 'always'}
            onChange={(on) => void saveSettings({ images: on ? 'always' : 'ask' })}
          />
        </Line>
        <Line label="Take back sent mail">
          <Choice
            label="Take back sent mail"
            value={settings.undoSeconds}
            options={[
              [0, 'Off'],
              [6, '6 s'],
              [15, '15 s'],
              [30, '30 s'],
            ]}
            onChange={(undoSeconds) => void saveSettings({ undoSeconds })}
          />
        </Line>
        <Line label="Remind me if nobody answers">
          <Choice
            label="Remind me if nobody answers"
            value={settings.followDays}
            options={[
              [0, 'Off'],
              [2, '2 days'],
              [3, '3 days'],
              [7, '7 days'],
            ]}
            onChange={(followDays) => void saveSettings({ followDays })}
          />
        </Line>
        <Line label="Obvious spam">
          <Choice
            label="Obvious spam"
            value={settings.spam}
            options={[
              ['move', 'Move to Spam'],
              ['warn', 'Only warn'],
              ['off', 'Ignore'],
            ]}
            onChange={(spam) => void saveSettings({ spam })}
          />
        </Line>
        <Line label="Hide deliveries until they arrive">
          <Switch
            label="Hide deliveries until they arrive"
            on={settings.parcels}
            onChange={(parcels) => void saveSettings({ parcels })}
          />
        </Line>
      </div>
      <div className="panel-part">
        <Way to="boxes" label="Mailboxes and folders" />
        <Way to="labels" label="Labels" />
        <Way to="rules" label="Rules and blocked senders" />
        <Way to="templates" label="Templates" />
      </div>
      <More>
        <Line label="Preview">
          <Choice
            label="Preview"
            value={settings.preview}
            options={[
              ['off', 'Off'],
              ['short', 'Short'],
              ['long', 'Long'],
            ]}
            onChange={(preview) => void saveSettings({ preview })}
          />
        </Line>
        <Line label="Numbers next to mailboxes">
          <Choice
            label="Numbers next to mailboxes"
            value={settings.numbers}
            options={[
              ['off', 'Off'],
              ['few', 'Important'],
              ['all', 'All'],
            ]}
            onChange={(numbers) => void saveSettings({ numbers })}
          />
        </Line>
        <Tabs />
        <Line label="Senders">
          <Choice
            label="Senders"
            value={settings.senders}
            options={[
              ['name', 'Names'],
              ['address', 'Addresses'],
            ]}
            onChange={(senders) => void saveSettings({ senders })}
          />
        </Line>
        <Line label="Sender logos">
          <Switch
            label="Sender logos"
            on={settings.logos}
            onChange={(logos) => void saveSettings({ logos })}
          />
        </Line>
        <Line label="Headings like Today and Yesterday">
          <Switch
            label="Headings like Today and Yesterday"
            on={settings.headings}
            onChange={(headings) => void saveSettings({ headings })}
          />
        </Line>
      </More>
    </>
  )
}

const SYSTEM = { darwin: 'your Mac', win32: 'Windows' }[bridge.platform as string] ?? ''

function NewsPane() {
  const settings = useApp((s) => s.settings)
  const [asked, setAsked] = useState<'' | 'yes?' | 'no'>('')
  if (!settings) return null
  const every: Category[] = [...CATEGORIES, ...allGroups().map(keyOf)]
  const own = async () => {
    await saveSettings({ banners: 'own' })
    bridge.testNote(!settings.sound, true)
    setAsked('no')
  }
  return (
    <>
      <div className="panel-part">
        <Line label="Tell me about">
          <Choice
            label="Tell me about"
            value={settings.notify}
            options={[
              ['important', 'Important'],
              ['all', 'All'],
              ['none', 'Nothing'],
            ]}
            onChange={(notify) => void saveSettings({ notify, notifyFor: [] })}
          />
        </Line>
        <Fold open={settings.notify !== 'none'}>
          <Line label="Sound">
            <Switch
              label="Sound"
              on={settings.sound}
              onChange={(sound) => void saveSettings({ sound })}
            />
          </Line>
          <Line
            label="Shown by"
            note={
              settings.banners === 'own'
                ? 'Always, even in Focus'
                : `If ${SYSTEM || 'your system'} allows it`
            }
          >
            <Choice
              label="Shown by"
              value={settings.banners}
              options={[
                ['system', SYSTEM === 'Windows' ? 'Windows' : SYSTEM ? 'macOS' : 'System'],
                ['own', 'Keni Mail'],
              ]}
              onChange={(banners) => {
                setAsked('')
                void saveSettings({ banners })
              }}
            />
          </Line>
        </Fold>
      </div>
      <div className="panel-part">
        <Line label="Not showing up?">
          <Shift as="span" className="line-end" now={settings.banners}>
            {SYSTEM && settings.banners === 'system' && (
              <button type="button" className="text-button" onClick={() => bridge.noteSettings()}>
                {bridge.platform === 'win32' ? 'Windows settings' : `Settings of ${SYSTEM}`}
              </button>
            )}
            <button
              type="button"
              className="soft-button"
              onClick={() => {
                bridge.testNote(!settings.sound, settings.banners === 'own')
                setAsked(settings.banners === 'own' ? '' : 'yes?')
              }}
            >
              Send a test
            </button>
          </Shift>
        </Line>
        <Unfold open={!!asked}>
          <div className="told">
            <p>
              {asked === 'no'
                ? `Keni Mail shows its own cards now, at the top right of your screen. They come even when ${SYSTEM || 'your system'} is set to stay quiet.`
                : `Did something appear at the ${SYSTEM === 'Windows' ? 'bottom' : 'top'} right of your screen?`}
            </p>
            {asked === 'yes?' && (
              <span>
                <button type="button" className="soft-button" onClick={() => setAsked('')}>
                  Yes
                </button>
                <button type="button" className="soft-button" onClick={() => void own()}>
                  No
                </button>
              </span>
            )}
          </div>
        </Unfold>
      </div>
      <More>
        {every.map((key) => (
          <Line key={key} label={titleOf(key)}>
            <Switch
              label={titleOf(key)}
              on={tells(settings, key)}
              onChange={(on) => void saveSettings(tellAbout(settings, every, key, on))}
            />
          </Line>
        ))}
        <Line label="Cards while you use Keni Mail">
          <Switch
            label="Cards while you use Keni Mail"
            on={settings.cards}
            onChange={(cards) => void saveSettings({ cards })}
          />
        </Line>
      </More>
    </>
  )
}

function AccountPane({ account }: { account: Account }) {
  const [name, setName] = useState(account.name)
  const [signature, setSignature] = useState(account.signature)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sure, setSure] = useState(false)
  const latest = useRef({ name, signature })
  latest.current = { name, signature }
  useLayoutEffect(
    () => () => {
      const now = latest.current
      if (now.name !== account.name || now.signature !== account.signature)
        void engine.updateAccount(account.id, {
          name: now.name.trim(),
          signature: now.signature,
        })
    },
    [account.id],
  )
  const bad = account.state === 'auth' || account.state === 'offline'
  return (
    <>
      <Head title={account.email} back="accounts" />
      <div className="panel-part padded">
        <p className={bad ? 'help problem' : 'help'}>
          {account.error || STATES[account.state]}
          {!bad && ` · ${account.imap.host}`}
        </p>
        {account.provider === 'resend' ? (
          <Field label="Your name">
            <span className="license-key">{account.name || 'Not set'}, from Resend</span>
          </Field>
        ) : (
          <Field label="Your name">
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </Field>
        )}
        <Field label="Signature">
          <textarea
            rows={3}
            value={signature}
            placeholder={'Your name\nyour-site.com'}
            onChange={(event) => setSignature(event.target.value)}
          />
        </Field>
        {account.auth === 'password' && (
          <form
            onSubmit={(event) => {
              event.preventDefault()
              setError('')
              engine
                .updatePassword(account.id, password)
                .then(() => {
                  setPassword('')
                  toast('Password updated')
                })
                .catch((problem: Error) => setError(problem.message))
            }}
          >
            <Field label={account.provider === 'resend' ? 'API key' : 'Password'}>
              <input
                type="password"
                autoFocus={account.state === 'auth'}
                value={password}
                placeholder="Enter a new one to replace it"
                onChange={(event) => setPassword(event.target.value)}
              />
              <button type="submit" className="text-button strong late" disabled={!password}>
                Save
              </button>
            </Field>
          </form>
        )}
        <Unfold open={!!error}>
          <p className="help problem">{error}</p>
        </Unfold>
      </div>
      {account.provider !== 'resend' && (
        <div className="panel-part">
          <Way
            to={`aliases:${account.id}`}
            label="Other addresses"
            note={String(account.aliases.length + account.waiting.length || '')}
          />
          <Way to={`away:${account.id}`} label="Out of office" note={awayNote(account.away)} />
        </div>
      )}
      <Shift className="panel-foot" now={String(sure)}>
        {sure ? (
          <>
            <p className="help">Your mail stays online. Unsent drafts are deleted.</p>
            <button type="button" className="text-button" onClick={() => setSure(false)}>
              Keep it
            </button>
            <button
              type="button"
              className="text-button danger"
              onClick={() => {
                open(null)
                void engine.removeAccount(account.id)
              }}
            >
              Remove
            </button>
          </>
        ) : (
          <button type="button" className="text-button danger" onClick={() => setSure(true)}>
            Remove account…
          </button>
        )}
      </Shift>
    </>
  )
}

const Pin = ({ box }: { box: Box }) => {
  const settings = useApp((s) => s.settings)
  const up = orderOf(settings).indexOf(box.key) < orderOf(settings).indexOf(DIVIDER)
  return (
    <Unfold side open={settings?.layout !== 'side'}>
      <IconButton
        icon="tabs"
        label={up ? 'Put into •••' : 'Show in the bar'}
        aria-label={`${up ? 'Put into •••' : 'Show in the bar'}: ${box.label}`}
        aria-pressed={up}
        className="icon-button pin"
        onClick={() => (up ? move(box.key, null, DIVIDER) : move(box.key, DIVIDER))}
      />
    </Unfold>
  )
}

const boxRow = (box: Box, on: boolean) => (
  <div
    key={box.key}
    className="setting box-row"
    data-shift={box.key}
    {...(on ? { 'data-key': box.key } : {})}
  >
    <Icon name="grip" size={16} className="grip" />
    <Icon name={box.icon} size={16} data-color={box.color || undefined} />
    <span>{box.label}</span>
    <span data-no-sort>
      {(box.icon === 'tag' || box.view.kind === 'folder') && (
        <IconButton
          icon="pencil"
          label="Edit"
          aria-label={`Edit ${box.label}`}
          onClick={() =>
            open(box.view.kind === 'folder' ? `folder:${box.view.id}` : (box.key as Own))
          }
        />
      )}
      {on && <Pin box={box} />}
      <IconButton
        icon={on ? 'eye' : 'eye-off'}
        label={on ? 'Hide' : 'Show'}
        aria-label={`${on ? 'Hide' : 'Show'} ${box.label}`}
        onClick={() => show(box.key, !on)}
      />
    </span>
  </div>
)

const names = (...lists: (Box | null)[][]) =>
  lists.map((list) => list.map((one) => one?.key ?? '|').join()).join(' / ')

function Folders() {
  const every = useApp((s) => !s.accountId)
  const { folders, gone } = useBoxes()
  const sort = useSort('y', move)
  return (
    <>
      <Head title="Folders" back="boxes">
        <button
          type="button"
          className="text-button end"
          hidden={every}
          onClick={() => open('folder')}
        >
          <Icon name="plus" size={14} />
          New folder
        </button>
      </Head>
      <Shift className="box-lists" now={names(folders, gone)}>
        {folders.length > 0 && (
          <div className="panel-part box-list" onPointerDown={sort}>
            {folders.map((box) => boxRow(box, true))}
          </div>
        )}
        {gone.length > 0 && (
          <div className="panel-part box-list" data-away>
            {gone.map((box) => boxRow(box, false))}
          </div>
        )}
      </Shift>
      {!folders.length && !gone.length && (
        <div className="panel-part padded">
          <p className="help">
            {every
              ? 'Folders belong to one account. Choose an account at the top to see its folders.'
              : 'Folders keep mail together, like receipts or a trip. They show up in your other mail apps too.'}
          </p>
        </div>
      )}
    </>
  )
}

function Boxes() {
  const settings = useApp((s) => s.settings)
  const { shown, away, folders, gone } = useBoxes()
  const sort = useSort('y', move)
  return (
    <>
      <Head title="Mailboxes and folders" back="mail">
        <button type="button" className="text-button end" onClick={() => open('own')}>
          <Icon name="plus" size={14} />
          New category
        </button>
      </Head>
      <div className="panel-part">
        <Line label="“Needs you” on the left">
          <Switch
            label="“Needs you” on the left"
            on={!!settings?.needsSide}
            onChange={() => void toggleNeeds()}
          />
        </Line>
      </div>
      <Shift className="box-lists" now={names(shown, away)}>
        <div className="panel-part box-list" onPointerDown={sort}>
          {shown.map((box) =>
            box ? (
              boxRow(box, true)
            ) : (
              <div key="|" className="setting box-row box-line" data-key="|" data-shift="|">
                <Icon name="grip" size={16} className="grip" />
                <i />
                <Unfold side open={settings?.layout !== 'side'}>
                  <small>In the ••• menu</small>
                </Unfold>
              </div>
            ),
          )}
        </div>
        {away.length > 0 && (
          <div className="panel-part box-list" data-away>
            {away.map((box) => boxRow(box, false))}
          </div>
        )}
      </Shift>
      <div className="panel-part">
        <button type="button" className="setting link-row" onClick={() => open('folders')}>
          <span>Folders</span>
          <small>{folders.length + gone.length || ''}</small>
          <Icon name="chevron-right" size={14} />
        </button>
      </div>
      <Unfold open={!!(settings?.boxes.length || settings?.hidden.length)}>
        <div className="panel-foot">
          <button
            type="button"
            className="text-button"
            onClick={() => void saveSettings({ boxes: [], hidden: [] })}
          >
            Put everything back
          </button>
        </div>
      </Unfold>
    </>
  )
}

function GroupPane({ group }: { group: Group | undefined }) {
  const accountId = useApp((s) => s.accountId || (s.accounts[0]?.id ?? 0))
  const where = useApp((s) =>
    s.accountId || s.accounts.length < 2 ? '' : (s.accounts[0]?.email ?? ''),
  )
  const [name, setName] = useState(group?.name ?? '')
  const [senders, setSenders] = useState<Address[]>(group?.senders ?? [])
  const [rest, setRest] = useState('')
  const kept = useApp((s) => (group && s.settings?.icons[keyOf(group)]) || 'tag')
  const [fresh, setFresh] = useState('tag')
  const icon = group ? kept : fresh
  const draw = (next: string) => (group ? setIcon(keyOf(group), next) : setFresh(next))
  const latest = useRef(name)
  latest.current = name
  useLayoutEffect(
    () => () => {
      const now = latest.current.trim()
      if (group && now && now !== group.name) void engine.renameGroup(group.id, now)
    },
    [group?.id],
  )
  const change = (next: Address[]) => {
    setSenders(next)
    if (!group) return
    const has = (list: Address[], who: Address) => list.some((one) => one.address === who.address)
    for (const one of next)
      if (!has(senders, one)) void engine.categorize(accountId, one.address, keyOf(group))
    for (const one of senders)
      if (!has(next, one)) void engine.categorize(accountId, one.address, null)
  }
  const first = senders[0] ? nameOf(senders[0]).slice(0, 40) : ''
  const title = name.trim() || first
  const create = () => {
    if (group) return done('boxes')
    if (rest && !ADDRESS.test(rest)) return toast(`“${rest}” isn’t an email address.`)
    if (!title) return
    const list = [...senders.map((one) => one.address), ...(rest ? [rest] : [])]
    void engine.addGroup(accountId, title, list).then((id) => {
      if (fresh !== 'tag') setIcon(`own:${id}`, fresh)
      if (alone()) toast(`Created ${title}`)
      done('boxes')
    }, fail)
  }
  return (
    <>
      <Head title={group ? group.name : 'New category'} back="boxes" />
      <form
        className="panel-part padded"
        onSubmit={(event) => {
          event.preventDefault()
          create()
        }}
      >
        <Field label="Name">
          <input
            autoFocus={!group}
            maxLength={40}
            value={name}
            placeholder={first || 'Receipts'}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
              event.preventDefault()
              create()
            }}
          />
        </Field>
        <div className="field wide">
          <span>Mail from</span>
          <People
            label="Mail from"
            senders
            value={senders}
            accountId={accountId}
            onText={setRest}
            onChange={change}
          />
        </div>
        <IconPick first="tag" value={icon} onPick={draw} />
        {where && !group && <p className="help">It will be in {where}.</p>}
      </form>
      <div className="panel-foot">
        {group ? (
          <button
            type="button"
            className="text-button danger"
            data-tip="The mail stays and goes back to where it was"
            onClick={() => {
              done('boxes')
              void dropGroup(group.id)
            }}
          >
            Delete category
          </button>
        ) : (
          <button type="button" className="primary end" disabled={!title} onClick={create}>
            Create
          </button>
        )}
      </div>
    </>
  )
}

function IconPane({ box }: { box: string }) {
  const settings = useApp((s) => s.settings)
  const { shown, away } = useBoxes()
  const it = [...shown, ...away].find((one) => one?.key === box)
  if (!it) return null
  return (
    <>
      <Head title={`Icon for ${it.label}`} back="boxes" />
      <div className="panel-part padded">
        <IconPick value={it.icon} onPick={(icon) => setIcon(box, icon)} />
      </div>
      <div className="panel-part">
        <Tabs />
      </div>
      <Unfold open={!!settings?.icons[box]}>
        <div className="panel-foot">
          <button type="button" className="text-button" onClick={() => setIcon(box, 'tag')}>
            Use the first one again
          </button>
        </div>
      </Unfold>
    </>
  )
}

function Tabs() {
  const settings = useApp((s) => s.settings)
  if (settings?.layout === 'side') return null
  return (
    <Line label="Tabs show">
      <Choice
        label="Tabs show"
        value={settings?.tabs ?? 'names'}
        options={[
          ['names', 'Names'],
          ['both', 'Both'],
          ['icons', 'Icons'],
        ]}
        onChange={(tabs) => void saveSettings({ tabs })}
      />
    </Line>
  )
}

function FolderPane({ folder }: { folder: Folder | undefined }) {
  const accountId = useApp((s) => s.accountId || (s.accounts[0]?.id ?? 0))
  const [name, setName] = useState(folder?.name ?? '')
  const [color, setColor] = useState<Color>(folder?.color ?? '')
  const [icon, setIcon] = useState(folder?.icon ?? 'folder')
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const clean = cleanFolder(name)
  const run = (work: Promise<unknown>) => {
    setBusy(true)
    work.then(
      () => {
        if (alone() && !folder) {
          toast(`Created ${clean}`)
          void saveSettings({ foldersOpen: true })
        }
        done('folders')
      },
      (error) => {
        setBusy(false)
        fail(error)
      },
    )
  }
  const save = () => {
    if (!clean || busy) return
    if (!folder) return run(engine.addFolder(accountId, clean, color, icon))
    if (clean === folder.name) return done('folders')
    run(engine.changeFolder(folder.id, { name: clean }))
  }
  const draw = (next: string) => {
    setIcon(next)
    if (folder) void engine.changeFolder(folder.id, { icon: next }).catch(fail)
  }
  const paint = (next: Color) => {
    setColor(next)
    if (folder) void engine.changeFolder(folder.id, { color: next }).catch(fail)
  }
  return (
    <>
      <Head title={folder ? folder.name : 'New folder'} back="folders" />
      <form
        className="panel-part padded"
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <Field label="Name">
          <input
            autoFocus={!folder}
            spellCheck={false}
            maxLength={200}
            value={name}
            placeholder="Receipts"
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <div className="field colors">
          <span>Color</span>
          <span className="swatches" role="radiogroup" aria-label="Color">
            {(['', ...COLORS] as Color[]).map((one) => (
              <button
                key={one || 'none'}
                type="button"
                role="radio"
                aria-checked={one === color}
                aria-label={one || 'No color'}
                data-color={one || undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => paint(one)}
              />
            ))}
          </span>
        </div>
        <IconPick value={icon} color={color} onPick={draw} />
      </form>
      <Shift className="panel-foot" now={String(sure)}>
        {folder && sure ? (
          <>
            <span className="help">Its mail moves to Archive.</span>
            <button
              type="button"
              className="text-button danger end"
              disabled={busy}
              onClick={() => run(engine.removeFolder(folder.id))}
            >
              Delete it
            </button>
          </>
        ) : (
          <>
            {folder && (
              <button type="button" className="text-button danger" onClick={() => setSure(true)}>
                Delete folder…
              </button>
            )}
            <button
              type="button"
              className="primary end"
              disabled={!clean || busy || clean === folder?.name}
              onClick={save}
            >
              {folder ? 'Rename' : 'Create'}
            </button>
          </>
        )}
      </Shift>
    </>
  )
}

const MAC = bridge.platform === 'darwin'
const KEYS: [string, string[]][] = [
  ['Move and open', ['J', 'K', '↵']],
  ['Open in its own window', ['⇧O']],
  ['Print', [MAC ? '⌘P' : 'Ctrl P']],
  ['Back, or clear the selection', ['Esc']],
  ['Archive', ['E']],
  ['Move to Trash', ['#']],
  ['Move to Spam', ['!']],
  ['Do anything', [MAC ? '⌘K' : 'Ctrl K']],
  ['Ask about your mail', [MAC ? '⌘J' : 'Ctrl J']],
  ['Suggest a reply, with AI on', ['I']],
  ['Done, off “Needs you”', ['D']],
  ['Label', ['L']],
  ['Wait for an answer', ['W']],
  ['Mute', ['M']],
  ['Mark everything here as read', ['⇧U']],
  ['Show other mails while reading', ['B']],
  ['Move to a folder', ['V']],
  ['Snooze', ['H']],
  ['Star', ['S']],
  ['Read or unread', ['U']],
  ['Select, or drag down the list', ['X']],
  ['Undo', ['Z']],
  ['Reply, to all, forward', ['R', 'A', 'F']],
  ['New message', ['C']],
  ['Send', [MAC ? '⌘↵' : 'Ctrl ↵']],
  ['Search', ['/']],
  ['Go to a mailbox', ['1', '–', '9']],
  ['Go to an account', MAC ? ['⌘1', '–', '⌘9'] : ['Ctrl 1', '–', 'Ctrl 9']],
  ['All accounts at once', [MAC ? '⌘0' : 'Ctrl 0']],
]

function Keys() {
  return (
    <>
      <Head title="Keyboard shortcuts" back="main" />
      <dl className="panel-part keys">
        {KEYS.map(([label, list]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              {list.map((one) =>
                one === '–' ? <i key={one}>{one}</i> : <kbd key={one}>{one}</kbd>,
              )}
            </dd>
          </div>
        ))}
      </dl>
    </>
  )
}

function Ids() {
  return (
    <>
      <Head title="Sign-in IDs" back="accounts" />
      <div className="panel-part padded">
        <p className="help">
          Outlook and Google Workspace only let apps in that have their own ID. The README shows how
          to get one.
        </p>
        <h3>Microsoft</h3>
        <ClientId provider="outlook" />
        <h3>Google</h3>
        <ClientId provider="gmail" />
      </div>
    </>
  )
}

const DEPTHS: [RegExp, number][] = [
  [/^more$/, 0],
  [/^folder(:|$)/, 4],
  [/^(own|folders|icon:|label(:|$)|rule(:|$)|template:|ai-app:|aliases:|away:)/, 3],
  [/^(\d|ids|address:|ai-|boxes|labels|rules|templates|keys|license)/, 2],
]
export const depthOf = (panel: Panel) =>
  DEPTHS.find(([those]) => those.test(String(panel)))?.[1] ?? 1

export function Page({ panel }: { panel: Panel }) {
  const account = useApp((s) => s.accounts.find((one) => one.id === panel))
  const group = useApp((s) =>
    s.accounts.flatMap((one) => one.groups).find((one) => keyOf(one) === panel),
  )
  const folder = useApp((s) =>
    s.accounts.flatMap((one) => one.folders).find((one) => `folder:${one.id}` === panel),
  )
  const label = useApp((s) => s.labels.find((one) => `label:${one.id}` === panel))
  const rule = useApp((s) => s.rules.find((one) => `rule:${one.id}` === panel))
  const template = useApp((s) => s.templates.find((one) => `template:${one.id}` === panel))
  const other = useApp((s) =>
    s.accounts.find((one) => String(panel).replace(/^(aliases|away):/, '') === String(one.id)),
  )
  const here = (one: { address: string }) => `address:${one.address}` === panel
  const home = useApp((s) => s.accounts.find((one) => extras(one).some(here)))
  const alias = home?.aliases.find(here)
  if (panel === 'ids') return <Ids />
  if (home && alias) return <AddressPane key={alias.address} account={home} alias={alias} />
  if (String(panel).startsWith('address:')) return <AccountsPane />
  if (panel === 'license') return <LicensePane />
  if (panel === 'mail') return <MailPane />
  if (panel === 'news') return <NewsPane />
  if (panel === 'about') return <AboutPane />
  if (panel === 'accounts') return <AccountsPane />
  if (String(panel).startsWith('icon:')) return <IconPane box={String(panel).slice(5)} />
  if (panel === 'ai') return <AiPane />
  if (panel === 'ai-may') return <AiMay />
  if (panel === 'ai-models') return <AiModels />
  if (panel === 'ai-apps') return <AiApps />
  if (panel === 'ai-accounts') return <AiAccounts />
  if (String(panel).startsWith('ai-app:')) return <AiAppPane app={String(panel).slice(7)} />
  if (panel === 'label' || label) return <LabelPane label={label} />
  if (panel === 'labels' || String(panel).startsWith('label:')) return <LabelsPane />
  if (panel === 'rule' || rule) return <RulePane rule={rule} />
  if (panel === 'rules' || String(panel).startsWith('rule:')) return <RulesPane />
  if (template) return <TemplatePane template={template} />
  if (panel === 'templates' || String(panel).startsWith('template:')) return <TemplatesPane />
  if (other && String(panel).startsWith('aliases:')) return <AliasesPane account={other} />
  if (other && String(panel).startsWith('away:')) return <AwayPane account={other} />
  if (panel === 'keys') return <Keys />
  if (panel === 'own' || group) return <GroupPane group={group} />
  if (panel === 'folder' || folder) return <FolderPane folder={folder} />
  if (panel === 'folders' || String(panel).startsWith('folder:')) return <Folders />
  if (panel === 'boxes' || String(panel).startsWith('own:')) return <Boxes />
  if (account) return <AccountPane account={account} />
  return <General />
}

/** One page of the settings right where you clicked, like the ones of the ••• menu. */
export function SettingsMenu({
  panel,
  spot,
}: {
  panel: Panel
  spot: NonNullable<ReturnType<typeof get>['spot']>
}) {
  return (
    <Popover
      anchor={spot.at}
      stay
      fit={spot.first === 'more' ? panel : undefined}
      onClose={() => open(null)}
    >
      <div className="panel" data-small={panel === 'more' || undefined}>
        <Slides page={String(panel)} depth={depthOf(panel)}>
          {panel === 'more' ? (
            <MoreList />
          ) : (
            <Grow>
              <Page panel={panel} />
            </Grow>
          )}
        </Slides>
      </div>
    </Popover>
  )
}
