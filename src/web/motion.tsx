import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const dark = matchMedia('(prefers-color-scheme: dark)')

export const GLIDE = 'cubic-bezier(0.25, 1, 0.5, 1)'
export const still = () => reduced.matches || document.hidden

function picture(node: HTMLElement) {
  const copy = node.cloneNode(true) as HTMLElement
  const areas = copy.querySelectorAll('textarea')
  node.querySelectorAll('textarea').forEach((one, index) => {
    const twin = areas[index]
    if (twin) twin.value = one.value
  })
  copy.inert = true
  copy.setAttribute('aria-hidden', 'true')
  return copy
}

function play(copy: HTMLElement, parent: Element, way = '') {
  copy.dataset['leaving'] = way
  parent.append(copy)
  copy.addEventListener('animationend', (event) => event.target === copy && copy.remove())
  setTimeout(() => copy.remove(), 500)
}

const SCROLLS = '.page, .settings-page'

export function useLeave(
  box: RefObject<HTMLElement | null>,
  options: { when?: () => boolean; pinned?: boolean } = {},
) {
  const latest = useRef(options)
  latest.current = options
  useLayoutEffect(() => {
    const node = box.current
    return () => {
      const { when, pinned } = latest.current
      if (!node || still() || node.style.opacity === '0' || (when && !when())) return
      const copy = picture(node)
      if (pinned) {
        const { left, top, width, height } = node.getBoundingClientRect()
        Object.assign(copy.style, {
          position: 'fixed',
          left: `${left}px`,
          top: `${top}px`,
          width: `${width}px`,
          height: `${height}px`,
        })
      }
      const scrolled = [...node.querySelectorAll(SCROLLS)]
      play(copy, document.body)
      copy.querySelectorAll(SCROLLS).forEach((one, index) => {
        one.scrollTop = scrolled[index]?.scrollTop ?? 0
      })
    }
  }, [box])
}

type Part = { node: HTMLElement; at: DOMRect }

/** The parts of a list: everything named with data-shift, or else its children. */
function partsOf(box: HTMLElement) {
  const named = [...box.querySelectorAll<HTMLElement>('[data-shift]')]
  const all = named.length ? named : ([...box.children] as HTMLElement[])
  return new Map<unknown, Part>(
    all
      .filter((node) => node.dataset['leaving'] === undefined)
      .map((node) => [node.dataset['shift'] ?? node, { node, at: node.getBoundingClientRect() }]),
  )
}

/**
 * When a part of a list goes, it fades out where it was and the others glide to their new place.
 * `now` names the parts. A new `page` means another list, so nothing glides.
 */
export function useShift(box: RefObject<HTMLElement | null>, now: string, page: unknown = '') {
  const last = useRef({ now, page })
  const before = useRef<Map<unknown, Part> | null>(null)
  if (last.current.now !== now) {
    const it = box.current
    const sorting = it?.matches('[data-sorting]') || it?.querySelector('[data-sorting]')
    before.current = it && !sorting && last.current.page === page && !still() ? partsOf(it) : null
  }
  last.current = { now, page }

  useLayoutEffect(() => {
    const it = box.current
    const was = before.current
    before.current = null
    if (!it || !was) return
    for (const one of it.getAnimations({ subtree: true })) if (one.id === 'shift') one.cancel()
    const parts = partsOf(it)
    for (const [key, { node, at }] of parts) {
      const from = was.get(key)?.at
      if (!from) {
        if (!node.getAnimations().length)
          node.animate([{ opacity: 0 }, {}], { duration: 220, easing: 'ease-out' })
        continue
      }
      const x = from.left - at.left
      const y = from.top - at.top
      if (!x && !y) continue
      const glide = node.animate(
        [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }],
        { duration: 280, easing: GLIDE },
      )
      glide.id = 'shift'
    }
    const { left, top } = it.getBoundingClientRect()
    for (const [key, { node, at }] of was) {
      if (parts.has(key) || !at.width) continue
      const copy = picture(node)
      copy.dataset['leaving'] = ''
      for (const one of [copy, ...copy.querySelectorAll<HTMLElement>('[data-key], [data-shift]')]) {
        delete one.dataset['key']
        delete one.dataset['shift']
      }
      Object.assign(copy.style, {
        position: 'absolute',
        left: `${at.left - left - it.clientLeft + it.scrollLeft}px`,
        top: `${at.top - top - it.clientTop + it.scrollTop}px`,
        width: `${at.width}px`,
        height: `${at.height}px`,
        margin: '0',
        animation: 'none',
      })
      it.append(copy)
      const leaving = copy.animate({ opacity: [1, 0] }, { duration: 160, easing: 'ease-out' })
      leaving.onfinish = leaving.oncancel = () => copy.remove()
    }
  }, [now])
}

export function Shift({
  as: Tag = 'div',
  now,
  page,
  ...rest
}: {
  as?: 'div' | 'span' | 'header' | 'nav'
  now: string
  page?: unknown
} & HTMLAttributes<HTMLElement>) {
  const box = useRef<HTMLDivElement>(null)
  useShift(box, now, page)
  return <Tag ref={box} {...rest} />
}

type Left = { copy: HTMLElement; from: string; height: number; scrolled: number; depth: number }
const TURN = { duration: 280, easing: GLIDE }
const SHIFT = 28

function Slide({
  depth,
  left,
  fixed,
  children,
}: {
  depth: number
  left: RefObject<Left | null>
  fixed: boolean
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const node = box.current
    const holder = node?.parentElement
    if (!node || !holder) return
    const was = left.current
    left.current = null
    if (holder.parentElement) holder.parentElement.scrollTop = 0
    if (was && !still()) {
      const way = Math.sign(depth - was.depth)
      was.copy.style.top = `${-was.scrolled}px`
      holder.append(was.copy)
      const leaving = was.copy.animate(
        [
          { translate: was.from, opacity: 1 },
          { translate: `${-way * SHIFT}px`, opacity: 0 },
        ],
        { duration: 120, easing: 'ease-out', fill: 'both' },
      )
      leaving.onfinish = () => was.copy.remove()
      node.animate([{ translate: `${way * SHIFT}px`, opacity: 0 }, {}], {
        ...TURN,
        delay: 50,
        fill: 'backwards',
      })
      if (!fixed) holder.animate([{ height: `${was.height}px` }, { height: 'auto' }], TURN)
    }
    return () => {
      if (still()) return
      left.current = {
        copy: picture(node),
        from: getComputedStyle(node).translate,
        height: holder.offsetHeight,
        scrolled: holder.parentElement?.scrollTop ?? 0,
        depth,
      }
    }
  }, [depth, left, fixed])

  return (
    <div ref={box} className="slide">
      {children}
    </div>
  )
}

export function Slides({
  page,
  depth,
  fixed = false,
  children,
}: {
  page: string
  depth: number
  fixed?: boolean
  children: ReactNode
}) {
  const left = useRef<Left | null>(null)
  return (
    <div className="slides">
      <Slide key={page} depth={depth} left={left} fixed={fixed}>
        {children}
      </Slide>
    </div>
  )
}

type Swapped = { copy: HTMLElement; card: DOMRect }

function SwapPage({ left, children }: { left: RefObject<Swapped | null>; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const node = box.current
    const card = node?.querySelector<HTMLElement>('.tray')
    const was = left.current
    left.current = null
    if (node && card && was && !still()) {
      node.dataset['swapped'] = ''
      node.parentElement?.append(was.copy)
      const leaving = was.copy.animate(
        { opacity: [1, 0] },
        { duration: 120, easing: 'ease-out', fill: 'both' },
      )
      leaving.onfinish = () => was.copy.remove()
      const around = [...(card.parentElement?.children ?? [])].filter((one) => one !== card)
      for (const one of [...around, ...card.querySelectorAll('.paper > *, .tray-foot > *')])
        one.animate([{ opacity: 0 }, {}], {
          duration: 220,
          delay: 60,
          easing: 'ease-out',
          fill: 'backwards',
        })
      const now = card.getBoundingClientRect()
      card.dataset['morph'] = ''
      const morph = card.animate(
        [
          { translate: `0 ${was.card.top - now.top}px`, height: `${was.card.height}px` },
          { translate: '0 0', height: `${now.height}px` },
        ],
        { duration: 340, easing: GLIDE },
      )
      morph.onfinish = morph.oncancel = () => delete card.dataset['morph']
    }
    return () => {
      const old = node?.querySelector('.tray')
      if (!node || !old || still()) return
      const copy = picture(node)
      copy.classList.add('swap-was')
      left.current = { copy, card: old.getBoundingClientRect() }
    }
  }, [left])

  return <div ref={box}>{children}</div>
}

export function Swap({ page, children }: { page: string; children: ReactNode }) {
  const left = useRef<Swapped | null>(null)
  return (
    <div className="swap">
      <SwapPage key={page} left={left}>
        {children}
      </SwapPage>
    </div>
  )
}

export function rowLeaves(row: HTMLElement) {
  const list = row.closest<HTMLElement>('.list')
  const rows = row.closest<HTMLElement>('.rows')
  if (!list || !rows || still()) return
  const copy = picture(row)
  copy.removeAttribute('data-enter')
  copy.style.animationDelay = ''
  copy.style.top = `${rows.offsetTop}px`
  play(copy, list)
}

export function useTurned(value: unknown) {
  const first = useRef(value)
  const turned = useRef(false)
  if (first.current !== value) turned.current = true
  return turned.current || undefined
}

const TRAILED =
  '.menu-item, .menu-line, .side-row, .need, .beside-row, .said-mail, .settings-tab, button.setting'

export function Glide({ jump }: { jump?: boolean }) {
  const box = useRef<HTMLElement>(null)
  const last = useRef('')
  const watch = useRef<ResizeObserver | null>(null)

  const place = (smooth: boolean) => {
    const it = box.current
    if (!it) return
    const on = it.parentElement?.querySelector<HTMLElement>(
      ':scope > [aria-current], :scope > [aria-checked="true"]',
    )
    if (!on) {
      it.style.opacity = '0'
      last.current = ''
      return
    }
    watch.current?.observe(on)
    const next = `${on.offsetLeft} ${on.offsetTop} ${on.offsetWidth} ${on.offsetHeight}`
    if (next === last.current) return
    const sorting = it.parentElement?.dataset['sorting'] !== undefined
    it.toggleAttribute('data-instant', jump || !smooth || !last.current || sorting)
    last.current = next
    it.style.opacity = '1'
    it.style.translate = `${on.offsetLeft}px ${on.offsetTop}px`
    it.style.width = `${on.offsetWidth}px`
    it.style.height = `${on.offsetHeight}px`
  }

  useLayoutEffect(() => {
    watch.current ??= new ResizeObserver(() => place(false))
    place(true)
  })
  useEffect(() => () => watch.current?.disconnect(), [])

  return <i ref={box} className="glide" aria-hidden />
}

// One hover card for a whole menu, sliding from row to row.
export function Trail() {
  const box = useRef<HTMLElement>(null)
  const over = useRef<Element | null>(null)

  const place = () => {
    const it = box.current
    const menu = it?.parentElement
    if (!it || !menu) return
    let row = menu.querySelector<HTMLElement>(':scope > [data-current]')
    if (!row) {
      let at = over.current
      while (at && at.parentElement !== menu) at = at.parentElement
      row = at instanceof HTMLElement && at.matches(TRAILED) ? at : null
    }
    const inner = row?.matches('.menu-line') ? row.firstElementChild : row
    if (!row || inner?.matches('[aria-current], :disabled')) {
      it.style.opacity = '0'
      return
    }
    it.toggleAttribute('data-instant', it.style.opacity !== '1')
    it.style.opacity = '1'
    it.style.translate = `${row.offsetLeft}px ${row.offsetTop}px`
    it.style.width = `${row.offsetWidth}px`
    it.style.height = `${row.offsetHeight}px`
    if (inner) it.style.borderRadius = getComputedStyle(inner).borderRadius
  }

  useLayoutEffect(place)
  useEffect(() => {
    const menu = box.current?.parentElement
    if (!menu) return
    const enter = (event: PointerEvent) => {
      over.current = event.target as Element
      place()
    }
    const leave = () => {
      over.current = null
      place()
    }
    menu.addEventListener('pointerover', enter)
    menu.addEventListener('pointerleave', leave)
    return () => {
      menu.removeEventListener('pointerover', enter)
      menu.removeEventListener('pointerleave', leave)
    }
  }, [])

  return <i ref={box} className="trail" aria-hidden />
}

export function Fold({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div className="fold" data-open={open || undefined} inert={!open}>
      {children}
    </div>
  )
}

/** Folds its content open and shut, down or to the side. What is there from the start just stands. */
export function Unfold({
  open,
  side,
  children,
}: {
  open: boolean
  side?: boolean
  children: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const last = useRef(children)
  const was = useRef(open)
  const half = useRef<Keyframe | null>(null)
  const [there, setThere] = useState(open)
  if (open) last.current = children
  if (open && !there) setThere(true)
  useLayoutEffect(() => {
    const it = box.current
    if (!it || was.current === open) return
    was.current = open
    const from = half.current
    half.current = null
    if (still()) return open ? undefined : setThere(false)
    const size = side ? 'width' : 'height'
    const small = { [size]: '0px', opacity: 0, overflow: 'clip' }
    const full = { [size]: 'auto', opacity: 1, overflow: 'clip' }
    const run = it.animate([from ?? (open ? small : full), open ? full : small], {
      duration: 280,
      easing: open ? GLIDE : 'cubic-bezier(0.4, 0, 0.2, 1)',
      fill: open ? 'none' : 'forwards',
    })
    run.id = 'unfold'
    if (!open) run.onfinish = () => setThere(false)
    return () => {
      const { width, height, opacity } = getComputedStyle(it)
      if (run.playState === 'running')
        half.current = { [size]: side ? width : height, opacity, overflow: 'clip' }
      run.cancel()
    }
  }, [open])
  if (!there) return null
  return (
    <div ref={box} className="unfold" data-side={side || undefined} inert={!open}>
      {last.current}
    </div>
  )
}

export function Roll({ value, text }: { value: number; text: string }) {
  const [now, setNow] = useState({ value, text, was: '', up: true })
  if (now.text !== text)
    setNow({ value, text, was: now.text && text ? now.text : '', up: value > now.value })
  if (!text) return null
  const { was, up } = now
  const digits = (word: string, other: string, side: 'in' | 'out') =>
    [...word].map((one, index) => {
      const same = other.at(index - word.length) === one && word.length === other.length
      return (
        <span key={index} className={other && !same ? `roll-${side}` : undefined}>
          {one}
        </span>
      )
    })
  return (
    <span className="roll" data-up={up || undefined}>
      <span key={text}>{digits(text, was, 'in')}</span>
      {was && !still() && (
        <span
          key={`was ${was}`}
          className="roll-was"
          aria-hidden
          onAnimationEnd={() => setNow((old) => ({ ...old, was: '' }))}
        >
          {digits(was, text, 'out')}
        </span>
      )}
    </span>
  )
}

dark.addEventListener('change', () => {
  const root = document.documentElement
  root.dataset['turn'] = ''
  requestAnimationFrame(() => requestAnimationFrame(() => delete root.dataset['turn']))
})

const FOLDING = /^(height|width)$/

/** Something inside already animates its own height. */
const folding = (node: HTMLElement) =>
  node
    .getAnimations({ subtree: true })
    .some(
      (one) =>
        one.id === 'unfold' ||
        (one instanceof CSSTransition &&
          FOLDING.test(one.transitionProperty) &&
          (one.effect as KeyframeEffect).target?.matches('.fold')),
    )

/** Follows the height of its content smoothly. With `when` off it only follows. */
export function Grow({ when = true, children }: { when?: boolean; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const on = useRef(when)
  on.current = when
  useLayoutEffect(() => {
    const box = outer.current
    const node = inner.current
    if (!box || !node) return
    let was = node.offsetHeight
    let playing: Animation | null = null
    const watch = new ResizeObserver(() => {
      const now = node.offsetHeight
      if (now === was) return
      const from = playing?.playState === 'running' ? box.offsetHeight : was
      was = now
      playing?.cancel()
      if (still() || !on.current || folding(node)) return
      playing = box.animate([{ height: `${from}px` }, { height: `${now}px` }], {
        duration: 260,
        easing: GLIDE,
      })
    })
    watch.observe(node)
    return () => watch.disconnect()
  }, [])
  return (
    <div ref={outer} className="grow-box">
      <div ref={inner}>{children}</div>
    </div>
  )
}
