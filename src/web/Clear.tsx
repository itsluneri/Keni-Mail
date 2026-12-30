import { useEffect, useState } from 'react'
import { engine } from './engine.ts'
import { Icon } from './icons.tsx'
import { Shift, Unfold } from './motion.tsx'
import { fail, nothingToUndo, refresh, toast, useApp } from './store.ts'

const mails = (n: number) => (n === 1 ? 'One mail' : `${n} mails`)

/** Empties Trash or Spam, after a question. */
export function Clear() {
  const accountId = useApp((s) => s.accountId)
  const role = useApp((s) =>
    // It empties the whole folder, not only the mail of one address.
    !s.only && s.view.kind === 'role' && (s.view.role === 'trash' || s.view.role === 'junk')
      ? s.view.role
      : null,
  )
  const total = useApp((s) => s.page.total)
  const every = useApp((s) => !s.accountId && s.accounts.length > 1)
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => setSure(false), [accountId, role])
  const name = role === 'junk' ? 'Spam' : 'Trash'
  const empty = async () => {
    if (!role) return
    setBusy(true)
    try {
      const count = await engine.empty(accountId, role)
      nothingToUndo()
      toast(`${mails(count)} deleted for good`)
      await refresh()
    } catch (error) {
      fail(error)
    } finally {
      setBusy(false)
      setSure(false)
    }
  }
  return (
    <Unfold open={!!role && total > 0}>
      <Shift className="trouble-line calm" now={String(sure)}>
        <Icon name={role === 'junk' ? 'octagon' : 'trash'} size={16} />
        <span>
          {sure
            ? `Delete everything in ${name}${every ? ' of all accounts' : ''}? It can’t be undone.`
            : `${total === 1 ? 'One conversation' : `${total} conversations`} in ${name}`}
        </span>
        {sure && (
          <button type="button" className="text-button" onClick={() => setSure(false)}>
            Keep it
          </button>
        )}
        <button
          type="button"
          className={sure ? 'text-button danger' : 'text-button strong'}
          disabled={busy}
          // The second click of a double click is not an answer.
          onClick={(event) => {
            if (!sure) setSure(true)
            else if (event.detail < 2) void empty()
          }}
        >
          {sure ? (busy ? 'Deleting' : 'Delete') : `Empty ${name}`}
        </button>
      </Shift>
    </Unfold>
  )
}
