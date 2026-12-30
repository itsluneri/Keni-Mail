import './shape.css'
import './new.css'
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type Ref,
} from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { around, arrive, FOLLOW, grab, loosen, putAway, type Held, type Kind } from './drag.ts'
import { glide, look, settle, vanish } from './find-motion.ts'
import { Find } from './find.tsx'
import { cardAt, slide, slideCard, type Edges } from './line.ts'
import type { Way } from './list-motion.ts'
import { List } from './list.tsx'
import { ACCOUNTS, fits, isIn, LATEST, MAILS, waiting, type Query } from './mails.ts'
import { Menu, type At } from './menu.tsx'
import { accountMenu, addMenu, BOXES, boxMenu, moreMenu } from './menus.ts'
import { Sign, type SignName } from './signs.tsx'

// The search has nothing to do with the rows, so dragging in them doesn't draw it anew.
const Search = memo(Find)

type Open = { kind: 'more' | 'add' | Kind; name: string; at: At; away?: boolean }

const without = (names: string[], name: string) => names.filter((one) => one !== name)

/** The order somebody has dragged something into, remembered in this browser. */
const remembered = (key: string, fits: (names: string[]) => boolean, otherwise: string[]) => {
  try {
    const names: unknown = JSON.parse(localStorage.getItem(key) ?? '')
    if (Array.isArray(names) && names.length && new Set(names).size === names.length && fits(names))
      return names as string[]
  } catch {
    // Nothing remembered yet.
  }
  return otherwise
}

function Page() {
  const [account, setAccount] = useState('All')
  const [box, setBox] = useState('Inbox')
  const [synced, setSynced] = useState('')
  const [accounts, setAccounts] = useState(() =>
    remembered(
      'keni accounts',
      (names) =>
        names[0] === 'All' &&
        names.length === ACCOUNTS.length &&
        ACCOUNTS.every((one) => names.includes(one)),
      ACCOUNTS,
    ),
  )
  const [boxes, setBoxes] = useState(() =>
    remembered(
      'keni mailboxes',
      (names) => names.every((one) => BOXES.includes(one)),
      BOXES.slice(0, 6),
    ),
  )
  useEffect(() => {
    localStorage.setItem('keni accounts', JSON.stringify(accounts))
    localStorage.setItem('keni mailboxes', JSON.stringify(boxes))
  }, [accounts, boxes])
  const [quiet, setQuiet] = useState<string[]>(['News'])
  const [mails, setMails] = useState(MAILS)
  const [query, setQuery] = useState<Query>()
  const [way, setWay] = useState<Way>('on')
  const [left, setLeft] = useState(0)
  const [held, setHeld] = useState<Held>()
  const [menu, setMenu] = useState<Open>()
  const accountRow = useRef<HTMLElement>(null)
  const boxRow = useRef<HTMLElement>(null)
  const dots = useRef<HTMLButtonElement>(null)
  const last = useRef<HTMLElement>(null)
  // Where everything stood before a change, and where a new tab comes from.
  const stood = useRef(new Map<Element, DOMRect>())
  const start = useRef<DOMRect>(undefined)
  // And from where the card of the open mailbox glides to the next one.
  const card = useRef<Edges>(undefined)

  // A mailbox that isn't in the row stands at its end for as long as it is open.
  const inRow = boxes.includes(box) ? boxes : [...boxes, box]
  const shown = (kind: Kind) => {
    const names = kind === 'account' ? accounts : inRow
    if (held?.kind !== kind) return names
    const others = without(names, held.name)
    return held.at === undefined ? others : others.toSpliced(held.at, 0, held.name)
  }
  const accountTabs = shown('account')
  const boxTabs = shown('box')

  /** Before something in the rows changes, so everything can glide to its new place. */
  const change = (from?: DOMRect) => {
    const all = [accountRow, boxRow].flatMap(({ current }) => [
      ...look(current!),
      ...look(current!.parentElement!),
    ])
    stood.current = new Map(all)
    start.current = from
  }
  const order = [...accountTabs, ...boxTabs].join('\n')
  useLayoutEffect(() => {
    const before = stood.current
    if (!before.size) return
    const how = held && FOLLOW
    for (const { current: nav } of [accountRow, boxRow]) {
      loosen(nav!)
      settle(nav!, before, how)
      settle(nav!.parentElement!, before, how)
      for (const tab of nav!.querySelectorAll<HTMLElement>('.tab')) {
        if (before.has(tab)) continue
        if (!start.current) {
          arrive(tab)
          continue
        }
        glide(tab, start.current)
        tab.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' })
      }
    }
    stood.current = new Map()
    start.current = undefined
  }, [order])

  const search = useCallback((next: Query | undefined) => {
    setWay('type')
    setQuery(next)
  }, [])
  const found = useRef<{ query: Query; account: string; ids: Set<string> }>(undefined)
  const rows = useMemo(() => {
    let mine = mails.filter((mail) => account === 'All' || mail.account === account)
    if (query) {
      const gone = (place: string) => place === 'trash' || place === 'spam'
      mine = mine.filter((mail) => !gone(mail.place))
      // What was found stays, also when reading it means that it isn't unread any more.
      if (found.current?.query !== query || found.current.account !== account) {
        const ids = new Set(mine.filter((mail) => fits(mail, query)).map((mail) => mail.id))
        found.current = { query, account, ids }
      }
      mine = mine.filter((mail) => found.current!.ids.has(mail.id))
    } else mine = mine.filter((mail) => isIn(mail, box))
    return mine.toSorted((a, b) => b.at - a.at)
  }, [mails, account, box, query])
  const words = useMemo(() => query?.text.split(/\s+/).filter(Boolean), [query])
  const readAll = (which: (mail: (typeof mails)[number]) => boolean) => () =>
    setMails(mails.map((mail) => (mail.unread && which(mail) ? { ...mail, unread: false } : mail)))

  const tabOf = (name: string) =>
    boxRow.current!.querySelector<HTMLElement>(`[data-name="${CSS.escape(name)}"]`)!

  const go = (name: string, word?: DOMRect) => {
    if (query) {
      setQuery(undefined)
      setLeft(left + 1)
    }
    if (name === box) return
    setWay(boxTabs.indexOf(name) < boxTabs.indexOf(box) && !word ? 'back' : 'on')
    // One that comes out of the menu brings its own card along.
    card.current = inRow.includes(name) ? cardAt(tabOf(box)) : undefined
    if (!boxes.includes(box)) vanish(tabOf(box))
    change(word && around(word))
    setBox(name)
  }

  const hide = (name: string) => {
    if (box === name) card.current = cardAt(tabOf(box))
    change()
    setBoxes(without(boxes, name))
    if (box === name) setBox(without(boxes, name)[0]!)
  }

  const move = (kind: Kind, name: string, by: -1 | 1) => {
    const names = kind === 'account' ? accounts : boxes
    const next = without(names, name).toSpliced(names.indexOf(name) + by, 0, name)
    change()
    if (kind === 'account') setAccounts(next)
    else setBoxes(next)
  }

  const pickUp =
    (kind: Kind, out?: boolean) => (name: string, e: PointerEvent, from: HTMLElement) => {
      // “All” is always the first one.
      if (name === 'All') return
      const others = without(kind === 'account' ? accounts : boxes, name)
      const home = (kind === 'account' ? accounts : inRow).indexOf(name)
      grab(e.nativeEvent, {
        kind,
        name,
        from,
        ...(out && { menu: from.closest<HTMLElement>('.menu')! }),
        on: name === (kind === 'account' ? account : box),
        nav: (kind === 'account' ? accountRow : boxRow).current!,
        others,
        ...(!out && { home }),
        fixed: kind === 'account' ? 1 : 0,
        // One mailbox always stays.
        ...(kind === 'box' && others.length && { dots: dots.current! }),
        leave: () => setMenu((open) => open && { ...open, away: true }),
        show: (next) => {
          change()
          setHeld(next)
        },
        drop: ({ at, into }) => {
          if (into) {
            if (!out) hide(name)
            setHeld(undefined)
          } else if (kind === 'account') setAccounts(others.toSpliced(at!, 0, name))
          else setBoxes(others.toSpliced(at!, 0, name))
        },
        done: () => setHeld(undefined),
      })
    }

  const below = (kind: 'more' | 'add') => (e: MouseEvent<HTMLElement>) => {
    const { left, width, bottom } = e.currentTarget.getBoundingClientRect()
    const at = { left: left + width / 2, top: bottom + 6, button: true }
    setMenu(menu?.kind === kind ? { ...menu, away: true } : { kind, name: '', at })
  }
  const here = (kind: Kind) => (name: string, e: MouseEvent<HTMLElement>) => {
    e.preventDefault()
    setMenu({ kind, name, at: { left: e.clientX, top: e.clientY } })
  }
  const contentOf = ({ kind, name }: Open) => {
    if (kind === 'add') return addMenu
    if (kind === 'more')
      return moreMenu({
        boxes: BOXES.filter((one) => !boxes.includes(one)),
        box,
        go,
        count: (name) =>
          waiting(
            mails.filter((mail) => account === 'All' || mail.account === account),
            name,
          ),
        pickUp: pickUp('box', true),
      })
    const names = kind === 'account' ? accounts : boxes
    const nth = names.indexOf(name)
    const moves = {
      left: nth > (kind === 'account' ? 1 : 0) && (() => move(kind, name, -1)),
      right: nth >= 0 && name !== 'All' && nth < names.length - 1 && (() => move(kind, name, 1)),
    }
    if (kind === 'account')
      return accountMenu({
        name,
        read: readAll((mail) => name === 'All' || mail.account === name),
        ...moves,
      })
    return boxMenu({
      name,
      read: readAll((mail) => isIn(mail, name) && (account === 'All' || mail.account === account)),
      ...moves,
      loud: !quiet.includes(name),
      toggle: () => setQuiet(quiet.includes(name) ? without(quiet, name) : [...quiet, name]),
      keep: nth < 0 && (() => setBoxes([...boxes, name])),
      hide:
        nth >= 0 &&
        boxes.length > 1 &&
        (() => putAway(tabOf(name), dots.current!, () => hide(name))),
    })
  }

  useLayoutEffect(() => {
    const now = accountRow.current!.querySelector<HTMLElement>('[aria-current]')!
    slide(last.current, now)
    last.current = now
  }, [account])
  useLayoutEffect(() => {
    if (card.current) slideCard(boxRow.current!, tabOf(box), card.current)
    card.current = undefined
  }, [box])

  // Only a demo, no mail is fetched here: it runs when the page opens and when the account changes.
  useEffect(() => {
    const done = setTimeout(() => {
      setSynced(account)
      setMails((all) =>
        all.some(({ id }) => id === LATEST.id) ? all : [{ ...LATEST, at: Date.now() }, ...all],
      )
    }, 2400)
    return () => clearTimeout(done)
  }, [account])

  const closed = useCallback(() => setMenu(undefined), [])

  const [warm, setWarm] = useState(true)
  useEffect(() => {
    let id = 0
    const next = (left: number) => {
      id = requestAnimationFrame(() => (left ? next(left - 1) : setWarm(false)))
    }
    next(20)
    const late = setTimeout(() => setWarm(false), 600)
    return () => {
      cancelAnimationFrame(id)
      clearTimeout(late)
    }
  }, [])

  return (
    <>
      <div className="row accounts">
        <Tabs
          ref={accountRow}
          label="Accounts"
          names={accountTabs}
          on={account}
          held={held?.name}
          pick={(name) => {
            setWay(accountTabs.indexOf(name) < accountTabs.indexOf(account) ? 'back' : 'on')
            setAccount(name)
          }}
          menu={here('account')}
          pickUp={pickUp('account')}
        />
        <span className="divider" />
        <IconButton
          icon="plus"
          label="Add account"
          open={menu?.kind === 'add' && !menu.away}
          onClick={below('add')}
        />
        <div className="end">
          <IconButton icon="min" label="Minimize" />
          <IconButton icon="max" label="Maximize" />
          <IconButton icon="close" label="Close" />
        </div>
      </div>
      <main className="card">
        <div className="row boxes">
          <Tabs
            ref={boxRow}
            label="Mailboxes"
            names={boxTabs}
            on={box}
            held={held?.name}
            pick={go}
            menu={here('box')}
            pickUp={pickUp('box')}
          />
          <span className="divider" />
          <IconButton
            ref={dots}
            icon="dots"
            label="More"
            open={(menu?.kind === 'more' && !menu.away) || !!held?.into}
            onClick={below('more')}
          />
          <div className="end">
            <Syncing on={synced !== account} />
            <Search search={search} over={left} />
            <button type="button" className="pill">
              <Sign name="write" size={16} />
              Write
            </button>
          </div>
        </div>
        <List
          mails={mails}
          rows={rows}
          box={box}
          view={`${account} ${query ? 'search' : box}`}
          way={way}
          {...(words && { words })}
          change={setMails}
        />
      </main>
      {warm && (
        <Menu
          faint
          label=""
          at={{ left: 400, top: 94, button: true }}
          content={contentOf({ kind: 'more', name: '', at: { left: 0, top: 0 } })}
          onClose={closed}
        />
      )}
      {menu && (
        <Menu
          key={`${menu.kind} ${menu.name} ${menu.at.left}`}
          label={
            { more: 'More', add: 'Add account', account: menu.name, box: menu.name }[menu.kind]
          }
          at={menu.at}
          away={!!menu.away}
          content={contentOf(menu)}
          onClose={closed}
        />
      )}
    </>
  )
}

function Tabs(props: {
  ref?: Ref<HTMLElement>
  label: string
  names: string[]
  on: string
  /** The one that is being dragged leaves only its place in the row. */
  held: string | undefined
  pick: (name: string) => void
  menu: (name: string, e: MouseEvent<HTMLElement>) => void
  pickUp: (name: string, e: PointerEvent, from: HTMLElement) => void
}) {
  return (
    <nav ref={props.ref} aria-label={props.label}>
      {props.names.map((name) => (
        <button
          key={name}
          type="button"
          className="tab"
          data-name={name}
          data-held={name === props.held || undefined}
          aria-current={name === props.on || undefined}
          onPointerDown={(e) => props.pickUp(name, e, e.currentTarget)}
          onContextMenu={(e) => props.menu(name, e)}
          onClick={(e) => {
            props.pick(name)
            e.currentTarget.scrollIntoView({
              behavior: 'smooth',
              block: 'nearest',
              inline: 'center',
            })
          }}
        >
          {name === 'All' && <Sign name="layers" size={16} />}
          {name}
        </button>
      ))}
    </nav>
  )
}

/** Only there while mail is being fetched, and a moment longer to say that it has worked. */
function Syncing({ on }: { on: boolean }) {
  const [was, setWas] = useState(on)
  const [done, setDone] = useState(false)
  if (was !== on) {
    setWas(on)
    setDone(!on)
  }
  useEffect(() => {
    if (!done) return
    const over = setTimeout(() => setDone(false), 1500)
    return () => clearTimeout(over)
  }, [done])
  const shown = on || done
  // On its way out it still says that it is done.
  const [ended, setEnded] = useState(false)
  if (shown && ended !== done) setEnded(done)
  return (
    <span
      className="syncing"
      role="status"
      aria-label={on ? 'Syncing' : 'Synced'}
      aria-hidden={!shown}
      data-on={shown || undefined}
      data-done={ended || undefined}
    >
      <svg className="sign" viewBox="0 0 24 24" width={16} height={16} aria-hidden>
        <circle className="line track" cx={12} cy={12} r={9} />
        <circle className="line ring" cx={12} cy={12} r={9} pathLength={1} />
        <path className="line tick" d="M8 12L11 15L16 10" pathLength={1} />
      </svg>
      <span aria-hidden>
        Sync
        <i>
          <b>ing</b>
          <b>ed</b>
        </i>
      </span>
    </span>
  )
}

function IconButton(props: {
  ref?: Ref<HTMLButtonElement>
  icon: SignName
  label: string
  /** Whether its menu is open. */
  open?: boolean
  onClick?: (e: MouseEvent<HTMLElement>) => void
}) {
  return (
    <button
      ref={props.ref}
      type="button"
      className="tab only-icon"
      aria-label={props.label}
      aria-expanded={props.open}
      data-icon={props.icon}
      onClick={props.onClick}
    >
      <Sign name={props.icon} />
    </button>
  )
}

// Kept, so a change to this file doesn’t start a second page.
const kept = (import.meta.hot?.data ?? {}) as { root?: Root }
kept.root ??= createRoot(document.getElementById('root')!)
kept.root.render(<Page />)
