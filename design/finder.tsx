import './finder.css'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ask } from './asks.ts'
import { useLinger } from './controls.tsx'
import { desk, openSettings, ui, type Tab } from './desk.ts'
import { Glides } from './glides.tsx'
import { hintOf, type Deed as Keyed } from './keymap.ts'
import { boxesNow } from './menus.ts'
import { accounts, settings } from './settings.ts'
import { Sign, type SignName } from './signs.tsx'
import { source, thinks } from './source.ts'

type Deed = {
  label: string
  icon: SignName
  hint?: string
  /** More words that find it. */
  also?: string
  run: () => void
}

/** Everything there is to do. What is about a mail is only there when one is meant. */
function deeds(): Deed[] {
  const mails = desk.mails()
  const one = mails.length === 1 ? mails[0] : undefined
  const ai = thinks()
  const on = (label: string, icon: SignName, deed: Keyed, also = ''): Deed => ({
    label,
    icon,
    hint: hintOf(deed),
    also,
    run: () => desk.does(deed),
  })
  const page = (label: string, tab: Tab, inside = '', icon: SignName = 'settings'): Deed => ({
    label,
    icon,
    also: 'settings',
    run: () => openSettings(tab, inside),
  })
  return [
    {
      label: 'Write a mail',
      icon: 'write',
      hint: hintOf('write'),
      also: 'new compose',
      run: () => desk.write('new'),
    },
    ...(one && one.place !== 'drafts'
      ? [
          on('Reply', 'reply', 'reply', 'answer'),
          on('Reply all', 'users', 'everyone', 'answer'),
          on('Forward', 'forward', 'forward'),
          ...(ai ? [on('Suggest a reply', 'ask', 'suggest', 'ai answer')] : []),
        ]
      : []),
    ...(mails.length
      ? [
          on('Archive or bring back', 'archive', 'archive', 'inbox'),
          on('Star or unstar', 'starred', 'star', 'favorite'),
          on('Mark as read or unread', 'mail', 'unread'),
          on('Snooze', 'snoozed', 'snooze', 'later'),
          on('Move to', 'folder', 'move', 'folder'),
          on('Label', 'tag', 'label'),
          on('Move to Trash', 'trash', 'trash', 'delete'),
          on('Move to Spam', 'octagon', 'spam', 'junk'),
        ]
      : []),
    ...(ai
      ? [
          {
            label: 'Ask about your mail',
            icon: 'ask' as const,
            hint: hintOf('ask'),
            also: 'ai chat',
            run: () => ui.save({ asks: true }),
          },
        ]
      : []),
    ...boxesNow().map(({ name, icon }, n) => ({
      label: `Go to ${name}`,
      icon,
      ...(n < 9 && { hint: String(n + 1) }),
      run: () => desk.go(name),
    })),
    ...accounts().map((name) => ({
      label: name === 'All' ? 'All accounts at once' : `Go to ${name}`,
      icon: name === 'All' ? ('layers' as const) : ('at-sign' as const),
      also: 'account',
      run: () => desk.account(name),
    })),
    ...source.people().map(({ name, address }) => ({
      label: `Mail from ${name || address}`,
      icon: 'from' as const,
      run: () => desk.find(name || address),
    })),
    { label: 'Check for mail', icon: 'fetch', also: 'sync refresh', run: () => desk.sync() },
    {
      label: settings.get().layout === 'top' ? 'Mailboxes on the side' : 'Mailboxes on top',
      icon: 'sidebar',
      also: 'sidebar tabs layout',
      run: () => settings.save({ layout: settings.get().layout === 'top' ? 'side' : 'top' }),
    },
    page('Settings', 'general'),
    page('Accounts', 'accounts', '', 'at-sign'),
    {
      label: 'Add account',
      icon: 'plus',
      run: () => ui.save({ panel: { name: 'add' } }),
    },
    page('Signature and out of office', 'accounts', settings.get().owners[0]?.address, 'signature'),
    page('Labels', 'mail', 'labels', 'tag'),
    page('Folders', 'mail', 'folders', 'folder'),
    page('Templates', 'mail', 'templates', 'clipboard'),
    page('Rules and blocked senders', 'mail', 'rules', 'filter'),
    page('Notifications', 'general', '', 'bell'),
    page('What you see: headings, previews, logos', 'view', '', 'eye'),
    page('AI', 'ai', '', 'ask'),
    ...(['dark', 'light', 'system'] as const)
      .filter((theme) => theme !== settings.get().theme)
      .map((theme) => ({
        label: {
          dark: 'Dark mode',
          light: 'Light mode',
          system: 'Light or dark like the computer',
        }[theme],
        icon: 'eye' as const,
        also: 'theme colors appearance night',
        run: () => settings.save({ theme }),
      })),
    page('MCP servers', 'ai', 'servers', 'layers'),
    page('Use your mail in Claude and other AI apps', 'ai', '', 'claude'),
    page('Phone app and sync', 'phone', '', 'phone'),
    {
      label: 'See the welcome again',
      icon: 'heart',
      also: 'start onboarding tour',
      run: () => ui.save({ welcome: true }),
    },
    page('License', 'general', 'license', 'license'),
    {
      label: 'Shortcuts',
      icon: 'keyboard',
      hint: hintOf('keys'),
      also: 'keyboard keys',
      run: () => openSettings('keys'),
    },
    {
      label: 'New mailbox',
      icon: 'mailbox',
      also: 'custom smart filter make create own',
      run: () => ui.save({ panel: { name: 'box' } }),
    },
    {
      label: 'Customize the mailboxes',
      icon: 'sliders',
      also: 'row tabs order hide inbox folders',
      run: () => openSettings('view', 'row'),
    },
    {
      label: 'What’s new',
      icon: 'gift',
      also: 'changelog updates',
      run: () => ui.save({ panel: { name: 'news' } }),
    },
    {
      label: 'Support',
      icon: 'help',
      also: 'help problem bug idea feedback',
      run: () => desk.write('support'),
    },
  ]
}

/** How well it fits, the lower the better. 0 is not at all. */
function score({ label, also = '' }: Deed, query: string[]) {
  const parts = label.toLowerCase().split(/\s+/)
  let sum = 0
  for (const word of query) {
    const at = parts.findIndex((part) => part.startsWith(word))
    if (at >= 0) sum += at ? 2 : 1
    else if (label.toLowerCase().includes(word)) sum += 4
    else if (` ${also}`.includes(` ${word}`)) sum += 5
    else return 0
  }
  return sum
}

/** Do anything by typing it. */
export function Finder() {
  const { finder } = ui.use()
  const there = useLinger(finder || undefined)
  return there ? <Field gone={!finder} /> : null
}

function Field({ gone }: { gone: boolean }) {
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const field = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLElement>(null)
  const all = useMemo(deeds, [])
  const query = text.toLowerCase().split(/\s+/).filter(Boolean)
  const found = useMemo((): Deed[] => {
    if (!query.length) return all
    return [
      ...all
        .map((one) => ({ one, score: score(one, query) }))
        .filter((it) => it.score)
        .toSorted((a, b) => a.score - b.score)
        .map((it) => it.one),
      ...(thinks()
        ? [{ label: `Ask “${text.trim()}”`, icon: 'ask' as const, run: () => ask(text.trim()) }]
        : []),
    ]
  }, [text])

  const close = () => ui.save({ finder: false })
  const last = useRef<Element>(null)
  useLayoutEffect(() => {
    last.current = document.activeElement
    field.current!.focus({ preventScroll: true })
  }, [])
  useEffect(() => {
    list.current!.children[at]?.scrollIntoView({ block: 'nearest' })
  }, [at])
  const run = (deed: Deed) => {
    close()
    if (last.current instanceof HTMLElement) last.current.focus({ preventScroll: true })
    // Menus look for their button, so this one has to be out of the way.
    setTimeout(deed.run)
  }

  return (
    <>
      <section
        className="finder"
        inert={gone}
        role="dialog"
        aria-label="Do anything"
        data-there={!gone || undefined}
        onKeyDown={(e) => {
          e.stopPropagation()
          const by = { ArrowDown: 1, ArrowUp: -1 }[e.key]
          if (by && found.length) setAt((at + by + found.length) % found.length)
          else if (e.key === 'Enter' && found[at]) run(found[at])
          else if (e.key === 'Escape') close()
          else return
          e.preventDefault()
        }}
      >
        <label>
          <Sign name="search" size={16} />
          <input
            ref={field}
            placeholder="What do you want to do?"
            aria-label="What do you want to do?"
            spellCheck={false}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              setAt(0)
            }}
          />
        </label>
        <Glides box={list} className="finder-list" of={found.length} swaps>
          {found.map((deed, n) => (
            <button
              key={`${deed.label} ${deed.icon}`}
              type="button"
              tabIndex={-1}
              data-on={n === at || undefined}
              onPointerMove={() => n !== at && setAt(n)}
              onClick={() => run(deed)}
            >
              <Sign name={deed.icon} size={16} />
              <span>{deed.label}</span>
              {deed.hint && <small>{deed.hint}</small>}
            </button>
          ))}
          {!found.length && <p>Nothing like that here</p>}
        </Glides>
      </section>
    </>
  )
}
