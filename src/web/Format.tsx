import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Icon, type IconName } from './icons.tsx'
import { near as around } from './marks.ts'
import { useLeave } from './motion.tsx'
import { tip } from './Tip.tsx'
import { escapeHtml } from '../shared/escape.ts'
import { web } from '../shared/markdown.ts'

const MAC = /Mac/.test(navigator.platform)
const mod = MAC ? '⌘' : 'Ctrl '

type Style = { command: string; icon: IconName; label: string }

const STYLES: (Style | 'line')[] = [
  { command: 'bold', icon: 'bold', label: `Bold  ${mod}B` },
  { command: 'italic', icon: 'italic', label: `Italic  ${mod}I` },
  { command: 'underline', icon: 'underline', label: `Underline  ${mod}U` },
  { command: 'strikeThrough', icon: 'strikethrough', label: 'Strikethrough  ~~' },
  'line',
  { command: 'title', icon: 'heading', label: 'Heading  #' },
  { command: 'insertUnorderedList', icon: 'list', label: 'List  -' },
  { command: 'insertOrderedList', icon: 'list-ordered', label: 'Numbered list  1.' },
  { command: 'quote', icon: 'quote', label: 'Quote  >' },
  { command: 'code', icon: 'code', label: 'Code  `' },
  { command: 'link', icon: 'link', label: 'Link' },
]

const holds = (editor: HTMLElement | null) => {
  const node = getSelection()?.anchorNode
  return !!editor && !!node && editor.contains(node)
}

function active(command: string) {
  if (command === 'link') return !!around('a')
  if (command === 'quote') return !!around('blockquote')
  if (command === 'title') return !!around('h1, h2, h3, h4')
  if (command === 'code') return !!around('code, pre')
  return document.queryCommandState(command)
}

function code() {
  const inside = around('code')
  const text = getSelection()?.toString() ?? ''
  if (inside) {
    getSelection()?.selectAllChildren(inside)
    document.execCommand('removeFormat')
  } else if (around('pre')) document.execCommand('formatBlock', false, 'div')
  else if (!text || text.includes('\n')) document.execCommand('formatBlock', false, 'pre')
  else document.execCommand('insertHTML', false, `<code>${escapeHtml(text)}</code>`)
}

export function Format({
  editor,
  onChange,
  onLinking,
}: {
  editor: RefObject<HTMLDivElement | null>
  onChange(): void
  onLinking?(on: boolean): void
}) {
  const [on, setOn] = useState<Record<string, boolean>>({})
  const [url, setUrl] = useState<string | null>(null)
  const kept = useRef<Range | null>(null)

  useEffect(() => {
    const read = () => {
      if (!holds(editor.current)) return
      setOn(
        Object.fromEntries(
          STYLES.flatMap((one) => (one === 'line' ? [] : [[one.command, active(one.command)]])),
        ) as Record<string, boolean>,
      )
    }
    read()
    document.addEventListener('selectionchange', read)
    return () => document.removeEventListener('selectionchange', read)
  }, [editor])

  const back = () => {
    editor.current?.focus()
    const range = kept.current
    if (!range) return
    const selection = getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  }
  const linking = (next: string | null) => {
    setUrl(next)
    onLinking?.(next !== null)
  }
  const run = (command: string) => {
    if (!holds(editor.current)) editor.current?.focus()
    if (command === 'link') {
      if (around('a')) {
        const link = around('a')
        if (link) getSelection()?.selectAllChildren(link)
        document.execCommand('unlink')
      } else {
        const selection = getSelection()
        kept.current = selection?.rangeCount ? selection.getRangeAt(0).cloneRange() : null
        return linking('')
      }
    } else if (command === 'quote') {
      const quoted = around('blockquote')
      if (quoted) document.execCommand('outdent')
      document.execCommand('formatBlock', false, quoted ? 'div' : 'blockquote')
    } else if (command === 'title')
      document.execCommand('formatBlock', false, around('h1, h2, h3, h4') ? 'div' : 'h1')
    else if (command === 'code') code()
    else document.execCommand(command)
    onChange()
  }

  if (url !== null)
    return (
      <form
        className="format link-form"
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          const typed = url.trim()
          back()
          linking(null)
          if (!typed) return
          const whole = web(typed) || `https://${typed}`
          if (getSelection()?.isCollapsed) {
            const link = document.createElement('a')
            link.href = whole
            link.textContent = typed
            document.execCommand('insertHTML', false, link.outerHTML)
          } else document.execCommand('createLink', false, whole)
          onChange()
        }}
      >
        <Icon name="link" size={16} />
        <input
          autoFocus
          value={url}
          placeholder="Paste or type a link"
          aria-label="Link"
          spellCheck={false}
          onChange={(event) => setUrl(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape') return
            event.stopPropagation()
            back()
            linking(null)
          }}
        />
        <button type="submit" className="text-button strong">
          Add
        </button>
      </form>
    )

  return (
    <div className="format" role="toolbar" aria-label="Text style">
      {STYLES.map((one, index) =>
        one === 'line' ? (
          <i key={index} />
        ) : (
          <button
            key={one.command}
            type="button"
            className="icon-button"
            aria-label={one.label.split('  ')[0]}
            aria-pressed={!!on[one.command]}
            {...tip(one.label)}
            onPointerDown={(event) => event.preventDefault()}
            onClick={() => run(one.command)}
          >
            <Icon name={one.icon} size={16} />
          </button>
        ),
      )}
    </div>
  )
}

type Spot = { x: number; y: number; below: boolean }

function Bubble({
  box,
  left,
  at,
  children,
}: {
  box: RefObject<HTMLDivElement | null>
  left: number
  at: Spot
  children: ReactNode
}) {
  useLeave(box, { pinned: true })
  return (
    <div
      ref={box}
      className="bubble"
      data-below={at.below || undefined}
      style={{ left, top: at.y }}
    >
      {children}
    </div>
  )
}

export function FormatBubble({
  editor,
  onChange,
}: {
  editor: RefObject<HTMLDivElement | null>
  onChange(): void
}) {
  const [at, setAt] = useState<Spot | null>(null)
  const linking = useRef(false)
  const box = useRef<HTMLDivElement>(null)
  const [left, setLeft] = useState(0)

  useEffect(() => {
    let pressed = false
    const place = () => {
      if (linking.current || pressed) return
      const selection = getSelection()
      if (
        !selection ||
        selection.isCollapsed ||
        !holds(editor.current) ||
        !selection.toString().trim()
      )
        return setAt(null)
      const range = selection.getRangeAt(0).getBoundingClientRect()
      if (!range.width) return setAt(null)
      const below = range.top < 130
      setAt({ x: range.left + range.width / 2, y: below ? range.bottom + 8 : range.top - 8, below })
    }
    const down = (event: PointerEvent) => {
      if (box.current?.contains(event.target as Node)) return
      pressed = true
      setAt(null)
    }
    const up = () => {
      pressed = false
      setTimeout(place)
    }
    const page = editor.current?.closest('.page')
    document.addEventListener('selectionchange', place)
    addEventListener('pointerdown', down, true)
    addEventListener('pointerup', up, true)
    page?.addEventListener('scroll', place)
    return () => {
      document.removeEventListener('selectionchange', place)
      removeEventListener('pointerdown', down, true)
      removeEventListener('pointerup', up, true)
      page?.removeEventListener('scroll', place)
    }
  }, [editor])

  useLayoutEffect(() => {
    const width = box.current?.offsetWidth ?? 0
    const edge = (editor.current?.getBoundingClientRect().left ?? 22) - 12
    if (at) setLeft(Math.max(10, edge, Math.min(at.x - width / 2, innerWidth - width - 10)))
  }, [at, editor])

  if (!at) return null
  return (
    <Bubble box={box} left={left} at={at}>
      <Format
        editor={editor}
        onChange={onChange}
        onLinking={(on) => {
          linking.current = on
          if (!on) setTimeout(() => setAt(null))
        }}
      />
    </Bubble>
  )
}
