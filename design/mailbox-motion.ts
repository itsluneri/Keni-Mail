import { FADE, MOVE, still, TOUCH } from './motion.ts'

// The divider and More make room first. On the way back they wait for the word to clear.
const LEAD = 68
const EXIT = 110
export const mailboxSpace = {
  open: { ...TOUCH, duration: 250 },
  swap: { ...TOUCH, duration: 220, delay: 50, fill: 'backwards' },
  close: { ...MOVE, duration: 230, delay: LEAD, fill: 'backwards' },
} as const
export type MailboxChange = keyof typeof mailboxSpace

/** Rise in place, the same distance for the first and last items in More. */
export function popIn(tab: HTMLElement, change: MailboxChange) {
  const quiet = still()
  tab.scrollIntoView({
    behavior: quiet ? 'instant' : 'smooth',
    block: 'nearest',
    inline: 'nearest',
  })
  if (quiet) return
  // Two names in the same slot should never be readable through each other.
  const start = { delay: change === 'swap' ? EXIT : LEAD, fill: 'backwards' } as const
  tab.animate(
    { transform: ['translateY(10px) scale(0.94)', 'none'] },
    { ...start, duration: 250, easing: 'cubic-bezier(0.22, 0.64, 0.22, 1)' },
  )
  tab.animate({ opacity: [0, 1] }, { ...start, ...FADE })
}

/** Keep the departing tab out of the row so it can't affect layout, focus or dragging. */
export function popOut(tab: HTMLElement) {
  if (still()) return
  const opacity = Number(getComputedStyle(tab).opacity)
  if (!opacity) return
  const { left, top, right, width, height } = tab.getBoundingClientRect()
  const row = tab.parentElement!.getBoundingClientRect()
  if (left >= row.right || right <= row.left) return

  const copy = document.createElement('div')
  copy.className = 'ghost'
  copy.dataset.kind = 'box'
  copy.dataset.on = ''
  copy.inert = true
  copy.textContent = tab.textContent
  // A second click can catch the first tab partway up.
  Object.assign(copy.style, {
    left: `${left + width / 2}px`,
    top: `${top + height / 2}px`,
    width: `${tab.offsetWidth}px`,
    translate: '-50% -50%',
    scale: String(width / tab.offsetWidth),
    clipPath: `inset(0 ${Math.max(0, right - row.right)}px 0 ${Math.max(0, row.left - left)}px)`,
  })
  document.getElementById('root')!.append(copy)
  const run = copy.animate(
    { transform: ['none', 'translateY(7px) scale(0.95)'], opacity: [opacity, 0] },
    { duration: EXIT, easing: 'cubic-bezier(0.32, 0, 0.55, 1)', fill: 'forwards' },
  )
  run.onfinish = run.oncancel = () => copy.remove()
}
