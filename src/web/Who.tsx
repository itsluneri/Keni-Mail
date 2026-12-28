import { useState } from 'react'
import type { Address, Category } from '../shared/types.ts'
import { Avatar } from './Avatar.tsx'
import { compose } from './compose.ts'
import { nameOf } from './format.ts'
import { senderItems } from './groups.ts'
import { bridge } from './engine.ts'
import { fail, goView, openSearch } from './store.ts'
import { IconButton, Menu } from './ui.tsx'

export function WhoHead({ who, site }: { who: Address; site: string }) {
  const name = nameOf(who)
  const [copied, setCopied] = useState(false)
  const take = () =>
    bridge.copy(who.address).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    }, fail)
  return (
    <div className="who">
      <Avatar site={site} size={32} />
      <span>
        <strong>{name}</strong>
        {name !== who.address && <small>{who.address}</small>}
      </span>
      <IconButton
        icon={copied ? 'check' : 'copy'}
        label={copied ? 'Copied' : 'Copy address'}
        data-done={copied || undefined}
        onClick={() => void take()}
      />
    </div>
  )
}

export function WhoMenu({
  who,
  site,
  anchor,
  accountId,
  category,
  align,
  onClose,
}: {
  who: Address
  site: string
  anchor: HTMLElement | { x: number; y: number }
  align?: 'start' | 'end'
  accountId: number
  category: Category
  onClose(): void
}) {
  return (
    <Menu
      anchor={anchor}
      {...(align ? { align } : {})}
      onClose={onClose}
      head={<WhoHead who={who} site={site} />}
      items={[
        { label: 'Write a message', icon: 'edit', run: () => compose({ to: [who] }) },
        {
          label: 'See all their mail',
          icon: 'search',
          run: () => {
            openSearch()
            goView({ kind: 'search', query: `from:${who.address}` })
          },
        },
        'line',
        ...senderItems(who, accountId, category),
      ]}
    />
  )
}
