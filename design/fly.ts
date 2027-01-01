import { FADE, still } from './motion.ts'

/** Where the words of the mailboxes stand, by their names. */
export type Words = Map<string, DOMRect>

const LASTS = 560
const APART = 28

const nodes = () =>
  Array.from(
    document.querySelectorAll<HTMLElement>('.boxes nav [data-name], .side-boxes [data-name]'),
  )

function wordOf(line: HTMLElement) {
  const range = document.createRange()
  range.selectNodeContents(line.querySelector('span') ?? line)
  return range.getBoundingClientRect()
}

export const words = (): Words => new Map(nodes().map((one) => [one.dataset.name!, wordOf(one)]))

/** The mailboxes move from the row on top to the side or back, one after the other and in a curve. What lies over
    the page steps back for that moment, so one can see it. */
export function fly(before: Words, side: boolean) {
  document.querySelectorAll('.flier').forEach((one) => one.remove())
  for (const run of document.getAnimations()) if (run.id === 'fly') run.cancel()
  if (still()) return
  const drawer = document.querySelector<HTMLElement>('.side-drawer')
  if (!drawer) return
  // The drawer still opens or closes. This is how far everything goes on with it.
  const wide = Number.parseFloat(getComputedStyle(drawer).getPropertyValue('--wide'))
  const by = side ? wide - drawer.offsetWidth : -drawer.offsetWidth
  const root = document.getElementById('root')!
  let nth = 0
  for (const line of nodes()) {
    const from = before.get(line.dataset.name!)
    const inDrawer = drawer.contains(line)
    if (inDrawer !== side) {
      // The ones in the closing drawer are on their way already.
      if (from?.width) line.animate({ opacity: [0, 0] }, { duration: LASTS, id: 'fly' })
      continue
    }
    const to = wordOf(line)
    if (!from?.width || !to.width) continue
    const { fontSize, fontWeight, lineHeight, letterSpacing } = getComputedStyle(line)
    const flier = document.createElement('span')
    const word = document.createElement('span')
    word.textContent = line.dataset.name!
    flier.className = 'flier'
    flier.append(word)
    const left = to.left + by
    Object.assign(flier.style, {
      left: `${left}px`,
      top: `${to.top}px`,
      height: `${to.height}px`,
      fontSize,
      fontWeight,
      lineHeight,
      letterSpacing,
    })
    root.append(flier)
    const delay = nth++ * APART
    const how = { duration: LASTS, delay, id: 'fly', fill: 'both' } as const
    // In the row they stand next to each other, on the side below each other. So they first spread out in the new
    // direction, and nobody runs over anybody else.
    const [across, down] = side
      ? ['cubic-bezier(0.6, 0, 0.15, 1)', 'cubic-bezier(0.2, 0.7, 0.2, 1)']
      : ['cubic-bezier(0.2, 0.7, 0.2, 1)', 'cubic-bezier(0.6, 0, 0.15, 1)']
    word.animate({ translate: [`0 ${from.top - to.top}px`, '0 0'] }, { ...how, easing: down })
    flier.animate(
      { translate: [`${from.left - left}px 0`, '0 0'] },
      { ...how, easing: across },
    ).onfinish = () => flier.remove()
    line.animate({ opacity: [0, 0] }, { duration: LASTS + delay, id: 'fly' })
    for (const rest of line.querySelectorAll('.sign, .menu-color, small'))
      rest.animate(
        { opacity: [0, 1] },
        { ...FADE, delay: LASTS + delay, fill: 'backwards', id: 'fly' },
      )
  }
  const all = LASTS + nth * APART
  document.querySelector('.veil')?.animate(
    {
      opacity: [Number(getComputedStyle(document.querySelector('.veil')!).opacity), 0, 0, 1],
      offset: [0, 0.14, 0.8, 1],
    },
    { duration: all + 260, id: 'fly' },
  )
}
