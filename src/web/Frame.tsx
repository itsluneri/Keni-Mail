import { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import { claim } from '../shared/domain.ts'
import { mailto } from './compose.ts'
import { dim, lift } from './dim.ts'
import { bridge } from './engine.ts'
import { frameDocument, hasDark, type Prepared } from './html.ts'
import { hideToast, toast } from './store.ts'
import { hint } from './Tip.tsx'

const night = matchMedia('(prefers-color-scheme: dark)')

export const useDark = () =>
  useSyncExternalStore(
    (run) => {
      night.addEventListener('change', run)
      return () => night.removeEventListener('change', run)
    },
    () => night.matches,
  )

const linkAt = (event: { target: EventTarget | null }) =>
  (event.target as Element | null)?.closest?.('a[href], area[href]')

const linkOf = (event: { target: EventTarget | null }) => linkAt(event)?.getAttribute('href') ?? ''

const textOf = (event: { target: EventTarget | null }) => linkAt(event)?.textContent ?? ''

export function follow(
  event: { target: EventTarget | null; preventDefault(): void },
  wary = false,
) {
  const url = linkOf(event)
  if (!url) return
  event.preventDefault()
  hint('')
  const { says, host } = claim(textOf(event), url)
  if ((wary || says) && /^https?:/i.test(url)) {
    toast(says ? `This link says ${says} but goes to ${host}` : `This link goes to ${host}`, {
      label: 'Open anyway',
      run: () => {
        hideToast()
        bridge.openExternal(url)
      },
    })
  } else if (/^mailto:/i.test(url)) mailto(url)
  else bridge.openExternal(url)
}

export const point = (event: { target: EventTarget | null }) => hint(linkOf(event))

const clear = (color: string) => /^rgba\(.*,\s*0\)$|^transparent$/.test(color)
const white = (color: string) => /^rgba?\(25[0-5], 25[0-5], 25[0-5]/.test(color)

function bleeds(page: Document) {
  const view = page.defaultView
  if (!view) return false
  const room = page.body.offsetWidth
  let it: Element | null = page.documentElement
  for (let depth = 0; it && depth < 9; depth++) {
    const style = view.getComputedStyle(it)
    if (style.backgroundImage !== 'none') return true
    if (!clear(style.backgroundColor)) return !white(style.backgroundColor)
    if (it === page.documentElement) {
      it = page.body
      continue
    }
    it =
      [...it.children].find(
        (one) =>
          (one as HTMLElement).offsetWidth >= room * 0.95 && (one as HTMLElement).offsetHeight > 40,
      ) ?? null
  }
  return false
}

type Props = {
  content: Prepared
  images: boolean
  quote: boolean
  original: boolean
  inline: Record<string, string>
  wary: boolean
}

export const Frame = (props: Props) => <Sheet key={props.images ? 'open' : 'shut'} {...props} />

function Sheet({ content, images, quote, original, inline, wary }: Props) {
  const careful = useRef(wary)
  careful.current = wary
  const frame = useRef<HTMLIFrameElement>(null)
  const night = useDark()
  const dark = night && !original
  const source = useMemo(
    () => frameDocument(content, { images, quote, dark: dark && hasDark(content) }),
    [content, images, quote, dark],
  )

  useLayoutEffect(() => {
    const it = frame.current
    const page = it?.contentDocument
    if (!it || !page) return
    page.open()
    page.write(source)
    page.close()
    const root = page.documentElement
    root.style.setProperty('color-scheme', dark ? 'dark' : 'light', 'important')
    if (bleeds(page)) root.dataset['bleed'] = ''
    if (dark && !hasDark(content)) dim(page)

    let due = 0
    const tall = () => {
      const height = Math.ceil(root.getBoundingClientRect().height)
      if (height && it.style.height !== `${height}px`) it.style.height = `${height}px`
    }
    const fit = () => {
      due = 0
      const { body } = page
      body.style.zoom = ''
      delete root.dataset['wide']
      const room = root.clientWidth
      const wide = root.scrollWidth
      if (room && wide > room + 1) {
        const zoom = Math.max(0.55, room / wide)
        body.style.zoom = String(zoom)
        if (wide * zoom > room + 1) root.dataset['wide'] = ''
      }
      tall()
    }
    const soon = () => {
      due ||= requestAnimationFrame(fit)
    }
    const came = (event: Event) => {
      const image = event.target as HTMLImageElement
      if (image.tagName !== 'IMG') return
      if (event.type === 'load') lift(image)
      if (event.type === 'error') image.style.visibility = 'hidden'
      else if (!image.style.maxWidth && !image.getAttribute('width')) {
        const room = root.clientWidth
        if (image.getBoundingClientRect().width > room) {
          image.style.maxWidth = `${room}px`
          image.style.height = 'auto'
        }
      }
      soon()
    }
    page.addEventListener('load', came, true)
    page.addEventListener('error', came, true)
    page.addEventListener('click', (event) => follow(event, careful.current))
    page.addEventListener('auxclick', (event) => {
      if (event.button === 1) follow(event, careful.current)
    })
    page.addEventListener('mouseover', point)
    page.addEventListener('mouseleave', () => hint(''))
    page.addEventListener('keydown', (event) => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: event.key,
          code: event.code,
          metaKey: event.metaKey,
          ctrlKey: event.ctrlKey,
          shiftKey: event.shiftKey,
          altKey: event.altKey,
          repeat: event.repeat,
          bubbles: true,
        }),
      )
    })
    fit()
    const inside = new ResizeObserver(tall)
    inside.observe(root)
    let was = it.clientWidth
    const outside = new ResizeObserver(() => {
      if (it.clientWidth === was) return
      was = it.clientWidth
      soon()
    })
    outside.observe(it)
    return () => {
      cancelAnimationFrame(due)
      inside.disconnect()
      outside.disconnect()
      hint('')
    }
  }, [source, content, dark])

  useEffect(() => {
    for (const image of frame.current?.contentDocument?.querySelectorAll('img[data-cid]') ?? []) {
      const found = inline[image.getAttribute('data-cid') ?? '']
      if (found) image.setAttribute('src', found)
    }
  }, [inline, source, content, dark])

  return (
    <iframe
      ref={frame}
      title="Message"
      sandbox="allow-same-origin"
      referrerPolicy="no-referrer"
      data-light={!dark || undefined}
    />
  )
}
