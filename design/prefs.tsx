import './prefs.css'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CLOUDS } from '../src/shared/clouds.ts'
import { MODELS } from '../src/shared/models.ts'
import { SHOP } from '../src/shared/shop.ts'
import type { AiAppInfo, Color, ServerState } from '../src/shared/types.ts'
import { Guide } from './add.tsx'
import { Choice, Field, Line, PaperBlur, Pick, Switch, Track, useView, Way } from './controls.tsx'
import { desk, ui, type Tab } from './desk.ts'
import { push } from './find-motion.ts'
import { gate } from './gate.tsx'
import { Glides } from './glides.tsx'
import { isTyping, nameOfKey } from './keymap.ts'
import { KeysPage } from './keys.tsx'
import { Looks, Mark } from './label.tsx'
import { hasLogo, Logo, MakerLogo, makerOf } from './logo.tsx'
import { post, siteOf } from './mails.ts'
import { atButton, Menu, type At, type Item } from './menu.tsx'
import { ROLL, still } from './motion.ts'
import { PhonePage } from './phone.tsx'
import { RowPane } from './row.tsx'
import { aboutRule, doesRule, fitsRule, patchOf } from './rules.ts'
import {
  nextId,
  ownerOf,
  saveOwner,
  settings,
  type Ability,
  type Allow,
  type Brain,
  type Owner,
  type Rule,
  type Server,
  type Settings,
} from './settings.ts'
import { Sign, type SignName } from './signs.tsx'
import { aiApps, mind, source, useThinks } from './source.ts'
import { addressOf } from './threads.ts'
import { Countdown, endSaid } from './trial.tsx'
import { VERSION } from './version.ts'

/** The logo of whom an account is at, or the sign for an address. */
export function Face({ address }: { address: string }) {
  const own = ownerOf(address)?.provider === 'cloudflare'
  const maker = own ? 'Cloudflare' : makerOf(address)
  return maker ? <MakerLogo of={maker} size={20} /> : <Sign name="at-sign" />
}

const TABS: [Tab, string][] = [
  ['general', 'General'],
  ['view', 'View'],
  ['accounts', 'Accounts'],
  ['mail', 'Mail'],
  ['keys', 'Shortcuts'],
  ['ai', 'AI'],
  ['phone', 'Phone'],
]

/** What the next few lines are about. */
const Part = ({ children, note }: { children: ReactNode; note?: string }) => (
  <h3 className="topic">
    {children}
    {note && <small>{note}</small>}
  </h3>
)

/** Something secret to paste. Its button only comes once there is something to save. */
function Secret(props: {
  label: string
  hint: string
  busy: boolean
  save: (key: string) => unknown
  /** What its button says. */
  does?: string
  /** One can read it while it is typed. */
  plain?: boolean
}) {
  const [text, setText] = useState('')
  const ready = text.trim().length >= 8
  return (
    <form
      className="secret"
      onSubmit={(e) => {
        e.preventDefault()
        if (ready && !props.busy) props.save(text.trim())
      }}
    >
      <input
        type={props.plain ? 'text' : 'password'}
        className="input"
        spellCheck={false}
        maxLength={400}
        aria-label={props.label}
        placeholder={props.hint}
        autoComplete="off"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <button type="submit" data-on={ready || undefined} inert={!ready}>
        {props.busy ? 'Checking' : (props.does ?? 'Save')}
      </button>
    </form>
  )
}

/** The button for the way back is only there for so long. The key for it always works. */
const STAYS = 5000

/** The addresses that were made at Cloudflare. They come and go there, so no undo brings one back. */
const madeOf = ({ aliases = [] }: Owner) =>
  aliases.filter((one) => one.by).map((one) => one.address)
/** What one has decided about the accounts, without what the server says about them. */
const decided = (owners: Owner[]) =>
  JSON.stringify(
    owners.map((one) => ({
      ...one,
      state: 0,
      error: 0,
      aliases: 0,
      others: one.others.filter((it) => !madeOf(one).includes(it)),
    })),
  )
const differs = (name: keyof Settings, was: Settings, now: Settings) =>
  was[name] !== now[name] &&
  name !== 'news' &&
  (name !== 'owners' || decided(was.owners) !== decided(now.owners))
/** The accounts as one had them, with what is true about them today. */
const ownersBack = (was: Owner[], now: Owner[]) =>
  now.map((one) => {
    const old = was.find(({ address }) => address === one.address)
    if (!old) return one
    const typed = old.others.filter((it) => !madeOf(old).includes(it))
    const { state, error, aliases } = one
    return Object.assign({}, one, old, {
      state,
      error,
      aliases,
      others: [...new Set([...typed, ...madeOf(one)])],
    })
  })

/** Remembers how everything was, so each change can be taken back. What is typed in one go is one change. */
function useUndo() {
  const now = settings.use()
  const [past, setPast] = useState<Settings[]>([])
  const last = useRef({ now, names: '', at: 0 })
  const goes = useRef(false)
  /** Something has just changed. */
  const [just, setJust] = useState(0)
  useEffect(() => {
    if (!just) return
    const over = setTimeout(() => setJust(0), STAYS)
    return () => clearTimeout(over)
  }, [just])
  useEffect(() => {
    const was = last.current
    if (was.now === now) return
    const names = (Object.keys(now) as (keyof Settings)[])
      .filter((name) => differs(name, was.now, now))
      .join()
    const typing = !!document.activeElement?.matches('.dialog :is(input, textarea)')
    const same = typing && names === was.names && Date.now() - was.at < 1500
    // Only the server had something to say.
    if (!names && now.owners.length === was.now.owners.length) {
      last.current = { ...was, now }
      return
    }
    last.current = { now, names: goes.current ? '' : names, at: Date.now() }
    // An account that is gone can’t be brought back like this, one has to sign in again.
    if (now.owners.length !== was.now.owners.length) setPast([])
    else if (goes.current) goes.current = false
    else if (names && !same) setPast((all) => [...all.slice(-30), was.now])
    if (names) setJust(Date.now())
  }, [now])
  const undo = () => {
    const before = past.at(-1)
    if (!before) return
    goes.current = true
    setPast(past.slice(0, -1))
    settings.save({
      ...before,
      news: now.news,
      owners: ownersBack(before.owners, now.owners),
    })
  }
  return { undo: past.length ? undo : undefined, just: just > 0 && past.length > 0 }
}

type Page = {
  /** What is open below its line. Always only one, so the page stays short. */
  open: string | undefined
  turn: (name: string) => void
  /** Looking for the AI on this computer takes so long that one should hear about it. */
  slow: boolean
}

/** Everything one can decide, on six short pages. */
export function Prefs({ at, leave }: { at: { tab?: Tab; inside?: string }; leave: () => void }) {
  const [tab, setTab] = useState<Tab>(at.tab ?? 'general')
  const [open, setOpen] = useState(at.inside)
  const page = useRef<HTMLElement>(null)
  const way = useRef<'on' | 'back'>(undefined)
  /** The page that was here before, and how far it was scrolled. */
  const last = useRef<{ page: HTMLElement | null; top: number }>({ page: null, top: 0 })
  const { undo, just } = useUndo()
  const { ai, brain, keys, owners, license } = settings.use()
  const { state } = mind.use()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    setSlow(false)
    if (state !== 'looking') return
    const waits = setTimeout(() => setSlow(true), 900)
    return () => clearTimeout(waits)
  }, [state, brain])
  const { all: apps } = aiApps.use()
  useEffect(() => void source.lookApps?.().catch(() => {}), [])
  useLayoutEffect(() => {
    const { page: before, top } = last.current
    last.current = { page: page.current, top: 0 }
    if (!way.current) return
    page.current!.closest('.paper')!.scrollTop = 0
    if (before) before.style.top = `${page.current!.offsetTop - top}px`
    push(page.current!, way.current, before ?? undefined)
  }, [tab])
  useEffect(() => {
    if (!undo) return
    const key = (e: KeyboardEvent) => {
      if (nameOfKey(e) !== 'Ctrl Z' || isTyping(e)) return
      e.preventDefault()
      undo()
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [undo])
  const go = (next: Tab, inside?: string) => {
    const nth = (one: Tab) => TABS.findIndex(([name]) => name === one)
    if (next !== tab) {
      way.current = nth(next) < nth(tab) ? 'back' : 'on'
      last.current.top = page.current?.closest('.paper')?.scrollTop ?? 0
    }
    setTab(next)
    setOpen(inside)
  }
  // Somebody asks for another page while it is open.
  const [seen, setSeen] = useState(at)
  if (seen !== at) {
    setSeen(at)
    if (at.tab) go(at.tab, at.inside)
  }
  const now = { open, slow, turn: (name: string) => setOpen(open === name ? undefined : name) }
  const { update } = gate.use()
  return (
    <>
      <div className="paper-box prefs">
        <div className="paper-cut">
          <div className="paper">
            <header className="dialog-head">
              <h2>Settings</h2>
              <Track className="pages" aria-label="Pages">
                {TABS.map(([name, label]) => (
                  <button
                    key={name}
                    type="button"
                    className="tab"
                    aria-current={name === tab || undefined}
                    onClick={() => go(name)}
                  >
                    {label}
                  </button>
                ))}
              </Track>
              <button type="button" className="tab only-icon" aria-label="Close" onClick={leave}>
                <Sign name="close" size={16} />
              </button>
            </header>
            <Glides
              key={tab}
              box={page}
              className="page"
              of={[
                open,
                ai,
                brain,
                brain !== 'local' && keys[brain],
                state,
                slow,
                owners.length,
                !!license,
                apps.map((one) => one.id + (one.state === 'missing')),
              ].join()}
            >
              {tab === 'general' ? (
                <General {...now} />
              ) : tab === 'view' ? (
                <View {...now} />
              ) : tab === 'accounts' ? (
                <Accounts {...now} />
              ) : tab === 'mail' ? (
                <MailPage {...now} />
              ) : tab === 'keys' ? (
                <KeysPage />
              ) : tab === 'phone' ? (
                <PhonePage />
              ) : (
                <Ai {...now} />
              )}
            </Glides>
          </div>
          <PaperBlur />
        </div>
      </div>
      <footer className="dialog-base prefs-base">
        <button
          type="button"
          className="tab"
          onClick={() => {
            leave()
            desk.write('support')
          }}
        >
          <Sign name="help" size={16} />
          Support
        </button>
        <small>Keni Mail {VERSION}</small>
        {update && (
          <button type="button" className="tab" onClick={() => source.update?.()}>
            <Sign name="gift" size={16} />
            {update.label === 'Restart'
              ? `Restart for ${update.next}`
              : `${update.label} ${update.next}`}
          </button>
        )}
        <span className="grow" />
        <button
          type="button"
          className="pill prefs-undo"
          data-on={just || undefined}
          inert={!just}
          data-tip="Takes back your last change"
          data-key="Ctrl Z"
          onClick={undo}
        >
          <Sign name="undo" size={16} />
          Undo
        </button>
      </footer>
    </>
  )
}

function General({ open }: Page) {
  const now = settings.use()
  const license = useRef<HTMLElement>(null)
  useView(() => license.current, open === 'license')
  const [checks, setChecks] = useState(false)
  const [wrong, setWrong] = useState('')
  const more = () => {
    if (!source.moreComputers) return source.open(SHOP.checkout)
    setChecks(true)
    setWrong('')
    source
      .moreComputers(1)
      .catch((error: Error) => setWrong(error.message))
      .finally(() => setChecks(false))
  }
  // The website has sent one along.
  const { key: brought } = gate.use()
  useEffect(() => {
    if (!brought) return
    gate.save({ key: '' })
    use(brought)
  }, [brought])
  /** Some systems decide these themselves. Then there is nothing to turn on. */
  const flip = (name: 'links' | 'stay' | 'start', label: string, note?: string) =>
    now[name] !== null && (
      <Line label={label} {...(note && { note })}>
        <Switch label={label} on={now[name]} change={(on) => settings.save({ [name]: on })} />
      </Line>
    )
  const { trial } = gate.use()
  const use = (what: string) => {
    if (!source.license) {
      // Only its end is kept, that is enough to know which one it is.
      return settings.save({
        license: what && `•••• ${what.slice(-4)}`,
        seats: what && '1 of 2 computers',
      })
    }
    setChecks(true)
    setWrong('')
    source
      .license(what)
      .catch((error: Error) => setWrong(error.message))
      .finally(() => setChecks(false))
  }
  return (
    <>
      <Part>This computer</Part>
      {flip('links', 'Open email links with Keni Mail')}
      {flip('stay', 'Keep running when closed', 'So new mail still comes in')}
      {flip('start', 'Start with the computer')}
      <Part>New mail</Part>
      <Line label="Tell me about new mail" note="Newsletters never do, whatever you choose">
        <Choice
          label="Tell me about new mail"
          value={now.notify}
          of={[
            ['important', 'Important'],
            ['all', 'All'],
            ['none', 'Off'],
          ]}
          change={(notify) => settings.save({ notify })}
        />
      </Line>
      <Sounds />
      <Part>Your license</Part>
      <Glides box={license} of={[!!wrong, !!now.license, !!trial].join()}>
        {now.license
          ? [
              <Line key="key" label={`Key ${now.license}`} note={now.seats || 'Active'}>
                <button
                  type="button"
                  className="tab"
                  data-red
                  disabled={checks}
                  onClick={() => use('')}
                >
                  Remove from here
                </button>
                <button type="button" className="pill" disabled={checks} onClick={more}>
                  <Sign name="plus" size={14} />
                  Add a computer
                </button>
              </Line>,
              <Line key="more" label="Receipts and keys" note="On the page with your orders">
                <button
                  type="button"
                  className="pill"
                  onClick={() => source.open(`${SHOP.site}/portal`)}
                >
                  Open
                </button>
              </Line>,
            ]
          : [
              !!trial && (
                <Line key="trial" label="Free trial" note={`Ends on ${endSaid(trial)}`}>
                  <small>
                    <Countdown ends={trial} />
                  </small>
                </Line>
              ),
              <Line
                key="buy"
                label="Keep it for good"
                note={`${SHOP.price}, once. For you on two computers`}
              >
                <button
                  type="button"
                  className="pill"
                  data-main
                  data-blue
                  onClick={() => source.open(SHOP.checkout)}
                >
                  Buy now
                </button>
              </Line>,
              <Line
                key="use"
                label="You have a key already"
                note={
                  <button
                    type="button"
                    className="link"
                    onClick={() => source.open(`${SHOP.site}/portal`)}
                  >
                    I lost it
                  </button>
                }
              >
                <Secret
                  label="License key"
                  hint="KENI-…"
                  does="Use it"
                  plain
                  busy={checks}
                  save={use}
                />
              </Line>,
            ]}
        {wrong && (
          <p key="wrong" className="help license-wrong" data-bad role="alert">
            {wrong}
          </p>
        )}
      </Glides>
    </>
  )
}

const LOUD = [
  ['all', 'All'],
  ['only', 'Only some'],
  ['except', 'All but some'],
  ['off', 'Off'],
] as const

/** What could be typed there. Only its first word rolls over to the other one, the rest moves up to it. */
function Hint({ not }: { not: boolean }) {
  const hear = useRef<HTMLSpanElement>(null)
  const silent = useRef<HTMLSpanElement>(null)
  const rest = useRef<HTMLSpanElement>(null)
  const was = useRef(not)
  useLayoutEffect(() => {
    if (was.current === not) return
    was.current = not
    if (still()) return
    const wider = parseFloat(getComputedStyle(hear.current!).width)
    const far = wider - parseFloat(getComputedStyle(silent.current!).width)
    // Added to one that still runs, so switching back halfway doesn't make it jump.
    rest.current!.animate(
      { translate: [`${not ? far : -far}px 0`, '0 0'] },
      { ...ROLL, composite: 'add' },
    )
  }, [not])
  return (
    <span className="who-hint" data-not={not || undefined} aria-hidden>
      <span ref={hear}>Hear</span>
      <span ref={silent}>Not</span>
      <span ref={rest}>ida@mail.com or @shop.com</span>
    </span>
  )
}

/** Which mail one wants to hear: all of it, only from some, or all but theirs. */
function Sounds() {
  const { sound, loud, owners } = settings.use()
  const { how, who } = loud
  const [text, setText] = useState('')
  const some = sound && how !== 'all'
  const put = (list: string[]) => settings.save({ loud: { how, who: list } })
  const add = (one: string) => {
    const name = one.trim().toLowerCase().replace(/[,;]$/, '')
    if (!/^[^\s@]*@[^\s@]+\.[^\s@]+$/.test(name)) return
    if (!who.includes(name)) put([...who, name])
    setText('')
  }
  const mine = owners.map(({ address }) => address).filter((one) => !who.includes(one))
  return (
    <Glides of={some}>
      <Line label="With a sound">
        <button type="button" className="tab" onClick={() => desk.test()}>
          Try it
        </button>
        <Choice
          label="With a sound"
          value={sound ? how : 'off'}
          of={LOUD}
          change={(next) =>
            settings.save(
              next === 'off' ? { sound: false } : { sound: true, loud: { how: next, who } },
            )
          }
        />
      </Line>
      {some && (
        <form
          key="who"
          className="inside"
          onSubmit={(e) => {
            e.preventDefault()
            add(text)
          }}
        >
          <Glides className="chips" of={who.join()}>
            {who.map((one) => (
              <span key={one} className="chip">
                {one}
                <button
                  type="button"
                  aria-label={`Remove ${one}`}
                  onClick={() => put(who.filter((it) => it !== one))}
                >
                  <Sign name="close" size={12} />
                </button>
              </span>
            ))}
            <div key="new" className="who-new">
              <input
                className="input"
                aria-label={how === 'only' ? 'Who makes a sound' : 'Who stays silent'}
                aria-placeholder="ida@mail.com or @shop.com"
                spellCheck={false}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onBlur={() => add(text)}
              />
              {!text && <Hint not={how === 'except'} />}
            </div>
          </Glides>
          {mine.length > 0 && (
            <div className="deeds">
              <span className="help">Everything to</span>
              {mine.map((one) => (
                <button key={one} type="button" className="pill" onClick={() => add(one)}>
                  <Sign name="plus" size={14} />
                  {one}
                </button>
              ))}
            </div>
          )}
        </form>
      )}
    </Glides>
  )
}

/** As much of a mail as somebody wants to see before it is open. */
export const brief = (text: string, preview: 'off' | 'short' | 'long') =>
  preview === 'off'
    ? ''
    : preview === 'long' || text.length <= 44
      ? text
      : `${text.slice(0, 44).replace(/\s+\S*$/, '')}…`

/** A few mails that show right away what is chosen below them. */
function Sample() {
  const { headings, preview, senders, attached } = settings.use()
  // Your own ones, and if there is one with a file, that comes along.
  const { all } = post.use()
  const mails = useMemo(() => {
    const mine = all.filter(({ place }) => place === 'inbox')
    const some = [
      mine.find((mail) => siteOf(mail)),
      mine.find(({ kind }) => kind === 'important'),
      mine.find(({ files }) => files.length === 1),
      ...mine,
    ].filter((one) => !!one)
    return [...new Set(some)].slice(0, 3)
  }, [all.length])
  return (
    <Glides className="sample" aria-hidden of={headings}>
      {headings && <b>Today</b>}
      {mails.map((mail) => {
        const site = siteOf(mail)
        const words = brief(mail.text, preview)
        return (
          <p key={mail.id}>
            <span>{hasLogo(site) ? <Logo site={site} size={16} /> : <i />}</span>
            <b key={senders}>{senders === 'name' ? mail.who : addressOf(mail)}</b>
            <span>
              {mail.subject}
              {words && <small key={preview}>{words}</small>}
            </span>
            {attached && mail.files[0] && (
              <small>
                <Sign name="files" size={12} />
                {mail.files[0]}
              </small>
            )}
          </p>
        )
      })}
    </Glides>
  )
}

type Shown = 'headings' | 'logos' | 'attached' | 'top' | 'related'

/** Everything one can leave out. */
function View({ open }: Page) {
  const now = settings.use()
  const turn = (name: Shown, label: string) => (
    <Line label={label}>
      <Switch label={label} on={now[name]} change={(on) => settings.save({ [name]: on })} />
    </Line>
  )
  return (
    <>
      <Sample />
      <Part>Colors</Part>
      <Line
        label="Light or dark"
        note={now.theme === 'system' && 'Changes together with your computer'}
      >
        <Choice
          label="Light or dark"
          value={now.theme}
          of={[
            ['light', 'Light'],
            ['dark', 'Dark'],
            ['system', 'Automatic'],
          ]}
          change={(theme) => settings.save({ theme })}
        />
      </Line>
      <Part>In the list</Part>
      <Line label="Preview of the text">
        <Choice
          label="Preview of the text"
          value={now.preview}
          of={[
            ['off', 'Off'],
            ['short', 'Short'],
            ['long', 'Long'],
          ]}
          change={(preview) => settings.save({ preview })}
        />
      </Line>
      <Line label="Senders">
        <Choice
          label="Senders"
          value={now.senders}
          of={[
            ['name', 'Names'],
            ['address', 'Addresses'],
          ]}
          change={(senders) => settings.save({ senders })}
        />
      </Line>
      {turn('headings', 'Headings like Today')}
      {turn('logos', 'Logos')}
      {turn('attached', 'Names of files')}
      <Part>Mailboxes</Part>
      <Line label="Where they are">
        <Choice
          label="Where the mailboxes are"
          value={now.layout}
          of={[
            ['top', 'On top'],
            ['side', 'On the side'],
          ]}
          change={(layout) => settings.save({ layout })}
        />
      </Line>
      <RowPane show={open === 'row'} />
      <Line label="Numbers next to them">
        <Choice
          label="Numbers next to them"
          value={now.numbers}
          of={[
            ['off', 'Off'],
            ['few', 'Important'],
            ['all', 'All'],
          ]}
          change={(numbers) => settings.save({ numbers })}
        />
      </Line>
      <Part>Around it</Part>
      {turn('top', 'Accounts on top')}
      {turn('related', 'More from the sender, below a mail')}
    </>
  )
}

const STATES = {
  connecting: 'Connecting',
  syncing: 'Getting mail',
  ready: 'Up to date',
  offline: 'Can’t be reached',
  auth: 'Sign in again',
}

function Accounts({ open, turn }: Page) {
  const { owners } = settings.use()
  return (
    <>
      {owners.length > 0 && <Part>Your accounts</Part>}
      {owners.flatMap(({ address, away, aliases = [], state = 'ready' }) => [
        <Way
          key={address}
          first={<Face address={address} />}
          label={address}
          note={away.on && state === 'ready' ? 'Out of office' : STATES[state]}
          open={open === address}
          of={away.on}
          turn={() => turn(address)}
        >
          {state === 'auth' && <Again address={address} />}
          <OwnerPane address={address} last={owners.length === 1 && !source.live} />
        </Way>,
        ...aliases
          .filter((one) => one.by)
          .map(({ address: its, by }) => (
            <Way
              key={its}
              first={<MakerLogo of="Cloudflare" size={20} />}
              label={its}
              note={by === 'cloudflare' ? 'Gets and sends mail' : 'Only gets mail'}
              open={open === its}
              turn={() => turn(its)}
            >
              <Line label="Get mail" note={`It’s kept in ${address}`}>
                <span className="pref-value">Always on</span>
              </Line>
              {source.accounts?.sends && (
                <Sending owner={address} address={its} on={by === 'cloudflare'} />
              )}
              <AddressDeeds owner={address} address={its} />
            </Way>
          )),
      ])}
      <Part key="more">Add another one</Part>
      <button
        type="button"
        className="pref way"
        onClick={() => ui.save({ panel: { name: 'add', back: true } })}
      >
        <Sign name="plus" />
        <span className="pref-text">Add account</span>
      </button>
      <button
        type="button"
        className="pref way"
        onClick={() => ui.save({ panel: { name: 'add', step: 'new', back: true } })}
      >
        <Sign name="globe" />
        <span className="pref-text">Make an address on your own domain</span>
      </button>
    </>
  )
}

/** The server doesn't take the password anymore. */
function Again({ address }: { address: string }) {
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState(ownerOf(address)?.error ?? '')
  return (
    <form
      className="inside-in"
      onSubmit={(e) => {
        e.preventDefault()
        setBusy(true)
        setWrong('')
        source.accounts
          ?.password(address, password)
          .then(
            () => setPassword(''),
            (error: Error) => setWrong(error.message),
          )
          .finally(() => setBusy(false))
      }}
    >
      <Field
        label={ownerOf(address)?.provider === 'cloudflare' ? 'New Cloudflare key' : 'New password'}
      >
        <input
          type="password"
          className="input"
          autoComplete="off"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </Field>
      {wrong && (
        <p className="help" data-bad role="alert">
          {wrong}
        </p>
      )}
      <div className="deeds">
        <button type="submit" className="pill" data-main disabled={!password || busy}>
          {busy ? 'Signing in' : 'Sign in'}
        </button>
      </div>
    </form>
  )
}

/** An address Keni has made at Cloudflare. It always gets mail, and with their paid plan it can send too. */
function Sending(props: { owner: string; address: string; on: boolean }) {
  const { owner, address, on } = props
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState('')
  const turn = (next: boolean) => {
    if (busy) return
    setBusy(true)
    setWrong('')
    source.accounts!.sends!(owner, address, next)
      .catch((error: Error) => setWrong(error.message))
      .finally(() => setBusy(false))
  }
  return (
    <Line
      label="Send mail"
      note={
        wrong ||
        (on
          ? `You can pick ${address} when you write`
          : 'For this Cloudflare wants its paid plan, $5 a month')
      }
    >
      <Switch label={`Write from ${address}`} on={on} change={turn} />
    </Line>
  )
}

/** Goes to the mail of an address one has made, or takes it away after a question. */
function AddressDeeds({ owner, address }: { owner: string; address: string }) {
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState('')
  const drop = source.accounts?.drop
  return (
    <>
      <div className="deeds">
        {sure ? (
          <>
            <button
              type="button"
              className="pill"
              data-red
              disabled={busy}
              // The second click of a double click is not an answer.
              onClick={(e) => {
                if (e.detail > 1) return
                setBusy(true)
                setWrong('')
                drop!(owner, address)
                  .then(() => desk.say({ text: `${address} is deleted`, icon: 'trash' }))
                  .catch((error: Error) => {
                    setWrong(error.message)
                    setBusy(false)
                  })
              }}
            >
              {busy ? 'Deleting' : 'Yes, delete it'}
            </button>
            <button type="button" className="tab" disabled={busy} onClick={() => setSure(false)}>
              Keep it
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="pill"
              onClick={() => {
                ui.save({ panel: undefined })
                desk.account(address)
              }}
            >
              Go to its mail
            </button>
            {source.accounts?.makeOwn && (
              <button
                type="button"
                className="tab"
                onClick={() =>
                  ui.save({ panel: { name: 'add', step: 'new', address, back: true } })
                }
              >
                Give it its own mailbox
              </button>
            )}
            {drop && (
              <button type="button" className="tab" data-red onClick={() => setSure(true)}>
                Delete address
              </button>
            )}
          </>
        )}
      </div>
      {(sure || wrong) && (
        <p className="help" data-bad={!!wrong || undefined} role="status">
          {wrong ||
            `New mail to ${address} then goes back to whoever wrote it. What you already have stays.`}
        </p>
      )}
    </>
  )
}

/** Deletes a mailbox at Cloudflare for good. */
function Clear({ address }: { address: string }) {
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [wrong, setWrong] = useState('')
  return (
    <>
      <div className="deeds">
        {sure ? (
          <>
            <button
              type="button"
              className="pill"
              data-red
              disabled={busy}
              // The second click of a double click is not an answer.
              onClick={(e) => {
                if (e.detail > 1) return
                setBusy(true)
                setWrong('')
                source.accounts!.dropOwn!(address)
                  .then(() =>
                    desk.say({ text: `${address} and its mail are deleted`, icon: 'trash' }),
                  )
                  .catch((error: Error) => {
                    setWrong(error.message)
                    setBusy(false)
                  })
              }}
            >
              {busy ? 'Deleting' : 'Yes, delete all of it'}
            </button>
            <button type="button" className="tab" disabled={busy} onClick={() => setSure(false)}>
              Keep it
            </button>
          </>
        ) : (
          <button type="button" className="tab" data-red onClick={() => setSure(true)}>
            Delete mailbox at Cloudflare
          </button>
        )}
      </div>
      {(sure || wrong) && (
        <p className="help" data-bad={!!wrong || undefined} role="status">
          {wrong ||
            'This deletes every mail in it, and nobody can bring them back. New mail then goes back to whoever wrote it.'}
        </p>
      )}
    </>
  )
}

function OwnerPane({ address, last }: { address: string; last: boolean }) {
  const one = ownerOf(address)
  const [sure, setSure] = useState(false)
  if (!one) return null
  const { away } = one
  // The ones Keni has made have a line of their own, and can't be taken out by accident here.
  const made = (one.aliases ?? []).filter((it) => it.by).map((it) => it.address)
  const typed = one.others.filter((it) => !made.includes(it))
  return (
    <>
      <Field label="Your name">
        <input
          className="input"
          value={one.name}
          placeholder="Shown on mail you send"
          onChange={(e) => saveOwner(address, { name: e.target.value })}
        />
      </Field>
      <Field label="Signature">
        <textarea
          className="input"
          rows={2}
          value={one.signature}
          placeholder={'Your name\nyour-site.com'}
          onChange={(e) => saveOwner(address, { signature: e.target.value })}
        />
      </Field>
      <Field label="Other addresses">
        <input
          className="input"
          spellCheck={false}
          key={typed.join()}
          defaultValue={typed.join(', ')}
          placeholder={`info@${address.split('@')[1]}`}
          onBlur={(e) =>
            saveOwner(address, {
              others: [
                ...made,
                ...e.target.value.split(/[\s,;]+/).filter((it) => it.includes('@')),
              ],
            })
          }
        />
      </Field>
      <Line
        label="Out of office"
        note={away.on && 'Everyone who writes to you gets this once, newsletters don’t'}
      >
        <Switch
          label="Out of office"
          on={away.on}
          change={(on) => saveOwner(address, { away: { ...away, on } })}
        />
      </Line>
      {away.on && (
        <Field label="Answer">
          <textarea
            className="input"
            value={away.text}
            onChange={(e) => saveOwner(address, { away: { ...away, text: e.target.value } })}
          />
        </Field>
      )}
      {away.on && (
        <Field label="Last day">
          <input
            type="date"
            className="input"
            value={away.until}
            onChange={(e) => saveOwner(address, { away: { ...away, until: e.target.value } })}
          />
        </Field>
      )}
      {!last && (
        <div className="deeds">
          {sure ? (
            <>
              <span className="help">Your mail stays online, only this app forgets it.</span>
              <button type="button" className="tab" onClick={() => setSure(false)}>
                Keep it
              </button>
              <button
                type="button"
                className="pill"
                data-red
                onClick={() =>
                  settings.save({
                    owners: settings.get().owners.filter((it) => it.address !== address),
                  })
                }
              >
                Remove
              </button>
            </>
          ) : (
            <button type="button" className="tab" data-red onClick={() => setSure(true)}>
              Remove account
            </button>
          )}
        </div>
      )}
      {one.provider === 'cloudflare' && source.accounts?.dropOwn && <Clear address={address} />}
    </>
  )
}

function MailPage({ open, turn }: Page) {
  const now = settings.use()
  const { labels, folders, templates, rules, blocked } = now
  const way = (name: string, label: string, note: number, of: unknown, children: ReactNode) => (
    <Way label={label} note={note || ''} open={open === name} of={of} turn={() => turn(name)}>
      {children}
    </Way>
  )
  return (
    <>
      <Part>Mail you get</Part>
      <Line label="Load pictures" note="Senders can tell when you do">
        <Switch
          label="Load pictures"
          on={now.pictures}
          change={(pictures) => settings.save({ pictures })}
        />
      </Line>
      <Line label="Obvious spam">
        <Choice
          label="Obvious spam"
          value={now.spam}
          of={[
            ['move', 'Move to Spam'],
            ['warn', 'Only warn'],
            ['off', 'Ignore'],
          ]}
          change={(spam) => settings.save({ spam })}
        />
      </Line>
      <Part>Mail you write</Part>
      <Line label="Take back sent mail">
        <Choice
          label="Take back sent mail"
          value={now.undo}
          of={[
            [0, 'Off'],
            [6, '6 s'],
            [15, '15 s'],
            [30, '30 s'],
          ]}
          change={(undo) => settings.save({ undo })}
        />
      </Line>
      <Line label="Remind me if nobody answers">
        <Choice
          label="Remind me if nobody answers"
          value={now.follow}
          of={[
            [0, 'Off'],
            [2, '2 days'],
            [3, '3 days'],
            [7, '7 days'],
          ]}
          change={(follow) => settings.save({ follow })}
        />
      </Line>
      {way('templates', 'Templates', templates.length, templates.length, <Templates />)}
      <Part>Keep it tidy</Part>
      {way(
        'labels',
        'Labels',
        labels.length,
        labels.length,
        <Names
          list={labels}
          word="label"
          save={(list) => settings.save({ labels: list })}
          fresh={() => ({
            id: nextId(labels),
            kind: '',
            name: '',
            color: 'blue',
            about: '',
            on: true,
          })}
        />,
      )}
      {way(
        'folders',
        'Folders',
        folders.length,
        folders.length,
        <Names
          list={folders}
          word="folder"
          save={(list) => settings.save({ folders: list })}
          fresh={() => ({ id: nextId(folders), name: '', color: '' })}
        />,
      )}
      {way(
        'rules',
        'Rules and blocked senders',
        rules.length + blocked.length,
        `${rules.length} ${blocked.length}`,
        <Rules />,
      )}
    </>
  )
}

/** Things that only have a name and a color, and labels an icon too. */
function Names<T extends { id: number; name: string; color: Color; icon?: string }>(props: {
  list: T[]
  word: string
  fresh: () => T
  save: (list: T[]) => void
}) {
  const { list, word, save } = props
  const [menu, setMenu] = useState<{ at: At; id: number }>()
  const box = useRef<HTMLElement>(null)
  const change = (id: number, patch: Partial<T>) =>
    save(list.map((one) => (one.id === id ? { ...one, ...patch } : one)))
  return (
    <>
      <Glides box={box} className="names" of={list.length}>
        {list.map(({ id, name, color, icon }) => (
          <div key={id} className="name">
            <button
              type="button"
              className="hue"
              aria-label={`Look of ${name || `the new ${word}`}`}
              onClick={(e) => setMenu({ at: atButton(e.currentTarget), id })}
            >
              <Mark color={color} {...(icon && { icon })} />
            </button>
            <input
              className="input"
              aria-label="Name"
              value={name}
              placeholder={`Name of the ${word}`}
              onChange={(e) => change(id, { name: e.target.value } as Partial<T>)}
            />
            <button
              type="button"
              className="tab only-icon"
              aria-label={`Delete ${name}`}
              onClick={() => save(list.filter((one) => one.id !== id))}
            >
              <Sign name="close" size={14} />
            </button>
          </div>
        ))}
      </Glides>
      <div className="deeds">
        <button
          type="button"
          className="tab"
          onClick={() => {
            save([...list, props.fresh()])
            requestAnimationFrame(() =>
              Array.from(box.current?.querySelectorAll('input') ?? [])
                .at(-1)
                ?.focus(),
            )
          }}
        >
          <Sign name="plus" size={16} />
          New {word}
        </button>
      </div>
      {menu && (
        <Menu
          label="Look"
          at={menu.at}
          content={{
            title: word === 'label' ? 'Color and icon' : 'Color',
            wide: 268,
            sheet: [],
            body: () => {
              const one = list.find(({ id }) => id === menu.id)
              return (
                one && (
                  <Looks
                    color={one.color}
                    {...(one.icon && { icon: one.icon })}
                    icons={word === 'label'}
                    change={(patch) => change(menu.id, patch as Partial<T>)}
                  />
                )
              )
            },
          }}
          onClose={() => setMenu(undefined)}
        />
      )}
    </>
  )
}

/** One line for each. A click opens it right there. */
function Templates() {
  const { templates } = settings.use()
  const [open, setOpen] = useState<number>()
  const box = useRef<HTMLElement>(null)
  useView(() => box.current?.querySelector('.draws'), open)
  const change = (id: number, patch: { name?: string; text?: string }) =>
    settings.save({
      templates: templates.map((one) => (one.id === id ? { ...one, ...patch } : one)),
    })
  return (
    <>
      <Glides box={box} className="names" of={`${open} ${templates.length}`}>
        {templates.map(({ id, name, text }) =>
          open === id ? (
            <div key={`${id} open`} className="draws">
              <input
                className="input"
                aria-label="Name"
                placeholder="Name of the template"
                autoFocus={!name}
                value={name}
                onChange={(e) => change(id, { name: e.target.value })}
              />
              <textarea
                className="input"
                aria-label="Text"
                placeholder="What it says. {name} becomes the first name of who gets it"
                value={text}
                onChange={(e) => change(id, { text: e.target.value })}
              />
              <div className="deeds">
                <button type="button" className="pill" onClick={() => setOpen(undefined)}>
                  Done
                </button>
                <button
                  type="button"
                  className="tab"
                  data-red
                  onClick={() =>
                    settings.save({ templates: templates.filter((one) => one.id !== id) })
                  }
                >
                  Delete
                </button>
              </div>
            </div>
          ) : (
            <button key={id} type="button" className="name name-line" onClick={() => setOpen(id)}>
              <b>{name || 'No name'}</b>
              <span>{text || 'Nothing in it yet'}</span>
            </button>
          ),
        )}
      </Glides>
      <div className="deeds">
        <button
          type="button"
          className="tab"
          onClick={() => {
            const id = nextId(templates)
            settings.save({ templates: [...templates, { id, name: '', text: '' }] })
            setOpen(id)
          }}
        >
          <Sign name="plus" size={16} />
          New template
        </button>
      </div>
    </>
  )
}

const BLANK: Rule = {
  id: 0,
  on: true,
  from: '',
  subject: '',
  to: '',
  label: 0,
  star: false,
  read: false,
}

/** Somebody already knows who the next rule is about. */
export const rule = { from: '' }

function Rules() {
  const { rules, blocked, labels, folders } = settings.use()
  const [draft, setDraft] = useState<Rule | undefined>(() => {
    const { from } = rule
    rule.from = ''
    return from ? { ...BLANK, from } : undefined
  })
  const box = useRef<HTMLElement>(null)
  useView(() => box.current?.querySelector('.draws'), !!draft)
  const change = (patch: Partial<Rule>) => setDraft((old) => old && { ...old, ...patch })
  const places: Item[] = [
    '',
    'Important',
    'News',
    'Notifications',
    'Other',
    ...folders.map(({ name }) => name).filter(Boolean),
    'Archive',
    'Trash',
  ].map((to) => ({
    label: to || 'Leave it there',
    ...(to === draft?.to && { on: true }),
    run: () => change({ to }),
  }))
  const ready =
    draft &&
    (draft.from.trim() || draft.subject.trim()) &&
    (draft.to || draft.label || draft.star || draft.read)
  return (
    <Glides box={box} className="inside-in" of={`${!!draft} ${!!rules.length} ${!!blocked.length}`}>
      {rules.length > 0 && (
        <Glides key="rules" className="names" of={rules.length}>
          {rules.map((one) => (
            <div key={one.id} className="name">
              <p data-off={!one.on || undefined}>
                {aboutRule(one)}
                <small>{doesRule(one)}</small>
              </p>
              <Switch
                label={aboutRule(one)}
                on={one.on}
                change={(on) =>
                  settings.save({
                    rules: rules.map((it) => (it.id === one.id ? { ...it, on } : it)),
                  })
                }
              />
              <button
                type="button"
                className="tab only-icon"
                aria-label={`Delete: ${aboutRule(one)}`}
                onClick={() => settings.save({ rules: rules.filter((it) => it.id !== one.id) })}
              >
                <Sign name="close" size={14} />
              </button>
            </div>
          ))}
        </Glides>
      )}
      {draft ? (
        <div key="draft" className="draws">
          <Field label="Mail from">
            <input
              className="input"
              spellCheck={false}
              value={draft.from}
              placeholder="ida@example.com, @shop.com"
              onChange={(e) => change({ from: e.target.value })}
            />
          </Field>
          <Field label="Subject has">
            <input
              className="input"
              value={draft.subject}
              placeholder="invoice, receipt"
              onChange={(e) => change({ subject: e.target.value })}
            />
          </Field>
          <Line label="Move it to">
            <Pick
              label="Move it to"
              now={draft.to || 'Leave it there'}
              content={{ sheet: places }}
            />
          </Line>
          <Line label="Label">
            <Pick
              label="Label"
              now={labels.find((one) => one.id === draft.label)?.name ?? 'As usual'}
              content={{
                sheet: [
                  { label: 'As usual', run: () => change({ label: 0 }) },
                  ...labels.map((one) => ({
                    label: one.name,
                    color: one.color,
                    ...(one.id === draft.label && { on: true }),
                    run: () => change({ label: one.id }),
                  })),
                ],
              }}
            />
          </Line>
          <Line label="Star it">
            <Switch label="Star it" on={draft.star} change={(star) => change({ star })} />
          </Line>
          <Line label="Mark it as read">
            <Switch label="Mark it as read" on={draft.read} change={(read) => change({ read })} />
          </Line>
          <div className="deeds">
            <button
              type="button"
              className="pill"
              data-main
              disabled={!ready}
              onClick={() => {
                const next = { ...draft, id: nextId(rules) }
                settings.save({ rules: [...rules, next] })
                setDraft(undefined)
                // What is there already gets sorted too. In the app the engine does that.
                const some = desk.all().filter((mail) => fitsRule(next, mail))
                if (some.length && !source.live)
                  desk.set(
                    some.map(({ id }) => id),
                    patchOf(next),
                    'sorted',
                  )
              }}
            >
              Create rule
            </button>
            <button type="button" className="tab" onClick={() => setDraft(undefined)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <div key="new" className="deeds">
          <button type="button" className="tab" onClick={() => setDraft(BLANK)}>
            <Sign name="plus" size={16} />
            New rule
          </button>
          {!rules.length && (
            <span className="help">Rules sort new mail, like every invoice into one folder.</span>
          )}
        </div>
      )}
      {blocked.length > 0 && (
        <Glides key="blocked" className="names" of={blocked.length}>
          {blocked.map((who) => (
            <div key={who} className="name">
              <p>
                {who}
                <small>Blocked, goes to Spam</small>
              </p>
              <button
                type="button"
                className="tab"
                onClick={() => settings.save({ blocked: blocked.filter((one) => one !== who) })}
              >
                Unblock
              </button>
            </div>
          ))}
        </Glides>
      )}
    </Glides>
  )
}

const ABILITIES: [Ability, string][] = [
  ['read', 'Read and search'],
  ['sort', 'Sort and snooze'],
  ['write', 'Write drafts'],
  ['send', 'Send mail'],
  ['delete', 'Delete mail'],
]
const LEVELS: [Allow, string][] = [
  ['off', 'Off'],
  ['ask', 'Ask'],
  ['on', 'Allow'],
]
export const BRAINS: [Brain, string][] = [
  ['local', 'This computer'],
  ['claude', 'Claude'],
  ['openai', 'ChatGPT'],
]

/** Every model of who answers, with a word about it. */
export const modelsOf = (brain: Brain) =>
  brain === 'local'
    ? source.live
      ? mind.get().models.map(({ name, size }) => ({
          name,
          title: (MODELS.find((one) => one.name === name)?.title ?? name) as string,
          note: `${(size / 1e9).toFixed(1)} GB`,
        }))
      : MODELS.map(({ title, size }) => ({
          name: title as string,
          title: title as string,
          note: `${(size / 1e9).toFixed(1)} GB`,
        }))
    : CLOUDS[brain].models
export const modelNow = () => {
  const { brain, model } = settings.get()
  const all = modelsOf(brain)
  const now = source.live && brain === 'local' ? mind.get().model : model[brain]
  return all.find(({ name }) => name === now)?.title ?? (now || 'No model yet')
}
export const pickModel = (name: string) => {
  const { brain, model } = settings.get()
  settings.save({ model: { ...model, [brain]: name } })
}

const Allowed = ({ open, turn }: Page) => {
  const { may } = settings.use()
  return (
    <Way
      label="What it may do"
      note="Here and in other apps"
      open={open === 'may'}
      turn={() => turn('may')}
    >
      {ABILITIES.map(([name, label]) => (
        <Line key={name} label={label} note={name === 'delete' && 'For good always asks you'}>
          <Choice
            label={label}
            value={may[name]}
            of={name === 'read' ? LEVELS.filter(([one]) => one !== 'ask') : LEVELS}
            change={(level) => settings.save({ may: { ...may, [name]: level } })}
          />
        </Line>
      ))}
    </Way>
  )
}

function Ai(page: Page) {
  const { open, turn, slow } = page
  const now = settings.use()
  const { ai, brain, keys } = now
  const [checks, setChecks] = useState(false)
  const [wrong, setWrong] = useState('')
  mind.use()
  const { all: apps } = aiApps.use()
  const cloud = brain === 'local' ? undefined : CLOUDS[brain]
  const asksKey = cloud && !keys[brain as 'claude']
  const ready = useThinks()
  const use = (
    <Line key="use" label="Use AI" note="Off means there is no AI anywhere in the app">
      <Switch label="Use AI" on={ai} change={(on) => settings.save({ ai: on })} />
    </Line>
  )
  if (!ai) return use
  return (
    <>
      {use}
      <Allowed key="may" {...page} />
      <Part key="here">In Keni Mail</Part>
      <Line
        key="who"
        label="Who answers"
        note={
          cloud
            ? `What you ask about goes to ${cloud.company}`
            : 'Runs with Ollama, your mail stays here'
        }
      >
        <Choice
          label="Who answers"
          value={brain}
          of={BRAINS}
          change={(next) => {
            settings.save({ brain: next })
            setWrong('')
          }}
        />
      </Line>
      {asksKey ? (
        <Line
          key={`key ${brain}`}
          label={`Your key from ${cloud.company}`}
          note={wrong || 'You only pay for what you use'}
        >
          <Secret
            label="Key"
            hint="Paste it here"
            busy={checks}
            save={(key) => {
              if (!source.key) return settings.save({ keys: { ...keys, [brain]: true } })
              setChecks(true)
              setWrong('')
              return source
                .key(brain as 'claude', key)
                .catch((error: Error) => setWrong(error.message))
                .finally(() => setChecks(false))
            }}
          />
        </Line>
      ) : !cloud && mind.get().state !== 'ready' ? (
        // What stands there only for a moment would just flash.
        (mind.get().state !== 'looking' || slow) && <Setup key={`setup ${mind.get().state}`} />
      ) : (
        <Line key="model" label="Model">
          <Pick
            label="Model"
            now={modelNow()}
            content={{
              sheet: modelsOf(brain).map(({ name, title, note }) => ({
                label: title,
                hint: note,
                ...(name === now.model[brain] && { on: true }),
                run: () => pickModel(name),
              })),
              ...(cloud && {
                base: [
                  {
                    label: 'Remove the key',
                    icon: 'remove',
                    run: () =>
                      source.key
                        ? void source.key(brain as 'claude', '')
                        : settings.save({ keys: { ...keys, [brain]: false } }),
                  },
                ],
              }),
            }}
          />
        </Line>
      )}
      {asksKey && (
        <div key={`guide ${brain}`} className="inside">
          <Guide
            title="How to get one"
            of={[
              [`Sign in at ${cloud.company} and open API keys.`, 'Open it', cloud.keys],
              'Make a new key and call it “Keni Mail”. The first time you also have to add a few dollars there.',
              'Copy the key and paste it above. It is only kept on this computer.',
            ]}
          />
        </div>
      )}
      {ready && (
        <Line
          key="sorts"
          label="Sort new mail with AI"
          note={
            cloud ? `Then every new mail goes to ${cloud.company}` : 'It never leaves this computer'
          }
        >
          <Switch
            label="Sort new mail with AI"
            on={now.sorts}
            change={(sorts) => settings.save({ sorts })}
          />
        </Line>
      )}
      {ready && (
        <Way
          key="servers"
          label="Other tools it can use"
          note={now.servers.length || 'MCP servers'}
          open={open === 'servers'}
          turn={() => turn('servers')}
        >
          <Servers />
        </Way>
      )}
      <Part
        key="there"
        note="Ask Claude about your mail, or let it sort and write drafts. It works over MCP with the plan you already have, without a key."
      >
        In Claude and other AI apps
      </Part>
      {apps
        .filter(({ id, state }) => id === 'claude' || state !== 'missing')
        .map((one) => (
          <AppLine key={one.id} app={one} />
        ))}
      <Line
        key="code"
        first={<AppFace of="claude" />}
        label="Claude Code"
        note="Copy the command and paste it into a terminal"
      >
        <CopyFor which="code">Copy command</CopyFor>
      </Line>
      <Line
        key="other"
        first={<AppFace of="other" />}
        label="Any other app with MCP"
        note="Copy the setup and paste it into its MCP settings"
      >
        <CopyFor which="other">Copy setup</CopyFor>
      </Line>
    </>
  )
}

const FACES: Record<string, SignName> = {
  claude: 'claude',
  codex: 'openai',
  cursor: 'cursor',
  gemini: 'gemini',
  vscode: 'code',
  other: 'window',
}
const AppFace = ({ of }: { of: string }) => (
  <span className="app-face" data-app={of} aria-hidden>
    <Sign name={FACES[of] ?? 'window'} size={18} />
  </span>
)

const CopyFor = ({ which, children }: { which: 'code' | 'other'; children: ReactNode }) => (
  <button
    type="button"
    className="pill"
    onClick={() =>
      source.apps
        ? source.apps(which)
        : desk.say({ text: 'This works in the app, not on this page' })
    }
  >
    <Sign name="copy" size={15} />
    {children}
  </button>
)

/** An AI app on this computer. One click and it can use the mail, as far as it is allowed to. */
function AppLine({ app }: { app: AiAppInfo }) {
  const { id, name, state, live } = app
  const [busy, setBusy] = useState(false)
  const [says, setSays] = useState('')
  const turn = (on: boolean) => {
    setBusy(true)
    setSays('')
    source
      .connectApp?.(id, on)
      .then(
        () =>
          on && setSays(`Connected. Quit ${name} and open it again, then ask it about your mail`),
        (error: Error) => setSays(error.message),
      )
      .finally(() => setBusy(false))
  }
  return (
    <Line
      first={<AppFace of={id} />}
      label={name}
      note={
        live
          ? 'Uses your mail right now'
          : says ||
            (state === 'yes'
              ? `Connected. Try “Who still waits for an answer from me?”`
              : state === 'missing'
                ? 'Not on this computer yet'
                : 'Asks you before it sees your mail')
      }
    >
      {state === 'missing' ? (
        <button
          type="button"
          className="pill"
          onClick={() => source.open('https://claude.com/download')}
        >
          Get it
        </button>
      ) : state === 'yes' ? (
        <button type="button" className="tab" disabled={busy} onClick={() => turn(false)}>
          Disconnect
        </button>
      ) : (
        <button type="button" className="pill" data-main disabled={busy} onClick={() => turn(true)}>
          {busy ? 'Connecting' : 'Connect'}
        </button>
      )}
    </Line>
  )
}

/** What is still missing before the AI on this computer can answer. */
function Setup() {
  const { state, part, pulling, fits, problem } = mind.use()
  const model = MODELS.find((one) => one.name === (pulling || fits)) ?? MODELS[0]!
  if (state === 'missing')
    return (
      <Line label="Get Ollama" note="Free. It runs the AI on this computer">
        <button
          type="button"
          className="pill"
          onClick={() => source.open('https://ollama.com/download')}
        >
          Open ollama.com
        </button>
      </Line>
    )
  if (state === 'loading')
    return (
      <Line label={`Downloading ${model.title}`} note={`${Math.round(part * 100)}%`}>
        <button type="button" className="tab" onClick={() => source.pull?.('')}>
          Stop
        </button>
      </Line>
    )
  if (state === 'empty')
    return (
      <Line
        label={`Download ${model.title}`}
        note={problem || `${(model.size / 1e9).toFixed(1)} GB, the best one for this computer`}
      >
        <button type="button" className="pill" onClick={() => source.pull?.(model.name)}>
          Download
        </button>
      </Line>
    )
  return <Line label="Looking for Ollama" note="It runs the AI on this computer" />
}

/** A few many people have, so nobody has to look for their address. */
const KNOWN = [
  ['Notion', 'https://mcp.notion.com/mcp'],
  ['Linear', 'https://mcp.linear.app/mcp'],
  ['GitHub', 'https://api.githubcopilot.com/mcp/'],
] as const

/** One server, whether it answers, and what it still wants. */
function ServerLine({ server }: { server: Server }) {
  const { id, name, at, on } = server
  const { servers: real } = source
  const [now, setNow] = useState<ServerState>()
  const [busy, setBusy] = useState(false)
  /** Some can only be used with a key, which one makes in their settings. */
  const [wantsKey, setWantsKey] = useState(false)
  const run = (job: Promise<ServerState>) => {
    setBusy(true)
    return job
      .then(setNow, (error: Error) => {
        setNow({ state: 'signin', tools: 0, why: error.message })
        setWantsKey(true)
      })
      .finally(() => setBusy(false))
  }
  useEffect(() => {
    if (!real || !on) return
    let live = true
    real.check(id).then(
      (it) => live && setNow(it),
      () => {},
    )
    return () => {
      live = false
    }
  }, [id, on])
  const { servers } = settings.get()
  const says = !on
    ? 'Off'
    : now?.state === 'ready'
      ? `Ready, ${now.tools === 1 ? 'one tool' : `${now.tools} tools`}`
      : now?.state === 'signin'
        ? now.why || 'Wants you to sign in'
        : (now?.why ?? (real ? 'Looking' : at))
  return (
    <div className="name" data-more={(on && wantsKey) || undefined}>
      <p data-off={!on || undefined}>
        {name}
        <small>{says}</small>
      </p>
      {on && now?.state === 'signin' && !wantsKey && (
        <button
          type="button"
          className="pill"
          disabled={busy}
          onClick={() => real && void run(real.signIn(id))}
        >
          {busy ? 'Waiting' : 'Sign in'}
        </button>
      )}
      {on && wantsKey && now?.state !== 'ready' && (
        <Secret
          label={`Key for ${name}`}
          hint="Paste its key"
          busy={busy}
          save={(key) => real && run(real.key(id, key))}
        />
      )}
      <Switch
        label={name}
        on={on}
        change={(next) =>
          settings.save({
            servers: servers.map((it) => (it.id === id ? { ...it, on: next } : it)),
          })
        }
      />
      <button
        type="button"
        className="tab only-icon"
        aria-label={`Remove ${name}`}
        onClick={() => settings.save({ servers: servers.filter((it) => it.id !== id) })}
      >
        <Sign name="close" size={14} />
      </button>
    </div>
  )
}

/** What the AI in here can use besides your mail. */
function Servers() {
  const { servers } = settings.use()
  const [draft, setDraft] = useState<{ name: string; at: string }>()
  const box = useRef<HTMLElement>(null)
  useView(() => box.current?.querySelector('.draws'), !!draft)
  const add = (name: string, at: string) => {
    settings.save({ servers: [...servers, { id: nextId(servers), name, at, on: true }] })
    setDraft(undefined)
  }
  const known = KNOWN.filter(([, at]) => !servers.some((one) => one.at === at))
  return (
    <Glides box={box} className="inside-in" of={`${!!draft} ${!!servers.length} ${known.length}`}>
      <p key="about" className="help">
        They let the AI use more than your mail, like your notes or your tasks. It asks before it
        changes anything there.
      </p>
      {servers.length > 0 && (
        <Glides key="servers" className="names" of={servers.length}>
          {servers.map((one) => (
            <ServerLine key={one.id} server={one} />
          ))}
        </Glides>
      )}
      {draft ? (
        <form
          key="draft"
          className="draws"
          onSubmit={(e) => {
            e.preventDefault()
            if (draft.name.trim() && draft.at.trim()) add(draft.name.trim(), draft.at.trim())
          }}
        >
          <Field label="Name">
            <input
              className="input"
              value={draft.name}
              placeholder="My notes"
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
          </Field>
          <Field label="Address">
            <input
              className="input"
              spellCheck={false}
              value={draft.at}
              placeholder="https://… or a command"
              onChange={(e) => setDraft({ ...draft, at: e.target.value })}
            />
          </Field>
          <div className="deeds">
            <button
              type="submit"
              className="pill"
              data-main
              disabled={!draft.name.trim() || !draft.at.trim()}
            >
              Add server
            </button>
            <button type="button" className="tab" onClick={() => setDraft(undefined)}>
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <div key="new" className="deeds">
          {known.map(([name, at]) => (
            <button key={name} type="button" className="pill" onClick={() => add(name, at)}>
              <Sign name="plus" size={14} />
              {name}
            </button>
          ))}
          <button type="button" className="pill" onClick={() => setDraft({ name: '', at: '' })}>
            <Sign name="plus" size={14} />
            Your own
          </button>
        </div>
      )}
    </Glides>
  )
}
