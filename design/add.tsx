import './add.css'
import { useEffect, useLayoutEffect, useRef, useState, Fragment, type ReactNode } from 'react'
import { BOX_PAGE, KEY_PAGE } from '../src/shared/cloudflare.ts'
import type { Discovery, Server } from '../src/shared/types.ts'
import { appear, calm, come, freeze, GROW, leave } from './cascade.ts'
import { Field, Pick, Track } from './controls.tsx'
import { desk } from './desk.ts'
import { Glides } from './glides.tsx'
import { MakerLogo, makerOf, type Maker } from './logo.tsx'
import { still } from './motion.ts'
import { owner, saveOwner, settings, homeOf } from './settings.ts'
import { Sign } from './signs.tsx'
import { source } from './source.ts'

type Name = Maker | 'Other'
/** One thing to do, and the page where one does it. */
type Todo = string | [text: string, does: string, site: string]
type Kind = {
  name: Name
  hint: string
  /** What has to be done, one after the other. */
  guide: Todo[]
  /** What that is about. */
  title?: string
  /** Signs in on its own page instead of with a password. */
  page?: boolean
  /** What it wants, if that isn't a password. */
  asks?: string
}

const imap = (name: string, site: string): Pick_<Kind> => ({
  title: 'Let Keni Mail in first',
  guide: [
    [`Open ${name} in your browser and go to E-mail, then Settings.`, `Open ${name}`, site],
    'Under “POP3 & IMAP”, allow access and save.',
    'Come back and type your normal password. With two-factor sign-in, make an app password there and use that one.',
  ],
})
type Pick_<T> = Omit<T, 'name' | 'hint'>

/** Yahoo and AOL are one company, and both do it the same way. */
const yahoo = (name: string, site: string): Pick_<Kind> => ({
  title: `Get an app password from ${name}`,
  guide: [
    ['Open Account Security and sign in there.', 'Open it', site],
    'Under “External connections”, press Create app password and type “Keni Mail” as the name.',
    'Copy the password and paste it below, not your normal one.',
  ],
  asks: 'App password',
})

const KINDS: Kind[] = [
  {
    name: 'Gmail',
    hint: 'you@gmail.com',
    title: 'Get an app password from Google',
    guide: [
      [
        'Turn on 2-Step Verification, if you haven’t yet.',
        'Check it',
        'https://myaccount.google.com/signinoptions/twosv',
      ],
      [
        'Open App passwords, type “Keni Mail” as the name and press Create.',
        'Open App passwords',
        'https://myaccount.google.com/apppasswords',
      ],
      'Google shows 16 letters. Copy them and paste them below, not your normal password.',
    ],
    asks: 'App password',
  },
  {
    name: 'Outlook',
    hint: 'you@outlook.com',
    title: 'You don’t need a password here',
    guide: [
      'Type your address and press the button below.',
      'Microsoft opens in your browser. Sign in there and press Accept.',
      'Come back here, the rest happens by itself.',
    ],
    page: true,
  },
  {
    name: 'iCloud',
    hint: 'you@icloud.com',
    title: 'Get an app password from Apple',
    guide: [
      ['Sign in to your Apple Account.', 'Open it', 'https://account.apple.com/account/manage'],
      'Under “Sign-In and Security”, open “App-Specific Passwords” and make one called “Keni Mail”.',
      'Copy the password with the dashes and paste it below.',
    ],
    asks: 'App password',
  },
  {
    name: 'Yahoo',
    hint: 'you@yahoo.com',
    ...yahoo('Yahoo', 'https://login.yahoo.com/account/security'),
  },
  {
    name: 'AOL',
    hint: 'you@aol.com',
    ...yahoo('AOL', 'https://login.aol.com/account/security'),
  },
  {
    name: 'Zoho',
    hint: 'you@zohomail.com',
    title: 'Let Keni Mail in first',
    guide: [
      [
        'In Zoho Mail, open Settings, then Mail Accounts, and turn on IMAP Access. New free accounts don’t have it, for those you need a paid plan.',
        'Open Zoho Mail',
        'https://mail.zoho.com',
      ],
      'Come back and type your password. With two-factor sign-in, make an app password in your Zoho account under Security and use that one.',
    ],
  },
  {
    name: 'Yandex',
    hint: 'you@yandex.com',
    title: 'Get an app password from Yandex',
    guide: [
      [
        'In the settings of Yandex Mail, open Email clients. Turn on IMAP and “App passwords and OAuth tokens”.',
        'Open Yandex Mail',
        'https://mail.yandex.com',
      ],
      [
        'Open App passwords and make one for Mail.',
        'Open App passwords',
        'https://id.yandex.com/security/app-passwords',
      ],
      'Copy it and paste it below, not your normal password.',
    ],
    asks: 'App password',
  },
  {
    name: 'mail.com',
    hint: 'you@mail.com',
    title: 'Let Keni Mail in first',
    guide: [
      [
        'Open mail.com, go to Settings, then POP3 & IMAP, and allow access. It needs their Premium plan.',
        'Open mail.com',
        'https://www.mail.com',
      ],
      'Come back and type your password. With two-factor sign-in, make an app password there and use that one.',
    ],
  },
  {
    name: 'T-Online',
    hint: 'you@t-online.de',
    title: 'Telekom has its own password for mail apps',
    guide: [
      [
        'Set the “Passwort für E-Mail-Programme”. You find it in the E-Mail Center under settings, then passwords.',
        'See how',
        'https://www.telekom.de/hilfe/apps-dienste/e-mail/programme/passwort',
      ],
      'Type that one below, not the password you sign in to Telekom with.',
    ],
    asks: 'Mail password',
  },
  {
    name: 'IONOS',
    hint: 'you@yourname.com',
    guide: ['Use the password of this mailbox, not the one of your IONOS customer account.'],
  },
  {
    name: 'Proton',
    hint: 'you@proton.me',
    title: 'Get a password from Proton Bridge',
    guide: [
      [
        'Install Proton Bridge and sign in there. It needs a paid Proton plan.',
        'Get Bridge',
        'https://proton.me/mail/bridge',
      ],
      'In Bridge, open your account and its mailbox details.',
      'Copy the password from there and paste it below. Bridge has to stay open.',
    ],
    asks: 'Bridge password',
  },
  { name: 'GMX', hint: 'you@gmx.com', ...imap('GMX', 'https://www.gmx.net') },
  { name: 'WEB.DE', hint: 'you@web.de', ...imap('WEB.DE', 'https://web.de') },
  {
    name: 'Fastmail',
    hint: 'you@fastmail.com',
    title: 'Get an app password from Fastmail',
    guide: [
      [
        'Open Settings, then Privacy & Security.',
        'Open it',
        'https://app.fastmail.com/settings/security',
      ],
      'Next to “Connected apps & API tokens”, manage app passwords and make a new one with access to Mail.',
      'Copy it and paste it below. The Basic plan doesn’t have these.',
    ],
    asks: 'App password',
  },
  {
    name: 'Spacemail',
    hint: 'you@yourname.com',
    guide: ['Use the password you gave this mailbox at Spacemail.'],
  },
  {
    name: 'Migadu',
    hint: 'you@yourname.com',
    guide: ['Use the password you gave this mailbox at Migadu.'],
  },
  {
    name: 'Resend',
    hint: 'you@yourname.com',
    title: 'Get an API key from Resend',
    guide: [
      ['Create an API key with “Full access”.', 'Open API Keys', 'https://resend.com/api-keys'],
      'Copy the key and paste it below. Resend only shows it once.',
    ],
    asks: 'API key',
  },
  {
    name: 'Other',
    hint: 'you@yourname.com',
    guide: ['Use the password of the mailbox. The servers are found for you.'],
  },
]
const kindOf = (name: Name) => KINDS.find((one) => one.name === name)!
/** The ones most people have, the biggest first. All others wait behind “More”, in the same order. */
const FIRST: Maker[] = ['Gmail', 'iCloud', 'Outlook', 'Yahoo', 'Proton', 'GMX', 'WEB.DE']
const MORE: Maker[] = [
  'AOL',
  'Zoho',
  'mail.com',
  'T-Online',
  'IONOS',
  'Fastmail',
  'Spacemail',
  'Migadu',
  'Resend',
  'Cloudflare',
  'Yandex',
]
const ADDRESS = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Where one is: picking, signing in at one of them, or making a new address. */
type Step = Name | 'pick' | 'new'

/** What was there a moment ago: a copy of it, and where the logo stood that goes along. */
type Left = {
  copy: HTMLElement
  /** What stood on the gray base below it. */
  foot: HTMLElement | undefined
  logo: DOMRect | undefined
  /** How high the line below the title was. */
  line: number | undefined
  step: Step
}

function copyOf(page: HTMLElement, step: Step, from: Element | null): Left {
  const logo = from?.querySelector<HTMLElement>('.maker, .maker-any')
  if (logo) logo.dataset.flies = ''
  const copy = page.cloneNode(true) as HTMLElement
  if (logo) delete logo.dataset.flies
  // Somebody can go on while it still comes in. Then it goes from there, instead of being all there first.
  freeze(page, copy)
  copy.style.width = `${page.offsetWidth}px`
  const base = page.closest('.dialog')?.querySelector<HTMLElement>('.dialog-base')
  const foot = base?.cloneNode(true) as HTMLElement | undefined
  if (base && foot) freeze(base, foot)
  return {
    copy,
    foot,
    logo: logo?.getBoundingClientRect(),
    line: page.querySelector('.add-line')?.getBoundingClientRect().top,
    step,
  }
}

const tile = (page: HTMLElement, name: string) =>
  page.querySelector(`[data-kind="${CSS.escape(name)}"]`)

/** One step makes room for the next like one window does for another (cascade.ts), and the logo somebody has clicked
    goes on to its place in the next one. */
function turnTo(page: HTMLElement, { copy, foot: under, logo, line, step }: Left) {
  const way = page.querySelector('.add-back') ? 1 : -1
  copy.className = 'add-left'
  copy.dataset.goes = ''
  copy.inert = true
  page.after(copy)
  // The button to close it is the same one in both.
  const close = '.dialog-head > [aria-label="Close"]'
  copy.querySelector<HTMLElement>(close)?.style.setProperty('visibility', 'hidden')
  // The lines are the same ones too. The one below the title glides to where that ends now.
  for (const one of [copy, under]) one?.querySelector('.add-line')?.remove()
  const now = page.querySelector('.add-line')
  if (now && line !== undefined) {
    const by = line - now.getBoundingClientRect().top
    now.animate({ translate: [`0 ${by}px`, '0 0'] }, GROW)
  }
  calm(page)
  const last = leave(copy, way)
  if (last) last.onfinish = () => copy.remove()
  const dialog = page.closest('.dialog')
  if (dialog && under) {
    under.classList.add('add-left-foot')
    under.inert = true
    ;(dialog.querySelector('.add-window') ?? dialog).append(under)
    const gone = leave(under, way)
    if (gone) gone.onfinish = () => under.remove()
  }
  const head = page.querySelector('.add-head')
  const goal = head?.querySelector('.maker, .maker-any') ? head : tile(page, step)
  const lands = logo && goal?.querySelector<HTMLElement>('.maker, .maker-any')
  // The logo is on its way all the time, so the tile or the head it stands in has to be there all the time too.
  const carries = lands ? (goal as HTMLElement) : null
  come(page, way, undefined, [head, carries])
  for (const part of [head, carries === head ? null : carries])
    for (const one of part?.children ?? [])
      if (one !== lands && !one.matches('[aria-label="Close"], .add-line'))
        appear(one as HTMLElement, way > 0 ? 100 : 70, way)
  const foot =
    dialog?.querySelectorAll<HTMLElement>(
      '.dialog-in .dialog-base:not(.add-left-foot) > :not(.add-line)',
    ) ?? []
  for (const one of foot) appear(one, way > 0 ? 210 : 150, way)
  if (!lands) return
  const at = lands.getBoundingClientRect()
  lands.style.transformOrigin = '0 0'
  lands.style.zIndex = '2'
  lands.animate(
    {
      translate: [`${logo.left - at.left}px ${logo.top - at.top}px`, '0 0'],
      scale: [logo.width / at.width, 1],
    },
    GROW,
  ).onfinish = () => (lands.style.zIndex = '')
}

/** The two steps, wherever they stand. */
function useAdding(first: Step) {
  const [step, setStep] = useState(first)
  const [address, setAddress] = useState('')
  const [more, setMore] = useState(false)
  const page = useRef<HTMLDivElement>(null)
  const left = useRef<Left>(undefined)
  const turn = (next: Step) => {
    const it = page.current!
    const from =
      step === 'pick'
        ? tile(it, next === 'new' ? 'Cloudflare' : next)
        : it.querySelector('.add-head')
    if (!still()) left.current = copyOf(it, step, from)
    setStep(next)
  }
  useLayoutEffect(() => {
    if (left.current) turnTo(page.current!, left.current)
    left.current = undefined
  }, [step])
  return { step, turn, page, address, setAddress, more, setMore }
}

/** The head of the second step: the way back, whose mailbox it is, and its name. */
const Head = ({ step, back }: { step: Step; back: () => void }) => (
  <>
    <button type="button" className="tab only-icon add-back" aria-label="Back" onClick={back}>
      <Sign name="back" size={18} />
    </button>
    {step === 'new' ? (
      <span className="maker-any" data-small>
        <Sign name="globe" size={16} />
      </span>
    ) : step === 'Other' || step === 'pick' ? (
      <span className="maker-any" data-small>
        <Sign name="at-sign" size={16} />
      </span>
    ) : (
      <MakerLogo of={step} size={30} card />
    )}
    <h2>{step === 'new' ? 'A new address' : step === 'Other' ? 'Your mailbox' : step}</h2>
  </>
)

/** Somebody wanted something else, so this says why it starts here. */
function Why({ of }: { of: 'new' | 'support' }) {
  const [copied, setCopied] = useState(false)
  if (of === 'new')
    return <p className="help add-why">To write a mail, Keni needs an account to send it from.</p>
  return (
    <p className="help add-why">
      Support works by email, so Keni needs an account to send yours from. Or write to us from
      anywhere else:{' '}
      <button
        type="button"
        className="link"
        onClick={() =>
          void navigator.clipboard.writeText('support@keni.app').then(
            () => setCopied(true),
            () => {},
          )
        }
      >
        support@keni.app
      </button>{' '}
      <span role="status">{copied && 'Copied'}</span>
    </p>
  )
}

/** Adds an account in two short steps: who it is at, and how to get in. */
export function Add(props: {
  at: { step?: 'new'; kind?: string; why?: 'new' | 'support'; address?: string }
  leave: () => void
}) {
  const { at, leave } = props
  /** Whoever only came here to write something goes on with that. */
  const then = () => {
    const { why } = at
    if (why) setTimeout(() => settings.get().owners.length && desk.write(why), 500)
  }
  const it = useAdding(
    at.step
      ? 'new'
      : at.kind === undefined
        ? 'pick'
        : (KINDS.find(({ name }) => name === at.kind)?.name ?? 'Other'),
  )
  const { step, turn } = it
  return (
    <div className="add-window">
      <Glides className="paper" of={step} swaps pace={GROW}>
        <div key={step} ref={it.page}>
          <header className="dialog-head add-head">
            {step === 'pick' ? (
              <h2 className="add-title">
                Keep the address <span>you already have.</span>
              </h2>
            ) : (
              <Head step={step} back={() => turn('pick')} />
            )}
            <button type="button" className="tab only-icon" aria-label="Close" onClick={leave}>
              <Sign name="close" size={16} />
            </button>
            <Line />
          </header>
          {step === 'pick' && at.why && <Why of={at.why} />}
          {step === 'pick' ? (
            <Who {...it} />
          ) : step === 'new' ? (
            <Own leave={leave} start={at.address} />
          ) : (
            <SignIn
              name={step}
              address={it.address}
              change={it.setAddress}
              leave={leave}
              then={then}
            />
          )}
        </div>
      </Glides>
      <footer className="dialog-base add-base">
        <Line />
        {step === 'pick' ? (
          <button type="button" className="tab" onClick={() => turn('new')}>
            <Sign name="globe" size={16} />
            Make one on your own domain
          </button>
        ) : (
          <small>
            <Sign name="lock" size={14} />
            {step === 'new'
              ? 'Keys and passwords are only kept on this computer'
              : 'Your password is only kept on this computer'}
          </small>
        )}
      </footer>
    </div>
  )
}

/** A line across the window, with a small ring where it meets the upright ones. */
const Line = () => (
  <span className="add-line" aria-hidden>
    <i />
    <i />
  </span>
)

/** The same two steps without a dialog around them, for the first start. */
export function AddSteps({ leave }: { leave: () => void }) {
  const it = useAdding('pick')
  const { step, turn } = it
  return (
    <Glides of={step} swaps pace={GROW}>
      <div key={step} ref={it.page}>
        {step === 'pick' ? (
          <Who {...it} />
        ) : (
          <>
            <header className="add-head">
              <Head step={step} back={() => turn('pick')} />
            </header>
            {step === 'new' ? (
              <Own leave={leave} />
            ) : (
              <SignIn name={step} address={it.address} change={it.setAddress} leave={leave} />
            )}
          </>
        )}
      </div>
    </Glides>
  )
}

/** The first step. Whoever just types the address doesn't have to pick anything. */
function Who(it: ReturnType<typeof useAdding>) {
  const { address, more, turn } = it
  const mail = address.trim().toLowerCase()
  const one = (name: Maker) => (
    <button
      key={name}
      type="button"
      data-kind={name}
      onClick={() => turn(name === 'Cloudflare' ? 'new' : name)}
    >
      <MakerLogo of={name} size={38} card />
      {name}
    </button>
  )
  return (
    <form
      className="add-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (ADDRESS.test(mail)) turn(makerOf(mail) ?? 'Other')
      }}
    >
      <Glides className="add-in" of={more}>
        <div key="kinds" className="kinds" role="group" aria-label="Who it is at">
          {FIRST.map(one)}
          <button type="button" aria-expanded={more} onClick={() => it.setMore(!more)}>
            <span className="maker-any">
              <Sign name="chevron-down" size={16} />
            </span>
            {more ? 'Less' : 'More'}
          </button>
        </div>
        {more && (
          <div key="more" className="kinds" data-cascades role="group" aria-label="More of them">
            {MORE.map(one)}
          </div>
        )}
        <div key="or" className="add-or">
          <input
            data-first
            type="email"
            className="input"
            aria-label="Address"
            spellCheck={false}
            value={address}
            placeholder="Or type any address, like you@your-name.com"
            onChange={(e) => it.setAddress(e.target.value)}
          />
          <button type="submit" className="pill" data-main disabled={!ADDRESS.test(mail)}>
            Go on
          </button>
        </div>
      </Glides>
    </form>
  )
}

/** What there is to do somewhere else, step by step. With only one thing it is just a sentence. */
export function Guide({ title, of }: { title?: string | undefined; of: Todo[] }) {
  if (of.length === 1 && typeof of[0] === 'string') return <p className="help">{of[0]}</p>
  return (
    <div className="guide">
      {title && <h3>{title}</h3>}
      <ol>
        {of.map((one) => {
          const [text, does, site] = typeof one === 'string' ? [one] : one
          return (
            <li key={text}>
              <span>
                {text}{' '}
                {site && (
                  <button type="button" className="link" onClick={() => source.open(site)}>
                    {does}
                  </button>
                )}
              </span>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

/** How long the steps are there at least. */
const settle = () => new Promise((done) => setTimeout(done, 500))

const GETS = ['Signing in', 'Finding your mailboxes', 'Getting your mail']

/** What happens one after the other. */
const Steps = ({ of, step }: { of: string[]; step: number }) => (
  <ol className="steps">
    {of.map((one, n) => (
      <li key={one} data-done={n < step || undefined} data-now={n === step || undefined}>
        <i>
          <Sign name="check" size={14} />
        </i>
        {one}
      </li>
    ))}
  </ol>
)

/** One of the two servers of a mailbox, for the few whose servers can't be found. How it is kept safe follows from
    the port, and the app tries the other way by itself. */
function ServerField(props: { label: string; value: Server; change: (value: Server) => void }) {
  const { label, value, change } = props
  return (
    <Field label={label}>
      <span className="server">
        <input
          className="input"
          aria-label={label}
          spellCheck={false}
          value={value.host}
          placeholder={label === 'Incoming' ? 'imap.your-domain.com' : 'smtp.your-domain.com'}
          onChange={(e) => change({ ...value, host: e.target.value.trim() })}
        />
        <input
          className="input"
          aria-label={`${label} port`}
          inputMode="numeric"
          value={value.port || ''}
          onChange={(e) => {
            const port = Number(e.target.value.replace(/\D/g, ''))
            change({ ...value, port, security: [993, 465].includes(port) ? 'tls' : 'starttls' })
          }}
        />
      </span>
    </Field>
  )
}

/** Google and Microsoft want an ID from every app that signs in on their page. */
const IDS: Record<'outlook' | 'gmail', Todo[]> = {
  outlook: [
    [
      'At Microsoft Entra, press New registration. It’s free, and you only do this once.',
      'Open Entra',
      'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
    ],
    'Allow personal and work accounts. As the redirect take “Mobile and desktop” with http://localhost.',
    'Copy the Application (client) ID and paste it below.',
  ],
  gmail: [
    [
      'In Google Cloud, make an OAuth client of the type “Desktop app”. You only do this once.',
      'Open Google Cloud',
      'https://console.cloud.google.com/apis/credentials',
    ],
    'Turn on the Gmail API and add yourself as a test user.',
    'Copy the client ID and the secret and paste them below.',
  ],
}

/** Some are found better if one says who it is. */
const AS: Partial<Record<Name, string>> = {
  Proton: 'proton',
  Resend: 'resend',
  Spacemail: 'spacemail',
}

/** The second step: everything this one needs, and nothing else. */
function SignIn(props: {
  name: Name
  address: string
  change: (address: string) => void
  leave: () => void
  /** What comes after it, once the account is there. */
  then?: () => void
}) {
  const { address, leave, then } = props
  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [step, setStep] = useState(-1)
  const [wrong, setWrong] = useState('')
  const mail = address.trim().toLowerCase()
  // Whoever took “another one” and types a Gmail address still gets what Gmail needs.
  const [found, setFound] = useState<Discovery>()
  /** The servers have to be typed in, or the ID that Microsoft and Google want. */
  const [servers, setServers] = useState(false)
  const [asksId, setAsksId] = useState(false)
  const [client, setClient] = useState({ id: '', secret: '' })
  /** For Google Workspace one signs in at Google. */
  const [google, setGoogle] = useState(false)
  const kind = kindOf(props.name === 'Other' ? (makerOf(mail) ?? 'Other') : props.name)
  const page = !!kind.page || (kind.name === 'Gmail' && google)
  const at = kind.name === 'Gmail' ? 'gmail' : 'outlook'
  const { accounts } = source
  const signIn = async () => {
    if (!accounts) return
    const fails = (why: string) => {
      setStep(-1)
      setWrong(why)
    }
    setStep(0)
    const moment = settle()
    try {
      if (page) {
        if (asksId && client.id.trim())
          await accounts.saveClient(at, client.id.trim(), client.secret.trim())
        if (!accounts.client(at)) {
          setStep(-1)
          return setAsksId(true)
        }
        await accounts.oauth({ address: mail, name: name.trim(), at })
      } else {
        const it = servers && found ? found : await accounts.discover(mail, AS[kind.name] ?? '')
        if (it.cloud)
          return fails(
            'There’s no mailbox for this address yet. Go back and pick Cloudflare to make one.',
          )
        setFound(it)
        if (it.source === 'none' && !servers) {
          setServers(true)
          return fails(
            'I couldn’t find its mail servers. The help page of your provider lists them.',
          )
        }
        await accounts.join({ address: mail, name: name.trim(), password, found: it })
      }
      setPassword('')
      // It is in. The rest goes on by itself, one only sees that it does.
      setStep(1)
      await new Promise((done) => setTimeout(done, 350))
      setStep(2)
      await new Promise((done) => setTimeout(done, 350))
      leave()
      desk.account(mail)
      then?.()
    } catch (error) {
      await moment
      fails(error instanceof Error ? error.message : 'Something went wrong.')
    }
  }
  // Without an engine nothing is sent anywhere, the page only shows how that goes.
  useEffect(() => {
    if (step < 0 || accounts) return
    const next = setTimeout(() => {
      if (step < GETS.length) return setStep(step + 1)
      settings.save({ owners: [...settings.get().owners, owner(mail, name.trim())] })
      leave()
      desk.account(mail)
      then?.()
    }, 700)
    return () => clearTimeout(next)
  }, [step])
  const busy = step >= 0
  const known = useRef(ADDRESS.test(mail))
  return (
    <Glides of={busy} swaps>
      {busy ? (
        <div key="steps" className="add-form add-comes">
          <Steps of={GETS} step={step} />
        </div>
      ) : (
        <form
          key="form"
          className="add-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            if (!ADDRESS.test(mail)) return setWrong('This isn’t a whole address yet.')
            if (settings.get().owners.some((one) => one.address === mail))
              return setWrong('You have this one already.')
            setWrong('')
            if (accounts) return void signIn()
            setPassword('')
            setStep(0)
          }}
        >
          <Glides className="add-in" of={[!!wrong, kind.name, page, servers, asksId].join()}>
            <Field key="address" label="Address">
              <input
                data-first
                autoFocus={!known.current}
                type="email"
                className="input"
                spellCheck={false}
                value={address}
                placeholder={kind.hint}
                onChange={(e) => {
                  props.change(e.target.value)
                  setWrong('')
                  setServers(false)
                  setFound(undefined)
                }}
              />
            </Field>
            {!servers && (
              <Guide
                key={`guide ${kind.name} ${page} ${asksId}`}
                title={
                  page && asksId
                    ? `${kind.name === 'Gmail' ? 'Google' : 'Microsoft'} wants an ID from every mail app`
                    : page
                      ? kindOf('Outlook').title
                      : kind.title
                }
                of={
                  page && asksId
                    ? IDS[at]
                    : page
                      ? kindOf('Outlook').guide.map((one) =>
                          at === 'gmail' ? (one as string).replace('Microsoft', 'Google') : one,
                        )
                      : kind.guide
                }
              />
            )}
            {!page && (
              <Field key="password" label={kind.asks ?? 'Password'}>
                <input
                  type="password"
                  className="input"
                  autoComplete="off"
                  autoFocus={known.current}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
            )}
            <Field key="name" label="Your name">
              <input
                className="input"
                value={name}
                placeholder="Shown on mail you send"
                onChange={(e) => setName(e.target.value)}
              />
            </Field>
            {servers && found && (
              <div key="servers" className="add-in">
                <Field label="Username">
                  <input
                    className="input"
                    spellCheck={false}
                    value={found.username}
                    placeholder={mail}
                    onChange={(e) => setFound({ ...found, username: e.target.value })}
                  />
                </Field>
                <ServerField
                  label="Incoming"
                  value={found.imap}
                  change={(imap) => setFound({ ...found, imap })}
                />
                <ServerField
                  label="Outgoing"
                  value={found.smtp}
                  change={(smtp) => setFound({ ...found, smtp })}
                />
              </div>
            )}
            {page && asksId && (
              <div key="id" className="add-in">
                <Field label="Client ID">
                  <input
                    className="input"
                    spellCheck={false}
                    value={client.id}
                    onChange={(e) => setClient({ ...client, id: e.target.value })}
                  />
                </Field>
                {at === 'gmail' && (
                  <Field label="Client secret">
                    <input
                      type="password"
                      className="input"
                      autoComplete="off"
                      value={client.secret}
                      onChange={(e) => setClient({ ...client, secret: e.target.value })}
                    />
                  </Field>
                )}
              </div>
            )}
            {wrong && (
              <p key="wrong" className="help" data-bad role="alert">
                {wrong}
              </p>
            )}
            <div key="go" className="deeds">
              <button
                type="submit"
                className="pill"
                data-main
                disabled={!mail || (!page && !password) || (asksId && !client.id.trim())}
              >
                {page
                  ? `Sign in at ${kind.name === 'Gmail' ? 'Google' : 'Microsoft'}`
                  : 'Add account'}
              </button>
              {kind.name === 'Gmail' && accounts && (
                <button type="button" className="tab" onClick={() => setGoogle(!google)}>
                  {google ? 'Use an app password' : 'I use Google Workspace'}
                </button>
              )}
            </div>
          </Glides>
        </form>
      )}
    </Glides>
  )
}

/** Where an address on one's own domain can live. All but Cloudflare have a mailbox of their own: one makes it there,
    and lets Keni in right here. */
const HOMES: [name: Maker, note: string, first?: Todo][] = [
  ['Cloudflare', 'Your domain has to be at Cloudflare for this.'],
  ['Spacemail', 'A real mailbox of its own.', made('Spacemail', 'https://www.spacemail.com')],
  ['Fastmail', 'A real mailbox of its own.', made('Fastmail', 'https://www.fastmail.com')],
  [
    'Migadu',
    'A real mailbox, and as many addresses as you like.',
    made('Migadu', 'https://migadu.com'),
  ],
  [
    'Resend',
    'Gets and sends mail. It works with an API key.',
    ['Make an inbox for this address there.', 'Open Inboxes', 'https://resend.com/inboxes'],
  ],
]
function made(name: Maker, site: string): Todo {
  return ['Make a mailbox for this address there.', `Open ${name}`, site]
}

/** A few things to choose from, and what there is to say about the chosen one. Its card reaches down into the words,
    so one sees that they belong together. */
function Joined<T extends string>(props: {
  label: string
  className: string
  five?: boolean
  value: T
  of: [T, ReactNode][]
  change: (value: T) => void
  children: ReactNode
}) {
  return (
    <div className="joined">
      <Track
        className={props.className}
        role="radiogroup"
        aria-label={props.label}
        {...(props.five && { 'data-five': true })}
      >
        {props.of.map(([one, inside]) => (
          <button
            key={one}
            type="button"
            role="radio"
            aria-checked={one === props.value}
            onClick={() => props.change(one)}
          >
            {inside}
          </button>
        ))}
      </Track>
      <Glides className="joined-words" of={props.value} swaps>
        <p key={props.value}>{props.children}</p>
      </Glides>
    </div>
  )
}

/** A new address like hello@your-domain.com. */
function Own({ leave, start = '' }: { leave: () => void; start?: string | undefined }) {
  const all = settings.use().owners
  // These only hold their own mail.
  const owners = all.filter((one) => !['resend', 'cloudflare'].includes(one.provider ?? ''))
  const [address, setAddress] = useState(start)
  const [home, setHome] = useState<Maker>('Cloudflare')
  // At Cloudflare its mail either goes to an account one has, or into a mailbox of its own. That one is made out
  // of two things Cloudflare has: a small program that takes the mail in, and storage it puts it into.
  const { accounts } = source
  const canOwn = !accounts || !!accounts.makeOwn
  const some = owners.length > 0
  const [own, setOwn] = useState(canOwn)
  const [lands, setLands] = useState(owners[0]?.address ?? '')
  /** Somebody has the paid plan there, so one can also write from it. */
  const [sends, setSends] = useState(false)
  const [wrong, setWrong] = useState('')
  /** Cloudflare can't be reached in the browser for this one, so it takes a key. */
  const [asksKey, setAsksKey] = useState(false)
  const [key, setKey] = useState('')
  const [step, setStep] = useState(-1)
  const mail = address.trim().toLowerCase()
  const ready = ADDRESS.test(mail)
  /** It is there already and its mail goes to an account. */
  const moves = all.find((one) => (one.aliases ?? []).some((it) => it.by && it.address === mail))
  const [, note, first] = HOMES.find(([name]) => name === home)!
  const kind = kindOf(home === 'Cloudflare' ? 'Other' : home)
  const makes = step >= 0
  const steps = first
    ? GETS
    : [
        'Making the address',
        ...(own
          ? ['Setting up its mailbox', 'Letting new mail in']
          : [`Sending its mail to ${lands}`]),
        ...(!own && sends ? ['Letting you write from it'] : []),
      ]
  /** It has its mailbox already, and only has to come in here. */
  const join = async () => {
    if (settings.get().owners.some((one) => one.address === mail))
      return setWrong('You have this one already.')
    setWrong('')
    setStep(0)
    if (!accounts) return
    const moment = settle()
    try {
      const found = await accounts.discover(mail, AS[home] ?? '')
      if (found.cloud || found.source === 'none')
        throw new Error(
          `The domain doesn’t send its mail to ${home} yet. Set that up there first, then try again.`,
        )
      await accounts.join({ address: mail, name: '', password: key.trim(), found })
      setKey('')
      leave()
      desk.account(mail)
      desk.say({ text: `${mail} is in, for getting and writing mail`, icon: 'check' })
    } catch (error) {
      await moment
      setStep(-1)
      setWrong(error instanceof Error ? error.message : 'Something went wrong.')
    }
  }
  const make = async () => {
    if (!accounts) return
    setWrong('')
    setStep(0)
    try {
      const domain = mail.split('@')[1]!
      const { known, connect } = await accounts.domain(domain)
      const typed = asksKey && key.trim()
      if (typed) await accounts.domainKey(domain, typed)
      // A sign-in in the browser isn't allowed to build a mailbox.
      else if (!known && connect && !own) await accounts.connect(domain)
      else if (!known) {
        setStep(-1)
        return setAsksKey(true)
      }
      setStep(1)
      let note = ''
      if (own) {
        const made = await accounts.makeOwn!(mail)
        if (made.key) {
          setStep(-1)
          setAsksKey(true)
          return setWrong(typed ? made.key : '')
        }
        note = made.note && `${mail} has its own mailbox now. ${made.note}`
      } else note = await accounts.make({ address: mail, lands, send: sends })
      setKey('')
      leave()
      // It has its own place on top now, and that is where one goes on.
      if (own || homeOf(mail)) desk.account(mail)
      desk.say({
        text:
          note ||
          (own
            ? `${mail} has its own mailbox now`
            : sends
              ? `${mail} is ready, for getting and writing mail`
              : `Mail to ${mail} lands in ${lands} now`),
        icon: 'check',
        stay: note ? 12_000 : 5000,
      })
    } catch (error) {
      setStep(-1)
      setWrong(error instanceof Error ? error.message : 'Something went wrong.')
    }
  }
  // Without an engine nothing is made anywhere, the page only shows how that goes.
  useEffect(() => {
    if (!makes || accounts) return
    const next = setTimeout(() => {
      if (step < steps.length) return setStep(step + 1)
      const whole = own || !!first
      if (whole) settings.save({ owners: [...settings.get().owners, owner(mail)] })
      else {
        const { others } = settings.get().owners.find((one) => one.address === lands)!
        saveOwner(lands, { others: [...new Set([...others, mail])] })
      }
      leave()
      if (whole) desk.account(mail)
      desk.say({
        text: whole ? `${mail} has its own mailbox now` : `Mail to ${mail} lands in ${lands} now`,
        icon: 'check',
      })
    }, 700)
    return () => clearTimeout(next)
  }, [step])

  return (
    <form
      className="add-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        if (!ready || makes) return
        if (first) return void join()
        if (accounts) return void make()
        setStep(0)
      }}
    >
      <Glides
        className="add-in"
        data-own={(!makes && !asksKey) || undefined}
        of={[home, own, makes, !!wrong, asksKey].join()}
      >
        {makes ? (
          <Steps key="steps" of={steps} step={step} />
        ) : (
          [
            <Field key="address" label="Address">
              <input
                data-first
                type="email"
                className="input"
                spellCheck={false}
                value={address}
                placeholder="hello@your-domain.com"
                onChange={(e) => setAddress(e.target.value)}
              />
            </Field>,
            !asksKey && (
              <Joined
                key="homes"
                label="Where it lives"
                className="kinds"
                five
                value={home}
                of={HOMES.map(([name]) => [
                  name,
                  <Fragment key={name}>
                    <MakerLogo of={name} size={38} card />
                    {name}
                  </Fragment>,
                ])}
                change={(next) => {
                  setHome(next)
                  setKey('')
                  setWrong('')
                  setAsksKey(false)
                }}
              >
                {note}
              </Joined>
            ),
            !first && !asksKey && canOwn && (
              <Joined
                key="lands"
                label="Where its mail goes"
                className="deals"
                value={own ? 'own' : 'lands'}
                of={[
                  [
                    'own',
                    <Fragment key="own">
                      <Sign name="mailbox" />
                      Its own mailbox
                    </Fragment>,
                  ],
                  [
                    'lands',
                    <Fragment key="lands">
                      <Sign name="read" />
                      Into an account I have
                    </Fragment>,
                  ],
                ]}
                change={(where) => {
                  setOwn(where === 'own')
                  setAsksKey(false)
                  setWrong('')
                }}
              >
                {own ? (
                  <>
                    Kept in your own Cloudflare account, 1 GB is free. You read it in Keni, other
                    mail apps can’t open it. Writing from it needs their paid plan, $5 a month.
                    {moves && ` What you have so far stays in ${moves.address}.`}
                  </>
                ) : (
                  'Its mail comes in where you read your other mail.'
                )}
              </Joined>
            ),
            !first && !asksKey && !own && some && (
              <Joined
                key="sends"
                label="What it can do"
                className="deals"
                value={sends ? 'both' : 'gets'}
                of={[
                  [
                    'gets',
                    <Fragment key="gets">
                      <Sign name="read" />
                      Only get mail
                    </Fragment>,
                  ],
                  [
                    'both',
                    <Fragment key="both">
                      <Sign name="write" />
                      Get and write mail
                    </Fragment>,
                  ],
                ]}
                change={(what) => setSends(what === 'both')}
              >
                {sends
                  ? 'You need their paid plan for this, $5 a month. '
                  : 'That’s free, but you can’t write from it. '}
                You read its mail in an account you have.
                <span className="joined-kept">
                  Its mail is kept in
                  {owners.length > 1 ? (
                    <Pick
                      label="Its mail is kept in"
                      now={lands}
                      content={{
                        sheet: owners.map((one) => ({
                          label: one.address,
                          icon: 'at-sign',
                          ...(one.address === lands && { on: true }),
                          run: () => setLands(one.address),
                        })),
                      }}
                    />
                  ) : (
                    <b>{lands}</b>
                  )}
                </span>
              </Joined>
            ),
            !first && !some && !own && (
              <p key="plan" className="help">
                Its mail has to land somewhere, so add another account first.
              </p>
            ),
            first && (
              <Guide
                key={`guide ${home}`}
                title={kind.title ?? `Let Keni Mail into ${home}`}
                of={[first, ...kind.guide]}
              />
            ),
            first && (
              <Field key={`key ${home}`} label={kind.asks ?? 'Password'}>
                <input
                  type="password"
                  className="input"
                  autoComplete="off"
                  value={key}
                  onChange={(e) => {
                    setKey(e.target.value)
                    setWrong('')
                  }}
                />
              </Field>
            ),
            !first && asksKey && (
              <Guide
                key="guide"
                title={
                  own
                    ? 'Building a mailbox takes a key from Cloudflare'
                    : 'Cloudflare wants a key for this domain'
                }
                of={[
                  [
                    'Open the key page. Everything is filled in already.',
                    'Open it',
                    own ? BOX_PAGE : KEY_PAGE,
                  ],
                  'Press “Continue to summary”, then “Create Token”.',
                  'Copy the key and paste it below.',
                ]}
              />
            ),
            !first && asksKey && (
              <Field key="key" label="Cloudflare key">
                <input
                  type="password"
                  className="input"
                  autoComplete="off"
                  value={key}
                  placeholder="An API token for this domain"
                  onChange={(e) => setKey(e.target.value)}
                />
              </Field>
            ),
            wrong && (
              <p key="wrong" className="help" data-bad role="alert">
                {wrong}
              </p>
            ),
            <div key="go" className="deeds" data-foot>
              <button
                type="submit"
                className="pill"
                data-main
                disabled={
                  !ready || (!first && !own && !some) || ((!!first || asksKey) && !key.trim())
                }
              >
                {first
                  ? 'Add account'
                  : own
                    ? asksKey
                      ? 'Build the mailbox'
                      : 'Go on'
                    : 'Connect Cloudflare'}
              </button>
              {!first && !own && !asksKey && <span className="help">Opens in your browser</span>}
              {asksKey && (
                <button
                  type="button"
                  className="tab"
                  onClick={() => {
                    setAsksKey(false)
                    setWrong('')
                  }}
                >
                  Back
                </button>
              )}
            </div>,
          ]
        )}
      </Glides>
    </form>
  )
}
