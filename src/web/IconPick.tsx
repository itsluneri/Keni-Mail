import { ICONS, type FolderIcon } from '../shared/folders.ts'
import { Icon } from './icons.tsx'

export function IconPick({
  value,
  color = '',
  first,
  onPick,
}: {
  value: string
  color?: string
  first?: 'tag'
  onPick(icon: FolderIcon | 'tag'): void
}) {
  const list = first ? [first, ...ICONS] : ICONS
  return (
    <div
      className="folder-icons"
      role="radiogroup"
      aria-label="Icon"
      data-color={color || undefined}
    >
      {list.map((one) => (
        <button
          key={one}
          type="button"
          role="radio"
          aria-checked={one === value}
          aria-label={one}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onPick(one)}
        >
          <Icon name={one} size={16} />
        </button>
      ))}
    </div>
  )
}
