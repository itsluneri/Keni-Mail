import './label.css'
import { COLORS } from '../src/shared/folders.ts'
import type { Color } from '../src/shared/types.ts'
import { Sign, type SignName } from './signs.tsx'

/** What a label can have in place of its dot. */
export const ICONS = [
  'tag',
  'parcel',
  'cart',
  'receipt',
  'wallet',
  'bank',
  'key',
  'lock',
  'calendar',
  'plane',
  'car',
  'ticket',
  'home',
  'building',
  'briefcase',
  'book',
  'school',
  'users',
  'heart',
  'starred',
  'gift',
  'food',
  'coffee',
  'leaf',
  'paw',
  'music',
  'film',
  'camera',
  'game',
  'bulb',
] as const satisfies SignName[]

/** The icon of a label, if it has one the app still knows. */
export const iconOf = (name: string | undefined) => ICONS.find((one) => one === name)

/** Its icon in its color, or the dot. */
export function Mark({ color, icon, size = 16 }: { color: string; icon?: string; size?: number }) {
  const name = iconOf(icon)
  return (
    <i className="label-mark" data-color={color} data-icon={name}>
      {name && <Sign name={name} size={size} />}
    </i>
  )
}

/** The color, and for labels the icon too. It stays open, so one can try what looks good. */
export function Looks(props: {
  color: Color
  icon?: string
  change: (patch: { color?: Color; icon?: string }) => void
  /** Folders only have a color. */
  icons: boolean
}) {
  const { color, change } = props
  const now = iconOf(props.icon) ?? ''
  return (
    <div className="looks" data-color={color}>
      <div className="looks-colors" role="radiogroup" aria-label="Color">
        {[...COLORS, '' as const].map((one) => (
          <button
            key={one}
            type="button"
            role="radio"
            aria-checked={one === color}
            aria-label={one || 'gray'}
            data-color={one}
            onClick={() => change({ color: one })}
          />
        ))}
      </div>
      {props.icons && (
        <div className="looks-icons" role="radiogroup" aria-label="Icon">
          <button
            type="button"
            role="radio"
            aria-checked={!now}
            aria-label="Only a dot"
            onClick={() => change({ icon: '' })}
          >
            <i className="label-mark" />
          </button>
          {ICONS.map((one) => (
            <button
              key={one}
              type="button"
              role="radio"
              aria-checked={one === now}
              aria-label={one}
              onClick={() => change({ icon: one })}
            >
              <Sign name={one} size={18} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
