import { useState } from 'react'
import { leaveSelected } from './leave.ts'
import type { NamedList } from './listNames.ts'
import { Menu } from './ui.tsx'

export function LeaveMenu({
  anchor,
  lists,
  onClose,
}: {
  anchor: { x: number; y: number }
  lists: NamedList[]
  onClose(): void
}) {
  const [excluded, setExcluded] = useState(new Set<number>())
  const checked = lists.filter(({ target }) => !excluded.has(target.messageId))

  return (
    <Menu
      anchor={anchor}
      onClose={onClose}
      items={[
        { title: 'Mailing lists' },
        ...lists.map(({ target: { messageId }, label }) => ({
          label,
          checked: !excluded.has(messageId),
          run: () => {
            const next = new Set(excluded)
            if (!next.delete(messageId)) next.add(messageId)
            setExcluded(next)
          },
        })),
        'line',
        {
          label: 'Unsubscribe',
          icon: 'mail-open',
          disabled: !checked.length,
          preventClickThrough: true,
          run: () => void leaveSelected(checked.map((one) => one.target)),
        },
        { label: 'Cancel', run: () => {} },
      ]}
    />
  )
}
