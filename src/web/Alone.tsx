import { useEffect } from 'react'
import { ComposeView } from './ComposeView.tsx'
import { ThreadView } from './ThreadView.tsx'
import { useApp } from './store.ts'

/** One mail in a window of its own. */
export function Alone() {
  const route = useApp((s) => s.route)
  const subject = useApp((s) => s.thread?.subject ?? '')
  useEffect(() => {
    if (subject) document.title = subject
  }, [subject])
  return (
    <>
      <header className="accounts alone-title">
        <span>{subject}</span>
      </header>
      <div className="body">
        <main className="frame">
          {route.name === 'thread' && <ThreadView />}
          {route.name === 'compose' && (
            <ComposeView key={route.draft.id} draft={route.draft} note={route.note} />
          )}
        </main>
      </div>
    </>
  )
}
