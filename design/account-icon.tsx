import './account-icon.css'
import { useRef } from 'react'
import { settings } from './settings.ts'
import { Sign, type SignName } from './signs.tsx'

/** What an account can have in front of its address. Only a few, one for each kind of mailbox people have. */
const ICONS = [
  ['from', 'Personal'],
  ['briefcase', 'Work'],
  ['building', 'Business'],
  ['home', 'Family'],
  ['teddy', 'Kids'],
  ['school', 'School'],
  ['cart', 'Shopping'],
  ['wallet', 'Money'],
  ['plane', 'Travel'],
  ['rocket', 'Projects'],
] as const satisfies [SignName, string][]

/** The icon of an account, if it has one the app still knows, and whether that is all one sees of it. */
export function accountIcon(address: string) {
  const mine = settings.get().accountIcons[address]
  const icon = ICONS.find(([name]) => name === mine?.icon)?.[0]
  return icon && { icon, compact: !!mine?.compact }
}

/** Without an icon there is nothing to shrink to, so compact mode goes along with it. */
export function setIcon(address: string, next: { icon?: string; compact?: boolean } | undefined) {
  const { [address]: mine, ...others } = settings.get().accountIcons
  const icon = next?.icon ?? mine?.icon
  settings.save({
    accountIcons:
      next && icon
        ? { ...others, [address]: { icon, compact: next.compact ?? mine?.compact ?? false } }
        : others,
  })
}

/** What stands in the tab of an account. */
export function AccountLabel({ address }: { address: string }) {
  const mine = accountIcon(address)
  // One that is taken away stays until its place has closed.
  const last = useRef(mine?.icon)
  if (mine) last.current = mine.icon
  return (
    <>
      <span className="account-sign" data-on={mine ? '' : undefined}>
        {last.current && <Sign name={last.current} size={16} />}
      </span>
      <span className="account-name" data-off={mine?.compact ? '' : undefined}>
        {address}
      </span>
    </>
  )
}

/** All of them in the menu. It stays open, so one can try what looks good. */
export function IconPick({ address }: { address: string }) {
  const now = accountIcon(address)?.icon
  return (
    <div className="account-icons" role="radiogroup" aria-label="Icon">
      {ICONS.map(([icon, label]) => (
        <button
          key={icon}
          type="button"
          role="radio"
          aria-checked={icon === now}
          aria-label={label}
          onClick={() => setIcon(address, { icon })}
        >
          <Sign name={icon} size={18} />
        </button>
      ))}
    </div>
  )
}
