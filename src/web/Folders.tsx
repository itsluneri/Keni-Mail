import { useMemo, useState, type KeyboardEvent } from 'react'
import { cleanFolder, isIcon } from '../shared/folders.ts'
import type { Folder } from '../shared/types.ts'
import { foldersOf } from './boxes.ts'
import { engine } from './engine.ts'
import { Icon, type IconName } from './icons.tsx'
import { Trail } from './motion.tsx'
import {
  accountFor,
  act,
  fail,
  get,
  goView,
  moveTo,
  set,
  toast,
  useApp,
  type Moving,
} from './store.ts'
import { Popover } from './ui.tsx'

export const tint = (folder: { color?: string } | undefined) =>
  folder?.color ? { 'data-color': folder.color } : {}

export const iconOf = (folder: { icon: string }): IconName =>
  isIcon(folder.icon) ? folder.icon : 'folder'

export function FolderTag({ id, open }: { id: number; open?: boolean }) {
  const folder = useApp((s) =>
    s.accounts.flatMap((one) => one.folders).find((one) => one.id === id && !one.role),
  )
  if (!folder) return null
  const inside = (
    <>
      <Icon name={iconOf(folder)} size={12} />
      <span>{folder.name}</span>
    </>
  )
  return open ? (
    <button
      type="button"
      className="folder-tag"
      {...tint(folder)}
      onClick={() => goView({ kind: 'folder', id: folder.id })}
    >
      {inside}
    </button>
  ) : (
    <span className="folder-tag" {...tint(folder)}>
      {inside}
    </span>
  )
}

type Place = { key: string; label: string; icon: IconName; folder?: Folder; run(): void }

export function MoveMenu({ moving }: { moving: Moving }) {
  const accountId = accountFor(moving.ids[0])
  const account = useApp((s) => s.accounts.find((one) => one.id === accountId))
  const settings = useApp((s) => s.settings)
  const view = useApp((s) => s.view)
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const close = () => set({ moving: null })
  const { ids } = moving
  const query = cleanFolder(text)

  const places = useMemo((): Place[] => {
    const { rows } = get().page
    const { route, thread } = get()
    const now = new Set(
      route.name === 'thread'
        ? [thread?.folder ?? 0]
        : rows.filter((row) => ids.includes(row.id)).map((row) => row.folder),
    )
    const here = now.size === 1 ? [...now][0] : 0
    const all = foldersOf(settings, account)
    const has = (name: string) => name.toLowerCase().includes(query.toLowerCase())
    const list: Place[] = all
      .filter((one) => one.id !== here && has(one.name))
      .map((folder) => ({
        key: String(folder.id),
        label: folder.name,
        icon: iconOf(folder),
        folder,
        run: () => void moveTo(ids, folder),
      }))
    if (here && has('Inbox'))
      list.unshift({
        key: 'inbox',
        label: 'Inbox',
        icon: 'inbox',
        run: () => void act('inbox', ids),
      })
    if (query && !all.some((one) => one.name.toLowerCase() === query.toLowerCase()))
      list.push({
        key: 'new',
        label: `Create “${query}”`,
        icon: 'plus',
        run: () => {
          toast(`Creating ${query}`)
          engine
            .addFolder(accountId, query)
            .then((id) => moveTo(ids, { id, name: query }))
            .catch(fail)
        },
      })
    return list
  }, [account, settings, query, ids, view])

  const chosen = Math.min(at, places.length - 1)
  const pick = (place: Place | undefined) => {
    if (!place) return
    close()
    place.run()
  }
  const keys = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0
    if (by) {
      event.preventDefault()
      setAt((chosen + by + places.length) % Math.max(places.length, 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      pick(places[chosen])
    }
  }
  return (
    <Popover anchor={moving.anchor} align={moving.align ?? 'start'} onClose={close}>
      <div className="mover">
        <label className="mover-find">
          <Icon name="folder" size={16} />
          <input
            autoFocus
            spellCheck={false}
            maxLength={200}
            aria-label="Move to a folder"
            placeholder={foldersOf(settings, account).length ? 'Move to' : 'Name your first folder'}
            value={text}
            onChange={(event) => {
              setText(event.target.value)
              setAt(0)
            }}
            onKeyDown={keys}
          />
        </label>
        {places.length > 0 && (
          <div className="menu" role="listbox">
            <Trail />
            {places.map((place, index) => (
              <button
                key={place.key}
                type="button"
                role="option"
                tabIndex={-1}
                className="menu-item"
                aria-selected={index === chosen}
                data-current={index === chosen || undefined}
                ref={index === chosen ? (it) => it?.scrollIntoView({ block: 'nearest' }) : null}
                {...tint(place.folder)}
                onPointerMove={() => setAt(index)}
                onClick={() => pick(place)}
              >
                <Icon name={place.icon} size={16} />
                <span>{place.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </Popover>
  )
}
