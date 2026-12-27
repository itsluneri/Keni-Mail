import { useEffect, useState } from 'react'
import type { Subscription } from '../shared/types.ts'
import { Avatar } from './Avatar.tsx'
import { Blank } from './Blank.tsx'
import { engine, onEngine } from './engine.ts'
import { short } from './format.ts'
import { Icon } from './icons.tsx'
import { hasLeft, leaveSender } from './leave.ts'
import { goView, useApp } from './store.ts'

const keyOf = (one: Subscription) => `${one.accountId} ${one.address}`

const often = ({ recent, total }: Subscription) =>
  recent
    ? `${recent} ${recent === 1 ? 'mail' : 'mails'} in 3 months`
    : `${total} ${total === 1 ? 'mail' : 'mails'}, none lately`

function Sender({ one, from }: { one: Subscription; from: string }) {
  const [busy, setBusy] = useState(false)
  const left = hasLeft(one.left, one.last)
  const leave = async () => {
    setBusy(true)
    await leaveSender(one.accountId, one.address, one.name)
    setBusy(false)
  }
  return (
    <li className="sub" data-left={left || undefined}>
      <span className="face">
        <Avatar site={one.logo} size={24}>
          <Icon name="mail" size={18} />
        </Avatar>
      </span>
      <button
        type="button"
        className="sub-who"
        aria-label={`Show mail from ${one.name}`}
        onClick={() => goView({ kind: 'search', query: `from:${one.address}` })}
      >
        <strong>{one.name}</strong>
        <small>{from ? `${one.address} to ${from}` : one.address}</small>
      </button>
      <span className="sub-often">{often(one)}</span>
      <time>{short(one.last)}</time>
      <span className="sub-do">
        {left ? (
          <span className="sub-left">
            <Icon name="check" size={16} />
            Unsubscribed
          </span>
        ) : (
          <button
            type="button"
            className="soft-button"
            disabled={busy}
            onClick={() => void leave()}
          >
            {busy ? 'Unsubscribing' : 'Unsubscribe'}
          </button>
        )}
      </span>
    </li>
  )
}

export function Subscriptions() {
  const accountId = useApp((s) => s.accountId)
  const accounts = useApp((s) => s.accounts)
  const [list, setList] = useState<Subscription[] | null>(null)

  useEffect(() => {
    let live = true
    const load = () =>
      void engine.subscriptions(accountId).then(
        (found) => live && setList(found),
        () => live && setList((old) => old ?? []),
      )
    load()
    const off = onEngine((event) => {
      if (event.type === 'changed' && (!accountId || event.accountId === accountId)) load()
    })
    return () => {
      live = false
      off()
    }
  }, [accountId])

  if (!list) return null
  if (!list.length)
    return (
      <Blank title="No newsletters" icon="mail-open">
        <p>Senders you can unsubscribe from show up here.</p>
      </Blank>
    )
  const emails = new Map(accounts.map((one) => [one.id, one.email]))
  const still = list.filter((one) => !hasLeft(one.left, one.last))
  const gone = list.filter((one) => hasLeft(one.left, one.last))
  const part = (title: string, some: Subscription[]) =>
    some.length > 0 && (
      <>
        <h2>
          {title} <small>{some.length}</small>
        </h2>
        <ul>
          {some.map((one) => (
            <Sender
              key={keyOf(one)}
              one={one}
              from={accountId ? '' : (emails.get(one.accountId) ?? '')}
            />
          ))}
        </ul>
      </>
    )
  return (
    <div className="subs">
      {part('Subscribed', still)}
      {part('Unsubscribed', gone)}
    </div>
  )
}
