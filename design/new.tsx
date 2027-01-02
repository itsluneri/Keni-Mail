import './colors.css'
import './shape.css'
import './new.css'
import {
  lazy,
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  Suspense,
  type MouseEvent,
  type PointerEvent,
  type Ref,
} from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { AccountLabel, accountIcon, IconPick, setIcon } from './account-icon.tsx'
import { Add } from './add.tsx'
import { Ask } from './ask.tsx'
import { BoxPane } from './box.tsx'
import { Cards, tell, tells } from './cards.tsx'
import { Dialog, Drawer, useLinger } from './controls.tsx'
import { desk, openSettings, ui } from './desk.ts'
import { arrive, grab, loosen, putAway, type Held, type Kind } from './drag.ts'
import { look, settle } from './find-motion.ts'
import { Find } from './find.tsx'
import { fly, words as standing, type Words } from './fly.ts'
import { Finder } from './finder.tsx'
import { Gate, gate } from './gate.tsx'
import { Fresh, useFresh } from './fresh.tsx'
import { deedOf, isTyping, nameOfKey, type Deed } from './keymap.ts'
import { cardAt, slide, slideCard, type CardStart } from './line.ts'
import type { Way } from './list-motion.ts'
import { List } from './list.tsx'
import { mailboxSpace, popIn, popOut, type MailboxChange } from './mailbox-motion.ts'
import { change as changeMails, post, type Mail, type Query } from './mails.ts'
import { Menu, type At, type Content } from './menu.tsx'
import {
  accountMenu,
  addMenu,
  BOXES,
  boxMenu,
  boxOf,
  folderMenu,
  moreMenu,
  viewMenu,
} from './menus.ts'
import { GREETED, TOUCH } from './motion.ts'
import { SyncPane } from './phone.tsx'
import { Prefs } from './prefs.tsx'
import { sorted } from './rules.ts'
import { ownerOf, places, settings } from './settings.ts'
import { Side } from './side.tsx'
import { Sign, type SignName } from './signs.tsx'
import { isHere, NEEDS, type Sort } from './sorting.ts'
import { source, type Where, thinks, useThinks } from './source.ts'
import { followTheme } from './theme.ts'
import { Tip } from './tip.tsx'
import { Trial } from './trial.tsx'

// Most people see it once, so nobody else has to load it.
const Welcome = lazy(async () => ({ default: (await import('./welcome.tsx')).Welcome }))

// The search has nothing to do with the rows, so dragging in them doesn't draw it anew.
const Search = memo(Find)

type Open = {
  kind: 'more' | 'add' | 'folder' | 'view' | 'icon' | Kind
  name: string
  at: At
  away?: boolean
}

const without = (names: string[], name: string) => names.filter((one) => one !== name)
const FEW = [NEEDS, 'Inbox', 'Important', 'Drafts']

/** A window that only shows this one mail. */
let own: string | undefined

function Page() {
  const now = settings.use()
  const { panel, finder, asks } = ui.use()
  const ai = useThinks()
  const { folders, owners, layout, customs } = now
  const mades = customs.map(({ name }) => name)
  const side = layout === 'side'
  const accounts = useMemo(() => ['All', ...places(owners)], [owners])
  // Right before the mailboxes change sides, one last look at where they are.
  const sides = useRef<{ side: boolean; words?: Words }>({ side })
  if (sides.current.side !== side)
    sides.current = { side, ...(!ui.get().welcome && { words: standing() }) }
  useLayoutEffect(() => {
    if (sides.current.words) fly(sides.current.words, side)
    delete sides.current.words
  }, [side])
  const [account, setAccount] = useState('All')
  const [box, setBox] = useState('Inbox')
  const [synced, setSynced] = useState('')
  const [syncs, setSyncs] = useState(0)
  const setBoxes = (row: string[]) => settings.save({ row })
  const isReal = (name: string) =>
    BOXES.includes(name) || mades.includes(name) || folders.some((folder) => folder.name === name)
  const boxes = now.row.filter(isReal)
  // Somebody has taken the account out, or the folder one is in.
  if (!accounts.includes(account)) setAccount('All')
  if (!isReal(box)) setBox('Inbox')

  const [quiet, setQuiet] = useState<string[]>(['News'])
  const { all: mails } = post.use()
  const [query, setQuery] = useState<Query>()
  const [sort, setSort] = useState<Sort>('newest')
  const [way, setWay] = useState<Way>('on')
  const [left, setLeft] = useState(0)
  const [home, setHome] = useState(0)
  const [ask, setAsk] = useState<{ who: string }>()
  const [held, setHeld] = useState<Held>()
  const [menu, setMenu] = useState<Open>()
  const fresh = useFresh()
  const accountRow = useRef<HTMLElement>(null)
  const boxRow = useRef<HTMLElement>(null)
  const dots = useRef<HTMLButtonElement>(null)
  const last = useRef<HTMLElement>(null)
  const stood = useRef<{ before: Map<Element, DOMRect>; mailbox?: MailboxChange }>(undefined)
  // And from where the card of the open mailbox glides to the next one.
  const card = useRef<CardStart>(undefined)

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
  const setAccounts = (names: string[]) =>
    settings.save({
      owners: names.flatMap((name) => owners.filter(({ address }) => address === name)),
    })

  /** Before something in the rows changes, so everything can glide to its new place. */
  const change = (mailbox?: MailboxChange) => {
    const all = [accountRow, boxRow].flatMap(({ current }) =>
      current ? [...look(current), ...look(current.parentElement!)] : [],
    )
    stood.current = { before: new Map(all), mailbox }
  }
  const order = [...accountTabs, ...boxTabs].join('\n')
  useLayoutEffect(() => {
    if (!stood.current) return
    const { before, mailbox } = stood.current
    stood.current = undefined
    const how = held && TOUCH
    for (const { current: nav } of [accountRow, boxRow]) {
      if (!nav) continue
      loosen(nav)
      settle(nav, before, how)
      const pop = nav === boxRow.current && mailbox
      settle(nav.parentElement!, before, pop ? mailboxSpace[pop] : how)
      for (const tab of nav.querySelectorAll<HTMLElement>('.tab')) {
        if (before.has(tab)) continue
        if (pop) popIn(tab, pop)
        else arrive(tab)
      }
    }
  }, [order])

  const search = useCallback((next: Query | undefined) => {
    setWay('type')
    setQuery(next)
  }, [])
  const at = useMemo((): Where => ({ account, box, query, sort }), [account, box, query, sort])
  useLayoutEffect(() => source.look?.(at), [at])
  const got = useMemo(() => source.rows(at, mails), [at, mails, now])
  // Real mails take a moment. Until they are here, the ones from before stay.
  const shownNow = useRef<Where & { rows: Mail[] }>({ ...at, rows: [] })
  if (
    got &&
    (shownNow.current.rows !== got ||
      shownNow.current.box !== box ||
      shownNow.current.account !== account)
  )
    shownNow.current = { ...at, rows: got }
  const seen = shownNow.current
  const { rows } = seen
  const words = useMemo(() => seen.query?.text.split(/\s+/).filter(Boolean), [seen.query])
  const readAll =
    (which: (mail: Mail) => boolean, where?: [account: string, box: string]) => () => {
      if (where) source.readAll?.(...where)
      changeMails(
        post
          .get()
          .all.map((mail) => (mail.unread && which(mail) ? { ...mail, unread: false } : mail)),
      )
    }
  const isMine = (mail: Mail) =>
    account === 'All' || mail.account === account || (!ownerOf(account) && rows.includes(mail))
  /** The number next to a mailbox. “Important” leaves out those where nobody waits for you. */
  const count = (name: string) =>
    now.numbers === 'off' || (now.numbers === 'few' && BOXES.includes(name) && !FEW.includes(name))
      ? 0
      : source.count(account, name, mails)

  const tabOf = (name: string) =>
    boxRow.current?.querySelector<HTMLElement>(`[data-name="${CSS.escape(name)}"]`)

  const go = (name: string) => {
    if (query) {
      setQuery(undefined)
      setLeft(left + 1)
    }
    if (name === box) return setHome(home + 1)
    const all = side ? [...boxes, ...BOXES, ...mades] : boxTabs
    const next = all.indexOf(name)
    setWay(next >= 0 && next < all.indexOf(box) ? 'back' : 'on')
    // Only the permanent tabs share a sliding card. A temporary mailbox takes its card with it.
    const tab = tabOf(box)
    const leaving = tab && !boxes.includes(box)
    const entering = !side && !boxes.includes(name)
    card.current = tab && !leaving && !entering ? cardAt(tab) : undefined
    if (leaving) {
      popOut(tab)
      change(entering ? 'swap' : 'close')
    } else if (entering) change('open')
    setBox(name)
  }
  const goAccount = (name: string) => {
    if (name === account) return setHome(home + 1)
    setWay(accountTabs.indexOf(name) < accountTabs.indexOf(account) ? 'back' : 'on')
    setAccount(name)
  }

  const hide = (name: string) => {
    const tab = tabOf(name)
    if (box === name && tab) card.current = cardAt(tab)
    change()
    setBoxes(without(boxes, name))
    if (box === name) setBox(without(boxes, name)[0]!)
  }

  const move = (kind: Kind, name: string, by: -1 | 1) => {
    const names = kind === 'account' ? owners.map(({ address }) => address) : boxes
    const next = without(names, name).toSpliced(names.indexOf(name) + by, 0, name)
    change()
    if (kind === 'account') setAccounts(next)
    else setBoxes(next)
  }

  const pickUp =
    (kind: Kind, out?: boolean) => (name: string, e: PointerEvent, from: HTMLElement) => {
      // “All” is always the first one, and an address stays with the account its mail lands in.
      if (kind === 'account' && !ownerOf(name)) return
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

  const under = (button: Element): At => {
    const { left, width, top, bottom } = button.getBoundingClientRect()
    // On the side it stands right above the buttons, on the same line as all mailboxes.
    const list = side && button.closest('.side')
    return list
      ? { left: list.getBoundingClientRect().left, top: top - 6, up: true }
      : { left: left + width / 2, top: Math.min(bottom + 6, innerHeight - 40 || top), button: true }
  }
  const below = (kind: 'more' | 'add' | 'folder' | 'view') => (e: MouseEvent<HTMLElement>) =>
    setMenu(
      menu?.kind === kind && !menu.away
        ? { ...menu, away: true }
        : { kind, name: '', at: under(e.currentTarget) },
    )
  const here = (kind: Kind) => (name: string, e: MouseEvent<HTMLElement>) => {
    e.preventDefault()
    setMenu({ kind, name, at: { left: e.clientX, top: e.clientY } })
  }
  const contentOf = ({ kind, name, at }: Open): Content => {
    if (kind === 'add') return addMenu
    if (kind === 'view') return viewMenu({ sort, sortBy: setSort })
    if (kind === 'folder')
      return folderMenu((folder) => {
        setWay('on')
        change()
        setBox(folder)
      })
    if (kind === 'more')
      return moreMenu({
        side,
        boxes: [...BOXES, ...mades].filter((one) => !boxes.includes(one)),
        folders: folders.filter((one) => !boxes.includes(one.name)),
        box,
        go,
        count,
        pickUp: pickUp('box', true),
        fresh,
      })
    const instead = (kind: Open['kind']) => () => setMenu({ kind, name, at: { ...at } })
    if (kind === 'icon')
      return {
        title: 'Icon',
        back: instead('account'),
        body: () => <IconPick address={name} />,
        sheet: [],
        // Always there, so the menu keeps its size while one tries them.
        base: [
          {
            label: 'No icon',
            icon: 'remove',
            on: !accountIcon(name),
            stays: true,
            run: () => setIcon(name, undefined),
          },
        ],
      }
    const names = kind === 'account' ? owners.map(({ address }) => address) : boxes
    const nth = names.indexOf(name)
    const moves = {
      down: side && kind === 'box',
      left: nth > 0 && (() => move(kind as Kind, name, -1)),
      right:
        nth >= 0 && name !== 'All' && nth < names.length - 1 && (() => move(kind as Kind, name, 1)),
    }
    if (kind === 'account')
      return accountMenu({
        name,
        read: readAll((mail) => name === 'All' || mail.account === name, [name, 'Inbox']),
        icon: instead('icon'),
        ...moves,
      })
    return boxMenu({
      name,
      read: readAll((mail) => isHere(mail, name) && isMine(mail), [account, name]),
      ...moves,
      loud: !quiet.includes(name),
      toggle: () => setQuiet(quiet.includes(name) ? without(quiet, name) : [...quiet, name]),
      keep: nth < 0 && (() => setBoxes([...boxes, name])),
      hide:
        nth >= 0 &&
        boxes.length > 1 &&
        (() => {
          const tab = tabOf(name)
          if (tab && dots.current) putAway(tab, dots.current, () => hide(name))
          else hide(name)
        }),
      folder: folders.some((one) => one.name === name),
      own: customs.find((one) => one.name === name)?.id,
    })
  }

  useLayoutEffect(() => {
    const it = accountRow.current!.querySelector<HTMLElement>('[aria-current]')!
    slide(last.current, it)
    last.current = it
  }, [account])
  useLayoutEffect(() => {
    const tab = tabOf(box)
    const from = card.current
    card.current = undefined
    if (from && tab) return slideCard(boxRow.current!, tab, from)
  }, [box, order, side])

  // Only a demo, no mail is fetched here: it runs when the page opens, when the account changes, and when
  // somebody asks for it.
  useEffect(() => {
    const { latest } = source
    if (own || !latest) return
    const done = setTimeout(
      () => {
        setSynced(account)
        if (desk.all().some(({ id }) => id === latest.id)) return
        const mail = sorted({ ...latest, at: Date.now() })
        changeMails([mail, ...post.get().all])
        // One that comes in right before one's eyes needs no card.
        if (tells(mail) && (desk.reading() || !isHere(mail, box))) tell(mail)
      },
      syncs ? 1400 : 2400,
    )
    return () => clearTimeout(done)
  }, [account, syncs])

  // What the others may ask for.
  const reads = readAll((mail) => rows.includes(mail), query ? undefined : [account, box])
  useLayoutEffect(() => {
    Object.assign(desk, {
      go,
      account: goAccount,
      boxes: () => boxes,
      find: (who: string) => setAsk({ who }),
      sync: () => {
        if (source.sync) return source.sync(account)
        setSynced('')
        setSyncs(syncs + 1)
      },
      test: () =>
        source.test ? source.test() : tell({ ...source.latest!, id: 'test', at: Date.now() }),
    })
  })

  // The keys that work everywhere. Everything about a mail stands in list.tsx.
  const press = (e: KeyboardEvent) => {
    const { locked, signIns } = gate.get()
    if (panel || finder || ui.get().welcome || locked || signIns.length) return
    const deed = deedOf(e)
    const [, ctrl, digit] = /^(Ctrl )?(\d)$/.exec(nameOfKey(e)) ?? []
    const run = (does: () => void) => {
      e.preventDefault()
      setMenu(undefined)
      does()
    }
    if (deed === 'finder') return run(() => ui.save({ finder: true }))
    if (deed === 'ask' && thinks()) return run(() => ui.save({ asks: !asks }))
    if (deed === 'settings') return run(() => openSettings())
    if (ctrl) return accounts[Number(digit)] && run(() => goAccount(accounts[Number(digit)]!))
    if (isTyping(e) || document.querySelector('.menu:not([inert]), .viewer')) return
    if (deed === 'keys') run(() => openSettings('keys'))
    else if (digit && boxes[Number(digit) - 1]) run(() => go(boxes[Number(digit) - 1]!))
    else if (deed === 'seen' && !desk.reading()) {
      e.stopImmediatePropagation()
      run(reads)
      desk.say({ text: `Everything in ${query ? 'here' : box} is read`, icon: 'seen' })
    }
  }
  const pressed = useRef(press)
  useLayoutEffect(() => {
    pressed.current = press
  })
  useEffect(() => {
    const down = (e: KeyboardEvent) => pressed.current(e)
    addEventListener('keydown', down, true)
    return () => removeEventListener('keydown', down, true)
  }, [])

  useLayoutEffect(() => {
    const { dataset } = document.getElementById('root')!
    if (side) dataset.side = ''
    else delete dataset.side
    if (own) dataset.own = ''
    if (now.top || own) delete dataset.bare
    else dataset.bare = ''
  }, [side, now.top])

  const closed = useCallback(() => setMenu(undefined), [])
  const syncing = source.syncing ? source.syncing(account) : synced !== account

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
      <div className="row accounts" data-off={!now.top || undefined}>
        <Tabs
          ref={accountRow}
          label="Accounts"
          accounts
          names={accountTabs}
          on={account}
          held={held?.name}
          pick={goAccount}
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
          <Trial />
          <IconButton icon="min" label="Minimize" onClick={() => source.window?.('min')} />
          <IconButton icon="max" label="Maximize" onClick={() => source.window?.('max')} />
          <IconButton icon="close" label="Close" onClick={() => source.window?.('close')} />
        </div>
      </div>
      <Drawer open={side} className="side-drawer">
        <Side
          mine={boxes.map(boxOf)}
          others={[...BOXES, ...mades].filter((one) => !boxes.includes(one)).map(boxOf)}
          folders={folders
            .filter((one) => !boxes.includes(one.name))
            .map(({ name }) => boxOf(name))}
          box={query ? '' : box}
          count={count}
          go={go}
          menu={here('box')}
          move={(name, to) => setBoxes(without(boxes, name).toSpliced(to, 0, name))}
          more={below('more')}
          open={menu?.kind === 'more' && !menu.away}
          folder={below('folder')}
          fresh={fresh}
        />
      </Drawer>
      <main className="card" data-ai={ai || undefined}>
        <div className="row boxes">
          {side ? (
            <h1 className="box-name">{query ? 'Search' : box}</h1>
          ) : (
            <>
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
                open={
                  (!!menu && ['more', 'folder'].includes(menu.kind) && !menu.away) || !!held?.into
                }
                onClick={below('more')}
              />
            </>
          )}
          <div className="end">
            <Syncing on={syncing} />
            <Search search={search} over={left} ask={ask} />
            <IconButton
              icon="sliders"
              label="View"
              tip
              open={menu?.kind === 'view' && !menu.away}
              onClick={below('view')}
            />
            <span className="slot" data-on={ai || undefined} inert={!ai}>
              <IconButton
                icon="ask"
                label="Ask AI"
                tip
                deed="ask"
                on={asks}
                onClick={() => ui.save({ asks: !asks })}
              />
            </span>
            <button type="button" className="pill" onClick={() => desk.toggleWrite()}>
              <Sign name="write" size={16} />
              Write
            </button>
          </div>
        </div>
        <List
          mails={mails}
          rows={rows}
          box={seen.box}
          account={seen.account}
          sort={seen.sort}
          syncing={syncing || !got}
          view={`${seen.account} ${seen.query ? 'search' : seen.box}`}
          way={way}
          {...(words && { words })}
          {...(own && { own })}
          home={home}
          find={(who) => setAsk({ who })}
        />
      </main>
      <Ask />
      <Cards />
      <Tip />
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
            {
              more: 'More',
              add: 'Add account',
              view: 'View',
              folder: 'New folder',
              icon: `Icon for ${menu.name}`,
              account: menu.name,
              box: menu.name,
            }[menu.kind]
          }
          at={menu.at}
          away={!!menu.away}
          content={contentOf(menu)}
          onClose={closed}
        />
      )}
      <Dialogs />
    </>
  )
}

/** What lies over the page: one dialog at a time, or the field to do anything. They share the veil behind them. */
function Dialogs() {
  const { panel, finder, welcome } = ui.use()
  const shown = useLinger(panel)
  const greets = useLinger(welcome || undefined, GREETED + 100)
  // Whoever came from the settings gets back there.
  const leave = () =>
    ui.save({
      panel:
        panel?.name === 'sync'
          ? { name: 'settings', tab: 'phone' }
          : panel?.name === 'box' && panel.back
            ? { name: 'settings', tab: 'view', inside: 'row' }
            : panel?.name === 'add' && panel.back
              ? { name: 'settings', tab: 'accounts' }
              : undefined,
    })
  return (
    <>
      <div
        className="veil"
        data-there={!!panel || finder || undefined}
        onPointerDown={() => (finder ? ui.save({ finder: false }) : leave())}
      />
      {shown?.name === 'settings' && (
        <Dialog key="settings" label="Settings" wide={760} tall={580} gone={!panel} close={leave}>
          <Prefs at={shown} leave={leave} />
        </Dialog>
      )}
      {shown?.name === 'add' && (
        <Dialog key="add" label="Add account" wide={540} gone={!panel} close={leave}>
          <Add at={shown} leave={leave} />
        </Dialog>
      )}
      {shown?.name === 'sync' && (
        <Dialog key="sync" label="Sync with your phone" wide={340} gone={!panel} close={leave}>
          <SyncPane leave={leave} />
        </Dialog>
      )}
      {shown?.name === 'box' && (
        <Dialog
          key="box"
          label={shown.id ? 'Edit mailbox' : 'New mailbox'}
          wide={560}
          tall={526}
          gone={!panel}
          close={leave}
        >
          <BoxPane id={shown.id} leave={leave} />
        </Dialog>
      )}
      {shown?.name === 'news' && (
        <Dialog key="news" label="What’s new" wide={760} tall={680} gone={!panel} close={leave}>
          <Fresh leave={leave} />
        </Dialog>
      )}
      <Finder />
      {greets && (
        <Suspense fallback={null}>
          <Welcome />
        </Suspense>
      )}
      <Gate />
    </>
  )
}

function Tabs(props: {
  ref?: Ref<HTMLElement>
  label: string
  /** An account can have an icon, and in compact mode that is all one sees of it. */
  accounts?: boolean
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
          {...(props.accounts &&
            accountIcon(name)?.compact && { 'data-tip': name, 'aria-label': name })}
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
          {props.accounts && name !== 'All' ? <AccountLabel address={name} /> : name}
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
  /** Says what it is when the mouse rests on it, with the key for it. */
  tip?: boolean
  deed?: Deed
  /** Whether its menu is open, or what it turns on is there. */
  open?: boolean
  on?: boolean
  onClick?: (e: MouseEvent<HTMLElement>) => void
}) {
  return (
    <button
      ref={props.ref}
      type="button"
      className="tab only-icon"
      aria-label={props.label}
      aria-expanded={props.open}
      aria-pressed={props.on}
      data-icon={props.icon}
      data-tip={props.tip ? props.label : undefined}
      data-deed={props.deed}
      onClick={props.onClick}
    >
      <Sign name={props.icon} />
    </button>
  )
}

// Kept, so a change to this file doesn’t start a second page.
const kept = (import.meta.hot?.data ?? {}) as { root?: Root }
/** Shows the page. `only` is the one mail this window is for. */
export function start(only?: string) {
  own = only
  followTheme()
  kept.root ??= createRoot(document.getElementById('root')!)
  kept.root.render(<Page />)
}
if (kept.root) kept.root.render(<Page />)
