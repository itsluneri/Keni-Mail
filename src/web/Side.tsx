import { useState } from 'react'
import { UpdateTag } from './About.tsx'
import { Avatar, siteFor } from './Avatar.tsx'
import { BoxSide, SideMore } from './Boxes.tsx'
import { compose } from './compose.ts'
import { bridge } from './engine.ts'
import { count } from './format.ts'
import { Icon } from './icons.tsx'
import { goAccount, openPanel, set, useAccount, useApp } from './store.ts'
import { tip } from './Tip.tsx'
import { Menu } from './ui.tsx'

const isStuck = (state: string) => state === 'auth' || state === 'offline'

/** The account you are looking at. The others are one click away. */
function Switcher() {
  const account = useAccount()
  const accounts = useApp((s) => s.accounts)
  const adding = useApp((s) => s.route.name === 'add')
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const stuck = accounts.find((one) => isStuck(one.state) && (!account || one.id === account.id))
  const other = !stuck && accounts.some((one) => isStuck(one.state))
  const name = account?.email ?? 'All accounts'
  const close = () => setAnchor(null)
  return (
    <>
      <button
        type="button"
        className="switcher"
        aria-label={`Account: ${name}`}
        aria-haspopup="menu"
        aria-expanded={!!anchor}
        data-tip={name}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      >
        <Avatar site={account ? siteFor({ name: '', address: account.email }) : ''} size={16}>
          <Icon name={account ? 'at-sign' : 'layers'} size={16} />
        </Avatar>
        <span>{name}</span>
        {(stuck || other) && <i className="trouble" data-tip={stuck?.error} />}
        <Icon name="chevron-down" size={12} />
      </button>
      {anchor && (
        <Menu
          anchor={anchor}
          onClose={close}
          items={[
            ...(accounts.length > 1
              ? [
                  {
                    label: 'All accounts',
                    icon: 'layers' as const,
                    current: !account && !adding,
                    run: () => goAccount(0),
                  },
                ]
              : []),
            ...accounts.map((one) => ({
              label: one.email,
              icon: isStuck(one.state) ? ('alert-circle' as const) : ('at-sign' as const),
              ...(isStuck(one.state) ? { color: 'orange' } : {}),
              ...(one.unread > 0 ? { hint: count(one.unread) } : {}),
              current: one.id === account?.id && !adding,
              run: () => goAccount(one.id),
            })),
            'line',
            {
              label: 'Add account',
              icon: 'plus',
              run: () => set({ route: { name: 'add' } }),
            },
            {
              label: account ? 'Account settings' : 'Manage accounts',
              icon: 'settings',
              run: () => openPanel(account ? account.id : 'accounts'),
            },
          ]}
        />
      )}
    </>
  )
}

/** Everything that stays put on the left: the account, writing, the mailboxes and settings. */
export function Side() {
  const fullscreen = useApp((s) => s.fullscreen)
  const inset = bridge.platform === 'darwin' && !fullscreen
  return (
    <div className={inset ? 'side inset' : 'side'}>
      <Switcher />
      <button
        type="button"
        className="side-new"
        {...tip('New message  C')}
        onClick={() => compose()}
      >
        <Icon name="plus" size={16} />
        <span>New message</span>
      </button>
      <BoxSide />
      <footer className="side-foot">
        <UpdateTag />
        <div>
          <button
            type="button"
            className="side-row"
            data-settings
            {...tip('Settings  ⌘,')}
            onClick={() => openPanel('main')}
          >
            <Icon name="settings" size={16} />
            <span>Settings</span>
          </button>
          <SideMore />
        </div>
      </footer>
    </div>
  )
}
