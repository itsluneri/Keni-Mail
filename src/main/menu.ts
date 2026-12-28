import {
  Menu,
  app,
  nativeImage,
  shell,
  type MenuItemConstructorOptions,
  type NativeImage,
} from 'electron'
import type { MenuState } from '../shared/menu.ts'

type Item = MenuItemConstructorOptions

const MAC = process.platform === 'darwin'
const LINE: Item = { type: 'separator' }

const BOX_SYMBOLS: Record<string, string> = {
  flag: 'flag',
  'mail-letter': 'newspaper',
  bell: 'bell',
  grid: 'square.grid.2x2',
  inbox: 'tray',
  star: 'star',
  clock: 'clock',
  send: 'paperplane',
  pencil: 'pencil',
  archive: 'archivebox',
  octagon: 'exclamationmark.octagon',
  trash: 'trash',
  tag: 'tag',
  folder: 'folder',
}

const drawn = new Map<string, NativeImage>()

export function symbol(name: string): Pick<Item, 'icon'> {
  if (!MAC) return {}
  const icon = drawn.get(name) ?? nativeImage.createMenuSymbol(name)
  drawn.set(name, icon)
  return icon.isEmpty() ? {} : { icon }
}

const web = (label: string, url: string, name: string): Item => ({
  label,
  ...symbol(name),
  click: () => void shell.openExternal(url),
})

export function buildMenu(state: MenuState, send: (command: string) => void, show: () => void) {
  const { signedIn, composing, typing, place, picked, look } = state
  const run = (
    label: string,
    command: string,
    name: string,
    accelerator = '',
    enabled = signedIn,
  ): Item => ({
    label,
    ...symbol(name),
    ...(accelerator ? { accelerator } : {}),
    enabled,
    click: () => send(command),
  })
  const role = (name: NonNullable<Item['role']>, image: string, label = ''): Item => ({
    role: name,
    ...symbol(image),
    ...(label ? { label } : {}),
  })
  const choose = (label: string, name: string, options: [string, string, string, boolean][]) => ({
    label,
    ...symbol(name),
    enabled: signedIn,
    submenu: options.map(([text, command, image, checked]): Item => ({
      ...run(text, command, image),
      type: 'radio',
      checked,
    })),
  })

  const free = signedIn && !typing && picked > 0
  const one = free && picked === 1 && place !== 'drafts'
  const away = place === 'junk' || place === 'trash' || place === 'archive'
  const settings = run('Settings…', 'settings', 'gearshape', 'CmdOrCtrl+,')

  const template: Item[] = [
    ...(MAC
      ? [
          {
            label: 'Keni Mail',
            submenu: [
              role('about', 'info.circle', 'About Keni Mail'),
              LINE,
              settings,
              LINE,
              role('services', 'gearshape.2'),
              LINE,
              role('hide', 'eye.slash', 'Hide Keni Mail'),
              role('hideOthers', 'square.stack.3d.up'),
              role('unhide', 'eye'),
              LINE,
              role('quit', 'power', 'Quit Keni Mail'),
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        run('New Message', 'compose', 'square.and.pencil', 'CmdOrCtrl+N'),
        run('Check for Mail', 'sync', 'arrow.clockwise', 'CmdOrCtrl+Shift+N'),
        LINE,
        run('Add Account…', 'add-account', 'person.badge.plus', '', true),
        run('New Folder…', 'new-folder', 'folder.badge.plus'),
        run('New Category…', 'new-category', 'tag'),
        LINE,
        run('Save as PDF…', 'pdf', 'arrow.down.document', '', one),
        run('Print…', 'print', 'printer', 'CmdOrCtrl+P', one),
        LINE,
        ...(MAC ? [role('close', 'xmark')] : [settings, LINE, role('quit', 'power')]),
      ],
    },
    {
      label: 'Edit',
      submenu: [
        run('Undo', 'undo', 'arrow.uturn.backward', 'CmdOrCtrl+Z', typing || state.undo),
        run('Redo', 'redo', 'arrow.uturn.forward', MAC ? 'Cmd+Shift+Z' : 'Ctrl+Y', typing),
        LINE,
        role('cut', 'scissors'),
        role('copy', 'document.on.document'),
        role('paste', 'clipboard'),
        role('pasteAndMatchStyle', 'textformat'),
        run('Select All', 'select-all', 'checkmark.circle', 'CmdOrCtrl+A', true),
        LINE,
        run('Search Mail', 'search', 'magnifyingglass', 'CmdOrCtrl+F'),
      ],
    },
    {
      label: 'View',
      submenu: [
        choose('Appearance', 'circle.lefthalf.filled', [
          ['System', 'theme:system', 'display', look?.theme === 'system'],
          ['Light', 'theme:light', 'sun.max', look?.theme === 'light'],
          ['Dark', 'theme:dark', 'moon', look?.theme === 'dark'],
        ]),
        choose('Mailboxes', 'sidebar.left', [
          ['On Top', 'layout:top', 'menubar.rectangle', look?.layout === 'top'],
          ['On the Left', 'layout:side', 'sidebar.left', look?.layout === 'side'],
        ]),
        choose('Senders in the List', 'person', [
          ['Names', 'senders:name', 'person', look?.senders === 'name'],
          ['Addresses', 'senders:address', 'at', look?.senders === 'address'],
        ]),
        {
          ...run('Always Load Pictures', 'images', 'photo'),
          type: 'checkbox',
          checked: look?.images === 'always',
        },
        LINE,
        role('zoomIn', 'plus.magnifyingglass'),
        role('zoomOut', 'minus.magnifyingglass'),
        role('resetZoom', '1.magnifyingglass'),
        LINE,
        role('togglefullscreen', 'arrow.up.left.and.arrow.down.right'),
        ...(app.isPackaged ? [] : [role('toggleDevTools', 'wrench.and.screwdriver')]),
      ],
    },
    {
      label: 'Mailbox',
      submenu: [
        ...state.boxes.map((box, index): Item => {
          if (!box) return LINE
          const at = state.boxes.slice(0, index).filter((other) => other).length + 1
          return {
            id: `box:${box.key}`,
            ...run(
              box.label,
              `box:${box.key}`,
              BOX_SYMBOLS[box.icon] ?? 'folder',
              MAC && at < 10 ? `Alt+Cmd+${at}` : '',
            ),
            type: 'checkbox',
            checked: box.current,
          }
        }),
        ...(state.folders.length
          ? [
              LINE,
              ...(MAC ? [{ type: 'header', label: 'Folders' } as Item] : []),
              ...state.folders.map((box): Item => ({
                id: `box:${box.key}`,
                ...run(box.label, `box:${box.key}`, 'folder'),
                type: 'checkbox',
                checked: box.current,
              })),
            ]
          : []),
        ...(state.accounts.length > 1
          ? [
              LINE,
              ...(MAC ? [{ type: 'header', label: 'Accounts' } as Item] : []),
              {
                id: 'account:0',
                ...run('All Accounts', 'account:0', 'square.stack.3d.up', 'CmdOrCtrl+0'),
                type: 'checkbox',
                checked: !state.accounts.some((account) => account.current),
              } as Item,
              ...state.accounts.map((account, index): Item => ({
                id: `account:${account.id}`,
                ...run(
                  account.label,
                  `account:${account.id}`,
                  'person.crop.circle',
                  index < 9 ? `CmdOrCtrl+${index + 1}` : '',
                ),
                type: 'checkbox',
                checked: account.current,
              })),
            ]
          : []),
        LINE,
        run('Edit Mailboxes…', 'boxes', 'slider.horizontal.3'),
      ],
    },
    {
      label: 'Message',
      submenu: [
        run('Reply', 'reply', 'arrowshape.turn.up.left', 'CmdOrCtrl+R', one),
        run('Reply All', 'reply-all', 'arrowshape.turn.up.left.2', 'CmdOrCtrl+Shift+R', one),
        run('Forward', 'forward', 'arrowshape.turn.up.right', 'CmdOrCtrl+Shift+F', one),
        LINE,
        state.unread
          ? run('Mark as Read', 'read', 'envelope.open', 'CmdOrCtrl+Shift+U', free)
          : run('Mark as Unread', 'read', 'envelope.badge', 'CmdOrCtrl+Shift+U', free),
        state.starred
          ? run('Remove Star', 'star', 'star.slash', 'CmdOrCtrl+Shift+L', free)
          : run('Star', 'star', 'star', 'CmdOrCtrl+Shift+L', free),
        run('Snooze…', 'snooze', 'clock', '', free && place !== 'drafts'),
        LINE,
        away
          ? run(
              place === 'junk' ? 'Not Spam' : 'Move to Inbox',
              'inbox',
              place === 'junk' ? 'checkmark.shield' : 'tray.and.arrow.down',
              MAC ? 'Ctrl+Cmd+A' : '',
              free,
            )
          : run('Archive', 'archive', 'archivebox', MAC ? 'Ctrl+Cmd+A' : '', free),
        run('Move to Folder…', 'move', 'folder', 'CmdOrCtrl+Shift+M', free && place !== 'drafts'),
        run(
          'Move to Spam',
          'junk',
          'exclamationmark.octagon',
          'CmdOrCtrl+Shift+J',
          free && place !== 'junk' && place !== 'sent' && place !== 'drafts',
        ),
        run(
          'Move to Trash',
          'trash',
          'trash',
          MAC ? 'Cmd+Backspace' : '',
          free && place !== 'trash',
        ),
        LINE,
        run('Attach Files…', 'attach', 'paperclip', 'CmdOrCtrl+Shift+A', signedIn && composing),
        run('Send', 'send', 'paperplane', 'CmdOrCtrl+Shift+D', signedIn && composing),
      ],
    },
    {
      role: 'window',
      submenu: [
        role('minimize', 'minus.rectangle'),
        ...(MAC
          ? [
              role('zoom', 'arrow.up.left.and.down.right.magnifyingglass'),
              LINE,
              { label: 'Keni Mail', ...symbol('macwindow'), click: show },
              role('front', 'macwindow.on.rectangle'),
            ]
          : []),
      ],
    },
    {
      role: 'help',
      submenu: [
        run('Keyboard Shortcuts', 'shortcuts', 'keyboard'),
        LINE,
        web('Gmail App Password', 'https://myaccount.google.com/apppasswords', 'key'),
        web(
          'Outlook Client ID',
          'https://entra.microsoft.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade',
          'person.badge.key',
        ),
      ],
    },
  ]
  const menu = Menu.buildFromTemplate(template)
  if (MAC) {
    const counts = [
      ...state.boxes.map((box) => [`box:${box?.key}`, box?.count] as const),
      ...state.folders.map((box) => [`box:${box.key}`, box.count] as const),
      ...state.accounts.map((account) => [`account:${account.id}`, account.count] as const),
    ]
    for (const [id, count] of counts) {
      const item = count ? menu.getMenuItemById(id) : null
      if (item) item.badge = { type: 'none', content: String(count) }
    }
  }
  return menu
}
