import type { Sort } from '../shared/types.ts'
import { useEffect, useRef, useState } from 'react'
import { UpdateTag } from './About.tsx'
import { BoxTabs, BoxTitle } from './Boxes.tsx'
import { compose } from './compose.ts'
import { bridge, engine } from './engine.ts'
import { count } from './format.ts'
import { Icon, type IconName } from './icons.tsx'
import { Roll, Shift, Unfold, useShift } from './motion.tsx'
import { Search, SearchButton } from './Search.tsx'
import {
  saveSettings,
  act,
  get,
  extras,
  goAccount,
  openMove,
  sortBy,
  openPanel,
  readAll,
  set,
  snooze,
  targets,
  toggleRead,
  toggleStar,
  useAccount,
  useApp,
} from './store.ts'
import { tip } from './Tip.tsx'
import { IconButton, Menu, WhenMenu } from './ui.tsx'

export function AccountTabs() {
  const accounts = useApp((s) => s.accounts)
  const accountId = useApp((s) => s.accountId)
  const adding = useApp((s) => s.route.name === 'add')
  const fullscreen = useApp((s) => s.fullscreen)
  const [menu, setMenu] = useState<{
    id: number
    address: string
    x: number
    y: number
    tab: HTMLElement
  } | null>(null)
  const inset = bridge.platform === 'darwin' && !fullscreen
  const list = useRef<HTMLElement>(null)
  const only = useApp((s) => s.only)
  const tabs = accounts.flatMap((account) => [
    {
      account,
      address: '',
      unread: account.unread,
      trouble: account.state === 'auth' || account.state === 'offline' ? account.error : '',
    },
    ...extras(account).map((one) => ({
      account,
      address: one.address,
      unread: one.unread ?? 0,
      trouble: one.health?.warnings.find((it) => !it.hushed)?.title ?? '',
    })),
  ])
  useShift(list, tabs.map((one) => one.account.id + one.address).join())
  return (
    <header className={inset ? 'accounts inset' : 'accounts'}>
      <nav ref={list} aria-label="Accounts">
        {accounts.length > 1 && (
          <button
            type="button"
            className="account every"
            aria-current={(!accountId && !adding) || undefined}
            onClick={() => goAccount(0)}
          >
            <Icon name="layers" size={16} />
            <span>All</span>
          </button>
        )}
        {tabs.map(({ account, address, unread, trouble }) => (
          <button
            key={account.id + address}
            type="button"
            className="account"
            aria-current={(account.id === accountId && address === only && !adding) || undefined}
            onClick={() => goAccount(account.id, address)}
            onContextMenu={(event) => {
              event.preventDefault()
              setMenu({
                id: account.id,
                address,
                x: event.clientX,
                y: event.clientY,
                tab: event.currentTarget,
              })
            }}
          >
            {trouble && <i className="trouble" data-tip={trouble} />}
            <span>{address || account.email}</span>
            {unread > 0 && (
              <small>
                <Roll value={unread} text={count(unread)} />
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
              label: menu.address ? 'Address settings' : 'Account settings',
              icon: 'settings',
              run: () => {
                goAccount(menu.id, menu.address)
                openPanel(menu.address ? `address:${menu.address}` : menu.id, menu.tab)
              },
            },
          ]}
        />
      )}
    </header>
  )
}

const SORTS: [Sort, string, IconName][] = [
  ['newest', 'Newest first', 'arrow-down'],
  ['oldest', 'Oldest first', 'arrow-up'],
  ['unread', 'Unread first', 'mail-unread'],
  ['starred', 'Starred first', 'star'],
  ['files', 'With files first', 'paperclip'],
  ['sender', 'Sender, A to Z', 'user'],
  ['subject', 'Subject, A to Z', 'type'],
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
          onClose={() => setAnchor(null)}
          items={[
            { title: 'Sort by' },
            ...SORTS.map(([one, label, icon]) => ({
              label,
              icon,
              current: one === sort,
              run: () => void sortBy(one),
            })),
            'line',
            {
              label: 'Mark all as read',
              icon: 'mail-check',
              hint: '⇧U',
              run: () => void readAll(),
            },
          ]}
        />
      )}
    </>
  )
}

export function ListHeader() {
  const side = useApp((s) => s.settings?.layout === 'side')
  const ai = useApp((s) => !!s.settings?.ai)
  const asking = useApp((s) => !!s.settings?.aiSide)
  const searching = useApp((s) => s.searching)
  const reading = useApp((s) => s.route.name !== 'list')
  const picked = useApp((s) => (s.route.name === 'list' ? s.selected.size : 0))
  const unread = useApp((s) => s.page.rows.some((row) => row.unread && s.selected.has(row.id)))
  const clock = useRef<HTMLSpanElement>(null)
  const [snoozing, setSnoozing] = useState(false)
  const moving = useApp((s) => !!s.moving)

  if (picked)
    return (
      <div key="picked" className="bar">
        <div className="bar-left">
          <IconButton
            icon="x"
            label="Clear selection"
            onClick={() => set({ selected: new Set() })}
          />
          <span className="bar-title">
            <Roll value={picked} text={String(picked)} /> selected
          </span>
        </div>
        <div className="bar-right">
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
            aria-expanded={moving}
            onClick={(event) => openMove(event.currentTarget)}
          />
          <span ref={clock}>
            <IconButton
              icon="clock"
              label="Snooze  H"
              data-snooze
              aria-expanded={snoozing}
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
            onClose={() => setSnoozing(false)}
            onPick={(at) => void snooze(at, targets())}
          />
        )}
      </div>
    )

  return (
    <div key="tabs" className="bar" data-searching={searching || undefined}>
      <Search names={side ? <BoxTitle /> : <BoxTabs />} />
      <Shift className="bar-right" now={String(ai)}>
        <SearchButton />
        <RefreshButton />
        <SortButton />
        {ai && (
          <IconButton
            icon="ask"
            label="Ask  ⌘J"
            aria-pressed={asking}
            onClick={() => void saveSettings({ aiSide: !asking })}
          />
        )}
        {!side && (
          <IconButton
            icon="settings"
            label="Settings  ⌘,"
            data-settings
            onClick={() => openPanel('main')}
          />
        )}
        {!side && (
          <button
            type="button"
            className="write"
            data-calm={reading || undefined}
            {...tip('New message  C')}
            onClick={() => compose()}
          >
            <Icon name="edit" size={16} />
            <span>Write</span>
          </button>
        )}
      </Shift>
    </div>
  )
}

export function Trouble() {
  const account = useAccount()
  const auth = account?.state === 'auth'
  return (
    <Unfold key={account?.id ?? 0} open={auth || account?.state === 'offline'}>
      {account && (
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
      )}
    </Unfold>
  )
}
