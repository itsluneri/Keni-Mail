import { useCallback } from 'react'
import { cleanFolder, isIcon } from '../shared/folders.ts'
import { foldersOf } from './boxes.ts'
import { engine } from './engine.ts'
import { Finder, type Find } from './Finder.tsx'
import { Icon, type IconName } from './icons.tsx'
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

export function MoveMenu({ moving }: { moving: Moving }) {
  const accountId = accountFor(moving.ids[0])
  const account = useApp((s) => s.accounts.find((one) => one.id === accountId))
  const settings = useApp((s) => s.settings)
  const close = () => set({ moving: null })
  const { ids } = moving

  const find = useCallback(
    (text: string): Find[] => {
      const query = cleanFolder(text)
      const { route, thread, page } = get()
      const now = new Set(
        route.name === 'thread'
          ? [thread?.folder ?? 0]
          : page.rows.filter((row) => ids.includes(row.id)).map((row) => row.folder),
      )
      const here = now.size === 1 ? [...now][0] : 0
      const all = foldersOf(settings, account)
      const has = (name: string) => name.toLowerCase().includes(query.toLowerCase())
      const list: Find[] = all
        .filter((one) => one.id !== here && has(one.name))
        .map((folder) => ({
          key: String(folder.id),
          label: folder.name,
          icon: iconOf(folder),
          color: folder.color,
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
    },
    [account, settings, ids],
  )
  return (
    <Popover anchor={moving.anchor} align={moving.align ?? 'start'} onClose={close}>
      <Finder
        icon="folder"
        label="Move to a folder"
        placeholder={foldersOf(settings, account).length ? 'Move to' : 'Name your first folder'}
        find={find}
        onClose={close}
      />
    </Popover>
  )
}
