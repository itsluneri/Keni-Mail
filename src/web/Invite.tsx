import { useEffect, useState } from 'react'
import { isCalendar, type Answer } from '../shared/invite.ts'
import type { InviteCard, Message } from '../shared/types.ts'
import { bridge, engine } from './engine.ts'
import { nameOf, span } from './format.ts'
import { Icon } from './icons.tsx'
import { Grow, Unfold } from './motion.tsx'
import { fail, toast } from './store.ts'

/** The event in a mail, or null. */
export function useInvite(message: Message) {
  const [invite, setInvite] = useState<InviteCard | null>(null)
  const has = message.attachments.some(isCalendar)
  useEffect(() => {
    if (!has) return
    let live = true
    // Without it the mail still has the file.
    void engine.invite(message.id).then(
      (found) => live && setInvite(found),
      () => {},
    )
    return () => {
      live = false
    }
  }, [has, message.id])
  return invite
}

const CHOICES: [Answer, string, string][] = [
  ['yes', 'Accept', 'Accepted'],
  ['maybe', 'Maybe', 'Maybe'],
  ['no', 'Decline', 'Declined'],
]
const SAID = { yes: 'You said yes', maybe: 'You said maybe', no: 'You said no' }
const THEY = { yes: 'said yes', maybe: 'said maybe', no: 'said no', '': 'was asked' }

export function InviteView({
  invite: first,
  message,
  wary,
}: {
  invite: InviteCard
  message: Message
  wary: boolean
}) {
  const [answer, setAnswer] = useState(first.answer)
  const [busy, setBusy] = useState<Answer | ''>('')
  const [again, setAgain] = useState(false)
  const { kind, title, place, link, start, end, allDay, repeats, organizer, guests } = first
  const over = (allDay ? end + 86_400_000 : end) < Date.now() && !repeats
  const asks = kind === 'invite' && !message.mine && !!organizer && !over
  const others = guests.filter((one) => one.address !== organizer?.address)

  const say = async (next: Answer) => {
    setBusy(next)
    try {
      await engine.answerInvite(message.id, next)
      setAnswer(next)
      setAgain(false)
      toast(`${nameOf(organizer!)} gets your answer`, undefined, 3000)
    } catch (error) {
      fail(error)
    } finally {
      setBusy('')
    }
  }

  const [who] = guests
  const line =
    kind === 'cancelled'
      ? 'This was cancelled'
      : kind === 'answer' && who
        ? `${nameOf(who)} ${THEY[who.answer]}`
        : over
          ? 'This is over'
          : ''
  return (
    <section
      className="invite"
      aria-label="Invitation"
      data-off={kind === 'cancelled' || undefined}
    >
      <div className="invite-what">
        <span className="invite-day" aria-hidden>
          <small>{new Date(start).toLocaleString('en', { month: 'short' })}</small>
          <b>{new Date(start).getDate()}</b>
        </span>
        <div>
          <strong>{title}</strong>
          <p>
            {span(start, end, allDay)}
            {repeats && <i>{repeats}</i>}
          </p>
          {place && <p className="invite-place">{place}</p>}
          {(organizer || others.length > 0) && (
            <p data-tip={others.map((one) => one.address).join(', ') || undefined}>
              {organizer && `From ${nameOf(organizer)}`}
              {others.length > 1 && `, ${others.length} people invited`}
            </p>
          )}
        </div>
      </div>
      <Grow>
        <div className="invite-foot">
          {line && <span data-bad={kind === 'cancelled' || undefined}>{line}</span>}
          {asks && (!answer || again) ? (
            CHOICES.map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={key === (answer || 'yes') ? 'primary' : 'soft-button'}
                disabled={!!busy || wary}
                onClick={() => void say(key)}
              >
                {busy === key ? 'Sending' : label}
              </button>
            ))
          ) : asks && answer ? (
            <>
              <span>
                <Icon name={answer === 'no' ? 'x-circle' : 'check-circle'} size={16} />
                {SAID[answer]}
              </span>
              <button type="button" className="text-button" onClick={() => setAgain(true)}>
                Change
              </button>
            </>
          ) : null}
          <span className="end" />
          {link && !over && kind !== 'cancelled' && !wary && (
            <button
              type="button"
              className="text-button strong"
              data-tip={link}
              onClick={() => bridge.openExternal(link)}
            >
              Join call
            </button>
          )}
          {kind !== 'answer' && !wary && (
            <button
              type="button"
              className="text-button"
              onClick={() => void engine.openAttachment(first.fileId).catch(fail)}
            >
              {kind === 'cancelled' ? 'Open in calendar' : 'Add to calendar'}
            </button>
          )}
        </div>
      </Grow>
      <Unfold open={asks && wary}>
        <p className="invite-wary">This mail looks suspicious, so you can’t answer it from here.</p>
      </Unfold>
    </section>
  )
}
