import { useRef, useState } from 'react'
import type { Thread } from '../shared/types.ts'
import { remind } from './compose.ts'
import { ago, short } from './format.ts'
import { Icon } from './icons.tsx'
import { Unfold } from './motion.tsx'
import { expect } from './store.ts'
import { WhenMenu } from './ui.tsx'

const TITLE = 'Show it again if nobody answers'

/** A ready reminder under a mail that nobody answered. */
export function FollowCard({ thread }: { thread: Thread }) {
  const later = useRef<HTMLButtonElement>(null)
  const [asking, setAsking] = useState(false)
  const { task, nudge } = thread
  const open = task?.kind === 'follow'
  return (
    <Unfold open={open}>
      <section className="follow" aria-label="Reminder">
        <header>
          <Icon name="clock" size={16} />
          <strong>No answer for {open && ago(task.since)}</strong>
        </header>
        <p>{nudge}</p>
        <footer>
          <button type="button" className="primary" data-remind onClick={() => void remind(thread)}>
            Open as reply
          </button>
          <button ref={later} type="button" className="text-button" onClick={() => setAsking(true)}>
            Wait longer
          </button>
          <button type="button" className="text-button" onClick={() => void expect(thread.id, -1)}>
            Not needed
          </button>
        </footer>
        {open && asking && later.current && (
          <WhenMenu
            title={TITLE}
            anchor={later.current}
            onClose={() => setAsking(false)}
            onPick={(at) => void expect(thread.id, at)}
          />
        )}
      </section>
    </Unfold>
  )
}

/** Says when a sent mail comes back, and lets you change it. */
export function Waiting({ thread }: { thread: Thread }) {
  const button = useRef<HTMLButtonElement>(null)
  const [asking, setAsking] = useState(false)
  const { task } = thread
  const waits = task?.kind === 'wait'
  return (
    <>
      <button
        ref={button}
        type="button"
        className="end"
        data-wait
        data-tip={waits ? 'If nobody answers by then' : undefined}
        onClick={() => setAsking(true)}
      >
        {waits ? `Comes back ${short(task.until)}` : 'Wait for an answer'} <kbd>W</kbd>
      </button>
      {asking && button.current && (
        <WhenMenu
          title={TITLE}
          anchor={button.current}
          align="end"
          onClose={() => setAsking(false)}
          onPick={(at) => void expect(thread.id, at)}
          {...(waits
            ? { extra: { label: 'Don’t wait', run: () => void expect(thread.id, -1) } }
            : {})}
        />
      )}
    </>
  )
}
