import type { LeaveResult, ListTarget, Sort } from '../shared/types.ts'
import { useEffect, useRef, useState } from 'react'
import { UpdateTag } from './About.tsx'
import { BoxTabs, BoxTitle } from './Boxes.tsx'
import { compose } from './compose.ts'
import { bridge, engine } from './engine.ts'
import { count } from './format.ts'
import { Icon } from './icons.tsx'
import { Glide, Roll, Unfold } from './motion.tsx'
import { Search } from './Search.tsx'
import {
  act,
  fail,
  toast,
  get,
  goAccount,
  openMove,
  sortBy,
  openPanel,
  set,
  snooze,
  targets,
  toggleRead,
  toggleStar,
  useAccount,
  useApp,
} from './store.ts'
import { IconButton, Menu, WhenMenu } from './ui.tsx'

export function AccountTabs() {
  const accounts = useApp((s) => s.accounts)
  const accountId = useApp((s) => s.accountId)
  const adding = useApp((s) => s.route.name === 'add')
  const fullscreen = useApp((s) => s.fullscreen)
  const [menu, setMenu] = useState<{
    id: number
    x: number
    y: number
    tab: HTMLElement
  } | null>(null)
  const inset = bridge.platform === 'darwin' && !fullscreen
  return (
    <header className={inset ? 'accounts inset' : 'accounts'}>
      <nav aria-label="Accounts">
        <Glide jump />
        {accounts.length > 1 && (
          <button
            type="button"
            className="account every"
            aria-current={(!accountId && !adding) || undefined}
            onClick={() => goAccount(0)}
          >
            <Icon name="layers" size={15} />
            <span>All</span>
          </button>
        )}
        {accounts.map((account) => (
          <button
            key={account.id}
            type="button"
            className="account"
            aria-current={(account.id === accountId && !adding) || undefined}
            onClick={() => goAccount(account.id)}
            onContextMenu={(event) => {
              event.preventDefault()
              setMenu({
                id: account.id,
                x: event.clientX,
                y: event.clientY,
                tab: event.currentTarget,
              })
            }}
          >
            {(account.state === 'auth' || account.state === 'offline') && (
              <i className="trouble" data-tip={account.error} />
            )}
            <span>{account.email}</span>
            {account.unread > 0 && (
              <small>
                <Roll value={account.unread} text={count(account.unread)} />
              </small>
            )}
          </button>
        ))}
        {accounts.length > 0 && (
          <button
            type="button"
            className="add-account"
            aria-label="Add account"
            data-tip="Add account"
            aria-current={adding || undefined}
            onClick={() => set({ route: { name: 'add' } })}
          >
            <Icon name="plus" size={16} />
          </button>
        )}
      </nav>
      <UpdateTag />
      {menu && (
        <Menu
          anchor={menu}
          onClose={() => setMenu(null)}
          items={[
            {
              label: 'Check for mail',
              icon: 'refresh',
              run: () => void engine.sync(menu.id),
            },
            {
              label: 'Account settings',
              icon: 'settings',
              run: () => {
                goAccount(menu.id)
                openPanel(menu.id, menu.tab)
              },
            },
          ]}
        />
      )}
    </header>
  )
}

const SORTS: [Sort, string][] = [
  ['newest', 'Newest first'],
  ['oldest', 'Oldest first'],
  ['unread', 'Unread first'],
  ['starred', 'Starred first'],
  ['files', 'With files first'],
  ['sender', 'Sender, A to Z'],
  ['subject', 'Subject, A to Z'],
]

function RefreshButton() {
  const busy = useApp((s) =>
    s.accounts.some(
      (one) =>
        (!s.accountId || one.id === s.accountId) &&
        (one.state === 'connecting' || one.state === 'syncing'),
    ),
  )
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    if (!asked || busy) return
    const timer = setTimeout(() => setAsked(false), 700)
    return () => clearTimeout(timer)
  }, [asked, busy])
  return (
    <IconButton
      icon="refresh"
      label={bridge.platform === 'darwin' ? 'Check for mail  ⇧⌘N' : 'Check for mail'}
      data-busy={asked || undefined}
      onClick={() => {
        setAsked(true)
        void engine.sync(get().accountId)
      }}
    />
  )
}

function SortButton() {
  const sort = useApp((s) => s.settings?.sort ?? 'newest')
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  return (
    <>
      <IconButton
        icon="order"
        label={`Sort: ${SORTS.find(([one]) => one === sort)?.[1] ?? ''}`}
        aria-expanded={!!anchor}
        data-changed={sort !== 'newest' || undefined}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      />
      {anchor && (
        <Menu
          anchor={anchor}
          align="end"
          onClose={() => setAnchor(null)}
          items={SORTS.map(([one, label]) => ({
            label,
            current: one === sort,
            run: () => void sortBy(one),
          }))}
        />
      )}
    </>
  )
}

function Unsubscribe() {
  const button = useRef<HTMLButtonElement>(null)
  const selected = useApp((s) => s.selected)
  const [lists, setLists] = useState<ListTarget[]>([])
  const [busy, setBusy] = useState(false)
  useEffect(() => setLists([]), [selected])

  const preview = async () => {
    if (lists.length) return setLists([])
    try {
      const found = await engine.listsToLeave([...selected])
      if (selected !== get().selected) return
      if (!found.length) return toast('No new mailing lists in this selection')
      setLists(found)
    } catch (error) {
      fail(error)
    }
  }

  const leave = async (targets: ListTarget[], previous?: LeaveResult) => {
    setBusy(true)
    toast('Unsubscribing…')
    try {
      const result = await engine.leaveLists(targets)
      if (previous) {
        result.sent += previous.sent
        result.skipped += previous.skipped
        result.manual.push(...previous.manual)
      }
      const { sent, manual, failed, skipped } = result
      const summary = [
        sent && `${sent} unsubscribe request${sent === 1 ? '' : 's'} sent`,
        manual.length === 1
          ? `${manual[0]!.address.length < 42 ? manual[0]!.address : '1 list'} needs a browser`
          : manual.length && `${manual.length} lists need a browser`,
        skipped && `${skipped} skipped`,
        failed.length && `${failed.length} failed`,
      ]
        .filter(Boolean)
        .join(' · ')
      toast(
        summary,
        failed.length
          ? { label: 'Retry failed', run: () => void leave(failed, result) }
          : undefined,
        failed.length || manual.length ? 30_000 : 5000,
      )
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        className="text-button"
        disabled={busy}
        aria-expanded={!!lists.length}
        onClick={() => void preview()}
      >
        {busy ? 'Unsubscribing…' : 'Unsubscribe'}
      </button>
      {lists.length > 0 && button.current && (
        <Menu
          anchor={button.current}
          align="end"
          onClose={() => setLists([])}
          items={[
            {
              label: `Unsubscribe from ${lists.length} list${lists.length === 1 ? '' : 's'}`,
              run: () => void leave(lists),
            },
            { label: 'Cancel', run: () => {} },
          ]}
        />
      )}
    </>
  )
}

export function ListHeader() {
  const side = useApp((s) => s.settings?.layout === 'side')
  const searching = useApp((s) => s.searching)
  const picked = useApp((s) => s.selected.size)
  const unread = useApp((s) => s.page.rows.some((row) => row.unread && s.selected.has(row.id)))
  const clock = useRef<HTMLSpanElement>(null)
  const [snoozing, setSnoozing] = useState(false)

  if (picked)
    return (
      <div key="picked" className="bar">
        <div className="bar-left">
          <IconButton
            icon="x"
            label="Clear selection"
            onClick={() => set({ selected: new Set() })}
          />
          <span className="position">
            <Roll value={picked} text={String(picked)} /> selected
          </span>
        </div>
        <div className="bar-right">
          <Unsubscribe />
          <IconButton
            icon={unread ? 'check-circle' : 'mail-unread'}
            label={unread ? 'Mark as read  U' : 'Mark as unread  U'}
            onClick={() => void toggleRead()}
          />
          <IconButton icon="archive" label="Archive  E" onClick={() => void act('archive')} />
          <IconButton
            icon="folder"
            label="Move to a folder  V"
            data-move
            onClick={(event) => openMove(event.currentTarget, targets(), 'end')}
          />
          <span ref={clock}>
            <IconButton
              icon="clock"
              label="Snooze  H"
              data-snooze
              onClick={() => setSnoozing(true)}
            />
          </span>
          <IconButton icon="star" label="Star  S" onClick={() => void toggleStar()} />
          <IconButton icon="trash" label="Trash  #" onClick={() => void act('trash')} />
        </div>
        {snoozing && clock.current && (
          <WhenMenu
            title="Snooze until"
            anchor={clock.current}
            align="end"
            onClose={() => setSnoozing(false)}
            onPick={(at) => void snooze(at, targets())}
          />
        )}
      </div>
    )

  return (
    <div key="tabs" className="bar" data-searching={searching || undefined}>
      {side ? <BoxTitle /> : <BoxTabs />}
      <div className="bar-right">
        <Search />
        <RefreshButton />
        <SortButton />
        <IconButton icon="edit" label="New message  C" onClick={() => compose()} />
        <IconButton
          icon="settings"
          label="Settings  ⌘,"
          data-settings
          data-toggles
          onClick={() => (get().panel === null ? openPanel('main') : set({ panel: null }))}
        />
      </div>
    </div>
  )
}

export function Trouble() {
  const account = useAccount()
  if (!account || (account.state !== 'auth' && account.state !== 'offline')) return null
  const auth = account.state === 'auth'
  return (
    <Unfold>
      <div className="trouble-line" role="status">
        <Icon name="alert-circle" size={16} />
        <span>{auth ? account.error : `${account.error} Trying again.`}</span>
        <button
          type="button"
          className="text-button strong"
          onClick={(event) =>
            auth ? openPanel(account.id, event.currentTarget) : void engine.reconnect(account.id)
          }
        >
          {auth ? 'Fix it' : 'Try now'}
        </button>
      </div>
    </Unfold>
  )
}
