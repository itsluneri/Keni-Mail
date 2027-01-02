import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { dim, lift } from '../src/web/dim.ts'
import { frameDocument, hasDark, type Prepared } from '../src/web/html.ts'
import { MOVE, still } from './motion.ts'
import { source } from './source.ts'
import { useDark } from './theme.ts'

/**
 * A mail that brings its own look. It is closed off from the page, may load nothing on its own, and gets
 * as high as it needs. Works like src/web/Frame.tsx, only that it hands its links to whoever shows it.
 */

const clear = (color: string) => /^rgba\(.*,\s*0\)$|^transparent$/.test(color)
const white = (color: string) => /^rgba?\(25[0-5], 25[0-5], 25[0-5]/.test(color)

/** Whether it is painted from one edge to the other. Then the card leaves it no margin. */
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

const linkAt = (event: Event) => (event.target as Element | null)?.closest?.('a[href]')

const FAR = /https:\/\/pictures\.example\/[\w.-]+/g

/** On this page the pictures don't come from the web, they are put in before the mail is drawn. */
function useNear(content: Prepared, images: boolean) {
  const [near, setNear] = useState<Prepared>()
  const { picture } = source
  const far = images && !!picture && FAR.test(content.body)
  FAR.lastIndex = 0
  useEffect(() => {
    if (!far || !picture) return
    let live = true
    const all = [...new Set(content.body.match(FAR))]
    void Promise.all(all.map(async (one) => [one, await picture(one)] as const)).then((found) => {
      const known = new Map(found)
      const body = content.body.replace(FAR, (one) => known.get(one) || one)
      if (live) setNear({ ...content, body })
    })
    return () => {
      live = false
    }
  }, [content, far])
  return far ? near : content
}

type Props = {
  content: Prepared
  images: boolean
  quote: boolean
  /** The pictures that came along inside the mail. */
  inline: Record<string, string>
  follow: (address: string, text: string) => void
  /** The mouse is on a link, or on none. */
  point: (address: string) => void
}

export function Frame(props: Props) {
  const { images, quote, inline } = props
  const now = useRef(props)
  useLayoutEffect(() => {
    now.current = props
  })
  const frame = useRef<HTMLIFrameElement>(null)
  // The mail opens in its full height. What comes later, a picture or the earlier text, makes it grow.
  const open = useRef(false)
  useEffect(() => {
    const done = setTimeout(() => (open.current = true), MOVE.duration)
    return () => clearTimeout(done)
  }, [])
  const near = useNear(props.content, images)
  const content = near ?? props.content
  const shown = images && !!near
  const dark = useDark()
  // Some mails know how they look in the dark. The others are darkened here, and their pictures stay as they are.
  const knows = dark && hasDark(content)
  const source = useMemo(
    () => frameDocument(content, { images: shown, quote, dark: knows }),
    [content, shown, quote, knows],
  )

  useLayoutEffect(() => {
    const it = frame.current!
    const page = it.contentDocument
    if (!page) return
    page.open()
    page.write(source)
    page.close()
    const root = page.documentElement
    root.style.setProperty('color-scheme', dark ? 'dark' : 'light', 'important')
    if (bleeds(page)) root.dataset['bleed'] = ''
    if (dark && !knows) dim(page)
    it.toggleAttribute('data-bleed', root.dataset['bleed'] !== undefined)

    let due = 0
    const tall = () => {
      const height = Math.ceil(root.getBoundingClientRect().height)
      if (!height || it.style.height === `${height}px`) return
      const was = it.getBoundingClientRect().height
      it.style.height = `${height}px`
      if (open.current && !still()) it.animate({ height: [`${was}px`, `${height}px`] }, MOVE)
    }
    /** Something wider than the card is made smaller, and only then it may be moved sideways. */
    const fit = () => {
      due = 0
      const { body } = page
      body.style.zoom = ''
      delete root.dataset['wide']
      const room = root.clientWidth
      const wide = root.scrollWidth
      if (room && wide > room + 1) {
        // The margin of the paper stays as it is, on both sides.
        const edge = parseFloat(page.defaultView!.getComputedStyle(root).paddingLeft) || 0
        const fits = (room - 2 * edge) / (wide - edge)
        body.style.zoom = String(Math.max(0.55, fits))
        if (fits < 0.55) root.dataset['wide'] = ''
      }
      tall()
    }
    const soon = () => {
      due ||= requestAnimationFrame(fit)
    }
    const came = (event: Event) => {
      const image = event.target as HTMLImageElement
      if (image.tagName !== 'IMG') return
      if (event.type === 'error') image.style.visibility = 'hidden'
      else if (dark && !knows) lift(image)
      soon()
    }
    page.addEventListener('load', came, true)
    page.addEventListener('error', came, true)
    const click = (event: MouseEvent) => {
      const link = linkAt(event)
      if (!link || (event.type === 'auxclick' && event.button !== 1)) return
      event.preventDefault()
      now.current.follow(link.getAttribute('href') ?? '', link.textContent ?? '')
    }
    page.addEventListener('click', click)
    page.addEventListener('auxclick', click)
    page.addEventListener('mouseover', (event) =>
      now.current.point(linkAt(event)?.getAttribute('href') ?? ''),
    )
    page.addEventListener('mouseleave', () => now.current.point(''))
    // A click in here takes the keys along, but they are meant for the page around it.
    page.addEventListener('keydown', (event) => {
      const { key, code, metaKey, ctrlKey, shiftKey, altKey, repeat } = event
      window.dispatchEvent(
        new KeyboardEvent('keydown', {
          key,
          code,
          metaKey,
          ctrlKey,
          shiftKey,
          altKey,
          repeat,
          bubbles: true,
        }),
      )
    })
    // And it is a click somewhere else for every menu that is open.
    page.addEventListener('pointerdown', () =>
      it.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })),
    )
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
      now.current.point('')
    }
  }, [source, dark])

  useEffect(() => {
    for (const image of frame.current?.contentDocument?.querySelectorAll('img[data-cid]') ?? []) {
      const found = inline[image.getAttribute('data-cid') ?? '']
      if (found) image.setAttribute('src', found)
    }
  }, [inline, source, dark])

  return (
    <iframe
      ref={frame}
      className="frame"
      title="Mail"
      sandbox="allow-same-origin"
      referrerPolicy="no-referrer"
    />
  )
}
